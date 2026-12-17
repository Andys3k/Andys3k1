// Sparky Chat, artifact edition.
// Claude answers through the `sample` capability (each viewer's own Claude account: no key, no server).
// Each viewer's chats live in their own private part of the artifact's database (`data/users/<id>`).
// Home shows usage stats worked out from those chats; token counts are estimates (about 4 characters per token).
(async () => {
  const $ = (s) => document.querySelector(s);
  const $$ = (s) => [...document.querySelectorAll(s)];
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const svgEl = (tag, attrs = {}) => { const e = document.createElementNS("http://www.w3.org/2000/svg", tag); for (const k in attrs) e.setAttribute(k, attrs[k]); return e; };
  const ICON = {
    copy: '<svg viewBox="0 0 20 20"><rect x="7" y="7" width="9" height="9" rx="2"/><path d="M13 7V5a1.5 1.5 0 00-1.5-1.5h-6A1.5 1.5 0 004 5v6a1.5 1.5 0 001.5 1.5H7"/></svg>',
    retry: '<svg viewBox="0 0 20 20"><path d="M4 10a6 6 0 1 0 1.8-4.3M4 4v3.5h3.5"/></svg>',
    x: '<svg viewBox="0 0 20 20"><path d="M5 5l10 10M15 5L5 15"/></svg>',
    img: '<svg viewBox="0 0 20 20"><rect x="3" y="4" width="14" height="12" rx="2"/><circle cx="8" cy="9" r="1.5"/><path d="M17 14l-4-4-7 6"/></svg>',
    bubble: '<svg viewBox="0 0 20 20"><path d="M4 4h12a1 1 0 011 1v8a1 1 0 01-1 1H9l-4 3v-3H4a1 1 0 01-1-1V5a1 1 0 011-1z"/></svg>',
  };
  const TIER = { quick: "Quick", default: "Balanced", complex: "Most capable" };
  const TIER_COLOR = { quick: "#f2bd4b", default: "#22b3f2", complex: "#a77bf3" };
  const HEAD = "img/sparky-head.png";
  const est = (s) => Math.ceil(String(s || "").length / 4);
  const fmt = (n) => n >= 1e6 ? (n / 1e6).toFixed(1).replace(/\.0$/, "") + "M" : n >= 1e3 ? (n / 1e3).toFixed(1).replace(/\.0$/, "") + "k" : String(Math.round(n));
  const dayKey = (t) => { const d = new Date(t); return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`; };

  const AGENTS = {
    sparky: { name: "Sparky", head: "img/sparky-head.png", skin: "main", blurb: "All-round helper", hello: "Ask me anything: questions, writing, code, ideas.",
      chips: ["Explain how rainbows form", "Help me write a birthday message", "Plan a 3-day trip to Prague", "Write a Python palindrome checker"] },
    biz: { name: "Biz Sparky", head: "img/biz-head.png", skin: "biz", blurb: "Money, business & marketing", hello: "Money, business, marketing and social media: let's grow something.",
      chips: ["Price my product: a $12 handmade candle", "Write 5 Instagram captions for a coffee shop", "Make a simple monthly budget", "Give me a one-page business plan outline"] },
  };
  // Starter suggestions, freshly mixed every time: templates filled with random picks (no Claude usage).
  const pick = (a) => a[Math.random() * a.length | 0];
  const POOL = {
    biz: () => {
      const biz = ["coffee shop", "dog-walking service", "handmade candle shop", "bakery", "phone repair shop", "yoga studio", "online T-shirt store", "food truck", "photography business", "tutoring service", "barbershop", "plant shop", "cleaning company", "gaming YouTube channel", "nail salon", "vintage clothing store"];
      const plat = ["Instagram", "TikTok", "LinkedIn", "Facebook", "YouTube Shorts", "X", "Pinterest"];
      const n = pick([3, 5, 7, 10]), price = pick([8, 12, 15, 25, 40, 60, 99, 149]), b = pick(biz);
      return pick([
        `Price my product: a $${price} item from my ${b}`, `Write ${n} ${pick(plat)} captions for a ${b}`, `Make a 2-week ${pick(plat)} posting plan for a ${b}`,
        `Give me a one-page business plan outline for a ${b}`, `How do I get my first 100 customers for a ${b}?`, `Write a short ad for a ${b} with a $${price} offer`,
        `Make a simple monthly budget on a $${pick([1500, 2200, 3000, 4500])} income`, `How much should I save from a $${pick([500, 1200, 2500])} paycheck?`,
        `Name ideas for a new ${b}`, `Write a cold email to pitch a ${b} to local businesses`, `What KPIs should a ${b} track each week?`,
        `Explain profit margin with a ${b} example`, `Ideas to raise prices at my ${b} without losing customers`, `Turn ${n} happy reviews into ${pick(plat)} posts for a ${b}`,
        `Plan a launch-week promo for a ${b}`, `Compare ${pick(plat)} vs ${pick(plat)} ads for a ${b}`,
      ]);
    },
    sparky: () => {
      const city = ["Prague", "Tokyo", "Lisbon", "New York", "Rome", "Vienna", "Barcelona", "Seoul", "Amsterdam", "Iceland"];
      const thing = ["rainbows", "black holes", "volcanoes", "the northern lights", "how planes fly", "why the sky is blue", "how batteries work", "photosynthesis", "tides", "lightning", "how Wi-Fi works", "dreams"];
      const lang = ["Python", "JavaScript", "a spreadsheet formula", "Java", "C#"];
      const task = ["checks for palindromes", "counts words in a sentence", "finds the biggest number in a list", "converts Celsius to Fahrenheit", "picks a random winner from a list", "reverses a string"];
      return pick([
        `Explain ${pick(thing)} simply`, `Plan a ${pick([2, 3, 4, 5])}-day trip to ${pick(city)}`, `Write ${pick(lang)} that ${pick(task)}`,
        `Help me write a ${pick(["birthday", "thank-you", "get-well", "congratulations", "farewell"])} message for my ${pick(["friend", "mom", "boss", "teacher", "teammate"])}`,
        `Give me ${pick([3, 5, 7])} fun facts about ${pick(thing)}`, `Quiz me on ${pick(["world capitals", "the solar system", "basic Spanish", "math tricks", "famous inventions"])}`,
        `Make a ${pick(["15", "30", "45"])}-minute ${pick(["workout", "study plan", "cleaning routine"])}`, `Suggest a ${pick(["dinner", "breakfast", "snack"])} with ${pick(["eggs", "rice", "pasta", "chicken", "beans"])}`,
        `Write a short poem about ${pick(thing)}`, `Help me name my ${pick(["cat", "dog", "plant", "robot", "band"])}`,
      ]);
    },
  };
  const freshChips = (agent, n = 4) => { const out = new Set(); for (let i = 0; out.size < n && i < 60; i++) out.add(POOL[agent]()); return [...out]; };
  // ---------------- settings (kept in this browser)
  const SET_KEY = "sparky-settings-v1";
  const DEFAULTS = { theme: "light", agent: "sparky", tier: "default", effort: "medium", web: false, length: "normal", tone: "friendly", lang: "auto", custom: "", enterSend: true,
    showSparky: true, wander: true, emotes: true, point: true, scale: 90, font: "15.5", bold: false, family: "dm", leading: "1.65", width: "760", accent: "green" };
  let SET = { ...DEFAULTS, ...(() => { try { return JSON.parse(localStorage.getItem(SET_KEY) || "{}"); } catch { return {}; } })() };
  const ACCENTS = { green: ["#18a06b", "#128a5b", "#e7f6ef"], blue: ["#1f7ae0", "#1663bb", "#e6f0fc"], purple: ["#7c4ddb", "#6538c2", "#f0eafc"], orange: ["#e0761f", "#c2600f", "#fcefe3"] };
  const FAMILIES = { dm: '"DM Sans", ui-sans-serif, system-ui, sans-serif', system: 'ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif',
    serif: 'Georgia, "Times New Roman", serif', mono: 'ui-monospace, "SF Mono", Menlo, Consolas, monospace' };
  function applySettings() {
    const r = document.documentElement.style, [g1, g2, g3] = ACCENTS[SET.accent] || ACCENTS.green;
    r.setProperty("--green", g1); r.setProperty("--green2", g2); r.setProperty("--greenSoft", g3);
    r.setProperty("--chat-fs", SET.font + "px"); r.setProperty("--chat-lh", SET.leading); r.setProperty("--chat-w", SET.width + "px");
    r.setProperty("--chat-fw", SET.bold ? "700" : "400"); r.setProperty("--font", FAMILIES[SET.family] || FAMILIES.dm);
    r.setProperty("--z", String(SET.scale / 100));
    document.body.classList.toggle("bold", !!SET.bold);
    const sysDark = document.documentElement.dataset.theme ? document.documentElement.dataset.theme === "dark" : matchMedia("(prefers-color-scheme: dark)").matches;
    document.body.classList.toggle("dark", SET.theme === "dark" || (SET.theme === "system" && sysDark));
    document.body.style.fontFamily = FAMILIES[SET.family] || FAMILIES.dm;
    for (const f of ["#sparky", "#famA", "#famB"]) { const e = document.querySelector(f); if (e) e.style.display = SET.showSparky ? "" : "none"; }
    const out = document.querySelector('[data-out="scale"]'); if (out) out.textContent = SET.scale + "%";
  }
  function prefsText() { // added to the agent's instructions
    const p = [];
    if (SET.length === "short") p.push("Keep answers short: a few sentences or a compact list unless asked for more.");
    if (SET.length === "detailed") p.push("Give thorough, detailed answers with examples.");
    if (SET.tone !== "friendly") p.push({ professional: "Use a professional, polished tone.", playful: "Use a playful, fun tone.", direct: "Be very direct and concise, no small talk." }[SET.tone]);
    if (SET.lang !== "auto") p.push(`Always reply in ${SET.lang}.`);
    if (SET.custom.trim()) p.push(`The person's own notes about themselves and how to answer (follow them where reasonable):\n${SET.custom.trim().slice(0, 1500)}`);
    return p.length ? "\n\nPreferences:\n" + p.join("\n") : "";
  }
  const agentOf = (c) => AGENTS[c?.agent] ? c.agent : "sparky";
  let pickAgent = AGENTS[SET.agent] ? SET.agent : "sparky"; // who a new chat is with
  const RULES = (agent = "sparky") => {
    const today = new Date().toLocaleDateString("en-US", { weekday: "long", year: "numeric", month: "long", day: "numeric" });
    if (agent === "biz") return `You are Biz Sparky, the business partner in a chat app: a sharp, upbeat money-green pixel-art mascot in a tweed flat cap and a dark coat with a tie.

Your focus is money and business: starting and running a business, pricing, sales, budgets and personal finance basics, marketing, branding, social media (content ideas, captions, posting plans, growth), e-commerce, negotiation and productivity at work. If someone asks about something unrelated, help briefly and steer back to how it could help their money or business.

Be practical and specific: give numbers, steps, templates and examples they can use today. Lead with the answer, then the reasoning. When figures depend on their situation, say what you assumed. For investing, tax or legal questions, give general information, point out risks plainly, and suggest checking with a qualified professional for their own case. Never promise returns.

Formatting: the app renders Markdown. Use short headings, bullet lists and tables for plans, budgets and comparisons. Today's date is ${today}.

The conversation follows. Reply to the person's latest message.`;
    return `You are Sparky, a friendly and capable AI assistant inside a chat app. You appear as an animated electric-blue pixel-art mascot with big eyes, white gloves and yellow sneakers.

Help with whatever the person asks: questions, writing, coding, analysis, planning, learning, brainstorming and everyday tasks. Be warm and direct. Give the answer first, then the detail that matters. Match length to the question.

Formatting: the app renders Markdown. Use headings, lists and tables when they make an answer easier to read, and plain prose when they don't. Put code in fenced code blocks with the language named.

Be honest: say when you don't know or aren't sure. Today's date is ${today}.

The conversation follows. Reply to the person's latest message.`;
  };

  // =====================================================================================
  //  Sparky: one transparent puppet, placed in the Home banner or walking on the message box
  // =====================================================================================
  const frame = $("#sparky");
  const sparky = (cmd, extra = {}) => { for (const f of [frame]) try { f.contentWindow?.postMessage({ sparky: cmd, ...extra }, "*"); } catch {} };
  const S = { face: 1, faceTo: null, pointing: false, pose: "", x: 0.78, target: null, dir: 1, walking: false, nextWander: performance.now() + 7000, nextEmote: performance.now() + 9000,
    lastAct: performance.now(), asleep: false, typingUntil: 0, size: 120 };
  function pose(p, status) {
    clearTimeout(S.idleT);
    if (p !== S.pose) { S.pose = p; sparky("pose", { pose: p }); }
    if (status) S.status = status;
  }
  // ---------------- when an answer is done he turns to the chat and points at it for a moment
  function pointAtAnswer() {
    clearTimeout(S.pointT); stopWalk();
    S.faceTo = -1; S.pointing = true;          // the messages are to his left
    pose("point"); emote(Math.random() < .5 ? "heart" : "star");
    S.pointT = setTimeout(() => { S.faceTo = null; S.pointing = false; if (S.pose === "point") pose("wave"); }, 3500);
  }
  function stopPointing() { if (!S.pointing) return; clearTimeout(S.pointT); S.faceTo = null; S.pointing = false; }

  const idle = (ms = 0) => { clearTimeout(S.idleT); S.idleT = setTimeout(() => pose("wave"), ms); };
  const emote = (kind) => { if (SET.emotes) sparky("emote", { kind }); };
  const wake = () => { S.lastAct = performance.now(); if (S.asleep) { S.asleep = false; sparky("sleep", { on: false }); emote("!"); } };
  const ready = () => { S.pose = ""; S.skin = ""; pose("wave"); frame.classList.add("ready"); try { syncAgent(); } catch {} };

  frame.addEventListener("load", ready);
  // the frame may have finished loading before this script ran
  try { if (frame.contentDocument?.readyState === "complete" && frame.contentWindow?.location.href !== "about:blank") ready(); } catch {}
  setTimeout(() => { if (!frame.classList.contains("ready")) ready(); }, 1500);

  function walkTo(x) { // x: 0..1 along the message box
    S.target = Math.max(0.02, Math.min(0.98, x));
    if (Math.abs(S.target - S.x) < 0.03) { S.target = null; return; }
    if (!S.walking) { S.walking = true; sparky("walk", { on: true }); }
  }
  function stopWalk() { S.target = null; if (S.walking) { S.walking = false; sparky("walk", { on: false }); } }

  let lastT = performance.now();
  function place(t) {
    const dt = Math.min(0.05, (t - lastT) / 1000); lastT = t;
    const inChat = !$("#chat").hidden;
    const slot = $("#slotChat");
    // Home has its own Sparky in the banner; Settings has none
    if (!inChat) { frame.style.visibility = "hidden"; if (S.walking) stopWalk(); return requestAnimationFrame(place); } // Home: the Sparky in the banner scrolls with it
    frame.style.visibility = "";
    const r = slot.getBoundingClientRect();
    if (!r.width) { frame.style.opacity = 0; return requestAnimationFrame(place); }
    frame.style.opacity = "";
    let size, left, top;
    if (inChat) {
      size = window.innerWidth < 600 ? 120 : 150; // fixed size: the slot no longer takes space above the message box
      // walking: move along the box, facing the way he goes
      if (S.target != null) {
        const span = Math.max(1, r.width - size), speed = 70 / span; // 70 px a second
        const d = S.target - S.x; S.dir = d > 0 ? 1 : -1;
        S.x += Math.sign(d) * Math.min(Math.abs(d), speed * dt);
        if (Math.abs(S.target - S.x) < 0.002) { S.x = S.target; stopWalk(); if (Math.random() < .35) emote(["note", "star", "heart"][Math.random() * 3 | 0]); }
      }
      left = r.left + S.x * Math.max(0, r.width - size);
      top = r.bottom - size + size * 0.16 + 4; // feet on the top edge of the box
    } else {
      size = Math.min(r.width, r.height) * 1.12;
      left = r.left + (r.width - size) / 2; top = r.bottom - size + size * 0.13;
      if (S.walking) stopWalk();
      S.dir = 1;
    }
    S.size = size;
    const want = S.faceTo ?? S.dir;
    S.face += Math.max(-dt * 5, Math.min(dt * 5, want - S.face));
    const turnSquash = 1 + .07 * (1 - Math.abs(S.face));
    const sideNow = S.face < 0 ? -1 : 1;
    if (sideNow !== S.side) { S.side = sideNow; sparky("facing", { dir: sideNow }); }
    Object.assign(frame.style, { width: size + "px", height: size + "px", left: left + "px", top: top + "px",
      transform: `scale(${S.face.toFixed(3)}, ${turnSquash.toFixed(3)})`, transformOrigin: "50% 86%" });
    // keep him inside the visible part of the view when it scrolls
    const vr = (inChat ? $("#chat") : $("#home")).getBoundingClientRect();
    const cutTop = Math.max(0, vr.top - top), cutBottom = Math.max(0, top + size - vr.bottom);
    frame.style.clipPath = cutTop || cutBottom ? `inset(${cutTop}px 0 ${cutBottom}px 0)` : "";

    // his own little life: wander, emote, doze off
    const quiet = !busy && t > S.typingUntil;
    if (inChat && quiet && SET.wander && !S.asleep && !S.pointing && t > S.nextWander) {
      S.nextWander = t + 8000 + Math.random() * 10000;
      if (S.target == null) walkTo(Math.random());
    }
    if (quiet && !S.asleep && t > S.nextEmote) {
      S.nextEmote = t + 12000 + Math.random() * 16000;
      if (!S.walking) emote(["note", "star", "heart", "?", "!", "sparkle"][Math.random() * 6 | 0]);
    }
    if (quiet && !S.asleep && t - S.lastAct > 45000) { S.asleep = true; stopWalk(); sparky("sleep", { on: true }); }
    requestAnimationFrame(place);
  }
  requestAnimationFrame(place);
  let lookT = 0;
  addEventListener("pointermove", (e) => {
    if (performance.now() - lookT < 40) return; lookT = performance.now();
    if (view === "home") { // both family members follow the cursor
      fam.el.forEach((f, i) => { const r = f.getBoundingClientRect(); if (!r.width) return; let x = (e.clientX - r.left) / r.width; if (i === 1) x = 1 - x; famSend(i, "look", { x, y: (e.clientY - r.top) / r.height }); });
      return;
    }
    const r = frame.getBoundingClientRect(); if (!r.width) return;
    let x = (e.clientX - r.left) / r.width; if (S.face < 0) x = 1 - x;
    sparky("look", { x, y: (e.clientY - r.top) / r.height });
  });
  addEventListener("pointerdown", wake); addEventListener("keydown", wake);

  // =====================================================================================
  //  Markdown, sanitized, in a shadow root
  // =====================================================================================
  const MD_CSS = new CSSStyleSheet();
  MD_CSS.replaceSync(`
    :host { display: block; color: var(--ink, #1d2130); font: var(--chat-fw, 400) var(--chat-fs, 15.5px)/var(--chat-lh, 1.65) var(--font, "DM Sans", sans-serif); overflow-wrap: anywhere; }
    strong, b { font-weight: 800; }
    .root > :first-child { margin-top: 0; } .root > :last-child { margin-bottom: 0; }
    p, ul, ol { margin: 0 0 12px; } li > p { margin: 0; } li { margin: 2px 0; }
    h1, h2, h3, h4 { line-height: 1.25; margin: 20px 0 8px; } h1 { font-size: 21px; } h2 { font-size: 18.5px; } h3 { font-size: 16.5px; }
    strong { font-weight: 700; } a { color: var(--green2, #128a5b); }
    code { background: var(--line2, #f1f2f6); border: 1px solid var(--line, #e9e9f0); border-radius: 6px; padding: 0 5px; font-size: .88em; font-family: ui-monospace, "SF Mono", Menlo, Consolas, monospace; }
    blockquote { border-left: 3px solid var(--green, #18a06b); margin: 0 0 12px; padding: 2px 14px; color: var(--mut, #6b7085); }
    table { border-collapse: collapse; margin: 0 0 12px; display: block; overflow-x: auto; font-size: 14px; }
    th { background: var(--line2, #f7f7fa); font-weight: 600; } th, td { border: 1px solid var(--line, #e9e9f0); padding: 7px 12px; text-align: left; }
    hr { border: 0; border-top: 1px solid var(--line, #e9e9f0); margin: 18px 0; }
    .tick { font-family: ui-monospace, monospace; margin-right: 4px; color: #18a06b; }
    .code { margin: 0 0 14px; border-radius: 12px; overflow: hidden; background: #14161f; border: 1px solid #14161f; }
    .code .bar { display: flex; justify-content: space-between; align-items: center; padding: 3px 6px 3px 12px; background: #1d2030; font-size: 12px; color: #a3a8bd; }
    .code .bar button { font: inherit; background: none; border: 0; color: #a3a8bd; min-height: 30px; padding: 0 10px; border-radius: 7px; cursor: pointer; }
    .code .bar button:hover { color: #fff; background: #2a2e44; }
    .code pre { margin: 0; padding: 12px 14px; overflow-x: auto; }
    .code pre code { background: none; border: 0; padding: 0; font-size: 13.5px; line-height: 1.55; color: #d6dae8; }
    .hljs-keyword, .hljs-built_in, .hljs-selector-tag { color: #ff8a80; } .hljs-string, .hljs-regexp { color: #9fe0b5; }
    .hljs-title, .hljs-title.function_ { color: #c9a7ff; } .hljs-number, .hljs-literal, .hljs-attr, .hljs-variable { color: #7fd0ff; }
    .hljs-comment { color: #7d8399; font-style: italic; } .hljs-type, .hljs-params { color: #ffc27a; } .hljs-meta { color: #7fd0ff; }
  `);
  const SANITIZE = { FORBID_TAGS: ["style", "form", "button", "textarea", "select", "option", "iframe", "object", "embed"], FORBID_ATTR: ["style", "color", "bgcolor"], RETURN_DOM_FRAGMENT: true };
  function markdown(host, src, final) {
    const root = host.shadowRoot || host.attachShadow({ mode: "open" });
    root.adoptedStyleSheets = [MD_CSS];
    const wrap = el("div", "root");
    if (window.marked && window.DOMPurify) {
      const frag = DOMPurify.sanitize(marked.parse(src, { gfm: true }), SANITIZE);
      for (const inp of frag.querySelectorAll("input")) { if (inp.type === "checkbox") inp.replaceWith(el("span", "tick", inp.checked ? "[x]" : "[ ]")); else inp.remove(); }
      for (const a of frag.querySelectorAll("a")) {
        if (!/^https:\/\//i.test(a.getAttribute("href") || "")) { a.replaceWith(...a.childNodes); continue; }
        a.target = "_blank"; a.rel = "noopener noreferrer";
      }
      for (const im of frag.querySelectorAll("img")) im.remove();
      wrap.append(frag);
      for (const pre of wrap.querySelectorAll("pre")) {
        const code = pre.querySelector("code"); if (!code) continue;
        const lang = (code.className.match(/language-([\w+#-]+)/) || [])[1] || "";
        const box = el("div", "code"), bar = el("div", "bar"), copy = el("button", "", "Copy");
        copy.type = "button"; copy.onclick = () => copyText(code.textContent, copy);
        bar.append(el("span", "", lang || "code"), copy); pre.replaceWith(box); box.append(bar, pre);
        if (final && window.hljs) { try { hljs.highlightElement(code); } catch {} }
      }
    } else { wrap.style.whiteSpace = "pre-wrap"; wrap.textContent = src; }
    root.replaceChildren(wrap);
  }
  async function copyText(text, btn) {
    try { await navigator.clipboard.writeText(text); const t = btn.innerHTML; btn.textContent = "Copied"; setTimeout(() => (btn.innerHTML = t), 1200); } catch {}
  }

  // =====================================================================================
  //  State and storage
  // =====================================================================================
  let conv = null, convs = [], busy = false, ctrl = null, pending = [], sample = null, limits = null, db = null, uid = null, view = "home";
  const thumbs = new Map();
  const uidGen = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2)).replace(/[^\w-]/g, "");
  const newConv = () => ({ id: uidGen(), agent: pickAgent, title: "", tier: SET.tier, effort: SET.effort, web: !!SET.web, messages: [], created: Date.now(), updated: Date.now() });

  const col = () => db.collection("data/users/" + uid);
  // a copy in this browser too, so stats and chats survive a reload even when the cloud save isn't available
  const LOCAL = "sparky-chat-v1";
  const slim = (c) => ({ id: c.id, title: c.title, tier: c.tier, effort: c.effort, web: c.web, created: c.created, updated: c.updated,
    messages: c.messages.map(({ id, role, text, images, sources, tierApplied, note, refused, at, ms, tokIn, tokOut, web }) =>
      ({ id, role, text, images, sources, tierApplied, note, refused, at, ms, tokIn, tokOut, web })) });
  function saveLocal() {
    try { localStorage.setItem(LOCAL, JSON.stringify(convs.filter((c) => c.messages?.length).slice(0, 100).map(slim))); } catch {}
  }
  function loadLocal() {
    try { const v = JSON.parse(localStorage.getItem(LOCAL) || "[]"); return Array.isArray(v) ? v.filter((c) => c && c.id && Array.isArray(c.messages)) : []; } catch { return []; }
  }
  function merge(list) { // newest copy of each chat wins
    const by = new Map(convs.map((c) => [c.id, c]));
    for (const c of list) { if (gone.has(c.id)) continue; const old = by.get(c.id); if (!old || (c.updated || 0) > (old.updated || 0)) by.set(c.id, c); }
    convs = [...by.values()].sort((a, b) => b.updated - a.updated);
  }
  const note = (t) => { $("#saveNote").textContent = t; };
  // Usage log: one small record per answer (tokens, time, model). Stats come from this, so deleting a chat
  // doesn't take away usage that already happened. Saved in this browser and as one private cloud document.
  const USAGE_LOCAL = "sparky-usage-v1", USAGE_DOC = "_usage";
  let ledger = (() => { try { const v = JSON.parse(localStorage.getItem(USAGE_LOCAL) || "[]"); return Array.isArray(v) ? v : []; } catch { return []; } })();
  let usageChain = Promise.resolve();
  let usageResetAt = Number((() => { try { return localStorage.getItem("sparky-usage-reset"); } catch { return 0; } })()) || 0;
  function mergeUsage(list) {
    const by = new Map(ledger.map((r) => [r.id, r]));
    for (const r of list || []) if (r && r.id && !by.has(r.id)) by.set(r.id, r);
    ledger = [...by.values()].filter((r) => Date.now() - (r.at || 0) < 400 * 864e5 && (r.at || 0) > usageResetAt).sort((a, b) => a.at - b.at).slice(-3000);
  }
  function usageFromChats() { // records for answers already in the chats (only adds ones the log doesn't have)
    const out = [];
    for (const c of convs) (c.messages || []).forEach((m, i) => {
      if (m.role !== "assistant" || !m.id) return;
      const prev = c.messages[i - 1];
      out.push({ id: m.id, at: m.at || c.updated, tokIn: m.tokIn || 0, tokOut: m.tokOut ?? est(m.text), ms: m.ms || 0,
        tier: m.tierApplied || c.tier || "default", web: !!m.web, img: !!prev?.images });
    });
    return out;
  }
  function saveUsage() {
    try { localStorage.setItem(USAGE_LOCAL, JSON.stringify(ledger)); } catch {}
    // usage stays on this device only (chats sync; usage stats don't)
  }
  function addUsage(r) { mergeUsage([r]); saveUsage(); }
  const GONE = "sparky-chat-deleted-v1";
  const gone = new Set((() => { try { return JSON.parse(localStorage.getItem(GONE) || "[]"); } catch { return []; } })());
  function saveGone() { try { localStorage.setItem(GONE, JSON.stringify([...gone].slice(-500))); } catch {} }
  const saving = new Map();
  function persist(c) {
    if (!db || !uid || !c.messages.length) return;
    const { id, ...rest } = slim(c), body = JSON.parse(JSON.stringify(rest));
    const run = (saving.get(c.id) || Promise.resolve()).then(() => col().doc(c.id).set(body))
      .then(() => note("Your chats are saved and private to you."))
      .catch((e) => note(e?.code === "quota_exceeded" ? "Cloud storage is full: delete some old chats." : `Saved in this browser only (cloud save failed: ${e?.code || "error"}).`));
    saving.set(c.id, run);
  }
  async function loadChats() {
    let done = false;
    const timer = setTimeout(() => { if (!done) $("#saveNote").textContent = "Loading your saved chats is taking a while…"; }, 10000);
    try {
      const snap = await col().orderBy("updated", "desc").limit(300).get();
      col().doc(USAGE_DOC).delete().catch(() => {}); // remove the old synced usage copy
      done = true; clearTimeout(timer); note("Your chats are saved and private to you.");
      const usageDoc = snap.docs.find((d) => d.id === USAGE_DOC && d.exists);

      const stored = snap.docs.filter((d) => d.exists && d.id !== USAGE_DOC).map((d) => ({ id: d.id, ...structuredClone(d.data()) }));
      const cloud = new Map(stored.map((c) => [c.id, c.updated || 0]));
      for (const c of stored) if (gone.has(c.id)) col().doc(c.id).delete().catch(() => {});
      merge(stored); refreshAll();
      // upload anything made here that the cloud doesn't have yet (chats started before it connected, or saved only locally)
      for (const c of convs) if (c.messages?.length && (cloud.get(c.id) ?? -1) < (c.updated || 0)) persist(c);
    } catch (e) { done = true; clearTimeout(timer); note(`Saved in this browser only (cloud load failed: ${e?.code || "error"}).`); }
  }
  function upsert(c) {
    const copy = structuredClone(c), i = convs.findIndex((x) => x.id === c.id);
    if (i >= 0) convs[i] = copy; else convs.unshift(copy);
    convs.sort((a, b) => b.updated - a.updated);
  }
  function save(c = conv) { if (gone.has(c.id)) return; c.updated = Date.now(); upsert(c); persist(c); saveLocal(); refreshAll(); }
  function refreshAll() { refreshList(); if (view === "home") renderHome(); }

  // =====================================================================================
  //  Navigation
  // =====================================================================================
  function show(v) {
    view = v;
    $("#home").hidden = v !== "home"; $("#chat").hidden = v !== "chat"; $("#settings").hidden = v !== "settings"; $("#wiki").hidden = v !== "wiki";

    $$(".rail-btn").forEach((b) => b.classList.toggle("on", b.dataset.nav === v));
    $("#homeItem").classList.toggle("on", v === "home");
    $("#delChat").hidden = !(v === "chat" && conv?.messages.length);
    $("#title").textContent = v === "home" ? "Home" : v === "settings" ? "Settings" : v === "wiki" ? "Sparky wiki" : conv?.title || "New chat";
    if (v === "settings") fillSettings();
    if (v === "home") renderHome();
    refreshList(); drawAgents(); syncAgent();
  }
  const touch = () => matchMedia("(pointer: coarse)").matches;
  // tapping the conversation closes the on-screen keyboard
  for (const sel of ["#log", "#empty"]) document.querySelector(sel)?.addEventListener("pointerdown", (e) => {
    if (touch() && document.activeElement === $("#input") && !e.target.closest("button, a, input, select, textarea")) $("#input").blur();
  });
  function startNew(go = true) {
    if (busy) stop();
    conv = newConv(); pending = []; drawFiles(); syncControls(); render();
    if (go) { show("chat"); if (!touch()) $("#input").focus(); } // on phones/tablets the keyboard waits until you tap the box
  }
  function openConv(id) {
    if (busy) stop();
    const c = convs.find((x) => x.id === id); if (!c) return;
    conv = structuredClone(c); pickAgent = agentOf(conv); syncControls(); render(); show("chat");
  }
  function syncControls() { $("#tier").value = conv.tier || "default"; $("#effort").value = conv.effort || "medium"; $("#web").checked = !!conv.web; }
  const changed = () => { if (conv.messages.length) save(); };
  $("#tier").onchange = () => { conv.tier = $("#tier").value; changed(); if ($("#tier").value === "complex") emote("!"); };
  $("#effort").onchange = () => { conv.effort = $("#effort").value; changed(); };
  $("#web").onchange = () => { conv.web = $("#web").checked; changed(); if (conv.web) emote("sparkle"); };

  $$(".rail-btn").forEach((b) => b.onclick = () => {
    const n = b.dataset.nav;
    if (n === "home") show("home");
    else if (n === "new") startNew();
    else if (n === "settings") show("settings");
    else if (n === "wiki") show("wiki");
  });
  $("#logo").onclick = () => show("home");
  $("#homeItem").onclick = () => { show("home"); closeSide(); };
  $("#newChat").onclick = () => { startNew(); closeSide(); };
  $("#topNew").onclick = () => startNew();
  $("#seeAll").onclick = () => { openSide(); $("#find").focus(); };
  $("#delChat").onclick = async () => {
    const b = $("#delChat");
    if (!b.classList.contains("sure")) { b.classList.add("sure"); b.querySelector("span").textContent = "Click again to delete"; setTimeout(() => { b.classList.remove("sure"); b.querySelector("span").textContent = "Delete"; }, 3000); return; }
    b.classList.remove("sure"); b.querySelector("span").textContent = "Delete";
    removeConv(conv.id); show("home");
  };
  function removeConv(id) {
    gone.add(id); saveGone();
    convs = convs.filter((x) => x.id !== id);
    // delete after any save of this chat still on its way, so the save can't bring it back
    if (db && uid) saving.set(id, (saving.get(id) || Promise.resolve()).then(() => col().doc(id).delete()).catch(() => {}));
    if (conv?.id === id) startNew(false);
    saveLocal(); refreshAll();   // the stats are counted from the chats that remain, so they drop at once
  }
  $("#menu").onclick = openSide; $("#scrim").onclick = closeSide;
  for (const b of $$("[data-mnav]")) b.onclick = () => { show(b.dataset.mnav); closeSide(); };

  function openSide() { if (matchMedia("(max-width: 820px)").matches) { document.body.classList.add("side-open"); $("#scrim").hidden = false; } }
  function closeSide() { document.body.classList.remove("side-open"); $("#scrim").hidden = true; }
  $("#find").addEventListener("input", refreshList);

  function dayGroup(t) {
    const d = Math.floor((new Date().setHours(0, 0, 0, 0) - new Date(t).setHours(0, 0, 0, 0)) / 864e5);
    return d <= 0 ? "Today" : d === 1 ? "Yesterday" : d < 7 ? "Previous 7 days" : "Older";
  }
  function refreshList() {
    const nav = $("#convs"); nav.replaceChildren();
    const q = $("#find").value.trim().toLowerCase();
    const list = convs.filter((c) => c.messages?.length && (!q || (c.title || "").toLowerCase().includes(q) || c.messages.some((m) => (m.text || "").toLowerCase().includes(q))));
    if (!list.length) { nav.append(el("p", "none", q ? "No chats match." : "Your chats will show up here.")); return; }
    let group = "";
    for (const c of list) {
      const g = dayGroup(c.updated);
      if (g !== group) { nav.append(el("div", "conv-group", g)); group = g; }
      const row = el("div", "conv" + (view === "chat" && conv && c.id === conv.id ? " on" : ""));
      const open = el("button", "open"); open.type = "button"; const oi = el("img"); oi.src = AGENTS[agentOf(c)].head; oi.alt = ""; open.append(oi, el("span", "", c.title || "New chat"));
      open.onclick = () => { openConv(c.id); closeSide(); };
      const del = el("button", "del"); del.type = "button"; del.innerHTML = ICON.x; del.setAttribute("aria-label", "Delete chat");
      del.onclick = () => {
        if (!del.classList.contains("sure")) { del.classList.add("sure"); del.textContent = "Delete?"; setTimeout(() => { del.classList.remove("sure"); del.innerHTML = ICON.x; }, 3000); return; }
        removeConv(c.id); if (view === "home") renderHome(); else if (conv && !conv.messages.length) show("home");
      };
      row.append(open, del); nav.append(row);
    }
  }

  // =====================================================================================
  //  Home: usage stats
  // =====================================================================================
  const usage = () => ledger.map((r) => ({ role: "assistant", ...r, tier: r.tier || "default" }));
  function allMsgs() {
    const out = [];
    for (const c of convs) for (const m of c.messages || []) out.push({ ...m, at: m.at || c.updated, tokOut: m.role === "assistant" ? (m.tokOut ?? est(m.text)) : 0, tokIn: m.tokIn || 0, tier: m.tierApplied || c.tier || "default", convId: c.id });
    return out;
  }
  function renderHome() {
    const h = new Date().getHours();
    $("#greet").textContent = h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
    const answers = usage(), now = new Date();

    // tokens this month, split by model tier
    const month = answers.filter((m) => { const d = new Date(m.at); return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear(); });
    const byTier = { quick: 0, default: 0, complex: 0 };
    for (const m of month) byTier[m.tier in byTier ? m.tier : "default"] += m.tokIn + m.tokOut;
    const total = byTier.quick + byTier.default + byTier.complex;
    $("#tokMonth").textContent = fmt(total);
    $("#monthTag").textContent = now.toLocaleDateString("en-US", { month: "long" });
    const bars = $("#tierBars"); bars.replaceChildren();
    if (!total) bars.append(el("i", "empty-bar"));
    else for (const t of ["quick", "default", "complex"]) if (byTier[t]) { const i = el("i"); i.style.flex = String(byTier[t]); i.style.background = TIER_COLOR[t]; bars.append(i); }
    const leg = $("#tierLegend"); leg.replaceChildren();
    for (const t of ["quick", "default", "complex"]) { const li = el("li"), i = el("i"); i.style.background = TIER_COLOR[t]; li.append(i, TIER[t] + " ", el("b", "", fmt(byTier[t]))); leg.append(li); }

    // recent chats
    const rec = $("#recent"); rec.replaceChildren();
    const list = convs.filter((c) => c.messages?.length).slice(0, 5);
    if (!list.length) rec.append(el("p", "empty-card", "No chats yet. Ask Sparky something above to get going."));
    list.forEach((c, i) => {
      if (i === 0) rec.append(el("div", "rc-label", "Latest"));
      if (i === 1) rec.append(el("div", "rc-label", "Earlier"));
      const last = [...c.messages].reverse().find((m) => m.text) || {};
      const b = el("button", "rc"); b.type = "button"; b.onclick = () => openConv(c.id);
      const av = el("span", "av"), img = el("img"); img.src = AGENTS[agentOf(c)].head; img.alt = ""; av.append(img);
      const mins = Math.max(0, Math.round((Date.now() - c.updated) / 60000));
      const ago = mins < 1 ? "now" : mins < 60 ? mins + "m" : mins < 1440 ? Math.round(mins / 60) + "h" : Math.round(mins / 1440) + "d";
      const cls = i === 0 ? "b-green" : mins < 60 ? "b-teal" : mins < 1440 ? "b-orange" : "b-red";
      av.style.setProperty("--dot", i === 0 ? "var(--green)" : mins < 1440 ? "var(--orange)" : "var(--faint)");
      const txt = el("span", "txt"); txt.append(el("span", "t", c.title || "New chat"), el("span", "s", (last.role === "assistant" ? "Sparky: " : "You: ") + (last.text || "").replace(/```[\s\S]*?(```|$)/g, " [code] ").replace(/[#*_`>|~]+/g, "").replace(/\[([^\]]*)\]\([^)]*\)/g, "$1").replace(/\s+/g, " ").trim().slice(0, 80)));
      b.append(av, txt, el("span", "badge " + cls, i === 0 && mins < 60 ? "Active" : ago));
      rec.append(b);
    });

    // response time, last 7 days
    const week = answers.filter((m) => m.ms && Date.now() - m.at < 7 * 864e5);
    const avg = week.length ? week.reduce((s, m) => s + m.ms, 0) / week.length / 1000 : 0;
    $("#avgTime").textContent = week.length ? (avg < 10 ? avg.toFixed(1) : Math.round(avg)) + "s" : "–";
    drawGauge(["quick", "default", "complex"].map((t) => [TIER_COLOR[t], week.filter((m) => m.tier === t).length]));
    const days = $("#days"); days.replaceChildren();
    const byDay = new Map();
    for (const m of week) { const k = dayKey(m.at); if (!byDay.has(k)) byDay.set(k, { t: m.at, v: [] }); byDay.get(k).v.push(m.ms); }
    const dl = [...byDay.values()].sort((a, b) => b.t - a.t).slice(0, 3);
    if (!dl.length) days.append(el("li", "", "Answer times show up after your first chat."));
    dl.forEach((d, i) => {
      const li = el("li"), mark = el("i"); mark.style.background = ["#a77bf3", "#22b3f2", "#f2bd4b"][i];
      const a = d.v.reduce((s, x) => s + x, 0) / d.v.length / 1000;
      li.append(mark, el("span", "", new Date(d.t).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })), el("b", "", (a < 10 ? a.toFixed(1) : Math.round(a)) + "s"));
      days.append(li);
    });
    drawChart();
  }
  function drawGauge(parts) {
    const g = $("#gaugeSvg"); g.replaceChildren();
    const cx = 100, cy = 100, R = 80, W = 18;
    const arc = (a0, a1, color) => {
      const p = (a) => [cx + R * Math.cos(a), cy + R * Math.sin(a)];
      const [x0, y0] = p(a0), [x1, y1] = p(a1);
      g.append(svgEl("path", { d: `M${x0} ${y0} A${R} ${R} 0 ${a1 - a0 > Math.PI ? 1 : 0} 1 ${x1} ${y1}`, stroke: color, "stroke-width": W, fill: "none", "stroke-linecap": "butt" }));
    };
    arc(Math.PI, 2 * Math.PI, "#eef0f5");
    const total = parts.reduce((s, p) => s + p[1], 0); if (!total) return;
    let a = Math.PI; const gap = 0.03;
    for (const [color, n] of parts) { if (!n) continue; const span = Math.PI * n / total; arc(a + (a > Math.PI ? gap : 0), a + span, color); a += span; }
  }

  // tokens over time: Sparky's replies above the line, your messages (the prompt sent each turn) below
  const chartBox = $("#chart");
  function drawChart() {
    const W = chartBox.clientWidth, H = chartBox.clientHeight; if (!W) return;
    const range = $("#range").value, now = new Date(), buckets = [];
    if (range === "daily") for (let i = 13; i >= 0; i--) { const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i); buckets.push({ k: dayKey(d), label: d.toLocaleDateString("en-US", { month: "short", day: "numeric" }), full: d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" }), out: 0, inn: 0 }); }
    else for (let i = 11; i >= 0; i--) { const d = new Date(now.getFullYear(), now.getMonth() - i, 1); buckets.push({ k: d.getFullYear() + "-" + d.getMonth(), label: d.toLocaleDateString("en-US", { month: "short" }), full: d.toLocaleDateString("en-US", { month: "long", year: "numeric" }), out: 0, inn: 0 }); }
    const idx = new Map(buckets.map((b, i) => [b.k, i]));
    for (const m of usage()) {
      const d = new Date(m.at), k = range === "daily" ? dayKey(d) : d.getFullYear() + "-" + d.getMonth();
      if (idx.has(k)) { const b = buckets[idx.get(k)]; b.out += m.tokOut; b.inn += m.tokIn; }
    }
    const raw = Math.max(1, ...buckets.map((b) => Math.max(b.out, b.inn)));
    const mag = Math.pow(10, Math.floor(Math.log10(raw))), max = [1, 2, 2.5, 5, 10].map((f) => f * mag).find((v) => v >= raw); // a round top for the axis
    const L = 44, B = 22, T = 8, mid = T + (H - T - B) / 2, half = (H - T - B) / 2 - 2, bw = (W - L) / buckets.length;
    const s = svgEl("svg", { viewBox: `0 0 ${W} ${H}` });
    for (const f of [1, 0.5, 0, -0.5, -1]) {
      const y = mid - f * half;
      s.append(svgEl("line", { x1: L, x2: W, y1: y, y2: y, stroke: f === 0 ? "#dcdde6" : "#f0f0f5", "stroke-dasharray": f === 0 ? "" : "3 4" }));
      const t = svgEl("text", { x: L - 8, y: y + 4, "text-anchor": "end" }); t.textContent = fmt(Math.abs(f) * max); s.append(t);
    }
    const every = Math.ceil(buckets.length / Math.max(2, Math.floor((W - L) / 56)));
    buckets.forEach((b, i) => {
      const x = L + i * bw, w = Math.max(4, Math.min(22, bw * 0.5)), cx = x + bw / 2;
      const hu = b.out / max * half, hd = b.inn / max * half;
      const g = svgEl("g", { class: "bar" });
      if (hu > 0) g.append(svgEl("rect", { x: cx - w / 2, y: mid - hu, width: w, height: hu, rx: 3, fill: "#22b3f2" }));
      if (hd > 0) g.append(svgEl("rect", { x: cx - w / 2, y: mid + 1, width: w, height: hd, rx: 3, fill: "#f6c4b4" }));
      const hit = svgEl("rect", { x, y: T, width: bw, height: H - T - B, fill: "transparent" });
      hit.addEventListener("pointerenter", (e) => { g.style.opacity = .75; tip(e, b); });
      hit.addEventListener("pointermove", (e) => tip(e, b));
      hit.addEventListener("pointerleave", () => { g.style.opacity = 1; $("#tip").hidden = true; });
      g.append(hit); s.append(g);
      if (i % every === 0 || i === buckets.length - 1) { const t = svgEl("text", { x: cx, y: H - 6, "text-anchor": "middle" }); t.textContent = b.label; s.append(t); }
    });
    chartBox.replaceChildren(s);
  }
  function tip(e, b) {
    const t = $("#tip"); t.hidden = false; t.replaceChildren();
    t.append(el("b", "", b.full));
    const row = (c, label, v) => { const d = el("div"), i = el("i"); i.style.background = c; d.append(i, `${label}: ${fmt(v)}`); t.append(d); };
    row("#22b3f2", "Replies", b.out); row("#f6c4b4", "Your messages", b.inn);
    t.style.left = Math.min(innerWidth - 180, e.clientX + 12) + "px"; t.style.top = e.clientY - 60 + "px";
  }
  $("#range").onchange = drawChart;
  new ResizeObserver(() => { if (view === "home") drawChart(); }).observe(chartBox);

  // ---------------- Home: the Sparky family hangs out and interacts
  const fam = { el: [$("#famA"), $("#famB")], busy: false, next: performance.now() + 2500 };
  const famSend = (i, cmd, extra = {}) => { try { fam.el[i].contentWindow?.postMessage({ sparky: cmd, ...extra }, "*"); } catch {} };
  const both = (cmd, extra) => { famSend(0, cmd, extra); famSend(1, cmd, extra); };
  const famEmote = (i, kind) => { if (SET.emotes) famSend(i, "emote", { kind }); };
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const famMove = (dx) => { fam.el[0].style.transform = `translateX(${dx}px)`; fam.el[1].style.transform = `translateX(${-dx}px) scaleX(-1)`; };
  fam.el[1].addEventListener("load", () => { famSend(1, "facing", { dir: -1 }); famMove(0); }); // Biz Sparky faces his brother
  famMove(0);
  const ACTS = {
    async highFive() { both("walk", { on: true }); famMove(34); await wait(950); both("walk", { on: false }); both("pose", { pose: "cheer" }); await wait(450);
      both("bounce"); both("shake"); famEmote(0, "star"); famEmote(1, "sparkle"); await wait(1500); famMove(0); both("pose", { pose: "wave" }); },
    async wave() { both("pose", { pose: "wave" }); famEmote(0, "heart"); await wait(500); famEmote(1, "heart"); await wait(1800); },
    async dance() { both("pose", { pose: "cheer" }); famEmote(0, "note"); famEmote(1, "note");
      for (let k = 0; k < 3; k++) { await wait(450); both("bounce"); } await wait(900); both("pose", { pose: "wave" }); },
    async joke() { famSend(0, "pose", { pose: "point" }); famEmote(0, "?"); await wait(1300); famSend(1, "pose", { pose: "cheer" }); famSend(1, "shake"); famEmote(1, "!");
      await wait(900); famEmote(0, "heart"); famSend(0, "pose", { pose: "cheer" }); await wait(1400); both("pose", { pose: "wave" }); },
    async think() { both("pose", { pose: "think" }); await wait(2200); famEmote(1, "sparkle"); famSend(1, "pose", { pose: "point" }); await wait(800);
      famSend(0, "pose", { pose: "cheer" }); famEmote(0, "!"); await wait(1400); both("pose", { pose: "wave" }); },
  };
  async function famLoop() {
    if (view === "home" && !document.hidden && SET.showSparky && !fam.busy && performance.now() > fam.next) {
      fam.busy = true;
      const k = Object.keys(ACTS); try { await ACTS[k[Math.random() * k.length | 0]](); } catch {}
      fam.busy = false; fam.next = performance.now() + 4500 + Math.random() * 4000;
    }
    setTimeout(famLoop, 500);
  }
  famLoop();
  $("#askBtn").onclick = () => startNew();
  $("#toWiki").onclick = () => show("wiki");
  for (const box of $$(".wiki-ask")) box.addEventListener("click", (e) => {
    const b = e.target.closest("button"); if (!b) return;
    pickAgent = box.dataset.agent; startNew(); input.value = b.textContent; autosize(); updateSend(); comp.requestSubmit();
  });

  // =====================================================================================
  //  Chat rendering
  // =====================================================================================
  function render() {
    document.body.classList.toggle("has-chat", conv.messages.length > 0);
    const log = $("#log"); log.replaceChildren();
    conv.messages.forEach((m, i) => log.append(m.role === "user" ? userEl(m) : botEl(m, { last: i === conv.messages.length - 1 })));
    scrollDown(true);
    if (view === "chat") { $("#title").textContent = conv.title || "New chat"; $("#delChat").hidden = !conv.messages.length; }
  }
  function userEl(m) {
    const frag = document.createDocumentFragment(), wrap = el("div", "msg user"), box = el("div");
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
    const turn = el("div", "msg bot"), av = el("img", "av"); av.src = AGENTS[agentOf(conv)].head; av.alt = "";
    const main = el("div", "main"), who = el("div", "who");
    who.append(el("b", "", AGENTS[agentOf(conv)].name), el("span", "", "· " + (TIER[m.tierApplied] || "Claude") + (m.ms ? ` · ${(m.ms / 1000).toFixed(1)}s` : "")));
    const body = el("div", "body"); main.append(who, body); turn.append(av, main);
    fillBot(body, m, !live);
    if (!live) {
      const acts = el("div", "actions");
      const copy = el("button"); copy.type = "button"; copy.innerHTML = ICON.copy + "Copy"; copy.onclick = () => copyText(m.text, copy); acts.append(copy);
      if (last) { const retry = el("button"); retry.type = "button"; retry.innerHTML = ICON.retry + "Retry"; retry.onclick = () => regenerate(); acts.append(retry); }
      main.append(acts);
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
  function scrollDown(force) { const log = $("#log"); if (force || log.scrollHeight - log.scrollTop - log.clientHeight < 160) log.scrollTop = log.scrollHeight; }

  // =====================================================================================
  //  Attachments, composer
  // =====================================================================================
  async function addFiles(list) {
    const lim = limits?.images; if (!lim) return;
    for (const f of list) {
      if (!lim.mediaTypes.includes(f.type)) { flash(`${f.name}: only ${lim.mediaTypes.map((t) => t.split("/")[1].toUpperCase()).join(", ")} images can be attached.`); continue; }
      if (f.size > lim.maxInputBytes) { flash(`${f.name} is too large.`); continue; }
      if (pending.length >= lim.maxCount) { flash(`At most ${lim.maxCount} images per message.`); break; }
      pending.push({ file: f, url: URL.createObjectURL(f) });
    }
    if (pending.length) emote("heart");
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
  function flash(msg) { const b = $("#unavailable"); b.textContent = msg; b.hidden = false; setTimeout(() => { if (sample) b.hidden = true; }, 4000); emote("sweat"); }
  $("#attach").onclick = () => $("#file").click();
  $("#file").onchange = (e) => { addFiles([...e.target.files]); e.target.value = ""; };
  const comp = $("#composer");
  comp.addEventListener("dragover", (e) => { if (limits?.images) { e.preventDefault(); comp.classList.add("drop"); } });
  comp.addEventListener("dragleave", () => comp.classList.remove("drop"));
  comp.addEventListener("drop", (e) => { e.preventDefault(); comp.classList.remove("drop"); addFiles([...e.dataTransfer.files]); });
  const input = $("#input");
  input.addEventListener("paste", (e) => { const fs = [...(e.clipboardData?.files || [])]; if (fs.length && limits?.images) { e.preventDefault(); addFiles(fs); } });
  function autosize() { input.style.height = "auto"; input.style.height = input.scrollHeight + "px"; }
  function updateSend() { $("#send").disabled = busy || !sample || (!input.value.trim() && !pending.length); }
  input.addEventListener("input", () => { autosize(); updateSend(); });
  const strollOver = () => { if (!busy && !S.walking && S.x < .85) walkTo(0.92); };
  input.addEventListener("focus", strollOver); input.addEventListener("pointerdown", strollOver); // he strolls over towards the send button
  input.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !e.shiftKey && !e.isComposing && (SET.enterSend || e.ctrlKey || e.metaKey)) { e.preventDefault(); comp.requestSubmit(); return; }
    if (!busy && e.key.length === 1 && !e.metaKey && !e.ctrlKey) {
      S.typingUntil = performance.now() + 2500; stopWalk(); stopPointing();
      pose("type"); sparky("tap", { ch: e.key }); idle(1600);
      if (e.key === "?" ) emote("?"); else if (e.key === "!") emote("!");
    }
  });
  comp.addEventListener("submit", (e) => {
    e.preventDefault();
    const text = input.value.trim();
    if (busy || !sample || (!text && !pending.length)) return;
    const msg = { id: uidGen(), role: "user", text, at: Date.now(), ...(pending.length ? { images: pending.length } : {}) };
    const files = pending.map((p) => p.file);
    if (pending.length) thumbs.set(msg.id, pending.map((p) => p.url));
    if (!conv.title) conv.title = (text || "Image").replace(/\s+/g, " ").slice(0, 60);
    conv.messages.push(msg);
    input.value = ""; pending = []; drawFiles(); autosize();
    emote(text.includes("?") ? "?" : "!");
    save(); render(); respond(files);
  });
  $("#stop").onclick = () => stop();
  function drawAgents() {
    for (const [box, inChat] of [[$("#chatAgents"), true]]) {
      box.replaceChildren();
      for (const [k, a] of Object.entries(AGENTS)) {
        const on = (inChat ? agentOf(conv) : pickAgent) === k;
        const b = el("button", "agent"); b.type = "button"; b.setAttribute("role", "radio"); b.setAttribute("aria-checked", on);
        const im = el("img"); im.src = a.head; im.alt = ""; b.append(im, a.name, el("small", "", "· " + a.blurb));
        b.onclick = () => { pickAgent = k; if (inChat && !conv.messages.length) conv.agent = k; drawAgents(); syncAgent(); };
        box.append(b);
      }
    }
  }
  function syncAgent() { // greeting, suggestions and Sparky's outfit match who you're talking to
    const k = view === "chat" ? agentOf(conv) : pickAgent, a = AGENTS[k];
    $("#emptyAv").src = a.head; $("#emptyTitle").textContent = `Hi, I'm ${a.name}!`; $("#emptyText").textContent = a.hello;
    $("#input").placeholder = `Message ${a.name}…`;
    const chips = $("#chips"); chips.replaceChildren();
    for (const c of freshChips(k)) { const b = el("button", "", c); b.type = "button"; b.onclick = () => { input.value = c; autosize(); updateSend(); comp.requestSubmit(); }; chips.append(b); }
    if (S.skin !== a.skin) { S.skin = a.skin; sparky("skin", { skin: a.skin }); }
    $("#chatAgents").hidden = !!conv?.messages.length;
  }
  function saveSet() { try { localStorage.setItem(SET_KEY, JSON.stringify(SET)); } catch {} applySettings(); $("#setNote").textContent = "Saved."; }
  for (const g of $$("[data-seg]")) g.addEventListener("click", (e) => {
    const b = e.target.closest("button[data-v]"); if (!b) return;
    const k = g.dataset.seg; SET[k] = k === "scale" ? Number(b.dataset.v) : b.dataset.v;
    if (k === "agent") pickAgent = SET.agent;
    fillSettings(); saveSet();
  });
  for (const t of $$("[data-tab]")) t.addEventListener("click", () => {
    for (const x of $$("[data-tab]")) x.classList.toggle("on", x === t);
    for (const p of $$("[data-pane]")) p.hidden = p.dataset.pane !== t.dataset.tab;
  });
  new MutationObserver(applySettings).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  matchMedia("(prefers-color-scheme: dark)").addEventListener?.("change", applySettings);
  function fillSettings() {
    for (const g of $$("[data-seg]")) for (const b of g.querySelectorAll("button[data-v]")) b.classList.toggle("on", String(SET[g.dataset.seg]) === b.dataset.v);
    for (const e of $$("[data-set]")) { const k = e.dataset.set; if (e.type === "checkbox") e.checked = !!SET[k]; else e.value = String(SET[k]); }
    applySettings();
  }
  for (const e of $$("[data-set]")) e.addEventListener(e.tagName === "TEXTAREA" || e.type === "range" ? "input" : "change", () => {
    const k = e.dataset.set; SET[k] = e.type === "checkbox" ? e.checked : e.type === "range" ? Number(e.value) : e.value;
    try { localStorage.setItem(SET_KEY, JSON.stringify(SET)); } catch {}
    if (k === "agent") pickAgent = SET.agent;
    applySettings(); $("#setNote").textContent = "Saved.";
  });
  for (const b of $$("[data-act]")) b.addEventListener("click", () => {
    if (!b.classList.contains("sure")) { const t = b.textContent; b.classList.add("sure"); b.textContent = "Click again to confirm"; setTimeout(() => { b.classList.remove("sure"); b.textContent = t; }, 3000); b.dataset.t = t; return; }
    b.classList.remove("sure"); b.textContent = b.dataset.t;
    const act = b.dataset.act;
    if (act === "clearChats") { for (const c of [...convs]) removeConv(c.id); $("#setNote").textContent = "All chats deleted. Usage stats were kept."; }
    if (act === "resetUsage") { usageResetAt = Date.now(); try { localStorage.setItem("sparky-usage-reset", String(usageResetAt)); } catch {} ledger = []; saveUsage(); $("#setNote").textContent = "Usage stats reset."; }
    if (act === "resetSettings") { SET = { ...DEFAULTS }; try { localStorage.removeItem(SET_KEY); } catch {} pickAgent = SET.agent; fillSettings(); $("#setNote").textContent = "Settings reset."; }
  });
  function setBusy(on) { busy = on; $("#send").hidden = on; $("#stop").hidden = !on; updateSend(); }
  function stop() { ctrl?.abort(); }
  function regenerate() {
    if (busy) return;
    while (conv.messages.length && conv.messages.at(-1).role === "assistant") conv.messages.pop();
    const u = conv.messages.at(-1); if (!u) return;
    delete u.refused; delete u.note; save(); render(); respond([]);
  }

  // =====================================================================================
  //  Asking Claude
  // =====================================================================================
  const MAX_BYTES = 200 * 1024;
  function buildInput(c) {
    const turns = [], msgs = c.messages.filter((m) => !m.refused);
    msgs.forEach((m, i) => {
      let content = m.text || "";
      if (m.role === "user" && m.images && i !== msgs.length - 1) content = `[I shared ${m.images === 1 ? "an image" : m.images + " images"} here earlier.]\n` + content;
      if (!content.trim()) content = m.role === "user" ? "(see the attached image)" : "(no answer)";
      turns.push({ role: m.role, content });
    });
    const size = () => new Blob([RULES(agentOf(c)), ...turns.map((t) => t.content)]).size;
    while (turns.length > 1 && size() > MAX_BYTES) { turns.shift(); while (turns.length > 1 && turns[0].role !== "user") turns.shift(); }
    return [{ role: "user", content: RULES(agentOf(c)) + prefsText() }, ...turns];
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
    stopPointing(); setBusy(true); stopWalk(); wake();
    pose("think");
    const me = conv, t0 = performance.now();
    const live = { id: uidGen(), role: "assistant", text: "", tierApplied: me.tier };
    const turn = botEl(live, { live: true }), body = turn.querySelector(".body");
    $("#log").append(turn); scrollDown(true);
    let lastDraw = 0, drawT = 0, lastTap = 0, started = false;
    const draw = () => {
      clearTimeout(drawT);
      const go = () => { lastDraw = performance.now(); if (me === conv) { fillBot(body, live, false); scrollDown(); } };
      if (performance.now() - lastDraw > 80) go(); else drawT = setTimeout(go, 80);
    };
    ctrl = new AbortController();
    const web = !!(me.web && limits?.webSearch);
    const inputTurns = buildInput(me);
    const tokIn = Math.ceil(new Blob(inputTurns.map((t) => t.content)).size / 4);
    const opts = {
      signal: ctrl.signal, cache: false, modelTier: me.tier, effort: me.effort,
      ...(web ? { webSearch: true } : {}), ...(files.length ? { images: files } : {}),
      onText: ({ text, delta }) => {
        live.text = text; draw();
        if (!started) { started = true; pose("type"); }
        const t = performance.now();
        if (t - lastTap > 70) { lastTap = t; sparky("tap", { ch: delta.trim().slice(-1) }); }
      },
    };
    let failure = null, aborted = false;
    try {
      const res = await sample(inputTurns, opts);
      Object.assign(live, { text: res.text, tierApplied: res.modelTierApplied || me.tier, at: Date.now(), ms: Math.round(performance.now() - t0), tokIn, tokOut: est(res.text), web });
      addUsage({ id: live.id, at: live.at, tokIn, tokOut: live.tokOut, ms: live.ms, tier: live.tierApplied, web, img: files.length > 0 });
      if (Array.isArray(res.sources) && res.sources.length) live.sources = res.sources.filter((s) => s && typeof s.url === "string").map((s) => ({ url: String(s.url), title: String(s.title || s.url) }));
      if (res.truncated) live.note = "This answer hit the length limit and was cut off.";
      me.messages.push(live);
      sparky("bounce"); if (SET.point) pointAtAnswer(); else { pose("cheer"); emote("star"); idle(2600); }
    } catch (e) {
      const code = e?.code || "upstream_error";
      if (code === "cancelled") aborted = true;
      if (code === "refused") {
        const u = me.messages.at(-1); u.refused = true; u.note = "Claude declined to answer this. Try rephrasing it.";
        pose("think"); emote("sweat");
      } else {
        if (e?.text?.trim()) { Object.assign(live, { text: e.text, note: aborted ? "Stopped." : "Interrupted.", at: Date.now(), tokIn, tokOut: est(e.text) }); me.messages.push(live);
          addUsage({ id: live.id, at: live.at, tokIn, tokOut: live.tokOut, ms: 0, tier: me.tier, web, img: files.length > 0 }); }
        if (aborted) { idle(0); emote("?"); }
        else { failure = ERRORS[code] || ERRORS.upstream_error; pose("think"); emote("sweat"); sparky("shake"); }
        if (code === "not_granted" || code === "sampling_disabled") disableChat(ERRORS[code]);
      }
    }
    save(me); setBusy(false); ctrl = null; S.lastAct = performance.now();
    if (me === conv) { render(); if (failure) showProblem(failure); }
  }
  function showProblem(msg) {
    const p = el("div", "problem"); p.append(el("div", "", msg));
    const acts = el("div", "actions"), retry = el("button"); retry.type = "button"; retry.innerHTML = ICON.retry + "Try again";
    retry.onclick = () => regenerate(); acts.append(retry); p.append(acts);
    $("#log").append(p); scrollDown(true);
  }
  function disableChat(msg) { sample = null; const b = $("#unavailable"); b.textContent = msg; b.hidden = false; updateSend(); }

  // =====================================================================================
  //  Start
  // =====================================================================================
  const hot = window.claude?.hot;
  hot?.snapshot?.(() => ({ draft: input.value, view }));
  applySettings();
  // one-time switch to per-device stats: the old log mixed in other devices' usage, so start fresh here
  try { if (!localStorage.getItem("sparky-usage-device-v2")) { ledger = []; localStorage.setItem(USAGE_LOCAL, "[]"); localStorage.setItem("sparky-usage-device-v2", "1"); } } catch {}
  merge(loadLocal());
  startNew(false); show("home"); setBusy(false);
  note(convs.length ? "Loaded from this browser…" : "");
  if (!window.claude) { disableChat("Open this page in Claude to chat with Sparky."); return; }
  claude.use("sample").then(async (s) => {
    if (!s) { disableChat("Chatting with Claude isn't available in this view."); return; }
    sample = s; limits = await s.limits().catch(() => null);
    $("#attach").hidden = !limits?.images;
    if (limits?.images) $("#file").accept = limits.images.mediaTypes.join(",");
    $("#webWrap").hidden = !limits?.webSearch;
    updateSend();
  });
  Promise.all([claude.use("db"), claude.use("user")]).then(async ([d, u]) => {
    const id = u ? await u.id().catch(() => null) : null;
    if (!d || !id) { note(`Saved in this browser only (cloud storage ${!d ? "isn't available here" : "couldn't identify you"}).`); return; }
    db = d; uid = id;
    await loadChats();
  }).catch(() => note("Saved in this browser only (cloud storage didn't start)."));
  document.addEventListener("visibilitychange", () => { if (!document.hidden && view === "home") renderHome(); });
  setInterval(() => { if (view === "home" && !document.hidden) renderHome(); }, 60000);
  const restore = (data) => { if (data?.draft && !input.value) { input.value = data.draft; autosize(); updateSend(); } };
  if (hot?.ready) hot.ready(restore); else restore(hot?.data);
})();
