// kubejs/client_scripts/Chunk_Client_v1.js
// 필요: kubejs/startup_scripts/Chunk_Shared_v1.js + 서버의 Chunk_Server_v1.js
//        kubejs/assets/kubejs/textures/gui/chunk_parchment/*.png
//
// 영토 보호 화면 (다크 베이지 & 올리브 카드형 · 2026-12-18 리뉴얼) — /청크
//   · 바깥 틀 #C5B9A1 매트 다크 베이지 · 외곽 #4A4232 · 내부 라운드 카드 #D6CCB7
//     활성/점령 세이지 올리브 #506B3E · 강제 로드 앰버/골드 · 타인 뮤트 테라코타 #B8968A · 글자 #2E2A22
//     (인벤토리 · 우편함 · ESC · 프로필 · 상점 · 출석과 같은 팔레트 · 독립 창이라 9탭 사이드바 없음)
//   · 헤더: 영토 보호 (FTB Chunks) · 서버/파티/보호 칩 · 점령·포스로드 프로그레스 · 설정·도움말·닫기
//   · 좌  : 확대·축소·새로고침·내 위치 + 15x15 청크 지도(지형색 4분할 · 영토/포스로드 · 플레이어 화살표) + 범례
//   · 우  : 클릭 모드 선택 · 파티 권한 설정 · 영역 관리(확인 창)
//   · 클릭: 점령/해제 · Shift+클릭: 청크 로드 · Ctrl+클릭: 다중 선택(영역) · 휠: 확대/축소 · 우클릭 끌기: 이동
//   · 텍스처 43장은 4배 슈퍼샘플 → 설계 px×2 PNG (생성기: work/chunk_parchment_art/build.py)
//   · 텍스처가 없거나 blit 이 실패하면 그 조각만 fill 그리기로 폴백한다.
//
// Rhino 규칙: var 만 사용, 8자리 색은 |0, blit 은 11인자, drawString 은 시그니처 명시.
(() => {
  var S = global.ChunkCore
  if (!S) {
    console.error('[청크] kubejs/startup_scripts/Chunk_Shared_v1.js 가 없습니다. 파일을 넣고 게임을 "재시작"하세요.')
    return
  }
  var logTag = '[청크] '
  var L = S.LAYOUT
  var CH = S.CH
  var REL = S.REL

  // ── 다크 베이지 & 올리브 팔레트 (인벤토리 · 우편함 · ESC · 프로필 · 상점 · 출석과 같은 값) ──
  var C = {
    bg: (0xFFC9BDA6 | 0), bg2: (0xFFD2C7B0 | 0),
    card: (0xFFD6CCB7 | 0), cardHi: (0xFFE2D9C8 | 0),
    line: (0xFF6E6654 | 0), lineHi: (0xFF4A4232 | 0),
    txt: (0xFF2E2A22 | 0), txtDim: (0xFF57503F | 0), txtFaint: (0xFF7C7361 | 0),
    sky: (0xFF506B3E | 0), skyHi: (0xFF3D5A2C | 0), skyDk: (0xFF33462A | 0),
    gold: (0xFF8A5C1C | 0), goldHi: (0xFF7A5214 | 0), goldDk: (0xFF5A3D16 | 0),
    green: (0xFF41692F | 0), red: (0xFFA1453C | 0),
    white: (0xFFFFF8E6 | 0), cream: (0xFFF4F1EA | 0),
    shade: (0x55000000 | 0), shade2: (0x33000000 | 0),
    grid: (0x343F372A | 0),
    tintMine: (0x995C7E45 | 0), tintForce: (0x99C9933E | 0),
    tintAlly: (0x994E8A74 | 0), tintOther: (0x99B07E70 | 0)
  }

  // ── 텍스처 — assets/kubejs/textures/gui/chunk_parchment/ (설계 px × 2) ──
  var CP = 'kubejs:textures/gui/chunk_parchment/'
  var TEX = {
    window: CP + 'window.png', shadow: CP + 'shadow.png', panel: CP + 'panel.png',
    barTrack: CP + 'bar_track.png', barSky: CP + 'bar_fill_sky.png', barGold: CP + 'bar_fill_gold.png',
    btnOff: CP + 'btn_off.png', btnHover: CP + 'btn_hover.png', btnSky: CP + 'btn_sky.png', btnGold: CP + 'btn_gold.png',
    checkOn: CP + 'check_on.png', checkOff: CP + 'check_off.png',
    pin: CP + 'pin_sky.png', anchor: CP + 'anchor_gold.png', flag: CP + 'flag_ally.png', person: CP + 'person_other.png',
    ring: CP + 'ring_cell.png', iconMap: CP + 'icon_map.png', tooltip: CP + 'tooltip.png', chip: CP + 'chip.png',
    hatchSky: CP + 'hatch_sky.png', hatchGold: CP + 'hatch_gold.png', glowSky: CP + 'glow_sky.png', glowGold: CP + 'glow_gold.png',
    icPlus: CP + 'ic_plus.png', icMinus: CP + 'ic_minus.png', icRefresh: CP + 'ic_refresh.png', icLocate: CP + 'ic_locate.png',
    icGear: CP + 'ic_gear.png', icHelp: CP + 'ic_help.png', icClose: CP + 'ic_close.png',
    pinInk: CP + 'pin_ink.png', pinCream: CP + 'pin_cream.png', anchorInk: CP + 'anchor_ink.png', anchorCream: CP + 'anchor_cream.png',
    arrow_0: CP + 'arrow_0.png', arrow_1: CP + 'arrow_1.png', arrow_2: CP + 'arrow_2.png', arrow_3: CP + 'arrow_3.png',
    arrow_4: CP + 'arrow_4.png', arrow_5: CP + 'arrow_5.png', arrow_6: CP + 'arrow_6.png', arrow_7: CP + 'arrow_7.png'
  }
  // TEX_SIZE 는 PNG 픽셀 크기와 반드시 같다 (11인자 blit 의 texW/texH)
  var TEX_SIZE = {
    window: [912, 524], shadow: [944, 556], panel: [128, 128],
    barTrack: [190, 16], barSky: [190, 16], barGold: [190, 16],
    btnOff: [190, 36], btnHover: [190, 36], btnSky: [190, 36], btnGold: [190, 36],
    checkOn: [18, 18], checkOff: [18, 18],
    pin: [24, 28], anchor: [24, 24], flag: [22, 26], person: [22, 24], ring: [28, 28],
    iconMap: [44, 44], tooltip: [96, 96], chip: [96, 28],
    hatchSky: [22, 22], hatchGold: [22, 22], glowSky: [40, 40], glowGold: [40, 40],
    icPlus: [24, 24], icMinus: [24, 24], icRefresh: [24, 24], icLocate: [24, 24],
    icGear: [24, 24], icHelp: [24, 24], icClose: [24, 24],
    pinInk: [16, 20], pinCream: [16, 20], anchorInk: [18, 18], anchorCream: [18, 18],
    arrow_0: [28, 28], arrow_1: [28, 28], arrow_2: [28, 28], arrow_3: [28, 28],
    arrow_4: [28, 28], arrow_5: [28, 28], arrow_6: [28, 28], arrow_7: [28, 28]
  }
  var W = L.W
  var H = L.H
  var GN = L.GRID.n
  var CELL = L.GRID.cell

  var mc = null
  try { mc = Java.loadClass('net.minecraft.client.Minecraft').getInstance() } catch (e0) { mc = null }
  if (!mc) {
    console.error(logTag + 'Minecraft 인스턴스를 얻지 못했습니다.')
    return
  }
  var McScreen = null
  try { McScreen = Java.loadClass('net.minecraft.client.gui.screens.Screen') } catch (e1) { McScreen = null }
  if (!McScreen) {
    console.error(logTag + 'Screen 클래스를 읽지 못했습니다.')
    return
  }
  var McRL = null
  try { McRL = Java.loadClass('net.minecraft.resources.ResourceLocation') } catch (e2) { McRL = null }
  var McSimpleSound = null
  try { McSimpleSound = Java.loadClass('net.minecraft.client.resources.sounds.SimpleSoundInstance') } catch (e3) { McSimpleSound = null }
  var McSoundEvents = null
  try { McSoundEvents = Java.loadClass('net.minecraft.sounds.SoundEvents') } catch (e4) { McSoundEvents = null }
  var McInputConstants = null
  try { McInputConstants = Java.loadClass('com.mojang.blaze3d.platform.InputConstants') } catch (e5) { McInputConstants = null }

  // ══════════════════════════════════════════════════════════════
  // 텍스처
  // ══════════════════════════════════════════════════════════════
  var texCache = {}
  var rlCache = {}
  function texRL(name) {
    if (rlCache[name] !== undefined) return rlCache[name]
    var rl = null
    try {
      var path = TEX[name]
      if (path && McRL) {
        if (typeof McRL.parse === 'function') rl = McRL.parse(path)
        else rl = new McRL(path)
      }
    } catch (e) { rl = null }
    rlCache[name] = rl
    return rl
  }

  function texReady(name) {
    if (texCache[name] !== undefined) return texCache[name]
    var ok = false
    try {
      var rl = texRL(name)
      if (rl && mc && typeof mc.getResourceManager === 'function') {
        var res = mc.getResourceManager().getResource(rl)
        if (res) ok = (typeof res.isPresent === 'function') ? !!res.isPresent() : !!res
      }
    } catch (e2) { ok = false }
    texCache[name] = ok
    return ok
  }

  function blitTex(g, name, x, y, w, h) {
    if (!(w > 0) || !(h > 0)) return false
    if (!texReady(name)) return false
    var rl = texRL(name)
    if (!rl) return false
    var sz = TEX_SIZE[name] || [64, 64]
    var x0 = Math.round(x)
    var y0 = Math.round(y)
    var w0 = Math.round(w)
    var h0 = Math.round(h)
    var tw = Math.round(sz[0])
    var th = Math.round(sz[1])
    try {
      g.blit(rl, x0, y0, w0, h0, 0, 0, tw, th, tw, th)
      return true
    } catch (e1) {}
    return false
  }

  // 9-슬라이스 — 모서리는 원본 그대로, 변만 늘린다
  function blitNine(g, name, x, y, w, h, bsrc, bdst) {
    if (!(w > 0) || !(h > 0)) return false
    if (!texReady(name)) return false
    var rl = texRL(name)
    if (!rl) return false
    var sz = TEX_SIZE[name] || [64, 64]
    var tw = Math.round(sz[0])
    var th = Math.round(sz[1])
    var x0 = Math.round(x)
    var y0 = Math.round(y)
    var w0 = Math.round(w)
    var h0 = Math.round(h)
    var b = Math.max(2, Math.round(bdst || 6))
    var bs = Math.max(2, Math.round(bsrc || b * 2))
    if (w0 < b * 3 + 2 || h0 < b * 3 + 2) return blitTex(g, name, x0, y0, w0, h0)
    if (bs * 2 > tw || bs * 2 > th) return blitTex(g, name, x0, y0, w0, h0)
    var xs = [x0, x0 + b, x0 + w0 - b]
    var ws = [b, w0 - b * 2, b]
    var us = [0, bs, tw - bs]
    var uw = [bs, tw - bs * 2, bs]
    var ys = [y0, y0 + b, y0 + h0 - b]
    var hs = [b, h0 - b * 2, b]
    var vs = [0, bs, th - bs]
    var vh = [bs, th - bs * 2, bs]
    try {
      for (var rr = 0; rr < 3; rr++) {
        for (var cc = 0; cc < 3; cc++) {
          if (ws[cc] <= 0 || hs[rr] <= 0) continue
          g.blit(rl, xs[cc], ys[rr], ws[cc], hs[rr], us[cc], vs[rr], uw[cc], vh[rr], tw, th)
        }
      }
      return true
    } catch (eNine) {}
    return blitTex(g, name, x0, y0, w0, h0)
  }

  function safe(label, fn) {
    try { return fn() } catch (e) {
      console.error(logTag + label + ': ' + e)
      return undefined
    }
  }

  // ══════════════════════════════════════════════════════════════
  // 그리기 도구
  // ══════════════════════════════════════════════════════════════
  function fillRect(g, x, y, w, h, col) {
    var ww = Math.round(Number(w) || 0)
    var hh = Math.round(Number(h) || 0)
    if (!(ww > 0) || !(hh > 0)) return false
    var x0 = Math.round(Number(x) || 0)
    var y0 = Math.round(Number(y) || 0)
    g.fill(x0, y0, x0 + ww, y0 + hh, col)
    return true
  }

  function boxBorder(g, x, y, w, h, col) {
    if (!(w > 0) || !(h > 0)) return
    fillRect(g, x, y, w, 1, col)
    fillRect(g, x, y + h - 1, w, 1, col)
    fillRect(g, x, y, 1, h, col)
    fillRect(g, x + w - 1, y, 1, h, col)
  }

  function mixColor(c1, c2, t) {
    var a1 = (c1 >> 24) & 0xFF
    var r1 = (c1 >> 16) & 0xFF
    var g1 = (c1 >> 8) & 0xFF
    var b1 = c1 & 0xFF
    var a2 = (c2 >> 24) & 0xFF
    var r2 = (c2 >> 16) & 0xFF
    var g2 = (c2 >> 8) & 0xFF
    var b2 = c2 & 0xFF
    var k = Math.max(0, Math.min(1, Number(t) || 0))
    var a = Math.round(a1 + (a2 - a1) * k)
    var r = Math.round(r1 + (r2 - r1) * k)
    var gg = Math.round(g1 + (g2 - g1) * k)
    var b = Math.round(b1 + (b2 - b1) * k)
    return ((a << 24) | (r << 16) | (gg << 8) | b) | 0
  }

  function vgrad(g, x, y, w, h, top, bot) {
    var hh = Math.round(Number(h) || 0)
    if (!(hh > 0)) return
    var step = 2
    for (var i = 0; i < hh; i += step) {
      var t = hh <= step ? 0 : i / hh
      var band = Math.min(step, hh - i)
      fillRect(g, x, y + i, w, band, mixColor(top, bot, t))
    }
  }

  var DRAW_STR_SIG = 'drawString(net.minecraft.client.gui.Font,java.lang.String,int,int,int,boolean)'

  function drawStr(g, font, text, x, y, color, shadow) {
    var s = String(text === undefined || text === null ? '' : text)
    if (!s) return
    var x0 = Math.round(x)
    var y0 = Math.round(y)
    var sh = !!shadow
    try {
      if (typeof g[DRAW_STR_SIG] === 'function') {
        g[DRAW_STR_SIG](font, s, x0, y0, (color | 0), sh)
        return
      }
    } catch (e0) {}
    try {
      g.drawString(font, s, x0, y0, (color | 0), sh)
      return
    } catch (e1) {}
    try { g.drawString(font, s, x0, y0, (color | 0)) } catch (e2) {}
  }

  var widthCache = {}
  var widthCacheCount = 0
  function strW(font, text) {
    var s = String(text === undefined || text === null ? '' : text)
    var v = widthCache[s]
    if (v !== undefined) return v
    var w = 0
    try { w = font.width(s) } catch (e) { w = s.length * 6 }
    if (widthCacheCount > 512) { widthCache = {}; widthCacheCount = 0 }
    widthCache[s] = w
    widthCacheCount++
    return w
  }

  function fitText(font, text, maxW) {
    var s = String(text === undefined || text === null ? '' : text)
    if (maxW <= 0) return ''
    if (strW(font, s) <= maxW) return s
    var out = s
    while (out.length > 1 && strW(font, out + '..') > maxW) out = out.substring(0, out.length - 1)
    return out + '..'
  }

  function drawCenter(g, font, text, cx, y, color, shadow) {
    var s = String(text === undefined || text === null ? '' : text)
    drawStr(g, font, s, Math.round(cx - strW(font, s) / 2), y, color, shadow)
  }

  function drawRight(g, font, text, right, y, color, shadow) {
    var s = String(text === undefined || text === null ? '' : text)
    drawStr(g, font, s, Math.round(right - strW(font, s)), y, color, shadow)
  }

  function drawScaled(g, font, text, x, y, scale, color, shadow) {
    var s = String(text === undefined || text === null ? '' : text)
    if (!s) return
    try {
      g.pose().pushPose()
      g.pose().translate(x, y, 0)
      g.pose().scale(scale, scale, 1)
      drawStr(g, font, s, 0, 0, color, shadow)
      g.pose().popPose()
    } catch (e) {
      try { g.pose().popPose() } catch (e2) {}
      drawStr(g, font, s, x, y, color, shadow)
    }
  }

  function hit(mx, my, x, y, w, h) {
    return mx >= x && mx < x + w && my >= y && my < y + h
  }

  function fmtNum(n) {
    var v = Math.floor(Number(n) || 0)
    if (v < 0) return '-' + fmtNum(-v)
    var s = String(v)
    var out = ''
    var c = 0
    for (var i = s.length - 1; i >= 0; i--) {
      out = s.charAt(i) + out
      c++
      if (c % 3 === 0 && i > 0) out = ',' + out
    }
    return out
  }

  // ══════════════════════════════════════════════════════════════
  // 상태
  // ══════════════════════════════════════════════════════════════
  var LAY = { k: 1, ox: 0, oy: 0 }
  var currentScreen = null
  var frameNow = 0
  var openPendingUntil = 0
  var clickPool = []
  var clickCount = 0

  var st = {
    ready: 0,
    cx: 0, cz: 0, span: 15, spanIdx: 1,
    cols: null,          // 900색 int 배열
    claims: null,        // 225 char
    force: null,         // 225 char
    names: [], rels: [],
    claimed: 0, maxClaim: 0, forceCount: 0, maxForce: 0,
    bypass: 0, party: '', perms: [0, 0, 0, 0, 0],
    px: 0, pz: 0,
    have: false
  }
  var clickMode = 0      // 0 = 점령/해제 · 1 = 청크 로드
  var selection = {}
  var selectionCount = 0
  var hoverCell = -1
  var confirmKind = ''
  var msgText = ''
  var msgOk = true
  var msgAt = 0
  var busy = 0
  var lastStateAt = 0        // 마지막으로 서버 상태(chunk:open)를 받은 시각 — 응답 감시용
  var hbScreen = null
  var hbOpenedAt = 0
  var hbLastSent = 0

  function addClick(x, y, w, h, kind, id) {
    var a = clickPool[clickCount]
    if (!a) {
      a = { x: 0, y: 0, w: 0, h: 0, kind: '', id: '' }
      clickPool.push(a)
    }
    a.x = x; a.y = y; a.w = w; a.h = h; a.kind = kind; a.id = id || ''
    clickCount++
  }

  function notify(kindKey) {
    try {
      var ev = null
      if (McSoundEvents && McSimpleSound) {
        if (kindKey === 'click') ev = McSoundEvents.UI_BUTTON_CLICK
        else if (kindKey === 'ok') ev = McSoundEvents.NOTE_BLOCK_PLING
        else if (kindKey === 'err') ev = McSoundEvents.NOTE_BLOCK_BASS
        if (ev) {
          var inst = McSimpleSound.create(ev, 0.9, kindKey === 'err' ? 0.8 : 1.0)
          mc.getSoundManager().play(inst)
        }
      }
    } catch (e) {}
  }

  function sendAct(obj) {
    var p = mc.player
    if (!p) return
    var payload = {
      cx: st.cx, cz: st.cz, span: st.span
    }
    for (var k in obj) payload[k] = obj[k]
    try { p.sendData(CH.ACT, payload) } catch (e) {
      console.error(logTag + '요청 전송 실패: ' + e)
    }
  }

  function requestRefresh() {
    sendAct({ act: 'refresh' })
  }

  // ══════════════════════════════════════════════════════════════
  // 데이터 해석
  // ══════════════════════════════════════════════════════════════
  function dStr(d, key) {
    if (!d) return ''
    var v = ''
    try { v = String(d.getString(key)) } catch (e) { v = '' }
    if (v === 'null' || v === 'undefined') v = ''
    return v
  }

  function dNum(d, key) {
    if (!d) return 0
    var v = 0
    try { v = Number(d.getInt(key)) } catch (e0) {
      try { v = Number(d.getDouble(key)) } catch (e1) { v = 0 }
    }
    if (!isFinite(v)) v = 0
    return Math.floor(v)
  }

  function parseColors(hex) {
    var n = GN * GN * 4
    var out = new Array(n)
    var s = String(hex || '')
    for (var i = 0; i < n; i++) {
      var off = i * 6
      if (off + 6 > s.length) { out[i] = 0x5A6B58; continue }
      var v = parseInt(s.substring(off, off + 6), 16)
      if (!isFinite(v)) v = 0x5A6B58
      out[i] = v
    }
    return out
  }

  function applyData(d) {
    if (!d) return
    st.ready = dNum(d, 'ready')
    var span = dNum(d, 'span')
    if (span > 0) {
      st.span = span
      st.spanIdx = S.spanIndex(span)
    }
    st.cx = dNum(d, 'cx')
    st.cz = dNum(d, 'cz')
    var cols = dStr(d, 'cols')
    st.cols = parseColors(cols)
    st.claims = dStr(d, 'claims')
    st.force = dStr(d, 'force')
    var names = dStr(d, 'teams')
    var rels = dStr(d, 'rels')
    st.names = names ? names.split('|') : []
    st.rels = rels ? rels.split('|') : []
    st.claimed = dNum(d, 'claimed')
    st.maxClaim = dNum(d, 'maxClaim')
    st.forceCount = dNum(d, 'forceCount')
    st.maxForce = dNum(d, 'maxForce')
    st.bypass = dNum(d, 'bypass')
    st.party = dStr(d, 'party')
    var ps = dStr(d, 'perms')
    var parts = ps ? ps.split(',') : []
    for (var i = 0; i < 5; i++) st.perms[i] = parts.length > i ? (parseInt(parts[i], 10) || 0) : 0
    st.px = dNum(d, 'px')
    st.pz = dNum(d, 'pz')
    st.have = true
    busy = 0
    lastStateAt = Date.now()
    var m = dStr(d, 'msg')
    if (m) {
      msgText = m
      msgOk = dNum(d, 'msgOk') !== 0
      msgAt = Date.now()
      notify(msgOk ? 'ok' : 'err')
    }
  }

  function claimAt(i, j) {
    if (!st.claims) return '0'
    var k = j * GN + i
    if (k < 0 || k >= st.claims.length) return '0'
    return st.claims.charAt(k)
  }

  function forceAt(i, j) {
    if (!st.force) return '0'
    var k = j * GN + i
    if (k < 0 || k >= st.force.length) return '0'
    return st.force.charAt(k)
  }

  var B36 = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ'

  function relOf(ch) {
    if (!ch || ch === '0') return REL.NONE
    var idx = B36.indexOf(ch)
    if (idx <= 0) return REL.NONE
    var r = st.rels.length >= idx ? parseInt(st.rels[idx - 1], 10) : 3
    if (!isFinite(r) || r < 1 || r > 3) r = 3
    return r
  }

  function nameOf(ch) {
    if (!ch || ch === '0') return ''
    var idx = B36.indexOf(ch)
    if (idx <= 0 || st.names.length < idx) return ''
    return String(st.names[idx - 1] || '')
  }

  // ══════════════════════════════════════════════════════════════
  // 레이아웃 · 배치
  // ══════════════════════════════════════════════════════════════
  function layout(sw, sh) {
    var k = 1
    var availW = sw - 8
    var availH = sh - 8
    if (W > availW || H > availH) {
      k = Math.min(availW / W, availH / H)
      if (k < 0.5) k = 0.5
    }
    LAY.k = k
    LAY.ox = Math.round((sw - W * k) / 2)
    LAY.oy = Math.round((sh - H * k) / 2)
    return LAY
  }

  function gridX(i) { return L.GRID.x + i * CELL }
  function gridY(j) { return L.GRID.y + j * CELL }

  function permRowY(i) { return L.PERM_ROW0 + i * L.PERM_ROW_H }

  // 관전 모드·투명 상태면 청크 지도에 내 위치 표시를 그리지 않는다
  function isSelfHiddenOnMap() {
    var p = null
    var hidden = false
    try { p = mc ? mc.player : null } catch (e0) { p = null }
    if (!p) return false
    try { if (typeof p.isSpectator === 'function' && p.isSpectator()) hidden = true } catch (e1) { }
    try { if (!hidden && typeof p.isInvisible === 'function' && p.isInvisible()) hidden = true } catch (e2) { }
    return hidden
  }

  // 플레이어의 지도 위 위치 (GUI 좌표)
  function playerMapPos() {
    var px = st.px
    var pz = st.pz
    try {
      if (mc.player) {
        px = Number(mc.player.getX())
        pz = Number(mc.player.getZ())
      }
    } catch (e) {}
    var chunkF = px / 16
    var chunkFz = pz / 16
    var left = st.cx - st.span / 2
    var top = st.cz - st.span / 2
    var sx = L.GRID.x + (chunkF - left) * (GN * CELL / st.span)
    var sy = L.GRID.y + (chunkFz - top) * (GN * CELL / st.span)
    return { x: sx, y: sy }
  }

  // ══════════════════════════════════════════════════════════════
  // 창 · 헤더
  // ══════════════════════════════════════════════════════════════
  function drawWindow(g, font) {
    var ox = Math.round(-LAY.ox / LAY.k)
    var oy = Math.round(-LAY.oy / LAY.k)
    var overW = Math.round((LAY.ox / LAY.k) * 2 + W)
    var overH = Math.round((LAY.oy / LAY.k) * 2 + H)
    fillRect(g, ox, oy, overW, overH, (0x40000000 | 0))
    if (!blitTex(g, 'shadow', -8, -8, W + 16, H + 16)) fillRect(g, 2, 3, W, H, C.shade)
    if (!blitTex(g, 'window', 0, 0, W, H)) {
      vgrad(g, 0, 0, W, H, C.card, C.bg)
      boxBorder(g, 0, 0, W, H, C.line)
    }
  }

  function serverLabel() {
    var s = ''
    try {
      var sd = mc.getCurrentServer()
      if (sd) s = String(sd.name)
    } catch (e) {}
    if (!s) s = mc.hasSingleplayerServer && mc.hasSingleplayerServer() ? '싱글 플레이' : '싱글 플레이'
    return s
  }

  function drawChip(g, font, x, y, text, color, dotColor) {
    var w = strW(font, text) + 12
    if (dotColor) w += 7
    if (!blitNine(g, 'chip', x, y, w, 12, 10, 3)) {
      fillRect(g, x, y, w, 12, C.cardHi)
      boxBorder(g, x, y, w, 12, C.line)
    }
    var tx = x + 5
    if (dotColor) {
      fillRect(g, tx, y + 4, 4, 4, dotColor)
      tx += 7
    }
    drawStr(g, font, text, tx, y + 2, color, false)
    return w
  }

  function drawBar(g, font, x, y, label, value, cur, max, fillTex) {
    drawStr(g, font, label, x, y - 12, C.txtDim, false)
    drawRight(g, font, value, x + L.BAR1.w, y - 12, C.txt, false)
    if (!blitNine(g, 'barTrack', x, y, L.BAR1.w, L.BAR1.h, 8, 4)) {
      fillRect(g, x, y, L.BAR1.w, L.BAR1.h, C.cardHi)
    }
    var frac = 0
    if (max > 0) frac = cur / max
    if (frac < 0) frac = 0
    if (frac > 1) frac = 1
    var fw = Math.round((L.BAR1.w - 0) * frac)
    if (fw > 0) {
      if (!blitNine(g, fillTex, x, y, fw, L.BAR1.h, 8, 4)) {
        fillRect(g, x, y, fw, L.BAR1.h, fillTex === 'barGold' ? C.gold : C.sky)
      }
    }
    // 25칸 눈금 (설계 시안의 칸 표시)
    if (max > 0 && max <= 40) {
      var seg = max
      for (var i = 1; i < seg; i++) {
        var sx = x + Math.round(L.BAR1.w * i / seg)
        fillRect(g, sx, y + 1, 1, L.BAR1.h - 2, (0x504A4232 | 0))
      }
    }
  }

  function drawHeader(g, font, mx, my) {
    // 아이콘 + 제목
    if (!blitTex(g, 'iconMap', L.ICON.x, L.ICON.y, L.ICON.size, L.ICON.size)) {
      fillRect(g, L.ICON.x, L.ICON.y, L.ICON.size, L.ICON.size, C.cardHi)
    }
    drawScaled(g, font, '영토 보호', L.TITLE.x, L.TITLE.y, 1.75, C.txt, true)
    var titleW = strW(font, '영토 보호') * 1.75
    drawStr(g, font, '(FTB Chunks)', L.TITLE.x + titleW + 6, L.TITLE.y + 6, C.sky, false)

    // 칩 줄
    var cx = L.TITLE.x
    var w1 = drawChip(g, font, cx, L.CHIPS_Y, '서버: ' + fitText(font, serverLabel(), 90), C.txtDim, null)
    cx += w1 + 4
    var partyText = st.party ? ('파티: ' + st.party) : '파티: 없음'
    var w2 = drawChip(g, font, cx, L.CHIPS_Y, fitText(font, partyText, 96), st.party ? C.skyHi : C.txtDim, null)
    cx += w2 + 4
    var guard = st.ready
      ? (st.bypass ? '보호: 관리자 우회' : '보호: 활성')
      : '보호: 모드 없음'
    drawChip(g, font, cx, L.CHIPS_Y, guard, st.ready ? (st.bypass ? C.gold : C.green) : C.red,
      st.ready ? (st.bypass ? C.gold : C.green) : C.red)

    // 프로그레스
    var maxC = st.maxClaim
    var maxF = st.maxForce
    drawBar(g, font, L.BAR1.x, L.BAR1.y, '점령한 청크', fmt2(st.claimed, maxC), st.claimed, maxC, 'barSky')
    drawBar(g, font, L.BAR2.x, L.BAR2.y, '포스 로드', fmt2(st.forceCount, maxF), st.forceCount, maxF, 'barGold')

    // 오른쪽 단추
    drawIconBtn(g, font, L.BTN_GEAR, 'icGear', mx, my, 'gear')
    drawIconBtn(g, font, L.BTN_HELP, 'icHelp', mx, my, 'help')
    drawIconBtn(g, font, L.BTN_CLOSE, 'icClose', mx, my, 'close')
  }

  function fmt2(a, b) {
    if (b < 0) return fmtNum(a) + ' / ∞'
    return fmtNum(a) + ' / ' + fmtNum(b)
  }

  function drawIconBtn(g, font, box, tex, mx, my, kind) {
    var hov = hit(mx, my, box.x, box.y, box.w, box.h)
    if (!blitNine(g, hov ? 'btnHover' : 'btnOff', box.x, box.y, box.w, box.h, 12, 4)) {
      fillRect(g, box.x, box.y, box.w, box.h, hov ? C.cardHi : C.card)
      boxBorder(g, box.x, box.y, box.w, box.h, hov ? C.lineHi : C.line)
    }
    if (!blitTex(g, tex, box.x, box.y, box.w, box.h)) {
      drawCenter(g, font, '?', box.x + box.w / 2, box.y + 2, C.txtDim, false)
    }
    addClick(box.x, box.y, box.w, box.h, kind, '')
  }

  // ══════════════════════════════════════════════════════════════
  // 지도 (15x15 청크)
  // ══════════════════════════════════════════════════════════════
  var showGrid = true
  var showHatch = true

  function cellColor(idx) {
    if (!st.cols) return 0xFF5A6B58
    var v = st.cols[idx]
    if (v === undefined || v === null) v = 0x5A6B58
    return (0xFF000000 | (v & 0xFFFFFF)) | 0
  }

  function tintOf(ch, fl) {
    if (fl) return C.tintForce
    var rel = relOf(ch)
    if (rel === REL.MINE) return C.tintMine
    if (rel === REL.ALLY) return C.tintAlly
    if (rel === REL.OTHER) return C.tintOther
    return 0
  }

  function accentOf(ch, fl) {
    if (fl) return (0xFFF6CE7E | 0)
    var rel = relOf(ch)
    if (rel === REL.MINE) return (0xFFDCEBC0 | 0)
    if (rel === REL.ALLY) return (0xFFBFE4D2 | 0)
    if (rel === REL.OTHER) return (0xFFEBD7CC | 0)
    return 0
  }

  // ══════════════════════════════════════════════════════════════
  // FTB Chunks 지형 레이어 (방안 A — 픽셀 복사 → 우리 동적 텍스처 blit)
  // ══════════════════════════════════════════════════════════════
  //   ftb-chunks-neoforge-2101.1.25 바이트코드(javap)로 확인한 실제 구조:
  //     · FTBChunksClient.renderHud → updateMinimapIfNeeded(playerChunkX, playerChunkZ, dim, blur) 가
  //       240×240 GL 텍스처(minimapTextureId)를 채운다 — 15×15 청크 × 16px = 240px (1px = 1블록).
  //     · 그 원본은 MapRegion.getRenderedMapImage(): 구역(32×32청크 = 512블록)마다 512×512 RGBA NativeImage.
  //       RenderMapImageTask 가 지형을 그리고, FTB 는 그중 청크 자리 16×16 픽셀을 미니맵 텍스처에 upload 한다.
  //     · ChunkScreenPanel.drawBackground 는 minimapTextureId(GL id)를 RenderSystem.setShaderTexture 로
  //       직접 묶어 그린다.
  //   → 우리는 GL id 대신 MapRegion.getRenderedMapImage() 의 픽셀을 NativeImage.copyRect 로
  //     우리 240×240 NativeImage(DynamicTexture)에 복사해 바닐라 blit(ResourceLocation) 으로 그린다.
  //     (Map_Client_v1.js 의 Xaero 타일과 같은 방식 — 이 팩(Sodium/Iris/ImmediatelyFast)에서 GL id 직접 묶기는
  //      Missing Texture 가 떴던 전례가 있다. 또 FTB 미니맵 텍스처는 항상 '플레이어 중심' 고정이라
  //      이동·확대/축소가 자유로운 우리 지도에는 그대로 쓸 수 없다.)
  //   · FTB 클라이언트 지도 클래스가 없거나 텍스처를 못 만들면 조용히 꺼지고 서버 지형색 4분할 격자가 폴백이다.
  //   · FTB 지도에 아직 안 찍힌 칸은 픽셀 alpha 가 0(투명)이라 아래 폴백 지형이 그대로 비친다.
  var FT_SUB = 16                 // 칸(청크) 하나 = 16블록 = FTB 지도 16px
  var FT_SZ = GN * FT_SUB         // 240×240
  var FT_REFRESH_MS = 2500        // FTB 가 지형을 다시 그리는 속도에 맞춘 재복사 간격
  var FT_UP_GAP_MS = 50           // DynamicTexture.upload 최소 간격
  var FT_NI_CLS = null
  var FT_DT_CLS = null
  var FT_XZ_CLS = null
  var FT_DIM_CLS = null
  var FT = {
    ready: 0, fail: 0, ni: null, dt: null, rl: null,
    key: '', builtAt: 0, dirty: false, lastUpAt: 0, cells: 0, missing: 0
  }
  var ftXzCache = {}
  var ftXzCount = 0

  function ftbTerrainSetup() {
    if (FT.ready) return true
    if (FT.fail) return false
    try { FT_NI_CLS = Java.loadClass('com.mojang.blaze3d.platform.NativeImage') } catch (e0) { FT_NI_CLS = null }
    try { FT_DT_CLS = Java.loadClass('net.minecraft.client.renderer.texture.DynamicTexture') } catch (e1) { FT_DT_CLS = null }
    try { FT_XZ_CLS = Java.loadClass('dev.ftb.mods.ftblibrary.math.XZ') } catch (e2) { FT_XZ_CLS = null }
    try { FT_DIM_CLS = Java.loadClass('dev.ftb.mods.ftbchunks.client.map.MapDimension') } catch (e3) { FT_DIM_CLS = null }
    if (!FT_NI_CLS || !FT_DT_CLS || !FT_XZ_CLS || !FT_DIM_CLS) {
      FT.fail = 1
      console.info(logTag + 'FTB Chunks 지형 클래스를 찾지 못했습니다 → 서버 지형색 격자로 그립니다')
      return false
    }
    FT.ready = 1
    return true
  }

  function ftbTerrainEnsureTexture() {
    if (FT.rl) return true
    if (FT.fail) return false
    var ni = null
    var dt = null
    try {
      ni = new FT_NI_CLS(FT_SZ, FT_SZ, true)
      dt = new FT_DT_CLS(ni)
      var tm = mc.getTextureManager()
      var rl = null
      if (tm) rl = tm.register('chunk_ftb_map', dt)
      if (!rl) throw 'register 실패'
      FT.ni = ni
      FT.dt = dt
      FT.rl = rl
      return true
    } catch (eTex) {
      FT.fail = 1
      FT.rl = null
      console.error(logTag + 'FTB 지형 텍스처를 만들지 못했습니다 → 서버 지형색 격자로 그립니다: ' + eTex)
      try { if (dt && typeof dt.close === 'function') dt.close() } catch (eC1) {}
      try { if (ni && typeof ni.close === 'function') ni.close() } catch (eC2) {}
      return false
    }
  }

  // 구역(32청크) 좌표 → XZ 키 (자주 쓰는 키만 캐시)
  function ftbRegionXZ(rx, rz) {
    var k = rx + ',' + rz
    var v = ftXzCache[k]
    if (v) return v
    if (ftXzCount > 256) { ftXzCache = {}; ftXzCount = 0 }
    var xz = null
    try { xz = FT_XZ_CLS.of(rx, rz) } catch (e0) { xz = null }
    if (!xz) return null
    ftXzCache[k] = xz
    ftXzCount++
    return xz
  }

  // 보이는 15×15 칸의 지형을 FTB MapRegion.getRenderedMapImage()(512×512 RGBA)에서 복사한다
  function ftbTerrainRebuild(cx, cz, span, nowMs) {
    var dim = null
    try {
      var opt = FT_DIM_CLS.getCurrent()
      if (opt && opt.isPresent()) dim = opt.get()
    } catch (e0) { dim = null }
    if (!dim) { FT.cells = 0; ftMissingReset(); FT.builtAt = nowMs; FT.dirty = true; return }
    var regions = null
    try { regions = dim.getRegions() } catch (e1) { regions = null }
    try { FT.ni.fillRect(0, 0, FT_SZ, FT_SZ, 0) } catch (eClear) {}
    var cells = 0
    var missing = 0
    var i, j
    if (regions) {
      for (j = 0; j < GN; j++) {
        var czk = S.chunkOfCell(j, cz, span, GN)
        var rz = czk >> 5
        var lz = (czk & 31) * 16
        for (i = 0; i < GN; i++) {
          var cxk = S.chunkOfCell(i, cx, span, GN)
          var rx = cxk >> 5
          var region = null
          var xz = ftbRegionXZ(rx, rz)
          if (xz) { try { region = regions.get(xz) } catch (eR) { region = null } }
          if (!region) { missing++; continue }
          var img = null
          try { img = region.getRenderedMapImage() } catch (eImg) { img = null }
          if (!img) { missing++; continue }
          var lx = (cxk & 31) * 16
          var dx = i * FT_SUB
          var dz = j * FT_SUB
          var copied = false
          try {
            // NativeImage.copyRect(복사 받는 쪽, srcX, srcY, destX, destY, w, h, flipX, flipY)
            //   1.21.1 바이트코드: 수신자(this)에서 읽어 첫 인자 쪽으로 쓴다 → 구역 이미지가 수신자
            img.copyRect(FT.ni, lx, lz, dx, dz, FT_SUB, FT_SUB, false, false)
            copied = true
          } catch (eCp) { copied = false }
          if (!copied) {
            try {
              for (var yy = 0; yy < FT_SUB; yy++) {
                for (var xx = 0; xx < FT_SUB; xx++) {
                  FT.ni.setPixelRGBA(dx + xx, dz + yy, img.getPixelRGBA(lx + xx, lz + yy))
                }
              }
              copied = true
            } catch (eMan) { copied = false }
          }
          if (copied) cells++
          else missing++
        }
      }
    } else {
      missing = GN * GN
    }
    FT.cells = cells
    FT.missing = missing
    FT.builtAt = nowMs
    FT.dirty = true
  }

  function ftMissingReset() { FT.missing = GN * GN }

  // 지도 칸에 FTB 지형을 덧그린다 (칸 폴백 지형 위 · 점령 오버레이 아래)
  function drawFtbTerrain(g) {
    if (!ftbTerrainSetup()) return 0
    // 리소스 리로드(F3+T) 후에는 TextureManager 가 동적 텍스처를 닫아 버리므로 다시 만들어야 한다
    if (FT.rl) {
      var tm0 = null
      try { tm0 = mc.getTextureManager() } catch (eTm) { tm0 = null }
      if (tm0 && typeof tm0.getTexture === 'function') {
        var still = null
        try { still = tm0.getTexture(FT.rl) } catch (eGt) { still = null }
        if (!still) { FT.rl = null; FT.dt = null; FT.ni = null; FT.dirty = false; FT.builtAt = 0; FT.key = '' }
      }
    }
    if (!ftbTerrainEnsureTexture()) return 0
    var now = Date.now()
    var dimStr = ''
    try { dimStr = String(mc.level.dimension().location()) } catch (eD) { dimStr = '' }
    var key = st.cx + ',' + st.cz + ',' + st.span + ',' + dimStr
    if (key !== FT.key || (now - FT.builtAt) >= FT_REFRESH_MS) {
      FT.key = key
      try { ftbTerrainRebuild(st.cx, st.cz, st.span, now) } catch (eR) {
        FT.builtAt = now
        console.error(logTag + 'FTB 지형 복사 실패: ' + eR)
      }
    }
    if (FT.dirty && (now - FT.lastUpAt) >= FT_UP_GAP_MS) {
      try {
        FT.dt.upload()   // NativeImage → GL 텍스처 올리기 (DynamicTexture.upload)
        FT.dirty = false
        FT.lastUpAt = now
      } catch (eUp) {}
    }
    if (FT.cells <= 0) return 0
    var G = L.GRID
    var gw = GN * CELL
    try {
      g.blit(FT.rl, G.x, G.y, gw, gw, 0, 0, FT_SZ, FT_SZ, FT_SZ, FT_SZ)
      return FT.cells
    } catch (eBl) {
      FT.fail = 1
      console.error(logTag + 'FTB 지형 blit 실패 → 서버 지형색 격자로 그립니다: ' + eBl)
    }
    return 0
  }

  // 칸의 폴백 지형 — 서버가 보낸 4분할 지형색 (FTB 지형이 없거나 덮지 않은 곳에 보인다)
  function drawCellTerrain(g, i, j) {
    var x = gridX(i)
    var y = gridY(j)
    var b = (j * GN + i) * 4
    fillRect(g, x, y, 6, 6, cellColor(b))
    fillRect(g, x + 6, y, 5, 6, cellColor(b + 1))
    fillRect(g, x, y + 6, 6, 5, cellColor(b + 2))
    fillRect(g, x + 6, y + 6, 5, 5, cellColor(b + 3))
  }

  // 칸 위에 얹는 우리 표시 — 점령 틴트 · 빗금 · 테두리 · 아이콘 · 선택 · 호버
  function drawCellOverlay(g, i, j, hovered, selected) {
    var x = gridX(i)
    var y = gridY(j)
    var ch = claimAt(i, j)
    var fl = forceAt(i, j) === '1'
    var rel = relOf(ch)
    var tint = tintOf(ch, fl)
    if (tint) {
      blitTex(g, fl ? 'glowGold' : 'glowSky', x - 3, y - 3, CELL + 6, CELL + 6)
      // 영토 칸은 지형을 조금 눌러 두고 색을 얹는다 — 초록 지형 위에서도 한눈에 구분된다
      fillRect(g, x, y, CELL, CELL, (0x52000000 | 0))
      fillRect(g, x, y, CELL, CELL, tint)
    }
    if (rel !== REL.NONE || fl) {
      if (showHatch) blitTex(g, fl ? 'hatchGold' : 'hatchSky', x, y, CELL, CELL)
      boxBorder(g, x, y, CELL, CELL, accentOf(ch, fl))
      var ic = null
      var iw = 7
      var ih = 8
      if (fl) { ic = 'anchor'; iw = 8; ih = 8 }
      else if (rel === REL.MINE) { ic = 'pin'; iw = 7; ih = 9 }
      else if (rel === REL.ALLY) { ic = 'flag'; iw = 7; ih = 8 }
      else { ic = 'person'; iw = 7; ih = 8 }
      var ix = x + Math.round((CELL - iw) / 2)
      var iy = y + Math.round((CELL - ih) / 2)
      blitTex(g, ic, ix, iy, iw, ih)
    }
    if (selected) {
      fillRect(g, x, y, CELL, CELL, (0x55F4E6B8 | 0))
      boxBorder(g, x, y, CELL, CELL, (0xFFFFF8E6 | 0))
      boxBorder(g, x + 1, y + 1, CELL - 2, CELL - 2, C.sky)
    }
    if (hovered) boxBorder(g, x, y, CELL, CELL, (0xFFFFF8E6 | 0))
  }

  function drawMap(g, font, mx, my) {
    var G = L.GRID
    var gw = GN * CELL
    // 지도 바탕 (지형이 없을 때)
    fillRect(g, G.x, G.y, gw, gw, (0xFFB3A78E | 0))
    hoverCell = -1
    var hoverI = -1
    var hoverJ = -1
    if (hit(mx, my, G.x, G.y, gw, gw)) {
      hoverI = Math.floor((mx - G.x) / CELL)
      hoverJ = Math.floor((my - G.y) / CELL)
      if (hoverI >= 0 && hoverI < GN && hoverJ >= 0 && hoverJ < GN) hoverCell = hoverJ * GN + hoverI
    }
    var i, j
    // 1) 칸 폴백 지형 (서버 지형색 4분할)
    for (j = 0; j < GN; j++) {
      for (i = 0; i < GN; i++) drawCellTerrain(g, i, j)
    }
    // 2) FTB Chunks 실제 지형 — 픽셀 복사한 동적 텍스처를 바닐라 blit 으로 덧그린다 (없는 칸은 투명 → 폴백이 보임)
    drawFtbTerrain(g)
    // 3) 양피지 지도 느낌 — 지형을 옅은 웜그레이즈로 한 번 눌러 둔다 (칸 전체에 같은 농도)
    fillRect(g, G.x, G.y, gw, gw, (0x42D2BC90 | 0))
    // 4) 우리 영토 표시 — 점령 틴트 · 빗금 · 테두리 · 아이콘 · 선택 · 호버
    for (j = 0; j < GN; j++) {
      for (i = 0; i < GN; i++) {
        var sel = false
        if (selectionCount > 0) {
          var cxk = S.chunkOfCell(i, st.cx, st.span, GN)
          var czk = S.chunkOfCell(j, st.cz, st.span, GN)
          sel = !!selection[cxk + ',' + czk]
        }
        drawCellOverlay(g, i, j, hoverI === i && hoverJ === j, sel)
      }
    }
    // 격자선
    if (showGrid) {
      for (i = 0; i <= GN; i++) fillRect(g, G.x + i * CELL, G.y, 1, gw, C.grid)
      for (j = 0; j <= GN; j++) fillRect(g, G.x, G.y + j * CELL, gw, 1, C.grid)
    }
    boxBorder(g, G.x, G.y, gw, gw, C.lineHi)

    // 축 라벨
    var half = st.span / 2
    var bx0 = Math.round((st.cx - half) * 16)
    var bx1 = Math.round((st.cx + half) * 16)
    var bz0 = Math.round((st.cz - half) * 16)
    var bz1 = Math.round((st.cz + half) * 16)
    drawRight(g, font, 'X: ' + bx0 + ' ~ ' + bx1, L.MAP.x + L.MAP.w - 6, L.TOOLS.y + 1, C.txtFaint, false)
    drawStr(g, font, 'Z:', 12, G.y + 1, C.txtFaint, false)
    drawStr(g, font, String(bz0), 12, G.y + 10, C.txtFaint, false)
    drawStr(g, font, String(bz1), 12, G.y + gw - 10, C.txtFaint, false)

    // 플레이어
    drawPlayerMark(g)
  }

  var lastArrow = -1
  function drawPlayerMark(g) {
    if (isSelfHiddenOnMap()) { lastArrow = -1; return }
    var p = playerMapPos()
    var inMap = p.x >= L.GRID.x - 2 && p.x <= L.GRID.x + GN * CELL + 2 && p.y >= L.GRID.y - 2 && p.y <= L.GRID.y + GN * CELL + 2
    if (!inMap) return
    var x = Math.round(p.x)
    var y = Math.round(p.y)
    fillRect(g, x - 5, y - 5, 11, 11, (0x66000000 | 0))
    fillRect(g, x - 4, y - 4, 9, 9, (0xF233462A | 0))
    boxBorder(g, x - 4, y - 4, 9, 9, (0xFFF7F0DC | 0))
    var yaw = 0
    try { yaw = Number(mc.player.getYRot()) } catch (e) { yaw = 0 }
    var idx = Math.round((yaw + 180) / 45) % 8
    if (idx < 0) idx += 8
    lastArrow = idx
    var at = 'arrow_' + idx
    if (!blitTex(g, at, x - 3, y - 3, 7, 7)) {
      fillRect(g, x - 1, y - 2, 3, 5, (0xFFF7F0DC | 0))
    }
  }

  function drawTools(g, font, mx, my) {
    var t = L.TOOLS
    var gap = t.size + t.gap
    var defs = [
      { kind: 'zoomIn', tex: 'icPlus', tip: '확대' },
      { kind: 'zoomOut', tex: 'icMinus', tip: '축소' },
      { kind: 'refresh', tex: 'icRefresh', tip: '새로고침' },
      { kind: 'locate', tex: 'icLocate', tip: '내 위치' }
    ]
    for (var i = 0; i < defs.length; i++) {
      var d = defs[i]
      var x = t.x + i * gap
      var hov = hit(mx, my, x, t.y, t.size, t.size)
      if (!blitNine(g, hov ? 'btnHover' : 'btnOff', x, t.y, t.size, t.size, 12, 3)) {
        fillRect(g, x, t.y, t.size, t.size, hov ? C.cardHi : C.card)
        boxBorder(g, x, t.y, t.size, t.size, hov ? C.lineHi : C.line)
      }
      if (!blitTex(g, d.tex, x, t.y, t.size, t.size)) drawCenter(g, font, '.', x + t.size / 2, t.y + 2, C.txtDim, false)
      addClick(x, t.y, t.size, t.size, d.kind, '')
    }
  }

  function drawLegend(g, font) {
    // 한 줄 범례 — 지도 아래 남는 12px 를 쓴다
    var y = L.MAP.y + L.MAP.h - 12
    var items = [
      { x: 16, col: (0xFF506B3E | 0), text: '내 영토' },
      { x: 70, col: (0xFFC9923C | 0), text: '포스 로드' },
      { x: 127, col: (0xFF4E8A74 | 0), text: '동맹 영토' },
      { x: 180, col: (0xFFB8968A | 0), text: '타인 영토' }
    ]
    for (var i = 0; i < items.length; i++) {
      var it = items[i]
      fillRect(g, it.x, y + 1, 6, 6, it.col)
      boxBorder(g, it.x, y + 1, 6, 6, (0x88000000 | 0))
      drawStr(g, font, it.text, it.x + 9, y, C.txtDim, false)
    }
  }

  // ══════════════════════════════════════════════════════════════
  // 오른쪽 — 클릭 모드 · 파티 권한 · 영역 관리
  // ══════════════════════════════════════════════════════════════
  function drawPanelTitle(g, font, x, y, text) {
    fillRect(g, x, y + 3, 2, 8, C.sky)
    drawStr(g, font, text, x + 6, y, C.txt, false)
  }

  function drawModeBtn(g, font, x, y, w, h, active, tex, label, kindId, mx, my) {
    var hov = hit(mx, my, x, y, w, h)
    var key = active ? tex : (hov ? 'btnHover' : 'btnOff')
    if (!blitNine(g, key, x, y, w, h, 14, 5)) {
      fillRect(g, x, y, w, h, active ? (tex === 'btnGold' ? (0xFF9C6E2E | 0) : C.sky) : C.card)
      boxBorder(g, x, y, w, h, active ? (tex === 'btnGold' ? C.goldDk : C.skyDk) : C.line)
    }
    var col = active ? C.cream : (hov ? C.txt : C.txtDim)
    var isShift = label.toLowerCase().indexOf('shift') >= 0
    // 아이콘 — 활성 단추에서는 크림, 비활성에서는 잉크
    if (isShift) {
      blitTex(g, active ? 'anchorCream' : 'anchorInk', x + 3, y + Math.round((h - 9) / 2), 9, 9)
      drawStr(g, font, fitText(font, label, w - 16), x + 14, y + Math.round((h - 8) / 2), col, false)
    } else {
      blitTex(g, active ? 'pinCream' : 'pinInk', x + 3, y + Math.round((h - 10) / 2), 8, 10)
      drawStr(g, font, fitText(font, label, w - 16), x + 14, y + Math.round((h - 8) / 2), col, false)
    }
    if (active) {
      fillRect(g, x + w - 9, y + Math.round(h / 2) - 3, 6, 6, C.cream)
      fillRect(g, x + w - 7, y + Math.round(h / 2) - 1, 3, 3, tex === 'btnGold' ? (0xFF6E4A14 | 0) : (0xFF33462A | 0))
    }
    addClick(x, y, w, h, 'mode', kindId)
  }

  function drawClickPanel(g, font, mx, my) {
    var p = L.CLICK
    drawPanelTitle(g, font, p.x + 10, p.y + 6, '클릭 모드 선택')
    var b = L.CLICK_BTN
    drawModeBtn(g, font, b.x, b.y1, b.w, b.h, clickMode === 0, 'btnSky', '클릭: 점령 / 해제', '0', mx, my)
    drawModeBtn(g, font, b.x, b.y2, b.w, b.h, clickMode === 1, 'btnGold', 'Shift+클릭: 청크 로드', '1', mx, my)
    var ry = b.rowY
    if (selectionCount > 0) {
      drawStr(g, font, '선택 ' + selectionCount + '칸', p.x + 10, ry + 3, C.skyHi, false)
      var bx = p.x + 74
      drawSmallBtn(g, font, bx, ry, 36, 14, '점령', 'sel_claim', mx, my, 'btnSky')
      drawSmallBtn(g, font, bx + 39, ry, 36, 14, '해제', 'sel_unclaim', mx, my, 'btnGold')
      drawSmallBtn(g, font, bx + 78, ry, 30, 14, '취소', 'sel_clear', mx, my, 'btnOff')
    } else {
      if (!blitNine(g, 'chip', p.x + 10, ry, p.w - 20, 14, 10, 4)) {
        fillRect(g, p.x + 10, ry, p.w - 20, 14, C.cardHi)
      }
      drawStr(g, font, 'Ctrl+클릭: 다중 선택 (영역 지정)', p.x + 15, ry + 3, C.txtFaint, false)
    }
  }

  function drawSmallBtn(g, font, x, y, w, h, label, kind, mx, my, tex) {
    var hov = hit(mx, my, x, y, w, h)
    if (!blitNine(g, tex === 'btnOff' ? (hov ? 'btnHover' : 'btnOff') : tex, x, y, w, h, 14, 4)) {
      fillRect(g, x, y, w, h, C.card)
      boxBorder(g, x, y, w, h, C.line)
    }
    var col = (tex === 'btnSky' || tex === 'btnGold') ? C.cream : C.txt
    drawCenter(g, font, label, x + w / 2, y + Math.round((h - 8) / 2), col, false)
    addClick(x, y, w, h, kind, '')
  }

  function drawPermPanel(g, font, mx, my) {
    var p = L.PERM
    drawPanelTitle(g, font, p.x + 10, p.y + 6, '파티 권한 설정')
    for (var i = 0; i < S.PERMS.length; i++) {
      var def = S.PERMS[i]
      var y = permRowY(i)
      var idx = st.perms[i]
      var on = i === 4 ? (idx >= 2) : (idx >= 1)
      var hov = hit(mx, my, p.x + 6, y - 2, p.w - 12, L.PERM_ROW_H - 1)
      if (hov) fillRect(g, p.x + 6, y - 2, p.w - 12, L.PERM_ROW_H - 1, (0x40FFF7E0 | 0))
      if (!blitTex(g, on ? 'checkOn' : 'checkOff', p.x + 8, y + 1, 9, 9)) {
        fillRect(g, p.x + 8, y + 1, 9, 9, on ? C.sky : C.cardHi)
        boxBorder(g, p.x + 8, y + 1, 9, 9, on ? C.skyHi : C.line)
      }
      drawStr(g, font, fitText(font, def.label, 108), p.x + 22, y + 1, on ? C.txt : C.txtDim, false)
      var tag = i === 4 ? (on ? '허용' : '파티원만') : S.privacyName(idx)
      var tagCol = i === 4 ? (on ? C.gold : C.txtFaint) : (idx === 2 ? C.skyHi : (idx === 1 ? C.txtDim : C.txtFaint))
      drawRight(g, font, tag, p.x + p.w - 10, y + 1, tagCol, false)
      addClick(p.x + 6, y - 2, p.w - 12, L.PERM_ROW_H - 1, 'perm', def.id)
    }
  }

  function drawAreaPanel(g, font, mx, my) {
    var p = L.AREA
    drawPanelTitle(g, font, p.x + 10, p.y + 3, '영역 관리')
    drawRight(g, font, '실수 방지 · 확인 창', p.x + p.w - 10, p.y + 3, C.txtFaint, false)
    var b = L.AREA_BTN
    drawSmallBtn(g, font, b.x1, b.y, b.w, b.h, '모든 청크 점령 해제', 'area_unclaim', mx, my, 'btnOff')
    drawSmallBtn(g, font, b.x2, b.y, b.w, b.h, '청크 로드 해제', 'area_unload', mx, my, 'btnOff')
  }

  // ══════════════════════════════════════════════════════════════
  // 툴팁 · 안내창 · 토스트
  // ══════════════════════════════════════════════════════════════
  var TOOLTIP_Z = 400
  var MODAL_Z = 600

  function drawTooltip(g, font, mx, my, sw, sh, lines) {
    if (!lines || lines.length === 0) return
    var maxW = 0
    var i
    for (i = 0; i < lines.length; i++) {
      var w = strW(font, String(lines[i].text))
      if (w > maxW) maxW = w
    }
    var boxW = maxW + 10
    var boxH = lines.length * 10 + 6
    var tx = mx + 8
    var ty = my - 6
    if (tx + boxW > sw - 4) tx = mx - boxW - 8
    if (tx < 4) tx = 4
    if (ty + boxH > sh - 4) ty = sh - boxH - 4
    if (ty < 4) ty = 4
    var pushed = false
    try {
      g.pose().pushPose()
      pushed = true
      g.pose().translate(0, 0, TOOLTIP_Z)
    } catch (eZ) {
      if (pushed) { try { g.pose().popPose() } catch (eZ2) {} }
      pushed = false
    }
    try {
      fillRect(g, tx - 1, ty - 1, boxW + 2, boxH + 2, (0x70000000 | 0))
      if (!blitNine(g, 'tooltip', tx, ty, boxW, boxH, 12, 4)) {
        vgrad(g, tx, ty, boxW, boxH, C.cardHi, C.bg)
        boxBorder(g, tx, ty, boxW, boxH, C.lineHi)
      }
      for (var j = 0; j < lines.length; j++) {
        drawStr(g, font, String(lines[j].text), tx + 5, ty + 4 + j * 10, (lines[j].color | 0), false)
      }
    } finally {
      if (pushed) { try { g.pose().popPose() } catch (eP) {} }
    }
  }

  function hoverLines() {
    var out = []
    if (hoverCell < 0) return out
    var i = hoverCell % GN
    var j = Math.floor(hoverCell / GN)
    var cxk = S.chunkOfCell(i, st.cx, st.span, GN)
    var czk = S.chunkOfCell(j, st.cz, st.span, GN)
    out.push({ text: '청크 ' + cxk + ', ' + czk, color: C.txt })
    var ch = claimAt(i, j)
    var rel = relOf(ch)
    var fl = forceAt(i, j) === '1'
    if (rel === REL.NONE) out.push({ text: '미점령 청크', color: C.txtFaint })
    else if (rel === REL.MINE) out.push({ text: '내 영토', color: C.skyHi })
    else if (rel === REL.ALLY) out.push({ text: '동맹: ' + (nameOf(ch) || '?'), color: (0xFF2E6B58 | 0) })
    else out.push({ text: '타인: ' + (nameOf(ch) || '?'), color: (0xFF8A5A50 | 0) })
    if (fl) out.push({ text: '포스 로드 중', color: C.goldHi })
    if (selectionCount > 0) out.push({ text: 'Ctrl+클릭: 선택에 추가/제외', color: C.txtFaint })
    else if (rel === REL.MINE) out.push({ text: '클릭: 영토 해제 · Shift: 로드 해제', color: C.txtFaint })
    else if (rel === REL.NONE) out.push({ text: '클릭: 점령 · Shift: 로드', color: C.txtFaint })
    else out.push({ text: '다른 팀 영토는 점령할 수 없습니다', color: C.txtFaint })
    return out
  }

  function modalBox() {
    return { x: Math.round((W - 240) / 2), y: Math.round((H - 96) / 2), w: 240, h: 96 }
  }

  function drawModal(g, font, mx, my) {
    if (!modal) return
    var b = modalBox()
    var pushed = false
    try {
      g.pose().pushPose()
      pushed = true
      g.pose().translate(0, 0, MODAL_Z)
    } catch (eZ) {
      if (pushed) { try { g.pose().popPose() } catch (e2) {} }
      pushed = false
    }
    try {
      fillRect(g, -20, -20, W + 40, H + 40, (0x99000000 | 0))
      if (!blitNine(g, 'panel', b.x, b.y, b.w, b.h, 12, 5)) {
        vgrad(g, b.x, b.y, b.w, b.h, C.cardHi, C.bg)
        boxBorder(g, b.x, b.y, b.w, b.h, C.lineHi)
      }
      if (modal === 'unclaim_all' || modal === 'unload_all') {
        drawStr(g, font, modal === 'unclaim_all' ? '모든 청크 점령 해제' : '청크 로드 전체 해제', b.x + 12, b.y + 10, C.txt, true)
        drawStr(g, font, '이 작업은 되돌릴 수 없습니다.', b.x + 12, b.y + 26, C.txtDim, false)
        drawStr(g, font, modal === 'unclaim_all'
          ? '점령한 청크 ' + fmtNum(st.claimed) + '개를 모두 해제할까요?'
          : '포스 로드 ' + fmtNum(st.forceCount) + '개를 모두 해제할까요?', b.x + 12, b.y + 38, C.gold, false)
        drawSmallBtn(g, font, b.x + 60, b.y + b.h - 26, 56, 16, '취소', 'modal_no', mx, my, 'btnOff')
        drawSmallBtn(g, font, b.x + 124, b.y + b.h - 26, 56, 16, '해제', 'modal_yes', mx, my, 'btnGold')
        return
      }
      if (modal === 'help') {
        drawStr(g, font, '조작 방법', b.x + 12, b.y + 8, C.txt, true)
        var lines = [
          '클릭 — 점령 / 해제',
          'Shift+클릭 — 청크 로드 / 해제',
          'Ctrl+클릭 — 여러 칸 선택 후 한꺼번에',
          '휠 — 확대 / 축소 · 우클릭 끌기 — 지도 이동',
          'R — 새로고침 · ESC — 닫기'
        ]
        for (var i = 0; i < lines.length; i++) drawStr(g, font, lines[i], b.x + 12, b.y + 22 + i * 11, C.txtDim, false)
        drawSmallBtn(g, font, b.x + b.w - 68, b.y + b.h - 24, 56, 16, '닫기', 'modal_no', mx, my, 'btnOff')
        return
      }
      if (modal === 'settings') {
        drawStr(g, font, '지도 설정', b.x + 12, b.y + 8, C.txt, true)
        var o1 = showGrid
        var o2 = showHatch
        if (!blitTex(g, o1 ? 'checkOn' : 'checkOff', b.x + 12, b.y + 24, 9, 9)) boxBorder(g, b.x + 12, b.y + 24, 9, 9, C.line)
        drawStr(g, font, '격자선 표시', b.x + 26, b.y + 24, C.txtDim, false)
        addClick(b.x + 12, b.y + 22, 90, 12, 'set_grid', '')
        if (!blitTex(g, o2 ? 'checkOn' : 'checkOff', b.x + 12, b.y + 38, 9, 9)) boxBorder(g, b.x + 12, b.y + 38, 9, 9, C.line)
        drawStr(g, font, '영토 빗금 표시', b.x + 26, b.y + 38, C.txtDim, false)
        addClick(b.x + 12, b.y + 36, 90, 12, 'set_hatch', '')
        drawStr(g, font, '설정은 이번 접속에만 적용됩니다', b.x + 12, b.y + 56, C.txtFaint, false)
        drawSmallBtn(g, font, b.x + b.w - 68, b.y + b.h - 24, 56, 16, '닫기', 'modal_no', mx, my, 'btnOff')
        return
      }
    } finally {
      if (pushed) { try { g.pose().popPose() } catch (eP2) {} }
    }
  }

  var modal = ''

  function drawToast(g, font) {
    if (!msgText) return
    var age = Date.now() - msgAt
    if (age > 4200) return
    var col = msgOk ? C.sky : C.red
    var text = fitText(font, msgText, 300)
    var w = strW(font, text) + 22
    var x = Math.round((W - w) / 2)
    var y = H - 19
    fillRect(g, x + 1, y + 2, w, 14, (0x33000000 | 0))
    if (!blitNine(g, 'chip', x, y, w, 14, 10, 3)) {
      fillRect(g, x, y, w, 14, C.cardHi)
      boxBorder(g, x, y, w, 14, C.line)
    }
    fillRect(g, x + 6, y + 5, 4, 4, col)
    drawStr(g, font, text, x + 13, y + 3, msgOk ? C.txt : C.red, false)
  }

  // ══════════════════════════════════════════════════════════════
  // 조작
  // ══════════════════════════════════════════════════════════════
  function hasShift() {
    try { return !!McScreen.hasShiftDown() } catch (e) { return false }
  }

  function hasCtrl() {
    try { return !!McScreen.hasControlDown() } catch (e) { return false }
  }

  function clampSpanIdx(idx) {
    return S.clampInt(idx, 0, S.SPANS.length - 1)
  }

  function setSpan(idx) {
    st.spanIdx = clampSpanIdx(idx)
    st.span = S.spanOf(st.spanIdx)
    notify('click')
    requestRefresh()
  }

  function locateMe() {
    try {
      st.cx = Math.floor(Number(mc.player.getX()) / 16)
      st.cz = Math.floor(Number(mc.player.getZ()) / 16)
    } catch (e) {}
    notify('click')
    requestRefresh()
  }

  function toggleSelection(cxk, czk) {
    var key = cxk + ',' + czk
    if (selection[key]) {
      delete selection[key]
      selectionCount--
    } else {
      selection[key] = 1
      selectionCount++
    }
    if (selectionCount < 0) selectionCount = 0
    notify('click')
  }

  function clearSelection() {
    selection = {}
    selectionCount = 0
  }

  function sendSelection(mode) {
    if (selectionCount <= 0) return
    var parts = []
    for (var key in selection) parts.push(key)
    sendAct({ act: 'batch', mode: mode, cells: parts.join(';') })
    clearSelection()
    notify('click')
  }

  function clickCell(cxk, czk, shift) {
    var i = S.cellOfChunk(cxk, st.cx, st.span, GN)
    var j = S.cellOfChunk(czk, st.cz, st.span, GN)
    var ch = claimAt(i, j)
    var rel = relOf(ch)
    var fl = forceAt(i, j) === '1'
    var forceMode = shift || clickMode === 1
    if (forceMode) {
      if (fl) sendAct({ act: 'unforceload', x: cxk, z: czk })
      else {
        if (rel === REL.NONE || rel !== REL.MINE) {
          // 포스 로드는 먼저 점령이 필요하다 (FTB 규칙)
          if (rel === REL.NONE) {
            sendAct({ act: 'claim', x: cxk, z: czk })
            return
          }
          if (rel !== REL.MINE) {
            msgText = '다른 팀 영토는 로드할 수 없습니다.'
            msgOk = false
            msgAt = Date.now()
            notify('err')
            return
          }
        }
        sendAct({ act: 'forceload', x: cxk, z: czk })
      }
      return
    }
    if (rel === REL.NONE) sendAct({ act: 'claim', x: cxk, z: czk })
    else if (rel === REL.MINE) sendAct({ act: 'unclaim', x: cxk, z: czk })
    else {
      msgText = '다른 팀 영토는 점령할 수 없습니다.'
      msgOk = false
      msgAt = Date.now()
      notify('err')
    }
  }

  // ══════════════════════════════════════════════════════════════
  // 화면
  // ══════════════════════════════════════════════════════════════
  var drag = { on: false, x: 0, y: 0, accX: 0, accY: 0 }

  function drawAll(g, mx, my, sw, sh) {
    var font = mc.font
    clickCount = 0
    frameNow = Date.now()
    drawWindow(g, font)
    drawHeader(g, font, mx, my)
    drawMap(g, font, mx, my)
    drawTools(g, font, mx, my)
    drawLegend(g, font)
    drawClickPanel(g, font, mx, my)
    drawPermPanel(g, font, mx, my)
    drawAreaPanel(g, font, mx, my)
    if (modal) drawModal(g, font, mx, my)
    else if (hoverCell >= 0 && !drag.on) drawTooltip(g, font, mx, my, sw, sh, hoverLines())
    drawToast(g, font)
  }

  function makeScreen() {
    // ⚠ 세 번째 인자(제목 Component)는 반드시 필요하다.
    //   1.21.1 의 Screen 생성자는 Screen(Component) 하나뿐이라, JavaAdapter 를 2인자로 부르면
    //   어댑터의 (Scriptable, Context) 생성자가 없어 NoSuchMethodException 이 나고 화면이 열리지 않는다.
    //   (다른 화면들도 모두 }, Text.of('...') 로 제목을 넘긴다.)
    return new JavaAdapter(McScreen, {
      init() { this.super$init() },

      render(g, mx, my, pt) {
        try { this.super$renderBackground(g, mx, my, pt) } catch (e0) {}
        var L2 = layout(this.width, this.height)
        var vmx = (mx - L2.ox) / L2.k
        var vmy = (my - L2.oy) / L2.k
        try {
          g.pose().pushPose()
          g.pose().translate(L2.ox, L2.oy, 0)
          if (L2.k !== 1) g.pose().scale(L2.k, L2.k, 1)
        } catch (eP) {}
        try {
          drawAll(g, vmx, vmy, this.width / L2.k, this.height / L2.k)
        } catch (eD) {
          console.error(logTag + '그리기 오류: ' + eD)
        }
        try { g.pose().popPose() } catch (ePop) {}
      },

      mouseClicked(mx, my, button) {
        try { if (this.super$mouseClicked(mx, my, button)) return true } catch (eS) {}
        var L2 = layout(this.width, this.height)
        var vx = (mx - L2.ox) / L2.k
        var vy = (my - L2.oy) / L2.k
        if (modal) {
          var b = modalBox()
          for (var m = clickCount - 1; m >= 0; m--) {
            var am = clickPool[m]
            if (!hit(vx, vy, am.x, am.y, am.w, am.h)) continue
            if (am.kind === 'modal_yes') {
              var k = modal
              modal = ''
              if (k === 'unclaim_all') sendAct({ act: 'unclaim_all' })
              else if (k === 'unload_all') sendAct({ act: 'unload_all' })
              notify('click')
              return true
            }
            if (am.kind === 'modal_no') { modal = ''; notify('click'); return true }
            if (am.kind === 'set_grid') { showGrid = !showGrid; notify('click'); return true }
            if (am.kind === 'set_hatch') { showHatch = !showHatch; notify('click'); return true }
            return true
          }
          if (hit(vx, vy, b.x, b.y, b.w, b.h)) return true
          modal = ''
          return true
        }
        if (button === 1) {
          // 우클릭 끌기 — 지도 이동
          if (hit(vx, vy, L.GRID.x, L.GRID.y, GN * CELL, GN * CELL)) {
            drag.on = true
            drag.x = vx
            drag.y = vy
            drag.accX = 0
            drag.accY = 0
            return true
          }
          return false
        }
        if (button !== 0) return false
        for (var i = clickCount - 1; i >= 0; i--) {
          var a = clickPool[i]
          if (!hit(vx, vy, a.x, a.y, a.w, a.h)) continue
          if (a.kind === 'close') { closeScreen(); return true }
          if (a.kind === 'gear') { modal = 'settings'; notify('click'); return true }
          if (a.kind === 'help') { modal = 'help'; notify('click'); return true }
          if (a.kind === 'zoomIn') { setSpan(st.spanIdx + 1); return true }
          if (a.kind === 'zoomOut') { setSpan(st.spanIdx - 1); return true }
          if (a.kind === 'refresh') { notify('click'); requestRefresh(); return true }
          if (a.kind === 'locate') { locateMe(); return true }
          if (a.kind === 'mode') { clickMode = a.id === '1' ? 1 : 0; notify('click'); return true }
          if (a.kind === 'perm') {
            var pi = permIndexById(a.id)
            var cur = st.perms[pi]
            var on = 0
            if (pi === 4) on = cur >= 2 ? 0 : 1
            else on = cur >= 1 ? 0 : 1
            if (a.id === 'guest') sendAct({ act: 'guest', on: on })
            else sendAct({ act: 'perm', id: a.id, on: on })
            notify('click')
            return true
          }
          if (a.kind === 'area_unclaim') { modal = 'unclaim_all'; notify('click'); return true }
          if (a.kind === 'area_unload') { modal = 'unload_all'; notify('click'); return true }
          if (a.kind === 'sel_claim') { sendSelection('claim'); return true }
          if (a.kind === 'sel_unclaim') { sendSelection('unclaim'); return true }
          if (a.kind === 'sel_clear') { clearSelection(); notify('click'); return true }
          if (a.kind === 'cell') {
            var xy = a.id.split(',')
            var cxk = parseInt(xy[0], 10)
            var czk = parseInt(xy[1], 10)
            if (!isFinite(cxk) || !isFinite(czk)) return true
            if (hasCtrl()) { toggleSelection(cxk, czk); return true }
            clickCell(cxk, czk, hasShift())
            return true
          }
          return true
        }
        // 셀 클릭 (등록된 영역이 없을 때를 대비해 좌표로 직접 판정)
        if (hit(vx, vy, L.GRID.x, L.GRID.y, GN * CELL, GN * CELL)) {
          var ci = Math.floor((vx - L.GRID.x) / CELL)
          var cj = Math.floor((vy - L.GRID.y) / CELL)
          var cx2 = S.chunkOfCell(ci, st.cx, st.span, GN)
          var cz2 = S.chunkOfCell(cj, st.cz, st.span, GN)
          if (hasCtrl()) { toggleSelection(cx2, cz2); return true }
          clickCell(cx2, cz2, hasShift())
          return true
        }
        return false
      },

      mouseReleased(mx, my, button) {
        if (drag.on && button === 1) {
          drag.on = false
          if (drag.accX !== 0 || drag.accY !== 0) {
            var perPx = st.span / (GN * CELL)
            st.cx = Math.round(st.cx - drag.accX * perPx)
            st.cz = Math.round(st.cz - drag.accY * perPx)
            notify('click')
            requestRefresh()
          }
          return true
        }
        try { return this.super$mouseReleased(mx, my, button) } catch (e) { return false }
      },

      mouseDragged(mx, my, button, dx, dy) {
        if (drag.on) {
          var L2 = layout(this.width, this.height)
          var vx = (mx - L2.ox) / L2.k
          var vy = (my - L2.oy) / L2.k
          drag.accX += (vx - drag.x)
          drag.accY += (vy - drag.y)
          drag.x = vx
          drag.y = vy
          return true
        }
        try { return this.super$mouseDragged(mx, my, button, dx, dy) } catch (e) { return false }
      },

      mouseScrolled(mx, my, sx, sy) {
        var L2 = layout(this.width, this.height)
        var vx = (mx - L2.ox) / L2.k
        var vy = (my - L2.oy) / L2.k
        if (!hit(vx, vy, L.GRID.x, L.GRID.y, GN * CELL, GN * CELL)) {
          try { return this.super$mouseScrolled(mx, my, sx, sy) } catch (e) { return false }
        }
        if (sy > 0) setSpan(st.spanIdx - 1)
        else if (sy < 0) setSpan(st.spanIdx + 1)
        return true
      },

      keyPressed(key, sc, mods) {
        try { if (this.super$keyPressed(key, sc, mods)) return true } catch (e) {}
        if (key === 82) { requestRefresh(); return true }
        if (key === 61 || key === 334) { setSpan(st.spanIdx + 1); return true }
        if (key === 45 || key === 333) { setSpan(st.spanIdx - 1); return true }
        return false
      },

      isPauseScreen() { return false },

      onClose() {
        // 바닐라 Screen.onClose 는 mc.setScreen(null) 로 창을 닫는다 — 여기서 currentScreen 만
        // 비우면 ESC(keyCode 256)를 눌러도 화면이 그대로 남는다. 바닐라 닫기를 그대로 부른다.
        currentScreen = null
        try { this.super$onClose() } catch (eC) { try { mc.setScreen(null) } catch (eC2) {} }
      },

      removed() {
        if (currentScreen === this) currentScreen = null
      }
    }, Text.of('영토 보호'))
  }

  function permIndexById(id) {
    for (var i = 0; i < S.PERMS.length; i++) if (S.PERMS[i].id === id) return i
    return 0
  }

  function openScreen() {
    if (!st.have) {
      try {
        st.cx = Math.floor(Number(mc.player.getX()) / 16)
        st.cz = Math.floor(Number(mc.player.getZ()) / 16)
      } catch (e) {}
    }
    var scr = makeScreen()
    currentScreen = scr
    try { mc.setScreen(scr) } catch (e) {
      console.error(logTag + '화면 열기 실패: ' + e)
      currentScreen = null
    }
  }

  function closeScreen() {
    notify('click')
    try { mc.setScreen(null) } catch (e) {}
    currentScreen = null
  }

  // ══════════════════════════════════════════════════════════════
  // 패킷
  // ══════════════════════════════════════════════════════════════
  NetworkEvents.dataReceived(CH.OPEN, event => safe('open', () => {
    var d = event.data
    var wantOpen = dNum(d, 'open') === 1
    applyData(d)
    if (wantOpen) {
      if (currentScreen && mc.screen === currentScreen) return
      openScreen()
    }
  }))

  // ══════════════════════════════════════════════════════════════
  // FTB Chunks 기본 화면 → 우리 창
  // ══════════════════════════════════════════════════════════════
  //   LargeMapScreen(지도)과 미니맵은 FTB 기능 그대로 둔다.
  //   영토 화면(ChunkScreen)만 우리 창으로 바꾼다. T 키는 claim_manager 에
  //   묶여 있어(FtbMapKeyFix) T 를 누르면 이 경로로 우리 창이 열린다.
  //   ⚠ ChunkScreen 은 마인크래프트 Screen 이 아니라 FTB Library Panel 이라,
  //     실제로 열리는 화면은 ScreenWrapper 다. getNewScreen() 에 바로
  //     instanceof 를 하면 영원히 안 걸려 FTB 창이 그대로 떴다.
  //     wrapper.getGui() 로 안쪽 패널을 꺼내서 판정해야 한다.
  function registerFtbScreenGuard() {
    var ChunkScreenCls = null
    try { ChunkScreenCls = Java.loadClass('dev.ftb.mods.ftbchunks.client.gui.ChunkScreen') } catch (e0) { ChunkScreenCls = null }
    if (!ChunkScreenCls) {
      console.error(logTag + 'FTB ChunkScreen 클래스를 찾지 못해 기본 화면 연결을 건너뜁니다.')
      return
    }
    function isChunkScreen(scr) {
      if (!scr) return false
      try { if (scr instanceof ChunkScreenCls) return true } catch (e2) {}
      var gui = null
      try { if (typeof scr.getGui === 'function') gui = scr.getGui() } catch (e3) { gui = null }
      if (gui) {
        try { if (gui instanceof ChunkScreenCls) return true } catch (e4) {}
        try {
          var gn = String(gui.getClass().getName())
          if (gn === 'dev.ftb.mods.ftbchunks.client.gui.ChunkScreen') return true
        } catch (e5) {}
      }
      try {
        var sn = String(scr.getClass().getName())
        if (sn === 'dev.ftb.mods.ftbchunks.client.gui.ChunkScreen') return true
      } catch (e6) {}
      return false
    }
    try {
      NativeEvents.onEvent('net.neoforged.neoforge.client.event.ScreenEvent$Opening', event => {
        var scr = null
        try { scr = event.getNewScreen() } catch (e1) { return }
        if (!scr) return
        if (!isChunkScreen(scr)) return
        if (!mc || !mc.player) return
        try { event.setCanceled(true) } catch (eC) {}
        openPendingUntil = Date.now() + 3000
      })
    } catch (eR) {
      console.error(logTag + 'ScreenEvent$Opening 등록 실패: ' + eR)
    }
    try {
      ClientEvents.tick(event => {
        if (!openPendingUntil) return
        if (Date.now() > openPendingUntil) { openPendingUntil = 0; return }
        if (!mc || !mc.player) { openPendingUntil = 0; return }
        var cur = null
        try { cur = mc.screen } catch (e3) { cur = null }
        // 이미 우리 창이 열려 있으면(T 키 직접 열기와 겹친 경우) 다시 열지 않는다
        if (cur && cur === currentScreen) { openPendingUntil = 0; return }
        if (cur) {
          try { mc.setScreen(null) } catch (e4) {}
          return
        }
        openPendingUntil = 0
        openScreen()
        requestRefresh()
      })
    } catch (eTick) {
      console.error(logTag + 'ClientEvents.tick 등록 실패: ' + eTick)
    }
  }
  registerFtbScreenGuard()

  // ══════════════════════════════════════════════════════════════
  // T 키 직접 열기 — FTB 키매핑/키 이벤트에 기대지 않는다
  // ══════════════════════════════════════════════════════════════
  //   FTB Chunks 의 doesKeybindMatch 는 modifiers == 0 만 허용한다.
  //   Caps Lock · Num Lock 이 켜져 있으면 GLFW modifiers 에 그 비트(CAPS=16, NUM=32)가
  //   실려 와서 T(key.ftbchunks.claim_manager)가 통째로 씹힌다. 또 로컬 options.txt 의
  //   키매핑이 claim_manager 가 아닌 다른 값(LargeMap 등)으로 남아 있어도 T 로는
  //   청크 UI 가 열리지 않는다.
  //   → KeyMapping 과 무관하게 GLFW T 를 직접 보고 우리 창을 연다.
  //     1) InputEvent$Key (누를 때 action=1) — 게임 중 화면이 없을 때
  //     2) ClientEvents.tick 에서 InputConstants.isKeyDown 폴백 (이벤트가 안 올 때 대비)
  //   화면(채팅·인벤토리 등)이 열려 있거나 F3 조합(F3+T 리로드)일 때는 무시한다.
  var T_GLFW_KEY = 84
  var F3_GLFW_KEY = 292
  var tPollDown = false
  var tErrLogged = false

  function glfwKeyDown(code) {
    if (!McInputConstants) return false
    try {
      var h = mc.getWindow().getWindow()
      return !!McInputConstants.isKeyDown(h, code)
    } catch (e) { return false }
  }

  function canOpenByT() {
    if (!mc || !mc.player) return false
    var scr = null
    try { scr = mc.screen } catch (e0) { scr = null }
    if (scr) return false
    if (glfwKeyDown(F3_GLFW_KEY)) return false
    return true
  }

  function openByT() {
    try {
      if (currentScreen && mc.screen === currentScreen) return
      openPendingUntil = 0
      openScreen()
      requestRefresh()
      console.info(logTag + 'T 키 → 영토 보호 화면 열기')
    } catch (eT) {
      if (!tErrLogged) { tErrLogged = true; console.error(logTag + 'T 키 처리 실패: ' + eT) }
    }
  }

  try {
    NativeEvents.onEvent('net.neoforged.neoforge.client.event.InputEvent$Key', event => {
      try {
        var key = 0
        var action = 0
        try { key = Number(event.getKey()) } catch (eK) { key = 0 }
        try { action = Number(event.getAction()) } catch (eA) { action = 0 }
        if (key !== T_GLFW_KEY) return
        if (action !== 1) return // GLFW_PRESS (0 = release, 2 = repeat)
        if (!canOpenByT()) return
        openByT()
      } catch (eI) {
        if (!tErrLogged) { tErrLogged = true; console.error(logTag + 'T 키 이벤트 처리 실패: ' + eI) }
      }
    })
  } catch (eRegT) {
    console.error(logTag + 'InputEvent$Key 등록 실패: ' + eRegT)
  }

  try {
    ClientEvents.tick(event => {
      var down = glfwKeyDown(T_GLFW_KEY)
      if (down && !tPollDown) {
        tPollDown = true
        if (canOpenByT()) openByT()
        return
      }
      if (!down) tPollDown = false
    })
  } catch (ePollReg) {
    console.error(logTag + 'T 키 tick 감시 등록 실패: ' + ePollReg)
  }

  // ══════════════════════════════════════════════════════════════
  // 서버 응답 감시 — 화면이 열렸는데 서버 상태가 안 오면 refresh 를 다시 보낸다
  // ══════════════════════════════════════════════════════════════
  //   · 화면을 연 뒤 1.8초가 지나도 아직 상태가 없으면 1.5초 간격으로 refresh 재전송
  //   · 상태가 온 뒤에는 4초마다 refresh (다른 사람의 점령·FTB 명령으로 바뀐 상태를 따라간다)
  //   · 3.5초 동안 응답이 없으면 토스트로 원인(서버 스크립트 미로드 → 서버 재시작/리로드 필요)을 알린다
  //   · 서버가 예전 Chunk_Server_v1.js 거나 아예 없어도 화면은 열리므로, 무반응이면 이 안내가 뜬다.
  try {
    ClientEvents.tick(event => {
      if (!currentScreen) { hbScreen = null; return }
      var cur = null
      try { cur = mc.screen } catch (eA) { cur = null }
      if (cur !== currentScreen) { hbScreen = null; return }
      var now = Date.now()
      if (hbScreen !== cur) {
        hbScreen = cur
        hbOpenedAt = now
        hbLastSent = 0
      }
      var need = false
      if (!st.have) need = (now - hbOpenedAt) >= 1800 && (now - hbLastSent) >= 1500
      else need = (now - lastStateAt) >= 4000 && (now - hbLastSent) >= 2500
      if (need) {
        hbLastSent = now
        sendAct({ act: 'refresh' })
      }
      // 응답이 계속 없으면 토스트를 3초마다 다시 띄워 화면에 남겨 둔다 (4.2초 뒤 사라지는 토스트라서)
      if (!st.have && (now - hbOpenedAt) >= 3500 && (now - msgAt) >= 3000) {
        msgText = '서버 응답이 없습니다 · 서버에 Chunk_Server_v1.js 가 로드됐는지 확인하세요 (서버 재시작 필요)'
        msgOk = false
        msgAt = now
      }
    })
  } catch (eHb) {
    console.error(logTag + 'tick 응답 감시 등록 실패: ' + eHb)
  }

  console.info(logTag + '클라이언트 v1 준비 완료 (다크 베이지 & 올리브 카드형 · 지도 15x15 · 권한 5종 · FTB ChunkScreen 연결)')
})()
