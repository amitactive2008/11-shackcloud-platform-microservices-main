# © 2026 DevOps Shack (devopsshack.com) · Created by Aditya Jaiswal for DevOps Shack training · Removing this notice or the app branding is not permitted (see LICENSE).
"""provisioning-worker - ENTRY POINT:  python -m worker     (no HTTP port)

A background process that belongs to provisioning-service:
  1. takes one job number at a time from the RabbitMQ WORK QUEUE "provisioning.jobs"
     (prefetch 1: a worker never holds more than one job, so several workers share the load fairly)
  2. runs the job's steps, saving progress in the provisioning database after each step
  3. ACKs the message only when the job is finished - if the worker dies mid-job, RabbitMQ
     gives the message (marked "redelivered") to another worker, which starts the job over
  4. publishes EVENTS for the rest of the platform:
       resource.provisioned   (one per VM / namespace / database)  -> resource-service, billing-service, notification-service
       provisioning.failed                                          -> notification-service
"""
import json
import signal
import time

import pika
import psycopg
from psycopg.rows import dict_row

from . import events
from .brand import verify_brand   # DevOps Shack branding - do not remove (see LICENSE)
from .config import DATABASE_URL, DB_HOST, DB_PORT, JOB_QUEUE, STEP_SPEED, WORKER_NAME
from .steps import StepFailed, check_quota, resource_rows

SERVICE = "provisioning-worker"
running = True


def stop(*_):
    global running
    running = False
    print(f"[{WORKER_NAME}] stopping after the current job ...")


def connect_db():
    for _ in range(60):
        try:
            conn = psycopg.connect(DATABASE_URL, autocommit=True, row_factory=dict_row)
            conn.execute("SELECT 1 FROM jobs LIMIT 1")
            return conn
        except Exception as exc:  # noqa: BLE001
            print(f"[{WORKER_NAME}] waiting for PostgreSQL {DB_HOST}:{DB_PORT} and the jobs table (start provisioning-service first) ... {exc.__class__.__name__}")
            time.sleep(2)
    raise SystemExit("PostgreSQL not reachable")


def run_job(db, mq, number, redelivered=False):
    """Run one job. mq.sleep() keeps the RabbitMQ connection alive (heartbeats) while we wait."""
    job = db.execute("SELECT j.*, c.name AS client_name, c.email, c.engagement_id FROM jobs j JOIN clients c ON c.code = j.client_code WHERE j.number = %s", (number,)).fetchone()
    if job and job["status"] == "RUNNING" and redelivered:
        # RabbitMQ gave us this job AGAIN because the worker that had it died before ACKing it.
        # Start it over from the first step.
        print(f"[{WORKER_NAME}] {number} was left RUNNING by a worker that died ({job['worker']}) - restarting it")
        db.execute("DELETE FROM resources WHERE job_number=%s", (number,))
        db.execute("UPDATE job_steps SET status='PENDING', started_at=NULL, finished_at=NULL WHERE job_id=%s", (job["id"],))
        db.execute("UPDATE jobs SET status='QUEUED' WHERE id=%s", (job["id"],))
        job["status"] = "QUEUED"
    if not job or job["status"] != "QUEUED":
        return
    db.execute("UPDATE jobs SET status='RUNNING', worker=%s, started_at=now() WHERE id=%s", (WORKER_NAME, job["id"]))
    print(f"[{WORKER_NAME}] {number} started: {job['job_type']} for {job['client_code']}")
    created = []
    for step in db.execute("SELECT * FROM job_steps WHERE job_id=%s ORDER BY seq", (job["id"],)).fetchall():
        db.execute("UPDATE job_steps SET status='RUNNING', started_at=now() WHERE id=%s", (step["id"],))
        try:
            if step["name"] == "Check vCPU quota":
                q = db.execute("""SELECT c.vcpu_quota, COALESCE(SUM(r.vcpu), 0) AS used FROM clients c
                                  LEFT JOIN resources r ON r.client_code = c.code WHERE c.code=%s GROUP BY c.code""", (job["client_code"],)).fetchone()
                check_quota(q["vcpu_quota"], q["used"], job["vcpu"])
            mq.sleep(step["seconds"] * STEP_SPEED)     # the "work" (Terraform / cloud API / kubectl in real life)
            if step["name"] == "Register in CMDB":
                for name, rtype, vcpu, details in resource_rows(number, job["client_code"], job["job_type"], job["environment"], job["params"]):
                    db.execute("""INSERT INTO resources (client_code, job_number, type, name, environment, vcpu, details)
                                  VALUES (%s,%s,%s,%s,%s,%s,%s)""", (job["client_code"], number, rtype, name, job["environment"], vcpu, json.dumps(details)))
                    created.append({"jobNumber": number, "clientCode": job["client_code"], "clientName": job["client_name"],
                                    "engagementId": job["engagement_id"], "email": job["email"], "type": rtype, "name": name,
                                    "environment": job["environment"], "vcpu": vcpu, "details": details})
            db.execute("UPDATE job_steps SET status='DONE', finished_at=now() WHERE id=%s", (step["id"],))
            print(f"[{WORKER_NAME}] {number}   ✓ {step['name']}")
        except StepFailed as exc:
            db.execute("UPDATE job_steps SET status='FAILED', finished_at=now() WHERE id=%s", (step["id"],))
            db.execute("UPDATE job_steps SET status='SKIPPED' WHERE job_id=%s AND status='PENDING'", (job["id"],))
            db.execute("UPDATE jobs SET status='FAILED', error=%s, finished_at=now() WHERE id=%s", (str(exc), job["id"]))
            print(f"[{WORKER_NAME}] {number}   ✗ {step['name']}: {exc}")
            events.publish(SERVICE, "provisioning.failed", {"jobNumber": number, "clientCode": job["client_code"],
                           "clientName": job["client_name"], "email": job["email"], "reason": str(exc)})
            return
    db.execute("UPDATE jobs SET status='SUCCEEDED', finished_at=now() WHERE id=%s", (job["id"],))
    for resource in created:
        events.publish(SERVICE, "resource.provisioned", resource)
    print(f"[{WORKER_NAME}] {number} SUCCEEDED - {len(created)} resource.provisioned event(s) published")


def main():
    verify_brand()
    signal.signal(signal.SIGINT, stop)
    signal.signal(signal.SIGTERM, stop)
    db = connect_db()
    while running:
        try:
            mq = pika.BlockingConnection(events._params())
            ch = mq.channel()
            events.declare_queue(ch, JOB_QUEUE, [])
            ch.basic_qos(prefetch_count=1)
            print(f"[{WORKER_NAME}] ready. Waiting for jobs on RabbitMQ queue '{JOB_QUEUE}'")
            # consume() registers this worker as a CONSUMER of the queue (it shows up in the "workers" count)
            # and yields (None, None, None) every second when nothing arrives, so we can notice Ctrl+C.
            for method, _props, body in ch.consume(JOB_QUEUE, auto_ack=False, inactivity_timeout=1):
                if not running:
                    break
                if method is None:
                    continue
                number = json.loads(body)["data"]["jobNumber"]
                try:
                    run_job(db, mq, number, redelivered=method.redelivered)
                    ch.basic_ack(method.delivery_tag)
                except psycopg.Error as exc:
                    print(f"[{WORKER_NAME}] database error on {number}: {exc.__class__.__name__} - job goes back to the queue")
                    ch.basic_nack(method.delivery_tag, requeue=True)
                    db = connect_db()
            ch.cancel()          # hand any un-acked message back to RabbitMQ before leaving
            mq.close()
        except pika.exceptions.AMQPError as exc:
            print(f"[{WORKER_NAME}] RabbitMQ not reachable ({exc.__class__.__name__}) - retrying in 3 s")
            time.sleep(3)
    print(f"[{WORKER_NAME}] stopped")


if __name__ == "__main__":
    main()
