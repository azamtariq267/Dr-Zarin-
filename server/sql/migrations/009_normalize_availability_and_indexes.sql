CREATE TABLE IF NOT EXISTS availability_weekly_days (
  doctor_id VARCHAR(40) NOT NULL,
  center_id VARCHAR(40) NOT NULL,
  weekday ENUM('Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday') NOT NULL,
  is_open TINYINT(1) NOT NULL DEFAULT 0,
  start_time TIME NULL,
  end_time TIME NULL,
  break_start TIME NULL,
  break_end TIME NULL,
  PRIMARY KEY (doctor_id, center_id, weekday),
  CONSTRAINT fk_awd_weekly FOREIGN KEY (doctor_id, center_id)
    REFERENCES availability_weekly (doctor_id, center_id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Backfill weekly availability into queryable weekday rows; keep the JSON column as a compatibility mirror.
INSERT IGNORE INTO availability_weekly_days
  (doctor_id, center_id, weekday, is_open, start_time, end_time, break_start, break_end)
SELECT w.doctor_id, w.center_id, d.weekday,
  COALESCE(JSON_UNQUOTE(JSON_EXTRACT(w.days, CONCAT('$.', d.weekday, '.on'))) = 'true', 0),
  NULLIF(JSON_UNQUOTE(JSON_EXTRACT(w.days, CONCAT('$.', d.weekday, '.start'))), ''),
  NULLIF(JSON_UNQUOTE(JSON_EXTRACT(w.days, CONCAT('$.', d.weekday, '.end'))), ''),
  NULLIF(JSON_UNQUOTE(JSON_EXTRACT(w.days, CONCAT('$.', d.weekday, '.breakStart'))), ''),
  NULLIF(JSON_UNQUOTE(JSON_EXTRACT(w.days, CONCAT('$.', d.weekday, '.breakEnd'))), '')
FROM availability_weekly w
CROSS JOIN (
  SELECT 'Monday' AS weekday UNION ALL SELECT 'Tuesday' UNION ALL
  SELECT 'Wednesday' UNION ALL SELECT 'Thursday' UNION ALL
  SELECT 'Friday' UNION ALL SELECT 'Saturday' UNION ALL SELECT 'Sunday'
) d
WHERE JSON_EXTRACT(w.days, CONCAT('$.', d.weekday)) IS NOT NULL;

ALTER TABLE appointments
  DROP INDEX idx_appt_doc,
  DROP INDEX idx_appt_pat,
  ADD INDEX idx_appt_doc (doctor_id, deleted_at, appt_date, appt_time),
  ADD INDEX idx_appt_pat (patient_id, deleted_at, appt_date, appt_time);

ALTER TABLE payments
  DROP INDEX idx_pay_pat,
  DROP INDEX idx_pay_doc,
  ADD INDEX idx_pay_pat (patient_id, created_at),
  ADD INDEX idx_pay_doc (doctor_id, created_at);

ALTER TABLE records
  DROP INDEX idx_rec_pat,
  ADD INDEX idx_rec_pat (patient_id, rec_date);

ALTER TABLE prescriptions
  DROP INDEX idx_rx_pat,
  ADD INDEX idx_rx_pat (patient_id, rx_date);

ALTER TABLE tests
  DROP INDEX idx_test_pat,
  ADD INDEX idx_test_pat (patient_id, test_date);
