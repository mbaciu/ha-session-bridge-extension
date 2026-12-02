const api = typeof browser !== "undefined" ? browser : chrome;
const fields = document.getElementById("fields");
for (const [key, p] of Object.entries(PORTALS)) {
  fields.insertAdjacentHTML("beforeend",
    `<label for="hook-${key}">${p.name} → Home Assistant</label>
     <input type="url" id="hook-${key}" placeholder="https://your-home-assistant/api/webhook/...">`);
}
api.storage.local.get({ hooks: {}, closeTab: true }).then(({ hooks, closeTab }) => {
  for (const key of Object.keys(PORTALS)) document.getElementById(`hook-${key}`).value = hooks[key] || "";
  document.getElementById("closeTab").checked = closeTab;
});
document.getElementById("save").addEventListener("click", async () => {
  const hooks = {};
  const origins = new Set();
  for (const key of Object.keys(PORTALS)) {
    const v = document.getElementById(`hook-${key}`).value.trim();
    if (v) { hooks[key] = v; origins.add(new URL(v).origin + "/*"); }
  }
  // the extension may only talk to your Home Assistant after you allow its address
  if (origins.size) {
    const granted = await api.permissions.request({ origins: [...origins] });
    if (!granted) { document.getElementById("saved").textContent = "Permission refused"; return; }
  }
  await api.storage.local.set({ hooks, closeTab: document.getElementById("closeTab").checked });
  document.getElementById("saved").textContent = "Saved ✓";
});
