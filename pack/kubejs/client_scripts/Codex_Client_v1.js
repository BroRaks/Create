// kubejs/client_scripts/Codex_Client_v1.js
// ══════════════════════════════════════════════════════════════════════
//  📖 도감(Codex) — v3 모노 다크 글래스 (RS-A · PF-C · AT-B v2 · ranking_glass · voicegroup_glass 디자인 언어)
//     + 2번 기능: 도감 달성률 마일스톤 (25% / 50% / 75% / 100%) 핀 · 보상 표시
//
//  · 논리 1600×900 캔버스 (ESC-A · PF-C · SKL-C · RS-A · mail_glass 와 같은 캔버스 · 화면에 맞춰 k 배율 · 가운데)
//    창 (70,62) 1460×804 — 반투명 옵시디언 유리(win9) · 왼쪽 다크 독 56×56 탭(차원별 탭 · 메뉴 아래 고정) ·
//    상단 브랜드 필(RAKS CREATE | 도감) · 원형 닫기 ✕(1552,34)
//  · 헤더: 책 아이콘 + '도감' + 현재 도감 배지(생활 = 민트 / RRPG = 골드) + 월드 태그 + 오른쪽 전체 달성률 칩
//  · 마일스톤 띠(168,162 1338×92): 전체 달성률 + 25% · 50% · 75% · 100% 마일스톤 핀/배지
//      (달성 = 민트 체크 핀 · 미달성 = 유리 핀 · 50% [도감 탐구자] · 100% [완전 도감 마스터] 표시)
//  · 3열 본문 (264..838):
//      좌열 — 분류 목록(8/7줄 · 링 · 이름 · %) + '내 도감'(다음 보상 · 진행 바 · 달성률 · 보상 n/4)
//      중열 — 미리보기/상세(미수집 실루엣 + ??? · 처치 수 · 첫 처치 등) + '최근 등록' 16칸
//      우열 — '{분류} 도감' + 검색칸(EditBox) + '못 얻은 것만/미발견만' + 페이지 + 8×4 그리드
//              (몬스터 도감은 8×3 + 상세 상자) + 분류 보상 25/50/100 단계
//  · 모든 blit 은 rawBlit 하나 (enableBlend/defaultBlendFunc/setShaderColor → g.blit → finally 복원)
//    텍스처는 assets/kubejs/textures/gui/codex_glass/ · 없거나 실패하면 코드 폴백(fillRect)
//  · 기능 100% 보존: 차원 분리(생활/RRPG) · 분류/검색/필터/페이지/선택/휠 · 상세 · 최근 등록 ·
//    몬스터 도감(처치 수 · 첫 처치) · 사이드 독 이동 · ESC 두 번 · EditBox 한글 입력 · 소리 4종
//  · 보상 지급 자체는 서버(Codex_Server_v1.js)가 도감 해금/열기 시 1회 자동 지급한다. 이 화면은 진행 상태만 그린다.
//
//  KubeJS Rhino 1.21.1 규칙
//    · 변수는 전부 var (블록 안 let/const 금지) · 8자리 색은 | 0 · 템플릿 리터럴/화살표 금지(IIFE 하나만)
//    · blit 은 11인자 스케일 시그니처만 · drawString 은 6인자 명시 시그니처 + 폴백
//    · g.fill 은 끝점 두 개 → fillRect(g, x, y, w, h, col) 로만
//    · Java 객체(g·font·mc·screen)에 임의 필드 대입 금지
// ══════════════════════════════════════════════════════════════════════
(() => {
  'use strict'

  var CC = (typeof global !== 'undefined' && global) ? global.CodexCore : null
  if (!CC) {
    console.error('[도감] kubejs/startup_scripts/Codex_Shared_v1.js 가 없습니다. 파일을 넣고 게임을 "재시작"하세요.')
    return
  }
  var MC = (typeof global !== 'undefined' && global) ? global.MenuCore : null
  var logTag = '[도감] '

  var McMinecraft = Java.loadClass('net.minecraft.client.Minecraft')
  var mc = McMinecraft.getInstance()
  var McScreen = null
  try { McScreen = Java.loadClass('net.minecraft.client.gui.screens.Screen') } catch (e0) { McScreen = null }
  if (!McScreen) { console.error(logTag + 'Screen 클래스를 읽지 못했습니다.'); return }

  var McSoundEvents = null
  try { McSoundEvents = Java.loadClass('net.minecraft.sounds.SoundEvents') } catch (eS0) { McSoundEvents = null }
  var McSimpleSound = null
  try { McSimpleSound = Java.loadClass('net.minecraft.client.resources.sounds.SimpleSoundInstance') } catch (eS1) { McSimpleSound = null }
  var SysClass = null
  try { SysClass = Java.loadClass('java.lang.System') } catch (eS2) { SysClass = null }
  var McEditBox = null
  try { McEditBox = Java.loadClass('net.minecraft.client.gui.components.EditBox') } catch (eEb) { McEditBox = null }
  var RenderSysCls = null
  try { RenderSysCls = Java.loadClass('com.mojang.blaze3d.systems.RenderSystem') } catch (eRs) { RenderSysCls = null }

  // ══════════════════════════════════════════════════════════════
  // 1. 색 — 모노 다크 글래스 (글자 알파는 어두운 유리 위에 미리 합성)
  // ══════════════════════════════════════════════════════════════
  function argb(a, r, g, b) {
    return (((a & 0xFF) << 24) | ((r & 0xFF) << 16) | ((g & 0xFF) << 8) | (b & 0xFF)) | 0
  }
  function clamp(v, lo, hi) {
    if (!(v >= lo)) return lo
    if (v > hi) return hi
    return v
  }
  var BG_R = 11
  var BG_G = 12
  var BG_B = 15
  function T(r, g, b, a) {
    var k = clamp(a === undefined || a === null ? 1 : a, 0, 1)
    return argb(255, Math.round(r * k + BG_R * (1 - k)), Math.round(g * k + BG_G * (1 - k)),
      Math.round(b * k + BG_B * (1 - k)))
  }
  var WHITE = T(245, 247, 250, 1)
  var MUTED = T(176, 184, 197, 1)
  var FAINT = T(150, 159, 174, 1)
  var SOFT = T(208, 216, 228, 1)
  var EMERALD = T(52, 211, 153, 1)
  var EMERALD_HI = T(110, 231, 183, 1)
  var GOLD = T(240, 200, 120, 1)
  var GOLD_HI = T(255, 228, 165, 1)
  var RED = T(255, 122, 112, 1)
  var RED_SOFT = T(255, 196, 190, 1)
  var AMBER = T(240, 180, 80, 1)
  var BLUE = T(140, 190, 255, 1)
  var DARK_TXT = T(7, 34, 26, 1)
  var WARN_TXT = T(40, 28, 6, 1)
  var SIL_COL = T(148, 158, 174, 0.24)
  var C = {
    ink: WHITE, inkSoft: SOFT, inkFaint: FAINT,
    white: WHITE, green: EMERALD, red: RED, blue: BLUE, amber: AMBER,
    emerald: EMERALD, emeraldHi: EMERALD_HI, gold: GOLD, goldHi: GOLD_HI,
    redSoft: RED_SOFT, soft: SOFT, muted: MUTED, faint: FAINT,
    darkTxt: DARK_TXT, warnTxt: WARN_TXT,
    line: argb(30, 255, 255, 255),
    lineSoft: argb(20, 255, 255, 255),
    dim: argb(150, 4, 5, 7)
  }
  var IC_WHITE = argb(255, 245, 247, 250)
  var IC_SOFT = argb(255, 208, 216, 228)
  var IC_MUTED = argb(255, 176, 184, 197)
  var IC_FAINT = argb(255, 150, 159, 174)
  var IC_EMERALD = argb(255, 110, 231, 183)
  var IC_GOLD = argb(255, 240, 200, 120)
  var IC_GOLD_HI = argb(255, 255, 228, 165)
  var IC_RED = argb(255, 255, 122, 112)
  var IC_DARK = argb(255, 7, 34, 26)

  // ══════════════════════════════════════════════════════════════
  // 2. 화면 배치 — 논리 1600×900
  // ══════════════════════════════════════════════════════════════
  var GW = 1600
  var GH = 900
  var WIN_X = 70
  var WIN_Y = 62
  var WIN_W = 1460
  var WIN_H = 804
  var WIN_X1 = 1530
  var WIN_Y1 = 866
  var DOCK_X = 86
  var DOCK_W = 56
  var DOCK_TOP_Y = 110
  var DOCK_STEP = 74
  var DOCK_MENU_Y = 782
  var RAIL_X = 152
  var RAIL_Y0 = 96
  var RAIL_Y1 = 846
  var BRAND_X = 24
  var BRAND_Y = 16
  var BRAND_H = 36
  var CLOSE_CX = 1552
  var CLOSE_CY = 34
  var CLOSE_R = 19
  var HDR_ICON_X = 190
  var HDR_CY = 114
  var HDR_TITLE_X = 210
  var HDR_TITLE_EM = 28
  var STATUS_X = 1206
  var STATUS_Y = 94
  var STATUS_W = 300
  var STATUS_H = 36
  // 마일스톤 띠
  var STRIP_X = 168
  var STRIP_Y = 160
  var STRIP_W = 1338
  var STRIP_H = 92
  var STRIP_RAIL_X0 = 540
  var STRIP_RAIL_X1 = 1430
  var STRIP_BAR_CY = 214
  var STRIP_BAR_H = 10
  var STRIP_NODE = 28
  // 좌열
  var LX = 168
  var LW = 300
  var CAT_Y = 264
  var CAT_H = 366
  var CAT_ROW_X = 178
  var CAT_ROW_Y = 308
  var CAT_ROW_W = 280
  var CAT_ROW_H = 34
  var CAT_ROW_STEP = 38
  var MY_X = 168
  var MY_Y = 646
  var MY_W = 300
  var MY_H = 192
  // 중열
  var CX = 482
  var CW = 404
  var CP_Y = 264
  var CP_H = 360
  var PV_X = 498
  var PV_Y = 280
  var PV_W = 372
  var PV_H = 176
  var RP_Y = 636
  var RP_H = 202
  // 우열
  var RX = 900
  var RW = 606
  var RH_TITLE_CY = 288
  var SB_X = 900
  var SB_Y = 322
  var SB_W = 606
  var SB_H = 40
  var ONLY_X = 900
  var ONLY_Y = 372
  var ONLY_W = 152
  var ONLY_H = 36
  var PG_Y = 372
  var PG_H = 36
  var GRID_COLS = 8
  var CELL = 58
  var CELL_GAP = 8
  var GRID_X = 943
  var GRID_Y = 432
  var PER_PAGE = 32
  var GRID_PANEL_Y = 416
  var GRID_PANEL_H = 282
  var RWD_Y = 712
  var RWD_H = 126
  // 몬스터 도감 — 8×3 그리드 + 상세 상자
  var BPER_PAGE = 24
  var B_GRID_Y = 432
  var B_GRID_PANEL_H = 216
  var B_DETAIL_Y = 646
  var B_DETAIL_H = 192
  // 소형 표시
  var RS_SLOT = 38
  var RS_GAP = 6
  var RS_Y0 = 864 // 미사용(아래 recent 계산에서 직접)
  var LAY = { k: 1, ox: 0, oy: 0 }

  // ══════════════════════════════════════════════════════════════
  // 3. 텍스처 — assets/kubejs/textures/gui/codex_glass/
  //    모든 blit 은 rawBlit 하나를 거친다 (블렌드·셰이더 색 강제 → finally 복원)
  // ══════════════════════════════════════════════════════════════
  var SH = 'textures/gui/codex_glass/'
  var TEXDEF = {
    backdrop: { path: SH + 'backdrop.png', size: [800, 450] },
    glow: { path: SH + 'glow.png', size: [128, 128] },
    icons: { path: SH + 'icons.png', size: [128 * 34, 128] },
    win9: { path: SH + 'win9.png', size: [136, 136], corner: 34 },
    panel: { path: SH + 'panel.png', size: [88, 88], corner: 22 },
    glassSoft: { path: SH + 'glasssoft.png', size: [64, 64], corner: 16 },
    fillTint: { path: SH + 'filltint.png', size: [64, 64], corner: 16 },
    ringSel: { path: SH + 'ringsel.png', size: [64, 64], corner: 16 },
    cardNormal: { path: SH + 'cardnormal.png', size: [64, 64], corner: 16 },
    cardHov: { path: SH + 'cardhov.png', size: [64, 64], corner: 16 },
    cardLead: { path: SH + 'cardlead.png', size: [64, 64], corner: 16 },
    dockOn: { path: SH + 'dockon.png', size: [64, 64], corner: 16 },
    dockOff: { path: SH + 'dockoff.png', size: [64, 64], corner: 16 },
    chipOn: { path: SH + 'chipon.png', size: [60, 60], corner: 15 },
    chipOff: { path: SH + 'chipoff.png', size: [60, 60], corner: 15 },
    chipTint: { path: SH + 'chiptint.png', size: [60, 60], corner: 15 },
    pillOk: { path: SH + 'pillok.png', size: [64, 64], corner: 16 },
    pillWarn: { path: SH + 'pillwarn.png', size: [64, 64], corner: 16 },
    btnGhost: { path: SH + 'btnghost.png', size: [72, 72], corner: 18 },
    btnOff: { path: SH + 'btnoff.png', size: [92, 92], corner: 23 },
    field: { path: SH + 'field.png', size: [60, 60], corner: 15 },
    slot: { path: SH + 'slot.png', size: [72, 72], corner: 18 },
    slotHov: { path: SH + 'slothov.png', size: [72, 72], corner: 18 },
    slotSel: { path: SH + 'slotsel.png', size: [72, 72], corner: 18 },
    brand: { path: SH + 'brand.png', size: [72, 72], corner: 18 },
    closeC: { path: SH + 'closec.png', size: [76, 76], corner: 19 },
    nodeOn: { path: SH + 'nodeon.png', size: [56, 56] },
    nodeOff: { path: SH + 'nodeoff.png', size: [56, 56] },
    barTrack: { path: SH + 'bartrack.png', size: [20, 20], corner: 5 },
    barFill: { path: SH + 'barfill.png', size: [20, 20], corner: 5 }
  }
  // icons.png 칸 순서 — codex_glass_art/build_textures.py ICONS 와 같아야 한다
  var ICON_IDX = {
    book: 0, knight: 1, sword: 1, crown: 2, map: 3, castle: 4, pin: 5,
    user: 6, chart: 7, sparkle: 8, plant: 9, storefront: 10, fish: 11,
    users: 12, gear: 13, trophy: 14, coins: 15, calendar: 16, compass: 17,
    search: 18, funnel: 19, x: 20, left: 21, right: 22, check: 23,
    lock: 24, unlock: 25, info: 26, medal: 27, star: 28, seal: 29,
    diamond: 30, flask: 31, notebook: 32, shield: 33
  }
  var ICON_CELL = 128
  var ICON_N = 34

  var errOnce = {}
  function logOnce(key, err) {
    if (errOnce[key]) return
    errOnce[key] = true
    try { console.error(logTag + key + ' 오류: ' + err) } catch (e) {}
  }

  var TX = { tried: false, map: {} }
  function txRl(path) {
    try {
      var RL = Java.loadClass('net.minecraft.resources.ResourceLocation')
      try { if (typeof RL.fromNamespaceAndPath === 'function') return RL.fromNamespaceAndPath('kubejs', path) } catch (e1) {}
      try { return RL.parse('kubejs:' + path) } catch (e2) {}
      return null
    } catch (e3) { return null }
  }
  function resPresent(rm, rl) {
    try {
      var res = rm.getResource(rl)
      return !!(res && (typeof res.isPresent === 'function' ? res.isPresent() : true))
    } catch (e) { return false }
  }
  function txInit() {
    if (TX.tried) return
    TX.tried = true
    try {
      var rm = null
      try { rm = mc.getResourceManager() } catch (eRm) { rm = null }
      if (!rm) { TX.tried = false; return }
      for (var k in TEXDEF) {
        if (!Object.prototype.hasOwnProperty.call(TEXDEF, k)) continue
        try {
          var rl = txRl(TEXDEF[k].path)
          if (rl && resPresent(rm, rl)) TX.map[k] = rl
        } catch (e1) {}
      }
    } catch (e2) {}
  }

  // ── 블렌드 가드 — 모든 blit 은 rawBlit 하나로 ─────────────────
  function blendBegin() {
    var prev = null
    if (!RenderSysCls) return prev
    try {
      var c = RenderSysCls.getShaderColor()
      if (c && c.length >= 4) prev = [Number(c[0]), Number(c[1]), Number(c[2]), Number(c[3])]
    } catch (eC) { prev = null }
    try { RenderSysCls.enableBlend() } catch (eB) { logOnce('blend', eB) }
    try { RenderSysCls.defaultBlendFunc() } catch (eF) {}
    try { RenderSysCls.setShaderColor(1, 1, 1, 1) } catch (eS) {}
    return prev
  }
  function blendEnd(prev) {
    if (!RenderSysCls) return
    try {
      if (prev && prev.length >= 4) RenderSysCls.setShaderColor(prev[0], prev[1], prev[2], prev[3])
      else RenderSysCls.setShaderColor(1, 1, 1, 1)
    } catch (e0) {}
    try { RenderSysCls.enableBlend() } catch (e1) {}
    try { RenderSysCls.defaultBlendFunc() } catch (e2) {}
  }
  // 11인자 blit + 틴트(셰이더 색 배율) — 전후 블렌드·셰이더 색을 강제하고 finally 로 되돌린다
  function rawBlit(g, rl, dx, dy, dw, dh, u, v, uw, vh, twx, thx, tr, tg, tb, ta) {
    if (!rl) return false
    dx = Math.round(dx); dy = Math.round(dy); dw = Math.round(dw); dh = Math.round(dh)
    if (dw <= 0 || dh <= 0 || !(uw > 0) || !(vh > 0)) return true
    var prev = blendBegin()
    try {
      if (RenderSysCls && (tr !== 1 || tg !== 1 || tb !== 1 || ta !== 1)) {
        RenderSysCls.setShaderColor(tr, tg, tb, ta)
      }
      g.blit(rl, dx, dy, dw, dh, u, v, uw, vh, twx, thx)
      return true
    } catch (e) {
      logOnce('blit', e)
      return false
    } finally {
      blendEnd(prev)
    }
  }
  function txFull(g, key, x, y, w, h, tr, tg, tb, ta) {
    if (!TX.tried) txInit()
    var rl = TX.map[key]
    var def = TEXDEF[key]
    if (!rl || !def) return false
    return rawBlit(g, rl, x, y, w, h, 0, 0, def.size[0], def.size[1], def.size[0], def.size[1],
      tr === undefined ? 1 : tr, tg === undefined ? 1 : tg, tb === undefined ? 1 : tb, ta === undefined ? 1 : ta)
  }
  // 아이콘 아틀라스 — 가운데(cx,cy) 기준 size 정사각형 · col 은 0xAARRGGBB · am 추가 알파 배율
  function txIcon(g, name, cx, cy, size, col, am) {
    var idx = ICON_IDX[name]
    if (idx === undefined) return false
    if (!TX.tried) txInit()
    var rl = TX.map.icons
    if (!rl) return false
    var c = col | 0
    var a = (((c >>> 24) & 0xFF) / 255) * (am === undefined ? 1 : am)
    return rawBlit(g, rl, cx - size / 2, cy - size / 2, size, size, idx * ICON_CELL, 0,
      ICON_CELL, ICON_CELL, ICON_CELL * ICON_N, ICON_CELL,
      ((c >> 16) & 0xFF) / 255, ((c >> 8) & 0xFF) / 255, (c & 0xFF) / 255, a)
  }
  function txGlow(g, cx, cy, w, h, r, gg, b, am) {
    if (!TX.tried) txInit()
    var rl = TX.map.glow
    if (!rl) return false
    return rawBlit(g, rl, cx - w / 2, cy - h / 2, w, h, 0, 0, 128, 128, 128, 128,
      r / 255, gg / 255, b / 255, am === undefined ? 1 : am)
  }
  // 9-slice — 텍스처 한 변 = 4 × corner px · 가운데 스트립은 2px 소스(균일 영역)를 늘린다
  function txNine(g, key, x, y, w, h, tr, tg, tb, ta) {
    if (!TX.tried) txInit()
    var rl = TX.map[key]
    var def = TEXDEF[key]
    if (!rl || !def || !def.corner) return false
    var r2 = tr === undefined ? 1 : tr
    var g2 = tg === undefined ? 1 : tg
    var b2 = tb === undefined ? 1 : tb
    var a2 = ta === undefined ? 1 : ta
    x = Math.round(x); y = Math.round(y); w = Math.round(w); h = Math.round(h)
    if (w <= 0 || h <= 0) return true
    var twx = def.size[0]
    var thx = def.size[1]
    var Cc = def.corner
    var cs = Math.round(twx / 2)
    var mx0 = Math.round(twx / 2) - 1
    var my0 = Math.round(thx / 2) - 1
    if (w <= Cc * 2 && h <= Cc * 2) {
      return rawBlit(g, rl, x, y, w, h, 0, 0, twx, thx, twx, thx, r2, g2, b2, a2)
    }
    if (h <= Cc * 2) {
      var midW1 = w - Cc * 2
      if (!rawBlit(g, rl, x, y, Cc, h, 0, 0, cs, thx, twx, thx, r2, g2, b2, a2)) return false
      if (!rawBlit(g, rl, x + w - Cc, y, Cc, h, twx - cs, 0, cs, thx, twx, thx, r2, g2, b2, a2)) return false
      if (midW1 > 0) {
        if (!rawBlit(g, rl, x + Cc, y, midW1, h, mx0, 0, 2, thx, twx, thx, r2, g2, b2, a2)) return false
      }
      return true
    }
    if (w <= Cc * 2) {
      var midH1 = h - Cc * 2
      if (!rawBlit(g, rl, x, y, w, Cc, 0, 0, twx, cs, twx, thx, r2, g2, b2, a2)) return false
      if (!rawBlit(g, rl, x, y + h - Cc, w, Cc, 0, thx - cs, twx, cs, twx, thx, r2, g2, b2, a2)) return false
      if (midH1 > 0) {
        if (!rawBlit(g, rl, x, y + Cc, w, midH1, 0, my0, twx, 2, twx, thx, r2, g2, b2, a2)) return false
      }
      return true
    }
    var midW = w - Cc * 2
    var midH = h - Cc * 2
    if (!rawBlit(g, rl, x, y, Cc, Cc, 0, 0, cs, cs, twx, thx, r2, g2, b2, a2)) return false
    if (!rawBlit(g, rl, x + w - Cc, y, Cc, Cc, twx - cs, 0, cs, cs, twx, thx, r2, g2, b2, a2)) return false
    if (!rawBlit(g, rl, x, y + h - Cc, Cc, Cc, 0, thx - cs, cs, cs, twx, thx, r2, g2, b2, a2)) return false
    if (!rawBlit(g, rl, x + w - Cc, y + h - Cc, Cc, Cc, twx - cs, thx - cs, cs, cs, twx, thx, r2, g2, b2, a2)) return false
    if (!rawBlit(g, rl, x + Cc, y, midW, Cc, mx0, 0, 2, cs, twx, thx, r2, g2, b2, a2)) return false
    if (!rawBlit(g, rl, x + Cc, y + h - Cc, midW, Cc, mx0, thx - cs, 2, cs, twx, thx, r2, g2, b2, a2)) return false
    if (!rawBlit(g, rl, x, y + Cc, Cc, midH, 0, my0, cs, 2, twx, thx, r2, g2, b2, a2)) return false
    if (!rawBlit(g, rl, x + w - Cc, y + Cc, Cc, midH, twx - cs, my0, cs, 2, twx, thx, r2, g2, b2, a2)) return false
    return rawBlit(g, rl, x + Cc, y + Cc, midW, midH, mx0, my0, 2, 2, twx, thx, r2, g2, b2, a2)
  }

  // ══════════════════════════════════════════════════════════════
  // 4. 그리기 기본 (논리 px · fill 은 끝점 두 개)
  // ══════════════════════════════════════════════════════════════
  function fillRect(g, x, y, w, h, col) {
    var ww = Math.round(Number(w) || 0)
    var hh = Math.round(Number(h) || 0)
    if (!(ww > 0) || !(hh > 0)) return false
    var x0 = Math.round(Number(x) || 0)
    var y0 = Math.round(Number(y) || 0)
    try { g.fill(x0, y0, x0 + ww, y0 + hh, (col | 0)); return true } catch (e) { return false }
  }
  function hairline(g, x, y, w, alpha) {
    fillRect(g, x, Math.round(y), w, 1, T(255, 255, 255, alpha === undefined ? 0.10 : alpha))
  }
  function boxFallback(g, x, y, w, h, fillCol, borderCol) {
    fillRect(g, x, y, w, h, fillCol === undefined || fillCol === null ? argb(214, 13, 15, 19) : fillCol)
    if (borderCol === null) return
    var bc = borderCol === undefined ? argb(46, 255, 255, 255) : borderCol
    fillRect(g, x, y, w, 1, bc)
    fillRect(g, x, y + h - 1, w, 1, bc)
    fillRect(g, x, y, 1, h, bc)
    fillRect(g, x + w - 1, y, 1, h, bc)
  }
  function box(g, key, x, y, w, h, fillCol, borderCol) {
    if (txNine(g, key, x, y, w, h)) return true
    boxFallback(g, x, y, w, h, fillCol, borderCol)
    return false
  }
  function boxTint(g, key, x, y, w, h, r, gg, b, a) {
    if (txNine(g, key, x, y, w, h, r, gg, b, a)) return true
    fillRect(g, x, y, w, h, argb(Math.round((a === undefined ? 1 : a) * 255), Math.round(r * 255), Math.round(gg * 255), Math.round(b * 255)))
    return false
  }
  function hit(mx, my, x, y, w, h) {
    return mx >= x && mx < x + w && my >= y && my < y + h
  }
  function plainDot(g, cx, cy, d, r, gg, b, a) {
    var rr = Math.max(1, Math.round(Number(d) / 2))
    var col = T(r, gg, b, a === undefined ? 1 : a)
    for (var dy = -rr; dy <= rr; dy++) {
      var hw = Math.floor(Math.sqrt(Math.max(0, rr * rr - dy * dy)) + 0.5)
      if (hw > 0) fillRect(g, Math.round(cx - hw), Math.round(cy + dy), hw * 2, 1, col)
    }
  }

  // ── 글자 ───────────────────────────────────────────────────────
  var DRAW_STR_SIG = 'drawString(net.minecraft.client.gui.Font,java.lang.String,int,int,int,boolean)'
  function drawStr(g, font, text, x, y, color, shadow) {
    var s = String(text === undefined || text === null ? '' : text)
    if (!s) return
    var x0 = Math.round(x)
    var y0 = Math.round(y)
    var sh = !!shadow
    try {
      if (typeof g[DRAW_STR_SIG] === 'function') { g[DRAW_STR_SIG](font, s, x0, y0, (color | 0), sh); return }
    } catch (e0) {}
    try { g.drawString(font, s, x0, y0, (color | 0), sh); return } catch (e1) {}
    try { g.drawString(font, s, x0, y0, (color | 0)) } catch (e2) {}
  }
  var widthCache = {}
  var widthFont = null
  function strW(font, text) {
    var s = String(text === undefined || text === null ? '' : text)
    if (!s) return 0
    if (widthFont !== font) { widthCache = {}; widthFont = font }
    var w = widthCache[s]
    if (w === undefined) {
      try { w = Number(font.width(s)) || 0 } catch (e) { w = s.length * 6 }
      widthCache[s] = w
    }
    return w
  }
  function TS(em) { return Number(em) * 0.112 }
  function twOf(font, text, em) { return strW(font, text) * TS(em) }
  function drawTextScaled(g, font, text, x, y, scale, color, shadow) {
    var s = String(text === undefined || text === null ? '' : text)
    if (!s) return
    var sc = Number(scale) || 1
    if (sc <= 0.01) return
    if (Math.abs(sc - 1) < 0.01) { drawStr(g, font, s, x, y, color, shadow); return }
    var pushed = false
    try {
      g.pose().pushPose()
      pushed = true
      g.pose().translate(x, y, 0)
      g.pose().scale(sc, sc, 1)
      drawStr(g, font, s, 0, 0, color, shadow)
    } catch (e) {
      if (pushed) { try { g.pose().popPose() } catch (eP) {} }
      drawStr(g, font, s, x, y, color, shadow)
      return
    }
    try { g.pose().popPose() } catch (e2) {}
  }
  function textL(g, font, text, x, cy, em, col, shadow) {
    var sc = TS(em)
    drawTextScaled(g, font, text, x, cy - 4 * sc, sc, col, shadow)
  }
  function textR(g, font, text, right, cy, em, col, shadow) {
    var sc = TS(em)
    drawTextScaled(g, font, text, right - strW(font, text) * sc, cy - 4 * sc, sc, col, shadow)
  }
  function textC(g, font, text, cx, cy, em, col, shadow) {
    var sc = TS(em)
    drawTextScaled(g, font, text, cx - strW(font, text) * sc / 2, cy - 4 * sc, sc, col, shadow)
  }
  function textFitL(g, font, text, x, cy, em, maxW, col, shadow, minScale) {
    var s = String(text === undefined || text === null ? '' : text)
    if (!s) return 0
    if (!(maxW > 0)) return 0
    var w = strW(font, s) * TS(em)
    if (w <= maxW) { textL(g, font, s, x, cy, em, col, shadow); return w }
    var lo = Number(minScale) || 0.76
    var sc = maxW / w
    if (sc >= lo) { textL(g, font, s, x, cy, em * sc, col, shadow); return maxW }
    var cut = s
    var fem = em * lo
    while (cut.length > 1 && strW(font, cut + '…') * TS(fem) > maxW) cut = cut.substring(0, cut.length - 1)
    var out = cut + '…'
    textL(g, font, out, x, cy, fem, col, shadow)
    return strW(font, out) * TS(fem)
  }
  function textFitR(g, font, text, right, cy, em, maxW, col, shadow, minScale) {
    var s = String(text === undefined || text === null ? '' : text)
    if (!s) return 0
    if (!(maxW > 0)) return 0
    var w = strW(font, s) * TS(em)
    if (w <= maxW) { textR(g, font, s, right, cy, em, col, shadow); return w }
    var lo = Number(minScale) || 0.76
    var sc = maxW / w
    if (sc >= lo) { textR(g, font, s, right, cy, em * sc, col, shadow); return maxW }
    var cut = s
    var fem = em * lo
    while (cut.length > 1 && strW(font, cut + '…') * TS(fem) > maxW) cut = cut.substring(0, cut.length - 1)
    var out = cut + '…'
    textR(g, font, out, right, cy, fem, col, shadow)
    return strW(font, out) * TS(fem)
  }
  function textFitC(g, font, text, cx, cy, em, maxW, col, shadow, minScale) {
    var s = String(text === undefined || text === null ? '' : text)
    if (!s) return 0
    if (!(maxW > 0)) return 0
    var w = strW(font, s) * TS(em)
    if (w <= maxW) { textC(g, font, s, cx, cy, em, col, shadow); return w }
    var lo = Number(minScale) || 0.76
    var sc = maxW / w
    if (sc >= lo) { textC(g, font, s, cx, cy, em * sc, col, shadow); return maxW }
    var cut = s
    var fem = em * lo
    while (cut.length > 1 && strW(font, cut + '…') * TS(fem) > maxW) cut = cut.substring(0, cut.length - 1)
    var out = cut + '…'
    textC(g, font, out, cx, cy, fem, col, shadow)
    return strW(font, out) * TS(fem)
  }
  function fit(font, text, maxW) {
    var s = String(text === undefined || text === null ? '' : text)
    if (maxW <= 0) return ''
    if (strW(font, s) <= maxW) return s
    var out = s
    while (out.length > 1 && strW(font, out + '…') > maxW) out = out.substring(0, out.length - 1)
    return out + '…'
  }
  function wrapText(font, text, maxW) {
    var s = String(text === undefined || text === null ? '' : text)
    var lines = []
    if (!s) return lines
    var paras = s.split('\n')
    var pi, p, words, wi, w, cur, cand, ci, ch, piece, glue
    for (pi = 0; pi < paras.length; pi++) {
      p = paras[pi]
      if (p === '') { lines.push(''); continue }
      words = p.split(' ')
      cur = ''
      for (wi = 0; wi < words.length; wi++) {
        w = words[wi]
        if (w === '') continue
        glue = (w === '·' || w === '—' || w === '→')
        if (glue && cur !== '') { cur = cur + ' ' + w; continue }
        cand = (cur === '') ? w : (cur + ' ' + w)
        if (strW(font, cand) <= maxW || cur === '') {
          if (strW(font, w) <= maxW || cur !== '') { cur = cand; continue }
        }
        if (cur !== '') { lines.push(cur); cur = '' }
        if (strW(font, w) <= maxW) { cur = w; continue }
        piece = ''
        for (ci = 0; ci < w.length; ci++) {
          ch = w.charAt(ci)
          if (strW(font, piece + ch) > maxW && piece.length > 0) { lines.push(piece); piece = ch }
          else piece += ch
        }
        cur = piece
      }
      if (cur !== '') lines.push(cur)
    }
    return lines
  }
  function wrapParts(font, parts, sep, maxW) {
    var lines = []
    if (!parts || parts.length === 0) return lines
    var cur = ''
    for (var i = 0; i < parts.length; i++) {
      var p = String(parts[i] === undefined || parts[i] === null ? '' : parts[i])
      if (!p) continue
      if (cur === '') { cur = p; continue }
      var next = cur + sep + p
      if (strW(font, next) > maxW) { lines.push(cur); cur = p }
      else cur = next
    }
    if (cur !== '') lines.push(cur)
    return lines
  }
  // 아이템 아이콘을 (cx, cy) 가운데 · scale 배로 그린다
  function drawItem(g, st, cx, cy, scale) {
    if (!st) return false
    var sc = Number(scale) || 1
    var half = 8 * sc
    try {
      g.pose().pushPose()
      g.pose().translate(cx - half, cy - half, 0)
      g.pose().scale(sc, sc, 1)
      g.renderItem(st, 0, 0)
      g.pose().popPose()
      return true
    } catch (e) {
      try { g.pose().popPose() } catch (e2) {}
      return false
    }
  }
  function nowMs() {
    try { var n = Date.now(); if (n) return Number(n) } catch (e) {}
    try { if (SysClass) return Number(SysClass.currentTimeMillis()) } catch (e2) {}
    return 0
  }
  function trimStr(s) {
    var t = String(s === undefined || s === null ? '' : s)
    return t.replace(/^\s+|\s+$/g, '')
  }

  // ══════════════════════════════════════════════════════════════
  // 5. 효과음
  // ══════════════════════════════════════════════════════════════
  function soundField(name) {
    if (!McSoundEvents) return null
    try {
      var v = McSoundEvents[name]
      if (v === undefined || v === null) return null
      try { if (typeof v.value === 'function') return v.value() } catch (e1) {}
      try { var inner = v.value; if (inner !== undefined && inner !== null) return inner } catch (e2) {}
      return v
    } catch (e3) { return null }
  }
  function playSfx(name, pitch, volume) {
    try { var ra = (typeof global !== 'undefined' && global) ? global.RaksAudio : null; if (ra && ra.cli && typeof ra.cli.playUi === 'function') return ra.cli.playUi(name, pitch) } catch (eRa) {}
    try {
      var ev = soundField(name)
      if (!ev) return false
      var p = Number(pitch)
      if (!p || p <= 0 || isNaN(p)) p = 1
      var vol = Number(volume)
      if (!vol || vol <= 0 || isNaN(vol)) vol = 1
      var played = false
      try {
        if (McSimpleSound && mc && typeof mc.getSoundManager === 'function') {
          var mgr = mc.getSoundManager()
          if (mgr) {
            var inst = null
            try { inst = McSimpleSound.forUI(ev, p) } catch (e4) { inst = McSimpleSound.forUI(ev, p, vol) }
            if (inst) { mgr.play(inst); played = true }
          }
        }
      } catch (e5) { played = false }
      if (!played) {
        try {
          var pl = mc ? mc.player : null
          if (pl && typeof pl.playSound === 'function') { pl.playSound(ev, vol, p); played = true }
        } catch (e6) { played = false }
      }
      return played
    } catch (eAll) { return false }
  }
  var SFX = {
    click: [['UI_BUTTON_CLICK', 1.0, 0.33]],
    tab: [['UI_BUTTON_CLICK', 1.24, 0.28]],
    page: [['UI_BUTTON_CLICK', 0.92, 0.26]],
    open: [['UI_TOAST_IN', 1.02, 0.3]]
  }
  function playSfxSet(key) {
    var set = SFX[key]
    if (!set) return
    for (var i = 0; i < set.length; i++) playSfx(set[i][0], set[i][1], set[i][2])
  }

  // ══════════════════════════════════════════════════════════════
  // 6. 차원 · 상태 · 수집 기록
  // ══════════════════════════════════════════════════════════════
  var REC = { map: {}, at: 0 }
  var KILLS = { map: {}, at: 0 }

  function parseRec(text) {
    var out = {}
    var s = String(text || '')
    if (!s) return out
    try {
      var d = JSON.parse(s)
      if (d && typeof d === 'object' && !(d instanceof Array)) {
        for (var k in d) if (d.hasOwnProperty(k)) out[String(k)] = Number(d[k])
      }
    } catch (e) {}
    return out
  }
  function applySyncJson(text) {
    REC.map = parseRec(text)
    REC.at = nowMs()
  }
  function parseKills(text) {
    var out = {}
    var s = String(text || '')
    if (!s) return out
    try {
      var d = JSON.parse(s)
      if (d && typeof d === 'object' && !(d instanceof Array)) {
        for (var k in d) if (d.hasOwnProperty(k)) out[String(k)] = Number(d[k]) || 0
      }
    } catch (e) {}
    return out
  }
  function applyKillsJson(text) {
    KILLS.map = parseKills(text)
    KILLS.at = nowMs()
  }
  function killsOf(e) {
    if (!e || !e.key) return 0
    var v = KILLS.map[e.key]
    return (v === undefined || v === null) ? 0 : (Number(v) || 0)
  }
  function totalKills() {
    var sum = 0
    for (var k in KILLS.map) if (KILLS.map.hasOwnProperty(k)) sum += Number(KILLS.map[k]) || 0
    return sum
  }
  function isOwned(e) {
    if (!e || !e.key) return false
    if (e.cat === 'bestiary' && killsOf(e) > 0) return true
    var v = REC.map[e.key]
    return v !== undefined && v !== null
  }
  function ownedAt(e) {
    if (!e || !e.key) return 0
    var v = REC.map[e.key]
    return (v === undefined || v === null) ? 0 : Number(v)
  }
  function requestSync() {
    try {
      if (mc && mc.player && typeof mc.player.sendData === 'function') mc.player.sendData('codex:req', {})
    } catch (e) {}
  }
  function onSyncPacket(event) {
    try {
      var data = null
      try { data = event.data } catch (e0) { data = null }
      var txt = ''
      if (data) {
        try { if (typeof data.getString === 'function') txt = String(data.getString('rec') || '') } catch (e1) {}
        if (!txt) { try { txt = String(data.rec || '') } catch (e2) {} }
      }
      if (txt && txt.length >= 2 && txt.charAt(0) === '"' && txt.charAt(txt.length - 1) === '"') txt = txt.substring(1, txt.length - 1)
      applySyncJson(txt)
      var ktxt = ''
      if (data) {
        try { if (typeof data.getString === 'function') ktxt = String(data.getString('kills') || '') } catch (e3) {}
        if (!ktxt) { try { ktxt = String(data.kills || '') } catch (e4) {} }
      }
      if (ktxt && ktxt.length >= 2 && ktxt.charAt(0) === '"' && ktxt.charAt(ktxt.length - 1) === '"') ktxt = ktxt.substring(1, ktxt.length - 1)
      if (ktxt) applyKillsJson(ktxt)
    } catch (eAll) { console.error(logTag + '수집 기록 처리 실패: ' + eAll) }
  }
  try {
    NetworkEvents.dataReceived('codex:sync', function (event) { onSyncPacket(event) })
  } catch (eNet) {
    try { console.error(logTag + 'NetworkEvents 등록 실패: ' + eNet) } catch (eNet2) {}
  }

  // ── 지금 서 있는 차원 → 생활 도감 / RRPG 도감 ──────────────────
  var FORCE_DIM = ''
  function dimName() {
    if (FORCE_DIM) return String(FORCE_DIM)
    try {
      var lv = null
      try { lv = (mc && mc.level) ? mc.level : null } catch (eL0) { lv = null }
      if (!lv) { try { lv = (mc && mc.player && mc.player.level) ? mc.player.level : null } catch (eL1) { lv = null } }
      if (lv) {
        var d = null
        try { d = (typeof lv.dimension === 'function') ? lv.dimension() : lv.dimension } catch (eD0) { d = null }
        if (d) {
          var loc = (typeof d.location === 'function') ? d.location() : d
          var s = String(loc || '')
          if (s && s.indexOf(':') > 0) return s
        }
      }
    } catch (e1) {}
    try {
      var st = rpgState()
      if (st && st.inRrpg !== undefined) return st.inRrpg ? 'kubejs:rrpg' : 'minecraft:overworld'
    } catch (e2) {}
    return 'minecraft:overworld'
  }
  function sideOfDim(d) { return CC.dimSideOf(d) }

  var ST = {
    side: 'life',
    cat: { life: 'mineral', rrpg: 'gear' },
    search: { life: '', rrpg: '' },
    only: { life: false, rrpg: false },
    sel: { life: '', rrpg: '' },
    page: { life: 0, rrpg: 0 }
  }
  var VIEW = { side: 'life', catId: 'mineral', catObj: null, all: [], filtered: [], pages: 1, selE: null }
  var boxSide = ''
  var currentScreen = null
  var searchBox = null

  function rpgState() {
    try {
      var R = (typeof global !== 'undefined' && global) ? global.RpgLevel : null
      if (R && R.cli && typeof R.cli.state === 'function') return R.cli.state()
    } catch (e) {}
    return null
  }
  function curCatId() {
    var side = ST.side
    var cats = CC.catsOf(side)
    var want = ST.cat[side]
    for (var i = 0; i < cats.length; i++) if (cats[i].id === want) return want
    var first = cats.length > 0 ? cats[0].id : ''
    ST.cat[side] = first
    return first
  }
  function curCatObj() { return CC.catById(curCatId()) }

  // ── 달성률 · 보상 단계 · 마일스톤 ──────────────────────────────
  function catStats(catId) {
    var list = CC.entriesOf(catId)
    var own = 0
    for (var i = 0; i < list.length; i++) if (isOwned(list[i])) own++
    var total = list.length
    return { own: own, total: total, pct: total > 0 ? Math.floor(own * 100 / total) : 0 }
  }
  function sideStats(side) {
    var cats = CC.catsOf(side)
    var own = 0
    var total = 0
    for (var i = 0; i < cats.length; i++) {
      var s = catStats(cats[i].id)
      own += s.own
      total += s.total
    }
    return { own: own, total: total, pct: total > 0 ? Math.floor(own * 100 / total) : 0 }
  }
  function msAchieved(own, total, pct) {
    return total > 0 && own > 0 && own * 100 >= pct * total
  }
  function msCount(own, total, msList) {
    var n = 0
    if (!msList) return 0
    for (var i = 0; i < msList.length; i++) if (msAchieved(own, total, msList[i][0])) n++
    return n
  }
  // 서버 Codex_Shared_v1.js 의 MILESTONES (없으면 내장 기본표 — 보상 금액·칭호 동일)
  var MS_FALLBACK = [
    { pct: 25, money: 50000, title: '' },
    { pct: 50, money: 150000, title: '도감 탐구자' },
    { pct: 75, money: 350000, title: '' },
    { pct: 100, money: 1000000, title: '완전 도감 마스터' }
  ]
  function msList() {
    try { if (CC.MILESTONES && CC.MILESTONES.length > 0) return CC.MILESTONES } catch (eM) {}
    return MS_FALLBACK
  }
  function msEarned(own, total) {
    var list = msList()
    var n = 0
    for (var i = 0; i < list.length; i++) if (msAchieved(own, total, list[i].pct)) n++
    return n
  }
  function nextMsOf(own, total) {
    var list = msList()
    for (var i = 0; i < list.length; i++) if (!msAchieved(own, total, list[i].pct)) return list[i]
    return null
  }

  // ══════════════════════════════════════════════════════════════
  // 7. 데이터 조회 헬퍼 — 이름 · 등급 · 날짜 · 숫자
  // ══════════════════════════════════════════════════════════════
  var NAME_CACHE = {}
  var STACK_CACHE = {}
  var RARITY_CACHE = {}

  function stackOf(id) {
    var sid = String(id || '')
    if (!sid) return null
    if (STACK_CACHE[sid] !== undefined) return STACK_CACHE[sid]
    var st = null
    try {
      var TA = (typeof global !== 'undefined' && global) ? global.TradeAuction : null
      if (TA && typeof TA.makeDisplayStack === 'function') st = TA.makeDisplayStack(sid, 1, '', null)
    } catch (e0) { st = null }
    if (!st) { try { st = Item.of(sid) } catch (e1) { st = null } }
    if (st) { try { if (st.isEmpty()) st = null } catch (e2) {} }
    STACK_CACHE[sid] = st
    return st
  }
  function prettifyId(id) {
    var s = String(id || '')
    var c = s.indexOf(':')
    if (c >= 0) s = s.substring(c + 1)
    return s.split('_').join(' ')
  }
  function itemName(id) {
    var sid = String(id || '')
    if (!sid) return ''
    if (NAME_CACHE[sid] !== undefined) return NAME_CACHE[sid]
    var n = ''
    var st = stackOf(sid)
    if (st) { try { n = String(st.getHoverName().getString()) } catch (e0) { n = '' } }
    if (!n || n === sid) n = prettifyId(sid)
    NAME_CACHE[sid] = n
    return n
  }
  function nameOf(e) {
    if (!e) return ''
    if (e.name) return String(e.name)
    if (e.kind === 'item') return itemName(e.id)
    return String(e.id || '')
  }
  function rarityInfo(e) {
    var rk = e && e.rarityKey ? String(e.rarityKey) : ''
    if (!rk && e && e.kind === 'item' && !e.name) {
      var st = stackOf(e.id)
      if (st) {
        var key = 'r:' + e.id
        if (RARITY_CACHE[key] === undefined) {
          var g = ''
          try {
            var r = st.getRarity()
            if (r) g = (typeof r.name === 'function') ? String(r.name()) : String(r)
          } catch (e1) { g = '' }
          g = g.toLowerCase()
          var out = 'common'
          if (g.indexOf('epic') >= 0 || g.indexOf('legend') >= 0) out = 'epic'
          else if (g.indexOf('rare') >= 0) out = 'rare'
          else if (g.indexOf('uncommon') >= 0) out = 'uncommon'
          RARITY_CACHE[key] = out
        }
        rk = RARITY_CACHE[key]
      }
    }
    if (!rk) rk = 'common'
    return CC.RARITY[rk] || CC.RARITY.common
  }
  function pad2(n) { return n < 10 ? ('0' + n) : String(n) }
  function fmtDate(ms) {
    var t = Number(ms) || 0
    if (t <= 0) return ''
    try {
      var d = new Date(t)
      if (isNaN(d.getTime())) return ''
      return String(d.getFullYear()) + '.' + pad2(d.getMonth() + 1) + '.' + pad2(d.getDate())
    } catch (e) { return '' }
  }
  function dateLine(e) {
    if (!isOwned(e)) return '아직 없음'
    var t = ownedAt(e)
    if (t < 0) return '이전 기록'
    var s = fmtDate(t)
    return s || '아직 없음'
  }
  function fmtNum(n) {
    var v = Math.floor(Number(n) || 0)
    var s = String(v)
    var out = ''
    var cnt = 0
    for (var i = s.length - 1; i >= 0; i--) {
      out = s.charAt(i) + out
      cnt++
      if (cnt % 3 === 0 && i > 0) out = ',' + out
    }
    return out
  }

  // ── 필터(못 얻은 것만 · 검색) · 페이지 · 선택 ───────────────────
  function filteredOf(side, catId) {
    var list = CC.entriesOf(catId)
    var only = !!ST.only[side]
    var q = trimStr(ST.search[side]).toLowerCase()
    var toks = q ? q.split(' ') : []
    var catObj = CC.catById(catId)
    var catLabel = catObj ? catObj.label : ''
    var out = []
    for (var i = 0; i < list.length; i++) {
      var e = list[i]
      if (only && isOwned(e)) continue
      if (toks.length > 0) {
        var hay = (nameOf(e) + ' ' + e.id + ' ' + (e.src || '') + ' ' + (e.sub || '') + ' ' + (e.searchExtra || '') + ' ' + catLabel).toLowerCase()
        var ok = true
        for (var t = 0; t < toks.length; t++) {
          if (toks[t] && hay.indexOf(toks[t]) < 0) { ok = false; break }
        }
        if (!ok) continue
      }
      out.push(e)
    }
    return out
  }
  function perPageOf(catId) { return (String(catId) === 'bestiary') ? BPER_PAGE : PER_PAGE }
  function pagesOf(list, catId) { return Math.max(1, Math.ceil(list.length / perPageOf(catId))) }
  function ensureSel(side, fl) {
    var sel = ST.sel[side]
    var idx = -1
    for (var i = 0; i < fl.length; i++) if (fl[i].key === sel) { idx = i; break }
    if (idx < 0) {
      ST.sel[side] = fl.length > 0 ? fl[0].key : ''
      ST.page[side] = 0
    }
    return idx
  }
  function recentOf(side) {
    var cats = CC.catsOf(side)
    var arr = []
    for (var i = 0; i < cats.length; i++) {
      var list = CC.entriesOf(cats[i].id)
      for (var k = 0; k < list.length; k++) {
        var e = list[k]
        if (!isOwned(e)) continue
        var t = ownedAt(e)
        arr.push({ e: e, t: t > 0 ? t : 0, o: arr.length })
      }
    }
    arr.sort(function (a, b) {
      if (b.t !== a.t) return b.t - a.t
      return a.o - b.o
    })
    if (arr.length > 16) arr.length = 16
    return arr
  }

  function prepareView() {
    var side = ST.side
    var catId = curCatId()
    var catObj = curCatObj()
    var all = CC.entriesOf(catId)
    var fl = filteredOf(side, catId)
    ensureSel(side, fl)
    var pages = pagesOf(fl, catId)
    if (!(ST.page[side] >= 0)) ST.page[side] = 0
    if (ST.page[side] > pages - 1) ST.page[side] = pages - 1
    var selKey = ST.sel[side]
    var selE = null
    for (var i = 0; i < fl.length; i++) if (fl[i].key === selKey) { selE = fl[i]; break }
    VIEW = { side: side, catId: catId, catObj: catObj, all: all, filtered: fl, pages: pages, selE: selE }
  }

  function syncSide() {
    var d = dimName()
    var s = sideOfDim(d)
    if (s !== ST.side) {
      ST.side = s
      if (ST.page[s] === undefined) ST.page[s] = 0
      boxSide = ''
    }
    return s
  }

  // ══════════════════════════════════════════════════════════════
  // 8. 사이드 독 · 캔버스 · 창 틀 (다른 모노 다크 글래스 화면과 같은 격자)
  // ══════════════════════════════════════════════════════════════
  var SIDE_BASE_TABS = [
    { id: 'character', label: '캐릭터', glyph: 'knight' },
    { id: 'stats', label: '능력치', glyph: 'crest' },
    { id: 'skill', label: '스킬', glyph: 'skill' },
    { id: 'life', label: '생활', glyph: 'sprout' },
    { id: 'shop', label: '상점', glyph: 'coinbag' },
    { id: 'fishing', label: '낚시', glyph: 'fishing' },
    { id: 'party', label: '파티', glyph: 'party' },
    { id: 'codex', label: '도감', glyph: 'book' },
    { id: 'menu', label: '메뉴', glyph: 'gear' }
  ]
  function dimNorm(raw) {
    var s = String(raw === undefined || raw === null ? '' : raw)
    var m = s.match(/[a-z0-9_.-]+:[a-z0-9_\/.-]+/g)
    return (m && m.length > 0) ? m[m.length - 1] : ''
  }
  function dimReadOf(lv) {
    if (!lv) return ''
    var out = ''
    try {
      var d = lv.dimension
      if (typeof d === 'function') {
        try { var k = d(); if (k) { try { out = dimNorm(k.location()) } catch (eL) { out = '' } if (!out) out = dimNorm(k) } } catch (eD) {}
      } else if (d) {
        try { out = dimNorm(d.location()) } catch (eL2) { out = '' }
        if (!out) out = dimNorm(d)
      }
    } catch (e1) { out = '' }
    if (!out) { try { out = dimNorm(lv.dimension().location()) } catch (e2) {} }
    if (!out) { try { out = dimNorm(lv.dimension()) } catch (e3) {} }
    return out
  }
  function dimIdNow() {
    var mci = null
    try { if (typeof mc !== 'undefined' && mc) mci = mc } catch (eM0) {}
    if (!mci) { try { mci = Java.loadClass('net.minecraft.client.Minecraft').getInstance() } catch (eM1) { mci = null } }
    var out = ''
    try { out = dimReadOf(mci ? mci.level : null) } catch (eA) { out = '' }
    if (out) return out
    try {
      var pl = mci ? mci.player : null
      if (pl) {
        var lv1 = null
        try { lv1 = (typeof pl.level === 'function') ? pl.level() : pl.level } catch (eP) { lv1 = null }
        out = dimReadOf(lv1)
        if (out) return out
      }
    } catch (eB) {}
    try {
      if (typeof Client !== 'undefined' && Client) {
        var clv = Client.level
        if (typeof clv === 'function') clv = clv()
        out = dimReadOf(clv)
      }
    } catch (eC) { out = '' }
    return out || ''
  }
  function sideTabsNow() {
    try {
      var mc0 = (typeof global !== 'undefined' && global) ? global.MenuCore : null
      if (mc0 && typeof mc0.tabsForDim === 'function') {
        var t0 = mc0.tabsForDim(dimIdNow())
        if (t0 && t0.length) return t0
      }
    } catch (eT) {}
    return SIDE_BASE_TABS
  }
  function layout(sw, sh) {
    var w = Number(sw) || GW
    var h = Number(sh) || GH
    var k = Math.min(w / GW, h / GH)
    if (!(k > 0.01)) k = 0.01
    LAY.k = k
    LAY.ox = Math.round((w - GW * k) / 2)
    LAY.oy = Math.round((h - GH * k) / 2)
    return LAY
  }
  function dockGlyphOf(id) {
    var k = String(id || '')
    if (k === 'character') return 'user'
    if (k === 'stats') return 'chart'
    if (k === 'skill') return 'sparkle'
    if (k === 'life') return 'plant'
    if (k === 'adventureshop' || k === 'shop') return 'storefront'
    if (k === 'fishing') return 'fish'
    if (k === 'party') return 'users'
    if (k === 'codex') return 'book'
    if (k === 'menu') return 'gear'
    if (k === 'ranking') return 'trophy'
    if (k === 'trade') return 'coins'
    if (k === 'attendance') return 'calendar'
    if (k === 'map') return 'compass'
    return 'gear'
  }
  function drawGlowBackground(g) {
    if (txFull(g, 'backdrop', 0, 0, GW, GH, 1, 1, 1, 1)) return
    fillRect(g, 0, 0, GW, GH, argb(255, 11, 12, 16))
  }
  function drawWindow(g) {
    box(g, 'win9', WIN_X, WIN_Y, WIN_W, WIN_H, argb(220, 14, 15, 18), argb(51, 255, 255, 255))
    fillRect(g, RAIL_X, RAIL_Y0, 1, RAIL_Y1 - RAIL_Y0, T(255, 255, 255, 0.08))
  }
  function drawBrandPill(g, font) {
    var word = '도감'
    var wBrand = twOf(font, 'RAKS CREATE', 14)
    var wWord = twOf(font, word, 14)
    var w = 16 + 9 + 9 + wBrand + 14 + 1 + 14 + wWord + 16
    box(g, 'brand', BRAND_X, BRAND_Y, w, BRAND_H, argb(190, 14, 16, 20), argb(77, 255, 255, 255))
    var cx = BRAND_X + 16
    var cy = BRAND_Y + 18
    txGlow(g, cx, cy, 18, 18, 52, 211, 153, 0.55)
    boxTint(g, 'fillTint', cx - 3.5, cy - 3.5, 7, 7, 110 / 255, 231 / 255, 183 / 255, 1.0)
    var tx0 = BRAND_X + 16 + 9 + 9
    textL(g, font, 'RAKS CREATE', tx0, BRAND_Y + 17.5, 14, WHITE, false)
    var dx = tx0 + wBrand + 14
    fillRect(g, Math.round(dx), BRAND_Y + 10, 1, 16, T(255, 255, 255, 0.28))
    textL(g, font, word, dx + 14, BRAND_Y + 17.5, 14, T(245, 247, 250, 0.80), false)
  }
  function drawCloseBtn(g, font, mx, my, clicks) {
    var bx = CLOSE_CX - CLOSE_R
    var by = CLOSE_CY - CLOSE_R
    var hov = hit(mx, my, bx, by, CLOSE_R * 2, CLOSE_R * 2)
    if (hov) txGlow(g, CLOSE_CX, CLOSE_CY, 56, 56, 255, 255, 255, 0.16)
    box(g, 'closeC', bx, by, CLOSE_R * 2, CLOSE_R * 2, argb(184, 14, 16, 20), argb(87, 255, 255, 255))
    txIcon(g, 'x', CLOSE_CX, CLOSE_CY, 15, T(255, 255, 255, 0.92), 1.0)
    clicks.push({ x: bx, y: by, w: CLOSE_R * 2, h: CLOSE_R * 2, action: 'close' })
  }
  // 왼쪽 다크 독 56×56 — 지금 화면(도감)만 강조 · 다른 탭은 누르면 그 화면으로 이동
  function drawDock(g, font, mx, my, clicks, activeId) {
    var tabs = sideTabsNow()
    var n = tabs.length
    var topIdx = 0
    for (var i = 0; i < n; i++) {
      var tb = tabs[i]
      var id = String(tb.id)
      var label = String(tb.label || id)
      var isMenu = (id === 'menu')
      var ty
      if (isMenu) ty = DOCK_MENU_Y
      else { ty = DOCK_TOP_Y + topIdx * DOCK_STEP; topIdx++ }
      var r = { x: DOCK_X, y: ty, w: DOCK_W, h: DOCK_W }
      var cx = r.x + DOCK_W / 2
      var on = (id === activeId)
      var hov = !on && hit(mx, my, r.x, r.y, r.w, r.h)
      if (on) {
        txGlow(g, cx, ty + DOCK_W / 2, 84, 84, 52, 211, 153, 0.30)
        box(g, 'dockOn', r.x, r.y, DOCK_W, DOCK_W, argb(225, 18, 52, 42), argb(184, 110, 231, 183))
        txIcon(g, dockGlyphOf(id), cx, ty + 22, 22, IC_EMERALD, 1.0)
        textC(g, font, label, cx, ty + 44, 9.6, WHITE, false)
      } else {
        box(g, 'dockOff', r.x, r.y, DOCK_W, DOCK_W, argb(12, 255, 255, 255), null)
        if (hov) boxTint(g, 'fillTint', r.x, r.y, DOCK_W, DOCK_W, 1, 1, 1, 0.05)
        txIcon(g, dockGlyphOf(id), cx, ty + 22, 21, hov ? T(255, 255, 255, 0.78) : T(255, 255, 255, 0.58), 1.0)
        textC(g, font, label, cx, ty + 44, 9.6, hov ? T(176, 184, 197, 0.95) : T(176, 184, 197, 0.80), false)
      }
      if (!on) clicks.push({ x: r.x, y: r.y, w: r.w, h: r.h, action: 'tab:' + id })
    }
  }
  function drawHeader(g, font) {
    var side = VIEW.side
    var S = CC.SIDES[side] || { label: '도감', tag: '' }
    txIcon(g, 'book', HDR_ICON_X, HDR_CY, 28, IC_EMERALD, 1.0)
    textL(g, font, '도감', HDR_TITLE_X, HDR_CY, HDR_TITLE_EM, WHITE, false)
    var titleW = twOf(font, '도감', HDR_TITLE_EM)
    // 현재 도감 배지 — 생활 = 민트 · RRPG = 골드
    var badgeText = String(S.label || '도감')
    var bw = Math.max(104, Math.round(twOf(font, badgeText, 13)) + 42)
    var bx = Math.round(HDR_TITLE_X + titleW + 18)
    var by = HDR_CY - 15
    var bh = 30
    var rrp = (side === 'rrpg')
    box(g, rrp ? 'pillWarn' : 'pillOk', bx, by, bw, bh, argb(226, 18, 52, 42), argb(120, 255, 255, 255))
    if (rrp) plainDot(g, bx + 16, by + 15, 8, 96, 64, 12, 0.95)
    else plainDot(g, bx + 16, by + 15, 8, 7, 60, 44, 0.95)
    textFitL(g, font, badgeText, bx + 27, by + 15, 13, bw - 38, rrp ? WARN_TXT : DARK_TXT, false, 0.78)
    textL(g, font, String(S.tag || ''), bx + bw + 10, HDR_CY, 12, MUTED, false)
    // 오른쪽 전체 달성률 칩
    var ss = sideStats(side)
    var chipTxt = '전체 ' + ss.pct + '% · ' + ss.own + ' / ' + ss.total + '종'
    box(g, 'chipTint', STATUS_X, STATUS_Y, STATUS_W, STATUS_H, argb(205, 17, 19, 24), argb(46, 255, 255, 255))
    textFitC(g, font, chipTxt, STATUS_X + STATUS_W / 2, STATUS_Y + STATUS_H / 2, 13, STATUS_W - 28, WHITE, false, 0.78)
    hairline(g, 168, 146, 1338, 0.09)
  }

  // ── 마일스톤 띠 — 25% · 50% · 75% · 100% 핀/배지 ────────────────
  function msRewardText(ms) {
    if (!ms) return ''
    var s = fmtNum(ms.money) + '원'
    if (ms.title) s += ' + [' + ms.title + ']'
    return s
  }
  function drawMilestoneStrip(g, font, side) {
    var st = sideStats(side)
    var list = msList()
    box(g, 'panel', STRIP_X, STRIP_Y, STRIP_W, STRIP_H, argb(214, 13, 15, 19), argb(46, 255, 255, 255))
    // 왼쪽 — 전체 달성률
    textL(g, font, '전체 달성률', STRIP_X + 20, STRIP_Y + 21, 12, MUTED, false)
    var bigTxt = String(st.pct) + '%'
    textL(g, font, bigTxt, STRIP_X + 20, STRIP_Y + 50, 30, WHITE, false)
    var bigW = twOf(font, bigTxt, 30)
    textFitL(g, font, st.own + ' / ' + st.total + '종', STRIP_X + 20 + bigW + 12, STRIP_Y + 52, 12.5, 140, SOFT, false, 0.8)
    textL(g, font, '마일스톤 달성 시 자동 지급', STRIP_X + 20, STRIP_Y + 78, 10.5, FAINT, false)
    // 진행 레일
    var x0 = STRIP_RAIL_X0
    var x1 = STRIP_RAIL_X1
    var span = x1 - x0
    var barY = STRIP_BAR_CY - Math.floor(STRIP_BAR_H / 2)
    box(g, 'barTrack', x0, barY, span, STRIP_BAR_H, argb(150, 8, 10, 13), argb(34, 255, 255, 255))
    var fw = Math.round(span * clamp(st.pct, 0, 100) / 100)
    if (fw > 0) box(g, 'barFill', x0, barY, Math.max(10, fw), STRIP_BAR_H, argb(230, 52, 211, 153), argb(140, 200, 255, 232))
    for (var i = 0; i < list.length; i++) {
      var ms = list[i]
      var got = msAchieved(st.own, st.total, ms.pct)
      var nx = Math.round(x0 + span * ms.pct / 100)
      if (got) txGlow(g, nx, STRIP_BAR_CY, 46, 46, 52, 211, 153, 0.40)
      if (!txFull(g, got ? 'nodeOn' : 'nodeOff', nx - STRIP_NODE / 2, STRIP_BAR_CY - STRIP_NODE / 2, STRIP_NODE, STRIP_NODE)) {
        plainDot(g, nx, STRIP_BAR_CY, STRIP_NODE, got ? 52 : 30, got ? 211 : 34, got ? 153 : 40, 1)
      }
      if (got) {
        txIcon(g, 'check', nx, STRIP_BAR_CY, 13, IC_DARK, 1.0)
      } else {
        plainDot(g, nx, STRIP_BAR_CY, 6, 176, 184, 197, 0.75)
      }
      var pctTxt = String(ms.pct) + '%'
      textC(g, font, pctTxt, nx, STRIP_Y + 13, 13, got ? EMERALD_HI : MUTED, false)
      textFitC(g, font, fmtNum(ms.money) + '원', nx, STRIP_Y + 28, 11.5, 180, got ? WHITE : SOFT, false, 0.8)
      if (ms.title) textFitC(g, font, '[' + ms.title + ']', nx, STRIP_Y + 78, 10.5, 190, got ? GOLD_HI : FAINT, false, 0.72)
      // 노드 아래 작은 연결 표시(달성 = 민트 점)
      if (got) plainDot(g, nx, STRIP_Y + 45, 4, 110, 231, 183, 0.85)
    }
  }

  // ══════════════════════════════════════════════════════════════
  // 9. 좌열 — 분류 목록 · 내 도감
  // ══════════════════════════════════════════════════════════════
  function drawCatPanel(g, font, mx, my, clicks) {
    var side = VIEW.side
    var cats = CC.catsOf(side)
    var cur = VIEW.catId
    box(g, 'panel', LX, CAT_Y, LW, CAT_H, argb(214, 13, 15, 19), argb(46, 255, 255, 255))
    textL(g, font, '분류', LX + 16, CAT_Y + 22, 12.5, MUTED, false)
    textR(g, font, cats.length + '종', LX + LW - 16, CAT_Y + 22, 11.5, FAINT, false)
    hairline(g, LX + 12, CAT_Y + 38, LW - 24, 0.08)
    var y = CAT_ROW_Y
    for (var i = 0; i < cats.length; i++) {
      var cat = cats[i]
      var cs = catStats(cat.id)
      var sel = (cat.id === cur)
      var hov = !sel && hit(mx, my, CAT_ROW_X, y, CAT_ROW_W, CAT_ROW_H)
      if (sel) {
        txGlow(g, CAT_ROW_X + 30, y + CAT_ROW_H / 2, 120, 44, 52, 211, 153, 0.20)
        box(g, 'cardLead', CAT_ROW_X, y, CAT_ROW_W, CAT_ROW_H, argb(224, 16, 34, 30), argb(200, 110, 231, 183))
      } else {
        box(g, hov ? 'cardHov' : 'cardNormal', CAT_ROW_X, y, CAT_ROW_W, CAT_ROW_H, argb(200, 17, 19, 24), argb(33, 255, 255, 255))
      }
      var col = Number(cat.color) || 0
      var cr = (col >> 16) & 0xFF
      var cg = (col >> 8) & 0xFF
      var cb = col & 0xFF
      if (sel) plainDot(g, CAT_ROW_X + 18, y + CAT_ROW_H / 2, 14, 110, 231, 183, 0.95)
      plainDot(g, CAT_ROW_X + 18, y + CAT_ROW_H / 2, sel ? 9 : 11, cr, cg, cb, sel ? 1 : 0.92)
      var pctTxt = String(cs.pct) + '%'
      var pctW = Math.round(twOf(font, pctTxt, 12))
      var labelMax = CAT_ROW_W - 36 - pctW - 16
      textFitL(g, font, cat.label, CAT_ROW_X + 32, y + CAT_ROW_H / 2, 12.5, labelMax, sel ? WHITE : (hov ? WHITE : SOFT), false, 0.8)
      textR(g, font, pctTxt, CAT_ROW_X + CAT_ROW_W - 12, y + CAT_ROW_H / 2, 12, sel ? EMERALD_HI : FAINT, false)
      clicks.push({ x: CAT_ROW_X, y: y, w: CAT_ROW_W, h: CAT_ROW_H, action: 'cx:cat:' + cat.id })
      y += CAT_ROW_STEP
    }
    // RRPG 도감 — 남는 자리에 차원 안내
    if (side === 'rrpg' && y + 38 < CAT_Y + CAT_H) {
      var noteY = y + 8
      hairline(g, LX + 14, noteY, LW - 28, 0.08)
      var nLines = wrapText(font, 'kubejs:rrpg · rrpg_boss 차원 전용 도감', LW - 36)
      for (var n = 0; n < nLines.length && n < 2; n++) textL(g, font, nLines[n], LX + 18, noteY + 18 + n * 15, 10.5, FAINT, false)
    }
  }
  function drawProgressBar(g, x, y, w, h, pct) {
    box(g, 'barTrack', x, y, w, h, argb(150, 8, 10, 13), argb(34, 255, 255, 255))
    var fw = Math.round(w * clamp(pct, 0, 100) / 100)
    if (fw > 0) box(g, 'barFill', x, y, Math.max(10, fw), h, argb(230, 52, 211, 153), argb(140, 200, 255, 232))
  }
  function drawMyCodex(g, font, side) {
    var x = MY_X, y = MY_Y, w = MY_W, h = MY_H
    box(g, 'panel', x, y, w, h, argb(214, 13, 15, 19), argb(46, 255, 255, 255))
    textL(g, font, '내 도감', x + 16, y + 24, 14, WHITE, false)
    var st = sideStats(side)
    var earned = msEarned(st.own, st.total)
    var total = msList().length
    var bx = x + w - 16 - 78
    box(g, earned > 0 ? 'chipTint' : 'chipOff', bx, y + 11, 78, 26, argb(205, 17, 19, 24), argb(46, 255, 255, 255))
    textC(g, font, '보상 ' + earned + '/' + total, bx + 39, y + 24, 11, earned > 0 ? EMERALD_HI : MUTED, false)
    hairline(g, x + 14, y + 44, w - 28, 0.08)
    var nxt = nextMsOf(st.own, st.total)
    textL(g, font, '다음 보상', x + 16, y + 61, 11, FAINT, false)
    if (nxt) {
      textR(g, font, String(nxt.pct) + '% 마일스톤', x + w - 16, y + 61, 11, GOLD, false)
      textFitL(g, font, msRewardText(nxt), x + 16, y + 82, 12.5, w - 32, GOLD_HI, false, 0.72)
    } else {
      textFitL(g, font, '모든 마일스톤 달성', x + 16, y + 82, 12.5, w - 32, EMERALD_HI, false, 0.8)
    }
    drawProgressBar(g, x + 16, y + 98, w - 32, 10, st.pct)
    textL(g, font, '달성률 ' + st.pct + '%', x + 16, y + 123, 12.5, WHITE, false)
    textR(g, font, st.own + '/' + st.total + '종', x + w - 16, y + 123, 11.5, MUTED, false)
    textFitL(g, font, side === 'rrpg' ? 'RRPG 월드 전용 도감' : '생활 월드 전용 도감', x + 16, y + 150, 11, w - 32, FAINT, false, 0.8)
    textFitL(g, font, '종류를 모으면 달성률이 오릅니다', x + 16, y + 168, 10.5, w - 32, FAINT, false, 0.8)
  }

  // ══════════════════════════════════════════════════════════════
  // 10. 중열 — 미리보기 · 상세 · 최근 등록
  // ══════════════════════════════════════════════════════════════
  var SIL_BIG = [
    '....#####....',
    '..#########..',
    '.###########.',
    '#############',
    '#############',
    '#############',
    '.###########.',
    '..#########..',
    '...#######...',
    '....#####....',
    '...##...##...',
    '..###...###..',
    '..###...###..'
  ]
  var SIL_MINI = [
    '..###..',
    '.#####.',
    '#######',
    '#######',
    '#######',
    '.#####.',
    '..###..'
  ]
  var KIND_ICON = { monster: 'sword', boss: 'crown', dungeon: 'castle', hunt: 'map', place: 'pin' }
  function drawPixelShape(g, rows, cx, cy, scale, col) {
    var h = rows.length
    var wmax = 0
    var r, c
    for (r = 0; r < h; r++) if (rows[r].length > wmax) wmax = rows[r].length
    var ox = Math.round(cx - wmax * scale / 2)
    var oy = Math.round(cy - h * scale / 2)
    for (r = 0; r < h; r++) {
      var row = String(rows[r])
      for (c = 0; c < row.length; c++) {
        if (row.charAt(c) === '#') fillRect(g, ox + c * scale, oy + r * scale, scale, scale, col)
      }
    }
  }
  function drawSilhouette(g, cx, cy, scale) { drawPixelShape(g, SIL_BIG, cx, cy, scale, SIL_COL) }
  function drawMiniSilhouette(g, cx, cy, scale) { drawPixelShape(g, SIL_MINI, cx, cy, scale, SIL_COL) }
  function glyphOf(e) { return (e && e.glyph) ? String(e.glyph) : (KIND_ICON[e.kind] || 'book') }
  function iconColOf(e) { return (e && (e.boss || glyphOf(e) === 'crown')) ? IC_GOLD : IC_SOFT }
  function drawEntryGlyph(g, e, cx, cy, size, col) {
    var ic = glyphOf(e)
    if (!txIcon(g, ic, cx, cy, size, col || iconColOf(e), 1.0)) plainDot(g, cx, cy, Math.round(size / 3), 110, 231, 183, 0.9)
  }
  function drawMiniEntry(g, e, cx, cy, scale) {
    if (!e) return false
    if (e.kind === 'item') {
      var st = stackOf(e.id)
      if (st) return drawItem(g, st, cx, cy, scale || 1)
      return false
    }
    return txIcon(g, glyphOf(e), cx, cy, 26, iconColOf(e), 1.0)
  }
  function drawPreviewWell(g, owned, side) {
    box(g, 'glassSoft', PV_X, PV_Y, PV_W, PV_H, argb(12, 255, 255, 255), argb(25, 255, 255, 255))
    var cx = PV_X + PV_W / 2
    var cy = PV_Y + PV_H / 2
    if (owned) {
      if (side === 'rrpg') txGlow(g, cx, cy, 210, 210, 240, 200, 120, 0.16)
      else txGlow(g, cx, cy, 210, 210, 52, 211, 153, 0.20)
    }
    fillRect(g, PV_X + 10, PV_Y + 1, PV_W - 20, 1, T(255, 255, 255, 0.16))
    return { cx: cx, cy: cy }
  }
  function drawPreviewPreview(g, e, owned, c) {
    if (!e || !owned) { drawSilhouette(g, c.cx, c.cy, 6); return }
    if (e.kind === 'item') {
      var st = stackOf(e.id)
      if (!st || !drawItem(g, st, c.cx, c.cy, 5.0)) drawSilhouette(g, c.cx, c.cy, 6)
    } else {
      drawEntryGlyph(g, e, c.cx, c.cy, 84, iconColOf(e) === IC_GOLD ? IC_GOLD : IC_EMERALD)
    }
  }
  function drawCenter(g, font) {
    if (VIEW.catId === 'bestiary') { drawCenterBestiary(g, font); return }
    var side = VIEW.side
    box(g, 'panel', CX, CP_Y, CW, CP_H, argb(214, 13, 15, 19), argb(46, 255, 255, 255))
    var e = VIEW.selE
    var owned = isOwned(e)
    var c = drawPreviewWell(g, owned, side)
    var catL = VIEW.catObj ? VIEW.catObj.label : ''
    if (!e) {
      drawSilhouette(g, c.cx, c.cy, 6)
      textC(g, font, '???', c.cx, CP_Y + 202, 22, SOFT, false)
      textC(g, font, catL + ' · 항목 없음', c.cx, CP_Y + 230, 12, FAINT, false)
      textC(g, font, '아직 등록된 항목이 없어요', c.cx, CP_Y + 254, 12, MUTED, false)
    } else {
      drawPreviewPreview(g, e, owned, c)
      if (owned) textFitC(g, font, nameOf(e), c.cx, CP_Y + 202, 17, CW - 28, WHITE, false, 0.72)
      else textC(g, font, '???', c.cx, CP_Y + 202, 22, SOFT, false)
      textC(g, font, catL + ' · ' + e.noText, c.cx, CP_Y + 230, 12, FAINT, false)
      var sub = owned ? String(e.sub || e.src || '') : (catL + ' 도감 · 아직 미수집')
      textFitC(g, font, sub, c.cx, CP_Y + 252, 12.5, CW - 28, owned ? EMERALD_HI : FAINT, false, 0.72)
      var priceTxt = e.price > 0 ? ('매입가 ' + fmtNum(e.price) + '원') : ('획득처 · ' + String(e.src || '—'))
      textFitC(g, font, priceTxt, c.cx, CP_Y + 274, 12, CW - 28, SOFT, false, 0.72)
      textFitC(g, font, '처음 얻은 날 · ' + dateLine(e), c.cx, CP_Y + 296, 12, CW - 28, SOFT, false, 0.72)
    }
    drawRecent(g, font, side)
  }
  function drawCenterBestiary(g, font) {
    var side = VIEW.side
    box(g, 'panel', CX, CP_Y, CW, CP_H, argb(214, 13, 15, 19), argb(46, 255, 255, 255))
    var e = VIEW.selE
    var owned = isOwned(e)
    var c = drawPreviewWell(g, owned, side)
    if (!e) {
      drawSilhouette(g, c.cx, c.cy, 6)
      textC(g, font, '???', c.cx, CP_Y + 202, 22, SOFT, false)
      textC(g, font, '몬스터 도감 · 항목 없음', c.cx, CP_Y + 230, 12, FAINT, false)
      textC(g, font, '아직 등록된 항목이 없어요', c.cx, CP_Y + 254, 12, MUTED, false)
    } else {
      if (owned) drawEntryGlyph(g, e, c.cx, c.cy, 86, e.boss ? IC_GOLD : IC_EMERALD)
      else drawSilhouette(g, c.cx, c.cy, 6)
      if (owned) textFitC(g, font, nameOf(e), c.cx, CP_Y + 202, 17, CW - 28, WHITE, false, 0.72)
      else textC(g, font, '???', c.cx, CP_Y + 202, 22, SOFT, false)
      var typeTxt = (e.boss ? '보스' : '필드 몹') + ' · ' + e.noText + (e.aka ? (' · ' + e.aka) : '')
      textFitC(g, font, typeTxt, c.cx, CP_Y + 230, 12, CW - 24, FAINT, false, 0.72)
      textFitC(g, font, String(e.zone || '') + ' · ' + String(e.lv || ''), c.cx, CP_Y + 252, 12.5, CW - 28, EMERALD_HI, false, 0.72)
      if (owned) {
        var kc = killsOf(e)
        if (kc < 1) kc = 1
        textC(g, font, '처치 ' + fmtNum(kc) + '회', c.cx, CP_Y + 274, 12.5, WHITE, false)
        textFitC(g, font, '첫 처치 · ' + dateLine(e), c.cx, CP_Y + 296, 12, CW - 28, SOFT, false, 0.72)
      } else {
        textC(g, font, '아직 미발견', c.cx, CP_Y + 274, 12.5, SOFT, false)
        textC(g, font, '첫 처치로 해금', c.cx, CP_Y + 296, 12, FAINT, false)
      }
    }
    drawRecent(g, font, side)
  }
  function drawRecent(g, font, side) {
    box(g, 'panel', CX, RP_Y, CW, RP_H, argb(214, 13, 15, 19), argb(46, 255, 255, 255))
    textL(g, font, '최근 등록', CX + 16, RP_Y + 24, 13.5, WHITE, false)
    textR(g, font, '최근 16종', CX + CW - 16, RP_Y + 24, 11, FAINT, false)
    hairline(g, CX + 14, RP_Y + 40, CW - 28, 0.08)
    var rec = recentOf(side)
    if (rec.length === 0) {
      textC(g, font, '아직 등록한 항목이 없어요', CX + CW / 2, RP_Y + 112, 12, FAINT, false)
      return
    }
    var totalW = 8 * RS_SLOT + 7 * RS_GAP
    var x0 = CX + Math.round((CW - totalW) / 2)
    var y0 = RP_Y + 54
    for (var i = 0; i < rec.length && i < 16; i++) {
      var col = i % 8
      var row = Math.floor(i / 8)
      var px = x0 + col * (RS_SLOT + RS_GAP)
      var py = y0 + row * (RS_SLOT + RS_GAP)
      box(g, 'slot', px, py, RS_SLOT, RS_SLOT, argb(200, 17, 19, 24), argb(30, 255, 255, 255))
      if (!drawMiniEntry(g, rec[i].e, px + RS_SLOT / 2, py + RS_SLOT / 2, 1.8)) drawMiniSilhouette(g, px + RS_SLOT / 2, py + RS_SLOT / 2, 2.2)
    }
    textC(g, font, '획득한 순서로 최근 16종까지 표시', CX + CW / 2, RP_Y + 178, 10.5, FAINT, false)
  }

  // ══════════════════════════════════════════════════════════════
  // 11. 우열 — 헤더 · 검색 · 필터 · 그리드 · 보상 / 몬스터 도감 상세
  // ══════════════════════════════════════════════════════════════
  function boxFocused(b) {
    try { return !!(b && typeof b.isFocused === 'function' && b.isFocused()) } catch (e) { return false }
  }
  function drawSearchField(g, font, mx, my, side) {
    var hov = hit(mx, my, SB_X, SB_Y, SB_W, SB_H)
    box(g, 'field', SB_X, SB_Y, SB_W, SB_H, argb(200, 8, 10, 13), argb(38, 255, 255, 255))
    if (boxFocused(searchBox)) boxTint(g, 'ringSel', SB_X, SB_Y, SB_W, SB_H, 110 / 255, 231 / 255, 183 / 255, 0.85)
    else if (hov) boxTint(g, 'ringSel', SB_X, SB_Y, SB_W, SB_H, 255 / 255, 255 / 255, 255 / 255, 0.30)
    txIcon(g, 'search', SB_X + 24, SB_Y + SB_H / 2, 18, boxFocused(searchBox) ? IC_EMERALD : IC_MUTED, 1.0)
    if (trimStr(ST.search[side]) === '') textL(g, font, '이름 · 얻는 곳 검색', SB_X + 42, SB_Y + SB_H / 2, 12.5, FAINT, false)
  }
  function drawFilterRow(g, font, mx, my, clicks, side, onlyLabel) {
    var only = !!ST.only[side]
    var plainW = strW(font, onlyLabel)
    var bw = Math.max(ONLY_W, Math.round(twOf(font, onlyLabel, 12.5)) + 46)
    var ohov = hit(mx, my, ONLY_X, ONLY_Y, bw, ONLY_H)
    var key = only ? 'chipOn' : (ohov ? 'chipTint' : 'chipOff')
    box(g, key, ONLY_X, ONLY_Y, bw, ONLY_H, argb(205, 17, 19, 24), argb(46, 255, 255, 255))
    if (only) txIcon(g, 'check', ONLY_X + 20, ONLY_Y + ONLY_H / 2, 14, IC_DARK, 1.0)
    else if (ohov) boxTint(g, 'fillTint', ONLY_X, ONLY_Y, bw, ONLY_H, 1, 1, 1, 0.05)
    var tx = only ? ONLY_X + 32 : ONLY_X + 18
    textFitL(g, font, onlyLabel, tx, ONLY_Y + ONLY_H / 2, 12.5, bw - (tx - ONLY_X) - 8, only ? DARK_TXT : (ohov ? WHITE : MUTED), false, 0.8)
    clicks.push({ x: ONLY_X, y: ONLY_Y, w: bw, h: ONLY_H, action: 'cx:only' })
    textL(g, font, '표시 ' + VIEW.filtered.length + '종', ONLY_X + bw + 14, ONLY_Y + ONLY_H / 2, 12, FAINT, false)
    // 페이지 ◀ n/N ▶
    var pages = VIEW.pages
    var pgTxt = (ST.page[side] + 1) + '/' + pages
    var nextX = RX + RW - 32
    var pgW = Math.round(twOf(font, pgTxt, 12.5))
    var pgRight = nextX - 10
    var prevX = pgRight - pgW - 10 - 32
    var canPrev = ST.page[side] > 0
    var canNext = ST.page[side] < pages - 1
    var prevHov = canPrev && hit(mx, my, prevX, PG_Y, 32, PG_H)
    var nextHov = canNext && hit(mx, my, nextX, PG_Y, 32, PG_H)
    box(g, canPrev ? (prevHov ? 'cardHov' : 'btnGhost') : 'btnOff', prevX, PG_Y, 32, PG_H, argb(200, 17, 19, 24), argb(46, 255, 255, 255))
    txIcon(g, 'left', prevX + 16, PG_Y + PG_H / 2, 13, canPrev ? (prevHov ? IC_GOLD_HI : IC_SOFT) : IC_FAINT, canPrev ? 1.0 : 0.55)
    if (canPrev) clicks.push({ x: prevX, y: PG_Y, w: 32, h: PG_H, action: 'cx:page:-1' })
    textR(g, font, pgTxt, pgRight, PG_Y + PG_H / 2, 12.5, SOFT, false)
    box(g, canNext ? (nextHov ? 'cardHov' : 'btnGhost') : 'btnOff', nextX, PG_Y, 32, PG_H, argb(200, 17, 19, 24), argb(46, 255, 255, 255))
    txIcon(g, 'right', nextX + 16, PG_Y + PG_H / 2, 13, canNext ? (nextHov ? IC_GOLD_HI : IC_SOFT) : IC_FAINT, canNext ? 1.0 : 0.55)
    if (canNext) clicks.push({ x: nextX, y: PG_Y, w: 32, h: PG_H, action: 'cx:page:1' })
  }
  function drawGridCell(g, e, cxp, cyp, sel, hov) {
    if (sel) {
      box(g, 'slotSel', cxp, cyp, CELL, CELL, argb(224, 16, 34, 30), argb(200, 110, 231, 183))
      boxTint(g, 'ringSel', cxp + 1, cyp + 1, CELL - 2, CELL - 2, 110 / 255, 231 / 255, 183 / 255, 0.9)
    } else if (hov) {
      box(g, 'slotHov', cxp, cyp, CELL, CELL, argb(220, 26, 25, 22), argb(210, 255, 228, 165))
    } else {
      box(g, 'slot', cxp, cyp, CELL, CELL, argb(200, 17, 19, 24), argb(33, 255, 255, 255))
    }
    if (isOwned(e)) {
      if (e.kind === 'item') {
        var st = stackOf(e.id)
        if (!st || !drawItem(g, st, cxp + CELL / 2, cyp + CELL / 2, 2.6)) drawMiniSilhouette(g, cxp + CELL / 2, cyp + CELL / 2, 3)
      } else {
        if (!txIcon(g, glyphOf(e), cxp + CELL / 2, cyp + CELL / 2, 34, iconColOf(e), 1.0)) drawMiniSilhouette(g, cxp + CELL / 2, cyp + CELL / 2, 3)
      }
    } else {
      drawMiniSilhouette(g, cxp + CELL / 2, cyp + CELL / 2, 3)
    }
  }
  function drawStepNodes(g, font, x, y, w, h, ms, own, total) {
    if (!ms || ms.length === 0) return
    var n = Math.min(3, ms.length)
    var xs = []
    for (var a = 0; a < n; a++) xs.push(Math.round(x + w * (a + 1) / (n + 1)))
    var cy = y + 76
    // 연결 레일
    for (var s = 0; s < xs.length - 1; s++) {
      var seg = xs[s + 1] - xs[s]
      var rightGot = msAchieved(own, total, ms[s + 1][0])
      fillRect(g, xs[s] + 10, cy - 1, seg - 20, 2, rightGot ? T(110, 231, 183, 0.55) : T(255, 255, 255, 0.12))
    }
    for (var i = 0; i < n; i++) {
      var pct = ms[i][0]
      var nm = String(ms[i][1])
      var got = msAchieved(own, total, pct)
      if (got) txGlow(g, xs[i], cy, 44, 44, 52, 211, 153, 0.34)
      if (!txFull(g, got ? 'nodeOn' : 'nodeOff', xs[i] - 13, cy - 13, 26, 26)) plainDot(g, xs[i], cy, 24, got ? 52 : 30, got ? 211 : 34, got ? 153 : 40, 1)
      if (got) txIcon(g, 'check', xs[i], cy, 12, IC_DARK, 1.0)
      else plainDot(g, xs[i], cy, 6, 176, 184, 197, 0.7)
      textC(g, font, String(pct) + '%', xs[i], y + 40, 12.5, got ? EMERALD_HI : MUTED, false)
      var lines = wrapText(font, nm, 176)
      for (var L = 0; L < lines.length && L < 2; L++) {
        var lineTxt = (L === 1 && lines.length > 2) ? (fit(font, lines[L], 176) + '…') : lines[L]
        textFitC(g, font, lineTxt, xs[i], y + 104 + L * 15, 10.5, 176, got ? WHITE : FAINT, false, 0.76)
      }
    }
  }
  function drawRight(g, font, mx, my, clicks) {
    if (VIEW.catId === 'bestiary') { drawRightBestiary(g, font, mx, my, clicks); return }
    var side = VIEW.side
    var catObj = VIEW.catObj
    var catL = catObj ? catObj.label : ''
    var all = VIEW.all
    var own = 0
    for (var i = 0; i < all.length; i++) if (isOwned(all[i])) own++
    var total = all.length
    textL(g, font, catL + ' 도감', RX, RH_TITLE_CY, 20, WHITE, false)
    var tW = twOf(font, catL + ' 도감', 20)
    fillRect(g, Math.round(RX + tW + 12), RH_TITLE_CY - 1, 26, 2, EMERALD)
    textR(g, font, own + ' / ' + total + '종', RX + RW, RH_TITLE_CY, 12.5, EMERALD_HI, false)
    drawSearchField(g, font, mx, my, side)
    drawFilterRow(g, font, mx, my, clicks, side, '못 얻은 것만')
    // 슬롯 그리드 8×4
    box(g, 'panel', RX, GRID_PANEL_Y, RW, GRID_PANEL_H, argb(214, 13, 15, 19), argb(46, 255, 255, 255))
    var fl = VIEW.filtered
    var start = ST.page[side] * PER_PAGE
    if (fl.length === 0) {
      textC(g, font, '조건에 맞는 항목이 없어요', RX + RW / 2, GRID_PANEL_Y + 122, 13, SOFT, false)
      textC(g, font, side === 'life' ? '생활 월드 품목만 보여 줘요' : 'RRPG 항목만 보여 줘요', RX + RW / 2, GRID_PANEL_Y + 148, 11.5, FAINT, false)
    } else {
      var selKey = ST.sel[side]
      for (var k = 0; k < PER_PAGE; k++) {
        var idx = start + k
        if (idx >= fl.length) break
        var e = fl[idx]
        var col = k % GRID_COLS
        var row = Math.floor(k / GRID_COLS)
        var cxp = GRID_X + col * (CELL + CELL_GAP)
        var cyp = GRID_Y + row * (CELL + CELL_GAP)
        var sel = (e.key === selKey)
        var chov = !sel && hit(mx, my, cxp, cyp, CELL, CELL)
        drawGridCell(g, e, cxp, cyp, sel, chov)
        clicks.push({ x: cxp, y: cyp, w: CELL, h: CELL, action: 'cx:cell:' + e.key })
      }
    }
    // 분류 보상 25% / 50% / 100%
    box(g, 'panel', RX, RWD_Y, RW, RWD_H, argb(214, 13, 15, 19), argb(46, 255, 255, 255))
    textL(g, font, '분류 보상', RX + 18, RWD_Y + 22, 12.5, MUTED, false)
    var ms = catObj ? catObj.ms : []
    var ach = msCount(own, total, ms)
    textR(g, font, ach + ' / ' + ms.length, RX + RW - 18, RWD_Y + 22, 12, SOFT, false)
    drawStepNodes(g, font, RX, RWD_Y, RW, RWD_H, ms, own, total)
  }

  // 몬스터 도감 — 우열 (8×3 그리드 + 상세 상자)
  function drawBestiaryDetail(g, font, e) {
    var x = RX, y = B_DETAIL_Y, w = RW, h = B_DETAIL_H
    box(g, 'panel', x, y, w, h, argb(214, 13, 15, 19), argb(46, 255, 255, 255))
    if (!e) {
      textC(g, font, '몬스터를 선택하세요', x + w / 2, y + h / 2, 13, SOFT, false)
      return
    }
    var owned = isOwned(e)
    if (!owned) {
      textC(g, font, '???', x + w / 2, y + 48, 22, SOFT, false)
      textC(g, font, '미발견 몬스터', x + w / 2, y + 78, 12.5, SOFT, false)
      textC(g, font, '1마리 처치하면 도감에 등록됩니다', x + w / 2, y + 100, 11.5, FAINT, false)
      textFitC(g, font, '등장 · ' + String(e.zone || '') + ' · ' + String(e.lv || ''), x + w / 2, y + 128, 11.5, w - 32, FAINT, false, 0.8)
      return
    }
    var note = String(e.statNote || '')
    if (e.dropNote) note = note ? (note + ' · 드롭 ' + String(e.dropNote)) : ('드롭 ' + String(e.dropNote))
    if (note) textFitR(g, font, note, x + w - 18, y + 22, 11, w - 36, FAINT, false, 0.72)
    // 왼쪽 — 체력 · 공격 · 방어
    var lx = x + 18, vx = x + 62, vw = 210
    textL(g, font, '몬스터 스탯', lx, y + 50, 11, FAINT, false)
    textL(g, font, '체력', lx, y + 76, 12.5, EMERALD_HI, false)
    textFitL(g, font, String(e.hp || '—'), vx, y + 76, 13, vw, WHITE, false, 0.76)
    textL(g, font, '공격', lx, y + 100, 12.5, EMERALD_HI, false)
    textFitL(g, font, String(e.atk || '—'), vx, y + 100, 13, vw, WHITE, false, 0.76)
    textL(g, font, '방어', lx, y + 124, 12.5, EMERALD_HI, false)
    textFitL(g, font, String(e.def || '—'), vx, y + 124, 13, vw, WHITE, false, 0.76)
    // 세로 구분선
    fillRect(g, x + 292, y + 38, 1, h - 58, T(255, 255, 255, 0.08))
    // 오른쪽 — 드롭 · 약점
    var rx0 = x + 310, rw = w - 328
    textL(g, font, '드롭', rx0, y + 50, 12.5, EMERALD_HI, false)
    var dl = wrapText(font, String(e.drops || '—'), rw)
    var dlMax = 3
    for (var i = 0; i < dl.length && i < dlMax; i++) {
      var lineTxt = (i === dlMax - 1 && dl.length > dlMax) ? (fit(font, dl[i], rw) + '…') : dl[i]
      textFitL(g, font, lineTxt, rx0, y + 72 + i * 17, 11.5, rw, SOFT, false, 0.76)
    }
    var wy = y + 72 + Math.min(dl.length, dlMax) * 17 + 8
    textL(g, font, '약점', rx0, wy, 12.5, EMERALD_HI, false)
    var wl = wrapText(font, String(e.weak || '—'), rw)
    var wlMax = Math.floor((y + h - 10 - wy) / 17)
    if (wlMax > 3) wlMax = 3
    if (wlMax < 1) wlMax = 1
    for (var k = 0; k < wl.length && k < wlMax; k++) {
      var wtxt = (k === wlMax - 1 && wl.length > wlMax) ? (fit(font, wl[k], rw) + '…') : wl[k]
      textFitL(g, font, wtxt, rx0, wy + 20 + k * 17, 11.5, rw, SOFT, false, 0.76)
    }
  }
  function drawRightBestiary(g, font, mx, my, clicks) {
    var side = VIEW.side
    var all = VIEW.all
    var found = 0
    for (var i = 0; i < all.length; i++) if (isOwned(all[i])) found++
    var total = all.length
    textL(g, font, '몬스터 도감', RX, RH_TITLE_CY, 20, WHITE, false)
    var tW = twOf(font, '몬스터 도감', 20)
    fillRect(g, Math.round(RX + tW + 12), RH_TITLE_CY - 1, 26, 2, EMERALD)
    textFitR(g, font, '발견 ' + found + ' / ' + total + ' · 총 처치 ' + fmtNum(totalKills()), RX + RW, RH_TITLE_CY, 12.5, RW - tW - 60, EMERALD_HI, false, 0.76)
    drawSearchField(g, font, mx, my, side)
    drawFilterRow(g, font, mx, my, clicks, side, '미발견만')
    // 그리드 8×3
    box(g, 'panel', RX, GRID_PANEL_Y, RW, B_GRID_PANEL_H, argb(214, 13, 15, 19), argb(46, 255, 255, 255))
    var fl = VIEW.filtered
    var start = ST.page[side] * BPER_PAGE
    if (fl.length === 0) {
      var only = !!ST.only[side]
      textC(g, font, '조건에 맞는 몬스터가 없어요', RX + RW / 2, GRID_PANEL_Y + 92, 13, SOFT, false)
      textC(g, font, only ? '모두 발견했어요!' : '검색어를 바꿔 보세요', RX + RW / 2, GRID_PANEL_Y + 118, 11.5, FAINT, false)
    } else {
      var selKey = ST.sel[side]
      for (var k = 0; k < BPER_PAGE; k++) {
        var idx = start + k
        if (idx >= fl.length) break
        var e = fl[idx]
        var col = k % GRID_COLS
        var row = Math.floor(k / GRID_COLS)
        var cxp = GRID_X + col * (CELL + CELL_GAP)
        var cyp = B_GRID_Y + row * (CELL + CELL_GAP)
        var sel = (e.key === selKey)
        var chov = !sel && hit(mx, my, cxp, cyp, CELL, CELL)
        drawGridCell(g, e, cxp, cyp, sel, chov)
        clicks.push({ x: cxp, y: cyp, w: CELL, h: CELL, action: 'cx:cell:' + e.key })
      }
    }
    drawBestiaryDetail(g, font, VIEW.selE)
  }

  // ══════════════════════════════════════════════════════════════
  // 12. 조작 — 분류 · 선택 · 필터 · 검색 · 페이지
  // ══════════════════════════════════════════════════════════════
  function setCategory(id) {
    var side = ST.side
    var cats = CC.catsOf(side)
    var ok = false
    for (var i = 0; i < cats.length; i++) if (cats[i].id === String(id || '')) ok = true
    if (!ok) return false
    if (ST.cat[side] !== String(id)) {
      ST.cat[side] = String(id)
      ST.page[side] = 0
      ST.sel[side] = ''
      playSfxSet('tab')
    }
    return true
  }
  function selectEntry(key) {
    ST.sel[ST.side] = String(key || '')
    playSfxSet('click')
    return true
  }
  function toggleOnly() {
    ST.only[ST.side] = !ST.only[ST.side]
    ST.page[ST.side] = 0
    ST.sel[ST.side] = ''
    playSfxSet('click')
    return true
  }
  function setSearch(text) {
    var v = trimStr(text)
    if (v === ST.search[ST.side]) return false
    ST.search[ST.side] = v
    ST.page[ST.side] = 0
    ST.sel[ST.side] = ''
    return true
  }
  function pageStep(dir) {
    var side = ST.side
    var fl = filteredOf(side, curCatId())
    var pages = pagesOf(fl, curCatId())
    var np = (ST.page[side] || 0) + (dir < 0 ? -1 : 1)
    if (np < 0) np = 0
    if (np > pages - 1) np = pages - 1
    if (np !== ST.page[side]) { ST.page[side] = np; playSfxSet('page') }
    return true
  }
  function placeBoxIn(box, L, rx, ry, rw, rh) {
    if (!box) return
    var x = Math.round(L.ox + rx * L.k)
    var y = Math.round(L.oy + ry * L.k)
    var w = Math.max(8, Math.round(rw * L.k))
    var h = Math.max(8, Math.round(rh * L.k))
    try { box.setX(x) } catch (e1) { try { box.x = x } catch (e2) {} }
    try { box.setY(y) } catch (e3) { try { box.y = y } catch (e4) {} }
    try { box.setWidth(w) } catch (e5) { try { box.width = w } catch (e6) {} }
    try { box.setHeight(h) } catch (e7) { try { box.height = h } catch (e8) {} }
  }

  // ══════════════════════════════════════════════════════════════
  // 13. 화면 열기 · 닫기 · 입력
  // ══════════════════════════════════════════════════════════════
  function closeScreenNow() {
    try { mc.setScreen(null) } catch (e) {}
    if (currentScreen) currentScreen = null
    searchBox = null
    boxSide = ''
  }
  function openOtherTab(id) {
    var t = String(id || '')
    if (!t || t === 'codex') return true
    playSfxSet('tab')
    try {
      if (MC && MC.cli && typeof MC.cli.openTab === 'function') {
        if (MC.cli.openTab(t)) return true
      }
    } catch (e1) {}
    if (t === 'menu' || t === 'stats') {
      try {
        if (MC && MC.cli && typeof MC.cli.openMenu === 'function' && t === 'menu') { if (MC.cli.openMenu()) return true }
      } catch (e2) {}
    }
    return false
  }
  function onSearchInput(v) {
    setSearch(String(v || ''))
  }

  function openScreen() {
    try { CC.refresh() } catch (eR) {}
    try { syncSide() } catch (eS) {}
    boxSide = ''
    requestSync()
    var scr = new JavaAdapter(McScreen, {
      init() {
        this.super$init()
        searchBox = null
        boxSide = ST.side
        if (!McEditBox) return
        try {
          var b = new McEditBox(this.font, 0, 0, 100, 12, Text.of('이름 · 얻는 곳 검색'))
          try { b.setMaxLength(24) } catch (e1) {}
          try { b.setBordered(false) } catch (e2) {}
          try { b.setTextColor((0xFFF2F5F9 | 0)) } catch (e3) {}
          try { b.setTextShadow(false) } catch (e4) {}
          try { b.setValue(String(ST.search[ST.side] || '')) } catch (e5) {}
          searchBox = b
        } catch (eB) { searchBox = null }
      },

      renderBackground(g, mx, my, partialTick) {},

      render(g, mx, my, partialTick) {
        this.super$renderBackground(g, mx, my, partialTick)
        try {
          var s0 = syncSide()
          if (boxSide !== s0) {
            boxSide = s0
            if (searchBox) { try { searchBox.setValue(String(ST.search[s0] || '')) } catch (eSw) {} }
          } else if (searchBox) {
            var typed = String(searchBox.getValue() || '')
            if (trimStr(typed) !== ST.search[s0]) onSearchInput(typed)
          }
        } catch (eTyped) {}
        var font = this.font
        var clicks = []
        var L = layout(this.width, this.height)
        var sc = L.k
        var vmx = (mx - L.ox) / sc
        var vmy = (my - L.oy) / sc
        try {
          g.pose().pushPose()
          g.pose().translate(L.ox, L.oy, 0)
          if (sc !== 1) g.pose().scale(sc, sc, 1)
        } catch (ePose) {}
        try {
          prepareView()
          drawGlowBackground(g)
          drawWindow(g)
          drawBrandPill(g, font)
          drawCloseBtn(g, font, vmx, vmy, clicks)
          drawDock(g, font, vmx, vmy, clicks, 'codex')
          drawHeader(g, font)
          drawMilestoneStrip(g, font, VIEW.side)
          drawCatPanel(g, font, vmx, vmy, clicks)
          drawMyCodex(g, font, VIEW.side)
          drawCenter(g, font)
          drawRight(g, font, vmx, vmy, clicks)
        } catch (eDraw) {
          console.error(logTag + '그리기 오류(' + ST.side + '): ' + eDraw)
        }
        try { g.pose().popPose() } catch (ePop) {}
        this.clicks = clicks

        // 검색칸(EditBox) — 화면 좌표에 따로 앉힌다 (Menu_Client·Mail 과 같은 방식)
        try {
          if (searchBox) {
            placeBoxIn(searchBox, L, SB_X + 42, SB_Y + 12, SB_W - 56, 16)
            try { searchBox.setVisible(true) } catch (eV) {}
            if (typeof searchBox.render === 'function') searchBox.render(g, mx, my, partialTick)
          }
        } catch (eBox) {}
      },

      mouseClicked(mx, my, button) {
        try { if (this.super$mouseClicked(mx, my, button)) return true } catch (eS) {}
        if (button !== 0) return false
        var L = layout(this.width, this.height)
        var vx = (mx - L.ox) / L.k
        var vy = (my - L.oy) / L.k
        try {
          if (searchBox && searchBox.visible !== false) {
            if (typeof searchBox.isMouseOver === 'function' && searchBox.isMouseOver(mx, my)) {
              try { this.setFocused(searchBox) } catch (eF) {}
              try { searchBox.setFocused(true) } catch (eF2) {}
              try { searchBox.mouseClicked(mx, my, button) } catch (eC) {}
              return true
            }
          }
        } catch (e0) {}
        var cl = this.clicks || []
        for (var i = cl.length - 1; i >= 0; i--) {
          var a = cl[i]
          if (!a) continue
          if (!hit(vx, vy, a.x, a.y, a.w, a.h)) continue
          var act = String(a.action || '')
          if (act === 'close') { playSfxSet('click'); closeScreenNow(); return true }
          if (act.indexOf('tab:') === 0) { openOtherTab(act.substring(4)); return true }
          if (act.indexOf('cx:cat:') === 0) { setCategory(act.substring(7)); return true }
          if (act.indexOf('cx:cell:') === 0) { selectEntry(act.substring(8)); return true }
          if (act === 'cx:only') { toggleOnly(); return true }
          if (act.indexOf('cx:page:') === 0) { pageStep(act.substring(8) === '-1' ? -1 : 1); return true }
          return true
        }
        // 빈 곳 클릭 → 검색칸 포커스 해제
        try { if (searchBox && searchBox.isFocused && searchBox.isFocused()) { searchBox.setFocused(false); this.setFocused(null) } } catch (eBlur) {}
        return false
      },

      mouseScrolled(mx, my, scrollX, scrollY) {
        try {
          if (scrollY) { pageStep(scrollY < 0 ? 1 : -1); return true }
        } catch (eSc) {}
        try { return this.super$mouseScrolled ? this.super$mouseScrolled(mx, my, scrollX, scrollY) : false } catch (eS2) { return false }
      },

      keyPressed(keyCode, scanCode, modifiers) {
        if (keyCode === 256) {
          var bf = false
          try { bf = !!(searchBox && typeof searchBox.isFocused === 'function' && searchBox.isFocused()) } catch (e1) {}
          if (bf) {
            try { searchBox.setFocused(false) } catch (e2) {}
            try { this.setFocused(null) } catch (e3) {}
            return true
          }
          playSfxSet('click')
          closeScreenNow()
          return true
        }
        try { return this.super$keyPressed(keyCode, scanCode, modifiers) } catch (eK) { return false }
      },

      charTyped(ch, modifiers) {
        try { return this.super$charTyped(ch, modifiers) } catch (eC) { return false }
      },

      removed() {
        if (currentScreen === this) currentScreen = null
        searchBox = null
        boxSide = ''
      },

      isPauseScreen() { return false }
    }, Text.of('도감'))

    currentScreen = scr
    try {
      mc.setScreen(scr)
      playSfxSet('open')
    } catch (eSet) {
      console.error(logTag + '화면 전환 실패: ' + eSet)
      currentScreen = null
    }
    return true
  }

  // ══════════════════════════════════════════════════════════════
  // 14. 다리 (MenuCore.cli.openTab('codex') → 이 화면) · QA 디버그
  // ══════════════════════════════════════════════════════════════
  try {
    CC.cli.open = function () { return openScreen() }
    CC.cli.close = function () { closeScreenNow() }
    CC.cli.isOpen = function () { return !!currentScreen }
    CC.cli.kind = function () { return currentScreen ? 'codex' : '' }
    CC.cli.state = function () {
      return {
        side: ST.side, cat: ST.cat[ST.side], search: ST.search[ST.side], only: !!ST.only[ST.side],
        sel: ST.sel[ST.side], page: ST.page[ST.side], rec: REC.at
      }
    }
    CC.cli.debug = {
      open: function () { return openScreen() },
      layout: function () { return LAY },
      clicks: function () { return (currentScreen && currentScreen.clicks) ? currentScreen.clicks : [] },
      screen: function () { return currentScreen },
      box: function () { return searchBox },
      dim: function () { return dimName() },
      setDim: function (d) {
        FORCE_DIM = (d === null || d === undefined || d === '') ? '' : String(d)
        syncSide()
        return ST.side
      },
      side: function () { return ST.side },
      cat: function () { return curCatId() },
      setCat: setCategory,
      setOnly: function (b) { ST.only[ST.side] = !!b; ST.page[ST.side] = 0; ST.sel[ST.side] = ''; return true },
      toggleOnly: toggleOnly,
      setSearch: setSearch,
      select: selectEntry,
      pageStep: pageStep,
      refresh: function () { CC.refresh(); NAME_CACHE = {}; STACK_CACHE = {}; RARITY_CACHE = {}; return true },
      entries: function (catId) {
        var id = String(catId || curCatId())
        var list = CC.entriesOf(id)
        var out = []
        for (var i = 0; i < list.length; i++) {
          var e = list[i]
          out.push({ key: e.key, no: e.no, noText: e.noText, kind: e.kind, id: e.id, name: nameOf(e), price: e.price, src: e.src, sub: e.sub || '', owned: isOwned(e), date: dateLine(e) })
        }
        return out
      },
      view: function () {
        var fl = VIEW.filtered
        return {
          side: VIEW.side, catId: VIEW.catId, catLabel: VIEW.catObj ? VIEW.catObj.label : '',
          total: VIEW.all.length, filtered: fl.length, pages: VIEW.pages, page: ST.page[VIEW.side],
          selKey: ST.sel[VIEW.side], selName: VIEW.selE ? nameOf(VIEW.selE) : '', selOwned: VIEW.selE ? isOwned(VIEW.selE) : false
        }
      },
      stats: function () { return { side: sideStats(ST.side), cat: catStats(curCatId()) } },
      catStats: catStats,
      sideStats: sideStats,
      milestones: function (side) {
        var sd = String(side || ST.side)
        var st = sideStats(sd)
        var list = msList()
        var out = []
        for (var i = 0; i < list.length; i++) out.push({ pct: list[i].pct, money: list[i].money, title: list[i].title, got: msAchieved(st.own, st.total, list[i].pct) })
        return out
      },
      setRecords: function (obj) {
        var next = {}
        if (obj) { for (var k in obj) if (obj.hasOwnProperty(k)) next[String(k)] = Number(obj[k]) }
        REC.map = next
        REC.at = nowMs()
        return true
      },
      record: function (key, ts) { REC.map[String(key)] = Number(ts); REC.at = nowMs(); return true },
      clearRecords: function () { REC.map = {}; REC.at = nowMs(); return true },
      records: function () { return REC.map },
      setKills: function (obj) {
        var next = {}
        if (obj) { for (var k in obj) if (obj.hasOwnProperty(k)) next[String(k)] = Number(obj[k]) || 0 }
        KILLS.map = next
        KILLS.at = nowMs()
        return true
      },
      kill: function (key, n) { KILLS.map[String(key)] = Number(n) || 0; KILLS.at = nowMs(); return true },
      clearKills: function () { KILLS.map = {}; KILLS.at = nowMs(); return true },
      kills: function () { return KILLS.map },
      totalKills: totalKills,
      killsOf: killsOf,
      recent: function (side) {
        var arr = recentOf(side || ST.side)
        var out = []
        for (var i = 0; i < arr.length; i++) out.push({ key: arr[i].e.key, name: nameOf(arr[i].e), t: arr[i].t })
        return out
      },
      rewards: function (catId) {
        var id = String(catId || curCatId())
        var cat = CC.catById(id)
        var st = catStats(id)
        var out = []
        if (cat && cat.ms) {
          for (var i = 0; i < cat.ms.length; i++) out.push({ pct: cat.ms[i][0], name: cat.ms[i][1], got: msAchieved(st.own, st.total, cat.ms[i][0]) })
        }
        return out
      },
      itemName: itemName,
      stackOf: stackOf
    }
  } catch (eCl) {
    console.error(logTag + '다리 연결 실패: ' + eCl)
  }

  console.info(logTag + '클라 v3(모노 다크 글래스) 준비 완료 — 도감 탭 · 생활/RRPG 차원 분리 · 마일스톤 25/50/75/100% 핀')
})()
