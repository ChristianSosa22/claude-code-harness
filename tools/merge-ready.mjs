#!/usr/bin/env node
import { execFileSync } from 'node:child_process';
import { realpathSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

export const CONFIG_PATH = '.claude/agent-merge.json';
const USAGE = 'Usage: merge-ready <pr-number> [--dry-run]';
const FIELDS = 'number,state,isDraft,baseRefName,headRefOid,mergeable,reviewDecision,statusCheckRollup,body,changedFiles,isCrossRepository';
const POLL_MS = 20_000;
const MAIN_WAIT_MS = 30 * 60_000;
const MERGEABLE_WAIT_MS = 2 * 60_000;
// A deploy that starts when CI ends appears some seconds later, and in that gap nothing runs.
const SETTLE_MS = 30_000;
// GitHub can leave a run "queued" for ever, and that run must not block every later merge.
const STALE_MS = 2 * 60 * 60_000;
const METHODS = new Set(['merge', 'squash', 'rebase']);
// An agent that could merge a change to these paths could widen its own permissions.
const ALWAYS_OWNER = ['.claude/', '.github/', 'CLAUDE.md'];

export function parseArgs(argv) {
  const rest = argv.filter((a) => a !== '--dry-run');
  if (rest.length !== 1 || !/^[1-9]\d*$/.test(rest[0])) throw new Error(USAGE);
  return { number: rest[0], dryRun: argv.includes('--dry-run') };
}

export function parseConfig(text) {
  const config = JSON.parse(text);
  const lists = ['requiredChecks', 'evidence', 'ownerPaths'];
  for (const key of lists) if (!Array.isArray(config[key])) throw new Error(`${CONFIG_PATH}: ${key} must be a list`);
  if (config.requiredChecks.length === 0) throw new Error(`${CONFIG_PATH}: requiredChecks must name a check`);
  const waitFor = config.waitFor ?? [];
  if (!Array.isArray(waitFor) || waitFor.some((w) => typeof w !== 'string' || w === '')) throw new Error(`${CONFIG_PATH}: waitFor must be a list of workflow names`);
  const method = config.method ?? 'merge';
  if (!METHODS.has(method)) throw new Error(`${CONFIG_PATH}: method must be merge, squash, or rebase`);
  return { ...config, waitFor, method };
}

const checkName = (c) => c.name ?? c.context;
const checkResult = (c) => (c.conclusion || c.state || c.status || '').toUpperCase();
const isOwnerPath = (file, paths) => paths.some((p) => (p.endsWith('/') ? file.startsWith(p) : file === p));

const UNKNOWN_MERGEABLE = 'GitHub reports mergeable=UNKNOWN';

// Returns each reason that blocks the merge; an empty list means ready.
export function blockers(pr, files, config, defaultBranch) {
  const found = [];
  if (pr.state !== 'OPEN') found.push(`the PR is ${pr.state}`);
  if (pr.isDraft) found.push('the PR is a draft');
  if (pr.isCrossRepository) found.push('the PR comes from a fork');
  if (pr.baseRefName !== defaultBranch) found.push(`the base is ${pr.baseRefName}, not ${defaultBranch}; retarget it after the PR below it merges`);
  if (pr.mergeable !== 'MERGEABLE') found.push(`GitHub reports mergeable=${pr.mergeable}`);
  if (pr.reviewDecision === 'CHANGES_REQUESTED') found.push('a person requested changes');

  const checks = pr.statusCheckRollup ?? [];
  for (const name of config.requiredChecks) {
    if (!checks.some((c) => checkName(c) === name && checkResult(c) === 'SUCCESS')) found.push(`the check "${name}" has not passed`);
  }
  for (const c of checks) {
    if (!['SUCCESS', 'NEUTRAL', 'SKIPPED'].includes(checkResult(c))) found.push(`the check "${checkName(c)}" is ${checkResult(c) || 'pending'}`);
  }
  // A PR template explains the evidence lines in a comment, and that text is not evidence.
  const body = (pr.body ?? '').replace(/<!--[\s\S]*?(-->|$)/g, '');
  for (const line of config.evidence) {
    const options = Array.isArray(line) ? line : [line];
    if (!options.some((o) => body.includes(o))) found.push(`the PR body has no ${options.map((o) => `"${o}"`).join(' or ')}`);
  }

  if (files.length !== pr.changedFiles) found.push(`GitHub listed ${files.length} of ${pr.changedFiles} files, so the paths cannot be checked`);
  const names = files.flatMap((f) => [f.filename, f.previous_filename]).filter(Boolean);
  const reserved = names.filter((n) => isOwnerPath(n, [...ALWAYS_OWNER, ...config.ownerPaths]));
  if (reserved.length > 0) found.push(`the owner merges changes to ${[...new Set(reserved)].slice(0, 5).join(', ')}`);
  return [...new Set(found)];
}

// Returns the workflows of the default branch that a merge now would cancel or overtake.
export function busyWorkflows(runs, now) {
  const busy = runs.filter((r) => r.event !== 'pull_request' && (r.status === 'completed'
    ? now - Date.parse(r.updatedAt) < SETTLE_MS
    : now - Date.parse(r.createdAt) < STALE_MS));
  return [...new Set(busy.map((r) => r.workflowName))];
}

// GitHub computes "mergeable" again after each change of the base, and reports UNKNOWN until then.
export function nextStep({ mergeable, found, busy, waitedMs, quietMs, dryRun }) {
  const passing = found.filter((f) => f !== UNKNOWN_MERGEABLE);
  const unknown = mergeable === 'UNKNOWN';
  if (passing.length > 0) return { action: 'refuse', reasons: found };
  const reasons = [...(unknown ? [UNKNOWN_MERGEABLE] : []), ...(busy.length > 0 ? [`the default branch still runs ${busy.join(', ')}`] : [])];
  if (reasons.length === 0) return { action: 'merge', reasons };
  const expired = busy.length > 0 ? waitedMs >= MAIN_WAIT_MS : quietMs >= MERGEABLE_WAIT_MS;
  return { action: dryRun || expired ? 'refuse' : 'wait', reasons };
}

function gh(...args) {
  return execFileSync(process.platform === 'win32' ? 'gh.exe' : 'gh', args, {
    encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'],
  });
}

// The config comes from the default branch on GitHub, so a branch cannot opt itself in.
function readConfig() {
  try {
    return parseConfig(gh('api', `repos/{owner}/{repo}/contents/${CONFIG_PATH}`, '-H', 'Accept: application/vnd.github.raw'));
  } catch (error) {
    if (/HTTP 404/.test(String(error.stderr ?? ''))) throw new Error(`No ${CONFIG_PATH} on the default branch: the owner merges in this repository.`);
    throw error;
  }
}

const sleep = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);

function readPr(number) {
  const pr = JSON.parse(gh('pr', 'view', number, '--json', FIELDS));
  const files = gh('api', '--paginate', `repos/{owner}/{repo}/pulls/${number}/files?per_page=100`, '--jq', '.[] | {filename, previous_filename} | tojson')
    .split('\n').filter(Boolean).map((l) => JSON.parse(l));
  return { pr, files };
}

// One call for each name, because gh fails on a workflow name that does not exist.
const readRuns = (names, branch) => names.flatMap((name) => JSON.parse(
  gh('run', 'list', '--workflow', name, '--branch', branch, '--limit', '10', '--json', 'workflowName,event,status,createdAt,updatedAt')));

function main() {
  const { number, dryRun } = parseArgs(process.argv.slice(2));
  const config = readConfig();
  const defaultBranch = gh('api', 'repos/{owner}/{repo}', '--jq', '.default_branch').trim();
  const start = Date.now();
  let quietSince = start;
  let pr;
  let last = '';
  // The PR is read again on each turn, because its commit or its checks can change during the wait.
  for (;;) {
    const read = readPr(number);
    pr = read.pr;
    const found = blockers(pr, read.files, config, defaultBranch);
    const now = Date.now();
    const busy = busyWorkflows(readRuns(config.waitFor, defaultBranch), now);
    if (busy.length > 0) quietSince = now;
    const { action, reasons } = nextStep({ mergeable: pr.mergeable, found, busy, waitedMs: now - start, quietMs: now - quietSince, dryRun });
    if (action === 'merge') break;
    const text = reasons.map((r) => `  - ${r}`).join('\n');
    if (action === 'refuse') {
      process.stdout.write(`NOT READY #${number}\n${text}\n`);
      process.exit(1);
    }
    if (text !== last) process.stdout.write(`WAITING #${number}\n${text}\n`);
    last = text;
    sleep(POLL_MS);
  }
  if (dryRun) {
    process.stdout.write(`READY #${number} at ${pr.headRefOid}\n`);
    return;
  }
  gh('pr', 'merge', number, `--${config.method}`, '--match-head-commit', pr.headRefOid);
  process.stdout.write(`MERGED #${number} at ${pr.headRefOid}\n`);
}

const invoked = process.argv[1] ? pathToFileURL(realpathSync(process.argv[1])).href : '';
if (import.meta.url === invoked) {
  try {
    main();
  } catch (error) {
    process.stderr.write(`${String(error.stderr ?? '').trim() || error.message}\n`);
    process.exit(2);
  }
}
