// © 2026 DevOps Shack (devopsshack.com) · Created by Aditya Jaiswal for DevOps Shack training · Removing this notice or the app branding is not permitted (see LICENSE).
// resource-service (port 9006) - ENTRY POINT:  dotnet run
//
// Owns: the resource INVENTORY - every VM, Kubernetes namespace and database the platform runs
// (MongoDB database "resources", collection "resources"). One flexible document per resource,
// because each resource type has different details - a good fit for a document database.
// CONSUMES  resource.provisioned  (from provisioning-worker)  - see EventConsumer.cs
using MongoDB.Bson;
using MongoDB.Bson.IO;
using MongoDB.Driver;
using ResourceService;

DevOpsShackBrand.Verify();   // refuses to start if the DevOps Shack branding was altered (see LICENSE)

var builder = WebApplication.CreateBuilder(args);
builder.WebHost.UseUrls($"http://0.0.0.0:{builder.Configuration["PORT"] ?? "9006"}");

// ---------- MongoDB (one MongoClient for the whole app = built-in connection pool) ----------
var mongoUrl = builder.Configuration["Mongo:ConnectionString"] ?? "mongodb://resource:resource123@localhost:27017/?authSource=admin";
var mongoSettings = MongoClientSettings.FromConnectionString(mongoUrl);
mongoSettings.ServerSelectionTimeout = TimeSpan.FromSeconds(3);
var db = new MongoClient(mongoSettings).GetDatabase(builder.Configuration["Mongo:Database"] ?? "resources");
var resources = db.GetCollection<BsonDocument>("resources");
builder.Services.AddSingleton(resources);
builder.Services.AddHostedService<EventConsumer>();

var app = builder.Build();
app.UseDevOpsShackBrand();   // DevOps Shack headers - do not remove (see LICENSE)
app.MapGet("/resources/brand", () => DevOpsShackBrand.Info);

// ---------- Seed (retry while MongoDB is starting) ----------
for (var attempt = 1; attempt <= 15; attempt++)
{
    try
    {
        resources.Indexes.CreateOne(new CreateIndexModel<BsonDocument>(Builders<BsonDocument>.IndexKeys.Ascending("name"), new CreateIndexOptions { Unique = true }));
        if (resources.CountDocuments(FilterDefinition<BsonDocument>.Empty) == 0)
        {
            var seed = new List<BsonDocument>();
            for (var i = 1; i <= 3; i++)
                seed.Add(new BsonDocument { { "name", $"vm-c004-prod-3001-{i:00}" }, { "type", "VM" }, { "clientCode", "CL-004" }, { "clientName", "Orbit Logistics" },
                    { "environment", "prod" }, { "vcpu", 4 }, { "jobNumber", "JOB-3001" }, { "details", new BsonDocument { { "size", "medium" }, { "os", "Ubuntu 24.04" } } },
                    { "criticality", "CRITICAL" }, { "status", "RUNNING" }, { "provisionedAt", DateTime.UtcNow.AddDays(-3).ToString("o") } });
            seed.Add(new BsonDocument { { "name", "checkout" }, { "type", "K8S_NAMESPACE" }, { "clientCode", "CL-001" }, { "clientName", "Zenith Retail Pvt Ltd" },
                { "environment", "prod" }, { "vcpu", 8 }, { "jobNumber", "JOB-3002" }, { "details", new BsonDocument { { "cpu_cores", 8 }, { "memory_gb", 16 } } },
                { "criticality", "CRITICAL" }, { "status", "RUNNING" }, { "provisionedAt", DateTime.UtcNow.AddDays(-3).ToString("o") } });
            resources.InsertMany(seed);
            app.Logger.LogInformation("Seeded {Count} resources", seed.Count);
        }
        break;
    }
    catch (Exception ex) when (attempt < 15)
    {
        app.Logger.LogWarning("MongoDB not ready (attempt {Attempt}/15): {Msg}", attempt, ex.Message);
        Thread.Sleep(2000);
    }
}

// BsonDocument -> plain JSON text (no MongoDB-specific "_id" / type wrappers)
var jsonSettings = new JsonWriterSettings { OutputMode = JsonOutputMode.RelaxedExtendedJson };
IResult Json(IEnumerable<BsonDocument> docs) => Results.Content("[" + string.Join(",", docs.Select(d => d.ToJson(jsonSettings))) + "]", "application/json");
var noId = Builders<BsonDocument>.Projection.Exclude("_id");

// ---------- Endpoints (the api-gateway forwards /api/resources/** here as /resources/**) ----------
app.MapGet("/resources", (string? client, string? type) =>
{
    var f = Builders<BsonDocument>.Filter.Empty;
    if (!string.IsNullOrEmpty(client)) f &= Builders<BsonDocument>.Filter.Eq("clientCode", client);
    if (!string.IsNullOrEmpty(type)) f &= Builders<BsonDocument>.Filter.Eq("type", type);
    return Json(resources.Find(f).Sort(Builders<BsonDocument>.Sort.Descending("provisionedAt")).Project(noId).ToList());
});

app.MapGet("/resources/summary", () =>
{
    var items = resources.Find(FilterDefinition<BsonDocument>.Empty).ToList()
        .Select(d => new Inventory.Item(d["clientCode"].AsString, d["type"].AsString, d["environment"].AsString, d["vcpu"].ToInt32()));
    return Results.Ok(Inventory.SummaryByClient(items));
});

app.MapGet("/resources/{name}", (string name) =>
{
    var doc = resources.Find(Builders<BsonDocument>.Filter.Eq("name", name)).Project(noId).FirstOrDefault();
    return doc is null ? Results.NotFound(new { error = "Resource not found" }) : Results.Content(doc.ToJson(jsonSettings), "application/json");
});

// Health: 200 while MongoDB is up (DEGRADED if RabbitMQ is down), 503 when MongoDB is down
app.MapGet("/resources/health", () =>
{
    var mongo = "UP";
    try { db.RunCommand<BsonDocument>(new BsonDocument("ping", 1)); } catch { mongo = "DOWN"; }
    var events = EventConsumer.Connected ? "UP" : "DOWN";
    var status = mongo == "UP" ? (events == "UP" ? "UP" : "DEGRADED") : "DOWN";
    return Results.Json(new { service = "resource-service", status, db = mongo, events }, statusCode: mongo == "UP" ? 200 : 503);
});

app.Run();
