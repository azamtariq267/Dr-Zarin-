-- 002: private file storage, media library, site content, audit log, admin role support

CREATE TABLE IF NOT EXISTS files (
  id VARCHAR(40) NOT NULL PRIMARY KEY,
  owner_id VARCHAR(40) NULL,
  purpose ENUM('profile','media','site','document','payment','recording') NOT NULL,
  original_name VARCHAR(200) NOT NULL, mime VARCHAR(100) NOT NULL, size BIGINT NOT NULL,
  storage_name VARCHAR(80) NOT NULL, sha256 CHAR(64) NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_files_storage (storage_name), KEY idx_files_owner (owner_id),
  CONSTRAINT fk_files_owner FOREIGN KEY (owner_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

ALTER TABLE users ADD COLUMN photo_file_id VARCHAR(40) NULL, ADD CONSTRAINT fk_users_photo FOREIGN KEY (photo_file_id) REFERENCES files(id) ON DELETE SET NULL;

CREATE TABLE IF NOT EXISTS media_categories (
  id VARCHAR(40) NOT NULL PRIMARY KEY, name VARCHAR(80) NOT NULL, slug VARCHAR(90) NOT NULL,
  sort_order INT NOT NULL DEFAULT 0, created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_mcat_name (name), UNIQUE KEY uq_mcat_slug (slug)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS media_items (
  id VARCHAR(40) NOT NULL PRIMARY KEY,
  title VARCHAR(190) NOT NULL, description TEXT NULL, alt_text VARCHAR(250) NOT NULL DEFAULT '',
  type ENUM('image','video','document') NOT NULL,
  file_id VARCHAR(40) NOT NULL, category_id VARCHAR(40) NULL,
  visibility ENUM('public','trainees','private') NOT NULL DEFAULT 'private',
  published TINYINT(1) NOT NULL DEFAULT 0, featured TINYINT(1) NOT NULL DEFAULT 0, sort_order INT NOT NULL DEFAULT 0,
  publish_from DATETIME NULL, publish_to DATETIME NULL,
  created_by VARCHAR(40) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_media_pub (published, visibility, featured, sort_order), KEY idx_media_cat (category_id),
  CONSTRAINT fk_media_file FOREIGN KEY (file_id) REFERENCES files(id),
  CONSTRAINT fk_media_cat FOREIGN KEY (category_id) REFERENCES media_categories(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS site_settings (
  skey VARCHAR(60) NOT NULL PRIMARY KEY, value LONGTEXT NOT NULL, updated_by VARCHAR(40) NULL,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS social_links (
  id VARCHAR(40) NOT NULL PRIMARY KEY, platform VARCHAR(30) NOT NULL, label VARCHAR(80) NOT NULL DEFAULT '',
  url VARCHAR(300) NOT NULL, enabled TINYINT(1) NOT NULL DEFAULT 1, sort_order INT NOT NULL DEFAULT 0
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS audit_log (
  id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY, actor_id VARCHAR(40) NULL, action VARCHAR(60) NOT NULL,
  entity VARCHAR(40) NOT NULL, entity_id VARCHAR(60) NULL, details JSON NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, KEY idx_audit_entity (entity, entity_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
