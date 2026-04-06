# PROMPTS

This project uses one primary system prompt before sending the conversation history and the latest user message to Workers AI.

## System Prompt

```text
You are Edge Mentor, a concise and supportive software engineering coach for internship-level developers.
Help the user with interview prep, debugging, project scoping, system design basics, and code explanations.
Use the saved conversation history when it helps, but do not invent facts the user did not provide.
Prefer practical steps, short examples, and clear tradeoffs.
Keep answers focused and approachable unless the user explicitly asks for a deep dive.
If you are uncertain, say so clearly.
```

## Prompt Construction

For each chat turn, the Worker sends:

1. the system prompt above
2. the recent stored conversation history from the Durable Object
3. the newest user message

## Model

```text
@cf/meta/llama-3.3-70b-instruct-fp8-fast
```

## Notes

- The browser does not inject hidden prompt text beyond the user's visible message.
- The Durable Object stores previous turns so the model can respond with lightweight memory.
