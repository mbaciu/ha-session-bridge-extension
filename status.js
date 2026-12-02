const api = typeof browser !== "undefined" ? browser : chrome;
async function render() {
  const { hooks, status } = await api.storage.local.get({ hooks: {}, status: {} });
  const rows = [];
  for (const [key, p] of Object.entries(PORTALS)) {
    let line = "Not set up", cls = "muted";
    if (hooks[key]) {
      try {
        const st = await (await fetch(hooks[key])).json();
        if (st.fill_pending) { line = "Details received from your phone – filling the login form…"; cls = "wait"; }
        else if (st.session_ok) { line = "Connected ✓"; cls = "ok"; }
        else { line = "Login needed – the login page opens by itself"; cls = "wait"; }
      } catch (e) { line = "Home Assistant unreachable"; cls = "wait"; }
    }
    const s = status[key] || {};
    const last = s.at ? `Last hand-over: ${new Date(s.at).toLocaleString()} – ${s.message || ""}` : "";
    rows.push(`<div class="row"><div class="n">${p.name}</div><div class="s ${cls}">${line}</div><div class="muted">${last}</div>
<button data-k="${key}" style="margin-top:10px;padding:9px 14px;border:0;border-radius:10px;background:#5fd3c6;color:#062320;font-weight:700">Send now</button></div>`);
  }
  document.getElementById("list").innerHTML = rows.join("");
  document.querySelectorAll("button[data-k]").forEach((b) => b.addEventListener("click", async () => {
    b.textContent = "Sending…";
    await api.runtime.sendMessage({ type: "send-now", portal: b.dataset.k });
    render();
  }));
}
render(); setInterval(() => { if (!document.querySelector('button:focus')) render(); }, 5000);
