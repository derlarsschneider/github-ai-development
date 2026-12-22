// Runs cli.mjs against a fake gh that keeps several issues as files in a directory.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, readFileSync, rmSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, delimiter } from 'node:path';
import { fileURLToPath } from 'node:url';
import { initAiBlock, readState, writeState } from '../lib/issue-body.mjs';

const cli = fileURLToPath(new URL('../cli.mjs', import.meta.url));

// Issue n: issue-<n>.md (body), issue-<n>.json ({ title, labels, state }). Every call goes to calls.log.
const FAKE_GH = `#!${process.execPath}
const fs = require('node:fs');
const path = require('node:path');
const dir = process.env.FAKE_DIR;
const args = process.argv.slice(2);
fs.appendFileSync(path.join(dir, 'calls.log'), JSON.stringify(args) + '\\n');
const opt = (name) => { const i = args.indexOf(name); return i === -1 ? null : args[i + 1]; };
const all = (name) => args.flatMap((a, i) => (a === name ? [args[i + 1]] : []));
const meta = (n) => { const f = path.join(dir, 'issue-' + n + '.json'); return fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : { labels: [], state: 'OPEN' }; };
const saveMeta = (n, m) => fs.writeFileSync(path.join(dir, 'issue-' + n + '.json'), JSON.stringify(m));
const stdin = () => fs.readFileSync(0, 'utf8');
const [a, b, n] = args;
if (a === 'issue' && b === 'view') {
  const m = meta(n);
  console.log(JSON.stringify({ body: fs.readFileSync(path.join(dir, 'issue-' + n + '.md'), 'utf8'), labels: m.labels.map((name) => ({ name })), state: m.state, author: { login: m.author ?? 'bot' } }));
} else if (a === 'issue' && b === 'edit') {
  if (args.includes('--body-file')) fs.writeFileSync(path.join(dir, 'issue-' + n + '.md'), stdin());
  const m = meta(n);
  if (opt('--add-label')) m.labels.push(opt('--add-label'));
  if (opt('--remove-label')) m.labels = m.labels.filter((l) => l !== opt('--remove-label'));
  saveMeta(n, m);
} else if (a === 'issue' && b === 'create') {
  const counter = path.join(dir, 'counter');
  const nr = fs.existsSync(counter) ? Number(fs.readFileSync(counter, 'utf8')) : 100;
  if (String(nr) === process.env.FAKE_FAIL_CREATE_AT) { console.error('rate limit'); process.exit(1); }
  fs.writeFileSync(counter, String(nr + 1));
  fs.writeFileSync(path.join(dir, 'issue-' + nr + '.md'), stdin());
  saveMeta(nr, { title: opt('--title'), labels: all('--label'), state: 'OPEN' });
  console.log('https://github.com/o/r/issues/' + nr);
} else if (a === 'pr' && b === 'list') {
  const merged = fs.existsSync(path.join(dir, 'merged.json')) ? JSON.parse(fs.readFileSync(path.join(dir, 'merged.json'), 'utf8')) : [];
  if (opt('--state') === 'merged') console.log(String(merged.includes(opt('--head')) ? 1 : 0));
} else if (a === 'api' && b === 'user') {
  console.log('bot');
} else if (a === 'api') {
  if (process.env.FAKE_PERMISSION_FAIL) { console.error('HTTP 404'); process.exit(1); }
  console.log('admin');
} else if (a === 'issue' && b === 'comment') {
  fs.appendFileSync(path.join(dir, 'comments-' + n + '.md'), stdin() + '\\n---\\n');
}
`;

const parts = [{ title: 'A', body: 'a' }, { title: 'B', body: 'b' }, { title: 'C', body: 'c' }];
const splitResult = { status: 'done', summary: 's', split: parts };
const withState = (extra) => writeState(initAiBlock('Text', 'ai/issue-7'), { phase: 'requirements', iteration: 0, resume: null, ...extra });

// issues: { <n>: { body, labels?, state? } }. Returns readers for the state after the command.
function run(args, issues, { result, env = {}, counter, merged = ['ai/issue-7'], event } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'ai-split-'));
  for (const [n, issue] of Object.entries(issues)) {
    writeFileSync(join(dir, `issue-${n}.md`), issue.body);
    writeFileSync(join(dir, `issue-${n}.json`), JSON.stringify({ labels: issue.labels ?? [], state: issue.state ?? 'OPEN', author: issue.author }));
  }
  if (counter) writeFileSync(join(dir, 'counter'), String(counter));
  writeFileSync(join(dir, 'merged.json'), JSON.stringify(merged));
  // finish and prompt read the bug label from the event, so there is always one.
  const { name, payload } = event ?? { name: 'issues', payload: { action: 'labeled', issue: { number: 7, labels: [] } } };
  writeFileSync(join(dir, 'event.json'), JSON.stringify(payload));
  env = { GITHUB_EVENT_PATH: join(dir, 'event.json'), GITHUB_EVENT_NAME: name, ...env };
  writeFileSync(join(dir, 'gh'), FAKE_GH, { mode: 0o755 });
  if (result) writeFileSync(join(dir, '.ai-result.json'), JSON.stringify(result));
  try {
    execFileSync(process.execPath, [cli, ...args], {
      cwd: dir,
      stdio: ['ignore', 'pipe', 'pipe'],
      env: {
        ...process.env, PATH: `${dir}${delimiter}${process.env.PATH}`, FAKE_DIR: dir, RUNNER_TEMP: dir,
        GITHUB_REPOSITORY: 'o/r', GITHUB_OUTPUT: '', AI_JOB_STATUS: 'success', AI_SETUP_ERROR: '', AI_ALLOW_SPLIT: '', ...env,
      },
    });
    // Read everything now: the directory is removed before the test looks at the result.
    const files = Object.fromEntries(readdirSync(dir).map((f) => [f, readFileSync(join(dir, f), 'utf8')]));
    const read = (f) => files[f] ?? '';
    const calls = read('calls.log').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l));
    return {
      calls,
      created: calls.filter((c) => c[0] === 'issue' && c[1] === 'create').map((c) => c[c.indexOf('--title') + 1]),
      body: (n) => read(`issue-${n}.md`),
      meta: (n) => JSON.parse(read(`issue-${n}.json`) || '{}'),
      comments: (n) => read(`comments-${n}.md`),
    };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

const on = { AI_ALLOW_SPLIT: 'true' };

test('finish creates the parts from the last one backwards as a chain', () => {
  const r = run(['finish', 'requirements', '7'], { 7: { body: withState({}), labels: ['ai:requirements'] } }, { result: splitResult, env: on });
  assert.deepEqual(r.created, ['C', 'B', 'A']);
  assert.doesNotMatch(r.body(100), /ai-split/);
  assert.ok(r.body(101).endsWith('<!-- ai-split next=100 -->'));
  assert.ok(r.body(102).endsWith('<!-- ai-split next=101 -->'));
  const state = readState(r.body(7));
  assert.equal(state.next, 102);
  assert.equal(state.splitDone, true);
  assert.equal(state.splitCreated, undefined);
  assert.equal(state.phase, 'awaiting-approval');
  assert.ok(r.comments(7).includes('#102, #101, #100'));
  assert.deepEqual(r.meta(7).labels, ['ai:awaiting-approval']);
});

test('a part that is split again keeps its old successor at the end of the new chain', () => {
  const r = run(['finish', 'requirements', '7'], { 7: { body: withState({ next: 90 }) } }, { result: splitResult, env: on });
  assert.ok(r.body(100).endsWith('<!-- ai-split next=90 -->'));
  assert.equal(readState(r.body(7)).next, 102);
});

test('a retry after an interrupted split does not create a part twice', () => {
  const r = run(['finish', 'requirements', '7'], { 7: { body: withState({ splitCreated: [100] }) } }, { result: splitResult, env: { ...on } });
  assert.deepEqual(r.created, ['B', 'A']);
  assert.ok(r.body(101).endsWith('<!-- ai-split next=100 -->'), 'B links the part created before');
});

test('without allow_split no issue is created', () => {
  const r = run(['finish', 'requirements', '7'], { 7: { body: withState({}) } }, { result: splitResult });
  assert.deepEqual(r.created, []);
  assert.equal(readState(r.body(7)).splitDone, undefined);
});

test('an issue that was already split is not split again', () => {
  const r = run(['finish', 'requirements', '7'], { 7: { body: withState({ splitDone: true, next: 50 }) } }, { result: splitResult, env: on });
  assert.deepEqual(r.created, []);
  assert.equal(readState(r.body(7)).next, 50);
});

const addedLabels = (r, n) => r.calls.filter((c) => c[1] === 'edit' && c[2] === String(n) && c.includes('--add-label')).map((c) => c[c.indexOf('--add-label') + 1]);

test('chain starts the open successor', () => {
  const r = run(['chain', '7'], { 7: { body: withState({ next: 8 }), state: 'CLOSED' }, 8: { body: 'part 2' } });
  assert.deepEqual(addedLabels(r, 8), ['ai-development']);
});

test('chain finds the successor in the marker of an issue without AI block', () => {
  const r = run(['chain', '7'], { 7: { body: 'x\n<!-- ai-split next=8 -->', state: 'CLOSED' }, 8: { body: 'part 2' } });
  assert.deepEqual(addedLabels(r, 8), ['ai-development']);
});

test('chain leaves a closed successor alone', () => {
  const r = run(['chain', '7'], { 7: { body: withState({ next: 8 }) }, 8: { body: 'part 2', state: 'CLOSED' } });
  assert.deepEqual(addedLabels(r, 8), []);
});

test('chain does not label a successor that already runs', () => {
  const r = run(['chain', '7'], { 7: { body: withState({ next: 8 }) }, 8: { body: 'part 2', labels: ['ai-development'] } });
  assert.deepEqual(addedLabels(r, 8), []);
});

test('chain does nothing without a successor', () => {
  const r = run(['chain', '7'], { 7: { body: withState({}) } });
  assert.equal(r.calls.filter((c) => c.includes('--add-label')).length, 0);
});

test('init takes over the successor from the marker', () => {
  const r = run(['init', '8'], { 8: { body: 'part 2\n<!-- ai-split next=9 -->' } });
  assert.equal(readState(r.body(8)).next, 9);
});

test('a split that fails part-way says so and is finished on approval with the stored parts', () => {
  const r = run(['finish', 'requirements', '7'], { 7: { body: withState({}) } }, { result: splitResult, env: { ...on, FAKE_FAIL_CREATE_AT: '101' } });
  const state = readState(r.body(7));
  assert.deepEqual(state.splitCreated, [100]);
  assert.deepEqual(state.splitParts, parts);
  assert.equal(state.splitDone, undefined);
  assert.match(r.comments(7), /Split incomplete/);

  const a = run(['approve', '7'], { 7: { body: r.body(7) } }, { counter: 101 });
  assert.deepEqual(a.created, ['B', 'A']);
  assert.ok(a.body(101).endsWith('<!-- ai-split next=100 -->'));
  const done = readState(a.body(7));
  assert.equal(done.next, 102);
  assert.equal(done.splitDone, true);
  assert.equal(done.splitParts, undefined);
  assert.equal(done.phase, 'develop');
});

test('a retry continues the stored split list, not a new one', () => {
  const other = { status: 'done', summary: 's', split: [{ title: 'X', body: 'x' }, { title: 'Y', body: 'y' }] };
  const r = run(['finish', 'requirements', '7'], { 7: { body: withState({ splitCreated: [100], splitParts: parts }) } }, { result: other, env: on, counter: 101 });
  assert.deepEqual(r.created, ['B', 'A']);
});

test('chain needs a merged PR of the closed issue', () => {
  const r = run(['chain', '7'], { 7: { body: withState({ next: 8 }), state: 'CLOSED' }, 8: { body: 'part 2' } }, { merged: [] });
  assert.deepEqual(addedLabels(r, 8), []);
});

test('chain only starts a successor the workflow created', () => {
  const r = run(['chain', '7'], { 7: { body: withState({ next: 8 }), state: 'CLOSED' }, 8: { body: 'part 2', author: 'stranger' } });
  assert.deepEqual(addedLabels(r, 8), []);
});

test('route skips the event when the permission of the sender cannot be read', () => {
  const payload = { action: 'closed', sender: { login: 'some-app[bot]' }, issue: { number: 7, labels: [], state_reason: 'completed' } };
  assert.doesNotThrow(() => run(['route'], { 7: { body: 'x' } }, { event: { name: 'issues', payload }, env: { FAKE_PERMISSION_FAIL: '1' } }));
});
