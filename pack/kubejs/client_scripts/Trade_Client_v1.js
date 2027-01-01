// kubejs/client_scripts/Trade_Client_v1.js
// v3 (2027-01-01) — 모노 다크 글래스 리뉴얼 (RS-A · PF-C · AT-B v2 디자인 언어)
// ══════════════════════════════════════════════════════════════════════
//  🤝 1:1 안전 거래 — 화면 (클라이언트)
//
//  필요: startup_scripts/TradeAuction_Shared_v1.js · server_scripts/Trade_Server_v1.js
//        assets/kubejs/textures/gui/trade_glass/*.png  (없으면 코드 그림으로 자동 폴백)
//
//  화면 구성 (모노 다크 글래스 — 반투명 옵시디언 유리 + 1px 하이라이트 보더 · 사이드바 없는 독립 창)
//    창      옵시디언 유리 (12,13,17 · 90%) · 흰 1px 하이라이트 보더 22% · 안쪽 헤어라인
//    카드    내 가방 / 내 제안 / 상대 제안 / 상태·버튼 — 한 단계 밝은 유리 (17,19,24 · 76%)
//    포인트  에메랄드 #34D399 (준비·확정·내 제안) · 골드 #F0C878 (원·상대 제안·확정 배지) · 레드 #FF7A70 (취소)
//    글자    #F2F5FA / #AEB8C6 / #7C8796 · 에메랄드 버튼 위 짙은 잉크 #06231C
//    왼쪽    내 가방 목록 카드 (클릭 → 거래 칸에 올림, 휠 스크롤)
//    가운데  내 제안 카드 (6칸 + 송금액 입력·적용·빠른 금액)  ⇄  상대 제안 카드 (6칸 + 상대 송금액)
//    아래    상태 카드 (잔액 판 · 남은 시간 · 상태 문구 · 상대 상태 배지 · 버튼 3종)
//    결과    완료/취소 도장이 찍힌 결과 카드 · 호버 툴팁은 옵시디언 유리 카드
//
//  안전장치(서버)와 짝을 이루는 표시 — 이전 버전과 100% 같다
//    · 아이템·금액이 바뀌면 서버가 양쪽 '준비'를 즉시 푼다 → 화면도 바로 반영
//    · 양쪽 준비 완료 전에는 [거래 확정] 이 잠긴다 (누를 수 없다 · 자물쇠 아이콘)
//    · 확정 뒤 한쪽이 바꾸면 다시 준비 단계로 돌아간다
//
//  텍스처: trade_glass/ 전용 (논리 px×2 PNG · 9조각은 4×corner px)
//    win9·modalBg·card·inset·field·slot·slotSel·rowHov·chip·apply·btn_*·pill_*·tipBg·closeC·arrowBg·seal_*
//    아이콘은 icons.png 아틀라스 (Phosphor · 흰 글리프 → 셰이더 색 틴트) · glow.png 방사형 글로우
//
//  KubeJS Rhino 1.21.1 규칙
//    · 변수는 전부 var (블록 안 선언 금지) · 8자리 색은 | 0
//    · 모든 blit 은 rawBlit 하나를 거친다 — RenderSystem.enableBlend() · defaultBlendFunc() ·
//      setShaderColor(1,1,1,1) → (틴트 있으면 setShaderColor) → g.blit(11인자) → finally 복원
//    · 텍스처가 없으면 그 자리만 fill 그리기로 폴백한다 (검정 뭉개짐 방지)
//    · drawString 은 6인자 명시 시그니처 + 폴백 · g.fill 은 끝점 → fillRect(g, x, y, w, h, col) 로만
//    · Java 객체(g·font·mc·screen)에 임의 필드 대입 금지
// ══════════════════════════════════════════════════════════════════════
(() => {
  var TA = global.TradeAuction
  if (!TA) {
    console.error('[거래] startup_scripts/TradeAuction_Shared_v1.js 가 없습니다. 파일을 넣고 게임을 "재시작"하세요.')
    return
  }
  var T = TA.TRADE
  var ST = TA.STAGE
  var CH = TA.CH
  var logTag = '[거래] '

  var McMinecraft = Java.loadClass('net.minecraft.client.Minecraft')
  var McScreen = Java.loadClass('net.minecraft.client.gui.screens.Screen')
  var McEditBox = Java.loadClass('net.minecraft.client.gui.components.EditBox')
  var mc = McMinecraft.getInstance()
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

  // ══════════════════════════════════════════════════════════════
  // 텍스처 — kubejs/assets/kubejs/textures/gui/trade_glass/
  //   size = 실제 PNG px · corner = 9조각 모서리 논리 px (텍스처 한 변 = 4×corner px = 2×corner 논리)
  //   Trade_Client_v1.js 의 TEXDEF(size · corner) · ICON_IDX 는 trade_glass_art/build_textures.py 와 맞춰야 한다
  // ══════════════════════════════════════════════════════════════
  var TG = 'kubejs:textures/gui/trade_glass/'
  var TEXDEF = {
    win9: { path: TG + 'win9.png', size: [48, 48], corner: 12 },
    modalBg: { path: TG + 'modalBg.png', size: [48, 48], corner: 12 },
    card: { path: TG + 'card.png', size: [36, 36], corner: 9 },
    inset: { path: TG + 'inset.png', size: [32, 32], corner: 8 },
    field: { path: TG + 'field.png', size: [16, 16], corner: 4 },
    slot: { path: TG + 'slot.png', size: [20, 20], corner: 5 },
    slotSel: { path: TG + 'slotSel.png', size: [20, 20], corner: 5 },
    rowHov: { path: TG + 'rowHov.png', size: [16, 16], corner: 4 },
    chip: { path: TG + 'chip.png', size: [24, 24], corner: 6 },
    chipHov: { path: TG + 'chipHov.png', size: [24, 24], corner: 6 },
    apply: { path: TG + 'apply.png', size: [24, 24], corner: 6 },
    applyHov: { path: TG + 'applyHov.png', size: [24, 24], corner: 6 },
    btnOn: { path: TG + 'btnOn.png', size: [32, 32], corner: 8 },
    btnOnHov: { path: TG + 'btnOnHov.png', size: [32, 32], corner: 8 },
    btnGhost: { path: TG + 'btnGhost.png', size: [32, 32], corner: 8 },
    btnGhostHov: { path: TG + 'btnGhostHov.png', size: [32, 32], corner: 8 },
    btnOff: { path: TG + 'btnOff.png', size: [32, 32], corner: 8 },
    btnDanger: { path: TG + 'btnDanger.png', size: [32, 32], corner: 8 },
    btnDangerHov: { path: TG + 'btnDangerHov.png', size: [32, 32], corner: 8 },
    btnOkSoft: { path: TG + 'btnOkSoft.png', size: [32, 32], corner: 8 },
    pillOn: { path: TG + 'pillOn.png', size: [28, 28], corner: 7 },
    pillGold: { path: TG + 'pillGold.png', size: [28, 28], corner: 7 },
    pillOff: { path: TG + 'pillOff.png', size: [28, 28], corner: 7 },
    tipBg: { path: TG + 'tipBg.png', size: [32, 32], corner: 8 },
    closeC: { path: TG + 'closeC.png', size: [32, 32], corner: 8 },
    closeCHov: { path: TG + 'closeCHov.png', size: [32, 32], corner: 8 },
    arrowBg: { path: TG + 'arrowBg.png', size: [36, 36], corner: 9 },
    arrowOn: { path: TG + 'arrowOn.png', size: [36, 36], corner: 9 },
    sealOn: { path: TG + 'seal_on.png', size: [88, 88], corner: 0 },
    sealOff: { path: TG + 'seal_off.png', size: [88, 88], corner: 0 },
    glow: { path: TG + 'glow.png', size: [128, 128], corner: 0 },
    icons: { path: TG + 'icons.png', size: [512, 64], corner: 0 }
  }
  // icons.png 칸 순서 — build_textures.py 의 ICONS 와 같아야 한다
  var ICON_IDX = { swap: 0, check: 1, x: 2, coins: 3, lock: 4, clock: 5, user: 6, shield: 7 }
  var ICON_CELL = 64
  var ICON_COUNT = 8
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

  function safe(label, fn) {
    try { return fn() } catch (e) {
      logOnce(label, e)
      return undefined
    }
  }

  // ══════════════════════════════════════════════════════════════
  // 색 · 그리기 도구 — 모노 다크 글래스 (어두운 옵시디언 위 흰 글자)
  // ══════════════════════════════════════════════════════════════
  function argb(a, r, g, b) {
    return (((a & 0xFF) << 24) | ((r & 0xFF) << 16) | ((g & 0xFF) << 8) | (b & 0xFF)) | 0
  }

  function rgbOf(col) {
    var c = col | 0
    return { r: (c >> 16) & 0xFF, g: (c >> 8) & 0xFF, b: c & 0xFF, a: (c >>> 24) & 0xFF }
  }

  var C = {
    dim: (0xC0060810 | 0),          // 전체 어둠 베일
    veil: (0xD8060910 | 0),          // 결과 오버레이 베일
    txt: (0xFFF2F5FA | 0),           // 본문 흰 글자
    txtDim: (0xFFAEB8C6 | 0),
    txtFaint: (0xFF7C8796 | 0),
    gold: (0xFFF0C878 | 0),
    goldHi: (0xFFFFE4A5 | 0),
    brass: (0xFFF0C878 | 0),
    cream: (0xFFF5F7FA | 0),
    ink: (0xFF06231C | 0),           // 에메랄드 버튼 위 짙은 잉크
    red: (0xFFFF7A70 | 0),
    redHi: (0xFFFFA8A0 | 0),
    green: (0xFF34D399 | 0),         // 에메랄드
    greenHi: (0xFF6EE7B7 | 0),
    blue: (0xFF7CC8FF | 0),
    purple: (0xFFC77DFF | 0),
    shadow: (0x99000000 | 0),
    hair: (0x16FFFFFF | 0),          // 구분선 헤어라인 (white 9%)
    softLine: (0x0FFFFFFF | 0)
  }

  // 등급 색 — 공유 파일의 어두운 배경 기준 색을 그대로 쓴다
  function gradeCol(grade) {
    var c = null
    try { c = TA.gradeColor(String(grade || '')) } catch (e) { c = null }
    if (c === null || c === undefined) return C.txt
    return c | 0
  }
  function gradeColHi(grade) {
    var c = null
    try { c = TA.gradeColorHi(String(grade || '')) } catch (e) { c = null }
    if (c === null || c === undefined) return C.txt
    return c | 0
  }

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

  function fitText(font, text, maxW) {
    var s = String(text === undefined || text === null ? '' : text)
    if (strW(font, s) <= maxW) return s
    var out = s
    while (out.length > 1 && strW(font, out + '…') > maxW) out = out.substring(0, out.length - 1)
    return out + '…'
  }

  function hit(mx, my, x, y, w, h) {
    return mx >= x && mx < x + w && my >= y && my < y + h
  }

  // 작은 마름모 장식 (섹션 머리글 불릿 등) — r = 반지름(px)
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

  function drawModalBg(g, x, y, w, h) {
    var ok = txNine(g, 'modalBg', x, y, w, h)
    if (!ok) {
      fillRect(g, x, y, w, h, (0xF60B0C10 | 0))
      box(g, x, y, w, h, (0x42FFFFFF | 0))
      box(g, x + 1, y + 1, w - 2, h - 2, (0x0FFFFFFF | 0))
    }
    return ok
  }

  // 안쪽 카드 배경 (9조각 card · 없으면 유리 폴백)
  function drawCardBg(g, x, y, w, h) {
    var ok = txNine(g, 'card', x, y, w, h)
    if (!ok) fallbackPanel(g, x, y, w, h, (0xBD111318 | 0), (0x20FFFFFF | 0))
    return ok
  }

  // 들어간 홈 배경 (9조각 field) — 없으면 어두운 홈 + 테
  function drawFieldBg(g, x, y, w, h) {
    var ok = txNine(g, 'field', x, y, w, h)
    if (!ok) fallbackPanel(g, x, y, w, h, (0xCC08090C | 0), (0x28FFFFFF | 0))
    return ok
  }

  // 입력칸 EditBox 공통 모양 — 테두리 없이 홈 위에 밝은 글씨만 (상점 검색칸과 같은 방식)
  function styleBox(b) {
    if (!b) return
    try { b.setBordered(false) } catch (e1) {}
    try { b.setTextColor((0xFFF2F5FA | 0)) } catch (e2) {}
    try { b.setTextShadow(false) } catch (e3) {}
    try { b.setTextColorUneditable((0xFF7C8796 | 0)) } catch (e4) {}
  }

  // 서버 금액이 바뀌었을 때 입력칸 값을 맞춘다 (사용자가 입력 중이면 건드리지 않는다)
  function syncMoneyBox(st, screen) {
    if (!st || !st.moneyBox) return
    if (!st.boxDirty) return
    var focused = null
    try { focused = screen && screen.getFocused ? screen.getFocused() : null } catch (e) { focused = null }
    if (focused === st.moneyBox) return
    try { st.moneyBox.setValue(String(st.moneyText || '0')) } catch (e2) {}
    st.boxDirty = false
  }

  // EditBox 는 화면이 직접 그려 준다
  function drawWidgetAt(g, widget, mx, my, pt, z) {
    if (!g || !widget) return false
    var vis = true
    try { vis = (widget.visible !== false) } catch (eV) { vis = true }
    if (!vis) return false
    var pushed = false
    try {
      g.pose().pushPose()
      pushed = true
      g.pose().translate(0, 0, Number(z) || 0)
      if (typeof widget.render === 'function') {
        widget.render(g, mx, my, pt)
        return true
      }
      if (typeof widget.renderWidget === 'function') {
        widget.renderWidget(g, mx, my, pt)
        return true
      }
      return false
    } catch (e) {
      return false
    } finally {
      // push 가 실패했는데 pop 하면 바깥 pose 스택이 깨져 렌더 크래시가 난다
      if (pushed) { try { g.pose().popPose() } catch (e2) {} }
    }
  }

  function clampInt(v, lo, hi) {
    var n = Math.floor(Number(v) || 0)
    if (n < lo) n = lo
    if (n > hi) n = hi
    return n
  }

  // ══════════════════════════════════════════════════════════════
  // 아이템 · 소리 · 시간
  // ══════════════════════════════════════════════════════════════
  var stackCache = {}
  // renderItem 이 한 번 터진 아이템은 다시 그리지 않는다 (매 프레임 재시도 방지)
  var badItemKeys = {}

  // 인첸트 직접 세팅용 레지스트리 (없으면 글린트·툴팁 폴백)
  function regAccess() {
    try { return (mc && mc.level) ? mc.level.registryAccess() : null } catch (e) { return null }
  }

  function stackFor(rec) {
    if (!rec) return null
    var key = String(rec.id) + '\u0001' + String(rec.comps || '')
    if (stackCache[key] !== undefined) {
      var cached = stackCache[key]
      if (cached) {
        try { cached.setCount(Math.max(1, Math.floor(Number(rec.count) || 1))) } catch (eC) {}
      }
      return cached
    }
    // ⚠ Item.of/makeStack 직접 호출 금지 — 없는 ID·인첸트 컴포넌트는
    //   클라이언트에서 잡히지 않는 예외를 던진다(2026-12-16 렌더 크래시).
    //   표시용은 makeDisplayStack 만 쓴다. 실패(null)도 캐시해 재시도하지 않는다.
    var st = null
    try {
      st = TA.makeDisplayStack(String(rec.id), Math.max(1, Math.floor(Number(rec.count) || 1)), String(rec.comps || ''), regAccess())
    } catch (e) { st = null }
    stackCache[key] = st
    return st
  }

  function drawItemAt(g, rec, cx, cy, scale) {
    if (!g || !rec) return
    var badKey = String(rec.id) + '\u0001' + String(rec.comps || '')
    if (badItemKeys[badKey]) return
    var st = null
    try { st = stackFor(rec) } catch (e0) { st = null }
    if (!st) return
    var s = Number(scale) || 1
    if (!isFinite(s) || s <= 0) s = 1
    if (s > 4) s = 4
    var half = 8 * s
    var pushed = false
    try {
      g.pose().pushPose()
      pushed = true
      g.pose().translate(Math.round(cx - half), Math.round(cy - half), 0)
      g.pose().scale(s, s, 1)
      g.renderItem(st, 0, 0)
    } catch (e) {
      badItemKeys[badKey] = 1
      try { console.error('[거래] 아이템 그리기 실패, 건너뜀: ' + rec.id + ' / ' + e) } catch (eLog) {}
    } finally {
      if (pushed) { try { g.pose().popPose() } catch (e2) {} }
    }
  }

  function nowMs() {
    try { var n = Date.now(); if (n) return Number(n) } catch (e) {}
    return 0
  }

  var McSoundEvents = null
  try { McSoundEvents = Java.loadClass('net.minecraft.sounds.SoundEvents') } catch (eS) { McSoundEvents = null }
  var McSimpleSound = null
  try { McSimpleSound = Java.loadClass('net.minecraft.client.resources.sounds.SimpleSoundInstance') } catch (eSS) { McSimpleSound = null }

  function soundField(name) {
    if (!McSoundEvents) return null
    try {
      var v = McSoundEvents[name]
      if (v === undefined || v === null) return null
      try { if (typeof v.value === 'function') return v.value() } catch (e1) {}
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
      try {
        if (McSimpleSound && mc && typeof mc.getSoundManager === 'function') {
          var mgr = mc.getSoundManager()
          if (mgr) {
            var inst = null
            try { inst = McSimpleSound.forUI(ev, p) } catch (e4) { inst = McSimpleSound.forUI(ev, p, vol) }
            if (inst) { mgr.play(inst); return true }
          }
        }
      } catch (e5) {}
      try {
        var pl = mc ? mc.player : null
        if (pl && typeof pl.playSound === 'function') { pl.playSound(ev, vol, p); return true }
      } catch (e6) {}
      return false
    } catch (eAll) { return false }
  }

  var SFX = {
    click: [['UI_BUTTON_CLICK', 1.0, 0.30]],
    open: [['UI_TOAST_IN', 1.05, 0.30], ['AMETHYST_BLOCK_CHIME', 1.3, 0.14]],
    add: [['ITEM_PICKUP', 1.4, 0.22]],
    remove: [['UI_BUTTON_CLICK', 0.8, 0.22]],
    ready: [['NOTE_BLOCK_PLING', 1.5, 0.30], ['AMETHYST_BLOCK_CHIME', 1.1, 0.16]],
    unready: [['NOTE_BLOCK_BASS', 0.9, 0.24]],
    confirm: [['ANVIL_USE', 1.15, 0.40], ['NOTE_BLOCK_PLING', 1.7, 0.24]],
    done: [['PLAYER_LEVELUP', 1.0, 0.85], ['AMETHYST_BLOCK_CHIME', 1.45, 0.5], ['NOTE_BLOCK_PLING', 1.8, 0.2]],
    cancel: [['ANVIL_LAND', 0.6, 0.6], ['NOTE_BLOCK_BASS', 0.55, 0.3]],
    invite: [['NOTE_BLOCK_PLING', 1.35, 0.34], ['UI_TOAST_IN', 1.1, 0.24]]
  }

  function playSfxSet(key) {
    var set = SFX[key]
    if (!set) return
    for (var i = 0; i < set.length; i++) playSfx(set[i][0], set[i][1], set[i][2])
  }

  // ══════════════════════════════════════════════════════════════
  // 레이아웃 — 카드형 (사이드바 없는 독립 모달 · 수치는 이전 버전 그대로)
  // ══════════════════════════════════════════════════════════════
  var SLOT = 24          // 제안 칸 한 칸 크기
  var SLOT_GAP = 2       // 제안 칸 사이 간격
  var ROW_H = 11         // 가방 목록 한 줄
  var MONEY_H = 14       // 송금 입력 홈 높이
  var CHIP_H = 14        // 빠른 금액 칩 높이

  function layoutOf(sw, sh) {
    var W = Math.min(478, Math.max(404, sw - 20))
    var H = Math.min(268, Math.max(228, sh - 14))
    var x = Math.floor((sw - W) / 2)
    var y = Math.floor((sh - H) / 2)
    var inner = 16
    var consoleH = clampInt(Math.round(H * 0.20), 48, 56)
    var consoleY = y + H - 12 - consoleH
    var bodyY = y + 30
    var bodyH = Math.max(64, consoleY - 5 - bodyY)
    var availW = W - inner * 2
    var leftW = clampInt(Math.round(availW * 0.335), 122, 150)
    var gap = 8
    var rightW = availW - leftW - gap
    var gutter = 24
    var colW = Math.floor((rightW - gutter) / 2)
    var inv = { x: x + inner, y: bodyY, w: leftW, h: bodyH }
    var mine = { x: x + inner + leftW + gap, y: bodyY, w: colW, h: bodyH }
    var theirs = { x: mine.x + colW + gutter, y: bodyY, w: colW, h: bodyH }
    // 제안 칸: 3열 × 2행
    var gridW = SLOT * 3 + SLOT_GAP * 2
    var gridH = SLOT * 2 + SLOT_GAP
    var gx = mine.x + Math.floor((colW - gridW) / 2)
    var gy = mine.y + 18
    var tgx = theirs.x + Math.floor((colW - gridW) / 2)
    var tgy = theirs.y + 18
    var arrow = {
      x: mine.x + colW + Math.floor((gutter - 18) / 2),
      y: gy + Math.floor((gridH - 18) / 2),
      w: 18, h: 18
    }
    // 가방 목록 줄 수
    var listTop = inv.y + 19
    var listH = inv.h - 19 - 6
    var rows = Math.max(3, Math.floor(listH / ROW_H))
    // console
    var btnH = 20
    var btnY = consoleY + consoleH - 5 - btnH
    var cancelW = 48
    var confirmW = 66
    var readyW = 68
    var pad = 3
    var cancelX = x + inner + availW - cancelW
    var confirmX = cancelX - pad - confirmW
    var readyX = confirmX - pad - readyW
    // 송금 줄: [송금] [입력 홈] [적용] — 카드 안쪽 폭에 맞춰 줄인다
    var moneyY = gy + gridH + 6
    var labelW = 20
    var applyW = 24
    var moneyBoxW = Math.min(58, colW - 7 - labelW - 4 - 3 - applyW - 7)
    if (moneyBoxW < 36) moneyBoxW = 36
    var moneyBox = { x: mine.x + 7 + labelW + 4, y: moneyY, w: moneyBoxW, h: MONEY_H }
    var apply = { x: moneyBox.x + moneyBox.w + 3, y: moneyY, w: applyW, h: MONEY_H }
    // 빠른 금액 칩 5개 (1천 · 1만 · 10만 · 최대 · 0) — 폭을 비례로 나눈다
    var chipRowX = mine.x + 4
    var chipRowW = colW - 8
    var cgap = 2
    var cw1 = Math.round(chipRowW * 0.175)
    var cw2 = cw1
    var cw3 = Math.round(chipRowW * 0.23)
    var cw4 = Math.round(chipRowW * 0.205)
    var cw5 = chipRowW - (cw1 + cw2 + cw3 + cw4 + cgap * 4)
    if (cw5 < 12) cw5 = 12
    var chipY = moneyY + MONEY_H + 4
    var q1x = chipRowX
    var q2x = q1x + cw1 + cgap
    var q3x = q2x + cw2 + cgap
    var q4x = q3x + cw3 + cgap
    var q5x = q4x + cw4 + cgap
    return {
      sw: sw, sh: sh,
      x: x, y: y, w: W, h: H, inner: inner,
      icon: { x: x + inner, y: y + 6, w: 16, h: 16 },
      title: { x: x + inner + 21, y: y + 10, w: 120, h: 10 },
      close: { x: x + W - inner - 18, y: y + 5, w: 18, h: 18 },
      bodyY: bodyY, bodyH: bodyH,
      inv: inv, mine: mine, theirs: theirs, arrow: arrow,
      gridW: gridW, gridH: gridH, gx: gx, gy: gy, tgx: tgx, tgy: tgy,
      listTop: listTop, listH: listH, rows: rows,
      console: { x: x + inner, y: consoleY, w: availW, h: consoleH },
      btnY: btnY, btnH: btnH,
      ready: { x: readyX, y: btnY, w: readyW, h: btnH },
      confirm: { x: confirmX, y: btnY, w: confirmW, h: btnH },
      cancel: { x: cancelX, y: btnY, w: cancelW, h: btnH },
      moneyBox: moneyBox,
      apply: apply,
      q1: { x: q1x, y: chipY, w: cw1, h: CHIP_H },
      q2: { x: q2x, y: chipY, w: cw2, h: CHIP_H },
      q3: { x: q3x, y: chipY, w: cw3, h: CHIP_H },
      q4: { x: q4x, y: chipY, w: cw4, h: CHIP_H },
      q5: { x: q5x, y: chipY, w: cw5, h: CHIP_H }
    }
  }

  // ══════════════════════════════════════════════════════════════
  // 상태
  // ══════════════════════════════════════════════════════════════
  function newState() {
    return {
      kind: 'open',
      sid: '',
      stage: ST.OPEN,
      side: 'A',
      meName: '',
      otherName: '',
      myItems: [],
      otherItems: [],
      myMoney: 0,
      otherMoney: 0,
      myReady: false,
      otherReady: false,
      myConfirm: false,
      otherConfirm: false,
      myBalance: -1,
      inv: [],
      msg: '',
      deadline: 0,
      skew: 0,
      invScroll: 0,
      moneyText: '0',
      moneySent: 0,
      ended: false,
      endOk: false,
      endAt: 0,
      openedAt: 0,
      hoverTip: null,
      lastRefresh: 0,
      moneyBox: null,
      boxDirty: false,
      readyAt: 0,
      lastSpaceAt: 0
    }
  }

  function decodeInv(text) {
    var lines = TA.splitLines(text)
    var out = []
    for (var i = 0; i < lines.length; i++) {
      var f = TA.unpackRec(lines[i])
      if (f.length < 7) continue
      out.push({
        slot: Math.floor(TA.numOf(f[0], -1)),
        id: String(f[1]),
        count: Math.max(1, Math.floor(TA.numOf(f[2], 1))),
        comps: String(f[3]),
        name: String(f[4] || f[1]),
        grade: String(f[5]),
        enh: Math.floor(TA.numOf(f[6], 0)),
        key: String(f[1]) + '\u0001' + TA.compsKey(f[3])
      })
    }
    return out
  }

  // 조각 전송된 긴 텍스트 합치기 (구형 서버의 단일 필드도 폴백으로 읽는다)
  function joinedText(d, key) {
    var n = 0
    try { n = Math.floor(TA.numOf(d.getDouble(key + 'Parts'), 0)) } catch (e) { n = 0 }
    if (!(n > 0)) return String(d.getString(key) || '')
    if (n > 512) n = 512
    var parts = []
    for (var i = 0; i < n; i++) parts.push(String(d.getString(key + i) || ''))
    return parts.join('')
  }

  // 긴 텍스트를 12000자 조각 필드로 나눠 담기 (서버 joinedText가 합친다)
  function putChunked(data, key, full) {
    var s = String(full || '')
    var parts = []
    for (var ci = 0; ci < s.length && parts.length < 512; ci += 12000) {
      parts.push(s.substring(ci, ci + 12000))
    }
    if (parts.length === 0) parts.push('')
    data[key + 'Parts'] = parts.length
    for (var pi = 0; pi < parts.length; pi++) data[key + pi] = parts[pi]
    data[key] = ''
    return data
  }

  function applyPatch(st, d) {
    st.sid = String(TA.unesc(String(d.getString('sid') || '')))
    st.stage = String(d.getString('stage') || ST.OPEN)
    st.side = String(d.getString('side') || 'A')
    st.meName = TA.unesc(String(d.getString('meName') || ''))
    st.otherName = TA.unesc(String(d.getString('otherName') || ''))
    st.myItems = TA.decodeItems(joinedText(d, 'myItems'))
    st.otherItems = TA.decodeItems(joinedText(d, 'otherItems'))
    var prevMoney = Math.floor(Number(st.myMoney) || 0)
    st.myMoney = Math.floor(TA.numOf(d.getDouble('myMoney'), 0))
    // 서버가 알려 준 송금액이 기준이다 — 입력칸도 따라가게 표시(입력 중이면 syncMoneyBox 가 건너뛴다)
    st.moneySent = st.myMoney
    st.moneyText = String(st.myMoney)
    st.boxDirty = true
    st.otherMoney = Math.floor(TA.numOf(d.getDouble('otherMoney'), 0))
    var wasReady = Boolean(st.myReady)
    st.myReady = Boolean(d.getBoolean('myReady'))
    if (st.myReady && !wasReady) st.readyAt = nowMs()
    st.otherReady = Boolean(d.getBoolean('otherReady'))
    st.myConfirm = Boolean(d.getBoolean('myConfirm'))
    st.otherConfirm = Boolean(d.getBoolean('otherConfirm'))
    st.myBalance = Math.floor(TA.numOf(d.getDouble('myBalance'), -1))
    st.inv = decodeInv(joinedText(d, 'invText'))
    st.msg = TA.unesc(String(d.getString('msg') || ''))
    st.deadline = Number(TA.numOf(d.getDouble('deadline'), 0))
    var srvNow = Math.round(TA.numOf(d.getDouble('now'), 0))
    if (srvNow > 0) st.skew = srvNow - nowMs()
    if (st.stage !== ST.OPEN && st.stage !== ST.READY && st.stage !== ST.CONFIRM) {
      st.ended = true
      st.endOk = (st.stage === ST.DONE)
    }
  }

  // ══════════════════════════════════════════════════════════════
  // 화면
  // ══════════════════════════════════════════════════════════════
  var activeTrade = null

  function openTradeScreen(st, d) {
    var scr = null
    var closeSent = false

    function sendCloseOnce() {
      if (closeSent) return
      try { if (scr && scr.__tradeEnded) return } catch (e0) {}
      closeSent = true
      try { if (mc.player) mc.player.sendData(CH.TRADE_ACT, { act: 'close', sid: String(st.sid || '') }) } catch (e) {}
    }

    function doAction(st2, action) {
      if (!action) return
      if (action === 'cancel') {
        playSfxSet('cancel')
        try { mc.player.sendData(CH.TRADE_ACT, { act: 'cancel', sid: String(st2.sid || '') }) } catch (e1) {}
        return
      }
      if (action === 'ready') {
        if (st2.ended) return
        var on = !st2.myReady
        playSfxSet(on ? 'ready' : 'unready')
        try { mc.player.sendData(CH.TRADE_ACT, { act: 'ready', on: on, sid: String(st2.sid || '') }) } catch (e2) {}
        return
      }
      if (action === 'confirm') {
        if (st2.ended) return
        if (!(st2.myReady && st2.otherReady)) {
          st2.msg = '양쪽 모두 준비 완료해야 확정할 수 있습니다.'
          return
        }
        playSfxSet('confirm')
        try { mc.player.sendData(CH.TRADE_ACT, { act: 'confirm', sid: String(st2.sid || '') }) } catch (e3) {}
        return
      }
      if (action.indexOf('add:') === 0) {
        var slot = Math.floor(Number(action.substring(4)))
        if (!(slot >= 0)) return
        if (st2.myItems.length >= T.MAX_SLOTS) {
          st2.msg = '거래 칸은 ' + T.MAX_SLOTS + '칸까지입니다.'
          playSfxSet('unready')
          return
        }
        playSfxSet('add')
        var expectAdd = ''
        for (var ai = 0; ai < st2.inv.length; ai++) {
          if (st2.inv[ai].slot === slot) { expectAdd = String(st2.inv[ai].key || ''); break }
        }
        try { mc.player.sendData(CH.TRADE_ACT, putChunked({ act: 'add', slot: slot, sid: String(st2.sid || '') }, 'expectKey', expectAdd)) } catch (e4) {}
        return
      }
      if (action.indexOf('take:') === 0) {
        var idx = Math.floor(Number(action.substring(5)))
        if (!(idx >= 0)) return
        playSfxSet('remove')
        var expectTake = (idx < st2.myItems.length) ? String(st2.myItems[idx].key || '') : ''
        try { mc.player.sendData(CH.TRADE_ACT, putChunked({ act: 'take', idx: idx, sid: String(st2.sid || '') }, 'expectKey', expectTake)) } catch (e5) {}
        return
      }
      if (action.indexOf('money:') === 0) {
        if (action === 'money:all') {
          var bal = Math.floor(Number(st2.myBalance) || 0)
          sendMoney(st2, Math.max(0, Math.min(T.MAX_MONEY, bal)))
          return
        }
        if (action === 'money:zero') {
          sendMoney(st2, 0)
          return
        }
        var add = Math.floor(Number(action.substring(6)))
        if (!isFinite(add)) return
        var next = Math.max(0, Math.floor(Number(st2.moneySent) || 0) + add)
        if (next > T.MAX_MONEY) next = T.MAX_MONEY
        sendMoney(st2, next)
        return
      }
    }

    function sendMoney(st2, amount) {
      var raw = Number(amount)
      if (!isFinite(raw)) raw = 0
      var amt = Math.max(0, Math.min(T.MAX_MONEY, Math.floor(raw)))
      if (amt === Math.floor(Number(st2.moneySent) || 0)) return
      st2.moneySent = amt
      st2.moneyText = String(amt)
      playSfxSet('click')
      try { mc.player.sendData(CH.TRADE_ACT, { act: 'money', amount: amt, sid: String(st2.sid || '') }) } catch (e) {}
    }

    function applyMoneyBox(st2) {
      var box = st2.moneyBox
      if (!box) return
      var raw = String(box.getValue() || '')
      var v = TA.parseMoney(raw)
      if (v < 0) {
        st2.msg = '금액은 숫자로 입력해 주세요.'
        try { box.setValue(String(st2.moneySent)) } catch (e) {}
        return
      }
      sendMoney(st2, v)
    }

    scr = new JavaAdapter(McScreen, {
      init() {
        this.super$init()
        var L = layoutOf(this.width, this.height)
        // 테두리 없는 입력칸 — 글자는 위젯 x(홈 안쪽 4px) 에서 시작하고 세로는 14px 홈 가운데에 앉는다
        var box = new McEditBox(this.font, L.moneyBox.x + 4, L.moneyBox.y, L.moneyBox.w - 8, MONEY_H, Text.of('송금액'))
        try { box.setMaxLength(12) } catch (e1) {}
        try { box.setValue(String(st.moneyText || '0')) } catch (e2) {}
        try { box.setHint(Text.of('송금액')) } catch (e3) {}
        styleBox(box)
        // addRenderableWidget 금지: 직접 그리기와 겹쳐 글자가 두 겹이 된다 (포커스는 클릭에서 수동 지정)
        st.moneyBox = box
      },

      renderBackground(g, mx, my, partialTick) {},

      render(g, mx, my, partialTick) {
        this.super$renderBackground(g, mx, my, partialTick)
        var font = this.font
        var st2 = st
        st.hoverTip = null
        var clicks = []
        var L = layoutOf(this.width, this.height)

        // 창 위치가 바뀌어도 입력칸이 따라간다
        try {
          if (st2.moneyBox) {
            st2.moneyBox.setX(L.moneyBox.x + 4)
            st2.moneyBox.setY(L.moneyBox.y)
          }
        } catch (eMW) {}
        syncMoneyBox(st2, this)

        // 배경 — 어두운 베일 위에 옵시디언 유리 창
        fillRect(g, 0, 0, this.width, this.height, C.dim)
        drawWindowBg(g, L.x, L.y, L.w, L.h)

        // 머리글 — ⇄ 배지 + 제목 + 보조 문구 (왼쪽), 닫기 단추 (오른쪽)
        var iconTile = txNine(g, 'arrowBg', L.icon.x, L.icon.y, L.icon.w, L.icon.h)
        if (!iconTile) fallbackPanel(g, L.icon.x, L.icon.y, L.icon.w, L.icon.h, (0x14FFFFFF | 0), (0x30FFFFFF | 0))
        var iconOk = txIcon(g, 'swap', L.icon.x + 8, L.icon.y + 8, 11, C.greenHi, 1)
        if (!iconOk) drawCenter(g, font, '⇄', L.icon.x + 8, L.icon.y + 4, C.greenHi, false)
        drawStr(g, font, '1 : 1 안전 거래', L.title.x, L.title.y, C.txt, false)
        var titleW = strW(font, '1 : 1 안전 거래')
        var subX = L.title.x + titleW + 8
        var subMax = L.close.x - 10 - subX
        if (subMax > 36) drawStr(g, font, fitText(font, '양쪽 준비 후 교환', subMax), subX, L.title.y + 1, C.txtFaint, false)
        // 머리글 아래 헤어라인
        fillRect(g, L.x + L.inner, L.y + 26, L.w - L.inner * 2, 1, C.hair)

        // 닫기
        var closeHov = hit(mx, my, L.close.x, L.close.y, L.close.w, L.close.h)
        var closeOk = txNine(g, closeHov ? 'closeCHov' : 'closeC', L.close.x, L.close.y, L.close.w, L.close.h)
        if (!closeOk) {
          fillRect(g, L.close.x, L.close.y, L.close.w, L.close.h, closeHov ? (0x24FFFFFF | 0) : (0x140E1014 | 0))
          box(g, L.close.x, L.close.y, L.close.w, L.close.h, closeHov ? (0x9EFFFFFF | 0) : (0x58FFFFFF | 0))
        }
        var closeIconOk = txIcon(g, 'x', L.close.x + L.close.w / 2, L.close.y + L.close.h / 2, 10, closeHov ? C.txt : C.txtDim, 1)
        if (!closeIconOk) drawCenter(g, font, 'X', L.close.x + L.close.w / 2, L.close.y + 5, C.txt, false)
        clicks.push({ x: L.close.x, y: L.close.y, w: L.close.w, h: L.close.h, action: 'cancel' })

        drawInvList(g, font, L, st2, mx, my, clicks)
        drawOfferCol(g, font, L, st2, true, mx, my, clicks)
        drawOfferCol(g, font, L, st2, false, mx, my, clicks)
        drawArrow(g, font, L, st2, mx, my)
        drawConsole(g, font, L, st2, mx, my, clicks)

        if (st2.ended) drawResult(g, font, L, st2, mx, my)
        // 결과 카드가 떠 있는 동안에는 입력칸·툴팁을 그리지 않는다 (카드 위로 글자가 겹침)
        if (!st2.ended) drawWidgetAt(g, st2.moneyBox, mx, my, partialTick, 0)
        if (st2.hoverTip && !st2.ended) drawTooltip(g, font, mx, my, this.width, this.height, st2.hoverTip)

        this.__clicks = clicks
        this.__tradeLayout = L
      },

      mouseClicked(mx, my, button) {
        if (button !== 0) return this.super$mouseClicked(mx, my, button)
        var st2 = st
        if (st2.ended) {
          // 결과 화면은 아무 곳이나 누르면 닫힌다
          if ((nowMs() - Number(st2.endAt)) > 350) {
            try { if (scr) scr.__tradeEnded = true } catch (eE) {}
            mc.setScreen(null)
          }
          return true
        }
        // 송금액 입력칸은 위젯 목록에 없으므로(직접 그리기와 이중 표시 방지) 포커스를 수동 지정한다
        // — 위젯은 글자 자리만큼 안쪽에 앉아 있어서 클릭은 보이는 입력 홈 전체로 받는다
        var Lm = layoutOf(this.width, this.height)
        try {
          if (st2.moneyBox && st2.moneyBox.visible !== false && hit(mx, my, Lm.moneyBox.x, Lm.moneyBox.y, Lm.moneyBox.w, Lm.moneyBox.h)) {
            try { this.setFocused(st2.moneyBox) } catch (eFoc) {}
            try { st2.moneyBox.mouseClicked(mx, my, button) } catch (eClk) {}
            return true
          }
        } catch (eBox) {}
        if (this.__clicks) {
          for (var i = this.__clicks.length - 1; i >= 0; i--) {
            var a = this.__clicks[i]
            if (!hit(mx, my, a.x, a.y, a.w, a.h)) continue
            if (a.action === 'apply') {
              applyMoneyBox(st2)
              return true
            }
            if (a.action) doAction(st2, a.action)
            return true
          }
        }
        return this.super$mouseClicked(mx, my, button)
      },

      mouseScrolled(mx, my, sx, sy) {
        var L = layoutOf(this.width, this.height)
        var st2 = st
        if (!hit(mx, my, L.inv.x, L.inv.y, L.inv.w, L.inv.h)) return false
        var rows = L.rows
        var maxScroll = Math.max(0, st2.inv.length - rows)
        st2.invScroll = clampInt(st2.invScroll + (sy < 0 ? 1 : -1), 0, maxScroll)
        return true
      },

      keyPressed(keyCode, scanCode, modifiers) {
        var st2 = st
        if (keyCode === 256) {
          if (st2.ended) {
            try { if (scr) scr.__tradeEnded = true } catch (eE2) {}
            mc.setScreen(null)
            return true
          }
          playSfxSet('cancel')
          sendCloseOnce()
          mc.setScreen(null)
          return true
        }
        var boxFocused = false
        try {
          var focused = (typeof this.getFocused === 'function') ? this.getFocused() : null
          boxFocused = Boolean(st2.moneyBox && (focused === st2.moneyBox ||
            (typeof st2.moneyBox.isFocused === 'function' && st2.moneyBox.isFocused())))
        } catch (eF) { boxFocused = false }
        if (keyCode === 257 && st2.moneyBox && boxFocused) {
          // Enter — 송금액 적용 (입력칸에 포커스가 있을 때만)
          applyMoneyBox(st2)
          return true
        }
        if (keyCode === 32) {
          // 금액 입력 중 스페이스바는 확정/준비가 아니다 — 입력칸이 받게 넘긴다
          if (boxFocused) return this.super$keyPressed(keyCode, scanCode, modifiers)
          if (st2.ended) return true
          var nowK = nowMs()
          // 키를 누르고 있으면 반복 입력이 들어온다 — 준비 직후 곧바로 확정되는 것을 막는다
          if ((nowK - Number(st2.lastSpaceAt || 0)) < 400) return true
          st2.lastSpaceAt = nowK
          if (st2.myReady) {
            if ((nowK - Number(st2.readyAt || 0)) < 600) return true
            doAction(st2, 'confirm')
          } else doAction(st2, 'ready')
          return true
        }
        return this.super$keyPressed(keyCode, scanCode, modifiers)
      },

      removed() {
        sendCloseOnce()
      },

      isPauseScreen() { return false }
    }, Text.of('1:1 안전 거래'))

    try { scr.__tradeState = st } catch (eS) {}
    return scr
  }

  function openTrade(st, d) {
    var scr = openTradeScreen(st, d)
    mc.setScreen(scr)
    activeTrade = scr
    playSfxSet('open')
  }

  // ══════════════════════════════════════════════════════════════
  // 왼쪽 — 내 가방
  // ══════════════════════════════════════════════════════════════
  function drawInvList(g, font, L, st, mx, my, clicks) {
    var r = L.inv
    drawCardBg(g, r.x, r.y, r.w, r.h)
    diamond(g, r.x + 9, r.y + 9, 2, C.green)
    drawStr(g, font, '내 가방', r.x + 15, r.y + 5, C.txt, false)
    drawRight(g, font, st.inv.length + '칸', r.x + r.w - 8, r.y + 5, C.txtFaint, false)
    fillRect(g, r.x + 7, r.y + 16, r.w - 14, 1, C.hair)

    var rows = L.rows
    var maxScroll = Math.max(0, st.inv.length - rows)
    st.invScroll = clampInt(st.invScroll, 0, maxScroll)
    var y = L.listTop
    if (st.inv.length === 0) {
      drawCenter(g, font, '가방이 비어 있습니다.', r.x + r.w / 2, y + 16, C.txtFaint, false)
      return
    }
    for (var i = 0; i < rows; i++) {
      var idx = st.invScroll + i
      if (idx >= st.inv.length) break
      var it = st.inv[idx]
      var ry = y + i * ROW_H
      var rx = r.x + 4
      var rw = r.w - 8
      var hov = hit(mx, my, rx, ry, rw, ROW_H)
      if (hov) {
        var rs = txNine(g, 'rowHov', rx, ry, rw, ROW_H)
        if (!rs) {
          fillRect(g, rx, ry, rw, ROW_H, (0x18FFFFFF | 0))
          box(g, rx, ry, rw, ROW_H, (0x3DFFFFFF | 0))
        }
        st.hoverTip = itemTip(it, true)
      }
      drawItemAt(g, it, rx + 7, ry + 5, 0.5)
      var nameColor = it.grade ? gradeCol(it.grade) : C.txt
      var tag = it.enh > 0 ? ('+' + it.enh) : ''
      var tagW = tag ? strW(font, tag) + 3 : 0
      var nm = fitText(font, it.name, r.w - 46 - tagW)
      drawStr(g, font, nm, rx + 14, ry + 2, nameColor, false)
      if (tag) drawStr(g, font, tag, rx + 14 + strW(font, nm) + 3, ry + 2, C.goldHi, false)
      if (it.count > 1) drawRight(g, font, 'x' + it.count, r.x + r.w - 7, ry + 2, C.txtDim, false)
      clicks.push({ x: rx, y: ry, w: rw, h: ROW_H, action: 'add:' + it.slot })
    }
    // 스크롤 표시
    if (maxScroll > 0) {
      var trackH = rows * ROW_H
      var barH = Math.max(8, Math.round(trackH * rows / st.inv.length))
      var barY = L.listTop + Math.round((trackH - barH) * (st.invScroll / maxScroll))
      fillRect(g, r.x + r.w - 5, L.listTop, 2, trackH, (0x1FFFFFFF | 0))
      fillRect(g, r.x + r.w - 5, barY, 2, barH, (0xCC34D399 | 0))
    }
  }

  // ══════════════════════════════════════════════════════════════
  // 가운데 — 제안 칸
  // ══════════════════════════════════════════════════════════════
  function drawOfferCol(g, font, L, st, isMine, mx, my, clicks) {
    var r = isMine ? L.mine : L.theirs
    drawCardBg(g, r.x, r.y, r.w, r.h)
    var title = isMine ? '내 제안' : (String(st.otherName || '상대') + '의 제안')
    var tTxt = fitText(font, title, r.w - 16)
    var tw = strW(font, tTxt)
    var tcx = r.x + r.w / 2
    diamond(g, Math.round(tcx - tw / 2 - 6), r.y + 9, 2, isMine ? C.green : C.gold)
    drawStr(g, font, tTxt, Math.round(tcx - tw / 2), r.y + 5, isMine ? C.txt : C.txt, false)

    var items = isMine ? st.myItems : st.otherItems
    var gx = isMine ? L.gx : L.tgx
    var gy = isMine ? L.gy : L.tgy
    for (var i = 0; i < T.MAX_SLOTS; i++) {
      var col = i % 3
      var row = Math.floor(i / 3)
      var sx = gx + col * (SLOT + SLOT_GAP)
      var sy = gy + row * (SLOT + SLOT_GAP)
      var it = i < items.length ? items[i] : null
      var hov = hit(mx, my, sx, sy, SLOT, SLOT)
      var sname = hov ? 'slotSel' : 'slot'
      var drawn = txNine(g, sname, sx, sy, SLOT, SLOT)
      if (!drawn) {
        fillRect(g, sx, sy, SLOT, SLOT, hov ? (0x4010221E | 0) : (0xC00A0B0F | 0))
        box(g, sx, sy, SLOT, SLOT, hov ? (0xE66EE7B7 | 0) : (0x2BFFFFFF | 0))
        fillRect(g, sx + 1, sy + 1, SLOT - 2, 1, C.softLine)
      }
      if (it) {
        drawItemAt(g, it, sx + Math.floor(SLOT / 2), sy + Math.floor(SLOT / 2), 1)
        if (it.count > 1) drawRight(g, font, String(it.count), sx + SLOT - 2, sy + SLOT - 10, C.txt, true)
        if (hov) {
          st.hoverTip = itemTip(it, isMine)
          if (isMine) clicks.push({ x: sx, y: sy, w: SLOT, h: SLOT, action: 'take:' + i })
        }
      }
    }

    var money = isMine ? st.myMoney : st.otherMoney
    if (isMine) {
      var mY = L.moneyBox.y
      drawStr(g, font, '송금', r.x + 7, mY + 3, C.txtDim, false)
      // 입력 홈 — EditBox 는 테 없이 글자만 이 홈 위에 그려진다
      drawFieldBg(g, L.moneyBox.x, L.moneyBox.y, L.moneyBox.w, MONEY_H)
      // 적용 — 에메랄드 칩
      var aHov = hit(mx, my, L.apply.x, L.apply.y, L.apply.w, L.apply.h)
      var aOk = txNine(g, aHov ? 'applyHov' : 'apply', L.apply.x, L.apply.y, L.apply.w, L.apply.h)
      if (!aOk) {
        fillRect(g, L.apply.x, L.apply.y, L.apply.w, L.apply.h, aHov ? (0xFF48E2A8 | 0) : C.green)
        box(g, L.apply.x, L.apply.y, L.apply.w, L.apply.h, C.greenHi)
      }
      drawCenter(g, font, '적용', L.apply.x + L.apply.w / 2, L.apply.y + 3, C.ink, false)
      clicks.push({ x: L.apply.x, y: L.apply.y, w: L.apply.w, h: L.apply.h, action: 'apply' })
      // 핸들러는 'money:' 접두사만 받는다 — 접두사 없는 '+1000' 은 아무 동작도 안 했다
      drawQuick(g, font, L, '1천', L.q1, 'money:+1000', mx, my, clicks)
      drawQuick(g, font, L, '1만', L.q2, 'money:+10000', mx, my, clicks)
      drawQuick(g, font, L, '10만', L.q3, 'money:+100000', mx, my, clicks)
      drawQuick(g, font, L, '최대', L.q4, 'money:all', mx, my, clicks)
      drawQuick(g, font, L, '0', L.q5, 'money:zero', mx, my, clicks)
      // 안내 — 아래 빈자리
      var hintY = L.q1.y + L.q1.h + 6
      if (hintY + 16 < r.y + r.h) {
        drawStr(g, font, fitText(font, '가방 클릭 = 올리기', r.w - 14), r.x + 7, hintY, C.txtFaint, false)
        drawStr(g, font, fitText(font, '제안 칸 클릭 = 내리기', r.w - 14), r.x + 7, hintY + 9, C.txtFaint, false)
      }
    } else {
      // 상대 송금액 — 들어간 홈 판에 동전 + 금액
      var plateW = Math.min(r.w - 20, 96)
      var px = r.x + Math.floor((r.w - plateW) / 2)
      var py = L.moneyBox.y
      drawFieldBg(g, px, py, plateW, MONEY_H)
      var coinOk = txIcon(g, 'coins', px + 11, py + MONEY_H / 2, 9, C.gold, 1)
      if (!coinOk) {
        fillRect(g, px + 7, py + 3, 8, 8, (0xFFF0C878 | 0))
        box(g, px + 7, py + 3, 8, 8, C.gold)
      }
      drawRight(g, font, fitText(font, TA.fmtMoney(money) + '원', plateW - 28), px + plateW - 6, py + 3,
        money > 0 ? C.goldHi : C.txtFaint, false)
      drawCenter(g, font, '상대 송금액', r.x + r.w / 2, py + MONEY_H + 5, C.txtFaint, false)
    }
  }

  function drawQuick(g, font, L, label, box2, action, mx, my, clicks) {
    var hov = hit(mx, my, box2.x, box2.y, box2.w, box2.h)
    var drawn = txNine(g, hov ? 'chipHov' : 'chip', box2.x, box2.y, box2.w, box2.h)
    if (!drawn) {
      fillRect(g, box2.x, box2.y, box2.w, box2.h, hov ? (0x18FFFFFF | 0) : (0x0BFFFFFF | 0))
      box(g, box2.x, box2.y, box2.w, box2.h, hov ? (0x52FFFFFF | 0) : (0x24FFFFFF | 0))
    }
    drawCenter(g, font, label, box2.x + box2.w / 2, box2.y + 3, hov ? C.txt : C.txtDim, false)
    clicks.push({ x: box2.x, y: box2.y, w: box2.w, h: box2.h, action: action })
  }

  function drawArrow(g, font, L, st, mx, my) {
    var a = L.arrow
    var both = (st.myReady && st.otherReady)
    var pulse = 0.5 + 0.5 * Math.sin(nowMs() / 180)
    // 양쪽 준비 완료 — 화살표 뒤로 은은한 에메랄드 글로우
    if (both) {
      var glowOk = txGlow(g, a.x + a.w / 2, a.y + a.h / 2, 34, C.green, 0.20 + 0.16 * pulse)
      if (!glowOk) fillRect(g, a.x - 3, a.y - 3, a.w + 6, a.h + 6, mixColor((0x0034D399 | 0), (0x4034D399 | 0), pulse))
    }
    var bgOk = txNine(g, both ? 'arrowOn' : 'arrowBg', a.x, a.y, a.w, a.h)
    if (!bgOk) {
      fillRect(g, a.x, a.y, a.w, a.h, both ? (0x4034D399 | 0) : (0x0FFFFFFF | 0))
      box(g, a.x, a.y, a.w, a.h, both ? (0xD96EE7B7 | 0) : (0x30FFFFFF | 0))
    }
    var icOk = txIcon(g, 'swap', a.x + a.w / 2, a.y + a.h / 2, 12, both ? C.greenHi : C.txtDim, 1)
    if (!icOk) {
      fillRect(g, a.x + 4, a.y + 6, a.w - 8, 2, both ? C.greenHi : C.txtDim)
      fillRect(g, a.x + 4, a.y + 10, a.w - 8, 2, both ? C.greenHi : C.txtDim)
    }
    if (both) {
      fillRect(g, a.x + 3, a.y + a.h + 2, a.w - 6, 2, mixColor(C.green, C.greenHi, pulse))
    }
  }

  // ══════════════════════════════════════════════════════════════
  // 아래 — 상태 · 버튼
  // ══════════════════════════════════════════════════════════════
  function drawConsole(g, font, L, st, mx, my, clicks) {
    var r = L.console
    drawCardBg(g, r.x, r.y, r.w, r.h)

    // 왼쪽 위: 잔액 판 (들어간 홈 + 동전 + 금액)
    var bal = Math.floor(Number(st.myBalance) || 0)
    var balTxt = (st.myBalance < 0) ? '잔액 확인 불가' : (TA.fmtMoney(bal) + '원')
    var balW = Math.min(Math.floor(r.w * 0.42), 24 + strW(font, balTxt) + 12)
    drawFieldBg(g, r.x + 7, r.y + 3, balW, 15)
    var coinOk = txIcon(g, 'coins', r.x + 16, r.y + 10.5, 10, C.gold, 1)
    if (!coinOk) {
      fillRect(g, r.x + 12, r.y + 6, 8, 8, (0xFFF0C878 | 0))
      box(g, r.x + 12, r.y + 6, 8, 8, C.gold)
    }
    drawStr(g, font, fitText(font, balTxt, balW - 28), r.x + 24, r.y + 6, st.myBalance < 0 ? C.red : C.goldHi, false)

    // 오른쪽 위: 남은 시간
    var remainTxt = ''
    if (st.deadline > 0 && !st.ended) {
      var left = Math.max(0, Number(st.deadline) - (nowMs() + Number(st.skew || 0)))
      remainTxt = TA.fmtClock(left)
    }
    if (remainTxt) {
      var rt = '남은 시간 ' + remainTxt
      var rtw = strW(font, rt)
      drawRight(g, font, rt, r.x + r.w - 8, r.y + 6, C.txtDim, false)
      var clockOk = txIcon(g, 'clock', r.x + r.w - 8 - rtw - 7, r.y + 10.5, 8, C.txtDim, 1)
      if (!clockOk) fillRect(g, r.x + r.w - 8 - rtw - 10, r.y + 8, 5, 5, C.txtDim)
    }

    // 상태 문구 (한 줄)
    var line1 = st.msg
    if (!line1) {
      if (st.ended) line1 = st.endOk ? '거래가 완료되었습니다.' : '거래가 취소되었습니다.'
      else if (st.myConfirm && !st.otherConfirm) line1 = '내가 확정했습니다. 상대의 확정을 기다리는 중…'
      else if (st.myReady && st.otherReady) line1 = '양쪽 준비 완료 — [거래 확정] 을 누르면 교환합니다.'
      else if (st.myReady) line1 = '상대가 준비할 때까지 기다리는 중…'
      else line1 = '아이템·금액을 올린 뒤 [준비 완료] 를 누르세요.'
    }
    var txtMax = Math.max(60, L.ready.x - r.x - 14)
    drawStr(g, font, fitText(font, line1, txtMax), r.x + 7, r.y + 21, C.txt, false)

    // 상대 상태 배지 (에메랄드 · 골드 · 중립 유리 알약)
    var otherLabel = String(st.otherName || '상대')
    var chipTxt = otherLabel + ' : ' + (st.otherConfirm ? '확정' : (st.otherReady ? '준비 완료' : '준비 중'))
    var pillName = st.otherConfirm ? 'pillOn' : (st.otherReady ? 'pillGold' : 'pillOff')
    var pTxtCol = st.otherConfirm ? C.greenHi : (st.otherReady ? C.goldHi : C.txtDim)
    var pTxt = fitText(font, chipTxt, Math.max(24, txtMax - 24))
    var pW = Math.min(txtMax, strW(font, pTxt) + 23)
    var pH = 14
    var pX = r.x + 7
    var pY = r.y + r.h - 5 - pH
    var plOk = txNine(g, pillName, pX, pY, pW, pH)
    if (!plOk) {
      fillRect(g, pX, pY, pW, pH, st.otherConfirm ? (0x3834D399 | 0) : (st.otherReady ? (0x2EF0C878 | 0) : (0x0DFFFFFF | 0)))
      box(g, pX, pY, pW, pH, st.otherConfirm ? (0x9E6EE7B7 | 0) : (st.otherReady ? (0x94F0C878 | 0) : (0x22FFFFFF | 0)))
    }
    var pIconOk = txIcon(g, 'user', pX + 9, pY + pH / 2, 9, pTxtCol, 1)
    if (!pIconOk) diamond(g, pX + 9, pY + 7, 2, pTxtCol)
    drawStr(g, font, pTxt, pX + 15, pY + 3, pTxtCol, false)

    // 버튼 — 준비 · 확정 · 취소
    drawButton(g, font, L.ready, st.myReady ? '준비 취소' : '준비 완료', 'ready',
      st.ended ? 'off' : (st.myReady ? 'ghost' : 'on'), mx, my, clicks,
      st.myReady ? '' : 'shield')
    var canConfirm = st.myReady && st.otherReady && !st.ended
    var confirmKind = 'off'
    var confirmIcon = 'lock'
    if (st.ended) { confirmKind = 'off'; confirmIcon = '' }
    else if (st.myConfirm) { confirmKind = 'oksoft'; confirmIcon = 'check' }
    else if (canConfirm) { confirmKind = 'on'; confirmIcon = '' }
    drawButton(g, font, L.confirm, st.myConfirm ? '확정 완료' : '거래 확정', 'confirm',
      confirmKind, mx, my, clicks, confirmIcon)
    drawButton(g, font, L.cancel, '취소', 'cancel', 'danger', mx, my, clicks, '')
  }

  function drawButton(g, font, rect, label, action, kind, mx, my, clicks, iconName) {
    var hov = hit(mx, my, rect.x, rect.y, rect.w, rect.h)
    var texName = 'btnOff'
    var txtCol = C.txtFaint
    var txtShadow = false
    if (kind === 'on') {
      texName = hov ? 'btnOnHov' : 'btnOn'
      txtCol = C.ink
    } else if (kind === 'ghost') {
      texName = hov ? 'btnGhostHov' : 'btnGhost'
      txtCol = C.txt
    } else if (kind === 'danger') {
      texName = hov ? 'btnDangerHov' : 'btnDanger'
      txtCol = hov ? C.txt : C.redHi
    } else if (kind === 'oksoft') {
      texName = 'btnOkSoft'
      txtCol = C.greenHi
    }
    var drawn = txNine(g, texName, rect.x, rect.y, rect.w, rect.h)
    if (!drawn) {
      var fillC = (0x08FFFFFF | 0)
      var edgeC = (0x18FFFFFF | 0)
      if (kind === 'on') { fillC = hov ? (0xFF48E2A8 | 0) : C.green; edgeC = (0x8CBEFFE8 | 0) }
      else if (kind === 'ghost') { fillC = hov ? (0x1AFFFFFF | 0) : (0x0EFFFFFF | 0); edgeC = hov ? (0x5CFFFFFF | 0) : (0x33FFFFFF | 0) }
      else if (kind === 'danger') { fillC = hov ? (0x52FF7A70 | 0) : (0x33FF7A70 | 0); edgeC = hov ? (0xCCFF7A70 | 0) : (0x8CFF7A70 | 0) }
      else if (kind === 'oksoft') { fillC = (0x2434D399 | 0); edgeC = (0x806EE7B7 | 0) }
      fillRect(g, rect.x, rect.y, rect.w, rect.h, fillC)
      box(g, rect.x, rect.y, rect.w, rect.h, edgeC)
      if (kind === 'on') fillRect(g, rect.x + 1, rect.y + 1, rect.w - 2, 1, (0x6226E7B7 | 0))
    }
    var textY = rect.y + Math.floor((rect.h - 8) / 2)
    var hasIcon = !!iconName && ICON_IDX[iconName] !== undefined
    var lw = strW(font, label)
    if (hasIcon) {
      var totalW = 9 + 2 + lw
      var sx = Math.round(rect.x + (rect.w - totalW) / 2)
      var iconCol = txtCol
      var iOk = txIcon(g, iconName, sx + 4.5, rect.y + rect.h / 2, 9, iconCol, 1)
      if (!iOk) fillRect(g, sx, rect.y + rect.h / 2 - 2, 4, 4, iconCol)
      drawStr(g, font, label, sx + 11, textY, txtCol, txtShadow)
    } else {
      drawCenter(g, font, label, rect.x + rect.w / 2, textY, txtCol, txtShadow)
    }
    clicks.push({ x: rect.x, y: rect.y, w: rect.w, h: rect.h, action: action })
  }

  // ══════════════════════════════════════════════════════════════
  // 결과 화면
  // ══════════════════════════════════════════════════════════════
  function drawResult(g, font, L, st, mx, my) {
    var t = nowMs() - Number(st.endAt)
    var k = Math.max(0, Math.min(1, t / 220))
    fillRect(g, L.x, L.y, L.w, L.h, C.veil)
    var bw = Math.min(L.w - 56, 296)
    var bh = 92
    var grow = Math.round((1 - k) * 6)
    var bx = L.x + Math.floor((L.w - bw) / 2) + grow
    var by = L.y + Math.floor((L.h - bh) / 2) + grow
    var cw = bw - grow * 2
    var ch = bh - grow * 2
    var glowOk = txGlow(g, bx + 36, by + ch / 2, 86, st.endOk ? C.green : C.red, 0.22)
    if (!glowOk) fillRect(g, bx + 14, by + ch / 2 - 22, 44, 44, st.endOk ? (0x1F34D399 | 0) : (0x1FFF7A70 | 0))
    var cardOk = drawModalBg(g, bx, by, cw, ch)
    if (!cardOk) {
      box(g, bx, by, cw, ch, st.endOk ? C.green : C.red)
    }
    // 도장 — 완료: 에메랄드 ✓ · 취소: 레드 ✕
    var sealOk = txFull(g, st.endOk ? 'sealOn' : 'sealOff', bx + 14, by + Math.floor((ch - 44) / 2), 44, 44)
    if (!sealOk) {
      var sCol = st.endOk ? C.green : C.red
      fillRect(g, bx + 22, by + Math.floor(ch / 2) - 14, 28, 28, (0x3334D399 | 0))
      box(g, bx + 22, by + Math.floor(ch / 2) - 14, 28, 28, sCol)
      txIcon(g, st.endOk ? 'check' : 'x', bx + 36, by + Math.floor(ch / 2), 14, sCol, 1)
    }
    var tx = bx + 68
    var tw = cw - 68 - 14
    var title = st.endOk ? '거래 완료' : '거래 취소'
    drawScaled(g, font, title, tx, by + 18, 1.25, st.endOk ? C.greenHi : C.redHi, false)
    var sub = st.msg || (st.endOk ? '아이템과 금액이 교환되었습니다.' : '아이템은 모두 돌아왔습니다.')
    drawStr(g, font, fitText(font, sub, tw), tx, by + 42, C.txt, false)
    var hint = '아무 곳이나 누르면 닫힙니다'
    var pulse = 0.45 + 0.35 * Math.sin(nowMs() / 260)
    drawStr(g, font, hint, tx, by + ch - 20, mixColor(C.txtFaint, C.txt, pulse), false)
  }

  // ══════════════════════════════════════════════════════════════
  // 툴팁
  // ══════════════════════════════════════════════════════════════
  var TOOLTIP_Z = 400

  var ENCH_NAMES = {
    sharpness: '날카로움', smite: '강타', bane_of_arthropods: '살충', knockback: '밀쳐내기',
    fire_aspect: '발화', looting: '약탈', sweeping_edge: '휩쓸기', efficiency: '효율',
    silk_touch: '섬세한 손길', unbreaking: '내구성', fortune: '행운', power: '힘',
    punch: '밀어내기', flame: '화염', infinity: '무한', protection: '보호',
    fire_protection: '화염으로부터 보호', feather_falling: '가벼운 착지',
    blast_protection: '폭발로부터 보호', projectile_protection: '발사체로부터 보호',
    respiration: '호흡', aqua_affinity: '친수성', thorns: '가시', depth_strider: '물갈퀴',
    frost_walker: '차가운 걸음', binding_curse: '귀속 저주', soul_speed: '영혼 가속',
    swift_sneak: '신속한 잠행', mending: '수선', vanishing_curse: '소실 저주',
    impaling: '찌르기', riptide: '급류', loyalty: '충성', channeling: '집전',
    multishot: '다중 발사', quick_charge: '빠른 장전', piercing: '관통',
    luck_of_the_sea: '바다의 행운', lure: '미끼', density: '밀도', breach: '돌파', wind_burst: '돌풍'
  }
  var ROMAN = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X']

  // minecraft:enchantments={levels:{"minecraft:sharpness":5}} 최상위 컴포넌트만 읽는다
  function enchantLines(it) {
    var out = []
    var comps = String(it.comps || '')
    var names = ['enchantments', 'stored_enchantments']
    for (var n = 0; n < names.length; n++) {
      var raw = ''
      try { raw = TA.topComponent(comps, names[n]) } catch (e) { raw = '' }
      if (!raw) continue
      var levels = ''
      try { levels = TA.topKeyValue(raw, 'levels') } catch (e2) { levels = '' }
      var body = levels || raw
      if (body.charAt(0) === '{' && body.charAt(body.length - 1) === '}') body = body.substring(1, body.length - 1)
      var parts = TA.splitTopLevel(body, ',')
      for (var i = 0; i < parts.length; i++) {
        var part = String(parts[i]).trim()
        var m = part.match(/^"?([a-z0-9_.-]+(?::[a-z0-9_.\/-]+)?)"?\s*:\s*(\d+)/)
        if (!m) continue
        var id = m[1]
        var short = id.indexOf(':') >= 0 ? id.substring(id.indexOf(':') + 1) : id
        var label = ENCH_NAMES[short] || short.replace(/_/g, ' ')
        var lv = Math.floor(Number(m[2]) || 0)
        out.push(label + (lv > 1 ? ' ' + (ROMAN[lv] || lv) : ''))
      }
    }
    return out
  }

  function durabilityLine(it) {
    var comps = String(it.comps || '')
    var dmg = 0
    var max = 0
    try { dmg = Math.floor(Number(TA.topComponent(comps, 'damage')) || 0) } catch (e) {}
    try { max = Math.floor(Number(TA.topComponent(comps, 'max_damage')) || 0) } catch (e2) {}
    if (!(max > 0)) {
      var st = stackFor(it)
      if (st) {
        try { max = Math.floor(Number(st.getMaxDamage())) } catch (e3) {}
        if (!(dmg > 0)) {
          try { dmg = Math.floor(Number(st.getDamageValue())) } catch (e4) {}
        }
      }
    }
    if (!(max > 0)) return ''
    var left = Math.max(0, max - dmg)
    return '내구도 ' + left + ' / ' + max
  }

  function itemTip(it, clickable) {
    var lines = []
    var nameCol = it.grade ? gradeCol(it.grade) : C.txt
    lines.push({ text: it.name, color: nameCol })
    if (it.grade) lines.push({ text: '등급 · ' + TA.gradeName(it.grade), color: gradeColHi(it.grade) })
    if (it.enh > 0) lines.push({ text: '강화 +' + it.enh, color: C.goldHi })
    var ench = enchantLines(it)
    for (var i = 0; i < ench.length; i++) lines.push({ text: ench[i], color: C.blue })
    var dur = durabilityLine(it)
    if (dur) lines.push({ text: dur, color: C.txtDim })
    if (it.count > 1) lines.push({ text: '수량 ' + it.count + '개', color: C.txtDim })
    lines.push({ text: (clickable === false) ? '상대가 올린 아이템입니다' : '클릭하면 거래 칸에 올립니다', color: C.txtFaint })
    return lines
  }

  function drawTooltip(g, font, mx, my, sw, sh, lines) {
    if (!lines || lines.length === 0) return
    var maxW = 0
    var i
    for (i = 0; i < lines.length; i++) {
      var w = strW(font, String(lines[i].text))
      if (w > maxW) maxW = w
    }
    var boxW = maxW + 14
    var boxH = lines.length * 10 + 8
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
      var ttOk = txNine(g, 'tipBg', tx, ty, boxW, boxH)
      if (!ttOk) {
        fillRect(g, tx, ty, boxW, boxH, (0xF70A0B0F | 0))
        box(g, tx, ty, boxW, boxH, (0x47FFFFFF | 0))
      }
      for (var j = 0; j < lines.length; j++) {
        drawStr(g, font, fitText(font, String(lines[j].text), boxW - 14),
          tx + 7, ty + 5 + j * 10, (lines[j].color | 0), false)
      }
    } finally {
      if (pushed) { try { g.pose().popPose() } catch (eP) {} }
    }
  }

  // ══════════════════════════════════════════════════════════════
  // 패킷
  // ══════════════════════════════════════════════════════════════
  var lastEndedSid = ''
  NetworkEvents.dataReceived(CH.TRADE_STATE, event => safe('state', () => {
    var d = event.data
    var kind = String(d.getString('kind') || 'open')
    var pktSid = String(TA.unesc(String(d.getString('sid') || '')))
    if (kind !== 'end' && pktSid && pktSid === lastEndedSid) return
    if (activeTrade && mc.screen === activeTrade) {
      var prevStage = String(activeTrade.__tradeState ? activeTrade.__tradeState.stage : '')
      applyPatch(activeTrade.__tradeState, d)
      var st = activeTrade.__tradeState
      if (st.ended && !st.endAt) {
        lastEndedSid = String(st.sid || '')
        st.endAt = nowMs()
        playSfxSet(st.endOk ? 'done' : 'cancel')
      }
      if (st.stage === ST.CONFIRM && prevStage !== ST.CONFIRM && !st.ended) playSfxSet('confirm')
      try { activeTrade.__tradeEnded = st.ended } catch (eE) {}
      return
    }
    if (kind === 'end') return
    var st2 = newState()
    applyPatch(st2, d)
    st2.openedAt = nowMs()
    st2.moneySent = st2.myMoney
    st2.moneyText = String(st2.myMoney)
    if (st2.ended) st2.endAt = nowMs()
    openTrade(st2, d)
  }))

  NetworkEvents.dataReceived(CH.TRADE_INVITE, event => safe('invite', () => {
    playSfxSet('invite')
  }))

  // 창을 열어 둔 동안 내 가방이 바뀌면 주기적으로 새로 받는다 (3초)
  var refreshCounter = 0
  ClientEvents.tick(event => {
    refreshCounter++
    if (refreshCounter % 60 !== 0) return
    if (!activeTrade || mc.screen !== activeTrade) return
    var st = null
    try { st = activeTrade.__tradeState } catch (e) { st = null }
    if (!st || st.ended) return
    try { if (mc.player) mc.player.sendData(CH.TRADE_ACT, { act: 'refresh', sid: String(st.sid || '') }) } catch (e2) {}
  })
})()
