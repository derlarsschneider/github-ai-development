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
    writeFileSync(join(dir, 'gh'), FAKE_GH, { mode: 0o755 });
    if (result) writeFileSync(join(dir, '.ai-result.json'), JSON.stringify(result));
    const env = {
      ...process.env, PATH: `${dir}${delimiter}${process.env.PATH}`, FAKE_BODY: bodyFile, RUNNER_TEMP: dir,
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
