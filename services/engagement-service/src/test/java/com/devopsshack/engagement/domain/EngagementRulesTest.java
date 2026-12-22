// © 2026 DevOps Shack (devopsshack.com) · Created by Aditya Jaiswal for DevOps Shack training · Removing this notice or the app branding is not permitted (see LICENSE).
package com.devopsshack.engagement.domain;

import org.junit.jupiter.api.Test;

import java.util.HashMap;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertDoesNotThrow;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

/** UNIT TESTS for the business rules. No Spring, no MySQL, no RabbitMQ.   Run: mvn test */
class EngagementRulesTest {

    @Test
    void nextEngagementIdCountsUp() {
        assertEquals("ENG-2026-107", EngagementRules.nextEngagementId("ENG-2026-106", 2026));
    }

    @Test
    void aNewYearStartsAt101() {
        assertEquals("ENG-2027-101", EngagementRules.nextEngagementId("ENG-2026-140", 2027));
        assertEquals("ENG-2026-101", EngagementRules.nextEngagementId(null, 2026));
    }

    @Test
    void nextClientCodeKeepsThreeDigits() {
        assertEquals("CL-007", EngagementRules.nextClientCode("CL-006"));
        assertEquals("CL-010", EngagementRules.nextClientCode("CL-009"));
        assertEquals("CL-001", EngagementRules.nextClientCode(null));
    }

    @Test
    void monthlyValueIsTheQuoteSpreadOverAYear() {
        assertEquals(10000, EngagementRules.monthlyValue(120000));
    }

    @Test
    void aCompleteQuoteWonEventIsAccepted() {
        Map<String, Object> d = Map.of("quoteNumber", "QT-2026-2001", "prospect", "Kaveri Foods", "contactName", "Meera Iyer",
                "email", "meera@kaverifoods.example", "opportunity", "Cloud migration", "total", 512000);
        assertDoesNotThrow(() -> EngagementRules.validateQuoteWon(d));
    }

    @Test
    void anEventWithoutAnEmailIsRejected() {
        Map<String, Object> d = new HashMap<>(Map.of("quoteNumber", "QT-1", "prospect", "X", "contactName", "Y",
                "opportunity", "Z", "total", 1));
        IllegalArgumentException e = assertThrows(IllegalArgumentException.class, () -> EngagementRules.validateQuoteWon(d));
        assertEquals("quote.won event is missing 'email'", e.getMessage());
    }
}
