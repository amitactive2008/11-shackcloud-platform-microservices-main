# © 2026 DevOps Shack (devopsshack.com) · Created by Aditya Jaiswal for DevOps Shack training · Removing this notice or the app branding is not permitted (see LICENSE).
"""CONFIGURATION from environment variables (defaults match the services installed on the VM, see the README)."""
import os

PORT = int(os.getenv("PORT", "9004"))
DB_HOST = os.getenv("DB_HOST", "localhost")
DB_PORT = int(os.getenv("DB_PORT", "5432"))
DATABASE_URL = (f"host={DB_HOST} port={DB_PORT} dbname={os.getenv('DB_NAME', 'provisioning')} "
                f"user={os.getenv('DB_USER', 'provisioning')} password={os.getenv('DB_PASSWORD', 'provisioning123')}")
JOB_QUEUE = os.getenv("JOB_QUEUE", "provisioning.jobs")   # WORK QUEUE read by provisioning-worker
