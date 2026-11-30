// Follow-up findings of the review roles: important, but outside the scope of the issue.
// The roles report them in .ai-result.json, the workflow collects them in the AI block and,
// once the PR is ready to merge, turns the open ones into issue drafts.
import { AGENT_MARKER } from './route.mjs';

export const FOLLOW_UP_PHASES = ['review', 'security'];
export const SEVERITIES = ['critical', 'high', 'medium', 'low'];
export const PROPOSED_LABEL = 'ai:proposed';

const SECTION_START = '<!-- ai-follow-ups:start -->';
const SECTION_END = '<!-- ai-follow-ups:end -->';
const SECTION_RE = /\n*<!-- ai-follow-ups:start -->[\s\S]*?<!-- ai-follow-ups:end -->\n*/;
const DATA_RE = /<!-- ai-follow-ups-data: (.*?) -->/;
const AI_START = '<!-- ai-development:start -->';
const AI_END = '<!-- ai-development:end -->';
// Sections the workflow owns; checklists inside them are not acceptance criteria.
const OWNED_SECTIONS = [/<!-- ai-status:start -->[\s\S]*?<!-- ai-status:end -->/, /<!-- ai-usage:start -->[\s\S]*?<!-- ai-usage:end -->/, SECTION_RE];
const ID_RE = /^F[1-9]\d*$/;
const MAX_TITLE = 256;

// Agent text shown inside the issue description: one line, and no HTML that could open or close
// a workflow marker comment.
const inline = (text) => text.replace(/\s+/g, ' ').replace(/</g, '&lt;').replace(/>/g, '&gt;').trim();

const isText = (v) => typeof v === 'string' && v.trim() !== '';

// Validates the optional fields followUps and resolvedFollowUps of a result.
export function parseFollowUpFields(data, phase) {
  const { followUps, resolvedFollowUps } = data;
  if (!FOLLOW_UP_PHASES.includes(phase)) {
    if (followUps !== undefined || resolvedFollowUps !== undefined) {
      return { error: `Phase "${phase}" may not report followUps or resolvedFollowUps` };
    }
    return { followUps: [], resolved: [] };
  }
  if (followUps !== undefined && !Array.isArray(followUps)) return { error: 'followUps must be a list' };
  const items = [];
  for (const [i, f] of (followUps ?? []).entries()) {
    if (!f || typeof f !== 'object' || !isText(f.title) || !isText(f.body)) {
      return { error: `followUps[${i}] needs a non-empty title and body` };
    }
    if (/[\r\n]/.test(f.title) || f.title.trim().length > MAX_TITLE) {
      return { error: `followUps[${i}] needs a single-line title of at most ${MAX_TITLE} characters` };
    }
    if (f.severity !== undefined && !SEVERITIES.includes(f.severity)) {
      return { error: `followUps[${i}] has severity "${f.severity}" (allowed: ${SEVERITIES.join(', ')})` };
    }
    items.push({ title: f.title.trim(), body: f.body.trim(), ...(f.severity ? { severity: f.severity } : {}) });
  }
  if (resolvedFollowUps !== undefined && (!Array.isArray(resolvedFollowUps) || !resolvedFollowUps.every((id) => ID_RE.test(id)))) {
    return { error: 'resolvedFollowUps must be a list of ids like "F1"' };
  }
  return { followUps: items, resolved: resolvedFollowUps ?? [] };
}

const idNumber = (id) => Number(id.slice(1));

export function mergeFollowUps(items, { followUps = [], resolved = [] }, source) {
  const next = items.map((i) => ({ ...i }));
  const unknown = [];
  for (const id of resolved) {
    const item = next.find((i) => i.id === id);
    if (item) item.status = 'resolved';
    else unknown.push(id);
  }
  let n = Math.max(0, ...next.map((i) => idNumber(i.id)));
  for (const f of followUps) {
    n += 1;
    next.push({ id: `F${n}`, title: f.title, body: f.body, severity: f.severity ?? null, source, status: 'open', issue: null, action: null });
  }
  return { items: next, unknown };
}

export function readFollowUps(body) {
  const match = (body ?? '').match(DATA_RE);
  if (!match) return [];
  try {
    return JSON.parse(match[1]);
  } catch {
    return [];
  }
}

function statusText(item) {
  if (item.status === 'resolved') return 'resolved in this PR';
  if (item.issue) return `#${item.issue} (${item.action})`;
  return 'open, becomes an issue draft when the PR is ready';
}

function renderSection(items) {
  const lines = [
    '## 📝 Follow-ups',
    '',
    'Important findings outside the scope of this issue. Written by the workflow.',
    '',
  ];
  for (const i of items) {
    const severity = i.severity ? ` · ${i.severity}` : '';
    lines.push(`- **${i.id}** ${inline(i.title)} (${i.source}${severity}): ${statusText(i)}`);
  }
  return lines.join('\n');
}

export function writeFollowUps(body, items) {
  if (!items.length) return SECTION_RE.test(body) ? body.replace(SECTION_RE, '\n\n') : body;
  // Titles and texts come from agents: escape "<" and ">" so they can neither end this comment
  // nor contain another workflow marker such as <!-- ai-state: ... -->.
  const data = JSON.stringify(items).replace(/</g, '\\u003c').replace(/>/g, '\\u003e');
  const section = [SECTION_START, renderSection(items), `<!-- ai-follow-ups-data: ${data} -->`, SECTION_END].join('\n');
  const text = body.replace(SECTION_RE, '\n\n');
  const anchor = ['<!-- ai-usage:start -->', '<!-- ai-state:', AI_END].find((m) => text.includes(m));
  if (!anchor) throw new Error('Issue body has no AI block');
  const at = text.indexOf(anchor);
  const before = text.slice(0, at).replace(/\n*$/, '');
  return `${before}\n\n${section}\n\n${text.slice(at)}`;
}

export const publishable = (items) => items.filter((i) => i.status === 'open' && !i.issue);

export const searchQuery = (title) => `"${title.replace(/"/g, '').replace(/\s+/g, ' ').trim()}" in:title`;

export function findDuplicate(title, candidates) {
  const wanted = title.trim().toLowerCase();
  return candidates.find((c) => c.title.trim().toLowerCase() === wanted)?.number ?? null;
}

function origin(item, { issue, pr }) {
  const severity = item.severity ? `, severity ${item.severity}` : '';
  return `Found by the ${item.source}${severity} in #${issue}${pr ? ` (PR #${pr})` : ''}, outside the scope of that issue.`;
}

export function issueDraft(item, ctx) {
  return {
    title: item.title,
    body: [
      item.body,
      '',
      '---',
      `_${origin(item, ctx)} This is a proposal: set the label \`ai-development\` to start the AI development for it._`,
    ].join('\n'),
  };
}

export function duplicateComment(item, ctx) {
  return [AGENT_MARKER, `**Follow-up ${item.id}:** ${origin(item, ctx)}`, '', item.body].join('\n');
}

export function readCriteria(body) {
  const text = body ?? '';
  const start = text.indexOf(AI_START);
  const end = text.indexOf(AI_END);
  if (start === -1 || end === -1) return [];
  let block = text.slice(start, end);
  for (const re of OWNED_SECTIONS) block = block.replace(re, '\n\n');
  block = block.replace(/<!--[\s\S]*?-->/g, '\n');
  return [...block.matchAll(/^\s*[-*] \[([ xX])\] (.+)$/gm)].map((m) => ({ done: m[1] !== ' ', text: m[2].trim() }));
}

export function closingComment({ criteria, items }) {
  const lines = [AGENT_MARKER, '**🤖 AI Development: summary**', '', '**Acceptance criteria**'];
  if (criteria.length) for (const c of criteria) lines.push(`- ${c.done ? '✅' : '❌'} ${c.text}`);
  else lines.push('- none found in the issue');
  const published = items.filter((i) => i.issue);
  const open = publishable(items);
  const resolved = items.filter((i) => i.status === 'resolved');
  lines.push('', '**Follow-ups**');
  if (!items.length) lines.push('- none');
  for (const i of published) lines.push(`- ${i.id} ${i.title}: #${i.issue} (${i.action})`);
  for (const i of open) lines.push(`- ${i.id} ${i.title}: could not be turned into an issue, see the workflow log`);
  for (const i of resolved) lines.push(`- ${i.id} ${i.title}: resolved in this PR`);
  return lines.join('\n');
}
