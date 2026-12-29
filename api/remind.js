// Sends escalating daily reminders. Supabase calls this every 15 minutes (see supabase/reminders.sql).
// For each student with reminders on, it checks today's target in their own time zone. Up to 5 reminders a day,
// each more urgent than the last (see stageTimes):
//   1 morning (8 am), 2 afternoon (1 pm), 3 evening (6 pm), 4 and 5 night (9 pm, then the last call at 10:30 pm).
//   If the student set a study time, the reminder for that part of the day comes at their study time instead.
// The day's first notification also carries the quote of the day (public/quotes.js, the same one the app shows).
// On a day with nothing to remind about (not a study day, or the target already met), the quote comes on its own
// in the morning (from 8 am until noon).
// Each is sent at most once a day (if several are due at once, only the latest goes), and none once the target is met.
//
// A signed-in student can also POST { "test": true } with their own token: a test reminder goes to each of their
// devices straight away (with today's quote, as the first daily reminder has), and the reply says what happened on each one and what is wrong with the setup, if anything.
import crypto from 'node:crypto';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import webpush from 'web-push';
import { admin, requireUser } from './_lib.js';

const hm = (s) => { const [h, m] = String(s).split(':').map(Number); return (h || 0) * 60 + (m || 0); };
const fmtHM = (m) => { const h = Math.floor(m / 60), mm = m % 60; return `${(h % 12) || 12}${mm ? ':' + String(mm).padStart(2, '0') : ''} ${h < 12 ? 'am' : 'pm'}`; };

function localNow(tz) {
  const fmt = (zone) => Object.fromEntries(new Intl.DateTimeFormat('en-CA', {
    timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(new Date()).map((p) => [p.type, p.value]));
  let p;
  try { p = fmt(tz || 'UTC'); } catch { p = fmt('UTC'); }
  return { d: `${p.year}-${p.month}-${p.day}`, m: Number(p.hour) * 60 + Number(p.minute) };
}

const STAGES = 5;
// The local time (minutes after midnight) each reminder is due from. study: the student's study time, or null.
// Morning is before noon, afternoon before 5 pm, evening before 8 pm, night after that.
function stageTimes(study) {
  const t = [8 * 60, 13 * 60, 18 * 60, 21 * 60, 22 * 60 + 30];
  if (study != null) {
    const i = study < 12 * 60 ? 0 : study < 17 * 60 ? 1 : study < 20 * 60 ? 2 : 3;
    t[i] = study;
    for (let k = i + 1; k < t.length; k++) t[k] = Math.max(t[k], t[k - 1] + 45);   // the later ones keep some room
  }
  return t.map((m) => Math.min(m, 23 * 60 + 30));
}
const ses = (n) => `${n} session${n === 1 ? '' : 's'}`;
// The cost of skipping and the streak at risk, from today's schedule entry (sent by the app)
function stakes(entry) {
  const sk = entry && entry.sk, sr = entry && Number(entry.sr) > 0 ? Number(entry.sr) : 0, out = [];
  if (sk && Number(sk.t) > Number(sk.f)) out.push(`Skip it and ${String(sk.l || 'tomorrow').slice(0, 20)}'s target goes up from ${Number(sk.f)} to ${ses(Number(sk.t))}.`);
  if (sr) out.push(`Your ${sr}-day streak ends at midnight if you don't study.`);
  return out.join(' ');
}

function message(stage, pct, left, target, mins, entry) {
  const st = stakes(entry), mn = mins && target ? Math.round((mins * left) / target) : 0;
  if (stage === 1) return pct > 0
    ? { title: 'Good start', body: `You're already ${pct}% through today's target. ${ses(left)} to go.` }
    : { title: 'Good morning', body: `Today's target is ${ses(target)}${mins ? `, about ${mins} minutes` : ''}. An early start makes the day easier.` };
  if (stage === 2) return pct > 0
    ? { title: 'Keep going', body: `You're ${pct}% through today's study target. ${ses(left)} to go.` }
    : { title: 'Time to study', body: `Today's target is ${ses(target)}${mins ? `, about ${mins} minutes` : ''}. Start your first one this afternoon.` };
  if (stage === 3) return { title: `${ses(left)} left today${mn ? ` (about ${mn} min)` : ''}`, body: `Only ${pct}% of today's target is done. ${st || 'Start one now to stay on track for your exam.'}` };
  if (stage === 4) return { title: `Don't fall behind: ${ses(left)} left`, body: st || `Every session you skip makes tomorrow's target bigger.` };
  return { title: `Last chance today: ${ses(left)} left`, body: st ? `${st} Even one session now helps.` : 'The day is almost over. Even one session now keeps you closer to your goal.' };
}

// The countdown to the nearest exam, from the day's schedule ("x": [{ n: course, d: days }], sent by the app).
function examLine(entry) {
  const e = Array.isArray(entry && entry.x) ? entry.x.filter((x) => x && Number.isInteger(x.d) && x.d >= 0).sort((a, b) => a.d - b.d)[0] : null;
  if (!e) return '';
  const n = String(e.n || 'your').slice(0, 60);
  return e.d === 0 ? `Your ${n} exam is today. Good luck!` : e.d === 1 ? `Your ${n} exam is tomorrow.` : `${e.d} days to your ${n} exam.`;
}

// The quote of the day for a date, from the list the app uses (public/quotes.js, a plain browser script).
let QUOTES = null;
export function quoteFor(d) {
  if (!QUOTES) {
    const ctx = {};
    vm.runInNewContext(readFileSync(new URL('../public/quotes.js', import.meta.url), 'utf8'), ctx);
    QUOTES = ctx.StrideQuotes;
  }
  const [q, who] = QUOTES.forDay(d);
  return `“${q}” — ${who}`;
}
const QUOTE_FROM = 8 * 60, QUOTE_UNTIL = 12 * 60;   // when a quote with no reminder may come

const b64 = (s) => Buffer.from(String(s || '').replace(/-/g, '+').replace(/_/g, '/'), 'base64');

// Checks the reminder keys and sets them up. Returns a list of problems (empty when all is well).
function setup() {
  const problems = [];
  const pub = (process.env.VAPID_PUBLIC_KEY || '').trim(), priv = (process.env.VAPID_PRIVATE_KEY || '').trim();
  if (!pub || !priv) { problems.push('VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY must both be set in Vercel, followed by a redeploy.'); return problems; }
  // A plain email is accepted too: web-push needs "mailto:" in front, and without it every run would fail.
  let subject = (process.env.VAPID_SUBJECT || '').trim() || 'mailto:admin@example.com';
  if (/^[^\s@:]+@[^\s@]+$/.test(subject)) subject = 'mailto:' + subject;
  try {
    if (b64(priv).length !== 32) throw new Error('length');
    if (b64(pub).length !== 65) { problems.push('VAPID_PUBLIC_KEY is not a valid key. Copy it again exactly, with no spaces.'); return problems; }
    const ecdh = crypto.createECDH('prime256v1'); ecdh.setPrivateKey(b64(priv));
    if (!ecdh.getPublicKey().equals(b64(pub))) problems.push('VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY are not a pair. Generate new keys and copy both (and CRON_SECRET) into Vercel together.');
  } catch { problems.push('VAPID_PRIVATE_KEY is not a valid key. Copy it again exactly, with no spaces.'); }
  if (!problems.length) {
    try { webpush.setVapidDetails(subject, pub, priv); }
    catch (e) { problems.push(/subject/i.test(e.message) ? 'VAPID_SUBJECT must be "mailto:" followed by your email, for example mailto:you@example.com.' : `The reminder keys can't be used: ${e.message}`); }
  }
  return problems;
}

// What a push service's refusal means, in words an admin can act on.
function why(err) {
  const c = err && err.statusCode, body = String((err && err.body) || '');
  if (c === 404 || c === 410) return { gone: true, why: 'This device\'s subscription has expired. Turn reminders on again on that device.' };
  if (c === 403 || c === 401 || /vapid|credential|authoriz/i.test(body))
    return { stale: true, why: 'This device subscribed with different reminder keys (keys were changed since). Open Stride on that device and it renews itself, or turn reminders off and on.' };
  if (c === 413) return { why: 'The reminder was too large.' };
  if (c === 429) return { why: 'The push service is rate limiting. It will work again later.' };
  if (!c) return { why: `Couldn't reach the push service (${(err && err.message) || 'network error'}).` };
  return { why: `The push service refused it (${c}${body ? ': ' + body.slice(0, 120) : ''}).` };
}
const device = (endpoint) => /fcm\.googleapis|android\.googleapis/.test(endpoint) ? 'Chrome or Android' : /push\.apple\.com/.test(endpoint) ? 'iPhone, iPad or Mac (Safari)' : /mozilla|push\.services/.test(endpoint) ? 'Firefox' : /notify\.windows/.test(endpoint) ? 'Edge on Windows' : 'Browser';

// One device (endpoint) can be saved for several accounts when they take turns signing in on it. Only the account
// that signed in there most recently (the newest created_at, refreshed on every start) gets reminders on it; the
// older rows are removed.
async function ownersOnly(subs) {
  const best = new Map();
  for (const s of subs || []) { const b = best.get(s.endpoint); if (!b || String(s.created_at || '') > String(b.created_at || '')) best.set(s.endpoint, s); }
  const stale = (subs || []).filter((s) => best.get(s.endpoint) !== s);
  for (const s of stale) await admin.from('push_subs').delete().eq('user_id', s.user_id).eq('endpoint', s.endpoint);
  return (subs || []).filter((s) => best.get(s.endpoint) === s);
}

async function sendTest(req, res) {
  const who = await requireUser(req, res);
  if (!who) return;
  const problems = setup();
  if (!process.env.CRON_SECRET) problems.push('CRON_SECRET is not set in Vercel, so the timer in Supabase can\'t run the daily reminders.');
  const uid = who.user.id;
  const [{ data: subs }, { data: p }] = await Promise.all([
    admin.from('push_subs').select('user_id,endpoint,sub,created_at').eq('user_id', uid),
    admin.from('profiles').select('tz,sched,today').eq('id', uid).maybeSingle(),
  ]);
  // Today's plan, as the daily reminders see it
  const now = localNow(p && p.tz), entry = p && p.sched && p.sched[now.d];
  const done = p && p.today && p.today.d === now.d ? Number(p.today.done ?? 0) || 0 : 0;
  let plan;
  if (!entry || !entry.m) plan = { due: false, why: 'You have no study target today, so no reminders come today, only the quote of the day in the morning (8 am to noon). Reminders come only on days your study plan gives you a target.' };
  else if (done >= entry.m) plan = { due: false, why: 'Today\'s target is done, so no more reminders come today.' };   // (the morning quote still comes if nothing was sent yet)
  else {
    const ts = [...new Set(stageTimes(entry.t ? hm(entry.t) : null))].map(fmtHM);
    plan = { due: true, why: `Today's reminders: ${ts.slice(0, -1).join(', ')} and ${ts[ts.length - 1]} (${(p && p.tz) || 'UTC'} time), until the target is done.${examLine(entry) ? ' ' + examLine(entry) : ''}` };
  }
  // drop devices another account has signed in on since (they get that account's reminders now)
  if (subs && subs.length) {
    const { data: all } = await admin.from('push_subs').select('user_id,endpoint,created_at').in('endpoint', subs.map((s) => s.endpoint));
    const mine = new Set((await ownersOnly(all)).filter((s) => s.user_id === uid).map((s) => s.endpoint));
    for (let i = subs.length - 1; i >= 0; i--) if (!mine.has(subs[i].endpoint)) subs.splice(i, 1);
  }
  const out = [];
  if (!problems.length) {
    const payload = JSON.stringify({ title: 'Test reminder', body: 'Reminders work on this device. Daily ones come at your study time.\n\n' + quoteFor(now.d), tag: 'stride-test' });
    for (const s of subs || []) {
      try { await webpush.sendNotification(s.sub, payload, { TTL: 600 }); out.push({ endpoint: s.endpoint, device: device(s.endpoint), ok: true }); }
      catch (err) {
        const w = why(err);
        if (w.gone) await admin.from('push_subs').delete().eq('user_id', uid).eq('endpoint', s.endpoint);
        out.push({ endpoint: s.endpoint, device: device(s.endpoint), ok: false, ...w, status: err.statusCode || null });
      }
    }
  }
  return res.status(200).json({ problems, devices: out, plan });
}

export default async function handler(req, res) {
  const cron = !!process.env.CRON_SECRET && req.headers.authorization === `Bearer ${process.env.CRON_SECRET}`;
  if (!cron) {
    if (req.method === 'POST' && req.body && req.body.test) return sendTest(req, res);
    return res.status(401).json({ code: 'auth', why: 'The Authorization header must be "Bearer " followed by CRON_SECRET, as in supabase/reminders.sql.' });
  }
  const problems = setup();
  if (problems.length) return res.status(500).json({ code: 'not_configured', problems });

  const { data: all, error } = await admin.from('push_subs').select('user_id,endpoint,sub,created_at');
  if (error) return res.status(500).json({ code: 'db', why: error.message });
  const subs = await ownersOnly(all);
  const byUser = new Map();
  for (const s of subs || []) (byUser.get(s.user_id) || byUser.set(s.user_id, []).get(s.user_id)).push(s);
  const ids = [...byUser.keys()];
  if (!ids.length) return res.status(200).json({ sent: 0, devices: 0, due: 0 });

  const profiles = [], logs = [];
  for (let i = 0; i < ids.length; i += 200) {
    const chunk = ids.slice(i, i + 200);
    const [p, l] = await Promise.all([
      admin.from('profiles').select('id,tz,sched,today').in('id', chunk),
      admin.from('push_log').select('user_id,d,stage').in('user_id', chunk),
    ]);
    profiles.push(...(p.data || [])); logs.push(...(l.data || []));
  }
  const logMap = new Map(logs.map((l) => [l.user_id + '|' + l.d, l.stage]));

  let sent = 0, due = 0;
  const failed = {};   // reason → count, so the reply (seen in Supabase) shows what went wrong
  for (const p of profiles) {
    const now = localNow(p.tz);
    const entry = p.sched && p.sched[now.d];
    const sentStage = logMap.get(p.id + '|' + now.d) || 0;   // the latest notification sent today (0: none yet)
    // Targets and progress are in sessions of content.
    const done = entry && entry.m && p.today && p.today.d === now.d ? Number(p.today.done ?? 0) || 0 : 0;
    let payload, stage;
    if (!entry || !entry.m || done >= entry.m) {
      // Nothing to remind about today (not a study day, nothing due, or the target is met): just the quote, once, in the morning.
      if (sentStage || now.m < QUOTE_FROM || now.m >= QUOTE_UNTIL) continue;
      stage = 1;
      payload = JSON.stringify({ title: 'Quote of the day', body: quoteFor(now.d), tag: 'stride-daily', ...(entry && entry.m ? { badge: 0 } : {}) });
    } else {
      const times = stageTimes(entry.t ? hm(entry.t) : null);
      stage = 0;
      for (let i = 0; i < STAGES; i++) if (now.m >= times[i]) stage = i + 1;
      if (!stage || sentStage >= stage) continue;
      const pct = Math.floor((100 * done) / entry.m);
      const left = Math.max(1, Math.ceil(entry.m - done - 1e-6));
      const msg = message(stage, pct, left, entry.m, entry.mins, entry), ex = examLine(entry);
      if (ex) msg.body += ' ' + ex;
      if (!sentStage) msg.body += '\n\n' + quoteFor(now.d);   // the day's first reminder brings the quote
      payload = JSON.stringify({ ...msg, stage, last: stage === STAGES, tag: 'stride-daily', badge: left });
    }
    due++;
    let delivered = false;
    for (const s of byUser.get(p.id) || []) {
      try { await webpush.sendNotification(s.sub, payload, { TTL: 3600 }); delivered = true; sent++; }
      catch (err) {
        const w = why(err);
        if (w.gone) await admin.from('push_subs').delete().eq('user_id', p.id).eq('endpoint', s.endpoint);
        const k = w.gone ? 'expired' : w.stale ? 'old keys' : String(err.statusCode || 'network');
        failed[k] = (failed[k] || 0) + 1;
        console.error('remind: push failed', err.statusCode, String(err.body || err.message || '').slice(0, 200));
      }
    }
    if (delivered) await admin.from('push_log').upsert({ user_id: p.id, d: now.d, stage });
  }
  return res.status(200).json({ sent, due, devices: (subs || []).length, failed });
}
