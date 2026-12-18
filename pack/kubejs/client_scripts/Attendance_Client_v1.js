// kubejs/client_scripts/Attendance_Client_v1.js
// 📅 출석부 — 28일 달력형 RPG 출석 화면 (클라이언트)
//
// 필요 파일
//   kubejs/startup_scripts/Attendance_Shared_v1.js   (28일 보상표 · 색 · 텍스처 크기)
//   kubejs/server_scripts/Attendance_Server_v1.js    (판정 · 지급)
//   kubejs/client_scripts/Attendance_Client_v1.js    ← 이 파일
//   kubejs/assets/kubejs/textures/gui/attendance_v1/ (window · page · cell · stamp · ribbon · btn · chest · wax)
//
// ── 화면 구성 ────────────────────────────────────────────────────
//   · 왼쪽: 4주 × 7일 = 28칸 달력. 찍힌 칸에는 금빛 도장(7·14·21·28일차는 붉은 도장 + 상자 아이콘).
//   · 왼쪽 아래: 완주 게이지 — 7 · 14 · 21 · 28일차 노드 4개.
//   · 오른쪽: 고른 칸의 보상(원 + 재료 아이콘) · 연속/누적 · 수령 대기.
//   · 오른쪽 아래: [출석 체크!] (Enter) · [수령 대기 받기].
//   · 도장 연출 — 위에서 쾅 내려찍기 → 화면 흔들림 + 금빛 파문 + 스파크 + "+3,000원" 상승.
//     (Date.now() 기준이라 프레임률과 무관하게 같은 속도로 흐릅니다)
//
// ── 조작 ─────────────────────────────────────────────────────────
//   Enter / Space : 출석 체크        ESC : 닫기        R : 새로고침
//   방향키        : 칸 이동 (고른 칸의 보상을 오른쪽에서 미리 보기)
//   마우스        : 칸 클릭 = 고르기 · 버튼 클릭
//
// ── KubeJS Rhino 1.21.1 규칙 ─────────────────────────────────────
//   · blit 은 11인자(확대/축소)만 · drawString 은 6인자 명시 시그니처 + 5인자 폴백
//   · g.fill 은 끝점 두 개 → 폭/높이는 fillRect 헬퍼로만
//   · 변수는 전부 var (for·if 블록 안 선언 금지) · Java 객체(g·font·mc)에 임의 필드 대입 금지
(() => {
  var GA = global.Attendance
  if (!GA) {
    console.error('[Attendance] kubejs/startup_scripts/Attendance_Shared_v1.js 가 없습니다. 파일을 넣고 게임을 "재시작"하세요.')
    return
  }
  var A = GA.A
  var C = A.C
  // 베이지 통일 — 공유 표는 그대로 두고 이 화면 색만 덮는다
  C.ink=(0xFF453D33|0); C.inkSoft=(0xFF5A5044|0); C.leather=(0xFFC4B59A|0); C.leatherHi=(0xFFD8CDB8|0)
  C.gold=(0xFFA8842C|0); C.goldHi=(0xFF453D33|0); C.goldDeep=(0xFF8A7F6C|0); C.goldDim=(0xFF8A7F6C|0)
  C.parchment=(0xFFE6DCC8|0); C.parchment2=(0xFFD8CDB8|0); C.parchment3=(0xFFC4B59A|0)
  C.textDark=(0xFF453D33|0); C.textSoft=(0xFF5A5044|0); C.textFaint=(0xFF7A6F5F|0)
  C.crimson=(0xFFB03A2E|0); C.crimsonHi=(0xFF9E2B1E|0); C.green=(0xFF5F7D4F|0); C.greenHi=(0xFF4A6B3E|0)

  var McMinecraft = Java.loadClass('net.minecraft.client.Minecraft')
  var McScreen = Java.loadClass('net.minecraft.client.gui.screens.Screen')
  var mc = McMinecraft.getInstance()

  var McRL = null
  try { McRL = Java.loadClass('net.minecraft.resources.ResourceLocation') } catch (eRL) { McRL = null }

  // ══════════════════════════════════════════════════════════════
  // 1. 색 도우미
  // ══════════════════════════════════════════════════════════════
  function argb(a, r, g, b) {
    return (((a & 0xFF) << 24) | ((r & 0xFF) << 16) | ((g & 0xFF) << 8) | (b & 0xFF)) | 0
  }

  function rgbOf(col) {
    var c = col | 0
    return { r: (c >> 16) & 0xFF, g: (c >> 8) & 0xFF, b: c & 0xFF, a: (c >>> 24) & 0xFF }
  }

  function mixColor(c1, c2, t) {
    var a = rgbOf(c1)
    var b = rgbOf(c2)
    var k = Math.max(0, Math.min(1, Number(t) || 0))
    return argb(Math.round(a.a + (b.a - a.a) * k), Math.round(a.r + (b.r - a.r) * k),
      Math.round(a.g + (b.g - a.g) * k), Math.round(a.b + (b.b - a.b) * k))
  }

  function fade(col, amount) {
    var c = rgbOf(col)
    return argb(Math.round(c.a * Math.max(0, Math.min(1, amount))), c.r, c.g, c.b)
  }

  function clamp(v, lo, hi) {
    var n = Number(v) || 0
    if (n < lo) return lo
    if (n > hi) return hi
    return n
  }

  function easeOut(t) {
    var p = clamp(t, 0, 1)
    return 1 - (1 - p) * (1 - p)
  }

  // ══════════════════════════════════════════════════════════════
  // 2. 텍스처 (없으면 전부 코드 그림으로 폴백 — 화면이 죽지 않는다)
  // ══════════════════════════════════════════════════════════════
  var texCache = {}

  // TEX 는 '이름 → 경로' 표라서, 경로로 크기·9-슬라이스를 찾을 때는 반대 표가 필요하다
  var NAME_OF = {}
  for (var tn in A.TEX) {
    if (Object.prototype.hasOwnProperty.call(A.TEX, tn)) NAME_OF[A.TEX[tn]] = tn
  }
  function texRL(path) {
    try {
      if (!path || !McRL) return null
      if (typeof McRL.parse === 'function') return McRL.parse(path)
      return new McRL(path)
    } catch (e) { return null }
  }

  function texReady(path) {
    if (texCache[path] !== undefined) return texCache[path]
    var ok = false
    try {
      var rl = texRL(path)
      if (rl && mc && typeof mc.getResourceManager === 'function') {
        var res = mc.getResourceManager().getResource(rl)
        if (res) ok = (typeof res.isPresent === 'function') ? !!res.isPresent() : !!res
      }
    } catch (e2) { ok = false }
    texCache[path] = ok
    return ok
  }

  function sizeOf(path) {
    var n = NAME_OF[path]
    var s = n ? A.TEX_SIZE[n] : null
    if (!s) return [256, 256]
    return s
  }

  // 11인자 blit — 목적 크기로 늘리거나 줄인다
  function blitTex(g, path, x, y, w, h) {
    if (!(w > 0) || !(h > 0)) return false
    if (!texReady(path)) return false
    var rl = texRL(path)
    if (!rl) return false
    var sz = sizeOf(path)
    var tw = Math.round(sz[0])
    var th = Math.round(sz[1])
    try {
      g.blit(rl, Math.round(x), Math.round(y), Math.round(w), Math.round(h), 0, 0, tw, th, tw, th)
      return true
    } catch (e1) {}
    try {
      g.blit(rl, Math.round(x), Math.round(y), 0, 0, tw, th, tw, th)
      return true
    } catch (e2) {}
    return false
  }

  // 9-슬라이스 — 모서리는 원본 픽셀, 변만 늘린다
  var NINE = {
    window: [48, 12],
    page: [40, 10],
    btnGold: [24, 6],
    btnOff: [24, 6]
  }

  function blitNine(g, path, x, y, w, h) {
    if (!(w > 0) || !(h > 0)) return false
    if (!texReady(path)) return false
    var rl = texRL(path)
    if (!rl) return false
    var spec = NINE[NAME_OF[path] || path]
    if (!spec) return blitTex(g, path, x, y, w, h)
    var sz = sizeOf(path)
    var tw = Math.round(sz[0])
    var th = Math.round(sz[1])
    var bs = Math.round(spec[0])
    var bd = Math.round(spec[1])
    var x0 = Math.round(x)
    var y0 = Math.round(y)
    var w0 = Math.round(w)
    var h0 = Math.round(h)
    if (w0 < bd * 3 + 2 || h0 < bd * 3 + 2) return blitTex(g, path, x0, y0, w0, h0)
    if (bs * 2 >= tw || bs * 2 >= th) return blitTex(g, path, x0, y0, w0, h0)
    var xs = [x0, x0 + bd, x0 + w0 - bd]
    var ws = [bd, w0 - bd * 2, bd]
    var us = [0, bs, tw - bs]
    var uw = [bs, tw - bs * 2, bs]
    var ys = [y0, y0 + bd, y0 + h0 - bd]
    var hs = [bd, h0 - bd * 2, bd]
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
    return blitTex(g, path, x0, y0, w0, h0)
  }

  // 확대/축소를 곁들인 blit (도장이 내려찍힐 때)
  function blitScaled(g, path, cx, cy, w, h, scale) {
    var s = Number(scale) || 1
    var ww = w * s
    var hh = h * s
    var x = cx - ww / 2
    var y = cy - hh / 2
    if (Math.abs(s - 1) < 0.01) return blitTex(g, path, x, y, ww, hh)
    try {
      g.pose().pushPose()
      g.pose().translate(x, y, 0)
      g.pose().scale(s, s, 1)
      var ok = blitTex(g, path, 0, 0, w, h)
      g.pose().popPose()
      return ok
    } catch (e) {
      try { g.pose().popPose() } catch (e2) {}
      return blitTex(g, path, x, y, ww, hh)
    }
  }

  // ══════════════════════════════════════════════════════════════
  // 3. 그리기 기본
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

  function box(g, x, y, w, h, col) {
    if (!(w > 0) || !(h > 0)) return
    fillRect(g, x, y, w, 1, col)
    fillRect(g, x, y + h - 1, w, 1, col)
    fillRect(g, x, y, 1, h, col)
    fillRect(g, x + w - 1, y, 1, h, col)
  }

  function vgrad(g, x, y, w, h, top, bot) {
    if (!(w > 0) || !(h > 0)) return
    var hh = Math.max(1, Math.round(h))
    for (var i = 0; i < hh; i++) {
      var t = hh <= 1 ? 0 : i / (hh - 1)
      fillRect(g, x, y + i, w, 1, mixColor(top, bot, t))
    }
  }

  function bevelBox(g, x, y, w, h, top, bot, edge) {
    if (!(w > 0) || !(h > 0)) return
    vgrad(g, x, y, w, h, top, bot)
    box(g, x, y, w, h, edge)
    fillRect(g, x + 1, y + 1, w - 2, 1, mixColor(edge, C.white, 0.4))
    fillRect(g, x + 1, y + h - 2, w - 2, 1, mixColor(edge, C.ink, 0.5))
  }

  function dashedLine(g, x, y, w, col) {
    for (var i = 0; i < w; i += 3) {
      fillRect(g, x + i, y, Math.min(2, w - i), 1, col)
    }
  }

  function ringCircle(g, cx, cy, rad, col, thick) {
    var rr = Math.round(rad)
    if (rr <= 0) return
    var t = Math.max(1, Math.round(thick || 1))
    var innerR = Math.max(0, rr - t)
    for (var dy = -rr; dy <= rr; dy++) {
      var outer = Math.round(Math.sqrt(Math.max(0, rr * rr - dy * dy)))
      if (outer <= 0) continue
      var inner = 0
      if (Math.abs(dy) < innerR) inner = Math.round(Math.sqrt(Math.max(0, innerR * innerR - dy * dy)))
      if (inner <= 0) {
        fillRect(g, cx - outer, cy + dy, outer * 2 + 1, 1, col)
      } else {
        fillRect(g, cx - outer, cy + dy, outer - inner, 1, col)
        fillRect(g, cx + inner, cy + dy, outer - inner, 1, col)
      }
    }
  }

  // 네 갈래 반짝임
  function sparkle(g, cx, cy, size, col) {
    var s = Math.max(1, Math.round(size))
    fillRect(g, cx, cy - s, 1, s * 2 + 1, col)
    fillRect(g, cx - s, cy, s * 2 + 1, 1, col)
    if (s >= 3) {
      fillRect(g, cx - 1, cy - 1, 3, 3, col)
    }
  }

  // ══════════════════════════════════════════════════════════════
  // 4. 글자 — 6인자 명시 시그니처 + 5인자 폴백
  // ══════════════════════════════════════════════════════════════
  var DRAW_STR_SIG = 'drawString(net.minecraft.client.gui.Font,java.lang.String,int,int,int,boolean)'

  function drawStr(g, font, text, x, y, color, shadow) {
    var s = String(text === undefined || text === null ? '' : text)
    if (!s) return
    var x0 = Math.round(x)
    var y0 = Math.round(y)
    var sh = false // 글씨 그림자 끔 (양피지에서 두 겹으로 보임)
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

  function strW(font, text) {
    var w = 0
    try { w = font.width(String(text === undefined || text === null ? '' : text)) } catch (e) { w = 0 }
    return w
  }

  function drawTextScaled(g, font, text, x, y, scale, color, shadow) {
    var s = String(text === undefined || text === null ? '' : text)
    if (!s) return
    var sc = Number(scale) || 1
    if (sc <= 0.01) return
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

  function drawCenterScaled(g, font, text, cx, y, scale, color, shadow) {
    var s = String(text === undefined || text === null ? '' : text)
    var w = strW(font, s) * (Number(scale) || 1)
    drawTextScaled(g, font, s, Math.round(cx - w / 2), y, scale, color, shadow)
  }

  function fitText(font, text, maxW, scale) {
    var s = String(text === undefined || text === null ? '' : text)
    var sc = Number(scale) || 1
    var w = strW(font, s) * sc
    if (w <= maxW) return sc
    if (w <= 0) return sc
    return Math.max(0.6, sc * (maxW / w))
  }

  function fmtMoney(n) {
    return GA.money(n)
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

  var McSoundEvents = null
  try { McSoundEvents = Java.loadClass('net.minecraft.sounds.SoundEvents') } catch (eSnd) { McSoundEvents = null }
  var McSimpleSound = null
  try { McSimpleSound = Java.loadClass('net.minecraft.client.resources.sounds.SimpleSoundInstance') } catch (eSS) { McSimpleSound = null }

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
    prize: [['PLAYER_LEVELUP', 1.0, 0.85], ['AMETHYST_BLOCK_CHIME', 1.45, 0.50], ['NOTE_BLOCK_PLING', 1.72, 0.20]],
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
  // 6. 배치 — 기준 크기 448 × 250 을 화면 가운데에
  // ══════════════════════════════════════════════════════════════
  var WIN_W = 448
  var WIN_H = 250
  var CELL_W = 36
  var CELL_H = 30
  var GAP_X = 4
  var GAP_Y = 5

  function layoutOf(w, h) {
    var x = Math.round((Number(w) - WIN_W) / 2)
    var y = Math.round((Number(h) - WIN_H) / 2)
    if (x < 0) x = 0
    if (y < 0) y = 0
    var gx = x + 20
    var gy = y + 36
    var gridW = CELL_W * 7 + GAP_X * 6
    var px = gx + gridW + 10
    var pw = (x + WIN_W - 16) - px
    return {
      x: x, y: y, w: WIN_W, h: WIN_H,
      gx: gx, gy: gy, cw: CELL_W, ch: CELL_H, gapx: GAP_X, gapy: GAP_Y,
      gridW: gridW,
      gridH: CELL_H * 4 + GAP_Y * 3,
      px: px, py: y + 32, pw: pw, ph: 154,
      btn: { x: px, y: y + 192, w: pw, h: 22 },
      collect: { x: px, y: y + 216, w: pw, h: 17 },
      gauge: { x: gx, y: y + 180, w: gridW, h: 32 },
      // 상태 문구는 왼쪽(격자) 영역에만 — 오른쪽 'R 새로고침 · ESC 닫기'/수령 버튼과 같은 줄이라
      // 창 전체 폭으로 가운데 정렬하면 긴 문구가 오른쪽 안내와 겹친다
      status: { x: gx, y: y + 219, w: gridW },
      ribbon: { x: x + Math.round(WIN_W / 2) - 72, y: y - 7, w: 144, h: 28 }
    }
  }

  function cellRect(L, day) {
    var d = Math.floor(Number(day) || 1)
    if (d < 1) d = 1
    if (d > A.CYCLE) d = A.CYCLE
    var col = (d - 1) % 7
    var row = Math.floor((d - 1) / 7)
    return {
      x: L.gx + col * (CELL_W + GAP_X),
      y: L.gy + row * (CELL_H + GAP_Y),
      w: CELL_W, h: CELL_H, day: d, col: col, row: row
    }
  }

  function hit(mx, my, x, y, w, h) {
    return mx >= x && mx < x + w && my >= y && my < y + h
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
      openT: nowMs(),
      anim: null,
      banner: null,
      clickFlash: 0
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
  // 8. 아이템 아이콘
  // ══════════════════════════════════════════════════════════════
  var itemCache = {}

  function safeItem(id) {
    var key = String(id || '')
    if (itemCache[key] !== undefined) return itemCache[key]
    var st = null
    // ⚠ Item.of 직접 호출 금지 — 없는 ID 는 잡히지 않는 예외를 던진다.
    //   존재 검사를 거치는 표시용 메이커만 쓴다(실패 null 도 캐시에 남아 재시도 없음).
    var TA = null
    try { TA = global.TradeAuction } catch (eTA) { TA = null }
    try { st = (TA && TA.makeDisplayStack) ? TA.makeDisplayStack(key, 1, '', null) : null } catch (e) { st = null }
    itemCache[key] = st || null
    return itemCache[key]
  }

  function drawItemIcon(g, id, x, y, size) {
    var st = safeItem(id)
    var s = Math.max(6, Math.round(size || 16))
    if (!st) return false
    if (s === 16) {
      try { g.renderItem(st, Math.round(x), Math.round(y)); return true } catch (e) {}
      return false
    }
    var scale = s / 16
    try {
      g.pose().pushPose()
      g.pose().translate(Math.round(x), Math.round(y), 0)
      g.pose().scale(scale, scale, 1)
      g.renderItem(st, 0, 0)
      g.pose().popPose()
      return true
    } catch (e2) {
      try { g.pose().popPose() } catch (e3) {}
      try { g.renderItem(st, Math.round(x), Math.round(y)); return true } catch (e4) {}
    }
    return false
  }

  // ══════════════════════════════════════════════════════════════
  // 9. 화면 그리기 — 배경 · 창틀
  // ══════════════════════════════════════════════════════════════
  function drawBackdrop(g, w, h) {
    fillRect(g, 0, 0, w, h, argb(0xD8, 136, 127, 110))
    // 위아래 그라데이션으로 은은한 조명
    vgrad(g, 0, 0, w, Math.round(h * 0.5), argb(0x38, 151, 136, 111), argb(0x00, 0, 0, 0))
    vgrad(g, 0, h - Math.round(h * 0.45), w, Math.round(h * 0.45), argb(0x00, 0, 0, 0), argb(0x50, 0, 0, 0))
  }

  function drawWindow(g, L) {
    if (blitNine(g, A.TEX.window, L.x, L.y, L.w, L.h)) {
      // 텍스처가 있으면 그 위에 아주 얇은 안쪽 그림자만
      fillRect(g, L.x + 12, L.y + 12, L.w - 24, 1, argb(0x40, 0, 0, 0))
      return
    }
    // 폴백 그림 — 가죽 + 금테
    vgrad(g, L.x, L.y, L.w, L.h, argb(0xFF, 153, 142, 123), argb(0xFF, 143, 133, 116))
    box(g, L.x, L.y, L.w, L.h, C.goldDeep)
    box(g, L.x + 2, L.y + 2, L.w - 4, L.h - 4, argb(0xFF, 141, 131, 114))
    box(g, L.x + 3, L.y + 3, L.w - 6, L.h - 6, C.gold)
    box(g, L.x + 12, L.y + 12, L.w - 24, L.h - 24, argb(0xFF, 138, 128, 112))
  }

  function drawRibbon(g, L) {
    var r = L.ribbon
    var ok = blitTex(g, A.TEX.ribbon, r.x, r.y, r.w, r.h)
    if (!ok) {
      vgrad(g, r.x + 6, r.y + 4, r.w - 12, r.h - 8, argb(0xFF, 159, 146, 123), argb(0xFF, 148, 136, 115))
      box(g, r.x + 6, r.y + 4, r.w - 12, r.h - 8, C.goldDim)
      box(g, r.x + 7, r.y + 5, r.w - 14, r.h - 10, argb(0xFF, 142, 131, 112))
    }
    // 왼쪽 밀랍 인장 = 지금 사이클 번호
    var waxX = r.x + 18
    var waxY = r.y + Math.round((r.h - 15) / 2)
    if (!blitTex(g, A.TEX.wax, waxX, waxY, 15, 15)) {
      ringCircle(g, waxX + 7, waxY + 7, 6, argb(0xFF, 120, 53, 46), 3)
    }
    drawCenterScaled(g, L.fontRef, String(L.cycleNum || 1), waxX + 7, waxY + 4, 0.8, argb(0xFF, 69, 61, 51), true)
  }

  function drawTitle(g, font, L, st) {
    var r = L.ribbon
    var gx = r.x + Math.round(r.w / 2)
    // 부제 (작게, 리본 위쪽)
    drawCenterScaled(g, font, '28일 출석부', gx + 4, r.y + 9, 1.12, C.goldHi, true)
    // 작은 별 장식
    sparkle(g, gx - 46, r.y + 13, 3, fade(C.goldHi, 0.8))
    sparkle(g, gx + 54, r.y + 13, 3, fade(C.goldHi, 0.8))

    if (st && st.banner) return
    // 리본 아래 부제 — 위쪽 빈 자리를 채우고 규칙을 알려 준다
    var subY = L.y + 22
    var subTxt = '매일 한 번 도장을 찍어 보상을 받으세요'
    drawCenterScaled(g, font, subTxt, gx, subY, 0.86, argb(0xC0, 69, 61, 51), true)
    var half = Math.round(strW(font, subTxt) * 0.43) + 8
    dashedLine(g, L.gx, subY + 4, Math.max(0, gx - half - L.gx), argb(0x60, 218, 204, 181))
    dashedLine(g, gx + half, subY + 4, Math.max(0, L.gx + L.gridW - (gx + half)), argb(0x60, 218, 204, 181))
  }

  // ══════════════════════════════════════════════════════════════
  // 10. 28칸 달력
  // ══════════════════════════════════════════════════════════════
  function cellTexture(st, day) {
    if (isDone(st, day)) return A.TEX.cellOn
    if (day === st.todayDay && st.todayClaimable) return A.TEX.cellToday
    return A.TEX.cellOff
  }

  function drawCellBase(g, font, L, st, r, now) {
    var done = isDone(st, r.day)
    var isToday = (r.day === st.todayDay && st.todayClaimable && !done)
    var isSel = (r.day === st.selDay)
    var isHover = (st.hoverDay === r.day)
    var tex = cellTexture(st, r.day)

    // 오늘 칸은 아주 약하게 위아래로 숨쉬는 빛
    if (isToday) {
      var pulse = 0.5 + 0.5 * Math.sin(now / 320)
      fillRect(g, r.x - 2, r.y - 2, r.w + 4, r.h + 4, argb(Math.round(26 + 40 * pulse), 255, 190, 90))
    }

    var ok = blitTex(g, tex, r.x, r.y, r.w, r.h)
    if (!ok) {
      // 폴백: 1px 베벨 카드
      var top = done ? argb(0xFF, 160, 148, 127) : argb(0xFF, 151, 140, 122)
      var bot = done ? argb(0xFF, 150, 138, 117) : argb(0xFF, 143, 133, 116)
      bevelBox(g, r.x, r.y, r.w, r.h, top, bot, done ? C.goldDim : argb(0xFF, 140, 130, 113))
    }

    if (done) {
      // 찍힌 칸 — 살짝 어둡게 눌러 도장이 도드라지게
      fillRect(g, r.x + 1, r.y + 1, r.w - 2, r.h - 2, argb(0x22, 0, 0, 0))
    }

    if (isSel) {
      box(g, r.x - 1, r.y - 1, r.w + 2, r.h + 2, argb(0xCC, 247, 237, 218))
    } else if (isHover) {
      box(g, r.x, r.y, r.w, r.h, argb(0x88, 241, 231, 214))
    }

    // 날짜 숫자 — 양피지 위라 어두운 잉크. 찍힌 칸은 살짝 바랜 색.
    var numCol = argb(0xFF, 86, 79, 66)
    if (done) numCol = argb(0xFF, 132, 121, 101)
    if (isToday) numCol = argb(0xFF, 150, 57, 51)
    drawStr(g, font, String(r.day), r.x + 3, r.y + 3, numCol, true)

    // 완주 칸은 상자 아이콘 — 오늘 칸은 「오늘」 표와 겹치지 않게 위쪽에
    if (GA.isMilestone(r.day)) {
      var lit = done
      var texC = lit ? A.TEX.chestLit : A.TEX.chestLocked
      var chestY = isToday ? r.y + 2 : r.y + r.h - 14
      if (!blitTex(g, texC, r.x + r.w - 13, chestY, 11, 11)) {
        ringCircle(g, r.x + r.w - 8, chestY + 5, 4, lit ? C.goldHi : C.goldDeep, 2)
      }
    }

    // 오늘 표시
    if (isToday) {
      var tagW = strW(font, '오늘') + 6
      var tx = r.x + Math.round((r.w - tagW) / 2)
      var ty = r.y + r.h - 10
      fillRect(g, tx, ty, tagW, 9, argb(0xE0, 120, 48, 43))
      box(g, tx, ty, tagW, 9, argb(0xFF, 241, 227, 203))
      drawCenterScaled(g, font, '오늘', r.x + r.w / 2, ty + 1, 0.82, argb(0xFF, 69, 61, 51), false)
    }
  }

  // 도장 — 찍힌 칸 위에 (연출 중이면 애니메이션)
  function drawCellStamp(g, L, st, r, now, clicks) {
    var done = isDone(st, r.day)
    var anim = st.anim
    var isAnimDay = (anim && anim.day === r.day)
    var tex = GA.isMilestone(r.day) ? A.TEX.stampRed : A.TEX.stampGold
    var size = 21
    var cx = r.x + Math.round(r.w / 2) + 2
    var cy = r.y + Math.round(r.h / 2) + 5

    if (isAnimDay) {
      var el = now - anim.t0
      if (el < 0) el = 0
      var dropMs = 190
      if (el < dropMs) {
        // 위에서 내려찍기 — 크게 시작해서 제자리로
        var p = el / dropMs
        var sc = 2.15 - 1.15 * easeOut(p)
        var dy = -22 * (1 - easeOut(p))
        blitScaled(g, tex, cx, cy + dy, size, size, sc)
        // 떨어지는 잔상
        for (var i = 1; i <= 2; i++) {
          var q = Math.max(0, p - i * 0.16)
          if (q <= 0) continue
          var sc2 = 2.15 - 1.15 * easeOut(q)
          var dy2 = -22 * (1 - easeOut(q))
          blitScaled(g, tex, cx, cy + dy2, size, size, sc2)
        }
        return
      }
      // 찍힌 뒤 — 살짝 튀어올랐다 자리잡기
      var after = el - dropMs
      var settle = 1 + 0.10 * Math.cos(Math.min(1, after / 220) * Math.PI) * (1 - Math.min(1, after / 220))
      blitScaled(g, tex, cx, cy, size, size, settle)
      return
    }

    if (!done) return
    // 찍힌 칸 — 날짜마다 아주 조금씩 기울어진 느낌(위치 흔들림)
    var jx = (r.day % 3) - 1
    var jy = ((r.day + 1) % 2)
    blitScaled(g, tex, cx + jx, cy + jy, size, size, 1)
  }

  function drawParticles(g, L, st, now) {
    var anim = st.anim
    if (!anim) return
    var el = now - anim.t0
    if (el < 190) return
    var after = el - 190
    var r = cellRect(L, anim.day)
    var cx = r.x + Math.round(r.w / 2) + 1
    var cy = r.y + Math.round(r.h / 2) + 4

    // 금빛 파문 (얇은 2겹 — 칸 테두리처럼 보이지 않게 옅게)
    for (var k = 0; k < 2; k++) {
      var t = clamp((after - k * 110) / 520, 0, 1)
      if (t <= 0 || t >= 1) continue
      var rad = 6 + t * (anim.mile > 0 ? 34 : 22)
      var a = Math.round(120 * (1 - t))
      ringCircle(g, cx, cy, Math.round(rad), argb(a, 255, 214, 120), 1)
    }
    // 스파크
    for (var s = 0; s < 5; s++) {
      var ang = (s / 5) * Math.PI * 2 + 0.4
      var tv = clamp((after - 40) / 460, 0, 1)
      if (tv <= 0 || tv >= 1) continue
      var dist = 5 + tv * (anim.mile > 0 ? 30 : 20)
      var sx = Math.round(cx + Math.cos(ang) * dist)
      var sy = Math.round(cy + Math.sin(ang) * dist * 0.8)
      sparkle(g, sx, sy, tv > 0.55 ? 1 : 2, argb(Math.round(190 * (1 - tv)), 255, 232, 160))
    }
    // +금액 상승 — 달력 밖으로 나가지 않게 가운데를 밀어 넣는다
    if (anim.money > 0) {
      var mt = clamp(after / 900, 0, 1)
      if (mt < 1) {
        var my = cy - 14 - mt * 18
        var ma = Math.round(255 * (1 - mt * mt))
        var mtext = '+' + fmtMoney(anim.money) + '원'
        var mtw = strW(L.font, mtext)
        var mcx = clamp(cx, L.gx + mtw / 2 + 2, L.gx + L.gridW - mtw / 2 - 2)
        fillRect(g, mcx - mtw / 2 - 3, my - 1, mtw + 6, 11, argb(Math.round(ma * 0.66), 22, 14, 6))
        drawCenterScaled(g, L.font, mtext, mcx, my, 1.0, argb(ma, 255, 232, 150), true)
      }
    }
    // 받은 아이템 아이콘 — 도장 위로 톡 튀어 오른다
    var items = anim.items || []
    for (var ii = 0; ii < items.length; ii++) {
      var it = clamp((after - 120 - ii * 90) / 700, 0, 1)
      if (it <= 0 || it >= 1) continue
      var ix = cx - 6 + (ii - (items.length - 1) / 2) * 15
      var iy = cy - 2 - it * 16
      drawItemIcon(g, items[ii].id, ix, iy, 12)
      drawCenterScaled(g, L.font, '×' + items[ii].count, ix + 6, iy + 1, 0.7, argb(Math.round(255 * (1 - it)), 255, 240, 200), true)
    }
  }

  // 완주 배너
  function drawBanner(g, font, L, st, now) {
    var b = st.banner
    if (!b) return
    var el = now - b.t0
    var total = 1500
    if (el > total) { st.banner = null; return }
    var inT = clamp(el / 220, 0, 1)
    var outT = clamp((el - (total - 320)) / 320, 0, 1)
    var slide = (1 - easeOut(inT)) * -18 + easeOut(outT) * 18
    var alpha = Math.round(255 * inT * (1 - outT))
    if (alpha <= 4) return
    var w = 200
    var h = 23
    var x = L.gx + Math.round((L.gridW - w) / 2)
    var y = L.gy + 52 + Math.round(slide)

    // 금빛 명판 (버튼과 같은 텍스처) — 도장이 찍히는 순간 툭 나타난다
    if (!blitNine(g, A.TEX.btnGold, x, y, w, h)) {
      fillRect(g, x, y, w, h, argb(0xF0, 40, 18, 15))
      box(g, x, y, w, h, argb(0xFF, 240, 223, 193))
    }
    for (var dxi = 0; dxi < 2; dxi++) {
      var dx2 = dxi === 0 ? x - 4 : x + w + 4
      var dcy = y + Math.round(h / 2)
      fillRect(g, dx2 - 2, dcy - 2, 5, 5, argb(Math.round(alpha * 0.9), 210, 160, 70))
      fillRect(g, dx2 - 1, dcy - 1, 3, 3, argb(Math.round(alpha * 0.9), 255, 232, 168))
    }
    drawCenterScaled(g, font, String(b.text), x + w / 2, y + 6, 1.05, argb(alpha, 62, 32, 8), false)
  }

  function drawGrid(g, font, L, st, now, mx, my, pushClick) {
    st.hoverDay = 0
    for (var day = 1; day <= A.CYCLE; day++) {
      var r = cellRect(L, day)
      if (hit(mx, my, r.x, r.y, r.w, r.h)) st.hoverDay = day
      drawCellBase(g, font, L, st, r, now)
      drawCellStamp(g, L, st, r, now, pushClick)
      if (st.anim && st.anim.day === day) {
        // 연출 중인 칸은 살짝 떨림
        var el = now - st.anim.t0
        if (el > 190 && el < 420) {
          var shake = Math.round(Math.sin((el - 190) / 18) * (1 - (el - 190) / 230) * 2)
          if (shake !== 0) {
            fillRect(g, r.x + shake, r.y, 1, r.h, argb(0x60, 247, 233, 209))
          }
        }
      }
      pushClick(r.x, r.y, r.w, r.h, 'day:' + day)
    }
  }

  // ══════════════════════════════════════════════════════════════
  // 11. 오른쪽 패널 — 고른 칸의 보상
  // ══════════════════════════════════════════════════════════════
  function drawPanel(g, font, L, st, now) {
    var px = L.px
    var py = L.py
    var pw = L.pw
    var ph = L.ph
    if (!blitNine(g, A.TEX.page, px, py, pw, ph)) {
      vgrad(g, px, py, pw, ph, argb(0xF2, 152, 141, 124), argb(0xF2, 144, 134, 117))
      box(g, px, py, pw, ph, argb(0xFF, 140, 130, 113))
      box(g, px + 1, py + 1, pw - 2, ph - 2, argb(0xFF, 174, 159, 132))
    }

    var day = panelDay(st)
    var reward = GA.rewardOf(day)
    var items = GA.itemsOf(day)
    var done = isDone(st, day)
    var isToday = (day === st.todayDay)

    // 제목
    var head = day + '일차 보상'
    if (st.days >= A.CYCLE && !st.claimedToday) head = '다음 출석부 1일차'
    else if (done) head = day + '일차 · 완료'
    else if (isToday && st.todayClaimable) head = day + '일차 · 오늘'
    drawTextScaled(g, font, head, px + 8, py + 7, 1.0, done ? argb(0xFF, 90, 80, 68) : C.goldHi, true)

    // 완주 배지
    if (reward.mile > 0) {
      var badgeW = 30
      var bx = px + pw - badgeW - 7
      var by = py + 6
      fillRect(g, bx, by, badgeW, 10, argb(0xE0, 118, 48, 43))
      box(g, bx, by, badgeW, 10, argb(0xFF, 243, 229, 203))
      drawCenterScaled(g, font, '완주', bx + badgeW / 2, by + 1, 0.8, argb(0xFF, 69, 61, 51), false)
    }

    // 금액
    var my2 = py + 21
    if (!blitTex(g, A.TEX.money, px + 8, my2, 10, 10)) {
      ringCircle(g, px + 13, my2 + 5, 4, C.goldDeep, 2)
    }
    var moneyText = fmtMoney(reward.money) + '원'
    drawTextScaled(g, font, moneyText, px + 21, my2 + 1, 1.12, argb(0xFF, 138, 122, 95), true)

    // 아이템 목록 — 최대 4종까지 한 줄에 하나씩
    var iy = py + 33
    if (items.length === 0) {
      drawStr(g, font, '재료 없음', px + 9, iy + 1, argb(0xFF, 132, 125, 112), false)
    } else {
      for (var i = 0; i < items.length && i < 4; i++) {
        var row = iy + i * 12
        drawItemIcon(g, items[i].id, px + 9, row - 1, 10)
        var label = items[i].label + ' ×' + items[i].count
        var sc = fitText(font, label, pw - 33, 1.0)
        drawTextScaled(g, font, label, px + 22, row + 1, sc, items[i].color, true)
      }
    }

    // 구분선
    var dy = py + 84
    dashedLine(g, px + 8, dy, pw - 16, argb(0x66, 227, 214, 190))

    // 연속 · 누적
    drawTextScaled(g, font, '연속 ' + st.streak + '일 · 최고 ' + st.best + '일', px + 8, dy + 6, 0.94, argb(0xFF, 74, 68, 59), false)
    drawTextScaled(g, font, '누적 ' + st.total + '일 · ' + st.cycle + '번째 출석부', px + 8, dy + 18, 0.94, argb(0xFF, 92, 86, 74), false)

    // 도장 진행
    var barY = dy + 26
    drawTextScaled(g, font, '도장 ' + st.days + ' / ' + A.CYCLE, px + 8, barY, 0.94, argb(0xFF, 58, 53, 45), true)
    var bw = pw - 16
    var bx2 = px + 8
    fillRect(g, bx2, barY + 12, bw, 5, argb(0xFF, 142, 132, 113))
    box(g, bx2, barY + 12, bw, 5, argb(0xFF, 173, 158, 132))
    var fillW = Math.round(bw * clamp(st.days / A.CYCLE, 0, 1))
    if (fillW > 0) {
      vgrad(g, bx2 + 1, barY + 13, Math.max(1, fillW - 1), 3, argb(0xFF, 247, 233, 209), argb(0xFF, 223, 201, 163))
    }
    // 다음 완주
    var nextMile = 0
    for (var m = 0; m < A.MILESTONES.length; m++) {
      if (st.days < A.MILESTONES[m].day) { nextMile = A.MILESTONES[m].day; break }
    }
    var hint = nextMile > 0 ? ('다음 완주까지 ' + (nextMile - st.days) + '일') : '이번 출석부 완주!'
    drawTextScaled(g, font, hint, px + 8, barY + 20, 0.9, argb(0xFF, 104, 97, 84), false)

    // 수령 대기 / 밀린 금액
    var noteY = py + ph - 15
    if (st.pendingCount > 0) {
      var blink = 0.7 + 0.3 * Math.sin(now / 260)
      drawTextScaled(g, font, '수령 대기 ' + st.pendingCount + '개', px + 8, noteY, 0.94,
        argb(Math.round(255 * blink), 168, 44, 30), true)
    } else if (st.owed > 0) {
      drawTextScaled(g, font, '밀린 금액 ' + fmtMoney(st.owed) + '원', px + 8, noteY, 0.9, argb(0xFF, 90, 80, 68), true)
    } else if (shouldShowHint(st)) {
      drawTextScaled(g, font, '칸을 눌러 보상 보기', px + 8, noteY, 0.86, argb(0xFF, 128, 121, 108), false)
    }
  }

  function shouldShowHint(st) {
    if (st.claimedToday) return false
    return !st.todayClaimable
  }

  // ══════════════════════════════════════════════════════════════
  // 12. 완주 게이지 (달력 아래)
  // ══════════════════════════════════════════════════════════════
  function drawGauge(g, font, L, st, now) {
    var G0 = L.gauge
    drawTextScaled(g, font, '완주 보상', G0.x + 1, G0.y + 3, 0.92, argb(0xFF, 90, 80, 68), true)

    var barX = G0.x + 58
    var barW = G0.w - 62
    var barY = G0.y + 10
    var barH = 6
    vgrad(g, barX, barY, barW, barH, argb(0xFF, 152, 141, 121), argb(0xFF, 146, 135, 115))
    box(g, barX - 1, barY - 1, barW + 2, barH + 2, argb(0xFF, 179, 164, 139))
    box(g, barX, barY, barW, barH, argb(0xFF, 139, 128, 109))
    var fw = Math.round(barW * clamp(st.days / A.CYCLE, 0, 1))
    if (fw > 0) {
      vgrad(g, barX, barY, fw, barH, argb(0xFF, 247, 234, 212), argb(0xFF, 217, 195, 157))
      fillRect(g, barX, barY, fw, 1, argb(0xFF, 247, 240, 227))
      fillRect(g, barX + fw - 1, barY, 1, barH, argb(0xFF, 247, 237, 220))
    }

    for (var i = 0; i < A.MILESTONES.length; i++) {
      var ms = A.MILESTONES[i]
      var t = ms.day / A.CYCLE
      var nx = Math.round(barX + barW * t)
      var lit = st.days >= ms.day
      var tex = lit ? A.TEX.chestLit : A.TEX.chestLocked
      var isNext = (!lit && isNextMilestone(st, ms.day))
      var cy = barY + Math.round(barH / 2)
      if (isNext) {
        var pulse = 0.5 + 0.5 * Math.sin(now / 300)
        ringCircle(g, nx, cy, 8, argb(Math.round(90 + 120 * pulse), 255, 206, 120), 1)
      }
      if (lit) {
        ringCircle(g, nx, cy, 7, argb(0x55, 247, 230, 201), 1)
      }
      if (!blitTex(g, tex, nx - 6, cy - 6, 13, 13)) {
        ringCircle(g, nx, cy, 5, lit ? C.goldHi : C.goldDeep, 2)
      }
      drawCenterScaled(g, font, ms.short, nx, barY + barH + 5, 0.78,
        lit ? argb(0xFF, 247, 234, 212) : argb(0xFF, 214, 203, 186), true)
    }
  }

  function isNextMilestone(st, day) {
    for (var i = 0; i < A.MILESTONES.length; i++) {
      if (st.days < A.MILESTONES[i].day) return A.MILESTONES[i].day === day
    }
    return false
  }

  // ══════════════════════════════════════════════════════════════
  // 13. 버튼
  // ══════════════════════════════════════════════════════════════
  function drawButton(g, font, rect, label, sub, enabled, hover, now, pushClick, action, pulse) {
    var tex = enabled ? A.TEX.btnGold : A.TEX.btnOff
    var ok = blitNine(g, tex, rect.x, rect.y, rect.w, rect.h)
    if (!ok) {
      var top = enabled ? argb(0xFF, 174, 158, 129) : argb(0xFF, 153, 145, 131)
      var bot = enabled ? argb(0xFF, 157, 142, 115) : argb(0xFF, 145, 137, 122)
      vgrad(g, rect.x, rect.y, rect.w, rect.h, top, bot)
      box(g, rect.x, rect.y, rect.w, rect.h, enabled ? C.gold : argb(0xFF, 146, 137, 120))
      box(g, rect.x + 1, rect.y + 1, rect.w - 2, rect.h - 2, enabled ? argb(0xFF, 160, 145, 119) : argb(0xFF, 142, 133, 117))
    }
    if (enabled && hover) {
      fillRect(g, rect.x + 2, rect.y + 2, rect.w - 4, rect.h - 4, argb(0x24, 247, 240, 227))
    }
    if (enabled && pulse) {
      var pulse2 = 0.5 + 0.5 * Math.sin(now / 300)
      box(g, rect.x - 1, rect.y - 1, rect.w + 2, rect.h + 2, argb(Math.round(60 + 110 * pulse2), 255, 214, 130))
    }

    var col = enabled ? argb(0xFF, 69, 61, 51) : argb(0xFF, 140, 135, 127)
    if (sub) {
      drawCenterScaled(g, font, label, rect.x + rect.w / 2, rect.y + 4, 1.0, col, true)
      drawCenterScaled(g, font, sub, rect.x + rect.w / 2, rect.y + 13, 0.78, argb(0xFF, 90, 80, 68), false)
    } else {
      drawCenterScaled(g, font, label, rect.x + rect.w / 2, rect.y + Math.round((rect.h - 9) / 2), 1.0, col, true)
    }
    if (action) pushClick(rect.x, rect.y, rect.w, rect.h, action)
  }

  // ══════════════════════════════════════════════════════════════
  // 14. 상태 문구
  // ══════════════════════════════════════════════════════════════
  function statusText(st, now) {
    if (st.anim) {
      var el = now - st.anim.t0
      if (el < 900) return ''
    }
    if (st.msg) return st.msg
    if (st.pendingCount > 0) return '수령 대기 보상이 ' + st.pendingCount + '개 있습니다 — [수령 대기 받기] (R 새로고침)'
    if (st.futureBlocked) return '마지막 출석 기록이 오늘보다 미래입니다 — 날짜가 닿으면 다시 찍을 수 있어요.'
    if (st.claimedToday) return '오늘 출석 완료! 내일 다시 찍을 수 있습니다. (연속 ' + st.streak + '일)'
    if (st.todayClaimable) return '오늘 도장을 찍을 수 있습니다 — [출석 체크!] (Enter)'
    return ''
  }

  // ══════════════════════════════════════════════════════════════
  // 15. 툴팁 (칸에 마우스를 올리면)
  // ══════════════════════════════════════════════════════════════
  function drawTooltip(g, font, st, L, mx, my, w, h) {
    var day = st.hoverDay
    if (!day) return
    if (day === st.selDay) return
    var reward = GA.rewardOf(day)
    var items = GA.itemsOf(day)
    var lines = []
    lines.push(day + '일차' + (reward.mile > 0 ? ' ★완주' : ''))
    lines.push(fmtMoney(reward.money) + '원')
    for (var i = 0; i < items.length; i++) lines.push(items[i].label + ' ×' + items[i].count)
    if (isDone(st, day)) lines.push('완료')

    var maxW = 0
    for (var j = 0; j < lines.length; j++) {
      var lw = strW(font, lines[j])
      if (lw > maxW) maxW = lw
    }
    var tw = maxW + 10
    var th = lines.length * 10 + 6
    var tx = mx + 8
    var ty = my + 6
    if (tx + tw > w - 4) tx = mx - tw - 8
    if (ty + th > h - 4) ty = h - th - 4
    if (tx < 4) tx = 4
    if (ty < 4) ty = 4
    fillRect(g, tx, ty, tw, th, argb(0xEE, 141, 131, 114))
    box(g, tx, ty, tw, th, argb(0xFF, 200, 183, 154))
    for (var k = 0; k < lines.length; k++) {
      var col = k === 0 ? C.goldHi : (k === lines.length - 1 && lines[k] === '완료' ? argb(0xFF, 87, 110, 87) : argb(0xFF, 69, 61, 51))
      drawStr(g, font, lines[k], tx + 5, ty + 3 + k * 10, col, true)
    }
  }

  // ══════════════════════════════════════════════════════════════
  // 16. 화면 만들기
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

  function sendClaim() {
    return sendThrottled('claim', A.PACKET.CLAIM, 1000)
  }

  function sendCollect() {
    return sendThrottled('collect', A.PACKET.COLLECT, 750)
  }

  function sendRefresh() {
    return sendThrottled('refresh', A.PACKET.REFRESH, 1000)
  }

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
      if (!st.todayClaimable) {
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
        this.super$renderBackground(g, mx, my, partialTick)
        var font = this.font
        var st = (this.__attState) ? this.__attState : state
        var now = nowMs()
        var clicks = []
        var W = this.width
        var H = this.height
        var L = layoutOf(W, H)
        L.font = font
        L.fontRef = font
        L.cycleNum = st.cycle
        var pushClick = function (x, y, w, h, action) {
          clicks.push({ x: x, y: y, w: w, h: h, action: action })
        }

        drawBackdrop(g, W, H)
        drawWindow(g, L)
        drawRibbon(g, L)
        drawTitle(g, font, L, st)

        drawGrid(g, font, L, st, now, mx, my, pushClick)
        drawGauge(g, font, L, st, now)
        drawPanel(g, font, L, st, now)

        // 닫기 버튼 (창틀 오른쪽 위)
        var closeX = L.x + L.w - 28
        var closeY = L.y + 6
        var closeHov = hit(mx, my, closeX, closeY, 14, 14)
        fillRect(g, closeX, closeY, 14, 14, closeHov ? argb(0xE0, 120, 51, 45) : argb(0x90, 145, 134, 114))
        box(g, closeX, closeY, 14, 14, closeHov ? argb(0xFF, 247, 235, 212) : argb(0xFF, 187, 171, 144))
        drawCenterScaled(g, font, '×', closeX + 7, closeY + 3, 1.0, argb(0xFF, 69, 61, 51), false)
        pushClick(closeX, closeY, 14, 14, 'close')

        // 메인 버튼
        var canClaim = !!st.todayClaimable
        var btnLabel = canClaim ? '출석 체크!' : (st.claimedToday ? '오늘 완료' : '출석 불가')
        var btnSub = canClaim ? ('Enter · ' + fmtMoney(GA.rewardOf(st.todayDay).money) + '원') : ('연속 ' + st.streak + '일')
        var btnHov = hit(mx, my, L.btn.x, L.btn.y, L.btn.w, L.btn.h)
        drawButton(g, font, L.btn, btnLabel, btnSub, canClaim, btnHov, now, pushClick, canClaim ? 'claim' : '', canClaim)

        // 수령 대기 버튼
        var colRect = L.collect
        var hasPending = (st.pendingCount > 0 || st.owed > 0)
        if (hasPending) {
          var cHov = hit(mx, my, colRect.x, colRect.y, colRect.w, colRect.h)
          drawButton(g, font, colRect, '수령 대기 받기', null, true, cHov, now, pushClick, 'collect', true)
        } else {
          drawTextScaled(g, font, 'R 새로고침 · ESC 닫기', colRect.x + 2, colRect.y + 4, 0.82,
            argb(0xFF, 208, 199, 184), false)
        }

        // 연출
        drawParticles(g, L, st, now)
        drawBanner(g, font, L, st, now)

        // 상태 문구
        var msg = statusText(st, now)
        if (msg) {
          var sc2 = fitText(font, msg, L.status.w, 1.0)
          drawCenterScaled(g, font, msg, L.status.x + L.status.w / 2, L.status.y, Math.min(1.0, sc2), argb(0xFF, 69, 61, 51), true)
        }

        if (st.hoverDay) drawTooltip(g, font, st, L, mx, my, W, H)

        this.__clicks = clicks
      },

      mouseClicked(mx, my, button) {
        if (button === 0 && this.__clicks) {
          for (var i = this.__clicks.length - 1; i >= 0; i--) {
            var a = this.__clicks[i]
            if (hit(mx, my, a.x, a.y, a.w, a.h)) {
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
        }
        return this.super$mouseClicked(mx, my, button)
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

    // 화면 객체에 상태와 배치 함수를 붙여 둔다 (닫힘·갱신 때 같은 창을 다시 찾기 위함)
    try { scr.__attState = state } catch (eS) {}
    try { scr.__attLayout = layoutOf } catch (eL) {}
    try { scr.__attCell = cellRect } catch (eC) {}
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
  // 17. 패킷 수신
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
          if (state.banner) state.banner.t0 = nowMs() + 260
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
  // 날짜 기준은 서버와 같은 Asia/Seoul(UTC+9 고정). 클라이언트 시계가 서버보다
  // 앞서 있으면 서버 날짜가 아직 옛 날짜라 상태가 그대로 돌아오므로, 30초 간격으로만
  // 다시 시도한다. 판정은 어디까지나 서버가 한다.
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

  console.info('[Attendance] 클라이언트 v1 준비 완료 — 28일 출석부 · 도장 연출 · 완주 게이지')
})()
