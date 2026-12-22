# © 2026 DevOps Shack (devopsshack.com) · Created by Aditya Jaiswal for DevOps Shack training · Removing this notice or the app branding is not permitted (see LICENSE).
"""CONFIGURATION: the same database and work queue as provisioning-service."""
import os
import socket

DB_HOST = os.getenv("DB_HOST", "localhost")
DB_PORT = int(os.getenv("DB_PORT", "5432"))
DATABASE_URL = (f"host={DB_HOST} port={DB_PORT} dbname={os.getenv('DB_NAME', 'provisioning')} "
                f"user={os.getenv('DB_USER', 'provisioning')} password={os.getenv('DB_PASSWORD', 'provisioning123')}")
JOB_QUEUE = os.getenv("JOB_QUEUE", "provisioning.jobs")
WORKER_NAME = os.getenv("WORKER_NAME", f"{socket.gethostname()}-{os.getpid()}")
STEP_SPEED = float(os.getenv("STEP_SPEED", "1.0"))   # 0.2 = five times faster
