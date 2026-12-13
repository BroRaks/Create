"""Raks Create 사이드바 v3 — 아이콘 없는 금박 세리프 타이틀 헤더.

필요한 글꼴(둘 다 Google Fonts, SIL Open Font License):
  · CinzelDecorative-Bold.ttf   제목
  · Cinzel[wght].ttf            부제·MENU·푸터
`fonts/` 폴더나 아래 F_* 경로에 두면 된다.

실행:
    python3 tools/fancymenu/make_sidebar_v3.py


v2(반투명 다크 브론즈 유리 패널)의 패널·금선은 그대로 두고,
상단 헤더만 다시 그린다.

  · 기어 엠블럼 삭제 (아이콘 없음)
  · RAKS CREATE — Cinzel Decorative Bold, 금박 엠보싱 + 은은한 황금빛 글로우
  · STEAMPUNK SERVER — Cinzel, 자간 넓힌 샴페인 골드
  · 좌우 대칭 황동 필리그리(가는 장식선) 위/아래 장식 + 중앙 다이아몬드
  · MENU 라벨도 같은 서체로 정리

출력: 948x2160 (= 474x1080 디자인 @2x)
"""
import math
import pathlib
import random
import sys

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))

from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageFont

import uikit as U

S = 2
DW, DH = 474, 1080
W, H = DW * S, DH * S

PANEL_R = 430
EDGE_X = 426
EDGE_W = 4

OUT = str(HERE.parent.parent / "pack/config/fancymenu/assets/raks/sidebar_bronze.png")


def _font_path(*candidates):
    for c in candidates:
        p = pathlib.Path(c)
        if p.is_file():
            return str(p)
    raise SystemExit("글꼴을 찾지 못했습니다: " + " / ".join(candidates))


# Google Fonts (SIL Open Font License). tools/fancymenu/fonts/ 또는 환경변수 경로에 두세요.
F_DECO_BOLD = _font_path(HERE / "fonts/CinzelDecorative-Bold.ttf",
                         "/workspace/work/font/rpg/CinzelDecorative-Bold.ttf")
F_CINZEL = _font_path(HERE / "fonts/Cinzel[wght].ttf",
                      "/workspace/work/font/rpg/Cinzel[wght].ttf")


def s(v):
    return int(round(v * S))


def hexc(h, a=255):
    return U.hexc(h, a)


def font(path, size, weight=None):
    f = U.font(path, int(size))
    if weight is not None:
        try:
            f.set_variation_by_axes([weight])
        except Exception:
            pass
    return f


# ---------------------------------------------------------------- panel body
def alpha_of(t):
    stops = [(0.0, 66), (0.18, 74), (0.52, 86), (0.82, 96), (1.0, 104)]
    a = stops[0][1]
    for i in range(len(stops) - 1):
        p0, a0 = stops[i]
        p1, a1 = stops[i + 1]
        if p0 <= t <= p1:
            k = (t - p0) / max(1e-6, p1 - p0)
            a = a0 + (a1 - a0) * k
            break
    return int(round(a))


def build_panel():
    img = Image.new("RGBA", (W, H), (0, 0, 0, 0))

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

    a = Image.new("L", (1, H))
    ap = a.load()
    for y in range(H):
        ap[0, y] = alpha_of(y / (H - 1))
    a = a.resize((s(PANEL_R), H)).filter(ImageFilter.GaussianBlur(1))
    body.putalpha(a)
    img.alpha_composite(body, (0, 0))

    brush = Image.new("RGBA", (s(PANEL_R), H), (0, 0, 0, 0))
    bd = ImageDraw.Draw(brush)
    random.seed(1414)
    y = 0
    while y < H:
        y += random.randint(1, 3)
        al = random.randint(3, 9)
        tone = 255 if random.random() < 0.45 else 0
        bd.line([(0, y), (s(PANEL_R), y)], fill=(tone, tone, tone, al))
    brush.putalpha(ImageChops.multiply(brush.split()[-1], a.point(lambda v: int(v * 0.9))))
    img.alpha_composite(brush, (0, 0))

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
        al = int(15 * (1 - t) ** 2)
        for xx in range(0, s(PANEL_R)):
            tp[xx, yy] = (255, 238, 206, al)
    img.alpha_composite(topfade, (0, 0))

    SW = s(96)
    inner_sh = Image.new("RGBA", (SW, H), (0, 0, 0, 0))
    idd = ImageDraw.Draw(inner_sh)
    for i in range(SW):
        t = i / SW
        idd.line([(i, 0), (i, H)], fill=(8, 5, 2, int(78 * t ** 2.2)))
    img.alpha_composite(inner_sh, (s(EDGE_X) - SW, 0))

    img.alpha_composite(Image.new("RGBA", (s(3), H), (255, 226, 170, 30)), (0, 0))
    img.alpha_composite(Image.new("RGBA", (s(PANEL_R), s(1)), (232, 198, 146, 60)), (0, 0))
    img.alpha_composite(Image.new("RGBA", (s(PANEL_R), s(1)), (232, 198, 146, 40)), (0, H - s(1)))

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
            k = 1 - abs((x + 0.5) / s(EDGE_W) - 0.42) * 1.35
            k = max(0.0, min(1.0, k))
            ep[x, y] = U.mix((c[0] * 0.62, c[1] * 0.62, c[2] * 0.62, 255), c + (255,), k)
    img.alpha_composite(edge, (s(EDGE_X), 0))

    bloom = Image.new("RGBA", (s(70), H), (0, 0, 0, 0))
    bdd = ImageDraw.Draw(bloom)
    for i in range(s(70)):
        al = int(46 * (1 - i / s(70)) ** 2.1)
        bdd.line([(i, 0), (i, H)], fill=(255, 196, 112, al))
    bloom = bloom.filter(ImageFilter.GaussianBlur(s(4)))
    img.alpha_composite(bloom, (s(EDGE_X + EDGE_W), 0))

    shd = Image.new("RGBA", (s(58), H), (0, 0, 0, 0))
    shp = shd.load()
    for i in range(s(58)):
        al = int(42 * (1 - i / s(58)) ** 1.7)
        for y in range(H):
            shp[i, y] = (6, 4, 2, al)
    img.alpha_composite(shd, (s(EDGE_X + EDGE_W + 10), 0))

    return img


# ---------------------------------------------------------------- gold text
GOLD = [(0.00, (255, 252, 235)), (0.10, (255, 240, 190)), (0.28, (255, 214, 126)),
        (0.46, (247, 186, 82)), (0.62, (226, 150, 44)), (0.78, (176, 104, 22)),
        (0.90, (120, 66, 10)), (1.00, (222, 168, 86))]


def gold_gradient(size, stops=GOLD, noise=0.0):
    w, h = size
    img = Image.new("RGBA", (1, h))
    px = img.load()
    for y in range(h):
        t = y / max(1, h - 1)
        c = stops[0][1]
        for i in range(len(stops) - 1):
            p0, c0 = stops[i]
            p1, c1 = stops[i + 1]
            if p0 <= t <= p1:
                k = (t - p0) / max(1e-6, p1 - p0)
                c = U.mix(c0 + (255,), c1 + (255,), k)[:3]
                break
        px[0, y] = c + (255,)
    return img.resize((w, h), Image.BILINEAR)


def leaf_texture(size, seed=7):
    """금박의 미세한 결 (가로로 흐르는 명암)."""
    w, h = size
    small = Image.new("L", (max(8, w // 30), max(8, h // 30)))
    px = small.load()
    rnd = random.Random(seed)
    for y in range(small.height):
        row = rnd.randint(-1, 1)
        for x in range(small.width):
            v = 168 + row * 12 + rnd.randint(-9, 9)
            px[x, y] = max(0, min(255, v))
    return small.resize((w, h), Image.BICUBIC).filter(ImageFilter.GaussianBlur(max(1, h // 110)))


def text_mask(text, path, size, weight=None, ss=2, spacing=0, stroke=0):
    """텍스트 실루엣(L). ss배 폰트로 그린 뒤 줄여서 가장자리를 부드럽게.

    size/spacing 은 1배(텍스처) 픽셀 기준.
    """
    f1 = font(path, size, weight)
    f2 = font(path, int(round(size * ss)), weight)
    pad = int((stroke + 8) * ss)
    if spacing == 0:
        box = f2.getbbox(text, stroke_width=stroke * ss)
        big = Image.new("L", (box[2] - box[0] + pad * 2, box[3] - box[1] + pad * 2), 0)
        bd = ImageDraw.Draw(big)
        bd.text((pad - box[0], pad - box[1]), text, font=f2, fill=255,
                stroke_width=stroke * ss, stroke_fill=255)
    else:
        widths = [f2.getlength(ch) for ch in text]
        total = sum(widths) + spacing * ss * (len(text) - 1)
        asc, desc = f2.getmetrics()
        big = Image.new("L", (int(total) + pad * 2, asc + desc + pad * 2), 0)
        bd = ImageDraw.Draw(big)
        x = float(pad)
        for ch, wdt in zip(text, widths):
            bd.text((x, pad), ch, font=f2, fill=255,
                    stroke_width=stroke * ss, stroke_fill=255)
            x += wdt + spacing * ss
    bb = big.getbbox()
    big = big.crop(bb) if bb else big
    return big.resize((max(1, round(big.width / ss)), max(1, round(big.height / ss))), Image.LANCZOS)


def grad_in_range(size, y0, y1, stops):
    """y0..y1 구간에 stops 그라데이션을 매핑한 캔버스 (바깥은 끝 색으로 연장)."""
    w, h = size
    out = Image.new("RGBA", (w, h))
    px = out.load()
    span = max(1.0, float(y1 - y0))
    for y in range(h):
        t = min(1.0, max(0.0, (y - y0) / span))
        c = stops[0][1]
        for i in range(len(stops) - 1):
            p0, c0 = stops[i]
            p1, c1 = stops[i + 1]
            if p0 <= t <= p1:
                k = (t - p0) / max(1e-6, p1 - p0)
                c = U.mix(c0 + (255,), c1 + (255,), k)[:3]
                break
        for x in range(w):
            px[x, y] = c + (255,)
    return out


def gold_text(mask, glow=(255, 188, 96), glow_r=9, glow_a=105,
              outline_w=2, outline_col=(26, 14, 3, 250),
              bevel=2, sheen=True, leaf=True, sweep=True,
              dilate=0, stops=GOLD, opacity=1.0, drop=None):
    """실루엣 → 금박 엠보싱 텍스트 레이어. (그라데이션은 글자 높이에 맞춘다)"""
    pad = int(glow_r * 2 + outline_w * 2 + bevel * 2 + 8)
    W2, H2 = mask.width + pad * 2 + dilate * 2, mask.height + pad * 2 + dilate * 2
    m = Image.new("L", (W2, H2), 0)
    m.paste(mask, (pad + dilate, pad + dilate))
    if dilate:
        m = m.filter(ImageFilter.MaxFilter(dilate * 2 + 1)).point(lambda v: 255 if v > 40 else 0)
        m = m.filter(ImageFilter.GaussianBlur(0.6))

    bb = m.getbbox()
    y0, y1 = (bb[1], bb[3]) if bb else (0, H2)

    out = Image.new("RGBA", (W2, H2), (0, 0, 0, 0))

    # ① 외곽선
    if outline_w > 0:
        rim = m.filter(ImageFilter.MaxFilter(outline_w * 2 + 1))
        dark = Image.new("RGBA", (W2, H2), outline_col)
        dark.putalpha(rim.point(lambda v: int(v * 0.97)))
        out = Image.alpha_composite(out, dark)

    # ② 금박 본체 (글자 높이 전체에 걸친 세로 그라데이션 + 미세한 결)
    body = grad_in_range((W2, H2), y0, y1, stops)
    if leaf:
        tex = leaf_texture((W2, H2))
        texed = ImageChops.multiply(
            body, Image.merge("RGBA", (tex, tex, tex, Image.new("L", (W2, H2), 255))))
        body = Image.blend(body, texed, 0.24)
    body.putalpha(m)

    if sweep:
        sw = Image.new("L", (W2, H2), 0)
        sd = ImageDraw.Draw(sw)
        band = max(40, int(W2 * 0.30))
        for i in range(band):
            xx = -int(H2 * 0.45) + i
            al = int(38 * math.sin(math.pi * i / band) ** 0.8)
            sd.line([(xx, 0), (xx + int(H2 * 0.9), H2)], fill=al, width=2)
        white = Image.new("RGBA", (W2, H2), (255, 248, 216, 255))
        white.putalpha(ImageChops.multiply(sw, m))
        body = Image.alpha_composite(body, white)

    out = Image.alpha_composite(out, body)

    # ③ 안쪽 테두리 (금과 외곽선 사이를 또렷하게)
    inner = ImageChops.subtract(m, m.filter(ImageFilter.MinFilter(5)))
    il = Image.new("RGBA", (W2, H2), (58, 32, 8, 130))
    il.putalpha(inner.point(lambda v: int(v * 0.5)))
    out = Image.alpha_composite(out, il)

    if bevel:
        # ④ 좌상단 밝은 턱 / 우하단 어두운 홈 (빛은 왼쪽 위에서)
        hi_m = ImageChops.subtract(m, ImageChops.offset(m, bevel + 1, bevel + 1))
        hi = Image.new("RGBA", (W2, H2), (255, 249, 220, 255))
        hi.putalpha(hi_m.point(lambda v: int(v * 0.72)))
        out = Image.alpha_composite(out, hi)

        lo_m = ImageChops.subtract(m, ImageChops.offset(m, -(bevel + 1), -(bevel + 1)))
        lo = Image.new("RGBA", (W2, H2), (66, 36, 6, 200))
        lo.putalpha(lo_m.point(lambda v: int(v * 0.78)))
        out = Image.alpha_composite(out, lo)

    if sheen:
        # ⑤ 윗부분만 살짝 밝게 (판금이 볼록한 느낌)
        grad = grad_in_range((W2, H2), y0, y1,
                             [(0.0, (255, 252, 238)), (0.26, (255, 240, 205)),
                              (0.5, (255, 240, 205)), (1.0, (255, 235, 190))])
        gm = ImageChops.multiply(
            grad_in_range((W2, H2), y0, y1,
                          [(0.0, (255, 255, 255)), (0.34, (0, 0, 0)), (1.0, (0, 0, 0))]).split()[-1], m)
        g = Image.new("RGBA", (W2, H2), (255, 243, 210, 255))
        g.putalpha(gm.point(lambda v: int(v * 0.22)))
        out = Image.alpha_composite(out, g)

    if drop:
        dx, dy, blur_r, drop_a = drop
        sh = Image.new("RGBA", (W2, H2), (0, 0, 0, 0))
        sh.putalpha(m.filter(ImageFilter.GaussianBlur(blur_r)).point(lambda v: int(v * drop_a / 255)))
        base_sh = Image.new("RGBA", (W2, H2), (0, 0, 0, 0))
        base_sh.alpha_composite(sh, (dx, dy))
        out = Image.alpha_composite(base_sh, out)

    if glow:
        g = Image.new("RGBA", (W2, H2), glow + (255,))
        g.putalpha(m.filter(ImageFilter.GaussianBlur(glow_r)).point(
            lambda v: int(v * glow_a / 255)))
        out = Image.alpha_composite(g, out)

    if opacity < 1.0:
        out.putalpha(out.split()[-1].point(lambda v: int(v * opacity)))
    return out, pad


def place_center(img, layer, pad, cx, cy):
    bb = layer.split()[-1].getbbox()
    if bb is None:
        return
    x = cx - (bb[0] + bb[2]) / 2
    y = cy - (bb[1] + bb[3]) / 2
    img.alpha_composite(layer, (int(round(x)), int(round(y))))


# ---------------------------------------------------------------- filigree
def bez(p0, p1, p2, p3, n=40):
    pts = []
    for i in range(n + 1):
        t = i / n
        u = 1 - t
        x = u ** 3 * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t ** 3 * p3[0]
        y = u ** 3 * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t ** 3 * p3[1]
        pts.append((x, y))
    return pts


def brass_layer(mask, stops=None, glow_r=4, glow_a=55, hi=True):
    """L 마스크 → 황동색 장식 레이어 (가는 선은 밝게)."""
    stops = stops or [(0.0, (255, 244, 208)), (0.35, (238, 205, 146)),
                      (0.7, (196, 150, 84)), (1.0, (150, 106, 48))]
    bb = mask.getbbox()
    if bb is None:
        return None
    pad = glow_r * 3 + 4
    m = Image.new("L", (mask.width + pad * 2, mask.height + pad * 2), 0)
    m.paste(mask, (pad, pad))
    grad = gold_gradient(m.size, [(p, c + (255,)) for p, c in stops])
    layer = grad.copy()
    layer.putalpha(m)
    if hi:
        up = ImageChops.subtract(m, ImageChops.offset(m, 0, 1))
        hl = Image.new("RGBA", m.size, (255, 250, 228, 150))
        hl.putalpha(up)
        layer = Image.alpha_composite(layer, hl)
    if glow_r:
        g = Image.new("RGBA", m.size, (255, 196, 110, 255))
        g.putalpha(m.filter(ImageFilter.GaussianBlur(glow_r)).point(lambda v: int(v * glow_a / 255)))
        layer = Image.alpha_composite(g, layer)
    return layer, pad


class Flourish:
    """대칭 필리그리 장식 한 벌 — 4배 슈퍼샘플 마스크에 그린다."""

    SS = 4

    def __init__(self, width, height):
        self.w, self.h = width, height
        self.m = Image.new("L", (width * self.SS, height * self.SS), 0)
        self.d = ImageDraw.Draw(self.m)

    def P(self, x, y):
        return (x * self.SS, y * self.SS)

    def line(self, pts, width=1.0, taper=None):
        """폴리라인. taper=(시작폭 비율, 끝폭 비율)"""
        pp = [self.P(x, y) for x, y in pts]
        n = len(pp)
        for i in range(n - 1):
            t = i / max(1, n - 2)
            k = 1.0
            if taper:
                k = taper[0] + (taper[1] - taper[0]) * t
            wpx = max(1, int(round(width * k * self.SS)))
            self.d.line([pp[i], pp[i + 1]], fill=255, width=wpx)
            r = wpx / 2
            self.d.ellipse([pp[i][0] - r, pp[i][1] - r, pp[i][0] + r, pp[i][1] + r], fill=255)

    def curled_wing(self, cx, cy, span, rise=6, curl=5, drop=3, width=1.0):
        """중심에서 바깥으로 뻗어 끝이 위로 말리는 날개 — 좌우 대칭."""
        for sgn in (-1, 1):
            x0 = cx
            pts = bez((x0, cy),
                      (x0 + sgn * span * 0.42, cy - drop),
                      (x0 + sgn * span * 0.80, cy - drop * 0.2),
                      (x0 + sgn * span, cy - rise), 56)
            # 끝 말림
            tip = pts[-1]
            curl_pts = bez((tip[0], tip[1]),
                           (tip[0] + sgn * curl * 1.4, tip[1] - curl * 1.1),
                           (tip[0] + sgn * curl * 0.15, tip[1] - curl * 2.0),
                           (tip[0] - sgn * curl * 0.85, tip[1] - curl * 1.25), 34)
            self.line(pts + curl_pts[1:], width=width, taper=(1.0, 0.55))

    def scroll(self, x, y, r, width=1.0, sgn=1):
        """작은 스크롤(나선) 장식."""
        pts = []
        for i in range(70):
            t = i / 69
            ang = sgn * (t * math.pi * 1.75)
            rr = r * (1 - 0.72 * t)
            pts.append((x + sgn * r + math.cos(ang) * rr * sgn, y + math.sin(ang) * rr))
        self.line(pts, width=width, taper=(1.15, 0.5))

    def diamond(self, cx, cy, rx, ry=None, fill=True, outline=1.0):
        ry = rx if ry is None else ry
        pts = [self.P(cx, cy - ry), self.P(cx + rx, cy), self.P(cx, cy + ry), self.P(cx - rx, cy)]
        if fill:
            self.d.polygon(pts, fill=255)
        if outline:
            self.d.line(pts + [pts[0]], fill=255, width=max(1, int(outline * self.SS)))

    def dot(self, cx, cy, r):
        p = self.P(cx, cy)
        r *= self.SS
        self.d.ellipse([p[0] - r, p[1] - r, p[0] + r, p[1] + r], fill=255)

    def finish(self):
        return self.m.resize((self.w, self.h), Image.LANCZOS)


# ---------------------------------------------------------------- header
def build_header(img):
    cx = s(215)  # 패널 가운데 (텍스처 좌표)

    def paste_orn(layer, center_y):
        bb = layer.split()[-1].getbbox()
        img.alpha_composite(layer, (int(cx - (bb[0] + bb[2]) / 2),
                                   int(center_y - (bb[1] + bb[3]) / 2)))

    def winged(y, span=176, drop_r=8.6, dw=9.0, dh=12.0, beads=True, width=2.0):
        """수평 황동선 + 끝 나선 + 가운데 다이아몬드 (좌우 대칭)."""
        f = Flourish(2 * span + 60, 76)
        cxm = span + 30
        ymid = 40
        for sgn in (-1, 1):
            f.line([(cxm + sgn * 16, ymid), (cxm + sgn * (span * 0.50), ymid),
                    (cxm + sgn * (span * 0.82), ymid), (cxm + sgn * (span - 4), ymid - 3)],
                   width=width, taper=(1.3, 0.55))
            pts = []
            for i in range(60):
                t = i / 59
                ang = sgn * (1.9 * math.pi * t) + (0 if sgn > 0 else math.pi)
                rr = drop_r * (1 - 0.75 * t)
                pts.append((cxm + sgn * (span - 4) + math.cos(ang) * rr * 0.9 - sgn * 2,
                            ymid - 3 + math.sin(ang) * rr))
            f.line(pts, width=max(1.2, width * 0.8), taper=(1.0, 0.45))
            if beads:
                f.dot(cxm + sgn * (span * 0.62), ymid, 1.9)
        f.diamond(cxm, ymid, dw, dh)
        f.diamond(cxm, ymid, dw * 0.38, dh * 0.40)
        f.dot(cxm, ymid - dh - 13, 2.1)
        f.dot(cxm, ymid + dh + 13, 2.1)
        lay = brass_layer(f.finish(), glow_r=4, glow_a=62)
        if lay:
            layer, pad = lay
            paste_orn(layer, y)

    # ① 위 장식
    winged(s(42))

    # ② 타이틀 (금박 엠보싱)
    target = s(350)
    size = 130
    sp_title = 0
    while size > 20:
        f_probe = font(F_DECO_BOLD, size)
        if f_probe.getlength("RAKS CREATE") + sp_title * (len("RAKS CREATE") - 1) <= target:
            break
        size -= 2
    m = text_mask("RAKS CREATE", F_DECO_BOLD, size, ss=2, spacing=sp_title)
    layer, pad = gold_text(m, glow=(255, 176, 78), glow_r=s(6), glow_a=96,
                           outline_w=max(2, s(0.9)), bevel=max(2, s(0.9)),
                           dilate=2, leaf=False, stops=GOLD,
                           drop=(0, s(1.2), s(2), 110))
    place_center(img, layer, pad, cx=cx, cy=s(103))

    # ③ 가운데 장식 (조금 작게)
    winged(s(156), span=150, dw=7.4, dh=9.8, beads=False, width=1.7)

    # ④ 서브타이틀
    ssize = s(14.4)
    fnt_s = font(F_CINZEL, ssize, weight=620)
    sub = "STEAMPUNK SERVER"
    base = sum(fnt_s.getlength(c) for c in sub)
    gap = (s(238) - base) / max(1, len(sub) - 1)
    m = text_mask(sub, F_CINZEL, ssize, weight=620, ss=2, spacing=max(s(1.2), gap))
    layer, pad = gold_text(m, glow_r=s(5), glow_a=84, outline_w=1,
                           bevel=1, sheen=False, leaf=False, sweep=False,
                           stops=[(0.0, (255, 247, 218)), (0.42, (243, 219, 170)),
                                  (1.0, (198, 155, 96))])
    place_center(img, layer, pad, cx=cx, cy=s(196))

    # ⑤ 아래 장식 (두 줄 + 가운데 다이아몬드)
    f3 = Flourish(520, 44)
    f3.line([(46, 22), (222, 22)], width=1.6, taper=(0.12, 1.0))
    f3.line([(298, 22), (474, 22)], width=1.6, taper=(1.0, 0.12))
    f3.scroll(46, 22, 7.0, width=1.5, sgn=-1)
    f3.scroll(474, 22, 7.0, width=1.5, sgn=1)
    f3.diamond(260, 22, 7.6, 10.2)
    f3.diamond(260, 22, 3.0, 4.2)
    lay = brass_layer(f3.finish(), glow_r=3, glow_a=52)
    if lay:
        layer, pad = lay
        paste_orn(layer, s(230))

    # ⑥ MENU
    LX = s(34)
    RX = s(PANEL_R - 26)
    menu_y = s(300)
    fnt_m = font(F_CINZEL, s(11.4), weight=600)
    mt = text_mask("MENU", F_CINZEL, s(11.4), weight=600, ss=2, spacing=s(4.0))
    ml, mp = gold_text(mt, glow=None, outline_w=1, bevel=1, sheen=False, leaf=False,
                       sweep=False, stops=[(0.0, (236, 214, 176)), (1.0, (178, 148, 106))],
                       opacity=1.0)
    bb = ml.split()[-1].getbbox()
    img.alpha_composite(ml, (int(LX + 2 - bb[0]), int(menu_y - bb[1])))
    x0 = LX + s(10) + (bb[2] - bb[0])
    f4 = Flourish(int(RX - x0), 12)
    f4.line([(2, 6), (f4.w - 10, 6)], width=1.3, taper=(0.25, 1.0))
    f4.diamond(f4.w - 10, 6, 3.2, 4.4)
    lay = brass_layer(f4.finish(), glow_r=2, glow_a=40)
    if lay:
        layer, pad = lay
        b = layer.split()[-1].getbbox()
        img.alpha_composite(layer, (int(x0 - b[0]), int(menu_y + s(11) - 6 - b[1])))

    # ⑦ 푸터
    fdiv_y = s(946)
    fdiv = Image.new("RGBA", (RX - LX, s(1)), (0, 0, 0, 0))
    fd = ImageDraw.Draw(fdiv)
    for x in range(RX - LX):
        al = int(90 * (1 - x / max(1, RX - LX)) ** 0.8)
        fd.line([(x, 0), (x, 1)], fill=(228, 194, 140, al))
    img.alpha_composite(fdiv, (LX, fdiv_y))

    m = text_mask("RAKS CREATE", F_CINZEL, s(10.2), weight=600, ss=2, spacing=s(3.0))
    layer, pad = gold_text(m, glow=None, outline_w=0, bevel=0, sheen=False, leaf=False,
                           sweep=False, stops=[(0.0, (226, 200, 158)), (1.0, (186, 158, 116))])
    bb = layer.split()[-1].getbbox()
    img.alpha_composite(layer, (int(LX + 2 - bb[0]), int(s(962) - bb[1])))

    fnt_f2 = font(U.F_PRET, s(11))
    t = U.text_img("Minecraft 1.21.1 · NeoForge", fnt_f2, (186, 162, 126, 170))
    bb = t.split()[-1].getbbox()
    img.alpha_composite(t, (int(LX + 2 - bb[0]), int(s(988) - bb[1])))


def header_scrim(img):
    """헤더 뒤에만 아주 옅은 어둠을 깔아 금장 글자가 배경에 묻히지 않게 한다."""
    h = s(300)
    band = Image.new("L", (1, h))
    px = band.load()
    for y in range(h):
        t = y / (h - 1)
        px[0, y] = int(62 * (1 - t) ** 1.8)
    band = band.resize((s(PANEL_R), h), Image.BILINEAR)
    dark = Image.new("RGBA", (s(PANEL_R), h), (10, 6, 2, 255))
    dark.putalpha(band)
    img.alpha_composite(dark, (0, 0))


def main():
    img = build_panel()
    header_scrim(img)
    build_header(img)
    img.save(OUT)
    print("saved", OUT, img.size)


if __name__ == "__main__":
    main()
