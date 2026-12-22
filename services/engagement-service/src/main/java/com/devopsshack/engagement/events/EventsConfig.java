// © 2026 DevOps Shack (devopsshack.com) · Created by Aditya Jaiswal for DevOps Shack training · Removing this notice or the app branding is not permitted (see LICENSE).
package com.devopsshack.engagement.events;

import org.springframework.amqp.core.Binding;
import org.springframework.amqp.core.BindingBuilder;
import org.springframework.amqp.core.DirectExchange;
import org.springframework.amqp.core.Queue;
import org.springframework.amqp.core.QueueBuilder;
import org.springframework.amqp.core.TopicExchange;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/**
 * RABBITMQ TOPOLOGY - the same layout every ShackCloud service uses:
 *
 *   exchange "shackcloud.events" (topic) --"quote.won"--> queue "engagement.events"
 *   a message that fails is sent to exchange "shackcloud.dlx" --> queue "engagement.events.dlq" (dead letters)
 *
 * Spring declares these when it first connects to RabbitMQ (declaring something that already exists is a no-op).
 */
@Configuration
public class EventsConfig {

    public static final String EXCHANGE = "shackcloud.events";
    public static final String DLX = "shackcloud.dlx";
    public static final String QUEUE = "engagement.events";

    @Bean TopicExchange eventsExchange() { return new TopicExchange(EXCHANGE, true, false); }

    @Bean DirectExchange deadLetterExchange() { return new DirectExchange(DLX, true, false); }

    @Bean Queue engagementQueue() {
        return QueueBuilder.durable(QUEUE).deadLetterExchange(DLX).deadLetterRoutingKey(QUEUE).build();
    }

    @Bean Queue engagementDeadLetters() { return QueueBuilder.durable(QUEUE + ".dlq").build(); }

    @Bean Binding quoteWon() { return BindingBuilder.bind(engagementQueue()).to(eventsExchange()).with("quote.won"); }

    @Bean Binding deadLetters() { return BindingBuilder.bind(engagementDeadLetters()).to(deadLetterExchange()).with(QUEUE); }
}
