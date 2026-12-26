import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { needsDetail, resetTime, runPass, t3Command, wakeReason } from './thread-watch.mjs';

const at = (iso) => Date.parse(iso);
const NOTICE = "You've hit your 5-hour limit · resets 9:30pm (America/Guatemala)";
const config = { projects: ['/work/app'], maxRunning: 3, resetMarginMinutes: 2, jobSilenceMinutes: 45, maxRetriesPerDay: 2 };
const thread = (over = {}) => ({
  threadId: 'mcp:launch:abc', status: 'failed', latestRunId: 'run-1', settled: false, snoozed: false, parentThreadId: null,
  blockedOnThreadWait: false, pendingBackgroundTasks: [], updatedAt: '2030-01-05T01:50:32Z', ...over,
});
const detail = (text, over = {}) => ({ thread: { pendingRequestCount: 0, ...over }, messages: [{ role: 'assistant', text }] });
const state = () => ({ since: at('2030-01-01T00:00:00Z'), woken: {} });

describe('resetTime', () => {
  it('takes the first moment with that clock time after the stop', () => {
    assert.equal(resetTime(NOTICE, at('2030-01-05T01:50:32Z')), at('2030-01-05T03:30:00Z'));
  });
  it('goes to the next day when the clock time has passed', () => {
    const text = "You've hit your 5-hour limit · resets 12:50am (America/Guatemala)";
    assert.equal(resetTime(text, at('2030-01-05T05:15:00Z')), at('2030-01-05T06:50:00Z'));
  });
  it('reads a notice without minutes', () => {
    assert.equal(resetTime("You've hit your 5-hour limit · resets 10pm (UTC)", at('2030-01-05T20:15:00Z')), at('2030-01-05T22:00:00Z'));
  });
  it('gives nothing for a notice with a date or an unknown time zone', () => {
    assert.equal(resetTime("You've hit your weekly limit · resets Jan 9, 3pm (UTC)", at('2030-01-05T00:00:00Z')), null);
    assert.equal(resetTime("You've hit your 5-hour limit · resets 3pm (Nowhere/City)", at('2030-01-05T00:00:00Z')), null);
  });
});

describe('wakeReason', () => {
  it('waits for the reset plus the margin, then wakes', () => {
    assert.equal(wakeReason(thread(), detail(NOTICE), state(), config, at('2030-01-05T03:31:00Z')), null);
    assert.equal(wakeReason(thread(), detail(NOTICE), state(), config, at('2030-01-05T03:32:00Z')), 'limit');
  });
  it('never wakes a thread that the owner stopped, settled or snoozed, or a subagent', () => {
    const now = at('2030-01-06T00:00:00Z');
    for (const over of [{ status: 'interrupted' }, { settled: true }, { snoozed: true }, { parentThreadId: 'p' }, { status: 'running' }]) {
      assert.equal(wakeReason(thread(over), detail(NOTICE), state(), config, now), null, JSON.stringify(over));
    }
  });
  it('leaves a thread that waits for an answer of the owner', () => {
    assert.equal(wakeReason(thread(), detail(NOTICE, { pendingRequestCount: 1 }), state(), config, at('2030-01-06T00:00:00Z')), null);
  });
  it('leaves a completed thread with no background job', () => {
    assert.equal(needsDetail(thread({ status: 'completed' }), state()), false);
  });
  it('wakes a thread whose background job is silent for too long', () => {
    const waiting = thread({ status: 'completed', pendingBackgroundTasks: [{}] });
    assert.equal(wakeReason(waiting, detail('Waiting.'), state(), config, at('2030-01-05T02:20:00Z')), null);
    assert.equal(wakeReason(waiting, detail('Waiting.'), state(), config, at('2030-01-05T02:40:00Z')), 'job');
  });
  it('ignores threads that stopped before the watch started', () => {
    const later = { since: at('2030-01-05T02:00:00Z'), woken: {} };
    assert.equal(wakeReason(thread(), detail(NOTICE), later, config, at('2030-01-06T00:00:00Z')), null);
  });
});

describe('runPass', () => {
  const now = at('2030-01-05T04:00:00Z');
  const fake = (threads, text) => {
    const sent = [];
    const t3 = (args, input) => {
      if (args[1] === 'list') return JSON.stringify(threads);
      if (args[1] === 'show') return JSON.stringify(detail(text));
      sent.push([args[2], input]);
      return '';
    };
    return { t3, sent };
  };
  it('wakes a stopped run once', () => {
    const { t3, sent } = fake([thread()], NOTICE);
    const s = state();
    runPass({ t3, state: s, config, now });
    runPass({ t3, state: s, config, now: now + 60_000 });
    assert.equal(sent.length, 1);
    assert.match(sent[0][1], /usage limit has reset/);
  });
  for (const [name, over] of [['errors', {}], ['a job that stays up', { status: 'completed', pendingBackgroundTasks: [{}] }]]) {
    it(`stops after the daily number of wakes for ${name}`, () => {
      const s = state();
      let count = 0;
      for (let run = 1; run <= 4; run++) {
        const { t3, sent } = fake([thread({ latestRunId: `run-${run}`, ...over })], 'Something broke');
        runPass({ t3, state: s, config, now: now + run * 60_000 });
        count += sent.length;
      }
      assert.equal(count, 2);
    });
  }
  it('does not go over the number of threads that may run', () => {
    const running = [1, 2].map((n) => thread({ threadId: `r${n}`, status: 'running' }));
    const { t3, sent } = fake([...running, thread({ threadId: 'a' }), thread({ threadId: 'b' })], NOTICE);
    runPass({ t3, state: state(), config, now });
    assert.deepEqual(sent.map(([id]) => id), ['a']);
  });
  it('sends nothing and keeps the state in a dry run', () => {
    const { t3, sent } = fake([thread()], NOTICE);
    const s = state();
    assert.equal(runPass({ t3, state: s, config, now, dryRun: true }).length, 1);
    assert.equal(sent.length, 0);
    assert.deepEqual(s.woken, {});
  });
  it('tries again on the next pass when the send fails', () => {
    const s = state();
    const t3 = (args) => {
      if (args[1] === 'list') return JSON.stringify([thread()]);
      if (args[1] === 'show') return JSON.stringify(detail(NOTICE));
      throw new Error('server is closed');
    };
    assert.equal(runPass({ t3, state: s, config, now }).length, 0);
    assert.deepEqual(s.woken, {});
  });
  it('skips an id that a shell could read as something else', () => {
    assert.equal(needsDetail(thread({ threadId: 'a&calc' }), state()), false);
  });
});

describe('t3Command', () => {
  it('uses the launcher of the desktop app on Windows and t3 from PATH elsewhere', () => {
    assert.equal(t3Command('win32', 'C:/Users/invented', ['thread', 'list'])[0], 'cmd.exe');
    assert.deepEqual(t3Command('linux', '/home/invented', ['thread', 'list']), ['t3', ['thread', 'list']]);
  });
});
