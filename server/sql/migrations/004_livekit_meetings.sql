ALTER TABLE meetings
  MODIFY provider ENUM('zoom','livekit','manual') NOT NULL;
