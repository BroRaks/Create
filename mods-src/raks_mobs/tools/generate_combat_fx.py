#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""raks_mobs 독자 전투모션 3D 참격 이미지 텍스처 5종 생성기 (고해상도 알파 · 흰색+알파 → 버텍스 틴트).

  python3 mods-src/raks_mobs/tools/generate_combat_fx.py

출력: src/main/resources/assets/raks_mobs/textures/fx/
  · slash_arc.png   1024×256  휘어지는 참격 아크 리본 (가로 U=아크 진행, 세로 V=바깥 날 0 → 안쪽 꼬리 1)
  · hit_flash.png    512×512  적중 스타 플래시 (8갈래 방사 광선 + 코어)
  · shock_ring.png   512×512  확산 충격파 링 (선명한 링 + 글로우 + 방사 스트리크)
  · crit_spark.png   256×256  4각 크리티컬 스파크 (십자 장검 + 대각 짧은 가시)
  · parry_ring.png   512×512  금빛 저스트 패링 섬광 (이중 링 + 12방사 폭발 + 내부 스포크)
검수용 시트: /workspace/combat_motion_qa/fx_textures_sheet.png
"""
from __future__ import annotations

from pathlib import Path

import numpy as np
from PIL import Image

HERE = Path(__file__).resolve().parent
MOD = HERE.parent
OUT = MOD / "src/main/resources/assets/raks_mobs/textures/fx"
SHEET = Path("/workspace/combat_motion_qa/fx_textures_sheet.png")


def smoothstep(e0, e1, x):
    t = np.clip((x - e0) / max(1e-9, (e1 - e0)), 0.0, 1.0)
    return t * t * (3 - 2 * t)


def save(name, alpha, lum=None):
    a = np.clip(alpha, 0.0, 1.0)
    if lum is None:
        lum = np.ones_like(a)
    rgb = np.clip(np.stack([lum, lum, lum], -1), 0.0, 1.0)
    img = np.concatenate([rgb, a[..., None]], -1)
    im = Image.fromarray((img * 255.0 + 0.5).astype(np.uint8), "RGBA")
    OUT.mkdir(parents=True, exist_ok=True)
    im.save(OUT / name)
    print(f"{name:18s} {im.size[0]}x{im.size[1]}  alpha>0: {(a > 0.02).mean() * 100:5.1f}%  maxA={a.max():.2f}")
    return im


def gen_slash_arc():
    W, H = 1024, 256
    U = np.linspace(0.0, 1.0, W, dtype=np.float64)[None, :]
    V = np.linspace(0.0, 1.0, H, dtype=np.float64)[:, None]
    # 2026-12-24 2차 — 훨씬 굵고 고대비인 검기: 바깥 날(0.02)~안쪽(0.62)을 채우는 본체 플레이트 + 두꺼운 백색 코어
    env_u = np.sin(np.pi * U) ** 0.55
    plate = smoothstep(0.015, 0.075, V) * (1.0 - smoothstep(0.50, 0.90, V))
    core = np.exp(-((V - 0.16) / 0.085) ** 2) * 1.05
    glow = np.exp(-((V - 0.34) / 0.26) ** 2) * 0.72 * smoothstep(0.02, 0.09, V)
    streak = np.zeros((H, W), dtype=np.float64)
    for amp, freq, phase, thick, gain in [
        (0.22, 5.0, 0.30, 0.050, 0.34), (0.36, 8.0, 1.70, 0.060, 0.28),
        (0.52, 6.0, 3.10, 0.070, 0.22), (0.68, 10.0, 0.90, 0.070, 0.16),
        (0.82, 7.0, 2.20, 0.060, 0.10),
    ]:
        center = amp + 0.04 * np.sin(2 * np.pi * (freq * U + phase))
        wave = 0.55 + 0.45 * np.sin(2 * np.pi * (freq * 1.7 * U + phase * 1.3)) ** 2
        streak += gain * np.exp(-((V - center) / thick) ** 2) * wave
    fine = (0.5 + 0.5 * np.sin(2 * np.pi * (31.0 * U + 3.0 * V))) ** 6 * np.exp(-((V - 0.14) / 0.12) ** 2) * 0.18
    mask = smoothstep(0.012, 0.05, V)
    alpha = np.clip((core * 1.0 + plate * 0.86 + glow * 0.55 + streak * 0.5 + fine) * env_u * mask, 0.0, 1.0)
    lum = np.clip(0.72 + 0.28 * core + 0.10 * glow + 0.08 * streak, 0.58, 1.0)
    return save("slash_arc.png", alpha, lum)


def gen_thrust_spike():
    """찌르기 스파이크 — 가로 U(꼬리 0 → 끝 1) · 세로 V(폭 중앙 0.5). 창·단검 찌르기 궤적."""
    W, H = 512, 128
    U = np.linspace(0.0, 1.0, W, dtype=np.float64)[None, :]
    V = np.linspace(0.0, 1.0, H, dtype=np.float64)[:, None]
    # 폭 프로파일 — 꼬리에서 살짝 부풀었다가 끝으로 뾰족하게
    wprof = 0.10 + 0.90 * (U ** 0.75) * ((1.0 - U) ** 0.55) * 1.55
    wprof = np.clip(wprof, 0.05, 1.0)
    core = np.exp(-((V - 0.5) / 0.040) ** 2)
    body = np.exp(-((V - 0.5) / (0.26 * wprof)) ** 2) * (V > 0.02) * (V < 0.98)
    streak = (0.5 + 0.5 * np.sin(U * 58.0 + V * 19.0)) ** 8 * body * 0.45
    len_env = smoothstep(0.0, 0.08, U) * (1.0 - smoothstep(0.90, 1.0, U))
    tip = np.exp(-((U - 0.86) / 0.075) ** 2) * np.exp(-((V - 0.5) / 0.10) ** 2) * 0.85
    alpha = np.clip((core * 0.95 + body * 0.80 + streak + tip) * len_env, 0.0, 1.0)
    lum = np.clip(0.78 + 0.22 * core, 0.66, 1.0) * np.ones((H, W), dtype=np.float64)
    return save("thrust_spike.png", alpha, lum)


def gen_hit_flash():
    N = 512
    lin = np.linspace(-1.0, 1.0, N, dtype=np.float64)
    X, Y = np.meshgrid(lin, lin)
    R = np.hypot(X, Y)
    TH = np.arctan2(Y, X)
    core = np.exp(-(R / 0.058) ** 2) * 1.1
    halo = np.exp(-(R / 0.30) ** 2) * 0.34
    rays = np.zeros((N, N), dtype=np.float64)
    # 4 대각(십자) 강한 광선 + 4 대각선 보조 + 8 짧은 부채
    for ang, power, width, length, gain in [
        (0.0, 1.7, 0.020, 0.98, 1.0), (np.pi / 2, 1.7, 0.020, 0.98, 1.0),
        (np.pi, 1.7, 0.020, 0.98, 1.0), (3 * np.pi / 2, 1.7, 0.020, 0.98, 1.0),
        (np.pi / 4, 1.5, 0.016, 0.76, 0.62), (3 * np.pi / 4, 1.5, 0.016, 0.76, 0.62),
        (5 * np.pi / 4, 1.5, 0.016, 0.76, 0.62), (7 * np.pi / 4, 1.5, 0.016, 0.76, 0.62),
    ]:
        dth = np.abs(np.angle(np.exp(1j * (TH - ang))))
        w = width * (0.35 + 0.65 * (1 - np.clip(R / length, 0, 1)))
        along = np.clip(R / length, 0.0, 1.0)
        ray = np.exp(-(dth / np.maximum(1e-4, w)) ** 2) * (1 - along) ** power * (R < length)
        rays += gain * ray
    # 16개 짧은 미세 부채 (별가루)
    for k in range(16):
        ang = k * 2 * np.pi / 16 + 0.19635
        dth = np.abs(np.angle(np.exp(1j * (TH - ang))))
        length = 0.42 + 0.08 * ((k * 7) % 3)
        along = np.clip(R / length, 0.0, 1.0)
        w = 0.026 * (0.4 + 0.6 * (1 - along))
        rays += 0.22 * np.exp(-(dth / np.maximum(1e-4, w)) ** 2) * (1 - along) ** 2.6 * (R < length)
    alpha = np.clip(core + halo + rays * 0.95, 0.0, 1.0) * (R < 0.995)
    lum = np.clip(0.72 + 0.28 * core + 0.12 * rays, 0.6, 1.0)
    return save("hit_flash.png", alpha, lum)


def gen_shock_ring():
    N = 512
    lin = np.linspace(-1.0, 1.0, N, dtype=np.float64)
    X, Y = np.meshgrid(lin, lin)
    R = np.hypot(X, Y)
    TH = np.arctan2(Y, X)
    ring = np.exp(-((R - 0.40) / 0.018) ** 2) * 1.05
    glow = np.exp(-((R - 0.40) / 0.080) ** 2) * 0.42
    inner = np.exp(-((R - 0.30) / 0.13) ** 2) * 0.16 * (R < 0.42)
    # 방사형 스트리크 (링 바깥쪽으로 뻗는 잔결)
    ang_mod = 0.5 + 0.5 * np.sin(24.0 * TH + 0.7)
    spikes = (ang_mod ** 6) * np.exp(-((R - 0.46) / 0.10) ** 2) * 0.55
    outer_faint = np.exp(-((R - 0.58) / 0.12) ** 2) * 0.10
    alpha = np.clip(ring + glow + inner + spikes + outer_faint, 0.0, 1.0) * (R < 0.995)
    lum = np.clip(0.78 + 0.22 * ring, 0.65, 1.0)
    return save("shock_ring.png", alpha, lum)


def gen_crit_spark():
    N = 256
    lin = np.linspace(-1.0, 1.0, N, dtype=np.float64)
    X, Y = np.meshgrid(lin, lin)
    R = np.hypot(X, Y)
    core = np.exp(-(R / 0.11) ** 2) * 1.1

    def spike(a):
        along = np.abs(a)
        perp = None
        return along, perp

    # 가로·세로 장검
    h_len, v_len = 0.96, 0.96
    ah = np.clip(np.abs(X) / h_len, 0, 1)
    av = np.clip(np.abs(Y) / v_len, 0, 1)
    wh = 0.030 * (1 - ah) + 0.012
    wv = 0.030 * (1 - av) + 0.012
    horiz = np.exp(-(np.abs(Y) / wh) ** 2) * (1 - ah) ** 1.5 * (np.abs(X) < h_len)
    vert = np.exp(-(np.abs(X) / wv) ** 2) * (1 - av) ** 1.5 * (np.abs(Y) < v_len)
    # 대각 짧은 가시
    Xd = (X + Y) / np.sqrt(2.0)
    Yd = (X - Y) / np.sqrt(2.0)
    ad = np.clip(np.abs(Xd) / 0.52, 0, 1)
    wd = 0.026 * (1 - ad) + 0.010
    diag1 = np.exp(-(np.abs(Yd) / wd) ** 2) * (1 - ad) ** 1.8 * (np.abs(Xd) < 0.52)
    ad2 = np.clip(np.abs(Yd) / 0.52, 0, 1)
    wd2 = 0.026 * (1 - ad2) + 0.010
    diag2 = np.exp(-(np.abs(Xd) / wd2) ** 2) * (1 - ad2) ** 1.8 * (np.abs(Yd) < 0.52)
    alpha = np.clip(core + horiz * 1.0 + vert * 1.0 + (diag1 + diag2) * 0.55, 0.0, 1.0) * (R < 0.995)
    lum = np.clip(0.76 + 0.24 * core, 0.65, 1.0)
    return save("crit_spark.png", alpha, lum)


def gen_parry_ring():
    N = 512
    lin = np.linspace(-1.0, 1.0, N, dtype=np.float64)
    X, Y = np.meshgrid(lin, lin)
    R = np.hypot(X, Y)
    TH = np.arctan2(Y, X)
    ring1 = np.exp(-((R - 0.42) / 0.015) ** 2) * 1.10
    ring2 = np.exp(-((R - 0.34) / 0.022) ** 2) * 0.72
    glow = np.exp(-((R - 0.40) / 0.085) ** 2) * 0.36
    bursts = np.zeros((N, N), dtype=np.float64)
    for k in range(12):
        ang = k * 2 * np.pi / 12
        dth = np.abs(np.angle(np.exp(1j * (TH - ang))))
        length = 0.90 + 0.06 * (k % 2)
        along = np.clip(R / length, 0, 1)
        w = 0.034 * (0.45 + 0.55 * (1 - along)) + 0.010
        ray = np.exp(-(dth / w) ** 2) * smoothstep(0.30, 0.46, R) * (1 - smoothstep(length - 0.22, length, R))
        bursts += (1.0 if k % 2 == 0 else 0.6) * ray
    # 내부 8방향 스포크
    spokes = np.zeros((N, N), dtype=np.float64)
    for k in range(8):
        ang = k * 2 * np.pi / 8 + np.pi / 8
        dth = np.abs(np.angle(np.exp(1j * (TH - ang))))
        w = 0.055 * (0.5 + 0.5 * (1 - np.clip(R / 0.34, 0, 1))) + 0.012
        spokes += np.exp(-(dth / w) ** 2) * smoothstep(0.05, 0.12, R) * (1 - smoothstep(0.24, 0.36, R)) * 0.55
    core = np.exp(-(R / 0.07) ** 2) * 0.35
    alpha = np.clip(ring1 + ring2 + glow + bursts * 0.80 + spokes + core, 0.0, 1.0) * (R < 0.995)
    lum = np.clip(0.80 + 0.20 * np.maximum(ring1, bursts), 0.7, 1.0)
    return save("parry_ring.png", alpha, lum)


def make_sheet(images):
    W = 1600
    cell = 380
    sheet = Image.new("RGB", (W, 1180), (12, 14, 20))
    from PIL import ImageDraw
    dr = ImageDraw.Draw(sheet)
    dr.text((24, 16), "RRPG COMBAT FX TEXTURES (raks_mobs · white+alpha · vertex-tinted)", fill=(220, 225, 235))
    # 배경 그라디언트 느낌의 어두운 패널
    tints = [(255, 214, 120), (255, 120, 140), (120, 220, 255), (255, 236, 170), (255, 214, 110)]
    for i, (name, im, tint) in enumerate(images):
        tx = 24 + (i % 4) * (cell + 24)
        ty = 60 + (i // 4) * (cell + 90)
        th = cell
        cellim = Image.new("RGBA", (cell, cell), (40, 44, 58, 255))
        src = im.copy()
        ratio = min(cell / src.width, cell / src.height)
        src = src.resize((max(1, int(src.width * ratio)), max(1, int(src.height * ratio))), Image.LANCZOS)
        # 틴트 곱하기
        arr = np.asarray(src).astype(np.float32) / 255.0
        arr[..., 0] *= tint[0] / 255.0
        arr[..., 1] *= tint[1] / 255.0
        arr[..., 2] *= tint[2] / 255.0
        src = Image.fromarray((np.clip(arr, 0, 1) * 255).astype(np.uint8), "RGBA")
        cellim.alpha_composite(src, ((cell - src.width) // 2, (cell - src.height) // 2))
        sheet.paste(cellim.convert("RGB"), (tx, ty))
        dr.text((tx + 4, ty + cell + 8), f"{name}  {im.size[0]}x{im.size[1]}", fill=(210, 216, 230))
    SHEET.parent.mkdir(parents=True, exist_ok=True)
    sheet.save(SHEET)
    print("sheet ->", SHEET)


def main():
    images = [
        ("slash_arc.png", gen_slash_arc(), (255, 214, 120)),
        ("thrust_spike.png", gen_thrust_spike(), (255, 236, 170)),
        ("hit_flash.png", gen_hit_flash(), (255, 236, 170)),
        ("shock_ring.png", gen_shock_ring(), (255, 150, 120)),
        ("crit_spark.png", gen_crit_spark(), (255, 232, 140)),
        ("parry_ring.png", gen_parry_ring(), (255, 210, 90)),
    ]
    make_sheet(images)


if __name__ == "__main__" and "--trail-edge" not in __import__("sys").argv:
    main()


# ════════════════════════════════════════════════════════════════════
# 2026-12-25 — 얇고 날카로운 칼날 밀착 슬래시 리본용 텍스처 (trail_edge.png)
#   V=0(칼끝 바깥날) 아주 얇은 백열 코어 → V≈0.5 에서 투명. U(진행 방향)는 미세한 기름결.
# ════════════════════════════════════════════════════════════════════
def gen_trail_edge():
    W, Hh = 64, 64
    U = np.linspace(0.0, 1.0, W, dtype=np.float64)[None, :]
    V = np.linspace(0.0, 1.0, Hh, dtype=np.float64)[:, None]
    core = np.exp(-(V / 0.085) ** 2) * 1.00           # 바깥날 백열 코어 (매우 얇음)
    body = np.exp(-(V / 0.26) ** 2) * 0.50            # 짧은 잔상
    glow = np.exp(-(V / 0.52) ** 2) * 0.16            # 옅은 바깥 번짐
    streak = 0.86 + 0.14 * np.sin(2 * np.pi * (3.0 * U + 0.25)) * np.sin(2 * np.pi * (7.0 * V + 0.1))
    a = np.clip((core + body + glow) * streak, 0.0, 1.0)
    a = a * (1.0 - smoothstep(0.72, 1.0, V))
    lum = np.clip(0.82 + 0.18 * core, 0.0, 1.0) * np.ones_like(a)
    return save("trail_edge.png", a, lum)


if __name__ == "__main__" and "--trail-edge" in __import__("sys").argv:
    gen_trail_edge()
