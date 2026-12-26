#!/usr/bin/env node
import { execFileSync } from 'node:child_process';
import { realpathSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

export const CONFIG_PATH = '.claude/agent-merge.json';
const USAGE = 'Usage: merge-ready <pr-number> [--dry-run]';
const FIELDS = 'number,state,isDraft,baseRefName,headRefOid,mergeable,reviewDecision,statusCheckRollup,body,changedFiles,isCrossRepository';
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
  const method = config.method ?? 'merge';
  if (!METHODS.has(method)) throw new Error(`${CONFIG_PATH}: method must be merge, squash, or rebase`);
  return { ...config, method };
}

const checkName = (c) => c.name ?? c.context;
const checkResult = (c) => (c.conclusion || c.state || c.status || '').toUpperCase();
const isOwnerPath = (file, paths) => paths.some((p) => (p.endsWith('/') ? file.startsWith(p) : file === p));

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

function main() {
  const { number, dryRun } = parseArgs(process.argv.slice(2));
  const config = readConfig();
  const defaultBranch = gh('api', 'repos/{owner}/{repo}', '--jq', '.default_branch').trim();
  const pr = JSON.parse(gh('pr', 'view', number, '--json', FIELDS));
  const files = gh('api', '--paginate', `repos/{owner}/{repo}/pulls/${number}/files?per_page=100`, '--jq', '.[] | {filename, previous_filename} | tojson')
    .split('\n').filter(Boolean).map((l) => JSON.parse(l));
  const found = blockers(pr, files, config, defaultBranch);
  if (found.length > 0) {
    process.stdout.write(`NOT READY #${number}\n${found.map((f) => `  - ${f}`).join('\n')}\n`);
    process.exit(1);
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
