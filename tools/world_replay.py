"""Put a play that the video model painted on the site.

    python3 tools/world_replay.py ../video-cap-v1/work/runs/world/drive-town-x2/sigma0.94-steps4-turbo4 --scene drive --style town
"""
import argparse
import json
import subprocess
from pathlib import Path

SITE = Path(__file__).resolve().parents[1] / "gallery"


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("arm", type=Path, help="one arm of a replay run: the folder that holds render.mp4")
    parser.add_argument("--scene", required=True, help="which world: push, drive, glide or slice")
    parser.add_argument("--style", required=True, help="name of the painted style, shown on the page's switch")
    parser.add_argument("--crf", type=int, default=26, help="x264 quality of the web copy, lower is better")
    parser.add_argument("--match", nargs="*", help="the objects whose overlap the page shows, default every one SAM 3 scored; "
                        "leave out an object whose prompt covers another region than its mask")
    parser.add_argument("--fact", action="append", default=[], metavar="LABEL=VALUE",
                        help="one more checked line for the page's readout, e.g. 'Light as coded=100%%'")
    args = parser.parse_args()

    note = json.loads((args.arm.parent / "state.json").read_text())
    folder = SITE / "media/world" / f"{args.scene}-{args.style}"
    folder.mkdir(parents=True, exist_ok=True)
    # Encoded again so that every browser plays it, whatever wrote the render.
    subprocess.run(
        ["ffmpeg", "-y", "-loglevel", "error", "-i", str(args.arm / "render.mp4"), "-an", "-c:v", "libx264",
         "-pix_fmt", "yuv420p", "-crf", str(args.crf), "-preset", "slow", "-movflags", "+faststart", str(folder / "render.mp4")],
        check=True,
    )
    # The page draws the board and its own code draft from the rows, so it needs the state and nothing else.
    state = {key: note[key] for key in ("fps", "frames", "goal", "columns", "rows") if key in note}
    # How far the picture obeys the code: per object, the overlap of its SAM 3 mask with the mask the code drew.
    if (args.arm / "check.json").is_file():
        check = json.loads((args.arm / "check.json").read_text())
        state["match"] = {key: one["iou"] for key, one in check.items()
                          if key != "concepts" and one.get("iou") is not None and (args.match is None or key in args.match)}
    if args.fact:
        state["facts"] = [item.split("=", 1) for item in args.fact]
    (folder / "state.json").write_text(json.dumps(state, separators=(",", ":")))

    listing = SITE / "world/replays.json"
    styles = json.loads(listing.read_text())
    if args.style not in styles.setdefault(args.scene, []):
        styles[args.scene].append(args.style)
    listing.write_text(json.dumps(styles) + "\n")
    print(f"{folder}: {note['frames']} frames, listed in {listing.relative_to(SITE.parent)}")


if __name__ == "__main__":
    main()
