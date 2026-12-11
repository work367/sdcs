PRAGMA foreign_keys = ON;
CREATE TABLE IF NOT EXISTS crm_contacts (
 id TEXT PRIMARY KEY, name TEXT NOT NULL CHECK(length(name) BETWEEN 1 AND 200),
 phone TEXT UNIQUE, email TEXT NOT NULL DEFAULT '', company TEXT NOT NULL DEFAULT '',
 country TEXT NOT NULL DEFAULT '', city TEXT NOT NULL DEFAULT '', status TEXT NOT NULL DEFAULT 'lead' CHECK(status IN ('lead','qualified','customer','inactive')),
 owner TEXT NOT NULL DEFAULT '', tags TEXT NOT NULL DEFAULT '', source_url TEXT NOT NULL DEFAULT '', evidence TEXT NOT NULL DEFAULT 'Manual entry',
 version INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL, updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS crm_contacts_status ON crm_contacts(status,updated_at DESC);
CREATE INDEX IF NOT EXISTS crm_contacts_company ON crm_contacts(company);
CREATE TABLE IF NOT EXISTS crm_pipelines (
 id TEXT PRIMARY KEY, name TEXT NOT NULL, currency TEXT NOT NULL DEFAULT 'USD', created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS crm_stages (
 id TEXT PRIMARY KEY, pipeline_id TEXT NOT NULL REFERENCES crm_pipelines(id) ON DELETE CASCADE,
 name TEXT NOT NULL, position INTEGER NOT NULL, probability INTEGER NOT NULL CHECK(probability BETWEEN 0 AND 100),
 status TEXT NOT NULL CHECK(status IN ('open','won','lost')), UNIQUE(pipeline_id,position), UNIQUE(id,pipeline_id)
);
CREATE TABLE IF NOT EXISTS crm_deals (
 id TEXT PRIMARY KEY, title TEXT NOT NULL, contact_id TEXT REFERENCES crm_contacts(id) ON DELETE SET NULL,
 pipeline_id TEXT NOT NULL REFERENCES crm_pipelines(id) ON DELETE RESTRICT,
 stage_id TEXT NOT NULL, value_minor INTEGER NOT NULL DEFAULT 0 CHECK(value_minor>=0), expected_close TEXT, owner TEXT NOT NULL DEFAULT '',
 version INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL, updated_at TEXT NOT NULL,
 FOREIGN KEY(stage_id,pipeline_id) REFERENCES crm_stages(id,pipeline_id) ON DELETE RESTRICT
);
CREATE INDEX IF NOT EXISTS crm_deals_pipeline ON crm_deals(pipeline_id,stage_id);
CREATE INDEX IF NOT EXISTS crm_deals_contact ON crm_deals(contact_id);
CREATE TABLE IF NOT EXISTS crm_tasks (
 id TEXT PRIMARY KEY, title TEXT NOT NULL, contact_id TEXT REFERENCES crm_contacts(id) ON DELETE SET NULL,
 deal_id TEXT REFERENCES crm_deals(id) ON DELETE SET NULL, due_date TEXT, priority TEXT NOT NULL DEFAULT 'normal' CHECK(priority IN ('low','normal','high')),
 status TEXT NOT NULL DEFAULT 'open' CHECK(status IN ('open','done')), assignee TEXT NOT NULL DEFAULT '',
 version INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL, updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS crm_tasks_due ON crm_tasks(status,due_date);
CREATE INDEX IF NOT EXISTS crm_tasks_contact ON crm_tasks(contact_id);
CREATE TABLE IF NOT EXISTS crm_notes (
 id TEXT PRIMARY KEY, contact_id TEXT REFERENCES crm_contacts(id) ON DELETE CASCADE,
 deal_id TEXT REFERENCES crm_deals(id) ON DELETE CASCADE, body TEXT NOT NULL, created_at TEXT NOT NULL,
 CHECK((contact_id IS NOT NULL) != (deal_id IS NOT NULL))
);
CREATE INDEX IF NOT EXISTS crm_notes_contact ON crm_notes(contact_id,created_at DESC);
CREATE INDEX IF NOT EXISTS crm_notes_deal ON crm_notes(deal_id,created_at DESC);
CREATE TABLE IF NOT EXISTS crm_events (
 id INTEGER PRIMARY KEY AUTOINCREMENT, entity_type TEXT NOT NULL, entity_id TEXT NOT NULL, contact_id TEXT,
 summary TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT(strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX IF NOT EXISTS crm_events_contact ON crm_events(contact_id,id DESC);
CREATE TRIGGER IF NOT EXISTS crm_contact_added AFTER INSERT ON crm_contacts BEGIN
 INSERT INTO crm_events(entity_type,entity_id,contact_id,summary) VALUES('contact',NEW.id,NEW.id,'Contact created: '||NEW.name);
END;
CREATE TRIGGER IF NOT EXISTS crm_contact_changed AFTER UPDATE ON crm_contacts BEGIN
 INSERT INTO crm_events(entity_type,entity_id,contact_id,summary) VALUES('contact',NEW.id,NEW.id,'Contact updated: '||NEW.name);
END;
CREATE TRIGGER IF NOT EXISTS crm_contact_deleted AFTER DELETE ON crm_contacts BEGIN
 INSERT INTO crm_events(entity_type,entity_id,contact_id,summary) VALUES('contact',OLD.id,OLD.id,'Contact deleted: '||OLD.name);
END;
CREATE TRIGGER IF NOT EXISTS crm_deal_added AFTER INSERT ON crm_deals BEGIN
 INSERT INTO crm_events(entity_type,entity_id,contact_id,summary) VALUES('deal',NEW.id,NEW.contact_id,'Deal created: '||NEW.title);
END;
CREATE TRIGGER IF NOT EXISTS crm_deal_changed AFTER UPDATE ON crm_deals BEGIN
 INSERT INTO crm_events(entity_type,entity_id,contact_id,summary) VALUES('deal',NEW.id,NEW.contact_id,
 CASE WHEN NEW.stage_id!=OLD.stage_id THEN 'Deal moved to '||(SELECT name FROM crm_stages WHERE id=NEW.stage_id)||': '||NEW.title ELSE 'Deal updated: '||NEW.title END);
END;
CREATE TRIGGER IF NOT EXISTS crm_deal_deleted AFTER DELETE ON crm_deals BEGIN
 INSERT INTO crm_events(entity_type,entity_id,contact_id,summary) VALUES('deal',OLD.id,OLD.contact_id,'Deal deleted: '||OLD.title);
END;
CREATE TRIGGER IF NOT EXISTS crm_task_added AFTER INSERT ON crm_tasks BEGIN
 INSERT INTO crm_events(entity_type,entity_id,contact_id,summary) VALUES('task',NEW.id,NEW.contact_id,'Task created: '||NEW.title);
END;
CREATE TRIGGER IF NOT EXISTS crm_task_changed AFTER UPDATE ON crm_tasks BEGIN
 INSERT INTO crm_events(entity_type,entity_id,contact_id,summary) VALUES('task',NEW.id,NEW.contact_id,
 CASE WHEN NEW.status='done' AND OLD.status!='done' THEN 'Task completed: '||NEW.title ELSE 'Task updated: '||NEW.title END);
END;
CREATE TRIGGER IF NOT EXISTS crm_task_deleted AFTER DELETE ON crm_tasks BEGIN
 INSERT INTO crm_events(entity_type,entity_id,contact_id,summary) VALUES('task',OLD.id,OLD.contact_id,'Task deleted: '||OLD.title);
END;
CREATE TRIGGER IF NOT EXISTS crm_note_added AFTER INSERT ON crm_notes BEGIN
 INSERT INTO crm_events(entity_type,entity_id,contact_id,summary) VALUES('note',NEW.id,NEW.contact_id,'Note added to '||CASE WHEN NEW.contact_id IS NOT NULL THEN 'contact' ELSE 'deal' END);
END;
CREATE TRIGGER IF NOT EXISTS crm_note_deleted AFTER DELETE ON crm_notes BEGIN
 INSERT INTO crm_events(entity_type,entity_id,contact_id,summary) VALUES('note',OLD.id,OLD.contact_id,'Note deleted');
END;
INSERT OR IGNORE INTO crm_pipelines(id,name,currency,created_at) VALUES('sales','Sales pipeline','USD',strftime('%Y-%m-%dT%H:%M:%fZ','now'));
INSERT OR IGNORE INTO crm_stages(id,pipeline_id,name,position,probability,status) VALUES
 ('sales:new','sales','New',0,10,'open'),('sales:qualified','sales','Qualified',1,35,'open'),('sales:proposal','sales','Proposal',2,65,'open'),('sales:won','sales','Won',3,100,'won'),('sales:lost','sales','Lost',4,0,'lost');
