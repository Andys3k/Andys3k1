// Sparky Chat: a Claude-style chat app on the Claude API.
//
// This small server keeps your API credentials away from the browser: the page sends the
// conversation here, the server calls Claude with the official Anthropic SDK and streams the
// reply back as one JSON object per line.
//
// Run:  npm install && npm start      then open http://localhost:3000
// Auth: `ant auth login`, or put ANTHROPIC_API_KEY=... in chat/.env (see .env.example).

import http from "node:http";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import Anthropic from "@anthropic-ai/sdk";

const here = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 3000);
const HOST = process.env.HOST || "127.0.0.1"; // local only by default: whoever can reach the server can spend your credits
const BOT_NAME = process.env.BOT_NAME || "Sparky";

// Zero-arg client: reads ANTHROPIC_API_KEY, ANTHROPIC_AUTH_TOKEN or an `ant auth login` profile.
const client = new Anthropic();

const MODELS = {
  "claude-opus-5-5": { label: "Claude Opus 5.5", fallbacks: true },
  "claude-sonnet-5-5": { label: "Claude Sonnet 5.5", fallbacks: true },
  "claude-haiku-5-5": { label: "Claude Haiku 5.5", fallbacks: false }, // no server-side fallback for Haiku
};
const DEFAULT_MODEL = "claude-opus-5-5";
const EFFORTS = ["low", "medium", "high", "xhigh", "max"];
const MAX_PAUSE_RESUMES = 5; // web search can pause a long turn; we resume it this many times at most

function systemPrompt() {
  // Only the date changes, once a day, so the prompt stays cacheable.
  const today = new Date().toLocaleDateString("en-US", { weekday: "long", year: "numeric", month: "long", day: "numeric" });
  return `You are ${BOT_NAME}, a friendly and capable AI assistant. You run on Claude, a model made by Anthropic, and in this app you appear as an animated electric-blue pixel-art mascot with big eyes, white gloves and yellow sneakers.

Help with whatever the person asks: questions, writing, coding, analysis, planning, learning, brainstorming and everyday tasks. Be warm and direct. Give the answer first, then the detail that matters. Match length to the question: a quick question gets a short answer, a hard problem gets a thorough one.

Formatting: the app renders Markdown. Use headings, lists and tables when they make an answer easier to read, and plain prose when they don't. Put code in fenced code blocks with the language named.

You can search the web. Use it for recent events, prices, facts you're unsure of, or anything after your training data, and say where information came from. Don't search for things you already know well.

Be honest: say when you don't know or aren't sure, and correct yourself if you notice a mistake. Images and PDFs the person attaches are part of the conversation.

Today's date is ${today}.`;
}

// ---------------------------------------------------------------------------------------------
// History hygiene
// After a mid-answer fallback (one model declined and another continued), the blocks before the
// last `fallback` block are echoed back without thinking / redacted_thinking / tool_use blocks and
// without unpaired server_tool_use blocks; the fallback block itself stays where it appeared.
// ---------------------------------------------------------------------------------------------
const KNOWN = new Set(["text", "thinking", "redacted_thinking", "tool_use", "server_tool_use", "web_search_tool_result", "web_fetch_tool_result", "fallback"]);
function historyContent(content) {
  let last = -1;
  content.forEach((b, i) => { if (b.type === "fallback") last = i; });
  if (last < 0) return content;
  const answered = new Set(content.filter((b) => b.tool_use_id).map((b) => b.tool_use_id));
  return content.filter((b, i) => {
    if (i >= last) return true;
    if (["thinking", "redacted_thinking", "tool_use"].includes(b.type)) return false;
    if (b.type === "server_tool_use") return answered.has(b.id);
    return KNOWN.has(b.type);
  });
}

// Strip app-only fields (the page marks some messages with `_` keys) before sending to the API.
function cleanMessages(messages) {
  return messages
    .filter((m) => !m._refused && (m.role === "user" || m.role === "assistant"))
    .map((m) => ({ role: m.role, content: m.content }));
}

function friendlyError(err) {
  if (err instanceof Anthropic.AuthenticationError)
    return "Claude didn't accept the credentials. Run `ant auth login`, or put a valid ANTHROPIC_API_KEY in chat/.env, then restart the server.";
  if (err instanceof Anthropic.PermissionDeniedError) return "This API key isn't allowed to use that model or feature.";
  if (err instanceof Anthropic.RateLimitError) return "Rate limited by the Claude API. Wait a moment and try again.";
  if (err instanceof Anthropic.BadRequestError) return `Claude API rejected the request: ${err.message}`;
  if (err instanceof Anthropic.InternalServerError) return "The Claude API had a server error (it may be overloaded). Try again in a moment.";
  if (err instanceof Anthropic.APIError) return `Claude API error ${err.status ?? ""}: ${err.message}`;
  if (err instanceof Anthropic.APIConnectionError) return "Couldn't reach the Claude API. Check your internet connection.";
  if (err && /credentials|api key|apiKey|authToken/i.test(String(err.message)))
    return "No Claude credentials found. Run `ant auth login`, or copy .env.example to .env and set ANTHROPIC_API_KEY, then restart the server.";
  return `Something went wrong: ${err?.message || err}`;
}

// ---------------------------------------------------------------------------------------------
// POST /api/chat  ->  newline-delimited JSON events:
//   {type:"model", model}                         which model is answering
//   {type:"start", seg, index, block}             a content block begins (thinking, text, search, fallback...)
//   {type:"thinking", seg, index, text}           summarized reasoning, streamed
//   {type:"text", seg, index, text}               answer text, streamed
//   {type:"block", seg, index, block}             a finished block (search query, search results, citations)
//   {type:"done", assistant:[content...], stop_reason, stop_details, usage}
//   {type:"error", message}
// ---------------------------------------------------------------------------------------------
async function chat(req, res) {
  let body;
  try { body = JSON.parse(await readBody(req, 40 * 1024 * 1024)); }
  catch { return sendJson(res, 400, { error: "Bad request body" }); }

  const model = MODELS[body.model] ? body.model : DEFAULT_MODEL;
  const effort = EFFORTS.includes(body.effort) ? body.effort : "medium";
  const webSearch = body.webSearch !== false;
  if (!Array.isArray(body.messages) || !body.messages.length) return sendJson(res, 400, { error: "No messages" });

  res.writeHead(200, { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store", "X-Accel-Buffering": "no" });
  const send = (o) => { if (!res.writableEnded) res.write(JSON.stringify(o) + "\n"); };

  let stream = null, closed = false;
  res.on("close", () => { closed = true; if (!res.writableFinished) stream?.abort(); });

  const messages = cleanMessages(body.messages);
  const assistant = []; // one or more assistant messages (more than one when a long turn paused and resumed)
  try {
    for (let seg = 0; seg <= MAX_PAUSE_RESUMES && !closed; seg++) {
      stream = client.beta.messages.stream({
        model,
        max_tokens: 64000,
        ...(MODELS[model].fallbacks ? { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" } : {}),
        thinking: { type: "adaptive", display: "summarized" },
        output_config: { effort },
        cache_control: { type: "ephemeral" }, // caches the conversation so far for the next turn
        system: systemPrompt(),
        ...(webSearch ? { tools: [{ type: "web_search_20260318", name: "web_search", max_uses: 5 }] } : {}),
        messages: [...messages, ...assistant.map((content) => ({ role: "assistant", content }))],
      });
      stream.on("contentBlock", (block) => {
        if (block.type !== "thinking" && block.type !== "redacted_thinking") send({ type: "block", seg, index: currentIndex(stream), block });
      });
      for await (const ev of stream) {
        if (ev.type === "message_start") send({ type: "model", model: ev.message.model });
        else if (ev.type === "content_block_start") send({ type: "start", seg, index: ev.index, block: { type: ev.content_block.type, name: ev.content_block.name } });
        else if (ev.type === "content_block_delta") {
          if (ev.delta.type === "thinking_delta") send({ type: "thinking", seg, index: ev.index, text: ev.delta.thinking });
          else if (ev.delta.type === "text_delta") send({ type: "text", seg, index: ev.index, text: ev.delta.text });
        }
      }
      const msg = await stream.finalMessage();
      if (msg.stop_reason === "refusal") {
        return finish(res, send, { assistant: [], stop_reason: "refusal", stop_details: msg.stop_details ?? null, usage: msg.usage });
      }
      assistant.push(historyContent(msg.content));
      if (msg.stop_reason !== "pause_turn") {
        return finish(res, send, { assistant, stop_reason: msg.stop_reason, stop_details: null, usage: msg.usage, model: msg.model });
      }
      // pause_turn: send the paused answer back unchanged and Claude picks up where it left off
    }
    finish(res, send, { assistant, stop_reason: "pause_turn", stop_details: null });
  } catch (err) {
    if (closed) return; // the person pressed stop
    console.error(err);
    send({ type: "error", message: friendlyError(err) });
    res.end();
  }
}
function currentIndex(stream) { const m = stream.currentMessage; return m ? m.content.length - 1 : 0; }
function finish(res, send, done) { send({ type: "done", ...done }); res.end(); }

// ---------------------------------------------------------------------------------------------
// Static files: the app, Sparky (from ../sparky) and the browser libraries from node_modules
// ---------------------------------------------------------------------------------------------
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8", ".png": "image/png", ".json": "application/json", ".svg": "image/svg+xml" };
const VENDOR = {
  "/vendor/marked.js": "node_modules/marked/lib/marked.umd.js",
  "/vendor/purify.js": "node_modules/dompurify/dist/purify.min.js",
  "/vendor/highlight.js": "node_modules/@highlightjs/cdn-assets/highlight.min.js",
  "/vendor/highlight.css": "node_modules/@highlightjs/cdn-assets/styles/github-dark.min.css",
};
async function serveStatic(req, res) {
  const url = new URL(req.url, "http://x");
  let file;
  if (VENDOR[url.pathname]) file = path.join(here, VENDOR[url.pathname]);
  else if (url.pathname.startsWith("/sparky/")) file = safeJoin(path.join(here, "..", "sparky"), url.pathname.slice("/sparky/".length) || "index.html");
  else file = safeJoin(path.join(here, "public"), url.pathname === "/" ? "index.html" : url.pathname.slice(1));
  if (!file) return sendJson(res, 404, { error: "Not found" });
  try {
    const data = await fs.readFile(file);
    res.writeHead(200, { "Content-Type": TYPES[path.extname(file)] || "application/octet-stream", "Cache-Control": "no-cache" });
    res.end(data);
  } catch { sendJson(res, 404, { error: "Not found" }); }
}
function safeJoin(root, rel) {
  const p = path.resolve(root, decodeURIComponent(rel));
  return p === root || p.startsWith(root + path.sep) ? p : null;
}
function sendJson(res, status, obj) { res.writeHead(status, { "Content-Type": "application/json" }); res.end(JSON.stringify(obj)); }
function readBody(req, limit) {
  return new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on("data", (c) => { size += c.length; if (size > limit) { reject(new Error("too large")); req.destroy(); } else chunks.push(c); });
    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    req.on("error", reject);
  });
}

http.createServer((req, res) => {
  if (req.method === "POST" && req.url === "/api/chat") return chat(req, res);
  if (req.method === "GET" && req.url === "/api/config")
    return sendJson(res, 200, { botName: BOT_NAME, models: Object.entries(MODELS).map(([id, m]) => ({ id, label: m.label })), defaultModel: DEFAULT_MODEL, efforts: EFFORTS });
  if (req.method === "GET") return serveStatic(req, res);
  sendJson(res, 405, { error: "Method not allowed" });
}).listen(PORT, HOST, () => {
  console.log(`${BOT_NAME} chat is running at http://${HOST === "0.0.0.0" ? "localhost" : HOST}:${PORT}`);
});
