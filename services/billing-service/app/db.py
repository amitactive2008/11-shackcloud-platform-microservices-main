# © 2026 DevOps Shack (devopsshack.com) · Created by Aditya Jaiswal for DevOps Shack training · Removing this notice or the app branding is not permitted (see LICENSE).
"""This service's OWN database: PostgreSQL database "billing" (user "billing")."""
import time
from datetime import date

from psycopg.rows import dict_row
from psycopg_pool import ConnectionPool

from .charges import current_period, invoice_number, monthly_charge, totals
from .config import DATABASE_URL, DB_HOST, DB_PORT

pool = ConnectionPool(DATABASE_URL, min_size=1, max_size=10, open=False, timeout=3,
                      kwargs={"row_factory": dict_row, "autocommit": True})

SCHEMA = """
CREATE TABLE IF NOT EXISTS accounts (
    client_code    VARCHAR(10) PRIMARY KEY,
    client_name    VARCHAR(120) NOT NULL,
    engagement_id  VARCHAR(20)  NOT NULL,
    email          VARCHAR(120) NOT NULL,
    opened_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS invoices (
    id           SERIAL PRIMARY KEY,
    number       VARCHAR(20) UNIQUE NOT NULL,
    client_code  VARCHAR(10) NOT NULL REFERENCES accounts(client_code),
    period       CHAR(7)     NOT NULL,
    status       VARCHAR(10) NOT NULL DEFAULT 'DRAFT' CHECK (status IN ('DRAFT','ISSUED','PAID')),
    subtotal     NUMERIC(14,2) NOT NULL DEFAULT 0,
    gst          NUMERIC(14,2) NOT NULL DEFAULT 0,
    total        NUMERIC(14,2) NOT NULL DEFAULT 0,
    issued_on    DATE,
    due_on       DATE,
    paid_ref     VARCHAR(40)
);
CREATE TABLE IF NOT EXISTS invoice_lines (
    id               SERIAL PRIMARY KEY,
    invoice_id       INTEGER NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
    description      VARCHAR(200) NOT NULL,
    resource_name    VARCHAR(120),
    amount           NUMERIC(14,2) NOT NULL,
    source_event_id  VARCHAR(40) UNIQUE        -- the same event can never be billed twice
);
"""

SEED_ACCOUNTS = [
    ("CL-001", "Zenith Retail Pvt Ltd", "ENG-2026-101", "sanjay.rao@zenithretail.example"),
    ("CL-002", "PayWave Fintech", "ENG-2026-102", "divya.menon@paywave.example"),
    ("CL-003", "Medisync Health", "ENG-2026-103", "anil.kumar@medisync.example"),
    ("CL-004", "Orbit Logistics", "ENG-2026-104", "prakash.jain@orbitlogistics.example"),
    ("CL-005", "EduSpark Learning", "ENG-2026-105", "ritu.sharma@eduspark.example"),
    ("CL-006", "Bharat Telecom Labs", "ENG-2026-106", "vikas.nair@bharattelecom.example"),
]


def ensure_account(conn, code, name, engagement_id, email):
    conn.execute("""INSERT INTO accounts (client_code, client_name, engagement_id, email) VALUES (%s,%s,%s,%s)
                    ON CONFLICT (client_code) DO NOTHING""", (code, name, engagement_id, email or "accounts@shackcloud.example"))


def recalc(conn, invoice_id):
    amounts = [r["amount"] for r in conn.execute("SELECT amount FROM invoice_lines WHERE invoice_id=%s", (invoice_id,)).fetchall()]
    subtotal, gst, total = totals(amounts)
    conn.execute("UPDATE invoices SET subtotal=%s, gst=%s, total=%s WHERE id=%s", (subtotal, gst, total, invoice_id))


def draft_invoice(conn, client_code, period):
    """The client's DRAFT invoice for this period - created on first use."""
    inv = conn.execute("SELECT id, number FROM invoices WHERE client_code=%s AND period=%s AND status='DRAFT'", (client_code, period)).fetchone()
    if inv:
        return inv
    n = conn.execute("SELECT COUNT(*) AS n FROM invoices WHERE period=%s", (period,)).fetchone()["n"]
    return conn.execute("INSERT INTO invoices (number, client_code, period) VALUES (%s,%s,%s) RETURNING id, number",
                        (invoice_number(period, n + 1), client_code, period)).fetchone()


def bill_resource(conn, event_id, resource, period=None):
    """Add one provisioned resource to the client's draft invoice. Returns False if this event was already billed."""
    ensure_account(conn, resource["clientCode"], resource["clientName"], resource.get("engagementId") or "-", resource.get("email"))
    inv = draft_invoice(conn, resource["clientCode"], period or current_period())
    description, amount = monthly_charge(resource)
    row = conn.execute("""INSERT INTO invoice_lines (invoice_id, description, resource_name, amount, source_event_id)
                          VALUES (%s,%s,%s,%s,%s) ON CONFLICT (source_event_id) DO NOTHING RETURNING id""",
                       (inv["id"], description, resource["name"], amount, event_id)).fetchone()
    recalc(conn, inv["id"])
    return row is not None, inv["number"]


def init_db():
    for attempt in range(1, 31):
        try:
            pool.open(wait=True, timeout=5)
            break
        except Exception as exc:  # noqa: BLE001
            print(f"Waiting for PostgreSQL at {DB_HOST}:{DB_PORT} ... ({exc.__class__.__name__}) attempt {attempt}")
            time.sleep(2)
    with pool.connection() as conn:
        conn.execute(SCHEMA)
        for a in SEED_ACCOUNTS:
            ensure_account(conn, *a)
        if conn.execute("SELECT COUNT(*) AS n FROM invoices").fetchone()["n"] == 0:
            today = date.today()
            last = (today.replace(day=1) - __import__("datetime").timedelta(days=1)).strftime("%Y-%m")
            seed = [("CL-001", "ISSUED", [("Managed Kubernetes - checkout namespace (8 CPU / 16 GB)", 15200), ("Support plan - Gold (24x7)", 90000)]),
                    ("CL-002", "PAID", [("Managed PostgreSQL 16 large + backups", 38500), ("Support plan - Platinum", 180000)]),
                    ("CL-004", "ISSUED", [("Virtual machine medium x 3", 39420), ("Monitoring & logging stack", 25000)])]
            for i, (client, status, lines) in enumerate(seed, start=1):
                inv = conn.execute("""INSERT INTO invoices (number, client_code, period, status, issued_on, due_on, paid_ref)
                                      VALUES (%s,%s,%s,%s,%s,%s,%s) RETURNING id""",
                                   (invoice_number(last, i), client, last, status, today.replace(day=1), today.replace(day=16),
                                    "NEFT-SEED-001" if status == "PAID" else None)).fetchone()
                for desc, amount in lines:
                    conn.execute("INSERT INTO invoice_lines (invoice_id, description, amount) VALUES (%s,%s,%s)", (inv["id"], desc, amount))
                recalc(conn, inv["id"])
            print("Seeded 3 invoices for last month")
