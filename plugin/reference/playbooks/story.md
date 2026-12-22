---
type: story
applies-when: Picking up a Jira story (Aura story node, or a workstream for a single story) and taking it from status check to a committed branch
---

## Steps

**Orient**
1. Pull the Aura node (`get_node`, `get_tree`). It may be stale: compare its stage and status with live Jira and
   correct it.
2. Read live Jira **with comments**. Scope changes often live in comments, not the description. Note whether Acceptance
   Criteria exist.
3. Read the parent epic. It may hold the real deliverables, plus sibling stories to align naming with.
4. Look for an existing work-item folder (`overview.md`, `handover.md`) under the docs folder.

**Set up**
5. If there is no work-item folder, create `<docs folder>/<KEY>-<slug>/` and set `properties.docsFolder`.
6. Aura: set status Active, the stage to match Jira, and `nextStep`. Jira: transition only if it isn't already in
   development.
7. Write `overview.md`: goal, scope notes from the comments, requirements, open questions, relevant code and docs.
   Search the repo's `docs/` (ADRs) as well as any shared docs.

**Plan**
8. Explore the code for every call site and find an existing example to copy. Check which paths are live (some code
   is dead).
9. Write `implementation.md`: per-item call sites, tests, validation, and a **Decisions needed** list. Link it from
   `overview.md`. Present it and **wait for answers; don't code before the go-ahead.**
10. Record the decisions in `implementation.md` and as an Aura `add_event`.
11. Questions for someone else go on the Jira ticket (ask first). Give options with pros and cons, state the default
    you will build, and say you will adjust. Set `waitingOn` in Aura (tag the node `user` only when the answer is the
    user's to give).

**Build**
12. Fetch the latest main and branch from it in a worktree, never from the current branch. Check the worktree's
    `git status` and `git log -1` before changing anything. *(Fill in: your branch naming and worktree location.)*
13. Implement following the existing example, then validate with the repo's checks. *(Fill in: type-check, lint,
    format, test, build commands.)* Add a test per helper and for any risky wiring.
14. Commit on the worktree branch after verifying the branch name. Stage only the intended paths.
15. Hold the push or PR if blocking decisions are still open.
16. After merge, follow `pr.md`.

**Keep Aura current**, one call per milestone: `add_event` for plan, decisions and implementation; `update_node` for
stage, `waitingOn`, `nextStep`, branch and worktree.

## Gotchas
- Aura's `properties.jira` is a cached copy and can be days old.
- Scope and rules arrive in comments and the parent epic, not only the description.
- A second checkout can be many commits behind main; don't read code from it as if it were current.
- Don't put free text, user-entered values, emails or URLs into telemetry payloads.
- If a hook or earlier step already created an Aura node for the branch or PR, don't create another: check
  `list_nodes` by `sourceType` + `sourceId` first.

## Done criteria
- A work-item folder with `overview.md` and `implementation.md`; the Aura node is current (stage, status,
  `waitingOn`/`nextStep`, branch, worktree).
- Decisions recorded; open questions posted to the right person.
- Code on a branch cut from up-to-date main, validated and committed. PR raised once blockers are answered.
