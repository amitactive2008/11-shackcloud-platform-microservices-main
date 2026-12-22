# © 2026 DevOps Shack (devopsshack.com) · Created by Aditya Jaiswal for DevOps Shack training · Removing this notice or the app branding is not permitted (see LICENSE).
# =====================================================================
#  UNIT TESTS for the worker rules (shackworker/steps.py): the vCPU quota
#  check and what a finished job registers in the CMDB.
#  No PostgreSQL, no Redis.  Run with:  pytest
# =====================================================================
import pytest

from worker.steps import StepFailed, check_quota, resource_rows


def test_job_within_quota_passes():
    check_quota(quota=16, used=12, needed=4)        # exactly 16 - allowed


def test_job_over_quota_fails_with_a_clear_message():
    with pytest.raises(StepFailed, match="vCPU quota exceeded"):
        check_quota(quota=16, used=12, needed=8)


def test_vm_job_registers_one_resource_per_vm():
    rows = resource_rows("JOB-1005", "CL-001", "VM", "qa", {"count": 2, "size": "medium", "os": "Ubuntu 24.04"})
    assert [r[0] for r in rows] == ["vm-c001-qa-1005-01", "vm-c001-qa-1005-02"]
    assert all(r[2] == 4 for r in rows)            # medium = 4 vCPU each


def test_namespace_job_registers_the_namespace():
    rows = resource_rows("JOB-1007", "CL-002", "K8S_NAMESPACE", "dev", {"namespace": "payments-dev", "cpu_cores": 4, "memory_gb": 8})
    assert rows[0][0] == "payments-dev"
    assert rows[0][1] == "K8S_NAMESPACE"


def test_database_job_registers_one_database():
    rows = resource_rows("JOB-1010", "CL-005", "DATABASE", "prod", {"engine": "MySQL 8", "size": "large", "backups": True})
    assert len(rows) == 1 and rows[0][0] == "db-c005-prod-1010" and rows[0][2] == 8
