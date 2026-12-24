#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""모험가 마을 자체 NPC 6인방 — GeckoLib 3D 모델(.geo.json) · 애니메이션(.animation.json) ·
역할별 텍스처(.png + _glowmask.png) · 미리보기 시트 생성기.

  python3 mods-src/raks_mobs/tools/generate_town_npc.py

출력
  src/main/resources/assets/raks_mobs/geo/entity/town_npc_<role>.geo.json
  src/main/resources/assets/raks_mobs/animations/entity/town_npc_<role>.animation.json
  src/main/resources/assets/raks_mobs/textures/entity/town_npc_<role>.png
  src/main/resources/assets/raks_mobs/textures/entity/town_npc_<role>_glowmask.png
  /workspace/downloads/모험가마을_자체NPC_6인방_미리보기.png

역할 (raks_mobs:town_npc · Role 데이터로 구분)
  weapon   무기상인  — 올리브 튜닉 · 가죽 조끼 · 등에 대검 · 허리 단검
  armor    갑옷상인  — 강철 판금 · 철 투구 · 방패 · 남청 망토
  general  잡화상인  — 초록·금빛 배낭 · 밀짚모자 · 포션병(빨강·파랑)
  smith    대장장이  — 가죽 앞치마 · 큰 망치 · 머리띠
  appraise 감정사    — 보라 로브(금장) · 돋보기 · 안경
  advance  전직관    — 크림·금장 로브 · 왕관 · 푸른 수정 지팡이 · 로열블루 망토
"""
from __future__ import annotations

import json
import math
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFont

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import generate_assets as ga  # noqa: E402
import render3d  # noqa: E402

RES = ga.RES
PREVIEW = Path("/workspace/downloads/모험가마을_자체NPC_6인방_미리보기.png")
FACE_KEYS = render3d.FACE_KEYS

C = ga.C
ramp = ga.ramp
mix = ga.mix
smoothstep = ga.smoothstep
fbm = ga.fbm
vnoise = ga.vnoise
line_dist = ga.line_dist
stable_seed = ga.stable_seed
FC = ga.FC
Cube = ga.Cube
Bone = ga.Bone
ModelDef = ga.ModelDef
Cb = ga.Cb
mirror_cube = ga.mirror_cube


# ════════════════════════════════════════════════════════════════
#  재질 스펙 문자열 — "종류|색1|색2|...|플래그"
#    큐브 role 자리에 그대로 들어가고, 페인터가 파싱해 그린다.
# ════════════════════════════════════════════════════════════════
def spec(*parts):
    return "|".join(str(p) for p in parts)


# 색 팔레트 (다크 베이지 & 세이지 올리브 판타지 RPG 톤)
CLOTH_OLIVE   = spec("cloth", "#232e19", "#3d4f2c", "#5c7441", "#8ca766", "#d8b055", "hem,stripe")
CLOTH_BEIGE   = spec("cloth", "#8a7a5c", "#b8a681", "#d6c8a6", "#efe6cb", "#7a5a2f", "cuff")
CLOTH_CREAM   = spec("cloth", "#9a8d70", "#c8bb9c", "#e6dcc0", "#fbf4e0", "#d4af37", "hem,stripe")
CLOTH_NAVY    = spec("cloth", "#1b2536", "#2d3e59", "#46618a", "#7d9cc4", "#c9a54b", "hem")
CLOTH_ROYAL   = spec("cloth", "#1d2a5c", "#2f4290", "#4e6bc4", "#9bb4f0", "#d4af37", "hem,stripe")
CLOTH_PURPLE  = spec("cloth", "#2c1d45", "#4b3270", "#6f4da0", "#a586d4", "#e2c46a", "hem,stripe")
CLOTH_GREEN   = spec("cloth", "#1f3320", "#35542f", "#4f7745", "#86ac72", "#d9b450", "hem")
CLOTH_ORANGE  = spec("cloth", "#4a2410", "#7a3d18", "#a55a25", "#d18a48", "#2a2a30", "hem")
CLOTH_APRON   = spec("leather", "#3a2a1a", "#5c4430", "#7d6045", "#a3845f", "apron")
CLOTH_DARK    = spec("cloth", "#1b1b1f", "#2d2d33", "#44444d", "#6a6a76", "#555560", "")
LEATHER       = spec("leather", "#33241a", "#5a4230", "#7d5f44", "#a88964", "stitch")
LEATHER_DARK  = spec("leather", "#1f1610", "#382a1e", "#54402d", "#786044", "stitch")
LEATHER_BELT  = spec("leather", "#241a12", "#402e1f", "#5f4630", "#876848", "buckle")
BOOT          = spec("leather", "#1d1610", "#33271b", "#4c3a29", "#6b553c", "sole")
GLOVE         = spec("leather", "#2a1e15", "#48342a", "#654a39", "#8a6a52", "stitch")
STEEL         = spec("metal", "#424e58", "#7a8b99", "#afc0cd", "#e8f2fa", "brushed,bevel,rivets")
STEEL_DARK    = spec("metal", "#262d33", "#49535c", "#6e7c87", "#9fb0bd", "brushed,bevel")
IRON          = spec("metal", "#20242a", "#3b424c", "#5a636f", "#8894a2", "bevel")
GOLD          = spec("metal", "#6b5016", "#b98f2c", "#e7c65a", "#fff0a8", "bevel")
BRASS         = spec("metal", "#5a431a", "#9c7a2e", "#d2ab50", "#f5de96", "bevel")
WOOD          = spec("wood", "#3a2817", "#63462a", "#8a653e", "#b38a5c", "")
WOOD_DARK     = spec("wood", "#241a10", "#3e2c1b", "#5a422a", "#7a5c3d", "")
SKIN          = spec("skin", "#a86e4b", "#d59a6e", "#edbb90", "#f8d9b6", "")
SKIN_SOOT     = spec("skin", "#7d4f36", "#a86e4c", "#c68d66", "#e0b28c", "soot")
HAIR_BROWN    = spec("hair", "#23160d", "#432a19", "#633e25", "#8a5c38")
HAIR_DARK     = spec("hair", "#12100e", "#241f1b", "#3c322b", "#58493e")
HAIR_WHITE    = spec("hair", "#6a655c", "#9e988c", "#c9c4b8", "#ece8dc")
BROW          = spec("brow", "#2a1c12")
MOUTH         = spec("mouth", "#5a2a24")
STRAW         = spec("straw", "#6e5624", "#a98a3c", "#d6b95e", "#f2df9a")
PAPER         = spec("paper", "#8a7b5c", "#b8a882", "#d9cba6", "#f4ecd4")
ROPE          = spec("rope", "#3f301b", "#6b5330", "#8f7447", "#b79a66")

EYE_DEFAULT   = spec("eye", "#f2ede0", "#2b2018", "#000000", "0")
EYE_EMBER     = spec("eye", "#f6e9d2", "#ff8a2a", "#ff8a2a", "0.55")
EYE_VIOLET    = spec("eye", "#f1e9fa", "#8c5ad6", "#a56bff", "0.55")
EYE_CYAN      = spec("eye", "#eef7ff", "#38c8e8", "#59e0ff", "0.65")
EYE_AMBER     = spec("eye", "#f6efd8", "#c98a2a", "#e0a53c", "0.25")

LENS_GLASS    = spec("glass", "#a9d9ea", "glow=0.22")
LENS_PURPLE   = spec("glass", "#c9b4f2", "glow=0.32")
POTION_RED    = spec("liquid", "#7a1f1f", "#c43a34", "#ef7368", "#ff5a4a", "0.45")
POTION_BLUE   = spec("liquid", "#1d3a66", "#3468b8", "#6fa8ee", "#5aa8ff", "0.45")
POTION_GREEN  = spec("liquid", "#1f4a2a", "#3d8a4c", "#71cc7e", "#6aff8a", "0.40")
CRYSTAL_CYAN  = spec("gem", "#0f4a5a", "#28a4bf", "#6fe4f4", "#d8ffff", "#5fe8ff", "0.85")
GEM_BLUE      = spec("gem", "#1a2b66", "#3156c4", "#6f94f2", "#c8dcff", "#6f94ff", "0.55")
GEM_VIOLET    = spec("gem", "#3a1a5e", "#6d3ab8", "#a678e8", "#e2ccff", "#b07aff", "0.55")
GEM_EMBER     = spec("gem", "#5a1a0e", "#b83a1c", "#f07240", "#ffd0a8", "#ff7a3a", "0.65")
GEM_GOLD      = spec("gem", "#6b4d10", "#c99a2a", "#f4d466", "#fff4bc", "#ffd86a", "0.35")


# ════════════════════════════════════════════════════════════════
#  페인터 — 종류별
# ════════════════════════════════════════════════════════════════
def paint_town(cube, face, W, H, seed):
    fc = FC(W, H, cube, face, seed)
    U, V = fc.U, fc.V
    ga_ = np.zeros_like(U)
    gc_ = np.zeros((H, W, 3), float)
    alpha = np.ones_like(U)

    def glow(mask, color, a):
        nonlocal ga_, gc_
        m = np.clip(mask * a, 0.0, 1.0)
        gc_ = np.where((m > ga_)[..., None], np.array(C(color) if isinstance(color, str) else color, float), gc_)
        ga_ = np.maximum(ga_, m)

    parts = str(cube.role).split("|")
    kind = parts[0]

    def col(i):
        return C(parts[i]) if len(parts) > i and parts[i] else None

    def flags(i=5):
        return set((parts[i] if len(parts) > i else "").split(",")) - {""}

    # ── 천 (튜닉·로브·망토) ──────────────────────────────────────
    if kind == "cloth":
        dark, base, light, hi, trim = col(1), col(2), col(3), col(4), col(5)
        fl = flags(6)
        n = fbm(U, V, 3.4, 3.4, seed + 3, 4)
        weave = vnoise(U, V, 34, 5, seed + 7)
        weave2 = vnoise(U, V, 6, 30, seed + 11)
        fold = 0.5 + 0.5 * np.sin((U * 5.0 + n * 1.1) * math.pi)
        t = 0.50 + 0.28 * (n - 0.5) * 2 + 0.10 * (weave - 0.5) + 0.06 * (weave2 - 0.5) \
            + 0.09 * (0.5 - V) + 0.08 * (fold - 0.5)
        rgb = ramp(t, [(0.0, dark), (0.45, base), (0.80, light), (1.0, hi)])
        # 세로 주름 그늘
        rgb = rgb * (1.0 - 0.14 * smoothstep(0.42, 0.9, fold) * smoothstep(0.2, 0.9, V))[..., None]
        # 금장/올리브 장식 띠
        if trim is not None:
            gold_rgb = ramp(0.55 + 0.30 * (fbm(U, V, 6, 6, seed + 19, 2) - 0.5) + 0.18 * (0.5 - V),
                            [(0, trim * 0.45), (0.45, trim * 0.85), (0.8, trim), (1.0, np.clip(trim * 1.25 + 20, 0, 255))])
            m = np.zeros_like(U)
            if "hem" in fl:
                m = np.maximum(m, smoothstep(0.80, 0.84, V) * smoothstep(0.985, 0.965, V))
                m = np.maximum(m, smoothstep(0.72, 0.735, V) * smoothstep(0.755, 0.74, V) * 0.85)
            if "stripe" in fl and face in ("north", "south"):
                stripe = smoothstep(0.065, 0.035, np.abs(U - 0.5))
                m = np.maximum(m, stripe * smoothstep(0.12, 0.18, V))
                # 장식 버튼(작은 금빛 점)
                bt = np.abs(((V * 6.0 + 0.5) % 1.0) - 0.5)
                m = np.maximum(m, smoothstep(0.09, 0.03, bt) * smoothstep(0.085, 0.03, np.abs(U - 0.5)) * 1.0)
            if "cuff" in fl:
                m = np.maximum(m, smoothstep(0.80, 0.84, V) * smoothstep(0.99, 0.96, V) * 0.9)
            rgb = mix(rgb, gold_rgb, np.clip(m, 0, 1) * 0.95)
            # 자수 반짝임
            sp = smoothstep(0.86, 0.95, vnoise(U, V, 22, 22, seed + 23)) * m
            rgb = mix(rgb, np.clip(gold_rgb * 1.25 + 20, 0, 255), sp * 0.6)
        rgb = mix(rgb, hi, smoothstep(0.10, 0.0, V) * 0.22)
        rgb *= fc.edge(None, 0.22)
        rgb = rgb * (0.95 + 0.10 * weave[..., None])
        return rgb, ga_, gc_, alpha

    # ── 가죽 (앞치마·조끼·부츠·장갑·벨트) ──────────────────────
    if kind == "leather":
        dark, base, light, hi = col(1), col(2), col(3), col(4)
        fl = flags(5)
        n = fbm(U, V, 4.5, 4.5, seed + 3, 4)
        pore = vnoise(U, V, 26, 26, seed + 9)
        crease = fbm(U, V, 2.0, 9.0, seed + 13, 3)
        t = 0.48 + 0.32 * (n - 0.5) * 2 + 0.10 * (pore - 0.5) + 0.12 * (0.5 - V) + 0.10 * (crease - 0.5)
        rgb = ramp(t, [(0.0, dark), (0.45, base), (0.80, light), (1.0, hi)])
        # 스티치(바느질 점선)
        if "stitch" in fl:
            for vv in (0.09, 0.91):
                dash = (np.sin(U * math.pi * 14) > 0.2)
                m = smoothstep(0.030, 0.012, np.abs(V - vv)) * dash
                rgb = mix(rgb, hi * 0.9 + C("#d8c090") * 0.4, m * 0.75)
        if "apron" in fl:
            # 앞치마 — 가슴끈(위쪽 두 줄) + 허리끈 + 그을음 얼룩
            if face in ("north", "south"):
                strap = np.maximum(smoothstep(0.10, 0.04, np.abs(U - 0.24)), smoothstep(0.10, 0.04, np.abs(U - 0.76)))
                rgb = mix(rgb, dark * 1.1, strap * smoothstep(0.24, 0.18, V) * 0.65)
            sm = smoothstep(0.62, 0.86, fbm(U, V, 3.2, 3.2, seed + 31, 3)) * smoothstep(0.30, 0.85, V)
            rgb = mix(rgb, C("#1c1512"), sm * 0.38)
            # 못 자국 / 탄 자국
            em = smoothstep(0.90, 0.97, vnoise(U, V, 16, 16, seed + 37))
            rgb = mix(rgb, C("#c45a20"), em * 0.4)
            glow(em, "#ff7a2a", 0.14)
        if "buckle" in fl:
            bm = smoothstep(0.26, 0.16, np.abs(U - 0.5)) * smoothstep(0.32, 0.24, np.abs(V - 0.5))
            bm = bm * (np.abs(U - 0.5) * 0.0 + 1.0)
            ring = np.maximum(smoothstep(0.13, 0.10, np.abs(U - 0.5)) - smoothstep(0.075, 0.05, np.abs(U - 0.5)),
                              smoothstep(0.15, 0.11, np.abs(V - 0.5)) - smoothstep(0.085, 0.055, np.abs(V - 0.5)))
            ring = ring * smoothstep(0.30, 0.24, np.abs(V - 0.5)) * smoothstep(0.30, 0.24, np.abs(U - 0.5))
            rgb = mix(rgb, C("#e7c65a"), np.clip(ring, 0, 1) * 0.9)
        if "sole" in fl:
            m = smoothstep(0.80, 0.84, V)
            rgb = mix(rgb, C("#15110d"), m * 0.75)
            rgb = mix(rgb, hi, smoothstep(0.075, 0.0, V) * 0.35)
        rgb *= fc.edge(None, 0.24)
        return rgb, ga_, gc_, alpha

    # ── 금속 (판금·투구·무기·장식) ──────────────────────────────
    if kind == "metal":
        dark, base, light, hi = col(1), col(2), col(3), col(4)
        fl = flags(5)
        n = fbm(U, V, 3.0, 3.0, seed + 3, 4)
        n2 = fbm(U, V, 9.0, 9.0, seed + 11, 2)
        t = 0.48 + 0.28 * (n - 0.5) * 2 + 0.14 * (n2 - 0.5)
        if "brushed" in fl:
            br = vnoise(U, V, 2.5, 30, seed + 17)
            t = t + 0.16 * (br - 0.5)
        t = t + 0.22 * (0.5 - V) + 0.08 * (0.5 - U)
        rgb = ramp(t, [(0.0, dark), (0.45, base), (0.80, light), (1.0, hi)])
        if "bevel" in fl:
            bv = 0.42
            rgb = mix(rgb, hi, smoothstep(0.09, 0.0, V) * bv * 0.9 + smoothstep(0.07, 0.0, U) * bv * 0.55)
            rgb = rgb * (1.0 - smoothstep(0.91, 1.0, V) * 0.44)[..., None]
            rgb = rgb * (1.0 - smoothstep(0.93, 1.0, U) * 0.30)[..., None]
            # 판금 이음매
            if fc.H >= 14:
                seam = smoothstep(0.026, 0.008, np.abs(V - 0.5))
                rgb = rgb * (1.0 - seam * 0.55)[..., None]
                rgb = mix(rgb, hi, smoothstep(0.06, 0.026, np.abs(V - 0.56)) * smoothstep(0.01, 0.026, np.abs(V - 0.56)) * 0.35)
        if "rivets" in fl and fc.W >= 12 and fc.H >= 10:
            for cu, cv in ((0.16, 0.14), (0.84, 0.14), (0.16, 0.86), (0.84, 0.86)):
                dist = np.sqrt(((U - cu) * fc.W) ** 2 + ((V - cv) * fc.H) ** 2)
                dot = smoothstep(1.7, 0.6, dist)
                rgb = mix(rgb, dark * 0.6, smoothstep(2.2, 1.5, dist) * 0.55)
                rgb = mix(rgb, hi, dot * 0.85)
        # 흠집
        rng = np.random.RandomState((seed + 131) & 0x7FFFFFFF)
        for _ in range(2):
            x0, y0 = rng.uniform(0.08, 0.92), rng.uniform(0.08, 0.92)
            ln = rng.uniform(0.08, 0.26)
            an = rng.uniform(-0.8, 0.8)
            d = line_dist(U, V, x0, y0, x0 + ln * math.cos(an), y0 + ln * math.sin(an) * fc.aspect, fc.aspect)
            rgb = np.where((d < 1.0 / max(10.0, fc.W))[..., None], mix(rgb, hi, 0.45), rgb)
        rgb *= fc.edge(None, 0.20)
        return rgb, ga_, gc_, alpha

    # ── 나무 (지팡이·방패·망치 자루) ─────────────────────────────
    if kind == "wood":
        dark, base, light, hi = col(1), col(2), col(3), col(4)
        n = fbm(U, V, 2.4, 6.0, seed + 3, 3)
        grain = 0.5 + 0.5 * np.sin((U * 9.0 + n * 2.4) * math.pi)
        t = 0.46 + 0.30 * (n - 0.5) * 2 + 0.20 * (grain - 0.5) + 0.14 * (0.5 - U)
        rgb = ramp(t, [(0.0, dark), (0.45, base), (0.80, light), (1.0, hi)])
        ring = smoothstep(0.78, 0.94, vnoise(U * 0.0 + 0.2, V, 3, 9, seed + 13))
        rgb = rgb * (1.0 - ring * 0.28)[..., None]
        rgb *= fc.edge(None, 0.22)
        return rgb, ga_, gc_, alpha

    # ── 피부 ────────────────────────────────────────────────────
    if kind == "skin":
        dark, base, light, hi = col(1), col(2), col(3), col(4)
        fl = flags(5)
        n = fbm(U, V, 4.0, 4.0, seed + 3, 3)
        t = 0.52 + 0.20 * (n - 0.5) * 2 + 0.18 * (0.5 - V)
        rgb = ramp(t, [(0.0, dark), (0.45, base), (0.82, light), (1.0, hi)])
        if "soot" in fl:
            sm = smoothstep(0.45, 0.80, fbm(U, V, 3.6, 3.6, seed + 17, 3)) * smoothstep(0.15, 0.75, V)
            rgb = mix(rgb, C("#241d1a"), sm * 0.42)
        rgb *= fc.edge(None, 0.20)
        return rgb, ga_, gc_, alpha

    # ── 머리카락 ────────────────────────────────────────────────
    if kind == "hair":
        dark, base, light, hi = col(1), col(2), col(3), col(4)
        n = fbm(U, V, 2.6, 2.6, seed + 3, 3)
        strand = vnoise(U, V, 26, 2.2, seed + 7)
        t = 0.46 + 0.26 * (n - 0.5) * 2 + 0.24 * (strand - 0.5) + 0.18 * (0.5 - V) + 0.10 * (0.5 - U)
        rgb = ramp(t, [(0.0, dark), (0.45, base), (0.80, light), (1.0, hi)])
        rgb *= fc.edge(None, 0.24)
        return rgb, ga_, gc_, alpha

    # ── 눈 ──────────────────────────────────────────────────────
    if kind == "eye":
        sclera, iris, glow_col, gs = col(1), col(2), C(parts[3]), float(parts[4])
        d = np.sqrt(((U - 0.5) * 1.18) ** 2 + ((V - 0.50) * 1.02) ** 2)
        rgb = np.broadcast_to(sclera, (H, W, 3)).copy()
        # 눈꺼풀 그늘
        rgb = rgb * (1.0 - 0.35 * smoothstep(0.32, 0.5, V))[..., None]
        iris_m = smoothstep(0.36, 0.28, d)
        rim = smoothstep(0.36, 0.30, d) * smoothstep(0.24, 0.30, d)
        rgb = mix(rgb, iris * 0.55, rim * 0.85)
        rgb = mix(rgb, iris, iris_m * 0.95)
        # 동공
        pup = smoothstep(0.58, 0.46, d / 0.30)
        pup = smoothstep(0.16, 0.10, d)
        rgb = mix(rgb, C("#120d0a"), pup * 0.92)
        # 하이라이트
        hl = smoothstep(0.07, 0.02, np.sqrt((U - 0.42) ** 2 * 1.5 + (V - 0.40) ** 2 * 1.5))
        rgb = mix(rgb, C("#ffffff"), hl * 0.95)
        if gs > 0:
            glow(iris_m * (1.0 - pup * 0.55), glow_col, gs)
        return rgb, ga_, gc_, alpha

    if kind == "brow":
        c = col(1)
        rgb = np.broadcast_to(c, (H, W, 3)).copy()
        n = fbm(U, V, 8, 3, seed + 3, 2)
        rgb = rgb * (0.8 + 0.4 * n[..., None])
        return rgb, ga_, gc_, alpha

    if kind == "mouth":
        c = col(1)
        rgb = np.broadcast_to(c, (H, W, 3)).copy()
        rgb = rgb * (0.85 + 0.3 * vnoise(U, V, 8, 3, seed + 3)[..., None])
        return rgb, ga_, gc_, alpha

    # ── 유리 (렌즈·안경) ────────────────────────────────────────
    if kind == "glass":
        tint = col(1)
        gs = 0.22
        fl = parts[2] if len(parts) > 2 else ""
        for kv in fl.split(","):
            if kv.startswith("glow="):
                gs = float(kv.split("=")[1])
        rgb = np.broadcast_to(tint, (H, W, 3)).copy()
        # 둥근 렌즈 그라데이션 + 비스듬한 하이라이트
        d = np.sqrt(((U - 0.5) * 1.15) ** 2 + ((V - 0.5) * 1.05) ** 2)
        rgb = mix(rgb, C("#ffffff"), smoothstep(0.5, 0.15, d) * 0.30)
        band = smoothstep(0.075, 0.025, np.abs((U + V) - 0.78))
        rgb = mix(rgb, C("#ffffff"), band * 0.55)
        rim = smoothstep(0.50, 0.46, d) * smoothstep(0.36, 0.46, d)
        rgb = mix(rgb, tint * 0.55, rim * 0.85)
        rgb *= fc.edge(None, 0.18)
        glow(np.ones_like(U) * (0.55 + 0.45 * smoothstep(0.5, 0.1, d)), tint, gs)
        return rgb, ga_, gc_, alpha

    # ── 액체 (포션병) ───────────────────────────────────────────
    if kind == "liquid":
        dark, base, light = col(1), col(2), col(3)
        glow_col, gs = parts[4], float(parts[5])
        n = fbm(U, V, 5.0, 5.0, seed + 3, 3)
        t = 0.46 + 0.32 * (n - 0.5) * 2 + 0.26 * (0.5 - V) + 0.12 * (0.5 - U)
        rgb = ramp(t, [(0.0, dark), (0.45, base), (0.82, light), (1.0, np.clip(light * 1.25 + 20, 0, 255))])
        band = smoothstep(0.07, 0.02, np.abs((U + V) - 0.84))
        rgb = mix(rgb, C("#ffffff"), band * 0.55)
        bubbles = smoothstep(0.88, 0.96, vnoise(U, V, 14, 14, seed + 9))
        rgb = mix(rgb, C("#ffffff"), bubbles * 0.35)
        rgb *= fc.edge(None, 0.18)
        glow(0.55 + 0.45 * n, glow_col, gs)
        return rgb, ga_, gc_, alpha

    # ── 보석 / 수정 ─────────────────────────────────────────────
    if kind == "gem":
        dark, base, light, hi = col(1), col(2), col(3), col(4)
        glow_col, gs = parts[5], float(parts[6])
        d = np.sqrt(((U - 0.5) * 1.1) ** 2 + ((V - 0.48) * 0.95) ** 2)
        t = 0.85 - 0.55 * d + 0.18 * (fbm(U, V, 6, 6, seed + 3, 2) - 0.5)
        rgb = ramp(t, [(0.0, dark), (0.40, base), (0.75, light), (1.0, hi)])
        # 결정 면 하이라이트
        facet = smoothstep(0.04, 0.0, np.abs((U * 2.0 + V * 2.0) % 1.0 - 0.5) - 0.25)
        rgb = mix(rgb, hi, facet * 0.30)
        hl = smoothstep(0.09, 0.02, np.sqrt((U - 0.38) ** 2 + (V - 0.34) ** 2))
        rgb = mix(rgb, C("#ffffff"), hl * 0.85)
        rgb *= fc.edge(None, 0.18)
        glow(np.ones_like(U) * (0.55 + 0.45 * smoothstep(0.55, 0.05, d)), glow_col, gs)
        return rgb, ga_, gc_, alpha

    # ── 밀짚 (잡화상인 모자) ────────────────────────────────────
    if kind == "straw":
        dark, base, light, hi = col(1), col(2), col(3), col(4)
        n = fbm(U, V, 4, 4, seed + 3, 3)
        braid = 0.5 + 0.5 * np.sin((U * 16.0 + V * 3.0 + n * 1.5) * math.pi)
        braid2 = 0.5 + 0.5 * np.sin((V * 22.0 + n * 1.2) * math.pi)
        t = 0.46 + 0.22 * (n - 0.5) * 2 + 0.18 * (braid - 0.5) + 0.12 * (braid2 - 0.5) + 0.14 * (0.5 - V)
        rgb = ramp(t, [(0.0, dark), (0.42, base), (0.80, light), (1.0, hi)])
        rgb *= fc.edge(None, 0.20)
        return rgb, ga_, gc_, alpha

    # ── 종이 (두루마리·책) ──────────────────────────────────────
    if kind == "paper":
        dark, base, light, hi = col(1), col(2), col(3), col(4)
        n = fbm(U, V, 5, 5, seed + 3, 3)
        rgb = ramp(0.5 + 0.3 * (n - 0.5) * 2 + 0.16 * (0.5 - V),
                   [(0.0, dark), (0.45, base), (0.82, light), (1.0, hi)])
        # 글줄
        for vv in (0.28, 0.42, 0.56, 0.70):
            m = smoothstep(0.028, 0.012, np.abs(V - vv)) * smoothstep(0.86, 0.78, U) * smoothstep(0.14, 0.22, U)
            rgb = mix(rgb, dark * 0.8, m * 0.55)
        rgb *= fc.edge(None, 0.22)
        return rgb, ga_, gc_, alpha

    # ── 밧줄 (끈·장식) ──────────────────────────────────────────
    if kind == "rope":
        dark, base, light, hi = col(1), col(2), col(3), col(4)
        tw = 0.5 + 0.5 * np.sin((U * 10.0 + V * 18.0) * math.pi)
        rgb = ramp(0.42 + 0.35 * tw, [(0.0, dark), (0.45, base), (0.82, light), (1.0, hi)])
        rgb *= fc.edge(None, 0.22)
        return rgb, ga_, gc_, alpha

    # ── 누락 확인용 자홍 체크 ────────────────────────────────────
    chk = ((np.floor(U * 4) + np.floor(V * 4)) % 2 == 0)
    rgb = np.where(chk[..., None], np.array([255.0, 0, 255]), np.array([0, 0, 0]))
    return rgb, ga_, gc_, alpha


def build_textures(model):
    tex = np.zeros((model.tex_h, model.tex_w, 4), dtype=np.uint8)
    glow = np.zeros((model.tex_h, model.tex_w, 4), dtype=np.uint8)
    for c in model.cubes():
        seed = stable_seed(c.role, c.origin, c.size)
        for k in FACE_KEYS:
            u, v, w, h = c.uv_rects[k]
            rgb, ga_, gc_, alpha = paint_town(c, k, w, h, seed)
            rgb = np.clip(rgb, 0, 255)
            a = np.clip(alpha, 0, 1)
            tex[v:v + h, u:u + w, :3] = (rgb + 0.5).astype(np.uint8)
            tex[v:v + h, u:u + w, 3] = (a * 255.0 + 0.5).astype(np.uint8)
            ga_ = np.clip(ga_ * a, 0, 1)
            g = glow[v:v + h, u:u + w]
            gc_c = np.clip(gc_, 0, 255)
            g[..., :3] = np.where((ga_ > 0.01)[..., None], (gc_c + 0.5).astype(np.uint8), 0)
            g[..., 3] = (ga_ * 255.0 + 0.5).astype(np.uint8)
    return tex, glow


# ════════════════════════════════════════════════════════════════
#  공용 인체 부품 — 모든 NPC 가 같은 골격(본 이름)을 공유한다
# ════════════════════════════════════════════════════════════════
def box(x0, y0, z0, x1, y1, z1, role, rot=(0, 0, 0), piv=None, tex_bias=1.0):
    return Cb((x0, y0, z0), (x1 - x0, y1 - y0, z1 - z0), role, rotation=rot, pivot=piv, tex_bias=tex_bias)


def sym_box(x0, y0, z0, x1, y1, z1, role, rot=(0, 0, 0), piv=None):
    """왼쪽(음수 X) 박스를 오른쪽 대칭으로도 돌려준다."""
    c = box(x0, y0, z0, x1, y1, z1, role, rot, piv)
    return [c, mirror_cube(c)]


def base_humanoid(p):
    """p: dict(pants, boots, tunic, sleeve, cuff, hand, belt, neck=SKIN, ...)"""
    pants = p.get("pants", CLOTH_DARK)
    boots = p.get("boots", BOOT)
    tunic = p["tunic"]
    sleeve = p.get("sleeve", tunic)
    cuff = p.get("cuff", sleeve)
    hand = p.get("hand", GLOVE)
    belt = p.get("belt", LEATHER_BELT)
    skin = p.get("skin", SKIN)
    boots_h = p.get("boots_h", 3.0)

    leg_l = [
        box(-3.45, boots_h - 0.4, -2.05, -0.25, 9.2, 2.05, pants),
        box(-3.65, 0.0, -2.30, -0.05, boots_h, 2.45, boots),
        box(-3.50, boots_h - 0.15, -2.35, -0.20, boots_h + 0.55, 2.35, boots),
    ]
    leg_r = [mirror_cube(c) for c in leg_l]

    body = [
        box(-4.35, 8.9, -2.35, 4.35, 11.3, 2.35, belt),          # 골반/벨트
        box(-4.55, 11.1, -2.55, 4.55, 20.3, 2.55, tunic),        # 몸통
        box(-1.35, 20.0, -1.35, 1.35, 21.5, 1.35, skin),         # 목
    ]
    # 어깨선 하이라이트 장식 (숄더 트림)
    body += [
        box(-4.75, 19.1, -2.75, 4.75, 20.35, 2.75, p.get("shoulder", tunic)),
    ]

    head = [
        box(-3.80, 21.3, -3.30, 3.80, 28.75, 3.30, skin),        # 머리
        # 눈 · 눈썹 · 코 · 입
        box(-2.60, 25.25, -3.58, -1.20, 26.45, -3.26, p.get("eye", EYE_DEFAULT)),
        box(1.20, 25.25, -3.58, 2.60, 26.45, -3.26, p.get("eye", EYE_DEFAULT)),
        box(-2.72, 26.55, -3.62, -1.14, 27.02, -3.28, p.get("brow", BROW)),
        box(1.14, 26.55, -3.62, 2.72, 27.02, -3.28, p.get("brow", BROW)),
        box(-0.40, 24.05, -3.78, 0.40, 25.15, -3.24, skin),
        box(-0.85, 22.75, -3.56, 0.85, 23.16, -3.28, MOUTH),
    ]
    # 기본 머리카락 (뒤·옆·윗면) — 모자/투구가 덮지 않는 부분
    hair = p.get("hair", HAIR_BROWN)
    head += [
        box(-3.95, 28.15, -3.45, 3.95, 29.05, 3.45, hair),
        box(-3.95, 22.4, 3.00, 3.95, 28.7, 3.75, hair),
        box(-4.15, 23.4, -2.7, -3.70, 28.4, 3.4, hair),
        box(3.70, 23.4, -2.7, 4.15, 28.4, 3.4, hair),
        box(-3.95, 27.35, -3.75, 3.95, 28.45, -2.6, hair),       # 앞머리
    ]

    arm_l = [
        box(-7.40, 11.2, -1.85, -4.35, 20.1, 1.85, sleeve),      # 소매
        box(-7.60, 11.0, -2.05, -4.25, 12.35, 2.05, cuff),       # 소맷부리
        box(-7.25, 9.55, -1.75, -4.55, 11.35, 1.85, hand),       # 손
    ]
    arm_r = [mirror_cube(c) for c in arm_l]

    return {"body": body, "head": head, "arm_l": arm_l, "arm_r": arm_r, "leg_l": leg_l, "leg_r": leg_r}


def assemble(key, display_name, palette, extra_bones, subtitle, palette_from_extra=True):
    """공용 인체 + 역할별 추가 큐브/본 → ModelDef."""
    p = palette
    h = base_humanoid(p)
    body = h["body"] + extra_bones.get("body", [])
    head = h["head"] + extra_bones.get("head", [])
    arm_l = h["arm_l"] + extra_bones.get("arm_l", [])
    arm_r = h["arm_r"] + extra_bones.get("arm_r", [])
    leg_l = h["leg_l"] + extra_bones.get("leg_l", [])
    leg_r = h["leg_r"] + extra_bones.get("leg_r", [])

    bones = [
        Bone("body", pivot=(0, 10, 0), cubes=body),
        Bone("head", pivot=(0, 21.4, 0), parent="body", cubes=head),
        Bone("armLeft", pivot=(-5.9, 19.6, 0), parent="body", cubes=arm_l),
        Bone("armRight", pivot=(5.9, 19.6, 0), parent="body", cubes=arm_r),
        Bone("legLeft", pivot=(-1.85, 9.2, 0), parent="body", cubes=leg_l),
        Bone("legRight", pivot=(1.85, 9.2, 0), parent="body", cubes=leg_r),
    ]
    for b in extra_bones.get("bones", []):
        bones.append(b)

    bone_names = [b.name for b in bones]
    model = ModelDef(f"town_npc_{key}", 256, 256, bones, display_name, (0.62, 1.95),
                     idle_anim(bone_names), density_max=4.0, subtitle=subtitle)
    model.role_key = key
    return model


def idle_anim(bone_names):
    """제자리 호흡·시선·소매 흔들림. 존재하는 본만 키프레임을 넣는다 (GeckoLib 누락 본 오류 방지)."""
    b = {}
    if "body" in bone_names:
        b["body"] = {"position": {"0.0": [0, 0, 0], "1.5": [0, 0.32, 0], "3.0": [0, 0, 0]}}
    if "head" in bone_names:
        b["head"] = {"rotation": {"0.0": [0, 0, 0], "0.75": [1.4, 5.0, 0], "1.5": [-0.6, 0, 0],
                                  "2.25": [1.0, -5.0, 0], "3.0": [0, 0, 0]}}
    if "armLeft" in bone_names:
        b["armLeft"] = {"rotation": {"0.0": [0, 0, 2.0], "1.5": [1.8, 0, 4.0], "3.0": [0, 0, 2.0]}}
    if "armRight" in bone_names:
        b["armRight"] = {"rotation": {"0.0": [0, 0, -2.0], "1.5": [1.8, 0, -4.0], "3.0": [0, 0, -2.0]}}
    if "cape" in bone_names:
        b["cape"] = {"rotation": {"0.0": [1.5, 0, 0], "1.5": [3.2, 0, 1.2], "3.0": [1.5, 0, 0]}}
    if "propBack" in bone_names:
        b["propBack"] = {"rotation": {"0.0": [0, 0, 0], "1.5": [0.8, 0, 0.5], "3.0": [0, 0, 0]}}
    if "propHandR" in bone_names:
        b["propHandR"] = {"rotation": {"0.0": [0, 0, 0], "1.5": [1.2, 0, 0.8], "3.0": [0, 0, 0]}}
    if "propHandL" in bone_names:
        b["propHandL"] = {"rotation": {"0.0": [0, 0, 0], "1.5": [1.0, 0, -0.8], "3.0": [0, 0, 0]}}
    if "hat" in bone_names:
        b["hat"] = {"rotation": {"0.0": [0, 0, 0], "1.5": [1.0, 0, 0], "3.0": [0, 0, 0]}}
    return {"idle": {"loop": True, "animation_length": 3.0, "bones": b}}


# ════════════════════════════════════════════════════════════════
#  1. 무기상인 (weapon)
# ════════════════════════════════════════════════════════════════
def model_weapon():
    pal = {
        "tunic": CLOTH_OLIVE, "sleeve": CLOTH_BEIGE, "cuff": LEATHER,
        "pants": CLOTH_DARK, "boots": BOOT, "hand": GLOVE,
        "belt": LEATHER_BELT, "hair": HAIR_BROWN, "eye": EYE_AMBER,
        "shoulder": LEATHER,
    }
    body = [
        # 가죽 조끼(앞·뒤 판) + 가슴 버클
        box(-4.65, 11.3, -2.75, 4.65, 19.0, -2.42, LEATHER),
        box(-4.65, 11.3, 2.42, 4.65, 19.0, 2.75, LEATHER),
        box(-0.9, 14.6, -2.92, 0.9, 15.5, -2.62, BRASS),
        # 벨트 주머니 · 코인 파우치
        box(-5.0, 9.4, -2.6, -3.3, 11.3, -1.6, LEATHER),
        box(3.2, 9.4, -2.6, 4.9, 11.2, -1.5, LEATHER),
        box(-1.0, 9.6, -2.85, 1.0, 10.9, -2.3, GOLD),
        # 어깨 가죽 스트랩
        box(-5.0, 19.2, -2.85, -3.4, 20.5, 2.7, LEATHER),
        box(3.4, 19.2, -2.85, 5.0, 20.5, 2.7, LEATHER),
    ]
    head = [
        # 갈색 가죽 머리띠 + 깃털 장식
        box(-4.1, 26.7, -3.85, 4.1, 27.65, 3.7, LEATHER),
        box(2.6, 27.5, -3.6, 4.4, 29.6, -2.4, CLOTH_BEIGE, rot=(0, 0, -18), piv=(3.2, 27.6, -3.0)),
        box(-0.6, 27.55, -3.95, 0.6, 28.35, -3.55, BRASS),
    ]
    # 등에 멘 대검 (propBack) — 칼날이 오른쪽 어깨 위로 비스듬히 솟는다
    prop_back = [
        box(-1.0, 12.5, 2.95, 0.9, 31.6, 3.6, STEEL, rot=(0, 0, 22), piv=(0, 15.5, 3.2)),
        box(-1.1, 31.5, 2.9, 1.0, 33.6, 3.65, STEEL, rot=(0, 0, 22), piv=(0, 15.5, 3.2)),
        box(-0.35, 13.0, 2.92, 0.25, 31.2, 3.68, IRON, rot=(0, 0, 22), piv=(0, 15.5, 3.2)),
        box(-3.0, 14.5, 2.85, 3.0, 15.5, 3.68, GOLD, rot=(0, 0, 22), piv=(0, 15.5, 3.2)),
        box(-0.75, 10.9, 2.95, 0.65, 14.6, 3.6, LEATHER_DARK, rot=(0, 0, 22), piv=(0, 15.5, 3.2)),
        box(-1.2, 9.9, 2.9, 1.1, 11.1, 3.66, GOLD, rot=(0, 0, 22), piv=(0, 15.5, 3.2)),
        box(-0.55, 10.2, 2.8, 0.45, 10.75, 3.75, GEM_BLUE, rot=(0, 0, 22), piv=(0, 15.5, 3.2)),
        # 가죽 칼집 (허리 뒤쪽 짧은 단검 1자루)
        box(-3.9, 11.0, 2.75, -2.6, 16.4, 3.5, LEATHER_DARK, rot=(0, 0, -28), piv=(-3.2, 12.0, 3.1)),
        box(-3.2, 16.1, 2.7, -1.7, 16.9, 3.56, BRASS, rot=(0, 0, -28), piv=(-3.2, 12.0, 3.1)),
    ]
    bones = [Bone("propBack", pivot=(0, 15.0, 3.2), parent="body", cubes=prop_back)]
    return assemble("weapon", "무기상인", pal,
                    {"body": body, "head": head, "bones": bones},
                    "올리브 튜닉 · 가죽 조끼 · 등에 대검 · 허리 단검 / 무기 상점")


# ════════════════════════════════════════════════════════════════
#  2. 갑옷상인 (armor)
# ════════════════════════════════════════════════════════════════
def model_armor():
    pal = {
        "tunic": CLOTH_NAVY, "sleeve": STEEL, "cuff": STEEL_DARK,
        "pants": CLOTH_DARK, "boots": STEEL_DARK, "hand": GLOVE,
        "belt": LEATHER_BELT, "hair": HAIR_DARK, "eye": EYE_DEFAULT,
        "shoulder": STEEL,
    }
    body = [
        # 강철 흉갑 (앞·뒤 판 + 배 판)
        box(-4.9, 11.8, -2.95, 4.9, 19.6, -2.5, STEEL),
        box(-4.9, 11.8, 2.5, 4.9, 19.6, 2.95, STEEL),
        box(-4.35, 12.0, -3.15, 4.35, 14.2, -2.85, STEEL),
        # 가슴 문장 (남청 바탕 + 금장 방패 문양)
        box(-1.7, 15.2, -3.12, 1.7, 18.6, -2.82, CLOTH_NAVY),
        box(-0.45, 16.1, -3.28, 0.45, 17.85, -3.02, GOLD),
        box(-1.05, 16.65, -3.28, 1.05, 17.3, -3.02, GOLD),
        # 허리 판금 · 허벅지 가리개
        box(-4.7, 9.0, -2.7, 4.7, 11.5, 2.7, STEEL_DARK),
        box(-4.6, 8.6, -2.65, -0.2, 10.2, -2.2, STEEL),
        box(0.2, 8.6, -2.65, 4.6, 10.2, -2.2, STEEL),
        # 어깨 판금 (큰 견갑)
        box(-8.2, 18.6, -2.85, -4.3, 21.5, 2.85, STEEL),
        box(4.3, 18.6, -2.85, 8.2, 21.5, 2.85, STEEL),
        box(-8.45, 18.2, -3.05, -4.6, 19.2, 3.05, GOLD),
        box(4.6, 18.2, -3.05, 8.45, 19.2, 3.05, GOLD),
    ]
    head = [
        # 철 투구 (얼굴 위를 덮는 반투구 + 바이저 틈 + 금장 볏)
        box(-4.15, 26.0, -3.65, 4.15, 29.35, 3.65, STEEL),
        box(-3.6, 24.8, -3.95, 3.6, 26.4, -2.75, STEEL),
        box(-3.3, 25.9, -4.02, 3.3, 26.45, -3.55, IRON),          # 바이저 틈(어두운 슬릿)
        box(-0.4, 25.9, -4.12, 0.4, 29.5, -3.45, GOLD),           # 코 가드
        box(-0.75, 29.3, -0.85, 0.75, 30.4, 3.6, GOLD),           # 볏(크레스트)
        box(-4.35, 27.2, -3.85, -3.9, 28.4, 3.85, BRASS),
        box(3.9, 27.2, -3.85, 4.35, 28.4, 3.85, BRASS),
        # 턱 가리개
        box(-2.6, 22.0, -3.75, 2.6, 24.0, -2.9, STEEL_DARK),
    ]
    # 왼팔 방패 (propHandL) — 나무 바탕 + 강철 테 + 금장 보스
    shield = [
        box(-9.9, 11.2, -2.4, -8.5, 21.4, 2.4, WOOD_DARK),        # 방패 판(세로로 세움, 팔 바깥쪽)
        box(-10.15, 11.0, -2.65, -9.7, 21.6, 2.65, STEEL),        # 강철 테두리
        box(-10.35, 15.2, -1.5, -9.95, 17.4, 1.5, GOLD),          # 보스
        box(-10.3, 15.8, -0.6, -9.9, 16.8, 0.6, GEM_BLUE),
        box(-10.0, 11.2, -0.45, -9.6, 21.4, 0.45, STEEL_DARK),    # 세로 철띠
    ]
    cape = [
        box(-4.6, 9.2, 2.75, 4.6, 20.8, 3.35, CLOTH_NAVY),
        box(-4.4, 7.8, 2.85, 4.4, 9.4, 3.4, CLOTH_NAVY),
    ]
    bones = [
        Bone("propHandL", pivot=(-8.9, 15.5, 0), parent="armLeft", cubes=shield),
        Bone("cape", pivot=(0, 20.4, 2.9), parent="body", cubes=cape),
    ]
    return assemble("armor", "갑옷상인", pal,
                    {"body": body, "head": head, "bones": bones},
                    "강철 판금 · 철 투구 · 방패 · 남청 망토 / 갑옷 상점")


# ════════════════════════════════════════════════════════════════
#  3. 잡화상인 (general)
# ════════════════════════════════════════════════════════════════
def model_general():
    pal = {
        "tunic": CLOTH_GREEN, "sleeve": CLOTH_BEIGE, "cuff": LEATHER,
        "pants": LEATHER_DARK, "boots": BOOT, "hand": GLOVE,
        "belt": LEATHER_BELT, "hair": HAIR_BROWN, "eye": EYE_DEFAULT,
        "shoulder": LEATHER,
    }
    body = [
        # 조끼 (베이지 셔츠 위 초록 조끼) + 금장 단추
        box(-4.7, 11.5, -2.8, 4.7, 19.4, -2.45, CLOTH_GREEN),
        box(-4.7, 11.5, 2.45, 4.7, 19.4, 2.8, CLOTH_GREEN),
        box(-0.55, 13.0, -2.96, 0.55, 13.9, -2.7, GOLD),
        box(-0.55, 15.2, -2.96, 0.55, 16.1, -2.7, GOLD),
        box(-0.55, 17.4, -2.96, 0.55, 18.3, -2.7, GOLD),
        # 허리 가방 · 코인 주머니
        box(3.0, 9.3, -2.95, 4.9, 11.4, -1.6, LEATHER),
        box(3.25, 9.6, -3.12, 4.6, 10.2, -2.9, GOLD),
        box(-5.0, 9.4, -2.85, -3.4, 11.2, -1.6, LEATHER),
        # 허리끈에 매단 포션병 2개 (앞쪽에서도 보이게)
        box(-5.45, 8.25, -3.1, -4.3, 10.9, -2.0, LENS_GLASS),
        box(-5.35, 8.6, -3.25, -4.4, 10.55, -2.1, POTION_RED),
        box(-5.15, 10.85, -2.85, -4.6, 11.55, -2.3, WOOD_DARK),
        box(4.3, 8.25, -3.1, 5.45, 10.9, -2.0, LENS_GLASS),
        box(4.4, 8.6, -3.25, 5.35, 10.55, -2.1, POTION_BLUE),
        box(4.6, 10.85, -2.85, 5.15, 11.55, -2.3, WOOD_DARK),
    ]
    head = [
        # 밀짚모자 (넓은 챙 + 원뿔형 크라운 + 금빛 띠)
        box(-5.6, 27.7, -5.2, 5.6, 28.5, 5.2, STRAW),
        box(-3.9, 28.4, -3.7, 3.9, 30.3, 3.7, STRAW),
        box(-2.9, 30.2, -2.7, 2.9, 31.3, 2.7, STRAW),
        box(-3.95, 28.45, -3.72, 3.95, 29.25, 3.72, GOLD),
        box(-1.0, 28.7, -3.95, 1.0, 29.6, -3.55, GEM_EMBER),
        # 밀짚모자 아래 갈색 머리카락
        box(-4.05, 24.0, 2.7, 4.05, 27.9, 3.85, HAIR_BROWN),
    ]
    # 큰 배낭 (propBack) — 초록 천 배낭 + 금빛 버클 + 포션병 2개
    pack = [
        box(-4.4, 11.2, 2.75, 4.4, 20.6, 6.4, CLOTH_GREEN),
        box(-4.7, 20.4, 2.9, 4.7, 21.8, 6.5, CLOTH_BEIGE),        # 윗 덮개
        box(-4.75, 12.6, 4.0, -3.5, 19.0, 5.3, LEATHER),          # 옆 주머니 L
        box(3.5, 12.6, 4.0, 4.75, 19.0, 5.3, LEATHER),            # 옆 주머니 R
        box(-0.8, 15.0, 6.45, 0.8, 16.8, 6.85, GOLD),             # 금장 버클
        box(-4.0, 15.1, 6.4, -2.6, 16.7, 6.75, GOLD),
        box(2.6, 15.1, 6.4, 4.0, 16.7, 6.75, GOLD),
        # 매달린 포션병 (빨강·파랑)
        box(-4.2, 9.6, 5.0, -3.0, 12.4, 6.1, LENS_GLASS),
        box(-4.05, 10.0, 5.1, -3.15, 12.0, 6.2, POTION_RED),
        box(-3.85, 12.3, 5.25, -3.35, 13.0, 5.85, WOOD_DARK),
        box(3.0, 9.6, 5.0, 4.2, 12.4, 6.1, LENS_GLASS),
        box(3.15, 10.0, 5.1, 4.05, 12.0, 6.2, POTION_BLUE),
        box(3.35, 12.3, 5.25, 3.85, 13.0, 5.85, WOOD_DARK),
        # 등배낭 어깨끈
        box(-4.9, 18.4, -2.9, -3.6, 19.7, 2.8, LEATHER),
        box(3.6, 18.4, -2.9, 4.9, 19.7, 2.8, LEATHER),
    ]
    bones = [Bone("propBack", pivot=(0, 15.5, 3.0), parent="body", cubes=pack)]
    return assemble("general", "잡화상인", pal,
                    {"body": body, "head": head, "bones": bones},
                    "초록·금빛 배낭 · 밀짚모자 · 포션과 초기화권 4종 / 잡화 상점")


# ════════════════════════════════════════════════════════════════
#  4. 대장장이 (smith)
# ════════════════════════════════════════════════════════════════
def model_smith():
    pal = {
        "tunic": CLOTH_ORANGE, "sleeve": CLOTH_ORANGE, "cuff": LEATHER_DARK,
        "pants": LEATHER_DARK, "boots": IRON, "hand": GLOVE,
        "belt": LEATHER_BELT, "hair": HAIR_DARK, "eye": EYE_EMBER,
        "shoulder": LEATHER, "skin": SKIN_SOOT,
    }
    body = [
        # 두꺼운 가죽 앞치마 (가슴부터 무릎까지) + 허리끈 + 가슴끈
        box(-4.2, 6.4, -3.1, 4.2, 19.4, -2.6, CLOTH_APRON),
        box(-4.6, 18.2, -3.2, -3.2, 20.4, 2.8, LEATHER),          # 어깨끈 L
        box(3.2, 18.2, -3.2, 4.6, 20.4, 2.8, LEATHER),            # 어깨끈 R
        box(-4.9, 10.6, -3.3, 4.9, 12.3, 2.8, LEATHER_DARK),      # 허리끈
        # 앞치마 주머니 (집게·쇠조각)
        box(1.2, 12.9, -3.4, 3.6, 14.8, -3.05, LEATHER),
        box(-1.9, 13.1, -3.42, -0.4, 14.4, -3.05, IRON),
        # 팔 — 소매를 걷어 올린 듯한 두꺼운 팔(피부)
        box(-7.9, 17.2, -2.2, -4.4, 20.1, 2.2, LEATHER),          # 어깨 소매
        box(-4.4, 19.3, -2.75, -3.2, 20.9, 2.75, STEEL_DARK),     # 멜빵 버클
        box(3.2, 19.3, -2.75, 4.4, 20.9, 2.75, STEEL_DARK),
    ]
    # 맨팔은 base 의 arm 소매 위를 덮는 피부 판으로 표현 (arm_l/arm_r 추가)
    arm_l_extra = [
        box(-7.75, 12.4, -2.1, -4.4, 17.4, 2.1, SKIN_SOOT),
        box(-8.0, 14.4, -2.3, -4.3, 15.6, 2.3, LEATHER_DARK),     # 팔토시
        box(-7.5, 19.8, -2.4, -4.4, 21.1, 2.4, LEATHER),          # 어깨 가죽
    ]
    arm_r_extra = [mirror_cube(c) for c in arm_l_extra]

    head = [
        # 머리띠 (붉은 천) + 검게 그을린 얼굴의 콧수염·구렛나루
        box(-4.05, 26.4, -3.85, 4.05, 27.5, 3.75, cloth_bandana()),
        box(-4.05, 22.2, -3.55, 4.05, 24.3, 3.75, HAIR_DARK),     # 수염
        box(-2.9, 22.9, -3.78, 2.9, 25.0, -3.35, HAIR_DARK),      # 수염 앞쪽
        box(-4.2, 24.2, -3.3, -3.55, 27.2, 1.8, HAIR_DARK),
        box(3.55, 24.2, -3.3, 4.2, 27.2, 1.8, HAIR_DARK),
        box(-1.2, 23.4, -3.9, 1.2, 24.4, -3.55, HAIR_DARK),       # 콧수염
        # 머리띠 매듭
        box(3.9, 26.6, 2.6, 5.0, 28.3, 3.8, cloth_bandana(), rot=(0, 0, -16), piv=(4.1, 27.4, 3.2)),
    ]
    # 오른손 큰 망치 (propHandR) — 나무 자루 + 강철 망치머리 + 가죽 손잡이
    hammer = [
        box(5.15, 2.0, -0.75, 6.65, 20.4, 0.75, WOOD),            # 자루(세로, 오른손 위치 x≈5.9)
        box(2.6, 18.2, -2.05, 9.2, 22.6, 2.05, IRON),             # 망치 머리
        box(2.15, 17.9, -2.3, 3.55, 22.9, 2.3, STEEL),            # 머리 왼쪽 면
        box(8.25, 17.9, -2.3, 9.65, 22.9, 2.3, STEEL),            # 머리 오른쪽 면
        box(3.55, 18.7, -2.2, 8.25, 22.1, -1.82, STEEL),          # 앞 장식 판
        box(3.55, 18.7, 1.82, 8.25, 22.1, 2.2, STEEL),            # 뒤 장식 판
        box(4.85, 22.4, -1.15, 6.95, 23.5, 1.15, GOLD),           # 꼭대기 금장
        box(5.0, 8.6, -0.95, 6.8, 12.2, 0.95, LEATHER_DARK),      # 가죽 손잡이
        box(4.95, 1.4, -0.95, 6.85, 2.6, 0.95, GOLD),             # 자루 끝 금장
    ]
    bones = [Bone("propHandR", pivot=(6.2, 10.3, 0), parent="armRight", cubes=hammer)]
    extra = {"body": body, "head": head, "arm_l": arm_l_extra, "arm_r": arm_r_extra, "bones": bones}
    return assemble("smith", "대장장이", pal, extra,
                    "가죽 앞치마 · 붉은 머리띠 · 큰 망치 / [강화] · [각인] 대화 카드")


def cloth_bandana():
    return spec("cloth", "#5a1c15", "#8a2c20", "#b8402e", "#de6a4c", "#e2c46a", "hem")


# ════════════════════════════════════════════════════════════════
#  5. 감정사 (appraise)
# ════════════════════════════════════════════════════════════════
def model_appraise():
    pal = {
        "tunic": CLOTH_PURPLE, "sleeve": CLOTH_PURPLE, "cuff": GOLD,
        "pants": CLOTH_PURPLE, "boots": LEATHER_DARK, "hand": SKIN,
        "belt": GOLD, "hair": HAIR_WHITE, "eye": EYE_VIOLET,
        "shoulder": CLOTH_PURPLE,
    }
    body = [
        # 보라 로브 아래자락 (무릎 아래까지) + 금장 세로 띠 + 금장 허리띠
        box(-5.0, 3.4, -2.9, 5.0, 10.2, 2.9, CLOTH_PURPLE),
        box(-4.6, 3.0, -3.05, 4.6, 4.2, 3.05, GOLD),
        box(-4.5, 11.0, -2.85, 4.5, 12.5, 2.85, GOLD),
        box(-1.1, 11.15, -3.05, 1.1, 12.35, -2.8, GEM_VIOLET),
        # 가슴 금장 장식 (에펠형 자수)
        box(-0.7, 13.6, -2.78, 0.7, 18.6, -2.55, GOLD),
        box(-1.6, 15.4, -2.78, 1.6, 16.5, -2.55, GOLD),
        # 로브 소매 넓은 소맷부리
        box(-8.05, 11.0, -2.3, -4.3, 13.0, 2.3, CLOTH_PURPLE),
        box(-8.25, 11.1, -2.5, -4.1, 11.85, 2.5, GOLD),
        box(4.1, 11.1, -2.5, 8.25, 11.85, 2.5, GOLD),
    ]
    head = [
        # 보라 두건/학사모 (금장 띠 + 보랏빛 보석)
        box(-4.35, 27.4, -3.85, 4.35, 29.4, 3.85, CLOTH_PURPLE),
        box(-5.2, 29.3, -4.6, 5.2, 30.2, 4.6, CLOTH_PURPLE),      # 넓은 모자 윗판
        box(-5.4, 29.9, -4.8, 5.4, 30.55, 4.8, GOLD),
        box(-4.4, 27.5, -3.95, 4.4, 28.35, 3.95, GOLD),
        box(-0.75, 28.0, -4.2, 0.75, 29.4, -3.8, GEM_VIOLET),
        # 두건 옆 천 (귀 가리개)
        box(-4.55, 23.4, -2.4, -3.95, 27.6, 2.4, CLOTH_PURPLE),
        box(3.95, 23.4, -2.4, 4.55, 27.6, 2.4, CLOTH_PURPLE),
        # 금장 안경 (테두리 + 렌즈 2개)
        box(-2.85, 25.15, -3.85, -1.05, 25.55, -3.58, GOLD),
        box(-2.85, 26.2, -3.85, -1.05, 26.6, -3.58, GOLD),
        box(-2.85, 25.15, -3.85, -2.55, 26.6, -3.58, GOLD),
        box(-1.35, 25.15, -3.85, -1.05, 26.6, -3.58, GOLD),
        box(-1.1, 25.8, -3.82, 1.1, 26.1, -3.62, GOLD),
        box(1.05, 25.15, -3.85, 2.85, 25.55, -3.58, GOLD),
        box(1.05, 26.2, -3.85, 2.85, 26.6, -3.58, GOLD),
        box(1.05, 25.15, -3.85, 1.35, 26.6, -3.58, GOLD),
        box(2.55, 25.15, -3.85, 2.85, 26.6, -3.58, GOLD),
    ]
    # 오른손 돋보기 (propHandR) — 금 테 + 보랏빛 렌즈 + 금 자루
    mag = [
        # 오른손(x≈5.9) 앞으로 든 돋보기 — 금 테 사각 링 + 보랏빛 렌즈
        box(4.20, 16.10, -2.95, 7.60, 16.55, -2.35, GOLD),
        box(4.20, 13.05, -2.95, 7.60, 13.50, -2.35, GOLD),
        box(4.20, 13.50, -2.95, 4.65, 16.10, -2.35, GOLD),
        box(7.15, 13.50, -2.95, 7.60, 16.10, -2.35, GOLD),
        box(4.65, 13.50, -2.82, 7.15, 16.10, -2.50, LENS_PURPLE),
        box(5.55, 10.0, -2.90, 6.25, 13.05, -2.30, GOLD),
        box(5.35, 9.35, -3.00, 6.45, 10.30, -2.20, GEM_VIOLET),
    ]
    # 왼손(x≈-5.9)에 든 두꺼운 서적 (감정 대장)
    book = [
        box(-7.50, 8.20, -1.60, -4.60, 12.70, 0.80, CLOTH_PURPLE),
        box(-7.30, 8.35, -1.78, -4.80, 12.55, -1.60, PAPER),
        box(-7.62, 10.15, -1.85, -4.48, 11.15, 0.90, GOLD),
        box(-6.45, 10.72, -1.98, -5.65, 11.42, -1.82, GEM_VIOLET),
    ]
    cape = [
        box(-4.9, 6.0, 2.75, 4.9, 20.6, 3.35, CLOTH_PURPLE),
        box(-4.5, 5.0, 2.85, 4.5, 6.2, 3.4, GOLD),
    ]
    bones = [
        Bone("propHandR", pivot=(6.2, 10.3, 0), parent="armRight", cubes=mag),
        Bone("propHandL", pivot=(-6.2, 10.3, 0), parent="armLeft", cubes=book),
        Bone("cape", pivot=(0, 20.4, 2.9), parent="body", cubes=cape),
    ]
    return assemble("appraise", "감정사", pal,
                    {"body": body, "head": head, "bones": bones},
                    "보라 로브(금장) · 두건 · 돋보기 · 금장 안경 / 감정 창")


# ════════════════════════════════════════════════════════════════
#  6. 전직관 (advance)
# ════════════════════════════════════════════════════════════════
def model_advance():
    pal = {
        "tunic": CLOTH_CREAM, "sleeve": CLOTH_CREAM, "cuff": GOLD,
        "pants": CLOTH_ROYAL, "boots": GOLD, "hand": SKIN,
        "belt": GOLD, "hair": HAIR_WHITE, "eye": EYE_CYAN,
        "shoulder": GOLD,
    }
    body = [
        # 크림·금장 예복 로브 아래자락 (발목까지)
        box(-5.1, 1.2, -3.0, 5.1, 10.2, 3.0, CLOTH_CREAM),
        box(-4.7, 0.9, -3.15, 4.7, 2.2, 3.15, GOLD),
        box(-4.7, 8.9, -3.1, 4.7, 10.4, 3.1, CLOTH_ROYAL),
        box(-4.9, 10.0, -3.05, 4.9, 11.4, 3.05, GOLD),
        box(-1.1, 10.15, -3.3, 1.1, 11.25, -3.0, GEM_BLUE),
        # 로열블루 견장 어깨 망토(짧은 망토) + 금장 테두리
        box(-5.6, 17.6, -2.9, 5.6, 20.6, 2.9, CLOTH_ROYAL),
        box(-5.9, 17.2, -3.1, -4.1, 18.3, 3.1, GOLD),
        box(4.1, 17.2, -3.1, 5.9, 18.3, 3.1, GOLD),
        box(-1.3, 13.0, -2.82, 1.3, 18.0, -2.56, GOLD),
        box(-2.0, 15.0, -2.82, 2.0, 16.2, -2.56, GOLD),
        # 소맷부리
        box(-8.0, 11.0, -2.25, -4.3, 12.8, 2.25, CLOTH_CREAM),
        box(-8.25, 11.05, -2.5, -4.1, 11.85, 2.5, GOLD),
        box(4.1, 11.05, -2.5, 8.25, 11.85, 2.5, GOLD),
    ]
    head = [
        # 높은 금관(티아라) — 5개 뾰족 장식 + 푸른 보석
        box(-4.2, 28.1, -3.7, 4.2, 29.5, 3.7, GOLD),
        box(-4.35, 28.9, -3.85, 4.35, 29.65, 3.85, GOLD),
        box(-0.8, 27.9, -4.1, 0.8, 29.8, -3.55, GEM_BLUE),
        box(-3.4, 29.4, -0.6, -2.2, 31.4, 0.6, GOLD),
        box(2.2, 29.4, -0.6, 3.4, 31.4, 0.6, GOLD),
        box(-0.6, 29.5, -3.4, 0.6, 32.0, -2.2, GOLD),
        box(-3.4, 29.4, -3.3, -2.2, 30.9, -2.1, GOLD),
        box(2.2, 29.4, -3.3, 3.4, 30.9, -2.1, GOLD),
        box(-0.5, 31.7, -3.05, 0.5, 32.35, -2.35, GEM_BLUE),
        box(-2.95, 31.0, -0.35, -2.65, 31.55, 0.35, GEM_BLUE),
        box(2.65, 31.0, -0.35, 2.95, 31.55, 0.35, GEM_BLUE),
        # 자란 백발 (관 아래)
        box(-4.05, 21.2, 2.9, 4.05, 28.4, 3.9, HAIR_WHITE),
        box(-4.3, 19.8, 2.4, -3.65, 27.6, 3.85, HAIR_WHITE),
        box(3.65, 19.8, 2.4, 4.3, 27.6, 3.85, HAIR_WHITE),
    ]
    # 긴 금장 지팡이 (propHandR) — 자루 + 금 장식 + 푸른 수정 + 고리
    staff = [
        box(5.20, 0.30, -0.70, 6.60, 24.60, 0.70, WOOD_DARK),     # 자루(오른손 x≈5.9 · 발밑~머리 위)
        box(4.95, 5.20, -0.95, 6.85, 6.40, 0.95, GOLD),
        box(4.95, 14.00, -0.95, 6.85, 15.20, 0.95, GOLD),
        box(4.95, 0.00, -0.95, 6.85, 1.10, 0.95, GOLD),
        # 지팡이 머리 — 금 장식 + 푸른 수정 (머리 위로 솟는다)
        box(4.80, 23.80, -1.20, 7.00, 25.20, 1.20, GOLD),
        box(3.70, 25.40, -0.45, 4.80, 27.00, 0.45, GOLD),
        box(7.00, 25.40, -0.45, 8.10, 27.00, 0.45, GOLD),
        box(4.75, 25.00, -1.15, 7.05, 28.60, 1.15, CRYSTAL_CYAN),
        box(5.35, 28.40, -0.55, 6.45, 29.90, 0.55, CRYSTAL_CYAN),
    ]
    cape = [
        box(-5.3, 3.0, 2.8, 5.3, 20.8, 3.45, CLOTH_ROYAL),
        box(-4.9, 2.4, 2.9, 4.9, 3.4, 3.5, GOLD),
        box(-1.1, 3.2, 3.45, 1.1, 19.6, 3.72, GOLD),
        box(-4.9, 3.2, 3.42, -4.1, 20.4, 3.68, GOLD),
        box(4.1, 3.2, 3.42, 4.9, 20.4, 3.68, GOLD),
    ]
    bones = [
        Bone("propHandR", pivot=(6.2, 10.3, 0), parent="armRight", cubes=staff),
        Bone("cape", pivot=(0, 20.4, 2.9), parent="body", cubes=cape),
    ]
    return assemble("advance", "전직관", pal,
                    {"body": body, "head": head, "bones": bones},
                    "크림·금장 로브 · 왕관 · 푸른 수정 지팡이 · 로열블루 망토 / 전직 창 (Lv.20 + 1보스)")


def all_models():
    return [model_weapon(), model_armor(), model_general(), model_smith(), model_appraise(), model_advance()]


# ════════════════════════════════════════════════════════════════
#  마을 배치도 — 안전구역 섬(모험가 마을) 개략도
# ════════════════════════════════════════════════════════════════
NPCS = [
    # key, 한글 이름, dx, dz, 월드 좌표, 대표색, 한 줄 설명
    ("weapon",   "무기상인",  10.5, -15.5, "#d8b055", "무기 상점"),
    ("armor",    "갑옷상인",  10.5,  16.5, "#7d9cc4", "갑옷 상점"),
    ("general",  "잡화상인", -10.5,  16.5, "#7fb56a", "포션 + 초기화권 4종"),
    ("smith",    "대장장이", -10.5, -15.5, "#e08a4a", "강화 · 각인 카드"),
    ("appraise", "감정사",     4.5, -11.5, "#b98ae8", "감정 창"),
    ("advance",  "전직관",    -4.5, -11.5, "#f2de8a", "전직 창"),
]


def hexrgb(h):
    h = h.lstrip("#")
    return (int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16))


def draw_village_map(W, H):
    img = Image.new("RGB", (W, H), (16, 20, 26))
    d = ImageDraw.Draw(img, "RGBA")
    cx, cy = W // 2, H // 2 + 6
    scale = 5.15   # px per block (dx 28 → 144 px)
    def P(dx, dz):
        return (cx + dx * scale, cy + dz * scale)

    # 바다 배경
    for y in range(H):
        t = y / H
        d.line([(0, y), (W, y)], fill=(int(14 + 6 * t), int(24 + 10 * t), int(38 + 14 * t)))
    # 모래톱 · 섬 실루엣 (개략 원형 + 물결)
    pts_out, pts_in = [], []
    for i in range(180):
        a = 2 * math.pi * i / 180
        wob = 1.0 + 0.10 * math.sin(a * 3 + 0.8) + 0.06 * math.sin(a * 5 - 1.3) + 0.04 * math.sin(a * 8 + 2.1)
        r = 44.5 * wob
        pts_out.append((cx + r * math.cos(a) * scale, cy + r * math.sin(a) * scale))
        r2 = (40.5 * wob)
        pts_in.append((cx + r2 * math.cos(a) * scale, cy + r2 * math.sin(a) * scale))
    d.polygon(pts_out, fill=(196, 176, 128))
    d.polygon(pts_in, fill=(96, 122, 74))

    # 잔디 질감 점
    rng = np.random.RandomState(7)
    for _ in range(600):
        a = rng.uniform(0, 2 * math.pi)
        r = rng.uniform(0, 38) * rng.uniform(0.5, 1)
        x, y = cx + r * math.cos(a) * scale, cy + r * math.sin(a) * scale
        col = (120, 146, 92) if rng.rand() < 0.5 else (80, 104, 62)
        d.point((x, y), fill=col)

    # 십자 돌길
    def rect_world(x0, z0, x1, z1, fill):
        p0 = P(x0, z0); p1 = P(x1, z1)
        d.rectangle([p0[0], p0[1], p1[0], p1[1]], fill=fill)
    rect_world(6, -1.3, 25, 1.3, (160, 152, 130))
    rect_world(-25, -1.3, -6, 1.3, (160, 152, 130))
    rect_world(-1.3, -18, 1.3, -6, (160, 152, 130))
    rect_world(-1.3, 6, 1.3, 19, (160, 152, 130))
    # 중앙 광장
    px, py = P(0, 0)
    d.ellipse([px - 7 * scale, py - 7 * scale, px + 7 * scale, py + 7 * scale], fill=(176, 168, 144), outline=(92, 84, 68), width=2)
    d.ellipse([px - 2.2 * scale, py - 2.2 * scale, px + 2.2 * scale, py + 2.2 * scale], fill=(190, 182, 156))
    d.text((px - 26, py - 9), "스폰 광장", font=F_MAP_S, fill=(58, 52, 42))

    # 집 4채 (7×7)
    houses = [
        (-19, -19, "대장간", (126, 110, 92)),
        (12, -19, "잡화 상점", (150, 124, 86)),
        (12, 12, "여관", (134, 104, 74)),
        (-19, 12, "약초 상점", (122, 122, 108)),
    ]
    for hx, hz, nm, col in houses:
        p0 = P(hx, hz); p1 = P(hx + 7, hz + 7)
        d.rectangle([p0[0], p0[1], p1[0], p1[1]], fill=col, outline=(52, 42, 32), width=2)
        # 지붕 선
        d.line([p0, p1], fill=(40, 32, 26), width=1)
        d.line([(p0[0], p1[1]), (p1[0], p0[1])], fill=(40, 32, 26), width=1)
        tw = d.textlength(nm, font=F_MAP_S)
        tx, ty = (p0[0] + p1[0]) / 2 - tw / 2, p0[1] - 17
        d.rectangle([tx - 4, ty - 2, tx + tw + 4, ty + 13], fill=(20, 24, 30, 210))
        d.text((tx, ty), nm, font=F_MAP_S, fill=(236, 228, 206))

    # 분수대 (0,25) · 훈련장 (0,-22)
    fx, fy = P(0, 25)
    d.ellipse([fx - 3.6 * scale, fy - 3.6 * scale, fx + 3.6 * scale, fy + 3.6 * scale], fill=(110, 150, 170), outline=(80, 90, 86), width=2)
    d.ellipse([fx - 1.5 * scale, fy - 1.5 * scale, fx + 1.5 * scale, fy + 1.5 * scale], fill=(150, 196, 214))
    d.text((fx + 3.9 * scale, fy - 8), "분수대", font=F_MAP_S, fill=(214, 232, 236))

    p0 = P(-6, -27); p1 = P(6, -18)
    d.rectangle([p0[0], p0[1], p1[0], p1[1]], outline=(150, 110, 60), width=2)
    for hxx, hzz in ((-4, -25), (3, -25), (-4, -20), (3, -20)):
        h0 = P(hxx, hzz)
        d.rectangle([h0[0] - 5, h0[1] - 5, h0[0] + 5, h0[1] + 5], fill=(206, 176, 84))
    d.text((p0[0], p0[1] - 16), "훈련 허수아비", font=F_MAP_S, fill=(232, 208, 140))

    # 포탈 2개
    for dxx, lbl in ((28, "모험 대륙 출발 포탈"), (-28, "생활 월드 귀환 포탈")):
        gx, gy = P(dxx, 0)
        d.rounded_rectangle([gx - 12, gy - 22, gx + 12, gy + 22], radius=8, fill=(74, 110, 170), outline=(210, 200, 160), width=2)
        tw = d.textlength(lbl, font=F_MAP_S)
        tx = gx - tw / 2 if dxx > 0 else gx - tw + 8
        ty = gy + 27 if dxx > 0 else gy + 27
        d.rectangle([tx - 4, ty - 2, tx + tw + 4, ty + 13], fill=(20, 24, 30, 210))
        d.text((tx, ty), lbl, font=F_MAP_S, fill=(190, 214, 244))

    # 나무 · 랜턴 점
    trees = [(9, 9), (-9, 9), (9, -9), (-9, -9), (27, 11), (27, -11), (-27, 11), (-27, -11), (11, -31), (-11, -31), (13, 31), (-13, 31)]
    for tx_, tz_ in trees:
        q = P(tx_, tz_)
        d.ellipse([q[0] - 9, q[1] - 9, q[0] + 9, q[1] + 9], fill=(70, 100, 56))
        d.ellipse([q[0] - 5, q[1] - 6, q[0] + 3, q[1] + 2], fill=(104, 138, 78))
    lamps = [(5, 5), (-5, 5), (5, -5), (-5, -5), (11, 2), (11, -2), (20, 2), (20, -2), (-11, 2), (-11, -2), (-20, 2), (-20, -2), (2, -10), (-2, -10), (2, -15), (-2, -15), (2, 10), (-2, 10), (2, 15), (-2, 15)]
    for lx_, lz_ in lamps:
        q = P(lx_, lz_)
        d.ellipse([q[0] - 2.5, q[1] - 2.5, q[0] + 2.5, q[1] + 2.5], fill=(250, 220, 130))

    # NPC 6인방 핀 (번호 + 이름) — 겹치지 않게 라벨 자리를 역할별로 잡아 둔다 (px 오프셋)
    LABEL_OFF = {
        "smith": (-142, -44), "weapon": (22, -44),
        "advance": (-148, 16), "appraise": (22, 14),
        "general": (-142, 30), "armor": (22, 30),
    }
    for i, (key, nm, dx, dz, colhex, desc) in enumerate(NPCS):
        q = P(dx, dz)
        col = hexrgb(colhex)
        tw2 = d.textlength(nm, font=F_MAP_B)
        box_w = tw2 + 34
        ox, oy = LABEL_OFF.get(key, (22, -44))
        bx0 = q[0] + ox + (box_w - 22 if ox < 0 else 0)
        by0 = q[1] + oy
        # 위치 선
        anchor = (bx0 + box_w if ox < 0 else bx0, by0 + 12)
        d.line([q, anchor], fill=col + (200,), width=2)
        d.ellipse([q[0] - 9, q[1] - 9, q[0] + 9, q[1] + 9], fill=col, outline=(20, 18, 16), width=2)
        ncol = (20, 18, 16) if colhex in ("#f2de8a", "#d8b055") else (250, 246, 236)
        tw = d.textlength(str(i + 1), font=F_MAP_B)
        d.text((q[0] - tw / 2, q[1] - 7), str(i + 1), font=F_MAP_B, fill=ncol)
        d.rounded_rectangle([bx0, by0, bx0 + box_w, by0 + 24], radius=6, fill=(16, 20, 27, 238), outline=col, width=2)
        d.ellipse([bx0 + 4, by0 + 4, bx0 + 20, by0 + 20], fill=col)
        d.text((bx0 + 7, by0 + 4), str(i + 1), font=F_MAP_S, fill=ncol)
        d.text((bx0 + 24, by0 + 2), nm, font=F_MAP_B, fill=(246, 240, 226))

    # 축 · 해상 안내
    ax, ay = cx, H - 24
    d.line([(cx - 40, ay), (cx + 40, ay)], fill=(120, 130, 140), width=2)
    d.line([(cx, ay - 8), (cx, ay + 8)], fill=(120, 130, 140), width=2)
    d.text((cx + 48, ay - 8), "20블록", font=F_MAP_S, fill=(150, 160, 170))
    d.text((14, 12), "모험가 마을 배치도 (외해 안전구역 섬 · 중심 -1000, 540 · y=64 표면/발 y=65)", font=F_MAP_S, fill=(220, 214, 200))
    return img


# ════════════════════════════════════════════════════════════════
#  대장장이 대화 카드 목업 (베이지 & 올리브)
# ════════════════════════════════════════════════════════════════
def draw_smith_card(W, _unused_h, smith_img):
    """설계 440×230 카드 목업 — 폭 W 에 맞춰 비율대로 그린다 (높이 230*W/440)."""
    S = W / 440.0
    H = int(round(230 * S))
    img = Image.new("RGB", (W, H), (16, 20, 26))
    d = ImageDraw.Draw(img, "RGBA")
    # 화면 흐림 배경 느낌
    for y in range(H):
        t = y / H
        d.line([(0, y), (W, y)], fill=(int(18 + 8 * t), int(22 + 8 * t), int(30 + 10 * t)))
    S = W / 440.0
    def z(v):
        return v * S
    cx, cy = W / 2, H / 2
    # 카드 본체 (다크 베이지 · 올리브)
    cw, ch = z(400), z(206)
    x0, y0 = cx - cw / 2, cy - ch / 2
    d.rounded_rectangle([x0 + z(4), y0 + z(6), x0 + cw + z(4), y0 + ch + z(6)], radius=z(10), fill=(0, 0, 0, 110))
    d.rounded_rectangle([x0, y0, x0 + cw, y0 + ch], radius=z(10), fill=hexrgb("#d6ccb7"), outline=hexrgb("#4a4232"), width=max(2, int(z(1.6))))
    # 상단 올리브 띠
    d.rounded_rectangle([x0 + z(1), y0 + z(1), x0 + cw - z(1), y0 + z(34)], radius=z(9), fill=hexrgb("#506b3e"))
    d.rectangle([x0 + z(1), y0 + z(22), x0 + cw - z(1), y0 + z(34)], fill=hexrgb("#506b3e"))
    d.line([(x0 + z(8), y0 + z(34)), (x0 + cw - z(8), y0 + z(34))], fill=hexrgb("#33462a"), width=max(2, int(z(1.6))))
    # 제목
    d.text((x0 + z(18), y0 + z(8)), "대장장이", font=F_CARD_T, fill=hexrgb("#f4f1ea"))
    t2 = "모험가 마을 · 장비 단조"
    w2 = d.textlength(t2, font=F_CARD_S)
    d.text((x0 + cw - w2 - z(16), y0 + z(12)), t2, font=F_CARD_S, fill=hexrgb("#cde6b6"))
    # 초상 (왼쪽 원형 프레임 안에 대장장이 3/4 렌더)
    px0, py0 = x0 + z(16), y0 + z(46)
    pw, ph = z(106), z(126)
    d.rounded_rectangle([px0, py0, px0 + pw, py0 + ph], radius=z(8), fill=hexrgb("#b6aa92"), outline=hexrgb("#4a4232"), width=max(2, int(z(1.5))))
    if smith_img is not None:
        im = smith_img.resize((int(pw) - 6, int(ph) - 6), Image.LANCZOS)
        img.paste(im, (int(px0 + 3), int(py0 + 3)))
    # 말풍선
    bx, by = x0 + z(132), y0 + z(46)
    bw, bh = x0 + cw - z(16) - bx, z(70)
    d.rounded_rectangle([bx, by, bx + bw, by + bh], radius=z(8), fill=hexrgb("#f4f1ea"), outline=hexrgb("#6e6654"), width=max(2, int(z(1.4))))
    d.polygon([(bx, by + z(22)), (bx - z(10), by + z(30)), (bx, by + z(38))], fill=hexrgb("#f4f1ea"), outline=hexrgb("#6e6654"))
    d.text((bx + z(12), by + z(10)), "어서 오게, 모험가!", font=F_CARD_M, fill=hexrgb("#2e2a22"))
    d.text((bx + z(12), by + z(30)), "장비를 강화할 텐가, 아니면 마력을 새길 텐가?", font=F_CARD_S, fill=hexrgb("#57503f"))
    d.text((bx + z(12), by + z(48)), "무엇을 도와줄까?", font=F_CARD_S, fill=hexrgb("#57503f"))
    # 버튼 2개 — [강화] [각인]
    bw2, bh2 = z(180), z(44)
    by2 = y0 + z(130)
    bx1 = x0 + z(16)
    bx2 = x0 + cw - z(16) - bw2
    # 강화 (주 버튼 — 올리브)
    d.rounded_rectangle([bx1 + z(2), by2 + z(3), bx1 + bw2 + z(2), by2 + bh2 + z(3)], radius=z(7), fill=(0, 0, 0, 90))
    d.rounded_rectangle([bx1, by2, bx1 + bw2, by2 + bh2], radius=z(7), fill=hexrgb("#5e683e"), outline=hexrgb("#33462a"), width=max(2, int(z(1.6))))
    d.rounded_rectangle([bx1 + z(3), by2 + z(3), bx1 + bw2 - z(3), by2 + z(20)], radius=z(5), fill=hexrgb("#6c7848"))
    d.text((bx1 + z(16), by2 + z(11)), "강화", font=F_CARD_B, fill=hexrgb("#f4f1ea"))
    d.text((bx1 + z(62), by2 + z(18)), "모루 · 장비 강화", font=F_CARD_S, fill=hexrgb("#cde6b6"))
    # 망치 아이콘
    hx, hy = bx1 + z(138), by2 + z(12)
    d.rectangle([hx, hy + z(4), hx + z(16), hy + z(11)], fill=hexrgb("#e8f2fa"), outline=hexrgb("#2a2d24"))
    d.rectangle([hx + z(6), hy + z(11), hx + z(10), hy + z(27)], fill=hexrgb("#8a653e"), outline=hexrgb("#2a2d24"))
    # 각인 (보조 버튼 — 베이지)
    d.rounded_rectangle([bx2 + z(2), by2 + z(3), bx2 + bw2 + z(2), by2 + bh2 + z(3)], radius=z(7), fill=(0, 0, 0, 70))
    d.rounded_rectangle([bx2, by2, bx2 + bw2, by2 + bh2], radius=z(7), fill=hexrgb("#d3c7ac"), outline=hexrgb("#4a4232"), width=max(2, int(z(1.6))))
    d.rounded_rectangle([bx2 + z(3), by2 + z(3), bx2 + bw2 - z(3), by2 + z(20)], radius=z(5), fill=hexrgb("#e6dcc4"))
    d.text((bx2 + z(16), by2 + z(11)), "각인", font=F_CARD_B, fill=hexrgb("#2e2a22"))
    d.text((bx2 + z(62), by2 + z(18)), "마력 각인 · 인챈트", font=F_CARD_S, fill=hexrgb("#57503f"))
    # 룬 별 아이콘
    sx, sy = bx2 + z(136), by2 + z(20)
    stars = []
    for k in range(8):
        ang = k * math.pi / 4
        rr = z(11) if k % 2 == 0 else z(4.5)
        stars.append((sx + rr * math.cos(ang), sy + rr * math.sin(ang)))
    d.polygon(stars, fill=hexrgb("#b98ae8"), outline=hexrgb("#3a2a10"))
    # 하단 안내
    d.text((x0 + z(18), y0 + z(182)), "ESC 또는 빈 곳 클릭 — 닫기", font=F_CARD_S, fill=hexrgb("#7a7260"))
    hint = "[강화] → Forge_Server_v9.openForgeNormal  ·  [각인] → Engrave_Server_v2.openEngrave"
    w3 = d.textlength(hint, font=F_CARD_S)
    d.text((x0 + cw - w3 - z(16), y0 + z(182)), hint, font=F_CARD_S, fill=hexrgb("#7a7260"))
    return img


# ════════════════════════════════════════════════════════════════
#  폰트
# ════════════════════════════════════════════════════════════════
def _font(paths, size):
    for p in paths:
        if __import__("os").path.exists(p):
            try:
                return ImageFont.truetype(p, size)
            except Exception:
                pass
    return ImageFont.load_default()


FONT_CANDIDATES = [
    "/workspace/work/Create_cataclysm/pack/kubejs/assets/minecraft/font/pretendard.ttf",
    "/usr/share/fonts/pickle-hwp/NotoSansCJKkr-Regular.ttf",
]
F_NONE = _font(FONT_CANDIDATES, 16)
F_TITLE = _font(FONT_CANDIDATES, 42)
F_HEAD = _font(FONT_CANDIDATES, 27)
F_BODY = _font(FONT_CANDIDATES, 19)
F_SMALL = _font(FONT_CANDIDATES, 15)
F_LABEL = _font(["/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"], 14)
F_MAP_S = _font(FONT_CANDIDATES, 14)
F_MAP_B = _font(FONT_CANDIDATES, 15)
F_CARD_T = _font(FONT_CANDIDATES, 30)
F_CARD_M = _font(FONT_CANDIDATES, 22)
F_CARD_B = _font(FONT_CANDIDATES, 24)
F_CARD_S = _font(FONT_CANDIDATES, 15)


# ════════════════════════════════════════════════════════════════
#  미리보기 시트
# ════════════════════════════════════════════════════════════════
ROLE_TEXT = {
    "weapon":   ("#d8b055", "무기상인", "weapon",   "우클릭 → 무기 상점 (Shop_Client · 무기 탭)"),
    "armor":    ("#7d9cc4", "갑옷상인", "armor",    "우클릭 → 갑옷 상점 (Shop_Client · 갑옷 탭)"),
    "general":  ("#7fb56a", "잡화상인", "general",  "우클릭 → 잡화 상점 (포션 + 초기화권 4종)"),
    "smith":    ("#e08a4a", "대장장이", "smith",    "우클릭 → [강화] · [각인] 대화 카드"),
    "appraise": ("#b98ae8", "감정사",   "appraise", "우클릭 → 감정 창 (Appraise_Server_v2)"),
    "advance":  ("#f2de8a", "전직관",   "advance",  "우클릭 → 전직 창 (Lv.20 + 1보스 해금)"),
}


def make_preview(models, textures, glows):
    W = 1900
    header_h = 118
    card_h = 468
    rows = 2
    cols = 3
    sec1_h = 58 + rows * (card_h + 16)
    sec2_h = 58 + 860 + 16
    H = header_h + sec1_h + sec2_h + 54
    sheet = Image.new("RGB", (W, H), (10, 13, 18))
    d = ImageDraw.Draw(sheet)
    for y in range(H):
        t = y / max(1, H - 1)
        d.line([(0, y), (W, y)], fill=(int(12 + 8 * (1 - t)), int(16 + 10 * (1 - t)), int(23 + 13 * (1 - t))))

    d.text((44, 20), "모험가 마을 자체 NPC 6인방 — raks_mobs:town_npc", font=F_TITLE, fill=(245, 238, 220))
    d.text((46, 74), "GeckoLib 3D 큐브 모델 · 역할별 256×256 입체 음영 도트 텍스처 + glowmask · 무적·고정 NPC · 우클릭 UI 연결(베이지 & 올리브)",
           font=F_SMALL, fill=(160, 178, 196))
    d.line([(44, header_h - 10), (W - 44, header_h - 10)], fill=(70, 86, 104), width=2)

    # ── 섹션 1: 6종 역할 외형 ──
    y_sec = header_h + 6
    d.text((44, y_sec), "① 6종 역할 외형 — 3/4 입체 · 정면", font=F_HEAD, fill=(250, 242, 224))
    y_cards = y_sec + 44

    cw = (W - 44 * 2 - 20 * 2) // 3
    for i, m in enumerate(models):
        r, c = i // 3, i % 3
        x0 = 44 + c * (cw + 20)
        y0 = y_cards + r * (card_h + 16)
        colhex, kname, key, action = ROLE_TEXT[m.role_key]
        col = hexrgb(colhex)
        # 카드 배경
        d.rounded_rectangle([x0, y0, x0 + cw, y0 + card_h], radius=10, fill=(17, 22, 30), outline=(48, 60, 78), width=2)
        d.rounded_rectangle([x0, y0, x0 + cw, y0 + 46], radius=10, fill=(22, 28, 38))
        d.rectangle([x0, y0 + 30, x0 + cw, y0 + 46], fill=(22, 28, 38))
        d.ellipse([x0 + 14, y0 + 12, x0 + 36, y0 + 34], fill=col)
        d.text((x0 + 20, y0 + 14), str(i + 1), font=F_LABEL, fill=(18, 16, 14) if colhex in ("#f2de8a", "#d8b055") else (250, 246, 236))
        d.text((x0 + 46, y0 + 8), kname, font=F_HEAD, fill=(250, 242, 224))
        idt = f"town_npc · role={key}"
        tw = d.textlength(idt, font=F_LABEL)
        d.text((x0 + cw - tw - 14, y0 + 16), idt, font=F_LABEL, fill=col)

        cubes = m.cubes()
        tex = textures[m.name]
        glow = glows[m.name]
        # 3/4 (큰) + 정면
        im_three = render3d.render_model(cubes, tex, glow, 322, 372, yaw=28, pitch=8, fov=24, ss=2, margin=0.86)
        im_front = render3d.render_model(cubes, tex, glow, 196, 372, yaw=0, pitch=2, fov=24, ss=2, margin=0.86)
        sheet.paste(im_three, (x0 + 8, y0 + 52))
        sheet.paste(im_front, (x0 + cw - 204, y0 + 52))
        d.text((x0 + 16, y0 + 60), "3/4 입체", font=F_SMALL, fill=(224, 216, 198))
        d.text((x0 + cw - 194, y0 + 60), "정면", font=F_SMALL, fill=(224, 216, 198))

        # 하단 설명
        by = y0 + 432
        d.line([(x0 + 12, by - 6), (x0 + cw - 12, by - 6)], fill=(40, 50, 64), width=1)
        d.text((x0 + 14, by), m.subtitle, font=F_SMALL, fill=(216, 206, 186))
        d.text((x0 + 14, by + 20), action, font=F_SMALL, fill=hexrgb(colhex))

    # ── 섹션 2: 배치도 + 대장장이 카드 목업 ──
    y2 = y_cards + rows * (card_h + 16) + 6
    d.line([(44, y2 - 8), (W - 44, y2 - 8)], fill=(70, 86, 104), width=2)
    d.text((44, y2), "② 모험가 마을 배치도 — 광장·건물 앞 6명 자동 스폰 (개략도)", font=F_HEAD, fill=(250, 242, 224))
    y_map = y2 + 54
    MAP_W, MAP_H = 760, 860
    map_img = draw_village_map(MAP_W, MAP_H)
    sheet.paste(map_img, (44, y_map))

    # 오른쪽: ③ 대장장이 대화 카드 목업 + 좌표/연결 표
    rx = 44 + MAP_W + 24
    rw = W - rx - 44
    d.text((rx, y2), "③ 대장장이 대화 카드 목업 (베이지 & 올리브)", font=F_HEAD, fill=(250, 242, 224))
    smith_m = [m for m in models if m.role_key == "smith"][0]
    smith_head = render3d.render_model(smith_m.cubes(), textures[smith_m.name], glows[smith_m.name],
                                       242, 290, yaw=26, pitch=6, fov=24, ss=2, margin=0.84)
    # 상반신만 쓰도록 위쪽 84% 잘라 카드 초상으로
    sh_crop = smith_head.crop((0, int(smith_head.height * 0.02), smith_head.width, int(smith_head.height * 0.84)))
    card_img = draw_smith_card(rw, 0, sh_crop)
    sheet.paste(card_img, (rx, y_map))

    # 좌표 · 연결 요약 박스
    ty0 = y_map + card_img.height + 12
    th0 = MAP_H - card_img.height - 12
    d.rounded_rectangle([rx, ty0, rx + rw, ty0 + th0], radius=10, fill=(17, 22, 30), outline=(48, 60, 78), width=2)
    d.text((rx + 16, ty0 + 10), "NPC 6인방 좌표 (kubejs:rrpg · 표면 y=64 · 발 y=65 · 중심 -1000, 540)", font=F_BODY, fill=(245, 238, 220))
    hy = ty0 + 46
    d.text((rx + 16, hy), "번호", font=F_SMALL, fill=(140, 156, 172))
    d.text((rx + 62, hy), "이름", font=F_SMALL, fill=(140, 156, 172))
    d.text((rx + 150, hy), "dx, dz", font=F_SMALL, fill=(140, 156, 172))
    d.text((rx + 250, hy), "월드 좌표 (x, y, z)", font=F_SMALL, fill=(140, 156, 172))
    d.text((rx + 470, hy), "우클릭 → 열리는 UI", font=F_SMALL, fill=(140, 156, 172))
    hy += 24
    ui_txt = {
        "weapon": "무기 상점 (무기 탭)", "armor": "갑옷 상점 (갑옷 탭)",
        "general": "잡화 상점 (포션 + 초기화권 4종)", "smith": "[강화] · [각인] 대화 카드",
        "appraise": "감정 창", "advance": "전직 창 (Lv.20+1보스)",
    }
    for i, (key, nm, dx, dz, colhex, desc) in enumerate(NPCS):
        col = hexrgb(colhex)
        d.ellipse([rx + 16, hy + 2, rx + 34, hy + 20], fill=col)
        d.text((rx + 22, hy + 3), str(i + 1), font=F_LABEL, fill=(18, 16, 14) if colhex in ("#f2de8a", "#d8b055") else (250, 246, 236))
        d.text((rx + 62, hy), nm, font=F_BODY, fill=(246, 240, 226))
        d.text((rx + 146, hy + 2), f"{dx:+.1f}, {dz:+.1f}", font=F_SMALL, fill=(190, 196, 204))
        wx, wz = -1000 + dx, 540 + dz
        d.text((rx + 250, hy + 2), f"{wx:.1f}, 65, {wz:.1f}", font=F_SMALL, fill=(190, 196, 204))
        d.text((rx + 470, hy + 2), ui_txt[key], font=F_SMALL, fill=col)
        hy += 27

    # 푸터
    fy = H - 34
    d.text((44, fy), "생성: mods-src/raks_mobs/tools/generate_town_npc.py · 렌더: tools/render3d.py (원근 카메라 · 3점 조명 · z-버퍼 · glowmask 블룸) · 배치도는 개략도",
           font=F_SMALL, fill=(120, 136, 152))
    PREVIEW.parent.mkdir(parents=True, exist_ok=True)
    sheet.save(PREVIEW, quality=95)
    return PREVIEW


def main():
    models = all_models()
    textures, glows = {}, {}
    for m in models:
        dens = ga.auto_pack(m)
        tex, glow = build_textures(m)
        tpath = RES / f"textures/entity/{m.name}.png"
        gpath = RES / f"textures/entity/{m.name}_glowmask.png"
        tpath.parent.mkdir(parents=True, exist_ok=True)
        Image.fromarray(tex, "RGBA").save(tpath)
        Image.fromarray(glow, "RGBA").save(gpath)
        textures[m.name] = tex
        glows[m.name] = glow
        gp = ga.export_geo(m)
        ap = ga.export_anim(m)
        ys = [c.origin[1] + c.size[1] for c in m.cubes()]
        xs = [c.origin[0] for c in m.cubes()] + [c.origin[0] + c.size[0] for c in m.cubes()]
        glow_px = int((glow[..., 3] > 12).sum())
        print(f"[{m.name}] tex={m.tex_w}x{m.tex_h} density={dens:.1f} cubes={len(m.cubes())} bones={len(m.bones)} "
              f"height={max(ys):.1f} width={max(xs)-min(xs):.1f} glow_px={glow_px} -> {tpath.name}, {gpath.name}, {gp.name}, {ap.name}")
    p = make_preview(models, textures, glows)
    print("preview ->", p)


if __name__ == "__main__":
    main()
