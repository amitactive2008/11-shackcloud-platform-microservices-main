// © 2026 DevOps Shack (devopsshack.com) · Created by Aditya Jaiswal for DevOps Shack training · Removing this notice or the app branding is not permitted (see LICENSE).
// UNIT TESTS for the inventory rules (Inventory.cs). No MongoDB, no RabbitMQ.
using ResourceService;
using Xunit;

public class InventoryTests
{
    private static Dictionary<string, object?> Event() => new()
    {
        ["name"] = "vm-c007-qa-3003-01", ["type"] = "VM", ["clientCode"] = "CL-007", ["environment"] = "qa", ["jobNumber"] = "JOB-3003",
    };

    [Fact]
    public void ACompleteEventIsAccepted() => Inventory.Validate(Event());

    [Fact]
    public void AnEventWithoutANameIsRejected()
    {
        var e = Event();
        e.Remove("name");
        var ex = Assert.Throws<ArgumentException>(() => Inventory.Validate(e));
        Assert.Equal("resource.provisioned event is missing 'name'", ex.Message);
    }

    [Fact]
    public void AnUnknownResourceTypeIsRejected()
    {
        var e = Event();
        e["type"] = "MAINFRAME";
        Assert.Throws<ArgumentException>(() => Inventory.Validate(e));
    }

    [Theory]
    [InlineData("prod", "CRITICAL")]
    [InlineData("staging", "HIGH")]
    [InlineData("qa", "NORMAL")]
    [InlineData("dev", "NORMAL")]
    public void CriticalityFollowsTheEnvironment(string env, string expected) => Assert.Equal(expected, Inventory.Criticality(env));

    [Fact]
    public void SummaryAddsUpResourcesAndVcpuPerClient()
    {
        var items = new[]
        {
            new Inventory.Item("CL-004", "VM", "prod", 4), new Inventory.Item("CL-004", "VM", "prod", 4),
            new Inventory.Item("CL-001", "K8S_NAMESPACE", "prod", 8), new Inventory.Item("CL-004", "DATABASE", "qa", 2),
        };
        var summary = Inventory.SummaryByClient(items);
        Assert.Equal(2, summary.Count);
        var cl004 = summary[1];
        Assert.Equal("CL-004", cl004.ClientCode);
        Assert.Equal(3, cl004.Resources);
        Assert.Equal(10, cl004.Vcpu);
        Assert.Equal(2, cl004.Prod);
        Assert.Equal(1, cl004.ByType["DATABASE"]);
    }
}
