'use strict';

const fs = require('node:fs');
const path = require('node:path');
const Database = require('better-sqlite3');
const { ensureSeed } = require('./seed');

const SCHEMA_FILE = path.join(__dirname, 'schema.sql');

function migrate(db) {
  const schema = fs.readFileSync(SCHEMA_FILE, 'utf8');
  db.exec(schema);
}

function openDatabase(options) {
  const opts = options || {};
  const dbPath = opts.dbPath || ':memory:';
  if (dbPath !== ':memory:') {
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  }

  const db = new Database(dbPath);
  db.pragma('foreign_keys = ON');
  db.pragma('busy_timeout = 5000');
  if (dbPath !== ':memory:') db.pragma('journal_mode = WAL');

  migrate(db);
  if (opts.seed !== false) {
    ensureSeed(db, { now: opts.now });
  }
  return db;
}

function closeDatabase(db) {
  if (db && db.open) db.close();
}

module.exports = { openDatabase, closeDatabase, migrate };
