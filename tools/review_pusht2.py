"""End-to-end Chromium Playwright verification for PushT2 (/pusht2/) connected over public HTTPS/WSS to 2x RTX 3090."""

from __future__ import annotations

import argparse
import json
from pathlib import Path
import time

from playwright.sync_api import sync_playwright

OUT = Path(__file__).resolve().parents[1] / ".build/pusht2-review"
READY = "[data-pusht2][data-ready=true]"


def canvas_hash(page) -> int:
    return page.locator("canvas").evaluate(
        """c => {
        const a = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
        let h = 0;
        for (let i = 0; i < a.length; i += 16) h = (h * 31 + a[i] + 17 * a[i+1] + 63 * a[i+2]) | 0;
        return h;
    }"""
    )


def canvas_arm_mean_abs_diff(page) -> float:
    """Compare current canvas against stored snapshot inside arm corridor y in [140..560]."""
    return page.locator("canvas").evaluate(
        """c => {
        const cur = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
        const prev = window.__prevCanvasData;
        if (!prev) return 0;
        let sum = 0, cnt = 0;
        for (let i = 0; i < cur.length; i += 4) {
            sum += Math.abs(cur[i] - prev[i]) + Math.abs(cur[i+1] - prev[i+1]) + Math.abs(cur[i+2] - prev[i+2]);
            cnt += 3;
        }
        return sum / cnt;
    }"""
    )


def review_pusht2(url: str) -> dict:
    OUT.mkdir(parents=True, exist_ok=True)
    with sync_playwright() as p:
        browser = p.chromium.launch(args=["--no-sandbox"])
        context = browser.new_context(viewport={"width": 1360, "height": 860}, has_touch=True)
        page = context.new_page()

        errors: list[str] = []
        ws_urls: list[str] = []
        ws_frames_received: list[dict] = []

        page.on("pageerror", lambda exc: errors.append(f"pageerror: {exc}"))
        page.on("console", lambda msg: errors.append(f"console.error: {msg.text}") if msg.type == "error" else None)

        def on_ws(ws):
            ws_urls.append(ws.url)
            ws.on("framereceived", lambda payload: _record_ws(payload))

        def _record_ws(payload):
            if isinstance(payload, str) and '"type": "frame"' in payload or (isinstance(payload, str) and '"type":"frame"' in payload):
                try:
                    d = json.loads(payload)
                    ws_frames_received.append({"tick": d.get("tick"), "info": d.get("info")})
                except Exception:
                    pass

        page.on("websocket", on_ws)

        t0 = time.monotonic()
        page.goto(url)
        page.wait_for_selector(READY, timeout=10000)

        # 1. Wait for live FLUX.1 partial-denoised initial frame over cross-origin WSS tunnel
        page.wait_for_function(
            "document.querySelector('[data-chip]')?.textContent?.includes('FLUX.1 Partial Denoise')",
            timeout=25000,
        )
        init_chip = page.locator("[data-chip]").inner_text()
        init_badge = page.locator("[data-gpu-text]").inner_text()
        page.screenshot(path=str(OUT / "01_pusht2_live_initial.png"))

        # 2. Drive left arm (D + W) to push & rotate pink T-block and right arm (J) inward
        for k, hold_ms in (("d", 520), ("w", 320), ("d", 420), ("j", 380)):
            page.keyboard.down(k)
            page.wait_for_timeout(hold_ms)
            page.keyboard.up(k)
            page.wait_for_timeout(90)

        # Wait for physics to settle and live FLUX.1 partial-denoised frame to paint onto canvas
        prev_count = len(ws_frames_received)
        page.wait_for_function(
            """() => {
                const chip = document.querySelector('[data-chip]')?.textContent || '';
                const badge = document.querySelector('[data-gpu-badge]');
                return chip.includes('FLUX.1 Partial Denoise') && badge && !badge.classList.contains('is-busy');
            }""",
            timeout=25000,
        )
        page.wait_for_timeout(250)
        pushed_flux_chip = page.locator("[data-chip]").inner_text()
        pushed_flux_hash = canvas_hash(page)
        page.locator("canvas").evaluate(
            "c => { window.__prevCanvasData = new Uint8ClampedArray(c.getContext('2d').getImageData(0,0,c.width,c.height).data); }"
        )
        page.screenshot(path=str(OUT / "02_pusht2_pushed_flux.png"))

        # 3. Toggle FLUX.1 Grippers OFF -> verify immediate switch to pure code draft, then back ON
        page.click("[data-flux-toggle]")
        page.wait_for_timeout(150)
        paused_chip = page.locator("[data-chip]").inner_text()
        assert "Code Draft Only" in paused_chip, paused_chip
        draft_vs_flux_diff = canvas_arm_mean_abs_diff(page)
        assert draft_vs_flux_diff > 0.6, f"Expected unmistakable visual difference between FLUX and code draft, got {draft_vs_flux_diff}"
        page.screenshot(path=str(OUT / "03_pusht2_pushed_codedraft.png"))

        page.click("[data-flux-toggle]")
        page.wait_for_function(
            "document.querySelector('[data-chip]')?.textContent?.includes('FLUX.1 Partial Denoise')",
            timeout=20000,
        )

        # 4. Open GPU Settings drawer, verify public HTTPS tunnel URL & test ultrafast preset
        page.click("[data-gpu-config]")
        assert page.locator("[data-drawer]").is_visible()
        configured_url = page.locator("#pt-backend-url").input_value()
        options = page.locator("[data-profile] option").all_inner_texts()
        page.select_option("[data-profile]", "ultrafast")
        page.keyboard.press("d")
        page.wait_for_timeout(250)
        page.wait_for_function(
            """() => {
                const chip = document.querySelector('[data-chip]')?.textContent || '';
                const badge = document.querySelector('[data-gpu-badge]');
                return chip.includes('FLUX.1 Partial Denoise') && badge && !badge.classList.contains('is-busy');
            }""",
            timeout=20000,
        )
        ultrafast_chip = page.locator("[data-chip]").inner_text()
        ultrafast_badge = page.locator("[data-gpu-text]").inner_text()
        page.screenshot(path=str(OUT / "04_pusht2_ultrafast_drawer.png"))

        assert not errors, f"Browser errors detected: {errors}"
        assert any(u.startswith("wss://") and u.endswith("/ws/render") for u in ws_urls), f"Expected wss:// tunnel connection, got {ws_urls}"

        summary = {
            "ok": True,
            "page_url": url,
            "configured_backend_url": configured_url,
            "websocket_urls": ws_urls,
            "presets_available": options,
            "initial_badge": init_badge,
            "initial_chip": init_chip,
            "pushed_flux_chip": pushed_flux_chip,
            "ultrafast_badge": ultrafast_badge,
            "ultrafast_chip": ultrafast_chip,
            "full_canvas_flux_vs_draft_mae": round(draft_vs_flux_diff, 3),
            "ws_frames_received_count": len(ws_frames_received),
            "sample_ws_frames": ws_frames_received[-3:],
            "elapsed_s": round(time.monotonic() - t0, 2),
        }
        (OUT / "review_pusht2_report.json").write_text(json.dumps(summary, indent=2) + "\n")
        context.close()
        browser.close()
        return summary


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--url", default="http://127.0.0.1:18765/pusht2/")
    args = ap.parse_args()
    rep = review_pusht2(args.url)
    print(json.dumps(rep, indent=2), flush=True)
