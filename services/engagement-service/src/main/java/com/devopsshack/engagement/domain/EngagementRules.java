// © 2026 DevOps Shack (devopsshack.com) · Created by Aditya Jaiswal for DevOps Shack training · Removing this notice or the app branding is not permitted (see LICENSE).
package com.devopsshack.engagement.domain;

import java.util.Map;

/**
 * BUSINESS RULES (pure Java, no Spring, no database) - unit tested in EngagementRulesTest.
 */
public final class EngagementRules {

    private EngagementRules() { }

    /** ENG-2026-106 -> ENG-2026-107. A new year starts again at 101. */
    public static String nextEngagementId(String lastId, int year) {
        String prefix = "ENG-" + year + "-";
        if (lastId == null || !lastId.startsWith(prefix)) {
            return prefix + "101";
        }
        return prefix + (Integer.parseInt(lastId.substring(prefix.length())) + 1);
    }

    /** CL-006 -> CL-007 (always three digits). */
    public static String nextClientCode(String lastCode) {
        int next = lastCode == null ? 1 : Integer.parseInt(lastCode.substring(3)) + 1;
        return String.format("CL-%03d", next);
    }

    /** Monthly service fee we expect from a won deal: the quote total spread over 12 months, in whole rupees. */
    public static long monthlyValue(double quoteTotal) {
        return Math.round(quoteTotal / 12.0);
    }

    /** A quote.won event must carry these fields, otherwise it goes to the dead-letter queue. */
    public static void validateQuoteWon(Map<String, Object> data) {
        for (String field : new String[] {"quoteNumber", "prospect", "contactName", "email", "opportunity", "total"}) {
            Object value = data == null ? null : data.get(field);
            if (value == null || value.toString().isBlank()) {
                throw new IllegalArgumentException("quote.won event is missing '" + field + "'");
            }
        }
    }
}
