// kubejs/client_scripts/Attendance_Client_v1.js
// ══════════════════════════════════════════════════════════════════════
//  📅 출석부 — AT-B v2 · 미니멀 보더리스 플랫 (2026-12-31 확정 시안)
//
//  · 설계 좌표 = 논리 1600×900 (ESC-A 런처 · 사운드 믹서와 같은 캔버스 · 화면에 맞춰 k 배율)
//    좌 기준선 92 / 우 기준선 1508 · 그리드 92..1012 (7×4 · 타일 125×90 · 간격 8/10)
//    우측 패널 1060..1508 · 완주 타임라인 좌우 끝 = 그리드와 1px 칼각 정렬
//  · 색: 시안 블루 #8FE2FF · 골드 #F2C879/#FFE29A · 글자 #F5F8FC / #BECAD9 / #8C99AA
//  · 텍스처 assets/kubejs/textures/gui/attendance_v2/ (모두 8-bit RGBA · 완전 검정 0픽셀)
//      backdrop.png 800×450 전체 화면 오버레이 (확정 시안 배경 — 블러 월드 위에 반투명)
//      glow.png 128×128 · icons.png 10칸(64px 셀, 흰 글리프 → 셰이더 색 틴트)
//      tile_today / tile_claim / tile_claim_ms / tile_done / tile_done_ms / tile_up / tile_up_ms (125×90 · 2x)
//      badge_soft 40×40 · badge_solid 72×72 (글로우 포함) · cta_on 992×216 · cta_off 896×120
//      round.png / ring.png 72×72 (9-slice · r=12)
//  · 모든 blit 은 rawBlit 하나를 거친다 — RenderSystem.enableBlend() · defaultBlendFunc() ·
//    setShaderColor(1,1,1,1) → (틴트 있으면 setShaderColor) → g.blit → finally 복원.
//    텍스처가 없으면 그 자리만 fill 그리기로 폴백한다(검정 뭉개짐 방지).
//  · 기존 기능 100% 유지: /출석 열기 · open 플래그 가드 · 28일 달력 · 도장 연출(뱃지 팝 · +금액) ·
//    완주 배너 · 보상 미리보기(호버 툴팁 · 클릭/방향키 선택) · 수령 대기/밀린 금액 ·
//    Enter/Space 출석 · R 새로고침 · C 수령 · ESC 닫기 · 자정 갱신 · 패킷 채널/필드 그대로.
//  · 28일 누적형 — 「매월 1일 초기화」 문구 없음 · 아이템 보상 0 (원 보상만).
//
// 필요 파일
//   kubejs/startup_scripts/Attendance_Shared_v1.js   (28일 보상표 · 패킷 이름)
//   kubejs/server_scripts/Attendance_Server_v1.js    (판정 · 지급)
//   kubejs/client_scripts/Attendance_Client_v1.js    ← 이 파일
//
// ── KubeJS Rhino 1.21.1 규칙 ─────────────────────────────────────
//   · blit 은 11인자(확대/축소)만 · drawString 은 6인자 명시 시그니처 + 5인자 폴백
//   · g.fill 은 끝점 두 개 → 폭/높이는 fillRect 헬퍼로만 · 변수는 전부 var (블록 밖 var 금지)
// ══════════════════════════════════════════════════════════════════════
(() => {
  var GA = global.Attendance
  if (!GA) {
    console.error('[Attendance] kubejs/startup_scripts/Attendance_Shared_v1.js 가 없습니다. 파일을 넣고 게임을 "재시작"하세요.')
    return
  }
  var A = GA.A
  var logTag = '[Attendance] '

  var McMinecraft = Java.loadClass('net.minecraft.client.Minecraft')
  var McScreen = Java.loadClass('net.minecraft.client.gui.screens.Screen')
  var mc = McMinecraft.getInstance()
  var RenderSysCls = null
  try { RenderSysCls = Java.loadClass('com.mojang.blaze3d.systems.RenderSystem') } catch (eRS) { RenderSysCls = null }
  var McSoundEvents = null
  try { McSoundEvents = Java.loadClass('net.minecraft.sounds.SoundEvents') } catch (eSnd) { McSoundEvents = null }
  var McSimpleSound = null
  try { McSimpleSound = Java.loadClass('net.minecraft.client.resources.sounds.SimpleSoundInstance') } catch (eSS) { McSimpleSound = null }

  var logged = {}
  function logOnce(what, err) {
    var k = what + ':' + String(err)
    if (logged[k]) return
    logged[k] = true
    try { console.error(logTag + what + ': ' + err) } catch (e0) {}
  }

  // ══════════════════════════════════════════════════════════════
  // 1. 색 도우미 · 팔레트 (확정 시안 AT-B v2 값)
  // ══════════════════════════════════════════════════════════════
  function argb(a, r, g, b) {
    return (((a & 0xFF) << 24) | ((r & 0xFF) << 16) | ((g & 0xFF) << 8) | (b & 0xFF)) | 0
  }

  function rgbOf(col) {
    var c = col | 0
    return { r: (c >> 16) & 0xFF, g: (c >> 8) & 0xFF, b: c & 0xFF, a: (c >>> 24) & 0xFF }
  }

  function clamp(v, lo, hi) {
    if (!(v >= lo)) return lo
    if (v > hi) return hi
    return v
  }

  function easeOut(t) {
    var p = clamp(t, 0, 1)
    return 1 - (1 - p) * (1 - p)
  }

  // 글자 알파를 어두운 배경(타일·패널 아래 ~ 10,16,26)에 미리 합성한 불투명 색으로 —
  // 게임 글꼴의 투명 색 처리가 버전마다 달라도 시안과 같은 밝기로 읽히게 한다.
  var BG_R = 10
  var BG_G = 16
  var BG_B = 26
  function tone(r, g, b, a) {
    var k = clamp(Number(a), 0, 1)
    return argb(255, Math.round(r * k + BG_R * (1 - k)), Math.round(g * k + BG_G * (1 - k)),
      Math.round(b * k + BG_B * (1 - k)))
  }

  var AQUA = argb(255, 143, 226, 255)
  var GOLD_A = argb(255, 242, 200, 121)
  var GOLD_HI = argb(255, 255, 226, 154)
  var INK = argb(255, 8, 20, 30)
  var WHITE = argb(255, 255, 255, 255)

  // ══════════════════════════════════════════════════════════════
  // 2. 텍스처 — assets/kubejs/textures/gui/attendance_v2/
  // ══════════════════════════════════════════════════════════════
  var AV = 'textures/gui/attendance_v2/'
  var TEXDEF = {
    backdrop: { path: AV + 'backdrop.png', size: [800, 450] },
    glow: { path: AV + 'glow.png', size: [128, 128] },
    icons: { path: AV + 'icons.png', size: [640, 64] },
    tileToday: { path: AV + 'tile_today.png', size: [338, 268] },
    tileClaim: { path: AV + 'tile_claim.png', size: [250, 180] },
    tileClaimMs: { path: AV + 'tile_claim_ms.png', size: [250, 180] },
    tileDone: { path: AV + 'tile_done.png', size: [250, 180] },
    tileDoneMs: { path: AV + 'tile_done_ms.png', size: [250, 180] },
    tileUp: { path: AV + 'tile_up.png', size: [250, 180] },
    tileUpMs: { path: AV + 'tile_up_ms.png', size: [250, 180] },
    badgeSoft: { path: AV + 'badge_soft.png', size: [40, 40] },
    badgeSolid: { path: AV + 'badge_solid.png', size: [72, 72] },
    ctaOn: { path: AV + 'cta_on.png', size: [992, 216] },
    ctaOff: { path: AV + 'cta_off.png', size: [896, 120] },
    round: { path: AV + 'round.png', size: [72, 72] },
    ring: { path: AV + 'ring.png', size: [72, 72] }
  }
  // icons.png 칸 순서 — build_textures.py 의 ICONS 와 같아야 한다
  var ICON_IDX = {
    crown: 0, check: 1, checkCircle: 2, fire: 3, star: 4,
    calendarDots: 5, trophy: 6, arrowRight: 7, x: 8, calendarCheck: 9
  }
  var ICON_CELL = 64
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
  var curAlpha = 1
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

  // 파일 전체 blit (틴트 = 0..1 배율) — key 의 실제 PNG 크기를 그대로 쓴다
  function txFull(g, key, x, y, w, h, tr, tg, tb, ta) {
    if (!TX.tried) txInit()
    var rl = TX.map[key]
    var def = TEXDEF[key]
    if (!rl || !def) return false
    return rawBlit(g, rl, x, y, w, h, 0, 0, def.size[0], def.size[1], def.size[0], def.size[1],
      tr === undefined ? 1 : tr, tg === undefined ? 1 : tg, tb === undefined ? 1 : tb, ta === undefined ? 1 : ta)
  }

  // 색 틴트 파일 blit — col 은 0xAARRGGBB, am 은 추가 알파 배율
  function txTint(g, key, x, y, w, h, col, am) {
    var c = rgbOf(col)
    var a = (c.a / 255) * (am === undefined ? 1 : am)
    return txFull(g, key, x, y, w, h, c.r / 255, c.g / 255, c.b / 255, a)
  }

  // 아이콘 아틀라스 — 가운데(cx,cy) 기준 size 정사각형
  function txIcon(g, name, cx, cy, size, col, am) {
    var idx = ICON_IDX[name]
    if (idx === undefined) return false
    if (!TX.tried) txInit()
    var rl = TX.map.icons
    if (!rl) return false
    var c = rgbOf(col)
    var a = (c.a / 255) * (am === undefined ? 1 : am)
    return rawBlit(g, rl, cx - size / 2, cy - size / 2, size, size, idx * ICON_CELL, 0,
      ICON_CELL, ICON_CELL, ICON_CELL * 10, ICON_CELL, c.r / 255, c.g / 255, c.b / 255, a)
  }

  // 9조각 (round.png · ring.png — 36×36 논리 · r=12 · 모서리 12 논리 px 고정)
  function txNine9(g, key, x, y, w, h, inset, col, am) {
    if (!TX.tried) txInit()
    var rl = TX.map[key]
    var def = TEXDEF[key]
    if (!rl || !def) return false
    var c = rgbOf(col)
    var a = (c.a / 255) * (am === undefined ? 1 : am)
    var tr = c.r / 255
    var tg = c.g / 255
    var tb = c.b / 255
    x = Math.round(x); y = Math.round(y); w = Math.round(w); h = Math.round(h)
    if (w <= 0 || h <= 0) return true
    var twx = def.size[0]
    var thx = def.size[1]
    if (w < inset * 2 + 2 || h < inset * 2 + 2) {
      return rawBlit(g, rl, x, y, w, h, 0, 0, twx, thx, twx, thx, tr, tg, tb, a)
    }
    var d = inset
    var sc = twx / 36.0   // 텍스처 px / 논리 px
    var cs = Math.round(d * sc)
    var midS = Math.round((36 - d * 2) * sc)
    var midW = w - d * 2
    var midH = h - d * 2
    if (!rawBlit(g, rl, x, y, d, d, 0, 0, cs, cs, twx, thx, tr, tg, tb, a)) return false
    if (!rawBlit(g, rl, x + w - d, y, d, d, twx - cs, 0, cs, cs, twx, thx, tr, tg, tb, a)) return false
    if (!rawBlit(g, rl, x, y + h - d, d, d, 0, thx - cs, cs, cs, twx, thx, tr, tg, tb, a)) return false
    if (!rawBlit(g, rl, x + w - d, y + h - d, d, d, twx - cs, thx - cs, cs, cs, twx, thx, tr, tg, tb, a)) return false
    if (!rawBlit(g, rl, x + d, y, midW, d, cs, 0, midS, cs, twx, thx, tr, tg, tb, a)) return false
    if (!rawBlit(g, rl, x + d, y + h - d, midW, d, cs, thx - cs, midS, cs, twx, thx, tr, tg, tb, a)) return false
    if (!rawBlit(g, rl, x, y + d, d, midH, 0, cs, cs, midS, twx, thx, tr, tg, tb, a)) return false
    if (!rawBlit(g, rl, x + w - d, y + d, d, midH, twx - cs, cs, cs, midS, twx, thx, tr, tg, tb, a)) return false
    return rawBlit(g, rl, x + d, y + d, midW, midH, cs, cs, midS, midS, twx, thx, tr, tg, tb, a)
  }

  // ══════════════════════════════════════════════════════════════
  // 3. 그리기 기본 (논리 px · fill 은 끝점 두 개)
  // ══════════════════════════════════════════════════════════════
  function fillRect(g, x, y, w, h, col) {
    if (w <= 0 || h <= 0) return
    try { g.fill(Math.round(x), Math.round(y), Math.round(x + w), Math.round(y + h), (col | 0)) } catch (e) {}
  }

  var GRAD_OK = true
  function vgrad(g, x, y, w, h, topCol, botCol) {
    if (w <= 0 || h <= 0) return
    if (GRAD_OK) {
      try {
        g.fillGradient(Math.round(x), Math.round(y), Math.round(x + w), Math.round(y + h), topCol | 0, botCol | 0)
        return
      } catch (e) { GRAD_OK = false }
    }
    fillRect(g, x, y, w, h, topCol)
  }

  // 둥근 사각형 — 행마다 좌우 들여쓰기를 계산해 fillRect 로 그린다 (알파 있는 색도 그대로)
  function rowInset(i, h, r) {
    if (r <= 0) return 0
    var rr = Math.min(r, h / 2)
    var dy = 0
    if (i < rr) dy = rr - (i + 0.5)
    else if (i >= h - rr) dy = (i + 0.5) - (h - rr)
    else return 0
    var t = rr * rr - dy * dy
    if (t <= 0) return rr
    return rr - Math.sqrt(t)
  }

  function fillRoundRect(g, x, y, w, h, r, col) {
    x = Math.round(x); y = Math.round(y); w = Math.round(w); h = Math.round(h)
    if (w <= 0 || h <= 0) return
    var rad = Math.max(0, Math.min(Number(r) || 0, w / 2, h / 2))
    if (rad < 0.75 || h <= rad * 2 + 2) { fillRect(g, x, y, w, h, col); return }
    var i
    for (i = 0; i < h; i++) {
      var ins = Math.round(rowInset(i, h, rad))
      if (w - ins * 2 <= 0) continue
      fillRect(g, x + ins, y + i, w - ins * 2, 1, col)
    }
  }

  function ringRoundRect(g, x, y, w, h, r, t, col) {
    x = Math.round(x); y = Math.round(y); w = Math.round(w); h = Math.round(h)
    if (w <= 0 || h <= 0) return
    var th = Math.max(1, Math.round(Number(t) || 1))
    var rad = Math.max(0, Math.min(Number(r) || 0, w / 2, h / 2))
    if (rad < 0.75) {
      fillRect(g, x, y, w, th, col); fillRect(g, x, y + h - th, w, th, col)
      fillRect(g, x, y, th, h, col); fillRect(g, x + w - th, y, th, h, col)
      return
    }
    var ih = h - th * 2
    var iw = w - th * 2
    var irad = Math.max(0, rad - th)
    var i
    for (i = 0; i < h; i++) {
      var o = Math.round(rowInset(i, h, rad))
      var j = i - th
      var hasIn = (j >= 0 && j < ih && iw > 0)
      var a0 = x + o
      var a1 = x + w - o
      if (!hasIn) {
        fillRect(g, a0, y + i, a1 - a0, 1, col)
        continue
      }
      var oi = Math.round(irad + rowInset(j, ih, irad))
      var b0 = x + th + oi
      var b1 = x + w - th - oi
      if (b0 > a0) fillRect(g, a0, y + i, b0 - a0, 1, col)
      if (a1 > b1) fillRect(g, b1, y + i, a1 - b1, 1, col)
    }
  }

  function fillPill(g, x, y, w, h, col) { fillRoundRect(g, x, y, w, h, h / 2, col) }
  function ringPill(g, x, y, w, h, t, col) { ringRoundRect(g, x, y, w, h, h / 2, t, col) }

  function fillCircle(g, cx, cy, r, col) {
    var rr = Math.round(r)
    if (rr <= 0) return
    for (var dy = -rr; dy <= rr; dy++) {
      var t = rr * rr - dy * dy
      if (t < 0) continue
      var half = Math.floor(Math.sqrt(t) + 0.35)
      if (half <= 0) { fillRect(g, cx, cy + dy, 1, 1, col); continue }
      fillRect(g, cx - half, cy + dy, half * 2 + 1, 1, col)
    }
  }

  function ringCircle(g, cx, cy, rad, col, thick) {
    var rr = Math.round(rad)
    if (rr <= 0) return
    var tw = Math.max(1, Math.round(thick || 1))
    var innerR = Math.max(0, rad - tw)
    for (var dy = -rr; dy <= rr; dy++) {
      var t1 = rad * rad - dy * dy
      if (t1 < 0) continue
      var outer = Math.round(Math.sqrt(t1))
      if (outer <= 0) continue
      var t2 = innerR * innerR - dy * dy
      var inner = t2 > 0 ? Math.round(Math.sqrt(t2)) : 0
      if (inner <= 0) {
        fillRect(g, cx - outer, cy + dy, outer * 2 + 1, 1, col)
      } else {
        fillRect(g, cx - outer, cy + dy, outer - inner, 1, col)
        fillRect(g, cx + inner, cy + dy, outer - inner, 1, col)
      }
    }
  }

  function hit(mx, my, x, y, w, h) {
    return mx >= x && mx < x + w && my >= y && my < y + h
  }

  // ══════════════════════════════════════════════════════════════
  // 4. 글자 — 6인자 명시 시그니처 + 5인자 폴백 · TS(em) 배율
  //    (ESC-A · 사운드 믹서와 같은 규칙: 논리 em px → 포즈 배율 em×0.112)
  // ══════════════════════════════════════════════════════════════
  var DRAW_STR_SIG = 'drawString(net.minecraft.client.gui.Font,java.lang.String,int,int,int,boolean)'

  function drawStr(g, font, text, x, y, color, shadow) {
    var s = String(text === undefined || text === null ? '' : text)
    if (!s) return
    var x0 = Math.round(x)
    var y0 = Math.round(y)
    var sh = !!shadow
    var col = color | 0
    try {
      if (typeof g[DRAW_STR_SIG] === 'function') {
        g[DRAW_STR_SIG](font, s, x0, y0, col, sh)
        return
      }
    } catch (e0) {}
    try { g.drawString(font, s, x0, y0, col, sh); return } catch (e1) {}
    try { g.drawString(font, s, x0, y0, col) } catch (e2) {}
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
    try {
      g.pose().pushPose()
      g.pose().translate(x, y, 0)
      g.pose().scale(sc, sc, 1)
      drawStr(g, font, s, 0, 0, color, shadow)
      g.pose().popPose()
    } catch (e) {
      try { g.pose().popPose() } catch (e2) {}
      drawStr(g, font, s, x, y, color, shadow)
    }
  }

  // 왼쪽 · 세로 가운데 정렬 (글리프 높이 8px → cy - 4×scale)
  function textL(g, font, text, x, cy, em, col, shadow) {
    var sc = TS(em)
    drawTextScaled(g, font, text, x, cy - 4 * sc, sc, col, shadow)
  }
  // 오른쪽 끝 정렬
  function textR(g, font, text, right, cy, em, col, shadow) {
    var sc = TS(em)
    drawTextScaled(g, font, text, right - strW(font, text) * sc, cy - 4 * sc, sc, col, shadow)
  }
  // 가운데 정렬
  function textC(g, font, text, cx, cy, em, col, shadow) {
    var sc = TS(em)
    drawTextScaled(g, font, text, cx - strW(font, text) * sc / 2, cy - 4 * sc, sc, col, shadow)
  }
  // 폭에 맞춰 글자 크기를 줄인 em
  function fitEm(font, text, maxW, em) {
    var w = strW(font, text) * TS(em)
    if (w <= maxW || w <= 0) return em
    return Math.max(em * 0.62, em * (maxW / w))
  }

  function fmtMoney(n) { return GA.money(n) }

  function msByDay(day) {
    for (var i = 0; i < A.MILESTONES.length; i++) {
      if (A.MILESTONES[i].day === day) return A.MILESTONES[i]
    }
    return null
  }
  function nextMilestone(days) {
    for (var i = 0; i < A.MILESTONES.length; i++) {
      if (days < A.MILESTONES[i].day) return A.MILESTONES[i]
    }
    return null
  }

  // ══════════════════════════════════════════════════════════════
  // 5. 시간 · 효과음
  // ══════════════════════════════════════════════════════════════
  var SysClass = null
  try { SysClass = Java.loadClass('java.lang.System') } catch (e0) { SysClass = null }

  function nowMs() {
    try { var n = Date.now(); if (n) return Number(n) } catch (e) {}
    try { if (SysClass) return Number(SysClass.currentTimeMillis()) } catch (e2) {}
    return 0
  }

  function soundField(name) {
    if (!McSoundEvents) return null
    try {
      var v = McSoundEvents[name]
      if (v === undefined || v === null) return null
      try { if (typeof v.value === 'function') return v.value() } catch (e1) {}
      try {
        var inner = v.value
        if (inner !== undefined && inner !== null) return inner
      } catch (e2) {}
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
    tab: [['UI_BUTTON_CLICK', 1.24, 0.28], ['NOTE_BLOCK_PLING', 1.95, 0.09]],
    open: [['UI_TOAST_IN', 1.02, 0.30], ['AMETHYST_BLOCK_CHIME', 1.30, 0.14]],
    stamp: [['ANVIL_LAND', 0.72, 0.85], ['NOTE_BLOCK_BASS', 0.62, 0.30], ['ITEM_BREAK', 1.85, 0.14]],
    mile: [['ANVIL_LAND', 0.62, 0.95], ['PLAYER_LEVELUP', 0.92, 0.95], ['AMETHYST_BLOCK_CHIME', 1.25, 0.6],
      ['NOTE_BLOCK_PLING', 1.9, 0.3]],
    deny: [['NOTE_BLOCK_BASS', 0.68, 0.35], ['UI_BUTTON_CLICK', 0.85, 0.2]]
  }

  function playSfxSet(key) {
    var set = SFX[key]
    if (!set) return
    for (var i = 0; i < set.length; i++) {
      playSfx(set[i][0], set[i][1], set[i][2])
    }
  }

  // ══════════════════════════════════════════════════════════════
  // 6. 배치 — 논리 1600×900 (확정 시안 build_atb_v2.py 좌표 그대로)
  // ══════════════════════════════════════════════════════════════
  var G = {
    W: 1600, H: 900,
    CX0: 92, CX1: 1508,
    EY_Y: 69, TITLE_Y: 124, SUB_Y: 138, CNT_Y: 124, CNT_LABEL_Y: 130, META_Y: 183.5, DIV_Y: 214,
    GX0: 92, GY0: 240, GW: 920, GAP: 8, GAPY: 10, TH: 90,
    MS_Y: 666, BAR_Y: 704, ST_Y: 778, ST_SUB_Y: 802, FOOT_Y: 858,
    RX0: 1060, RX1: 1508,
    EY_R_Y: 252, HERO_Y: 318, BADGE_Y: 388, DV_R: 428, DV_R2: 598,
    ROW_Y0: 458, ROW_P: 36, PRG_Y: 620, P_BAR_Y: 638, CAP_Y: 660, NEXT_Y: 686,
    CTA_Y0: 710, CTA_Y1: 770, HINT_Y: 802
  }
  var TW = (G.GW - G.GAP * 6) / 7.0   // 124.571

  var LAY = { k: 1, ox: 0, oy: 0, vw: 1600, vh: 900 }

  function layout(sw, sh) {
    var k = Math.min(Number(sw) / G.W, Number(sh) / G.H)
    if (!(k > 0.05)) k = 0.05
    LAY.k = k
    LAY.ox = Math.round((Number(sw) - G.W * k) / 2)
    LAY.oy = Math.round((Number(sh) - G.H * k) / 2)
    LAY.vw = Number(sw) / k
    LAY.vh = Number(sh) / k
    return LAY
  }

  function tileRect(day) {
    var d = Math.floor(Number(day) || 1)
    if (d < 1) d = 1
    if (d > A.CYCLE) d = A.CYCLE
    var col = (d - 1) % 7
    var row = Math.floor((d - 1) / 7)
    var x0 = Math.round(G.GX0 + col * (TW + G.GAP))
    var x1 = (col === 6) ? Math.round(G.GX0 + G.GW) : (Math.round(G.GX0 + (col + 1) * (TW + G.GAP)) - G.GAP)
    return { x: x0, y: G.GY0 + row * (G.TH + G.GAPY), w: x1 - x0, h: G.TH, day: d, col: col, row: row }
  }

  // ══════════════════════════════════════════════════════════════
  // 7. 상태
  // ══════════════════════════════════════════════════════════════
  function nbtStr(data, key) {
    if (!data) return ''
    try { if (typeof data.getString === 'function') return String(data.getString(key) || '') } catch (e) {}
    var s = String(data[key] || '')
    if (s.length >= 2 && s.charAt(0) === '"' && s.charAt(s.length - 1) === '"') s = s.substring(1, s.length - 1)
    return s
  }

  function nbtNum(data, key, defVal) {
    if (!data) return defVal
    try { if (typeof data.getDouble === 'function') return Number(data.getDouble(key)) } catch (e) {}
    var n = Number(data[key])
    return isNaN(n) ? defVal : n
  }

  function newState(d) {
    var days = Math.floor(nbtNum(d, 'days', 0))
    var claimed = nbtNum(d, 'claimedToday', 0) !== 0
    var todayDay = Math.floor(nbtNum(d, 'todayDay', claimed ? days : days + 1))
    if (todayDay < 1) todayDay = 1
    if (todayDay > A.CYCLE) todayDay = A.CYCLE
    return {
      cycle: Math.max(1, Math.floor(nbtNum(d, 'cycle', 1))),
      days: days,
      total: Math.floor(nbtNum(d, 'total', 0)),
      streak: Math.floor(nbtNum(d, 'streak', 0)),
      best: Math.floor(nbtNum(d, 'best', 0)),
      done: Math.floor(nbtNum(d, 'done', 0)),
      claimedToday: claimed,
      futureBlocked: nbtNum(d, 'futureBlocked', 0) !== 0,
      todayDay: todayDay,
      todayClaimable: nbtNum(d, 'todayClaimable', claimed ? 0 : 1) !== 0,
      pending: nbtStr(d, 'pending'),
      pendingCount: Math.floor(nbtNum(d, 'pendingCount', 0)),
      owed: Math.floor(nbtNum(d, 'owed', 0)),
      date: nbtStr(d, 'date'),
      msg: nbtStr(d, 'msg'),
      selDay: todayDay,
      hoverDay: 0,
      sent: false,
      sentAt: 0,
      openT: nowMs(),
      anim: null,
      banner: null
    }
  }

  function applyPatch(st, d) {
    var fresh = newState(d)
    st.cycle = fresh.cycle
    st.days = fresh.days
    st.total = fresh.total
    st.streak = fresh.streak
    st.best = fresh.best
    st.done = fresh.done
    st.claimedToday = fresh.claimedToday
    st.futureBlocked = fresh.futureBlocked
    st.todayDay = fresh.todayDay
    st.todayClaimable = fresh.todayClaimable
    st.pending = fresh.pending
    st.pendingCount = fresh.pendingCount
    st.owed = fresh.owed
    st.date = fresh.date
    st.msg = fresh.msg
    st.sent = false
    if (st.selDay < 1 || st.selDay > A.CYCLE) st.selDay = fresh.todayDay
    return fresh
  }

  function panelDay(st) {
    var d = Math.floor(Number(st.selDay) || 1)
    if (d < 1) d = 1
    if (d > A.CYCLE) d = A.CYCLE
    return d
  }

  function isDone(st, day) {
    return day <= st.days
  }

  // ══════════════════════════════════════════════════════════════
  // 8. 아이템 아이콘 (옛 보상표가 남아 있는 경우에만 — 지금은 원 보상만)
  // ══════════════════════════════════════════════════════════════
  var itemCache = {}

  function safeItem(id) {
    var key = String(id || '')
    if (itemCache[key] !== undefined) return itemCache[key]
    var st = null
    var TA = null
    try { TA = global.TradeAuction } catch (eTA) { TA = null }
    try { st = (TA && TA.makeDisplayStack) ? TA.makeDisplayStack(key, 1, '', null) : null } catch (e) { st = null }
    itemCache[key] = st || null
    return itemCache[key]
  }

  // ══════════════════════════════════════════════════════════════
  // 9. 화면 그리기 — 배경 · 헤더
  // ══════════════════════════════════════════════════════════════
  function drawBackdrop(g) {
    var vx = -LAY.ox / LAY.k
    var vy = -LAY.oy / LAY.k
    var vw = LAY.vw
    var vh = LAY.vh
    if (!txFull(g, 'backdrop', vx, vy, vw, vh, 1, 1, 1, 1)) {
      // 텍스처 없음 → 반투명 어둠 폴백 (불투명 검정 아님)
      vgrad(g, vx, vy, vw, vh, argb(0xD4, 8, 13, 22), argb(0xE8, 6, 10, 18))
    }
  }

  function drawHeader(g, font, st, mx, my, pushClick) {
    var i
    // eyebrow — ● 출석부 ATTENDANCE ··· N번째 출석부 ✕
    fillRoundRect(g, G.CX0, G.EY_Y - 3.5, 7, 7, 3.5, argb(245, 143, 226, 255))
    textL(g, font, '출석부', G.CX0 + 17, G.EY_Y, 13, tone(245, 248, 252, 0.96), false)
    var ex = G.CX0 + 17 + twOf(font, '출석부', 13) + 11
    textL(g, font, 'ATTENDANCE', ex, G.EY_Y + 0.5, 11.5, tone(140, 153, 170, 0.92), false)
    textR(g, font, Math.max(1, Math.floor(st.cycle || 1)) + '번째 출석부', G.CX1 - 30, G.EY_Y, 12.5, tone(190, 202, 217, 0.9), false)

    var closeCx = G.CX1 - 7
    var closeCy = G.EY_Y
    var chov = hit(mx, my, closeCx - 12, closeCy - 12, 24, 24)
    if (!txIcon(g, 'x', closeCx, closeCy, 14, argb(255, 255, 255, 255), chov ? 1.0 : 0.72)) {
      fillRect(g, closeCx - 5, closeCy - 1, 10, 2, argb(185, 255, 255, 255))
      fillRect(g, closeCx - 1, closeCy - 5, 2, 10, argb(185, 255, 255, 255))
    }
    if (chov) fillRoundRect(g, closeCx - 11, closeCy - 11, 22, 22, 11, argb(26, 255, 255, 255))
    pushClick(closeCx - 12, closeCy - 12, 24, 24, 'close')

    // 큰 제목 출석부 · · 28일 출석
    textL(g, font, '출석부', G.CX0, G.TITLE_Y, 46, tone(245, 248, 252, 1), true)
    var titleW = twOf(font, '출석부', 46)
    textL(g, font, '· 28일 출석', G.CX0 + titleW + 18, G.SUB_Y, 15.5, tone(190, 202, 217, 0.9), false)

    // 우상단 도장 N / 28
    var cnt = Math.floor(st.days || 0) + ' / ' + A.CYCLE
    textR(g, font, cnt, G.CX1, G.CNT_Y, 38, tone(245, 248, 252, 0.98), true)
    var cvw = twOf(font, cnt, 38)
    textR(g, font, '도장', G.CX1 - cvw - 14, G.CNT_LABEL_Y, 13, tone(190, 202, 217, 0.88), false)

    // 메타 줄 — 누적 · 연속 · 최고 연속 · 완주 · 오늘
    var meta = ['누적 ' + st.total + '일', '연속 ' + st.streak + '일', '최고 연속 ' + st.best + '일',
      '완주 ' + st.done + '회', '오늘 ' + st.todayDay + '일차']
    var mx0 = G.CX0
    for (i = 0; i < meta.length; i++) {
      if (i > 0) {
        fillRoundRect(g, mx0 + 13, G.META_Y - 1.5, 3, 3, 1.5, argb(184, 143, 226, 255))
        mx0 += 29
      }
      textL(g, font, meta[i], mx0, G.META_Y, 14, tone(190, 202, 217, 0.95), false)
      mx0 += twOf(font, meta[i], 14)
    }

    // 전체 폭 헤어라인
    fillRect(g, G.CX0, G.DIV_Y, G.CX1 - G.CX0, 1, argb(27, 255, 255, 255))
  }

  // ══════════════════════════════════════════════════════════════
  // 10. 7×4 보상 타일 그리드 (4단계 위계)
  // ══════════════════════════════════════════════════════════════
  function tileState(st, day) {
    var done = isDone(st, day)
    var isToday = (day === st.todayDay)
    var claimed = isToday && st.claimedToday
    var ms = GA.isMilestone(day)
    if (isToday && !claimed) return 'today'
    if (claimed) return ms ? 'tileClaimMs' : 'tileClaim'
    if (done) return ms ? 'tileDoneMs' : 'tileDone'
    return ms ? 'tileUpMs' : 'tileUp'
  }

  function drawTileBase(g, st, r, day) {
    var key = tileState(st, day)
    if (key === 'today') {
      // tile_today.png = 125×90 타일 + 사방 22 글로우 패딩 (169×134 논리)
      if (!txFull(g, 'tileToday', r.x - 22, r.y - 22, r.w + 44, r.h + 44, 1, 1, 1, 1)) {
        fillRoundRect(g, r.x, r.y, r.w, r.h, 12, argb(46, 143, 226, 255))
        ringRoundRect(g, r.x, r.y, r.w, r.h, 12, 1, argb(107, 143, 226, 255))
      }
      return
    }
    if (!txFull(g, key, r.x, r.y, r.w, r.h, 1, 1, 1, 1)) {
      var ms = GA.isMilestone(day)
      var col = (key === 'tileDoneMs') ? argb(23, 242, 200, 121)
        : (key === 'tileClaimMs' || key === 'tileClaim') ? argb(14, 245, 248, 252)
          : (key === 'tileDone') ? argb(14, 245, 248, 252) : argb(7, 245, 248, 252)
      fillRoundRect(g, r.x, r.y, r.w, r.h, 12, ms && key !== 'tileDone' && key !== 'tileClaim' ? argb(18, 242, 200, 121) : col)
    }
  }

  function drawAmountRow(g, font, cx, cy, money, numEm, unitEm, numCol, unitCol, unitDy) {
    var num = fmtMoney(money)
    var wn = twOf(font, num, numEm)
    var wu = twOf(font, '원', unitEm)
    var x0 = cx - (wn + 2 + wu) / 2
    textL(g, font, num, x0, cy, numEm, numCol, false)
    textL(g, font, '원', x0 + wn + 2, cy + unitDy, unitEm, unitCol, false)
  }

  function drawMsLabel(g, font, cx, cy, msName, col, alphaMul, em) {
    var c = rgbOf(col)
    var emT = em || 10
    var csz = 11
    var lw = twOf(font, msName, emT)
    var total = csz + 4 + lw
    var x0 = cx - total / 2
    if (!txIcon(g, 'crown', x0 + csz / 2, cy - 0.3, csz, col, alphaMul)) {
      fillRect(g, x0 + 2, cy - 3, csz - 4, 6, col)
    }
    textL(g, font, msName, x0 + csz + 4, cy, emT, col, false)
  }

  function drawTileContent(g, font, st, r, day, now) {
    var reward = GA.rewardOf(day)
    var ms = msByDay(day)
    var done = isDone(st, day)
    var isToday = (day === st.todayDay)
    var claimedToday = isToday && st.claimedToday
    var x = r.x
    var y = r.y
    var w = r.w
    var h = r.h
    var dy = y + 21
    var numEm = 14
    var numCol = tone(198, 209, 225, 0.44)
    var illCol = tone(190, 202, 217, 0.32)
    var amtEm = 17
    var amtCol = tone(196, 207, 222, 0.42)
    var unitCol = tone(162, 174, 191, 0.34)
    var amtDy = 1

    if (isToday && !claimedToday) {
      numEm = 15
      numCol = tone(255, 255, 255, 1)
      illCol = tone(143, 226, 255, 1)
      amtEm = 19
      amtCol = tone(255, 255, 255, 1)
      unitCol = tone(143, 226, 255, 0.96)
      amtDy = 1.4
    } else if (claimedToday) {
      numEm = 15
      numCol = tone(255, 255, 255, 0.98)
      illCol = tone(143, 226, 255, 0.95)
      amtEm = 18.5
      amtCol = tone(255, 244, 214, 1)
      unitCol = tone(255, 226, 154, 0.90)
      amtDy = 1.4
    } else if (done) {
      numCol = ms ? tone(240, 233, 219, 0.88) : tone(214, 224, 238, 0.86)
      illCol = ms ? tone(210, 200, 180, 0.60) : tone(184, 196, 212, 0.56)
      amtCol = ms ? tone(246, 236, 216, 0.92) : tone(226, 234, 245, 0.88)
      unitCol = ms ? tone(214, 199, 170, 0.68) : tone(190, 201, 216, 0.64)
    }

    // 날짜 숫자 + '일' (+ 오늘 찍음이면 '오늘')
    textL(g, font, String(day), x + 13, dy, numEm, numCol, false)
    var wd = twOf(font, String(day), numEm)
    var illX = x + 13 + wd + 2
    textL(g, font, '일', illX, dy + 1.4, 10, illCol, false)
    if (claimedToday) {
      var wIll = twOf(font, '일', 10)
      textL(g, font, '오늘', illX + wIll + 5, dy + 0.4, 9.5, tone(143, 226, 255, 0.95), false)
    }

    // [오늘] 솔리드 칩 (오늘 미수령)
    if (isToday && !claimedToday) {
      var cw = twOf(font, '오늘', 10.5) + 15
      fillPill(g, x + w - 10 - cw, dy - 8.75, cw, 17.5, argb(247, 143, 226, 255))
      textC(g, font, '오늘', x + w - 10 - cw / 2, dy - 0.6, 10.5, INK, false)
    }

    // 금액 (숫자 + 원)
    drawAmountRow(g, font, x + w / 2, y + 52, reward.money, amtEm, 11.5, amtCol, unitCol, amtDy)

    // 완주 라벨 (왕관 + 이름) 가운데 정렬
    if (ms) {
      var mNameCol = AQUA
      var mAlpha = 1
      if (isToday && !claimedToday) { mNameCol = AQUA; mAlpha = 1 }
      else if (claimedToday) { mNameCol = GOLD_HI; mAlpha = 0.95 }
      else if (done) { mNameCol = GOLD_A; mAlpha = 0.86 }
      else { mNameCol = GOLD_A; mAlpha = 0.51 }
      drawMsLabel(g, font, x + w / 2, y + h - 12, ms.name, mNameCol, mAlpha, 10)
    }

    // 체크 배지 (오른쪽 위)
    var bx = x + w - 18.5
    var by = dy - 0.5
    if (claimedToday) {
      // 연출 중이면 뱃지가 톡 튀어나온다
      var anim = st.anim
      if (anim && anim.day === day) {
        var el = now - anim.t0
        if (el < 190) {
          // 아직 찍기 전 — 그리지 않는다
        } else {
          var p = clamp((el - 190) / 240, 0, 1)
          var sc = 1.55 - 0.55 * easeOut(p)
          drawBadgeSolid(g, bx, by, sc)
        }
      } else if (!txFull(g, 'badgeSolid', bx - 18, by - 18, 36, 36, 1, 1, 1, 1)) {
        fillCircle(g, bx, by, 8, argb(245, 143, 226, 255))
      }
    } else if (done) {
      if (!txFull(g, 'badgeSoft', bx - 10, by - 10, 20, 20, 1, 1, 1, 1)) {
        fillCircle(g, bx, by, 8, argb(38, 143, 226, 255))
      }
    }
  }

  function drawBadgeSolid(g, cx, cy, scale) {
    var sc = Number(scale) || 1
    if (!TX.tried) txInit()
    var rl = TX.map.badgeSolid
    if (!rl) { fillCircle(g, cx, cy, 8 * sc, argb(245, 143, 226, 255)); return false }
    if (Math.abs(sc - 1) < 0.02) return txFull(g, 'badgeSolid', cx - 18, cy - 18, 36, 36, 1, 1, 1, 1)
    try {
      g.pose().pushPose()
      g.pose().translate(cx, cy, 0)
      g.pose().scale(sc, sc, 1)
      rawBlit(g, rl, -18, -18, 36, 36, 0, 0, 72, 72, 72, 72, 1, 1, 1, 1)
      g.pose().popPose()
      return true
    } catch (e) {
      try { g.pose().popPose() } catch (e2) {}
      return txFull(g, 'badgeSolid', cx - 18, cy - 18, 36, 36, 1, 1, 1, 1)
    }
  }

  function drawGrid(g, font, st, now, mx, my, pushClick) {
    var day
    var i
    st.hoverDay = 0
    for (day = 1; day <= A.CYCLE; day++) {
      var r0 = tileRect(day)
      if (hit(mx, my, r0.x, r0.y, r0.w, r0.h)) st.hoverDay = day
    }
    for (day = 1; day <= A.CYCLE; day++) {
      drawTileBase(g, st, tileRect(day), day)
    }
    for (day = 1; day <= A.CYCLE; day++) {
      var r = tileRect(day)
      drawTileContent(g, font, st, r, day, now)
      pushClick(r.x, r.y, r.w, r.h, 'day:' + day)
    }
    // 고른 칸 링 (오늘 칸이 아닐 때만 — 오늘 칸은 히어로 타일 자체가 표시)
    if (st.selDay !== st.todayDay) {
      var sr = tileRect(st.selDay)
      if (!txNine9(g, 'ring', sr.x - 1, sr.y - 1, sr.w + 2, sr.h + 2, 13, argb(242, 143, 226, 255), 1)) {
        ringRoundRect(g, sr.x - 1, sr.y - 1, sr.w + 2, sr.h + 2, 13, 1, AQUA)
      }
    }
    // 마우스 호버 칸
    if (st.hoverDay && st.hoverDay !== st.selDay) {
      var hr = tileRect(st.hoverDay)
      if (!txNine9(g, 'ring', hr.x - 1, hr.y - 1, hr.w + 2, hr.h + 2, 13, argb(96, 255, 255, 255), 1)) {
        ringRoundRect(g, hr.x - 1, hr.y - 1, hr.w + 2, hr.h + 2, 13, 1, argb(96, 255, 255, 255))
      }
    }
  }

  // ══════════════════════════════════════════════════════════════
  // 11. 완주 보상 타임라인 (7/14/21/28 노드 — 그리드와 1px 칼각)
  // ══════════════════════════════════════════════════════════════
  function drawTimeline(g, font, st, now) {
    var i
    // 헤더 ● 완주 보상 ───────
    fillRoundRect(g, G.CX0, G.MS_Y - 7, 7, 7, 3.5, argb(245, 143, 226, 255))
    textL(g, font, '완주 보상', G.CX0 + 17, G.MS_Y - 3, 12.5, tone(245, 248, 252, 0.94), false)
    var lw = twOf(font, '완주 보상', 12.5)
    var lineX = G.CX0 + 17 + lw + 14
    fillRect(g, lineX, G.MS_Y - 3.5, Math.max(0, G.GX0 + G.GW - lineX), 1, argb(26, 255, 255, 255))

    // 트랙 (왼쪽 끝 = 그리드 왼쪽 92 · 마지막 노드 바깥 edge = 그리드 오른쪽 1012)
    var barX0 = G.GX0
    var barX1 = G.GX0 + G.GW - 5.5
    var barW = barX1 - barX0
    var barY = G.BAR_Y
    fillPill(g, barX0, barY - 1, barW, 2, argb(31, 255, 255, 255))

    var fw = barW * clamp(st.days / A.CYCLE, 0, 1)
    if (fw > 2) {
      // 글로우 2겹 + 시안 필
      fillPill(g, barX0 - 3, barY - 2.5, fw + 6, 5, argb(20, 143, 226, 255))
      fillPill(g, barX0 - 1, barY - 1.6, fw + 2, 3.2, argb(40, 143, 226, 255))
      fillPill(g, barX0, barY - 1.2, fw, 2.4, argb(245, 143, 226, 255))
    }

    var nextMs = nextMilestone(st.days)
    var nextDay = nextMs ? nextMs.day : 0
    for (i = 0; i < A.MILESTONES.length; i++) {
      var ms = A.MILESTONES[i]
      var nx = barX0 + barW * (ms.day / A.CYCLE)
      var lit = st.days >= ms.day
      var nxt = (!lit && ms.day === nextDay)
      var last = (i === A.MILESTONES.length - 1)
      var colL = tone(190, 202, 217, 0.58)
      var colN = tone(140, 153, 170, 0.58)
      if (lit) {
        fillCircle(g, nx, barY, 5.5, argb(247, 143, 226, 255))
        fillCircle(g, nx, barY, 2, argb(209, 12, 26, 38))
        colL = tone(245, 248, 252, 1.0)
        colN = tone(190, 202, 217, 0.86)
      } else if (nxt) {
        drawGlow(g, nx - 13, barY - 13, 26, 26, argb(255, 143, 226, 255), 0.55)
        fillCircle(g, nx, barY, 6.5, argb(255, 10, 18, 28))
        ringCircle(g, nx, barY, 6.5, argb(242, 143, 226, 255), 2)
        fillCircle(g, nx, barY, 2.2, argb(245, 143, 226, 255))
        colL = tone(143, 226, 255, 1.0)
        colN = tone(190, 202, 217, 0.94)
      } else {
        fillCircle(g, nx, barY, 5, argb(255, 10, 18, 28))
        ringCircle(g, nx, barY, 5, argb(56, 255, 255, 255), 1.2)
      }
      if (last) {
        textR(g, font, ms.short, nx + 6, barY + 25, 12, colL, false)
        textR(g, font, ms.name, nx + 6, barY + 41, 10, colN, false)
      } else {
        textC(g, font, ms.short, nx, barY + 25, 12, colL, false)
        textC(g, font, ms.name, nx, barY + 41, 10, colN, false)
      }
    }
  }

  function drawGlow(g, x, y, w, h, col, am) {
    if (!TX.tried) txInit()
    var rl = TX.map.glow
    if (!rl) return false
    var c = rgbOf(col)
    var a = (c.a / 255) * (am === undefined ? 1 : am)
    return rawBlit(g, rl, x, y, w, h, 0, 0, 128, 128, 128, 128, c.r / 255, c.g / 255, c.b / 255, a)
  }

  // ══════════════════════════════════════════════════════════════
  // 12. 상태줄 · 힌트줄 · 키 가이드
  // ══════════════════════════════════════════════════════════════
  function statusText(st, now) {
    if (st.anim) {
      var el = now - st.anim.t0
      if (el < 900) return ''
    }
    if (st.banner && now < st.banner.t0 + 1500) return ''
    if (st.msg) return st.msg
    if (st.pendingCount > 0) return '수령 대기 보상이 ' + st.pendingCount + '개 있습니다 — [수령 대기 받기] (C)'
    if (st.futureBlocked) return '마지막 출석 기록이 오늘보다 미래입니다 — 날짜가 닿으면 다시 찍을 수 있어요.'
    if (st.claimedToday) return '오늘 출석 완료! 내일 다시 찍을 수 있습니다. (연속 ' + st.streak + '일)'
    if (st.todayClaimable) return '오늘 도장을 찍을 수 있습니다 — [출석하기] (Enter)'
    return ''
  }

  function drawStatus(g, font, st, now) {
    var msg = statusText(st, now)
    var maxW = G.GX0 + G.GW - (G.CX0 + 20)
    if (msg) {
      var doneLook = (st.claimedToday && !st.anim && !st.msg && st.pendingCount <= 0 && !st.futureBlocked)
      if (doneLook) {
        if (!txIcon(g, 'checkCircle', G.CX0 + 6.5, G.ST_Y + 0.5, 15, argb(242, 143, 226, 255), 1)) {
          ringCircle(g, G.CX0 + 6.5, G.ST_Y + 0.5, 6, AQUA, 1.5)
        }
      } else {
        fillRoundRect(g, G.CX0, G.ST_Y - 3.5, 7, 7, 3.5, argb(245, 143, 226, 255))
      }
      var em = fitEm(font, msg, maxW, 14)
      textL(g, font, msg, G.CX0 + 20, G.ST_Y, em, tone(245, 248, 252, 0.95), false)
    }
    textL(g, font, '방향키로 칸 이동 · 클릭 = 보상 보기', G.CX0 + 20, G.ST_SUB_Y, 11.5, tone(140, 153, 170, 0.9), false)
  }

  // 알약(pill) 하나 — 아이콘 + 글자 · 가운데 정렬(left/right/center)
  function drawPill(g, font, x, cy, text, em, fg, bgCol, ringCol, iconName, iconCol, iconSize, h, padX, align, iconGap) {
    var tw = twOf(font, text, em)
    var isz = iconSize || h * 0.48
    var gap = iconGap === undefined ? 5 : iconGap
    var iw = iconName ? (isz + gap) : 0
    var w = padX * 2 + iw + tw
    var x0 = x
    if (align === 'right') x0 = x - w
    else if (align === 'center') x0 = x - w / 2
    var y0 = cy - h / 2
    if (bgCol !== undefined && bgCol !== null && (rgbOf(bgCol).a > 0)) fillPill(g, x0, y0, w, h, bgCol)
    if (ringCol !== undefined && ringCol !== null && (rgbOf(ringCol).a > 0)) ringPill(g, x0, y0, w, h, 1, ringCol)
    if (iconName) {
      if (!txIcon(g, iconName, x0 + padX + isz / 2, cy, isz, iconCol || fg, 1)) {
        fillCircle(g, x0 + padX + isz / 2, cy, isz * 0.3, iconCol || fg)
      }
    }
    textL(g, font, text, x0 + padX + iw, cy - 0.5, em, fg, false)
    return w
  }

  function drawFooter(g, font) {
    var i
    var fx = 56
    var keys = [['ESC', '닫기'], ['Enter', '출석하기'], ['R', '새로고침'], ['← → ↑ ↓', '칸 이동']]
    for (i = 0; i < keys.length; i++) {
      var kw = twOf(font, keys[i][0], 12) + 24
      var ky = G.FOOT_Y - 13
      fillPill(g, fx, ky, kw, 26, argb(140, 30, 34, 40))
      ringPill(g, fx, ky, kw, 26, 1, argb(51, 255, 255, 255))
      textC(g, font, keys[i][0], fx + kw / 2, G.FOOT_Y - 0.5, 12, tone(235, 240, 246, 0.92), false)
      textL(g, font, keys[i][1], fx + kw + 12, G.FOOT_Y - 0.5, 13, tone(190, 202, 217, 0.78), false)
      fx += kw + 12 + twOf(font, keys[i][1], 13) + 26
    }
    textR(g, font, '28일 누적형 · 하루 1회', 1544, G.FOOT_Y, 12.5, tone(160, 172, 188, 0.72), false)
  }

  // ══════════════════════════════════════════════════════════════
  // 13. 우측 패널 — 고른 칸의 보상 (기본 = 오늘)
  // ══════════════════════════════════════════════════════════════
  function drawPanel(g, font, st, now, mx, my, pushClick) {
    var day = panelDay(st)
    var reward = GA.rewardOf(day)
    var isTodaySel = (day === st.todayDay)
    var ms = msByDay(day)

    // eyebrow ● 오늘 14일차 / 16일차 보상 미리보기
    fillRoundRect(g, G.RX0, G.EY_R_Y - 3.5, 7, 7, 3.5, argb(245, 143, 226, 255))
    if (isTodaySel) {
      textL(g, font, '오늘', G.RX0 + 16, G.EY_R_Y, 12.5, tone(143, 226, 255, 1), false)
      var ox = G.RX0 + 16 + twOf(font, '오늘', 12.5) + 9
      textL(g, font, day + '일차', ox, G.EY_R_Y, 12.5, tone(190, 202, 217, 0.92), false)
    } else {
      textL(g, font, day + '일차', G.RX0 + 16, G.EY_R_Y, 12.5, tone(143, 226, 255, 1), false)
      var ox2 = G.RX0 + 16 + twOf(font, day + '일차', 12.5) + 9
      textL(g, font, '보상 미리보기', ox2, G.EY_R_Y, 12.5, tone(190, 202, 217, 0.92), false)
    }

    // 히어로 금액
    var amt = fmtMoney(reward.money) + '원'
    textL(g, font, amt, G.RX0, G.HERO_Y, 58, tone(246, 251, 255, 1), true)

    // 완주 배지 줄 — [왕관 N주 완주] 완주 보상 [수령 완료]
    var nm = ms || nextMilestone(st.days)
    var pillName = nm ? nm.name : '한 달 완주'
    var pillLabel = ms ? '완주 보상' : '다음 완주 보상'
    var pw = drawPill(g, font, G.RX0, G.BADGE_Y, pillName, 12.5, tone(255, 226, 154, 1),
      argb(33, 242, 200, 121), argb(77, 242, 200, 121), 'crown', argb(255, 255, 226, 154), 12.5, 27, 12, 'left', 5.5)
    textL(g, font, pillLabel, G.RX0 + pw + 12, G.BADGE_Y - 0.3, 13, tone(190, 202, 217, 0.9), false)
    if (ms && isDone(st, day)) {
      var lw2 = twOf(font, pillLabel, 13)
      drawPill(g, font, G.RX0 + pw + 12 + lw2 + 14, G.BADGE_Y, '수령 완료', 12.5, tone(143, 226, 255, 1),
        argb(31, 143, 226, 255), argb(82, 143, 226, 255), 'checkCircle', argb(242, 143, 226, 255), 13, 27, 11, 'left', 5)
    }

    // 구분선 1
    fillRect(g, G.RX0, G.DV_R, G.RX1 - G.RX0, 1, argb(26, 255, 255, 255))

    // 통계 4행
    var i
    var rows = [['fire', '연속 출석', st.streak + '일'], ['star', '최고 연속', st.best + '일'],
      ['calendarDots', '누적 출석', st.total + '일'], ['trophy', '완주', st.done + '회']]
    for (i = 0; i < rows.length; i++) {
      var ry = G.ROW_Y0 + i * G.ROW_P
      var icCol = (i === 0) ? argb(204, 143, 226, 255) : argb(179, 190, 202, 217)
      if (!txIcon(g, rows[i][0], G.RX0 + 8.5, ry, 15, icCol, 1)) {
        fillCircle(g, G.RX0 + 8.5, ry, 3, icCol)
      }
      textL(g, font, rows[i][1], G.RX0 + 25, ry - 0.4, 13.5, tone(190, 202, 217, 0.94), false)
      textR(g, font, rows[i][2], G.RX1, ry - 0.5, 16, tone(245, 248, 252, 1), false)
    }

    // 구분선 2
    fillRect(g, G.RX0, G.DV_R2, G.RX1 - G.RX0, 1, argb(26, 255, 255, 255))

    // 도장 진행
    textL(g, font, '도장 진행', G.RX0, G.PRG_Y, 13, tone(245, 248, 252, 0.94), false)
    var den = ' / ' + A.CYCLE
    var dw = twOf(font, den, 13.5)
    textR(g, font, den, G.RX1, G.PRG_Y + 0.5, 13.5, tone(140, 153, 170, 0.95), false)
    textR(g, font, String(st.days), G.RX1 - dw - 1, G.PRG_Y - 0.3, 15.5, tone(245, 248, 252, 1), false)

    var barX = G.RX0
    var barW2 = G.RX1 - G.RX0
    var by = G.P_BAR_Y
    var bh = 5
    fillPill(g, barX, by, barW2, bh, argb(31, 255, 255, 255))
    var fw2 = barW2 * clamp(st.days / A.CYCLE, 0, 1)
    if (fw2 > 0) {
      if (fw2 > 4) fillPill(g, barX - 2, by - 2.5, fw2 + 4, bh + 5, argb(22, 143, 226, 255))
      fillPill(g, barX, by, Math.max(fw2, 4), bh, argb(245, 143, 226, 255))
      if (fw2 > 8) fillPill(g, barX + 2.5, by + 0.8, Math.max(1, fw2 - 5), 1.6, argb(77, 255, 255, 255))
    }
    // 7·14·21 틱 노치
    for (i = 0; i < A.MILESTONES.length - 1; i++) {
      var tx = G.RX0 + barW2 * (A.MILESTONES[i].day / A.CYCLE)
      fillRoundRect(g, tx - 0.75, by - 3.2, 1.5, 11.4, 0.75, argb(242, 10, 18, 28))
    }
    // 캡션
    var nm2 = nextMilestone(st.days)
    var capTxt = nm2 ? ('다음 완주까지 ' + (nm2.day - st.days) + '일') : '이번 출석부 완주!'
    textL(g, font, capTxt, G.RX0, G.CAP_Y, 12, tone(190, 202, 217, 0.9), false)

    // 수령 대기 / 밀린 금액 버튼 (옛 pending·owed 가 있을 때만)
    var hasPending = (st.pendingCount > 0 || st.owed > 0)
    if (hasPending) {
      drawCollectButton(g, font, st, now, mx, my, pushClick)
    } else if (st.claimedToday) {
      // 다음 보상 미리보기 → 15일차 · 25,000원
      var nextDay = Math.min(st.days + 1, A.CYCLE)
      var nr = GA.rewardOf(nextDay)
      if (!txIcon(g, 'arrowRight', G.RX0 + 6.5, G.NEXT_Y, 11, argb(242, 140, 153, 170), 1)) {
        fillRect(g, G.RX0 + 2, G.NEXT_Y - 1, 9, 2, argb(242, 140, 153, 170))
      }
      textL(g, font, '다음 보상', G.RX0 + 17, G.NEXT_Y, 11.5, tone(190, 202, 217, 0.88), false)
      var amt2 = fmtMoney(nr.money) + '원'
      textR(g, font, amt2, G.RX1, G.NEXT_Y - 0.2, 13.5, tone(245, 248, 252, 0.98), false)
      var aw = twOf(font, amt2, 13.5)
      textR(g, font, nextDay + '일차 ·', G.RX1 - aw - 7, G.NEXT_Y - 0.2, 12.5, tone(143, 226, 255, 0.95), false)
    }
  }

  function drawCollectButton(g, font, st, now, mx, my, pushClick) {
    var cy = G.NEXT_Y
    var x = G.RX0
    var w = G.RX1 - G.RX0
    var h = 32
    var hov = hit(mx, my, x, cy - h / 2, w, h)
    var pulse = 0.5 + 0.5 * Math.sin(now / 300)
    fillPill(g, x, cy - h / 2, w, h, argb(232, 16, 24, 36))
    ringPill(g, x, cy - h / 2, w, h, 1, argb(Math.round(hov ? 235 : 130 + 70 * pulse), 242, 200, 121))
    if (!txIcon(g, 'checkCircle', x + 22, cy, 14, argb(242, 255, 226, 154), 1)) {
      fillCircle(g, x + 22, cy, 4, GOLD_HI)
    }
    textL(g, font, '수령 대기 받기', x + 36, cy - 0.3, 14, tone(255, 226, 154, 1), false)
    var detail = ''
    if (st.pendingCount > 0) detail = st.pendingCount + '개'
    else detail = '밀린 금액 ' + fmtMoney(st.owed) + '원'
    textR(g, font, detail, G.RX1 - 18, cy - 0.3, 12, tone(190, 202, 217, 0.92), false)
    textR(g, font, 'C', G.RX1 - 18 - twOf(font, detail, 12) - 8, cy - 0.3, 12, tone(143, 226, 255, 0.9), false)
    pushClick(x, cy - h / 2, w, h, 'collect')
  }

  // ══════════════════════════════════════════════════════════════
  // 14. CTA — [출석하기] 흰색 필 / [오늘 출석 완료] 비활성
  // ══════════════════════════════════════════════════════════════
  function drawCta(g, font, st, now, mx, my, pushClick) {
    var canClaim = (!st.claimedToday && st.todayClaimable)
    var ccy = (G.CTA_Y0 + G.CTA_Y1) / 2
    var hov = canClaim && hit(mx, my, G.RX0, G.CTA_Y0, G.RX1 - G.RX0, G.CTA_Y1 - G.CTA_Y0)
    if (canClaim) {
      if (!txFull(g, 'ctaOn', G.RX0 - 24, G.CTA_Y0 - 24, 496, 108, 1, 1, 1, 1)) {
        fillRoundRect(g, G.RX0, G.CTA_Y0, G.RX1 - G.RX0, 60, 30, argb(240, 246, 250, 254))
      }
      if (hov) ringRoundRect(g, G.RX0 - 3, G.CTA_Y0 - 3, G.RX1 - G.RX0 + 6, 66, 33, 2, argb(140, 255, 255, 255))
      if (!txIcon(g, 'calendarCheck', G.RX0 + 32, ccy, 20, INK, 0.96)) {
        fillRect(g, G.RX0 + 24, ccy - 5, 16, 12, INK)
      }
      textL(g, font, '출석하기', G.RX0 + 51, ccy - 0.6, 18, INK, false)
      var todayMoney = GA.rewardOf(st.todayDay).money
      textR(g, font, 'Enter · ' + fmtMoney(todayMoney) + '원', G.RX1 - 30, ccy - 0.4, 12, tone(58, 86, 104, 0.95), false)
      pushClick(G.RX0, G.CTA_Y0, G.RX1 - G.RX0, G.CTA_Y1 - G.CTA_Y0, 'claim')
      return
    }
    if (!txFull(g, 'ctaOff', G.RX0, G.CTA_Y0, G.RX1 - G.RX0, 60, 1, 1, 1, 1)) {
      fillRoundRect(g, G.RX0, G.CTA_Y0, G.RX1 - G.RX0, 60, 30, argb(16, 245, 248, 252))
      ringRoundRect(g, G.RX0, G.CTA_Y0, G.RX1 - G.RX0, 60, 30, 1, argb(40, 255, 255, 255))
    }
    var doneState = !!st.claimedToday
    var label = doneState ? '오늘 출석 완료' : '출석 불가'
    var icName = doneState ? 'checkCircle' : 'calendarCheck'
    var icCol = doneState ? argb(224, 143, 226, 255) : argb(140, 153, 170)
    if (!txIcon(g, icName, G.RX0 + 32, ccy, 20, icCol, 1)) {
      fillCircle(g, G.RX0 + 32, ccy, 7, icCol)
    }
    textL(g, font, label, G.RX0 + 51, ccy - 0.6, 18, doneState ? tone(206, 218, 232, 0.94) : tone(140, 153, 170, 0.9), false)
    textR(g, font, doneState ? '내일 다시' : ('연속 ' + st.streak + '일'), G.RX1 - 30, ccy - 0.4, 12, tone(140, 153, 170, 0.92), false)
  }

  function drawRightHint(g, font) {
    textR(g, font, 'R 새로고침 · ESC 닫기', G.RX1, G.HINT_Y, 11.5, tone(140, 153, 170, 0.9), false)
  }

  // ══════════════════════════════════════════════════════════════
  // 15. 툴팁 (다른 칸에 마우스를 올리면)
  // ══════════════════════════════════════════════════════════════
  function drawTooltip(g, font, st, mx, my) {
    var day = st.hoverDay
    if (!day) return
    if (day === st.selDay) return
    var reward = GA.rewardOf(day)
    var items = GA.itemsOf(day)
    var i
    var lines = []
    var ms = msByDay(day)
    lines.push({ t: day + '일차' + (ms ? ' · ' + ms.name : ''), c: tone(143, 226, 255, 1), em: 12 })
    lines.push({ t: fmtMoney(reward.money) + '원', c: tone(255, 226, 154, 1), em: 13.5 })
    for (i = 0; i < items.length; i++) lines.push({ t: items[i].label + ' ×' + items[i].count, c: tone(245, 248, 252, 0.95), em: 11 })
    if (isDone(st, day)) lines.push({ t: '완료', c: tone(143, 226, 255, 1), em: 11 })
    if (day === st.todayDay) lines.push({ t: st.claimedToday ? '오늘 출석 완료' : '오늘 · 출석 가능', c: tone(143, 226, 255, 0.95), em: 11 })

    var maxW = 0
    for (i = 0; i < lines.length; i++) {
      var lw = twOf(font, lines[i].t, lines[i].em)
      if (lw > maxW) maxW = lw
    }
    var tw = maxW + 22
    var rowH = 16
    var th = lines.length * rowH + 12
    var tx = mx + 14
    var ty = my + 12
    if (tx + tw > G.W - 8) tx = mx - tw - 14
    if (ty + th > G.H - 8) ty = my - th - 12
    if (tx < 8) tx = 8
    if (ty < 8) ty = 8
    tx = Math.round(tx); ty = Math.round(ty)
    if (!txNine9(g, 'round', tx, ty, tw, th, 12, argb(240, 12, 18, 28), 1)) {
      fillRoundRect(g, tx, ty, tw, th, 8, argb(235, 12, 18, 28))
    }
    if (!txNine9(g, 'ring', tx, ty, tw, th, 12, argb(44, 255, 255, 255), 1)) {
      ringRoundRect(g, tx, ty, tw, th, 8, 1, argb(44, 255, 255, 255))
    }
    for (i = 0; i < lines.length; i++) {
      textL(g, font, lines[i].t, tx + 11, ty + 12 + i * rowH, lines[i].em, lines[i].c, false)
    }
  }

  // ══════════════════════════════════════════════════════════════
  // 16. 도장 연출 — 뱃지 팝 + 금액 상승 + 완주 배너
  // ══════════════════════════════════════════════════════════════
  function drawAnimFx(g, font, st, now) {
    var anim = st.anim
    if (!anim) return
    var el = now - anim.t0
    if (el < 190) return
    var after = el - 190
    var r = tileRect(anim.day)
    var cx = r.x + r.w / 2
    var cy = r.y + r.h / 2

    // 파동 링 — 타일 바깥으로 퍼지며 사라짐
    if (after < 520) {
      var t = after / 520
      var grow = t * 10
      txNine9(g, 'ring', r.x - grow - 2, r.y - grow - 2, r.w + grow * 2 + 4, r.h + grow * 2 + 4, 14,
        argb(Math.round(140 * (1 - t)), 143, 226, 255), 1)
    }

    // +금액 상승 필 — 타일 위에 불투명하게 톡 올라섰다가 사라진다
    if (anim.money > 0) {
      var mt = clamp(after / 900, 0, 1)
      if (mt < 0.86) {
        var mtext = '+' + fmtMoney(anim.money) + '원'
        var mw = twOf(font, mtext, 14) + 22
        var mh = 20
        var mcx = clamp(cx, G.GX0 + mw / 2 + 2, G.GX0 + G.GW - mw / 2 - 2)
        var myy = cy - 8 - mt * 24
        var ma = mt < 0.66 ? 1 : clamp((1 - mt) / 0.34, 0, 1)
        fillPill(g, mcx - mw / 2, myy - mh / 2, mw, mh, argb(Math.round(248 * ma), 13, 19, 29))
        ringPill(g, mcx - mw / 2, myy - mh / 2, mw, mh, 1, argb(Math.round(238 * ma), 255, 226, 154))
        textC(g, font, mtext, mcx, myy, 14, argb(255, 255, 233, 168), false)
      }
    }
  }

  function drawBanner(g, font, st, now) {
    var b = st.banner
    if (!b) return
    var el = now - b.t0
    var total = 1500
    if (el > total) { st.banner = null; return }
    if (el < 0) return
    var inT = clamp(el / 220, 0, 1)
    var outT = clamp((el - (total - 320)) / 320, 0, 1)
    var slide = (1 - easeOut(inT)) * -10 + easeOut(outT) * 10
    var alpha = Math.round(255 * inT * (1 - outT))
    if (alpha <= 4) return
    var txt = String(b.text)
    var w = Math.round(twOf(font, txt, 13) + 64)
    var h = 28
    var x = Math.round(G.GX0 + (G.GW - w) / 2)
    var cy = G.ST_Y + Math.round(slide)
    var y = Math.round(cy - h / 2)
    // 좌측 상태줄 자리에 잠시 맡아 선다 — 타일 글자와 겹치지 않는다
    drawGlow(g, x + w / 2 - 70, y - 18, 140, 64, argb(Math.round(alpha * 0.45), 143, 226, 255), 1)
    fillRoundRect(g, x, y, w, h, 14, argb(Math.round(alpha * 0.95), 14, 20, 30))
    ringRoundRect(g, x, y, w, h, 14, 1, argb(Math.round(alpha * 0.9), 242, 200, 121))
    if (!txIcon(g, 'crown', x + 22, cy, 13, argb(alpha, 255, 226, 154), 1)) {
      fillCircle(g, x + 22, cy, 4, GOLD_HI)
    }
    textL(g, font, txt, x + 36, cy - 0.5, 13, argb(255, 255, 238, 196), false)
  }

  // ══════════════════════════════════════════════════════════════
  // 17. 소리 · 명령 · 화면 전환
  // ══════════════════════════════════════════════════════════════
  function chat(text) {
    try {
      mc.player.displayClientMessage(Text.of(String(text)), false)
      return
    } catch (e) {}
    try { mc.gui.getChat().addMessage(Text.of(String(text))) } catch (e2) {}
  }

  function runCommand(cmd) {
    var c = String(cmd === undefined || cmd === null ? '' : cmd)
    if (c.charAt(0) === '/') c = c.substring(1)
    try { if (global.UiLoading) global.UiLoading.beforeCommand(c) } catch (eUL) {}
    try { mc.player.connection.sendCommand(c); return true } catch (e) {}
    try { mc.player.connection.sendUnsignedCommand(c); return true } catch (e2) {}
    chat('[안내] /' + c + ' 명령을 실행하지 못했습니다.')
    return false
  }

  // ══════════════════════════════════════════════════════════════
  // 18. 화면 만들기
  // ══════════════════════════════════════════════════════════════
  var activeAtt = null
  var state = null

  var lastSendAt = { claim: 0, collect: 0, refresh: 0 }
  function sendThrottled(kind, packet, minMs) {
    var now = nowMs()
    if (now - (lastSendAt[kind] || 0) < minMs) return false
    lastSendAt[kind] = now
    try { mc.player.sendData(packet, { act: 1 }); return true } catch (e) { return false }
  }

  function sendClaim() { return sendThrottled('claim', A.PACKET.CLAIM, 1000) }
  function sendCollect() { return sendThrottled('collect', A.PACKET.COLLECT, 750) }
  function sendRefresh() { return sendThrottled('refresh', A.PACKET.REFRESH, 1000) }
  function sendClose() {
    try { mc.player.sendData(A.PACKET.CLOSE, { act: 1 }) } catch (e) {}
  }

  function doAction(st, action) {
    if (!action) return
    if (action === 'close') {
      try { mc.setScreen(null) } catch (e) {}
      return
    }
    if (action === 'refresh') { if (sendRefresh()) playSfxSet('tab'); return }
    if (action === 'claim') {
      if (!st.todayClaimable || st.claimedToday) {
        st.msg = st.claimedToday ? '오늘은 이미 출석했습니다 — 내일 다시 찍을 수 있어요.' : '지금은 출석할 수 없습니다.'
        playSfxSet('deny')
        return
      }
      if (st.sent) return
      if (!sendClaim()) return
      st.sent = true
      st.sentAt = nowMs()
      st.msg = '출석 확인 중…'
      playSfxSet('click')
      return
    }
    if (action === 'collect') {
      if (st.pendingCount <= 0 && st.owed <= 0) {
        st.msg = '수령 대기 중인 보상이 없습니다.'
        playSfxSet('deny')
        return
      }
      if (sendCollect()) playSfxSet('click')
      return
    }
    if (action.indexOf('day:') === 0) {
      var d = Math.floor(Number(action.substring(4)) || 1)
      if (d < 1) d = 1
      if (d > A.CYCLE) d = A.CYCLE
      if (st.selDay !== d) {
        st.selDay = d
        playSfxSet('tab')
      }
      return
    }
  }

  function moveSel(st, dx, dy) {
    var d = st.selDay
    var col = (d - 1) % 7
    var row = Math.floor((d - 1) / 7)
    var nc = clamp(col + dx, 0, 6)
    var nr = clamp(row + dy, 0, 3)
    var nd = nr * 7 + nc + 1
    if (nd >= 1 && nd <= A.CYCLE && nd !== st.selDay) {
      st.selDay = nd
      playSfxSet('tab')
    }
  }

  function openScreen(patch) {
    state = patch
    var scr = new JavaAdapter(McScreen, {
      init() { this.super$init() },

      renderBackground(g, mx, my, partialTick) {},

      render(g, mx, my, partialTick) {
        var bgOK = false
        try { this.super$renderBackground(g, mx, my, partialTick); bgOK = true } catch (eBg) { bgOK = false }
        var sw = 0
        var sh = 0
        try { sw = Number(this.width) } catch (eW) { sw = 0 }
        try { sh = Number(this.height) } catch (eH) { sh = 0 }
        if (!sw || !sh) { try { sw = mc.getWindow().getGuiScaledWidth(); sh = mc.getWindow().getGuiScaledHeight() } catch (eW2) {} }
        if (!sw || !sh) return

        var font = this.font
        var st = (this.__attState) ? this.__attState : state
        var now = nowMs()
        var clicks = []
        var L = layout(sw, sh)
        var k = L.k
        var vmx = (mx - L.ox) / k
        var vmy = (my - L.oy) / k
        var pushClick = function (x, y, w, h, action) {
          clicks.push({ x: x, y: y, w: w, h: h, action: action })
        }

        if (!bgOK) fillRect(g, 0, 0, sw, sh, argb(0x99, 8, 12, 18))

        try {
          g.pose().pushPose()
          g.pose().translate(L.ox, L.oy, 0)
          if (k !== 1) g.pose().scale(k, k, 1)
        } catch (ePose) {}

        drawBackdrop(g)
        drawHeader(g, font, st, vmx, vmy, pushClick)
        drawGrid(g, font, st, now, vmx, vmy, pushClick)
        drawTimeline(g, font, st, now)
        drawStatus(g, font, st, now)
        drawPanel(g, font, st, now, vmx, vmy, pushClick)
        drawCta(g, font, st, now, vmx, vmy, pushClick)
        drawRightHint(g, font)
        drawFooter(g, font)

        // 연출
        drawAnimFx(g, font, st, now)
        drawBanner(g, font, st, now)

        if (st.hoverDay) drawTooltip(g, font, st, vmx, vmy)

        try { g.pose().popPose() } catch (ePop) {}
        this.__clicks = clicks
      },

      mouseClicked(mx, my, button) {
        if (this.super$mouseClicked(mx, my, button)) return true
        if (button !== 0) return false
        var L = layout(this.width, this.height)
        var vx = (mx - L.ox) / L.k
        var vy = (my - L.oy) / L.k
        var cl = this.__clicks || []
        for (var i = cl.length - 1; i >= 0; i--) {
          var a = cl[i]
          if (hit(vx, vy, a.x, a.y, a.w, a.h)) {
            var act = a.action
            if (act === 'close') {
              playSfxSet('click')
              try { mc.setScreen(null) } catch (e) {}
              return true
            }
            var st = (this.__attState) ? this.__attState : state
            if (st) doAction(st, act)
            return true
          }
        }
        return false
      },

      keyPressed(keyCode, scanCode, modifiers) {
        var st = (this.__attState) ? this.__attState : state
        if (!st) return this.super$keyPressed(keyCode, scanCode, modifiers)
        if (keyCode === 256) {                      // ESC
          try { mc.setScreen(null) } catch (e) {}
          return true
        }
        if (keyCode === 82) { doAction(st, 'refresh'); return true }         // R
        if (keyCode === 257 || keyCode === 32) { doAction(st, 'claim'); return true } // Enter / Space
        if (keyCode === 263) { moveSel(st, -1, 0); return true }            // ←
        if (keyCode === 262) { moveSel(st, 1, 0); return true }             // →
        if (keyCode === 265) { moveSel(st, 0, -1); return true }            // ↑
        if (keyCode === 264) { moveSel(st, 0, 1); return true }             // ↓
        if (keyCode === 67) { doAction(st, 'collect'); return true }        // C
        return this.super$keyPressed(keyCode, scanCode, modifiers)
      },

      removed() {
        if (activeAtt === this) activeAtt = null
        sendClose()
      },

      isPauseScreen() { return false }
    }, Text.of('출석부'))

    try { scr.__attState = state } catch (eS) {}
    try { scr.__attLayout = layout } catch (eL) {}
    try { scr.__attCell = tileRect } catch (eC) {}
    return scr
  }

  function openAttendance(patch) {
    state = patch
    if (activeAtt && mc.screen === activeAtt) {
      try { activeAtt.__attState = patch } catch (e) {}
      return
    }
    var scr = null
    try { scr = openScreen(patch) } catch (eOpen) {
      console.error('[Attendance] 출석부 화면을 만들지 못했습니다: ' + eOpen)
      return
    }
    try { mc.setScreen(scr) } catch (eSet) {
      console.error('[Attendance] 화면 전환 실패: ' + eSet)
    }
    activeAtt = scr
  }

  // ══════════════════════════════════════════════════════════════
  // 19. 패킷 수신
  // ══════════════════════════════════════════════════════════════
  NetworkEvents.dataReceived(A.PACKET.OPEN, event => {
    try {
      var d = event.data
      var fresh = newState(d)
      var outcome = nbtStr(d, 'outcome')
      var openNow = (activeAtt && mc.screen === activeAtt)
      // open 플래그가 0 인 패킷(출석/수령/새로고침 결과)은 열린 창만 갱신한다.
      // 창을 닫은 뒤 늦게 도착한 응답이 창을 다시 열지 않게 한다.
      // (플래그가 없는 옛 서버 패킷은 기존처럼 연다)
      var wantOpen = true
      try {
        if (d && typeof d.contains === 'function' && d.contains('open')) {
          wantOpen = nbtNum(d, 'open', 1) !== 0
        }
      } catch (eOpen) { wantOpen = true }
      if (!openNow && !wantOpen) return

      if (openNow && state) {
        applyPatch(state, d)
        if (outcome === 'claimed') {
          var day = Math.floor(nbtNum(d, 'claimDay', state.days))
          var money = Math.floor(nbtNum(d, 'claimMoney', 0))
          state.selDay = day
          state.msg = nbtStr(d, 'msg')
          state.anim = {
            t0: nowMs(), day: day, money: money,
            mile: GA.rewardOf(day).mile,
            items: GA.itemsOf(day),
            hit: false
          }
          state.banner = GA.rewardOf(day).mile > 0
            ? { t0: nowMs() + 260, text: '★ ' + GA.rewardOf(day).mile + '일 완주 보상 ★' }
            : null
        } else if (outcome === 'collect') {
          state.msg = nbtStr(d, 'msg')
        }
        return
      }

      openAttendance(fresh)
      playSfxSet('open')
      if (outcome === 'claimed') {
        var day2 = Math.floor(nbtNum(d, 'claimDay', fresh.days))
        fresh.selDay = day2
        fresh.anim = {
          t0: nowMs(), day: day2,
          money: Math.floor(nbtNum(d, 'claimMoney', 0)),
          mile: GA.rewardOf(day2).mile,
          items: GA.itemsOf(day2),
          hit: false
        }
      }
    } catch (e) {
      console.error('[Attendance] 출석부 상태 처리 실패: ' + e)
    }
  })

  // 자정(KST) 갱신 — 창을 열어 둔 채 날짜가 바뀌면 서버에 새로고침을 요청한다.
  // 날짜 기준은 서버와 같은 Asia/Seoul(UTC+9 고정). 판정은 어디까지나 서버가 한다.
  function kstDateKey() {
    var t = new Date(nowMs() + 9 * 3600 * 1000)
    var m = t.getUTCMonth() + 1
    var d = t.getUTCDate()
    return String(t.getUTCFullYear()) + '-' + (m < 10 ? '0' : '') + m + '-' + (d < 10 ? '0' : '') + d
  }
  var lastMidnightRefreshAt = 0

  // 소리 — 찍히는 순간에 한 번만 (render 안에서 프레임마다 울리지 않게 hit 플래그)
  ClientEvents.tick(event => {
    try {
      var st0 = state
      // 응답이 오지 않으면 출석 버튼이 영영 잠기지 않게 5초 뒤 풀어 준다
      if (st0 && st0.sent && st0.sentAt && nowMs() - st0.sentAt > 5000) st0.sent = false
      if (st0 && activeAtt && mc.screen === activeAtt && st0.date) {
        var now0 = nowMs()
        if (kstDateKey() !== st0.date && now0 - lastMidnightRefreshAt >= 30000) {
          lastMidnightRefreshAt = now0
          sendRefresh()
        }
      }
    } catch (eMid) {}
    try {
      var st = state
      if (!st || !st.anim) return
      if (st.anim.hit) return
      var el = nowMs() - st.anim.t0
      if (el < 190) return
      st.anim.hit = true
      playSfxSet(st.anim.mile > 0 ? 'mile' : 'stamp')
      if (st.anim.mile === 0) playSfx(st.anim.money > 0 ? 'NOTE_BLOCK_PLING' : 'ITEM_PICKUP', 1.6, 0.2)
    } catch (e) {}
  })

  // QA · 미리보기용 — startup 이 담아 둔 객체(GA)의 속성만 채운다 (global 새 키 금지)
  if (!GA.cli) GA.cli = {}
  GA.cli.layout = function () { return LAY }
  GA.cli.clicks = function () { return (activeAtt && activeAtt.__clicks) ? activeAtt.__clicks : [] }
  GA.cli.state = function () { return state }
  GA.cli.tileRect = tileRect

  console.info('[Attendance] 클라이언트 v1 준비 완료 — AT-B v2 미니멀 보더리스 플랫')
})()
