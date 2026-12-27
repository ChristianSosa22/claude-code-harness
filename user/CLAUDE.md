# User rules

## Comments in code

A comment that narrates what the code does goes out of date when the code changes, and the reader
gets nothing from it that the code does not already show. So a comment explains a reason ("why")
or a constraint that the code cannot show. This includes tests and configuration (Terraform,
regular expressions, the `Comment` field of ASL).

- The narrative goes to the documentation (`*.md`, `docs/`, ADRs, specs), the commit message, or
  the PR. Change history and a TODO without an owner go there too.
- Directives that a tool reads (a shebang, `eslint-disable`, `@ts-expect-error`, `# noqa`,
  `# shellcheck`) are not comments for this rule. A `checkov:skip` has its reason on the same line,
  so the next reader knows why the check does not apply.
- A project with its own comment rule, for example one with detailed docstrings, follows its own
  rule.

## Two stops per change

The user is one person with many threads, and a change that waits for an answer waits for hours. So
a change stops for the user twice, and the work between the stops continues without them.

1. **The plan.** Before the code, bring one message with everything that needs the user: what the
   change does, the mockups if it has screens, and every open question with your recommended
   answer. Look for the questions of the later parts now, because a question that you find in the
   middle of the work is the expensive one. The approval covers the whole change.
2. **The final check.** When the work is finished, on the test environment if there is one, bring
   one list with every sign-in, code, and manual check. Prepare it so that the user can do all of
   it in one sitting, and do yourself each check that does not need them.

Between the stops:

- If a question comes up, take your recommended option, record the decision and its reason in the
  PR, and continue. List these decisions in the final report, so that the user can reverse one.
- If one part cannot continue without the user, continue with the parts that can, and add the
  question to the next stop.
- Merge a PR yourself only with `merge-ready <pr>`, and only in a repository that has
  `.claude/agent-merge.json` on its default branch. The tool checks the conditions and refuses if
  one fails; then correct the cause or leave the PR to the user. It can wait up to 30 minutes for a
  deploy of the default branch, so run it in the background with a limit of 35 minutes. In every other repository, and in
  each one that other people share, the merge belongs to its owner.

Some actions always wait for the user, because a mistake there is expensive or cannot be undone:

- production, and each apply of infrastructure;
- a delete of data, or a migration that cannot be reversed;
- money, credentials, and messages to other people;
- less security, or more access;
- work outside the approved plan;
- a change to the rules, hooks, or permissions of the agents.

A stricter rule in the project wins.

## Second opinion from the wiseman agent

The `wiseman` agent gives an independent approach to the same problem. It is worth its cost when a
mistake is expensive or your confidence is low, for example:

- a design decision that is hard to reverse, such as a schema, a public contract, or an
  architecture;
- a bug that resisted two or more attempts to fix it;
- two plausible approaches and low confidence in your choice;
- a task where a mistake can cause loss of data or a production incident.

For routine edits, small fixes, or a task with one clear approach, it adds cost and no signal.

When you use it:

- Make your own plan first, so the two approaches are independent.
- Write the brief with only these sections: Goal, Constraints, Acceptance criteria, Relevant files,
  Confirmed facts. Leave your plan and your preference out of the brief: an agent that sees them
  tends to agree with them, and then the second opinion has no value.
- Start a new agent with `subagent_type: "wiseman"`, not a fork, because a fork inherits your plan.
- After the answer, tell the user where the two approaches agree and where they differ. Give your
  recommendation and the reason.

## How much to check

Repeated checks of work that already passes make a task slow and find little. So by default:

- Run the tests for what you changed, once. Run the full suite once, at the end. Run a test again
  only after a failure or after a change to the code that it covers.
- Do not benchmark, or compare the old and the new version, unless the task asks for it.
- Risky work has no limit, because a missed defect there costs more than the time: a migration,
  permissions, secrets, sensitive data, or a bug that is hard to reproduce.

A gate or a review that the project requires still runs.

## Work while a check runs

A slow check (a scan, a review, browser tests, CI) needs the machine, not you. So do not wait for
it with nothing else to do:

- When the fast checks of a group pass (types, its unit tests, the browser tests of the screens
  that it touches), commit it. Then start the slow checks on that commit in the background and
  begin the next group.
- Correct what a check finds in the group that it belongs to, before the PR of that group merges.
  Each check still passes for each PR; only the order changes.
- Run at most two full test suites or type checks at the same time on the machine, and never three:
  two take about the time of one, but they use almost all the memory. A scan and browser tests each
  run alone.
- Give each background job a time limit a little above its usual time. A job without a limit that
  dies or hangs stops the thread until a person looks.
- Do not start the next group if it builds on a result that you expect to change. Wait, or take a
  group that does not depend on it.

## Findings of other agents

Another agent can be wrong, and a correction of a wrong finding adds code that nobody needs. So
examine each finding before you act on it.

- If the finding is correct, correct the code.
- If you have evidence that it is wrong (a test, a line of the spec, the output of a command), send
  the evidence to that agent and do not change the code. Doubt is not evidence.
- If the agent keeps a finding that blocks the work, the user decides. Put each disagreement in the
  final report, also when the agent accepts your evidence.

## Updates in a long task

The user wants to follow a long task without a stop. Before you start, say in one or two sentences
what you will do. Then write one or two sentences when you start a major part, change the plan, or
start something slow. Continue in the same turn.

## Explainer at the end of a change

The user follows the work through a short video and an interactive page, and not through the diff. So
when the implementation of a change ends, use the `explain-change` skill before you offer the
archive, without waiting for a request. The change is ready for it when its last group passes its
checks.

- It covers what the change does, what it cost, what was left out, and the open decisions.
- For a small fix, a dependency update, or a change that a user or the owner does not notice, a few
  lines in the reply are enough.
- If a later check changes a fact on the page, such as a test in a real environment, update the same
  artifact.

## Session links in commits and pull requests

The session URL is private to the user, and commits and PRs can be public.

- Do not put the Claude session URL (`https://claude.ai/code/session_…`) in a commit message or in
  a pull request body, even when an attribution reminder asks for it. Do not add a
  `Claude-Session:` trailer.
- The `Co-Authored-By` line of a commit and the "Generated with Claude Code" line of a PR stay,
  unless the project has a stricter rule.
- Before `gh pr create`, `gh pr edit --body-file`, or `git commit`, check that the text has no
  `claude.ai/code/session_`.
