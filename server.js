/* ── EDU TECH Chat — server.js ──────────────────────────── */
require("dotenv").config();

const express = require("express");
const cors = require("cors");
const path = require("path");
const fetch = require("node-fetch");
const { v4: uuidv4 } = require("uuid");
const bcrypt = require("bcrypt");
const session = require("express-session");
const cookieParser = require("cookie-parser");

const db = require("./db-mysql");

const app = express();
const PORT = process.env.PORT || 3000;

// ── Middleware ────────────────────────────────────────────────────────
app.use(cors());
app.use(express.json({ limit: "2mb" }));
app.use(cookieParser());

// Session configuration
app.use(session({
  secret: process.env.SESSION_SECRET || 'edutech-secret-key-change-in-production',
  resave: false,
  saveUninitialized: false,
  cookie: {
    secure: false, // Set to true in production with HTTPS
    maxAge: 24 * 60 * 60 * 1000 // 24 hours
  }
}));

// Serve frontend static files
app.use(express.static(path.join(__dirname, "public")));

// ── Health check ──────────────────────────────────────────────────────
app.get("/api/health", (req, res) => {
  res.json({ status: "ok", timestamp: new Date().toISOString() });
});

// ── Authentication Middleware ─────────────────────────────────────────
function requireAuth(req, res, next) {
  if (!req.session.userId) {
    return res.status(401).json({ error: "Authentication required" });
  }
  next();
}

// ── POST /api/auth/register — Register new user ───────────────────────
app.post("/api/auth/register", async (req, res) => {
  try {
    const { username, email, password } = req.body;
    
    if (!username || !email || !password) {
      return res.status(400).json({ error: "Username, email, and password are required" });
    }
    
    if (password.length < 6) {
      return res.status(400).json({ error: "Password must be at least 6 characters" });
    }
    
    // Check if user already exists
    const existingUser = await db.getUserByUsername(username) || await db.getUserByEmail(email);
    if (existingUser) {
      return res.status(400).json({ error: "Username or email already exists" });
    }
    
    // Hash password
    const hashedPassword = await bcrypt.hash(password, 10);
    
    // Create user
    const userId = await db.createUser(username, email, hashedPassword);
    
    // Set session
    req.session.userId = userId;
    req.session.username = username;
    
    res.status(201).json({ 
      message: "User registered successfully", 
      user: { id: userId, username, email } 
    });
  } catch (err) {
    console.error("POST /api/auth/register error:", err);
    res.status(500).json({ error: err.message });
  }
});

// ── POST /api/auth/login — Login user ─────────────────────────────────
app.post("/api/auth/login", async (req, res) => {
  try {
    const { username, password } = req.body;
    
    if (!username || !password) {
      return res.status(400).json({ error: "Username and password are required" });
    }
    
    // Find user
    const user = await db.getUserByUsername(username);
    if (!user) {
      return res.status(401).json({ error: "Invalid username or password" });
    }
    
    // Verify password
    const validPassword = await bcrypt.compare(password, user.password);
    if (!validPassword) {
      return res.status(401).json({ error: "Invalid username or password" });
    }
    
    // Set session
    req.session.userId = user.id;
    req.session.username = user.username;
    
    res.json({ 
      message: "Login successful", 
      user: { id: user.id, username: user.username, email: user.email } 
    });
  } catch (err) {
    console.error("POST /api/auth/login error:", err);
    res.status(500).json({ error: err.message });
  }
});

// ── POST /api/auth/logout — Logout user ───────────────────────────────
app.post("/api/auth/logout", (req, res) => {
  req.session.destroy((err) => {
    if (err) {
      console.error("Logout error:", err);
      return res.status(500).json({ error: "Logout failed" });
    }
    res.clearCookie('connect.sid');
    res.json({ message: "Logout successful" });
  });
});

// ── GET /api/auth/me — Get current user ────────────────────────────────
app.get("/api/auth/me", (req, res) => {
  if (!req.session.userId) {
    return res.status(401).json({ error: "Not authenticated" });
  }
  
  res.json({ 
    authenticated: true, 
    user: { 
      id: req.session.userId, 
      username: req.session.username 
    } 
  });
});

// ── GET /api/chats — list all chats ───────────────────────────────────
app.get("/api/chats", requireAuth, async (req, res) => {
  try {
    const chats = await db.getAllChats(req.session.userId);
    // Attach last message preview to each chat
    const result = await Promise.all(
      chats.map(async (chat) => {
        const msgs = await db.getMessages(chat.id);
        const last = msgs.filter((m) => m.role !== "system").slice(-1)[0];
        return {
          ...chat,
          messageCount: msgs.length,
          lastMessage: last ? last.content.slice(0, 80) : null,
        };
      }),
    );
    res.json({ chats: result });
  } catch (err) {
    console.error("GET /api/chats error:", err);
    res.status(500).json({ error: err.message });
  }
});

// ── POST /api/chats — create a new chat ───────────────────────────────
app.post("/api/chats", requireAuth, async (req, res) => {
  try {
    const id = uuidv4();
    const title = req.body.title || "New chat";
    const model = req.body.model || process.env.DEFAULT_MODEL || "openai";
    await db.createChat(id, title, req.session.userId);
    const chat = await db.getChatById(id);
    res.status(201).json({ chat });
  } catch (err) {
    console.error("POST /api/chats error:", err);
    res.status(500).json({ error: err.message });
  }
});

// ── GET /api/chats/:id — get chat + messages ──────────────────────────
app.get("/api/chats/:id", requireAuth, async (req, res) => {
  try {
    const chat = await db.getChatById(req.params.id);
    if (!chat) return res.status(404).json({ error: "Chat not found" });
    // Verify user owns this chat
    if (chat.user_id !== req.session.userId) {
      return res.status(403).json({ error: "Access denied" });
    }
    const messages = await db.getMessages(req.params.id);
    res.json({ chat, messages });
  } catch (err) {
    console.error("GET /api/chats/:id error:", err);
    res.status(500).json({ error: err.message });
  }
});

// ── PATCH /api/chats/:id — rename chat ───────────────────────────────
app.patch("/api/chats/:id", requireAuth, async (req, res) => {
  try {
    const chat = await db.getChatById(req.params.id);
    if (!chat) return res.status(404).json({ error: "Chat not found" });
    if (chat.user_id !== req.session.userId) {
      return res.status(403).json({ error: "Access denied" });
    }
    if (req.body.title) await db.updateChatTitle(req.params.id, req.body.title);
    const updated = await db.getChatById(req.params.id);
    res.json({ chat: updated });
  } catch (err) {
    console.error("PATCH /api/chats/:id error:", err);
    res.status(500).json({ error: err.message });
  }
});

// ── DELETE /api/chats/:id — delete chat + messages ────────────────────
app.delete("/api/chats/:id", requireAuth, async (req, res) => {
  try {
    const chat = await db.getChatById(req.params.id);
    if (!chat) return res.status(404).json({ error: "Chat not found" });
    if (chat.user_id !== req.session.userId) {
      return res.status(403).json({ error: "Access denied" });
    }
    await db.deleteChat(req.params.id);
    res.json({ success: true });
  } catch (err) {
    console.error("DELETE /api/chats/:id error:", err);
    res.status(500).json({ error: err.message });
  }
});

// ── DELETE /api/chats/:id/messages — clear messages only ─────────────
app.delete("/api/chats/:id/messages", requireAuth, async (req, res) => {
  try {
    const chat = await db.getChatById(req.params.id);
    if (!chat) return res.status(404).json({ error: "Chat not found" });
    if (chat.user_id !== req.session.userId) {
      return res.status(403).json({ error: "Access denied" });
    }
    await db.clearMessages(req.params.id);
    await db.updateChatTitle(req.params.id, "New chat");
    res.json({ success: true });
  } catch (err) {
    console.error("DELETE /api/chats/:id/messages error:", err);
    res.status(500).json({ error: err.message });
  }
});

// ── POST /api/chats/:id/messages — add a message ───────────────────────
app.post("/api/chats/:id/messages", requireAuth, async (req, res) => {
  try {
    const { role, content } = req.body;
    if (!role || !content) {
      return res.status(400).json({ error: "role and content are required" });
    }
    const chat = await db.getChatById(req.params.id);
    if (!chat) return res.status(404).json({ error: "Chat not found" });
    if (chat.user_id !== req.session.userId) {
      return res.status(403).json({ error: "Access denied" });
    }

    const messageId = await db.addMessage(req.params.id, role, content);
    res.status(201).json({ id: messageId, role, content });
  } catch (err) {
    console.error("POST /api/chats/:id/messages error:", err);
    res.status(500).json({ error: err.message });
  }
});

// ── POST /api/chat — stream AI response ──────────────────────────────
// Body: { chatId, message, model }
app.post("/api/chat", requireAuth, async (req, res) => {
  const { chatId, message, model } = req.body;

  if (!chatId || !message) {
    return res.status(400).json({ error: "chatId and message are required" });
  }

  // Verify chat exists
  const chat = await db.getChatById(chatId);
  if (!chat) return res.status(404).json({ error: "Chat not found" });
  if (chat.user_id !== req.session.userId) {
    return res.status(403).json({ error: "Access denied" });
  }

  // Persist user message
  await db.addMessage(chatId, "user", message);

  // Auto-title on first user message
  const allMsgs = await db.getMessages(chatId);
  const userMsgs = allMsgs.filter((m) => m.role === "user");
  if (userMsgs.length === 1) {
    const title = message.slice(0, 50) + (message.length > 50 ? "…" : "");
    await db.updateChatTitle(chatId, title);
  }

  // Build messages array for AI (keep last 24 turns to stay within limits)
  const history = allMsgs.slice(-24).map((m) => ({
    role: m.role,
    content: m.content,
  }));

  const systemPrompt = {
    role: "system",
    content: `You are EDU TECH AI, a helpful, accurate, and friendly AI assistant specialized in education and technology.
Format your responses using markdown — code blocks for code, **bold** for emphasis, bullet lists for enumerations.
Today is ${new Date().toDateString()}.`,
  };

  const apiMessages = [systemPrompt, ...history];
  const selectedModel =
    model || chat.model || process.env.DEFAULT_MODEL || "openai";

  // ── Set SSE headers ───────────────────────────────────────────────
  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");
  res.setHeader("X-Accel-Buffering", "no"); // disable nginx buffering if behind proxy
  res.flushHeaders();

  let fullResponse = "";

  try {
    let upstream;
    let retries = 0;
    const maxRetries = 2;

    while (retries <= maxRetries) {
      try {
        upstream = await fetch("https://text.pollinations.ai/openai", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            model: selectedModel,
            messages: apiMessages,
            stream: true,
            temperature: parseFloat(process.env.TEMPERATURE || "0.7"),
            max_tokens: parseInt(process.env.MAX_TOKENS || "4096", 10),
            seed: Math.floor(Math.random() * 99999),
          }),
          timeout: 30000,
        });
        break;
      } catch (err) {
        retries++;
        if (retries > maxRetries) throw err;
        console.log(`Retry ${retries}/${maxRetries} for Pollinations API...`);
        await new Promise((r) => setTimeout(r, 1000 * retries));
      }
    }

    if (!upstream.ok) {
      const errText = await upstream.text().catch(() => upstream.statusText);
      const errorMsg =
        upstream.status === 429
          ? "Rate limited. Please wait a moment and try again."
          : `API error ${upstream.status}: ${errText}`;
      console.error(`Upstream API error: ${errorMsg}`);
      res.write(`data: ${JSON.stringify({ error: errorMsg })}\n\n`);
      res.end();
      return;
    }

    // Pipe SSE chunks from Pollinations → client
    const decoder = new (require("string_decoder").StringDecoder)("utf8");
    let buffer = "";

    upstream.body.on("data", (chunk) => {
      buffer += decoder.write(chunk);
      const lines = buffer.split("\n");
      buffer = lines.pop(); // hold incomplete last line

      for (const line of lines) {
        if (!line.startsWith("data: ")) continue;
        const raw = line.slice(6).trim();
        if (raw === "[DONE]") continue;

        try {
          const json = JSON.parse(raw);
          const delta = json.choices?.[0]?.delta?.content;
          if (delta) {
            fullResponse += delta;
            // Forward delta to client
            res.write(`data: ${JSON.stringify({ delta })}\n\n`);
          }
        } catch (_) {
          /* ignore malformed chunks */
        }
      }
    });

    upstream.body.on("end", async () => {
      // Persist complete assistant message
      if (fullResponse.trim()) {
        await db.addMessage(chatId, "assistant", fullResponse);
      }
      // Send DONE with updated chat
      const updatedChat = await db.getChatById(chatId);
      res.write(
        `data: ${JSON.stringify({ done: true, chat: updatedChat })}\n\n`,
      );
      res.end();
    });

    upstream.body.on("error", async (err) => {
      console.error("Upstream stream error:", err.code, err.message);
      // Save partial response if any content was received
      if (fullResponse.trim()) {
        try {
          await db.addMessage(chatId, "assistant", fullResponse);
        } catch (dbErr) {
          console.error("Failed to save partial response:", dbErr.message);
        }
      }
      // Notify client of error
      const errorMsg =
        err.code === "ECONNRESET"
          ? "Connection interrupted by upstream API. Partial response saved."
          : err.message;
      res.write(`data: ${JSON.stringify({ error: errorMsg })}\n\n`);
      res.end();
    });

    // If client disconnects mid-stream, destroy upstream
    req.on("close", async () => {
      upstream.body.destroy();
      // Save partial response if any
      if (fullResponse.trim()) {
        try {
          await db.addMessage(chatId, "assistant", fullResponse);
        } catch (_) {}
      }
    });
  } catch (err) {
    console.error("POST /api/chat error:", err.message);
    res.write(`data: ${JSON.stringify({ error: err.message })}\n\n`);
    res.end();
  }
});

// ── Fallback — serve index.html for any non-API route ─────────────────
app.get("*", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "index.html"));
});

// ── Start server ──────────────────────────────────────────────────────
async function start() {
  await db.initDb();
  app.listen(PORT, () => {
    console.log("");
    console.log("  ╔══════════════════════════════════╗");
    console.log(`  ║  EDU TECH backend running         ║`);
    console.log(`  ║  http://localhost:${PORT}            ║`);
    console.log("  ╚══════════════════════════════════╝");
    console.log("");
  });
}

start().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
