ALTER TABLE users
  MODIFY password_hash VARCHAR(100) NULL,
  ADD COLUMN firebase_uid VARCHAR(128) NULL,
  ADD UNIQUE KEY uq_users_firebase_uid (firebase_uid);
