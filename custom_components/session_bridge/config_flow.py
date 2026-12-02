"""Config flow: one instance; detects the Chromium add-on."""
from __future__ import annotations

from typing import Any

import voluptuous as vol

from homeassistant.config_entries import ConfigEntry, ConfigFlow, ConfigFlowResult, OptionsFlow
from homeassistant.core import callback
from homeassistant.helpers.aiohttp_client import async_get_clientsession

from . import supervisor as sv
from .const import CONF_ADDON, CONF_HA_URL, CONF_MANAGE_ADDON, DEFAULT_HA_URL, DOMAIN


class SessionBridgeFlow(ConfigFlow, domain=DOMAIN):
    VERSION = 1

    @staticmethod
    @callback
    def async_get_options_flow(config_entry: ConfigEntry) -> OptionsFlow:
        return SessionBridgeOptions()

    async def async_step_user(self, user_input: dict[str, Any] | None = None) -> ConfigFlowResult:
        await self.async_set_unique_id(DOMAIN)
        self._abort_if_unique_id_configured()
        try:
            slug = await sv.find_chromium(async_get_clientsession(self.hass))
        except sv.SupervisorError:
            return self.async_abort(reason="no_supervisor")
        if not slug:
            return self.async_abort(reason="no_chromium")
        if user_input is not None:
            return self.async_create_entry(title="HA Session Bridge",
                                           data={CONF_ADDON: slug, CONF_HA_URL: DEFAULT_HA_URL,
                                                 CONF_MANAGE_ADDON: user_input.get(CONF_MANAGE_ADDON, True)})
        return self.async_show_form(step_id="user", description_placeholders={"addon": slug},
                                    data_schema=vol.Schema({vol.Optional(CONF_MANAGE_ADDON, default=True): bool}))


class SessionBridgeOptions(OptionsFlow):
    async def async_step_init(self, user_input: dict[str, Any] | None = None) -> ConfigFlowResult:
        if user_input is not None:
            return self.async_create_entry(data=user_input)
        cur = {**self.config_entry.data, **self.config_entry.options}
        return self.async_show_form(step_id="init", data_schema=vol.Schema({
            vol.Optional(CONF_MANAGE_ADDON, default=cur.get(CONF_MANAGE_ADDON, True)): bool,
            vol.Optional(CONF_HA_URL, default=cur.get(CONF_HA_URL, DEFAULT_HA_URL)): str,
        }))
