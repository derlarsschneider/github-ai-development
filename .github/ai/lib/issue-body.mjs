// The AI block inside the issue description, and the machine state stored in it.
import { renderStatus } from './status.mjs';

const START = '<!-- ai-development:start -->';
const END = '<!-- ai-development:end -->';
const STATE_RE = /<!-- ai-state: (.*?) -->/;

const stateLine = (state) => `<!-- ai-state: ${JSON.stringify(state)} -->`;

export function hasAiBlock(body) {
  const text = body ?? '';
  return text.includes(START) && text.includes(END);
}

// Agents rewrite the whole description and sometimes drop the end marker. Without it the state
// can neither be read nor saved, so it is restored at the end of the description.
export function repairAiBlock(body) {
  const text = body ?? '';
  const start = text.indexOf(START);
  if (start === -1 || text.indexOf(END, start) !== -1) return text;
  return `${text.trimEnd()}\n${END}\n`;
}

// `next`: the successor of a split part, taken over from the marker in the description.
export function initAiBlock(body, branch, { next } = {}) {
  const text = body ?? '';
  if (hasAiBlock(text)) return text;
  const state = { phase: 'requirements', iteration: 0, resume: null, ...(next ? { next } : {}) };
  const block = [
    START,
    renderStatus({ state, branch, pr: null }),
    '',
    stateLine(state),
    END,
  ].join('\n');
  return text ? `${text}\n\n${block}` : block;
}

export function readState(body) {
  if (!hasAiBlock(body)) return null;
  const match = body.match(STATE_RE);
  if (!match) return null;
  try {
    return JSON.parse(match[1]);
  } catch {
    return null;
  }
}

export function writeState(body, state) {
  if (!hasAiBlock(body)) throw new Error('Issue body has no AI block');
  if (STATE_RE.test(body)) return body.replace(STATE_RE, () => stateLine(state));
  return body.replace(END, () => `${stateLine(state)}\n${END}`);
}
