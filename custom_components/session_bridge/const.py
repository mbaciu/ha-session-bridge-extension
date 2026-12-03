"""HA Session Bridge: installs and configures the browser extension in the Home Assistant browser."""
DOMAIN = "session_bridge"
CONF_ADDON = "addon_slug"
CONF_HA_URL = "ha_url"
CONF_MANAGE_ADDON = "manage_addon"
DEFAULT_HA_URL = "http://172.30.32.1:8123"   # Home Assistant as seen from inside any add-on
SHARE_DIR = "/share/ha-session-bridge"
CHROME_CLI = "--load-extension=/share/ha-session-bridge --disable-features=DisableLoadExtensionCommandLineSwitch"
# integrations that expose a session-bridge webhook (entry.data["webhook_id"]) -> extension portal key
PORTALS = {"aqua_dumbravita": "aqua", "ppc_energy": "ppc", "orange_ro": "orange"}
SYNC_INTERVAL_MIN = 10
from datetime import timedelta
QUIET_RESTART = timedelta(minutes=10)  # extension silent this long -> restart the browser add-on
