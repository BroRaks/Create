"""Raks Create 사이드바 v2 — 반투명 다크 브론즈 유리 패널 + 금장 기어 엠블럼 헤더.

FancyMenu 사이드바 텍스처(948x2160 = 474x1080 디자인 @2x)를 만든다.
  - 패널 알파를 크게 낮춰 뒤의 열차마을 배경이 은은하게 비치게 한다.
  - 오른쪽 금선 테두리는 흐림 없이 선명하게 유지한다.
  - 상단 서버 이름 영역을 입체 금장 기어 엠블럼 + 금속 그라데이션 타이틀 +
    장식 구분선으로 새로 그린다.
"""
import pathlib
import sys

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))

from PIL import Image, ImageChops, ImageDraw, ImageFilter

import uikit as U

S = 2
DW, DH = 474, 1080           # 디자인 좌표
W, H = DW * S, DH * S

PANEL_R = 430                # 패널이 끝나는 x (디자인)
EDGE_X = 426                 # 금선 시작
EDGE_W = 4                   # 금선 두께

OUT = str(pathlib.Path(__file__).resolve().parents[2] / "pack/config/fancymenu/assets/raks/sidebar_bronze.png")


def s(v):
    return int(round(v * S))


def alpha_of(x_design):
    """패널 알파 프로파일: 위는 더 투명, 아래로 갈수록 조금 진해진다."""
    stops = [(0.0, 66), (0.18, 74), (0.52, 86), (0.82, 96), (1.0, 104)]
    t = max(0.0, min(1.0, x_design))
    a = stops[0][1]
    for i in range(len(stops) - 1):
        p0, a0 = stops[i]
        p1, a1 = stops[i + 1]
        if p0 <= t <= p1:
            k = (t - p0) / max(1e-6, p1 - p0)
            a = a0 + (a1 - a0) * k
            break
    return int(round(a))


# ---------------------------------------------------------------- panel body
img = Image.new("RGBA", (W, H), (0, 0, 0, 0))

# 세로 그라데이션 (색 + 알파)
panel = Image.new("RGBA", (W, s(PANEL_R)))
cols = Image.new("RGBA", (1, H))
cp = cols.load()
col_stops = [(0.0, (46, 32, 17)), (0.30, (34, 23, 13)), (0.62, (26, 18, 10)), (1.0, (17, 11, 6))]
for y in range(H):
    t = y / (H - 1)
    c = col_stops[0][1]
    for i in range(len(col_stops) - 1):
        p0, c0 = col_stops[i]
        p1, c1 = col_stops[i + 1]
        if p0 <= t <= p1:
            k = (t - p0) / max(1e-6, p1 - p0)
            c = U.mix(c0 + (255,), c1 + (255,), k)[:3]
            break
    cp[0, y] = c + (255,)
body = cols.resize((s(PANEL_R), H))

# 알파: 위/아래로 부드럽게, 아주 살짝 유리 느낌
a = Image.new("L", (1, H))
ap = a.load()
for y in range(H):
    t = y / (H - 1)
    ap[0, y] = alpha_of(t)
a = a.resize((s(PANEL_R), H))

# 가장자리를 살짝 부드럽게 (1px)
a = a.filter(ImageFilter.GaussianBlur(1))
body.putalpha(a)
img.alpha_composite(body, (0, 0))

# brushed metal 결 — 아주 옅게
brush = Image.new("RGBA", (s(PANEL_R), H), (0, 0, 0, 0))
bd = ImageDraw.Draw(brush)
import random

random.seed(1414)
y = 0
while y < H:
    y += random.randint(1, 3)
    al = random.randint(3, 9)
    tone = 255 if random.random() < 0.45 else 0
    bd.line([(0, y), (s(PANEL_R), y)], fill=(tone, tone, tone, al))
brush.putalpha(ImageChops.multiply(brush.split()[-1], a.point(lambda v: int(v * 0.9))))
img.alpha_composite(brush, (0, 0))

# 유리 광택: 왼쪽 세로 하이라이트 밴드 + 상단 페이드
sheen = Image.new("RGBA", (W, H), (0, 0, 0, 0))
sd = ImageDraw.Draw(sheen)
for i in range(s(120)):
    t = i / s(120)
    al = int(14 * (1 - t) ** 2)
    sd.line([(s(6) + i, 0), (s(6) + i, H)], fill=(255, 236, 200, al))
sheen = sheen.filter(ImageFilter.GaussianBlur(s(6)))
img.alpha_composite(sheen)

topfade = Image.new("RGBA", (W, s(220)), (0, 0, 0, 0))
tp = topfade.load()
for yy in range(s(220)):
    t = yy / s(220)
    al = int(26 * (1 - t) ** 2)
    for xx in range(0, s(PANEL_R)):
        tp[xx, yy] = (255, 238, 206, al)
img.alpha_composite(topfade, (0, 0))

# 오른쪽 안쪽 그림자 (금선 바로 안쪽이 가장 어둡고 왼쪽으로 부드럽게 사라짐)
SW = s(96)
inner_sh = Image.new("RGBA", (SW, H), (0, 0, 0, 0))
idd = ImageDraw.Draw(inner_sh)
for i in range(SW):
    t = i / SW                      # 0 = 왼쪽, 1 = 금선 쪽
    idd.line([(i, 0), (i, H)], fill=(8, 5, 2, int(78 * t ** 2.2)))
img.alpha_composite(inner_sh, (s(EDGE_X) - SW, 0))

# 왼쪽 안쪽 얇은 하이라이트
lft = Image.new("RGBA", (s(3), H), (255, 226, 170, 30))
img.alpha_composite(lft, (0, 0))

# 위/아래 테두리 실선
img.alpha_composite(Image.new("RGBA", (s(PANEL_R), s(1)), (232, 198, 146, 60)), (0, 0))
img.alpha_composite(Image.new("RGBA", (s(PANEL_R), s(1)), (232, 198, 146, 40)), (0, H - s(1)))

# ---------------------------------------------------------------- gold edge
edge = Image.new("RGBA", (s(EDGE_W), H))
ep = edge.load()
estops = [(0.0, (128, 96, 46)), (0.16, (247, 214, 152)), (0.34, (255, 236, 186)),
          (0.55, (214, 172, 104)), (0.78, (168, 129, 68)), (1.0, (96, 70, 30))]
for y in range(H):
    t = y / (H - 1)
    c = estops[0][1]
    for i in range(len(estops) - 1):
        p0, c0 = estops[i]
        p1, c1 = estops[i + 1]
        if p0 <= t <= p1:
            k = (t - p0) / max(1e-6, p1 - p0)
            c = U.mix(c0 + (255,), c1 + (255,), k)[:3]
            break
    for x in range(s(EDGE_W)):
        # 가운데가 가장 밝은 단면
        k = 1 - abs((x + 0.5) / s(EDGE_W) - 0.42) * 1.35
        k = max(0.0, min(1.0, k))
        ep[x, y] = U.mix((c[0] * 0.62, c[1] * 0.62, c[2] * 0.62, 255), c + (255,), k)
img.alpha_composite(edge, (s(EDGE_X), 0))

# 금선 바깥 번짐 (부드럽게, 얇게)
bloom = Image.new("RGBA", (s(70), H), (0, 0, 0, 0))
bdd = ImageDraw.Draw(bloom)
for i in range(s(70)):
    al = int(46 * (1 - i / s(70)) ** 2.1)
    bdd.line([(i, 0), (i, H)], fill=(255, 196, 112, al))
bloom = bloom.filter(ImageFilter.GaussianBlur(s(4)))
img.alpha_composite(bloom, (s(EDGE_X + EDGE_W), 0))

# 바깥쪽 드롭 섀도
shd = Image.new("RGBA", (s(58), H), (0, 0, 0, 0))
shp = shd.load()
for i in range(s(58)):
    al = int(42 * (1 - i / s(58)) ** 1.7)
    for y in range(H):
        shp[i, y] = (6, 4, 2, al)
img.alpha_composite(shd, (s(EDGE_X + EDGE_W + 10), 0))

# ---------------------------------------------------------------- header
LX = s(34)
RX = s(PANEL_R - 26)


def paste_layer(layer, x, y):
    img.alpha_composite(layer, (int(round(x)), int(round(y))))


def paste_ink(layer, **kw):
    U.paste_ink(img, layer, **kw)


# --- 엠블럼: 3단 기어 + 금장 링 + 리벳
EM_CX, EM_CY, EM_R = s(62), s(88), s(38)


def emblem():
    pad = s(26)
    size = (s(2 * 38 + 60), s(2 * 38 + 60))
    cx = cy = size[0] / 2

    # 바깥 기어 (금장)
    outer = U.gear_layer(size, cx, cy, EM_R * 0.98, 12, s(7), s(26),
                         [(0.0, U.hexc("fff0c4")), (0.30, U.hexc("e8c078")),
                          (0.62, U.hexc("bd8c40")), (1.0, U.hexc("7d5722"))],
                         outline_w=s(1.4), spokes=0)
    outer = U.volume(outer, hi=(255, 248, 226), hi_a=90, lo=(24, 13, 4), lo_a=110, hx=0.34, hy=0.26)

    # 안쪽 링(어두운 브론즈) + 베벨
    ring = U.annulus(size, cx, cy, EM_R * 0.66, EM_R * 0.40,
                     [(0.0, U.hexc("3a2a16")), (0.5, U.hexc("241809")), (1.0, U.hexc("140d05"))],
                     bevel_d=s(2.2), rim=(232, 197, 138, 210), rim_w=s(1.2))
    base = Image.new("RGBA", size, (0, 0, 0, 0))
    base = Image.alpha_composite(base, outer)
    base = Image.alpha_composite(base, ring)

    # 중심 허브 기어
    hub = U.gear_layer(size, cx, cy, EM_R * 0.30, 8, s(3.4), s(5),
                       [(0.0, U.hexc("fff4d4")), (0.45, U.hexc("dfb872")), (1.0, U.hexc("966a2c"))],
                       outline_w=s(1.0), spokes=0)
    hub = U.volume(hub, hi=(255, 250, 232), hi_a=120, lo=(22, 12, 3), lo_a=120, hx=0.32, hy=0.24)
    base = Image.alpha_composite(base, hub)

    # 작은 볼트
    d = ImageDraw.Draw(base)
    bolts = [(cx + math.cos(a) * (EM_R * 0.53), cy + math.sin(a) * (EM_R * 0.53))
             for a in [math.pi * 2 * i / 8 + math.pi / 8 for i in range(8)]]
    for bx, by in bolts:
        r = s(1.9)
        d.ellipse([bx - r, by - r, bx + r, by + r], fill=(255, 238, 196, 235))
        d.ellipse([bx - r, by - r + s(1), bx + r, by + r], fill=(96, 66, 28, 170))

    # 광택 스윕
    hl = Image.new("RGBA", size, (0, 0, 0, 0))
    hd = ImageDraw.Draw(hl)
    hd.ellipse([cx - EM_R * 0.9, cy - EM_R * 1.1, cx + EM_R * 0.9, cy + EM_R * 0.1],
               fill=(255, 252, 236, 40))
    hl = hl.filter(ImageFilter.GaussianBlur(s(5)))
    hl.putalpha(ImageChops.multiply(hl.split()[-1], base.split()[-1]))
    base = Image.alpha_composite(base, hl)
    return base


import math  # noqa: E402  (emblem uses it)

em = emblem()
glow = Image.new("RGBA", em.size, (255, 186, 96, 46))
glow.putalpha(em.split()[-1].filter(ImageFilter.GaussianBlur(s(9))).point(lambda v: int(v * 0.55)))
paste_layer(glow, EM_CX - em.width / 2, EM_CY - em.height / 2)
paste_layer(em, EM_CX - em.width / 2, EM_CY - em.height / 2)

# --- 타이틀
title_f = U.font(U.F_BOLD, s(37))
title, tpad = U.brass_text("RAKS CREATE", title_f,
                           stops=[(0.0, U.hexc("fffdf2")), (0.30, U.hexc("ffeab8")),
                                  (0.52, U.hexc("f0c675")), (0.74, U.hexc("c9932f")),
                                  (1.0, U.hexc("8a5f1c"))],
                           stroke_w=s(1.6), stroke_fill=(44, 26, 8, 240),
                           glow=(255, 190, 96), glow_r=s(7), glow_a=95, spacing=s(2))
paste_ink(title, left=LX + s(108), cy=EM_CY - s(7))

# --- 서브타이틀
sub_f = U.font(U.F_LIGHT, s(14))
sub = U.text_img("S T E A M P U N K   S E R V E R", sub_f, (233, 205, 158, 225))
sub_sh, _ = U.shadowed(sub, blur_r=s(4), dy=s(1), alpha=170)
paste_ink(sub_sh, left=LX + s(110), top=EM_CY + s(22))

# --- 장식 구분선
def divider(y, x0, x1, center=True):
    w = x1 - x0
    line = Image.new("RGBA", (w, s(12)), (0, 0, 0, 0))
    ld = ImageDraw.Draw(line)
    mid = w / 2
    for x in range(w):
        # 가운데에서 멀어질수록 옅게
        t = abs(x - mid) / max(1, mid)
        al = int(112 * (1 - t) ** 0.9) + 46
        ld.line([(x, s(5)), (x, s(6))], fill=(246, 216, 164, min(240, al)))
        ld.line([(x, s(7)), (x, s(7))], fill=(60, 38, 12, int(al * 0.55)))
    # 가운데 다이아몬드
    if center:
        cx = mid
        cy = s(6)
        d = s(6.4)
        ld.polygon([(cx, cy - d), (cx + d, cy), (cx, cy + d), (cx - d, cy)],
                   fill=(255, 236, 190, 245), outline=(112, 76, 28, 235))
        d2 = s(2.9)
        ld.polygon([(cx, cy - d2), (cx + d2, cy), (cx, cy + d2), (cx - d2, cy)],
                   fill=(255, 252, 232, 252))
        # 작은 기어 장식 좌우
        for sgn in (-1, 1):
            gx = cx + sgn * s(30)
            g = U.gear_layer((s(22), s(22)), s(11), s(11), s(6.2), 8, s(2.4), s(2.0),
                             [(0.0, U.hexc("fff0c8")), (0.6, U.hexc("e6bd76")), (1.0, U.hexc("a97c3a"))],
                             outline_w=s(0.8), opacity=240)
            line.alpha_composite(g, (int(gx - s(11)), int(cy - s(11))))
    img.alpha_composite(line, (x0, y))


divider(s(146), LX, RX)

# ---------------------------------------------------------------- MENU
menu_y = s(300)
mt = U.text_img("M E N U", U.font(U.F_LIGHT, s(14)), (196, 167, 124, 210))
paste_ink(mt, left=LX + s(2), top=menu_y)
mline = Image.new("RGBA", (RX - (LX + s(74)), s(1)), (170, 136, 88, 80))
img.alpha_composite(mline, (LX + s(74), menu_y + s(11)))

# ---------------------------------------------------------------- footer
wm = U.gear_layer((s(190), s(190)), s(95), s(95), s(64), 16, s(10), s(26),
                  [(0.0, U.hexc("e0bc80")), (1.0, U.hexc("b08040"))], outline_w=0, opacity=10)
paste_layer(wm, LX + (RX - LX) / 2 - wm.width / 2, s(806))

fdiv_y = s(946)
fdiv = Image.new("RGBA", (RX - LX, s(1)), (0, 0, 0, 0))
fd = ImageDraw.Draw(fdiv)
for x in range(RX - LX):
    al = int(90 * (1 - x / max(1, RX - LX)) ** 0.8)
    fd.line([(x, 0), (x, 1)], fill=(228, 194, 140, al))
img.alpha_composite(fdiv, (LX, fdiv_y))

ft1 = U.text_img("RAKS CREATE", U.font(U.F_LIGHT, s(15)), (222, 196, 152, 190), spacing=s(2))
paste_ink(ft1, left=LX + s(2), top=s(964))
ft2 = U.text_img("Minecraft 1.21.1 · NeoForge", U.font(U.F_PRET, s(13)), (186, 162, 126, 170))
paste_ink(ft2, left=LX + s(2), top=s(994))

img.save(OUT)
print("saved", OUT, img.size)
