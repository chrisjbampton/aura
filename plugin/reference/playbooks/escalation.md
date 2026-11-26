---
type: escalation
applies-when: Picking up a Jira Escalation (Aura escalation node) and taking it from intake to a diagnosis, a fix ticket, or a reply to support
---

Steps 3 and 4 are stubs for your team to fill in.

## Steps

1. **Check the ticket identifies the affected customer/tenant.** Before any investigation, confirm the ticket gives the
   identifier you need to find the right environment and logs. Look in the description, the Customer field, the
   comments and any linked support case.
   - For a managed-service setup you need the **affected** tenant, not only the managing one. Record both if present.
   - **If it is missing, ask for it on the ticket** (template below), record the block in Aura (`waitingOn`) and don't
     start digging in logs until it is supplied. Comments are visible to others, so ask the user before posting unless
     they have said to.

   > Hi, could you add the identifier of the affected tenant to this ticket? We need it to find the right environment
   > and logs. If it is managed by a partner, please give the managed tenant's as well as the partner's.

2. **Work out the environment from the identifier.** *(Fill in: how your identifiers map to regions/instances, and
   which database and log scope to use for each. Treat any prefix rule as a strong hint and confirm it before relying
   on it. If it doesn't match anything known, ask rather than guess, and add it to your table.)*
   Escalations come from customers, so look at the production environment for that instance.
3. **(To build)** Check you can reach that environment. If access is blocked, add a blocking node in Aura saying what
   access is needed. Then the log scope for the instance and which service to search.
4. **(To build)** Record the identifier and instance in the Aura node and in `overview.md`.
5. **When you think you've found the problem in code, confirm it with a test before proposing a fix.** A reading of
   the code is a hypothesis; a failing test is evidence.
   0. First check the suspect hasn't already been fixed: `git log -S"<distinctive code>" -- <path>`, look for existing
      tests of exactly this scenario, and check whether the fix is in the release the customer is on
      (`git merge-base --is-ancestor <fix-commit> origin/<release-branch>`). A code reading can be stale or wrong.
   1. Create a worktree from up-to-date origin main, never from the main checkout.
   2. Read the existing tests for the suspect code and copy their setup. Test the real path the bug depends on, not just
      a helper.
   3. Write the smallest tests that reproduce the suspected mechanism: the failing cases, plus a control that should
      pass today.
   4. Run only the new tests and their neighbours. Avoid full build scripts that trigger interactive sign-ins.
   5. Check the tests fail for the reason you predicted. If they pass, the hypothesis is wrong: go back to the evidence.
   6. **Stop there**: no fix, commit or push without approval. Show the tests and output, and record the result in Aura
      (`add_event`) and `overview.md`.
   7. Say what the test does not prove (a helper in isolation is not the customer's production path; symptoms it
      doesn't explain stay open), in the Aura note and in anything posted to Jira.
6. **Once the cause is found, raise a fix Bug in Jira, related to the escalation, then follow `bug-fix.md`.** Agree
   with the user that creating the ticket and following that playbook (fix, commit, push, PR) is pre-approved; stop
   and ask if the fix would go beyond the Acceptance Criteria.
   1. Check the escalation isn't already the Bug. If it is a Bug assigned to the user, say so and confirm they want a
      second ticket before creating it.
   2. Create the Bug in the right project: title `[Area] <symptom>`; description with Problem, Root cause, Fix, Out of
      scope and Related; Acceptance Criteria covering observable behaviour, what must not change, a test that fails
      before the fix and passes after, and any doc that needs correcting. Set the assignee, estimate and sprint your
      team uses. *(Fill in: your project key, required fields and how to find the active sprint.)*
   3. Link it to the escalation (`Relates`).
   4. Read it back from Jira to verify the fields were set: create responses don't echo custom fields.
   5. Aura: `create_node(type="bug-fix", key=<new key>, sourceType="jira", sourceId=<new key>, parentKey=<the
      escalation's parent workstream>)`, `link_nodes(<new key>, "related", <escalation key>)`, then `add_event` and
      `update_node` on the escalation node (new key, `nextStep`, `stage` if it changed).

## Gotchas
- The escalation's Aura `properties.jira.status` can be stale. Read live Jira first.
- The identifier isn't always in the description. Support sometimes puts it only in a comment, or gives the partner's
  instead of the affected tenant's.

## Done criteria
- The cause is confirmed by a failing test; a fix Bug exists, assigned, in the active sprint, with Acceptance Criteria
  and a `Relates` link to the escalation; the Aura nodes and `overview.md` record the new key.
