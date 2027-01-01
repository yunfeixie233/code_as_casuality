"""Export the PushT2 partial-denoising interactive demo into the public gallery & Pages site.

Preserves the standalone browser-only `/pusht/` demo untouched while publishing `/pusht2/`,
which pairs 120 Hz Planck.js browser physics with live FLUX.1 unified SDEdit + FlowEdit
partial denoising around the robot grippers on two remote RTX 3090 GPUs.
"""

from __future__ import annotations

import json
import os
import shutil
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
CAP = Path(os.environ.get("VIDEO_CAP_ROOT", ROOT.parent / "video-cap-v1")).resolve()
SITE = Path(os.environ.get("CASUALITY_SITE_ROOT", ROOT.parent / "code_as_casuality_site")).resolve()
WEB = CAP / "PushT2/web"
TUNNEL_FILE = CAP / "PushT2/work/public_tunnel_url.txt"

README_TEXT = """# T Pushing · Sub-20ms Partial Denoising (PushT2)

Interactive world-model demo combining deterministic 120 Hz Planck.js rigid-body physics in
code with live sub-20ms (~15 ms, 60+ FPS) FLUX.1-distilled unified SDEdit + FlowEdit partial
denoising strictly around the robot grippers on two RTX 3090 GPUs.

- Play with WASD (left arm) and IJKL (right arm), drag either gripper, or use the touch pads.
- Toggle **FLUX.1 Grippers** to compare live partial-denoised photorealistic grippers against
  the pixel-space code draft, or open **GPU Settings** to switch between **Real-Time Distilled
  FlowEdit (<18 ms)**, **2-Branch FlowEdit**, and **Stage 1 FLUX.1-dev Quality**, or connect to
  a custom GPU endpoint.
- If the remote GPU server is offline, the 120 Hz browser simulation remains playable locally.

[Planck.js license](vendor/planck-LICENSE.txt) · [Inter license](vendor/inter-license.txt).
"""


def export_to(dest: Path, backend_url: str = "") -> None:
    dest.mkdir(parents=True, exist_ok=True)
    for name in (
        "index.html",
        "play.css",
        "play.js",
        "scene.js",
        "world.js",
        "goal.js",
        "vendor/planck.min.js",
        "vendor/planck-LICENSE.txt",
        "vendor/inter.woff2",
        "vendor/inter-license.txt",
        "scene/plate.png",
        "scene/block.png",
        "scene/left.png",
        "scene/right.png",
    ):
        dst = dest / name
        dst.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(WEB / name, dst)

    cfg = json.loads((WEB / "scene/scene.json").read_text())
    layout = {k: cfg[k] for k in ("size", "bounds", "arms", "block")}
    (dest / "scene/scene.json").write_text(json.dumps(layout, indent=2) + "\n")

    ep = {
        "backend_url": backend_url,
        "default_profile": "realtime",
    }
    (dest / "endpoint.json").write_text(json.dumps(ep, indent=2) + "\n")
    (dest / "README.md").write_text(README_TEXT)


def main() -> None:
    url = os.environ.get("PUSHT2_BACKEND_URL", "").strip()
    if not url and TUNNEL_FILE.is_file():
        url = TUNNEL_FILE.read_text().strip()

    targets = [ROOT / "gallery/pusht2"]
    if SITE.is_dir():
        targets.append(SITE / "pusht2")
    for t in targets:
        export_to(t, backend_url=url)
        print(f"Exported PushT2 -> {t} (backend_url={url!r})")


if __name__ == "__main__":
    main()
