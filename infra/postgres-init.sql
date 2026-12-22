-- © 2026 DevOps Shack (devopsshack.com) · Created by Aditya Jaiswal for DevOps Shack training · Removing this notice or the app branding is not permitted (see LICENSE).
-- Run ONCE, from the project folder:   sudo -u postgres psql < infra/postgres-init.sql
-- Database-per-service: three databases, three users. Each service only knows its own login.
CREATE USER quote        WITH PASSWORD 'quote123';
CREATE USER provisioning WITH PASSWORD 'provisioning123';
CREATE USER billing      WITH PASSWORD 'billing123';
CREATE DATABASE quotes       OWNER quote;
CREATE DATABASE provisioning OWNER provisioning;
CREATE DATABASE billing      OWNER billing;
