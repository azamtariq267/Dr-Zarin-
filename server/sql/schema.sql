-- ZarinCare MySQL 8 schema (idempotent). Run in MySQL Workbench or with `npm run migrate`.
-- Character set utf8mb4. All dates/times for appointments are Pakistan local time (Asia/Karachi);
-- created_at / updated_at columns are UTC.

CREATE TABLE IF NOT EXISTS users (
  id            VARCHAR(40)  NOT NULL PRIMARY KEY,
  role          ENUM('patient','doctor','trainee','admin') NOT NULL,
  name          VARCHAR(120) NOT NULL,
  email         VARCHAR(190) NOT NULL,
  phone         VARCHAR(20)  NOT NULL,
  password_hash VARCHAR(100) NOT NULL,
  verified      TINYINT(1)   NOT NULL DEFAULT 0,
  status        ENUM('pending','approved','rejected') NOT NULL DEFAULT 'approved',
  pmdc          VARCHAR(20)  NULL,
  specialization VARCHAR(190) NULL,
  hospital      VARCHAR(190) NULL,
  kyc           JSON         NULL,
  photo         VARCHAR(120) NULL,
  created_at    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_users_email (email),
  UNIQUE KEY uq_users_phone (phone),
  UNIQUE KEY uq_users_pmdc (pmdc),
  KEY idx_users_role (role, status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS patient_profiles (
  user_id VARCHAR(40) NOT NULL PRIMARY KEY,
  dob VARCHAR(20) NULL, gender VARCHAR(20) NULL, address VARCHAR(255) NULL, city VARCHAR(80) NULL,
  blood_group VARCHAR(5) NULL, allergies TEXT NULL, conditions TEXT NULL,
  emergency_name VARCHAR(120) NULL, emergency_phone VARCHAR(30) NULL, notify JSON NULL,
  CONSTRAINT fk_pp_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS trainee_profiles (
  user_id VARCHAR(40) NOT NULL PRIMARY KEY,
  institution VARCHAR(190) NULL, training_level VARCHAR(80) NULL, notes TEXT NULL,
  CONSTRAINT fk_tp_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS doctor_profiles (
  user_id VARCHAR(40) NOT NULL PRIMARY KEY,
  fee INT NOT NULL DEFAULT 3000,
  education VARCHAR(255) NULL, experience VARCHAR(80) NULL, workplace VARCHAR(190) NULL,
  location VARCHAR(190) NULL, bio TEXT NULL,
  settings JSON NULL,
  certificates LONGTEXT NULL, gallery LONGTEXT NULL,
  CONSTRAINT fk_dp_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS centers (
  id VARCHAR(40) NOT NULL PRIMARY KEY,
  name VARCHAR(190) NOT NULL, city VARCHAR(80) NOT NULL DEFAULT '', address VARCHAR(255) NOT NULL,
  map_query VARCHAR(255) NOT NULL, phone VARCHAR(40) NOT NULL DEFAULT '',
  active TINYINT(1) NOT NULL DEFAULT 1,
  schedule JSON NULL,
  latitude DECIMAL(9,6) NULL, longitude DECIMAL(9,6) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Weekly consultation hours per center. center_id 'online' is the virtual Zoom "center".
CREATE TABLE IF NOT EXISTS availability_weekly (
  doctor_id VARCHAR(40) NOT NULL, center_id VARCHAR(40) NOT NULL,
  slot_mins SMALLINT NOT NULL DEFAULT 30, days JSON NOT NULL,
  PRIMARY KEY (doctor_id, center_id),
  CONSTRAINT fk_aw_doc FOREIGN KEY (doctor_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS time_off (
  id VARCHAR(40) NOT NULL PRIMARY KEY, doctor_id VARCHAR(40) NOT NULL, center_id VARCHAR(40) NULL,
  from_date DATE NOT NULL, to_date DATE NOT NULL, reason VARCHAR(40) NOT NULL, note VARCHAR(200) NOT NULL DEFAULT '',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_to_doc (doctor_id, from_date, to_date),
  CONSTRAINT fk_to_doc FOREIGN KEY (doctor_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS appointments (
  id VARCHAR(30) NOT NULL PRIMARY KEY,
  doctor_id VARCHAR(40) NOT NULL, patient_id VARCHAR(40) NOT NULL,
  center_id VARCHAR(40) NULL, center_name VARCHAR(190) NOT NULL DEFAULT '',
  mode ENUM('in_person','online') NOT NULL DEFAULT 'in_person',
  appt_date DATE NOT NULL, appt_time TIME NOT NULL, duration_min SMALLINT NOT NULL DEFAULT 30,
  type VARCHAR(60) NOT NULL DEFAULT 'Consultation', notes VARCHAR(500) NOT NULL DEFAULT '',
  status ENUM('pending','confirmed','checked-in','in-consultation','completed','cancelled','no-show') NOT NULL DEFAULT 'pending',
  follow_up_of VARCHAR(30) NULL, fee_waived TINYINT(1) NOT NULL DEFAULT 0,
  deleted_at DATETIME NULL, created_by VARCHAR(40) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  -- Database-level guard against double booking: one live appointment per doctor, date and time.
  slot_key VARCHAR(100) GENERATED ALWAYS AS (IF(status IN ('cancelled','no-show') OR deleted_at IS NOT NULL, NULL, CONCAT(doctor_id,'|',appt_date,'|',appt_time))) STORED,
  UNIQUE KEY uq_appt_slot (slot_key),
  KEY idx_appt_doc (doctor_id, appt_date), KEY idx_appt_pat (patient_id, appt_date),
  CONSTRAINT fk_appt_doc FOREIGN KEY (doctor_id) REFERENCES users(id),
  CONSTRAINT fk_appt_pat FOREIGN KEY (patient_id) REFERENCES users(id),
  CONSTRAINT fk_appt_center FOREIGN KEY (center_id) REFERENCES centers(id) ON DELETE SET NULL,
  CONSTRAINT fk_appt_followup FOREIGN KEY (follow_up_of) REFERENCES appointments(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS appointment_events (
  id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY, appointment_id VARCHAR(30) NOT NULL, actor_id VARCHAR(40) NULL,
  action VARCHAR(30) NOT NULL, details JSON NULL, created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_ae_appt (appointment_id),
  CONSTRAINT fk_ae_appt FOREIGN KEY (appointment_id) REFERENCES appointments(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Education sessions (classes, conferences, public sessions)
CREATE TABLE IF NOT EXISTS sessions (
  id VARCHAR(40) NOT NULL PRIMARY KEY, title VARCHAR(190) NOT NULL, description TEXT NULL,
  type ENUM('conference','lecture','training','awareness','patient-education','consultation','other') NOT NULL DEFAULT 'lecture',
  host_id VARCHAR(40) NOT NULL, presenter VARCHAR(120) NOT NULL DEFAULT '',
  start_at DATETIME NOT NULL, duration_min SMALLINT NOT NULL DEFAULT 60, timezone VARCHAR(40) NOT NULL DEFAULT 'Asia/Karachi',
  access ENUM('public','trainees','selected') NOT NULL DEFAULT 'trainees',
  status ENUM('draft','scheduled','live','completed','cancelled') NOT NULL DEFAULT 'draft',
  chat_enabled TINYINT(1) NOT NULL DEFAULT 1,
  recording_url VARCHAR(500) NULL, recording_access ENUM('public','trainees','selected','none') NOT NULL DEFAULT 'none',
  summary TEXT NULL, deleted_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_sess_start (start_at), KEY idx_sess_status (status, access),
  CONSTRAINT fk_sess_host FOREIGN KEY (host_id) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS session_participants (
  session_id VARCHAR(40) NOT NULL, user_id VARCHAR(40) NOT NULL, invited_by VARCHAR(40) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (session_id, user_id),
  CONSTRAINT fk_spart_s FOREIGN KEY (session_id) REFERENCES sessions(id) ON DELETE CASCADE,
  CONSTRAINT fk_spart_u FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- One meeting per appointment or per session. start_url is the host-only link and is never sent to patients/trainees.
CREATE TABLE IF NOT EXISTS meetings (
  id VARCHAR(40) NOT NULL PRIMARY KEY,
  provider ENUM('zoom','livekit','manual') NOT NULL, provider_meeting_id VARCHAR(40) NULL,
  join_url VARCHAR(600) NOT NULL, start_url TEXT NULL, passcode VARCHAR(40) NULL,
  topic VARCHAR(190) NOT NULL DEFAULT '', start_at DATETIME NOT NULL, duration_min SMALLINT NOT NULL DEFAULT 30,
  timezone VARCHAR(40) NOT NULL DEFAULT 'Asia/Karachi',
  status ENUM('scheduled','live','ended','cancelled') NOT NULL DEFAULT 'scheduled',
  appointment_id VARCHAR(30) NULL, session_id VARCHAR(40) NULL, created_by VARCHAR(40) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_meet_appt (appointment_id), UNIQUE KEY uq_meet_sess (session_id),
  CONSTRAINT fk_meet_appt FOREIGN KEY (appointment_id) REFERENCES appointments(id) ON DELETE CASCADE,
  CONSTRAINT fk_meet_sess FOREIGN KEY (session_id) REFERENCES sessions(id) ON DELETE CASCADE,
  CONSTRAINT chk_meet_one CHECK ((appointment_id IS NULL) <> (session_id IS NULL))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS payments (
  id VARCHAR(30) NOT NULL PRIMARY KEY, appointment_id VARCHAR(30) NULL,
  patient_id VARCHAR(40) NOT NULL, doctor_id VARCHAR(40) NOT NULL,
  service VARCHAR(60) NOT NULL, pay_date DATE NOT NULL, amount INT NOT NULL,
  status ENUM('unpaid','verifying','paid','failed','refunded') NOT NULL DEFAULT 'unpaid',
  method VARCHAR(20) NULL, txn_id VARCHAR(60) NULL, paid_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_pay_pat (patient_id), KEY idx_pay_doc (doctor_id),
  CONSTRAINT fk_pay_appt FOREIGN KEY (appointment_id) REFERENCES appointments(id) ON DELETE SET NULL,
  CONSTRAINT fk_pay_pat FOREIGN KEY (patient_id) REFERENCES users(id),
  CONSTRAINT fk_pay_doc FOREIGN KEY (doctor_id) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS records (
  id VARCHAR(40) NOT NULL PRIMARY KEY, patient_id VARCHAR(40) NOT NULL, doctor_id VARCHAR(40) NULL,
  type VARCHAR(60) NOT NULL, rec_date DATE NOT NULL, diagnosis VARCHAR(255) NULL, treatment VARCHAR(255) NULL, notes TEXT NULL,
  KEY idx_rec_pat (patient_id),
  CONSTRAINT fk_rec_pat FOREIGN KEY (patient_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS prescriptions (
  id VARCHAR(40) NOT NULL PRIMARY KEY, patient_id VARCHAR(40) NOT NULL,
  medicine VARCHAR(190) NOT NULL, dosage VARCHAR(80) NULL, frequency VARCHAR(80) NULL, duration VARCHAR(80) NULL,
  rx_date DATE NOT NULL, doctor_name VARCHAR(120) NULL, status VARCHAR(20) NOT NULL DEFAULT 'Active',
  KEY idx_rx_pat (patient_id),
  CONSTRAINT fk_rx_pat FOREIGN KEY (patient_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS tests (
  id VARCHAR(40) NOT NULL PRIMARY KEY, patient_id VARCHAR(40) NOT NULL,
  name VARCHAR(190) NOT NULL, test_date DATE NOT NULL, status VARCHAR(30) NULL, result VARCHAR(255) NULL,
  KEY idx_test_pat (patient_id),
  CONSTRAINT fk_test_pat FOREIGN KEY (patient_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS notifications (
  id VARCHAR(40) NOT NULL PRIMARY KEY, user_id VARCHAR(40) NOT NULL,
  text VARCHAR(500) NOT NULL, link VARCHAR(200) NOT NULL DEFAULT '', is_read TINYINT(1) NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, KEY idx_notif_user (user_id, created_at),
  CONSTRAINT fk_notif_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS otps (
  user_id VARCHAR(40) NOT NULL PRIMARY KEY, hash CHAR(64) NOT NULL, expires BIGINT NOT NULL, attempts INT NOT NULL DEFAULT 0, sent_at BIGINT NOT NULL,
  CONSTRAINT fk_otp_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS resets (
  user_id VARCHAR(40) NOT NULL PRIMARY KEY, hash CHAR(64) NOT NULL, expires BIGINT NOT NULL,
  CONSTRAINT fk_reset_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS testimonials (
  id VARCHAR(40) NOT NULL PRIMARY KEY, name VARCHAR(120) NOT NULL, procedure_name VARCHAR(120) NOT NULL DEFAULT 'Patient',
  rating TINYINT NOT NULL, comment TEXT NOT NULL,
  status ENUM('pending','approved','rejected') NOT NULL DEFAULT 'pending', featured TINYINT(1) NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS counters (
  name VARCHAR(20) NOT NULL, yr SMALLINT NOT NULL, value INT NOT NULL DEFAULT 0, PRIMARY KEY (name, yr)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
