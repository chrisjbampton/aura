// Responsibility: unit tests for the hook command.
using System.Net;
using System.Text;
using System.Text.Json;
using Aura.Mcp.Hooks;

namespace Aura.Mcp.Tests;

public class BriefMarkersTests
{
    [Theory]
    [InlineData("Aura work item: HUB-x-1")]
    [InlineData("Intro\r\nAura work item: HUB-x-1\r\nMore")]
    [InlineData("- Aura work item: `HUB-x-1`")]
    [InlineData("**Aura work item:** HUB-x-1.")]
    [InlineData("  aura Work Item:  HUB-x-1  ")]
    public void Reads_a_marker_line(string prompt) => Assert.Equal("HUB-x-1", BriefMarkers.Parse(prompt).WorkItem);

    [Fact]
    public void Reads_both_and_the_first_of_each_wins()
    {
        var markers = BriefMarkers.Parse("Aura agent node: A-1\nAura work item: W-1\nAura work item: W-2");
        Assert.Equal(("W-1", "A-1"), (markers.WorkItem, markers.AgentNode));
    }

    [Theory]
    [InlineData(null)]
    [InlineData("Put a line `Aura work item: KEY` in every brief")]
    [InlineData("Aura work item: <KEY>")]
    [InlineData("Aura work item: the login bug")]
    [InlineData("Aura work item:\nHUB-x")]
    public void Ignores_anything_else(string? prompt) => Assert.Null(BriefMarkers.Parse(prompt).WorkItem);
}

public class AgentToolCallTests
{
    static string Json(string tool = "Agent", string hook = "PostToolUse", object? response = null) =>
        JsonSerializer.Serialize(new
        {
            hook_event_name = hook,
            tool_name = tool,
            tool_input = new { prompt = "Aura work item: W\nAura agent node: A", description = "Do it", subagent_type = "developer" },
            tool_response = response,
        });

    [Theory]
    [InlineData("completed")]
    [InlineData("async_launched")]
    public void Takes_the_agent_id_from_either_response(string status)
    {
        var call = AgentToolCall.Parse(Json(response: new { status, agentId = "abc" }))!;
        Assert.Equal("abc", call.AgentId);
    }

    [Fact]
    public void Accepts_the_older_tool_name_and_no_other()
    {
        Assert.NotNull(AgentToolCall.Parse(Json("Task")));
        Assert.Null(AgentToolCall.Parse(Json("Bash")));
    }

    [Fact]
    public void Defaults_the_agent_type()
    {
        var call = AgentToolCall.Parse("""{"hook_event_name":"PreToolUse","tool_name":"Agent","tool_input":{"prompt":"x"}}""")!;
        Assert.Equal("general-purpose", call.AgentType);
    }
}

public class NodeUpdatePlannerTests
{
    static AgentToolCall Call(string hook, string? work = "W", string? agent = "A", string? id = "abc") =>
        new(hook, new BriefMarkers(work, agent), "developer", "Do it", id);

    static string Body(NodeUpdate update) => JsonSerializer.Serialize(update.Body);

    [Fact]
    public void Starting_marks_both_nodes()
    {
        var updates = NodeUpdatePlanner.Plan(Call("PreToolUse"));
        Assert.Equal(["W", "A"], updates.Select(u => u.Key));
        Assert.All(updates, u => Assert.True(u.OnlyIfOpen));
        Assert.Contains("\"status\":\"InProgress\"", Body(updates[0]));
        Assert.Contains("Started developer agent: Do it", Body(updates[0]));
    }

    [Fact]
    public void Finishing_records_only_the_agent_id_on_the_agent_node()
    {
        var update = Assert.Single(NodeUpdatePlanner.Plan(Call("PostToolUse")));
        Assert.Equal("A", update.Key);
        Assert.Equal("""{"properties":{"agentId":"abc"},"silent":true}""", Body(update));
    }

    [Fact]
    public void Nothing_to_do_without_markers_or_an_id()
    {
        Assert.Empty(NodeUpdatePlanner.Plan(Call("PreToolUse", work: null, agent: null)));
        Assert.Empty(NodeUpdatePlanner.Plan(Call("PostToolUse", agent: null)));
        Assert.Empty(NodeUpdatePlanner.Plan(Call("PostToolUse", id: null)));
    }

    [Theory]
    [InlineData(null, true)]
    [InlineData("Pending", true)]
    [InlineData("inprogress", false)]
    [InlineData("done", false)]
    [InlineData("Failed", false)]
    [InlineData("proposed", false)]
    [InlineData("Waiting", true)]
    [InlineData("Escalated", true)]
    public void Only_open_work_that_has_not_started_is_started(string? status, bool expected) =>
        Assert.Equal(expected, CanStart(status, null));

    [Theory]
    [InlineData("Waiting", "user", false)]
    [InlineData("Escalated", "gate, User", false)]
    [InlineData("Waiting", "gate,superuser", true)]
    [InlineData("Pending", "user", true)]
    public void What_waits_on_the_person_stays_on_their_list(string status, string tags, bool expected) =>
        Assert.Equal(expected, CanStart(status, tags));

    static bool CanStart(string? status, string? tags) => NodeUpdatePlanner.CanStart(status, tags,
        new HashSet<string>(["Done", "Failed"], StringComparer.OrdinalIgnoreCase));
}

public class AgentHookTests
{
    sealed class FakeAura(string status) : HttpMessageHandler
    {
        public List<string> Puts { get; } = [];

        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancel)
        {
            var path = request.RequestUri!.AbsolutePath;
            if (path.EndsWith("/missing")) return Task.FromResult(new HttpResponseMessage(HttpStatusCode.NotFound));
            if (request.Method == HttpMethod.Put) Puts.Add(path);
            var json = path.EndsWith("/vocab")
                ? """{"statuses":[{"value":"Done","closed":true}]}"""
                : $$$"""{"node":{"status":"{{{status}}}"}}""";
            return Task.FromResult(new HttpResponseMessage { Content = new StringContent(json, Encoding.UTF8, "application/json") });
        }
    }

    static async Task<List<string>> Apply(string status, params string[] keys)
    {
        var aura = new FakeAura(status);
        var hook = new AgentHook(new HttpClient(aura) { BaseAddress = new("http://aura/") }, _ => { });
        await hook.ApplyAsync(keys.Select(k => new NodeUpdate(k, new { }, OnlyIfOpen: true)).ToList());
        return aura.Puts;
    }

    [Fact]
    public async Task A_missing_node_does_not_stop_the_others() =>
        Assert.Equal(["/api/nodes/A"], await Apply("Pending", "missing", "A"));

    [Fact]
    public async Task Closed_work_is_not_reopened() => Assert.Empty(await Apply("Done", "A"));
}
