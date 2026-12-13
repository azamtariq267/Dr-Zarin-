ALTER TABLE media_items
  ADD COLUMN imagekit_file_id VARCHAR(128) NULL,
  ADD COLUMN imagekit_url VARCHAR(1000) NULL;
