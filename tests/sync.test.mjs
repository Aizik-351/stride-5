// Tests for public/sync.js (combining two copies of a student's progress). Run with: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const ctx = { window: {} };
vm.runInNewContext(readFileSync(new URL('../public/sync.js', import.meta.url), 'utf8'), ctx);
const { combine, counters, betterFact } = ctx.window.StrideSync;
const copy = (x) => JSON.parse(JSON.stringify(x));

// a saved copy, as the app keeps it
const base = () => ({
  v: 2, t: 1000, xp: 100, n: 5, tdays: 2, streak: 3, best: 3, last: '2026-12-01', wk: '2026-11-30', wxp: 40,
  hist: { '2026-12-01': 40 }, um: { c1uA: 10 }, tm: { e: [60, 4], m: [0, 0], h: [0, 0] },
  st: { d: { '2026-12-01': 10 }, tot: 10, bd: { d: '2026-12-01', m: 10 }, bw: { w: '2026-11-30', m: 10 } },
  day: { d: '2026-12-01', u: { c1uA: 10 }, sp0: { c1uA: 0 } },
  tp: { c1uA: { lvl: 1, f: { 'c1uA:1:0': { b: 1, due: '2026-12-02', e: 1 } } } },
  quiz: {}, pqs: {}, tmet: {}, custom: [], xn: {}, wq: {}, runs: {}, plan: { subs: ['c1'], tt: {} }, goal: 30, cur: 'c1uA',
});
// a device that last synced at `server`, then did more on its own
const synced = (server) => Object.assign(copy(server), { sync: counters(server) });

test('your case: offline work on one device is kept alongside newer work from another', () => {
  const S0 = base();
  // phone: synced at S0, then studied offline: +50 XP, learned two new facts
  const phone = synced(S0);
  Object.assign(phone, { t: 2000, xp: 150, n: 7, wxp: 90, hist: { '2026-12-01': 90 } });
  phone.tp.c1uA.f['c1uA:1:1'] = { b: 1, due: '2026-12-03', e: 1 };
  phone.tp.c1uA.f['c1uA:1:2'] = { b: 1, due: '2026-12-03', e: 1 };
  // laptop took over later from S0 and uploaded: +30 XP, one other new fact
  const server = copy(S0);
  Object.assign(server, { t: 3000, xp: 130, n: 6, wxp: 70, hist: { '2026-12-01': 70 } });
  server.tp.c1uA.f['c1uA:1:3'] = { b: 1, due: '2026-12-03', e: 1 };
  // the phone comes back online and uploads
  const M = combine(server, phone);
  assert.equal(M.xp, 180, '100 + 30 from the laptop + 50 from the phone');
  assert.equal(M.n, 8);
  assert.equal(M.wxp, 120);
  assert.equal(M.hist['2026-12-01'], 120);
  assert.deepEqual(Object.keys(M.tp.c1uA.f).sort(), ['c1uA:1:0', 'c1uA:1:1', 'c1uA:1:2', 'c1uA:1:3']);
});

test('nothing is counted twice: a copy with no new work leaves the totals as they are', () => {
  const server = base();
  const device = synced(server);
  const M = combine(server, device);
  assert.equal(M.xp, 100);
  assert.equal(M.n, 5);
  assert.equal(M.hist['2026-12-01'], 40);
  assert.equal(M.st.tot, 10);
  // and combining the result again changes nothing
  const again = combine(M, Object.assign(copy(M), { sync: counters(M) }));
  assert.equal(again.xp, 100);
  assert.equal(again.st.tot, 10);
});

test("a copy from the old app (no sync record): records joined, totals never go down", () => {
  const server = Object.assign(base(), { t: 3000, xp: 130 });
  const old = Object.assign(base(), { t: 2000, xp: 150 });
  delete old.sync;
  old.tp.c1uA.f['c1uA:1:5'] = { b: 1, due: '2026-12-03', e: 1 };
  const M = combine(server, old);
  assert.equal(M.xp, 150, 'the larger, as it cannot tell what was already counted');
  assert.ok(M.tp.c1uA.f['c1uA:1:5'], 'its facts are kept');
});

test("a fact's more advanced record is kept", () => {
  assert.equal(betterFact({ b: 1, due: '2026-12-05' }, { b: 3, due: '2026-12-02' }).b, 3);
  assert.equal(betterFact({ b: 2, due: '2026-12-05' }, { b: 2, due: '2026-12-09' }).due, '2026-12-09');
  assert.equal(betterFact({ b: 0, due: '2026-12-05' }, { b: 2, due: '2026-12-01', e: 1 }).e, 1);
  assert.equal(betterFact({ b: 2, due: '2026-12-05', e: 1 }, { b: 0, due: '2026-12-06' }).e, 1, 'ever-correct is kept');
  const both = combine(
    Object.assign(base(), { tp: { u: { lvl: 2, f: { a: { b: 1, due: '2026-12-02' } } } } }),
    Object.assign(synced(base()), { tp: { u: { lvl: 3, f: { a: { b: 2, due: '2026-12-04' } } } } }),
  );
  assert.equal(both.tp.u.lvl, 3);
  assert.equal(both.tp.u.f.a.b, 2);
});

test('topic quiz: best score, most attempts, passed if either passed', () => {
  const r = Object.assign(base(), { quiz: { q: { best: 80, last: 80, attempts: 2, passed: true, date: '2026-12-01' } } });
  const l = Object.assign(synced(base()), { quiz: { q: { best: 60, last: 60, attempts: 3, passed: false, date: '2026-12-03' } } });
  const M = combine(r, l);
  assert.deepEqual(copy(M.quiz.q), { best: 80, last: 60, attempts: 3, passed: true, date: '2026-12-03' });
});

test('study time and pace are added up; best day is the larger', () => {
  const server = Object.assign(base(), { st: { d: { '2026-12-01': 25 }, tot: 25, bd: { d: '2026-12-01', m: 25 }, bw: { w: '2026-11-30', m: 25 } }, tm: { e: [100, 6], m: [0, 0], h: [0, 0] } });
  const device = synced(base());
  Object.assign(device, { st: { d: { '2026-12-01': 18 }, tot: 18, bd: { d: '2026-12-01', m: 18 }, bw: { w: '2026-11-30', m: 18 } }, tm: { e: [90, 6], m: [0, 0], h: [0, 0] } });
  const M = combine(server, device);
  assert.equal(M.st.d['2026-12-01'], 33, '25 + the 8 added on the device');
  assert.equal(M.st.tot, 33);
  assert.equal(M.st.bd.m, 25);
  assert.deepEqual(copy(M.tm.e), [130, 8]);
});

test("today's minutes are added up; each topic's start-of-day progress is the lower", () => {
  const server = Object.assign(base(), { day: { d: '2026-12-01', u: { c1uA: 20 }, sp0: { c1uA: 0.5 } } });
  const device = synced(base());
  device.day = { d: '2026-12-01', u: { c1uA: 15, c1uB: 4 }, sp0: { c1uA: 0, c1uB: 1 } };
  const M = combine(server, device);
  assert.deepEqual(copy(M.day.u), { c1uA: 25, c1uB: 4 });
  assert.deepEqual(copy(M.day.sp0), { c1uA: 0, c1uB: 1 });
});

test("a new week: the later week's XP", () => {
  const server = Object.assign(base(), { wk: '2026-12-07', wxp: 15 });
  const device = Object.assign(synced(base()), { wxp: 60 });
  const M = combine(server, device);
  assert.equal(M.wk, '2026-12-07');
  assert.equal(M.wxp, 15);
});

test('settings come from the copy changed last; unfinished lessons from both', () => {
  const server = Object.assign(base(), { t: 3000, goal: 50, runs: { a: { at: 5, i: 1 } } });
  const device = Object.assign(synced(base()), { t: 2000, goal: 20, runs: { a: { at: 9, i: 4 }, b: { at: 1, i: 0 } } });
  const M = combine(server, device);
  assert.equal(M.goal, 50);
  assert.equal(M.runs.a.i, 4, 'the later save of the same lesson');
  assert.ok(M.runs.b);
  assert.equal(M.t, 3000);
  assert.equal(M.sync, undefined, "the device's sync record isn't copied into the result");
});

test('either copy missing: the other is used', () => {
  assert.equal(combine(null, base()).xp, 100);
  assert.equal(combine(base(), null).xp, 100);
});

test('a finished lesson is not brought back from the other copy', () => {
  const server = Object.assign(base(), { t: 2000, runs: { c1uA: { at: 1500, i: 3 }, c1uB: { at: 1500, i: 1 } } });
  const device = Object.assign(synced(base()), { t: 3000, runs: { c1uB: { at: 1500, i: 1 } }, rdone: { c1uA: 2500 } });
  const M = combine(server, device);
  assert.equal(M.runs.c1uA, undefined, 'finished on the device after the server saved it');
  assert.ok(M.runs.c1uB, 'other unfinished lessons stay');
  assert.equal(M.rdone.c1uA, 2500, 'the record of it ending is kept');
});

test('the same lesson started again after it ended is kept', () => {
  const server = Object.assign(base(), { t: 2000, rdone: { c1uA: 2500 } });
  const device = Object.assign(synced(base()), { t: 4000, runs: { c1uA: { at: 3500, i: 2 } } });
  assert.ok(combine(server, device).runs.c1uA);
});

test("a lesson ended on the server isn't brought back by a device's older save", () => {
  const server = Object.assign(base(), { t: 3000, rdone: { 'qz|c1uA': 2800 } });
  const device = Object.assign(synced(base()), { t: 2000, runs: { 'qz|c1uA': { at: 2600, quiz: 1, i: 4 } } });
  assert.equal(combine(server, device).runs['qz|c1uA'], undefined);
});

test('records of ended lessons older than 60 days are dropped', () => {
  const day = 864e5, now = 100 * day;
  const server = Object.assign(base(), { t: now, rdone: { old: now - 61 * day, recent: now - 5 * day } });
  const M = combine(server, Object.assign(synced(base()), { t: now }));
  assert.deepEqual(Object.keys(M.rdone), ['recent']);
});

test('versions of facts seen: both copies kept, the later copy wins for the same fact', () => {
  const server = Object.assign(base(), { t: 2000, fv: { a: 'old', b: 'x1' } });
  const device = Object.assign(synced(base()), { t: 3000, fv: { a: 'new', c: 'y1' } });
  assert.deepEqual(copy(combine(server, device).fv), { a: 'new', b: 'x1', c: 'y1' });
});

test('fun features: badges, freezes, mistakes, bosses, speed, match up, daily challenges and answer counts combine', () => {
  const S0 = Object.assign(base(), { qr: 10, qd: { '2026-12-01': 5 }, bdg: { first: '2026-11-20' }, fz: { g: ['2026-11-23'], u: {} } });
  const phone = synced(S0);
  Object.assign(phone, { t: 2000, qr: 14, qd: { '2026-12-01': 9 }, bdg: { first: '2026-11-25', s7: '2026-12-01' },
    fz: { g: ['2026-11-23', '2026-11-30'], u: { '2026-11-28': 1 } }, mw: { a: '2026-12-01', b: '2026-11-30' }, boss: { '2026-11-23': 1 },
    spd: { best: 12, runs: 3 }, mt: { best: 41.5, runs: 2 }, dch: { '2026-12-01|c1': { s: 3, ms: 9000 } }, mst: { c1uA: '2026-12-01' } });
  const server = copy(S0);
  Object.assign(server, { t: 3000, qr: 12, qd: { '2026-12-01': 7 }, bdg: { first: '2026-11-20', q100: '2026-12-01' },
    fz: { g: ['2026-11-23'], u: { '2026-11-29': 1 } }, mw: { a: '2026-11-29', c: '2026-12-01' }, boss: { '2026-11-30': 1 },
    spd: { best: 9, runs: 5 }, mt: { best: 38.2, runs: 1 }, dch: { '2026-12-01|c1': { s: 5, ms: 12000 } }, mst: { c1uA: '2026-11-30' } });
  const M = combine(server, phone);
  assert.equal(M.qr, 16, '12 on the server + 4 more on the phone');
  assert.equal(M.qd['2026-12-01'], 11);
  assert.deepEqual(copy(M.bdg), { first: '2026-11-20', s7: '2026-12-01', q100: '2026-12-01' });
  assert.deepEqual(copy(M.fz), { g: ['2026-11-23', '2026-11-30'], u: { '2026-11-28': 1, '2026-11-29': 1 } });
  assert.deepEqual(copy(M.mw), { a: '2026-12-01', b: '2026-11-30', c: '2026-12-01' });
  assert.deepEqual(copy(M.boss), { '2026-11-23': 1, '2026-11-30': 1 });
  assert.deepEqual(copy(M.spd), { best: 12, runs: 5 });
  assert.deepEqual(copy(M.mt), { best: 38.2, runs: 2 }, 'match up: the faster time');
  assert.deepEqual(copy(M.dch['2026-12-01|c1']), { s: 5, ms: 12000 });
  assert.equal(M.mst.c1uA, '2026-11-30');
});

test('topic: the "What you need first" mark and past lessons survive a sync with an older server copy', () => {
  const S0 = base();
  S0.tp.c1uA.pre = 1;
  S0.tp.c1uA.ls = [{ d: '2026-12-01', ids: ['c1uA:1:0'] }];
  const phone = synced(S0);
  Object.assign(phone, { t: 2000 });
  phone.tp.c1uA.pre = '1019277074';
  phone.tp.c1uA.ls.push({ d: '2026-12-02', ids: ['c1uA:1:1'] });
  const M = combine(copy(S0), phone);
  assert.equal(M.tp.c1uA.pre, '1019277074', "the phone's newer mark is kept");
  assert.deepEqual(copy(M.tp.c1uA.ls), [{ d: '2026-12-01', ids: ['c1uA:1:0'] }, { d: '2026-12-02', ids: ['c1uA:1:1'] }]);
  // a newer server copy without the mark doesn't remove it
  const server = copy(S0); delete server.tp.c1uA.pre; server.t = 3000;
  const phone2 = synced(S0); phone2.tp.c1uA.pre = 'abc';
  assert.equal(combine(server, phone2).tp.c1uA.pre, 'abc');
});
