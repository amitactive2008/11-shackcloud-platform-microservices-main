// © 2026 DevOps Shack (devopsshack.com) · Created by Aditya Jaiswal for DevOps Shack training · Removing this notice or the app branding is not permitted (see LICENSE).
package com.devopsshack.engagement.events;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.amqp.core.Message;
import org.springframework.amqp.core.MessageDeliveryMode;
import org.springframework.amqp.core.MessageProperties;
import org.springframework.amqp.rabbit.core.RabbitTemplate;
import org.springframework.stereotype.Component;

import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.UUID;

/** Publishes events in the platform's envelope: {id, type, source, occurredAt, data}. */
@Component
public class EventPublisher {

    private final RabbitTemplate rabbit;
    private final ObjectMapper json;

    public EventPublisher(RabbitTemplate rabbit, ObjectMapper json) {
        this.rabbit = rabbit;
        this.json = json;
    }

    public String publish(String type, Map<String, Object> data) throws Exception {
        Map<String, Object> event = new LinkedHashMap<>();
        event.put("id", UUID.randomUUID().toString());
        event.put("type", type);
        event.put("source", "engagement-service");
        event.put("occurredAt", Instant.now().toString());
        event.put("data", data);
        MessageProperties props = new MessageProperties();
        props.setContentType(MessageProperties.CONTENT_TYPE_JSON);
        props.setDeliveryMode(MessageDeliveryMode.PERSISTENT);
        props.setMessageId(event.get("id").toString());
        props.setType(type);
        rabbit.send(EventsConfig.EXCHANGE, type, new Message(json.writeValueAsBytes(event), props));
        System.out.println("[events] published " + type + " " + event.get("id"));
        return event.get("id").toString();
    }

    static String text(Message m) {
        return new String(m.getBody(), StandardCharsets.UTF_8);
    }
}
