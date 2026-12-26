#!/usr/bin/env node
import { spawnSync } from 'node:child_process';
import {
  appendFileSync, existsSync, mkdirSync, readFileSync, realpathSync, renameSync, writeFileSync,
} from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
const USAGE = 'Usage: thread-watch [--dry-run]   (one pass; a scheduler runs it every few minutes)';
const DEFAULTS = { projects: [], maxRunning: 3, resetMarginMinutes: 2, jobSilenceMinutes: 45, maxRetriesPerDay: 2 };
// The id goes through cmd.exe on Windows, so only characters with no meaning there are allowed.
const THREAD_ID = /^[\w:.-]+$/;

const MESSAGES = {
  limit: '[thread-watch] The usage limit has reset. Continue where you left off. The owner may be away: do not wait for them on work that does not need them.',
  job: '[thread-watch] A background job of this thread has been silent for a long time. Check if it still runs. If it died, read its output, start it again if it is still needed, and continue.',
  error: '[thread-watch] The last turn ended with an error. Check the state of the work and continue where you left off.',
};

function clockIn(timeZone, time) {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone, hour: 'numeric', minute: 'numeric', hourCycle: 'h23' }).formatToParts(time);
  const value = (type) => Number(parts.find((p) => p.type === type).value);
  return value('hour') * 60 + value('minute');
}

// The notice gives only a clock time ("resets 9:30pm (America/Guatemala)"), so the reset is the first moment with that
// clock time after the stop. A notice with a date (the weekly limit) does not match, and the thread stays for the owner.
export function resetTime(text, stoppedAt) {
  const notice = /hit your [^·\n]*limit[^\n]*?resets (\d{1,2})(?::(\d{2}))?(am|pm) \(([\w/+-]+)\)/i.exec(text);
  if (!notice) return null;
  const [, hour, minute, half, timeZone] = notice;
  const target = ((Number(hour) % 12) + (half.toLowerCase() === 'pm' ? 12 : 0)) * 60 + Number(minute ?? 0);
  const start = Math.floor(stoppedAt / MINUTE) * MINUTE;
  try {
    const wait = (target - clockIn(timeZone, start) + 24 * 60) % (24 * 60);
    return start + wait * MINUTE;
  } catch {
    return null;
  }
}

const isLimitNotice = (text) => /^\s*You've hit your [^\n]*limit/i.test(text);

export function needsDetail(thread, state) {
  if (thread.settled || thread.snoozed || thread.parentThreadId || thread.blockedOnThreadWait) return false;
  if (!THREAD_ID.test(thread.threadId)) return false;
  // Threads that stopped before the watch started were left that way on purpose, or the owner already knows.
  if (Date.parse(thread.updatedAt) < state.since) return false;
  if (state.woken[thread.threadId]?.runId === thread.latestRunId) return false;
  if (thread.status === 'failed') return true;
  return ['idle', 'completed'].includes(thread.status) && (thread.pendingBackgroundTasks ?? []).length > 0;
}

const recentRetries = (state, threadId, now) => (state.woken[threadId]?.retries ?? []).filter((t) => now - t < DAY);

// Returns the reason to wake the thread now, or null. An interrupted thread never wakes: the owner stopped it.
export function wakeReason(thread, detail, state, config, now) {
  if (!needsDetail(thread, state)) return null;
  if ((detail.thread?.pendingRequestCount ?? 0) > 0) return null;
  const stoppedAt = Date.parse(thread.updatedAt);
  // Without a daily limit, a job that is meant to stay up (a dev server) would wake its thread forever.
  const mayRetry = recentRetries(state, thread.threadId, now).length < config.maxRetriesPerDay;
  if (thread.status !== 'failed') {
    return mayRetry && now - stoppedAt >= config.jobSilenceMinutes * MINUTE ? 'job' : null;
  }

  const last = (detail.messages ?? []).filter((m) => m.role === 'assistant').at(-1)?.text ?? '';
  if (isLimitNotice(last)) {
    const reset = resetTime(last, stoppedAt);
    return reset !== null && now >= reset + config.resetMarginMinutes * MINUTE ? 'limit' : null;
  }
  return mayRetry ? 'error' : null;
}

export function recordWake(state, thread, reason, now) {
  const retries = recentRetries(state, thread.threadId, now);
  if (reason !== 'limit') retries.push(now);
  state.woken[thread.threadId] = { runId: thread.latestRunId, at: now, retries };
}

// t3 is a function (args, input) => stdout, so the tests need no running server.
export function runPass({ t3, state, config, now, dryRun = false, log = () => {} }) {
  const threads = [];
  for (const project of config.projects) {
    try {
      threads.push(...JSON.parse(t3(['thread', 'list', '--project', project, '--json'])));
    } catch (error) {
      log(`cannot list a project: ${error.message}`);
    }
  }
  let running = threads.filter((t) => t.status === 'running' && !t.parentThreadId).length;
  const woken = [];
  for (const thread of threads.filter((t) => needsDetail(t, state))) {
    try {
      const detail = JSON.parse(t3(['thread', 'show', thread.threadId, '--messages', '3', '--json']));
      const reason = wakeReason(thread, detail, state, config, now);
      if (!reason) continue;
      if (running >= config.maxRunning) {
        log(`${thread.threadId} waits: ${running} threads already run`);
        continue;
      }
      if (!dryRun) {
        t3(['thread', 'send', thread.threadId, '-'], MESSAGES[reason]);
        recordWake(state, thread, reason, now);
      }
      running += 1;
      woken.push({ threadId: thread.threadId, reason });
      log(`${dryRun ? 'would wake' : 'woke'} ${thread.threadId}: ${reason}`);
    } catch (error) {
      log(`${thread.threadId} failed: ${error.message}`);
    }
  }
  return woken;
}

export function t3Command(platform, home, args) {
  if (platform === 'win32') return ['cmd.exe', ['/d', '/c', join(home, '.t3', 'bin', 't3.cmd'), ...args]];
  return ['t3', args];
}

export function t3Cli(args, input) {
  const [command, commandArgs] = t3Command(process.platform, homedir(), args);
  const result = spawnSync(command, commandArgs, {
    input: input ?? '', encoding: 'utf8', timeout: MINUTE, windowsHide: true, maxBuffer: 64 * 1024 * 1024,
  });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`t3 ${args.slice(0, 2).join(' ')} exited with ${result.status}`);
  return result.stdout;
}

function main() {
  const args = process.argv.slice(2);
  if (args.some((a) => a !== '--dry-run')) throw new Error(USAGE);
  const dryRun = args.includes('--dry-run');
  const dir = join(homedir(), '.config', 'thread-watch');
  mkdirSync(dir, { recursive: true });
  if (existsSync(join(dir, 'off'))) return;
  const configFile = join(dir, 'config.json');
  if (!existsSync(configFile)) throw new Error(`${configFile} is missing. See "Restart stopped threads" in the README.`);
  const config = { ...DEFAULTS, ...JSON.parse(readFileSync(configFile, 'utf8')) };
  const stateFile = join(dir, 'state.json');
  const now = Date.now();
  const state = existsSync(stateFile) ? JSON.parse(readFileSync(stateFile, 'utf8')) : { since: now, woken: {} };
  const log = (line) => {
    const entry = `${new Date(now).toISOString()} ${line}\n`;
    if (dryRun) process.stdout.write(entry);
    else appendFileSync(join(dir, 'watch.log'), entry);
  };
  runPass({ t3: t3Cli, state, config, now, dryRun, log });
  if (dryRun) return;
  writeFileSync(`${stateFile}.tmp`, JSON.stringify(state));
  renameSync(`${stateFile}.tmp`, stateFile);
}

const invoked = process.argv[1] ? pathToFileURL(realpathSync(process.argv[1])).href : '';
if (import.meta.url === invoked) {
  try {
    main();
  } catch (error) {
    process.stderr.write(`${error.message}\n`);
    process.exit(2);
  }
}
