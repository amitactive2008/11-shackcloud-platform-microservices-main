// © 2026 DevOps Shack (devopsshack.com) · Created by Aditya Jaiswal for DevOps Shack training · Removing this notice or the app branding is not permitted (see LICENSE).
package com.devopsshack.engagement.web;

import com.devopsshack.engagement.store.EngagementStore;
import org.springframework.amqp.rabbit.connection.ConnectionFactory;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RestController;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/** REST endpoints. The api-gateway forwards /api/engagements/** here as /engagements/**. */
@RestController
public class EngagementController {

    private final EngagementStore store;
    private final ConnectionFactory rabbit;

    public EngagementController(EngagementStore store, ConnectionFactory rabbit) {
        this.store = store;
        this.rabbit = rabbit;
    }

    @GetMapping("/engagements")
    public List<Map<String, Object>> engagements() {
        return store.engagements();
    }

    @GetMapping("/engagements/clients")
    public List<Map<String, Object>> clients() {
        return store.clients();
    }

    @GetMapping("/engagements/{id}")
    public ResponseEntity<?> engagement(@PathVariable String id) {
        return store.engagement(id).<ResponseEntity<?>>map(ResponseEntity::ok)
                .orElse(ResponseEntity.status(404).body(Map.of("error", "Engagement not found")));
    }

    /** Health: 200 while MySQL is up (DEGRADED if RabbitMQ is down), 503 when MySQL is down. */
    @GetMapping("/engagements/health")
    public ResponseEntity<Map<String, Object>> health() {
        boolean db = store.databaseUp();
        boolean mq;
        try (var c = rabbit.createConnection()) {
            mq = c.isOpen();
        } catch (RuntimeException e) {
            mq = false;
        }
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("service", "engagement-service");
        body.put("status", db && mq ? "UP" : db ? "DEGRADED" : "DOWN");
        body.put("db", db ? "UP" : "DOWN");
        body.put("events", mq ? "UP" : "DOWN");
        return ResponseEntity.status(db ? 200 : 503).body(body);
    }
}
