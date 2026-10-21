"""Kamoraa modular routers.

New feature endpoints live here. Legacy endpoints continue in server.py to preserve
stability and avoid breaking imports. Each router imports the shared MongoDB
handle and dependency helpers from ``server`` at import time. Because these
modules are imported at the END of ``server.py`` (after all globals are
defined), circular imports are safe.
"""
from . import articles, coupons, ai_settings, extras, content, admin_content  # noqa: F401
