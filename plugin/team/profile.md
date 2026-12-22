# The project profile: `.aura/project.json`

A project tells the Aura team about itself in `.aura/project.json` at its repository root. The profile adds the
project's facts (paths, branches, commands), extends or replaces roles, and changes the steps of its outlines. The
plugin's defaults are `team/team.json`; `tools/aura_team.py` merges the two. This is the reference; for a walk-through
of building a project's team, see `team/building-a-team.md` (also the `building-a-team` guide in Aura).

```
python "${CLAUDE_PLUGIN_ROOT}/tools/aura_team.py" check   [--repo DIR]   # list every problem, exit 1 if any
python "${CLAUDE_PLUGIN_ROOT}/tools/aura_team.py" resolve [--repo DIR]   # the resolved team, as JSON
```

The orchestrator copies the resolved team onto its scope as the `profile` property when it claims the scope, and again
when the profile changes. Aura never reads project folders: it shows roles and steps from that copy, and
`get_context` lists the instruction files it names. **Instructions are never copied into Aura:** the copy holds file
paths and the commit they were read at.

## Where instructions come from

An agent's instructions are put together from five levels, broadest first. A later level adds to or overrides an
earlier one.

| # | Level | Where | Applies to |
|---|---|---|---|
| 1 | Method | the plugin: `team/roles/_agent.md`, then `team/roles/<role>.md` | the role, in every project |
| 2 | Project role | the profile's `process` and `instructions` (every role), then `roles.<role>.additions` or the project's own agent | the role, in this project |
| 3 | Step | `instructions` and `brief` on a step | one step of an outline |
| 4 | Context | `context` on the scope, epic or item in Aura | that work and everything under it, live |
| 5 | Role context | `contextFor.<role>` on the scope, epic or item | one role, for that work, live |

Levels 1 to 3 are files in git, versioned and reviewed: use them for how the project always works. Levels 4 and 5 are
set in Aura by the person or the orchestrator and can change in the middle of a run: use them to steer a piece of work.

## The format

All paths are relative to the repository root unless absolute.

```jsonc
{
  "name": "Alchemy",                        // required
  "person": "Chris",                        // who the agents escalate to (default "the person")
  "docs": "D:/Projects/Alchemy",            // design documents
  "process": ".aura/process.md",            // the project's process additions: read by every role and the orchestrator
  "instructions": [".aura/rules.md"],       // more files every role reads
  "reviews": {
    "dir": "D:/Projects/Alchemy/Reviews",   // review reports
    "shots": "D:/Projects/Alchemy/Reviews/shots",
    "brand": "ALCHEMY",                     // review report header
    "accent": "#c9a24a"                     // review report accent colour
  },
  "worktrees": "D:/dev/alchemy-wt",
  "branches": { "main": "main", "integration": "nightly", "feature": "feat/{feature}",
                "story": "story/{feature}/{story}", "request": "{queue}/{scope}/{date}" },
  "commands": { "t1": "...", "t2": "bash tools/check.sh", "t3": "..." },   // any names; the process uses t1-t3
  "locks": { "test": "D:/dev/alchemy-wt/.test-lock", "main": "D:/dev/alchemy-wt/.main-lock" },
  "limits": { "developers": 4 },

  "roles": {
    "designer":  { "agent": "alchemy-designer" },               // replaced: the project's own agent
    "developer": { "additions": ".aura/roles/developer.md" },   // extended: the plugin's agent, plus a file
    "reviewer":  { "model": "opus" },                           // a different model
    "art": { "agent": "art-agent", "model": "sonnet", "queue": "art",
             "description": "Works through the Pending art requests" }   // a role the plugin doesn't have
  },

  "steps": {                                                    // patches to a step, in every outline that has it
    "batch-gate": { "instructions": [".aura/steps/batch-gate.md"] }
  },
  "outlines": {
    "system-feature": {                                         // change a plugin outline
      "remove": ["feature-review"],
      "insert": [ { "after": "feature-gate",
                    "step": { "id": "ui-audit", "title": "UI audit", "role": "art", "type": "task",
                              "instructions": [".aura/steps/ui-audit.md"] } } ],
      "patch": { "feature-gate": { "brief": "Also run the screenshot harness." } }
    },
    "playtest": {                                               // a new kind of goal, based on another
      "title": "Play-test and fix", "base": "content-feature",
      "insert": [ { "before": "stories", "step": { "id": "playthrough", "title": "Playthrough",
                                                   "gate": "person", "type": "task" } } ]
    }
  }
}
```

### Roles
- A role the plugin defines can be **extended** (`additions`: a file or a list of files, read after the method),
  **replaced** (`agent`: the project's own agent in `.claude/agents/`, or a user agent in `~/.claude/agents/`), or
  given a different `model` or `description`.
- A replaced role still reads the plugin's method, so the project's agent only needs what differs (pillars, documents,
  tools). Set `"method": false` to drop it, or a path to use the project's own method file.
- A project agent should be thin, like the plugin's: call `get_context(<item>, role=<role>)` and read what it lists.
  Put the project's knowledge in the agent or its additions file, and the method in the method file.
- A role with a `queue` works through the Pending nodes of that type under the scope (process section 7).

### Steps
A step has `id` (required), `title`, `role` (who works it; none means the orchestrator), `model` (overrides the
role's for this step), `gate` (`person` or `tests`), `type` (the node type, default `task`), `container` (true for a
step whose children are the real work, like Stories), `after` (step ids it waits for; default the step before),
`instructions` (files) and `brief` (text added to the brief of whoever works it).

A patch changes the fields it names. Its `instructions` and `brief` are added to the step's own; with
`"replaceInstructions": true` they replace them.

### Outlines
- A plugin outline (`design-goal`, `system-feature`, `content-feature`) can be changed with `remove` (step ids),
  `insert` (`after` or `before` a step id) and `patch` (step id to patch), applied in that order.
- A new outline gives either its own `steps`, or a `base` outline to change.
- The top-level `steps` patches apply after the outline's own changes, in every outline that has the step.

## Checks

`aura_team.py check` fails on: an unknown setting; a role whose agent isn't found; a missing instruction file; a step
that names an unknown role or gate kind; a patch, `remove` or `insert` naming a step the outline doesn't have; an
`after` naming an unknown step; repeated step ids; an outline whose `base` doesn't exist or goes round in a circle.
Run it after changing the profile, and before the orchestrator copies it onto a scope.
