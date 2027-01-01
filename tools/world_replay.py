"""Put a play that the video model painted on the site, with the keys that were held drawn into the picture.

    python3 tools/world_replay.py ../video-cap-v1/work/runs/world/drive-town-x2/sigma0.98-steps4-turbo4 --scene drive --style town

Writes film.mp4 (the painted play), draft.mp4 (what the code drew) and a first frame of each (poster.jpg, draft.jpg)
and a small still from the middle of the film (mini.jpg), all with the same keys.
"""
import argparse
import json
import subprocess
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFont

SITE = Path(__file__).resolve().parents[1] / "gallery"
FONTS = ["/usr/share/fonts/truetype/liberation2/LiberationSans-Bold.ttf", "/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf",
         "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", "/System/Library/Fonts/Supplemental/Arial Bold.ttf"]
SIZE = (1280, 768)
# Drawn three times as large and scaled down, for smooth edges.
OVER = 3


def face(size: int) -> ImageFont.FreeTypeFont:
    for path in FONTS:
        if Path(path).is_file():
            return ImageFont.truetype(path, size)
    return ImageFont.load_default()


def cap(label: str, high: int, held: bool) -> np.ndarray:
    """One key cap as a float RGBA picture: dark glass at rest, white when held."""
    font = face(round(high * 0.4) * OVER)
    wide = max(high, round(font.getlength(label) / OVER + high * 0.62))
    image = Image.new("RGBA", (wide * OVER, high * OVER), (0, 0, 0, 0))
    draw = ImageDraw.Draw(image)
    draw.rounded_rectangle([0, 0, wide * OVER - 1, high * OVER - 1], radius=round(high * 0.24 * OVER),
                           fill=(255, 255, 255, 240) if held else (18, 20, 24, 120),
                           outline=(255, 255, 255, 255 if held else 150), width=round(1.5 * OVER))
    draw.text((wide * OVER / 2, high * OVER / 2), label, font=font, anchor="mm", fill=(20, 22, 26, 255) if held else (255, 255, 255, 215))
    return np.asarray(image.resize((wide, high), Image.LANCZOS), dtype=np.float32) / 255


def level(value: float) -> float:
    """Whether a key is down. A key is held or it is not: a half-lit cap would hide its own letter."""
    return 1.0 if float(value) >= 0.2 else 0.0


def paste(frame: np.ndarray, sprite: np.ndarray, x: int, y: int) -> None:
    high, wide = sprite.shape[:2]
    part = frame[y:y + high, x:x + wide]
    alpha = sprite[..., 3:]
    part[:] = part * (1 - alpha) + sprite[..., :3] * 255 * alpha


class Keys:
    """The key caps of one play: W over A S D at the bottom left, and the play's own keys beside them."""

    def __init__(self, keys: list[dict], unit: int = 58, gap: int = 8, edge: int = 34):
        self.keys = keys
        left, base = edge, SIZE[1] - edge - unit
        self.spots = {"W": (left + unit + gap, base - unit - gap), "A": (left, base), "S": (left + unit + gap, base), "D": (left + 2 * (unit + gap), base)}
        self.caps = {name: (cap(name, unit, False), cap(name, unit, True)) for name in self.spots}
        x = left + 3 * (unit + gap) + gap
        for name, _ in keys[0].get("more", []):
            self.caps[name] = (cap(name, unit, False), cap(name, unit, True))
            self.spots[name] = (x, base)
            x += self.caps[name][0].shape[1] + gap

    def draw(self, frame: np.ndarray, index: int) -> None:
        now = self.keys[min(index, len(self.keys) - 1)]
        held = {**{name: now.get(name, 0) for name in "WASD"}, **dict(now.get("more", []))}
        for name, (x, y) in self.spots.items():
            rest, down = self.caps[name]
            t = level(held.get(name, 0))
            paste(frame, rest * (1 - t) + down * t, x, y)


class Swipe:
    """A play steered by a pointer: a ring where the blade is, its stroke behind it, and one cap that says so."""

    def __init__(self, pointer: list, unit: int = 58, edge: int = 34):
        self.pointer = pointer
        self.caps = (cap("Swipe", unit, False), cap("Swipe", unit, True))
        self.spot = (edge, SIZE[1] - edge - unit)

    def draw(self, frame: np.ndarray, index: int) -> None:
        index = min(index, len(self.pointer) - 1)
        at = self.pointer[index]
        paste(frame, self.caps[1 if at else 0], *self.spot)
        if not at:
            return
        trail = []
        for back in range(8, -1, -1):
            one = self.pointer[index - back] if index - back >= 0 else None
            trail = trail + [one] if one else []
        layer = Image.new("RGBA", (SIZE[0] * 2, SIZE[1] * 2), (0, 0, 0, 0))
        draw = ImageDraw.Draw(layer)
        points = [(u * SIZE[0] * 2, v * SIZE[1] * 2) for u, v in trail]
        for k in range(1, len(points)):
            draw.line([points[k - 1], points[k]], fill=(255, 255, 255, round(230 * k / len(points))), width=round(4 + 12 * k / len(points)))
        x, y = points[-1]
        draw.ellipse([x - 44, y - 44, x + 44, y + 44], outline=(20, 22, 26, 200), width=14)
        draw.ellipse([x - 42, y - 42, x + 42, y + 42], outline=(255, 255, 255, 255), width=8)
        paste(frame, np.asarray(layer.resize(SIZE, Image.LANCZOS), dtype=np.float32) / 255, 0, 0)


def frames(path: Path):
    """Every frame of a video at the site's size, as float RGB."""
    wide, high = SIZE
    pipe = subprocess.Popen(["ffmpeg", "-loglevel", "error", "-i", str(path), "-vf", f"scale={wide}:{high}:flags=lanczos",
                             "-f", "rawvideo", "-pix_fmt", "rgb24", "-"], stdout=subprocess.PIPE)
    while True:
        raw = pipe.stdout.read(wide * high * 3)
        if len(raw) < wide * high * 3:
            break
        yield np.frombuffer(raw, dtype=np.uint8).reshape(high, wide, 3).astype(np.float32)
    pipe.wait()


def burn(source: Path, target: Path, overlay, fps: int, crf: int, poster: Path | None = None, mini: tuple[Path, int] | None = None) -> int:
    """Write a web copy of a video with the keys drawn in. Encoded so that every browser plays it."""
    wide, high = SIZE
    out = subprocess.Popen(["ffmpeg", "-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{wide}x{high}", "-r", str(fps), "-i", "-",
                            "-an", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", str(crf), "-preset", "slow", "-movflags", "+faststart", str(target)],
                           stdin=subprocess.PIPE)
    count = 0
    for count, frame in enumerate(frames(source), 1):
        if overlay:
            overlay.draw(frame, count - 1)
        picture = np.clip(frame, 0, 255).astype(np.uint8)
        if poster and count == 1:
            Image.fromarray(picture).save(poster, quality=88)
        if mini and count == mini[1] + 1:
            Image.fromarray(picture).resize((480, 480 * high // wide), Image.LANCZOS).save(mini[0], quality=85)
        out.stdin.write(picture.tobytes())
    out.stdin.close()
    out.wait()
    return count


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("arm", type=Path, help="one arm of a replay run: the folder that holds render.mp4")
    parser.add_argument("--scene", required=True, help="which world: push, drive, glide or slice")
    parser.add_argument("--style", required=True, help="name of the painted style")
    parser.add_argument("--draft", type=Path, help="what the code drew, when the arm was painted from a plate; default the run's draft.mp4")
    parser.add_argument("--mini-at", type=int, default=150, help="the frame of the film that the home page lists the world with")
    parser.add_argument("--crf", type=int, default=24, help="x264 quality of the web copy, lower is better")
    args = parser.parse_args()

    note = json.loads((args.arm.parent / "state.json").read_text())
    folder = SITE / "media/world" / f"{args.scene}-{args.style}"
    folder.mkdir(parents=True, exist_ok=True)
    overlay = Keys(note["keys"]) if note.get("keys") else Swipe(note["pointer"]) if note.get("pointer") else None
    count = burn(args.arm / "render.mp4", folder / "film.mp4", overlay, note["fps"], args.crf, poster=folder / "poster.jpg", mini=(folder / "mini.jpg", args.mini_at))
    burn(args.draft or args.arm.parent / "draft.mp4", folder / "draft.mp4", overlay, note["fps"], args.crf, poster=folder / "draft.jpg")

    listing = SITE / "world/replays.json"
    styles = json.loads(listing.read_text())
    styles[args.scene] = args.style
    listing.write_text(json.dumps(styles) + "\n")
    print(f"{folder}: {count} frames, listed in {listing.relative_to(SITE.parent)}")


if __name__ == "__main__":
    main()
