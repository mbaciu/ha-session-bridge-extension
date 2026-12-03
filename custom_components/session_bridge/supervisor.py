"""Supervisor access through Home Assistant's own client (hassio.get_supervisor_client).

Home Assistant authenticates these calls itself, so this integration never reads the
SUPERVISOR_TOKEN environment variable (HA flags integrations that do).
Home Assistant OS / Supervised only.
"""
from __future__ import annotations

from typing import Any

from homeassistant.core import HomeAssistant


class SupervisorError(Exception):
    pass


def _client(hass: HomeAssistant):
    from homeassistant.components.hassio import get_supervisor_client
    from homeassistant.helpers.hassio import is_hassio

    if not is_hassio(hass):
        raise SupervisorError("not running under the Home Assistant Supervisor")
    return get_supervisor_client(hass)


async def _run(coro):
    from aiohasupervisor import SupervisorError as LibError

    try:
        return await coro
    except LibError as err:
        raise SupervisorError(str(err) or type(err).__name__) from err


async def find_chromium(hass: HomeAssistant) -> str | None:
    """Slug of an installed Chromium browser add-on (alexbelgium 'chromium' or similar)."""
    for addon in await _run(_client(hass).addons.list()):
        if addon.slug.endswith("_chromium") or addon.slug == "chromium":
            return addon.slug
    return None


async def addon_info(hass: HomeAssistant, slug: str) -> dict[str, Any]:
    info = await _run(_client(hass).addons.addon_info(slug))
    return {"state": str(info.state), "options": dict(info.options or {}), "network": dict(info.network or {})}


async def set_addon(hass: HomeAssistant, slug: str, options: dict | None = None,
                    network: dict | None = None) -> None:
    from aiohasupervisor.models import AddonsOptions

    kwargs: dict[str, Any] = {}
    if options is not None:
        kwargs["config"] = options
    if network is not None:
        kwargs["network"] = network
    await _run(_client(hass).addons.set_addon_options(slug, AddonsOptions(**kwargs)))


async def restart_addon(hass: HomeAssistant, slug: str) -> None:
    await _run(_client(hass).addons.restart_addon(slug))


async def start_addon(hass: HomeAssistant, slug: str) -> None:
    await _run(_client(hass).addons.start_addon(slug))
