/* ── db.js — SQLite database layer for EDU TECH Chat ─────────────── */
const path = require("path");
const fs = require("fs");
const initSqlJs = require("sql.js");

const DB_PATH = path.join(__dirname, "data", "edutech.db");

let db = null; // sql.js Database instance

// ── Persist db to disk ────────────────────────────────────────────────
function persistDb() {
  const data = db.export();
  const buf = Buffer.from(data);
  fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
  fs.writeFileSync(DB_PATH, buf);
}

// ── Init — load or create database ───────────────────────────────────
async function initDb() {
  const SQL = await initSqlJs();

  fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });

  if (fs.existsSync(DB_PATH)) {
    const fileBuffer = fs.readFileSync(DB_PATH);
    db = new SQL.Database(fileBuffer);
    console.log("📂 Loaded existing database from", DB_PATH);
  } else {
    db = new SQL.Database();
    console.log("🆕 Created new database at", DB_PATH);
  }

  // Create tables
  db.run(`
    CREATE TABLE IF NOT EXISTS chats (
      id         TEXT PRIMARY KEY,
      title      TEXT NOT NULL DEFAULT 'New chat',
      model      TEXT NOT NULL DEFAULT 'openai',
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    );
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS messages (
      id         INTEGER PRIMARY KEY AUTOINCREMENT,
      chat_id    TEXT NOT NULL,
      role       TEXT NOT NULL CHECK(role IN ('user','assistant','system')),
      content    TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      FOREIGN KEY (chat_id) REFERENCES chats(id) ON DELETE CASCADE
    );
  `);

  persistDb();
  console.log("✅ Database ready");
}

// ── Chats CRUD ────────────────────────────────────────────────────────

function createChat({ id, title = "New chat", model = "openai" }) {
  const now = Date.now();
  db.run(
    `INSERT INTO chats (id, title, model, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?)`,
    [id, title, model, now, now],
  );
  persistDb();
  return getChatById(id);
}

function getAllChats() {
  const stmt = db.prepare(`SELECT * FROM chats ORDER BY updated_at DESC`);
  const rows = [];
  while (stmt.step()) rows.push(stmt.getAsObject());
  stmt.free();
  return rows;
}

function getChatById(id) {
  const stmt = db.prepare(`SELECT * FROM chats WHERE id = ?`);
  stmt.bind([id]);
  const row = stmt.step() ? stmt.getAsObject() : null;
  stmt.free();
  return row;
}

function updateChatTitle(id, title) {
  db.run(`UPDATE chats SET title = ?, updated_at = ? WHERE id = ?`, [
    title,
    Date.now(),
    id,
  ]);
  persistDb();
}

function updateChatTimestamp(id) {
  db.run(`UPDATE chats SET updated_at = ? WHERE id = ?`, [Date.now(), id]);
  persistDb();
}

function deleteChat(id) {
  db.run(`DELETE FROM messages WHERE chat_id = ?`, [id]);
  db.run(`DELETE FROM chats    WHERE id       = ?`, [id]);
  persistDb();
}

// ── Messages CRUD ─────────────────────────────────────────────────────

function addMessage({ chatId, role, content }) {
  db.run(
    `INSERT INTO messages (chat_id, role, content, created_at)
     VALUES (?, ?, ?, ?)`,
    [chatId, role, content, Date.now()],
  );
  persistDb();
}

function getMessages(chatId) {
  const stmt = db.prepare(
    `SELECT * FROM messages WHERE chat_id = ? ORDER BY created_at ASC`,
  );
  stmt.bind([chatId]);
  const rows = [];
  while (stmt.step()) rows.push(stmt.getAsObject());
  stmt.free();
  return rows;
}

function clearMessages(chatId) {
  db.run(`DELETE FROM messages WHERE chat_id = ?`, [chatId]);
  persistDb();
}

module.exports = {
  initDb,
  createChat,
  getAllChats,
  getChatById,
  updateChatTitle,
  updateChatTimestamp,
  deleteChat,
  addMessage,
  getMessages,
  clearMessages,
};
