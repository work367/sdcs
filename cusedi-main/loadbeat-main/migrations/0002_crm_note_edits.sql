ALTER TABLE crm_notes ADD COLUMN version INTEGER NOT NULL DEFAULT 1;
ALTER TABLE crm_notes ADD COLUMN updated_at TEXT NOT NULL DEFAULT '';
CREATE TRIGGER IF NOT EXISTS crm_note_changed AFTER UPDATE ON crm_notes BEGIN
 INSERT INTO crm_events(entity_type,entity_id,contact_id,summary) VALUES('note',NEW.id,NEW.contact_id,'Note updated');
END;
