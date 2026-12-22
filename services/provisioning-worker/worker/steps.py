# © 2026 DevOps Shack (devopsshack.com) · Created by Aditya Jaiswal for DevOps Shack training · Removing this notice or the app branding is not permitted (see LICENSE).
"""BUSINESS RULES the worker applies while running a job (pure functions, easy to unit test).

- the vCPU quota check: a client may not use more vCPUs than its contract allows
- which resources a finished job leaves behind in the inventory (the CMDB)
"""
SIZE_VCPU = {"small": 2, "medium": 4, "large": 8}


class StepFailed(Exception):
    """Raised when a step cannot complete. The job is marked FAILED with this message."""


def check_quota(quota: int, used: int, needed: int) -> None:
    """Raise StepFailed when the job would take the client over its vCPU quota."""
    if used + needed > quota:
        raise StepFailed(
            f"vCPU quota exceeded: this job needs {needed} vCPU, the client already uses {used} of {quota}. "
            f"Raise a quota increase or choose a smaller size."
        )


def resource_rows(job_number: str, client_code: str, job_type: str, environment: str, params: dict):
    """[(name, type, vcpu, details), ...] registered in the CMDB when the job succeeds."""
    short = client_code.replace("CL-", "c")
    if job_type == "VM":
        return [(f"vm-{short}-{environment}-{job_number[-4:]}-{i + 1:02d}", "VM", SIZE_VCPU[params["size"]],
                 {"size": params["size"], "os": params["os"]}) for i in range(int(params["count"]))]
    if job_type == "K8S_NAMESPACE":
        return [(params["namespace"], "K8S_NAMESPACE", int(params["cpu_cores"]),
                 {"cpu_cores": params["cpu_cores"], "memory_gb": params["memory_gb"]})]
    return [(f"db-{short}-{environment}-{job_number[-4:]}", "DATABASE", SIZE_VCPU[params["size"]],
             {"engine": params["engine"], "size": params["size"], "backups": params.get("backups", True)})]
