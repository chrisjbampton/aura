---
name: agentic
description: Start a work item as agentic work, run by the Aura team. Like /aura:workitem for new work (Aura node, docs folder and overview from the Jira ticket), but the node is an agentic workstream, the ticket's open child issues come in as proposals for the orchestrator to place, and it carries straight on as orchestrator (/aura:orchestrate). On an existing agentic workstream it resumes it. Usage: /aura:agentic PLAT-250 [goal]
---

# Agentic: start a work item with the Aura team

`/aura:workitem` is for work a person picks up themselves; this skill is for work the Aura team runs. The set-up is
the same as `/aura:workitem`'s **New work**, followed by reference so the two can't drift apart, with three
differences:

- the node is an `agentic-workstream`, so it is the run's scope;
- the ticket's open child issues come in as `Proposed` nodes for the orchestrator to place;
- once set up, it goes straight on as orchestrator.

Running `/aura:workitem` on the key later lands in the same place: that skill already reports an agentic workstream
and takes it over if its orchestrator has stopped.

Read first:
- `${CLAUDE_PLUGIN_ROOT}/skills/workitem/SKILL.md`: the set-up steps followed below (its *Instructions* and *New work*
  sections, and its *Rules*).
- `${CLAUDE_PLUGIN_ROOT}/skills/orchestrate/SKILL.md`: what happens once the scope exists.
- `${CLAUDE_PLUGIN_ROOT}/reference/conventions.md`: Aura conventions.

## Instructions

Takes a work item key (a Jira key such as `PLAT-250`, or a `HUB-<slug>`), and optionally the goal to plan. If no key
is given, ask for it; don't guess.

### 1. Look up Aura
Call `get_node` with the key.
- **Not found:** new work. Continue with step 2.
- **An `agentic-workstream`, or under one:** it is already agentic. Say so, and follow
  `${CLAUDE_PLUGIN_ROOT}/skills/orchestrate/SKILL.md` on that scope (it resumes it, or stops if another session holds
  it).
- **Any other node** (for example a `workstream` someone started with `/aura:workitem`): don't change it unasked. Show
  what it is (type, status, what is under it), then ask the person to choose:
  1. **Make it agentic:** `update_node(<key>, type="agentic-workstream")`. It keeps its history, links and children.
  2. **Add a scope under it:** create an `agentic-workstream` with key `<key>-agentic`, the ticket's title, status
     `Active` and `parentKey=<key>`. Use this when the person keeps working the ticket themselves alongside the agents.

  Then continue at step 4 (child issues) with that scope. Skip steps 2 and 3: the node, folder and overview already
  exist. Create an overview only if there is none, as in step 3.
- **Aura tools unavailable:** say so and stop. This skill only works through Aura.

### 2. Get the ticket and create the scope
Follow `/aura:workitem`'s *Instructions* step 2 (the docs folder root) and *New work* steps 3 and 4, with one change:
create the node with **`type="agentic-workstream"`** instead of `workstream`. Everything else is the same: the key,
the title, `status="Active"`, `sourceType="jira"` and `sourceId`, the synced Jira properties, and no link node for the
ticket itself. A `HUB-<slug>` key with no ticket needs a title and a line of context from the person, as there.

Give it a `parentKey` (every node has a parent): the project's node if you can tell which project it belongs to (for
example from the repository's `.aura/project.json` name, or the `HUB-<project>` node the person names). Otherwise ask.

### 3. Docs folder and overview
Follow `/aura:workitem`'s *New work* steps 5 and 6: the folder, `properties.docsFolder`, and `overview.md`, only if
it doesn't exist yet. Add to the overview:
- **Breakdown:** the child issues brought in by step 4 (key, type, title, status), and the ones already done as work
  that has been finished.

Then hand the overview to the team. Register it with
`add_link(<scope>, type="doc", title="Overview", url=<full path of overview.md>, kind="overview")`, and link it as an
input with `link_nodes(<scope>, "context-input", <doc node>)`. `get_context` then lists it for every agent under the
scope.

### 4. Bring in the child issues
Only with a Jira tool and a Jira key. Otherwise skip this step and say so.

1. **Find them:** search for `parent = <KEY>`. That finds a ticket's subtasks and an epic's child issues. For each
   child that is itself a story or task with subtasks, search one more level, and stop there: two levels at most.
2. **Count first:** if there are more than about 20 open children, tell the person how many and ask whether to bring
   them all in, only the first level, or none.
3. **Open children** (not Done or closed in Jira) become nodes under the scope's Proposals node: `create_node` it first
   with `key="<KEY>-proposals"`, `type="epic"`, `title="Proposals"`, `status="Active"`, `parentKey` = the scope. A second
   level goes under its parent's node.
   - `create_node` with `key` = the child's Jira key, `type` from the issue type (story, task, defect for a bug,
     subtask), `title` = its summary, `status="Proposed"`, `parentKey` = `<KEY>-proposals` (or the parent child's node),
     `sourceType="jira"` and `sourceId` = its key.
   - Then `update_node` with `markSynced=true` and `properties`:
     - `imported: "jira"`, and `proposedBy` = the scope's key;
     - `jira`: `{status, issueType, assignee, updatedAt}`;
     - `acceptance`: the child's acceptance criteria or description, short.
   - A key that is already a node is left alone, so running the skill again adds only what is new. Report it.
4. **Done children** are not created. They are listed in the overview's *Breakdown* as finished work.

They are `Proposed`, not `Pending`, so no agent starts on them before the orchestrator has placed them in the plan
(see the orchestrator playbook, *Proposed* items and section 4).

### 5. Report, then orchestrate
Reply in a few lines:
- what was created: the scope, the folder, the overview, and the child issues brought in (and any skipped);
- a two-sentence summary of the ticket, and any gaps (for example no acceptance criteria).

Then follow `${CLAUDE_PLUGIN_ROOT}/skills/orchestrate/SKILL.md` on the scope from its first step: claim it, load the
project's team, report, and plan. The goal is the one given, or else the ticket itself. Agree the kind of outline with
the person before laying it out, and tell them which child issues you mean to use as stories and which to give to the
architect.

## Rules
- `/aura:workitem`'s rules apply. Never transition or comment on a Jira ticket. Never overwrite an existing folder,
  `overview.md` or node, except a type change the person chose in step 1.
- Child issues come in as `Proposed`, never `Pending`.
- Every node created has a `parentKey`.
- If a step fails (no Jira tool, no folder access, an Aura error), say which step, and carry on with the rest when it
  makes sense. Never orchestrate a scope that has no parent.
