#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""raks_mobs GeckoLib 3D 모델(.geo.json) · 애니메이션(.animation.json) · 텍스처(.png + _glowmask.png) 생성기 + 3D 렌더 프리뷰.

  python3 mods-src/raks_mobs/tools/generate_assets.py

출력
  src/main/resources/assets/raks_mobs/geo/entity/<name>.geo.json
  src/main/resources/assets/raks_mobs/animations/entity/<name>.animation.json
  src/main/resources/assets/raks_mobs/textures/entity/<name>.png
  src/main/resources/assets/raks_mobs/textures/entity/<name>_glowmask.png
  /workspace/downloads/raks_mobs_5종_하이디테일_미리보기.png  (1차 저퀄 vs 하이디테일 3D 음영 렌더)
"""
from __future__ import annotations

import json
import math
import os
import sys
import zlib
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import render3d  # noqa: E402

MOD = HERE.parent
RES = MOD / "src/main/resources/assets/raks_mobs"
PREVIEW = Path("/workspace/downloads/raks_mobs_5종_하이디테일_미리보기.png")
OLD_PREVIEW = Path("/workspace/mobs_build/old_raks_mobs/raks_mobs_5종_미리보기.png")

FACE_KEYS = render3d.FACE_KEYS


# ════════════════════════════════════════════════════════════════
#  색 · 노이즈 도우미
# ════════════════════════════════════════════════════════════════
def C(s):
    s = s.lstrip("#")
    return np.array([int(s[0:2], 16), int(s[2:4], 16), int(s[4:6], 16)], float)


def stable_seed(*parts):
    return zlib.crc32("|".join(str(p) for p in parts).encode("utf-8")) & 0xFFFF


def hash2(ix, iy, seed):
    ix = np.asarray(ix, dtype=np.int64)
    iy = np.asarray(iy, dtype=np.int64)
    n = (ix * 374761393 + iy * 668265263 + int(seed) * 1274126177) & 0xFFFFFFFF
    n = ((n ^ (n >> 13)) * 1274126177) & 0xFFFFFFFF
    n = n ^ (n >> 16)
    return (n & 0xFFFF).astype(np.float64) / 65535.0


def vnoise(U, V, su, sv, seed):
    x = U * su
    y = V * sv
    ix = np.floor(x)
    iy = np.floor(y)
    fx = x - ix
    fy = y - iy
    fx = fx * fx * (3 - 2 * fx)
    fy = fy * fy * (3 - 2 * fy)
    n00 = hash2(ix, iy, seed)
    n10 = hash2(ix + 1, iy, seed)
    n01 = hash2(ix, iy + 1, seed)
    n11 = hash2(ix + 1, iy + 1, seed)
    return (n00 * (1 - fx) + n10 * fx) * (1 - fy) + (n01 * (1 - fx) + n11 * fx) * fy


def fbm(U, V, su, sv, seed, octaves=4, gain=0.5):
    tot = 0.0
    amp = 1.0
    norm = 0.0
    for o in range(octaves):
        tot = tot + amp * vnoise(U, V, su * (2 ** o), sv * (2 ** o), seed + o * 31)
        norm += amp
        amp *= gain
    return tot / norm


def ramp(t, stops):
    t = np.clip(np.asarray(t, float), 0.0, 1.0)
    out = np.zeros(t.shape + (3,))
    for i in range(len(stops) - 1):
        p0, c0 = stops[i]
        p1, c1 = stops[i + 1]
        if i == 0:
            m = t <= p1
        elif i == len(stops) - 2:
            m = t >= p0
        else:
            m = (t >= p0) & (t <= p1)
        k = np.clip((t - p0) / max(1e-6, p1 - p0), 0, 1)[..., None]
        out = np.where(m[..., None], np.array(c0) * (1 - k) + np.array(c1) * k, out)
    return out


def mix(a, b, k):
    k = np.asarray(k, float)
    if k.ndim == 2:
        k = k[..., None]
    return a * (1 - k) + b * k


def smoothstep(e0, e1, x):
    t = np.clip((x - e0) / (e1 - e0 if abs(e1 - e0) > 1e-9 else 1e-9), 0.0, 1.0)
    return t * t * (3 - 2 * t)


def line_dist(U, V, x0, y0, x1, y1, aspect=1.0):
    px = U - x0
    py = (V - y0) * aspect
    dx = x1 - x0
    dy = (y1 - y0) * aspect
    l2 = dx * dx + dy * dy + 1e-9
    t = np.clip((px * dx + py * dy) / l2, 0.0, 1.0)
    qx = px - t * dx
    qy = py - t * dy
    return np.sqrt(qx * qx + qy * qy)


class FC:
    """한 큐브 면 캔버스 — 정규화 좌표 U(좌→우), V(위→아래) 와 픽셀 좌표."""

    def __init__(self, W, H, cube, face, seed):
        yy, xx = np.mgrid[0:H, 0:W].astype(np.float64)
        self.W, self.H = W, H
        self.x, self.y = xx, yy
        self.U = (xx + 0.5) / W
        self.V = (yy + 0.5) / H
        self.cube = cube
        self.face = face
        self.seed = seed
        self.aspect = H / float(W)
        self.side = face in ("north", "south", "east", "west")
        self.up = face == "up"
        self.down = face == "down"

    def edge(self, w_px=None, strength=0.22):
        m = np.minimum.reduce([self.x, self.W - 1 - self.x, self.y, self.H - 1 - self.y])
        if w_px is None:
            w_px = max(1.2, min(self.W, self.H) * 0.10)
        return (1.0 - strength * np.exp(-m / w_px))[..., None]


# ════════════════════════════════════════════════════════════════
#  모델 정의 클래스
# ════════════════════════════════════════════════════════════════
class Cube:
    def __init__(self, origin, size, role, rotation=(0, 0, 0), pivot=None, mirror=False,
                 tex_bias=1.0, inflate=0.0):
        self.origin = tuple(float(v) for v in origin)
        self.size = tuple(float(v) for v in size)
        self.role = role
        self.rotation = tuple(float(v) for v in rotation)
        self.pivot = tuple(float(v) for v in pivot) if pivot is not None else None
        self.mirror = mirror
        self.tex_bias = float(tex_bias)
        self.inflate = float(inflate)
        self.uv_rects = {}


class Bone:
    def __init__(self, name, pivot=(0, 0, 0), parent=None, cubes=None):
        self.name = name
        self.pivot = tuple(pivot)
        self.parent = parent
        self.cubes = list(cubes or [])


class ModelDef:
    def __init__(self, name, tex_w, tex_h, bones, display_name, hitbox, anims, density_max=4.0, subtitle=""):
        self.name = name
        self.tex_w = tex_w
        self.tex_h = tex_h
        self.bones = bones
        self.display_name = display_name
        self.hitbox = hitbox
        self.anims = anims
        self.density_max = density_max
        self.density = 1.0
        self.subtitle = subtitle

    def cubes(self):
        return [c for b in self.bones for c in b.cubes]


def Cb(origin, size, role, rotation=(0, 0, 0), pivot=None, mirror=False, tex_bias=1.0, inflate=0.0):
    return Cube(origin, size, role, rotation, pivot, mirror, tex_bias, inflate)


def mirror_cube(c):
    ox, oy, oz = c.origin
    sx, sy, sz = c.size
    rot = (c.rotation[0], -c.rotation[1], -c.rotation[2])
    piv = None if c.pivot is None else (-c.pivot[0], c.pivot[1], c.pivot[2])
    return Cube((-(ox + sx), oy, oz), (sx, sy, sz), c.role, rot, piv, not c.mirror, c.tex_bias, c.inflate)


def pair(cubes):
    out = list(cubes)
    for c in cubes:
        out.append(mirror_cube(c))
    return out


def squash_model_y(bones, fy):
    """모델 전체를 Y축으로 fy 배율 압축(낮고 넓은 체형용)."""
    for b in bones:
        b.pivot = (b.pivot[0], b.pivot[1] * fy, b.pivot[2])
        for c in b.cubes:
            c.origin = (c.origin[0], c.origin[1] * fy, c.origin[2])
            c.size = (c.size[0], c.size[1] * fy, c.size[2])
            if c.pivot is not None:
                c.pivot = (c.pivot[0], c.pivot[1] * fy, c.pivot[2])


def radial_cube(cx, cy, cz, r, ang_deg, size, role, tilt=0.0, y=None, tex_bias=1.0):
    a = math.radians(ang_deg)
    x = cx + r * math.sin(a)
    z = cz - r * math.cos(a)
    sy = size[1]
    yy = cy if y is None else y
    return Cube((x - size[0] / 2.0, yy, z - size[2] / 2.0), size, role,
                rotation=(tilt, -ang_deg, 0.0), pivot=(x, yy + sy / 2.0, z), tex_bias=tex_bias)


# ════════════════════════════════════════════════════════════════
#  텍스처 페인터 — 재질별
# ════════════════════════════════════════════════════════════════
def spot_field(U, V, seed, count=6, rmin=0.10, rmax=0.20, aspect=1.0, wob=0.06, band=None):
    rng = np.random.RandomState(seed & 0x7FFFFFFF)
    field = np.zeros_like(U)
    halo = np.zeros_like(U)
    for i in range(count):
        cx = rng.uniform(0.14, 0.86)
        cy = rng.uniform(0.14, 0.86) if band is None else rng.uniform(band[0], band[1])
        r = rng.uniform(rmin, rmax)
        rng.random_sample(2)
        d = np.sqrt((U - cx) ** 2 + ((V - cy) * aspect) ** 2)
        w = (vnoise(U, V, 5, 5, seed + i * 13) - 0.5) * wob
        field = np.maximum(field, smoothstep(r, r * 0.78, d + w))
        halo = np.maximum(halo, smoothstep(r * 1.25, r, d + w))
    return field, halo


def gill_stripes(U, V, lobes=28, phase=0.0, radial=True):
    cx = (U - 0.5)
    cy = (V - 0.5)
    ang = np.arctan2(cy, cx)
    rad = np.sqrt(cx * cx + cy * cy) * 2.0
    s = 0.5 + 0.5 * np.cos(ang * lobes + phase + np.sin(rad * 7.0) * 0.5)
    return s, rad


def mush_cap_paint(fc, pal, cfg):
    """버섯 갓 — top: 동심 성장고리 + 반점 / side: 세로 결 + 반점 조각 / down: 주름 아가미."""
    U, V, face = fc.U, fc.V, fc.face
    seed = fc.seed
    dark, base, light, hi = [C(pal[k]) for k in ("dark", "base", "light", "hi")]
    spot_c, spot_hi, spot_sh = [C(pal[k]) for k in ("spot", "spot_hi", "spot_sh")]
    gl, gd, gg = [C(pal[k]) for k in ("gill_light", "gill_dark", "gill_glow")]
    n1 = fbm(U, V, 4.5, 4.5, seed + 1, 4)
    n2 = fbm(U, V, 11, 11, seed + 7, 3)
    ga = np.zeros_like(U)
    gc = np.zeros((fc.H, fc.W, 3))
    alpha = np.ones_like(U)

    if face == "down" or cfg.get("force_gill"):
        # 아가미 — 중심 방사형 주름
        s, rad = gill_stripes(U, V, lobes=cfg.get("gill_lobes", 30), phase=n1 * 2.0)
        t = 0.35 + 0.55 * s + 0.18 * (n2 - 0.5)
        rgb = ramp(t, [(0.0, gd), (0.45, mix(gd, gl, 0.55)), (0.8, gl), (1.0, mix(gl, C("#fff2fb"), 0.45))])
        # 중심부 밝은 살
        rgb = mix(rgb, mix(gl, C("#ffffff"), 0.35), np.clip(1.0 - rad * 2.2, 0, 1) * 0.35)
        # 짙은 포자 틈
        gap = smoothstep(0.35, 0.05, s) * 0.35
        rgb = rgb * (1.0 - gap[..., None])
        if pal.get("gill_glow_a", 0) > 0:
            ga = np.clip(smoothstep(0.35, 0.9, s) * pal["gill_glow_a"] + 0.08, 0, 1)
            gc = np.broadcast_to(gg, (fc.H, fc.W, 3)).copy()
        rgb *= fc.edge(None, 0.18)
        return rgb, ga, gc, alpha

    if face == "up":
        # 윗면 — 동심 고리 + 반점
        cx, cy = (U - 0.5) * 2.0, (V - 0.5) * 2.0
        rad = np.sqrt(cx * cx + cy * cy)
        ang = np.arctan2(cy, cx)
        rings = 0.5 + 0.5 * np.cos(rad * cfg.get("ring_freq", 15.0) + n1 * 2.4)
        fib = vnoise(ang / (2 * math.pi) + 0.5, rad, cfg.get("radial_fib", 34), 2.5, seed + 5)
        t = 0.44 + 0.16 * (0.5 - V) * 1.2 + 0.15 * (rings - 0.5) + 0.30 * (n1 - 0.5) + 0.10 * (fib - 0.5)
        rgb = ramp(t, [(0.0, dark), (0.42, base), (0.74, light), (1.0, hi)])
        rgb = rgb * (0.93 + 0.14 * fib[..., None])
        # 반점 (들어올려진 느낌 — 아래 오른쪽 그림자, 위 왼쪽 하이라이트)
        sp, halo = spot_field(U, V, seed + 17, count=cfg.get("spots", 7), rmin=cfg.get("sp_r", 0.07),
                              rmax=cfg.get("sp_r", 0.07) * 2.1, wob=0.05)
        if cfg.get("spots", 7) > 0:
            sp_hr = np.roll(np.roll(sp, max(1, fc.H // 16), axis=0), max(1, fc.W // 16), axis=1)
            sh = np.clip(sp_hr - sp * 0.55, 0, 1)
            rgb = mix(rgb, spot_sh, np.clip(halo - sp, 0, 1) * 0.30 + sh * 0.65)
            rgb = mix(rgb, spot_c, sp * 0.92)
            sp_hi = spot_field(U, V, seed + 17, count=cfg.get("spots", 7), rmin=cfg.get("sp_r", 0.07) * 0.35,
                               rmax=cfg.get("sp_r", 0.07) * 0.85, wob=0.05)[0]
            rgb = mix(rgb, spot_hi, sp_hi * 0.75)
            if cfg.get("spot_glow", 0) > 0:
                ga = np.maximum(ga, sp * cfg["spot_glow"])
                gc = np.where((sp * cfg["spot_glow"] > ga * 0.01)[..., None] & (sp[..., None] > 0.05),
                              C(pal.get("spot_glow_c", "#ffd9f0")), gc)
        # 광택 하이라이트
        hl = np.exp(-(((U - 0.32) ** 2) / 0.045 + ((V - 0.28) ** 2) / 0.045))
        rgb = rgb + np.array(hi)[None, None, :] * hl[..., None] * cfg.get("hl", 0.22)
        rgb *= fc.edge(None, 0.22)
        return rgb, ga, gc, alpha

    # side faces — 위에서 아래로 어두워지는 그라데이션 + 반점 조각 + 세로 주름
    streak = vnoise(U, V, cfg.get("side_streak", 26), 2.2, seed + 23)
    t = 0.70 - 0.52 * V + 0.22 * (n1 - 0.5) + 0.12 * (streak - 0.5) + 0.10 * (0.5 - V) * (n2 - 0.5)
    rgb = ramp(t, [(0.0, dark * 0.72), (0.30, dark), (0.62, base), (0.86, light), (1.0, hi)])
    rgb = rgb * (0.92 + 0.15 * streak[..., None])
    # 반점 조각 — 세로 밴드 안에 뭉쳐서 등장
    sp, halo = spot_field(U, V, seed + 31, count=cfg.get("side_spots", 5), rmin=cfg.get("sp_r", 0.07) * 0.9,
                          rmax=cfg.get("sp_r", 0.07) * 1.9, aspect=fc.aspect * 0.55, wob=0.07,
                          band=(0.10, 0.62))
    if cfg.get("side_spots", 5) > 0:
        rgb = mix(rgb, spot_sh, np.clip(halo - sp, 0, 1) * 0.25)
        rgb = mix(rgb, spot_c, sp * 0.90)
        sp_hi = spot_field(U, V, seed + 31, count=cfg.get("side_spots", 5), rmin=cfg.get("sp_r", 0.07) * 0.3,
                           rmax=cfg.get("sp_r", 0.07) * 0.7, aspect=fc.aspect * 0.55, band=(0.10, 0.62))[0]
        rgb = mix(rgb, spot_hi, sp_hi * 0.65)
        if cfg.get("spot_glow", 0) > 0:
            g2 = sp * cfg["spot_glow"] * 0.85
            gc = np.where((g2 > 0.01)[..., None], C(pal.get("spot_glow_c", "#ffd9f0")), gc)
            ga = np.maximum(ga, g2)
    # 가장자리 주름 결
    fold = smoothstep(0.42, 0.0, np.abs(((U * cfg.get("side_folds", 9) + n1 * 0.8) % 1.0) - 0.5))
    rgb = rgb * (1.0 - cfg.get("fold", 0.14) * (fold * smoothstep(0.2, 0.9, V))[..., None])
    # 맨 아래 주름 끝 어두운 테
    rgb = rgb * (1.0 - 0.30 * smoothstep(1.0, 0.86, V))[..., None]
    # 가로 띠(갓 둘레 특징) — 밝은 상단 테두리
    rgb = rgb * (1.0 + 0.10 * smoothstep(0.12, 0.0, V))[..., None]
    rgb *= fc.edge(None, 0.20)
    return rgb, ga, gc, alpha


def stem_paint(fc, pal, cfg):
    """버섯 대/몸통 — 섬유 세로결 + 포자 얼룩 + 그라데이션."""
    U, V, seed = fc.U, fc.V, fc.seed
    dark, base, light, hi = [C(pal[k]) for k in ("dark", "base", "light", "hi")]
    vein = C(pal.get("vein", "#5b2a5e"))
    n1 = fbm(U, V, 4.0, 4.0, seed + 2, 4)
    n2 = fbm(U, V, 9.0, 9.0, seed + 9, 3)
    fib = vnoise(U, V, cfg.get("fib_cols", 16), 2.2, seed + 11)
    fib2 = vnoise(U, V, cfg.get("fib_cols", 16) * 2.1, 3.6, seed + 15)
    t = 0.48 + 0.26 * (n1 - 0.5) * 2 + 0.16 * (fib - 0.5) + 0.08 * (fib2 - 0.5) + 0.20 * (0.55 - V)
    rgb = ramp(t, [(0.0, dark), (0.5, base), (0.85, light), (1.0, hi)])
    # 굵은 섬유 줄무늬
    band = np.abs(((U * cfg.get("fib_cols", 16) * 0.5 + n1 * 0.7) % 1.0) - 0.5)
    rgb = rgb * (1.0 - 0.16 * smoothstep(0.12, 0.0, band)[..., None])
    # 포자 얼룩 / 반점
    freq = cfg.get("tablets", 1) * 4
    sp = smoothstep(0.68, 0.80, fbm(U, V, freq, freq, seed + 44, 3))
    rgb = mix(rgb, C(pal.get("fleck", "#8c4a8c")), sp * cfg.get("fleck_a", 0.45))
    # 핏줄(균사) — 대각선 가는 맥
    vn = np.abs(np.sin((U * 4.0 + V * 2.6 + n1 * 2.0) * math.pi))
    vline = smoothstep(0.09, 0.0, vn) * smoothstep(0.35, 0.75, fbm(U, V, 3, 3, seed + 61, 2))
    rgb = mix(rgb, vein, vline * cfg.get("vein_a", 0.35))
    # 아래쪽 어둡게
    rgb = rgb * (1.0 - 0.24 * smoothstep(0.62, 1.0, V))[..., None]
    rgb *= fc.edge(None, cfg.get("edge", 0.24))
    ga = np.zeros_like(U)
    gc = np.zeros((fc.H, fc.W, 3))
    if cfg.get("fleck_glow", 0) > 0:
        ga = sp * cfg["fleck_glow"]
        gc = np.broadcast_to(C(pal.get("glow", "#ffd9f0")), (fc.H, fc.W, 3)).copy()
    return rgb, ga, gc, np.ones_like(U)


def fur_paint(fc, pal, cfg):
    """털/가죽 — 결 방향 스트랜드 + 뭉침(clump) + 위/아래 그라데이션."""
    U, V, seed = fc.U, fc.V, fc.seed
    dark, base, light, hi = [C(pal[k]) for k in ("dark", "base", "light", "hi")]
    sc = cfg.get("strand", 22)
    sl = cfg.get("len", 3.0)
    flow = cfg.get("flow", 0.07)
    contrast = cfg.get("contrast", 1.0)
    horizontal = cfg.get("horizontal", False) or fc.up or fc.down
    uu, vv = (V, U) if horizontal else (U, V)
    wob = (fbm(uu, vv, 3.0, 2.2, seed + 11, 2) - 0.5) * flow
    uw = uu + wob
    ridge = vnoise(uw, vv, sc, sl, seed + 3)
    fine = vnoise(uw * 2.2, vv, sc * 2.4, sl * 2.2, seed + 7)
    clump = fbm(uu, vv, 3.2, 2.4, seed + 19, 3)
    t = 0.46 + 0.28 * (clump - 0.5) * 2 * contrast + 0.34 * (ridge - 0.5) * contrast + 0.16 * (fine - 0.5)
    # 가는 골(짙은 틈) — 특정 열 밴드
    col_id = np.floor((uw + 0.37) * sc * 0.5)
    groove = vnoise(col_id, vv * 0.35, 4.0, 5.0, seed + 29)
    t = t - 0.16 * smoothstep(0.40, 0.16, groove)
    # 위에서 아래로 조명
    t = t + cfg.get("tip", 0.14) * np.clip(0.72 - vv, 0, 1) * 2.0 - 0.14 * vv
    if cfg.get("dirt", 0) > 0:
        dirt = fbm(U, V, 5, 5, seed + 51, 3)
        t = t - cfg["dirt"] * smoothstep(0.52, 0.78, dirt)
    rgb = ramp(t, [(0.0, dark), (0.5, base), (0.86, light), (1.0, hi)])
    if cfg.get("ash", 0) > 0:
        ash = C(cfg.get("ash_c", "#9b958a"))
        rgb = mix(rgb, ash, cfg["ash"] * (0.35 + 0.5 * ridge))
    # 털 끝 밝은 스트랜드(위쪽 행)
    if cfg.get("tips", 0) > 0:
        tip_mask = smoothstep(0.30, 0.0, vv) * smoothstep(0.45, 0.85, ridge)
        rgb = mix(rgb, hi, tip_mask * cfg["tips"])
    rgb *= fc.edge(None, cfg.get("edge", 0.26))
    return rgb, np.zeros_like(U), np.zeros((fc.H, fc.W, 3)), np.ones_like(U)


def armor_paint(fc, pal, cfg):
    """녹슨 흑요석·이끼 판금 — 구름 그라데이션 + 판금 이음매 + 리벳 + 흠집 + 녹 + 이끼 + 미약한 룬."""
    U, V, seed, face = fc.U, fc.V, fc.seed, fc.face
    dark, base, light, hi = [C(pal[k]) for k in ("dark", "base", "light", "hi")]
    moss_c, moss_c2 = C("#3c4b22"), C("#6c8040")
    rust_c, rust_c2 = C("#6f4630"), C("#96623f")
    rune_c = C("#ff6ad4")
    n1 = fbm(U, V, 2.6, 2.6, seed + 5, 4)
    n2 = fbm(U, V, 7.0, 7.0, seed + 13, 3)
    n3 = fbm(U, V, 14.0, 14.0, seed + 41, 2)
    t = 0.48 + 0.30 * (n1 - 0.5) * 2 + 0.13 * (n2 - 0.5) + 0.24 * (0.55 - V) * 0.7 - 0.10 * (U - 0.5)
    rgb = ramp(t, [(0.0, dark), (0.45, base), (0.82, light), (1.0, hi)])
    # 판금 패널 이음매
    sh = cfg.get("seam_h", 2)
    for k in range(1, sh + 1):
        vline = k / (sh + 1.0)
        d = V - vline
        rgb = np.where((np.abs(d) < 0.020)[..., None], rgb * 0.38, rgb)
        rgb = np.where(((d >= 0.020) & (d < 0.055))[..., None], mix(rgb, np.array(hi)[None, None, :], 0.34), rgb)
        rgb = np.where(((d <= -0.020) & (d > -0.055))[..., None], rgb * 0.80, rgb)
    sv = cfg.get("seam_v", 1)
    for k in range(1, sv + 1):
        uline = k / (sv + 1.0) + (0.04 if (k % 2) else -0.03)
        d = U - uline
        rgb = np.where((np.abs(d) < 0.018 / max(0.4, fc.W / 40.0))[..., None], rgb * 0.45, rgb)
        rgb = np.where(((d >= 0.0) & (d < 0.035))[..., None], mix(rgb, np.array(hi)[None, None, :], 0.22), rgb)
    # 베벨 하이라이트/그림자
    bv = cfg.get("bevel", 0.34)
    mtop = smoothstep(0.10, 0.0, V)
    mbot = smoothstep(0.90, 1.0, V)
    mlft = smoothstep(0.08, 0.0, U)
    mrgt = smoothstep(0.92, 1.0, U)
    rgb = mix(rgb, hi, mtop * bv * 0.8 + mlft * bv * 0.5)
    rgb = rgb * (1.0 - (mbot * 0.42 + mrgt * 0.28))[..., None]
    # 리벳
    if cfg.get("rivets", True) and fc.W >= 14 and fc.H >= 14:
        rng = np.random.RandomState((seed + 79) & 0x7FFFFFFF)
        rows = [r / (sh + 1.0) for r in range(sh + 2)]
        for rv in rows:
            for iu in range(3):
                cu = 0.13 + 0.37 * iu + rng.uniform(-0.02, 0.02)
                cv = min(0.94, max(0.06, rv + rng.uniform(-0.03, 0.03)))
                if 0.94 > cv > 0.06:
                    d = np.sqrt(((U - cu) * fc.W) ** 2 + ((V - cv) * fc.H) ** 2)
                    ring = smoothstep(1.9, 1.1, d) * smoothstep(0.5, 1.1, d)
                    dot = smoothstep(1.1, 0.4, d)
                    rgb = mix(rgb, dark * 0.55, ring * 0.7)
                    rgb = mix(rgb, hi, dot * 0.75)
                    rgb = np.where(((d > 0.5) & (d < 1.4))[..., None], rgb * 0.62, rgb)
    # 흠집(스크래치)
    rng = np.random.RandomState((seed + 131) & 0x7FFFFFFF)
    nscr = cfg.get("scratches", 4)
    for i in range(nscr):
        x0, y0 = rng.uniform(0.05, 0.95), rng.uniform(0.05, 0.95)
        ln = rng.uniform(0.10, 0.42)
        an = rng.uniform(-0.9, 0.9)
        x1, y1 = x0 + ln * math.cos(an), y0 + ln * math.sin(an) * fc.aspect
        d = line_dist(U, V, x0, y0, x1, y1, fc.aspect)
        wpx = 1.0 / max(10.0, fc.W)
        rgb = np.where((d < wpx * 1.1)[..., None], mix(rgb, hi, 0.42), rgb)
        rgb = np.where(((d >= wpx * 1.1) & (d < wpx * 2.2))[..., None], rgb * 0.72, rgb)
    # 녹
    ra = cfg.get("rust", 0.25)
    if ra > 0:
        rmask = smoothstep(0.60 - 0.20 * ra, 0.78 - 0.12 * ra, fbm(U, V, 4.2, 4.2, seed + 37, 3))
        rmask = rmask * (0.55 + 0.45 * smoothstep(0.35, 0.75, n3))
        rgb = mix(rgb, mix(rust_c, rust_c2, n3), rmask * 0.80)
        # 녹물 흘러내린 자국
        drip = smoothstep(0.72, 0.9, vnoise(U, V * 0.22, 14, 2.0, seed + 43)) * smoothstep(0.25, 0.8, V) * ra
        rgb = mix(rgb, rust_c, drip * 0.35)
    # 이끼
    ma = cfg.get("moss", 0.45)
    if ma > 0:
        mv = fbm(U, V, 3.4, 3.4, seed + 71, 3)
        bias = 0.14 * smoothstep(0.45, 0.0, V) + 0.10 * smoothstep(0.55, 1.0, V) + 0.08 * (n2 - 0.5)
        mmask = smoothstep(0.66 - 0.22 * ma, 0.82 - 0.14 * ma, mv + bias)
        mmask = mmask * (0.45 + 0.55 * smoothstep(0.30, 0.70, n3))
        rgb = mix(rgb, mix(moss_c, moss_c2, smoothstep(0.35, 0.75, vnoise(U, V, 18, 18, seed + 77))), mmask * 0.85)
        if cfg.get("moss_glow", 0) > 0:
            pass
    # 미약한 룬 각인 — 앞/뒤 면에만, 작은 문양 1개를 은은하게
    ga = np.zeros_like(U)
    gc = np.zeros((fc.H, fc.W, 3))
    ra2 = cfg.get("rune", 0.0)
    if ra2 > 0 and face in ("north", "south"):
        rng = np.random.RandomState((seed + 191) & 0x7FFFFFFF)
        cx, cy = rng.uniform(0.32, 0.68), rng.uniform(0.30, 0.70)
        s = rng.uniform(0.045, 0.075)
        angs = rng.uniform(0, math.pi)
        for j in range(3):
            a = angs + j * 2.094
            d = line_dist(U, V, cx, cy, cx + s * math.cos(a), cy + s * math.sin(a) * fc.aspect, fc.aspect)
            lw = max(0.9 / max(8.0, fc.W), 0.008)
            m = smoothstep(lw, 0.0, d)
            rgb = mix(rgb, C("#ff8edb"), m * 0.42)
            ga = np.maximum(ga, m * (0.10 + 0.35 * ra2))
        gc = np.broadcast_to(rune_c, (fc.H, fc.W, 3)).copy()
    # 미세 거친 표면
    rgb = rgb * (0.94 + 0.12 * n3[..., None])
    rgb *= fc.edge(None, cfg.get("edge", 0.20))
    return rgb, ga, gc, np.ones_like(U)


def cape_paint(fc, pal, cfg):
    """찢긴 이끼 망토 — 세로 직조 + 낡음/이끼 + 구멍/가장자리 컷아웃."""
    U, V, seed = fc.U, fc.V, fc.seed
    dark, base, light, hi = [C(pal[k]) for k in ("dark", "base", "light", "hi")]
    n1 = fbm(U, V, 3.2, 3.2, seed + 3, 4)
    n2 = fbm(U, V, 8.0, 8.0, seed + 19, 3)
    weave = vnoise(U, V, 26, 2.5, seed + 5)
    weave2 = vnoise(U, V, 11, 3.5, seed + 13)
    t = 0.42 + 0.30 * (n1 - 0.5) * 2 + 0.22 * (weave - 0.5) + 0.10 * (weave2 - 0.5) + 0.16 * (0.55 - V)
    rgb = ramp(t, [(0.0, dark), (0.45, base), (0.80, light), (1.0, hi)])
    # 세로로 축 늘어진 이끼 결
    strand = smoothstep(0.42, 0.12, np.abs(((U * 17 + n1 * 1.3) % 1.0) - 0.5))
    rgb = mix(rgb, hi, strand * 0.20)
    rgb = rgb * (1.0 - 0.25 * smoothstep(0.55, 0.1, np.abs(((U * 9 + 0.3 + n1) % 1.0) - 0.5))[..., None])
    # 밝은 이끼 덩어리
    clump = smoothstep(0.62, 0.82, fbm(U, V, 4.5, 4.5, seed + 33, 3))
    rgb = mix(rgb, C("#93a65a"), clump * 0.45)
    # 어두운 얼룩/젖은 부위
    damp = smoothstep(0.58, 0.80, fbm(U, V, 3.0, 5.0, seed + 47, 3)) * smoothstep(0.2, 0.9, V)
    rgb = rgb * (1.0 - damp * 0.42)[..., None]
    # 발광 이끼 포자 (드물게)
    ga = np.zeros_like(U)
    gc = np.zeros((fc.H, fc.W, 3))
    sp = smoothstep(0.80, 0.92, vnoise(U, V, 24, 24, seed + 59))
    ga = np.maximum(ga, sp * cfg.get("spore_glow", 0.35))
    gc = np.broadcast_to(C("#b8e46a"), (fc.H, fc.W, 3)).copy()
    # 밝은 마모된 가장자리(맨 위)
    rgb = mix(rgb, hi, smoothstep(0.14, 0.0, V) * 0.35)
    # 구멍/찢김 컷아웃
    alpha = np.ones_like(U)
    if cfg.get("torn", 0) > 0:
        # 아래쪽으로 갈수록 더 많이 찢긴 프릴(뾰족한 톱니)
        jag = vnoise(U, V * 0.25, cfg.get("tear_freq", 13), 2.0, seed + 83)
        bottom = smoothstep(0.62, 1.0, V)
        cut = bottom * smoothstep(0.42, 0.62, jag + bottom * 0.25) * cfg["torn"]
        # 중간 구멍
        holes = smoothstep(0.74, 0.86, fbm(U, V, 6.5, 6.5, seed + 91, 3)) * smoothstep(0.30, 0.55, V) * cfg["torn"]
        alpha = np.clip(1.0 - np.maximum(cut, holes * 1.2), 0.0, 1.0)
        # 구멍 가장자리는 짙은 색
        rim = np.clip(1.0 - alpha, 0, 1)
        rgb = mix(rgb, dark * 0.55, smoothstep(0.15, 0.85, rim) * 0.9)
        rgb = mix(rgb, hi, smoothstep(0.85, 0.15, np.abs(rim - 0.35)) * 0.20 * (rim > 0.01))
    rgb *= fc.edge(None, 0.22)
    return rgb, ga, gc, alpha


def sword_steel_paint(fc, cfg):
    """대검 강철 — 어두운 판금 + 날 하이라이트 + 홈 + 녹/이끼 + 각인."""
    U, V, face, seed = fc.U, fc.V, fc.face, fc.seed
    dark, base, light, hi = C("#2a323b"), C("#5c6977"), C("#a4b6c7"), C("#e2eef8")
    n1 = fbm(U, V, 3.0, 3.0, seed + 5, 4)
    n2 = fbm(U, V, 9.0, 9.0, seed + 13, 3)
    # 세로 결(칼날 방향)
    streak = vnoise(U, V, 18, 1.5, seed + 21)
    t = 0.46 + 0.26 * (n1 - 0.5) * 2 + 0.20 * (streak - 0.5) + 0.12 * (0.5 - U) * 2 * cfg.get("u_light", 0.0)
    rgb = ramp(t, [(0.0, dark), (0.45, base), (0.80, light), (1.0, hi)])
    # 가로 긁힌 연마 흔적
    pol = vnoise(U, V, 3.0, 26.0, seed + 27)
    rgb = mix(rgb, hi, smoothstep(0.70, 0.92, pol) * 0.22)
    # 날 가장자리 하이라이트 (좌우 열)
    if cfg.get("edge_hl", True):
        e_l = smoothstep(0.16, 0.0, U)
        e_r = smoothstep(0.84, 1.0, U)
        rgb = mix(rgb, hi, np.maximum(e_l, e_r) * 0.65)
        rgb = mix(rgb, light, np.maximum(smoothstep(0.28, 0.12, U), smoothstep(0.72, 0.88, U)) * 0.25)
    # 녹 & 이끼
    rmask = smoothstep(0.62, 0.82, fbm(U, V, 5.0, 5.0, seed + 37, 3))
    rgb = mix(rgb, C("#8a5a3c"), rmask * cfg.get("rust", 0.45) * 0.8)
    mmask = smoothstep(0.66, 0.84, fbm(U, V, 4.2, 6.0, seed + 45, 3)) * smoothstep(0.15, 0.75, V)
    rgb = mix(rgb, C("#6f8440"), mmask * cfg.get("moss", 0.45) * 0.8)
    rgb = rgb * (0.93 + 0.13 * n2[..., None])
    rgb *= fc.edge(None, 0.16)
    return rgb, np.zeros_like(U), np.zeros((fc.H, fc.W, 3)), np.ones_like(U)


def paint_face(cube, face, W, H, seed):
    """역할(role) 별 텍스처 페인터 → (rgb(H,W,3), glow_a(H,W), glow_rgb(H,W,3), alpha(H,W))."""
    fc = FC(W, H, cube, face, seed)
    U, V, X, Y = fc.U, fc.V, fc.x, fc.y
    role = cube.role
    ga = np.zeros_like(U)
    gc = np.zeros((H, W, 3), float)
    alpha = np.ones_like(U)

    def glow(mask, color, a):
        nonlocal ga, gc
        m = np.clip(mask * a, 0.0, 1.0)
        gc = np.where((m > ga)[..., None], np.array(C(color) if isinstance(color, str) else color, float), gc)
        ga = np.maximum(ga, m)

    # ── 갈색 포자쟁이 ─────────────────────────────────────────────
    if role in ("cap_brown_top", "cap_brown_side", "cap_brown_gill"):
        pal = {
            "dark": "#5a3417", "base": "#a26633", "light": "#d09450", "hi": "#efbf7c",
            "spot": "#f0d8a0", "spot_hi": "#fff0c8", "spot_sh": "#a66f3e",
            "gill_light": "#e2bd84", "gill_dark": "#6d4a2a", "gill_glow": "#ffc76e",
            "gill_glow_a": 0.26, "spot_glow_c": "#ffd27a",
        }
        cfg = {"ring_freq": 15.0, "spots": 7, "sp_r": 0.085, "side_spots": 4, "spot_glow": 0.34,
               "side_streak": 24, "side_folds": 8, "fold": 0.09, "radial_fib": 30, "hl": 0.28, "gill_lobes": 28}
        if role == "cap_brown_top":
            # 윗면 전용
            return mush_cap_paint(fc, pal, cfg)
        if role == "cap_brown_gill":
            # 아랫면 전용
            cfg2 = dict(cfg, force_gill=True)
            return mush_cap_paint(fc, pal, cfg2)
        # side: 옆면이지만 윗면 슬래브의 up/down 도 같은 재질로 처리
        if face == "up":
            return mush_cap_paint(fc, pal, cfg)
        if face == "down":
            return mush_cap_paint(fc, pal, dict(cfg, force_gill=True))
        return mush_cap_paint(fc, pal, cfg)

    if role == "cap_brown_frill":
        n = fbm(U, V, 8, 8, seed, 3)
        rgb = ramp(0.35 + 0.4 * n, [(0, C("#3d2410")), (0.5, C("#6f4622")), (1, C("#a2713e"))])
        rgb = rgb * (1.0 - 0.3 * smoothstep(0.5, 1.0, V))[..., None]
        return rgb, ga, gc, alpha

    if role in ("cap_brown_spot",):
        n = fbm(U, V, 6, 6, seed, 3)
        d = np.sqrt(((U - 0.5) * 1.3) ** 2 + ((V - 0.42) * 1.1) ** 2)
        rgba_t = 0.95 - 0.9 * d
        rgb = ramp(0.35 + 0.55 * rgba_t + 0.2 * (n - 0.5),
                   [(0, C("#8f6f45")), (0.4, C("#c9a976")), (0.75, C("#ecd5a2")), (1, C("#fff0cc"))])
        rgb = rgb * (1.0 - 0.35 * smoothstep(0.72, 1.0, V))[..., None]
        glow(n * 0 + smoothstep(0.5, 0.15, d), "#ffd27a", 0.12)
        return rgb, ga, gc, alpha

    if role == "stem_brown":
        pal = {"dark": "#8a633c", "base": "#cfa574", "light": "#efd3a6", "hi": "#fbe8c6",
               "vein": "#9c7448", "fleck": "#f0c884", "glow": "#ffd27a"}
        return stem_paint(fc, pal, {"fib_cols": 14, "fleck_a": 0.40, "vein_a": 0.38, "fleck_glow": 0.0, "edge": 0.24})

    if role == "stem_brown_belly":
        pal = {"dark": "#a87d4e", "base": "#e6c594", "light": "#fae2ba", "hi": "#fff3d8",
               "vein": "#b58a58", "fleck": "#f6d494", "glow": "#ffd27a"}
        return stem_paint(fc, pal, {"fib_cols": 12, "fleck_a": 0.32, "vein_a": 0.24, "edge": 0.20})

    if role == "root_brown":
        pal = {"dark": "#3e2713", "base": "#74502b", "light": "#a07646", "hi": "#c99a64",
               "vein": "#2e1c0d", "fleck": "#b08450", "glow": "#ffd27a"}
        return stem_paint(fc, pal, {"fib_cols": 10, "fleck_a": 0.30, "vein_a": 0.45, "edge": 0.28})

    if role == "root_brown_tip":
        pal = {"dark": "#5a3a1e", "base": "#8a6238", "light": "#b58a56", "hi": "#d6af7c",
               "vein": "#3a2412", "fleck": "#c79a64", "glow": "#ffd27a"}
        return stem_paint(fc, pal, {"fib_cols": 9, "fleck_a": 0.25, "vein_a": 0.35, "edge": 0.26})

    if role == "eye_brown":
        # 큐티 동글눈 — 주변 살(따뜻한 크림) 위에 크고 반짝이는 어두운 눈알
        skin = ramp(0.55 + 0.2 * (0.6 - V), [(0, C("#a87d4e")), (0.5, C("#d8b382")), (1, C("#f0d3a4"))])
        dx, dy = (U - 0.5) * 2.0, (V - 0.5) * 2.0
        r = np.sqrt(dx * dx + dy * dy)
        ang = np.arctan2(dy, dx)
        rgb = skin.copy()
        # 눈꺼풀 테두리 (짙은 갈색)
        rgb = mix(rgb, C("#40230e"), smoothstep(0.94, 0.80, r))
        # 눈알 바탕 — 짙은 흑갈색
        eye_m = smoothstep(0.86, 0.78, r)
        rgb = mix(rgb, C("#1a0d07"), eye_m)
        # 아래쪽 호박빛 홍채 고리 (가늘게 — 눈 전체는 짙은 흑갈색)
        iris = smoothstep(0.68, 0.56, r) * smoothstep(0.42, 0.52, r)
        it = 0.40 + 0.22 * np.sin(ang * 12 + r * 8) * 0.4 + 0.35 * (1 - r)
        rgb = mix(rgb, ramp(it, [(0, C("#4a250a")), (0.55, C("#9e5e18")), (1, C("#f5b24a"))]), iris * 0.80)
        # 큰 동공
        pupil = smoothstep(0.58, 0.46, r)
        rgb = mix(rgb, C("#070302"), pupil)
        # 하이라이트 (왼쪽 위 큰 흰 점 + 작은 점)
        hl = smoothstep(0.32, 0.15, np.sqrt((dx + 0.24) ** 2 + (dy + 0.28) ** 2))
        hl2 = smoothstep(0.15, 0.06, np.sqrt((dx - 0.28) ** 2 + (dy - 0.20) ** 2))
        rgb = mix(rgb, C("#fff8e4"), np.clip(hl + hl2 * 0.8, 0, 1))
        rgb *= fc.edge(None, 0.20)
        glow(np.clip(iris * 0.8 + hl * 0.7, 0, 1), "#ffb545", 0.38)
        glow(hl, "#fff2c8", 0.55)
        return rgb, ga, gc, alpha

    if role == "cheek_brown":
        dx, dy = U - 0.5, V - 0.52
        r = np.sqrt((dx * 1.6) ** 2 + dy ** 2 * 1.3)
        rgb = np.zeros((H, W, 3)) + C("#6f4a26")
        rgb = mix(rgb, C("#c97e52"), smoothstep(0.46, 0.15, r))
        rgb = mix(rgb, C("#eda27a"), smoothstep(0.22, 0.05, r) * 0.6)
        return rgb, ga, gc, alpha

    if role == "mouth_brown":
        dx, dy = U - 0.5, V - 0.5
        m = smoothstep(0.52, 0.30, np.sqrt((dx * 1.25) ** 2 + (dy * 2.6) ** 2))
        rgb = np.zeros((H, W, 3)) + C("#8a5a33")
        rgb = mix(rgb, C("#2a160c"), m)
        rgb = mix(rgb, C("#c58a5c"), smoothstep(0.12, 0.02, np.abs(np.sqrt((dx * 1.25) ** 2 + (dy * 2.6) ** 2) - 0.44)) * 0.6)
        return rgb, ga, gc, alpha

    if role in ("baby_cap_brown",):
        pal = {
            "dark": "#6a3a20", "base": "#b0643c", "light": "#dc9058", "hi": "#f4b47a",
            "spot": "#f6e0b0", "spot_hi": "#fff6da", "spot_sh": "#b0764a",
            "gill_light": "#e8c290", "gill_dark": "#7a4b30", "gill_glow": "#ffc76e",
            "gill_glow_a": 0.34, "spot_glow_c": "#ffd27a",
        }
        cfg = {"ring_freq": 12.0, "spots": 3, "sp_r": 0.11, "side_spots": 2, "spot_glow": 0.42,
               "side_streak": 14, "side_folds": 6, "fold": 0.10, "radial_fib": 16, "hl": 0.24, "gill_lobes": 16}
        return mush_cap_paint(fc, pal, cfg)

    # ── 붉은 포자쟁이 ─────────────────────────────────────────────
    if role in ("cap_red_top", "cap_red_side", "cap_red_gill", "frill_red"):
        pal = {
            "dark": "#5a0807", "base": "#c21c15", "light": "#ee3a28", "hi": "#ff7058",
            "spot": "#f6efe1", "spot_hi": "#ffffff", "spot_sh": "#b7a494",
            "gill_light": "#f7d2e3", "gill_dark": "#7e1d3f", "gill_glow": "#ff8fd6",
            "gill_glow_a": 0.34, "spot_glow_c": "#ffd0ef",
        }
        cfg = {"ring_freq": 16.0, "spots": 5, "sp_r": 0.078, "side_spots": 2, "spot_glow": 0.0,
               "side_streak": 26, "side_folds": 10, "fold": 0.12, "radial_fib": 34, "hl": 0.36, "gill_lobes": 34}
        if role == "cap_red_top":
            return mush_cap_paint(fc, pal, cfg)
        if role == "cap_red_gill":
            return mush_cap_paint(fc, pal, dict(cfg, force_gill=True))
        if role == "frill_red":
            n = fbm(U, V, 9, 9, seed, 3)
            rgb = ramp(0.36 + 0.42 * n, [(0, C("#3d0708")), (0.5, C("#8a1713")), (1, C("#c73a2c"))])
            rgb = mix(rgb, C("#f2e6d4"), smoothstep(0.72, 0.9, fbm(U, V, 5, 5, seed + 9, 2)) * 0.55)
            rgb = rgb * (1.0 - 0.28 * smoothstep(0.5, 1.0, V))[..., None]
            return rgb, ga, gc, alpha
        if face == "up":
            return mush_cap_paint(fc, pal, cfg)
        if face == "down":
            return mush_cap_paint(fc, pal, dict(cfg, force_gill=True))
        return mush_cap_paint(fc, pal, cfg)

    if role == "cap_red_spot":
        n = fbm(U, V, 6, 6, seed, 3)
        d = np.sqrt(((U - 0.5) * 1.3) ** 2 + ((V - 0.42) * 1.1) ** 2)
        rgb = ramp(0.35 + 0.55 * (0.95 - 0.9 * d) + 0.2 * (n - 0.5),
                   [(0, C("#9a8a80")), (0.4, C("#d9cec2")), (0.75, C("#f6efe2")), (1, C("#ffffff"))])
        return rgb, ga, gc, alpha

    if role in ("stem_red", "stem_red_dark"):
        pal = {"dark": "#a58a78" if role == "stem_red" else "#7a635c",
               "base": "#f0dcc8" if role == "stem_red" else "#c2a89a",
               "light": "#fff3e4" if role == "stem_red" else "#e2ccbc",
               "hi": "#fffaf2" if role == "stem_red" else "#f2e2d6",
               "vein": "#7a3a7c", "fleck": "#8c4a8c", "glow": "#c26be0"}
        return stem_paint(fc, pal, {"fib_cols": 16, "fleck_a": 0.52, "vein_a": 0.55, "edge": 0.25,
                                    "fleck_glow": 0.18 if role == "stem_red" else 0.0, "tablets": 1})

    if role == "eye_red":
        # 사나운 콩알 노란눈 — 위쪽이 바깥으로 치켜올라간 아몬드형
        dx = (U - 0.5) * 2.0
        dy = (V - 0.52) * 2.0 + (dx * 0.30)  # 기울기
        e = np.sqrt((dx * 0.92) ** 2 + (dy * 1.45) ** 2)
        rgb = np.zeros((H, W, 3)) + C("#240a20")
        # 보라빛 눈꺼풀 테두리
        rgb = mix(rgb, C("#6a2a8c"), smoothstep(0.72, 1.10, e) * 0.75)
        # 노란 홍채
        iris = smoothstep(0.86, 0.62, e)
        it = 0.45 + 0.35 * (0.8 - e) + 0.15 * vnoise(U, V, 8, 8, seed)
        rgb = mix(rgb, ramp(it, [(0, C("#b8480f")), (0.45, C("#ffb323")), (0.8, C("#ffe45c")), (1, C("#fff6c0"))]), iris)
        # 세로 동공
        pupil = smoothstep(0.20, 0.08, np.abs(dx)) * smoothstep(0.78, 0.55, e)
        rgb = mix(rgb, C("#2a0a1e"), pupil)
        # 보라 테두리 발광 + 노란 중심
        glow(iris * smoothstep(1.02, 0.80, e), "#b34de8", 0.75)
        glow(iris * smoothstep(0.88, 0.40, e), "#ffe45c", 0.80)
        hl = smoothstep(0.16, 0.04, np.sqrt((dx + 0.28) ** 2 + (dy + 0.24) ** 2))
        rgb = mix(rgb, C("#fffbe8"), hl)
        glow(hl, "#fffbe8", 0.9)
        rgb *= fc.edge(None, 0.22)
        return rgb, ga, gc, alpha

    if role == "eye_red_socket":
        dx = (U - 0.5) * 2.0
        dy = (V - 0.5) * 2.0
        e = np.sqrt(dx * dx + dy * dy)
        rgb = np.zeros((H, W, 3)) + C("#2b0d2b")
        rgb = mix(rgb, C("#5a215c"), smoothstep(0.95, 0.3, e) * 0.6)
        rgb = mix(rgb, C("#0e0410"), smoothstep(0.72, 0.9, e) * 0.8)
        return rgb, ga, gc, alpha

    if role == "mouth_red":
        dx, dy = U - 0.5, V - 0.5
        m = smoothstep(0.62, 0.35, np.sqrt((dx * 1.1) ** 2 + (dy * 2.2) ** 2))
        rgb = np.zeros((H, W, 3)) + C("#d9c7b8")
        rgb = mix(rgb, C("#32101c"), m)
        rgb = mix(rgb, C("#7c2238"), m * smoothstep(0.55, 0.9, V) * 0.6)
        return rgb, ga, gc, alpha

    if role == "tooth_ivory":
        n = fbm(U, V, 6, 6, seed, 2)
        rgb = ramp(0.55 + 0.3 * (0.6 - V) + 0.2 * (n - 0.5),
                   [(0, C("#9b8a70")), (0.4, C("#d9cdb2")), (0.8, C("#f7f0de")), (1, C("#fffdf4"))])
        rgb = mix(rgb, C("#ffffff"), smoothstep(0.3, 0.0, V) * 0.4)
        return rgb, ga, gc, alpha

    if role in ("sac_red", "sac_red_dark", "sac_red_glow"):
        n1 = fbm(U, V, 3.2, 3.2, seed + 3, 4)
        n2 = fbm(U, V, 8.0, 8.0, seed + 11, 3)
        if role == "sac_red_dark":
            dark, base, light = C("#3c123e"), C("#6f2472"), C("#a54aa6")
        else:
            dark, base, light = C("#4e1754"), C("#8c31a0"), C("#c263d4")
        t = 0.40 + 0.35 * (n1 - 0.5) * 2 + 0.18 * (n2 - 0.5) + 0.22 * (0.55 - V)
        rgb = ramp(t, [(0, dark), (0.5, base), (0.85, light), (1, C("#e9a8f2"))])
        # 반투명 막 느낌의 밝은 맥관
        vein = np.abs(np.sin((U * 5.0 + V * 3.4 + n1 * 2.4) * math.pi))
        vm = smoothstep(0.10, 0.0, vein) * smoothstep(0.35, 0.7, fbm(U, V, 3.5, 3.5, seed + 23, 2))
        rgb = mix(rgb, C("#e08cf0"), vm * 0.55)
        # 독포자 농포 (노랗게 빛남)
        f1, h1 = spot_field(U, V, seed + 31, count=6, rmin=0.055, rmax=0.13, aspect=fc.aspect * 0.9, wob=0.05)
        f2, _ = spot_field(U, V, seed + 31, count=6, rmin=0.02, rmax=0.06, aspect=fc.aspect * 0.9, wob=0.03)
        rgb = mix(rgb, C("#7f9a2a"), h1 * (1 - f1) * 0.35)
        rgb = mix(rgb, C("#d6e85a"), f1 * 0.90)
        rgb = mix(rgb, C("#fbffd0"), f2 * 0.85)
        rgb = rgb + np.array(C("#f4ff9a"))[None, None, :] * (f1 * (1 - f2) * 0.18)[..., None]
        glow(f1, "#e6ff6a", 0.75)
        glow(f2, "#ffffd8", 1.0)
        glow(vm, "#d070e8", 0.30)
        rgb *= fc.edge(None, 0.24)
        return rgb, ga, gc, alpha

    if role in ("sac_red_pustule",):
        dx, dy = (U - 0.5) * 2.0, (V - 0.46) * 2.0
        r = np.sqrt(dx * dx + dy * dy)
        rgb = np.zeros((H, W, 3)) + C("#5a1a5e")
        rgb = mix(rgb, ramp(1.0 - r, [(0, C("#6a2072")), (0.5, C("#c25cd0")), (1, C("#f4ffa0"))]),
                  smoothstep(1.05, 0.45, r))
        hl = smoothstep(0.3, 0.08, np.sqrt((dx + 0.3) ** 2 + (dy + 0.28) ** 2))
        rgb = mix(rgb, C("#fbffd8"), hl * 0.85)
        glow(smoothstep(1.05, 0.35, r), "#ecff72", 0.85)
        glow(hl, "#ffffff", 0.95)
        return rgb, ga, gc, alpha

    if role in ("vine_red", "vine_red_bright"):
        n1 = fbm(U, V, 4.0, 4.0, seed + 3, 3)
        # 꼬인 균사 밧줄 — 대각선 띠
        tw = 0.5 + 0.5 * np.sin((U * 2.2 + V * 3.2 + n1 * 1.5) * math.pi * 2)
        dark, base, light = C("#2e152f"), C("#5a2a58"), C("#9a6a94")
        t = 0.35 + 0.45 * tw + 0.2 * (n1 - 0.5)
        rgb = ramp(t, [(0, dark), (0.5, base), (0.85, light), (1, C("#c79cc0"))])
        rgb = rgb * (0.9 + 0.16 * vnoise(U, V, 14, 14, seed + 9)[..., None])
        # 발광 포자 싹
        sp, _ = spot_field(U, V, seed + 17, count=4, rmin=0.05, rmax=0.10, wob=0.04)
        rgb = mix(rgb, C("#dff27a"), sp * 0.8)
        glow(sp, "#d8ff6a", 0.85)
        rgb *= fc.edge(None, 0.24)
        return rgb, ga, gc, alpha

    # ── 숲 곰 ─────────────────────────────────────────────────────
    bear_pals = {
        "fur_bear": ({"dark": "#2c1a0c", "base": "#5c3c24", "light": "#8a6038", "hi": "#b08252"}, 22, 3.0, 0.12, 0.0),
        "fur_bear_dark": ({"dark": "#20130a", "base": "#402916", "light": "#634427", "hi": "#86603c"}, 24, 3.2, 0.10, 0.0),
        "fur_bear_light": ({"dark": "#3a2513", "base": "#73502e", "light": "#9d7447", "hi": "#c2996a"}, 20, 2.8, 0.16, 0.0),
        "fur_tuft": ({"dark": "#2a190c", "base": "#5a3a22", "light": "#8f653c", "hi": "#c09262"}, 18, 2.2, 0.18, 0.35),
        "belly_bear": ({"dark": "#5c4129", "base": "#96724b", "light": "#c09c70", "hi": "#e0c194"}, 20, 2.6, 0.12, 0.0),
        "snout_bear": ({"dark": "#4c3521", "base": "#82633f", "light": "#a88458", "hi": "#c8a274"}, 14, 2.2, 0.10, 0.0),
        "snout_bear_light": ({"dark": "#5e472c", "base": "#9a7950", "light": "#bd9a6e", "hi": "#dab98c"}, 12, 2.0, 0.10, 0.0),
        "jaw_bear": ({"dark": "#2c1b0d", "base": "#533820", "light": "#7d5b38", "hi": "#a68256"}, 18, 2.6, 0.12, 0.0),
        "brow_bear": ({"dark": "#241509", "base": "#4b3019", "light": "#74522f", "hi": "#9a7248"}, 16, 2.4, 0.14, 0.25),
        "paw_bear": ({"dark": "#1c1108", "base": "#33210f", "light": "#54391e", "hi": "#7a5631"}, 14, 2.2, 0.10, 0.25),
        "ear_bear": ({"dark": "#22140a", "base": "#452b16", "light": "#6e4a28", "hi": "#946c42"}, 14, 2.2, 0.14, 0.20),
        "fur_ear_tip": ({"dark": "#33200f", "base": "#5f4125", "light": "#8f6a42", "hi": "#bd9468"}, 12, 2.0, 0.18, 0.55),
        "tail_bear": ({"dark": "#28170b", "base": "#55361f", "light": "#835c38", "hi": "#ae8154"}, 16, 2.4, 0.14, 0.25),
        "neck_ruff": ({"dark": "#281709", "base": "#57371f", "light": "#8a6238", "hi": "#bb8f5c"}, 20, 2.4, 0.18, 0.45),
    }
    if role in bear_pals:
        pal, strand, ln, tip, tips = bear_pals[role]
        cfg = {"strand": strand, "len": ln, "flow": 0.08, "tip": tip, "tips": tips,
               "contrast": 1.05, "edge": 0.26}
        return fur_paint(fc, pal, cfg)

    if role == "nose_bear":
        n = fbm(U, V, 6, 6, seed, 2)
        rgb = ramp(0.25 + 0.45 * (1 - V) + 0.2 * (n - 0.5),
                   [(0, C("#080504")), (0.45, C("#1e1512")), (0.8, C("#4a3a34")), (1, C("#7d6a62"))])
        # 습기 있는 하이라이트
        hl = smoothstep(0.32, 0.05, np.sqrt(((U - 0.34) * 1.2) ** 2 + ((V - 0.26) * 1.6) ** 2))
        rgb = mix(rgb, C("#b9a89e"), hl * 0.65)
        if face == "north":
            # 콧구멍 2개
            for cx in (0.27, 0.73):
                d = np.sqrt(((U - cx) * 1.25) ** 2 + ((V - 0.58) * 1.9) ** 2)
                rgb = mix(rgb, C("#020101"), smoothstep(0.26, 0.13, d))
                rgb = mix(rgb, C("#3a2c27"), smoothstep(0.36, 0.26, d) * (1 - smoothstep(0.26, 0.13, d)) * 0.6)
        rgb *= fc.edge(None, 0.25)
        return rgb, ga, gc, alpha

    if role == "claw_bear":
        n = fbm(U, V, 8, 8, seed, 2)
        # 위(뿌리) 짙은 갈색 → 아래(끝) 상아빛
        t = 0.22 + 0.72 * V + 0.14 * (n - 0.5) + 0.05 * U
        rgb = ramp(t, [(0, C("#57483a")), (0.28, C("#8c7a60")), (0.58, C("#cfc1a4")), (0.86, C("#efe4cc")), (1, C("#fbf5e4"))])
        hl = smoothstep(0.30, 0.05, np.abs(U - 0.34)) * smoothstep(0.15, 0.55, V)
        rgb = mix(rgb, C("#fffdf2"), hl * 0.40)
        rgb = rgb * (0.95 + 0.10 * n[..., None])
        rgb *= fc.edge(None, 0.20)
        return rgb, ga, gc, alpha

    if role == "ear_inner_bear":
        n = fbm(U, V, 5, 5, seed, 2)
        d = np.sqrt(((U - 0.5) * 1.15) ** 2 + ((V - 0.52) * 1.15) ** 2)
        rgb = ramp(0.55 + 0.4 * (1 - d) + 0.2 * (n - 0.5),
                   [(0, C("#5a3528")), (0.4, C("#a06a58")), (0.75, C("#c8927e")), (1, C("#e3b5a2"))])
        rgb = mix(rgb, C("#2b160f"), smoothstep(0.72, 0.95, d) * 0.6)
        return rgb, ga, gc, alpha

    if role == "eye_bear":
        dx, dy = (U - 0.5) * 2.0, (V - 0.5) * 2.0
        r = np.sqrt(dx * dx + dy * dy)
        rgb = np.zeros((H, W, 3)) + C("#140c07")
        rgb = mix(rgb, C("#3d2514"), smoothstep(0.82, 1.05, r) * 0.85)
        iris = smoothstep(0.74, 0.56, r) * smoothstep(0.30, 0.42, r)
        it = 0.50 + 0.3 * (0.8 - r) + 0.18 * np.sin(np.arctan2(dy, dx) * 12 + r * 8) * 0.3
        rgb = mix(rgb, ramp(it, [(0, C("#8a4a10")), (0.5, C("#d98c20")), (0.85, C("#ffbe4a")), (1, C("#ffe28a"))]), iris)
        pupil = smoothstep(0.52, 0.40, r)
        rgb = mix(rgb, C("#080403"), pupil)
        hl = smoothstep(0.26, 0.10, np.sqrt((dx + 0.24) ** 2 + (dy + 0.26) ** 2))
        rgb = mix(rgb, C("#fff6de"), hl)
        glow(iris * (1 - pupil), "#ffb545", 0.42)
        glow(hl, "#fff6de", 0.35)
        rgb *= fc.edge(None, 0.22)
        return rgb, ga, gc, alpha

    if role == "teeth_bear":
        n = fbm(U, V, 6, 6, seed, 2)
        rgb = ramp(0.55 + 0.32 * (0.5 - V) + 0.15 * (n - 0.5),
                   [(0, C("#a39276")), (0.45, C("#e0d4b8")), (0.8, C("#faf3e1")), (1, C("#fffef7"))])
        return rgb, ga, gc, alpha

    # ── 숲 멧돼지 ─────────────────────────────────────────────────
    boar_pals = {
        "hide_boar": ({"dark": "#2b2119", "base": "#604a36", "light": "#927458", "hi": "#bf9d7c"}, 26, 2.4, 0.10, 0.0, 0.10),
        "hide_boar_dark": ({"dark": "#1f1712", "base": "#423327", "light": "#6a533e", "hi": "#93775c"}, 28, 2.6, 0.08, 0.0, 0.08),
        "hide_boar_light": ({"dark": "#382a1f", "base": "#735b45", "light": "#a38463", "hi": "#cdaa86"}, 24, 2.2, 0.14, 0.0, 0.12),
        "belly_boar": ({"dark": "#3e2f24", "base": "#745c46", "light": "#a28464", "hi": "#c9a986"}, 22, 2.4, 0.10, 0.0, 0.08),
        "hide_boar_tuft": ({"dark": "#261e18", "base": "#544536", "light": "#8a7760", "hi": "#bca886"}, 20, 2.0, 0.16, 0.45, 0.16),
        "mane_boar": ({"dark": "#120e0b", "base": "#2e241c", "light": "#5a4939", "hi": "#87735c"}, 30, 1.6, 0.10, 0.55, 0.05),
        "mane_boar_tip": ({"dark": "#42352a", "base": "#6e5d4b", "light": "#9c8870", "hi": "#c9b598"}, 26, 1.6, 0.14, 0.45, 0.16),
        "tail_boar": ({"dark": "#201914", "base": "#44392f", "light": "#706052", "hi": "#9c8874"}, 18, 2.0, 0.16, 0.35, 0.10),
        "tail_tuft_boar": ({"dark": "#2e251e", "base": "#584b3d", "light": "#8c7b66", "hi": "#bca98e"}, 18, 1.8, 0.18, 0.50, 0.12),
        "eye_socket_boar": ({"dark": "#1c130e", "base": "#35241a", "light": "#5c4534", "hi": "#7d624c"}, 14, 2.0, 0.10, 0.0, 0.0),
    }
    if role in boar_pals:
        pal, strand, ln, tip, tips, ash = boar_pals[role]
        cfg = {"strand": strand, "len": ln, "flow": 0.05, "tip": tip, "tips": tips,
               "contrast": 1.15, "edge": 0.26, "ash": ash, "ash_c": "#a09a8e", "dirt": 0.22}
        return fur_paint(fc, pal, cfg)

    if role in ("snout_boar", "snout_boar_tip"):
        n1 = fbm(U, V, 4, 4, seed + 2, 3)
        n2 = fbm(U, V, 10, 10, seed + 8, 2)
        dark, base, light, hi = C("#5e4a40"), C("#967f72"), C("#c0a696"), C("#e0c9b8")
        t = 0.46 + 0.26 * (n1 - 0.5) * 2 + 0.16 * (0.55 - V) + 0.10 * (n2 - 0.5)
        rgb = ramp(t, [(0, dark), (0.5, base), (0.85, light), (1, hi)])
        # 주둥이 주름 — 가로 물결
        wr = np.abs(np.sin((V * 5.0 + n1 * 1.6 + U * 0.8) * math.pi))
        rgb = rgb * (1.0 - 0.18 * smoothstep(0.14, 0.0, wr))[..., None]
        # 피부 점
        dots = smoothstep(0.82, 0.94, vnoise(U, V, 26, 26, seed + 17))
        rgb = mix(rgb, dark, dots * 0.55)
        if role == "snout_boar_tip" and face == "north":
            # 콧구멍 2개 (타원형)
            for cx in (0.29, 0.71):
                d = np.sqrt(((U - cx) * 1.0) ** 2 + ((V - 0.50) * 1.75) ** 2)
                rgb = mix(rgb, C("#120a08"), smoothstep(0.24, 0.11, d))
                rgb = mix(rgb, C("#3e2a23"), smoothstep(0.34, 0.24, d) * (1 - smoothstep(0.24, 0.11, d)) * 0.7)
            # 콧등 하이라이트
            rgb = mix(rgb, hi, smoothstep(0.16, 0.0, V) * 0.35)
        if role == "snout_boar_tip" and face in ("up", "down"):
            # 판판한 코 판 — 살짝 분홍빛
            rgb = mix(rgb, C("#c98f80"), 0.25)
        rgb *= fc.edge(None, 0.24)
        return rgb, ga, gc, alpha

    if role == "tusk_boar" or role == "tusk_boar_tip":
        n = fbm(U, V, 6, 6, seed + 3, 3)
        # 뿌리(아래/왼쪽) 노르스름 → 끝(위/오른쪽) 상아빛
        t = 0.32 + 0.55 * V + 0.10 * U + 0.20 * (n - 0.5)
        if role == "tusk_boar_tip":
            t = t + 0.16
        rgb = ramp(t, [(0, C("#8f7a56")), (0.22, C("#c0aa80")), (0.5, C("#e9dbb9")), (0.78, C("#fbf3dd")), (1, C("#fffdf6"))])
        # 길이 방향 결
        streak = vnoise(U, V, 16, 1.6, seed + 9)
        rgb = rgb * (0.94 + 0.12 * streak[..., None])
        # 미세 균열
        cr = smoothstep(0.055, 0.0, np.abs(np.sin((V * 3.6 + U * 2.2 + n * 1.4) * math.pi))) * smoothstep(0.5, 0.8, fbm(U, V, 4, 4, seed + 21, 2))
        rgb = mix(rgb, C("#6f5c3e"), cr * 0.45)
        # 유분 광택
        hl = smoothstep(0.26, 0.05, np.abs(U - 0.32)) * smoothstep(0.15, 0.5, V)
        rgb = mix(rgb, C("#fffef8"), hl * 0.35)
        rgb *= fc.edge(None, 0.20)
        return rgb, ga, gc, alpha

    if role == "eye_boar":
        dx, dy = (U - 0.5) * 2.0, (V - 0.5) * 2.0
        r = np.sqrt(dx * dx + dy * dy)
        rgb = np.zeros((H, W, 3)) + C("#120a07")
        rgb = mix(rgb, C("#3d2516"), smoothstep(0.85, 1.05, r) * 0.8)
        iris = smoothstep(0.82, 0.60, r)
        it = 0.55 + 0.3 * (0.8 - r) + 0.15 * np.sin(np.arctan2(dy, dx) * 10) * 0.3
        rgb = mix(rgb, ramp(it, [(0, C("#7a2a08")), (0.5, C("#e05a1e")), (0.85, C("#ff9a3c")), (1, C("#ffd27a"))]), iris)
        # 가로 동공
        pupil = smoothstep(0.16, 0.06, np.abs(dy)) * smoothstep(0.72, 0.45, np.abs(dx))
        rgb = mix(rgb, C("#0a0402"), pupil)
        hl = smoothstep(0.20, 0.07, np.sqrt((dx + 0.28) ** 2 + (dy + 0.28) ** 2))
        rgb = mix(rgb, C("#fff1d8"), hl)
        glow(iris * (1 - pupil), "#ff7a2e", 0.45)
        glow(hl, "#fff1d8", 0.35)
        rgb *= fc.edge(None, 0.22)
        return rgb, ga, gc, alpha

    if role == "hoof_boar":
        n = fbm(U, V, 6, 6, seed + 2, 3)
        ridges = vnoise(U, V, 18, 2.0, seed + 5)
        t = 0.32 + 0.3 * ridges + 0.2 * (n - 0.5) + 0.25 * smoothstep(0.55, 1.0, V)
        rgb = ramp(t, [(0, C("#14100d")), (0.5, C("#2e2620")), (0.82, C("#5c4d41")), (1, C("#8c7a66"))])
        rgb = rgb * (1.0 - 0.25 * smoothstep(0.3, 0.0, np.abs(U - 0.5)) * smoothstep(0.6, 1.0, V))[..., None]
        rgb *= fc.edge(None, 0.24)
        return rgb, ga, gc, alpha

    if role == "ear_boar_outer":
        return fur_paint(fc, {"dark": "#2a231d", "base": "#4c4137", "light": "#756858", "hi": "#9c8e7b"},
                         {"strand": 12, "len": 2.0, "flow": 0.04, "tip": 0.14, "tips": 0.25, "contrast": 1.1})
    if role == "ear_boar_inner":
        n = fbm(U, V, 5, 5, seed, 2)
        d = np.sqrt(((U - 0.5) * 1.15) ** 2 + ((V - 0.55) * 1.2) ** 2)
        rgb = ramp(0.5 + 0.4 * (1 - d) + 0.2 * (n - 0.5),
                   [(0, C("#43312a")), (0.4, C("#7c5c50")), (0.75, C("#a88072")), (1, C("#c49c8e"))])
        rgb = mix(rgb, C("#2a1a15"), smoothstep(0.70, 0.95, d) * 0.55)
        return rgb, ga, gc, alpha

    # ── 균사체 공포 기사왕 ──────────────────────────────────────────
    lord_armor = {
        "plate_lord": ("#222830", "#454e58", "#8594a2", "#c0ceda", 0.34, 0.22, 0.0),
        "plate_lord_dark": ("#1b1f25", "#343b43", "#5f6b77", "#909eab", 0.32, 0.25, 0.0),
        "plate_lord_light": ("#353d46", "#5e6a76", "#9cabb9", "#d4e0eb", 0.36, 0.20, 0.30),
        "pauldron_lord": ("#283037", "#4c565f", "#8c9ba9", "#c5d2de", 0.40, 0.22, 0.42),
        "gauntlet_lord": ("#22282d", "#414951", "#76848f", "#aebcc8", 0.32, 0.22, 0.20),
        "boot_lord": ("#1f2429", "#3b424a", "#6e7a86", "#a3b0bc", 0.34, 0.24, 0.0),
        "helm_lord": ("#242a30", "#475059", "#8a97a3", "#c2cfda", 0.34, 0.22, 0.26),
        "helm_lord_light": ("#373f47", "#646f7b", "#a0aebc", "#d7e2ec", 0.34, 0.20, 0.22),
        "helm_lord_dark": ("#14171c", "#2d333a", "#56616c", "#84919d", 0.28, 0.26, 0.0),
    }
    if role in lord_armor:
        d, b, l, h, moss, rust, rune = lord_armor[role]
        pal = {"dark": d, "base": b, "light": l, "hi": h}
        cfg = {"seam_h": 2, "seam_v": 1, "moss": moss, "rust": rust, "rune": rune, "scratches": 4,
               "bevel": 0.34, "rivets": True}
        return armor_paint(fc, pal, cfg)

    if role in ("buckle_lord", "sword_guard_lord", "sword_pommel_lord"):
        # (아래 gold 팔레트 사용)
        n1 = fbm(U, V, 4, 4, seed + 2, 4)
        n2 = fbm(U, V, 10, 10, seed + 9, 2)
        dark, base, light, hi = C("#32260f"), C("#6e5626"), C("#a98c48"), C("#e0c878")
        t = 0.46 + 0.3 * (n1 - 0.5) * 2 + 0.2 * (0.55 - V) + 0.12 * (n2 - 0.5)
        rgb = ramp(t, [(0, dark), (0.45, base), (0.82, light), (1, hi)])
        # 테두리 금장
        edge_m = np.maximum(smoothstep(0.14, 0.02, V), smoothstep(0.86, 0.98, V))
        edge_m = np.maximum(edge_m, np.maximum(smoothstep(0.10, 0.0, U), smoothstep(0.90, 1.0, U)))
        rgb = mix(rgb, hi, edge_m * 0.45)
        rgb = rgb * (1.0 - 0.3 * smoothstep(0.88, 1.0, V))[..., None]
        # 룬/보석 발광
        if face in ("north", "south"):
            dx, dy = (U - 0.5) * 2.0, (V - 0.5) * 2.0
            dm = np.abs(dx) + np.abs(dy)
            gem = smoothstep(0.52, 0.30, dm)
            rgb = mix(rgb, ramp(1.0 - dm, [(0, C("#7a1d5a")), (0.45, C("#e848b8")), (0.8, C("#ff9be4")), (1, C("#fff0fb"))]), gem)
            glow(gem, "#ff6ad4", 0.95)
            glow(smoothstep(0.45, 0.05, dm), "#ffe0f8", 0.9)
            rgb = mix(rgb, C("#2a2113"), smoothstep(0.68, 0.54, dm) * (1 - gem) * 0.5)
        rgb *= fc.edge(None, 0.24)
        return rgb, ga, gc, alpha

    if role in ("rune_socket_lord", "rune_lord", "rune_gem_lord"):
        n = fbm(U, V, 6, 6, seed + 3, 3)
        rgb = ramp(0.35 + 0.3 * n, [(0, C("#161b21")), (0.5, C("#2c3540")), (1, C("#4c5a68"))])
        dx, dy = (U - 0.5) * 2.0, (V - 0.5) * 2.0
        dm = np.abs(dx) + np.abs(dy)
        # 마젠타 룬 다이아몬드
        ring = smoothstep(0.10, 0.03, np.abs(dm - 0.62))
        core = smoothstep(0.46, 0.12, dm)
        glyph = smoothstep(0.08, 0.02, np.abs(np.abs(dx) - np.abs(dy))) * smoothstep(0.56, 0.20, dm)
        rgb = mix(rgb, C("#ff6ad4"), np.clip(ring + core * 0.9, 0, 1) * 0.9)
        rgb = mix(rgb, C("#fff0fb"), np.clip(core * 0.55 + glyph, 0, 1))
        glow(np.clip(ring + core + glyph * 0.8, 0, 1), "#ff5ed6", 1.0)
        glow(core * 0.8, "#ffe4fa", 1.0)
        rgb *= fc.edge(None, 0.25)
        return rgb, ga, gc, alpha

    if role in ("core_lord",):
        dx, dy = (U - 0.5) * 2.0, (V - 0.5) * 2.0
        r = np.sqrt(dx * dx + dy * dy)
        n = fbm(U, V, 5, 5, seed, 3)
        rgb = ramp(1.0 - r * 0.85 + 0.15 * (n - 0.5),
                   [(0, C("#7a1d5a")), (0.35, C("#d83aa8")), (0.68, C("#ff77d8")), (0.9, C("#ffd9f5")), (1, C("#ffffff"))])
        glow(np.ones_like(U), "#ff5ed6", 1.0)
        glow(smoothstep(0.65, 0.15, r), "#ffe6fa", 1.0)
        return rgb, ga, gc, alpha

    if role in ("gem_lord", "rune_strip_lord"):
        if role == "gem_lord":
            dx, dy = (U - 0.5) * 2.0, (V - 0.5) * 2.0
            dm = np.abs(dx) + np.abs(dy)
            facet = 0.5 + 0.5 * np.sin((np.arctan2(dy, dx)) * 4)
            rgb = ramp(1.0 - dm + 0.15 * (facet - 0.5),
                       [(0, C("#6e1a54")), (0.3, C("#c4329e")), (0.62, C("#ff6ad4")), (0.86, C("#ffd6f2")), (1, C("#ffffff"))])
            rgb = mix(rgb, C("#5a1646"), smoothstep(0.78, 0.98, dm) * 0.6)
            glow(np.clip(smoothstep(1.0, 0.2, dm) + 0.3, 0, 1), "#ff5ed6", 1.0)
            glow(smoothstep(0.5, 0.0, dm), "#ffe8fb", 1.0)
            return rgb, ga, gc, alpha
        # 룬 띠 — 어두운 철판에 마젠타 룬 줄
        n = fbm(U, V, 6, 6, seed + 2, 3)
        rgb = ramp(0.35 + 0.3 * n, [(0, C("#14191f")), (0.5, C("#28323c")), (1, C("#4a5866"))])
        row = np.abs(V - 0.5)
        glyph = smoothstep(0.26, 0.10, row) * smoothstep(0.35, 0.65, 0.5 + 0.5 * np.sin(U * math.pi * 7 + 0.6))
        rgb = mix(rgb, C("#ff6ad4"), glyph * 0.9)
        rgb = mix(rgb, C("#ffe4fa"), smoothstep(0.10, 0.02, row) * glyph * 0.8)
        glow(glyph, "#ff5ed6", 0.95)
        rgb *= fc.edge(None, 0.25)
        return rgb, ga, gc, alpha

    if role == "visor_lord":
        n = fbm(U, V, 5, 5, seed + 2, 3)
        rgb = ramp(0.3 + 0.25 * n, [(0, C("#05090c")), (0.5, C("#0e161b")), (1, C("#1c2a30"))])
        ga = np.zeros_like(U); gc[:] = C("#35f0e2")
        if face == "north":
            # 청록 발광 바이저 눈 2개 — 안쪽이 아래로 처진 사나운 눈매
            for side_sign in (-1, 1):
                dxs = (U - 0.5) * 2.0 * side_sign
                # dxs 0.12..0.86 구간, 눈 중앙선이 안쪽(작은 dxs)으로 갈수록 아래로
                eye_u = smoothstep(0.05, 0.22, dxs) * smoothstep(0.88, 0.62, dxs)
                slant_v = 0.50 + 0.22 * (0.5 - dxs)   # dxs 클 때(바깥) 아래로? dxs=0.5→0.5, dxs=0.2→0.566, dxs=0.8→0.434
                eye_v = smoothstep(0.12, 0.045, np.abs(V - slant_v))
                m = np.clip(eye_u * eye_v, 0, 1)
                rgb = mix(rgb, C("#0c3f3c"), smoothstep(0.24, 0.10, np.abs(V - slant_v)) * smoothstep(0.0, 0.12, eye_u) * smoothstep(1.0, 0.78, eye_u) * 0.8)
                rgb = mix(rgb, C("#27b9ae"), m * 0.85)
                rgb = mix(rgb, C("#63f6e8"), smoothstep(0.085, 0.02, np.abs(V - slant_v)) * eye_u * 0.85)
                core = smoothstep(0.045, 0.008, np.abs(V - slant_v)) * smoothstep(0.16, 0.30, dxs) * smoothstep(0.62, 0.44, dxs)
                rgb = mix(rgb, C("#e8fffb"), core * 0.95)
                glow(m, "#35f0e2", 0.85)
                glow(core, "#d8fffb", 1.0)
            # 바이저 틈 (가로 슬롯 테두리)
            slot = smoothstep(0.10, 0.035, V - 0.46) * smoothstep(0.86, 0.94, V + 0.10) * 0 + 0
            # 세로 숨구멍 3줄 (아래턱 부분)
            for cx in (0.3, 0.5, 0.7):
                vents = smoothstep(0.045, 0.012, np.abs(U - cx)) * smoothstep(0.68, 0.78, V) * smoothstep(0.94, 0.84, V)
                rgb = mix(rgb, C("#000000"), vents * 0.85)
            # 눈매 위 아래 판금 테두리 하이라이트
            brow = smoothstep(0.035, 0.0, np.abs(V - 0.34))
            rgb = mix(rgb, C("#8fa0ae"), brow * 0.35)
            rgb = mix(rgb, C("#4d5b67"), smoothstep(0.03, 0.0, np.abs(V - 0.68)) * 0.4)
        else:
            rgb = mix(rgb, C("#2c4a4c"), smoothstep(0.55, 0.85, fbm(U, V, 3, 3, seed + 11, 2)) * 0.5)
        rgb *= fc.edge(None, 0.22)
        return rgb, ga, gc, alpha

    if role in ("moss_lord", "moss_lord_bright"):
        n1 = fbm(U, V, 5.0, 5.0, seed + 3, 4)
        n2 = fbm(U, V, 13, 13, seed + 11, 3)
        strand = vnoise(U, V, 20, 2.0, seed + 17)
        dark, base, light, hi = C("#18200e"), C("#38461c"), C("#647834"), C("#8fa350")
        t = 0.42 + 0.32 * (n1 - 0.5) * 2 + 0.2 * (strand - 0.5) + 0.14 * (0.55 - V)
        if role == "moss_lord_bright":
            t = t + 0.12
        rgb = ramp(t, [(0, dark), (0.45, base), (0.8, light), (1, hi)])
        rgb = rgb * (0.9 + 0.2 * n2[..., None])
        # 작은 이끼 잎/잔가지
        leaf = smoothstep(0.68, 0.86, vnoise(U, V, 24, 14, seed + 29))
        rgb = mix(rgb, hi, leaf * 0.4)
        rgb *= fc.edge(None, 0.26)
        # 발광 포자
        sp = smoothstep(0.86, 0.95, vnoise(U, V, 26, 26, seed + 41))
        glow(sp, "#c6f07a", 0.38)
        return rgb, ga, gc, alpha

    if role in ("cape_lord", "cape_lord_mid", "cape_lord_low", "cape_lord_tatter"):
        pal = {"dark": "#1a2210", "base": "#3c4a22", "light": "#6b7f3a", "hi": "#9db35c"}
        torn = {"cape_lord": 0.0, "cape_lord_mid": 0.55, "cape_lord_low": 1.0, "cape_lord_tatter": 0.9}[role]
        cfg = {"torn": torn, "tear_freq": 11, "spore_glow": 0.32}
        return cape_paint(fc, pal, cfg)

    if role in ("kcap_lord", "kcap_lord_top", "kcap_lord_side", "kcap_frill", "kcap_lord_gill",
                "kcap_small_lord", "kcap_shelf_lord"):
        if role == "kcap_small_lord":
            pal = {
                "dark": "#42203a", "base": "#85486c", "light": "#bd7a9e", "hi": "#e2aec8",
                "spot": "#eedbe7", "spot_hi": "#fbf3f8", "spot_sh": "#96758a",
                "gill_light": "#ffa8de", "gill_dark": "#521238", "gill_glow": "#ff7ad4",
                "gill_glow_a": 0.58, "spot_glow_c": "#ffd9f0",
            }
            cfg = {"ring_freq": 12.0, "spots": 3, "sp_r": 0.072, "side_spots": 1, "spot_glow": 0.16,
                   "side_streak": 16, "side_folds": 7, "fold": 0.14, "radial_fib": 18, "hl": 0.24, "gill_lobes": 22}
        else:
            pal = {
                "dark": "#351730", "base": "#74405f", "light": "#ae7398", "hi": "#d6a2c2",
                "spot": "#ead4e2", "spot_hi": "#f8eef5", "spot_sh": "#805e77",
                "gill_light": "#ff96d8", "gill_dark": "#48102f", "gill_glow": "#ff7ad4",
                "gill_glow_a": 0.62, "spot_glow_c": "#ffd9f0",
            }
            cfg = {"ring_freq": 17.0, "spots": 6, "sp_r": 0.068, "side_spots": 2, "spot_glow": 0.15,
                   "side_streak": 30, "side_folds": 12, "fold": 0.16, "radial_fib": 42, "hl": 0.26, "gill_lobes": 38}
        if role == "kcap_lord_top":
            return mush_cap_paint(fc, pal, cfg)
        if role == "kcap_lord_gill":
            return mush_cap_paint(fc, pal, dict(cfg, force_gill=True))
        if role == "kcap_frill":
            n = fbm(U, V, 10, 10, seed, 3)
            rgb = ramp(0.35 + 0.4 * n + 0.2 * (0.5 - V), [(0, C("#2c1526")), (0.5, C("#5c3350")), (1, C("#966180"))])
            # 주름 결
            s, _ = gill_stripes(U, V, lobes=24, phase=n * 1.5)
            rgb = mix(rgb, C("#d78ab8"), smoothstep(0.6, 0.95, s) * 0.35)
            rgb = rgb * (1.0 - 0.3 * smoothstep(0.55, 1.0, V))[..., None]
            glow(smoothstep(0.72, 0.95, s) * 0.5, "#ff7ad4", 0.45)
            rgb *= fc.edge(None, 0.22)
            return rgb, ga, gc, alpha
        if role == "kcap_shelf_lord":
            if face == "down":
                return mush_cap_paint(fc, pal, dict(cfg, force_gill=True))
            if face == "up":
                return mush_cap_paint(fc, pal, cfg)
            return mush_cap_paint(fc, {"dark": "#3a1d32", "base": "#744764", "light": "#a87392", "hi": "#d6a8c4",
                                       "spot": "#f2e3ec", "spot_hi": "#ffffff", "spot_sh": "#8f6d86",
                                       "gill_light": "#ff9cdc", "gill_dark": "#521236", "gill_glow": "#ff7ad4",
                                       "gill_glow_a": 0.8, "spot_glow_c": "#ffd9f0"},
                                    dict(cfg, side_spots=2))
        if role == "kcap_lord_side" or face == "north" or face == "south" or face == "east" or face == "west":
            if face == "up":
                return mush_cap_paint(fc, pal, cfg)
            if face == "down":
                return mush_cap_paint(fc, pal, dict(cfg, force_gill=True))
            return mush_cap_paint(fc, pal, cfg)
        if face == "up":
            return mush_cap_paint(fc, pal, cfg)
        if face == "down":
            return mush_cap_paint(fc, pal, dict(cfg, force_gill=True))
        return mush_cap_paint(fc, pal, cfg)

    if role == "kcap_spot_lord":
        n = fbm(U, V, 6, 6, seed, 3)
        d = np.sqrt(((U - 0.5) * 1.3) ** 2 + ((V - 0.42) * 1.1) ** 2)
        rgb = ramp(0.35 + 0.55 * (0.95 - 0.9 * d) + 0.2 * (n - 0.5),
                   [(0, C("#7f6078")), (0.4, C("#c9aec2")), (0.75, C("#f0dfea")), (1, C("#ffffff"))])
        rgb = rgb * (1.0 - 0.30 * smoothstep(0.7, 1.0, V))[..., None]
        glow(smoothstep(0.6, 0.1, d), "#ffd9f0", 0.12)
        return rgb, ga, gc, alpha

    if role == "kcap_gill_fin_lord":
        n = fbm(U, V, 8, 8, seed + 2, 2)
        s = 0.5 + 0.5 * np.sin((U * 1.5 + V * 1.0 + n * 0.6) * math.pi * 4)
        dark, mid, light, hot = C("#3a0c2a"), C("#a02a6c"), C("#ff8fd8"), C("#ffe0f5")
        rgb = ramp(0.15 + 0.75 * s + 0.15 * (n - 0.5), [(0, dark), (0.4, mid), (0.78, light), (1, hot)])
        rgb = rgb * (1.0 - 0.35 * smoothstep(0.55, 1.0, V))[..., None]
        glow(smoothstep(0.30, 0.62, s) * (1.0 - 0.3 * V), "#ff7ad4", 0.72)
        rgb *= fc.edge(None, 0.20)
        return rgb, ga, gc, alpha

    if role == "kstem_lord":
        pal = {"dark": "#5e3d62", "base": "#b68cb8", "light": "#e2c4e2", "hi": "#f7e8f6",
               "vein": "#5b2a5e", "fleck": "#d59ad8", "glow": "#ff8fd8"}
        return stem_paint(fc, pal, {"fib_cols": 10, "fleck_a": 0.35, "vein_a": 0.45, "edge": 0.24,
                                    "fleck_glow": 0.25})

    if role in ("sword_blade_lord", "sword_edge_lord", "sword_tip_lord"):
        cfg = {"edge_hl": role != "sword_blade_lord", "rust": 0.45, "moss": 0.45}
        return sword_steel_paint(fc, cfg)

    if role == "sword_groove_lord":
        n = fbm(U, V, 6, 6, seed + 2, 3)
        rgb = ramp(0.3 + 0.3 * n, [(0, C("#0e1318")), (0.5, C("#1c252d")), (1, C("#33414d"))])
        # 홈 가장자리 마젠타 발광선
        edge = np.maximum(smoothstep(0.22, 0.02, U), smoothstep(0.78, 0.98, U))
        rgb = mix(rgb, C("#ff6ad4"), edge * 0.75)
        glow(edge, "#ff5ed6", 0.75)
        # 홈 안쪽으로 흐르는 마젠타 균사
        vein = np.abs(np.sin((U * 2.0 + V * 3.0 + n * 2.0) * math.pi))
        vm = smoothstep(0.10, 0.0, vein) * 0.7
        rgb = mix(rgb, C("#ff9be0"), vm)
        glow(vm, "#ff7ad8", 0.6)
        rgb *= fc.edge(None, 0.15)
        return rgb, ga, gc, alpha

    if role == "sword_core_lord":
        n = fbm(U, V, 8, 2, seed + 3, 3)
        t = 0.5 + 0.35 * (0.5 - np.abs(U - 0.5) * 2) * 1.0 + 0.25 * (n - 0.5) + 0.10 * np.sin(V * 22 + n * 4) * 0.5
        rgb = ramp(t, [(0, C("#a82274")), (0.35, C("#ff4fc4")), (0.65, C("#ff8fe0")), (0.88, C("#ffe0f7")), (1, C("#ffffff"))])
        glow(np.ones_like(U), "#ff5ed6", 1.0)
        glow(smoothstep(0.42, 0.05, np.abs(U - 0.5)), "#fff0fb", 1.0)
        return rgb, ga, gc, alpha

    if role == "sword_hilt_lord":
        n = fbm(U, V, 6, 6, seed + 2, 2)
        wrap = 0.5 + 0.5 * np.sin((V * 6.0 + U * 2.0) * math.pi)
        rgb = ramp(0.25 + 0.5 * wrap + 0.15 * (n - 0.5),
                   [(0, C("#0f0c10")), (0.5, C("#33262f")), (1, C("#6b5562"))])
        # 금장 링
        ring = np.maximum(smoothstep(0.16, 0.04, V), smoothstep(0.84, 0.96, V))
        rgb = mix(rgb, ramp(0.5 * wrap + 0.5 * (1 - np.abs(U - 0.5) * 2), [(0, C("#6b5220")), (0.5, C("#c9a856")), (1, C("#f5e299"))]), ring * 0.9)
        rgb *= fc.edge(None, 0.24)
        return rgb, ga, gc, alpha

    if role == "plate_trim_gold":
        n = fbm(U, V, 5, 5, seed + 2, 3)
        rgb = ramp(0.45 + 0.3 * (n - 0.5) + 0.25 * (0.5 - V),
                   [(0, C("#352810")), (0.45, C("#6c5527")), (0.8, C("#a68a46")), (1, C("#dcc47a"))])
        rgb *= fc.edge(None, 0.24)
        return rgb, ga, gc, alpha

    # ── 공용 미분류 (누락 확인용 자홍 체크) ─────────────────────────
    chk = ((np.floor(U * 4) + np.floor(V * 4)) % 2 == 0)
    rgb = np.where(chk[..., None], np.array([255.0, 0, 255]), np.array([0, 0, 0]))
    return rgb, ga, gc, alpha


# ════════════════════════════════════════════════════════════════
#  모델 1 — 갈색 포자쟁이 (brown_sporeling)
# ════════════════════════════════════════════════════════════════
def model_brown():
    body_c = [
        # 줄기 몸통 — 아래가 넓고 위로 살짝 오므라드는 3단
        Cb((-3.0, 4.5, -2.6), (6.0, 3.0, 5.2), "stem_brown"),
        Cb((-3.4, 7.2, -3.0), (6.8, 3.4, 6.0), "stem_brown"),
        Cb((-2.8, 10.2, -2.4), (5.6, 1.6, 4.8), "stem_brown"),
        # 배 앞쪽 크림빛 배 판
        Cb((-2.1, 5.2, -3.05), (4.2, 5.0, 0.45), "stem_brown_belly"),
        # 어깨/등 살짝 볼록
        Cb((-3.0, 8.4, 2.4), (6.0, 3.2, 1.2), "stem_brown"),
        # 얼굴 — 둥근 큰 눈 2개 + 볼터치 + 입
        Cb((-2.35, 9.0, -3.22), (2.1, 2.3, 0.38), "eye_brown"),
        Cb((0.25, 9.0, -3.22), (2.1, 2.3, 0.38), "eye_brown"),
        Cb((-3.15, 7.9, -3.25), (0.95, 0.85, 0.30), "cheek_brown"),
        Cb((2.20, 7.9, -3.25), (0.95, 0.85, 0.30), "cheek_brown"),
        Cb((-0.75, 8.15, -3.28), (1.5, 0.75, 0.28), "mouth_brown"),
        # 이마 포자 얼룩(작은 발광 반점)
        Cb((-1.4, 11.0, -3.0), (0.7, 0.6, 0.22), "cap_brown_spot", tex_bias=1.0),
        Cb((1.1, 10.7, -3.0), (0.55, 0.5, 0.22), "cap_brown_spot"),
        # 옆구리 작은 기미
        Cb((-3.45, 6.6, -1.2), (0.30, 0.9, 1.0), "cap_brown_spot"),
        Cb((3.15, 6.6, -1.2), (0.30, 0.9, 1.0), "cap_brown_spot"),
    ]

    # 등에 돋은 아기 버섯 3송이 — 갓 테두리 뒤로 밖으로 삐져나오도록 배치
    baby_c = [
        # 아기버섯 1 (왼쪽 위 — 가장 굵음)
        Cb((-2.7, 7.6, 4.2), (1.2, 2.6, 1.2), "stem_brown"),
        Cb((-3.7, 9.8, 3.3), (3.2, 1.5, 3.4), "baby_cap_brown"),
        Cb((-3.0, 11.2, 3.9), (2.0, 0.8, 2.2), "baby_cap_brown"),
        # 아기버섯 2 (오른쪽 아래)
        Cb((0.8, 7.2, 4.4), (1.1, 2.4, 1.1), "stem_brown", rotation=(10, 0, -12), pivot=(1.4, 8.2, 5.0)),
        Cb((0.0, 9.2, 3.5), (2.8, 1.3, 2.9), "baby_cap_brown", rotation=(10, 0, -12), pivot=(1.4, 8.2, 5.0)),
        Cb((0.5, 10.4, 4.1), (1.8, 0.7, 1.9), "baby_cap_brown", rotation=(10, 0, -12), pivot=(1.4, 8.2, 5.0)),
        # 아기버섯 3 (가운데 작게)
        Cb((-0.9, 8.6, 5.0), (0.9, 1.8, 0.9), "stem_brown"),
        Cb((-1.6, 10.1, 4.3), (2.3, 1.1, 2.4), "baby_cap_brown"),
        Cb((-1.3, 11.1, 4.7), (1.6, 0.6, 1.7), "baby_cap_brown"),
    ]

    # 큰 갓 — 다층 우산형 (위→아래: 왕관, 돔3, 돔2, 돔1, 테두리, 아가미)
    cap_c = [
        # 아가미 — 위에서 본 밑면 판 + 3D 주름 살
        Cb((-3.6, 10.35, -3.6), (7.2, 0.45, 7.2), "cap_brown_gill"),
        Cb((-4.9, 10.75, -4.9), (9.8, 0.55, 9.8), "cap_brown_gill"),
        # 아가미 방사형 살 8개 (3D)
        radial_cube(0, 10.15, 0, 2.9, 0, (0.55, 0.55, 4.8), "cap_brown_frill"),
        radial_cube(0, 10.15, 0, 2.9, 45, (0.55, 0.55, 4.8), "cap_brown_frill"),
        radial_cube(0, 10.15, 0, 2.9, 90, (0.55, 0.55, 4.8), "cap_brown_frill"),
        radial_cube(0, 10.15, 0, 2.9, 135, (0.55, 0.55, 4.8), "cap_brown_frill"),
        radial_cube(0, 10.15, 0, 2.9, 180, (0.55, 0.55, 4.8), "cap_brown_frill"),
        radial_cube(0, 10.15, 0, 2.9, 225, (0.55, 0.55, 4.8), "cap_brown_frill"),
        radial_cube(0, 10.15, 0, 2.9, 270, (0.55, 0.55, 4.8), "cap_brown_frill"),
        radial_cube(0, 10.15, 0, 2.9, 315, (0.55, 0.55, 4.8), "cap_brown_frill"),
        # 테두리(프릴) 층 — 8각 판 형태
        Cb((-5.4, 11.3, -3.0), (10.8, 1.7, 6.0), "cap_brown_side"),
        Cb((-3.0, 11.3, -5.4), (6.0, 1.7, 10.8), "cap_brown_side"),
        Cb((-2.9, 11.3, -4.5), (5.8, 1.7, 9.0), "cap_brown_side", rotation=(0, 45, 0), pivot=(0, 12.15, 0)),
        Cb((-2.9, 11.3, -4.5), (5.8, 1.7, 9.0), "cap_brown_side", rotation=(0, -45, 0), pivot=(0, 12.15, 0)),
        # 돔 2층
        Cb((-4.6, 13.0, -2.6), (9.2, 1.3, 5.2), "cap_brown_side"),
        Cb((-2.6, 13.0, -4.6), (5.2, 1.3, 9.2), "cap_brown_side"),
        Cb((-2.5, 13.0, -3.9), (5.0, 1.3, 7.8), "cap_brown_side", rotation=(0, 45, 0), pivot=(0, 13.65, 0)),
        Cb((-2.5, 13.0, -3.9), (5.0, 1.3, 7.8), "cap_brown_side", rotation=(0, -45, 0), pivot=(0, 13.65, 0)),
        # 돔 3층
        Cb((-3.4, 14.3, -1.9), (6.8, 0.7, 3.8), "cap_brown_top"),
        Cb((-1.9, 14.3, -3.4), (3.8, 0.7, 6.8), "cap_brown_top"),
        Cb((-1.8, 14.3, -2.9), (3.6, 0.7, 5.8), "cap_brown_top", rotation=(0, 45, 0), pivot=(0, 14.65, 0)),
        Cb((-1.8, 14.3, -2.9), (3.6, 0.7, 5.8), "cap_brown_top", rotation=(0, -45, 0), pivot=(0, 14.65, 0)),
        # 꼭지 왕관
        Cb((-1.4, 15.0, -1.4), (2.8, 0.8, 2.8), "cap_brown_top"),
        # 갓 위 돋은 크림 반점 (입체 돌기)
        Cb((-3.2, 14.95, -1.0), (1.2, 0.45, 1.0), "cap_brown_spot"),
        Cb((1.6, 14.95, -1.6), (1.0, 0.45, 0.9), "cap_brown_spot"),
        Cb((-0.6, 15.75, 0.4), (0.9, 0.4, 0.9), "cap_brown_spot"),
        Cb((-4.6, 13.2, 0.8), (1.1, 0.9, 1.0), "cap_brown_spot"),
        Cb((3.3, 13.2, -1.0), (1.0, 0.8, 1.0), "cap_brown_spot"),
        # 테두리 프릴 조각 6개 (살짝 처진 톱니)
    ]
    for ang, r in ((15, 5.3), (75, 5.3), (135, 5.3), (195, 5.3), (255, 5.3), (315, 5.3)):
        cap_c.append(radial_cube(0, 11.1, 0, r, ang, (1.7, 1.1, 1.0), "cap_brown_frill", tilt=-18))

    # 뿌리 팔 2개 (좌우 대칭)
    arm_l = [
        Cb((-5.7, 7.7, -0.9), (2.3, 2.9, 2.9), "stem_brown", rotation=(0, 0, 8), pivot=(-4.6, 9.6, 0.5)),
        Cb((-6.3, 5.4, -1.0), (2.0, 2.9, 2.7), "stem_brown", rotation=(0, 0, -6), pivot=(-5.4, 7.2, 0.3)),
        Cb((-6.8, 4.3, -1.9), (1.0, 1.4, 1.0), "root_brown", rotation=(-14, 0, 8), pivot=(-6.3, 5.0, -1.4)),
        Cb((-5.9, 4.1, -2.0), (1.0, 1.5, 1.0), "root_brown", rotation=(-4, 0, 0), pivot=(-5.4, 5.0, -1.5)),
        Cb((-7.3, 4.3, -0.2), (0.9, 1.3, 0.9), "root_brown_tip", rotation=(10, 0, 18), pivot=(-6.6, 5.0, 0.2)),
        Cb((-6.5, 4.0, 0.9), (0.9, 1.2, 0.9), "root_brown_tip", rotation=(24, 0, 2), pivot=(-6.2, 4.9, 0.9)),
    ]
    arm_r = [mirror_cube(c) for c in arm_l]

    # 뿌리 다리 2개
    leg_l = [
        Cb((-3.7, 2.6, -1.8), (2.4, 2.8, 3.4), "stem_brown"),
        Cb((-3.5, 0.5, -1.6), (2.1, 2.4, 3.0), "stem_brown"),
        Cb((-4.0, 0.0, -3.1), (1.2, 1.0, 1.6), "root_brown"),
        Cb((-2.7, 0.0, -2.9), (1.1, 0.9, 1.5), "root_brown_tip"),
        Cb((-4.6, 0.0, -0.8), (1.0, 0.9, 1.5), "root_brown"),
        Cb((-1.2, 0.0, -1.0), (0.9, 0.8, 1.3), "root_brown_tip"),
    ]
    leg_r = [mirror_cube(c) for c in leg_l]

    bones = [
        Bone("body", pivot=(0, 5, 0), cubes=body_c),
        Bone("babyMushrooms", pivot=(0, 9.0, 4.0), parent="body", cubes=baby_c),
        Bone("cap", pivot=(0, 10.6, 0), parent="body", cubes=cap_c),
        Bone("armLeft", pivot=(-4.4, 9.6, 0.4), parent="body", cubes=arm_l),
        Bone("armRight", pivot=(4.4, 9.6, 0.4), parent="body", cubes=arm_r),
        Bone("legLeft", pivot=(-2.5, 4.8, 0), parent="body", cubes=leg_l),
        Bone("legRight", pivot=(2.5, 4.8, 0), parent="body", cubes=leg_r),
    ]
    return ModelDef("brown_sporeling", 256, 256, bones, "갈색 포자쟁이", (0.65, 0.95),
                    brown_anims(), density_max=4.0, subtitle="층진 버섯 갓 · 3D 아가미 · 등 아기버섯")


def brown_anims():
    idle = {"loop": True, "animation_length": 2.4, "bones": {
        "body": {"position": {"0.0": [0, 0, 0], "1.2": [0, 0.45, 0], "2.4": [0, 0, 0]}},
        "cap": {"rotation": {"0.0": [0, 0, 0], "0.6": [2.8, 0, 1.6], "1.2": [-1.6, 0, -1.6], "1.8": [2.2, 0, 1.0], "2.4": [0, 0, 0]}},
        "babyMushrooms": {"rotation": {"0.0": [0, 0, 0], "0.8": [3, 3, -2], "1.6": [-2, -3, 2], "2.4": [0, 0, 0]}},
        "armLeft": {"rotation": {"0.0": [0, 0, 6], "1.2": [5, 0, 11], "2.4": [0, 0, 6]}},
        "armRight": {"rotation": {"0.0": [0, 0, -6], "1.2": [5, 0, -11], "2.4": [0, 0, -6]}},
    }}
    walk = {"loop": True, "animation_length": 0.8, "bones": {
        "body": {"position": {"0.0": [0, 0, 0], "0.2": [0, 0.65, 0], "0.4": [0, 0, 0], "0.6": [0, 0.65, 0], "0.8": [0, 0, 0]},
                 "rotation": {"0.0": [0, 0, 3], "0.4": [0, 0, -3], "0.8": [0, 0, 3]}},
        "legLeft": {"rotation": {"0.0": [30, 0, 0], "0.4": [-30, 0, 0], "0.8": [30, 0, 0]}},
        "legRight": {"rotation": {"0.0": [-30, 0, 0], "0.4": [30, 0, 0], "0.8": [-30, 0, 40]}},
        "armLeft": {"rotation": {"0.0": [-26, 0, 8], "0.4": [26, 0, 8], "0.8": [-26, 0, 8]}},
        "armRight": {"rotation": {"0.0": [26, 0, -8], "0.4": [-26, 0, -8], "0.8": [26, 0, -8]}},
        "cap": {"rotation": {"0.0": [3.5, 0, 0], "0.2": [0, 0, 2.5], "0.4": [-3.5, 0, 0], "0.6": [0, 0, -2.5], "0.8": [3.5, 0, 0]}},
        "babyMushrooms": {"rotation": {"0.0": [4, 0, 0], "0.4": [-4, 0, 0], "0.8": [4, 0, 0]}},
    }}
    walk["bones"]["legRight"]["rotation"]["0.8"] = [30, 0, 0]
    # 점프 허리박치기 — 웅크렸다가 머리(갓)로 들이박기
    attack = {"loop": False, "animation_length": 0.55, "bones": {
        "body": {"position": {"0.0": [0, 0, 0], "0.16": [0, -0.4, 0.3], "0.30": [0, 0.5, -1.2], "0.45": [0, 0, 0]},
                 "rotation": {"0.0": [0, 0, 0], "0.16": [-16, 0, 0], "0.30": [22, 0, 0], "0.45": [0, 0, 0]}},
        "cap": {"rotation": {"0.0": [0, 0, 0], "0.16": [-12, 0, 0], "0.30": [16, 0, 0], "0.55": [0, 0, 0]}},
        "armLeft": {"rotation": {"0.0": [0, 0, 6], "0.16": [40, 0, 16], "0.30": [-58, 0, 4], "0.55": [0, 0, 6]}},
        "armRight": {"rotation": {"0.0": [0, 0, -6], "0.16": [40, 0, -16], "0.30": [-58, 0, -4], "0.55": [0, 0, -6]}},
        "legLeft": {"rotation": {"0.0": [0, 0, 0], "0.16": [18, 0, 0], "0.30": [-26, 0, 0], "0.55": [0, 0, 0]}},
        "legRight": {"rotation": {"0.0": [0, 0, 0], "0.16": [18, 0, 0], "0.30": [-26, 0, 0], "0.55": [0, 0, 0]}},
        "babyMushrooms": {"rotation": {"0.0": [0, 0, 0], "0.16": [10, 0, 0], "0.30": [-14, 0, 0], "0.55": [0, 0, 0]}},
    }}
    hurt = {"loop": False, "animation_length": 0.35, "bones": {
        "body": {"rotation": {"0.0": [0, 0, 0], "0.10": [-18, 0, 7], "0.35": [0, 0, 0]}},
        "cap": {"rotation": {"0.0": [0, 0, 0], "0.10": [14, 0, -9], "0.35": [0, 0, 0]}},
        "armLeft": {"rotation": {"0.0": [0, 0, 6], "0.10": [-34, 0, 36], "0.35": [0, 0, 6]}},
        "armRight": {"rotation": {"0.0": [0, 0, -6], "0.10": [-34, 0, -36], "0.35": [0, 0, -6]}},
    }}
    death = {"loop": "hold_on_last_frame", "animation_length": 0.9, "bones": {
        "body": {"rotation": {"0.0": [0, 0, 0], "0.35": [-26, 0, 0], "0.9": [-88, 0, 0]},
                 "position": {"0.0": [0, 0, 0], "0.9": [0, -0.8, 0]}},
        "cap": {"rotation": {"0.0": [0, 0, 0], "0.5": [26, 0, 0], "0.9": [18, 0, 0]}},
        "armLeft": {"rotation": {"0.0": [0, 0, 6], "0.45": [-60, 0, 42], "0.9": [-42, 0, 72]}},
        "armRight": {"rotation": {"0.0": [0, 0, -6], "0.45": [-60, 0, -42], "0.9": [-42, 0, -72]}},
        "legLeft": {"rotation": {"0.0": [0, 0, 0], "0.6": [-30, 0, 0], "0.9": [-42, 0, 0]}},
        "legRight": {"rotation": {"0.0": [0, 0, 0], "0.6": [-30, 0, 0], "0.9": [-42, 0, 0]}},
        "babyMushrooms": {"rotation": {"0.0": [0, 0, 0], "0.6": [-18, 0, 0], "0.9": [-28, 0, 0]}},
    }}
    return {"idle": idle, "walk": walk, "attack": attack, "hurt": hurt, "death": death}


# ════════════════════════════════════════════════════════════════
#  모델 2 — 붉은 포자쟁이 (red_sporeling)
# ════════════════════════════════════════════════════════════════
def model_red():
    body_c = [
        # 줄기 몸통 — 아래 넓게, 위로 갈수록 좁아지는 4단
        Cb((-4.2, 5.0, -3.6), (8.4, 4.2, 7.2), "stem_red_dark"),
        Cb((-4.7, 8.8, -4.1), (9.4, 4.4, 8.2), "stem_red"),
        Cb((-4.0, 12.6, -3.4), (8.0, 3.4, 6.8), "stem_red"),
        Cb((-3.2, 15.2, -2.8), (6.4, 1.6, 5.6), "stem_red"),
        # 어깨 뒤쪽 결절
        Cb((-3.6, 11.6, 3.0), (7.2, 3.0, 1.2), "stem_red_dark"),
        # 얼굴 — 사나운 노란 눈 2개 + 눈두덩 + 찢어진 입 + 이빨
        Cb((-3.35, 13.1, -3.95), (2.7, 3.1, 0.45), "eye_red_socket"),
        Cb((0.65, 13.1, -3.95), (2.7, 3.1, 0.45), "eye_red_socket"),
        Cb((-2.95, 13.55, -4.18), (1.9, 2.3, 0.36), "eye_red"),
        Cb((1.05, 13.55, -4.18), (1.9, 2.3, 0.36), "eye_red"),
        # 치켜올라간 눈썹 돌기
        Cb((-3.6, 15.35, -4.05), (2.9, 0.9, 0.65), "stem_red_dark", rotation=(0, 0, -16), pivot=(-2.15, 15.8, -3.8)),
        Cb((0.7, 15.35, -4.05), (2.9, 0.9, 0.65), "stem_red_dark", rotation=(0, 0, 16), pivot=(2.15, 15.8, -3.8)),
        # 찢어진 입
        Cb((-1.7, 11.3, -4.15), (3.4, 1.35, 0.42), "mouth_red"),
        Cb((-1.25, 11.25, -4.32), (0.62, 0.85, 0.30), "tooth_ivory", rotation=(0, 0, 6), pivot=(-0.94, 11.67, -4.2)),
        Cb((0.63, 11.25, -4.32), (0.62, 0.85, 0.30), "tooth_ivory", rotation=(0, 0, -6), pivot=(0.94, 11.67, -4.2)),
        Cb((-3.0, 10.9, -4.0), (0.7, 1.1, 0.32), "tooth_ivory", rotation=(0, 0, 24), pivot=(-2.65, 11.45, -4.0)),
        Cb((2.3, 10.9, -4.0), (0.7, 1.1, 0.32), "tooth_ivory", rotation=(0, 0, -24), pivot=(2.65, 11.45, -4.0)),
        # 볼의 발광 포자 반점 2개
        Cb((-3.9, 10.3, -3.4), (0.8, 0.8, 0.35), "sac_red_pustule"),
        Cb((3.1, 10.3, -3.4), (0.8, 0.8, 0.35), "sac_red_pustule"),
    ]

    # 등 위 독포자 주머니 (sac) — 반투명 자줏빛 막 + 노랗게 빛나는 농포 (등 뒤로 빵 빼주게)
    sac_c = [
        Cb((-3.6, 10.2, 4.3), (7.2, 7.0, 4.2), "sac_red"),
        Cb((-2.6, 13.4, 4.1), (5.2, 3.4, 3.6), "sac_red"),
        Cb((-2.8, 7.4, 4.2), (5.6, 3.2, 3.4), "sac_red_dark"),
        # 농포 돌기
        Cb((-2.8, 12.4, 8.2), (2.0, 2.0, 1.4), "sac_red_pustule"),
        Cb((1.1, 10.6, 8.4), (1.7, 1.7, 1.4), "sac_red_pustule"),
        Cb((-1.6, 8.6, 7.8), (1.6, 1.6, 1.2), "sac_red_pustule"),
        Cb((1.6, 13.8, 7.6), (1.4, 1.4, 1.2), "sac_red_pustule"),
        Cb((-3.8, 11.2, 7.6), (1.3, 1.3, 1.0), "sac_red_pustule"),
        # 주머니를 몸통에 묶은 균사 밧줄 3줄
        Cb((-4.0, 11.2, 2.6), (8.0, 0.9, 1.2), "vine_red", rotation=(0, 0, 8), pivot=(0, 11.65, 3.2)),
        Cb((-3.8, 14.4, 3.0), (7.6, 0.85, 1.2), "vine_red", rotation=(0, 0, -7), pivot=(0, 14.8, 3.6)),
        Cb((-4.2, 9.0, 2.8), (8.4, 0.8, 1.2), "vine_red", rotation=(0, 0, 4), pivot=(0, 9.4, 3.4)),
    ]

    # 큰 붉은 독버섯 갓 — 다층 (프릴/테두리/돔2/돔3/돔4/왕관) + 3D 주름
    cap_c = [
        # 아가미 판
        Cb((-5.0, 15.35, -5.0), (10.0, 0.55, 10.0), "cap_red_gill"),
        Cb((-6.8, 15.85, -6.8), (13.6, 0.6, 13.6), "cap_red_gill"),
    ]
    for i in range(10):
        cap_c.append(radial_cube(0, 15.05, 0, 3.4, i * 36, (0.62, 0.55, 6.2), "kcap_gill_fin_lord"))
    # 테두리(프릴) 층 8각 판
    cap_c += [
        Cb((-7.4, 16.45, -3.9), (14.8, 2.0, 7.8), "cap_red_side"),
        Cb((-3.9, 16.45, -7.4), (7.8, 2.0, 14.8), "cap_red_side"),
        Cb((-3.8, 16.45, -5.8), (7.6, 2.0, 11.6), "cap_red_side", rotation=(0, 45, 0), pivot=(0, 17.45, 0)),
        Cb((-3.8, 16.45, -5.8), (7.6, 2.0, 11.6), "cap_red_side", rotation=(0, -45, 0), pivot=(0, 17.45, 0)),
        # 돔 2층
        Cb((-6.3, 18.45, -3.2), (12.6, 2.4, 6.4), "cap_red_side"),
        Cb((-3.2, 18.45, -6.3), (6.4, 2.4, 12.6), "cap_red_side"),
        Cb((-3.1, 18.45, -4.9), (6.2, 2.4, 9.8), "cap_red_side", rotation=(0, 45, 0), pivot=(0, 19.65, 0)),
        Cb((-3.1, 18.45, -4.9), (6.2, 2.4, 9.8), "cap_red_side", rotation=(0, -45, 0), pivot=(0, 19.65, 0)),
        # 돔 3층
        Cb((-4.7, 20.85, -2.4), (9.4, 1.9, 4.8), "cap_red_top"),
        Cb((-2.4, 20.85, -4.7), (4.8, 1.9, 9.4), "cap_red_top"),
        Cb((-2.3, 20.85, -3.7), (4.6, 1.9, 7.4), "cap_red_top", rotation=(0, 45, 0), pivot=(0, 21.8, 0)),
        Cb((-2.3, 20.85, -3.7), (4.6, 1.9, 7.4), "cap_red_top", rotation=(0, -45, 0), pivot=(0, 21.8, 0)),
        # 돔 4층
        Cb((-2.9, 22.75, -1.5), (5.8, 1.3, 3.0), "cap_red_top"),
        Cb((-1.5, 22.75, -2.9), (3.0, 1.3, 5.8), "cap_red_top"),
        Cb((-1.4, 22.75, -2.3), (2.8, 1.3, 4.6), "cap_red_top", rotation=(0, 45, 0), pivot=(0, 23.4, 0)),
        Cb((-1.4, 22.75, -2.3), (2.8, 1.3, 4.6), "cap_red_top", rotation=(0, -45, 0), pivot=(0, 23.4, 0)),
        # 왕관 꼭지
        Cb((-1.2, 24.0, -1.2), (2.4, 0.8, 2.4), "cap_red_top"),
        # 입체 흰 반점 돌기
        Cb((-4.3, 22.6, -0.3), (1.5, 0.55, 1.4), "cap_red_spot"),
        Cb((2.7, 22.55, -0.8), (1.3, 0.55, 1.2), "cap_red_spot"),
        Cb((-0.5, 24.6, 0.5), (1.0, 0.45, 1.0), "cap_red_spot"),
        Cb((-5.6, 20.35, 0.5), (1.4, 1.0, 1.3), "cap_red_spot"),
        Cb((4.2, 20.35, -0.6), (1.3, 1.0, 1.2), "cap_red_spot"),
        Cb((-2.4, 18.3, 2.9), (1.5, 1.0, 1.2), "cap_red_spot"),
        Cb((1.6, 18.3, -4.0), (1.3, 1.0, 1.1), "cap_red_spot"),
    ]
    # 테두리 프릴 조각 8개
    for i in range(8):
        cap_c.append(radial_cube(0, 16.15, 0, 7.1, i * 45 + 22.5, (2.2, 1.3, 1.4), "frill_red", tilt=-20))

    # 뒤틀린 균사체 덩굴 팔 (좌우 대칭, 비틀린 마디 + 발광 포자 싹)
    arm_l = [
        Cb((-6.9, 12.8, -0.9), (2.3, 2.8, 2.5), "vine_red", rotation=(0, 0, 20), pivot=(-5.7, 14.1, 0.3)),
        Cb((-8.4, 10.9, -0.8), (2.0, 2.8, 2.2), "vine_red", rotation=(0, 0, -16), pivot=(-7.7, 12.2, 0.2)),
        Cb((-7.7, 8.5, -0.7), (1.9, 2.7, 2.1), "vine_red", rotation=(8, 0, 22), pivot=(-7.3, 9.9, 0.3)),
        Cb((-8.9, 6.3, -0.6), (1.7, 2.6, 1.9), "vine_red", rotation=(-8, 0, -26), pivot=(-8.2, 7.5, 0.3)),
        Cb((-8.1, 4.4, -0.6), (1.4, 2.2, 1.6), "vine_red_bright", rotation=(0, 0, 30), pivot=(-7.6, 5.4, 0.2)),
        # 끝마디 발광 포자 싹 3갈래
        Cb((-9.3, 3.3, -1.0), (1.0, 1.6, 1.0), "vine_red_bright", rotation=(10, 0, -34), pivot=(-8.6, 4.2, -0.4)),
        Cb((-7.5, 3.0, -0.9), (1.0, 1.6, 1.0), "vine_red_bright", rotation=(-6, 0, 20), pivot=(-7.3, 4.0, -0.3)),
        Cb((-8.6, 3.6, 0.7), (0.95, 1.5, 0.95), "vine_red_bright", rotation=(28, 0, 4), pivot=(-8.4, 4.5, 0.7)),
        # 어깨 장식 균사 덩어리
        Cb((-5.9, 14.2, -1.0), (1.8, 1.6, 2.2), "vine_red", rotation=(0, 0, -18), pivot=(-5.0, 15.0, 0.0)),
    ]
    arm_r = [mirror_cube(c) for c in arm_l]

    # 뿌리 다리 (좌우)
    leg_l = [
        Cb((-4.8, 4.0, -2.7), (3.2, 4.4, 4.9), "stem_red_dark"),
        Cb((-4.5, 1.0, -2.5), (2.8, 3.4, 4.3), "stem_red_dark"),
        Cb((-5.5, 0.0, -4.6), (1.5, 1.3, 2.0), "root_brown"),
        Cb((-3.9, 0.0, -4.4), (1.3, 1.1, 1.8), "root_brown_tip"),
        Cb((-6.2, 0.0, -1.5), (1.2, 1.1, 1.8), "root_brown"),
        Cb((-1.6, 0.0, -1.8), (1.1, 1.0, 1.6), "root_brown_tip"),
        # 무릎 균사 덩굴
        Cb((-5.2, 3.2, -3.0), (3.4, 0.8, 5.2), "vine_red", rotation=(0, 0, 4), pivot=(-3.5, 3.6, -0.4)),
    ]
    leg_r = [mirror_cube(c) for c in leg_l]

    bones = [
        Bone("body", pivot=(0, 6, 0), cubes=body_c),
        Bone("sac", pivot=(0, 12, 4.6), parent="body", cubes=sac_c),
        Bone("cap", pivot=(0, 16.0, 0), parent="body", cubes=cap_c),
        Bone("armLeft", pivot=(-5.1, 14.4, 0.2), parent="body", cubes=arm_l),
        Bone("armRight", pivot=(5.1, 14.4, 0.2), parent="body", cubes=arm_r),
        Bone("legLeft", pivot=(-2.9, 7.8, 0), parent="body", cubes=leg_l),
        Bone("legRight", pivot=(2.9, 7.8, 0), parent="body", cubes=leg_r),
    ]
    return ModelDef("red_sporeling", 512, 512, bones, "붉은 포자쟁이", (0.9, 1.45),
                    red_anims(), density_max=4.0, subtitle="붉은 독버섯 갓 · 발광 노란눈 · 독포자 주머니")


def red_anims():
    idle = {"loop": True, "animation_length": 2.8, "bones": {
        "body": {"position": {"0.0": [0, 0, 0], "1.4": [0, 0.55, 0], "2.8": [0, 0, 0]}},
        "cap": {"rotation": {"0.0": [0, 0, 0], "0.7": [2.6, 0, 1.6], "1.4": [-1.6, 0, -1.7], "2.1": [2.0, 0, 1.2], "2.8": [0, 0, 0]}},
        "sac": {"position": {"0.0": [0, 0, 0], "1.4": [0, 0.35, 0.45], "2.8": [0, 0, 0]},
                "rotation": {"0.0": [0, 0, 0], "1.4": [3, 0, 0], "2.8": [0, 0, 0]}},
        "armLeft": {"rotation": {"0.0": [0, 0, 8], "0.9": [6, 0, 14], "1.8": [-3, 0, 9], "2.8": [0, 0, 8]}},
        "armRight": {"rotation": {"0.0": [0, 0, -8], "0.9": [-3, 0, -9], "1.8": [6, 0, -14], "2.8": [0, 0, -8]}},
    }}
    walk = {"loop": True, "animation_length": 1.0, "bones": {
        "body": {"position": {"0.0": [0, 0, 0], "0.25": [0, 0.75, 0], "0.5": [0, 0, 0], "0.75": [0, 0.75, 0], "1.0": [0, 0, 0]},
                 "rotation": {"0.0": [0, 0, 3], "0.5": [0, 0, -3], "1.0": [0, 0, 3]}},
        "legLeft": {"rotation": {"0.0": [26, 0, 0], "0.5": [-26, 0, 0], "1.0": [26, 0, 0]}},
        "legRight": {"rotation": {"0.0": [-26, 0, 0], "0.5": [26, 0, 0], "1.0": [-26, 0, 0]}},
        "armLeft": {"rotation": {"0.0": [-24, 0, 10], "0.25": [0, 0, 18], "0.5": [24, 0, 10], "0.75": [0, 0, 18], "1.0": [-24, 0, 10]}},
        "armRight": {"rotation": {"0.0": [24, 0, -10], "0.25": [0, 0, -18], "0.5": [-24, 0, -10], "0.75": [0, 0, -18], "1.0": [24, 0, -10]}},
        "cap": {"rotation": {"0.0": [3.5, 0, 0], "0.25": [0, 0, 2.4], "0.5": [-3.5, 0, 0], "0.75": [0, 0, -2.4], "1.0": [3.5, 0, 0]}},
        "sac": {"position": {"0.0": [0, 0, 0], "0.25": [0, 0.3, 0.35], "0.5": [0, 0, 0], "0.75": [0, 0.3, 0.35], "1.0": [0, 0, 0]}},
    }}
    # 양팔 덩굴 채찍 휘두르기 + 몸통 돌진
    attack = {"loop": False, "animation_length": 0.7, "bones": {
        "body": {"position": {"0.0": [0, 0, 0], "0.18": [0, 0.2, 0.4], "0.36": [0, 0.3, -1.4], "0.55": [0, 0, 0]},
                 "rotation": {"0.0": [0, 0, 0], "0.18": [-14, 0, 0], "0.36": [20, 0, 0], "0.7": [0, 0, 0]}},
        "cap": {"rotation": {"0.0": [0, 0, 0], "0.18": [-12, 0, 0], "0.36": [16, 0, 0], "0.7": [0, 0, 0]}},
        "armLeft": {"rotation": {"0.0": [0, 0, 8], "0.18": [-120, 0, 40], "0.36": [52, 0, 6], "0.7": [0, 0, 8]}},
        "armRight": {"rotation": {"0.0": [0, 0, -8], "0.18": [-120, 0, -40], "0.36": [52, 0, -6], "0.7": [0, 0, -8]}},
        "legLeft": {"rotation": {"0.0": [0, 0, 0], "0.18": [14, 0, 0], "0.36": [-22, 0, 0], "0.7": [0, 0, 0]}},
        "legRight": {"rotation": {"0.0": [0, 0, 0], "0.18": [14, 0, 0], "0.36": [-22, 0, 0], "0.7": [0, 0, 0]}},
        "sac": {"position": {"0.0": [0, 0, 0], "0.18": [0, 0.5, 0.6], "0.36": [0, -0.2, -0.3], "0.7": [0, 0, 0]}},
    }}
    hurt = {"loop": False, "animation_length": 0.4, "bones": {
        "body": {"rotation": {"0.0": [0, 0, 0], "0.10": [-16, 0, 6], "0.4": [0, 0, 0]}},
        "cap": {"rotation": {"0.0": [0, 0, 0], "0.10": [14, 0, -8], "0.4": [0, 0, 0]}},
        "armLeft": {"rotation": {"0.0": [0, 0, 8], "0.10": [-32, 0, 34], "0.4": [0, 0, 8]}},
        "armRight": {"rotation": {"0.0": [0, 0, -8], "0.10": [-32, 0, -34], "0.4": [0, 0, -8]}},
        "sac": {"rotation": {"0.0": [0, 0, 0], "0.10": [-10, 0, 0], "0.4": [0, 0, 0]}},
    }}
    death = {"loop": "hold_on_last_frame", "animation_length": 1.1, "bones": {
        "body": {"rotation": {"0.0": [0, 0, 0], "0.4": [-24, 0, 0], "1.1": [-88, 0, 0]},
                 "position": {"0.0": [0, 0, 0], "1.1": [0, -1.2, 0]}},
        "cap": {"rotation": {"0.0": [0, 0, 0], "0.6": [26, 0, 0], "1.1": [18, 0, 0]}},
        "armLeft": {"rotation": {"0.0": [0, 0, 8], "0.5": [-58, 0, 44], "1.1": [-40, 0, 74]}},
        "armRight": {"rotation": {"0.0": [0, 0, -8], "0.5": [-58, 0, -44], "1.1": [-40, 0, -74]}},
        "legLeft": {"rotation": {"0.0": [0, 0, 0], "0.7": [-28, 0, 0], "1.1": [-40, 0, 0]}},
        "legRight": {"rotation": {"0.0": [0, 0, 0], "0.7": [-28, 0, 0], "1.1": [-40, 0, 0]}},
        "sac": {"position": {"0.0": [0, 0, 0], "0.6": [0, 0.4, 0.5], "1.1": [0, -0.2, 0]}},
    }}
    return {"idle": idle, "walk": walk, "attack": attack, "hurt": hurt, "death": death}


# ════════════════════════════════════════════════════════════════
#  모델 3 — 숲 곰 (forest_bear)
# ════════════════════════════════════════════════════════════════
def model_bear():
    body_c = [
        # 몸통 — 어깨가 높고 엉덩이가 낮은 굵은 곰 체형
        Cb((-6.4, 12.0, -8.0), (12.8, 9.8, 20.0), "fur_bear"),
        Cb((-7.0, 14.0, -10.4), (14.0, 9.6, 9.2), "fur_bear"),          # 앞가슴(넓은 어깨)
        Cb((-5.6, 11.8, 7.4), (11.2, 8.2, 6.0), "fur_bear_dark"),        # 엉덩이
        Cb((-5.0, 10.8, -7.4), (10.0, 2.6, 17.4), "belly_bear"),         # 배 판
        # 어깨 혹 (muscle hump) — 3단으로 둥글게
        Cb((-5.4, 22.2, -7.4), (10.8, 3.6, 8.8), "fur_bear_light"),
        Cb((-4.4, 25.2, -6.2), (8.8, 1.8, 6.8), "fur_bear_light"),
        Cb((-3.2, 26.6, -5.0), (6.4, 0.9, 4.6), "fur_bear_light"),
        # 목덜미 갈기 (ruff) — 겹겹 털 조각
        Cb((-7.6, 16.0, -12.6), (15.2, 6.4, 3.4), "neck_ruff", rotation=(14, 0, 0), pivot=(0, 19.0, -11.0)),
        Cb((-6.6, 12.6, -12.9), (13.2, 4.4, 2.2), "neck_ruff", rotation=(24, 0, 0), pivot=(0, 14.5, -12.0)),
        # 옆구리/어깨 털 뭉치 (실루엣을 깨는 겹겹 털)
        *pair([
            Cb((-8.2, 15.0, -10.0), (2.2, 6.6, 7.6), "fur_tuft", rotation=(0, 0, 14), pivot=(-7.0, 18.0, -6.0)),
            Cb((-7.8, 11.6, -9.6), (1.8, 4.6, 6.0), "fur_tuft", rotation=(0, 0, -12), pivot=(-6.6, 13.8, -6.6)),
            Cb((-7.2, 13.4, 5.0), (1.8, 6.2, 7.0), "fur_tuft", rotation=(0, 0, 12), pivot=(-6.2, 16.4, 8.2)),
            Cb((-5.8, 19.6, 2.0), (2.0, 4.0, 7.2), "fur_bear_dark", rotation=(-16, 0, 0), pivot=(-4.8, 21.4, 5.4)),
            Cb((-6.4, 9.4, -2.0), (2.0, 3.4, 9.4), "fur_tuft", rotation=(0, 0, -24), pivot=(-5.6, 11.0, 2.6)),
            Cb((-5.6, 22.8, 0.4), (2.2, 3.0, 8.0), "fur_bear_light", rotation=(-20, 0, 0), pivot=(-4.6, 24.0, 4.2)),
        ]),
        # 등줄기 털 조각 (작은 털 다발)
        Cb((-3.4, 23.4, 1.0), (6.8, 2.6, 3.0), "fur_tuft", rotation=(-24, 0, 0), pivot=(0, 24.4, 2.4)),
        Cb((-4.6, 20.4, 8.2), (9.2, 3.0, 3.2), "fur_bear_dark", rotation=(-28, 0, 0), pivot=(0, 21.4, 9.6)),
        # 가슴 앞 털 다발
        Cb((-4.4, 12.2, -12.4), (8.8, 4.8, 2.0), "belly_bear", rotation=(10, 0, 0), pivot=(0, 14.2, -11.8)),
        Cb((-3.2, 9.8, -11.6), (6.4, 3.0, 1.8), "neck_ruff", rotation=(16, 0, 0), pivot=(0, 11.0, -11.4)),
    ]

    # 머리 — 입체 주둥이 · 턱(별도 본) · 코 · 층진 귀(별도 본) · 눈썹
    head_c = [
        Cb((-5.6, 18.4, -18.6), (11.2, 8.6, 8.4), "fur_bear"),           # 두개골
        Cb((-4.8, 23.4, -18.2), (9.6, 2.8, 7.0), "fur_bear_light"),      # 이마/정수리
        Cb((-3.4, 22.8, -19.4), (6.8, 1.2, 3.8), "fur_bear_light", rotation=(-10, 0, 0), pivot=(0, 23.4, -17.6)),
        # 볼/옆머리 털
        *pair([
            Cb((-7.0, 17.0, -19.2), (2.2, 5.2, 5.4), "fur_tuft", rotation=(0, 0, 12), pivot=(-5.8, 19.6, -16.6)),
            Cb((-6.8, 14.8, -16.4), (1.8, 4.0, 4.4), "fur_tuft", rotation=(8, 0, -10), pivot=(-5.8, 16.8, -14.4)),
        ]),
        Cb((-5.2, 16.0, -15.6), (10.4, 4.0, 3.4), "neck_ruff", rotation=(20, 0, 0), pivot=(0, 18.0, -14.0)),
        # 주둥이 (3단 입체)
        Cb((-3.3, 18.2, -22.4), (6.6, 4.4, 4.6), "snout_bear"),
        Cb((-3.8, 17.6, -23.2), (1.4, 2.6, 3.4), "snout_bear"),
        Cb((2.4, 17.6, -23.2), (1.4, 2.6, 3.4), "snout_bear"),
        Cb((-2.3, 19.2, -24.2), (4.6, 3.0, 1.8), "snout_bear_light"),
        Cb((-1.6, 20.4, -25.0), (3.2, 1.8, 1.3), "nose_bear"),
        Cb((-1.3, 21.1, -25.2), (2.6, 0.6, 1.0), "nose_bear"),
        # 윗송곳니 2개 (작고 날카롭게)
        Cb((-2.55, 16.9, -24.0), (0.82, 1.35, 0.75), "teeth_bear", rotation=(-10, 0, 0), pivot=(-2.14, 17.55, -23.6)),
        Cb((1.73, 16.9, -24.0), (0.82, 1.35, 0.75), "teeth_bear", rotation=(-10, 0, 0), pivot=(2.14, 17.55, -23.6)),
        # 눈 + 두꺼운 눈썹 돌기 + 눈 밑 털
        *pair([
            Cb((-5.25, 21.1, -19.05), (2.0, 1.85, 0.5), "eye_bear"),
            Cb((-5.7, 22.85, -19.35), (3.0, 1.25, 1.15), "brow_bear", rotation=(0, 0, 12), pivot=(-4.1, 23.45, -18.8)),
            Cb((-6.3, 20.2, -19.0), (1.7, 1.2, 0.6), "fur_bear_dark", rotation=(0, 0, -12), pivot=(-5.45, 20.8, -18.8)),
        ]),
    ]
    # 아래턱 (jaw 본)
    jaw_c = [
        Cb((-2.9, 15.3, -23.0), (5.8, 2.7, 4.8), "jaw_bear"),
        Cb((-2.0, 14.9, -23.8), (4.0, 1.6, 2.4), "snout_bear"),
        Cb((-1.5, 17.3, -24.5), (0.65, 0.85, 0.55), "teeth_bear"),
        Cb((0.9, 17.3, -24.5), (0.65, 0.85, 0.55), "teeth_bear"),
    ]

    # 귀 (좌우 별도 본 — 층진 귀)
    ear_l = [
        Cb((-6.4, 25.4, -17.6), (3.3, 3.4, 2.5), "ear_bear", rotation=(0, 0, 16), pivot=(-4.8, 25.6, -16.4)),
        Cb((-6.0, 27.8, -17.2), (2.6, 1.4, 2.0), "fur_ear_tip", rotation=(0, 0, 16), pivot=(-4.8, 25.6, -16.4)),
        Cb((-5.9, 26.0, -17.85), (2.2, 2.3, 1.0), "ear_inner_bear", rotation=(0, 0, 16), pivot=(-4.8, 25.6, -16.4)),
        Cb((-7.1, 26.4, -16.6), (1.6, 2.6, 1.8), "ear_bear", rotation=(0, -14, 26), pivot=(-5.6, 25.6, -16.4)),
    ]
    ear_r = [mirror_cube(c) for c in ear_l]

    # 앞다리 — 어깨 털 + 굵은 발 + 발톱 3개
    def bear_claws(xs, y, z, pitch=-28):
        out = []
        for cx in xs:
            out.append(Cb((cx - 0.5, y + 0.45, z - 1.35), (1.0, 0.95, 1.45), "claw_bear",
                          rotation=(pitch, 0, 0), pivot=(cx, y + 1.0, z - 0.6)))
            out.append(Cb((cx - 0.36, y + 0.0, z - 2.45), (0.72, 0.72, 1.6), "claw_bear",
                          rotation=(pitch - 18, 0, 0), pivot=(cx, y + 0.85, z - 1.6)))
        return out

    leg_fl = [
        Cb((-8.2, 8.4, -9.4), (4.4, 6.8, 5.6), "fur_bear", rotation=(-6, 0, 0), pivot=(-6.0, 12.6, -6.6)),
        Cb((-9.0, 10.4, -9.8), (5.4, 4.8, 5.2), "fur_tuft", rotation=(-8, 0, 8), pivot=(-6.6, 13.4, -7.4)),
        Cb((-8.1, 3.4, -9.2), (3.8, 5.4, 4.6), "fur_bear_dark"),
        Cb((-8.5, 0.4, -10.4), (4.6, 3.4, 6.2), "paw_bear"),
        Cb((-6.9, 0.2, -11.9), (3.4, 1.5, 1.8), "paw_bear"),
        *bear_claws((-8.2, -7.0, -5.8), 0.15, -11.6),
    ]
    leg_fr = [mirror_cube(c) for c in leg_fl]

    # 뒷다리 — 굵은 허벅지 털 + 발 + 발톱
    leg_bl = [
        Cb((-8.8, 6.2, 4.8), (5.4, 8.2, 7.4), "fur_bear"),
        Cb((-9.4, 8.2, 5.0), (2.0, 6.2, 6.4), "fur_tuft", rotation=(0, 0, 10), pivot=(-8.6, 11.2, 7.8)),
        Cb((-8.1, 2.6, 6.2), (3.8, 4.4, 4.8), "fur_bear_dark"),
        Cb((-8.5, 0.4, 5.2), (4.6, 3.0, 5.8), "paw_bear"),
        Cb((-6.9, 0.2, 4.0), (3.4, 1.5, 1.8), "paw_bear"),
        *bear_claws((-8.2, -7.0, -5.8), 0.15, 4.0),
    ]
    leg_br = [mirror_cube(c) for c in leg_bl]

    tail_c = [
        Cb((-1.9, 15.9, 13.0), (3.8, 3.5, 2.8), "tail_bear"),
        Cb((-1.4, 16.9, 15.3), (2.8, 2.5, 1.8), "fur_ear_tip"),
    ]

    bones = [
        Bone("body", pivot=(0, 16, 0), cubes=body_c),
        Bone("head", pivot=(0, 20.5, -11.5), parent="body", cubes=head_c),
        Bone("jaw", pivot=(0, 18.4, -14.8), parent="head", cubes=jaw_c),
        Bone("earL", pivot=(-4.9, 25.6, -16.4), parent="head", cubes=ear_l),
        Bone("earR", pivot=(4.9, 25.6, -16.4), parent="head", cubes=ear_r),
        Bone("legFL", pivot=(-6.0, 13.2, -6.6), parent="body", cubes=leg_fl),
        Bone("legFR", pivot=(6.0, 13.2, -6.6), parent="body", cubes=leg_fr),
        Bone("legBL", pivot=(-6.0, 13.0, 7.8), parent="body", cubes=leg_bl),
        Bone("legBR", pivot=(6.0, 13.0, 7.8), parent="body", cubes=leg_br),
        Bone("tail", pivot=(0, 17.4, 12.8), parent="body", cubes=tail_c),
    ]
    return ModelDef("forest_bear", 512, 512, bones, "숲 곰", (1.1, 1.8),
                    bear_anims(), density_max=4.0, subtitle="어깨 혹 · 입체 주둥이/턱 · 발톱 3개 · 겹겹 털")


def bear_anims():
    idle = {"loop": True, "animation_length": 3.2, "bones": {
        "body": {"position": {"0.0": [0, 0, 0], "1.6": [0, 0.35, 0], "3.2": [0, 0, 0]},
                 "rotation": {"0.0": [0, 0, 0], "1.6": [1.2, 0, 0], "3.2": [0, 0, 0]}},
        "head": {"rotation": {"0.0": [0, 0, 0], "0.9": [3, -7, 0], "1.8": [-2.5, 6, 0], "2.6": [1, -2, 0], "3.2": [0, 0, 0]}},
        "earL": {"rotation": {"0.0": [0, 0, 0], "0.5": [0, 0, -8], "0.9": [0, 0, 0], "2.2": [0, 0, -5], "2.5": [0, 0, 0], "3.2": [0, 0, 0]}},
        "earR": {"rotation": {"0.0": [0, 0, 0], "1.3": [0, 0, 7], "1.7": [0, 0, 0], "2.7": [0, 0, 4], "3.0": [0, 0, 0], "3.2": [0, 0, 0]}},
        "tail": {"rotation": {"0.0": [0, 0, 0], "0.8": [0, 14, 0], "1.6": [0, -14, 0], "2.4": [0, 12, 0], "3.2": [0, 0, 0]}},
        "jaw": {"rotation": {"0.0": [0, 0, 0], "1.6": [-4, 0, 0], "3.2": [0, 0, 0]}},
    }}
    walk = {"loop": True, "animation_length": 1.0, "bones": {
        "body": {"position": {"0.0": [0, 0, 0], "0.25": [0, 0.5, 0], "0.5": [0, 0, 0], "0.75": [0, 0.5, 0], "1.0": [0, 0, 0]},
                 "rotation": {"0.0": [0, 0, 2.5], "0.5": [0, 0, -2.5], "1.0": [0, 0, 2.5]}},
        "head": {"rotation": {"0.0": [-2, 3, 0], "0.25": [3.5, 0, 0], "0.5": [-2, -3, 0], "0.75": [3.5, 0, 0], "1.0": [-2, 3, 0]}},
        "legFL": {"rotation": {"0.0": [28, 0, 0], "0.5": [-28, 0, 0], "1.0": [28, 0, 0]}},
        "legBR": {"rotation": {"0.0": [28, 0, 0], "0.5": [-28, 0, 0], "1.0": [28, 0, 0]}},
        "legFR": {"rotation": {"0.0": [-28, 0, 0], "0.5": [28, 0, 0], "1.0": [-28, 0, 0]}},
        "legBL": {"rotation": {"0.0": [-28, 0, 0], "0.5": [28, 0, 0], "1.0": [-28, 0, 0]}},
        "tail": {"rotation": {"0.0": [0, -12, 0], "0.5": [0, 12, 0], "1.0": [0, -12, 0]}},
        "earL": {"rotation": {"0.0": [0, 0, -3], "0.25": [0, 0, 4], "0.5": [0, 0, -3], "0.75": [0, 0, 4], "1.0": [0, 0, -3]}},
        "earR": {"rotation": {"0.0": [0, 0, 3], "0.25": [0, 0, -4], "0.5": [0, 0, 3], "0.75": [0, 0, -4], "1.0": [0, 0, 3]}},
    }}
    # 뒷발로 일어서서 앞발 휘두르며 내려찍기
    attack = {"loop": False, "animation_length": 1.0, "bones": {
        "body": {"position": {"0.0": [0, 0, 0], "0.26": [0, 1.6, 0.8], "0.50": [0, 0.8, -0.6], "0.66": [0, -0.2, -0.8], "1.0": [0, 0, 0]},
                 "rotation": {"0.0": [0, 0, 0], "0.26": [26, 0, 0], "0.50": [-10, 0, 0], "0.66": [-19, 0, 0], "1.0": [0, 0, 0]}},
        "head": {"rotation": {"0.0": [0, 0, 0], "0.26": [-20, 0, 0], "0.44": [-4, 0, 0], "0.66": [16, 0, 0], "1.0": [0, 0, 0]}},
        "jaw": {"rotation": {"0.0": [0, 0, 0], "0.26": [-26, 0, 0], "0.42": [-14, 0, 0], "0.66": [-22, 0, 0], "1.0": [0, 0, 0]}},
        "legFL": {"rotation": {"0.0": [0, 0, 0], "0.26": [58, 0, 4], "0.42": [72, 10, 6], "0.58": [-30, -22, -6], "0.66": [-42, -28, -10], "1.0": [0, 0, 0]}},
        "legFR": {"rotation": {"0.0": [0, 0, 0], "0.26": [52, 0, -4], "0.42": [64, -8, -6], "0.58": [10, 10, 4], "0.66": [-8, 14, 6], "1.0": [0, 0, 0]}},
        "legBL": {"rotation": {"0.0": [0, 0, 0], "0.26": [0, 0, 0], "0.50": [-14, 0, 0], "0.66": [-20, 0, 0], "1.0": [0, 0, 0]}},
        "legBR": {"rotation": {"0.0": [0, 0, 0], "0.26": [0, 0, 0], "0.50": [-14, 0, 0], "0.66": [-20, 0, 0], "1.0": [0, 0, 0]}},
        "tail": {"rotation": {"0.0": [0, 0, 0], "0.26": [0, 0, 20], "0.66": [0, 0, -18], "1.0": [0, 0, 0]}},
        "earL": {"rotation": {"0.0": [0, 0, 0], "0.26": [0, 0, -22], "0.66": [0, 0, -12], "1.0": [0, 0, 0]}},
        "earR": {"rotation": {"0.0": [0, 0, 0], "0.26": [0, 0, 22], "0.66": [0, 0, 12], "1.0": [0, 0, 0]}},
    }}
    hurt = {"loop": False, "animation_length": 0.45, "bones": {
        "body": {"rotation": {"0.0": [0, 0, 0], "0.12": [-9, 0, 5], "0.45": [0, 0, 0]}},
        "head": {"rotation": {"0.0": [0, 0, 0], "0.12": [16, 10, 0], "0.45": [0, 0, 0]}},
        "jaw": {"rotation": {"0.0": [0, 0, 0], "0.12": [-18, 0, 0], "0.45": [0, 0, 0]}},
        "earL": {"rotation": {"0.0": [0, 0, 0], "0.12": [0, 0, -22], "0.45": [0, 0, 0]}},
        "earR": {"rotation": {"0.0": [0, 0, 0], "0.12": [0, 0, 22], "0.45": [0, 0, 0]}},
    }}
    death = {"loop": "hold_on_last_frame", "animation_length": 1.3, "bones": {
        "body": {"rotation": {"0.0": [0, 0, 0], "0.45": [0, 0, 34], "1.3": [0, 0, 90]},
                 "position": {"0.0": [0, 0, 0], "1.3": [0, -3.5, 0]}},
        "head": {"rotation": {"0.0": [0, 0, 0], "0.4": [0, 0, -15], "1.3": [18, 0, -26]}},
        "jaw": {"rotation": {"0.0": [0, 0, 0], "0.8": [-14, 0, 0], "1.3": [-20, 0, 0]}},
        "legFL": {"rotation": {"0.0": [0, 0, 0], "0.6": [0, 0, -32], "1.3": [0, 0, -58]}},
        "legFR": {"rotation": {"0.0": [0, 0, 0], "0.6": [0, 0, -32], "1.3": [0, 0, -58]}},
        "legBL": {"rotation": {"0.0": [0, 0, 0], "0.6": [0, 0, 32], "1.3": [0, 0, 50]}},
        "legBR": {"rotation": {"0.0": [0, 0, 0], "0.6": [0, 0, 32], "1.3": [0, 0, 50]}},
        "tail": {"rotation": {"0.0": [0, 0, 0], "0.8": [0, 0, -25], "1.3": [0, 0, -40]}},
    }}
    return {"idle": idle, "walk": walk, "attack": attack, "hurt": hurt, "death": death}


# ════════════════════════════════════════════════════════════════
#  모델 4 — 숲 멧돼지 (forest_boar)
# ════════════════════════════════════════════════════════════════
def model_boar():
    body_c = [
        # 앞으로 쏠린 경사 몸통 — 어깨 높고 엉덩이 낮게
        Cb((-5.6, 7.4, -8.2), (11.2, 9.4, 19.0), "hide_boar", rotation=(-7, 0, 0), pivot=(0, 11.8, 1.0)),
        Cb((-6.2, 14.6, -9.2), (12.4, 5.8, 8.8), "hide_boar_light"),   # 큰 어깨 혹
        Cb((-5.2, 18.6, -8.2), (10.4, 3.4, 6.8), "hide_boar_light"),
        Cb((-5.2, 7.0, 7.2), (10.4, 7.8, 6.0), "hide_boar_dark"),       # 엉덩이
        Cb((-4.6, 6.4, -6.0), (9.2, 2.8, 14.0), "belly_boar"),          # 배
        # 옆구리 털 다발
        *pair([
            Cb((-6.9, 10.6, -8.8), (1.7, 6.2, 7.2), "hide_boar_tuft", rotation=(0, 0, 12), pivot=(-6.0, 13.6, -5.2)),
            Cb((-6.6, 8.6, -2.2), (1.6, 4.2, 7.6), "hide_boar_tuft", rotation=(0, 0, -14), pivot=(-5.8, 10.6, 1.4)),
            Cb((-6.2, 9.8, 6.4), (1.6, 4.8, 6.2), "hide_boar_tuft", rotation=(0, 0, 12), pivot=(-5.4, 12.0, 9.4)),
        ]),
        # 꼬리뼈 위 털
        Cb((-3.2, 12.6, 10.2), (6.4, 2.2, 3.2), "hide_boar_tuft", rotation=(-28, 0, 0), pivot=(0, 13.4, 11.2)),
    ]

    # 등줄기 갈기 (mohawk) — 머리 위부터 등 중간까지 솟은 뻣뻣한 털 다발 (별도 본)
    mane_c = []
    mane_pts = [
        # (x, y_bottom, z, w, h, d, rotX, role)
        (0.0, 19.6, -10.6, 2.2, 3.4, 1.5, -24, "mane_boar"),
        (0.0, 21.2, -9.0, 2.4, 4.6, 1.5, -18, "mane_boar"),
        (0.0, 21.6, -7.2, 2.5, 4.9, 1.5, -12, "mane_boar"),
        (0.0, 21.4, -5.4, 2.4, 4.4, 1.5, -6, "mane_boar"),
        (0.0, 20.8, -3.6, 2.2, 3.8, 1.5, 2, "mane_boar"),
        (0.0, 20.0, -1.8, 2.0, 3.2, 1.4, 8, "mane_boar"),
        (0.0, 19.0, 0.0, 1.9, 2.8, 1.4, 14, "mane_boar"),
        (0.0, 17.8, 1.8, 1.7, 2.4, 1.3, 20, "mane_boar_tip"),
        (0.0, 16.6, 3.4, 1.5, 2.0, 1.2, 26, "mane_boar_tip"),
        # 좌우 보조 갈기 (짧게)
    ]
    for (x, yb, z, w, h, d, rx, role) in mane_pts:
        w2, d2 = w * 1.18, d * 1.28
        mane_c.append(Cb((x - w2 / 2, yb, z - d2 / 2), (w2, h, d2), role, rotation=(rx, 0, 0), pivot=(x, yb, z)))
    for (x, yb, z, rx, role) in [(-1.9, 20.0, -8.0, -16, "mane_boar_tip"), (-1.8, 19.0, -4.6, -4, "mane_boar_tip"),
                                 (-1.7, 17.6, -0.8, 8, "mane_boar_tip"), (-1.6, 15.8, 2.4, 18, "mane_boar_tip"),
                                 (1.9, 20.0, -8.0, -16, "mane_boar_tip"), (1.8, 19.0, -4.6, -4, "mane_boar_tip"),
                                 (1.7, 17.6, -0.8, 8, "mane_boar_tip"), (1.6, 15.8, 2.4, 18, "mane_boar_tip")]:
        mane_c.append(Cb((x - 0.9, yb, z - 0.8), (1.8, 2.2, 1.6), role, rotation=(rx, 0, 0), pivot=(x, yb, z)))

    # 머리 — 쐐기형 두개골 + 길게 뻗은 주둥이 + 코 판 + 눈 + 귀(별도 본)
    head_c = [
        Cb((-4.7, 12.0, -18.2), (9.4, 7.8, 8.4), "hide_boar"),
        Cb((-4.2, 16.2, -18.4), (8.4, 2.8, 5.2), "hide_boar_light", rotation=(-10, 0, 0), pivot=(0, 17.4, -16.0)),
        # 이마 갈기 다발
        Cb((-1.1, 18.0, -18.6), (2.2, 3.0, 1.4), "mane_boar", rotation=(-26, 0, 0), pivot=(0, 18.6, -18.0)),
        Cb((-0.9, 18.6, -16.8), (1.8, 2.6, 1.3), "mane_boar", rotation=(-16, 0, 0), pivot=(0, 19.0, -16.2)),
        # 볼/옆머리 털
        *pair([
            Cb((-5.7, 12.4, -19.0), (1.8, 4.6, 5.2), "hide_boar_tuft", rotation=(0, 0, 14), pivot=(-4.8, 14.8, -16.4)),
            Cb((-5.4, 10.8, -16.4), (1.4, 3.2, 4.0), "hide_boar_tuft", rotation=(8, 0, -10), pivot=(-4.6, 12.6, -14.4)),
        ]),
        # 길게 뻗은 주둥이 (상악) — 3단으로 좁아지며 앞으로
        Cb((-3.3, 12.2, -22.0), (6.6, 4.4, 4.8), "snout_boar"),
        Cb((-2.5, 11.4, -25.2), (5.0, 3.6, 3.6), "snout_boar"),
        Cb((-2.9, 11.0, -26.2), (5.8, 4.0, 1.4), "snout_boar_tip"),
        Cb((-3.4, 11.2, -26.4), (0.9, 3.4, 1.1), "snout_boar_tip"),
        Cb((2.5, 11.2, -26.4), (0.9, 3.4, 1.1), "snout_boar_tip"),
        # 콧등 혹
        Cb((-1.0, 14.6, -24.2), (2.0, 1.2, 3.2), "hide_boar_dark", rotation=(-14, 0, 0), pivot=(0, 15.0, -22.6)),
        # 눈 (사납게 찢어진 작은 눈) + 눈두덩
        *pair([
            Cb((-4.95, 15.3, -19.05), (1.5, 1.4, 0.5), "eye_boar"),
            Cb((-5.3, 16.6, -19.25), (2.3, 1.0, 0.95), "hide_boar_tuft", rotation=(0, 0, -14), pivot=(-4.15, 17.2, -18.8)),
            Cb((-5.5, 14.6, -19.0), (1.5, 0.9, 0.7), "hide_boar_dark", rotation=(0, 0, 10), pivot=(-4.75, 15.0, -18.8)),
        ]),
        # 위쪽 작은 이빨
        Cb((-2.3, 11.7, -24.6), (0.7, 1.1, 0.6), "teeth_bear"),
        Cb((1.6, 11.7, -24.6), (0.7, 1.1, 0.6), "teeth_bear"),
    ]

    # 아래턱 + 옆으로 휘어 솟은 굵은 곡선 엄니 (jaw 본)
    jaw_c = [
        Cb((-2.9, 9.4, -23.0), (5.8, 2.7, 5.2), "hide_boar_dark"),
        Cb((-2.2, 8.7, -23.6), (4.4, 1.6, 3.2), "mane_boar_tip"),
        Cb((-0.9, 11.4, -25.0), (1.8, 0.7, 1.2), "teeth_bear"),
    ]
    # 왼쪽 엄니 (음수 X) — 주둥이 옆에서 바깥-위로 크게 휘어 오름
    tusk_l = [
        Cb((-4.3, 10.7, -24.2), (2.0, 2.0, 2.9), "tusk_boar", rotation=(-12, 26, -18), pivot=(-3.3, 11.6, -23.0)),
        Cb((-6.0, 11.1, -24.4), (2.0, 2.0, 2.9), "tusk_boar", rotation=(-6, 42, -34), pivot=(-5.1, 12.0, -23.2)),
        Cb((-7.7, 12.2, -24.3), (1.8, 1.8, 2.7), "tusk_boar", rotation=(0, 52, -52), pivot=(-6.9, 13.0, -23.1)),
        Cb((-8.9, 13.8, -24.1), (1.5, 1.5, 2.5), "tusk_boar", rotation=(6, 58, -68), pivot=(-8.2, 14.6, -22.9)),
        Cb((-9.4, 15.6, -23.8), (1.15, 1.15, 2.2), "tusk_boar_tip", rotation=(10, 62, -84), pivot=(-8.9, 16.3, -22.7)),
        Cb((-9.2, 17.2, -23.4), (0.8, 0.8, 1.6), "tusk_boar_tip", rotation=(14, 66, -104), pivot=(-9.0, 17.7, -22.4)),
    ]
    jaw_c += tusk_l + [mirror_cube(c) for c in tusk_l]

    # 귀 (좌우 별도 본) — 끝이 뾰족한 잎사귀 귀
    ear_l = [
        Cb((-6.6, 18.2, -16.0), (2.2, 3.0, 1.7), "ear_boar_outer", rotation=(0, 0, 22), pivot=(-5.6, 18.4, -15.4)),
        Cb((-7.8, 20.2, -15.8), (1.6, 2.2, 1.4), "ear_boar_outer", rotation=(0, 0, 34), pivot=(-6.6, 19.2, -15.4)),
        Cb((-6.3, 18.6, -16.45), (1.5, 2.1, 0.9), "ear_boar_inner", rotation=(0, 0, 22), pivot=(-5.6, 18.6, -15.6)),
    ]
    ear_r = [mirror_cube(c) for c in ear_l]

    # 다리 — 날렵한 멧돼지 다리 + 갈라진 발굽(두 조각)
    leg_fl = [
        Cb((-6.2, 5.0, -7.7), (3.4, 5.6, 4.3), "hide_boar"),
        Cb((-6.0, 1.8, -7.5), (2.9, 3.5, 3.7), "hide_boar_dark"),
        Cb((-6.4, 0.0, -8.2), (1.5, 1.9, 4.3), "hoof_boar"),
        Cb((-4.8, 0.0, -8.2), (1.5, 1.9, 4.3), "hoof_boar"),
        Cb((-6.4, 3.6, -7.6), (3.4, 0.8, 4.6), "hide_boar_tuft"),
    ]
    leg_fr = [mirror_cube(c) for c in leg_fl]
    leg_bl = [
        Cb((-6.4, 4.8, 5.0), (3.9, 5.8, 6.3), "hide_boar"),
        Cb((-6.0, 1.6, 6.4), (3.0, 3.6, 3.7), "hide_boar_dark"),
        Cb((-6.4, 0.0, 5.8), (1.5, 1.8, 4.3), "hoof_boar"),
        Cb((-4.8, 0.0, 5.8), (1.5, 1.8, 4.3), "hoof_boar"),
        Cb((-6.5, 3.4, 5.4), (3.6, 0.8, 5.4), "hide_boar_tuft"),
    ]
    leg_br = [mirror_cube(c) for c in leg_bl]

    # 말린 꼬리 — 5마디 나선
    tail_c = [
        Cb((-0.9, 12.8, 12.4), (1.9, 1.9, 2.8), "tail_boar"),
        Cb((-1.0, 13.5, 14.7), (2.1, 2.1, 2.2), "tail_boar", rotation=(35, 0, 0), pivot=(0, 14.4, 15.2)),
        Cb((-1.15, 15.2, 15.6), (2.3, 2.3, 1.9), "tail_boar", rotation=(82, 0, 0), pivot=(0, 15.9, 16.2)),
        Cb((-1.25, 16.9, 15.0), (2.1, 2.1, 1.9), "tail_tuft_boar", rotation=(130, 0, 0), pivot=(0, 17.4, 15.7)),
        Cb((-1.35, 17.9, 13.4), (1.8, 1.8, 1.7), "tail_tuft_boar", rotation=(170, 0, 0), pivot=(0, 18.2, 14.3)),
        Cb((-1.45, 17.7, 12.1), (1.5, 1.5, 1.5), "tail_tuft_boar", rotation=(215, 0, 0), pivot=(0, 18.0, 12.8)),
    ]

    bones = [
        Bone("body", pivot=(0, 12, 0), cubes=body_c),
        Bone("mane", pivot=(0, 19.5, -2.0), parent="body", cubes=mane_c),
        Bone("head", pivot=(0, 14.6, -10.8), parent="body", cubes=head_c),
        Bone("jaw", pivot=(0, 11.4, -15.4), parent="head", cubes=jaw_c),
        Bone("earL", pivot=(-5.7, 18.4, -15.4), parent="head", cubes=ear_l),
        Bone("earR", pivot=(5.7, 18.4, -15.4), parent="head", cubes=ear_r),
        Bone("legFL", pivot=(-3.8, 10.0, -6.0), parent="body", cubes=leg_fl),
        Bone("legFR", pivot=(3.8, 10.0, -6.0), parent="body", cubes=leg_fr),
        Bone("legBL", pivot=(-3.9, 9.4, 7.0), parent="body", cubes=leg_bl),
        Bone("legBR", pivot=(3.9, 9.4, 7.0), parent="body", cubes=leg_br),
        Bone("tail", pivot=(0, 13.8, 12.6), parent="body", cubes=tail_c),
    ]
    # 낮고 앞으로 쏠린 멧돼지 체형 — 세로 0.80 배율 (높이 26.5 → 21.2px ≈ 1.3블록 히트박스)
    squash_model_y(bones, 0.80)
    return ModelDef("forest_boar", 512, 512, bones, "숲 멧돼지", (1.0, 1.3),
                    boar_anims(), density_max=4.0, subtitle="경사 몸통 · 등줄기 갈기 · 곡선 엄니 · 말린 꼬리")


def boar_anims():
    idle = {"loop": True, "animation_length": 2.6, "bones": {
        "body": {"position": {"0.0": [0, 0, 0], "1.3": [0, 0.32, 0], "2.6": [0, 0, 0]},
                 "rotation": {"0.0": [0, 0, 0], "1.3": [1.0, 0, 0], "2.6": [0, 0, 0]}},
        "head": {"rotation": {"0.0": [0, 0, 0], "0.7": [4, -5, 0], "1.3": [-3, 0, 0], "1.9": [5, 5, 0], "2.6": [0, 0, 0]}},
        "jaw": {"rotation": {"0.0": [0, 0, 0], "1.3": [-4, 0, 0], "2.6": [0, 0, 0]}},
        "mane": {"rotation": {"0.0": [0, 0, 0], "1.3": [-1.5, 0, 0], "2.6": [0, 0, 0]}},
        "earL": {"rotation": {"0.0": [0, 0, 0], "0.5": [0, 0, -10], "0.8": [0, 0, 0], "2.1": [0, 0, -6], "2.4": [0, 0, 0], "2.6": [0, 0, 0]}},
        "earR": {"rotation": {"0.0": [0, 0, 0], "1.1": [0, 0, 9], "1.4": [0, 0, 0], "2.4": [0, 0, 5], "2.6": [0, 0, 0]}},
        "tail": {"rotation": {"0.0": [0, 0, 0], "0.45": [0, 16, 0], "0.9": [0, -16, 0], "1.35": [0, 14, 0], "1.8": [0, -14, 0], "2.25": [0, 8, 0], "2.6": [0, 0, 0]}},
    }}
    walk = {"loop": True, "animation_length": 0.8, "bones": {
        "body": {"position": {"0.0": [0, 0, 0], "0.2": [0, 0.45, 0], "0.4": [0, 0, 0], "0.6": [0, 0.45, 0], "0.8": [0, 0, 0]},
                 "rotation": {"0.0": [0, 0, 2.5], "0.4": [0, 0, -2.5], "0.8": [0, 0, 2.5]}},
        "head": {"rotation": {"0.0": [-2, 2, 0], "0.2": [3, 0, 0], "0.4": [-2, -2, 0], "0.6": [3, 0, 0], "0.8": [-2, 2, 0]}},
        "legFL": {"rotation": {"0.0": [34, 0, 0], "0.4": [-34, 0, 0], "0.8": [34, 0, 0]}},
        "legBR": {"rotation": {"0.0": [34, 0, 0], "0.4": [-34, 0, 0], "0.8": [34, 0, 0]}},
        "legFR": {"rotation": {"0.0": [-34, 0, 0], "0.4": [34, 0, 0], "0.8": [-34, 0, 0]}},
        "legBL": {"rotation": {"0.0": [-34, 0, 0], "0.4": [34, 0, 0], "0.8": [-34, 0, 0]}},
        "mane": {"rotation": {"0.0": [2.5, 0, 0], "0.4": [-2.5, 0, 0], "0.8": [2.5, 0, 0]}},
        "tail": {"rotation": {"0.0": [0, -12, 0], "0.4": [0, 12, 0], "0.8": [0, -12, 0]}},
    }}
    # 돌진 — 몸을 낮게 숙이고 갈기를 세운 뒤 앞으로 박치기
    attack = {"loop": False, "animation_length": 0.85, "bones": {
        "body": {"position": {"0.0": [0, 0, 0], "0.22": [0, -0.7, 0.6], "0.42": [0, -1.1, -2.6], "0.62": [0, -0.5, -0.8], "0.85": [0, 0, 0]},
                 "rotation": {"0.0": [0, 0, 0], "0.22": [-13, 0, 0], "0.42": [-20, 0, 0], "0.62": [4, 0, 0], "0.85": [0, 0, 0]}},
        "head": {"rotation": {"0.0": [0, 0, 0], "0.22": [-18, 0, 0], "0.42": [-26, 0, 0], "0.55": [12, 0, 0], "0.85": [0, 0, 0]}},
        "jaw": {"rotation": {"0.0": [0, 0, 0], "0.22": [-20, 0, 0], "0.42": [-8, 0, 0], "0.55": [-26, 0, 0], "0.85": [0, 0, 0]}},
        "mane": {"rotation": {"0.0": [0, 0, 0], "0.22": [-18, 0, 0], "0.42": [-26, 0, 0], "0.55": [8, 0, 0], "0.85": [0, 0, 0]}},
        "legFL": {"rotation": {"0.0": [0, 0, 0], "0.22": [22, 0, 0], "0.42": [-44, 0, 0], "0.62": [16, 0, 0], "0.85": [0, 0, 0]}},
        "legFR": {"rotation": {"0.0": [0, 0, 0], "0.22": [22, 0, 0], "0.42": [-44, 0, 0], "0.62": [16, 0, 0], "0.85": [0, 0, 0]}},
        "legBL": {"rotation": {"0.0": [0, 0, 0], "0.22": [-18, 0, 0], "0.42": [40, 0, 0], "0.62": [-16, 0, 0], "0.85": [0, 0, 0]}},
        "legBR": {"rotation": {"0.0": [0, 0, 0], "0.22": [-18, 0, 0], "0.42": [40, 0, 0], "0.62": [-16, 0, 0], "0.85": [0, 0, 0]}},
        "tail": {"rotation": {"0.0": [0, 0, 0], "0.22": [-30, 0, 0], "0.42": [-45, 0, 0], "0.62": [10, 0, 0], "0.85": [0, 0, 0]}},
        "earL": {"rotation": {"0.0": [0, 0, 0], "0.22": [0, 0, -30], "0.62": [0, 0, -8], "0.85": [0, 0, 0]}},
        "earR": {"rotation": {"0.0": [0, 0, 0], "0.22": [0, 0, 30], "0.62": [0, 0, 8], "0.85": [0, 0, 0]}},
    }}
    hurt = {"loop": False, "animation_length": 0.4, "bones": {
        "body": {"rotation": {"0.0": [0, 0, 0], "0.10": [-10, 0, 6], "0.4": [0, 0, 0]}},
        "head": {"rotation": {"0.0": [0, 0, 0], "0.10": [12, 10, 0], "0.4": [0, 0, 0]}},
        "jaw": {"rotation": {"0.0": [0, 0, 0], "0.10": [-18, 0, 0], "0.4": [0, 0, 0]}},
        "earL": {"rotation": {"0.0": [0, 0, 0], "0.10": [0, 0, -24], "0.4": [0, 0, 0]}},
        "earR": {"rotation": {"0.0": [0, 0, 0], "0.10": [0, 0, 24], "0.4": [0, 0, 0]}},
    }}
    death = {"loop": "hold_on_last_frame", "animation_length": 1.2, "bones": {
        "body": {"rotation": {"0.0": [0, 0, 0], "0.45": [0, 0, 36], "1.2": [0, 0, 90]},
                 "position": {"0.0": [0, 0, 0], "1.2": [0, -3.0, 0]}},
        "head": {"rotation": {"0.0": [0, 0, 0], "0.4": [0, 0, -16], "1.2": [16, 0, -24]}},
        "jaw": {"rotation": {"0.0": [0, 0, 0], "0.8": [-16, 0, 0], "1.2": [-22, 0, 0]}},
        "legFL": {"rotation": {"0.0": [0, 0, 0], "0.6": [0, 0, -34], "1.2": [0, 0, -58]}},
        "legFR": {"rotation": {"0.0": [0, 0, 0], "0.6": [0, 0, -34], "1.2": [0, 0, -58]}},
        "legBL": {"rotation": {"0.0": [0, 0, 0], "0.6": [0, 0, 34], "1.2": [0, 0, 52]}},
        "legBR": {"rotation": {"0.0": [0, 0, 0], "0.6": [0, 0, 34], "1.2": [0, 0, 52]}},
        "tail": {"rotation": {"0.0": [0, 0, 0], "0.8": [0, 0, -25], "1.2": [0, 0, -40]}},
        "mane": {"rotation": {"0.0": [0, 0, 0], "0.6": [0, 0, -10], "1.2": [0, 0, -20]}},
    }}
    return {"idle": idle, "walk": walk, "attack": attack, "hurt": hurt, "death": death}


# ════════════════════════════════════════════════════════════════
#  모델 5 — 균사체 포자 군주 (spore_lord · 균사체 공포 기사왕)
# ════════════════════════════════════════════════════════════════
def model_lord():
    body_c = [
        # ── 골반/허리 ──
        Cb((-11.0, 16.5, -8.0), (22.0, 7.5, 16.0), "plate_lord_dark"),
        Cb((-12.0, 22.0, -9.0), (24.0, 3.2, 18.0), "plate_lord_light"),           # 허리띠
        Cb((-3.2, 21.2, -10.0), (6.4, 4.8, 1.4), "buckle_lord"),                  # 버클(마젠타 보석)
        Cb((-11.0, 24.2, -8.6), (22.0, 4.4, 17.2), "plate_lord_dark"),            # 복부 판금
        # ── 다층 판금 치마(tassets) ──
        Cb((-4.2, 9.6, -9.8), (8.4, 8.8, 1.6), "plate_lord"),                     # 앞 중앙
        Cb((-2.3, 12.2, -10.6), (4.6, 4.6, 1.0), "rune_lord", rotation=(0, 0, 45), pivot=(0, 14.5, -10.6)),
        Cb((-11.0, 10.2, -9.2), (6.2, 7.8, 1.5), "plate_lord_dark"),              # 앞 왼
        Cb((4.8, 10.2, -9.2), (6.2, 7.8, 1.5), "plate_lord_dark"),                # 앞 오른
        Cb((-13.4, 10.6, -4.2), (1.7, 7.4, 8.2), "plate_lord_dark"),              # 옆 왼
        Cb((11.7, 10.6, -4.2), (1.7, 7.4, 8.2), "plate_lord_dark"),               # 옆 오른
        Cb((-6.4, 10.2, 8.6), (12.8, 7.8, 1.5), "plate_lord_dark"),               # 뒤
        # 치마 밑으로 늘어진 이끼 천/넝쿨
        Cb((-3.0, 6.6, -10.2), (6.0, 4.2, 0.8), "moss_lord"),
        Cb((-9.4, 7.4, -9.4), (4.4, 3.6, 0.8), "moss_lord"),
        Cb((5.0, 7.4, -9.4), (4.4, 3.6, 0.8), "moss_lord"),
        Cb((-1.4, 8.6, 8.9), (3.0, 10.0, 0.8), "cape_lord_mid"),
        Cb((-7.8, 8.4, 8.8), (3.4, 8.4, 0.8), "cape_lord_mid"),
        Cb((4.4, 8.4, 8.8), (3.4, 8.4, 0.8), "cape_lord_mid"),
        # ── 흉갑 (다층) ──
        Cb((-13.5, 27.0, -9.6), (27.0, 13.6, 19.2), "plate_lord"),
        Cb((-14.6, 38.2, -10.6), (29.2, 5.2, 20.2), "plate_lord_light"),          # 가슴 상단 판
        Cb((-13.9, 29.6, -11.2), (12.6, 8.2, 2.0), "plate_lord_light"),           # 왼 가슴판
        Cb((1.3, 29.6, -11.2), (12.6, 8.2, 2.0), "plate_lord_light"),             # 오른 가슴판
        Cb((-1.7, 28.8, -11.5), (3.4, 10.4, 1.3), "plate_lord_dark"),             # 명치 홈
        # 가슴 룬 코어 (마젠타 발광 다이아몬드)
        Cb((-4.2, 33.2, -12.5), (8.4, 8.4, 1.2), "plate_lord_dark", rotation=(0, 0, 45), pivot=(0, 37.4, -11.8)),
        Cb((-3.0, 34.4, -13.1), (6.0, 6.0, 1.0), "rune_lord", rotation=(0, 0, 45), pivot=(0, 37.4, -12.4)),
        Cb((-1.5, 35.9, -13.5), (3.0, 3.0, 0.8), "core_lord", rotation=(0, 0, 45), pivot=(0, 37.4, -12.9)),
        # 가슴/복부 작은 룬 각인
        Cb((-10.6, 33.6, -11.6), (1.1, 3.6, 0.5), "rune_strip_lord", rotation=(0, 0, 18), pivot=(-10.0, 35.4, -11.4)),
        Cb((9.5, 33.6, -11.6), (1.1, 3.6, 0.5), "rune_strip_lord", rotation=(0, 0, -18), pivot=(10.0, 35.4, -11.4)),
        Cb((-8.6, 25.8, -10.0), (1.2, 2.8, 0.5), "rune_strip_lord"),
        Cb((7.4, 25.8, -10.0), (1.2, 2.8, 0.5), "rune_strip_lord"),
        # 옆구리 판금
        Cb((-15.6, 27.4, -7.4), (2.2, 10.4, 14.8), "plate_lord_dark"),
        Cb((13.4, 27.4, -7.4), (2.2, 10.4, 14.8), "plate_lord_dark"),
        # 목 가리개 (gorget)
        Cb((-8.6, 41.6, -8.4), (17.2, 4.2, 16.8), "plate_lord_light"),
        Cb((-10.2, 43.6, -9.2), (20.4, 2.6, 18.4), "plate_lord_dark"),
        # 등 판금
        Cb((-12.6, 27.2, 8.4), (25.2, 15.0, 2.2), "plate_lord_dark"),
        # 이끼/넝쿨 장식
        Cb((-13.2, 27.0, -10.2), (3.8, 2.2, 1.4), "moss_lord", rotation=(0, 0, 14), pivot=(-11.4, 28.0, -9.6)),
        Cb((9.6, 26.6, -10.2), (3.8, 2.2, 1.4), "moss_lord", rotation=(0, 0, -12), pivot=(11.4, 27.6, -9.6)),
        Cb((-12.4, 20.4, -9.6), (3.4, 2.6, 1.4), "moss_lord", rotation=(0, 0, -10), pivot=(-10.8, 21.7, -9.2)),
        Cb((9.2, 20.4, -9.6), (3.4, 2.6, 1.4), "moss_lord", rotation=(0, 0, 12), pivot=(10.8, 21.7, -9.2)),
        Cb((-6.0, 40.6, -10.6), (3.0, 2.2, 1.4), "moss_lord"),
        Cb((3.2, 40.8, -10.6), (2.6, 2.0, 1.4), "moss_lord"),
        # 가슴을 타고 오르는 넝쿨
        Cb((-8.6, 29.0, -11.8), (1.2, 7.2, 0.8), "vine_red", rotation=(0, 0, 14), pivot=(-8.0, 32.6, -11.4)),
        Cb((7.6, 30.6, -11.8), (1.2, 6.4, 0.8), "vine_red", rotation=(0, 0, -12), pivot=(8.2, 33.8, -11.4)),
        Cb((-12.8, 31.6, -9.2), (1.2, 6.0, 0.9), "vine_red", rotation=(0, 0, 10), pivot=(-12.2, 34.6, -8.8)),
        # 등 위 작은 버섯 군락
        Cb((-8.6, 40.8, 8.8), (2.0, 3.2, 2.0), "kstem_lord"),
        Cb((-10.4, 43.6, 7.2), (5.2, 1.8, 5.2), "kcap_small_lord"),
        Cb((-9.6, 45.2, 8.0), (3.6, 1.0, 3.6), "kcap_small_lord"),
        Cb((4.6, 39.8, 8.9), (1.7, 2.7, 1.7), "kstem_lord"),
        Cb((3.2, 42.0, 7.6), (4.4, 1.5, 4.4), "kcap_small_lord"),
        Cb((3.9, 43.3, 8.3), (3.0, 0.8, 3.0), "kcap_small_lord"),
    ]

    # ── 찢긴 이끼 망토 — 3단 세그먼트(cape → cape2 → cape3)로 바람에 흔들림 ──
    cape_c = [
        # 어깨를 덮는 상단 망토
        Cb((-14.5, 38.8, 9.2), (29.0, 7.6, 2.4), "cape_lord"),
        Cb((-17.2, 30.0, 8.4), (5.4, 14.0, 2.0), "cape_lord"),
        Cb((11.8, 30.0, 8.4), (5.4, 14.0, 2.0), "cape_lord"),
        # 어깨 위 망토 고정 버클
        Cb((-13.0, 42.6, 10.2), (3.0, 3.0, 1.2), "buckle_lord"),
        Cb((10.0, 42.6, 10.2), (3.0, 3.0, 1.2), "buckle_lord"),
    ]
    cape2_c = [
        Cb((-13.6, 20.6, 9.8), (27.2, 15.6, 2.0), "cape_lord_mid"),
        Cb((-17.4, 17.4, 9.6), (4.8, 13.4, 1.8), "cape_lord_mid"),
        Cb((12.6, 17.4, 9.6), (4.8, 13.4, 1.8), "cape_lord_mid"),
        # 낡은 천 덧댄 조각
        Cb((-7.0, 23.4, 11.4), (8.0, 6.4, 0.7), "cape_lord_tatter", rotation=(0, 0, -6), pivot=(-3.0, 26.6, 11.4)),
        Cb((2.0, 22.0, 11.4), (7.0, 7.0, 0.7), "cape_lord_tatter", rotation=(0, 0, 5), pivot=(5.5, 25.5, 11.4)),
    ]
    cape3_c = [
        # 찢찢이 갈라진 하단 자락 (컷아웃 알파로 진짜 구멍/톱니)
        Cb((-13.0, 4.6, 10.2), (6.2, 15.2, 1.6), "cape_lord_low"),
        Cb((-5.4, 2.4, 10.4), (5.2, 17.4, 1.6), "cape_lord_low"),
        Cb((1.2, 5.6, 10.3), (4.6, 14.0, 1.6), "cape_lord_low"),
        Cb((7.2, 3.4, 10.5), (5.8, 16.0, 1.6), "cape_lord_low"),
        # 옆자락 너덜이
        Cb((-16.2, 8.0, 10.0), (3.2, 10.2, 1.4), "cape_lord_tatter", rotation=(0, 0, 7), pivot=(-14.6, 13.0, 10.4)),
        Cb((13.4, 7.0, 10.1), (3.4, 11.0, 1.4), "cape_lord_tatter", rotation=(0, 0, -6), pivot=(15.1, 12.4, 10.4)),
        # 길게 찢긴 가는 끈 3개
        Cb((-10.6, 2.0, 10.8), (2.0, 12.6, 1.2), "cape_lord_tatter", rotation=(0, 0, 3), pivot=(-9.6, 8.2, 11.0)),
        Cb((-1.2, 0.6, 10.9), (1.8, 11.8, 1.2), "cape_lord_tatter", rotation=(0, 0, -4), pivot=(-0.3, 6.6, 11.0)),
        Cb((8.4, 1.2, 10.8), (2.0, 10.4, 1.2), "cape_lord_tatter", rotation=(0, 0, 4), pivot=(9.4, 6.4, 11.0)),
    ]

    # ── 머리 (투구 + 바이저 + 망토 깃) ──
    head_c = [
        Cb((-8.0, 43.0, -8.6), (16.0, 11.6, 16.8), "helm_lord"),
        Cb((-8.7, 53.8, -9.2), (17.4, 4.2, 17.8), "helm_lord_light"),            # 두정 판
        Cb((-8.7, 50.4, -9.8), (17.4, 2.8, 2.4), "helm_lord_light"),             # 이마 테
        Cb((-7.2, 44.2, -9.4), (14.4, 6.8, 1.8), "helm_lord_dark"),              # 안면 판
        Cb((-1.3, 43.6, -10.3), (2.6, 8.6, 1.4), "plate_lord_light"),            # 코가리개
        Cb((-6.4, 48.9, -10.2), (12.8, 3.8, 1.0), "visor_lord"),                 # 바이저 (청록 발광 눈)
        Cb((-6.0, 49.4, -10.65), (4.3, 2.0, 0.8), "visor_lord"),                 # 왼 눈 슬릿
        Cb((1.7, 49.4, -10.65), (4.3, 2.0, 0.8), "visor_lord"),                  # 오른 눈 슬릿
        # 볼/턱 가리개
        *pair([
            Cb((-9.3, 43.4, -6.8), (1.9, 6.2, 8.0), "helm_lord"),
            Cb((-8.2, 46.0, -9.9), (2.6, 0.8, 0.6), "helm_lord_dark"),
            Cb((-8.2, 47.2, -9.9), (2.6, 0.8, 0.6), "helm_lord_dark"),
            Cb((-8.2, 48.4, -9.9), (2.6, 0.8, 0.6), "helm_lord_dark"),
        ]),
        Cb((-5.2, 42.0, -9.2), (10.4, 2.8, 3.4), "plate_lord_dark"),             # 턱 받침
        Cb((-7.6, 41.2, -6.4), (15.2, 2.0, 13.4), "plate_lord_light"),           # 목 고리
        # 투구 관자놀이 룬 / 이끼
        Cb((-9.5, 49.2, -2.4), (1.2, 3.0, 1.2), "rune_strip_lord"),
        Cb((8.3, 49.2, -2.4), (1.2, 3.0, 1.2), "rune_strip_lord"),
        Cb((-8.9, 52.8, -9.4), (2.6, 2.0, 1.6), "moss_lord", rotation=(0, 0, -10), pivot=(-7.6, 53.8, -8.6)),
        Cb((6.2, 52.2, -6.0), (2.2, 2.8, 2.2), "kstem_lord"),
        Cb((5.0, 54.2, -7.4), (4.4, 1.6, 4.4), "kcap_small_lord"),
        Cb((5.7, 55.5, -6.7), (3.0, 0.9, 3.0), "kcap_small_lord"),
    ]

    # ── 다층 우산형 독버섯 투구 갓 (cap) — 아가미 발광 + 외곽 프릴 + 흰 반점 ──
    cap_c = [
        # 아가미 판 (발광 자홍)
        Cb((-11.0, 54.4, -11.0), (22.0, 0.9, 22.0), "kcap_lord_gill"),
        Cb((-18.0, 55.4, -18.0), (36.0, 0.9, 36.0), "kcap_lord_gill"),
        Cb((-23.5, 56.4, -23.5), (47.0, 1.0, 47.0), "kcap_lord_gill"),
    ]
    # 방사형 3D 아가미 살 20개 (발광)
    for i in range(20):
        cap_c.append(radial_cube(0, 54.2, 0, 14.5, i * 18, (1.0, 0.8, 8.6), "kcap_gill_fin_lord"))
    for i in range(16):
        cap_c.append(radial_cube(0, 54.9, 0, 20.0, i * 22.5 + 11.25, (1.1, 0.8, 4.8), "kcap_gill_fin_lord"))

    # 외곽 프릴 층 (8각 판, 반지름 ~25)
    cap_c += [
        Cb((-25.0, 57.3, -10.6), (50.0, 1.7, 21.2), "kcap_lord_side"),
        Cb((-10.6, 57.3, -25.0), (21.2, 1.7, 50.0), "kcap_lord_side"),
        Cb((-8.9, 57.3, -17.6), (17.8, 1.7, 35.2), "kcap_lord_side", rotation=(0, 45, 0), pivot=(0, 58.15, 0)),
        Cb((-8.9, 57.3, -17.6), (17.8, 1.7, 35.2), "kcap_lord_side", rotation=(0, -45, 0), pivot=(0, 58.15, 0)),
        # 중간 갓층 (반지름 ~21)
        Cb((-21.0, 59.0, -9.0), (42.0, 3.2, 18.0), "kcap_lord_side"),
        Cb((-9.0, 59.0, -21.0), (18.0, 3.2, 42.0), "kcap_lord_side"),
        Cb((-7.6, 59.0, -14.8), (15.2, 3.2, 29.6), "kcap_lord_side", rotation=(0, 45, 0), pivot=(0, 60.6, 0)),
        Cb((-7.6, 59.0, -14.8), (15.2, 3.2, 29.6), "kcap_lord_side", rotation=(0, -45, 0), pivot=(0, 60.6, 0)),
        # 상단 돔 (반지름 ~16)
        Cb((-16.0, 62.2, -7.0), (32.0, 3.2, 14.0), "kcap_lord_top"),
        Cb((-7.0, 62.2, -16.0), (14.0, 3.2, 32.0), "kcap_lord_top"),
        Cb((-5.8, 62.2, -11.2), (11.6, 3.2, 22.4), "kcap_lord_top", rotation=(0, 45, 0), pivot=(0, 63.8, 0)),
        Cb((-5.8, 62.2, -11.2), (11.6, 3.2, 22.4), "kcap_lord_top", rotation=(0, -45, 0), pivot=(0, 63.8, 0)),
        # 꼭대기 돔 (반지름 ~11)
        Cb((-11.0, 65.4, -4.8), (22.0, 2.8, 9.6), "kcap_lord_top"),
        Cb((-4.8, 65.4, -11.0), (9.6, 2.8, 22.0), "kcap_lord_top"),
        Cb((-4.0, 65.4, -7.8), (8.0, 2.8, 15.6), "kcap_lord_top", rotation=(0, 45, 0), pivot=(0, 66.8, 0)),
        Cb((-4.0, 65.4, -7.8), (8.0, 2.8, 15.6), "kcap_lord_top", rotation=(0, -45, 0), pivot=(0, 66.8, 0)),
        # 왕관 꼭지 (top y = 72.0)
        Cb((-6.4, 68.2, -3.0), (12.8, 2.0, 6.0), "kcap_lord_top"),
        Cb((-3.0, 68.2, -6.4), (6.0, 2.0, 12.8), "kcap_lord_top"),
        Cb((-4.2, 70.2, -4.2), (8.4, 1.8, 8.4), "kcap_lord_top"),
        # 입체 흰 반점 돌기 (돔 표면)
        Cb((-12.4, 65.2, -2.4), (6.6, 0.75, 5.2), "kcap_spot_lord"),
        Cb((5.4, 65.2, -6.4), (5.4, 0.75, 4.8), "kcap_spot_lord"),
        Cb((-3.4, 68.0, 3.2), (4.6, 0.65, 4.0), "kcap_spot_lord"),
        Cb((-16.4, 61.9, 2.0), (5.6, 0.75, 4.8), "kcap_spot_lord"),
        Cb((10.6, 61.9, 1.4), (5.2, 0.75, 4.6), "kcap_spot_lord"),
        Cb((-6.6, 61.9, -10.4), (5.0, 0.7, 4.2), "kcap_spot_lord"),
        Cb((1.8, 61.9, 10.8), (4.8, 0.7, 4.2), "kcap_spot_lord"),
        # 갓 위에 돋은 작은 버섯 3송이 (top ≤ 72)
        Cb((-14.8, 63.4, -10.2), (2.2, 2.8, 2.2), "kstem_lord"),
        Cb((-16.6, 66.0, -12.0), (5.6, 1.7, 5.6), "kcap_small_lord"),
        Cb((-15.8, 67.6, -11.2), (4.0, 0.9, 4.0), "kcap_small_lord"),
        Cb((8.6, 64.8, 5.2), (2.0, 2.6, 2.0), "kstem_lord"),
        Cb((7.0, 67.2, 3.6), (5.0, 1.5, 5.0), "kcap_small_lord"),
        Cb((7.7, 68.6, 4.3), (3.6, 0.8, 3.6), "kcap_small_lord"),
        Cb((-1.6, 66.6, 7.6), (1.7, 2.2, 1.7), "kstem_lord"),
        Cb((-2.8, 68.6, 6.4), (4.2, 1.3, 4.2), "kcap_small_lord"),
        Cb((-2.2, 69.8, 7.0), (3.0, 0.7, 3.0), "kcap_small_lord"),
        # 갓 위 작은 어린 버섯 2개 (테두리쪽)
        Cb((14.2, 60.4, -8.0), (1.8, 2.4, 1.8), "kstem_lord"),
        Cb((13.0, 62.6, -9.2), (4.4, 1.4, 4.4), "kcap_small_lord"),
        Cb((-6.0, 60.2, 14.2), (1.8, 2.2, 1.8), "kstem_lord"),
        Cb((-7.2, 62.2, 13.0), (4.2, 1.3, 4.2), "kcap_small_lord"),
    ]
    # 외곽 프릴 조각 18개 (살짝 쳐진 톱니)
    for i in range(18):
        cap_c.append(radial_cube(0, 56.7, 0, 24.6, i * 20, (4.6, 1.5, 2.4), "kcap_frill", tilt=-22))

    # ── 왼팔 (어깨 판금 버섯 선반 + 건틀릿) ──
    arm_l = [
        # 겹겹 어깨 갑주 (3층)
        Cb((-29.2, 41.8, -9.6), (14.2, 8.2, 19.2), "pauldron_lord"),
        Cb((-30.2, 36.8, -10.6), (13.0, 5.6, 18.6), "pauldron_lord"),
        Cb((-28.8, 32.8, -9.2), (11.6, 4.2, 16.6), "plate_lord_light"),
        Cb((-30.8, 46.8, -8.2), (4.2, 2.4, 16.2), "plate_lord_light"),           # 윗 테
        Cb((-28.0, 43.0, -11.6), (9.0, 4.2, 1.4), "plate_trim_gold", rotation=(0, 0, 0), pivot=(-23.5, 45.0, -10.8)),
        # 어깨 버섯 선반 1 (큰 버섯)
        Cb((-25.8, 49.2, -3.6), (2.6, 3.6, 3.0), "kstem_lord"),
        Cb((-28.2, 52.6, -6.0), (7.6, 2.2, 7.6), "kcap_small_lord"),
        Cb((-27.0, 54.8, -4.8), (5.2, 1.2, 5.2), "kcap_small_lord"),
        # 어깨 버섯 선반 2 (작은 버섯)
        Cb((-21.0, 48.6, 2.2), (2.0, 2.6, 2.0), "kstem_lord"),
        Cb((-23.0, 51.0, 0.2), (6.0, 1.7, 6.0), "kcap_small_lord"),
        Cb((-22.2, 52.6, 1.0), (4.2, 0.9, 4.2), "kcap_small_lord"),
        # 옆으로 뻗은 버섯 선반 (갓 밑 발광 아가미 보임)
        Cb((-31.8, 42.6, -3.6), (3.4, 1.8, 8.6), "kcap_shelf_lord", rotation=(0, 0, -8), pivot=(-30.4, 43.5, 0.7)),
        Cb((-31.2, 43.2, 3.2), (2.6, 1.5, 5.6), "kcap_shelf_lord", rotation=(0, 0, -8), pivot=(-30.0, 43.9, 6.0)),
        # 위팔
        Cb((-26.6, 29.0, -5.8), (10.6, 13.6, 11.8), "plate_lord_dark"),
        Cb((-28.2, 27.0, -7.0), (9.2, 4.6, 14.2), "plate_lord_light"),           # 팔꿈치 가드
        Cb((-30.4, 27.6, -1.8), (2.8, 4.0, 3.6), "kcap_shelf_lord", rotation=(0, 0, -12), pivot=(-29.0, 29.6, 0.0)),
        # 아래팔 (vambrace)
        Cb((-27.0, 15.6, -6.5), (11.2, 12.6, 13.2), "plate_lord"),
        Cb((-28.4, 19.2, -7.6), (12.0, 4.2, 15.2), "plate_lord_light"),
        Cb((-28.6, 20.6, -3.2), (0.9, 3.2, 4.8), "rune_strip_lord"),
        Cb((-28.2, 13.0, -6.2), (11.2, 2.6, 14.0), "plate_lord_light"),
        # 왼 건틀릿 (주먹 쥔 손)
        Cb((-26.6, 9.4, -6.2), (10.2, 5.6, 12.0), "gauntlet_lord"),
        Cb((-25.4, 7.8, -5.6), (9.2, 2.2, 10.8), "gauntlet_lord"),
        Cb((-24.0, 7.2, -4.0), (8.0, 0.9, 2.6), "plate_lord_dark"),
        Cb((-24.0, 7.2, 1.0), (8.0, 0.9, 2.6), "plate_lord_dark"),
        Cb((-28.0, 15.6, -2.0), (2.6, 2.4, 4.6), "moss_lord", rotation=(0, 0, 10), pivot=(-26.7, 16.8, 0.3)),
        Cb((-29.0, 10.6, -4.0), (1.6, 3.0, 5.0), "plate_trim_gold"),
    ]

    # ── 오른팔 (대검을 쥔 팔 — 팔꿈치를 굽혀 검자루를 쥠) ──
    arm_r = [
        # 겹겹 어깨 갑주
        Cb((15.2, 41.8, -9.6), (14.4, 8.2, 19.2), "pauldron_lord"),
        Cb((17.2, 36.8, -10.6), (13.2, 5.6, 18.6), "pauldron_lord"),
        Cb((17.4, 32.8, -9.2), (11.6, 4.2, 16.6), "plate_lord_light"),
        Cb((26.6, 46.8, -8.2), (4.2, 2.4, 16.2), "plate_lord_light"),
        Cb((19.0, 43.0, -11.6), (9.0, 4.2, 1.4), "plate_trim_gold"),
        # 어깨 버섯 선반 1 (큰 버섯)
        Cb((23.2, 49.2, -3.6), (2.6, 3.6, 3.0), "kstem_lord"),
        Cb((21.0, 52.6, -6.0), (7.6, 2.2, 7.6), "kcap_small_lord"),
        Cb((22.2, 54.8, -4.8), (5.2, 1.2, 5.2), "kcap_small_lord"),
        # 어깨 버섯 선반 2
        Cb((19.2, 48.6, 2.2), (2.0, 2.6, 2.0), "kstem_lord"),
        Cb((17.2, 51.0, 0.2), (6.0, 1.7, 6.0), "kcap_small_lord"),
        Cb((18.0, 52.6, 1.0), (4.2, 0.9, 4.2), "kcap_small_lord"),
        # 옆으로 뻗은 버섯 선반
        Cb((28.6, 42.6, -3.6), (3.4, 1.8, 8.6), "kcap_shelf_lord", rotation=(0, 0, 8), pivot=(30.2, 43.5, 0.7)),
        Cb((28.8, 43.2, 3.2), (2.6, 1.5, 5.6), "kcap_shelf_lord", rotation=(0, 0, 8), pivot=(30.0, 43.9, 6.0)),
        # 위팔 (굽힌 팔)
        Cb((16.2, 35.0, -5.8), (10.6, 10.8, 11.8), "plate_lord_dark"),
        Cb((17.6, 31.4, -7.4), (10.8, 4.6, 14.4), "plate_lord_light"),          # 팔꿈치 가드
        Cb((28.0, 32.0, -1.8), (2.8, 4.0, 3.6), "kcap_shelf_lord", rotation=(0, 0, 12), pivot=(29.4, 34.0, 0.0)),
        # 아래팔 (앞으로 굽어 검을 쥘 위치로)
        Cb((17.0, 29.6, -7.2), (11.2, 6.4, 13.6), "plate_lord"),
        Cb((17.4, 30.0, -8.2), (12.0, 3.2, 15.6), "plate_lord_light"),
        Cb((28.8, 31.4, -3.0), (0.9, 3.0, 5.0), "rune_strip_lord"),
        # 오른 건틀릿 (검자루를 감싼 손)
        Cb((18.2, 30.6, -7.4), (12.4, 8.0, 14.2), "gauntlet_lord"),
        Cb((19.4, 31.2, -8.6), (10.0, 2.2, 1.4), "gauntlet_lord"),
        Cb((19.4, 34.2, -8.6), (10.0, 2.2, 1.4), "gauntlet_lord"),
        Cb((29.2, 30.2, -4.6), (1.7, 4.0, 6.0), "plate_trim_gold"),
        Cb((20.0, 37.8, 3.4), (3.0, 2.6, 3.0), "moss_lord", rotation=(0, 0, -12), pivot=(21.5, 39.1, 4.9)),
    ]

    # ── 거대한 균사체 대검 (sword — 오른팔 자식, 마젠타 발광 코어) ──
    sword_c = [
        # 자루 (검자루 — 손이 쥐는 곳)
        Cb((22.8, 32.0, -2.2), (4.0, 8.4, 2.8), "sword_hilt_lord"),
        Cb((22.4, 31.4, -2.5), (4.8, 1.4, 3.4), "plate_trim_gold"),
        Cb((22.4, 39.2, -2.5), (4.8, 1.4, 3.4), "plate_trim_gold"),
        # 폼멜 (검머리) + 발광 보석
        Cb((22.2, 40.4, -2.4), (5.2, 3.8, 3.4), "sword_pommel_lord"),
        Cb((23.5, 41.2, -3.0), (2.6, 2.6, 0.9), "gem_lord", rotation=(0, 0, 45), pivot=(24.8, 42.5, -2.8)),
        Cb((24.0, 44.0, -1.9), (1.6, 2.6, 1.6), "sword_pommel_lord", rotation=(0, 0, 45), pivot=(24.8, 45.3, -1.1)),
        # 크로스가드 (양날 퀼런 + 중앙 보석)
        Cb((13.8, 28.2, -2.8), (20.4, 3.4, 3.8), "sword_guard_lord"),
        Cb((12.2, 29.6, -2.6), (3.4, 4.6, 3.4), "sword_guard_lord", rotation=(0, 0, 26), pivot=(13.9, 30.0, -0.9)),
        Cb((14.6, 25.8, -2.6), (2.6, 3.4, 3.0), "sword_guard_lord", rotation=(0, 0, -30), pivot=(15.9, 27.5, -1.1)),
        Cb((28.4, 29.6, -2.6), (3.4, 4.6, 3.4), "sword_guard_lord", rotation=(0, 0, -26), pivot=(29.9, 30.0, -0.9)),
        Cb((26.4, 25.8, -2.6), (2.6, 3.4, 3.0), "sword_guard_lord", rotation=(0, 0, 30), pivot=(27.7, 27.5, -1.1)),
        Cb((20.6, 28.0, -3.5), (6.4, 6.4, 1.2), "plate_lord_dark", rotation=(0, 0, 45), pivot=(23.8, 31.2, -2.9)),
        Cb((21.6, 29.0, -4.1), (4.4, 4.4, 0.9), "gem_lord", rotation=(0, 0, 45), pivot=(23.8, 31.2, -3.5)),
        Cb((20.8, 28.2, 0.8), (6.0, 6.0, 1.0), "plate_lord_dark", rotation=(0, 0, 45), pivot=(23.8, 31.2, 1.3)),
        Cb((21.8, 29.2, 1.3), (4.0, 4.0, 0.8), "gem_lord", rotation=(0, 0, 45), pivot=(23.8, 31.2, 1.7)),
        # 검신 (강철 3단 구조: 본체 + 날 가장자리 비탈 + 홈)
        Cb((19.8, 4.2, -2.4), (8.4, 24.0, 2.8), "sword_blade_lord"),
        Cb((18.9, 4.8, -2.1), (1.3, 22.6, 2.4), "sword_edge_lord"),
        Cb((27.8, 4.8, -2.1), (1.3, 22.6, 2.4), "sword_edge_lord"),
        Cb((22.5, 5.4, -2.9), (2.8, 20.6, 0.6), "sword_groove_lord"),
        Cb((23.2, 5.8, -3.45), (1.5, 19.6, 0.55), "sword_core_lord"),
        # 코어 노드 (마젠타 결정 3개)
        Cb((22.6, 9.0, -3.75), (3.0, 3.0, 0.7), "gem_lord", rotation=(0, 0, 45), pivot=(24.1, 10.5, -3.4)),
        Cb((22.8, 17.0, -3.75), (2.6, 2.6, 0.7), "gem_lord", rotation=(0, 0, 45), pivot=(24.1, 18.3, -3.4)),
        Cb((22.8, 23.4, -3.7), (2.4, 2.4, 0.65), "gem_lord", rotation=(0, 0, 45), pivot=(24.0, 24.6, -3.4)),
        # 3D 칼끝 (3단 테이퍼)
        Cb((21.0, 2.2, -2.3), (6.0, 2.4, 2.6), "sword_tip_lord"),
        Cb((22.0, 0.8, -2.0), (4.0, 1.8, 2.2), "sword_tip_lord"),
        Cb((23.3, 0.06, -1.7), (1.4, 1.0, 1.8), "sword_tip_lord"),
        # 칼날에 붙은 이끼/덩굴
        Cb((28.6, 12.6, -2.6), (1.4, 5.6, 1.4), "moss_lord", rotation=(0, 0, -8), pivot=(29.3, 15.4, -1.9)),
        Cb((19.2, 19.6, -2.6), (1.2, 4.4, 1.3), "vine_red", rotation=(0, 0, 10), pivot=(19.8, 21.8, -2.0)),
        Cb((19.6, 6.6, -2.6), (1.2, 3.8, 1.2), "moss_lord", rotation=(0, 0, 6), pivot=(20.2, 8.5, -2.0)),
    ]
    # 망토가 바람에 뒤로 살짝 날리도록 기본 자세(정지 포즈)에 후방 기울기 부여
    for c in cape_c:
        c.rotation = (c.rotation[0] - 9, c.rotation[1], c.rotation[2])
        c.pivot = (0, 43.0, 9.6)
    for c in cape2_c:
        c.rotation = (c.rotation[0] - 7, c.rotation[1], c.rotation[2])
        c.pivot = (0, 31.0, 10.4)
    for c in cape3_c:
        c.rotation = (c.rotation[0] - 11, c.rotation[1], c.rotation[2])
        c.pivot = (0, 19.0, 10.8)

    # 대검을 몸통 바깥쪽으로 살짝 비켜 세워 정면에서도 칼날이 보이게
    for c in sword_c:
        ox, oy, oz = c.origin
        c.origin = (ox + 1.6, oy, oz)
        if c.pivot is not None:
            c.pivot = (c.pivot[0] + 1.6, c.pivot[1], c.pivot[2])

    # ── 다리 (허벅지·무릎·정강이·사바톤) ──
    leg_l = [
        Cb((-20.2, 8.4, -8.4), (11.2, 11.2, 16.8), "plate_lord"),
        Cb((-21.6, 11.0, -9.0), (10.6, 6.6, 18.0), "plate_lord_light"),          # 허벅지 바깥 판
        Cb((-21.6, 6.6, -9.8), (12.2, 5.4, 19.4), "plate_lord_dark"),            # 무릎 가드
        Cb((-19.6, 8.8, -11.6), (5.2, 4.6, 2.2), "plate_lord_light"),            # 무릎 돌기
        Cb((-18.2, 7.0, -12.2), (2.8, 2.8, 0.8), "gem_lord", rotation=(0, 0, 45), pivot=(-16.8, 8.4, -11.8)),
        Cb((-20.2, 1.4, -8.6), (11.2, 7.8, 17.2), "plate_lord_dark"),            # 정강이
        Cb((-17.6, 1.8, -9.8), (5.2, 6.8, 1.8), "plate_lord_light"),             # 정강이 앞 능선
        Cb((-21.2, 0.0, -10.0), (13.2, 3.4, 21.4), "boot_lord"),                 # 사바톤
        Cb((-20.2, 0.0, -12.8), (11.2, 2.4, 3.2), "plate_lord_light"),           # 발끝 판금
        Cb((-21.2, 2.8, -9.6), (13.2, 2.2, 19.4), "plate_lord_light"),           # 발목 테
        Cb((-21.2, 12.4, 7.5), (3.0, 4.0, 2.4), "moss_lord", rotation=(0, 0, -10), pivot=(-19.7, 14.4, 8.7)),
        Cb((-21.6, 9.0, -9.8), (1.2, 3.0, 4.4), "rune_strip_lord"),
    ]
    leg_r = [mirror_cube(c) for c in leg_l]

    bones = [
        Bone("body", pivot=(0, 24, 0), cubes=body_c),
        Bone("cape", pivot=(0, 43.0, 9.6), parent="body", cubes=cape_c),
        Bone("cape2", pivot=(0, 31.0, 10.4), parent="cape", cubes=cape2_c),
        Bone("cape3", pivot=(0, 19.0, 10.8), parent="cape2", cubes=cape3_c),
        Bone("head", pivot=(0, 44, 0), parent="body", cubes=head_c),
        Bone("cap", pivot=(0, 54.0, 0), parent="head", cubes=cap_c),
        Bone("armLeft", pivot=(-15.5, 42.5, 0), parent="body", cubes=arm_l),
        Bone("armRight", pivot=(15.5, 42.5, 0), parent="body", cubes=arm_r),
        Bone("sword", pivot=(25.6, 35.0, -0.8), parent="armRight", cubes=sword_c),
        Bone("legLeft", pivot=(-10.5, 18.5, 0), parent="body", cubes=leg_l),
        Bone("legRight", pivot=(10.5, 18.5, 0), parent="body", cubes=leg_r),
    ]
    return ModelDef("spore_lord", 512, 512, bones, "균사체 포자 군주", (3.0, 4.5),
                    lord_anims(), density_max=4.0, subtitle="우산형 독버섯 투구 · 판금 갑주 · 찢긴 망토 · 균사체 대검")


def lord_anims():
    idle = {"loop": True, "animation_length": 4.0, "bones": {
        "body": {"position": {"0.0": [0, 0, 0], "2.0": [0, 0.8, 0], "4.0": [0, 0, 0]},
                 "rotation": {"0.0": [0, 0, 0], "2.0": [1.4, 0, 0], "4.0": [0, 0, 0]}},
        "head": {"rotation": {"0.0": [0, 0, 0], "1.0": [2.0, 6, 0], "2.2": [-1.5, -6, 0], "3.2": [1.0, 2, 0], "4.0": [0, 0, 0]}},
        "cap": {"rotation": {"0.0": [0, 0, 0], "1.0": [2.2, 0, 1.8], "2.0": [-1.8, 0, -1.8], "3.0": [1.6, 0, 1.2], "4.0": [0, 0, 0]}},
        "cape": {"rotation": {"0.0": [-3, 0, 1.5], "0.8": [-8, 0, -2.2], "1.6": [-4.5, 0, 2.6], "2.4": [-9, 0, -1.8], "3.2": [-5, 0, 1.8], "4.0": [-3, 0, 1.5]}},
        "cape2": {"rotation": {"0.0": [-6, 0, -1.8], "1.0": [-12, 0, 2.6], "2.0": [-7, 0, -2.8], "3.0": [-13, 0, 2.0], "4.0": [-6, 0, -1.8]}},
        "cape3": {"rotation": {"0.0": [-8, 0, 2.4], "1.2": [-16, 0, -3.4], "2.4": [-9, 0, 3.6], "3.4": [-17, 0, -2.4], "4.0": [-8, 0, 2.4]}},
        "armLeft": {"rotation": {"0.0": [0, 0, 4], "2.0": [4, 0, 8], "4.0": [0, 0, 4]}},
        "armRight": {"rotation": {"0.0": [-3, 0, -5], "2.0": [1, 0, -7], "4.0": [-3, 0, -5]}},
        "sword": {"rotation": {"0.0": [0, 0, 0], "2.0": [1.5, 0, 0.8], "4.0": [0, 0, 0]}},
    }}
    walk = {"loop": True, "animation_length": 1.6, "bones": {
        "body": {"position": {"0.0": [0, 0, 0], "0.4": [0, 1.3, 0], "0.8": [0, 0, 0], "1.2": [0, 1.3, 0], "1.6": [0, 0, 0]},
                 "rotation": {"0.0": [3, 3.5, 0], "0.8": [3, -3.5, 0], "1.6": [3, 3.5, 0]}},
        "head": {"rotation": {"0.0": [-2, -2.5, 0], "0.8": [1, 2.5, 0], "1.6": [-2, -2.5, 0]}},
        "cap": {"rotation": {"0.0": [2.5, 0, 1.8], "0.4": [0, 0, -1.8], "0.8": [-2.5, 0, 1.8], "1.2": [0, 0, -1.8], "1.6": [2.5, 0, 1.8]}},
        "legLeft": {"rotation": {"0.0": [24, 0, 0], "0.8": [-24, 0, 0], "1.6": [24, 0, 0]}},
        "legRight": {"rotation": {"0.0": [-24, 0, 0], "0.8": [24, 0, 0], "1.6": [-24, 0, 0]}},
        "armLeft": {"rotation": {"0.0": [-12, 0, 5], "0.8": [12, 0, 5], "1.6": [-12, 0, 5]}},
        "armRight": {"rotation": {"0.0": [4, 0, -5], "0.8": [-4, 0, -5], "1.6": [4, 0, -5]}},
        "sword": {"rotation": {"0.0": [-3, 0, 0], "0.8": [3, 0, 0], "1.6": [-3, 0, 0]}},
        "cape": {"rotation": {"0.0": [-12, 0, 3], "0.4": [-17, 0, -3.5], "0.8": [-11, 0, 3.5], "1.2": [-16, 0, -3], "1.6": [-12, 0, 3]}},
        "cape2": {"rotation": {"0.0": [-10, 0, -3], "0.5": [-16, 0, 4], "1.0": [-9, 0, -4], "1.4": [-15, 0, 3], "1.6": [-10, 0, -3]}},
        "cape3": {"rotation": {"0.0": [-14, 0, 4], "0.6": [-22, 0, -5], "1.2": [-13, 0, 5], "1.6": [-14, 0, 4]}},
    }}
    # 대검을 높이 들어 올려 → 묵직한 내려찍기
    attack = {"loop": False, "animation_length": 1.7, "bones": {
        "body": {"position": {"0.0": [0, 0, 0], "0.40": [0, 1.2, 0.6], "0.62": [0, 1.5, 0.8], "0.86": [0, -1.4, -0.9], "1.02": [0, -0.8, -0.6], "1.7": [0, 0, 0]},
                 "rotation": {"0.0": [0, 0, 0], "0.40": [-7, 16, -2], "0.62": [-8, 18, -2], "0.86": [22, -14, 3], "1.02": [18, -10, 2], "1.7": [0, 0, 0]}},
        "head": {"rotation": {"0.0": [0, 0, 0], "0.40": [-14, -10, 0], "0.62": [-10, -12, 0], "0.86": [20, 8, 0], "1.02": [16, 5, 0], "1.7": [0, 0, 0]}},
        "cap": {"rotation": {"0.0": [0, 0, 0], "0.40": [5, 0, 4], "0.62": [4, 0, 4.5], "0.86": [-10, 0, -5], "1.02": [-9, 0, -3], "1.7": [0, 0, 0]}},
        "armRight": {"rotation": {"0.0": [-3, 0, -5], "0.40": [-148, 0, -22], "0.62": [-156, 0, -24], "0.86": [42, 0, 6], "1.02": [34, 0, 5], "1.7": [-3, 0, -5]}},
        "sword": {"rotation": {"0.0": [0, 0, 0], "0.40": [-22, 0, 18], "0.62": [-26, 0, 20], "0.86": [26, 0, -6], "1.02": [16, 0, -3], "1.7": [0, 0, 0]}},
        "armLeft": {"rotation": {"0.0": [0, 0, 4], "0.40": [-36, 0, 26], "0.62": [-42, 0, 28], "0.86": [28, 0, 14], "1.02": [20, 0, 14], "1.7": [0, 0, 4]}},
        "legLeft": {"rotation": {"0.0": [0, 0, 0], "0.40": [8, 0, 0], "0.86": [24, 0, 0], "1.02": [20, 0, 0], "1.7": [0, 0, 0]}},
        "legRight": {"rotation": {"0.0": [0, 0, 0], "0.40": [-8, 0, 0], "0.86": [-22, 0, 0], "1.02": [-18, 0, 0], "1.7": [0, 0, 0]}},
        "cape": {"rotation": {"0.0": [-3, 0, 1.5], "0.40": [-22, 0, 9], "0.62": [-26, 0, 10], "0.86": [14, 0, -6], "1.02": [8, 0, -4], "1.7": [-3, 0, 1.5]}},
        "cape2": {"rotation": {"0.0": [-6, 0, -1.8], "0.46": [-24, 0, 8], "0.68": [-28, 0, 9], "0.92": [12, 0, -6], "1.10": [6, 0, -3], "1.7": [-6, 0, -1.8]}},
        "cape3": {"rotation": {"0.0": [-8, 0, 2.4], "0.52": [-28, 0, 10], "0.74": [-32, 0, 11], "0.98": [16, 0, -8], "1.18": [8, 0, -4], "1.7": [-8, 0, 2.4]}},
    }}
    hurt = {"loop": False, "animation_length": 0.55, "bones": {
        "body": {"rotation": {"0.0": [0, 0, 0], "0.14": [-8, 0, 4.5], "0.55": [0, 0, 0]},
                 "position": {"0.0": [0, 0, 0], "0.14": [0, 0, 0.5], "0.55": [0, 0, 0]}},
        "head": {"rotation": {"0.0": [0, 0, 0], "0.14": [11, 0, -5], "0.55": [0, 0, 0]}},
        "cap": {"rotation": {"0.0": [0, 0, 0], "0.14": [6, 0, -4], "0.55": [0, 0, 0]}},
        "cape": {"rotation": {"0.0": [-3, 0, 1.5], "0.14": [10, 0, 8], "0.55": [-3, 0, 1.5]}},
        "cape2": {"rotation": {"0.0": [-6, 0, -1.8], "0.20": [8, 0, 9], "0.55": [-6, 0, -1.8]}},
        "cape3": {"rotation": {"0.0": [-8, 0, 2.4], "0.26": [10, 0, 11], "0.55": [-8, 0, 2.4]}},
        "armLeft": {"rotation": {"0.0": [0, 0, 4], "0.14": [-20, 0, 22], "0.55": [0, 0, 4]}},
        "armRight": {"rotation": {"0.0": [-3, 0, -5], "0.14": [-22, 0, -18], "0.55": [-3, 0, -5]}},
    }}
    death = {"loop": "hold_on_last_frame", "animation_length": 2.4, "bones": {
        "body": {"rotation": {"0.0": [0, 0, 0], "0.7": [-10, 0, 3], "1.5": [-22, 0, 8], "2.4": [-64, 0, 16]},
                 "position": {"0.0": [0, 0, 0], "1.5": [0, -3.0, 0], "2.4": [0, -9.0, 0]}},
        "head": {"rotation": {"0.0": [0, 0, 0], "0.9": [14, 0, 0], "2.4": [24, 0, 8]}},
        "cap": {"rotation": {"0.0": [0, 0, 0], "0.9": [10, 0, 4], "2.4": [18, 0, 8]}},
        "cape": {"rotation": {"0.0": [-3, 0, 1.5], "0.9": [18, 0, 6], "2.4": [36, 0, 4]}},
        "cape2": {"rotation": {"0.0": [-6, 0, -1.8], "1.1": [16, 0, 7], "2.4": [30, 0, 5]}},
        "cape3": {"rotation": {"0.0": [-8, 0, 2.4], "1.3": [18, 0, 9], "2.4": [32, 0, 7]}},
        "armLeft": {"rotation": {"0.0": [0, 0, 4], "1.0": [-30, 0, 28], "2.4": [-52, 0, 44]}},
        "armRight": {"rotation": {"0.0": [-3, 0, -5], "1.0": [-16, 0, -14], "2.4": [-24, 0, -10]}},
        "sword": {"rotation": {"0.0": [0, 0, 0], "1.2": [16, 0, 10], "2.4": [30, 0, 18]}},
        "legLeft": {"rotation": {"0.0": [0, 0, 0], "1.4": [-16, 0, 0], "2.4": [-28, 0, 0]}},
        "legRight": {"rotation": {"0.0": [0, 0, 0], "1.4": [-16, 0, 0], "2.4": [-28, 0, 0]}},
    }}
    return {"idle": idle, "walk": walk, "attack": attack, "hurt": hurt, "death": death}


# ════════════════════════════════════════════════════════════════
#  UV 패킹 · 텍스처 아틀라스 · export
# ════════════════════════════════════════════════════════════════
def face_dims(cube, key):
    dx, dy, dz = cube.size
    if key in ("north", "south"):
        return dx, dy
    if key in ("east", "west"):
        return dz, dy
    return dx, dz


def pack_uv(model, density):
    items = []
    for c in model.cubes():
        for k in FACE_KEYS:
            fw, fh = face_dims(c, k)
            w = max(2, int(round(fw * density * c.tex_bias)))
            h = max(2, int(round(fh * density * c.tex_bias)))
            items.append((c, k, w, h))
    order = sorted(range(len(items)), key=lambda i: (-items[i][3], -items[i][2]))
    pad = 1
    x = pad
    y = pad
    shelf_h = 0
    rects = {}
    for i in order:
        c, k, w, h = items[i]
        if x + w + pad > model.tex_w:
            x = pad
            y += shelf_h + pad
            shelf_h = 0
        if y + h + pad > model.tex_h:
            return None
        rects[(id(c), k)] = (x, y, w, h)
        x += w + pad
        shelf_h = max(shelf_h, h)
    for c in model.cubes():
        c.uv_rects = {k: rects[(id(c), k)] for k in FACE_KEYS}
    return rects


def auto_pack(model):
    d = model.density_max
    while d >= 0.7:
        if pack_uv(model, d) is not None:
            model.density = d
            return d
        d = round(d - 0.1, 2)
    raise RuntimeError(f"{model.name}: 텍스처 {model.tex_w}x{model.tex_h} 에 UV 가 들어가지 않음")


def build_textures(model):
    tex = np.zeros((model.tex_h, model.tex_w, 4), dtype=np.uint8)
    glow = np.zeros((model.tex_h, model.tex_w, 4), dtype=np.uint8)
    for c in model.cubes():
        seed = stable_seed(c.role, c.origin, c.size)
        for k in FACE_KEYS:
            u, v, w, h = c.uv_rects[k]
            rgb, ga, gc, alpha = paint_face(c, k, w, h, seed)
            rgb = np.clip(rgb, 0, 255)
            a = np.clip(alpha, 0, 1)
            tex[v:v + h, u:u + w, :3] = (rgb + 0.5).astype(np.uint8)
            tex[v:v + h, u:u + w, 3] = (a * 255.0 + 0.5).astype(np.uint8)
            ga = np.clip(ga * a, 0, 1)
            g = glow[v:v + h, u:u + w]
            gc_c = np.clip(gc, 0, 255)
            g[..., :3] = np.where((ga > 0.01)[..., None], (gc_c + 0.5).astype(np.uint8), 0)
            g[..., 3] = (ga * 255.0 + 0.5).astype(np.uint8)
    return tex, glow


def export_geo(model):
    bones = []
    for b in model.bones:
        jb = {"name": b.name, "pivot": list(b.pivot)}
        if b.parent:
            jb["parent"] = b.parent
        jcubes = []
        for c in b.cubes:
            cube = {
                "origin": list(c.origin),
                "size": list(c.size),
                "uv": {k: {"uv": [c.uv_rects[k][0], c.uv_rects[k][1]],
                           "uv_size": [c.uv_rects[k][2], c.uv_rects[k][3]]} for k in FACE_KEYS},
            }
            if any(abs(v) > 1e-6 for v in c.rotation):
                cube["pivot"] = list(c.pivot if c.pivot is not None else (
                    c.origin[0] + c.size[0] / 2, c.origin[1] + c.size[1] / 2, c.origin[2] + c.size[2] / 2))
                cube["rotation"] = list(c.rotation)
            if c.mirror:
                cube["mirror"] = True
            if c.inflate:
                cube["inflate"] = c.inflate
            jcubes.append(cube)
        jb["cubes"] = jcubes
        bones.append(jb)
    ys = [c.origin[1] + c.size[1] for c in model.cubes()]
    top = max(ys)
    geo = {
        "format_version": "1.12.0",
        "minecraft:geometry": [{
            "description": {
                "identifier": f"geometry.{model.name}",
                "texture_width": model.tex_w,
                "texture_height": model.tex_h,
                "visible_bounds_width": 6 if model.name == "spore_lord" else 4,
                "visible_bounds_height": 6 if model.name == "spore_lord" else 3,
                "visible_bounds_offset": [0, top / 32.0, 0],
            },
            "bones": bones,
        }],
    }
    out = RES / f"geo/entity/{model.name}.geo.json"
    out.write_text(json.dumps(geo, ensure_ascii=False, indent=1), encoding="utf-8")
    return out


def export_anim(model):
    doc = {"format_version": "1.8.0", "animations": model.anims}
    out = RES / f"animations/entity/{model.name}.animation.json"
    out.write_text(json.dumps(doc, ensure_ascii=False, indent=1), encoding="utf-8")
    return out


# ════════════════════════════════════════════════════════════════
#  프리뷰 시트 (1차 저퀄 vs 하이디테일 3D 음영·조명 렌더)
# ════════════════════════════════════════════════════════════════
def _font(paths, size):
    for p in paths:
        if os.path.exists(p):
            try:
                return ImageFont.truetype(p, size)
            except Exception:
                pass
    return ImageFont.load_default()


def _crop_old_cells():
    """1차 저퀄 미리보기에서 각 몹 정면 셀만 잘라 비교용으로 반환."""
    if not OLD_PREVIEW.exists():
        return {}
    im = Image.open(OLD_PREVIEW).convert("RGB")
    W, H = im.size
    cols, rows = 3, 5
    cw, ch = W // cols, H // rows
    names = ["brown_sporeling", "red_sporeling", "forest_bear", "forest_boar", "spore_lord"]
    out = {}
    for i, nm in enumerate(names):
        row_top = int(i * H / rows)
        title_h = int(56 * H / 1400) if False else 56
        cell = im.crop((0, row_top + title_h, cw, row_top + ch))
        # 내용물 경계 찾기(배경색 근처 제외)
        arr = np.asarray(cell).astype(int)
        bg = np.array([118, 126, 136])
        mask = (np.abs(arr - bg).sum(axis=2) > 26)
        ys, xs = np.where(mask)
        if len(xs) > 0:
            cell = cell.crop((max(0, xs.min() - 6), max(0, ys.min() - 6), min(cell.width, xs.max() + 7), min(cell.height, ys.max() + 7)))
        # 1차 미리보기의 회색 배경을 시트의 어두운 남색으로 치환해 이질감 제거
        carr = np.asarray(cell).copy()
        m_bg = np.abs(carr.astype(int) - np.array([118, 126, 136])).sum(axis=2) < 22
        carr[m_bg] = np.array([18, 23, 31], dtype=np.uint8)
        cell = Image.fromarray(carr, "RGB")
        out[nm] = cell
    return out


def make_preview(models, textures, glows):
    F_TITLE = _font(["/workspace/work/Create_cataclysm/pack/kubejs/assets/minecraft/font/pretendard.ttf",
                     "/usr/share/fonts/pickle-hwp/NotoSansCJKkr-Regular.ttf"], 40)
    F_HEAD = _font(["/workspace/work/Create_cataclysm/pack/kubejs/assets/minecraft/font/pretendard.ttf",
                    "/usr/share/fonts/pickle-hwp/NotoSansCJKkr-Regular.ttf"], 26)
    F_BODY = _font(["/workspace/work/Create_cataclysm/pack/kubejs/assets/minecraft/font/pretendard.ttf",
                    "/usr/share/fonts/pickle-hwp/NotoSansCJKkr-Regular.ttf"], 19)
    F_SMALL = _font(["/workspace/work/Create_cataclysm/pack/kubejs/assets/minecraft/font/pretendard.ttf",
                     "/usr/share/fonts/pickle-hwp/NotoSansCJKkr-Regular.ttf"], 16)
    F_LABEL = _font(["/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"], 15)

    old_cells = _crop_old_cells()
    W = 1760
    header_h = 112
    row_h = 452
    H = header_h + row_h * len(models) + 44
    sheet = Image.new("RGB", (W, H), (10, 13, 18))
    d = ImageDraw.Draw(sheet)
    # 배경 미묘한 그라데이션
    for y in range(H):
        t = y / max(1, H - 1)
        d.line([(0, y), (W, y)], fill=(int(12 + 8 * (1 - t)), int(16 + 10 * (1 - t)), int(23 + 13 * (1 - t))))

    # 헤더
    d.text((40, 20), "raks_mobs 5종 · 하이디테일 GeckoLib 3D 리뉴얼", font=F_TITLE, fill=(245, 238, 220))
    d.text((42, 72), "GeckoLib 3D 큐브 모델 · 256×256~512×512 입체 음영 도트 텍스처 · 발광(emissive/_glowmask) 레이어 · 5종 애니메이션 보강",
           font=F_SMALL, fill=(160, 178, 196))
    d.line([(40, header_h - 8), (W - 40, header_h - 8)], fill=(70, 86, 104), width=2)

    col_x = [150, 152, 600, 930, 1240]   # BEFORE | FRONT | SIDE | 3/4
    cell_w = {"front": 300, "side": 290, "three": 450}
    cell_h = row_h - 62

    for i, m in enumerate(models):
        y0 = header_h + i * row_h
        if i > 0:
            d.line([(40, y0 - 2), (W - 40, y0 - 2)], fill=(38, 48, 60), width=1)
        # 왼쪽 이름 블록
        d.text((44, y0 + 26), m.display_name, font=F_HEAD, fill=(250, 242, 224))
        d.text((44, y0 + 66), m.name, font=F_LABEL, fill=(255, 150, 205) if m.name == "spore_lord" else (140, 200, 255))
        d.text((44, y0 + 92), f"hitbox {m.hitbox[0]} × {m.hitbox[1]}", font=F_SMALL, fill=(150, 165, 180))
        d.text((44, y0 + 118), f"tex {m.tex_w}×{m.tex_h} + glowmask", font=F_SMALL, fill=(150, 165, 180))
        d.text((44, y0 + 144), f"cubes {len(m.cubes())} · density {m.density:.1f}px/u", font=F_SMALL, fill=(150, 165, 180))
        # 설명 줄바꿈(대략 22자)
        sub = m.subtitle
        lines = []
        while len(sub) > 0:
            cut = min(18, len(sub))
            # 가운뎃점 기준
            if len(sub) > 18:
                k = sub.rfind(" · ", 0, 21)
                if k > 6:
                    cut = k
            lines.append(sub[:cut].strip(" ·"))
            sub = sub[cut:].lstrip(" ·")
        for li, ln in enumerate(lines[:3]):
            d.text((44, y0 + 188 + li * 24), ln, font=F_SMALL, fill=(216, 206, 186))
        d.text((44, y0 + 286), "발광 포인트", font=F_SMALL, fill=(255, 160, 214))
        gl_text = {"brown_sporeling": "눈 홍채 · 갓/아기버섯 포자 반점 · 아가미",
                   "red_sporeling": "노란 눈 · 독포자 주머니 농포 · 아가미 · 포자 싹",
                   "forest_bear": "호박빛 눈 홍채 · 콧등/발톱 미광",
                   "forest_boar": "주황 눈 홍채 (발광 포자 없음 · 비발광 야수)",
                   "spore_lord": "청록 바이저 눈 · 가슴 룬/코어 · 대검 마젠타 코어 · 발광 아가미/버섯 반점 · 룬 띠"}[m.name]
        wrap = []
        s = gl_text
        while len(s) > 0:
            cut = min(17, len(s))
            if len(s) > 17:
                k = max(s.rfind(" · ", 0, 20), s.rfind(" ", 0, 20))
                if k > 5:
                    cut = k
            wrap.append(s[:cut].strip(" ·"))
            s = s[cut:].lstrip(" ·")
        for li, ln in enumerate(wrap[:4]):
            d.text((44, y0 + 312 + li * 23), ln, font=F_SMALL, fill=(220, 214, 204))

        # BEFORE (1차 저퀄)
        bx, by = 292, y0 + 52
        d.rectangle([bx - 8, by - 8, bx + 226, by + 300], fill=(19, 23, 30), outline=(52, 60, 72))
        d.text((bx - 2, y0 + 24), "1차 (저퀄)", font=F_BODY, fill=(150, 150, 150))
        old = old_cells.get(m.name)
        if old is not None:
            ow, oh = old.size
            sc = min(210.0 / ow, 284.0 / oh)
            old_r = old.resize((max(1, int(ow * sc)), max(1, int(oh * sc))), Image.NEAREST if sc > 1.6 else Image.LANCZOS)
            sheet.paste(old_r, (int(bx + (210 - old_r.width) / 2 + 8), int(by + (284 - old_r.height) / 2 + 8)))

        # AFTER — 정면 / 측면 / 3/4
        cubes = m.cubes()
        tex = textures[m.name]
        glow = glows[m.name]
        top = max(c.origin[1] + c.size[1] for c in cubes)
        size_by_name = {"brown_sporeling": (300, 360), "red_sporeling": (300, 360), "forest_bear": (310, 360),
                        "forest_boar": (320, 340), "spore_lord": (330, 390)}
        RW, RH = (300, 360)
        imgs = {}
        if m.name == "spore_lord":
            imgs["front"] = render3d.render_model(cubes, tex, glow, 330, 430, yaw=0, pitch=2, fov=24, ss=2, margin=0.84)
            imgs["side"] = render3d.render_model(cubes, tex, glow, 320, 430, yaw=-90, pitch=3, fov=24, ss=2, margin=0.84)
            imgs["three"] = render3d.render_model(cubes, tex, glow, 470, 430, yaw=34, pitch=8, fov=24, ss=2, margin=0.86)
        elif m.name in ("forest_bear", "forest_boar"):
            imgs["front"] = render3d.render_model(cubes, tex, glow, 330, 360, yaw=0, pitch=4, fov=24, ss=2, margin=0.84)
            imgs["side"] = render3d.render_model(cubes, tex, glow, 320, 360, yaw=90, pitch=4, fov=24, ss=2, margin=0.84)
            imgs["three"] = render3d.render_model(cubes, tex, glow, 470, 360, yaw=34, pitch=12, fov=24, ss=2, margin=0.86)
        else:
            imgs["front"] = render3d.render_model(cubes, tex, glow, 290, 330, yaw=0, pitch=1, fov=24, ss=2, margin=0.82)
            imgs["side"] = render3d.render_model(cubes, tex, glow, 280, 330, yaw=90, pitch=1, fov=24, ss=2, margin=0.82)
            imgs["three"] = render3d.render_model(cubes, tex, glow, 420, 330, yaw=34, pitch=8, fov=24, ss=2, margin=0.84)

        # 배치 — 각 셀 둥근 프레임 느낌의 테두리
        def paste_view(img, x, y, w, h, title):
            d.rectangle([x - 3, y - 3, x + w + 3, y + h + 3], outline=(48, 62, 78), width=2)
            sheet.paste(img, (x, y))
            tw = d.textlength(title, font=F_BODY)
            d.rectangle([x + 10, y + 8, x + 10 + tw + 16, y + 36], fill=(9, 12, 17))
            d.text((x + 18, y + 12), title, font=F_BODY, fill=(236, 232, 222))

        # front
        fx, fy = 544, y0 + 8
        paste_view(imgs["front"].resize((300, 392), Image.LANCZOS) if False else imgs["front"], fx, fy, imgs["front"].width, imgs["front"].height, "정면")
        # side
        sx = fx + imgs["front"].width + 24
        paste_view(imgs["side"], sx, fy, imgs["side"].width, imgs["side"].height, "측면")
        # 3/4 — 크게
        tx = sx + imgs["side"].width + 24
        paste_view(imgs["three"], tx, fy, imgs["three"].width, imgs["three"].height, "3/4 입체")

    # 푸터
    fy = H - 36
    d.text((40, fy), "생성: mods-src/raks_mobs/tools/generate_assets.py · 렌더: tools/render3d.py (원근 카메라 · 방향광 3점 조명 · z-버퍼 · glowmask 블룸)",
           font=F_SMALL, fill=(120, 136, 152))
    PREVIEW.parent.mkdir(parents=True, exist_ok=True)
    sheet.save(PREVIEW, quality=95)
    return PREVIEW


def main():
    models = [model_brown(), model_red(), model_bear(), model_boar(), model_lord()]
    textures = {}
    glows = {}
    for m in models:
        dens = auto_pack(m)
        tex, glow = build_textures(m)
        tpath = RES / f"textures/entity/{m.name}.png"
        gpath = RES / f"textures/entity/{m.name}_glowmask.png"
        tpath.parent.mkdir(parents=True, exist_ok=True)
        Image.fromarray(tex, "RGBA").save(tpath)
        Image.fromarray(glow, "RGBA").save(gpath)
        textures[m.name] = tex
        glows[m.name] = glow
        gp = export_geo(m)
        ap = export_anim(m)
        ys = [c.origin[1] + c.size[1] for c in m.cubes()]
        xs = [c.origin[0] for c in m.cubes()] + [c.origin[0] + c.size[0] for c in m.cubes()]
        glow_px = int((glow[..., 3] > 12).sum())
        print(f"[{m.name}] tex={m.tex_w}x{m.tex_h} density={dens:.1f} cubes={len(m.cubes())} "
              f"bones={len(m.bones)} height={max(ys):.1f} width={max(xs)-min(xs):.1f} glow_px={glow_px} -> {tpath.name}, {gpath.name}, {gp.name}, {ap.name}")
    p = make_preview(models, textures, glows)
    print("preview ->", p)


if __name__ == "__main__":
    main()
