// kubejs/client_scripts/Engrave_Client_v1.js
// ◆ 마력 각인 — 오래된 종이 양피지 독립 창 (클라이언트)
//
// 필요 파일
//   kubejs/startup_scripts/Forge_Shared_v5.js    (공통 표 · 각인 정의)
//   kubejs/server_scripts/Forge_Server_*.js      (서버)
//   kubejs/client_scripts/Forge_Client_v14.js    (강화 · 분해 · 잠금 창)
//   kubejs/client_scripts/Engrave_Client_v1.js   ← 이 파일 (마력 각인 전용)
//   (구버전 Forge_Client_v13.js 는 지워 주세요 — 각인 탭이 있던 옛 창입니다)
//
// ── v1 ──────────────────────────────────────────────────────────
//  1) 옛 강화 창의 「마력 각인」 탭을 독립 창으로 분리했습니다.
//     장비 선택 · 각인 목록 · 슬롯 2칸 선택 · 적용(교체)/해제 · 비용 표시 ·
//     결과 메시지를 양피지 스타일(크림 판 + 갈색 잉크 + 황동 장식)로 그립니다.
//     전부 코드 그리기라 새로 필요한 PNG 는 없습니다.
//  2) 채널: engrave:open 수신 / engrave:refresh · engrave:seal ·
//     engrave:unseal 송신. 데이터 필드는 기존 enchant 모드와 같습니다
//     (itemsText · crystals · crystalSub · xp · freeAdmin · msg 등).
//     각인은 OP여도 재료가 필요합니다 (무료는 /강화 관리로 연 강화창만).
//  3) 슬롯을 클릭해 선택합니다. 빈 슬롯이 있으면 처음엔 빈 슬롯이
//     자동으로 선택되고, 찬 슬롯에 적용하면 교체됩니다.
//  4) 아이템 툴팁의 각인 표시는 Forge_Client_v14.js 가 담당합니다
//     (두 파일이 겹쳐 그리지 않도록 여기서는 등록하지 않습니다).
//
// ── KubeJS Rhino 1.21.1 규칙 (강화 창과 동일) ─────────────────────
//  · drawString 은 6인자 명시 시그니처 + 5인자 폴백.
//  · g.fill 은 끝점 두 개 → fillRect 헬퍼로만 폭/높이를 넘깁니다.
//  · 변수는 전부 ES5 함수 스코프 var. 두 파일 모두 IIFE 라 전역 이름이
//    충돌하지 않습니다 (공통 그리기 헬퍼는 각 파일에 복사돼 있습니다).
(() => {
  var S = global.ForgeShared
  if (!S) {
    console.error('[Engrave] kubejs/startup_scripts/Forge_Shared_v5.js 가 없습니다. 파일을 넣고 게임을 "재시작"하세요.')
    return
  }
  var F = S.F

  var McMinecraft = Java.loadClass('net.minecraft.client.Minecraft')
  var McScreen = Java.loadClass('net.minecraft.client.gui.screens.Screen')
  var mc = McMinecraft.getInstance()

  // GUI 텍스처 없음 — 전부 코드 그리기(양피지)




  function safe(label, fn) {
    try { return fn() } catch (e) { console.error('[Engrave] ' + label + ': ' + e) }
    return undefined
  }

  // ══════════════════════════════════════════════════════════════
  // 색 — 크림 양피지 · 갈색 잉크 · 황동 장식 (인벤토리/상점 양피지와 같은 계열)
  // ══════════════════════════════════════════════════════════════
  var T = {
    // 종이
    paperHi: (0xFFF8EED8 | 0),
    paper: (0xFFF2E3C2 | 0),
    paper2: (0xFFE7D3A8 | 0),
    paperDk: (0xFFDCC79A | 0),
    paperEdge: (0xFFB08A46 | 0),
    // 잉크 (글자)
    ink: (0xFF3A2A16 | 0),
    inkSoft: (0xFF5C4226 | 0),
    inkFaint: (0xFF7C6140 | 0),
    inkGold: (0xFF8A560E | 0),
    txt: (0xFF3A2A16 | 0),
    txtDim: (0xFF5C4226 | 0),
    txtFaint: (0xFF7C6140 | 0),
    txtInk: (0xFF3A2A16 | 0),
    gold: (0xFF8A560E | 0),
    goldDim: (0xFFA67C37 | 0),
    // 황동 장식
    brass: (0xFFC9A24C | 0),
    brassMid: (0xFFA67C37 | 0),
    brassHi: (0xFFF0D79A | 0),
    brassLit: (0xFFFFF0B8 | 0),
    brassDk: (0xFF6B4A1E | 0),
    brassDeep: (0xFF4A351D | 0),
    copper: (0xFFB7794C | 0),
    copperHi: (0xFFD9A066 | 0),
    // 상태 잉크 (밝은 종이 위에서 읽히는 진한 색)
    green: (0xFF1F6B45 | 0),
    greenDk: (0xFF175233 | 0),
    amber: (0xFFB5730A | 0),
    red: (0xFF9E2B1E | 0),
    redHi: (0xFFB03A32 | 0),
    redDk: (0xFF7C2D26 | 0),
    cyan: (0xFF1F4C7A | 0),
    mint: (0xFF1F7A6B | 0),
    ember: (0xFFB85A1E | 0),
    white: (0xFFFFF8E8 | 0),
    shadow: (0x55000000 | 0),
    shadowSoft: (0x2A000000 | 0),
    slotIn: (0xFFE2CDA4 | 0),
    slotIn2: (0xFFD8C29A | 0)
  }

  // 연출 전용 색 (ARGB / RGB) — 글자용은 진하게, 불꽃용 RGB 는 밝게
  var FX = {
    gold: (0xFFB5730A | 0),
    goldRGB: 0xE8B84A,
    goldFlashRGB: 0xF3C24A,
    cyan: (0xFF1F4C7A | 0),
    cyanRGB: 0x5FA8C8,
    silver: (0xFF5F6B7A | 0),
    silverRGB: 0x9AB0C4,
    blueRGB: 0x6FA8DE,
    violet: (0xFF5E2E82 | 0),
    violetRGB: 0x9A6AD0,
    mint: (0xFF1F7A6B | 0),
    mintRGB: 0x3FA88F,
    ember: (0xFFB85A1E | 0),
    emberRGB: 0xE87A3A,
    blood: (0xFF9E2B1E | 0),
    bloodRGB: 0xC04A3A
  }

  // ══════════════════════════════════════════════════════════════
  // 기본 유틸
  // ══════════════════════════════════════════════════════════════
  function clamp(v, lo, hi) {
    var n = Number(v)
    if (isNaN(n)) n = lo
    if (n < lo) n = lo
    if (n > hi) n = hi
    return n
  }

  function clampInt(v, lo, hi) { return Math.floor(clamp(v, lo, hi)) }

  function mixColor(a, b, t) {
    var aa = a | 0
    var bb = b | 0
    var aA = (aa >>> 24) & 0xFF
    var aR = (aa >>> 16) & 0xFF
    var aG = (aa >>> 8) & 0xFF
    var aB = aa & 0xFF
    var bA = (bb >>> 24) & 0xFF
    var bR = (bb >>> 16) & 0xFF
    var bG = (bb >>> 8) & 0xFF
    var bB = bb & 0xFF
    var r = Math.round(aR + (bR - aR) * t)
    var g2 = Math.round(aG + (bG - aG) * t)
    var b2 = Math.round(aB + (bB - aB) * t)
    var a2 = Math.round(aA + (bA - aA) * t)
    return ((a2 << 24) | (r << 16) | (g2 << 8) | b2) | 0
  }

  function argb(a, rgb) {
    var al = Math.round(clamp(a, 0, 255))
    return (((al & 0xFF) << 24) | (rgb & 0xFFFFFF)) | 0
  }

  function vgrad(g, x, y, w, h, topCol, botCol) {
    if (!(w > 0) || !(h > 0)) return
    var step = 2
    for (var i = 0; i < h; i += step) {
      var t = h <= step ? 0 : i / h
      var band = Math.min(step, h - i)
      g.fill(x, y + i, x + w, y + i + band, mixColor(topCol, botCol, t))
    }
  }

  function hgrad(g, x, y, w, h, leftCol, rightCol) {
    if (!(w > 0) || !(h > 0)) return
    var step = 2
    for (var i = 0; i < w; i += step) {
      var t = w <= step ? 0 : i / w
      var band = Math.min(step, w - i)
      g.fill(x + i, y, x + i + band, y + h, mixColor(leftCol, rightCol, t))
    }
  }

  // 폭·높이로 그리는 사각형 — fill 은 끝점(x1,y1,x2,y2)을 받으므로 여기서만 폭을 더한다.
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

  // 위(밝)/아래(어두운) 베벨이 있는 황동 판 — 텍스처가 없을 때의 폴백이자 작은 장식용
  function bevelBox(g, x, y, w, h, top, bot, edge) {
    if (!(w > 0) || !(h > 0)) return
    vgrad(g, x, y, w, h, top, bot)
    box(g, x, y, w, h, edge)
    fillRect(g, x + 1, y + 1, w - 2, 1, mixColor(edge, T.white, 0.45))
    fillRect(g, x + 1, y + h - 2, w - 2, 1, mixColor(edge, T.ink, 0.55))
  }

  function dashedLine(g, x, y, w, col) {
    for (var i = 0; i < w; i += 3) {
      fillRect(g, x + i, y, Math.min(2, w - i), 1, col)
    }
  }

// ── 양피지 공통 장식 (전부 코드 그리기 — 텍스처 파일 없음) ──────
  // 종이 결·얼룩: 결정적 해시로 찍는 작은 점들 (프레임마다 같은 자리)
  function paperSpeckle(g, x, y, w, h, seed, n, alpha) {
    if (!(w > 4) || !(h > 4)) return
    for (var i = 0; i < n; i++) {
      var px = x + 2 + Math.floor(hash01(seed + i * 7.13) * (w - 4))
      var py = y + 2 + Math.floor(hash01(seed + i * 3.71 + 40) * (h - 4))
      var big = hash01(seed + i * 1.37 + 80) > 0.82
      var col = (i % 3 === 0) ? 0xFFF3D8 : 0x8A6A42
      fillRect(g, px, py, big ? 2 : 1, 1, argb(alpha, col))
    }
  }

  // 모서리 L자 황동 장식 (이중선)
  function cornerOrn(g, x, y, w, h, col, len) {
    var L = len || 10
    fillRect(g, x, y, L, 1, col); fillRect(g, x, y, 1, L, col)
    fillRect(g, x + w - L, y, L, 1, col); fillRect(g, x + w - 1, y, 1, L, col)
    fillRect(g, x, y + h - 1, L, 1, col); fillRect(g, x, y + h - L, 1, L, col)
    fillRect(g, x + w - L, y + h - 1, L, 1, col); fillRect(g, x + w - 1, y + h - L, 1, L, col)
    fillRect(g, x + 2, y + 2, 2, 2, col)
    fillRect(g, x + w - 4, y + 2, 2, 2, col)
    fillRect(g, x + 2, y + h - 4, 2, 2, col)
    fillRect(g, x + w - 4, y + h - 4, 2, 2, col)
  }

  // 가운데 마름모가 있는 황동 구분선
  function ornRule(g, x, y, w, col) {
    var cx = x + Math.floor(w / 2)
    fillRect(g, x, y, Math.max(0, cx - x - 6), 1, col)
    fillRect(g, cx + 6, y, Math.max(0, x + w - cx - 6), 1, col)
    fillRect(g, cx - 1, y - 2, 3, 1, col)
    fillRect(g, cx - 2, y - 1, 5, 1, col)
    fillRect(g, cx - 2, y, 5, 1, col)
    fillRect(g, cx - 1, y + 1, 3, 1, col)
  }

  // 양피지 판: 크림 그라데이션 + 이중 테두리 + 종이 결
  function paperPanel(g, x, y, w, h, top, bot) {
    vgrad(g, x, y, w, h, top || T.paperHi, bot || T.paper2)
    paperSpeckle(g, x, y, w, h, x * 0.37 + y * 1.91, Math.min(90, Math.floor(w * h / 900)), 26)
    box(g, x, y, w, h, T.brassDk)
    if (w > 8 && h > 8) box(g, x + 1, y + 1, w - 2, h - 2, T.paperEdge)
    fillRect(g, x + 2, y + 2, Math.max(0, w - 4), 1, argb(90, 0xFFFFFF))
  }

  // 움푹 들어간 종이 칸 (재료·슬롯 배경)
  function paperInset(g, x, y, w, h) {
    vgrad(g, x, y, w, h, T.paperDk, T.slotIn2)
    box(g, x, y, w, h, T.brassDk)
    if (w > 6 && h > 6) {
      fillRect(g, x + 1, y + 1, w - 2, 1, argb(70, 0x6B4A1E))
      fillRect(g, x + 1, y + 1, 1, h - 2, argb(50, 0x6B4A1E))
      fillRect(g, x + 1, y + h - 2, w - 2, 1, argb(80, 0xFFFFFF))
    }
  }

  // 붉은 왁스 도장 (관리자 배지·각인 장식)
  function waxSeal(g, cx, cy, r) {
    fillCircle(g, cx, cy + 1, r, argb(70, 0x000000))
    fillCircle(g, cx, cy, r, (0xFF9E2B1E | 0))
    fillCircle(g, cx, cy, Math.max(1, r - 2), (0xFFB03A32 | 0))
    ringCircle(g, cx, cy, Math.max(1, r - 3), argb(160, 0xF0C8A0), 1)
    fillRect(g, cx - 1, cy - 1, 3, 3, (0xFFF0D79A | 0))
  }

  // 강화 단계 글자색 — 밝은 종이 위 잉크 버전 (공유표 enhColor 는 어두운 배경용)
  function inkEnhColor(level) {
    var lv = Math.floor(Number(level) || 0)
    if (lv >= 20) return (0xFF8A560E | 0)
    if (lv >= 11) return (0xFFA64B12 | 0)
    if (lv >= 10) return (0xFFB5730A | 0)
    if (lv >= 7) return (0xFF5E2E82 | 0)
    if (lv >= 4) return (0xFF1F4C7A | 0)
    if (lv >= 1) return (0xFF1F6B45 | 0)
    return T.inkSoft
  }

  function fitText(font, text, maxW) {
    var s = String(text === undefined || text === null ? '' : text)
    if (font.width(s) <= maxW) return s
    var out = s
    while (out.length > 1 && font.width(out + '…') > maxW) {
      out = out.substring(0, out.length - 1)
    }
    return out + '…'
  }

  function wrapText(font, text, maxW, maxLines) {
    var s = String(text === undefined || text === null ? '' : text)
    var lines = []
    var cur = ''
    for (var i = 0; i < s.length; i++) {
      var ch = s.charAt(i)
      if (ch === '\n') { lines.push(cur); cur = ''; continue }
      var next = cur + ch
      if (font.width(next) > maxW && cur.length > 0) {
        lines.push(cur)
        cur = ch
      } else {
        cur = next
      }
      if (lines.length >= maxLines) break
    }
    if (cur && lines.length < maxLines) lines.push(cur)
    return lines
  }

  function fmtMoney(n) {
    var v = Math.floor(Number(n) || 0)
    var s = String(v)
    var out = ''
    var cnt = 0
    for (var i = s.length - 1; i >= 0; i--) {
      out = s.charAt(i) + out
      cnt++
      if (cnt % 3 === 0 && i > 0) out = ',' + out
    }
    return out
  }

  function pct2(v) {
    var n = Number(v) || 0
    if (Math.abs(n - Math.round(n)) < 0.0001) return String(Math.round(n))
    return String(Math.round(n * 100) / 100)
  }

  function hash01(i) {
    var x = Math.sin(Number(i) * 12.9898 + 78.233) * 43758.5453
    return x - Math.floor(x)
  }

  // ══════════════════════════════════════════════════════════════
  // 아이템
  // ══════════════════════════════════════════════════════════════
  var stackCache = {}

  function safeItem(itemId) {
    var key = String(itemId === undefined || itemId === null ? '' : itemId)
    if (!key) return null
    if (stackCache[key] !== undefined) return stackCache[key]
    var st = null
    try { st = Item.of(key) } catch (e) { st = null }
    if (st && typeof st.isEmpty === 'function' && st.isEmpty()) st = null
    stackCache[key] = st
    return st
  }

  var nameCache = {}

  function itemName(itemId) {
    var key = String(itemId || '')
    if (nameCache[key]) return nameCache[key]
    var st = safeItem(key)
    var out = key
    if (st) {
      try { out = String(st.getHoverName().getString()) } catch (e) {}
    }
    nameCache[key] = out
    return out
  }


  function drawItem(g, itemId, x, y) {
    var st = safeItem(itemId)
    if (!st) return
    try { g.renderItem(st, x, y) } catch (e) {}
  }

  function drawItemScaled(g, itemId, cx, cy, scale) {
    var st = safeItem(itemId)
    if (!st) return
    var half = 8 * scale
    try {
      g.pose().pushPose()
      g.pose().translate(cx - half, cy - half, 0)
      g.pose().scale(scale, scale, 1)
      g.renderItem(st, 0, 0)
      g.pose().popPose()
    } catch (e) {
      try { g.pose().popPose() } catch (e2) {}
    }
  }

  // ══════════════════════════════════════════════════════════════
  // 글자 — 6인자 명시 시그니처 + 폴백 (v8 오버로드 크래시 재발 방지)
  // ══════════════════════════════════════════════════════════════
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

  function strW(font, text) {
    var w = 0
    try { w = font.width(String(text === undefined || text === null ? '' : text)) } catch (e) { w = 0 }
    return w
  }

  function drawCenterStr(g, font, text, cx, y, color, shadow) {
    var s = String(text === undefined || text === null ? '' : text)
    drawStr(g, font, s, Math.round(cx - strW(font, s) / 2), y, color, shadow)
  }

  function drawRightStr(g, font, text, right, y, color, shadow) {
    var s = String(text === undefined || text === null ? '' : text)
    drawStr(g, font, s, Math.round(right - strW(font, s)), y, color, shadow)
  }

  function drawTextScaled(g, font, text, x, y, scale, color, shadow) {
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

  // 가운데 정렬 + 크기 제한 (넘치면 줄여서라도 한 줄에 넣는다)
  function drawFitCentered(g, font, text, cx, y, maxW, scale, color, shadow) {
    var s = String(text === undefined || text === null ? '' : text)
    var w = strW(font, s)
    var sc = Number(scale) || 1
    if (w > 0 && w * sc > maxW) sc = Math.max(0.62, maxW / w)
    var tw = w * sc
    drawTextScaled(g, font, s, Math.round(cx - tw / 2), y, sc, color, shadow)
    return tw
  }

  // ══════════════════════════════════════════════════════════════
  // 시간 · 효과음
  // ══════════════════════════════════════════════════════════════
  var ANIM = {
    FLASH_MS: 700
  }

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
    } catch (eAll) {
      return false
    }
  }

  var SFX = {
    seal: [['ENCHANTMENT_TABLE_USE', 1.2, 0.6], ['AMETHYST_BLOCK_CHIME', 1.8, 0.4]]
  }

  function playSfxSet(key) {
    var set = SFX[key]
    if (!set) return
    for (var i = 0; i < set.length; i++) {
      playSfx(set[i][0], set[i][1], set[i][2])
    }
  }







  // 타격마다 줄어드는 속도를 랜덤하게 (0.55초 ~ 1.05초)




  // 한 타 판정 — hit(+1%p) / miss(+0%p)
  //  reason: '' 성공 / 'early' 너무 이름 / 'late' 늦음 / 'passed' 링이 지나감 / 'off' 원 밖







  // ══════════════════════════════════════════════════════════════
  // 회전·원 그리기 (레버 손잡이·바늘·불티)
  // ══════════════════════════════════════════════════════════════
  function fillCircle(g, cx, cy, rad, col) {
    var rr = Math.round(rad)
    if (rr <= 0) return
    for (var dy = -rr; dy <= rr; dy++) {
      var w = Math.round(Math.sqrt(Math.max(0, rr * rr - dy * dy)))
      if (w <= 0) continue
      g.fill(cx - w, cy + dy, cx + w, cy + dy + 1, col)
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
        g.fill(cx - outer, cy + dy, cx + outer, cy + dy + 1, col)
      } else {
        g.fill(cx - outer, cy + dy, cx - inner, cy + dy + 1, col)
        g.fill(cx + inner, cy + dy, cx + outer, cy + dy + 1, col)
      }
    }
  }

  // 각도(라디안, 화면 좌표: y 아래로) 방향으로 굵은 선 — 바늘·레버 팔
  function thickLine(g, x0, y0, x1, y1, col, thick) {
    var t = Math.max(1, Math.round(thick || 1))
    var dx = x1 - x0
    var dy = y1 - y0
    var len = Math.sqrt(dx * dx + dy * dy)
    if (!(len > 0)) return
    var steps = Math.ceil(len)
    for (var i = 0; i <= steps; i++) {
      var px = x0 + dx * (i / steps)
      var py = y0 + dy * (i / steps)
      fillCircle(g, px, py, t / 2, col)
    }
  }

  function fillClip(g, r, x, y, w, h, col) {
    var x0 = Math.max(Math.round(x), r.x + 1)
    var y0 = Math.max(Math.round(y), r.y + 1)
    var x1 = Math.min(Math.round(x + w), r.x + r.w - 1)
    var y1 = Math.min(Math.round(y + h), r.y + r.h - 1)
    if (x1 <= x0 || y1 <= y0) return
    g.fill(x0, y0, x1, y1, col)
  }

  function fillCircleClip(g, r, cx, cy, rad, col) {
    var rr = Math.round(rad)
    if (rr <= 0) return
    for (var dy = -rr; dy <= rr; dy++) {
      var w = Math.round(Math.sqrt(Math.max(0, rr * rr - dy * dy)))
      if (w <= 0) continue
      fillClip(g, r, cx - w, cy + dy, w * 2, 1, col)
    }
  }

  function dotStar(g, r, x, y, sz, col) {
    fillClip(g, r, x, y, sz, sz, col)
    if (sz >= 2) {
      fillClip(g, r, x - 1, y + 1, sz + 2, sz - 2, col)
      fillClip(g, r, x + 1, y - 1, sz - 2, sz + 2, col)
    }
  }




  // 모루 실루엣 (코드 그리기) — 종이 위에 그려 넣은 단조 그림





  // ── 목표 원 + 줄어드는 원(타이밍 링) ───────────────────────────

  // ── 타격감 — 흰 충격파 + 모루 위로 튀는 불꽃 ────────────────────



  // ── 상단 HUD ─────────────────────────────────────────────────

  // ── 결과 팡! ─────────────────────────────────────────────────

  // ══════════════════════════════════════════════════════════════
  // 스테이지 한 프레임
  // ══════════════════════════════════════════════════════════════

  // ══════════════════════════════════════════════════════════════
  // 레이아웃 — 상단 명판 · 안내 띠 · 좌 장비 목록 · 중앙 그림판 · 우 각인 목록 · 하단 콘솔
  // ══════════════════════════════════════════════════════════════
  function layoutOf(sw, sh) {
    var W = Math.min(478, Math.max(400, sw - 20))
    var H = Math.min(268, Math.max(226, sh - 14))
    var x = Math.floor((sw - W) / 2)
    var y = Math.floor((sh - H) / 2)
    var inner = 5
    var titleH = 26
    var infoY = y + 29
    var infoH = 18
    var consoleH = clampInt(H * 0.226, 52, 62)
    var consoleY = y + H - inner - consoleH
    var bodyY = infoY + infoH + 3
    var bodyH = consoleY - 3 - bodyY
    var availW = W - inner * 2
    var leftW = clampInt(availW * 0.24, 96, 118)
    var rightW = clampInt(availW * 0.27, 108, 140)
    var gap = 6
    var heroW = availW - leftW - rightW - gap * 2
    return {
      sw: sw, sh: sh,
      x: x, y: y, w: W, h: H,
      title: { x: x + Math.floor((W - 150) / 2), y: y + 2, w: 150, h: titleH },
      infoY: infoY, infoH: infoH,
      bodyY: bodyY, bodyH: bodyH,
      left: { x: x + inner, y: bodyY, w: leftW, h: bodyH },
      hero: { x: x + inner + leftW + gap, y: bodyY, w: heroW, h: bodyH },
      right: { x: x + inner + leftW + gap + heroW + gap, y: bodyY, w: rightW, h: bodyH },
      console: { x: x + inner, y: consoleY, w: availW, h: consoleH }
    }
  }

  function hit(mx, my, x, y, w, h) {
    return mx >= x && mx < x + w && my >= y && my < y + h
  }

  // ══════════════════════════════════════════════════════════════
  // 창 크롬 — 양피지 창틀 + 제목 명판 + 안내 띠 + 자원 칩
  // ══════════════════════════════════════════════════════════════
  function drawBackdrop(g, sw, sh, L) {
    g.fill(0, 0, sw, sh, (0x88000000 | 0))
    // 종이 그림자 (코드 그리기)
    fillRect(g, L.x + 4, L.y + 5, L.w, L.h, (0x44000000 | 0))
    fillRect(g, L.x + 2, L.y + 3, L.w, L.h, (0x33000000 | 0))
  }

  function drawWindowBase(g, L) {
    vgrad(g, L.x, L.y, L.w, L.h, (0xFFF6EAD0 | 0), (0xFFE2CCA2 | 0))
    paperSpeckle(g, L.x, L.y, L.w, L.h, 7.9, 190, 30)
    // 가장자리 그을림 (오래된 종이)
    fillRect(g, L.x, L.y, L.w, 3, argb(36, 0x8A5A2B))
    fillRect(g, L.x, L.y + L.h - 3, L.w, 3, argb(44, 0x8A5A2B))
    fillRect(g, L.x, L.y, 3, L.h, argb(30, 0x8A5A2B))
    fillRect(g, L.x + L.w - 3, L.y, 3, L.h, argb(36, 0x8A5A2B))
    box(g, L.x, L.y, L.w, L.h, T.brassDeep)
    box(g, L.x + 1, L.y + 1, L.w - 2, L.h - 2, T.brass)
    box(g, L.x + 3, L.y + 3, L.w - 6, L.h - 6, T.paperEdge)
    cornerOrn(g, L.x + 5, L.y + 5, L.w - 10, L.h - 10, T.brassMid, 12)
  }

  // 제목 명판 「장비 강화」
  // 제목 명판 — 크림 판 + 황동 테두리 + 양옆 마름모
  function drawTitlePlate(g, font, L, text) {
    var r = L.title
    var px = r.x + 10
    var py = r.y + 2
    var pw = r.w - 20
    var ph = r.h - 5
    fillRect(g, px + 1, py + 2, pw, ph, (0x33000000 | 0))
    vgrad(g, px, py, pw, ph, T.paperHi, T.paper2)
    box(g, px, py, pw, ph, T.brassDk)
    box(g, px + 1, py + 1, pw - 2, ph - 2, T.brass)
    fillRect(g, px + 2, py + 2, pw - 4, 1, argb(100, 0xFFFFFF))
    // 양옆 마름모 장식
    var cy = py + Math.floor(ph / 2)
    var dxs = [r.x + 3, r.x + r.w - 6]
    for (var i = 0; i < 2; i++) {
      fillRect(g, dxs[i] + 1, cy - 3, 2, 1, T.brassMid)
      fillRect(g, dxs[i], cy - 2, 4, 1, T.brassMid)
      fillRect(g, dxs[i], cy - 1, 4, 1, T.brass)
      fillRect(g, dxs[i] + 1, cy, 2, 1, T.brassMid)
    }
    drawFitCentered(g, font, text, r.x + r.w / 2, py + 5, pw - 16, 1.32, T.ink, false)
  }



  // 자원 칩 (아이콘 + 값) — 오른쪽 위
  function drawChip(g, font, x, y, itemId, text, col, money) {
    var tw = strW(font, text)
    var w = tw + 21
    var h = 16
    fillRect(g, x + 1, y + 2, w, h, (0x33000000 | 0))
    vgrad(g, x, y, w, h, T.paperHi, T.paper2)
    box(g, x, y, w, h, T.brassDk)
    box(g, x + 1, y + 1, w - 2, h - 2, T.paperEdge)
    if (money) drawMoneyIcon(g, x + 1, y, 16)
    else drawItem(g, itemId, x + 1, y)
    drawStr(g, font, text, x + 18, y + 4, col || T.txt, false)
    return w
  }

  // 새로고침 작은 버튼 (탭 줄 오른쪽)
  function drawRefreshBtn(g, font, x, y, hovered) {
    var w = 54
    var h = 18
    vgrad(g, x, y, w, h, hovered ? T.paperHi : T.paper, hovered ? T.paper2 : T.paperDk)
    box(g, x, y, w, h, T.brassDk)
    if (hovered) box(g, x + 1, y + 1, w - 2, h - 2, T.brass)
    // 순환 화살표 글리프
    ringCircle(g, x + 9, y + 9, 4, T.inkGold, 1)
    fillRect(g, x + 11, y + 3, 4, 2, T.inkGold)
    fillRect(g, x + 13, y + 5, 2, 2, T.inkGold)
    drawStr(g, font, '새로고침', x + 17, y + 5, T.txtDim, false)
    return w
  }

  // 관리자 무료 모드 배지 — 창 왼쪽 위
  // 관리자 무료 배지 — 왁스 도장 + 금테 리본 (freeAdmin=1 일 때만)
  function drawAdminBadge(g, font, L, st, t) {
    if (!st || !st.freeMode) return
    var label = '관리자 무료'
    var w = strW(font, label) + strW(font, '· 비용 0') + 26
    var x = L.x + 7
    var y = L.y + 6
    var h = 16
    var pulse = 0.5 + 0.5 * Math.sin((t || 0) * 0.006)
    fillRect(g, x + 1, y + 2, w, h, (0x44000000 | 0))
    vgrad(g, x, y, w, h, (0xFFF7E7BC | 0), (0xFFECD29A | 0))
    box(g, x, y, w, h, T.red)
    box(g, x + 1, y + 1, w - 2, h - 2, argb(150 + Math.round(90 * pulse), 0xB5730A))
    waxSeal(g, x + 9, y + 8, 5)
    drawStr(g, font, label, x + 18, y + 4, T.redDk, false)
    drawStr(g, font, '· 비용 0', x + 18 + strW(font, label) + 2, y + 4, T.inkGold, false)
  }

  function drawClose(g, font, x, y, hovered) {
    if (hovered) {
      vgrad(g, x, y, 16, 16, (0xFFB85A42 | 0), (0xFF7A2A18 | 0))
      box(g, x, y, 16, 16, T.redDk)
      drawCenterStr(g, font, '×', x + 8, y + 4, T.white, false)
    } else {
      vgrad(g, x, y, 16, 16, T.paperHi, T.paperDk)
      box(g, x, y, 16, 16, T.brassDk)
      drawCenterStr(g, font, '×', x + 8, y + 4, T.inkSoft, false)
    }
  }

  // ══════════════════════════════════════════════════════════════
  // 패널 · 위젯
  // ══════════════════════════════════════════════════════════════
  function drawPanel(g, r) {
    paperPanel(g, r.x, r.y, r.w, r.h, T.paperHi, T.paper)
  }

  function drawInset(g, x, y, w, h) {
    paperInset(g, x, y, w, h)
  }

  // 패널 머리띠 (작은 황동 띠 + 제목)
  // 패널 머리 — 제목 + 황동 구분선
  function drawPanelHead(g, font, r, title, sub) {
    var y = r.y + 3
    fillRect(g, r.x + 5, y + 2, 3, 3, T.brassMid)
    drawStr(g, font, fitText(font, title, r.w - 30), r.x + 11, y, T.ink, false)
    if (sub) drawRightStr(g, font, sub, r.x + r.w - 5, y, T.txtFaint, false)
    ornRule(g, r.x + 5, y + 11, r.w - 10, T.paperEdge)
    return y + 14
  }

  function toneOf(tone) {
    if (tone === 'gold') return { top: (0xFFF0CD78 | 0), bot: (0xFFD6A44A | 0), line: T.brassDk, text: T.ink }
    if (tone === 'danger') return { top: (0xFFC06A4E | 0), bot: (0xFF8E3524 | 0), line: T.redDk, text: T.white }
    if (tone === 'cyan') return { top: (0xFF6E9A8F | 0), bot: (0xFF3E6B5E | 0), line: (0xFF2C4A42 | 0), text: T.white }
    if (tone === 'ghost') return { top: T.paper, bot: T.paperDk, line: T.brassDk, text: T.txtDim }
    return { top: T.paperHi, bot: T.paper2, line: T.brassDk, text: T.txt }
  }

  function drawBrassButton(g, font, x, y, w, h, label, tone, enabled, hovered) {
    var c = toneOf(tone)
    var top = enabled ? c.top : (0xFFE0D2B4 | 0)
    var bot = enabled ? c.bot : (0xFFCDBD9E | 0)
    if (enabled && hovered) {
      top = mixColor(c.top, T.white, 0.22)
      bot = mixColor(c.bot, T.white, 0.08)
    }
    fillRect(g, x + 1, y + 2, w, h, (0x33000000 | 0))
    vgrad(g, x, y, w, h, top, bot)
    box(g, x, y, w, h, enabled ? c.line : (0xFF9A8558 | 0))
    if (w > 8 && h > 8) box(g, x + 1, y + 1, w - 2, h - 2, enabled ? argb(120, 0xFFFFFF) : argb(60, 0xFFFFFF))
    fillRect(g, x + 2, y + h - 3, w - 4, 1, argb(50, 0x4A351D))
    drawFitCentered(g, font, label, x + w / 2, y + Math.round((h - 8) / 2), w - 8, 1.0, enabled ? c.text : (0xFF9A8558 | 0), false)
  }

  // 원형 계기 — 눈금판 + 바늘 (성공 확률)
  // 원형 계기 — 황동 테 + 크림 눈금판 + 바늘 (성공 확률)

  // 확률 타일 (성공/유지/하락/파괴)
  // 확률 타일 (성공/유지/하락/파괴) — 종이에 물든 잉크 색

  // 촉매 스위치 — [아이콘][이름][개수] (ON/OFF 알약)
  // 촉매 스위치 — [아이콘][이름][개수] (ON/OFF 알약)

  // 대형 실행 버튼 — 양피지 판 + 황동 손잡이
  // 대형 실행 버튼 — 양피지 판 + 황동 손잡이 장식 + 글자

  function drawMiniSlot(g, x, y, w, h, selected) {
    paperInset(g, x, y, w, h)
    if (selected) {
      box(g, x, y, w, h, T.inkGold)
      box(g, x + 1, y + 1, w - 2, h - 2, T.brass)
    }
  }

  // 20칸 강화 게이지
  // 20칸 강화 게이지
  function drawCellBar(g, x, y, w, h, level, maxLevel) {
    var n = maxLevel
    var gap = 1
    var cw = Math.floor((w - gap * (n - 1)) / n)
    if (!(cw > 0) || !(h > 0)) return
    for (var i = 0; i < n; i++) {
      var cxp = x + i * (cw + gap)
      var on = i < level
      if (on) {
        var col = inkEnhColor(i + 1)
        vgrad(g, cxp, y, cw, h, mixColor(col, T.white, 0.30), col)
        box(g, cxp, y, cw, h, mixColor(col, T.ink, 0.25))
      } else {
        fillRect(g, cxp, y, cw, h, T.paper)
        box(g, cxp, y, cw, h, T.paperEdge)
      }
    }
  }

  // 각인 슬롯 한 칸
  // 각인 슬롯 한 칸 (정보 표시 · 각인 창에서는 선택 가능)
  function drawSealSlot(g, font, x, y, w, h, seal, canRemove, mx, my) {
    if (seal) {
      vgrad(g, x, y, w, h, (0xFFEAF2E4 | 0), (0xFFDCE8D2 | 0))
      box(g, x, y, w, h, T.brassDk)
      fillRect(g, x + 1, y + 1, w - 2, 1, argb(90, 0x1F7A6B))
      drawItem(g, seal.icon, x + 2, y + Math.round((h - 16) / 2))
      drawStr(g, font, fitText(font, seal.name, w - 34), x + 20, y + Math.round((h - 8) / 2) - 1, T.txt, false)
      if (canRemove) {
        var bx = x + w - 12
        var by = y + Math.round((h - 8) / 2)
        if (hit(mx, my, bx - 3, by - 3, 14, 14)) fillRect(g, bx - 3, by - 3, 14, 14, T.redDk)
        drawCenterStr(g, font, '×', bx, by - 1, hit(mx, my, bx - 3, by - 3, 14, 14) ? T.white : T.txtDim, false)
      }
    } else {
      paperInset(g, x, y, w, h)
      drawStr(g, font, '빈 슬롯', x + 5, y + Math.round((h - 8) / 2), T.txtFaint, false)
    }
  }

  // 상태 문구 토스트
  // 상태 문구 토스트 — 양피지 쪽지
  function drawStatus(g, font, L, msg) {
    if (!msg) return
    var text = fitText(font, msg, L.w - 80)
    var tw = strW(font, text)
    var w = tw + 22
    var x = L.x + Math.floor((L.w - w) / 2)
    var y = L.console.y - 13
    fillRect(g, x + 1, y + 2, w, 12, (0x33000000 | 0))
    vgrad(g, x, y, w, 11, T.paperHi, T.paper2)
    box(g, x, y, w, 11, T.brassDk)
    waxSeal(g, x + 6, y + 5, 3)
    drawStr(g, font, text, x + 12, y + 2, T.txt, false)
  }

  function drawTooltip(g, font, mx, my, sw, sh, lines) {
    var maxW = 0
    for (var i = 0; i < lines.length; i++) {
      var w = strW(font, String(lines[i].text))
      if (w > maxW) maxW = w
    }
    var boxW = maxW + 12
    var boxH = lines.length * 10 + 7
    var tx = mx + 8
    var ty = my - 6
    if (tx + boxW > sw - 4) tx = mx - boxW - 8
    if (tx < 4) tx = 4
    if (ty + boxH > sh - 4) ty = sh - boxH - 4
    if (ty < 4) ty = 4
    fillRect(g, tx + 2, ty + 3, boxW, boxH, (0x44000000 | 0))
    vgrad(g, tx, ty, boxW, boxH, T.paperHi, T.paper)
    paperSpeckle(g, tx, ty, boxW, boxH, 3.1, 24, 26)
    box(g, tx, ty, boxW, boxH, T.brassDk)
    box(g, tx + 1, ty + 1, boxW - 2, boxH - 2, T.paperEdge)
    for (var j = 0; j < lines.length; j++) {
      drawStr(g, font, String(lines[j].text), tx + 6, ty + 4 + j * 10, (lines[j].color | 0), false)
    }
  }

  // ══════════════════════════════════════════════════════════════
  // 왼쪽 — 장비 목록 (목록 · 20칸 강화 단계)
  // ══════════════════════════════════════════════════════════════
  var ROW_H = 23

  function drawDex(g, font, L, state, item, mx, my, pushClick) {
    var r = L.left
    drawPanel(g, r)
    var y = drawPanelHead(g, font, r, '장비 목록', (state.items || []).length + '개')
    var enh = item ? (item.enh || 0) : 0
    var stepTxt = item ? ('+' + enh + ' → +' + Math.min(F.MAX_ENH, enh + 1)) : ''
    var stepW = item ? strW(font, stepTxt) : 0
    var labelTxt = (r.w - 10 - stepW - 8 >= strW(font, '강화 단계')) ? '강화 단계' : '단계'
    drawStr(g, font, labelTxt, r.x + 5, y + 1, T.txtDim, false)
    if (item) {
      drawRightStr(g, font, stepTxt, r.x + r.w - 5, y + 1, enh > 0 ? inkEnhColor(enh) : T.txtDim, false)
    }
    y += 11
    drawInset(g, r.x + 5, y, r.w - 10, 9)
    drawCellBar(g, r.x + 6, y + 1, r.w - 12, 7, enh, F.MAX_ENH)
    y += 12

    var listTop = y + 1
    var listH = r.y + r.h - 5 - listTop
    var visible = Math.max(1, Math.floor(listH / ROW_H))
    var items = state.items || []
    var maxScroll = Math.max(0, items.length - visible)
    var sc = clampInt(state.listScroll, 0, maxScroll)
    var tip = null
    for (var i = 0; i < visible; i++) {
      var idx = sc + i
      if (idx >= items.length) break
      var it = items[idx]
      var ry = listTop + i * ROW_H
      var hov = hit(mx, my, r.x + 3, ry, r.w - 6, ROW_H - 2)
      var sel = it.key === state.selKey
      if (sel) {
        vgrad(g, r.x + 3, ry, r.w - 6, ROW_H - 2, (0xFFF3DFA8 | 0), (0xFFE8CD8E | 0))
        box(g, r.x + 3, ry, r.w - 6, ROW_H - 2, T.inkGold)
        fillRect(g, r.x + 3, ry, 2, ROW_H - 2, T.brass)
      } else if (hov) {
        fillRect(g, r.x + 3, ry, r.w - 6, ROW_H - 2, argb(46, 0xC9A24C))
      }
      drawMiniSlot(g, r.x + 5, ry + 2, 20, 20, sel)
      drawItem(g, it.itemId, r.x + 7, ry + 4)
      var nameW = r.w - 34
      var nm = fitText(font, itemName(it.itemId), nameW)
      var nameCol = it.enh > 0 ? inkEnhColor(it.enh) : T.txt
      if (it.lock) nameCol = T.txtDim
      drawStr(g, font, nm, r.x + 26, ry + 1, nameCol, false)
      var sub = []
      if (it.enh > 0) sub.push('+' + it.enh)
      sub.push(it.cat === 'weapon' ? '무기' : (it.cat === 'armor' ? '방어구' : '도구'))
      if ((it.seals || []).length > 0 && nameW > 90) sub.push('◆' + it.seals.length)
      drawStr(g, font, fitText(font, sub.join(' · '), nameW), r.x + 26, ry + 11, T.txtDim, false)
      if (it.lock) {
        // 잠금 표시는 아이콘 칸 모서리에 작게 — 이름을 가리지 않게
        fillRect(g, r.x + 18, ry + 15, 8, 8, T.paperHi)
        box(g, r.x + 18, ry + 15, 8, 8, T.inkGold)
        fillRect(g, r.x + 19, ry + 18, 5, 4, T.goldDim)
        fillRect(g, r.x + 21, ry + 16, 1, 3, T.inkGold)
      }
      if (pushClick) pushClick(r.x + 3, ry, r.w - 6, ROW_H - 2, 'sel:' + it.key)
      if (hov) {
        tip = []
        tip.push({ text: itemName(it.itemId), color: inkEnhColor(it.enh || 0) })
        tip.push({ text: '강화 +' + (it.enh || 0) + ' · ' + (it.cat === 'weapon' ? '무기' : (it.cat === 'armor' ? '방어구' : '도구')), color: T.inkGold })
        if (it.seals && it.seals.length > 0) {
          for (var k = 0; k < it.seals.length; k++) {
            var sd = S.sealById(it.seals[k])
            if (sd) tip.push({ text: '◆ ' + sd.name, color: T.mint })
          }
        }
        tip.push({ text: it.lock ? '잠김 — 강화창 잠금 탭에서 해제' : '클릭해서 선택', color: T.txtDim })
      }
    }
    // 스크롤 표시
    if (maxScroll > 0) {
      var trackX = r.x + r.w - 5
      var trackY = listTop
      var trackH = listH - 2
      fillRect(g, trackX, trackY, 2, trackH, argb(70, 0x8A6A42))
      var thumbH = Math.max(10, Math.floor(trackH * visible / items.length))
      var travel = Math.max(1, trackH - thumbH)
      var tpos = maxScroll === 0 ? 0 : sc / maxScroll
      fillRect(g, trackX, trackY + Math.round(travel * tpos), 2, thumbH, T.brassMid)
    }
    return { tip: tip, maxScroll: maxScroll, visible: visible }
  }

  // ══════════════════════════════════════════════════════════════
  // 가운데 — 양피지 그림판 + 장비 + 3칸 정보 띠
  // ══════════════════════════════════════════════════════════════
  function drawHeroStrip(g, font, r, cells, selIdx, pushClick) {
    var h = Math.min(34, Math.round(r.h * 0.24))
    var y = r.y + r.h - h
    vgrad(g, r.x + 1, y, r.w - 2, h, T.paper, T.paper2)
    fillRect(g, r.x + 1, y, r.w - 2, 1, T.paperEdge)
    var n = cells.length
    var cw = Math.floor((r.w - 4) / n)
    for (var i = 0; i < n; i++) {
      var cx0 = r.x + 2 + i * cw
      if (selIdx !== undefined && selIdx !== null && i === selIdx) {
        fillRect(g, cx0 + 1, y + 2, cw - 2, h - 4, argb(70, 0xC9A24C))
        box(g, cx0 + 1, y + 2, cw - 2, h - 4, T.inkGold)
      } else if (i > 0) {
        fillRect(g, cx0, y + 3, 1, h - 6, argb(110, 0xB08A46))
      }
      drawFitCentered(g, font, cells[i].label, cx0 + cw / 2, y + 3, cw - 6, 0.86, T.txtFaint, false)
      drawFitCentered(g, font, cells[i].value, cx0 + cw / 2, y + 13, cw - 6, 1.05, cells[i].color, false)
      if (cells[i].value2 && h >= 32) drawFitCentered(g, font, cells[i].value2, cx0 + cw / 2, y + 23, cw - 6, 0.86, cells[i].color2 || T.txtDim, false)
      if (pushClick && cells[i].action) pushClick(cx0, y, cw, h, cells[i].action)
    }
    box(g, r.x + 1, y, r.w - 2, h, T.paperEdge)
  }

  function drawHero(g, font, L, state, item, mx, my, pushClick) {
    var r = L.hero
    vgrad(g, r.x, r.y, r.w, r.h, T.paperHi, (0xFFEAD9B4 | 0))
    paperSpeckle(g, r.x, r.y, r.w, r.h, 23.7, 60, 28)
    var cx = r.x + Math.round(r.w * 0.5)
    var cy = r.y + Math.round(r.h * 0.37)
    var t = nowMs()
    var medR = Math.round(Math.min(r.w, r.h) * 0.30)
    fillCircle(g, cx, cy, medR + 7, argb(26, 0x1F7A6B))
    fillCircle(g, cx, cy, medR + 3, (0xFFF6EAD0 | 0))
    ringCircle(g, cx, cy, medR + 3, T.brass, 1)
    ringCircle(g, cx, cy, medR, T.paperEdge, 1)
    for (var ti = 0; ti < 12; ti++) {
      var ta = ti * Math.PI / 6
      fillRect(g, Math.round(cx + Math.cos(ta) * (medR + 5)) - 1, Math.round(cy + Math.sin(ta) * (medR + 5)) - 1, 2, 2, T.brassMid)
    }
    box(g, r.x, r.y, r.w, r.h, T.brassDk)
    box(g, r.x + 1, r.y + 1, r.w - 2, r.h - 2, T.paperEdge)
    cornerOrn(g, r.x + 4, r.y + 4, r.w - 8, r.h - 8, T.brassMid, 9)

    if (!item) {
      drawFitCentered(g, font, '왼쪽에서 장비를 선택하세요', cx, cy - 4, r.w - 24, 1.0, T.txtDim, false)
      drawFitCentered(g, font, '각인할 장비가 여기에 걸립니다', cx, cy + 7, r.w - 24, 0.86, T.txtFaint, false)
      drawHeroStrip(g, font, r, [
        { label: '슬롯 1', value: '-', color: T.txtFaint },
        { label: '슬롯 2', value: '-', color: T.txtFaint },
        { label: '남은 슬롯', value: '-', color: T.txtFaint }
      ])
      return
    }

    var enh = item.enh || 0
    var pulse = 0.68 + 0.32 * Math.sin(t * 0.004)
    ringCircle(g, cx, cy, medR + 9, argb(Math.round(60 * pulse), 0x1F7A6B), 1)
    var scale = clamp(r.h / 40, 1.9, 3.0)
    fillRect(g, cx - Math.round(scale * 7), cy + Math.round(scale * 8) + 1, Math.round(scale * 14), 2, argb(60, 0x6B4A1E))
    drawItemScaled(g, item.itemId, cx, cy, scale)

    var stripH = Math.min(34, Math.round(r.h * 0.24))
    var plateW = Math.min(r.w - 30, 170)
    var plateH = 18
    var px = cx - Math.round(plateW / 2)
    var py = r.y + r.h - stripH - plateH - 3
    fillRect(g, px + 1, py + 2, plateW, plateH, (0x33000000 | 0))
    vgrad(g, px, py, plateW, plateH, T.paperHi, T.paper2)
    box(g, px, py, plateW, plateH, T.brassDk)
    box(g, px + 1, py + 1, plateW - 2, plateH - 2, T.brass)
    var nmCol = inkEnhColor(enh)
    var enhTag = enh > 0 ? ('+' + enh) : ''
    var tagW = enhTag ? strW(font, enhTag) + 8 : 0
    drawFitCentered(g, font, itemName(item.itemId), cx - Math.round(tagW / 2), py + 5, plateW - 14 - tagW, 1.0, nmCol, false)
    if (enhTag) drawStr(g, font, enhTag, px + plateW - 6 - strW(font, enhTag), py + 5, nmCol, false)
    if (item.lock) waxSeal(g, px + 8, py + 9, 4)

    // 슬롯 2칸 — 클릭해서 선택 (선택된 칸은 금테)
    var cells = []
    for (var s2 = 0; s2 < F.MAX_SEALS; s2++) {
      var sid = (item.seals || [])[s2] || ''
      var seal2 = S.sealById(sid)
      cells.push({
        label: '슬롯 ' + (s2 + 1) + (state.selSlot === s2 ? ' ●' : ''),
        value: seal2 ? seal2.short : '비어 있음',
        color: seal2 ? T.mint : T.txtFaint,
        action: 'slot:' + s2
      })
    }
    cells.push({ label: '남은 슬롯', value: String(Math.max(0, F.MAX_SEALS - (item.seals || []).length)), color: T.inkGold })
    drawHeroStrip(g, font, r, cells, state.selSlot, pushClick)

    // 각인 플래시
    if (state.flash) {
      var el = t - state.flash.t0
      if (el >= 0 && el < ANIM.FLASH_MS) {
        var fp = clamp(el / ANIM.FLASH_MS, 0, 1)
        for (var fi = 0; fi < 3; fi++) {
          var rp = (fp + fi * 0.25) % 1
          ringCircle(g, cx, cy, Math.round(10 + rp * r.h * 0.44), argb(Math.round(150 * (1 - rp)), fi % 2 === 0 ? FX.mintRGB : FX.violetRGB), 1)
        }
        if (el < 180) fillRect(g, r.x + 2, r.y + 2, r.w - 4, r.h - 4, argb(Math.round(70 * (1 - el / 180)), FX.violetRGB))
        drawFitCentered(g, font, '마력 각인 중...', cx, cy + Math.round(r.h * 0.30), r.w - 20, 1.0, T.mint, false)
      }
    }
  }

  // ══════════════════════════════════════════════════════════════
  // 오른쪽 — 각인 목록 (선택 · 보유 표시 · 비용)
  // ══════════════════════════════════════════════════════════════
  function drawInstrument(g, font, L, state, item, mx, my, pushClick) {
    var r = L.right
    drawPanel(g, r)
    var catName = item ? (item.cat === 'weapon' ? '무기' : (item.cat === 'armor' ? '방어구' : '도구')) : ''
    var y = drawPanelHead(g, font, r, '각인 목록', catName)
    if (!item) {
      drawStr(g, font, '장비를 먼저', r.x + 5, y + 4, T.txtFaint, false)
      drawStr(g, font, '선택하세요', r.x + 5, y + 15, T.txtFaint, false)
      return null
    }
    var seals = S.sealsFor(item.cat)
    var rowH = 28
    var visible = Math.max(1, Math.floor((r.y + r.h - 12 - y) / rowH))
    var maxScroll = Math.max(0, seals.length - visible)
    var sc = clampInt(state.sealScroll, 0, maxScroll)
    var owned = item.seals || []
    var tip = null
    for (var s = 0; s < visible; s++) {
      var idx = sc + s
      if (idx >= seals.length) break
      var seal = seals[idx]
      var ry = y + s * rowH
      var sel = state.selSeal === seal.id
      var hov = hit(mx, my, r.x + 3, ry, r.w - 6, rowH - 2)
      var isOwned = false
      for (var b0 = 0; b0 < owned.length; b0++) if (owned[b0] === seal.id) isOwned = true
      if (sel) {
        vgrad(g, r.x + 3, ry, r.w - 6, rowH - 2, (0xFFF3DFA8 | 0), (0xFFE8CD8E | 0))
        box(g, r.x + 3, ry, r.w - 6, rowH - 2, T.inkGold)
        fillRect(g, r.x + 3, ry, 2, rowH - 2, T.brass)
      } else if (hov) {
        fillRect(g, r.x + 3, ry, r.w - 6, rowH - 2, argb(46, 0xC9A24C))
      }
      drawMiniSlot(g, r.x + 5, ry + 5, 18, 18, sel)
      drawItem(g, seal.icon, r.x + 6, ry + 6)
      drawStr(g, font, fitText(font, seal.short, r.w - 58), r.x + 26, ry + 3, isOwned ? T.txtFaint : T.txt, false)
      drawStr(g, font, '결정 ' + seal.crystals + ' · 경험치 ' + seal.xp + 'Lv', r.x + 26, ry + 14, T.txtDim, false)
      if (isOwned) {
        var bw = strW(font, '보유') + 6
        vgrad(g, r.x + r.w - 5 - bw, ry + 3, bw, 11, (0xFFE4F0E2 | 0), (0xFFCBE3C8 | 0))
        box(g, r.x + r.w - 5 - bw, ry + 3, bw, 11, T.mint)
        drawCenterStr(g, font, '보유', r.x + r.w - 5 - Math.round(bw / 2), ry + 5, T.mint, false)
      }
      if (pushClick) pushClick(r.x + 3, ry, r.w - 6, rowH - 2, 'seal:' + seal.id)
      if (hov) {
        tip = [{ text: seal.name, color: T.ink }]
        var dl = wrapText(font, seal.desc, 150, 3)
        for (var d = 0; d < dl.length; d++) tip.push({ text: dl[d], color: T.txtDim })
        tip.push({ text: '마력 결정 ' + seal.crystals + '개 · 경험치 ' + seal.xp + '레벨', color: T.inkGold })
        if (isOwned) tip.push({ text: '이미 이 장비에 각인됨', color: T.mint })
      }
    }
    if (maxScroll > 0) {
      var ind = (sc > 0 ? '▲ ' : '') + (sc + 1) + '/' + (maxScroll + 1) + (sc < maxScroll ? ' ▼' : '')
      drawRightStr(g, font, ind, r.x + r.w - 5, r.y + r.h - 11, T.txtFaint, false)
      drawStr(g, font, '스크롤', r.x + 5, r.y + r.h - 11, T.txtFaint, false)
    }
    return { tip: tip, maxScroll: maxScroll }
  }

  // ══════════════════════════════════════════════════════════════
  // 하단 전폭 콘솔 (비용 · 선택 각인 · 적용/해제)
  // ══════════════════════════════════════════════════════════════

  function drawConsole(g, font, L, state, item, mx, my, pushClick) {
    var c = L.console
    drawPanel(g, c)
    var x0 = c.x + 4
    var y0 = c.y + 4
    var cw = c.w - 8
    var ch = c.h - 8
    var seal = S.sealById(state.selSeal)
    var adminFree = !!state.freeMode
    var haveC = crystalTotal(state)
    var haveX = Math.floor(state.xp || 0)
    var needC = seal ? seal.crystals : 0
    var needX = seal ? seal.xp : 0

    // 1) 비용 — 마력 결정 / 경험치
    drawItem(g, F.ITEM_CRYSTAL, x0 + 2, y0 + 2)
    drawStr(g, font, '마력 결정', x0 + 20, y0 + 1, T.txtDim, false)
    drawStr(g, font, adminFree ? '무료' : (haveC + ' / ' + needC), x0 + 20, y0 + 11,
      adminFree ? T.greenDk : (haveC >= needC ? T.green : T.red), false)
    drawItem(g, 'minecraft:experience_bottle', x0 + 2, y0 + ch - 18)
    drawStr(g, font, '경험치', x0 + 20, y0 + ch - 19, T.txtDim, false)
    drawStr(g, font, adminFree ? '무료' : (haveX + ' / ' + needX + 'Lv'), x0 + 20, y0 + ch - 9,
      adminFree ? T.greenDk : (haveX >= needX ? T.green : T.red), false)
    fillRect(g, x0 + 104, y0 + 3, 1, ch - 6, argb(110, 0xB08A46))

    // 2) 선택한 각인 설명 + 슬롯 상태
    var midX = x0 + 112
    var midW = cw - 112 - 92
    var slotSeal = item ? S.sealById((item.seals || [])[state.selSlot] || '') : null
    if (seal) {
      drawStr(g, font, fitText(font, '선택: ' + seal.name, midW), midX, y0 + 1, T.inkGold, false)
      var dl = wrapText(font, seal.desc, midW, 2)
      for (var d = 0; d < dl.length; d++) {
        drawStr(g, font, dl[d], midX, y0 + 12 + d * 9, T.txtDim, false)
      }
    } else {
      drawStr(g, font, '오른쪽에서 각인을 고르세요', midX, y0 + 1, T.txtFaint, false)
      drawStr(g, font, '슬롯을 눌러 넣을 자리를 정합니다', midX, y0 + 12, T.txtFaint, false)
    }
    var slotTxt = '슬롯 ' + (state.selSlot + 1) + ': ' + (slotSeal ? slotSeal.name : '비어 있음')
    if (item && item.lock) slotTxt = '잠긴 장비 — 각인 불가'
    drawStr(g, font, fitText(font, slotTxt, midW), midX, y0 + ch - 9, item && item.lock ? T.red : T.txtDim, false)

    // 3) 적용 / 해제 버튼
    var bx = c.x + c.w - 4 - 80
    var owned = false
    if (item && seal) {
      for (var i = 0; i < (item.seals || []).length; i++) if (item.seals[i] === seal.id) owned = true
    }
    var canApply = !!item && !item.lock && !!seal && !owned
    var applyLabel = owned ? '이미 각인됨' : (slotSeal ? '교체 각인' : '각인하기')
    var hovA = hit(mx, my, bx, y0, 80, 20)
    drawBrassButton(g, font, bx, y0, 80, 20, applyLabel, 'cyan', canApply, hovA)
    if (pushClick) pushClick(bx, y0, 80, 20, canApply ? 'sealApply' : 'none')
    var canRemove = !!item && !item.lock && !!slotSeal
    var hovR = hit(mx, my, bx, y0 + ch - 20, 80, 20)
    drawBrassButton(g, font, bx, y0 + ch - 20, 80, 20, slotSeal ? '해제하기' : '빈 슬롯', 'ghost', canRemove, hovR)
    if (pushClick) pushClick(bx, y0 + ch - 20, 80, 20, canRemove ? 'unseal' : 'none')
  }






  // ══════════════════════════════════════════════════════════════
  // 상태 — 서버 데이터 → 화면 상태
  // ══════════════════════════════════════════════════════════════
  function nbtStr(data, key) {
    if (!data) return ''
    try { if (typeof data.getString === 'function') return String(data.getString(key) || '') } catch (e) {}
    var s = String(data[key] || '')
    if (s.length >= 2 && s.charAt(0) === '\"' && s.charAt(s.length - 1) === '\"') s = s.substring(1, s.length - 1)
    return s
  }

  function nbtNum(data, key, defVal) {
    if (!data) return defVal
    try { if (typeof data.getDouble === 'function') return Number(data.getDouble(key)) } catch (e) {}
    var n = Number(data[key])
    return isNaN(n) ? defVal : n
  }

  function nbtBool(data, key) {
    if (!data) return false
    try { if (typeof data.getBoolean === 'function' && data.getBoolean(key)) return true } catch (e) {}
    try { if (typeof data.getDouble === 'function' && Number(data.getDouble(key))) return true } catch (e2) {}
    try { if (typeof data.getInt === 'function' && Number(data.getInt(key))) return true } catch (e3) {}
    try { return Boolean(data[key]) } catch (e4) {}
    return false
  }

  function newEngraveState(d) {
    return {
      mode: 'enchant',
      items: S.decodeItems(nbtStr(d, 'itemsText')),
      crystals: nbtNum(d, 'crystals', 0),
      crystalSub: nbtNum(d, 'crystalSub', 0),
      xp: nbtNum(d, 'xp', 0),
      hasBlock: nbtBool(d, 'hasBlock'),
      // 각인은 OP여도 재료 필요 — 무료 없음 (무료는 /강화 관리로 연 강화창만)
      freeMode: false,
      selKey: '',
      selSeal: '',
      selSlot: 0,
      slotTouched: false,
      msg: nbtStr(d, 'msg'),
      listScroll: 0,
      sealScroll: 0,
      flash: null
    }
  }

  // 슬롯을 직접 고르지 않았으면 빈 슬롯을 자동으로 선택한다
  function fixSlot(st) {
    if (!st || st.slotTouched) return
    var sel = findItem(st, st.selKey)
    if (!sel) return
    for (var i = 0; i < F.MAX_SEALS; i++) {
      if (!((sel.seals || [])[i])) { st.selSlot = i; return }
    }
    st.selSlot = 0
  }

  function findItem(state, key) {
    var list = state.items || []
    for (var i = 0; i < list.length; i++) {
      if (list[i].key === key) return list[i]
    }
    return null
  }

  function ensureSelection(state) {
    if (findItem(state, state.selKey)) return
    state.selKey = (state.items && state.items.length > 0) ? state.items[0].key : ''
  }




  function applyPatchNow(st, patch) {
    if (!st || !patch) return
    st.items = patch.items
    st.crystals = patch.crystals
    st.crystalSub = patch.crystalSub
    st.xp = patch.xp
    st.hasBlock = patch.hasBlock
    st.freeMode = !!patch.freeMode
    st.msg = patch.msg
    st.slotTouched = false
    ensureSelection(st)
    // 선택한 각인이 지금 장비 종류에 없으면 해제
    var sel = findItem(st, st.selKey)
    if (sel && st.selSeal) {
      var list = S.sealsFor(sel.cat)
      var okCat = false
      for (var i = 0; i < list.length; i++) if (list[i].id === st.selSeal) okCat = true
      if (!okCat) st.selSeal = ''
    }
  }

  function crystalTotal(st) {
    return Number(st.crystals || 0) + Math.floor(Number(st.crystalSub || 0) / F.SUB_CRYSTAL_N)
  }

  // 각인 한 번에 모자란 것들 (없으면 빈 배열)
  function sealLack(st, seal) {
    var lack = []
    if (!st || !seal) return lack
    if (crystalTotal(st) < seal.crystals) lack.push('마력 결정 ' + (seal.crystals - crystalTotal(st)) + '개 부족')
    if (Math.floor(Number(st.xp || 0)) < seal.xp) lack.push('경험치 ' + (seal.xp - Math.floor(Number(st.xp || 0))) + '레벨 부족')
    return lack
  }

  // ── 재료 계산 헬퍼 (서버와 같은 규칙) ──────────────────────────


  // 강화 한 번에 모자란 것들 (없으면 빈 배열)


  // 다 쓴 촉매·필요 없는 촉매 스위치는 자동으로 끈다 (관리자 무료 모드는 수량 없이도 켜 둘 수 있다)

  // ══════════════════════════════════════════════════════════════
  // 화면 하나 — 마력 각인 전용 창
  // ══════════════════════════════════════════════════════════════
  var activeEngrave = null

  function openEngraveScreen(state, data) {
    var scr = null

    function doAction(st, action) {
      if (!action || action === 'none') return
      if (action === 'refresh') {
        try { mc.player.sendData('engrave:refresh', { mode: 'enchant' }) } catch (eR) {}
        return
      }
      if (action.indexOf('sel:') === 0) {
        st.selKey = action.substring(4)
        st.slotTouched = false
        st.msg = ''
        var picked = findItem(st, st.selKey)
        if (picked && st.selSeal) {
          var list = S.sealsFor(picked.cat)
          var okCat = false
          for (var i = 0; i < list.length; i++) if (list[i].id === st.selSeal) okCat = true
          if (!okCat) st.selSeal = ''
        }
        return
      }
      if (action.indexOf('seal:') === 0) {
        st.selSeal = action.substring(5)
        return
      }
      if (action.indexOf('slot:') === 0) {
        st.selSlot = clampInt(Number(action.substring(5)), 0, F.MAX_SEALS - 1)
        st.slotTouched = true
        return
      }
      var sel = findItem(st, st.selKey)
      if (action === 'unseal') {
        if (!sel) return
        if (sel.lock) { st.msg = '잠긴 장비입니다. 강화창 잠금 탭에서 먼저 풀어 주세요.'; return }
        if (!((sel.seals || [])[st.selSlot])) { st.msg = '비어 있는 슬롯입니다.'; return }
        try { mc.player.sendData('engrave:unseal', { key: sel.key, item: sel.itemId, slot: st.selSlot }) } catch (e4) {}
        return
      }
      if (action === 'sealApply') {
        if (!sel || !st.selSeal) return
        if (sel.lock) { st.msg = '잠긴 장비입니다. 강화창 잠금 탭에서 먼저 풀어 주세요.'; return }
        var sealNow = S.sealById(st.selSeal)
        for (var j = 0; j < (sel.seals || []).length; j++) {
          if (sel.seals[j] === st.selSeal) { st.msg = '이미 같은 각인이 붙어 있습니다.'; return }
        }
        if (!st.freeMode) {
          var lackS = sealLack(st, sealNow)
          if (lackS.length > 0) {
            st.msg = '재료가 부족합니다 — ' + lackS.join(' · ')
            return
          }
        }
        st.flash = { t0: nowMs(), seal: st.selSeal, slot: st.selSlot }
        playSfxSet('seal')
        var okSeal = true
        try { mc.player.sendData('engrave:seal', { key: sel.key, item: sel.itemId, seal: st.selSeal, slot: st.selSlot }) } catch (e5) { okSeal = false }
        if (!okSeal) {
          st.flash = null
          st.msg = '서버로 요청을 보내지 못했습니다. 잠시 후 다시 시도해 주세요.'
        }
      }
    }

    scr = new JavaAdapter(McScreen, {
      init() { this.super$init() },
      renderBackground(g, mx, my, partialTick) {},

      render(g, mx, my, partialTick) {
        this.super$renderBackground(g, mx, my, partialTick)
        var font = this.font
        var st = state
        var clicks = []
        var hoverTip = null
        var now = nowMs()
        if (st.flash && (now - st.flash.t0) >= ANIM.FLASH_MS) st.flash = null

        var L = layoutOf(this.width, this.height)
        drawBackdrop(g, this.width, this.height, L)
        drawWindowBase(g, L)
        drawTitlePlate(g, font, L, '마력 각인')

        // 자원 칩 + 닫기
        var chipY = L.title.y + 4
        var closeX = L.x + L.w - 21
        var right = closeX - 4
        var xpTxt = 'Lv ' + Math.floor(st.xp || 0)
        var w1 = strW(font, xpTxt) + 21
        var cryTxt = String(crystalTotal(st))
        var w2 = strW(font, cryTxt) + 21
        drawChip(g, font, right - w1, chipY, 'minecraft:experience_bottle', xpTxt, T.ink, false)
        drawChip(g, font, right - w1 - 3 - w2, chipY, F.ITEM_CRYSTAL, cryTxt, T.ink, false)
        drawAdminBadge(g, font, L, st, now)
        var closeHov = hit(mx, my, closeX, chipY, 16, 16)
        drawClose(g, font, closeX, chipY, closeHov)
        clicks.push({ x: closeX, y: chipY, w: 16, h: 16, action: 'close' })

        // 안내 띠 + 새로고침
        drawStr(g, font, fitText(font, '장비와 각인을 고른 뒤 슬롯을 눌러 선택하세요', L.w - 150), L.x + 8, L.infoY + 5, T.txtDim, false)
        var refX = L.x + L.w - 5 - 54
        var refHov = hit(mx, my, refX, L.infoY, 54, L.infoH)
        drawRefreshBtn(g, font, refX, L.infoY, refHov)
        clicks.push({ x: refX, y: L.infoY, w: 54, h: L.infoH, action: 'refresh' })
        ornRule(g, L.x + 8, L.infoY + L.infoH + 1, L.w - 16, T.paperEdge)

        ensureSelection(st)
        fixSlot(st)
        var sel = findItem(st, st.selKey)

        var res = drawDex(g, font, L, st, sel, mx, my, function (x, y, w, h, action) {
          clicks.push({ x: x, y: y, w: w, h: h, action: action })
        })
        st.listScroll = clampInt(st.listScroll, 0, res.maxScroll)
        if (res.tip) hoverTip = res.tip

        drawHero(g, font, L, st, sel, mx, my, function (x, y, w, h, action) {
          clicks.push({ x: x, y: y, w: w, h: h, action: action })
        })

        var res2 = drawInstrument(g, font, L, st, sel, mx, my, function (x, y, w, h, action) {
          clicks.push({ x: x, y: y, w: w, h: h, action: action })
        })
        if (res2) {
          st.sealScroll = clampInt(st.sealScroll, 0, res2.maxScroll)
          if (res2.tip) hoverTip = res2.tip
        }

        drawConsole(g, font, L, st, sel, mx, my, function (x, y, w, h, action) {
          clicks.push({ x: x, y: y, w: w, h: h, action: action })
        })

        drawStatus(g, font, L, st.msg)
        if (hoverTip) drawTooltip(g, font, mx, my, this.width, this.height, hoverTip)

        this.__clicks = clicks
      },

      mouseClicked(mx, my, button) {
        if (button === 0 && this.__clicks) {
          for (var i = this.__clicks.length - 1; i >= 0; i--) {
            var a = this.__clicks[i]
            if (hit(mx, my, a.x, a.y, a.w, a.h)) {
              var act = a.action
              if (act === 'close') { mc.setScreen(null); return true }
              if (act) doAction(state, act)
              return true
            }
          }
        }
        return this.super$mouseClicked(mx, my, button)
      },

      mouseScrolled(mx, my, sx, sy) {
        var L = layoutOf(this.width, this.height)
        if (hit(mx, my, L.left.x, L.left.y, L.left.w, L.left.h)) {
          state.listScroll = Math.max(0, state.listScroll + (sy < 0 ? 1 : -1))
          return true
        }
        if (hit(mx, my, L.right.x, L.right.y, L.right.w, L.right.h)) {
          state.sealScroll = Math.max(0, state.sealScroll + (sy < 0 ? 1 : -1))
          return true
        }
        return false
      },

      keyPressed(keyCode, scanCode, modifiers) {
        if (keyCode === 256) {
          mc.setScreen(null)
          return true
        }
        if (keyCode === 82) { doAction(state, 'refresh'); return true }
        return this.super$keyPressed(keyCode, scanCode, modifiers)
      },

      isPauseScreen() { return false }
    }, Text.of('마력 각인'))

    try { scr.__engraveState = state } catch (eS) {}
    return scr
  }

  function openEngrave(state, data) {
    var scr = openEngraveScreen(state, data)
    mc.setScreen(scr)
    activeEngrave = scr
  }

  // ══════════════════════════════════════════════════════════════
  // 패킷 — 각인 창은 engrave:open 만 받는다 (필드는 기존 enchant 모드와 동일)
  // ══════════════════════════════════════════════════════════════
  NetworkEvents.dataReceived('engrave:open', event => safe('engrave_open', () => {
    var d = event.data
    var patch = newEngraveState(d)
    if (activeEngrave && mc.screen === activeEngrave) {
      var st = null
      try { st = activeEngrave.__engraveState } catch (e0) { st = null }
      if (st) { applyPatchNow(st, patch); return }
    }
    openEngrave(patch, d)
  }))



  console.info('[Engrave] 클라이언트 v1 준비 완료 (양피지 · 마력 각인 전용 창 · 슬롯 2칸)')
})()
