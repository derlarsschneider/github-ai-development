// Thin wrappers around git for the workflow itself (not for the agents).
import { execFileSync } from 'node:child_process';

// Workflow files that must never be committed.
const NEVER_COMMIT = ['.ai-result.json', '.ai-body.md'];

function git(args) {
  return execFileSync('git', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] }).trim();
}

// Commits all uncommitted changes (respecting .gitignore) and pushes every commit that is not on
// the remote yet to `branch`. Returns { sha, committed } or null when there was nothing to save.
export function saveWip(branch, message) {
  git(['add', '-A', '--', '.', ...NEVER_COMMIT.map((f) => `:!${f}`)]);
  const committed = git(['diff', '--cached', '--name-only']) !== '';
  if (committed) git(['commit', '-q', '--no-verify', '-m', message]);

  const unpushed = Number(git(['rev-list', '--count', 'HEAD', '--not', '--remotes=origin']));
  if (!unpushed) return null;
  git(['push', '-q', 'origin', `HEAD:refs/heads/${branch}`]);
  return { sha: git(['rev-parse', '--short', 'HEAD']), committed };
}
