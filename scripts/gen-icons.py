#!/usr/bin/env python3
"""Génère les icônes PWA (public/icons/*.png) sans dépendance externe.

Usage : python3 scripts/gen-icons.py
Les icônes sont volontairement géométriques : anneau de portée + chevron doré.
"""

from __future__ import annotations

import math
import os
import struct
import zlib

OUT_DIR = os.path.join(os.path.dirname(__file__), "..", "public", "icons")
SIZES = (192, 512)
SS = 2  # suréchantillonnage pour l'anticrénelage

BG_TOP = (0x18, 0x22, 0x3C)
BG_BOTTOM = (0x0B, 0x0E, 0x14)
RING = (0x4D, 0x80, 0xE6)
CHEVRON = (0xFF, 0xD7, 0x6E)
DOT = (0x63, 0xD9, 0x7B)


def mix(a, b, t):
    return tuple(round(a[i] + (b[i] - a[i]) * t) for i in range(3))


def over(dst, src, alpha):
    return tuple(round(dst[i] * (1 - alpha) + src[i] * alpha) for i in range(3))


def sample(u: float, v: float) -> tuple[int, int, int]:
    """Couleur du point (u, v) exprimé en coordonnées 0..1."""
    color = mix(BG_TOP, BG_BOTTOM, min(1.0, max(0.0, v * 1.15)))

    dx, dy = u - 0.5, v - 0.5
    dist = math.hypot(dx, dy)

    # Anneau de portée.
    ring_r, ring_w = 0.335, 0.028
    edge = abs(dist - ring_r)
    if edge < ring_w:
        color = over(color, RING, 1.0 - (edge / ring_w) ** 2)

    # Trois « ennemis » sur l'anneau.
    for angle in (math.pi * 0.62, math.pi * 0.86, math.pi * 1.1):
        px, py = 0.5 + math.cos(angle) * ring_r, 0.5 + math.sin(angle) * ring_r
        d = math.hypot(u - px, v - py)
        if d < 0.036:
            color = over(color, DOT, 1.0)

    # Chevron central (deux branches ouvertes vers le haut).
    if -0.22 < dy < 0.24:
        for sign in (-1, 1):
            # Distance au segment allant du centre-bas vers le haut-extérieur.
            ax, ay = 0.0, -0.19
            bx, by = sign * 0.19, 0.19
            vx, vy = bx - ax, by - ay
            t = max(0.0, min(1.0, ((dx - ax) * vx + (dy - ay) * vy) / (vx * vx + vy * vy)))
            d = math.hypot(dx - (ax + vx * t), dy - (ay + vy * t))
            if d < 0.05:
                color = over(color, CHEVRON, 1.0)

    return color


def render(size: int) -> bytes:
    big = size * SS
    rows = []
    inv = 1.0 / big
    for y in range(size):
        row = bytearray()
        for x in range(size):
            acc = [0, 0, 0]
            for sy in range(SS):
                for sx in range(SS):
                    c = sample((x * SS + sx + 0.5) * inv, (y * SS + sy + 0.5) * inv)
                    acc[0] += c[0]
                    acc[1] += c[1]
                    acc[2] += c[2]
            n = SS * SS
            row += bytes((acc[0] // n, acc[1] // n, acc[2] // n, 255))
        rows.append(bytes(row))
    return png(size, size, rows)


def png(width: int, height: int, rows: list[bytes]) -> bytes:
    raw = b"".join(b"\x00" + row for row in rows)

    def chunk(tag: bytes, data: bytes) -> bytes:
        return (
            struct.pack(">I", len(data))
            + tag
            + data
            + struct.pack(">I", zlib.crc32(tag + data) & 0xFFFFFFFF)
        )

    return (
        b"\x89PNG\r\n\x1a\n"
        + chunk(b"IHDR", struct.pack(">IIBBBBB", width, height, 8, 6, 0, 0, 0))
        + chunk(b"IDAT", zlib.compress(raw, 9))
        + chunk(b"IEND", b"")
    )


def main() -> None:
    os.makedirs(OUT_DIR, exist_ok=True)
    for size in SIZES:
        path = os.path.join(OUT_DIR, f"icon-{size}.png")
        with open(path, "wb") as handle:
            handle.write(render(size))
        print(f"écrit {os.path.relpath(path)} ({size}×{size})")


if __name__ == "__main__":
    main()
