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
  // 5: optional sections per project, characters and the links between them.
  // Projects that already exist keep every section they could see before.
  `ALTER TABLE projects ADD COLUMN sections TEXT NOT NULL DEFAULT '';
   UPDATE projects SET sections='notes,research,canvas';
   ALTER TABLE projects ADD COLUMN character_peek INTEGER NOT NULL DEFAULT 0;
   CREATE TABLE characters (
     id TEXT PRIMARY KEY, project_id TEXT NOT NULL REFERENCES projects(id),
     name TEXT NOT NULL, alias TEXT NOT NULL DEFAULT '', role TEXT NOT NULL DEFAULT '',
     summary TEXT NOT NULL DEFAULT '', portrait_asset_id TEXT,
     tags TEXT NOT NULL DEFAULT '[]', fields TEXT NOT NULL DEFAULT '{}',
     position INTEGER NOT NULL, x REAL, y REAL,
     created_at TEXT NOT NULL, updated_at TEXT NOT NULL, deleted_at TEXT);
   CREATE INDEX characters_project ON characters(project_id);
   CREATE TABLE relationships (
     id TEXT PRIMARY KEY, project_id TEXT NOT NULL REFERENCES projects(id),
     from_id TEXT NOT NULL REFERENCES characters(id), to_id TEXT NOT NULL REFERENCES characters(id),
     type TEXT NOT NULL, description TEXT NOT NULL DEFAULT '', directed INTEGER NOT NULL DEFAULT 0,
     created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
   CREATE INDEX relationships_project ON relationships(project_id);`,
  // 6: reusable rich-text passages, independent of their source page.
  `CREATE TABLE drafts (
     id TEXT PRIMARY KEY, project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
     title TEXT NOT NULL, text TEXT NOT NULL, fragment TEXT NOT NULL, created_at TEXT NOT NULL);
   CREATE INDEX drafts_project ON drafts(project_id, created_at);`,
  // 7: library organization is backed up with the books, independently of their edit dates.
  `CREATE TABLE project_groups (id TEXT PRIMARY KEY, name TEXT NOT NULL UNIQUE COLLATE NOCASE);
   CREATE TABLE shelf (
     project_id TEXT PRIMARY KEY REFERENCES projects(id) ON DELETE CASCADE,
     group_id TEXT REFERENCES project_groups(id) ON DELETE SET NULL,
     pinned INTEGER NOT NULL DEFAULT 0, opened_at TEXT);`,
  // 8: optional classification, also for existing projects.
  `CREATE TABLE project_details (
     project_id TEXT PRIMARY KEY REFERENCES projects(id) ON DELETE CASCADE,
     book_type TEXT NOT NULL, genres TEXT NOT NULL);`,
]

module.exports = { MIGRATIONS }
