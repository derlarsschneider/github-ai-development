// Thin wrappers around git for the workflow itself (not for the agents).
import { execFileSync } from 'node:child_process';
import { existsSync, rmSync } from 'node:fs';
import { join } from 'node:path';

// The Tester creates this file while production code is temporarily broken or reset to the branch base (step 6).
export const BASELINE_MARKER = '.ai-baseline';

// Workflow files that must never be committed.
const NEVER_COMMIT = ['.ai-result.json', '.ai-body.md', BASELINE_MARKER];

function git(args, cwd) {
  return execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] }).trim();
}

// A marker committed by mistake must not switch off saving for every later run.
function isTracked(path, cwd) {
  try {
    execFileSync('git', ['ls-files', '--error-unmatch', '--', path], { cwd, stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}

// Commits all uncommitted changes (respecting .gitignore) and pushes every commit that is not on
// the remote yet to `branch`. Returns { sha, committed } or null when there was nothing to save.
// If the run stopped during the Tester's counter-check, the working tree holds production code
// reset to origin/main: it is restored to HEAD and nothing uncommitted is saved.
export function saveWip(branch, message, { cwd = process.cwd() } = {}) {
  let committed = false;
  const marker = join(cwd, BASELINE_MARKER);
  if (existsSync(marker) && !isTracked(BASELINE_MARKER, cwd)) {
    git(['restore', '--source=HEAD', '--staged', '--worktree', '--', '.'], cwd);
    rmSync(marker);
  } else {
    git(['add', '-A', '--', '.', ...NEVER_COMMIT.map((f) => `:!${f}`)], cwd);
    committed = git(['diff', '--cached', '--name-only'], cwd) !== '';
    if (committed) git(['commit', '-q', '--no-verify', '-m', message], cwd);
  }

  const unpushed = Number(git(['rev-list', '--count', 'HEAD', '--not', '--remotes=origin'], cwd));
  if (!unpushed) return null;
  git(['push', '-q', 'origin', `HEAD:refs/heads/${branch}`], cwd);
  return { sha: git(['rev-parse', '--short', 'HEAD'], cwd), committed };
}
