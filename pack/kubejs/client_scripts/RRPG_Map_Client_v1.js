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
//   · 휠 줌 · 드래그 이동 · 더블클릭 바로 이동 · ESC 닫기 · 3D 위치 핑(RRPG_NavPing_Client_v1)과 st.nav 공유.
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
  var ZOOMS = [1.0, 1.5, 2.2, 3.2, 4.6]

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
    zoomIdx: 0, camX: TEX_SIZE / 2, camY: TEX_SIZE / 2,
    selPoi: '', selInfo: false, hoverPoi: '',
    drag: null,
    msg: '', msgOk: true, msgAt: 0,
    lastClick: { poi: '', at: 0 },
    lastStateAt: 0, openedAt: 0
  }
  var currentScreen = null
  var hb = { screen: null, lastSent: 0 }
  var clicks = []
  var markers = []
  var errLogged = false

  function zoomNow() { return ZOOMS[st.zoomIdx] || 1 }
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
  function resetView() {
    st.zoomIdx = 0
    st.camX = TEX_SIZE / 2
    st.camY = TEX_SIZE / 2
    clampView()
  }
  function setZoom(idx, aroundVx, aroundVy) {
    var ni = Math.max(0, Math.min(ZOOMS.length - 1, idx))
    if (ni === st.zoomIdx) return
    var before = null
    if (aroundVx !== undefined && aroundVy !== undefined) before = screenToTex(aroundVx, aroundVy)
    st.zoomIdx = ni
    if (before) {
      var after = screenToTex(aroundVx, aroundVy)
      st.camX += before.x - after.x
      st.camY += before.y - after.y
    }
    clampView()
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
      var hov = (sx - mx) * (sx - mx) + (sy - my) * (sy - my) <= r * r
      if (hov) st.hoverPoi = poi.id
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
    for (i = 0; i < cand.length; i++) {
      var mm = cand[i].m
      var poi = mm.poi
      var text = poi.name
      var tw = strW(font, text)
      var th2 = 9
      // 선택 팝업이 열려 있으면 선택된 마커 라벨은 팝업이 대신한다
      if (st.selPoi && poi.id === st.selPoi) continue
      // 가까이 확대하지 않았으면 모든 사냥터 라벨을 줄이고 주요 장소만 (겹침 방지)
      if (st.zoomIdx === 0 && poi.type !== 'village' && poi.type !== 'portal' && poi.type !== 'boss' && poi.id !== st.hoverPoi) continue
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
      var col = C.label
      if (poi.type === 'village') col = (0xFFFFE58A | 0)
      else if (poi.type === 'portal') col = (0xFFE2C8FF | 0)
      else if (poi.type === 'boss') col = (0xFFFF8C7A | 0)
      drawLabelOutlined(g, font, text, put.x, put.y, col)
    }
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
  function drawZoneCard(g, font) {
    fillRect(g, ZX, ZY, ZW, ZH, C.overlay)
    boxBorder(g, ZX, ZY, ZW, ZH, C.overlayEdge)
    fillRect(g, ZX + 1, ZY + 1, ZW - 2, 1, (0x33FFF7E8 | 0))
    drawStr(g, font, '구역', ZX + 6, ZY + 4, C.goldHi, false)
    var inR = (st.dim === W.DIM)
    var curZone = inR ? st.zone : 0
    var x = ZX + 28
    for (var i = 1; i < W.ZONES.length; i++) {
      var z = W.ZONES[i]
      var cur = (curZone === z.id)
      var tw = strW(font, z.shell)
      if (cur) {
        fillRect(g, x - 2, ZY + 2, tw + 18, 11, (0xCC506B3E | 0))
        boxBorder(g, x - 2, ZY + 2, tw + 18, 11, C.sageHi)
      }
      fillRect(g, x, ZY + 4, 7, 7, C.outline)
      fillRect(g, x + 1, ZY + 5, 5, 5, z.color)
      drawStr(g, font, z.shell, x + 10, ZY + 4, cur ? C.offwhite : (0xFFD8D2C4 | 0), false)
      x += tw + 22
    }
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
      { key: 'mk_flag', label: '길 안내', col: C.goldHi }
    ]
    var x = LX + 8
    var y = LY + 4
    for (var i = 0; i < items.length; i++) {
      var it = items[i]
      if (!txBlit(g, it.key, x, y, 11, 11, 0, 0, 16, 16)) {
        fillRect(g, x + 1, y + 1, 9, 9, C.ink)
        fillRect(g, x + 2, y + 2, 7, 7, it.col)
      }
      drawStr(g, font, it.label, x + 14, y + 2, C.ink, false)
      x += 14 + strW(font, it.label) + 10
    }
    var hint = '휠: 확대/축소 · 드래그: 이동 · 클릭: 장소 선택 · 더블클릭: 바로 이동 · ESC: 닫기'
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
    if (poi.type === 'hunt') {
      if (poi.lvMin === poi.lvMax) return '적정 레벨 Lv.' + poi.lvMin
      return '적정 레벨 Lv.' + poi.lvMin + '~' + poi.lvMax
    }
    if (poi.type === 'boss') return '보스 텔포진'
    return poi.lvText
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
    var PW = 306
    var PH = st.selInfo ? 92 : 78
    var px = Math.round(VX + (VW - PW) / 2)
    var py = Math.round(VY + VH - PH - 8)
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
    if (st.selPoi || !st.hoverPoi) return
    var poi = W.poiById(st.hoverPoi)
    if (!poi) return
    var l1 = poi.name
    var l2 = lvTitleOf(poi)
    var w = Math.max(strW(font, l1), strW(font, l2)) + 16
    if (w < 84) w = 84
    var h = 30
    var tx = Math.round(mx + 12), ty = Math.round(my + 10)
    if (tx + w > VX + VW - 4) tx = Math.round(mx - w - 10)
    if (ty + h > VY + VH - 4) ty = Math.round(my - h - 8)
    if (tx < VX + 4) tx = VX + 4
    if (ty < VY + 4) ty = VY + 4
    fillRect(g, tx, ty, w, h, (0xF02A3346 | 0))
    boxBorder(g, tx, ty, w, h, (0xFFB9C4D6 | 0))
    fillRect(g, tx + 1, ty + 1, w - 2, 1, (0x44FFFFFF | 0))
    drawStr(g, font, l1, tx + 8, ty + 5, C.white, true)
    drawStr(g, font, l2, tx + 8, ty + 16, (0xFFD6DCE8 | 0), false)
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

    // 지도 뷰포트 (스크롤 리전 안에서 자른다)
    var scissor = false
    try { if (typeof g.enableScissor === 'function') { g.enableScissor(VX, VY, VX + VW, VY + VH); scissor = true } } catch (eSc) { scissor = false }
    st.hoverPoi = ''
    // 뷰포트 안쪽 마커 호버 판정을 위해 먼저 마커를 그린다
    drawMapTexture(g)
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
    drawZoneCard(g, font)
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
        // 지도 빈 곳 — 마커면 선택, 아니면 드래그 시작 (팝업이 열려 있으면 닫기)
        var mk = markerAt(vx, vy)
        if (mk) { clickMarker(mk); return true }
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
    if (sy > 0) setZoom(st.zoomIdx + 1, vx, vy)
    else if (sy < 0) setZoom(st.zoomIdx - 1, vx, vy)
    return true
  }
  function onKeyPressed(key) {
    if (key === 256) {
      if (st.selPoi) { closePopup(); return true }
      closeScreen()
      return true
    }
    if (key === 61 || key === 334) { setZoom(st.zoomIdx + 1, VX + VW / 2, VY + VH / 2); return true }
    if (key === 45 || key === 333) { setZoom(st.zoomIdx - 1, VX + VW / 2, VY + VH / 2); return true }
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
    var scr = new JavaAdapter(McScreen, {
      init: function () { this.super$init() },
      renderBackground: function (g, mx, my, pt) {},
      render: function (g, mx, my, pt) {
        try { this.super$renderBackground(g, mx, my, pt) } catch (eBg) {}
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
    layout: function () { return LAY },
    viewport: function () { return { x: VX, y: VY, w: VW, h: VH, legendY: LY, legendX: LX, legendW: LW, legendH: LH, winX: WX, winW: WW, winH: WH } },
    zoneCard: function () { return { x: ZX, y: ZY, w: ZW, h: ZH } },
    clicks: function () { return currentScreen && currentScreen.__clicks ? currentScreen.__clicks : [] },
    markers: function () { return markers },
    zoom: function () { return st.zoomIdx },
    viewScale: function () { return viewScale() },
    worldToScreen: function (wx, wz) { return worldToScreen(wx, wz) },
    mapPoint: function (wx, wz) { return mapPoint(wx, wz) },
    texToScreen: function (tx, ty) { return texToScreen(tx, ty) },
    screenToTex: function (vx, vy) { return screenToTex(vx, vy) },
    setZoom: function (i) { setZoom(i) },
    resetView: function () { resetView() },
    popupRect: function () {
      var PH = st.selInfo ? 92 : 78
      var PW = 306
      return { x: Math.round(VX + (VW - PW) / 2), y: Math.round(VY + VH - PH - 8), w: PW, h: PH }
    }
  }

  console.info(logTag + '클라 v1 준비 완료 (인벤 통합 512×302 + 7탭 독 · 시작 섬 1:1 지도 PNG · 마커 11 · 팝업 취소/정보/길 안내/이동 · 휠 줌·드래그)')
})()
