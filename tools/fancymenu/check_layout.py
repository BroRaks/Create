"""레이아웃 자체 점검 — FancyMenu 3.11.2 규칙(work/fm_sim.py)으로 해석해서 확인한다.

검사 항목
  1. 파일 형식(fancymenu_layout), 필수 컨테이너/키
  2. 모든 [source:local] 자산 존재 + RGBA
  3. 커스텀 버튼의 executable_action / executable_block 연결
  4. 여러 해상도·GUI 배율에서 5개 요소가 화면 안, 0보다 큰 크기
  5. advanced_* 가 기본값(-2147483648)으로 남은 요소가 없는지
"""
import os
import pathlib
import re
import sys

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from PIL import Image

import fm_sim as SIM

PACK = str(pathlib.Path(__file__).resolve().parents[2] / "pack")
TXT = PACK + "/config/fancymenu/customization/raks_create_main_menu.txt"

REQUIRED_KEYS = ["element_type", "instance_identifier", "x", "y", "width", "height",
                 "anchor_point", "stay_on_screen"]
EXPECTED_ELEMENTS = {"raks-sidebar": "image", "raks-badge": "image",
                     "raks-btn-start": "custom_button", "raks-btn-settings": "custom_button",
                     "raks-btn-quit": "custom_button"}
EXPECTED_ACTIONS = {"raks-btn-start": ("joinserver", "182.211.20.81:25565"),
                    "raks-btn-settings": ("opengui", "options_screen"),
                    "raks-btn-quit": ("quitgame", "")}

SIZES = [(1920, 1080, 2), (1920, 1080, 1), (2560, 1440, 2), (2560, 1080, 2),
         (1366, 768, 2), (3840, 2160, 3), (1280, 720, 2)]


def check_assets(props_list, allow_rgb=()):
    missing = []
    for src in props_list:
        p = os.path.join(PACK, src[len("[source:local]"):].lstrip("/"))
        if not os.path.isfile(p):
            missing.append(src)
            continue
        im = Image.open(p)
        if src in allow_rgb:
            continue
        assert im.mode == "RGBA", "%s: 알파 채널 없음 (%s)" % (src, im.mode)
    return missing


def main():
    raw = open(TXT, "rb").read()
    assert b"\r" not in raw, "CRLF 발견"
    raw.decode("utf-8")
    assert b'\\"' not in raw, "이스케이프된 따옴표 발견 — calc 안의 중첩 플레이스홀더는 raw 여야 함"

    ctype, containers = SIM.parse_layout(TXT)
    assert ctype == "fancymenu_layout", ctype

    meta = [c for c in containers if c["__type__"] == "layout-meta"][0]["__props__"]
    assert meta["identifier"] == "title_screen"
    assert meta["widget_identifier_revision"] == "2"

    bg = [c for c in containers if c["__type__"] == "menu_background"]
    assert len(bg) == 1 and bg[0]["__props__"]["background_type"] == "image"

    elements = {}
    for c in containers:
        if c["__type__"] == "element":
            p = c["__props__"]
            for k in REQUIRED_KEYS:
                assert k in p, "%s: %s 키 없음" % (p.get("instance_identifier"), k)
            elements[p["instance_identifier"]] = p
    assert set(elements) == set(EXPECTED_ELEMENTS), sorted(elements)
    for iid, kind in EXPECTED_ELEMENTS.items():
        assert elements[iid]["element_type"] == kind, (iid, elements[iid]["element_type"])

    # 버튼 액션 연결
    for iid, (atype, avalue) in EXPECTED_ACTIONS.items():
        blob = "\n".join("%s = %s" % (k, v) for k, v in elements[iid].items())
        m = re.search(r"\[executable_block:([^\]]+)\]\[type:generic\] = \[executables:([^\]]*)\]", blob)
        assert m, iid + ": executable_block 없음"
        block_id, ex = m.group(1), m.group(2)
        assert elements[iid]["button_element_executable_block_identifier"] == block_id
        ids = [x for x in ex.split(";") if x]
        assert len(ids) == 1, iid + ": 액션 1개여야 함"
        am = re.search(r"\[executable_action_instance:%s\]\[action_type:([a-z_]+)\] = ?(.*)"
                       % re.escape(ids[0]), blob)
        assert am, iid + ": action instance 없음"
        assert am.group(1) == atype, (iid, am.group(1), atype)
        assert am.group(2).strip() == avalue, (iid, am.group(2), avalue)

    # 바닐라 위젯 숨김
    hidden = [c["__props__"]["instance_identifier"] for c in containers
              if c["__type__"] == "vanilla_button" and c["__props__"].get("is_hidden") == "true"]
    for must in ("mc_titlescreen_singleplayer_button", "mc_titlescreen_multiplayer_button",
                 "mc_titlescreen_options_button", "mc_titlescreen_quit_button",
                 "titlescreen_mods_button", "minecraft_logo_widget", "minecraft_splash_widget"):
        assert must in hidden, must + " 숨김 항목 없음"
    print("숨긴 바닐라 위젯: %d개" % len(hidden))

    # 자산
    srcs = [elements["raks-sidebar"]["source"], elements["raks-badge"]["source"]]
    for iid in ("raks-btn-start", "raks-btn-settings", "raks-btn-quit"):
        srcs += [elements[iid]["backgroundnormal"], elements[iid]["backgroundhovered"]]
    bgpath = bg[0]["__props__"]["image_path"]
    missing = check_assets(srcs + [bgpath], allow_rgb=(bgpath,))
    assert not missing, missing
    print("자산 %d개 확인" % (len(srcs) + 1))

    # 해상도별 배치
    for sw, sh, gs in SIZES:
        ctx = {"guiwidth": sw // gs, "guiheight": sh // gs}
        print("\n%d×%d (gui scale %d) → gui %d×%d" % (sw, sh, gs, ctx["guiwidth"], ctx["guiheight"]))
        for c in containers:
            if c["__type__"] != "element":
                continue
            p = c["__props__"]
            x, y, w, h = SIM.element_rect(c, ctx)
            assert min(x, y) > -1000 and min(w, h) > 0, \
                "%s: advanced_* 해석 실패 (%d,%d,%d,%d)" % (p["instance_identifier"], x, y, w, h)
            assert x >= 0 and y >= 0, "%s: 화면 밖 (%d,%d)" % (p["instance_identifier"], x, y)
            assert x + w <= ctx["guiwidth"] + 1, "%s: 오른쪽 초과" % p["instance_identifier"]
            assert y + h <= ctx["guiheight"] + 1, "%s: 아래 초과" % p["instance_identifier"]
            print("  %-18s %-13s x=%4d y=%4d w=%4d h=%4d" %
                  (p["instance_identifier"], p["element_type"], x, y, w, h))

    print("\n모든 검사 통과")


if __name__ == "__main__":
    main()
