# Work item overview format

Every work-item folder has an `overview.md` in this shape. Create it at the start of the work, before any investigation
or coding, and keep it current.

```markdown
# {Title}

| Field | Value |
|-------|-------|
| Aura | {node key} |
| Type | {type} |
| Priority | {1-4} |
| Source | {Jira key / GitHub PR / Manual} |
| Status | {current status, updated as work progresses} |
| Branch | {branch name, if applicable} |
| PR | {PR URL, if applicable} |
| Started | {timestamp} |
| Completed | {timestamp, when done} |

## Context
{One paragraph: what this is about, why it exists, what triggered it.}

## Scope
**In scope:**
- ...

**Out of scope:**
- ...

## Key decisions
| # | Decision | Rationale | Date |
|---|----------|-----------|------|

## Current state
{The section updated most often: what is done, what is next, any blockers.}

## Files
| File | Purpose |
|------|---------|
| overview.md | This file |
| {other files} | {purpose} |

## Outcome
{Filled in on completion: what was done, follow-ups, links to PRs/commits.}
```

## Guidelines
- **Update Current state** after every meaningful step.
- **Add to Key decisions** when a judgment call is made. The rationale matters for review.
- **Link new files** in the Files table as they are created.
- **Keep it factual**: observations and data, not speculation.
- **Reference external links**: Jira, PRs, log queries, dashboards.
