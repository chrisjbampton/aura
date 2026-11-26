---
type: bug-fix
applies-when: A Jira Bug needs a code fix, a test and a PR. If the cause isn't known and the work-item folder has no investigation.md, investigate first (step 0)
---

## Steps

0. **Check the work-item folder, and investigate if there is no diagnosis.** Look in `<docs folder>/<KEY>-*`. Read what
   is there (`investigation.md`, handover, notes) and use it as the starting diagnosis.
   - **`investigation.md` exists:** check it is still current (diagnoses go stale), then go to step 1.
   - **No `investigation.md`:** investigate before any code change. It is read-only (no worktree or branch yet).
     1. Read the ticket (description, comments, linked issues) and any linked escalation's docs. Note what was
        claimed versus what was actually reproduced.
     2. Check the bug isn't already fixed or covered by an open or merged PR (`git log -S"<distinctive code>" -- <path>`,
        `gh pr list --state all --search <KEY>`). Say what a related PR does and doesn't cover.
     3. Trace the real path the bug takes end to end (entry point, mapping, persistence, query) with `file:line`
        references. Compare with a path that works, if there is one.
     4. Check the predicted symptom matches the report. If your cause predicts the opposite, it is the wrong cause.
     5. Rule out the neighbouring plumbing before blaming the suspect.
     6. Write `investigation.md`: Summary (cause found / plausible / not found), ticket recap, findings, proposed fix,
        and a confidence section listing what only live data or a repro could confirm. Propose any data query for a
        safe environment; don't query production to confirm.
     7. Record the folder (`properties.docsFolder`) and the verdict (`add_event`) in Aura, then **stop and report**.
        Wait for the go-ahead before step 1 unless a fix was already requested.
1. **Fetch the latest main** (`git fetch origin main`). A plain local `main` can be several commits behind.
2. **Branch in a worktree**, never in the main checkout: `git worktree add -b <KEY>-<short-name> <path> FETCH_HEAD`.
   Check the worktree's `git status` and `git log -1` show the fetched commit before changing anything.
3. **Write a failing test first.** Copy the neighbouring tests' setup and style. Write the smallest test that
   reproduces the bug on the *real* path (deserialisation, DI, caching), plus a control that should pass today.
   - Check the test exercises the real class, not a copy. If the code under test can't be reached, extract it with no
     behaviour change first and say so in the PR.
   - Run only the new tests and their neighbours. *(Fill in: your test command. Avoid full build scripts that trigger
     interactive sign-ins.)*
   - Confirm it fails for the reason you predicted. If it passes, the diagnosis is wrong: go back to the evidence.
4. **Do the fix.** The smallest change that meets the Acceptance Criteria; no refactoring or unrelated edits. Decide
   whether data already written wrong needs repairing; don't build a backfill unasked, name it in the PR and Jira as a
   follow-up.
5. **Confirm the test passes**, plus its neighbours and the control, then build the affected projects.
6. **Commit and push.** Verify the branch before committing. Push with `git push -u origin <branch>`. Never push to main
   or force-push.
7. **Raise the PR.** A draft unless told to ship. Title `<KEY>: (FIX) [<AREA>] <Title>` *(adapt to your convention)*.
   Body: your PR template, ticked honestly (don't tick testing that wasn't done), plus the root cause and how the test
   proves the fix. If `gh pr create` fails with a GraphQL error, use `gh api` REST (`POST repos/<owner>/<repo>/pulls`).
8. **Jira and Aura.**
   - Transition the ticket to In Review and add one short comment with the PR link, and nothing else, unless asked.
   - `add_link(<KEY>, "pr", ..., sourceType="github-pr", sourceId="<owner>/<repo>#<n>")`, then `move_node(<PR node>,
     parentKey=<KEY>)`. Check `list_nodes(type="pr", sourceId=...)` first so it isn't duplicated.
   - `update_node(<KEY>, properties={"stage": "In PR Review", "nextStep": …}, note=…)` and `add_event` for the test
     result and the PR.
9. **Update any doc the Acceptance Criteria name**, and the work-item folder.

## Gotchas
- A test of a helper in isolation can pass while the real path still fails.
- A diagnosis from reading code can be stale: check the bug isn't already fixed before writing the test.
- Say in the PR what the test does *not* prove (for example, no live check against the customer's data).
- Create the worktree before any `git switch -c`; a branch made in the main checkout has to be deleted and redone.
- Before adding a constructor dependency, check it is registered everywhere the class is resolved. If you can't
  confirm that, prefer a change with no new dependency and say so in the PR.
- If you set `properties.docsFolder`, create the folder too.

## Done criteria
- The new test failed before the fix and passes now; neighbours pass; the affected projects build.
- The PR is raised with the standard title and template; the Jira ticket is In Review with the PR comment.
- The Aura node has the PR child, `stage = In PR Review`, and a note on what was and wasn't verified.
- Any doc named in the Acceptance Criteria is updated.
