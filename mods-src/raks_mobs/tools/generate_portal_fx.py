#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""raks_mobs 보스 포탈 고퀄 다층 볼텍스 텍스처 생성기 (2026-12-24 대개편).

  python3 mods-src/raks_mobs/tools/generate_portal_fx.py

기존의 1장짜리 평면 소용돌이(네모 모서리 잘림 · 단층)를 대신해, 원형 알파 페이드가
적용된 5장의 레이어드 텍스처를 만든다. 렌더러(RaksFxRenderer)가 이들을 카메라 정면
빌보드 + 깊이 오프셋(패럴랙스) + 역회전으로 겹쳐 그린다.

출력 (assets/raks_mobs/textures/fx/):
  · portal_vortex.png  512×512  심연 코어 + 나선 균사체 팔 (r > 0.96 → α 0)  ← 기존 파일명 유지
  · portal_ring_runes.png 512×512  역회전 룬/균사체 링 (가운데 비움 · 바깥 α 0)
  · portal_halo.png    512×512  가장자리 빛무리(림 글로우 + 방사 섬유)
  · portal_column.png  128×256  바닥 마법진 → 볼텍스 사이를 잇는 상승 빛기둥
  · portal_mote.png     64×64   부유 포자 입자 (부드러운 발광 점)
검수 시트: /workspace/combat_motion_qa/portal_textures_sheet.png
"""
from __future__ import annotations

from pathlib import Path

import numpy as np
from PIL import Image

HERE = Path(__file__).resolve().parent
MOD = HERE.parent
OUT = MOD / "src/main/resources/assets/raks_mobs/textures/fx"
SHEET = Path("/workspace/combat_motion_qa/portal_textures_sheet.png")

TAU = np.pi * 2.0


def smoothstep(e0, e1, x):
    t = np.clip((x - e0) / (e1 - e0 + 1e-12), 0.0, 1.0)
    return t * t * (3.0 - 2.0 * t)


def lerp_rgb(c0, c1, t):
    c0 = np.asarray(c0, dtype=np.float64)
    c1 = np.asarray(c1, dtype=np.float64)
    t = np.asarray(t, dtype=np.float64)[..., None]
    return c0 * (1.0 - t) + c1 * t


def save_rgba(name, rgb, alpha):
    """rgb: (H,W,3) 0..1 · alpha: (H,W) 0..1 → RGBA PNG (흰색 패딩 없음)."""
    a = np.clip(alpha, 0.0, 1.0)
    c = np.clip(rgb, 0.0, 1.0)
    img = np.concatenate([c, a[..., None]], axis=-1)
    im = Image.fromarray((img * 255.0 + 0.5).astype(np.uint8), "RGBA")
    OUT.mkdir(parents=True, exist_ok=True)
    im.save(OUT / name)
    print("%-22s %dx%d  alpha>0.02: %5.1f%%  maxA=%.2f" % (name, im.size[0], im.size[1], (a > 0.02).mean() * 100, a.max()))
    return im


def coords(n):
    lin = (np.arange(n, dtype=np.float64) + 0.5) / n * 2.0 - 1.0
    X, Y = np.meshgrid(lin, lin)
    R = np.hypot(X, Y)
    TH = np.arctan2(Y, X)
    return X, Y, R, TH


# ────────────────────────────────────────────────────────────────────
# 1) portal_vortex.png — 심연 코어 + 나선 균사체 볼텍스
# ────────────────────────────────────────────────────────────────────
def gen_vortex():
    N = 512
    X, Y, R, TH = coords(N)

    # 원형 알파 페이드 — 반지름 0.80 부터 줄어들어 0.96 에서 완전 0 (모서리 잘림 0%)
    disc = 1.0 - smoothstep(0.80, 0.96, R)

    # 3갈래 로그 나선 팔 (안쪽으로 감기며 소용돌이)
    twist = 2.35 * np.log(R + 0.045)
    arm_phase = 3.0 * (TH + twist)
    arm = 0.5 + 0.5 * np.cos(arm_phase)
    arm_sharp = arm ** 3.2
    arm_soft = arm ** 1.4

    # 안쪽으로 빨려드는 두 번째 가는 나선 (반대 감김 · 섬유질)
    fiber_phase = 5.0 * (TH - twist * 1.35) + 0.8
    fiber = (0.5 + 0.5 * np.cos(fiber_phase)) ** 6.0

    # 심연 코어 — 가운데가 어둡고 깊게 (r < 0.34 · 넓은 어두운 구멍)
    core_mask = 1.0 - smoothstep(0.30, 0.44, R)
    # 사건의 지평선 림 — 코어 경계에서 빛나는 청록/자홍 테두리
    horizon = np.exp(-((R - 0.415) / 0.050) ** 2)
    # 특이점 — 아주 작은 중심 백색 코어
    singularity = np.exp(-(R / 0.070) ** 2)

    # 바깥 림 — 마법진처럼 밝은 테두리
    outer_rim = np.exp(-((R - 0.855) / 0.050) ** 2) * (0.72 + 0.28 * np.cos(TH * 12.0 + 0.4) ** 2)
    # 나선 팔 밝기: 바깥쪽은 청록-자홍 혼합, 코어 근처는 자홍→남보라로 가라앉음
    arm_col_t = np.clip(0.5 + 0.5 * np.cos(arm_phase * 1.0 + 0.9), 0.0, 1.0)
    cyan = np.array([0.22, 0.88, 1.00])
    magenta = np.array([1.00, 0.30, 0.86])
    violet = np.array([0.52, 0.30, 1.00])
    arm_rgb = lerp_rgb(magenta, cyan, arm_col_t)
    arm_rgb = arm_rgb * (1.0 - 0.35 * core_mask[..., None]) + violet * (0.35 * core_mask[..., None])
    fiber_rgb = lerp_rgb(cyan, np.array([0.85, 0.70, 1.00]), 0.5 + 0.5 * np.sin(TH * 3.0 + R * 9.0))

    # 알파 합성
    a_arms = arm_sharp * 0.86 + arm_soft * 0.22
    a_fiber = fiber * 0.42 * smoothstep(0.30, 0.42, R)
    a_horizon = horizon * 0.95
    a_rim = outer_rim * 0.90
    a_core = core_mask * 0.93
    a_sing = singularity * 0.95
    alpha = np.clip((a_arms + a_fiber + horizon * 0.9 + outer_rim + core_mask * 0.9) * disc, 0.0, 1.0)
    # 코어 안: 나선 팔을 눌러 어둠이 보이게 (가운데는 어두운 심연)
    alpha = np.clip(alpha * (1.0 - core_mask * 0.86) + a_core * 0.95 + a_sing * 0.85, 0.0, 1.0)
    alpha = alpha * disc + singularity * disc * 0.9
    alpha = np.clip(alpha, 0.0, 1.0)

    # 색 합성: 기본은 나선 색, 코어는 깊은 남보라(어두움), 림·지평선은 밝은 자홍/청록
    rgb = arm_rgb * np.clip(a_arms, 0, 1)[..., None]
    wsum = np.clip(a_arms, 0, 1) + 1e-6
    rgb = rgb / wsum[..., None]
    rgb = rgb * (1.0 - np.clip(a_fiber, 0, 1)[..., None] * 0.6) + fiber_rgb * np.clip(a_fiber, 0, 1)[..., None] * 0.6
    # 지평선: 밝은 자홍→백
    rgb = rgb * (1.0 - np.clip(a_horizon / (a_horizon + 0.85), 0, 1)[..., None] * 0.85) + np.array([1.0, 0.62, 0.96]) * np.clip(a_horizon / (a_horizon + 0.85), 0, 1)[..., None] * 0.85
    # 바깥 림: 청록-자홍 교차
    rim_col = lerp_rgb(magenta, cyan, 0.5 + 0.5 * np.sin(TH * 12.0 + 0.4))
    rgb = rgb * (1.0 - np.clip(a_rim / (a_rim + 0.75), 0, 1)[..., None] * 0.80) + rim_col * np.clip(a_rim / (a_rim + 0.75), 0, 1)[..., None] * 0.80
    # 심연 코어: 깊은 남보라 → 가운데로 갈수록 거의 검정
    deep = np.array([0.055, 0.018, 0.115])
    core_mix = np.clip(core_mask * 0.96, 0, 1)[..., None]
    rgb = rgb * (1.0 - core_mix) + deep * core_mix
    # 특이점: 백자색
    sing_mix = np.clip(singularity * 0.95, 0, 1)[..., None]
    rgb = rgb * (1.0 - sing_mix) + np.array([0.96, 0.90, 1.0]) * sing_mix
    # 안쪽으로 갈수록 심홍-자홍이 강해지는 오버레이
    inner_tint = smoothstep(0.16, 0.42, R) * (1.0 - smoothstep(0.55, 0.92, R))
    rgb = rgb * (1.0 - 0.22 * inner_tint[..., None]) + magenta * 0.22 * inner_tint[..., None]
    return save_rgba("portal_vortex.png", rgb, alpha)


# ────────────────────────────────────────────────────────────────────
# 2) portal_ring_runes.png — 역회전 룬/균사체 링
# ────────────────────────────────────────────────────────────────────
def gen_ring_runes():
    N = 512
    X, Y, R, TH = coords(N)
    ang = (TH + np.pi) / TAU                      # 0..1

    # 띠 마스크: 반지름 0.68..0.93, 내/외곽 부드러운 페이드
    band = smoothstep(0.66, 0.72, R) * (1.0 - smoothstep(0.90, 0.975, R))
    # 바깥으로 흩어지는 균사체 실
    tendril_r = 0.84 + 0.055 * np.sin(TH * 7.0 + 0.6) + 0.028 * np.sin(TH * 13.0 - 1.1)
    tendrils = np.exp(-((R - tendril_r) / 0.018) ** 2) * 0.55

    # 24개 룬 글리프 — 각 슬롯 3×5 픽셀 그리드에 의사난수 획
    SLOTS = 24
    GLYPH_W, GLYPH_H = 3, 5
    rng = np.random.default_rng(20261224)
    slot_glyphs = (rng.random((SLOTS, GLYPH_H, GLYPH_W)) > 0.46).astype(np.float64)
    # 각 글리프에 가로/세로 획 하나씩은 반드시 포함 (룬다운 형태)
    for k in range(SLOTS):
        slot_glyphs[k, 0, k % GLYPH_W] = 1.0
        slot_glyphs[k, GLYPH_H - 1, (k * 2) % GLYPH_W] = 1.0

    slot_f = ang * SLOTS
    slot_idx = np.floor(slot_f).astype(np.int64) % SLOTS
    local_u = slot_f - np.floor(slot_f)                  # 0..1 (원주 방향)
    # 룬 영역: 원주 방향 0.18..0.82, 반지름 0.755..0.875
    gx = np.clip((local_u - 0.18) / 0.64, 0.0, 0.9999)
    gy = np.clip((0.875 - R) / (0.875 - 0.755), 0.0, 0.9999)
    inside = (local_u > 0.18) & (local_u < 0.82) & (R > 0.755) & (R < 0.875)
    cx = (gx * GLYPH_W).astype(np.int64)
    cy = (gy * GLYPH_H).astype(np.int64)
    # 셀 내부만 채우고 셀 경계에 1px 여백 → 픽셀 룬 느낌
    fx = gx * GLYPH_W - cx
    fy = gy * GLYPH_H - cy
    cell_in = (fx > 0.16) & (fx < 0.84) & (fy > 0.16) & (fy < 0.84)
    glyph = slot_glyphs[slot_idx, cy, cx] * inside * cell_in
    # 시인성용 소프트 글로우 (룬 주변 번짐)
    glyph_glow = np.asarray(Image.fromarray((glyph * 255).astype(np.uint8), "L").filter(__import__("PIL.ImageFilter", fromlist=["GaussianBlur"]).GaussianBlur(6)), dtype=np.float64) / 255.0

    # 링 라인 (안쪽·바깥쪽 얇은 원 + 중간 점선)
    ring_in = np.exp(-((R - 0.742) / 0.012) ** 2) * 0.85
    ring_out = np.exp(-((R - 0.888) / 0.012) ** 2) * 0.85
    dots = np.exp(-((R - 0.815) / 0.020) ** 2) * (0.5 + 0.5 * np.cos(TH * SLOTS + np.pi)) ** 8 * 0.6

    a = np.clip((glyph * 1.0 + glyph_glow * 0.55 + ring_in + ring_out + dots + tendrils) * band, 0.0, 1.0)

    # 색: 룬은 백자색(≈ 청백), 링·실은 자홍/보라
    rune_col = np.array([0.88, 0.96, 1.00])
    ring_col = lerp_rgb(np.array([1.00, 0.38, 0.92]), np.array([0.58, 0.36, 1.00]), 0.5 + 0.5 * np.sin(TH * 3.0))
    g = np.clip(glyph + glyph_glow * 0.6, 0, 1)
    rgb = ring_col * (1.0 - g[..., None] * 0.9) + rune_col * (g[..., None] * 0.9)
    rgb = rgb * (1.0 - 0.55 * np.clip(tendrils * band, 0, 1)[..., None]) + np.array([0.75, 0.45, 1.00]) * 0.55 * np.clip(tendrils * band, 0, 1)[..., None]
    return save_rgba("portal_ring_runes.png", rgb, a)


# ────────────────────────────────────────────────────────────────────
# 3) portal_halo.png — 가장자리 빛무리
# ────────────────────────────────────────────────────────────────────
def gen_halo():
    N = 512
    X, Y, R, TH = coords(N)
    disc = 1.0 - smoothstep(0.86, 0.985, R)
    rim = np.exp(-((R - 0.80) / 0.055) ** 2)
    glow = np.exp(-((R - 0.78) / 0.17) ** 2) * 0.42
    # 방사형 섬유 다발 (바깥으로 뻗는 짧은 빛줄기)
    ray_mod = (0.5 + 0.5 * np.cos(TH * 28.0 + 0.7)) ** 5 * (0.55 + 0.45 * np.cos(TH * 3.0 + 1.9))
    rays = ray_mod * smoothstep(0.80, 0.86, R) * (1.0 - smoothstep(0.90, 0.975, R)) * 0.30
    # 부드러운 외곽 헤일로
    a = np.clip((rim * 0.95 + glow + rays) * disc, 0.0, 1.0)
    col_a = np.array([1.00, 0.42, 0.94])
    col_b = np.array([0.44, 0.58, 1.00])
    rgb = lerp_rgb(col_a, col_b, 0.5 + 0.5 * np.sin(TH * 5.0 + R * 4.0))
    # 밝은 림에 가까울수록 백색으로
    hot = np.clip(rim * 1.05, 0, 1)[..., None]
    rgb = rgb * (1.0 - hot * 0.55) + np.array([1.0, 0.88, 1.0]) * hot * 0.55
    return save_rgba("portal_halo.png", rgb, a)


# ────────────────────────────────────────────────────────────────────
# 4) portal_column.png — 상승 빛기둥 (가로 가우시안 · 세로 그라데이션)
# ────────────────────────────────────────────────────────────────────
def gen_column():
    W, H = 128, 256
    u = (np.arange(W, dtype=np.float64) + 0.5) / W
    v = (np.arange(H, dtype=np.float64) + 0.5) / H           # 0 = 위, 1 = 아래
    U, V = np.meshgrid(u, v)
    # 가로: 중앙 밝고 가장자리 0 (x-0.5 → ±0.5)
    prof = np.exp(-((U - 0.5) / 0.17) ** 2)
    prof += 0.35 * np.exp(-((U - 0.5) / 0.34) ** 2)
    prof *= (1.0 - smoothstep(0.36, 0.5, np.abs(U - 0.5)))
    # 세로: 아래(바닥)에서 강하고 위(볼텍스)로 갈수록 옅게, 위/아래 끝은 0
    vfade = smoothstep(0.0, 0.10, V) * (1.0 - smoothstep(0.30, 0.98, V)) ** 0.9
    # 위로 흐르는 실 가닥 (세로 줄무늬 + 물결)
    flow = 0.72 + 0.28 * np.sin(V * 26.0 + np.sin(U * 17.0) * 2.6) * np.sin(V * 11.0 - U * 13.0)
    a = np.clip(prof * vfade * (0.72 + 0.28 * flow), 0.0, 1.0)
    rgb = lerp_rgb(np.array([0.42, 0.92, 1.00]), np.array([0.98, 0.46, 0.95]), 0.5 + 0.5 * np.sin(V * 9.0 + U * 14.0))
    hot = np.clip(np.exp(-((U - 0.5) / 0.07) ** 2) * vfade, 0, 1)[..., None]
    rgb = rgb * (1.0 - hot * 0.6) + np.array([1.0, 0.95, 1.0]) * hot * 0.6
    return save_rgba("portal_column.png", rgb, a)


# ────────────────────────────────────────────────────────────────────
# 5) portal_mote.png — 부유 포자 입자 (64×64 부드러운 발광 점)
# ────────────────────────────────────────────────────────────────────
def gen_mote():
    N = 64
    X, Y, R, TH = coords(N)
    core = np.exp(-(R / 0.24) ** 2)
    halo = np.exp(-(R / 0.55) ** 2) * 0.42
    spike = (np.exp(-(np.abs(X) / 0.06) ** 2) * np.exp(-(np.abs(Y) / 0.40) ** 2)
             + np.exp(-(np.abs(Y) / 0.06) ** 2) * np.exp(-(np.abs(X) / 0.40) ** 2)) * 0.22
    a = np.clip((core + halo + spike) * (1.0 - smoothstep(0.86, 0.99, R)), 0.0, 1.0)
    rgb = np.ones((N, N, 3), dtype=np.float64)
    # 중심은 흰색, 바깥 번짐은 약간 보랏빛이 돌게 (버텍스 틴트로 최종 색 결정)
    halo_mix = np.clip(halo / (core + halo + 1e-6), 0, 1)[..., None]
    rgb = rgb * (1.0 - 0.35 * halo_mix) + np.array([0.86, 0.78, 1.0]) * 0.35 * halo_mix
    return save_rgba("portal_mote.png", rgb, a)


def make_sheet(images):
    """검수용 시트 — 어두운 배경 위에서 각 레이어를 단독으로 보여 준다."""
    from PIL import ImageDraw
    cell = 256
    pad = 22
    W = pad + len(images) * (cell + pad)
    H = cell + 82
    sheet = Image.new("RGB", (W, H), (10, 8, 18))
    dr = ImageDraw.Draw(sheet)
    dr.text((pad, 8), "raks_mobs PORTAL FX TEXTURES — multi-layer vortex (2026-12-24 redesign)", fill=(226, 214, 246))
    for i, (name, im) in enumerate(images):
        src = im.copy()
        ratio = min(cell / src.width, cell / src.height)
        src = src.resize((max(1, int(src.width * ratio)), max(1, int(src.height * ratio))), Image.LANCZOS)
        tile = Image.new("RGBA", (cell, cell), (22, 16, 38, 255))
        tile.alpha_composite(src, ((cell - src.width) // 2, (cell - src.height) // 2))
        x = pad + i * (cell + pad)
        sheet.paste(tile.convert("RGB"), (x, 36))
        dr.text((x + 2, 36 + cell + 8), "%s  %dx%d" % (name, im.width, im.height), fill=(206, 198, 226))
    SHEET.parent.mkdir(parents=True, exist_ok=True)
    sheet.save(SHEET)
    print("sheet ->", SHEET)


def main():
    images = [
        ("portal_vortex.png", gen_vortex()),
        ("portal_ring_runes.png", gen_ring_runes()),
        ("portal_halo.png", gen_halo()),
        ("portal_column.png", gen_column()),
        ("portal_mote.png", gen_mote()),
    ]
    make_sheet(images)


if __name__ == "__main__":
    main()
