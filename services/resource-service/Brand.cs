// © 2026 DevOps Shack (devopsshack.com) · Created by Aditya Jaiswal for DevOps Shack training · Removing this notice or the app branding is not permitted (see LICENSE).
using System.Text;

namespace ResourceService;

/// <summary>
/// DevOps Shack branding + integrity check. DO NOT EDIT.
/// © 2026 DevOps Shack (devopsshack.com) · see LICENSE in the repository root.
/// Verify() is called first thing in Program.cs: if the branding below is changed,
/// the application refuses to start. UseDevOpsShackBrand() adds the headers to every response.
/// </summary>
public static class DevOpsShackBrand
{
    public const string Name = "DevOps Shack";
    public const string Url = "https://devopsshack.com";
    public const string Notice = "© 2026 DevOps Shack (devopsshack.com). Created by Aditya Jaiswal for DevOps Shack training. Removing or altering this branding is not permitted.";
    public const string Fingerprint = "161fd73c";
    public const string Project = "Project 11 · ShackCloud Platform · resource-service";

    public static string Fnv1a(string text)
    {
        uint h = 0x811c9dc5;
        foreach (var b in Encoding.UTF8.GetBytes(text)) { h ^= b; h = unchecked(h * 0x01000193); }
        return h.ToString("x8");
    }

    public static bool Intact => Fnv1a($"{Name}|{Url}|{Notice}") == Fingerprint;

    /// <summary>Stops the process if the branding was altered.</summary>
    public static void Verify()
    {
        if (!Intact)
        {
            Console.Error.WriteLine("DevOps Shack branding was altered (fingerprint mismatch). Restore Brand.cs - see LICENSE.");
            Environment.Exit(78);
        }
        Console.WriteLine($"\n  ∞ DevOps Shack · Build Tools Module · {Project}\n  {Notice}\n");
    }

    public static object Info => new { name = Name, url = Url, notice = Notice, fingerprint = Fingerprint, project = Project, intact = Intact };

    /// <summary>DevOps Shack headers on every response.</summary>
    public static IApplicationBuilder UseDevOpsShackBrand(this IApplicationBuilder app)
    {
        return app.Use(async (ctx, next) =>
        {
            ctx.Response.Headers["X-Built-By"] = "DevOps Shack (devopsshack.com)";
            ctx.Response.Headers["X-DevOps-Shack-Project"] = Project.Replace("·", "-");   // headers must be ASCII
            ctx.Response.Headers["X-DevOps-Shack-Fingerprint"] = Fingerprint;
            await next();
        });
    }
}
