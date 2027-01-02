// kubejs/client_scripts/ItemCleanup_Client_v1.js
// 🧹 바닥 청소 배너 UI (클라이언트 전용)
//
// 형락님 요청(2026-12-20): 청소 알림을 채팅창 대신 "핫바 위 반투명 가로 배너"로.
//   화면 아래(핫바 바로 위)에 어두운 반투명 띠(0x88000000)를 글자 길이에 딱 맞춰 가운데로 깔고
//   1줄 제목(시안 — '청소 5초 전', 완료 시 연두/민트 '청소 완료') · 2줄 부제(흰색)를 가운데 정렬로 그린다.
//
//   형락님 피드백(2026-12-20) 반영:
//     · 글씨 두 겹 겹침 제거 — 굵게(bold)를 위해 같은 글자를 1px 옆에 한 번 더 그리던 것을 뺀다.
//       제목 · 부제 모두 bold 없이 그림자 없이 한 겹(drawString 1회)으로만 그린다.
//     · 좌우로 너무 길던 바 → max(제목폭, 부제폭) + 좌우 여백 으로 글자에 맞춘 컴팩트 배경.
//     · 글씨 크기 축소 — 제목 0.88배 · 부제 0.75배, 배너 높이도 26으로 슬림하게.
//     · 표시 타이밍 — 30 · 20 · 10초 전은 1회만(2.5초 후 사라짐), 5 · 4 · 3 · 2 · 1초는 1초씩 이어서.
//
// 동작
//   · 서버(ItemCleanup_Server_v1.js)가 'cleanup:banner' 패킷을 보낸다.
//       { kind: 'countdown' | 'done' | 'error', sec: 남은 초, title: 제목, sub: 부제, holdMs: 표시 시간 }
//   · countdown — 받은 제목을 그대로 holdMs 동안 보여 주고 사라진다. 남은 초를 스스로 세지 않는다.
//       · 30 · 20 · 10초 예고 : holdMs 2500 — '청소 30초 전' 을 2.5초 보여 주고 숨김(마지막 0.3초 페이드 아웃)
//       · 5 · 4 · 3 · 2 · 1초 : holdMs 1000 — 매초 새 패킷이 이어 받아 '청소 5초 전' → '4초 전' → … → '1초 전'
//         (이미 배너가 떠 있으면 페이드 인을 다시 하지 않아 깜빡임 없이 내용만 바뀐다)
//   · done — '청소 완료' + 정리 결과 부제. 3초 보여 주고 마지막 0.3초 동안 부드럽게 사라진다.
//   · error — '청소 오류' + 안내. 5초 보여 주고 같은 방식으로 사라진다.
//   · 처음 나타날 때 0.15초 알파 페이드 인.
//   · 소리는 서버가 30 · 5 · 4 · 3 · 2 · 1초에만 playNotifySound 로 보낸다 (30·5·4·3·2초 1.0 · 1초 1.5 · 이 파일은 소리를 내지 않는다).
//   · F1(숨은 HUD) · 타이틀 화면(mc.player 없음)에서는 그리지 않는다.
//
// 그리기
//   · RenderGuiEvent$Post — 모든 바닐라 HUD(핫바 · 체력 · 경험치 · 배고픔)가 끝난 뒤.
//   · y = 화면 높이 - 82 · 높이 26 (배치 상수는 startup_scripts/ItemCleanup_Shared_v1.js 의 LAYOUT).
//     배너 아래 끝은 화면 아래에서 56px — 핫바(바닥 22px) · 체력 줄(~39px)과 겹치지 않는다.
//   · 배경 폭 = ceil(max(제목폭 × 0.88, 부제폭 × 0.75)) + 좌우 PAD_X(10) × 2, 화면 중앙 정렬.
//     화면보다 넓으면 좌우 MARGIN_X 만 남기고, 글자를 가운데 기준으로 더 줄여(scale) 배너 안에 넣는다.
//   · g.fill 은 끝점 좌표 → fillRect(g,x,y,w,h,col) 로 통일. drawString 은 시그니처를 명시한다(6인자).

(function () {
  'use strict'

  var TAG = '[청소UI] '
  var CH_BANNER = 'cleanup:banner'   // startup_scripts/ItemCleanup_Shared_v1.js 의 CHANNEL 과 같은 값
  var SH = (typeof global !== 'undefined' && global.ItemCleanupShared) ? global.ItemCleanupShared : null
  // HUD 편집 모드 공통 모듈(2026-12-30) — 없으면 100% 기존 동작
  var HudEditApi = (typeof global !== 'undefined' && global && global.HudEdit) ? global.HudEdit : null

  // ── 기본값 (Shared 가 없을 때를 위한 폴백 · Shared 값이 있으면 아래에서 덮어쓴다) ──
  var COL_BG = (0x88000000 | 0)
  var COL_TITLE_WARN = (0xFF7FE3FF | 0)
  var COL_TITLE_DONE = (0xFF7DF2B0 | 0)
  var COL_TITLE_ERR = (0xFFFF8080 | 0)
  var COL_SUB = (0xFFF4F8FC | 0)
  var MARGIN_X = 4
  var BANNER_H = 26
  var TOP_FROM_BOTTOM = 82
  var TITLE_DY = 4
  var SUB_DY = 14
  var PAD_X = 10
  var TITLE_SCALE = 0.88
  var SUB_SCALE = 0.75
  var FADE_IN_MS = 150
  var PREVIEW_SHOW_MS = 2500
  var STEP_SHOW_MS = 1000
  var DONE_SHOW_MS = 3000
  var FADE_OUT_MS = 300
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
        if (SH.LAYOUT.TITLE_SCALE !== undefined) { var ts = Number(SH.LAYOUT.TITLE_SCALE); if (ts > 0) TITLE_SCALE = ts }
        if (SH.LAYOUT.SUB_SCALE !== undefined) { var ss = Number(SH.LAYOUT.SUB_SCALE); if (ss > 0) SUB_SCALE = ss }
      }
      if (SH.TIMING) {
        if (SH.TIMING.FADE_IN_MS !== undefined) FADE_IN_MS = Number(SH.TIMING.FADE_IN_MS) || 0
        if (SH.TIMING.PREVIEW_SHOW_MS !== undefined) { var pm = Number(SH.TIMING.PREVIEW_SHOW_MS); if (pm > 0) PREVIEW_SHOW_MS = pm }
        if (SH.TIMING.STEP_SHOW_MS !== undefined) { var sm = Number(SH.TIMING.STEP_SHOW_MS); if (sm > 0) STEP_SHOW_MS = sm }
        if (SH.TIMING.DONE_SHOW_MS !== undefined) DONE_SHOW_MS = Number(SH.TIMING.DONE_SHOW_MS) || DONE_SHOW_MS
        if (SH.TIMING.FADE_OUT_MS !== undefined) FADE_OUT_MS = Number(SH.TIMING.FADE_OUT_MS) || 0
        if (SH.TIMING.ERROR_SHOW_MS !== undefined) ERROR_SHOW_MS = Number(SH.TIMING.ERROR_SHOW_MS) || ERROR_SHOW_MS
      }
    } catch (eS) { /* 폴백 값 유지 */ }
  }

  var mc = null
  try { mc = Java.loadClass('net.minecraft.client.Minecraft').getInstance() } catch (eMc) { mc = null }
  var ChatScreenCls = null
  try { ChatScreenCls = Java.loadClass('net.minecraft.client.gui.screens.ChatScreen') } catch (eCs) { ChatScreenCls = null }

  // 채팅창이 열려 있으면 배너를 화면 맨 위 가운데로 옮긴다 (2027-01-02)
  //   채팅 패널은 왼쪽 아래(위 끝 최소 y=38)를 쓰므로 맨 위 y=4~30 띠는 항상 비어 있다.
  //   예전에는 아래 가운데(y=sh-82)에 있어 채팅 로그 줄과 겹쳐 채팅 글자에 가려졌다.
  var TOP_Y_WHEN_CHAT = 4
  function chatScreenOpen() {
    try {
      var s = mc ? mc.screen : null
      if (!s) return false
      if (ChatScreenCls) { try { return s instanceof ChatScreenCls } catch (eI) {} }
      return String(s).indexOf('ChatScreen') >= 0
    } catch (e) { return false }
  }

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
  var lastStartAt = 0   // 방금 사라진 배너의 시작 시각 (1초 스텝이 프레임 경계에서 먼저 끝난 뒤 패킷을 받을 때 깜빡임 방지)
  var lastEndAt = 0

  function onPacket(event) {
    var d = null
    try { d = event ? event.data : null } catch (eD) { d = null }
    if (!d) return
    var kind = dStr(d, 'kind', 'countdown')
    var now = Date.now()
    var prev = banner
    // 이미 배너가 떠 있으면 이어서 바뀌게(페이드 인 다시 안 함) — 없을 때만 페이드 인
    var startAt = (prev && FADE_IN_MS > 0) ? (now - FADE_IN_MS) : now
    // 바로 직전까지 떠 있던 배너가 프레임 경계에서 먼저 끝났다면 그 흐름을 이어 받는다
    if (!prev && lastEndAt > 0 && now >= lastEndAt && (now - lastEndAt) <= 250) startAt = lastStartAt
    if (kind === 'countdown') {
      var sec = Math.floor(dNum(d, 'sec', 0))
      if (!(sec > 0)) return
      if (sec > 600) sec = 600
      var title = dStr(d, 'title', '')
      var sub = dStr(d, 'sub', '')
      // holdMs — 이 배너를 보여 줄 시간. 30·20·10초 예고는 2500, 5·4·3·2·1초는 1000.
      // 패킷에 없으면 남은 초로 추정한다(10초 이상 = 예고 2.5초, 그 미만 = 1초 스텝).
      var holdMs = dNum(d, 'holdMs', 0)
      if (!(holdMs > 0)) holdMs = (sec >= 10) ? PREVIEW_SHOW_MS : STEP_SHOW_MS
      if (holdMs > 60000) holdMs = 60000
      banner = {
        kind: 'countdown',
        sec: sec,
        title: title || countdownTitle(sec),
        sub: sub || countdownSub(),
        startAt: startAt,
        holdMs: holdMs,
        deadline: now + holdMs,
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
    if (kind === 'clear' || kind === 'hide') { banner = null; lastEndAt = 0 }
  }

  // 지금 그려야 할 모습 — 없으면 null (만료된 배너는 여기서 지운다)
  //   제목은 받은 패킷 그대로 보여 준다(스스로 세지 않음).
  //   페이드 아웃은 예고(holdMs ≥ PREVIEW_SHOW_MS) · 완료 · 오류에만 적용하고,
  //   1초씩 이어지는 카운트다운 스텝은 다음 패킷이 이어 받으므로 페이드 아웃 없이 끝난다.
  function viewAt(now) {
    if (!banner) return null
    var b = banner
    var endAt = (b.kind === 'countdown') ? b.deadline : b.hideAt
    var left = endAt - now
    if (left <= 0) {
      lastStartAt = b.startAt
      lastEndAt = endAt
      banner = null
      return null
    }
    var a = 1
    var fadeOut = (b.kind !== 'countdown') || (Number(b.holdMs) >= PREVIEW_SHOW_MS)
    if (fadeOut && FADE_OUT_MS > 0 && left < FADE_OUT_MS) a = left / FADE_OUT_MS
    if (FADE_IN_MS > 0) {
      var aIn = (now - b.startAt) / FADE_IN_MS
      if (aIn < 1) {
        if (aIn < 0) aIn = 0
        if (aIn < a) a = aIn
      }
    }
    if (a < 0) a = 0
    if (a > 1) a = 1
    return { kind: b.kind, sec: b.sec, title: b.title, sub: b.sub, alpha: a }
  }

  // ══════════════════════════════════════════════
  // 그리기 기본 (Chat_Client_v1 과 같은 방식)
  // ══════════════════════════════════════════════
  function fillRect(g, x, y, w, h, col) {
    if (!(w > 0) || !(h > 0)) return
    try { g.fill(Math.round(x), Math.round(y), Math.round(x + w), Math.round(y + h), col | 0) } catch (e) {}
  }

  var DRAW_STR_SIG = 'drawString(net.minecraft.client.gui.Font,java.lang.String,int,int,int,boolean)'

  // 한 겹 텍스트 — 굵게(bold) 덧그리기 · 그림자 없이 drawString 한 번만 호출한다.
  // (메이플체에서 굵게 처리를 위해 같은 글자를 1px 옆에 한 번 더 그리던 것이 두 겹으로 보이던 원인)
  function drawTxt(g, font, s, x, y, col) {
    var str = String(s === undefined || s === null ? '' : s)
    if (!str) return
    var x0 = Math.round(x)
    var y0 = Math.round(y)
    var c = col | 0
    try {
      if (typeof g[DRAW_STR_SIG] === 'function') {
        g[DRAW_STR_SIG](font, str, x0, y0, c, false)
        return
      }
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

  // 가운데 정렬 + 글자 배율(scale) — maxW 보다 길면 가운데를 기준으로 배율을 더 줄여 배너 안에 넣는다
  function drawScaledCentered(g, font, text, cx, y, col, scale, maxW) {
    var str = String(text === undefined || text === null ? '' : text)
    if (!str) return
    var w = tw(font, str)
    if (!(w > 0)) return
    var sc = Number(scale)
    if (!(sc > 0)) sc = 1
    if (maxW > 0 && w * sc > maxW) sc = maxW / w
    if (sc < 0.35) sc = 0.35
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
      // 포즈를 못 쓰면 원래 크기로라도 그린다
      if (pushed) { try { pose.popPose() } catch (e2) {}; pushed = false }
      drawTxt(g, font, str, Math.round(cx - w / 2), y, col)
    } finally {
      if (pushed) { try { pose.popPose() } catch (e3) {} }
    }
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
    // 배경 폭 — max(제목폭 × TITLE_SCALE, 부제폭 × SUB_SCALE) + 좌우 PAD_X, 글자에 딱 맞춘 컴팩트 띠
    var titleW = tw(font, view.title) * TITLE_SCALE
    var subW = view.sub ? tw(font, view.sub) * SUB_SCALE : 0
    var contentW = Math.max(titleW, subW)
    var w = Math.ceil(contentW) + PAD_X * 2
    var maxTotal = Math.round(sw - MARGIN_X * 2)
    if (maxTotal < 20) maxTotal = Math.round(sw)
    if (w > maxTotal) w = maxTotal
    if (w < 20) w = 20
    var x = Math.round((sw - w) / 2)
    var y = chatScreenOpen() ? Math.round(TOP_Y_WHEN_CHAT) : Math.round(sh - TOP_FROM_BOTTOM)
    // HUD 편집(2026-12-30) — 숨김·오프셋·배율. 기본값이면 pose 변환 없음(0px 동일)
    var heOff = null
    if (HudEditApi && typeof HudEditApi.getOffset === 'function') {
      heOff = HudEditApi.getOffset('cleanup_banner', sw, sh)
      if (heOff && heOff.hidden) return
    }
    var hePose = false
    if (heOff && heOff.active && HudEditApi && typeof HudEditApi.beginPose === 'function') {
      hePose = !!HudEditApi.beginPose(g, 'cleanup_banner', x, y, w, BANNER_H)
    }
    try {
      fillRect(g, x, y, w, BANNER_H, fadeColor(COL_BG, a))
      var cx = sw / 2
      var titleCol = COL_TITLE_WARN
      if (view.kind === 'done') titleCol = COL_TITLE_DONE
      else if (view.kind === 'error') titleCol = COL_TITLE_ERR
      var maxTextW = w - PAD_X * 2
      if (maxTextW < 20) maxTextW = w
      drawScaledCentered(g, font, view.title, cx, y + TITLE_DY, fadeColor(titleCol, a), TITLE_SCALE, maxTextW)
      if (view.sub) drawScaledCentered(g, font, view.sub, cx, y + SUB_DY, fadeColor(COL_SUB, a), SUB_SCALE, maxTextW)
    } finally {
      if (hePose && HudEditApi && typeof HudEditApi.endPose === 'function') { try { HudEditApi.endPose(g) } catch (eHeP) {} }
    }
  }

  function onHud(event) {
    if (!banner) return
    if (!mc) return
    // 메뉴 › '청소 배너' 설정이 꺼져 있으면 그리지 않는다 (Menu_Client 가 config 에서 채운 MenuCore.cfg)
    try {
      var menuCore = global.MenuCore
      if (menuCore && typeof menuCore.cfgInt === 'function' && menuCore.cfgInt('cleanupBanner') === 0) return
    } catch (eMenu) {}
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

  // HUD 편집 등록(2026-12-30) — 기본 자리: 화면 아래에서 82px 위 · 높이 26 · 폭은 배너 글자에 맞춤(없으면 220)
  try {
    if (HudEditApi && typeof HudEditApi.register === 'function') {
      HudEditApi.register('cleanup_banner', {
        label: '청소 알림 배너',
        bounds: function (sw, sh) {
          var w = 220
          try {
            if (banner && mc && mc.font) {
              var titleW = tw(mc.font, banner.title) * TITLE_SCALE
              var subW = banner.sub ? tw(mc.font, banner.sub) * SUB_SCALE : 0
              w = Math.ceil(Math.max(titleW, subW)) + PAD_X * 2
              var mx = Math.round(sw - MARGIN_X * 2)
              if (mx < 20) mx = Math.round(sw)
              if (w > mx) w = mx
              if (w < 20) w = 20
            }
          } catch (eB) { w = 220 }
          return { x: Math.round((sw - w) / 2), y: Math.round(sh - TOP_FROM_BOTTOM), w: w, h: BANNER_H }
        }
      })
    }
  } catch (eHeReg) {}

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
