// © 2026 DevOps Shack (devopsshack.com) · Created by Aditya Jaiswal for DevOps Shack training · Removing this notice or the app branding is not permitted (see LICENSE).
package com.devopsshack.engagement.store;

import com.devopsshack.engagement.domain.EngagementRules;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Transactional;

import java.time.Year;
import java.util.List;
import java.util.Map;
import java.util.Optional;

/**
 * DATA ACCESS - plain SQL through JdbcTemplate against this service's OWN MySQL database.
 * Tables are created by src/main/resources/schema.sql and seeded by data.sql when the service starts.
 */
@Repository
public class EngagementStore {

    private final JdbcTemplate jdbc;

    public EngagementStore(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    public List<Map<String, Object>> engagements() {
        return jdbc.queryForList("""
                SELECT e.id, e.client_code AS clientCode, c.name AS clientName, e.title, e.status, e.monthly_value AS monthlyValue,
                       e.quote_number AS quoteNumber, e.account_owner AS accountOwner, e.started_on AS startedOn
                FROM engagements e JOIN clients c ON c.code = e.client_code ORDER BY e.id DESC""");
    }

    public Optional<Map<String, Object>> engagement(String id) {
        return engagements().stream().filter(e -> id.equals(e.get("id"))).findFirst();
    }

    public List<Map<String, Object>> clients() {
        return jdbc.queryForList("""
                SELECT c.code, c.name, c.contact_name AS contactName, c.email, c.industry, c.created_at AS createdAt,
                       (SELECT COUNT(*) FROM engagements e WHERE e.client_code = c.code) AS engagements
                FROM clients c ORDER BY c.code""");
    }

    /** "NEW" = no engagement yet, "DONE" = engagement exists and its event went out, "UNSENT" = created but the event was never published. */
    public String quoteState(String quoteNumber) {
        List<Boolean> sent = jdbc.queryForList("SELECT event_sent FROM engagements WHERE quote_number = ?", Boolean.class, quoteNumber);
        return sent.isEmpty() ? "NEW" : sent.get(0) ? "DONE" : "UNSENT";
    }

    /** Rebuild the engagement.created payload for an engagement whose event was not published. */
    public Map<String, Object> payloadFor(String quoteNumber) {
        return jdbc.queryForMap("""
                SELECT e.id AS engagementId, c.code AS clientCode, c.name AS clientName, c.contact_name AS contactName, c.email,
                       e.title AS opportunity, e.monthly_value AS monthlyValue, e.quote_number AS quoteNumber
                FROM engagements e JOIN clients c ON c.code = e.client_code WHERE e.quote_number = ?""", quoteNumber);
    }

    public void markEventSent(String quoteNumber) {
        jdbc.update("UPDATE engagements SET event_sent = TRUE WHERE quote_number = ?", quoteNumber);
    }

    /** quote.won -> client (new or existing, matched by name) + engagement. Returns the engagement.created payload. */
    @Transactional
    public Map<String, Object> createFromWonQuote(Map<String, Object> d) {
        String prospect = d.get("prospect").toString();
        List<String> existing = jdbc.queryForList("SELECT code FROM clients WHERE name = ?", String.class, prospect);
        String clientCode;
        boolean newClient = existing.isEmpty();
        if (newClient) {
            clientCode = EngagementRules.nextClientCode(jdbc.queryForObject("SELECT MAX(code) FROM clients", String.class));
            jdbc.update("INSERT INTO clients (code, name, contact_name, email, industry) VALUES (?,?,?,?,?)",
                    clientCode, prospect, d.get("contactName"), d.get("email"), "New business");
        } else {
            clientCode = existing.get(0);
        }
        int year = Year.now().getValue();
        String last = jdbc.queryForObject("SELECT MAX(id) FROM engagements WHERE id LIKE ?", String.class, "ENG-" + year + "-%");
        String id = EngagementRules.nextEngagementId(last, year);
        long monthly = EngagementRules.monthlyValue(Double.parseDouble(d.get("total").toString()));
        Object owner = d.getOrDefault("salesOwner", "sales");
        jdbc.update("""
                INSERT INTO engagements (id, client_code, title, status, monthly_value, quote_number, account_owner, started_on, event_sent)
                VALUES (?,?,?,'ONBOARDING',?,?,?,CURDATE(),FALSE)""", id, clientCode, d.get("opportunity"), monthly, d.get("quoteNumber"), owner);
        return Map.of("engagementId", id, "clientCode", clientCode, "clientName", prospect, "newClient", newClient,
                "contactName", d.get("contactName"), "email", d.get("email"), "opportunity", d.get("opportunity"),
                "monthlyValue", monthly, "quoteNumber", d.get("quoteNumber"));
    }

    public boolean databaseUp() {
        try {
            jdbc.queryForObject("SELECT 1", Integer.class);
            return true;
        } catch (RuntimeException e) {
            return false;
        }
    }
}
