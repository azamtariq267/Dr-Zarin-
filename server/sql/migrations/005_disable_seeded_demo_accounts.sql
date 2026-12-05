ALTER TABLE users
  ADD COLUMN disabled_at DATETIME NULL,
  ADD KEY idx_users_disabled (disabled_at);

UPDATE users
SET disabled_at = UTC_TIMESTAMP()
WHERE id IN ('u_doctor_zarin', 'u_patient_demo', 'u_admin_demo', 'u_trainee_demo')
  AND disabled_at IS NULL;
