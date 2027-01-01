"""Give a clip the painted background of a film of it, for a second pass that keeps that background.

A fixed camera sees the same background in every frame. The video model paints it once, in a first film of
the clip. What every pixel shows while no object is near it is the plate. The clip written here has the plate
as its draft, at the film's size, with the code's objects drawn on top. A render that keeps the scene and
repaints only the objects (--scene 0 with --grow for each object) cannot change the background from frame to
frame, and cannot add objects of its own: it has nowhere to paint them.

    python tools/world_plate.py slice-orchard.npz render.mp4 --frames 0 107

--shade also marks what the draft's objects darken around them, their shadows, as an object named "shade",
so that the second pass repaints the ground there. --skip leaves an object out of the new draft: a marker
on the ground that the first film did not show either.
"""
import argparse
import json
from pathlib import Path

import cv2
import numpy as np


def film(path: Path) -> np.ndarray:
    video, frames = cv2.VideoCapture(str(path)), []
    while True:
        ok, frame = video.read()
        if not ok:
            break
        frames.append(cv2.cvtColor(frame, cv2.COLOR_BGR2RGB))
    return np.stack(frames)


def widened(mask: np.ndarray, reach: int) -> np.ndarray:
    if reach <= 0:
        return mask.copy()
    brush = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * reach + 1, 2 * reach + 1))
    return np.stack([cv2.dilate(frame.astype(np.uint8), brush) for frame in mask]).astype(bool)


def still(frames: np.ndarray, hidden: np.ndarray, rows: int = 64) -> tuple[np.ndarray, np.ndarray]:
    """The median of every pixel over the frames in which it is not hidden, and where there was such a frame."""
    plate = np.zeros(frames.shape[1:], np.uint8)
    seen = ~hidden.all(0)
    for top in range(0, frames.shape[1], rows):
        part = frames[:, top:top + rows].astype(np.float32)
        part[hidden[:, top:top + rows]] = np.nan
        with np.errstate(all="ignore"):
            middle = np.nanmedian(part, axis=0)
        plate[top:top + rows] = np.nan_to_num(middle).round().astype(np.uint8)
    return plate, seen


def filled(plate: np.ndarray, seen: np.ndarray) -> np.ndarray:
    return cv2.inpaint(plate, (~seen).astype(np.uint8) * 255, 5, cv2.INPAINT_TELEA) if not seen.all() else plate


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("clip", type=Path, help="clip .npz written by world_clip.py")
    parser.add_argument("film", type=Path, help="a render of that clip from a fixed camera")
    parser.add_argument("--frames", type=int, nargs=2, metavar=("FROM", "TO"), help="the film's frames the plate is taken from, default all")
    parser.add_argument("--every", type=int, default=2, help="take every n-th of those frames")
    parser.add_argument("--reach", type=int, default=12, help="draft pixels around an object that are not background")
    parser.add_argument("--shade", type=int, default=0, help="grey levels by which a shadow darkens the draft, 0 for no shadows")
    parser.add_argument("--skip", nargs="*", default=[], help="objects that are not drawn into the new draft, e.g. goal")
    parser.add_argument("--out", type=Path, help="output .npz, default the clip's name with -plate")
    parser.add_argument("--preview", action="store_true", help="also write the new draft as an .mp4")
    args = parser.parse_args()

    with np.load(args.clip, allow_pickle=False) as data:
        draft, note = data["draft_rgb"], json.loads(str(data["clip"]))
        masks = {key[5:]: data[key] for key in data.files if key.startswith("mask_")}
    assert set(args.skip) <= set(masks), sorted(masks)
    masks = {key: np.zeros_like(mask) if key in args.skip else mask for key, mask in masks.items()}
    painted = film(args.film)
    count, height, width = draft.shape[:3]
    times = painted.shape[2] // width
    assert len(painted) >= count and painted.shape[1:3] == (height * times, width * times), (painted.shape, draft.shape)
    painted = painted[:count]

    things = np.any(list(masks.values()), axis=0)
    near = widened(things, args.reach)
    if args.shade:
        # The draft's own plate shows its ground unshaded; where a frame is darker than that, an object's shadow falls.
        bare = filled(*still(draft, near))
        darker = (bare.astype(np.int16) - draft.astype(np.int16)).mean(-1) > args.shade
        open3 = np.ones((3, 3), np.uint8)
        shade = np.stack([cv2.morphologyEx(frame.astype(np.uint8), cv2.MORPH_OPEN, open3) for frame in darker & ~things]).astype(bool)
        masks["shade"] = shade
        note.setdefault("ids", {})
        near |= widened(shade, args.reach)

    first, last = args.frames or (0, count)
    used = slice(first, last, args.every)
    big = near.repeat(times, axis=1).repeat(times, axis=2)
    plate, seen = still(painted[used], big[used])
    shown = ~big.all(0)
    lost = shown & ~seen
    plate = filled(plate, seen)

    core = widened(np.any(list(masks.values()), axis=0), 1).repeat(times, axis=1).repeat(times, axis=2)
    size = (width * times, height * times)
    frames = np.empty((count, size[1], size[0], 3), np.uint8)
    for index in range(count):
        frames[index] = np.where(core[index][..., None], cv2.resize(draft[index], size, interpolation=cv2.INTER_CUBIC), plate)

    note = {**note, "size": list(size), "plate": {"film": args.film.name, "frames": [first, last], "reach": args.reach, "shade": args.shade}}
    out = args.out or args.clip.with_name(args.clip.stem + "-plate.npz")
    np.savez_compressed(out, draft_rgb=frames, clip=json.dumps(note),
                        **{f"mask_{key}": mask.repeat(times, axis=1).repeat(times, axis=2) for key, mask in masks.items()})
    cv2.imwrite(str(out.with_suffix(".jpg")), cv2.cvtColor(plate, cv2.COLOR_RGB2BGR))
    print(f"{out}: {count} frames {size[0]}x{size[1]}, plate from {len(range(first, last, args.every))} frames, "
          f"{lost.mean():.2%} of the background never seen and filled in"
          + (f", shade {masks['shade'].mean():.2%} of pixels" if args.shade else ""))
    if args.preview:
        writer = cv2.VideoWriter(str(out.with_suffix(".mp4")), cv2.VideoWriter_fourcc(*"mp4v"), note["fps"], size)
        for frame in frames:
            writer.write(cv2.cvtColor(frame, cv2.COLOR_RGB2BGR))
        writer.release()


if __name__ == "__main__":
    main()
