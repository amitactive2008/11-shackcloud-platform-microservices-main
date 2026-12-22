// © 2026 DevOps Shack (devopsshack.com) · Created by Aditya Jaiswal for DevOps Shack training · Removing this notice or the app branding is not permitted (see LICENSE).
package com.devopsshack.engagement.events;

import com.devopsshack.engagement.domain.EngagementRules;
import com.devopsshack.engagement.store.EngagementStore;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.amqp.core.Message;
import org.springframework.amqp.rabbit.annotation.RabbitListener;
import org.springframework.stereotype.Component;

import java.util.Map;

/**
 * CONSUMER: quote.won -> client + engagement -> publish engagement.created.
 *
 * If this method throws, the message is rejected WITHOUT requeue (see application.properties)
 * and RabbitMQ moves it to "engagement.events.dlq" so one bad message cannot block the queue.
 * The same quote is never turned into two engagements (quoteState check + UNIQUE quote_number).
 * The engagement is saved FIRST and marked event_sent=FALSE; it flips to TRUE only after engagement.created
 * is published. If RabbitMQ drops in between, the redelivered quote.won publishes the missing event.
 */
@Component
public class QuoteWonListener {

    private final EngagementStore store;
    private final EventPublisher publisher;
    private final ObjectMapper json;

    public QuoteWonListener(EngagementStore store, EventPublisher publisher, ObjectMapper json) {
        this.store = store;
        this.publisher = publisher;
        this.json = json;
    }

    @RabbitListener(queues = EventsConfig.QUEUE)
    public void onEvent(Message message) throws Exception {
        Map<String, Object> event = json.readValue(EventPublisher.text(message), new TypeReference<>() { });
        if (!"quote.won".equals(event.get("type"))) {
            return;
        }
        @SuppressWarnings("unchecked")
        Map<String, Object> data = (Map<String, Object>) event.get("data");
        EngagementRules.validateQuoteWon(data);
        String quoteNumber = data.get("quoteNumber").toString();
        String state = store.quoteState(quoteNumber);
        if ("DONE".equals(state)) {
            System.out.println("[events] " + quoteNumber + " already has an engagement - skipping duplicate");
            return;
        }
        Map<String, Object> created = "NEW".equals(state) ? store.createFromWonQuote(data) : store.payloadFor(quoteNumber);
        System.out.println("[events] quote.won " + quoteNumber + " -> " + created.get("engagementId") + " for " + created.get("clientCode"));
        publisher.publish("engagement.created", created);
        store.markEventSent(quoteNumber);
    }
}
