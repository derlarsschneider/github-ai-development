// Builds the full prompt for one agent run.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROLES, commentHeader } from './model.mjs';

const SKIP_APPROVAL = `## Approval of this bug

The approval may be skipped in this project. This replaces step 5 and every statement in your role that development starts only after approval. It is skipped if **all** of these are true: every bug criterion is met, you made no assumptions, you propose no split, and no person gave feedback on earlier requirements. Then do not ask for approval in step 5: post only the summary and say that development starts directly. Report \`done\` with the additional field \`"reproductionComplete": true\` in \`.ai-result.json\`. Otherwise ask for approval as usual and leave the field out.
`;

export function buildPrompt(phase, ctx, rolesDir) {
  const role = ROLES[phase];
  if (!role) throw new Error(`Unknown phase "${phase}"`);
  // The Requirements Engineer writes no code and may not run the checks.
  const withChecks = phase !== 'requirements';
  if (withChecks && !ctx.checks?.length) throw new Error('No project checks configured (input "checks")');

  const common = readFileSync(join(rolesDir, '_common.md'), 'utf8');
  const roleText = readFileSync(join(rolesDir, role.prompt), 'utf8');
  const context = [
    '# Context of this run',
    '',
    `- Repository: ${ctx.repo}`,
    `- Issue: #${ctx.issue}`,
    `- Branch (checked out): ${ctx.branch}`,
    `- Iteration: ${ctx.iteration}`,
    `- Turn limit: ${role.maxTurns} tool calls`,
    `- Comment header of your role: ${commentHeader(phase)}`,
    `- Allowed statuses for .ai-result.json: ${role.statuses.map((s) => `\`${s}\``).join(', ')}`,
    ...(withChecks ? [
      '- Project checks (run all of them; every one must succeed):',
      ...ctx.checks.map((cmd) => `  - \`${cmd}\``),
    ] : []),
  ].join('\n');

  // Only the roles that work differently on a bug have a file here.
  const bugFile = join(rolesDir, 'bug', role.prompt);
  const bugText = ctx.bug && existsSync(bugFile) ? [readFileSync(bugFile, 'utf8')] : [];
  if (phase === 'requirements' && ctx.bug && ctx.skipBugApproval) bugText.push(SKIP_APPROVAL);

  return [common, roleText, ...bugText, context].join('\n\n');
}
