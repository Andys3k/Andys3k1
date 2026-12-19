// Sparky Local: serves the Sparky app and connects it to Ollama (a free AI that runs on this PC).
// No packages needed, just Node 18+. Start: node server.mjs   (or double-click Start Sparky.bat)
import http from "node:http";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { exec } from "node:child_process";

const here = path.dirname(fileURLToPath(import.meta.url));
const APP = path.join(here, "..", "chat-artifact"), SPARKY = path.join(here, "..", "sparky");
const PORT = Number(process.env.PORT || 8787);
const HOST = process.env.HOST || "127.0.0.1";          // set HOST=0.0.0.0 to open it from your phone on the same Wi-Fi
const OLLAMA = process.env.OLLAMA_URL || "http://127.0.0.1:11434";
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".png": "image/png", ".svg": "image/svg+xml", ".json": "application/json", ".ico": "image/x-icon", ".woff2": "font/woff2" };

async function page() {
  let h = await fs.readFile(path.join(APP, "index.html"), "utf8");
  h = h.replace('<script src="sparky/sprites/rig/rig.js">', '<script src="local-runtime.js"></script>\n<script src="sparky/sprites/rig/rig.js">')
    .replace(/They all run on Claude, using your own Claude account, and your chats stay private to you\./, "They all run on a local AI on this computer, so your chats never leave it.")
    .replace(/Sparky runs on Claude with your own Claude account and can make mistakes\./, "Sparky runs on a local AI on this computer and can make mistakes.");
  return h;
}

async function models() {
  const r = await fetch(OLLAMA + "/api/tags");
  if (!r.ok) throw new Error("ollama " + r.status);
  return ((await r.json()).models || []).map((m) => m.name);
}

async function chat(req, res) {
  let body = ""; for await (const c of req) { body += c; if (body.length > 5e6) return res.writeHead(413).end(); }
  const { messages, model, options } = JSON.parse(body || "{}");
  const up = await fetch(OLLAMA + "/api/chat", { method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ model, messages, stream: true, options }) }).catch(() => null);
  if (!up || !up.ok) { res.writeHead(502, { "content-type": "application/json" }); return res.end(JSON.stringify({ error: up ? await up.text() : "Ollama isn't running" })); }
  res.writeHead(200, { "content-type": "application/x-ndjson", "cache-control": "no-store" });
  req.on("close", () => up.body.cancel().catch(() => {}));
  for await (const chunk of up.body) res.write(chunk);
  res.end();
}

http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, "http://x"), p = decodeURIComponent(url.pathname);
    if (p === "/api/models") { const m = await models().catch(() => null); res.writeHead(m ? 200 : 502, { "content-type": "application/json" }); return res.end(JSON.stringify(m ? { models: m } : { error: "Ollama isn't running" })); }
    if (p === "/api/chat" && req.method === "POST") return await chat(req, res);
    if (p === "/" || p === "/index.html") { res.writeHead(200, { "content-type": TYPES[".html"], "cache-control": "no-store" }); return res.end(await page()); }
    const [root, rel] = p === "/local-runtime.js" ? [here, "local-runtime.js"] : p.startsWith("/sparky/") ? [SPARKY, p.slice(8)] : [APP, p.slice(1)];
    const file = path.join(root, rel);
    if (!file.startsWith(root + path.sep)) return res.writeHead(403).end();
    const data = await fs.readFile(file);
    res.writeHead(200, { "content-type": TYPES[path.extname(file)] || "application/octet-stream" }); res.end(data);
  } catch (e) { if (!res.headersSent) res.writeHead(e.code === "ENOENT" ? 404 : 500); res.end(); }
}).listen(PORT, HOST, () => { console.log(`\n  Sparky is running:  http://localhost:${PORT}\n  (keep this window open; close it to stop Sparky)\n`);
  if (process.platform === "win32" && process.env.OPEN !== "0") exec(`start "" http://localhost:${PORT}`);
});
