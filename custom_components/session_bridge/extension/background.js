// HA Session Bridge - background.
// When a tab of a known portal reaches a logged-in page, collect that portal's cookies
// (including HttpOnly ones, via the cookies API) and POST them to the integration's
// Home Assistant webhook. The user logs in by hand; nothing here fills forms or solves checks.
if (typeof importScripts === "function") { importScripts("config.js", "portals.js"); }
const api = typeof browser !== "undefined" ? browser : chrome;
const DEBOUNCE_MS = 2500;
const RESEND_AFTER_MS = 5 * 60 * 1000; // don't resend the same session more often
const timers = {};

async function settings() {
  const s = await api.storage.local.get({ hooks: {}, closeTab: true, autoOpen: false, status: {}, opened: {} });
  // a preset (pre-installed copy) is authoritative: it always wins over saved options
  if (typeof PRESET !== "undefined" && PRESET && JSON.stringify(s.hooks) !== JSON.stringify(PRESET.hooks)) {
    Object.assign(s, PRESET, { autoOpen: !!PRESET.autoOpen });
    await api.storage.local.set({ hooks: PRESET.hooks, closeTab: PRESET.closeTab !== false, autoOpen: !!PRESET.autoOpen });
  }
  return s;
}

async function setStatus(key, patch) {
  const { status } = await api.storage.local.get({ status: {} });
  status[key] = { ...(status[key] || {}), ...patch, at: new Date().toISOString() };
  await api.storage.local.set({ status });
  const bad = Object.values(status).some((s) => s.ok === false);
  api.action.setBadgeText({ text: bad ? "!" : "" });
  api.action.setBadgeBackgroundColor({ color: bad ? "#d2414d" : "#1c9c8f" });
}

function notify(title, message) {
  try {
    api.notifications.create({ type: "basic", iconUrl: "icons/icon128.png", title, message });
  } catch (e) { /* notifications are optional */ }
}

async function cookieHeader(portal) {
  const list = await api.cookies.getAll({ url: portal.cookieUrl });
  const names = list.map((c) => c.name);
  if (!list.length || !portal.needs.every((n) => names.includes(n))) return null;
  return list.map((c) => `${c.name}=${c.value}`).join("; ");
}

async function hash(text) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function send(key, { tabId = null, force = false } = {}) {
  const portal = PORTALS[key];
  const { hooks, closeTab, status } = await settings();
  const url = hooks[key];
  if (!url) { await setStatus(key, { ok: false, message: "No Home Assistant address set (Options)." }); return; }
  const cookies = await cookieHeader(portal);
  if (!cookies) { await setStatus(key, { ok: false, message: "Not logged in yet." }); return; }
  const digest = await hash(cookies);
  const prev = status[key] || {};
  if (!force && prev.ok && prev.digest === digest && Date.now() - Date.parse(prev.at) < RESEND_AFTER_MS) return;
  let result;
  try {
    const resp = await fetch(url, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ cookies, source: "ha-session-bridge", portal: key }),
    });
    result = await resp.json().catch(() => ({ ok: false, error: `HTTP ${resp.status}` }));
  } catch (e) {
    result = { ok: false, error: `Home Assistant unreachable (${e.message})` };
  }
  if (result.ok) {
    await setStatus(key, { ok: true, digest, message: `Connected (${result.account || "account"}).` });
    notify(`${portal.name} → Home Assistant`, "Session handed over. You can close the portal.");
    if (closeTab && tabId !== null) {
      await ensureStatusTab();  // never close the last tab (that would quit the browser)
      setTimeout(async () => {
        const all = await api.tabs.query({});
        if (all.length > 1) api.tabs.remove(tabId).catch(() => {});
        else api.tabs.update(tabId, { url: api.runtime.getURL("status.html") }).catch(() => {});
      }, 1500);
    }
  } else {
    const msg = { session_invalid: "Portal did not accept the session (log in again).",
                  other_account: "This is a different account than the one in Home Assistant." }[result.error]
                || `Error: ${result.error}`;
    await setStatus(key, { ok: false, digest: null, message: msg });
  }
}

function schedule(key, tabId) {
  clearTimeout(timers[key]);
  timers[key] = setTimeout(() => send(key, { tabId }), DEBOUNCE_MS);
}

api.tabs.onUpdated.addListener((tabId, info, tab) => {
  const url = info.url || (info.status === "complete" ? tab.url : null);
  if (!url) return;
  for (const [key, portal] of Object.entries(PORTALS)) {
    if (portal.ready.test(url)) schedule(key, tabId);
  }
});

// SPA portals (myPPC) change route without a page load: cookie changes are a second signal.
api.cookies.onChanged.addListener(async ({ cookie, removed }) => {
  if (removed) return;
  for (const [key, portal] of Object.entries(PORTALS)) {
    if (portal.origin.endsWith(cookie.domain.replace(/^\./, ""))) {
      const tabs = await api.tabs.query({ url: portal.origin + "/*" });
      const ready = tabs.find((t) => t.url && portal.ready.test(t.url));
      if (ready) schedule(key, ready.id);
    }
  }
});

api.runtime.onMessage.addListener((msg, _sender, reply) => {
  if (msg && msg.type === "get-fill") {  // login page asks: did the phone page send details?
    settings().then(async (s) => {
      const url = s.hooks[msg.portal];
      if (!url) return reply({});
      try {
        if (!msg.fresh) {  // old page: only peek; if details are waiting, have the page reload first
          const st = await (await fetch(url)).json();
          return reply(st.fill_pending ? { reload: true } : {});
        }
        reply(await (await fetch(url + (url.includes("?") ? "&" : "?") + "take_fill=1")).json());
      }
      catch (e) { reply({}); }
    });
    return true;
  }
  if (msg && msg.type === "send-now") {
    send(msg.portal, { force: true }).then(() => reply({ done: true }));
    return true;
  }
  return false;
});

// Auto-open (preset installs): ask each integration whether it needs a session; if so, open
// that portal's login page (at most every 30 min, never twice). The user logs in by hand;
// if the browser is still logged in to the portal, the page lands on a logged-in route and
// the session is handed over without anyone touching it.
const REOPEN_MS = 30 * 60 * 1000;
async function poll() {
  const s = await settings();
  if (!s.autoOpen) return;
  for (const [key, portal] of Object.entries(PORTALS)) {
    const url = s.hooks[key];
    if (!url) continue;
    let st;
    try { st = await (await fetch(url, { method: "GET" })).json(); } catch (e) { continue; }
    if (!st || !st.login_needed) continue;
    const open = await api.tabs.query({ url: portal.origin + "/*" });
    if (open.length) {
      if (st.fill_pending) {
        // Details from the phone: reload the login page first, so its own bot check (reCAPTCHA /
        // Turnstile) is fresh - a page left open for a while answers "verificarea a expirat" -
        // then the reloaded page's script takes the details and fills the form.
        for (const t of open) api.tabs.reload(t.id).catch(() => {});
      }
      continue;
    }
    const last = (s.opened || {})[key] || 0;
    if (Date.now() - last < REOPEN_MS && !st.fill_pending) continue;  // phone sent details: open now
    await api.tabs.create({ url: st.login_url || portal.login, active: true });
    const { opened } = await api.storage.local.get({ opened: {} });
    opened[key] = Date.now();
    await api.storage.local.set({ opened });
  }
}
api.alarms.create("ha-poll", { periodInMinutes: 0.5 });
api.alarms.onAlarm.addListener((a) => { if (a.name === "ha-poll") poll(); });
api.runtime.onStartup && api.runtime.onStartup.addListener(poll);
api.runtime.onInstalled && api.runtime.onInstalled.addListener(poll);

// Always keep one pinned status tab: closing the last tab would quit the browser (and in the
// Home Assistant add-on nothing restarts it). It also shows what the bridge is doing.
async function ensureStatusTab() {
  const url = api.runtime.getURL("status.html");
  const tabs = await api.tabs.query({});
  if (!tabs.some((t) => t.url && t.url.startsWith(url))) await api.tabs.create({ url, pinned: true, active: false, index: 0 });
}
api.runtime.onStartup && api.runtime.onStartup.addListener(ensureStatusTab);
api.runtime.onInstalled && api.runtime.onInstalled.addListener(ensureStatusTab);
api.alarms.onAlarm.addListener((a) => { if (a.name === "ha-poll") ensureStatusTab(); });
