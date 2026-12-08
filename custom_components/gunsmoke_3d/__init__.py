"""Gunsmoke 3D Home: an interactive 3D floor-plan dashboard served inside Home Assistant."""
from __future__ import annotations

import logging
from http import HTTPStatus
from pathlib import Path

from aiohttp import web

from homeassistant.components import frontend
from homeassistant.components.http import HomeAssistantView, StaticPathConfig
from homeassistant.config_entries import ConfigEntry
from homeassistant.core import HomeAssistant
from homeassistant.helpers import config_validation as cv
from homeassistant.helpers.storage import Store
from homeassistant.loader import async_get_integration
from homeassistant.util import dt as dt_util

from .const import DOMAIN, PANEL_ICON, PANEL_PATH, PANEL_TITLE, STATIC_URL, STORAGE_KEY, STORAGE_VERSION

_LOGGER = logging.getLogger(__name__)

CONFIG_SCHEMA = cv.config_entry_only_config_schema(DOMAIN)
MAX_DEVICES = 1000


async def async_setup(hass: HomeAssistant, config: dict) -> bool:
    """YAML set-up is not supported; everything is done from the UI."""
    return True


async def async_setup_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    """Serve the dashboard, register the layout API and add the sidebar item."""
    integration = await async_get_integration(hass, DOMAIN)
    version = str(integration.version)
    data = hass.data.setdefault(DOMAIN, {})

    if not data.get("registered"):
        www = Path(__file__).parent / "www"
        await hass.http.async_register_static_paths([StaticPathConfig(STATIC_URL, str(www), cache_headers=False)])
        store: Store = Store(hass, STORAGE_VERSION, STORAGE_KEY)
        data["store"] = store
        hass.http.register_view(LayoutView(store))
        data["registered"] = True

    frontend.async_register_built_in_panel(
        hass,
        component_name="iframe",
        sidebar_title=PANEL_TITLE,
        sidebar_icon=PANEL_ICON,
        frontend_url_path=PANEL_PATH,
        config={"url": f"{STATIC_URL}/index.html?v={version}"},
        require_admin=False,
        update=True,
    )
    _LOGGER.info("Gunsmoke 3D Home %s ready (sidebar item '%s')", version, PANEL_TITLE)
    return True


async def async_unload_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    """Remove the sidebar item (static path and API stay registered until restart)."""
    frontend.async_remove_panel(hass, PANEL_PATH)
    return True


class LayoutView(HomeAssistantView):
    """GET/POST /api/gunsmoke_3d/layout — the shared device layout (any user can read, admins can save)."""

    url = "/api/gunsmoke_3d/layout"
    name = "api:gunsmoke_3d:layout"
    requires_auth = True

    def __init__(self, store: Store) -> None:
        self._store = store

    async def get(self, request: web.Request) -> web.Response:
        stored = await self._store.async_load() or {}
        return self.json({"devices": stored.get("devices", []), "updated": stored.get("updated")})

    async def post(self, request: web.Request) -> web.Response:
        user = request["hass_user"]
        if not user.is_admin:
            return self.json_message("Only administrators can change the layout", HTTPStatus.FORBIDDEN)
        try:
            body = await request.json()
        except ValueError:
            return self.json_message("Invalid JSON", HTTPStatus.BAD_REQUEST)
        devices = body.get("devices") if isinstance(body, dict) else None
        if not isinstance(devices, list) or len(devices) > MAX_DEVICES or not all(isinstance(d, dict) for d in devices):
            return self.json_message("Expected {\"devices\": [...]}", HTTPStatus.BAD_REQUEST)
        await self._store.async_save({"devices": devices, "updated": dt_util.utcnow().isoformat(), "by": user.name})
        return self.json({"ok": True, "count": len(devices)})
