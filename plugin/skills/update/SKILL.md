---
name: update
description: Quickly bring the Aura node(s) for the work in this session up to date: current stage, status line, next step, what is blocking it, and a short progress note. Lightweight and cheap, meant to be run often during a session. Use /aura:handover instead when ending or passing on the work. Usage: /aura:update [PLAT-250]
---

# Update: keep Aura current

A quick checkpoint of where the work stands, written to Aura. Run it regularly (after a plan is agreed, a milestone,
a decision, a block, or before a long pause). It is **not** a handover: no file is written, no git or Jira lookups are
needed, and it should take one or two tool calls per node.

Conventions (stages, `properties`, statuses): `${CLAUDE_PLUGIN_ROOT}/reference/conventions.md`.

## Instructions

1. **Find the node(s).** The argument if given; otherwise the workstream(s) this session has been working on, inferred
   from the conversation or the current git branch (a Jira key like `PLAT-250`, or a `HUB-<slug>`). If several nodes
   were worked on, update each. If it is unclear, ask; don't guess. If a node doesn't exist, say so and offer to create
   it; **don't create nodes automatically.**
2. **Read it** with the Aura `get_node` tool (use a small `eventLimit`, such as 5). Note its current `status`,
   `properties.stage`, `properties.nextStep`, `waitingOn`, and the latest events, so you only record what is new and
   don't repeat what is already there.
3. **Work out what is true now**, from this session's context alone:
   - **stage**: where the work is, using the node's existing wording where it has one (for example Investigating,
     Planning, In Development, In PR Review, Awaiting Verification).
   - **status line** (`properties.status`): one short sentence on the current state.
   - **nextStep**: the single next action.
   - **waitingOn / blockedReason**: who or what the work is waiting on, if anything. Clear it (`null`) when it no
     longer applies. If it is waiting on the person you work for, also tag the node `user` (`addTags="user"`), which is
     what shows it to them; drop the tag (`removeTags="user"`) once it is no longer theirs.
   - **branch / worktree / PR**, if they changed this session.
   - **progress note**: one to three sentences on what changed since the last update. Decisions go here too, with the
     reason in a few words.
4. **Write it in one call per node**: `update_node` with `properties` set to a merge of only the keys that changed
   (`null` removes a key), `note` set to the progress note, `author` set to your session or "claude", and `silent` true.
   - Change `status` only when it is clearly different (for example Active, Waiting, Blocked, InProgress). **Never set
     Done, Failed or another closed status from here** unless the user said the work is finished: closing a node can
     archive its docs folder and trigger the offer to close its children. If it looks finished, say so and ask.
   - If child tasks were worked on, update their `status` the same way (InProgress, Blocked, and so on).
   - If the update would change nothing, say so and write nothing.
5. **Reply in one or two lines**: which node(s) were updated and the stage and next step you recorded. Nothing else.

## Rules
- Keep it short. A note over about three sentences belongs in `overview.md` or a handover, not here.
- No secrets, tokens, or pasted logs and code.
- Don't touch Jira, git, the docs folder or any file. This skill only writes to Aura.
- Don't re-record something already in the node's recent events.
