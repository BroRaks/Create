#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""raks_mobs RRPG 4직업 Lv.5 스킬 전용 3D 이펙트 텍스처 9종 생성기 (2026-12-25).

  python3 mods-src/raks_mobs/tools/generate_lv5_fx.py

출력: src/main/resources/assets/raks_mobs/textures/fx/
  · lv5_snowflake.png   512×512  6각 눈꽃 결정 (서리 파동 · 얼음 창)
  · lv5_crystal.png     256×512  길쭉한 얼음/원소 결정 쐐기 (전방 결정 폭발)
  · lv5_pillar.png      256×512  수직 빛기둥 — 아래(leading) 밝고 위로 소멸 (하늘 낙하 기둥 · 오라)
  · lv5_slash_ring.png 1024×256  이음새 없는 360° 회전 참격 링 (U = 둘레, V = 바깥날 0 → 안쪽 1)
  · lv5_rune_circle.png 512×512  회전 마법진 (바깥 이중 링 + 12눈금 + 6각 성진 + 룬 문자)
  · lv5_talisman.png    256×384  빛의 부적 카드 (테두리 + 글리프)
  · lv5_fissure.png     512×128  지그재그 대지 균열 (U=0 중심 → U=1 끝)
  · lv5_ribbon.png      256×32   부드러운 리본 띠 (나선 검기 · 바람 · 덩굴)
  · lv5_arrow.png       512×128  발광 화살 (U=0 꼬리 → U=1 촉)

전부 흰색 RGB + 알파(휘도) → 렌더러가 정점 틴트로 원소 색을 입힌다.
검수용 시트: /workspace/tmp/lv5fx/lv5_textures_sheet.png
"""
from __future__ import annotations

from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

HERE = Path(__file__).resolve().parent
MOD = HERE.parent
OUT = MOD / "src/main/resources/assets/raks_mobs/textures/fx"
SHEET = Path("/workspace/tmp/lv5fx/lv5_textures_sheet.png")


def smoothstep(e0, e1, x):
    e0 = np.asarray(e0, dtype=np.float64)
    e1 = np.asarray(e1, dtype=np.float64)
    x = np.asarray(x, dtype=np.float64)
    t = np.clip((x - e0) / np.maximum(1e-9, (e1 - e0)), 0.0, 1.0)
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
    print(f"{name:22s} {im.size[0]}x{im.size[1]}  alpha>0: {(a > 0.02).mean() * 100:5.1f}%  maxA={a.max():.2f}")
    return im


def grid(w, h):
    U = np.linspace(0.0, 1.0, w, dtype=np.float64)[None, :]
    V = np.linspace(0.0, 1.0, h, dtype=np.float64)[:, None]
    return np.broadcast_to(U, (h, w)).copy(), np.broadcast_to(V, (h, w)).copy()


def poly_mask(size, pts, blur=0.0, width_scale=1):
    """PIL 폴리곤/라인 마스크를 numpy float 알파로."""
    w, h = size
    im = Image.new("L", (w, h), 0)
    d = ImageDraw.Draw(im)
    for item in pts:
        if item[0] == "poly":
            d.polygon([(x * w, y * h) for x, y in item[1]], fill=item[2])
        elif item[0] == "line":
            d.line([(x * w, y * h) for x, y in item[1]], fill=item[2], width=max(1, int(item[3] * width_scale)))
    if blur > 0:
        im = im.filter(ImageFilter.GaussianBlur(blur))
    return np.asarray(im, dtype=np.float64) / 255.0


# ── 1) 눈꽃 ──────────────────────────────────────────────────────────
def gen_snowflake():
    N = 512
    im = Image.new("L", (N, N), 0)
    d = ImageDraw.Draw(im)
    cx = cy = N * 0.5
    R = N * 0.46

    def rot(px, py, ang):
        c, s = np.cos(ang), np.sin(ang)
        return cx + px * c - py * s, cy + px * s + py * c

    for k in range(6):
        ang = k * np.pi / 3 - np.pi / 2
        # 중심 줄기 — 밑이 두껍고 끝이 뾰족
        p0 = rot(0, R * 0.07, ang)
        p1 = rot(0, R, ang)
        d.line([p0, p1], fill=255, width=int(N * 0.030))
        p0b = rot(0, R * 0.10, ang)
        p1b = rot(0, R * 0.92, ang)
        d.line([p0b, p1b], fill=130, width=int(N * 0.048))
        # 가지 3단
        for frac, blen, bw in ((0.34, 0.30, 0.022), (0.56, 0.24, 0.018), (0.76, 0.16, 0.014)):
            bx, by = rot(0, R * frac, ang)
            for side in (-1, 1):
                a2 = ang + side * np.pi / 3
                ex, ey = bx + np.sin(a2) * R * blen * 0 + R * blen * np.cos(a2), by + R * blen * np.sin(a2)
                d.line([(bx, by), (ex, ey)], fill=235, width=max(1, int(N * bw)))
                # 가지 끝 소눈금
                mx, my = bx + (ex - bx) * 0.55, by + (ey - by) * 0.55
                for side2 in (-1, 1):
                    a3 = a2 + side2 * np.pi / 3
                    d.line([(mx, my), (mx + R * blen * 0.34 * np.cos(a3), my + R * blen * 0.34 * np.sin(a3))],
                           fill=170, width=max(1, int(N * bw * 0.75)))
        # 끝 다이아몬드
        tip = rot(0, R * 1.0, ang)
        l = rot(-N * 0.022, R * 0.90, ang)
        r = rot(N * 0.022, R * 0.90, ang)
        d.polygon([tip, l, rot(0, R * 0.84, ang), r], fill=255)
    # 중심 육각 코어
    hexp = [rot(N * 0.055 * np.cos(i * np.pi / 3), N * 0.055 * np.sin(i * np.pi / 3), 0) for i in range(6)]
    d.polygon(hexp, fill=255)
    core = np.asarray(im, dtype=np.float64) / 255.0
    glow = np.asarray(Image.fromarray((core * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(N * 0.028)), dtype=np.float64) / 255.0
    U, V = grid(N, N)
    rad = np.sqrt((U - 0.5) ** 2 + (V - 0.5) ** 2) / 0.5
    edge = 1.0 - smoothstep(0.92, 1.0, rad)
    alpha = np.clip(core * 0.95 + glow * 0.55, 0.0, 1.0) * edge
    lum = np.clip(0.80 + 0.20 * core, 0.7, 1.0)
    return save("lv5_snowflake.png", alpha, lum)


# ── 2) 얼음 결정 쐐기 ────────────────────────────────────────────────
def gen_crystal():
    W, H = 256, 512
    U, V = grid(W, H)
    # 윗 꼭대기(0.025) → 어깨(0.20) → 몸통 → 아래 꼬리(0.985)
    half = np.where(V < 0.2, (V - 0.02) / 0.18 * 0.34, np.where(V < 0.86, 0.34 - 0.05 * (V - 0.2) / 0.66, 0.29 * (1.0 - (V - 0.86) / 0.14)))
    half = np.clip(half, 0.0, 0.5)
    dx = np.abs(U - 0.5)
    inside = 1.0 - smoothstep(half * 0.86, half, dx)
    rim = np.exp(-((dx - half * 0.86) / 0.022) ** 2) * (half > 0.005)
    facet = np.exp(-((U - 0.5) / 0.05) ** 2) * 0.9 + np.exp(-((np.abs(U - 0.5) - half * 0.52) / 0.035) ** 2) * 0.45
    shine = np.clip(0.55 + 0.45 * np.cos((V - 0.42) * np.pi * 2.0), 0.2, 1.0)
    fill = inside * (0.40 + 0.18 * shine)
    alpha = np.clip(fill + facet * inside * 0.55 + rim * 0.95, 0.0, 1.0)
    # 외곽 글로우
    im = Image.fromarray((alpha * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(9))
    glow = np.asarray(im, dtype=np.float64) / 255.0
    alpha = np.clip(alpha + glow * 0.42, 0.0, 1.0)
    lum = np.clip(0.74 + 0.26 * facet + 0.1 * rim, 0.7, 1.0)
    return save("lv5_crystal.png", alpha, lum)


# ── 3) 수직 빛기둥 ───────────────────────────────────────────────────
def gen_pillar():
    W, H = 256, 512
    U, V = grid(W, H)   # V=0 위(소멸) → V=1 아래(밝은 선단)
    x = (U - 0.5) * 2.0  # -1..1
    core = np.exp(-(x / 0.16) ** 2) * 1.05
    body = np.exp(-(x / 0.40) ** 2) * 0.62
    soft = np.exp(-(x / 0.78) ** 2) * 0.28
    prof = np.clip(core + body + soft, 0.0, 1.0)
    # 세로: 위로 갈수록 소멸, 맨 아래 선단은 살짝 날카롭게 밝게
    vprof = smoothstep(0.02, 0.86, V) ** 1.15
    tip = np.exp(-((V - 1.0) / 0.05) ** 2) * 0.9
    streaks = 0.90 + 0.10 * np.sin(V * 58.0 + np.sin(U * 9.0) * 0.8) ** 2
    alpha = np.clip((prof * vprof + core * tip * 0.4) * streaks, 0.0, 1.0)
    lum = np.clip(0.78 + 0.22 * core, 0.75, 1.0)
    return save("lv5_pillar.png", alpha, lum)


# ── 4) 360° 회전 참격 링 (가로 U = 둘레, 세로 V = 바깥날 0 → 안쪽 1) ──
def gen_slash_ring():
    W, H = 1024, 256
    U, V = grid(W, H)
    # 밴드 단면(V): 본체 플레이트 + 밝은 바깥날 코어 + 부드러운 글로우
    def band(vcen, vwid, sharp=0.0):
        base = np.exp(-((V - vcen) / vwid) ** 2)
        if sharp > 0:
            base = base * (1.0 + (1.0 - smoothstep(0.0, 1.0, V)) * sharp)
        return base

    plate = smoothstep(0.03, 0.10, V) * (1.0 - smoothstep(0.66, 0.96, V))
    core_hi = np.exp(-((V - 0.16) / 0.055) ** 2)
    core_mid = np.exp(-((V - 0.30) / 0.075) ** 2) * 0.8
    core_lo = np.exp(-((V - 0.48) / 0.11) ** 2) * 0.55
    glow = np.exp(-((V - 0.36) / 0.30) ** 2) * 0.40

    def streak(uc, lead, tail, peak=1.0):
        # 둘레 방향 비대칭 꼬리 — 진행 방향(uc 쪽)은 날카롭고 뒤(음의 방향)는 길게 감쇠. U 주기 랩.
        d = (U - uc) % 1.0                # 0..1, uc 에서 0
        front = np.exp(-((d - 1.0) / lead) ** 2) * (d > 0.5)     # uc 바로 앞(살짝 넘친 쪽)
        back = np.exp(-(d / tail) ** 1.35) * (d <= 0.5)          # 뒤로 길게 사라지는 꼬리
        return np.clip(front + back, 0.0, 1.0) * peak

    s1 = streak(0.66, 0.045, 0.34, 1.00)   # 메인 대참격 호 (약 1/3 바퀴)
    s2 = streak(0.18, 0.035, 0.24, 0.90)   # 반대편 파편 호
    s3 = streak(0.90, 0.030, 0.18, 0.70)   # 끝자락 가는 호
    s4 = 0.24 + 0.14 * np.sin(2 * np.pi * (U * 5.0 + 0.15))   # 은은한 상시 링(회전감)
    str_prof = np.clip(s1 + s2 * 0.85 + s3 * 0.6, 0.0, 1.0)
    fine = (0.5 + 0.5 * np.sin(2 * np.pi * (U * 37.0 + V * 2.0))) ** 5 * np.exp(-((V - 0.14) / 0.10) ** 2) * 0.22
    alpha = (s1 * (core_hi * 1.0 + plate * 0.88 + glow * 0.55)
             + s2 * (core_mid * 0.95 + plate * 0.62 + glow * 0.35)
             + s3 * (core_lo * 0.95 + plate * 0.45)
             + s4 * (plate * 0.42 + core_mid * 0.45)
             + fine * str_prof)
    alpha = np.clip(alpha, 0.0, 1.0)
    lum = np.clip(0.72 + 0.28 * core_hi + 0.10 * core_mid, 0.62, 1.0)
    return save("lv5_slash_ring.png", alpha, lum)


# ── 5) 회전 마법진 ───────────────────────────────────────────────────
def gen_rune_circle():
    N = 1024
    im = Image.new("L", (N, N), 0)
    d = ImageDraw.Draw(im)
    c = N * 0.5

    def circ(r, width, fill=255):
        d.ellipse([c - r, c - r, c + r, c + r], outline=fill, width=max(1, int(width)))

    R = N * 0.47
    circ(R, N * 0.012)
    circ(R * 0.93, N * 0.005)
    circ(R * 0.80, N * 0.009)
    circ(R * 0.60, N * 0.006)
    circ(R * 0.36, N * 0.008)
    circ(R * 0.16, N * 0.006)
    # 24눈금
    for i in range(24):
        a = i * np.pi / 12
        r0 = R * (0.86 if i % 2 == 0 else 0.885)
        r1 = R * 0.965
        d.line([(c + np.cos(a) * r0, c + np.sin(a) * r0), (c + np.cos(a) * r1, c + np.sin(a) * r1)],
               fill=255, width=max(1, int(N * (0.007 if i % 2 == 0 else 0.004))))
    # 6각 성진(두 겹 삼각형) + 8각 별
    for rot0 in (0.0, np.pi / 3):
        pts = [(c + np.cos(rot0 + i * 2 * np.pi / 3) * R * 0.80, c + np.sin(rot0 + i * 2 * np.pi / 3) * R * 0.80) for i in range(3)]
        d.line(pts + [pts[0]], fill=235, width=max(1, int(N * 0.007)))
    for rot0 in (np.pi / 8, -np.pi / 8):
        pts = [(c + np.cos(rot0 + i * 2 * np.pi / 4) * R * 0.60, c + np.sin(rot0 + i * 2 * np.pi / 4) * R * 0.60) for i in range(4)]
        d.line(pts + [pts[0]], fill=200, width=max(1, int(N * 0.0045)))
    # 룬 문자(추상 획) — 반지름 0.86~0.96 사이 12개
    rng = np.random.RandomState(7)
    for i in range(12):
        a = i * np.pi / 6 + np.pi / 12
        bx, by = c + np.cos(a) * R * 0.865, c + np.sin(a) * R * 0.865
        tx, ty = -np.sin(a), np.cos(a)
        nx, ny = np.cos(a), np.sin(a)
        h = R * 0.055
        w = R * 0.035
        segs = [((bx - tx * w, by - ty * w), (bx - tx * w, by - ty * w + nx * h * 2)),
                ((bx - tx * w, by - ty * w), (bx + tx * w, by - ty * w + nx * h * 0.4))]
        if rng.rand() > 0.4:
            segs.append(((bx + tx * w * 0.4, by + ty * w * 0.4), (bx + tx * w, by + ty * w + nx * h * 1.2)))
        if rng.rand() > 0.5:
            segs.append(((bx - tx * w * 0.6, by - ty * w * 0.6 + nx * h * 0.9), (bx + tx * w * 0.6, by + ty * w * 0.6 + nx * h * 1.5)))
        for s in segs:
            d.line([s[0], s[1]], fill=245, width=max(1, int(N * 0.005)))
    # 중심 별
    for i in range(8):
        a = i * np.pi / 4
        d.line([(c + np.cos(a) * R * 0.05, c + np.sin(a) * R * 0.05), (c + np.cos(a) * R * 0.15, c + np.sin(a) * R * 0.15)],
               fill=255, width=max(1, int(N * 0.006)))
    d.ellipse([c - R * 0.045, c - R * 0.045, c + R * 0.045, c + R * 0.045], fill=255)
    core = np.asarray(im.resize((512, 512), Image.LANCZOS), dtype=np.float64) / 255.0
    im2 = Image.fromarray((core * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(7))
    glow = np.asarray(im2, dtype=np.float64) / 255.0
    alpha = np.clip(core * 0.95 + glow * 0.5, 0.0, 1.0)
    return save("lv5_rune_circle.png", alpha)


# ── 6) 빛의 부적 카드 ────────────────────────────────────────────────
def gen_talisman():
    W, H = 256, 384
    im = Image.new("L", (W, H), 0)
    d = ImageDraw.Draw(im)
    m = 18
    d.rounded_rectangle([m, m, W - m, H - m], radius=22, outline=255, width=13)
    d.rounded_rectangle([m + 22, m + 22, W - m - 22, H - m - 22], radius=12, outline=225, width=5)
    # 글리프 — 가운데 세로줄 + 가로 획 + 작은 사각 도장
    cx = W // 2
    d.line([(cx, 82), (cx, H - 88)], fill=255, width=10)
    for yy, hw in ((116, 46), (158, 34), (206, 50), (252, 30), (284, 44)):
        d.line([(cx - hw, yy), (cx + hw, yy)], fill=240, width=8)
    d.rectangle([cx - 26, H - 130, cx + 26, H - 92], outline=250, width=7)
    d.rectangle([cx - 10, H - 118, cx + 10, H - 104], fill=245)
    core = np.asarray(im, dtype=np.float64) / 255.0
    glow = np.asarray(Image.fromarray((core * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(11)), dtype=np.float64) / 255.0
    U, V = grid(W, H)
    # 종이 내부 — 은은한 발광 바탕 + 위아래 그라데이션
    inside = (smoothstep(m * 0.9, m * 1.3, U * W) * (1 - smoothstep(W - m * 1.3, W - m * 0.9, U * W))
              * smoothstep(m * 0.9, m * 1.3, V * H) * (1 - smoothstep(H - m * 1.3, H - m * 0.9, V * H)))
    paper = inside * (0.20 + 0.14 * (1.0 - V))
    alpha = np.clip(paper + core * 0.96 + glow * 0.55, 0.0, 1.0)
    lum = np.clip(0.82 + 0.18 * core, 0.75, 1.0)
    return save("lv5_talisman.png", alpha, lum)


# ── 7) 대지 균열 ─────────────────────────────────────────────────────
def gen_fissure():
    W, H = 512, 128
    U, V = grid(W, H)
    # 중심 궤적 — 여러 사인 합성 지그재그 (U=0 에서 진폭 0 → U=1 로 갈수록 커짐)
    zig = (0.10 * np.sin(U * 23.0 + 0.7) + 0.06 * np.sin(U * 41.0 + 2.1) + 0.035 * np.sin(U * 79.0 + 0.2)) * (0.25 + 0.75 * U)
    center = 0.5 + zig
    width = 0.085 * (1.0 - U) ** 1.25 + 0.018
    dy = np.abs(V - center)
    core = np.exp(-(dy / (width * 0.42)) ** 2)
    body = (1.0 - smoothstep(width * 0.55, width, dy)) * 0.85
    # 가지 균열 — 중심에서 좌우로 뻗는 가는 선 6개
    branch = np.zeros_like(U)
    for b0, slope, blen in ((0.14, 0.30, 0.22), (0.30, -0.34, 0.20), (0.48, 0.38, 0.18),
                            (0.62, -0.30, 0.16), (0.74, 0.42, 0.14), (0.36, 0.16, 0.28)):
        t = (U - b0) / blen
        on = (t >= 0) & (t <= 1)
        ctr = 0.5 + zig + slope * np.where(on, t, 0) * (0.55 + 0.1)
        w2 = 0.028 * (1 - np.clip(t, 0, 1)) + 0.008
        branch = np.maximum(branch, np.exp(-((V - ctr) / w2) ** 2) * on * (1 - np.clip(t, 0, 1) ** 1.5) * 0.75)
    fade_u = smoothstep(0.0, 0.05, U) * (1.0 - smoothstep(0.88, 1.0, U))
    alpha = np.clip((core * 1.0 + body * 0.55 + branch * 0.85) * fade_u, 0.0, 1.0)
    lum = np.clip(0.72 + 0.28 * core, 0.65, 1.0)
    return save("lv5_fissure.png", alpha, lum)


# ── 8) 리본 띠 ───────────────────────────────────────────────────────
def gen_ribbon():
    W, H = 256, 32
    U, V = grid(W, H)
    y = (V - 0.5) * 2.0
    core = np.exp(-(y / 0.22) ** 2)
    soft = np.exp(-(y / 0.62) ** 2) * 0.55
    alpha = np.clip(core + soft, 0.0, 1.0)
    lum = np.clip(0.78 + 0.22 * core, 0.75, 1.0)
    return save("lv5_ribbon.png", alpha, lum)


# ── 9) 발광 화살 ─────────────────────────────────────────────────────
def gen_arrow():
    W, H = 512, 128
    U, V = grid(W, H)
    # 화살대 (u 0.06..0.74, v 중심)
    shaft = np.exp(-((V - 0.5) / 0.045) ** 2) * (U > 0.05) * (U < 0.76)
    shaft_glow = np.exp(-((V - 0.5) / 0.16) ** 2) * (U > 0.05) * (U < 0.80) * 0.5
    # 촉 — u 0.72..0.98 쐐기
    tip_w = np.clip((0.985 - U) / 0.26, 0.0, 1.0) * 0.30
    head = (1.0 - smoothstep(tip_w * 0.6, tip_w, np.abs(V - 0.5))) * (U > 0.72) * (U < 0.985)
    head_core = np.exp(-((V - 0.5) / 0.05) ** 2) * (U > 0.72) * (U < 0.985)
    # 깃 — u 0.04..0.22 양쪽 대각 깃
    f_u = np.clip((U - 0.04) / 0.18, 0, 1)
    f_c = 0.5 + (f_u - 0.5) * 0.55   # 꼬리→중간으로 모임
    f_band = np.exp(-((np.abs(V - 0.5) - (0.5 - np.abs(f_u - 0.5) * 0.75) * 0.55) / 0.06) ** 2) * (U > 0.04) * (U < 0.24) * 0.85
    tail_fade = smoothstep(0.02, 0.16, U)
    alpha = np.clip((shaft + shaft_glow + head * 0.95 + head_core * 0.65 + f_band) * tail_fade, 0.0, 1.0)
    glow = np.asarray(Image.fromarray((alpha * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(12)), dtype=np.float64) / 255.0
    alpha = np.clip(alpha + glow * 0.35, 0.0, 1.0)
    lum = np.clip(0.76 + 0.24 * np.maximum(shaft, head_core), 0.7, 1.0)
    return save("lv5_arrow.png", alpha, lum)


def make_sheet():
    names = ["lv5_snowflake.png", "lv5_crystal.png", "lv5_pillar.png", "lv5_slash_ring.png",
             "lv5_rune_circle.png", "lv5_talisman.png", "lv5_fissure.png", "lv5_ribbon.png", "lv5_arrow.png"]
    cell = 300
    cols = 5
    rows = (len(names) + cols - 1) // cols
    sheet = Image.new("RGB", (cols * cell, rows * (cell + 22)), (14, 14, 20))
    dr = ImageDraw.Draw(sheet)
    for i, n in enumerate(names):
        im = Image.open(OUT / n).convert("RGBA")
        im.thumbnail((cell - 12, cell - 12))
        bg = Image.new("RGBA", (cell - 8, cell - 8), (14, 14, 20, 255))
        bg.alpha_composite(im, ((cell - 8 - im.size[0]) // 2, (cell - 8 - im.size[1]) // 2))
        x, y = (i % cols) * cell, (i // cols) * (cell + 22)
        sheet.paste(bg.convert("RGB"), (x + 4, y + 4))
        dr.text((x + 8, y + cell), n, fill=(230, 230, 230))
    SHEET.parent.mkdir(parents=True, exist_ok=True)
    sheet.save(SHEET)
    print("sheet ->", SHEET)


def main():
    gen_snowflake()
    gen_crystal()
    gen_pillar()
    gen_slash_ring()
    gen_rune_circle()
    gen_talisman()
    gen_fissure()
    gen_ribbon()
    gen_arrow()
    make_sheet()


if __name__ == "__main__":
    main()
