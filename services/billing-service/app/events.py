# © 2026 DevOps Shack (devopsshack.com) · Created by Aditya Jaiswal for DevOps Shack training · Removing this notice or the app branding is not permitted (see LICENSE).
"""How this service talks to OTHER services: through RabbitMQ.

Services never read each other's databases. They publish EVENTS ("a resource was provisioned")
to one TOPIC EXCHANGE, and every service that cares has its own QUEUE bound to the event types
it wants:

    publisher --> exchange "shackcloud.events" --(routing key = event type)--> queue of each subscriber

A message that cannot be processed goes to the queue's DEAD-LETTER queue (<queue>.dlq).
pika connections are not thread-safe, so:
  * publish() opens a short connection per event (simple and safe for this load)
  * start_consumer() runs its own connection in a background thread and reconnects on its own
"""
import json
import os
import threading
import time
import uuid
from datetime import datetime, timezone

import pika

RABBITMQ_URL = os.getenv("RABBITMQ_URL", "amqp://shack:shack123@localhost:5672")
EXCHANGE = "shackcloud.events"
DLX = "shackcloud.dlx"
state = {"consumer_connected": False}


def _params():
    p = pika.URLParameters(RABBITMQ_URL)
    p.connection_attempts = 1
    p.socket_timeout = 3
    p.heartbeat = 30
    return p


def declare_queue(ch, queue, bindings):
    ch.exchange_declare(EXCHANGE, exchange_type="topic", durable=True)
    ch.exchange_declare(DLX, exchange_type="direct", durable=True)
    ch.queue_declare(f"{queue}.dlq", durable=True)
    ch.queue_bind(f"{queue}.dlq", DLX, routing_key=queue)
    ch.queue_declare(queue, durable=True, arguments={"x-dead-letter-exchange": DLX, "x-dead-letter-routing-key": queue})
    for key in bindings:
        ch.queue_bind(queue, EXCHANGE, routing_key=key)


def make_event(source, event_type, data):
    return {"id": str(uuid.uuid4()), "type": event_type, "source": source,
            "occurredAt": datetime.now(timezone.utc).isoformat(), "data": data}


def publish(source, event_type, data, routing_key=None, exchange=EXCHANGE):
    """Publish one event and wait for RabbitMQ to confirm it. Raises if the broker is down."""
    event = make_event(source, event_type, data)
    conn = pika.BlockingConnection(_params())
    try:
        ch = conn.channel()
        ch.confirm_delivery()
        if exchange:
            ch.exchange_declare(exchange, exchange_type="topic", durable=True)
        ch.basic_publish(exchange, routing_key or event_type, json.dumps(event, default=str).encode(),
                         pika.BasicProperties(content_type="application/json", delivery_mode=2, message_id=event["id"], type=event_type))
    finally:
        conn.close()
    print(f"[events] published {event_type} {event['id']}")
    return event


def broker_up():
    try:
        pika.BlockingConnection(_params()).close()
        return True
    except Exception:  # noqa: BLE001
        return False


def start_consumer(service, queue, bindings, on_event, declare=None):
    """Consume events in a background thread. on_event(event) raising -> message goes to <queue>.dlq."""
    def run():
        while True:
            try:
                conn = pika.BlockingConnection(_params())
                ch = conn.channel()
                (declare or declare_queue)(ch, queue, bindings)
                ch.basic_qos(prefetch_count=10)

                def handle(channel, method, _props, body):
                    event = {}
                    try:
                        event = json.loads(body)
                        on_event(event)
                        channel.basic_ack(method.delivery_tag)
                    except Exception as exc:  # noqa: BLE001
                        print(f"[events] could not process {event.get('type', 'message')} {event.get('id', '')}: {exc} -> {queue}.dlq")
                        channel.basic_nack(method.delivery_tag, requeue=False)

                ch.basic_consume(queue, handle)
                state["consumer_connected"] = True
                print(f"[events] {service} consuming {queue} <- {', '.join(bindings)}")
                ch.start_consuming()
            except Exception as exc:  # noqa: BLE001
                state["consumer_connected"] = False
                print(f"[events] RabbitMQ not reachable ({exc.__class__.__name__}) - retrying in 3 s")
                time.sleep(3)

    threading.Thread(target=run, name=f"{queue}-consumer", daemon=True).start()
