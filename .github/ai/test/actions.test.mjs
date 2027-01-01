import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const repoPath = (f) => fileURLToPath(new URL(`../../../${f}`, import.meta.url));
const read = (f) => readFileSync(repoPath(f), 'utf8');

test('route action declares its input and outputs', () => {
  const y = read('route/action.yml');
  assert.match(y, /using: composite/);
  for (const k of ['github_token:', 'run:', 'phase:', 'issue:', 'role_name:']) assert.ok(y.includes(k), k);
});

test('run action declares all inputs', () => {
  const y = read('run/action.yml');
  assert.match(y, /using: composite/);
  for (const k of ['github_token:', 'job_status:', 'claude_code_oauth_token:', 'anthropic_api_key:', 'checks:', 'ci_checks:', 'ci_wait_minutes:', 'tools:']) assert.ok(y.includes(k), k);
});

test('actions contain nothing project-specific and the reusable workflow is gone', () => {
  for (const f of ['route/action.yml', 'run/action.yml']) assert.doesNotMatch(read(f), /flutter|dart|supabase|teamworktime/i, f);
  assert.ok(!existsSync(repoPath('.github/workflows/orchestrate.yml')));
});

test('run action reads CI with the workflow token before the agent starts and fails without a result', () => {
  const y = read('run/action.yml');
  assert.ok(y.includes('CI_TOKEN: ${{ github.token }}'));
  assert.ok(y.indexOf('cli.mjs" ci "$PHASE"') < y.indexOf('name: Run agent'));
  assert.match(y, /cli\.mjs" ci "\$PHASE"; then\n\s+stop /);
});

test('composite steps do not use continue-on-error', () => {
  for (const f of ['route/action.yml', 'run/action.yml']) assert.doesNotMatch(read(f), /continue-on-error/, f);
});

test('template wires route, setup and run correctly', () => {
  const y = read('templates/workflows/ai-development.yml');
  // The major version itself is checked against the release tags by .github/release/version.mjs check.
  const route = /github-ai-development\/route@(v\d+)/.exec(y)?.[1];
  assert.ok(route, 'route reference');
  assert.ok(y.includes(`github-ai-development/run@${route}`), 'run uses the same major version as route');
  assert.match(y, /if: always\(\) && steps\.ai\.outputs\.run == 'true'/);
  assert.ok(y.includes('job_status: ${{ job.status }}'));
  assert.ok(!y.includes('orchestrate.yml'));
});

test('run keeps the project Node version and uses the orchestrator Node from route', () => {
  assert.doesNotMatch(read('run/action.yml'), /actions\/setup-node/);
  assert.match(read('route/action.yml'), /AI_NODE=.*>> "\$GITHUB_ENV"/);
  assert.doesNotMatch(read('run/action.yml'), /^\s+run: node /m);
});

test('run uses a five-minute prompt cache unless the project selects one hour', () => {
  const y = read('run/action.yml');
  assert.match(y, /  prompt_cache_ttl:\n(?:    .*\n)*?    default: '5m'/);
  const ready = y.split('- name: Check preconditions')[1].split('- name: Install Claude Code')[0];
  assert.ok(ready.includes('CACHE_TTL: ${{ inputs.prompt_cache_ttl }}'));
  assert.match(ready, /"\$CACHE_TTL" != "5m" \] && \[ "\$CACHE_TTL" != "1h" \]; then\s+stop /);
  const agent = y.split('- name: Run agent')[1].split('- name: Finish')[0];
  assert.ok(agent.includes('CLAUDE_CODE_PROMPT_CACHE_TTL: ${{ inputs.prompt_cache_ttl }}'));
  assert.ok(read('templates/workflows/ai-development.yml').includes("prompt_cache_ttl: '1h'"));
});

test('run never trusts a leftover result file and fails visibly without an agent', () => {
  const y = read('run/action.yml');
  assert.ok(y.includes('rm -f .ai-result.json'));
  assert.ok(y.includes('AI_SETUP_ERROR: ${{ steps.ready.outputs.reason }}'));
  assert.match(y, /if: always\(\) && steps\.ready\.outputs\.agent != 'true'\n\s+shell: bash\n\s+run: exit 1/);
});

test('actions use no job context, which composite actions cannot evaluate (not even in descriptions)', () => {
  for (const f of ['route/action.yml', 'run/action.yml']) assert.doesNotMatch(read(f), /\$\{\{\s*job\./, f);
});

test('template names every phase in the run name', () => {
  const y = read('templates/workflows/ai-development.yml');
  assert.ok(y.includes("github.event.label.name == 'ai:security' && 'Security Reviewer'"));
});

test('run streams agent progress and keeps the result event for Finish', () => {
  const y = read('run/action.yml');
  assert.ok(y.includes('--output-format stream-json --verbose'));
  assert.ok(y.includes('progress.jq'));
  assert.match(y, /select\(\.type == "result"\)/);
  assert.ok(existsSync(repoPath('run/progress.jq')));
});

test('run fails visibly when the agent ran but reported no valid result', () => {
  const y = read('run/action.yml');
  assert.match(y, /- name: Finish\n\s+id: finish\n/);
  assert.match(y, /if: always\(\) && steps\.ready\.outputs\.agent == 'true' && steps\.finish\.outputs\.ok != 'true'/);
});

test('run passes allow_split (off by default) to prompt and finish', () => {
  const y = read('run/action.yml');
  assert.match(y, /allow_split:\n(\s+\w+:.*\n)*?\s+default: 'false'/);
  assert.equal(y.split('AI_ALLOW_SPLIT: ${{ inputs.allow_split }}').length - 1, 2);
});

test('route handles the chain without an agent', () => {
  assert.ok(read('route/action.yml').includes('"resume","approve","revise","chain"'));
});

test('template listens to closed issues for the split chain and documents allow_split', () => {
  const y = read('templates/workflows/ai-development.yml');
  assert.ok(y.includes('types: [labeled, closed]'));
  assert.ok(y.includes('allow_split:'));
  const chain = y.indexOf("github.event.action == 'closed' && 'Chain'");
  assert.ok(chain !== -1, 'run name for the chain');
  assert.ok(chain < y.indexOf("github.event.label.name == 'ai-development'"), 'before the label cases');
});

test('run can skip the approval of bugs, off by default, for prompt and finish', () => {
  const y = read('run/action.yml');
  assert.match(y, /skip_bug_approval:\n(?:.*\n){2}    default: 'false'/);
  assert.equal(y.split('AI_SKIP_BUG_APPROVAL: ${{ inputs.skip_bug_approval }}').length - 1, 2);
});

test('bug issue template asks for the bug criteria and never starts the AI itself', () => {
  const y = read('templates/ISSUE_TEMPLATE/bug.yml');
  assert.match(y, /^labels: \[bug\]$/m);
  for (const id of ['reproduction', 'expected', 'actual', 'environment']) assert.match(y, new RegExp(`id: ${id}\\n`), id);
  assert.equal(y.match(/required: true/g).length, 4);
});

test('a reviewer can wait for CI without holding the runner', () => {
  const route = read('route/action.yml');
  assert.match(route, /\n  ci_checks:\n(?:.*\n)+?    default: ''\n/);
  assert.ok(route.includes('AI_CI_CHECKS: ${{ inputs.ci_checks }}'));
  assert.ok(route.includes('CI_TOKEN: ${{ github.token }}'));
  // The run action routes the same event again and must not let the phase wait a second time.
  const step = read('run/action.yml').split('- name: Check preconditions')[0].split('- name: Route event')[1];
  assert.doesNotMatch(step, /AI_CI_CHECKS/);
  const y = read('templates/workflows/ai-development.yml');
  assert.match(y, /# workflow_run:\n/);
  assert.match(y, /# schedule:\n/);
  assert.match(y, /group: \$\{\{ github\.event_name == 'workflow_run' && format\('ai-ci-/);
  assert.match(y, /if: github\.event_name != 'workflow_run' \|\| startsWith\(github\.event\.workflow_run\.head_branch, 'ai\/issue-'\)/);
});
