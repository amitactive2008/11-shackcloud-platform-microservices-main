# © 2026 DevOps Shack (devopsshack.com) · Created by Aditya Jaiswal for DevOps Shack training · Removing this notice or the app branding is not permitted (see LICENSE).
"""How this service hears about the rest of the platform: through RabbitMQ.

Every service publishes its EVENTS to one TOPIC EXCHANGE, "shackcloud.events". This service binds
its own queue, "notification.events", with the key "#", which means EVERY event type.
A message that cannot be processed goes to the dead-letter queue "notification.events.dlq".
The consumer runs in a background thread and reconnects by itself if RabbitMQ goes away.
"""
import json
import threading
import time

import pika

from .config import RABBITMQ_URL

EXCHANGE = "shackcloud.events"
DLX = "shackcloud.dlx"
QUEUE = "notification.events"
state = {"connected": False}


def _params():
    p = pika.URLParameters(RABBITMQ_URL)
    p.connection_attempts = 1
    p.socket_timeout = 3
    p.heartbeat = 30
    return p


def declare_queue(ch):
    ch.exchange_declare(EXCHANGE, exchange_type="topic", durable=True)
    ch.exchange_declare(DLX, exchange_type="direct", durable=True)
    ch.queue_declare(f"{QUEUE}.dlq", durable=True)
    ch.queue_bind(f"{QUEUE}.dlq", DLX, routing_key=QUEUE)
    ch.queue_declare(QUEUE, durable=True, arguments={"x-dead-letter-exchange": DLX, "x-dead-letter-routing-key": QUEUE})
    ch.queue_bind(QUEUE, EXCHANGE, routing_key="#")   # "#" = every event


def start_consumer(on_event):
    """Consume every event in a background thread. on_event(event) raising -> the message goes to the .dlq."""
    def run():
        while True:
            try:
                conn = pika.BlockingConnection(_params())
                ch = conn.channel()
                declare_queue(ch)
                ch.basic_qos(prefetch_count=1)

                def handle(channel, method, _props, body):
                    try:
                        event = json.loads(body)
                        if not isinstance(event, dict) or not event.get("type"):
                            raise ValueError("not a platform event")
                        on_event(event)
                        channel.basic_ack(method.delivery_tag)
                    except Exception as exc:  # noqa: BLE001
                        print(f"[events] bad message sent to {QUEUE}.dlq: {exc}")
                        channel.basic_nack(method.delivery_tag, requeue=False)

                ch.basic_consume(QUEUE, handle)
                state["connected"] = True
                print(f"[events] consuming every event from queue {QUEUE}")
                ch.start_consuming()
            except Exception as exc:  # noqa: BLE001
                state["connected"] = False
                print(f"[events] RabbitMQ not reachable ({exc.__class__.__name__}) - retrying in 3 s")
                time.sleep(3)

    threading.Thread(target=run, name=f"{QUEUE}-consumer", daemon=True).start()
