// Stands in for Claude's page runtime: the app asks claude.use("sample") and gets a local AI (Ollama) instead.
(() => {
  const KEY = "sparky-local-model";
  let list = [];
  const pick = () => { const want = localStorage.getItem(KEY); return list.includes(want) ? want : list[0]; };
  const fail = (code, text = "") => Object.assign(new Error(code), { code, text });
  const sample = async (turns, opts = {}) => {
    if (!list.length) list = (await fetch("/api/models").then((r) => r.json()).catch(() => ({}))).models || [];
    const model = pick();
    if (!model) throw fail("upstream_error");
    const temp = { quick: 0.9, low: 0.9, high: 0.5 }[opts.effort] ?? 0.7;
    let text = "", res;
    try {
      res = await fetch("/api/chat", { method: "POST", signal: opts.signal, headers: { "content-type": "application/json" },
        body: JSON.stringify({ model, messages: turns.map((t) => ({ role: t.role, content: t.content })), options: { temperature: temp } }) });
    } catch { throw fail(opts.signal?.aborted ? "cancelled" : "upstream_error"); }
    if (!res.ok) throw fail("upstream_error");
    const rd = res.body.getReader(), dec = new TextDecoder(); let buf = "";
    const clean = (s) => s.replace(/<think>[\s\S]*?(<\/think>|$)/g, "").replace(/^\s+/, "");
    try {
      for (;;) {
        const { value, done } = await rd.read(); if (done) break;
        buf += dec.decode(value, { stream: true });
        let i; while ((i = buf.indexOf("\n")) >= 0) {
          const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1); if (!line) continue;
          const j = JSON.parse(line); if (j.error) throw fail("upstream_error", text);
          const d = j.message?.content || ""; if (!d) continue;
          const before = clean(text); text += d; const now = clean(text);
          if (now !== before) opts.onText?.({ text: now, delta: now.slice(before.length) });
        }
      }
    } catch (e) { throw e.code ? e : fail(opts.signal?.aborted ? "cancelled" : "upstream_error", clean(text)); }
    return { text: clean(text), modelTierApplied: opts.modelTier };
  };
  sample.limits = async () => ({ webSearch: false, images: null });
  window.claude = { use: async (name) => (name === "sample" ? sample : null) };
  // model picker: a small menu in the composer footer, filled from the models installed in Ollama
  addEventListener("DOMContentLoaded", async () => {
    list = (await fetch("/api/models").then((r) => r.json()).catch(() => ({}))).models || [];
    const fine = document.querySelector(".fine"); if (!fine) return;
    const sel = document.createElement("select"); sel.title = "Which local AI model Sparky uses";
    sel.style.cssText = "margin-left:8px;font-size:12px;border-radius:8px;padding:2px 6px";
    if (!list.length) { fine.textContent = "Ollama isn't running or has no models. Run Install Sparky.bat, then reload."; return; }
    for (const m of list) sel.append(new Option(m, m, false, m === pick()));
    sel.onchange = () => localStorage.setItem(KEY, sel.value);
    fine.append(" Model:", sel);
  });
})();
