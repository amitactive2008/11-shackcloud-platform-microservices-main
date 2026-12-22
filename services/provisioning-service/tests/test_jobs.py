# © 2026 DevOps Shack (devopsshack.com) · Created by Aditya Jaiswal for DevOps Shack training · Removing this notice or the app branding is not permitted (see LICENSE).
# =====================================================================
#  UNIT TESTS for the job rules (app/jobs.py): validation, vCPU sizing and
#  the steps the worker will run. No PostgreSQL, no Redis.  Run with:  pytest
# =====================================================================
from app.jobs import SEED_CLIENTS, plan_steps, validate_job, vcpu_needed

VM_JOB = {"client_code": "CL-001", "job_type": "VM", "environment": "qa", "requested_by": "Sanjay Rao",
          "params": {"count": 2, "size": "medium", "os": "Ubuntu 24.04"}}


def test_a_complete_vm_job_is_valid():
    assert validate_job(VM_JOB) is None


def test_more_than_10_vms_in_one_job_is_rejected():
    job = {**VM_JOB, "params": {**VM_JOB["params"], "count": 11}}
    assert "between 1 and 10" in validate_job(job)


def test_namespace_must_follow_kubernetes_naming_rules():
    job = {"client_code": "CL-002", "job_type": "K8S_NAMESPACE", "environment": "dev", "requested_by": "Divya",
           "params": {"namespace": "Payments_Dev", "cpu_cores": 4, "memory_gb": 8}}
    assert "lowercase" in validate_job(job)
    job["params"]["namespace"] = "payments-dev"
    assert validate_job(job) is None


def test_vcpu_needed_for_each_job_type():
    assert vcpu_needed("VM", {"count": 3, "size": "medium"}) == 12          # 3 x 4 vCPU
    assert vcpu_needed("K8S_NAMESPACE", {"cpu_cores": 6}) == 6
    assert vcpu_needed("DATABASE", {"size": "large"}) == 8


def test_every_job_starts_with_validation_and_quota_and_ends_in_the_cmdb():
    for job_type, params in [("VM", VM_JOB["params"]),
                             ("K8S_NAMESPACE", {"namespace": "web", "cpu_cores": 2, "memory_gb": 4}),
                             ("DATABASE", {"engine": "MySQL 8", "size": "small", "backups": True})]:
        names = [name for name, _ in plan_steps(job_type, params)]
        assert names[:2] == ["Validate request", "Check vCPU quota"]
        assert names[-1] == "Register in CMDB"


def test_database_without_backups_skips_the_backup_step():
    names = [name for name, _ in plan_steps("DATABASE", {"engine": "PostgreSQL 16", "size": "small", "backups": False})]
    assert "Configure automated backups" not in names


def test_every_seed_client_has_a_quota_and_an_email():
    assert len(SEED_CLIENTS) == 6
    assert all(c["vcpu_quota"] > 0 and "@" in c["email"] for c in SEED_CLIENTS)
