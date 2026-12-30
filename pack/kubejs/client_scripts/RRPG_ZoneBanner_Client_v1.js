// kubejs/client_scripts/RRPG_ZoneBanner_Client_v1.js
// 🏷️ RRPG 구역 이동 알림 배너 — 클라이언트 (v1 · 2026-12-22)
//
// 서버(RRPG_ZoneBanner_Server_v1.js)가 'rrpg:zone_banner' 패킷을 보내면
// 화면 상단 중앙에 반투명 배너를 띄운다.
//   · 1줄 제목 — 구역 이름 (예: '1구역 · 초원' · '안전지대 · 모험가 광장') · 구역 대표색을 밝힌 색
//   · 2줄 부제 — 권장 레벨 (예: '권장 Lv.1~4') · 흰색
//   · 기존 핫바 배너(ItemCleanup_Client_v1.js)와 같은 스타일:
//       어두운 반투명 띠(0x88000000) · 글자에 맞춘 컴팩트 폭 · 한 겹(그림자 없음) 가운데 정렬
//       + 왼쪽에 구역 대표색 3px 세로 띠로 구역 구분을 살짝 더한다.
//   · 위치: 화면 상단 중앙 · 위에서 TOP_Y(10px) · 높이 36px
//   · 처음 나타날 때 0.15초 페이드 인 · 마지막 0.3초 페이드 아웃
//   · F1(숨은 HUD) · 타이틀 화면(mc.player 없음)에서는 그리지 않는다.
//
//   Rhino 규칙: var 만 · 화살표 함수/템플릿 금지 · 8자리 색은 |0 · drawString 시그니처 명시.
(function () {
  'use strict'

  var TAG = '[RRPG배너UI] '
  var CH = 'rrpg:zone_banner'

  // ── 색 · 배치 ──────────────────────────────────────────────────
  var COL_BG = (0x88000000 | 0)
  var COL_SUB = (0xFFF4F8FC | 0)
  var COL_ACCENT_FALLBACK = (0xFFE8D9A8 | 0)
  var MARGIN_X = 6
  var TOP_Y = 10
  var BANNER_H = 36
  var TITLE_DY = 6
  var SUB_DY = 20
  var PAD_X = 14
  var TITLE_SCALE = 0.95
  var SUB_SCALE = 0.76
  var ACCENT_W = 3
  var FADE_IN_MS = 150
  var FADE_OUT_MS = 300
  var DEFAULT_HOLD_MS = 2600

  var mc = null
  try { mc = Java.loadClass('net.minecraft.client.Minecraft').getInstance() } catch (eMc) { mc = null }
  if (!mc) {
    try { console.error(TAG + 'Minecraft 인스턴스를 얻지 못했습니다.') } catch (e0) {}
    return
  }

  // HUD 편집 모드 공통 모듈(2026-12-30) — 없으면 100% 기존 동작
  var HudEditApi = (typeof global !== 'undefined' && global && global.HudEdit) ? global.HudEdit : null

  var logged = {}
  function logOnce(what, err) {
    var k = what + ':' + String(err)
    if (logged[k]) return
    logged[k] = true
    try { console.error(TAG + what + ': ' + err) } catch (e4) {}
  }
  function safe(label, fn) {
    try { return fn() } catch (e) { logOnce(label, e) }
    return undefined
  }

  // ── 패킷 읽기 (CompoundTag · 일반 객체 둘 다) ───────────────────
  function dStr(d, key, defVal) {
    if (!d) return defVal === undefined ? '' : defVal
    try {
      if (typeof d.getString === 'function') {
        var v = String(d.getString(key) || '')
        if (v) return v
      }
    } catch (e1) {}
    var raw = ''
    try { var t = d[key]; if (t !== undefined && t !== null) raw = String(t) } catch (e2) { raw = '' }
    if (raw.length >= 2 && raw.charAt(0) === '"' && raw.charAt(raw.length - 1) === '"') raw = raw.substring(1, raw.length - 1)
    if (!raw && defVal !== undefined) return defVal
    return raw
  }
  function dNum(d, key, defVal) {
    if (!d) return defVal
    try {
      if (typeof d.getDouble === 'function') {
        if (typeof d.contains !== 'function' || d.contains(key)) {
          var n = Number(d.getDouble(key))
          if (isFinite(n)) return n
        }
      }
    } catch (e1) {}
    if (typeof d.getInt === 'function') {
      try {
        if (typeof d.contains !== 'function' || d.contains(key)) {
          var n2 = Number(d.getInt(key))
          if (isFinite(n2)) return n2
        }
      } catch (e2) {}
    }
    try {
      var v = Number(d[key])
      if (isFinite(v)) return v
    } catch (e3) {}
    return defVal
  }

  // ── 배너 상태 ──────────────────────────────────────────────────
  //   banner = { zone, title, sub, color, startAt, hideAt }
  var banner = null
  var lastStartAt = 0
  var lastEndAt = 0

  function onPacket(event) {
    var d = null
    try { d = event ? event.data : null } catch (eD) { d = null }
    if (!d) return
    var title = dStr(d, 'title', '')
    if (!title) return
    var sub = dStr(d, 'sub', '')
    var zone = Math.floor(dNum(d, 'zone', 0))
    var color = dNum(d, 'color', COL_ACCENT_FALLBACK) | 0
    var holdMs = dNum(d, 'holdMs', DEFAULT_HOLD_MS)
    if (!(holdMs > 0)) holdMs = DEFAULT_HOLD_MS
    if (holdMs > 15000) holdMs = 15000
    var now = Date.now()
    var prev = banner
    var startAt = now
    if (prev) startAt = prev.startAt
    else if (lastEndAt > 0 && now >= lastEndAt && (now - lastEndAt) <= 250) startAt = lastStartAt
    banner = {
      zone: zone,
      title: String(title),
      sub: String(sub),
      color: color,
      startAt: startAt,
      hideAt: now + holdMs
    }
  }

  function viewAt(now) {
    if (!banner) return null
    var b = banner
    var left = b.hideAt - now
    if (left <= 0) {
      lastStartAt = b.startAt
      lastEndAt = b.hideAt
      banner = null
      return null
    }
    var a = 1
    if (FADE_OUT_MS > 0 && left < FADE_OUT_MS) a = left / FADE_OUT_MS
    if (FADE_IN_MS > 0) {
      var aIn = (now - b.startAt) / FADE_IN_MS
      if (aIn < 1) {
        if (aIn < 0) aIn = 0
        if (aIn < a) a = aIn
      }
    }
    if (a < 0) a = 0
    if (a > 1) a = 1
    return { zone: b.zone, title: b.title, sub: b.sub, color: b.color, alpha: a }
  }

  // ── 그리기 기본 ────────────────────────────────────────────────
  function fillRect(g, x, y, w, h, col) {
    if (!(w > 0) || !(h > 0)) return
    try { g.fill(Math.round(x), Math.round(y), Math.round(x + w), Math.round(y + h), col | 0) } catch (e) {}
  }

  var DRAW_STR_SIG = 'drawString(net.minecraft.client.gui.Font,java.lang.String,int,int,int,boolean)'
  function drawTxt(g, font, s, x, y, col) {
    var str = String(s === undefined || s === null ? '' : s)
    if (!str) return
    var x0 = Math.round(x), y0 = Math.round(y), c = col | 0
    try {
      if (typeof g[DRAW_STR_SIG] === 'function') { g[DRAW_STR_SIG](font, str, x0, y0, c, false); return }
    } catch (e1) {}
    try { g.drawString(font, str, x0, y0, c, false) } catch (e2) {}
  }
  function tw(font, s) {
    var str = String(s === undefined || s === null ? '' : s)
    if (!str) return 0
    try {
      var w = Number(font.width(str))
      if (isFinite(w) && w > 0) return w
    } catch (e2) {}
    return str.length * 6
  }
  function drawScaledCentered(g, font, text, cx, y, col, scale, maxW) {
    var str = String(text === undefined || text === null ? '' : text)
    if (!str) return
    var w = tw(font, str)
    if (!(w > 0)) return
    var sc = Number(scale)
    if (!(sc > 0)) sc = 1
    if (maxW > 0 && w * sc > maxW) sc = maxW / w
    if (sc < 0.45) sc = 0.45
    var pose = null
    var pushed = false
    try {
      pose = g.pose()
      pose.pushPose()
      pushed = true
      pose.translate(cx, y, 0)
      pose.scale(sc, sc, 1)
      drawTxt(g, font, str, -w / 2, 0, col)
    } catch (e1) {
      if (pushed) { try { pose.popPose() } catch (e2) {}; pushed = false }
      drawTxt(g, font, str, Math.round(cx - w / 2), y, col)
    } finally {
      if (pushed) { try { pose.popPose() } catch (e3) {} }
    }
  }
  function fadeColor(c, a) {
    if (a >= 1) return c | 0
    if (a <= 0) return 0
    var al = Math.floor(((c >>> 24) & 0xFF) * a + 0.5)
    if (al < 0) al = 0
    if (al > 255) al = 255
    return (((al << 24) | (c & 0x00FFFFFF)) | 0)
  }
  // 구역 대표색을 어두운 배경 위에서도 읽히게 흰색을 섞어 밝힌다
  function brighten(c, amt) {
    var a = (c >>> 24) & 0xFF
    if (a === 0) a = 255
    var r = (c >> 16) & 0xFF
    var g = (c >> 8) & 0xFF
    var b = c & 0xFF
    r = Math.round(r + (255 - r) * amt)
    g = Math.round(g + (255 - g) * amt)
    b = Math.round(b + (255 - b) * amt)
    if (r > 255) r = 255
    if (g > 255) g = 255
    if (b > 255) b = 255
    return (((a << 24) | (r << 16) | (g << 8) | b) | 0)
  }

  // ── 화면 · 이벤트 ──────────────────────────────────────────────
  function evGui(e) {
    try { if (e && e.getGuiGraphics) return e.getGuiGraphics() } catch (x) {}
    try { if (e && e.guiGraphics) return e.guiGraphics } catch (x2) {}
    return null
  }
  function screenSize() {
    var sw = 0, sh = 0
    try {
      var win = mc.getWindow()
      sw = Number(win.getGuiScaledWidth())
      sh = Number(win.getGuiScaledHeight())
    } catch (e1) { sw = 0; sh = 0 }
    if (!(sw > 0) || !(sh > 0)) {
      try {
        if (mc.screen) {
          if (!(sw > 0)) sw = Number(mc.screen.width)
          if (!(sh > 0)) sh = Number(mc.screen.height)
        }
      } catch (e2) {}
    }
    if (!(sw > 0)) sw = 320
    if (!(sh > 0)) sh = 240
    return { w: sw, h: sh }
  }

  function drawBanner(g, font, sw, sh, view) {
    var a = view.alpha
    if (!(a > 0)) return
    var titleW = tw(font, view.title) * TITLE_SCALE
    var subW = view.sub ? tw(font, view.sub) * SUB_SCALE : 0
    var contentW = Math.max(titleW, subW)
    var w = Math.ceil(contentW) + PAD_X * 2 + ACCENT_W
    var maxTotal = Math.round(sw - MARGIN_X * 2)
    if (maxTotal < 40) maxTotal = Math.round(sw)
    if (w > maxTotal) w = maxTotal
    if (w < Math.min(140, maxTotal)) w = Math.min(140, maxTotal)
    var x = Math.round((sw - w) / 2)
    var y = TOP_Y
    // HUD 편집(2026-12-30) — 숨김·오프셋·배율. 기본값이면 pose 변환 없음(0px 동일)
    var heOff = null
    if (HudEditApi && typeof HudEditApi.getOffset === 'function') {
      heOff = HudEditApi.getOffset('zone_banner', sw, sh)
      if (heOff && heOff.hidden) return
    }
    var hePose = false
    if (heOff && heOff.active && HudEditApi && typeof HudEditApi.beginPose === 'function') {
      hePose = !!HudEditApi.beginPose(g, 'zone_banner', x, y, w, BANNER_H)
    }
    try {
      fillRect(g, x, y, w, BANNER_H, fadeColor(COL_BG, a))
      // 왼쪽 구역 대표색 세로 띠
      fillRect(g, x, y, ACCENT_W, BANNER_H, fadeColor(view.color || COL_ACCENT_FALLBACK, a))
      var titleCol = brighten(view.color || COL_ACCENT_FALLBACK, 0.45)
      var textLeft = x + ACCENT_W
      var textW = w - ACCENT_W
      var cx = textLeft + textW / 2
      var maxTextW = textW - PAD_X * 2
      if (maxTextW < 20) maxTextW = textW
      drawScaledCentered(g, font, view.title, cx, y + TITLE_DY, fadeColor(titleCol, a), TITLE_SCALE, maxTextW)
      if (view.sub) drawScaledCentered(g, font, view.sub, cx, y + SUB_DY, fadeColor(COL_SUB, a), SUB_SCALE, maxTextW)
    } finally {
      if (hePose && HudEditApi && typeof HudEditApi.endPose === 'function') { try { HudEditApi.endPose(g) } catch (eHeP) {} }
    }
  }

  function onHud(event) {
    if (!banner) return
    if (!mc) return
    try { if (!mc.player) return } catch (eP) { return }
    try { if (mc.options && mc.options.hideGui) return } catch (eH) {}
    var g = evGui(event)
    if (!g) return
    var font = null
    try { font = mc.font } catch (eF) { font = null }
    if (!font) return
    var view = viewAt(Date.now())
    if (!view) return
    var size = screenSize()
    drawBanner(g, font, size.w, size.h, view)
  }

  // 서버 패킷 — 상태 갱신만 하고 그리기는 HUD 렌더에서
  try {
    NetworkEvents.dataReceived(CH, function (event) {
      safe('packet', function () { onPacket(event) })
    })
  } catch (eNet) {
    console.error(TAG + ' rrpg:zone_banner 수신기 등록 실패: ' + eNet)
  }

  // HUD 편집 등록(2026-12-30) — 기본 자리: 화면 상단 중앙 · TOP_Y 10 · 높이 36 (폭은 배너 글자에 맞춤 · 없으면 220)
  try {
    if (HudEditApi && typeof HudEditApi.register === 'function') {
      HudEditApi.register('zone_banner', {
        label: '구역 안내 배너',
        bounds: function (sw, sh) {
          var w = 220
          try {
            if (banner && mc && mc.font) {
              var titleW = tw(mc.font, banner.title) * TITLE_SCALE
              var subW = banner.sub ? tw(mc.font, banner.sub) * SUB_SCALE : 0
              w = Math.ceil(Math.max(titleW, subW)) + PAD_X * 2 + ACCENT_W
              var mx = Math.round(sw - MARGIN_X * 2)
              if (mx < 40) mx = Math.round(sw)
              if (w > mx) w = mx
              if (w < Math.min(140, mx)) w = Math.min(140, mx)
            }
          } catch (eB) { w = 220 }
          return { x: Math.round((sw - w) / 2), y: TOP_Y, w: w, h: BANNER_H }
        }
      })
    }
  } catch (eHeReg) {}

  try {
    NativeEvents.onEvent('LOWEST', 'net.neoforged.neoforge.client.event.RenderGuiEvent$Post', function (event) {
      safe('hud_post', function () { onHud(event) })
    })
  } catch (e1) {
    try {
      NativeEvents.onEvent('net.neoforged.neoforge.client.event.RenderGuiEvent$Post', function (event) {
        safe('hud_post', function () { onHud(event) })
      })
    } catch (e2) {
      console.error(TAG + ' RenderGuiEvent$Post 등록 실패: ' + e2)
    }
  }
})()
