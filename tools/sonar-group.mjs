#!/usr/bin/env node
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import {
  cpSync, existsSync, mkdirSync, readFileSync, readdirSync, realpathSync, renameSync, rmSync, writeFileSync,
} from 'node:fs';
import { homedir } from 'node:os';
import { dirname, isAbsolute, join, normalize } from 'node:path';
import { pathToFileURL } from 'node:url';

export const MEASURE_KEYS = ['ncloc', 'complexity', 'cognitive_complexity'];
const PAGE_SIZE = 500;
const FILES_PER_REQUEST = 40;
const PREVIOUS_SHOWN = 20;
// A fixed path keeps a writable PATH entry from replacing git.
const UNIX_GIT = '/usr/bin/git';
const CAFFEINATE = '/usr/bin/caffeinate';
const MINUTE = 60_000;
const LOCK_WAIT = 45 * MINUTE;
const LOCK_POLL = 5_000;
// The system can give the pid of a dead scan to another process, so age also makes a lock stale.
const LOCK_MAX_AGE = 120 * MINUTE;
const USAGE = 'Usage: sonar-group <project-key> --version <change>-g<N> [--base <commit>]   (example: sonar-group example-app --version audit-g2)';

function targetFile(header) {
  if (header === '+++ /dev/null') return null;
  const prefix = header.startsWith('+++ b/') ? '+++ b/' : '+++ ';
  return header.slice(prefix.length);
}

function addedRange(hunkHeader) {
  const hunk = /^@@ -\d+(?:,\d+)? \+(\d+)(?:,(\d+))? @@/.exec(hunkHeader);
  if (!hunk) return null;
  const start = Number(hunk[1]);
  const count = hunk[2] === undefined ? 1 : Number(hunk[2]);
  return count === 0 ? null : { start, end: start + count - 1 };
}

export function parseAddedLines(unifiedZeroDiff) {
  const added = new Map();
  let file = null;
  for (const line of unifiedZeroDiff.split('\n')) {
    if (line.startsWith('+++ ')) {
      file = targetFile(line);
      continue;
    }
    const range = file === null ? null : addedRange(line);
    if (file !== null && range !== null) added.set(file, [...(added.get(file) ?? []), range]);
  }
  return added;
}

function overlaps(range, added) {
  return added.some((a) => range.startLine <= a.end && range.endLine >= a.start);
}

function issueLocations(issue) {
  const secondary = (issue.flows ?? [])
    .flatMap((f) => f.locations ?? [])
    .filter((l) => l.component === undefined || l.component === issue.component)
    .map((l) => l.textRange);
  return [issue.textRange, ...secondary].filter((r) => r !== undefined);
}

// An issue is new when one of its locations touches a line that the group adds. Cognitive complexity
// reports on the function name, and the increments that the group adds are only in the flows.
export function classifyIssues(issues, diff, projectKey) {
  const fresh = [];
  const previous = [];
  for (const issue of issues) {
    const file = issue.component.slice(projectKey.length + 1);
    const ranges = diff.added.get(file) ?? [];
    const isNew = diff.newFiles.has(file) || issueLocations(issue).some((r) => overlaps(r, ranges));
    (isNew ? fresh : previous).push(issue);
  }
  return { fresh, previous };
}

function issueLine(issue, projectKey) {
  const rule = issue.rule.replace(/^[a-z]+:/, '');
  const file = issue.component.slice(projectKey.length + 1);
  return `  ${rule} ${file}:${issue.line ?? 0} ${issue.message}`;
}

function measureLine(m) {
  const values = MEASURE_KEYS.map((k) => k + '=' + (m[k] ?? '-'));
  return `  ${m.file} ${values.join(' ')}`;
}

export function renderReport(projectKey, version, result, measures) {
  const hidden = result.previous.length - PREVIOUS_SHOWN;
  const lines = [
    `Sonar of the group: project=${projectKey} version=${version}`,
    `new=${result.fresh.length}`,
    ...result.fresh.map((i) => issueLine(i, projectKey)),
    `previous=${result.previous.length} (already in the files of the group; they do not block)`,
    ...result.previous.slice(0, PREVIOUS_SHOWN).map((i) => issueLine(i, projectKey)),
    ...(hidden > 0 ? [`  ... ${hidden} more`] : []),
    'measures:',
    ...measures.map(measureLine),
    result.fresh.length === 0 ? 'gate=PASS' : 'gate=FAIL',
  ];
  return `${lines.join('\n')}\n`;
}

export function parseArgs(argv) {
  const [projectKey] = argv;
  const at = argv.indexOf('--version');
  const version = at >= 0 ? argv[at + 1] : undefined;
  if (!projectKey || projectKey.startsWith('--') || !/^[A-Za-z0-9][\w.:-]*$/.test(projectKey)) throw new Error(USAGE);
  if (!version || !/^[a-z0-9][a-z0-9-]*-g\d+$/.test(version)) throw new Error(USAGE);
  const baseAt = argv.indexOf('--base');
  const base = baseAt >= 0 ? argv[baseAt + 1] : 'HEAD';
  if (!base || base.startsWith('-')) throw new Error(USAGE);
  return { projectKey, version, base };
}

// The files that git ignores and the analysis still needs: the coverage report and the generated types.
export function carriedPaths(configText, projectKey) {
  const config = JSON.parse(configText);
  const project = { ...config.defaults, ...config.projects?.[projectKey] };
  const paths = [...(project.coverage_report ?? '').split(','), ...(project.generated ?? [])].map((p) => p.trim()).filter(Boolean);
  for (const p of paths) {
    if (isAbsolute(p) || normalize(p).startsWith('..')) throw new Error(`The config of ${projectKey} names a path outside the repository: ${p}`);
  }
  return paths;
}

function isAlive(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return error.code === 'EPERM';
  }
}

export function isStaleLock(text, now, alive = isAlive) {
  const [pid, at] = text.split(' ').map(Number);
  return !(pid > 0) || !(at > 0) || now - at > LOCK_MAX_AGE || !alive(pid);
}

function readLock(file) {
  try {
    return readFileSync(file, 'utf8');
  } catch {
    return null;
  }
}

const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

// Holds the server for the scan and the read of its result, so the analysis of another worktree cannot land between them.
export async function acquireLock(file, { wait = LOCK_WAIT, poll = LOCK_POLL, log = () => {} } = {}) {
  const deadline = Date.now() + wait;
  const mine = `${process.pid} ${Date.now()}`;
  let told = false;
  mkdirSync(dirname(file), { recursive: true });
  for (;;) {
    try {
      writeFileSync(file, mine, { flag: 'wx' });
      return () => {
        if (readLock(file) === mine) rmSync(file, { force: true });
      };
    } catch (error) {
      if (!['EEXIST', 'EPERM', 'EBUSY'].includes(error.code)) throw error;
    }
    // An empty read means that the owner is writing its pid now, so it is not stale.
    const held = readLock(file);
    if (held && isStaleLock(held, Date.now()) && readLock(file) === held) {
      const dead = `${file}.${process.pid}.dead`;
      try {
        renameSync(file, dead);
        rmSync(dead, { force: true });
      } catch {
        // Another waiter removed it first.
      }
      continue;
    }
    if (Date.now() >= deadline) throw new Error('Another scan still holds the server. The gate did not run.');
    if (!told) log('Another scan runs; this one waits for its turn.\n');
    told = true;
    await sleep(poll);
  }
}

function withoutTrailingSlashes(url) {
  let end = url.length;
  while (end > 0 && url[end - 1] === '/') end--;
  return url.slice(0, end);
}

// Each machine has its own folders, so nothing here names a personal path. The token default is the one
// scan.sh of the hub reads, so both read the same file unless SONAR_TOKEN_FILE moves it for both.
export function sonarSettings(env, home) {
  const hub = env.SONAR_HUB;
  if (!hub) throw new Error('SONAR_HUB is missing: the folder of the local SonarQube hub (the one that has scan.sh).');
  return {
    hub,
    hostUrl: withoutTrailingSlashes(env.SONAR_HOST_URL ?? 'http://127.0.0.1:9000'),
    tokenFile: env.SONAR_TOKEN_FILE ?? join(home, '.config', 'sonar-group', 'token'),
  };
}

// On battery, macOS sleeps after one minute without user input and the scan stops for the whole sleep: a bench run
// lost 403 s that way (power log, 2026-11-17). caffeinate -w holds off idle sleep until this process ends.
const PLATFORMS = new Set(['linux', 'macos', 'windows']);
const NODE_PLATFORMS = { darwin: 'macos', win32: 'windows' };

// SONAR_PLATFORM wins over the detection: the same variable that sonar/lib.sh reads.
export function resolvePlatform(setting, nodePlatform) {
  const value = setting || 'auto';
  if (value === 'auto') return NODE_PLATFORMS[nodePlatform] ?? 'linux';
  if (!PLATFORMS.has(value)) throw new Error(`SONAR_PLATFORM must be auto, linux, macos, or windows (got '${value}').`);
  return value;
}

// Windows cannot run a shell script by itself; the bash of Git for Windows runs it there.
export function scanCommand(platform, scanScript, args) {
  return platform === 'windows' ? ['bash', [scanScript, ...args]] : [scanScript, args];
}

export function keepAwake(platform, pid, start = spawn) {
  if (platform !== 'macos') return null;
  const child = start(CAFFEINATE, ['-i', '-w', String(pid)], { stdio: 'ignore' });
  child.on('error', () => {});
  child.unref();
  return child;
}

// Windows has no fixed path for git: Git for Windows can be installed per user.
export function gitCommand(nodePlatform) {
  return nodePlatform === 'win32' ? 'git.exe' : UNIX_GIT;
}

function git(repo, ...args) {
  return execFileSync(gitCommand(process.platform), ['-C', repo, ...args], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
}

// The scan reads a frozen copy of the index, so the session can edit the worktree while the scan runs.
export function makeSnapshot(repo, tree, root) {
  mkdirSync(root, { recursive: true });
  const path = join(realpathSync(root), `${process.pid}-${Date.now().toString(36)}`);
  const identity = ['-c', 'user.name=sonar-group', '-c', 'user.email=sonar-group@localhost', '-c', 'commit.gpgSign=false'];
  const commit = git(repo, ...identity, 'commit-tree', tree, '-p', 'HEAD', '-m', 'sonar-group snapshot').trim();
  // A hook of the project (an install, a code generator) must not run in the copy.
  git(repo, '-c', 'core.hooksPath=/dev/null', '-c', 'core.longpaths=true', 'worktree', 'add', '--quiet', '--detach', path, commit);
  return path;
}

export function removeSnapshot(path) {
  try {
    const common = git(path, 'rev-parse', '--path-format=absolute', '--git-common-dir').trim();
    execFileSync(gitCommand(process.platform), ['--git-dir', common, '-c', 'core.longpaths=true', 'worktree', 'remove', '--force', path], { stdio: 'ignore' });
  } catch {
    // The folder goes below; git prunes its record of a missing worktree by itself.
  }
  try {
    rmSync(path, { recursive: true, force: true, maxRetries: 3 });
  } catch (error) {
    process.stderr.write(`Could not remove the snapshot ${path}: ${error.code}\n`);
  }
}

// A killed scan cannot clean up after itself, so the next one does.
export function removeDeadSnapshots(root, alive = isAlive) {
  if (!existsSync(root)) return;
  for (const name of readdirSync(root)) {
    const pid = /^(\d+)-[a-z0-9]+$/.exec(name)?.[1];
    if (pid && !alive(Number(pid))) removeSnapshot(join(root, name));
  }
}

export function carryFiles(repo, snapshot, paths) {
  for (const path of paths) {
    if (existsSync(join(repo, path))) cpSync(join(repo, path), join(snapshot, path), { recursive: true });
    else process.stderr.write(`NOTE: ${path} does not exist, so the analysis runs without it.\n`);
  }
}

export function groupDiff(repo, base, tree) {
  const from = git(repo, 'rev-parse', '--verify', '--end-of-options', `${base}^{commit}`).trim();
  const diff = (...args) => git(repo, 'diff', ...args, from, tree);
  const names = (filter) => diff('--name-only', `--diff-filter=${filter}`).split('\n').filter(Boolean);
  return {
    files: names('d'),
    diff: { added: parseAddedLines(diff('-U0', '--no-color', '--no-ext-diff')), newFiles: new Set(names('A')) },
  };
}

function sonarGet(client, path, params) {
  const url = `${client.hostUrl}/api/${path}?${new URLSearchParams(params)}`;
  const authorization = 'Basic ' + Buffer.from(client.token + ':').toString('base64');
  return fetch(url, { headers: { Authorization: authorization } }).then((res) => (res.ok ? res.json() : null));
}

async function fetchIssueBatch(client, projectKey, files) {
  const page = (p) => sonarGet(client, 'issues/search', {
    componentKeys: projectKey, files, resolved: 'false', ps: String(PAGE_SIZE), p: String(p),
  });
  const first = await page(1);
  if (first === null) throw new Error('issues/search failed; check the analysis token and the project key');
  const more = Array.from({ length: Math.ceil(first.paging.total / PAGE_SIZE) - 1 }, (_, i) => page(i + 2));
  const rest = await Promise.all(more);
  return [first, ...rest].flatMap((p) => p?.issues ?? []);
}

async function fetchIssues(client, projectKey, files) {
  const batches = Array.from({ length: Math.ceil(files.length / FILES_PER_REQUEST) }, (_, i) =>
    files.slice(i * FILES_PER_REQUEST, (i + 1) * FILES_PER_REQUEST).join(','));
  return (await Promise.all(batches.map((b) => fetchIssueBatch(client, projectKey, b)))).flat();
}

async function fetchMeasures(client, projectKey, files) {
  const bodies = await Promise.all(files.map((file) => sonarGet(client, 'measures/component', {
    component: `${projectKey}:${file}`, metricKeys: MEASURE_KEYS.join(','),
  })));
  return files.flatMap((file, i) => {
    const body = bodies[i];
    if (!body) return [];
    const values = Object.fromEntries(body.component.measures.map((m) => [m.metric, m.value]));
    return [{ file, ...values }];
  });
}

async function main() {
  const { projectKey, version, base } = parseArgs(process.argv.slice(2));
  const platform = resolvePlatform(process.env.SONAR_PLATFORM, process.platform);
  keepAwake(platform, process.pid);
  const repo = git(process.cwd(), 'rev-parse', '--show-toplevel').trim();
  // Values already in the environment win over .env.local.
  const localEnv = join(repo, '.env.local');
  if (existsSync(localEnv)) process.loadEnvFile(localEnv);
  const settings = sonarSettings(process.env, homedir());
  const scanScript = join(settings.hub, 'scan.sh');
  if (!existsSync(scanScript)) throw new Error(`${scanScript} does not exist. Check SONAR_HUB.`);

  const tree = git(repo, 'write-tree').trim();
  const { files, diff } = groupDiff(repo, base, tree);
  if (files.length === 0) {
    process.stderr.write(base === 'HEAD'
      ? 'sonar-group sees no staged changes. Run git add -A first, or name the commit before the group with --base.\n'
      : `sonar-group sees no changes since ${base}.\n`);
    process.exit(2);
  }

  const configFile = process.env.SONAR_CONFIG ?? join(settings.hub, 'config.json');
  const carried = existsSync(configFile) ? carriedPaths(readFileSync(configFile, 'utf8'), projectKey) : [];
  const cache = join(process.env.XDG_CACHE_HOME ?? join(homedir(), '.cache'), 'sonar-kit');
  const snapshots = join(cache, 'snapshots');
  removeDeadSnapshots(snapshots);
  const snapshot = makeSnapshot(repo, tree, snapshots);
  // process.exit skips a finally block, and it runs the exit handlers.
  process.on('exit', () => removeSnapshot(snapshot));
  carryFiles(repo, snapshot, carried);
  process.stderr.write(`Frozen copy ready (${files.length} files in the group). You can edit the worktree now.\n`);

  const release = await acquireLock(join(cache, 'scan.lock'), { log: (line) => process.stderr.write(line) });
  process.on('exit', release);

  const [command, args] = scanCommand(platform, scanScript, [projectKey, snapshot, version]);
  const scan = spawnSync(command, args, {
    stdio: ['ignore', 'pipe', 'inherit'], encoding: 'utf8',
    env: { ...process.env, SONAR_NODE_MODULES_FROM: repo, SONAR_SCAN_WAIT: String(LOCK_WAIT / 1000) },
  });
  const scanSummary = (scan.stdout ?? '').split('\n').filter((l) => /^(Analysis processed|ERROR)/.test(l));
  process.stdout.write(scanSummary.join('\n') + '\n');
  if (scan.status !== 0) {
    process.stderr.write(`scan.sh exited with ${scan.status}; the cause is in its output, above.\n`);
    process.exit(2);
  }

  const client = { hostUrl: settings.hostUrl, token: readFileSync(settings.tokenFile, 'utf8').trim() };
  const result = classifyIssues(await fetchIssues(client, projectKey, files), diff, projectKey);
  process.stdout.write(renderReport(projectKey, version, result, await fetchMeasures(client, projectKey, files)));
  process.exit(result.fresh.length === 0 ? 0 : 1);
}

// install.sh runs this file through a symlink; compare real paths so the link also starts main.
const invoked = process.argv[1] ? pathToFileURL(realpathSync(process.argv[1])).href : '';
if (import.meta.url === invoked) {
  main().catch((error) => {
    process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
    process.exit(2);
  });
}
