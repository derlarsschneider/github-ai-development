// Pure decisions for saving the work of an interrupted agent run.
import { ROLES } from './model.mjs';

// Roles that change files in the repository.
const WIP_PHASES = ['develop', 'test'];

// Unfinished changes are kept only when an agent actually ran and did not report a valid result.
export function shouldSaveWip({ phase, agentRan, result }) {
  return Boolean(agentRan) && !result.ok && WIP_PHASES.includes(phase);
}

export function wipCommitMessage(phase, reason) {
  return `wip: unfinished ${ROLES[phase].name} run\n\nSaved by the workflow because the run stopped: ${reason}`;
}

// Why Claude Code stopped, from the result event in claude-output.json (null if it finished normally).
export function agentStopReason(text, phase) {
  if (!text) return null;
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    return null;
  }
  if (!data?.subtype || data.subtype === 'success') return null;
  if (data.subtype === 'error_max_turns') return `the agent reached its turn limit of ${ROLES[phase]?.maxTurns ?? '?'} turns`;
  return `the agent stopped with "${data.subtype}"`;
}
