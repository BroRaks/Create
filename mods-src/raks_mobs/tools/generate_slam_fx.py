#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""raks_mobs 보스 내려찍기 3D 궤적 리본 · 블록 파편 텍스처 생성기 (2026-12-25).

  python3 mods-src/raks_mobs/tools/generate_slam_fx.py

출력 (src/main/resources/assets/raks_mobs/textures/fx/):
  · fx_slam_ribbon.png   512×128  내려찍기 궤적 곡선 리본 — 바깥날(V=0) 밝은 테두리 + 깃털 홈 줄무늬 몸통
                                  · U: 꼬리(0, 위) → 리딩 엣지(1, 지면) · V: 바깥날(0) → 안쪽(1, 투명)
  · fx_debris_block.png   32×32   솟구치는 3D 바위/블록 파편 큐브 면 텍스처 (회색 돌 + 균열 + 모서리 테두리)
전부 흰색 RGB + 알파(휘도) → 렌더러가 정점 틴트로 색을 입힌다. 바닐라 파티클 0.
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
    print(f"{name:22s} {im.size[0]}x{im.size[1]}  alpha>0: {(a > 0.02).mean() * 100:5.1f}%  maxA={a.max():.2f}")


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


def gen_slam_ribbon():
    """궤적 곡선 리본 — V=0 바깥날(밝은 테두리) → V=1 안쪽(투명).

    · 바깥날(발끝/검날)에 칼같은 밝은 선(edge band)
    · 몸통은 반투명 + 깃털 홈(날개 뼈) 줄무늬: V 방향으로 홈이 몇 줄 뻗고, U 방향으로 미세한 결
    · 꼬리(U→0)는 옅어지고, 리딩 엣지(U→1)는 밝게 타오른다.
    """
    w, h = 512, 128
    u, v = grid(w, h)
    rng = np.random.default_rng(77529)
    # 바깥날 밝은 테두리 (V 0.035~0.115)
    edge = 1.0 - smoothstep(0.040, 0.125, v)
    # 몸통 — 안쪽으로 갈수록 옅어진다
    body_v = (1.0 - smoothstep(0.30, 0.985, v))
    # 깃털 홈 줄무늬: V 를 가로지르는 길 위쪽에 뻗는 dark groove + 그 옆의 밝은 살
    grooves = np.zeros_like(v)
    ridges = np.zeros_like(v)
    for vk in (0.21, 0.33, 0.45, 0.57, 0.69, 0.80, 0.90):
        dash = 0.55 + 0.45 * np.sin(u * 41.0 + vk * 173.0) * np.sin(u * 13.0 + vk * 57.0)
        dash = np.clip(dash, 0.0, 1.0)
        d = (v - vk) / 0.014
        grooves += np.exp(-d * d) * dash
        r = (v - (vk - 0.030)) / 0.011
        ridges += np.exp(-r * r) * (0.4 + 0.6 * dash)
    grooves = np.clip(grooves, 0.0, 1.0)
    ridges = np.clip(ridges, 0.0, 1.0)
    # U 방향 결(긴 섬유)
    grain = 0.80 + 0.20 * np.sin(u * 67.0 + v * 31.0) * np.sin(u * 23.0 + 1.3)
    body = (0.36 + 0.22 * ridges + 0.10 * grain) * (1.0 - 0.80 * grooves)
    # 잔물결 — 몸통 안쪽에 작은 밝은 점(포자/불빛 티끌)
    speck = (rng.random((h, w)) > 0.992).astype(np.float64)
    speck = speck * (1.0 - smoothstep(0.35, 0.95, v))
    a = edge * 1.0 + body * body_v * grain + speck * 0.55
    # 꼬리(U→0) 페이드 · 리딩 엣지(U→1) 증폭
    a *= smoothstep(0.0, 0.075, u)
    a *= 0.82 + 0.42 * smoothstep(0.74, 1.0, u)
    a = np.clip(a, 0.0, 1.0)
    a *= 1.0 - smoothstep(0.955, 1.0, v)
    lum = np.clip(0.80 + 0.20 * edge + 0.14 * smoothstep(0.82, 1.0, u) + 0.10 * ridges - 0.38 * grooves, 0.52, 1.0)
    save("fx_slam_ribbon.png", a, lum)


def gen_debris_block():
    """3D 바위/블록 파편 큐브 면 — 회색 돌 + 블록 테두리 홈 + 균열."""
    n = 32
    u, v = grid(n, n)
    rng = np.random.default_rng(77530)
    # 저주파 얼룩 + 고주파 알갱이
    blot = np.zeros((n, n))
    for k in range(1, 6):
        fx = rng.uniform(0.8, 3.2) * k
        fy = rng.uniform(0.8, 3.2) * k
        ph = rng.uniform(0, 6.28)
        blot += np.sin(u * fx * 6.283 + ph) * np.cos(v * fy * 6.283 + ph * 0.6) / k
    blot = blot / 3.0
    grain = rng.normal(0.0, 1.0, (n, n)) * 0.07
    lum = 0.68 + 0.16 * blot + grain
    # 블록 테두리(2px) — 어둡게
    x = np.minimum(u, 1.0 - u) * n
    y = np.minimum(v, 1.0 - v) * n
    edge_d = np.minimum(x, y)
    border = 1.0 - smoothstep(1.2, 2.8, edge_d)
    lum = lum * (1.0 - 0.42 * border)
    # 윗/왼쪽 모서리 하이라이트(베벨)
    hi = (1.0 - smoothstep(2.0, 4.5, edge_d)) * (1.0 - border) * 0.30
    lum += hi
    # 대각 균열 한 줄
    crack_line = np.abs((u - 0.18) * 0.9 - (v - 0.25) * 0.7) * n
    crack = 1.0 - smoothstep(0.5, 1.6, crack_line)
    crack *= smoothstep(0.05, 0.2, u) * (1.0 - smoothstep(0.78, 0.95, u))
    lum = lum * (1.0 - 0.40 * crack)
    lum = np.clip(lum, 0.18, 1.0)
    a = np.ones((n, n))
    save("fx_debris_block.png", a, lum)


if __name__ == "__main__":
    gen_slam_ribbon()
    gen_debris_block()
