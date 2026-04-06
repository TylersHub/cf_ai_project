# cf_ai_project

`cf_ai_project` is a lightweight Cloudflare AI chat app built for the optional internship assignment. It uses Workers AI for the LLM, a Worker for routing/orchestration, a Durable Object for conversation memory, and a simple browser chat UI for user input.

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

## Deploy

```bash
npm run deploy
```

After deploy, Wrangler will print the production URL.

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

## Future Improvements

- streaming token responses
- multiple saved chat threads
- voice input with browser speech APIs
- persisted user profiles and conversation labels
