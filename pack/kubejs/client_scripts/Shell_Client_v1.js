// kubejs/client_scripts/Shell_Client_v1.js
// 🧭 9탭 공용 셸 — UNIFIED_SHELL_SPEC v1 «SHELL-1600» (2027-01-02 · 1단계)
//
//   형락님 확정: "스킬·메뉴·낚시까지 포함해서 전부 SHELL-1600으로 통일해 주세요."
//   감사 문서 ui_unify_audit_work/UI_SHELL_AUDIT.md §6 UNIFIED_SHELL_SPEC v1 단일 구현.
//
// ── 규격 (화면 좌표와 무관한 "셸 레이어") ──────────────────────────
//   · 논리 1600×900 · k = min(sw/1600, sh/900) · ox/oy 가운데 정렬
//   · M1 (sh >= 330) 표준:
//       창 (70,62,1460×804) r30 · 바탕 rgb(14,15,18) α0.86 · 1px 흰 α0.20
//       브랜드 필 (24,16,h36) · 닫기 원 ✕ 중심(1552,34) r19 · 독 레일 x=152 (96..846)
//       독 타일 x=86 56×56 · 위 그룹 y=110+74i · 메뉴 y=782
//       활성 = dockOn(18,52,42 α0.88 · 민트 테두리) + 84×84 글로우 · 아이콘 22 @(114,y+22) · 라벨 9.6 @(114,y+44)
//       푸터 y=880 · ESC 키캡 (24,869,kw×22) · 우측 태그 우측정렬 x=1544
//       콘텐츠 헤더 기준선: 아이콘 중심 (190,114) 28 · 제목 x=210 cy=114 28em · 배지 x=210+제목폭+18 · 부제 x=210 y=138 11.5em
//   · M2 (sh < 330, 예 480×270) 컴팩트 — 화면 px 직접(k=1):
//       창 (2,2,sw−4,sh−4) r14 · 브랜드 필/푸터 없음
//       독 x=6 48×28 · 위 그룹 y=8+30i · 메뉴 y=sh−8−28 · 활성 = 유리 + 좌측 3px 민트 바
//       닫기 14×14 ✕ @(sw−20,6) · 콘텐츠 뷰포트 (60,6,sw−66,sh−12)
//
// ── 노출 ────────────────────────────────────────────────────────
//   KubeJS 는 client/server 스크립트에서 global 새 키 대입을 막는다
//   ('global' cannot be assigned to in client or server scripts → 파일 로드 실패).
//   그래서 startup 이 이미 만든 기존 그릇(global.MenuCore 등)의 속성으로 붙인다.
//     global.MenuCore.UiShell = { layout, drawBackdrop, drawFrame, drawHeader, drawFooter,
//                                 hitClose, hitDock, openTab, ... }
//   각 화면은 렌더 시점에 lazy 로 찾는다 (파일 로드 순서: RpgShop·Mail·Ranking 이 Shell 보다 먼저).
//   startup_scripts 무변경 → 서버 재시작 없이 client 만으로 반영.
//
// ── 텍스처 ──────────────────────────────────────────────────────
//   assets/kubejs/textures/gui/shell/ — 기존 glass 셸 텍스처와 md5 동일한 정본(win9·dockOn·dockOff·brand·closeC·
//   chipOff·fillTint·glow·backdrop + icons 34칸 아틀라스). 모든 blit 은 rawBlit 하나를 거친다.
//
// Rhino 규칙: var 만 · 화살표/템플릿 금지 · 블록 안 var 금지(함수 첫머리에 모아 선언) · 전역 새 키 대입 없음.
(function () {
  'use strict'

  var TAG = '[UiShell] '

  var McMinecraft = null
  var mc = null
  try { McMinecraft = Java.loadClass('net.minecraft.client.Minecraft'); mc = McMinecraft.getInstance() } catch (e0) { mc = null }
  var RenderSysCls = null
  try { RenderSysCls = Java.loadClass('com.mojang.blaze3d.systems.RenderSystem') } catch (eRs) { RenderSysCls = null }

  var errOnce = {}
  function logOnce(key, err) {
    if (errOnce[key]) return
    errOnce[key] = true
    try { console.error(TAG + key + ' 오류: ' + err) } catch (e) {}
  }

  // ══════════════════════════════════════════════════════════════
  // 1. 색 · 공통 도구
  // ══════════════════════════════════════════════════════════════
  function argb(a, r, g, b) {
    return (((a & 0xFF) << 24) | ((r & 0xFF) << 16) | ((g & 0xFF) << 8) | (b & 0xFF)) | 0
  }
  function clamp(v, lo, hi) {
    if (!(v >= lo)) return lo
    if (v > hi) return hi
    return v
  }
  // 글자 알파를 어두운 유리 배경(~11,12,15)에 미리 합성한 불투명 색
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
  var EMERALD_HI = T(110, 231, 183, 1)
  var RED = T(255, 122, 112, 1)
  var IC_EMERALD = argb(255, 110, 231, 183)

  function gRoot() {
    return (typeof global !== 'undefined' && global) ? global : null
  }

  // ══════════════════════════════════════════════════════════════
  // 2. 규격 상수 — UNIFIED_SHELL_SPEC v1 (SHELL-1600)
  // ══════════════════════════════════════════════════════════════
  var GW = 1600
  var GH = 900
  var MODE_M2_BELOW = 330

  // M1 표준 (논리 좌표)
  var WIN_X = 70
  var WIN_Y = 62
  var WIN_W = 1460
  var WIN_H = 804
  var WIN_FILL = argb(220, 14, 15, 18)
  var WIN_EDGE = argb(51, 255, 255, 255)

  var RAIL_X = 152
  var RAIL_Y0 = 96
  var RAIL_Y1 = 846

  var DOCK_X = 86
  var DOCK_W = 56
  var DOCK_TOP_Y = 110
  var DOCK_STEP = 74
  var DOCK_MENU_Y = 782

  var CLOSE_CX = 1552
  var CLOSE_CY = 34
  var CLOSE_R = 19

  var BRAND_X = 24
  var BRAND_Y = 16
  var BRAND_H = 36

  var FOOT_X = 24
  var FOOT_Y = 880
  var FOOT_RIGHT = 1544

  var CONTENT_X = 168
  var CONTENT_Y = 96
  var CONTENT_W = 1338
  var CONTENT_H = 746

  var HDR_ICON_X = 190
  var HDR_ICON_Y = 114
  var HDR_ICON_SIZE = 28
  var HDR_TITLE_X = 210
  var HDR_TITLE_CY = 114
  var HDR_TITLE_EM = 28
  var HDR_BADGE_GAP = 18
  var HDR_SUB_X = 210
  var HDR_SUB_Y = 138
  var HDR_SUB_EM = 11.5
  var HDR_SUB_MAXW = 1296

  var WALLET_X = 1238
  var WALLET_Y = 92
  var WALLET_W = 268
  var WALLET_H = 48

  // M2 컴팩트 (sh < 330 · 화면 px 직접)
  var M2_DOCK_X = 6
  var M2_DOCK_W = 48
  var M2_DOCK_H = 28
  var M2_DOCK_TOP = 8
  var M2_DOCK_STEP = 30
  var M2_DOCK_BOTTOM = 8
  var M2_CLOSE = 14
  var M2_VP_X = 60
  var M2_VP_Y = 6
  var M2_VP_W_MARGIN = 66
  var M2_VP_H_MARGIN = 12

  // ══════════════════════════════════════════════════════════════
  // 3. 텍스처 — assets/kubejs/textures/gui/shell/
  // ══════════════════════════════════════════════════════════════
  var SH = 'textures/gui/shell/'
  var ICON_CELL = 128
  var ICON_N = 34
  var TEXDEF = {
    backdrop: { path: SH + 'backdrop.png', size: [800, 450] },
    glow: { path: SH + 'glow.png', size: [128, 128] },
    icons: { path: SH + 'icons.png', size: [128 * 34, 128] },
    win9: { path: SH + 'win9.png', size: [136, 136], corner: 34 },
    fillTint: { path: SH + 'filltint.png', size: [64, 64], corner: 16 },
    dockOn: { path: SH + 'dockon.png', size: [64, 64], corner: 16 },
    dockOff: { path: SH + 'dockoff.png', size: [64, 64], corner: 16 },
    brand: { path: SH + 'brand.png', size: [72, 72], corner: 18 },
    closeC: { path: SH + 'closec.png', size: [76, 76], corner: 19 },
    chipOff: { path: SH + 'chipoff.png', size: [60, 60], corner: 15 }
  }
  // icons.png 칸 순서 — codex_glass 아틀라스(34칸)와 같은 순서. 셸이 쓰는 글리프만 여기 적는다.
  var ICON_IDX = {
    book: 0, crown: 2, user: 6, chart: 7, sparkle: 8, plant: 9,
    storefront: 10, fish: 11, users: 12, gear: 13, x: 20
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
      try { if (mc) rm = mc.getResourceManager() } catch (eRm) { rm = null }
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

  // ══════════════════════════════════════════════════════════════
  // 5. 차원 · 탭 (MenuCore.tabsForDim 재사용 — startup 무변경)
  // ══════════════════════════════════════════════════════════════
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
        try { var kk = d(); if (kk) { try { out = dimNorm(kk.location()) } catch (eL) { out = '' } if (!out) out = dimNorm(kk) } } catch (eD) {}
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
    try { mci = mc } catch (eM0) { mci = null }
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
  var DOCK_FALLBACK = [
    { id: 'character', label: '캐릭터' }, { id: 'stats', label: '능력치' }, { id: 'skill', label: '스킬' },
    { id: 'life', label: '생활' }, { id: 'shop', label: '상점' }, { id: 'fishing', label: '낚시' },
    { id: 'party', label: '파티' }, { id: 'codex', label: '도감' }, { id: 'menu', label: '메뉴' }
  ]
  function sideTabs() {
    try {
      var g0 = gRoot()
      var mc0 = g0 ? g0.MenuCore : null
      if (mc0 && typeof mc0.tabsForDim === 'function') {
        var t0 = mc0.tabsForDim(dimIdNow())
        if (t0 && t0.length) return t0
      }
    } catch (eT) {}
    return DOCK_FALLBACK
  }
  function glyphOf(id) {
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
    return 'gear'
  }

  // ══════════════════════════════════════════════════════════════
  // 6. layout(sw, sh) — M1 / M2 공통 좌표계
  //   L.k · L.ox · L.oy 는 "콘텐츠 pose 변환" (화면 px = ox + 논리 x · k)
  //   M1: 논리 1600×900 캔버스 k-fit (예전과 동일) / M2: 논리 콘텐츠(창 70,62,1460×804)를 뷰포트에 fit
  //   셸(창·독·닫기·브랜드·푸터)은 M1=논리 pose, M2=화면 px(identity pose) 에서 그린다.
  // ══════════════════════════════════════════════════════════════
  var LAST = null

  function dockTilesM1(tabs) {
    var out = []
    var i, topIdx = 0
    for (i = 0; i < tabs.length; i++) {
      var tb = tabs[i]
      var id = String(tb.id)
      var ty
      if (id === 'menu') ty = DOCK_MENU_Y
      else { ty = DOCK_TOP_Y + topIdx * DOCK_STEP; topIdx++ }
      out.push({ id: id, label: String(tb.label || id), x: DOCK_X, y: ty, w: DOCK_W, h: DOCK_W })
    }
    return out
  }
  // M2 컴팩트 독 — 기본 48×28 · step 30. 화면이 낮으면(예: 427×240 · 320×180) 위 그룹을 줄여 메뉴 타일과 겹치지 않게 한다
  function dockTilesM2(tabs, sh) {
    var out = []
    var i, topIdx = 0, nTop = 0
    var menuY = Math.round(sh - M2_DOCK_BOTTOM - M2_DOCK_H)
    for (i = 0; i < tabs.length; i++) if (String(tabs[i].id) !== 'menu') nTop++
    var step = M2_DOCK_STEP
    var th = M2_DOCK_H
    if (nTop > 0 && (M2_DOCK_TOP + (nTop - 1) * step + th) > menuY - 4) {
      step = Math.max(14, Math.floor((menuY - 4 - M2_DOCK_TOP) / nTop))
      th = Math.max(12, Math.min(M2_DOCK_H, step - 2))
    }
    for (i = 0; i < tabs.length; i++) {
      var tb = tabs[i]
      var id = String(tb.id)
      var ty, hh
      if (id === 'menu') { ty = menuY; hh = M2_DOCK_H }
      else { ty = M2_DOCK_TOP + topIdx * step; hh = th; topIdx++ }
      out.push({ id: id, label: String(tb.label || id), x: M2_DOCK_X, y: ty, w: M2_DOCK_W, h: hh })
    }
    return out
  }
  // pose 좌표(셸) → 콘텐츠 논리 좌표(클릭 풀 · 화면 hit-test 공통)
  function toLogicalRect(L, r) {
    return { x: (r.x - L.ox) / L.k, y: (r.y - L.oy) / L.k, w: r.w / L.k, h: r.h / L.k }
  }
  function toLogicalX(L, x) { return (x - L.ox) / L.k }
  function toLogicalY(L, y) { return (y - L.oy) / L.k }

  function layout(sw, sh) {
    var w = Number(sw) || GW
    var h = Number(sh) || GH
    if (!(w > 0)) w = GW
    if (!(h > 0)) h = GH
    var mode = (h < MODE_M2_BELOW) ? 'M2' : 'M1'
    var L = { sw: w, sh: h, mode: mode }
    var tabs = sideTabs()
    var i
    if (mode === 'M1') {
      var k = Math.min(w / GW, h / GH)
      if (!(k > 0.01)) k = 0.01
      L.k = k
      L.ox = Math.round((w - GW * k) / 2)
      L.oy = Math.round((h - GH * k) / 2)
      L.win = { x: WIN_X, y: WIN_Y, w: WIN_W, h: WIN_H }
      L.content = { x: CONTENT_X, y: CONTENT_Y, w: CONTENT_W, h: CONTENT_H }
      L.brand = { x: BRAND_X, y: BRAND_Y, h: BRAND_H }
      L.foot = { x: FOOT_X, y: FOOT_Y, right: FOOT_RIGHT }
      L.rail = { x: RAIL_X, y0: RAIL_Y0, y1: RAIL_Y1 }
      L.close = { cx: CLOSE_CX, cy: CLOSE_CY, r: CLOSE_R, x: CLOSE_CX - CLOSE_R, y: CLOSE_CY - CLOSE_R, w: CLOSE_R * 2, h: CLOSE_R * 2 }
      L.dock = dockTilesM1(tabs)
      L.space = 'logical'
    } else {
      var vpX = M2_VP_X
      var vpY = M2_VP_Y
      var vpW = Math.max(1, w - M2_VP_W_MARGIN)
      var vpH = Math.max(1, h - M2_VP_H_MARGIN)
      var kc = Math.min(vpW / WIN_W, vpH / WIN_H)
      if (!(kc > 0.005)) kc = 0.005
      L.k = kc
      L.ox = vpX - WIN_X * kc
      L.oy = vpY - WIN_Y * kc
      L.win = { x: 2, y: 2, w: w - 4, h: h - 4 }
      L.content = { x: vpX, y: vpY, w: vpW, h: vpH }
      L.brand = null
      L.foot = null
      L.rail = null
      var cs = M2_CLOSE
      L.close = { cx: w - 20 + cs / 2, cy: 6 + cs / 2, r: cs / 2, x: w - 20, y: 6, w: cs, h: cs }
      L.dock = dockTilesM2(tabs, h)
      L.space = 'screen'
    }
    // 클릭 풀용 논리 좌표 사각형 (M1 은 셸 좌표와 동일)
    L.closeClick = (L.space === 'logical') ? { x: L.close.x, y: L.close.y, w: L.close.w, h: L.close.h } : toLogicalRect(L, L.close)
    L.dockClick = []
    for (i = 0; i < L.dock.length; i++) {
      var d0 = L.dock[i]
      var lr = (L.space === 'logical') ? { x: d0.x, y: d0.y, w: d0.w, h: d0.h } : toLogicalRect(L, d0)
      L.dockClick.push({ id: d0.id, label: d0.label, x: lr.x, y: lr.y, w: lr.w, h: lr.h })
    }
    L.header = {
      iconX: HDR_ICON_X, iconY: HDR_ICON_Y, iconSize: HDR_ICON_SIZE,
      titleX: HDR_TITLE_X, titleCy: HDR_TITLE_CY, titleEm: HDR_TITLE_EM,
      badgeGap: HDR_BADGE_GAP, subX: HDR_SUB_X, subY: HDR_SUB_Y, subEm: HDR_SUB_EM
    }
    L.wallet = { x: WALLET_X, y: WALLET_Y, w: WALLET_W, h: WALLET_H }
    LAST = L
    return L
  }
  function lastLayout() { return LAST }

  // ══════════════════════════════════════════════════════════════
  // 7. 셸 그리기
  // ══════════════════════════════════════════════════════════════
  function drawBackdrop(g) {
    var L = LAST
    if (!L) return false
    var w = (L.mode === 'M2') ? L.sw : GW
    var h = (L.mode === 'M2') ? L.sh : GH
    if (txFull(g, 'backdrop', 0, 0, w, h, 1, 1, 1, 1)) return true
    fillRect(g, 0, 0, w, h, argb(255, 11, 12, 16))
    return false
  }

  function drawBrandPill(g, font, word) {
    var s = String(word === undefined || word === null ? '' : word)
    if (!s) return 0
    var wBrand = twOf(font, 'RAKS CREATE', 14)
    var wWord = twOf(font, s, 14)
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
    textL(g, font, s, dx + 14, BRAND_Y + 17.5, 14, T(245, 247, 250, 0.80), false)
    return w
  }

  // M1 셸 — 현재 pose 가 논리(1600×900) 좌표일 때 호출. mx/my 도 논리 좌표.
  function drawFrameM1(g, font, L, opts) {
    var mx = Number(opts.mx) || 0
    var my = Number(opts.my) || 0
    var activeId = String(opts.activeId || '')
    var i, d, tb
    // 레일
    fillRect(g, RAIL_X, RAIL_Y0, 1, RAIL_Y1 - RAIL_Y0, T(255, 255, 255, 0.08))
    // 창
    box(g, 'win9', WIN_X, WIN_Y, WIN_W, WIN_H, WIN_FILL, WIN_EDGE)
    // 브랜드 필
    drawBrandPill(g, font, opts.title)
    // 닫기 단추
    var bx = CLOSE_CX - CLOSE_R
    var by = CLOSE_CY - CLOSE_R
    var hovC = hit(mx, my, bx, by, CLOSE_R * 2, CLOSE_R * 2)
    if (hovC) txGlow(g, CLOSE_CX, CLOSE_CY, 56, 56, 255, 255, 255, 0.16)
    box(g, 'closeC', bx, by, CLOSE_R * 2, CLOSE_R * 2, argb(184, 14, 16, 20), argb(87, 255, 255, 255))
    txIcon(g, 'x', CLOSE_CX, CLOSE_CY, 15, T(255, 255, 255, 0.92), 1.0)
    // 독
    var hovId = ''
    for (i = 0; i < L.dock.length; i++) {
      d = L.dock[i]
      var id = d.id
      var cx = d.x + d.w / 2
      var ty = d.y
      var on = (id === activeId)
      var hov = !on && hit(mx, my, d.x, ty, d.w, d.h)
      if (hov) hovId = id
      if (on) {
        txGlow(g, cx, ty + d.h / 2, 84, 84, 52, 211, 153, 0.30)
        box(g, 'dockOn', d.x, ty, d.w, d.h, argb(225, 18, 52, 42), argb(184, 110, 231, 183))
        txIcon(g, glyphOf(id), cx, ty + 22, 22, IC_EMERALD, 1.0)
        textC(g, font, d.label, cx, ty + 44, 9.6, WHITE, false)
      } else {
        box(g, 'dockOff', d.x, ty, d.w, d.h, argb(12, 255, 255, 255), null)
        if (hov) boxTint(g, 'fillTint', d.x, ty, d.w, d.h, 1, 1, 1, 0.05)
        txIcon(g, glyphOf(id), cx, ty + 22, 21, T(255, 255, 255, hov ? 0.78 : 0.58), 1.0)
        textC(g, font, d.label, cx, ty + 44, 9.6, T(176, 184, 197, hov ? 0.95 : 0.80), false)
      }
    }
    return { hoverClose: hovC, hoverDock: hovId }
  }

  // M2 컴팩트 셸 — 현재 pose 가 화면 px(identity). mx/my 도 화면 px.
  function drawFrameM2(g, font, L, opts) {
    var mx = Number(opts.mx) || 0
    var my = Number(opts.my) || 0
    var activeId = String(opts.activeId || '')
    var i, d
    // 창
    box(g, 'win9', 2, 2, Math.round(L.sw) - 4, Math.round(L.sh) - 4, WIN_FILL, WIN_EDGE)
    // 닫기 14×14 ✕ (우상단 내부 · 원형 판 없음)
    var cx0 = L.close.x
    var cy0 = L.close.y
    var hovC = hit(mx, my, cx0, cy0, L.close.w, L.close.h)
    if (hovC) txGlow(g, cx0 + L.close.w / 2, cy0 + L.close.h / 2, 28, 28, 255, 255, 255, 0.18)
    txIcon(g, 'x', cx0 + L.close.w / 2, cy0 + L.close.h / 2, M2_CLOSE, T(255, 255, 255, 0.92), 1.0)
    // 독 48×28
    var hovId = ''
    for (i = 0; i < L.dock.length; i++) {
      d = L.dock[i]
      var id = d.id
      var cx = d.x + d.w / 2
      var cy = d.y + d.h / 2
      var on = (id === activeId)
      var hov = !on && hit(mx, my, d.x, d.y, d.w, d.h)
      if (hov) hovId = id
      var tall = (d.h >= 24)
      var iconY = tall ? (d.y + Math.round(d.h * 0.32)) : (d.y + Math.round(d.h / 2))
      var labelY = d.y + Math.round(d.h * 0.64)
      var iconSz = (d.h >= 24) ? 14 : Math.max(8, Math.min(14, d.h - 4))
      if (on) {
        txGlow(g, cx, cy, Math.min(64, d.w), Math.min(44, d.h + 12), 52, 211, 153, 0.24)
        box(g, 'dockOn', d.x, d.y, d.w, d.h, argb(225, 18, 52, 42), argb(184, 110, 231, 183))
        fillRect(g, d.x + 2, d.y + Math.max(2, Math.round((d.h - 18) / 2)), 3, Math.max(6, Math.min(18, d.h - 10)), EMERALD_HI)
        txIcon(g, glyphOf(id), cx, iconY, iconSz, IC_EMERALD, 1.0)
        if (tall) textC(g, font, d.label, cx, labelY, 8, WHITE, false)
      } else {
        box(g, 'dockOff', d.x, d.y, d.w, d.h, argb(12, 255, 255, 255), null)
        if (hov) boxTint(g, 'fillTint', d.x, d.y, d.w, d.h, 1, 1, 1, 0.05)
        txIcon(g, glyphOf(id), cx, iconY, iconSz, T(255, 255, 255, hov ? 0.78 : 0.62), 1.0)
        if (tall) textC(g, font, d.label, cx, labelY, 8, T(176, 184, 197, hov ? 0.95 : 0.80), false)
      }
    }
    return { hoverClose: hovC, hoverDock: hovId }
  }

  // drawFrame(g, font, { title, mx, my, activeId })
  //   현재 pose 기준으로 셸 전체(레일·창·브랜드 필·닫기·독)를 그린다.
  //   M1 은 논리 pose(pushShell 후), M2 는 화면 px pose(identity) 에서 호출.
  //   반환: { close: 논리 클릭 사각형, dock: [탭별 논리 클릭 사각형 전체], hoverClose, hoverDock }
  function drawFrame(g, font, opts) {
    var o = opts || {}
    var L = LAST
    var out = { close: null, dock: [], hoverClose: false, hoverDock: '' }
    if (!L) return out
    var info
    if (L.mode === 'M1') info = drawFrameM1(g, font, L, o)
    else info = drawFrameM2(g, font, L, o)
    out.hoverClose = !!info.hoverClose
    out.hoverDock = String(info.hoverDock || '')
    out.close = L.closeClick
    for (var i = 0; i < L.dockClick.length; i++) {
      var dc = L.dockClick[i]
      out.dock.push({ id: dc.id, label: dc.label, x: dc.x, y: dc.y, w: dc.w, h: dc.h })
    }
    return out
  }

  // drawHeader(g, font, { icon, title, sub, iconFn, subMaxW })
  //   콘텐츠 pose(논리 좌표) 안에서 호출. M1·M2 동일 기준선.
  //   iconFn(name, cx, cy, size, col, am): 화면 자신의 아이콘 아틀라스로 그릴 때 넘긴다.
  //   반환: { titleW, badgeX, x, cy, subY }
  function drawHeader(g, font, opts) {
    var o = opts || {}
    var title = String(o.title === undefined || o.title === null ? '' : o.title)
    var sub = String(o.sub === undefined || o.sub === null ? '' : o.sub)
    var iconName = String(o.icon || '')
    if (iconName) {
      if (typeof o.iconFn === 'function') {
        try { o.iconFn(iconName, HDR_ICON_X, HDR_ICON_Y, HDR_ICON_SIZE, IC_EMERALD, 1.0) } catch (eI) { logOnce('iconFn', eI) }
      } else {
        txIcon(g, iconName, HDR_ICON_X, HDR_ICON_Y, HDR_ICON_SIZE, IC_EMERALD, 1.0)
      }
    }
    textL(g, font, title, HDR_TITLE_X, HDR_TITLE_CY, HDR_TITLE_EM, WHITE, false)
    var titleW = twOf(font, title, HDR_TITLE_EM)
    if (sub) {
      var maxW = (o.subMaxW === undefined || o.subMaxW === null) ? HDR_SUB_MAXW : Number(o.subMaxW)
      textFitL(g, font, sub, HDR_SUB_X, HDR_SUB_Y, HDR_SUB_EM, maxW, MUTED, false, 0.82)
    }
    return { titleW: titleW, badgeX: Math.round(HDR_TITLE_X + titleW + HDR_BADGE_GAP), x: HDR_TITLE_X, cy: HDR_TITLE_CY, subY: HDR_SUB_Y }
  }

  // drawFooter(g, font, { hints: [..], status, statusOk, rightTag })
  //   콘텐츠 pose 안에서 호출. M2 는 푸터 없음(no-op).
  function drawFooter(g, font, opts) {
    var L = LAST
    if (!L || L.mode === 'M2') return false
    var o = opts || {}
    var y = FOOT_Y
    var tag = (o.rightTag === undefined || o.rightTag === null) ? '' : String(o.rightTag)
    var tagW = tag ? twOf(font, tag, 12.5) : 0
    var rightBound = tag ? (FOOT_RIGHT - tagW - 16) : (GW - 48)
    if (tag) textR(g, font, tag, FOOT_RIGHT, y, 12.5, FAINT, false)
    var status = (o.status === undefined || o.status === null) ? '' : String(o.status)
    if (status) {
      var scol = (o.statusOk === false) ? RED : EMERALD_HI
      textFitL(g, font, status, FOOT_X, y, 12.5, rightBound - FOOT_X, scol, false, 0.78)
      return true
    }
    var kw = twOf(font, 'ESC', 10.5) + 20
    box(g, 'chipOff', FOOT_X, y - 11, kw, 22, argb(31, 255, 255, 255), argb(61, 255, 255, 255))
    textC(g, font, 'ESC', FOOT_X + kw / 2, y - 0.5, 10.5, T(240, 244, 250, 0.95), false)
    var cur = FOOT_X + kw + 8
    var hints = (o.hints && o.hints.length) ? o.hints : ['닫기']
    var i
    for (i = 0; i < hints.length; i++) {
      var t = String(hints[i] === undefined || hints[i] === null ? '' : hints[i])
      if (!t) continue
      if (i > 0) {
        var dw0 = twOf(font, '·', 13)
        if (cur + dw0 + 6 > rightBound) break
        textL(g, font, '·', cur, y - 1, 13, FAINT, false)
        cur += dw0 + 6
      }
      if (cur > rightBound) break
      var wT = textFitL(g, font, t, cur, y - 1, 12.5, rightBound - cur, T(176, 184, 197, 0.92), false, 0.8)
      cur += (wT || twOf(font, t, 12.5)) + 12
    }
    return true
  }

  // ── pose 관리 ─────────────────────────────────────────────────
  function pushPose(g) {
    try { g.pose().pushPose(); return true } catch (e) { return false }
  }
  function popPose(g) {
    try { g.pose().popPose() } catch (e) {}
  }
  // 셸 pose: M1 = 논리 1600×900 k-fit / M2 = 화면 px(identity)
  function beginShell(g, L) {
    var L0 = L || LAST
    if (!L0) return false
    pushPose(g)
    if (L0.mode !== 'M2') {
      try { g.pose().translate(L0.ox, L0.oy, 0) } catch (e1) {}
      if (L0.k !== 1) { try { g.pose().scale(L0.k, L0.k, 1) } catch (e2) {} }
    }
    return true
  }
  // 콘텐츠 pose: 화면 px = L.ox + 논리 x · L.k (M1·M2 공통)
  function beginContent(g, L) {
    var L0 = L || LAST
    if (!L0) return false
    pushPose(g)
    try { g.pose().translate(L0.ox, L0.oy, 0) } catch (e1) {}
    if (L0.k !== 1) { try { g.pose().scale(L0.k, L0.k, 1) } catch (e2) {} }
    return true
  }

  // ── 클릭 ──────────────────────────────────────────────────────
  // 논리(콘텐츠) 좌표로 검사 — 화면 mouseClicked 의 vx/vy 와 같은 공간
  function hitClose(mx, my, L) {
    var L0 = L || LAST
    if (!L0) return false
    var r = L0.closeClick
    return hit(mx, my, r.x, r.y, r.w, r.h)
  }
  function hitDock(mx, my, L) {
    var L0 = L || LAST
    if (!L0) return ''
    for (var i = 0; i < L0.dockClick.length; i++) {
      var r = L0.dockClick[i]
      if (hit(mx, my, r.x, r.y, r.w, r.h)) return r.id
    }
    return ''
  }
  // 탭 열기 — MapCore.cli.tapTab 우선, 없으면 MenuCore.cli.openTab (기존 화면들과 같은 순서)
  function openTab(id) {
    var t = String(id === undefined || id === null ? '' : id)
    if (!t) return false
    var g0 = gRoot()
    if (!g0) return false
    // 기존 화면들과 같은 순서: MapCore.cli.tapTab(생활권 탭) → MenuCore.cli.openTab
    try {
      var mp = g0.MapCore
      if (mp && mp.cli && typeof mp.cli.tapTab === 'function' && mp.cli.tapTab(t)) return true
    } catch (e1) {}
    try {
      var mc0 = g0.MenuCore
      if (mc0 && mc0.cli && typeof mc0.cli.openTab === 'function' && mc0.cli.openTab(t)) return true
    } catch (e2) {}
    return false
  }
  // 모달 딤(fillRect) 이 덮어야 할 논리 사각형 — M1 전체 캔버스 · M2 콘텐츠 창 영역
  function dimRect(L) {
    var L0 = L || LAST
    if (!L0 || L0.mode !== 'M2') return { x: 0, y: 0, w: GW, h: GH }
    return { x: WIN_X, y: WIN_Y, w: WIN_W, h: WIN_H }
  }
  // 화면 좌표 → 논리 좌표
  function toLogical(mx, my, L) {
    var L0 = L || LAST
    if (!L0) return { x: 0, y: 0 }
    return { x: toLogicalX(L0, Number(mx) || 0), y: toLogicalY(L0, Number(my) || 0) }
  }

  // ══════════════════════════════════════════════════════════════
  // 8. 노출 — 기존 startup 그릇의 속성으로 (global 새 키 대입 금지)
  // ══════════════════════════════════════════════════════════════
  var API = {
    VERSION: 1,
    SPEC: 'SHELL-1600',
    GW: GW,
    GH: GH,
    WIN: { x: WIN_X, y: WIN_Y, w: WIN_W, h: WIN_H },
    CONTENT: { x: CONTENT_X, y: CONTENT_Y, w: CONTENT_W, h: CONTENT_H },
    DOCK: { x: DOCK_X, w: DOCK_W, topY: DOCK_TOP_Y, step: DOCK_STEP, menuY: DOCK_MENU_Y },
    RAIL: { x: RAIL_X, y0: RAIL_Y0, y1: RAIL_Y1 },
    CLOSE: { cx: CLOSE_CX, cy: CLOSE_CY, r: CLOSE_R },
    BRAND: { x: BRAND_X, y: BRAND_Y, h: BRAND_H },
    FOOT: { x: FOOT_X, y: FOOT_Y, right: FOOT_RIGHT },
    HEADER: { iconX: HDR_ICON_X, iconY: HDR_ICON_Y, iconSize: HDR_ICON_SIZE, titleX: HDR_TITLE_X, titleCy: HDR_TITLE_CY, titleEm: HDR_TITLE_EM, badgeGap: HDR_BADGE_GAP, subX: HDR_SUB_X, subY: HDR_SUB_Y, subEm: HDR_SUB_EM },
    WALLET: { x: WALLET_X, y: WALLET_Y, w: WALLET_W, h: WALLET_H },
    M2: { dockX: M2_DOCK_X, dockW: M2_DOCK_W, dockH: M2_DOCK_H, dockTop: M2_DOCK_TOP, dockStep: M2_DOCK_STEP, close: M2_CLOSE, vpX: M2_VP_X, vpY: M2_VP_Y },
    TEXDIR: SH,
    layout: layout,
    lastLayout: lastLayout,
    tabs: sideTabs,
    glyphOf: glyphOf,
    drawBackdrop: drawBackdrop,
    drawFrame: drawFrame,
    drawHeader: drawHeader,
    drawFooter: drawFooter,
    beginShell: beginShell,
    beginContent: beginContent,
    popPose: popPose,
    hitClose: hitClose,
    hitDock: hitDock,
    openTab: openTab,
    dimRect: dimRect,
    toLogical: toLogical,
    hit: hit,
    twOf: twOf
  }
  var HOST_NAMES = ['MenuCore', 'UiLoading', 'MapCore', 'Mail', 'VoiceGroupShared', 'RankingShared', 'CodexCore', 'RpgShop']
  var published = 0
  try {
    var g0 = gRoot()
    if (g0) {
      for (var hi = 0; hi < HOST_NAMES.length; hi++) {
        try {
          var host = g0[HOST_NAMES[hi]]
          if (host && (typeof host === 'object' || typeof host === 'function')) {
            host.UiShell = API
            published++
          }
        } catch (eH) {}
      }
    }
  } catch (eP) {}
  if (!published) {
    try { console.error(TAG + 'UiShell 을 붙일 기존 global 그릇이 없습니다 (MenuCore 등 startup 스크립트 확인)') } catch (eL) {}
  }

  try { console.info(TAG + 'SHELL-1600 v1 준비 완료 — M1(표준)/M2(컴팩트) 공용 셸 · 텍스처 shell/ · 붙인 그릇 ' + published + '개') } catch (eI) {}
})()
