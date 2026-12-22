import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { buildPrompt, SPLIT_TEXT, SPLIT_DONE_TEXT } from '../lib/prompt.mjs';

const rolesDir = fileURLToPath(new URL('../../ai-roles/', import.meta.url));
const ctx = { repo: 'me/sandbox', issue: 42, branch: 'ai/issue-42', iteration: 2, checks: ['flutter analyze', 'supabase test db'] };
const read = (f) => readFileSync(rolesDir + f, 'utf8');

test('prompt contains common rules, role text and context', () => {
  const p = buildPrompt('test', ctx, rolesDir);
  assert.ok(p.includes(read('_common.md')));
  assert.ok(p.includes(read('tester.md')));
  assert.ok(p.includes('me/sandbox'));
  assert.ok(p.includes('42'));
  assert.ok(p.includes('ai/issue-42'));
  assert.ok(p.includes('tests_passed'));
  assert.ok(p.includes('tests_failed'));
});

test('requirements prompt demands the minimum criteria and asks for approval', () => {
  const p = buildPrompt('requirements', ctx, rolesDir);
  for (const word of ['Goal', 'Expected behavior', 'Scope', 'Success criterion', '/approve', 'Assumption:']) {
    assert.ok(p.includes(word), word);
  }
});

test('developer prompt contains nothing specific to one project', () => {
  assert.doesNotMatch(buildPrompt('develop', ctx, rolesDir), /team_work_time|teamworktime/i);
});

test('prompt tells the agent the exact comment header of its role', () => {
  assert.ok(buildPrompt('review', ctx, rolesDir).includes('**🔍 Reviewer**'));
  assert.ok(!buildPrompt('review', ctx, rolesDir).includes('**🧪 Tester**'));
  assert.ok(buildPrompt('security', ctx, rolesDir).includes('**🛡️ Security Reviewer**'));
});

test('unknown phase throws', () => {
  assert.throws(() => buildPrompt('deploy', ctx, rolesDir));
});

test('context lists every project check', () => {
  const p = buildPrompt('develop', ctx, rolesDir);
  assert.match(p, /Project checks/);
  assert.ok(p.includes('- `flutter analyze`') && p.includes('- `supabase test db`'));
});

test('missing checks throw', () => {
  assert.throws(() => buildPrompt('develop', { ...ctx, checks: [] }, rolesDir), /checks/);
  assert.throws(() => buildPrompt('develop', { ...ctx, checks: undefined }, rolesDir), /checks/);
});

test('role prompts name no language or project', () => {
  for (const f of ['_common.md', 'developer.md', 'tester.md', 'reviewer.md', 'security-reviewer.md', 'requirements-engineer.md']) {
    assert.doesNotMatch(read(f), /flutter|dart|supabase|teamworktime/i, f);
  }
});

test('common rules point to the project CLAUDE.md', () => {
  assert.ok(read('_common.md').includes('CLAUDE.md'));
});

test('requirements prompt neither lists nor needs project checks', () => {
  assert.doesNotMatch(buildPrompt('requirements', ctx, rolesDir), /Project checks/);
  assert.doesNotThrow(() => buildPrompt('requirements', { ...ctx, checks: [] }, rolesDir));
});

test('context names the turn limit of the role', () => {
  assert.ok(buildPrompt('develop', ctx, rolesDir).includes('- Turn limit: 60 tool calls'));
  assert.ok(buildPrompt('review', ctx, rolesDir).includes('- Turn limit: 30 tool calls'));
});

test('common rules steer file changes to the file tools and forbid shell chains', () => {
  const c = read('_common.md');
  for (const word of ['`Write`', '`Edit`', 'Never use `cd`', 'No command chains', 'no pipes', '`timeout <seconds>`', '`wip:`']) {
    assert.ok(c.includes(word), word);
  }
});

test('tester prompt is adversarial and runs a counter-check', () => {
  const p = buildPrompt('test', ctx, rolesDir);
  for (const text of ['.ai-baseline', 'git restore --source=<base> --worktree', 'git restore --source=HEAD --worktree -- .', 'What I tried to break', 'partly met', 'git merge-base origin/main HEAD', '--no-renames', 'git clean -f --', 'in one run', 'turn limit']) {
    assert.ok(p.includes(text), text);
  }
});

test('tester prompt covers every variant of a criterion and attacks every production file', () => {
  const p = buildPrompt('test', ctx, rolesDir);
  for (const text of ['every variant', 'variant table', 'A variant without a test', 'Every changed production file', 'missing attacking test']) {
    assert.ok(p.includes(text), text);
  }
});

test('tester prompt attacks flows, follows values to the end and proves that tests can fail', () => {
  const p = read('tester.md');
  for (const text of ['**Attack flows, not only inputs.**', 'states and events', 'at least three flows', 'two or more events', 'other devices', 'Follow every result to its end', 'is not a reason', 'New behavior: break the code', 'must turn red', 'Changed behavior: counter-check', 'After a fix', 'at least one new flow', 'flow table']) {
    assert.ok(p.includes(text), text);
  }
  // Step 6 is referenced by number from other prompts and covers both proofs.
  assert.match(p, /^6\. \*\*Prove that the tests can fail\.\*\*/m);
});

test('reviewer prompts explain blocked and the test report', () => {
  for (const phase of ['review', 'security']) {
    const p = buildPrompt(phase, ctx, rolesDir);
    assert.ok(p.includes('`approved`, `changes_requested`, `blocked`'), phase);
    assert.match(p, /cannot run/, phase);
    assert.match(p, /gh issue comment/, phase);
    assert.match(p, /not tested/, phase);
  }
  assert.match(buildPrompt('review', ctx, rolesDir), /test report/);
});

test('reviewers verify ticked criteria and do not block on failures the change causes', () => {
  assert.match(buildPrompt('review', ctx, rolesDir), /checked box is not evidence/);
  for (const phase of ['review', 'security']) {
    const p = buildPrompt(phase, ctx, rolesDir);
    assert.match(p, /could be caused by this change/, phase);
    assert.match(p, /cannot start or inspect services/, phase);
  }
});

test('reviewer prompts know follow-up findings', () => {
  for (const phase of ['review', 'security']) {
    const p = buildPrompt(phase, ctx, rolesDir);
    for (const text of ['**follow-up**', 'followUps', 'resolvedFollowUps', 'Follow-ups']) assert.ok(p.includes(text), `${phase}: ${text}`);
  }
  assert.match(buildPrompt('security', ctx, rolesDir), /medium or higher/);
});

test('reviewers report pre-existing problems as follow-ups and never create issues', () => {
  for (const phase of ['review', 'security']) assert.match(buildPrompt(phase, ctx, rolesDir), /Never create issues yourself/, phase);
  assert.match(buildPrompt('security', ctx, rolesDir), /Pre-existing problems/);
});

test('requirements engineer estimates size and highlights risky assumptions', () => {
  const p = buildPrompt('requirements', ctx, rolesDir);
  for (const text of ['more than 10 acceptance criteria', 'more than 2 layers', 'Proposal: split', 'Please check especially', 'worked example', 'never create issues', 'already declined a split', 'not in the AI block', 'needs_clarification` with your corrected rule']) {
    assert.ok(p.includes(text), text);
  }
});

test('requirements prompt tells the engineer to split only when allow_split is on and the issue was not split yet', () => {
  assert.ok(buildPrompt('requirements', { ...ctx, allowSplit: true, splitDone: false }, rolesDir).includes(SPLIT_TEXT));
  assert.ok(!buildPrompt('requirements', { ...ctx, allowSplit: false }, rolesDir).includes(SPLIT_TEXT));
  assert.ok(!buildPrompt('requirements', ctx, rolesDir).includes(SPLIT_TEXT));
  assert.ok(!buildPrompt('develop', { ...ctx, allowSplit: true }, rolesDir).includes(SPLIT_TEXT));
});

test('an issue that was already split is not split again', () => {
  const p = buildPrompt('requirements', { ...ctx, allowSplit: true, splitDone: true }, rolesDir);
  assert.ok(!p.includes(SPLIT_TEXT));
  assert.ok(p.includes(SPLIT_DONE_TEXT));
  assert.match(SPLIT_DONE_TEXT, /Do not split it again/);
});

test('split text asks for the parts in the result file and forbids creating issues', () => {
  for (const word of ['"split"', '.ai-result.json', 'first part', 'do not create issues']) assert.ok(SPLIT_TEXT.includes(word), word);
});

test('split text marks the later parts as out of scope of this issue', () => {
  assert.ok(SPLIT_TEXT.includes('Scope'));
  assert.ok(SPLIT_TEXT.includes('not part of this issue'));
});

const BUG_PHASES = { requirements: 'requirements-engineer.md', develop: 'developer.md', test: 'tester.md' };

test('bug flow adds its text only to bug issues', () => {
  for (const [phase, file] of Object.entries(BUG_PHASES)) {
    const extra = read(`bug/${file}`);
    assert.ok(buildPrompt(phase, { ...ctx, bug: true }, rolesDir).includes(extra), phase);
    assert.ok(!buildPrompt(phase, ctx, rolesDir).includes(extra), phase);
    assert.doesNotMatch(extra, /flutter|dart|supabase|teamworktime/i, phase);
  }
  for (const phase of ['review', 'security']) {
    assert.equal(buildPrompt(phase, { ...ctx, bug: true }, rolesDir), buildPrompt(phase, ctx, rolesDir));
  }
});

test('bug prompts demand reproduction, a separate red test and proof', () => {
  const has = (phase, texts) => {
    const p = read(`bug/${BUG_PHASES[phase]}`);
    for (const text of texts) assert.ok(p.includes(text), `${phase}: ${text}`);
  };
  has('requirements', ['**Reproduction**', '**Actual behavior**', '**Version / environment**', 'A regression test exists that fails without the fix']);
  has('develop', ['test: reproduce', 'stubs', 'already contains part of the fix', 'needs_clarification', 'decided by a person']);
  has('test', ['may not be skipped', 'not even if the tests do not compile on the base', 'before you break any code yourself', 'does not compile', 'every changed file except the regression test', 'test commit', 'without this proof', 'decided by a person']);
});

test('only an allowed bug run may skip the approval', () => {
  const allowed = /may be skipped/;
  assert.match(buildPrompt('requirements', { ...ctx, bug: true, skipBugApproval: true }, rolesDir), allowed);
  assert.doesNotMatch(buildPrompt('requirements', { ...ctx, bug: true }, rolesDir), allowed);
  assert.doesNotMatch(buildPrompt('requirements', { ...ctx, skipBugApproval: true }, rolesDir), allowed);
});
