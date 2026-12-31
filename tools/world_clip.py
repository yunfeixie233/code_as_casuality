"""Unpack a clip saved from a playable world into the arrays a video-model render takes.

The clip is a bare draft: it says where things are. A style says what world the video model should paint
there. One .npz is written for every style asked for, each with the same frames and its own prompt.

    python tools/world_clip.py drive.tar --style town coast --act "The car turns right at the crossing."
"""
import argparse
import json
import tarfile
from pathlib import Path

import cv2
import numpy as np

STYLES = Path(__file__).with_name("world_styles.json")
CHANNEL = {"red": 0, "green": 1, "blue": 2}


def load(path: Path) -> tuple[dict, np.ndarray, np.ndarray]:
    frames: dict[str, list[np.ndarray]] = {"draft": [], "ids": []}
    with tarfile.open(path) as tar:
        names = sorted(member.name for member in tar.getmembers())
        note = json.load(tar.extractfile("clip.json"))
        for name in names:
            kind = name.split("/")[0]
            if kind in frames:
                data = np.frombuffer(tar.extractfile(name).read(), np.uint8)
                frames[kind].append(cv2.cvtColor(cv2.imdecode(data, cv2.IMREAD_COLOR), cv2.COLOR_BGR2RGB))
    return note, np.stack(frames["draft"]), np.stack(frames["ids"])


def styled(note: dict, style: dict, act: str) -> dict:
    """The clip's note with a style's prompt and the names SAM 3 should look for."""
    caption = style["caption"].replace("{act}", act.replace("{who}", style.get("who", "figure")))
    return {**note, "caption": caption, "concepts": style["concepts"]}


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("clip", type=Path, help="clip.tar saved from a world page")
    parser.add_argument("--out", type=Path, help="output .npz, default next to the clip; a style's name is added to it")
    parser.add_argument("--style", nargs="*", default=[], help=f"styles from {STYLES.name} for the clip's scene, one .npz each")
    parser.add_argument("--act", default="", help="what happens in this clip, for the prompt; {who} stands for the style's actor")
    parser.add_argument("--objects", type=float, default=1.0, help="denoise strength on the objects")
    parser.add_argument("--scene", type=float, default=1.0, help="denoise strength everywhere else")
    parser.add_argument("--share", nargs="*", default=[], metavar="NAME=VALUE",
                        help="denoise strength on one object, e.g. light=0.9 to hold a traffic light's colour")
    parser.add_argument("--preview", action="store_true", help="also write draft.mp4 and ids.mp4")
    args = parser.parse_args()

    note, draft, ids = load(args.clip)
    width, height = note["size"]
    assert draft.shape == ids.shape == (note["frames"], height, width, 3), (draft.shape, ids.shape, note["size"])
    assert (len(draft) - 5) % 17 == 0 and width % 16 == 0 and height % 16 == 0
    masks = {name: ids[..., CHANNEL[colour]] > 127 for name, colour in note["ids"].items()}
    # 0 keeps the draft pixel, 1 is full noise. A bare draft is repainted everywhere; an object whose state
    # the picture must keep can be held a little tighter than the rest.
    share = {"objects": args.objects, "scene": args.scene, **{key: float(value) for key, value in (item.split("=") for item in args.share)}}
    assert set(share) <= {"objects", "scene", *masks}, share
    denoise = np.full(ids.shape[:3], args.scene, np.float32)
    for name, mask in masks.items():
        denoise[mask] = share.get(name, args.objects)
    note["strength"] = share

    out = args.out or args.clip.with_suffix(".npz")
    styles = json.loads(STYLES.read_text(encoding="utf-8"))[note.get("scene", "push")] if args.style else {}
    for name in args.style or [""]:
        path = out.with_name(f"{out.stem}-{name}.npz") if name else out
        np.savez_compressed(path, draft_rgb=draft, src_rgb=draft, denoise_mask=denoise,
                            clip=json.dumps(styled(note, styles[name], args.act) if name else note),
                            **{f"mask_{key}": mask for key, mask in masks.items()})
        print(f"{path}: {len(draft)} frames {width}x{height} at {note['fps']} fps, "
              + ", ".join(f"{key} {mask.mean():.2%}" for key, mask in masks.items()) + " of pixels")
    if args.preview:
        for name, video in [("draft", draft), ("ids", ids)]:
            writer = cv2.VideoWriter(str(out.with_name(f"{out.stem}-{name}.mp4")), cv2.VideoWriter_fourcc(*"mp4v"), note["fps"], (width, height))
            for frame in video:
                writer.write(cv2.cvtColor(frame, cv2.COLOR_RGB2BGR))
            writer.release()


if __name__ == "__main__":
    main()
