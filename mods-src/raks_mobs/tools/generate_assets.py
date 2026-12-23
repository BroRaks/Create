#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""raks_mobs GeckoLib 3D 모델(.geo.json) · 애니메이션(.animation.json) · 텍스처(.png) 생성기 + 렌더 프리뷰.

  python3 mods-src/raks_mobs/tools/generate_assets.py

출력
  src/main/resources/assets/raks_mobs/geo/entity/<name>.geo.json
  src/main/resources/assets/raks_mobs/animations/entity/<name>.animation.json
  src/main/resources/assets/raks_mobs/textures/entity/<name>.png
  /workspace/downloads/raks_mobs_5종_미리보기.png  (5종 정면·측면 프리뷰)
"""
from __future__ import annotations

import json
import math
import os
import random
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

HERE = Path(__file__).resolve().parent
MOD = HERE.parent
RES = MOD / "src/main/resources/assets/raks_mobs"
PREVIEW = Path("/workspace/downloads/raks_mobs_5종_미리보기.png")

# ────────────────────────────────────────────────────────────────
#  색 도우미
# ────────────────────────────────────────────────────────────────
def hx(s):
    s = s.lstrip("#")
    return (int(s[0:2], 16), int(s[2:4], 16), int(s[4:6], 16))


def clamp8(v):
    return max(0, min(255, int(round(v))))


def mul(c, k):
    return (clamp8(c[0] * k), clamp8(c[1] * k), clamp8(c[2] * k))


def mix(a, b, t):
    return (clamp8(a[0] + (b[0] - a[0]) * t), clamp8(a[1] + (b[1] - a[1]) * t), clamp8(a[2] + (b[2] - a[2]) * t))


def hnoise(x, y, seed):
    n = (x * 374761393 + y * 668265263 + seed * 1274126177) & 0xFFFFFFFF
    n = (n ^ (n >> 13)) * 1274126177 & 0xFFFFFFFF
    n = n ^ (n >> 16)
    return (n & 0xFFFF) / 65535.0


# ────────────────────────────────────────────────────────────────
#  모델 정의
# ────────────────────────────────────────────────────────────────
class Cube:
    def __init__(self, origin, size, role, uv=None, mirror=False, inflate=0.0):
        self.origin = tuple(origin)
        self.size = tuple(size)
        self.role = role
        self.uv = uv
        self.mirror = mirror
        self.inflate = inflate
        # own bone assigned later
        self.bone = None


class Bone:
    def __init__(self, name, pivot=(0, 0, 0), parent=None, cubes=None):
        self.name = name
        self.pivot = tuple(pivot)
        self.parent = parent
        self.cubes = cubes or []


class ModelDef:
    def __init__(self, name, tex_w, tex_h, bones, display_name, hitbox, anims):
        self.name = name
        self.tex_w = tex_w
        self.tex_h = tex_h
        self.bones = bones
        self.display_name = display_name
        self.hitbox = hitbox
        self.anims = anims

    def cubes(self):
        out = []
        for b in self.bones:
            for c in b.cubes:
                c.bone = b.name
                out.append(c)
        return out


# UV 박스 전개 — dx,dy,dz (Bedrock box UV)
def face_rects(u, v, dx, dy, dz):
    return {
        "top": (u + dz, v, dx, dz),
        "bottom": (u + dz + dx, v, dx, dz),
        "right": (u, v + dz, dz, dy),
        "front": (u + dz, v + dz, dx, dy),
        "left": (u + dz + dx, v + dz, dz, dy),
        "back": (u + 2 * dz + dx, v + dz, dx, dy),
    }


def pack_uvs(model: ModelDef):
    """큐브별 UV 를 텍스처 아틀라스에 선반식으로 자동 배치."""
    cubes = model.cubes()
    pad = 1
    x = pad
    y = pad
    shelf_h = 0
    for c in cubes:
        dx, dy, dz = c.size
        w = 2 * dx + 2 * dz
        h = dy + dz
        if c.uv is not None:
            continue
        if x + w + pad > model.tex_w:
            x = pad
            y += shelf_h + pad
            shelf_h = 0
        if y + h + pad > model.tex_h:
            raise RuntimeError(f"{model.name}: texture {model.tex_w}x{model.tex_h} overflow at {c.role}")
        c.uv = (x, y)
        x += w + pad
        shelf_h = max(shelf_h, h)


# ────────────────────────────────────────────────────────────────
#  텍스처 페인터 — role 별 각 면 색 생성
# ────────────────────────────────────────────────────────────────
def paint_face(role, face, w, h, cube, model_name):
    """(w*h) RGBA 리스트 반환. face: top/bottom/front/back/left/right."""
    seed = (hash((role, face, cube.origin)) & 0xFFFF)
    px = []
    for j in range(h):
        row = []
        for i in range(w):
            row.append((0, 0, 0, 0))
        px.append(row)

    def fill(fn):
        for j in range(h):
            for i in range(w):
                px[j][i] = fn(i, j, w, h)

    # ── 포자쟁이 공통 ──────────────────────────────
    if role == "cap_brown_top":
        base = hx("#8a5a2e"); dark = hx("#5e3a1c"); light = hx("#a9743f")
        def f(i, j, w, h):
            n = hnoise(i, j, seed)
            c = mix(dark, base, n)
            # 동심원 버섯 무늬
            d = math.hypot(i - w * 0.5, j - h * 0.5) / max(w, h)
            c = mix(c, light, 0.35 * max(0.0, math.cos(d * 26.0)))
            # 옅은 반점
            for (sx, sy, r) in [(w * 0.28, h * 0.3, 1.6), (w * 0.68, h * 0.35, 1.4), (w * 0.5, h * 0.68, 1.8), (w * 0.25, h * 0.75, 1.3), (w * 0.78, h * 0.72, 1.2)]:
                if math.hypot(i - sx, j - sy) <= r:
                    c = mix(c, hx("#d9c08f"), 0.75)
            return mul(c, 0.94 + 0.12 * n) + (255,)
        fill(f)
    elif role == "cap_brown_side":
        base = hx("#7a4d27"); dark = hx("#4c2d15"); light = hx("#a06c3a")
        def f(i, j, w, h):
            v = j / max(1, h - 1)
            n = hnoise(i, j, seed + 7)
            c = mix(light, dark, 0.25 + 0.6 * v)
            c = mix(c, base, 0.35 * n)
            # 아래쪽 둘레 주름
            if j >= h - 2:
                c = mul(c, 0.82)
            # 세로 결
            if (i + (cube.origin[1] % 3)) % 3 == 0:
                c = mul(c, 0.9)
            return c + (255,)
        fill(f)
    elif role == "cap_brown_under":
        gill = hx("#c9a06a"); dark = hx("#8a6842")
        def f(i, j, w, h):
            c = gill if (i % 2 == 0) else dark
            return mul(c, 0.88 + 0.15 * hnoise(i, j, seed)) + (255,)
        fill(f)
    elif role == "stem_brown":
        base = hx("#c8a274"); dark = hx("#8b6a44"); light = hx("#e3c79c")
        def f(i, j, w, h):
            n = hnoise(i, j, seed)
            c = mix(base, light if (i % 3 != 0) else dark, 0.35 + 0.35 * n)
            if (j // 3) % 2 == 0 and i % 2 == 0:
                c = mul(c, 0.94)
            return c + (255,)
        fill(f)
    elif role == "eye_brown":
        def f(i, j, w, h):
            if i == 0 and j == 0:
                return (250, 244, 220, 255)
            return (26, 16, 10, 255)
        fill(f)
    elif role == "cap_red_top":
        base = hx("#b3261e"); dark = hx("#7d1410"); light = hx("#e0483a")
        def f(i, j, w, h):
            n = hnoise(i, j, seed)
            c = mix(dark, base, 0.35 + 0.55 * n)
            # 하얀 아마니타 반점 (원형)
            for (sx, sy, r) in [(w * 0.25, h * 0.28, 2.2), (w * 0.66, h * 0.22, 1.8), (w * 0.5, h * 0.55, 2.6), (w * 0.8, h * 0.62, 1.6), (w * 0.2, h * 0.7, 1.7), (w * 0.55, h * 0.85, 1.5)]:
                d = math.hypot(i - sx, j - sy)
                if d <= r:
                    c = mix(c, hx("#f3ead7"), 0.92 if d <= r - 0.6 else 0.55)
                elif d <= r + 0.9:
                    c = mix(c, light, 0.4)
            return mul(c, 0.95 + 0.1 * n) + (255,)
        fill(f)
    elif role == "cap_red_side":
        base = hx("#a32019"); dark = hx("#66100d"); light = hx("#d84234")
        def f(i, j, w, h):
            v = j / max(1, h - 1)
            n = hnoise(i, j, seed + 3)
            c = mix(light, dark, 0.15 + 0.75 * v)
            c = mix(c, base, 0.3 * n)
            # 옆면에도 반점 조각
            if hnoise(i // 3, j // 3, seed + 99) > 0.78 and 1 <= j <= h - 3:
                c = mix(c, hx("#f3ead7"), 0.8)
            if j >= h - 2:
                c = mul(c, 0.75)
            return c + (255,)
        fill(f)
    elif role == "cap_red_under":
        gill = hx("#e7c9b6"); dark = hx("#a67b72")
        def f(i, j, w, h):
            c = gill if (i % 2 == 0) else dark
            return mul(c, 0.86 + 0.15 * hnoise(i, j, seed)) + (255,)
        fill(f)
    elif role == "stem_red":
        base = hx("#e2d3c2"); dark = hx("#a8907c"); light = hx("#f5efe2")
        def f(i, j, w, h):
            n = hnoise(i, j, seed)
            c = mix(base, light if (i % 3 != 0) else dark, 0.3 + 0.4 * n)
            # 보라빛 포자 반점
            if hnoise(i, j, seed + 44) > 0.9:
                c = mix(c, hx("#8c4a8c"), 0.55)
            return c + (255,)
        fill(f)
    elif role == "eye_red":
        def f(i, j, w, h):
            if (i == w - 1 and j == 1) or (i == w - 2 and j == 0):
                return (255, 234, 150, 255)
            if j == 0:
                return (150, 22, 16, 255)
            return (30, 8, 8, 255)
        fill(f)

    # ── 곰 ────────────────────────────────────────
    elif role == "bear_fur":
        base = hx("#5e3d24"); dark = hx("#3a2414"); light = hx("#7d5735")
        def f(i, j, w, h):
            n = hnoise(i, j // 2, seed)
            c = mix(dark, base, 0.3 + 0.55 * n)
            # 세로 털결
            if (i + (cube.origin[2] // 2)) % 3 == 0:
                c = mix(c, light, 0.35)
            if j > h - 3:
                c = mul(c, 0.86)
            if j < 2:
                c = mul(c, 1.06)
            return mul(c, 0.93 + 0.14 * hnoise(i, j, seed + 11)) + (255,)
        fill(f)
    elif role == "bear_belly":
        base = hx("#8a6644"); dark = hx("#5e4229"); light = hx("#a98560")
        def f(i, j, w, h):
            n = hnoise(i, j, seed)
            c = mix(dark, base, 0.35 + 0.5 * n)
            if (i % 4) == 0 and (j % 4) == 0:
                c = mix(c, light, 0.5)
            return c + (255,)
        fill(f)
    elif role == "bear_snout":
        base = hx("#b39069"); dark = hx("#7a5a3c"); nose = hx("#241812")
        def f(i, j, w, h):
            n = hnoise(i, j, seed)
            c = mix(base, dark, 0.2 + 0.3 * n)
            # 콧등 하이라이트
            if j < 2:
                c = mul(c, 1.08)
            # 콧구멍(정면 위쪽)
            if face == "front" and ((i == 0 and j == 0) or (i == w - 1 and j == 0)) and w >= 3:
                c = nose
            if face == "front" and j == h - 1:
                c = mul(c, 0.85)
            return c + (255,)
        fill(f)
    elif role == "bear_paw":
        base = hx("#3b2616"); claw = hx("#d9cdb6")
        def f(i, j, w, h):
            n = hnoise(i, j, seed)
            c = mix(base, hx("#553722"), 0.3 + 0.4 * n)
            if face in ("front", "back") and j >= h - 1 and i % 2 == 0:
                c = claw
            return c + (255,)
        fill(f)
    elif role == "bear_ear":
        base = hx("#4e3220"); inner = hx("#b98e7c")
        def f(i, j, w, h):
            c = base
            if face == "front" and 0 < i < w - 1 and 0 < j < h - 1:
                c = inner
            return mul(c, 0.92 + 0.15 * hnoise(i, j, seed)) + (255,)
        fill(f)
    elif role == "bear_eye":
        def f(i, j, w, h):
            if i == 0 and j == 0:
                return (255, 214, 120, 255)
            if j == 0:
                return (180, 120, 30, 255)
            return (20, 12, 8, 255)
        fill(f)
    elif role == "bear_nose":
        fill(lambda i, j, w, h: (26, 18, 14, 255))

    # ── 멧돼지 ────────────────────────────────────
    elif role == "boar_hide":
        base = hx("#4a382c"); dark = hx("#2b1f18"); light = hx("#6d5544")
        def f(i, j, w, h):
            n = hnoise(i, j // 2, seed)
            c = mix(dark, base, 0.3 + 0.55 * n)
            if (i + (cube.origin[2] // 2)) % 4 == 0:
                c = mix(c, light, 0.3)
            if j > h - 3:
                c = mul(c, 0.82)
            if j < 2:
                c = mul(c, 1.07)
            return mul(c, 0.92 + 0.16 * hnoise(i, j, seed + 5)) + (255,)
        fill(f)
    elif role == "boar_mane":
        base = hx("#241a15"); light = hx("#4a392e")
        def f(i, j, w, h):
            n = hnoise(i, j, seed)
            c = mix(base, light, 0.15 + 0.5 * n)
            # 뻣뻣한 갈기 결
            if (i + j) % 2 == 0:
                c = mix(c, hx("#5e4a3b"), 0.35)
            if j == 0:
                c = mix(c, hx("#7a6555"), 0.35)
            return c + (255,)
        fill(f)
    elif role == "boar_snout":
        base = hx("#c58d78"); dark = hx("#8a5d4f"); hole = hx("#3a201a")
        def f(i, j, w, h):
            n = hnoise(i, j, seed)
            c = mix(base, dark, 0.2 + 0.35 * n)
            if face == "front":
                # 콧구멍 두 개
                holes = [(max(1, w // 4), h // 2), (w - 1 - max(1, w // 4), h // 2)]
                for (hx0, hy0) in holes:
                    if hx0 - (1 if w >= 5 else 0) <= i <= hx0 and hy0 - (1 if h >= 5 else 0) <= j <= hy0:
                        c = hole
            return c + (255,)
        fill(f)
    elif role == "boar_tusk":
        base = hx("#efe6cf"); dark = hx("#b9ab88")
        def f(i, j, w, h):
            v = j / max(1, h - 1)
            return mul(mix(base, dark, 0.15 + 0.5 * v), 0.95 + 0.1 * hnoise(i, j, seed)) + (255,)
        fill(f)
    elif role == "boar_eye":
        def f(i, j, w, h):
            if i == 0 and j == 0:
                return (255, 176, 80, 255)
            return (26, 10, 8, 255)
        fill(f)

    # ── 균사체 포자 군주 ────────────────────────────
    elif role == "lord_cap_top":
        base = hx("#7a1f45"); dark = hx("#3d0e2a"); light = hx("#c23a6e"); glow = hx("#ff7ad0")
        def f(i, j, w, h):
            n = hnoise(i, j, seed)
            d = math.hypot(i - w * 0.5, j - h * 0.5) / max(w, h)
            c = mix(dark, base, 0.35 + 0.5 * n)
            # 동심원 균사 고리
            c = mix(c, light, 0.3 * max(0.0, math.cos(d * 24.0)))
            # 발광 포자 반점
            for (sx, sy, r) in [(w * 0.24, h * 0.26, 5.5), (w * 0.68, h * 0.2, 4.4), (w * 0.5, h * 0.52, 6.5), (w * 0.8, h * 0.62, 4.2), (w * 0.18, h * 0.68, 4.6), (w * 0.56, h * 0.84, 4.0), (w * 0.32, h * 0.46, 2.8), (w * 0.86, h * 0.38, 2.4)]:
                dd = math.hypot(i - sx, j - sy)
                if dd <= r:
                    c = mix(c, glow, 0.85 if dd <= r - 1.6 else 0.5)
                    if dd <= r * 0.45:
                        c = mix(c, hx("#ffe0f4"), 0.8)
            return mul(c, 0.94 + 0.12 * n) + (255,)
        fill(f)
    elif role == "lord_cap_side":
        base = hx("#6a1a3e"); dark = hx("#2e0a20"); light = hx("#b23668"); glow = hx("#ff7ad0")
        def f(i, j, w, h):
            v = j / max(1, h - 1)
            n = hnoise(i, j, seed + 2)
            c = mix(light, dark, 0.1 + 0.85 * v)
            c = mix(c, base, 0.3 * n)
            # 옆면 발광 반점
            if hnoise(i // 5, j // 5, seed + 31) > 0.8 and 2 <= j <= h - 4:
                c = mix(c, glow, 0.7)
            if j >= h - 3:
                c = mul(c, 0.7)
            # 세로 주름
            if (i + cube.origin[0]) % 6 == 0:
                c = mul(c, 0.86)
            return c + (255,)
        fill(f)
    elif role == "lord_cap_under":
        gill = hx("#ff8fd8"); dark = hx("#5c1640"); mid = hx("#a52f6e")
        def f(i, j, w, h):
            c = gill if (i % 4 == 0) else (mid if (i % 4 == 2) else dark)
            if j < 2:
                c = mix(c, hx("#ffd0ee"), 0.25)
            return mul(c, 0.86 + 0.18 * hnoise(i, j, seed)) + (255,)
        fill(f)
    elif role == "lord_stem":
        base = hx("#c9a6c4"); dark = hx("#7a5a80"); light = hx("#ead2e6"); vein = hx("#5b2a5e")
        def f(i, j, w, h):
            n = hnoise(i, j // 3, seed)
            c = mix(dark, base, 0.35 + 0.55 * n)
            if (i + (j // 5)) % 7 == 0:
                c = mix(c, light, 0.4)
            if hnoise(i // 2, j // 4, seed + 77) > 0.88:
                c = mix(c, vein, 0.5)
            if j > h - 4:
                c = mul(c, 0.82)
            return c + (255,)
        fill(f)
    elif role == "lord_face":
        base = hx("#d4b3cf"); dark = hx("#8a6791"); light = hx("#f0dceb"); vein = hx("#7b2d6b")
        def f(i, j, w, h):
            n = hnoise(i, j, seed)
            c = mix(dark, base, 0.4 + 0.5 * n)
            # 이마 주름
            if j % 7 == 0 and j < h * 0.55:
                c = mix(c, vein, 0.35)
            if hnoise(i // 3, j // 3, seed + 13) > 0.9:
                c = mix(c, light, 0.45)
            return c + (255,)
        fill(f)
    elif role == "lord_eye":
        def f(i, j, w, h):
            # 6x6 발광 눈 — 바깥 마젠타, 가운데 흰빛 코어
            cx, cy = (w - 1) / 2.0, (h - 1) / 2.0
            d = math.hypot(i - cx, j - cy)
            if d <= 1.2:
                return (255, 240, 252, 255)
            if d <= 2.0:
                return (255, 122, 208, 255)
            if d <= 2.8:
                return (200, 46, 130, 255)
            return (58, 12, 42, 255)
        fill(f)
    elif role == "lord_arm":
        base = hx("#6a3e5e"); dark = hx("#371c35"); light = hx("#9a6a8c"); glow = hx("#e05aa6")
        def f(i, j, w, h):
            n = hnoise(i, j // 2, seed)
            c = mix(dark, base, 0.3 + 0.55 * n)
            if (i + (cube.origin[1] // 3)) % 5 == 0:
                c = mix(c, light, 0.35)
            if hnoise(i // 3, j // 3, seed + 51) > 0.88:
                c = mix(c, glow, 0.5)
            if j > h - 4:
                c = mul(c, 0.8)
            return c + (255,)
        fill(f)
    elif role == "lord_fist":
        base = hx("#5b3252"); dark = hx("#2c1529"); light = hx("#8f5c80")
        def f(i, j, w, h):
            n = hnoise(i, j, seed)
            c = mix(dark, base, 0.3 + 0.55 * n)
            # 손가락 마디 홈
            if j % 4 == 2:
                c = mul(c, 0.78)
            if i > w - 4:
                c = mix(c, light, 0.35)
            return c + (255,)
        fill(f)
    elif role == "lord_leg":
        base = hx("#5e3a58"); dark = hx("#321a31"); light = hx("#8c5f86")
        def f(i, j, w, h):
            n = hnoise(i, j // 2, seed)
            c = mix(dark, base, 0.3 + 0.55 * n)
            if (i + (cube.origin[0] // 2)) % 6 == 0:
                c = mix(c, light, 0.3)
            if j > h - 4:
                c = mul(c, 0.8)
            return c + (255,)
        fill(f)
    elif role == "lord_pod":
        base = hx("#ff7ad0"); dark = hx("#a52f6e"); light = hx("#ffe0f4")
        def f(i, j, w, h):
            d = math.hypot(i - (w - 1) / 2.0, j - (h - 1) / 2.0) / max(1.0, max(w, h) / 2.0)
            c = mix(light, base, min(1.0, d * 1.3))
            c = mix(c, dark, max(0.0, d - 0.6))
            return c + (255,)
        fill(f)
    elif role == "lord_brow":
        base = hx("#4f2450"); light = hx("#8a4e7e")
        def f(i, j, w, h):
            return mul(mix(base, light, 0.2 + 0.4 * hnoise(i, j, seed)), 0.95 + 0.1 * hnoise(i, j, seed + 1)) + (255,)
        fill(f)
    # ── 균사체 공포 기사왕 (Mycelium Dread Knight) ───────────────
    elif role in ("knight_plate", "knight_plate_dark", "knight_plate_light", "knight_pauldron", "knight_gauntlet", "knight_boot", "knight_helm"):
        palette = {
            "knight_plate": ("#4b535c", "#2b3138", "#81909d"),
            "knight_plate_dark": ("#383e46", "#22262c", "#5c6772"),
            "knight_plate_light": ("#616d78", "#39414a", "#99a7b5"),
            "knight_pauldron": ("#4e5861", "#2d333a", "#8796a4"),
            "knight_gauntlet": ("#444c54", "#272c31", "#74818e"),
            "knight_boot": ("#3f464e", "#24292e", "#6e7a86"),
            "knight_helm": ("#4a525b", "#2a3036", "#85929f"),
        }[role]
        base, dark, light = hx(palette[0]), hx(palette[1]), hx(palette[2])
        moss = hx("#5b6b34"); moss2 = hx("#7d8f4a"); rust = hx("#6e4a32"); rune = hx("#ff5ad0")
        def f(i, j, w, h):
            n = hnoise(i, j, seed)
            c = mix(dark, base, 0.3 + 0.55 * n)
            # 판금 이음매
            if h >= 6 and j % 5 == 4:
                c = mul(c, 0.72)
            # 가장자리 하이라이트
            if j == 0 or i == 0:
                c = mix(c, light, 0.38)
            if j == h - 1:
                c = mul(c, 0.75)
            # 녹슨 흔적
            if hnoise(i // 2, j // 2, seed + 17) > 0.86:
                c = mix(c, rust, 0.45)
            # 이끼 낀 부분
            if hnoise(i // 3, j // 3, seed + 71) > (0.85 if role != "knight_plate_dark" else 0.9):
                c = mix(c, moss if hnoise(i, j, seed + 3) > 0.4 else moss2, 0.6)
            # 발광 룬 각인 (희미한 마젠타)
            if role == "knight_pauldron" and (i + j * 2) % 9 == 0 and hnoise(i, j, seed + 9) > 0.55:
                c = mix(c, rune, 0.6)
            return mul(c, 0.93 + 0.14 * hnoise(i, j, seed + 21)) + (255,)
        fill(f)
    elif role == "knight_visor":
        def f(i, j, w, h):
            n = hnoise(i, j, seed)
            c = mix(hx("#05080a"), hx("#10181c"), n)
            if face == "front":
                # 발광 청록 눈 2개 (12 x 5 → 왼쪽 2..4, 오른쪽 7..9 / 행 1..3)
                eyes = [(2, 4), (7, 9)]
                for (a, b) in eyes:
                    if a <= i <= b and 1 <= j <= 3:
                        edge = (i == a or i == b or j == 1 or j == 3)
                        if i == a + 1 and j == 2:
                            c = hx("#ecfffb")
                        elif edge:
                            c = hx("#27b9ae")
                        else:
                            c = hx("#63f6e8")
                    elif a - 1 <= i <= b + 1 and 0 <= j <= 4:
                        c = mix(c, hx("#0f4a4a"), 0.5)
            return c + (255,)
        fill(f)
    elif role == "knight_rune":
        def f(i, j, w, h):
            cx, cy = (w - 1) / 2.0, (h - 1) / 2.0
            d = abs(i - cx) / max(1.0, w / 2.0) + abs(j - cy) / max(1.0, h / 2.0)
            if d <= 0.3:
                return (255, 224, 246, 255)
            if d <= 0.62:
                return (255, 106, 212, 255)
            if d <= 0.9:
                return (176, 40, 120, 255)
            return (44, 26, 42, 255)
        fill(f)
    elif role in ("knight_moss", "knight_cloth", "knight_cape"):
        if role == "knight_cape":
            base, dark, light = hx("#3d4d26"), hx("#222c15"), hx("#6d8040")
        elif role == "knight_cloth":
            base, dark, light = hx("#2f3a20"), hx("#1b2212"), hx("#5a6b38")
        else:
            base, dark, light = hx("#495a2c"), hx("#2a3518"), hx("#7b8f49")
        def f(i, j, w, h):
            n = hnoise(i, j // 2, seed)
            c = mix(dark, base, 0.3 + 0.5 * n)
            if (i + (cube.origin[2] // 2)) % 4 == 0:
                c = mix(c, light, 0.35)
            if j >= h - 2:
                c = mul(c, 0.68)
            if j < 2:
                c = mul(c, 1.08)
            # 낡아서 찢어진 이끼 결
            if hnoise(i // 2, j, seed + 55) > 0.85:
                c = mix(c, hx("#8fa35a"), 0.45)
            if role == "knight_cape" and j > h * 0.55 and hnoise(i, j // 2, seed + 9) > 0.86:
                c = mul(c, 0.6)
            return mul(c, 0.92 + 0.14 * hnoise(i, j, seed + 3)) + (255,)
        fill(f)
    elif role == "kcap_top":
        base = hx("#8f5878"); dark = hx("#5a344b"); light = hx("#bb82a3"); spot = hx("#f2e0ea")
        def f(i, j, w, h):
            n = hnoise(i, j, seed)
            c = mix(dark, base, 0.35 + 0.5 * n)
            d = math.hypot(i - w * 0.5, j - h * 0.5) / max(w, h)
            c = mix(c, light, 0.25 * max(0.0, math.cos(d * 22.0)))
            for (sx, sy, r) in [(w * 0.25, h * 0.28, 5.0), (w * 0.68, h * 0.22, 4.0), (w * 0.5, h * 0.54, 5.6), (w * 0.8, h * 0.65, 3.8), (w * 0.2, h * 0.7, 4.0), (w * 0.55, h * 0.85, 3.4)]:
                dd = math.hypot(i - sx, j - sy)
                if dd <= r:
                    c = mix(c, spot, 0.88 if dd <= r - 1.3 else 0.5)
                elif dd <= r + 1.4:
                    c = mix(c, light, 0.4)
            return mul(c, 0.93 + 0.13 * n) + (255,)
        fill(f)
    elif role == "kcap_side":
        base = hx("#82536f"); dark = hx("#48283e"); light = hx("#b07b9c"); spot = hx("#f2e0ea")
        def f(i, j, w, h):
            v = j / max(1, h - 1)
            n = hnoise(i, j, seed + 4)
            c = mix(light, dark, 0.15 + 0.8 * v)
            c = mix(c, base, 0.3 * n)
            if hnoise(i // 4, j // 4, seed + 41) > 0.8 and 1 <= j <= h - 3:
                c = mix(c, spot, 0.8)
            if j >= h - 2:
                c = mul(c, 0.68)
            if (i + cube.origin[0]) % 7 == 0:
                c = mul(c, 0.85)
            return c + (255,)
        fill(f)
    elif role == "kcap_under":
        gill = hx("#f07ab4"); dark = hx("#5a1c3e"); mid = hx("#a8326c")
        def f(i, j, w, h):
            c = gill if (i % 4 == 0) else (mid if (i % 4 == 2) else dark)
            if j < 2:
                c = mix(c, hx("#ffd0ee"), 0.3)
            return mul(c, 0.86 + 0.18 * hnoise(i, j, seed)) + (255,)
        fill(f)
    elif role == "sword_blade":
        base = hx("#454d55"); dark = hx("#252a2f"); light = hx("#a2b0bd"); rust = hx("#8a5c3e"); moss = hx("#6c7f3d")
        def f(i, j, w, h):
            n = hnoise(i, j, seed)
            c = mix(dark, base, 0.3 + 0.55 * n)
            if i == 0 or i == w - 1:
                c = mix(c, light, 0.55)
            if i == 1 or i == w - 2:
                c = mix(c, base, 0.5)
            if hnoise(i, j // 2, seed + 23) > 0.88:
                c = mix(c, rust, 0.55)
            if hnoise(i // 2, j // 3, seed + 91) > 0.85:
                c = mix(c, moss, 0.5)
            return mul(c, 0.92 + 0.14 * n) + (255,)
        fill(f)
    elif role == "sword_core":
        def f(i, j, w, h):
            n = hnoise(i, j, seed)
            if i == 0 or i == w - 1:
                return (150, 32, 110, 255)
            c = mix(hx("#ff6ad4"), hx("#ffd6f2"), 0.35 + 0.5 * n) if i == w // 2 else hx("#e04fb8")
            if j % 6 == 0:
                c = hx("#fff0fb")
            return c + (255,)
        fill(f)
    elif role == "sword_guard":
        base = hx("#3a3f45"); dark = hx("#1f2327"); light = hx("#7c8791"); gem = hx("#ff6ad4")
        def f(i, j, w, h):
            n = hnoise(i, j, seed)
            c = mix(dark, base, 0.3 + 0.5 * n)
            if j == 0 or i == 0 or i == w - 1:
                c = mix(c, light, 0.45)
            if hnoise(i // 2, j // 2, seed + 31) > 0.86:
                c = mix(c, hx("#5b6b34"), 0.5)
            if h >= 4 and (i + j) % 7 == 0:
                c = mix(c, gem, 0.55)
            return c + (255,)
        fill(f)
    elif role == "sword_gem":
        def f(i, j, w, h):
            cx, cy = (w - 1) / 2.0, (h - 1) / 2.0
            d = abs(i - cx) / max(1.0, w / 2.0) + abs(j - cy) / max(1.0, h / 2.0)
            if d <= 0.28:
                return (255, 235, 250, 255)
            if d <= 0.6:
                return (255, 106, 212, 255)
            if d <= 0.95:
                return (170, 38, 122, 255)
            return (40, 20, 36, 255)
        fill(f)
    elif role == "sword_hilt":
        base = hx("#2e2b30"); light = hx("#5a5560"); moss = hx("#5b6b34")
        def f(i, j, w, h):
            c = base if (j % 2 == 0) else mix(base, light, 0.4)
            if hnoise(i, j, seed) > 0.84:
                c = mix(c, moss, 0.5)
            return c + (255,)
        fill(f)
    else:
        # 기본 — 분홍 체크 무늬 (역할 누락 확인용)
        fill(lambda i, j, w, h: (255, 0, 255, 255) if (i + j) % 2 == 0 else (0, 0, 0, 255))

    # 안 쓰는 면은 기본 채움 (top/bottom/back 등 이미 위에서 처리 안 한 경우)
    for j in range(h):
        for i in range(w):
            if px[j][i][3] == 0:
                px[j][i] = (120, 90, 80, 255)
    return px


def build_texture(model: ModelDef):
    pack_uvs(model)
    img = Image.new("RGBA", (model.tex_w, model.tex_h), (0, 0, 0, 0))
    px = img.load()
    for c in model.cubes():
        dx, dy, dz = c.size
        u, v = c.uv
        rects = face_rects(u, v, dx, dy, dz)
        for face, (fx, fy, fw, fh) in rects.items():
            if fw <= 0 or fh <= 0:
                continue
            data = paint_face(c.role, face, fw, fh, c, model.name)
            for j in range(fh):
                for i in range(fw):
                    px[fx + i, fy + j] = data[j][i]
    return img


# ────────────────────────────────────────────────────────────────
#  .geo.json 출력
# ────────────────────────────────────────────────────────────────
def export_geo(model: ModelDef):
    pack_uvs(model)
    bones = []
    for b in model.bones:
        jb = {
            "name": b.name,
            "pivot": list(b.pivot),
        }
        if b.parent:
            jb["parent"] = b.parent
        jb["cubes"] = []
        for c in b.cubes:
            cube = {
                "origin": list(c.origin),
                "size": list(c.size),
                "uv": list(c.uv),
            }
            if c.mirror:
                cube["mirror"] = True
            if c.inflate:
                cube["inflate"] = c.inflate
            jb["cubes"].append(cube)
        bones.append(jb)
    ys = []
    for c in model.cubes():
        ys.append(c.origin[1] + c.size[1])
    top = max(ys)
    geo = {
        "format_version": "1.12.0",
        "minecraft:geometry": [
            {
                "description": {
                    "identifier": f"geometry.{model.name}",
                    "texture_width": model.tex_w,
                    "texture_height": model.tex_h,
                    "visible_bounds_width": 4,
                    "visible_bounds_height": 4,
                    "visible_bounds_offset": [0, 1.5, 0],
                },
                "bones": bones,
            }
        ],
    }
    out = RES / f"geo/entity/{model.name}.geo.json"
    out.write_text(json.dumps(geo, ensure_ascii=False, indent=1), encoding="utf-8")
    return out


def export_anim(model: ModelDef):
    doc = {"format_version": "1.8.0", "animations": model.anims}
    out = RES / f"animations/entity/{model.name}.animation.json"
    out.write_text(json.dumps(doc, ensure_ascii=False, indent=1), encoding="utf-8")
    return out


# ────────────────────────────────────────────────────────────────
#  프리뷰 렌더 (정면 + 측면, 정투영 · 텍스처 매핑 · 깊이 정렬)
# ────────────────────────────────────────────────────────────────
def render_view(model: ModelDef, tex: Image.Image, view: str, scale: float, pad_top=0, bg=None):
    """view='front' (카메라 -Z → +Z) 또는 'side' (카메라 +X → -X)."""
    cubes = model.cubes()
    # 월드 경계
    min_x = min(c.origin[0] for c in cubes)
    max_x = max(c.origin[0] + c.size[0] for c in cubes)
    min_y = 0
    max_y = max(c.origin[1] + c.size[1] for c in cubes)
    min_z = min(c.origin[2] for c in cubes)
    max_z = max(c.origin[2] + c.size[2] for c in cubes)
    if view == "front":
        width_px = int((max_x - min_x) * scale) + 24
        height_px = int((max_y - min_y) * scale) + 24
    else:
        width_px = int((max_z - min_z) * scale) + 24
        height_px = int((max_y - min_y) * scale) + 24
    canvas = Image.new("RGBA", (width_px, height_px), bg or (0, 0, 0, 0))
    draw = ImageDraw.Draw(canvas)

    # 면 목록 — view 별로 카메라에 보이는 면만
    faces = []
    for c in cubes:
        dx, dy, dz = c.size
        x0, y0, z0 = c.origin
        rects = face_rects(c.uv[0], c.uv[1], dx, dy, dz)
        if view == "front":
            # 카메라 -Z → +Z : 근접 = z0 작은 쪽. 보이는 면 = front(z = z0)
            faces.append((c, "front", z0, z0 + dz))
        else:
            # 카메라 +X → -X : 근접 = x0+dx 큰 쪽. 보이는 면 = right(x = x0+dx)
            faces.append((c, "right", x0, x0 + dx))
    # 멀리 → 가깝게 정렬
    if view == "front":
        faces.sort(key=lambda t: -t[2])  # 큰 z(먼 값)부터
    else:
        faces.sort(key=lambda t: t[3])   # 작은 x(먼 값)부터

    for (c, face, near_d, far_d) in faces:
        dx, dy, dz = c.size
        x0, y0, z0 = c.origin
        fx, fy, fw, fh = face_rects(c.uv[0], c.uv[1], dx, dy, dz)[face]
        crop = tex.crop((fx, fy, fx + fw, fy + fh)).convert("RGBA")
        if view == "front":
            # screen x: -X → 오른쪽? 카메라가 -Z 에서 +Z 를 보면 화면 오른쪽 = -X
            sx0 = 12 + (-(x0 + dx) - (-max_x)) * scale
            sy0 = pad_top + 12 + (max_y - (y0 + dy)) * scale
            w = dx * scale; h = dy * scale
        else:
            # 카메라 +X 에서 -X 를 보면 화면 오른쪽 = +Z? (forward=-X, up=+Y → right = forward×up = (-X)×Y = -Z ... )
            # 좌우대칭 확인용이므로 +Z 가 오른쪽이 되게 그린다.
            sx0 = 12 + (z0 - min_z) * scale
            sy0 = pad_top + 12 + (max_y - (y0 + dy)) * scale
            w = dz * scale; h = dy * scale
        crop = crop.resize((max(1, int(round(w))), max(1, int(round(h)))), Image.NEAREST)
        canvas.alpha_composite(crop, (int(round(sx0)), int(round(sy0))))
    return canvas


def make_preview(models, textures):
    # 각 열: 이름 | 정면 | 측면
    cols = 3
    cell_w = 420
    cell_h = 430
    title_h = 56
    row_h = title_h + cell_h
    W = cell_w * cols
    H = row_h * len(models)
    sheet = Image.new("RGBA", (W, H), (118, 126, 136, 255))
    d = ImageDraw.Draw(sheet)
    font = None
    for fp in ("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
               "/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc",
               "/workspace/work/Create_cataclysm/pack/kubejs/assets/minecraft/font/korean.ttf"):
        if os.path.exists(fp):
            try:
                font = ImageFont.truetype(fp, 22)
                break
            except Exception:
                pass
    if font is None:
        font = ImageFont.load_default()

    for r, m in enumerate(models):
        tex = textures[m.name]
        cubes = m.cubes()
        top = max(c.origin[1] + c.size[1] for c in cubes)
        bottom = min(c.origin[1] for c in cubes)
        span = top - bottom
        scale = min((cell_h - 40) / span, (cell_w - 30) / max(1, max(
            max(c.origin[0] + c.size[0] for c in cubes) - min(c.origin[0] for c in cubes),
            max(c.origin[2] + c.size[2] for c in cubes) - min(c.origin[2] for c in cubes),
        )))
        f = render_view(m, tex, "front", scale)
        s = render_view(m, tex, "side", scale)
        row_top = r * row_h
        y0 = row_top + title_h
        # 라벨
        d.rectangle([0, row_top, W, row_top + title_h - 1], fill=(30, 33, 39, 255))
        d.text((16, row_top + 14), f"{m.name}  (hitbox {m.hitbox[0]} x {m.hitbox[1]})   FRONT  |  SIDE", font=font, fill=(240, 240, 245, 255))
        # 정면
        sheet.alpha_composite(f, (40, y0 + (cell_h - f.height) // 2))
        # 측면
        sheet.alpha_composite(s, (cell_w + 40, y0 + (cell_h - s.height) // 2))
        # 분할선
        d.line([(cell_w, row_top), (cell_w, row_top + row_h)], fill=(40, 44, 50, 255), width=2)
        d.line([(cell_w * 2, row_top), (cell_w * 2, row_top + row_h)], fill=(40, 44, 50, 255), width=2)
        d.line([(0, row_top), (W, row_top)], fill=(40, 44, 50, 255), width=1)
    PREVIEW.parent.mkdir(parents=True, exist_ok=True)
    sheet.convert("RGB").save(PREVIEW, quality=95)
    return PREVIEW


# ────────────────────────────────────────────────────────────────
#  애니메이션 정의 도우미
# ────────────────────────────────────────────────────────────────
def rot(seq):
    return {"rotation": seq}


def pos(seq):
    return {"position": seq}


def loop_anim(length, bones):
    return {"loop": True, "animation_length": length, "bones": bones}


def once_anim(length, bones, hold=False):
    a = {"loop": "hold_on_last_frame" if hold else False, "animation_length": length, "bones": bones}
    return a


def sporeling_anims(h=1.0, bounce=0.8):
    """포자쟁이 공통 — idle(호흡·갓 흔들림) / walk(콩콩) / attack(머리 박기) / hurt / death."""
    L = 2.0
    idle = loop_anim(L, {
        "body": pos({"0.0": [0, 0, 0], "1.0": [0, 0.35 * bounce, 0], "2.0": [0, 0, 0]}),
        "cap": rot({"0.0": [0, 0, 0], "0.5": [2.5, 0, 1.5], "1.0": [-1.5, 0, -1.5], "1.5": [2.0, 0, 1.0], "2.0": [0, 0, 0]}),
        "armLeft": rot({"0.0": [0, 0, 6], "1.0": [6, 0, 10], "2.0": [0, 0, 6]}),
        "armRight": rot({"0.0": [0, 0, -6], "1.0": [6, 0, -10], "2.0": [0, 0, -6]}),
    })
    walk = loop_anim(0.8, {
        "body": pos({"0.0": [0, 0, 0], "0.2": [0, 0.7 * h, 0], "0.4": [0, 0, 0], "0.6": [0, 0.7 * h, 0], "0.8": [0, 0, 0]}),
        "legLeft": rot({"0.0": [28, 0, 0], "0.4": [-28, 0, 0], "0.8": [28, 0, 0]}),
        "legRight": rot({"0.0": [-28, 0, 0], "0.4": [28, 0, 0], "0.8": [-28, 0, 0]}),
        "armLeft": rot({"0.0": [-24, 0, 8], "0.4": [24, 0, 8], "0.8": [-24, 0, 8]}),
        "armRight": rot({"0.0": [24, 0, -8], "0.4": [-24, 0, -8], "0.8": [24, 0, -8]}),
        "cap": rot({"0.0": [3, 0, 0], "0.4": [-3, 0, 0], "0.8": [3, 0, 0]}),
    })
    attack = once_anim(0.45, {
        "body": rot({"0.0": [0, 0, 0], "0.15": [-14, 0, 0], "0.3": [18, 0, 0], "0.45": [0, 0, 0]}),
        "cap": rot({"0.0": [0, 0, 0], "0.15": [12, 0, 0], "0.3": [-12, 0, 0], "0.45": [0, 0, 0]}),
        "armLeft": rot({"0.0": [0, 0, 6], "0.15": [-55, 0, 10], "0.3": [45, 0, -4], "0.45": [0, 0, 6]}),
        "armRight": rot({"0.0": [0, 0, -6], "0.15": [-55, 0, -10], "0.3": [45, 0, 4], "0.45": [0, 0, -6]}),
    })
    hurt = once_anim(0.3, {
        "body": rot({"0.0": [0, 0, 0], "0.1": [-16, 0, 6], "0.3": [0, 0, 0]}),
        "cap": rot({"0.0": [0, 0, 0], "0.1": [14, 0, -8], "0.3": [0, 0, 0]}),
        "armLeft": rot({"0.0": [0, 0, 6], "0.1": [-30, 0, 30], "0.3": [0, 0, 6]}),
        "armRight": rot({"0.0": [0, 0, -6], "0.1": [-30, 0, -30], "0.3": [0, 0, -6]}),
    })
    death = once_anim(0.8, {
        "body": rot({"0.0": [0, 0, 0], "0.3": [-25, 0, 0], "0.8": [-88, 0, 0]}),
        "cap": rot({"0.0": [0, 0, 0], "0.5": [25, 0, 0], "0.8": [15, 0, 0]}),
        "armLeft": rot({"0.0": [0, 0, 6], "0.4": [-60, 0, 40], "0.8": [-40, 0, 70]}),
        "armRight": rot({"0.0": [0, 0, -6], "0.4": [-60, 0, -40], "0.8": [-40, 0, -70]}),
        "legLeft": rot({"0.0": [0, 0, 0], "0.6": [-30, 0, 0], "0.8": [-40, 0, 0]}),
        "legRight": rot({"0.0": [0, 0, 0], "0.6": [-30, 0, 0], "0.8": [-40, 0, 0]}),
    }, hold=True)
    return {"idle": idle, "walk": walk, "attack": attack, "hurt": hurt, "death": death}


def quadruped_anims(scale_walk=1.0, head_bob=4.0, tail=True):
    idle = loop_anim(2.4, {
        "body": pos({"0.0": [0, 0, 0], "1.2": [0, 0.4, 0], "2.4": [0, 0, 0]}),
        "head": rot({"0.0": [0, 0, 0], "0.8": [4, -5, 0], "1.6": [-3, 5, 0], "2.4": [0, 0, 0]}),
        **({"tail": rot({"0.0": [0, 0, 0], "0.6": [0, 12, 0], "1.2": [0, -12, 0], "1.8": [0, 12, 0], "2.4": [0, 0, 0]})} if tail else {}),
    })
    T = 0.8
    walk = loop_anim(T, {
        "body": pos({"0.0": [0, 0, 0], "0.2": [0, 0.5, 0], "0.4": [0, 0, 0], "0.6": [0, 0.5, 0], "0.8": [0, 0, 0]}),
        "head": rot({"0.0": [-head_bob * 0.3, 0, 0], "0.2": [head_bob, 0, 0], "0.4": [-head_bob * 0.3, 0, 0], "0.6": [head_bob, 0, 0], "0.8": [-head_bob * 0.3, 0, 0]}),
        "legFL": rot({"0.0": [32 * scale_walk, 0, 0], "0.4": [-32 * scale_walk, 0, 0], "0.8": [32 * scale_walk, 0, 0]}),
        "legBR": rot({"0.0": [32 * scale_walk, 0, 0], "0.4": [-32 * scale_walk, 0, 0], "0.8": [32 * scale_walk, 0, 0]}),
        "legFR": rot({"0.0": [-32 * scale_walk, 0, 0], "0.4": [32 * scale_walk, 0, 0], "0.8": [-32 * scale_walk, 0, 0]}),
        "legBL": rot({"0.0": [-32 * scale_walk, 0, 0], "0.4": [32 * scale_walk, 0, 0], "0.8": [-32 * scale_walk, 0, 0]}),
        **({"tail": rot({"0.0": [0, -10, 0], "0.4": [0, 10, 0], "0.8": [0, -10, 0]})} if tail else {}),
    })
    attack = once_anim(0.5, {
        "body": rot({"0.0": [0, 0, 0], "0.15": [-10, 0, 0], "0.3": [12, 0, 0], "0.5": [0, 0, 0]}),
        "head": rot({"0.0": [0, 0, 0], "0.15": [18, 0, 0], "0.3": [-22, 0, 0], "0.5": [0, 0, 0]}),
        "legFL": rot({"0.0": [0, 0, 0], "0.15": [-28, 0, 0], "0.3": [26, 0, 0], "0.5": [0, 0, 0]}),
        "legFR": rot({"0.0": [0, 0, 0], "0.15": [-28, 0, 0], "0.3": [26, 0, 0], "0.5": [0, 0, 0]}),
    })
    hurt = once_anim(0.35, {
        "body": rot({"0.0": [0, 0, 0], "0.1": [-10, 0, 5], "0.35": [0, 0, 0]}),
        "head": rot({"0.0": [0, 0, 0], "0.1": [14, 8, 0], "0.35": [0, 0, 0]}),
    })
    death = once_anim(1.0, {
        "body": rot({"0.0": [0, 0, 0], "0.35": [0, 0, 38], "1.0": [0, 0, 88]}),
        "head": rot({"0.0": [0, 0, 0], "0.3": [0, 0, -15], "1.0": [0, 0, -25]}),
        "legFL": rot({"0.0": [0, 0, 0], "0.5": [0, 0, -35], "1.0": [0, 0, -55]}),
        "legFR": rot({"0.0": [0, 0, 0], "0.5": [0, 0, -35], "1.0": [0, 0, -55]}),
        "legBL": rot({"0.0": [0, 0, 0], "0.5": [0, 0, 35], "1.0": [0, 0, 50]}),
        "legBR": rot({"0.0": [0, 0, 0], "0.5": [0, 0, 35], "1.0": [0, 0, 50]}),
    }, hold=True)
    return {"idle": idle, "walk": walk, "attack": attack, "hurt": hurt, "death": death}


def lord_anims():
    """균사체 공포 기사왕 — idle(검을 짚고 묵직한 호흡 + 망토 살랑임) / walk(중갑 보행)
    / attack(대검 크게 횡베기 → 내려찍기) / hurt / death."""
    idle = loop_anim(3.2, {
        "body": pos({"0.0": [0, 0, 0], "1.6": [0, 0.8, 0], "3.2": [0, 0, 0]}),
        "head": rot({"0.0": [0, 0, 0], "1.0": [2.0, 5, 0], "2.2": [-1.5, -5, 0], "3.2": [0, 0, 0]}),
        "cap": rot({"0.0": [0, 0, 0], "0.8": [2.0, 0, 1.5], "1.6": [-1.5, 0, -1.5], "2.4": [1.5, 0, 1.0], "3.2": [0, 0, 0]}),
        "armLeft": rot({"0.0": [0, 0, 3], "1.6": [4, 0, 6], "3.2": [0, 0, 3]}),
        "armRight": rot({"0.0": [-4, 0, -6], "1.6": [2, 0, -8], "3.2": [-4, 0, -6]}),
        "cape": rot({"0.0": [4, 0, 1.5], "0.8": [8, 0, -2], "1.6": [5, 0, 2.5], "2.4": [9, 0, -1.5], "3.2": [4, 0, 1.5]}),
        "sword": rot({"0.0": [0, 0, 0], "1.6": [1.5, 0, 0], "3.2": [0, 0, 0]}),
    })
    walk = loop_anim(1.4, {
        "body": pos({"0.0": [0, 0, 0], "0.35": [0, 1.6, 0], "0.7": [0, 0, 0], "1.05": [0, 1.6, 0], "1.4": [0, 0, 0]}),
        "body_rot": rot({"0.0": [4, 0, 0], "0.7": [-2, 0, 0], "1.4": [4, 0, 0]}),
        "head": rot({"0.0": [-2, 0, 0], "0.7": [2, 0, 0], "1.4": [-2, 0, 0]}),
        "cap": rot({"0.0": [2.5, 0, 1.5], "0.7": [-2.5, 0, -1.5], "1.4": [2.5, 0, 1.5]}),
        "legLeft": rot({"0.0": [22, 0, 0], "0.7": [-22, 0, 0], "1.4": [22, 0, 0]}),
        "legRight": rot({"0.0": [-22, 0, 0], "0.7": [22, 0, 0], "1.4": [-22, 0, 0]}),
        "armLeft": rot({"0.0": [-12, 0, 4], "0.7": [12, 0, 4], "1.4": [-12, 0, 4]}),
        "armRight": rot({"0.0": [6, 0, -5], "0.7": [-6, 0, -5], "1.4": [6, 0, -5]}),
        "cape": rot({"0.0": [10, 0, 3], "0.7": [6, 0, -3], "1.4": [10, 0, 3]}),
    })
    # walk 의 body 회전은 실제 모델에 bone 이 하나뿐이라 rotation 보정용 보조 키를 제거
    del walk["bones"]["body_rot"]
    walk["bones"]["body"] = {"position": {"0.0": [0, 0, 0], "0.35": [0, 1.6, 0], "0.7": [0, 0, 0], "1.05": [0, 1.6, 0], "1.4": [0, 0, 0]},
                             "rotation": {"0.0": [3, 0, 0], "0.7": [-2, 0, 0], "1.4": [3, 0, 0]}}
    attack = once_anim(1.1, {
        # 1) 뒤로 크게 휘두를 준비 → 2) 몸통 회전과 함께 대검 횡베기 → 3) 내려찍기 마무리
        "body": {"position": {"0.0": [0, 0, 0], "0.3": [0, 1.5, 0], "0.55": [0, 0, 0], "0.75": [0, -1.0, 0], "1.1": [0, 0, 0]},
                 "rotation": {"0.0": [0, 0, 0], "0.3": [4, 38, 0], "0.55": [-10, -42, 0], "0.75": [22, -12, 0], "1.1": [0, 0, 0]}},
        "head": rot({"0.0": [0, 0, 0], "0.3": [0, -22, 0], "0.55": [0, 18, 0], "0.75": [16, 0, 0], "1.1": [0, 0, 0]}),
        "cap": rot({"0.0": [0, 0, 0], "0.3": [6, 0, 4], "0.55": [-8, 0, -4], "0.75": [12, 0, 0], "1.1": [0, 0, 0]}),
        "armRight": rot({"0.0": [-4, 0, -6], "0.3": [-118, 0, -38], "0.55": [-82, 20, 30], "0.75": [48, 0, -10], "1.1": [-4, 0, -6]}),
        "sword": rot({"0.0": [0, 0, 0], "0.3": [20, 0, 30], "0.55": [-22, 0, -48], "0.75": [38, 0, -8], "1.1": [0, 0, 0]}),
        "armLeft": rot({"0.0": [0, 0, 3], "0.3": [24, 0, 18], "0.55": [-28, 0, 12], "0.75": [-20, 0, 26], "1.1": [0, 0, 3]}),
        "cape": rot({"0.0": [6, 0, 0], "0.3": [18, 0, 10], "0.55": [10, 0, -12], "0.75": [22, 0, 4], "1.1": [6, 0, 0]}),
        "legLeft": rot({"0.0": [0, 0, 0], "0.3": [0, 0, 0], "0.55": [16, 0, 0], "0.75": [-12, 0, 0], "1.1": [0, 0, 0]}),
        "legRight": rot({"0.0": [0, 0, 0], "0.3": [0, 0, 0], "0.55": [-16, 0, 0], "0.75": [12, 0, 0], "1.1": [0, 0, 0]}),
    })
    hurt = once_anim(0.45, {
        "body": rot({"0.0": [0, 0, 0], "0.12": [-7, 0, 4], "0.45": [0, 0, 0]}),
        "head": rot({"0.0": [0, 0, 0], "0.12": [10, 0, -5], "0.45": [0, 0, 0]}),
        "cape": rot({"0.0": [6, 0, 0], "0.12": [-6, 0, 8], "0.45": [6, 0, 0]}),
        "armLeft": rot({"0.0": [0, 0, 3], "0.12": [-18, 0, 20], "0.45": [0, 0, 3]}),
        "armRight": rot({"0.0": [-4, 0, -6], "0.12": [-22, 0, -18], "0.45": [-4, 0, -6]}),
    })
    death = once_anim(1.8, {
        "body": rot({"0.0": [0, 0, 0], "0.6": [-12, 0, 0], "1.8": [-62, 0, 0]}),
        "head": rot({"0.0": [0, 0, 0], "0.8": [14, 0, 0], "1.8": [20, 0, 0]}),
        "cap": rot({"0.0": [0, 0, 0], "0.8": [10, 0, 0], "1.8": [16, 0, 0]}),
        "cape": rot({"0.0": [6, 0, 0], "0.8": [22, 0, 6], "1.8": [40, 0, 0]}),
        "armLeft": rot({"0.0": [0, 0, 3], "0.8": [-30, 0, 26], "1.8": [-50, 0, 40]}),
        "armRight": rot({"0.0": [-4, 0, -6], "0.8": [-18, 0, -14], "1.8": [-24, 0, -10]}),
        "sword": rot({"0.0": [0, 0, 0], "1.0": [18, 0, 10], "1.8": [30, 0, 18]}),
        "legLeft": rot({"0.0": [0, 0, 0], "1.2": [-18, 0, 0], "1.8": [-30, 0, 0]}),
        "legRight": rot({"0.0": [0, 0, 0], "1.2": [-18, 0, 0], "1.8": [-30, 0, 0]}),
    }, hold=True)
    return {"idle": idle, "walk": walk, "attack": attack, "hurt": hurt, "death": death}


def model_brown():
    bones = [
        Bone("body", pivot=(0, 5, 0), cubes=[
            Cube((-3, 4, -3), (6, 7, 6), "stem_brown"),
            Cube((-2, 5, -3), (4, 4, 1), "stem_brown"),   # 배 앞쪽 (살짝 돌출)
        ]),
        Bone("cap", pivot=(0, 11, 0), parent="body", cubes=[
            Cube((-5, 11, -5), (10, 3, 10), "cap_brown_side"),
            Cube((-4, 14, -4), (8, 1, 8), "cap_brown_top"),
            Cube((-4, 10, -4), (8, 1, 8), "cap_brown_under"),
        ]),
        Bone("armLeft", pivot=(-4, 9, 0), parent="body", cubes=[
            Cube((-6, 5, -1), (2, 5, 3), "stem_brown"),
        ]),
        Bone("armRight", pivot=(4, 9, 0), parent="body", cubes=[
            Cube((4, 5, -1), (2, 5, 3), "stem_brown"),
        ]),
        Bone("legLeft", pivot=(-2, 4, 0), parent="body", cubes=[
            Cube((-3, 0, -2), (2, 5, 3), "stem_brown"),
        ]),
        Bone("legRight", pivot=(2, 4, 0), parent="body", cubes=[
            Cube((1, 0, -2), (2, 5, 3), "stem_brown"),
        ]),
    ]
    # 눈 — 머리(갓 아래 몸통 앞면 z=-3)에 붙는 작은 큐브
    eye_l = Cube((-2, 7, -4), (2, 2, 1), "eye_brown")
    eye_r = Cube((0, 7, -4), (2, 2, 1), "eye_brown")
    bones[0].cubes.extend([eye_l, eye_r])
    # 작은 입/볼터치
    bones[0].cubes.append(Cube((-1, 6, -4), (2, 1, 1), "eye_brown"))
    return ModelDef("brown_sporeling", 64, 64, bones, "갈색 포자쟁이", (0.65, 0.95), sporeling_anims(1.0, 0.9))


def model_red():
    bones = [
        Bone("body", pivot=(0, 7, 0), cubes=[
            Cube((-4, 6, -4), (8, 9, 8), "stem_red"),
            Cube((-4, 6, -4), (8, 9, 1), "stem_red"),
        ]),
        Bone("cap", pivot=(0, 14, 0), parent="body", cubes=[
            Cube((-7, 14, -7), (14, 5, 14), "cap_red_side"),
            Cube((-5, 19, -5), (10, 3, 10), "cap_red_top"),
            Cube((-5, 13, -5), (10, 1, 10), "cap_red_under"),
            Cube((-2, 22, -2), (4, 2, 4), "cap_red_top"),
        ]),
        Bone("armLeft", pivot=(-5, 12, 0), parent="body", cubes=[
            Cube((-7, 6, -1), (2, 7, 3), "stem_red"),
        ]),
        Bone("armRight", pivot=(5, 12, 0), parent="body", cubes=[
            Cube((5, 6, -1), (2, 7, 3), "stem_red"),
        ]),
        Bone("legLeft", pivot=(-2, 7, 0), parent="body", cubes=[
            Cube((-4, 0, -3), (3, 8, 4), "stem_red"),
        ]),
        Bone("legRight", pivot=(2, 7, 0), parent="body", cubes=[
            Cube((1, 0, -3), (3, 8, 4), "stem_red"),
        ]),
    ]
    # 갓 앞면(갓몸통 정면 z=-7) 안쪽 얼굴처럼 보이는 눈 — body 앞면 z=-4 에 부착 (갓 아래 경계)
    bones[0].cubes.append(Cube((-3, 10, -5), (2, 3, 1), "eye_red"))
    bones[0].cubes.append(Cube((1, 10, -5), (2, 3, 1), "eye_red"))
    # 등 뒤 포자 주머니
    bones[0].cubes.append(Cube((-2, 8, 4), (4, 5, 2), "cap_red_side"))
    return ModelDef("red_sporeling", 128, 128, bones, "붉은 포자쟁이", (0.9, 1.45), sporeling_anims(1.25, 1.1))


def model_bear():
    bones = [
        Bone("body", pivot=(0, 16, 0), cubes=[
            Cube((-6, 11, -10), (12, 12, 22), "bear_fur"),
            Cube((-5, 10, -8), (10, 2, 18), "bear_belly"),
            Cube((-3, 19, -2), (6, 4, 10), "bear_fur"),  # 등 어깨 혹
        ]),
        Bone("head", pivot=(0, 20, -10), parent="body", cubes=[
            Cube((-5, 17, -18), (10, 10, 8), "bear_fur"),
            Cube((-3, 16, -22), (6, 5, 4), "bear_snout"),
            Cube((-1, 19, -23), (2, 2, 1), "bear_nose"),
            Cube((-6, 25, -16), (3, 3, 2), "bear_ear"),
            Cube((3, 25, -16), (3, 3, 2), "bear_ear"),
            Cube((-4, 22, -19), (2, 2, 1), "bear_eye"),
            Cube((2, 22, -19), (2, 2, 1), "bear_eye"),
        ]),
        Bone("legFL", pivot=(-4, 12, -6), parent="body", cubes=[
            Cube((-7, 0, -8), (4, 12, 4), "bear_fur"),
            Cube((-7, 0, -9), (4, 2, 5), "bear_paw"),
        ]),
        Bone("legFR", pivot=(4, 12, -6), parent="body", cubes=[
            Cube((3, 0, -8), (4, 12, 4), "bear_fur"),
            Cube((3, 0, -9), (4, 2, 5), "bear_paw"),
        ]),
        Bone("legBL", pivot=(-4, 12, 7), parent="body", cubes=[
            Cube((-7, 0, 5), (4, 12, 4), "bear_fur"),
            Cube((-7, 0, 4), (4, 2, 5), "bear_paw"),
        ]),
        Bone("legBR", pivot=(4, 12, 7), parent="body", cubes=[
            Cube((3, 0, 5), (4, 12, 4), "bear_fur"),
            Cube((3, 0, 4), (4, 2, 5), "bear_paw"),
        ]),
        Bone("tail", pivot=(0, 18, 12), parent="body", cubes=[
            Cube((-2, 15, 12), (4, 4, 3), "bear_fur"),
        ]),
    ]
    return ModelDef("forest_bear", 128, 128, bones, "숲 곰", (1.1, 1.8), quadruped_anims(0.85, 4.0, True))


def model_boar():
    bones = [
        Bone("body", pivot=(0, 13, 0), cubes=[
            Cube((-5, 8, -10), (10, 11, 21), "boar_hide"),
            Cube((-6, 18, -8), (12, 3, 12), "boar_mane"),   # 어깨 갈기
            Cube((-4, 19, 4), (8, 2, 6), "boar_mane"),      # 등 갈기
            Cube((-4, 7, -8), (8, 2, 17), "boar_hide"),
        ]),
        Bone("head", pivot=(0, 14, -10), parent="body", cubes=[
            Cube((-4, 10, -17), (8, 8, 8), "boar_hide"),
            Cube((-3, 9, -21), (6, 5, 4), "boar_snout"),
            Cube((-1, 12, -15), (2, 2, 1), "boar_eye"),
            Cube((-4, 16, -14), (2, 2, 1), "boar_eye"),
            Cube((2, 16, -14), (2, 2, 1), "boar_eye"),
            Cube((-5, 17, -13), (2, 3, 2), "boar_mane"),   # 귀
            Cube((3, 17, -13), (2, 3, 2), "boar_mane"),
            Cube((-4, 10, -21), (1, 4, 1), "boar_tusk"),   # 엄니
            Cube((3, 10, -21), (1, 4, 1), "boar_tusk"),
            Cube((-5, 11, -20), (1, 3, 1), "boar_tusk"),
            Cube((4, 11, -20), (1, 3, 1), "boar_tusk"),
        ]),
        Bone("legFL", pivot=(-3, 9, -6), parent="body", cubes=[
            Cube((-6, 0, -8), (3, 9, 3), "boar_hide"),
            Cube((-6, 0, -8), (3, 2, 3), "boar_mane"),
        ]),
        Bone("legFR", pivot=(3, 9, -6), parent="body", cubes=[
            Cube((3, 0, -8), (3, 9, 3), "boar_hide"),
            Cube((3, 0, -8), (3, 2, 3), "boar_mane"),
        ]),
        Bone("legBL", pivot=(-3, 9, 6), parent="body", cubes=[
            Cube((-6, 0, 5), (3, 9, 3), "boar_hide"),
            Cube((-6, 0, 5), (3, 2, 3), "boar_mane"),
        ]),
        Bone("legBR", pivot=(3, 9, 6), parent="body", cubes=[
            Cube((3, 0, 5), (3, 9, 3), "boar_hide"),
            Cube((3, 0, 5), (3, 2, 3), "boar_mane"),
        ]),
        Bone("tail", pivot=(0, 15, 11), parent="body", cubes=[
            Cube((-1, 13, 11), (2, 2, 4), "boar_mane"),
        ]),
    ]
    return ModelDef("forest_boar", 128, 128, bones, "숲 멧돼지", (1.0, 1.3), quadruped_anims(1.15, 3.0, True))


def model_lord():
    """균사체 공포 기사왕 (Mycelium Dread Knight) — 우산형 독버섯 투구(발광 청록 눈),
    녹슨 흑요석·이끼 중갑 + 어깨 버섯 갑주, 찢긴 이끼 망토, 마젠타 발광 코어가 박힌 거대 균사체 대검."""
    bones = [
        Bone("body", pivot=(0, 24, 0), cubes=[
            Cube((-13, 20, -9), (26, 22, 18), "knight_plate"),        # 흉갑
            Cube((-11, 14, -8), (22, 8, 16), "knight_plate_dark"),    # 허리
            Cube((-13, 23, -10), (26, 3, 1), "knight_plate_light"),   # 가슴 상단 판금 띠
            Cube((-4, 29, -10), (8, 8, 1), "knight_rune"),            # 가슴 마젠타 룬
            Cube((-3, 16, -9), (6, 4, 1), "knight_rune"),             # 허리띠 장식
            Cube((-14, 6, -8), (7, 10, 16), "knight_moss"),           # 좌측 허벅지 이끼 갑주
            Cube((7, 6, -8), (7, 10, 16), "knight_moss"),             # 우측
            Cube((-4, 3, -10), (8, 13, 2), "knight_cloth"),           # 앞자락 이끼 천
            Cube((-1, 16, 8), (10, 12, 3), "knight_moss"),            # 뒤 허리 이끼
        ]),
        Bone("cape", pivot=(0, 42, 9), parent="body", cubes=[
            Cube((-13, 8, 9), (26, 32, 3), "knight_cape"),            # 메인 이끼 망토
            Cube((-16, 2, 10), (6, 22, 2), "knight_cape"),            # 찢긴 왼쪽 자락
            Cube((10, 2, 10), (6, 22, 2), "knight_cape"),             # 오른쪽 자락
            Cube((-5, 0, 11), (10, 16, 2), "knight_cape"),            # 가운데 자락
            Cube((-2, 36, 8), (6, 8, 4), "kcap_side"),                # 등 위 작은 버섯
        ]),
        Bone("head", pivot=(0, 44, 0), parent="body", cubes=[
            Cube((-8, 42, -8), (16, 12, 16), "knight_helm"),          # 투구
            Cube((-6, 44, -9), (12, 5, 1), "knight_visor"),           # 바이저(발광 청록 눈)
            Cube((-6, 42, -9), (12, 2, 1), "knight_helm"),            # 턱 가리개
            Cube((-1, 44, -10), (2, 6, 1), "knight_helm"),            # 코가리개
            Cube((-9, 48, -9), (18, 3, 2), "knight_plate_light"),     # 이마 테
        ]),
        Bone("cap", pivot=(0, 53, 0), parent="head", cubes=[
            Cube((-25, 53, -25), (50, 2, 50), "kcap_under"),          # 갓 아가미(분홍 발광)
            Cube((-25, 55, -25), (50, 9, 50), "kcap_side"),           # 우산형 독버섯 갓
            Cube((-17, 64, -17), (34, 6, 34), "kcap_top"),            # 갓 윗면(반점)
            Cube((-7, 70, -7), (14, 2, 14), "kcap_top"),              # 꼭지 (top y=72 = 4.5블록)
            Cube((-22, 63, -12), (5, 5, 5), "kcap_side"),             # 갓 위 작은 버섯 1
            Cube((11, 63, -15), (4, 4, 4), "kcap_top"),               # 갓 위 작은 버섯 2
            Cube((4, 64, 9), (4, 4, 4), "kcap_side"),                 # 갓 위 작은 버섯 3
        ]),
        Bone("armLeft", pivot=(-14, 44, 0), parent="body", cubes=[
            Cube((-25, 34, -6), (11, 12, 12), "knight_plate"),        # 상완
            Cube((-26, 22, -7), (12, 14, 14), "knight_plate_light"),  # 전완
            Cube((-25, 15, -6), (11, 8, 12), "knight_gauntlet"),      # 건틀릿
            Cube((-28, 46, -10), (14, 9, 20), "knight_pauldron"),     # 어깨 갑주
            Cube((-25, 55, -6), (5, 4, 5), "kcap_top"),               # 어깨 버섯 갑주 1
            Cube((-19, 54, 1), (4, 3, 4), "kcap_side"),               # 어깨 버섯 갑주 2
        ]),
        Bone("armRight", pivot=(16, 44, 0), parent="body", cubes=[
            Cube((16, 34, -6), (12, 12, 12), "knight_plate"),         # 상완
            Cube((17, 24, -7), (13, 12, 14), "knight_plate_light"),   # 전완
            Cube((18, 26, -8), (12, 10, 15), "knight_gauntlet"),      # 대검을 쥔 건틀릿
            Cube((14, 46, -10), (14, 9, 20), "knight_pauldron"),      # 어깨 갑주
            Cube((20, 55, -6), (5, 4, 5), "kcap_top"),                # 어깨 버섯 갑주 1
            Cube((15, 54, 1), (4, 3, 4), "kcap_side"),                # 어깨 버섯 갑주 2
        ]),
        Bone("sword", pivot=(23, 30, 0), parent="armRight", cubes=[
            Cube((20, 0, -4), (8, 22, 3), "sword_blade"),             # 거대 균사체 대검 날 (땅에 짚음)
            Cube((22, 2, -5), (4, 18, 1), "sword_core"),              # 마젠타 발광 코어
            Cube((15, 22, -5), (18, 4, 5), "sword_guard"),            # 크로스가드
            Cube((21, 23, -6), (6, 3, 1), "sword_gem"),               # 가드 중앙 보석
            Cube((22, 26, -3), (4, 10, 2), "sword_hilt"),             # 자루(손이 쥐는 곳)
            Cube((20, 36, -4), (8, 4, 4), "sword_guard"),             # 폼멜
            Cube((22, 37, -5), (4, 2, 1), "sword_gem"),               # 폼멜 보석
        ]),
        Bone("legLeft", pivot=(-11, 18, 0), parent="body", cubes=[
            Cube((-21, 8, -8), (12, 10, 16), "knight_plate"),         # 허벅지 갑주
            Cube((-22, 0, -9), (13, 9, 18), "knight_boot"),           # 부츠
            Cube((-19, 10, -10), (4, 4, 1), "knight_rune"),           # 무릎 룬
            Cube((-21, 16, -9), (12, 3, 2), "knight_moss"),           # 무릎 이끼
        ]),
        Bone("legRight", pivot=(11, 18, 0), parent="body", cubes=[
            Cube((9, 8, -8), (12, 10, 16), "knight_plate"),
            Cube((9, 0, -9), (13, 9, 18), "knight_boot"),
            Cube((15, 10, -10), (4, 4, 1), "knight_rune"),
            Cube((9, 16, -9), (12, 3, 2), "knight_moss"),
        ]),
    ]
    return ModelDef("spore_lord", 512, 512, bones, "균사체 포자 군주", (3.0, 4.5), lord_anims())


def main():
    models = [model_brown(), model_red(), model_bear(), model_boar(), model_lord()]
    textures = {}
    for m in models:
        tex = build_texture(m)
        tpath = RES / f"textures/entity/{m.name}.png"
        tpath.parent.mkdir(parents=True, exist_ok=True)
        tex.save(tpath)
        textures[m.name] = tex
        gp = export_geo(m)
        ap = export_anim(m)
        print(f"[{m.name}] tex={m.tex_w}x{m.tex_h} cubes={len(m.cubes())} -> {tpath.name}, {gp.name}, {ap.name}")
    p = make_preview(models, textures)
    print("preview ->", p)


if __name__ == "__main__":
    main()
