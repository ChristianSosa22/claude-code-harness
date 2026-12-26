## Two stops per change

An investigation of one month of transcripts asked why a finished feature takes days. The model was not the cause: most
of the time, nobody and nothing worked on the feature.

### What changed

| Area | Before | Now |
|---|---|---|
| Owner | Asked at each group, each merge, and each sign-in | Asked twice: the plan with all questions, and one final check |
| Merge | Only the owner | `merge-ready`, in a repository that opts in |
| Stopped threads | Wait until a person writes to them | `thread-watch` restarts them |
| Slow checks | The session waits for each one | They run on a frozen commit while the next group starts |
| Sonar | Scans the live worktree; exits when another scan runs | Scans a copy of the index; waits for its turn |

### Baseline (before)

Window: 2026-11-25 to 2026-12-25, one project, anonymous. "Elapsed" is from the first message to the last merge.

| Measure | Value |
|---|---|
| Finished features | 10 |
| Elapsed per feature | median 3.7 days, mean 6.9 days |
| Working time per feature (9 features) | median 4.4 h, mean 6.1 h |
| Elapsed time of all features | 1,262 h |
| - work | 55 h |
| - queued behind other features | 493 h |
| - waiting for the owner | 379 h |
| - stopped (dead job, sleep, usage limit) | 335 h |
| Share of checks in the working time | about 70 % |
| Sonar scans | 98 for 49 groups; 66 more exits without a scan |

### What to compare

After about 10 more features, compare the same measures. Expect less time for "waiting for the owner" and "stopped".
Quality must hold: compare reviewer `FAIL` on the first verdict, defects found after the merge, and decisions that the
owner reversed in the final check. If reversed decisions grow, the plan stop asks too little.

### Limits

- The baseline comes from the transcripts of one machine and one owner.
- The split of the elapsed time comes from rules over timestamps (for example, a job counts as dead after 45 minutes of
  silence), so read the parts as estimates.
