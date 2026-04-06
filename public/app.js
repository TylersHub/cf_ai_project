const SESSION_KEY = "cf-ai-project-session-id";

const state = {
  sessionId: "",
  messages: [],
  pendingMessage: "",
  isSending: false
};

const elements = {
  chatForm: document.querySelector("#chat-form"),
  messageInput: document.querySelector("#message-input"),
  messages: document.querySelector("#messages"),
  newSessionButton: document.querySelector("#new-session-btn"),
  notice: document.querySelector("#notice"),
  sendButton: document.querySelector("#send-btn"),
  sessionId: document.querySelector("#session-id"),
  statusChip: document.querySelector("#status-chip")
};

boot().catch((error) => {
  state.isSending = false;
  setBusy(false);
  showNotice(error.message || "Failed to start the app.");
  setStatus("Error", "error");
});

async function boot() {
  wireEvents();
  await ensureSession();
  render();
  autoResize();
  elements.messageInput.focus();
}

function wireEvents() {
  elements.chatForm.addEventListener("submit", handleSubmit);
  elements.newSessionButton.addEventListener("click", handleNewSession);
  elements.messageInput.addEventListener("input", autoResize);
  elements.messageInput.addEventListener("keydown", (event) => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      elements.chatForm.requestSubmit();
    }
  });
}

async function ensureSession() {
  const existingSession = localStorage.getItem(SESSION_KEY);

  if (existingSession) {
    state.sessionId = existingSession;
    elements.sessionId.textContent = existingSession;

    try {
      await loadSession(existingSession);
      return;
    } catch {
      localStorage.removeItem(SESSION_KEY);
    }
  }

  await createSession(false);
}

async function createSession(showResetNotice) {
  setBusy(true);
  setStatus("Starting", "busy");
  hideNotice();

  try {
    const data = await api("/api/session", {
      method: "POST"
    });

    state.sessionId = data.sessionId;
    state.messages = [];
    state.pendingMessage = "";
    localStorage.setItem(SESSION_KEY, data.sessionId);
    elements.sessionId.textContent = data.sessionId;

    render();
    setStatus("Ready", "idle");

    if (showResetNotice) {
      showNotice("Started a fresh chat session.");
    }
  } finally {
    setBusy(false);
  }
}

async function loadSession(sessionId) {
  setStatus("Loading", "busy");
  const data = await api(`/api/session/${sessionId}`);
  state.messages = Array.isArray(data.messages) ? data.messages : [];
  render();
  setStatus("Ready", "idle");
}

async function handleNewSession() {
  try {
    await createSession(true);
  } catch (error) {
    setStatus("Error", "error");
    showNotice(error.message || "Could not start a new session.");
  }
}

async function handleSubmit(event) {
  event.preventDefault();
  hideNotice();

  if (state.isSending) {
    return;
  }

  const message = elements.messageInput.value.trim();
  if (!message) {
    return;
  }

  state.pendingMessage = message;
  state.isSending = true;
  elements.messageInput.value = "";
  autoResize();
  render();
  setBusy(true);
  setStatus("Thinking", "busy");

  try {
    const data = await api("/api/chat", {
      method: "POST",
      headers: {
        "content-type": "application/json"
      },
      body: JSON.stringify({
        sessionId: state.sessionId,
        message
      })
    });

    state.messages = Array.isArray(data.messages) ? data.messages : state.messages;
    state.pendingMessage = "";
    state.isSending = false;
    setBusy(false);
    setStatus("Ready", "idle");
    render();
  } catch (error) {
    state.pendingMessage = "";
    state.isSending = false;
    setBusy(false);
    setStatus("Error", "error");
    elements.messageInput.value = message;
    autoResize();
    render();
    showNotice(error.message || "Something went wrong while sending your message.");
  }
}

function render() {
  renderMessages();
  scrollMessagesToBottom();
}

function renderMessages() {
  elements.messages.replaceChildren();

  const renderedMessages = [...state.messages];
  if (state.pendingMessage) {
    renderedMessages.push({
      role: "user",
      content: state.pendingMessage,
      pending: true
    });
    renderedMessages.push({
      role: "assistant",
      content: "Thinking through your request...",
      status: true
    });
  }

  if (renderedMessages.length === 0) {
    elements.messages.append(createEmptyState());
    return;
  }

  for (const entry of renderedMessages) {
    const message = document.createElement("article");
    const variant = entry.status
      ? "message--status"
      : entry.role === "user"
        ? "message--user"
        : "message--assistant";

    message.className = `message ${variant}`;

    const meta = document.createElement("span");
    meta.className = "message-meta";
    meta.textContent = entry.status
      ? "Status"
      : entry.role === "user"
        ? entry.pending
          ? "You | sending"
          : "You"
        : "Edge Mentor";

    const body = document.createElement("div");
    body.textContent = entry.content;

    message.append(meta, body);
    elements.messages.append(message);
  }
}

function createEmptyState() {
  const container = document.createElement("div");
  container.className = "empty-state";

  const title = document.createElement("h3");
  title.textContent = "Start with one concrete question.";

  const description = document.createElement("p");
  description.textContent = "Edge Mentor is tuned to be useful quickly, not overly chatty.";

  const list = document.createElement("ul");
  const prompts = [
    "Give me a 20-minute plan to finish this project cleanly.",
    "Help me explain Durable Objects in an interview.",
    "What are the strongest talking points for this repo?"
  ];

  for (const prompt of prompts) {
    const item = document.createElement("li");
    item.textContent = prompt;
    list.append(item);
  }

  container.append(title, description, list);
  return container;
}

function setBusy(isBusy) {
  elements.sendButton.disabled = isBusy;
  elements.newSessionButton.disabled = isBusy;
  elements.messageInput.disabled = isBusy;
}

function setStatus(label, tone) {
  elements.statusChip.textContent = label;
  elements.statusChip.className = `status-chip status-chip--${tone}`;
}

function showNotice(message) {
  elements.notice.hidden = false;
  elements.notice.textContent = message;
}

function hideNotice() {
  elements.notice.hidden = true;
  elements.notice.textContent = "";
}

function scrollMessagesToBottom() {
  elements.messages.scrollTop = elements.messages.scrollHeight;
}

function autoResize() {
  elements.messageInput.style.height = "auto";
  elements.messageInput.style.height = `${elements.messageInput.scrollHeight}px`;
}

async function api(path, init = {}) {
  const response = await fetch(path, init);
  const contentType = response.headers.get("content-type") || "";
  const data = contentType.includes("application/json")
    ? await response.json()
    : null;

  if (!response.ok) {
    throw new Error(data?.error || `Request failed with status ${response.status}.`);
  }

  return data;
}
