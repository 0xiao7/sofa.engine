import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');

test('homepage opens directly on one primary heading without an intro overlay or keyboard trap', () => {
  assert.equal((html.match(/<h1\b/g) || []).length, 1);
  assert.match(html, /今天，先做<em>一題。/);
  assert.doesNotMatch(html, /class="entry-intro"|dismissEntryIntro|addEventListener\('keydown'/);
  assert.match(html, /href="#main-content"/);
  assert.match(html, /<main id="main-content" tabindex="-1">/);
});

test('homepage keeps current free-practice and pricing destinations with accessible keyboard focus', () => {
  assert.match(html, /quiz\.html\?free=1&start=1&session=1&count=5&utm_source=site&utm_medium=web&utm_campaign=free_quiz_entry/);
  assert.match(html, /pricing\.html\?utm_source=homepage&utm_medium=hero/);
  assert.match(html, /a:focus-visible/);
  assert.match(html, /summary:focus-visible/);
  assert.match(html, /prefers-reduced-motion:reduce/);
});

test('decorative effects and pretend product controls do not replace real entry points', () => {
  assert.doesNotMatch(html, /Strategic · Organized|SECTION [0-9]|MODE ·|PRACTICE MODES|★ 高頻|3 分鐘|25\.88|(?:linear|radial)-gradient/);
  assert.doesNotMatch(html, /class="hero-card"|class="hc-pill"|class="nav-mini"/);
  assert.match(html, /href="daily-question.html"/);
  assert.match(html, /href="law-updates.html"/);
  assert.match(html, /原文展示/);
});
