"""최종 미리보기 — 실제 레이아웃 파일과 실제 텍스처로 그린다.

`work/fm_sim.py` 가 FancyMenu 3.11.2 파서/플레이스홀더 규칙을 그대로 재현하므로,
여기서 나오는 좌표는 게임이 실제로 사용하는 좌표다.
"""
import os
import pathlib
import sys

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from PIL import Image

import fm_sim as SIM

PACK = str(pathlib.Path(__file__).resolve().parents[2] / "pack")
TXT = PACK + "/config/fancymenu/customization/raks_create_main_menu.txt"


def rel(path_prop):
    return os.path.join(PACK, path_prop[len("[source:local]"):].lstrip("/"))


def render(screen_w, screen_h, gui_scale, out_path, hover=None):
    _, containers = SIM.parse_layout(TXT)
    gw, gh = screen_w // gui_scale, screen_h // gui_scale
    ctx = {"guiwidth": gw, "guiheight": gh}
    px = screen_w / gw

    bg = None
    for c in containers:
        p = c["__props__"]
        if c["__type__"] == "menu_background" and p.get("background_type") == "image":
            bg = rel(p["image_path"])
    canvas = Image.open(bg).convert("RGB").resize((screen_w, screen_h), Image.LANCZOS).convert("RGBA")

    rows = []
    for c in containers:
        p = c["__props__"]
        if c["__type__"] != "element":
            continue
        kind = p.get("element_type")
        if not kind:
            continue
        x, y, w, h = SIM.element_rect(c, ctx)
        rows.append((kind, p, x, y, w, h))

    for kind, p, x, y, w, h in rows:
        if kind == "image":
            src = rel(p["source"])
        elif kind == "custom_button":
            key = "backgroundhovered" if (hover and p["instance_identifier"] == hover) else "backgroundnormal"
            src = rel(p[key])
        else:
            continue
        im = Image.open(src).convert("RGBA")
        tw, th = max(1, int(round(w * px))), max(1, int(round(h * px)))
        im = im.resize((tw, th), Image.LANCZOS)
        canvas.alpha_composite(im, (int(round(x * px)), int(round(y * px))))

    canvas.convert("RGB").save(out_path)
    return rows, ctx


OUT = str(pathlib.Path(__file__).resolve().parent / "out")
os.makedirs(OUT, exist_ok=True)

if __name__ == "__main__":
    rows, ctx = render(1920, 1080, 2, OUT + "/final_1920.png")
    print("gui", ctx)
    for kind, p, x, y, w, h in rows:
        print("  %-18s %-13s %4d %4d %4d %4d" % (p["instance_identifier"], kind, x, y, w, h))
    render(2560, 1440, 2, OUT + "/final_2560.png")
    render(1920, 1080, 2, OUT + "/final_1920_hover.png", hover="raks-btn-start")
    print("rendered")
