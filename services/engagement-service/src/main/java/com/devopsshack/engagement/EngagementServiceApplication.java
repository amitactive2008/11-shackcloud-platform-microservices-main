// © 2026 DevOps Shack (devopsshack.com) · Created by Aditya Jaiswal for DevOps Shack training · Removing this notice or the app branding is not permitted (see LICENSE).
package com.devopsshack.engagement;

import com.devopsshack.engagement.brand.DevOpsShackBrand;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;

/**
 * engagement-service (port 9003) - ENTRY POINT.
 *
 * Owns: clients and engagements (MySQL database "engagements").
 * CONSUMES  quote.won          -> becomes a client + a new engagement
 * PUBLISHES engagement.created -> provisioning-service (adds the client), billing-service (opens an account),
 *                                 notification-service (welcome email)
 */
@SpringBootApplication
public class EngagementServiceApplication {
    public static void main(String[] args) {
        DevOpsShackBrand.verify();   // DevOps Shack branding check - do not remove (see LICENSE)
        SpringApplication.run(EngagementServiceApplication.class, args);
    }
}
