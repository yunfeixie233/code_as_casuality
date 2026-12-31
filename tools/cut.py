"""Cut the site's clips out of the composed teasers in gallery/media.

Every teaser follows one template: an introduction, a two-panel and a
three-panel comparison, three stages, then a replay of all panels. This
script finds those segments and the panel rectangles, then writes

  cut/<id>-cmp.mp4   baseline and ours side by side, from the replay
  cut/<id>-cmp.jpg   its last frame
  cut/<id>-draft.jpg, -noise.jpg, -final.jpg, -render.mp4   the stage-three panel
  cut/<id>-first.mp4, -ours.mp4                 clean clips up to the hold frame

and gallery/cuts.json with the sizes the page needs.
"""
import argparse
import json
import subprocess
from pathlib import Path
from typing import Dict, List, Optional, Tuple

import cv2
import numpy as np

ROOT = Path(__file__).resolve().parent.parent
MEDIA = ROOT / "gallery/media"
CUT = MEDIA / "cut"
FPS = 4
SW, SH = 480, 270
PANEL_W, GAP = 584, 36
Rect = Tuple[int, int, int, int]

# Clips on a white canvas have no edge to detect, so their panels are listed here.
MANUAL: Dict[str, List[Rect]] = {
    "R01": [(668, 440, 584, 410), (1288, 440, 584, 410)],
    "R02": [(676, 284, 568, 568), (1296, 284, 568, 568)],
}
# Cases that also need the stage panels: (id, panel that holds the first pass).
STAGES = {"P05": "right", "G20": "left", "S02": None, "P08": None, "P19": None, "T03": None}


def run(cmd: List[str]) -> bytes:
    return subprocess.run(cmd, capture_output=True, check=True).stdout


def frames(path: Path, fps: float, size: Tuple[int, int], start: float = 0, dur: Optional[float] = None) -> np.ndarray:
    cmd = ["ffmpeg", "-v", "error", "-ss", f"{start:.3f}"]
    if dur is not None:
        cmd += ["-t", f"{dur:.3f}"]
    cmd += ["-i", str(path), "-vf", f"fps={fps},scale={size[0]}:{size[1]}", "-f", "rawvideo", "-pix_fmt", "rgb24", "-"]
    return np.frombuffer(run(cmd), np.uint8).reshape(-1, size[1], size[0], 3)


def grab(path: Path, t: float) -> np.ndarray:
    return frames(path, 24, (1920, 1080), t, 0.04)[0]


def lit(f: np.ndarray) -> List[bool]:
    """Which of the three stage chips is blue, with the stage bar docked."""
    out = []
    for a, b in ((14, 22), (175, 183), (336, 344)):
        r, g, bl = f[61:66, a:b].reshape(-1, 3).mean(0)
        out.append(bool(bl > 170 and r < 90 and g < 140))
    return out


def spans(flags: np.ndarray) -> List[Tuple[int, int]]:
    out, start = [], None
    for i, v in enumerate(list(flags) + [False]):
        if v and start is None:
            start = i
        if not v and start is not None:
            out.append((start, i - 1))
            start = None
    return out


def panels(frame: np.ndarray, y0: int, scale: int = 1) -> List[Rect]:
    """Large non-white rectangles below y0, left to right."""
    g = (frame.min(2) < 232).astype(np.uint8)
    g[:y0] = 0
    k = max(3, 9 // scale)
    g = cv2.morphologyEx(g, cv2.MORPH_OPEN, np.ones((k, k), np.uint8))
    n, _, stats, _ = cv2.connectedComponentsWithStats(g, 8)
    out = []
    for i in range(1, n):
        x, y, w, h, a = (int(v) for v in stats[i])
        if w > 250 // scale and h > 150 // scale and a > 0.6 * w * h:
            out.append((x * scale, y * scale, w * scale, h * scale))
    return sorted(out)


def timeline(path: Path) -> Dict[str, float]:
    fr = frames(path, FPS, (SW, SH))
    chips = np.array([lit(f) for f in fr])
    s2 = spans(chips[:, 1] & ~chips[:, 0] & ~chips[:, 2])
    s3 = spans(chips[:, 2] & ~chips[:, 0] & ~chips[:, 1])
    s1 = spans(chips[:, 0] & ~chips[:, 1] & ~chips[:, 2])
    return dict(dur=len(fr) / FPS, s1a=s1[0][0] / FPS, s2a=s2[0][0] / FPS, s2b=s2[-1][1] / FPS,
                s3a=s3[0][0] / FPS, s3b=s3[-1][1] / FPS)


def even(v: float) -> int:
    return int(round(v / 2)) * 2


def encode(path: Path, start: float, dur: float, graph: str, out: Path, crf: int = 23) -> None:
    cmd = ["ffmpeg", "-v", "error", "-y", "-ss", f"{start:.3f}", "-t", f"{dur:.3f}", "-i", str(path),
           "-filter_complex", graph, "-map", "[v]", "-an", "-r", "24", "-c:v", "libx264", "-preset", "slow",
           "-crf", str(crf), "-pix_fmt", "yuv420p", "-movflags", "+faststart", str(out)]
    run(cmd)


def still(path: Path, t: float, rect: Rect, size: Tuple[int, int], out: Path) -> None:
    x, y, w, h = rect
    f = grab(path, t)[y:y + h, x:x + w]
    f = cv2.resize(f, size, interpolation=cv2.INTER_AREA)
    cv2.imwrite(str(out), cv2.cvtColor(f, cv2.COLOR_RGB2BGR), [cv2.IMWRITE_JPEG_QUALITY, 90])


def last_frame(video: Path, out: Path) -> None:
    run(["ffmpeg", "-v", "error", "-y", "-sseof", "-0.5", "-i", str(video), "-update", "1", "-q:v", "2", str(out)])


def inset(r: Rect, d: int = 2) -> Rect:
    return (r[0] + d, r[1] + d, r[2] - 2 * d, r[3] - 2 * d)


def cut_cmp(key: str, path: Path, tl: Dict[str, float]) -> Dict[str, float]:
    start = tl["s3b"] + 0.6
    rects = MANUAL.get(key) or panels(grab(path, min(start + 2.5, tl["dur"] - 0.5)), 370)[-2:]
    if len(rects) != 2:
        raise ValueError(f"{key}: expected two panels, found {rects}")
    a, b = (inset(r) for r in rects)
    h = even(PANEL_W * max(a[3] / a[2], b[3] / b[2]))
    parts = []
    for name, (x, y, w, hh), extra in (("a", a, GAP), ("b", b, 0)):
        ph = even(PANEL_W * hh / w)
        parts.append(f"[0:v]crop={w}:{hh}:{x}:{y},scale={PANEL_W}:{ph}:flags=lanczos,"
                     f"pad={PANEL_W + extra}:{h}:0:{(h - ph) // 2}:white[{name}]")
    graph = ";".join(parts) + ";[a][b]hstack=2[v]"
    out = CUT / f"{key}-cmp.mp4"
    encode(path, start, tl["dur"] - start - 0.05, graph, out)
    last_frame(out, CUT / f"{key}-cmp.jpg")
    return dict(w=2 * PANEL_W + GAP, h=h)


def onset(path: Path, t0: float, t1: float, count: int, strip_of: int) -> Tuple[float, float, List[Rect]]:
    """Clean stretch with `count` settled panels, ending where the caption appears under one of them."""
    step = 12
    fr = frames(path, step, (960, 540), t0, t1 - t0)
    found = [panels(f, 185, 2) for f in fr]
    last = None
    for i, (f, rects) in enumerate(zip(fr, found)):
        if len(rects) != count:
            continue
        x, y, w, h = (v // 2 for v in rects[strip_of])
        below = f[y + h + 6:y + h + 40, x + 40:x + w - 40]
        if (below.min(2) < 200).sum() > 30:
            last = i
            break
    if last is None or last < 8:
        raise ValueError(f"no caption under panel {strip_of} of {count} in {path.name}")
    final = found[last - 1]
    first = last - 1
    while first > 0 and len(found[first - 1]) == count and all(
            abs(u - v) <= 6 for r, q in zip(found[first - 1], final) for u, v in zip(r, q)):
        first -= 1
    return t0 + (first + 4) / step, t0 + (last - 1) / step, final


def cut_stages(key: str, path: Path, tl: Dict[str, float], first_panel: Optional[str]) -> Dict[str, float]:
    stage = panels(grab(path, tl["s2b"] - 0.1), 430)[0]
    sx, sy, sw, sh = inset(stage)
    size = (even(sw), even(sh))
    still(path, tl["s2b"] - 0.1, (sx, sy, sw, sh), size, CUT / f"{key}-draft.jpg")
    still(path, tl["s3b"] + 0.12, (sx, sy, sw, sh), size, CUT / f"{key}-final.jpg")
    graph = f"[0:v]crop={sw}:{sh}:{sx}:{sy},scale={size[0]}:{size[1]}[v]"
    encode(path, tl["s3a"], tl["s3b"] + 0.15 - tl["s3a"], graph, CUT / f"{key}-render.mp4", crf=21)
    run(["ffmpeg", "-v", "error", "-y", "-ss", "1.3", "-i", str(CUT / f"{key}-render.mp4"), "-frames:v", "1",
         "-q:v", "2", str(CUT / f"{key}-noise.jpg")])
    info = dict(w=size[0], h=size[1])
    if first_panel:
        a, b, rects = onset(path, 1.5, tl["s1a"], 2, 1)
        x, y, w, h = inset(rects[0 if first_panel == "left" else 1])
        graph = f"[0:v]crop={w}:{h}:{x}:{y},scale={size[0]}:{size[1]}:flags=lanczos[v]"
        encode(path, a, b - a, graph, CUT / f"{key}-first.mp4", crf=21)
        last_frame(CUT / f"{key}-first.mp4", CUT / f"{key}-first.jpg")
        a2, b2, rects3 = onset(path, b, tl["s1a"], 3, 2)
        x, y, w, h = inset(rects3[2])
        graph = f"[0:v]crop={w}:{h}:{x}:{y},scale={size[0]}:{size[1]}:flags=lanczos[v]"
        encode(path, a2, b2 - a2, graph, CUT / f"{key}-ours.mp4", crf=21)
        info.update(first=round(b - a, 2), ours=round(b2 - a2, 2))
    return info


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("ids", nargs="*")
    parser.add_argument("--stages-only", action="store_true")
    args = parser.parse_args()
    CUT.mkdir(parents=True, exist_ok=True)
    book = ROOT / "gallery/cuts.json"
    data = json.loads(book.read_text()) if book.exists() else {}
    keys = args.ids or sorted(p.stem for p in MEDIA.glob("*.mp4") if "-fast" not in p.stem)
    for key in keys:
        path = MEDIA / f"{key}.mp4"
        tl = timeline(path)
        entry = data.setdefault(key, {})
        try:
            if not args.stages_only:
                entry["cmp"] = cut_cmp(key, path, tl)
            if key in STAGES:
                entry["stage"] = cut_stages(key, path, tl, STAGES[key])
        except (ValueError, IndexError) as err:
            print("skip", key, err, flush=True)
            continue
        print(key, json.dumps(entry), flush=True)
    book.write_text(json.dumps(data, indent=1, sort_keys=True) + "\n")


if __name__ == "__main__":
    main()
