import { test } from 'node:test';
import assert from 'node:assert/strict';
import { planFinish, planResume, planApprove, planRevise } from '../lib/finish.mjs';

const ok = (status) => ({ ok: true, status, summary: 's' });
const st = (phase, iteration = 0, resume = null) => ({ phase, iteration, resume });

test('requirements done waits for approval, not develop', () => {
  const p = planFinish(st('requirements'), 'requirements', ok('done'));
  assert.deepEqual(p, { state: st('awaiting-approval', 0), removeLabel: 'ai:requirements', addLabel: 'ai:awaiting-approval', markReady: false, failureComment: null });
});

test('approve starts develop without counting an iteration', () => {
  const p = planApprove(st('awaiting-approval', 0));
  assert.deepEqual(p, { state: st('develop', 0), removeLabel: 'ai:awaiting-approval', addLabel: 'ai:develop' });
});

test('revise returns to requirements without counting an iteration', () => {
  const p = planRevise(st('awaiting-approval', 0));
  assert.deepEqual(p, { state: { ...st('requirements', 0), revised: true }, removeLabel: 'ai:awaiting-approval', addLabel: 'ai:requirements' });
});

test('develop done moves to test', () => {
  const p = planFinish(st('develop', 1), 'develop', ok('done'));
  assert.equal(p.addLabel, 'ai:test');
  assert.equal(p.state.iteration, 1);
});

test('needs_clarification waits for a human and remembers the phase', () => {
  const p = planFinish(st('requirements'), 'requirements', ok('needs_clarification'));
  assert.equal(p.addLabel, 'ai:needs-human');
  assert.equal(p.state.resume, 'requirements');
  assert.equal(p.state.phase, 'needs-human');
});

test('going back to develop counts an iteration', () => {
  const p = planFinish(st('review', 4), 'review', ok('changes_requested'));
  assert.equal(p.addLabel, 'ai:develop');
  assert.equal(p.state.iteration, 5);
  assert.equal(p.failureComment, null);
});

test('exceeding max iterations fails', () => {
  const p = planFinish(st('test', 5), 'test', ok('tests_failed'));
  assert.equal(p.addLabel, 'ai:failed');
  assert.equal(p.state.phase, 'failed');
  assert.match(p.failureComment, /<!-- ai-agent -->/);
  assert.match(p.failureComment, /5/);
});

test('review approved hands over to the security review without marking the PR ready', () => {
  const p = planFinish(st('review', 2), 'review', ok('approved'));
  assert.equal(p.addLabel, 'ai:security');
  assert.equal(p.markReady, false);
  assert.equal(p.state.iteration, 2);
});

test('security approved marks the PR ready', () => {
  const p = planFinish(st('security', 2), 'security', ok('approved'));
  assert.equal(p.removeLabel, 'ai:security');
  assert.equal(p.addLabel, 'ai:ready-to-merge');
  assert.equal(p.markReady, true);
});

test('security findings go back to develop and count an iteration', () => {
  const p = planFinish(st('security', 1), 'security', ok('changes_requested'));
  assert.equal(p.addLabel, 'ai:develop');
  assert.equal(p.state.iteration, 2);
});

test('security findings beyond max iterations fail', () => {
  const p = planFinish(st('security', 5), 'security', ok('changes_requested'));
  assert.equal(p.addLabel, 'ai:failed');
});

for (const [phase, iteration] of [['review', 5], ['security', 2]]) {
  test(`blocked ${phase} waits for a human without counting an iteration`, () => {
    const p = planFinish(st(phase, iteration), phase, ok('blocked'));
    assert.equal(p.addLabel, 'ai:needs-human');
    assert.equal(p.removeLabel, `ai:${phase}`);
    assert.deepEqual(p.state, st('needs-human', iteration, phase));
    assert.equal(p.failureComment, null);
    assert.equal(p.markReady, false);
    const r = planResume(p.state);
    assert.equal(r.addLabel, `ai:${phase}`);
    assert.deepEqual(r.state, st(phase, iteration));
  });
}

test('invalid result fails with the error in the comment', () => {
  const p = planFinish(st('develop'), 'develop', { ok: false, error: 'Result file .ai-result.json is missing' });
  assert.equal(p.addLabel, 'ai:failed');
  assert.equal(p.removeLabel, 'ai:develop');
  assert.match(p.failureComment, /missing/);
  assert.match(p.failureComment, /<!-- ai-agent -->/);
});

test('missing state starts from defaults', () => {
  const p = planFinish(null, 'develop', ok('done'));
  assert.deepEqual(p.state, st('test', 0));
});

test('resume returns to the remembered phase', () => {
  const p = planResume(st('needs-human', 1, 'develop'));
  assert.deepEqual(p, { state: st('develop', 1, null), removeLabel: 'ai:needs-human', addLabel: 'ai:develop' });
});

test('resume without remembered phase falls back to requirements', () => {
  assert.equal(planResume(null).addLabel, 'ai:requirements');
});

test('failure comment says where the unfinished work was saved', () => {
  const failed = { ok: false, error: 'Result file .ai-result.json is missing' };
  const p = planFinish(st('develop'), 'develop', failed, { wip: { branch: 'ai/issue-7', sha: 'abc1234' } });
  assert.match(p.failureComment, /`ai\/issue-7`/);
  assert.match(p.failureComment, /abc1234/);
  assert.doesNotMatch(planFinish(st('develop'), 'develop', failed).failureComment, /saved on branch/);
});

test('finish keeps other state fields such as the split successor', () => {
  const p = planFinish({ ...st('requirements'), next: 51, splitDone: true }, 'requirements', ok('done'));
  assert.equal(p.state.next, 51);
  assert.equal(p.state.splitDone, true);
  assert.equal(p.state.phase, 'awaiting-approval');
});

test('approval is skipped only if allowed and the reproduction is complete', () => {
  const next = (result, skipApproval) => planFinish(null, 'requirements', { ok: true, status: 'done', ...result }, { skipApproval }).addLabel;
  assert.equal(next({ reproductionComplete: true }, true), 'ai:develop');
  assert.equal(next({}, true), 'ai:awaiting-approval');
  assert.equal(next({ reproductionComplete: true }, false), 'ai:awaiting-approval');
  assert.equal(next({ status: 'needs_clarification', reproductionComplete: true }, true), 'ai:needs-human');
});

test('skipping the approval counts no iteration', () => {
  const plan = planFinish(null, 'requirements', { ok: true, status: 'done', reproductionComplete: true }, { skipApproval: true });
  assert.deepEqual(plan.state, { phase: 'develop', iteration: 0, resume: null });
});

test('after feedback by a person the approval is never skipped, also after a question', () => {
  const opts = { skipApproval: true };
  const revised = planRevise({ phase: 'awaiting-approval', iteration: 0, resume: null }).state;
  const asked = planFinish(revised, 'requirements', { ok: true, status: 'needs_clarification' }, opts).state;
  for (const state of [revised, planResume(asked).state]) {
    const plan = planFinish(state, 'requirements', { ok: true, status: 'done', reproductionComplete: true }, opts);
    assert.equal(plan.addLabel, 'ai:awaiting-approval');
  }
});

test('a split never skips the approval, also for a bug with a complete reproduction', () => {
  const done = { ok: true, status: 'done', reproductionComplete: true };
  const split = [{ title: 'T', body: 'B' }];
  assert.equal(planFinish(null, 'requirements', { ...done, split }, { skipApproval: true }).addLabel, 'ai:awaiting-approval');
  assert.equal(planFinish({ splitParts: split }, 'requirements', done, { skipApproval: true }).addLabel, 'ai:awaiting-approval');
});
