"""Tiny Supervisor REST client (Home Assistant OS / Supervised only)."""
from __future__ import annotations

import os
from typing import Any

import aiohttp

URL = "http://supervisor"


class SupervisorError(Exception):
    pass


async def _call(session: aiohttp.ClientSession, method: str, path: str, payload: dict | None = None) -> Any:
    token = os.environ.get("SUPERVISOR_TOKEN")
    if not token:
        raise SupervisorError("not running under the Home Assistant Supervisor")
    async with session.request(method, URL + path, json=payload,
                               headers={"Authorization": f"Bearer {token}"}) as resp:
        body = await resp.json(content_type=None)
        if resp.status >= 400 or (isinstance(body, dict) and body.get("result") == "error"):
            raise SupervisorError(f"{method} {path}: {body.get('message') if isinstance(body, dict) else resp.status}")
        return body.get("data") if isinstance(body, dict) else body


async def find_chromium(session) -> str | None:
    """Slug of an installed Chromium browser add-on (alexbelgium 'chromium' or similar)."""
    data = await _call(session, "GET", "/addons")
    for a in (data or {}).get("addons", []):
        if a.get("slug", "").endswith("_chromium") or a.get("slug") == "chromium":
            return a["slug"]
    return None


async def addon_info(session, slug: str) -> dict:
    return await _call(session, "GET", f"/addons/{slug}/info") or {}


async def set_addon(session, slug: str, options: dict | None = None, network: dict | None = None) -> None:
    payload: dict[str, Any] = {}
    if options is not None:
        payload["options"] = options
    if network is not None:
        payload["network"] = network
    await _call(session, "POST", f"/addons/{slug}/options", payload)


async def restart_addon(session, slug: str) -> None:
    await _call(session, "POST", f"/addons/{slug}/restart")
