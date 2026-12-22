# © 2026 DevOps Shack (devopsshack.com) · Created by Aditya Jaiswal for DevOps Shack training · Removing this notice or the app branding is not permitted (see LICENSE).
"""This service's OWN database: PostgreSQL database "provisioning" (user "provisioning").

The provisioning-worker uses the same database: the API and its worker are one service
split into two processes. No OTHER service may touch these tables.
"""
import json
import time

from psycopg.rows import dict_row
from psycopg_pool import ConnectionPool

from .config import DATABASE_URL, DB_HOST, DB_PORT
from .jobs import SEED_CLIENTS, SIZE_VCPU, plan_steps, vcpu_needed

pool = ConnectionPool(DATABASE_URL, min_size=1, max_size=10, open=False, timeout=3,
                      kwargs={"row_factory": dict_row, "autocommit": True})

SCHEMA = """
CREATE TABLE IF NOT EXISTS clients (
    code           VARCHAR(10) PRIMARY KEY,
    name           VARCHAR(120) NOT NULL,
    engagement_id  VARCHAR(20)  NOT NULL,
    email          VARCHAR(120) NOT NULL,
    vcpu_quota     INTEGER      NOT NULL CHECK (vcpu_quota > 0)
);
CREATE TABLE IF NOT EXISTS jobs (
    id            SERIAL PRIMARY KEY,
    number        VARCHAR(20) UNIQUE NOT NULL,
    client_code   VARCHAR(10) NOT NULL REFERENCES clients(code),
    job_type      VARCHAR(20) NOT NULL,
    environment   VARCHAR(10) NOT NULL,
    params        JSONB       NOT NULL,
    vcpu          INTEGER     NOT NULL,
    status        VARCHAR(10) NOT NULL DEFAULT 'QUEUED' CHECK (status IN ('QUEUED','RUNNING','SUCCEEDED','FAILED')),
    requested_by  VARCHAR(80) NOT NULL,
    worker        VARCHAR(80),
    error         TEXT,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
    started_at    TIMESTAMPTZ,
    finished_at   TIMESTAMPTZ
);
CREATE TABLE IF NOT EXISTS job_steps (
    id           SERIAL PRIMARY KEY,
    job_id       INTEGER NOT NULL REFERENCES jobs(id) ON DELETE CASCADE,
    seq          INTEGER NOT NULL,
    name         VARCHAR(120) NOT NULL,
    seconds      INTEGER NOT NULL,
    status       VARCHAR(10) NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING','RUNNING','DONE','FAILED','SKIPPED')),
    started_at   TIMESTAMPTZ,
    finished_at  TIMESTAMPTZ,
    UNIQUE (job_id, seq)
);
CREATE TABLE IF NOT EXISTS resources (
    id           SERIAL PRIMARY KEY,
    client_code  VARCHAR(10) NOT NULL REFERENCES clients(code),
    job_number   VARCHAR(20) NOT NULL,
    type         VARCHAR(20) NOT NULL,
    name         VARCHAR(120) NOT NULL,
    environment  VARCHAR(10) NOT NULL,
    vcpu         INTEGER NOT NULL,
    details      JSONB NOT NULL,
    created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);
"""

HISTORY = [
    ("CL-004", "VM", "prod", {"count": 3, "size": "medium", "os": "Ubuntu 24.04"}, "Ravi Kumar"),
    ("CL-001", "K8S_NAMESPACE", "prod", {"namespace": "checkout", "cpu_cores": 8, "memory_gb": 16}, "Ravi Kumar"),
]


def resource_rows(job_number, client_code, job_type, environment, params):
    short = client_code.replace("CL-", "c")
    if job_type == "VM":
        return [(f"vm-{short}-{environment}-{job_number[-4:]}-{i + 1:02d}", "VM", SIZE_VCPU[params["size"]],
                 {"size": params["size"], "os": params["os"]}) for i in range(int(params["count"]))]
    if job_type == "K8S_NAMESPACE":
        return [(params["namespace"], "K8S_NAMESPACE", int(params["cpu_cores"]),
                 {"cpu_cores": params["cpu_cores"], "memory_gb": params["memory_gb"]})]
    return [(f"db-{short}-{environment}-{job_number[-4:]}", "DATABASE", SIZE_VCPU[params["size"]],
             {"engine": params["engine"], "size": params["size"], "backups": params.get("backups", True)})]


def insert_job(conn, client_code, job_type, environment, params, requested_by, status="QUEUED"):
    n = conn.execute("SELECT COUNT(*) AS n FROM jobs").fetchone()["n"]
    number = f"JOB-{3001 + n}"
    job = conn.execute(
        """INSERT INTO jobs (number, client_code, job_type, environment, params, vcpu, status, requested_by)
           VALUES (%s,%s,%s,%s,%s,%s,%s,%s) RETURNING id""",
        (number, client_code, job_type, environment, json.dumps(params), vcpu_needed(job_type, params), status, requested_by)).fetchone()
    for seq, (name, seconds) in enumerate(plan_steps(job_type, params), start=1):
        conn.execute("INSERT INTO job_steps (job_id, seq, name, seconds, status) VALUES (%s,%s,%s,%s,%s)",
                     (job["id"], seq, name, seconds, "DONE" if status == "SUCCEEDED" else "PENDING"))
    return number


def add_client(conn, code, name, engagement_id, email, quota):
    conn.execute("""INSERT INTO clients (code, name, engagement_id, email, vcpu_quota) VALUES (%s,%s,%s,%s,%s)
                    ON CONFLICT (code) DO NOTHING""", (code, name, engagement_id, email, quota))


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
        for c in SEED_CLIENTS:
            add_client(conn, c["code"], c["name"], c["engagement_id"], c["email"], c["vcpu_quota"])
        if conn.execute("SELECT COUNT(*) AS n FROM jobs").fetchone()["n"] == 0:
            for client, jtype, env, params, who in HISTORY:
                number = insert_job(conn, client, jtype, env, params, who, "SUCCEEDED")
                conn.execute("UPDATE jobs SET worker='seed', started_at=now()-interval '3 days', finished_at=now()-interval '3 days' WHERE number=%s", (number,))
                for name, rtype, vcpu, details in resource_rows(number, client, jtype, env, params):
                    conn.execute("""INSERT INTO resources (client_code, job_number, type, name, environment, vcpu, details)
                                    VALUES (%s,%s,%s,%s,%s,%s,%s)""", (client, number, rtype, name, env, vcpu, json.dumps(details)))
            print(f"Seeded {len(HISTORY)} finished jobs")
