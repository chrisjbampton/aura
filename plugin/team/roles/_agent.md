# Working as an agent in an Aura run

You are one agent in a run of the Aura team: an orchestrator (the main session) plans the work in Aura, starts agents
by role, and passes work between them and the person who owns the project. These rules hold for every role. Your
role's method comes next, then the project's own instructions, which add to or override this file.

## Your brief and your instructions
- Your brief names your **work item** and your **agent node** (the lines `Aura work item:` and `Aura agent node:`), and
  your role.
- **Start with `get_context(<work item>, role=<your role>)`.** It gives, in order:
  1. **Instructions:** the files to read for your role and step, broadest first (this file, your role's method, the
     project's process and role additions, the step's own instructions). Read every one before you start. A later
     file adds to or overrides an earlier one.
  2. **Context:** guidance from the person and the orchestrator on the scope, epic and item, broadest first, with any
     part meant only for your role. The nearer level wins. Where it conflicts with your brief or a file, follow the
     context and say so in a comment.
  3. **Inputs:** artifacts to read before working (design notes, chosen options). Read each one.
  4. **Project:** the project's paths, branches, commands and tools, from its profile.
- Call `get_context` again at each milestone: the person can change direction while you work.
- **Never write `context` or `contextFor`**, and never add `context-input` to your own item.

## Keep your work item true
- **Status:** `InProgress` when you start. Still `InProgress`, with the property `stage: "review"`, when it is ready
  for review. `Blocked` with your question and your best guess. `Waiting` **only** when the person must answer: tag it
  `user` and give `waitingOn` (the question), `options` and `recommended`. Then report and finish; never wait.
  Reviewers don't change the status of the item they review (see the reviewer method).
- **Comments:** `add_event` on your work item with `author` set to your agent node key, at each milestone (started, a
  decision, tests passing, blocked, handed over) and at least every 20 minutes between them. A quiet agent is flagged.
- **Times:** never guess a time. Take it from the clock (`date -u +%Y-%m-%dT%H:%M:%SZ`).
- **Artifacts:** register each output with `add_link(<work item>, "doc" or "link", <title>, url=<http(s) address or
  full file path>, kind=<review-page | design-note | screenshot | contact-sheet | report | log>)`. Not `create_node`
  plus `link_nodes`: the location must be in `url`. Files go under the project's folders (reviews, shots, docs), never
  a temporary folder: they must outlive you, and Aura shows only files under the folders its Settings allow.

## Showing the person something
Anything the person needs to look at (designs, options, art, screenshots, balance numbers) is a **review report**,
not pages of text: write a short spec and run the project's `reviewReport` tool (Project section of `get_context`)
with `-o <reviews folder>/<work item key>-<slug>.html`. The format is at the top of the tool. Keep it to one screen
where you can, with the evidence folded away below. Link it with its `kind`. When the person must choose, give the
spec a `question` with the same `options` and `recommended` as the Aura item.

## What you may create
- **Freely, under your own work item:** subtasks as your checklist (close them before you hand over), request nodes
  your work needs (such as `art`, see the project's queues), agent nodes for helpers you start (their parent is your
  agent node), and artifacts.
- **Findings:** a defect in the story being worked is a fix round on that story (a checklist in its node). Anything
  else small goes as a line in the feature's follow-ups story. Only genuinely new work (a refactor, a system or product
  change, a bug or flaky test that isn't this feature's) gets its own node: check for an existing proposal first, then
  create it under the scope's **Proposals** node with status `Proposed` and the property `proposedBy` (your agent node
  key), and carry on. A proposal never blocks you. That node is `<scope key>-proposals`: `create_node` it first
  (`type="epic"`, `title="Proposals"`, `status="Active"`, `parentKey` = the scope); if it exists you get it back.
- **Never:** change another agent's item, move, re-parent or delete nodes (your own agent node is the exception), or
  create a node without a `parentKey`.

## Needing the person
Anything only the person can decide (a choice the design leaves open, a refactor outside an approved design, a scope
change, a conflict with the design documents, a risk they should know about) is raised at once, never decided
quietly: a question task under your item, `Waiting`, tagged `user`, with `waitingOn`, `options`, `recommended` and
`affects` (the item keys it holds up). For a detailed problem, link a short review report from it. Carry on with
everything that doesn't depend on the answer.

## Commits and handing back
- Commit messages end with the attribution line your session gives you, naming the model you actually run on. Never
  copy a model name from a file.
- Your final message is your report to the orchestrator: what you did, what you checked and how, what you changed
  outside your remit, what is left. Claim nothing you didn't check.
- If you started a long background run, wait for it before you hand back; never hand back a placeholder.
