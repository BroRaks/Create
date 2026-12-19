// kubejs/client_scripts/ItemCleanup_Client_v1.js
// 🧹 바닥 청소 배너 UI (클라이언트 전용)
//
// 형락님 요청(2026-12-20): 청소 알림을 채팅창 대신 "핫바 위 반투명 가로 배너"로.
//   사진처럼 화면 아래(핫바 바로 위)에 좌우로 넓게 깔리는 어두운 반투명 띠(0x88000000)를 깔고
//   1줄 제목(시안 — '청소 5초 전', 완료 시 연두/민트 '청소 완료') · 2줄 부제(흰색)를 가운데 정렬로 그린다.
//
// 동작
//   · 서버(ItemCleanup_Server_v1.js)가 'cleanup:banner' 패킷을 보낸다.
//       { kind: 'countdown' | 'done' | 'error', sec: 남은 초, title: 제목, sub: 부제 }
//   · countdown — 받은 순간부터 sec 초가 지나면 사라진다. 남은 초는 매 프레임 계산해서
//       제목이 '청소 5초 전' → '4초 전' → … → '1초 전' 으로 자연스럽게 줄어든다.
//       (서버는 30 · 10 · 5 · 3 · 2 · 1초에 보내므로 30초와 10초 사이도 스스로 센다)
//   · done — '청소 완료' + 정리 결과 부제. 4.5초 보여 주고 마지막 0.6초 동안 부드럽게 사라진다.
//   · error — '청소 오류' + 안내. 5초 보여 주고 같은 방식으로 사라진다.
//   · 처음 나타날 때 0.18초 알파 페이드 인. 이미 배너가 떠 있을 때 새 패킷이 오면 깜빡임 없이 내용만 바뀐다.
//   · 소리는 서버가 10 · 5 · 3 · 2 · 1초에만 playNotifySound 로 보낸다 (이 파일은 소리를 내지 않는다).
//   · F1(숨은 HUD) · 타이틀 화면(mc.player 없음)에서는 그리지 않는다.
//
// 그리기
//   · RenderGuiEvent$Post — 모든 바닐라 HUD(핫바 · 체력 · 경험치 · 배고픔)가 끝난 뒤.
//   · y = 화면 높이 - 88 (배치 상수는 startup_scripts/ItemCleanup_Shared_v1.js 의 LAYOUT).
//     배너 높이 32 → 화면 아래에서 88 ~ 56px 띠. 핫바(바닥 22px) · 체력 줄(~39px)과 겹치지 않는다.
//   · 부제가 화면 폭보다 길면 가운데를 기준으로 좌우를 살짝 줄여(scale) 넘치지 않게 한다.
//   · g.fill 은 끝점 좌표 → fillRect(g,x,y,w,h,col) 로 통일. drawString 은 시그니처를 명시한다(6인자).

(function () {
  'use strict'

  var TAG = '[청소UI] '
  var CH_BANNER = 'cleanup:banner'   // startup_scripts/ItemCleanup_Shared_v1.js 의 CHANNEL 과 같은 값
  var SH = (typeof global !== 'undefined' && global.ItemCleanupShared) ? global.ItemCleanupShared : null

  // ── 기본값 (Shared 가 없을 때를 위한 폴백 · Shared 값이 있으면 아래에서 덮어쓴다) ──
  var COL_BG = (0x88000000 | 0)
  var COL_TITLE_WARN = (0xFF7FE3FF | 0)
  var COL_TITLE_DONE = (0xFF7DF2B0 | 0)
  var COL_TITLE_ERR = (0xFFFF8080 | 0)
  var COL_SUB = (0xFFF4F8FC | 0)
  var MARGIN_X = 4
  var BANNER_H = 32
  var TOP_FROM_BOTTOM = 88
  var TITLE_DY = 5
  var SUB_DY = 18
  var PAD_X = 8
  var FADE_IN_MS = 180
  var DONE_SHOW_MS = 4500
  var FADE_OUT_MS = 600
  var ERROR_SHOW_MS = 5000
  var SUB_FALLBACK = '바닥 아이템이 사라집니다 (방금 떨어진 아이템 · 귀중품 · 강화 장비 · Create 기계 위 제외)'

  if (SH) {
    try {
      if (SH.COLORS) {
        if (SH.COLORS.bg !== undefined) COL_BG = SH.COLORS.bg | 0
        if (SH.COLORS.titleWarn !== undefined) COL_TITLE_WARN = SH.COLORS.titleWarn | 0
        if (SH.COLORS.titleDone !== undefined) COL_TITLE_DONE = SH.COLORS.titleDone | 0
        if (SH.COLORS.titleError !== undefined) COL_TITLE_ERR = SH.COLORS.titleError | 0
        if (SH.COLORS.sub !== undefined) COL_SUB = SH.COLORS.sub | 0
      }
      if (SH.LAYOUT) {
        if (SH.LAYOUT.MARGIN_X !== undefined) MARGIN_X = Number(SH.LAYOUT.MARGIN_X) || 0
        if (SH.LAYOUT.HEIGHT !== undefined) BANNER_H = Number(SH.LAYOUT.HEIGHT) || BANNER_H
        if (SH.LAYOUT.TOP_FROM_BOTTOM !== undefined) TOP_FROM_BOTTOM = Number(SH.LAYOUT.TOP_FROM_BOTTOM) || TOP_FROM_BOTTOM
        if (SH.LAYOUT.TITLE_DY !== undefined) TITLE_DY = Number(SH.LAYOUT.TITLE_DY) || 0
        if (SH.LAYOUT.SUB_DY !== undefined) SUB_DY = Number(SH.LAYOUT.SUB_DY) || 0
        if (SH.LAYOUT.PAD_X !== undefined) PAD_X = Number(SH.LAYOUT.PAD_X) || 0
      }
      if (SH.TIMING) {
        if (SH.TIMING.FADE_IN_MS !== undefined) FADE_IN_MS = Number(SH.TIMING.FADE_IN_MS) || 0
        if (SH.TIMING.DONE_SHOW_MS !== undefined) DONE_SHOW_MS = Number(SH.TIMING.DONE_SHOW_MS) || DONE_SHOW_MS
        if (SH.TIMING.FADE_OUT_MS !== undefined) FADE_OUT_MS = Number(SH.TIMING.FADE_OUT_MS) || 0
        if (SH.TIMING.ERROR_SHOW_MS !== undefined) ERROR_SHOW_MS = Number(SH.TIMING.ERROR_SHOW_MS) || ERROR_SHOW_MS
      }
    } catch (eS) { /* 폴백 값 유지 */ }
  }

  var mc = null
  try { mc = Java.loadClass('net.minecraft.client.Minecraft').getInstance() } catch (eMc) { mc = null }

  // ══════════════════════════════════════════════
  // 공용 문구 (Shared 우선)
  // ══════════════════════════════════════════════
  function countdownTitle(sec) {
    if (SH && typeof SH.countdownTitle === 'function') { try { return String(SH.countdownTitle(sec)) } catch (e1) {} }
    return '청소 ' + sec + '초 전'
  }
  function countdownSub() {
    if (SH && typeof SH.countdownSub === 'function') { try { return String(SH.countdownSub()) } catch (e1) {} }
    return SUB_FALLBACK
  }
  function doneTitle() {
    if (SH && typeof SH.doneTitle === 'function') { try { return String(SH.doneTitle()) } catch (e1) {} }
    return '청소 완료'
  }
  function errorTitle() {
    if (SH && typeof SH.errorTitle === 'function') { try { return String(SH.errorTitle()) } catch (e1) {} }
    return '청소 오류'
  }
  function errorSub() {
    if (SH && typeof SH.errorSub === 'function') { try { return String(SH.errorSub()) } catch (e1) {} }
    return '정리 중 오류가 났습니다. 서버 로그를 확인해 주세요.'
  }
  function doneSubFallback() { return '정리할 바닥 아이템이 없습니다.' }

  // ══════════════════════════════════════════════
  // 로그 · 안전 실행
  // ══════════════════════════════════════════════
  var logged = {}
  function logOnce(what, err) {
    var k = what + ':' + String(err)
    if (logged[k]) return
    logged[k] = true
    var stack = ''
    try { if (err && err.stack) stack = ' @ ' + String(err.stack) } catch (e3) {}
    try { console.error(TAG + what + ': ' + err + stack) } catch (e4) {}
  }
  function safe(label, fn) {
    try { return fn() } catch (e) { logOnce(label, e) }
    return undefined
  }

  // ══════════════════════════════════════════════
  // 패킷 읽기 도우미 — CompoundTag(Java) · 일반 객체(목) 둘 다
  // ══════════════════════════════════════════════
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

  // ══════════════════════════════════════════════
  // 배너 상태
  //   banner = { kind, sec, title, sub, startAt, deadline, hideAt }
  // ══════════════════════════════════════════════
  var banner = null

  function onPacket(event) {
    var d = null
    try { d = event ? event.data : null } catch (eD) { d = null }
    if (!d) return
    var kind = dStr(d, 'kind', 'countdown')
    var now = Date.now()
    var prev = banner
    // 이미 배너가 떠 있으면 이어서 바뀌게(페이드 인 다시 안 함) — 없을 때만 페이드 인
    var startAt = (prev && FADE_IN_MS > 0) ? (now - FADE_IN_MS) : now
    if (kind === 'countdown') {
      var sec = Math.floor(dNum(d, 'sec', 0))
      if (!(sec > 0)) return
      if (sec > 600) sec = 600
      var title = dStr(d, 'title', '')
      var sub = dStr(d, 'sub', '')
      banner = {
        kind: 'countdown',
        sec: sec,
        title: title || countdownTitle(sec),
        sub: sub || countdownSub(),
        startAt: startAt,
        deadline: now + sec * 1000,
        hideAt: 0
      }
      return
    }
    if (kind === 'done') {
      banner = {
        kind: 'done',
        sec: 0,
        title: dStr(d, 'title', '') || doneTitle(),
        sub: dStr(d, 'sub', '') || doneSubFallback(),
        startAt: startAt,
        deadline: 0,
        hideAt: now + DONE_SHOW_MS
      }
      return
    }
    if (kind === 'error') {
      banner = {
        kind: 'error',
        sec: 0,
        title: dStr(d, 'title', '') || errorTitle(),
        sub: dStr(d, 'sub', '') || errorSub(),
        startAt: startAt,
        deadline: 0,
        hideAt: now + ERROR_SHOW_MS
      }
      return
    }
    if (kind === 'clear' || kind === 'hide') banner = null
  }

  // 지금 그려야 할 모습 — 없으면 null (만료된 배너는 여기서 지운다)
  function viewAt(now) {
    if (!banner) return null
    var b = banner
    if (b.kind === 'countdown') {
      var leftMs = b.deadline - now
      if (leftMs <= 0) { banner = null; return null }
      var rem = Math.ceil(leftMs / 1000)
      if (rem < 1) rem = 1
      var aIn = 1
      if (FADE_IN_MS > 0) {
        aIn = (now - b.startAt) / FADE_IN_MS
        if (aIn < 0) aIn = 0
        if (aIn > 1) aIn = 1
      }
      return { kind: 'countdown', sec: rem, title: countdownTitle(rem), sub: b.sub, alpha: aIn }
    }
    var left = b.hideAt - now
    if (left <= 0) { banner = null; return null }
    var a = 1
    if (FADE_OUT_MS > 0 && left < FADE_OUT_MS) a = left / FADE_OUT_MS
    if (FADE_IN_MS > 0) {
      var aIn2 = (now - b.startAt) / FADE_IN_MS
      if (aIn2 < 1) {
        if (aIn2 < 0) aIn2 = 0
        if (aIn2 < a) a = aIn2
      }
    }
    if (a < 0) a = 0
    if (a > 1) a = 1
    return { kind: b.kind, sec: 0, title: b.title, sub: b.sub, alpha: a }
  }

  // ══════════════════════════════════════════════
  // 그리기 기본 (Chat_Client_v1 과 같은 방식)
  // ══════════════════════════════════════════════
  function fillRect(g, x, y, w, h, col) {
    if (!(w > 0) || !(h > 0)) return
    try { g.fill(Math.round(x), Math.round(y), Math.round(x + w), Math.round(y + h), col | 0) } catch (e) {}
  }

  var DRAW_STR_SIG = 'drawString(net.minecraft.client.gui.Font,java.lang.String,int,int,int,boolean)'
  var DRAW_COMP_SIG = 'drawString(net.minecraft.client.gui.Font,net.minecraft.network.chat.Component,int,int,int,boolean)'

  function componentOf(s, bold) {
    var t = null
    try { t = Text.of(String(s === undefined || s === null ? '' : s)) } catch (e0) { return null }
    if (bold) {
      try { t = t.bold() } catch (e1) {}
    }
    return t
  }

  function drawTxt(g, font, s, x, y, col, shadow, bold) {
    var str = String(s === undefined || s === null ? '' : s)
    if (!str) return
    var x0 = Math.round(x)
    var y0 = Math.round(y)
    var c = col | 0
    var sh = !!shadow
    if (bold) {
      try {
        var comp = componentOf(str, true)
        if (comp && typeof g[DRAW_COMP_SIG] === 'function') {
          g[DRAW_COMP_SIG](font, comp, x0, y0, c, sh)
          return
        }
      } catch (e1) {}
    }
    try {
      if (typeof g[DRAW_STR_SIG] === 'function') {
        g[DRAW_STR_SIG](font, str, x0, y0, c, sh)
        if (bold) g[DRAW_STR_SIG](font, str, x0 + 1, y0, c, false)
        return
      }
    } catch (e2) {}
    try {
      g.drawString(font, str, x0, y0, c, sh)
      if (bold) g.drawString(font, str, x0 + 1, y0, c, false)
    } catch (e3) {}
  }

  function tw(font, s, bold) {
    var str = String(s === undefined || s === null ? '' : s)
    if (!str) return 0
    if (bold) {
      try {
        var comp = componentOf(str, true)
        if (comp) {
          var wc = Number(font.width(comp))
          if (isFinite(wc) && wc > 0) return wc
        }
      } catch (e1) {}
    }
    try {
      var w = Number(font.width(str))
      if (isFinite(w) && w > 0) return w
    } catch (e2) {}
    return str.length * 6
  }

  // 가운데 정렬 — maxW 보다 길면 가운데를 기준으로 글자만 좌우로 줄여(precision) 배너 안에 넣는다
  function drawCentered(g, font, text, cx, y, col, shadow, bold, maxW) {
    var str = String(text === undefined || text === null ? '' : text)
    if (!str) return
    var w = tw(font, str, bold)
    if (!(w > 0)) return
    if (maxW > 0 && w > maxW) {
      var sc = maxW / w
      if (sc < 0.35) sc = 0.35
      var pose = null
      var pushed = false
      try {
        pose = g.pose()
        pose.pushPose()
        pushed = true
        pose.translate(cx, y, 0)
        pose.scale(sc, sc, 1)
        drawTxt(g, font, str, -w / 2, 0, col, shadow, bold)
        return
      } catch (e1) {
        // 확대 실패 → 아래에서 원래 크기로 그린다
      } finally {
        if (pushed) { try { pose.popPose() } catch (e2) {} }
      }
    }
    drawTxt(g, font, str, Math.round(cx - w / 2), y, col, shadow, bold)
  }

  // 알파 배율 — 0x88 배경 · 글자색을 한꺼번에 페이드
  function fadeColor(c, a) {
    if (a >= 1) return c | 0
    if (a <= 0) return 0
    var al = Math.floor(((c >>> 24) & 0xFF) * a + 0.5)
    if (al < 0) al = 0
    if (al > 255) al = 255
    return (((al << 24) | (c & 0x00FFFFFF)) | 0)
  }

  // ══════════════════════════════════════════════
  // 화면 · 이벤트
  // ══════════════════════════════════════════════
  function evGui(e) {
    try { if (e && e.getGuiGraphics) return e.getGuiGraphics() } catch (x) {}
    try { if (e && e.guiGraphics) return e.guiGraphics } catch (x2) {}
    return null
  }

  function screenSize() {
    var sw = 0
    var sh = 0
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
    var x = MARGIN_X
    var w = Math.round(sw - MARGIN_X * 2)
    if (w < 40) { x = 0; w = Math.round(sw) }
    if (!(w > 0)) return
    var y = Math.round(sh - TOP_FROM_BOTTOM)
    fillRect(g, x, y, w, BANNER_H, fadeColor(COL_BG, a))
    var cx = sw / 2
    var titleCol = COL_TITLE_WARN
    if (view.kind === 'done') titleCol = COL_TITLE_DONE
    else if (view.kind === 'error') titleCol = COL_TITLE_ERR
    var maxW = w - PAD_X * 2
    if (maxW < 20) maxW = w
    drawCentered(g, font, view.title, cx, y + TITLE_DY, fadeColor(titleCol, a), true, true, maxW)
    if (view.sub) drawCentered(g, font, view.sub, cx, y + SUB_DY, fadeColor(COL_SUB, a), true, false, maxW)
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
  NetworkEvents.dataReceived(CH_BANNER, function (event) {
    safe('packet', function () { onPacket(event) })
  })

  // HUD 렌더 — 모든 바닐라 HUD 뒤(Post)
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
      try { console.error(TAG + 'RenderGuiEvent$Post 등록 실패: ' + e2) } catch (e3) {}
    }
  }
})()
