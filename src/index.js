const MODEL = "@cf/meta/llama-3.3-70b-instruct-fp8-fast";
const MAX_USER_MESSAGE_CHARS = 1600;
const MAX_STORED_MESSAGES = 24;
const MAX_CONTEXT_MESSAGES = 12;

const SYSTEM_PROMPT = [
  "You are Edge Mentor, a concise and supportive software engineering coach for internship-level developers.",
  "Help the user with interview prep, debugging, project scoping, system design basics, and code explanations.",
  "Use the saved conversation history when it helps, but do not invent facts the user did not provide.",
  "Prefer practical steps, short examples, and clear tradeoffs.",
  "Keep answers focused and approachable unless the user explicitly asks for a deep dive.",
  "If you are uncertain, say so clearly."
].join(" ");

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === "/api/health") {
      return jsonResponse({
        ok: true,
        model: MODEL,
        memory: "Durable Objects",
        input: "Browser chat"
      });
    }

    if (url.pathname === "/api/session" && request.method === "POST") {
      const sessionId = crypto.randomUUID();
      const stub = getSessionStub(env, sessionId);

      await stub.fetch("https://session.internal/init", { method: "POST" });

      return jsonResponse({ sessionId });
    }

    const sessionMatch = url.pathname.match(/^\/api\/session\/([^/]+)$/);
    if (sessionMatch) {
      const sessionId = sessionMatch[1];
      if (!isValidSessionId(sessionId)) {
        return errorResponse("Invalid session ID.", 400);
      }

      const stub = getSessionStub(env, sessionId);

      if (request.method === "GET") {
        return stub.fetch("https://session.internal/messages");
      }

      if (request.method === "DELETE") {
        return stub.fetch("https://session.internal/messages", {
          method: "DELETE"
        });
      }

      return errorResponse("Method not allowed.", 405);
    }

    if (url.pathname === "/api/chat" && request.method === "POST") {
      let payload;

      try {
        payload = await request.json();
      } catch {
        return errorResponse("Request body must be valid JSON.", 400);
      }

      const sessionId = typeof payload.sessionId === "string" ? payload.sessionId : "";
      const message = typeof payload.message === "string" ? payload.message : "";

      if (!isValidSessionId(sessionId)) {
        return errorResponse("A valid session ID is required.", 400);
      }

      const stub = getSessionStub(env, sessionId);
      return stub.fetch("https://session.internal/chat", {
        method: "POST",
        headers: {
          "content-type": "application/json"
        },
        body: JSON.stringify({ message })
      });
    }

    return env.ASSETS.fetch(request);
  }
};

export class ChatSession {
  constructor(state, env) {
    this.state = state;
    this.env = env;
    this.ready = this.state.blockConcurrencyWhile(async () => {
      const createdAt = await this.state.storage.get("createdAt");

      if (!createdAt) {
        const now = new Date().toISOString();
        await this.state.storage.put("createdAt", now);
        await this.state.storage.put("updatedAt", now);
        await this.state.storage.put("messages", []);
      }
    });
  }

  async fetch(request) {
    await this.ready;
    const url = new URL(request.url);

    if (url.pathname === "/init" && request.method === "POST") {
      return this.handleInit();
    }

    if (url.pathname === "/messages" && request.method === "GET") {
      return this.handleGetMessages();
    }

    if (url.pathname === "/messages" && request.method === "DELETE") {
      return this.handleResetMessages();
    }

    if (url.pathname === "/chat" && request.method === "POST") {
      return this.state.blockConcurrencyWhile(() => this.handleChat(request));
    }

    return errorResponse("Route not found.", 404);
  }

  async handleInit() {
    return jsonResponse(await this.readState());
  }

  async handleGetMessages() {
    return jsonResponse(await this.readState());
  }

  async handleResetMessages() {
    const now = new Date().toISOString();
    await this.state.storage.put("messages", []);
    await this.state.storage.put("updatedAt", now);

    const current = await this.readState();
    return jsonResponse(current);
  }

  async handleChat(request) {
    let payload;

    try {
      payload = await request.json();
    } catch {
      return errorResponse("Request body must be valid JSON.", 400);
    }

    const rawMessage = typeof payload.message === "string" ? payload.message : "";
    const message = rawMessage.trim();

    if (!message) {
      return errorResponse("Please enter a message before sending.", 400);
    }

    if (message.length > MAX_USER_MESSAGE_CHARS) {
      return errorResponse(
        `Messages must be ${MAX_USER_MESSAGE_CHARS} characters or fewer.`,
        400
      );
    }

    const current = await this.readState();
    const recentContext = current.messages
      .slice(-MAX_CONTEXT_MESSAGES)
      .map((entry) => ({
        role: entry.role,
        content: entry.content
      }));

    const aiInput = {
      messages: [
        { role: "system", content: SYSTEM_PROMPT },
        ...recentContext,
        { role: "user", content: message }
      ],
      max_tokens: 450,
      temperature: 0.4
    };

    let rawResult;
    try {
      rawResult = await this.env.AI.run(MODEL, aiInput);
    } catch (error) {
      const detail = error instanceof Error ? error.message : "Unknown Workers AI error.";
      return errorResponse(`Workers AI request failed: ${detail}`, 502);
    }

    const reply = extractModelText(rawResult);
    if (!reply) {
      return errorResponse("Workers AI returned an empty response.", 502);
    }

    const now = new Date().toISOString();
    const nextMessages = [
      ...current.messages,
      { role: "user", content: message, timestamp: now },
      { role: "assistant", content: reply, timestamp: now }
    ].slice(-MAX_STORED_MESSAGES);

    await this.state.storage.put("messages", nextMessages);
    await this.state.storage.put("updatedAt", now);

    return jsonResponse({
      createdAt: current.createdAt,
      updatedAt: now,
      model: MODEL,
      reply,
      messages: nextMessages
    });
  }

  async readState() {
    const createdAt = (await this.state.storage.get("createdAt")) ?? new Date().toISOString();
    const updatedAt = (await this.state.storage.get("updatedAt")) ?? createdAt;
    const messages = await this.state.storage.get("messages");

    return {
      createdAt,
      updatedAt,
      messages: Array.isArray(messages) ? messages : []
    };
  }
}

function getSessionStub(env, sessionId) {
  const id = env.CHAT_SESSIONS.idFromName(sessionId);
  return env.CHAT_SESSIONS.get(id);
}

function isValidSessionId(value) {
  return /^[0-9a-fA-F-]{36}$/.test(value);
}

function extractModelText(result) {
  if (typeof result === "string") {
    return result.trim();
  }

  if (result && typeof result.response === "string") {
    return result.response.trim();
  }

  if (Array.isArray(result) && typeof result[0]?.response === "string") {
    return result[0].response.trim();
  }

  return "";
}

function jsonResponse(data, init = {}) {
  const headers = new Headers(init.headers);
  headers.set("cache-control", "no-store");
  headers.set("content-type", "application/json; charset=utf-8");

  return new Response(JSON.stringify(data), {
    ...init,
    headers
  });
}

function errorResponse(message, status = 400) {
  return jsonResponse({ error: message }, { status });
}
