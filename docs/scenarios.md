# Scenarios: problems and solutions

This file is for an agent (or a person) that installs or uses the harness and finds a problem. Find the symptom, do the
check, and apply the solution only if the check confirms the cause. Report what you changed on the machine.

## Permission prompts

### A command asks for approval in the full-access mode

- **Check:** read the `permissions.ask` list in each `settings.json` scope (user, project, and local). An `ask` rule
  asks in every mode, and it wins over an `allow` rule of another scope.
- **Cause:** the rule is in `ask`. More `allow` rules do not help.
- **Solution:** with the approval of the owner, first make sure that the guard covers each dangerous command of the
  list. Then remove the `ask` rules. Keep `deny`. A person without the guard then has only their permission mode, so
  say it in the PR.

### One worktree asks and another one does not

- **Check:** compare `.claude/settings.json` of the two worktrees. Each one uses the file of its own branch.
- **Solution:** merge the base branch into each active branch, at a point with no uncommitted work. If the prompts
  stay, start the session again.

### A dangerous command passes through the guard

- **Check:** pipe `{"tool_input":{"command":"<command>"},"cwd":"<folder>"}` into the hook command. No output means
  that the guard allows it. Do not run the command itself.
- **Cause:** the rules match text. Global options (`git -c`), PowerShell commands, and Windows paths need rules of
  their own. A script or a package script can hide any command.
- **Solution:** add a test that fails, then the rule, in the clone. Check that the hook of `settings.json` runs that
  file, and not a copy.

## SonarQube gate

### The kit is installed, but no agent runs the gate

- **Check:** look for `sonar-group` in the project `CLAUDE.md` and `openspec/config.yaml`.
- **Cause:** the install gives the tool. Only a project rule makes agents use it.
- **Solution:** add the section "SonarQube gate" of `project-template/CLAUDE.md` to the project, with its own project
  key. Active branches need a merge of the base branch.

### `SONAR_HUB is missing`

- **Cause:** the variable is not in the environment of the session. A desktop app does not always read the shell profile.
- **Solution:** set it in `env` of `~/.claude/settings.json` (make a backup first) to the `sonar/` folder of the clone.
  On Windows use a path with `/`. Start the session again.

### `spawnSync /usr/bin/git ENOENT` on Windows

- **Cause:** an old clone. Native Node.js on Windows cannot run a Git Bash path.
- **Solution:** update the clone. If `git.exe` is not found, add Git for Windows to `PATH`.

### The server is down after a restart of Docker

- **Check:** `docker ps -a` shows the container as `Exited`. Its volumes keep the data.
- **Solution:** run `sonar/up.sh`. To start it with Docker, run `docker update --restart unless-stopped <container>`.
  Never remove the container volumes.

### The scan takes many minutes or passes the command limit

- **Check:** the first scan downloads images and analyzers. On Windows, bind mounts are slow. Examine the memory that
  other containers use.
- **Solution:** run it in the background with a limit of 90 minutes. A second scan waits for the first one.

### `Another sonar-scanner container is running`

- **Cause:** a scan that `scan.sh` started directly still runs, or a killed scan left its container at work.
  `sonar-group` waits up to 45 minutes for its turn; then the gate did not run (exit 2), and this is not a pass.
- **Check:** `docker ps --filter label=harness.sonar-scanner` shows the container and its age.
- **Solution:** wait until it ends and run the gate again.

### The gate finds fewer issues than before

- **Check:** the output has a `NOTE` about a missing file. The scan reads a copy of the index, so files that git ignores
  are missing unless the config names them.
- **Solution:** add the generated types to `generated` in the project entry of `sonar/config.json`. Install the packages
  in the worktree: the scan mounts its `node_modules`.

### `gate=PASS` proves nothing

- **Check:** the staged diff has source files that the `sources` of the project include. A diff of only documents
  always passes.
- **Solution:** to prove a new install, stage a temporary source file with known defects. Expect `gate=FAIL` and exit
  1. Then remove the file.

## Windows

### The antivirus removes a tool binary, for example `tsc.exe`

- **Check, and do not run the binary:** read the exact path in the alert. Compare the SHA-512 of the registry package
  with the lockfile, the SHA-256 of the binary in that package with the local copies, and the signature of the vendor
  (`Get-AuthenticodeSignature`).
- **Limit:** equal copies point to a false positive, but they do not prove it for the quarantined file. Compare its
  SHA-256 if the antivirus shows it.
- **Solution:** the owner decides. Do not restore the file, reinstall it to avoid the antivirus, or add an exclusion.
  Until then, use CI for the check and say so.

### An extract with `tar` fails with `Cannot connect to C:`

- **Cause:** GNU tar reads `C:` as a remote host.
- **Solution:** go to the folder and use a relative path.

## GitHub

### `git fetch` or `git push` does not end, or `gh` cannot find the repository

- **Check:** `gh auth status`. The active account can be one without access, and git can wait for a credential.
- **Solution:** use the token of the correct account for one command (`GH_TOKEN="$(gh auth token --user <account>)"`),
  and a limit of time. Do not change the active account: other sessions can use it. Never print the token.

## Restart stopped threads

### `thread-watch` wakes nothing

- **Check:** run `thread-watch --dry-run`, and read `~/.config/thread-watch/watch.log`. The file
  `~/.config/thread-watch/off` stops the watch.
- **Cause:** the watch leaves a thread alone when the person interrupted, settled, or snoozed it, when it waits for an
  answer, when it is a subagent, or when it stopped before the first run of the watch. It also leaves a weekly limit,
  because that notice has a date.
- **Solution:** send the thread a message by hand.
