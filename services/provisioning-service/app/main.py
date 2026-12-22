# © 2026 DevOps Shack (devopsshack.com) · Created by Aditya Jaiswal for DevOps Shack training · Removing this notice or the app branding is not permitted (see LICENSE).
"""provisioning-service (port 9004) - ENTRY POINT:  uvicorn app.main:app --port 9004

Owns: provisioning jobs, their steps, the vCPU quota of every client and the inventory
(PostgreSQL database "provisioning").

  * POST /provisioning/jobs saves the job, then puts its number on the WORK QUEUE
    "provisioning.jobs" in RabbitMQ and answers 202 Accepted. A provisioning-worker does the work.
  * It CONSUMES engagement.created: a newly won client gets a vCPU quota, so ops can provision for it.
"""
import json
from contextlib import asynccontextmanager

import pika
import psycopg
from fastapi import FastAPI, Header, HTTPException
from fastapi.responses import JSONResponse
from psycopg_pool import PoolTimeout
from pydantic import BaseModel, Field

from . import events
from .brand import BRAND, HEADERS, brand_intact, verify_brand   # DevOps Shack branding - do not remove (see LICENSE)
from .config import JOB_QUEUE
from .db import add_client, init_db, insert_job, pool
from .jobs import DEFAULT_VCPU_QUOTA, ENVIRONMENTS, JOB_TYPES, SIZE_VCPU, validate_job

verify_brand()
SERVICE = "provisioning-service"


def on_engagement_created(event):
    d = event["data"]
    with pool.connection() as conn:
        add_client(conn, d["clientCode"], d["clientName"], d["engagementId"], d.get("email") or "ops@shackcloud.example", DEFAULT_VCPU_QUOTA)
    print(f"[events] new client {d['clientCode']} {d['clientName']} - vCPU quota {DEFAULT_VCPU_QUOTA}")


@asynccontextmanager
async def lifespan(_app: FastAPI):
    init_db()
    events.start_consumer(SERVICE, "provisioning.events", ["engagement.created"], on_engagement_created)
    yield
    pool.close()


app = FastAPI(title="ShackCloud provisioning-service", version="1.0.0", lifespan=lifespan,
              docs_url="/provisioning/docs", openapi_url="/provisioning/openapi.json")


@app.exception_handler(psycopg.OperationalError)
@app.exception_handler(PoolTimeout)
async def database_down(_request, _exc):
    return JSONResponse(status_code=503, content={"error": "provisioning database (PostgreSQL) is not reachable"})


@app.middleware("http")
async def devops_shack_brand(request, call_next):
    response = await call_next(request)
    response.headers.update(HEADERS)
    return response


class JobIn(BaseModel):
    client_code: str
    job_type: str
    environment: str
    requested_by: str = Field(default="", max_length=80)
    params: dict


def queue_info():
    """Ask RabbitMQ how many jobs wait in the work queue and how many workers are consuming it."""
    conn = pika.BlockingConnection(events._params())
    try:
        ch = conn.channel()
        events.declare_queue(ch, JOB_QUEUE, [])
        q = ch.queue_declare(JOB_QUEUE, passive=True)
        return {"queue": JOB_QUEUE, "waiting": q.method.message_count, "workers": q.method.consumer_count}
    finally:
        conn.close()


@app.get("/provisioning/brand")
def api_brand():
    return {**BRAND, "intact": brand_intact()}


@app.get("/provisioning/health")
def health():
    try:
        with pool.connection() as conn:
            conn.execute("SELECT 1")
        db = "UP"
    except Exception:  # noqa: BLE001
        db = "DOWN"
    try:
        info = queue_info()
        broker = "UP"
    except Exception:  # noqa: BLE001
        info, broker = {}, "DOWN"
    body = {"service": SERVICE, "status": "UP" if db == broker == "UP" else ("DEGRADED" if db == "UP" else "DOWN"),
            "db": db, "events": broker, "workers": info.get("workers"), "waiting": info.get("waiting")}
    return JSONResponse(status_code=200 if db == "UP" else 503, content=body)


@app.get("/provisioning/meta")
def meta():
    with pool.connection() as conn:
        clients = conn.execute("SELECT code, name, engagement_id, vcpu_quota FROM clients ORDER BY code").fetchall()
    return {"clients": clients, "job_types": JOB_TYPES, "environments": ENVIRONMENTS, "sizes": SIZE_VCPU}


@app.post("/provisioning/jobs", status_code=202)
def submit_job(job: JobIn, x_user_name: str | None = Header(default=None)):
    data = job.model_dump()
    data["requested_by"] = x_user_name or data["requested_by"] or "Ravi Kumar"   # X-User-Name is set by the api-gateway
    error = validate_job(data)
    if error:
        raise HTTPException(400, error)
    with pool.connection() as conn:
        if not conn.execute("SELECT 1 FROM clients WHERE code = %s", (data["client_code"],)).fetchone():
            raise HTTPException(400, "Unknown client")
        try:
            queue_info()   # makes sure RabbitMQ is up AND the work queue exists before we save anything
        except Exception:  # noqa: BLE001
            raise HTTPException(503, "RabbitMQ is not reachable - nothing was saved, try again in a moment") from None
        number = insert_job(conn, data["client_code"], data["job_type"], data["environment"], data["params"], data["requested_by"])
        try:
            # put the job on the WORK QUEUE (default exchange, routing key = queue name)
            events.publish(SERVICE, "provisioning.job.requested", {"jobNumber": number}, routing_key=JOB_QUEUE, exchange="")
        except Exception:  # noqa: BLE001
            conn.execute("UPDATE jobs SET status='FAILED', error='Could not be queued (RabbitMQ down)', finished_at=now() WHERE number=%s", (number,))
            raise HTTPException(503, f"{number} was saved but could not be queued - submit it again") from None
    return {"number": number, "status": "QUEUED"}


@app.get("/provisioning/jobs")
def list_jobs(status: str | None = None, client: str | None = None):
    sql = """SELECT j.number, j.client_code, c.name AS client_name, j.job_type, j.environment, j.params, j.vcpu, j.status,
                    j.requested_by, j.worker, j.error, j.created_at, j.started_at, j.finished_at,
                    (SELECT COUNT(*) FROM job_steps s WHERE s.job_id = j.id AND s.status = 'DONE') AS steps_done,
                    (SELECT COUNT(*) FROM job_steps s WHERE s.job_id = j.id) AS steps_total
             FROM jobs j JOIN clients c ON c.code = j.client_code WHERE 1=1"""
    args = []
    if status:
        sql += " AND j.status = %s"
        args.append(status.upper())
    if client:
        sql += " AND j.client_code = %s"
        args.append(client)
    with pool.connection() as conn:
        return conn.execute(sql + " ORDER BY j.id DESC LIMIT 100", args).fetchall()


@app.get("/provisioning/jobs/{number}")
def get_job(number: str):
    with pool.connection() as conn:
        job = conn.execute("SELECT j.*, c.name AS client_name FROM jobs j JOIN clients c ON c.code=j.client_code WHERE j.number=%s", (number,)).fetchone()
        if not job:
            raise HTTPException(404, "Job not found")
        job["steps"] = conn.execute("SELECT seq, name, seconds, status, finished_at FROM job_steps WHERE job_id=%s ORDER BY seq", (job["id"],)).fetchall()
        job["resources"] = conn.execute("SELECT type, name, vcpu, details FROM resources WHERE job_number=%s ORDER BY id", (number,)).fetchall()
    return job


@app.get("/provisioning/queue")
def queue_status():
    try:
        return queue_info()
    except Exception:  # noqa: BLE001
        raise HTTPException(503, "RabbitMQ is not reachable") from None


@app.get("/provisioning/quotas")
def quotas():
    with pool.connection() as conn:
        return conn.execute("""SELECT c.code, c.name, c.vcpu_quota, COALESCE(SUM(r.vcpu), 0) AS vcpu_used
                               FROM clients c LEFT JOIN resources r ON r.client_code = c.code GROUP BY c.code ORDER BY c.code""").fetchall()
