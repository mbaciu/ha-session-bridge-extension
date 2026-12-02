// Paste helper for the portal login pages (HA Session Bridge). Remote browsers streamed to a
// phone (Selkies / VNC) cannot send Ctrl+V, but they do sync the phone's clipboard into the
// remote one. This adds a "Paste" button: tap a field, tap Paste, and the clipboard text is
// typed into that field. It only inserts what YOU copied; it never fills or submits by itself.
(() => {
  if (window.__haPaste) return; window.__haPaste = true;
  let target = null;
  document.addEventListener("focusin", (e) => {
    const el = e.target;
    if (el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA") && !["hidden", "checkbox", "radio", "submit", "button"].includes(el.type)) target = el;
  }, true);
  const bar = document.createElement("div");
  bar.style.cssText = "position:fixed;left:50%;bottom:16px;transform:translateX(-50%);z-index:2147483647;display:flex;gap:8px;align-items:center;font:600 16px system-ui,sans-serif";
  const btn = document.createElement("button");
  btn.type = "button";
  btn.textContent = "📋 Paste";
  btn.style.cssText = "padding:14px 26px;border:0;border-radius:14px;background:#1c9c8f;color:#fff;font:inherit;box-shadow:0 4px 14px rgba(0,0,0,.25);cursor:pointer";
  const msg = document.createElement("span");
  msg.style.cssText = "background:rgba(0,0,0,.75);color:#fff;padding:8px 12px;border-radius:10px;font-size:13px;display:none";
  bar.append(btn, msg);
  const say = (t) => { msg.textContent = t; msg.style.display = "inline"; clearTimeout(say.t); say.t = setTimeout(() => (msg.style.display = "none"), 2500); };
  btn.addEventListener("mousedown", (e) => e.preventDefault()); // keep the field focused
  btn.addEventListener("click", async () => {
    const ok = (el) => el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA") && !["hidden", "checkbox", "radio", "submit", "button"].includes(el.type) && el.offsetParent !== null;
    if (!ok(target)) target = ok(document.activeElement) ? document.activeElement : null;
    if (!ok(target)) target = [...document.querySelectorAll("input, textarea")].find((el) => ok(el) && !el.value) || null;
    if (!target) { say("Tap a field first"); return; }
    let text = "";
    try { text = await navigator.clipboard.readText(); } catch (e) { say("Clipboard not available"); return; }
    text = (text || "").replace(/[\r\n]+$/, "");
    if (!text) { say("Clipboard is empty"); return; }
    target.focus();
    const setter = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(target), "value").set;
    setter.call(target, text);
    target.dispatchEvent(new Event("input", { bubbles: true }));
    target.dispatchEvent(new Event("change", { bubbles: true }));
    say(target.type === "password" ? "Password pasted" : "Pasted");
  });
  // Details sent from the phone page (Home Assistant "fill" page): fill, never submit.
  const portal = location.host.includes("aquadumbravita") ? "aqua" : location.host.includes("ppcenergy") ? "ppc" : location.host.includes("orange.ro") ? "orange" : null;
  const visible = (el) => el && el.offsetParent !== null && !el.disabled;
  const setVal = (el, v) => { el.focus(); Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), "value").set.call(el, v);
    el.dispatchEvent(new Event("input", { bubbles: true })); el.dispatchEvent(new Event("change", { bubbles: true })); el.blur(); };
  let polls = 0;
  const loadedAt = Date.now();
  const pollFill = () => {
    const pw = [...document.querySelectorAll("input[type=password]")].find(visible);
    // a verification-code step (2FA): a visible short text/number/tel input, no password field
    const codeEl = pw ? null : [...document.querySelectorAll("input")].find((el) => visible(el)
      && ["text", "tel", "number", ""].includes(el.type) && (/otp|code|cod|token|pin/i.test(el.name + " " + el.id + " " + (el.autocomplete || ""))
      || (el.maxLength > 3 && el.maxLength < 9)));
    if (!portal || !(pw || codeEl) || polls++ > 3600) return;  // only on a login / code form (stops after ~2 h)
    // the portal's bot check goes stale on old login pages; a code (2FA) page must never be reloaded
    const fresh = codeEl ? true : Date.now() - loadedAt < 90000;
    chrome.runtime.sendMessage({ type: "get-fill", portal, fresh }, (r) => {
      if (r && r.reload) { say("Refreshing the page for a fresh check…"); location.reload(); return; }
      if (r && r.fill && r.fill.code) {
        const el = codeEl || [...document.querySelectorAll("input")].find((e) => visible(e) && /otp|code|cod/i.test(e.name + " " + e.id));
        if (el) { setVal(el, r.fill.code); say("Code filled from your phone – confirm it"); }
        return;
      }
      if (r && r.fill) {
        const user = [...document.querySelectorAll("input")].find((el) => visible(el) && ["text", "email", "tel"].includes(el.type));
        if (user) setVal(user, r.fill.user);
        setVal(pw, r.fill.password);
        say("Filled from your phone – tap the login button");
      }
    });
  };
  setInterval(pollFill, 2000);
  // the background worker pings us as soon as Home Assistant has details from the phone
  chrome.runtime.onMessage.addListener((m, _s, reply) => { if (m && m.type === "fill-now") { polls = 0; pollFill(); reply({ ok: true }); } });
  const add = () => document.body && !bar.isConnected && document.body.appendChild(bar);
  add(); new MutationObserver(add).observe(document.documentElement, { childList: true, subtree: true });
})();
