const Database = require('better-sqlite3');
const path = require('path');
const bcrypt = require('bcryptjs');

const db = new Database(path.join(__dirname, 'tasks.db'));
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    name       TEXT NOT NULL,
    email      TEXT UNIQUE NOT NULL,
    password   TEXT NOT NULL,
    avatar_url TEXT,
    created_at TEXT DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS projects (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    owner_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name        TEXT NOT NULL,
    description TEXT,
    color       TEXT DEFAULT '#38bdf8',
    created_at  TEXT DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS tasks (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    project_id  INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    title       TEXT NOT NULL,
    description TEXT,
    status      TEXT DEFAULT 'todo' CHECK(status IN ('todo','in_progress','review','done')),
    priority    TEXT DEFAULT 'medium' CHECK(priority IN ('low','medium','high','urgent')),
    due_date    TEXT,
    position    INTEGER DEFAULT 0,
    created_at  TEXT DEFAULT (datetime('now')),
    updated_at  TEXT DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS tags (
    id    INTEGER PRIMARY KEY AUTOINCREMENT,
    name  TEXT UNIQUE NOT NULL,
    color TEXT DEFAULT '#a78bfa'
  );

  CREATE TABLE IF NOT EXISTS task_tags (
    task_id INTEGER REFERENCES tasks(id) ON DELETE CASCADE,
    tag_id  INTEGER REFERENCES tags(id) ON DELETE CASCADE,
    PRIMARY KEY (task_id, tag_id)
  );
`);

// Seed demo user + project
const existing = db.prepare("SELECT id FROM users WHERE email = 'demo@taskmanager.io'").get();
if (!existing) {
  const hash = bcrypt.hashSync('demo1234', 10);
  const userId = db.prepare("INSERT INTO users (name, email, password) VALUES (?, ?, ?)").run('Demo User', 'demo@taskmanager.io', hash).lastInsertRowid;
  const projId = db.prepare("INSERT INTO projects (owner_id, name, description, color) VALUES (?, ?, ?, ?)").run(userId, 'Portfolio Redesign', 'Rebuild the personal portfolio with new animations', '#38bdf8').lastInsertRowid;

  const insertTask = db.prepare("INSERT INTO tasks (project_id, title, status, priority, position) VALUES (?, ?, ?, ?, ?)");
  insertTask.run(projId, 'Research design trends', 'done', 'medium', 0);
  insertTask.run(projId, 'Create wireframes', 'done', 'high', 1);
  insertTask.run(projId, 'Write HTML/CSS structure', 'in_progress', 'high', 2);
  insertTask.run(projId, 'Add animations & interactions', 'todo', 'medium', 3);
  insertTask.run(projId, 'Cross-browser testing', 'todo', 'low', 4);
  insertTask.run(projId, 'Deploy to GitHub Pages', 'todo', 'urgent', 5);

  ['bug', 'feature', 'design', 'backend'].forEach(tag =>
    db.prepare("INSERT OR IGNORE INTO tags (name) VALUES (?)").run(tag)
  );
}

module.exports = db;
