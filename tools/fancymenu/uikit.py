"""Small drawing kit for the Raks Create main-menu mockups (PIL only)."""
import math
import random

from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageFont

import pathlib as _pl
_HERE = _pl.Path(__file__).resolve().parent


def _find(name, *candidates):
    for c in candidates:
        if _pl.Path(c).is_file():
            return c
    raise FileNotFoundError(name)


F_BOLD = _find("maplestory.ttf", str(_HERE / "fonts/maplestory.ttf"),
               "/workspace/work/font/maplestory.ttf")
F_LIGHT = _find("maplestory_light.ttf", str(_HERE / "fonts/maplestory_light.ttf"),
                "/workspace/tmp/maplestory_light.ttf")
F_PRET = _find("pretendard.ttf", str(_HERE / "fonts/pretendard.ttf"),
               "/workspace/work/font/pretendard.ttf")

_font_cache = {}


def font(path, size):
    key = (path, size)
    if key not in _font_cache:
        _font_cache[key] = ImageFont.truetype(path, size)
    return _font_cache[key]


def hexc(s, a=255):
    s = s.lstrip("#")
    return (int(s[0:2], 16), int(s[2:4], 16), int(s[4:6], 16), a)


def mix(c1, c2, t):
    return tuple(int(round(c1[i] + (c2[i] - c1[i]) * t)) for i in range(4))


def vgrad(size, stops):
    """Vertical gradient. stops = [(pos0..1, color), ...]."""
    w, h = size
    img = Image.new("RGBA", (1, h))
    px = img.load()
    for y in range(h):
        t = y / max(1, h - 1)
        lo = stops[0]
        hi = stops[-1]
        for i in range(len(stops) - 1):
            if stops[i][0] <= t <= stops[i + 1][0]:
                lo, hi = stops[i], stops[i + 1]
                break
        span = max(1e-6, hi[0] - lo[0])
        k = min(1.0, max(0.0, (t - lo[0]) / span))
        px[0, y] = mix(lo[1], hi[1], k)
    return img.resize((w, h), Image.BILINEAR)


def rounded_mask(size, r):
    m = Image.new("L", size, 0)
    ImageDraw.Draw(m).rounded_rectangle([0, 0, size[0] - 1, size[1] - 1], radius=r, fill=255)
    return m


def alpha_mul(img, mask_factor):
    """Multiply the alpha channel by mask_factor (an 'L' image)."""
    r, g, b, a = img.split()
    a = ImageChops.multiply(a, mask_factor)
    return Image.merge("RGBA", (r, g, b, a))


def blur(img, radius):
    return img.filter(ImageFilter.GaussianBlur(radius))


def gear_points(cx, cy, r, teeth, tooth_h, tip_frac=0.30, base_frac=0.54, phase=0.0):
    pts = []
    step = 2 * math.pi / teeth
    for i in range(teeth):
        a = i * step + phase
        for ang, rad in (
            (a - base_frac * step / 2, r),
            (a - tip_frac * step / 2, r + tooth_h),
            (a + tip_frac * step / 2, r + tooth_h),
            (a + base_frac * step / 2, r),
        ):
            pts.append((cx + math.cos(ang) * rad, cy + math.sin(ang) * rad))
    return pts


def gear_layer(size, cx, cy, r, teeth, tooth_h, hole_r, stops, outline=None, outline_w=0,
               spokes=0, spoke_w=0, ss=2, opacity=255):
    """Draw a gear (optionally with an inner hole/spokes) on a transparent layer."""
    w, h = size
    big = Image.new("RGBA", (w * ss, h * ss), (0, 0, 0, 0))
    d = ImageDraw.Draw(big)
    pts = gear_points(cx * ss, cy * ss, r * ss, teeth, tooth_h * ss)
    d.polygon(pts, fill=(255, 255, 255, 255))
    if outline_w:
        d.line(pts + [pts[0]], fill=(0, 0, 0, 255), width=int(outline_w * ss), joint="curve")
    mask = big.split()[-1]
    # body gradient through the mask, mapped over the gear's own height
    top = max(0, int((cy - r - tooth_h) * ss))
    bot = min(h * ss, int((cy + r + tooth_h) * ss))
    lh = max(2, bot - top)
    local = vgrad((w * ss, lh), stops)
    body_grad = Image.new("RGBA", (w * ss, h * ss), (0, 0, 0, 0))
    body_grad.paste(local, (0, top))
    body = body_grad.copy()
    body.putalpha(mask.point(lambda v: int(v * opacity / 255)))
    # hole + spokes
    hole = Image.new("L", (w * ss, h * ss), 0)
    hd = ImageDraw.Draw(hole)
    if spokes:
        step = 2 * math.pi / spokes
        for i in range(spokes):
            a = i * step
            x1 = cx * ss + math.cos(a) * hole_r * ss * 0.55
            y1 = cy * ss + math.sin(a) * hole_r * ss * 0.55
            x2 = cx * ss + math.cos(a) * (r - tooth_h * 3) * ss
            y2 = cy * ss + math.sin(a) * (r - tooth_h * 3) * ss
            hd.line([(x1, y1), (x2, y2)], fill=255, width=int(spoke_w * ss))
        inner = int(hole_r * ss * 0.62)
        hd.ellipse([cx * ss - inner, cy * ss - inner, cx * ss + inner, cy * ss + inner], fill=0)
        # only cut inside the gear body
        hole = ImageChops.multiply(hole, big.split()[-1])
    a = body.split()[-1]
    body.putalpha(ImageChops.subtract(a, hole))
    a = body.split()[-1]
    if outline_w:
        rim = ImageChops.subtract(a.filter(ImageFilter.MaxFilter(int(outline_w) * 2 + 1)), a)
        dark = Image.new("RGBA", body.size, (28, 17, 6, 255))
        dark.putalpha(rim.point(lambda v: min(255, int(v * 0.9))))
        body = Image.alpha_composite(dark, body)
    body = body.resize((w, h), Image.LANCZOS)
    return body


def text_img(text, fnt, fill, stroke_w=0, stroke_fill=None, spacing=0, ss=1):
    """Render text (with optional letter spacing) tightly cropped. Returns RGBA."""
    pad = stroke_w + 6
    if spacing == 0:
        tmp = Image.new("RGBA", (10, 10))
        d = ImageDraw.Draw(tmp)
        box = d.textbbox((0, 0), text, font=fnt, stroke_width=stroke_w)
        w, h = box[2] - box[0] + pad * 2, box[3] - box[1] + pad * 2
        img = Image.new("RGBA", (w, h), (0, 0, 0, 0))
        ImageDraw.Draw(img).text((pad - box[0], pad - box[1]), text, font=fnt, fill=fill,
                                 stroke_width=stroke_w, stroke_fill=stroke_fill)
        return img
    # manual letter spacing
    widths = []
    for ch in text:
        bb = fnt.getbbox(ch)
        widths.append(fnt.getlength(ch))
    total = int(sum(widths) + spacing * (len(text) - 1))
    asc, desc = fnt.getmetrics()
    img = Image.new("RGBA", (total + pad * 2, asc + desc + pad * 2), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    x = float(pad)
    for ch, wdt in zip(text, widths):
        d.text((x, pad), ch, font=fnt, fill=fill, stroke_width=stroke_w, stroke_fill=stroke_fill)
        x += wdt + spacing
    return img.crop(img.getbbox())


def brass_text(text, fnt, stops=None, stroke_w=2, stroke_fill=(38, 23, 7, 235),
               glow=(255, 186, 92), glow_r=10, glow_a=120, spacing=0, sheen=True):
    """Metallic gradient-filled text with dark outline and soft outer glow.

    Returns (image, pad): the ink starts at (pad, pad) inside the image.
    """
    stops = stops or [(0.0, hexc("fff3cd")), (0.36, hexc("f3d391")),
                      (0.62, hexc("cf9f4e")), (1.0, hexc("8d6321"))]
    tight = text_img(text, fnt, (255, 255, 255, 255), spacing=spacing)
    pad = int(glow_r * 2.2) + 8
    base = Image.new("RGBA", (tight.width + pad * 2, tight.height + pad * 2), (0, 0, 0, 0))
    base.alpha_composite(tight, (pad, pad))
    m = base.split()[-1]
    grad = vgrad(base.size, stops)
    out = grad.copy()
    out.putalpha(m)
    # drop-in dark outline underneath
    res = Image.new("RGBA", base.size, (0, 0, 0, 0))
    rim = m.filter(ImageFilter.MaxFilter(stroke_w * 2 + 1))
    dark = Image.new("RGBA", base.size, stroke_fill)
    dark.putalpha(ImageChops.subtract(rim, m).point(lambda v: min(255, int(v * 1.0))))
    res = Image.alpha_composite(res, dark)
    res = Image.alpha_composite(res, out)
    if sheen:
        # pale top edge highlight
        up = ImageChops.offset(m, 0, -max(1, fnt.size // 18))
        inner = ImageChops.subtract(m, up)
        hi = Image.new("RGBA", base.size, (255, 250, 225, 170))
        hi.putalpha(inner)
        res = Image.alpha_composite(res, hi)
    # engraved shade at the bottom edge
    dn = ImageChops.offset(m, 0, max(1, fnt.size // 22))
    sh = Image.new("RGBA", base.size, (60, 35, 8, 90))
    sh.putalpha(ImageChops.subtract(m, dn))
    res = Image.alpha_composite(res, sh)
    if glow:
        g = Image.new("RGBA", base.size, glow + (glow_a,))
        g.putalpha(m.filter(ImageFilter.GaussianBlur(glow_r)).point(
            lambda v: int(v * glow_a / 255)))
        out2 = Image.new("RGBA", base.size, (0, 0, 0, 0))
        out2 = Image.alpha_composite(out2, g)
        out2 = Image.alpha_composite(out2, res)
        res = out2
    return res, pad


def paste(base, layer, xy, anchor="lt"):
    x, y = xy
    if anchor == "lt":
        pass
    elif anchor == "mt":
        x -= layer.width // 2
    elif anchor == "ct":
        x -= layer.width // 2
        y -= layer.height // 2
    elif anchor == "rt":
        x -= layer.width
    elif anchor == "mb":
        x -= layer.width // 2
        y -= layer.height
    elif anchor == "rb":
        x -= layer.width
        y -= layer.height
    base.alpha_composite(layer, (int(x), int(y)))


def paste_ink(base, layer, cx=None, cy=None, left=None, top=None, right=None, anchor_x=None):
    bb = layer.split()[-1].getbbox()
    if bb is None:
        return
    if left is not None:
        x = left - bb[0]
    elif right is not None:
        x = right - bb[2]
    elif cx is not None:
        x = cx - (bb[0] + bb[2]) / 2
    else:
        x = -bb[0]
    if top is not None:
        y = top - bb[1]
    elif cy is not None:
        y = cy - (bb[1] + bb[3]) / 2
    else:
        y = -bb[1]
    base.alpha_composite(layer, (int(round(x)), int(round(y))))
    return bb


def shadowed_stub():
    pass


def shadowed(layer, blur_r=8, dy=6, alpha=150):
    """Soft drop shadow behind a layer. Returns (image, pad)."""
    pad = int(blur_r * 2 + abs(dy) + 2)
    sh = Image.new("RGBA", layer.size, (0, 0, 0, 0))
    sh.putalpha(layer.split()[-1].point(lambda v: int(v * alpha / 255)))
    sh = blur(sh, blur_r)
    out = Image.new("RGBA", (layer.width + pad * 2, layer.height + pad * 2), (0, 0, 0, 0))
    out.alpha_composite(sh, (pad, pad + dy))
    out.alpha_composite(layer, (pad, pad))
    return out, pad


def panel(w, h, r, stops, border=2, border_stops=None, pad=30, sheen=True, texture=True):
    """Translucent / gradient rounded panel with a metallic hairline border."""
    cw, ch = w + pad * 2, h + pad * 2
    img = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
    m = rounded_mask((w, h), r)
    body = vgrad((w, h), stops)
    body.putalpha(m)
    if texture:
        tex = Image.new("RGBA", (w, h), (0, 0, 0, 0))
        td = ImageDraw.Draw(tex)
        rnd = random.Random(7)
        for _ in range(max(8, h // 12)):
            yy = rnd.randrange(0, h)
            td.line([(0, yy), (w, yy)], fill=(255, 240, 210, rnd.choice([5, 8, 10])), width=1)
        tex.putalpha(ImageChops.multiply(tex.split()[-1], m))
        body = Image.alpha_composite(body, tex)
    if border:
        bs = border_stops or [(0.0, hexc("ffe1a8")), (0.5, hexc("b8863c")), (1.0, hexc("6b4a1c"))]
        bg = vgrad((w, h), bs)
        bm = Image.new("L", (w, h), 0)
        bd = ImageDraw.Draw(bm)
        bd.rounded_rectangle([0, 0, w - 1, h - 1], radius=r, outline=255, width=border)
        bg.putalpha(bm)
        body = Image.alpha_composite(body, bg)
    if sheen:
        sh = Image.new("RGBA", (w, h), (255, 250, 235, 16))
        gm = vgrad((1, h), [(0.0, (255, 255, 255, 255)), (0.45, (255, 255, 255, 0)),
                            (1.0, (255, 255, 255, 0))]).resize((w, h))
        sh.putalpha(ImageChops.multiply(ImageChops.multiply(sh.split()[-1], gm.split()[-1]), m))
        body = Image.alpha_composite(body, sh)
    img.alpha_composite(body, (pad, pad))
    return img, pad


BRASS = [(0.0, hexc("fff0c9")), (0.18, hexc("f6dcab")), (0.52, hexc("d9b072")),
         (0.82, hexc("b4853f")), (1.0, hexc("8a6124"))]
BRASS_BRIGHT = [(0.0, hexc("fff7dc")), (0.16, hexc("ffe6ae")), (0.5, hexc("efc47a")),
                (0.84, hexc("c9944a")), (1.0, hexc("9d6d28"))]
def halo(w, h, r, color=(255, 190, 96), radius=16, alpha=170, pad=40):
    """Soft rounded-rectangle halo. Returns (image, pad)."""
    size = (w + pad * 2, h + pad * 2)
    m = Image.new("L", size, 0)
    ImageDraw.Draw(m).rounded_rectangle([pad, pad, pad + w, pad + h], radius=r, fill=255)
    m = m.filter(ImageFilter.GaussianBlur(radius))
    g = Image.new("RGBA", size, color + (255,))
    g.putalpha(m.point(lambda v: int(v * alpha / 255)))
    return g, pad


def glow_behind(layer, color=(255, 186, 92), radius=18, alpha=170, spread=3):
    """Warm halo made from a layer's own silhouette."""
    m = layer.split()[-1]
    m = m.filter(ImageFilter.MaxFilter(spread * 2 + 1))
    g = Image.new("RGBA", layer.size, color + (255,))
    g.putalpha(m.filter(ImageFilter.GaussianBlur(radius)).point(lambda v: int(v * alpha / 255)))
    return Image.alpha_composite(g, layer)


def button(w, h, style="brass", r=None, ss=2):
    """Return (RGBA image with padding, pad). Styles: brass, bright, bronze, ghost."""
    r = h // 2 if r is None else r
    pad = 30
    if style == "bright":
        stops = BRASS_BRIGHT
    elif style == "bronze":
        stops = [(0.0, hexc("4a3722")), (0.45, hexc("33240f")), (1.0, hexc("1d1408"))]
    elif style == "ghost":
        stops = [(0.0, (26, 20, 14, 210)), (1.0, (14, 10, 6, 225))]
    else:
        stops = BRASS
    # body
    body = vgrad((w, h), stops)
    m = rounded_mask((w, h), r)
    body.putalpha(m)
    layer = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    layer.alpha_composite(body)

    if style in ("bronze", "ghost"):
        # brushed texture for dark plates
        tex = Image.new("RGBA", (w, h), (0, 0, 0, 0))
        td = ImageDraw.Draw(tex)
        rnd = random.Random(w * 3 + h)
        for yy in range(0, h, 2):
            td.line([(0, yy), (w, yy)], fill=(255, 220, 160, rnd.choice([3, 5, 7])), width=1)
        tex.putalpha(ImageChops.multiply(tex.split()[-1], m))
        layer = Image.alpha_composite(layer, tex)

    # outer dark rim
    outline_w = max(2, h // 26)
    rim = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    rd = ImageDraw.Draw(rim)
    rd.rounded_rectangle([0, 0, w - 1, h - 1], radius=r, outline=(26, 16, 6, 220), width=outline_w)
    layer = Image.alpha_composite(layer, rim)

    # inner top highlight
    if style in ("brass", "bright"):
        hlcol = (255, 248, 220, 210)
    else:
        hlcol = (255, 216, 150, 150)
    hl = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    hd = ImageDraw.Draw(hl)
    hd.rounded_rectangle([outline_w, outline_w, w - 1 - outline_w, h - 1 - outline_w],
                         radius=max(2, r - outline_w), outline=hlcol, width=max(2, h // 40))
    fade = vgrad((1, h), [(0.0, (255, 255, 255, 255)), (0.42, (255, 255, 255, 0)),
                          (0.75, (255, 255, 255, 0)), (1.0, (255, 255, 255, 60))]).resize((w, h))
    hl.putalpha(ImageChops.multiply(hl.split()[-1], fade.split()[-1]))
    layer = Image.alpha_composite(layer, hl)

    # bottom inner shadow
    bsh = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    bd = ImageDraw.Draw(bsh)
    bd.rounded_rectangle([outline_w, h // 2, w - 1 - outline_w, h - 1 - outline_w],
                         radius=max(2, r - outline_w), fill=(40, 24, 6, 55))
    bsh.putalpha(ImageChops.multiply(bsh.split()[-1], m))
    layer = Image.alpha_composite(layer, blur(bsh, h // 14))

    # corner rivets
    rv = max(3, h // 15)
    rvimg = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    rdv = ImageDraw.Draw(rvimg)
    inset = max(outline_w + rv + 2, int(h * 0.16))
    for cx, cy in ((inset, h // 2), (w - inset, h // 2)):
        rdv.ellipse([cx - rv, cy - rv, cx + rv, cy + rv], fill=(58, 38, 14, 235))
        rdv.arc([cx - rv, cy - rv, cx + rv, cy + rv], 150, 330, fill=(255, 226, 160, 230),
                width=max(1, rv // 3))
    rvimg.putalpha(ImageChops.multiply(rvimg.split()[-1], m))
    layer = Image.alpha_composite(layer, rvimg)

    out = Image.new("RGBA", (w + pad * 2, h + pad * 2), (0, 0, 0, 0))
    sh_layer, sh_pad = shadowed(layer, blur_r=h // 8, dy=h // 9, alpha=170)
    out.alpha_composite(sh_layer, (pad - sh_pad, pad - sh_pad))
    return out, pad


def glow_dot(size, color, r):
    img = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    c = size // 2
    d.ellipse([c - r, c - r, c + r, c + r], fill=color)
    g = Image.new("RGBA", (size, size), color)
    g.putalpha(img.split()[-1].filter(ImageFilter.GaussianBlur(r * 1.2)).point(lambda v: v // 2))
    return Image.alpha_composite(g, img)


def vignette(size, strength=110, power=2.2):
    w, h = size
    small = Image.new("L", (96, 54), 0)
    px = small.load()
    for y in range(54):
        for x in range(96):
            dx = (x / 95 - 0.5) * 2
            dy = (y / 53 - 0.5) * 2
            d = min(1.6, math.hypot(dx, dy * 1.05) / 1.25)
            px[x, y] = int(strength * (d ** power))
    mask = small.resize((w, h), Image.BICUBIC).filter(ImageFilter.GaussianBlur(w // 90))
    dark = Image.new("RGBA", (w, h), (8, 5, 3, 255))
    dark.putalpha(mask)
    return dark


def load_bg(path, size):
    im = Image.open(path).convert("RGB")
    tw, th = size
    scale = max(tw / im.width, th / im.height)
    nw, nh = int(im.width * scale + 0.5), int(im.height * scale + 0.5)
    im = im.resize((nw, nh), Image.LANCZOS)
    left = (nw - tw) // 2
    top = (nh - th) // 2
    im = im.crop((left, top, left + tw, top + th))
    return im.convert("RGBA")


def side_scrim(size, side="left", reach=780, max_a=205, curve=1.6):
    w, h = size
    reach = min(reach, w)
    g = Image.new("L", (reach, 1))
    px = g.load()
    for x in range(reach):
        t = x / max(1, reach - 1)
        v = max(0.0, 1 - t) ** curve
        px[x, 0] = int(max_a * v)
    band = g.resize((reach, h))
    if side == "right":
        band = band.transpose(Image.FLIP_LEFT_RIGHT)
    full = Image.new("L", (w, h), 0)
    if side == "left":
        full.paste(band, (0, 0))
    else:
        full.paste(band, (w - reach, 0))
    dark = Image.new("RGBA", (w, h), (12, 8, 4, 255))
    dark.putalpha(full)
    return dark


# ---------------------------------------------------------------- metal fx --
def bevel(layer, d=4, hi=(255, 250, 232), hi_a=210, lo=(28, 16, 5), lo_a=165,
          inner_shadow=True):
    """Give a flat layer a lit top-left / shaded bottom-right metal edge."""
    m = layer.split()[-1]
    hl_m = ImageChops.subtract(m, ImageChops.offset(m, d, d))
    sh_m = ImageChops.subtract(m, ImageChops.offset(m, -d, -d))
    hi_l = Image.new("RGBA", layer.size, hi + (255,))
    hi_l.putalpha(hl_m.point(lambda v: int(v * hi_a / 255)))
    lo_l = Image.new("RGBA", layer.size, lo + (255,))
    lo_l.putalpha(sh_m.point(lambda v: int(v * lo_a / 255)))
    out = Image.alpha_composite(layer, lo_l)
    out = Image.alpha_composite(out, hi_l)
    return out


def annulus(size, cx, cy, r_out, r_in, stops, bevel_d=5, rim=(38, 22, 8, 220), rim_w=3):
    """Gold ring (annulus) with metal shading."""
    w, h = size
    m = Image.new("L", size, 0)
    d = ImageDraw.Draw(m)
    d.ellipse([cx - r_out, cy - r_out, cx + r_out, cy + r_out], fill=255)
    d.ellipse([cx - r_in, cy - r_in, cx + r_in, cy + r_in], fill=0)
    grad = vgrad((w, max(2, int(r_out * 2 + 2))), stops)
    canvas = Image.new("RGBA", size, (0, 0, 0, 0))
    canvas.paste(grad, (0, int(cy - r_out)))
    canvas.putalpha(m)
    # outer + inner dark rim
    if rim:
        dark = Image.new("RGBA", size, rim)
        em = Image.new("L", size, 0)
        ed = ImageDraw.Draw(em)
        ed.ellipse([cx - r_out, cy - r_out, cx + r_out, cy + r_out], outline=255, width=rim_w)
        ed.ellipse([cx - r_in, cy - r_in, cx + r_in, cy + r_in], outline=255, width=rim_w)
        dark.putalpha(ImageChops.multiply(em, m))
        canvas = Image.alpha_composite(dark, canvas)
    if bevel_d:
        canvas = bevel(canvas, d=bevel_d)
    return canvas


def disc_grad(size, cx, cy, r, inner, outer, rim=None, rim_w=2):
    """Radial-gradient disc (dark bronze medallion face)."""
    w, h = size
    small = 256
    g = Image.new("RGBA", (small, small), (0, 0, 0, 0))
    px = g.load()
    for y in range(small):
        for x in range(small):
            dx = (x - small / 2) / (small / 2)
            dy = (y - small / 2) / (small / 2)
            t = min(1.0, math.hypot(dx, dy))
            px[x, y] = mix(inner, outer, t ** 0.75)
    g = g.resize((int(r * 2), int(r * 2)), Image.BICUBIC)
    m = Image.new("L", g.size, 0)
    ImageDraw.Draw(m).ellipse([0, 0, g.width - 1, g.height - 1], fill=255)
    g.putalpha(m)
    layer = Image.new("RGBA", size, (0, 0, 0, 0))
    layer.alpha_composite(g, (int(cx - r), int(cy - r)))
    if rim:
        rm = Image.new("RGBA", size, (0, 0, 0, 0))
        ImageDraw.Draw(rm).ellipse([cx - r, cy - r, cx + r, cy + r], outline=rim,
                                   width=rim_w)
        layer = Image.alpha_composite(layer, rm)
    return layer


def rivets(size, cx, cy, r, count=12, dot_r=4, start=-math.pi / 2,
           col=(58, 38, 14, 235), glint=(255, 226, 160, 230)):
    layer = Image.new("RGBA", size, (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    for i in range(count):
        a = start + 2 * math.pi * i / count
        x = cx + math.cos(a) * r
        y = cy + math.sin(a) * r
        d.ellipse([x - dot_r, y - dot_r, x + dot_r, y + dot_r], fill=col)
        d.arc([x - dot_r, y - dot_r, x + dot_r, y + dot_r], 150, 330, fill=glint,
              width=max(1, dot_r // 3))
    return layer


def hstack(layers, gap):
    """Join layers side by side, cropping each to its ink, vertically centred."""
    parts = []
    for l in layers:
        bb = l.split()[-1].getbbox()
        parts.append(l.crop(bb) if bb else l)
    w = sum(p.width for p in parts) + gap * (len(parts) - 1)
    h = max(p.height for p in parts)
    out = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    x = 0
    for p in parts:
        out.alpha_composite(p, (x, (h - p.height) // 2))
        x += p.width + gap
    return out


def volume(layer, hi=(255, 250, 235), hi_a=70, lo=(18, 10, 3), lo_a=85, hx=0.34, hy=0.28):
    """Add a broad top-left specular and bottom-right shade so metal reads round."""
    w, h = layer.size
    m = layer.split()[-1]
    top = Image.new("L", (64, 64), 0)
    ImageDraw.Draw(top).ellipse([64 * hx - 30, 64 * hy - 30, 64 * hx + 30, 64 * hy + 30], fill=255)
    hb = top.filter(ImageFilter.GaussianBlur(14)).resize((w, h), Image.BILINEAR)
    bot = Image.new("L", (64, 64), 0)
    ImageDraw.Draw(bot).ellipse([64 * (1 - hx) - 30, 64 * (1 - hy) - 30,
                                 64 * (1 - hx) + 30, 64 * (1 - hy) + 30], fill=255)
    lb = bot.filter(ImageFilter.GaussianBlur(14)).resize((w, h), Image.BILINEAR)
    hi_l = Image.new("RGBA", (w, h), hi + (255,))
    hi_l.putalpha(ImageChops.multiply(hb, m).point(lambda v: int(v * hi_a / 255)))
    lo_l = Image.new("RGBA", (w, h), lo + (255,))
    lo_l.putalpha(ImageChops.multiply(lb, m).point(lambda v: int(v * lo_a / 255)))
    return Image.alpha_composite(Image.alpha_composite(layer, hi_l), lo_l)
