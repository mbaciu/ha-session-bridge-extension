# HA Session Bridge (browser extension)

Hands a portal session that **you** opened to the matching Home Assistant integration:
Aqua Dumbrăvița (`aqua_dumbravita`), myPPC (`ppc_energy`) and My Orange (`orange_ro`). It never fills in a login form
and never touches a CAPTCHA/Turnstile: you log in by hand, it only copies that session's
cookies (including HttpOnly ones, which you can't copy by hand) to the integration's private
webhook, then closes the portal tab so an idle page can't log the session out.

## Install
- **Chrome / Edge / Brave / Opera**: unzip, open `chrome://extensions`, enable *Developer mode*,
  *Load unpacked* → select the folder.
- **Firefox (121+)**: `about:debugging#/runtime/this-firefox` → *Load Temporary Add-on* → pick
  `manifest.json` (temporary until Firefox restarts; for a permanent install sign it as an
  unlisted add-on on addons.mozilla.org, or use Firefox Developer Edition with
  `xpinstall.signatures.required=false`). Firefox for Android supports it the same way.

## In the Home Assistant browser (recommended, nothing to install on your devices)

1. Add the app repository https://github.com/alexbelgium/hassio-addons (Settings → Apps → Install app →
   ⋮ → Repositories) and install the **chromium** app (an add-on before 2026.12): a normal desktop
   Chromium inside Home Assistant, opened from the sidebar.
2. Install this repository: **Settings → Marketplace → Add from link** → this URL (HACS custom
   repository before 2026.12), restart, then
   Settings → Devices & services → Add integration → **HA Session Bridge**.

That's all. The **HA Session Bridge** integration (`custom_components/session_bridge`, which carries
its own copy of the extension):
- copies the extension to `/share/ha-session-bridge`;
- writes `config.js` with the receiving address of every Aqua Dumbrăvița / PPC Energy / Orange Romania
  integration you have (and Home Assistant's internal address `http://172.30.32.1:8123` - apps can't
  resolve `homeassistant` when they use their own DNS), and keeps it current as you add or remove them;
- sets the app's `CHROME_CLI=--load-extension=/share/ha-session-bridge --disable-features=DisableLoadExtensionCommandLineSwitch`;
- turns the app's web ports 3000/3001 off (through Ingress it's protected by your Home Assistant
  login, on those ports it is not);
- gives the extension a content-based version and restarts the browser only when something changed.

It re-checks every 10 minutes; the action `session_bridge.sync` (optionally `restart_browser: true`)
runs it now. Options: turn the app management off, or change the internal address.

<details><summary>Manual setup (without the integration)</summary>

Copy this folder to `/share/ha-session-bridge`, set `config.js`
(`var PRESET = {hooks: {aqua: "http://172.30.32.1:8123/api/webhook/<id>", ...}, closeTab: true, autoOpen: true};`),
add `"http://172.30.32.1:8123/*"` to `host_permissions`, set the app's env var `CHROME_CLI` as above and
restart the app. `config.js` then contains private webhook ids: keep `/share` private.
</details>

## What else it does (for the Home Assistant browser on a phone)
- **Pinned status tab** (`status.html`): keeps the browser running (in the app nothing restarts
  Chromium if its last tab closes) and shows each portal: Connected / login needed / filling.
- The app's stream (Selkies) shows **one viewer at a time**: opening it on a second device turns
  the first one black. Chromium keeps running; reopen the page to get the picture back.
- **Auto-open** (`autoOpen` in the preset): every minute it asks each integration's webhook
  (`GET`) whether a session is needed and opens that portal's login page (at most every 30 min,
  immediately when the phone fill page sent details).
- **Fill from the phone:** on a login form it asks the integration (`GET …?take_fill=1`, via the
  background worker) for details sent from the integration's fill page and fills the user and
  password fields. Never submits.
- **📋 Paste button** on the login pages: inserts the browser's clipboard into the field you tapped
  (remote screens can't send Ctrl+V).
- Permissions: `cookies`, `storage`, `notifications`, `alarms`, `clipboardRead`; host access only to
  the two portals and your Home Assistant.

## Set up (desktop browser)
1. Home Assistant → Settings → Devices & services → *Aqua Dumbrăvița* → **Configure**: copy the
   bridge address (`https://…/api/webhook/aqua_dumbravita_…`). Same for *PPC Energy*.
2. Extension → Options: paste both, Save, allow access to your Home Assistant address.
3. Log in to the portal as usual. The badge/popup shows "Connected"; the tab closes.

When Home Assistant reports that a portal session ended, just log in again in that browser.
