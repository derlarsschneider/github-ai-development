import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { shouldSaveWip, wipCommitMessage, agentStopReason } from '../lib/wip.mjs';
import { saveWip } from '../lib/git.mjs';

const failed = { ok: false, error: 'Result file .ai-result.json is missing' };

test('unfinished work is saved only for code phases after a real agent run', () => {
  assert.equal(shouldSaveWip({ phase: 'develop', agentRan: true, result: failed }), true);
  assert.equal(shouldSaveWip({ phase: 'test', agentRan: true, result: failed }), true);
  assert.equal(shouldSaveWip({ phase: 'review', agentRan: true, result: failed }), false);
  assert.equal(shouldSaveWip({ phase: 'requirements', agentRan: true, result: failed }), false);
  assert.equal(shouldSaveWip({ phase: 'develop', agentRan: false, result: failed }), false);
  assert.equal(shouldSaveWip({ phase: 'develop', agentRan: true, result: { ok: true, status: 'done' } }), false);
});

test('wip commit message starts with wip: and names role and reason', () => {
  const m = wipCommitMessage('develop', 'turn limit');
  assert.match(m, /^wip: unfinished Developer run\n\n/);
  assert.match(m, /turn limit/);
});

test('stop reason explains the turn limit and ignores normal ends', () => {
  assert.match(agentStopReason('{"type":"result","subtype":"error_max_turns"}', 'develop'), /turn limit of 60/);
  assert.match(agentStopReason('{"subtype":"error_during_execution"}', 'test'), /error_during_execution/);
  assert.equal(agentStopReason('{"subtype":"success"}', 'develop'), null);
  assert.equal(agentStopReason(null, 'develop'), null);
  assert.equal(agentStopReason('not json', 'develop'), null);
});

// Integration: a working copy with a bare "origin", like the checkout in the workflow.
function repoWithRemote() {
  const dir = mkdtempSync(join(tmpdir(), 'ai-wip-'));
  const remote = join(dir, 'remote.git');
  const work = join(dir, 'work');
  const run = (cwd, ...args) => execFileSync('git', args, { cwd, encoding: 'utf8' }).trim();
  run(dir, 'init', '-q', '--bare', '-b', 'main', remote);
  run(dir, 'clone', '-q', remote, work);
  for (const [k, v] of [['user.name', 'T'], ['user.email', 't@example.com'], ['commit.gpgsign', 'false']]) run(work, 'config', k, v);
  writeFileSync(join(work, '.gitignore'), 'build/\n');
  writeFileSync(join(work, 'a.txt'), 'a\n');
  run(work, 'add', '-A');
  run(work, 'commit', '-q', '-m', 'init');
  run(work, 'push', '-q', 'origin', 'main');
  run(work, 'checkout', '-q', '-b', 'ai/issue-1');
  return { dir, remote, work, run };
}

function inRepo(work, fn) {
  const cwd = process.cwd();
  process.chdir(work);
  try {
    return fn();
  } finally {
    process.chdir(cwd);
  }
}

test('saveWip commits changes, skips workflow files and ignored files, and pushes the branch', () => {
  const { dir, remote, work, run } = repoWithRemote();
  try {
    writeFileSync(join(work, 'a.txt'), 'changed\n');
    writeFileSync(join(work, 'new.txt'), 'new\n');
    writeFileSync(join(work, '.ai-result.json'), '{}');
    writeFileSync(join(work, '.ai-body.md'), 'body');
    mkdirSync(join(work, 'build'));
    writeFileSync(join(work, 'build', 'out.bin'), 'x');

    const saved = inRepo(work, () => saveWip('ai/issue-1', 'wip: test'));
    assert.ok(saved?.sha);
    assert.equal(saved.committed, true);
    const files = run(remote, 'show', '--name-only', '--format=', 'ai/issue-1').split('\n').sort();
    assert.deepEqual(files, ['a.txt', 'new.txt']);
    assert.equal(run(remote, 'log', '-1', '--format=%s', 'ai/issue-1'), 'wip: test');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('saveWip pushes commits the agent made but did not push', () => {
  const { dir, remote, work, run } = repoWithRemote();
  try {
    writeFileSync(join(work, 'b.txt'), 'b\n');
    run(work, 'add', 'b.txt');
    run(work, 'commit', '-q', '-m', 'feat: b');
    const saved = inRepo(work, () => saveWip('ai/issue-1', 'wip: test'));
    assert.equal(saved.committed, false);
    assert.equal(run(remote, 'log', '-1', '--format=%s', 'ai/issue-1'), 'feat: b');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('saveWip does nothing without changes or new commits', () => {
  const { dir, remote, work, run } = repoWithRemote();
  try {
    assert.equal(inRepo(work, () => saveWip('ai/issue-1', 'wip: test')), null);
    assert.equal(run(remote, 'branch', '--list', 'ai/issue-1'), '');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
