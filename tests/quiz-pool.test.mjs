// Tests for public/quiz-pool.js (which questions go into a topic quiz attempt). Run with: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

// load the browser file the way the page does: it sets window.StrideQuiz
const ctx = { window: {} };
vm.runInNewContext(readFileSync(new URL('../public/quiz-pool.js', import.meta.url), 'utf8'), ctx);
const Q = ctx.window.StrideQuiz;

// a seeded random number generator, so each test is repeatable
const seeded = (seed) => () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
const quizQ = (n) => [...Array(n)].map((_, i) => ({ sid: 'q' + i, kind: 'quiz' }));
const pastQ = (n) => [...Array(n)].map((_, i) => ({ sid: 'p' + i, kind: 'past' }));
const count = (items, kind) => items.filter((x) => x.kind === kind).length;
const noRepeats = (items) => new Set(items.map((x) => x.sid)).size === items.length;

test('0 past MCQs: 15 quiz questions', () => {
  const got = Q.pickQuiz({ quiz: quizQ(20), past: [], rand: seeded(1) });
  assert.equal(got.length, 15);
  assert.equal(count(got, 'past'), 0);
  assert.ok(noRepeats(got));
});

test('3 past MCQs: all 3, filled with 12 quiz questions', () => {
  const got = Q.pickQuiz({ quiz: quizQ(20), past: pastQ(3), rand: seeded(2) });
  assert.equal(got.length, 15);
  assert.equal(count(got, 'past'), 3);
  assert.equal(count(got, 'quiz'), 12);
  assert.ok(noRepeats(got));
});

test('8 past MCQs: 5 of them, chosen at random, and 10 quiz questions', () => {
  const chosen = new Set();
  for (let seed = 1; seed <= 20; seed++) {
    const got = Q.pickQuiz({ quiz: quizQ(20), past: pastQ(8), rand: seeded(seed) });
    assert.equal(got.length, 15);
    assert.equal(count(got, 'past'), 5);
    assert.equal(count(got, 'quiz'), 10);
    assert.ok(noRepeats(got));
    got.filter((x) => x.kind === 'past').forEach((x) => chosen.add(x.sid));
  }
  assert.equal(chosen.size, 8, 'over several attempts every past question gets used');
});

test('pool smaller than 15: the whole pool', () => {
  const got = Q.pickQuiz({ quiz: quizQ(6), past: pastQ(4), rand: seeded(3) });
  assert.equal(got.length, 10);
  assert.equal(count(got, 'past'), 4);
  assert.equal(count(got, 'quiz'), 6);
});

test('few quiz questions: topped up with more past questions to reach 15', () => {
  const got = Q.pickQuiz({ quiz: quizQ(8), past: pastQ(12), rand: seeded(4) });
  assert.equal(got.length, 15);
  assert.equal(count(got, 'quiz'), 8);
  assert.equal(count(got, 'past'), 7);
});

test('no question twice, even if the pool lists one twice', () => {
  const quiz = quizQ(20).concat([{ sid: 'q3', kind: 'quiz' }]);
  const past = pastQ(2).concat([{ sid: 'p1', kind: 'past' }]);
  for (let seed = 1; seed <= 10; seed++) assert.ok(noRepeats(Q.pickQuiz({ quiz, past, rand: seeded(seed) })));
});

test("retakes avoid the last attempt's questions while there are others", () => {
  const quiz = quizQ(25), past = pastQ(10);
  const first = Q.pickQuiz({ quiz, past, rand: seeded(5) });
  const second = Q.pickQuiz({ quiz, past, recent: new Set(first.map((x) => x.sid)), rand: seeded(6) });
  // 25 quiz + 10 past leave enough unseen questions (15 quiz, 5 past) for a whole new attempt
  assert.equal(second.filter((x) => first.some((y) => y.sid === x.sid)).length, 0);
});

test('order is shuffled, so past questions are not grouped together', () => {
  const starts = new Set();
  for (let seed = 1; seed <= 20; seed++) {
    const got = Q.pickQuiz({ quiz: quizQ(20), past: pastQ(8), rand: seeded(seed) });
    starts.add(got.findIndex((x) => x.kind === 'past'));
    const pos = got.map((x, i) => (x.kind === 'past' ? i : -1)).filter((i) => i >= 0);
    assert.notDeepEqual(pos, [0, 1, 2, 3, 4], 'not all at the start');
  }
  assert.ok(starts.size > 3, 'the first past question appears at different places');
});

test('option shuffle: the correct answer is found at its shown position', () => {
  const q = { o: ['10 N', '20 N', '30 N', '40 N'], a: 2 }; // "30 N" is right
  const order = [3, 2, 0, 1]; // shown as: 40 N, 30 N, 10 N, 20 N
  const pos = Q.shownCorrectPos(order, q.a);
  assert.equal(pos, 1);
  assert.equal(q.o[order[pos]], '30 N');
  assert.equal(Q.mcRight(order, pos, q.a), true);
  assert.equal(Q.mcRight(order, String(pos), q.a), true, 'a position read from the page (a string) works');
  assert.equal(Q.mcRight(order, q.a, q.a), false, 'comparing the shown position with the original index would be wrong here');
  for (const p of [0, 2, 3]) assert.equal(Q.mcRight(order, p, q.a), false);
  assert.equal(Q.mcRight(order, null, q.a), false, 'no answer is not right');
});

test('theory questions are not past MCQs; neither are true/false, typed, practice or quiz questions', () => {
  const mc = { p: 'Q?', o: ['a', 'b', 'c', 'd'], a: 1 };
  assert.equal(Q.isPastMCQ(mc), true);
  assert.equal(Q.isPastMCQ({ ...mc, k: 'mc' }), true);
  assert.equal(Q.isPastMCQ({ k: 'th', p: 'Explain.', pts: [{ t: 'x', kw: ['x'], m: 1 }] }), false);
  assert.equal(Q.isPastMCQ({ k: 'tf', p: 'S.', a: true }), false);
  assert.equal(Q.isPastMCQ({ k: 'in', p: 'Q?', a: ['x'] }), false);
  assert.equal(Q.isPastMCQ({ ...mc, pr: true }), false);
  assert.equal(Q.isPastMCQ({ ...mc, qz: true }), false);
  assert.equal(Q.isPastMCQ({ ...mc, hidden: true }), false);
  assert.equal(Q.isPastMCQ({ ...mc, a: 4 }), false, 'answer index out of range');
});

test('stable ids: same for the same topic, year and question, whatever the spacing or case', () => {
  const a = Q.stableId('Atoms', '2019', 'What is  an Atom?');
  assert.equal(a, Q.stableId(' atoms ', '2019', 'what is an atom?'));
  assert.notEqual(a, Q.stableId('Atoms', '2020', 'What is an atom?'), 'different year');
  assert.notEqual(a, Q.stableId('Bonds', '2019', 'What is an atom?'), 'different topic');
  assert.equal(Q.stableId('Atoms', '2019', 'Q', 'given-id'), 'given-id', 'an existing id is used as it is');
});
