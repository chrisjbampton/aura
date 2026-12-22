namespace Aura.Api.Endpoints;

/// <summary>The headers for every HTML file served from a folder of the user's: an agent may have written it.</summary>
public static class SandboxedHtml
{
    /// <summary>
    /// 'sandbox' without allow-same-origin gives the page an origin of its own, even when opened straight in a tab, and
    /// it may load and contact nothing: everything it needs is inline.
    /// </summary>
    const string Policy =
        "sandbox allow-scripts allow-popups allow-downloads; default-src 'none'; script-src 'unsafe-inline'; " +
        "style-src 'unsafe-inline'; img-src data: blob:; media-src data: blob:; font-src data:; connect-src 'none'; " +
        "frame-src 'none'; form-action 'none'; base-uri 'none'";

    public static void Protect(HttpResponse response)
    {
        response.Headers.ContentSecurityPolicy = Policy;
        response.Headers.XContentTypeOptions = "nosniff";
        response.Headers["Referrer-Policy"] = "no-referrer";
    }
}
