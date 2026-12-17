// Sparky Chat - browser side.
// Conversations are kept in this browser (IndexedDB) in the exact shape the Claude API expects,
// so every turn sends the whole history back unchanged (thinking blocks included).

const $ = (s) => document.querySelector(s);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const ICON = {
  copy: '<svg viewBox="0 0 20 20"><rect x="7" y="7" width="9" height="9" rx="2"/><path d="M13 7V5a1.5 1.5 0 00-1.5-1.5h-6A1.5 1.5 0 004 5v6a1.5 1.5 0 001.5 1.5H7"/></svg>',
  retry: '<svg viewBox="0 0 20 20"><path d="M4 10a6 6 0 1 0 1.8-4.3M4 4v3.5h3.5"/></svg>',
  search: '<svg viewBox="0 0 20 20"><circle cx="9" cy="9" r="5"/><path d="M13 13l4 4"/></svg>',
  x: '<svg viewBox="0 0 20 20"><path d="M5 5l10 10M15 5L5 15"/></svg>',
  doc: '<svg viewBox="0 0 20 20"><path d="M6 3h6l4 4v10H6z"/><path d="M12 3v4h4"/></svg>',
};

// ------------------------------------------------------------------ config
const cfg = await fetch("/api/config").then((r) => r.json()).catch(() => ({
  botName: "Sparky", models: [{ id: "claude-opus-5-5", label: "Claude Opus 5.5" }], defaultModel: "claude-opus-5-5", efforts: ["low", "medium", "high", "xhigh", "max"] }));
const BOT = cfg.botName || "Sparky";
const modelLabel = (id) => cfg.models.find((m) => m.id === id)?.label || id;
document.title = `${BOT} Chat`;
$("#hello").textContent = `Hi, I'm ${BOT}!`;
$("#input").placeholder = `Message ${BOT}…`;
for (const m of cfg.models) $("#model").append(new Option(m.label, m.id));
for (const e of cfg.efforts) $("#effort").append(new Option(e[0].toUpperCase() + e.slice(1), e));
$("#model").value = cfg.defaultModel;
$("#effort").value = "medium";

// ------------------------------------------------------------------ storage (IndexedDB, with an in-memory fallback)
const store = await (async () => {
  try {
    const db = await new Promise((res, rej) => {
      const r = indexedDB.open("sparky-chat", 1);
      r.onupgradeneeded = () => r.result.createObjectStore("convs", { keyPath: "id" });
      r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
    });
    const run = (mode, fn) => new Promise((res, rej) => {
      const t = db.transaction("convs", mode), req = fn(t.objectStore("convs"));
      t.oncomplete = () => res(req.result); t.onerror = () => rej(t.error);
    });
    return { all: () => run("readonly", (s) => s.getAll()), put: (c) => run("readwrite", (s) => s.put(c)), del: (id) => run("readwrite", (s) => s.delete(id)) };
  } catch {
    const mem = new Map();
    return { all: async () => [...mem.values()], put: async (c) => mem.set(c.id, structuredClone(c)), del: async (id) => mem.delete(id) };
  }
})();

// ------------------------------------------------------------------ Sparky
const frame = $("#sparky");
const sparky = (cmd, extra = {}) => frame.contentWindow?.postMessage({ sparky: cmd, ...extra }, location.origin);
let sparkyPose = "", idleTimer = 0;
function pose(p, status) {
  clearTimeout(idleTimer);
  if (p !== sparkyPose) { sparkyPose = p; sparky("pose", { pose: p }); }
  if (status != null) $("#status").textContent = status;
}
const idle = (ms = 0, status) => { clearTimeout(idleTimer); idleTimer = setTimeout(() => pose("wave", status ?? "Ask me anything."), ms); };
frame.addEventListener("load", () => { sparkyPose = ""; pose("wave"); });
let lookT = 0;
addEventListener("pointermove", (e) => {
  if (performance.now() - lookT < 40) return; lookT = performance.now();
  const r = frame.getBoundingClientRect(), s = Math.min(r.width, r.height);
  sparky("look", { x: (e.clientX - (r.left + (r.width - s) / 2)) / s, y: (e.clientY - (r.top + (r.height - s) / 2)) / s });
});

// ------------------------------------------------------------------ state
let conv = null, convs = [], busy = false, ctrl = null, pending = [];
const newConv = () => ({ id: crypto.randomUUID(), title: "", model: $("#model").value || cfg.defaultModel, effort: $("#effort").value || "medium",
  web: $("#web").checked, messages: [], created: Date.now(), updated: Date.now() });

async function refreshList() {
  convs = (await store.all()).sort((a, b) => b.updated - a.updated);
  const nav = $("#convs"); nav.replaceChildren();
  let group = "";
  for (const c of convs) {
    const g = dayGroup(c.updated);
    if (g !== group) { nav.append(el("div", "conv-group", g)); group = g; }
    const row = el("div", "conv" + (conv && c.id === conv.id ? " on" : ""));
    const open = el("button", "open", c.title || "New chat"); open.type = "button";
    open.onclick = () => { openConv(c.id); closeSide(); };
    const del = el("button", "del"); del.type = "button"; del.innerHTML = ICON.x; del.setAttribute("aria-label", "Delete chat");
    del.onclick = async () => {
      if (!del.classList.contains("sure")) { del.classList.add("sure"); del.textContent = "Delete?"; setTimeout(() => { del.classList.remove("sure"); del.innerHTML = ICON.x; }, 3000); return; }
      await store.del(c.id);
      if (conv?.id === c.id) startNew(); else refreshList();
    };
    row.append(open, del); nav.append(row);
  }
}
function dayGroup(t) {
  const d = Math.floor((new Date().setHours(0, 0, 0, 0) - new Date(t).setHours(0, 0, 0, 0)) / 864e5);
  return d <= 0 ? "Today" : d === 1 ? "Yesterday" : d < 7 ? "Previous 7 days" : "Older";
}
async function save() { conv.updated = Date.now(); await store.put(conv); refreshList(); }

function startNew() {
  if (busy) stop();
  conv = newConv();
  pending = []; drawFiles();
  syncControls(); render(); refreshList(); idle(0, "Ask me anything.");
  $("#input").focus();
}
function openConv(id) {
  if (busy) stop();
  const c = convs.find((x) => x.id === id); if (!c) return;
  conv = structuredClone(c);
  syncControls(); render(); refreshList(); idle(0, "Ask me anything.");
}
function syncControls() {
  const started = conv.messages.length > 0;
  $("#model").value = conv.model; $("#effort").value = conv.effort; $("#web").checked = conv.web;
  // the model and web search stay fixed for a chat once it has started (changing them would throw away its saved reasoning)
  $("#model").disabled = started; $("#web").disabled = started;
  $("#model").title = started ? "Start a new chat to use a different model" : "";
  $("#web").closest(".toggle").classList.toggle("locked", started);
  $("#title").textContent = conv.title || "New chat";
}
$("#model").onchange = () => { conv.model = $("#model").value; };
$("#effort").onchange = () => { conv.effort = $("#effort").value; if (conv.messages.length) save(); };
$("#web").onchange = () => { conv.web = $("#web").checked; };

// ------------------------------------------------------------------ rendering
marked.setOptions({ gfm: true, breaks: false });
function markdown(target, src, final) {
  target.innerHTML = DOMPurify.sanitize(marked.parse(src), { ADD_ATTR: ["target"] });
  for (const a of target.querySelectorAll("a")) { a.target = "_blank"; a.rel = "noopener noreferrer"; }
  for (const pre of target.querySelectorAll("pre")) {
    const code = pre.querySelector("code"); if (!code) continue;
    const lang = (code.className.match(/language-([\w+#-]+)/) || [])[1] || "";
    const box = el("div", "code"), bar = el("div", "bar"), copy = el("button", "", "Copy");
    copy.type = "button"; copy.onclick = () => copyText(code.textContent, copy);
    bar.append(el("span", "", lang || "code"), copy);
    pre.replaceWith(box); box.append(bar, pre);
    if (final && window.hljs) { try { hljs.highlightElement(code); } catch {} }
  }
}
async function copyText(text, btn) {
  try { await navigator.clipboard.writeText(text); const t = btn.innerHTML; btn.textContent = "Copied"; setTimeout(() => (btn.innerHTML = t), 1200); } catch {}
}
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

function render() {
  document.body.classList.toggle("has-chat", conv.messages.length > 0);
  const log = $("#log"); log.replaceChildren();
  const ms = conv.messages;
  for (let i = 0; i < ms.length; i++) {
    const m = ms[i];
    if (m.role === "user") { log.append(userEl(m)); continue; }
    const blocks = [];
    let j = i; while (j < ms.length && ms[j].role === "assistant") { blocks.push(...ms[j].content); j++; }
    const last = j === ms.length;
    log.append(botEl(blocks, { model: ms[i]._model || conv.model, note: ms[j - 1]._note, last }));
    i = j - 1;
  }
  scrollDown(true);
}

function userEl(m) {
  const wrap = el("div", "user"), box = el("div");
  const content = typeof m.content === "string" ? [{ type: "text", text: m.content }] : m.content;
  const att = el("div", "att"); let n = 0;
  for (const b of content) {
    if (b.type === "image") { const img = el("img"); img.alt = m._names?.[n++] || "attached image"; img.src = `data:${b.source.media_type};base64,${b.source.data}`; att.append(img); }
    if (b.type === "document") { const c = el("span", "chip"); c.innerHTML = ICON.doc; c.append(m._names?.[n++] || "PDF"); att.append(c); }
  }
  if (att.childElementCount) box.append(att);
  const text = content.filter((b) => b.type === "text").map((b) => b.text).join("\n");
  if (text) box.append(el("div", "bubble", text));
  wrap.append(box);
  const frag = document.createDocumentFragment(); frag.append(wrap);
  if (m._refused) frag.append(el("p", "note bad", m._note || "Claude declined to answer this. Try rephrasing it."));
  return frag;
}

// One assistant turn: thinking, web searches, answer text with citations, notices.
function botEl(blocks, { model, note, last, live }) {
  const turn = el("div", "bot");
  const who = el("div", "who"); who.innerHTML = `<b>${esc(BOT)}</b><span>· ${esc(modelLabel(model))}</span>`;
  const body = el("div", "body");
  turn.append(who, body);
  fillBot(body, blocks, !live);
  if (note) body.append(el("p", "note", note));
  if (!live) {
    const acts = el("div", "actions");
    const copy = el("button"); copy.type = "button"; copy.innerHTML = ICON.copy + "Copy";
    copy.onclick = () => copyText(blocks.filter((b) => b.type === "text").map((b) => b.text).join(""), copy);
    acts.append(copy);
    if (last) {
      const retry = el("button"); retry.type = "button"; retry.innerHTML = ICON.retry + "Retry";
      retry.onclick = () => regenerate(); acts.append(retry);
    }
    turn.append(acts);
  }
  return turn;
}
function fillBot(body, blocks, final) {
  body.replaceChildren();
  let text = "";
  const sources = new Map();
  const flush = () => { if (!text.trim()) { text = ""; return; } const d = el("div", "md"); markdown(d, text, final); body.append(d); text = ""; };
  for (const b of blocks) {
    if (b.type === "text") {
      text += b.text || "";
      for (const c of b.citations || []) {
        if (!c.url) continue;
        if (!sources.has(c.url)) sources.set(c.url, { n: sources.size + 1, title: c.title || c.url });
        text += `<sup class="cite"><a href="${esc(c.url)}" title="${esc(c.title || c.url)}">${sources.get(c.url).n}</a></sup>`;
      }
      continue;
    }
    flush();
    if (b.type === "thinking" && b.thinking?.trim()) {
      const now = !final && b === blocks[blocks.length - 1];   // still thinking right now
      const d = el("details", "think"); d.append(el("summary", "", now ? "Thinking…" : "Thought process"));
      const md = el("div", "md"); markdown(md, b.thinking, final); d.append(md);
      if (now) d.open = true;
      body.append(d);
    } else if (b.type === "server_tool_use" && b.name === "web_search") {
      const t = el("div", "tool"); t.innerHTML = ICON.search;
      t.append(b.input?.query ? `Searched the web for “${b.input.query}”` : "Searching the web…"); body.append(t);
    } else if (b.type === "web_search_tool_result") {
      if (Array.isArray(b.content)) {
        const d = el("details", "results"); d.append(el("summary", "", `${b.content.length} results`));
        const ol = el("ol");
        for (const r of b.content) { const li = el("li"), a = el("a", "", r.title || r.url); a.href = r.url; a.target = "_blank"; a.rel = "noopener noreferrer"; li.append(a); ol.append(li); }
        d.append(ol); body.append(d);
      } else body.append(el("div", "tool", `The search didn't work (${b.content?.error_code || "error"}).`));
    } else if (b.type === "fallback") {
      body.append(el("div", "switch", `${modelLabel(b.to?.model)} took over to finish this answer.`));
    }
  }
  flush();
  if (sources.size) {
    const s = el("div", "sources");
    for (const [url, { n, title }] of sources) { const a = el("a", "", `${n}. ${title}`); a.href = url; a.target = "_blank"; a.rel = "noopener noreferrer"; a.title = url; s.append(a); }
    body.append(s);
  }
}
function scrollDown(force) {
  const log = $("#log");
  if (force || log.scrollHeight - log.scrollTop - log.clientHeight < 160) log.scrollTop = log.scrollHeight;
}

// ------------------------------------------------------------------ attachments
const IMG = ["image/png", "image/jpeg", "image/gif", "image/webp"];
async function addFiles(list) {
  for (const f of list) {
    const isImg = IMG.includes(f.type), isPdf = f.type === "application/pdf";
    if (!isImg && !isPdf) { flash(`${f.name}: only images (PNG, JPEG, GIF, WebP) and PDFs can be attached.`); continue; }
    if (isImg && f.size > 5 * 1024 * 1024) { flash(`${f.name} is over 5 MB.`); continue; }
    if (isPdf && f.size > 30 * 1024 * 1024) { flash(`${f.name} is over 30 MB.`); continue; }
    const data = await new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(",")[1]); r.onerror = rej; r.readAsDataURL(f); });
    pending.push({ name: f.name, block: isImg ? { type: "image", source: { type: "base64", media_type: f.type, data } }
      : { type: "document", source: { type: "base64", media_type: "application/pdf", data } } });
  }
  drawFiles(); updateSend();
}
function drawFiles() {
  const box = $("#files"); box.replaceChildren();
  pending.forEach((p, i) => {
    const c = el("span", "chip");
    if (p.block.type === "image") { const img = el("img"); img.alt = ""; img.src = `data:${p.block.source.media_type};base64,${p.block.source.data}`; c.append(img); }
    else c.insertAdjacentHTML("beforeend", ICON.doc);
    c.append(p.name);
    const x = el("button"); x.type = "button"; x.innerHTML = ICON.x; x.setAttribute("aria-label", `Remove ${p.name}`);
    x.onclick = () => { pending.splice(i, 1); drawFiles(); updateSend(); };
    c.append(x); box.append(c);
  });
}
function flash(msg) { $("#status").textContent = msg; pose("think"); idle(3000); }
$("#attach").onclick = () => $("#file").click();
$("#file").onchange = (e) => { addFiles([...e.target.files]); e.target.value = ""; };
const comp = $("#composer");
comp.addEventListener("dragover", (e) => { e.preventDefault(); comp.classList.add("drop"); });
comp.addEventListener("dragleave", () => comp.classList.remove("drop"));
comp.addEventListener("drop", (e) => { e.preventDefault(); comp.classList.remove("drop"); addFiles([...e.dataTransfer.files]); });
$("#input").addEventListener("paste", (e) => { const fs = [...e.clipboardData.files]; if (fs.length) { e.preventDefault(); addFiles(fs); } });

// ------------------------------------------------------------------ composer
const input = $("#input");
function autosize() { input.style.height = "auto"; input.style.height = input.scrollHeight + "px"; }
function updateSend() { $("#send").disabled = busy || (!input.value.trim() && !pending.length); }
input.addEventListener("input", () => { autosize(); updateSend(); });
input.addEventListener("keydown", (e) => {
  if (e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); comp.requestSubmit(); return; }
  // Sparky types along with you
  if (!busy && e.key.length === 1 && !e.metaKey && !e.ctrlKey) {
    pose("type", "Ooh, what are you writing?"); sparky("tap", { ch: e.key }); idle(1600);
  }
});
comp.addEventListener("submit", (e) => {
  e.preventDefault();
  const text = input.value.trim();
  if (busy || (!text && !pending.length)) return;
  const content = [...pending.map((p) => p.block), ...(text ? [{ type: "text", text }] : [])];
  const msg = { role: "user", content };
  if (pending.length) msg._names = pending.map((p) => p.name);
  if (!conv.title) { conv.title = (text || pending[0].name).replace(/\s+/g, " ").slice(0, 60); }
  conv.messages.push(msg);
  input.value = ""; pending = []; drawFiles(); autosize();
  save(); syncControls(); render(); respond();
});
$("#stop").onclick = () => stop();
$("#newChat").onclick = () => { startNew(); closeSide(); };
$("#menu").onclick = () => { document.body.classList.add("side-open"); $("#scrim").hidden = false; };
$("#scrim").onclick = closeSide;
function closeSide() { document.body.classList.remove("side-open"); $("#scrim").hidden = true; }

const CHIPS = ["Explain how rainbows form", "Help me write a birthday message for my friend", "What's happening in tech news today?", "Write a Python function that checks for palindromes"];
for (const c of CHIPS) { const b = el("button", "", c); b.type = "button"; b.onclick = () => { input.value = c; autosize(); updateSend(); comp.requestSubmit(); }; $("#chips").append(b); }

function setBusy(on) {
  busy = on;
  $("#send").hidden = on; $("#stop").hidden = !on;
  updateSend();
}
function stop() { ctrl?.abort(); }

function regenerate() {
  if (busy) return;
  while (conv.messages.length && conv.messages.at(-1).role === "assistant") conv.messages.pop();
  const lastUser = conv.messages.at(-1);
  if (!lastUser) return;
  delete lastUser._refused; delete lastUser._note;
  save(); render(); respond();
}

// ------------------------------------------------------------------ talking to Claude
async function respond() {
  setBusy(true);
  pose("think", "Thinking…");
  const me = conv; // the chat this answer belongs to, even if the person switches chats meanwhile
  const blocks = new Map(); // "seg:index" -> block being built
  let model = me.model, outcome = null, failure = null, drawQueued = false, lastTap = 0;
  const turn = botEl([], { model, live: true });
  const body = turn.querySelector(".body");
  const dots = el("div", "dots"); dots.innerHTML = "<i></i><i></i><i></i>"; body.append(dots);
  $("#log").append(turn); scrollDown(true);

  const ordered = () => [...blocks.values()];
  const draw = () => {
    if (drawQueued) return; drawQueued = true;
    setTimeout(() => {
      drawQueued = false;
      if (me !== conv) return;
      fillBot(body, ordered(), false);
      turn.querySelector(".who span").textContent = `· ${modelLabel(model)}`;
      scrollDown();
    }, 60);
  };
  const handle = (ev) => {
    const key = `${ev.seg}:${ev.index}`;
    if (ev.type === "model") { model = ev.model; return; }
    if (ev.type === "start") {
      blocks.set(key, { type: ev.block.type, name: ev.block.name, text: "", thinking: "" });
      if (ev.block.type === "thinking") pose("think", "Thinking…");
      else if (ev.block.type === "server_tool_use") pose("think", "Searching the web…");
      else if (ev.block.type === "text") pose("type", "Writing…");
      draw(); return;
    }
    const b = blocks.get(key);
    if (ev.type === "thinking" && b) { b.thinking += ev.text; draw(); }
    else if (ev.type === "text" && b) {
      b.text += ev.text; draw();
      const t = performance.now();
      if (t - lastTap > 70) { lastTap = t; sparky("tap", { ch: ev.text.trim().slice(-1) }); }
    }
    else if (ev.type === "block") { blocks.set(key, { ...(b || {}), ...ev.block }); draw(); }
    else if (ev.type === "done") outcome = ev;
    else if (ev.type === "error") failure = ev.message;
  };

  ctrl = new AbortController();
  let aborted = false;
  try {
    const res = await fetch("/api/chat", {
      method: "POST", headers: { "Content-Type": "application/json" }, signal: ctrl.signal,
      body: JSON.stringify({ model: me.model, effort: me.effort, webSearch: me.web, messages: me.messages }),
    });
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || `The server answered ${res.status}.`);
    const reader = res.body.getReader(), dec = new TextDecoder();
    let buf = "";
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      buf += dec.decode(value, { stream: true });
      let nl;
      while ((nl = buf.indexOf("\n")) >= 0) { const line = buf.slice(0, nl); buf = buf.slice(nl + 1); if (line.trim()) handle(JSON.parse(line)); }
    }
    if (!outcome && !failure) failure = "The connection to the server was lost before the answer finished.";
  } catch (err) {
    if (err.name === "AbortError") aborted = true;
    else failure = /Failed to fetch|NetworkError/i.test(err.message) ? "Can't reach the Sparky server. Is `npm start` still running?" : err.message;
  }

  // ---- record the result in the chat it belongs to
  if (outcome && outcome.stop_reason === "refusal") {
    const u = me.messages.at(-1); u._refused = true;
    const cat = outcome.stop_details?.category;
    u._note = `Claude declined to answer this${cat ? ` (${cat.replace(/_/g, " ")})` : ""}. Try rephrasing it.`;
    pose("think", "Hmm, I can't help with that one.");
  } else if (outcome) {
    const parts = outcome.assistant.filter((c) => c.length);
    parts.forEach((content, i) => me.messages.push({ role: "assistant", content, _model: outcome.model || model,
      ...(i === parts.length - 1 && outcome.stop_reason === "max_tokens" ? { _note: "This answer hit the length limit and was cut off." } : {}) }));
    pose("cheer", "Done!"); sparky("bounce"); idle(2600);
  } else {
    // stopped or failed: keep the text that already arrived so the chat can carry on
    const text = ordered().filter((b) => b.type === "text").map((b) => b.text).join("");
    if (text.trim()) me.messages.push({ role: "assistant", content: [{ type: "text", text }], _model: model, _note: aborted ? "Stopped." : "Interrupted." });
    if (aborted) idle(0, "Stopped. What next?");
    else pose("think", "Something went wrong.");
  }
  await store.put({ ...me, updated: Date.now() });
  setBusy(false); ctrl = null;
  if (me === conv) {
    render();
    if (failure && !aborted) showProblem(failure);
  }
  refreshList();
}
function showProblem(msg) {
  const p = el("div", "problem bot");
  p.append(el("div", "", msg));
  const acts = el("div", "actions"), retry = el("button"); retry.type = "button"; retry.innerHTML = ICON.retry + "Try again";
  retry.onclick = () => regenerate(); acts.append(retry); p.append(acts);
  $("#log").append(p); scrollDown(true);
}

// ------------------------------------------------------------------ start
convs = (await store.all()).sort((a, b) => b.updated - a.updated);
startNew();
setBusy(false);
