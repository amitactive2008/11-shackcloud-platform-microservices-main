# © 2026 DevOps Shack (devopsshack.com) · Created by Aditya Jaiswal for DevOps Shack training · Removing this notice or the app branding is not permitted (see LICENSE).
"""billing-service (port 9005) - ENTRY POINT:  uvicorn app.main:app --port 9005

Owns: billing accounts and invoices (PostgreSQL database "billing").
CONSUMES  engagement.created   -> opens a billing account for the new client
          resource.provisioned -> adds the resource's monthly charge to the client's DRAFT invoice
PUBLISHES invoice.issued       -> notification-service emails the invoice to the client
"""
from contextlib import asynccontextmanager
from datetime import date

import psycopg
from fastapi import FastAPI, HTTPException
from fastapi.responses import JSONResponse
from psycopg_pool import PoolTimeout
from pydantic import BaseModel

from . import events
from .brand import BRAND, HEADERS, brand_intact, verify_brand   # DevOps Shack branding - do not remove (see LICENSE)
from .charges import due_date
from .db import bill_resource, ensure_account, init_db, pool

verify_brand()
SERVICE = "billing-service"


def on_event(event):
    d = event["data"]
    with pool.connection() as conn:
        if event["type"] == "engagement.created":
            ensure_account(conn, d["clientCode"], d["clientName"], d["engagementId"], d.get("email"))
            print(f"[events] billing account opened for {d['clientCode']} {d['clientName']}")
        elif event["type"] == "resource.provisioned":
            added, number = bill_resource(conn, event["id"], d)
            print(f"[events] {d['name']} {'added to' if added else 'already on'} {number}")


@asynccontextmanager
async def lifespan(_app: FastAPI):
    init_db()
    events.start_consumer(SERVICE, "billing.events", ["engagement.created", "resource.provisioned"], on_event)
    yield
    pool.close()


app = FastAPI(title="ShackCloud billing-service", version="1.0.0", lifespan=lifespan,
              docs_url="/billing/docs", openapi_url="/billing/openapi.json")


@app.exception_handler(psycopg.OperationalError)
@app.exception_handler(PoolTimeout)
async def database_down(_request, _exc):
    return JSONResponse(status_code=503, content={"error": "billing database (PostgreSQL) is not reachable"})


@app.middleware("http")
async def devops_shack_brand(request, call_next):
    response = await call_next(request)
    response.headers.update(HEADERS)
    return response


@app.get("/billing/brand")
def api_brand():
    return {**BRAND, "intact": brand_intact()}


@app.get("/billing/health")
def health():
    try:
        with pool.connection() as conn:
            conn.execute("SELECT 1")
        db = "UP"
    except Exception:  # noqa: BLE001
        db = "DOWN"
    ev = "UP" if events.state["consumer_connected"] else "DOWN"
    body = {"service": SERVICE, "status": "UP" if db == ev == "UP" else ("DEGRADED" if db == "UP" else "DOWN"), "db": db, "events": ev}
    return JSONResponse(status_code=200 if db == "UP" else 503, content=body)


@app.get("/billing/accounts")
def accounts():
    with pool.connection() as conn:
        return conn.execute("""SELECT a.*, COALESCE(SUM(i.total) FILTER (WHERE i.status <> 'DRAFT'), 0) AS billed,
                                      COALESCE(SUM(i.total) FILTER (WHERE i.status = 'ISSUED'), 0) AS outstanding
                               FROM accounts a LEFT JOIN invoices i ON i.client_code = a.client_code
                               GROUP BY a.client_code ORDER BY a.client_code""").fetchall()


@app.get("/billing/invoices")
def invoices(client: str | None = None, status: str | None = None):
    sql = "SELECT i.*, a.client_name FROM invoices i JOIN accounts a ON a.client_code = i.client_code WHERE 1=1"
    args = []
    if client:
        sql += " AND i.client_code = %s"
        args.append(client)
    if status:
        sql += " AND i.status = %s"
        args.append(status.upper())
    with pool.connection() as conn:
        return conn.execute(sql + " ORDER BY i.id DESC", args).fetchall()


@app.get("/billing/invoices/{number}")
def invoice(number: str):
    with pool.connection() as conn:
        inv = conn.execute("SELECT i.*, a.client_name, a.email FROM invoices i JOIN accounts a ON a.client_code=i.client_code WHERE i.number=%s", (number,)).fetchone()
        if not inv:
            raise HTTPException(404, "Invoice not found")
        inv["lines"] = conn.execute("SELECT description, resource_name, amount FROM invoice_lines WHERE invoice_id=%s ORDER BY id", (inv["id"],)).fetchall()
    return inv


@app.post("/billing/invoices/{number}/issue")
def issue(number: str):
    inv = invoice(number)
    if inv["status"] != "DRAFT":
        raise HTTPException(409, f"A {inv['status']} invoice cannot be issued")
    if not inv["lines"]:
        raise HTTPException(409, "The invoice has no lines")
    today = date.today()
    try:   # tell the platform FIRST; if RabbitMQ is down, nothing changes
        events.publish(SERVICE, "invoice.issued", {"invoiceNumber": number, "clientCode": inv["client_code"], "clientName": inv["client_name"],
                       "email": inv["email"], "period": inv["period"], "total": str(inv["total"]), "dueOn": str(due_date(today))})
    except Exception:  # noqa: BLE001
        raise HTTPException(503, "RabbitMQ is not reachable - the invoice was not issued") from None
    with pool.connection() as conn:
        conn.execute("UPDATE invoices SET status='ISSUED', issued_on=%s, due_on=%s WHERE number=%s", (today, due_date(today), number))
    return {"number": number, "status": "ISSUED", "dueOn": str(due_date(today))}


class Payment(BaseModel):
    reference: str


@app.post("/billing/invoices/{number}/pay")
def pay(number: str, payment: Payment):
    with pool.connection() as conn:
        row = conn.execute("UPDATE invoices SET status='PAID', paid_ref=%s WHERE number=%s AND status='ISSUED' RETURNING number",
                           (payment.reference, number)).fetchone()
    if not row:
        raise HTTPException(409, "Only an ISSUED invoice can be paid")
    return {"number": number, "status": "PAID"}
