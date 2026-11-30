import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { releaseBump, latestVersion, nextVersion, maintenanceMajor, expectedMajor, actionRefErrors } from '../version.mjs';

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
  assert.deepEqual(nextVersion(tags, 'major'), { version: 'v2.0.0', major: 'v2', previous: 'v1.2.3', latest: true });
  assert.equal(nextVersion(tags, 'minor').version, 'v1.3.0');
  assert.equal(nextVersion(tags, 'patch').version, 'v1.2.4');
  assert.equal(nextVersion(tags, null), null);
});

test('cli prints the next version and fails without a release label', () => {
  assert.match(execFileSync('node', [script, 'next', '["release:feature"]', 'main', 'v1', 'v1.0.0'], { encoding: 'utf8', env: { ...process.env, GITHUB_OUTPUT: '' } }), /version=v1\.1\.0\nmajor=v1/);
  assert.match(execFileSync('node', [script, 'next', '["release:none"]', 'main', 'v1.0.0'], { encoding: 'utf8', env: { ...process.env, GITHUB_OUTPUT: '' } }), /version=\nmajor=/);
  assert.throws(() => execFileSync('node', [script, 'check', '[]', 'main'], { stdio: 'pipe' }));
});

const tags = ['v1', 'v1.0.0', 'v1.1.0', 'v1.1.1', 'v2', 'v2.0.0'];

test('maintenance branches are vN.x', () => {
  assert.equal(maintenanceMajor('v1.x'), 1);
  assert.equal(maintenanceMajor('v12.x'), 12);
  assert.equal(maintenanceMajor('main'), null);
  assert.equal(maintenanceMajor('v1'), null);
});

test('main continues the newest major version', () => {
  assert.deepEqual(nextVersion(tags, 'minor', 'main'), { version: 'v2.1.0', major: 'v2', previous: 'v2.0.0', latest: true });
  assert.equal(nextVersion(tags, 'patch', 'main').version, 'v2.0.1');
  assert.deepEqual(nextVersion(tags, 'major', 'main').major, 'v3');
});

test('a maintenance branch only counts the tags of its major version', () => {
  assert.deepEqual(nextVersion(tags, 'minor', 'v1.x'), { version: 'v1.2.0', major: 'v1', previous: 'v1.1.1', latest: false });
  assert.equal(nextVersion(tags, 'patch', 'v1.x').version, 'v1.1.2');
  assert.equal(nextVersion([...tags, 'v1.10.0'], 'patch', 'v1.x').version, 'v1.10.1');
  assert.equal(nextVersion([], 'minor', 'v3.x').previous, '');
});

test('breaking changes are only allowed on main', () => {
  assert.match(releaseBump(['release:breaking'], 'v1.x').error, /maintenance branch/);
  assert.deepEqual(releaseBump(['release:fix'], 'v1.x'), { bump: 'patch' });
  assert.deepEqual(releaseBump(['release:breaking'], 'main'), { bump: 'major' });
});

test('cli computes the version for a maintenance branch', () => {
  const out = execFileSync('node', [script, 'next', '["release:fix"]', 'v1.x', ...tags], { encoding: 'utf8', env: { ...process.env, GITHUB_OUTPUT: '' } });
  assert.match(out, /version=v1\.1\.2\nmajor=v1\nprevious=v1\.1\.1\nlatest=false/);
});

test('consumers must reference the major version this PR releases into', () => {
  assert.equal(expectedMajor(tags, 'patch', 'main'), 2);
  assert.equal(expectedMajor(tags, null, 'main'), 2);
  assert.equal(expectedMajor(tags, 'major', 'main'), 3);
  assert.equal(expectedMajor(tags, 'minor', 'v1.x'), 1);
  assert.equal(expectedMajor([], 'minor', 'v3.x'), 3);
  assert.equal(expectedMajor([], 'minor', 'main'), null);
});

test('route and run references in consumer files must use the expected major', () => {
  const ok = 'uses: o/github-ai-development/route@v2\n  uses: o/github-ai-development/run@v2';
  assert.deepEqual(actionRefErrors({ 'a.yml': ok }, 2), []);
  const errors = actionRefErrors({ 'a.yml': ok.replace('run@v2', 'run@v1'), 'README.md': 'no refs' }, 2);
  assert.equal(errors.length, 2);
  assert.match(errors[0], /a\.yml: run@v1, expected @v2/);
  assert.match(errors[1], /README\.md: no route\/run reference/);
});

test('cli check fails when the template references an outdated major version', () => {
  assert.throws(() => execFileSync('node', [script, 'check', '["release:fix"]', 'main', 'v99', 'v99.0.0'], { encoding: 'utf8', stdio: 'pipe' }), (e) => /expected @v99/.test(e.stdout));
  assert.match(execFileSync('node', [script, 'check', '["release:fix"]', 'main'], { encoding: 'utf8' }), /release label ok/);
});
