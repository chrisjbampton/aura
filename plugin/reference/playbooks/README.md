# Playbooks

Short, step-by-step guides for recurring kinds of work. They are **starting points**: the steps are the method, and
anything team- or repo-specific (build commands, branch naming, PR template, Jira workflow names) is a placeholder to
fill in. Edit them as you learn what works; a step that has not been proven in practice should say so.

| Playbook | Use when |
|---|---|
| [story.md](story.md) | Picking up a Jira story and taking it from status check to a committed branch |
| [bug-fix.md](bug-fix.md) | A Bug needs a code fix, a test and a PR (investigating first if the cause is unknown) |
| [escalation.md](escalation.md) | Triaging an escalation from intake to a diagnosis, a fix ticket, or a reply to support |
| [agentic-orchestrator.md](agentic-orchestrator.md) | Running an `agentic-workstream` with the Aura team (`/aura:orchestrate`): team profile, outlines, agents by role, gates, answers |
| [pr.md](pr.md) | A PR has merged and the loose ends need tidying (worktree, Jira, Aura) |

Conventions used throughout: `../conventions.md`. Overview format: `../overview-format.md`.

Rules that apply to every playbook:
- Aura's copy of a Jira ticket can be stale. Read the live ticket before acting on it.
- Jira comments and PR descriptions are visible to other people. Ask before posting unless the user has said to.
- No push to the main branch, no force-push, and no destructive git command without being asked.
- Never commit secrets. Record the outcome and what is *not* proven in Aura (`add_event`) and in `overview.md`.
