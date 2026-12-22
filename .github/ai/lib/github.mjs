// Thin wrappers around the gh CLI. Authentication comes from GH_TOKEN.
import { execFileSync } from 'node:child_process';

const repoArgs = () => (process.env.GITHUB_REPOSITORY ? ['-R', process.env.GITHUB_REPOSITORY] : []);

function gh(args, input) {
  return execFileSync('gh', args, { encoding: 'utf8', input, stdio: ['pipe', 'pipe', 'inherit'] });
}

export function getIssue(nr) {
  const data = JSON.parse(gh(['issue', 'view', String(nr), ...repoArgs(), '--json', 'body,labels,state,author']));
  return { body: data.body ?? '', labels: data.labels.map((l) => l.name), state: data.state, author: data.author?.login ?? null };
}

export function setIssueBody(nr, body) {
  gh(['issue', 'edit', String(nr), ...repoArgs(), '--body-file', '-'], body);
}

export function addLabel(nr, label) {
  gh(['issue', 'edit', String(nr), ...repoArgs(), '--add-label', label]);
}

export function removeLabel(nr, label) {
  gh(['issue', 'edit', String(nr), ...repoArgs(), '--remove-label', label]);
}

// Remove first, then add: adding the new label triggers the next run.
export function swapLabels(nr, remove, add) {
  removeLabel(nr, remove);
  addLabel(nr, add);
}

export function comment(nr, text) {
  gh(['issue', 'comment', String(nr), ...repoArgs(), '--body-file', '-'], text);
}

export function ensureLabels(names) {
  for (const name of names) {
    gh(['label', 'create', name, ...repoArgs(), '--force', '--color', '6f42c1']);
  }
}

export function prReady(branch) {
  gh(['pr', 'ready', branch, ...repoArgs()]);
}

export function findPr(branch) {
  const out = gh(['pr', 'list', ...repoArgs(), '--head', branch, '--state', 'all', '--json', 'number', '--jq', '.[0].number // empty']).trim();
  return out ? Number(out) : null;
}

export function prMerged(branch) {
  return Number(gh(['pr', 'list', ...repoArgs(), '--head', branch, '--state', 'merged', '--json', 'number', '--jq', 'length']).trim()) > 0;
}

// Login of the token owner (the workflow creates the split parts with it).
export function currentUser() {
  return gh(['api', 'user', '--jq', '.login']).trim();
}

export function permission(login) {
  const repo = process.env.GITHUB_REPOSITORY;
  return gh(['api', `repos/${repo}/collaborators/${login}/permission`, '--jq', '.permission']).trim();
}

// Open issues matching a search query.
export function searchIssues(query) {
  return JSON.parse(gh(['issue', 'list', ...repoArgs(), '--state', 'open', '--search', query, '--json', 'number,title', '--limit', '20']));
}

// Creates an issue and returns its number (gh prints the URL of the new issue).
export function createIssue(title, body, labels = []) {
  const out = gh(['issue', 'create', ...repoArgs(), '--title', title, '--body-file', '-', ...labels.flatMap((l) => ['--label', l])], body).trim();
  const match = out.match(/\/issues\/(\d+)\s*$/);
  if (!match) throw new Error(`unexpected output of gh issue create: ${out}`);
  return Number(match[1]);
}

export function commentPr(nr, text) {
  gh(['pr', 'comment', String(nr), ...repoArgs(), '--body-file', '-'], text);
}
