// Builds the full prompt for one agent run.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROLES, commentHeader } from './model.mjs';

// Appended to the Requirements Engineer's prompt when the project sets allow_split: 'true'.
export const SPLIT_TEXT = `# Split of large issues

In this project you split a large issue yourself. This replaces the split proposal of step 4 and step 5. Above the size threshold of step 4:

- Cut the requirements and acceptance criteria in the AI block down to the first part. This issue becomes part 1.
- In the **Scope** section of the AI block, list every further part by its title as not part of this issue, built in its own issue. The original issue text above keeps the full scope, so this is what tells the Developer, the Tester and the reviewers where this issue ends.
- Report every further part, in the order they should be built, in \`.ai-result.json\` as \`"split": [{ "title": "...", "body": "..." }]\`. Write title and body in the issue language. The body holds the scope, the dependencies on earlier parts and a draft of the acceptance criteria.
- You do not create issues yourself; do not create issues with gh either. The workflow creates them and starts each part when its predecessor is merged.
- In the approval request, replace "Proposal: split" with a section "Split" (in the issue language) that lists the parts with their titles and scope.

Report a split only together with status \`done\`. Below the threshold, or if a person declined a split, leave the field \`split\` out.`;

export const SPLIT_DONE_TEXT = 'This issue was already split. Do not split it again and do not propose a split.';

const SKIP_APPROVAL = `## Approval of this bug

The approval may be skipped in this project. This replaces step 5 and every statement in your role that development starts only after approval. It is skipped if **all** of these are true: every bug criterion is met, you made no assumptions, you propose or report no split, and no person gave feedback on earlier requirements. Then do not ask for approval in step 5: post only the summary and say that development starts directly. Report \`done\` with the additional field \`"reproductionComplete": true\` in \`.ai-result.json\`. Otherwise ask for approval as usual and leave the field out.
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
  const extra = [];
  if (phase === 'requirements' && ctx.allowSplit) extra.push(ctx.splitDone ? SPLIT_DONE_TEXT : SPLIT_TEXT);

  return [common, roleText, ...bugText, context, ...extra].join('\n\n');
}
