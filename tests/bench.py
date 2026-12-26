"""Boutique – services Foundry 13 simulés dans Chromium, sans accès à un monde."""

import json
import mimetypes
import os
from pathlib import Path
from urllib.parse import urlparse

from playwright.sync_api import sync_playwright

base = Path(__file__).resolve().parent
repo = Path(os.environ.get("BOUTIQUE_ROOT", base.parent))


def route(request):
    """Limiter les lectures aux fichiers distribués. Aucun serveur requis."""
    url = urlparse(request.request.url)
    if url.hostname != "localhost":
        return request.abort()
    path = url.path.lstrip("/").removeprefix("modules/last-horizon-catalogue/")
    if not path:
        manifest = json.loads((repo / "module.json").read_text(encoding="utf-8"))
        links = "".join(f'<link rel="stylesheet" href="/modules/last-horizon-catalogue/{p}">' for p in manifest["styles"])
        layout = """
          * {box-sizing:border-box}
          body {display:grid;place-items:center;margin:0;height:100vh;overflow:hidden;font:14px sans-serif}
          .application {grid-area:1/1;display:flex;flex-direction:column;max-width:100vw;max-height:100vh}
          .window-header {display:flex;align-items:center;height:34px}
          .window-header h1 {font-size:14px;flex:1}
          .window-content {display:flex;flex-direction:column;min-height:0;flex:1;overflow:hidden}
          .dialog {z-index:100;max-height:92vh}
          .dialog .window-content {display:block;overflow:auto}
          h1,h2,h3,h4,p {margin:0}
        """
        html = f'<!doctype html><html lang="fr"><head><meta charset="utf-8"><style>{layout}</style>{links}</head><body></body></html>'
        return request.fulfill(content_type="text/html", body=html)
    if path.startswith("testfaces/") or path.startswith("icons/svg/"):
        return request.fulfill(
            content_type="image/svg+xml",
            body='<svg xmlns="http://www.w3.org/2000/svg" width="72" height="96"><rect width="72" height="96" fill="#354b50"/></svg>',
        )
    if not path.startswith(("scripts/", "styles/", "data/", "assets/", "fonts/", "icons/", "icons2d/", "icons3d/", "app/")):
        return request.abort()
    fp = (repo / path).resolve()
    if not fp.is_relative_to(repo.resolve()) or not fp.is_file():
        return request.abort()
    mime = mimetypes.guess_type(fp)[0] or "application/octet-stream"
    return request.fulfill(path=fp, content_type="text/javascript" if fp.suffix == ".js" else mime)


def launch(pl):
    return pl.chromium.launch(executable_path=os.environ.get("CHROMIUM_PATH"))


def start(br, width=1280, height=800, gm=False, tab="shop", admin="", errors=None, opts=None):
    page = br.new_page(viewport={"width": width, "height": height})
    if errors is not None:
        page.on("pageerror", lambda exc: errors.append(str(exc)))
        page.on("console", lambda msg: errors.append(msg.text) if msg.type == "error" else None)
    page.set_default_timeout(10000)
    page.route("**/*", route)
    page.goto("http://localhost/")
    config = dict(gm=gm or bool(admin), tab=tab, admin=admin, dimensions=dict(width=width, height=height))
    config.update(opts or {})
    page.evaluate("opts => {window.mock=opts}", config)
    page.evaluate("async()=>{" + (base / "mock.js").read_text(encoding="utf-8") + "}")
    page.wait_for_selector("#lh-catalogue .window-content > *")
    return page
