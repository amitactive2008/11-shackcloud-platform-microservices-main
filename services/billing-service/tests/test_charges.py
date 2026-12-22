# © 2026 DevOps Shack (devopsshack.com) · Created by Aditya Jaiswal for DevOps Shack training · Removing this notice or the app branding is not permitted (see LICENSE).
# UNIT TESTS for the billing rules (app/charges.py). No PostgreSQL, no RabbitMQ.  Run: pytest
from datetime import date
from decimal import Decimal

from app.charges import current_period, due_date, invoice_number, monthly_charge, totals


def test_a_medium_vm_costs_13140_a_month():
    desc, amount = monthly_charge({"type": "VM", "name": "vm-c001-qa-3003-01", "details": {"size": "medium", "os": "Ubuntu 24.04"}})
    assert amount == Decimal("13140.00")
    assert "vm-c001-qa-3003-01" in desc


def test_a_namespace_is_priced_by_cpu_and_memory():
    _, amount = monthly_charge({"type": "K8S_NAMESPACE", "name": "payments", "details": {"cpu_cores": 4, "memory_gb": 8}})
    assert amount == Decimal("7600.00")          # 4 x 1,500 + 8 x 200


def test_database_backups_cost_extra():
    base = {"type": "DATABASE", "name": "db-1", "details": {"engine": "MySQL 8", "size": "small", "backups": False}}
    with_backups = {**base, "details": {**base["details"], "backups": True}}
    assert monthly_charge(with_backups)[1] - monthly_charge(base)[1] == Decimal("2500.00")


def test_totals_add_18_percent_gst():
    assert totals([Decimal("10000"), Decimal("3140")]) == (Decimal("13140.00"), Decimal("2365.20"), Decimal("15505.20"))


def test_invoices_are_due_15_days_after_issue():
    assert due_date(date(2026, 12, 1)) == date(2026, 12, 16)


def test_invoice_numbers_and_periods():
    assert invoice_number("2026-12", 7) == "INV-2026-12-007"
    assert current_period(date(2026, 12, 17)) == "2026-12"
