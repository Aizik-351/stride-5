// Tests for public/quotes.js (the quote of the day, shared by the app and the morning reminder). Run with: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const src = readFileSync(new URL('../public/quotes.js', import.meta.url), 'utf8');
const load = () => { const ctx = {}; vm.runInNewContext(src, ctx); return ctx.StrideQuotes; };
const Q = load();
const day = (n) => new Date(n * 864e5).toISOString().slice(0, 10);

test('every quote has its words and who said it, with no repeats in the list', () => {
  assert.ok(Q.LIST.length >= 100);
  for (const [q, who] of Q.LIST) { assert.ok(q && q.length > 5, q); assert.ok(who && who.length > 1, q); }
  assert.equal(new Set(Q.LIST.map((x) => x[0])).size, Q.LIST.length);
});

test('each quote is shown once before any repeats, in a new order each time round', () => {
  const L = Q.LIST.length, start = Math.ceil(Date.parse('2027-01-01') / 864e5 / L) * L;
  const a = [], b = [];
  for (let i = 0; i < L; i++) { a.push(Q.forDay(day(start + i))[0]); b.push(Q.forDay(day(start + L + i))[0]); }
  assert.equal(new Set(a).size, L);
  assert.equal(new Set(b).size, L);
  assert.notDeepEqual(a, b);
});

test('the same day gives the same quote wherever it is loaded (app and reminders)', () => {
  const other = load();
  for (const d of ['2026-12-28', '2027-03-01', '2030-07-15']) assert.equal(JSON.stringify(other.forDay(d)), JSON.stringify(Q.forDay(d)));
});

test('the reminders add the quote to the first reminder, or send it alone in the morning', () => {
  const r = readFileSync(new URL('../api/remind.js', import.meta.url), 'utf8');
  assert.match(r, /new URL\('\.\.\/public\/quotes\.js', import\.meta\.url\)/);
  assert.match(r, /if \(!sentStage\) msg\.body \+= /);
  assert.match(r, /title: 'Test reminder', body: '[^']*' \+ quoteFor\(now\.d\)/);
  const v = JSON.parse(readFileSync(new URL('../vercel.json', import.meta.url), 'utf8'));
  assert.equal(v.functions['api/remind.js'].includeFiles, 'public/quotes.js');
});
