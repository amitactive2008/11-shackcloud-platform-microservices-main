// © 2026 DevOps Shack (devopsshack.com) · Created by Aditya Jaiswal for DevOps Shack training · Removing this notice or the app branding is not permitted (see LICENSE).
using System.Text;
using System.Text.Json;
using MongoDB.Bson;
using MongoDB.Driver;
using RabbitMQ.Client;
using RabbitMQ.Client.Events;

namespace ResourceService;

/// <summary>
/// CONSUMER (runs in the background inside the web app): resource.provisioned -> one document in MongoDB.
///
///   exchange "shackcloud.events" --"resource.provisioned"--> queue "resource.events"
///   a message that fails is rejected -> "shackcloud.dlx" -> queue "resource.events.dlq"
///
/// Upsert by resource name, so the same event delivered twice still gives ONE document.
/// If RabbitMQ is down it retries every 3 seconds; the HTTP API keeps working meanwhile.
/// </summary>
public class EventConsumer : BackgroundService
{
    public const string Exchange = "shackcloud.events";
    public const string Dlx = "shackcloud.dlx";
    public const string Queue = "resource.events";
    public static volatile bool Connected;

    private readonly IMongoCollection<BsonDocument> _resources;
    private readonly IConfiguration _config;
    private readonly ILogger<EventConsumer> _log;

    public EventConsumer(IMongoCollection<BsonDocument> resources, IConfiguration config, ILogger<EventConsumer> log)
    {
        _resources = resources;
        _config = config;
        _log = log;
    }

    protected override async Task ExecuteAsync(CancellationToken stop)
    {
        await Task.Yield();   // don't hold up the web server's start-up while we connect
        var factory = new ConnectionFactory { Uri = new Uri(_config["RabbitMQ:Url"] ?? "amqp://shack:shack123@localhost:5672"), RequestedConnectionTimeout = TimeSpan.FromSeconds(3) };
        while (!stop.IsCancellationRequested)
        {
            try
            {
                using var connection = factory.CreateConnection("resource-service");
                using var channel = connection.CreateModel();
                channel.ExchangeDeclare(Exchange, ExchangeType.Topic, durable: true);
                channel.ExchangeDeclare(Dlx, ExchangeType.Direct, durable: true);
                channel.QueueDeclare(Queue + ".dlq", durable: true, exclusive: false, autoDelete: false);
                channel.QueueBind(Queue + ".dlq", Dlx, Queue);
                channel.QueueDeclare(Queue, durable: true, exclusive: false, autoDelete: false, arguments: new Dictionary<string, object>
                {
                    ["x-dead-letter-exchange"] = Dlx,
                    ["x-dead-letter-routing-key"] = Queue,
                });
                channel.QueueBind(Queue, Exchange, "resource.provisioned");
                channel.BasicQos(0, 1, false);

                var consumer = new EventingBasicConsumer(channel);
                consumer.Received += (_, ea) =>
                {
                    try
                    {
                        Handle(Encoding.UTF8.GetString(ea.Body.ToArray()));
                        channel.BasicAck(ea.DeliveryTag, false);
                    }
                    catch (Exception ex)
                    {
                        _log.LogError("[events] could not handle message, sending it to {Dlq}: {Msg}", Queue + ".dlq", ex.Message);
                        channel.BasicNack(ea.DeliveryTag, false, requeue: false);
                    }
                };
                channel.BasicConsume(Queue, autoAck: false, consumer);
                Connected = true;
                _log.LogInformation("[events] consuming resource.provisioned from queue {Queue}", Queue);
                while (!stop.IsCancellationRequested && connection.IsOpen)
                    await Task.Delay(1000, stop);
            }
            catch (OperationCanceledException) { break; }
            catch (Exception ex)
            {
                _log.LogWarning("[events] RabbitMQ not reachable ({Type}) - retrying in 3 s", ex.GetType().Name);
            }
            Connected = false;
            try { await Task.Delay(3000, stop); } catch (OperationCanceledException) { break; }
        }
        Connected = false;
    }

    private void Handle(string json)
    {
        using var parsed = JsonDocument.Parse(json);
        var root = parsed.RootElement;
        if (root.GetProperty("type").GetString() != "resource.provisioned") return;
        var dataJson = root.GetProperty("data").GetRawText();
        var data = JsonSerializer.Deserialize<Dictionary<string, object?>>(dataJson)!;
        Inventory.Validate(data);

        var doc = BsonDocument.Parse(dataJson);
        doc["criticality"] = Inventory.Criticality(doc["environment"].AsString);
        doc["status"] = "RUNNING";
        doc["eventId"] = root.GetProperty("id").GetString();
        doc["provisionedAt"] = root.GetProperty("occurredAt").GetString();
        _resources.ReplaceOne(Builders<BsonDocument>.Filter.Eq("name", doc["name"].AsString), doc, new ReplaceOptions { IsUpsert = true });
        _log.LogInformation("[events] {Name} ({Type}) recorded for {Client}", doc["name"], doc["type"], doc["clientCode"]);
    }
}
