---
type: pr
applies-when: A PR linked to an Aura pr node has merged to main
---

## Steps

1. Confirm the merge: `gh pr view <n> --json state,headRefName,mergedAt`.
2. Local cleanup:
   - Find the worktree: `git worktree list | grep <branch>`.
   - Check it has no uncommitted changes and that the branch head equals the PR head
     (`gh pr view --json headRefOid`). **If the worktree is dirty or the branch has commits that aren't in the PR, skip
     the cleanup and tell the user.**
   - `git worktree remove <path>` (no `--force`), then `git branch -D <branch>` (squash merges make `-d` refuse), then
     `git worktree prune`. Leave the remote branch alone.
3. Jira, for each ticket in the PR title:
   - Fetch the current status (it can differ from Aura's cached copy).
   - Transition it to your post-merge state. *(Fill in: for example Ready for Testing; look the transition up by name.)*
   - Add one comment: "PR merged to main: <url>".
4. Aura:
   - Set the PR node (`list_nodes(sourceType="github-pr", sourceId="<owner>/<repo>#<n>")`) to Done.
   - Set each ticket node to `Waiting`, with `properties.stage` (for example Awaiting Verification), `waitingOn`
     (for example Testing) and `jira.status`, plus a note.

## Gotchas
- A branch checked out in a separate worktree can't be deleted: `git branch -d` fails until the worktree is removed.
- `properties.jira.status` in Aura can be stale. Read live Jira before transitioning.
- Jira transition responses are large; don't re-read them.

## Done criteria
- The local branch and worktree are gone.
- Every ticket is in the post-merge state with the PR comment.
- The PR node is Done and the ticket nodes are Waiting.
