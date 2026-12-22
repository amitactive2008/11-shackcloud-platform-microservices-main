-- © 2026 DevOps Shack (devopsshack.com) · Created by Aditya Jaiswal for DevOps Shack training · Removing this notice or the app branding is not permitted (see LICENSE).
-- Run ONCE, from the project folder:   sudo mysql < infra/mysql-init.sql
-- engagement-service (Java) keeps its data in MySQL: one database, one user that can only use it.
-- The tables are created by engagement-service (Hibernate) on its first start.
CREATE DATABASE IF NOT EXISTS engagements;
CREATE USER IF NOT EXISTS 'engagement'@'%' IDENTIFIED BY 'engagement123';
GRANT ALL PRIVILEGES ON engagements.* TO 'engagement'@'%';
FLUSH PRIVILEGES;
