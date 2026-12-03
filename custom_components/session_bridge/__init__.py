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

from .const import CONF_ADDON, DOMAIN, PORTALS, QUIET_RESTART, SYNC_INTERVAL_MIN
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
        await watchdog()

    async def watchdog() -> None:
        """The extension GETs each integration's webhook every ~30 s. If none of them has heard
        from it for QUIET_RESTART while the add-on runs, its background worker has stalled (seen
        2026-12-03: login details waited forever) -> restart the browser add-on, at most hourly."""
        import time
        from . import supervisor as sv
        now = time.monotonic()
        polls = [hass.data.get(f"{d}_last_poll") for d in PORTALS if hass.config_entries.async_entries(d)]
        if not polls:
            return
        since_start = now - state.setdefault("started", now)
        last = max((p for p in polls if p), default=None)
        quiet = (now - last) if last else since_start
        if quiet < QUIET_RESTART.total_seconds() or since_start < QUIET_RESTART.total_seconds():
            return
        if now - state.get("restarted", -1e9) < 3600:
            return
        slug = entry.data.get(CONF_ADDON)
        try:
            if not slug or (await sv.addon_info(hass, slug)).get("state") != "started":
                return
            _LOGGER.warning("HA Session Bridge: the browser extension has been quiet for %d min; "
                            "restarting the %s add-on", quiet // 60, slug)
            state["restarted"] = now
            await sv.restart_addon(hass, slug)
        except sv.SupervisorError as err:
            _LOGGER.warning("HA Session Bridge watchdog could not restart the browser: %s", err)

    entry.async_on_unload(async_track_time_interval(hass, check, timedelta(minutes=SYNC_INTERVAL_MIN)))
    async def _first_sync(_now) -> None:  # coroutine job: runs on the event loop
        await run()

    entry.async_on_unload(async_call_later(hass, 20, _first_sync))

    async def svc(call: ServiceCall) -> dict:
        return await run(force=bool(call.data.get("restart_browser")))

    if not hass.services.has_service(DOMAIN, "sync"):
        hass.services.async_register(DOMAIN, "sync", svc, supports_response=SupportsResponse.OPTIONAL)
    entry.async_on_unload(entry.add_update_listener(lambda h, e: h.config_entries.async_reload(e.entry_id)))
    return True


async def async_unload_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    return True
