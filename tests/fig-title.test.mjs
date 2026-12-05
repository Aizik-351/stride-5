// Picture titles students see under "Fig. N": the saved caption without the source's own numbering and references.
// figTitle lives in public/index.html; this takes it from there. Run with: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const html = readFileSync(new URL('../public/index.html', import.meta.url), 'utf8');
const src = html.slice(html.indexOf('function figTitle('), html.indexOf('function figHtml('));
const figTitle = new Function(src + ';return figTitle')();

test("the source's figure number is removed", () => {
  assert.equal(figTitle('Fig. 4: Electric field lines between 2 unlike charges'), 'Electric field lines between 2 unlike charges');
  assert.equal(figTitle('Figure 2.3 – Velocity–time graph of a falling ball'), 'Velocity–time graph of a falling ball');
});

test('source labels and [references] are removed', () => {
  assert.equal(figTitle('Fig. 1: Sample Problem 2.2: car pulled by two ropes [get207_sp2_2]'), 'Car pulled by two ropes');
  assert.equal(figTitle('Diagram 5: Example 3.1: Forces on a beam'), 'Forces on a beam');
});

test('a caption cut off mid-sentence loses its dangling ending', () => {
  assert.equal(figTitle('Fig. 4: Electric field lines: from + to – charge (strongest where lines crowd), and'),
    'Electric field lines: from + to – charge (strongest where lines crowd)');
});

test('ordinary titles are kept as written (first letter capitalised)', () => {
  assert.equal(figTitle('Graph of v against t'), 'Graph of v against t');
  assert.equal(figTitle('a car pulled by 2 ropes'), 'A car pulled by 2 ropes');
});

test('nothing left, or no caption: no title', () => {
  assert.equal(figTitle('Fig. 7'), '');
  assert.equal(figTitle(''), '');
  assert.equal(figTitle(null), '');
});
