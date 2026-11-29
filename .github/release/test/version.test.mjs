import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { releaseBump, latestVersion, nextVersion } from '../version.mjs';

const script = fileURLToPath(new URL('../version.mjs', import.meta.url));

test('exactly one release label decides the bump', () => {
  assert.deepEqual(releaseBump(['enhancement', 'release:breaking']), { bump: 'major' });
  assert.deepEqual(releaseBump(['release:feature']), { bump: 'minor' });
  assert.deepEqual(releaseBump(['release:fix']), { bump: 'patch' });
  assert.deepEqual(releaseBump(['release:none']), { bump: null });
});

test('missing or several release labels are an error', () => {
  assert.match(releaseBump([]).error, /No release label/);
  assert.match(releaseBump(['bug']).error, /release:breaking, release:feature, release:fix, release:none/);
  assert.match(releaseBump(['release:fix', 'release:none']).error, /Several release labels/);
});

test('latest version ignores major tags and sorts numerically', () => {
  assert.deepEqual(latestVersion(['v1', 'v1.0.0', 'v1.9.0', 'v1.10.0', 'v2', 'foo']), [1, 10, 0]);
  assert.deepEqual(latestVersion([]), [0, 0, 0]);
});

test('next version per bump, with the major tag that moves along', () => {
  const tags = ['v1', 'v1.0.0', 'v1.2.3'];
  assert.deepEqual(nextVersion(tags, 'major'), { version: 'v2.0.0', major: 'v2' });
  assert.deepEqual(nextVersion(tags, 'minor'), { version: 'v1.3.0', major: 'v1' });
  assert.deepEqual(nextVersion(tags, 'patch'), { version: 'v1.2.4', major: 'v1' });
  assert.equal(nextVersion(tags, null), null);
});

test('cli prints the next version and fails without a release label', () => {
  assert.match(execFileSync('node', [script, 'next', '["release:feature"]', 'v1', 'v1.0.0'], { encoding: 'utf8', env: { ...process.env, GITHUB_OUTPUT: '' } }), /version=v1\.1\.0\nmajor=v1/);
  assert.match(execFileSync('node', [script, 'next', '["release:none"]', 'v1.0.0'], { encoding: 'utf8', env: { ...process.env, GITHUB_OUTPUT: '' } }), /version=\nmajor=/);
  assert.throws(() => execFileSync('node', [script, 'check', '[]'], { stdio: 'pipe' }));
});
