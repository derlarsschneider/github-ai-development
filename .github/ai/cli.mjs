#!/usr/bin/env node
// Entry point for the AI Development workflow.
// Usage: node cli.mjs <route|init|prompt|tools|finish|resume|approve|revise> [phase] [issue]
// Project inputs come from the environment: AI_CHECKS, AI_TOOLS, AI_JOB_STATUS, AI_SETUP_ERROR, AI_SKIP_BUG_APPROVAL.
import { readFileSync, writeFileSync, appendFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ROLES, PHASES, labelFor } from './lib/model.mjs';
import { route, isBug, bugMode, TRIGGER_LABEL } from './lib/route.mjs';
import { hasAiBlock, initAiBlock, repairAiBlock, readState, writeState } from './lib/issue-body.mjs';
import { finishResult } from './lib/result.mjs';
import { planFinish, planResume, planApprove, planRevise } from './lib/finish.mjs';
import { buildPrompt } from './lib/prompt.mjs';
import { parseChecks, parseTools, toolsFor } from './lib/tools.mjs';
import { usageFromClaude, readUsage, writeUsage } from './lib/usage.mjs';
import { writeStatus } from './lib/status.mjs';
import { shouldSaveWip, wipCommitMessage, agentStopReason } from './lib/wip.mjs';
import { saveWip } from './lib/git.mjs';
import {
  mergeFollowUps, readFollowUps, writeFollowUps, publishable, searchQuery, findDuplicate,
  issueDraft, duplicateComment, readCriteria, closingComment, PROPOSED_LABEL,
} from './lib/follow-ups.mjs';
import * as github from './lib/github.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const ROLES_DIR = join(here, '..', 'ai-roles');
const ALL_LABELS = [TRIGGER_LABEL, ...PHASES.map(labelFor), ...['awaiting-approval', 'needs-human', 'ready-to-merge', 'failed'].map(labelFor), PROPOSED_LABEL];
const TRUSTED = ['admin', 'maintain', 'write'];

const branchFor = (issue) => `ai/issue-${issue}`;
const log = (msg) => console.log(`[ai] ${msg}`);

// The issue with an intact AI block in its description, see repairAiBlock.
function getIssue(issue) {
  const current = github.getIssue(issue);
  const body = repairAiBlock(current.body);
  if (body !== current.body) log('the end marker of the AI block was missing, restored');
  return { ...current, body };
}

const issueBody = (issue) => getIssue(issue).body;

function withStatus(body, issue, state) {
  const branch = branchFor(issue);
  let pr = null;
  try {
    pr = github.findPr(branch);
  } catch (e) {
    log(`could not look up PR: ${e.message}`);
  }
  return writeStatus(body, { state, branch, pr });
}

function output(values) {
  for (const [key, value] of Object.entries(values)) {
    log(`${key}=${value}`);
    if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `${key}=${value}\n`);
  }
}

function eventPayload() {
  return JSON.parse(readFileSync(process.env.GITHUB_EVENT_PATH, 'utf8'));
}

const runBugMode = () => bugMode(eventPayload(), process.env.AI_SKIP_BUG_APPROVAL);

function cmdRoute() {
  const payload = eventPayload();
  let decision = route(process.env.GITHUB_EVENT_NAME, payload);

  if (decision.action !== 'skip' && process.env.AI_SKIP_PERMISSION !== '1') {
    const login = payload.sender?.login;
    const level = login ? github.permission(login) : 'none';
    if (!TRUSTED.includes(level)) decision = { action: 'skip', reason: `sender ${login} has permission "${level}"` };
  }
  if (decision.reason) log(`skip: ${decision.reason}`);

  const issue = payload.issue?.number ?? '';
  const role = decision.phase ? ROLES[decision.phase] : null;
  output({
    action: decision.action,
    phase: decision.phase ?? '',
    issue,
    branch: issue ? branchFor(issue) : '',
    role_name: role?.name ?? '',
    max_turns: role?.maxTurns ?? '',
    run: decision.action === 'run' ? 'true' : 'false',
  });
}

function cmdInit(issue) {
  const body = issueBody(issue);
  if (hasAiBlock(body)) {
    log('AI block already exists, nothing to do');
    return;
  }
  github.ensureLabels(ALL_LABELS);
  github.setIssueBody(issue, initAiBlock(body, branchFor(issue)));
  github.addLabel(issue, labelFor('requirements'));
}

function cmdPrompt(phase, issue) {
  const state = readState(issueBody(issue));
  const { bug, skipApproval } = runBugMode();
  const prompt = buildPrompt(phase, {
    repo: process.env.GITHUB_REPOSITORY,
    issue,
    branch: branchFor(issue),
    iteration: state?.iteration ?? 0,
    checks: parseChecks(process.env.AI_CHECKS),
    bug,
    skipBugApproval: skipApproval,
  }, ROLES_DIR);
  const file = join(process.env.RUNNER_TEMP ?? '.', 'prompt.md');
  writeFileSync(file, prompt);
  log(`prompt written to ${file}`);
}

function cmdTools(phase) {
  const tools = toolsFor(phase, {
    extraTools: parseTools(process.env.AI_TOOLS),
    checks: parseChecks(process.env.AI_CHECKS),
  });
  output({ tools: tools.join(',') });
}

function cmdFinish(phase, issue) {
  const resultFile = join(process.cwd(), '.ai-result.json');
  const outputFile = join(process.env.RUNNER_TEMP ?? '.', 'claude-output.json');
  const claudeOutput = existsSync(outputFile) ? readFileSync(outputFile, 'utf8') : null;
  const agentRan = process.env.AI_JOB_STATUS === 'success' && !process.env.AI_SETUP_ERROR;
  let result = finishResult({
    phase,
    jobStatus: process.env.AI_JOB_STATUS,
    setupError: process.env.AI_SETUP_ERROR,
    resultText: existsSync(resultFile) ? readFileSync(resultFile, 'utf8') : null,
  });
  const stopReason = agentRan ? agentStopReason(claudeOutput, phase) : null;
  if (!result.ok && stopReason) result = { ...result, error: `${result.error} (${stopReason}).` };
  log(`result: ${JSON.stringify(result)}`);
  output({ ok: result.ok ? 'true' : 'false' });

  // Keep the changes of an interrupted run, so a retry can continue from there.
  let wip = null;
  if (shouldSaveWip({ phase, agentRan, result })) {
    try {
      const saved = saveWip(branchFor(issue), wipCommitMessage(phase, result.error));
      if (saved) wip = { branch: branchFor(issue), sha: saved.sha };
      log(saved ? `unfinished work saved as ${saved.sha} on ${branchFor(issue)}` : 'no unfinished work to save');
    } catch (e) {
      log(`could not save unfinished work: ${e.message}`);
    }
  }

  // Re-read right before writing so agent edits to the description are kept.
  const { body, labels } = getIssue(issue);
  // A person may have removed the bug label during the run.
  const skipApproval = runBugMode().skipApproval && isBug({ issue: { labels: labels.map((name) => ({ name })) } });
  const plan = planFinish(readState(body), phase, result, { wip, skipApproval });
  if (hasAiBlock(body)) {
    const usage = usageFromClaude(claudeOutput);
    const rows = [...readUsage(body), { role: ROLES[phase].name, result: result.ok ? result.status : 'failed', ...usage }];
    let next = writeUsage(writeState(body, plan.state), rows);
    if (result.ok && result.followUps) {
      const { items, unknown } = mergeFollowUps(readFollowUps(next), result, ROLES[phase].name);
      if (unknown.length) log(`unknown follow-up ids ignored: ${unknown.join(', ')}`);
      next = writeFollowUps(next, items);
    }
    github.setIssueBody(issue, withStatus(next, issue, plan.state));
  }
  if (plan.failureComment) github.comment(issue, plan.failureComment);
  if (plan.markReady) {
    try {
      github.prReady(branchFor(issue));
    } catch (e) {
      log(`could not mark PR ready: ${e.message}`);
    }
    publishFollowUps(issue);
  }
  // Issues started before a phase existed have no label for it yet.
  github.ensureLabels([plan.addLabel]);
  github.swapLabels(issue, plan.removeLabel, plan.addLabel);
}

// Turns open follow-ups into issue drafts (or comments on an existing issue with the same title)
// and posts a closing summary on the PR. Never fails the run: problems are only logged.
function publishFollowUps(issue) {
  try {
    publishFollowUpsUnsafe(issue);
  } catch (e) {
    log(`could not publish follow-ups: ${e.message}`);
  }
}

function publishFollowUpsUnsafe(issue) {
  let pr = null;
  try {
    pr = github.findPr(branchFor(issue));
  } catch (e) {
    log(`could not look up PR: ${e.message}`);
  }
  const ctx = { issue, pr };
  const items = readFollowUps(issueBody(issue));
  // Save after every change, re-reading first so agent edits to the description are kept.
  // A lost issue number would create the issue again on a later run.
  const save = () => {
    try {
      github.setIssueBody(issue, writeFollowUps(issueBody(issue), items));
    } catch (e) {
      log(`could not save follow-ups: ${e.message}`);
    }
  };
  if (publishable(items).length) {
    try {
      github.ensureLabels([PROPOSED_LABEL]);
    } catch (e) {
      log(`could not create label ${PROPOSED_LABEL}: ${e.message}`);
    }
  }
  // Issues created in this run, which the search index may not know yet.
  const created = [];
  for (const item of publishable(items)) {
    try {
      const dup = findDuplicate(item.title, [...created, ...github.searchIssues(searchQuery(item.title))]);
      if (dup) {
        github.comment(dup, duplicateComment(item, ctx));
        Object.assign(item, { issue: dup, action: 'commented' });
      } else {
        const draft = issueDraft(item, ctx);
        Object.assign(item, { issue: github.createIssue(draft.title, draft.body, [PROPOSED_LABEL]), action: 'created' });
        created.push({ number: item.issue, title: item.title });
      }
      log(`follow-up ${item.id}: #${item.issue} (${item.action})`);
      save();
    } catch (e) {
      log(`could not publish follow-up ${item.id}: ${e.message}`);
    }
  }
  if (!pr) {
    log('no PR found, closing comment skipped');
    return;
  }
  github.commentPr(pr, closingComment({ criteria: readCriteria(issueBody(issue)), items }));
}

// Applies a label change that needs no agent run (resume, approve, revise).
function applyPlan(issue, planner) {
  const body = issueBody(issue);
  const plan = planner(readState(body));
  if (hasAiBlock(body)) github.setIssueBody(issue, withStatus(writeState(body, plan.state), issue, plan.state));
  github.swapLabels(issue, plan.removeLabel, plan.addLabel);
}

const [command, ...args] = process.argv.slice(2);
const commands = {
  route: () => cmdRoute(),
  init: () => cmdInit(Number(args[0])),
  prompt: () => cmdPrompt(args[0], Number(args[1])),
  tools: () => cmdTools(args[0]),
  finish: () => cmdFinish(args[0], Number(args[1])),
  resume: () => applyPlan(Number(args[0]), planResume),
  approve: () => applyPlan(Number(args[0]), planApprove),
  revise: () => applyPlan(Number(args[0]), planRevise),
};

if (!commands[command]) {
  console.error(`Unknown command "${command}". Use one of: ${Object.keys(commands).join(', ')}`);
  process.exit(2);
}
commands[command]();
