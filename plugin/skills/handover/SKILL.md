---
name: handover
description: Write a handover.md so another agent or a fresh session can take over a workstream without this session's context. Captures what only this session knows (decisions, dead ends, code state, where to start) and links it from the Aura workstream. Usage: /aura:handover [PLAT-250]
---

# Handover: write a handover for a workstream

Writes `handover.md` into the work item's docs folder so a fresh session can run `/aura:workitem KEY` and carry on.
Keep it lean: **status, links, tasks and history live in Aura, so don't copy them.** The file holds only what Aura
can't know.

Conventions (workstream `properties`, statuses, docs folders): `${CLAUDE_PLUGIN_ROOT}/reference/conventions.md`.

## Instructions

1. **Identify the workstream key.** The argument if given; otherwise infer it from the current git branch or this
   conversation (a Jira key like `PLAT-250`, or a `HUB-<slug>`). If still unclear, ask; don't guess.
2. **Aura.** Call `get_node` for the key. If it doesn't exist, create it (`create_node` with `type="workstream"`, the
   key, and a title from this conversation). If the Aura tools aren't available, say so and write the file anyway.
3. **Resolve the docs folder.** Call Aura's `ping`; `docsFolder` is the root of the work-item folders. If it is absent
   (not configured), say so and ask where to write the file. Otherwise use the workstream's `properties.docsFolder`
   (last path segment), else an existing `<docsFolder>/<KEY>-*` folder, else create `<docsFolder>/<KEY>-<short-slug>`
   and record it with `update_node` (`properties={"docsFolder": "<KEY>-<short-slug>"}`). Under WSL, translate a Windows
   path (`C:\...`) to `/mnt/c/...`.
4. **Gather code state**, only for repos actually touched in this session: branch, worktree path,
   `git status --short`, unpushed commits (`git log @{u}..`), open PR. Note anything uncommitted.
5. **Write `<docsFolder>/<folder>/handover.md`** (overwrite any previous one), plain and short (aim for under about 60
   lines), in this shape:

   ```
   # Handover: {KEY} — {title}
   Written: {YYYY-MM-DD HH:MM} · Aura: workstream {KEY} (stage: {properties.stage})

   ## Start here
   {One or two sentences: the very next thing to do and where.}

   ## Where things stand
   {What's done, what's half-done. Only what isn't obvious from Aura/Jira.}

   ## Code state
   - Repo/branch/worktree: ...
   - Uncommitted / unpushed: ...
   - Tests: {what passes/fails, how to run}

   ## Decisions made (and why)
   - ...

   ## Dead ends / don't retry
   - {What was tried and why it didn't work.}

   ## Open questions / waiting on
   - ...

   ## Read first
   - {File paths, queries, links worth opening, most important first}
   ```

   Omit any section that would be empty. **No secrets or tokens.**
6. **Record it in Aura.** `add_link` (`type="doc"`, title "Handover", `url` the file path, `sourceType="doc"`,
   `sourceId="<KEY>/handover"` so it is never duplicated) and `add_event` ("Handover written"). If Aura is
   unavailable, skip this.
7. **Reply in 2–3 lines**: the file path and the one-line pickup instruction:
   `In a fresh session run: /aura:workitem {KEY}`.
