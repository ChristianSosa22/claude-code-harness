import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { blockers, parseArgs, parseConfig } from './merge-ready.mjs';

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

describe('parseConfig', () => {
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
