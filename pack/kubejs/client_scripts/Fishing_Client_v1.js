// kubejs/client_scripts/Fishing_Client_v1.js
// 🎣 커스텀 낚시 클라이언트 — 타이밍 텐션 미니게임 오버레이 · 물고기 툴팁 (v1 · 2026-12-22)
//
// ── 미니게임 (단축키 추가 없이 기존 조작만!) ──────────────────────
//   · 서버가 'fishing:minigame_start' → 'fishing:minigame_round' 패킷을 보내면
//     화면 하단 중앙(핫바 위)에 다크 베이지 & 올리브 + 물빛 테마의 컴팩트 가로 바가 열린다.
//   · 막대 위지 물고기 마커가 좌우로 헤엄치고, 초록 성공 구간 안에 금빛 완벽 구간이 있다.
//     우클릭 · 좌클릭 · Space(기존 조작) 중 아무거나 한 번 탭하면 서버에 {sid, round} 를 보낸다.
//     → 판정(성공/완벽/실패·크기·무게·가격)은 전부 서버가 패킷 도착 시각으로 계산한다.
//   · 미니게임 중에는 InteractionKeyMappingTriggered 를 취소해 낚싯대를 다시 던지거나 블록을 캐지 못하게 막는다.
//   · 채팅/인벤토리 등 화면(Screen)이 열리면 fishing:minigame_cancel 을 보내 세션을 안전 종료한다.
//   · 라운드마다 서버가 다음 구간을 보내므로 클라이언트가 미래 구간을 미리 알 수 없다.
//
// ── 툴팁 ─────────────────────────────────────────────────────────
//   · ItemTooltipEvent 에서 kubejs:fish_* 아이템의 custom_data(크기·무게·판정·가격·기록 배지)를 읽어
//     등급 · 크기(cm) · 무게(kg) · 판정(대어/월척) · 예상 판매가 · 최고 기록 배지 · 서식 힌트를 붙인다.
//   · DataComponents 를 못 읽는 환경이면 componentString 문자열을 파싱하는 폴백을 쓴다.
//
//   Rhino 규칙: var 만 · 화살표 함수/템플릿 금지 · 8자리 색은 |0 · drawString 시그니처 명시 · global 새 키 대입 금지.
(function () {
  var F = (typeof global !== 'undefined' && global) ? global.FishingCore : null
  var TAG = '[낚시UI] '
  if (!F) {
    try { console.error(TAG + 'Fishing_Shared_v1.js 가 없어 커스텀 낚시 UI를 켜지 못했습니다.') } catch (e0) {}
    return
  }
  var mc = null
  try { mc = Java.loadClass('net.minecraft.client.Minecraft').getInstance() } catch (eMc) { mc = null }
  if (!mc) {
    try { console.error(TAG + 'Minecraft 인스턴스를 얻지 못했습니다.') } catch (e1) {}
    return
  }

  var CH_START = 'fishing:minigame_start'
  var CH_ROUND = 'fishing:minigame_round'
  var CH_FEEDBACK = 'fishing:minigame_feedback'
  var CH_RESULT = 'fishing:minigame_result'
  var CH_TAP = 'fishing:minigame_tap'
  var CH_CANCEL = 'fishing:minigame_cancel'

  var errOnce = {}
  function logOnce(key, err) {
    if (errOnce[key]) return
    errOnce[key] = true
    try { console.error(TAG + key + ': ' + err) } catch (e0) {}
  }
  function safe(label, fn) {
    try { return fn() } catch (e) { logOnce(label, e); return undefined }
  }

  // ── 색 팔레트 (다크 베이지 & 올리브 + 물빛) ───────────────────────
  var C = {
    bg: (0xF21C1914 | 0),
    bgHi: (0xE62A2720 | 0),
    shadow: (0x88000000 | 0),
    border: (0xFF8E9A5B | 0),
    borderHi: (0xFFDDE3A6 | 0),
    borderDk: (0xFF4E5632 | 0),
    ink: (0xFF14110E | 0),
    cream: (0xFFF4F1EA | 0),
    creamDim: (0xFFC9C2B2 | 0),
    grey: (0xFFA8A294 | 0),
    greyDk: (0xFF6E685E | 0),
    gold: (0xFFF2C94C | 0),
    goldHi: (0xFFFFE58A | 0),
    green: (0xFF35C97A | 0),
    greenHi: (0xFF8CF0B4 | 0),
    red: (0xFFE5484D | 0),
    redHi: (0xFFFF9A8A | 0),
    water: (0xFF3FA9B8 | 0),
    waterHi: (0xFF9CE8F0 | 0),
    waterDk: (0xFF1F5C66 | 0),
    track: (0xFF12161F | 0),
    zone: (0xCC2E9E62 | 0),
    zoneEdge: (0xFF7DF2B0 | 0),
    perfect: (0xE6F2C94C | 0),
    perfectEdge: (0xFFFFF2B0 | 0),
    tick: (0x66A8A294 | 0),
    common: (0xFFF4F1EA | 0),
    uncommon: (0xFF8CE99A | 0),
    rare: (0xFF74D6F2 | 0),
    legendary: (0xFFFFD257 | 0),
    mythic: (0xFFF2A6FF | 0)
  }
  function gradeColor(id) {
    if (id === 'uncommon') return C.uncommon
    if (id === 'rare') return C.rare
    if (id === 'legendary') return C.legendary
    if (id === 'mythic') return C.mythic
    return C.common
  }

  // ── 패킷 읽기 ──────────────────────────────────────────────────
  function dStr(d, key, defVal) {
    if (!d) return defVal === undefined ? '' : defVal
    try { if (typeof d.getString === 'function') { var s = String(d.getString(key) || ''); if (s) return s } } catch (e1) {}
    try {
      var raw = d[key]
      if (raw !== undefined && raw !== null) {
        var r = String(raw)
        if (r.length >= 2 && r.charAt(0) === '"' && r.charAt(r.length - 1) === '"') r = r.substring(1, r.length - 1)
        if (r && r !== 'undefined' && r !== 'null') return r
      }
    } catch (e2) {}
    return defVal === undefined ? '' : defVal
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
    try {
      if (typeof d.getInt === 'function') {
        if (typeof d.contains !== 'function' || d.contains(key)) {
          var n2 = Number(d.getInt(key))
          if (isFinite(n2)) return n2
        }
      }
    } catch (e2) {}
    try { var v = Number(d[key]); if (isFinite(v)) return v } catch (e3) {}
    return defVal
  }
  function eventData(event) {
    try { if (event && event.data) return event.data } catch (e1) {}
    return null
  }

  // ══════════════════════════════════════════════════════════════
  // 1) 미니게임 상태
  // ══════════════════════════════════════════════════════════════
  var mg = null    // 진행 중 미니게임
  var result = null // 결과 배너

  function onStartPacket(event) {
    var d = eventData(event)
    if (!d) return
    var sid = dStr(d, 'sid', '')
    if (!sid) return
    var gradeId = dStr(d, 'grade', 'common')
    var g = F.gradeOf(gradeId)
    var gradeName = dStr(d, 'gradeName', g ? g.name : gradeId)
    var rounds = Math.max(1, Math.floor(dNum(d, 'rounds', 3)))
    mg = {
      sid: sid,
      gradeId: gradeId,
      gradeName: gradeName,
      roundsTotal: rounds,
      hint: dStr(d, 'hint', ''),
      round: -1,
      roundActive: false,
      center: 0.5,
      half: 0.15,
      perfectHalf: 0.08,
      period: 1500,
      wobble: 0,
      wobbleFreq: 0,
      phase: 0,
      timeLimit: 2200,
      introMs: F.MINIGAME.introMs,
      roundStartAt: 0,
      strikes: 0,
      maxStrikes: F.MINIGAME.maxStrikes,
      lastTapAt: 0,
      flashUntil: 0,
      flashKind: '',
      flashText: ''
    }
    result = null
  }

  function onRoundPacket(event) {
    var d = eventData(event)
    if (!d || !mg) return
    var sid = dStr(d, 'sid', '')
    if (sid !== mg.sid) return
    var now = Date.now()
    mg.round = Math.floor(dNum(d, 'round', 0))
    mg.roundsTotal = Math.max(mg.round + 1, Math.floor(dNum(d, 'rounds', mg.roundsTotal)))
    mg.center = F.clamp01(dNum(d, 'center', 0.5))
    mg.half = Math.max(0.02, dNum(d, 'half', 0.15))
    mg.perfectHalf = Math.max(0.01, Math.min(mg.half, dNum(d, 'perfectHalf', 0.08)))
    mg.period = Math.max(300, dNum(d, 'period', 1500))
    mg.wobble = dNum(d, 'wobble', 0)
    mg.wobbleFreq = dNum(d, 'wobbleFreq', 0)
    mg.phase = dNum(d, 'phase', 0)
    mg.timeLimit = Math.max(500, dNum(d, 'timeLimit', 2200))
    mg.introMs = Math.max(0, dNum(d, 'introMs', F.MINIGAME.introMs))
    mg.roundStartAt = now + mg.introMs
    mg.roundActive = true
    if (now > mg.flashUntil) { mg.flashKind = ''; mg.flashText = '' }
  }

  function onFeedbackPacket(event) {
    var d = eventData(event)
    if (!d || !mg) return
    var sid = dStr(d, 'sid', '')
    if (sid !== mg.sid) return
    var kind = dStr(d, 'kind', '')
    var now = Date.now()
    mg.strikes = Math.floor(dNum(d, 'strikes', mg.strikes))
    if (kind === 'perfect') {
      mg.flashUntil = now + 420
      mg.flashKind = 'perfect'
      mg.flashText = '완벽!'
    } else if (kind === 'good') {
      mg.flashUntil = now + 340
      mg.flashKind = 'good'
      mg.flashText = '성공!'
    } else if (kind === 'miss') {
      mg.flashUntil = now + 380
      mg.flashKind = 'miss'
      mg.flashText = '놓침! 남은 기회 ' + Math.max(0, mg.maxStrikes - mg.strikes)
    } else if (kind === 'strike') {
      mg.flashUntil = now + 420
      mg.flashKind = 'miss'
      mg.flashText = '세 번 놓쳤다...'
    }
  }

  function onResultPacket(event) {
    var d = eventData(event)
    if (!d) return
    var sid = dStr(d, 'sid', '')
    if (mg && sid && sid !== mg.sid) return
    var outcome = dStr(d, 'outcome', 'fail')
    if (outcome !== 'perfect' && outcome !== 'caught') outcome = 'fail'
    var now = Date.now()
    mg = null
    result = {
      outcome: outcome,
      reason: dStr(d, 'reason', ''),
      reasonText: dStr(d, 'reasonText', ''),
      fishName: dStr(d, 'fishName', ''),
      fishId: dStr(d, 'fishId', ''),
      gradeId: dStr(d, 'grade', 'common'),
      gradeName: dStr(d, 'gradeName', ''),
      sizeCm: dNum(d, 'sizeCm', 0),
      weightKg: dNum(d, 'weightKg', 0),
      tier: dStr(d, 'tier', 'normal'),
      price: dNum(d, 'price', 0),
      perfect: dNum(d, 'perfect', 0) > 0,
      record: dNum(d, 'record', 0) > 0,
      first: dNum(d, 'first', 0) > 0,
      discovered: Math.floor(dNum(d, 'discovered', 0)),
      totalSpecies: Math.floor(dNum(d, 'totalSpecies', F.FISH.length)),
      startAt: now,
      hideAt: now + (outcome === 'fail' ? 2300 : 3000)
    }
  }

  // ══════════════════════════════════════════════════════════════
  // 2) 입력 — 우클릭 · 좌클릭 · Space (새 단축키 없음)
  // ══════════════════════════════════════════════════════════════
  function screenOpen() {
    try { return mc.screen !== null && mc.screen !== undefined } catch (e1) { return false }
  }
  function sendTap() {
    if (!mg || !mg.roundActive) return false
    if (screenOpen()) return false
    if (!mc.player) return false
    var now = Date.now()
    if (now < mg.roundStartAt - 30) return false
    if (mg.lastTapAt && now - mg.lastTapAt < F.MINIGAME.tapCooldownMs) return false
    if (now > mg.roundStartAt + mg.timeLimit + 600) return false
    mg.lastTapAt = now
    try {
      mc.player.sendData(CH_TAP, { sid: mg.sid, round: mg.round })
      return true
    } catch (e1) { logOnce('send_tap', e1); return false }
  }
  function cancelLocalAndTellServer() {
    if (!mg) return
    var sid = mg.sid
    mg = null
    try { if (mc.player) mc.player.sendData(CH_CANCEL, { sid: sid }) } catch (e1) {}
  }

  try {
    NativeEvents.onEvent('net.neoforged.neoforge.client.event.InputEvent$InteractionKeyMappingTriggered', function (event) {
      safe('input_use', function () {
        if (!mg || !mg.roundActive) return
        if (screenOpen()) return
        var use = false
        var atk = false
        try { use = !!event.isUseItem() } catch (e1) {}
        try { atk = !!event.isAttack() } catch (e2) {}
        if (!use && !atk) return
        try { if (typeof event.setCanceled === 'function') event.setCanceled(true) } catch (e3) {}
        sendTap()
      })
    })
  } catch (eIn1) { logOnce('input_use_reg', eIn1) }

  try {
    NativeEvents.onEvent('net.neoforged.neoforge.client.event.InputEvent$MouseButton$Pre', function (event) {
      safe('input_mouse', function () {
        if (!mg || !mg.roundActive) return
        if (screenOpen()) return
        var action = 0
        var btn = -1
        try { action = Number(event.getAction()) } catch (e1) { try { action = Number(event.action) } catch (e2) {} }
        if (action !== 1) return
        try { btn = Number(event.getButton()) } catch (e3) { try { btn = Number(event.button) } catch (e4) {} }
        if (btn !== 0 && btn !== 1) return
        sendTap()
      })
    })
  } catch (eIn2) { logOnce('input_mouse_reg', eIn2) }

  try {
    NativeEvents.onEvent('net.neoforged.neoforge.client.event.InputEvent$Key', function (event) {
      safe('input_key', function () {
        if (!mg || !mg.roundActive) return
        if (screenOpen()) return
        var key = 0
        var action = 0
        try { key = Number(event.getKey()) } catch (e1) { try { key = Number(event.key) } catch (e2) {} }
        try { action = Number(event.getAction()) } catch (e3) { try { action = Number(event.action) } catch (e4) {} }
        if (action !== 1) return
        if (key !== 32) return   // GLFW_SPACE
        sendTap()
      })
    })
  } catch (eIn3) { logOnce('input_key_reg', eIn3) }

  // GUI(채팅·인벤토리·일시정지 등)가 열리면 세션 안전 종료
  try {
    NativeEvents.onEvent('net.neoforged.neoforge.client.event.ScreenEvent$Opening', function (event) {
      safe('screen_open', function () {
        if (mg) cancelLocalAndTellServer()
      })
    })
  } catch (eScr) { logOnce('screen_reg', eScr) }

  // 클라이언트 틱 — 화면이 열렸거나 플레이어가 없으면 정리
  try {
    if (ClientEvents.tick) {
      ClientEvents.tick(function (event) {
        safe('tick', function () {
          if (!mc.player) {
            if (mg) mg = null
            if (result) result = null
            return
          }
          if (mg && screenOpen()) cancelLocalAndTellServer()
          var now = Date.now()
          if (result && now > result.hideAt + 400) result = null
          if (mg && mg.roundActive && now > mg.roundStartAt + mg.timeLimit + 6000) mg = null
        })
      })
    }
  } catch (eTick) { logOnce('tick_reg', eTick) }
  try {
    if (ClientEvents.loggedOut) {
      ClientEvents.loggedOut(function (event) {
        mg = null
        result = null
      })
    }
  } catch (eOut) {}

  // ══════════════════════════════════════════════════════════════
  // 3) 그리기 도우미
  // ══════════════════════════════════════════════════════════════
  var DRAW_STR_SIG = 'drawString(net.minecraft.client.gui.Font,java.lang.String,int,int,int,boolean)'
  function fillRect(g, x, y, w, h, col) {
    var ww = Math.round(Number(w) || 0)
    var hh = Math.round(Number(h) || 0)
    if (!(ww > 0) || !(hh > 0)) return
    try { g.fill(Math.round(x), Math.round(y), Math.round(x) + ww, Math.round(y) + hh, col | 0) } catch (e) {}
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
  function tw(font, s) {
    var str = String(s === undefined || s === null ? '' : s)
    if (!str) return 0
    try {
      var w = Number(font.width(str))
      if (isFinite(w) && w > 0) return w
    } catch (e1) {}
    return str.length * 6
  }
  function drawCentered(g, font, text, cx, y, color, shadow) {
    var s = String(text === undefined || text === null ? '' : text)
    if (!s) return
    drawStr(g, font, s, Math.round(cx - tw(font, s) / 2), y, color, shadow)
  }
  // shadow: 기본 true(어두운 배경 패널 위 HUD 용) · 밝은 양피지 판매 화면은 false 를 넘긴다.
  function drawScaledCentered(g, font, text, cx, y, col, scale, maxW, shadow) {
    var str = String(text === undefined || text === null ? '' : text)
    if (!str) return
    var w = tw(font, str)
    if (!(w > 0)) return
    var sc = Number(scale)
    if (!(sc > 0)) sc = 1
    if (maxW > 0 && w * sc > maxW) sc = maxW / w
    if (sc < 0.45) sc = 0.45
    var sh = (shadow === undefined || shadow === null) ? true : !!shadow
    var cxi = Math.round(cx)
    var yi = Math.round(y)
    if (Math.abs(sc - 1) < 0.01) {
      drawStr(g, font, str, Math.round(cxi - w / 2), yi, col, sh)
      return
    }
    var pose = null
    var pushed = false
    try {
      pose = g.pose()
      pose.pushPose()
      pushed = true
      pose.translate(cxi, yi, 0)
      pose.scale(sc, sc, 1)
      drawStr(g, font, str, -Math.round(w / 2), 0, col, sh)
    } catch (e1) {
      if (pushed) { try { pose.popPose() } catch (e2) {}; pushed = false }
      drawStr(g, font, str, Math.round(cxi - (w * sc) / 2), yi, col, sh)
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
  function drawDiamond(g, cx, cy, r, color) {
    var x = Math.round(cx), y = Math.round(cy), rr = Math.round(Number(r) || 0)
    if (rr <= 0) { fillRect(g, x, y, 1, 1, color); return }
    var dy, half
    for (dy = -rr; dy <= rr; dy++) {
      half = rr - Math.abs(dy)
      fillRect(g, x - half, y + dy, half * 2 + 1, 1, color)
    }
  }
  function evGui(e) {
    try { if (e && typeof e.getGuiGraphics === 'function') return e.getGuiGraphics() } catch (x1) {}
    try { if (e && e.guiGraphics) return e.guiGraphics } catch (x2) {}
    return null
  }
  function screenSize() {
    var sw = 0, sh = 0
    try {
      var win = mc.getWindow()
      if (win) { sw = Number(win.getGuiScaledWidth()); sh = Number(win.getGuiScaledHeight()) }
    } catch (e1) { sw = 0; sh = 0 }
    if (!(sw > 0) || !(sh > 0)) {
      try {
        if (mc.screen) {
          if (!(sw > 0)) sw = Number(mc.screen.width)
          if (!(sh > 0)) sh = Number(mc.screen.height)
        }
      } catch (e2) {}
    }
    if (!(sw > 0)) sw = 480
    if (!(sh > 0)) sh = 270
    return { w: sw, h: sh }
  }
  var PANEL_BOTTOM = 86

  function drawPanel(g, x, y, w, h, accent, flashCol, flashOn, alpha) {
    var a = alpha === undefined ? 1 : alpha
    fillRect(g, x + 1, y + 1, w, h, fadeColor(C.shadow, a))
    fillRect(g, x, y, w, h, fadeColor(C.bg, a))
    fillRect(g, x + 1, y + 1, w - 2, h - 2, fadeColor(C.bgHi, a * 0.55))
    var bcol = fadeColor(flashOn ? flashCol : C.border, a)
    fillRect(g, x, y, w, 1, bcol)
    fillRect(g, x, y + h - 1, w, 1, fadeColor(flashOn ? flashCol : C.borderDk, a))
    fillRect(g, x, y, 1, h, bcol)
    fillRect(g, x + w - 1, y, 1, h, fadeColor(flashOn ? flashCol : C.borderDk, a))
    // 왼쪽 등급·물빛 세로 띠
    fillRect(g, x + 1, y + 1, 3, h - 2, fadeColor(accent, a))
    fillRect(g, x + 1, y + 1, 1, h - 2, fadeColor(C.borderHi, a * 0.6))
    // 위쪽 얇은 하이라이트
    fillRect(g, x + 5, y + 1, w - 8, 1, fadeColor(C.borderHi, a * 0.35))
  }

  function drawMinigame(g, font, sw, sh, now) {
    var m = mg
    if (!m) return
    var accent = gradeColor(m.gradeId)
    var w = Math.min(216, Math.max(140, Math.round(sw - 12)))
    var h = 58
    var x = Math.round((sw - w) / 2)
    var y = Math.round(sh - PANEL_BOTTOM - h)
    var flashing = now < m.flashUntil
    var flashCol = m.flashKind === 'perfect' ? C.gold : (m.flashKind === 'good' ? C.green : C.red)
    drawPanel(g, x, y, w, h, accent, flashing ? flashCol : 0, flashing, 1)

    // 머리글 — 등급 입질 안내
    drawStr(g, font, m.gradeName + ' 입질!', x + 9, y + 5, accent, true)
    var rtxt = 'ROUND ' + (m.round + 1) + '/' + m.roundsTotal
    var rw = tw(font, rtxt)
    drawStr(g, font, rtxt, x + w - 8 - rw, y + 5, C.creamDim, true)
    // 헛탭 기회 표시 (작은 다이아몬드)
    var sx = x + w - 8 - rw - 9
    var si
    for (si = 0; si < m.maxStrikes; si++) {
      var cx = sx - si * 7
      drawDiamond(g, cx, y + 9, 2, si < m.strikes ? C.red : C.borderDk)
    }

    // 막대
    var barX = x + 10
    var barY = y + 21
    var barW = w - 20
    var barH = 14
    fillRect(g, barX - 1, barY - 1, barW + 2, barH + 2, C.borderDk)
    fillRect(g, barX, barY, barW, barH, C.track)
    // 초록 성공 구간
    var zx = barX + (m.center - m.half) * barW
    var zw = (m.half * 2) * barW
    fillRect(g, Math.round(zx), barY, Math.max(2, Math.round(zw)), barH, C.zone)
    fillRect(g, Math.round(zx), barY, 1, barH, C.zoneEdge)
    fillRect(g, Math.round(zx + zw) - 1, barY, 1, barH, C.zoneEdge)
    // 금빛 완벽 구간
    var px = barX + (m.center - m.perfectHalf) * barW
    var pw = (m.perfectHalf * 2) * barW
    fillRect(g, Math.round(px), barY + 2, Math.max(2, Math.round(pw)), barH - 4, C.perfect)
    fillRect(g, Math.round(px), barY + 2, 1, barH - 4, C.perfectEdge)
    fillRect(g, Math.round(px + pw) - 1, barY + 2, 1, barH - 4, C.perfectEdge)
    // 눈금
    var ti
    for (ti = 1; ti < 10; ti++) {
      fillRect(g, barX + Math.round((barW * ti) / 10), barY, 1, 2, C.tick)
      fillRect(g, barX + Math.round((barW * ti) / 10), barY + barH - 2, 1, 2, C.tick)
    }

    // 물고기 마커
    var elapsed = now - m.roundStartAt
    var pos = elapsed < 0 ? 0 : F.markerPos(m, elapsed)
    var mx = barX + F.clamp01(pos) * barW
    var mcol = (m.gradeId === 'legendary' || m.gradeId === 'mythic') ? C.gold : C.waterHi
    fillRect(g, Math.round(mx) - 1, barY + 1, 2, barH - 2, fadeColor(mcol, 0.35))
    drawDiamond(g, mx, barY + Math.round(barH / 2), 5, C.ink)
    drawDiamond(g, mx, barY + Math.round(barH / 2), 4, mcol)
    drawDiamond(g, mx - 1, barY + Math.round(barH / 2) - 1, 1, C.cream)

    // 아래 안내 / 피드백
    var by = y + 42
    if (now < m.flashUntil && m.flashText) {
      var fcol = m.flashKind === 'perfect' ? C.goldHi : (m.flashKind === 'good' ? C.greenHi : C.redHi)
      drawCentered(g, font, m.flashText, x + w / 2, by, fcol, true)
    } else if (elapsed < 0) {
      drawCentered(g, font, '준비...', x + w / 2, by, C.creamDim, true)
    } else {
      drawScaledCentered(g, font, '우클릭 · 좌클릭 · Space — 초록/금빛 존에서 누르세요', x + w / 2, by, C.grey, 0.82, w - 18)
    }
  }

  function tierLabel(tier) {
    if (tier === 'whale') return ' [월척]'
    if (tier === 'big') return ' [대어]'
    return ''
  }

  function drawResult(g, font, sw, sh, now) {
    var r = result
    if (!r) return
    if (now > r.hideAt) { result = null; return }
    var left = r.hideAt - now
    var a = left < 350 ? left / 350 : 1
    if (a < 0) a = 0
    var isFail = r.outcome === 'fail'
    var isPerfect = r.outcome === 'perfect'
    var accent = isFail ? C.greyDk : (isPerfect ? C.gold : gradeColor(r.gradeId))
    var w = Math.min(240, Math.max(150, Math.round(sw - 10)))
    var h = 64
    var x = Math.round((sw - w) / 2)
    var y = Math.round(sh - PANEL_BOTTOM - h)
    drawPanel(g, x, y, w, h, accent, isPerfect ? C.gold : (isFail ? C.red : 0), isPerfect || isFail, a)
    var cx = x + w / 2

    if (isFail) {
      drawScaledCentered(g, font, '아쉽게도 놓쳤어요...', cx, y + 7, fadeColor(C.redHi, a), 1.0, w - 18)
      var detail = r.reasonText ? r.reasonText : '물고기가 도망갔어요.'
      drawScaledCentered(g, font, detail, cx, y + 24, fadeColor(C.creamDim, a), 0.82, w - 18)
      drawScaledCentered(g, font, '낚싯대를 다시 던져 다음 입질을 기다려 보세요.', cx, y + 42, fadeColor(C.grey, a), 0.78, w - 18)
      return
    }

    var head = isPerfect ? '완벽 포획!' : '포획 성공!'
    drawScaledCentered(g, font, head, cx, y + 5, fadeColor(isPerfect ? C.goldHi : C.greenHi, a), 1.0, w - 18)

    var gcolor = gradeColor(r.gradeId)
    var fishLine = (r.fishName || '물고기') + tierLabel(r.tier)
    drawScaledCentered(g, font, fishLine, cx, y + 20, fadeColor(gcolor, a), 0.95, w - 18)

    var statLine = F.fmt1(r.sizeCm) + ' cm  ·  ' + F.fmt2(r.weightKg) + ' kg  ·  ' + F.comma(r.price) + '원'
    drawScaledCentered(g, font, statLine, cx, y + 36, fadeColor(C.cream, a), 0.88, w - 18)

    var extra = ''
    if (r.record) extra += '★ 개인 최고 기록' + (r.first ? ' · 도감 첫 등록' : ' 갱신')
    if (isPerfect) extra += (extra ? '  ·  ' : '') + '완벽 보너스 +15%'
    if (extra) drawScaledCentered(g, font, extra, cx, y + 50, fadeColor(r.record ? C.gold : C.goldHi, a), 0.78, w - 18)
  }

  function onHud(event) {
    if (!mc.player) return
    try { if (mc.options && mc.options.hideGui) return } catch (eH) {}
    var g = evGui(event)
    if (!g) return
    var font = null
    try { font = mc.font } catch (eF) { font = null }
    if (!font) return
    var now = Date.now()
    var size = screenSize()
    if (mg) drawMinigame(g, font, size.w, size.h, now)
    if (result) drawResult(g, font, size.w, size.h, now)
  }

  try {
    NativeEvents.onEvent('LOWEST', 'net.neoforged.neoforge.client.event.RenderGuiEvent$Post', function (event) {
      safe('hud_post', function () { onHud(event) })
    })
  } catch (eHud1) {
    try {
      NativeEvents.onEvent('net.neoforged.neoforge.client.event.RenderGuiEvent$Post', function (event) {
        safe('hud_post', function () { onHud(event) })
      })
    } catch (eHud2) { logOnce('hud_reg', eHud2) }
  }

  // ══════════════════════════════════════════════════════════════
  // 4) 패킷 수신 등록
  // ══════════════════════════════════════════════════════════════
  try {
    NetworkEvents.dataReceived(CH_START, function (event) { safe('pkt_start', function () { onStartPacket(event) }) })
    NetworkEvents.dataReceived(CH_ROUND, function (event) { safe('pkt_round', function () { onRoundPacket(event) }) })
    NetworkEvents.dataReceived(CH_FEEDBACK, function (event) { safe('pkt_feedback', function () { onFeedbackPacket(event) }) })
    NetworkEvents.dataReceived(CH_RESULT, function (event) { safe('pkt_result', function () { onResultPacket(event) }) })
  } catch (eNet) { logOnce('net_reg', eNet) }

  // ══════════════════════════════════════════════════════════════
  // 5) 물고기 툴팁 — 등급 · 크기 · 무게 · 판정 · 예상 판매가 · 최고기록 배지
  // ══════════════════════════════════════════════════════════════
  var FJ = { dc: null }
  function fishTagOf(stack) {
    if (!stack) return null
    try {
      if (!FJ.dc) FJ.dc = Java.loadClass('net.minecraft.core.component.DataComponents')
      if (FJ.dc) {
        var cd = stack.get(FJ.dc.CUSTOM_DATA)
        if (cd) {
          if (typeof cd.copyTag === 'function') { var t = cd.copyTag(); if (t) return t }
          if (cd.tag) return cd.tag
        }
      }
    } catch (e1) {}
    try {
      var n = stack.nbt
      if (n) return (typeof n.copy === 'function') ? n.copy() : n
    } catch (e2) {}
    return null
  }
  function compsTextOf(stack) {
    var s = ''
    try {
      var v = stack.componentString
      if (typeof v === 'function') { try { v = v() } catch (e1) { v = null } }
      if (v !== undefined && v !== null) s = String(v)
    } catch (e2) {}
    if (!s || s === '[]') {
      try {
        var t = String(stack.toItemString())
        var idx = t.indexOf('[')
        if (idx > 0) s = t.substring(idx)
      } catch (e3) {}
    }
    return s
  }
  function numInText(text, key) {
    var s = String(text || '')
    var i = s.indexOf(key + ':')
    if (i < 0) return NaN
    var j = i + key.length + 1
    var out = ''
    while (j < s.length) {
      var ch = s.charAt(j)
      if ((ch >= '0' && ch <= '9') || ch === '-' || ch === '.' || ch === '+' || ch === 'd' || ch === 'f') { out += ch; j++ }
      else break
    }
    var m = /-?\d+(\.\d+)?/.exec(out)
    if (!m) return NaN
    var n = Number(m[0])
    return isFinite(n) ? n : NaN
  }
  function strInText(text, key) {
    var s = String(text || '')
    var i = s.indexOf(key + ':')
    if (i < 0) return ''
    var j = i + key.length + 1
    while (j < s.length && s.charAt(j) === ' ') j++
    if (s.charAt(j) === '{') {
      // 1.21.1 componentString 은 문자열 값이 따옴표 없이 들어갈 수 있다: fish_id:kubejs:fish_carp
      j++
    }
    if (s.charAt(j) === '"') {
      j++
      var out = ''
      while (j < s.length) {
        var ch = s.charAt(j)
        if (ch === '\\') { out += s.charAt(j + 1); j += 2; continue }
        if (ch === '"') break
        out += ch
        j++
      }
      return out
    }
    var end = j
    while (end < s.length) {
      var c = s.charAt(end)
      if (c === ',' || c === '}' || c === ']') break
      end++
    }
    return s.substring(j, end).trim()
  }
  function readFishFromStack(stack, fish) {
    var tag = fishTagOf(stack)
    var cm = NaN, kg = NaN, perfect = false, record = false
    if (tag) {
      try { cm = Number(tag.getDouble('fish_size')) } catch (e1) {}
      try { kg = Number(tag.getDouble('fish_weight')) } catch (e2) {}
      try { perfect = Number(tag.getInt('fish_perfect')) > 0 } catch (e3) {}
      try { record = Number(tag.getInt('fish_record')) > 0 } catch (e4) {}
    }
    if (!isFinite(cm) || !isFinite(kg) || cm <= 0 || kg <= 0) {
      var txt = compsTextOf(stack)
      if (txt.indexOf('fish_size') >= 0) {
        cm = numInText(txt, 'fish_size')
        kg = numInText(txt, 'fish_weight')
        var pf = numInText(txt, 'fish_perfect')
        var rc = numInText(txt, 'fish_record')
        perfect = isFinite(pf) && pf > 0
        record = isFinite(rc) && rc > 0
      } else {
        return null
      }
    }
    if (!isFinite(cm) || !isFinite(kg) || cm <= 0 || kg <= 0) return null
    var c2 = F.clamp(cm, fish.sizeMin, fish.sizeMax)
    var k2 = F.clamp(kg, fish.weightMin, fish.weightMax)
    return {
      sizeCm: c2,
      weightKg: k2,
      tier: F.tierOfRatios(F.sizeRatioOf(fish, c2), F.weightRatioOf(fish, k2)),
      price: F.priceOf(fish, c2, k2),
      perfect: perfect,
      record: record
    }
  }
  function onItemTooltip(event) {
    var st = null
    try { st = (typeof event.getItemStack === 'function') ? event.getItemStack() : event.itemStack } catch (e0) { st = null }
    if (!st) return
    try { if (typeof st.isEmpty === 'function' && st.isEmpty()) return } catch (e1) {}
    var id = ''
    try { id = String(st.id) } catch (e2) { id = '' }
    var fish = F.fishOf(id)
    if (!fish) return
    var list = null
    try { list = (typeof event.getToolTip === 'function') ? event.getToolTip() : event.toolTip } catch (e3) { list = null }
    if (!list) return
    var data = readFishFromStack(st, fish)
    var lines = F.tooltipLines(fish, data || {})
    var i
    for (i = 0; i < lines.length; i++) {
      var line = String(lines[i])
      try { list.add(Text.of(line)) } catch (eAdd) {
        try { list.add(line) } catch (eAdd2) {}
      }
    }
  }
  try {
    NativeEvents.onEvent('high', 'net.neoforged.neoforge.event.entity.player.ItemTooltipEvent', function (event) {
      safe('tooltip', function () { onItemTooltip(event) })
    })
  } catch (eTT1) {
    try {
      NativeEvents.onEvent('net.neoforged.neoforge.event.entity.player.ItemTooltipEvent', function (event) {
        safe('tooltip', function () { onItemTooltip(event) })
      })
    } catch (eTT2) { logOnce('tooltip_reg', eTT2) }
  }

  // ══════════════════════════════════════════════════════════════
  // 6) 메뉴 › 물고기 판매 전용 화면 (다크 베이지 & 올리브 양식)
  // ══════════════════════════════════════════════════════════════
  //   · Menu_Client 의 '물고기 판매' 카드 → FishingCore.cli.openSell() → 이 화면
  //   · 목록·가격·보유 수·총액은 서버 fishing:sell_state 로만 받는다(클라가 가격을 보내지 않는다).
  //   · [판매] 는 슬롯 번호만 보내고, 서버가 실제 슬롯 NBT로 가격을 다시 계산해 입금한다.
  var McScreen = null
  try { McScreen = Java.loadClass('net.minecraft.client.gui.screens.Screen') } catch (eScr0) { McScreen = null }
  var PC = {
    ink: (0xFF2E2A22 | 0), inkSoft: (0xFF57503F | 0), inkFaint: (0xFF7A7260 | 0), inkGold: (0xFF6E5A2C | 0),
    paper: (0xFFC5B9A1 | 0), paperHi: (0xFFD6CCB7 | 0), paperDk: (0xFFB6AA92 | 0),
    card: (0xFFD0C5AF | 0), cardHi: (0xFFD9CFBB | 0),
    line: (0xFF6E6654 | 0), lineSoft: (0x886E6654 | 0), edgeDark: (0xFF4A4232 | 0), offwhite: (0xFFF4F1EA | 0),
    cream: (0xFFFFF9EC | 0), sage: (0xFF506B3E | 0), sageHi: (0xFF92B27A | 0), sageDk: (0xFF33462A | 0),
    sageDeep: (0xFF3D562F | 0), sageLight: (0xFFCDE6B6 | 0), wash: (0x1F506B3E | 0), washHi: (0x2E506B3E | 0),
    red: (0xFFA1453C | 0), gold: (0xFF8A6A22 | 0), shadow: (0x66000000 | 0), shade: (0x22000000 | 0)
  }
  var SELL_W = 520
  var SELL_H = 306
  var SELL_ROWS_VISIBLE = 5
  var SELL_ROW_H = 32
  var SELL_BUSY_MS = 450

  var sell = {
    screen: null, rows: [], count: 0, total: 0, balance: -1,
    msg: '', msgKind: '', scroll: 0, loaded: false, busyUntil: 0
  }
  function clampInt(v, lo, hi) {
    var n = Math.floor(Number(v) || 0)
    if (n < lo) return lo
    if (n > hi) return hi
    return n
  }
  function sellMaxScroll() {
    var m = sell.rows.length - SELL_ROWS_VISIBLE
    return m > 0 ? m : 0
  }
  function gradeChipColors(gid) {
    if (gid === 'uncommon') return { bg: (0xFF4E7A45 | 0), fg: (0xFFFFF9EC | 0) }
    if (gid === 'rare') return { bg: (0xFF336E7A | 0), fg: (0xFFFFF9EC | 0) }
    if (gid === 'legendary') return { bg: (0xFF8A6A22 | 0), fg: (0xFFFFF2B0 | 0) }
    if (gid === 'mythic') return { bg: (0xFF6B4187 | 0), fg: (0xFFFFE6FF | 0) }
    return { bg: (0xFF9C927E | 0), fg: (0xFFFFF9EC | 0) }
  }
  function playUiClick(pitch) {
    try {
      var SE = Java.loadClass('net.minecraft.sounds.SoundEvents')
      var SSI = Java.loadClass('net.minecraft.client.resources.sounds.SimpleSoundInstance')
      var ev = SE.UI_BUTTON_CLICK
      try { if (ev && typeof ev.value === 'function') ev = ev.value() } catch (eV) {}
      var inst = SSI.forUI(ev, Number(pitch) || 1.0)
      mc.getSoundManager().play(inst)
    } catch (e1) {}
  }

  function parseSellRows(text) {
    var out = []
    if (!text) return out
    var lines = String(text).split('\n')
    for (var i = 0; i < lines.length; i++) {
      var ln = String(lines[i])
      if (!ln) continue
      var p = ln.split('|')
      if (p.length < 8) continue
      var slot = parseInt(p[0], 10)
      var itemId = String(p[1])
      var fish = F.fishOf(itemId)
      if (!fish) continue
      var size = Number(p[2])
      var weight = Number(p[3])
      var price = Number(p[4])
      if (!isFinite(slot) || slot < 0) continue
      if (!isFinite(size) || !isFinite(weight) || !isFinite(price)) continue
      var cm = F.clamp(size, fish.sizeMin, fish.sizeMax)
      var kg = F.clamp(weight, fish.weightMin, fish.weightMax)
      var tier = String(p[5] || 'normal')
      if (tier !== 'big' && tier !== 'whale') tier = 'normal'
      out.push({
        slot: slot, itemId: itemId, fish: fish, sizeCm: cm, weightKg: kg,
        price: Math.floor(price), tier: tier, perfect: p[6] === '1', record: p[7] === '1'
      })
    }
    // 슬롯 순서대로 정렬 (서버가 보낸 순서가 이미 슬롯 오름차순이지만 보장)
    out.sort(function (a, b) { return a.slot - b.slot })
    return out
  }

  function onSellStatePacket(event) {
    var d = eventData(event)
    if (!d) return
    sell.rows = parseSellRows(dStr(d, 'rows', ''))
    sell.count = Math.floor(dNum(d, 'count', sell.rows.length))
    sell.total = Math.floor(dNum(d, 'total', 0))
    sell.balance = Math.floor(dNum(d, 'balance', -1))
    var msg = dStr(d, 'msg', '')
    var kind = dStr(d, 'msgKind', '')
    if (msg) { sell.msg = msg; sell.msgKind = kind }
    sell.loaded = true
    sell.scroll = clampInt(sell.scroll, 0, sellMaxScroll())
  }

  function sendSellRequest() {
    try { if (mc.player) mc.player.sendData('fishing:sell_request', { open: 1 }) } catch (e1) {}
  }
  function doSellSlot(slot) {
    var now = Date.now()
    if (now < sell.busyUntil) return false
    sell.busyUntil = now + SELL_BUSY_MS
    playUiClick(1.2)
    try {
      mc.player.sendData('fishing:sell_slot', { slot: Math.floor(Number(slot)) })
      return true
    } catch (e1) { return false }
  }
  function doSellAll() {
    var now = Date.now()
    if (now < sell.busyUntil) return false
    if (!(sell.rows.length > 0)) return false
    sell.busyUntil = now + SELL_BUSY_MS
    playUiClick(1.1)
    try {
      mc.player.sendData('fishing:sell_all', {})
      return true
    } catch (e1) { return false }
  }
  function closeSellScreen() {
    try { mc.setScreen(null) } catch (e1) {}
    sell.screen = null
  }
  function backToMenu() {
    closeSellScreen()
    try {
      var mcore = (typeof global !== 'undefined' && global) ? global.MenuCore : null
      if (mcore && mcore.cli && typeof mcore.cli.openMenu === 'function') { mcore.cli.openMenu(); return true }
    } catch (e1) {}
    return false
  }

  function sellLayout(sw, sh) {
    var k = 1
    var availW = sw - 14
    var availH = sh - 10
    if (SELL_W > availW || SELL_H > availH) {
      k = Math.min(availW / SELL_W, availH / SELL_H)
      if (k < 0.42) k = 0.42
    }
    return { k: k, ox: Math.round((sw - SELL_W * k) / 2), oy: Math.round((sh - SELL_H * k) / 2) }
  }

  function drawFishIcon(g, itemId, x, y, size) {
    var st = null
    try {
      var TA = (typeof global !== 'undefined' && global) ? global.TradeAuction : null
      if (TA && typeof TA.makeDisplayStack === 'function') st = TA.makeDisplayStack(itemId, 1, '', null)
    } catch (e1) { st = null }
    if (!st) { try { st = Item.of(itemId) } catch (e2) { st = null } }
    if (!st) return false
    var s = Math.max(8, Math.round(Number(size) || 16))
    var sc = s / 16
    try {
      g.pose().pushPose()
      g.pose().translate(Math.round(x), Math.round(y), 0)
      g.pose().scale(sc, sc, 1)
      g.renderItem(st, 0, 0)
      g.pose().popPose()
      return true
    } catch (e3) {
      try { g.pose().popPose() } catch (e4) {}
      return false
    }
  }
  function boxBorderP(g, x, y, w, h, col) {
    fillRect(g, x, y, w, 1, col)
    fillRect(g, x, y + h - 1, w, 1, col)
    fillRect(g, x, y, 1, h, col)
    fillRect(g, x + w - 1, y, 1, h, col)
  }
  // 칩 라벨 — 축소 스케일·그림자 없이 1.0 스케일로 선명하게 그린다.
  function drawChipP(g, font, x, y, text, bg, fg) {
    var w = Math.ceil(tw(font, text)) + 8
    var h = 12
    fillRect(g, x, y, w, h, bg)
    boxBorderP(g, x, y, w, h, PC.edgeDark)
    drawCentered(g, font, text, x + w / 2, y + 1, fg, false)
    return w
  }
  function fitTextP(font, text, maxW) {
    var s = String(text === undefined || text === null ? '' : text)
    if (tw(font, s) <= maxW) return s
    var out = s
    while (out.length > 1 && tw(font, out + '…') > maxW) out = out.substring(0, out.length - 1)
    return out + '…'
  }

  function drawSellButton(g, font, x, y, w, h, label, hov, disabled) {
    var bg = disabled ? PC.paperDk : (hov ? PC.sageHi : PC.sage)
    fillRect(g, x + 1, y + 1, w, h, PC.shade)
    fillRect(g, x, y, w, h, bg)
    boxBorderP(g, x, y, w, h, PC.sageDk)
    fillRect(g, x + 1, y + 1, w - 2, 1, disabled ? PC.lineSoft : (0x6692B27A | 0))
    drawCentered(g, font, label, x + w / 2, y + Math.round((h - 8) / 2), disabled ? PC.inkFaint : PC.offwhite, false)
  }

  function drawSellScreen(g, font, sw, sh, mx, my) {
    var clicks = []
    function pushClick(x, y, w, h, action) { clicks.push({ x: x, y: y, w: w, h: h, action: action }) }
    function inRect(px, py, x, y, w, h) { return px >= x && px < x + w && py >= y && py < y + h }
    var L = sellLayout(sw, sh)
    var vx = (mx - L.ox) / L.k
    var vy = (my - L.oy) / L.k
    var now = Date.now()
    var busy = now < sell.busyUntil
    g.pose().pushPose()
    g.pose().translate(L.ox, L.oy, 0)
    g.pose().scale(L.k, L.k, 1)
    try {
      // 창
      fillRect(g, 3, 4, SELL_W, SELL_H, PC.shadow)
      fillRect(g, 0, 0, SELL_W, SELL_H, PC.paper)
      fillRect(g, 1, 1, SELL_W - 2, 2, PC.paperHi)
      boxBorderP(g, 0, 0, SELL_W, SELL_H, PC.edgeDark)
      boxBorderP(g, 2, 2, SELL_W - 4, SELL_H - 4, PC.line)
      fillRect(g, 12, 34, SELL_W - 24, 1, PC.lineSoft)

      // 머리띠
      drawFishIcon(g, 'kubejs:fish_crucian', 14, 8, 20)
      drawScaledLeft(g, font, '물고기 판매', 40, 8, 1.45, PC.ink, 108)
      drawScaledLeft(g, font, '낚시로 잡은 물고기를 크기·무게에 맞는 가격으로 팝니다', 152, 14, 1.0, PC.inkFaint, 290)
      // 닫기 X
      var closeHov = inRect(vx, vy, SELL_W - 28, 7, 20, 20)
      fillRect(g, SELL_W - 28, 7, 20, 20, closeHov ? PC.cardHi : PC.card)
      boxBorderP(g, SELL_W - 28, 7, 20, 20, closeHov ? PC.sage : PC.line)
      drawCentered(g, font, 'X', SELL_W - 18, 13, closeHov ? PC.sageDeep : PC.inkSoft, false)
      pushClick(SELL_W - 28, 7, 20, 20, 'close')

      // 요약 줄
      fillRect(g, 12, 38, SELL_W - 24, 30, PC.card)
      boxBorderP(g, 12, 38, SELL_W - 24, 30, PC.lineSoft)
      fillRect(g, 12, 38, 3, 30, PC.sage)
      drawStr(g, font, '보유 물고기', 22, 49, PC.inkSoft, false)
      drawStr(g, font, String(sell.count) + '마리', 76, 49, PC.ink, false)
      drawStr(g, font, '총 예상 판매 금액', 128, 49, PC.inkSoft, false)
      drawStr(g, font, F.comma(sell.total) + '원', 214, 49, PC.inkGold, false)
      var allBtnX = SELL_W - 24 - 76
      var allHov = inRect(vx, vy, allBtnX, 43, 66, 20)
      drawSellButton(g, font, allBtnX, 43, 66, 20, '전체 판매', allHov, busy || sell.rows.length < 1)
      pushClick(allBtnX, 43, 66, 20, 'sellall')

      // 목록 판
      fillRect(g, 12, 72, SELL_W - 24, 172, PC.paperDk)
      boxBorderP(g, 12, 72, SELL_W - 24, 172, PC.line)
      fillRect(g, 13, 73, SELL_W - 26, 1, PC.paperHi)

      if (!sell.loaded) {
        drawCentered(g, font, '불러오는 중...', SELL_W / 2, 146, PC.inkFaint, false)
      } else if (sell.rows.length < 1) {
        drawFishIcon(g, F.FISH.length > 1 ? F.FISH[1].id : 'kubejs:fish_crucian', SELL_W / 2 - 16, 104, 32)
        // 밝은 양피지 위 안내 — 그림자 끄고 1.0 스케일 정수 좌표의 선명한 다크 톤
        drawCentered(g, font, '판매할 커스텀 물고기가 없어요.', SELL_W / 2, 146, PC.ink, false)
        drawCentered(g, font, '낚시로 물고기를 잡으면 여기에 표시됩니다.', SELL_W / 2, 166, PC.inkSoft, false)
      } else {
        var maxScroll = sellMaxScroll()
        var top = sell.scroll
        var visible = Math.min(SELL_ROWS_VISIBLE, sell.rows.length - top)
        for (var i = 0; i < visible; i++) {
          var row = sell.rows[top + i]
          if (!row) continue
          var rx = 16
          var ry = 76 + i * SELL_ROW_H
          var rw = SELL_W - 36
          var rh = 30
          var rhov = inRect(vx, vy, rx, ry, rw, rh)
          fillRect(g, rx, ry, rw, rh, rhov ? PC.cardHi : PC.card)
          boxBorderP(g, rx, ry, rw, rh, rhov ? PC.sage : PC.lineSoft)
          if (rhov) fillRect(g, rx, ry, 3, rh, PC.sage)
          drawFishIcon(g, row.itemId, rx + 4, ry + 3, 24)
          var nx = rx + 34
          var nameStr = row.fish.name
          drawStr(g, font, nameStr, nx, ry + 5, PC.ink, false)
          var cx = nx + tw(font, nameStr) + 5
          var gcol = gradeChipColors(row.fish.grade)
          var gname = ''
          var gg = F.gradeOf(row.fish.grade)
          if (gg) gname = gg.name
          cx += drawChipP(g, font, cx, ry + 4, gname, gcol.bg, gcol.fg) + 3
          if (row.tier === 'big') cx += drawChipP(g, font, cx, ry + 4, '대어', (0xFF507A44 | 0), PC.offwhite) + 3
          else if (row.tier === 'whale') cx += drawChipP(g, font, cx, ry + 4, '월척', (0xFF9A7220 | 0), (0xFFFFF2B0 | 0)) + 3
          if (row.record) drawChipP(g, font, cx, ry + 4, '★기록', PC.gold, (0xFFFFF2B0 | 0))
          var statStr = F.fmt1(row.sizeCm) + ' cm  ·  ' + F.fmt2(row.weightKg) + ' kg' + (row.perfect ? '  ·  완벽' : '')
          drawScaledLeft(g, font, statStr, nx, ry + 17, 1.0, PC.inkSoft, rw - 34 - 58)
          var priceStr = F.comma(row.price) + '원'
          drawStr(g, font, priceStr, rx + rw - 56 - tw(font, priceStr), ry + 11, PC.inkGold, false)
          var btx = rx + rw - 50
          var bth = inRect(vx, vy, btx, ry + 6, 44, 18)
          drawSellButton(g, font, btx, ry + 6, 44, 18, '판매', bth, busy)
          pushClick(btx, ry + 6, 44, 18, 'sell:' + row.slot)
        }
        // 스크롤 표시 · 위/아래 단추
        if (maxScroll > 0) {
          var sbX = SELL_W - 22
          var upHov = inRect(vx, vy, sbX, 76, 10, 12)
          var dnHov = inRect(vx, vy, sbX, 232, 10, 12)
          fillRect(g, sbX, 76, 10, 168, PC.paper)
          boxBorderP(g, sbX, 76, 10, 168, PC.lineSoft)
          drawCentered(g, font, '▲', sbX + 5, 77, upHov ? PC.sageDeep : PC.inkSoft, false)
          drawCentered(g, font, '▼', sbX + 5, 232, dnHov ? PC.sageDeep : PC.inkSoft, false)
          pushClick(sbX, 76, 10, 12, 'scroll:-1')
          pushClick(sbX, 232, 10, 12, 'scroll:1')
          var trackH = 138
          var thumbH = Math.max(16, Math.round(trackH * SELL_ROWS_VISIBLE / sell.rows.length))
          var thumbY = 90 + Math.round((trackH - thumbH) * (top / maxScroll))
          fillRect(g, sbX + 2, thumbY, 6, thumbH, PC.sage)
          drawCentered(g, font, String(top + 1) + '-' + String(Math.min(sell.rows.length, top + SELL_ROWS_VISIBLE)) + ' / ' + sell.rows.length,
            SELL_W / 2, 247, PC.inkFaint, false)
        }
      }

      // 메시지 줄
      if (sell.msg) {
        var mcol = sell.msgKind === 'err' ? PC.red : PC.sageDeep
        drawScaledLeft(g, font, sell.msg, 18, 254, 1.0, mcol, SELL_W - 36)
      } else {
        drawStr(g, font, '물고기를 누르면 [판매] 버튼으로 한 마리씩, [전체 판매]로 한 번에 팔 수 있어요.', 18, 255, PC.inkFaint, false)
      }

      // 아래 단추 · 계좌 잔액
      var backX = 16
      var backHov = inRect(vx, vy, backX, 276, 78, 20)
      fillRect(g, backX, 276, 78, 20, backHov ? PC.cardHi : PC.card)
      boxBorderP(g, backX, 276, 78, 20, backHov ? PC.sage : PC.line)
      drawCentered(g, font, '← 메뉴로', backX + 39, 282, backHov ? PC.sageDeep : PC.inkSoft, false)
      pushClick(backX, 276, 78, 20, 'back')
      var clX = SELL_W - 16 - 56
      var clHov = inRect(vx, vy, clX, 276, 56, 20)
      fillRect(g, clX, 276, 56, 20, clHov ? PC.cardHi : PC.card)
      boxBorderP(g, clX, 276, 56, 20, clHov ? PC.sage : PC.line)
      drawCentered(g, font, '닫기', clX + 28, 282, clHov ? PC.sageDeep : PC.inkSoft, false)
      pushClick(clX, 276, 56, 20, 'close')
      if (sell.balance >= 0) {
        drawCentered(g, font, '계좌 잔액: ' + F.comma(sell.balance) + '원', SELL_W / 2, 282, PC.inkGold, false)
      }
    } catch (eDraw) {
      logOnce('sell_draw', eDraw)
    } finally {
      try { g.pose().popPose() } catch (ePop) {}
    }
    return clicks
  }
  // 왼쪽 정렬 · 축소 그리기 (긴 안내/스탯 줄을 카드 폭에 맞춘다)
  function drawScaledLeft(g, font, text, x, y, scale, col, maxW) {
    var str = String(text === undefined || text === null ? '' : text)
    if (!str) return
    var w = tw(font, str)
    var sc = Number(scale) || 1
    if (maxW > 0 && w * sc > maxW) sc = maxW / w
    if (sc < 0.45) sc = 0.45
    if (Math.abs(sc - 1) < 0.01) {
      drawStr(g, font, str, Math.round(x), Math.round(y), col, false)
      return
    }
    var pose = null
    var pushed = false
    try {
      pose = g.pose()
      pose.pushPose()
      pushed = true
      pose.translate(x, y, 0)
      pose.scale(sc, sc, 1)
      drawStr(g, font, str, 0, 0, col, false)
    } catch (e1) {
      if (pushed) { try { pose.popPose() } catch (e2) {}; pushed = false }
      drawStr(g, font, fitTextP(font, str, maxW > 0 ? maxW : 9999), x, y, col, false)
    } finally {
      if (pushed) { try { pose.popPose() } catch (e3) {} }
    }
  }

  function openSellScreen() {
    if (!mc || !mc.player) return false
    if (!McScreen) { logOnce('sell_noscreen', 'Screen 클래스를 읽지 못했습니다.'); return false }
    sell.rows = []
    sell.count = 0
    sell.total = 0
    sell.loaded = false
    sell.msg = ''
    sell.msgKind = ''
    sell.scroll = 0
    sell.busyUntil = 0
    sell.balance = -1
    sendSellRequest()
    var scr = new JavaAdapter(McScreen, {
      init() { this.super$init() },
      renderBackground(g, mx, my, partialTick) {},
      render(g, mx, my, partialTick) {
        try { this.super$renderBackground(g, mx, my, partialTick) } catch (e0) {}
        var clicks = []
        try { clicks = drawSellScreen(g, this.font, this.width, this.height, mx, my) } catch (e1) { logOnce('sell_render', e1) }
        this.__sellClicks = clicks
      },
      mouseClicked(mx, my, button) {
        try { if (this.super$mouseClicked(mx, my, button)) return true } catch (eS) {}
        if (button !== 0) return false
        var L = sellLayout(this.width, this.height)
        var vx = (mx - L.ox) / L.k
        var vy = (my - L.oy) / L.k
        var cl = this.__sellClicks || []
        for (var i = cl.length - 1; i >= 0; i--) {
          var a = cl[i]
          if (!a) continue
          if (!(vx >= a.x && vx < a.x + a.w && vy >= a.y && vy < a.y + a.h)) continue
          var act = String(a.action || '')
          if (act === 'close') { playUiClick(0.9); closeSellScreen(); return true }
          if (act === 'back') { playUiClick(0.9); backToMenu(); return true }
          if (act === 'sellall') { doSellAll(); return true }
          if (act === 'scroll:-1') { sell.scroll = clampInt(sell.scroll - 1, 0, sellMaxScroll()); playUiClick(1.0); return true }
          if (act === 'scroll:1') { sell.scroll = clampInt(sell.scroll + 1, 0, sellMaxScroll()); playUiClick(1.0); return true }
          if (act.indexOf('sell:') === 0) {
            var slot = parseInt(act.substring(5), 10)
            doSellSlot(slot)
            return true
          }
          return true
        }
        return false
      },
      mouseScrolled(mx, my, scrollX, scrollY) {
        if (scrollY > 0) sell.scroll = clampInt(sell.scroll - 1, 0, sellMaxScroll())
        else if (scrollY < 0) sell.scroll = clampInt(sell.scroll + 1, 0, sellMaxScroll())
        return true
      },
      keyPressed(keyCode, scanCode, modifiers) {
        if (keyCode === 256) { closeSellScreen(); return true }
        try { return this.super$keyPressed(keyCode, scanCode, modifiers) } catch (eK) { return false }
      },
      removed() { if (sell.screen === this) sell.screen = null },
      isPauseScreen() { return false }
    }, Text.of('물고기 판매'))
    sell.screen = scr
    try {
      mc.setScreen(scr)
      playUiClick(1.05)
      return true
    } catch (eSet) {
      logOnce('sell_open', eSet)
      sell.screen = null
      return false
    }
  }

  try {
    NetworkEvents.dataReceived('fishing:sell_state', function (event) {
      safe('pkt_sell_state', function () { onSellStatePacket(event) })
    })
  } catch (eSellNet) { logOnce('sell_state_reg', eSellNet) }

  // QA·메뉴 카드용 다리 (global 새 키 없이 기존 FishingCore.cli 속성만 채운다)
  try {
    F.cli.openSell = function () { return openSellScreen() }
    F.cli.closeSell = function () { closeSellScreen(); return true }
    F.cli.isSellOpen = function () { return !!(sell.screen && mc.screen === sell.screen) }
    F.cli.sellState = function () {
      return {
        loaded: sell.loaded,
        rows: sell.rows.slice(),
        count: sell.count,
        total: sell.total,
        balance: sell.balance,
        msg: sell.msg,
        msgKind: sell.msgKind,
        scroll: sell.scroll,
        busyUntil: sell.busyUntil
      }
    }
  } catch (eCli) {}

  try {
    console.info(TAG + '클라 v1 준비 완료 — 타이밍 텐션 미니게임 오버레이 · 물고기 툴팁 · 물고기 판매 화면')
  } catch (eI) {}
})()
