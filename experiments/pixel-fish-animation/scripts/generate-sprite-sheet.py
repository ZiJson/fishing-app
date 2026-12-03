#!/usr/bin/env python3
"""Generate assets/fish.png — 15× (48×24) frames in a single row (720×24)."""
import os
import struct
import zlib

W, H = 48, 24
FRAMES = 15
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "assets", "fish.png")

TRANSP = (0, 0, 0, 0)
BODY = (46, 139, 140, 255)
BELLY = (160, 210, 200, 255)
FIN = (28, 80, 90, 255)
EYE_W = (245, 245, 245, 255)
EYE_B = (20, 20, 30, 255)
OUTLINE = (18, 40, 45, 255)
GILL = (70, 160, 155, 255)


def blank():
    return [[TRANSP for _ in range(W)] for _ in range(H)]


def setp(grid, x, y, c):
    if 0 <= x < W and 0 <= y < H:
        grid[y][x] = c


def draw_fish(grid, *, facing=1, tail_phase=0, fin_phase=0, body_bend=0, turn_angle=0):
    squash = 1.0
    cy_off = 0
    if turn_angle == 1:
        squash, cy_off, facing = 0.72, 1, 1
    elif turn_angle == 2:
        squash, cy_off, facing = 0.35, 2, 1
    elif turn_angle == 3:
        squash, cy_off, facing = 0.72, 1, -1
    elif turn_angle == 4:
        squash, facing = 1.0, -1

    cx = 24 + body_bend
    cy = 12 + cy_off
    rx = int(14 * squash) + (1 if squash < 0.5 else 0)
    ry = 5 if squash > 0.5 else 6

    for y in range(H):
        for x in range(W):
            dx = (x - cx) / max(rx, 1)
            dy = (y - cy) / ry
            if dx * dx + dy * dy <= 1.0:
                c = BELLY if y > cy else BODY
                if dx * dx + dy * dy > 0.85:
                    c = OUTLINE
                setp(grid, x, y, c)

    fin_x = cx - facing * 2
    fin_y = cy - ry - 1 - (1 if fin_phase % 2 else 0)
    for i in range(5):
        setp(grid, fin_x + facing * (i // 2), fin_y + i // 3, FIN)
        setp(grid, fin_x + facing * (i // 2) - facing, fin_y + i // 3, OUTLINE)

    tail_base_x = cx - facing * rx
    tail_y = cy
    spread = 3 + (1 if tail_phase % 2 == 0 else 0)
    bend = (1 if tail_phase in (0, 1) else -1) if tail_phase else 0
    if turn_angle == 2:
        for i in range(3):
            setp(grid, cx - 3 - i, cy + i - 1, FIN)
            setp(grid, cx + 3 + i, cy + i - 1, FIN)
    else:
        for t in range(6):
            tx = tail_base_x - facing * t
            for dy in range(-spread + t // 2, spread - t // 2 + 1):
                setp(
                    grid,
                    tx,
                    tail_y + dy + bend * (t // 2),
                    FIN if abs(dy) < spread - 1 else OUTLINE,
                )

    px = cx + facing * 2
    py = cy + 1 + (1 if fin_phase % 2 else 0)
    for i in range(4):
        setp(grid, px + facing * (i % 2), py + i // 2, GILL)

    if turn_angle != 2:
        ex = cx + facing * (rx - 4)
        ey = cy - 1
        setp(grid, ex, ey, EYE_W)
        setp(grid, ex + facing, ey, EYE_B)
        setp(grid, ex, ey - 1, OUTLINE)
    else:
        setp(grid, cx - 2, cy - 1, EYE_W)
        setp(grid, cx - 1, cy - 1, EYE_B)
        setp(grid, cx + 2, cy - 1, EYE_W)
        setp(grid, cx + 1, cy - 1, EYE_B)

    if squash > 0.5:
        gx = cx + facing * 3
        for gy in range(cy - 2, cy + 3):
            setp(grid, gx, gy, GILL)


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


def main():
    frames = []
    for i in range(4):
        g = blank()
        draw_fish(g, facing=1, tail_phase=i % 4, fin_phase=i, body_bend=(1 if i % 2 == 0 else 0))
        frames.append(g)

    swim_bend = [0, 1, 2, 1, 0, -1]
    for i in range(6):
        g = blank()
        draw_fish(g, facing=1, tail_phase=i, fin_phase=i, body_bend=swim_bend[i])
        frames.append(g)

    for i in range(5):
        g = blank()
        draw_fish(g, facing=1, tail_phase=i, fin_phase=i, turn_angle=i)
        frames.append(g)

    rows = []
    for y in range(H):
        row = []
        for f in range(FRAMES):
            row.extend(frames[f][y])
        rows.append(row)

    data = png_rgba(W * FRAMES, H, rows)
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    with open(OUT, "wb") as f:
        f.write(data)
    print(f"Wrote {OUT} ({W * FRAMES}x{H}, {len(data)} bytes)")


if __name__ == "__main__":
    main()
