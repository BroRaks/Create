// kubejs/client_scripts/InvSee_Client_v1.js
// v3 (2027-01-01) — 모노 다크 글래스 리뉴얼 (RS-A · PF-C · AT-B v2 디자인 언어)
// ══════════════════════════════════════════════════════════════════════
//  인벤토리 조회·수정 — 화면 (모노 다크 글래스 · invsee_glass)
//  탭: 인벤토리 / 엔더상자 · 왼쪽 갑옷·보조손 · 오른쪽 악세서리(Curios)
//  아래: 내 인벤토리. 클릭 선택→놓기, 드래그, 우클릭 절반/1개, Shift 빠른 이동.
//  필요: startup InvSee_Shared_v1.js · Mail_Shared_v1.js(표시용 아이템)
//
//  화면 구성 (모노 다크 글래스 — 반투명 옵시디언 유리 + 1px 하이라이트 보더 · 독립 창)
//    창      옵시디언 유리 (12,13,17 · 90%) · 흰 1px 하이라이트 보더 22% · 안쪽 헤어라인
//    카드    갑옷 / 대상(엔더상자) / 악세서리 — 한 단계 밝은 유리 (17,19,24 · 76%)
//            내 인벤토리 — 에메랄드 틴트의 밝은 유리 (20,27,30 · 84% · 에메랄드 보더 30%)
//    포인트  에메랄드 #34D399 (활성 탭·선택·온라인·내 인벤토리) · 골드 #F0C878 (조회 대상·악세서리)
//            레드 #FF7A70 (오류 · 닫기 호버)
//    글자    #F2F5FA / #AEB8C6 / #7C8796
//    슬롯    들어간 옵시디언 홈 · 핫바는 한 단계 진한 홈 · 호버 = 흰 유리 · 선택 = 에메랄드
//    헤더    눈 아이콘(골드) + 대상 이름 + [✓ 온라인]/[오프라인] 알약 · 새로고침(고스트) · 닫기
//    탭      선택 = 에메랄드 유리 + 흰 글자(+ 에메랄드 다이아) · 비선택 = 고스트 유리 + 회색 글자
//    툴팁    짙은 옵시디언 유리 카드 (등급색 이름 · 인챈트 하늘색 · 내구도 막대)
//
//  텍스처: invsee_glass/ 전용 (논리 px×2 PNG · 9조각은 4×corner px)
//    win9·card·cardMe·slot·slotHot·slotHov·slotSel·tabOn/tabOff/tabHov·pillOn/pillOff·
//    btnGhost/btnGhostHov·closeC/closeCHov·tipBg·glow·icons.png 아틀라스(Phosphor 7종, 셰이더 색 틴트)
//    텍스처가 없거나 blit 이 실패하면 그 조각만 fill 그리기로 폴백한다 (검정 뭉개짐 방지)
//
//  KubeJS Rhino 1.21.1 규칙
//    · 변수는 전부 var (블록 안 선언 금지) · 8자리 색은 | 0
//    · 모든 blit 은 rawBlit 하나를 거친다 — RenderSystem.enableBlend() · defaultBlendFunc() ·
//      setShaderColor(1,1,1,1) → (틴트 있으면 setShaderColor) → g.blit(11인자) → finally 복원
//    · drawString 은 6인자 명시 시그니처 + 폴백 · g.fill 은 끝점 → fillRect(g, x, y, w, h, col) 로만
//    · 동작(선택/이동 · 드래그 · 우클릭 · Shift · 스크롤 · 툴팁 · 상태 · 주기 새로고침)은 v2 그대로
// ══════════════════════════════════════════════════════════════════════
(() => {
  var IS = global.InvSee
  if (!IS) {
    console.error('[인벤토리] startup_scripts/InvSee_Shared_v1.js 가 없습니다. 게임을 재시작하세요.')
    return
  }
  var Mail = global.Mail || null
  var CH = IS.CH
  var McMinecraft = Java.loadClass('net.minecraft.client.Minecraft')
  var McScreen = Java.loadClass('net.minecraft.client.gui.screens.Screen')
  var mc = McMinecraft.getInstance()
  var logTag = '[인벤토리] '
  var RenderSysCls = null
  try { RenderSysCls = Java.loadClass('com.mojang.blaze3d.systems.RenderSystem') } catch (eRS) { RenderSysCls = null }
  var McRL = null
  try { McRL = Java.loadClass('net.minecraft.resources.ResourceLocation') } catch (eRL) { McRL = null }

  var logged = {}
  function logOnce(what, err) {
    var k = what + ':' + String(err)
    if (logged[k]) return
    logged[k] = true
    try { console.error(logTag + what + ': ' + err) } catch (e0) {}
  }
  function safe(label, fn) {
    try { return fn() } catch (e) {
      try { console.error(logTag + label + ': ' + e) } catch (e2) {}
      return undefined
    }
  }
  function nowMs() { try { return Number(Date.now()) || 0 } catch (e) { return 0 } }
  function clampInt(v, lo, hi) {
    var n = Math.floor(Number(v) || 0)
    return n < lo ? lo : (n > hi ? hi : n)
  }
  function hit(mx, my, x, y, w, h) { return mx >= x && mx < x + w && my >= y && my < y + h }

  // ══════════════════════════════════════════════════════════════
  //  텍스처 — kubejs/assets/kubejs/textures/gui/invsee_glass/
  //    size = 실제 PNG px · corner = 9조각 모서리 논리 px (텍스처 한 변 = 4×corner px = 2×corner 논리)
  //    InvSee_Client_v1.js 의 TEXDEF(size · corner) · ICON_IDX 는 invsee_glass_art/build_textures.py 와 맞춰야 한다
  // ══════════════════════════════════════════════════════════════
  var IG = 'kubejs:textures/gui/invsee_glass/'
  var TEXDEF = {
    win9: { path: IG + 'win9.png', size: [48, 48], corner: 12 },
    card: { path: IG + 'card.png', size: [36, 36], corner: 9 },
    cardMe: { path: IG + 'cardme.png', size: [36, 36], corner: 9 },
    slot: { path: IG + 'slot.png', size: [20, 20], corner: 5 },
    slotHot: { path: IG + 'slothot.png', size: [20, 20], corner: 5 },
    slotHov: { path: IG + 'slothov.png', size: [20, 20], corner: 5 },
    slotSel: { path: IG + 'slotsel.png', size: [20, 20], corner: 5 },
    tabOn: { path: IG + 'tabon.png', size: [24, 24], corner: 6 },
    tabOff: { path: IG + 'taboff.png', size: [24, 24], corner: 6 },
    tabHov: { path: IG + 'tabhov.png', size: [24, 24], corner: 6 },
    pillOn: { path: IG + 'pillon.png', size: [28, 28], corner: 7 },
    pillOff: { path: IG + 'pilloff.png', size: [28, 28], corner: 7 },
    btnGhost: { path: IG + 'btnghost.png', size: [32, 32], corner: 8 },
    btnGhostHov: { path: IG + 'btnghosthov.png', size: [32, 32], corner: 8 },
    closeC: { path: IG + 'closec.png', size: [32, 32], corner: 8 },
    closeCHov: { path: IG + 'closechov.png', size: [32, 32], corner: 8 },
    tipBg: { path: IG + 'tipbg.png', size: [32, 32], corner: 8 },
    glow: { path: IG + 'glow.png', size: [128, 128], corner: 0 },
    icons: { path: IG + 'icons.png', size: [448, 64], corner: 0 }
  }
  // icons.png 칸 순서 — build_textures.py 의 ICONS 와 같아야 한다
  var ICON_IDX = { refresh: 0, close: 1, eye: 2, me: 3, target: 4, curio: 5, check: 6 }
  var ICON_CELL = 64
  var ICON_COUNT = 7
  var TX = { tried: false, map: {} }

  function txRl(path) {
    try {
      if (!McRL) return null
      if (typeof McRL.parse === 'function') return McRL.parse(path)
      if (typeof McRL.fromNamespaceAndPath === 'function') return McRL.fromNamespaceAndPath('kubejs', path.substring('kubejs:'.length))
      return new McRL(path)
    } catch (e) { return null }
  }

  function resPresent(rm, rl) {
    try {
      var res = rm.getResource(rl)
      return !!(res && (typeof res.isPresent === 'function' ? res.isPresent() : true))
    } catch (e) { return false }
  }

  function txInit() {
    if (TX.tried) return
    TX.tried = true
    try {
      var rm = null
      try { rm = mc.getResourceManager() } catch (eRm) { rm = null }
      if (!rm) { TX.tried = false; return }
      for (var k in TEXDEF) {
        if (!Object.prototype.hasOwnProperty.call(TEXDEF, k)) continue
        try {
          var rl = txRl(TEXDEF[k].path)
          if (rl && resPresent(rm, rl)) TX.map[k] = rl
        } catch (e1) {}
      }
    } catch (e2) {}
  }

  // ── 블렌드 가드 — 모든 blit 은 rawBlit 하나로 ─────────────────
  function blendBegin() {
    var prev = null
    if (!RenderSysCls) return prev
    try {
      var c = RenderSysCls.getShaderColor()
      if (c && c.length >= 4) prev = [Number(c[0]), Number(c[1]), Number(c[2]), Number(c[3])]
    } catch (eC) { prev = null }
    try { RenderSysCls.enableBlend() } catch (eB) { logOnce('blend', eB) }
    try { RenderSysCls.defaultBlendFunc() } catch (eF) {}
    try { RenderSysCls.setShaderColor(1, 1, 1, 1) } catch (eS) {}
    return prev
  }
  function blendEnd(prev) {
    if (!RenderSysCls) return
    try {
      if (prev && prev.length >= 4) RenderSysCls.setShaderColor(prev[0], prev[1], prev[2], prev[3])
      else RenderSysCls.setShaderColor(1, 1, 1, 1)
    } catch (e0) {}
    try { RenderSysCls.enableBlend() } catch (e1) {}
    try { RenderSysCls.defaultBlendFunc() } catch (e2) {}
  }

  // 11인자 blit + 틴트(셰이더 색 배율) — 전후 블렌드·셰이더 색을 강제하고 finally 로 되돌린다
  function rawBlit(g, rl, dx, dy, dw, dh, u, v, uw, vh, twx, thx, tr, tg, tb, ta) {
    if (!rl) return false
    dx = Math.round(dx); dy = Math.round(dy); dw = Math.round(dw); dh = Math.round(dh)
    if (dw <= 0 || dh <= 0 || !(uw > 0) || !(vh > 0)) return true
    var prev = blendBegin()
    try {
      if (RenderSysCls && (tr !== 1 || tg !== 1 || tb !== 1 || ta !== 1)) {
        RenderSysCls.setShaderColor(tr, tg, tb, ta)
      }
      g.blit(rl, dx, dy, dw, dh, u, v, uw, vh, twx, thx)
      return true
    } catch (e) {
      logOnce('blit', e)
      return false
    } finally {
      blendEnd(prev)
    }
  }

  // 파일 전체 blit (틴트 = 0..1 배율) — key 의 실제 PNG 크기를 그대로 쓴다
  function txFull(g, key, x, y, w, h, tr, tg, tb, ta) {
    if (!TX.tried) txInit()
    var rl = TX.map[key]
    var def = TEXDEF[key]
    if (!rl || !def) return false
    return rawBlit(g, rl, x, y, w, h, 0, 0, def.size[0], def.size[1], def.size[0], def.size[1],
      tr === undefined ? 1 : tr, tg === undefined ? 1 : tg, tb === undefined ? 1 : tb, ta === undefined ? 1 : ta)
  }

  // 9조각 — 모서리 C 논리 px 고정 · 가운데는 텍스처 중심 2px 를 늘린다
  function txNine(g, key, x, y, w, h, tr, tg, tb, ta) {
    if (!TX.tried) txInit()
    var rl = TX.map[key]
    var def = TEXDEF[key]
    if (!rl || !def || !def.corner) return false
    var r2 = tr === undefined ? 1 : tr
    var g2 = tg === undefined ? 1 : tg
    var b2 = tb === undefined ? 1 : tb
    var a2 = ta === undefined ? 1 : ta
    x = Math.round(x); y = Math.round(y); w = Math.round(w); h = Math.round(h)
    if (w <= 0 || h <= 0) return true
    var twx = def.size[0]
    var thx = def.size[1]
    var C = def.corner
    var cs = Math.round(twx / 2)
    var mx0 = Math.round(twx / 2) - 1
    var my0 = Math.round(thx / 2) - 1
    if (w <= C * 2 && h <= C * 2) {
      return rawBlit(g, rl, x, y, w, h, 0, 0, twx, thx, twx, thx, r2, g2, b2, a2)
    }
    if (h <= C * 2) {
      var midW1 = w - C * 2
      if (!rawBlit(g, rl, x, y, C, h, 0, 0, cs, thx, twx, thx, r2, g2, b2, a2)) return false
      if (!rawBlit(g, rl, x + w - C, y, C, h, twx - cs, 0, cs, thx, twx, thx, r2, g2, b2, a2)) return false
      if (midW1 > 0) {
        if (!rawBlit(g, rl, x + C, y, midW1, h, mx0, 0, 2, thx, twx, thx, r2, g2, b2, a2)) return false
      }
      return true
    }
    if (w <= C * 2) {
      var midH1 = h - C * 2
      if (!rawBlit(g, rl, x, y, w, C, 0, 0, twx, cs, twx, thx, r2, g2, b2, a2)) return false
      if (!rawBlit(g, rl, x, y + h - C, w, C, 0, thx - cs, twx, cs, twx, thx, r2, g2, b2, a2)) return false
      if (midH1 > 0) {
        if (!rawBlit(g, rl, x, y + C, w, midH1, 0, my0, twx, 2, twx, thx, r2, g2, b2, a2)) return false
      }
      return true
    }
    var midW = w - C * 2
    var midH = h - C * 2
    if (!rawBlit(g, rl, x, y, C, C, 0, 0, cs, cs, twx, thx, r2, g2, b2, a2)) return false
    if (!rawBlit(g, rl, x + w - C, y, C, C, twx - cs, 0, cs, cs, twx, thx, r2, g2, b2, a2)) return false
    if (!rawBlit(g, rl, x, y + h - C, C, C, 0, thx - cs, cs, cs, twx, thx, r2, g2, b2, a2)) return false
    if (!rawBlit(g, rl, x + w - C, y + h - C, C, C, twx - cs, thx - cs, cs, cs, twx, thx, r2, g2, b2, a2)) return false
    if (!rawBlit(g, rl, x + C, y, midW, C, mx0, 0, 2, cs, twx, thx, r2, g2, b2, a2)) return false
    if (!rawBlit(g, rl, x + C, y + h - C, midW, C, mx0, thx - cs, 2, cs, twx, thx, r2, g2, b2, a2)) return false
    if (!rawBlit(g, rl, x, y + C, C, midH, 0, my0, cs, 2, twx, thx, r2, g2, b2, a2)) return false
    if (!rawBlit(g, rl, x + w - C, y + C, C, midH, twx - cs, my0, cs, 2, twx, thx, r2, g2, b2, a2)) return false
    return rawBlit(g, rl, x + C, y + C, midW, midH, mx0, my0, 2, 2, twx, thx, r2, g2, b2, a2)
  }

  // 색 틴트 파일 blit — col 은 0xAARRGGBB, am 은 추가 알파 배율
  function txTint(g, key, x, y, w, h, col, am) {
    var c = rgbOf(col)
    var a = (c.a / 255) * (am === undefined ? 1 : am)
    return txFull(g, key, x, y, w, h, c.r / 255, c.g / 255, c.b / 255, a)
  }

  // 아이콘 아틀라스 — 가운데(cx,cy) 기준 size 정사각형
  function txIcon(g, name, cx, cy, size, col, am) {
    var idx = ICON_IDX[name]
    if (idx === undefined) return false
    if (!TX.tried) txInit()
    var rl = TX.map.icons
    if (!rl) return false
    var c = rgbOf(col)
    var a = (c.a / 255) * (am === undefined ? 1 : am)
    return rawBlit(g, rl, cx - size / 2, cy - size / 2, size, size, idx * ICON_CELL, 0,
      ICON_CELL, ICON_CELL, ICON_CELL * ICON_COUNT, ICON_CELL, c.r / 255, c.g / 255, c.b / 255, a)
  }

  // 방사형 글로우 — 가운데(cx,cy) 기준 size 정사각형
  function txGlow(g, cx, cy, size, col, am) {
    return txTint(g, 'glow', cx - size / 2, cy - size / 2, size, size, col, am)
  }

  // ══════════════════════════════════════════════════════════════
  // 색 · 그리기 도구 — 모노 다크 글래스 (어두운 옵시디언 위 밝은 글자)
  // ══════════════════════════════════════════════════════════════
  function rgbOf(col) {
    var c = col | 0
    return { r: (c >> 16) & 0xFF, g: (c >> 8) & 0xFF, b: c & 0xFF, a: (c >>> 24) & 0xFF }
  }

  var C = {
    dim: (0xC0060810 | 0),          // 전체 어둠 베일
    txt: (0xFFF2F5FA | 0),           // 본문 흰 글자
    txtDim: (0xFFAEB8C6 | 0),
    txtFaint: (0xFF7C8796 | 0),
    gold: (0xFFF0C878 | 0),
    goldHi: (0xFFFFE4A5 | 0),
    cream: (0xFFF5F7FA | 0),
    white: (0xFFF5F7FA | 0),
    ink: (0xFF06231C | 0),
    red: (0xFFFF7A70 | 0),
    redHi: (0xFFFFA8A0 | 0),
    green: (0xFF34D399 | 0),         // 에메랄드
    greenHi: (0xFF6EE7B7 | 0),
    blue: (0xFF7CC8FF | 0),
    amber: (0xFFF0C878 | 0),
    shadow: (0x80030508 | 0),
    tipShadow: (0x73030508 | 0),
    hair: (0x16FFFFFF | 0),          // 구분선 헤어라인 (white 9%)
    softLine: (0x0FFFFFFF | 0),
    dotOff: (0xFF8A94A3 | 0),        // 오프라인 점
    track: (0xFF1E2430 | 0),         // 스크롤 트랙
    barTrack: (0xFF1B2029 | 0),      // 내구도 막대 트랙
    countShadow: (0xCC06080C | 0)
  }

  function fillRect(g, x, y, w, h, col) {
    var ww = Math.round(Number(w) || 0)
    var hh = Math.round(Number(h) || 0)
    if (!(ww > 0) || !(hh > 0)) return false
    var x0 = Math.round(Number(x) || 0)
    var y0 = Math.round(Number(y) || 0)
    try { g.fill(x0, y0, x0 + ww, y0 + hh, col) } catch (e) { return false }
    return true
  }

  function box(g, x, y, w, h, col) {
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

  function drawCenter(g, font, text, cx, y, color, shadow) {
    var s = String(text === undefined || text === null ? '' : text)
    drawStr(g, font, s, Math.round(cx - strW(font, s) / 2), y, color, shadow)
  }

  function drawRight(g, font, text, right, y, color, shadow) {
    var s = String(text === undefined || text === null ? '' : text)
    drawStr(g, font, s, Math.round(right - strW(font, s)), y, color, shadow)
  }

  // 좁은 칸의 이름표 — 폭이 넘치면 글자를 살짝 줄여서라도 끝까지 보여 준다
  function drawCenterFit(g, font, text, cx, y, maxW, color) {
    var s = String(text === undefined || text === null ? '' : text)
    if (!s) return
    var w = strW(font, s)
    if (!(maxW > 0) || w <= maxW) { drawCenter(g, font, s, cx, y, color); return }
    var sc = maxW / w
    if (sc < 0.55) sc = 0.55
    var pushed = false
    try {
      g.pose().pushPose(); pushed = true
      g.pose().translate(cx - w * sc / 2, y + (9 - 9 * sc) / 2, 0)
      g.pose().scale(sc, sc, 1)
      drawStr(g, font, s, 0, 0, color)
    } catch (e) {} finally {
      if (pushed) { try { g.pose().popPose() } catch (e2) {} }
    }
  }

  function fitText(font, text, maxW) {
    var s = String(text === undefined || text === null ? '' : text)
    if (!(maxW > 0)) return ''
    if (strW(font, s) <= maxW) return s
    var out = s
    while (out.length > 1 && strW(font, out + '…') > maxW) out = out.substring(0, out.length - 1)
    return out + '…'
  }

  // 작은 마름모 장식 (아이콘 폴백 · 활성 탭 표식) — r = 반지름(px)
  function diamond(g, cx, cy, r, col) {
    var rr = Math.max(1, Math.floor(r))
    for (var dy = -rr; dy <= rr; dy++) {
      var half = rr - Math.abs(dy)
      fillRect(g, cx - half, cy + dy, half * 2 + 1, 1, col)
    }
  }

  // ── 유리 판 폴백 (텍스처가 없을 때만) ─────────────────────────
  function fallbackPanel(g, x, y, w, h, fillCol, edgeCol) {
    fillRect(g, x, y, w, h, fillCol)
    box(g, x, y, w, h, edgeCol)
    fillRect(g, x + 1, y + 1, w - 2, 1, C.softLine)
  }

  function drawWindowBg(g, x, y, w, h) {
    var ok = txNine(g, 'win9', x, y, w, h)
    if (!ok) {
      fillRect(g, x, y, w, h, (0xE60C0D11 | 0))
      box(g, x, y, w, h, (0x38FFFFFF | 0))
      box(g, x + 1, y + 1, w - 2, h - 2, (0x0FFFFFFF | 0))
    }
    return ok
  }

  // 구획 카드 — me=true 면 내 인벤토리(밝은 에메랄드 틴트 유리)
  function drawCard(g, x, y, w, h, me) {
    var ok = txNine(g, me ? 'cardMe' : 'card', x, y, w, h)
    if (!ok) {
      fillRect(g, x, y, w, h, me ? (0xE6141B1E | 0) : (0xE6111318 | 0))
      box(g, x, y, w, h, me ? (0x4D6EE7B7 | 0) : (0x1FFFFFFF | 0))
      if (me) box(g, x + 1, y + 1, w - 2, h - 2, C.softLine)
    }
    return ok
  }

  // ── 아이템 표시 ────────────────────────────────────────────────
  var stackCache = {}
  var badItemKeys = {}
  function regAccess() {
    try { return (mc && mc.level) ? mc.level.registryAccess() : null } catch (e) { return null }
  }
  function stackFor(rec) {
    if (!rec || !rec.id) return null
    var count = Math.max(1, Math.min(999, Math.floor(Number(rec.count) || 1)))
    var key = String(rec.id) + '\u0001' + String(rec.comps || '') + '\u0001' + count
    if (stackCache[key] !== undefined) return stackCache[key]
    var st = null
    try {
      // ⚠ Item.of 직접 파싱 금지 — 인첸트 컴포넌트에서 잡히지 않는 예외로 렌더가 죽는다.
      if (Mail && typeof Mail.makeDisplayStack === 'function') {
        st = Mail.makeDisplayStack(String(rec.id), count, String(rec.comps || ''), regAccess())
      } else {
        st = Item.of(String(rec.id))
      }
      if (st) {
        try { if (st.isEmpty()) st = null } catch (e2) { st = null }
      }
      if (st) { try { st.setCount(count) } catch (e3) {} }
    } catch (e) { st = null }
    if (Object.keys(stackCache).length > 500) stackCache = {}
    stackCache[key] = st
    return st
  }
  function compIntOf(comps, key) {
    var m = String(comps || '').match(new RegExp('(^|[,\\[])(minecraft:)?' + key + '=(-?\\d+)'))
    return m ? parseInt(m[3], 10) : null
  }
  function durabilityOf(rec, st) {
    var max = 0, dmg = 0, ok = false
    if (st) {
      try {
        max = Number(st.getMaxDamage()); dmg = Number(st.getDamageValue())
        ok = isFinite(max) && isFinite(dmg)
      } catch (e) { ok = false }
    }
    if (!ok || !(max > 0)) {
      var cmax = compIntOf(rec ? rec.comps : '', 'max_damage')
      var cdmg = compIntOf(rec ? rec.comps : '', 'damage')
      if (cmax !== null && cmax > 0) max = cmax
      if (cdmg !== null) dmg = cdmg
      if (!(max > 0)) return null
    }
    if (!(dmg > 0)) dmg = 0
    if (dmg > max) dmg = max
    return { remain: max - dmg, max: max, ratio: (max - dmg) / max, damaged: dmg > 0 }
  }
  function durColorOf(ratio) {
    if (ratio > 0.5) return C.green
    if (ratio > 0.25) return C.amber
    return C.red
  }
  function drawItemAt(g, rec, cx, cy, scale, zBase) {
    if (!g || !rec || !rec.id) return false
    var badKey = String(rec.id) + '\u0001' + String(rec.comps || '')
    if (badItemKeys[badKey]) return false
    var st = stackFor(rec)
    if (!st) return false
    var s = Number(scale) || 1
    var half = 8 * s
    var pushed = false
    try {
      g.pose().pushPose(); pushed = true
      g.pose().translate(Math.round(cx - half), Math.round(cy - half), zBase || 0)
      g.pose().scale(s, s, 1)
      g.renderItem(st, 0, 0)
    } catch (e) {
      badItemKeys[badKey] = 1
      try { console.error(logTag + '아이템 그리기 실패, 건너뜀: ' + rec.id) } catch (e2) {}
      return false
    } finally {
      if (pushed) { try { g.pose().popPose() } catch (e3) {} }
    }
    var d = durabilityOf(rec, st)
    if (d && d.damaged) {
      var w = Math.max(8, Math.round(13 * s))
      var x = Math.round(cx - w / 2)
      var y = Math.round(cy + 6 * s)
      var p2 = false
      try {
        g.pose().pushPose(); p2 = true; g.pose().translate(0, 0, zBase ? zBase + 160 : 300)
        fillRect(g, x, y, w, 2, C.barTrack)
        fillRect(g, x, y, Math.max(1, Math.round(w * d.ratio)), 1, durColorOf(d.ratio))
      } catch (e4) {} finally {
        if (p2) { try { g.pose().popPose() } catch (e5) {} }
      }
    }
    return true
  }

  // 개수 — 아이콘(renderItem Z)보다 앞, 툴팁(400)보다 뒤. 어두운 홈에서도 보이게 그림자 + 밝은 숫자
  function drawCount(g, font, count, right, y, z) {
    var pushed = false
    try {
      g.pose().pushPose(); pushed = true; g.pose().translate(0, 0, z || 300)
    } catch (e) { pushed = false }
    try {
      var s = String(count)
      var tx = Math.round(right - strW(font, s))
      drawStr(g, font, s, tx + 1, y + 1, C.countShadow, false)
      drawStr(g, font, s, tx, y, C.txt, false)
    } catch (e2) {} finally {
      if (pushed) { try { g.pose().popPose() } catch (e3) {} }
    }
  }

  // ── 툴팁 ───────────────────────────────────────────────────────
  var tipCtxCls = null, tipFlagCls = null, tipApiBrokenUntil = 0, tipCache = {}
  function cleanTipText(c) {
    var s = ''
    try { s = String(c.getString()) } catch (e) { s = String(c) }
    var out = ''
    for (var i = 0; i < s.length; i++) {
      if (s.charCodeAt(i) === 167) { i++; continue }
      out += s.charAt(i)
    }
    return out
  }
  function realTipLines(st) {
    if (nowMs() < tipApiBrokenUntil || !st || !mc || !mc.level) return null
    try {
      if (!tipCtxCls) {
        tipCtxCls = Java.loadClass('net.minecraft.world.item.Item$TooltipContext')
        tipFlagCls = Java.loadClass('net.minecraft.world.item.TooltipFlag$Default')
      }
      var list = st.getTooltipLines(tipCtxCls.of(mc.level), mc.player, tipFlagCls.NORMAL)
      if (!list) return null
      var out = []
      for (var i = 0; i < list.size() && i < 28; i++) out.push(cleanTipText(list.get(i)))
      return out.length ? out : null
    } catch (e) {
      tipApiBrokenUntil = nowMs() + 5000
      return null
    }
  }
  var displayNameCache = {}
  function displayName(rec) {
    if (!rec) return ''
    var raw = String(rec.name || '')
    if (/[가-힣]/.test(raw)) return raw
    var key = String(rec.id || '') + '\u0001' + String(rec.comps || '')
    if (displayNameCache[key] !== undefined) return displayNameCache[key]
    var n = ''
    try {
      var st = stackFor(rec)
      if (st && !st.isEmpty()) n = String(st.getHoverName().getString())
    } catch (e) { n = '' }
    if (!n) n = raw || String(rec.id || '')
    if (Object.keys(displayNameCache).length > 500) displayNameCache = {}
    displayNameCache[key] = n
    return n
  }
  function tooltipFor(rec, slotLabel) {
    if (!rec) return null
    var key = String(rec.id) + '\u0001' + String(rec.comps || '') + '\u0001' +
      String(rec.grade || '') + '\u0001' + (rec.enh || 0)
    var base = tipCache[key]
    if (!base) {
      base = []
      var st = stackFor(rec)
      var name = displayName(rec)
      // 어두운 유리 위라 등급의 밝은 색을 그대로 쓴다
      var nameColor = C.txt
      try { if (Mail) nameColor = Mail.gradeColorHi(rec.grade) | 0 } catch (e) {}
      base.push({ text: name, color: nameColor })
      var gname = ''
      try { if (Mail) gname = Mail.gradeName(rec.grade) } catch (e2) {}
      if (gname || rec.enh > 0) {
        base.push({
          text: (gname || '') + (rec.enh > 0 ? ((gname ? ' · ' : '') + '강화 +' + rec.enh) : ''),
          color: C.txtDim
        })
      }
      var ench = []
      try { if (Mail && Mail.enchantLines) ench = Mail.enchantLines(rec.comps || '') } catch (e3) {}
      var real = realTipLines(st)
      var i
      for (i = 0; i < ench.length; i++) {
        if (!real || real.indexOf(ench[i]) < 0) base.push({ text: ench[i], color: C.blue })
      }
      if (real) {
        var lastSpacer = true
        for (i = 1; i < real.length && base.length < 24; i++) {
          var t = String(real[i] || '')
          if (!t.replace(/\s/g, '')) {
            if (!lastSpacer) { base.push({ text: '', color: C.txtFaint, spacer: true }); lastSpacer = true }
            continue
          }
          if (t === name) continue
          if (/^내구도\s*[:：]?\s*\d+\s*\/\s*\d+/.test(t)) continue
          var col = C.txtDim
          if (ench.indexOf(t) >= 0 || /^\s*\+/.test(t)) col = C.blue
          else if (/^\s*-\d/.test(t)) col = C.red
          base.push({ text: t, color: col })
          lastSpacer = false
        }
        while (base.length && base[base.length - 1].spacer) base.pop()
      }
      if (/(^|[,[])(minecraft:)?unbreakable=/.test(String(rec.comps || ''))) {
        base.push({ text: '파괴 불가', color: C.txtDim })
      } else {
        var d = durabilityOf(rec, st)
        if (d) base.push({ text: '내구도 ' + d.remain + ' / ' + d.max, color: durColorOf(d.ratio), bar: d.ratio })
      }
      if (real) {
        if (Object.keys(tipCache).length > 300) tipCache = {}
        tipCache[key] = base
      }
    }
    var lines = base.slice()
    if (rec.count > 1) lines.push({ text: '수량 ' + rec.count + '개', color: C.txtDim })
    if (slotLabel) lines.push({ text: slotLabel, color: C.txtFaint })
    return { lines: lines }
  }
  function drawTooltip(g, font, mx, my, sw, sh, tip) {
    if (!tip || !tip.lines || !tip.lines.length) return
    var lines = tip.lines
    var i, maxW = 0, boxH = 6
    for (i = 0; i < lines.length; i++) {
      var w = strW(font, lines[i].text)
      if (lines[i].bar !== undefined && w < 96) w = 96
      if (w > maxW) maxW = w
      boxH += lines[i].spacer ? 5 : 11
      if (lines[i].bar !== undefined) boxH += 5
    }
    var boxW = Math.min(maxW + 10, sw - 4)
    if (boxH > sh - 4) boxH = sh - 4
    var tx = mx + 10, ty = my - 6
    if (tx + boxW > sw - 2) tx = mx - boxW - 10
    if (ty + boxH > sh - 2) ty = sh - 2 - boxH
    if (tx < 2) tx = 2
    if (ty < 2) ty = 2
    var pushed = false
    try {
      g.pose().pushPose(); pushed = true; g.pose().translate(0, 0, 400)
    } catch (e) { pushed = false }
    try {
      fillRect(g, tx - 2, ty - 2, boxW + 4, boxH + 4, C.tipShadow)
      if (!txNine(g, 'tipBg', tx, ty, boxW, boxH)) {
        fillRect(g, tx, ty, boxW, boxH, (0xF80A0B0F | 0))
        box(g, tx, ty, boxW, boxH, (0x47FFFFFF | 0))
        fillRect(g, tx + 1, ty + 1, boxW - 2, 1, C.softLine)
      }
      var ly = ty + 4
      for (i = 0; i < lines.length; i++) {
        if (ly + 9 > ty + boxH - 2) break
        if (lines[i].spacer) { ly += 5; continue }
        drawStr(g, font, fitText(font, String(lines[i].text || ''), boxW - 10), tx + 5, ly, lines[i].color)
        ly += 11
        if (lines[i].bar !== undefined) {
          var bw = boxW - 10
          fillRect(g, tx + 5, ly - 3, bw, 3, C.barTrack)
          fillRect(g, tx + 5, ly - 3, Math.max(1, Math.round(bw * lines[i].bar)), 3, durColorOf(lines[i].bar))
          ly += 5
        }
      }
    } catch (e2) {} finally {
      if (pushed) { try { g.pose().popPose() } catch (e3) {} }
    }
  }

  // ── 상태 ───────────────────────────────────────────────────────
  var activeScreen = null
  var lastClosedAt = 0
  function newState() {
    return {
      targetName: '', online: false, rev: 0,
      items: {}, curioTypes: [], tab: 'inv',
      msg: '', msgErr: false, msgAt: 0,
      selected: null, press: null, pending: false, pendingSince: 0, shiftDown: false, curioScroll: 0,
      hoverTip: null, openedAt: 0
    }
  }
  function dataStr(d, key) {
    try { return String(d.getString(key) || '') } catch (e) { return '' }
  }
  function dataNum(d, key, defVal) {
    try {
      var n = Number(d.getDouble(key))
      return isFinite(n) ? n : defVal
    } catch (e) { return defVal }
  }
  // 조각 전송된 긴 텍스트 합치기 (구형 서버의 단일 필드도 폴백으로 읽는다)
  function joinedText(d, key) {
    var n = Math.floor(dataNum(d, key + 'Parts', 0))
    if (!(n > 0)) return dataStr(d, key)
    if (n > 512) n = 512
    var parts = []
    for (var i = 0; i < n; i++) parts.push(dataStr(d, key + i))
    return parts.join('')
  }
  function applyState(st, d) {
    st.targetName = IS.unesc(dataStr(d, 'targetName'))
    st.online = dataNum(d, 'online', 0) > 0
    st.rev = Math.floor(dataNum(d, 'rev', 0))
    st.items = {}
    var lines = IS.splitLines(joinedText(d, 'items'))
    for (var i = 0; i < lines.length; i++) {
      var f = IS.unpackRec(lines[i])
      if (f.length < 8) continue
      var ref = String(f[0]) + ':' + String(f[1])
      st.items[ref] = {
        ref: ref, id: String(f[2]),
        count: Math.max(1, Math.min(999, Math.floor(IS.numOf(f[3], 1)))),
        comps: String(f[4] || ''), name: String(f[5] || f[2]),
        grade: String(f[6] || ''), enh: Math.floor(IS.numOf(f[7], 0))
      }
    }
    st.curioTypes = []
    var tl = IS.splitLines(joinedText(d, 'curioTypes'))
    for (var k = 0; k < tl.length; k++) {
      var g = IS.unpackRec(tl[k])
      if (g.length < 3) continue
      st.curioTypes.push({
        type: String(g[0]), label: String(g[1]),
        size: clampInt(IS.numOf(g[2], 1), 1, 16)
      })
    }
    var msg = IS.unesc(dataStr(d, 'msg'))
    if (msg) {
      st.msg = msg
      st.msgErr = dataNum(d, 'msgErr', 0) > 0
      st.msgAt = nowMs()
    }
    st.pending = false
    st.pendingSince = 0
    // 선택한 칸 내용이 바뀌었으면 선택 해제
    if (st.selected) {
      var cur = st.items[st.selected.ref]
      if (!cur || cur.id !== st.selected.id || cur.count !== st.selected.count) st.selected = null
    }
  }
  function sendAct(data) {
    try { mc.player.sendData(CH.ACT, data) } catch (e) {}
  }

  // 아이콘 아틀라스가 실제로 있을 때만 좁은 창의 아이콘-only 버튼을 쓴다 (없으면 글자 버튼)
  function iconsReady() {
    if (!TX.tried) txInit()
    return !!TX.map.icons
  }

  // ── 배치 ───────────────────────────────────────────────────────
  //  가로: [갑옷 카드] 8 [대상 인벤토리 카드] 8 [악세서리 카드]
  //  세로: 헤더 → 탭 → 구획 카드(갑옷 · 대상 · 악세서리) → 내 인벤토리 카드 → 안내 두 줄
  //  카드와 슬롯 좌표를 모두 여기서 계산해, 크기가 바뀌어도 겹치지 않게 한다.
  function layoutOf(sw, sh, st) {
    var curioSlots = 0
    for (var i = 0; i < st.curioTypes.length; i++) curioSlots += st.curioTypes[i].size
    var curioRows = Math.max(1, Math.ceil(curioSlots / 3))
    // 큰 칸부터 시도해 화면 안에 들어가는 첫 크기를 쓴다.
    // 악세서리가 많으면 창을 늘리지 않고 스크롤한다(아래 curioVisibleRows).
    var sizes = [22, 21, 20, 19, 18, 17, 16, 15, 14, 13, 12]
    for (var k = 0; k < sizes.length; k++) {
      var L = layoutScaled(sw, sh, st, sizes[k], curioRows)
      if (L.fits || k === sizes.length - 1) return L
    }
    return layoutScaled(sw, sh, st, 12, curioRows)
  }
  function layoutScaled(sw, sh, st, c, curioRows) {
    var compact = sh < 320
    var headerH = compact ? 26 : 34
    var tabH = compact ? 22 : 26
    var padX = 14
    var curioCols = 3
    var curioCellW = c + 10
    var curioCellH = c + 10
    // 카드 폭 = 슬롯 폭 + 좌우 여백 3 + 테두리
    var armorColW = c + 4
    var gridColW = 9 * c + 4
    var curioColW = curioCols * curioCellW + 4
    var gapCol = 8
    var xArmorCard = 0
    var xGridCard = armorColW + gapCol
    var xCurioCard = xGridCard + gridColW + gapCol
    var contentW = xCurioCard + curioColW
    var winW = contentW + padX * 2

    var curioShowRows = Math.min(curioRows, 3)
    var cardTopOff = headerH + tabH + 4
    var slotsOff = cardTopOff + 18
    var sectionH = Math.max(4 * c + 3, curioShowRows * curioCellH - 2)
    var targetCardBOff = slotsOff + sectionH + 4
    var curioVisibleRows = Math.max(1, Math.floor((sectionH - curioCellH + 2) / curioCellH) + 1)
    var armorCardBOff = slotsOff + 5 * c + 2 + 4
    var meCardTopOff = targetCardBOff + 6
    var meSlotsOff = meCardTopOff + 18
    var meCardBOff = meSlotsOff + 4 * c + 3 + 4
    var footerOff = meCardBOff + (compact ? 4 : 5)
    var winH = footerOff + (compact ? 14 : 26)

    var fits = winW <= sw - 8 && winH <= sh - 8
    winW = Math.min(sw - 8, winW)
    winH = Math.min(sh - 8, winH)
    var x = Math.round((sw - winW) / 2)
    var y = Math.round((sh - winH) / 2)
    var contentX = x + Math.round((winW - contentW) / 2)
    var tabY = y + headerH - 2
    var btnY = y + (compact ? 4 : 9)
    // 아주 좁은 창(427×240)에서는 새로고침을 아이콘만으로 줄여 제목 자리를 남긴다
    var narrow = winW < 270 && iconsReady()
    var refreshW = narrow ? 18 : 62
    return {
      c: c, x: x, y: y, w: winW, h: winH, fits: fits, compact: compact,
      headerH: headerH,
      contentX: contentX, contentW: contentW,
      cardTop: y + cardTopOff, labelY: y + cardTopOff + 5, slotsY: y + slotsOff,
      targetCardB: y + targetCardBOff, meCardTop: y + meCardTopOff,
      meLabelY: y + meCardTopOff + 5, meSlotsY: y + meSlotsOff, meCardB: y + meCardBOff,
      armorCardX: contentX + xArmorCard, armorCardW: armorColW, armorCardB: y + armorCardBOff,
      gridCardX: contentX + xGridCard, gridCardW: gridColW,
      curioCardX: contentX + xCurioCard, curioCardW: curioColW,
      titleY: y + (compact ? 9 : 14),
      headLineY: y + headerH - 4,
      narrow: narrow,
      refresh: { x: x + winW - 30 - 6 - refreshW, y: btnY, w: refreshW, h: 18 },
      close: { x: x + winW - 30, y: btnY, w: 18, h: 18 },
      tabInv: { x: x + 16, y: tabY, w: 92, h: tabH - 2 },
      tabEnder: { x: x + 114, y: tabY, w: 92, h: tabH - 2 },
      armorX: contentX + xArmorCard + 3, armorY: y + slotsOff,
      gridX: contentX + xGridCard + 3, gridY: y + slotsOff,
      curioX: contentX + xCurioCard + 3, curioY: y + slotsOff,
      curioCols: curioCols, curioCellW: curioCellW, curioCellH: curioCellH,
      curioRows: curioRows, curioVisibleRows: curioVisibleRows,
      meX: contentX + xGridCard + 3, meY: y + meSlotsOff,
      footerY: y + footerOff
    }
  }

  // ── 슬롯 그리기 ────────────────────────────────────────────────
  var ARMOR_LABEL = ['머리', '가슴', '다리', '발']
  function drawSlot(g, font, st, mx, my, clicks, ref, x, y, w, h, emptyLabel, labelBelow, hot) {
    var rec = st.items[ref] || null
    var hov = hit(mx, my, x, y, w, h)
    var selected = st.selected && st.selected.ref === ref
    // 선택 칸 뒤 은은한 에메랄드 글로우
    if (selected) txGlow(g, x + w / 2, y + h / 2, w + 10, C.green, 0.26)
    var key = selected ? 'slotSel' : (hov ? 'slotHov' : (hot ? 'slotHot' : 'slot'))
    if (!txNine(g, key, x, y, w, h)) {
      if (selected) {
        fillRect(g, x, y, w, h, (0xE610221E | 0))
        box(g, x, y, w, h, (0xE66EE7B7 | 0))
        box(g, x + 1, y + 1, w - 2, h - 2, (0x8034D399 | 0))
      } else if (hov) {
        fillRect(g, x, y, w, h, (0x26FFFFFF | 0))
        box(g, x, y, w, h, (0x7AFFFFFF | 0))
      } else if (hot) {
        fillRect(g, x, y, w, h, (0xE007080B | 0))
        box(g, x, y, w, h, (0x1FFFFFFF | 0))
      } else {
        fillRect(g, x, y, w, h, (0xE00A0B0F | 0))
        box(g, x, y, w, h, (0x2BFFFFFF | 0))
      }
    }
    var iconCy = labelBelow ? y + (h - 9) / 2 : y + h / 2
    if (rec) {
      drawItemAt(g, rec, x + w / 2, iconCy, Math.min(1.15, (w - 4) / 16))
      if (rec.count > 1) drawCount(g, font, rec.count, x + w - 2, (labelBelow ? y + h - 18 : y + h - 10))
      if (hov) st.hoverTip = tooltipFor(rec, labelBelow || emptyLabel || '')
    } else if (emptyLabel && !labelBelow) {
      drawCenterFit(g, font, emptyLabel, x + w / 2, y + h / 2 - 4, w - 3,
        (selected || hov) ? C.txtDim : C.txtFaint)
    }
    if (labelBelow) {
      drawCenterFit(g, font, labelBelow, x + w / 2, y + h - 9, w - 1,
        selected ? C.greenHi : (hov ? C.txt : C.txtDim))
    }
    clicks.push({ x: x, y: y, w: w, h: h, kind: 'slot', ref: ref })
  }
  function drawGrid(g, font, st, mx, my, clicks, section, gx, gy, c, rows, hotbarGap) {
    for (var r = 0; r < rows; r++) {
      var isHot = !!(hotbarGap && r === rows - 1)
      var yy = gy + r * c + (hotbarGap && r === rows - 1 ? 5 : 0)
      for (var col = 0; col < 9; col++) {
        var slot
        if (section === 'ender') slot = r * 9 + col
        else slot = (r < 3) ? (9 + r * 9 + col) : col
        drawSlot(g, font, st, mx, my, clicks, section + ':' + slot,
          gx + col * c, yy, c - 2, c - 2, '', '', isHot)
      }
    }
  }

  // 구역 이름표 — 작은 아이콘 + 글자 (아이콘이 없으면 마름모로 폴백)
  function drawLabel(g, font, iconName, iconCol, text, x, y, col, maxW) {
    var ok = txIcon(g, iconName, x + 4, y + 4.5, 8, iconCol, 1)
    if (!ok) diamond(g, Math.round(x + 4), Math.round(y + 4.5), 2, iconCol)
    drawStr(g, font, fitText(font, text, maxW - 10), x + 10, y, col)
  }

  function drawAll(g, screen, st, mx, my, clicks) {
    var font = screen.font
    var sw = screen.width, sh = screen.height
    var L = layoutOf(sw, sh, st)
    var c = L.c
    st.hoverTip = null

    // 배경 베일 + 옵시디언 유리 창
    fillRect(g, 0, 0, sw, sh, C.dim)
    drawWindowBg(g, L.x, L.y, L.w, L.h)

    // ── 헤더: 눈 아이콘 + 대상 이름 + 온라인/오프라인 알약 ──────
    var titleCy = L.titleY + 4.5
    txIcon(g, 'eye', L.x + 22, titleCy, 11, C.gold, 1)
    var bText = st.online ? '온라인' : '오프라인'
    var btw = strW(font, bText)
    var bPad = 6
    var bIcon = 8
    var bGap = 3
    var bH = 13
    var bW = bPad + bIcon + bGap + btw + bPad
    var titleX = L.x + 31
    var maxTitleW = L.refresh.x - 8 - titleX - 8 - bW
    if (maxTitleW < 24) maxTitleW = 24
    // 긴 이름은 이름만 줄여 '…' 로 끝내고 ' 님 인벤토리' 꼬리는 최대한 남긴다
    var suffix = ' 님 인벤토리'
    var sufW = strW(font, suffix)
    var titleFit
    if (maxTitleW >= sufW + 12) titleFit = fitText(font, st.targetName, maxTitleW - sufW) + suffix
    else titleFit = fitText(font, st.targetName + suffix, maxTitleW)
    drawStr(g, font, titleFit, titleX, L.titleY, C.txt)
    var tw = strW(font, titleFit)
    var bX = Math.min(titleX + tw + 8, L.refresh.x - 6 - bW)
    var bY = L.titleY - 2
    if (!txNine(g, st.online ? 'pillOn' : 'pillOff', bX, bY, bW, bH)) {
      fillRect(g, bX, bY, bW, bH, st.online ? (0x3D34D399 | 0) : (0x0EFFFFFF | 0))
      box(g, bX, bY, bW, bH, st.online ? (0xA86EE7B7 | 0) : (0x29FFFFFF | 0))
    }
    var bCx = bX + bPad + bIcon / 2
    var bCy = bY + bH / 2
    if (st.online) {
      txGlow(g, bCx, bCy, 14, C.green, 0.45)
      if (!txIcon(g, 'check', bCx, bCy, 8, C.greenHi, 1)) fillRect(g, bCx - 2, bCy - 2, 4, 4, C.greenHi)
    } else {
      fillRect(g, bCx - 2, bCy - 2, 4, 4, C.dotOff)
    }
    drawStr(g, font, bText, bX + bPad + bIcon + bGap, bY + 2, st.online ? C.txt : C.txtDim)

    // 새로고침 — 고스트 유리 버튼 (아이콘 + 글자)
    var rb = L.refresh
    var hovRefresh = hit(mx, my, rb.x, rb.y, rb.w, rb.h)
    if (!txNine(g, hovRefresh ? 'btnGhostHov' : 'btnGhost', rb.x, rb.y, rb.w, rb.h)) {
      fallbackPanel(g, rb.x, rb.y, rb.w, rb.h, hovRefresh ? (0x1AFFFFFF | 0) : (0x0EFFFFFF | 0),
        hovRefresh ? (0x5CFFFFFF | 0) : (0x33FFFFFF | 0))
    }
    var rty = rb.y + (rb.h - 9) / 2
    var rIcOk = txIcon(g, 'refresh', rb.w < 34 ? rb.x + rb.w / 2 : rb.x + 11, rb.y + rb.h / 2, 9,
      hovRefresh ? C.greenHi : C.txtDim, 1)
    if (rb.w < 34) {
      // 좁은 창 — 아이콘만 (글자 생략)
      if (!rIcOk) drawCenter(g, font, 'R', rb.x + rb.w / 2, rty, hovRefresh ? C.txt : C.txtDim)
    } else if (rIcOk) drawStr(g, font, '새로고침', rb.x + 19, rty, hovRefresh ? C.txt : C.txtDim)
    else drawCenter(g, font, '새로고침', rb.x + rb.w / 2, rty, hovRefresh ? C.txt : C.txtDim)
    clicks.push({ x: rb.x, y: rb.y, w: rb.w, h: rb.h, kind: 'refresh' })

    // 닫기 — 유리 버튼 (호버 = 레드)
    var cb = L.close
    var hovClose = hit(mx, my, cb.x, cb.y, cb.w, cb.h)
    if (!txNine(g, hovClose ? 'closeCHov' : 'closeC', cb.x, cb.y, cb.w, cb.h)) {
      fillRect(g, cb.x, cb.y, cb.w, cb.h, hovClose ? (0x38FF7A70 | 0) : (0x140E1014 | 0))
      box(g, cb.x, cb.y, cb.w, cb.h, hovClose ? (0xC7FF7A70 | 0) : (0x58FFFFFF | 0))
    }
    var cIcOk = txIcon(g, 'close', cb.x + cb.w / 2, cb.y + cb.h / 2, 10, hovClose ? C.red : C.txtDim, 1)
    if (!cIcOk) drawCenter(g, font, '✕', cb.x + cb.w / 2, cb.y + (cb.h - 9) / 2, hovClose ? C.red : C.txtDim)
    clicks.push({ x: cb.x, y: cb.y, w: cb.w, h: cb.h, kind: 'close' })

    // 헤더 아래 헤어라인
    fillRect(g, L.x + 14, L.headLineY, L.w - 28, 1, C.hair)

    // ── 탭: 선택 = 에메랄드 유리 + 흰 글자 · 비선택 = 고스트 ──────
    var tabs = [
      { rect: L.tabInv, id: 'inv', label: '인벤토리', icon: 'me' },
      { rect: L.tabEnder, id: 'ender', label: '엔더상자', icon: 'target' }
    ]
    for (var ti = 0; ti < tabs.length; ti++) {
      var t = tabs[ti]
      var on = st.tab === t.id
      var thov = !on && hit(mx, my, t.rect.x, t.rect.y, t.rect.w, t.rect.h)
      if (!txNine(g, on ? 'tabOn' : (thov ? 'tabHov' : 'tabOff'),
          t.rect.x, t.rect.y, t.rect.w, t.rect.h)) {
        fillRect(g, t.rect.x, t.rect.y, t.rect.w, t.rect.h,
          on ? (0x3834D399 | 0) : (thov ? (0x18FFFFFF | 0) : (0x0BFFFFFF | 0)))
        box(g, t.rect.x, t.rect.y, t.rect.w, t.rect.h,
          on ? (0xBF6EE7B7 | 0) : (thov ? (0x4DFFFFFF | 0) : (0x21FFFFFF | 0)))
      }
      var ty = t.rect.y + (t.rect.h - 9) / 2
      if (on) {
        var tlcx = t.rect.x + t.rect.w / 2
        var tlw = strW(font, t.label)
        drawCenter(g, font, t.label, tlcx + 4, ty, C.txt)
        diamond(g, Math.round(tlcx - tlw / 2 - 4), Math.round(t.rect.y + t.rect.h / 2), 2, C.greenHi)
      } else {
        drawCenter(g, font, t.label, t.rect.x + t.rect.w / 2, ty, thov ? C.txt : C.txtDim)
      }
      clicks.push({ x: t.rect.x, y: t.rect.y, w: t.rect.w, h: t.rect.h, kind: 'tab', tab: t.id })
    }

    // ── 구획 카드 (갑옷 · 대상 인벤토리 · 악세서리 · 내 인벤토리) ──
    drawCard(g, L.armorCardX, L.cardTop, L.armorCardW, L.armorCardB - L.cardTop, false)
    drawCard(g, L.gridCardX, L.cardTop, L.gridCardW, L.targetCardB - L.cardTop, false)
    drawCard(g, L.curioCardX, L.cardTop, L.curioCardW, L.targetCardB - L.cardTop, false)
    drawCard(g, L.gridCardX, L.meCardTop, L.gridCardW, L.meCardB - L.meCardTop, true)

    // 구역 이름 — 아이콘 + 글자
    drawCenterFit(g, font, '갑옷', L.armorX + (c - 2) / 2, L.labelY, L.armorCardW - 6, C.txtDim)
    drawLabel(g, font, 'target', C.gold, st.tab === 'ender' ? '엔더상자' : '대상 인벤토리',
      L.gridX, L.labelY, C.txtDim, L.gridCardW - 8)
    drawLabel(g, font, 'curio', C.gold, '악세서리', L.curioX, L.labelY, C.txtDim, L.curioCardW - 8)
    drawLabel(g, font, 'me', C.greenHi, '내 인벤토리', L.meX, L.meLabelY, C.txt, L.gridCardW - 8)

    // 갑옷 + 보조손
    for (var ai = 0; ai < 4; ai++) {
      drawSlot(g, font, st, mx, my, clicks, 'armor:' + ai,
        L.armorX, L.armorY + ai * c, c - 2, c - 2, ARMOR_LABEL[ai], '', false)
    }
    drawSlot(g, font, st, mx, my, clicks, 'off:0',
      L.armorX, L.armorY + 4 * c + 4, c - 2, c - 2, '보조손', '', false)

    // 대상 그리드
    if (st.tab === 'ender') {
      drawGrid(g, font, st, mx, my, clicks, 'ender', L.gridX, L.gridY, c, 3, false)
    } else {
      drawGrid(g, font, st, mx, my, clicks, 'main', L.gridX, L.gridY, c, 4, true)
    }

    // 악세서리 (Curios) — 보이는 행만 그리고 나머지는 휠 스크롤
    var maxScroll = Math.max(0, L.curioRows - L.curioVisibleRows)
    if (st.curioScroll > maxScroll) st.curioScroll = maxScroll
    if (st.curioScroll < 0) st.curioScroll = 0
    var idx = 0
    for (var ci = 0; ci < st.curioTypes.length; ci++) {
      var ct = st.curioTypes[ci]
      for (var k = 0; k < ct.size; k++) {
        var row = Math.floor(idx / L.curioCols)
        if (row >= st.curioScroll && row < st.curioScroll + L.curioVisibleRows) {
          var cx = L.curioX + (idx % L.curioCols) * L.curioCellW
          var cy = L.curioY + (row - st.curioScroll) * L.curioCellH
          drawSlot(g, font, st, mx, my, clicks, 'curio:' + ct.type + ':' + k,
            cx, cy, L.curioCellW - 2, L.curioCellH - 2, '', ct.label, false)
        }
        idx++
      }
    }
    if (idx === 0) {
      drawStr(g, font, '악세서리 칸 없음', L.curioX, L.curioY + 4, C.txtFaint)
    } else if (maxScroll > 0) {
      // 휠 스크롤 안내 — 이름표 오른쪽에 들어갈 자리가 있을 때만
      var hintW = strW(font, '휠 스크롤')
      var avail = (L.curioCardX + L.curioCardW - 6) - (L.curioX + 10 + strW(font, '악세서리') + 3)
      if (avail >= hintW) drawRight(g, font, '휠 스크롤', L.curioCardX + L.curioCardW - 6, L.labelY, C.txtFaint)
      // 스크롤바 (슬롯보다 앞, 툴팁보다 뒤) — 카드 오른쪽 안쪽
      var trackH = L.curioVisibleRows * L.curioCellH - 2
      var thumbH = Math.max(12, Math.round(trackH * L.curioVisibleRows / L.curioRows))
      var thumbY = L.curioY + Math.round((trackH - thumbH) * st.curioScroll / maxScroll)
      var trackX = L.curioX + L.curioCols * L.curioCellW - 5
      var sp = false
      try {
        g.pose().pushPose(); sp = true; g.pose().translate(0, 0, 320)
        fillRect(g, trackX, L.curioY, 3, trackH, C.track)
        fillRect(g, trackX, thumbY, 3, thumbH, C.green)
        fillRect(g, trackX, thumbY, 1, thumbH, C.greenHi)
      } catch (e) {} finally {
        if (sp) { try { g.pose().popPose() } catch (e2) {} }
      }
    }

    // 내 인벤토리
    drawGrid(g, font, st, mx, my, clicks, 'me', L.meX, L.meY, c, 4, true)

    // 안내/메시지 (압축 화면에선 한 줄만 — 그리드와 겹치지 않게)
    var hint = '클릭 선택→놓기 · 드래그 · 우클릭 절반/1개 · Shift+클릭 빠른 이동'
    var msgLine = ''
    var msgColor = C.greenHi
    if (st.msg && nowMs() - st.msgAt < 6000) {
      msgLine = st.msg
      msgColor = st.msgErr ? C.red : C.green
    } else if (st.selected) {
      var sel0 = st.items[st.selected.ref]
      msgLine = '선택: ' + (sel0 ? displayName(sel0) : '') + ' — 놓을 칸을 클릭하세요 (ESC 취소)'
      msgColor = C.greenHi
    }
    if (L.compact) {
      drawStr(g, font, fitText(font, msgLine || hint, L.w - 36), L.x + 18, L.footerY, msgLine ? msgColor : C.txtFaint)
    } else {
      drawStr(g, font, fitText(font, hint, L.w - 36), L.x + 18, L.footerY, C.txtFaint)
      if (msgLine) drawStr(g, font, fitText(font, msgLine, L.w - 36), L.x + 18, L.footerY + 12, msgColor)
    }
    // 선택한 아이템은 커서를 따라다닌다 (슬롯 개수보다 앞, 툴팁보다 뒤)
    if (st.selected) {
      var selRec = st.items[st.selected.ref]
      if (selRec) {
        var showCount = st.selected.amount === -1
          ? Math.ceil(selRec.count / 2) : selRec.count
        txGlow(g, mx + 8, my + 8, 26, C.green, 0.28)
        drawItemAt(g, selRec, mx + 8, my + 8, 0.95, 180)
        if (showCount > 1) drawCount(g, font, showCount, mx + 17, my + 9, 345)
      }
    }
    if (st.hoverTip) drawTooltip(g, font, mx, my, sw, sh, st.hoverTip)
  }

  // ── 화면 ───────────────────────────────────────────────────────
  function openScreen(st) {
    function closeScreen() {
      lastClosedAt = nowMs()
      if (!scr.__closeSent) { scr.__closeSent = true; sendAct({ act: 'close' }) }
      try { mc.setScreen(null) } catch (e) {}
      if (activeScreen === scr) activeScreen = null
    }
    function slotAt(mx, my) {
      var list = scr.__clicks || []
      for (var i = list.length - 1; i >= 0; i--) {
        if (list[i].kind === 'slot' && hit(mx, my, list[i].x, list[i].y, list[i].w, list[i].h)) {
          return list[i].ref
        }
      }
      return null
    }
    function doMove(fromRef, toRef, amount) {
      var rec = st.items[fromRef]
      if (!rec || st.pending) return
      st.pending = true; st.pendingSince = nowMs()
      st.selected = null
      sendAct({
        act: 'move', from: fromRef, to: toRef, amount: amount,
        expectId: rec.id, expectCount: rec.count
      })
    }
    function doQuick(fromRef) {
      var rec = st.items[fromRef]
      if (!rec || st.pending) return
      st.pending = true; st.pendingSince = nowMs()
      st.selected = null
      sendAct({
        act: 'quick', from: fromRef, prefer: st.tab === 'ender' ? 'ender' : 'main',
        expectId: rec.id, expectCount: rec.count
      })
    }
    function shiftHeld() {
      if (st.shiftDown) return true
      try { return Boolean(McScreen.hasShiftDown()) } catch (e) { return false }
    }

    var scr = new JavaAdapter(McScreen, {
      init() { this.super$init() },
      renderBackground(g, mx, my, partialTick) {},
      render(g, mx, my, partialTick) {
        var clicks = []
        try {
          this.super$renderBackground(g, mx, my, partialTick)
          drawAll(g, this, st, mx, my, clicks)
        } catch (e) {
          console.error(logTag + '그리기 오류: ' + e)
        }
        this.__clicks = clicks
      },
      mouseClicked(mx, my, button) {
        try {
          if (button !== 0 && button !== 1) return this.super$mouseClicked(mx, my, button)
          var list = this.__clicks || []
          for (var i = list.length - 1; i >= 0; i--) {
            var a = list[i]
            if (!hit(mx, my, a.x, a.y, a.w, a.h)) continue
            if (a.kind === 'close') { closeScreen(); return true }
            if (a.kind === 'refresh') {
              if (!st.pending) { st.pending = true; st.pendingSince = nowMs(); sendAct({ act: 'refresh' }) }
              return true
            }
            if (a.kind === 'tab') { st.tab = a.tab; st.selected = null; return true }
            if (a.kind === 'slot') {
              if (st.pending) return true
              st.press = { ref: a.ref, button: button, at: nowMs() }
              if (shiftHeld() && button === 0) { doQuick(a.ref); return true }
              if (st.selected && st.selected.ref !== a.ref) {
                // 우클릭으로 놓으면 1개만
                doMove(st.selected.ref, a.ref, button === 1 ? 1 : st.selected.amount)
                return true
              }
              var rec = st.items[a.ref]
              if (rec) {
                st.selected = {
                  ref: a.ref, id: rec.id, count: rec.count,
                  amount: button === 1 ? -1 : 0
                }
              } else {
                st.selected = null
              }
              return true
            }
          }
          return true
        } catch (e) {
          console.error(logTag + '클릭 오류: ' + e)
          return true
        }
      },
      mouseReleased(mx, my, button) {
        try {
          var press = st.press
          st.press = null
          if (press && !st.pending && nowMs() - press.at > 120) {
            var target = slotAt(mx, my)
            if (target && target !== press.ref && st.items[press.ref]) {
              doMove(press.ref, target, press.button === 1 ? -1 : 0)
              return true
            }
          }
          return this.super$mouseReleased(mx, my, button)
        } catch (e) {
          console.error(logTag + '드래그 오류: ' + e)
          return true
        }
      },
      keyPressed(keyCode, scanCode, modifiers) {
        try {
          if (keyCode === 340 || keyCode === 344) st.shiftDown = true
          if (keyCode === 256) {
            if (st.selected) { st.selected = null; return true }
            closeScreen()
            return true
          }
          if (keyCode === 258) { // Tab
            st.tab = st.tab === 'inv' ? 'ender' : 'inv'
            st.selected = null
            return true
          }
          return this.super$keyPressed(keyCode, scanCode, modifiers)
        } catch (e) {
          console.error(logTag + '키 오류: ' + e)
          return true
        }
      },
      keyReleased(keyCode, scanCode, modifiers) {
        try {
          if (keyCode === 340 || keyCode === 344) st.shiftDown = false
          return this.super$keyReleased(keyCode, scanCode, modifiers)
        } catch (e) { return true }
      },
      mouseScrolled(mx, my, sx, sy) {
        try {
          var st2 = st
          var L2 = layoutOf(this.width, this.height, st2)
          var maxScroll = Math.max(0, L2.curioRows - L2.curioVisibleRows)
          if (maxScroll > 0 && hit(mx, my, L2.curioX - 4, L2.curioY - 14,
              L2.curioCols * L2.curioCellW + 8, L2.curioVisibleRows * L2.curioCellH + 16)) {
            st2.curioScroll = clampInt(st2.curioScroll + (sy < 0 ? 1 : -1), 0, maxScroll)
            return true
          }
          return this.super$mouseScrolled(mx, my, sx, sy)
        } catch (e) { return true }
      },
      isPauseScreen() { return false },
      onClose() {
        lastClosedAt = nowMs()
        if (!scr.__closeSent) { scr.__closeSent = true; sendAct({ act: 'close' }) }
        if (activeScreen === scr) activeScreen = null
        try { this.super$onClose() } catch (e) {}
      },
      removed() {
        // 다른 화면으로 교체·사망 등으로 닫혀도 잠금을 푼다
        lastClosedAt = nowMs()
        if (!scr.__closeSent) { scr.__closeSent = true; sendAct({ act: 'close' }) }
        if (activeScreen === scr) activeScreen = null
        try { this.super$removed() } catch (e) {}
      }
    }, Text.of('인벤토리 조회'))
    scr.__invState = st
    return scr
  }

  NetworkEvents.dataReceived(CH.STATE, event => safe('state', () => {
    if (dataNum(event.data, 'closed', 0) > 0) {
      if (activeScreen && mc.screen === activeScreen) {
        var cs = activeScreen
        activeScreen = null
        lastClosedAt = nowMs()
        try { mc.setScreen(null) } catch (e) {}
      }
      return
    }
    if (activeScreen && mc.screen === activeScreen) {
      applyState(activeScreen.__invState, event.data)
      return
    }
    // 새로 여는 패킷만 화면을 연다 — 닫은 뒤 늦게 온 새로고침/이동 응답이
    // 화면을 다시 열지 않게 한다.
    if (dataNum(event.data, 'open', 0) <= 0) return
    var st = newState()
    applyState(st, event.data)
    st.openedAt = nowMs()
    var scr = openScreen(st)
    activeScreen = scr
    try { mc.setScreen(scr) } catch (e) {}
  }))

  // 열어 둔 동안 주기 새로고침 (온라인 대상 변화 반영, 2초)
  var tickCount = 0
  ClientEvents.tick(event => {
    tickCount++
    if (tickCount % 40 !== 0) return
    if (!activeScreen || mc.screen !== activeScreen) return
    var st = activeScreen.__invState
    if (!st || st.selected) return
    // 응답이 안 오면 pending 에 갇히지 않게 풀어 준다
    if (st.pending) {
      if (st.pendingSince && nowMs() - st.pendingSince > 4000) {
        st.pending = false
        st.pendingSince = 0
        st.msg = '서버 응답이 없어 잠금을 풀었습니다.'
        st.msgErr = true
        st.msgAt = nowMs()
      }
      return
    }
    st.pending = true
    st.pendingSince = nowMs()
    sendAct({ act: 'refresh' })
  })

  IS.cli.version = IS.VERSION
  IS.cli.state = function () { return activeScreen ? activeScreen.__invState : null }
})()
