# Building an agent team for a project

How to give a project its own Aura team: what to customise, where each piece of knowledge goes, and how to check the
result before an orchestrator runs on it. The format itself is in the profile reference (`team/profile.md`); the
process the team follows is in `team/process.md`.

## 1. Start from the generic team

The Aura plugin already has a complete team. Each role has an agent and a method:

| Role | Model | Does |
|---|---|---|
| designer | opus | Turns a broad goal into two or three costed options for the person; writes the chosen one into the design documents |
| architect | opus | Writes the design note; breaks a feature into stories with acceptance behaviours and file ownership |
| developer | sonnet | Builds one story in its own worktree, with a test for every behaviour |
| reviewer | sonnet (opus for feature reviews) | Reviews a story or a whole feature against its design |
| integrator | sonnet | Runs the feature and batch gates: merges, derived values, the expensive test suites |

The plugin also has three outlines. An outline is the steps a goal goes through:

- **design-goal:** design, architecture, stories, gates.
- **system-feature:** from architecture onwards.
- **content-feature:** stories and gates only.

A project with no profile can't run the team: the agents need to know where its documents are, how to build it and
how to test it. The smallest team is a profile with those facts and nothing else. Add more only where the generic
team gets the project wrong.

**Rule of thumb:** methods are generic, knowledge is per project. If you find yourself rewriting *how* a role works,
you probably want to tell it *what is true here* instead.

## 2. Where each kind of knowledge goes

| You want to tell the team... | Put it in | Example |
|---|---|---|
| A fact the tooling uses (a path, branch, command, lock, limit) | `.aura/project.json` | `"t2": "bash tools/check.sh"` |
| How this project works, for every role | `.aura/process.md` (the profile's `process`) | merge traps, test tiers, where design notes go |
| Something only one role needs | `.aura/roles/<role>.md` (that role's `additions`) | what a reviewer must check here |
| A role that needs the project's own identity | an agent in `.claude/agents/` (that role's `agent`) | a designer that carries the game's pillars |
| A kind of work the plugin has no role for | a new role, usually with a `queue` | an art worker for `art` requests |
| How one step is done | the step's `instructions` or `brief` | what the UI audit step looks for |
| A different sequence of steps | `outlines` (patch, insert, remove, or a new outline) | a play-test outline |
| Steering one piece of work, right now | `context` / `contextFor.<role>` on the node in Aura | "keep the stories small" |

Everything above the last row is a file in git, so it is versioned and reviewed. The last row lives in Aura, where the
person or the orchestrator can change it in the middle of a run.

## 3. Write the profile

Create `.aura/project.json` at the repository root. Start small:

```json
{
  "$comment": "Responsibility: this project's Aura team profile. Format: the Aura plugin's team/profile.md.",
  "name": "MyGame",
  "person": "Sam",
  "docs": "D:/Projects/MyGame/Design",
  "process": ".aura/process.md",
  "reviews": { "dir": "D:/Projects/MyGame/Reviews", "shots": "D:/Projects/MyGame/Reviews/shots",
               "brand": "MyGame", "accent": "#4a90c9" },
  "worktrees": "D:/dev/mygame-wt",
  "branches": { "main": "main", "integration": "nightly", "feature": "feat/{feature}",
                "story": "story/{feature}/{story}", "request": "{queue}/{scope}/{date}" },
  "commands": {
    "t1": "dotnet test Tests --filter \"<testFilter>\"",
    "t2": "bash tools/check.sh",
    "t3": "bash tools/check.sh && dotnet test Tests --filter Category=Slow"
  },
  "locks": { "test": "D:/dev/mygame-wt/.test-lock", "main": "D:/dev/mygame-wt/.main-lock" },
  "limits": { "developers": 4 }
}
```

- **The test tiers carry the process.** Tier 1 is what a developer runs for one story (keep it fast, filtered by the
  story's `testFilter`). Tier 2 runs at the feature gate. Tier 3 runs at the batch gate and includes the slow suites.
  If the project has no slow suite, t2 and t3 can be the same command.
- **Paths:** use absolute paths for anything outside the repository (documents, reviews, worktrees). Use repo-relative
  paths for files inside it.
- **The main branch:** make `branches.main` whatever the team should merge into. While a long-lived branch is still
  the real main line, point it there, and say so in the process file.

Run `python <plugin>/tools/aura_team.py check --repo .` now, and again after every change.

## 4. Write the process additions

`.aura/process.md` is read by every role and by the orchestrator, after the plugin's process. It holds what an
experienced developer on the project would tell a newcomer on their first day. Only what is true *here*:

- **The project.** What it is, who the person is, and where the code rules are (`CLAUDE.md`, an architecture guide).
  Where the design documents are, which one is the source of truth, and where design notes for an architecture pass
  go.
- **Branches and worktrees.** Anything unusual: a branch that stands in for main, worktrees that must be made by hand,
  a one-off setup step a fresh worktree needs (an asset import, a code generator).
- **Tests.** What each tier runs and how long it takes. Known flaky tests. Snapshot or golden files, and how to
  regenerate them. Anything that looks like a pass but isn't.
- **Derived values.** Files that must be regenerated, never hand-merged, and who regenerates them when. Use a table
  with the file, who, and when.
- **Merge traps.** Conflicts that merge silently and break things, and the check that catches them.
- **Content and text.** Where data lives, validation rules, localisation steps.
- **Requests** (art, sound, data) and the properties a request node carries.
- **Screenshots.** How to see a change, and where shots go.
- **Commits.** Anything about committing and merging (for example, "never merge into main without the person's
  confirmation").

Keep it to facts and rules, not method. "A new script needs its `.uid` committed" belongs here. "Write a test for
every behaviour" doesn't: the developer method already says it.

Start the file with a `Responsibility:` line. Say that where it disagrees with the generic process, it wins.

## 5. Extend or replace roles

**Extend** a role when the generic method is right but the project has extra rules for it:

```json
"roles": { "reviewer": { "additions": ".aura/roles/reviewer.md" } }
```

An additions file is short: the project's checklist for that role, as bullets. It is read after the method, so it can
also override a line of it ("there is no slow suite: tier 3 is check.sh").

**Replace** a role's agent when the role needs the project's identity, typically the designer:

```json
"roles": { "designer": { "agent": "mygame-designer" } }
```

The replacement still reads the plugin's method, so the agent only carries what differs. Write it thin, like the
plugin's own agents:

```markdown
---
name: mygame-designer
description: MyGame game designer. Spawn for a broad goal about what the game should be. Returns two or three costed options scored against MyGame's pillars on a review page.
model: opus
---

You are the **designer** of MyGame, <one line on what the game is>.

1. Find the lines `Aura work item:` and `Aura agent node:` in your brief.
2. Call `get_context(<work item>, role="designer")` and read every file under **Instructions**, in order. Follow its
   Context and read its Inputs. Call it again at each milestone.
3. Work as the method says, with MyGame's pillars below as your hard limits.

## MyGame's pillars
1. **<Pillar>.** <What it means, and what it rules out.>
...

## MyGame's documents
<Which document to start from, which ones to read for an area, how the game as built is measured, and where a
decision is written down once the person chooses.>
```

- Put the project's **identity** in the agent: pillars, tests that every design must pass, the documents and how they
  are marked up.
- Put **procedure** in the method or the additions.
- Set `"method": false` only if the project's agent really does work differently, or give a path to use the project's
  own method file.
- The agent's `name` must match the profile's `agent`. Look it up with `check`.
- Give pillars as numbered rules with what each one rules out. The designer scores options against them, so a pillar
  that rules nothing out can't be scored.

**Change only the model** with `"reviewer": { "model": "opus" }`.

## 6. Add a role, or a request queue

A role the plugin doesn't have needs an `agent`, a `model` and a `description`:

```json
"art": { "agent": "mygame-art-agent", "model": "sonnet", "queue": "art",
         "description": "Works through the Pending art requests under the scope with the image-gen skill." }
```

With a `queue`, the role is a **request worker**:

1. Any agent that needs the work files a Pending node of that type under its own item.
2. The orchestrator starts one worker per scope, on its own branch (`branches.request`).
3. The worker works through the queue, highest priority first.

The worker's agent file says how to do one request, how to check it, and what to report. The process file says what
properties a request carries. A request filed during a design pass stays Parked until the design gate passes.

## 7. Change the steps

**Give a step more instructions** in every outline that has it:

```json
"steps": { "batch-gate": { "instructions": [".aura/steps/batch-gate.md"], "brief": "Quick suite only on Fridays." } }
```

**Change one outline** with `remove`, `insert` (`after` or `before` a step) and `patch`:

```json
"outlines": {
  "system-feature": {
    "insert": [ { "after": "feature-gate", "step": { "id": "ui-audit", "title": "UI audit", "role": "reviewer",
                  "type": "task", "instructions": [".aura/steps/ui-audit.md"] } } ]
  }
}
```

**Add a kind of goal** by basing a new outline on an existing one:

```json
"playtest": { "title": "Play-test and fix", "base": "content-feature",
              "insert": [ { "before": "stories", "step": { "id": "playthrough", "title": "Playthrough",
                                                           "gate": "person", "type": "task" } } ] }
```

- A step with no `role` is the orchestrator's.
- `gate: "person"` makes it the person's decision: it shows on their attention list, and the agent before it stops.
- `gate: "tests"` is closed by the orchestrator when its tests pass.
- Steps run in order unless `after` says otherwise.
- A step's instructions file (`.aura/steps/<id>.md`) is the procedure for that one step. Write it as numbered steps,
  ending with what the step hands over: a report, findings, a node.

## 8. Check it before anyone runs it

1. `python <plugin>/tools/aura_team.py check --repo .`: every agent found, every file present, every step reference
   valid.
2. `python <plugin>/tools/aura_team.py resolve --repo .`: read the resolved team. Each role's `instructions` list is
   exactly what an agent in that role will read, in order.
3. `python <plugin>/tools/aura_team.py outline --repo . --scope <scope> --kind <outline> --prefix <prefix> --title "..."
   --dry-run`: the nodes a goal would get.
4. On a test scope, let the orchestrator load the team (or copy `resolve`'s output onto the scope's `profile`
   property). Then:
   - Call `get_context(<an item>, role=<role>)` for each role and read what it hands over.
   - Open the run page: the Team card shows every role, where its instructions come from, and each outline's steps.
5. Delete the test scope.

## 9. Roll it out

- Commit the profile, the process file, the additions and the agents together, on the branch the team will merge
  into.
- The orchestrator copies the resolved team onto its scope when it claims the scope. It copies it again when the
  profile's fingerprint (`aura_team.py hash`) changes. A running scope picks up a change at its next pass; agents
  already running keep the instructions they started with.
- Don't swap a project's agents in the middle of a run that still depends on the old ones. Land the new team on a
  branch, and merge it when the running scopes are at a gate.
- If the project had its own copies of the generic agents, delete them once the profile covers what they said. Two
  copies of a method drift apart.

## 10. Checklist and common mistakes

- [ ] `check` passes, and `resolve` lists the instruction files you expect for every role.
- [ ] t1, t2 and t3 are real commands that pass on main today. Any failures already on main go on the scope's
      baseline-failures list.
- [ ] The process file has facts and rules, not method. Each additions file is short.
- [ ] A replaced role's agent is thin, and calls `get_context` with its role.
- [ ] Every request queue has a role with a `queue` and an agent, and the process file says what a request carries.
- [ ] Person gates are where the person really wants to decide, and nowhere else.

Common mistakes:

- **Copying the method into the project.** It drifts from the plugin. Write only what differs.
- **Prose where a fact belongs.** A command in the process file can't be found by the tooling. Put it in `commands`
  and refer to it.
- **One huge additions file for every role.** Every role reads it, and most of it is noise. Split it by role.
- **Steering in git.** "Keep this feature small" is `context` on the feature's node, not a change to the process file.
- **Steps nobody does.** A step with no `role` is the orchestrator's. Make sure that's what you meant.
