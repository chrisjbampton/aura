using System.Text.Json;
using Aura.Api.Data;
using Aura.Api.Models;
using Aura.Api.Services;
using Microsoft.EntityFrameworkCore;
using static Aura.Api.Endpoints.NodeHelpers;

namespace Aura.Api.Endpoints;

/// <summary>
/// The person's answer to something waiting on them, recorded in one save: a decision on a gate, or an answer to a
/// question, with the status that follows from it and an 'answer' event for the agents to pick up. Only a node
/// tagged 'user' is waiting on the person: anything else is refused.
/// </summary>
public static class AnswerEndpoint
{
    const string GateTag = "gate";
    const string UserTag = "user";
    const string Approved = "approved";
    const string Changes = "changes";

    /// <param name="Decision">Gates only: 'approved' or 'changes'.</param>
    /// <param name="Answer">Questions only.</param>
    /// <param name="Note">Gates only; required when asking for changes.</param>
    public record AnswerRequest(string? Decision = null, string? Answer = null, string? Note = null);

    public static async Task<IResult> PostAnswer(AuraDbContext db, string keyOrId, AnswerRequest req)
    {
        var node = await FindAsync(db, keyOrId);
        if (node == null) return Results.NotFound(new { error = $"Node '{keyOrId}' not found" });
        if (node.Status != null && (await ClosedStatusesAsync(db)).Contains(node.Status))
            return Results.Conflict(new { error = $"{node.Key} is already {node.Status}" });

        var tags = ParseTags(node.Tags);
        if (!tags.Contains(UserTag, StringComparer.OrdinalIgnoreCase))
            return Results.Conflict(new { error = $"{node.Key} is not waiting on you: only a node tagged '{UserTag}' can be answered" });
        var gate = tags.Contains(GateTag, StringComparer.OrdinalIgnoreCase);
        var waiting = node.Status is { } s && (s.Equals("Waiting", StringComparison.OrdinalIgnoreCase) || s.Equals("Escalated", StringComparison.OrdinalIgnoreCase));
        var note = req.Note?.Trim() ?? "";
        var answer = req.Answer?.Trim() ?? "";
        var properties = new Dictionary<string, string?> { ["answeredAt"] = DateTime.UtcNow.ToString("yyyy-MM-dd'T'HH:mm:ss'Z'") };
        string? status;
        string text;

        if (gate)
        {
            var decision = req.Decision?.Trim().ToLowerInvariant();
            if (decision is not (Approved or Changes))
                return Results.BadRequest(new { error = $"A gate needs decision '{Approved}' or '{Changes}'" });
            if (decision == Changes && note.Length == 0)
                return Results.BadRequest(new { error = "Say what should change" });
            properties["decision"] = decision;
            status = decision == Approved ? "Done" : waiting ? "InProgress" : null;
            text = decision == Approved
                ? note.Length == 0 ? "Approved" : $"Approved: {note}"
                : $"Changes requested: {note}";
        }
        else
        {
            if (!waiting) return Results.Conflict(new { error = $"{node.Key} is not waiting for an answer" });
            if (answer.Length == 0) return Results.BadRequest(new { error = "answer is required" });
            properties["answer"] = answer;
            status = "Done";
            text = answer;
        }
        if (text.Length > NodeEndpoints.MaxEventText)
            return Results.BadRequest(new { error = $"Keep it under {NodeEndpoints.MaxEventText} characters" });

        var author = await UserName.LoadAsync(db);
        var warnings = new List<string>();
        var change = new NodeEndpoints.UpdateNodeRequest(Status: status, Properties: JsonSerializer.SerializeToElement(properties), Author: author);
        if (await NodeEndpoints.ApplyUpdateAsync(db, node, change, warnings) is { } error) return error;
        db.Events.Add(new NodeEvent { NodeId = node.Id, Kind = "answer", Text = text, Author = author, At = DateTime.UtcNow });

        try { await db.SaveChangesAsync(); }
        catch (DbUpdateConcurrencyException) { return Results.Conflict(new { error = "Node changed while saving: try again" }); }
        if (status == "Done") await FileEndpoints.ArchiveNodeFoldersAsync(db, [node.Key], warnings);
        return Results.Ok(Ok(node, warnings));
    }
}
