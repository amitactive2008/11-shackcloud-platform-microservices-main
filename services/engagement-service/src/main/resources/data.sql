-- Seed data. INSERT IGNORE skips rows that already exist, so this is safe to run on every start.
INSERT IGNORE INTO clients (code, name, contact_name, email, industry) VALUES
 ('CL-001', 'Zenith Retail Pvt Ltd',  'Sanjay Rao',   'sanjay.rao@zenithretail.example',      'Retail'),
 ('CL-002', 'PayWave Fintech',        'Divya Menon',  'divya.menon@paywave.example',          'Fintech'),
 ('CL-003', 'Medisync Health',        'Anil Kumar',   'anil.kumar@medisync.example',          'Healthcare'),
 ('CL-004', 'Orbit Logistics',        'Prakash Jain', 'prakash.jain@orbitlogistics.example',  'Logistics'),
 ('CL-005', 'EduSpark Learning',      'Ritu Sharma',  'ritu.sharma@eduspark.example',         'EdTech'),
 ('CL-006', 'Bharat Telecom Labs',    'Vikas Nair',   'vikas.nair@bharattelecom.example',     'Telecom');
INSERT IGNORE INTO engagements (id, client_code, title, status, monthly_value, quote_number, account_owner, started_on) VALUES
 ('ENG-2026-101', 'CL-001', 'Managed Kubernetes for e-commerce checkout', 'ACTIVE',     185000, NULL, 'neha', '2026-02-01'),
 ('ENG-2026-102', 'CL-002', 'PCI-DSS hardened payments platform',          'ACTIVE',     320000, NULL, 'neha', '2026-03-15'),
 ('ENG-2026-103', 'CL-003', 'HIPAA-ready patient records hosting',         'ACTIVE',     145000, NULL, 'neha', '2026-05-01'),
 ('ENG-2026-104', 'CL-004', 'Fleet tracking platform on VMs',              'ACTIVE',      98000, NULL, 'neha', '2026-06-10'),
 ('ENG-2026-105', 'CL-005', 'Exam-season autoscaling',                     'ONBOARDING',  76000, NULL, 'neha', '2026-10-20'),
 ('ENG-2026-106', 'CL-006', '5G lab environments',                         'PAUSED',      54000, NULL, 'neha', '2026-08-05');
