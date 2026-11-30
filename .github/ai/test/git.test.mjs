import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { saveWip, BASELINE_MARKER } from '../lib/git.mjs';

const BRANCH = 'ai/issue-1';
const run = (cwd, ...args) => execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();

// A clone of a bare remote: main has lib.txt = a, the issue branch changes it to b and adds new.txt.
function setup() {
  const dir = mkdtempSync(join(tmpdir(), 'ai-git-'));
  const remote = join(dir, 'remote.git');
  const work = join(dir, 'work');
  run(dir, 'init', '-q', '--bare', '-b', 'main', remote);
  run(dir, 'clone', '-q', remote, work);
  run(work, 'config', 'user.name', 'test');
  run(work, 'config', 'user.email', 'test@example.com');
  run(work, 'switch', '-q', '-c', 'main');
  writeFileSync(join(work, 'lib.txt'), 'a\n');
  writeFileSync(join(work, 'lib.test.txt'), 't\n');
  run(work, 'add', '.');
  run(work, 'commit', '-q', '-m', 'init');
  run(work, 'push', '-q', 'origin', 'main');
  run(work, 'switch', '-q', '-c', BRANCH);
  writeFileSync(join(work, 'lib.txt'), 'b\n');
  writeFileSync(join(work, 'new.txt'), 'n\n');
  run(work, 'add', '.');
  run(work, 'commit', '-q', '-m', 'feature');
  run(work, 'push', '-q', 'origin', BRANCH);
  return { remote, work };
}

test('saveWip discards a counter-check in progress', () => {
  const { remote, work } = setup();
  writeFileSync(join(work, BASELINE_MARKER), 'counter-check running\n');
  run(work, 'restore', '--source=main', '--worktree', '--', 'lib.txt', 'new.txt');
  writeFileSync(join(work, 'extra.test.txt'), 'x\n');

  assert.equal(saveWip(BRANCH, 'wip: x', { cwd: work }), null);
  assert.equal(readFileSync(join(work, 'lib.txt'), 'utf8'), 'b\n');
  assert.ok(existsSync(join(work, 'new.txt')));
  assert.ok(!existsSync(join(work, BASELINE_MARKER)));
  assert.equal(run(remote, 'show', `${BRANCH}:lib.txt`), 'b');
  assert.equal(run(remote, 'log', '--format=%s', '-1', BRANCH), 'feature');
});

test('saveWip never commits the counter-check marker', () => {
  const { remote, work } = setup();
  writeFileSync(join(work, BASELINE_MARKER), 'counter-check running\n');
  writeFileSync(join(work, 'lib.test.txt'), 'changed\n');

  assert.equal(saveWip(BRANCH, 'wip: x', { cwd: work }), null);
  assert.equal(run(remote, 'log', '--format=%s', '-1', BRANCH), 'feature');
});

test('saveWip still pushes commits made before the counter-check', () => {
  const { remote, work } = setup();
  writeFileSync(join(work, 'lib.test.txt'), 'attack\n');
  run(work, 'commit', '-q', '-am', 'test: attack');
  writeFileSync(join(work, BASELINE_MARKER), 'counter-check running\n');
  run(work, 'restore', '--source=main', '--worktree', '--', 'lib.txt', 'new.txt');

  const saved = saveWip(BRANCH, 'wip: x', { cwd: work });
  assert.equal(saved.committed, false);
  assert.equal(run(remote, 'log', '--format=%s', '-1', BRANCH), 'test: attack');
  assert.equal(run(remote, 'show', `${BRANCH}:lib.txt`), 'b');
});

test('saveWip saves unfinished work without a marker', () => {
  const { remote, work } = setup();
  writeFileSync(join(work, 'lib.txt'), 'c\n');

  const saved = saveWip(BRANCH, 'wip: x', { cwd: work });
  assert.equal(saved.committed, true);
  assert.equal(run(remote, 'show', `${BRANCH}:lib.txt`), 'c');
});
