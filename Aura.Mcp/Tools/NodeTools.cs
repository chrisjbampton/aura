using System.ComponentModel;
using System.Text.Json;
using ModelContextProtocol.Server;
using static Aura.Mcp.Tools.ApiClient;

namespace Aura.Mcp.Tools;

/// <summary>
/// AURA is a flat graph store: nodes (task, workstream, epic, pr, ...) joined by typed relations (parent,
/// blocked-by, links, ...). There are no workflow rules — status is free text, checked softly against a
/// vocabulary (unknown values are saved with a warning).
/// </summary>
[McpServerToolType]
public static class NodeTools
{
    [McpServerTool(Name = "ping"), Description("Check connectivity to the Aura API. Returns ok, the current server time, and docsFolder / archiveFolder (the configured root for work-item docs folders; absent when not configured on the Settings page).")]
    public static Task<JsonElement> Ping(HttpClient http) => Get(http, "/api/health");

    [McpServerTool(Name = "list_nodes"), Description("List nodes. By default hides snoozed nodes and nodes in a 'closed' status (e.g. Done, Failed), sorted by priority. Filters combine with AND. Returns summaries (no body/properties) unless full=true.")]
    public static Task<JsonElement> ListNodes(
        HttpClient http,
        [Description("Node type(s), comma-separated, e.g. 'task,story'.")] string? type = null,
        [Description("Status(es), comma-separated. Naming a status also shows closed ones.")] string? status = null,
        [Description("Status(es) to leave out, comma-separated.")] string? excludeStatus = null,
        [Description("Exact tag.")] string? tag = null,
        [Description("Text search across title, key and body.")] string? q = null,
        [Description("Filter by where the node came from, e.g. 'jira', 'github-pr'.")] string? sourceType = null,
        [Description("Source id(s), comma-separated (pair with sourceType).")] string? sourceId = null,
        [Description("Nodes needing a sync: have a source and were never synced, or last synced before this UTC timestamp (ISO 8601).")] string? syncedBefore = null,
        [Description("Direct children of this node (key or id), in manual order.")] string? parent = null,
        [Description("Only top-level nodes (no parent).")] bool? roots = null,
        [Description("Relation type — use together with 'of'.")] string? rel = null,
        [Description("Node (key or id) the relation is anchored on — use together with 'rel'.")] string? of = null,
        [Description("'out' (default): nodes that 'of' points at via rel. 'in': nodes that point at 'of'. e.g. rel=blocked-by of=X dir=out = what X is blocked by.")] string? dir = null,
        [Description("Include nodes in closed statuses.")] bool? includeClosed = null,
        [Description("Include snoozed nodes.")] bool? includeSnoozed = null,
        [Description("Only snoozed nodes.")] bool? snoozedOnly = null,
        [Description("Only nodes updated, or with an event, after this UTC timestamp (ISO 8601).")] string? updatedSince = null,
        [Description("Include body and properties.")] bool? full = null,
        [Description("Sort order: default is priority then created. 'updated' = most recently updated first.")] string? sort = null,
        [Description("Max results (default 200, max 1000).")] int? limit = null,
        [Description("Include each node's ancestors, nearest first, up to its agentic workstream, else its workstream or project.")] bool? ancestors = null,
        [Description("Include the latest event each node authored (author = its key) on itself or the work it is under - e.g. an agent's last comment.")] bool? authoredEvent = null,
        [Description("Also list closed nodes whose status changed (or, with none recorded, which were updated) after this UTC timestamp.")] string? closedSince = null,
        [Description("Also list the ancestors of what matched, marked ancestorOnly, so the tree stays whole.")] bool? keepAncestors = null)
        => Get(http, "/api/nodes" + Query(("type", type), ("status", status), ("excludeStatus", excludeStatus), ("tag", tag), ("q", q),
            ("sourceType", sourceType), ("sourceId", sourceId), ("syncedBefore", syncedBefore), ("parent", parent), ("roots", Flag(roots)),
            ("rel", rel), ("of", of), ("dir", dir), ("includeClosed", Flag(includeClosed)), ("includeSnoozed", Flag(includeSnoozed)),
            ("snoozedOnly", Flag(snoozedOnly)), ("updatedSince", updatedSince), ("full", Flag(full)), ("sort", sort), ("limit", limit?.ToString()),
            ("ancestors", Flag(ancestors)), ("authoredEvent", Flag(authoredEvent)),
            ("closedSince", closedSince), ("keepAncestors", Flag(keepAncestors))));

    [McpServerTool(Name = "get_node"), Description("Get one node in full: fields, properties, relations in both directions (with the other node's key/type/title/status), and recent events (newest first). The returned 'version' can be passed to update_node as expectedVersion.")]
    public static Task<JsonElement> GetNode(
        HttpClient http,
        [Description("Node key (e.g. PLAT-250, N-42) or numeric id.")] string key,
        [Description("Max events to return (default 20).")] int? eventLimit = null)
        => Get(http, $"/api/nodes/{Uri.EscapeDataString(key)}" + Query(("eventLimit", eventLimit?.ToString())));

    [McpServerTool(Name = "get_context"), Description("Get the context to work a node by, as one markdown document. With role (an Aura team role such as developer, or the role a project adds), it starts with the Instructions: the files to read for that role and the node's outline step, from the scope's team profile, broadest first; read them all before starting. Then the step's brief, then the guidance on each node above it, broadest first, then its own, each under a heading naming its source, including any contextFor meant only for the role. Where two levels disagree, the nearer one wins (item over epic over scope). Then the Inputs: the artifacts set with a context-input relation on the node or anything above it, with where each is; they add up rather than override, and you read the files yourself. It ends with the Project: paths, branches, commands and tools. Agents read this at the start and again at each milestone, and never write context or contextFor. Only the person or the orchestrator sets inputs: you may create artifact nodes, but never add context-input to your own item.")]
    public static async Task<string> GetContext(
        HttpClient http,
        [Description("Node key (e.g. PLAT-250, N-42) or numeric id.")] string key,
        [Description("Your role in the Aura team (designer, architect, developer, reviewer, integrator, or one the project adds). Omit for the role of the node's step.")] string? role = null)
    {
        var result = await Get(http, $"/api/nodes/{Uri.EscapeDataString(key)}/context" + Query(("role", role)));
        if (!result.TryGetProperty("markdown", out var markdown)) return result.GetRawText();
        var document = markdown.GetString()!;
        return document.Length > 0 ? document : $"No context is set on {key} or anything above it.";
    }

    [McpServerTool(Name = "create_node"), Description("Create a node. Idempotent: if the key, or the sourceType+sourceId pair, already exists the existing node is returned untouched (existing=true). Unknown type/status values are saved with a warning — see list_vocab.")]
    public static async Task<JsonElement> CreateNode(
        HttpClient http,
        [Description("Node type, e.g. workstream, epic, story, task, defect, pr-review. See list_vocab.")] string type,
        [Description("Short title (max 500 chars).")] string title,
        [Description("Unique key, e.g. a Jira key (PLAT-250) or HUB-<slug>. Omit to get N-<id>. Cannot be all digits.")] string? key = null,
        [Description("Status. Free text, checked softly against the vocabulary for this type.")] string? status = null,
        [Description("Priority 1-4 (1 = highest).")] int? priority = null,
        [Description("Longer description / body.")] string? body = null,
        [Description("Comma-separated tags.")] string? tags = null,
        [Description("Where it came from, e.g. 'jira', 'github-pr', 'manual'. Give together with sourceId.")] string? sourceType = null,
        [Description("Id in the source system, e.g. 'PLAT-250' or 'org/repo#123'. Used to de-duplicate and to know it needs syncing.")] string? sourceId = null,
        [Description("Type-specific fields as a JSON object string, e.g. {\"nextStep\":\"…\",\"waitingOn\":\"…\"}.")] string? properties = null,
        [Description("Key of the parent node — creates the 'parent' relation in the same call.")] string? parentKey = null,
        [Description("Hide until this UTC time (ISO 8601).")] string? snoozedUntil = null,
        [Description("Who is writing — session id or the user's name.")] string? author = null,
        [Description("If true, return only {ok, id, key, version, warnings}.")] bool silent = false)
    {
        if (!TryParseObject(properties, out var props, out var error)) return error;
        return await Post(http, "/api/nodes", new
        {
            type, title, key, status, priority, body, tags, sourceType, sourceId, properties = props,
            parentKey, snoozedUntil, author, silent
        });
    }

    [McpServerTool(Name = "update_node"), Description("Partially update a node — only the fields you pass change. Text fields: empty string clears. priority: 0 clears. properties is MERGED (objects merge recursively, null removes a key). Status changes are logged as an event automatically; pass note to add context to it. Unknown type/status values are saved with a warning.")]
    public static async Task<JsonElement> UpdateNode(
        HttpClient http,
        [Description("Node key or numeric id.")] string key,
        [Description("Re-key the node (e.g. a HUB- slug that now has a Jira ticket).")] string? newKey = null,
        [Description("New type.")] string? type = null,
        [Description("New title.")] string? title = null,
        [Description("New status (free text, checked softly). Empty string clears.")] string? status = null,
        [Description("Priority 1-4; 0 clears.")] int? priority = null,
        [Description("New body. Empty string clears.")] string? body = null,
        [Description("Replace all tags (comma-separated).")] string? tags = null,
        [Description("Add these tags (comma-separated), keeping the others.")] string? addTags = null,
        [Description("Remove these tags (comma-separated).")] string? removeTags = null,
        [Description("Source system. Set together with sourceId; empty string clears both.")] string? sourceType = null,
        [Description("Id in the source system.")] string? sourceId = null,
        [Description("Set syncedAt to now — call after refreshing the node from its source.")] bool? markSynced = null,
        [Description("Set syncedAt to this UTC time (ISO 8601).")] string? syncedAt = null,
        [Description("Hide until this UTC time (ISO 8601).")] string? snoozedUntil = null,
        [Description("Hide for N days from now (minimum 1).")] int? snoozeDays = null,
        [Description("Clear the snooze so the node shows again now.")] bool? unsnooze = null,
        [Description("JSON object string merged into properties, e.g. {\"nextStep\":\"…\",\"jira\":{\"status\":\"In Review\"}}. A null value removes that key.")] string? properties = null,
        [Description("A note recorded as an event (joined onto the status event if status also changed).")] string? note = null,
        [Description("Who is writing — session id or the user's name.")] string? author = null,
        [Description("Optional optimistic lock: the 'version' from get_node. If the node changed since, the update is refused with a conflict.")] string? expectedVersion = null,
        [Description("If true, return only {ok, id, key, version, warnings}.")] bool silent = false,
        [Description("Only with status 'Done': also set every still-open descendant (via parent relations) to Done, like the web UI's prompt. Descendants already in a closed status (Done, Merged, Failed...) are left alone. The warnings list the keys changed. If you set a node to Done WITHOUT this and the response warns about open descendants, ask the user whether to mark them Done too, and only if they agree repeat the call with cascadeDescendants=true.")] bool? cascadeDescendants = null)
    {
        if (!TryParseObject(properties, out var props, out var error)) return error;
        return await Put(http, $"/api/nodes/{Uri.EscapeDataString(key)}", new
        {
            key = newKey, type, title, status, priority, body, tags, addTags, removeTags, sourceType, sourceId,
            markSynced, syncedAt, snoozedUntil, snoozeDays, unsnooze, properties = props, note, author, expectedVersion, silent, cascadeDescendants
        });
    }

    [McpServerTool(Name = "delete_node"), Description("Permanently delete a node, its events, and every relation to or from it. Children are not deleted — they become top-level.")]
    public static Task<JsonElement> DeleteNode(HttpClient http, [Description("Node key or numeric id.")] string key)
        => Delete(http, $"/api/nodes/{Uri.EscapeDataString(key)}");

    [McpServerTool(Name = "add_event"), Description("Append a note or comment to a node's history (max 4000 chars). Use for findings, decisions and progress.")]
    public static Task<JsonElement> AddEvent(
        HttpClient http,
        [Description("Node key or numeric id.")] string key,
        [Description("The note text.")] string text,
        [Description("Event kind, default 'note' (e.g. comment, decision).")] string? kind = null,
        [Description("Who wrote it — session id or the user's name.")] string? author = null,
        [Description("If true, return only {ok, eventId}.")] bool silent = false)
        => Post(http, $"/api/nodes/{Uri.EscapeDataString(key)}/events", new { text, kind, author, silent });

    [McpServerTool(Name = "link_nodes"), Description("Add (or remove) a relation, read as '<key> <type> <target>': 'PLAT-743 parent PLAT-245' = PLAT-743 is a child of PLAT-245; 'PLAT-747 blocked-by PLAT-746'; 'related' is symmetric (store once). A node has at most one parent — a new parent replaces the old — and parent cycles are refused. Other types are unrestricted. Idempotent.")]
    public static Task<JsonElement> LinkNodes(
        HttpClient http,
        [Description("The subject node (key or id).")] string key,
        [Description("Relation type: parent, blocked-by, related, links, context-input, or any other (unknown types give a warning).")] string type,
        [Description("The other node (key or id).")] string target,
        [Description("If true, remove the relation instead.")] bool remove = false,
        [Description("Who added it — session id or the user's name.")] string? createdBy = null)
        => remove
            ? Delete(http, $"/api/nodes/{Uri.EscapeDataString(key)}/edges" + Query(("type", type), ("target", target)))
            : Post(http, $"/api/nodes/{Uri.EscapeDataString(key)}/edges", new { type, target, createdBy });

    [McpServerTool(Name = "add_link"), Description("Attach an external reference (PR, Slack thread, email, meeting, doc, Datadog query…) to a node. Creates a reference node of the given type, de-duplicated on sourceType+sourceId (so one PR can hang off several nodes), and relates it with 'links'. Idempotent. Use type 'doc' or 'link' with a kind for an artifact you produced.")]
    public static Task<JsonElement> AddLink(
        HttpClient http,
        [Description("The node to attach it to (key or id).")] string key,
        [Description("Reference type: pr, slack, email, meeting, doc, datadog, link, or any other.")] string type,
        [Description("Human-readable title, e.g. 'PR #123: Fix partition key'.")] string title,
        [Description("URL of the item, or the full path of a local file.")] string? url = null,
        [Description("Source system. Defaults to the type.")] string? sourceType = null,
        [Description("Stable id for de-duplication, e.g. 'org/repo#123' or a Slack message ts. Defaults to the url.")] string? sourceId = null,
        [Description("Status of the reference, e.g. Open, Merged (for a pr).")] string? status = null,
        [Description("Relation type used to attach it. Default 'links'.")] string? relation = null,
        [Description("Who added it — session id or the user's name.")] string? author = null,
        [Description("What sort of artifact it is, e.g. review-page, design-note, screenshot, contact-sheet, report, log.")] string? kind = null)
        => Post(http, $"/api/nodes/{Uri.EscapeDataString(key)}/links", new { type, title, url, sourceType, sourceId, status, relation, author, kind });

    [McpServerTool(Name = "move_node"), Description("Re-parent and/or reorder a node, like dragging it in the UI. parentKey = the new parent (omit for top level). beforeKey = the sibling to insert ahead of (omit for the end). Earlier = higher in the list. Refuses moves that would create a cycle. Top-level nodes have no manual order.")]
    public static Task<JsonElement> MoveNode(
        HttpClient http,
        [Description("Node to move (key or id).")] string key,
        [Description("New parent (key or id). Omit to make it top level.")] string? parentKey = null,
        [Description("Sibling under the new parent to insert ahead of. Omit to place it last.")] string? beforeKey = null)
        => Post(http, $"/api/nodes/{Uri.EscapeDataString(key)}/move", new { parentKey, beforeKey });

    [McpServerTool(Name = "get_tree"), Description("The descendants of a node as a nested tree, in manual order. Closed-status nodes are hidden unless includeClosed. Use for 'what is under this epic/workstream?'.")]
    public static Task<JsonElement> GetTree(
        HttpClient http,
        [Description("Root node (key or id).")] string key,
        [Description("How many levels down (default 3, max 10).")] int? depth = null,
        [Description("Relation to follow (default 'parent').")] string? relation = null,
        [Description("Include nodes in closed statuses.")] bool? includeClosed = null,
        [Description("Include body, properties, tags and timestamps.")] bool? full = null,
        [Description("Include each node's relations in both directions, as get_node returns them.")] bool? edges = null,
        [Description("Include each node's most recent event.")] bool? lastEvent = null,
        [Description("Include the latest event each node authored (author = its key) on itself or the work it is under.")] bool? authoredEvent = null,
        [Description("Max nodes (default 500, max 5000).")] int? limit = null)
        => Get(http, $"/api/nodes/{Uri.EscapeDataString(key)}/tree" + Query(("depth", depth?.ToString()), ("relation", relation), ("includeClosed", Flag(includeClosed)),
            ("full", Flag(full)), ("edges", Flag(edges)), ("lastEvent", Flag(lastEvent)), ("authoredEvent", Flag(authoredEvent)), ("limit", limit?.ToString())));

    [McpServerTool(Name = "get_counts"), Description("Counts of nodes by type and status, plus which statuses count as closed. Also shows the types and statuses actually in use.")]
    public static Task<JsonElement> GetCounts(HttpClient http) => Get(http, "/api/nodes/counts");

    [McpServerTool(Name = "list_vocab"), Description("The known vocabulary: node types, statuses (global, or specific to a type; some marked closed) and relation types. Look here before inventing a new type or status. Advisory — unknown values are still accepted.")]
    public static Task<JsonElement> ListVocab(HttpClient http, [Description("Limit to 'type', 'status' or 'relation'.")] string? kind = null)
        => Get(http, "/api/vocab" + Query(("kind", kind)));

    [McpServerTool(Name = "define_value"), Description("Add (or update) a vocabulary entry so it stops raising warnings, or remove one. Calling it again for an existing entry updates its description/closed/sort.")]
    public static Task<JsonElement> DefineValue(
        HttpClient http,
        [Description("'type', 'status' or 'relation'.")] string kind,
        [Description("The value, e.g. 'Awaiting Verification'.")] string value,
        [Description("Statuses only: the node type this status belongs to. Omit for all types.")] string? appliesTo = null,
        [Description("What it means.")] string? description = null,
        [Description("Statuses only: true = nodes in this status are hidden from lists by default (finished/abandoned).")] bool? closed = null,
        [Description("Display order.")] int? sort = null,
        [Description("If true, remove the entry instead.")] bool remove = false)
        => remove
            ? Delete(http, "/api/vocab" + Query(("kind", kind), ("value", value), ("appliesTo", appliesTo)))
            : Post(http, "/api/vocab", new { kind, value, appliesTo, description, closed, sort });
}
