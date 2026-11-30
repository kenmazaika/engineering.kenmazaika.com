import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = new URL('..', import.meta.url).pathname;
execFileSync('npm', ['run', 'build'], { cwd: root, stdio: 'pipe' });

const cases = [
  {
    page: join(root, 'dist/index.html'),
    list: 'newsletter',
    description: 'homepage newsletter form',
  },
  {
    page: join(root, 'dist/popup-test/index.html'),
    list: 'newsletter',
    description: 'general popup',
  },
  {
    page: join(root, 'dist/popup-start-test/index.html'),
    list: 'start',
    description: 'five-part Start popup',
  },
  {
    page: join(root, 'dist/popup-obsidian-test/index.html'),
    list: 'loop',
    description: 'seven-part Obsidian popup',
  },
];

for (const { page, list, description } of cases) {
  const html = readFileSync(page, 'utf8');
  assert.match(html, /<form[^>]+action="\/api\/subscribe"/, `${description} should use the first-party subscribe endpoint`);
  assert.match(html, /<input[^>]+type="email"[^>]+name="fields\[email\]"/, `${description} should collect an email address`);
  assert.match(
    html,
    new RegExp(`<input[^>]+type="hidden"[^>]+name="list"[^>]+value="${list}"`),
    `${description} should route to the ${list} list`,
  );
}

console.log('Newsletter forms route General, Start, and Obsidian signups through the first-party endpoint.');
