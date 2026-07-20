/* ── db.js — Database layer supporting MySQL and SQLite ────────────────── */
require("dotenv").config();
const mysql = require("mysql2/promise");
const path = require("path");
const fs = require("fs");
const initSqlJs = require("sql.js");

const DB_TYPE = process.env.DB_TYPE || "sqlite";
const DB_PATH = path.join(__dirname, "data", "edutech.db");

let db = null; // Database instance (MySQL pool or sql.js)
let isMySQL = DB_TYPE === "mysql";

// ── MySQL Connection Pool ─────────────────────────────────────────────
let mysqlPool = null;

async function initMySQLPool() {
  if (mysqlPool) return mysqlPool;

  mysqlPool = mysql.createPool({
    host: process.env.MYSQL_HOST || "localhost",
    port: process.env.MYSQL_PORT || 3306,
    user: process.env.MYSQL_USER || "root",
    password: process.env.MYSQL_PASSWORD || "",
    database: process.env.MYSQL_DATABASE || "edutech_chat",
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0,
  });

  return mysqlPool;
}

// ── MySQL Queries ────────────────────────────────────────────────────
async function runMySQL(query, params = []) {
  const pool = await initMySQLPool();
  const connection = await pool.getConnection();
  try {
    const [result] = await connection.execute(query, params);
    return result;
  } finally {
    connection.release();
  }
}

async function queryMySQL(query, params = []) {
  const pool = await initMySQLPool();
  const connection = await pool.getConnection();
  try {
    const [rows] = await connection.execute(query, params);
    return rows;
  } finally {
    connection.release();
  }
}

// ── SQLite Persist ───────────────────────────────────────────────────
function persistDb() {
  if (isMySQL) return; // No persistence for MySQL
  const data = db.export();
  const buf = Buffer.from(data);
  fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
  fs.writeFileSync(DB_PATH, buf);
}

// ── Init Database ────────────────────────────────────────────────────
async function initDb() {
  if (isMySQL) {
    console.log("🗄️  Initializing MySQL database...");
    await initMySQLPool();

    // Create tables if they don't exist
    try {
      await runMySQL(`
        CREATE TABLE IF NOT EXISTS users (
          id         INT AUTO_INCREMENT PRIMARY KEY,
          username   VARCHAR(50) UNIQUE NOT NULL,
          email      VARCHAR(100) UNIQUE NOT NULL,
          password   VARCHAR(255) NOT NULL,
          created_at BIGINT NOT NULL,
          INDEX idx_username (username),
          INDEX idx_email (email)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
      `);

      await runMySQL(`
        CREATE TABLE IF NOT EXISTS chats (
          id         VARCHAR(255) PRIMARY KEY,
          title      VARCHAR(255) NOT NULL DEFAULT 'New chat',
          model      VARCHAR(100) NOT NULL DEFAULT 'openai',
          user_id    INT,
          created_at BIGINT NOT NULL,
          updated_at BIGINT NOT NULL,
          FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
          INDEX idx_updated_at (updated_at),
          INDEX idx_user_id (user_id)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
      `);

      await runMySQL(`
        CREATE TABLE IF NOT EXISTS messages (
          id         INT AUTO_INCREMENT PRIMARY KEY,
          chat_id    VARCHAR(255) NOT NULL,
          role       ENUM('user','assistant','system') NOT NULL,
          content    LONGTEXT NOT NULL,
          created_at BIGINT NOT NULL,
          FOREIGN KEY (chat_id) REFERENCES chats(id) ON DELETE CASCADE,
          INDEX idx_chat_id (chat_id),
          INDEX idx_created_at (created_at)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
      `);

      console.log("✅ MySQL database initialized successfully");
    } catch (err) {
      console.error("❌ Error creating MySQL tables:", err.message);
      throw err;
    }
  } else {
    // SQLite initialization
    const SQL = await initSqlJs();

    fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });

    if (fs.existsSync(DB_PATH)) {
      const fileBuffer = fs.readFileSync(DB_PATH);
      db = new SQL.Database(fileBuffer);
      console.log("📂 Loaded existing SQLite database from", DB_PATH);
    } else {
      db = new SQL.Database();
      console.log("🆕 Created new SQLite database at", DB_PATH);
    }

    // Create tables
    db.run(`
      CREATE TABLE IF NOT EXISTS users (
        id         INTEGER PRIMARY KEY AUTOINCREMENT,
        username   TEXT UNIQUE NOT NULL,
        email      TEXT UNIQUE NOT NULL,
        password   TEXT NOT NULL,
        created_at INTEGER NOT NULL
      );
    `);

    db.run(`
      CREATE TABLE IF NOT EXISTS chats (
        id         TEXT PRIMARY KEY,
        title      TEXT NOT NULL DEFAULT 'New chat',
        model      TEXT NOT NULL DEFAULT 'openai',
        user_id    INTEGER,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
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
    console.log("✅ SQLite database initialized successfully");
  }
}

// ── User Operations ──────────────────────────────────────────────────
async function createUser(username, email, password) {
  const now = Date.now();
  if (isMySQL) {
    const result = await runMySQL(
      "INSERT INTO users (username, email, password, created_at) VALUES (?, ?, ?, ?)",
      [username, email, password, now],
    );
    return result.insertId;
  } else {
    db.run(
      "INSERT INTO users (username, email, password, created_at) VALUES (?, ?, ?, ?)",
      [username, email, password, now],
    );
    persistDb();
    const result = db.exec("SELECT last_insert_rowid() as id");
    return result[0].values[0][0];
  }
}

async function getUserByUsername(username) {
  if (isMySQL) {
    const rows = await queryMySQL("SELECT * FROM users WHERE username = ?", [username]);
    return rows.length > 0 ? rows[0] : null;
  } else {
    try {
      const result = db.exec("SELECT * FROM users WHERE username = ?", [username]);
      return result.length > 0 && result[0].values.length > 0
        ? toObject(result[0].values[0], result[0].columns)
        : null;
    } catch (err) {
      console.error("Error fetching user by username:", err);
      return null;
    }
  }
}

async function getUserByEmail(email) {
  if (isMySQL) {
    const rows = await queryMySQL("SELECT * FROM users WHERE email = ?", [email]);
    return rows.length > 0 ? rows[0] : null;
  } else {
    try {
      const result = db.exec("SELECT * FROM users WHERE email = ?", [email]);
      return result.length > 0 && result[0].values.length > 0
        ? toObject(result[0].values[0], result[0].columns)
        : null;
    } catch (err) {
      console.error("Error fetching user by email:", err);
      return null;
    }
  }
}

async function getUserById(userId) {
  if (isMySQL) {
    const rows = await queryMySQL("SELECT * FROM users WHERE id = ?", [userId]);
    return rows.length > 0 ? rows[0] : null;
  } else {
    try {
      const result = db.exec("SELECT * FROM users WHERE id = ?", [userId]);
      return result.length > 0 && result[0].values.length > 0
        ? toObject(result[0].values[0], result[0].columns)
        : null;
    } catch (err) {
      console.error("Error fetching user by id:", err);
      return null;
    }
  }
}

// ── Chat Operations ──────────────────────────────────────────────────
async function getAllChats(userId = null) {
  if (isMySQL) {
    const query = userId 
      ? "SELECT * FROM chats WHERE user_id = ? ORDER BY updated_at DESC"
      : "SELECT * FROM chats ORDER BY updated_at DESC";
    const params = userId ? [userId] : [];
    const rows = await queryMySQL(query, params);
    return rows;
  } else {
    try {
      const query = userId 
        ? "SELECT * FROM chats WHERE user_id = ? ORDER BY updated_at DESC"
        : "SELECT * FROM chats ORDER BY updated_at DESC";
      const params = userId ? [userId] : [];
      const result = db.exec(query, params);
      return result.length > 0 ? result[0].values.map(row => toObject(row, result[0].columns)) : [];
    } catch (err) {
      console.error("Error fetching chats:", err);
      return [];
    }
  }
}

async function getChatById(chatId) {
  if (isMySQL) {
    const rows = await queryMySQL("SELECT * FROM chats WHERE id = ?", [chatId]);
    return rows.length > 0 ? rows[0] : null;
  } else {
    try {
      const result = db.exec("SELECT * FROM chats WHERE id = ?", [chatId]);
      return result.length > 0 && result[0].values.length > 0
        ? toObject(result[0].values[0], result[0].columns)
        : null;
    } catch (err) {
      console.error("Error fetching chat:", err);
      return null;
    }
  }
}

async function createChat(id, title, userId = null) {
  const now = Date.now();
  if (isMySQL) {
    await runMySQL(
      "INSERT INTO chats (id, title, user_id, created_at, updated_at) VALUES (?, ?, ?, ?, ?)",
      [id, title, userId, now, now],
    );
  } else {
    db.run(
      "INSERT INTO chats (id, title, user_id, created_at, updated_at) VALUES (?, ?, ?, ?, ?)",
      [id, title, userId, now, now],
    );
    persistDb();
  }
}

async function updateChatTitle(chatId, title) {
  const now = Date.now();
  if (isMySQL) {
    await runMySQL("UPDATE chats SET title = ?, updated_at = ? WHERE id = ?", [
      title,
      now,
      chatId,
    ]);
  } else {
    db.run("UPDATE chats SET title = ?, updated_at = ? WHERE id = ?", [
      title,
      now,
      chatId,
    ]);
    persistDb();
  }
}

async function deleteChat(chatId) {
  if (isMySQL) {
    await runMySQL("DELETE FROM chats WHERE id = ?", [chatId]);
  } else {
    db.run("DELETE FROM chats WHERE id = ?", [chatId]);
    persistDb();
  }
}

// ── Message Operations ───────────────────────────────────────────────
async function getMessages(chatId) {
  if (isMySQL) {
    const rows = await queryMySQL(
      "SELECT * FROM messages WHERE chat_id = ? ORDER BY created_at ASC",
      [chatId],
    );
    return rows;
  } else {
    try {
      const result = db.exec(
        "SELECT * FROM messages WHERE chat_id = ? ORDER BY created_at ASC",
        [chatId],
      );
      return result.length > 0 ? result[0].values.map(row => toObject(row, result[0].columns)) : [];
    } catch (err) {
      console.error("Error fetching messages:", err);
      return [];
    }
  }
}

async function addMessage(chatId, role, content) {
  const now = Date.now();
  if (isMySQL) {
    const result = await runMySQL(
      "INSERT INTO messages (chat_id, role, content, created_at) VALUES (?, ?, ?, ?)",
      [chatId, role, content, now],
    );
    // Update chat's updated_at
    await runMySQL("UPDATE chats SET updated_at = ? WHERE id = ?", [
      now,
      chatId,
    ]);
    return result.insertId;
  } else {
    db.run(
      "INSERT INTO messages (chat_id, role, content, created_at) VALUES (?, ?, ?, ?)",
      [chatId, role, content, now],
    );
    db.run("UPDATE chats SET updated_at = ? WHERE id = ?", [now, chatId]);
    persistDb();
  }
}

async function clearMessages(chatId) {
  const now = Date.now();
  if (isMySQL) {
    await runMySQL("DELETE FROM messages WHERE chat_id = ?", [chatId]);
    await runMySQL("UPDATE chats SET updated_at = ? WHERE id = ?", [
      now,
      chatId,
    ]);
  } else {
    db.run("DELETE FROM messages WHERE chat_id = ?", [chatId]);
    db.run("UPDATE chats SET updated_at = ? WHERE id = ?", [now, chatId]);
    persistDb();
  }
}

// ── Helper to convert SQLite rows to objects ──────────────────────────
function toObject(row, columns) {
  // For SQLite results, convert arrays to objects based on actual column names
  const obj = {};
  for (let i = 0; i < columns.length && i < row.length; i++) {
    obj[columns[i]] = row[i];
  }
  return obj;
}

// ── Exports ───────────────────────────────────────────────────────────
module.exports = {
  initDb,
  createUser,
  getUserByUsername,
  getUserByEmail,
  getUserById,
  getAllChats,
  getChatById,
  createChat,
  updateChatTitle,
  deleteChat,
  getMessages,
  addMessage,
  clearMessages,
};
