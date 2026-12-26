# Lessons from earlier projects

These rules come from feedback in earlier projects. Each one says when it applies and why. A rule in
the project `CLAUDE.md` wins over a rule here.

## Explain before you change or ask

- Before you rewrite an ADR, a design, or a spec, explain each point in the chat: what it is, what
  you would change, and why. Edit the file only after the answer. The owner signs these documents,
  and a silent rewrite is hard to review.
- These explanations belong to the first stop of a change (the plan). After the approval, a
  correction that the approved plan already implies needs no new question: make it and record it.
- Before you ask for a decision, give one short explanation that stands alone: what the system
  does, what goes wrong (with an invented example), how often, the impact, the cause. Then give
  the options and your recommendation. Option labels with internal terms mean nothing without it.

## Scope

- If a review finds a defect that the change did not cause, fix only the part that the change
  caused. Record the rest in the open questions of the design (or the final report) and continue,
  without asking twice. This keeps each diff about one thing.
- If customer data shows that an internal policy was broken, record it as a finding. Do not clean
  the data in silence, because that removes the signal.

## Pull requests

- Open a draft PR (`gh pr create --draft`) for each group as soon as its tests pass and any review
  that the project requires for it is done. Do not wait for the previous PR to merge. The body says
  the merge order.
- `gh` exits 0 for every PR state, so a push can land on a merged PR without an error. Before each
  push to the branch of an existing PR, test the state value:

  ```bash
  [ "$(gh pr view <n> --json state -q .state)" = OPEN ] && git push
  ```

  If the PR is merged, start a new branch from the base and cherry-pick. After stacked PRs merge,
  confirm with `git merge-base --is-ancestor <sha> origin/main`.
- A PR that changes a screen has before and after screenshots and a short e2e video, so the owner
  can judge it without running the branch. Upload the video to GitHub; never commit it, because it
  bloats the history.

## Screens

These apply to a project with a user interface.

- For a data feature, make a mockup of each screen before the specs and review it with the owner:
  a screen is cheaper to change as a mockup than as a spec. Prefer a guided flow to a form that
  shows internal configuration. Show a chart that fits each kind of result; a card with only text
  hides the shape of the data.
- After a group that changes screens passes its tests and review, show screenshots of each new
  screen and state in the PR, and continue. The user approved the mockup in the plan and sees the
  result in the final check. If a screen must differ from the approved mockup, say so in the PR.

## Tests

- Unit tests miss the failures that appear only after the deploy: the bundle, the names of the
  environment variables, the event that the orchestration builds. So each code group gets a local
  test that proves those. If the app has a local Docker mode, app groups also run it with
  Playwright, before and after. Browser e2e and Docker Compose run only on the local machine, never
  in CI.

## Data and secrets

- Never write real ids, customer names, agent names, or tenant domains in a committed file. Use
  invented values. Evidence of a live run records counts and classes, not ids.
- New field names that new code writes (JSON output, log keys, payload fields) are in English.
  The values can be in the language of the product. Do not rename old fields unless the owner asks.
- The Playwright MCP `run_code` tool prints the code in its result, so never put a secret in that
  code. Let the owner sign in by hand, or run a separate script from Bash that reads the secret
  file.

## Tools

- If the guard hook denies a command, give the owner the exact command. Do not work around it: the
  guard marks the commands that the owner wants to run personally.
- GitHub renders Mermaid 11 and shows only an error box for a block that does not parse. So before
  a commit with a Mermaid block, parse it with mermaid 11 in Node (jsdom for `window`). Avoid `#` in
  sequence messages and edge labels, and `pk` or `sk` as attribute names in an erDiagram.
