#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""raks_mobs 프리뷰용 소프트웨어 3D 렌더러 (numpy z-buffer rasterizer).

GeckoLib .geo.json 큐브(위치·크기·회전·면별 UV)를 실제 원근 카메라로 투영하고,
  · 텍스처 bilinear 샘플링(컷아웃 알파 지원)
  · 방향광(키·필·림) + 하늘/바닥 앰비언트 음영
  · 발광(glowmask) 버퍼 + 멀티 스케일 블룸
  · 원근 보정 UV/깊이 보간, z-버퍼
을 계산해 고퀄리티 스틸 이미지를 만든다.
"""
from __future__ import annotations

import math

import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter

# 큐브 면 정의: (키, 꼭짓점 4개[TL,TR,BR,BL], 법선) — 모델 좌표(정면 = -Z)
FACE_DEFS = {
    "north": (lambda x0, y0, z0, x1, y1, z1: [(x1, y1, z0), (x0, y1, z0), (x0, y0, z0), (x1, y0, z0)], (0.0, 0.0, -1.0)),
    "south": (lambda x0, y0, z0, x1, y1, z1: [(x0, y1, z1), (x1, y1, z1), (x1, y0, z1), (x0, y0, z1)], (0.0, 0.0, 1.0)),
    "east":  (lambda x0, y0, z0, x1, y1, z1: [(x1, y1, z1), (x1, y1, z0), (x1, y0, z0), (x1, y0, z1)], (1.0, 0.0, 0.0)),
    "west":  (lambda x0, y0, z0, x1, y1, z1: [(x0, y1, z0), (x0, y1, z1), (x0, y0, z1), (x0, y0, z0)], (-1.0, 0.0, 0.0)),
    "up":    (lambda x0, y0, z0, x1, y1, z1: [(x1, y1, z1), (x0, y1, z1), (x0, y1, z0), (x1, y1, z0)], (0.0, 1.0, 0.0)),
    "down":  (lambda x0, y0, z0, x1, y1, z1: [(x1, y0, z0), (x0, y0, z0), (x0, y0, z1), (x1, y0, z1)], (0.0, -1.0, 0.0)),
}
FACE_KEYS = ("north", "south", "east", "west", "up", "down")


def rot_matrix(rx: float, ry: float, rz: float) -> np.ndarray:
    """GeckoLib(cube rotation)와 같은 순서: R = Rz @ Ry @ Rx (도 단위)."""
    ax, ay, az = math.radians(rx), math.radians(ry), math.radians(rz)
    cx, sx = math.cos(ax), math.sin(ax)
    cy, sy = math.cos(ay), math.sin(ay)
    cz, sz = math.cos(az), math.sin(az)
    Rx = np.array([[1, 0, 0], [0, cx, -sx], [0, sx, cx]], float)
    Ry = np.array([[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]], float)
    Rz = np.array([[cz, -sz, 0], [sz, cz, 0], [0, 0, 1]], float)
    return Rz @ Ry @ Rx


def cube_world(cube):
    """큐브의 회전된 8꼭짓점 → 면별 (꼭짓점 4x3, 법선) 리스트와 전체 꼭짓점."""
    x0, y0, z0 = cube.origin
    dx, dy, dz = cube.size
    inf = float(getattr(cube, "inflate", 0.0) or 0.0)
    x0 -= inf; y0 -= inf; z0 -= inf
    x1 = x0 + dx + 2 * inf; y1 = y0 + dy + 2 * inf; z1 = z0 + dz + 2 * inf
    rx, ry, rz = cube.rotation
    if rx or ry or rz:
        R = rot_matrix(rx, ry, rz)
        piv = cube.pivot if cube.pivot is not None else ((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2)
        piv = np.array(piv, float)
    else:
        R = None
        piv = None
    faces = []
    all_pts = []
    for key in FACE_KEYS:
        corner_fn, n = FACE_DEFS[key]
        pts = np.array(corner_fn(x0, y0, z0, x1, y1, z1), float)
        if R is not None:
            pts = (pts - piv) @ R.T + piv
            nn = R @ np.array(n, float)
        else:
            nn = np.array(n, float)
        faces.append((key, pts, nn))
        all_pts.extend(pts.tolist())
    return faces, np.array(all_pts, float)


def _normalize(v):
    v = np.asarray(v, float)
    n = np.linalg.norm(v)
    return v / n if n > 1e-9 else v


class Camera:
    def __init__(self, target, yaw_deg, pitch_deg, dist, fov_deg, W, H, cx_off=0.0, cy_off=0.0):
        yaw, pitch = math.radians(yaw_deg), math.radians(pitch_deg)
        d = np.array([math.sin(yaw) * math.cos(pitch), math.sin(pitch), -math.cos(yaw) * math.cos(pitch)])
        self.pos = np.asarray(target, float) + d * dist
        self.forward = _normalize(np.asarray(target, float) - self.pos)
        self.right = _normalize(np.cross(self.forward, np.array([0.0, 1.0, 0.0])))
        self.up = np.cross(self.right, self.forward)
        self.focal = (H / 2.0) / math.tan(math.radians(fov_deg) / 2.0)
        self.W, self.H = W, H
        self.cx = W / 2.0 + cx_off
        self.cy = H / 2.0 + cy_off

    def project(self, pts):
        """pts (..., 3) → screen (...,2), view depth (...)"""
        rel = pts - self.pos
        X = rel @ self.right
        Y = rel @ self.up
        Z = rel @ self.forward
        Zs = np.where(np.abs(Z) < 1e-6, 1e-6, Z)
        sx = self.cx + self.focal * X / Zs
        sy = self.cy - self.focal * Y / Zs
        return np.stack([sx, sy], axis=-1), Z


def fit_camera(all_pts, yaw, pitch, fov, W, H, margin=0.82, pad=0.0):
    """모델 경계에 맞춰 카메라 거리/중심 보정을 계산."""
    mn = all_pts.min(axis=0)
    mx = all_pts.max(axis=0)
    target = (mn + mx) / 2.0
    radius = float(np.linalg.norm(mx - mn)) / 2.0
    dist = radius / math.sin(math.radians(fov) / 2.0) * 1.08
    cx_off = cy_off = 0.0
    for _ in range(8):
        cam = Camera(target, yaw, pitch, dist, fov, W, H, cx_off, cy_off)
        scr, z = cam.project(all_pts)
        if np.any(z <= 0.1):
            dist *= 1.4
            continue
        minx, maxx = scr[:, 0].min(), scr[:, 0].max()
        miny, maxy = scr[:, 1].min(), scr[:, 1].max()
        # 경계 상자 중심을 화면 중앙으로
        cx_off += (W / 2.0) - (minx + maxx) / 2.0
        cy_off += (H / 2.0) - (miny + maxy) / 2.0
        span_x = (maxx - minx) / (W * margin)
        span_y = (maxy - miny) / (H * margin)
        scale = max(span_x, span_y)
        if abs(scale - 1.0) < 0.01 and abs(cx_off) < 1 and abs(cy_off) < 1:
            break
        dist *= scale
        cx_off = 0.0 if abs(cx_off) < 1 else cx_off
        cy_off = 0.0 if abs(cy_off) < 1 else cy_off
    return Camera(target, yaw, pitch, dist, fov, W, H, cx_off, cy_off), target, dist


def _sample(tex, u, v):
    """tex float (H,W,4) 0..1, u/v 0..1 → RGBA 샘플 (bilinear, clamp)."""
    th, tw = tex.shape[0], tex.shape[1]
    x = np.clip(u, 0.0, 1.0) * (tw - 1)
    y = np.clip(v, 0.0, 1.0) * (th - 1)
    x0 = np.floor(x).astype(np.int32)
    y0 = np.floor(y).astype(np.int32)
    x1 = np.minimum(x0 + 1, tw - 1)
    y1 = np.minimum(y0 + 1, th - 1)
    fx = (x - x0)[..., None]
    fy = (y - y0)[..., None]
    c00 = tex[y0, x0]; c10 = tex[y0, x1]
    c01 = tex[y1, x0]; c11 = tex[y1, x1]
    return (c00 * (1 - fx) + c10 * fx) * (1 - fy) + (c01 * (1 - fx) + c11 * fx) * fy


def render_model(cubes, tex_rgba, glow_rgba, W, H, yaw=0.0, pitch=0.0, fov=26.0,
                 ss=2, bg_top=(24, 32, 43), bg_bot=(11, 15, 21), spotlight=(70, 92, 120),
                 margin=0.80, light_key=(-0.55, 0.72, -0.42), floor_shadow=True,
                 exposure=1.0, bloom=True, glow_strength=1.0):
    """큐브 리스트를 실제 음영·조명·발광으로 렌더 → PIL RGB Image."""
    RW, RH = W * ss, H * ss
    # 모든 큐브 면 준비
    face_list = []
    all_pts = []
    for c in cubes:
        faces, pts = cube_world(c)
        all_pts.append(pts)
        for key, fp, nn in faces:
            rect = c.uv_rects.get(key)
            if rect is None:
                continue
            face_list.append((c, key, fp, nn, rect))
    all_pts = np.concatenate(all_pts, axis=0)

    cam, target, dist = fit_camera(all_pts, yaw, pitch, fov, RW, RH, margin=margin)

    # 배경 그라데이션 (+ 스포트라이트)
    yy = np.linspace(0, 1, RH)[:, None]
    xx = np.linspace(0, 1, RW)[None, :]
    top = np.array(bg_top, float) / 255.0; bot = np.array(bg_bot, float) / 255.0
    bg = top[None, None, :] * (1 - yy[..., None]) + bot[None, None, :] * yy[..., None]
    bg = np.repeat(bg, RW, axis=1) if bg.shape[1] == 1 else bg
    spot = np.exp(-(((xx - 0.5) / 0.42) ** 2 + ((yy - 0.52) / 0.48) ** 2) * 1.9)[..., None]
    bg = bg + (np.array(spotlight, float) / 255.0)[None, None, :] * spot * 0.42
    # 비네트
    vig = np.clip(1.0 - 0.55 * (((xx - 0.5) * 1.05) ** 2 + ((yy - 0.5) * 1.0) ** 2), 0.45, 1.0)[..., None]
    bg = bg * vig
    # 바닥 접지 그림자 (모델 최하단 근처)
    if floor_shadow:
        bot_scr, bot_z = cam.project(all_pts)
        gy = float(bot_scr[:, 1].max())
        gx = float((bot_scr[:, 0].min() + bot_scr[:, 0].max()) / 2)
        gw = float((bot_scr[:, 0].max() - bot_scr[:, 0].min()) * 0.52)
        gh = max(6.0, gw * 0.16)
        gy = min(gy + gh * 0.15, RH * 0.96)
        sh = np.exp(-(((np.arange(RW)[None, :] - gx) / max(1.0, gw)) ** 2 + ((np.arange(RH)[:, None] - gy) / max(1.0, gh)) ** 2))[..., None]
        bg = bg * (1.0 - 0.55 * sh)

    zbuf = np.full((RH, RW), np.inf, dtype=np.float64)
    out = bg.astype(np.float64).copy()
    alpha_buf = np.zeros((RH, RW), bool)
    emit_buf = np.zeros((RH, RW, 3), dtype=np.float64)

    tex = tex_rgba.astype(np.float64) / 255.0
    glow = glow_rgba.astype(np.float64) / 255.0
    th, tw = tex.shape[0], tex.shape[1]
    L1 = _normalize(light_key)
    L2 = _normalize((0.68, 0.18, -0.35))
    L3 = _normalize((0.05, 0.35, 0.92))

    for (c, key, fp, nn, rect) in face_list:
        # 뒤집힘 컬링 (카메라 → 면 방향)
        fc = fp.mean(axis=0)
        if float(np.dot(nn, cam.pos - fc)) <= 0.0:
            continue
        scr, z = cam.project(fp)
        if np.any(z <= 0.15):
            continue
        u0, v0, w, h = rect
        uA, vA = u0 / tw, v0 / th
        uB, vB = (u0 + w) / tw, (v0 + h) / th
        uvs = np.array([[uA, vA], [uB, vA], [uB, vB], [uA, vB]], float)
        xs, ys = scr[:, 0], scr[:, 1]
        minx = max(0, int(math.floor(xs.min())) - 1)
        maxx = min(RW - 1, int(math.ceil(xs.max())) + 1)
        miny = max(0, int(math.floor(ys.min())) - 1)
        maxy = min(RH - 1, int(math.ceil(ys.max())) + 1)
        if minx > maxx or miny > maxy:
            continue
        # 음영 (면 법선 기준)
        diff1 = max(0.0, float(np.dot(nn, L1)))
        diff2 = max(0.0, float(np.dot(nn, L2)))
        rim = max(0.0, float(np.dot(nn, L3)))
        shade = 0.54 + 0.60 * diff1 + 0.17 * diff2 + 0.10 * rim * max(0.0, float(nn[1]) + 0.3)
        if nn[1] < 0:
            shade -= 0.09 * (-nn[1])
        shade *= exposure
        # 두 삼각형 (0,1,2) (0,2,3)
        for tri in ((0, 1, 2), (0, 2, 3)):
            idx = list(tri)
            px = xs[idx]; py = ys[idx]; pz = z[idx]
            puv = uvs[idx]
            den = (py[1] - py[2]) * (px[0] - px[2]) + (px[2] - px[1]) * (py[0] - py[2])
            if abs(den) < 1e-9:
                continue
            bx0 = max(minx, int(math.floor(px.min())) - 1)
            bx1 = min(maxx, int(math.ceil(px.max())) + 1)
            by0 = max(miny, int(math.floor(py.min())) - 1)
            by1 = min(maxy, int(math.ceil(py.max())) + 1)
            if bx0 > bx1 or by0 > by1:
                continue
            gy_, gx_ = np.mgrid[by0:by1 + 1, bx0:bx1 + 1]
            qx = gx_ + 0.5; qy = gy_ + 0.5
            w0 = ((py[1] - py[2]) * (qx - px[2]) + (px[2] - px[1]) * (qy - py[2])) / den
            w1 = ((py[2] - py[0]) * (qx - px[2]) + (px[0] - px[2]) * (qy - py[2])) / den
            w2 = 1.0 - w0 - w1
            eps = -2e-4
            mask = (w0 >= eps) & (w1 >= eps) & (w2 >= eps)
            if not mask.any():
                continue
            iz0, iz1, iz2 = 1.0 / pz[0], 1.0 / pz[1], 1.0 / pz[2]
            invz = w0 * iz0 + w1 * iz1 + w2 * iz2
            # 깊이 (view z)
            depth = 1.0 / np.maximum(invz, 1e-9)
            sub_z = zbuf[by0:by1 + 1, bx0:bx1 + 1]
            m2 = mask & (depth < sub_z - 1e-4)
            if not m2.any():
                continue
            uu = (w0 * puv[0, 0] * iz0 + w1 * puv[1, 0] * iz1 + w2 * puv[2, 0] * iz2) / np.maximum(invz, 1e-9)
            vv = (w0 * puv[0, 1] * iz0 + w1 * puv[1, 1] * iz1 + w2 * puv[2, 1] * iz2) / np.maximum(invz, 1e-9)
            col = _sample(tex, uu, vv)          # RGBA 0..1
            gl = _sample(glow, uu, vv)
            m2 = m2 & (col[..., 3] > 0.35)      # 컷아웃 알파
            if not m2.any():
                continue
            rgb = col[..., :3]
            e = gl[..., 3:4]
            base_lit = rgb * (shade * (1.0 - 0.30 * e))
            # 은은한 자체발광(면 전체 밝기 유지)
            base_lit = base_lit + gl[..., :3] * e * 0.22
            sub_out = out[by0:by1 + 1, bx0:bx1 + 1]
            sub_out[m2] = base_lit[m2]
            sub_z[m2] = depth[m2]
            sub_alpha = alpha_buf[by0:by1 + 1, bx0:bx1 + 1]
            sub_alpha[m2] = True
            sub_emit = emit_buf[by0:by1 + 1, bx0:bx1 + 1]
            sub_emit[m2] = gl[..., :3][m2] * e[m2]

    # 발광 블룸
    if bloom and emit_buf.max() > 0.01:
        glow_acc = np.zeros_like(out)
        for sigma, weight in ((1.4 * ss, 0.42), (4.5 * ss, 0.28), (12.0 * ss, 0.16)):
            for ch in range(3):
                glow_acc[..., ch] += gaussian_filter(emit_buf[..., ch], sigma=sigma, mode="nearest") * weight
        out = 1.0 - (1.0 - np.clip(out, 0, 1)) * (1.0 - np.clip(glow_acc * glow_strength * 0.42, 0, 0.92))
        # 부드러운 가산 글로우(채도 유지)
        out = out + glow_acc * glow_strength * 0.22

    # 톤 커브 (살짝 대비/채도 업)
    out = np.clip(out, 0.0, 1.0)
    out = out ** 0.96
    # 대비
    out = np.clip(0.5 + (out - 0.5) * 1.06, 0.0, 1.0)
    img = Image.fromarray((out * 255.0 + 0.5).astype(np.uint8), "RGB")
    if ss != 1:
        img = img.resize((W, H), Image.LANCZOS)
    return img


def render_flat_old(cubes, tex_rgba, W, H):
    """구(1차) 프리뷰 비교용 — 기존 정투영 정면 렌더(음영 없음)."""
    th, tw = tex_rgba.shape[0], tex_rgba.shape[1]
    mins = np.min([c.origin for c in cubes], axis=0)
    maxs = np.max([np.array(c.origin) + np.array(c.size) for c in cubes], axis=0)
    span_x = maxs[0] - mins[0]; span_y = maxs[1] - mins[1]
    scale = min((W - 30) / span_x, (H - 30) / span_y)
    canvas = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    order = sorted(cubes, key=lambda c: -c.origin[2])
    for c in order:
        x0, y0, z0 = c.origin
        dx, dy, dz = c.size
        rect = c.uv_rects["north"]
        u, v, w, h = rect
        crop = Image.fromarray(tex_rgba[v:v + h, u:u + w], "RGBA")
        sx = 15 + (-(x0 + dx) - (-maxs[0])) * scale
        sy = 15 + (maxs[1] - (y0 + dy)) * scale
        crop = crop.resize((max(1, int(round(dx * scale))), max(1, int(round(dy * scale)))), Image.NEAREST)
        canvas.alpha_composite(crop, (int(round(sx)), int(round(sy))))
    img = Image.new("RGB", (W, H), (22, 27, 34))
    img.paste(canvas, (0, 0), canvas)
    return img
