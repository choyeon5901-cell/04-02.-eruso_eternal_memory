-- Expand memorial_rooms.template for longer public template ids (e.g. cloud_pass)
ALTER TABLE memorial_rooms
  MODIFY COLUMN template VARCHAR(32) NOT NULL DEFAULT 'classic';
