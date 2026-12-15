
const fs = require("node:fs");
const path = require("node:path");
const Database = require("better-sqlite3");

const dataDirectory = path.join(__dirname, "..", "data");
const databasePath = path.join(dataDirectory, "eduplanner.sqlite");
const schemaPath = path.join(__dirname, "schema.sql");

fs.mkdirSync(dataDirectory, { recursive: true });

const database = new Database(databasePath);

database.pragma("foreign_keys = ON");

database.exec(`
  CREATE TABLE IF NOT EXISTS tasks (
    id INTEGER PRIMARY KEY,
    title TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'planned',
    due_date TEXT,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  )
`);

function hasColumn(tableName, columnName) {
  return database
    .prepare(`PRAGMA table_info(${tableName})`)
    .all()
    .some((column) => column.name === columnName);
}

if (!hasColumn("tasks", "user_id")) {
  database.exec(`
    ALTER TABLE tasks
    ADD COLUMN user_id INTEGER REFERENCES users(id) ON DELETE CASCADE
  `);
}

database.exec(fs.readFileSync(schemaPath, "utf8"));

module.exports = database;
