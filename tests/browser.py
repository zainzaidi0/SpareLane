"""Optional UI smoke test. Requires Python Playwright and its Chromium browser."""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[1]
with sync_playwright() as playwright:
    browser = playwright.chromium.launch(executable_path=os.getenv("CHROMIUM"))
    for html in [root / "index.html", root / "dist" / "SpareLane.html"]:
        page = browser.new_page(viewport={"width": 1340, "height": 1060})
        errors = []
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.clock.install()
        page.goto(html.as_uri())
        page.clock.pause_at(page.evaluate("new Date(Date.now()+1000).toISOString()"))
        assert page.locator("#rate0").inner_text() == "45"
        page.click("#boost")
        assert page.locator("#rate0").inner_text() == "65"
        page.clock.run_for(16000)
        assert page.locator("#balance").inner_text() == "160"
        page.clock.run_for(15000)
        assert page.locator("#status").inner_text() == "READY"
        page.click("#presets button:nth-child(3)")
        assert page.locator("#boost").is_disabled()
        page.click("#presets button:nth-child(4)")
        page.fill("#slider0", "100")
        page.clock.run_for(1000)
        with page.expect_download() as download:
            page.click("#csv")
        assert "Desktop,100,100.000" in download.value.path().read_text()
        page.click("#reset")
        page.select_option("#capacity", "200")
        page.select_option("#person", "2")
        page.click("#guide")
        page.click("#close")
        for width in [320, 360, 768, 1280]:
            page.set_viewport_size({"width": width, "height": 800})
            assert page.evaluate("document.documentElement.scrollWidth") == width
        assert not errors, errors
        print("Passed", html.name)
        page.close()
    browser.close()
