## Harness v3: less fixed structure

Harness v3 applies the guidance of
[Unhobbling agent harnesses](https://claude.dev/blog/unhobbling-agent-harnesses/) (December 2026).
Its claim: structure that patched the gaps of earlier models now costs tokens with no gain in
accuracy. Its measured examples are a review on every step (+89 % cost), a required delegation
(+55 %), a verification instruction (+23 %), emphasis words (+11 %), and a token budget too small
for the task (late work fell from 100 % to 41 % resolved).

### What changed

| Area | v2 | v3 |
|---|---|---|
| Review | `reviewer` before the commit of each `tasks.md` group, plus a second reviewer in `MODE: critical` for `[critical]` items | The tests check each group. The `reviewer` checks the finished diff of each PR, once, and examines `[critical]` items harder in the same pass |
| Reviewer limits | 20 tool calls (10 in critical mode), 3 imports, a 40-line verdict, no reads of the spec | The reason ("each call re-reads the context") and `effort: high`, without fixed numbers. It reads the spec and the design when the prompt does not paste them |
| Delegation | The wiseman rule as an order. Implementation never delegated. v2 sent each broad search to `Explore` | Each agent says when it is worth its cost. Claude decides |
| Process | 5 numbered steps with exact `awk` commands to build the reviewer prompt. v2 reading rules (300-line limit, no re-reads) | The finish line of a group and of a change. Removed the reading rules |
| Rules | Rules without a reason. The comment rule twice (global and template). Stack-specific lessons without scope | Each rule says when it applies and why. The template points to the global comment rule |
| Persistence | Stop only on the listed approvals | Also names the stops to avoid. A blocker outside the code goes to **Blocked on me**, and the work continues |
| Metrics | Six metrics, no cost | Metric 7: tokens per session, split per agent type |

The agents now set `effort: high` in their frontmatter. `wiseman` keeps `model: opus`, the model of
the copy installed on the machine, which differed from the repository (`fable`).

### Baseline (before v3)

Window: 2026-11-11 to 2026-12-11, `npm run harness:metrics -- --since=2026-11-11`.
The projects are anonymous. Only counts are recorded here.

| Metric | Project A | Project B |
|---|---|---|
| 1. Spec first-pass yield | 50 % (3 of 6 changes) | 80 % (33 of 41 changes) |
| 2. Review rounds in planning | no record | no record |
| 3. Rework in prod | no deploy data | no deploy data |
| 4a. Reviewer FAIL on the first verdict | 41 % (20 of 49) | no reviewer runs |
| 4b. FAIL with a substantive finding | 100 % (13 functional bugs, 5 spec gaps, 1 missing test, 1 security) | no reviewer runs |
| 5. Corrections per prompt | 7 % (9 of 131) | 0 % (0 of 9) |
| 6. Context per call, main session | mean 243k, p50 219k, p90 457k | mean 146k, p50 149k, p90 195k |
| 7. Tokens per session | 31.8M (output 0.2M) | 9.0M (output 0.1M) |
| Sessions; compactions | 19; 9 | 1; 1 |
| Subagent share of all tokens | 7 % | 0 % |

Tokens per agent in Project A: main 93 %, `reviewer` 4 % (504 calls), `spec-reviewer` 2 % (140
calls), `wiseman` under 1 % (41 calls).

### Limits of this baseline

- Project A has its own `.claude/agents/reviewer.md` and a review flow in its own `CLAUDE.md`. A
  project agent wins over the user agent of the same name, so the v3 reviewer and the v3 template
  do not reach it. A separate PR in Project A applies v3 to its own review flow: one review per
  task group, no review in the middle of a task, and one `spec-reviewer` audit at the close.
- In Project A the per-group review finds real defects (4b is 100 %), so v3 keeps it. Watch 4a and
  4b after v3: if fewer reviews let more bugs through, rework and corrections rise.
- Project B has the transcripts of one session in this window on this machine. Its metrics 5, 6,
  and 7 are not a usable baseline; its metric 1 is.
- No project follows the `spec(<change>): round N` commit rule, so metric 2 has no record.
- Neither project has GitHub deployments of `prod`, so metric 3 has no data.

### Assessment

Run the same command in both projects about four weeks after the merge, with `--since=` set to the
merge date, and compare the table above. v3 is better if metric 7 falls and metrics 1 and 5 stay
the same or improve. If metric 5 rises, read the corrections: they show which removed rule was
still needed.
