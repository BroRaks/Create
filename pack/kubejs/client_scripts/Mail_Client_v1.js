// kubejs/client_scripts/Mail_Client_v1.js
// ══════════════════════════════════════════════════════════════════════
//  ✉️  우 편 함 — 13번 모노 다크 글래스 리뉴얼 (RS-A · PF-C · AT-B v2 디자인 언어)
//
//  · 논리 1600×900 캔버스 (ESC-A · PF-C · SKL-C · RS-A 와 같은 캔버스 · 화면에 맞춰 k 배율 · 가운데 정렬)
//    창 (70,62) 1460×804 · 왼쪽 다크 독 56×56 탭(차원별 7~8탭 + 메뉴 아래 고정) · 상단 브랜드 필 · 닫기 ✕
//  · 헤더: 우편함 아이콘 + '우편함' + 부제(받은 편지/편지 쓰기/관리 발송/공지·보상 단체 발송)
//    + 새 편지 N통 에메랄드 알약 · 오른쪽 지갑 잔액 판(보유 금액)
//  · 상단 탭: 받은 우편함 · 우편 쓰기 · (OP) 관리 발송 · (OP) 단체 발송 + 오른쪽 표찰 '읽지 않음 N통 · 보관 M통'
//  · 받은 우편함: 필터 칩(전체/안 받음/첨부 있음/시스템) + [모두 받기 (N)] · 왼쪽 우편 목록(9줄) ·
//    오른쪽 편지 상세(보낸 사람·날짜·우표·제목·본문·첨부 4칸·동봉 금액·[수령하기]/[삭제]·수령 완료 배지)
//  · 우편 쓰기: 받는 사람/아는 사람 → 제목·내용·편지지 미리보기 → 첨부 4칸·송금액·우편비/수수료/총 차감액 → [발송]
//  · 관리 발송(OP): 받는 대상 선택(전체 선택/선택 해제) → 보낸 사람·제목·내용·미리보기 → 선물 첨부·동봉 금액 → [전체/선택 발송]
//  · 단체 발송(OP): 템플릿 목록(저장/삭제) → 편지지 → 발송 대상 3종·닉네임·1인당 금액·총액 → [발송 확인]/[확인 발송 (N명)]
//  · 가방에서 첨부 고르기 모달(Z=400) → 개수 선택 모달(Z=1000) → 아이템 툴팁(Z=1500) · 레이어마다 flush+깊이 검사 복원
//  · 텍스처 assets/kubejs/textures/gui/mail_glass/ — 모든 blit 은 rawBlit 하나를 거친다
//    (RenderSystem.enableBlend / defaultBlendFunc / setShaderColor(1,1,1,1) → 틴트 → g.blit → finally 복원)
//    없거나 blit 이 실패하면 그 조각만 코드 폴백(fillRect) — 텍스처 유/무 양쪽에서 예외 0
//  · 기능·패킷·동작 100% 보존 (서버 스크립트 · Mail_Shared_v1.js 무변경 → 클라이언트 리로드만으로 적용)
//    받은함/쓰기/관리/단체 발송 탭 · 필터 4종 · 일괄 수령 토스트 · 첨부 개수 선택(slot:count) · 우편 요금 ·
//    받는 사람 '프로필닉 (마크아이디)' · 관리 발송 선택/0명 거부 · 단체 발송 2단계 확인 토큰 · 중복 발송 차단
//
//  KubeJS Rhino 1.21.1 규칙
//    · 변수는 전부 var (블록 안 let/const 금지) · 8자리 색은 | 0
//    · blit 은 11인자 스케일 시그니처만 · drawString 은 6인자 명시 시그니처 + 폴백
//    · g.fill 은 끝점 두 개 → fillRect(g, x, y, w, h, col) 로만
//    · Java 객체(g·font·mc·screen)에 임의 필드 대입 금지
// ══════════════════════════════════════════════════════════════════════
(() => {
  var Mail = global.Mail
  if (!Mail) {
    console.error('[우편함] startup_scripts/Mail_Shared_v1.js 가 없습니다. 파일을 넣고 게임을 "재시작"하세요.')
    return
  }
  var CFG = Mail.CFG
  var CH = Mail.CH
  var ACT = Mail.ACT
  var TAB = Mail.TAB
  var TAB_BULK = 'bulk'      // (OP 전용) 공지·보상 단체 발송 · 템플릿 탭

  var McMinecraft = Java.loadClass('net.minecraft.client.Minecraft')
  var McScreen = Java.loadClass('net.minecraft.client.gui.screens.Screen')
  var McEditBox = Java.loadClass('net.minecraft.client.gui.components.EditBox')
  var mc = McMinecraft.getInstance()
  var McInventoryScreen = null
  try { McInventoryScreen = Java.loadClass('net.minecraft.client.gui.screens.inventory.InventoryScreen') } catch (eInv) { McInventoryScreen = null }
  var RenderSysCls = null
  try { RenderSysCls = Java.loadClass('com.mojang.blaze3d.systems.RenderSystem') } catch (eRS) { RenderSysCls = null }

  function safe(label, fn) {
    try { return fn() } catch (e) {
      console.error('[우편함] ' + label + ': ' + e)
      return undefined
    }
  }
  function nowMs() {
    try { var n = Date.now(); if (n) return Number(n) } catch (e) {}
    return 0
  }
  function clampInt(v, lo, hi) {
    var n = Math.floor(Number(v) || 0)
    if (n < lo) n = lo
    if (n > hi) n = hi
    return n
  }

  // ══════════════════════════════════════════════════════════════
  // 1. 색 · 치수 — 모노 다크 글래스 (1600×900 논리 · RS-A/PF-C/AT-B v2 와 같은 수치)
  // ══════════════════════════════════════════════════════════════
  function argb(a, r, g, b) {
    return (((a & 0xFF) << 24) | ((r & 0xFF) << 16) | ((g & 0xFF) << 8) | (b & 0xFF)) | 0
  }
  function clamp(v, lo, hi) {
    if (!(v >= lo)) return lo
    if (v > hi) return hi
    return v
  }
  // 글자 알파를 어두운 유리 배경(~11,12,15)에 미리 합성한 불투명 색
  var BG_R = 11
  var BG_G = 12
  var BG_B = 15
  function T(r, g, b, a) {
    var k = clamp(a === undefined || a === null ? 1 : a, 0, 1)
    return argb(255, Math.round(r * k + BG_R * (1 - k)), Math.round(g * k + BG_G * (1 - k)),
      Math.round(b * k + BG_B * (1 - k)))
  }
  var WHITE = T(245, 247, 250, 1)
  var MUTED = T(176, 184, 197, 1)
  var FAINT = T(150, 159, 174, 1)
  var SOFT = T(208, 216, 228, 1)
  var EMERALD = T(52, 211, 153, 1)
  var EMERALD_HI = T(110, 231, 183, 1)
  var GOLD = T(240, 200, 120, 1)
  var GOLD_HI = T(255, 228, 165, 1)
  var RED = T(255, 122, 112, 1)
  var RED_SOFT = T(255, 196, 190, 1)
  var BLUE = T(140, 190, 255, 1)
  var AMBER = T(240, 180, 80, 1)
  var DARK_TXT = T(7, 34, 26, 1)
  var WARN_TXT = T(40, 28, 6, 1)
  var C = {
    ink: WHITE, inkSoft: SOFT, inkFaint: FAINT,
    white: WHITE, green: EMERALD, red: RED, blue: BLUE, amber: AMBER,
    emerald: EMERALD, emeraldHi: EMERALD_HI, gold: GOLD, goldHi: GOLD_HI,
    redSoft: RED_SOFT, soft: SOFT, muted: MUTED, faint: FAINT,
    darkTxt: DARK_TXT, warnTxt: WARN_TXT,
    line: argb(30, 255, 255, 255),
    lineSoft: argb(20, 255, 255, 255),
    track: argb(215, 10, 12, 16),
    dim: argb(150, 4, 5, 7)
  }
  // 아이콘 아틀라스 틴트 색 (0xAARRGGBB)
  var IC_WHITE = argb(255, 245, 247, 250)
  var IC_MUTED = argb(255, 176, 184, 197)
  var IC_FAINT = argb(255, 150, 159, 174)
  var IC_EMERALD = argb(255, 110, 231, 183)
  var IC_GOLD = argb(255, 240, 200, 120)
  var IC_GOLD_HI = argb(255, 255, 228, 165)
  var IC_RED = argb(255, 255, 122, 112)
  var IC_DARK = argb(255, 7, 34, 26)
  var IC_WARNTXT = argb(255, 40, 28, 6)

  // 캔버스 · 창 좌표 (RS-A 와 같은 1600×900 격자)
  var GW = 1600
  var GH = 900
  var WIN_X = 70
  var WIN_Y = 62
  var WIN_W = 1460
  var WIN_H = 804
  var WIN_X1 = 1530
  var WIN_Y1 = 866
  var DOCK_TAB_X = 86
  var DOCK_TAB_W = 56
  var DOCK_TOP_Y = 110
  var DOCK_STEP = 74
  var DOCK_MENU_Y = 782
  var RAIL_X = 152
  var RAIL_Y0 = 96
  var RAIL_Y1 = 846
  var CLOSE_CX = 1552
  var CLOSE_CY = 34
  var CLOSE_R = 19
  var BRAND_X = 24
  var BRAND_Y = 16
  var BRAND_H = 36
  var CX0 = 168
  var CX1 = 1506
  var WALLET_X = 1238
  var WALLET_Y = 92
  var WALLET_W = 268
  var WALLET_H = 48
  var JTAB_Y0 = 154
  var JTAB_H = 44
  var SUB_Y = 212
  var SUB_H = 30
  var BODY_Y = 252
  var BODY_H = 586
  var BODY_Y1 = 838
  var FOOT_Y = 881
  var FOOT_CY = 881

  // ══════════════════════════════════════════════════════════════
  // 2. 텍스처 — assets/kubejs/textures/gui/mail_glass/
  //    모든 blit 은 rawBlit 하나를 거친다 (블렌드·셰이더 색 강제 → finally 복원)
  // ══════════════════════════════════════════════════════════════
  var SH = 'textures/gui/mail_glass/'
  var TEXDEF = {
    backdrop: { path: SH + 'backdrop.png', size: [800, 450] },
    glow: { path: SH + 'glow.png', size: [128, 128] },
    icons: { path: SH + 'icons.png', size: [5504, 128] },
    money: { path: 'textures/gui/money_won.png', size: [32, 32] },
    win9: { path: SH + 'win9.png', size: [136, 136], corner: 34 },
    panel: { path: SH + 'panel.png', size: [88, 88], corner: 22 },
    glassSoft: { path: SH + 'glasssoft.png', size: [64, 64], corner: 16 },
    fillTint: { path: SH + 'filltint.png', size: [64, 64], corner: 16 },
    ringSel: { path: SH + 'ringsel.png', size: [64, 64], corner: 16 },
    cardSel: { path: SH + 'cardsel.png', size: [64, 64], corner: 16 },
    dockOn: { path: SH + 'dockon.png', size: [64, 64], corner: 16 },
    dockOff: { path: SH + 'dockoff.png', size: [64, 64], corner: 16 },
    tabOn: { path: SH + 'tabon.png', size: [88, 88], corner: 22 },
    tabOff: { path: SH + 'taboff.png', size: [88, 88], corner: 22 },
    chipOn: { path: SH + 'chipon.png', size: [60, 60], corner: 15 },
    chipOff: { path: SH + 'chipoff.png', size: [60, 60], corner: 15 },
    chipTint: { path: SH + 'chiptint.png', size: [60, 60], corner: 15 },
    chipWarn: { path: SH + 'chipwarn.png', size: [60, 60], corner: 15 },
    btnPri: { path: SH + 'btnpri.png', size: [92, 92], corner: 23 },
    btnGold: { path: SH + 'btngold.png', size: [92, 92], corner: 23 },
    btnGhost: { path: SH + 'btnghost.png', size: [72, 72], corner: 18 },
    btnRed: { path: SH + 'btnred.png', size: [92, 92], corner: 23 },
    btnOff: { path: SH + 'btnoff.png', size: [92, 92], corner: 23 },
    field: { path: SH + 'field.png', size: [60, 60], corner: 15 },
    slot: { path: SH + 'slot.png', size: [72, 72], corner: 18 },
    slotSel: { path: SH + 'slotsel.png', size: [72, 72], corner: 18 },
    rowNormal: { path: SH + 'rownormal.png', size: [60, 60], corner: 15 },
    rowSel: { path: SH + 'rowsel.png', size: [60, 60], corner: 15 },
    rowHov: { path: SH + 'rowhov.png', size: [60, 60], corner: 15 },
    wallet: { path: SH + 'wallet.png', size: [96, 96], corner: 24 },
    brand: { path: SH + 'brand.png', size: [72, 72], corner: 18 },
    closeC: { path: SH + 'closec.png', size: [76, 76], corner: 19 },
    scroll: { path: SH + 'scroll.png', size: [32, 32], corner: 8 },
    pillOk: { path: SH + 'pillok.png', size: [64, 64], corner: 16 },
    pillWarn: { path: SH + 'pillwarn.png', size: [64, 64], corner: 16 },
    pillErr: { path: SH + 'pillerr.png', size: [64, 64], corner: 16 }
  }
  // icons.png 칸 순서 — mail_glass_art/build_textures.py ICONS 와 같아야 한다
  var ICON_IDX = {
    envelope: 0, write: 1, adminTab: 2, bulk: 3, stamp: 4,
    seal: 5, gift: 6, coins: 7, wallet: 8, user: 9,
    userCircle: 10, users: 11, check: 12, checkCircle: 13, x: 14,
    clock: 15, hourglass: 16, plus: 17, minus: 18, caretDown: 19,
    caretUp: 20, caretRight: 21, caretLeft: 22, arrowRight: 23, arrowLeft: 24,
    search: 25, list: 26, listChecks: 27, fileText: 28, book: 29,
    gear: 30, storefront: 31, plant: 32, sparkle: 33, chart: 34,
    fish: 35, backpack: 36, package: 37, info: 38, bell: 39,
    lock: 40, star: 41, repeat: 42
  }
  var ICON_CELL = 128
  var ICON_N = 43

  var errOnce = {}
  function logOnce(key, err) {
    if (errOnce[key]) return
    errOnce[key] = true
    try { console.error('[우편함] ' + key + ' 오류: ' + err) } catch (e) {}
  }

  var TX = { tried: false, map: {} }
  function txRl(path) {
    try {
      var RL = Java.loadClass('net.minecraft.resources.ResourceLocation')
      try { if (typeof RL.fromNamespaceAndPath === 'function') return RL.fromNamespaceAndPath('kubejs', path) } catch (e1) {}
      try { return RL.parse('kubejs:' + path) } catch (e2) {}
      return null
    } catch (e3) { return null }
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
  // 파일 전체 blit (틴트 = 0..1 배율)
  function txFull(g, key, x, y, w, h, tr, tg, tb, ta) {
    if (!TX.tried) txInit()
    var rl = TX.map[key]
    var def = TEXDEF[key]
    if (!rl || !def) return false
    return rawBlit(g, rl, x, y, w, h, 0, 0, def.size[0], def.size[1], def.size[0], def.size[1],
      tr === undefined ? 1 : tr, tg === undefined ? 1 : tg, tb === undefined ? 1 : tb, ta === undefined ? 1 : ta)
  }
  // 아이콘 아틀라스 — 가운데(cx,cy) 기준 size 정사각형 · col 은 0xAARRGGBB · am 추가 알파 배율
  function txIcon(g, name, cx, cy, size, col, am) {
    var idx = ICON_IDX[name]
    if (idx === undefined) return false
    if (!TX.tried) txInit()
    var rl = TX.map.icons
    if (!rl) return false
    var c = col | 0
    var a = (((c >>> 24) & 0xFF) / 255) * (am === undefined ? 1 : am)
    return rawBlit(g, rl, cx - size / 2, cy - size / 2, size, size, idx * ICON_CELL, 0,
      ICON_CELL, ICON_CELL, ICON_CELL * ICON_N, ICON_CELL,
      ((c >> 16) & 0xFF) / 255, ((c >> 8) & 0xFF) / 255, (c & 0xFF) / 255, a)
  }
  // 방사형 글로우
  function txGlow(g, cx, cy, w, h, r, gg, b, am) {
    if (!TX.tried) txInit()
    var rl = TX.map.glow
    if (!rl) return false
    return rawBlit(g, rl, cx - w / 2, cy - h / 2, w, h, 0, 0, 128, 128, 128, 128,
      r / 255, gg / 255, b / 255, am === undefined ? 1 : am)
  }
  // 9-slice — 텍스처 한 변 = 4 × corner px (= 2 × corner 논리) · 가운데 스트립은 2px 소스(균일 영역)를 늘린다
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

  // ══════════════════════════════════════════════════════════════
  // 3. 그리기 기본 (논리 px · fill 은 끝점 두 개)
  // ══════════════════════════════════════════════════════════════
  function fillRect(g, x, y, w, h, col) {
    var ww = Math.round(Number(w) || 0)
    var hh = Math.round(Number(h) || 0)
    if (!(ww > 0) || !(hh > 0)) return false
    var x0 = Math.round(Number(x) || 0)
    var y0 = Math.round(Number(y) || 0)
    try { g.fill(x0, y0, x0 + ww, y0 + hh, (col | 0)); return true } catch (e) { return false }
  }
  function hairline(g, x, y, w, alpha) {
    fillRect(g, x, Math.round(y), w, 1, T(255, 255, 255, alpha === undefined ? 0.10 : alpha))
  }
  function boxFallback(g, x, y, w, h, fillCol, borderCol) {
    fillRect(g, x, y, w, h, fillCol === undefined || fillCol === null ? argb(214, 13, 15, 19) : fillCol)
    if (borderCol === null) return
    var bc = borderCol === undefined ? argb(46, 255, 255, 255) : borderCol
    fillRect(g, x, y, w, 1, bc)
    fillRect(g, x, y + h - 1, w, 1, bc)
    fillRect(g, x, y, 1, h, bc)
    fillRect(g, x + w - 1, y, 1, h, bc)
  }
  // 9-slice 또는 실패 시 사각 폴백
  function box(g, key, x, y, w, h, fillCol, borderCol) {
    if (txNine(g, key, x, y, w, h)) return true
    boxFallback(g, x, y, w, h, fillCol, borderCol)
    return false
  }
  // 9-slice + 색 틴트 (fillTint · ringSel 등 흰색 텍스처를 색으로 입힌다)
  function boxTint(g, key, x, y, w, h, r, gg, b, a) {
    if (txNine(g, key, x, y, w, h, r, gg, b, a)) return true
    fillRect(g, x, y, w, h, argb(Math.round((a === undefined ? 1 : a) * 255), Math.round(r * 255), Math.round(gg * 255), Math.round(b * 255)))
    return false
  }
  function hit(mx, my, x, y, w, h) {
    return mx >= x && mx < x + w && my >= y && my < y + h
  }

  // ── 글자 ───────────────────────────────────────────────────────
  var DRAW_STR_SIG = 'drawString(net.minecraft.client.gui.Font,java.lang.String,int,int,int,boolean)'
  function drawStr(g, font, text, x, y, color, shadow) {
    var s = String(text === undefined || text === null ? '' : text)
    if (!s) return
    var x0 = Math.round(x)
    var y0 = Math.round(y)
    var sh = !!shadow
    try {
      if (typeof g[DRAW_STR_SIG] === 'function') { g[DRAW_STR_SIG](font, s, x0, y0, (color | 0), sh); return }
    } catch (e0) {}
    try { g.drawString(font, s, x0, y0, (color | 0), sh); return } catch (e1) {}
    try { g.drawString(font, s, x0, y0, (color | 0)) } catch (e2) {}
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
  function TS(em) { return Number(em) * 0.112 }
  function twOf(font, text, em) { return strW(font, text) * TS(em) }
  function drawTextScaled(g, font, text, x, y, scale, color, shadow) {
    var s = String(text === undefined || text === null ? '' : text)
    if (!s) return
    var sc = Number(scale) || 1
    if (sc <= 0.01) return
    if (Math.abs(sc - 1) < 0.01) { drawStr(g, font, s, x, y, color, shadow); return }
    var pushed = false
    try {
      g.pose().pushPose()
      pushed = true
      g.pose().translate(x, y, 0)
      g.pose().scale(sc, sc, 1)
      drawStr(g, font, s, 0, 0, color, shadow)
    } catch (e) {
      if (pushed) { try { g.pose().popPose() } catch (eP) {} }
      drawStr(g, font, s, x, y, color, shadow)
      return
    }
    try { g.pose().popPose() } catch (e2) {}
  }
  // 왼쪽 · 세로 가운데 정렬 (글리프 높이 8px → cy - 4×scale)
  function textL(g, font, text, x, cy, em, col, shadow) {
    var sc = TS(em)
    drawTextScaled(g, font, text, x, cy - 4 * sc, sc, col, shadow)
  }
  function textR(g, font, text, right, cy, em, col, shadow) {
    var sc = TS(em)
    drawTextScaled(g, font, text, right - strW(font, text) * sc, cy - 4 * sc, sc, col, shadow)
  }
  function textC(g, font, text, cx, cy, em, col, shadow) {
    var sc = TS(em)
    drawTextScaled(g, font, text, cx - strW(font, text) * sc / 2, cy - 4 * sc, sc, col, shadow)
  }
  // 폭에 맞춰 줄이거나(최소 minScale) 말줄임 — 왼쪽
  function textFitL(g, font, text, x, cy, em, maxW, col, shadow, minScale) {
    var s = String(text === undefined || text === null ? '' : text)
    if (!s) return 0
    if (!(maxW > 0)) return 0
    var w = strW(font, s) * TS(em)
    if (w <= maxW) { textL(g, font, s, x, cy, em, col, shadow); return w }
    var lo = Number(minScale) || 0.76
    var sc = maxW / w
    if (sc >= lo) { textL(g, font, s, x, cy, em * sc, col, shadow); return maxW }
    var cut = s
    var fem = em * lo
    while (cut.length > 1 && strW(font, cut + '…') * TS(fem) > maxW) cut = cut.substring(0, cut.length - 1)
    var out = cut + '…'
    textL(g, font, out, x, cy, fem, col, shadow)
    return strW(font, out) * TS(fem)
  }
  function textFitR(g, font, text, right, cy, em, maxW, col, shadow, minScale) {
    var s = String(text === undefined || text === null ? '' : text)
    if (!s) return 0
    if (!(maxW > 0)) return 0
    var w = strW(font, s) * TS(em)
    if (w <= maxW) { textR(g, font, s, right, cy, em, col, shadow); return w }
    var lo = Number(minScale) || 0.76
    var sc = maxW / w
    if (sc >= lo) { textR(g, font, s, right, cy, em * sc, col, shadow); return maxW }
    var cut = s
    var fem = em * lo
    while (cut.length > 1 && strW(font, cut + '…') * TS(fem) > maxW) cut = cut.substring(0, cut.length - 1)
    var out = cut + '…'
    textR(g, font, out, right, cy, fem, col, shadow)
    return strW(font, out) * TS(fem)
  }
  function textFitC(g, font, text, cx, cy, em, maxW, col, shadow, minScale) {
    var s = String(text === undefined || text === null ? '' : text)
    if (!s) return 0
    var w = strW(font, s) * TS(em)
    if (w <= maxW) { textC(g, font, s, cx, cy, em, col, shadow); return w }
    var lo = Number(minScale) || 0.76
    var sc = maxW / w
    if (sc >= lo) { textC(g, font, s, cx, cy, em * sc, col, shadow); return maxW }
    var cut = s
    var fem = em * lo
    while (cut.length > 1 && strW(font, cut + '…') * TS(fem) > maxW) cut = cut.substring(0, cut.length - 1)
    var out = cut + '…'
    textC(g, font, out, cx, cy, fem, col, shadow)
    return strW(font, out) * TS(fem)
  }
  // 긴 문장을 폭에 맞춰 여러 줄로 (공백 우선 · 최대 maxLines · 마지막 줄 말줄임)
  function wrapLines(font, text, maxW, em, maxLines) {
    var s = String(text === undefined || text === null ? '' : text)
    var lines = []
    var i, ch, test, sp
    for (i = 0; i < s.length; i++) {
      ch = s.charAt(i)
      if (ch === '\n') { lines.push(''); continue }
      var cur = lines.length > 0 ? lines[lines.length - 1] : ''
      test = cur + ch
      if (twOf(font, test, em) > maxW && cur.length > 0) {
        sp = cur.lastIndexOf(' ')
        if (sp > 0 && ch !== ' ') {
          lines[lines.length - 1] = cur.substring(0, sp)
          lines.push(cur.substring(sp + 1) + ch)
        } else {
          lines.push(ch === ' ' ? '' : ch)
        }
      } else {
        if (lines.length === 0) lines.push(test)
        else lines[lines.length - 1] = test
      }
    }
    if (lines.length === 0) lines.push('')
    if (maxLines && lines.length > maxLines) {
      lines = lines.slice(0, maxLines)
      var last = String(lines[maxLines - 1])
      while (last.length > 1 && twOf(font, last + '…', em) > maxW) last = last.substring(0, last.length - 1)
      lines[maxLines - 1] = last + '…'
    }
    return lines
  }

  // ── 최상단 레이어 ─────────────────────────────────────────────
  //   GuiGraphics 는 그리기 명령을 RenderType 별 버퍼에 쌓아 두었다가 g.flush() 때 그린다.
  //   레이어 경계에서 g.flush() 로 배치를 먼저 비워야 깊이 검사 상태가 실제로 먹는다.
  //   Z 계층: 고르기 창 400 → 개수 선택 창 1000 → 툴팁 1500
  var topLayerDepth = 0
  function flushGfx(g) {
    if (!g) return
    try { if (typeof g.flush === 'function') g.flush() } catch (eFl) {}
  }
  function beginTopLayer(g, z) {
    var layer = { pushed: false, depthOff: false }
    flushGfx(g)
    if (RenderSysCls) {
      try { RenderSysCls.disableDepthTest(); layer.depthOff = true; topLayerDepth++ } catch (eD) {}
    }
    try {
      g.pose().pushPose()
      layer.pushed = true
      g.pose().translate(0, 0, Number(z) || 0)
    } catch (eZ) {
      if (layer.pushed) { try { g.pose().popPose() } catch (eZ2) {} }
      layer.pushed = false
    }
    return layer
  }
  function endTopLayer(g, layer) {
    if (!layer) return
    flushGfx(g)
    if (layer.pushed) { try { g.pose().popPose() } catch (eP) {} }
    if (layer.depthOff && RenderSysCls) {
      if (topLayerDepth > 0) topLayerDepth--
      if (topLayerDepth === 0) { try { RenderSysCls.enableDepthTest() } catch (eE) {} }
    }
  }

  // 아이템 개수 — renderItem(Z) 위에 숫자가 가리지 않게 Z+300 에서 쓴다 (scale 지원)
  function drawCount(g, font, count, right, y, sc) {
    var pushed = false
    try {
      g.pose().pushPose()
      pushed = true
      g.pose().translate(0, 0, 300)
    } catch (eZ) {
      if (pushed) { try { g.pose().popPose() } catch (eZ2) {} }
      pushed = false
    }
    try {
      var s = Number(sc) || 1
      var txt = String(count)
      if (Math.abs(s - 1) < 0.01) drawRight(g, font, txt, right, y, C.white, true)
      else drawTextScaled(g, font, txt, right - strW(font, txt) * s, y, s, C.white, true)
    } catch (e) {} finally {
      if (pushed) { try { g.pose().popPose() } catch (eP) {} }
    }
  }
  function drawRight(g, font, text, right, y, color, shadow) {
    var s = String(text === undefined || text === null ? '' : text)
    drawStr(g, font, s, Math.round(right - strW(font, s)), y, color, shadow)
  }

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
      if (typeof widget.render === 'function') { widget.render(g, mx, my, pt); return true }
      if (typeof widget.renderWidget === 'function') { widget.renderWidget(g, mx, my, pt); return true }
      return false
    } catch (e) { return false } finally {
      if (pushed) { try { g.pose().popPose() } catch (e2) {} }
    }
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
    open: [['UI_TOAST_IN', 1.05, 0.30], ['AMETHYST_BLOCK_CHIME', 1.25, 0.14]],
    click: [['UI_BUTTON_CLICK', 1.0, 0.30]],
    tab: [['BOOK_PAGE_TURN', 1.25, 0.34], ['UI_BUTTON_CLICK', 1.5, 0.14]],
    send: [['ITEM_BOOK_PUT', 1.0, 0.50], ['AMETHYST_BLOCK_CHIME', 1.5, 0.20]],
    receive: [['PLAYER_LEVELUP', 1.0, 0.60], ['ITEM_PICKUP', 1.2, 0.30], ['AMETHYST_BLOCK_CHIME', 1.6, 0.18]],
    money: [['EXPERIENCE_ORB_PICKUP', 1.4, 0.30]],
    error: [['NOTE_BLOCK_BASS', 0.7, 0.35]],
    remove: [['ANVIL_LAND', 0.55, 0.45], ['NOTE_BLOCK_BASS', 0.6, 0.28]],
    attach: [['ITEM_PICKUP', 1.4, 0.22]],
    detach: [['UI_BUTTON_CLICK', 0.8, 0.20]],
    newmail: [['NOTE_BLOCK_PLING', 1.35, 0.34], ['UI_TOAST_IN', 1.1, 0.24]]
  }

  function playSfxSet(key) {
    var set = SFX[key]
    if (!set) return
    for (var i = 0; i < set.length; i++) playSfx(set[i][0], set[i][1], set[i][2])
  }


  var stackCache = {}
  // renderItem 이 한 번 터진 아이템은 다시 그리지 않는다 (매 프레임 재시도 → 크래시 반복 방지)
  var badItemKeys = {}

  // 인첸트 직접 세팅용 레지스트리 (없으면 글린트·툴팁 폴백)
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
      // ⚠ makeStack(서버 지급용) 금지 — 인첸트 컴포넌트를 클라이언트에서
      //   Item.of 로 파싱하면 잡히지 않는 예외로 렌더가 죽는다(2026-12-16).
      //   표시용은 위험 컴포넌트를 파서에 넣지 않는 makeDisplayStack 만 쓴다.
      st = Mail.makeDisplayStack(String(rec.id), count, String(rec.comps || ''), regAccess())
      if (st) {
        try { if (st.isEmpty()) st = null } catch (e2) { st = null }
      }
      if (st) {
        try { st.setCount(count) } catch (e3) {}
      }
    } catch (e) {
      st = null
    }
    if (Object.keys(stackCache).length > 500) stackCache = {}
    stackCache[key] = st
    return st
  }

  function drawItemAt(g, rec, cx, cy, scale) {
    if (!g || !rec || !rec.id || !isFinite(cx) || !isFinite(cy)) return false
    var badKey = String(rec.id) + '\u0001' + String(rec.comps || '')
    if (badItemKeys[badKey]) return false
    var st = null
    try { st = stackFor(rec) } catch (e0) { st = null }
    if (!st) return false
    var s = Number(scale) || 1
    if (!isFinite(s) || s <= 0) s = 1
    if (s > 4) s = 4
    var half = 8 * s
    var pushed = false
    var drawn = false
    try {
      g.pose().pushPose()
      pushed = true
      g.pose().translate(Math.round(cx - half), Math.round(cy - half), 0)
      g.pose().scale(s, s, 1)
      // 윗 레이어(깊이 검사 끔) 안에서 그리는 아이콘은 3D 아이템 렌더가 깊이를 쓸 수 있게
      // 잠깐 깊이 검사를 켰다가 끝나면 다시 끈다. 깊이 상태는 flush 되는 순간 적용되므로
      // 켜기 전과 끄기 전에 각각 flush 해서 이 아이콘만 깊이 검사 켠 상태로 그려지게 한다.
      var depthWasOff = topLayerDepth > 0
      if (depthWasOff && RenderSysCls) {
        flushGfx(g)
        try { RenderSysCls.enableDepthTest() } catch (eOn) {}
      }
      try {
        g.renderItem(st, 0, 0)
        if (depthWasOff && RenderSysCls) flushGfx(g)
      } finally {
        if (depthWasOff && RenderSysCls) { try { RenderSysCls.disableDepthTest() } catch (eOff) {} }
      }
      drawn = true
    } catch (e) {
      // 이 아이템만 건너뛰고 나머지는 계속 그린다
      badItemKeys[badKey] = 1
      try { console.error('[우편함] 아이템 그리기 실패, 건너뜀: ' + rec.id + ' / ' + e) } catch (eLog) {}
      return false
    } finally {
      if (pushed) { try { g.pose().popPose() } catch (e2) {} }
    }
    if (drawn) drawIconDurability(g, rec, st, cx, cy, s)
    return drawn
  }

  // ══════════════════════════════════════════════════════════════
  // 호버 툴팁 — 인벤토리처럼 실제 아이템 설명 + 내구도
  // ══════════════════════════════════════════════════════════════
  var tipCtxCls = null
  var tipFlagCls = null
  var tipApiBroken = false
  var tipCache = {}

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
    if (tipApiBroken || !st) return null
    var out = null
    try {
      if (!mc || !mc.level) return null
      if (!tipCtxCls) {
        tipCtxCls = Java.loadClass('net.minecraft.world.item.Item$TooltipContext')
        tipFlagCls = Java.loadClass('net.minecraft.world.item.TooltipFlag$Default')
      }
      var list = st.getTooltipLines(tipCtxCls.of(mc.level), mc.player, tipFlagCls.NORMAL)
      if (!list) return null
      out = []
      for (var i = 0; i < list.size() && i < 28; i++) out.push(cleanTipText(list.get(i)))
    } catch (e) {
      // 이 환경에서 툴팁 API 를 쓸 수 없으면 다시 시도하지 않고 요약으로 대체한다
      tipApiBroken = true
      return null
    }
    return (out && out.length > 0) ? out : null
  }

  function compIntOf(comps, key) {
    var s = String(comps || '')
    var re = new RegExp('(^|[,\\[])(minecraft:)?' + key + '=(-?\\d+)')
    var m = s.match(re)
    return m ? parseInt(m[3], 10) : null
  }

  // 내구도 {remain, max, ratio, damaged} — 내구도 없는 아이템은 null
  function durabilityOf(rec, st) {
    var max = 0
    var dmg = 0
    var ok = false
    if (st) {
      try {
        max = Number(st.getMaxDamage())
        dmg = Number(st.getDamageValue())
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

  function isUnbreakable(rec) {
    return /(^|[,[])(minecraft:)?unbreakable=/.test(String(rec ? rec.comps || '' : ''))
  }

  // 아이콘 아래 바닐라식 내구도 바 (닳았을 때만)
  function drawIconDurability(g, rec, st, cx, cy, scale) {
    var d = durabilityOf(rec, st)
    if (!d || !d.damaged) return
    var w = Math.max(8, Math.round(13 * scale))
    var x = Math.round(cx - w / 2)
    var y = Math.round(cy + 6 * scale)
    var pushed = false
    try {
      g.pose().pushPose()
      pushed = true
      g.pose().translate(0, 0, 300)
      fillRect(g, x, y, w, 2, C.track)
      fillRect(g, x, y, Math.max(1, Math.round(w * d.ratio)), 1, durColorOf(d.ratio))
    } catch (e) {} finally {
      if (pushed) { try { g.pose().popPose() } catch (eP) {} }
    }
  }

  function enhBonusText(itemId, enh) {
    if (!(enh > 0)) return ''
    var fs = null
    try { fs = global.ForgeShared } catch (e) { fs = null }
    if (!fs || typeof fs.bonusOfItem !== 'function') return ''
    var b = null
    try { b = fs.bonusOfItem(String(itemId || ''), enh, []) } catch (e2) { return '' }
    if (!b) return ''
    var parts = []
    if (b.atk > 0) parts.push('공격력 +' + (Math.round(b.atk * 100) / 100))
    if (b.armor > 0) parts.push('방어력 +' + (Math.round(b.armor * 100) / 100))
    if (b.minePct > 0) parts.push('채굴 +' + Math.round(b.minePct) + '%')
    return parts.join(' · ')
  }

  // 실제 툴팁 줄을 양피지 색으로 옮긴다 (첫 줄=이름은 호출 쪽에서 이미 넣음)
  function appendRealTipLines(lines, real, ench, name) {
    var i
    for (i = 0; i < ench.length; i++) {
      if (!real || real.indexOf(ench[i]) < 0) lines.push({ text: ench[i], color: C.blue })
    }
    if (!real) return
    var lastSpacer = true
    for (i = 1; i < real.length && lines.length < 24; i++) {
      var t = String(real[i] || '')
      if (!t.replace(/\s/g, '')) {
        if (!lastSpacer) { lines.push({ text: '', color: C.inkFaint, spacer: true }); lastSpacer = true }
        continue
      }
      if (t === name) continue
      // 고급 툴팁의 내구도 줄은 아래 바+수치로 대신 보여 준다
      if (/^내구도\s*[:：]?\s*\d+\s*\/\s*\d+/.test(t)) continue
      var col = C.inkSoft
      if (ench.indexOf(t) >= 0) col = C.blue
      else if (/^\s*\+/.test(t)) col = C.blue
      else if (/^\s*-\d/.test(t)) col = C.red
      lines.push({ text: t, color: col })
      lastSpacer = false
    }
    while (lines.length > 0 && lines[lines.length - 1].spacer) lines.pop()
  }

  function appendDurabilityLine(lines, rec, st) {
    if (isUnbreakable(rec)) {
      for (var i = 0; i < lines.length; i++) {
        if (String(lines[i].text).indexOf('파괴 불가') >= 0) return
      }
      lines.push({ text: '파괴 불가', color: C.inkSoft })
      return
    }
    var d = durabilityOf(rec, st)
    if (!d) return
    lines.push({
      text: '내구도 ' + d.remain + ' / ' + d.max,
      color: durColorOf(d.ratio),
      bar: d.ratio
    })
  }

  // 아이템 이름 한글화 — 서버 이름이 영어면 클라이언트 언어 이름으로 다시 조회
  var displayNameCache = {}
  function displayName(it) {
    if (!it) return ''
    var raw = String(it.name || '')
    if (/[가-힣]/.test(raw)) return raw
    var key = String(it.id || '') + '\u0001' + String(it.comps || '')
    if (displayNameCache[key] !== undefined) return displayNameCache[key]
    var n = ''
    try {
      var st = stackFor(it)
      if (st && !st.isEmpty()) n = String(st.getHoverName().getString())
    } catch (e) { n = '' }
    if (!n) n = raw || String(it.id || '')
    if (Object.keys(displayNameCache).length > 500) displayNameCache = {}
    displayNameCache[key] = n
    return n
  }


  function newState() {
    return {
      tab: TAB.INBOX,
      meName: '',
      mailCount: 0,
      unread: 0,
      pending: 0,
      balance: -1,
      mails: [],
      people: [],
      inv: [],
      msg: '',
      msgAt: 0,
      msgErr: false,
      now: 0,
      skew: 0,
      selId: '',
      filter: 'all',             // 받은함 필터 탭 — all / unclaimed / attach / system
      listScroll: 0,
      peopleScroll: 0,
      invScroll: 0,
      attach: [],
      attachCounts: {},       // 칸 -> 첨부 개수 (없으면 칸 전체)
      countPick: null,        // 개수 고르기 창 {slot, max, cur, wasChosen, name}
      toText: '',
      titleText: '',
      bodyText: '',
      moneyText: '0',
      sentOk: false,
      // (OP) 관리 발송 탭
      isOp: false,
      adminCount: 0,
      adminOnline: 0,
      adminList: [],
      adminSel: [],             // 관리 발송에서 고른 대상 ref (UUID 아님)
      adminSelInit: false,      // 한 번이라도 손댔는지 (처음 열면 전원 선택)
      adminScroll: 0,
      adminAttach: [],
      adminAttachCounts: {},
      adminFromText: '서버',
      adminTitleText: '',
      adminBodyText: '',
      adminMoneyText: '0',
      adminOk: false,
      boxAdminFrom: null,
      boxAdminTitle: null,
      boxAdminBody: null,
      boxAdminMoney: null,
      toRef: '',                // 명단에서 고른 수신자 ref (이름이 같아도 정확한 사람)
      toRefName: '',
      sendReqId: '',            // 발송 멱등 키 (더블 클릭 중복 방지)
      adminIdem: '',            // 관리 발송 멱등 키
      adminConfirm: '',         // 관리 발송 확인 토큰 (서버가 발급)
      // (OP) 단체 발송 · 템플릿 탭
      bulkTpls: [],             // [{id,name,title,body,money,preset}]
      bulkTplSel: '',           // 고른 템플릿 id
      bulkTplScroll: 0,
      bulkMode: 'all',          // all(전체·오프라인 포함) / online(접속자) / names(직접 지정)
      bulkNames: '',            // 직접 지정 닉네임 (쉼표 구분)
      bulkFromText: '서버',
      bulkTitleText: '',
      bulkBodyText: '',
      bulkMoneyText: '0',
      bulkAll: 0,
      bulkOnline: 0,
      bulkConfirm: '',          // 발송 확인 토큰 (서버가 발급)
      bulkConfirmAt: 0,
      bulkConfirmFp: '',        // 토큰을 받은 입력 지문 (입력이 바뀌면 확인 무효)
      bulkPendingFp: '',
      bulkSummary: '',          // 서버가 돌려준 확인 요약 (N명 · 총 X원)
      bulkIdem: '',             // 단체 발송 멱등 키
      bulkOk: false,
      bulkSavedName: '',        // 저장 직후 고를 템플릿 이름
      bulkDelArm: '',           // 삭제 두 번 확인용 템플릿 id
      bulkDelArmAt: 0,
      boxBulkFrom: null,
      boxBulkTitle: null,
      boxBulkBody: null,
      boxBulkMoney: null,
      boxBulkNames: null,
      picker: false,
      pickScroll: 0,
      delArmId: '',
      delArmAt: 0,
      hoverTip: null,
      boxTo: null,
      boxTitle: null,
      boxBody: null,
      boxMoney: null,
      // 일괄 수령 결과 토스트 — 4.5초 동안 아래줄 가운데 알약으로 띄운다
      toast: '',
      toastAt: 0,
      toastKind: 'ok',           // ok / warn / err
      claimJust: false,          // 방금 claimall 응답인지 (효과음 선택용)
      claimOk: false,
      claimDone: 0,
      claimPartial: 0,
      claimRemaining: 0,
      openedAt: 0,
      freshAt: 0
    }
  }

  function decodeMails(mailText, attText) {
    var out = []
    var byId = {}
    var lines = Mail.splitLines(mailText)
    var i
    for (i = 0; i < lines.length; i++) {
      var f = Mail.unpackRec(lines[i])
      if (f.length < 9) continue
      var m = {
        id: String(f[0]),
        fromName: String(f[1]),
        sentAt: Math.floor(Mail.numOf(f[2], 0)),
        read: String(f[3]) === '1',
        claimed: String(f[4]) === '1',
        title: String(f[5]),
        body: String(f[6]),
        money: Math.max(0, Math.floor(Mail.numOf(f[7], 0))),
        count: Math.max(0, Math.floor(Mail.numOf(f[8], 0))),
        flags: Math.max(0, Math.floor(Mail.numOf(f.length > 9 ? f[9] : 0, 0))),
        hadAttach: (f.length > 10 && String(f[10]) === '1'),
        items: []
      }
      out.push(m)
      byId[m.id] = m
    }
    var alines = Mail.splitLines(attText)
    for (i = 0; i < alines.length; i++) {
      var g2 = Mail.unpackRec(alines[i])
      if (g2.length < 8) continue
      var owner = byId[String(g2[0])]
      if (!owner) continue
      owner.items.push({
        id: String(g2[2]),
        count: Math.max(1, Math.floor(Mail.numOf(g2[3], 1))),
        comps: String(g2[4]),
        name: String(g2[5] || g2[2]),
        grade: String(g2[6]),
        enh: Math.floor(Mail.numOf(g2[7], 0))
      })
    }
    return out
  }

  function decodePeople(text) {
    var out = []
    var lines = Mail.splitLines(text)
    var i
    for (i = 0; i < lines.length; i++) {
      var f = Mail.unpackRec(lines[i])
      if (f.length < 3) continue
      var uname = String(f[1] || '')
      // 4번째 = 프로필 닉네임 (구형 서버면 없음 → 아이디로 표시)
      var nick = (f.length > 3 && String(f[3] || '')) ? String(f[3]) : uname
      out.push({
        ref: String(f[0]),
        name: uname, username: uname, nick: nick,
        label: personLabel(nick, uname),
        online: String(f[2]) === '1'
      })
    }
    return out
  }

  // 받는 사람 표시 — 프로필 닉네임이 있으면 "닉네임 (아이디)", 없거나 같으면 아이디만
  function personLabel(nick, username) {
    var u = String(username === undefined || username === null ? '' : username).trim()
    var n = String(nick === undefined || nick === null ? '' : nick).replace(/§./g, '').trim()
    if (!n) return u
    if (!u) return n
    if (n.toLowerCase() === u.toLowerCase()) return u
    return n + ' (' + u + ')'
  }

  // 관리 발송 대상 목록 — 'ref|아이디|온라인(1/0)|프로필닉네임' 줄 (UUID 는 서버가 숨긴다)
  function decodeTargets(text) {
    var out = []
    var lines = Mail.splitLines(text)
    var i
    for (i = 0; i < lines.length; i++) {
      var f = Mail.unpackRec(lines[i])
      if (f.length < 2) continue
      var uname2 = String(f[1] || '')
      var nick2 = (f.length > 3 && String(f[3] || '')) ? String(f[3]) : uname2
      out.push({
        ref: String(f[0]),
        name: uname2, username: uname2, nick: nick2,
        label: personLabel(nick2, uname2),
        online: String(f.length > 2 ? f[2] : '0') === '1'
      })
    }
    return out
  }

  // 단체 발송 템플릿 목록 — 'id|이름|제목|본문|금액|기본(1/0)' 줄
  function decodeBulkTemplates(text) {
    var out = []
    var lines = Mail.splitLines(text)
    var i
    for (i = 0; i < lines.length; i++) {
      var f = Mail.unpackRec(lines[i])
      if (f.length < 6) continue
      out.push({
        id: String(f[0]),
        name: String(f[1]),
        title: String(f[2]),
        body: String(f[3]),
        money: Math.max(0, Math.floor(Mail.numOf(f[4], 0))),
        preset: String(f[5]) === '1'
      })
    }
    return out
  }

  function decodeInv(text) {
    var out = []
    var lines = Mail.splitLines(text)
    var i
    for (i = 0; i < lines.length && out.length < 200; i++) {
      var f = Mail.unpackRec(lines[i])
      if (f.length < 7) continue
      var slot = Math.floor(Mail.numOf(f[0], -1))
      var id = String(f[1] || '')
      // 깨진 레코드는 버린다 — 잘못된 슬롯/ID 가 고르기 창 렌더를 죽이지 않게
      if (!(slot >= 0 && slot <= 200)) continue
      if (!id || id.indexOf(':') < 0) continue
      out.push({
        slot: slot,
        id: id,
        count: Math.max(1, Math.min(999, Math.floor(Mail.numOf(f[2], 1)))),
        comps: String(f[3] || ''),
        name: String(f[4] || f[1]),
        grade: String(f[5] || ''),
        enh: Math.floor(Mail.numOf(f[6], 0))
      })
    }
    return out
  }

  function dataStr(d, key) {
    var s = ''
    try { s = String(d.getString(key) || '') } catch (e) { s = '' }
    return s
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

  function dataNum(d, key, defVal) {
    var n = defVal
    try { n = Number(d.getDouble(key)) } catch (e) { n = defVal }
    if (!isFinite(n)) n = defVal
    return n
  }

  function applyState(st, d) {
    st.meName = Mail.unesc(dataStr(d, 'meName'))
    st.mailCount = Math.floor(dataNum(d, 'mailCount', 0))
    st.unread = Math.floor(dataNum(d, 'unread', 0))
    st.pending = Math.floor(dataNum(d, 'pending', 0))
    st.balance = Math.floor(dataNum(d, 'balance', -1))
    if (dataNum(d, 'lite', 0) > 0) {
      // 바뀐 게 없어 서버가 본문을 생략한 상태 — 기존 목록을 그대로 둔다
    } else {
      st.mails = decodeMails(joinedText(d, 'mails'), joinedText(d, 'atts'))
    }
    // 서버가 지금 탭에 필요 없는 섹션은 빼고 보낸다 — 그때는 기존 목록을 유지한다
    if (dataNum(d, 'secPeople', 1) > 0) st.people = decodePeople(joinedText(d, 'people'))
    if (dataNum(d, 'secInv', 1) > 0) st.inv = decodeInv(joinedText(d, 'inv'))
    var msg = Mail.unesc(dataStr(d, 'msg'))
    if (msg) {
      st.msg = msg
      st.msgAt = nowMs()
      st.msgErr = (msg.indexOf('부족') >= 0 || msg.indexOf('없') >= 0 || msg.indexOf('못') >= 0 || msg.indexOf('실패') >= 0)
    }
    // 일괄 수령 응답 — 결과 요약을 아래줄 토스트 알약으로 띄운다
    var claimRes = Math.floor(dataNum(d, 'claimResult', 0))
    st.claimJust = claimRes > 0
    if (claimRes > 0) {
      st.claimOk = dataNum(d, 'claimOk', 0) > 0
      st.claimDone = Math.floor(dataNum(d, 'claimDone', 0))
      st.claimPartial = Math.floor(dataNum(d, 'claimPartial', 0))
      st.claimRemaining = Math.floor(dataNum(d, 'claimRemaining', 0))
      if (msg) {
        st.toast = msg
        st.toastAt = nowMs()
        st.toastKind = st.claimOk ? 'ok' : ((st.claimRemaining > 0 || st.claimPartial > 0) ? 'warn' : 'err')
      }
    }
    var nowSrv = Math.floor(dataNum(d, 'now', 0))
    if (nowSrv > 0) st.now = nowSrv
    var sentOk = false
    try { sentOk = !!d.getBoolean('sentOk') } catch (e) { sentOk = dataNum(d, 'sentOk', 0) > 0 }
    st.sentOk = sentOk
    st.isOp = dataNum(d, 'isOp', 0) > 0
    if (dataNum(d, 'secAdmin', 1) > 0) {
      st.adminCount = Math.floor(dataNum(d, 'adminCount', 0))
      st.adminOnline = Math.floor(dataNum(d, 'adminOnline', 0))
    }
    if (dataNum(d, 'secAdmin', 1) > 0) st.adminList = decodeTargets(joinedText(d, 'adminList'))
    st.adminOk = dataNum(d, 'adminOk', 0) > 0
    // 확인 토큰은 새로 발급됐을 때만 바꾼다 (주기 새로고침이 지우지 않게)
    var confirmTok = Mail.unesc(dataStr(d, 'adminConfirm'))
    if (confirmTok) st.adminConfirm = confirmTok
    // (OP) 단체 발송 · 템플릿 — 서버가 이 탭에 필요할 때만 보낸다(옛 서버는 필드 없음)
    if (dataNum(d, 'secBulk', 0) > 0) {
      st.bulkAll = Math.floor(dataNum(d, 'bulkAll', 0))
      st.bulkOnline = Math.floor(dataNum(d, 'bulkOnline', 0))
      st.bulkTpls = decodeBulkTemplates(joinedText(d, 'bulkTpls'))
    }
    st.bulkOk = dataNum(d, 'bulkOk', 0) > 0
    var bulkTok = Mail.unesc(dataStr(d, 'bulkConfirm'))
    if (bulkTok) {
      st.bulkConfirm = bulkTok
      st.bulkConfirmAt = nowMs()
      st.bulkConfirmFp = st.bulkPendingFp || ''
      st.bulkSummary = Mail.unesc(dataStr(d, 'bulkSummary'))
    }
    // 고른 템플릿이 목록에서 사라졌으면 선택을 푼다
    if (st.bulkTplSel) {
      var tplStill = false
      for (var bti = 0; bti < st.bulkTpls.length; bti++) {
        if (st.bulkTpls[bti].id === st.bulkTplSel) { tplStill = true; break }
      }
      if (!tplStill) st.bulkTplSel = ''
    }
    // 저장 직후 그 템플릿을 선택해 둔다
    if (st.bulkSavedName) {
      var wantNm = String(st.bulkSavedName).toLowerCase()
      for (var bsj = 0; bsj < st.bulkTpls.length; bsj++) {
        if (String(st.bulkTpls[bsj].name).toLowerCase() === wantNm) {
          st.bulkTplSel = st.bulkTpls[bsj].id
          break
        }
      }
      st.bulkSavedName = ''
    }
    if (!st.isOp) {
      st.bulkTpls = []
      st.bulkTplSel = ''
      st.bulkConfirm = ''
      st.bulkSummary = ''
      st.bulkConfirmFp = ''
      st.bulkMode = 'all'
    }
    // 고른 대상 유지 — 처음 연 화면은 전원 선택, 그 뒤에는 사라진 사람만 빼고 그대로
    var keepSel = []
    var haveUuid = {}
    var si
    for (si = 0; si < st.adminList.length; si++) haveUuid[String(st.adminList[si].ref)] = 1
    if (!st.adminSelInit && st.adminList.length > 0) {
      // 처음 받은 명단은 전원 선택으로 시작한다 (예전 '전체 발송'과 같은 기본값)
      for (si = 0; si < st.adminList.length; si++) keepSel.push(String(st.adminList[si].ref))
      st.adminSel = keepSel
      st.adminSelInit = true
    } else {
      var picked = st.adminSel || []
      var seenUuid = {}
      for (si = 0; si < picked.length; si++) {
        var pu = String(picked[si])
        if (!pu || !haveUuid[pu] || seenUuid[pu]) continue
        seenUuid[pu] = 1
        keepSel.push(pu)
      }
      st.adminSel = keepSel
    }
    if (!st.isOp) st.adminSel = []
    // 고른 편지 유지
    var found = null
    var i
    for (i = 0; i < st.mails.length; i++) {
      if (st.mails[i].id === st.selId) { found = st.mails[i]; break }
    }
    if (!found && st.mails.length > 0) found = st.mails[0]
    st.selId = found ? found.id : ''
    // 첨부로 고른 칸이 사라졌으면 정리 (쓰기 · 관리 발송 둘 다) + 담은 개수를 지금 가방 수에 맞춘다
    st.attach = keepSlotsInInv(st.attach, st.inv)
    st.adminAttach = keepSlotsInInv(st.adminAttach, st.inv)
    clampAttachCounts(st, st.attach, st.attachCounts)
    clampAttachCounts(st, st.adminAttach, st.adminAttachCounts)
    if (!st.isOp) st.adminAttach = []
    // 고른 편지가 지금 필터에 안 보이면 첫 보이는 편지로 맞춘다
    ensureSelVisible(st)
  }

  function keepSlotsInInv(list, inv) {
    var keep = []
    var i
    var k
    if (!list) return keep
    for (i = 0; i < list.length; i++) {
      var slot = list[i]
      var okSlot = false
      for (k = 0; k < inv.length; k++) {
        if (inv[k].slot === slot) { okSlot = true; break }
      }
      if (okSlot) keep.push(slot)
    }
    return keep
  }

  // 담아 둔 개수(attachCounts[slot])가 지금 가방 칸 수보다 크면 줄인다 · 고른 칸이 아니면 지운다
  function clampAttachCounts(st, list, counts) {
    var i
    var k
    if (!counts) return
    for (var key in counts) {
      var sl = Math.floor(Number(key))
      var inList = false
      for (i = 0; i < list.length; i++) if (list[i] === sl) inList = true
      if (!inList) { delete counts[key]; continue }
      var have = 0
      for (k = 0; k < st.inv.length; k++) {
        if (st.inv[k].slot === sl) { have = Math.floor(Number(st.inv[k].count) || 1); break }
      }
      var cur = Math.floor(Number(counts[key]) || 0)
      if (have <= 0) { delete counts[key]; continue }
      if (cur > have) counts[key] = have
      if (cur < 1) counts[key] = 1
    }
  }

  function selMail(st) {
    var i
    for (i = 0; i < st.mails.length; i++) {
      if (st.mails[i].id === st.selId) return st.mails[i]
    }
    return null
  }

  // ══════════════════════════════════════════════════════════════
  // 5-b. 받은함 필터 탭 + 일괄 수령 도우미
  //   우편 데이터 필드로만 분류한다:
  //     전체 · 안 받음(첨부 미수령) · 첨부 있음(첨부 포함) · 시스템(시스템/관리)
  //   서버가 보낸 flags(10번째 필드, 예전 서버엔 없음 → 0)의 하위 비트가 시스템·관리 표시.
  // ══════════════════════════════════════════════════════════════
  var FILTERS = [
    { id: 'all', label: '전체' },
    { id: 'unclaimed', label: '안 받음' },
    { id: 'attach', label: '첨부 있음' },
    { id: 'system', label: '시스템' }
  ]
  var FLAG_MASK_SYSTEM = 3      // FLAG_SYSTEM(1) | FLAG_ADMIN(2)

  function hasAttachOf(m) {
    if (!m) return false
    if (m.items && m.items.length > 0) return true
    if (Math.floor(Number(m.money) || 0) > 0) return true
    // 수령 후 첨부는 비워지지만 서버가 '원래 첨부가 있던 우편' 표시(11번째 필드)를 보낸다
    return !!m.hadAttach
  }

  function isSystemMail(m) {
    var fl = (m && m.flags) ? Math.floor(Number(m.flags) || 0) : 0
    return (fl & FLAG_MASK_SYSTEM) !== 0
  }

  function matchesFilter(m, fid) {
    if (!m) return false
    if (fid === 'unclaimed') return !m.claimed && hasAttachOf(m)
    if (fid === 'attach') return hasAttachOf(m)
    if (fid === 'system') return isSystemMail(m)
    return true
  }

  function filteredMails(st) {
    var src = (st && st.mails) ? st.mails : []
    var fid = (st && st.filter) ? st.filter : 'all'
    if (fid === 'all') return src
    var out = []
    for (var i = 0; i < src.length; i++) {
      if (matchesFilter(src[i], fid)) out.push(src[i])
    }
    return out
  }

  function filterCount(st, fid) {
    var src = (st && st.mails) ? st.mails : []
    var n = 0
    for (var i = 0; i < src.length; i++) if (matchesFilter(src[i], fid)) n++
    return n
  }

  // 일괄 수령 대상 — 첨부가 있고 아직 안 받은 우편 수
  function claimableCount(st) {
    var src = (st && st.mails) ? st.mails : []
    var n = 0
    for (var i = 0; i < src.length; i++) {
      if (!src[i].claimed && hasAttachOf(src[i])) n++
    }
    return n
  }

  // 지금 필터에서 고른 편지가 보이지 않으면 첫 번째 보이는 편지로 맞춘다
  function ensureSelVisible(st) {
    var vis = filteredMails(st)
    var found = false
    var i
    for (i = 0; i < vis.length; i++) if (vis[i].id === st.selId) { found = true; break }
    if (!found) st.selId = vis.length > 0 ? vis[0].id : ''
    var maxScroll = Math.max(0, vis.length - 1)
    if (st.listScroll > maxScroll) st.listScroll = maxScroll
    if (st.listScroll < 0) st.listScroll = 0
  }


  // 필터 칩 자리 — 하위 줄(SUB_Y) 왼쪽부터 글자 폭에 맞춰 나열
  function filterRects(font, L) {
    var rects = []
    var gap = 8
    var x = CX0
    var i
    for (i = 0; i < FILTERS.length; i++) {
      var w0 = Math.round(twOf(font, FILTERS[i].label, 11.5)) + 30
      if (w0 < 56) w0 = 56
      rects.push({ id: FILTERS[i].id, label: FILTERS[i].label, x: x, y: SUB_Y, w: w0, h: SUB_H })
      x += w0 + gap
    }
    return rects
  }

  // ══════════════════════════════════════════════════════════════
  // 6. 배치 — 설계 좌표 1600×900 (논리 px 1:1 · RS-A/PF-C/AT-B v2 와 같은 캔버스)
  //    창 (70,62) 1460×804 = 왼쪽 독 56 + 내용 · 화면이 작으면 통째로 k 배율(가운데 정렬)
  // ══════════════════════════════════════════════════════════════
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

  var LAY_CACHE = null
  var LAY_CACHE_W = -1
  var LAY_CACHE_H = -1

  function buildLayout(sw, sh, k, ox, oy) {
    // ── 받은 우편함 ──────────────────────────────────────────────
    var listX = CX0
    var listY = BODY_Y
    var listW = 420
    var listH = BODY_H
    var rowH = 52
    var rowGap = 6
    var listTop = 296
    var rows = Math.max(CFG.ROWS_MIN, Math.floor((listY + listH - 10 - listTop) / (rowH + rowGap)))
    if (rows > 9) rows = 9

    var detailX = 600
    var detailW = CX1 - detailX          // 906
    var lx = 628
    var lw = CX1 - 28 - lx               // 850

    // ── 우편 쓰기 / 관리 발송 (3열) ─────────────────────────────
    var colA = 360
    var ax = CX0                          // 168
    var colB = 500
    var bx = ax + colA + 16               // 544
    var colC = 446
    var cx = bx + colB + 16               // 1060
    var peopleRowH = 28
    var peopleTop = 372
    var peopleRows = Math.max(2, Math.floor((BODY_Y1 - 10 - peopleTop) / peopleRowH))
    if (peopleRows > 16) peopleRows = 16

    var aSelY = 350
    var aSelH = 30
    var aSelW = Math.floor((colA - 32 - 8) / 2)   // 160
    var aSelAll = { x: ax + 16, y: aSelY, w: aSelW, h: aSelH }
    var aSelNone = { x: ax + 16 + aSelW + 8, y: aSelY, w: colA - 32 - aSelW - 8, h: aSelH }
    var aListTop = 392
    var aListRowH = 28
    var aListRows = Math.max(2, Math.floor((BODY_Y1 - 10 - aListTop) / aListRowH))
    if (aListRows > 15) aListRows = 15

    // 쓰기 첨부 2×2 칸 (56px)
    var slot2 = 56
    var gap2 = 8
    var gridW = slot2 * 2 + gap2          // 120
    var gridX = cx + Math.floor((colC - gridW) / 2)   // 1060 + 163 = 1223
    var gridY = 292

    // ── 단체 발송 (3열) ─────────────────────────────────────────
    var bTplX = CX0, bTplW = 330
    var bLetX = bTplX + bTplW + 16        // 514
    var bLetW = 580
    var bSideX = bLetX + bLetW + 16       // 1110
    var bSideW = CX1 - bSideX             // 396
    var bTplRowH = 30
    var bTplTop = 322
    var bTplRows = Math.max(4, Math.floor((784 - 12 - bTplTop) / bTplRowH))
    if (bTplRows > 15) bTplRows = 15

    // ── 가방 고르기 모달 — 인벤토리와 같은 9열×4행(36칸) ─────────
    var pickCols = 9
    var pickRows = 4
    var cell = 54
    var pickW = pickCols * cell + 48      // 534
    var pickH = 56 + pickRows * cell + 56 // 328
    var pickX = Math.floor((GW - pickW) / 2)   // 533
    var pickY = Math.floor((GH - pickH) / 2)   // 286
    var pickGridX = pickX + 24            // 557
    var pickGridY = pickY + 56            // 342

    // ── 개수 선택 모달 ──────────────────────────────────────────
    var cpW = 380
    var cpH = 216
    var cpX = Math.floor((GW - cpW) / 2)  // 610
    var cpY = Math.floor((GH - cpH) / 2)  // 342

    var L = {
      sw: sw, sh: sh, k: k, ox: ox, oy: oy,
      x: WIN_X, y: WIN_Y, w: WIN_W, h: WIN_H,
      cover: { x: Math.floor(-ox / k), y: Math.floor(-oy / k), w: Math.ceil(sw / k), h: Math.ceil(sh / k) },
      dock: { x: DOCK_TAB_X, y: DOCK_TOP_Y, w: DOCK_TAB_W, h: DOCK_TAB_W },
      close: { x: CLOSE_CX - CLOSE_R, y: CLOSE_CY - CLOSE_R, w: CLOSE_R * 2, h: CLOSE_R * 2 },
      wallet: { x: WALLET_X, y: WALLET_Y, w: WALLET_W, h: WALLET_H },
      brand: { x: BRAND_X, y: BRAND_Y, h: BRAND_H },
      tabs: [
        { id: TAB.INBOX, label: '받은 우편함', icon: 'envelope', x: 168, y: JTAB_Y0, w: 132, h: JTAB_H },
        { id: TAB.WRITE, label: '우편 쓰기', icon: 'write', x: 308, y: JTAB_Y0, w: 124, h: JTAB_H },
        { id: TAB.ADMIN, label: '관리 발송', icon: 'adminTab', x: 440, y: JTAB_Y0, w: 124, h: JTAB_H },
        { id: TAB_BULK, label: '단체 발송', icon: 'bulk', x: 572, y: JTAB_Y0, w: 124, h: JTAB_H }
      ],
      tabChip: { x: 1266, y: 158, w: 240, h: 36 },
      sub: { x: CX0, y: SUB_Y, w: CX1 - CX0, h: SUB_H },
      body: { x: CX0, y: BODY_Y, w: CX1 - CX0, h: BODY_H },
      // ── 받은 우편함 ──
      list: { x: listX, y: listY, w: listW, h: listH },
      listHeadCy: 274, listDivY: 288, listTop: listTop, rowH: rowH, rowGap: rowGap, rows: rows,
      listRowX: listX + 8, listRowW: listW - 24,
      listScroll: { x: listX + listW - 14, y: listTop, w: 4, h: rows * (rowH + rowGap) - rowGap },
      detail: { x: detailX, y: listY, w: detailW, h: listH },
      lx: lx, lw: lw, dx1: CX1 - 28,
      dStamp: { x: CX1 - 28 - 64, y: 268, w: 64, h: 64 },
      dTitleCy: 344, dDivY: 364, dBodyTop: 382, dBodyLineH: 17, dBodyLines: 13,
      dAttachCy: 622, dSlots: [
        { x: lx, y: 638, w: 52, h: 52 },
        { x: lx + 60, y: 638, w: 52, h: 52 },
        { x: lx + 120, y: 638, w: 52, h: 52 },
        { x: lx + 180, y: 638, w: 52, h: 52 }
      ],
      dSummaryX: lx + 256, dSummaryCy: 646,
      dMoney: { x: lx + 256, y: 660, w: 200, h: 28 },
      dStatus: { x: CX1 - 28 - 118, y: 610, w: 118, h: 24 },
      dDiv2Y: 712,
      dHintCy: 744,
      dClaim: { x: 1086, y: 776, w: 240, h: 46 },
      dDelete: { x: 1338, y: 776, w: 140, h: 46 },
      // ── 우편 쓰기 / 관리 발송 ──
      wRecipPanel: { x: ax, y: BODY_Y, w: colA, h: BODY_H },
      wToBox: { x: ax + 16, y: 292, w: colA - 32, h: 32 },
      wPeopleTop: peopleTop, wPeopleRowH: peopleRowH, wPeopleRows: peopleRows,
      wPeople: { x: ax + 8, y: peopleTop, w: colA - 32, h: peopleRows * peopleRowH },
      wLetter: { x: bx, y: BODY_Y, w: colB, h: BODY_H },
      wTitleBox: { x: bx + 20, y: 288, w: colB - 40, h: 32 },
      wBodyBox: { x: bx + 20, y: 348, w: colB - 40, h: 32 },
      wPreview: { x: bx + 20, y: 428, w: colB - 40, h: 330 },
      wAttachPanel: { x: cx, y: BODY_Y, w: colC, h: BODY_H },
      wSlots: [
        { x: gridX, y: gridY, w: slot2, h: slot2 },
        { x: gridX + slot2 + gap2, y: gridY, w: slot2, h: slot2 },
        { x: gridX, y: gridY + slot2 + gap2, w: slot2, h: slot2 },
        { x: gridX + slot2 + gap2, y: gridY + slot2 + gap2, w: slot2, h: slot2 }
      ],
      wPick: { x: cx + 20, y: 432, w: colC - 40, h: 40 },
      wMoneyBox: { x: cx + 20, y: 526, w: colC - 40, h: 32 },
      wFeeCy: 590, wFeeCy2: 610, wTotalCy: 636, wNoteCy: 664,
      wSend: { x: cx + 20, y: 776, w: colC - 40, h: 46 },
      // ── 관리 발송 (OP) ──
      aFromBox: { x: bx + 20, y: 288, w: colB - 40, h: 32 },
      aFromServer: { x: bx + 20, y: 328, w: Math.floor((colB - 48) / 2), h: 30 },
      aFromAdmin: { x: bx + 20 + Math.floor((colB - 48) / 2) + 8, y: 328, w: colB - 40 - Math.floor((colB - 48) / 2) - 8, h: 30 },
      aTitleBox: { x: bx + 20, y: 392, w: colB - 40, h: 32 },
      aBodyBox: { x: bx + 20, y: 452, w: colB - 40, h: 32 },
      aPreview: { x: bx + 20, y: 532, w: colB - 40, h: 226 },
      aListTop: aListTop, aListRowH: aListRowH, aListRows: aListRows,
      aSelY: aSelY, aSelAll: aSelAll, aSelNone: aSelNone,
      aList: { x: ax + 8, y: aListTop, w: colA - 32, h: aListRows * aListRowH },
      aNoteCy1: 586, aNoteCy2: 608,
      aSend: { x: cx + 20, y: 776, w: colC - 40, h: 46 },
      // ── 단체 발송 (OP) ──
      bTplPanel: { x: bTplX, y: BODY_Y, w: bTplW, h: BODY_H },
      bTplTop: bTplTop, bTplRowH: bTplRowH, bTplRows: bTplRows,
      bTplList: { x: bTplX + 8, y: bTplTop, w: bTplW - 24, h: bTplRows * bTplRowH },
      bTplSave: { x: bTplX + 16, y: 784, w: 145, h: 34 },
      bTplDel: { x: bTplX + 16 + 145 + 8, y: 784, w: 145, h: 34 },
      bLetter: { x: bLetX, y: BODY_Y, w: bLetW, h: BODY_H },
      bFromBox: { x: bLetX + 20, y: 288, w: bLetW - 40, h: 32 },
      bFromServer: { x: bLetX + 20, y: 328, w: Math.floor((bLetW - 48) / 2), h: 30 },
      bFromAdmin: { x: bLetX + 20 + Math.floor((bLetW - 48) / 2) + 8, y: 328, w: bLetW - 40 - Math.floor((bLetW - 48) / 2) - 8, h: 30 },
      bTitleBox: { x: bLetX + 20, y: 392, w: bLetW - 40, h: 32 },
      bBodyBox: { x: bLetX + 20, y: 452, w: bLetW - 40, h: 32 },
      bPreview: { x: bLetX + 20, y: 532, w: bLetW - 40, h: 300 },
      bSide: { x: bSideX, y: BODY_Y, w: bSideW, h: BODY_H },
      bModeAll: { x: bSideX + 16, y: 292, w: bSideW - 32, h: 34 },
      bModeOnline: { x: bSideX + 16, y: 332, w: bSideW - 32, h: 34 },
      bModeNames: { x: bSideX + 16, y: 372, w: bSideW - 32, h: 34 },
      bNamesBox: { x: bSideX + 16, y: 414, w: bSideW - 32, h: 32 },
      bMoneyBox: { x: bSideX + 16, y: 520, w: bSideW - 32, h: 32 },
      bCountCy: 484, bMoneyLabelCy: 508, bTotalCy: 580, bNoteCy: 604, bStatusCy: 630,
      bSend: { x: bSideX + 16, y: 776, w: bSideW - 32, h: 46 },
      // ── 아래줄(창 밖) ──
      footY: FOOT_Y,
      claimAll: { x: CX1 - 170, y: SUB_Y, w: 170, h: SUB_H },
      balance: { x: WALLET_X, y: WALLET_Y, w: WALLET_W, h: WALLET_H },
      msgArea: { x: 24, y: FOOT_Y - 10, w: GW - 48, h: 20 },
      // ── 아이템 고르기 창 ──
      picker: {
        x: pickX, y: pickY, w: pickW, h: pickH,
        close: { x: pickX + pickW - 44, y: pickY + 12, w: 32, h: 32 },
        cols: pickCols, rows: pickRows, cell: cell,
        gridX: pickGridX, gridY: pickGridY, gridW: pickCols * cell, gridH: pickRows * cell
      },
      // ── 개수 고르기 창 ──
      cp: { x: cpX, y: cpY, w: cpW, h: cpH }
    }
    return L
  }

  function layoutOf(sw, sh) {
    var w = Number(sw) || GW
    var h = Number(sh) || GH
    if (LAY_CACHE && LAY_CACHE_W === w && LAY_CACHE_H === h) return LAY_CACHE
    var k = Math.min(w / GW, h / GH)
    if (!(k > 0.01)) k = 0.01
    var ox = Math.round((w - GW * k) / 2)
    var oy = Math.round((h - GH * k) / 2)
    LAY_CACHE = buildLayout(w, h, k, ox, oy)
    LAY_CACHE_W = w
    LAY_CACHE_H = h
    return LAY_CACHE
  }

  // ══════════════════════════════════════════════════════════════
  // 7. 그리기 도구 — 유리 판 · 입력칸 · 단추 · 칩 · 점
  // ══════════════════════════════════════════════════════════════
  function drawPanel(g, r) {
    return box(g, 'panel', r.x, r.y, r.w, r.h, argb(214, 13, 15, 19), argb(46, 255, 255, 255))
  }
  function boxFocused(b) {
    if (!b) return false
    try { if (typeof b.isFocused === 'function') return !!b.isFocused() } catch (e) {}
    return false
  }
  function drawField(g, r, focused) {
    box(g, 'field', r.x, r.y, r.w, r.h, argb(200, 8, 10, 13), argb(38, 255, 255, 255))
    if (focused) boxTint(g, 'ringSel', r.x, r.y, r.w, r.h, 52 / 255, 211 / 255, 153 / 255, 0.85)
  }
  // 단추 — style: 'pri'(에메랄드) · 'gold'(골드) · 'ghost'(유리) · 'red'(위험) · 'off'(잠금)
  function drawBtn(g, font, r, label, style, enabled, hovered, em) {
    var key = 'btnGhost'
    if (!enabled) key = 'btnOff'
    else if (style === 'pri') key = 'btnPri'
    else if (style === 'gold') key = 'btnGold'
    else if (style === 'red') key = 'btnRed'
    else key = 'btnGhost'
    box(g, key, r.x, r.y, r.w, r.h, argb(200, 18, 20, 24), argb(52, 255, 255, 255))
    if (enabled && hovered) boxTint(g, 'fillTint', r.x, r.y, r.w, r.h, 1, 1, 1, 0.07)
    var col = FAINT
    if (enabled) {
      if (style === 'pri') col = DARK_TXT
      else if (style === 'gold') col = WARN_TXT
      else if (style === 'red') col = RED_SOFT
      else col = hovered ? WHITE : WHITE
    }
    var e = em || 13.5
    textFitC(g, font, label, r.x + r.w / 2, r.y + r.h / 2, e, r.w - 16, col, false, 0.78)
  }
  // 칩 — style: 'solid'(에메랄드 채움) · 'tint'(에메랄드 반투명) · 'warn'(골드 반투명)
  function drawChipStyled(g, font, r, label, on, hovered, em, style) {
    var key = 'chipOff'
    var col = hovered ? WHITE : MUTED
    if (on) {
      if (style === 'tint') { key = 'chipTint'; col = EMERALD_HI }
      else if (style === 'warn') { key = 'chipWarn'; col = GOLD_HI }
      else { key = 'chipOn'; col = DARK_TXT }
    }
    box(g, key, r.x, r.y, r.w, r.h, argb(200, 18, 20, 24), argb(40, 255, 255, 255))
    if (!on && hovered) boxTint(g, 'fillTint', r.x, r.y, r.w, r.h, 1, 1, 1, 0.06)
    var e = em || 11.5
    textFitC(g, font, label, r.x + r.w / 2, r.y + r.h / 2, e, r.w - 14, col, false, 0.78)
  }
  function drawChip(g, font, r, label, on, hovered, em) {
    drawChipStyled(g, font, r, label, on, hovered, em, 'solid')
  }
  // 작은 발광 점 (읽지 않음 · 온라인 · 선택 표시)
  function glowDot(g, cx, cy, d, r, gg, b, a, glowAm) {
    if (glowAm && glowAm > 0) txGlow(g, cx, cy, d * 7, d * 7, r, gg, b, glowAm)
    if (!txNine(g, 'fillTint', cx - d / 2, cy - d / 2, d, d, r / 255, gg / 255, b / 255, a === undefined ? 1 : a)) {
      fillRect(g, cx - d / 2, cy - d / 2, d, d, argb(Math.round((a === undefined ? 1 : a) * 255), Math.round(r), Math.round(gg), Math.round(b)))
    }
  }
  function plainDot(g, cx, cy, d, r, gg, b, a) {
    glowDot(g, cx, cy, d, r, gg, b, a, 0)
  }
  function drawScroll(g, x, y, w, h, scroll, maxScroll, rows, total) {
    if (!(total > rows)) return
    fillRect(g, x, y, w, h, T(255, 255, 255, 0.06))
    var trackH = h
    var thumbH = Math.max(14, Math.round(trackH * rows / Math.max(1, total)))
    var t = maxScroll > 0 ? (scroll / maxScroll) : 0
    var thumbY = y + Math.round((trackH - thumbH) * t)
    box(g, 'scroll', x, thumbY, w, thumbH, T(255, 255, 255, 0.30), null)
  }
  function drawGlowBackground(g) {
    if (txFull(g, 'backdrop', 0, 0, GW, GH, 1, 1, 1, 1)) return
    fillRect(g, 0, 0, GW, GH, argb(255, 11, 12, 16))
  }
  function drawWindow(g) {
    box(g, 'win9', WIN_X, WIN_Y, WIN_W, WIN_H, argb(220, 14, 15, 18), argb(51, 255, 255, 255))
    fillRect(g, RAIL_X, RAIL_Y0, 1, RAIL_Y1 - RAIL_Y0, T(255, 255, 255, 0.08))
  }
  function drawBrandPill(g, font) {
    var word = '우편함'
    var wBrand = twOf(font, 'RAKS CREATE', 14)
    var wWord = twOf(font, word, 14)
    var w = 16 + 9 + 9 + wBrand + 14 + 1 + 14 + wWord + 16
    box(g, 'brand', BRAND_X, BRAND_Y, w, BRAND_H, argb(190, 14, 16, 20), argb(77, 255, 255, 255))
    var cx = BRAND_X + 16
    var cy = BRAND_Y + 18
    txGlow(g, cx, cy, 18, 18, 52, 211, 153, 0.55)
    boxTint(g, 'fillTint', cx - 3.5, cy - 3.5, 7, 7, 110 / 255, 231 / 255, 183 / 255, 1.0)
    var tx0 = BRAND_X + 16 + 9 + 9
    textL(g, font, 'RAKS CREATE', tx0, BRAND_Y + 17.5, 14, WHITE, false)
    var dx = tx0 + wBrand + 14
    fillRect(g, Math.round(dx), BRAND_Y + 10, 1, 16, T(255, 255, 255, 0.28))
    textL(g, font, word, dx + 14, BRAND_Y + 17.5, 14, T(245, 247, 250, 0.80), false)
  }
  function drawCloseBtn(g, font, mx, my, clicks) {
    var bx = CLOSE_CX - CLOSE_R
    var by = CLOSE_CY - CLOSE_R
    var hov = hit(mx, my, bx, by, CLOSE_R * 2, CLOSE_R * 2)
    if (hov) txGlow(g, CLOSE_CX, CLOSE_CY, 56, 56, 255, 255, 255, 0.16)
    box(g, 'closeC', bx, by, CLOSE_R * 2, CLOSE_R * 2, argb(184, 14, 16, 20), argb(87, 255, 255, 255))
    txIcon(g, 'x', CLOSE_CX, CLOSE_CY, 15, T(255, 255, 255, 0.92), 1.0)
    clicks.push({ x: bx, y: by, w: CLOSE_R * 2, h: CLOSE_R * 2, kind: 'close' })
  }
  function dockGlyphOf(id) {
    var k = String(id || '')
    if (k === 'character') return 'user'
    if (k === 'stats') return 'chart'
    if (k === 'skill') return 'sparkle'
    if (k === 'life') return 'plant'
    if (k === 'adventureshop' || k === 'shop') return 'storefront'
    if (k === 'fishing') return 'fish'
    if (k === 'party') return 'users'
    if (k === 'codex') return 'book'
    if (k === 'menu') return 'gear'
    if (k === 'ranking') return 'chart'
    if (k === 'trade') return 'coins'
    if (k === 'attendance') return 'checkCircle'
    if (k === 'map') return 'package'
    return 'gear'
  }
  function drawDock(g, font, mx, my, clicks) {
    var tabs = sideTabsNow()
    var n = tabs.length
    var i, ty
    var topIdx = 0
    for (i = 0; i < n; i++) {
      var tb = tabs[i]
      var id = String(tb.id)
      var label = String(tb.label || id)
      if (id === 'menu') ty = DOCK_MENU_Y
      else { ty = DOCK_TOP_Y + topIdx * DOCK_STEP; topIdx++ }
      var x = DOCK_TAB_X
      var cx = x + DOCK_TAB_W / 2
      var on = (id === 'menu')
      var hov = !on && hit(mx, my, x, ty, DOCK_TAB_W, DOCK_TAB_W)
      if (on) {
        txGlow(g, cx, ty + DOCK_TAB_W / 2, 84, 84, 52, 211, 153, 0.30)
        box(g, 'dockOn', x, ty, DOCK_TAB_W, DOCK_TAB_W, argb(225, 18, 52, 42), argb(184, 110, 231, 183))
        txIcon(g, dockGlyphOf(id), cx, ty + 22, 22, IC_EMERALD, 1.0)
        textC(g, font, label, cx, ty + 44, 9.6, WHITE, false)
      } else {
        box(g, 'dockOff', x, ty, DOCK_TAB_W, DOCK_TAB_W, argb(12, 255, 255, 255), null)
        if (hov) boxTint(g, 'fillTint', x, ty, DOCK_TAB_W, DOCK_TAB_W, 1, 1, 1, 0.05)
        txIcon(g, dockGlyphOf(id), cx, ty + 22, 21, hov ? T(255, 255, 255, 0.78) : T(255, 255, 255, 0.58), 1.0)
        textC(g, font, label, cx, ty + 44, 9.6, hov ? T(176, 184, 197, 0.95) : T(176, 184, 197, 0.80), false)
      }
      if (id !== 'menu') clicks.push({ x: x, y: ty, w: DOCK_TAB_W, h: DOCK_TAB_W, kind: 'side', id: id })
    }
  }
  function subTitleOf(st) {
    if (st.tab === TAB.WRITE) return '· 편지 쓰기'
    if (st.tab === TAB.ADMIN && st.isOp) return '· 관리 발송'
    if (st.tab === TAB_BULK && st.isOp) return '· 공지·보상 단체 발송'
    return '· 받은 편지'
  }
  function drawHeader(g, font, st) {
    txIcon(g, 'envelope', 184, 111, 22, IC_EMERALD, 1.0)
    textL(g, font, '우편함', 202, 111, 27, WHITE, false)
    var titleW = twOf(font, '우편함', 27)
    textL(g, font, subTitleOf(st), 202, 136, 11.5, MUTED, false)
    if (st.unread > 0) {
      var btxt = '새 편지 ' + st.unread + '통'
      var bw = Math.min(260, twOf(font, btxt, 11.5) + 34)
      var bx = Math.round(202 + titleW + 16)
      var by = 99
      box(g, 'chipTint', bx, by, bw, 24, argb(210, 16, 44, 36), argb(148, 52, 211, 153))
      glowDot(g, bx + 15, by + 12, 6, 110, 231, 183, 1, 0.35)
      textFitL(g, font, btxt, bx + 25, by + 12, 11.5, bw - 34, EMERALD_HI, false, 0.78)
    }
  }
  function drawWallet(g, font, st) {
    box(g, 'wallet', WALLET_X, WALLET_Y, WALLET_W, WALLET_H, argb(204, 20, 22, 27), argb(87, 240, 200, 120))
    txFull(g, 'money', WALLET_X + 16, WALLET_Y + 12, 24, 24, 1, 1, 1, 1)
    textL(g, font, '보유 금액', WALLET_X + 50, WALLET_Y + 14, 10.5, T(255, 228, 165, 0.92), false)
    var balTxt = (st.balance < 0) ? '계좌 없음' : (Mail.fmtMoney(st.balance) + '원')
    textFitL(g, font, balTxt, WALLET_X + 50, WALLET_Y + 34, 18, WALLET_W - 62, st.balance < 0 ? FAINT : GOLD_HI, false, 0.78)
  }
  function drawMainTabs(g, font, L, st, mx, my, clicks) {
    var i
    for (i = 0; i < L.tabs.length; i++) {
      var t = L.tabs[i]
      if ((t.id === TAB.ADMIN || t.id === TAB_BULK) && !st.isOp) continue
      var on = (st.tab === t.id)
      var hov = !on && hit(mx, my, t.x, t.y, t.w, t.h)
      if (on) {
        txGlow(g, t.x + t.w / 2, t.y + t.h / 2, 150, 74, 52, 211, 153, 0.28)
        box(g, 'tabOn', t.x, t.y, t.w, t.h, argb(255, 52, 211, 153), argb(140, 200, 255, 232))
        txIcon(g, t.icon, t.x + 22, t.y + t.h / 2, 18, IC_DARK, 1.0)
        textFitL(g, font, t.label, t.x + 38, t.y + t.h / 2, 13, t.w - 46, DARK_TXT, false, 0.78)
      } else {
        box(g, 'tabOff', t.x, t.y, t.w, t.h, argb(200, 17, 19, 24), argb(41, 255, 255, 255))
        if (hov) boxTint(g, 'fillTint', t.x, t.y, t.w, t.h, 1, 1, 1, 0.05)
        txIcon(g, t.icon, t.x + 22, t.y + t.h / 2, 18, hov ? IC_WHITE : IC_MUTED, 1.0)
        textFitL(g, font, t.label, t.x + 38, t.y + t.h / 2, 13, t.w - 46, hov ? WHITE : MUTED, false, 0.78)
      }
      clicks.push({ x: t.x, y: t.y, w: t.w, h: t.h, kind: 'tab', tab: t.id })
    }
  }
  function drawTabChip(g, font, L, st) {
    var chip = L.tabChip
    box(g, 'chipOff', chip.x, chip.y, chip.w, chip.h, argb(200, 17, 19, 24), argb(38, 255, 255, 255))
    var chipText = '읽지 않음 ' + st.unread + '통 · 보관 ' + st.mailCount + '통'
    var dotW = st.unread > 0 ? 12 : 0
    if (st.unread > 0) glowDot(g, chip.x + 18, chip.y + chip.h / 2, 6, 110, 231, 183, 1, 0.30)
    textFitC(g, font, chipText, chip.x + chip.w / 2 + dotW / 2, chip.y + chip.h / 2, 12, chip.w - 22 - dotW,
      st.unread > 0 ? WHITE : MUTED, false, 0.78)
  }


  function attachRecordsFor(st, slots) {
    var out = []
    var i
    var k
    if (!slots) return out
    for (i = 0; i < slots.length; i++) {
      for (k = 0; k < st.inv.length; k++) {
        if (st.inv[k].slot === slots[i]) {
          out.push(st.inv[k])
          break
        }
      }
    }
    return out
  }

  function attachRecords(st) {
    return attachRecordsFor(st, st.attach)
  }

  // 지금 탭의 첨부 고른 칸 목록 (쓰기 탭 · 관리 발송 탭)
  function attachList(st) {
    if (st.tab === TAB.ADMIN) {
      if (!st.adminAttach) st.adminAttach = []
      return st.adminAttach
    }
    if (!st.attach) st.attach = []
    return st.attach
  }

  function attachCounts(st) {
    if (st.tab === TAB.ADMIN) {
      if (!st.adminAttachCounts) st.adminAttachCounts = {}
      return st.adminAttachCounts
    }
    if (!st.attachCounts) st.attachCounts = {}
    return st.attachCounts
  }

  // 담아 둔 칸의 개수 — 없으면 0
  function chosenCountOf(counts, slot) {
    if (!counts) return 0
    var n = Math.floor(Number(counts[slot]) || 0)
    return n > 0 ? n : 0
  }

  function pickCount(st) {
    return (st.adminSel || []).length
  }

  function isPicked(st, ref) {
    var u = String(ref === undefined || ref === null ? '' : ref)
    if (!u) return false
    var list = st.adminSel || []
    for (var i = 0; i < list.length; i++) {
      if (String(list[i]) === u) return true
    }
    return false
  }

  function togglePick(st, ref) {
    var u = String(ref === undefined || ref === null ? '' : ref)
    if (!u) return
    if (!st.adminSel) st.adminSel = []
    st.adminSelInit = true
    for (var i = 0; i < st.adminSel.length; i++) {
      if (String(st.adminSel[i]) === u) {
        st.adminSel.splice(i, 1)
        playSfxSet('detach')
        return
      }
    }
    st.adminSel.push(u)
    playSfxSet('attach')
  }

  function pickAllTargets(st) {
    var out = []
    var list = st.adminList || []
    for (var i = 0; i < list.length; i++) out.push(String(list[i].ref))
    st.adminSel = out
    st.adminSelInit = true
  }

  function pickNoTargets(st) {
    st.adminSel = []
    st.adminSelInit = true
  }

  // 받는 대상 요약 — 전원이면 '서버 전체 11명 선택', 아니면 '선택 3명 / 전체 11명'
  function pickSummary(st) {
    var total = (st.adminList || []).length
    var n = pickCount(st)
    if (total > 0 && n >= total) return '서버 전체 ' + total + '명 선택'
    return '선택 ' + n + '명 / 전체 ' + total + '명'
  }

  // 발송 단추 글자 — 0명 '선택 0명' / 전원 '전체 발송' / 일부 '선택 발송 (N명)'
  function pickLabel(st) {
    var total = (st.adminList || []).length
    var n = pickCount(st)
    if (n <= 0) return '선택 0명'
    if (total > 0 && n >= total) return '전체 발송'
    return '선택 발송 (' + n + '명)'
  }

  // ══════════════════════════════════════════════════════════════
  // 5-c. (OP) 단체 발송 · 템플릿 도우미
  // ══════════════════════════════════════════════════════════════
  var BULK_MODES = [
    { id: 'all', label: '① 전체 유저 (오프라인 포함)' },
    { id: 'online', label: '② 현재 접속자 전원' },
    { id: 'names', label: '③ 직접 지정 (닉네임 쉼표)' }
  ]

  // '닉, 닉 , 닉' — 쉼표(전각 포함)·줄바꿈으로 나눔 · 중복 제거 (서버 bulkSplitNames 와 같은 규칙)
  function splitBulkNames(raw) {
    var s = String(raw === undefined || raw === null ? '' : raw)
    s = s.replace(/，/g, ',').replace(/\r/g, '\n')
    var parts = s.split(/[,\n]/)
    var out = []
    var seen = {}
    for (var i = 0; i < parts.length; i++) {
      var w = Mail.trimStr(Mail.oneLine(parts[i]))
      if (w.charAt(0) === '@') w = w.substring(1)
      if (!w) continue
      var key = w.toLowerCase()
      if (seen[key]) continue
      seen[key] = 1
      out.push(w)
    }
    return out
  }

  // 발송 대상 방식별 인원 (전체 = 서버가 센 오프라인 포함 명부 수)
  function bulkTargetCount(st, mode, namesRaw) {
    var m = mode || (st && st.bulkMode) || 'all'
    if (m === 'online') return Math.max(0, Math.floor(Number(st && st.bulkOnline) || 0))
    if (m === 'names') {
      var raw = namesRaw
      if (raw === undefined || raw === null) raw = (st && st.bulkNames) || ''
      return splitBulkNames(raw).length
    }
    return Math.max(0, Math.floor(Number(st && st.bulkAll) || 0))
  }

  function bulkFindTpl(st, id) {
    var list = (st && st.bulkTpls) ? st.bulkTpls : []
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i]
    return null
  }

  // 현재 입력칸/상태의 단체 발송 값 + 확인 토큰용 입력 지문
  function bulkLiveValues(st) {
    var from = st.boxBulkFrom ? String(st.boxBulkFrom.getValue() || '') : String(st.bulkFromText || '')
    var title = st.boxBulkTitle ? String(st.boxBulkTitle.getValue() || '') : String(st.bulkTitleText || '')
    var body = st.boxBulkBody ? String(st.boxBulkBody.getValue() || '') : String(st.bulkBodyText || '')
    var moneyRaw = st.boxBulkMoney ? String(st.boxBulkMoney.getValue() || '') : String(st.bulkMoneyText || '0')
    var names = st.boxBulkNames ? String(st.boxBulkNames.getValue() || '') : String(st.bulkNames || '')
    var mode = st.bulkMode || 'all'
    var money = Mail.parseMoney(moneyRaw)
    var cnt = bulkTargetCount(st, mode, names)
    var total = (money > 0 && cnt > 0) ? money * cnt : 0
    var fp = mode + '|' + names + '|' + Mail.trimStr(Mail.oneLine(from)) + '|' +
      Mail.trimStr(Mail.oneLine(title)) + '|' + body + '|' + moneyRaw
    return { from: from, title: title, body: body, moneyRaw: moneyRaw, names: names,
      mode: mode, money: money, count: cnt, total: total, fp: fp }
  }

  // ══════════════════════════════════════════════════════════════
  // 8. 화면 전환 (Life_Client_v18 · Attendance_Client_v1 과 같은 경로)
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

  // 지도는 이제 RRPG 대륙지도 하나로 통일 (2026-12-20 형락님)
  function openMapTab() {
    try {
      var rw = global.RRPGWorld
      if (rw && rw.cli && typeof rw.cli.open === 'function') {
        if (rw.cli.open()) return true
      }
    } catch (eRW) {}
    return runCommand('대륙지도')
  }

  // 사이드 독의 다른 탭을 누르면 — 우편함 창을 닫고 Life 와 같은 경로로 그 화면을 연다
  function switchSideTab(id) {
    if (!id || id === 'menu') return false
    playSfx('UI_BUTTON_CLICK', 1.1, 0.3)
    try { mc.setScreen(null) } catch (e0) {}
    activeMail = null
    lastClosedAt = nowMs()
    if (id === 'stats' || id === 'skill' || id === 'codex' || id === 'menu' || id === 'adventureshop') {
      try {
        var mc0 = global.MenuCore
        if (mc0 && mc0.cli && typeof mc0.cli.openTab === 'function' && mc0.cli.openTab(id)) return true
      } catch (eM) {}
      if (id === 'menu') return runCommand('메뉴')
      return false
    }
    if (id === 'fishing') {
      try {
        var fcM = global.FishingCore
        if (fcM && fcM.cli && typeof fcM.cli.openSell === 'function' && fcM.cli.openSell()) return true
      } catch (eFm) {}
      return runCommand('물고기판매')
    }
    if (id === 'character') return openCharacterTab()
    if (id === 'life') return openLifeTab()
    if (id === 'shop') return openShopTab()
    if (id === 'map') return openMapTab()
    if (id === 'party') return openPartyTab()
    if (id === 'ranking') return openRankingTab()
    if (id === 'attendance') return runCommand('출석')
    if (id === 'trade') return openTradeTab()
    return false
  }

  // ══════════════════════════════════════════════════════════════
  // 9. 화면
  // ══════════════════════════════════════════════════════════════
  var activeMail = null
  var lastClosedAt = 0

  function sendAct(payload) {
    var msg = payload || {}
    try {
      if (!msg.tab && activeMail && activeMail.__mailState) msg.tab = activeMail.__mailState.tab
    } catch (eTab) {}
    try {
      if (mc.player) mc.player.sendData(CH.ACT, msg)
    } catch (e) {}
  }

  function newReqId(prefix) {
    return prefix + nowMs() + '-' + Mail.hashStr(String(Math.random()) + '|' + nowMs()).substring(0, 8)
  }

  // 입력칸(EditBox)을 화면 좌표(설계 → 실제)에 앉힌다
  function placeBox(b, L, r) {
    if (!b || !r) return
    var x = Math.round(L.ox + r.x * L.k)
    var y = Math.round(L.oy + r.y * L.k)
    var w = Math.max(8, Math.round(r.w * L.k))
    var h = Math.max(8, Math.round(r.h * L.k))
    try { b.setX(x) } catch (e1) { try { b.x = x } catch (e2) {} }
    try { b.setY(y) } catch (e3) { try { b.y = y } catch (e4) {} }
    try { b.setWidth(w) } catch (e5) { try { b.width = w } catch (e6) {} }
    try { b.setHeight(h) } catch (e7) { try { b.height = h } catch (e8) {} }
  }

  function placeBoxes(st2, L) {
    placeBox(st2.boxTo, L, L.wToBox)
    placeBox(st2.boxTitle, L, L.wTitleBox)
    placeBox(st2.boxBody, L, L.wBodyBox)
    placeBox(st2.boxMoney, L, L.wMoneyBox)
    placeBox(st2.boxAdminFrom, L, L.aFromBox)
    placeBox(st2.boxAdminTitle, L, L.aTitleBox)
    placeBox(st2.boxAdminBody, L, L.aBodyBox)
    placeBox(st2.boxAdminMoney, L, L.wMoneyBox)
    placeBox(st2.boxBulkFrom, L, L.bFromBox)
    placeBox(st2.boxBulkTitle, L, L.bTitleBox)
    placeBox(st2.boxBulkBody, L, L.bBodyBox)
    placeBox(st2.boxBulkMoney, L, L.bMoneyBox)
    placeBox(st2.boxBulkNames, L, L.bNamesBox)
  }

  function openMailScreen(st) {
    var scr = null

    function closeScreen() {
      lastClosedAt = nowMs()
      try { mc.setScreen(null) } catch (e) {}
    }

    function switchTab(st2, tab) {
      if (!tab || st2.tab === tab) return
      // OP 전용 탭은 일반 유저에게 열리지 않는다 (서버도 패킷에서 다시 막는다)
      if (tab === TAB_BULK && !st2.isOp) return
      st2.tab = tab
      st2.picker = false
      st2.countPick = null
      st2.bulkDelArm = ''
      playSfxSet('tab')
      syncBoxes(st2, scr)
      sendAct({ act: ACT.REFRESH })
    }

    function syncBoxes(st2, screen) {
      var boxes = [st2.boxTo, st2.boxTitle, st2.boxBody, st2.boxMoney]
      var i
      for (i = 0; i < boxes.length; i++) {
        var b = boxes[i]
        if (!b) continue
        var show = (st2.tab === TAB.WRITE) && !st2.picker
        try { b.setVisible(show) } catch (e) {}
        if (!show) {
          try { if (typeof b.setFocused === 'function') b.setFocused(false) } catch (e2a) {}
          try { if (screen && screen.getFocused && screen.getFocused() === b) screen.setFocused(null) } catch (e2) {}
        }
      }
      var aboxes = [st2.boxAdminFrom, st2.boxAdminTitle, st2.boxAdminBody, st2.boxAdminMoney]
      var showAdmin = (st2.tab === TAB.ADMIN) && !st2.picker && !!st2.isOp
      for (i = 0; i < aboxes.length; i++) {
        var ab = aboxes[i]
        if (!ab) continue
        try { ab.setVisible(showAdmin) } catch (e3) {}
        if (!showAdmin) {
          try { if (typeof ab.setFocused === 'function') ab.setFocused(false) } catch (e4a) {}
          try { if (screen && screen.getFocused && screen.getFocused() === ab) screen.setFocused(null) } catch (e4) {}
        }
      }
      var bboxes = [st2.boxBulkFrom, st2.boxBulkTitle, st2.boxBulkBody, st2.boxBulkMoney, st2.boxBulkNames]
      var showBulk = (st2.tab === TAB_BULK) && !st2.picker && !!st2.isOp
      for (i = 0; i < bboxes.length; i++) {
        var bb = bboxes[i]
        if (!bb) continue
        try { bb.setVisible(showBulk) } catch (e5) {}
        if (!showBulk) {
          try { if (typeof bb.setFocused === 'function') bb.setFocused(false) } catch (e6a) {}
          try { if (screen && screen.getFocused && screen.getFocused() === bb) screen.setFocused(null) } catch (e6) {}
        }
      }
    }

    // 선물/첨부 아이템 고르기 — 1개짜리는 바로 담고/빼고, 여러 개면 개수 선택 창을 띄운다.
    //   · 새로 고르는 칸: 1개로 시작 (+1 / +10 / 최대 로 올린다)
    //   · 이미 담아 둔 칸을 다시 누르면: 그때 담아 둔 개수로 시작
    function pickSelection(st2, slot) {
      slot = Math.floor(Number(slot))
      if (!isFinite(slot) || slot < 0 || slot > 200) return
      if (!st2.inv) st2.inv = []
      var list = attachList(st2)
      if (!list) return
      var counts = attachCounts(st2)
      var it = null
      var i
      for (i = 0; i < st2.inv.length; i++) if (st2.inv[i].slot === slot) { it = st2.inv[i]; break }
      if (!it) return
      var max = Math.max(1, Math.floor(Number(it.count) || 1))
      var chosenAt = -1
      for (i = 0; i < list.length; i++) if (list[i] === slot) chosenAt = i
      if (max <= 1) {
        if (chosenAt >= 0) { list.splice(chosenAt, 1); delete counts[slot]; playSfxSet('detach'); return }
        if (list.length >= CFG.MAX_ATTACH) {
          st2.msg = '첨부는 ' + CFG.MAX_ATTACH + '칸까지입니다.'
          st2.msgAt = nowMs(); st2.msgErr = true; playSfxSet('error'); return
        }
        list.push(slot); counts[slot] = 1; playSfxSet('attach'); return
      }
      // 개수 고르기 창 — 누른 아이템의 개수를 정한다
      if (chosenAt < 0 && list.length >= CFG.MAX_ATTACH) {
        st2.msg = '첨부는 ' + CFG.MAX_ATTACH + '칸까지입니다.'
        st2.msgAt = nowMs(); st2.msgErr = true; playSfxSet('error'); return
      }
      var cur = 1
      if (chosenAt >= 0) {
        var prev = chosenCountOf(counts, slot)
        cur = prev > 0 ? prev : 1
      }
      cur = Math.max(1, Math.min(max, cur))
      st2.countPick = {
        slot: slot, max: max, cur: cur, wasChosen: chosenAt >= 0,
        name: it ? String(it.name || it.id || '') : ''
      }
      playSfxSet('click')
    }

    function countPickAction(st2, kind, amount) {
      var cp = st2.countPick
      if (!cp) return
      var list = attachList(st2)
      var counts = attachCounts(st2)
      if (kind === 'countadj') {
        cp.cur = Math.max(1, Math.min(cp.max, cp.cur + Math.floor(Number(amount) || 0)))
        playSfxSet('click'); return
      }
      if (kind === 'countall') { cp.cur = cp.max; playSfxSet('click'); return }
      if (kind === 'countcancel') { st2.countPick = null; playSfxSet('click'); return }
      if (kind === 'countremove') {
        for (var i = 0; i < list.length; i++) if (list[i] === cp.slot) list.splice(i, 1)
        delete counts[cp.slot]
        st2.countPick = null; playSfxSet('detach'); return
      }
      if (kind === 'countok') {
        var found = false
        for (var j = 0; j < list.length; j++) if (list[j] === cp.slot) found = true
        if (!found) list.push(cp.slot)
        counts[cp.slot] = Math.max(1, Math.min(cp.max, Math.floor(Number(cp.cur) || 1)))
        st2.countPick = null; playSfxSet('attach'); return
      }
    }

    function doSend(st2) {
      var to = Mail.trimStr(st2.boxTo ? String(st2.boxTo.getValue() || '') : st2.toText)
      var title = Mail.trimStr(st2.boxTitle ? String(st2.boxTitle.getValue() || '') : st2.titleText)
      var body = String(st2.boxBody ? String(st2.boxBody.getValue() || '') : st2.bodyText)
      var rawMoney = String(st2.boxMoney ? String(st2.boxMoney.getValue() || '') : st2.moneyText)
      var money = Mail.parseMoney(rawMoney)
      if (!to) {
        st2.msg = '받는 사람 닉네임을 적어 주세요.'
        st2.msgAt = nowMs()
        st2.msgErr = true
        playSfxSet('error')
        return
      }
      if (!title) {
        st2.msg = '제목을 적어 주세요.'
        st2.msgAt = nowMs()
        st2.msgErr = true
        playSfxSet('error')
        return
      }
      if (money < 0) {
        st2.msg = '송금액은 숫자로 적어 주세요.'
        st2.msgAt = nowMs()
        st2.msgErr = true
        playSfxSet('error')
        return
      }
      if (st2.balance < 0) {
        st2.msg = '계좌를 찾지 못해 우편을 보낼 수 없습니다. (기본 우편비 ' + Mail.fmtMoney(Mail.postageFeeOf()) + '원)'
        st2.msgAt = nowMs()
        st2.msgErr = true
        playSfxSet('error')
        return
      }
      var sendFee = Mail.mailFeeOf(money)
      var sendTotal = money + sendFee
      if (st2.balance < sendTotal) {
        st2.msg = '잔액이 부족합니다. (필요 ' + Mail.fmtMoney(sendTotal) + '원 = 송금 ' + Mail.fmtMoney(money) +
          ' + 우편비·수수료 ' + Mail.fmtMoney(sendFee) + ' / 보유 ' + Mail.fmtMoney(st2.balance) + '원)'
        st2.msgAt = nowMs()
        st2.msgErr = true
        playSfxSet('error')
        return
      }
      var slots = []
      var i
      for (i = 0; i < st2.attach.length; i++) {
        var ac = chosenCountOf(st2.attachCounts, st2.attach[i])
        slots.push(ac > 0 ? (st2.attach[i] + ':' + ac) : st2.attach[i])
      }
      st2.msg = '보내는 중…'
      st2.msgAt = nowMs()
      st2.msgErr = false
      playSfxSet('send')
      if (!st2.sendReqId) st2.sendReqId = newReqId('s')
      sendAct({
        act: ACT.SEND,
        to: to,
        toRef: (st2.toRef && st2.toRefName === to) ? st2.toRef : '',
        title: title,
        body: body,
        money: money,
        slots: slots.join(','),
        reqId: st2.sendReqId
      })
    }

    function doAdminSend(st2) {
      if (!st2.isOp) {
        st2.msg = '관리자(OP) 전용입니다.'
        st2.msgAt = nowMs()
        st2.msgErr = true
        playSfxSet('error')
        return
      }
      var from = Mail.trimStr(st2.boxAdminFrom ? String(st2.boxAdminFrom.getValue() || '') : st2.adminFromText)
      if (!from) from = '서버'
      var title = Mail.trimStr(st2.boxAdminTitle ? String(st2.boxAdminTitle.getValue() || '') : st2.adminTitleText)
      var body = String(st2.boxAdminBody ? String(st2.boxAdminBody.getValue() || '') : st2.adminBodyText)
      var rawMoney = String(st2.boxAdminMoney ? String(st2.boxAdminMoney.getValue() || '') : st2.adminMoneyText)
      var money = Mail.parseMoney(rawMoney)
      var picked = pickCount(st2)
      if (picked <= 0) {
        st2.msg = '받는 사람을 한 명 이상 골라 주세요.'
        st2.msgAt = nowMs()
        st2.msgErr = true
        playSfxSet('error')
        return
      }
      if (!title) {
        st2.msg = '제목을 적어 주세요.'
        st2.msgAt = nowMs()
        st2.msgErr = true
        playSfxSet('error')
        return
      }
      if (money < 0) {
        st2.msg = '동봉 금액은 숫자로 적어 주세요.'
        st2.msgAt = nowMs()
        st2.msgErr = true
        playSfxSet('error')
        return
      }
      var slots = []
      var i
      var list = attachList(st2)
      var counts2 = attachCounts(st2)
      for (i = 0; i < list.length; i++) {
        var ac2 = chosenCountOf(counts2, list[i])
        slots.push(ac2 > 0 ? (list[i] + ':' + ac2) : list[i])
      }
      // 전원을 골랐으면 '*' (서버 전체), 아니면 고른 사람 UUID 만
      var allPicked = (st2.adminList.length > 0 && picked >= st2.adminList.length)
      var who = allPicked ? Mail.PICK_ALL : Mail.joinPicks(st2.adminSel)
      st2.msg = (allPicked ? '전체 발송 중…' : '선택 발송 중… (' + picked + '명)')
      st2.msgAt = nowMs()
      st2.msgErr = false
      playSfxSet('send')
      if (!st2.adminIdem) st2.adminIdem = newReqId('a')
      sendAct({
        act: ACT.ADMIN_SEND,
        from: from,
        title: title,
        body: body,
        money: money,
        slots: slots.join(','),
        targets: who,
        idem: st2.adminIdem,
        confirm: st2.adminConfirm || ''
      })
    }

    // ── (OP) 단체 발송 · 템플릿 ────────────────────────────────
    function clearBulkConfirm(st2) {
      st2.bulkConfirm = ''
      st2.bulkSummary = ''
      st2.bulkConfirmFp = ''
    }

    function setBulkMsg(st2, text, isErr) {
      st2.msg = text
      st2.msgAt = nowMs()
      st2.msgErr = !!isErr
    }

    function readBulkFields(st2) {
      var from = Mail.trimStr(Mail.oneLine(st2.boxBulkFrom ? String(st2.boxBulkFrom.getValue() || '') : st2.bulkFromText))
      if (!from) from = '서버'
      var title = Mail.trimStr(Mail.oneLine(st2.boxBulkTitle ? String(st2.boxBulkTitle.getValue() || '') : st2.bulkTitleText))
      var body = String(st2.boxBulkBody ? String(st2.boxBulkBody.getValue() || '') : st2.bulkBodyText)
      var moneyRaw = String(st2.boxBulkMoney ? String(st2.boxBulkMoney.getValue() || '') : st2.bulkMoneyText)
      var namesRaw = String(st2.boxBulkNames ? String(st2.boxBulkNames.getValue() || '') : st2.bulkNames)
      var money = Mail.parseMoney(moneyRaw)
      return { from: from, title: title, body: body, money: money, namesRaw: namesRaw }
    }

    function loadBulkTemplate(st2, id) {
      var t = bulkFindTpl(st2, id)
      if (!t) return
      st2.bulkTplSel = t.id
      st2.bulkTitleText = t.title
      st2.bulkBodyText = t.body
      st2.bulkMoneyText = String(Math.floor(Number(t.money) || 0))
      if (st2.boxBulkTitle) { try { st2.boxBulkTitle.setValue(t.title) } catch (eT1) {} }
      if (st2.boxBulkBody) { try { st2.boxBulkBody.setValue(t.body) } catch (eT2) {} }
      if (st2.boxBulkMoney) { try { st2.boxBulkMoney.setValue(String(Math.floor(Number(t.money) || 0))) } catch (eT3) {} }
      clearBulkConfirm(st2)
      st2.bulkDelArm = ''
      st2.msg = '템플릿 "' + t.name + '" 불러오기 완료'
      st2.msgAt = nowMs()
      st2.msgErr = false
      playSfxSet('attach')
    }

    function doBulkTplSave(st2) {
      if (!st2.isOp) { setBulkMsg(st2, '관리자(OP) 전용입니다.', true); playSfxSet('error'); return }
      var f = readBulkFields(st2)
      if (!f.title) { setBulkMsg(st2, '제목을 적어 주세요.', true); playSfxSet('error'); return }
      if (f.money < 0) { setBulkMsg(st2, '금액은 숫자로 적어 주세요.', true); playSfxSet('error'); return }
      if (f.money > CFG.ADMIN_MAX_MONEY_EACH) {
        setBulkMsg(st2, '1인당 금액은 ' + Mail.fmtMoney(CFG.ADMIN_MAX_MONEY_EACH) + '원까지입니다.', true)
        playSfxSet('error'); return
      }
      var nm = f.title.substring(0, 20)
      st2.bulkSavedName = nm
      setBulkMsg(st2, '템플릿 저장 중…', false)
      playSfxSet('click')
      sendAct({ act: 'bulktplsave', name: nm, title: f.title, body: f.body, money: f.money })
    }

    function doBulkTplDel(st2) {
      if (!st2.isOp) { setBulkMsg(st2, '관리자(OP) 전용입니다.', true); playSfxSet('error'); return }
      var t = bulkFindTpl(st2, st2.bulkTplSel)
      if (!t) { setBulkMsg(st2, '삭제할 템플릿을 먼저 골라 주세요.', true); playSfxSet('error'); return }
      if (t.preset) { setBulkMsg(st2, '기본 프리셋은 삭제할 수 없습니다.', true); playSfxSet('error'); return }
      var now = nowMs()
      var armed = (st2.bulkDelArm === t.id) && (now - st2.bulkDelArmAt) < 3000
      if (!armed) {
        st2.bulkDelArm = t.id
        st2.bulkDelArmAt = now
        setBulkMsg(st2, '한 번 더 누르면 템플릿 "' + t.name + '"이 삭제됩니다.', true)
        playSfxSet('click')
        return
      }
      st2.bulkDelArm = ''
      if (st2.bulkTplSel === t.id) st2.bulkTplSel = ''
      setBulkMsg(st2, '템플릿 삭제 중…', false)
      playSfxSet('remove')
      sendAct({ act: 'bulktpldel', id: t.id })
    }

    function doBulkSend(st2) {
      if (!st2.isOp) { setBulkMsg(st2, '관리자(OP) 전용입니다.', true); playSfxSet('error'); return }
      var f = readBulkFields(st2)
      var mode = st2.bulkMode || 'all'
      var names = splitBulkNames(f.namesRaw)
      if (!f.title) { setBulkMsg(st2, '제목을 적어 주세요.', true); playSfxSet('error'); return }
      if (f.money < 0) { setBulkMsg(st2, '1인당 금액은 숫자로 적어 주세요.', true); playSfxSet('error'); return }
      if (f.money > CFG.ADMIN_MAX_MONEY_EACH) {
        setBulkMsg(st2, '1인당 금액은 ' + Mail.fmtMoney(CFG.ADMIN_MAX_MONEY_EACH) + '원까지입니다.', true)
        playSfxSet('error'); return
      }
      var cnt = bulkTargetCount(st2, mode, f.namesRaw)
      if (mode === 'names' && names.length === 0) {
        setBulkMsg(st2, '닉네임을 쉼표로 구분해 적어 주세요.', true); playSfxSet('error'); return
      }
      if (cnt <= 0) {
        setBulkMsg(st2, mode === 'online' ? '현재 접속자가 없습니다.' : (mode === 'all' ? '보낼 대상이 없습니다.' : '받는 사람을 한 명 이상 적어 주세요.'), true)
        playSfxSet('error'); return
      }
      if (f.money * cnt > CFG.ADMIN_MAX_MONEY_TOTAL) {
        setBulkMsg(st2, '총 지급액이 ' + Mail.fmtMoney(CFG.ADMIN_MAX_MONEY_TOTAL) + '원을 넘습니다. (대상 ' + cnt + '명)', true)
        playSfxSet('error'); return
      }
      var v = bulkLiveValues(st2)
      // 입력이 바뀌었으면 이전 확인 토큰을 버리고 다시 1단계부터
      if (st2.bulkConfirm && st2.bulkConfirmFp && st2.bulkConfirmFp !== v.fp) clearBulkConfirm(st2)
      st2.bulkPendingFp = v.fp
      if (!st2.bulkIdem) st2.bulkIdem = newReqId('b')
      var armed = !!st2.bulkConfirm && st2.bulkConfirmFp === v.fp
      setBulkMsg(st2, armed
        ? ((mode === 'all' ? '전체' : (mode === 'online' ? '접속자' : '지정')) + ' ' + cnt + '명 발송 중…')
        : ('발송 확인 중… ' + cnt + '명 · 총 ' + Mail.fmtMoney(v.total) + '원'), false)
      playSfxSet('send')
      sendAct({
        act: 'bulksend',
        from: f.from,
        title: f.title,
        body: f.body,
        money: f.money,
        mode: mode,
        names: mode === 'names' ? names.join(',') : '',
        idem: st2.bulkIdem,
        confirm: (armed && st2.bulkConfirm) ? st2.bulkConfirm : ''
      })
    }

    function openPicker(st2, on) {
      try {
        if (!st2.inv) st2.inv = []
        st2.picker = !!on
        if (on) {
          st2.pickScroll = 0
          playSfxSet('click')
          // 고르기 창이 뜨면 입력칸 포커스를 확실히 놓는다
          try { if (scr && typeof scr.setFocused === 'function') scr.setFocused(null) } catch (eF) {}
        } else {
          st2.countPick = null
        }
        syncBoxes(st2, scr)
      } catch (e) {
        try { console.error('[우편함] 고르기 창 열기 오류: ' + e) } catch (eLog) {}
        st2.picker = false
      }
    }

    scr = new JavaAdapter(McScreen, {
      init() {
        this.super$init()
        var st2 = st
        var boxTo = new McEditBox(this.font, 0, 0, 100, 12, Text.of('받는 사람'))
        try { boxTo.setMaxLength(CFG.NAME_MAX) } catch (e1) {}
        try { boxTo.setValue(String(st2.toText || '')) } catch (e2) {}
        try { boxTo.setBordered(false) } catch (e3) {}
        try { boxTo.setTextColor((0xFFF2F5F9 | 0)) } catch (e4) {}
        try { boxTo.setTextShadow(false) } catch (e4s) {}
        // addRenderableWidget 금지: 직접 그리기와 겹쳐 글자가 두 겹이 된다 (포커스는 클릭에서 수동 지정)
        st2.boxTo = boxTo

        var boxTitle = new McEditBox(this.font, 0, 0, 100, 12, Text.of('제목'))
        try { boxTitle.setMaxLength(CFG.MAX_TITLE) } catch (e6) {}
        try { boxTitle.setValue(String(st2.titleText || '')) } catch (e7) {}
        try { boxTitle.setBordered(false) } catch (e8) {}
        try { boxTitle.setTextColor((0xFFF2F5F9 | 0)) } catch (e9) {}
        try { boxTitle.setTextShadow(false) } catch (e9s) {}
        st2.boxTitle = boxTitle

        var boxBody = new McEditBox(this.font, 0, 0, 100, 12, Text.of('내용'))
        try { boxBody.setMaxLength(CFG.MAX_BODY) } catch (e11) {}
        try { boxBody.setValue(String(st2.bodyText || '')) } catch (e12) {}
        try { boxBody.setBordered(false) } catch (e13) {}
        try { boxBody.setTextColor((0xFFF2F5F9 | 0)) } catch (e14) {}
        try { boxBody.setTextShadow(false) } catch (e14s) {}
        st2.boxBody = boxBody

        var boxMoney = new McEditBox(this.font, 0, 0, 100, 12, Text.of('송금액'))
        try { boxMoney.setMaxLength(12) } catch (e16) {}
        try { boxMoney.setValue(String(st2.moneyText || '0')) } catch (e17) {}
        try { boxMoney.setBordered(false) } catch (e18) {}
        try { boxMoney.setTextColor((0xFFF2F5F9 | 0)) } catch (e19) {}
        try { boxMoney.setTextShadow(false) } catch (e19s) {}
        st2.boxMoney = boxMoney

        // (OP) 관리 발송 탭 입력칸
        var boxAdminFrom = new McEditBox(this.font, 0, 0, 100, 12, Text.of('보낸 사람'))
        try { boxAdminFrom.setMaxLength(CFG.NAME_MAX) } catch (e21) {}
        try { boxAdminFrom.setValue(String(st2.adminFromText || '서버')) } catch (e22) {}
        try { boxAdminFrom.setBordered(false) } catch (e23) {}
        try { boxAdminFrom.setTextColor((0xFFF2F5F9 | 0)) } catch (e24) {}
        try { boxAdminFrom.setTextShadow(false) } catch (e24s) {}
        st2.boxAdminFrom = boxAdminFrom

        var boxAdminTitle = new McEditBox(this.font, 0, 0, 100, 12, Text.of('제목'))
        try { boxAdminTitle.setMaxLength(CFG.MAX_TITLE) } catch (e26) {}
        try { boxAdminTitle.setValue(String(st2.adminTitleText || '')) } catch (e27) {}
        try { boxAdminTitle.setBordered(false) } catch (e28) {}
        try { boxAdminTitle.setTextColor((0xFFF2F5F9 | 0)) } catch (e29) {}
        try { boxAdminTitle.setTextShadow(false) } catch (e29s) {}
        st2.boxAdminTitle = boxAdminTitle

        var boxAdminBody = new McEditBox(this.font, 0, 0, 100, 12, Text.of('내용'))
        try { boxAdminBody.setMaxLength(CFG.MAX_BODY) } catch (e31) {}
        try { boxAdminBody.setValue(String(st2.adminBodyText || '')) } catch (e32) {}
        try { boxAdminBody.setBordered(false) } catch (e33) {}
        try { boxAdminBody.setTextColor((0xFFF2F5F9 | 0)) } catch (e34) {}
        try { boxAdminBody.setTextShadow(false) } catch (e34s) {}
        st2.boxAdminBody = boxAdminBody

        var boxAdminMoney = new McEditBox(this.font, 0, 0, 100, 12, Text.of('동봉 금액'))
        try { boxAdminMoney.setMaxLength(12) } catch (e36) {}
        try { boxAdminMoney.setValue(String(st2.adminMoneyText || '0')) } catch (e37) {}
        try { boxAdminMoney.setBordered(false) } catch (e38) {}
        try { boxAdminMoney.setTextColor((0xFFF2F5F9 | 0)) } catch (e39) {}
        try { boxAdminMoney.setTextShadow(false) } catch (e39s) {}
        st2.boxAdminMoney = boxAdminMoney

        // (OP) 단체 발송 탭 입력칸
        var boxBulkFrom = new McEditBox(this.font, 0, 0, 100, 12, Text.of('보낸 사람'))
        try { boxBulkFrom.setMaxLength(CFG.NAME_MAX) } catch (e41) {}
        try { boxBulkFrom.setValue(String(st2.bulkFromText || '서버')) } catch (e42) {}
        try { boxBulkFrom.setBordered(false) } catch (e43) {}
        try { boxBulkFrom.setTextColor((0xFFF2F5F9 | 0)) } catch (e44) {}
        try { boxBulkFrom.setTextShadow(false) } catch (e45) {}
        st2.boxBulkFrom = boxBulkFrom

        var boxBulkTitle = new McEditBox(this.font, 0, 0, 100, 12, Text.of('제목'))
        try { boxBulkTitle.setMaxLength(CFG.MAX_TITLE) } catch (e46) {}
        try { boxBulkTitle.setValue(String(st2.bulkTitleText || '')) } catch (e47) {}
        try { boxBulkTitle.setBordered(false) } catch (e48) {}
        try { boxBulkTitle.setTextColor((0xFFF2F5F9 | 0)) } catch (e49) {}
        try { boxBulkTitle.setTextShadow(false) } catch (e50) {}
        st2.boxBulkTitle = boxBulkTitle

        var boxBulkBody = new McEditBox(this.font, 0, 0, 100, 12, Text.of('내용'))
        try { boxBulkBody.setMaxLength(CFG.MAX_BODY) } catch (e51) {}
        try { boxBulkBody.setValue(String(st2.bulkBodyText || '')) } catch (e52) {}
        try { boxBulkBody.setBordered(false) } catch (e53) {}
        try { boxBulkBody.setTextColor((0xFFF2F5F9 | 0)) } catch (e54) {}
        try { boxBulkBody.setTextShadow(false) } catch (e55) {}
        st2.boxBulkBody = boxBulkBody

        var boxBulkMoney = new McEditBox(this.font, 0, 0, 100, 12, Text.of('1인당 금액'))
        try { boxBulkMoney.setMaxLength(12) } catch (e56) {}
        try { boxBulkMoney.setValue(String(st2.bulkMoneyText || '0')) } catch (e57) {}
        try { boxBulkMoney.setBordered(false) } catch (e58) {}
        try { boxBulkMoney.setTextColor((0xFFF2F5F9 | 0)) } catch (e59) {}
        try { boxBulkMoney.setTextShadow(false) } catch (e60) {}
        st2.boxBulkMoney = boxBulkMoney

        var boxBulkNames = new McEditBox(this.font, 0, 0, 100, 12, Text.of('닉네임1, 닉네임2'))
        try { boxBulkNames.setMaxLength(200) } catch (e61) {}
        try { boxBulkNames.setValue(String(st2.bulkNames || '')) } catch (e62) {}
        try { boxBulkNames.setBordered(false) } catch (e63) {}
        try { boxBulkNames.setTextColor((0xFFF2F5F9 | 0)) } catch (e64) {}
        try { boxBulkNames.setTextShadow(false) } catch (e65) {}
        st2.boxBulkNames = boxBulkNames

        syncBoxes(st2, this)
      },

      renderBackground(g, mx, my, partialTick) {},

      render(g, mx, my, partialTick) {
        var st2 = st
        st2.hoverTip = null
        var clicks = []
        var L = layoutOf(this.width, this.height)
        try {
          this.super$renderBackground(g, mx, my, partialTick)
          placeBoxes(st2, L)
          var vmx = (mx - L.ox) / L.k
          var vmy = (my - L.oy) / L.k
          var pushed = false
          try {
            g.pose().pushPose()
            pushed = true
            g.pose().translate(L.ox, L.oy, 0)
            if (L.k !== 1) g.pose().scale(L.k, L.k, 1)
            drawAll(g, this, st2, L, vmx, vmy, partialTick, clicks)
          } catch (eDraw) {
            try { console.error('[우편함] 그리기 오류: ' + eDraw) } catch (eLog) {}
          } finally {
            if (pushed) { try { g.pose().popPose() } catch (ePop) {} }
          }
        } catch (e) {
          try { console.error('[우편함] 그리기 오류: ' + e) } catch (eLog2) {}
        }
        this.__clicks = clicks
        // 입력칸은 화면 좌표에서 맨 위에 그린다 (설계 배율과 무관하게 글자 크기가 일정)
        try {
          if (st2.tab === TAB.WRITE && !st2.picker) {
            drawWidgetAt(g, st2.boxTo, mx, my, partialTick, 0)
            drawWidgetAt(g, st2.boxTitle, mx, my, partialTick, 0)
            drawWidgetAt(g, st2.boxBody, mx, my, partialTick, 0)
            drawWidgetAt(g, st2.boxMoney, mx, my, partialTick, 0)
          } else if (st2.tab === TAB.ADMIN && st2.isOp && !st2.picker) {
            drawWidgetAt(g, st2.boxAdminFrom, mx, my, partialTick, 0)
            drawWidgetAt(g, st2.boxAdminTitle, mx, my, partialTick, 0)
            drawWidgetAt(g, st2.boxAdminBody, mx, my, partialTick, 0)
            drawWidgetAt(g, st2.boxAdminMoney, mx, my, partialTick, 0)
          } else if (st2.tab === TAB_BULK && st2.isOp && !st2.picker) {
            drawWidgetAt(g, st2.boxBulkFrom, mx, my, partialTick, 0)
            drawWidgetAt(g, st2.boxBulkTitle, mx, my, partialTick, 0)
            drawWidgetAt(g, st2.boxBulkBody, mx, my, partialTick, 0)
            drawWidgetAt(g, st2.boxBulkMoney, mx, my, partialTick, 0)
            drawWidgetAt(g, st2.boxBulkNames, mx, my, partialTick, 0)
          }
        } catch (eBox) {
          try { console.error('[우편함] 입력칸 그리기 오류: ' + eBox) } catch (eLog3) {}
        }
      },

      mouseClicked(mx, my, button) {
       try {
        var st2 = st
        var L = layoutOf(this.width, this.height)
        if (button !== 0) return this.super$mouseClicked(mx, my, button)
        var vx = (mx - L.ox) / L.k
        var vy = (my - L.oy) / L.k
        // 입력칸은 위젯 목록에 없으므로(직접 그리기와 이중 표시 방지) 포커스를 수동 지정한다
        var boxes = [st2.boxTo, st2.boxTitle, st2.boxBody, st2.boxMoney]
        if (st2.tab === TAB.ADMIN) boxes = [st2.boxAdminFrom, st2.boxAdminTitle, st2.boxAdminBody, st2.boxAdminMoney]
        else if (st2.tab === TAB_BULK) boxes = [st2.boxBulkFrom, st2.boxBulkTitle, st2.boxBulkBody, st2.boxBulkMoney, st2.boxBulkNames]
        var b = null
        var i
        if (!st2.picker && (st2.tab === TAB.WRITE || ((st2.tab === TAB.ADMIN || st2.tab === TAB_BULK) && st2.isOp))) {
          for (i = 0; i < boxes.length; i++) {
            b = boxes[i]
            if (!b) continue
            try {
              if (b.visible !== false && b.isMouseOver(mx, my)) {
                try { this.setFocused(b) } catch (eFoc) {}
                try { b.mouseClicked(mx, my, button) } catch (eClk) {}
                return true
              }
            } catch (e0) {}
          }
        }
        var list = this.__clicks
        if (list) {
          for (i = list.length - 1; i >= 0; i--) {
            var a = list[i]
            if (!hit(vx, vy, a.x, a.y, a.w, a.h)) continue
            if (a.kind === 'side') { switchSideTab(a.id); return true }
            if (a.kind === 'tab') { switchTab(st2, a.tab); return true }
            if (a.kind === 'close') { playSfxSet('click'); closeScreen(); return true }
            if (a.kind === 'filter') {
              if (st2.filter !== a.id) {
                st2.filter = a.id
                st2.listScroll = 0
                ensureSelVisible(st2)
                playSfxSet('tab')
              }
              return true
            }
            if (a.kind === 'row') {
              st2.selId = String(a.id)
              var m = selMail(st2)
              if (m && !m.read) sendAct({ act: ACT.READ, mailId: m.id })
              playSfxSet('click')
              return true
            }
            if (a.kind === 'claim') {
              var mm = selMail(st2)
              if (mm && !mm.claimed) {
                playSfxSet('click')
                sendAct({ act: ACT.CLAIM, mailId: mm.id })
              } else {
                playSfxSet('error')
              }
              return true
            }
            if (a.kind === 'delete') {
              var md = selMail(st2)
              if (md) {
                var now = nowMs()
                var armed = (st2.delArmId === md.id) && (now - st2.delArmAt) < 3000
                if (armed) {
                  playSfxSet('remove')
                  sendAct({ act: ACT.DELETE, mailId: md.id, confirm: 1 })
                  st2.delArmId = ''
                } else {
                  st2.delArmId = md.id
                  st2.delArmAt = now
                  st2.msg = '한 번 더 누르면 이 편지가 삭제됩니다.'
                  st2.msgAt = now
                  st2.msgErr = true
                  playSfxSet('click')
                }
              }
              return true
            }
            if (a.kind === 'claimall') {
              var bulkN2 = claimableCount(st2)
              var pendingN2 = Math.floor(Number(st2.pending) || 0)
              if (bulkN2 > 0 || pendingN2 > 0) {
                playSfxSet('click')
                sendAct({ act: ACT.CLAIM_ALL })
              } else {
                st2.msg = '받을 첨부가 없습니다.'
                st2.msgAt = nowMs()
                st2.msgErr = true
                playSfxSet('error')
              }
              return true
            }
            if (a.kind === 'send') { doSend(st2); return true }
            if (a.kind === 'adminsend') { doAdminSend(st2); return true }
            if (a.kind === 'adminselall') { pickAllTargets(st2); playSfxSet('click'); return true }
            if (a.kind === 'adminselnone') { pickNoTargets(st2); playSfxSet('click'); return true }
            if (a.kind === 'admintarget') { togglePick(st2, a.ref); return true }
            if (a.kind === 'adminfrom') {
              var fromLabel = (a.label === 'admin') ? '관리자' : '서버'
              if (st2.boxAdminFrom) {
                try { st2.boxAdminFrom.setValue(fromLabel) } catch (eAF) {}
              }
              st2.adminFromText = fromLabel
              playSfxSet('click')
              return true
            }
            if (a.kind === 'bulksend') { doBulkSend(st2); return true }
            if (a.kind === 'bulkmode') {
              if (st2.bulkMode !== a.mode) {
                st2.bulkMode = a.mode
                clearBulkConfirm(st2)
                playSfxSet('tab')
              }
              return true
            }
            if (a.kind === 'bulkfrom') {
              var bFromLabel = (a.label === 'admin') ? '관리자' : '서버'
              if (st2.boxBulkFrom) {
                try { st2.boxBulkFrom.setValue(bFromLabel) } catch (eBF) {}
              }
              st2.bulkFromText = bFromLabel
              playSfxSet('click')
              return true
            }
            if (a.kind === 'bulktpl') { loadBulkTemplate(st2, a.id); return true }
            if (a.kind === 'bulktplsave') { doBulkTplSave(st2); return true }
            if (a.kind === 'bulktpldel') { doBulkTplDel(st2); return true }
            if (a.kind === 'countadj' || a.kind === 'countok' || a.kind === 'countcancel' || a.kind === 'countremove' || a.kind === 'countall') { countPickAction(st2, a.kind, a.amount); return true }
            if (a.kind === 'countblock') { return true }
            if (a.kind === 'pickopen') { openPicker(st2, true); return true }
            if (a.kind === 'pickclose') { openPicker(st2, false); return true }
            if (a.kind === 'pickblock') { return true }
            if (a.kind === 'wslot') { pickSelection(st2, a.slot); return true }
            if (a.kind === 'invslot') {
              pickSelection(st2, a.slot)
              return true
            }
            if (a.kind === 'person') {
              if (st2.boxTo) {
                try { st2.boxTo.setValue(String(a.name)) } catch (eP) {}
              }
              st2.toText = String(a.name)
              st2.toRef = String(a.ref || '')
              st2.toRefName = String(a.name)
              playSfxSet('click')
              return true
            }
            if (a.kind === 'moneyadd') {
              var cur = Mail.parseMoney(st2.boxMoney ? String(st2.boxMoney.getValue() || '') : st2.moneyText)
              if (cur < 0) cur = 0
              var next = cur + Math.floor(Number(a.amount) || 0)
              if (next < 0) next = 0
              if (next > CFG.MAX_MONEY) next = CFG.MAX_MONEY
              if (st2.boxMoney) {
                try { st2.boxMoney.setValue(String(next)) } catch (eM) {}
              }
              st2.moneyText = String(next)
              playSfxSet('click')
              return true
            }
            return true
          }
        }
        try { this.setFocused(null) } catch (eF) {}
        return this.super$mouseClicked(mx, my, button)
       } catch (eClick) {
        // 클릭 핸들러 예외는 그대로 게임 크래시가 된다 — 여기서 끊는다
        try { console.error('[우편함] 클릭 오류: ' + eClick) } catch (eLog) {}
        return true
       }
      },

      mouseScrolled(mx, my, sx, sy) {
       try {
        var st2 = st
        var L = layoutOf(this.width, this.height)
        var vx = (mx - L.ox) / L.k
        var vy = (my - L.oy) / L.k
        if (st2.picker) {
          // 개수 선택 창이 떠 있는 동안에는 뒤쪽 가방 스크롤이 움직이지 않게 막는다
          if (st2.countPick) return true
          var maxPick = Math.max(0, st2.inv.length - L.picker.cols * L.picker.rows)
          st2.pickScroll = clampInt(st2.pickScroll - (sy < 0 ? 1 : -1) * L.picker.cols, 0, maxPick)
          return true
        }
        if (st2.tab === TAB.INBOX) {
          if (!hit(vx, vy, L.list.x, L.list.y, L.list.w, L.list.h)) return false
          var maxScroll = Math.max(0, filteredMails(st2).length - L.rows)
          st2.listScroll = clampInt(st2.listScroll - (sy < 0 ? 1 : -1), 0, maxScroll)
          return true
        }
        if (st2.tab === TAB.WRITE) {
          if (hit(vx, vy, L.wPeople.x, L.wPeople.y, L.wPeople.w, L.wPeople.h)) {
            var maxP = Math.max(0, st2.people.length - L.wPeopleRows)
            st2.peopleScroll = clampInt(st2.peopleScroll - (sy < 0 ? 1 : -1), 0, maxP)
            return true
          }
        }
        if (st2.tab === TAB.ADMIN) {
          if (hit(vx, vy, L.aList.x, L.aList.y, L.aList.w, L.aList.h)) {
            var maxA = Math.max(0, st2.adminList.length - L.aListRows)
            st2.adminScroll = clampInt(st2.adminScroll - (sy < 0 ? 1 : -1), 0, maxA)
            return true
          }
        }
        if (st2.tab === TAB_BULK) {
          if (hit(vx, vy, L.bTplList.x, L.bTplList.y, L.bTplList.w, L.bTplList.h)) {
            var maxT = Math.max(0, st2.bulkTpls.length - L.bTplRows)
            st2.bulkTplScroll = clampInt(st2.bulkTplScroll - (sy < 0 ? 1 : -1), 0, maxT)
            return true
          }
        }
        return false
       } catch (eScroll) {
        try { console.error('[우편함] 스크롤 오류: ' + eScroll) } catch (eLog) {}
        return true
       }
      },

      keyPressed(keyCode, scanCode, modifiers) {
       try {
        var st2 = st
        if (keyCode === 256) {
          if (st2.picker) {
            if (st2.countPick) { st2.countPick = null; playSfxSet('click'); return true }
            openPicker(st2, false); return true
          }
          if (st2.delArmId) { st2.delArmId = ''; return true }
          playSfxSet('click')
          closeScreen()
          return true
        }
        if (keyCode === 258) {
          if (st2.isOp) {
            var nextTab = TAB.INBOX
            if (st2.tab === TAB.INBOX) nextTab = TAB.WRITE
            else if (st2.tab === TAB.WRITE) nextTab = TAB.ADMIN
            else if (st2.tab === TAB.ADMIN) nextTab = TAB_BULK
            switchTab(st2, nextTab)
          } else {
            switchTab(st2, st2.tab === TAB.INBOX ? TAB.WRITE : TAB.INBOX)
          }
          return true
        }
        return this.super$keyPressed(keyCode, scanCode, modifiers)
       } catch (eKey) {
        try { console.error('[우편함] 키 오류: ' + eKey) } catch (eLog) {}
        return true
       }
      },

      charTyped(ch, modifiers) {
        try { return this.super$charTyped(ch, modifiers) } catch (eChar) {
          try { console.error('[우편함] 문자 입력 오류: ' + eChar) } catch (eLog) {}
          return true
        }
      },

      removed() {
        // 다른 화면(사이드 탭 전환 포함)으로 바뀌면 늦게 온 상태 패킷으로 다시 열리지 않게 시각을 남긴다
        if (activeMail === this) activeMail = null
        lastClosedAt = nowMs()
      },

      isPauseScreen() { return false }
    }, Text.of('우편함'))

    try { scr.__mailState = st } catch (eS) {}
    try { scr.__mailSync = function () { syncBoxes(st, scr) } } catch (eS2) {}
    try { scr.__mailLayout = layoutOf } catch (eS3) {}
    return scr
  }

  // ══════════════════════════════════════════════════════════════
  // 10. 그리기 — 전체 (1600×900 설계 좌표)
  // ══════════════════════════════════════════════════════════════
  function drawAll(g, screen, st, L, mx, my, pt, clicks) {
    var font = screen.font

    drawGlowBackground(g)
    drawWindow(g)
    drawBrandPill(g, font)
    drawCloseBtn(g, font, mx, my, clicks)
    drawDock(g, font, mx, my, clicks)
    drawHeader(g, font, st)
    drawWallet(g, font, st)
    drawMainTabs(g, font, L, st, mx, my, clicks)
    drawTabChip(g, font, L, st)
    drawSubRow(g, font, L, st, mx, my, clicks)

    if (st.tab === TAB.INBOX) drawInbox(g, font, L, st, mx, my, clicks)
    else if (st.tab === TAB.WRITE) drawWrite(g, font, L, st, mx, my, clicks)
    else if (st.tab === TAB.ADMIN && st.isOp) drawAdmin(g, font, L, st, mx, my, clicks)
    else if (st.tab === TAB_BULK && st.isOp) drawBulk(g, font, L, st, mx, my, clicks)
    else drawInbox(g, font, L, st, mx, my, clicks)

    drawFooter(g, font, L, st, mx, my, clicks)

    if (st.picker) drawPicker(g, font, L, st, mx, my, clicks)
    // 개수 선택 창은 고르기 창 위(Z=1000)에 겹쳐 띄운다 — 담은 칸을 다시 눌러 고칠 때도 그린다
    if (st.countPick) drawCountPick(g, font, L, st, mx, my, clicks)

    // 개수 선택 모달이 떠 있으면 뒤쪽 아이템 툴팁은 띄우지 않는다 (호버 관통 방지)
    if (st.countPick) st.hoverTip = null
    if (st.hoverTip) drawTooltip(g, font, L, mx, my, st.hoverTip, pt)
  }

  // 하위 줄 — 받은함: 필터 칩 + [모두 받기 (N)] · 다른 탭: 한 줄 안내
  function drawSubRow(g, font, L, st, mx, my, clicks) {
    var i
    if (st.tab === TAB.INBOX) {
      var fRects = filterRects(font, L)
      for (i = 0; i < fRects.length; i++) {
        var fr = fRects[i]
        var fOn = (st.filter === fr.id)
        var fHov = hit(mx, my, fr.x, fr.y, fr.w, fr.h)
        drawChip(g, font, fr, fr.label, fOn, fHov, 11.5)
        clicks.push({ x: fr.x, y: fr.y, w: fr.w, h: fr.h, kind: 'filter', id: fr.id })
      }
      var ca = L.claimAll
      var bulkN = claimableCount(st)
      var pendingN = Math.floor(Number(st.pending) || 0)
      var canBulk = (bulkN > 0 || pendingN > 0)
      var bulkLabel = bulkN > 0 ? ('모두 받기 (' + bulkN + ')') : '모두 받기'
      drawBtn(g, font, ca, bulkLabel, canBulk ? 'pri' : 'off', canBulk, hit(mx, my, ca.x, ca.y, ca.w, ca.h), 13)
      clicks.push({ x: ca.x, y: ca.y, w: ca.w, h: ca.h, kind: 'claimall', enabled: canBulk ? 1 : 0 })
      return
    }
    var line = ''
    if (st.tab === TAB.WRITE) line = '받는 사람에게 편지·아이템·원을 보냅니다 · 발송하면 가방에서 빠집니다'
    else if (st.tab === TAB.ADMIN && st.isOp) line = '관리자(OP) 전용 · 서버 전체 또는 고른 사람에게 시스템 우편을 보냅니다'
    else if (st.tab === TAB_BULK && st.isOp) line = '공지·보상 단체 발송 · 템플릿 불러오기/저장 · 2단계 확인 후 발송'
    if (line) textFitL(g, font, line, CX0, SUB_Y + SUB_H / 2, 11.5, CX1 - CX0, MUTED, false, 0.78)
  }

  // 창 아래줄 — 결과 토스트 알약 · 안내 문구 · 키 안내
  function drawFooter(g, font, L, st, mx, my, clicks) {
    var now = nowMs()
    var toastOn = (st.toast && (now - st.toastAt) < 4500)
    if (toastOn) {
      var tw = twOf(font, st.toast, 12.5) + 44
      if (tw > 1552) tw = 1552
      if (tw < 140) tw = 140
      var tx0 = Math.round(GW / 2 - tw / 2)
      var ty0 = FOOT_Y - 13
      var th = 28
      var key = st.toastKind === 'ok' ? 'pillOk' : (st.toastKind === 'warn' ? 'pillWarn' : 'pillErr')
      box(g, key, tx0, ty0, tw, th, argb(235, 20, 22, 27), argb(90, 255, 255, 255))
      var tcol = st.toastKind === 'err' ? RED_SOFT : (st.toastKind === 'warn' ? WARN_TXT : DARK_TXT)
      textFitC(g, font, st.toast, tx0 + tw / 2, ty0 + th / 2, 12.5, tw - 28, tcol, false, 0.78)
      return
    }
    var msg = st.msg
    if (msg && (now - st.msgAt) < 6000) {
      textFitL(g, font, msg, 24, FOOT_CY, 12.5, 1552, st.msgErr ? RED : EMERALD_HI, false, 0.78)
      return
    }
    var parts
    if (st.tab === TAB.WRITE) {
      parts = ['닫기', 'TAB 탭 전환', '받는 사람을 고르고 제목·내용을 적은 뒤 [발송]', '발송하면 가방에서 빠집니다']
    } else if (st.tab === TAB.ADMIN && st.isOp) {
      parts = ['닫기', 'TAB 탭 전환', '전체 ' + (st.adminList ? st.adminList.length : 0) + '명 중 ' + pickCount(st) + '명 선택 · OP 전용']
    } else if (st.tab === TAB_BULK && st.isOp) {
      parts = ['닫기', 'TAB 탭 전환', '템플릿 ' + (st.bulkTpls ? st.bulkTpls.length : 0) + '개 · 대상 ' + bulkTargetCount(st) + '명 · OP 전용']
    } else {
      parts = ['닫기', 'TAB 탭 전환', '좌클릭 = 편지 선택', '[모두 받기]로 첨부 일괄 수령', '[수령하기]로 한 통씩 수령']
    }
    var kw = twOf(font, 'ESC', 10.5) + 20
    box(g, 'chipOff', 24, FOOT_Y - 11, kw, 22, argb(31, 255, 255, 255), argb(61, 255, 255, 255))
    textC(g, font, 'ESC', 24 + kw / 2, FOOT_Y - 0.5, 10.5, WHITE, false)
    var cur = 24 + kw + 10
    var i
    for (i = 0; i < parts.length; i++) {
      var t = String(parts[i])
      var dw0 = twOf(font, '·', 13)
      if (cur + dw0 + 6 > GW - 24) break
      textL(g, font, '·', cur, FOOT_Y - 1, 13, FAINT, false)
      cur += dw0 + 6
      var wT = textFitL(g, font, t, cur, FOOT_Y - 1, 12.5, GW - 24 - cur, MUTED, false, 0.80)
      cur += (wT || twOf(font, t, 12.5)) + 12
    }
  }

  // ══════════════════════════════════════════════════════════════
  // 11. 받은 우편함
  // ══════════════════════════════════════════════════════════════
  function drawInbox(g, font, L, st, mx, my, clicks) {
    var i

    // ── 왼쪽 목록 판 ────────────────────────────────────────────
    var list = L.list
    drawPanel(g, list)
    var allMails = st.mails || []
    var shown = filteredMails(st)
    var curLabel = '전체'
    for (i = 0; i < FILTERS.length; i++) if (FILTERS[i].id === st.filter) curLabel = FILTERS[i].label
    txIcon(g, 'envelope', list.x + 24, L.listHeadCy, 15, IC_GOLD, 1.0)
    textL(g, font, '받은 편지', list.x + 36, L.listHeadCy, 13.5, WHITE, false)
    var countText = shown.length + '통'
    if (st.filter !== 'all') countText = shown.length + '/' + allMails.length + '통'
    textR(g, font, countText, list.x + list.w - 16, L.listHeadCy, 11.5, MUTED, false)
    hairline(g, list.x + 14, L.listDivY, list.w - 28, 0.10)

    if (shown.length === 0) {
      txIcon(g, 'envelope', list.x + list.w / 2, list.y + list.h / 2 - 24, 40, IC_FAINT, 0.7)
      var emptyText = allMails.length === 0 ? '받은 편지가 없습니다' : '해당 우편이 없습니다'
      textC(g, font, emptyText, list.x + list.w / 2, list.y + list.h / 2 + 12, 12.5, MUTED, false)
      if (allMails.length > 0 && st.filter !== 'all') {
        textC(g, font, curLabel + ' 필터', list.x + list.w / 2, list.y + list.h / 2 + 30, 11.5, FAINT, false)
      }
    }

    var maxScroll = Math.max(0, shown.length - L.rows)
    if (st.listScroll > maxScroll) st.listScroll = maxScroll
    if (st.listScroll < 0) st.listScroll = 0
    var rx = L.listRowX
    var rw = L.listRowW
    for (i = 0; i < L.rows; i++) {
      var idx = i + st.listScroll
      if (idx >= shown.length) break
      var m = shown[idx]
      var ry = L.listTop + i * (L.rowH + L.rowGap)
      var selected = (m.id === st.selId)
      var hov = hit(mx, my, rx, ry, rw, L.rowH)
      box(g, selected ? 'rowSel' : (hov ? 'rowHov' : 'rowNormal'), rx, ry, rw, L.rowH,
        argb(200, 17, 19, 24), selected ? argb(160, 110, 231, 183) : argb(28, 255, 255, 255))
      if (!m.read) glowDot(g, rx + 16, ry + 17, 6, 110, 231, 183, 1, 0.35)
      var hasAtt = hasAttachOf(m)
      var iconColW = hasAtt ? 24 : 0
      var rightEdge = rx + rw - 10 - iconColW
      var tx = rx + 28
      var ago = Mail.fmtAgo(m.sentAt, st.now)
      var timeW = twOf(font, ago, 10.5)
      textR(g, font, ago, rightEdge, ry + 17, 10.5, FAINT, false)
      textFitL(g, font, m.fromName, tx, ry + 17, 12.5, Math.max(24, rightEdge - timeW - 10 - tx),
        m.read ? MUTED : WHITE, false, 0.78)
      textFitL(g, font, m.title, tx, ry + 36, 12, rightEdge - tx, m.read ? FAINT : SOFT, false, 0.78)
      if (hasAtt) {
        if (m.claimed) txIcon(g, 'checkCircle', rx + rw - 18, ry + 26, 15, IC_EMERALD, 1.0)
        else txIcon(g, 'gift', rx + rw - 18, ry + 26, 15, IC_GOLD, 1.0)
      }
      clicks.push({ x: rx, y: ry, w: rw, h: L.rowH, kind: 'row', id: m.id })
    }

    // 스크롤 손잡이
    if (shown.length > L.rows) {
      var sb = L.listScroll
      drawScroll(g, sb.x, sb.y, sb.w, sb.h, st.listScroll, maxScroll, L.rows, shown.length)
    }

    // ── 오른쪽 편지 상세 ─────────────────────────────────────────
    var d = L.detail
    drawPanel(g, d)
    var m2 = selMail(st)
    if (!m2) {
      txIcon(g, 'envelope', d.x + d.w / 2, d.y + d.h / 2 - 30, 48, IC_FAINT, 0.7)
      textC(g, font, '편지를 고르면 여기에 보입니다', d.x + d.w / 2, d.y + d.h / 2 + 12, 13.5, MUTED, false)
      return
    }
    var dx0 = L.lx
    var dx1 = L.dx1
    var lw = L.lw

    // 보낸 사람 · 날짜
    textL(g, font, '보낸 사람', dx0, 282, 11, FAINT, false)
    textFitL(g, font, m2.fromName, dx0 + 68, 282, 15, L.dStamp.x - 16 - (dx0 + 68), WHITE, false, 0.78)
    textL(g, font, Mail.fmtDate(m2.sentAt), dx0, 306, 11.5, MUTED, false)

    // 우표 칸
    box(g, 'glassSoft', L.dStamp.x, L.dStamp.y, L.dStamp.w, L.dStamp.h, argb(200, 17, 19, 24), argb(40, 255, 255, 255))
    txIcon(g, 'stamp', L.dStamp.x + 32, L.dStamp.y + 25, 24, IC_GOLD, 1.0)
    textC(g, font, '우표', L.dStamp.x + 32, L.dStamp.y + 51, 9.5, MUTED, false)

    // 제목
    textFitL(g, font, m2.title, dx0, L.dTitleCy, 19, lw, WHITE, false, 0.70)
    hairline(g, dx0, L.dDivY, lw, 0.12)

    // 본문
    if (m2.body) {
      var lines = wrapLines(font, m2.body, lw, 12.5, L.dBodyLines)
      var maxLines = Math.min(lines.length, L.dBodyLines)
      for (i = 0; i < maxLines; i++) {
        textL(g, font, String(lines[i]), dx0, L.dBodyTop + i * L.dBodyLineH, 12.5, SOFT, false)
      }
    } else {
      textL(g, font, '(내용 없음)', dx0, L.dBodyTop, 12.5, FAINT, false)
    }

    // 첨부 라벨 + 상태 칩
    textL(g, font, '첨부', dx0, L.dAttachCy, 11.5, FAINT, false)
    var stChip = L.dStatus
    if (m2.claimed && hasAttachOf(m2)) {
      box(g, 'chipTint', stChip.x, stChip.y, stChip.w, stChip.h, argb(210, 16, 44, 36), argb(148, 52, 211, 153))
      txIcon(g, 'checkCircle', stChip.x + 17, stChip.y + 12, 13, IC_EMERALD, 1.0)
      textL(g, font, '수령 완료', stChip.x + 29, stChip.y + 12, 11, EMERALD_HI, false)
    } else if (!m2.claimed && hasAttachOf(m2)) {
      box(g, 'chipWarn', stChip.x, stChip.y, stChip.w, stChip.h, argb(210, 52, 44, 22), argb(148, 240, 200, 120))
      txIcon(g, 'gift', stChip.x + 17, stChip.y + 12, 13, IC_GOLD, 1.0)
      textL(g, font, '수령 대기', stChip.x + 29, stChip.y + 12, 11, GOLD_HI, false)
    }

    // 첨부 4칸
    for (i = 0; i < 4; i++) {
      var s = L.dSlots[i]
      var it = m2.items[i]
      var slotHov = hit(mx, my, s.x, s.y, s.w, s.h)
      box(g, (it && slotHov) ? 'slotSel' : 'slot', s.x, s.y, s.w, s.h,
        argb(200, 17, 19, 24), it ? argb(90, 240, 200, 120) : argb(26, 255, 255, 255))
      if (it) {
        drawItemAt(g, it, s.x + s.w / 2, s.y + s.h / 2, 2.0)
        if (it.count > 1) drawCount(g, font, it.count, s.x + s.w - 4, s.y + s.h - 13, 1.25)
        if (slotHov) st.hoverTip = tooltipFor(it, 0)
      }
    }
    // 첨부 요약
    var summary = ''
    if (m2.items.length > 0) {
      summary = displayName(m2.items[0]) + (m2.items.length > 1 ? ' 외 ' + (m2.items.length - 1) + '종' : '')
    }
    if (summary) textFitL(g, font, summary, L.dSummaryX, L.dSummaryCy, 12.5, dx1 - L.dSummaryX, MUTED, false, 0.78)

    // 동봉 금액
    var mny = L.dMoney
    if (m2.money > 0) {
      var mText = Mail.fmtMoney(m2.money) + '원'
      var mw = Math.max(120, Math.min(dx1 - mny.x, twOf(font, mText, 13) + 42))
      var mKey = m2.claimed ? 'chipOff' : 'chipWarn'
      box(g, mKey, mny.x, mny.y, mw, mny.h, argb(200, 20, 22, 27), argb(60, 240, 200, 120))
      txFull(g, 'money', mny.x + 13, mny.y + 5, 18, 18, 1, 1, 1, 1)
      textFitL(g, font, mText, mny.x + 29, mny.y + 14, 13, mw - 36, m2.claimed ? MUTED : GOLD_HI, false, 0.78)
    } else {
      textL(g, font, '동봉된 금액 없음', mny.x + 2, mny.y + 14, 11.5, FAINT, false)
    }

    // 단추 — 수령 / 삭제
    var canClaim = !m2.claimed && hasAttachOf(m2)
    var claimLabel = m2.claimed ? '수령 완료' : '수령하기'
    drawBtn(g, font, L.dClaim, claimLabel, canClaim ? 'pri' : 'off', canClaim,
      canClaim && hit(mx, my, L.dClaim.x, L.dClaim.y, L.dClaim.w, L.dClaim.h), 15)
    if (canClaim) clicks.push({ x: L.dClaim.x, y: L.dClaim.y, w: L.dClaim.w, h: L.dClaim.h, kind: 'claim' })
    var armed = (st.delArmId === m2.id)
    drawBtn(g, font, L.dDelete, armed ? '정말?' : '삭제', 'red', true,
      hit(mx, my, L.dDelete.x, L.dDelete.y, L.dDelete.w, L.dDelete.h), 14)
    clicks.push({ x: L.dDelete.x, y: L.dDelete.y, w: L.dDelete.w, h: L.dDelete.h, kind: 'delete' })

    // 안내 문구 (단추 왼쪽)
    var hint = ''
    if (canClaim) hint = '첨부를 받으면 가방으로 들어옵니다'
    else if (m2.claimed && hasAttachOf(m2)) hint = '수령 완료된 우편입니다'
    else if (!hasAttachOf(m2)) hint = '첨부가 없는 편지입니다'
    if (hint) textFitL(g, font, hint, dx0, L.dHintCy, 11.5, L.dClaim.x - 16 - dx0, FAINT, false, 0.78)

    hairline(g, dx0, L.dDiv2Y, lw, 0.06)
  }

  // 툴팁 줄 — chosenCount > 0 이면 '수량 N개'를 그 값으로 (담아 둔 개수)
  function tooltipFor(it, chosenCount) {
    if (!it) return null
    var key = String(it.id || '') + '\u0001' + String(it.comps || '') + '\u0001' +
      String(it.grade || '') + '\u0001' + (it.enh || 0)
    var base = tipCache[key]
    if (!base) {
      base = []
      var st = null
      try { st = stackFor(it) } catch (eSt) { st = null }
      var name = displayName(it)
      var gid = String(it.grade || '')
      base.push({ text: name, color: gid ? (Mail.gradeColorHi(gid) | 0) : WHITE })
      var gname = Mail.gradeName(it.grade)
      if (gname || it.enh > 0) {
        var gtxt = (gname || '') + (it.enh > 0 ? ((gname ? ' · ' : '') + '강화 +' + it.enh) : '')
        var bonus = enhBonusText(it.id, it.enh)
        if (bonus) gtxt += ' (' + bonus + ')'
        base.push({ text: gtxt, color: gid ? (Mail.gradeColor(gid) | 0) : MUTED })
      }
      appendRealTipLines(base, realTipLines(st), Mail.enchantLines(it.comps || ''), name)
      appendDurabilityLine(base, it, st)
      if (Object.keys(tipCache).length > 300) tipCache = {}
      tipCache[key] = base
    }
    var lines = base.slice()
    var cnt = Math.floor(Number(chosenCount) || 0)
    if (!(cnt > 0)) cnt = Math.floor(Number(it.count) || 0)
    if (cnt > 1) lines.push({ text: '수량 ' + cnt + '개', color: MUTED })
    return { lines: lines }
  }

  // ══════════════════════════════════════════════════════════════
  // 12. 우편 쓰기
  // ══════════════════════════════════════════════════════════════
  function boxValueOf(b, fallback) {
    var v = ''
    try { v = b ? String(b.getValue() || '') : String(fallback === undefined || fallback === null ? '' : fallback) } catch (e) { v = '' }
    return v
  }
  function drawWrite(g, font, L, st, mx, my, clicks) {
    var i

    // ── 받는 사람 ─────────────────────────────────────────────
    var rp = L.wRecipPanel
    drawPanel(g, rp)
    txIcon(g, 'user', rp.x + 24, 276, 15, IC_WHITE, 1.0)
    textL(g, font, '받는 사람', rp.x + 36, 276, 14, WHITE, false)
    drawField(g, L.wToBox, boxFocused(st.boxTo))
    if (!boxValueOf(st.boxTo, st.toText).length) textL(g, font, '닉네임 또는 아이디', L.wToBox.x + 10, L.wToBox.y + 16, 11, FAINT, false)
    hairline(g, rp.x + 16, 338, rp.w - 32, 0.10)
    txIcon(g, 'users', rp.x + 24, 357, 14, IC_MUTED, 1.0)
    textL(g, font, '아는 사람', rp.x + 36, 357, 12, MUTED, false)

    for (i = 0; i < L.wPeopleRows; i++) {
      var idx = i + st.peopleScroll
      if (idx >= st.people.length) break
      var p = st.people[idx]
      var ry = L.wPeopleTop + i * L.wPeopleRowH
      var rx = L.wPeople.x
      var rw = L.wPeople.w
      var hov = hit(mx, my, rx, ry, rw, L.wPeopleRowH - 1)
      if (hov) box(g, 'rowHov', rx, ry, rw, L.wPeopleRowH - 2, argb(200, 22, 23, 27), argb(40, 255, 255, 255))
      if (p.online) glowDot(g, rx + 13, ry + 14, 6, 110, 231, 183, 1, 0.28)
      else plainDot(g, rx + 13, ry + 14, 6, 150, 159, 174, 0.65)
      textFitL(g, font, p.label || p.name, rx + 26, ry + 14, 11.5, rw - 36, p.online ? WHITE : MUTED, false, 0.78)
      clicks.push({ x: rx, y: ry, w: rw, h: L.wPeopleRowH - 1, kind: 'person', name: p.label || p.name, ref: p.ref })
    }
    if (st.people.length === 0) {
      textL(g, font, '함께 접속한 사람이 없습니다', rp.x + 16, L.wPeopleTop + 14, 11.5, FAINT, false)
    }
    var maxP = Math.max(0, st.people.length - L.wPeopleRows)
    if (maxP > 0) drawScroll(g, L.wPeople.x + L.wPeople.w + 4, L.wPeople.y, 4, L.wPeople.h - 2, st.peopleScroll, maxP, L.wPeopleRows, st.people.length)

    // ── 편지지 (제목·내용·미리보기) ──────────────────────────────
    var lt = L.wLetter
    drawPanel(g, lt)
    textL(g, font, '제목', lt.x + 20, 276, 11.5, FAINT, false)
    drawField(g, L.wTitleBox, boxFocused(st.boxTitle))
    if (!boxValueOf(st.boxTitle, st.titleText).length) textL(g, font, '제목 (최대 40자)', L.wTitleBox.x + 10, L.wTitleBox.y + 16, 11, FAINT, false)
    textL(g, font, '내용', lt.x + 20, 336, 11.5, FAINT, false)
    drawField(g, L.wBodyBox, boxFocused(st.boxBody))
    if (!boxValueOf(st.boxBody, st.bodyText).length) textL(g, font, '내용 (최대 300자)', L.wBodyBox.x + 10, L.wBodyBox.y + 16, 11, FAINT, false)
    hairline(g, lt.x + 20, 396, lt.w - 40, 0.10)
    textL(g, font, '편지지 미리보기', lt.x + 20, 414, 11.5, FAINT, false)

    var pv = L.wPreview
    box(g, 'glassSoft', pv.x, pv.y, pv.w, pv.h, argb(190, 17, 19, 24), argb(30, 255, 255, 255))
    var textVal = boxValueOf(st.boxBody, st.bodyText)
    if (textVal) {
      var lines = wrapLines(font, textVal, pv.w - 28, 12, 18)
      var maxLines = Math.min(lines.length, 18)
      for (i = 0; i < maxLines; i++) {
        textL(g, font, String(lines[i]), pv.x + 14, pv.y + 24 + i * 16, 12, SOFT, false)
      }
    } else {
      textL(g, font, '여기에 쓴 내용이 편지지로 보입니다.', pv.x + 14, pv.y + 26, 12, FAINT, false)
      textL(g, font, '받는 사람을 고르고 제목을 적어 보세요.', pv.x + 14, pv.y + 42, 12, FAINT, false)
    }
    textFitL(g, font, '보낸 편지는 받은 우편함에서 확인할 수 있습니다', lt.x + 20, 794, 11, lt.w - 40 - 30, FAINT, false, 0.78)
    txIcon(g, 'seal', lt.x + lt.w - 30, 794, 20, IC_GOLD, 0.85)

    // ── 첨부 · 송금 · 발송 ────────────────────────────────────
    drawPanel(g, L.wAttachPanel)
    drawAttachPanel(g, font, L, st, mx, my, clicks, '첨부', '송금액', '발송하면 가방에서 빠집니다')

    var send = L.wSend
    drawBtn(g, font, send, '발송', 'pri', true, hit(mx, my, send.x, send.y, send.w, send.h), 15)
    clicks.push({ x: send.x, y: send.y, w: send.w, h: send.h, kind: 'send' })
  }

  // 첨부 4칸 + 가방에서 고르기 + 금액칸 + 안내 (쓰기·관리 발송 공용)
  function drawAttachPanel(g, font, L, st, mx, my, clicks, headWord, moneyWord, noteLine) {
    var i
    var ap = L.wAttachPanel
    var isAdmin = (st.tab === TAB.ADMIN)
    var head
    if (isAdmin) head = '선물 ' + headWord + ' ' + st.adminAttach.length + '/' + CFG.MAX_ATTACH
    else head = headWord + ' ' + st.attach.length + '/' + CFG.MAX_ATTACH
    txIcon(g, isAdmin ? 'gift' : 'package', ap.x + 24, 276, 15, IC_WHITE, 1.0)
    textFitL(g, font, head, ap.x + 36, 276, 13.5, ap.w - 52, WHITE, false, 0.78)

    var recs = isAdmin ? attachRecordsFor(st, st.adminAttach) : attachRecords(st)
    var counts = attachCounts(st)
    for (i = 0; i < 4; i++) {
      var s = L.wSlots[i]
      var it = recs[i]
      var hov = hit(mx, my, s.x, s.y, s.w, s.h)
      box(g, (it && hov) ? 'slotSel' : 'slot', s.x, s.y, s.w, s.h,
        argb(200, 17, 19, 24), it ? argb(160, 110, 231, 183) : argb(26, 255, 255, 255))
      if (it) {
        // 담아 둔 개수 — 가방 칸 전체 수(it.count)가 아니다
        var putCount = chosenCountOf(counts, it.slot)
        if (putCount < 1) putCount = 1
        drawItemAt(g, it, s.x + s.w / 2, s.y + s.h / 2, 2.0)
        drawCount(g, font, putCount > 0 ? putCount : it.count, s.x + s.w - 4, s.y + s.h - 13, 1.25)
        if (hov) st.hoverTip = tooltipFor(it, putCount)
        clicks.push({ x: s.x, y: s.y, w: s.w, h: s.h, kind: 'wslot', slot: it.slot })
      }
    }
    var pk = L.wPick
    drawBtn(g, font, pk, '가방에서 고르기', 'ghost', true, hit(mx, my, pk.x, pk.y, pk.w, pk.h), 12.5)
    clicks.push({ x: pk.x, y: pk.y, w: pk.w, h: pk.h, kind: 'pickopen' })

    hairline(g, ap.x + 20, 492, ap.w - 40, 0.10)
    textL(g, font, moneyWord, ap.x + 20, 512, 11.5, FAINT, false)
    drawField(g, L.wMoneyBox, boxFocused(isAdmin ? st.boxAdminMoney : st.boxMoney))
    txFull(g, 'money', L.wMoneyBox.x + L.wMoneyBox.w - 20, L.wMoneyBox.y + 7, 18, 18, 1, 1, 1, 1)
    if (isAdmin) {
      textFitL(g, font, '가방 차감 없음(복제)', ap.x + 20, L.aNoteCy1, 11.5, ap.w - 40, FAINT, false, 0.78)
      textFitL(g, font, '계좌 차감 없음(서버)', ap.x + 20, L.aNoteCy2, 11.5, ap.w - 40, FAINT, false, 0.78)
    } else {
      var rawFeeMoney = boxValueOf(st.boxMoney, st.moneyText)
      var curAmt = Mail.parseMoney(rawFeeMoney)
      if (!(curAmt > 0)) curAmt = 0
      var curTransferFee = Mail.transferFeeOf(curAmt)
      var curTotalFee = Mail.mailFeeOf(curAmt)
      var curTotal = curAmt + curTotalFee
      var notEnough = (st.balance >= 0 && st.balance < curTotal)
      textFitL(g, font, '기본 우편비 ' + Mail.fmtMoney(Mail.postageFeeOf()) + '원', ap.x + 20, L.wFeeCy, 11.5, ap.w - 40, MUTED, false, 0.78)
      textFitL(g, font, '송금 수수료 ' + Mail.fmtMoney(curTransferFee) + '원', ap.x + 20, L.wFeeCy2, 11.5, ap.w - 40, MUTED, false, 0.78)
      textFitL(g, font, '총 차감액 ' + Mail.fmtMoney(curTotal) + '원', ap.x + 20, L.wTotalCy, 13, ap.w - 40, notEnough ? RED : GOLD_HI, false, 0.78)
      if (noteLine) textFitL(g, font, noteLine, ap.x + 20, L.wNoteCy, 11, ap.w - 40, FAINT, false, 0.78)
    }
  }

  // ══════════════════════════════════════════════════════════════
  // 12-b. 관리 발송 (OP 전용) — 서버 전체 선물 / 고른 사람 선물
  // ══════════════════════════════════════════════════════════════
  function drawAdmin(g, font, L, st, mx, my, clicks) {
    var i

    // ── 받는 대상 ─────────────────────────────────────────────
    var rp = L.wRecipPanel
    drawPanel(g, rp)
    txIcon(g, 'users', rp.x + 24, 276, 15, IC_WHITE, 1.0)
    textL(g, font, '받는 대상', rp.x + 36, 276, 14, WHITE, false)
    textFitL(g, font, pickSummary(st), rp.x + 16, 300, 12.5, rp.w - 32, EMERALD_HI, false, 0.78)
    var offN = Math.max(0, st.adminCount - st.adminOnline)
    textFitL(g, font, '온라인 ' + st.adminOnline + ' · 오프라인 ' + offN, rp.x + 16, 322, 11.5, rp.w - 32, MUTED, false, 0.78)
    hairline(g, rp.x + 16, 338, rp.w - 32, 0.10)

    // ── 전체 선택 / 선택 해제 ─────────────────────────────────
    var allOn = (st.adminList.length > 0 && pickCount(st) >= st.adminList.length)
    drawChipStyled(g, font, L.aSelAll, '전체 선택', allOn, hit(mx, my, L.aSelAll.x, L.aSelAll.y, L.aSelAll.w, L.aSelAll.h), 11.5, 'tint')
    clicks.push({ x: L.aSelAll.x, y: L.aSelAll.y, w: L.aSelAll.w, h: L.aSelAll.h, kind: 'adminselall' })
    var noneOn = (pickCount(st) === 0)
    drawChipStyled(g, font, L.aSelNone, '선택 해제', noneOn, hit(mx, my, L.aSelNone.x, L.aSelNone.y, L.aSelNone.w, L.aSelNone.h), 11.5, 'tint')
    clicks.push({ x: L.aSelNone.x, y: L.aSelNone.y, w: L.aSelNone.w, h: L.aSelNone.h, kind: 'adminselnone' })

    var maxA = Math.max(0, st.adminList.length - L.aListRows)
    if (st.adminScroll > maxA) st.adminScroll = maxA
    if (st.adminScroll < 0) st.adminScroll = 0
    var arx = L.aList.x
    var arw = L.aList.w
    var ahh = L.aListRowH - 1
    for (i = 0; i < L.aListRows; i++) {
      var idx = i + st.adminScroll
      if (idx >= st.adminList.length) break
      var tg = st.adminList[idx]
      var ry = L.aListTop + i * L.aListRowH
      var picked = isPicked(st, tg.ref)
      var rowHov = hit(mx, my, arx, ry, arw, ahh)
      if (picked) box(g, 'rowSel', arx, ry, arw, ahh, argb(205, 16, 34, 30), argb(150, 110, 231, 183))
      else if (rowHov) box(g, 'rowHov', arx, ry, arw, ahh, argb(200, 22, 23, 27), argb(40, 255, 255, 255))
      // 체크 상자
      var cbx = arx + 8
      var cby = ry + 5
      if (picked) {
        box(g, 'chipOn', cbx, cby, 16, 16, argb(240, 52, 211, 153), argb(140, 110, 231, 183))
        txIcon(g, 'check', cbx + 8, cby + 8, 11, IC_DARK, 1.0)
      } else {
        box(g, 'chipOff', cbx, cby, 16, 16, argb(200, 17, 19, 24), argb(40, 255, 255, 255))
      }
      textFitL(g, font, tg.label || tg.name, arx + 32, ry + 14, 11.5, arw - 32 - 26, picked ? WHITE : MUTED, false, 0.78)
      // 접속 중 표시
      if (tg.online) glowDot(g, arx + arw - 14, ry + 14, 6, 110, 231, 183, 1, 0.26)
      else plainDot(g, arx + arw - 14, ry + 14, 6, 150, 159, 174, 0.55)
      clicks.push({ x: arx, y: ry, w: arw, h: ahh, kind: 'admintarget', ref: String(tg.ref) })
    }
    if (st.adminList.length === 0) {
      textL(g, font, '대상이 없습니다', arx + 8, L.aListTop + 14, 11.5, FAINT, false)
    }
    if (st.adminList.length > L.aListRows) {
      drawScroll(g, arx + arw + 4, L.aList.y, 4, L.aList.h - 2, st.adminScroll, maxA, L.aListRows, st.adminList.length)
    }

    // ── 편지지 (보낸 사람 · 제목 · 내용 · 미리보기) ──────────────
    var lt = L.wLetter
    drawPanel(g, lt)
    textL(g, font, '보낸 사람', lt.x + 20, 276, 11.5, FAINT, false)
    drawField(g, L.aFromBox, boxFocused(st.boxAdminFrom))
    var curFrom = Mail.trimStr(Mail.oneLine(boxValueOf(st.boxAdminFrom, st.adminFromText))) || '서버'
    drawChip(g, font, L.aFromServer, '서버', curFrom === '서버', hit(mx, my, L.aFromServer.x, L.aFromServer.y, L.aFromServer.w, L.aFromServer.h), 11.5)
    clicks.push({ x: L.aFromServer.x, y: L.aFromServer.y, w: L.aFromServer.w, h: L.aFromServer.h, kind: 'adminfrom', label: 'server' })
    drawChip(g, font, L.aFromAdmin, '관리자', curFrom === '관리자', hit(mx, my, L.aFromAdmin.x, L.aFromAdmin.y, L.aFromAdmin.w, L.aFromAdmin.h), 11.5)
    clicks.push({ x: L.aFromAdmin.x, y: L.aFromAdmin.y, w: L.aFromAdmin.w, h: L.aFromAdmin.h, kind: 'adminfrom', label: 'admin' })
    textL(g, font, '제목', lt.x + 20, 380, 11.5, FAINT, false)
    drawField(g, L.aTitleBox, boxFocused(st.boxAdminTitle))
    if (!boxValueOf(st.boxAdminTitle, st.adminTitleText).length) textL(g, font, '제목 (최대 40자)', L.aTitleBox.x + 10, L.aTitleBox.y + 16, 11, FAINT, false)
    textL(g, font, '내용', lt.x + 20, 440, 11.5, FAINT, false)
    drawField(g, L.aBodyBox, boxFocused(st.boxAdminBody))
    if (!boxValueOf(st.boxAdminBody, st.adminBodyText).length) textL(g, font, '내용 (최대 300자)', L.aBodyBox.x + 10, L.aBodyBox.y + 16, 11, FAINT, false)
    hairline(g, lt.x + 20, 500, lt.w - 40, 0.10)
    textL(g, font, '편지지 미리보기', lt.x + 20, 518, 11.5, FAINT, false)

    var pv = L.aPreview
    box(g, 'glassSoft', pv.x, pv.y, pv.w, pv.h, argb(190, 17, 19, 24), argb(30, 255, 255, 255))
    var bodyVal = boxValueOf(st.boxAdminBody, st.adminBodyText)
    if (bodyVal) {
      var lines = wrapLines(font, bodyVal, pv.w - 28, 12, 12)
      var maxLines = Math.min(lines.length, 12)
      for (i = 0; i < maxLines; i++) {
        textL(g, font, String(lines[i]), pv.x + 14, pv.y + 24 + i * 16, 12, SOFT, false)
      }
    } else {
      textL(g, font, '전체 선물 편지입니다.', pv.x + 14, pv.y + 26, 12, FAINT, false)
      textL(g, font, '가방·계좌 차감 없음', pv.x + 14, pv.y + 42, 12, FAINT, false)
    }
    textFitL(g, font, '관리자(OP) 전용 · 받는 대상에게 시스템 우편으로 발송됩니다', lt.x + 20, 794, 11, lt.w - 40 - 30, FAINT, false, 0.78)
    txIcon(g, 'seal', lt.x + lt.w - 30, 794, 20, IC_GOLD, 0.85)

    // ── 선물 첨부 · 동봉 금액 · 전체 발송 ─────────────────────────
    drawPanel(g, L.wAttachPanel)
    drawAttachPanel(g, font, L, st, mx, my, clicks, '첨부', '동봉 금액', '')

    var send = L.aSend
    var canSend = (pickCount(st) > 0)
    drawBtn(g, font, send, pickLabel(st), canSend ? 'pri' : 'off', canSend,
      canSend && hit(mx, my, send.x, send.y, send.w, send.h), 15)
    if (canSend) clicks.push({ x: send.x, y: send.y, w: send.w, h: send.h, kind: 'adminsend' })
  }

  // ══════════════════════════════════════════════════════════════
  // 12-c. (OP) 공지·보상 단체 발송 · 템플릿
  //   왼쪽: 템플릿(기본 프리셋 3종 + OP 저장) · 가운데: 편지지 · 오른쪽: 대상·금액·확인 발송
  // ══════════════════════════════════════════════════════════════
  function drawBulk(g, font, L, st, mx, my, clicks) {
    var i
    var v = bulkLiveValues(st)
    // 확인 토큰은 입력이 바뀌거나 60초가 지나면 무효 (서버도 같은 내용일 때만 받는다)
    if (st.bulkConfirm) {
      if (!st.bulkConfirmFp || st.bulkConfirmFp !== v.fp || (nowMs() - st.bulkConfirmAt) > 60000) {
        st.bulkConfirm = ''
        st.bulkSummary = ''
        st.bulkConfirmFp = ''
      }
    }
    var armed = !!st.bulkConfirm && st.bulkConfirmFp === v.fp

    // ── 템플릿 목록 ──────────────────────────────────────────────
    var tp = L.bTplPanel
    drawPanel(g, tp)
    txIcon(g, 'listChecks', tp.x + 24, 276, 15, IC_WHITE, 1.0)
    textL(g, font, '템플릿', tp.x + 36, 276, 14, WHITE, false)
    textR(g, font, st.bulkTpls.length + '개', tp.x + tp.w - 16, 276, 11.5, MUTED, false)
    textL(g, font, '골라서 불러오기', tp.x + 16, 298, 11, FAINT, false)
    hairline(g, tp.x + 14, 312, tp.w - 28, 0.10)

    var tpls = st.bulkTpls || []
    var maxT = Math.max(0, tpls.length - L.bTplRows)
    if (st.bulkTplScroll > maxT) st.bulkTplScroll = maxT
    if (st.bulkTplScroll < 0) st.bulkTplScroll = 0
    var trx = L.bTplList.x
    var trw = L.bTplList.w
    var thh = L.bTplRowH - 2
    for (i = 0; i < L.bTplRows; i++) {
      var tidx = i + st.bulkTplScroll
      if (tidx >= tpls.length) break
      var tt = tpls[tidx]
      var ry = L.bTplTop + i * L.bTplRowH
      var on = (tt.id === st.bulkTplSel)
      var hov = hit(mx, my, trx, ry, trw, thh)
      if (on) box(g, 'cardSel', trx, ry, trw, thh, argb(205, 16, 34, 30), argb(150, 110, 231, 183))
      else if (hov) box(g, 'rowHov', trx, ry, trw, thh, argb(200, 22, 23, 27), argb(40, 255, 255, 255))
      if (tt.preset) glowDot(g, trx + 15, ry + 14, 6, 240, 200, 120, 1, 0.25)
      else glowDot(g, trx + 15, ry + 14, 6, 110, 231, 183, 1, 0.25)
      textFitL(g, font, tt.name, trx + 27, ry + 14, 11.5, trw - 27 - 48, on ? WHITE : MUTED, false, 0.78)
      textR(g, font, tt.preset ? '기본' : '내 것', trx + trw - 10, ry + 14, 10.5, tt.preset ? GOLD : EMERALD_HI, false)
      clicks.push({ x: trx, y: ry, w: trw, h: thh, kind: 'bulktpl', id: String(tt.id) })
    }
    if (tpls.length === 0) {
      textL(g, font, '템플릿이 없습니다', trx + 8, L.bTplTop + 16, 11.5, FAINT, false)
      textL(g, font, 'OP 화면을 새로 열어 주세요', trx + 8, L.bTplTop + 34, 11.5, FAINT, false)
    }
    if (tpls.length > L.bTplRows) {
      drawScroll(g, trx + trw + 4, L.bTplList.y, 4, L.bTplList.h - 2, st.bulkTplScroll, maxT, L.bTplRows, tpls.length)
    }

    // 템플릿 저장 / 삭제
    var selTpl = bulkFindTpl(st, st.bulkTplSel)
    var canDelTpl = !!(selTpl && !selTpl.preset)
    drawBtn(g, font, L.bTplSave, '템플릿 저장', 'ghost', true, hit(mx, my, L.bTplSave.x, L.bTplSave.y, L.bTplSave.w, L.bTplSave.h), 11.5)
    clicks.push({ x: L.bTplSave.x, y: L.bTplSave.y, w: L.bTplSave.w, h: L.bTplSave.h, kind: 'bulktplsave' })
    drawBtn(g, font, L.bTplDel, '삭제', canDelTpl ? 'red' : 'off', canDelTpl,
      canDelTpl && hit(mx, my, L.bTplDel.x, L.bTplDel.y, L.bTplDel.w, L.bTplDel.h), 11.5)
    clicks.push({ x: L.bTplDel.x, y: L.bTplDel.y, w: L.bTplDel.w, h: L.bTplDel.h, kind: 'bulktpldel' })

    // ── 편지지 (보낸 사람 · 제목 · 내용 · 미리보기) ──────────────
    var lt = L.bLetter
    drawPanel(g, lt)
    textL(g, font, '보낸 사람', lt.x + 20, 276, 11.5, FAINT, false)
    drawField(g, L.bFromBox, boxFocused(st.boxBulkFrom))
    var curFrom = Mail.trimStr(Mail.oneLine(v.from)) || '서버'
    drawChip(g, font, L.bFromServer, '서버', curFrom === '서버', hit(mx, my, L.bFromServer.x, L.bFromServer.y, L.bFromServer.w, L.bFromServer.h), 11.5)
    clicks.push({ x: L.bFromServer.x, y: L.bFromServer.y, w: L.bFromServer.w, h: L.bFromServer.h, kind: 'bulkfrom', label: 'server' })
    drawChip(g, font, L.bFromAdmin, '관리자', curFrom === '관리자', hit(mx, my, L.bFromAdmin.x, L.bFromAdmin.y, L.bFromAdmin.w, L.bFromAdmin.h), 11.5)
    clicks.push({ x: L.bFromAdmin.x, y: L.bFromAdmin.y, w: L.bFromAdmin.w, h: L.bFromAdmin.h, kind: 'bulkfrom', label: 'admin' })
    textL(g, font, '제목', lt.x + 20, 380, 11.5, FAINT, false)
    drawField(g, L.bTitleBox, boxFocused(st.boxBulkTitle))
    if (!String(v.title || '').length) textL(g, font, '제목 (최대 40자)', L.bTitleBox.x + 10, L.bTitleBox.y + 16, 11, FAINT, false)
    textL(g, font, '내용', lt.x + 20, 440, 11.5, FAINT, false)
    drawField(g, L.bBodyBox, boxFocused(st.boxBulkBody))
    if (!String(v.body || '').length) textL(g, font, '내용 (최대 300자)', L.bBodyBox.x + 10, L.bBodyBox.y + 16, 11, FAINT, false)
    hairline(g, lt.x + 20, 500, lt.w - 40, 0.10)
    textL(g, font, '편지지 미리보기', lt.x + 20, 518, 11.5, FAINT, false)

    var pv = L.bPreview
    box(g, 'glassSoft', pv.x, pv.y, pv.w, pv.h, argb(190, 17, 19, 24), argb(30, 255, 255, 255))
    if (v.title) textFitL(g, font, v.title, pv.x + 16, pv.y + 22, 13.5, pv.w - 32, WHITE, false, 0.78)
    else textFitL(g, font, '제목을 적어 주세요', pv.x + 16, pv.y + 22, 13.5, pv.w - 32, FAINT, false, 0.78)
    hairline(g, pv.x + 16, pv.y + 36, pv.w - 32, 0.08)
    if (v.body) {
      var lines = wrapLines(font, v.body, pv.w - 32, 12, 16)
      var maxLines = Math.min(lines.length, 16)
      for (i = 0; i < maxLines; i++) {
        textL(g, font, String(lines[i]), pv.x + 16, pv.y + 52 + i * 15, 12, SOFT, false)
      }
    } else if (v.title) {
      textL(g, font, '내용을 적어 주세요', pv.x + 16, pv.y + 52, 12, FAINT, false)
    }

    // ── 발송 대상 · 금액 · 확인 발송 ────────────────────────────
    var sp = L.bSide
    drawPanel(g, sp)
    txIcon(g, 'megaphone', sp.x + 24, 276, 15, IC_GOLD, 1.0)
    textL(g, font, '발송 대상', sp.x + 36, 276, 14, WHITE, false)
    var modeRects = [L.bModeAll, L.bModeOnline, L.bModeNames]
    for (i = 0; i < BULK_MODES.length; i++) {
      var mr = modeRects[i]
      var mOn = (v.mode === BULK_MODES[i].id)
      drawChipStyled(g, font, mr, BULK_MODES[i].label, mOn, hit(mx, my, mr.x, mr.y, mr.w, mr.h), 11.5, 'solid')
      clicks.push({ x: mr.x, y: mr.y, w: mr.w, h: mr.h, kind: 'bulkmode', mode: BULK_MODES[i].id })
    }
    drawField(g, L.bNamesBox, boxFocused(st.boxBulkNames))
    if (!String(v.names || '').length) textL(g, font, '닉네임1, 닉네임2', L.bNamesBox.x + 10, L.bNamesBox.y + 16, 11, FAINT, false)
    hairline(g, sp.x + 16, 462, sp.w - 32, 0.10)
    textL(g, font, '대상 ' + v.count + '명', sp.x + 16, L.bCountCy, 13.5, WHITE, false)
    textL(g, font, '1인당 금액 (원)', sp.x + 16, L.bMoneyLabelCy, 11.5, FAINT, false)
    drawField(g, L.bMoneyBox, boxFocused(st.boxBulkMoney))
    txFull(g, 'money', L.bMoneyBox.x + L.bMoneyBox.w - 20, L.bMoneyBox.y + 7, 18, 18, 1, 1, 1, 1)
    var overEach = (v.money > CFG.ADMIN_MAX_MONEY_EACH)
    var overTotal = (v.money > 0 && v.count > 0 && v.money * v.count > CFG.ADMIN_MAX_MONEY_TOTAL)
    var totCol = overTotal ? RED : GOLD_HI
    textFitL(g, font, '총 ' + Mail.fmtMoney(v.total) + '원', sp.x + 16, L.bTotalCy, 15, sp.w - 32, totCol, false, 0.78)
    textFitL(g, font, '가방·계좌 차감 없음', sp.x + 16, L.bNoteCy, 11.5, sp.w - 32, FAINT, false, 0.78)
    if (overEach) textFitL(g, font, '1인당 상한 초과', sp.x + 16, L.bStatusCy, 11.5, sp.w - 32, RED, false, 0.78)
    else if (overTotal) textFitL(g, font, '총 상한 초과', sp.x + 16, L.bStatusCy, 11.5, sp.w - 32, RED, false, 0.78)
    else if (armed) textFitL(g, font, '확인 대기 · 다시 누르면 발송', sp.x + 16, L.bStatusCy, 11.5, sp.w - 32, GOLD_HI, false, 0.78)
    else if (v.count <= 0) textFitL(g, font, '대상 없음', sp.x + 16, L.bStatusCy, 11.5, sp.w - 32, FAINT, false, 0.78)
    else textFitL(g, font, '2단계 확인 후 발송', sp.x + 16, L.bStatusCy, 11.5, sp.w - 32, FAINT, false, 0.78)

    var send = L.bSend
    var canSend = (v.count > 0 && !overEach && !overTotal)
    var sendLabel = armed ? ('확인 발송 (' + v.count + '명)') : '발송 확인'
    drawBtn(g, font, send, sendLabel, !canSend ? 'off' : (armed ? 'pri' : 'gold'), canSend,
      canSend && hit(mx, my, send.x, send.y, send.w, send.h), 15)
    clicks.push({ x: send.x, y: send.y, w: send.w, h: send.h, kind: 'bulksend', enabled: canSend ? 1 : 0 })
  }

  // ══════════════════════════════════════════════════════════════
  // 13. 가방에서 첨부 고르기 (모달 · Z=400)
  // ══════════════════════════════════════════════════════════════
  function drawPicker(g, font, L, st, mx, my, clicks) {
    var P = L.picker
    var layer = beginTopLayer(g, 400)
    try {
      fillRect(g, L.cover.x, L.cover.y, L.cover.w, L.cover.h, argb(170, 4, 5, 7))
      box(g, 'win9', P.x, P.y, P.w, P.h, argb(236, 14, 15, 18), argb(51, 255, 255, 255))
      // 모달 빈 곳 클릭이 아래 화면 버튼으로 새지 않게 먼저 막는다 (칸 클릭이 뒤에 쌓여 우선)
      clicks.push({ x: P.x, y: P.y, w: P.w, h: P.h, kind: 'pickblock' })
      txIcon(g, 'backpack', P.x + 24, P.y + 28, 18, IC_EMERALD, 1.0)
      textL(g, font, '가방에서 첨부 고르기', P.x + 40, P.y + 28, 14, WHITE, false)
      var adminPick = (st.tab === TAB.ADMIN)
      var pickList = attachList(st)
      textR(g, font, pickList.length + ' / ' + CFG.MAX_ATTACH, P.close.x - 12, P.y + 28, 12, MUTED, false)
      var hovClose = hit(mx, my, P.close.x, P.close.y, P.close.w, P.close.h)
      box(g, hovClose ? 'glassSoft' : 'closeC', P.close.x, P.close.y, P.close.w, P.close.h, argb(184, 14, 16, 20), argb(87, 255, 255, 255))
      txIcon(g, 'x', P.close.x + 16, P.close.y + 16, 13, hovClose ? IC_WHITE : IC_MUTED, 1.0)
      clicks.push({ x: P.close.x, y: P.close.y, w: P.close.w, h: P.close.h, kind: 'pickclose' })

      // 그리드 바탕 — 창 안쪽에 딱 맞는 홈 판 (9열×4행 = 인벤토리 크기)
      box(g, 'glassSoft', P.gridX - 8, P.gridY - 8, P.gridW + 16, P.gridH + 16, argb(150, 17, 19, 24), argb(30, 255, 255, 255))

      if (!st.inv) st.inv = []
      var maxScroll = Math.max(0, st.inv.length - P.cols * P.rows)
      st.pickScroll = clampInt(st.pickScroll, 0, maxScroll)
      // 개수 선택 창이 떠 있는 동안에는 뒤쪽 가방 칸 호버/툴팁이 관통하지 않게 막는다
      var countOpen = !!st.countPick
      var counts = attachCounts(st)
      var i
      for (i = 0; i < P.cols * P.rows; i++) {
        var idx = i + st.pickScroll
        var cx = P.gridX + (i % P.cols) * P.cell
        var cy = P.gridY + Math.floor(i / P.cols) * P.cell
        var r = { x: cx + 3, y: cy + 3, w: P.cell - 6, h: P.cell - 6 }
        var it = (idx < st.inv.length) ? st.inv[idx] : null
        if (!it || !it.id) {
          // 빈 칸 — 옅은 유리 테두리만
          if (!txNine(g, 'ringSel', r.x, r.y, r.w, r.h, 1, 1, 1, 0.06)) fillRect(g, r.x, r.y, r.w, r.h, argb(18, 255, 255, 255))
          continue
        }
        var chosen = false
        for (var q = 0; q < pickList.length; q++) {
          if (pickList[q] === it.slot) { chosen = true; break }
        }
        var hov = !countOpen && hit(mx, my, r.x, r.y, r.w, r.h)
        box(g, chosen || hov ? 'slotSel' : 'slot', r.x, r.y, r.w, r.h,
          argb(200, 17, 19, 24), chosen ? argb(200, 110, 231, 183) : argb(30, 255, 255, 255))
        drawItemAt(g, it, r.x + r.w / 2, r.y + r.h / 2, 2.0)
        var putN = chosenCountOf(counts, it.slot)
        var showCount = chosen ? (putN > 0 ? putN : it.count) : it.count
        if (showCount > 1 || chosen) drawCount(g, font, showCount, r.x + r.w - 4, r.y + r.h - 13, 1.25)
        if (hov) st.hoverTip = tooltipFor(it, chosen ? putN : 0)
        clicks.push({ x: r.x, y: r.y, w: r.w, h: r.h, kind: 'invslot', slot: it.slot })
      }
      if (st.inv.length === 0) {
        textC(g, font, '가방이 비어 있습니다', P.x + P.w / 2, P.gridY + Math.floor(P.gridH / 2), 12.5, MUTED, false)
      }
      // 스크롤 손잡이 — 그리드 오른쪽 여백
      if (maxScroll > 0) {
        drawScroll(g, P.gridX + P.gridW + 8, P.gridY, 4, P.gridH, st.pickScroll, maxScroll, P.cols * P.rows, st.inv.length)
      }
      var pickHint = adminPick ? '아이템을 누르면 개수를 정해 선물에 담깁니다 (가방 차감 없음)' : '아이템을 누르면 개수를 정해 첨부에 담깁니다'
      if (maxScroll > 0) {
        var pageNow = Math.floor(st.pickScroll / P.cols) + 1
        var pageAll = Math.floor(maxScroll / P.cols) + 1
        pickHint += ' · 휠로 넘기기 ' + pageNow + '/' + pageAll
      }
      textFitL(g, font, pickHint, P.x + 18, P.y + P.h - 22, 11, P.w - 36, FAINT, false, 0.78)
    } finally {
      endTopLayer(g, layer)
    }
  }

  // 개수 고르기 창 (Z=1000) — 아이템을 누른 뒤 개수를 정한다 (새로 고르면 1개로 시작)
  function drawCountPick(g, font, L, st, mx, my, clicks) {
    var cp = st.countPick
    if (!cp) return
    var R = L.cp
    var w = R.w
    var h = R.h
    var x = R.x
    var y = R.y
    var layer = beginTopLayer(g, 1000)
    try {
      fillRect(g, L.cover.x, L.cover.y, L.cover.w, L.cover.h, argb(110, 4, 5, 7))
      clicks.push({ x: L.cover.x, y: L.cover.y, w: L.cover.w, h: L.cover.h, kind: 'countblock' })
      box(g, 'win9', x, y, w, h, argb(238, 14, 15, 18), argb(51, 255, 255, 255))
      textFitC(g, font, cp.name || '아이템', x + w / 2, y + 30, 15, w - 44, WHITE, false, 0.78)
      textC(g, font, cp.cur + ' / ' + cp.max + '개', x + w / 2, y + 62, 16, GOLD_HI, false)
      var btns = [
        { label: '-10', kind: 'countadj', amount: -10 }, { label: '-1', kind: 'countadj', amount: -1 },
        { label: '+1', kind: 'countadj', amount: 1 }, { label: '+10', kind: 'countadj', amount: 10 },
        { label: '최대', kind: 'countall', amount: 0 }
      ]
      var bw = 64
      var bgap = 6
      var bx = x + Math.floor((w - (bw * 5 + bgap * 4)) / 2)
      for (var i = 0; i < btns.length; i++) {
        var r = { x: bx + i * (bw + bgap), y: y + 86, w: bw, h: 32 }
        var onAll = (i === 4) && cp.cur >= cp.max
        drawChipStyled(g, font, r, btns[i].label, onAll, hit(mx, my, r.x, r.y, r.w, r.h), 11.5, 'solid')
        clicks.push({ x: r.x, y: r.y, w: r.w, h: r.h, kind: btns[i].kind, amount: btns[i].amount })
      }
      var okR = { x: x + w - 18 - 100, y: y + h - 58, w: 100, h: 34 }
      drawBtn(g, font, okR, '확인', 'pri', true, hit(mx, my, okR.x, okR.y, okR.w, okR.h), 12.5)
      clicks.push({ x: okR.x, y: okR.y, w: okR.w, h: okR.h, kind: 'countok' })
      var caR = { x: okR.x - 8 - 100, y: y + h - 58, w: 100, h: 34 }
      drawBtn(g, font, caR, '취소', 'ghost', true, hit(mx, my, caR.x, caR.y, caR.w, caR.h), 12.5)
      clicks.push({ x: caR.x, y: caR.y, w: caR.w, h: caR.h, kind: 'countcancel' })
      if (cp.wasChosen) {
        var rmR = { x: x + 18, y: y + h - 58, w: 100, h: 34 }
        drawBtn(g, font, rmR, '빼기', 'red', true, hit(mx, my, rmR.x, rmR.y, rmR.w, rmR.h), 12.5)
        clicks.push({ x: rmR.x, y: rmR.y, w: rmR.w, h: rmR.h, kind: 'countremove' })
      }
    } finally {
      endTopLayer(g, layer)
    }
  }

  // ══════════════════════════════════════════════════════════════
  // 14. 툴팁 (Z=1500 · 다크 글래스)
  // ══════════════════════════════════════════════════════════════
  function drawTooltip(g, font, L, mx, my, tip, pt) {
    if (!g || !font || !tip) return
    var lines = tip.lines
    if (!lines || lines.length === 0) return
    if (!isFinite(mx)) mx = 0
    if (!isFinite(my)) my = 0
    var i
    var em = 11.5
    var maxW = 0
    var ch = 0
    for (i = 0; i < lines.length; i++) {
      if (!lines[i]) continue
      var w = twOf(font, lines[i].text, em)
      if (lines[i].bar !== undefined && w < 120) w = 120
      if (w > maxW) maxW = w
      if (lines[i].spacer) ch += 7
      else { ch += 15; if (lines[i].bar !== undefined) ch += 8 }
    }
    var boxW = Math.min(maxW + 24, GW - 8)
    var boxH = ch + 10
    if (boxH > GH - 4) boxH = GH - 4
    var tx = mx + 14
    var ty = my - 8
    if (tx + boxW > GW - 4) tx = mx - boxW - 14
    if (ty + boxH > GH - 4) ty = GH - 4 - boxH
    if (tx < 4) tx = 4
    if (ty < 4) ty = 4
    var layer = beginTopLayer(g, 1500)
    try {
      box(g, 'panel', tx, ty, boxW, boxH, argb(240, 13, 15, 19), argb(56, 255, 255, 255))
      var cy = ty + 12
      for (i = 0; i < lines.length; i++) {
        if (!lines[i]) continue
        if (lines[i].spacer) { cy += 7; continue }
        textFitL(g, font, String(lines[i].text || ''), tx + 12, cy, em, boxW - 24, (lines[i].color | 0), false, 0.80)
        if (lines[i].bar !== undefined) {
          var bw2 = boxW - 24
          fillRect(g, tx + 12, cy + 7, bw2, 3, C.track)
          fillRect(g, tx + 12, cy + 7, Math.max(1, Math.round(bw2 * lines[i].bar)), 3, durColorOf(lines[i].bar))
        }
        cy += 15
        if (lines[i].bar !== undefined) cy += 8
      }
    } catch (e) {} finally {
      endTopLayer(g, layer)
    }
  }

  // ══════════════════════════════════════════════════════════════
  function openMail(st) {
    var scr = openMailScreen(st)
    try { mc.setScreen(scr) } catch (e) {}
    activeMail = scr
    playSfxSet('open')
  }

  NetworkEvents.dataReceived(CH.STATE, event => safe('state', () => {
    var d = event.data
    var kind = dataStr(d, 'kind')
    if (activeMail && mc.screen === activeMail) {
      var st = activeMail.__mailState
      if (!st) return
      var before = st.mailCount
      var prevMsg = st.msg
      applyState(st, d)
      if (kind === 'admin' && st.isOp) {
        // '/우편함 관리' — 관리 발송 탭으로 연다
        st.tab = TAB.ADMIN
        st.picker = false
      }
      if (!st.isOp && (st.tab === TAB.ADMIN || st.tab === TAB_BULK)) st.tab = TAB.INBOX
      // 수령 결과에 맞는 효과음 (성공/실패) — 일괄 수령 응답은 결과 플래그로 고른다
      if (st.claimJust) {
        st.claimJust = false
        if (st.claimOk) playSfxSet('receive')
        else playSfxSet('error')
      } else if (st.msg && st.msg !== prevMsg) {
        if (st.msg.indexOf('받았습니다') >= 0) playSfxSet('receive')
        else if (st.msg.indexOf('부족') >= 0 || st.msg.indexOf('못') >= 0 || st.msg.indexOf('없') >= 0) playSfxSet('error')
      }
      if (st.adminOk) {
        st.adminOk = false
        st.adminIdem = ''
        st.adminConfirm = ''
        // 전체 발송 성공 — 보낸 사람 표기는 남기고 나머지 입력을 비운다 (관리 탭 유지)
        st.adminAttach = []
        st.adminAttachCounts = {}
        st.countPick = null
        st.adminMoneyText = '0'
        st.adminTitleText = ''
        st.adminBodyText = ''
        if (st.boxAdminTitle) { try { st.boxAdminTitle.setValue('') } catch (eAT) {} }
        if (st.boxAdminBody) { try { st.boxAdminBody.setValue('') } catch (eAB) {} }
        if (st.boxAdminMoney) { try { st.boxAdminMoney.setValue('0') } catch (eAM) {} }
        st.picker = false
        playSfxSet('send')
      }
      if (st.bulkOk) {
        st.bulkOk = false
        st.bulkIdem = ''
        st.bulkConfirm = ''
        st.bulkSummary = ''
        st.bulkConfirmFp = ''
        st.bulkPendingFp = ''
        st.bulkDelArm = ''
        // 단체 발송 성공 — 보낸 사람·대상 방식은 남기고 제목·내용·금액을 비운다
        st.bulkTitleText = ''
        st.bulkBodyText = ''
        st.bulkMoneyText = '0'
        if (st.boxBulkTitle) { try { st.boxBulkTitle.setValue('') } catch (eBT) {} }
        if (st.boxBulkBody) { try { st.boxBulkBody.setValue('') } catch (eBB) {} }
        if (st.boxBulkMoney) { try { st.boxBulkMoney.setValue('0') } catch (eBM) {} }
        st.picker = false
        playSfxSet('send')
      }
      if (st.sentOk) {
        st.sentOk = false
        st.sendReqId = ''
        st.toRef = ''
        st.toRefName = ''
        // 보낸 편지는 받은함에서 확인하도록
        st.attach = []
        st.attachCounts = {}
        st.countPick = null
        st.moneyText = '0'
        st.titleText = ''
        st.bodyText = ''
        if (st.boxTitle) { try { st.boxTitle.setValue('') } catch (eT) {} }
        if (st.boxBody) { try { st.boxBody.setValue('') } catch (eB) {} }
        if (st.boxMoney) { try { st.boxMoney.setValue('0') } catch (eM) {} }
        st.tab = TAB.INBOX
        st.picker = false
        st.selId = st.mails.length > 0 ? st.mails[0].id : ''   // 목록은 최신순
        playSfxSet('send')
      }
      if (st.mailCount > before && before > 0) playSfxSet('newmail')
      if (activeMail.__mailSync) { try { activeMail.__mailSync() } catch (eSync) {} }
      return
    }
    if (kind === 'end') return
    // 방금 ESC로 닫았으면 늦게 도착한 상태 패킷으로 다시 열지 않는다
    if ((nowMs() - lastClosedAt) < 900) return
    var st2 = newState()
    applyState(st2, d)
    st2.openedAt = nowMs()
    st2.sentOk = false
    st2.adminOk = false
    st2.bulkOk = false
    if (kind === 'admin' && st2.isOp) st2.tab = TAB.ADMIN
    openMail(st2)
  }))

  NetworkEvents.dataReceived(CH.NEWS, event => safe('news', () => {
    playSfxSet('newmail')
  }))

  // 화면을 열어 둔 동안 가방·우편이 바뀌면 주기적으로 새로 받는다 (4초)
  var refreshCounter = 0
  ClientEvents.tick(event => {
    refreshCounter++
    if (refreshCounter % 80 !== 0) return
    if (!activeMail || mc.screen !== activeMail) return
    var st = null
    try { st = activeMail.__mailState } catch (e) { st = null }
    if (!st) return
    sendAct({ act: ACT.REFRESH })
  })

  // QA·다른 화면에서 배치를 확인할 수 있게 열어 둔다
  Mail.cli.layoutOf = layoutOf
  Mail.cli.openScreen = openMail
  Mail.cli.state = function () { return activeMail ? activeMail.__mailState : null }
  Mail.cli.newState = newState
  Mail.cli.applyState = applyState
  Mail.cli.version = Mail.VERSION
  // 관리 발송 대상 선택 도구 (QA·다른 화면에서 확인)
  Mail.cli.pickCount = pickCount
  Mail.cli.isPicked = isPicked
  Mail.cli.togglePick = togglePick
  Mail.cli.pickAll = pickAllTargets
  Mail.cli.pickNone = pickNoTargets
  Mail.cli.pickSummary = pickSummary
  Mail.cli.pickLabel = pickLabel
  Mail.cli.personLabel = personLabel
  Mail.cli.clicks = function () { return (activeMail && activeMail.__clicks) ? activeMail.__clicks : [] }
  Mail.cli.design = { w: GW, h: GH, winX: WIN_X, winY: WIN_Y, winW: WIN_W, winH: WIN_H }
  Mail.cli.texDef = TEXDEF
  Mail.cli.iconIdx = ICON_IDX
  // 받은함 필터 · 일괄 수령 도우미 (QA·다른 화면에서 확인)
  Mail.cli.filters = FILTERS
  Mail.cli.matchesFilter = matchesFilter
  Mail.cli.filteredMails = filteredMails
  Mail.cli.filterRects = filterRects
  Mail.cli.claimableCount = claimableCount
  Mail.cli.hasAttachOf = hasAttachOf
  Mail.cli.isSystemMail = isSystemMail
  // (OP) 단체 발송 · 템플릿 도우미
  Mail.cli.TAB_BULK = TAB_BULK
  Mail.cli.bulkModes = BULK_MODES
  Mail.cli.splitBulkNames = splitBulkNames
  Mail.cli.bulkTargetCount = bulkTargetCount
  Mail.cli.bulkLiveValues = bulkLiveValues
  Mail.cli.decodeBulkTemplates = decodeBulkTemplates

  console.info('[우편함] 클라이언트 v1 준비 완료 — 13번 모노 다크 글래스 (1600×900 · 텍스처 mail_glass)')
})()
