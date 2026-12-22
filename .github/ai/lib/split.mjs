// Pure helpers for the split of a large issue into a chain of issues.
// Every part knows its successor: the origin in its state (`next`), the created parts
// by a marker in their description until init moves it into their state.
import { AGENT_MARKER } from './route.mjs';

const MARKER_RE = /<!-- ai-split next=(\d+) -->/;

export const splitMarker = (next) => `<!-- ai-split next=${next} -->`;

export function readSplitMarker(body) {
  const match = (body ?? '').match(MARKER_RE);
  return match ? Number(match[1]) : null;
}

export function chainNext(state, body) {
  return state?.next ?? readSplitMarker(body);
}

const text = (v) => (typeof v === 'string' ? v.trim() : '');

export function parseSplit(value) {
  if (!Array.isArray(value) || !value.length) return { warning: 'split must be a non-empty list of parts' };
  const parts = value.map((p) => ({ title: text(p?.title), body: text(p?.body) }));
  if (parts.some((p) => !p.title || !p.body)) return { warning: 'every part of split needs a title and a body' };
  return { parts };
}

// The parts are created from the last one backwards, so each one can name its already known successor.
// `state.splitCreated` holds the numbers created so far (last part first); `state.next` is the successor
// the issue had before the split, which the last part inherits.
export function nextSplitStep(parts, state) {
  const created = state?.splitCreated ?? [];
  if (created.length >= parts.length) return null;
  return { index: parts.length - 1 - created.length, next: created.at(-1) ?? state?.next ?? null };
}

export function partBody(part, { origin, next, position, total }) {
  const lines = [part.body, '', `Part ${position} of ${total}, split from #${origin}. Starts automatically when the previous part is merged.`];
  if (next) lines.push(splitMarker(next));
  return lines.join('\n');
}

export function splitFailedComment(created, parts) {
  const missing = parts.slice(0, parts.length - created.length).map((p) => `"${p.title}"`);
  return [
    AGENT_MARKER,
    `⚠️ **Split incomplete:** created ${created.map((n) => `#${n}`).join(', ') || 'nothing'}; missing ${missing.join(', ')}.`,
    '',
    'The workflow creates the missing parts at the next approval or requirements run of this issue.',
  ].join('\n');
}

export function splitComment(createdInOrder) {
  const refs = createdInOrder.map((n) => `#${n}`);
  return [
    AGENT_MARKER,
    `**Split:** this issue was cut to part 1. Parts in order: ${refs.join(', ')}.`,
    '',
    `${refs[0]} starts when this issue is merged, every further part when its predecessor is merged.`,
  ].join('\n');
}
