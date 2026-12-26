// Schema history. Only ever append: existing libraries replay what they are missing.
const MIGRATIONS = [
  `CREATE TABLE projects (
     id TEXT PRIMARY KEY, title TEXT NOT NULL, created_at TEXT NOT NULL,
     updated_at TEXT NOT NULL, deleted_at TEXT);
   CREATE TABLE documents (
     id TEXT PRIMARY KEY, project_id TEXT NOT NULL REFERENCES projects(id),
     parent_id TEXT REFERENCES documents(id),
     kind TEXT NOT NULL CHECK (kind IN ('document','section')),
     area TEXT NOT NULL CHECK (area IN ('manuscript','notes','research')),
     title TEXT NOT NULL, doc_type TEXT NOT NULL, status TEXT NOT NULL,
     content TEXT NOT NULL, word_count INTEGER NOT NULL DEFAULT 0,
     char_count INTEGER NOT NULL DEFAULT 0, position INTEGER NOT NULL,
     created_at TEXT NOT NULL, updated_at TEXT NOT NULL, deleted_at TEXT);
   CREATE INDEX documents_project ON documents(project_id);
   CREATE TABLE revisions (
     id TEXT PRIMARY KEY, document_id TEXT NOT NULL REFERENCES documents(id),
     title TEXT NOT NULL, content TEXT NOT NULL, created_at TEXT NOT NULL);
   CREATE INDEX revisions_document ON revisions(document_id, created_at);
   CREATE TABLE assets (
     id TEXT PRIMARY KEY, project_id TEXT NOT NULL REFERENCES projects(id),
     file TEXT NOT NULL, name TEXT NOT NULL, mime TEXT NOT NULL,
     width INTEGER NOT NULL, height INTEGER NOT NULL,
     in_reference INTEGER NOT NULL DEFAULT 0, caption TEXT NOT NULL DEFAULT '',
     created_at TEXT NOT NULL);
   -- Reserved for the personal-library integration: a link from anything here
   -- to anything in another app, with a local snapshot so it survives offline.
   CREATE TABLE external_links (
     id TEXT PRIMARY KEY, source_type TEXT NOT NULL, source_id TEXT NOT NULL,
     target_app TEXT NOT NULL, target_type TEXT NOT NULL, target_id TEXT NOT NULL,
     snapshot TEXT, created_at TEXT NOT NULL);`,
  // 2: optional cover image for the library shelf.
  `ALTER TABLE projects ADD COLUMN cover_asset_id TEXT;`,
  // 3: canvas boards, and passages kept as references.
  `CREATE TABLE boards (
     id TEXT PRIMARY KEY, project_id TEXT NOT NULL REFERENCES projects(id), title TEXT NOT NULL,
     data TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL, deleted_at TEXT);
   CREATE TABLE snippets (
     id TEXT PRIMARY KEY, project_id TEXT NOT NULL REFERENCES projects(id),
     document_id TEXT REFERENCES documents(id), text TEXT NOT NULL, created_at TEXT NOT NULL);`,
  // 4: the cloth colour of a cover without a picture.
  `ALTER TABLE projects ADD COLUMN cover_style TEXT;`,
]

module.exports = { MIGRATIONS }
