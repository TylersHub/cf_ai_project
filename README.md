# cf_ai_project

`cf_ai_project` is a lightweight Cloudflare AI chat app built for the Cloudflare optional Software Engineer internship assignment. It uses Workers AI for the LLM, a Worker for routing/orchestration, a Durable Object for conversation memory, and a simple browser chat UI for user input.

## Live Deployment

The project is deployed and available here:

https://cf-ai-project.18tyler-rosa1.workers.dev

## What It Does

The app is called **Edge Mentor**. It acts like a concise software engineering coach that can help with:

- interview prep
- debugging ideas
- project planning
- explaining technical concepts

Each browser session gets its own chat thread. Messages are stored in a Durable Object so the conversation persists across page refreshes and the assistant can use prior context as memory.

## Requirement Mapping

- **LLM:** Cloudflare Workers AI using `@cf/meta/llama-3.3-70b-instruct-fp8-fast`
- **Workflow / coordination:** Cloudflare Worker routes requests and coordinates session access
- **User input via chat or voice:** browser chat interface
- **Memory or state:** Durable Object storage per session
- **Project documentation:** this `README.md`
- **AI prompts used:** `PROMPTS.md`

## Architecture

```text
Browser chat UI
    -> Worker API routes (/api/*)
        -> Durable Object per session
            -> Workers AI model call
            -> stored conversation history
```

## How It Works

When the app loads, the browser creates or reuses a session ID stored in local storage. That session ID maps to a single Durable Object instance, which acts as the memory container for that chat thread.

The request flow is:

1. The frontend sends `POST /api/session` the first time a user opens the app.
2. The Worker creates a new UUID and uses it to look up a Durable Object stub.
3. The Durable Object initializes storage for that session.
4. When the user sends a message, the frontend calls `POST /api/chat` with the session ID and message text.
5. The Worker forwards the request to the matching Durable Object.
6. The Durable Object loads recent message history from storage.
7. The Durable Object sends the system prompt, prior context, and newest user message to Workers AI.
8. The model response is saved back into Durable Object storage and returned to the UI.

This keeps the design small and makes the assignment requirements easy to see in one place:

- the browser provides the chat input
- the Worker handles orchestration and routing
- the Durable Object provides memory/state
- Workers AI provides the LLM response

## API Routes

- `GET /api/health`: simple health check and capability summary
- `POST /api/session`: create a new chat session
- `GET /api/session/:id`: fetch stored conversation history
- `DELETE /api/session/:id`: clear stored conversation history
- `POST /api/chat`: send a user message and receive an AI reply

## Why There Is No `.env` File

This version does not need an `.env` file because it is not using any custom secrets or third-party API keys.

Instead, Cloudflare-specific resources are attached through `wrangler.toml`:

- `[ai] binding = "AI"` exposes Workers AI as `env.AI`
- `[[durable_objects.bindings]]` exposes the Durable Object namespace as `env.CHAT_SESSIONS`
- `[assets]` exposes the static frontend as `env.ASSETS`

So the project "just works" after `wrangler login` because Wrangler already knows which Cloudflare account to use, and the Worker receives those bindings at runtime.

## When You Would Use Environment Variables

You would add environment variables if the project later needed:

- an external API key
- a database connection string
- feature flags or environment-specific config
- analytics tokens or webhook secrets

For local-only secrets in Cloudflare projects, you would typically use `.dev.vars`. For deployed secrets, you would usually use:

```bash
npx wrangler secret put SECRET_NAME
```

So your instinct was right in general, but this specific project can stay simpler because the Cloudflare AI binding is account-level infrastructure rather than a manual API key in the app code.

## Quick Start

### 1. Install dependencies

```bash
npm install
```

### 2. Log into Cloudflare

```bash
npx wrangler login
```

### 3. Run locally

```bash
npm run dev
```

Open the local URL Wrangler prints in the terminal.

Notes:

- During local development, Durable Objects run locally.
- Workers AI requests still hit your Cloudflare account and may incur usage charges.
- No `.env` file is required for the current version of this project.

## Deploy

```bash
npm run deploy
```

After deploy, Wrangler will print the production URL.

Current deployed URL:

https://cf-ai-project.18tyler-rosa1.workers.dev

## Key Files

- `src/index.js`: Worker routes plus Durable Object logic
- `public/index.html`: app shell
- `public/styles.css`: styling
- `public/app.js`: browser chat client
- `wrangler.toml`: Cloudflare config
- `PROMPTS.md`: exact AI prompt used

## Design Choices

- Kept intentionally small so it is easy to review and run
- Avoided framework overhead to reduce setup time and failure points
- Used one Durable Object per chat session because it cleanly satisfies both coordination and memory requirements

## Possible Future Improvements

- streaming token responses
- multiple saved chat threads
- voice input with browser speech APIs
- persisted user profiles and conversation labels
