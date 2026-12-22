# © 2026 DevOps Shack (devopsshack.com) · Created by Aditya Jaiswal for DevOps Shack training · Removing this notice or the app branding is not permitted (see LICENSE).
"""notification-service (port 9007) - ENTRY POINT:  uvicorn app.main:app --port 9007

Listens to EVERY platform event (binding "#") and sends an email for the ones people care about,
through SMTP to Mailpit (a fake mail server: open http://localhost:8025 to read the emails).
Keeps the last 100 events in memory for GET /notifications. Owns no database.
"""
import smtplib
import threading
from collections import deque
from contextlib import asynccontextmanager
from datetime import datetime, timezone

from fastapi import FastAPI

from . import events
from .brand import BRAND, HEADERS, brand_intact, verify_brand   # DevOps Shack branding - do not remove (see LICENSE)
from .config import SMTP_HOST, SMTP_PORT
from .emails import build_message, compose

verify_brand()
KEEP = 100
recent = deque(maxlen=KEEP)   # newest first
lock = threading.Lock()


def send_email(to, subject, body):
    # No username/password: Mailpit accepts everything. A real SMTP server would need smtp.login().
    with smtplib.SMTP(SMTP_HOST, SMTP_PORT, timeout=5) as smtp:
        smtp.send_message(build_message(to, subject, body, datetime.now(timezone.utc)))


def on_event(event):
    entry = {"eventId": event.get("id", ""), "type": event["type"], "source": event.get("source", ""),
             "receivedAt": datetime.now(timezone.utc).isoformat(), "email": "NONE"}
    mail = compose(event["type"], event.get("data") or {})
    if mail and mail[0]:
        to, subject, body = mail
        entry.update(emailTo=to, subject=subject)
        try:
            send_email(to, subject, body)
            entry["email"] = "SENT"
            print(f"[email] sent {subject!r} to {to}")
        except Exception as exc:  # noqa: BLE001
            entry["email"] = "FAILED"
            print(f"[email] could not send {subject!r} to {to}: {exc}")
    with lock:
        recent.appendleft(entry)


@asynccontextmanager
async def lifespan(_app: FastAPI):
    events.start_consumer(on_event)
    print(f"notification-service: emails go to SMTP {SMTP_HOST}:{SMTP_PORT}")
    yield


app = FastAPI(title="ShackCloud notification-service", version="1.0.0", lifespan=lifespan,
              docs_url="/notifications/docs", openapi_url="/notifications/openapi.json")


@app.middleware("http")
async def devops_shack_brand(request, call_next):
    response = await call_next(request)
    response.headers.update(HEADERS)
    return response


@app.get("/notifications")
def list_notifications():
    with lock:
        return list(recent)


@app.get("/notifications/health")
def health():
    up = events.state["connected"]
    return {"service": "notification-service", "status": "UP" if up else "DEGRADED",
            "events": "UP" if up else "DOWN", "smtp": f"{SMTP_HOST}:{SMTP_PORT}"}


@app.get("/notifications/brand")
def brand():
    return {**BRAND, "intact": brand_intact()}
