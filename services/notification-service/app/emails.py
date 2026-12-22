# © 2026 DevOps Shack (devopsshack.com) · Created by Aditya Jaiswal for DevOps Shack training · Removing this notice or the app branding is not permitted (see LICENSE).
"""EMAIL RULES: which event sends which email to whom. Pure Python, no RabbitMQ, no SMTP.
Unit tested in tests/test_emails.py."""
from datetime import datetime
from decimal import ROUND_HALF_UP, Decimal
from email.message import EmailMessage
from email.utils import format_datetime

FROM = "ShackCloud <noreply@shackcloud.example>"
SALES_TEAM = "sales@shackcloud.example"
OPS_TEAM = "ops@shackcloud.example"


def rupees(value) -> str:
    """512000 -> 'Rs 5,12,000' (Indian digit grouping, rounded to whole rupees)."""
    try:
        n = int(Decimal(str(value or 0)).quantize(Decimal("1"), rounding=ROUND_HALF_UP))
    except Exception:  # noqa: BLE001
        n = 0
    s = str(n)
    if len(s) <= 3:
        return f"Rs {s}"
    head, tail = s[:-3], s[-3:]
    parts = []
    while len(head) > 2:
        parts.insert(0, head[-2:])
        head = head[:-2]
    parts.insert(0, head)
    return "Rs " + ",".join(parts) + "," + tail


def compose(event_type: str, d: dict):
    """Returns (to, subject, body) for the events people care about, or None for every other event."""
    g = lambda key: "" if d.get(key) is None else str(d.get(key))  # noqa: E731
    if event_type == "quote.won":
        return (SALES_TEAM, f"Deal won: {g('prospect')} ({g('quoteNumber')})",
                f"Great news!\n\n{g('prospect')} accepted quote {g('quoteNumber')} for \"{g('opportunity')}\".\n"
                f"Quote total: {rupees(d.get('total'))}\nSales owner: {g('salesOwner')}\n\n"
                "The engagement is being set up automatically.\n")
    if event_type == "engagement.created":
        return (g("email"), f"Welcome to ShackCloud, {g('clientName')}",
                f"Hello {g('contactName')},\n\nWelcome aboard! Your engagement {g('engagementId')} (\"{g('opportunity')}\") is now set up.\n"
                f"Client code: {g('clientCode')}\n\nOur operations team will start provisioning your environments shortly.\n\n- Team ShackCloud\n")
    if event_type == "resource.provisioned":
        return (g("email"), f"Ready: {g('type')} {g('name')} ({g('environment')})",
                f"Hello {g('clientName')} team,\n\nYour {g('type')} \"{g('name')}\" in the {g('environment')} environment is up and running "
                f"(job {g('jobNumber')}, {g('vcpu')} vCPU).\n\n- Team ShackCloud\n")
    if event_type == "provisioning.failed":
        return (OPS_TEAM, f"FAILED: {g('jobNumber')} for {g('clientCode')}",
                f"Provisioning job {g('jobNumber')} for {g('clientName')} failed.\nReason: {g('reason')}\n")
    if event_type == "invoice.issued":
        return (g("email"), f"Invoice {g('invoiceNumber')} from ShackCloud - {rupees(d.get('total'))}",
                f"Hello {g('clientName')},\n\nInvoice {g('invoiceNumber')} for {g('period')} is now available.\n"
                f"Amount due (incl. 18% GST): {rupees(d.get('total'))}\nDue on: {g('dueOn')}\n\n- ShackCloud Finance\n")
    return None


def build_message(to: str, subject: str, body: str, now: datetime) -> EmailMessage:
    """The email (headers + body) handed to the SMTP server."""
    msg = EmailMessage()
    msg["From"] = FROM
    msg["To"] = to
    msg["Subject"] = subject
    msg["Date"] = format_datetime(now)
    msg["X-Built-By"] = "DevOps Shack (devopsshack.com)"
    msg.set_content(body)
    return msg
