"""FancyMenu 3.11.2 레이아웃 생성기 — 시안 3 (버튼 3개).

디자인 좌표 1920x1080. 모든 위치/크기는 guiheight(또는 guiwidth) 비율의
calc 플레이스홀더로 들어가므로 해상도·GUI 배율이 달라도 같은 그림이 된다.
"""
import json
import os
import pathlib

TS = 1765545600000  # 2026-12-12 00:00 UTC, 고정 타임스탬프
ROOT = pathlib.Path(__file__).resolve().parents[2]
OUT_TXT = str(ROOT / "pack/config/fancymenu/customization/raks_create_main_menu.txt")

SERVER_IP = "182.211.20.81:25565"
BASE_W, BASE_H = 1920, 1080


def ph(expr, decimal=False):
    """calc 플레이스홀더 문자열 — FancyMenu 가 파일에 기록하는 그대로의 형태.

    중요: expression 안의 중첩 플레이스홀더는 **이스케이프하지 않은 raw** 로 넣는다.
    FancyMenu 의 PlaceholderValueParser 는 값을 "이스케이프 없이" 그대로 읽고,
    PlaceholderScanner 는 `{"placeholder":` 라는 글자열을 찾으므로, `\"` 로
    이스케이프하면 안쪽 guiheight/guiwidth 를 인식하지 못해 calc 가 실패하고
    advanced_* 가 기본값(Integer.MIN_VALUE)으로 남아 요소가 화면 밖으로 밀린다.
    """
    return '{"placeholder":"calc","values":{"expression":"%s","decimal":"%s"}}' % (
        expr, "true" if decimal else "false")


def g(varname):
    """exp4j 식 안에 들어가는 중첩 플레이스홀더 문자열 (raw)."""
    return '{"placeholder":"%s"}' % varname


def scaled(v, axis="h"):
    """디자인 픽셀 v 를 guiheight(또는 guiwidth) 기준 비율 식으로."""
    if v == 0:
        return "0"
    base = g("guiheight") if axis == "h" else g("guiwidth")
    return "%s/%d*%s" % (base, BASE_H if axis == "h" else BASE_W, _num(v))


def _num(v):
    s = ("%.6f" % (v / 1.0)).rstrip("0").rstrip(".")
    return s


def uid(name):
    return "%s-%d" % (name, TS)


def req_block(rid):
    return "  [loading_requirement_container_meta:%s] = [groups:][instances:]" % rid


def badge_posx():
    """guiwidth - (1920-1452)/1080*guiheight (오른쪽에서 여백 유지)."""
    return "%s-%s/%d*%s" % (g("guiwidth"), g("guiheight"), BASE_H, _num(1920 - BADGE_X))


def base_element(kind, iid, extra, posx, posy, w, h, stretch_h=False):
    rid = uid("req-" + iid)
    lines = []
    lines += extra
    lines.append("  element_type = %s" % kind)
    lines.append("  instance_identifier = %s" % iid)
    lines.append("  appearance_delay = no_delay")
    lines.append("  appearance_delay_seconds = 1.0")
    lines.append("  disappearance_delay = no_delay")
    lines.append("  fade_in_v2 = no_fading")
    lines.append("  fade_in_speed = 1.0")
    lines.append("  fade_out = no_fading")
    lines.append("  fade_out_speed = 1.0")
    lines.append("  auto_sizing = false")
    lines.append("  auto_sizing_base_screen_width = %d" % BASE_W)
    lines.append("  auto_sizing_base_screen_height = %d" % BASE_H)
    lines.append("  auto_sizing_base_gui_scale = 0")
    lines.append("  auto_sizing_base_gui_width = 0")
    lines.append("  auto_sizing_base_gui_height = 0")
    lines.append("  sticky_anchor = false")
    lines.append("  anchor_point = top-left")
    lines.append("  stretch_x = false")
    lines.append("  stretch_y = %s" % ("true" if stretch_h else "false"))
    lines.append("  base_opacity = 1.0")
    lines.append("  x = 0")
    lines.append("  y = 0")
    lines.append("  width = 100")
    if stretch_h:
        lines.append("  height = %guiheight%")
    else:
        lines.append("  height = 100")
    lines.append("  stay_on_screen = false")
    lines.append("  element_loading_requirement_container_identifier = %s" % rid)
    lines.append(req_block(rid))
    lines.append("  enable_parallax = false")
    lines.append("  invert_parallax = false")
    lines.append("  animated_offset_x = 0")
    lines.append("  animated_offset_y = 0")
    lines.append("  load_once_per_session = false")
    lines.append("  layer_hidden_in_editor = false")
    lines.append("  in_editor_color = #FFC800FF")
    lines.append("  advanced_rotation_mode = false")
    lines.append("  advanced_vertical_tilt_mode = false")
    lines.append("  advanced_horizontal_tilt_mode = false")
    lines.append("  advanced_posx = %s" % ph(posx))
    lines.append("  advanced_posy = %s" % ph(posy))
    lines.append("  advanced_width = %s" % ph(w))
    if not stretch_h:
        lines.append("  advanced_height = %s" % ph(h))
    lines.append("  rotation_degrees = 0.0")
    lines.append("  vertical_tilt_degrees = 0.0")
    lines.append("  horizontal_tilt_degrees = 0.0")
    lines.append("  parallax_intensity_v2 = 0.5")
    lines.append("  parallax_intensity_x = 0.5")
    lines.append("  parallax_intensity_y = 0.5")
    return lines


def image_element(iid, source, posx, posy, w, h, stretch_h=False):
    extra = [
        "  source = %s" % source,
        "  repeat_texture = false",
        "  nine_slice_texture = false",
        "  nine_slice_texture_border_x = 5",
        "  nine_slice_texture_border_y = 5",
        "  image_tint = #FFFFFF",
        "  restart_animated_on_menu_load = false",
    ]
    return base_element("image", iid, extra, posx, posy, w, h, stretch_h)


def button_element(iid, normal, hovered, label, action_type, action_value,
                   posx, posy, w, h):
    block_id = uid("block-" + iid)
    action_id = uid("action-" + iid)
    extra = [
        "  button_element_executable_block_identifier = %s" % block_id,
        "  [executable_action_instance:%s][action_type:%s] = %s" % (action_id, action_type, action_value),
        "  [executable_block:%s][type:generic] = [executables:%s;]" % (block_id, action_id),
        "  backgroundnormal = %s" % normal,
        "  backgroundhovered = %s" % hovered,
        "  restartbackgroundanimations = true",
        "  nine_slice_custom_background = false",
        "  nine_slice_border_x = 5",
        "  nine_slice_border_y = 5",
        "  label = " + label,
        "  navigatable = true",
        "  is_template = false",
        "  template_apply_width = false",
        "  template_apply_height = false",
        "  template_apply_posx = false",
        "  template_apply_posy = false",
        "  template_apply_opacity = false",
        "  template_apply_visibility = false",
        "  template_apply_label = false",
        "  template_share_with = buttons",
        "  nine_slice_slider_handle = false",
        "  nine_slice_slider_handle_border_x = 5",
        "  nine_slice_slider_handle_border_y = 5",
        "  underline_label_on_hover = false",
        "  transparent_background = false",
    ]
    return base_element("custom_button", iid, extra, posx, posy, w, h)


ASSETS = "[source:local]/config/fancymenu/assets/raks/"

# ---- 디자인 좌표 -------------------------------------------------------------
SIDEBAR_W = 474       # 패널 430 + 오른쪽 그림자 44
BTN_X, BTN_W, BTN_H = 34, 362, 72
BTN_Y = [384, 478, 572]
BADGE_X, BADGE_Y, BADGE_W, BADGE_H = 1452, 52, 372, 56


def vanilla(iid, hidden=True):
    rid = uid("req-" + iid)
    return [
        "  restartbackgroundanimations = true",
        "  nine_slice_custom_background = false",
        "  nine_slice_border_x = 5",
        "  nine_slice_border_y = 5",
        "  navigatable = true",
        "  is_template = false",
        "  template_apply_width = false",
        "  template_apply_height = false",
        "  template_apply_posx = false",
        "  template_apply_posy = false",
        "  template_apply_opacity = false",
        "  template_apply_visibility = false",
        "  template_apply_label = false",
        "  template_share_with = buttons",
        "  nine_slice_slider_handle = false",
        "  nine_slice_slider_handle_border_x = 5",
        "  nine_slice_slider_handle_border_y = 5",
        "  element_type = vanilla_button",
        "  instance_identifier = %s" % iid,
        "  appearance_delay = no_delay",
        "  disappearance_delay = no_delay",
        "  fade_in_v2 = no_fading",
        "  fade_out = no_fading",
        "  auto_sizing = false",
        "  auto_sizing_base_screen_width = %d" % BASE_W,
        "  auto_sizing_base_screen_height = %d" % BASE_H,
        "  auto_sizing_base_gui_scale = 0",
        "  auto_sizing_base_gui_width = 0",
        "  auto_sizing_base_gui_height = 0",
        "  sticky_anchor = false",
        "  anchor_point = vanilla",
        "  x = 0",
        "  y = 0",
        "  width = 0",
        "  height = 0",
        "  stay_on_screen = true",
        "  element_loading_requirement_container_identifier = %s" % rid,
        req_block(rid),
        "  enable_parallax = false",
        "  invert_parallax = false",
        "  animated_offset_x = 0",
        "  animated_offset_y = 0",
        "  load_once_per_session = false",
        "  layer_hidden_in_editor = false",
        "  rotation_degrees = 0.0",
        "  advanced_rotation_mode = false",
        "  vertical_tilt_degrees = 0.0",
        "  advanced_vertical_tilt_mode = false",
        "  horizontal_tilt_degrees = 0.0",
        "  advanced_horizontal_tilt_mode = false",
        "  is_hidden = %s" % ("true" if hidden else "false"),
        "  automated_button_clicks = 0",
        "  parallax_intensity_x = 0.5",
        "  parallax_intensity_y = 0.5",
    ]


VANILLA_HIDE = [
    "mc_titlescreen_singleplayer_button",
    "mc_titlescreen_multiplayer_button",
    "mc_titlescreen_options_button",
    "mc_titlescreen_quit_button",
    "titlescreen_mods_button",
    "mc_titlescreen_language_button",
    "mc_titlescreen_accessibility_button",
    "mc_titlescreen_realms_button",
    "minecraft_logo_widget",
    "minecraft_splash_widget",
    "minecraft_branding_widget",
    "minecraft_realms_notification_icons_widget",
]


def build():
    out = []
    add = out.append
    add("type = fancymenu_layout")
    add("")
    add("layout-meta {")
    add("  identifier = title_screen")
    add("  render_custom_elements_behind_vanilla = false")
    add("  last_edited_time = %d" % TS)
    add("  is_enabled = true")
    add("  widget_identifier_revision = 2")
    add("  randommode = false")
    add("  randomgroup = 1")
    add("  randomonlyfirsttime = false")
    add("  layout_index = 0")
    add(req_block(uid("req-layout")))
    add("}")
    add("")

    # 배경
    add("menu_background {")
    add("  instance_identifier = %s" % uid("bg-main"))
    add("  background_type = image")
    add("  show_background = true")
    add("  image_path = %sbg_train_village.png" % ASSETS)
    add("  slide = false")
    add("  repeat_texture = false")
    add("  parallax = false")
    add("  parallax_intensity_x = 0.02")
    add("  parallax_intensity_y = 0.02")
    add("  invert_parallax = false")
    add("  restart_animated_on_menu_load = false")
    add("}")
    add("")

    add("customization {")
    add("  action = backgroundoptions")
    add("  keepaspectratio = false")
    add("}")
    add("")
    add("scroll_list_customization {")
    add("  preserve_scroll_list_header_footer_aspect_ratio = true")
    add("  render_scroll_list_header_shadow = true")
    add("  render_scroll_list_footer_shadow = true")
    add("  show_scroll_list_header_footer_preview_in_editor = false")
    add("  repeat_scroll_list_header_texture = false")
    add("  repeat_scroll_list_footer_texture = false")
    add("  show_screen_background_overlay_on_custom_background = false")
    add("  apply_vanilla_background_blur = false")
    add("}")
    add("")
    add("layout_action_executable_blocks {")
    add("}")
    add("")

    # 사이드바
    add("element {")
    out.extend(image_element("raks-sidebar", ASSETS + "sidebar_bronze.png",
                             "0", "0", scaled(SIDEBAR_W), "0", stretch_h=True))
    add("}")
    add("")

    # 게임 시작
    add("element {")
    out.extend(button_element("raks-btn-start",
                              ASSETS + "btn_start_normal.png",
                              ASSETS + "btn_start_hover.png",
                              "", "joinserver", SERVER_IP,
                              scaled(BTN_X), scaled(BTN_Y[0]),
                              scaled(BTN_W), scaled(BTN_H)))
    add("}")
    add("")

    # 설정
    add("element {")
    out.extend(button_element("raks-btn-settings",
                              ASSETS + "btn_settings_normal.png",
                              ASSETS + "btn_settings_hover.png",
                              "", "opengui", "options_screen",
                              scaled(BTN_X), scaled(BTN_Y[1]),
                              scaled(BTN_W), scaled(BTN_H)))
    add("}")
    add("")

    # 게임 종료
    add("element {")
    out.extend(button_element("raks-btn-quit",
                              ASSETS + "btn_quit_normal.png",
                              ASSETS + "btn_quit_hover.png",
                              "", "quitgame", "",
                              scaled(BTN_X), scaled(BTN_Y[2]),
                              scaled(BTN_W), scaled(BTN_H)))
    add("}")
    add("")

    # 서버 배지
    add("element {")
    out.extend(image_element("raks-badge", ASSETS + "badge_server.png",
                             badge_posx(),
                             scaled(BADGE_Y), scaled(BADGE_W), scaled(BADGE_H)))
    add("}")
    add("")

    # 바닐라 버튼 숨김
    for vid in VANILLA_HIDE:
        add("vanilla_button {")
        out.extend(vanilla(vid, True))
        add("}")
        add("")

    return "\n".join(out) + "\n"


if __name__ == "__main__":
    txt = build()
    with open(OUT_TXT, "w", encoding="utf-8") as f:
        f.write(txt)
    print("wrote", OUT_TXT, len(txt.splitlines()), "lines")
