// Validates the .ai-result.json an agent writes at the end of its run.
import { ROLES } from './model.mjs';
import { parseFollowUpFields, FOLLOW_UP_PHASES } from './follow-ups.mjs';
import { parseSplit } from './split.mjs';

export function parseResult(text, phase) {
  if (text == null) return { ok: false, error: 'Result file .ai-result.json is missing' };

  let data;
  try {
    data = JSON.parse(text);
  } catch (e) {
    return { ok: false, error: `Result file is not valid JSON: ${e.message}` };
  }
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    return { ok: false, error: 'Result file must contain a JSON object' };
  }

  const allowed = ROLES[phase]?.statuses ?? [];
  if (!allowed.includes(data.status)) {
    return { ok: false, error: `Status "${data.status}" is not allowed for phase "${phase}" (allowed: ${allowed.join(', ')})` };
  }
  if (typeof data.summary !== 'string' || !data.summary.trim()) {
    return { ok: false, error: 'Result file has no summary' };
  }
  const fields = parseFollowUpFields(data, phase);
  if (fields.error) return { ok: false, error: fields.error };
  let result = { ok: true, status: data.status, summary: data.summary };
  // Only a real true counts: it can skip the approval by a person.
  if (phase === 'requirements' && data.reproductionComplete === true) result.reproductionComplete = true;
  if (FOLLOW_UP_PHASES.includes(phase)) result = { ...result, ...fields };
  // An invalid split never fails the run: the requirements are still usable without it.
  if (phase === 'requirements' && data.split !== undefined) {
    const split = data.status === 'done' ? parseSplit(data.split) : { warning: `split ignored with status ${data.status}` };
    result = split.parts ? { ...result, split: split.parts } : { ...result, splitWarning: split.warning };
  }
  return result;
}

// Used when a setup step of the project failed before the agent could start.
export function setupFailedResult(jobStatus) {
  return {
    ok: false,
    error: `Setting up the project environment failed (job status: ${jobStatus}). No agent was started. See the workflow log.`,
  };
}

// Decides the result of a run. Without an agent run, a leftover .ai-result.json is never trusted.
export function finishResult({ phase, jobStatus, setupError, resultText }) {
  if (jobStatus && jobStatus !== 'success') return setupFailedResult(jobStatus);
  if (setupError) return { ok: false, error: `No agent was started: ${setupError}` };
  return parseResult(resultText, phase);
}
