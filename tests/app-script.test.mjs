// The app has no build step (Vercel serves public/ as it is), so this stands in for one:
// the page's inline script must parse, and the quiz helpers must load before it. Run with: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const html = readFileSync(new URL('../public/index.html', import.meta.url), 'utf8');

test("the app's inline script parses", () => {
  const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
  assert.ok(scripts.length > 0);
  for (const src of scripts) assert.doesNotThrow(() => new Function(src));
});

for (const f of ['quiz-pool.js', 'sync.js', 'quotes.js'])
  test(`${f} is loaded before the app script`, () => {
    const lib = html.indexOf(`<script src="/${f}"></script>`);
    assert.ok(lib > 0, `index.html loads /${f}`);
    assert.ok(lib < html.indexOf('<script>\n'), 'before the inline app script');
  });
