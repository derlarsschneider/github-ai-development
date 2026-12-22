// Pure decisions for the end of an agent run and for resuming after a human answer.
import { transition, labelFor, MAX_ITERATIONS } from './model.mjs';
import { AGENT_MARKER } from './route.mjs';

const DEFAULT_STATE = { phase: 'requirements', iteration: 0, resume: null };

const wipNote = (wip) => (wip
  ? `\n\nThe unfinished work was saved on branch \`${wip.branch}\` (commit ${wip.sha}). A retry continues from there.`
  : '');

const failure = (message, wip) => `${AGENT_MARKER}\n⚠️ **AI Development stopped:** ${message}${wipNote(wip)}\n\nFix the cause and set the label of the phase to retry.`;

// `skipApproval`: the project lets bugs with a complete reproduction start without approval.
// `wip` ({ branch, sha }) is set when the workflow saved the changes of an interrupted run.
export function planFinish(state, phase, result, { wip = null, skipApproval = false } = {}) {
  const current = { ...DEFAULT_STATE, ...state };
  const removeLabel = labelFor(phase);
  const fail = (message) => ({
    state: { ...current, phase: 'failed' },
    removeLabel,
    addLabel: labelFor('failed'),
    markReady: false,
    failureComment: failure(message, wip),
  });

  if (!result.ok) return fail(`phase "${phase}" did not report a valid result. ${result.error}`);

  // A split (reported now or still pending) always needs a person to see the cut.
  const split = Boolean(result.split) || Array.isArray(current.splitParts);
  const next = transition(phase, result.status, skipApproval && result.reproductionComplete && !current.revised && !split ? { approval: false } : {});
  let iteration = current.iteration;
  if (next === 'develop' && phase !== 'develop' && phase !== 'requirements') {
    iteration += 1;
    if (iteration > MAX_ITERATIONS) {
      return fail(`the iteration limit of ${MAX_ITERATIONS} was exceeded (last status of phase "${phase}": ${result.status}).`);
    }
  }

  return {
    // Keep the other fields (e.g. the split successor `next`), so the chain survives every phase.
    state: { ...current, phase: next, iteration, resume: next === 'needs-human' ? phase : null },
    removeLabel,
    addLabel: labelFor(next),
    markReady: next === 'ready-to-merge',
    failureComment: null,
  };
}

export function planResume(state) {
  const current = { ...DEFAULT_STATE, ...state };
  const phase = current.resume ?? 'requirements';
  return {
    state: { ...current, phase, resume: null },
    removeLabel: labelFor('needs-human'),
    addLabel: labelFor(phase),
  };
}

// A person approved the requirements: start development.
export function planApprove(state) {
  const current = { ...DEFAULT_STATE, ...state };
  return {
    state: { ...current, phase: 'develop', resume: null },
    removeLabel: labelFor('awaiting-approval'),
    addLabel: labelFor('develop'),
  };
}

// A person gave feedback on the requirements: let the Requirements Engineer work it in.
// `revised` is kept in the state: from now on the approval is never skipped.
export function planRevise(state) {
  const current = { ...DEFAULT_STATE, ...state };
  return {
    state: { ...current, phase: 'requirements', resume: null, revised: true },
    removeLabel: labelFor('awaiting-approval'),
    addLabel: labelFor('requirements'),
  };
}
