import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, describe, it } from 'node:test';
import {
  acquireLock,
  carriedPaths,
  carryFiles,
  classifyIssues,
  gitCommand,
  groupDiff,
  isStaleLock,
  keepAwake,
  makeSnapshot,
  parseAddedLines,
  parseArgs,
  removeDeadSnapshots,
  removeSnapshot,
  renderReport,
  resolvePlatform,
  scanCommand,
  sonarSettings,
} from './sonar-group.mjs';

const KEY = 'demo-project';

const diffText = [
  'diff --git a/src/a.ts b/src/a.ts',
  '--- a/src/a.ts',
  '+++ b/src/a.ts',
  '@@ -10,0 +11,3 @@ function load() {',
  '+  const x = 1;',
  '+  const y = 2;',
  '+  return x + y;',
  '@@ -40 +43 @@',
  '-old',
  '+new',
  '@@ -60,2 +63,0 @@',
  '-gone',
  '-gone too',
  'diff --git a/src/removed.ts b/src/removed.ts',
  '--- a/src/removed.ts',
  '+++ /dev/null',
  '@@ -1,2 +0,0 @@',
  '-a',
  '-b',
  'diff --git a/src/b.ts b/src/b.ts',
  'new file mode 100644',
  '--- /dev/null',
  '+++ b/src/b.ts',
  '@@ -0,0 +1,2 @@',
  '+export const b = 1;',
  '+export const c = 2;',
].join('\n');

const issue = (component, startLine, over = {}) => ({
  rule: 'typescript:S1234',
  component: `${KEY}:${component}`,
  message: 'invented message',
  ...(startLine === undefined ? {} : { line: startLine, textRange: { startLine, endLine: startLine } }),
  ...over,
});

describe('parseAddedLines', () => {
  it('takes the added line ranges of each hunk and skips deletions and removed files', () => {
    const added = parseAddedLines(diffText);
    assert.deepEqual(added.get('src/a.ts'), [{ start: 11, end: 13 }, { start: 43, end: 43 }]);
    assert.deepEqual(added.get('src/b.ts'), [{ start: 1, end: 2 }]);
    assert.equal(added.has('src/removed.ts'), false);
  });
});

describe('classifyIssues', () => {
  const diff = { added: parseAddedLines(diffText), newFiles: new Set(['src/b.ts']) };

  it('marks an issue on an added line as new and an issue on an old line as previous', () => {
    const { fresh, previous } = classifyIssues([issue('src/a.ts', 12), issue('src/a.ts', 30)], diff, KEY);
    assert.deepEqual(fresh.map((i) => i.line), [12]);
    assert.deepEqual(previous.map((i) => i.line), [30]);
  });

  it('marks the cognitive complexity of an old function as new when the group adds an increment', () => {
    const complexity = issue('src/a.ts', 5, {
      rule: 'typescript:S3776',
      flows: [{ locations: [{ component: `${KEY}:src/a.ts`, textRange: { startLine: 43, endLine: 43 } }] }],
    });
    assert.deepEqual(classifyIssues([complexity], diff, KEY).fresh, [complexity]);
  });

  it('ignores a secondary location in another file', () => {
    const other = issue('src/a.ts', 5, {
      flows: [{ locations: [{ component: `${KEY}:src/c.ts`, textRange: { startLine: 12, endLine: 12 } }] }],
    });
    assert.deepEqual(classifyIssues([other], diff, KEY).previous, [other]);
  });

  it('marks a whole-file issue as new only when the file is new in the group', () => {
    const { fresh, previous } = classifyIssues([issue('src/b.ts', undefined), issue('src/a.ts', undefined)], diff, KEY);
    assert.deepEqual(fresh.map((i) => i.component), [`${KEY}:src/b.ts`]);
    assert.deepEqual(previous.map((i) => i.component), [`${KEY}:src/a.ts`]);
  });
});

describe('renderReport', () => {
  it('lists the new issues, counts the previous ones, shows the measures and gives the verdict', () => {
    const report = renderReport(KEY, 'audit-g1', { fresh: [issue('src/a.ts', 12)], previous: [issue('src/a.ts', 30)] }, [
      { file: 'src/a.ts', ncloc: '120', complexity: '14', cognitive_complexity: '9' },
    ]);
    assert.match(report, /project=demo-project version=audit-g1/);
    assert.match(report, /new=1\n {2}S1234 src\/a\.ts:12 invented message/);
    assert.match(report, /previous=1/);
    assert.match(report, /src\/a\.ts ncloc=120 complexity=14 cognitive_complexity=9/);
    assert.match(report, /gate=FAIL\n$/);
  });

  it('gives PASS when the group adds no issue', () => {
    assert.match(renderReport(KEY, 'audit-g1', { fresh: [], previous: [] }, []), /gate=PASS\n$/);
  });
});

describe('parseArgs', () => {
  it('accepts a project key and a version with the change name and the group number', () => {
    assert.deepEqual(parseArgs(['example-app', '--version', 'audit-sonar-g2']), { projectKey: 'example-app', version: 'audit-sonar-g2', base: 'HEAD' });
  });

  it('takes the commit before the group, and rejects an option in its place', () => {
    assert.equal(parseArgs(['example-app', '--version', 'audit-g2', '--base', 'abc123']).base, 'abc123');
    assert.throws(() => parseArgs(['example-app', '--version', 'audit-g2', '--base']), /Usage/);
    assert.throws(() => parseArgs(['example-app', '--base', '--version', 'audit-g2']), /Usage/);
  });

  it('rejects a missing project key or a version without a group number', () => {
    assert.throws(() => parseArgs(['--version', 'audit-g2']), /Usage: sonar-group <project-key>/);
    assert.throws(() => parseArgs(['example-app', '--version', 'audit']), /<change>-g<N>/);
    assert.throws(() => parseArgs([]), /Usage/);
  });
});

describe('sonarSettings', () => {
  it('requires SONAR_HUB because each machine has its own folder', () => {
    assert.throws(() => sonarSettings({}, '/home/invented'), /SONAR_HUB is missing/);
  });

  it('uses the local server and the hub token when only SONAR_HUB is set', () => {
    assert.deepEqual(sonarSettings({ SONAR_HUB: '/opt/sonar-hub' }, '/home/invented'), {
      hub: '/opt/sonar-hub',
      hostUrl: 'http://127.0.0.1:9000',
      // join, so the expected path uses the separator of the host that runs the test.
      tokenFile: join('/home/invented', '.config', 'sonar-group', 'token'),
    });
  });

  it('takes the URL and the token file that the person sets', () => {
    const settings = sonarSettings(
      { SONAR_HUB: '/opt/sonar-hub', SONAR_HOST_URL: 'http://localhost:9100/', SONAR_TOKEN_FILE: '/secrets/token' },
      '/home/invented',
    );
    assert.equal(settings.hostUrl, 'http://localhost:9100');
    assert.equal(settings.tokenFile, '/secrets/token');
  });
});

describe('keepAwake', () => {
  const fakeStart = (calls) => (command, args, options) => {
    calls.push({ command, args, options });
    return { on: () => {}, unref: () => {} };
  };

  it('holds off idle sleep on macOS until the process ends', () => {
    const calls = [];
    assert.notEqual(keepAwake('macos', 4321, fakeStart(calls)), null);
    assert.deepEqual(calls, [{ command: '/usr/bin/caffeinate', args: ['-i', '-w', '4321'], options: { stdio: 'ignore' } }]);
  });

  it('starts nothing on another platform', () => {
    const calls = [];
    assert.equal(keepAwake('linux', 4321, fakeStart(calls)), null);
    assert.deepEqual(calls, []);
  });
});

describe('resolvePlatform', () => {
  it('detects the platform from Node when SONAR_PLATFORM is unset or auto', () => {
    assert.equal(resolvePlatform(undefined, 'darwin'), 'macos');
    assert.equal(resolvePlatform('auto', 'win32'), 'windows');
    assert.equal(resolvePlatform('', 'linux'), 'linux');
    assert.equal(resolvePlatform(undefined, 'freebsd'), 'linux');
  });

  it('uses the value that the person sets, over the detection', () => {
    assert.equal(resolvePlatform('windows', 'linux'), 'windows');
    assert.equal(resolvePlatform('linux', 'win32'), 'linux');
  });

  it('rejects an unknown value', () => {
    assert.throws(() => resolvePlatform('win32', 'win32'), /SONAR_PLATFORM must be auto, linux, macos, or windows/);
  });
});

describe('scanCommand', () => {
  it('runs scan.sh directly on Linux and macOS, and through bash on Windows', () => {
    const args = ['example-app', '/repo', 'audit-g2'];
    assert.deepEqual(scanCommand('linux', '/hub/scan.sh', args), ['/hub/scan.sh', args]);
    assert.deepEqual(scanCommand('macos', '/hub/scan.sh', args), ['/hub/scan.sh', args]);
    assert.deepEqual(scanCommand('windows', '/hub/scan.sh', args), ['bash', ['/hub/scan.sh', ...args]]);
  });
});

describe('gitCommand', () => {
  it('uses the fixed path on Linux and macOS, and git.exe from PATH on Windows', () => {
    assert.equal(gitCommand('linux'), '/usr/bin/git');
    assert.equal(gitCommand('darwin'), '/usr/bin/git');
    assert.equal(gitCommand('win32'), 'git.exe');
  });
});

describe('carriedPaths', () => {
  const config = (project) => JSON.stringify({ defaults: { coverage_report: '' }, projects: { demo: project } });

  it('takes the coverage report and the generated files of the project', () => {
    assert.deepEqual(carriedPaths(config({ coverage_report: 'coverage/lcov.info', generated: ['app/.types'] }), 'demo'), ['coverage/lcov.info', 'app/.types']);
    assert.deepEqual(carriedPaths(config({}), 'demo'), []);
  });

  it('rejects a path outside the repository', () => {
    assert.throws(() => carriedPaths(config({ generated: ['../secrets'] }), 'demo'), /outside the repository/);
  });
});

describe('the lock', () => {
  const dir = mkdtempSync(join(tmpdir(), 'sonar-lock-'));
  after(() => rmSync(dir, { recursive: true, force: true }));

  it('is stale when its process is dead, when it is old, or when it has no pid', () => {
    assert.equal(isStaleLock('10 1000', 2000, () => true), false);
    assert.equal(isStaleLock('10 1000', 2000, () => false), true);
    assert.equal(isStaleLock('10 1000', 1000 + 121 * 60_000, () => true), true);
    assert.equal(isStaleLock('text', 2000, () => true), true);
  });

  it('makes a second scan wait until the first one releases it', async () => {
    const file = join(dir, 'a.lock');
    const release = await acquireLock(file);
    const order = [];
    const second = acquireLock(file, { poll: 5 }).then((r) => { order.push('second'); return r; });
    await new Promise((done) => setTimeout(done, 40));
    order.push('first ends');
    release();
    (await second)();
    assert.deepEqual(order, ['first ends', 'second']);
    assert.equal(existsSync(file), false);
  });

  it('takes over the lock of a dead process', async () => {
    const file = join(dir, 'b.lock');
    writeFileSync(file, `999999999 ${Date.now()}`);
    (await acquireLock(file, { wait: 0 }))();
  });

  it('fails when the wait is over, and leaves the lock of the other scan', async () => {
    const file = join(dir, 'c.lock');
    const release = await acquireLock(file);
    await assert.rejects(acquireLock(file, { wait: 10, poll: 5 }), /did not run/);
    assert.equal(existsSync(file), true);
    release();
  });
});

describe('the snapshot', () => {
  const dir = mkdtempSync(join(tmpdir(), 'sonar-snap-'));
  after(() => rmSync(dir, { recursive: true, force: true }));
  const repo = join(dir, 'repo');
  const root = join(dir, 'snapshots');
  mkdirSync(repo);
  const git = (...args) => execFileSync(gitCommand(process.platform), ['-C', repo, '-c', 'user.name=t', '-c', 'user.email=t@localhost', ...args], { encoding: 'utf8' }).trim();
  const write = (name, text) => writeFileSync(join(repo, name), text);
  git('init', '-q');
  write('a.ts', 'one\n');
  write('.gitignore', 'lcov.info\n');
  git('add', '-A');
  git('commit', '-qm', 'base');
  const before = git('rev-parse', 'HEAD');
  write('a.ts', 'one\ntwo\n');
  git('commit', '-qam', 'group');
  write('b.ts', 'staged\n');
  write('lcov.info', 'report\n');
  git('add', '-A');
  const tree = git('write-tree');

  it('keeps the staged content while the worktree changes, and carries the ignored files', () => {
    const snapshot = makeSnapshot(repo, tree, root);
    write('b.ts', 'edited later\n');
    carryFiles(repo, snapshot, ['lcov.info']);
    assert.equal(readFileSync(join(snapshot, 'b.ts'), 'utf8').trim(), 'staged');
    assert.equal(readFileSync(join(snapshot, 'lcov.info'), 'utf8').trim(), 'report');
    removeSnapshot(snapshot);
    assert.equal(existsSync(snapshot), false);
    assert.equal(git('worktree', 'list', '--porcelain').match(/^worktree /gm).length, 1);
  });

  it('removes the copy of a killed scan and keeps the copy of a live one', () => {
    const snapshot = makeSnapshot(repo, tree, root);
    removeDeadSnapshots(root, () => true);
    assert.equal(existsSync(snapshot), true);
    removeDeadSnapshots(root, () => false);
    assert.equal(existsSync(snapshot), false);
  });

  it('gates only the staged lines by default, and also the commits of the group with a base', () => {
    assert.deepEqual(groupDiff(repo, 'HEAD', tree).files, ['b.ts']);
    const group = groupDiff(repo, before, tree);
    assert.deepEqual(group.files, ['a.ts', 'b.ts']);
    assert.deepEqual(group.diff.added.get('a.ts'), [{ start: 2, end: 2 }]);
    assert.deepEqual([...group.diff.newFiles], ['b.ts']);
  });
});
