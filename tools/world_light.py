"""Does the painted traffic light show the colour the code set?

    python3 tools/world_light.py drive-town.npz <run>/drive-town-x2

Frame by frame, at the pixels where the code drew the lamp, every render in the run is read as red or
green and compared with the logged state. Frames where the lamp is smaller than one model token are
left out: nothing that small can carry a colour.
"""
import argparse
import json
from pathlib import Path

import cv2
import numpy as np


def frames(path: Path) -> np.ndarray:
    video, out = cv2.VideoCapture(str(path)), []
    while True:
        ok, frame = video.read()
        if not ok:
            return np.stack(out)
        out.append(frame)


def lamp(draft: np.ndarray, fixture: np.ndarray) -> np.ndarray:
    """The lamp inside the fixture's mask: its strongly coloured pixels in the draft."""
    hsv = cv2.cvtColor(draft, cv2.COLOR_BGR2HSV)
    return fixture & (hsv[..., 1] > 140) & (hsv[..., 2] > 140)


def shown(picture: np.ndarray, where: np.ndarray) -> str:
    """What the picture shows at the lamp's pixels: red, amber, green, or no lit lamp."""
    hsv = cv2.cvtColor(picture, cv2.COLOR_BGR2HSV)[where]
    hue = hsv[(hsv[:, 1] > 110) & (hsv[:, 2] > 110), 0]
    if len(hue) < 0.25 * len(hsv):
        return "none"
    share = {"red": ((hue < 9) | (hue > 168)).mean(), "amber": ((hue >= 9) & (hue < 35)).mean(), "green": ((hue >= 35) & (hue < 95)).mean()}
    return max(share, key=share.get)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("clip", type=Path, help="the clip the run was made from, for its light mask")
    parser.add_argument("run", type=Path, help="run folder with draft.mp4, state.json and one folder per render")
    parser.add_argument("--least", type=int, default=256, help="lamp pixels a frame needs to count, default one 16 px token")
    args = parser.parse_args()

    note = json.loads((args.run / "state.json").read_text())
    states = [row[note["columns"].index("light")] for row in note["rows"]]
    draft = frames(args.run / "draft.mp4")
    height, width = draft.shape[1:3]
    fixture = [cv2.resize(mask.astype(np.uint8), (width, height), interpolation=cv2.INTER_NEAREST) > 0 for mask in np.load(args.clip)["mask_light"]]
    lamps = [lamp(picture, mask) for picture, mask in zip(draft, fixture)]
    seen = [i for i, mask in enumerate(lamps) if mask.sum() >= args.least]
    print(f"{args.run.name}: lamp in view on {len(seen)} of {len(draft)} frames, "
          f"red on {sum(states[i] == 'red' for i in seen)}, green on {sum(states[i] == 'green' for i in seen)}")
    for arm in [args.run / "draft.mp4"] + sorted(args.run.glob("*/render.mp4")):
        video = draft if arm.name == "draft.mp4" else frames(arm)
        said = [shown(video[i], lamps[i]) for i in seen]
        right = np.mean([one == states[i] for one, i in zip(said, seen)])
        other = {kind: np.mean([one == kind and one != states[i] for one, i in zip(said, seen)]) for kind in ("red", "amber", "green", "none")}
        print(f"  {arm.parent.name if arm.name != 'draft.mp4' else 'draft':32s} as coded {right:6.1%}   wrongly red {other['red']:5.1%}, "
              f"amber {other['amber']:5.1%}, green {other['green']:5.1%}, no lit lamp {other['none']:5.1%}")


if __name__ == "__main__":
    main()
