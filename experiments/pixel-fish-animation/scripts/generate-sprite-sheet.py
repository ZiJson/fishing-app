#!/usr/bin/env python3
"""Generate pixel-fish sprite sheets for multiple samples × resolutions.

Layout (every sheet): single row, 15 frames
  0–3   Idle  (4)
  4–9   Swim  (6)
  10–14 Turn  (5)  right → SE → front → SW → left

Outputs under assets/<sample>/fish-<W>x<H>.png plus legacy assets/fish.png
(= teal 48×24) for the original lab path.
"""
from __future__ import annotations

import math
import os
import struct
import zlib

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ASSETS = os.path.join(ROOT, "assets")

RESOLUTIONS = [
    (32, 16),
    (48, 24),
    (64, 32),
    (96, 48),
]
FRAMES = 15

TRANSP = (0, 0, 0, 0)


def blank(w: int, h: int):
    return [[TRANSP for _ in range(w)] for _ in range(h)]


def setp(grid, x, y, c, w, h):
    if 0 <= x < w and 0 <= y < h:
        grid[y][x] = c


def blend(a, b, t: float):
    return tuple(int(a[i] + (b[i] - a[i]) * t) for i in range(4))


def png_rgba(pixels_w, pixels_h, rows):
    def chunk(tag, data):
        return (
            struct.pack(">I", len(data))
            + tag
            + data
            + struct.pack(">I", zlib.crc32(tag + data) & 0xFFFFFFFF)
        )

    raw = b"".join(b"\x00" + bytes([c for px in row for c in px]) for row in rows)
    return (
        b"\x89PNG\r\n\x1a\n"
        + chunk(b"IHDR", struct.pack(">IIBBBBB", pixels_w, pixels_h, 8, 6, 0, 0, 0))
        + chunk(b"IDAT", zlib.compress(raw, 9))
        + chunk(b"IEND", b"")
    )


def write_sheet(path: str, frames, w: int, h: int):
    rows = []
    for y in range(h):
        row = []
        for f in frames:
            row.extend(f[y])
        rows.append(row)
    data = png_rgba(w * FRAMES, h, rows)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "wb") as fh:
        fh.write(data)
    print(f"Wrote {path} ({w * FRAMES}x{h}, {len(data)} bytes)")


# ── Teal fictional (simple placeholder) ─────────────────────────────────────

TEAL = {
    "body": (46, 139, 140, 255),
    "belly": (160, 210, 200, 255),
    "fin": (28, 80, 90, 255),
    "eye_w": (245, 245, 245, 255),
    "eye_b": (20, 20, 30, 255),
    "outline": (18, 40, 45, 255),
    "gill": (70, 160, 155, 255),
}


def draw_teal(grid, w, h, *, facing=1, tail_phase=0, fin_phase=0, body_bend=0, turn_angle=0):
    p = TEAL
    sx, sy = w / 48.0, h / 24.0
    squash = 1.0
    cy_off = 0
    if turn_angle == 1:
        squash, cy_off, facing = 0.72, int(1 * sy), 1
    elif turn_angle == 2:
        squash, cy_off, facing = 0.35, int(2 * sy), 1
    elif turn_angle == 3:
        squash, cy_off, facing = 0.72, int(1 * sy), -1
    elif turn_angle == 4:
        squash, facing = 1.0, -1

    cx = int(w / 2 + body_bend * sx)
    cy = int(h / 2 + cy_off)
    rx = max(2, int(14 * sx * squash))
    ry = max(2, int((5 if squash > 0.5 else 6) * sy))

    for y in range(h):
        for x in range(w):
            dx = (x - cx) / max(rx, 1)
            dy = (y - cy) / max(ry, 1)
            d = dx * dx + dy * dy
            if d <= 1.0:
                c = p["belly"] if y > cy else p["body"]
                if d > 0.85:
                    c = p["outline"]
                setp(grid, x, y, c, w, h)

    fin_x = cx - facing * int(2 * sx)
    fin_y = cy - ry - max(1, int(sy)) - (1 if fin_phase % 2 else 0)
    for i in range(max(3, int(5 * sx))):
        setp(grid, fin_x + facing * (i // 2), fin_y + i // 3, p["fin"], w, h)
        setp(grid, fin_x + facing * (i // 2) - facing, fin_y + i // 3, p["outline"], w, h)

    if turn_angle == 2:
        for i in range(max(2, int(3 * sx))):
            setp(grid, cx - int(3 * sx) - i, cy + i - 1, p["fin"], w, h)
            setp(grid, cx + int(3 * sx) + i, cy + i - 1, p["fin"], w, h)
    else:
        tail_base_x = cx - facing * rx
        spread = max(2, int(3 * sy)) + (1 if tail_phase % 2 == 0 else 0)
        bend = (1 if tail_phase in (0, 1) else -1) if tail_phase else 0
        for t in range(max(4, int(6 * sx))):
            tx = tail_base_x - facing * t
            for dy in range(-spread + t // 2, spread - t // 2 + 1):
                c = p["fin"] if abs(dy) < spread - 1 else p["outline"]
                setp(grid, tx, cy + dy + bend * (t // 2), c, w, h)

    px = cx + facing * int(2 * sx)
    py = cy + max(1, int(sy)) + (1 if fin_phase % 2 else 0)
    for i in range(max(2, int(4 * sx))):
        setp(grid, px + facing * (i % 2), py + i // 2, p["gill"], w, h)

    if turn_angle != 2:
        ex = cx + facing * (rx - max(2, int(4 * sx)))
        ey = cy - max(1, int(sy))
        setp(grid, ex, ey, p["eye_w"], w, h)
        setp(grid, ex + facing, ey, p["eye_b"], w, h)
        setp(grid, ex, ey - 1, p["outline"], w, h)
    else:
        setp(grid, cx - max(1, int(2 * sx)), cy - 1, p["eye_w"], w, h)
        setp(grid, cx - max(1, int(sx)), cy - 1, p["eye_b"], w, h)
        setp(grid, cx + max(1, int(2 * sx)), cy - 1, p["eye_w"], w, h)
        setp(grid, cx + max(1, int(sx)), cy - 1, p["eye_b"], w, h)

    if squash > 0.5:
        gx = cx + facing * int(3 * sx)
        for gy in range(cy - max(1, int(2 * sy)), cy + max(2, int(3 * sy))):
            setp(grid, gx, gy, p["gill"], w, h)


# ── Largemouth bass (大嘴黑鱸) — more detail ────────────────────────────────

BASS = {
    "olive": (78, 102, 52, 255),
    "olive_d": (48, 68, 34, 255),
    "bronze": (110, 120, 58, 255),
    "belly": (232, 228, 210, 255),
    "belly_d": (200, 196, 176, 255),
    "blotch": (36, 48, 28, 255),
    "fin": (62, 78, 48, 255),
    "fin_edge": (30, 38, 22, 255),
    "mouth": (40, 28, 28, 255),
    "jaw": (90, 70, 60, 255),
    "eye_w": (240, 238, 220, 255),
    "iris": (60, 90, 40, 255),
    "pupil": (18, 18, 16, 255),
    "outline": (22, 28, 16, 255),
    "lateral": (90, 100, 55, 255),
    "scale": (95, 115, 60, 255),
}


def draw_bass(grid, w, h, *, facing=1, tail_phase=0, fin_phase=0, body_bend=0, turn_angle=0):
    """Detailed side-view largemouth: big jaw, mottling, dual dorsal, lateral line."""
    p = BASS
    sx, sy = w / 48.0, h / 24.0
    detail = w >= 48
    rich = w >= 64
    ultra = w >= 96

    squash = 1.0
    cy_off = 0
    if turn_angle == 1:
        squash, cy_off, facing = 0.7, int(1 * sy), 1
    elif turn_angle == 2:
        squash, cy_off, facing = 0.32, int(2 * sy), 1
    elif turn_angle == 3:
        squash, cy_off, facing = 0.7, int(1 * sy), -1
    elif turn_angle == 4:
        squash, facing = 1.0, -1

    cx = int(w * 0.52 + body_bend * sx)
    cy = int(h * 0.52 + cy_off)
    rx = max(3, int(15 * sx * squash))
    ry = max(2, int(6 * sy * (1.05 if squash < 0.5 else 1.0)))

    # Body ellipse with vertical gradient + mottling
    blotches = []
    n_blot = 3 + (2 if detail else 0) + (2 if rich else 0)
    for i in range(n_blot):
        bx = cx - facing * int((-rx * 0.55 + i * rx * 0.28))
        by = cy + int(math.sin(i * 1.7 + tail_phase * 0.4) * ry * 0.35)
        br = max(1, int((2.2 + (i % 2)) * min(sx, sy)))
        blotches.append((bx, by, br))

    for y in range(h):
        for x in range(w):
            dx = (x - cx) / max(rx, 1)
            dy = (y - cy) / max(ry, 1)
            d = dx * dx + dy * dy
            if d > 1.0:
                continue
            # vertical belly → olive
            t = (y - (cy - ry)) / max(2 * ry, 1)
            if t < 0.45:
                c = blend(p["olive_d"], p["olive"], t / 0.45)
            elif t < 0.62:
                c = blend(p["olive"], p["bronze"], (t - 0.45) / 0.17)
            else:
                c = blend(p["bronze"], p["belly"], min(1.0, (t - 0.62) / 0.38))
                if t > 0.85:
                    c = blend(c, p["belly_d"], (t - 0.85) / 0.15)

            # dark lateral blotches (largemouth pattern)
            for bx, by, br in blotches:
                dd = (x - bx) ** 2 + (y - by) ** 2
                if dd <= br * br:
                    c = blend(c, p["blotch"], 0.55 if detail else 0.4)

            if rich and (x + y * 3) % max(3, int(4 * sx)) == 0 and t < 0.7 and d < 0.75:
                c = blend(c, p["scale"], 0.25)

            if d > 0.88:
                c = p["outline"]
            setp(grid, x, y, c, w, h)

    # Lateral line
    if detail and squash > 0.45:
        for i in range(-rx + 2, rx - 2):
            lx = cx + i
            ly = cy + int(math.sin(i * 0.35 + fin_phase) * (1 if rich else 0))
            dx = (lx - cx) / max(rx, 1)
            if abs(dx) < 0.92:
                setp(grid, lx, ly, p["lateral"], w, h)
                if ultra:
                    setp(grid, lx, ly + 1, blend(p["lateral"], p["olive"], 0.5), w, h)

    # Spiny dorsal (front) + soft dorsal (rear)
    dorsal_base_y = cy - ry
    for i in range(max(3, int(5 * sx))):
        dx = cx - facing * int((-2 + i * 1.2) * sx)
        tip = dorsal_base_y - max(1, int((3 + (1 if fin_phase % 2 == 0 else 0)) * sy))
        # spines
        for yy in range(tip, dorsal_base_y + 1):
            setp(grid, dx, yy, p["fin"] if yy > tip else p["fin_edge"], w, h)
            if rich:
                setp(grid, dx + facing, yy, p["fin_edge"], w, h)

    # Soft rear dorsal flap
    for i in range(max(2, int(3 * sx))):
        dx = cx - facing * int((4 + i) * sx)
        for yy in range(dorsal_base_y - max(1, int(2 * sy)), dorsal_base_y + 1):
            setp(grid, dx, yy, p["fin"], w, h)

    # Anal fin
    for i in range(max(2, int(3 * sx))):
        ax = cx - facing * int((1 + i * 0.8) * sx)
        for yy in range(cy + ry - 1, cy + ry + max(1, int(2 * sy)) + (1 if fin_phase % 2 else 0)):
            setp(grid, ax, yy, p["fin"], w, h)

    # Pectoral fin
    px = cx + facing * int(2 * sx)
    py = cy + int(sy) + (1 if fin_phase % 2 else 0)
    for i in range(max(2, int(4 * sx))):
        for j in range(max(1, int(2 * sy))):
            setp(grid, px + facing * i, py + j + i // 2, p["fin"], w, h)

    # Tail — forked-ish with bend
    if turn_angle == 2:
        for i in range(max(2, int(3 * sx))):
            setp(grid, cx - int(3 * sx) - i, cy + i - 1, p["fin"], w, h)
            setp(grid, cx + int(3 * sx) + i, cy + i - 1, p["fin"], w, h)
    else:
        tail_base = cx - facing * rx
        spread = max(2, int(4 * sy)) + (1 if tail_phase % 2 == 0 else 0)
        bend = (1 if tail_phase in (0, 1, 2) else -1) * max(1, int(sy))
        length = max(4, int(7 * sx))
        for t in range(length):
            tx = tail_base - facing * t
            # fork: upper and lower lobes
            upper = -spread + t // 3 + bend * (t // 3)
            lower = spread - t // 3 + bend * (t // 4)
            for dy in range(upper, lower + 1):
                # hollow the middle slightly for fork
                if t > length // 2 and abs(dy - bend // 2) < max(1, spread // 3 - t // 5):
                    continue
                c = p["fin"] if abs(dy) < spread - 1 else p["fin_edge"]
                setp(grid, tx, cy + dy, c, w, h)

    # Head / large mouth (signature)
    if squash > 0.4:
        snout = cx + facing * (rx - max(1, int(sx)))
        mouth_y = cy + max(1, int(sy))
        jaw_len = max(2, int((5 if detail else 3) * sx))
        # upper snout
        for i in range(jaw_len):
            setp(grid, snout + facing * i // 2, cy - max(1, int(sy)) + i // 3, p["olive_d"], w, h)
        # big open-ish jaw line
        for i in range(jaw_len):
            setp(grid, snout + facing * (i // 2), mouth_y + i // 2, p["mouth"], w, h)
            if detail:
                setp(grid, snout + facing * (i // 2), mouth_y + i // 2 - 1, p["jaw"], w, h)
            if rich and i < jaw_len - 1:
                setp(grid, snout + facing * (i // 2 + 1), mouth_y + i // 2, p["outline"], w, h)

    # Eye
    if turn_angle != 2:
        ex = cx + facing * (rx - max(3, int(5 * sx)))
        ey = cy - max(1, int(1.5 * sy))
        setp(grid, ex, ey, p["eye_w"], w, h)
        if detail:
            setp(grid, ex + facing, ey, p["iris"], w, h)
            setp(grid, ex + facing, ey + (0 if not rich else 0), p["pupil"], w, h)
            setp(grid, ex, ey - 1, p["outline"], w, h)
            if rich:
                setp(grid, ex - facing, ey, p["eye_w"], w, h)
                setp(grid, ex + facing, ey - 1, p["iris"], w, h)
        else:
            setp(grid, ex + facing, ey, p["pupil"], w, h)
    else:
        for side in (-1, 1):
            setp(grid, cx + side * max(1, int(2 * sx)), cy - 1, p["eye_w"], w, h)
            setp(grid, cx + side * max(1, int(sx)), cy - 1, p["pupil"], w, h)

    # Operculum hint
    if detail and squash > 0.5:
        ox = cx + facing * int(3 * sx)
        for gy in range(cy - max(1, int(2 * sy)), cy + max(2, int(3 * sy))):
            setp(grid, ox, gy, p["olive_d"], w, h)
            if rich:
                setp(grid, ox + facing, gy, blend(p["bronze"], p["outline"], 0.3), w, h)


def make_frames(draw_fn, w: int, h: int):
    frames = []
    for i in range(4):
        g = blank(w, h)
        draw_fn(
            g,
            w,
            h,
            facing=1,
            tail_phase=i % 4,
            fin_phase=i,
            body_bend=(1 if i % 2 == 0 else 0),
        )
        frames.append(g)

    swim_bend = [0, 1, 2, 1, 0, -1]
    for i in range(6):
        g = blank(w, h)
        draw_fn(g, w, h, facing=1, tail_phase=i, fin_phase=i, body_bend=swim_bend[i])
        frames.append(g)

    for i in range(5):
        g = blank(w, h)
        draw_fn(g, w, h, facing=1, tail_phase=i, fin_phase=i, turn_angle=i)
        frames.append(g)

    return frames


def main():
    samples = [
        ("teal", draw_teal),
        ("bass", draw_bass),
    ]
    for sample, draw_fn in samples:
        for w, h in RESOLUTIONS:
            frames = make_frames(draw_fn, w, h)
            out = os.path.join(ASSETS, sample, f"fish-{w}x{h}.png")
            write_sheet(out, frames, w, h)

    # Legacy path used by the first lab iteration
    legacy_src = os.path.join(ASSETS, "teal", "fish-48x24.png")
    legacy_dst = os.path.join(ASSETS, "fish.png")
    with open(legacy_src, "rb") as src, open(legacy_dst, "wb") as dst:
        dst.write(src.read())
    print(f"Copied legacy {legacy_dst}")


if __name__ == "__main__":
    main()
