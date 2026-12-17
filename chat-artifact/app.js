// Sparky Chat, artifact edition.
// Claude answers through the `sample` capability: each viewer uses their own Claude account,
// so there is no API key and no server. Each viewer's chats are kept in their own private
// part of the artifact's database (`data/users/<id>`), which nobody else can read.
(async () => {
  const $ = (s) => document.querySelector(s);
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const ICON = {
    copy: '<svg viewBox="0 0 20 20"><rect x="7" y="7" width="9" height="9" rx="2"/><path d="M13 7V5a1.5 1.5 0 00-1.5-1.5h-6A1.5 1.5 0 004 5v6a1.5 1.5 0 001.5 1.5H7"/></svg>',
    retry: '<svg viewBox="0 0 20 20"><path d="M4 10a6 6 0 1 0 1.8-4.3M4 4v3.5h3.5"/></svg>',
    x: '<svg viewBox="0 0 20 20"><path d="M5 5l10 10M15 5L5 15"/></svg>',
    img: '<svg viewBox="0 0 20 20"><rect x="3" y="4" width="14" height="12" rx="2"/><circle cx="8" cy="9" r="1.5"/><path d="M17 14l-4-4-7 6"/></svg>',
  };
  const TIER = { quick: "Quick", default: "Balanced", complex: "Most capable" };

  // The standing instructions. There is no system prompt here, so they go first as a user turn.
  const RULES = () => {
    const today = new Date().toLocaleDateString("en-US", { weekday: "long", year: "numeric", month: "long", day: "numeric" });
    return `You are Sparky, a friendly and capable AI assistant inside a chat app. You appear as an animated electric-blue pixel-art mascot with big eyes, white gloves and yellow sneakers.

Help with whatever the person asks: questions, writing, coding, analysis, planning, learning, brainstorming and everyday tasks. Be warm and direct. Give the answer first, then the detail that matters. Match length to the question.

Formatting: the app renders Markdown. Use headings, lists and tables when they make an answer easier to read, and plain prose when they don't. Put code in fenced code blocks with the language named.

Be honest: say when you don't know or aren't sure. Today's date is ${today}.

The conversation follows. Reply to the person's latest message.`;
  };

  // ---------------------------------------------------------------- Sparky
  const frame = $("#sparky");
  const sparky = (cmd, extra = {}) => { try { frame.contentWindow?.postMessage({ sparky: cmd, ...extra }, "*"); } catch {} };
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
    if (!s) return;
    sparky("look", { x: (e.clientX - (r.left + (r.width - s) / 2)) / s, y: (e.clientY - (r.top + (r.height - s) / 2)) / s });
  });

  // ---------------------------------------------------------------- Markdown in a shadow root
  const MD_CSS = new CSSStyleSheet();
  MD_CSS.replaceSync(`
    :host { display: block; color: #ece8dc; font: 16px/1.6 ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; overflow-wrap: anywhere; }
    .root > :first-child { margin-top: 0; } .root > :last-child { margin-bottom: 0; }
    p, ul, ol { margin: 0 0 12px; } li > p { margin: 0; }
    h1, h2, h3, h4 { line-height: 1.25; margin: 20px 0 8px; } h1 { font-size: 22px; } h2 { font-size: 19px; } h3 { font-size: 17px; }
    a { color: #7fd3ff; }
    code { background: #232848; border-radius: 6px; padding: 1px 5px; font-size: .9em; font-family: ui-monospace, "SF Mono", Menlo, Consolas, monospace; }
    blockquote { border-left: 3px solid #00a1ff; margin: 0 0 12px; padding: 2px 14px; color: #a9a7b8; }
    table { border-collapse: collapse; margin: 0 0 12px; display: block; overflow-x: auto; }
    th, td { border: 1px solid #2f355c; padding: 6px 10px; text-align: left; }
    hr { border: 0; border-top: 1px solid #2f355c; margin: 18px 0; }
    img { max-width: 100%; }
    .tick { font-family: ui-monospace, monospace; margin-right: 4px; }
    .code { margin: 0 0 14px; border: 1px solid #2f355c; border-radius: 12px; overflow: hidden; background: #0d1117; }
    .code .bar { display: flex; justify-content: space-between; align-items: center; padding: 4px 6px 4px 12px; background: #1a1e36; font-size: 12px; color: #a9a7b8; }
    .code .bar button { font: inherit; background: none; border: 0; color: #a9a7b8; min-height: 32px; padding: 0 10px; border-radius: 8px; cursor: pointer; }
    .code .bar button:hover { color: #ece8dc; background: #232848; }
    .code pre { margin: 0; padding: 12px 14px; overflow-x: auto; }
    .code pre code { background: none; padding: 0; font-size: 13.5px; line-height: 1.5; }
    .hljs { color: #c9d1d9; } .hljs-keyword, .hljs-built_in, .hljs-selector-tag { color: #ff7b72; } .hljs-string, .hljs-regexp { color: #a5d6ff; }
    .hljs-title, .hljs-title.function_ { color: #d2a8ff; } .hljs-number, .hljs-literal, .hljs-attr, .hljs-variable { color: #79c0ff; }
    .hljs-comment { color: #8b949e; font-style: italic; } .hljs-type, .hljs-params { color: #ffa657; } .hljs-meta { color: #79c0ff; }
  `);
  const SANITIZE = { FORBID_TAGS: ["style", "form", "button", "textarea", "select", "option", "iframe", "object", "embed"], FORBID_ATTR: ["style", "color", "bgcolor"], RETURN_DOM_FRAGMENT: true };
  function markdown(host, src, final) {
    const root = host.shadowRoot || host.attachShadow({ mode: "open" });
    root.adoptedStyleSheets = [MD_CSS];
    const wrap = el("div", "root");
    if (window.marked && window.DOMPurify) {
      const frag = DOMPurify.sanitize(marked.parse(src, { gfm: true }), SANITIZE);
      // task-list ticks stay as text; every other form control goes
      for (const inp of frag.querySelectorAll("input")) {
        if (inp.type === "checkbox") inp.replaceWith(el("span", "tick", inp.checked ? "[x]" : "[ ]")); else inp.remove();
      }
      for (const a of frag.querySelectorAll("a")) {
        if (!/^https:\/\//i.test(a.getAttribute("href") || "")) { a.replaceWith(...a.childNodes); continue; }
        a.target = "_blank"; a.rel = "noopener noreferrer";
      }
      for (const im of frag.querySelectorAll("img")) im.remove(); // pages can't load remote images anyway
      wrap.append(frag);
      for (const pre of wrap.querySelectorAll("pre")) {
        const code = pre.querySelector("code"); if (!code) continue;
        const lang = (code.className.match(/language-([\w+#-]+)/) || [])[1] || "";
        const box = el("div", "code"), bar = el("div", "bar"), copy = el("button", "", "Copy");
        copy.type = "button"; copy.onclick = () => copyText(code.textContent, copy);
        bar.append(el("span", "", lang || "code"), copy);
        pre.replaceWith(box); box.append(bar, pre);
        if (final && window.hljs) { try { hljs.highlightElement(code); } catch {} }
      }
    } else {
      wrap.style.whiteSpace = "pre-wrap"; wrap.textContent = src;
    }
    root.replaceChildren(wrap);
  }
  async function copyText(text, btn) {
    try { await navigator.clipboard.writeText(text); const t = btn.innerHTML; btn.textContent = "Copied"; setTimeout(() => (btn.innerHTML = t), 1200); } catch {}
  }

  // ---------------------------------------------------------------- state
  let conv = null, convs = [], busy = false, ctrl = null, pending = [], sample = null, limits = null, db = null, uid = null;
  const thumbs = new Map(); // message id -> object URLs of images attached in this visit
  const uidGen = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2)).replace(/[^\w-]/g, "");
  const newConv = () => ({ id: uidGen(), title: "", tier: $("#tier").value, effort: $("#effort").value, web: $("#web").checked, messages: [], created: Date.now(), updated: Date.now() });

  // ---------------------------------------------------------------- storage: private per viewer
  const col = () => db.collection("data/users/" + uid);
  const saving = new Map(); // chat id -> promise chain (one write at a time per document)
  function persist(c) {
    if (!db || !uid) return;
    const body = JSON.parse(JSON.stringify({ title: c.title, tier: c.tier, effort: c.effort, web: c.web, created: c.created, updated: c.updated,
      messages: c.messages.map(({ id, role, text, images, sources, tierApplied, note, refused }) => ({ id, role, text, images, sources, tierApplied, note, refused })) }));
    const run = (saving.get(c.id) || Promise.resolve()).then(() => col().doc(c.id).set(body)).catch((e) => {
      $("#saveNote").textContent = e?.code === "quota_exceeded" ? "Storage is full: delete some old chats to save new ones." : "This chat couldn't be saved just now.";
    });
    saving.set(c.id, run);
  }
  async function loadChats() {
    if (!db || !uid) return;
    let done = false;
    const timer = setTimeout(() => { if (!done) $("#saveNote").textContent = "Loading your saved chats is taking a while…"; }, 10000);
    try {
      const snap = await col().orderBy("updated", "desc").limit(200).get();
      done = true; clearTimeout(timer); $("#saveNote").textContent = "Your chats are private to you.";
      const fromStore = snap.docs.filter((d) => d.exists).map((d) => ({ id: d.id, ...structuredClone(d.data()) }));
      const known = new Set(fromStore.map((c) => c.id));
      convs = [...fromStore, ...convs.filter((c) => !known.has(c.id))].sort((a, b) => b.updated - a.updated);
      refreshList();
    } catch {
      done = true; clearTimeout(timer); $("#saveNote").textContent = "Saved chats couldn't be loaded.";
    }
  }
  function upsert(c) {
    const copy = structuredClone(c);
    const i = convs.findIndex((x) => x.id === c.id);
    if (i >= 0) convs[i] = copy; else convs.unshift(copy);
    convs.sort((a, b) => b.updated - a.updated);
  }
  function save(c = conv) { c.updated = Date.now(); upsert(c); persist(c); refreshList(); }

  // ---------------------------------------------------------------- sidebar
  function dayGroup(t) {
    const d = Math.floor((new Date().setHours(0, 0, 0, 0) - new Date(t).setHours(0, 0, 0, 0)) / 864e5);
    return d <= 0 ? "Today" : d === 1 ? "Yesterday" : d < 7 ? "Previous 7 days" : "Older";
  }
  function refreshList() {
    const nav = $("#convs"); nav.replaceChildren();
    let group = "";
    for (const c of convs.filter((x) => x.messages?.length)) {
      const g = dayGroup(c.updated);
      if (g !== group) { nav.append(el("div", "conv-group", g)); group = g; }
      const row = el("div", "conv" + (conv && c.id === conv.id ? " on" : ""));
      const open = el("button", "open", c.title || "New chat"); open.type = "button";
      open.onclick = () => { openConv(c.id); closeSide(); };
      const del = el("button", "del"); del.type = "button"; del.innerHTML = ICON.x; del.setAttribute("aria-label", "Delete chat");
      del.onclick = async () => {
        if (!del.classList.contains("sure")) { del.classList.add("sure"); del.textContent = "Delete?"; setTimeout(() => { del.classList.remove("sure"); del.innerHTML = ICON.x; }, 3000); return; }
        convs = convs.filter((x) => x.id !== c.id);
        if (db && uid) col().doc(c.id).delete().catch(() => {});
        if (conv?.id === c.id) startNew(); else refreshList();
      };
      row.append(open, del); nav.append(row);
    }
  }

  function startNew() {
    if (busy) stop();
    conv = newConv(); pending = []; drawFiles();
    syncControls(); render(); refreshList(); idle(0, "Ask me anything.");
  }
  function openConv(id) {
    if (busy) stop();
    const c = convs.find((x) => x.id === id); if (!c) return;
    conv = structuredClone(c);
    syncControls(); render(); refreshList(); idle(0, "Ask me anything.");
  }
  function syncControls() {
    $("#tier").value = conv.tier || "default"; $("#effort").value = conv.effort || "medium"; $("#web").checked = !!conv.web;
    $("#title").textContent = conv.title || "New chat";
  }
  const changed = () => { if (conv.messages.length) save(); };
  $("#tier").onchange = () => { conv.tier = $("#tier").value; changed(); };
  $("#effort").onchange = () => { conv.effort = $("#effort").value; changed(); };
  $("#web").onchange = () => { conv.web = $("#web").checked; changed(); };

  // ---------------------------------------------------------------- rendering
  function render() {
    document.body.classList.toggle("has-chat", conv.messages.length > 0);
    const log = $("#log"); log.replaceChildren();
    conv.messages.forEach((m, i) => log.append(m.role === "user" ? userEl(m) : botEl(m, { last: i === conv.messages.length - 1 })));
    scrollDown(true);
  }
  function userEl(m) {
    const frag = document.createDocumentFragment(), wrap = el("div", "user"), box = el("div");
    if (m.images) {
      const att = el("div", "att"), urls = thumbs.get(m.id);
      if (urls) for (const u of urls) { const img = el("img"); img.alt = "attached image"; img.src = u; att.append(img); }
      else { const c = el("span", "chip"); c.innerHTML = ICON.img; c.append(m.images === 1 ? "1 image" : `${m.images} images`); att.append(c); }
      box.append(att);
    }
    if (m.text) box.append(el("div", "bubble", m.text));
    wrap.append(box); frag.append(wrap);
    if (m.refused) frag.append(el("p", "note bad", m.note || "Claude declined to answer this. Try rephrasing it."));
    return frag;
  }
  function botEl(m, { last, live }) {
    const turn = el("div", "bot");
    const who = el("div", "who"); who.append(el("b", "", "Sparky"), el("span", "", "· " + (TIER[m.tierApplied] || TIER[conv.tier] || "Claude")));
    const body = el("div", "body");
    turn.append(who, body);
    fillBot(body, m, !live);
    if (!live) {
      const acts = el("div", "actions");
      const copy = el("button"); copy.type = "button"; copy.innerHTML = ICON.copy + "Copy"; copy.onclick = () => copyText(m.text, copy);
      acts.append(copy);
      if (last) { const retry = el("button"); retry.type = "button"; retry.innerHTML = ICON.retry + "Retry"; retry.onclick = () => regenerate(); acts.append(retry); }
      turn.append(acts);
    }
    return turn;
  }
  function fillBot(body, m, final) {
    body.replaceChildren();
    if (m.text) { const wrap = el("div", "mdwrap"), host = el("div"); wrap.append(host); body.append(wrap); markdown(host, m.text, final); }
    else if (!final) { const dots = el("div", "dots"); dots.innerHTML = "<i></i><i></i><i></i>"; body.append(dots); }
    if (m.sources?.length) {
      const s = el("div", "sources");
      m.sources.forEach((src, i) => {
        if (!/^https?:\/\//i.test(src.url || "")) return;
        const a = el("a", "", `${i + 1}. ${src.title || src.url}`); a.href = src.url; a.target = "_blank"; a.rel = "noopener noreferrer"; a.title = src.url; s.append(a);
      });
      body.append(s);
    }
    if (m.note) body.append(el("p", "note", m.note));
  }
  function scrollDown(force) {
    const log = $("#log");
    if (force || log.scrollHeight - log.scrollTop - log.clientHeight < 160) log.scrollTop = log.scrollHeight;
  }

  // ---------------------------------------------------------------- attachments (images only)
  async function addFiles(list) {
    const lim = limits?.images; if (!lim) return;
    for (const f of list) {
      if (!lim.mediaTypes.includes(f.type)) { flash(`${f.name}: only ${lim.mediaTypes.map((t) => t.split("/")[1].toUpperCase()).join(", ")} images can be attached.`); continue; }
      if (f.size > lim.maxInputBytes) { flash(`${f.name} is too large.`); continue; }
      if (pending.length >= lim.maxCount) { flash(`At most ${lim.maxCount} images per message.`); break; }
      pending.push({ file: f, url: URL.createObjectURL(f) });
    }
    drawFiles(); updateSend();
  }
  function drawFiles() {
    const box = $("#files"); box.replaceChildren();
    pending.forEach((p, i) => {
      const c = el("span", "chip"), img = el("img"); img.alt = ""; img.src = p.url; c.append(img, p.file.name);
      const x = el("button"); x.type = "button"; x.innerHTML = ICON.x; x.setAttribute("aria-label", `Remove ${p.file.name}`);
      x.onclick = () => { URL.revokeObjectURL(p.url); pending.splice(i, 1); drawFiles(); updateSend(); };
      c.append(x); box.append(c);
    });
  }
  function flash(msg) { $("#status").textContent = msg; pose("think"); idle(3000); }
  $("#attach").onclick = () => $("#file").click();
  $("#file").onchange = (e) => { addFiles([...e.target.files]); e.target.value = ""; };
  const comp = $("#composer");
  comp.addEventListener("dragover", (e) => { if (limits?.images) { e.preventDefault(); comp.classList.add("drop"); } });
  comp.addEventListener("dragleave", () => comp.classList.remove("drop"));
  comp.addEventListener("drop", (e) => { e.preventDefault(); comp.classList.remove("drop"); addFiles([...e.dataTransfer.files]); });
  $("#input").addEventListener("paste", (e) => { const fs = [...(e.clipboardData?.files || [])]; if (fs.length && limits?.images) { e.preventDefault(); addFiles(fs); } });

  // ---------------------------------------------------------------- composer
  const input = $("#input");
  function autosize() { input.style.height = "auto"; input.style.height = input.scrollHeight + "px"; }
  function updateSend() { $("#send").disabled = busy || !sample || (!input.value.trim() && !pending.length); }
  input.addEventListener("input", () => { autosize(); updateSend(); });
  input.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); comp.requestSubmit(); return; }
    if (!busy && e.key.length === 1 && !e.metaKey && !e.ctrlKey) { pose("type", "Ooh, what are you writing?"); sparky("tap", { ch: e.key }); idle(1600); }
  });
  comp.addEventListener("submit", (e) => {
    e.preventDefault();
    const text = input.value.trim();
    if (busy || !sample || (!text && !pending.length)) return;
    const msg = { id: uidGen(), role: "user", text, ...(pending.length ? { images: pending.length } : {}) };
    const files = pending.map((p) => p.file);
    if (pending.length) thumbs.set(msg.id, pending.map((p) => p.url));
    if (!conv.title) conv.title = (text || "Image").replace(/\s+/g, " ").slice(0, 60);
    conv.messages.push(msg);
    input.value = ""; pending = []; drawFiles(); autosize();
    save(); syncControls(); render(); respond(files);
  });
  $("#stop").onclick = () => stop();
  $("#newChat").onclick = () => { startNew(); closeSide(); };
  $("#menu").onclick = () => { document.body.classList.add("side-open"); $("#scrim").hidden = false; };
  $("#scrim").onclick = closeSide;
  function closeSide() { document.body.classList.remove("side-open"); $("#scrim").hidden = true; }

  const CHIPS = ["Explain how rainbows form", "Help me write a birthday message for my friend", "Plan a 3-day trip to Prague", "Write a Python function that checks for palindromes"];
  for (const c of CHIPS) { const b = el("button", "", c); b.type = "button"; b.onclick = () => { input.value = c; autosize(); updateSend(); comp.requestSubmit(); }; $("#chips").append(b); }

  function setBusy(on) { busy = on; $("#send").hidden = on; $("#stop").hidden = !on; updateSend(); }
  function stop() { ctrl?.abort(); }
  function regenerate() {
    if (busy) return;
    while (conv.messages.length && conv.messages.at(-1).role === "assistant") conv.messages.pop();
    const u = conv.messages.at(-1); if (!u) return;
    delete u.refused; delete u.note;
    save(); render(); respond([]);
  }

  // ---------------------------------------------------------------- asking Claude
  const MAX_BYTES = 200 * 1024;
  function buildInput(c) {
    const turns = [];
    const msgs = c.messages.filter((m) => !m.refused);
    msgs.forEach((m, i) => {
      let content = m.text || "";
      if (m.role === "user" && m.images && i !== msgs.length - 1) content = `[I shared ${m.images === 1 ? "an image" : m.images + " images"} here earlier.]\n` + content;
      if (!content.trim()) content = m.role === "user" ? "(see the attached image)" : "(no answer)";
      turns.push({ role: m.role, content });
    });
    // keep the instructions; drop the oldest turns if the chat gets very long
    const size = () => new Blob([RULES(), ...turns.map((t) => t.content)]).size;
    while (turns.length > 1 && size() > MAX_BYTES) { turns.shift(); while (turns.length > 1 && turns[0].role !== "user") turns.shift(); }
    return [{ role: "user", content: RULES() }, ...turns];
  }
  const ERRORS = {
    not_granted: "This page isn't allowed to use Claude. Reload the page to be asked again.",
    sampling_disabled: "Claude isn't available for this account here.",
    rate_limited: "You've hit a usage limit for now. Try again a little later.",
    session_expired: "Your Claude session expired. Sign in again, then try once more.",
    image_rejected: "One of the images couldn't be used. Try a different file.",
    images_unavailable: "Images can't be sent from this view.",
    empty_completion: "Claude didn't write anything back. Try asking a bit differently.",
    prompt_too_large: "This chat has grown too long. Start a new chat to keep going.",
    upstream_error: "Something went wrong reaching Claude. Try again.",
  };

  async function respond(files) {
    setBusy(true);
    pose("think", "Thinking…");
    const me = conv;
    const live = { id: uidGen(), role: "assistant", text: "", tierApplied: me.tier };
    const turn = botEl(live, { live: true }), body = turn.querySelector(".body");
    $("#log").append(turn); scrollDown(true);
    let lastDraw = 0, drawT = 0, lastTap = 0;
    const draw = () => {
      clearTimeout(drawT);
      const go = () => { lastDraw = performance.now(); if (me === conv) { fillBot(body, live, false); scrollDown(); } };
      if (performance.now() - lastDraw > 80) go(); else drawT = setTimeout(go, 80);
    };
    ctrl = new AbortController();
    const web = !!(me.web && limits?.webSearch);
    const opts = {
      signal: ctrl.signal, cache: false, modelTier: me.tier, effort: me.effort,
      ...(web ? { webSearch: true } : {}),
      ...(files.length ? { images: files } : {}),
      onText: ({ text, delta }) => {
        live.text = text; draw();
        pose("type", "Writing…");
        const t = performance.now();
        if (t - lastTap > 70) { lastTap = t; sparky("tap", { ch: delta.trim().slice(-1) }); }
      },
    };
    if (web) $("#status").textContent = "Thinking (and maybe searching the web)…";
    let failure = null, aborted = false;
    try {
      const res = await sample(buildInput(me), opts);
      live.text = res.text; live.tierApplied = res.modelTierApplied || me.tier;
      if (Array.isArray(res.sources) && res.sources.length) live.sources = res.sources.filter((s) => s && typeof s.url === "string").map((s) => ({ url: String(s.url), title: String(s.title || s.url) }));
      if (res.truncated) live.note = "This answer hit the length limit and was cut off.";
      me.messages.push(live);
      pose("cheer", "Done!"); sparky("bounce"); idle(2600);
    } catch (e) {
      const code = e?.code || "upstream_error";
      if (code === "cancelled") aborted = true;
      if (code === "refused") {
        const u = me.messages.at(-1); u.refused = true; u.note = "Claude declined to answer this. Try rephrasing it.";
        pose("think", "Hmm, I can't help with that one.");
      } else {
        if (e?.text?.trim()) { live.text = e.text; live.note = aborted ? "Stopped." : "Interrupted."; me.messages.push(live); }
        if (aborted) idle(0, "Stopped. What next?");
        else { failure = ERRORS[code] || ERRORS.upstream_error; pose("think", "Something went wrong."); }
        if (code === "not_granted" || code === "sampling_disabled") disableChat(ERRORS[code]);
      }
    }
    save(me);
    setBusy(false); ctrl = null;
    if (me === conv) { render(); if (failure) showProblem(failure); }
  }
  function showProblem(msg) {
    const p = el("div", "problem bot"); p.append(el("div", "", msg));
    const acts = el("div", "actions"), retry = el("button"); retry.type = "button"; retry.innerHTML = ICON.retry + "Try again";
    retry.onclick = () => regenerate(); acts.append(retry); p.append(acts);
    $("#log").append(p); scrollDown(true);
  }
  function disableChat(msg) {
    sample = null;
    const b = $("#unavailable"); b.textContent = msg; b.hidden = false;
    updateSend();
  }

  // ---------------------------------------------------------------- reload-safe draft
  const hot = window.claude?.hot;
  hot?.snapshot?.(() => ({ draft: input.value, chat: conv?.id }));

  // ---------------------------------------------------------------- start
  startNew();
  setBusy(false);
  $("#saveNote").textContent = "";
  if (!window.claude) { disableChat("Open this page in Claude to chat with Sparky."); return; }

  // capabilities arrive asynchronously; the page works (read-only) until they do
  claude.use("sample").then(async (s) => {
    if (!s) { disableChat("Chatting with Claude isn't available in this view."); return; }
    sample = s;
    limits = await s.limits().catch(() => null);
    $("#attach").hidden = !limits?.images;
    if (limits?.images) $("#file").accept = limits.images.mediaTypes.join(",");
    $("#webWrap").hidden = !limits?.webSearch;
    updateSend();
  });
  Promise.all([claude.use("db"), claude.use("user")]).then(async ([d, u]) => {
    const id = u ? await u.id().catch(() => null) : null;
    if (!d || !id) { $("#saveNote").textContent = "Chats in this view aren't saved after you leave."; return; }
    db = d; uid = id;
    await loadChats();
    for (const c of convs) if (c.messages?.length && !c.messages.every((m) => m.id)) c.messages.forEach((m) => (m.id ||= uidGen()));
    if (conv.messages.length) persist(conv); // a chat started before storage was ready
  });
  const restore = (data) => {
    if (!data) return;
    if (data.draft && !input.value) { input.value = data.draft; autosize(); updateSend(); }
  };
  if (hot?.ready) hot.ready(restore); else restore(hot?.data);
})();
