// kubejs/client_scripts/RRPG_Map_Client_v1.js
// 🗺️ RRPG 시작의 섬 모험 지도 — 인벤토리 통합 UI(512×302 + 왼쪽 7탭 독) 안의 고퀄 지도 (v1 · 2026-12-20 v7 4구역: 초원·숲·어두운 숲·늪지 + 늪지 보스 텔포진)
// 필요: kubejs/startup_scripts/RRPG_World_Shared_v1.js + 서버 RRPG_Portal_Server_v1.js · RRPG_Server_v1.js
//
// ── 무엇을 하나 ────────────────────────────────────────────────────
//   · 전체 화면 지도를 없애고, 메뉴 · 생활 화면과 같은 다크 베이지 & 세이지 올리브 카드 프레임(창 512×302 +
//     왼쪽 7탭 독 · '메뉴' 탭 활성 · MenuCore.dockTabRects) 안에서 지도가 열린다.
//   · 지도 그림은 실제 시작 섬 지형을 1:1 로 구운 PNG 텍스처(starter_map.png · 1024×1024 · 월드 [-640,640])를
//     g.blit 으로 표시한다 — 해안선·수심·모래·바이옴 색(벚꽃·가을 숲·이끼·호박 늪·고원)·길·연못·개울·다리·광장·관문·폐허까지.
//   · 마커(마을 · 사냥터 · 포탈) + 이름 라벨 + KubejsRPG 스타일 클릭 팝업(취소 · 정보 · 길 안내 · 이동)
//     미방문 사냥터는 "한 번 가 본 뒤부터 이동할 수 있습니다" 안내 + [이동] 잠금.
//     마을(모험가 광장) · 모험가 포탈 · 한 번 방문한 장소는 바로 이동할 수 있다(서버 rrpg:map_act warp).
//   · 부드러운 휠 줌(0.6x~4.0x · 커서 기준 앵커 · 상단 −/%/＋ 칩) · 드래그 이동 · 빈 곳 더블클릭/`R`/0: 처음 배율로 리셋 ·
//     마커 더블클릭: 바로 이동 · ESC 닫기 · 3D 위치 핑(RRPG_NavPing_Client_v1)과 st.nav 공유.
//   · 구역 호버: 마우스를 구역 위(또는 그 구역 마커·이름 라벨·상단 구역 칩)에 올리면 그 구역 경계(ZONE_RINGS — 실제
//     starterZoneOf 경계 그대로)가 약한 반투명 채움 + 흰/은빛 외곽선으로 밝아지고 `구역 이름 · 적정 레벨 Lv X~Y` 툴팁이 뜬다.
//   · 여는 법: /대륙지도 · /RRPG지도 · /지도(대륙지도 별칭) · 메뉴의 지도 카드 · 각 화면의 지도 버튼(RRPGWorld.cli.open)
//
// ── 그리기 규칙 ────────────────────────────────────────────────────
//   · 텍스처: life_parchment(frame·widgets·icons) + rrpg_map(starter_map · marker_*.png). 없으면 fill 폴백.
//   · Rhino: var 만 · 화살표 함수/템플릿/구조분해 금지 · 8자리 색은 |0 · drawString 시그니처 명시.
(function () {
  'use strict'
  var W = (typeof global !== 'undefined' && global && global.RRPGWorld) ? global.RRPGWorld : null
  if (!W) {
    console.error('[시작지도] kubejs/startup_scripts/RRPG_World_Shared_v1.js 가 없습니다. 파일을 넣고 게임을 "재시작"하세요.')
    return
  }
  var logTag = '[시작지도] '
  var MCORE = (typeof global !== 'undefined' && global && global.MenuCore) ? global.MenuCore : null

  var McMinecraft = Java.loadClass('net.minecraft.client.Minecraft')
  var mc = McMinecraft.getInstance()
  var McScreen = null
  try { McScreen = Java.loadClass('net.minecraft.client.gui.screens.Screen') } catch (e0) { McScreen = null }
  if (!McScreen) { console.error(logTag + 'Screen 클래스를 읽지 못했습니다.'); return }

  // ══════════════════════════════════════════════════════════════
  // 1. 색 — 다크 베이지 & 세이지 올리브 (메뉴·생활 화면과 같은 값)
  // ══════════════════════════════════════════════════════════════
  var C = {
    ink: (0xFF2E2A22 | 0), inkSoft: (0xFF57503F | 0), inkFaint: (0xFF7A7260 | 0),
    inkBrown: (0xFF4A3520 | 0), inkGold: (0xFF6E5A2C | 0),
    paper: (0xFFC5B9A1 | 0), paperHi: (0xFFD6CCB7 | 0), paperDk: (0xFFB6AA92 | 0),
    card: (0xFFD0C5AF | 0), cardHi: (0xFFD9CFBB | 0), parchment: (0xFFF0E8D6 | 0), parchmentHi: (0xFFFAF4E4 | 0),
    line: (0xFF6E6654 | 0), lineSoft: (0x886E6654 | 0), edgeDark: (0xFF4A4232 | 0),
    offwhite: (0xFFF4F1EA | 0), cream: (0xFFFFF9EC | 0),
    sage: (0xFF506B3E | 0), sageHi: (0xFF92B27A | 0), sageDk: (0xFF33462A | 0), sageDeep: (0xFF3D562F | 0), sageLight: (0xFFCDE6B6 | 0),
    red: (0xFFA1453C | 0), redHi: (0xFFE0685C | 0),
    gold: (0xFFE8C96A | 0), goldHi: (0xFFFFE58A | 0), goldDk: (0xFF8A5C1C | 0),
    sea: (0xFF1E548D | 0), seaDeep: (0xFF143A63 | 0),
    overlay: (0xE61A2430 | 0), overlaySoft: (0xCC1A2430 | 0), overlayEdge: (0xAAE8DCC0 | 0),
    white: (0xFFFFFFFF | 0), shadow: (0x66000000 | 0), shade: (0x22000000 | 0),
    outline: (0xEE10161E | 0), label: (0xFFF7F3E8 | 0), disabled: (0xFFC9C0AE | 0), disabledTxt: (0xFF8A8170 | 0)
  }

  // ══════════════════════════════════════════════════════════════
  // 2. 텍스처 — life_parchment(틀·독·아이콘) + rrpg_map(지도 PNG·마커)
  // ══════════════════════════════════════════════════════════════
  var TEX = {
    frame: { id: 'kubejs:textures/gui/life_parchment/frame.png', w: 256, h: 256 },
    widgets: { id: 'kubejs:textures/gui/life_parchment/widgets.png', w: 256, h: 128 },
    icons: { id: 'kubejs:textures/gui/life_parchment/icons.png', w: 384, h: 240 },
    map: { id: 'kubejs:textures/gui/rrpg_map/starter_map.png', w: 1024, h: 1024 },
    mk_village: { id: 'kubejs:textures/gui/rrpg_map/marker_village.png', w: 16, h: 16 },
    mk_hunt: { id: 'kubejs:textures/gui/rrpg_map/marker_hunt.png', w: 16, h: 16 },
    mk_portal: { id: 'kubejs:textures/gui/rrpg_map/marker_portal.png', w: 16, h: 16 },
    mk_boss: { id: 'kubejs:textures/gui/rrpg_map/marker_boss.png', w: 16, h: 16 },
    mk_player: { id: 'kubejs:textures/gui/rrpg_map/marker_player.png', w: 16, h: 16 },
    mk_flag: { id: 'kubejs:textures/gui/rrpg_map/marker_flag.png', w: 16, h: 16 }
  }
  var N9 = {
    win: [0, 0, 12, 16],
    card: [44, 0, 8, 8],
    cardHi: [72, 0, 8, 8],
    shadow: [156, 0, 14, 8]
  }
  var WG = {
    tab_off: [0, 52, 6, 8], tab_on: [44, 52, 6, 8], tab_hover: [88, 52, 6, 8],
    close0: [60, 80, 14, 14], close1: [76, 80, 14, 14]
  }
  var IC_CELL = 48
  var IC = {
    map: [144, 0, 48, 48], gear: [288, 0, 48, 48], crest: [240, 0, 48, 48],
    sprout: [48, 0, 48, 48], coinbag: [96, 0, 48, 48], party: [192, 0, 48, 48],
    book: [192, 96, 48, 48], skill: [288, 192, 48, 48], knight: [0, 192, 48, 48], check: [144, 96, 48, 48],
    mail: [0, 144, 48, 48], calendar: [240, 96, 48, 48], crown: [288, 96, 48, 48],
    scales: [336, 96, 48, 48], shield: [96, 144, 48, 48], sort_name: [144, 144, 48, 48],
    lock: [96, 96, 48, 48], arrow: [48, 96, 48, 48]
  }
  var TX = { tried: false, map: {}, n: 0, fail: 0 }

  function txRl(full) {
    try {
      var RL = Java.loadClass('net.minecraft.resources.ResourceLocation')
      try { if (typeof RL.parse === 'function') return RL.parse(String(full)) } catch (e0) {}
      try { if (typeof RL.tryParse === 'function') return RL.tryParse(String(full)) } catch (e1) {}
      return null
    } catch (e2) { return null }
  }
  function txInit() {
    if (TX.tried) return
    TX.tried = true
    try {
      var rm = null
      try { rm = mc.getResourceManager() } catch (eRm) { rm = null }
      if (!rm) { TX.tried = false; return }
      for (var k in TEX) {
        try {
          var rl = txRl(TEX[k].id)
          if (!rl) continue
          var res = rm.getResource(rl)
          var ok = false
          try { ok = !!(res && res.isPresent()) } catch (eP) { ok = false }
          if (ok) TX.map[k] = rl
        } catch (eOne) {}
      }
    } catch (eAll) { TX.tried = false }
  }
  function hasTex(key) {
    if (!TX.tried) txInit()
    return !!TX.map[key]
  }
  function txBlit(g, key, dx, dy, dw, dh, u, v, sw, sh) {
    if (!TX.tried) txInit()
    var rl = TX.map[key]
    var def = TEX[key]
    if (!rl || !def) return false
    dx = Math.round(dx); dy = Math.round(dy); dw = Math.round(dw); dh = Math.round(dh)
    if (dw <= 0 || dh <= 0 || sw <= 0 || sh <= 0) return true
    try {
      g.blit(rl, dx, dy, dw, dh, u, v, sw, sh, def.w, def.h)
      TX.n++
      return true
    } catch (e) {
      TX.fail++
      delete TX.map[key]
      console.error(logTag + '텍스처 blit 실패(' + key + ') → 기본 그리기로 전환: ' + e)
      return false
    }
  }
  function txNine(g, key, reg, x, y, w, h) {
    if (!reg) return false
    var sx = reg[0], sy = reg[1], c = reg[2], e = reg[3]
    x = Math.round(x); y = Math.round(y); w = Math.round(w); h = Math.round(h)
    if (w <= 0 || h <= 0) return true
    var full = 2 * c + e
    if (w < 2 * c + 2 || h < 2 * c + 2) return txBlit(g, key, x, y, w, h, sx, sy, full, full)
    var mw = w - 2 * c
    var mh = h - 2 * c
    if (!txBlit(g, key, x, y, c, c, sx, sy, c, c)) return false
    if (!txBlit(g, key, x + w - c, y, c, c, sx + c + e, sy, c, c)) return false
    if (!txBlit(g, key, x, y + h - c, c, c, sx, sy + c + e, c, c)) return false
    if (!txBlit(g, key, x + w - c, y + h - c, c, c, sx + c + e, sy + c + e, c, c)) return false
    if (!txBlit(g, key, x + c, y, mw, c, sx + c, sy, e, c)) return false
    if (!txBlit(g, key, x + c, y + h - c, mw, c, sx + c, sy + c + e, e, c)) return false
    if (!txBlit(g, key, x, y + c, c, mh, sx, sy + c, c, e)) return false
    if (!txBlit(g, key, x + w - c, y + c, c, mh, sx + c + e, sy + c, c, e)) return false
    if (!txBlit(g, key, x + c, y + c, mw, mh, sx + c, sy + c, e, e)) return false
    return true
  }
  function txWidget(g, reg, x, y) {
    if (!reg) return false
    return txBlit(g, 'widgets', x, y, reg[2], reg[3], reg[0], reg[1], reg[2], reg[3])
  }
  function txIcon(g, name, x, y, size) {
    var reg = IC[name]
    if (!reg) return false
    var s = size || 16
    return txBlit(g, 'icons', x, y, s, s, reg[0], reg[1], IC_CELL, IC_CELL)
  }
  // 마커 아이콘 (16×16 PNG) — 실패하면 fill 폴백
  function txMarker(g, key, cx, cy, size) {
    var s = size || 16
    var x = Math.round(cx - s / 2), y = Math.round(cy - s / 2)
    if (txBlit(g, key, x, y, s, s, 0, 0, 16, 16)) return true
    return false
  }

  // ══════════════════════════════════════════════════════════════
  // 3. 그리기 기본
  // ══════════════════════════════════════════════════════════════
  var DRAW_STR_SIG = 'drawString(net.minecraft.client.gui.Font,java.lang.String,int,int,int,boolean)'
  function fillRect(g, x, y, w, h, col) {
    var ww = Math.round(Number(w) || 0)
    var hh = Math.round(Number(h) || 0)
    if (!(ww > 0) || !(hh > 0)) return false
    var x0 = Math.round(Number(x) || 0)
    var y0 = Math.round(Number(y) || 0)
    try { g.fill(x0, y0, x0 + ww, y0 + hh, col | 0) } catch (e) { return false }
    return true
  }
  function boxBorder(g, x, y, w, h, col) {
    fillRect(g, x, y, w, 1, col)
    fillRect(g, x, y + h - 1, w, 1, col)
    fillRect(g, x, y, 1, h, col)
    fillRect(g, x + w - 1, y, 1, h, col)
  }
  function vgrad(g, x, y, w, h, top, bot) {
    var steps = Math.max(1, Math.min(24, Math.round(h)))
    var sh = h / steps
    for (var i = 0; i < steps; i++) {
      var t = steps <= 1 ? 0 : i / (steps - 1)
      var c = mixColor(top, bot, t)
      fillRect(g, x, y + i * sh, w, Math.ceil(sh), c)
    }
  }
  function mixColor(c1, c2, t) {
    var a1 = (c1 >>> 24) & 0xFF, r1 = (c1 >> 16) & 0xFF, g1 = (c1 >> 8) & 0xFF, b1 = c1 & 0xFF
    var a2 = (c2 >>> 24) & 0xFF, r2 = (c2 >> 16) & 0xFF, g2 = (c2 >> 8) & 0xFF, b2 = c2 & 0xFF
    var k = Math.max(0, Math.min(1, Number(t) || 0))
    return (((Math.round(a1 + (a2 - a1) * k)) << 24) | ((Math.round(r1 + (r2 - r1) * k)) << 16) | ((Math.round(g1 + (g2 - g1) * k)) << 8) | Math.round(b1 + (b2 - b1) * k)) | 0
  }
  function drawStr(g, font, text, x, y, color, shadow) {
    var s = String(text === undefined || text === null ? '' : text)
    if (!s) return
    var x0 = Math.round(x), y0 = Math.round(y), sh = !!shadow
    try {
      if (typeof g[DRAW_STR_SIG] === 'function') { g[DRAW_STR_SIG](font, s, x0, y0, color | 0, sh); return }
    } catch (e0) {}
    try { g.drawString(font, s, x0, y0, color | 0, sh); return } catch (e1) {}
    try { g.drawString(font, s, x0, y0, color | 0) } catch (e2) {}
  }
  var widthCache = {}
  function strW(font, text) {
    var s = String(text === undefined || text === null ? '' : text)
    var v = widthCache[s]
    if (v !== undefined) return v
    var w = 0
    try { w = Number(font.width(s)) } catch (e) { w = s.length * 6 }
    if (!isFinite(w)) w = s.length * 6
    widthCache[s] = w
    return w
  }
  function fit(font, text, maxW) {
    var s = String(text === undefined || text === null ? '' : text)
    if (maxW <= 0) return ''
    if (strW(font, s) <= maxW) return s
    var out = s
    while (out.length > 1 && strW(font, out + '..') > maxW) out = out.substring(0, out.length - 1)
    return out + '..'
  }
  function wrapText(font, text, maxW, maxLines) {
    var s = String(text === undefined || text === null ? '' : text)
    var lines = []
    var cur = ''
    for (var i = 0; i < s.length; i++) {
      var ch = s.charAt(i)
      if (ch === '\n') { lines.push(cur); cur = ''; continue }
      if (strW(font, cur + ch) > maxW && cur.length > 0) {
        lines.push(cur)
        cur = ch
        if (lines.length >= maxLines) break
      } else cur += ch
    }
    if (lines.length < maxLines && cur.length > 0) lines.push(cur)
    return lines
  }
  function drawCenter(g, font, text, cx, y, color, shadow) {
    var s = String(text === undefined || text === null ? '' : text)
    drawStr(g, font, s, Math.round(cx - strW(font, s) / 2), y, color, shadow)
  }
  function drawRight(g, font, text, right, y, color, shadow) {
    var s = String(text === undefined || text === null ? '' : text)
    drawStr(g, font, s, Math.round(right - strW(font, s)), y, color, shadow)
  }
  function drawTextScaled(g, font, text, x, y, scale, color, shadow) {
    var p = g.pose()
    p.pushPose()
    p.translate(x, y, 0)
    p.scale(scale, scale, 1)
    drawStr(g, font, text, 0, 0, color, shadow)
    p.popPose()
  }
  function drawCenterScaled(g, font, text, cx, y, scale, color, shadow) {
    var s = String(text === undefined || text === null ? '' : text)
    drawTextScaled(g, font, s, cx - (strW(font, s) * scale) / 2, y, scale, color, shadow)
  }
  // 검은 테두리가 있는 지도 라벨 (지도 위에서 잘 읽히게)
  function drawLabelOutlined(g, font, text, x, y, color) {
    var s = String(text === undefined || text === null ? '' : text)
    drawStr(g, font, s, x - 1, y, C.outline, false)
    drawStr(g, font, s, x + 1, y, C.outline, false)
    drawStr(g, font, s, x, y - 1, C.outline, false)
    drawStr(g, font, s, x, y + 1, C.outline, false)
    drawStr(g, font, s, x, y, color, false)
  }
  function hit(mx, my, x, y, w, h) { return mx >= x && mx <= x + w && my >= y && my <= y + h }
  function playClick() {
    try {
      var SE = Java.loadClass('net.minecraft.sounds.SoundEvents')
      var Sim = Java.loadClass('net.minecraft.client.resources.sounds.SimpleSoundInstance')
      var ev = SE.UI_BUTTON_CLICK
      if (ev && typeof Sim.forUI === 'function' && mc.getSoundManager) {
        var inst = Sim.forUI(typeof ev.value === 'function' ? ev.value() : ev, 1.0, 0.08)
        mc.getSoundManager().play(inst)
      }
    } catch (e) {}
  }

  // ══════════════════════════════════════════════════════════════
  // 4. 화면 배치 — 설계 좌표 560×302 = [왼쪽 7탭 독 48] + [창 512×302]
  // ══════════════════════════════════════════════════════════════
  var TOTAL_W = 560
  var HT = 302
  var WX = 48
  var WW = 512
  var WH = 302
  var TAB_W = 48
  var TAB_H = 28
  var TAB_GAP = 2
  var TAB_STEP = TAB_H + TAB_GAP
  var DOCK_TOP = 14
  var DOCK_BOTTOM = 14
  var LAY = { k: 1, ox: 0, oy: 0 }

  // 7탭 정의 — MenuCore(메뉴 공용)와 같은 순서 · 없으면 같은 값의 기본(독은 항상 메뉴 활성)
  var TABS = MCORE ? MCORE.TABS : [
    { id: 'character', label: '캐릭터', glyph: 'knight' },
    { id: 'stats', label: '능력치', glyph: 'crest' },
    { id: 'skill', label: '스킬', glyph: 'skill' },
    { id: 'life', label: '생활', glyph: 'sprout' },
    { id: 'shop', label: '상점', glyph: 'coinbag' },
    { id: 'party', label: '파티', glyph: 'party' },
    { id: 'codex', label: '도감', glyph: 'book' },
    { id: 'menu', label: '메뉴', glyph: 'gear' }
  ]
  var ACTIVE_TAB = 'menu'

  // 지도 뷰포트 · 범례 · 구역 카드 자리 (창 기준 상대 좌표 + WX)
  var VX = WX + 10, VY = 42, VW = 492, VH = 222
  var LX = WX + 10, LY = 268, LW = 492, LH = 30
  // 구역 안내 띠 — 뷰포트 위쪽 한 줄 칩 + 현재 구역 상세 한 줄 (지도를 가리지 않게 얇게)
  var ZX = VX + 6, ZY = VY + 4, ZW = VW - 12, ZH = 26

  var TEX_SIZE = W.MAP.TEX
  var WORLD_R = W.MAP.WORLD
  // ── 줌 ──────────────────────────────────────────────────────────
  //   연속 배율(st.zoom) + 목표 배율(st.zoomTarget)을 매 프레임 부드럽게 따라간다(커서 기준 앵커 · 0.6x ~ 4.0x · 기본 1.0x = 지도 전체).
  //   ZOOMS 는 디버그·이전 API 호환용 배율 단계표.
  var ZOOM_BASE = 1.0
  var ZOOM_MIN = 0.6
  var ZOOM_MAX = 4.0
  var ZOOM_WHEEL = 1.26
  var ZOOM_KEY = 1.45
  var ZOOMS = [0.6, 0.8, 1.0, 1.4, 2.0, 2.8, 4.0]

  // 구역 경계 폴리곤(월드 좌표 [x,z] 고리들의 목록) — RRPG_World_Shared_v1 의 starterShapeRadius·starterZoneOf·inSafeIsland 를
  // 격자 샘플링(마칭 스퀘어즈 → Chaikin 스무딩 → Douglas-Peucker)해 만든 실제 구역 경계 그대로다 (rrpg_mapzoom_qa/gen_zone_poly.py).
  //   0 = 안전구역 섬(모험가 마을 — 지도 왼쪽 아래 미니 인셋으로 투영) · 1 초원 · 2 숲 · 3 어두운 숲 · 4 늪지
  var ZONE_RINGS = {
    0: [[[-992,487.9],[-1005.5,491.5],[-1009.5,494.1],[-1019.6,505.5],[-1023.9,512.2],[-1037.8,524.9],[-1042,526.6],[-1046,532],[-1046.2,536.8],[-1047.4,538.7],[-1047.4,546.5],[-1046.1,548.7],[-1047.3,563.1],[-1039.6,578.5],[-1035.7,582.4],[-1029.3,586.3],[-1025.7,586.4],[-1016.3,590.1],[-988.5,590.1],[-983,587.5],[-975,574.5],[-972.3,563.2],[-962.6,554.7],[-957.5,544.5],[-956.2,537.2],[-958.5,533.3],[-961.2,522],[-967.3,512],[-967.4,508.4],[-970.1,501.8],[-981.5,489.1],[-986,487.6]]],
    1: [[[-318,59.2],[-323.5,64.9],[-324.2,70.5],[-340.8,84.5],[-341.7,88],[-355.8,102],[-356.7,105.5],[-362,110.8],[-365.5,111.7],[-372,118.3],[-380.5,121.7],[-392,130.8],[-400.5,134.2],[-413.3,147],[-421,162.4],[-421.3,172.1],[-423.5,174.9],[-423.8,179.6],[-426.7,185.5],[-437,193.3],[-440.5,194.2],[-448.3,202],[-451.5,210.1],[-458.3,217],[-459.2,220.5],[-467,228.3],[-470.1,229],[-473.3,232],[-479,245.1],[-483.3,249.5],[-484.2,253],[-492,260.8],[-503,266.7],[-508.7,275.4],[-508.8,306.6],[-506.3,310.4],[-506.2,324.1],[-508.7,327.9],[-508.8,334.1],[-506,340.1],[-496.7,352],[-495.8,355.5],[-489.2,362],[-488.3,365.5],[-481.7,372],[-480.8,375.5],[-471.7,384.5],[-470.8,388],[-456.7,402],[-455.8,405.5],[-409.6,451.2],[-405.4,451.2],[-402.1,448.8],[-392.9,448.7],[-389.6,446.3],[-380.9,446.2],[-369.1,451.2],[-357.9,451.2],[-354.1,448.8],[-338.4,448.8],[-324.6,456.2],[-308.4,456.2],[-304.6,453.8],[-297.4,453.5],[-294.6,451.3],[-285.4,451.2],[-282.1,448.8],[-270.4,448.8],[-265.9,451.2],[-262.1,448.8],[-255.4,448.7],[-249.5,445.8],[-243,439.2],[-239.9,438.5],[-236.7,435.5],[-231.5,425.1],[-231,419.9],[-226.7,415.5],[-225.8,412],[-216.7,403],[-213.3,394.5],[-205.5,386.7],[-191.6,380.2],[-201,362.6],[-201.3,357.9],[-203.5,355.1],[-203.8,350.4],[-206,347.6],[-209,334.9],[-221.7,312],[-234.5,299.2],[-238,298.3],[-242.4,294],[-255.5,288.3],[-263.5,280.1],[-263.7,265.4],[-261.5,262.6],[-261.2,257.9],[-258.8,254.6],[-258.7,247.9],[-256.3,244.6],[-256.3,232.9],[-264.2,214.5],[-270.8,208],[-271.7,204.5],[-280.8,195.5],[-281.7,192],[-286,187.6],[-291,177.6],[-291.3,170.4],[-293.8,166.6],[-293.8,143.4],[-291.3,139.6],[-291.2,128.4],[-288.8,124.6],[-288.7,117.9],[-286.3,114.6],[-286.3,92.9],[-288.7,89.6],[-289,82.4],[-294.2,72],[-300.8,65.5],[-301.7,62],[-307.6,61],[-310.4,58.8]]],
    2: [[[-83,-73.3],[-97,-59.2],[-107.9,-53.8],[-132.1,-53.7],[-135.4,-51.3],[-142.1,-51.2],[-145.9,-48.8],[-157.1,-48.7],[-159.9,-46.5],[-167.1,-46.2],[-170.9,-43.8],[-221.6,-43.8],[-232.9,-38.8],[-237.6,-38.5],[-248,-33.3],[-250.8,-30.5],[-251.7,-27],[-258.3,-20.5],[-261.5,-12.4],[-264.5,-9.2],[-268,-8.3],[-272.4,-4],[-280.5,-0.8],[-288.5,7.4],[-291.2,12.9],[-291.3,19.6],[-293.7,22.9],[-294,32.6],[-299.2,43],[-308.3,52],[-310.9,57.7],[-307.6,61],[-302,61.7],[-300.8,65.5],[-294.2,72],[-289,82.4],[-288.7,89.6],[-286.3,92.9],[-286.3,114.6],[-288.7,117.9],[-288.8,124.6],[-291.2,128.4],[-291.3,139.6],[-293.8,143.4],[-293.8,166.6],[-291.3,170.4],[-291.2,177.1],[-280.8,195.5],[-264.2,214.5],[-256.3,232.9],[-256.3,244.6],[-258.5,247.4],[-258.8,254.6],[-263.7,265.4],[-263.5,280.1],[-255.5,288.3],[-242.4,294],[-238,298.3],[-234.5,299.2],[-221.7,312],[-209,334.9],[-208.7,339.6],[-206.5,342.4],[-206.2,347.1],[-204,349.9],[-201,362.6],[-192.1,378.7],[-189.5,378.3],[-176.7,365.5],[-175.8,362],[-158,344.2],[-154.5,343.3],[-135.5,329.2],[-120.1,321.5],[-110.9,321.2],[-107.1,318.8],[-100.4,318.7],[-86.6,311.2],[-72.9,311.3],[-70.1,313.5],[-64.9,314],[-57.1,318.7],[-45.4,318.8],[-39.9,321.5],[-34,327.4],[-33.7,334.6],[-30.8,340.5],[-21.7,347],[-9,369.9],[-8.7,374.6],[-6.2,378.4],[-6,402.6],[2,410.8],[5.5,411.7],[9.9,416],[18,419.2],[25.8,427],[28.8,433.4],[28.7,439.6],[26.3,442.9],[26.3,449.6],[32.9,456.2],[35.5,455.8],[47,444.2],[52.9,441.3],[62.1,441.2],[65.9,438.8],[89.1,438.8],[92.9,436.3],[97.6,436],[103,433.3],[104.2,429.5],[117.9,416.3],[137.1,416.3],[139.9,418.5],[144.6,418.8],[155.9,423.8],[164.1,423.8],[167.9,421.3],[175.1,421],[175.5,419.2],[172,418.3],[150.5,396.7],[115.1,379],[110.4,378.7],[104.9,376],[96.2,366.6],[96.5,354.9],[110.8,340.5],[113.7,334.6],[114,329.9],[118.7,322.1],[118.5,312.4],[114.2,308],[111.2,301.6],[116.2,292.1],[116.5,267.4],[124.5,259.2],[147.6,248.5],[155.8,240.5],[156.3,232.9],[158.5,230.1],[158.8,225.4],[161.5,219.9],[173.4,207.7],[171.3,204.6],[170.8,199.5],[166.7,195.5],[165.8,192],[156.2,179.1],[156.2,155.9],[161,147.6],[161.3,140.4],[163.7,137.1],[163.7,117.9],[161.5,115.1],[161.2,110.4],[158.3,104.5],[141.7,88],[136.3,77.1],[136.3,65.4],[138.5,62.6],[138.8,55.4],[141.2,52.1],[141.2,40.9],[143.3,37],[140.1,34],[134.9,33.5],[131.5,30.1],[128.8,24.6],[128.5,19.9],[121.7,13],[118.5,4.9],[114.2,0.5],[109,-9.9],[108.7,-14.6],[106.5,-17.4],[106.2,-22.1],[104,-24.9],[103.7,-29.6],[100.8,-35.5],[95.5,-40.8],[90.4,-41.3],[84.9,-44],[80.1,-48.5],[72.9,-48.7],[69.1,-46.2],[57.9,-46.2],[54.1,-43.8],[42.9,-43.8],[25.1,-53.5],[17.9,-53.8],[15.1,-56],[10.4,-56.3],[-0.4,-61.2],[-19.1,-61.2],[-23.4,-58.8],[-37.1,-58.8],[-47.9,-63.7],[-57.6,-64],[-72.9,-73.7]]],
    3: [[[162,-485.8],[158,-481.7],[154.5,-480.8],[142.1,-471.3],[130.4,-471.3],[119.6,-476.2],[108.4,-476.2],[104.6,-473.8],[97.9,-473.7],[95.1,-471.5],[87.9,-471.2],[82,-468.3],[76.7,-463],[70.8,-452],[64.2,-445.5],[63.3,-442],[54.2,-430.5],[44,-410.1],[43.5,-404.9],[39.2,-400.5],[38.3,-397],[31.7,-390.5],[30.8,-387],[23,-379.2],[19.5,-378.3],[8,-366.7],[2.1,-363.8],[-16.6,-363.8],[-20.4,-366.2],[-27.1,-366.3],[-34.9,-371],[-40.1,-371.5],[-57.9,-381.2],[-69.1,-381.2],[-72.9,-383.7],[-84.6,-383.8],[-87.4,-386],[-92.6,-386.5],[-100.4,-391.2],[-112.1,-391.3],[-115.9,-393.8],[-129.6,-393.8],[-132.4,-396],[-137.6,-396.5],[-145.4,-401.2],[-150.4,-398.8],[-155.1,-398.5],[-167.4,-391.5],[-172.1,-391.3],[-174.9,-393.5],[-180.5,-394.2],[-194.9,-408.5],[-207.6,-414],[-212.4,-418.5],[-219.6,-418.8],[-223.4,-421.2],[-249.1,-421.2],[-255.5,-418.3],[-263.5,-410.1],[-263.8,-402.9],[-266.2,-399.6],[-266.7,-389.5],[-274.5,-381.7],[-279.6,-381.2],[-283.4,-378.8],[-300.1,-379],[-305.5,-381.7],[-312,-388.3],[-315.5,-389.2],[-320.4,-393.7],[-344.6,-393.8],[-352.4,-398.5],[-359.6,-398.8],[-362.4,-401],[-369.6,-401.3],[-373.4,-403.8],[-384.1,-403.8],[-387.9,-401.3],[-394.6,-401.2],[-415.5,-390.8],[-429.5,-376.7],[-434.9,-374],[-442.1,-373.8],[-445.9,-376.2],[-455.1,-376],[-460.5,-373.3],[-464.5,-369.2],[-468,-368.3],[-474.5,-361.7],[-478,-360.8],[-482,-356.7],[-485.5,-355.8],[-488.5,-350.1],[-488.8,-342.9],[-491.7,-337],[-502,-326.7],[-505.5,-325.8],[-510.8,-320.5],[-511.5,-317.4],[-514.5,-314.2],[-523.3,-313],[-526.5,-304.9],[-531,-300.1],[-548.7,-262.9],[-538.5,-242.4],[-534.2,-238],[-529,-227.6],[-526,-214.9],[-521.7,-210.5],[-520.8,-207],[-517,-205.8],[-512.6,-201.5],[-504.5,-198.3],[-496.7,-190.5],[-495.8,-187],[-474.2,-168],[-468.8,-157.1],[-468.7,-145.4],[-463.3,-134.5],[-450.5,-124.2],[-437.4,-118.5],[-433,-114.2],[-429.5,-113.3],[-421.7,-105.5],[-420.8,-102],[-405.5,-86.7],[-394.5,-80.8],[-379.2,-68],[-378.5,-62.4],[-376.3,-59.6],[-376.3,-50.4],[-386,-32.6],[-386,-29.9],[-380.8,-19.5],[-375.5,-14.2],[-372,-13.3],[-363,-4.2],[-352,1.7],[-339.2,14.5],[-336,22.6],[-331.7,27],[-329,32.4],[-328.5,37.6],[-324,44.9],[-323.7,49.6],[-321.3,52.9],[-320.2,60.9],[-317.1,58.8],[-312,58.3],[-309.2,55.5],[-308.3,52],[-299,42.6],[-293.8,32.1],[-293.7,22.9],[-291.5,20.1],[-291.2,12.9],[-288.3,7],[-280.5,-0.8],[-272.4,-4],[-268,-8.3],[-263.3,-10.5],[-258.3,-20.5],[-251.7,-27],[-251,-30.1],[-248,-33.3],[-237.6,-38.5],[-232.9,-38.8],[-222.1,-43.7],[-170.9,-43.8],[-167.1,-46.2],[-159.9,-46.5],[-157.1,-48.7],[-145.9,-48.8],[-142.1,-51.2],[-135.4,-51.3],[-132.1,-53.7],[-107.9,-53.8],[-97,-59.2],[-81.6,-73.8],[-72.4,-73.5],[-57.6,-64],[-47.9,-63.7],[-37.1,-58.8],[-23.4,-58.8],[-19.1,-61.2],[-0.4,-61.2],[2.4,-59],[7.1,-58.7],[17.9,-53.8],[25.1,-53.5],[42.9,-43.8],[54.1,-43.8],[57.9,-46.2],[69.6,-46.3],[72.4,-48.5],[77.6,-49],[83.3,-54.5],[84.2,-58],[88.5,-62.4],[89,-67.6],[106.5,-102.6],[110.8,-107],[111.7,-110.5],[127,-125.8],[138,-131.7],[145.8,-139.5],[158.7,-165.4],[158.7,-177.1],[156.5,-179.9],[153.5,-192.6],[150.8,-198],[141.7,-207],[141,-210.1],[136.7,-214.5],[134,-219.9],[133.7,-224.6],[131.3,-227.9],[131.2,-234.6],[128.8,-237.9],[128.7,-249.6],[126.3,-252.9],[126.2,-262.1],[124,-264.9],[123.8,-269.1],[128.7,-280.4],[129,-285.1],[131.2,-287.9],[131.5,-292.6],[141,-304.9],[143.7,-310.4],[144,-315.1],[146.2,-317.9],[146.5,-322.6],[149.2,-328],[155.8,-334.5],[158.7,-340.4],[158.7,-349.6],[156.2,-353.4],[156.2,-371.6],[151.3,-382.9],[151.2,-394.1],[153.5,-397.4],[153.8,-402.1],[158.7,-412.9],[158.8,-419.6],[161.2,-423.4],[161.2,-444.1],[163.8,-448.4],[163.8,-484.1]]],
    4: [[[172,-493.3],[167,-490.8],[163.8,-487.1],[163.8,-448.4],[161.2,-444.1],[161.2,-423.4],[159,-420.1],[158.7,-412.9],[156.5,-410.1],[156.2,-405.4],[151.2,-394.1],[151.3,-382.9],[156.2,-371.6],[156.2,-353.4],[158.7,-349.6],[158.7,-340.4],[155.8,-334.5],[149.2,-328],[146.5,-322.6],[146.2,-317.9],[144,-315.1],[143.7,-310.4],[141,-304.9],[131.5,-292.6],[131.2,-287.9],[129,-285.1],[128.7,-280.4],[123.8,-269.1],[124,-264.9],[126.2,-262.1],[126.3,-252.9],[128.7,-249.6],[128.8,-237.9],[131.2,-234.6],[131.3,-227.9],[133.5,-225.1],[134,-219.9],[136.7,-214.5],[140.8,-210.5],[141.7,-207],[150.8,-198],[153.5,-192.6],[153.8,-187.9],[158.7,-177.1],[158.7,-165.4],[145.8,-139.5],[138,-131.7],[127,-125.8],[111.7,-110.5],[110.8,-107],[106.5,-102.6],[89,-67.6],[88.5,-62.4],[79.1,-49.8],[84.5,-44.2],[90.4,-41.3],[95.1,-41],[100.8,-35.5],[103.7,-29.6],[104,-24.9],[106.2,-22.1],[106.5,-17.4],[108.7,-14.6],[109,-9.9],[114.2,0.5],[118.5,4.9],[121.7,13],[128.5,19.9],[128.8,24.6],[131.5,30.1],[134.5,33.3],[140.1,34],[143.4,37.3],[141.3,40.4],[141.2,51.6],[138.8,55.4],[138.7,62.1],[136.3,65.4],[136.3,77.1],[141.7,88],[158.3,104.5],[161.2,110.4],[161.5,115.1],[163.7,117.9],[163.7,137.1],[161.3,140.4],[161,147.6],[156.2,155.9],[156.2,179.1],[165.8,192],[166.7,195.5],[170.8,199.5],[171.5,205.1],[173.4,207.3],[161.5,219.9],[158.8,225.4],[158.5,230.1],[156.3,232.9],[155.8,240.5],[148,248.3],[124.5,259.2],[116.5,267.4],[116.2,292.1],[111.2,301.6],[114.2,308],[118.5,312.4],[118.7,322.1],[114,329.9],[113.7,334.6],[110.8,340.5],[96.5,354.9],[96.3,367.1],[104.9,376],[110.4,378.7],[115.1,379],[150.5,396.7],[172,418.3],[179.1,418.8],[187,411.7],[197.4,406.5],[209.6,406.2],[225.1,398.5],[229.5,394.2],[233,393.3],[252.4,379],[265.1,376],[268.3,373],[271.2,367.1],[271.5,362.4],[276,355.1],[276.3,350.4],[278.8,346.6],[278.5,337.4],[266.2,324.1],[266.2,288.4],[269.2,282],[272.4,279],[277.1,278.7],[280.9,276.2],[285.4,278.7],[292.1,278.7],[294.9,276.5],[300.1,276],[312.4,269],[319.6,268.7],[322.4,266.5],[326.6,266.2],[330.4,268.7],[339.6,268.8],[350.1,274],[354.5,280.8],[358,281.7],[362.4,286],[367.1,286.3],[370.4,288.7],[377.1,288.8],[381.6,291.2],[385.4,288.8],[392.6,288.5],[404.9,281.5],[409.6,281.2],[412.9,278.8],[432.1,278.7],[434.9,276.5],[439.6,276.2],[450.9,271.2],[476.6,271.2],[481,274.9],[481.3,279.6],[483.7,282.9],[484,290.1],[489.9,296],[494.6,296.3],[497.9,298.7],[509.1,298.8],[512.9,296.3],[522.1,296.2],[528,293.3],[533.3,288],[536,282.6],[536.3,277.9],[538.5,275.1],[538.8,270.4],[543.7,259.6],[543.8,252.9],[545.9,250.2],[543.8,247.1],[543.8,235.9],[546.2,231.6],[546.5,214.9],[549.2,209.5],[558.3,200.5],[563.5,190.1],[563.8,170.4],[573.5,160.1],[573.8,152.9],[576.2,149.6],[576.3,140.4],[583.7,127.1],[583.5,122.4],[576.3,109.6],[576.2,93.4],[573.8,89.6],[573.8,75.9],[571.3,72.1],[571.3,60.4],[574.2,54.5],[580.9,48.8],[584.6,48.8],[590.5,51.7],[599.8,60.9],[606,57.6],[606.3,47.9],[608.8,44.1],[608.8,-4.1],[606.5,-7.4],[605.8,-13],[589.2,-29.5],[588.5,-35.1],[586.3,-37.9],[586.3,-42.1],[588.8,-45.9],[588.8,-62.1],[593.8,-73.4],[591,-85.1],[586.7,-89.5],[585.8,-93],[575.5,-103.3],[572.4,-104],[569.2,-107],[563.5,-120.1],[559.2,-124.5],[558.3,-128],[546.7,-139.5],[541,-152.6],[531.5,-164.9],[531.2,-172.1],[529,-174.9],[528.3,-180.5],[509.2,-197],[508.3,-200.5],[501.7,-207],[498.5,-215.1],[494.2,-219.5],[493.3,-223],[488,-228.3],[477.6,-233.5],[440.9,-233.8],[434.6,-228.8],[429,-229.9],[429.2,-238],[443.3,-252],[444.2,-255.5],[453.5,-267.4],[453.8,-272.1],[456.2,-275.4],[456.2,-281.6],[450.8,-293],[440.5,-303.3],[435.4,-303.8],[431.6,-306.2],[422.9,-306.2],[420.1,-304],[414.9,-303.5],[410.5,-299.2],[404.1,-296.2],[399.6,-298.7],[394.9,-299],[392.1,-301.2],[375.4,-301.3],[369.5,-304.2],[366.7,-307],[365.8,-310.5],[360.1,-316],[350.4,-316.3],[347.6,-318.5],[342.9,-318.8],[337,-321.7],[334,-324.9],[328.3,-338],[309.2,-357],[308.3,-360.5],[295.5,-373.3],[292,-374.2],[284,-382.4],[279,-392.4],[278.7,-399.6],[276.3,-402.9],[276.2,-414.6],[273.8,-417.9],[273.8,-426.6],[271.3,-430.4],[271.2,-439.6],[269,-442.4],[268.7,-449.6],[266.3,-452.9],[266.2,-461.6],[263.8,-465.4],[263.7,-474.6],[260.8,-480.5],[253,-488.3],[205.9,-488.8],[194.1,-493.8]]],
  }

  function layout(sw, sh) {
    var k = 1
    var availW = sw - 12
    var availH = sh - 8
    if (TOTAL_W > availW || HT > availH) {
      k = Math.min(availW / TOTAL_W, availH / HT)
      if (k < 0.45) k = 0.45
    }
    LAY.k = k
    LAY.ox = Math.round((sw - TOTAL_W * k) / 2)
    LAY.oy = Math.round((sh - HT * k) / 2)
    return LAY
  }
  // 왼쪽 7탭 독 자리 — MenuCore.dockTabRects(창 높이) 사용 (위 6탭 상단 14px · 메뉴 탭 하단 고정)
  function dockRects() {
    if (MCORE && typeof MCORE.dockTabRects === 'function') {
      try { return MCORE.dockTabRects(WH) } catch (e0) {}
    }
    var out = []
    for (var i = 0; i < TABS.length; i++) {
      var y = (i === TABS.length - 1) ? Math.round(WH - DOCK_BOTTOM - TAB_H) : DOCK_TOP + i * TAB_STEP
      out.push({ x: 0, y: y, w: TAB_W, h: TAB_H })
    }
    return out
  }

  // ══════════════════════════════════════════════════════════════
  // 5. 상태
  // ══════════════════════════════════════════════════════════════
  var st = {
    have: false, dim: '', visited: {}, unlocked: { starter: true }, built: '', zone: 0,
    px: 0, py: 65, pz: 0, yaw: 0, cur: '',
    nav: { on: false, poi: '', x: 0, z: 0, name: '' },
    zoom: ZOOM_BASE, zoomTarget: ZOOM_BASE, zoomFocus: null, zoomAnimAt: 0,
    camX: TEX_SIZE / 2, camY: TEX_SIZE / 2,
    selPoi: '', selInfo: false, hoverPoi: '', hoverZone: -1,
    drag: null, labelRects: [], chipRects: [], lastMapClick: { x: 0, y: 0, at: 0 },
    msg: '', msgOk: true, msgAt: 0,
    lastClick: { poi: '', at: 0 },
    lastStateAt: 0, openedAt: 0
  }
  var currentScreen = null
  var hb = { screen: null, lastSent: 0 }
  var clicks = []
  var markers = []
  var errLogged = false

  function zoomNow() { return st.zoom }
  // 화면 px / 텍스처 px
  function viewScale() { return zoomNow() * (VH / TEX_SIZE) }
  function clampView() {
    var s = viewScale()
    var halfW = (VW / 2) / s
    var halfH = (VH / 2) / s
    var half = TEX_SIZE / 2
    if (halfW >= half) st.camX = half
    else st.camX = Math.max(halfW, Math.min(TEX_SIZE - halfW, st.camX))
    if (halfH >= half) st.camY = half
    else st.camY = Math.max(halfH, Math.min(TEX_SIZE - halfH, st.camY))
  }
  function texToScreen(tx, ty) {
    var s = viewScale()
    return { x: VX + VW / 2 + (tx - st.camX) * s, y: VY + VH / 2 + (ty - st.camY) * s }
  }
  // 텍스처 좌표 — 먼 외해의 안전구역 섬(모험가 마을)은 지도 왼쪽 아래 미니 인셋 자리로 옮겨 그린다
  function mapPoint(wx, wz) {
    var SI = W.STARTER ? W.STARTER.safeIsland : null
    if (SI && SI.inset) {
      var dxi = Number(wx) - SI.x, dzi = Number(wz) - SI.z
      var lim = (Number(SI.inset.radius) || 62) + 6
      if (dxi * dxi + dzi * dzi <= lim * lim) {
        var sc = Number(SI.inset.scale) || 1
        return { x: SI.inset.cx + dxi * sc, y: SI.inset.cy + dzi * sc }
      }
    }
    return W.worldToTex(wx, wz)
  }
  function worldToScreen(wx, wz) {
    var t = mapPoint(wx, wz)
    return texToScreen(t.x, t.y)
  }
  function screenToTex(vx, vy) {
    var s = viewScale()
    return { x: st.camX + (vx - VX - VW / 2) / s, y: st.camY + (vy - VY - VH / 2) / s }
  }
  function clampZoom(z) {
    var n = Number(z)
    if (!isFinite(n)) return ZOOM_BASE
    if (n < ZOOM_MIN) return ZOOM_MIN
    if (n > ZOOM_MAX) return ZOOM_MAX
    return n
  }
  // 목표 배율로 부드럽게 이동 — aroundVx/Vy(화면 설계 좌표) 아래의 지도를 고정점으로 둔다(커서 기준 줌)
  function zoomTo(target, aroundVx, aroundVy) {
    var nt = clampZoom(target)
    var vx = (aroundVx === undefined || aroundVx === null) ? (VX + VW / 2) : Number(aroundVx)
    var vy = (aroundVy === undefined || aroundVy === null) ? (VY + VH / 2) : Number(aroundVy)
    var under = screenToTex(vx, vy)
    st.zoomTarget = nt
    st.zoomFocus = { vx: vx, vy: vy, tx: under.x, ty: under.y }
    st.zoomAnimAt = Date.now()
  }
  // 휠 한 칸 / +/- 키 한 번
  function zoomStep(dir, aroundVx, aroundVy, factor) {
    var f = factor || ZOOM_WHEEL
    var mul = dir > 0 ? f : (1 / f)
    zoomTo(st.zoomTarget * mul, aroundVx, aroundVy)
  }
  // 매 프레임 — 목표 배율·앵커로 지수 감쇠(약 70ms 시정수). 앵커가 있으면 그 지점을 정확히 고정한 채 배율만 따라간다.
  function stepZoomAnim(forceSnap) {
    var now = Date.now()
    var dt = now - (st.zoomAnimAt || now)
    st.zoomAnimAt = now
    if (!isFinite(dt) || dt < 0) dt = 16
    if (dt > 120) dt = 120
    var k = forceSnap ? 1 : (dt > 0 ? (1 - Math.exp(-dt / 70)) : 1)
    var d = st.zoomTarget - st.zoom
    var changing = false
    if (forceSnap) st.zoom = st.zoomTarget
    else if (Math.abs(d) > 0.0004) { st.zoom += d * k; changing = true }
    else st.zoom = st.zoomTarget
    if (st.zoomFocus) {
      var s = viewScale()
      var tcx = st.zoomFocus.tx - (st.zoomFocus.vx - VX - VW / 2) / s
      var tcy = st.zoomFocus.ty - (st.zoomFocus.vy - VY - VH / 2) / s
      if (changing) {
        // 배율이 바뀌는 동안은 앵커 지점을 화면에 그대로 고정
        st.camX = tcx; st.camY = tcy
      } else {
        var dc = Math.abs(tcx - st.camX) + Math.abs(tcy - st.camY)
        if (dc > 0.05 && !forceSnap) {
          st.camX += (tcx - st.camX) * k
          st.camY += (tcy - st.camY) * k
        } else {
          st.camX = tcx; st.camY = tcy
          if (st.zoom === st.zoomTarget) st.zoomFocus = null
        }
      }
    }
    clampView()
  }
  // 처음 배율(1.0x) · 지도 중앙으로 부드럽게 되돌림 (더블클릭·R·0·배율 칩)
  function resetView() {
    st.zoomTarget = ZOOM_BASE
    st.zoomFocus = { vx: VX + VW / 2, vy: VY + VH / 2, tx: TEX_SIZE / 2, ty: TEX_SIZE / 2 }
    st.zoomAnimAt = Date.now()
  }
  // 애니메이션 없이 즉시 처음 배율로
  function snapView() {
    st.zoom = ZOOM_BASE
    st.zoomTarget = ZOOM_BASE
    st.zoomFocus = null
    st.camX = TEX_SIZE / 2
    st.camY = TEX_SIZE / 2
    clampView()
  }
  // 이전 API 호환 — 배율 단계표(ZOOMS) 인덱스로 이동
  function setZoom(idx, aroundVx, aroundVy) {
    var ni = Math.max(0, Math.min(ZOOMS.length - 1, Math.round(Number(idx) || 0)))
    zoomTo(ZOOMS[ni], aroundVx, aroundVy)
    playClick()
  }
  function isVisited(poiId) { return !!st.visited[poiId] }
  function canWarp(poi) {
    if (!poi) return false
    if (poi.type === 'village' || poi.type === 'portal') return true
    return isVisited(poi.id)
  }
  function selPoiObj() { return st.selPoi ? W.poiById(st.selPoi) : null }
  function navPoiObj() {
    if (!st.nav.on || !st.nav.poi) return null
    return W.poiById(st.nav.poi)
  }
  function toast(text, ok) {
    st.msg = String(text || '')
    st.msgOk = ok !== false
    st.msgAt = Date.now()
  }

  // ══════════════════════════════════════════════════════════════
  // 6. 패킷
  // ══════════════════════════════════════════════════════════════
  function sendAct(obj) {
    try {
      if (mc && mc.player && typeof mc.player.sendData === 'function') mc.player.sendData('rrpg:map_act', obj)
    } catch (e) {
      if (!errLogged) { errLogged = true; console.error(logTag + '패킷 전송 실패: ' + e) }
    }
  }
  function dStr(d, key) {
    if (!d) return ''
    var v = ''
    try { v = String(d.getString(key)) } catch (e) { v = '' }
    if (v === 'null' || v === 'undefined') v = ''
    return v
  }
  function dInt(d, key) {
    if (!d) return 0
    var v = 0
    try { v = Number(d.getInt(key)) } catch (e0) {
      try { v = Number(d.getDouble(key)) } catch (e1) { v = 0 }
    }
    if (!isFinite(v)) v = 0
    return Math.floor(v)
  }
  function dNum(d, key) {
    if (!d) return 0
    var v = 0
    try { v = Number(d.getDouble(key)) } catch (e0) {
      try { v = Number(d.getInt(key)) } catch (e1) { v = 0 }
    }
    if (!isFinite(v)) v = 0
    return v
  }
  function applyState(d) {
    if (!d) return
    st.have = true
    st.dim = dStr(d, 'dim')
    st.built = dStr(d, 'built')
    st.unlocked = W.parseUnlocked(dStr(d, 'unlocked'))
    st.visited = W.parseVisited(dStr(d, 'visited'))
    st.zone = dInt(d, 'zone')
    st.px = dNum(d, 'px')
    st.py = dNum(d, 'py')
    st.pz = dNum(d, 'pz')
    st.yaw = dNum(d, 'yaw')
    st.cur = dStr(d, 'cur')
    var navId = dStr(d, 'nav')
    st.nav = {
      on: !!navId, poi: navId,
      x: dNum(d, 'navX'), z: dNum(d, 'navZ'),
      name: dStr(d, 'navName') || (navId && W.poiById(navId) ? W.poiById(navId).name : '')
    }
    if (st.nav.on && !st.nav.name) st.nav.name = '목표'
    var msg = dStr(d, 'msg')
    if (msg) toast(msg, dInt(d, 'msgOk') !== 0)
    st.lastStateAt = Date.now()
    var wantOpen = dInt(d, 'open') === 1
    if (wantOpen) openScreen()
  }

  // ══════════════════════════════════════════════════════════════
  // 7. 그리기 — 창 · 독 · 머리띠
  // ══════════════════════════════════════════════════════════════
  function drawWindow(g) {
    try { txNine(g, 'frame', N9.shadow, WX - 6, -5, WW + 12, WH + 14) } catch (e0) {}
    if (!txNine(g, 'frame', N9.win, WX, 0, WW, WH)) {
      vgrad(g, WX, 0, WW, WH, C.paperHi, C.paperDk)
      boxBorder(g, WX, 0, WW, WH, C.edgeDark)
      boxBorder(g, WX + 4, 4, WW - 8, WH - 8, C.line)
    }
    fillRect(g, WX + 12, 3, WW - 24, 1, (0x33FFF7E8 | 0))
  }
  function drawSideTab(g, font, x, y, tab, sel, hov) {
    var ox = sel ? -4 : 0
    var ow = sel ? TAB_W + 4 : TAB_W
    var bx = x + ox
    var reg = sel ? WG.tab_on : (hov ? WG.tab_hover : WG.tab_off)
    if (!txNine(g, 'widgets', reg, bx, y, ow, TAB_H)) {
      fillRect(g, bx, y, ow, TAB_H, sel ? C.sage : (hov ? C.paperHi : C.paper))
      boxBorder(g, bx, y, ow, TAB_H, sel ? C.sageDk : C.line)
    }
    var isz = 16
    var iconX = bx + Math.round((ow - isz) / 2)
    if (!txIcon(g, tab.glyph, iconX, y + 1, isz)) fillRect(g, iconX + 3, y + 4, 10, 10, sel ? C.sageHi : C.sageDeep)
    var label = fit(font, tab.label, ow - 4)
    drawCenterScaled(g, font, label, bx + Math.round(ow / 2), y + TAB_H - 10, 1, sel ? C.offwhite : (hov ? C.ink : C.inkSoft), false)
  }
  function drawDock(g, font, mx, my, push) {
    var i
    var rects = dockRects()
    var hovIdx = -1
    for (i = 0; i < TABS.length; i++) {
      var r = rects[i]
      var sel = (TABS[i].id === ACTIVE_TAB)
      var hov = !sel && hit(mx, my, r.x, r.y, r.w, r.h)
      if (hov) { hovIdx = i; continue }
      drawSideTab(g, font, r.x, r.y, TABS[i], sel, false)
    }
    if (hovIdx >= 0) {
      var hr = rects[hovIdx]
      drawSideTab(g, font, hr.x, hr.y, TABS[hovIdx], false, true)
    }
    for (i = 0; i < TABS.length; i++) {
      if (TABS[i].id === ACTIVE_TAB) continue
      var ar = rects[i]
      push(ar.x, ar.y, ar.w, ar.h, 'tab:' + TABS[i].id)
    }
  }
  function drawHeader(g, font, mx, my, push) {
    if (!txIcon(g, 'map', WX + 12, 10, 18)) fillRect(g, WX + 15, 13, 12, 12, C.sage)
    var title = '시작의 섬'
    drawTextScaled(g, font, title, WX + 36, 8, 1.8, C.ink, false)
    var tw = strW(font, title) * 1.8
    drawStr(g, font, '모험 지도 · 4구역 · ' + W.POIS.length + '개 장소', Math.round(WX + 36 + tw + 8), 16, C.inkSoft, false)
    // 닫기 (오른쪽 위)
    var cx = WX + WW - 26
    var cy = 10
    var cs = 14
    var chov = hit(mx, my, cx, cy, cs, cs)
    if (!txWidget(g, chov ? WG.close1 : WG.close0, cx, cy)) {
      fillRect(g, cx, cy, cs, cs, chov ? C.red : C.paperDk)
      boxBorder(g, cx, cy, cs, cs, C.line)
      drawCenter(g, font, '✕', cx + cs / 2, cy + 3, chov ? C.offwhite : C.ink, false)
    }
    push(cx, cy, cs, cs, 'close')
    fillRect(g, WX + 12, 36, WW - 24, 1, (0xAA6E6654 | 0))
    fillRect(g, WX + 12, 37, WW - 24, 1, (0x33FFF7E8 | 0))
  }

  // ══════════════════════════════════════════════════════════════
  // 8. 지도 — 텍스처 · 마커 · 라벨 · 플레이어 · 길 안내
  // ══════════════════════════════════════════════════════════════
  function drawMapTexture(g) {
    fillRect(g, VX, VY, VW, VH, C.sea)
    var s = viewScale()
    var halfW = (VW / 2) / s
    var halfH = (VH / 2) / s
    var u0 = st.camX - halfW, v0 = st.camY - halfH
    var u1 = st.camX + halfW, v1 = st.camY + halfH
    var cu0 = Math.max(0, u0), cv0 = Math.max(0, v0)
    var cu1 = Math.min(TEX_SIZE, u1), cv1 = Math.min(TEX_SIZE, v1)
    if (cu1 <= cu0 || cv1 <= cv0) return
    var dx = VX + (cu0 - u0) * s
    var dy = VY + (cv0 - v0) * s
    var dw = (cu1 - cu0) * s
    var dh = (cv1 - cv0) * s
    if (txBlit(g, 'map', dx, dy, dw, dh, Math.round(cu0), Math.round(cv0), Math.round(cu1 - cu0), Math.round(cv1 - cv0))) {
      // 텍스처 밖 여백은 가장자리 바다를 이어 붙여(늘려서) 바다가 끊김 없이 계속되게 한다
      var rV = Math.round(cv0), rH = Math.round(cv1 - cv0)
      if (dx > VX + 0.5) txBlit(g, 'map', VX, dy, dx - VX, dh, 0, rV, 1, rH)
      if (dx + dw < VX + VW - 0.5) txBlit(g, 'map', dx + dw, dy, VX + VW - (dx + dw), dh, TEX_SIZE - 1, rV, 1, rH)
      if (dy > VY + 0.5) txBlit(g, 'map', VX, VY, VW, dy - VY, Math.round(cu0), 0, Math.round(cu1 - cu0), 1)
      if (dy + dh < VY + VH - 0.5) txBlit(g, 'map', VX, dy + dh, VW, VY + VH - (dy + dh), Math.round(cu0), TEX_SIZE - 1, Math.round(cu1 - cu0), 1)
      return
    }
    // 폴백 — 텍스처가 없을 때: 바다 + 대충 섬 원형
    var c = texToScreen(TEX_SIZE / 2, TEX_SIZE / 2)
    var rad = 580 * W.MAP.PX_PER_BLOCK * zoomNow() * (VH / TEX_SIZE)
    for (var i = 0; i < 8; i++) {
      var t = i / 8
      fillRect(g, c.x - rad + rad * 0.12, c.y - rad + rad * 2 * t, rad * 2 * 0.88, rad * 2 / 8 + 1, mixColor(C.sageHi, C.sageDk, t))
    }
  }
  function markerKeyOf(poi) {
    if (poi.type === 'village') return 'mk_village'
    if (poi.type === 'portal') return 'mk_portal'
    if (poi.type === 'boss') return 'mk_boss'
    return 'mk_hunt'
  }
  function fallbackMarker(g, poi, sx, sy) {
    var col = C.sageHi
    if (poi.type === 'portal') col = (0xFFB98BE0 | 0)
    else if (poi.type === 'village') col = C.gold
    else if (poi.type === 'boss') col = C.redHi
    fillRect(g, sx - 4, sy - 4, 8, 8, C.ink)
    fillRect(g, sx - 3, sy - 3, 6, 6, col)
  }
  function drawMarkers(g, font, mx, my) {
    markers = []
    var i, j
    var np = navPoiObj()
    var order = []
    for (i = 0; i < W.ISLANDS.length; i++) {
      var isl = W.ISLANDS[i]
      for (j = 0; j < isl.pois.length; j++) order.push(isl.pois[j])
    }
    // 그리기 순서: 사냥터·보스 → 포탈 → 마을(맨 위)
    var rank = function (p) { return p.type === 'village' ? 3 : (p.type === 'portal' ? 2 : 1) }
    order.sort(function (a, b) { return rank(a) - rank(b) })
    for (i = 0; i < order.length; i++) {
      var poi = order[i]
      var sp = worldToScreen(poi.x, poi.z)
      var sx = Math.round(sp.x), sy = Math.round(sp.y)
      if (sx < VX - 14 || sx > VX + VW + 14 || sy < VY - 14 || sy > VY + VH + 14) continue
      var r = 9
      // 호버 판정은 프레임 시작에서 hoverPoiAt(mx,my) 로 미리 끝낸다(라벨 호버·구역 호버와 순서를 맞추기 위해)
      var hov = (st.hoverPoi === poi.id)
      // 해금 마을 후광
      if (poi.type === 'village') {
        fillRect(g, sx - 10, sy - 10, 20, 20, (0x33FFE58A | 0))
        fillRect(g, sx - 8, sy - 8, 16, 16, (0x44FFE58A | 0))
      }
      if (!txMarker(g, markerKeyOf(poi), sx, sy, poi.type === 'village' ? 18 : 16)) fallbackMarker(g, poi, sx, sy)
      // 길 안내 깃발
      if (np && np.id === poi.id) {
        if (!txBlit(g, 'mk_flag', sx - 8, sy - 26, 14, 14, 0, 0, 16, 16)) fillRect(g, sx - 2, sy - 24, 4, 10, C.gold)
      }
      // 선택·호버 — 모서리 브래킷
      if (poi.id === st.selPoi || hov) {
        var c0 = (poi.id === st.selPoi) ? C.goldHi : C.offwhite
        var hx = sx - 11, hy = sy - 11, hs = 22
        fillRect(g, hx, hy, 5, 2, c0); fillRect(g, hx, hy, 2, 5, c0)
        fillRect(g, hx + hs - 5, hy, 5, 2, c0); fillRect(g, hx + hs - 2, hy, 2, 5, c0)
        fillRect(g, hx, hy + hs - 2, 5, 2, c0); fillRect(g, hx, hy + hs - 5, 2, 5, c0)
        fillRect(g, hx + hs - 5, hy + hs - 2, 5, 2, c0); fillRect(g, hx + hs - 2, hy + hs - 5, 2, 5, c0)
      }
      markers.push({ poi: poi, x: sx, y: sy, r: r })
    }
  }
  function drawLabels(g, font) {
    // 겹치지 않게 — 우선순위(마을 · 선택 · 호버 · 포탈 → 나머지) 순서로 자리를 잡는다
    var np = navPoiObj()
    var cand = []
    var i, j
    for (i = 0; i < markers.length; i++) {
      var m = markers[i]
      var pr = 20
      if (m.poi.type === 'village') pr = 100
      else if (m.poi.id === st.selPoi) pr = 90
      else if (m.poi.id === st.hoverPoi) pr = 80
      else if (m.poi.type === 'portal') pr = 60
      else if (m.poi.type === 'boss') pr = 50
      else pr = 40 - (m.poi.zone || 0)
      if (np && np.id === m.poi.id) pr += 30
      cand.push({ m: m, pr: pr })
    }
    cand.sort(function (a, b) { return b.pr - a.pr })
    var placed = []
    var labelRects = []
    for (i = 0; i < cand.length; i++) {
      var mm = cand[i].m
      var poi = mm.poi
      var text = poi.name
      var tw = strW(font, text)
      var th2 = 9
      // 선택 팝업이 열려 있으면 선택된 마커 라벨은 팝업이 대신한다
      if (st.selPoi && poi.id === st.selPoi) continue
      // 가까이 확대하지 않았으면 모든 사냥터 라벨을 줄이고 주요 장소만 (겹침 방지)
      if (zoomNow() <= ZOOM_BASE + 0.02 && poi.type !== 'village' && poi.type !== 'portal' && poi.type !== 'boss' && poi.id !== st.hoverPoi) continue
      var tries = [
        { x: mm.x - tw / 2, y: mm.y + 12 },
        { x: mm.x - tw / 2, y: mm.y - 21 },
        { x: mm.x + 12, y: mm.y - 4 },
        { x: mm.x - tw - 12, y: mm.y - 4 },
        { x: mm.x - tw / 2, y: mm.y + 22 },
        { x: mm.x - tw / 2, y: mm.y - 31 },
        { x: mm.x + 15, y: mm.y + 9 },
        { x: mm.x - tw - 15, y: mm.y + 9 },
        { x: mm.x + 15, y: mm.y - 14 },
        { x: mm.x - tw - 15, y: mm.y - 14 },
        { x: mm.x - tw / 2, y: mm.y + 32 },
        { x: mm.x - tw / 2, y: mm.y - 41 }
      ]
      var put = null
      for (j = 0; j < tries.length; j++) {
        var rx = Math.round(tries[j].x), ry = Math.round(tries[j].y)
        if (rx < VX + 2 || rx + tw > VX + VW - 2 || ry < VY + 2 || ry + th2 > VY + VH - 2) continue
        // 구역 카드(왼쪽 위) 와 겹치지 않게
        if (rx < ZX + ZW && rx + tw > ZX && ry < ZY + ZH && ry + th2 > ZY) continue
        var over = false
        for (var q = 0; q < placed.length; q++) {
          var p2 = placed[q]
          if (rx < p2.x + p2.w + 2 && rx + tw + 2 > p2.x && ry < p2.y + p2.h + 1 && ry + th2 + 1 > p2.y) { over = true; break }
        }
        if (over) continue
        // 다른 마커 아이콘과 겹치지 않게
        for (var k = 0; k < markers.length; k++) {
          var o2 = markers[k]
          if (o2 === mm) continue
          if (rx < o2.x + 5 && rx + tw > o2.x - 5 && ry < o2.y + 5 && ry + th2 > o2.y - 5) { over = true; break }
        }
        if (over) continue
        put = { x: rx, y: ry }
        break
      }
      if (!put) continue
      placed.push({ x: put.x, y: put.y, w: tw, h: th2 })
      labelRects.push({ poi: poi.id, x: put.x, y: put.y, w: tw, h: th2 })
      var col = C.label
      if (poi.type === 'village') col = (0xFFFFE58A | 0)
      else if (poi.type === 'portal') col = (0xFFE2C8FF | 0)
      else if (poi.type === 'boss') col = (0xFFFF8C7A | 0)
      drawLabelOutlined(g, font, text, put.x, put.y, col)
    }
    st.labelRects = labelRects
  }

  // ══════════════════════════════════════════════════════════════
  // 8b. 구역 호버 — 경계 폴리곤 하이라이트 · 구역 판정
  // ══════════════════════════════════════════════════════════════
  function markerScreenAt(poi) {
    var sp = worldToScreen(poi.x, poi.z)
    return { x: Math.round(sp.x), y: Math.round(sp.y) }
  }
  // 이번 프레임에 호버한 장소 — ① 마커 아이콘 반경 10px ② 지난 프레임에 그려 둔 이름 라벨 사각형
  function hoverPoiAt(mx, my) {
    if (!hit(mx, my, VX, VY, VW, VH)) return ''
    var i, j
    var best = '', bestD = 10 * 10
    for (i = 0; i < W.ISLANDS.length; i++) {
      var isl = W.ISLANDS[i]
      for (j = 0; j < isl.pois.length; j++) {
        var poi = isl.pois[j]
        var sp = markerScreenAt(poi)
        if (sp.x < VX - 14 || sp.x > VX + VW + 14 || sp.y < VY - 14 || sp.y > VY + VH + 14) continue
        var d2 = (mx - sp.x) * (mx - sp.x) + (my - sp.y) * (my - sp.y)
        if (d2 <= bestD) { bestD = d2; best = poi.id }
      }
    }
    if (best) return best
    var lr = st.labelRects
    for (i = 0; i < lr.length; i++) {
      var r = lr[i]
      if (hit(mx, my, r.x - 2, r.y - 2, r.w + 4, r.h + 4)) return r.poi
    }
    return ''
  }
  // 화면 설계 좌표의 커서 아래가 실제로 어느 구역인지 — RRPG_World_Shared 의 starterZoneOf / inSafeIsland 그대로 판정
  function zoneAtScreen(vx, vy) {
    if (!hit(vx, vy, VX, VY, VW, VH)) return -1
    var t = screenToTex(vx, vy)
    if (t.x < 0 || t.y < 0 || t.x > TEX_SIZE || t.y > TEX_SIZE) return -1
    var SI = W.STARTER ? W.STARTER.safeIsland : null
    if (SI && SI.inset) {
      var sc = Number(SI.inset.scale) || 1
      var lim = ((Number(SI.inset.radius) || 62) + 6) * sc
      var dx = t.x - SI.inset.cx, dy = t.y - SI.inset.cy
      if (dx * dx + dy * dy <= lim * lim) {
        var swx = SI.x + dx / sc, swz = SI.z + dy / sc
        return W.inSafeIsland(swx, swz, 0) ? 0 : -1
      }
    }
    var w = W.texToWorld(t.x, t.y)
    var rr = Math.sqrt(w.x * w.x + w.z * w.z)
    if (rr <= W.starterShapeRadius(w.x, w.z)) return W.starterZoneOf(w.x, w.z)
    return -1
  }
  // 호버 구역 결정 — 상단 구역 칩 → 구역 카드/팝업/배율 칩은 제외 → 마커·라벨이 가리키는 구역 → 커서 아래 구역
  function hoverZoneAt(mx, my) {
    if (!hit(mx, my, VX, VY, VW, VH)) return -1
    var i
    var cr = st.chipRects
    for (i = 0; i < cr.length; i++) {
      if (hit(mx, my, cr[i].x, cr[i].y, cr[i].w, cr[i].h)) return cr[i].id
    }
    if (hit(mx, my, ZX, ZY, ZW, ZH)) return -1
    if (st.hoverPoi) {
      var poi = W.poiById(st.hoverPoi)
      if (poi) {
        if (poi.type === 'village') return 0
        return poi.zone
      }
    }
    if (st.selPoi) {
      var pr = popupRect()
      if (hit(mx, my, pr.x, pr.y, pr.w, pr.h)) return -1
    }
    return zoneAtScreen(mx, my)
  }
  // 구역 경계 폴리곤을 화면 좌표로 — mapPoint 로 텍스처(외해 미니 인셋 포함)에 투영한 뒤 texToScreen
  function zoneScreenRings(zid) {
    var rings = ZONE_RINGS[zid]
    if (!rings || !rings.length) return []
    var out = []
    var s = viewScale()
    var r, i
    for (r = 0; r < rings.length; r++) {
      var ring = rings[r]
      var sp = []
      for (i = 0; i < ring.length; i++) {
        var t = mapPoint(ring[i][0], ring[i][1])
        sp.push({ x: VX + VW / 2 + (t.x - st.camX) * s, y: VY + VH / 2 + (t.y - st.camY) * s })
      }
      out.push(sp)
    }
    return out
  }
  // 반투명 폴리곤 채움 — 스캔라인(2px 줄) 으로 가로 구간을 채운다
  function fillPolyScreen(g, pts, col) {
    var n = pts.length
    if (n < 3) return
    var i, k
    var minY = 1e9, maxY = -1e9
    for (i = 0; i < n; i++) {
      if (pts[i].y < minY) minY = pts[i].y
      if (pts[i].y > maxY) maxY = pts[i].y
    }
    var y0 = Math.max(VY, Math.floor(minY))
    var y1 = Math.min(VY + VH - 2, Math.floor(maxY))
    if (y1 < y0) return
    var xs = []
    for (var y = y0; y <= y1; y += 2) {
      var yc = y + 1
      xs.length = 0
      for (i = 0; i < n; i++) {
        var a = pts[i], b = pts[(i + 1) % n]
        if ((a.y <= yc && b.y > yc) || (b.y <= yc && a.y > yc)) {
          xs.push(a.x + (yc - a.y) * (b.x - a.x) / (b.y - a.y))
        }
      }
      if (xs.length < 2) continue
      xs.sort(function (p, q) { return p - q })
      for (k = 0; k + 1 < xs.length; k += 2) {
        var xa = Math.max(VX, Math.floor(xs[k]))
        var xb = Math.min(VX + VW, Math.ceil(xs[k + 1]))
        if (xb > xa) fillRect(g, xa, y, xb - xa, 2, col)
      }
    }
  }
  // 굵은 폴리곤 외곽선 — 변을 step px 간격으로 찍어 width×width 사각형으로 잇는다(반올림한 중심을 공유해 층끼리 대칭)
  function strokePolyScreen(g, pts, col, width, step) {
    var n = pts.length
    if (n < 2) return
    var w = Math.max(1, Math.round(width))
    var half = Math.floor(w / 2)
    for (var i = 0; i < n; i++) {
      var a = pts[i], b = pts[(i + 1) % n]
      var dx = b.x - a.x, dy = b.y - a.y
      var len = Math.sqrt(dx * dx + dy * dy)
      if (len < 0.001) continue
      if ((a.x < VX - 6 && b.x < VX - 6) || (a.x > VX + VW + 6 && b.x > VX + VW + 6) ||
          (a.y < VY - 6 && b.y < VY - 6) || (a.y > VY + VH + 6 && b.y > VY + VH + 6)) continue
      var cnt = Math.max(1, Math.ceil(len / step))
      for (var k = 0; k < cnt; k++) {
        var t = cnt <= 1 ? 0.5 : (k / (cnt - 1))
        var x = a.x + dx * t, y = a.y + dy * t
        if (x < VX - 4 || x > VX + VW + 4 || y < VY - 4 || y > VY + VH + 4) continue
        fillRect(g, Math.round(x) - half, Math.round(y) - half, w, w, col)
      }
    }
  }
  // 호버한 구역만 — 약한 반투명 채움(구역 색을 밝힌 은은한 빛) + 은빛 글로우 + 어두운 대비선 + 밝은 은백 코어
  function drawZoneHighlight(g, zid, now) {
    var rings = zoneScreenRings(zid)
    if (!rings.length) return
    var zinfo = W.zoneById(zid)
    var pulse = 0.5 + 0.5 * Math.sin(now * 0.006)
    var fillCol = (0x3AFFFFFF | 0)
    if (zinfo && zinfo.color) {
      var lite = mixColor(zinfo.color, (0xFFFFFFFF | 0), 0.52)
      fillCol = (((0x3A) << 24) | (lite & 0x00FFFFFF)) | 0
    }
    var glowA = Math.round(66 + pulse * 48)
    var glowCol = (((glowA << 24) | 0x00D6E4FF)) | 0
    var shadowCol = (0xB80C141E | 0)
    var coreCol = (0xFFF6F9FF | 0)
    var coreHi = (0xFFFFFFFF | 0)
    var r
    for (r = 0; r < rings.length; r++) fillPolyScreen(g, rings[r], fillCol)
    for (r = 0; r < rings.length; r++) strokePolyScreen(g, rings[r], glowCol, 6, 1.5)
    for (r = 0; r < rings.length; r++) strokePolyScreen(g, rings[r], shadowCol, 4, 1.0)
    for (r = 0; r < rings.length; r++) strokePolyScreen(g, rings[r], coreCol, 2, 1.0)
    for (r = 0; r < rings.length; r++) strokePolyScreen(g, rings[r], coreHi, 1, 1.0)
  }
  function drawNavRoute(g) {
    if (!st.nav.on || st.dim !== W.DIM) return
    var np = navPoiObj()
    if (!np) return
    var t = worldToScreen(np.x, np.z)
    var p = worldToScreen(st.px, st.pz)
    var dx = t.x - p.x, dy = t.y - p.y
    var dist = Math.sqrt(dx * dx + dy * dy)
    if (dist < 6) return
    var steps = Math.min(90, Math.max(2, Math.floor(dist / 5)))
    for (var i = 1; i < steps; i += 2) {
      var f = i / steps
      var x = Math.round(p.x + dx * f), y = Math.round(p.y + dy * f)
      if (x < VX + 1 || x > VX + VW - 1 || y < VY + 1 || y > VY + VH - 1) continue
      fillRect(g, x, y, 2, 2, C.outline)
      fillRect(g, x, y, 1, 1, C.goldHi)
    }
  }
  function drawPlayerPin(g, font) {
    if (st.dim !== W.DIM) return
    var sp = worldToScreen(st.px, st.pz)
    var sx = Math.round(sp.x), sy = Math.round(sp.y)
    if (sx < VX - 10 || sx > VX + VW + 10 || sy < VY - 10 || sy > VY + VH + 10) return
    if (!txBlit(g, 'mk_player', sx - 8, sy - 15, 16, 16, 0, 0, 16, 16)) {
      fillRect(g, sx - 3, sy - 8, 6, 6, C.ink)
      fillRect(g, sx - 2, sy - 7, 4, 4, (0xFF5FD0FF | 0))
    }
  }
  function drawZoneCard(g, font, push) {
    fillRect(g, ZX, ZY, ZW, ZH, C.overlay)
    boxBorder(g, ZX, ZY, ZW, ZH, C.overlayEdge)
    fillRect(g, ZX + 1, ZY + 1, ZW - 2, 1, (0x33FFF7E8 | 0))
    drawStr(g, font, '구역', ZX + 6, ZY + 4, C.goldHi, false)
    var inR = (st.dim === W.DIM)
    var curZone = inR ? st.zone : 0
    var x = ZX + 28
    var chipRects = []
    for (var i = 1; i < W.ZONES.length; i++) {
      var z = W.ZONES[i]
      var cur = (curZone === z.id)
      var tw = strW(font, z.shell)
      var chipHov = (st.hoverZone === z.id)
      if (cur) {
        fillRect(g, x - 2, ZY + 2, tw + 18, 11, (0xCC506B3E | 0))
        boxBorder(g, x - 2, ZY + 2, tw + 18, 11, C.sageHi)
      } else if (chipHov) {
        fillRect(g, x - 2, ZY + 2, tw + 18, 11, (0x992C3A2C | 0))
        boxBorder(g, x - 2, ZY + 2, tw + 18, 11, (0xFFB9C4D6 | 0))
      }
      fillRect(g, x, ZY + 4, 7, 7, C.outline)
      fillRect(g, x + 1, ZY + 5, 5, 5, z.color)
      drawStr(g, font, z.shell, x + 10, ZY + 4, (cur || chipHov) ? C.offwhite : (0xFFD8D2C4 | 0), false)
      chipRects.push({ id: z.id, x: x - 2, y: ZY + 1, w: tw + 18, h: 13 })
      x += tw + 22
    }
    st.chipRects = chipRects
    // 배율 칩 — − 100% ＋ (칩 가운데를 누르면 처음 배율로)
    var zbw = 78, zbx = ZX + ZW - zbw - 3, zby = ZY + 3, zbh = 11
    fillRect(g, zbx, zby, zbw, zbh, (0xCC0F1722 | 0))
    boxBorder(g, zbx, zby, zbw, zbh, (0x88B9C4D6 | 0))
    drawCenter(g, font, '-', zbx + 7, zby + 2, C.offwhite, false)
    drawCenter(g, font, Math.round(st.zoom * 100) + '%', zbx + 39, zby + 2, (0xFFFFE58A | 0), false)
    drawCenter(g, font, '+', zbx + zbw - 7, zby + 2, C.offwhite, false)
    push(zbx, zby, 15, zbh, 'zoom_out')
    push(zbx + 16, zby, 46, zbh, 'zoom_reset')
    push(zbx + 63, zby, 15, zbh, 'zoom_in')
    var zc = W.ZONES[curZone] || W.ZONES[1]
    var line2 = inR
      ? (zc.shell + ' · ' + zc.name + '  (권장 ' + zc.lvText + ')')
      : 'RRPG 차원에서 현재 구역이 표시됩니다 · 4구역 (Lv.1~4 / 5~9 / 10~14 / 15~20)'
    drawStr(g, font, fit(font, line2, ZW - 14), ZX + 7, ZY + 15, inR ? C.goldHi : (0xFFD8D2C4 | 0), false)
  }
  function drawLegend(g, font) {
    if (!txNine(g, 'frame', N9.card, LX, LY, LW, LH)) {
      fillRect(g, LX, LY, LW, LH, C.card)
      boxBorder(g, LX, LY, LW, LH, C.line)
    }
    var items = [
      { key: 'mk_village', label: '마을', col: C.gold },
      { key: 'mk_hunt', label: '사냥터', col: C.sageHi },
      { key: 'mk_portal', label: '포탈', col: (0xFFB98BE0 | 0) },
      { key: 'mk_boss', label: '보스', col: C.redHi },
      { key: 'mk_player', label: '내 위치', col: (0xFF7FD0FF | 0) },
      { key: 'mk_flag', label: '길 안내', col: C.goldHi },
      { key: '', label: '구역 테두리', col: (0xFFF6F9FF | 0) }
    ]
    var x = LX + 8
    var y = LY + 4
    for (var i = 0; i < items.length; i++) {
      var it = items[i]
      if (!it.key) {
        // 구역 호버 테두리 — 은백 외곽선 사각형
        fillRect(g, x + 1, y + 1, 9, 9, (0xFF283040 | 0))
        boxBorder(g, x + 1, y + 1, 9, 9, it.col)
      } else if (!txBlit(g, it.key, x, y, 11, 11, 0, 0, 16, 16)) {
        fillRect(g, x + 1, y + 1, 9, 9, C.ink)
        fillRect(g, x + 2, y + 2, 7, 7, it.col)
      }
      drawStr(g, font, it.label, x + 14, y + 2, C.ink, false)
      x += 14 + strW(font, it.label) + 10
    }
    var hint = '휠: 확대/축소 · 드래그: 이동 · 클릭: 장소 · 더블클릭: 이동/리셋 · R: 리셋 · ESC: 닫기'
    drawStr(g, font, fit(font, hint, LW - 14), LX + 8, LY + 17, C.inkSoft, false)
  }

  // ══════════════════════════════════════════════════════════════
  // 9. 팝업 · 툴팁 · 토스트
  // ══════════════════════════════════════════════════════════════
  function drawButton(g, font, x, y, w, h, label, style, disabled, active) {
    var bg = C.parchment
    var fg = C.ink
    var bd = C.edgeDark
    if (style === 'primary') { bg = C.sage; fg = C.offwhite; bd = C.sageDk }
    if (active) { bg = C.gold; fg = C.inkBrown; bd = C.goldDk }
    if (disabled) { bg = C.disabled; fg = C.disabledTxt; bd = (0xFF9A917F | 0) }
    fillRect(g, x, y, w, h, bg)
    boxBorder(g, x, y, w, h, bd)
    fillRect(g, x + 1, y + 1, w - 2, 1, mixColor(bg, C.white, 0.45))
    fillRect(g, x + 1, y + h - 1, w - 2, 1, mixColor(bg, C.edgeDark, 0.45))
    drawCenter(g, font, label, x + w / 2, y + Math.round((h - 7) / 2), fg, false)
  }
  function lvTitleOf(poi) {
    if (poi.type === 'hunt' || poi.type === 'boss') {
      if (poi.lvMin === poi.lvMax) return '적정 레벨 Lv ' + poi.lvMin
      return '적정 레벨 Lv ' + poi.lvMin + '~' + poi.lvMax
    }
    if (poi.type === 'village') return '안전지대 · Lv 1~20'
    return poi.lvText
  }
  function zoneLvLine(z) {
    if (!z) return ''
    if (z.id === 0) return '안전지대 · Lv 1~20'
    if (z.lvMin === z.lvMax) return '적정 레벨 Lv ' + z.lvMin
    return '적정 레벨 Lv ' + z.lvMin + '~' + z.lvMax
  }
  function popupRect() {
    var PW = 306
    var PH = st.selInfo ? 92 : 78
    return { x: Math.round(VX + (VW - PW) / 2), y: Math.round(VY + VH - PH - 8), w: PW, h: PH }
  }
  function statusTextOf(poi) {
    if (poi.type === 'village') return { t: '안전지대 — 언제든 바로 이동할 수 있습니다', c: C.sageDeep }
    if (poi.type === 'portal') return { t: '우클릭하면 안전구역 마을 중앙 광장으로 돌아오는 귀환 포탈입니다', c: C.sageDeep }
    if (isVisited(poi.id)) return { t: '방문 완료 — 바로 이동할 수 있습니다', c: C.sageDeep }
    return { t: '한 번 가 본 뒤부터 이동할 수 있습니다', c: C.red }
  }
  function drawPopup(g, font, mx, my, push) {
    var poi = selPoiObj()
    if (!poi) return
    var pr = popupRect()
    var PW = pr.w, PH = pr.h
    var px = pr.x
    var py = pr.y
    // 그림자 + 양피지 카드
    fillRect(g, px + 3, py + 3, PW, PH, C.shadow)
    fillRect(g, px, py, PW, PH, C.parchment)
    boxBorder(g, px, py, PW, PH, C.edgeDark)
    fillRect(g, px + 1, py + 1, PW - 2, 1, C.parchmentHi)
    boxBorder(g, px + 2, py + 2, PW - 4, PH - 4, (0x556E6654 | 0))
    // 제목 줄 — 이름 + 적정 레벨
    if (!txMarker(g, markerKeyOf(poi), px + 14, py + 13, 14)) fallbackMarker(g, poi, px + 14, py + 13)
    drawStr(g, font, fit(font, poi.name, 150), px + 25, py + 8, C.inkBrown, false)
    drawRight(g, font, lvTitleOf(poi), px + PW - 10, py + 8, C.inkGold, false)
    // 상태 줄 (또는 정보 본문)
    if (st.selInfo) {
      var lines = wrapText(font, poi.desc || '', PW - 24, 2)
      drawStr(g, font, poi.zoneName + ' · ' + poi.x + ', ' + poi.z, px + 12, py + 21, C.inkGold, false)
      for (var i = 0; i < lines.length; i++) drawStr(g, font, lines[i], px + 12, py + 32 + i * 10, C.inkSoft, false)
    } else {
      var stt = statusTextOf(poi)
      drawStr(g, font, fit(font, stt.t, PW - 24), px + 12, py + 23, stt.c, false)
    }
    // 버튼 4개 — 취소 · 정보 · 길 안내 · 이동
    var bw = 66, bh = 18, gap = 5
    var total = bw * 4 + gap * 3
    var bx0 = Math.round(px + (PW - total) / 2)
    var by = py + PH - bh - 8
    var warpOk = canWarp(poi)
    var btns = [
      { label: '취소', act: 'pop_cancel', disabled: false, active: false, style: 'normal' },
      { label: '정보', act: 'pop_info', disabled: false, active: !!st.selInfo, style: 'normal' },
      { label: '길 안내', act: 'pop_nav', disabled: false, active: false, style: 'primary' },
      { label: '이동', act: 'pop_warp', disabled: !warpOk, active: false, style: 'normal' }
    ]
    for (var b = 0; b < btns.length; b++) {
      var bx = bx0 + b * (bw + gap)
      var hover = hit(mx, my, bx, by, bw, bh)
      var bn = btns[b]
      drawButton(g, font, bx, by, bw, bh, bn.label, bn.style, bn.disabled, bn.active || (hover && !bn.disabled))
      push(bx, by, bw, bh, bn.act)
    }
  }
  function drawHoverTip(g, font, mx, my) {
    if (st.selPoi) return
    var l1 = '', l2 = '', poi = null, zinfo = null
    if (st.hoverPoi) {
      poi = W.poiById(st.hoverPoi)
      if (poi) { l1 = poi.name; l2 = lvTitleOf(poi) }
    }
    if (!l1 && st.hoverZone >= 0) {
      zinfo = W.zoneById(st.hoverZone)
      if (zinfo) {
        // 0 = 안전구역 마을(모험가 마을) · 1~4 = 구역 이름 (사진 3·4 구도)
        if (zinfo.id === 0) l1 = zinfo.name
        else l1 = zinfo.shell + ' · ' + zinfo.name
        l2 = zoneLvLine(zinfo)
      }
    }
    if (!l1) return
    // 짙은 남회색 카드 + 은빛 테두리 + 왼쪽 아이콘 틀 (사진 3·4 구도)
    var icon = 17
    var tw = Math.max(strW(font, l1), strW(font, l2))
    var w = tw + 16 + icon + 10
    if (w < 112) w = 112
    var h = 32
    var tx = Math.round(mx + 14), ty = Math.round(my + 12)
    if (tx + w > VX + VW - 4) tx = Math.round(mx - w - 12)
    if (ty + h > VY + VH - 4) ty = Math.round(my - h - 10)
    if (tx < VX + 4) tx = VX + 4
    if (ty < VY + 4) ty = VY + 4
    fillRect(g, tx + 2, ty + 2, w, h, (0x66000000 | 0))
    fillRect(g, tx, ty, w, h, (0xF41E2836 | 0))
    boxBorder(g, tx, ty, w, h, (0xFFD6DEEB | 0))
    fillRect(g, tx + 1, ty + 1, w - 2, 1, (0x55FFFFFF | 0))
    fillRect(g, tx + 6, ty + 7, icon, icon, (0xCC0F1722 | 0))
    boxBorder(g, tx + 6, ty + 7, icon, icon, (0xFFB9C4D6 | 0))
    if (poi) {
      if (!txMarker(g, markerKeyOf(poi), tx + 6 + 9, ty + 7 + 9, 14)) fallbackMarker(g, poi, tx + 6 + 9, ty + 7 + 9)
    } else if (zinfo) {
      fillRect(g, tx + 10, ty + 11, 9, 9, zinfo.color || C.sageHi)
      boxBorder(g, tx + 10, ty + 11, 9, 9, C.outline)
    }
    var textX = tx + 6 + icon + 6
    drawStr(g, font, l1, textX, ty + 7, C.white, true)
    drawStr(g, font, l2, textX, ty + 19, (0xFFD6DEEB | 0), false)
  }
  function drawToast(g, font) {
    if (!st.msg) return
    if (Date.now() - st.msgAt > 4000) return
    var w = Math.min(VW - 20, strW(font, st.msg) + 20)
    var x = Math.round(VX + (VW - w) / 2)
    var y = VY + VH - 24
    fillRect(g, x, y, w, 16, (0xEE1A2530 | 0))
    boxBorder(g, x, y, w, 16, st.msgOk ? C.sageHi : C.redHi)
    drawStr(g, font, fit(font, st.msg, w - 12), x + 6, y + 4, st.msgOk ? (0xFFB8F0A8 | 0) : (0xFFFF9A8F | 0), false)
  }

  // ══════════════════════════════════════════════════════════════
  // 10. 한 프레임 그리기
  // ══════════════════════════════════════════════════════════════
  function drawAll(g, font, mx, my, push) {
    drawWindow(g)
    drawDock(g, font, mx, my, push)
    drawHeader(g, font, mx, my, push)

    // 이번 프레임 호버 — 장소(마커·이름 라벨) 와 구역(경계 하이라이트·툴팁)을 먼저 판정한다
    st.hoverPoi = hoverPoiAt(mx, my)
    st.hoverZone = hoverZoneAt(mx, my)

    // 지도 뷰포트 (스크롤 리전 안에서 자른다)
    var scissor = false
    try { if (typeof g.enableScissor === 'function') { g.enableScissor(VX, VY, VX + VW, VY + VH); scissor = true } } catch (eSc) { scissor = false }
    drawMapTexture(g)
    if (st.hoverZone >= 0) drawZoneHighlight(g, st.hoverZone, Date.now())
    drawNavRoute(g)
    drawMarkers(g, font, mx, my)
    drawPlayerPin(g, font)
    drawLabels(g, font)
    if (scissor) { try { g.disableScissor() } catch (eSc2) {} }
    // 뷰포트 테두리 (지도 위에 덮지 않도록 프레임만)
    boxBorder(g, VX, VY, VW, VH, C.edgeDark)
    boxBorder(g, VX + 1, VY + 1, VW - 2, VH - 2, (0x33FFF7E8 | 0))
    // 뷰포트 빈 곳 클릭 = 드래그 시작 / 팝업 닫기 (팝업·버튼보다 먼저 넣어야 버튼이 위에 온다)
    push(VX, VY, VW, VH, 'map_area')
    drawZoneCard(g, font, push)
    drawLegend(g, font)
    drawToast(g, font)
    drawPopup(g, font, mx, my, push)
    drawHoverTip(g, font, mx, my)
  }

  // ══════════════════════════════════════════════════════════════
  // 11. 입력
  // ══════════════════════════════════════════════════════════════
  function markerAt(mx, my) {
    // 가장 가까운 마커 우선 (축소 시 마을·포탈이 붙어 보여도 정확히 고른다)
    var best = null, bestD = 11 * 11
    for (var i = 0; i < markers.length; i++) {
      var m = markers[i]
      var d2 = (mx - m.x) * (mx - m.x) + (my - m.y) * (my - m.y)
      if (d2 <= bestD) { bestD = d2; best = m.poi }
    }
    return best
  }
  function openPopup(poi) {
    st.selPoi = poi.id
    st.selInfo = false
  }
  function closePopup() {
    st.selPoi = ''
    st.selInfo = false
  }
  function doWarp(poi) {
    if (!poi) return
    if (!canWarp(poi)) {
      toast('한 번 가 본 뒤부터 이동할 수 있습니다 — [길 안내]로 먼저 찾아가 보세요.', false)
      playClick()
      return
    }
    sendAct({ act: 'warp', poi: poi.id })
    playClick()
    closePopup()
    closeScreen()
  }
  function doNav(poi) {
    if (!poi) return
    sendAct({ act: 'nav', poi: poi.id })
    playClick()
    closePopup()
    closeScreen()
  }
  function onTabClick(id) {
    var t = String(id || '')
    playClick()
    try {
      if (MCORE && MCORE.cli && typeof MCORE.cli.openTab === 'function') {
        if (MCORE.cli.openTab(t)) return
      }
    } catch (e0) {}
    closeScreen()
  }
  function clickMarker(poi) {
    if (!poi) return
    var now = Date.now()
    var dbl = st.lastClick.poi === poi.id && (now - st.lastClick.at) <= 450
    if (dbl) {
      st.lastClick = { poi: '', at: 0 }
      if (canWarp(poi)) { doWarp(poi); return }
      openPopup(poi)
      toast('한 번 가 본 뒤부터 이동할 수 있습니다 — [길 안내]로 먼저 찾아가 보세요.', false)
      playClick()
      return
    }
    st.lastClick = { poi: poi.id, at: now }
    openPopup(poi)
    playClick()
  }
  function handleAction(action) {
    var a = String(action || '')
    if (a === 'close') { closeScreen(); return }
    if (a === 'tab:menu') { return }
    if (a.indexOf('tab:') === 0) { onTabClick(a.substring(4)); return }
    if (a === 'pop_cancel') { playClick(); closePopup(); return }
    if (a === 'pop_info') { playClick(); st.selInfo = !st.selInfo; return }
    if (a === 'pop_nav') { doNav(selPoiObj()); return }
    if (a === 'pop_warp') { doWarp(selPoiObj()); return }
    if (a === 'zoom_in') { playClick(); zoomStep(1, VX + VW / 2, VY + VH / 2, ZOOM_KEY); return }
    if (a === 'zoom_out') { playClick(); zoomStep(-1, VX + VW / 2, VY + VH / 2, ZOOM_KEY); return }
    if (a === 'zoom_reset') { playClick(); resetView(); return }
  }
  function onMouseClicked(screen, mx, my, button) {
    if (button !== 0) return false
    var L = layout(screen.width, screen.height)
    var vx = (mx - L.ox) / L.k
    var vy = (my - L.oy) / L.k
    var i
    // 클릭 영역 — 뒤에 그려진 것이 위에 있다
    for (i = clicks.length - 1; i >= 0; i--) {
      var c = clicks[i]
      if (!c || !hit(vx, vy, c.x, c.y, c.w, c.h)) continue
      var act = String(c.action || '')
      if (act === 'map_area') {
        // 지도 빈 곳 — 마커면 선택(더블클릭 = 바로 이동), 빈 곳을 빠르게 두 번 누르면(더블클릭) 시야를 처음 배율로 리셋,
        // 한 번 클릭은 드래그 시작(팝업이 열려 있으면 닫기)
        var mk = markerAt(vx, vy)
        if (mk) { clickMarker(mk); return true }
        var nowc = Date.now()
        var am = st.lastMapClick
        if (am && am.at > 0 && (nowc - am.at) <= 340 && Math.abs(vx - am.x) <= 7 && Math.abs(vy - am.y) <= 7) {
          st.lastMapClick = { x: 0, y: 0, at: 0 }
          st.drag = null
          resetView()
          playClick()
          return true
        }
        st.lastMapClick = { x: vx, y: vy, at: nowc }
        st.drag = { on: true, moved: false, lx: vx, ly: vy, sx: vx, sy: vy }
        if (st.selPoi) closePopup()
        return true
      }
      handleAction(act)
      return true
    }
    return false
  }
  function onMouseDragged(screen, mx, my, button, dx, dy) {
    if (!st.drag || !st.drag.on) return false
    var L = layout(screen.width, screen.height)
    var vx = (mx - L.ox) / L.k
    var vy = (my - L.oy) / L.k
    if (Math.abs(vx - st.drag.sx) + Math.abs(vy - st.drag.sy) > 3) st.drag.moved = true
    if (!st.drag.moved) return true
    // 드래그를 시작하면 진행 중이던 줌/리셋 앵커는 놓는다 (카메라를 사용자가 직접 옮기므로)
    st.zoomFocus = null
    var s = viewScale()
    st.camX -= (vx - st.drag.lx) / s
    st.camY -= (vy - st.drag.ly) / s
    clampView()
    st.drag.lx = vx
    st.drag.ly = vy
    return true
  }
  function onMouseReleased(screen, mx, my, button) {
    if (st.drag && st.drag.on) { st.drag.on = false; return true }
    return false
  }
  function onMouseScrolled(screen, mx, my, sx, sy) {
    var L = layout(screen.width, screen.height)
    var vx = (mx - L.ox) / L.k
    var vy = (my - L.oy) / L.k
    if (!hit(vx, vy, VX, VY, VW, VH)) return false
    // 커서 아래 지점을 고정한 채 부드럽게 확대·축소 (0.6x ~ 4.0x)
    if (sy > 0) zoomStep(1, vx, vy)
    else if (sy < 0) zoomStep(-1, vx, vy)
    return true
  }
  function onKeyPressed(key) {
    if (key === 256) {
      if (st.selPoi) { closePopup(); return true }
      closeScreen()
      return true
    }
    if (key === 61 || key === 334) { zoomStep(1, VX + VW / 2, VY + VH / 2, ZOOM_KEY); return true }
    if (key === 45 || key === 333) { zoomStep(-1, VX + VW / 2, VY + VH / 2, ZOOM_KEY); return true }
    if (key === 48 || key === 82) { resetView(); playClick(); return true }
    return false
  }

  // ══════════════════════════════════════════════════════════════
  // 12. 화면 열기 / 닫기
  // ══════════════════════════════════════════════════════════════
  function openScreen() {
    if (currentScreen && mc.screen === currentScreen) return true
    st.selPoi = ''
    st.selInfo = false
    st.drag = null
    st.hoverPoi = ''
    st.hoverZone = -1
    st.lastMapClick = { x: 0, y: 0, at: 0 }
    st.zoomAnimAt = Date.now()
    var scr = new JavaAdapter(McScreen, {
      init: function () { this.super$init() },
      renderBackground: function (g, mx, my, pt) {},
      render: function (g, mx, my, pt) {
        try { this.super$renderBackground(g, mx, my, pt) } catch (eBg) {}
        try { stepZoomAnim(false) } catch (eZ) {}
        var L = layout(this.width, this.height)
        var vmx = (mx - L.ox) / L.k
        var vmy = (my - L.oy) / L.k
        try {
          g.pose().pushPose()
          g.pose().translate(L.ox, L.oy, 0)
          if (L.k !== 1) g.pose().scale(L.k, L.k, 1)
        } catch (eP) {}
        clicks = []
        try {
          var font = null
          try { font = this.font } catch (eF) { font = null }
          if (!font) { try { font = mc.font } catch (eF2) { font = null } }
          var push = function (x, y, w, h, action) { clicks.push({ x: x, y: y, w: w, h: h, action: action }) }
          drawAll(g, font, vmx, vmy, push)
        } catch (eD) {
          console.error(logTag + '그리기 오류: ' + eD)
        }
        try { g.pose().popPose() } catch (ePop) {}
        this.__clicks = clicks
      },
      mouseClicked: function (mx, my, button) {
        try { if (this.super$mouseClicked(mx, my, button)) return true } catch (eS) {}
        try { return onMouseClicked(this, mx, my, button) } catch (e1) { console.error(logTag + '클릭 오류: ' + e1); return false }
      },
      mouseDragged: function (mx, my, button, dx, dy) {
        try { return onMouseDragged(this, mx, my, button, dx, dy) } catch (e2) { return false }
      },
      mouseReleased: function (mx, my, button) {
        try { return onMouseReleased(this, mx, my, button) } catch (e3) { return false }
      },
      mouseScrolled: function (mx, my, sx, sy) {
        try { return onMouseScrolled(this, mx, my, sx, sy) } catch (e4) { return false }
      },
      keyPressed: function (key, sc, mods) {
        try { return onKeyPressed(key) } catch (e6) { return false }
      },
      isPauseScreen: function () { return false },
      onClose: function () {
        if (currentScreen === this) currentScreen = null
        try { this.super$onClose() } catch (eC) { try { mc.setScreen(null) } catch (eC2) {} }
      },
      removed: function () {
        if (currentScreen === this) currentScreen = null
      }
    }, Text.of('시작의 섬 모험 지도'))
    currentScreen = scr
    st.openedAt = Date.now()
    st.drag = null
    hb.screen = null
    try { mc.setScreen(scr) } catch (e) {
      console.error(logTag + '화면 열기 실패: ' + e)
      currentScreen = null
      return false
    }
    return true
  }
  function closeScreen() {
    try { mc.setScreen(null) } catch (e) {}
    currentScreen = null
    st.drag = null
  }
  function requestOpen() {
    sendAct({ act: 'open' })
    openScreen()
    return true
  }

  // ══════════════════════════════════════════════════════════════
  // 13. 서버 상태 수신 · 주기 갱신
  // ══════════════════════════════════════════════════════════════
  NetworkEvents.dataReceived('rrpg:map_state', function (event) {
    try {
      var d = null
      try { d = event.data } catch (eD) { d = null }
      applyState(d)
    } catch (e) { console.error(logTag + '상태 처리 오류: ' + e) }
  })
  try {
    ClientEvents.tick(function (event) {
      if (!currentScreen) { hb.screen = null; return }
      var cur = null
      try { cur = mc.screen } catch (eA) { cur = null }
      if (cur !== currentScreen) { hb.screen = null; return }
      var now = Date.now()
      if (hb.screen !== cur) {
        hb.screen = cur
        hb.lastSent = 0
      }
      if ((now - st.lastStateAt) >= 2500 && (now - hb.lastSent) >= 2000) {
        hb.lastSent = now
        sendAct({ act: 'refresh' })
      }
    })
  } catch (eHb) {
    console.error(logTag + 'tick 응답 감시 등록 실패: ' + eHb)
  }

  // 클라 다리 (다른 스크립트 · NavPing · QA 용)
  W.cli.open = requestOpen
  W.cli.close = closeScreen
  W.cli.state = function () { return st }
  W.cli.debug = {
    openScreen: function () { return openScreen() },
    layout: function () { if (mc.screen) layout(mc.screen.width, mc.screen.height); return LAY },
    viewport: function () { return { x: VX, y: VY, w: VW, h: VH, legendY: LY, legendX: LX, legendW: LW, legendH: LH, winX: WX, winW: WW, winH: WH } },
    zoneCard: function () { return { x: ZX, y: ZY, w: ZW, h: ZH } },
    clicks: function () { return currentScreen && currentScreen.__clicks ? currentScreen.__clicks : [] },
    markers: function () { return markers },
    zoom: function () { return st.zoom },
    zoomTarget: function () { return st.zoomTarget },
    zoomAnimAt: function () { return st.zoomAnimAt },
    zoomRange: function () { return { min: ZOOM_MIN, max: ZOOM_MAX, base: ZOOM_BASE, wheel: ZOOM_WHEEL, key: ZOOM_KEY, stops: ZOOMS } },
    viewScale: function () { return viewScale() },
    worldToScreen: function (wx, wz) { return worldToScreen(wx, wz) },
    mapPoint: function (wx, wz) { return mapPoint(wx, wz) },
    texToScreen: function (tx, ty) { return texToScreen(tx, ty) },
    screenToTex: function (vx, vy) { return screenToTex(vx, vy) },
    setZoom: function (i) { setZoom(i) },
    zoomTo: function (z, vx, vy) { zoomTo(z, vx, vy) },
    zoomStep: function (dir, vx, vy, factor) { zoomStep(dir, vx, vy, factor) },
    stepZoomAnim: function (snap) { stepZoomAnim(!!snap) },
    resetView: function () { resetView() },
    snapView: function () { snapView() },
    hoverZone: function () { return st.hoverZone },
    hoverPoi: function () { return st.hoverPoi },
    zoneRings: function () { return ZONE_RINGS },
    zoneAtScreen: function (vx, vy) { return zoneAtScreen(vx, vy) },
    zoneScreenRings: function (zid) { return zoneScreenRings(zid) },
    labelRects: function () { return st.labelRects },
    chipRects: function () { return st.chipRects },
    popupRect: function () { return popupRect() }
  }

  console.info(logTag + '클라 v1 준비 완료 (인벤 통합 512×302 + 7탭 독 · 시작 섬 1:1 지도 PNG · 마커 11 · 팝업 취소/정보/길 안내/이동 · 부드러운 휠 줌 0.6x~4.0x·드래그 · 구역 호버 경계 테두리+툴팁)')
})()
