// Runs cli.mjs against a fake gh that keeps one issue in a file.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, delimiter } from 'node:path';
import { fileURLToPath } from 'node:url';
import { initAiBlock, readState } from '../lib/issue-body.mjs';
import { readUsage } from '../lib/usage.mjs';

const cli = fileURLToPath(new URL('../cli.mjs', import.meta.url));
const END = '<!-- ai-development:end -->';
const damaged = `${initAiBlock('Text', 'ai/issue-7').replace(END, '')}\n## Anforderungen\n- X\n`;

const FAKE_GH = `#!${process.execPath}
const fs = require('node:fs');
const [a, b, ...rest] = process.argv.slice(2);
if (a === 'issue' && b === 'view') console.log(JSON.stringify({ body: fs.readFileSync(process.env.FAKE_BODY, 'utf8'), labels: [] }));
else if (a === 'issue' && b === 'edit' && rest.includes('--body-file')) fs.writeFileSync(process.env.FAKE_BODY, fs.readFileSync(0, 'utf8'));
`;

// Returns the issue body after the command.
function run(args, body, result) {
  const dir = mkdtempSync(join(tmpdir(), 'ai-cli-'));
  try {
    const bodyFile = join(dir, 'body.md');
    writeFileSync(bodyFile, body);
    writeFileSync(join(dir, 'event.json'), JSON.stringify({ issue: { number: 7, labels: [] } }));
    writeFileSync(join(dir, 'gh'), FAKE_GH, { mode: 0o755 });
    if (result) writeFileSync(join(dir, '.ai-result.json'), JSON.stringify(result));
    const env = {
      ...process.env, PATH: `${dir}${delimiter}${process.env.PATH}`, FAKE_BODY: bodyFile, RUNNER_TEMP: dir,
      GITHUB_EVENT_PATH: join(dir, 'event.json'),
      GITHUB_REPOSITORY: 'o/r', GITHUB_OUTPUT: '', AI_JOB_STATUS: 'success', AI_SETUP_ERROR: '',
    };
    execFileSync(process.execPath, [cli, ...args], { cwd: dir, env, stdio: ['ignore', 'pipe', 'pipe'] });
    return readFileSync(bodyFile, 'utf8');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test('finish saves state and usage although the agent dropped the end marker', () => {
  const body = run(['finish', 'requirements', '7'], damaged, { status: 'done', summary: 'ok' });
  assert.equal(readState(body)?.phase, 'awaiting-approval');
  assert.equal(readUsage(body).length, 1);
  assert.ok(body.includes('## Anforderungen\n- X'));
  assert.equal(body.split(END).length, 2);
});

test('approve repairs an issue that is already damaged', () => {
  assert.equal(readState(run(['approve', '7'], damaged))?.phase, 'develop');
});

test('init does not add a second block to a damaged issue', () => {
  assert.equal(run(['init', '7'], damaged).split('<!-- ai-development:start -->').length, 2);
});

// Runs the CLI for the requirements phase with a fake gh; returns the prompt and the gh calls.
function runRequirements({ label, skip, liveLabel = label }) {
  const dir = mkdtempSync(join(tmpdir(), 'ai-cli-'));
  try {
    const body = 'x\n<!-- ai-development:start -->\n<!-- ai-state: {"phase":"requirements","iteration":0,"resume":null} -->\n<!-- ai-development:end -->';
    writeFileSync(join(dir, 'issue.json'), JSON.stringify({ body, labels: [{ name: liveLabel }] }));
    writeFileSync(join(dir, 'event.json'), JSON.stringify({ issue: { number: 1, labels: [{ name: label }] } }));
    writeFileSync(join(dir, '.ai-result.json'), JSON.stringify({ status: 'done', summary: 'x', reproductionComplete: true }));
    writeFileSync(join(dir, 'gh'), `#!/bin/sh\necho "$*" >> "${dir}/log"\ncase "$*" in "issue view"*) cat "${dir}/issue.json";; *list*) echo '[]';; esac\n`, { mode: 0o755 });
    const env = {
      ...process.env, PATH: `${dir}${delimiter}${process.env.PATH}`, GITHUB_EVENT_PATH: join(dir, 'event.json'),
      GITHUB_OUTPUT: '', GITHUB_REPOSITORY: 'me/sandbox', RUNNER_TEMP: dir,
      AI_JOB_STATUS: 'success', AI_SETUP_ERROR: '', AI_CHECKS: 'true', AI_SKIP_BUG_APPROVAL: skip,
    };
    for (const command of ['prompt', 'finish']) execFileSync(process.execPath, [cli, command, 'requirements', '1'], { cwd: dir, env });
    return { prompt: readFileSync(join(dir, 'prompt.md'), 'utf8'), log: readFileSync(join(dir, 'log'), 'utf8') };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test('cli: an allowed bug gets the bug prompt and skips the approval', () => {
  const r = runRequirements({ label: 'bug', skip: 'true' });
  assert.match(r.prompt, /^# Bug flow/m);
  assert.match(r.prompt, /may be skipped/);
  assert.match(r.log, /--add-label ai:develop/);
});

test('cli: without opt-in, for features, or when bug was removed, the approval stays', () => {
  for (const c of [{ label: 'bug', skip: '' }, { label: 'enhancement', skip: 'true' }, { label: 'bug', skip: 'true', liveLabel: 'x' }]) {
    const r = runRequirements(c);
    assert.match(r.log, /--add-label ai:awaiting-approval/, JSON.stringify(c));
    assert.equal(/^# Bug flow/m.test(r.prompt), c.label === 'bug');
  }
});
