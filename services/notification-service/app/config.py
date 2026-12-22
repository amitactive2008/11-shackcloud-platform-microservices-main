# © 2026 DevOps Shack (devopsshack.com) · Created by Aditya Jaiswal for DevOps Shack training · Removing this notice or the app branding is not permitted (see LICENSE).
"""CONFIGURATION from environment variables (defaults match the services installed on the VM, see the README)."""
import os

PORT = int(os.getenv("PORT", "9007"))
RABBITMQ_URL = os.getenv("RABBITMQ_URL", "amqp://shack:shack123@localhost:5672")
SMTP_HOST = os.getenv("SMTP_HOST", "localhost")   # Mailpit: a fake mail server, inbox at http://localhost:8025
SMTP_PORT = int(os.getenv("SMTP_PORT", "1025"))
