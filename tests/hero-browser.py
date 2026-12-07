#!/usr/bin/env python3
"""Actual Chromium layout and source-selection tests. No live API or email calls."""
from functools import partial
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from pathlib import Path
from threading import Thread
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[1]
server = ThreadingHTTPServer(("127.0.0.1",0),partial(SimpleHTTPRequestHandler,directory=str(root)))
Thread(target=server.serve_forever,daemon=True).start()
origin = f"http://127.0.0.1:{server.server_port}"
cases = [
    (1920,1080,1,"office-1920.webp"),
    (3840,2160,1,"office-3840.webp"),
    (5120,2880,1,"office-5120.webp"),
    (2560,1440,2,"office-5120.webp"),
    (390,844,3,"office-portrait-1440.webp"),
    (390,844,1,"office-portrait-540.webp"),
]
try:
    with sync_playwright() as pw:
        browser = pw.chromium.launch()
        for w,h,dpr,expected in cases:
            context = browser.new_context(viewport={"width":w,"height":h},device_scale_factor=dpr)
            page = context.new_page()
            page.add_init_script("localStorage.setItem('skyfall-cinematic-mode', 'static')")
            # This test is static frontend QA; real API/provider endpoints are intentionally not called.
            def route_request(route):
                if route.request.url.startswith(origin+"/") and "/api/skyfall/" not in route.request.url:
                    route.continue_()
                else:
                    route.abort()
            page.route("**/*",route_request)
            hero_requests = []
            page.on("request",lambda req: hero_requests.append(urlparse(req.url).path)
                if "/assets/cinematic/office-" in req.url or "/assets/office-hero.webp" in req.url else None)
            page.goto(origin+"/",wait_until="load")
            page.wait_for_function("document.querySelector('.hero-media img').complete && document.querySelector('.hero-media img').naturalWidth > 0")
            image = page.locator(".hero-media img")
            src = urlparse(image.evaluate("(el) => el.currentSrc")).path
            assert src.endswith("/"+expected),(w,h,dpr,src,expected)
            assert hero_requests == [src],(w,h,dpr,hero_requests)
            assert page.evaluate("document.documentElement.scrollWidth <= innerWidth + 1")
            assert page.locator("#ask-input").is_visible()
            assert page.locator("[data-ask-submit]").is_visible()
            page.locator(".top-links [data-contact-mode]").click()
            assert page.locator("[data-contact-modal]").is_visible()
            page.keyboard.press("Escape")
            assert not page.locator("[data-contact-modal]").is_visible()
            page.locator(".experience").evaluate("(el) => el.classList.add('is-active')")
            assert page.locator("[data-conversation]").is_visible()
            assert page.locator("#ask-input").is_visible()
            print(f"PASS {w}x{h} DPR {dpr}: {src}; single hero request, controls and modal")
            context.close()
        browser.close()
finally:
    server.shutdown()
    server.server_close()
