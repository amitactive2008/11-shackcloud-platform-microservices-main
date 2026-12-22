# © 2026 DevOps Shack (devopsshack.com) · Created by Aditya Jaiswal for DevOps Shack training · Removing this notice or the app branding is not permitted (see LICENSE).
"""BUSINESS RULES of ShackProvision (pure functions, no database, no Redis).

What a provisioning job is, which parameters each job type accepts, how many vCPUs it
needs from the client's quota, and the list of steps the worker will carry out.
Because these are plain functions they are easy to unit test (see tests/).
"""
import re

SEED_CLIENTS = [   # the first 6 clients; new ones arrive through engagement.created events

    {"code": "CL-001", "name": "Zenith Retail Pvt Ltd", "engagement_id": "ENG-2026-101", "email": "sanjay.rao@zenithretail.example", "vcpu_quota": 64},
    {"code": "CL-002", "name": "PayWave Fintech", "engagement_id": "ENG-2026-102", "email": "divya.menon@paywave.example", "vcpu_quota": 96},
    {"code": "CL-003", "name": "Medisync Health", "engagement_id": "ENG-2026-103", "email": "anil.kumar@medisync.example", "vcpu_quota": 48},
    {"code": "CL-004", "name": "Orbit Logistics", "engagement_id": "ENG-2026-104", "email": "prakash.jain@orbitlogistics.example", "vcpu_quota": 16},
    {"code": "CL-005", "name": "EduSpark Learning", "engagement_id": "ENG-2026-105", "email": "ritu.sharma@eduspark.example", "vcpu_quota": 32},
    {"code": "CL-006", "name": "Bharat Telecom Labs", "engagement_id": "ENG-2026-106", "email": "vikas.nair@bharattelecom.example", "vcpu_quota": 64},
]
DEFAULT_VCPU_QUOTA = 32   # quota for a new client, until account management changes it

SIZE_VCPU = {"small": 2, "medium": 4, "large": 8}
ENVIRONMENTS = ["dev", "qa", "staging", "prod"]

JOB_TYPES = {
    "VM": {
        "label": "Virtual machines",
        "description": "Linux or Windows VMs with private IPs, monitoring agent and a CMDB entry.",
        "options": {"count": [1, 10], "size": list(SIZE_VCPU), "os": ["Ubuntu 24.04", "RHEL 9", "Windows Server 2022"]},
    },
    "K8S_NAMESPACE": {
        "label": "Kubernetes namespace",
        "description": "A namespace on the client's cluster with CPU/memory quota and RBAC for their team.",
        "options": {"namespace": "lowercase letters, digits and '-'", "cpu_cores": [1, 32], "memory_gb": [1, 128]},
    },
    "DATABASE": {
        "label": "Managed database",
        "description": "PostgreSQL or MySQL instance with automated backups and an application user.",
        "options": {"engine": ["PostgreSQL 16", "MySQL 8"], "size": list(SIZE_VCPU), "backups": [True, False]},
    },
}

NAMESPACE_RE = re.compile(r"^[a-z0-9]([-a-z0-9]{0,38}[a-z0-9])?$")   # Kubernetes DNS-1123 label


def _in_range(value, lo, hi):
    try:
        return lo <= int(value) <= hi
    except (TypeError, ValueError):
        return False


def validate_job(job: dict):
    """Returns an error message, or None when the job request is valid.
    (Whether the client exists is checked against the database by the API.)"""
    for field in ("client_code", "job_type", "environment", "requested_by"):
        if not str(job.get(field) or "").strip():
            return f"Missing field: {field}"
    if job["job_type"] not in JOB_TYPES:
        return "Unknown job type"
    if job["environment"] not in ENVIRONMENTS:
        return f"Environment must be one of {', '.join(ENVIRONMENTS)}"
    p = job.get("params") or {}
    if job["job_type"] == "VM":
        if not _in_range(p.get("count"), 1, 10):
            return "VM count must be between 1 and 10"
        if p.get("size") not in SIZE_VCPU:
            return "VM size must be small, medium or large"
        if p.get("os") not in JOB_TYPES["VM"]["options"]["os"]:
            return "Unknown operating system"
    if job["job_type"] == "K8S_NAMESPACE":
        if not NAMESPACE_RE.match(str(p.get("namespace", ""))):
            return "Namespace must be lowercase letters, digits and '-' (max 40 characters)"
        if not _in_range(p.get("cpu_cores"), 1, 32):
            return "CPU cores must be between 1 and 32"
        if not _in_range(p.get("memory_gb"), 1, 128):
            return "Memory must be between 1 and 128 GB"
    if job["job_type"] == "DATABASE":
        if p.get("engine") not in JOB_TYPES["DATABASE"]["options"]["engine"]:
            return "Engine must be PostgreSQL 16 or MySQL 8"
        if p.get("size") not in SIZE_VCPU:
            return "Database size must be small, medium or large"
    return None


def vcpu_needed(job_type: str, params: dict) -> int:
    """How many vCPUs of the client's quota this job will use."""
    if job_type == "VM":
        return int(params["count"]) * SIZE_VCPU[params["size"]]
    if job_type == "K8S_NAMESPACE":
        return int(params["cpu_cores"])
    if job_type == "DATABASE":
        return SIZE_VCPU[params["size"]]
    return 0


def plan_steps(job_type: str, params: dict):
    """The steps the worker runs, in order: [(name, seconds), ...]."""
    if job_type == "VM":
        return [
            ("Validate request", 1),
            ("Check vCPU quota", 1),
            ("Allocate private IP addresses", 2),
            (f"Create {params['count']} virtual machine(s)", 2 + int(params["count"])),
            ("Install monitoring agent", 2),
            ("Register in CMDB", 1),
        ]
    if job_type == "K8S_NAMESPACE":
        return [
            ("Validate request", 1),
            ("Check vCPU quota", 1),
            (f"Create namespace {params['namespace']}", 2),
            ("Apply ResourceQuota and LimitRange", 2),
            ("Create RBAC RoleBinding for client team", 2),
            ("Register in CMDB", 1),
        ]
    steps = [
        ("Validate request", 1),
        ("Check vCPU quota", 1),
        (f"Create {params['engine']} instance", 4),
    ]
    if params.get("backups", True):
        steps.append(("Configure automated backups", 2))
    steps += [("Create application user", 1), ("Register in CMDB", 1)]
    return steps
