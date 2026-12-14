// kubejs/client_scripts/Forge_Client_v14.js
// ⚒ 장비 강화 — 오래된 종이 양피지 화면 (클라이언트)
//
// 필요 파일
//   kubejs/startup_scripts/Forge_Shared_v5.js    (공통 표 · 재료 아이템 등록)
//   kubejs/server_scripts/Forge_Server_*.js      (서버)
//   kubejs/client_scripts/Forge_Client_v14.js    ← 이 파일 (강화 · 분해 · 잠금)
//   kubejs/client_scripts/Engrave_Client_v1.js   (마력 각인 전용 창 — 별도 파일)
//   (구버전 Forge_Client_v13.js 는 지워 주세요 — 같이 있으면 창이 두 번 열립니다)
//
// ── v14 ─────────────────────────────────────────────────────────
//  1) 마력 각인 탭을 빼고 탭 3종(강화 · 분해 · 잠금)으로 줄였습니다.
//     각인은 Engrave_Client_v1.js 의 독립 창으로 분리했습니다.
//     (툴팁의 각인 목록 표시는 정보 표시라 이 파일에 그대로 있습니다.)
//  2) 스팀펑크 텍스처(forge_v12) 의존을 없애고 전부 코드 그리기로 바꿨습니다 —
//     크림 양피지 판 + 갈색 잉크 글자(그림자 없음) + 황동 장식.
//     새로 필요한 PNG 는 없습니다. 돈 아이콘(money_won.png)만 기존 것을 쓰고,
//     없으면 금 주괴 아이콘으로 자동 대체됩니다.
//  3) 서버 데이터 freeAdmin=1 일 때만 「관리자 무료」 배지를 크게 띄우고
//     비용을 무료로 표시합니다. freeAdmin=0 이면 OP 여도 재료 표시 그대로입니다.
//  4) 채널: forge:open_anvil 수신 / forge:enhance · disassemble · lock ·
//     refresh 송신. 창을 닫을 때(닫기 버튼 · ESC · 다른 화면으로 교체)
//     forge:close 를 한 번만 보냅니다. 탭 오른쪽 [새로고침] 버튼과 R 키로
//     forge:refresh 를 보낼 수 있습니다.
//  5) 단조 미니게임(5타 · 타이밍 링 · 결과 연출)은 로직 그대로, 무대만 양피지로.
//
// ── KubeJS Rhino 1.21.1 규칙 (v13 에서 얻은 것 그대로) ────────────
//  · blit 은 11인자(확대/축소) 시그니처만 씁니다.
//  · drawString 은 6인자 명시 시그니처 + 5인자 폴백 (오버로드 크래시 방지).
//  · g.fill 은 끝점 두 개를 받습니다 → 폭/높이는 fillRect 헬퍼로만 넘깁니다.
//  · 변수는 전부 ES5 함수 스코프 var. if/for 블록 안 선언 금지.
//  · Java 객체(g·font·mc·screen)에 임의 프로퍼티 대입 금지 (__clicks 등 기존 예외만).
(() => {
  var S = global.ForgeShared
  if (!S) {
    console.error('[Forge] kubejs/startup_scripts/Forge_Shared_v5.js 가 없습니다. 파일을 넣고 게임을 "재시작"하세요.')
    return
  }
  var F = S.F

  var McMinecraft = Java.loadClass('net.minecraft.client.Minecraft')
  var McScreen = Java.loadClass('net.minecraft.client.gui.screens.Screen')
  var mc = McMinecraft.getInstance()

  // ══════════════════════════════════════════════════════════════
  // GUI 텍스처 — 돈 아이콘 하나만 쓴다. 나머지는 전부 코드 그리기(양피지).
  //   money_won.png 가 없으면 금 주괴 아이콘으로 자동 폴백한다.
  // ══════════════════════════════════════════════════════════════
  var McRL = null
  try { McRL = Java.loadClass('net.minecraft.resources.ResourceLocation') } catch (eRL) { McRL = null }

  var TEX = {
    money: 'kubejs:textures/gui/money_won.png'
  }
  var TEX_SIZE = {
    money: [32, 32]
  }
  var texCache = {}

  function texRL(name) {
    try {
      var path = TEX[name]
      if (!path || !McRL) return null
      if (typeof McRL.parse === 'function') return McRL.parse(path)
      return new McRL(path)
    } catch (e) { return null }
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
    var sz = TEX_SIZE[name] || [256, 256]
    var x0 = Math.round(x)
    var y0 = Math.round(y)
    var w0 = Math.round(w)
    var h0 = Math.round(h)
    var tw = Math.round(sz[0])
    var th = Math.round(sz[1])
    try {
      g.blit(rl, x0, y0, w0, h0, 0, 0, tw, th, tw, th)
      return true
    } catch (e1) {
      try {
        if (w0 === tw && h0 === th) {
          g.blit(rl, x0, y0, 0, 0, w0, h0, tw, th)
          return true
        }
      } catch (e2) {}
    }
    return false
  }

  function safe(label, fn) {
    try { return fn() } catch (e) { console.error('[Forge] ' + label + ': ' + e) }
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

  function drawMoneyIcon(g, x, y, size) {
    var s = Math.max(6, Math.round(size || 16))
    if (blitTex(g, 'money', x, y, s, s)) return true
    drawItem(g, 'minecraft:gold_ingot', x, y)
    return false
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
    HIT_FX_MS: 320,
    RESULT_MS: 1000,
    WAIT_TIMEOUT_MS: 6000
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
    start: [['ANVIL_USE', 1.0, 0.7], ['NOTE_BLOCK_PLING', 1.6, 0.3]],
    success: [['PLAYER_LEVELUP', 1.0, 0.9], ['AMETHYST_BLOCK_CHIME', 1.45, 0.55]],
    keep: [['ANVIL_LAND', 0.65, 0.7], ['NOTE_BLOCK_BASS', 0.7, 0.45]],
    down: [['ANVIL_LAND', 0.5, 0.8], ['ITEM_BREAK', 0.85, 0.4]],
    destroy: [['GLASS_BREAK', 0.8, 0.9], ['ITEM_BREAK', 0.6, 0.8], ['GENERIC_EXPLODE', 1.2, 0.3]]
  }

  function playSfxSet(key) {
    var set = SFX[key]
    if (!set) return
    for (var i = 0; i < set.length; i++) {
      playSfx(set[i][0], set[i][1], set[i][2])
    }
  }

  // ══════════════════════════════════════════════════════════════
  // 서버 문구 → 결과 종류
  // ══════════════════════════════════════════════════════════════
  // 서버 결과 이름 → 화면 결과 이름 (서버는 유지를 'stay' 로 보낸다)
  function clientOutcome(v) {
    var s = String(v === undefined || v === null ? '' : v)
    if (s === 'stay') return 'keep'
    if (s === 'max') return 'success'
    return s
  }

  function outcomeOfMsg(msg) {
    var m = String(msg === undefined || msg === null ? '' : msg)
    // v13: 결과는 서버의 outcome 필드로 받는다. 이 함수는 그 필드가 없을 때만 쓰는
    //      보조 수단이라, '파괴 방지석이 없습니다' 같은 거절 문구를 파괴로 오인하지 않게
    //      결과 문구만 정확히 찾는다.
    if (m.indexOf('장비가 파괴되었습니다') >= 0) return 'destroy'
    if (m.indexOf('단계 하락') >= 0) return 'down'
    if (m.indexOf('강화 성공') >= 0) return 'success'
    if (m.indexOf('유지') >= 0 && m.indexOf('부족') < 0 && m.indexOf('없습니다') < 0) return 'keep'
    return ''
  }

  function resultTheme(out) {
    if (out === 'success') {
      return { flash: FX.goldFlashRGB, plateTop: (0xFFF7E7BC | 0), plateBot: (0xFFECD29A | 0),
        line: (0xFFB5730A | 0), text: (0xFF7A4A08 | 0), sub: T.inkSoft, spark1: FX.goldRGB, spark2: FX.cyanRGB }
    }
    if (out === 'down') {
      return { flash: FX.emberRGB, plateTop: (0xFFF3DFC2 | 0), plateBot: (0xFFE8C9A0 | 0),
        line: (0xFFA64B12 | 0), text: (0xFF8A3E0E | 0), sub: T.inkSoft, spark1: FX.emberRGB, spark2: FX.goldRGB }
    }
    if (out === 'destroy') {
      return { flash: FX.bloodRGB, plateTop: (0xFFF2D8C8 | 0), plateBot: (0xFFE4BBA6 | 0),
        line: T.red, text: (0xFF8E2418 | 0), sub: T.inkSoft, spark1: FX.bloodRGB, spark2: FX.emberRGB }
    }
    return { flash: FX.blueRGB, plateTop: (0xFFF1E8D2 | 0), plateBot: (0xFFE0D2B4 | 0),
      line: T.inkFaint, text: T.inkSoft, sub: T.inkFaint, spark1: FX.silverRGB, spark2: FX.cyanRGB }
  }

  function bannerOf(out, from, to, item) {
    var nm = item ? itemName(item.itemId) : '장비'
    if (out === 'success') {
      return {
        banner: '★ 강화 성공! +' + to + ' ★',
        sub: to >= F.MAX_ENH ? '★ 최고 단계 달성! ★' : ('+' + from + ' → +' + to + ' 상승!')
      }
    }
    if (out === 'keep') return { banner: '단계 유지', sub: '+' + from + ' 그대로' }
    if (out === 'down') return { banner: '강화 하락...', sub: '+' + from + ' → +' + to }
    return { banner: '장비 파괴!', sub: nm }
  }

  function snapshotOf(sel) {
    if (!sel) return null
    return {
      key: sel.key,
      itemId: sel.itemId,
      enh: sel.enh || 0,
      lock: !!sel.lock,
      seals: (sel.seals || []).slice(0, F.MAX_SEALS),
      cat: sel.cat,
      worn: !!sel.worn
    }
  }

  // ══════════════════════════════════════════════════════════════
  // 단조 미니게임 상태 전이 (v3~v11 로직 그대로)
  //  intro  : 장비를 모루 위에 올리는 준비 (0.32초)
  //  aim    : 달궈진 지점 1개 — 식기 전에(0.55~1.05초) 원 안을 클릭
  //  gap    : 판정 글자가 남아 있는 짧은 틈 (0.26초)
  //  settle : 5타 종료 → 서버로 forge:enhance 전송, 0.35초 여운
  //  result : 이 단조 무대 위에서 결과 팡!
  var STAGE = {
    INTRO_MS: 320,
    GAP_MS: 260,
    SETTLE_MS: 350,
    WAIT_MAX_MS: 6000,
    POPUP_MS: 480,
    CONFIRM_MS: 1500,
    CLICK_RETURN_MS: 1500,
    SHAKE_MS: 240
  }

  // 줄어드는 원(타이밍 링)
  var MG = {
    RING_START: 3.0,
    ZONE_OUT: 1.35,
    ZONE_IN: 0.70,
    FAIL_P: 0.82
  }

  function mgRingR(tg, p) {
    if (!tg) return 0
    return Math.max(0, Number(tg.r) * MG.RING_START * (1 - clamp(p, 0, 1)))
  }

  // 0 = 지금이 판정 구간 / -1 = 아직 이름 / 1 = 이미 지나감
  function mgZoneOf(p) {
    var pp = clamp(p, 0, 1)
    var z0 = 1 - MG.ZONE_OUT / MG.RING_START
    var z1 = 1 - MG.ZONE_IN / MG.RING_START
    if (pp < z0) return -1
    if (pp > z1) return 1
    return 0
  }

  var MG_SPOTS = [
    { fx: 0.16, fy: 0.76 },
    { fx: 0.84, fy: 0.76 },
    { fx: 0.18, fy: 0.42 },
    { fx: 0.82, fy: 0.42 },
    { fx: 0.24, fy: 0.22 },
    { fx: 0.76, fy: 0.22 },
    { fx: 0.12, fy: 0.58 },
    { fx: 0.88, fy: 0.58 }
  ]

  function stageEnter(state, sel, t) {
    state.stage = {
      phase: 'intro',
      t0: t,
      round: 0,
      grades: [],
      bonus: 0,
      target: null,
      last: null,
      lastX: 0,
      lastY: 0,
      animFrom: sel ? (sel.enh || 0) : 0,
      animTo: sel ? (sel.enh || 0) : 0,
      item: snapshotOf(sel),
      pending: null,
      outcome: '',
      banner: '',
      sub: '',
      sentAt: 0,
      shakeT: 0,
      seed: Math.floor(t % 9973)
    }
    state.confirm = false
    state.msg = ''
    state.animState = 'stage'
    playSfx('ANVIL_LAND', 0.72, 0.4)
  }

  // 타격마다 줄어드는 속도를 랜덤하게 (0.55초 ~ 1.05초)
  function stageWindowFor(round) {
    var lo = 550
    var hi = 1050
    return lo + Math.floor(Math.random() * (hi - lo + 1))
  }

  function stageTargetRadius(L) {
    return L && L.rad ? L.rad : 12
  }

  function stagePickSpot(sg, L) {
    var rad = stageTargetRadius(L)
    var minX = L.r.x + rad + 12
    var maxX = L.r.x + L.r.w - rad - 12
    var minY = L.hud.y + L.hud.h + rad + 10
    var maxY = L.anvil.topY - rad - 6
    var areaX = L.r.x + L.r.w * 0.14
    var areaW = L.r.w * 0.72
    var areaY = minY
    var areaH = Math.max(24, maxY - minY)
    var itemHalf = Math.round((L.iconScale || 2.5) * 8)
    var minItemDist = itemHalf + rad + 14
    var picks = []
    var start = (Math.abs(Math.floor(sg.seed || 0)) + sg.round * 3) % MG_SPOTS.length
    for (var i = 0; i < MG_SPOTS.length; i++) {
      var s = MG_SPOTS[(start + i) % MG_SPOTS.length]
      var x = clampInt(areaX + s.fx * areaW, minX, maxX)
      var y = clampInt(areaY + s.fy * areaH, minY, maxY)
      var idx0 = x - L.anvil.cx
      var idy0 = y - L.anvil.iconCy
      if (Math.sqrt(idx0 * idx0 + idy0 * idy0) < minItemDist) continue
      var far = true
      if (sg.lastX || sg.lastY) {
        var dx = x - sg.lastX
        var dy = y - sg.lastY
        if (Math.sqrt(dx * dx + dy * dy) < rad * 2.5) far = false
      }
      if (far) picks.push({ x: x, y: y })
    }
    var chosen = null
    if (picks.length > 0) {
      var idx = 0
      try { idx = Math.floor(Math.random() * picks.length) } catch (e) { idx = 0 }
      if (!(idx >= 0) || idx >= picks.length) idx = 0
      chosen = picks[idx]
    } else {
      var side = (sg.round % 2 === 0) ? -1 : 1
      chosen = {
        x: clampInt(L.anvil.cx + side * (minItemDist + 10), minX, maxX),
        y: clampInt(L.anvil.iconCy - 8, minY, maxY)
      }
    }
    return { x: chosen.x, y: chosen.y, r: rad }
  }

  function stageSpawn(state, t, L) {
    var sg = state.stage
    if (!sg) return
    var spot = stagePickSpot(sg, L)
    sg.target = { x: spot.x, y: spot.y, r: spot.r, t0: t, window: stageWindowFor(sg.round) }
    sg.phase = 'aim'
    sg.t0 = t
    playSfx('NOTE_BLOCK_PLING', 1.32, 0.22)
  }

  // 한 타 판정 — hit(+1%p) / miss(+0%p)
  //  reason: '' 성공 / 'early' 너무 이름 / 'late' 늦음 / 'passed' 링이 지나감 / 'off' 원 밖
  function stageGrade(state, grade, t, L, reason) {
    var sg = state.stage
    if (!sg || sg.phase !== 'aim') return false
    var tg = sg.target
    var g = String(grade || 'miss')
    var pts = S.mgPoints ? S.mgPoints(g) : (g === 'hit' ? 1 : 0)
    sg.grades.push(g)
    sg.bonus = S.mgBonus ? S.mgBonus(sg.grades) : Math.min((F.MG_MAX_BONUS || 5), sg.bonus + pts)
    sg.round = sg.grades.length
    sg.last = { grade: g, pts: pts, x: tg ? tg.x : 0, y: tg ? tg.y : 0, t: t, reason: String(reason || '') }
    if (tg) { sg.lastX = tg.x; sg.lastY = tg.y }
    sg.target = null
    sg.phase = 'gap'
    sg.t0 = t
    if (g === 'hit') {
      sg.shakeT = t
      playSfx('ANVIL_USE', 0.95 + 0.05 * sg.round, 0.8)
      if (sg.round >= (F.MG_ROUNDS || 5)) playSfx('ANVIL_LAND', 0.8, 0.85)
    } else {
      playSfx('ANVIL_LAND', 0.55, 0.5)
    }
    return true
  }

  function stageSettle(state, t) {
    var sg = state.stage
    if (!sg) return
    sg.phase = 'settle'
    sg.t0 = t
    sg.sentAt = t
    sg.target = null
    var it = sg.item
    var ok = true
    try {
      mc.player.sendData('forge:enhance', {
        key: it ? it.key : '',
        item: it ? it.itemId : '',
        protect: state.protectOn ? 1 : 0,
        downProtect: state.downProtectOn ? 1 : 0,
        luck: state.luckOn ? 1 : 0,
        bonus: sg.bonus
      })
    } catch (e) { ok = false }
    if (!ok) {
      state.msg = '서버로 요청을 보내지 못했습니다. 잠시 후 다시 시도해 주세요.'
      stageExit(state)
    }
  }

  function stageBeginResult(state, t) {
    var sg = state.stage
    if (!sg) return
    var patch = sg.pending
    sg.pending = null
    if (patch) applyPatchNow(state, patch)
    // v13: 서버가 보낸 결과 필드가 우선. 없을 때만 문구로 판단한다.
    var out = String(state.lastOutcome || '')
    if (!out) out = outcomeOfMsg(state.msg)
    var from = sg.animFrom || 0
    if (state.lastFrom >= 0) from = state.lastFrom
    var it = sg.item
    var found = it ? findItem(state, it.key) : null
    var to = from
    if (found) to = found.enh || 0
    if (state.lastTo >= 0) to = state.lastTo
    if (out === 'success' && (to <= from || !found)) to = Math.min(F.MAX_ENH, from + 1)
    else if (out === 'down' && !found) to = Math.max(0, from - 1)
    else if (out === 'keep' && !found) to = from
    if (!out) {
      state.animState = 'idle'
      state.stage = null
      return
    }
    if (out === 'destroy') to = from
    var b = bannerOf(out, from, to, it)
    sg.outcome = out
    sg.animTo = to
    sg.banner = b.banner
    sg.sub = b.sub
    sg.phase = 'result'
    sg.t0 = t
    playSfxSet(out)
  }

  function stageExit(state) {
    state.stage = null
    state.animState = 'idle'
    state.confirm = false
  }

  function stageEsc(state) {
    var sg = state.stage
    if (!sg) return
    if (sg.phase === 'settle' || sg.phase === 'result') {
      if (sg.pending) {
        var p = sg.pending
        sg.pending = null
        applyPatchNow(state, p)
      }
      stageExit(state)
      return
    }
    stageExit(state)
    state.msg = '단조를 취소했습니다. 재료는 쓰지 않았습니다.'
  }

  function tickStage(state, t, L) {
    var sg = state.stage
    if (!sg) return
    if (sg.phase === 'intro') {
      if (t - sg.t0 >= STAGE.INTRO_MS) stageSpawn(state, t, L)
      return
    }
    if (sg.phase === 'aim') {
      if (!sg.target) { stageSpawn(state, t, L); return }
      var ap = (t - sg.target.t0) / sg.target.window
      if (ap >= MG.FAIL_P) stageGrade(state, 'miss', t, L, 'passed')
      return
    }
    if (sg.phase === 'gap') {
      if (t - sg.t0 >= STAGE.GAP_MS) {
        if (sg.round >= (F.MG_ROUNDS || 5)) stageSettle(state, t)
        else stageSpawn(state, t, L)
      }
      return
    }
    if (sg.phase === 'settle') {
      var el = t - sg.t0
      if (el >= STAGE.SETTLE_MS) {
        if (sg.pending) stageBeginResult(state, t)
        else if (el >= STAGE.SETTLE_MS + STAGE.WAIT_MAX_MS) {
          state.msg = '서버 응답이 없어 단조를 멈췄습니다. 한 번 더 시도해 주세요.'
          stageExit(state)
        }
      }
      return
    }
  }

  function stageMouse(state, mx, my, t, L) {
    var sg = state.stage
    if (!sg) return false
    if (sg.phase === 'aim' && sg.target) {
      var tg = sg.target
      var p = (t - tg.t0) / tg.window
      var dx = mx - tg.x
      var dy = my - tg.y
      var inside = false
      try {
        inside = S.mgHitTest ? !!S.mgHitTest(dx, dy, tg.r) : (dx * dx + dy * dy <= tg.r * tg.r)
      } catch (e) { inside = (dx * dx + dy * dy <= tg.r * tg.r) }
      if (!inside) { stageGrade(state, 'miss', t, L, 'off'); return true }
      var zone = mgZoneOf(p)
      if (zone === 0) { stageGrade(state, 'hit', t, L, ''); return true }
      stageGrade(state, 'miss', t, L, zone < 0 ? 'early' : 'late')
      return true
    }
    if (sg.phase === 'result') {
      if (t - sg.t0 >= STAGE.CLICK_RETURN_MS) stageExit(state)
      return true
    }
    return true
  }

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

  function bannerText(g, font, text, cx, y, maxW, col) {
    var s = String(text === undefined || text === null ? '' : text)
    var w = strW(font, s)
    var scale = 1.4
    if (w > 0 && w * scale > maxW) scale = Math.max(0.72, maxW / w)
    var drawW = w * scale
    drawTextScaled(g, font, s, Math.round(cx - drawW / 2), y, scale, col, false)
    return drawW
  }

  // ══════════════════════════════════════════════════════════════
  // 단조 무대 — 배치 (양피지 무대 위에 모루 자리를 맞춘다)
  // ══════════════════════════════════════════════════════════════
  function stageLayout(sw, sh) {
    // 양피지 무대 — 화면 가장자리에서 한 걸음 띄운 큰 종이 한 장
    var m = clampInt(Math.min(sw, sh) * 0.045, 6, 16)
    var r = { x: m, y: m, w: sw - m * 2, h: sh - m * 2 }
    var hudH = clampInt(r.h * 0.135, 28, 38)
    var hud = { x: r.x + 5, y: r.y + 5, w: r.w - 10, h: hudH }
    var aw = clampInt(r.w * 0.34, 96, 220)
    var baseY = r.y + r.h - 42
    var iconScale = clamp(aw / 42, 2.0, 3.4)
    var anvil = {
      cx: r.x + Math.floor(r.w / 2),
      topY: baseY - 30,
      iconCy: baseY - 30 - Math.round(iconScale * 8) - 1,
      w: aw,
      baseY: baseY
    }
    var rad = clampInt(aw * 0.10, 10, 18)
    return { sw: sw, sh: sh, r: r, hud: hud, anvil: anvil, iconScale: iconScale, bg: false, rad: rad }
  }

  // 달궈진 정도 1(백황색) → 0(어두운 적색)
  function heatColor(heat) {
    var h = clamp(heat, 0, 1)
    var white = (0xFFFFF2C8 | 0)
    var orange = (0xFFFF8A2B | 0)
    var red = (0xFF6E1A0E | 0)
    if (h >= 0.5) return mixColor(orange, white, (h - 0.5) * 2)
    return mixColor(red, orange, h * 2)
  }

  // ── 무대 배경 ─────────────────────────────────────────────────
  // 모루 실루엣 (코드 그리기) — 종이 위에 그려 넣은 단조 그림
  function drawAnvil(g, cx, topY, w) {
    var iron = (0xFF4A3A2E | 0)
    var ironHi = (0xFF6B543E | 0)
    var ironDk = (0xFF33261C | 0)
    var half = Math.round(w / 2)
    // 윗판 + 뿔(왼쪽으로 뾰족하게)
    fillRect(g, cx - half, topY, w, 7, iron)
    fillRect(g, cx - half, topY, w, 2, ironHi)
    for (var i = 0; i < 5; i++) {
      fillRect(g, cx - half - 4 - i * 3, topY + 1 + i, 4 + i * 3, 2, iron)
    }
    fillRect(g, cx + half - 6, topY + 7, 6, 5, iron)
    // 허리
    var waistW = Math.round(w * 0.34)
    vgrad(g, cx - Math.round(waistW / 2), topY + 7, waistW, 12, iron, ironDk)
    fillRect(g, cx - Math.round(waistW / 2), topY + 7, 2, 12, ironHi)
    // 받침
    var baseW = Math.round(w * 0.62)
    fillRect(g, cx - Math.round(baseW / 2), topY + 19, baseW, 6, iron)
    fillRect(g, cx - Math.round(baseW / 2), topY + 19, baseW, 2, ironHi)
    fillRect(g, cx - Math.round(baseW / 2) - 3, topY + 25, baseW + 6, 5, ironDk)
    // 황동 못
    fillRect(g, cx - Math.round(baseW / 2) + 4, topY + 21, 2, 2, T.brass)
    fillRect(g, cx + Math.round(baseW / 2) - 6, topY + 21, 2, 2, T.brass)
  }

  function drawStageBackdrop(g, L, t) {
    var r = L.r
    // 큰 양피지 한 장
    vgrad(g, r.x, r.y, r.w, r.h, T.paperHi, T.paper2)
    paperSpeckle(g, r.x, r.y, r.w, r.h, 17.3, 170, 30)
    // 화로 자리 — 따뜻하게 물든 안쪽 그림판
    var fy = L.anvil.topY + 30
    var inner = { x: r.x + 10, y: L.hud.y + L.hud.h + 6, w: r.w - 20, h: fy + 8 - (L.hud.y + L.hud.h + 6) }
    if (inner.h > 20) {
      vgrad(g, inner.x, inner.y, inner.w, inner.h, (0xFFF6E3BC | 0), (0xFFE8CD9C | 0))
      paperSpeckle(g, inner.x, inner.y, inner.w, inner.h, 41.7, 70, 34)
      box(g, inner.x, inner.y, inner.w, inner.h, T.paperEdge)
      // 모루 아래 따뜻한 빛 웅덩이
      for (var i = 0; i < 12; i++) {
        var p = i / 11
        var halfW = Math.round(r.w * (0.30 - p * 0.18))
        var yy = fy - Math.round((11 - i) * r.h * 0.010)
        fillRect(g, L.anvil.cx - halfW, yy, halfW * 2, Math.round(r.h * 0.012) + 1, argb(10 + Math.round(26 * p * p), 0xD96C2C))
      }
    }
    drawAnvil(g, L.anvil.cx, L.anvil.topY, L.anvil.w)
    drawStageEmbers(g, L, t)
    // 황동 창틀 + 모서리 장식
    box(g, r.x, r.y, r.w, r.h, T.brassDeep)
    box(g, r.x + 1, r.y + 1, r.w - 2, r.h - 2, T.brass)
    box(g, r.x + 3, r.y + 3, r.w - 6, r.h - 6, T.paperEdge)
    cornerOrn(g, r.x + 6, r.y + 6, r.w - 12, r.h - 12, T.brassMid, 14)
  }

  // 화로에서 떠오르는 불티
  function drawStageEmbers(g, L, t) {
    var cx = L.anvil.cx
    var fy = L.anvil.iconCy + L.iconScale * 10
    for (var k = 0; k < 18; k++) {
      var ph = hash01(k * 13 + 5)
      var life = 1 - ((t * 0.00030 + ph) % 1)
      var sx = cx + (hash01(k * 7 + 3) - 0.5) * L.r.w * 0.7
      var sy = fy - life * L.sh * 0.55
      var al2 = Math.round(150 * life * life)
      if (al2 < 8) continue
      dotStar(g, L.r, Math.round(sx), Math.round(sy), life > 0.78 ? 2 : 1, argb(al2, k % 3 === 0 ? 0xFFD98A : 0xFF7A45))
    }
  }

  // 코어에서 올라오는 빛 (아이템 뒤)
  function drawStageCoreGlow(g, L, t, heat) {
    var a = L.anvil
    var cx = a.cx
    var cy = a.iconCy
    var pulse = 0.72 + 0.28 * Math.sin(t * 0.005)
    for (var i = 6; i >= 1; i--) {
      fillCircleClip(g, L.r, cx, cy + 4, i * 9 + 6, argb(Math.round(13 * heat * pulse), 0xE8A84A))
    }
    // 장비가 앉은 자리의 앞쪽 반원 (모루를 가로지르지 않게)
    var ringW = Math.round(L.iconScale * 9)
    var ringY = a.topY + 1
    var ringH = Math.max(3, Math.round(ringW * 0.30))
    for (var dx = -ringW; dx <= ringW; dx++) {
      var kk = 1 - (dx * dx) / (ringW * ringW)
      if (kk <= 0) continue
      var yy = ringY + Math.round(Math.sqrt(kk) * ringH)
      fillRect(g, cx + dx, yy, 1, 1, argb(Math.round(150 * heat), 0xFFB060))
      fillRect(g, cx + dx, yy + 1, 1, 1, argb(Math.round(80 * heat), 0xFFF0C0))
    }
  }

  function drawStageItem(g, L, sg, t) {
    var a = L.anvil
    var scale = L.iconScale
    var el = sg.last ? (t - sg.last.t) : 99999
    var bump = 0
    if (sg.last && sg.last.grade === 'hit' && el >= 0 && el < 240) {
      bump = -Math.round(Math.sin((el / 240) * Math.PI) * 5)
    }
    var cx = a.cx
    var cy = a.iconCy + bump
    var half = Math.round(scale * 8)
    var heat = 0.4 + 0.25 * Math.sin(t * 0.005)
    if (sg.phase === 'result') heat = sg.outcome === 'destroy' ? 0.15 : 0.5
    for (var i = 3; i >= 1; i--) {
      fillCircleClip(g, L.r, cx, cy, half + i * 5, argb(Math.round(10 * heat), 0xFF7A45))
    }
    // 모루 위 그림자
    fillRect(g, cx - half, a.topY - 4, half * 2, 2, (0x77000000 | 0))
    if (sg.outcome === 'destroy' && sg.phase === 'result') return
    drawItemScaled(g, sg.item && sg.item.itemId ? sg.item.itemId : 'minecraft:anvil', cx, cy, scale)
  }

  // ── 목표 원 + 줄어드는 원(타이밍 링) ───────────────────────────
  function drawStageTarget(g, font, L, sg, t) {
    var tg = sg.target
    if (!tg) return
    var p = clamp((t - tg.t0) / tg.window, 0, 1)
    var zone = mgZoneOf(p)
    var inZone = zone === 0
    var cx = tg.x
    var cy = tg.y
    var rad = Math.max(5, Math.round(tg.r))
    var ringR = Math.round(mgRingR(tg, p))
    var pulse = 0.7 + 0.3 * Math.sin(t * 0.028)

    var hotRGB = 0xD96C2C
    var zRGB = 0x2E7D4F
    var edge = inZone ? zRGB : hotRGB
    var edgeA = inZone ? Math.round(200 + 55 * pulse) : 225

    var glowN = inZone ? 3 : 2
    for (var i = 0; i < glowN; i++) {
      var gx = rad + 3 + i * 3
      var ga = inZone ? Math.round((70 - i * 18) * pulse) : 26
      if (ga > 2) ringCircle(g, cx, cy, gx, argb(ga, edge), 1)
    }

    ringCircle(g, cx, cy, rad + 2, argb(120, 0x000000), 1)
    fillCircle(g, cx, cy, rad, argb(inZone ? 78 : 60, inZone ? zRGB : hotRGB))
    ringCircle(g, cx, cy, rad, argb(edgeA, edge), 2)
    ringCircle(g, cx, cy, Math.max(2, rad - 3), argb(inZone ? Math.round(150 * pulse) : 110, inZone ? 0x1F6B45 : hotRGB), 1)
    fillRect(g, cx - rad - 4, cy, 4, 1, argb(170, edge))
    fillRect(g, cx + rad + 1, cy, 4, 1, argb(170, edge))
    fillRect(g, cx, cy - rad - 4, 1, 4, argb(170, edge))
    fillRect(g, cx, cy + rad + 1, 1, 4, argb(170, edge))

    if (ringR > 0) {
      var thick = inZone ? 3 : 2
      var ringA = inZone ? 255 : Math.round(185 + 55 * (1 - p))
      var rcol = inZone ? 0x1F6B45 : (ringR <= rad * 1.9 ? 0xB5730A : 0xC98A3A)
      ringCircle(g, cx, cy, ringR + 1, argb(120, 0x000000), 1)
      ringCircle(g, cx, cy, ringR + 3, argb(inZone ? 95 : 42, rcol), 1)
      ringCircle(g, cx, cy, ringR + 5, argb(inZone ? 52 : 24, rcol), 1)
      ringCircle(g, cx, cy, ringR, argb(ringA, rcol), thick)
      fillCircle(g, cx, cy, Math.max(1, Math.round(rad * 0.16)), argb(inZone ? 235 : 170, inZone ? 0x1F6B45 : 0xB5730A))
    }

    // 타이밍 게이지 — 초록 칸 = 판정 구간, 흰 선 = 지금 위치
    var gw = Math.max(40, rad * 2 + 18)
    var gLeft = cx - Math.round(gw / 2)
    var gy = cy + rad + 9
    var limY = L.r.y + L.r.h - 30
    if (gy > limY) gy = limY
    var z0 = 1 - MG.ZONE_OUT / MG.RING_START
    var z1 = 1 - MG.ZONE_IN / MG.RING_START
    fillRect(g, gLeft - 1, gy - 1, gw + 2, 6, T.brassDk)
    fillRect(g, gLeft, gy, gw, 4, T.paperDk)
    fillRect(g, gLeft + gw * z0, gy, Math.max(1, gw * (z1 - z0)), 4, (0xFF2E7D4F | 0))
    var markX = gLeft + Math.round(gw * clamp(p, 0, 1))
    fillRect(g, markX - 1, gy - 2, 3, 8, inZone ? (0xFF1F6B45 | 0) : T.ink)
  }

  // ── 타격감 — 흰 충격파 + 모루 위로 튀는 불꽃 ────────────────────
  function drawStageStrike(g, L, sg, t) {
    var last = sg.last
    if (!last) return
    var el = t - last.t
    if (el < 0) return
    var cx = last.x
    var cy = last.y

    if (last.grade !== 'hit') {
      if (el >= 520) return
      var mp = el / 520
      ringCircle(g, cx, cy, Math.round(10 + mp * 26), argb(Math.round(120 * (1 - mp)), 0x9AA2AF), 2)
      for (var k = 0; k < 6; k++) {
        var a2 = hash01(k * 5 + 2) * 6.2832
        var d2 = 6 + mp * 20
        dotStar(g, L.r, Math.round(cx + Math.cos(a2) * d2), Math.round(cy + Math.sin(a2) * d2), 1, argb(Math.round(140 * (1 - mp)), 0xE05A4A))
      }
      return
    }
    if (el >= 620) return

    if (el < 200) {
      var fp = 1 - el / 200
      var fr = Math.round(8 + (1 - fp) * 30)
      ringCircle(g, cx, cy, fr, argb(Math.round(210 * fp), 0xFFFFFF), 2)
      ringCircle(g, cx, cy, Math.round(fr * 0.55), argb(Math.round(140 * fp), 0xFFF2C8), 1)
      fillCircle(g, cx, cy, Math.round(5 + 4 * fp), argb(Math.round(120 * fp), 0xFFFFFF))
    }

    var n = 28
    for (var i = 0; i < n; i++) {
      var ang = (-Math.PI / 2) + (hash01(i * 7 + 3) - 0.5) * 2.4
      var sp = 45 + hash01(i * 11 + 1) * 110
      var vx = Math.cos(ang) * sp * 0.85
      var vy = Math.sin(ang) * sp
      var tt = el / 1000
      var px = cx + vx * tt
      var py = cy + vy * tt + 135 * tt * tt
      var fade = Math.pow(Math.max(0, 1 - el / 900), 1.1)
      var al = Math.round(250 * fade)
      if (al < 8) continue
      var sz = el < 420 ? 2 : 1
      dotStar(g, L.r, Math.round(px), Math.round(py), sz + 1, argb(Math.round(al * 0.28), 0xFF7A2E))
      dotStar(g, L.r, Math.round(px), Math.round(py), sz, argb(al, i % 3 === 0 ? 0xFFF6C85A : 0xFFB25A))
    }
    if (el >= 180 && el < 460) {
      var sp2 = (el - 180) / 280
      ringCircle(g, cx, cy, Math.round(14 + sp2 * 34), argb(Math.round(70 * (1 - sp2)), 0xFFD9A0), 1)
    }
  }

  function drawStageGrade(g, font, L, sg, t) {
    var last = sg.last
    if (!last) return
    var el = t - last.t
    if (el < 0 || el >= STAGE.POPUP_MS) return
    var p = el / STAGE.POPUP_MS
    var rise = Math.round(12 * p)
    var alpha = Math.round(255 * (1 - p * 0.85))
    var label = ''
    var sub = ''
    var rgb = 0x1F6B45
    if (last.grade === 'hit') { label = '성공!'; sub = '+1%p'; rgb = 0x1F6B45 }
    else if (last.reason === 'early') { label = '실패!'; sub = '조금 빠름'; rgb = 0xB5730A }
    else if (last.reason === 'late') { label = '실패!'; sub = '조금 느림'; rgb = 0xA64B12 }
    else if (last.reason === 'passed') { label = '실패!'; sub = ''; rgb = 0x7C6140 }
    else { label = '실패!'; sub = '원 밖'; rgb = 0xB03A32 }
    var x = clampInt(last.x, L.r.x + 30, L.r.x + L.r.w - 30)
    var y = clampInt(last.y - 20 - rise, L.r.y + 16, L.r.y + L.r.h - 30)
    var sc = 1.5 + 0.3 * (1 - p)
    var tw = strW(font, label) * sc
    drawTextScaled(g, font, label, Math.round(x - tw / 2), y, sc, argb(alpha, rgb), false)
    drawCenterStr(g, font, sub, x, y + Math.round(13 * sc), argb(alpha, rgb), false)
  }

  function stageGradeLine(sg) {
    var parts = []
    var arr = sg.grades || []
    for (var i = 0; i < arr.length; i++) parts.push(arr[i] === 'hit' ? '성공' : '실패')
    var line = parts.join(' · ')
    if (line) line += '  →  +' + (sg.bonus || 0) + '%p'
    return line || ('+' + (sg.bonus || 0) + '%p')
  }

  // ── 상단 HUD ─────────────────────────────────────────────────
  function drawStageHud(g, font, L, state, t) {
    var sg = state.stage
    if (!sg) return
    var h = L.hud
    paperPanel(g, h.x, h.y, h.w, h.h, T.paperHi, T.paper)
    fillRect(g, h.x + 2, h.y + h.h - 3, h.w - 4, 1, T.brass)

    var item = sg.item
    var enh = sg.animFrom || 0
    var nm = item ? itemName(item.itemId) : '장비'
    drawStr(g, font, fitText(font, nm, Math.floor(h.w * 0.34)), h.x + 7, h.y + 5, inkEnhColor(enh), false)
    var step = '+' + enh + ' → +' + Math.min(F.MAX_ENH, enh + 1)
    drawStr(g, font, step, h.x + 7, h.y + 15, T.inkGold, false)

    var rounds = F.MG_ROUNDS || 5
    var pw = 13
    var gap = 3
    var totalW = rounds * pw + (rounds - 1) * gap
    var px0 = h.x + Math.round(h.w / 2) - Math.round(totalW / 2)
    var py = h.y + 5
    for (var i = 0; i < rounds; i++) {
      var bx = px0 + i * (pw + gap)
      var done = i < sg.round
      var grade = done ? sg.grades[i] : ''
      var cur = !done && sg.phase !== 'result' && i === sg.round
      var top = done ? (grade === 'hit' ? (0xFFF0CD78 | 0) : (0xFFD8C29A | 0)) : T.paper
      var bot = done ? (grade === 'hit' ? (0xFFDEB660 | 0) : (0xFFC4AC7E | 0)) : T.paperDk
      bevelBox(g, bx, py, pw, 8, top, bot, done && grade === 'hit' ? T.inkGold : T.brassDk)
      if (done && grade !== 'hit') {
        thickLine(g, bx + 3, py + 2, bx + pw - 4, py + 6, T.red, 1.2)
        thickLine(g, bx + pw - 4, py + 2, bx + 3, py + 6, T.red, 1.2)
      }
      if (cur) {
        var pa = 0.5 + 0.5 * Math.sin(t * 0.01)
        box(g, bx - 1, py - 1, pw + 2, 10, argb(110 + Math.round(110 * pa), 0xB5730A))
      }
    }
    drawCenterStr(g, font, sg.round + ' / ' + rounds, h.x + Math.floor(h.w / 2), py + 10, sg.round > 0 ? T.inkGold : T.txtDim, false)

    var bonusTxt = '보너스 +' + (sg.bonus || 0) + '%p'
    drawRightStr(g, font, bonusTxt, h.x + h.w - 7, h.y + 5, sg.bonus > 0 ? T.inkGold : T.txtDim, false)
    var oc = null
    try { oc = S.odds(enh, state.protectOn, state.luckOn, state.downProtectOn, sg.bonus) } catch (e) { oc = null }
    if (oc) {
      var succTxt = '성공 ' + oc.succ + '%'
      drawRightStr(g, font, succTxt, h.x + h.w - 7, h.y + 15, T.green, false)
    }
    var hint = sg.phase === 'result' ? 'ESC — 돌아가기' : 'ESC — 취소 (재료 미소모)'
    drawStr(g, font, fitText(font, hint, Math.floor(L.r.w * 0.5)), L.r.x + 8, L.r.y + L.r.h - 12, T.txtDim, false)
  }

  // ── 결과 팡! ─────────────────────────────────────────────────
  function drawStageResult(g, font, L, state, t) {
    var sg = state.stage
    if (!sg) return
    var el = t - sg.t0
    var out = sg.outcome || 'keep'
    var theme = resultTheme(out)
    var p = clamp(el / 1500, 0, 1)
    var cx = L.anvil.cx
    var cy = L.anvil.iconCy

    if (el < 300) {
      var fa = Math.round(150 * (1 - el / 300))
      fillRect(g, L.r.x + 3, L.r.y + 3, L.r.w - 6, L.r.h - 6, argb(fa, theme.flash))
    }

    var n = out === 'success' ? 26 : (out === 'down' ? 14 : (out === 'destroy' ? 20 : 10))
    for (var i = 0; i < n; i++) {
      var ang = (i / n) * 6.2832 + hash01(i * 11 + 5) * 0.6
      var sp = 30 + hash01(i * 17 + 2) * 84
      var dd = sp * Math.min(1, p * 1.2)
      var px = cx + Math.cos(ang) * dd
      var py = cy + Math.sin(ang) * dd * 0.8
      if (out === 'destroy') py += 26 * p * p
      var fade = Math.max(0, 1 - Math.max(0, p - 0.3) / 0.7)
      var al = Math.round(235 * fade)
      if (al < 8) continue
      dotStar(g, L.r, Math.round(px), Math.round(py), p < 0.45 ? 2 : 1, argb(al, i % 4 === 0 ? theme.spark2 : theme.spark1))
    }

    if (out === 'destroy') {
      for (var k = 0; k < 12; k++) {
        var ang2 = hash01(k * 9 + 4) * 6.2832
        var d2 = (10 + hash01(k * 5 + 1) * 30) * Math.min(1, p * 1.4)
        var fx = cx + Math.cos(ang2) * d2
        var fy = cy + Math.sin(ang2) * d2 * 0.8 + 22 * p * p
        var fs = (k % 3 === 0) ? 4 : 3
        var al2 = Math.round(240 * Math.max(0, 1 - p * 0.8))
        fillClip(g, L.r, Math.round(fx), Math.round(fy), fs, fs, argb(al2, 0xB9C6D6))
      }
    }

    var bw = Math.min(L.r.w - 30, 330)
    var bh = 34
    var bx = cx - Math.floor(bw / 2)
    var by = L.hud.y + L.hud.h + Math.round(Math.max(6, L.anvil.topY - L.hud.y - L.hud.h) * 0.20)
    var shake = 0
    if ((out === 'down' || out === 'destroy') && el < 420) {
      shake = Math.round(Math.sin(el * 0.11) * (out === 'destroy' ? 4 : 3) * (1 - el / 420))
    }
    fillRect(g, bx + shake + 2, by + 3, bw, bh, (0x44000000 | 0))
    bevelBox(g, bx + shake, by, bw, bh, theme.plateTop, theme.plateBot, theme.line)
    fillRect(g, bx + shake + 2, by + 1, bw - 4, 1, argb(70, 0xFFFFFF))
    bannerText(g, font, sg.banner, cx + shake, by + 9, bw - 18, theme.text)
    if (sg.sub) drawCenterStr(g, font, fitText(font, sg.sub, bw - 14), cx + shake, by + bh + 5, theme.sub, false)

    var line = stageGradeLine(sg)
    drawCenterStr(g, font, fitText(font, line, L.r.w - 40), cx, by + bh + 16, T.txtDim, false)
  }

  // ══════════════════════════════════════════════════════════════
  // 스테이지 한 프레임
  // ══════════════════════════════════════════════════════════════
  function drawStage(g, font, sw, sh, state, t, mx, my, out) {
    var L = stageLayout(sw, sh)
    var sg = state.stage
    if (!sg) return
    // 무대 바깥은 원래 마크 화면이 어두운 틴트 너머로 보이게 둔다
    g.fill(0, 0, sw, sh, (0x88000000 | 0))
    drawStageBackdrop(g, L, t)

    var heat = 0.75
    if (sg.target) heat = 1 - clamp((t - sg.target.t0) / sg.target.window, 0, 1) * 0.75
    if (sg.phase === 'result') heat = sg.outcome === 'destroy' ? 0.15 : 0.9

    var shakeX = 0
    var shakeY = 0
    if (sg.shakeT && t - sg.shakeT < STAGE.SHAKE_MS) {
      var k = 1 - (t - sg.shakeT) / STAGE.SHAKE_MS
      shakeX = Math.round(Math.sin((t - sg.shakeT) * 0.09) * 4 * k)
      shakeY = Math.round(Math.cos((t - sg.shakeT) * 0.13) * 3 * k)
    }
    var shook = false
    if (shakeX !== 0 || shakeY !== 0) {
      try { g.pose().pushPose(); g.pose().translate(shakeX, shakeY, 0); shook = true } catch (e) { shook = false }
    }

    drawStageCoreGlow(g, L, t, heat)
    drawStageItem(g, L, sg, t)
    if (sg.phase === 'aim' && sg.target) drawStageTarget(g, font, L, sg, t)
    drawStageStrike(g, L, sg, t)
    drawStageGrade(g, font, L, sg, t)

    if (shook) { try { g.pose().popPose() } catch (e2) {} }

    drawStageHud(g, font, L, state, t)

    var hint = ''
    var hintCol = T.txt
    if (sg.phase === 'intro') hint = '장비를 모루 위에 올린다...'
    else if (sg.phase === 'aim') {
      var hp = sg.target ? (t - sg.target.t0) / sg.target.window : 0
      hint = '줄어드는 원이 목표 원에 닿는 순간, 원 안을 클릭!'
      hintCol = (sg.target && mgZoneOf(hp) === 0) ? T.green : T.inkGold
    } else if (sg.phase === 'settle') hint = '모루가 빛난다...'
    if (hint) {
      var hw = strW(font, hint)
      var hx = Math.round(L.anvil.cx - hw / 2)
      var hy = L.r.y + L.r.h - 26
      paperPanel(g, hx - 6, hy - 3, hw + 12, 14, T.paperHi, T.paper)
      drawStr(g, font, hint, hx, hy, hintCol, false)
    }

    if (sg.phase === 'result') {
      drawStageResult(g, font, L, state, t)
      var el = t - sg.t0
      var ready = el >= STAGE.CONFIRM_MS
      var bw = 92
      var bh = 18
      var bx = L.r.x + L.r.w - bw - 10
      var by = L.r.y + L.r.h - bh - 8
      var hov = hit(mx, my, bx, by, bw, bh)
      drawBrassButton(g, font, bx, by, bw, bh, '확인', 'gold', ready, ready && hov)
      if (el >= STAGE.CLICK_RETURN_MS) {
        var ct = '스테이지 클릭'
        drawStr(g, font, ct, bx - 6 - strW(font, ct), by + 5, T.txtDim, false)
      }
      if (out) out.push({ x: bx, y: by, w: bw, h: bh, action: 'confirm' })
    }
  }

  // ══════════════════════════════════════════════════════════════
  // 레이아웃 — 상단 명판 · 탭 3종 · 좌 장비 목록 · 중앙 장비 그림판 · 우 정보 · 하단 콘솔
  // ══════════════════════════════════════════════════════════════
  function layoutOf(sw, sh) {
    // 창 바깥 가장자리로는 마크 화면이 비쳐 보이게 — 배경 그림은 깔지 않고 어두운 틴트만 준다
    var W = Math.min(478, Math.max(400, sw - 20))
    var H = Math.min(268, Math.max(226, sh - 14))
    var x = Math.floor((sw - W) / 2)
    var y = Math.floor((sh - H) / 2)
    var inner = 5
    var titleH = 26
    var tabY = y + 29
    var tabH = 18
    var consoleH = clampInt(H * 0.226, 52, 62)
    var consoleY = y + H - inner - consoleH
    var bodyY = tabY + tabH + 3
    var bodyH = consoleY - 3 - bodyY
    var availW = W - inner * 2
    var leftW = clampInt(availW * 0.252, 100, 126)
    var rightW = clampInt(availW * 0.196, 82, 100)
    var gap = 6
    var heroW = availW - leftW - rightW - gap * 2
    var tabW = Math.min(84, Math.floor((W - 170) / 3))
    var tabX = x + Math.floor((W - (tabW * 3 + 6)) / 2)
    return {
      sw: sw, sh: sh,
      x: x, y: y, w: W, h: H,
      title: { x: x + Math.floor((W - 150) / 2), y: y + 2, w: 150, h: titleH },
      tabX: tabX, tabY: tabY, tabW: tabW, tabH: tabH,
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
  // 창 크롬 — 양피지 창틀 + 제목 명판 + 탭 3종 + 자원 칩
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

  function tabInfo() {
    return [
      { id: 'enhance', label: '강화' },
      { id: 'disassemble', label: '분해' },
      { id: 'lock', label: '잠금' }
    ]
  }

  function drawTabs(g, font, L, activeId, mx, my, pushClick) {
    var tabs = tabInfo()
    var y = L.tabY
    var h = L.tabH
    for (var i = 0; i < tabs.length; i++) {
      var t = tabs[i]
      var x = L.tabX + i * (L.tabW + 3)
      var sel = activeId === t.id
      var hov = hit(mx, my, x, y, L.tabW, h)
      if (sel) {
        fillRect(g, x + 1, y + 2, L.tabW, h, (0x33000000 | 0))
        vgrad(g, x, y, L.tabW, h, (0xFFF0CD78 | 0), (0xFFDEB660 | 0))
        box(g, x, y, L.tabW, h, T.brassDk)
        box(g, x + 1, y + 1, L.tabW - 2, h - 2, T.brassHi)
        fillRect(g, x + 3, y + h - 3, L.tabW - 6, 2, T.inkGold)
      } else {
        vgrad(g, x, y + 2, L.tabW, h - 2, hov ? T.paperHi : T.paper, hov ? T.paper2 : T.paperDk)
        box(g, x, y + 2, L.tabW, h - 2, T.brassDk)
        if (hov) box(g, x + 1, y + 3, L.tabW - 2, h - 4, T.brass)
      }
      drawFitCentered(g, font, t.label, x + L.tabW / 2, y + Math.round((h - 8) / 2) - (sel ? 1 : 0), L.tabW - 10, 1.0, sel ? T.ink : T.txtDim, false)
      if (pushClick) pushClick(x, y, L.tabW, h, 'tab:' + t.id)
    }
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
  function drawGauge(g, font, cx, cy, size, pct, labelText) {
    var s = Math.round(size)
    var rad = Math.round(s / 2)
    fillCircle(g, cx, cy + 1, rad, argb(60, 0x000000))
    fillCircle(g, cx, cy, rad, T.brassMid)
    fillCircle(g, cx, cy, rad - 2, T.brass)
    fillCircle(g, cx, cy, rad - 4, T.paperHi)
    ringCircle(g, cx, cy, rad - 4, T.paperEdge, 1)
    // 눈금
    for (var i = 0; i <= 10; i++) {
      var a = (210 - 24 * i) * Math.PI / 180.0
      var r1 = rad - 6
      var r0 = rad - (i % 5 === 0 ? 11 : 9)
      thickLine(g, cx + Math.cos(a) * r0, cy - Math.sin(a) * r0,
        cx + Math.cos(a) * r1, cy - Math.sin(a) * r1, i >= 8 ? T.green : T.inkFaint, 1)
    }
    var p = clamp(pct, 0, 100) / 100
    var nr = s * 0.34
    var ang = (210 - 240 * p) * Math.PI / 180.0
    var nx = cx + Math.cos(ang) * nr * 0.92
    var ny = cy - Math.sin(ang) * nr * 0.92
    var tx = cx - Math.cos(ang) * nr * 0.28
    var ty = cy + Math.sin(ang) * nr * 0.28
    thickLine(g, tx, ty, nx, ny, T.redDk, 2.4)
    thickLine(g, tx, ty, nx, ny, T.redHi, 1.2)
    fillCircle(g, cx, cy, Math.max(2, s * 0.055), T.brassDk)
    fillCircle(g, cx, cy, Math.max(1, s * 0.03), T.brassHi)
    if (labelText) drawFitCentered(g, font, labelText, cx, cy + Math.round(s * 0.15), s * 0.62, 1.15, T.ink, false)
  }

  // 확률 타일 (성공/유지/하락/파괴)
  // 확률 타일 (성공/유지/하락/파괴) — 종이에 물든 잉크 색
  function drawOddsTile(g, font, x, y, w, h, label, value, rgb, mark, dim) {
    var top = mixColor(T.paperHi, rgb, dim ? 0.05 : 0.16)
    var bot = mixColor(T.paper2, rgb, dim ? 0.03 : 0.10)
    vgrad(g, x, y, w, h, top, bot)
    box(g, x, y, w, h, dim ? T.paperEdge : argb(210, rgb & 0xFFFFFF))
    fillRect(g, x + 1, y + 1, w - 2, 1, argb(90, 0xFFFFFF))
    drawFitCentered(g, font, label, x + w / 2, y + 3, w - 6, 0.9, dim ? T.txtFaint : T.txtDim, false)
    drawFitCentered(g, font, value + '%', x + w / 2, y + 12, w - 4, 1.2, dim ? T.txtFaint : rgb, false)
    var my = y + h - 8
    var mx0 = x + Math.round(w / 2)
    var mc = dim ? argb(110, rgb & 0xFFFFFF) : rgb
    if (mark === 'up') {
      fillRect(g, mx0 - 3, my + 5, 6, 1, mc)
      fillRect(g, mx0 - 2, my + 4, 4, 1, mc)
      fillRect(g, mx0 - 1, my + 3, 2, 1, mc)
      fillRect(g, mx0, my + 2, 1, 1, mc)
    } else if (mark === 'down') {
      fillRect(g, mx0 - 3, my + 2, 6, 1, mc)
      fillRect(g, mx0 - 2, my + 3, 4, 1, mc)
      fillRect(g, mx0 - 1, my + 4, 2, 1, mc)
    } else if (mark === 'same') {
      fillRect(g, mx0 - 3, my + 3, 6, 2, mc)
    } else {
      thickLine(g, mx0 - 2, my + 2, mx0 + 2, my + 5, mc, 1.4)
      thickLine(g, mx0 + 2, my + 2, mx0 - 2, my + 5, mc, 1.4)
    }
  }

  // 촉매 스위치 — [아이콘][이름][개수] (ON/OFF 알약)
  // 촉매 스위치 — [아이콘][이름][개수] (ON/OFF 알약)
  function drawSwitchRow(g, font, x, y, w, h, itemId, label, count, on, enabled, hovered, freeMode) {
    var narrow = w < 72
    var sw = narrow ? 20 : Math.min(24, Math.round(w * 0.30))
    var sy = y + Math.round((h - 8) / 2)
    var sx = x + w - sw
    var nameX = x + 18
    if (narrow) { nameX = x + 1 } else { drawItem(g, itemId, x + 1, y + Math.round((h - 16) / 2)) }
    var nameW = w - (nameX - x) - sw - 7
    var cnt = String(count)
    var cntW = (cnt.length >= 2) ? (strW(font, cnt) + 2) : 0
    if (!freeMode && cntW > 0 && nameW > cntW) nameW -= cntW
    var shown = label
    if (strW(font, shown) > nameW) {
      var short2 = String(label).substring(0, 2)
      shown = (strW(font, short2) <= nameW) ? short2 : fitText(font, label, nameW)
    }
    drawStr(g, font, shown, nameX, y + Math.round((h - 8) / 2), freeMode ? T.inkGold : (enabled ? (on ? T.inkGold : T.txt) : T.txtFaint), false)
    if (freeMode) {
      // 관리자 무료 모드 — 개수 대신 스위치 자리에 「무료」 표
      vgrad(g, sx - 2, sy - 4, sw + 4, 13, (0xFFE4F0E2 | 0), (0xFFCBE3C8 | 0))
      box(g, sx - 2, sy - 4, sw + 4, 13, T.green)
      drawCenterStr(g, font, '무료', sx + Math.round(sw / 2), sy - 2, T.greenDk, false)
      if (hovered && enabled) box(g, x, y, w, h, argb(120, 0xB5730A))
      return
    }
    drawRightStr(g, font, cnt, sx - 2, y + Math.round((h - 8) / 2), count > 0 ? (on ? T.green : T.inkGold) : T.red, false)
    // 알약 스위치 (코드 그리기)
    var pillY = sy - 2
    vgrad(g, sx, pillY, sw, 12, on ? (0xFF7FB98A | 0) : T.paperDk, on ? (0xFF4E8A5E | 0) : (0xFFC4AC7E | 0))
    box(g, sx, pillY, sw, 12, enabled ? T.brassDk : (0xFF9A8558 | 0))
    var knobX = on ? sx + sw - 6 : sx + 6
    fillCircle(g, knobX, pillY + 6, 4, T.brassDk)
    fillCircle(g, knobX, pillY + 6, 3, enabled ? T.paperHi : (0xFFD8CBB2 | 0))
    if (!enabled) fillRect(g, sx, pillY, sw, 12, argb(70, 0xF2E3C2))
    if (hovered && enabled) box(g, x, y, w, h, argb(120, 0xB5730A))
  }

  // 대형 실행 버튼 — 양피지 판 + 황동 손잡이
  // 대형 실행 버튼 — 양피지 판 + 황동 손잡이 장식 + 글자
  function drawLever(g, font, x, y, w, h, label, enabled, hovered, tone) {
    var hot = enabled && hovered
    var c = toneOf(tone === 'danger' ? 'danger' : (tone === 'cyan' ? 'cyan' : 'gold'))
    var top = enabled ? c.top : (0xFFE0D2B4 | 0)
    var bot = enabled ? c.bot : (0xFFCDBD9E | 0)
    if (hot) { top = mixColor(c.top, T.white, 0.22); bot = mixColor(c.bot, T.white, 0.08) }
    fillRect(g, x + 1, y + 2, w, h, (0x33000000 | 0))
    vgrad(g, x, y, w, h, top, bot)
    box(g, x, y, w, h, enabled ? c.line : (0xFF9A8558 | 0))
    if (w > 8 && h > 8) box(g, x + 1, y + 1, w - 2, h - 2, argb(110, 0xFFFFFF))
    // 오른쪽 손잡이 슬롯
    var slotX = x + Math.round(w * 0.82)
    paperInset(g, slotX - 5, y + 5, 10, h - 10)
    var knobY = y + Math.round(h * (hot ? 0.62 : 0.34))
    var kr = Math.max(4, Math.round(w * 0.085))
    fillCircle(g, slotX, knobY + 1, kr + 1, argb(70, 0x000000))
    fillCircle(g, slotX, knobY, kr, enabled ? T.brass : (0xFFB7A17E | 0))
    fillCircle(g, slotX - 1, knobY - 1, Math.max(1, kr - 2), enabled ? T.brassHi : (0xFFD8CBB2 | 0))
    fillCircle(g, slotX, knobY, Math.max(1, Math.round(kr * 0.38)), T.brassDeep)
    if (enabled) thickLine(g, slotX, knobY - kr, slotX, y + 7, T.brassDk, 2)
    var innerW = Math.round(w * 0.62)
    var innerX = x + Math.round(w * 0.06)
    drawFitCentered(g, font, label, innerX + innerW / 2, y + Math.round(h * 0.34), innerW, 1.06, enabled ? c.text : (0xFF9A8558 | 0), false)
    if (tone === 'danger' && enabled) {
      drawFitCentered(g, font, '!', innerX + innerW / 2, y + Math.round(h * 0.62), innerW, 0.9, T.white, false)
    }
  }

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
        tip.push({ text: it.lock ? '잠김 — 잠금 탭에서 해제' : '클릭해서 선택', color: T.txtDim })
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
    // 양피지 그림판 + 황동 원형 장식(메달리온)
    vgrad(g, r.x, r.y, r.w, r.h, T.paperHi, (0xFFEAD9B4 | 0))
    paperSpeckle(g, r.x, r.y, r.w, r.h, 23.7, 60, 28)
    var cx = r.x + Math.round(r.w * 0.5)
    var cy = r.y + Math.round(r.h * 0.37)
    var t = nowMs()
    var medR = Math.round(Math.min(r.w, r.h) * 0.30)
    fillCircle(g, cx, cy, medR + 7, argb(26, 0xC9A24C))
    fillCircle(g, cx, cy, medR + 3, (0xFFF6EAD0 | 0))
    ringCircle(g, cx, cy, medR + 3, T.brass, 1)
    ringCircle(g, cx, cy, medR, T.paperEdge, 1)
    for (var ti = 0; ti < 12; ti++) {
      var ta = ti * Math.PI / 6
      var tx0 = cx + Math.cos(ta) * (medR + 5)
      var ty0 = cy + Math.sin(ta) * (medR + 5)
      fillRect(g, Math.round(tx0) - 1, Math.round(ty0) - 1, 2, 2, T.brassMid)
    }
    box(g, r.x, r.y, r.w, r.h, T.brassDk)
    box(g, r.x + 1, r.y + 1, r.w - 2, r.h - 2, T.paperEdge)
    cornerOrn(g, r.x + 4, r.y + 4, r.w - 8, r.h - 8, T.brassMid, 9)

    if (!item) {
      drawFitCentered(g, font, '왼쪽에서 장비를 선택하세요', cx, cy - 4, r.w - 24, 1.0, T.txtDim, false)
      drawFitCentered(g, font, '인벤토리에 있는 장비가 여기에 걸립니다', cx, cy + 7, r.w - 24, 0.86, T.txtFaint, false)
      drawHeroStrip(g, font, r, [
        { label: '강화 전', value: '-', color: T.txtFaint },
        { label: '강화 후', value: '-', color: T.txtFaint },
        { label: '마력 각인', value: '-', color: T.txtFaint }
      ])
      return
    }

    var enh = item.enh || 0
    var pulse = 0.68 + 0.32 * Math.sin(t * 0.004)
    ringCircle(g, cx, cy, medR + 9, argb(Math.round(60 * pulse), 0xB5730A), 1)
    var scale = clamp(r.h / 40, 1.9, 3.0)
    // 장비 아래 받침 그림자 + 장식선
    fillRect(g, cx - Math.round(scale * 7), cy + Math.round(scale * 8) + 1, Math.round(scale * 14), 2, argb(60, 0x6B4A1E))
    drawItemScaled(g, item.itemId, cx, cy, scale)

    // 이름 명판 (장비 이름 + 강화 단계)
    var stripH = Math.min(34, Math.round(r.h * 0.24))
    var plateW = Math.min(r.w - 36, 170)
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

    // 3칸 정보 띠 — 탭마다 내용이 다르다 (각인 표시는 정보일 뿐)
    var b = S.bonusOf(item.cat, enh, item.seals)
    var nx = Math.min(F.MAX_ENH, enh + 1)
    var cells = []
    if (state.tab === 'disassemble') {
      var sal = S.salvageList(item.itemId, enh, item.seals)
      var top0 = sal.items.length > 0 ? itemName(sal.items[0].id) : '-'
      cells.push({ label: '분해 결과', value: '재료 ' + sal.items.length + '종', color: T.txt })
      cells.push({ label: '경험치', value: '+' + sal.xp, color: T.green })
      cells.push({ label: '첫 재료', value: top0, color: T.inkGold })
    } else if (state.tab === 'lock') {
      cells.push({ label: '잠금 상태', value: item.lock ? '잠김' : '열림', color: item.lock ? T.red : T.green })
      cells.push({ label: '강화 단계', value: '+' + enh, color: inkEnhColor(enh) })
      cells.push({ label: '각인', value: (item.seals || []).length + ' / ' + F.MAX_SEALS, color: T.mint })
    } else {
      var statName = item.cat === 'weapon' ? '공격력' : (item.cat === 'armor' ? '방어력' : '채굴')
      var unit = item.cat === 'tool' ? '%' : ''
      var fromV = item.cat === 'weapon' ? b.atk : (item.cat === 'armor' ? b.armor : b.minePct)
      var toV = item.cat === 'weapon' ? nx * S.BONUS.ATK_PER : (item.cat === 'armor' ? nx * S.BONUS.ARMOR_PER : nx * S.BONUS.MINE_PER * 100)
      cells.push({ label: '강화 전', value: statName + ' +' + pct2(fromV) + unit, color: T.txt })
      cells.push({ label: '강화 후', value: '+' + pct2(toV) + unit, color: inkEnhColor(nx) })
      var sealNames = []
      for (var si = 0; si < (item.seals || []).length; si++) {
        var sd0 = S.sealById(item.seals[si])
        if (sd0) sealNames.push(sd0.short)
      }
      cells.push({ label: '마력 각인', value: sealNames.length ? sealNames.join(' · ') : '없음', color: sealNames.length ? T.mint : T.txtFaint })
    }
    drawHeroStrip(g, font, r, cells)
  }

  // ══════════════════════════════════════════════════════════════
  // 오른쪽 — 각인 정보(표시만) / 회수 목록 / 잠금
  // ══════════════════════════════════════════════════════════════
  function drawInstrument(g, font, L, state, item, mx, my, pushClick) {
    var r = L.right
    drawPanel(g, r)

    if (state.tab === 'disassemble') {
      var y0 = drawPanelHead(g, font, r, '회수 재료', '')
      if (!item) return
      var sal = S.salvageList(item.itemId, item.enh, item.seals)
      var yy = y0 + 2
      for (var i = 0; i < sal.items.length && i < 5; i++) {
        drawItem(g, sal.items[i].id, r.x + 2, yy)
        drawStr(g, font, fitText(font, itemName(sal.items[i].id), r.w - 36), r.x + 20, yy + 3, T.txt, false)
        drawRightStr(g, font, '×' + sal.items[i].n, r.x + r.w - 3, yy + 3, T.inkGold, false)
        yy += 15
      }
      yy += 2
      drawStr(g, font, '경험치 +' + sal.xp, r.x + 4, yy, T.green, false)
      yy += 11
      if (yy < r.y + r.h - 10) drawStr(g, font, '재료로 회수', r.x + 4, yy, T.txtDim, false)
      return
    }

    if (state.tab === 'lock') {
      var y1 = drawPanelHead(g, font, r, '잠금', item && item.lock ? '잠김' : '열림')
      if (!item) return
      drawStr(g, font, item.lock ? '잠겨 있음' : '열려 있음', r.x + 4, y1 + 2, item.lock ? T.red : T.green, false)
      var msg = item.lock
        ? ['이 장비는 잠김.', '강화·분해 막힘.']
        : ['잠그면 이 장비는', '강화·분해 금지.']
      for (var li = 0; li < msg.length; li++) {
        drawStr(g, font, msg[li], r.x + 4, y1 + 15 + li * 11, T.txtDim, false)
      }
      var ly = y1 + 15 + msg.length * 11 + 3
      ornRule(g, r.x + 4, ly, r.w - 8, T.paperEdge)
      ly += 5
      var lockRows = ['강화', '분해', '마력 각인']
      for (var lr = 0; lr < lockRows.length; lr++) {
        if (ly + lr * 11 > r.y + r.h - 12) break
        var blocked = item.lock
        drawStr(g, font, blocked ? '×' : '·', r.x + 5, ly + lr * 11, blocked ? T.red : T.green, false)
        drawStr(g, font, lockRows[lr] + (blocked ? ' 막힘' : ' 가능'), r.x + 14, ly + lr * 11, blocked ? T.txtDim : T.txt, false)
      }
      return
    }

    // ── 강화 탭 — 각인 정보(표시만) + 장비 효과 + 경고 ──
    var y3 = drawPanelHead(g, font, r, '각인 정보', '')
    if (!item) return
    var slotH = 18
    for (var k2 = 0; k2 < F.MAX_SEALS; k2++) {
      var sid2 = (item.seals || [])[k2] || ''
      drawSealSlot(g, font, r.x + 3, y3 + k2 * (slotH + 2), r.w - 6, slotH, S.sealById(sid2), false, mx, my)
    }
    var yy2 = y3 + F.MAX_SEALS * (slotH + 2) + 1
    ornRule(g, r.x + 4, yy2, r.w - 8, T.paperEdge)
    yy2 += 4
    drawStr(g, font, '장비 효과', r.x + 4, yy2, T.txtDim, false)
    yy2 += 10
    var eff = []
    var bb = S.bonusOf(item.cat, item.enh, item.seals)
    if (item.cat === 'weapon' && bb.atk > 0) eff.push('공격력 +' + pct2(bb.atk))
    if (item.cat === 'armor' && bb.armor > 0) eff.push('방어력 +' + pct2(bb.armor))
    if (item.cat === 'tool' && bb.minePct > 0) eff.push('채굴 +' + Math.round(bb.minePct) + '%')
    for (var s3 = 0; s3 < (item.seals || []).length; s3++) {
      var sd3 = S.sealById(item.seals[s3])
      if (sd3) eff.push(sd3.short)
    }
    if (eff.length === 0) eff.push('아직 없음')
    for (var e = 0; e < eff.length && e < 3; e++) {
      fillRect(g, r.x + 5, yy2 + 3, 2, 2, T.brassMid)
      drawStr(g, font, fitText(font, eff[e], r.w - 16), r.x + 10, yy2, T.txt, false)
      yy2 += 9
    }
    var o0 = null
    try { o0 = S.odds(item.enh, state.protectOn, state.luckOn, state.downProtectOn) } catch (e4) { o0 = null }
    var wy = r.y + r.h - 15
    var warnTxt = ''
    var warnCol = T.green
    if (item.lock) { warnTxt = '잠김 — 강화 불가'; warnCol = T.red }
    else if (o0 && o0.destroy > 0) { warnTxt = '파괴 ' + o0.destroy + '% 주의'; warnCol = T.red }
    else if (o0 && o0.down > 0) { warnTxt = '하락 ' + o0.down + '%'; warnCol = T.amber }
    else { warnTxt = '안전 구간'; warnCol = T.green }
    paperInset(g, r.x + 3, wy - 2, r.w - 6, 12)
    drawStr(g, font, fitText(font, warnTxt, r.w - 12), r.x + 5, wy + 1, warnCol, false)
  }

  // ══════════════════════════════════════════════════════════════
  // 하단 전폭 콘솔 (강화 · 분해 · 잠금)
  // ══════════════════════════════════════════════════════════════
  function consoleGeom(c) {
    var x0 = c.x + 4
    var y0 = c.y + 4
    var cw = c.w - 8
    var ch = c.h - 8
    var gw = clampInt(ch * 0.96, 42, 52)
    var levW = clampInt(cw * 0.152, 54, 74)
    var matsW = clampInt(cw * 0.198, 70, 94)
    var catW = clampInt(cw * 0.182, 58, 84)
    var tileArea = cw - gw - matsW - catW - levW - 20
    var tileW = Math.max(24, Math.floor((tileArea - 6) / 4))
    return { x0: x0, y0: y0, cw: cw, ch: ch, gw: gw, levW: levW, matsW: matsW, catW: catW, tileW: tileW }
  }

  function drawConsole(g, font, L, state, item, mx, my, pushClick) {
    var c = L.console
    drawPanel(g, c)
    var G0 = consoleGeom(c)

    if (state.tab === 'disassemble') {
      drawConsoleDisassemble(g, font, c, G0, state, item, mx, my, pushClick)
    } else if (state.tab === 'lock') {
      drawConsoleLock(g, font, c, G0, state, item, mx, my, pushClick)
    } else {
      drawConsoleEnhance(g, font, c, G0, state, item, mx, my, pushClick)
    }
  }

  function drawLeverSlot(g, font, c, G0, label, enabled, tone, mx, my, pushClick, action) {
    var lx = c.x + c.w - 4 - G0.levW
    var ly = c.y + 4
    var lh = c.h - 8
    var hov = hit(mx, my, lx, ly, G0.levW, lh)
    drawLever(g, font, lx, ly, G0.levW, lh, label, enabled, hov, tone)
    if (pushClick) pushClick(lx, ly, G0.levW, lh, enabled ? action : 'none')
    return lx
  }

  function drawConsoleEnhance(g, font, c, G0, state, item, mx, my, pushClick) {
    var enh = item ? (item.enh || 0) : 0
    var o = item ? S.odds(enh, state.protectOn, state.luckOn, state.downProtectOn) : { succ: 0, stay: 0, down: 0, destroy: 0 }
    var cost = S.costOf(enh)

    // 1) 원형 계기 — 성공 확률
    var gx = G0.x0 + Math.round(G0.gw / 2)
    var gy = G0.y0 + Math.round(G0.ch / 2)
    drawGauge(g, font, gx, gy, G0.gw, o.succ, String(o.succ) + '%')

    // 2) 4분할 타일
    var tx = G0.x0 + G0.gw + 4
    var th = G0.ch
    var tw = G0.tileW
    drawOddsTile(g, font, tx, G0.y0, tw, th, '성공', o.succ, (0xFF1F6B45 | 0), 'up', false)
    drawOddsTile(g, font, tx + tw + 2, G0.y0, tw, th, '유지', o.stay, (0xFF5F6B7A | 0), 'same', false)
    drawOddsTile(g, font, tx + (tw + 2) * 2, G0.y0, tw, th, '하락', o.down, (0xFFB5730A | 0), 'down', o.down <= 0)
    drawOddsTile(g, font, tx + (tw + 2) * 3, G0.y0, tw, th, '파괴', o.destroy, (0xFFB03A32 | 0), 'x', o.destroy <= 0)

    // 3) 재료 — 원 / 강화석
    var mx0 = tx + (tw + 2) * 4 + 4
    drawInset(g, mx0, G0.y0, G0.matsW, G0.ch)
    var adminFree = !!state.freeMode
    var haveGold = Math.floor(state.goldTotal || 0)
    var haveStone = stoneTotal(state)
    var rowY = G0.y0 + Math.round(G0.ch / 2) - 12
    drawMoneyIcon(g, mx0 + 2, rowY, 14)
    var gt = adminFree ? '무료' : (fmtMoney(haveGold) + ' / ' + fmtMoney(cost.gold))
    if (!adminFree && strW(font, gt) > G0.matsW - 18) gt = fmtMoney(cost.gold) + '원'
    drawStr(g, font, gt, mx0 + 16, rowY + 3, adminFree ? T.greenDk : (haveGold >= cost.gold ? T.green : T.red), false)
    drawItem(g, F.ITEM_STONE, mx0 + 2, rowY + 16)
    var stTxt = adminFree ? '무료' : (haveStone + ' / ' + cost.stones)
    drawStr(g, font, stTxt, mx0 + 16, rowY + 19, adminFree ? T.greenDk : (haveStone >= cost.stones ? T.green : T.red), false)

    // 4) 촉매 스위치 3종
    var cx0 = mx0 + G0.matsW + 4
    var rowH = Math.floor(G0.ch / 3)
    var downPossible = canDownRow(enh)
    var rows = [
      { id: F.ITEM_PROTECT, label: '방지석', n: state.protect, on: state.protectOn, en: true, act: 'protect' },
      { id: F.ITEM_DOWN, label: '하락권', n: state.downProtect, on: state.downProtectOn, en: downPossible, act: 'down' },
      { id: F.ITEM_LUCK, label: '보석', n: state.luck, on: state.luckOn, en: true, act: 'luck' }
    ]
    for (var i = 0; i < rows.length; i++) {
      var ry = G0.y0 + i * rowH
      var hov = hit(mx, my, cx0, ry, G0.catW, rowH)
      drawSwitchRow(g, font, cx0, ry, G0.catW, rowH, rows[i].id, rows[i].label, rows[i].n, rows[i].on, rows[i].en, hov, adminFree)
      if (pushClick) pushClick(cx0, ry, G0.catW, rowH, rows[i].en ? rows[i].act : 'none')
    }

    // 5) 레버
    var needConfirm = o.destroy > 0 && !state.protectOn
    var can = !!item && !item.lock && enh < F.MAX_ENH && !animBusy(state)
    var label = '강화하기'
    var tone = 'gold'
    if (item && enh >= F.MAX_ENH) label = '최고 단계'
    else if (state.confirm && needConfirm) { label = '정말 강화'; tone = 'danger' }
    else if (needConfirm) { label = '위험 강화'; tone = 'danger' }
    drawLeverSlot(g, font, c, G0, label, can, tone, mx, my, pushClick, 'enhance')
  }

  function drawConsoleDisassemble(g, font, c, G0, state, item, mx, my, pushClick) {
    drawStr(g, font, fitText(font, '분해하면 장비가 사라지고 강화·각인도 함께 사라집니다', G0.cw - G0.levW - 14), G0.x0 + 4, G0.y0 + 2, T.red, false)
    drawStr(g, font, '되돌릴 수 없습니다', G0.x0 + 4, G0.y0 + 12, T.txtDim, false)
    if (item) {
      var sal = S.salvageList(item.itemId, item.enh, item.seals)
      var ix = G0.x0 + 4
      var iy = G0.y0 + G0.ch - 18
      for (var i = 0; i < sal.items.length && i < 5; i++) {
        drawItem(g, sal.items[i].id, ix, iy)
        drawStr(g, font, '×' + sal.items[i].n, ix + 17, iy + 4, T.inkGold, false)
        ix += 38
      }
      drawStr(g, font, '경험치 +' + sal.xp, ix + 2, iy + 4, T.green, false)
    }
    var can = !!item && !item.lock && !animBusy(state)
    drawLeverSlot(g, font, c, G0, '분해하기', can, 'danger', mx, my, pushClick, 'disassemble')
  }

  function drawConsoleLock(g, font, c, G0, state, item, mx, my, pushClick) {
    var locked = !!(item && item.lock)
    drawStr(g, font, fitText(font, locked ? '잠금 중 — 강화·분해가 막힙니다' : '잠그면 실수로 강화·분해하지 않습니다', G0.cw - G0.levW - 14), G0.x0 + 4, G0.y0 + 6, locked ? T.red : T.txt, false)
    drawStr(g, font, '잠금 상태', G0.x0 + 4, G0.y0 + 22, T.txtDim, false)
    drawStr(g, font, locked ? '잠김' : '열림', G0.x0 + 52, G0.y0 + 22, locked ? T.red : T.green, false)
    var can = !!item && !animBusy(state)
    drawLeverSlot(g, font, c, G0, locked ? '잠금 해제' : '잠그기', can, locked ? 'cyan' : 'gold', mx, my, pushClick, locked ? 'unlock' : 'lock')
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

  function newForgeState(d) {
    return {
      mode: 'anvil',
      tab: 'enhance',
      items: S.decodeItems(nbtStr(d, 'itemsText')),
      stones: nbtNum(d, 'stones', 0),
      stoneSub: nbtNum(d, 'stoneSub', 0),
      crystals: nbtNum(d, 'crystals', 0),
      crystalSub: nbtNum(d, 'crystalSub', 0),
      protect: nbtNum(d, 'protect', 0),
      downProtect: nbtNum(d, 'downProtect', 0),
      luck: nbtNum(d, 'luck', 0),
      gold: nbtNum(d, 'gold', -1),
      goldIngots: nbtNum(d, 'goldIngots', 0),
      goldTotal: nbtNum(d, 'goldTotal', 0),
      xp: nbtNum(d, 'xp', 0),
      hasBlock: nbtBool(d, 'hasBlock'),
      // freeAdmin=1 일 때만 무료. OP 여부와 무관하게 이 값만 본다.
      freeMode: nbtBool(d, 'freeAdmin'),
      lastOutcome: nbtStr(d, 'outcome'),
      lastFrom: nbtNum(d, 'from', -1),
      lastTo: nbtNum(d, 'to', -1),
      selKey: '',
      protectOn: false,
      downProtectOn: false,
      luckOn: false,
      confirm: false,
      msg: nbtStr(d, 'msg'),
      listScroll: 0,
      animState: 'idle',
      stage: null
    }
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

  function canDownRow(level) {
    try { if (typeof S.canDown === 'function') return !!S.canDown(level) } catch (e) {}
    try { if (typeof S.downRate === 'function') return S.downRate(level) > 0 } catch (e2) {}
    return false
  }

  function animBusy(state) {
    return !!(state && state.stage)
  }


  function applyPatchNow(st, patch) {
    if (!st || !patch) return
    st.items = patch.items
    st.stones = patch.stones
    st.stoneSub = patch.stoneSub
    st.crystals = patch.crystals
    st.crystalSub = patch.crystalSub
    st.protect = patch.protect
    st.downProtect = patch.downProtect
    st.luck = patch.luck
    st.gold = patch.gold
    st.goldIngots = patch.goldIngots
    st.goldTotal = patch.goldTotal
    st.xp = patch.xp
    st.hasBlock = patch.hasBlock
    st.freeMode = !!patch.freeMode
    st.lastOutcome = clientOutcome(patch.lastOutcome)
    st.lastFrom = (patch.lastFrom === undefined || patch.lastFrom === null) ? -1 : patch.lastFrom
    st.lastTo = (patch.lastTo === undefined || patch.lastTo === null) ? -1 : patch.lastTo
    st.msg = patch.msg
    st.confirm = false
    ensureSelection(st)
    normalizeToggles(st)
  }

  // ── 재료 계산 헬퍼 (서버와 같은 규칙) ──────────────────────────
  function stoneTotal(st) {
    return Number(st.stones || 0) + Math.floor(Number(st.stoneSub || 0) / F.SUB_STONE_N)
  }


  // 강화 한 번에 모자란 것들 (없으면 빈 배열)
  function enhanceLack(st, sel) {
    var lack = []
    if (!st) return lack
    var lv = sel ? (sel.enh || 0) : 0
    var cost = S.costOf(lv)
    if (Number(st.goldTotal || 0) < cost.gold) {
      lack.push('원 ' + fmtMoney(cost.gold - Math.floor(Number(st.goldTotal || 0))) + ' 부족')
    }
    if (stoneTotal(st) < cost.stones) {
      lack.push('강화석 ' + (cost.stones - stoneTotal(st)) + '개 부족')
    }
    return lack
  }


  // 다 쓴 촉매·필요 없는 촉매 스위치는 자동으로 끈다 (관리자 무료 모드는 수량 없이도 켜 둘 수 있다)
  function normalizeToggles(st) {
    if (!st || st.freeMode) {
      if (st) {
        var selF = findItem(st, st.selKey)
        if (!canDownRow(selF ? (selF.enh || 0) : 0)) st.downProtectOn = false
      }
      return
    }
    if (Number(st.protect || 0) < 1) st.protectOn = false
    if (Number(st.downProtect || 0) < 1) st.downProtectOn = false
    if (Number(st.luck || 0) < 1) st.luckOn = false
    var sel = findItem(st, st.selKey)
    if (!canDownRow(sel ? (sel.enh || 0) : 0)) st.downProtectOn = false
  }

  // ══════════════════════════════════════════════════════════════
  // 화면 하나 — 탭 3종 (강화 · 분해 · 잠금)
  // ══════════════════════════════════════════════════════════════
  var activeForge = null

  function openForgeScreen(state, data) {
    var scr = null
    var closeSent = false
    // 창을 닫을 때 forge:close 를 딱 한 번만 보낸다.
    // (같은 강화 창을 새 화면으로 교체할 때는 openForge 가 억제 플래그를 세운다)
    function sendCloseOnce() {
      if (closeSent) return
      try { if (scr && scr.__forgeSuppressClose) return } catch (eSup) {}
      closeSent = true
      try { mc.player.sendData('forge:close', {}) } catch (eClose) {}
    }

    function doAction(st, action) {
      if (!action || action === 'none') return
      if (action === 'refresh') {
        if (animBusy(st)) return
        try { mc.player.sendData('forge:refresh', { mode: 'anvil' }) } catch (eR) {}
        return
      }
      if (action.indexOf('tab:') === 0) {
        if (animBusy(st)) return
        var tabId = action.substring(4)
        if (tabId !== 'enhance' && tabId !== 'disassemble' && tabId !== 'lock') return
        st.tab = tabId
        st.msg = ''
        st.confirm = false
        return
      }
      if (action.indexOf('sel:') === 0) {
        if (animBusy(st)) return
        st.selKey = action.substring(4)
        st.msg = ''
        st.confirm = false
        return
      }
      if (action === 'protect') {
        if (animBusy(st)) return
        if (!st.freeMode && st.protect < 1) { st.msg = '파괴 방지석이 없습니다.'; return }
        st.protectOn = !st.protectOn
        st.confirm = false
        st.msg = st.protectOn ? ('파괴 방지석 사용 — 파괴 0% (남은 ' + st.protect + '개)') : '파괴 방지석을 껐습니다.'
        return
      }
      if (action === 'luck') {
        if (animBusy(st)) return
        if (!st.freeMode && st.luck < 1) { st.msg = '성공률 보석이 없습니다.'; return }
        st.luckOn = !st.luckOn
        st.confirm = false
        st.msg = st.luckOn ? ('성공률 보석 사용 — 성공 +' + F.LUCK_BONUS + '%p (남은 ' + st.luck + '개)') : '성공률 보석을 껐습니다.'
        return
      }
      if (action === 'down') {
        if (animBusy(st)) return
        var selD = findItem(st, st.selKey)
        if (!canDownRow(selD ? (selD.enh || 0) : 0)) {
          st.msg = '이 단계(+0~+4)는 하락이 없어 하락 방지권이 필요 없습니다.'
          return
        }
        if (!st.freeMode && st.downProtect < 1) { st.msg = '하락 방지권이 없습니다.'; return }
        st.downProtectOn = !st.downProtectOn
        st.confirm = false
        st.msg = st.downProtectOn ? ('하락 방지권 사용 — 하락 0% (남은 ' + st.downProtect + '개)') : '하락 방지권을 껐습니다.'
        return
      }
      var sel = findItem(st, st.selKey)
      if (action === 'enhance') {
        if (!sel || animBusy(st)) return
        if (sel.lock) { st.msg = '잠긴 장비입니다. 잠금 탭에서 먼저 풀어 주세요.'; return }
        if ((sel.enh || 0) >= F.MAX_ENH) { st.msg = '이미 최고 단계입니다.'; return }
        // v13: 재료·골드가 모자라면 단조 스테이지로 넘어가지 않는다 (관리자 무료 모드는 통과)
        normalizeToggles(st)
        if (!st.freeMode) {
          var lack = enhanceLack(st, sel)
          if (lack.length > 0) {
            st.confirm = false
            st.msg = '재료가 부족합니다 — ' + lack.join(' · ')
            return
          }
          if (st.protectOn && Number(st.protect || 0) < 1) { st.msg = '파괴 방지석이 없습니다.'; return }
          if (st.luckOn && Number(st.luck || 0) < 1) { st.msg = '성공률 보석이 없습니다.'; return }
          if (st.downProtectOn && Number(st.downProtect || 0) < 1) { st.msg = '하락 방지권이 없습니다.'; return }
        }
        var o = S.odds(sel.enh, st.protectOn, st.luckOn, st.downProtectOn)
        if (o.destroy > 0 && !st.protectOn && !st.confirm) {
          st.confirm = true
          st.msg = '파괴 ' + o.destroy + '% — 한 번 더 누르면 강화합니다.'
          return
        }
        st.confirm = false
        stageEnter(st, sel, nowMs())
        return
      }
      if (action === 'disassemble') {
        if (!sel || animBusy(st)) return
        if (sel.lock) { st.msg = '잠긴 장비입니다. 잠금 탭에서 먼저 풀어 주세요.'; return }
        try { mc.player.sendData('forge:disassemble', { key: sel.key, item: sel.itemId }) } catch (e2) {}
        return
      }
      if (action === 'lock' || action === 'unlock') {
        if (!sel || animBusy(st)) return
        try { mc.player.sendData('forge:lock', { key: sel.key, item: sel.itemId, lock: action === 'lock' ? 1 : 0 }) } catch (e3) {}
        return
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

        // ── 단조 무대 ──
        var SL = null
        if (st.stage) {
          SL = stageLayout(this.width, this.height)
          tickStage(st, now, SL)
          if (!st.stage) SL = null
        }
        if (st.stage && SL) {
          drawStage(g, font, this.width, this.height, st, now, mx, my, clicks)
          this.__clicks = clicks
          return
        }

        var L = layoutOf(this.width, this.height)
        drawBackdrop(g, this.width, this.height, L)
        drawWindowBase(g, L)
        drawTitlePlate(g, font, L, '장비 강화')
        drawTabs(g, font, L, st.tab, mx, my, function (x, y, w, h, action) {
          clicks.push({ x: x, y: y, w: w, h: h, action: action })
        })

        // 자원 칩 + 닫기
        var chipY = L.title.y + 4
        var closeX = L.x + L.w - 21
        var closeY = chipY
        var right = closeX - 4
        var moneyTxt = fmtMoney(st.goldTotal) + '원'
        if (strW(font, moneyTxt) > 74) moneyTxt = fmtMoney(Math.round(st.goldTotal / 10000)) + '만원'
        var w1 = strW(font, moneyTxt) + 21
        var stoneTxt = String(st.stones + Math.floor(st.stoneSub / F.SUB_STONE_N))
        var w2 = strW(font, stoneTxt) + 21
        drawChip(g, font, right - w1, chipY, null, moneyTxt, T.ink, true)
        drawChip(g, font, right - w1 - 3 - w2, chipY, F.ITEM_STONE, stoneTxt, T.ink)
        drawAdminBadge(g, font, L, st, now)
        var closeHov = hit(mx, my, closeX, closeY, 16, 16)
        drawClose(g, font, closeX, closeY, closeHov)
        clicks.push({ x: closeX, y: closeY, w: 16, h: 16, action: 'close' })
        // 새로고침 — 탭 줄 오른쪽 빈자리
        var refX = L.x + L.w - 5 - 54
        var refHov = hit(mx, my, refX, L.tabY, 54, L.tabH)
        drawRefreshBtn(g, font, refX, L.tabY, refHov)
        clicks.push({ x: refX, y: L.tabY, w: 54, h: L.tabH, action: 'refresh' })

        ensureSelection(st)
        var sel = findItem(st, st.selKey)

        var res = drawDex(g, font, L, st, sel, mx, my, function (x, y, w, h, action) {
          clicks.push({ x: x, y: y, w: w, h: h, action: action })
        })
        st.listScroll = clampInt(st.listScroll, 0, res.maxScroll)
        if (res.tip) hoverTip = res.tip

        drawHero(g, font, L, st, sel, mx, my, function (x, y, w, h, action) {
          clicks.push({ x: x, y: y, w: w, h: h, action: action })
        })

        drawInstrument(g, font, L, st, sel, mx, my, function (x, y, w, h, action) {
          clicks.push({ x: x, y: y, w: w, h: h, action: action })
        })

        drawConsole(g, font, L, st, sel, mx, my, function (x, y, w, h, action) {
          clicks.push({ x: x, y: y, w: w, h: h, action: action })
        })

        drawStatus(g, font, L, st.msg)
        if (hoverTip) drawTooltip(g, font, mx, my, this.width, this.height, hoverTip)

        this.__clicks = clicks
      },

      mouseClicked(mx, my, button) {
        if (button === 0 && state.stage) {
          return stageMouse(state, mx, my, nowMs(), stageLayout(this.width, this.height))
        }
        if (button === 0 && this.__clicks) {
          for (var i = this.__clicks.length - 1; i >= 0; i--) {
            var a = this.__clicks[i]
            if (hit(mx, my, a.x, a.y, a.w, a.h)) {
              var act = a.action
              if (act === 'close') { sendCloseOnce(); mc.setScreen(null); return true }
              if (act) doAction(state, act)
              return true
            }
          }
        }
        return this.super$mouseClicked(mx, my, button)
      },

      mouseScrolled(mx, my, sx, sy) {
        if (state.stage) return true
        var L = layoutOf(this.width, this.height)
        if (hit(mx, my, L.left.x, L.left.y, L.left.w, L.left.h)) {
          state.listScroll = Math.max(0, state.listScroll + (sy < 0 ? 1 : -1))
          return true
        }
        return false
      },

      keyPressed(keyCode, scanCode, modifiers) {
        if (keyCode === 256) {
          if (state.stage) { stageEsc(state); return true }
          sendCloseOnce()
          mc.setScreen(null)
          return true
        }
        if (keyCode === 82 && !state.stage) { doAction(state, 'refresh'); return true }
        return this.super$keyPressed(keyCode, scanCode, modifiers)
      },

      removed() {
        // 다른 화면(각인창 등)으로 교체되거나 강제로 닫혀도 서버에 알린다
        sendCloseOnce()
      },

      isPauseScreen() { return false }
    }, Text.of('장비 강화'))

    try { scr.__forgeState = state } catch (eS) {}
    try { scr.__forgeMode = state.mode } catch (eM) {}
    return scr
  }

  function openForge(state, data) {
    var scr = openForgeScreen(state, data)
    // 강화 창끼리 교체하는 경우엔 forge:close 를 보내지 않는다
    try { if (activeForge && mc.screen === activeForge) activeForge.__forgeSuppressClose = true } catch (eSup2) {}
    mc.setScreen(scr)
    activeForge = scr
  }

  // ══════════════════════════════════════════════════════════════
  // 패킷 — 강화 창은 forge:open_anvil 만 받는다.
  //   마력 각인은 Engrave_Client_v1.js 가 engrave:open 으로 따로 받는다.
  // ══════════════════════════════════════════════════════════════
  NetworkEvents.dataReceived('forge:open_anvil', event => safe('open_anvil', () => {
    var d = event.data
    var patch = newForgeState(d)
    if (activeForge && mc.screen === activeForge) {
      applyAnvilPatch(activeForge, patch)
      return
    }
    openForge(patch, d)
  }))

  function applyAnvilPatch(screen, patch) {
    if (!screen || !screen.__forgeState || !patch) return
    var st = screen.__forgeState
    if (st.stage) {
      st.stage.pending = patch
      var now = nowMs()
      if (st.stage.phase === 'settle' && (now - st.stage.t0) >= STAGE.SETTLE_MS) stageBeginResult(st, now)
      return
    }
    // 탭은 사용자가 고른 것을 유지한다
    applyPatchNow(st, patch)
  }

  // /강화 관리 무료 — 열려 있는 창에만 무료 모드 상태를 반영한다 (창을 강제로 열지 않음)
  NetworkEvents.dataReceived('forge:admin_state', event => safe('admin_state', () => {
    var v = nbtBool(event.data, 'freeAdmin')
    var st = null
    if (activeForge && mc.screen === activeForge) {
      try { st = activeForge.__forgeState } catch (e0) { st = null }
    }
    if (!st) return
    st.freeMode = !!v
    normalizeToggles(st)
    st.msg = v ? '관리자 무료 모드 ON — 재료·골드 없이 강화합니다.' : '관리자 무료 모드 OFF'
  }))

  // ── 아이템 툴팁: 강화 수치 + 각인 목록 ─────────────────────────
  function compsOfStack(st) {
    if (!st) return ''
    var s = ''
    try {
      var v = st.componentString
      if (typeof v === 'function') { try { v = v() } catch (e2) { v = null } }
      if (v !== undefined && v !== null) s = String(v)
    } catch (e) {}
    if (!s || s === '[]') {
      try {
        var t = String(st.toItemString())
        var idx = t.indexOf('[')
        if (idx > 0) s = t.substring(idx)
      } catch (e3) {}
    }
    return s
  }

  function numInText(text, key) {
    var s = String(text || '')
    var i = s.indexOf(key + ':')
    if (i < 0) return null
    var j = i + key.length + 1
    var out = ''
    while (j < s.length) {
      var ch = s.charAt(j)
      if ((ch >= '0' && ch <= '9') || ch === '-' || ch === '+') { out += ch; j++ }
      else break
    }
    if (!out) return null
    var n = parseInt(out, 10)
    return isNaN(n) ? null : n
  }

  function strInText(text, key) {
    var s = String(text || '')
    var i = s.indexOf(key + ':')
    if (i < 0) return ''
    var j = i + key.length + 1
    while (j < s.length && s.charAt(j) === ' ') j++
    if (s.charAt(j) !== '\"') return ''
    j++
    var out = ''
    while (j < s.length) {
      var ch = s.charAt(j)
      if (ch === '\\') { out += s.charAt(j + 1); j += 2; continue }
      if (ch === '\"') break
      out += ch
      j++
    }
    return out
  }

  function stackState(st) {
    var out = { enh: 0, lock: false, seals: [] }
    if (!st) return out
    var txt = compsOfStack(st)
    var n = numInText(txt, F.KEY_ENH)
    if (n !== null) out.enh = S.clampInt(n, 0, F.MAX_ENH)
    var l = numInText(txt, F.KEY_LOCK)
    out.lock = l !== null && l > 0
    out.seals = S.decodeSeals(strInText(txt, F.KEY_SEAL1) + ',' + strInText(txt, F.KEY_SEAL2))
    return out
  }

  function registerTooltip() {
    try {
      NativeEvents.onEvent('net.neoforged.neoforge.event.entity.player.ItemTooltipEvent', event => safe('tooltip', () => {
        var st = null
        try { st = typeof event.getItemStack === 'function' ? event.getItemStack() : event.itemStack } catch (e) { st = null }
        if (!st) return
        var state = stackState(st)
        if (state.enh <= 0 && state.seals.length === 0) return
        var lines = []
        if (state.enh > 0) {
          var cat = S.categoryOf(String(st.id))
          var b = S.bonusOf(cat, state.enh, [])
          var extra = ''
          if (cat === 'weapon') extra = '  공격력 +' + pct2(b.atk)
          else if (cat === 'armor') extra = '  방어력 +' + pct2(b.armor)
          else if (cat === 'tool') extra = '  채굴 +' + Math.round(b.minePct) + '%'
          lines.push('§6§l+ ' + state.enh + ' 강화§r§7' + extra)
        }
        for (var i = 0; i < state.seals.length; i++) {
          var seal = S.sealById(state.seals[i])
          if (seal) lines.push('§b◆ ' + seal.name + '§r §8— ' + seal.short)
        }
        if (state.lock) lines.push('§8잠김 (강화·분해 금지)')
        var list = null
        try { list = event.getToolTip() } catch (e2) { list = null }
        if (!list) return
        var at = 1
        for (var j = 0; j < lines.length; j++) {
          try { list.add(at + j, Text.of(lines[j])) } catch (e3) { break }
        }
      }))
    } catch (e) {
      console.error('[Forge] 툴팁 이벤트 등록 실패(툴팁 없이 동작): ' + e)
    }
  }
  registerTooltip()

  console.info('[Forge] 클라이언트 v14 준비 완료 (양피지 · 탭 3종 강화/분해/잠금 · 5타 단조)')
})()
