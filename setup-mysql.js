#!/usr/bin/env node

/**
 * MySQL Setup Script for EDU TECH Chat
 * Run this script to create the MySQL database and tables
 *
 * Usage: node setup-mysql.js
 */

require("dotenv").config();
const mysql = require("mysql2/promise");

const MYSQL_HOST = process.env.MYSQL_HOST || "localhost";
const MYSQL_PORT = process.env.MYSQL_PORT || 3306;
const MYSQL_USER = process.env.MYSQL_USER || "root";
const MYSQL_PASSWORD = process.env.MYSQL_PASSWORD || "";
const MYSQL_DATABASE = process.env.MYSQL_DATABASE || "edutech_chat";

async function setupDatabase() {
  console.log("🗄️  EDU TECH MySQL Setup Script");
  console.log("================================\n");

  try {
    // Connect to MySQL without database (to create the database)
    console.log(`📱 Connecting to MySQL at ${MYSQL_HOST}:${MYSQL_PORT}...`);
    const connection = await mysql.createConnection({
      host: MYSQL_HOST,
      port: MYSQL_PORT,
      user: MYSQL_USER,
      password: MYSQL_PASSWORD,
    });

    console.log("✅ Connected to MySQL\n");

    // Create database
    console.log(`📝 Creating database: ${MYSQL_DATABASE}...`);
    await connection.execute(
      `CREATE DATABASE IF NOT EXISTS ${MYSQL_DATABASE} 
       CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;`,
    );
    console.log(`✅ Database created: ${MYSQL_DATABASE}\n`);

    // Select the database
    await connection.execute(`USE ${MYSQL_DATABASE}`);

    // Create chats table
    console.log("📝 Creating chats table...");
    await connection.execute(`
      CREATE TABLE IF NOT EXISTS chats (
        id         VARCHAR(255) PRIMARY KEY,
        title      VARCHAR(255) NOT NULL DEFAULT 'New chat',
        model      VARCHAR(100) NOT NULL DEFAULT 'openai',
        created_at BIGINT NOT NULL,
        updated_at BIGINT NOT NULL,
        INDEX idx_updated_at (updated_at)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);
    console.log("✅ Chats table created\n");

    // Create messages table
    console.log("📝 Creating messages table...");
    await connection.execute(`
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
    console.log("✅ Messages table created\n");

    await connection.end();

    console.log("================================");
    console.log("✅ MySQL Setup Completed!");
    console.log("================================");
    console.log("\n📋 Configuration:");
    console.log(`   Host: ${MYSQL_HOST}`);
    console.log(`   Port: ${MYSQL_PORT}`);
    console.log(`   User: ${MYSQL_USER}`);
    console.log(`   Database: ${MYSQL_DATABASE}`);
    console.log("\n💡 Next steps:");
    console.log("   1. Ensure MySQL is running");
    console.log("   2. Update .env file with your MySQL credentials");
    console.log("   3. Run: npm start");
    console.log("");
  } catch (err) {
    console.error("\n❌ Error during setup:", err.message);
    console.error("\n💡 Troubleshooting:");
    console.error("   • Ensure MySQL is installed and running");
    console.error("   • Check MySQL host, port, user, and password in .env");
    console.error("   • Example .env:");
    console.error("     MYSQL_HOST=localhost");
    console.error("     MYSQL_PORT=3306");
    console.error("     MYSQL_USER=root");
    console.error("     MYSQL_PASSWORD=your_password");
    console.error("     MYSQL_DATABASE=edutech_chat");
    process.exit(1);
  }
}

setupDatabase();
