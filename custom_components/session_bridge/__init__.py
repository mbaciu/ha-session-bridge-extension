"""HA Session Bridge.

Puts the HA Session Bridge browser extension into the Home Assistant browser (the "chromium" add-on)
and keeps it configured: it copies the bundled extension to /share/ha-session-bridge, writes the
receiving address of every Aqua Dumbrăvița / PPC Energy / Orange Romania integration into its
config, sets the add-on's CHROME_CLI so Chromium loads it, turns the add-on's unprotected web ports
off and restarts the browser only when something changed. Re-checks every 10 minutes and when one
of those integrations is added or removed (checked every 10 minutes). Action `session_bridge.sync` runs it now.
"""
from __future__ import annotations

from datetime import timedelta
import logging

from homeassistant.config_entries import ConfigEntry
from homeassistant.core import HomeAssistant, ServiceCall, SupportsResponse
from homeassistant.helpers.event import async_call_later, async_track_time_interval

from .const import DOMAIN, PORTALS, SYNC_INTERVAL_MIN
from .sync import async_sync, hooks

_LOGGER = logging.getLogger(__name__)


async def async_setup_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    state = {"hooks": None}

    async def run(*_args, force: bool = False) -> dict:
        res = await async_sync(hass, entry, force_restart=force)
        state["hooks"] = res["portals"]
        if res.get("files_changed") or res.get("restarted"):
            _LOGGER.info("HA Session Bridge synced: %s", res)
        return res

    async def check(_now=None) -> None:  # cheap: only re-sync when the set of integrations changed
        from .const import DEFAULT_HA_URL
        if sorted(hooks(hass, DEFAULT_HA_URL)) != state["hooks"]:
            await run()

    entry.async_on_unload(async_track_time_interval(hass, check, timedelta(minutes=SYNC_INTERVAL_MIN)))
    entry.async_on_unload(async_call_later(hass, 20, lambda _n: hass.async_create_task(run())))

    async def svc(call: ServiceCall) -> dict:
        return await run(force=bool(call.data.get("restart_browser")))

    if not hass.services.has_service(DOMAIN, "sync"):
        hass.services.async_register(DOMAIN, "sync", svc, supports_response=SupportsResponse.OPTIONAL)
    entry.async_on_unload(entry.add_update_listener(lambda h, e: h.config_entries.async_reload(e.entry_id)))
    return True


async def async_unload_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    return True
