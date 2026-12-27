import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { blockers, busyWorkflows, nextStep, parseArgs, parseConfig } from './merge-ready.mjs';

const config = parseConfig(JSON.stringify({
  requiredChecks: ['check'], evidence: [['gate=PASS', 'gate=not needed'], 'review=PASS'], ownerPaths: ['infra/'],
}));
const check = (over = {}) => ({ name: 'check', status: 'COMPLETED', conclusion: 'SUCCESS', ...over });
const pr = (over = {}) => ({
  state: 'OPEN', isDraft: false, isCrossRepository: false, baseRefName: 'main', mergeable: 'MERGEABLE', reviewDecision: '',
  statusCheckRollup: [check()], body: 'gate=PASS\nreview=PASS', changedFiles: 1, ...over,
});
const files = [{ filename: 'src/a.ts' }];
const found = (over, list = files) => blockers(pr(over), list, config, 'main');

describe('blockers', () => {
  it('finds nothing for a PR that meets every condition', () => assert.deepEqual(found(), []));
  it('accepts the other text of an evidence line', () => assert.deepEqual(found({ body: 'gate=not needed, review=PASS' }), []));
  for (const [name, over, text] of [
    ['a merged PR', { state: 'MERGED' }, /MERGED/],
    ['a draft', { isDraft: true }, /draft/],
    ['a fork', { isCrossRepository: true }, /fork/],
    ['a stacked PR on another branch', { baseRefName: 'change/x-1' }, /base is change/],
    ['a conflict', { mergeable: 'CONFLICTING' }, /CONFLICTING/],
    ['requested changes', { reviewDecision: 'CHANGES_REQUESTED' }, /requested changes/],
    ['a missing required check', { statusCheckRollup: [] }, /"check" has not passed/],
    ['a required check that was skipped', { statusCheckRollup: [check({ conclusion: 'SKIPPED' })] }, /has not passed/],
    ['a check that still runs', { statusCheckRollup: [check(), { name: 'e2e', status: 'IN_PROGRESS', conclusion: '' }] }, /"e2e" is IN_PROGRESS/],
    ['a body with no review result', { body: 'gate=PASS' }, /review=PASS/],
    ['a template that nobody filled', { body: '<!-- write gate=PASS, and review=PASS -->' }, /no "review=PASS"/],
    ['a file list that is not complete', { changedFiles: 2 }, /1 of 2 files/],
  ]) it(`blocks ${name}`, () => assert.match(found(over).join('\n'), text));
  it('leaves the rules, the workflows and the reserved paths to the owner, also after a rename', () => {
    for (const file of [{ filename: '.claude/agent-merge.json' }, { filename: '.github/workflows/ci.yml' }, { filename: 'CLAUDE.md' },
      { filename: 'infra/main.tf' }, { filename: 'src/b.ts', previous_filename: '.claude/settings.json' }]) {
      assert.match(found({}, [file]).join('\n'), /the owner merges/);
    }
  });
});

describe('busyWorkflows', () => {
  const now = Date.parse('2030-01-01T12:00:00Z');
  const ago = (seconds) => new Date(now - seconds * 1000).toISOString();
  const run = (over) => ({ workflowName: 'Deploy', event: 'push', status: 'completed', createdAt: ago(600), updatedAt: ago(300), ...over });
  for (const [name, over, expected] of [
    ['a run in progress', { status: 'in_progress' }, ['Deploy']],
    ['a queued run', { status: 'queued', createdAt: ago(5) }, ['Deploy']],
    ['a run that ended a moment ago, before the next one starts', { updatedAt: ago(5) }, ['Deploy']],
    ['a run that ended', {}, []],
    ['a run that is stuck for hours', { status: 'queued', createdAt: ago(3 * 3600) }, []],
    ['a run of a pull request', { status: 'in_progress', event: 'pull_request' }, []],
  ]) it(`${expected.length > 0 ? 'waits for' : 'ignores'} ${name}`, () => assert.deepEqual(busyWorkflows([run(over)], now), expected));
});

describe('nextStep', () => {
  const step = (over) => nextStep({ mergeable: 'MERGEABLE', found: [], busy: [], waitedMs: 0, quietMs: 0, dryRun: false, ...over }).action;
  const unknown = { mergeable: 'UNKNOWN', found: found({ mergeable: 'UNKNOWN' }) };
  const minutes = (n) => n * 60_000;
  it('merges when nothing blocks and nothing runs', () => assert.equal(step(), 'merge'));
  it('waits for a deploy, and refuses after the limit', () => {
    assert.equal(step({ busy: ['Deploy'], waitedMs: minutes(29) }), 'wait');
    assert.equal(step({ busy: ['Deploy'], waitedMs: minutes(30) }), 'refuse');
  });
  it('waits a short time while GitHub computes mergeable', () => {
    assert.equal(step(unknown), 'wait');
    assert.equal(step({ ...unknown, waitedMs: minutes(12), quietMs: 0 }), 'wait', 'the wait for a deploy does not use this limit');
    assert.equal(step({ ...unknown, quietMs: minutes(2) }), 'refuse');
  });
  it('refuses at once for a cause that waiting does not correct', () => {
    assert.equal(step({ busy: ['Deploy'], found: ['the PR is a draft'] }), 'refuse');
    assert.equal(step({ ...unknown, found: [...unknown.found, 'the PR is a draft'] }), 'refuse');
  });
  it('never waits in a dry run', () => assert.equal(step({ busy: ['Deploy'], dryRun: true }), 'refuse'));
});

describe('parseConfig', () => {
  it('takes the workflows to wait for, and none by default', () => {
    const base = { requiredChecks: ['check'], evidence: [], ownerPaths: [] };
    assert.deepEqual(parseConfig(JSON.stringify(base)).waitFor, []);
    assert.deepEqual(parseConfig(JSON.stringify({ ...base, waitFor: ['Deploy'] })).waitFor, ['Deploy']);
    assert.throws(() => parseConfig(JSON.stringify({ ...base, waitFor: 'Deploy' })), /waitFor must be/);
  });
  it('rejects a config that would skip the checks', () => {
    assert.throws(() => parseConfig('{"requiredChecks":[],"evidence":[],"ownerPaths":[]}'), /must name a check/);
    assert.throws(() => parseConfig('{"requiredChecks":["check"]}'), /must be a list/);
  });
});

describe('parseArgs', () => {
  it('takes one PR number', () => {
    assert.deepEqual(parseArgs(['12', '--dry-run']), { number: '12', dryRun: true });
    for (const argv of [[], ['x'], ['12', '--admin'], ['1', '2']]) assert.throws(() => parseArgs(argv), /Usage/);
  });
});
