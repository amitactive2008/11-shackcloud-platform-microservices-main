// © 2026 DevOps Shack (devopsshack.com) · Created by Aditya Jaiswal for DevOps Shack training · Removing this notice or the app branding is not permitted (see LICENSE).
namespace ResourceService;

/// <summary>
/// BUSINESS RULES (pure C#, no MongoDB, no RabbitMQ) - unit tested in tests/ResourceService.Tests.
/// </summary>
public static class Inventory
{
    public static readonly string[] Types = { "VM", "K8S_NAMESPACE", "DATABASE" };

    /// <summary>A resource.provisioned event must carry these fields, otherwise it goes to the dead-letter queue.</summary>
    public static void Validate(IDictionary<string, object?> data)
    {
        foreach (var field in new[] { "name", "type", "clientCode", "environment", "jobNumber" })
        {
            if (!data.TryGetValue(field, out var v) || v is null || string.IsNullOrWhiteSpace(v.ToString()))
                throw new ArgumentException($"resource.provisioned event is missing '{field}'");
        }
        if (!Types.Contains(data["type"]!.ToString()))
            throw new ArgumentException($"Unknown resource type '{data["type"]}'");
    }

    /// <summary>prod resources are critical, staging high, everything else normal.</summary>
    public static string Criticality(string environment) => environment switch
    {
        "prod" => "CRITICAL",
        "staging" => "HIGH",
        _ => "NORMAL",
    };

    public record Item(string ClientCode, string Type, string Environment, int Vcpu);

    public record ClientSummary(string ClientCode, int Resources, int Vcpu, int Prod, Dictionary<string, int> ByType);

    /// <summary>Totals per client: how many resources and vCPUs.</summary>
    public static List<ClientSummary> SummaryByClient(IEnumerable<Item> items) =>
        items.GroupBy(i => i.ClientCode)
             .OrderBy(g => g.Key)
             .Select(g => new ClientSummary(
                 g.Key,
                 g.Count(),
                 g.Sum(i => i.Vcpu),
                 g.Count(i => i.Environment == "prod"),
                 Types.ToDictionary(t => t, t => g.Count(i => i.Type == t))))
             .ToList();
}
