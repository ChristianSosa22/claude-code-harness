# Claude Code harness

This repository holds a harness for Claude Code: the global rules, the agents, the skills, the guard
hook, the output style, and the template that each new project gets. Clone it to any folder. Claude
Code reads it through symlinks in `~/.claude`, so an edit here takes effect in the next session of
every project.

## System design

```mermaid
%%{init: {"theme": "base", "themeVariables": {"primaryColor": "#F0EEE6", "primaryBorderColor": "#D97757", "primaryTextColor": "#141413", "lineColor": "#B1ADA1", "clusterBkg": "#FAF9F5", "clusterBorder": "#D97757", "titleColor": "#141413", "edgeLabelBackground": "#F0EEE6"}}}%%
flowchart LR
  subgraph repo["Harness repository"]
    user["user/<br/>rules, agents, skills, guard hook, output style"]
    tools["tools/<br/>sonar-group, merge-ready, thread-watch"]
    tpl["project-template/<br/>CLAUDE.md, OpenSpec config, metrics"]
  end

  subgraph machine["Your machine"]
    home["~/.claude"]
    bin["~/.local/bin"]
    proj["Project repository"]
  end

  subgraph session["Claude Code session"]
    main["Main session<br/>/opsx:apply"]
    reviewer["reviewer agent"]
    wiseman["wiseman agent"]
    guard["guard_bash.py<br/>PreToolUse hook"]
  end

  hub["sonar/ kit<br/>local SonarQube (optional)"]

  user -- "install.sh links" --> home
  tools -- "install.sh links" --> bin
  tpl -- "new-project.sh copies" --> proj
  home --> main
  proj --> main
  main -- "each Bash command" --> guard
  main -- "each finished PR" --> reviewer
  main -- "high-complexity task" --> wiseman
  bin -- "sonar-group" --> hub

  classDef run fill:#D97757,stroke:#C15F3C,color:#141413
  classDef ext fill:#FFFFFF,stroke:#B1ADA1,stroke-dasharray:4 3,color:#141413
  class main,reviewer,wiseman,guard run
  class hub ext
```

Each new session reads the harness through the links in `~/.claude`, so an edit in this repository
reaches every project. The main session sends each command to the guard, each group of `tasks.md` to
the reviewer, and a task where a mistake is expensive to the wiseman. The `sonar/` kit runs a local SonarQube
server for the optional gate.

## Contents

| Path | What it is | Where Claude Code reads it |
|---|---|---|
| `user/CLAUDE.md` | Global rules: comments, two stops per change, second opinion, how much to check, work while a check runs, findings of other agents, updates, explainer, session links. Each rule says when it applies and why | `~/.claude/CLAUDE.md` |
| `user/rules/lessons.md` | Lessons that apply to every project | `~/.claude/rules/` (Claude Code loads this folder by itself) |
| `user/agents/wiseman.md` | Independent second opinion when a mistake is expensive or confidence is low | `~/.claude/agents/` |
| `user/agents/reviewer.md` | Reviewer of each finished PR against the spec | `~/.claude/agents/` |
| `user/skills/ux-decisions/` | Makes the UX and UI decisions of a change during the plan: hierarchy, primary action, states, color, responsive, motion. Also audits and redesigns an existing UI and its design system | `~/.claude/skills/` |
| `user/skills/explain-change/` | Explains finished work: a private interactive page with a short narrated video, the tradeoffs, what was left out, and the open decisions | `~/.claude/skills/` |
| `user/hooks/guard_bash.py` | `PreToolUse` guard: denies irreversible commands, asks on rare ones | `~/.claude/hooks/` |
| `user/hooks/test_guard_bash.py` | Tests of the guard | none |
| `user/output-styles/asd-ste100.md` | Simplified Technical English output style | `~/.claude/output-styles/` |
| `tools/sonar-group.mjs` | Optional SonarQube gate of a `tasks.md` group: blocks only the issues on the lines that the staged diff adds | `~/.local/bin/sonar-group` |
| `tools/merge-ready.mjs` | Merges a PR when every condition of the repository holds, and refuses otherwise | `~/.local/bin/merge-ready` |
| `tools/thread-watch.mjs` | Restarts T3 Code threads that stopped by themselves (usage limit, dead job, error) | `~/.local/bin/thread-watch` |
| `sonar/` | Optional local SonarQube kit: the server, the scan script that `sonar-group` calls, and an example config | `SONAR_HUB` |
| `project-template/` | `CLAUDE.md`, `openspec/config.yaml`, and the harness metrics for a new repository | copied by `new-project.sh` |
| `docs/scenarios.md` | Known problems of an install, with the check and the solution of each one | none |
| `experiments/harness-v2.md` | One session per `tasks.md` group. Under test, not in the template. | none |
| `experiments/harness-v3.md` | Harness v3: fewer fixed rules and one review per finished PR, with the baseline metrics from before | none |
| `experiments/two-stops.md` | Two stops per change, automatic restarts, and checks in the background, with the baseline times | none |

All files are in English. The harness metrics also read the Spanish words of an earlier version of
the template, so the history of projects that started with it still counts.

The hook registration stays in `~/.claude/settings.json`, because that file also holds settings of
other tools:

```json
{ "matcher": "Bash", "hooks": [{ "type": "command", "command": "/usr/bin/python3 -I \"$HOME/.claude/hooks/guard_bash.py\"" }] }
```

The guard writes its log to `~/.claude/hooks/guard-bash.log.jsonl`, outside this repository.

## Settings per model

The rules, the agents, and the template are the same for every model. What fits only one model goes to
`modelSettings` in `~/.claude/settings.json`. Claude Code applies the entry of the model that runs, so a change
of model needs no change in the harness:

```json
"modelSettings": {
  "claude-opus-5-6": { "effortLevel": "medium" }
}
```

A model without an entry uses the general `effortLevel`. Effort levels do not mean the same in two models, so start
a new model at `medium` and compare the metrics before you raise it. The `reviewer` and `wiseman` agents set their
own `effort` in their frontmatter. `install.sh` does not edit `settings.json`, so add the entry by hand.

## Requirements

- Claude Code.
- Linux, macOS, or Windows with Git Bash (see "Install on Windows").
- `python3` for the guard hook.
- Node.js 22 or later for `sonar-group` and the harness metrics.
- Docker, `jq`, and `curl` for the `sonar/` kit.
- [OpenSpec](https://github.com/Fission-AI/OpenSpec) for the project template.
- For the video of the `explain-change` skill: Python 3 with `venv`, and about 400 MB in `~/.cache/explain-change`
  (`EXPLAIN_CHANGE_CACHE` changes it) for the encoder and the offline voice. The first use downloads them.

## Install on a machine

1. Clone the repository to a folder of your choice.
2. Run the install script from the clone. It links each file of `user/` into `~/.claude` at the same
   relative path. It moves each file that it replaces to `~/.claude/backups/harness-<time>/`. It
   also links each executable file of `tools/` into `~/.local/bin` (`HARNESS_BIN_DIR` changes it).

   ```bash
   ./install.sh
   ```

3. If `settings.json` has no `PreToolUse` entry for the guard, add the entry above.
4. Run the guard tests:

   ```bash
   python3 -m unittest user/hooks/test_guard_bash.py
   ```

**CAUTION:** The guard and the rules are opinions, not a security boundary. Read `guard_bash.py` and
the rules before you install them, and change them to fit your projects.

## Install on Windows

The harness runs on Windows 10 and 11 through **Git Bash** (from Git for Windows) and **Docker Desktop**. Run every
command of this README in Git Bash, not in PowerShell or `cmd`.

1. Install Git for Windows, Python 3, Node.js 22 or later, and Docker Desktop. For the `sonar/` kit, put `jq` on
   `PATH`: download `jq-windows-amd64.exe` from the jq releases, check its SHA-256 against `sha256sum.txt`, and save
   it as `~/.local/bin/jq.exe`.
2. Run `./install.sh`. It detects Windows by itself (`HARNESS_PLATFORM`, below, overrides the detection).
   - With the right to make symbolic links (Developer Mode on, or an admin shell), it links the files as on Linux.
   - Without that right, it **copies** the files and says so. Run `./install.sh` again after each edit of the clone.
     It never makes the junctions that Git Bash makes by default: Claude Code, Node.js, and Python cannot read them.
   - For each tool, it writes a small bash wrapper in `~/.local/bin` that runs the clone's file with `node`, because
     Windows Node.js does not read a shebang.
3. Register the guard in `~/.claude/settings.json` with the Windows path of Python and the path of the clone's file,
   for both shells that Claude Code has on Windows:

   ```json
   { "matcher": "Bash|PowerShell", "hooks": [{ "type": "command", "command": "\"C:/Python312/python.exe\" -I \"C:/Users/<you>/claude-code-harness/user/hooks/guard_bash.py\"", "timeout": 10 }] }
   ```

   Point it at the clone, not at `~/.claude/hooks`: a link that Git Bash made is not always readable by Windows
   Python, and a hook that cannot start blocks every command.
4. Run the guard tests with `python -m unittest user/hooks/test_guard_bash.py`.

| Variable | Default | Values |
|---|---|---|
| `HARNESS_PLATFORM` | `auto` | `auto` (from `uname`), `unix`, or `windows`: how `install.sh` places the files |
| `SONAR_PLATFORM` | `auto` | `auto` (from `uname`, or from Node.js in `sonar-group`), `linux`, `macos`, or `windows`: how the `sonar/` kit and `sonar-group` reach Docker and run `scan.sh` |

Set a value only when the detection is wrong, for example a bash that reports another kernel name.

## Set up with an agent

When a person asks Claude Code (or another agent) to set up this harness on their machine, the agent follows these
steps in order. It reads every script before it runs it, and it stops to ask before it changes a file that it cannot
back up.

1. Find the platform: `uname -s` in the shell that will run the scripts. `Darwin` is macOS, `MINGW*`, `MSYS*`, or
   `CYGWIN*` is Windows (Git Bash), anything else is Linux. On Windows, use Git Bash for every step and follow
   "Install on Windows" above.
2. Check the requirements. Report each missing one; install only what the person agrees to, and check the checksum of
   every binary that it downloads.
3. Clone the repository to a durable folder outside every project and every temporary folder.
4. Run `./install.sh` and read its output. A `NOTE` about copies means: run it again after each edit of the clone.
   Then check that a native program can read the installed files, for example
   `node -e "require('fs').readFileSync(require('os').homedir() + '/.claude/CLAUDE.md')"`.
5. Back up `~/.claude/settings.json`, then add the guard entry: the entry in "Contents" on Linux and macOS, the
   entry in "Install on Windows" on Windows. Test it with one denied and one allowed command, for example by piping
   `{"tool_input":{"command":"git push origin main"}}` into the hook command: it must print a `deny` decision.
6. Run the guard tests and `node --test tools/*.test.mjs user/skills/explain-change/scripts/*.test.mjs`.
7. For the SonarQube gate, follow `sonar/README.md` ("First time"). Never print a token or a password. Write each one
   to its file under `~/.config/sonar-group/` with mode `600`, and tell the person the file paths.
8. If a step fails, look for the symptom in `docs/scenarios.md` before you try a solution of your own.
9. Tell the person what changed on the machine: the files that the install placed (links or copies), the edit of
   `settings.json` and its backup, the containers and volumes, and the token files.

## SonarQube gate (optional)

`sonar-group` runs the scan of a local SonarQube server on the current worktree, then reads the issues
of the staged files. An issue is `new` when one of its locations touches a line that the staged diff
adds; a new file counts in full. The scan reads a frozen copy of the index in a temporary worktree, so the session can
edit the files as soon as the tool prints `Frozen copy ready`. A second scan waits up to 45 minutes for its turn. Only `new` issues block (`gate=FAIL`, exit 1). The issues that were
already there are `previous` and do not block. The scan and the read run in one command, so the
analysis of another worktree cannot get between them. On macOS, `sonar-group` runs `caffeinate` until
it ends: on battery the Mac sleeps after one idle minute, and a sleep stops the scan.

```bash
git add -A
sonar-group <project-key> --version <change>-g<N>
sonar-group <project-key> --version <change>-g<N> --base <commit>   # also gates the commits after <commit>
```

The `sonar/` folder is a ready hub: set `SONAR_HUB` to it and follow `sonar/README.md` to start the
server and make the tokens. You can also supply your own hub folder. It must have an executable `scan.sh` with this
contract:

- Arguments: `scan.sh <project-key> <repository-root> <version>`.
- It analyzes the repository with `sonar-scanner` and sends the analysis to the server.
- It waits until the server has processed the analysis, then exits 0. On an error, it exits with a
  value that is not 0.
- It refuses to start when another scan runs, so two worktrees cannot mix their analyses.
- `SONAR_NODE_MODULES_FROM` names the worktree that has the `node_modules`; the copy that it scans has none.

The project key must exist on the server, with the quality profile and the exceptions of that project.

| Variable | Required | Default |
|---|---|---|
| `SONAR_HUB` | yes | none: the hub folder, the one that has `scan.sh`, for example `<clone>/sonar` |
| `SONAR_TOKEN_FILE` | no | `~/.config/sonar-group/token`: a file with a SonarQube analysis token |
| `SONAR_HOST_URL` | no | `http://127.0.0.1:9000` |
| `SONAR_PLATFORM` | no | `auto`: `linux`, `macos`, or `windows` override the detection (see "Install on Windows") |

Set them in the shell profile, or in `.env.local` at the root of the repository. A value from the
environment wins over `.env.local`.

**WARNING:** Keep the token in a file outside every repository, with mode `600`. Do not put the token
in `.env.local`.

Run the tests with `node --test tools/*.test.mjs`.

## Merge without the owner (optional)

`merge-ready <pr>` merges a pull request only when all of this is true:

- It is open, not a draft, not from a fork, and its base is the default branch. A stacked PR waits for the one below it.
- GitHub can merge it, no person requested changes, each required check passed, and no other check failed or still runs.
- Its body has each evidence line of the config.
- It touches no path that belongs to the owner. `.claude/`, `.github/`, and the root `CLAUDE.md` always do.

It merges the exact commit that it checked. A repository opts in with `.claude/agent-merge.json`, and the tool reads that
file from the default branch, so a branch cannot opt itself in:

```json
{
  "requiredChecks": ["check"],
  "evidence": [["gate=PASS", "gate=not needed"], "review=PASS"],
  "ownerPaths": ["infra/"],
  "waitFor": ["CI", "Deploy staging"],
  "method": "merge"
}
```

`waitFor` is optional. It names the workflows of the default branch that a merge must not interrupt, because two quick
merges can cancel the CI and the deploy of the first one. The tool waits up to 30 minutes for them, then refuses. It
ignores a run that is older than 2 hours, because GitHub can leave a run in the queue for ever. Do not name a workflow
that waits for an approval. Two agents that check in the same few seconds can still merge together.

GitHub computes again if a PR can merge each time the default branch changes. The tool waits up to 2 minutes for that
answer. Every other condition that fails refuses at once.

An evidence entry that is a list accepts any of its texts. A path that ends in `/` is a folder. `--dry-run` shows the
result, never waits, and merges nothing.

**CAUTION:** The guard still asks before a raw `gh pr merge`; `merge-ready` is the path that the owner opens with the
config file. The evidence lines are what the agent writes, so they show that a step was recorded, not that it is true.
The required checks come from GitHub. A person who has merge rights through `gh` gives them to the agent here.

## Restart stopped threads (optional)

`thread-watch` does one pass over the [T3 Code](https://t3.chat) threads of the projects in its config, through the `t3`
command. It sends a fixed message to a thread that stopped by itself:

| The thread | It wakes |
|---|---|
| hit the 5-hour usage limit | 2 minutes after the reset, once per stop |
| ended its turn on a background job, and is silent for 45 minutes | with a request to check the job, at most 2 times a day |
| ended with an error | at the next pass, at most 2 times a day (shared with the row above) |

It never wakes a thread that a person interrupted, settled, or snoozed, one that waits for an answer, or a subagent. It
also ignores each thread that stopped before its first run. It starts no more threads than `maxRunning` allows.

1. Write `~/.config/thread-watch/config.json`: `{ "projects": ["<path-of-the-project>"], "maxRunning": 3 }`.
2. Run `thread-watch --dry-run`.
3. Run `thread-watch` every 5 minutes: with `cron` or `launchd`, or with the Task Scheduler on Windows (PowerShell):

   ```powershell
   $tool = "$HOME\claude-code-harness\tools\thread-watch.mjs"
   $action = New-ScheduledTaskAction -Execute conhost.exe -Argument "--headless node.exe `"$tool`""
   $trigger = New-ScheduledTaskTrigger -Once -At (Get-Date) -RepetitionInterval (New-TimeSpan -Minutes 5)
   $limits = New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries `
     -MultipleInstances IgnoreNew -ExecutionTimeLimit (New-TimeSpan -Minutes 4)
   Register-ScheduledTask -TaskName "Thread watch" -Action $action -Trigger $trigger -Settings $limits
   ```

An empty file `~/.config/thread-watch/off` stops it. `~/.config/thread-watch/watch.log` lists each wake.

## Start a new project

1. Copy the template. The script never overwrites a file.

   ```bash
   ./new-project.sh <path-to-repository>
   ```

2. In the new repository, run `openspec init`. It makes the `/opsx:*` commands and skills.
3. Fill the `<...>` placeholders in `CLAUDE.md` (with the section "Rules for the reviewer") and in
   `openspec/config.yaml`.
4. Add `"harness:metrics": "npx tsx scripts/harness-metrics.ts"` to `package.json`.

## Change the harness

- Edit the file here, commit, and push. A new session reads the change.
- A lesson that applies to every project goes to `user/rules/lessons.md`. A fact about one project
  stays in that project's memory or `CLAUDE.md`.
- A change to the guard gets a case in `test_guard_bash.py`.
- Give the goal, the reason, and the finish line rather than the steps. A rule that you keep says
  when it applies and why. Avoid emphasis words such as IMPORTANT or MUST: to make Claude work
  harder, set `effort` instead. Before and after a change to the rules, run `npm run harness:metrics`
  in a project and compare quality and tokens. `experiments/harness-v3.md` has the background.

**CAUTION:** Do not commit customer data, real ids, tokens, local paths, or facts that belong to one
employer's project. Keep those in the project repository.
