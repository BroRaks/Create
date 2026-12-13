// kubejs/client_scripts/Forge_Client_v13.js
// ⚙ 모루 강화 & 마력 각인 — 스팀펑크 3D 화면(클라이언트) · 시안 2 「코어 융합로」
//
// 필요 파일 (v13 세트로 같이 넣어 주세요)
//   kubejs/startup_scripts/Forge_Shared_v5.js    (공통 표 · 재료 아이템 등록)
//   kubejs/server_scripts/Forge_Server_v7.js     (서버)
//   kubejs/client_scripts/Forge_Client_v13.js    ← 이 파일
//   kubejs/assets/kubejs/...                     (GUI 텍스처 · 재료 아이템 텍스처/모델/한글 이름)
//   (구버전 Forge_Shared_v4.js · Forge_Server_v6.js · Forge_Client_v12.js 는 지워 주세요)
//
// ── v13 (2026-12-13) ─────────────────────────────────────────────
//  1) 재료·골드가 모자라면 강화 버튼을 눌러도 단조 스테이지로 넘어가지 않고
//     모자란 수량을 그대로 알려 줍니다 (서버도 한 번 더 검사).
//  2) 결과를 서버의 outcome 필드로 받습니다 — 예전처럼 문구에서 '파괴' 글자를 찾아
//     추측하지 않으므로, 거절 안내가 파괴 연출로 둔갑하지 않습니다.
//  3) 촉매(방지석·하락권·보석)를 다 쓰면 스위치가 자동으로 꺼집니다.
//  4) OP 관리자 무료 모드일 때 화면 위에 「관리자 무료」 배지를 띄우고 재료 칸을 '무료' 로 표시합니다.
//
// ── v12: 시안 2 (대형 코어 융합로 + 하단 콘솔형) 구현 ──────────────
//  1) 창 전체를 스팀펑크 3D 로 다시 그렸습니다 — 짙은 호두나무 판 + 황동 이중 테두리
//     + 모서리 황동판 + 리벳, 상단 황동 명판(양옆 기어) 「장비 강화」.
//  2) 탭 4종을 한 창에 모았습니다 — 강화 · 분해 · 잠금 · 마력 각인.
//     (마법부여대에서 열면 같은 창이 「마력 각인」 탭으로 열립니다. 화면이 두 종류로
//      갈라지지 않아서 서버 v6 는 그대로입니다 — forge:open_anvil / forge:open_enchant
//      패킷을 같은 창의 탭으로 받습니다.)
//  3) 왼쪽 「장비 도감」 — 장비 목록 N개 · 강화 단계 20칸 게이지 · +N → +N+1 · 장비 카드.
//  4) 가운데 「아케인·증기 코어 융합로」 — 3D 코어 배경 위에 장비 아이콘, 황동 명판,
//     아래에 강화 전 / 강화 후 / 마력 각인 3칸 계기판.
//  5) 오른쪽 「마력 계기판」 — 각인 슬롯 2칸과 지금 붙어 있는 효과, 파괴/잠금 경고.
//  6) 하단 전폭 「집중 강화 콘솔」 — 원형 압력계(성공 확률 바늘) · 성공/유지/하락/파괴
//     4분할 타일 · 재료(원·강화석) · 촉매 스위치 3종 ON/OFF · 오른쪽 대형 레버.
//  7) 5타 단조 미니게임은 그대로 — 같은 톤의 스팀펑크 단조 무대에서 달궈진 지점을
//     두드립니다. 리듬 타이밍 0.55~1.05초, 줄어드는 원, 성공!/실패!, 조금 빠름/조금 느림,
//     결과 4종(성공·유지·하락·파괴), ESC 취소(재료 미소모) 모두 유지.
//
// ── KubeJS Rhino 1.21.1 규칙 (v7~v11 에서 얻은 것 그대로) ────────────
//  · blit 은 11인자(확대/축소) 시그니처만 씁니다.
//  · drawString 은 6인자 명시 시그니처 + 5인자 폴백 (오버로드 크래시 방지).
//  · g.fill 은 끝점 두 개를 받습니다 → 폭/높이는 fillRect 헬퍼로만 넘깁니다.
//  · 변수는 전부 ES5 함수 스코프 var. if/for 블록 안 선언 금지.
//  · Java 객체(g·font·mc·screen)에 임의 프로퍼티 대입 금지.
//  · 텍스처 둥근 테두리·알약 바깥은 alpha=0 (실루엣 마스크) — forge_v12 텍스처에 적용됨.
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
  // GUI 텍스처 — kubejs/assets/kubejs/textures/gui/forge_v12/
  //   없으면 전부 fill 그림으로 자동 폴백한다 (화면이 죽지 않는다)
  // ══════════════════════════════════════════════════════════════
  var McRL = null
  try { McRL = Java.loadClass('net.minecraft.resources.ResourceLocation') } catch (eRL) { McRL = null }

  var TEX_BASE = 'kubejs:textures/gui/forge_v12/'
  var TEX = {
    window: TEX_BASE + 'window.png',
    shadow: TEX_BASE + 'window_shadow.png',
    title: TEX_BASE + 'title_plate.png',
    tabOn: TEX_BASE + 'tab_on.png',
    tabOff: TEX_BASE + 'tab_off.png',
    panel: TEX_BASE + 'panel.png',
    inset: TEX_BASE + 'inset.png',
    plate: TEX_BASE + 'plate.png',
    slot: TEX_BASE + 'slot.png',
    gauge: TEX_BASE + 'gauge.png',
    lever: TEX_BASE + 'lever.png',
    switchOn: TEX_BASE + 'switch_on.png',
    switchOff: TEX_BASE + 'switch_off.png',
    gear: TEX_BASE + 'gear.png',
    pipe: TEX_BASE + 'pipe_v.png',
    reactor: TEX_BASE + 'reactor.png',
    stage: TEX_BASE + 'stage.png',
    money: 'kubejs:textures/gui/money_won.png'
  }
  var TEX_SIZE = {
    window: [512, 288],
    shadow: [512, 288],
    title: [256, 46],
    tabOn: [72, 21],
    tabOff: [72, 21],
    panel: [96, 96],
    inset: [48, 48],
    plate: [96, 20],
    slot: [24, 24],
    gauge: [128, 128],
    lever: [96, 72],
    switchOn: [40, 16],
    switchOff: [40, 16],
    gear: [44, 44],
    pipe: [24, 96],
    reactor: [640, 400],
    stage: [1024, 586],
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
  // 색 — 짙은 호두나무 · 황동 · 구리 · 증기 코어(청록) · 화로(호박)
  // ══════════════════════════════════════════════════════════════
  var T = {
    ink: (0xFF120C08 | 0),
    ink2: (0xFF1C1410 | 0),
    wood: (0xFF3A2618 | 0),
    woodDk: (0xFF241812 | 0),
    iron: (0xFF1A1410 | 0),
    iron2: (0xFF0C0906 | 0),
    ironLt: (0xFF2E2620 | 0),

    brass: (0xFFC8963E | 0),
    brassMid: (0xFFA8752E | 0),
    brassHi: (0xFFE8BE68 | 0),
    brassLit: (0xFFF6DCA0 | 0),
    brassDk: (0xFF6B451C | 0),
    copper: (0xFF8B5A2B | 0),
    copperHi: (0xFFC98A4A | 0),

    gold: (0xFFF1D08A | 0),
    goldDim: (0xFFB08A4C | 0),
    parch: (0xFFE8DCB4 | 0),
    parchDk: (0xFFC9B487 | 0),

    txt: (0xFFEADCBF | 0),
    txtDim: (0xFFB3A183 | 0),
    txtFaint: (0xFF8A7860 | 0),
    txtInk: (0xFF2A1F14 | 0),

    green: (0xFF6ED49A | 0),
    greenDk: (0xFF2C7B4F | 0),
    amber: (0xFFF0C04A | 0),
    amberDk: (0xFFB07E14 | 0),
    red: (0xFFD4553F | 0),
    redHi: (0xFFF07A62 | 0),
    redDk: (0xFF8E2A1E | 0),
    cyan: (0xFF7FE3FF | 0),
    ember: (0xFFFF9A4D | 0),

    white: (0xFFFFFFFF | 0),
    shadow: (0x55000000 | 0),
    shadowSoft: (0x2A000000 | 0),
    slotIn: (0xFF2A1E14 | 0),
    slotIn2: (0xFF17100A | 0)
  }

  // 연출 전용 색 (ARGB / RGB)
  var FX = {
    gold: (0xFFFFD98A | 0),
    goldRGB: 0xFFD98A,
    goldFlashRGB: 0xF3C24A,
    cyan: (0xFF7FE3FF | 0),
    cyanRGB: 0x7FE3FF,
    silver: (0xFFCFE0F2 | 0),
    silverRGB: 0xCFE0F2,
    blueRGB: 0x6FA8DE,
    violet: (0xFFB98AF0 | 0),
    violetRGB: 0xB98AF0,
    mint: (0xFF6FE3C8 | 0),
    mintRGB: 0x6FE3C8,
    ember: (0xFFFF7A45 | 0),
    emberRGB: 0xFF7A45,
    blood: (0xFFE03A2E | 0),
    bloodRGB: 0xE03A2E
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
    FLASH_MS: 700,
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
    destroy: [['GLASS_BREAK', 0.8, 0.9], ['ITEM_BREAK', 0.6, 0.8], ['GENERIC_EXPLODE', 1.2, 0.3]],
    seal: [['ENCHANTMENT_TABLE_USE', 1.2, 0.6], ['AMETHYST_BLOCK_CHIME', 1.8, 0.4]]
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
      return { flash: FX.goldFlashRGB, plateTop: (0xFF3E2F12 | 0), plateBot: (0xFF221806 | 0),
        line: FX.gold, text: FX.gold, sub: (0xFFE7D6A8 | 0), spark1: FX.goldRGB, spark2: FX.cyanRGB }
    }
    if (out === 'down') {
      return { flash: FX.emberRGB, plateTop: (0xFF3E2314 | 0), plateBot: (0xFF221208 | 0),
        line: FX.ember, text: FX.ember, sub: (0xFFE7C3A8 | 0), spark1: FX.emberRGB, spark2: FX.goldRGB }
    }
    if (out === 'destroy') {
      return { flash: FX.bloodRGB, plateTop: (0xFF3E1410 | 0), plateBot: (0xFF230806 | 0),
        line: FX.blood, text: (0xFFFF8A7A | 0), sub: (0xFFE7B0A8 | 0), spark1: FX.bloodRGB, spark2: FX.emberRGB }
    }
    return { flash: FX.blueRGB, plateTop: (0xFF232F42 | 0), plateBot: (0xFF141C28 | 0),
      line: FX.silver, text: FX.silver, sub: (0xFFB9C2D2 | 0), spark1: FX.silverRGB, spark2: FX.cyanRGB }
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
    drawTextScaled(g, font, s, Math.round(cx - drawW / 2), y, scale, col, true)
    return drawW
  }

  // ══════════════════════════════════════════════════════════════
  // 단조 무대 — 배치 (스팀펑크 3D 무대 그림 위에 모루 자리를 맞춘다)
  // ══════════════════════════════════════════════════════════════
  function stageLayout(sw, sh) {
    // 창 바깥으로는 마크 화면이 비친다 — 무대는 화면 가장자리에서 한 걸음 띄워 놓는다
    var m = clampInt(Math.min(sw, sh) * 0.045, 6, 16)
    var r = { x: m, y: m, w: sw - m * 2, h: sh - m * 2 }
    var hudH = clampInt(r.h * 0.135, 28, 38)
    var hud = { x: r.x + 5, y: r.y + 5, w: r.w - 10, h: hudH }
    var bg = texReady('stage')
    var iconScale = 0
    var rad = 0
    var anvil = null
    if (bg) {
      // 생성 그림(1024×586)의 모루 윗면 — 중심 0.497 / 표면 0.574
      var surfaceY = r.y + r.h * 0.574
      iconScale = clamp(sw / 115, 2.3, 4.4)
      anvil = {
        cx: r.x + r.w * 0.497,
        topY: surfaceY - 5,
        iconCy: surfaceY - iconScale * 8 - 1
      }
      rad = clampInt(r.w * 0.030, 10, 22)
    } else {
      var aw = clampInt(r.w * 0.34, 96, 200)
      var baseY = r.y + r.h - 40
      iconScale = clamp(aw / 42, 2.0, 3.4)
      anvil = {
        cx: r.x + Math.floor(r.w / 2),
        topY: baseY - 30,
        iconCy: baseY - 30 - Math.round(iconScale * 8) - 1
      }
      rad = clampInt(aw * 0.10, 10, 18)
    }
    return { sw: sw, sh: sh, r: r, hud: hud, anvil: anvil, iconScale: iconScale, bg: bg, rad: rad }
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
  function drawStageBackdrop(g, L, t) {
    var r = L.r
    if (L.bg) {
      blitTex(g, 'stage', r.x, r.y, r.w, r.h)
    } else {
      vgrad(g, r.x, r.y, r.w, r.h, (0xFF1A120C | 0), (0xFF070403 | 0))
      var fy = L.anvil.topY + 30
      for (var i = 0; i < 16; i++) {
        var p = i / 15
        var half = Math.round(r.w * (0.34 - p * 0.22))
        var yy = fy - Math.round((15 - i) * r.h * 0.012)
        fillRect(g, L.anvil.cx - half, yy, half * 2, Math.round(r.h * 0.014) + 1, argb(8 + Math.round(18 * p * p), 0xFF7A3C))
      }
      vgrad(g, r.x, fy, r.w, r.y + r.h - fy, (0xFF2A1C13 | 0), (0xFF0A0705 | 0))
    }
    // 가장자리 어둡게 (무대 조명 느낌)
    for (var vd = 0; vd < 10; vd++) {
      fillRect(g, r.x, r.y + vd * 3, r.w, 3, argb(20 - vd * 1.8, 0x000000))
      fillRect(g, r.x, r.y + r.h - (vd + 1) * 3, r.w, 3, argb(16 - vd * 1.4, 0x000000))
    }
    for (var hd0 = 0; hd0 < 8; hd0++) {
      fillRect(g, r.x + hd0 * 3, r.y, 3, r.h, argb(16 - hd0 * 1.8, 0x000000))
      fillRect(g, r.x + r.w - (hd0 + 1) * 3, r.y, 3, r.h, argb(14 - hd0 * 1.6, 0x000000))
    }
    drawStageEmbers(g, L, t)
    // 황동 창틀
    box(g, r.x, r.y, r.w, r.h, T.brassDk)
    box(g, r.x + 1, r.y + 1, r.w - 2, r.h - 2, T.brassHi)
    box(g, r.x + 2, r.y + 2, r.w - 4, r.h - 4, argb(90, 0x000000))
    for (var rx = r.x + 10; rx < r.x + r.w - 6; rx += 26) {
      fillRect(g, rx, r.y + 2, 2, 2, T.brassLit)
      fillRect(g, rx, r.y + r.h - 4, 2, 2, T.brassMid)
    }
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
      fillCircleClip(g, L.r, cx, cy + 4, i * 9 + 6, argb(Math.round(9 * heat * pulse), 0x7FE3FF))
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

    var hotRGB = 0xFFC46A
    var zRGB = 0x8CF5B0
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
    ringCircle(g, cx, cy, Math.max(2, rad - 3), argb(inZone ? Math.round(120 * pulse) : 90, inZone ? 0xFFF6C8 : hotRGB), 1)
    fillRect(g, cx - rad - 4, cy, 4, 1, argb(170, edge))
    fillRect(g, cx + rad + 1, cy, 4, 1, argb(170, edge))
    fillRect(g, cx, cy - rad - 4, 1, 4, argb(170, edge))
    fillRect(g, cx, cy + rad + 1, 1, 4, argb(170, edge))

    if (ringR > 0) {
      var thick = inZone ? 3 : 2
      var ringA = inZone ? 255 : Math.round(185 + 55 * (1 - p))
      var rcol = inZone ? 0xEAFFF2 : (ringR <= rad * 1.9 ? 0xFFF0C0 : 0xFFE3B26A)
      ringCircle(g, cx, cy, ringR + 1, argb(120, 0x000000), 1)
      ringCircle(g, cx, cy, ringR + 3, argb(inZone ? 95 : 42, rcol), 1)
      ringCircle(g, cx, cy, ringR + 5, argb(inZone ? 52 : 24, rcol), 1)
      ringCircle(g, cx, cy, ringR, argb(ringA, rcol), thick)
      fillCircle(g, cx, cy, Math.max(1, Math.round(rad * 0.16)), argb(inZone ? 235 : 150, inZone ? 0xFFF6C8 : 0xFFE7C0))
    }

    // 타이밍 게이지 — 초록 칸 = 판정 구간, 흰 선 = 지금 위치
    var gw = Math.max(40, rad * 2 + 18)
    var gLeft = cx - Math.round(gw / 2)
    var gy = cy + rad + 9
    var limY = L.r.y + L.r.h - 30
    if (gy > limY) gy = limY
    var z0 = 1 - MG.ZONE_OUT / MG.RING_START
    var z1 = 1 - MG.ZONE_IN / MG.RING_START
    fillRect(g, gLeft - 1, gy - 1, gw + 2, 6, (0x99000000 | 0))
    fillRect(g, gLeft, gy, gw, 4, (0xFF2A1A12 | 0))
    fillRect(g, gLeft + gw * z0, gy, Math.max(1, gw * (z1 - z0)), 4, (0xFF2E8B5A | 0))
    var markX = gLeft + Math.round(gw * clamp(p, 0, 1))
    fillRect(g, markX - 1, gy - 2, 3, 8, inZone ? (0xFFFFE7A0 | 0) : (0xFFFFFFFF | 0))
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
    var rgb = 0x8CF5B0
    if (last.grade === 'hit') { label = '성공!'; sub = '+1%p'; rgb = 0x8CF5B0 }
    else if (last.reason === 'early') { label = '실패!'; sub = '조금 빠름'; rgb = 0xE8C46A }
    else if (last.reason === 'late') { label = '실패!'; sub = '조금 느림'; rgb = 0xE8A05A }
    else if (last.reason === 'passed') { label = '실패!'; sub = ''; rgb = 0x9AA2AF }
    else { label = '실패!'; sub = '원 밖'; rgb = 0xE05A4A }
    var x = clampInt(last.x, L.r.x + 30, L.r.x + L.r.w - 30)
    var y = clampInt(last.y - 20 - rise, L.r.y + 16, L.r.y + L.r.h - 30)
    var sc = 1.5 + 0.3 * (1 - p)
    var tw = strW(font, label) * sc
    drawTextScaled(g, font, label, Math.round(x - tw / 2), y, sc, argb(alpha, rgb), true)
    drawCenterStr(g, font, sub, x, y + Math.round(13 * sc), argb(alpha, rgb), true)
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
    bevelBox(g, h.x, h.y, h.w, h.h, (0xFF3A2A1C | 0), (0xFF150F0A | 0), T.brassDk)
    fillRect(g, h.x + 1, h.y + 1, h.w - 2, 1, argb(70, 0xFFFFFF))
    fillRect(g, h.x + 1, h.y + h.h - 2, h.w - 2, 1, T.brassMid)

    var item = sg.item
    var enh = sg.animFrom || 0
    var nm = item ? itemName(item.itemId) : '장비'
    var nameCol = enh > 0 ? S.enhColor(enh) : T.gold
    drawStr(g, font, fitText(font, nm, Math.floor(h.w * 0.34)), h.x + 7, h.y + 5, nameCol, true)
    var step = '+' + enh + ' → +' + Math.min(F.MAX_ENH, enh + 1)
    drawStr(g, font, step, h.x + 7, h.y + 15, argb(225, 0xF6DCA0), true)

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
      var top = done ? (grade === 'hit' ? (0xFFFFE7A8 | 0) : (0xFF3A342C | 0)) : (0xFF1E1811 | 0)
      var bot = done ? (grade === 'hit' ? (0xFFB07E14 | 0) : (0xFF201A13 | 0)) : (0xFF120D08 | 0)
      bevelBox(g, bx, py, pw, 8, top, bot, done && grade === 'hit' ? FX.gold : (0xFF4A3C2A | 0))
      if (cur) {
        var pa = 0.5 + 0.5 * Math.sin(t * 0.01)
        box(g, bx - 1, py - 1, pw + 2, 10, argb(90 + Math.round(90 * pa), 0x7FE3FF))
      }
    }
    drawCenterStr(g, font, sg.round + ' / ' + rounds, h.x + Math.floor(h.w / 2), py + 10, sg.round > 0 ? FX.gold : T.txtDim, true)

    var bonusTxt = '보너스 +' + (sg.bonus || 0) + '%p'
    drawRightStr(g, font, bonusTxt, h.x + h.w - 7, h.y + 5, sg.bonus > 0 ? FX.gold : T.txtDim, true)
    var oc = null
    try { oc = S.odds(enh, state.protectOn, state.luckOn, state.downProtectOn, sg.bonus) } catch (e) { oc = null }
    if (oc) {
      var succTxt = '성공 ' + oc.succ + '%'
      drawRightStr(g, font, succTxt, h.x + h.w - 7, h.y + 15, (0xFF9BE3B4 | 0), true)
    }
    var hint = sg.phase === 'result' ? 'ESC — 돌아가기' : 'ESC — 취소 (재료 미소모)'
    drawStr(g, font, fitText(font, hint, Math.floor(L.r.w * 0.5)), L.r.x + 8, L.r.y + L.r.h - 12, T.txtDim, true)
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
    fillRect(g, bx + shake + 2, by + 3, bw, bh, (0x88000000 | 0))
    bevelBox(g, bx + shake, by, bw, bh, theme.plateTop, theme.plateBot, theme.line)
    fillRect(g, bx + shake + 2, by + 1, bw - 4, 1, argb(70, 0xFFFFFF))
    bannerText(g, font, sg.banner, cx + shake, by + 9, bw - 18, theme.text)
    if (sg.sub) drawCenterStr(g, font, fitText(font, sg.sub, bw - 14), cx + shake, by + bh + 5, theme.sub, true)

    var line = stageGradeLine(sg)
    drawCenterStr(g, font, fitText(font, line, L.r.w - 40), cx, by + bh + 16, T.txtDim, true)
  }

  // ══════════════════════════════════════════════════════════════
  // 스테이지 한 프레임
  // ══════════════════════════════════════════════════════════════
  function drawStage(g, font, sw, sh, state, t, mx, my, out) {
    var L = stageLayout(sw, sh)
    var sg = state.stage
    if (!sg) return
    // 무대 바깥은 원래 마크 화면이 어두운 틴트 너머로 보이게 둔다
    g.fill(0, 0, sw, sh, (0x99000000 | 0))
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
      hintCol = (sg.target && mgZoneOf(hp) === 0) ? (0xFF8CF5B0 | 0) : FX.gold
    } else if (sg.phase === 'settle') hint = '코어가 빛난다...'
    if (hint) {
      var hw = strW(font, hint)
      var hx = Math.round(L.anvil.cx - hw / 2)
      var hy = L.r.y + L.r.h - 26
      fillRect(g, hx - 6, hy - 3, hw + 12, 14, (0x99000000 | 0))
      drawStr(g, font, hint, hx, hy, hintCol, true)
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
        drawStr(g, font, ct, bx - 6 - strW(font, ct), by + 5, T.txtDim, true)
      }
      if (out) out.push({ x: bx, y: by, w: bw, h: bh, action: 'confirm' })
    }
  }

  // ══════════════════════════════════════════════════════════════
  // 레이아웃 — 시안 2 구성 (상단 명판 · 탭 · 좌 도감 · 중앙 융합로 · 우 계기판 · 하단 콘솔)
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
    var tabW = Math.min(72, Math.floor((W - 150) / 4))
    var tabX = x + Math.floor((W - (tabW * 4 + 9)) / 2)
    return {
      sw: sw, sh: sh,
      x: x, y: y, w: W, h: H,
      title: { x: x + Math.floor((W - 176) / 2), y: y + 2, w: 176, h: titleH },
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
  // 창 크롬 — 호두나무 창틀 + 황동 명판 + 탭 4종 + 자원 칩
  // ══════════════════════════════════════════════════════════════
  function drawBackdrop(g, sw, sh, L) {
    g.fill(0, 0, sw, sh, (0x99000000 | 0))
    // 창 그림자 (텍스처의 실루엣을 그대로 쓴다)
    if (!blitTex(g, 'shadow', L.x + 3, L.y + 4, L.w, L.h)) {
      fillRect(g, L.x + 3, L.y + 4, L.w, L.h, (0x55000000 | 0))
    }
  }

  function drawWindowBase(g, L) {
    if (blitTex(g, 'window', L.x, L.y, L.w, L.h)) return
    // 폴백 — 텍스처가 없어도 같은 톤으로
    vgrad(g, L.x, L.y, L.w, L.h, (0xFF3A2618 | 0), (0xFF1C120C | 0))
    box(g, L.x, L.y, L.w, L.h, T.brassDk)
    box(g, L.x + 2, L.y + 2, L.w - 4, L.h - 4, T.brassHi)
    box(g, L.x + 3, L.y + 3, L.w - 6, L.h - 6, T.brassMid)
    for (var i = 0; i < 3; i++) {
      box(g, L.x + 5 + i, L.y + 5 + i, L.w - 10 - i * 2, L.h - 10 - i * 2, argb(90 - i * 20, 0x000000))
    }
  }

  // 황동 명판 「장비 강화」 + 양옆 기어
  function drawTitlePlate(g, font, L, text) {
    var r = L.title
    if (blitTex(g, 'title', r.x, r.y, r.w, r.h)) {
      drawFitCentered(g, font, text, r.x + r.w / 2, r.y + Math.round(r.h * 0.34), r.w - 52, 1.32, T.gold, true)
      return
    }
    bevelBox(g, r.x + 12, r.y + 4, r.w - 24, r.h - 8, T.brassMid, T.brassDk, T.brassHi)
    drawFitCentered(g, font, text, r.x + r.w / 2, r.y + 9, r.w - 52, 1.32, T.gold, true)
  }

  function tabInfo() {
    return [
      { id: 'enhance', label: '강화' },
      { id: 'disassemble', label: '분해' },
      { id: 'lock', label: '잠금' },
      { id: 'magic', label: '마력 각인' }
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
      if (blitTex(g, sel ? 'tabOn' : 'tabOff', x, y, L.tabW, h)) {
        if (hov && !sel) fillRect(g, x + 2, y + 2, L.tabW - 4, h - 4, argb(24, 0xFFFFFF))
        if (sel) fillRect(g, x + 3, y + h - 4, L.tabW - 6, 2, argb(150, 0x7FE3FF))
      } else {
        bevelBox(g, x, y, L.tabW, h - 3, sel ? T.brassMid : (0xFF3A2A1C | 0), sel ? T.brassDk : (0xFF1A120C | 0), sel ? T.brassHi : T.brassDk)
      }
      drawFitCentered(g, font, t.label, x + L.tabW / 2, y + Math.round((h - 8) / 2) - 1, L.tabW - 10, 1.0, sel ? T.gold : T.txtDim, true)
      if (pushClick) pushClick(x, y, L.tabW, h, 'tab:' + t.id)
    }
  }

  // 자원 칩 (아이콘 + 값) — 오른쪽 위
  function drawChip(g, font, x, y, itemId, text, col, money) {
    var tw = strW(font, text)
    var w = tw + 21
    var h = 16
    fillRect(g, x + 1, y + 2, w, h, (0x66000000 | 0))
    vgrad(g, x, y, w, h, (0xFF2E2216 | 0), (0xFF160F0A | 0))
    box(g, x, y, w, h, T.brassDk)
    fillRect(g, x + 1, y + 1, w - 2, 1, argb(60, 0xF6DCA0))
    if (money) drawMoneyIcon(g, x + 1, y, 16)
    else drawItem(g, itemId, x + 1, y)
    drawStr(g, font, text, x + 18, y + 4, col || T.txt, true)
    return w
  }

  // 관리자 무료 모드 배지 — 창 왼쪽 위
  function drawAdminBadge(g, font, L, st, t) {
    if (!st || !st.freeMode) return
    var label = '관리자 무료'
    var w = strW(font, label) + 12
    var x = L.x + 7
    var y = L.y + 8
    var h = 12
    var pulse = 0.5 + 0.5 * Math.sin((t || 0) * 0.006)
    fillRect(g, x + 1, y + 1, w, h, (0x66000000 | 0))
    vgrad(g, x, y, w, h, (0xFF5A1E14 | 0), (0xFF2A0C08 | 0))
    box(g, x, y, w, h, (0xFFFF9A6A | 0))
    fillRect(g, x + 1, y + 1, w - 2, 1, argb(90 + Math.round(60 * pulse), 0xFFD3A0))
    fillRect(g, x + 4, y + 4, 3, 3, (0xFFFFE08A | 0))
    drawStr(g, font, label, x + 9, y + 2, (0xFFFFE9A8 | 0), true)
  }

  function drawClose(g, font, x, y, hovered) {
    if (hovered) {
      vgrad(g, x, y, 16, 16, T.redHi, T.redDk)
      box(g, x, y, 16, 16, (0xFFFFD0C0 | 0))
    } else {
      vgrad(g, x, y, 16, 16, (0xFF4A3624 | 0), (0xFF221710 | 0))
      box(g, x, y, 16, 16, T.brassDk)
      fillRect(g, x + 1, y + 1, 14, 1, argb(70, 0xF6DCA0))
    }
    drawCenterStr(g, font, '×', x + 8, y + 4, T.white, true)
  }

  // ══════════════════════════════════════════════════════════════
  // 패널 · 위젯
  // ══════════════════════════════════════════════════════════════
  function drawPanel(g, r) {
    if (blitTex(g, 'panel', r.x, r.y, r.w, r.h)) return
    vgrad(g, r.x, r.y, r.w, r.h, (0xFF2A1D14 | 0), (0xFF150F0A | 0))
    box(g, r.x, r.y, r.w, r.h, T.brassDk)
    box(g, r.x + 1, r.y + 1, r.w - 2, r.h - 2, T.brassMid)
  }

  function drawInset(g, x, y, w, h) {
    if (blitTex(g, 'inset', x, y, w, h)) return
    vgrad(g, x, y, w, h, (0xFF2A1D14 | 0), (0xFF120D08 | 0))
    box(g, x, y, w, h, (0xFF0C0805 | 0))
  }

  // 패널 머리띠 (작은 황동 띠 + 제목)
  function drawPanelHead(g, font, r, title, sub) {
    var h = 13
    var y = r.y + 2
    drawInset(g, r.x + 2, y, r.w - 4, h)
    fillRect(g, r.x + 2, y, r.w - 4, 1, argb(70, 0xF6DCA0))
    drawStr(g, font, fitText(font, title, r.w - 26), r.x + 5, y + 3, T.gold, true)
    if (sub) drawRightStr(g, font, sub, r.x + r.w - 5, y + 3, T.txtDim, true)
    return y + h + 2
  }

  function toneOf(tone) {
    if (tone === 'gold') return { top: (0xFFE0B45E | 0), bot: (0xFF8A5A18 | 0), line: T.brassHi, text: T.txtInk }
    if (tone === 'danger') return { top: (0xFFC9553E | 0), bot: (0xFF6E1E12 | 0), line: (0xFFF08A70 | 0), text: T.white }
    if (tone === 'cyan') return { top: (0xFF3E8FA8 | 0), bot: (0xFF164450 | 0), line: T.cyan, text: T.white }
    if (tone === 'ghost') return { top: (0xFF3A2C1E | 0), bot: (0xFF18100A | 0), line: T.brassDk, text: T.txt }
    return { top: (0xFF4A3826 | 0), bot: (0xFF20160E | 0), line: T.brassDk, text: T.txt }
  }

  function drawBrassButton(g, font, x, y, w, h, label, tone, enabled, hovered) {
    var c = toneOf(tone)
    var top = enabled ? c.top : (0xFF4A3E30 | 0)
    var bot = enabled ? c.bot : (0xFF241C14 | 0)
    if (enabled && hovered) {
      top = mixColor(c.top, T.white, 0.20)
      bot = mixColor(c.bot, T.white, 0.06)
    }
    fillRect(g, x + 1, y + 2, w, h, (0x66000000 | 0))
    vgrad(g, x, y, w, h, top, bot)
    box(g, x, y, w, h, enabled ? c.line : (0xFF5A4C3A | 0))
    fillRect(g, x + 1, y + 1, w - 2, 1, enabled ? argb(110, 0xFFFFFF) : argb(40, 0xFFFFFF))
    fillRect(g, x + 1, y + h - 2, w - 2, 1, (0x66000000 | 0))
    drawFitCentered(g, font, label, x + w / 2, y + Math.round((h - 8) / 2), w - 8, 1.0, enabled ? c.text : (0xFFA89A80 | 0), enabled && tone !== 'gold')
  }

  // 원형 압력계 — 눈금판 + 바늘 (성공 확률)
  function drawGauge(g, font, cx, cy, size, pct, labelText) {
    var s = Math.round(size)
    var x = Math.round(cx - s / 2)
    var y = Math.round(cy - s / 2)
    if (!blitTex(g, 'gauge', x, y, s, s)) {
      fillCircle(g, cx, cy, s / 2, T.brassMid)
      fillCircle(g, cx, cy, s / 2 - 3, (0xFF1A130D | 0))
    }
    var p = clamp(pct, 0, 100) / 100
    var rad = s * 0.34
    var ang = (210 - 240 * p) * Math.PI / 180.0
    var nx = cx + Math.cos(ang) * rad * 0.92
    var ny = cy - Math.sin(ang) * rad * 0.92
    var tx = cx - Math.cos(ang) * rad * 0.28
    var ty = cy + Math.sin(ang) * rad * 0.28
    thickLine(g, tx, ty, nx, ny, (0xFF3A120A | 0), 3)
    thickLine(g, tx, ty, nx, ny, (0xFFFF7A5A | 0), 1.6)
    fillCircle(g, cx, cy, Math.max(2, s * 0.045), T.brassHi)
    fillCircle(g, cx, cy, Math.max(1, s * 0.025), T.brassLit)
    if (labelText) drawFitCentered(g, font, labelText, cx, cy + Math.round(s * 0.13), s * 0.62, 1.24, T.txtInk, false)
  }

  // 확률 타일 (성공/유지/하락/파괴)
  function drawOddsTile(g, font, x, y, w, h, label, value, rgb, mark, dim) {
    var top = mixColor((0xFF1C140E | 0), rgb, dim ? 0.10 : 0.26)
    var bot = mixColor((0xFF0E0A06 | 0), rgb, dim ? 0.05 : 0.12)
    vgrad(g, x, y, w, h, top, bot)
    box(g, x, y, w, h, dim ? (0xFF4A3C2A | 0) : argb(200, rgb))
    fillRect(g, x + 1, y + 1, w - 2, 1, argb(dim ? 26 : 80, 0xFFFFFF))
    drawFitCentered(g, font, label, x + w / 2, y + 3, w - 6, 0.9, dim ? T.txtFaint : T.txtDim, true)
    drawFitCentered(g, font, value + '%', x + w / 2, y + 12, w - 4, 1.25, dim ? T.txtFaint : rgb, true)
    // 아래 화살표/표시
    var my = y + h - 8
    var mx0 = x + Math.round(w / 2)
    if (mark === 'up') {
      fillRect(g, mx0 - 3, my + 5, 6, 1, argb(dim ? 90 : 220, rgb))
      fillRect(g, mx0 - 2, my + 4, 4, 1, argb(dim ? 90 : 220, rgb))
      fillRect(g, mx0 - 1, my + 3, 2, 1, argb(dim ? 90 : 220, rgb))
      fillRect(g, mx0, my + 2, 1, 1, argb(dim ? 90 : 220, rgb))
    } else if (mark === 'down') {
      fillRect(g, mx0 - 3, my + 2, 6, 1, argb(dim ? 90 : 220, rgb))
      fillRect(g, mx0 - 2, my + 3, 4, 1, argb(dim ? 90 : 220, rgb))
      fillRect(g, mx0 - 1, my + 4, 2, 1, argb(dim ? 90 : 220, rgb))
    } else if (mark === 'same') {
      fillRect(g, mx0 - 3, my + 3, 6, 2, argb(dim ? 90 : 220, rgb))
    } else {
      thickLine(g, mx0 - 2, my + 2, mx0 + 2, my + 5, argb(dim ? 80 : 220, rgb), 1.4)
      thickLine(g, mx0 + 2, my + 2, mx0 - 2, my + 5, argb(dim ? 80 : 220, rgb), 1.4)
    }
  }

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
    drawStr(g, font, shown, nameX, y + Math.round((h - 8) / 2), freeMode ? T.gold : (enabled ? (on ? T.gold : T.txt) : T.txtFaint), true)
    if (freeMode) {
      // 관리자 무료 모드 — 개수 대신 스위치 자리에 「무료」 표
      fillRect(g, sx - 2, sy - 4, sw + 4, 13, (0xFF14301E | 0))
      box(g, sx - 2, sy - 4, sw + 4, 13, (0xFF4FC98A | 0))
      drawCenterStr(g, font, '무료', sx + Math.round(sw / 2), sy - 2, (0xFF9BE3B4 | 0), true)
      if (hovered && enabled) box(g, x, y, w, h, argb(90, 0xFFFFFF))
      return
    }
    drawRightStr(g, font, cnt, sx - 2, y + Math.round((h - 8) / 2), count > 0 ? (on ? (0xFF9BE3B4 | 0) : T.brassHi) : T.red, true)
    if (blitTex(g, on ? 'switchOn' : 'switchOff', sx, sy - 2, sw, 12)) {
      if (!enabled) fillRect(g, sx, sy - 2, sw, 12, argb(130, 0x000000))
    } else {
      bevelBox(g, sx, sy, sw, 8, on ? T.green : (0xFF4A3C2A | 0), on ? T.greenDk : (0xFF1A120C | 0), T.brassDk)
      fillCircle(g, on ? sx + sw - 4 : sx + 4, sy + 4, 3, on ? T.white : T.txtFaint)
    }
    if (hovered && enabled) box(g, x, y, w, h, argb(90, 0xFFFFFF))
  }

  // 대형 레버 — 황동 판 + 슬롯 손잡이 + 글자
  function drawLever(g, font, x, y, w, h, label, enabled, hovered, tone) {
    var hot = enabled && hovered
    if (!blitTex(g, 'lever', x, y, w, h)) {
      bevelBox(g, x, y, w, h, T.brassMid, T.brassDk, T.brassHi)
      drawInset(g, x + 4, y + 5, w - 30, h - 10)
    }
    var slotX = x + Math.round(w * 0.80)
    var knobY = y + Math.round(h * (hot ? 0.40 : 0.30))
    // 슬롯 안 손잡이
    var kr = Math.max(4, Math.round(w * 0.09))
    fillCircle(g, slotX, knobY + 1, kr + 1, (0x55000000 | 0))
    fillCircle(g, slotX, knobY, kr, enabled ? T.brassHi : (0xFF6A5C4A | 0))
    fillCircle(g, slotX - 1, knobY - 1, Math.max(1, kr - 2), enabled ? T.brassLit : (0xFF8A7C68 | 0))
    fillCircle(g, slotX, knobY, Math.max(1, kr - kr * 0.62), (0xFF3A2410 | 0))
    // 손잡이 팔 (위로 뻗은 황동 막대)
    if (enabled) {
      thickLine(g, slotX, knobY - kr, slotX + Math.round(w * 0.03), y + Math.round(h * 0.14), (0xFF2A1A0C | 0), 2.6)
      fillCircle(g, slotX + Math.round(w * 0.03), y + Math.round(h * 0.14), Math.max(2, kr - 1), T.brassHi)
      fillCircle(g, slotX + Math.round(w * 0.03) - 1, y + Math.round(h * 0.14) - 1, Math.max(1, kr - 3), T.brassLit)
    }
    // 글자
    var innerW = Math.round(w * 0.60)
    var innerX = x + Math.round(w * 0.08)
    drawFitCentered(g, font, label, innerX + innerW / 2, y + Math.round(h * 0.34), innerW, 1.06, enabled ? (tone === 'danger' ? (0xFFFFC8B8 | 0) : T.gold) : T.txtFaint, true)
    if (tone === 'danger' && enabled) {
      drawFitCentered(g, font, '!', innerX + innerW / 2, y + Math.round(h * 0.62), innerW, 0.9, T.redHi, true)
    }
  }

  function drawMiniSlot(g, x, y, w, h, selected) {
    if (blitTex(g, 'slot', x, y, w, h)) {
      if (selected) box(g, x, y, w, h, T.gold)
      return
    }
    vgrad(g, x, y, w, h, T.slotIn, T.slotIn2)
    box(g, x, y, w, h, selected ? T.gold : T.brassDk)
  }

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
        var col = S.enhColor(i + 1)
        vgrad(g, cxp, y, cw, h, mixColor(col, T.white, 0.35), mixColor(col, T.ink, 0.30))
        box(g, cxp, y, cw, h, mixColor(col, T.white, 0.55))
      } else {
        fillRect(g, cxp, y, cw, h, (0xFF241A12 | 0))
        box(g, cxp, y, cw, h, (0xFF3E2F20 | 0))
      }
    }
  }

  // 각인 슬롯 한 칸
  function drawSealSlot(g, font, x, y, w, h, seal, canRemove, mx, my) {
    if (seal) {
      var top = (0xFF2A3A34 | 0)
      var bot = (0xFF131E1A | 0)
      vgrad(g, x, y, w, h, top, bot)
      box(g, x, y, w, h, T.brassDk)
      fillRect(g, x + 1, y + 1, w - 2, 1, argb(70, 0x6FE3C8))
      drawItem(g, seal.icon, x + 2, y + Math.round((h - 16) / 2))
      drawStr(g, font, fitText(font, seal.name, w - 34), x + 20, y + Math.round((h - 8) / 2) - 1, T.txt, true)
      if (canRemove) {
        var bx = x + w - 12
        var by = y + Math.round((h - 8) / 2)
        if (hit(mx, my, bx - 3, by - 3, 14, 14)) fillRect(g, bx - 3, by - 3, 14, 14, T.redDk)
        drawCenterStr(g, font, '×', bx, by - 1, hit(mx, my, bx - 3, by - 3, 14, 14) ? T.white : T.txtDim, true)
      }
    } else {
      drawInset(g, x, y, w, h)
      drawStr(g, font, '빈 슬롯', x + 4, y + Math.round((h - 8) / 2), T.txtFaint, false)
    }
  }

  // 상태 문구 토스트
  function drawStatus(g, font, L, msg) {
    if (!msg) return
    var text = fitText(font, msg, L.w - 80)
    var tw = strW(font, text)
    var w = tw + 22
    var x = L.x + Math.floor((L.w - w) / 2)
    var y = L.console.y - 13
    fillRect(g, x + 1, y + 2, w, 12, (0x66000000 | 0))
    vgrad(g, x, y, w, 11, (0xFF2E2216 | 0), (0xFF120D08 | 0))
    box(g, x, y, w, 11, T.brassHi)
    fillRect(g, x + 4, y + 4, 3, 3, T.gold)
    drawStr(g, font, text, x + 10, y + 2, T.txt, true)
  }

  function drawTooltip(g, font, mx, my, sw, sh, lines) {
    var maxW = 0
    for (var i = 0; i < lines.length; i++) {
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
    fillRect(g, tx - 1, ty - 1, boxW + 2, boxH + 2, (0x70000000 | 0))
    vgrad(g, tx, ty, boxW, boxH, (0xFF2C2216 | 0), (0xFF150F0A | 0))
    box(g, tx, ty, boxW, boxH, T.brassMid)
    for (var j = 0; j < lines.length; j++) {
      drawStr(g, font, String(lines[j].text), tx + 5, ty + 4 + j * 10, (lines[j].color | 0), true)
    }
  }

  // ══════════════════════════════════════════════════════════════
  // 왼쪽 — 장비 도감 (목록 · 20칸 강화 단계 · 장비 카드)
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
    drawStr(g, font, labelTxt, r.x + 5, y + 1, T.txtDim, true)
    if (item) {
      drawRightStr(g, font, stepTxt, r.x + r.w - 5, y + 1, enh > 0 ? S.enhColor(enh) : T.txtDim, true)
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
        vgrad(g, r.x + 3, ry, r.w - 6, ROW_H - 2, (0xFF3E2E1C | 0), (0xFF241A10 | 0))
        box(g, r.x + 3, ry, r.w - 6, ROW_H - 2, T.gold)
        fillRect(g, r.x + 3, ry, 2, ROW_H - 2, T.brassHi)
      } else if (hov) {
        fillRect(g, r.x + 3, ry, r.w - 6, ROW_H - 2, argb(22, 0xF6DCA0))
      }
      drawMiniSlot(g, r.x + 5, ry + 2, 20, 20, sel)
      drawItem(g, it.itemId, r.x + 7, ry + 4)
      var nameW = r.w - 34
      var nm = fitText(font, itemName(it.itemId), nameW)
      var nameCol = it.enh > 0 ? S.enhColor(it.enh) : T.txt
      if (it.lock) nameCol = T.txtDim
      drawStr(g, font, nm, r.x + 26, ry + 1, nameCol, true)
      var sub = []
      if (it.enh > 0) sub.push('+' + it.enh)
      sub.push(it.cat === 'weapon' ? '무기' : (it.cat === 'armor' ? '방어구' : '도구'))
      if ((it.seals || []).length > 0 && nameW > 90) sub.push('◆' + it.seals.length)
      drawStr(g, font, fitText(font, sub.join(' · '), nameW), r.x + 26, ry + 11, T.txtDim, true)
      if (it.lock) {
        // 잠금 표시는 아이콘 칸 모서리에 작게 — 이름을 가리지 않게
        fillRect(g, r.x + 18, ry + 15, 8, 8, argb(235, 0x2A1A10))
        box(g, r.x + 18, ry + 15, 8, 8, T.gold)
        fillRect(g, r.x + 19, ry + 18, 5, 4, T.goldDim)
        fillRect(g, r.x + 21, ry + 16, 1, 3, T.gold)
      }
      if (pushClick) pushClick(r.x + 3, ry, r.w - 6, ROW_H - 2, 'sel:' + it.key)
      if (hov) {
        tip = []
        tip.push({ text: itemName(it.itemId), color: S.enhColor(it.enh || 0) })
        tip.push({ text: '강화 +' + (it.enh || 0) + ' · ' + (it.cat === 'weapon' ? '무기' : (it.cat === 'armor' ? '방어구' : '도구')), color: T.brassHi })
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
      fillRect(g, trackX, trackY, 2, trackH, argb(40, 0x000000))
      var thumbH = Math.max(10, Math.floor(trackH * visible / items.length))
      var travel = Math.max(1, trackH - thumbH)
      var tpos = maxScroll === 0 ? 0 : sc / maxScroll
      fillRect(g, trackX, trackY + Math.round(travel * tpos), 2, thumbH, T.brassMid)
    }
    return { tip: tip, maxScroll: maxScroll, visible: visible }
  }

  // ══════════════════════════════════════════════════════════════
  // 가운데 — 아케인·증기 코어 융합로 + 장비 + 3칸 계기판
  // ══════════════════════════════════════════════════════════════
  function drawHeroStrip(g, font, r, cells) {
    var h = Math.min(36, Math.round(r.h * 0.24))
    var y = r.y + r.h - h
    vgrad(g, r.x + 1, y, r.w - 2, h, (0xFF1E1710 | 0), (0xFF0C0805 | 0))
    fillRect(g, r.x + 1, y, r.w - 2, 1, T.brassDk)
    var n = cells.length
    var cw = Math.floor((r.w - 4) / n)
    for (var i = 0; i < n; i++) {
      var cx0 = r.x + 2 + i * cw
      if (i > 0) fillRect(g, cx0, y + 3, 1, h - 6, argb(90, 0xB08A4C))
      drawFitCentered(g, font, cells[i].label, cx0 + cw / 2, y + 3, cw - 6, 0.86, T.txtDim, true)
      drawFitCentered(g, font, cells[i].value, cx0 + cw / 2, y + 13, cw - 6, 1.08, cells[i].color, true)
      if (cells[i].value2) drawFitCentered(g, font, cells[i].value2, cx0 + cw / 2, y + 23, cw - 6, 0.86, cells[i].color2 || T.txtDim, true)
    }
    box(g, r.x + 1, y, r.w - 2, h, T.brassDk)
  }

  function drawHero(g, font, L, state, item, mx, my, pushClick) {
    var r = L.hero
    if (!blitTex(g, 'reactor', r.x, r.y, r.w, r.h)) {
      vgrad(g, r.x, r.y, r.w, r.h, (0xFF141A22 | 0), (0xFF07090C | 0))
      for (var k = 0; k < 10; k++) {
        fillCircle(g, r.x + r.w / 2, r.y + r.h * 0.5, 8 + k * 5, argb(6, 0x7FE3FF))
      }
    }
    // 위아래 비네트
    for (var vd = 0; vd < 8; vd++) {
      fillRect(g, r.x, r.y + vd * 2, r.w, 2, argb(46 - vd * 5, 0x000000))
    }
    var cx = r.x + Math.round(r.w * 0.5)
    var cy = r.y + Math.round(r.h * 0.42)
    var t = nowMs()

    if (!item) {
      drawFitCentered(g, font, '왼쪽에서 장비를 선택하세요', cx, cy - 4, r.w - 24, 1.0, T.txtDim, true)
      drawFitCentered(g, font, '인벤토리에 있는 장비가 여기에 걸립니다', cx, cy + 7, r.w - 24, 0.86, T.txtFaint, true)
      drawHeroStrip(g, font, r, [
        { label: '강화 전', value: '-', color: T.txtFaint },
        { label: '강화 후', value: '-', color: T.txtFaint },
        { label: '마력 각인', value: '-', color: T.txtFaint }
      ])
      return
    }

    var enh = item.enh || 0
    var pulse = 0.68 + 0.32 * Math.sin(t * 0.004)
    // 코어 빛 ( 장비 뒤 )
    for (var i = 5; i >= 1; i--) {
      fillCircle(g, cx, cy, Math.round(r.h * 0.14) + i * 5, argb(Math.round(11 * pulse), 0x7FE3FF))
    }
    ringCircle(g, cx, cy, Math.round(r.h * 0.20), argb(Math.round(70 * pulse), 0x7FE3FF), 1)
    ringCircle(g, cx, cy, Math.round(r.h * 0.26), argb(Math.round(38 * pulse), 0xF6DCA0), 1)

    var scale = clamp(r.h * 0.30, 2.0, 3.6)
    // 장비 아래 반짝이는 받침
    fillCircle(g, cx, cy + Math.round(scale * 8), Math.round(scale * 9), argb(60, 0x9A4A))
    drawItemScaled(g, item.itemId, cx, cy, scale)

    // 황동 명판 (장비 이름 + 강화 단계)
    var plateW = Math.min(r.w - 40, 166)
    var plateH = 20
    var px = cx - Math.round(plateW / 2)
    var py = r.y + r.h - Math.min(36, Math.round(r.h * 0.24)) - plateH - 4
    if (!blitTex(g, 'plate', px, py, plateW, plateH)) {
      bevelBox(g, px, py, plateW, plateH, T.brassMid, T.brassDk, T.brassHi)
    }
    var nmCol = enh > 0 ? S.enhColor(enh) : T.gold
    var enhTag = enh > 0 ? ('+' + enh) : ''
    var tagW = enhTag ? strW(font, enhTag) + 8 : 0
    drawFitCentered(g, font, itemName(item.itemId), cx - Math.round(tagW / 2), py + 6, plateW - 14 - tagW, 1.0, nmCol, true)
    if (enhTag) drawStr(g, font, enhTag, px + plateW - 6 - strW(font, enhTag), py + 6, nmCol, true)

    // 3칸 계기판 — 탭마다 내용이 다르다
    var b = S.bonusOf(item.cat, enh, item.seals)
    var nx = Math.min(F.MAX_ENH, enh + 1)
    var cells = []
    if (state.tab === 'enhance') {
      var statName = item.cat === 'weapon' ? '공격력' : (item.cat === 'armor' ? '방어력' : '채굴')
      var unit = item.cat === 'tool' ? '%' : ''
      var fromV = item.cat === 'weapon' ? b.atk : (item.cat === 'armor' ? b.armor : b.minePct)
      var toV = item.cat === 'weapon' ? nx * S.BONUS.ATK_PER : (item.cat === 'armor' ? nx * S.BONUS.ARMOR_PER : nx * S.BONUS.MINE_PER * 100)
      cells.push({ label: '강화 전', value: statName + ' +' + pct2(fromV) + unit, color: T.txt })
      cells.push({ label: '강화 후', value: '+' + pct2(toV) + unit, color: S.enhColor(nx) })
      var sealNames = []
      for (var si = 0; si < (item.seals || []).length; si++) {
        var sd0 = S.sealById(item.seals[si])
        if (sd0) sealNames.push(sd0.short)
      }
      cells.push({ label: '마력 각인', value: sealNames.length ? sealNames.join(' · ') : '없음', color: sealNames.length ? (0xFF9BF0DA | 0) : T.txtFaint })
    } else if (state.tab === 'disassemble') {
      var sal = S.salvageList(item.itemId, enh, item.seals)
      var top0 = sal.items.length > 0 ? itemName(sal.items[0].id) : '-'
      cells.push({ label: '분해 결과', value: '재료 ' + sal.items.length + '종', color: T.txt })
      cells.push({ label: '경험치', value: '+' + sal.xp, color: T.green })
      cells.push({ label: '첫 재료', value: top0, color: T.brassHi })
    } else if (state.tab === 'lock') {
      cells.push({ label: '잠금 상태', value: item.lock ? '잠김' : '열림', color: item.lock ? T.redHi : T.green })
      cells.push({ label: '강화 단계', value: '+' + enh, color: S.enhColor(enh) })
      cells.push({ label: '각인', value: (item.seals || []).length + ' / ' + F.MAX_SEALS, color: T.mint })
    } else {
      for (var s2 = 0; s2 < F.MAX_SEALS; s2++) {
        var sid = (item.seals || [])[s2] || ''
        var seal2 = S.sealById(sid)
        cells.push({ label: '슬롯' + (s2 + 1), value: seal2 ? seal2.short : '비어 있음', color: seal2 ? T.mint : T.txtFaint })
      }
      cells.push({ label: '남은 슬롯', value: String(Math.max(0, F.MAX_SEALS - (item.seals || []).length)), color: T.gold })
    }
    drawHeroStrip(g, font, r, cells)
    box(g, r.x, r.y, r.w, r.h, T.brassDk)
    box(g, r.x + 1, r.y + 1, r.w - 2, r.h - 2, argb(80, 0xB08A4C))

    // 마력 각인 플래시 (각인 탭)
    if (state.flash) {
      var el = t - state.flash.t0
      if (el >= 0 && el < ANIM.FLASH_MS) {
        var fp = clamp(el / ANIM.FLASH_MS, 0, 1)
        for (var fi = 0; fi < 3; fi++) {
          var rp = (fp + fi * 0.25) % 1
          ringCircle(g, cx, cy, Math.round(10 + rp * r.h * 0.44), argb(Math.round(170 * (1 - rp)), fi % 2 === 0 ? FX.mintRGB : FX.violetRGB), 1)
        }
        if (el < 180) fillRect(g, r.x + 2, r.y + 2, r.w - 4, r.h - 4, argb(Math.round(120 * (1 - el / 180)), FX.violetRGB))
        drawFitCentered(g, font, '마력 각인 중...', cx, cy + Math.round(r.h * 0.30), r.w - 20, 1.0, T.mint, true)
      }
    }
  }

  // ══════════════════════════════════════════════════════════════
  // 오른쪽 — 마력 계기판 / 회수 목록 / 잠금 / 각인 목록
  // ══════════════════════════════════════════════════════════════
  function drawInstrument(g, font, L, state, item, mx, my, pushClick) {
    var r = L.right
    drawPanel(g, r)

    if (state.tab === 'disassemble') {
      var y0 = drawPanelHead(g, font, r, '회수 재료', '')
      if (!item) return
      var sal = S.salvageList(item.itemId, item.enh, item.seals)
      var yy = y0 + 2
      for (var i = 0; i < sal.items.length && i < 6; i++) {
        drawItem(g, sal.items[i].id, r.x + 2, yy)
        drawStr(g, font, fitText(font, itemName(sal.items[i].id), r.w - 34), r.x + 20, yy + 3, T.txt, true)
        drawRightStr(g, font, '×' + sal.items[i].n, r.x + r.w - 3, yy + 3, T.brassHi, true)
        yy += 16
      }
      yy += 3
      drawStr(g, font, '경험치 +' + sal.xp, r.x + 4, yy, T.green, true)
      yy += 13
      drawStr(g, font, '재료로 회수', r.x + 4, yy, T.txtDim, true)
      return
    }

    if (state.tab === 'lock') {
      var y1 = drawPanelHead(g, font, r, '잠금', item && item.lock ? '잠김' : '열림')
      if (!item) return
      drawStr(g, font, item.lock ? '잠겨 있음' : '열려 있음', r.x + 4, y1 + 2, item.lock ? T.redHi : T.green, true)
      var msg = item.lock
        ? ['이 장비는 잠김.', '강화·분해 막힘.']
        : ['잠그면 이 장비는', '강화·분해 금지.']
      for (var li = 0; li < msg.length; li++) {
        drawStr(g, font, msg[li], r.x + 4, y1 + 17 + li * 12, T.txtDim, true)
      }
      var ly = y1 + 17 + msg.length * 12 + 4
      fillRect(g, r.x + 4, ly, r.w - 8, 1, argb(90, 0xB08A4C))
      ly += 4
      var lockRows = ['강화', '분해', '마력 각인']
      for (var lr = 0; lr < lockRows.length; lr++) {
        var blocked = item.lock
        drawStr(g, font, blocked ? '×' : '·', r.x + 5, ly + lr * 11, blocked ? T.red : T.green, true)
        drawStr(g, font, lockRows[lr] + (blocked ? ' 막힘' : ' 가능'), r.x + 14, ly + lr * 11, blocked ? T.txtDim : T.txt, true)
      }
      return
    }

    if (state.tab === 'magic') {
      var y2 = drawPanelHead(g, font, r, '각인 목록', item ? (item.cat === 'weapon' ? '무기' : (item.cat === 'armor' ? '방어구' : '도구')) : '')
      if (!item) return
      var seals = S.sealsFor(item.cat)
      var rowH = 26
      var visible = Math.max(1, Math.floor((r.y + r.h - 6 - y2) / rowH))
      var maxScroll = Math.max(0, seals.length - visible)
      var sc = clampInt(state.sealScroll, 0, maxScroll)
      var owned = item.seals || []
      var has = false
      for (var a0 = 0; a0 < owned.length; a0++) if (owned[a0] === state.selSeal) has = true
      for (var s = 0; s < visible; s++) {
        var idx = sc + s
        if (idx >= seals.length) break
        var seal = seals[idx]
        var ry = y2 + s * rowH
        var sel = state.selSeal === seal.id
        var hov = hit(mx, my, r.x + 3, ry, r.w - 6, rowH - 2)
        if (sel) {
          vgrad(g, r.x + 3, ry, r.w - 6, rowH - 2, (0xFF2E3A34 | 0), (0xFF16201C | 0))
          box(g, r.x + 3, ry, r.w - 6, rowH - 2, T.mint)
        } else if (hov) {
          fillRect(g, r.x + 3, ry, r.w - 6, rowH - 2, argb(20, 0x6FE3C8))
        }
        drawMiniSlot(g, r.x + 5, ry + 3, 18, 18, sel)
        drawItem(g, seal.icon, r.x + 6, ry + 4)
        var isOwned = false
        for (var b0 = 0; b0 < owned.length; b0++) if (owned[b0] === seal.id) isOwned = true
        drawStr(g, font, fitText(font, seal.short, r.w - 30), r.x + 26, ry + 2, isOwned ? T.txtFaint : T.txt, true)
        drawStr(g, font, seal.crystals + '결정 · ' + seal.xp + 'Lv', r.x + 26, ry + 12, T.txtDim, true)
        if (pushClick) pushClick(r.x + 3, ry, r.w - 6, rowH - 2, 'seal:' + seal.id)
      }
      if (maxScroll > 0) {
        drawStr(g, font, sc < maxScroll ? '▼' : '', r.x + r.w - 10, r.y + r.h - 12, T.brassHi, true)
      }
      return
    }

    // ── 강화 탭 — 마력 각인 계기판 ──
    var y3 = drawPanelHead(g, font, r, '마력 계기판', '')
    if (!item) return
    var slotH = 20
    for (var k2 = 0; k2 < F.MAX_SEALS; k2++) {
      var sid2 = (item.seals || [])[k2] || ''
      drawSealSlot(g, font, r.x + 3, y3 + k2 * (slotH + 2), r.w - 6, slotH, S.sealById(sid2), false, mx, my)
    }
    var yy2 = y3 + F.MAX_SEALS * (slotH + 2) + 2
    fillRect(g, r.x + 4, yy2, r.w - 8, 1, argb(90, 0xB08A4C))
    yy2 += 3
    drawStr(g, font, '장비 효과', r.x + 4, yy2, T.txtDim, true)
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
    for (var e = 0; e < eff.length && e < 4; e++) {
      fillRect(g, r.x + 5, yy2 + 3, 2, 2, T.gold)
      drawStr(g, font, fitText(font, eff[e], r.w - 16), r.x + 10, yy2, T.txt, true)
      yy2 += 9
    }
    // 아래 경고
    var o0 = null
    try { o0 = S.odds(item.enh, state.protectOn, state.luckOn, state.downProtectOn) } catch (e4) { o0 = null }
    var wy = r.y + r.h - 15
    var warnTxt = ''
    var warnCol = T.green
    if (item.lock) { warnTxt = '잠김 — 강화 불가'; warnCol = T.red }
    else if (o0 && o0.destroy > 0) { warnTxt = '파괴 ' + o0.destroy + '% 주의'; warnCol = T.redHi }
    else if (o0 && o0.down > 0) { warnTxt = '하락 ' + o0.down + '%'; warnCol = T.amber }
    else { warnTxt = '안전 구간'; warnCol = T.green }
    drawInset(g, r.x + 3, wy - 2, r.w - 6, 12)
    drawStr(g, font, warnTxt, r.x + 5, wy + 1, warnCol, true)
  }

  // ══════════════════════════════════════════════════════════════
  // 하단 전폭 집중 강화 콘솔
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

    if (state.tab === 'enhance') {
      drawConsoleEnhance(g, font, c, G0, state, item, mx, my, pushClick)
    } else if (state.tab === 'disassemble') {
      drawConsoleDisassemble(g, font, c, G0, state, item, mx, my, pushClick)
    } else if (state.tab === 'lock') {
      drawConsoleLock(g, font, c, G0, state, item, mx, my, pushClick)
    } else {
      drawConsoleMagic(g, font, c, G0, state, item, mx, my, pushClick)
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

    // 1) 원형 압력계 — 성공 확률
    var gx = G0.x0 + Math.round(G0.gw / 2)
    var gy = G0.y0 + Math.round(G0.ch / 2)
    drawGauge(g, font, gx, gy, G0.gw, o.succ, String(o.succ) + '%')

    // 2) 4분할 타일
    var tx = G0.x0 + G0.gw + 4
    var th = G0.ch
    var tw = G0.tileW
    drawOddsTile(g, font, tx, G0.y0, tw, th, '성공', o.succ, 0x6ED49A, 'up', false)
    drawOddsTile(g, font, tx + tw + 2, G0.y0, tw, th, '유지', o.stay, 0xC6CEDC, 'same', false)
    drawOddsTile(g, font, tx + (tw + 2) * 2, G0.y0, tw, th, '하락', o.down, 0xF0C04A, 'down', o.down <= 0)
    drawOddsTile(g, font, tx + (tw + 2) * 3, G0.y0, tw, th, '파괴', o.destroy, 0xE0503A, 'x', o.destroy <= 0)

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
    drawStr(g, font, gt, mx0 + 16, rowY + 3, adminFree ? (0xFF9BE3B4 | 0) : (haveGold >= cost.gold ? T.green : T.red), true)
    drawItem(g, F.ITEM_STONE, mx0 + 2, rowY + 16)
    var stTxt = adminFree ? '무료' : (haveStone + ' / ' + cost.stones)
    drawStr(g, font, stTxt, mx0 + 16, rowY + 19, adminFree ? (0xFF9BE3B4 | 0) : (haveStone >= cost.stones ? T.green : T.red), true)

    // 4) 쐬트 3종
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
    var textW = G0.cw - G0.levW - 10
    drawStr(g, font, '고르를 돌린 뒤에는 되돌릴 수 없습니다', G0.x0 + 4, G0.y0 + 4, T.redHi, true)
    drawStr(g, font, '분해하면 장비가 사라지고 강화·각인도 함께 사라집니다', G0.x0 + 4, G0.y0 + 15, T.txtDim, true)
    if (item) {
      var sal = S.salvageList(item.itemId, item.enh, item.seals)
      var ix = G0.x0 + 4
      var iy = G0.y0 + 30
      for (var i = 0; i < sal.items.length && i < 5; i++) {
        drawItem(g, sal.items[i].id, ix, iy)
        drawStr(g, font, '×' + sal.items[i].n, ix + 17, iy + 4, T.brassHi, true)
        ix += 38
      }
      drawStr(g, font, '경험치 +' + sal.xp, ix + 2, iy + 4, T.green, true)
    }
    var can = !!item && !item.lock && !animBusy(state)
    drawLeverSlot(g, font, c, G0, '분해하기', can, 'danger', mx, my, pushClick, 'disassemble')
  }

  function drawConsoleLock(g, font, c, G0, state, item, mx, my, pushClick) {
    var locked = !!(item && item.lock)
    drawStr(g, font, locked ? '잠금 중 — 강화·분해가 막힙니다' : '잠그면 실수로 강화·분해하지 않습니다', G0.x0 + 4, G0.y0 + 6, locked ? T.redHi : T.txt, true)
    drawStr(g, font, '잠금 상태', G0.x0 + 4, G0.y0 + 22, T.txtDim, true)
    drawStr(g, font, locked ? '잠김' : '열림', G0.x0 + 52, G0.y0 + 22, locked ? T.red : T.green, true)
    var can = !!item && !animBusy(state)
    drawLeverSlot(g, font, c, G0, locked ? '잠금 해제' : '잠그기', can, locked ? 'cyan' : 'gold', mx, my, pushClick, locked ? 'unlock' : 'lock')
  }

  function drawConsoleMagic(g, font, c, G0, state, item, mx, my, pushClick) {
    var seal = S.sealById(state.selSeal)
    var needC = seal ? seal.crystals : 0
    var needX = seal ? seal.xp : 0
    var adminFree = !!state.freeMode
    var haveC = crystalTotal(state)
    var haveX = Math.floor(state.xp || 0)
    var col = G0.x0 + 4
    drawItem(g, F.ITEM_CRYSTAL, col, G0.y0 + 6)
    drawStr(g, font, '마력 결정', col + 18, G0.y0 + 3, T.txtDim, true)
    drawStr(g, font, adminFree ? '무료' : (haveC + ' / ' + needC), col + 18, G0.y0 + 13, adminFree ? (0xFF9BE3B4 | 0) : (haveC >= needC ? T.green : T.red), true)
    drawItem(g, 'minecraft:experience_bottle', col + 84, G0.y0 + 6)
    drawStr(g, font, '경험치', col + 102, G0.y0 + 3, T.txtDim, true)
    drawStr(g, font, adminFree ? '무료' : (haveX + ' / ' + needX), col + 102, G0.y0 + 13, adminFree ? (0xFF9BE3B4 | 0) : (haveX >= needX ? T.green : T.red), true)
    drawStr(g, font, seal ? fitText(font, '선택: ' + seal.name, G0.cw - G0.levW - 200) : '오른쪽에서 각인을 고르세요', col + 168, G0.y0 + 8, seal ? T.gold : T.txtFaint, true)
    var can = !!item && !item.lock && !!seal && !animBusy(state)
    drawLeverSlot(g, font, c, G0, '각인하기', can, 'cyan', mx, my, pushClick, 'sealApply')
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

  function newForgeState(d, tab) {
    var mode = nbtStr(d, 'mode')
    var startTab = tab || (mode === 'enchant' ? 'magic' : 'enhance')
    return {
      mode: mode === 'enchant' ? 'enchant' : 'anvil',
      tab: startTab,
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
      freeMode: nbtBool(d, 'freeAdmin'),
      lastOutcome: nbtStr(d, 'outcome'),
      lastFrom: nbtNum(d, 'from', -1),
      lastTo: nbtNum(d, 'to', -1),
      selKey: '',
      selSeal: '',
      selSlot: 0,
      protectOn: false,
      downProtectOn: false,
      luckOn: false,
      confirm: false,
      msg: nbtStr(d, 'msg'),
      listScroll: 0,
      sealScroll: 0,
      animState: 'idle',
      stage: null,
      flash: null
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

  function tickFx(state, t) {
    if (!state) return
    if (state.flash && (t - state.flash.t0) >= ANIM.FLASH_MS) state.flash = null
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

  function crystalTotal(st) {
    return Number(st.crystals || 0) + Math.floor(Number(st.crystalSub || 0) / F.SUB_CRYSTAL_N)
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

  // 각인 한 번에 모자란 것들
  function sealLack(st, seal) {
    var lack = []
    if (!st || !seal) return lack
    if (crystalTotal(st) < seal.crystals) lack.push('마력 결정 ' + (seal.crystals - crystalTotal(st)) + '개 부족')
    if (Math.floor(Number(st.xp || 0)) < seal.xp) lack.push('경험치 ' + (seal.xp - Math.floor(Number(st.xp || 0))) + '레벨 부족')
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
  // 화면 하나 — 탭 4종 (강화 · 분해 · 잠금 · 마력 각인)
  // ══════════════════════════════════════════════════════════════
  var activeForge = null

  function openForgeScreen(state, data) {
    var scr = null

    function doAction(st, action) {
      if (!action || action === 'none') return
      if (action.indexOf('tab:') === 0) {
        if (animBusy(st)) return
        st.tab = action.substring(4)
        st.msg = ''
        st.confirm = false
        return
      }
      if (action.indexOf('sel:') === 0) {
        if (animBusy(st)) return
        st.selKey = action.substring(4)
        st.selSeal = ''
        st.msg = ''
        st.confirm = false
        return
      }
      if (action.indexOf('seal:') === 0) {
        st.selSeal = action.substring(5)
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
      if (action === 'unseal') {
        if (!sel || animBusy(st)) return
        try { mc.player.sendData('forge:unseal', { key: sel.key, item: sel.itemId, slot: st.selSlot }) } catch (e4) {}
        return
      }
      if (action === 'sealApply') {
        if (!sel || !st.selSeal || animBusy(st)) return
        if (sel.lock) { st.msg = '잠긴 장비입니다. 잠금 탭에서 먼저 풀어 주세요.'; return }
        var sealNow = S.sealById(st.selSeal)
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
        try { mc.player.sendData('forge:seal', { key: sel.key, item: sel.itemId, seal: st.selSeal, slot: st.selSlot }) } catch (e5) { okSeal = false }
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
        tickFx(st, now)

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
        var w1 = strW(font, moneyTxt) + 21
        var stoneTxt = String(st.stones + Math.floor(st.stoneSub / F.SUB_STONE_N))
        var w2 = strW(font, stoneTxt) + 21
        drawChip(g, font, right - w1, chipY, null, moneyTxt, (0xFFF3D98A | 0), true)
        drawChip(g, font, right - w1 - 3 - w2, chipY, F.ITEM_STONE, stoneTxt, T.txt)
        drawAdminBadge(g, font, L, st, now)
        var closeHov = hit(mx, my, closeX, closeY, 16, 16)
        drawClose(g, font, closeX, closeY, closeHov)
        clicks.push({ x: closeX, y: closeY, w: 16, h: 16, action: 'close' })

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
              if (act === 'close') { mc.setScreen(null); return true }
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
        if (state.tab === 'magic' && hit(mx, my, L.right.x, L.right.y, L.right.w, L.right.h)) {
          state.sealScroll = Math.max(0, state.sealScroll + (sy < 0 ? 1 : -1))
          return true
        }
        return false
      },

      keyPressed(keyCode, scanCode, modifiers) {
        if (keyCode === 256) {
          if (state.stage) { stageEsc(state); return true }
          mc.setScreen(null)
          return true
        }
        return this.super$keyPressed(keyCode, scanCode, modifiers)
      },

      isPauseScreen() { return false }
    }, Text.of('장비 강화'))

    try { scr.__forgeState = state } catch (eS) {}
    try { scr.__forgeMode = state.mode } catch (eM) {}
    return scr
  }

  function openForge(state, data) {
    var scr = openForgeScreen(state, data)
    mc.setScreen(scr)
    activeForge = scr
  }

  // ══════════════════════════════════════════════════════════════
  // 패킷 — 서버 v6 은 anvil / enchant 두 종류로 보낸다.
  //   한 창에서 받는다: enchant 응답은 마력 각인 탭 결과다.
  // ══════════════════════════════════════════════════════════════
  NetworkEvents.dataReceived('forge:open_anvil', event => safe('open_anvil', () => {
    var d = event.data
    var patch = newForgeState(d, null)
    if (activeForge && mc.screen === activeForge) {
      applyAnvilPatch(activeForge, patch)
      return
    }
    openForge(patch, d)
  }))

  NetworkEvents.dataReceived('forge:open_enchant', event => safe('open_enchant', () => {
    var d = event.data
    var patch = newForgeState(d, 'magic')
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
    // 탭은 사용자가 고른 것을 유지한다. 마력 각인 응답이면 각인 탭으로 맞춘다.
    if (patch.mode === 'enchant') st.tab = 'magic'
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

  console.info('[Forge] 클라이언트 v12 준비 완료 (스팀펑크 3D 코어 융합로 · 탭 4종 · 하단 강화 콘솔 · 5타 단조)')
})()
