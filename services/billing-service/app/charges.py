# © 2026 DevOps Shack (devopsshack.com) · Created by Aditya Jaiswal for DevOps Shack training · Removing this notice or the app branding is not permitted (see LICENSE).
"""BILLING RULES (pure functions, unit tested).

What a provisioned resource costs per month, GST, invoice numbers and dates.
"""
from datetime import date, timedelta
from decimal import ROUND_HALF_UP, Decimal

GST_RATE = Decimal("0.18")        # 18% GST on IT services in India
PAYMENT_TERMS_DAYS = 15
VM_MONTHLY = {"small": Decimal("4745"), "medium": Decimal("13140"), "large": Decimal("26280")}
DB_MONTHLY = {"small": Decimal("9000"), "medium": Decimal("18000"), "large": Decimal("36000")}
DB_BACKUPS_MONTHLY = Decimal("2500")
K8S_PER_CORE = Decimal("1500")
K8S_PER_GB = Decimal("200")


def money(value) -> Decimal:
    return Decimal(str(value)).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)


def monthly_charge(resource: dict):
    """(description, monthly amount) for one resource.provisioned event."""
    t, d = resource["type"], resource.get("details", {})
    if t == "VM":
        return f"Virtual machine {d['size']} ({d.get('os', '')}) - {resource['name']}", money(VM_MONTHLY[d["size"]])
    if t == "K8S_NAMESPACE":
        amount = K8S_PER_CORE * int(d["cpu_cores"]) + K8S_PER_GB * int(d["memory_gb"])
        return f"Kubernetes namespace {resource['name']} ({d['cpu_cores']} CPU / {d['memory_gb']} GB)", money(amount)
    if t == "DATABASE":
        amount = DB_MONTHLY[d["size"]] + (DB_BACKUPS_MONTHLY if d.get("backups") else 0)
        return f"Managed {d['engine']} {d['size']}{' + backups' if d.get('backups') else ''} - {resource['name']}", money(amount)
    raise ValueError(f"Unknown resource type: {t}")


def totals(amounts):
    subtotal = money(sum((Decimal(str(a)) for a in amounts), Decimal("0")))
    gst = money(subtotal * GST_RATE)
    return subtotal, gst, money(subtotal + gst)


def current_period(today: date | None = None) -> str:
    return (today or date.today()).strftime("%Y-%m")


def due_date(issued: date) -> date:
    return issued + timedelta(days=PAYMENT_TERMS_DAYS)


def invoice_number(period: str, sequence: int) -> str:
    return f"INV-{period}-{sequence:03d}"
