// kubejs/client_scripts/ItemRename_Client_v1.js
// ══════════════════════════════════════════════════════════════════════
//  /이름변경 — 손에 든 아이템 이름 변경창 (클라이언트 UI)
//
//  v2 (2027-01-02) — 모노 다크 글래스 리뉴얼 (RS-A · PF-C · AT-B v2 디자인 언어)
//    · 다크 베이지 양피지 → 반투명 옵시디언 유리 + 1px 하이라이트 보더 모노 다크 글래스
//    · 옵시디언 창(win9) · 아이템 카드 · 입력칸 · 아이템 칸 · 단추 3종 · 배지 알약 ·
//      Phosphor 아이콘 아틀라스(icons.png) · 방사형 글로우(glow.png)
//    · 에메랄드 #34D399(변경하기·포커스·바뀔 이름) · 골드 #F0C878(커스텀 이름·초기화) ·
//      레드 #FF7A70(오류·글자 수 초과) · 글자 #F2F5FA / #AEB8C6 / #7C8796
//    · 모든 blit 은 rawBlit 하나로 — RenderSystem.enableBlend/defaultBlendFunc/setShaderColor →
//      g.blit(11인자) → finally 복원 · 텍스처가 없거나 RenderSystem 이 없어도 fill 폴백으로 동작
//    · 기능·패킷·입력·미리보기·적용/초기화/취소·세션 정리 100% 그대로 (서버·startup 무변경)
//
//  v1 (2026-12-19) — 새 기능
//    · 서버가 ir:open 을 보내면 작은 모달이 뜬다.
//    · 구성 (설계 320 x 220)
//        머리말  '아이템 이름 변경' + 설명 + [커스텀 이름 / 기본 이름] 배지 + ✕
//        아이템 카드  아이콘 칸 + 기본 이름 · 현재 이름 · 바뀔 이름(실시간 미리보기)
//        입력칸  EditBox (최대 32자 · 한글/영문 · Enter 로 바로 적용)
//        안내줄  오류 메시지 / 이름 규칙 안내
//        단추    [초기화] [취소] [변경하기]
//        꼬리말  Enter 적용 · ESC 닫기
//    · 동작
//        [변경하기] · Enter  → ir:act { act:'apply', token, name }
//        [초기화]            → ir:act { act:'reset', token }   (원래 이름으로)
//        [취소] · ✕ · ESC    → ir:act { act:'close', token } 후 닫기
//        ir:result ok=1 → 닫기 (서버가 채팅으로 결과 안내) · ok=0 → 창 안 빨간 줄에 오류 표시
//    · 이름 표시는 클라이언트 언어로 보정한다 — 서버 호버명은 영어일 수 있어서
//      손에 든 스택의 CUSTOM_NAME 만 뺀 복사본에서 한국어 기본 이름을 읽는다.
//    · 텍스처가 없거나 blit 이 실패하면 그 조각만 fill 그리기로 폴백한다.
//
// 필요: kubejs/startup_scripts/ItemRename_Shared_v1.js · server_scripts/ItemRename_Server_v1.js
//       assets/kubejs/textures/gui/rename_glass/*.png
//
// 규칙 (다른 UI 스크립트와 같다)
//   · 설계 좌표 = GUI 논리 픽셀 1:1 · 8자리 색은 | 0 · drawString 시그니처 명시
//   · let/const · 블록 스코프 var 금지 (모든 var 는 함수 맨 위)
// ══════════════════════════════════════════════════════════════════════
(() => {
  var S = global.ItemRenameShared
  if (!S) {
    console.error('[ItemRename] kubejs/startup_scripts/ItemRename_Shared_v1.js 가 없습니다. 파일을 넣고 게임을 "재시작"하세요.')
    return
  }
  var logTag = '[ItemRename] '
  var ACT = S.ACT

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
  var McEditBox = null
  try { McEditBox = Java.loadClass('net.minecraft.client.gui.components.EditBox') } catch (e2) { McEditBox = null }
  var McSoundEvents = null
  try { McSoundEvents = Java.loadClass('net.minecraft.sounds.SoundEvents') } catch (e3) { McSoundEvents = null }
  var McSimpleSound = null
  try { McSimpleSound = Java.loadClass('net.minecraft.client.resources.sounds.SimpleSoundInstance') } catch (e4) { McSimpleSound = null }
  var McDataComponents = null
  try { McDataComponents = Java.loadClass('net.minecraft.core.component.DataComponents') } catch (e5) { McDataComponents = null }
  var RenderSysCls = null
  try { RenderSysCls = Java.loadClass('com.mojang.blaze3d.systems.RenderSystem') } catch (e6) { RenderSysCls = null }
  var McRL = null
  try { McRL = Java.loadClass('net.minecraft.resources.ResourceLocation') } catch (e7) { McRL = null }

  var logged = {}
  function logOnce(what, err) {
    var k = what + ':' + String(err)
    if (logged[k]) return
    logged[k] = true
    try { console.error(logTag + what + ': ' + err) } catch (e0) {}
  }

  // ══════════════════════════════════════════════════════════════
  // 0. 배치 — 설계 좌표 320 x 220 (인벤토리 · 파티와 같은 픽셀)
  // ══════════════════════════════════════════════════════════════
  var W = 320
  var H = 220
  var M = { x: 0, y: 0, w: W, h: H }
  var HDR = {
    embX: 16, embY: 10, embSize: 18, embIcon: 10,
    titleX: 38, titleY: 11, titleScale: 1.5, subX: 38, subY: 31,
    closeX: W - 30, closeY: 10, closeSize: 18,
    badgeRight: W - 36, badgeY: 12, badgeH: 15,
    divY: 46, divX0: 16, divX1: W - 16
  }
  var CARD = { x: 16, y: 54, w: W - 32, h: 58 }
  var SLOT = { x: 24, y: 63, w: 40, h: 40, cx: 44, cy: 83, scale: 2.0 }
  var ROW = { labelX: 72, valueX: 122, y1: 62, y2: 76, y3: 90, valueMax: 174 }
  var IN = {
    labelY: 119, x: 16, y: 133, w: W - 32, h: 24,
    padX: 10, padY: 8, boxH: 10, counterRight: W - 18,
    iconX: 24, iconY: 123.5, iconSize: 9,
    labelX: 32, countIcon: 8
  }
  var MSG = { x: 18, iconX: 22.5, iconY: 166.5, iconSize: 9, textX: 30, y: 162, maxW: W - 36 }
  var BTN = { y: 177, h: 22 }
  var B_RESET = { x: 16, w: 76 }
  var B_CANCEL = { x: 100, w: 76 }
  var B_APPLY = { x: 184, w: 120 }
  var FOOT = { y: 203 }

  // ══════════════════════════════════════════════════════════════
  // 1. 팔레트 — 모노 다크 글래스 (RS-A · PF-C · AT-B v2)
  // ══════════════════════════════════════════════════════════════
  var C = {
    dim: (0xC0060810 | 0),          // 전체 어둠 베일
    txt: (0xFFF2F5FA | 0),           // 본문 흰 글자
    txtDim: (0xFFAEB8C6 | 0),
    txtFaint: (0xFF7C8796 | 0),
    gold: (0xFFF0C878 | 0),
    goldHi: (0xFFFFE4A5 | 0),
    ink: (0xFF06231C | 0),           // 에메랄드 버튼 위 짙은 잉크
    green: (0xFF34D399 | 0),
    greenHi: (0xFF6EE7B7 | 0),
    red: (0xFFFF7A70 | 0),
    redHi: (0xFFFFA8A0 | 0),
    hair: (0x16FFFFFF | 0),          // 구분선 헤어라인 (white 9%)
    hair2: (0x0CFFFFFF | 0),
    focusBg: (0x1434D399 | 0),       // 입력칸 포커스 안쪽 에메랄드 8%
    focusRing: (0xCC34D399 | 0),
    shadow: (0x99000000 | 0),
    // 폴백(fill) 색 — 텍스처가 없을 때
    fbWinTop: (0xEE12141A | 0),
    fbWinBot: (0xEE0B0C10 | 0),
    fbCard: (0xB8111318 | 0),
    fbCardEdge: (0x1FFFFFFF | 0),
    fbField: (0xD208090C | 0),
    fbFieldEdge: (0x29FFFFFF | 0),
    fbSlot: (0xB80A0B0F | 0),
    fbSlotEdge: (0x2BFFFFFF | 0),
    fbBtn: (0x12FFFFFF | 0),
    fbBtnHov: (0x24FFFFFF | 0),
    fbBtnEdge: (0x33FFFFFF | 0),
    fbBtnHovEdge: (0x5CFFFFFF | 0),
    fbGold: (0x24F0C878 | 0),
    fbGoldHov: (0x40F0C878 | 0),
    fbGoldEdge: (0x94FFE4A5 | 0),
    fbGoldHovEdge: (0xCCFFE4A5 | 0),
    fbOn: (0xFF34D399 | 0),
    fbOnHov: (0xFF48E2A8 | 0),
    fbOnEdge: (0x8CC8FFE8 | 0),
    fbOnHovEdge: (0xBDE4FFF4 | 0),
    fbOff: (0x08FFFFFF | 0),
    fbOffEdge: (0x17FFFFFF | 0),
    fbPillGold: (0x2EF0C878 | 0),
    fbPillGoldEdge: (0x94F0C878 | 0),
    fbPillOff: (0x0DFFFFFF | 0),
    fbPillOffEdge: (0x21FFFFFF | 0),
    fbClose: (0xB80E1014 | 0),
    fbCloseHov: (0x1FFFFFFF | 0),
    fbCloseEdge: (0x57FFFFFF | 0),
    fbCloseHovEdge: (0x9EFFFFFF | 0)
  }

  // ══════════════════════════════════════════════════════════════
  // 2. 텍스처 — kubejs/assets/kubejs/textures/gui/rename_glass/
  //   size = 실제 PNG px · corner = 9조각 모서리 논리 px (텍스처 한 변 = 4×corner px = 2×corner 논리)
  //   ItemRename_Client_v1.js 의 TEXDEF(size · corner) · ICON_IDX 는 rename_glass_art/build_textures.py 와 맞춰야 한다
  // ══════════════════════════════════════════════════════════════
  var RG = 'kubejs:textures/gui/rename_glass/'
  var TEXDEF = {
    win9: { path: RG + 'win9.png', size: [48, 48], corner: 12 },
    card: { path: RG + 'card.png', size: [36, 36], corner: 9 },
    field: { path: RG + 'field.png', size: [16, 16], corner: 4 },
    slot: { path: RG + 'slot.png', size: [20, 20], corner: 5 },
    btn: { path: RG + 'btn.png', size: [32, 32], corner: 8 },
    btnHov: { path: RG + 'btnhov.png', size: [32, 32], corner: 8 },
    btnGold: { path: RG + 'btngold.png', size: [32, 32], corner: 8 },
    btnGoldHov: { path: RG + 'btngoldhov.png', size: [32, 32], corner: 8 },
    btnOn: { path: RG + 'btnon.png', size: [32, 32], corner: 8 },
    btnOnHov: { path: RG + 'btnonhov.png', size: [32, 32], corner: 8 },
    btnOff: { path: RG + 'btnoff.png', size: [32, 32], corner: 8 },
    closeC: { path: RG + 'closec.png', size: [32, 32], corner: 8 },
    closeCHov: { path: RG + 'closechov.png', size: [32, 32], corner: 8 },
    pillGold: { path: RG + 'pillgold.png', size: [28, 28], corner: 7 },
    pillOff: { path: RG + 'pilloff.png', size: [28, 28], corner: 7 },
    glow: { path: RG + 'glow.png', size: [128, 128], corner: 0 },
    icons: { path: RG + 'icons.png', size: [512, 64], corner: 0 }
  }
  // icons.png 칸 순서 — build_textures.py 의 ICONS 와 같아야 한다
  var ICON_IDX = { pencil: 0, reset: 1, x: 2, check: 3, info: 4, warn: 5, sparkle: 6, text: 7 }
  var ICON_CELL = 64
  var ICON_COUNT = 8
  var TX = { tried: false, map: {}, fail: 0 }

  function txRl(path) {
    try {
      if (!McRL) return null
      var p = String(path)
      if (p.indexOf('kubejs:') === 0) p = p.substring('kubejs:'.length)
      try { if (typeof McRL.fromNamespaceAndPath === 'function') return McRL.fromNamespaceAndPath('kubejs', p) } catch (e0) {}
      try { if (typeof McRL.parse === 'function') return McRL.parse('kubejs:' + p) } catch (e1) {}
      return null
    } catch (e) { return null }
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
          if (!rl) continue
          var res = rm.getResource(rl)
          var present = !!(res && (typeof res.isPresent === 'function' ? res.isPresent() : true))
          if (present) TX.map[k] = rl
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
      TX.fail++
      logOnce('blit', e)
      return false
    } finally {
      blendEnd(prev)
    }
  }

  // 파일 전체 blit (틴트 = 0..1 배율)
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
    var Cc = def.corner
    var cs = Math.round(twx / 2)
    var mx0 = Math.round(twx / 2) - 1
    var my0 = Math.round(thx / 2) - 1
    if (w <= Cc * 2 && h <= Cc * 2) {
      return rawBlit(g, rl, x, y, w, h, 0, 0, twx, thx, twx, thx, r2, g2, b2, a2)
    }
    if (h <= Cc * 2) {
      var midW1 = w - Cc * 2
      if (!rawBlit(g, rl, x, y, Cc, h, 0, 0, cs, thx, twx, thx, r2, g2, b2, a2)) return false
      if (!rawBlit(g, rl, x + w - Cc, y, Cc, h, twx - cs, 0, cs, thx, twx, thx, r2, g2, b2, a2)) return false
      if (midW1 > 0) {
        if (!rawBlit(g, rl, x + Cc, y, midW1, h, mx0, 0, 2, thx, twx, thx, r2, g2, b2, a2)) return false
      }
      return true
    }
    if (w <= Cc * 2) {
      var midH1 = h - Cc * 2
      if (!rawBlit(g, rl, x, y, w, Cc, 0, 0, twx, cs, twx, thx, r2, g2, b2, a2)) return false
      if (!rawBlit(g, rl, x, y + h - Cc, w, Cc, 0, thx - cs, twx, cs, twx, thx, r2, g2, b2, a2)) return false
      if (midH1 > 0) {
        if (!rawBlit(g, rl, x, y + Cc, w, midH1, 0, my0, twx, 2, twx, thx, r2, g2, b2, a2)) return false
      }
      return true
    }
    var midW = w - Cc * 2
    var midH = h - Cc * 2
    if (!rawBlit(g, rl, x, y, Cc, Cc, 0, 0, cs, cs, twx, thx, r2, g2, b2, a2)) return false
    if (!rawBlit(g, rl, x + w - Cc, y, Cc, Cc, twx - cs, 0, cs, cs, twx, thx, r2, g2, b2, a2)) return false
    if (!rawBlit(g, rl, x, y + h - Cc, Cc, Cc, 0, thx - cs, cs, cs, twx, thx, r2, g2, b2, a2)) return false
    if (!rawBlit(g, rl, x + w - Cc, y + h - Cc, Cc, Cc, twx - cs, thx - cs, cs, cs, twx, thx, r2, g2, b2, a2)) return false
    if (!rawBlit(g, rl, x + Cc, y, midW, Cc, mx0, 0, 2, cs, twx, thx, r2, g2, b2, a2)) return false
    if (!rawBlit(g, rl, x + Cc, y + h - Cc, midW, Cc, mx0, thx - cs, 2, cs, twx, thx, r2, g2, b2, a2)) return false
    if (!rawBlit(g, rl, x, y + Cc, Cc, midH, 0, my0, cs, 2, twx, thx, r2, g2, b2, a2)) return false
    if (!rawBlit(g, rl, x + w - Cc, y + Cc, Cc, midH, twx - cs, my0, cs, 2, twx, thx, r2, g2, b2, a2)) return false
    return rawBlit(g, rl, x + Cc, y + Cc, midW, midH, mx0, my0, 2, 2, twx, thx, r2, g2, b2, a2)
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
    var c = rgbOf(col === undefined || col === null ? C.txt : (col | 0))
    var a = (c.a / 255) * (am === undefined ? 1 : am)
    return rawBlit(g, rl, cx - size / 2, cy - size / 2, size, size, idx * ICON_CELL, 0,
      ICON_CELL, ICON_CELL, ICON_CELL * ICON_COUNT, ICON_CELL, c.r / 255, c.g / 255, c.b / 255, a)
  }

  // 방사형 글로우 — 가운데(cx,cy) 기준 w×h (흰 텍스처 → 셰이더 색 틴트)
  function txGlow(g, cx, cy, w, h, col, am) {
    if (!TX.tried) txInit()
    var rl = TX.map.glow
    if (!rl) return false
    var c = rgbOf(col)
    return rawBlit(g, rl, cx - w / 2, cy - h / 2, w, h, 0, 0, 128, 128, 128, 128,
      c.r / 255, c.g / 255, c.b / 255, am === undefined ? 1 : am)
  }

  // ══════════════════════════════════════════════════════════════
  // 3. 그리기 기본
  // ══════════════════════════════════════════════════════════════
  function rgbOf(col) {
    var c = col | 0
    return { r: (c >> 16) & 0xFF, g: (c >> 8) & 0xFF, b: c & 0xFF, a: (c >>> 24) & 0xFF }
  }

  function fillRect(g, x, y, w, h, col) {
    var ww = Math.round(Number(w) || 0)
    var hh = Math.round(Number(h) || 0)
    if (!(ww > 0) || !(hh > 0)) return
    var x0 = Math.round(Number(x) || 0)
    var y0 = Math.round(Number(y) || 0)
    try { g.fill(x0, y0, x0 + ww, y0 + hh, (col | 0)) } catch (e) {}
  }

  function mixColor(c1, c2, t) {
    var a1 = (c1 >>> 24) & 0xFF
    var r1 = (c1 >> 16) & 0xFF
    var g1 = (c1 >> 8) & 0xFF
    var b1 = c1 & 0xFF
    var a2 = (c2 >>> 24) & 0xFF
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

  // 세로 그라데이션 — fillGradient 대신 2px 띠 fill (텍스처 없음 폴백 전용)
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

  function boxBorder(g, x, y, w, h, col) {
    fillRect(g, x, y, w, 1, col)
    fillRect(g, x, y + h - 1, w, 1, col)
    fillRect(g, x, y, 1, h, col)
    fillRect(g, x + w - 1, y, 1, h, col)
  }

  var DRAW_STR_SIG = 'drawString(net.minecraft.client.gui.Font,java.lang.String,int,int,int,boolean)'
  function drawStr(g, font, text, x, y, color, shadow) {
    var s = String(text === undefined || text === null ? '' : text)
    if (!s) return
    var x0 = Math.round(x)
    var y0 = Math.round(y)
    var c = (color | 0)
    var sh = !!shadow
    try {
      if (typeof g[DRAW_STR_SIG] === 'function') {
        g[DRAW_STR_SIG](font, s, x0, y0, c, sh)
        return
      }
    } catch (e1) {}
    try { g.drawString(font, s, x0, y0, c, sh); return } catch (e2) {}
    try { g.drawString(font, s, x0, y0, c) } catch (e3) {}
  }

  function drawStrScaled(g, font, text, x, y, sc, color, shadow) {
    var s = Number(sc)
    if (!s || s === 1) { drawStr(g, font, text, x, y, color, shadow); return }
    try {
      g.pose().pushPose()
      g.pose().translate(Math.round(x), Math.round(y), 0)
      g.pose().scale(s, s, 1)
      drawStr(g, font, text, 0, 0, color, shadow)
      g.pose().popPose()
    } catch (e) {
      drawStr(g, font, text, x, y, color, shadow)
    }
  }

  var widthCache = {}
  var widthFont = null
  function textW(font, text, sc) {
    var s = String(text === undefined || text === null ? '' : text)
    if (!s) return 0
    if (widthFont !== font) { widthCache = {}; widthFont = font }
    var w = widthCache[s]
    if (w === undefined) {
      try { w = Number(font.width(s)) || 0 } catch (e) { w = s.length * 6 }
      widthCache[s] = w
    }
    return w * (sc || 1)
  }

  function drawRight(g, font, text, right, y, sc, color, shadow) {
    drawStrScaled(g, font, text, right - textW(font, text, sc), y, sc, color, shadow)
  }

  function drawCenter(g, font, text, cx, y, sc, color, shadow) {
    drawStrScaled(g, font, text, cx - textW(font, text, sc) / 2, y, sc, color, shadow)
  }

  function fit(font, text, maxW) {
    var s = String(text === undefined || text === null ? '' : text)
    if (textW(font, s) <= maxW) return s
    var out = s
    while (out.length > 1 && textW(font, out + '…') > maxW) out = out.substring(0, out.length - 1)
    return out + '…'
  }

  function gemDot(g, cx, cy, r, col) {
    fillRect(g, cx - 1, cy - r, 3, r * 2 + 1, col)
    fillRect(g, cx - r, cy - 1, r * 2 + 1, 3, col)
  }

  function hit(mx, my, x, y, w, h) {
    return mx >= x && mx < x + w && my >= y && my < y + h
  }

  // 단추 — 9조각 텍스처(없으면 fill 폴백) + 아이콘 + 가운데 글자
  //   def: { norm, hov, iconCol, fb, fbHov, fbEdge, fbHovEdge }
  function button(g, font, def, x, y, w, h, label, hov, enabled, iconName, colText) {
    var drawn = false
    if (!enabled) {
      drawn = txNine(g, 'btnOff', x, y, w, h)
      if (!drawn) roundRect(g, x, y, w, h, 5, C.fbOff, C.fbOffEdge)
    } else {
      drawn = txNine(g, hov ? def.hov : def.norm, x, y, w, h)
      if (!drawn) roundRect(g, x, y, w, h, 5, hov ? def.fbHov : def.fb, hov ? def.fbHovEdge : def.fbEdge)
    }
    var tc = enabled ? (colText === undefined || colText === null ? C.txt : colText) : C.txtFaint
    var ic = enabled ? (def.iconCol === undefined ? C.txtDim : def.iconCol) : C.txtFaint
    var lw = textW(font, label)
    var iw = iconName ? 9 : 0
    var gap = iconName ? 4 : 0
    var total = iw + gap + lw
    var sx = Math.round(x + (w - total) / 2)
    var ty = Math.round(y + (h - 9) / 2)
    var hasIcon = false
    if (iconName) hasIcon = txIcon(g, iconName, sx + iw / 2, y + h / 2, iw, ic, 0.95)
    if (hasIcon) drawStr(g, font, fit(font, label, w - iw - gap - 8), sx + iw + gap, ty, tc, false)
    else drawCenter(g, font, fit(font, label, w - 8), x + w / 2, ty, 1, tc, false)
  }

  function drawItemScaled(g, stk, cx, cy, scale) {
    var half = 8 * scale
    if (!stk) return
    try {
      g.pose().pushPose()
      g.pose().translate(cx - half, cy - half, 0)
      g.pose().scale(scale, scale, 1)
      g.renderItem(stk, 0, 0)
      g.pose().popPose()
    } catch (e) {
      try { g.pose().popPose() } catch (e2) {}
    }
  }

  function sound(name, pitch) {
    try { var ra = (typeof global !== 'undefined' && global) ? global.RaksAudio : null; if (ra && ra.cli && typeof ra.cli.playUi === 'function') return ra.cli.playUi(name, pitch) } catch (eRa) {}   // 🔊 18번 사운드 믹서: UI 배율(0~100%) 곱해 재생 — 실패/음소거 시 아래 원래 경로
    try {
      var ev = McSoundEvents ? McSoundEvents[name] : null
      if (ev && typeof ev.value === 'function') ev = ev.value()
      if (!ev) return
      mc.getSoundManager().play(McSimpleSound.forUI(ev, pitch || 1.0))
    } catch (e) {}
  }

  // ══════════════════════════════════════════════════════════════
  // 4. 상태 · 패킷 읽기
  // ══════════════════════════════════════════════════════════════
  var LAY = { k: 1, ox: 0, oy: 0 }
  var currentScreen = null
  var editBox = null
  var clickPool = []
  var lastRaw = null
  var iconCache = null

  var st = {
    open: false, token: '', itemId: '', count: 1,
    baseName: '', currentName: '', hasCustom: false,
    maxLen: S.MAX_LEN, prefill: '', err: '', busy: false, busyAt: 0,
    preview: '', rawLen: 0, openedAt: 0
  }

  function dStr(d, key, defVal) {
    if (!d) return defVal || ''
    try {
      if (typeof d.getString === 'function') {
        var v = String(d.getString(key) || '')
        if (v) return v
      }
    } catch (e) {}
    var raw = ''
    try { var t = d[key]; if (t !== undefined && t !== null) raw = String(t) } catch (e2) { raw = '' }
    if (raw.length >= 2 && raw.charAt(0) === '"' && raw.charAt(raw.length - 1) === '"') raw = raw.substring(1, raw.length - 1)
    if (!raw && defVal !== undefined) return defVal
    return raw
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
    } catch (e) {}
    try {
      var v = Number(d[key])
      if (isFinite(v)) return v
    } catch (e2) {}
    return defVal
  }

  // ── 손에 든 스택 · 클라이언트 언어 이름 ────────────────────────
  function localMain() {
    var stk = null
    try { stk = mc.player.getMainHandItem() } catch (e) { stk = null }
    if (!stk) { try { stk = mc.player.mainHandItem } catch (e2) { stk = null } }
    if (!stk) return null
    try { if (stk.isEmpty && stk.isEmpty()) return null } catch (e3) {}
    return stk
  }

  function idOfStack(stk) {
    try { var s = String(stk.id); if (s && s !== 'undefined' && s !== 'null') return s } catch (e) {}
    return ''
  }

  function localNames(state) {
    var out = { ok: false, base: state.baseName, cur: state.currentName }
    var stk = localMain()
    if (!stk) return out
    var lid = idOfStack(stk)
    if (state.itemId && lid && lid !== state.itemId) return out
    try {
      out.cur = String(stk.getHoverName().getString())
      var copy = null
      try { copy = stk.copy() } catch (e1) { copy = null }
      if (copy && McDataComponents && McDataComponents.CUSTOM_NAME) {
        try { copy.remove(McDataComponents.CUSTOM_NAME) } catch (e2) {}
      }
      var src = copy || stk
      out.base = String(src.getHoverName().getString())
      out.ok = true
    } catch (e) {}
    return out
  }

  function iconStackOf() {
    var stk = localMain()
    if (stk && st.itemId && idOfStack(stk) === st.itemId) return stk
    if (iconCache && iconCache.id === st.itemId) return iconCache
    var made = null
    try { made = Item.of(st.itemId) } catch (e) { made = null }
    if (made && !(made.isEmpty && made.isEmpty())) { iconCache = made; return made }
    return null
  }

  // ══════════════════════════════════════════════════════════════
  // 5. 동작
  // ══════════════════════════════════════════════════════════════
  function sendAct(data) {
    try { mc.player.sendData(S.PACKET_ACT, data) } catch (e) {
      console.error(logTag + '동작 전송 실패: ' + e)
    }
  }

  function applyOpen(data) {
    st.open = true
    st.token = S.unesc(dStr(data, 'token', ''))
    st.itemId = S.unesc(dStr(data, 'itemId', ''))
    st.count = Math.max(1, Math.floor(dNum(data, 'count', 1)))
    st.baseName = S.unesc(dStr(data, 'baseName', ''))
    st.currentName = S.unesc(dStr(data, 'currentName', ''))
    st.hasCustom = (dStr(data, 'hasCustom', '0') === '1')
    var ml = Math.floor(dNum(data, 'maxLen', S.MAX_LEN))
    st.maxLen = (ml > 0 && ml <= 64) ? ml : S.MAX_LEN
    st.err = ''
    st.busy = false
    st.busyAt = 0
    st.openedAt = Date.now()
    st.preview = ''
    st.rawLen = 0
    iconCache = null
    var ln = localNames(st)
    if (ln.ok) {
      if (ln.base) st.baseName = ln.base
      if (st.hasCustom && ln.cur) st.currentName = ln.cur
    }
    if (!st.hasCustom) st.currentName = st.baseName
    st.prefill = st.hasCustom ? st.currentName : ''
    lastRaw = null
    openScreen()
  }

  function openScreen() {
    var scr = makeScreen()
    currentScreen = scr
    try { mc.setScreen(scr) } catch (e) {
      console.error(logTag + '화면 열기 실패: ' + e)
      currentScreen = null
      st.open = false
    }
  }

  function closeScreen(notify) {
    if (notify) sendAct({ act: ACT.CLOSE, token: S.esc(st.token) })
    try { mc.setScreen(null) } catch (e) {}
    currentScreen = null
    editBox = null
    st.open = false
    st.busy = false
    st.busyAt = 0
  }

  function doApply() {
    if (!st.open) return
    if (st.busy) return
    var raw = editBox ? String(editBox.getValue() || '') : ''
    var clean = S.cleanName(raw)
    st.preview = clean
    if (!clean) {
      st.err = '이름을 입력해 주세요.'
      sound('UI_BUTTON_CLICK', 0.6)
      return
    }
    st.err = ''
    st.busy = true
    st.busyAt = Date.now()
    sound('UI_BUTTON_CLICK', 1.1)
    sendAct({ act: ACT.APPLY, token: S.esc(st.token), name: S.esc(clean) })
  }

  function doReset() {
    if (!st.open || st.busy) return
    if (!st.hasCustom) {
      st.err = '이미 원래 이름입니다.'
      sound('UI_BUTTON_CLICK', 0.6)
      return
    }
    st.err = ''
    st.busy = true
    st.busyAt = Date.now()
    sound('UI_BUTTON_CLICK', 0.95)
    sendAct({ act: ACT.RESET, token: S.esc(st.token) })
  }

  function doCancel() {
    if (!st.open) return
    if (st.busy) return
    sound('UI_BUTTON_CLICK', 0.9)
    closeScreen(true)
  }

  function handleClick(kind) {
    if (kind === 'close') return doCancel()
    if (kind === 'cancel') return doCancel()
    if (kind === 'reset') return doReset()
    if (kind === 'apply') return doApply()
  }

  function onResult(data) {
    var ok = (dStr(data, 'ok', '0') === '1')
    var msg = S.unesc(dStr(data, 'msg', ''))
    if (ok) {
      sound('UI_BUTTON_CLICK', 1.25)
      closeScreen(false)
    } else {
      st.busy = false
      st.busyAt = 0
      st.err = msg || '이름을 바꾸지 못했습니다.'
      sound('UI_BUTTON_CLICK', 0.6)
    }
  }

  // ══════════════════════════════════════════════════════════════
  // 6. 입력칸 (EditBox) · 배치
  // ══════════════════════════════════════════════════════════════
  function newBox(screen, x, y, w, h, maxLen, value) {
    if (!McEditBox) return null
    var b = new McEditBox(screen.font, Math.round(x), Math.round(y), Math.round(w), Math.round(h), Text.of(''))
    try { b.setMaxLength(maxLen) } catch (e1) {}
    try { b.setValue(String(value || '')) } catch (e2) {}
    try { b.setBordered(false) } catch (e3) {}
    try { b.setTextColor(C.txt) } catch (e4) {}
    try { b.setTextShadow(false) } catch (e5) {}
    return b
  }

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

  function placeBox(b, L, x, y, w, h) {
    if (!b) return
    var px = Math.round(L.ox + x * L.k)
    var py = Math.round(L.oy + y * L.k)
    var pw = Math.max(8, Math.round(w * L.k))
    var ph = Math.max(6, Math.round(h * L.k))
    try { b.setX(px) } catch (e1) { try { b.x = px } catch (e2) {} }
    try { b.setY(py) } catch (e3) { try { b.y = py } catch (e4) {} }
    try { b.setWidth(pw) } catch (e5) { try { b.width = pw } catch (e6) {} }
    try { b.setHeight(ph) } catch (e7) { try { b.height = ph } catch (e8) {} }
  }

  function syncBox(screen) {
    if (!screen || !editBox) return
    var L = layout(screen.width, screen.height)
    placeBox(editBox, L, IN.x + IN.padX, IN.y + IN.padY, IN.w - IN.padX * 2, IN.boxH)
  }

  function drawBox(g, b, mx, my) {
    if (!b) return
    var vis = true
    try { vis = b.visible !== false } catch (e) {}
    if (!vis) return
    try { b.render(g, mx, my, 0) } catch (e1) {}
  }

  function boxAt(b, mx, my) {
    if (!b) return false
    var vis = true
    try { vis = b.visible !== false } catch (e) {}
    if (!vis) return false
    try { return !!b.isMouseOver(mx, my) } catch (e1) {}
    return false
  }

  function boxFocused() {
    try { return !!(currentScreen && editBox && currentScreen.getFocused() === editBox) } catch (e) {}
    return false
  }

  // ══════════════════════════════════════════════════════════════
  // 7. 그리기 — 모노 다크 글래스
  // ══════════════════════════════════════════════════════════════
  function drawWindow(g) {
    if (!txNine(g, 'win9', M.x, M.y, M.w, M.h)) {
      vgrad(g, M.x, M.y, M.w, M.h, C.fbWinTop, C.fbWinBot)
      boxBorder(g, M.x, M.y, M.w, M.h, 0x38FFFFFF | 0)
      boxBorder(g, M.x + 4, M.y + 4, M.w - 8, M.h - 8, 0x0DFFFFFF | 0)
    }
  }

  function drawHeader(g, font, mx, my) {
    var h = HDR
    // 제목 표정 — 작은 유리 타일 + 연필 아이콘
    if (txNine(g, 'card', h.embX, h.embY, h.embSize, h.embSize)) {
      txIcon(g, 'pencil', h.embX + h.embSize / 2, h.embY + h.embSize / 2, h.embIcon, C.greenHi, 0.95)
    } else {
      roundRect(g, h.embX, h.embY, h.embSize, h.embSize, 5, C.fbCard, C.fbCardEdge)
    }
    drawStrScaled(g, font, '아이템 이름 변경', h.titleX, h.titleY, h.titleScale, C.txt, false)
    drawStr(g, font, '손에 든 아이템의 이름을 바꿉니다', h.subX, h.subY, C.txtDim, false)

    // 상태 배지 (오른쪽 · 닫기 왼쪽) — 커스텀 이름(골드) / 기본 이름(중립)
    var bText = st.hasCustom ? '커스텀 이름' : '기본 이름'
    var bw = Math.max(34, Math.round(textW(font, bText)) + 24)
    var bx = Math.round(h.badgeRight - bw)
    var bOk = st.hasCustom ? txNine(g, 'pillGold', bx, h.badgeY, bw, h.badgeH) : txNine(g, 'pillOff', bx, h.badgeY, bw, h.badgeH)
    if (!bOk) {
      if (st.hasCustom) roundRect(g, bx, h.badgeY, bw, h.badgeH, h.badgeH / 2, C.fbPillGold, C.fbPillGoldEdge)
      else roundRect(g, bx, h.badgeY, bw, h.badgeH, h.badgeH / 2, C.fbPillOff, C.fbPillOffEdge)
    }
    var hasDot = txIcon(g, st.hasCustom ? 'sparkle' : 'info', bx + 9, h.badgeY + h.badgeH / 2, 8, st.hasCustom ? C.goldHi : C.txtFaint, 1)
    if (!hasDot) gemDot(g, bx + 8, h.badgeY + Math.round(h.badgeH / 2), 2, st.hasCustom ? C.goldHi : C.txtFaint)
    drawStr(g, font, fit(font, bText, bw - 18), bx + 16, h.badgeY + Math.round((h.badgeH - 9) / 2), st.hasCustom ? C.goldHi : C.txtDim, false)

    // 닫기 — 유리 단추 + X 아이콘
    var cb = { x: h.closeX, y: h.closeY, w: h.closeSize, h: h.closeSize }
    var chov = hit(mx, my, cb.x, cb.y, cb.w, cb.h)
    if (!txNine(g, chov ? 'closeCHov' : 'closeC', cb.x, cb.y, cb.w, cb.h)) {
      roundRect(g, cb.x, cb.y, cb.w, cb.h, 5, chov ? C.fbCloseHov : C.fbClose, chov ? C.fbCloseHovEdge : C.fbCloseEdge)
    }
    if (!txIcon(g, 'x', cb.x + cb.w / 2, cb.y + cb.h / 2, 9, chov ? C.txt : C.txtDim, 0.95)) {
      drawCenter(g, font, '✕', cb.x + cb.w / 2, cb.y + 5, 1, chov ? C.txt : C.txtDim, false)
    }
    clickPool.push({ x: cb.x, y: cb.y, w: cb.w, h: cb.h, kind: 'close' })

    // 구분선
    fillRect(g, h.divX0, h.divY, h.divX1 - h.divX0, 1, C.hair)
    fillRect(g, h.divX0, h.divY + 1, h.divX1 - h.divX0, 1, C.hair2)
  }

  function drawItemCard(g, font) {
    var cd = CARD
    if (!txNine(g, 'card', cd.x, cd.y, cd.w, cd.h)) {
      roundRect(g, cd.x, cd.y, cd.w, cd.h, 6, C.fbCard, C.fbCardEdge)
    }
    // 아이콘 칸 — 안쪽 은은한 글로우 + 유리 슬롯
    var sl = SLOT
    txGlow(g, sl.cx, sl.cy, 62, 62, C.green, 0.10)
    if (!txNine(g, 'slot', sl.x, sl.y, sl.w, sl.h)) {
      roundRect(g, sl.x, sl.y, sl.w, sl.h, 6, C.fbSlot, C.fbSlotEdge)
    }
    var iconStk = iconStackOf()
    if (iconStk) drawItemScaled(g, iconStk, sl.cx, sl.cy, sl.scale)
    else drawCenter(g, font, '?', sl.cx, sl.y + 15, 1, C.txtFaint, false)

    // 세 줄 — 기본 이름 / 현재 이름 / 바뀔 이름(실시간 미리보기)
    var lx = ROW.labelX
    var vx = ROW.valueX
    var vm = ROW.valueMax
    drawStr(g, font, '기본 이름', lx, ROW.y1, C.txtDim, false)
    drawStr(g, font, fit(font, st.baseName || st.itemId || '—', vm), vx, ROW.y1, C.txt, false)
    drawStr(g, font, '현재 이름', lx, ROW.y2, C.txtDim, false)
    if (st.hasCustom) drawStr(g, font, fit(font, st.currentName || '—', vm), vx, ROW.y2, C.gold, false)
    else drawStr(g, font, '기본 이름 그대로', vx, ROW.y2, C.txtFaint, false)
    drawStr(g, font, '바뀔 이름', lx, ROW.y3, C.txtDim, false)
    if (st.preview) drawStr(g, font, fit(font, st.preview, vm), vx, ROW.y3, C.greenHi, false)
    else drawStr(g, font, '—', vx, ROW.y3, C.txtFaint, false)
  }

  function drawInput(g, font, raw) {
    var inp = IN
    // 라벨 — 연필 아이콘 + '새 이름'
    var hasIc = txIcon(g, 'pencil', inp.iconX, inp.iconY, inp.iconSize, C.txtDim, 0.95)
    drawStr(g, font, '새 이름', hasIc ? inp.labelX : inp.x + 2, inp.labelY, C.txt, false)
    // 글자 수 — 최대에 닿으면 레드
    var cnt = String(raw.length) + ' / ' + String(st.maxLen)
    var cntCol = raw.length >= st.maxLen ? C.red : C.txtFaint
    var cw = textW(font, cnt)
    drawRight(g, font, cnt, inp.counterRight, inp.labelY, 1, cntCol, false)
    txIcon(g, 'text', inp.counterRight - cw - 7, inp.labelY + 4.5, inp.countIcon, cntCol, 0.9)

    // 입력칸 — 유리 홈 · 포커스면 에메랄드 링
    if (!txNine(g, 'field', inp.x, inp.y, inp.w, inp.h)) {
      roundRect(g, inp.x, inp.y, inp.w, inp.h, 4, C.fbField, C.fbFieldEdge)
    }
    if (boxFocused()) {
      fillRect(g, inp.x + 1, inp.y + 1, inp.w - 2, inp.h - 2, C.focusBg)
      boxBorder(g, inp.x, inp.y, inp.w, inp.h, C.focusRing)
      boxBorder(g, inp.x + 1, inp.y + 1, inp.w - 2, inp.h - 2, C.focusRing)
    }
    if (!raw) drawStr(g, font, '바꿀 이름을 입력하세요', inp.x + inp.padX + 1, inp.y + inp.padY, C.txtFaint, false)
  }

  function drawMessage(g, font) {
    if (st.err) {
      txIcon(g, 'warn', MSG.iconX, MSG.iconY, MSG.iconSize, C.red, 0.95)
      drawStr(g, font, fit(font, st.err, MSG.maxW - 12), MSG.textX, MSG.y, C.red, false)
    } else {
      txIcon(g, 'info', MSG.iconX, MSG.iconY, MSG.iconSize, C.txtFaint, 0.9)
      drawStr(g, font, fit(font, '최대 32자 · 색상 코드(§, &)와 제어문자는 지워집니다', MSG.maxW - 12), MSG.textX, MSG.y, C.txtFaint, false)
    }
  }

  function drawButtons(g, font, mx, my) {
    var y = BTN.y
    var h = BTN.h
    var canApply = !!st.preview && !st.busy
    var canReset = st.hasCustom && !st.busy
    var hovR = hit(mx, my, B_RESET.x, y, B_RESET.w, h)
    var hovC = hit(mx, my, B_CANCEL.x, y, B_CANCEL.w, h)
    var hovA = hit(mx, my, B_APPLY.x, y, B_APPLY.w, h)

    // 초기화 — 골드 소프트
    button(g, font, {
      norm: 'btnGold', hov: 'btnGoldHov', iconCol: C.goldHi,
      fb: C.fbGold, fbHov: C.fbGoldHov, fbEdge: C.fbGoldEdge, fbHovEdge: C.fbGoldHovEdge
    }, B_RESET.x, y, B_RESET.w, h, '초기화', hovR, canReset, 'reset', C.goldHi)
    clickPool.push({ x: B_RESET.x, y: y, w: B_RESET.w, h: h, kind: 'reset' })

    // 취소 — 고스트
    button(g, font, {
      norm: 'btn', hov: 'btnHov', iconCol: C.txtDim,
      fb: C.fbBtn, fbHov: C.fbBtnHov, fbEdge: C.fbBtnEdge, fbHovEdge: C.fbBtnHovEdge
    }, B_CANCEL.x, y, B_CANCEL.w, h, '취소', hovC, !st.busy, 'x', C.txt)
    clickPool.push({ x: B_CANCEL.x, y: y, w: B_CANCEL.w, h: h, kind: 'cancel' })

    // 변경하기 — 에메랄드 (활성일 때 은은한 글로우)
    if (canApply) txGlow(g, B_APPLY.x + B_APPLY.w / 2, y + h / 2, B_APPLY.w + 22, h + 18, C.green, hovA ? 0.26 : 0.16)
    button(g, font, {
      norm: 'btnOn', hov: 'btnOnHov', iconCol: C.ink,
      fb: C.fbOn, fbHov: C.fbOnHov, fbEdge: C.fbOnEdge, fbHovEdge: C.fbOnHovEdge
    }, B_APPLY.x, y, B_APPLY.w, h, st.busy ? '적용 중…' : '변경하기', hovA, canApply, 'check', C.ink)
    clickPool.push({ x: B_APPLY.x, y: y, w: B_APPLY.w, h: h, kind: 'apply' })
  }

  function drawFooter(g, font) {
    drawCenter(g, font, 'Enter 적용 · ESC 닫기', W / 2, FOOT.y, 1, C.txtFaint, false)
  }

  // ══════════════════════════════════════════════════════════════
  // 8. 화면 클래스
  // ══════════════════════════════════════════════════════════════
  function makeScreen() {
    var scr = new JavaAdapter(McScreen, {
      init() {
        this.super$init()
        var keep = (editBox && typeof editBox.getValue === 'function') ? String(editBox.getValue() || '') : st.prefill
        editBox = newBox(this, 0, 0, 10, 10, st.maxLen, keep)
        syncBox(this)
        try { if (editBox) this.setFocused(editBox) } catch (eF) {}
      },

      renderBackground(g, mx, my, pt) {
        this.super$renderBackground(g, mx, my, pt)
      },

      render(g, mx, my, pt) {
        try {
          var font = this.font
          var L = layout(this.width, this.height)
          var k = L.k
          var vmx = (mx - L.ox) / k
          var vmy = (my - L.oy) / k
          syncBox(this)
          var raw = editBox ? String(editBox.getValue() || '') : ''
          if (raw !== lastRaw) {
            lastRaw = raw
            if (st.err) st.err = ''
          }
          st.preview = S.cleanName(raw)
          st.rawLen = raw.length
          // 어둠 베일 — 유리 창 뒤 배경을 차분하게 (트레이드·파티와 같은 모노 다크 글래스)
          fillRect(g, 0, 0, this.width, this.height, C.dim)
          try {
            g.pose().pushPose()
            g.pose().translate(L.ox, L.oy, 0)
            if (k !== 1) g.pose().scale(k, k, 1)
          } catch (eP) {}
          clickPool = []
          drawWindow(g)
          drawHeader(g, font, vmx, vmy)
          drawItemCard(g, font)
          drawInput(g, font, raw)
          drawMessage(g, font)
          drawButtons(g, font, vmx, vmy)
          drawFooter(g, font)
          try { g.pose().popPose() } catch (ePop) {}
          drawBox(g, editBox, mx, my)
        } catch (e) {
          console.error(logTag + '그리기 오류: ' + e)
        }
      },

      mouseClicked(mx, my, button) {
        try {
          if (this.super$mouseClicked(mx, my, button)) return true
          if (button !== 0) return false
          var L = layout(this.width, this.height)
          var vx = (mx - L.ox) / L.k
          var vy = (my - L.oy) / L.k
          if (st.busy) return true
          if (boxAt(editBox, mx, my)) {
            try { this.setFocused(editBox) } catch (eF) {}
            try { editBox.mouseClicked(mx, my, button) } catch (eC) {}
            return true
          }
          try { this.setFocused(null) } catch (eNull) {}
          for (var i = clickPool.length - 1; i >= 0; i--) {
            var a = clickPool[i]
            if (!hit(vx, vy, a.x, a.y, a.w, a.h)) continue
            handleClick(a.kind)
            return true
          }
          return false
        } catch (e) {
          console.error(logTag + '클릭 오류: ' + e)
          return true
        }
      },

      keyPressed(keyCode, scanCode, modifiers) {
        try {
          if (keyCode === 256) {
            if (st.busy) return true
            doCancel()
            return true
          }
          if (keyCode === 257) {
            doApply()
            return true
          }
          return this.super$keyPressed(keyCode, scanCode, modifiers)
        } catch (e) {
          return true
        }
      },

      charTyped(ch, modifiers) {
        try { return this.super$charTyped(ch, modifiers) } catch (e) { return true }
      },

      isPauseScreen() { return false }
    }, Text.of('아이템 이름 변경'))
    return scr
  }

  // ══════════════════════════════════════════════════════════════
  // 9. 패킷 · 주기
  // ══════════════════════════════════════════════════════════════
  NetworkEvents.dataReceived(S.PACKET_OPEN, event => {
    try { applyOpen(event.data) } catch (e) { console.error(logTag + 'ir:open 처리 실패: ' + e) }
  })

  NetworkEvents.dataReceived(S.PACKET_RESULT, event => {
    try { onResult(event.data) } catch (e) { console.error(logTag + 'ir:result 처리 실패: ' + e) }
  })

  ClientEvents.tick(event => {
    if (!currentScreen) return
    if (mc.screen !== currentScreen) {
      // 다른 화면이 대신 열렸다 — 세션을 닫는다
      try { sendAct({ act: ACT.CLOSE, token: S.esc(st.token) }) } catch (e) {}
      currentScreen = null
      editBox = null
      st.open = false
      st.busy = false
      st.busyAt = 0
      return
    }
    if (st.busy && st.busyAt && (Date.now() - st.busyAt) > 4000) {
      st.busy = false
      st.busyAt = 0
      st.err = '서버 응답이 없습니다. 잠시 후 다시 시도해 주세요.'
    }
  })

  // QA · 미리보기용 — startup 이 담아 둔 S.cli 그릇만 채운다
  if (!S.cli) S.cli = {}
  var CLI = S.cli
  CLI.state = st
  CLI.isOpen = function () { return !!(currentScreen && mc.screen === currentScreen) }
  CLI.debug = {
    boxes: function () { return { name: editBox } },
    clicks: function () { return clickPool.slice() },
    layout: function () { return LAY }
  }

  console.info(logTag + '클라이언트 준비 완료 (/이름변경 이름 변경창 v2 모노 다크 글래스)')
})()
