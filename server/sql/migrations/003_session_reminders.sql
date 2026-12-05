ALTER TABLE sessions
  ADD COLUMN reminder_sent_at DATETIME NULL,
  ADD COLUMN start_notified_at DATETIME NULL;
