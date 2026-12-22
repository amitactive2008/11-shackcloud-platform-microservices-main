// © 2026 DevOps Shack (devopsshack.com) · Created by Aditya Jaiswal for DevOps Shack training · Removing this notice or the app branding is not permitted (see LICENSE).
// =====================================================================
//  events.js = how this service talks to OTHER services: through RabbitMQ.
//  Services never call each other's databases. They publish EVENTS
//  ("a quote was won") to one TOPIC EXCHANGE, and every service that cares
//  has its own QUEUE bound to the event types it wants.
//
//     publisher ──▶ exchange "shackcloud.events" ──(routing key = event type)──▶ queue of each subscriber
//
//  A message that a service cannot process goes to its DEAD-LETTER queue
//  (<queue>.dlq) instead of being lost or retried forever.
// =====================================================================
import amqp from 'amqplib';
import { randomUUID } from 'node:crypto';

const URL = process.env.RABBITMQ_URL || 'amqp://shack:shack123@localhost:5672';
export const EXCHANGE = 'shackcloud.events';
const DLX = 'shackcloud.dlx';

let channel = null;
let ready = false;
export const eventsReady = () => ready;

async function declareQueue(ch, queue, bindings) {
  await ch.assertExchange(DLX, 'direct', { durable: true });
  await ch.assertQueue(`${queue}.dlq`, { durable: true });
  await ch.bindQueue(`${queue}.dlq`, DLX, queue);
  await ch.assertQueue(queue, { durable: true, arguments: { 'x-dead-letter-exchange': DLX, 'x-dead-letter-routing-key': queue } });
  for (const key of bindings) await ch.bindQueue(queue, EXCHANGE, key);
}

/**
 * Connects to RabbitMQ in the background and reconnects every 3 s if the broker goes away.
 * consumer = { queue, bindings: ['quote.won', ...], onEvent: async (event) => {...} }  (optional)
 */
export function startEvents(serviceName, consumer) {
  const connect = async () => {
    try {
      const conn = await amqp.connect(URL, { clientProperties: { connection_name: serviceName } });
      conn.on('error', () => {});
      conn.on('close', () => {
        ready = false; channel = null;
        console.error(`[events] RabbitMQ connection lost - reconnecting in 3 s`);
        setTimeout(connect, 3000);
      });
      const ch = await conn.createConfirmChannel();   // confirm channel: the broker ACKs every publish
      await ch.assertExchange(EXCHANGE, 'topic', { durable: true });
      if (consumer) {
        await declareQueue(ch, consumer.queue, consumer.bindings);
        await ch.prefetch(10);
        await ch.consume(consumer.queue, async (msg) => {
          if (!msg) return;
          let event;
          try {
            event = JSON.parse(msg.content.toString());
            await consumer.onEvent(event);
            ch.ack(msg);
          } catch (err) {
            console.error(`[events] could not process ${event?.type || 'message'} ${event?.id || ''}: ${err.message} -> ${consumer.queue}.dlq`);
            ch.nack(msg, false, false);   // false = do not requeue -> goes to the dead-letter queue
          }
        });
        console.log(`[events] consuming ${consumer.queue} <- ${consumer.bindings.join(', ')}`);
      }
      channel = ch;
      ready = true;
      console.log(`[events] connected to RabbitMQ as ${serviceName}`);
    } catch (err) {
      ready = false;
      console.error(`[events] RabbitMQ not reachable (${err.message}) - retrying in 3 s`);
      setTimeout(connect, 3000);
    }
  };
  connect();
}

/** Publish one event and wait until RabbitMQ confirms it is stored. Throws if the broker is down. */
export async function publish(source, type, data) {
  if (!ready || !channel) throw Object.assign(new Error('Event bus (RabbitMQ) is not reachable'), { status: 503 });
  const event = { id: randomUUID(), type, source, occurredAt: new Date().toISOString(), data };
  channel.publish(EXCHANGE, type, Buffer.from(JSON.stringify(event)), {
    persistent: true, contentType: 'application/json', messageId: event.id, type,
  });
  await channel.waitForConfirms();
  console.log(`[events] published ${type} ${event.id}`);
  return event;
}
