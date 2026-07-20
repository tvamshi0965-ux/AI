/* ── EDU TECH Chat — public/app.js ─────────────────────────────────── */
/* All AI calls go through the local Express backend at /api/          */

// ── Configure marked.js ───────────────────────────────────────────────
marked.setOptions({ breaks: true, gfm: true });

const renderer = new marked.Renderer();
renderer.code = function (code, info) {
  // Handle marked.js 4.x+ API where second parameter is an object
  const lang = typeof info === 'string' ? info : (info?.lang || info?.language || '');
  
  // Ensure code is a string
  const codeStr = typeof code === 'string' ? code : String(code || '');
  
  console.log('Code block detected:', { lang, codeLength: codeStr.length });
  
  const validLang = lang && hljs.getLanguage(lang) ? lang : "plaintext";
  const highlighted = hljs.highlight(codeStr, {
    language: validLang,
  }).value;
  const displayLang = lang || "code";
  return `
<div class="code-block-wrap">
  <div class="code-block-header">
    <span>${displayLang}</span>
    <button class="code-copy-btn" onclick="copyCode(this)">
      <svg width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
        <rect x="9" y="9" width="13" height="13" rx="2"/>
        <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>
      </svg>
      Copy
    </button>
  </div>
  <pre><code class="hljs language-${displayLang}">${highlighted}</code></pre>
</div>`;
};
marked.use({ renderer });

// ── API base (same origin — backend serves frontend) ──────────────────
const API = ""; // empty = same origin, e.g. http://localhost:3000

// ── State ─────────────────────────────────────────────────────────────
let currentUser = null; // {id, username, email}
let isAuthenticated = false;
let chats = []; // [{id, title, model, updated_at, ...}]
let currentChatId = null;
let isStreaming = false;
let abortCtrl = null;

// ── DOM refs ──────────────────────────────────────────────────────────
const chatArea = document.getElementById("chat-area");
const messagesEl = document.getElementById("messages");
const welcomeEl = document.getElementById("welcome");
const userInput = document.getElementById("user-input");
const btnSend = document.getElementById("btn-send");
const btnNewChat = document.getElementById("btn-new-chat");
const btnClearChat = document.getElementById("btn-clear-chat");
const chatHistory = document.getElementById("chat-history");
const topbarTitle = document.getElementById("topbar-title");
const modelSelect = document.getElementById("model-select");
const sidebar = document.getElementById("sidebar");
const sidebarToggle = document.getElementById("btn-sidebar-toggle");
const sidebarOverlay = document.getElementById("sidebar-overlay");
const fileInput = document.getElementById("file-input");
const btnFileUpload = document.getElementById("btn-file-upload");
const btnGenerateImage = document.getElementById("btn-generate-image");

// Authentication DOM refs
const authModal = document.getElementById("auth-modal");
const authForm = document.getElementById("auth-form");
const authTitle = document.getElementById("auth-title");
const authSubtitle = document.getElementById("auth-subtitle");
const authSubmit = document.getElementById("auth-submit");
const authSwitchBtn = document.getElementById("auth-switch-btn");
const authSwitchText = document.getElementById("auth-switch-text");
const authError = document.getElementById("auth-error");
const emailGroup = document.getElementById("email-group");
const emailInput = document.getElementById("email");
const usernameInput = document.getElementById("username");
const passwordInput = document.getElementById("password");
const btnLogout = document.getElementById("btn-logout");

// ── Init ──────────────────────────────────────────────────────────────
async function init() {
  await checkAuth();
  setupAuthListeners();
  if (isAuthenticated) {
    await loadChats();
    if (chats.length === 0) {
      await createNewChat();
    } else {
      await loadChat(chats[0].id);
    }
  } else {
    showAuthModal();
  }
  setupSuggestions();
  userInput.focus();
}

// ── API helpers ───────────────────────────────────────────────────────
async function apiFetch(endpoint, options = {}) {
  const res = await fetch(API + endpoint, {
    headers: { "Content-Type": "application/json", ...options.headers },
    ...options,
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: res.statusText }));
    throw new Error(err.error || `HTTP ${res.status}`);
  }
  return res.json();
}

// ── Authentication functions ───────────────────────────────────────────
async function checkAuth() {
  try {
    const data = await apiFetch("/api/auth/me");
    currentUser = data.user;
    isAuthenticated = true;
    updateUserUI();
  } catch (err) {
    currentUser = null;
    isAuthenticated = false;
  }
}

function showAuthModal() {
  authModal.classList.add("visible");
  authError.classList.remove("visible");
  passwordInput.value = "";
}

function hideAuthModal() {
  authModal.classList.remove("visible");
  authError.classList.remove("visible");
  authForm.reset();
}

function updateUserUI() {
  const userDisplay = document.querySelector(".username");
  if (currentUser) {
    userDisplay.textContent = currentUser.username;
  }
}

let isLoginMode = true;

function setupAuthListeners() {
  authForm.addEventListener("submit", handleAuthSubmit);
  authSwitchBtn.addEventListener("click", toggleAuthMode);
  btnLogout.addEventListener("click", logout);
}

function toggleAuthMode() {
  isLoginMode = !isLoginMode;
  if (isLoginMode) {
    authTitle.textContent = "Welcome to EDU TECH";
    authSubtitle.textContent = "Sign in to continue";
    authSubmit.textContent = "Sign In";
    authSwitchText.textContent = "Don't have an account?";
    authSwitchBtn.textContent = "Sign Up";
    emailGroup.style.display = "none";
    emailInput.required = false;
  } else {
    authTitle.textContent = "Create Account";
    authSubtitle.textContent = "Sign up to get started";
    authSubmit.textContent = "Sign Up";
    authSwitchText.textContent = "Already have an account?";
    authSwitchBtn.textContent = "Sign In";
    emailGroup.style.display = "flex";
    emailInput.required = true;
  }
  authError.classList.remove("visible");
}

async function handleAuthSubmit(e) {
  e.preventDefault();
  authError.classList.remove("visible");
  authSubmit.disabled = true;

  const username = usernameInput.value.trim();
  const password = passwordInput.value;
  const email = emailInput.value.trim();

  try {
    if (isLoginMode) {
      await login(username, password);
    } else {
      await register(username, email, password);
    }
  } catch (err) {
    showError(err.message);
  } finally {
    authSubmit.disabled = false;
  }
}

async function login(username, password) {
  const data = await apiFetch("/api/auth/login", {
    method: "POST",
    body: JSON.stringify({ username, password }),
  });
  currentUser = data.user;
  isAuthenticated = true;
  hideAuthModal();
  updateUserUI();
  await loadChats();
  if (chats.length === 0) {
    await createNewChat();
  } else {
    await loadChat(chats[0].id);
  }
  console.log("Login successful, currentChatId:", currentChatId);
}

async function register(username, email, password) {
  const data = await apiFetch("/api/auth/register", {
    method: "POST",
    body: JSON.stringify({ username, email, password }),
  });
  currentUser = data.user;
  isAuthenticated = true;
  hideAuthModal();
  updateUserUI();
  await createNewChat();
}

async function logout() {
  try {
    await apiFetch("/api/auth/logout", { method: "POST" });
  } catch (err) {
    console.error("Logout error:", err);
  }
  currentUser = null;
  isAuthenticated = false;
  chats = [];
  currentChatId = null;
  messagesEl.innerHTML = "";
  showWelcome();
  showAuthModal();
  renderHistory();
}

function showError(message) {
  authError.textContent = message;
  authError.classList.add("visible");
}

// ── Load all chats from backend ───────────────────────────────────────
async function loadChats() {
  try {
    const data = await apiFetch("/api/chats");
    chats = data.chats || [];
    renderHistory();
  } catch (err) {
    console.error("Failed to load chats:", err.message);
    showToast("Could not reach server. Is it running?");
  }
}

// ── Create new chat on backend ────────────────────────────────────────
async function createNewChat() {
  try {
    const data = await apiFetch("/api/chats", {
      method: "POST",
      body: JSON.stringify({ model: modelSelect.value }),
    });
    chats.unshift(data.chat);
    currentChatId = data.chat.id;
    renderHistory();
    showWelcome();
    topbarTitle.textContent = "EDU TECH";
    userInput.focus();
  } catch (err) {
    showToast("Failed to create chat: " + err.message);
  }
}

// ── Load a specific chat and its messages ─────────────────────────────
async function loadChat(id) {
  try {
    const data = await apiFetch(`/api/chats/${id}`);
    currentChatId = id;
    showMessages();
    messagesEl.innerHTML = "";
    data.messages.forEach((m) => {
      if (m.role === "user") appendUserMessage(m.content, false);
      if (m.role === "assistant") appendAIMessage(m.content, false);
    });
    topbarTitle.textContent = data.chat.title;
    scrollBottom(false);
    renderHistory();
  } catch (err) {
    showToast("Failed to load chat: " + err.message);
  }
}

// ── Delete a chat ─────────────────────────────────────────────────────
async function deleteChat(id, e) {
  e.stopPropagation();
  try {
    await apiFetch(`/api/chats/${id}`, { method: "DELETE" });
    chats = chats.filter((c) => c.id !== id);
    if (currentChatId === id) {
      if (chats.length > 0) await loadChat(chats[0].id);
      else await createNewChat();
    }
    renderHistory();
  } catch (err) {
    showToast("Failed to delete chat: " + err.message);
  }
}

// ── Render sidebar history ────────────────────────────────────────────
function renderHistory() {
  chatHistory.innerHTML = "";
  if (chats.length === 0) {
    chatHistory.innerHTML =
      '<p style="padding:10px 14px;font-size:12.5px;color:var(--text-muted)">No chats yet</p>';
    return;
  }
  chats.forEach((chat) => {
    const item = document.createElement("div");
    item.className =
      "history-item" + (chat.id === currentChatId ? " active" : "");
    item.innerHTML = `
      <svg class="history-icon" width="15" height="15" fill="none" stroke="currentColor"
           stroke-width="2" viewBox="0 0 24 24">
        <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>
      </svg>
      <span class="history-title">${escapeHtml(chat.title)}</span>
      <button class="history-delete" title="Delete chat">
        <svg width="13" height="13" fill="none" stroke="currentColor"
             stroke-width="2" viewBox="0 0 24 24">
          <path d="M18 6L6 18M6 6l12 12" stroke-linecap="round"/>
        </svg>
      </button>`;
    item
      .querySelector(".history-delete")
      .addEventListener("click", (e) => deleteChat(chat.id, e));
    item.addEventListener("click", () => {
      if (!isStreaming) {
        loadChat(chat.id);
        closeSidebarMobile();
      }
    });
    chatHistory.appendChild(item);
  });
}

// ── UI state helpers ──────────────────────────────────────────────────
function showWelcome() {
  welcomeEl.style.display = "";
  messagesEl.innerHTML = "";
}
function showMessages() {
  welcomeEl.style.display = "none";
}
function scrollBottom(smooth = true) {
  chatArea.scrollTo({
    top: chatArea.scrollHeight,
    behavior: smooth ? "smooth" : "instant",
  });
}
function escapeHtml(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

// ── Suggestion cards ──────────────────────────────────────────────────
function setupSuggestions() {
  document.querySelectorAll(".suggestion-card").forEach((card) => {
    card.addEventListener("click", () => {
      userInput.value = card.dataset.prompt;
      userInput.dispatchEvent(new Event("input"));
      handleSend();
    });
  });
}

// ── Input auto-resize ─────────────────────────────────────────────────
userInput.addEventListener("input", () => {
  userInput.style.height = "auto";
  userInput.style.height = Math.min(userInput.scrollHeight, 200) + "px";
  btnSend.disabled = !userInput.value.trim() || isStreaming;
});

userInput.addEventListener("keydown", (e) => {
  if (e.key === "Enter" && !e.shiftKey) {
    e.preventDefault();
    if (!btnSend.disabled) handleSend();
  }
});

btnSend.addEventListener("click", () => {
  if (isStreaming) stopGeneration();
  else handleSend();
});

btnNewChat.addEventListener("click", () => {
  if (!isStreaming) createNewChat();
});

btnClearChat.addEventListener("click", async () => {
  if (!isStreaming && currentChatId) {
    try {
      await apiFetch(`/api/chats/${currentChatId}/messages`, {
        method: "DELETE",
      });
      // update local title
      const idx = chats.findIndex((c) => c.id === currentChatId);
      if (idx !== -1) chats[idx].title = "New chat";
      showWelcome();
      topbarTitle.textContent = "EDU TECH";
      renderHistory();
    } catch (err) {
      showToast("Failed to clear: " + err.message);
    }
  }
});

// ── File upload ───────────────────────────────────────────────────────
btnFileUpload.addEventListener("click", () => {
  fileInput.click();
});

fileInput.addEventListener("change", async (e) => {
  const file = e.target.files[0];
  if (!file) return;

  try {
    const reader = new FileReader();
    reader.onload = async (event) => {
      let analysisText = "";

      if (file.type.includes("image")) {
        // For images: convert to base64 and send for visual analysis
        const base64 = event.target.result;
        analysisText = `Please analyze this image in detail: ${file.name}`;

        appendUserMessage(`📎 Image uploaded: ${file.name}\n\n${analysisText}`);

        // Send with image content for analysis
        await handleFileAnalysis(analysisText, file, base64);
      } else if (
        file.type === "application/pdf" ||
        file.name.endsWith(".pdf")
      ) {
        // For PDF: extract text and send for analysis
        const arrayBuffer = event.target.result;
        analysisText = `Please analyze this PDF document (${file.name}). Extract key information, summarize content, and provide insights.`;

        appendUserMessage(`📄 PDF uploaded: ${file.name}\n\n${analysisText}`);

        await handleFileAnalysis(analysisText, file, arrayBuffer);
      } else {
        // For text files: read content and send for analysis
        const text =
          typeof event.target.result === "string"
            ? event.target.result
            : new TextDecoder().decode(event.target.result);

        analysisText = `Please analyze this document (${file.name}):\n\n${text.substring(0, 2000)}${text.length > 2000 ? "\n\n[Document truncated...]" : ""}`;

        appendUserMessage(`📄 Document uploaded: ${file.name}`);

        await handleFileAnalysis(analysisText, file);
      }
    };

    // Read file based on type
    if (file.type.includes("image")) {
      reader.readAsDataURL(file);
    } else if (file.type === "application/pdf" || file.name.endsWith(".pdf")) {
      reader.readAsArrayBuffer(file);
    } else {
      reader.readAsText(file);
    }
  } catch (err) {
    showToast("Error processing file: " + err.message);
  }
  fileInput.value = "";
});

async function handleFileAnalysis(analysisText, file, fileData) {
  if (isStreaming) return;

  if (!currentChatId) {
    await createNewChat();
  }

  isStreaming = true;
  btnSend.disabled = true;

  try {
    // Add user message to database
    await apiFetch(`/api/chats/${currentChatId}/messages`, {
      method: "POST",
      body: JSON.stringify({
        role: "user",
        content: analysisText,
      }),
    });

    // Update chat title
    const chatIdx = chats.findIndex((c) => c.id === currentChatId);
    if (chatIdx !== -1 && !chats[chatIdx].title.startsWith("Analysis:")) {
      const newTitle = `Analysis: ${file.name}`;
      chats[chatIdx].title = newTitle;
      topbarTitle.textContent = newTitle;
      try {
        await apiFetch(`/api/chats/${currentChatId}`, {
          method: "PUT",
          body: JSON.stringify({ title: newTitle }),
        });
      } catch (err) {
        console.error("Failed to update chat title:", err);
      }
    }

    renderHistory();
    await streamResponse();
  } catch (err) {
    showToast("Failed to analyze file: " + err.message);
    isStreaming = false;
    btnSend.disabled = false;
  }
}

// ── Image generation ──────────────────────────────────────────────────
btnGenerateImage.addEventListener("click", () => {
  const prompt = userInput.value.trim();
  if (!prompt) {
    showToast("Please enter an image description");
    return;
  }
  generateImage(prompt);
});

async function generateImage(prompt) {
  if (isStreaming) return;

  appendUserMessage(`🎨 Generate image: "${prompt}"`);
  const typingMsg = appendTypingIndicator();
  isStreaming = true;
  btnSend.disabled = true;
  userInput.value = "";
  userInput.style.height = "auto";

  try {
    const imageUrl = `https://image.pollinations.ai/prompt/${encodeURIComponent(prompt)}?width=512&height=512&seed=${Math.floor(Math.random() * 100000)}`;

    const msg = document.createElement("div");
    msg.className = "message ai";
    msg.innerHTML = `
      <div class="message-avatar">${AI_AVATAR}</div>
      <div class="message-body-wrap" style="flex:1;min-width:0">
        <div class="message-body">
          <img src="${imageUrl}" alt="${prompt}" style="max-width: 100%; border-radius: 8px; margin-bottom: 8px;" />
          <p><em>Generated: ${prompt}</em></p>
        </div>
        <div class="message-actions">
          <button class="msg-action-btn" onclick="copyMessage(this)">
            <svg width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
              <rect x="9" y="9" width="13" height="13" rx="2"/>
              <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>
            </svg> Copy
          </button>
        </div>
      </div>`;

    typingMsg.remove();
    messagesEl.appendChild(msg);

    if (!currentChatId) {
      await createNewChat();
    }

    // Save the generated image to database
    const chatId = currentChatId;
    try {
      await apiFetch(`/api/chats/${chatId}/messages`, {
        method: "POST",
        body: JSON.stringify({
          role: "assistant",
          content: `Generated image: ![${prompt}](${imageUrl})`,
        }),
      });
    } catch (err) {
      console.error("Failed to save image to chat history:", err);
    }

    scrollBottom();
  } catch (err) {
    typingMsg.remove();
    const errMsg = document.createElement("div");
    errMsg.className = "message ai";
    errMsg.innerHTML = `
      <div class="message-avatar">${AI_AVATAR}</div>
      <div class="message-body">
        <strong>Error:</strong> Image generation failed - ${err.message}
      </div>`;
    messagesEl.appendChild(errMsg);
    scrollBottom();
  } finally {
    isStreaming = false;
    btnSend.disabled = false;
  }
}

// ── Sidebar toggle ────────────────────────────────────────────────────
sidebarToggle.addEventListener("click", () => {
  sidebar.classList.toggle("open");
  sidebarOverlay.classList.toggle("visible");
});
sidebarOverlay.addEventListener("click", closeSidebarMobile);
function closeSidebarMobile() {
  sidebar.classList.remove("open");
  sidebarOverlay.classList.remove("visible");
}

// ── Message DOM builders ──────────────────────────────────────────────
const AI_AVATAR = `
  <div class="avatar avatar-ai">
    <svg width="18" height="18" viewBox="0 0 40 40" fill="none">
      <path d="M20 8c-6.63 0-12 5.37-12 12 0 3.54 1.54 6.73 4 8.94V32l4-2.5c1.27.33 2.61.5 4 .5
               6.63 0 12-5.37 12-12S26.63 8 20 8z" fill="white"/>
      <circle cx="15" cy="20" r="1.5" fill="#10a37f"/>
      <circle cx="20" cy="20" r="1.5" fill="#10a37f"/>
      <circle cx="25" cy="20" r="1.5" fill="#10a37f"/>
    </svg>
  </div>`;

function appendUserMessage(text, animate = true) {
  showMessages();
  const msg = document.createElement("div");
  msg.className = "message user";
  msg.innerHTML = `<div class="message-body">${escapeHtml(text)}</div>`;
  messagesEl.appendChild(msg);
  if (animate) scrollBottom();
}

function appendAIMessage(markdown, animate = true) {
  const msg = document.createElement("div");
  msg.className = "message ai";
  msg.innerHTML = `
    <div class="message-avatar">${AI_AVATAR}</div>
    <div class="message-body-wrap" style="flex:1;min-width:0">
      <div class="message-body">${marked.parse(markdown)}</div>
      <div class="message-actions">
        <button class="msg-action-btn" onclick="copyMessage(this)">
          <svg width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
            <rect x="9" y="9" width="13" height="13" rx="2"/>
            <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>
          </svg> Copy
        </button>
      </div>
    </div>`;
  messagesEl.appendChild(msg);
  if (animate) scrollBottom();
  return msg;
}

function appendTypingIndicator() {
  const msg = document.createElement("div");
  msg.className = "message ai";
  msg.id = "typing-msg";
  msg.innerHTML = `
    <div class="message-avatar">${AI_AVATAR}</div>
    <div class="message-body">
      <div class="typing-indicator">
        <div class="typing-dot"></div>
        <div class="typing-dot"></div>
        <div class="typing-dot"></div>
      </div>
    </div>`;
  messagesEl.appendChild(msg);
  scrollBottom();
  return msg;
}

// ── Send message ──────────────────────────────────────────────────────
async function handleSend() {
  const text = userInput.value.trim();
  console.log("handleSend called - text:", text, "isStreaming:", isStreaming, "currentChatId:", currentChatId);
  if (!text || isStreaming || !currentChatId) {
    console.log("handleSend blocked - missing text, streaming, or currentChatId");
    if (!currentChatId) {
      showToast("Please create a chat first or refresh the page");
    }
    return;
  }

  userInput.value = "";
  userInput.style.height = "auto";
  btnSend.disabled = true;

  appendUserMessage(text);
  await streamResponse(text);
}

// ── Stream response from /api/chat (SSE) ──────────────────────────────
async function streamResponse(userMessage) {
  isStreaming = true;
  abortCtrl = new AbortController();

  // Swap to stop button
  btnSend.disabled = false;
  btnSend.innerHTML = `
    <svg width="16" height="16" fill="none" stroke="currentColor"
         stroke-width="2.5" viewBox="0 0 24 24">
      <rect x="6" y="6" width="12" height="12" rx="2"/>
    </svg>`;
  btnSend.title = "Stop generating";

  const typingMsg = appendTypingIndicator();
  let fullText = "";

  try {
    const res = await fetch(`${API}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: abortCtrl.signal,
      body: JSON.stringify({
        chatId: currentChatId,
        message: userMessage,
        model: modelSelect.value,
      }),
    });

    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      throw new Error(err.error || `HTTP ${res.status}`);
    }

    // Remove typing bubble — create streaming message element
    typingMsg.remove();
    const aiMsgEl = document.createElement("div");
    aiMsgEl.className = "message ai";
    aiMsgEl.innerHTML = `
      <div class="message-avatar">${AI_AVATAR}</div>
      <div class="message-body-wrap" style="flex:1;min-width:0">
        <div class="message-body" id="streaming-body"></div>
        <div class="message-actions" style="opacity:0">
          <button class="msg-action-btn" onclick="copyMessage(this)">
            <svg width="13" height="13" fill="none" stroke="currentColor"
                 stroke-width="2" viewBox="0 0 24 24">
              <rect x="9" y="9" width="13" height="13" rx="2"/>
              <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>
            </svg> Copy
          </button>
        </div>
      </div>`;
    messagesEl.appendChild(aiMsgEl);
    const streamingBody = document.getElementById("streaming-body");

    // Read SSE stream
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buf = "";

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      buf += decoder.decode(value, { stream: true });
      const lines = buf.split("\n");
      buf = lines.pop();

      for (const line of lines) {
        if (!line.startsWith("data: ")) continue;
        const raw = line.slice(6).trim();
        if (!raw) continue;

        try {
          const json = JSON.parse(raw);

          if (json.error) throw new Error(json.error);

          if (json.delta) {
            fullText += json.delta;
            streamingBody.innerHTML = marked.parse(fullText);
            scrollBottom(false);
          }

          if (json.done) {
            // Update sidebar title from server response
            if (json.chat) {
              const idx = chats.findIndex((c) => c.id === currentChatId);
              if (idx !== -1) chats[idx] = { ...chats[idx], ...json.chat };
              topbarTitle.textContent = json.chat.title;
              renderHistory();
            }
          }
        } catch (parseErr) {
          if (parseErr.message !== "Unexpected end of JSON input")
            throw parseErr;
        }
      }
    }

    // Finalize
    streamingBody.removeAttribute("id");
    aiMsgEl.querySelector(".message-actions").style.opacity = "";
  } catch (err) {
    typingMsg.remove();

    if (err.name === "AbortError") {
      // stopped by user — backend already saved the partial response
    } else {
      const errEl = document.createElement("div");
      errEl.className = "message ai";
      errEl.innerHTML = `
        <div class="message-avatar">${AI_AVATAR}</div>
        <div class="error-msg">
          <svg width="16" height="16" fill="none" stroke="currentColor" stroke-width="2"
               viewBox="0 0 24 24" style="flex-shrink:0;margin-top:2px">
            <circle cx="12" cy="12" r="10"/>
            <path d="M12 8v4M12 16h.01"/>
          </svg>
          <div>
            <strong>Error:</strong> ${escapeHtml(err.message)}<br/>
            <small style="color:var(--text-muted)">Make sure the EDU TECH backend server is running.</small>
          </div>
        </div>`;
      messagesEl.appendChild(errEl);
      scrollBottom();
    }
  } finally {
    isStreaming = false;
    abortCtrl = null;
    resetSendBtn();
  }
}

function stopGeneration() {
  if (abortCtrl) abortCtrl.abort();
}

function resetSendBtn() {
  btnSend.innerHTML = `
    <svg width="18" height="18" fill="currentColor" viewBox="0 0 24 24">
      <path d="M2.01 21L23 12 2.01 3 2 10l15 2-15 2z"/>
    </svg>`;
  btnSend.title = "Send message";
  btnSend.disabled = !userInput.value.trim();
}

// ── Copy helpers ──────────────────────────────────────────────────────
function copyMessage(btn) {
  const body = btn
    .closest(".message-body-wrap")
    ?.querySelector(".message-body");
  if (!body) return;
  navigator.clipboard.writeText(body.innerText || body.textContent).then(() => {
    btn.innerHTML = `<svg width="13" height="13" fill="none" stroke="currentColor"
      stroke-width="2" viewBox="0 0 24 24">
      <path d="M20 6L9 17l-5-5" stroke-linecap="round" stroke-linejoin="round"/>
    </svg> Copied!`;
    setTimeout(() => {
      btn.innerHTML = `<svg width="13" height="13" fill="none" stroke="currentColor"
        stroke-width="2" viewBox="0 0 24 24">
        <rect x="9" y="9" width="13" height="13" rx="2"/>
        <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>
      </svg> Copy`;
    }, 1800);
  });
}

function copyCode(btn) {
  const code = btn.closest(".code-block-wrap")?.querySelector("code");
  if (!code) return;
  navigator.clipboard.writeText(code.innerText).then(() => {
    btn.textContent = "Copied!";
    setTimeout(() => {
      btn.innerHTML = `<svg width="13" height="13" fill="none" stroke="currentColor"
        stroke-width="2" viewBox="0 0 24 24">
        <rect x="9" y="9" width="13" height="13" rx="2"/>
        <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>
      </svg> Copy`;
    }, 1800);
  });
}

// ── Toast ─────────────────────────────────────────────────────────────
let toastTimer;
function showToast(msg) {
  let t = document.getElementById("toast");
  if (!t) {
    t = Object.assign(document.createElement("div"), {
      id: "toast",
      className: "toast",
    });
    document.body.appendChild(t);
  }
  t.textContent = msg;
  t.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove("show"), 2800);
}

// ── Boot ──────────────────────────────────────────────────────────────
init();
