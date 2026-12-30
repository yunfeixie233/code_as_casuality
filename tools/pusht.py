"""Export the browser-only PushT game into the public gallery.

Only a small allowlist of JS, CSS and single-camera assets leaves the controller.
The gallery runs directly from a project URL or any nested static directory.
"""

import json
import os
import shutil
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
CAP = Path(os.environ.get("VIDEO_CAP_ROOT", ROOT.parent / "video-cap-v1")).resolve()
WEB = CAP / "PushT/web"
DEST = ROOT / "gallery/pusht"
MODULES = ("world", "goal", "scene")
LICENSE = """# T Pushing

Play with WASD and IJKL, drag the arms, or hold the on-screen keys. R restarts
the motion. Edit target changes the position, angle and visibility of the outline.
The target is saved in this browser. The simulator runs on the device.

The camera and textures come from the first frame of the T-pushing comparison
on [Interactive World Simulator](https://www.yixuanwang.me/interactive_world_sim/#interactive-demo)
by Yixuan Wang et al. [Source clip](https://www.yixuanwang.me/interactive_world_sim/media/videos/closed_source/seedance2/pusht.mp4).
We segmented that frame with SAM 3 and built a separate planar simulator with
Planck.js. All motion and collisions in this demo are computed in the browser.

[Planck.js license](vendor/planck-LICENSE.txt) · [Inter license](vendor/inter-license.txt).
"""


def export():
    DEST.mkdir(parents=True, exist_ok=True)
    for name in (
        "index.html",
        "play.css",
        "vendor/planck.min.js",
        "vendor/planck-LICENSE.txt",
        "vendor/inter.woff2",
        "vendor/inter-license.txt",
        "scene/plate.png",
        "scene/block.png",
        "scene/left.png",
        "scene/right.png",
    ):
        path = DEST / name
        path.parent.mkdir(exist_ok=True)
        if path.suffix == ".txt":
            rows = (WEB / name).read_text().splitlines()
            path.write_text("".join(line.rstrip() + "\n" for line in rows))
        else:
            shutil.copyfile(WEB / name, path)
    config = json.loads((WEB / "scene/scene.json").read_text())
    layout = {key: config[key] for key in ("size", "bounds", "arms", "block")}
    (DEST / "scene/scene.json").write_text(json.dumps(layout, indent=2) + "\n")

    # Use .js for static hosts that do not set a JavaScript MIME type for .mjs.
    for name in ("play", *MODULES):
        src = WEB / (name + (".js" if name == "play" else ".mjs"))
        code = src.read_text()
        for ref in MODULES:
            code = code.replace(f"'./{ref}.mjs'", f"'./{ref}.js'")
        if name == "world":
            code = code.split("// Controls are an append-only", 1)[0]
        elif name == "goal":
            code = code.split("export function drawGoal(", 1)[0]
        if any(s in code for s in ("127.0.0.1", "/api/", "jobs.mjs", "export const example")):
            raise ValueError(f"Unexpected private Studio dependency in {src.name}")
        (DEST / (name + ".js")).write_text(code.rstrip() + "\n")
    (DEST / "README.md").write_text(LICENSE)


if __name__ == "__main__":
    export()
    print(DEST)
