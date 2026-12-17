# Sparky Chat

A chat app that works like Claude, running on the Claude API, with Sparky as its animated mascot.

- **Streaming answers** with Markdown, tables and highlighted code blocks (each with a Copy button)
- **Visible reasoning**: Claude's thinking summary, in a fold-out box
- **Web search**: Claude searches when it needs to; answers cite their sources
- **Images and PDFs**: attach, paste or drag them in
- **Chats are saved** in your browser, grouped by day, and you can delete them
- **Model and effort**: Claude Opus 5.5 (default), Sonnet 5.5 or Haiku 5.5; effort from Low to Max
- Stop, Retry and Copy on answers; works on phones too
- **Sparky reacts**: he types along as you type, thinks while Claude thinks or searches, types while the answer
  streams and cheers when it's done. His eyes follow your cursor.

## Run it

You need [Node.js](https://nodejs.org) 22 or newer.

```bash
cd chat
npm install
ant auth login        # or: cp .env.example .env and put your ANTHROPIC_API_KEY in .env
npm start
```

Then open http://localhost:3000.

**Credentials:** `ant auth login` (the Anthropic CLI) signs you in with your Claude Console account in the browser,
and the app picks that up with no key to copy. Or create an API key at https://platform.claude.com and put it in `chat/.env`.
This is a Claude Console (API) account, which is separate from a claude.ai subscription, and the API is billed per use.

## How it works

- `server.mjs` serves the page and Sparky (from `../sparky`). It also forwards each message to Claude with the
  official Anthropic SDK (`@anthropic-ai/sdk`) and streams the reply back. Your key stays on the server, never in the
  browser, and the server only listens on your own computer (127.0.0.1).
- Each request uses adaptive thinking with summarized reasoning, the chosen effort, the web search tool, prompt
  caching, and server-side refusal fallbacks on Opus and Sonnet (if a model declines, a fallback model can finish the
  answer).
- `public/app.js` keeps every chat in the browser (IndexedDB) in exactly the form the API expects, and sends the
  whole history back each turn. The model and the web search setting are fixed per chat once it starts: changing
  them would make Claude lose its earlier reasoning in that chat. Start a new chat to switch. Effort can change at any time.
- The assistant's personality is the system prompt in `server.mjs` (`systemPrompt()`). Edit it to change how Sparky talks.
  `BOT_NAME` in `.env` renames him.
