"""Trace object outlines on the hero hold frames for the tracking step of the teaser.

The SAM 3 masks of each run stay with the raw experiments on the controller.
Until they are exported, this traces the same objects from the hold frame by
colour, so the teaser can show what the program receives. Replace
gallery/outlines.json with contours of the recorded masks when they are here.
"""
import json
from pathlib import Path
from typing import Dict, List, Tuple

import cv2
import numpy as np

ROOT = Path(__file__).resolve().parent.parent
CUT = ROOT / "gallery/media/cut"
Range = Tuple[Tuple[int, int, int], Tuple[int, int, int]]

# name -> HSV ranges (OpenCV: H 0-179) and an optional search box in 0-1 coordinates.
RECIPES: Dict[str, List[dict]] = {
    "P05": [
        dict(name="block", hsv=[((20, 120, 120), (34, 255, 255))], box=(0, .15, .6, .9)),
        dict(name="block", hsv=[((0, 150, 120), (8, 255, 255)), ((174, 150, 120), (179, 255, 255))], box=(0, .15, .6, .9)),
        dict(name="block", hsv=[((0, 50, 170), (8, 140, 255)), ((172, 50, 170), (179, 140, 255))], box=(0, .15, .6, .9)),
        dict(name="block", hsv=[((50, 90, 25), (95, 255, 200))], box=(0, .15, .7, .9)),
        dict(name="block", hsv=[((96, 150, 100), (108, 255, 255))], box=(0, .15, .7, .9)),
        dict(name="block", hsv=[((125, 70, 50), (150, 255, 230))], box=(0, .15, .75, .9)),
        dict(name="motor", hsv=[((0, 0, 0), (179, 255, 78))], box=(.6, .05, 1, .7), hull=True),
    ],
    "G20": [
        dict(name="apple", hsv=[((28, 90, 60), (50, 255, 255))], box=(.28, .5, .48, .98)),
        dict(name="globe", circle=(95, 140)),
    ],
}


def trace(image: np.ndarray, recipe: dict) -> List[List[float]]:
    h, w = image.shape[:2]
    if "circle" in recipe:
        gray = cv2.medianBlur(cv2.cvtColor(image, cv2.COLOR_BGR2GRAY), 7)
        lo, hi = recipe["circle"]
        cx, cy, r = cv2.HoughCircles(gray, cv2.HOUGH_GRADIENT, dp=1.2, minDist=60, param1=120, param2=30,
                                     minRadius=lo, maxRadius=hi)[0][0]
        ring = np.linspace(0, 2 * np.pi, 40, endpoint=False)
        return [[round(float(cx + r * np.cos(a)) / w, 4), round(float(cy + r * np.sin(a)) / h, 4)] for a in ring]
    hsv = cv2.cvtColor(image, cv2.COLOR_BGR2HSV)
    mask = np.zeros((h, w), np.uint8)
    for lo, hi in recipe["hsv"]:
        mask |= cv2.inRange(hsv, np.array(lo), np.array(hi))
    x0, y0, x1, y1 = recipe.get("box", (0, 0, 1, 1))
    keep = np.zeros_like(mask)
    keep[int(y0 * h):int(y1 * h), int(x0 * w):int(x1 * w)] = 1
    mask *= keep
    k = recipe.get("close", 7)
    mask = cv2.morphologyEx(mask, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (k, k)))
    mask = cv2.morphologyEx(mask, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (5, 5)))
    contours, _ = cv2.findContours(mask, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    if not contours:
        raise ValueError(f"nothing found for {recipe['name']}")
    c = max(contours, key=cv2.contourArea)
    if recipe.get("hull"):
        c = cv2.convexHull(c)
    c = cv2.approxPolyDP(c, 0.006 * cv2.arcLength(c, True), True)[:, 0]
    return [[round(float(x) / w, 4), round(float(y) / h, 4)] for x, y in c]


def main() -> None:
    out = {}
    for key, recipes in RECIPES.items():
        image = cv2.imread(str(CUT / f"{key}-first.jpg"))
        shapes = [dict(name=r["name"], points=trace(image, r)) for r in recipes]
        out[key] = shapes
        debug = image.copy()
        h, w = image.shape[:2]
        for s in shapes:
            pts = np.array([[x * w, y * h] for x, y in s["points"]], np.int32)
            cv2.polylines(debug, [pts], True, (255, 255, 255), 3)
        cv2.imwrite(str(ROOT / f".build/outline-{key}.jpg"), debug)
        print(key, [(s["name"], len(s["points"])) for s in shapes])
    (ROOT / "gallery/outlines.json").write_text(json.dumps(out, separators=(",", ":")) + "\n")


if __name__ == "__main__":
    main()
