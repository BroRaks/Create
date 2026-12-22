// kubejs/client_scripts/RpgMageCast_Client_v1.js
// 🔮 RRPG 법사 원소 캐스팅 — 클라이언트 (v1 · 2026-12-22)
//   필요: startup_scripts/RpgMageCast_Shared_v1.js (채널 · 원소 · 캐스팅 시간 · global.RpgMageCast)
//
// ── 무엇을 하나 ──────────────────────────────────────────────────
//   1) 화면 하단 중앙 컴팩트 "원신풍 캐스팅 바" (RenderGuiEvent$Post · LOW · RRPG 차원 + 캐스팅 중에만)
//        · 어두운 반투명 패널 + 원소색 테두리/상단 라인 + 원소 명(예: "불 원소") · 무기 원소명(예: "불씨의 완드")
//        · 진행 게이지: 원소색 본체 · 밝은 상단 하이라이트 · 흰빛 선두 팁 · 오른쪽 진행 %(0~100%)
//        · 완료 순간 짧은 원소색 섬광(240ms) · 실패(마나 부족/쿨타임)는 붉은 패널로 900ms 표시
//        · 생활 월드(및 RRPG 밖 차원) · GUI 열림 · F1(숨김) 에서는 그리지 않는다.
//   2) 우클릭 시작/해제 동기화 (rrpg:magecast · 양방향)
//        · 서버 'start' → 바 시작 / 'end' → 바 해제(발사면 섬광) / 'fail' → 실패 표시
//        · 캐스팅 중 우클릭(keyUse)을 떼면 { act:'release' } · 화면(GUI)이 열리면 { act:'gui' } 를 서버로 보내
//          서버가 안전 취소한다(마나 미소모). 서버가 매 틱 차원·생존·무기·거리를 다시 확인한다.
//
//   Rhino 규칙: var 만 · 화살표 함수/템플릿 금지 · 8자리 색은 |0 · drawString 시그니처 명시.
(function () {
  var MC = (typeof global !== 'undefined' && global) ? global.RpgMageCast : null
  if (!MC) {
    console.error('[법사캐스팅] RpgMageCast_Shared_v1.js 가 없습니다. 캐스팅 바를 표시하지 않습니다.')
    return
  }
  var TAG = '[법사캐스팅]'
  var DIM = MC.DIM
  var CH = MC.CH
  var POST_EVENT = 'net.neoforged.neoforge.client.event.RenderGuiEvent$Post'

  // 캐스팅 바 배치 — 화면 하단 중앙, 핫바·RRPG 경험치 바 위 (컴팩트)
  var BAR_W = 168
  var BAR_H = 26
  var BAR_BOTTOM = 96
  var FLASH_MS = 240
  var FAIL_SHOW_MS = 900

  var mc = null
  try { mc = Java.loadClass('net.minecraft.client.Minecraft').getInstance() } catch (e0) { mc = null }
  if (!mc) { console.error(TAG + ' Minecraft 인스턴스를 얻지 못했습니다.'); return }

  var SAFE_LOGGED = {}
  function logOnce(label, e) {
    var msg = TAG + ' ' + label + ': ' + e
    if (SAFE_LOGGED[msg]) return
    SAFE_LOGGED[msg] = true
    try { console.error(msg) } catch (e2) {}
  }
  function safe(label, fn) {
    try { return fn() } catch (e) { logOnce(label, e); return undefined }
  }

  // ── 패킷 값 읽기 ─────────────────────────────────────────────────
  function dataNum(d, key, defVal) {
    if (!d) return defVal
    var v = NaN
    try { v = Number(d.getDouble(key)) } catch (e0) { v = NaN }
    if (isNaN(v)) { try { v = Number(d[key]) } catch (e1) { v = NaN } }
    if (isNaN(v)) { try { v = Number(d.getInt(key)) } catch (e2) { v = NaN } }
    return isNaN(v) ? defVal : v
  }
  function dataStr(d, key) {
    if (!d) return ''
    var s = ''
    try { s = String(d.getString(key) || '') } catch (e0) { s = '' }
    if (!s) { try { s = String(d[key] === undefined || d[key] === null ? '' : d[key]) } catch (e1) { s = '' } }
    if (s === 'null' || s === 'undefined') s = ''
    return s
  }

  // ── 현재 차원 (RpgHud_Client 와 같은 판정) ──────────────────────────
  function clientDimId() {
    var out = ''
    try {
      var lv = mc ? mc.level : null
      if (lv) {
        try { out = String(lv.dimension().location()) } catch (e0) { out = '' }
        if (!out || out === 'undefined') {
          try { var d0 = lv.dimension; if (d0 !== undefined && d0 !== null) out = String(d0) } catch (e1) {}
        }
      }
    } catch (e2) {}
    if (out === 'undefined' || out === 'null') out = ''
    return out
  }
  function isRrpgClient() {
    var d = clientDimId()
    return !!d && d.indexOf(DIM) >= 0
  }

  // ── 상태 ─────────────────────────────────────────────────────────
  var cast = null     // { start, total, el, elEn, c1, c2, item, sentRelease, sentGui }
  var flash = null    // { until, c1, c2, fire }
  var fail = null     // { until, text, reason }

  function resetAll() {
    cast = null
    flash = null
    fail = null
  }

  function failTextOf(reason, ms) {
    var r = String(reason || '')
    if (r === 'mana') return '마나 부족 — 필요 ' + ((MC && MC.MANA_COST) ? MC.MANA_COST : 2)
    if (r === 'cooldown') {
      var sec = Math.max(0.1, Math.ceil(Number(ms) / 100) / 10)
      return '쿨타임 ' + sec.toFixed(1) + '초'
    }
    return '시전할 수 없어요'
  }

  function onCastPacket(event) {
    var d = null
    try { d = event.data } catch (e0) { return }
    if (!d) return
    var act = dataStr(d, 'act')
    var now = Date.now()
    if (act === 'start') {
      var ms = dataNum(d, 'ms', MC.CAST_MS)
      if (!(ms > 0)) ms = MC.CAST_MS
      cast = {
        start: now, total: ms,
        el: dataStr(d, 'el') || '마력', elEn: dataStr(d, 'elEn') || 'Arcane',
        c1: Math.floor(dataNum(d, 'c1', 0x9E6BFF)) & 0xFFFFFF,
        c2: Math.floor(dataNum(d, 'c2', 0xE3CCFF)) & 0xFFFFFF,
        item: dataStr(d, 'item'),
        sentRelease: false, sentGui: false
      }
      flash = null
      fail = null
    } else if (act === 'end') {
      if (cast) {
        flash = {
          until: now + FLASH_MS, c1: cast.c1, c2: cast.c2,
          fire: dataStr(d, 'result') === 'fire'
        }
      }
      cast = null
      // 취소로 끝나면 실패 표시는 띄우지 않는다
    } else if (act === 'fail') {
      var reason = dataStr(d, 'reason')
      var fms = dataNum(d, 'ms', MC.FAIL_CD_MS)
      fail = { until: now + Math.max(FAIL_SHOW_MS, fms), text: failTextOf(reason, fms), reason: reason }
      cast = null
      flash = null
    }
  }

  // ── 우클릭 해제 · GUI 열림 동기화 ──────────────────────────────────
  function keyUseDown() {
    var down = false
    try {
      var o = mc ? mc.options : null
      var k = o ? o.keyUse : null
      if (k && typeof k.isDown === 'function') down = !!k.isDown()
    } catch (e1) { down = false }
    return down
  }
  function screenOpen() {
    var open = false
    try { open = mc ? (mc.screen != null) : false } catch (e1) { open = false }
    return !!open
  }
  function sendAct(obj) {
    try {
      if (mc && mc.player && typeof mc.player.sendData === 'function') {
        mc.player.sendData(CH, obj)
        return true
      }
    } catch (e1) { logOnce('send', e1) }
    return false
  }
  function onClientTick() {
    if (!mc || !mc.player) return
    if (!cast) return
    if (!isRrpgClient()) { cast = null; return }
    // GUI(인벤토리·ESC 등)가 열리면 서버에 안전 취소 요청
    if (screenOpen()) {
      if (!cast.sentGui) {
        cast.sentGui = true
        sendAct({ act: 'gui' })
      }
      return
    }
    // 우클릭을 떼면(캐스팅 완료 전) 서버에 취소 요청 — 짧게 클릭한 경우에도 해제가 반영된다
    if (!keyUseDown() && !cast.sentRelease) {
      cast.sentRelease = true
      sendAct({ act: 'release' })
    }
  }

  // ── 그리기 도우미 ────────────────────────────────────────────────
  function evGui(e) {
    try { if (e && typeof e.getGuiGraphics === 'function') return e.getGuiGraphics() } catch (x) {}
    try { if (e && e.guiGraphics) return e.guiGraphics } catch (x2) {}
    return null
  }
  function screenSize(g) {
    var sw = 0, sh = 0
    try {
      if (g && typeof g.guiWidth === 'function') { sw = Number(g.guiWidth()); sh = Number(g.guiHeight()) }
    } catch (e0) {}
    if (!(sw > 0) || !(sh > 0)) {
      try {
        var win = mc.getWindow()
        if (win) { sw = Number(win.getGuiScaledWidth()); sh = Number(win.getGuiScaledHeight()) }
      } catch (e1) {}
    }
    if (!(sw > 0)) sw = 480
    if (!(sh > 0)) sh = 270
    return { w: sw, h: sh }
  }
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
  var widthCache = {}
  var widthCacheN = 0
  function strWidth(font, text) {
    var s = String(text === undefined || text === null ? '' : text)
    var v = widthCache[s]
    if (v !== undefined) return v
    var w = 0
    try { w = Number(font.width(s)) } catch (e) { w = s.length * 6 }
    if (!isFinite(w)) w = s.length * 6
    if (widthCacheN > 400) { widthCache = {}; widthCacheN = 0 }
    widthCache[s] = w
    widthCacheN++
    return w
  }
  function drawCentered(g, font, text, cx, y, color, shadow) {
    var w = strWidth(font, text)
    drawStr(g, font, text, Math.round(cx - w / 2), y, color, shadow)
  }
  function argb(a, hex) {
    var aa = Math.round(Number(a) || 0)
    if (aa < 0) aa = 0
    if (aa > 255) aa = 255
    return ((aa << 24) | (Math.floor(Number(hex) || 0) & 0xFFFFFF)) | 0
  }

  // ── 캐스팅 바 ────────────────────────────────────────────────────
  function drawActive(g, font, px, py, now) {
    var c1 = cast.c1 & 0xFFFFFF
    var c2 = cast.c2 & 0xFFFFFF
    var progress = (now - cast.start) / cast.total
    if (!(progress >= 0)) progress = 0
    if (progress > 1) progress = 1
    // 패널 — 원소색 1px 테두리 + 어두운 반투명 몸통 + 상단 밝은 라인
    fillRect(g, px - 1, py - 1, BAR_W + 2, BAR_H + 2, argb(190, c1))
    fillRect(g, px, py, BAR_W, BAR_H, argb(228, 0x0C0B15))
    fillRect(g, px, py, BAR_W, 1, argb(235, c2))
    fillRect(g, px, py, 3, BAR_H, argb(210, c1))
    // 모서리 원소색 틱 — 원신풍 장식
    fillRect(g, px - 1, py - 1, 4, 2, argb(255, c2))
    fillRect(g, px + BAR_W - 3, py - 1, 4, 2, argb(255, c2))
    fillRect(g, px - 1, py + BAR_H - 1, 4, 2, argb(255, c2))
    fillRect(g, px + BAR_W - 3, py + BAR_H - 1, 4, 2, argb(255, c2))
    // 1줄 — 원소명(원소색) · 무기 원소명(크림) ... 진행 %
    var elText = cast.el + ' 원소'
    drawStr(g, font, elText, px + 9, py + 5, argb(255, c2), true)
    if (cast.item) {
      var iw = strWidth(font, elText) + 5
      drawStr(g, font, '· ' + cast.item, px + 9 + iw, py + 5, argb(235, 0xC9C2B2), true)
    }
    var pctText = Math.round(progress * 100) + '%'
    var pw = strWidth(font, pctText)
    drawStr(g, font, pctText, px + BAR_W - 8 - pw, py + 5, argb(255, 0xF4F1EA), true)
    // 2줄 — 진행 게이지
    var bx = px + 8, by = py + 17, bw = BAR_W - 16, bh = 5
    fillRect(g, bx - 1, by - 1, bw + 2, bh + 2, argb(230, 0x16141F))
    fillRect(g, bx, by, bw, bh, argb(255, 0x1D1A2B))
    var fillW = Math.round(bw * progress)
    if (fillW > 0) {
      fillRect(g, bx, by, fillW, bh, argb(255, c1))
      fillRect(g, bx, by, fillW, 2, argb(160, c2))
      // 선두 빛 팁
      var tipW = fillW >= 6 ? 3 : fillW
      fillRect(g, bx + fillW - tipW, by - 1, tipW, bh + 2, argb(240, 0xFFFFFF))
      fillRect(g, bx + fillW - tipW - 1, by + 1, 1, bh - 2, argb(220, c2))
    }
  }
  function drawFlash(g, px, py, now) {
    if (!flash || !(flash.until > now) || !flash.fire) return
    var k = (flash.until - now) / FLASH_MS
    if (k < 0) k = 0
    if (k > 1) k = 1
    var a = Math.round(120 + 135 * k)
    var bx = px + 8, by = py + 17, bw = BAR_W - 16
    fillRect(g, bx, by, bw, 5, argb(a, flash.c1))
    fillRect(g, bx, by, bw, 2, argb(Math.round(160 + 95 * k), flash.c2))
    fillRect(g, bx, by + 1, bw, 1, argb(Math.round(200 * k), 0xFFFFFF))
  }
  function drawFail(g, font, px, py) {
    fillRect(g, px - 1, py - 1, BAR_W + 2, BAR_H + 2, argb(220, 0xC9363B))
    fillRect(g, px, py, BAR_W, BAR_H, argb(232, 0x140C10))
    fillRect(g, px, py, BAR_W, 1, argb(220, 0xFF8A80))
    var text = fail.text
    drawCentered(g, font, text, px + BAR_W / 2, py + 9, argb(255, 0xFFB3AC), true)
  }
  function onRender(event) {
    var g = evGui(event)
    if (!g) return
    if (!mc || !mc.player || !mc.level) return
    if (screenOpen()) return
    try { if (mc.options && mc.options.hideGui) return } catch (eH) {}
    if (!isRrpgClient()) return
    var now = Date.now()
    var hasCast = !!cast
    var hasFlash = !!(flash && flash.fire && flash.until > now)
    var hasFail = !!(fail && fail.until > now)
    if (!hasCast && !hasFlash && !hasFail) return
    var font = null
    try { font = mc.font } catch (eF) { font = null }
    if (!font) return
    var size = screenSize(g)
    var px = Math.floor((size.w - BAR_W) / 2)
    var py = size.h - BAR_BOTTOM
    if (hasCast) drawActive(g, font, px, py, now)
    else if (hasFail) drawFail(g, font, px, py)
    else if (hasFlash) drawFlash(g, px, py, now)
  }

  // ── 이벤트 등록 ──────────────────────────────────────────────────
  try {
    NetworkEvents.dataReceived(CH, function (event) {
      safe('packet', function () { onCastPacket(event) })
    })
  } catch (eReg1) { console.error(TAG + ' ' + CH + ' 등록 실패: ' + eReg1) }

  try {
    if (typeof ClientEvents !== 'undefined' && ClientEvents && typeof ClientEvents.tick === 'function') {
      ClientEvents.tick(function () { safe('tick', function () { onClientTick() }) })
    }
  } catch (eReg2) { console.error(TAG + ' ClientEvents.tick 등록 실패: ' + eReg2) }

  try {
    if (typeof ClientEvents !== 'undefined' && ClientEvents && typeof ClientEvents.loggedIn === 'function') {
      ClientEvents.loggedIn(function () { resetAll() })
    }
  } catch (eReg3) {}
  try {
    if (typeof ClientEvents !== 'undefined' && ClientEvents && typeof ClientEvents.loggedOut === 'function') {
      ClientEvents.loggedOut(function () { resetAll() })
    }
  } catch (eReg4) {}

  function registerRender() {
    try {
      NativeEvents.onEvent('LOW', POST_EVENT, function (event) {
        safe('render', function () { onRender(event) })
      })
      return true
    } catch (e1) {
      try {
        NativeEvents.onEvent(POST_EVENT, function (event) {
          safe('render', function () { onRender(event) })
        })
        return true
      } catch (e2) {
        console.error(TAG + ' RenderGuiEvent$Post 등록 실패: ' + e2)
        return false
      }
    }
  }
  registerRender()

  // ── QA·다른 스크립트용 다리 (새 global 키 없이 기존 MC.cli 속성만 채운다) ──
  try {
    MC.cli = {
      CH: CH,
      BAR_W: BAR_W,
      BAR_H: BAR_H,
      BAR_BOTTOM: BAR_BOTTOM,
      onCastPacket: onCastPacket,
      onClientTick: onClientTick,
      onRender: onRender,
      isRrpgClient: isRrpgClient,
      failTextOf: failTextOf,
      stateOf: function () {
        return {
          casting: !!cast,
          cast: cast,
          flash: flash,
          fail: fail
        }
      },
      resetAll: resetAll
    }
  } catch (eCli) {}

  console.info(TAG + ' 클라 준비 완료 — 원신풍 캐스팅 바(하단 중앙 · 원소색 진행 게이지 · % · 무기 원소명) · 우클릭 해제/GUI 취소 동기화(' + CH + ')')
})()
