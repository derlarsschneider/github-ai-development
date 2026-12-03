import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, delimiter } from 'node:path';
import { fileURLToPath } from 'node:url';

const cli = fileURLToPath(new URL('../cli.mjs', import.meta.url));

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
