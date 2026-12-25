#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""raks_mobs 사각형 격자 예고 장판 + 수직 빛기둥 + 연막 텍스처 생성기 (2026-12-25).

  python3 mods-src/raks_mobs/tools/generate_square_fx.py

출력 (src/main/resources/assets/raks_mobs/textures/fx/):
  · fx_square_frame.png  128×128  깔끔한 사각 테두리(프레임) — 이중 사각 테두리 · 사각 게이지
  · fx_square_fill.png    64×64   사각 채움(가장자리 밝고 안쪽 옅은 알파 그라데이션) — 타일 바탕 · 착탄 섬광
  · fx_beam.png           64×256  하늘→지면 수직 빛기둥(밝은 코어 + 바깥 광휘, 아래로 갈수록 강함)
  · fx_smoke.png         128×128  두툼한 연기 덩어리(도적 연막 3D 볼륨 구름)
전부 흰색 RGB + 알파(휘도) → 렌더러가 정점 틴트로 색을 입힌다.
"""
from __future__ import annotations

from pathlib import Path

import numpy as np
from PIL import Image

HERE = Path(__file__).resolve().parent
MOD = HERE.parent
OUT = MOD / "src/main/resources/assets/raks_mobs/textures/fx"


def save(name, alpha, lum=None):
    a = np.clip(alpha, 0.0, 1.0)
    if lum is None:
        lum = np.ones_like(a)
    rgb = np.clip(np.stack([lum, lum, lum], -1), 0.0, 1.0)
    img = np.concatenate([rgb, a[..., None]], -1)
    im = Image.fromarray((img * 255.0 + 0.5).astype(np.uint8), "RGBA")
    OUT.mkdir(parents=True, exist_ok=True)
    im.save(OUT / name)
    print(f"{name:20s} {im.size[0]}x{im.size[1]}  alpha>0: {(a > 0.02).mean() * 100:5.1f}%  maxA={a.max():.2f}")


def grid(w, h):
    U = np.linspace(0.0, 1.0, w, dtype=np.float64)[None, :]
    V = np.linspace(0.0, 1.0, h, dtype=np.float64)[:, None]
    return np.broadcast_to(U, (h, w)).copy(), np.broadcast_to(V, (h, w)).copy()


def smoothstep(e0, e1, x):
    e0 = np.asarray(e0, dtype=np.float64)
    e1 = np.asarray(e1, dtype=np.float64)
    x = np.asarray(x, dtype=np.float64)
    t = np.clip((x - e0) / np.maximum(1e-9, (e1 - e0)), 0.0, 1.0)
    return t * t * (3 - 2 * t)


def gen_square_frame():
    n = 128
    u, v = grid(n, n)
    x = np.abs(u * 2.0 - 1.0)     # 0 center .. 1 edge
    y = np.abs(v * 2.0 - 1.0)
    e = np.maximum(x, y)          # square radius (0..1)
    # 바깥 테두리 밴드 0.86~1.0 — 칼같이 선명 (부드러운 안티엣지 1px)
    band = smoothstep(0.845, 0.865, e) * (1.0 - smoothstep(0.985, 1.0, e))
    # 안쪽 얇은 이중 선 0.74~0.775
    thin = smoothstep(0.735, 0.750, e) * (1.0 - smoothstep(0.772, 0.787, e)) * 0.62
    # 모서리 강조
    corner = np.minimum(x, y)
    cg = smoothstep(0.80, 0.95, corner) * band * 0.35
    a = np.clip(band + thin + cg, 0.0, 1.0)
    save("fx_square_frame.png", a)


def gen_square_fill():
    n = 64
    u, v = grid(n, n)
    x = np.abs(u * 2.0 - 1.0)
    y = np.abs(v * 2.0 - 1.0)
    e = np.maximum(x, y)
    inside = 1.0 - smoothstep(0.97, 1.0, e)
    grad = 0.22 + 0.42 * e ** 3
    edge = smoothstep(0.86, 0.93, e) * (1.0 - smoothstep(0.97, 1.0, e)) * 0.40
    a = np.clip((grad + edge) * inside, 0.0, 1.0)
    save("fx_square_fill.png", a)


def gen_beam():
    w, h = 64, 256
    u, v = grid(w, h)
    cu = u - 0.5
    core = np.exp(-(cu * cu) / (2 * 0.085 ** 2))
    mid = np.exp(-(cu * cu) / (2 * 0.19 ** 2)) * 0.55
    halo = np.exp(-(cu * cu) / (2 * 0.36 ** 2)) * 0.22
    prof = np.clip(core + mid + halo, 0.0, 1.0)
    # V: 0 = 하늘 꼭대기 → 1 = 지면 착탄점
    vert = smoothstep(0.0, 0.10, v) * (0.42 + 0.58 * v ** 1.4)
    flare = smoothstep(0.90, 1.0, v) * 0.45
    a = np.clip(prof * (vert + flare), 0.0, 1.0)
    # 상단은 가장자리로 갈수록 더 투명
    a *= 1.0 - 0.55 * smoothstep(0.25, 0.0, v)
    save("fx_beam.png", a)


def gen_smoke():
    n = 128
    rng = np.random.default_rng(77123)
    u, v = grid(n, n)
    x = (u - 0.5) * 2.0
    y = (v - 0.5) * 2.0
    r = np.sqrt(x * x + y * y)
    base = np.clip(1.0 - r / 0.92, 0.0, 1.0) ** 1.35
    # 저주파 노이즈(연기 덩어리)
    noise = np.zeros_like(base)
    for k in range(1, 7):
        fx = rng.uniform(1.2, 5.0) * k
        fy = rng.uniform(1.2, 5.0) * k
        ph = rng.uniform(0, 6.28)
        noise += np.sin(x * fx + ph) * np.cos(y * fy + ph * 0.7) / k
    noise = noise / 3.2
    a = np.clip(base * (0.72 + 0.38 * noise), 0.0, 1.0)
    a *= 1.0 - smoothstep(0.80, 1.0, r)
    save("fx_smoke.png", a)


if __name__ == "__main__":
    gen_square_frame()
    gen_square_fill()
    gen_beam()
    gen_smoke()
