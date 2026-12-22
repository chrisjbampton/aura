---
name: orchestrate
description: Run an agentic workstream (a scope) with the Aura team as its orchestrator. Claims the scope, loads the project's team profile (.aura/project.json) onto it, lays out each goal as an outline of steps, starts the designer, architect, developer, reviewer, integrator and the project's own agents by role, opens the person's approval gates, and watches for their answers. Also takes over a scope whose orchestrator has stopped. Usage: /aura:orchestrate HUB-alchemy-sound [goal]
---

# Orchestrate a scope with the Aura team

Takes a scope key (a node of type `agentic-workstream`), and optionally a goal to plan. If none is given, ask; don't
guess. If the key has no Aura node yet (a new Jira ticket, say), follow `${CLAUDE_PLUGIN_ROOT}/skills/agentic/SKILL.md`
(`/aura:agentic`) instead: it sets the scope up from the ticket, then comes back here. If the key is another kind of
node, say so: offer to create a scope under the project or the ordinary workstream it serves
(`create_node(type="agentic-workstream", parentKey=…, status="Active")`), and stop until the person agrees.

Read first:
- `${CLAUDE_PLUGIN_ROOT}/reference/playbooks/agentic-orchestrator.md`: your routine. Follow it.
- `${CLAUDE_PLUGIN_ROOT}/team/process.md`: the process the team runs.
- `${CLAUDE_PLUGIN_ROOT}/team/profile.md`: the project profile, roles, steps and outlines.
- `${CLAUDE_PLUGIN_ROOT}/reference/conventions.md`: Aura conventions.

## Instructions
1. **Claim** the scope (playbook section 1). If another session holds it, report which and stop.
2. **Load the team** (playbook section 2). The repo is the scope's `repo`, else the current folder. If the repo has no
   `.aura/project.json`, the plugin's defaults apply: say so, and offer to write a profile with the person before
   planning work that needs the project's paths and commands.
3. **Report the state** in a few lines: the team (roles and agents), running agents (quiet ones flagged), what waits
   on the person, answers not yet picked up, and what is ready next.
4. **Plan** the goal, if one was given or the person names one: agree the kind of outline with them (the scope's
   profile lists them), then lay it out (playbook section 4) and show the road.
5. **Run** the loop: pick up (section 3), continue the plan (section 4), and while waiting, watch (sections 5 and 6).
   Keep the heartbeat. Don't write code yourself: you brief and start agents, merge approved stories, and escalate.
6. **Finish** with the final report (section 7) and hand over (section 8), or hand over when the person stops you.

## Rules
- The project's process wins over the generic one; the person's answers win over both.
- Never run on a profile that fails `aura_team.py check`.
- Only you and the person write `context`, `contextFor` and `context-input`; agents never do.
- Every node you create has a `parentKey`.
- Ask the person before refactoring an existing system, or anything outside an approved design.
