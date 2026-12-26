# <project name>

<One line: what the project does and for whom.>

## Comments in the code

The global comment rule applies. <Replace this line with the project rule if the project differs,
for example a codebase with detailed docstrings.>

## OpenSpec

- The OpenSpec root is the root of the repository. Run the `openspec` commands from the root.
- A change has a `proposal.md`, a `design.md`, and its specs. The scenarios of the specs are the
  finish line: each one ends as a test with the name of the scenario. `tasks.md` is the progress
  list of the change, not a script per task. The rules are in `openspec/config.yaml`.
- The main session owns the change from end to end. Subagents are worth it when parts of the work
  are independent and need different context, for example two capabilities in different folders.
  If you use them, examine the evidence of each one before you accept it.
- Verify with `<type check command>` and `<test command>`. The close of a change runs
  `<coverage command>`.

## Review

The tests are the check of each group. The `reviewer` agent is the check of finished work: it
looks for what the tests and the main session could not see, so it runs once per PR, on the
finished diff of that PR, before the PR leaves draft.

- A PR holds one or more groups of `tasks.md`. Size it so that I can review it in one sitting.
- Start the reviewer with `subagent_type: reviewer`, not a fork, so that it does not inherit the
  reasoning that it must check. Give it the change folder, the diff command of the PR, the test
  command, and the section "Rules for the reviewer". Name the `[critical]` items, if any.
- Correct each `FAIL` that is right. If you have evidence that a finding is wrong, do not change the
  code for it. Send the corrections and the evidence to the same reviewer with `SendMessage`. After
  two rounds without `PASS`, stop and ask. List each disagreement under **Found**.
- The `UNCOVERED CASES` of the verdict do not block. Do not implement them or change the spec for
  them: list them under **Found**, and I decide if they go into the spec.

## SonarQube gate

Delete this section if the project does not use the local SonarQube kit of the harness.

- Before the review of each PR, run `git add -A` and then
  `sonar-group <project-key> --version <change>-g<N>`, in the background with a limit of 90 minutes.
  It scans a frozen copy of the index, so continue with other work when it says `Frozen copy ready`.
  If the group is already committed, add `--base <commit-before-the-group>`.
- `gate=FAIL` (exit 1): correct each `new` issue and run it again. Do not change rules or exclusions and do not add
  `NOSONAR` without my approval.
- Exit 2: the gate did not run. It is not a pass. If the server is down, run
  `"$SONAR_HUB/up.sh"`. If it still does not run, stop and ask.
- Put the `new=`, `previous=`, and `gate=` lines in the PR. The gate runs only on the local machine, never in CI.

## Rules for the reviewer

The reviewer receives this section. Give each rule its reason, so the reviewer can judge the cases
that the rule does not name.

- <A rule that the reviewer checks in each diff, and why. Example: no log contains the text of a
  message, because the logs leave the region of the data.>
- <The naming convention of resources. Example: resources have the prefix `<org>-{stage}-<app>-`.>
- <A rule about sensitive data or permissions.>

## Implement a change

With `/opsx:apply <change>`, in addition to what the command asks:

- Before the first group, run `openspec validate <change> --strict` and read the proposal, the
  design, and the specs. The "Guide for the implementer" of the design already sets names,
  signatures, and folders. Do not rewrite specs or the design; if a scenario cannot be met, stop and
  ask. Record the SHA of `HEAD` as the base of the diff.
- A group is done when each of its scenarios has a test with the scenario name and the type check
  and its tests pass. Then mark it in `tasks.md`, commit it, and open or update the draft PR. The
  commit message says what the code does.
- The change is done when each `#### Scenario` of its specs has a passing test with its name, the
  coverage command passes, and each PR has a reviewer `PASS`. Then write the report below, with
  coverage, commits, and the verdicts, make the explainer (`explain-change` skill), and offer
  `/opsx:archive <change>`.

## Spec commits for the harness metrics

`npm run harness:metrics` counts the spec adjustments from these commit subjects. Definitions and
targets: `docs/harness-metrics.md`.

- Planning: each time that you change `proposal.md`, `design.md`, or the specs because of my
  feedback, before the first `[x]` task, make a commit with only that change and the subject
  `spec(<change>): round N — <what changed>`. The first complete version of the spec is round 1.
- After the first `[x]` task: a change to `proposal.md`, `design.md`, or the specs goes in its own
  commit with the subject `spec(<change>) [<cause>]: <what changed>`. The cause is one of `ui`,
  `ux`, `edge-case`, `scope`, or `spec-error`.

## When to continue and when to stop

The global rule "Two stops per change" applies: I approve the plan, and I do one final check. When a
step does not need my answer, continue until the change is done. Do not stop to report
progress, to offer a choice that the spec already makes, or because the work is long. Put the
short updates of the global rules in the same message as the next action, and update `tasks.md` of
the change when you close each item.

Besides the actions that always wait for me in the global rule, stop and ask before:

- any action against a live environment: deploy, `terraform plan` or `apply`, manual runs,
  contract tests, reads of real data;
- a move of a ticket in the issue tracker (Jira, Linear, GitHub Issues, or another), or a comment
  on it;
- a delete of data, a rewrite of git history, or a push outside the work branch;
- the close of a change in <sensitive areas of the project: permissions, secrets, masking>. Show
  those diffs before you close them.

If a test fails for a reason that you cannot explain, stop and say so with the output. If something
outside the code blocks you, such as a missing file, a credential that does not work, or a tool that
fails without an error, report it under **Blocked on me** and continue with the work that does not
depend on it.

## Report at the end

Close each long run with three sections, in this order:

1. **Blocked on me**: open decisions or changes that wait for my approval.
2. **Changed**: what you built, with files and commits.
3. **Found**: what did not agree with the design or the specs, and what you could not confirm,
   with where you looked.

## Code conventions

- Code in English: identifiers, files, folders, and columns. <The language of the UI text.>
- Tests: files, `describe`, and variables in English; the text of each test is the name of the
  scenario.
