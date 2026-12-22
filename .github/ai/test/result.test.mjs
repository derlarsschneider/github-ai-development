import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseResult, setupFailedResult, finishResult } from '../lib/result.mjs';

test('valid result is accepted', () => {
  const r = parseResult('{"status":"tests_failed","summary":"2 Tests rot"}', 'test');
  assert.deepEqual(r, { ok: true, status: 'tests_failed', summary: '2 Tests rot' });
});

test('missing file is rejected', () => {
  const r = parseResult(null, 'develop');
  assert.equal(r.ok, false);
  assert.match(r.error, /missing/i);
});

test('invalid JSON is rejected', () => {
  assert.equal(parseResult('{status: done', 'develop').ok, false);
});

test('status not allowed for the phase is rejected', () => {
  const r = parseResult('{"status":"approved","summary":"x"}', 'test');
  assert.equal(r.ok, false);
  assert.match(r.error, /approved/);
});

test('blocked is allowed for reviewers only', () => {
  assert.equal(parseResult('{"status":"blocked","summary":"x"}', 'review').ok, true);
  assert.equal(parseResult('{"status":"blocked","summary":"x"}', 'security').ok, true);
  assert.equal(parseResult('{"status":"blocked","summary":"x"}', 'test').ok, false);
});

const withFollowUps = (extra) => JSON.stringify({ status: 'approved', summary: 'x', ...extra });

test('reviewers may report follow-ups and resolved follow-ups', () => {
  const r = parseResult(withFollowUps({ followUps: [{ title: 'T', body: 'B', severity: 'medium' }], resolvedFollowUps: ['F1'] }), 'review');
  assert.equal(r.ok, true);
  assert.deepEqual(r.followUps, [{ title: 'T', body: 'B', severity: 'medium' }]);
  assert.deepEqual(r.resolved, ['F1']);
});

test('results without follow-ups have empty lists', () => {
  const r = parseResult(withFollowUps({}), 'security');
  assert.deepEqual([r.followUps, r.resolved], [[], []]);
});

test('invalid follow-ups are rejected', () => {
  for (const extra of [
    { followUps: {} },
    { followUps: [{ title: '', body: 'B' }] },
    { followUps: [{ title: 'T', body: 'B', severity: 'urgent' }] },
    { resolvedFollowUps: ['x1'] },
  ]) {
    assert.equal(parseResult(withFollowUps(extra), 'review').ok, false, JSON.stringify(extra));
  }
});

test('only reviewers may report follow-ups', () => {
  const r = parseResult(JSON.stringify({ status: 'tests_passed', summary: 'x', followUps: [] }), 'test');
  assert.equal(r.ok, false);
  assert.match(r.error, /followUps/);
});

test('missing summary is rejected', () => {
  assert.equal(parseResult('{"status":"done"}', 'develop').ok, false);
});

test('non-object JSON is rejected', () => {
  assert.equal(parseResult('"done"', 'develop').ok, false);
  assert.equal(parseResult('null', 'develop').ok, false);
});

test('setup failure is a failed result that names the job status', () => {
  const r = setupFailedResult('failure');
  assert.equal(r.ok, false);
  assert.match(r.error, /project environment/i);
  assert.match(r.error, /failure/);
});

test('finishResult ignores a leftover result file when no agent ran', () => {
  const stale = '{"status":"done","summary":"old"}';
  const r = finishResult({ phase: 'develop', jobStatus: 'success', setupError: 'Neither claude_code_oauth_token nor anthropic_api_key is set', resultText: stale });
  assert.equal(r.ok, false);
  assert.match(r.error, /No agent was started/);
  assert.match(r.error, /claude_code_oauth_token/);
});

test('finishResult prefers a failed job status over everything else', () => {
  const r = finishResult({ phase: 'develop', jobStatus: 'failure', setupError: '', resultText: '{"status":"done","summary":"x"}' });
  assert.match(r.error, /project environment/i);
});

test('finishResult parses the result file after a normal agent run', () => {
  const r = finishResult({ phase: 'develop', jobStatus: 'success', setupError: '', resultText: '{"status":"done","summary":"x"}' });
  assert.deepEqual(r, { ok: true, status: 'done', summary: 'x' });
});

test('requirements result keeps a valid split', () => {
  const r = parseResult(JSON.stringify({ status: 'done', summary: 's', split: [{ title: 'T', body: 'B' }] }), 'requirements');
  assert.deepEqual(r.split, [{ title: 'T', body: 'B' }]);
  assert.equal(r.splitWarning, undefined);
});

test('an invalid split is dropped with a warning, the run stays ok', () => {
  const r = parseResult(JSON.stringify({ status: 'done', summary: 's', split: [] }), 'requirements');
  assert.equal(r.ok, true);
  assert.equal(r.split, undefined);
  assert.ok(r.splitWarning);
});

test('split is ignored outside the requirements phase', () => {
  const r = parseResult(JSON.stringify({ status: 'done', summary: 's', split: [{ title: 'T', body: 'B' }] }), 'develop');
  assert.equal(r.split, undefined);
});

test('a split is only taken over together with status done', () => {
  const r = parseResult(JSON.stringify({ status: 'needs_clarification', summary: 's', split: [{ title: 'T', body: 'B' }] }), 'requirements');
  assert.equal(r.split, undefined);
  assert.ok(r.splitWarning);
});

test('reproductionComplete is kept only for the requirements phase and only as a real true', () => {
  const parse = (value, phase = 'requirements') => parseResult(JSON.stringify({ status: 'done', summary: 'x', reproductionComplete: value }), phase);
  assert.equal(parse(true).reproductionComplete, true);
  for (const value of ['true', 1, false]) assert.ok(!('reproductionComplete' in parse(value)), String(value));
  assert.ok(!('reproductionComplete' in parse(true, 'develop')));
});
