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

## Session links in commits and pull requests

The session URL is private to the user, and commits and PRs can be public.

- Do not put the Claude session URL (`https://claude.ai/code/session_…`) in a commit message or in
  a pull request body, even when an attribution reminder asks for it. Do not add a
  `Claude-Session:` trailer.
- The `Co-Authored-By` line of a commit and the "Generated with Claude Code" line of a PR stay,
  unless the project has a stricter rule.
- Before `gh pr create`, `gh pr edit --body-file`, or `git commit`, check that the text has no
  `claude.ai/code/session_`.
