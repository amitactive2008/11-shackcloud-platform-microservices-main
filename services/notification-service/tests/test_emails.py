# © 2026 DevOps Shack (devopsshack.com) · Created by Aditya Jaiswal for DevOps Shack training · Removing this notice or the app branding is not permitted (see LICENSE).
# UNIT TESTS for the email rules (app/emails.py). No RabbitMQ, no SMTP server.   Run: pytest
from datetime import datetime, timezone

from app.emails import OPS_TEAM, SALES_TEAM, build_message, compose, rupees


def test_rupees_uses_indian_grouping():
    assert rupees(512000) == "Rs 5,12,000"
    assert rupees(999) == "Rs 999"
    assert rupees(1500000) == "Rs 15,00,000"
    assert rupees("31010.40") == "Rs 31,010"


def test_welcome_email_goes_to_the_client():
    to, subject, body = compose("engagement.created", {"email": "meera@kaverifoods.example", "clientName": "Kaveri Foods",
                                                       "contactName": "Meera", "engagementId": "ENG-2026-107",
                                                       "clientCode": "CL-007", "opportunity": "Cloud migration"})
    assert to == "meera@kaverifoods.example"
    assert "Welcome" in subject
    assert "ENG-2026-107" in body


def test_won_deals_are_sent_to_the_sales_team():
    to, _subject, body = compose("quote.won", {"prospect": "Kaveri Foods", "quoteNumber": "QT-2026-2001", "total": 512000})
    assert to == SALES_TEAM
    assert "Rs 5,12,000" in body


def test_failures_alert_the_ops_team():
    to, _subject, body = compose("provisioning.failed", {"jobNumber": "JOB-3004", "clientCode": "CL-007", "reason": "quota exceeded"})
    assert to == OPS_TEAM
    assert "quota exceeded" in body


def test_unknown_events_send_nothing():
    assert compose("something.else", {}) is None


def test_build_message_makes_a_valid_email():
    msg = build_message("a@b.example", "Hi", "line1\nline2", datetime(2026, 12, 17, 10, 0, tzinfo=timezone.utc))
    assert msg["To"] == "a@b.example"
    assert msg["Subject"] == "Hi"
    assert "line1\nline2" in msg.get_content()
