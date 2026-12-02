const api = typeof browser !== "undefined" ? browser : chrome;
async function render() {
  const { status, hooks } = await api.storage.local.get({ status: {}, hooks: {} });
  const list = document.getElementById("list");
  list.innerHTML = "";
  for (const [key, p] of Object.entries(PORTALS)) {
    const s = status[key] || {};
    const cls = s.ok ? "ok" : s.ok === false ? "bad" : "muted";
    const when = s.at ? new Date(s.at).toLocaleString() : "";
    list.insertAdjacentHTML("beforeend", `<div class="row"><div class="name">${p.name}</div>
      <div class="${cls}">${hooks[key] ? (s.message || "Waiting for a login.") : "Not set up (Options)."}</div>
      <div class="muted">${when}</div>
      <button data-k="${key}">Send now</button> <a href="${p.login}" target="_blank">Open login</a></div>`);
  }
  list.querySelectorAll("button").forEach((b) => b.addEventListener("click", async () => {
    b.textContent = "Sending…";
    await api.runtime.sendMessage({ type: "send-now", portal: b.dataset.k });
    render();
  }));
}
document.getElementById("opts").addEventListener("click", (e) => { e.preventDefault(); api.runtime.openOptionsPage(); });
render();
