// kubejs/client_scripts/Attendance_Client_v1.js
// ══════════════════════════════════════════════════════════════════════
//  📅 출석부 — 인벤토리 9탭 일체형 · 다크 베이지 & 올리브 (2026-12-18 리뉴얼)
//
//  · 왼쪽 9탭 세로 독은 Life_Client_v18 과 똑같다 — life_parchment/widgets.png 의
//    tab_on·tab_hover·tab_off 판과 life_parchment/icons.png 의 48x48 컬러 아이콘을 그대로 쓴다.
//    '출석' 탭이 세이지 올리브(#506B3E) 활성 · 다른 탭을 누르면 Life 와 같은 경로로 화면 전환.
//  · 바깥 틀 #C5B9A1 매트 다크 베이지 · 외곽 #4A4232 · 내부 카드 #D0C5AF/#D6CCB7
//    활성/출석 체크 버튼 #506B3E · 글자 #2E2A22 — 파티(Party_v2)·인벤토리(Life_v18)와 통일.
//  · 텍스처 assets/kubejs/textures/gui/attendance_parchment/ (4배 슈퍼샘플 → 설계 px×2)
//      frame.png (win · cellOff · cellDone · cellToday · cellSel · panel · shadow ·
//                 btnSage/Hover · btn/Hover · btnOff · pillSage/Red/Neutral/Dark · barTrack/Olive)
//      stamp_normal.png · stamp_mile.png · chest_locked.png · chest_lit.png · close*.png
//  · 텍스처가 없거나 blit 이 실패하면 그 조각만 fill 그리기로 폴백한다.
//  · 기존 기능 100% 유지: 28일 달력 · 도장 연출(내려찍기·파문·금액) · 완주 배너 ·
//    완주 게이지 · 보상 미리보기 · 수령 대기/밀린 금액 · 방향키/Enter/R/C/ESC · 자정 갱신.
//  · 2026-12-26 형락님: 보상은 원(돈)만 — 보상표 items 가 비어 있어 재료 표시는 그리지 않는다.
//
// 필요 파일
//   kubejs/startup_scripts/Attendance_Shared_v1.js   (28일 보상표 · 색 · 패킷)
//   kubejs/server_scripts/Attendance_Server_v1.js    (판정 · 지급)
//   kubejs/client_scripts/Attendance_Client_v1.js    ← 이 파일
//
// ── 화면 구성 (설계 좌표 = GUI 논리 픽셀 1:1 · 블록 560x316 = 독 48 + 창 512) ──
//   · 머리띠: [달력 아이콘] 출석부 · 28일 출석 · [N번째 출석부] … 도장 수(13 / 28) · 닫기(✕)
//   · 왼쪽: 4주 × 7일 = 28칸 달력. 찍힌 칸은 웜 샌드 카드 + 세이지 잉크 도장
//     (7·14·21·28일차는 테라코타 도장 + 상자 아이콘). 오늘 칸은 밝은 카드 + '오늘' 배지.
//   · 왼쪽 아래: 완주 게이지 — 7 · 14 · 21 · 28일차 노드 4개.
//   · 오른쪽: 고른 칸의 보상(원) · 연속/누적 · 도장 진행 · 다음 완주 안내.
//   · 오른쪽 아래: [출석 체크!] (Enter) · [수령 대기 받기] (C).
//   · 도장 연출 — 위에서 쾅 내려찍기 → 화면 흔들림 + 파문 + 스파크 + "+15,000원" 상승.
//     (Date.now() 기준이라 프레임률과 무관하게 같은 속도로 흐릅니다)
//
// ── 조작 ─────────────────────────────────────────────────────────
//   Enter / Space : 출석 체크        ESC : 닫기        R : 새로고침       C : 수령 대기 받기
//   방향키        : 칸 이동 (고른 칸의 보상을 오른쪽에서 미리 보기)
//   마우스        : 칸 클릭 = 고르기 · 버튼 클릭 · 왼쪽 9탭으로 화면 전환
//
// ── KubeJS Rhino 1.21.1 규칙 ─────────────────────────────────────
//   · blit 은 11인자(확대/축소)만 · drawString 은 6인자 명시 시그니처 + 5인자 폴백
//   · g.fill 은 끝점 두 개 → 폭/높이는 fillRect 헬퍼로만 · 변수는 전부 var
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

  var McInventoryScreen = null
  try { McInventoryScreen = Java.loadClass('net.minecraft.client.gui.screens.inventory.InventoryScreen') } catch (eInv) { McInventoryScreen = null }
  var McSoundEvents = null
  try { McSoundEvents = Java.loadClass('net.minecraft.sounds.SoundEvents') } catch (eSnd) { McSoundEvents = null }
  var McSimpleSound = null
  try { McSimpleSound = Java.loadClass('net.minecraft.client.resources.sounds.SimpleSoundInstance') } catch (eSS) { McSimpleSound = null }

  // ══════════════════════════════════════════════════════════════
  // 1. 색 도우미 · 팔레트 (다크 베이지 & 올리브 — life_parchment · party_parchment 와 같은 값)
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

  var C = {
    ink: (0xFF2E2A22 | 0), inkSoft: (0xFF57503F | 0), inkFaint: (0xFF7A7260 | 0),
    inkGold: (0xFF6E5A2C | 0),
    paper: (0xFFC5B9A1 | 0), paperHi: (0xFFD6CCB7 | 0), paperDk: (0xFFB6AA92 | 0),
    sand: (0xFFD6CCB7 | 0), card: (0xFFD0C5AF | 0),
    line: (0xFF6E6654 | 0), edgeDark: (0xFF4A4232 | 0), lineSoft: (0x886E6654 | 0),
    hiLine: (0x66F7F0E0 | 0),
    offwhite: (0xFFF4F1EA | 0), cream: (0xFFFFF9EC | 0),
    sage: (0xFF506B3E | 0), sageHi: (0xFF92B27A | 0), sageDk: (0xFF33462A | 0),
    sageDeep: (0xFF3D562F | 0), sageLight: (0xFFCDE6B6 | 0),
    red: (0xFFA1453C | 0), redDeep: (0xFF6E2A24 | 0),
    amber: (0xFF8A6420 | 0),
    white: (0xFFFFFFFF | 0),
    dim: (0xB316130E | 0), dimSoft: (0x99120F0B | 0),
    shadow: (0x66000000 | 0), hoverWash: (0x44FFF7E0 | 0),
    goldLight: (0xFFFFE9A8 | 0)
  }

  // 보상 재료 이름 글자색 — 밝은 카드(#D0C5AF) 위에서 읽히도록 짙게 조정
  var ITEM_INK = {
    stone: (0xFF3F6B2C | 0), crystal: (0xFF6B4A96 | 0), down: (0xFF4C4E8E | 0),
    luck: (0xFF8A6420 | 0), protect: (0xFF2F5E86 | 0)
  }

  // ══════════════════════════════════════════════════════════════
  // 2. 텍스처 — assets/kubejs/textures/gui/attendance_parchment/ (+ life_parchment 탭·아이콘)
  //    · TEX_SCALE: 설계 px → 텍스처 texel 배율 (attendance_parchment = 2배, life 원본 = 1배)
  //    · 텍스처가 없거나 blit 이 실패하면 그 조각만 fill 그리기로 폴백
  // ══════════════════════════════════════════════════════════════
  var AP = 'kubejs:textures/gui/attendance_parchment/'
  var TEX = {
    frame: AP + 'frame.png',
    stampNormal: AP + 'stamp_normal.png',
    stampMile: AP + 'stamp_mile.png',
    chestLocked: AP + 'chest_locked.png',
    chestLit: AP + 'chest_lit.png',
    close: AP + 'close.png',
    closeHover: AP + 'close_hover.png',
    money: 'kubejs:textures/gui/money_won.png',
    lifeWidgets: 'kubejs:textures/gui/life_parchment/widgets.png',
    lifeIcons: 'kubejs:textures/gui/life_parchment/icons.png'
  }
  var TEX_SIZE = {
    frame: [512, 512],
    stampNormal: [96, 96], stampMile: [96, 96],
    chestLocked: [48, 48], chestLit: [48, 48],
    close: [36, 36], closeHover: [36, 36],
    money: [32, 32],
    lifeWidgets: [256, 128], lifeIcons: [384, 240]
  }
  var TEX_SCALE = {
    frame: 2,
    stampNormal: 2, stampMile: 2,
    chestLocked: 2, chestLit: 2,
    close: 2, closeHover: 2,
    money: 1,
    lifeWidgets: 1, lifeIcons: 1
  }
  // frame.png 9조각 — [x, y, 모서리 c, 변 e] (설계 px) · build.py 의 N9 와 같아야 한다
  var N9 = {
    win: [0, 0, 14, 16],
    cellOff: [76, 0, 7, 8],
    cellDone: [102, 0, 7, 8],
    cellToday: [128, 0, 7, 8],
    cellSel: [154, 0, 7, 8],
    panel: [180, 0, 7, 8],
    shadow: [0, 48, 14, 8],
    btnSage: [44, 48, 6, 8],
    btnSageHover: [68, 48, 6, 8],
    btn: [92, 48, 6, 8],
    btnHover: [116, 48, 6, 8],
    btnOff: [140, 48, 6, 8],
    pillSage: [0, 84, 5, 6],
    pillRed: [20, 84, 5, 6],
    pillNeutral: [40, 84, 5, 6],
    pillDark: [60, 84, 5, 6],
    barTrack: [96, 84, 2, 6],
    barOlive: [108, 84, 2, 6]
  }
  // Life 위젯 탭 판 (life_parchment/widgets.png 1:1) — Life_Client_v18 의 W 와 같은 값
  var LW = { tab_off: [0, 52, 6, 8], tab_on: [44, 52, 6, 8], tab_hover: [88, 52, 6, 8] }
  // Life 아이콘 (life_parchment/icons.png 48x48 셀) — Life_Client_v18 의 IC 와 같은 값
  var LIC = {
    knight: [0, 192, 48, 48], sprout: [48, 0, 48, 48], coinbag: [96, 0, 48, 48],
    map: [144, 0, 48, 48], party: [192, 0, 48, 48], calendar: [240, 96, 48, 48],
    crown: [288, 96, 48, 48], scales: [336, 96, 48, 48], mail: [0, 144, 48, 48],
    crest: [240, 0, 48, 48], gear: [288, 0, 48, 48], book: [192, 96, 48, 48], skill: [288, 192, 48, 48]
  }
  var TX = { tried: false, map: {}, n: 0, fail: 0 }

  function txRl(path) {
    try {
      var RL = Java.loadClass('net.minecraft.resources.ResourceLocation')
      try { if (typeof RL.fromNamespaceAndPath === 'function') return RL.fromNamespaceAndPath('kubejs', path) } catch (e0) {}
      try { return RL.parse('kubejs:' + path) } catch (e1) {}
      return null
    } catch (e2) { return null }
  }

  function txInit() {
    if (TX.tried) return
    TX.tried = true
    try {
      var rm = null
      try { rm = mc.getResourceManager() } catch (eRm) { rm = null }
      if (!rm) { TX.tried = false; return }
      for (var k in TEX) {
        try {
          var p = String(TEX[k])
          if (p.indexOf('kubejs:') === 0) p = p.substring(7)
          var rl = txRl(p)
          if (!rl) continue
          var res = rm.getResource(rl)
          var present = !!(res && (typeof res.isPresent === 'function' ? res.isPresent() : true))
          if (present) TX.map[k] = rl
        } catch (e1) {}
      }
    } catch (e2) {}
  }

  // 11인자 blit — u/v/sw/sh 는 설계 px 로 넘기고 여기서 TEX_SCALE 배 한다
  function txBlit(g, key, dx, dy, dw, dh, u, v, sw, sh) {
    if (!TX.tried) txInit()
    var rl = TX.map[key]
    var sz = TEX_SIZE[key]
    if (!rl || !sz) return false
    dx = Math.round(dx); dy = Math.round(dy)
    dw = Math.round(dw); dh = Math.round(dh)
    if (dw <= 0 || dh <= 0 || sw <= 0 || sh <= 0) return true
    var sc = TEX_SCALE[key] || 1
    try {
      g.blit(rl, dx, dy, dw, dh, u * sc, v * sc, sw * sc, sh * sc, sz[0], sz[1])
      TX.n++
      return true
    } catch (e) {
      TX.fail++
      delete TX.map[key]
      console.error(logTag + '텍스처 blit 실패(' + key + ') → 기본 그리기로 전환: ' + e)
      return false
    }
  }

  // 고정 크기 PNG — 파일 전체를 표시 크기로
  function txSprite(g, key, x, y, w, h) {
    var sz = TEX_SIZE[key]
    if (!sz) return false
    var sc = TEX_SCALE[key] || 1
    return txBlit(g, key, x, y, w, h, 0, 0, sz[0] / sc, sz[1] / sc)
  }

  // 9조각 — 모서리는 1:1, 변·가운데는 늘린다
  function txNineReg(g, key, reg, x, y, w, h) {
    if (!reg) return false
    var sx = reg[0], sy = reg[1], c = reg[2], e = reg[3]
    x = Math.round(x); y = Math.round(y); w = Math.round(w); h = Math.round(h)
    if (w <= 0 || h <= 0) return true
    var full = 2 * c + e
    if (w < 2 * c + 2 || h < 2 * c + 2) return txBlit(g, key, x, y, w, h, sx, sy, full, full)
    var mw = w - 2 * c
    var mh = h - 2 * c
    if (!txBlit(g, key, x, y, c, c, sx, sy, c, c)) return false
    if (!txBlit(g, key, x + w - c, y, c, c, sx + c + e, sy, c, c)) return false
    if (!txBlit(g, key, x, y + h - c, c, c, sx, sy + c + e, c, c)) return false
    if (!txBlit(g, key, x + w - c, y + h - c, c, c, sx + c + e, sy + c + e, c, c)) return false
    if (!txBlit(g, key, x + c, y, mw, c, sx + c, sy, e, c)) return false
    if (!txBlit(g, key, x + c, y + h - c, mw, c, sx + c, sy + c + e, e, c)) return false
    if (!txBlit(g, key, x, y + c, c, mh, sx, sy + c, c, e)) return false
    if (!txBlit(g, key, x + w - c, y + c, c, mh, sx + c + e, sy + c, c, e)) return false
    if (!txBlit(g, key, x + c, y + c, mw, mh, sx + c, sy + c, e, e)) return false
    return true
  }

  function txNine(g, key, name, x, y, w, h) {
    return txNineReg(g, key, N9[name], x, y, w, h)
  }

  // 48x48 Life 아이콘 (life_parchment/icons.png) — 탭 독 · 머리띠 전용
  function txLifeIcon(g, name, x, y, size) {
    var reg = LIC[name]
    if (!reg) return false
    var s = size || 16
    return txBlit(g, 'lifeIcons', x, y, s, s, reg[0], reg[1], 48, 48)
  }

  // 원화 아이콘 (gui/money_won.png · 32x32)
  function txMoney(g, x, y, size) {
    return txBlit(g, 'money', x, y, size, size, 0, 0, 32, 32)
  }

  // ══════════════════════════════════════════════════════════════
  // 3. 그리기 기본
  // ══════════════════════════════════════════════════════════════
  function fillRect(g, x, y, w, h, col) {
    if (w <= 0 || h <= 0) return
    try { g.fill(Math.round(x), Math.round(y), Math.round(x + w), Math.round(y + h), (col | 0)) } catch (e) {}
  }

  function boxBorder(g, x, y, w, h, col) {
    if (w <= 0 || h <= 0) return
    fillRect(g, x, y, w, 1, col)
    fillRect(g, x, y + h - 1, w, 1, col)
    fillRect(g, x, y, 1, h, col)
    fillRect(g, x + w - 1, y, 1, h, col)
  }

  function roundRect(g, x, y, w, h, r, body, edge) {
    if (w <= 0 || h <= 0) return
    fillRect(g, x + r, y, w - r * 2, h, body)
    fillRect(g, x, y + r, r, h - r * 2, body)
    fillRect(g, x + w - r, y + r, r, h - r * 2, body)
    if (edge === undefined || edge === null) return
    fillRect(g, x + r, y, w - r * 2, 1, edge)
    fillRect(g, x + r, y + h - 1, w - r * 2, 1, edge)
    fillRect(g, x, y + r, 1, h - r * 2, edge)
    fillRect(g, x + w - 1, y + r, 1, h - r * 2, edge)
  }

  var GRAD_OK = true
  function vgrad(g, x, y, w, h, top, bot) {
    if (w <= 0 || h <= 0) return
    if (GRAD_OK) {
      try {
        g.fillGradient(Math.round(x), Math.round(y), Math.round(x + w), Math.round(y + h), top | 0, bot | 0)
        return
      } catch (e) { GRAD_OK = false }
    }
    fillRect(g, x, y, w, h, top)
  }

  function dashedLine(g, x, y, w, col) {
    for (var i = 0; i < w; i += 4) {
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
    if (s >= 3) fillRect(g, cx - 1, cy - 1, 3, 3, col)
  }

  // 작은 마름모 점 — 배지 앞 점 표식
  function gemDot(g, cx, cy, r, col) {
    fillRect(g, cx - 1, cy - r, 3, r * 2 + 1, col)
    fillRect(g, cx - r, cy - 1, r * 2 + 1, 3, col)
  }

  function hit(mx, my, x, y, w, h) {
    return mx >= x && mx < x + w && my >= y && my < y + h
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

  function drawTextScaled(g, font, text, x, y, scale, color, shadow) {
    var s = String(text === undefined || text === null ? '' : text)
    if (!s) return
    var sc = Number(scale) || 1
    if (sc <= 0.01) return
    if (Math.abs(sc - 1) < 0.01) { drawStr(g, font, s, x, y, color, shadow); return }
    try {
      g.pose().pushPose()
      g.pose().translate(Math.round(x), Math.round(y), 0)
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
    var sc = Number(scale) || 1
    var w = strW(font, s) * sc
    drawTextScaled(g, font, s, Math.round(cx - w / 2), y, sc, color, shadow)
  }

  function drawRightScaled(g, font, text, right, y, scale, color, shadow) {
    var s = String(text === undefined || text === null ? '' : text)
    var sc = Number(scale) || 1
    var w = strW(font, s) * sc
    drawTextScaled(g, font, s, Math.round(right - w), y, sc, color, shadow)
  }

  function fitText(font, text, maxW, scale) {
    var s = String(text === undefined || text === null ? '' : text)
    var sc = Number(scale) || 1
    var w = strW(font, s) * sc
    if (w <= maxW) return sc
    if (w <= 0) return sc
    return Math.max(0.6, sc * (maxW / w))
  }

  function fit(font, text, maxW) {
    var s = String(text === undefined || text === null ? '' : text)
    if (strW(font, s) <= maxW) return s
    var out = s
    while (out.length > 1 && strW(font, out + '…') > maxW) out = out.substring(0, out.length - 1)
    return out + '…'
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
    try { var ra = (typeof global !== 'undefined' && global) ? global.RaksAudio : null; if (ra && ra.cli && typeof ra.cli.playUi === 'function') return ra.cli.playUi(name, pitch) } catch (eRa) {}   // 🔊 18번 사운드 믹서: UI 배율(0~100%) 곱해 재생 — 실패/음소거 시 아래 원래 경로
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
  // 6. 배치 — 설계 좌표 (GUI 논리 픽셀 1:1 · Life_Client_v18 과 같은 크기)
  //    블록 560 x 316 = [왼쪽 9탭 독 48] + [출석부 창 512]
  //    화면이 작으면 통째로 k 배율로 줄인다 (pose translate + scale)
  // ══════════════════════════════════════════════════════════════
  var W = 560
  var H = 316

  // 2026-12-29 — 사이드 독 탭을 차원별로 통일 (생활 7탭 · 모험/보스 7탭). 고정 TABS 대신 global.MenuCore.tabsForDim(dimIdNow())
  //   차원 읽기 3중 안전화: ① mc.level.dimension() ② mc.player.level().dimension() ③ Client.level + 'namespace:path' 정규화
  //   ('ResourceKey[minecraft:dimension / kubejs:rrpg]' 표기도 kubejs:rrpg 로 뽑는다)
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
  var TAB_W = 48
  var TAB_H = 28
  var TAB_GAP = 2
  var TAB_STEP = TAB_H + TAB_GAP
  var TAB_ROWS = SIDE_BASE_TABS.length
  var TAB_STRIP_H = (TAB_ROWS - 1) * TAB_STEP + TAB_H   // 208 (참고값)
  // 2026-12-20 형락님: 위 6탭은 창 맨 위에서 시작 · '메뉴' 탭 1개만 창 맨 아래 고정
  var DOCK_TOP = 14
  var DOCK_BOTTOM = 14
  var DOCK_Y = DOCK_TOP                                   // 14 — 첫 탭(캐릭터) 위 여백
  var DOCK_MENU_Y = H - DOCK_BOTTOM - TAB_H               // 316 → 274

  // 출석부 창 (블록 좌표)
  var M = { x: 48, y: 0, w: 512, h: 316 }
  var HDR = {
    iconX: 64, iconY: 11, iconSize: 16,
    titleX: 84, titleY: 10, titleScale: 1.8,
    subGap: 7, subY: 17,
    badgeY: 13, badgeH: 16,
    countRight: 518, countY: 17,
    closeX: 528, closeY: 10, closeSize: 18,
    divY: 40, divX0: 62, divX1: 546
  }
  var SUB = { y: 49 }
  var CELL_W = 38
  var CELL_H = 34
  var GAP_X = 4
  var GAP_Y = 5
  var GRID = { x: 62, y: 64, w: 290, h: 151 }
  var GAUGE = { x: 62, y: 220, w: 290, h: 32 }
  var PANEL = { x: 364, y: 52, w: 182, h: 178 }
  var CLAIM = { x: 364, y: 238, w: 182, h: 30 }
  var COLLECT = { x: 364, y: 274, w: 182, h: 20 }
  var STATUS = { x: 62, y: 266, w: 290 }
  var KEYHINT = { x: 62, y: 284, w: 290 }

  var LAY = { k: 1, ox: 0, oy: 0 }

  function layout(sw, sh) {
    var k = 1
    var availW = sw - 12
    var availH = sh - 8
    if (W > availW || H > availH) {
      k = Math.min(availW / W, availH / H)
      if (k < 0.45) k = 0.45
    }
    LAY.k = k
    LAY.ox = Math.round((sw - W * k) / 2)
    LAY.oy = Math.round((sh - H * k) / 2)
    return LAY
  }

  function sideTabRect(i, tabCount) {
    var n = (tabCount && tabCount > 0) ? tabCount : sideTabsNow().length
    var y = (i === n - 1) ? DOCK_MENU_Y : (DOCK_Y + i * TAB_STEP)
    return { x: 0, y: y, w: TAB_W, h: TAB_H }
  }

  function cellRect(day) {
    var d = Math.floor(Number(day) || 1)
    if (d < 1) d = 1
    if (d > A.CYCLE) d = A.CYCLE
    var col = (d - 1) % 7
    var row = Math.floor((d - 1) / 7)
    return {
      x: GRID.x + col * (CELL_W + GAP_X),
      y: GRID.y + row * (CELL_H + GAP_Y),
      w: CELL_W, h: CELL_H, day: d, col: col, row: row
    }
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
  // 9. 화면 그리기 — 창 · 왼쪽 9탭 독 · 머리띠
  // ══════════════════════════════════════════════════════════════
  function drawWindow(g) {
    if (!txNine(g, 'frame', 'shadow', M.x - 5, M.y - 2, M.w + 10, M.h + 6)) {
      fillRect(g, M.x - 4, M.y + 2, M.w + 8, M.h + 2, C.shadow)
    }
    if (!txNine(g, 'frame', 'win', M.x, M.y, M.w, M.h)) {
      vgrad(g, M.x, M.y, M.w, M.h, C.paperHi, C.paperDk)
      boxBorder(g, M.x, M.y, M.w, M.h, C.edgeDark)
      boxBorder(g, M.x + 4, M.y + 4, M.w - 8, M.h - 8, C.line)
    }
  }

  // 왼쪽 9탭 독 — Life_Client_v18 · Party_Client_v2 와 같은 모양
  function drawSideTab(g, font, x, y, tab, sel, hov) {
    var th = TAB_H
    var ox = sel ? -4 : 0
    var ow = sel ? TAB_W + 4 : TAB_W
    var bx = x + ox
    var reg = sel ? LW.tab_on : (hov ? LW.tab_hover : LW.tab_off)
    if (!txNineReg(g, 'lifeWidgets', reg, bx, y, ow, th)) {
      fillRect(g, bx, y, ow, th, sel ? C.sage : C.paperHi)
      boxBorder(g, bx, y, ow, th, sel ? C.sageDk : C.line)
    }
    var isz = 16
    var iconX = bx + Math.round((ow - isz) / 2)
    if (!txLifeIcon(g, tab.glyph, iconX, y + 1, isz)) {
      fillRect(g, iconX + 3, y + 4, 10, 10, sel ? C.sageHi : C.sageDeep)
    }
    var label = fit(font, tab.label, ow - 4)
    drawCenterScaled(g, font, label, bx + Math.round(ow / 2), y + th - 10,
      1, sel ? C.offwhite : (hov ? C.ink : C.inkSoft), false)
  }

  function drawSidebar(g, font, mx, my, pushClick) {
    var i
    var hovIdx = -1
    var rects = []
    var tabs = sideTabsNow()
    var n = tabs.length
    for (i = 0; i < n; i++) {
      var r = sideTabRect(i, n)
      rects.push(r)
      var sel = (tabs[i].id === 'menu')
      var hov = !sel && hit(mx, my, r.x, r.y, r.w, r.h)
      if (hov) { hovIdx = i; continue }
      drawSideTab(g, font, r.x, r.y, tabs[i], sel, false)
    }
    if (hovIdx >= 0) {
      drawSideTab(g, font, rects[hovIdx].x, rects[hovIdx].y, tabs[hovIdx], false, true)
    }
    for (i = 0; i < n; i++) {
      if (tabs[i].id === 'menu') continue
      var ar = rects[i]
      pushClick(ar.x, ar.y, ar.w, ar.h, 'tab:' + tabs[i].id)
    }
  }

  function drawHeader(g, font, st, mx, my, pushClick) {
    var h = HDR
    if (!txLifeIcon(g, 'calendar', h.iconX, h.iconY, h.iconSize)) {
      fillRect(g, h.iconX + 2, h.iconY + 3, 12, 11, C.sage)
    }
    drawTextScaled(g, font, '출석부', h.titleX, h.titleY, h.titleScale, C.ink, false)
    var titleW = strW(font, '출석부') * h.titleScale
    var subX = h.titleX + titleW + h.subGap
    drawStr(g, font, '· 28일 출석', subX, h.subY, C.inkSoft, false)
    var subW = strW(font, '· 28일 출석')
    var badgeX = Math.round(subX + subW + 10)
    var badgeText = Math.max(1, Math.floor(st.cycle || 1)) + '번째 출석부'
    var maxBadgeW = Math.max(40, h.countRight - 46 - badgeX)
    var bw0 = Math.max(34, Math.round(strW(font, badgeText)) + 22)
    var bw = Math.min(maxBadgeW, bw0)
    if (!txNine(g, 'frame', 'pillSage', badgeX, h.badgeY, bw, h.badgeH)) {
      roundRect(g, badgeX, h.badgeY, bw, h.badgeH, h.badgeH / 2, C.sage, C.edgeDark)
    }
    gemDot(g, badgeX + 7, h.badgeY + Math.round(h.badgeH / 2), 1, C.sageLight)
    drawStr(g, font, fit(font, badgeText, bw - 19), badgeX + 13, h.badgeY + Math.round((h.badgeH - 9) / 2),
      C.offwhite, false)

    // 도장 수 (찍은 칸 / 28)
    var countText = Math.floor(st.days || 0) + ' / ' + A.CYCLE
    drawRightScaled(g, font, countText, h.countRight, h.countY, 1, C.ink, false)

    // 닫기 — 텍스처 단추
    var cb = { x: h.closeX, y: h.closeY, w: h.closeSize, h: h.closeSize }
    var chov = hit(mx, my, cb.x, cb.y, cb.w, cb.h)
    if (!txSprite(g, chov ? 'closeHover' : 'close', cb.x, cb.y, cb.w, cb.h)) {
      roundRect(g, cb.x, cb.y, cb.w, cb.h, 4, chov ? C.red : C.inkSoft, C.edgeDark)
      drawCenterScaled(g, font, '✕', cb.x + cb.w / 2, cb.y + 5, 1, C.cream, false)
    }
    pushClick(cb.x, cb.y, cb.w, cb.h, 'close')

    // 구분선 — 가는 선 + 아래 밝은 선
    fillRect(g, h.divX0, h.divY, h.divX1 - h.divX0, 1, C.lineSoft)
    fillRect(g, h.divX0, h.divY + 1, h.divX1 - h.divX0, 1, C.hiLine)
  }

  function drawSubtitle(g, font) {
    var cx = GRID.x + Math.round(GRID.w / 2)
    var subTxt = '매일 한 번 도장을 찍어 보상을 받으세요'
    var sc = fitText(font, subTxt, GRID.w - 20, 0.86)
    drawCenterScaled(g, font, subTxt, cx, SUB.y, sc, C.inkSoft, false)
    var half = Math.round(strW(font, subTxt) * sc / 2) + 8
    var lineCol = argb(0x99, 110, 102, 84)
    dashedLine(g, GRID.x, SUB.y + 4, Math.max(0, cx - half - GRID.x), lineCol)
    dashedLine(g, cx + half, SUB.y + 4, Math.max(0, GRID.x + GRID.w - (cx + half)), lineCol)
  }

  // ══════════════════════════════════════════════════════════════
  // 10. 28칸 달력
  // ══════════════════════════════════════════════════════════════
  function cellTexName(st, day) {
    if (isDone(st, day)) return 'cellDone'
    if (day === st.todayDay && st.todayClaimable) return 'cellToday'
    return 'cellOff'
  }

  function drawCellBase(g, font, st, r, now) {
    var done = isDone(st, r.day)
    var isToday = (r.day === st.todayDay && st.todayClaimable && !done)
    var isSel = (r.day === st.selDay)
    var isHover = (st.hoverDay === r.day)
    var key = cellTexName(st, r.day)

    // 오늘 칸은 아주 약하게 숨쉬는 세이지 빛무리
    if (isToday) {
      var pulse = 0.5 + 0.5 * Math.sin(now / 320)
      fillRect(g, r.x - 2, r.y - 2, r.w + 4, r.h + 4, argb(Math.round(24 + 44 * pulse), 146, 178, 122))
    }

    if (!txNine(g, 'frame', key, r.x, r.y, r.w, r.h)) {
      var top = done ? C.paperHi : (isToday ? C.cream : C.paper)
      var bot = done ? C.sand : (isToday ? C.paperHi : C.paperDk)
      vgrad(g, r.x, r.y, r.w, r.h, top, bot)
      boxBorder(g, r.x, r.y, r.w, r.h, isToday ? C.sage : C.line)
    }

    if (isHover && !isSel) {
      fillRect(g, r.x + 1, r.y + 1, r.w - 2, r.h - 2, C.hoverWash)
      boxBorder(g, r.x, r.y, r.w, r.h, C.sageHi)
    }

    // 날짜 숫자 — 밝은 카드 위라 짙은 잉크. 찍힌 칸은 살짝 바랜 색, 오늘은 테라코타.
    var numCol = C.ink
    if (done) numCol = C.inkFaint
    if (isToday) numCol = C.red
    drawStr(g, font, String(r.day), r.x + 4, r.y + 3, numCol, false)

    // 완주 칸은 상자 아이콘 — 오른쪽 위 (숫자와 겹치지 않게)
    if (GA.isMilestone(r.day)) {
      var lit = done
      var chKey = lit ? 'chestLit' : 'chestLocked'
      if (!txSprite(g, chKey, r.x + r.w - 15, r.y + 3, 11, 11)) {
        ringCircle(g, r.x + r.w - 9, r.y + 8, 4, lit ? C.sage : C.inkFaint, 2)
      }
    }

    // 오늘 표시 — 카드 아래 가운데 테라코타 배지
    if (isToday) {
      var tagW = Math.round(strW(font, '오늘')) + 10
      var tx = r.x + Math.round((r.w - tagW) / 2)
      var ty = r.y + r.h - 14
      if (!txNine(g, 'frame', 'pillRed', tx, ty, tagW, 11)) {
        fillRect(g, tx, ty, tagW, 11, C.red)
        boxBorder(g, tx, ty, tagW, 11, C.edgeDark)
      }
      drawCenterScaled(g, font, '오늘', r.x + r.w / 2, ty + 2, 0.82, C.offwhite, false)
    }
  }

  // 도장 — 찍힌 칸 위에 (연출 중이면 애니메이션)
  function drawCellStamp(g, st, r, now) {
    var done = isDone(st, r.day)
    var anim = st.anim
    var isAnimDay = (anim && anim.day === r.day)
    var key = GA.isMilestone(r.day) ? 'stampMile' : 'stampNormal'
    var size = 22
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
        blitStamp(g, key, cx, cy + dy, size, sc)
        // 떨어지는 잔상
        for (var i = 1; i <= 2; i++) {
          var q = Math.max(0, p - i * 0.16)
          if (q <= 0) continue
          var sc2 = 2.15 - 1.15 * easeOut(q)
          var dy2 = -22 * (1 - easeOut(q))
          blitStamp(g, key, cx, cy + dy2, size, sc2)
        }
        return
      }
      // 찍힌 뒤 — 살짝 튀어올랐다 자리잡기
      var after = el - dropMs
      var settle = 1 + 0.10 * Math.cos(Math.min(1, after / 220) * Math.PI) * (1 - Math.min(1, after / 220))
      blitStamp(g, key, cx, cy, size, settle)
      return
    }

    if (!done) return
    // 찍힌 칸 — 날짜마다 아주 조금씩 기울어진 느낌(위치 흔들림)
    var jx = (r.day % 3) - 1
    var jy = ((r.day + 1) % 2)
    blitStamp(g, key, cx + jx, cy + jy, size, 1)
  }

  // 도장 텍스처를 가운데 기준 배율로 그린다
  function blitStamp(g, key, cx, cy, size, scale) {
    var s = Number(scale) || 1
    if (Math.abs(s - 1) < 0.01) return txSprite(g, key, cx - size / 2, cy - size / 2, size, size)
    try {
      g.pose().pushPose()
      g.pose().translate(Math.round(cx - size * s / 2), Math.round(cy - size * s / 2), 0)
      g.pose().scale(s, s, 1)
      var ok = txSprite(g, key, 0, 0, size, size)
      g.pose().popPose()
      return ok
    } catch (e) {
      try { g.pose().popPose() } catch (e2) {}
      return txSprite(g, key, cx - size * s / 2, cy - size * s / 2, size * s, size * s)
    }
  }

  function drawParticles(g, L, st, now) {
    var anim = st.anim
    if (!anim) return
    var el = now - anim.t0
    if (el < 190) return
    var after = el - 190
    var r = cellRect(anim.day)
    var cx = r.x + Math.round(r.w / 2) + 1
    var cy = r.y + Math.round(r.h / 2) + 4

    // 파문 (얇은 2겹 — 칸 테두리처럼 보이지 않게 옅게)
    for (var k = 0; k < 2; k++) {
      var t = clamp((after - k * 110) / 520, 0, 1)
      if (t <= 0 || t >= 1) continue
      var rad = 6 + t * (anim.mile > 0 ? 34 : 22)
      var a = Math.round(150 * (1 - t))
      ringCircle(g, cx, cy, Math.round(rad), argb(a, 214, 170, 70), 1)
    }
    // 스파크
    for (var s = 0; s < 5; s++) {
      var ang = (s / 5) * Math.PI * 2 + 0.4
      var tv = clamp((after - 40) / 460, 0, 1)
      if (tv <= 0 || tv >= 1) continue
      var dist = 5 + tv * (anim.mile > 0 ? 30 : 20)
      var sx = Math.round(cx + Math.cos(ang) * dist)
      var sy = Math.round(cy + Math.sin(ang) * dist * 0.8)
      sparkle(g, sx, sy, tv > 0.55 ? 1 : 2, argb(Math.round(210 * (1 - tv)), 214, 170, 70))
    }
    // +금액 상승 — 달력 밖으로 나가지 않게 가운데를 밀어 넣는다
    if (anim.money > 0) {
      var mt = clamp(after / 900, 0, 1)
      if (mt < 1) {
        var my = cy - 14 - mt * 18
        var ma = Math.round(255 * (1 - mt * mt))
        var mtext = '+' + fmtMoney(anim.money) + '원'
        var mtw = strW(L.font, mtext)
        var mcx = clamp(cx, GRID.x + mtw / 2 + 3, GRID.x + GRID.w - mtw / 2 - 3)
        fillRect(g, mcx - mtw / 2 - 4, my - 2, mtw + 8, 13, argb(Math.round(ma * 0.82), 46, 40, 30))
        boxBorder(g, mcx - mtw / 2 - 4, my - 2, mtw + 8, 13, argb(Math.round(ma * 0.9), 214, 196, 160))
        drawCenterScaled(g, L.font, mtext, mcx, my, 1.0, argb(ma, 255, 233, 168), false)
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
      drawCenterScaled(g, L.font, '×' + items[ii].count, ix + 6, iy + 1, 0.7, argb(Math.round(255 * (1 - it)), 255, 250, 235), false)
    }
  }

  // 완주 배너 — 짙은 올리브 띠 + 크림 글씨 (알파가 자연스럽게 흐른다)
  function drawBanner(g, font, st, now) {
    var b = st.banner
    if (!b) return
    var el = now - b.t0
    var total = 1500
    if (el > total) { st.banner = null; return }
    if (el < 0) return
    var inT = clamp(el / 220, 0, 1)
    var outT = clamp((el - (total - 320)) / 320, 0, 1)
    var slide = (1 - easeOut(inT)) * -18 + easeOut(outT) * 18
    var alpha = Math.round(255 * inT * (1 - outT))
    if (alpha <= 4) return
    var w = 220
    var h = 24
    var x = GRID.x + Math.round((GRID.w - w) / 2)
    var y = GRID.y + 52 + Math.round(slide)

    fillRect(g, x, y, w, h, argb(Math.round(alpha * 0.92), 61, 86, 47))
    boxBorder(g, x, y, w, h, argb(alpha, 214, 230, 190))
    fillRect(g, x + 1, y + 1, w - 2, 1, argb(Math.round(alpha * 0.5), 240, 246, 226))
    for (var dxi = 0; dxi < 2; dxi++) {
      var dx2 = dxi === 0 ? x - 5 : x + w + 5
      var dcy = y + Math.round(h / 2)
      gemDot(g, dx2, dcy, 2, argb(alpha, 214, 178, 104))
    }
    drawCenterScaled(g, font, String(b.text), x + w / 2, y + 7, 1.05, argb(alpha, 255, 250, 235), false)
  }

  function drawGrid(g, font, st, now, mx, my, pushClick) {
    st.hoverDay = 0
    for (var day = 1; day <= A.CYCLE; day++) {
      var r = cellRect(day)
      if (hit(mx, my, r.x, r.y, r.w, r.h)) st.hoverDay = day
      drawCellBase(g, font, st, r, now)
      drawCellStamp(g, st, r, now)
      if (st.anim && st.anim.day === day) {
        // 연출 중인 칸은 살짝 떨림
        var el = now - st.anim.t0
        if (el > 190 && el < 420) {
          var shake = Math.round(Math.sin((el - 190) / 18) * (1 - (el - 190) / 230) * 2)
          if (shake !== 0) {
            fillRect(g, r.x + shake, r.y + 2, 1, r.h - 4, argb(0x66, 80, 107, 62))
          }
        }
      }
      pushClick(r.x, r.y, r.w, r.h, 'day:' + day)
    }
    // 고른 칸 테두리 링 — 스탬프 위에 마지막으로
    var sr = cellRect(st.selDay)
    if (!txNine(g, 'frame', 'cellSel', sr.x - 1, sr.y - 1, sr.w + 2, sr.h + 2)) {
      boxBorder(g, sr.x - 1, sr.y - 1, sr.w + 2, sr.h + 2, C.sage)
    }
  }

  // ══════════════════════════════════════════════════════════════
  // 11. 오른쪽 패널 — 고른 칸의 보상
  // ══════════════════════════════════════════════════════════════
  function drawPanel(g, font, st, now) {
    var px = PANEL.x
    var py = PANEL.y
    var pw = PANEL.w
    var ph = PANEL.h
    if (!txNine(g, 'frame', 'panel', px, py, pw, ph)) {
      vgrad(g, px, py, pw, ph, C.card, C.paper)
      boxBorder(g, px, py, pw, ph, C.line)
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
    var headCol = C.ink
    if (done) headCol = C.inkSoft
    else if (isToday && st.todayClaimable) headCol = C.sageDeep
    drawTextScaled(g, font, fit(font, head, pw - 56), px + 10, py + 8, 0.98, headCol, false)

    // 완주 배지
    if (reward.mile > 0) {
      var badgeW = 34
      var bx = px + pw - badgeW - 9
      var by = py + 7
      if (!txNine(g, 'frame', 'pillRed', bx, by, badgeW, 13)) {
        fillRect(g, bx, by, badgeW, 13, C.red)
        boxBorder(g, bx, by, badgeW, 13, C.edgeDark)
      }
      drawCenterScaled(g, font, '완주', bx + badgeW / 2, by + 2, 0.8, C.offwhite, false)
    }

    // 금액
    var my2 = py + 26
    if (!txMoney(g, px + 10, my2, 12)) {
      ringCircle(g, px + 16, my2 + 6, 4, C.inkGold, 2)
    }
    var moneyText = fmtMoney(reward.money) + '원'
    drawTextScaled(g, font, moneyText, px + 26, my2 + 1, 1.12, C.inkGold, false)

    // 아이템 목록 — 최대 4종까지 한 줄에 하나씩
    // (지금 보상표는 items 가 비어 있어 그릴 것이 없다 — 옛 보상표가 남아 있는 경우에만 그린다)
    var iy = py + 44
    if (items.length > 0) {
      for (var i = 0; i < items.length && i < 4; i++) {
        var row = iy + i * 13
        drawItemIcon(g, items[i].id, px + 10, row - 1, 11)
        var label = items[i].label + ' ×' + items[i].count
        var sc = fitText(font, label, pw - 40, 1.0)
        var icol = ITEM_INK[items[i].key]
        if (icol === undefined || icol === null) icol = C.ink
        drawTextScaled(g, font, label, px + 24, row + 1, sc, icol, false)
      }
    }

    // 구분선
    var dy = py + 95
    dashedLine(g, px + 10, dy, pw - 20, argb(0x99, 110, 102, 84))

    // 연속 · 누적
    drawTextScaled(g, font, '연속 ' + st.streak + '일 · 최고 ' + st.best + '일', px + 10, dy + 6, 0.94, C.inkSoft, false)
    drawTextScaled(g, font, '누적 ' + st.total + '일 · ' + st.cycle + '번째 출석부', px + 10, dy + 19, 0.94, C.inkSoft, false)

    // 도장 진행
    var barY = dy + 46
    drawTextScaled(g, font, '도장 ' + st.days + ' / ' + A.CYCLE, px + 10, dy + 33, 0.94, C.ink, false)
    var bw2 = pw - 20
    var bx2 = px + 10
    if (!txNine(g, 'frame', 'barTrack', bx2, barY, bw2, 6)) {
      fillRect(g, bx2, barY, bw2, 6, C.paperDk)
      boxBorder(g, bx2, barY, bw2, 6, C.line)
    }
    var fillW = Math.round(bw2 * clamp(st.days / A.CYCLE, 0, 1))
    if (fillW > 0) {
      if (!txNine(g, 'frame', 'barOlive', bx2, barY, Math.max(2, fillW), 6)) {
        fillRect(g, bx2 + 1, barY + 1, Math.max(1, fillW - 1), 4, C.sage)
      }
    }
    // 다음 완주
    var nextMile = 0
    for (var m = 0; m < A.MILESTONES.length; m++) {
      if (st.days < A.MILESTONES[m].day) { nextMile = A.MILESTONES[m].day; break }
    }
    var hint = nextMile > 0 ? ('다음 완주까지 ' + (nextMile - st.days) + '일') : '이번 출석부 완주!'
    drawTextScaled(g, font, hint, px + 10, dy + 55, 0.9, C.inkFaint, false)

    // 수령 대기 / 밀린 금액
    var noteY = py + ph - 15
    if (st.pendingCount > 0) {
      var blink = 0.7 + 0.3 * Math.sin(now / 260)
      drawTextScaled(g, font, '수령 대기 ' + st.pendingCount + '개', px + 10, noteY, 0.94,
        argb(Math.round(255 * blink), 161, 69, 60), true)
    } else if (st.owed > 0) {
      drawTextScaled(g, font, '밀린 금액 ' + fmtMoney(st.owed) + '원', px + 10, noteY, 0.9, C.inkSoft, true)
    } else if (shouldShowHint(st)) {
      drawTextScaled(g, font, '칸을 눌러 보상 보기', px + 10, noteY, 0.86, C.inkFaint, false)
    }
  }

  function shouldShowHint(st) {
    if (st.claimedToday) return false
    return !st.todayClaimable
  }

  // ══════════════════════════════════════════════════════════════
  // 12. 완주 게이지 (달력 아래)
  // ══════════════════════════════════════════════════════════════
  function drawGauge(g, font, st, now) {
    var G0 = GAUGE
    drawTextScaled(g, font, '완주 보상', G0.x + 1, G0.y + 2, 0.92, C.inkSoft, false)

    var barX = G0.x + 64
    var barW = G0.w - 64
    var barY = G0.y + 10
    var barH = 6
    if (!txNine(g, 'frame', 'barTrack', barX, barY, barW, barH)) {
      vgrad(g, barX, barY, barW, barH, C.paperDk, C.paper)
      boxBorder(g, barX - 1, barY - 1, barW + 2, barH + 2, C.line)
    }
    var fw = Math.round(barW * clamp(st.days / A.CYCLE, 0, 1))
    if (fw > 0) {
      if (!txNine(g, 'frame', 'barOlive', barX, barY, Math.max(2, fw), barH)) {
        vgrad(g, barX, barY, fw, barH, C.sageHi, C.sage)
      }
    }

    for (var i = 0; i < A.MILESTONES.length; i++) {
      var ms = A.MILESTONES[i]
      var t = ms.day / A.CYCLE
      var nx = Math.round(barX + barW * t)
      var lit = st.days >= ms.day
      var chKey = lit ? 'chestLit' : 'chestLocked'
      var isNext = (!lit && isNextMilestone(st, ms.day))
      var cy = barY + Math.round(barH / 2)
      if (isNext) {
        var pulse = 0.5 + 0.5 * Math.sin(now / 300)
        ringCircle(g, nx, cy, 9, argb(Math.round(90 + 120 * pulse), 214, 170, 70), 1)
      }
      if (lit) {
        ringCircle(g, nx, cy, 8, argb(0x66, 80, 107, 62), 1)
      }
      if (!txSprite(g, chKey, nx - 7, cy - 7, 14, 14)) {
        ringCircle(g, nx, cy, 5, lit ? C.sage : C.inkFaint, 2)
      }
      drawCenterScaled(g, font, ms.short, nx, barY + barH + 5, 0.78,
        lit ? C.sageDeep : C.inkFaint, false)
    }
  }

  function isNextMilestone(st, day) {
    for (var i = 0; i < A.MILESTONES.length; i++) {
      if (st.days < A.MILESTONES[i].day) return A.MILESTONES[i].day === day
    }
    return false
  }

  // ══════════════════════════════════════════════════════════════
  // 13. 버튼 — 출석 체크 (세이지) · 수령 대기 받기 (베이지)
  // ══════════════════════════════════════════════════════════════
  function drawClaimButton(g, font, st, now, mx, my, pushClick) {
    var canClaim = !!st.todayClaimable
    var hov = hit(mx, my, CLAIM.x, CLAIM.y, CLAIM.w, CLAIM.h)
    var key = canClaim ? (hov ? 'btnSageHover' : 'btnSage') : 'btnOff'
    if (!txNine(g, 'frame', key, CLAIM.x, CLAIM.y, CLAIM.w, CLAIM.h)) {
      roundRect(g, CLAIM.x, CLAIM.y, CLAIM.w, CLAIM.h, 4, canClaim ? C.sage : C.paperDk, C.edgeDark)
    }
    if (canClaim) {
      var pulse = 0.5 + 0.5 * Math.sin(now / 300)
      boxBorder(g, CLAIM.x - 1, CLAIM.y - 1, CLAIM.w + 2, CLAIM.h + 2, argb(Math.round(70 + 110 * pulse), 146, 178, 122))
    }

    var label = canClaim ? '출석 체크!' : (st.claimedToday ? '오늘 완료' : '출석 불가')
    var sub = canClaim ? ('Enter · ' + fmtMoney(GA.rewardOf(st.todayDay).money) + '원') : ('연속 ' + st.streak + '일')
    var labCol = canClaim ? C.offwhite : C.inkSoft
    var subCol = canClaim ? C.sageLight : C.inkFaint
    drawCenterScaled(g, font, label, CLAIM.x + CLAIM.w / 2, CLAIM.y + 6, 1.05, labCol, false)
    drawCenterScaled(g, font, sub, CLAIM.x + CLAIM.w / 2, CLAIM.y + 17, 0.78, subCol, false)
    if (canClaim) pushClick(CLAIM.x, CLAIM.y, CLAIM.w, CLAIM.h, 'claim')
  }

  function drawCollectRow(g, font, st, now, mx, my, pushClick) {
    var hasPending = (st.pendingCount > 0 || st.owed > 0)
    if (hasPending) {
      var hov = hit(mx, my, COLLECT.x, COLLECT.y, COLLECT.w, COLLECT.h)
      var key = hov ? 'btnHover' : 'btn'
      if (!txNine(g, 'frame', key, COLLECT.x, COLLECT.y, COLLECT.w, COLLECT.h)) {
        roundRect(g, COLLECT.x, COLLECT.y, COLLECT.w, COLLECT.h, 4, hov ? C.paperHi : C.paper, C.edgeDark)
      }
      var pulse2 = 0.5 + 0.5 * Math.sin(now / 300)
      boxBorder(g, COLLECT.x - 1, COLLECT.y - 1, COLLECT.w + 2, COLLECT.h + 2, argb(Math.round(60 + 100 * pulse2), 214, 170, 70))
      drawCenterScaled(g, font, '수령 대기 받기', COLLECT.x + COLLECT.w / 2, COLLECT.y + 6, 0.95, C.ink, false)
      pushClick(COLLECT.x, COLLECT.y, COLLECT.w, COLLECT.h, 'collect')
    } else {
      drawCenterScaled(g, font, 'R 새로고침 · ESC 닫기', COLLECT.x + COLLECT.w / 2, COLLECT.y + 6, 0.82, C.inkFaint, false)
    }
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

  function drawStatus(g, font, st, now) {
    var msg = statusText(st, now)
    if (msg) {
      var sc2 = fitText(font, msg, STATUS.w, 1.0)
      drawCenterScaled(g, font, msg, STATUS.x + STATUS.w / 2, STATUS.y, Math.min(1.0, sc2), C.ink, false)
    }
    drawCenterScaled(g, font, '방향키로 칸 이동 · 클릭 = 보상 보기', KEYHINT.x + KEYHINT.w / 2, KEYHINT.y, 0.78, C.inkFaint, false)
  }

  // ══════════════════════════════════════════════════════════════
  // 15. 툴팁 (칸에 마우스를 올리면)
  // ══════════════════════════════════════════════════════════════
  function drawTooltip(g, font, st, mx, my) {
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
    var tw = maxW + 14
    var th = lines.length * 11 + 8
    var tx = mx + 10
    var ty = my + 8
    if (tx + tw > W - 4) tx = mx - tw - 10
    if (ty + th > H - 4) ty = H - th - 4
    if (tx < 4) tx = 4
    if (ty < 4) ty = 4
    if (!txNine(g, 'frame', 'panel', tx, ty, tw, th)) {
      fillRect(g, tx, ty, tw, th, C.card)
      boxBorder(g, tx, ty, tw, th, C.edgeDark)
    }
    for (var k = 0; k < lines.length; k++) {
      var col = k === 0 ? C.sageDeep : ((k === lines.length - 1 && lines[k] === '완료') ? C.sage : C.ink)
      drawStr(g, font, lines[k], tx + 7, ty + 4 + k * 11, col, false)
    }
  }

  // ══════════════════════════════════════════════════════════════
  // 16. 소리 · 명령 · 화면 전환 (Life_Client_v18 · Party_Client_v2 와 같은 경로)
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

  function openCharacterTab() {
    try {
      if (McInventoryScreen) {
        mc.setScreen(new McInventoryScreen(mc.player))
        return true
      }
    } catch (e) {}
    try { mc.setScreen(null) } catch (e2) {}
    return false
  }

  function openLifeTab() {
    try {
      try { if (global.UiLoading) global.UiLoading.beforeChannel('life:request_open') } catch (eUL) {}; mc.player.sendData('life:request_open', {})
      return true
    } catch (e) {}
    return runCommand('생활')
  }

  function openShopTab() {
    try {
      try { if (global.UiLoading) global.UiLoading.beforeChannel('shop:refresh') } catch (eUL) {}; mc.player.sendData('shop:refresh', {})
      return true
    } catch (e) {}
    return runCommand('상점')
  }

  function openRankingTab() { return runCommand('랭킹') }
  function openTradeTab() { return runCommand('경매') }
  function openMailTab() { return runCommand('우편함') }
  function openPartyTab() {
    try {
      var ps = global.PartyShared
      if (ps && ps.cli && typeof ps.cli.requestOpen === 'function') {
        if (ps.cli.requestOpen()) return true
      }
    } catch (eParty) {}
    return runCommand('파티')
  }

  function pressKeyByName(parts) {
    try {
      var KeyMapping = Java.loadClass('net.minecraft.client.KeyMapping')
      var maps = mc.options.keyMappings
      var n = maps.length
      for (var i = 0; i < n; i++) {
        var k = maps[i]
        var nm = String(k.getName()).toLowerCase()
        var all = true
        for (var j = 0; j < parts.length; j++) {
          if (nm.indexOf(parts[j]) < 0) all = false
        }
        if (!all) continue
        var key = k.getKey()
        try {
          KeyMapping.click(key)
          return true
        } catch (e1) {
          try {
            KeyMapping.set(key, true)
            KeyMapping.set(key, false)
            return true
          } catch (e2) {}
        }
      }
    } catch (e3) {}
    return false
  }

  function openMapTab() {
    // 지도는 이제 RRPG 대륙지도 하나로 통일 (2026-12-20 형락님)
    try {
      var rw = global.RRPGWorld
      if (rw && rw.cli && typeof rw.cli.open === 'function') {
        if (rw.cli.open()) return true
      }
    } catch (eRW) {}
    return runCommand('대륙지도')
  }

  // 사이드 독의 다른 탭을 누르면 — 출석부 창을 닫고 Life 와 같은 경로로 그 화면을 연다
  function switchSideTab(id) {
    if (!id || id === 'menu') return false
    playSfx('UI_BUTTON_CLICK', 1.1, 0.3)
    try { mc.setScreen(null) } catch (e0) {}
    activeAtt = null
    if (id === 'stats' || id === 'skill' || id === 'codex' || id === 'menu') {
      try {
        var mc0 = global.MenuCore
        if (mc0 && mc0.cli && typeof mc0.cli.openTab === 'function' && mc0.cli.openTab(id)) return true
      } catch (eM) {}
      if (id === 'menu') return runCommand('메뉴')
      return false
    }
    if (id === 'fishing') {
      try {
        var fcA = global.FishingCore
        if (fcA && fcA.cli && typeof fcA.cli.openSell === 'function' && fcA.cli.openSell()) return true
      } catch (eFa) {}
      return runCommand('물고기판매')
    }
    if (id === 'character') return openCharacterTab()
    if (id === 'life') return openLifeTab()
    if (id === 'shop') return openShopTab()
    if (id === 'map') return openMapTab()
    if (id === 'party') return openPartyTab()
    if (id === 'ranking') return openRankingTab()
    if (id === 'trade') return openTradeTab()
    if (id === 'mail') return openMailTab()
    return false
  }

  // ══════════════════════════════════════════════════════════════
  // 17. 화면 만들기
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
        var W0 = this.width
        var H0 = this.height
        var L = layout(W0, H0)
        var k = L.k
        var vmx = (mx - L.ox) / k
        var vmy = (my - L.oy) / k
        L.font = font
        L.fontRef = font
        L.cycleNum = st.cycle
        var pushClick = function (x, y, w, h, action) {
          clicks.push({ x: x, y: y, w: w, h: h, action: action })
        }

        try {
          g.pose().pushPose()
          g.pose().translate(L.ox, L.oy, 0)
          if (k !== 1) g.pose().scale(k, k, 1)
        } catch (ePose) {}

        drawWindow(g)
        drawSidebar(g, font, vmx, vmy, pushClick)
        drawHeader(g, font, st, vmx, vmy, pushClick)
        drawSubtitle(g, font)

        drawGrid(g, font, st, now, vmx, vmy, pushClick)
        drawGauge(g, font, st, now)
        drawPanel(g, font, st, now)
        drawClaimButton(g, font, st, now, vmx, vmy, pushClick)
        drawCollectRow(g, font, st, now, vmx, vmy, pushClick)
        drawStatus(g, font, st, now)

        // 연출
        drawParticles(g, L, st, now)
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
            if (act.indexOf('tab:') === 0) {
              switchSideTab(act.substring(4))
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

    // 화면 객체에 상태와 배치 함수를 붙여 둔다 (닫힘·갱신 때 같은 창을 다시 찾기 위함)
    try { scr.__attState = state } catch (eS) {}
    try { scr.__attLayout = layout } catch (eL) {}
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
  // 18. 패킷 수신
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

  // QA · 미리보기용 — startup 이 담아 둔 객체(GA)의 속성만 채운다 (global 새 키 금지)
  if (!GA.cli) GA.cli = {}
  GA.cli.layout = function () { return LAY }
  GA.cli.clicks = function () { return (activeAtt && activeAtt.__clicks) ? activeAtt.__clicks : [] }
  GA.cli.state = function () { return state }

  console.info('[Attendance] 클라이언트 v1 준비 완료 — 인벤토리 9탭 일체형 · 다크 베이지 & 올리브')
})()
