// kubejs/client_scripts/RpgShop_Client_v1.js
// 🏪 모험 상점 RS-A «모노 다크 글래스» — 클라이언트 UI v3 (2027-01-01)
//   필요: startup_scripts/RpgShop_Shared_v1.js · server_scripts/RpgShop_Server_v1.js
//
// ── 무엇을 하나 ────────────────────────────────────────────────────
//   상인 NPC 3명을 하나로 합친 **통합 모험 상점**(무기 5 · 방어구 68 · 잡화 12 = 85종) —
//   2027-01-01 형락님 확정 시안 RS-A(모노 다크 글래스). 생활 상점(Shop_Client_v21)과 완전히 분리.
//
//   · 논리 1600×900 캔버스 (ESC-A·PF-C·SKL-C 와 같은 캔버스 · 화면에 맞춰 k 배율 · 가운데 정렬)
//     창 (70,62) 1460×804 · 왼쪽 다크 독 56×56×8탭(모험상점 활성) · 상단 브랜드 필 · 닫기 ✕
//   · 헤더: 상점 아이콘 + '모험 상점' + 통합 요약(무기 5 · 방어구 68 · 잡화 12 · 총 85종) + 지갑 잔액 판
//   · 상단 직업별 메인 탭 5개 : 전사 21 · 도적 22 · 궁수 21 · 법사 21 · 잡화 12 (건수 표시 · 에메랄드 알약)
//   · 서브 필터 : 직업 탭 → 전체 / 무기 / 방어구 + 부위(전체·투구·갑옷·바지·신발)
//                 잡화 탭 → 전체 / 포션 / 초기화권 + 수량 ×1 / ×5 / ×10
//     Lv.1 공용 4종(초보 모험가)은 모든 직업 탭의 방어구 맨 위에 노출 (Lv.1 · Lv.5 · Lv.10 · Lv.15 · Lv.20 줄)
//   · 왼쪽 상품 그리드 : 직업 탭 = 등급 띠 카드(부위 태그·이름·방어력/공격력·가격), 잡화 탭 = 포션/초기화권 섹션
//   · 우측 상세 패널 : 등급 광택 전시대(등급 테두리·글로우) · 레벨/등급 칩 · 이름 · 태그
//     · 방어력 / 세트 합계 / 2세트 · 4세트 보너스(2027-01-01) · [장착 중 비교](EquipCompare 재사용: equipCompareBlock)
//     · 설명 · 가격 · 구매 후 잔액(부족 시 빨강) · [구매하기 · N원] (부족 시 빨간 [잔액 부족] 잠금)
//     · 잡화 : 효과·쿨타임·설명 · 수량 ×1/×5/×10 · 합계 · 구매 후 잔액 · [N개 구매 · N원]
//     · 2027-01-02 개선 38번 — 잡화 12종(포션 8 · 초기화권 4) 우측 상세에 「효과 설명 카드」
//       (generalEffectCard: 효과 제목 · 쿨타임 · 사용처 · 조건 · 지속/회복량 · 설명, 실제 서버 수치 기준 · 카테고리 강조색)
//       + 왼쪽 잡화 그리드 카드 2줄 체계(효과 강조색 + 쿨타임/사용처 힌트).
//   · 하단 : ESC 키캡 + 조작 안내 (서버 sync 결과가 오면 그 메시지로 바뀐다)
//   · 텍스처 assets/kubejs/textures/gui/shop_rsa/ — 모든 blit 은 rawBlit 하나를 거친다
//     (RenderSystem.enableBlend / defaultBlendFunc / setShaderColor(1,1,1,1) → 틴트 → g.blit → finally 복원)
//   · 열기 : 모험/보스 월드 사이드 독 「모험상점」 탭 → rpgshop:req → 서버 rpgshop:open
//   · 구매 : rpgshop:buy { id, qty } → 서버 rpgshop:sync 로 잔액·결과 갱신 · 닫기 ESC/E/✕
//
//   Rhino 규칙: var 만 · 화살표/템플릿 금지 · 블록 안 var 금지 · global 새 키 대입 없음.
(function () {
  'use strict'

  var TAG = '[모험상점UI] '
  var CORE = (typeof global !== 'undefined' && global) ? global.RpgShop : null
  if (!CORE) {
    console.error(TAG + 'kubejs/startup_scripts/RpgShop_Shared_v1.js 가 없습니다. 파일을 넣고 게임을 \"재시작\"하세요.')
    return
  }
  var CH = CORE.CH

  var McMinecraft = null
  var mc = null
  try { McMinecraft = Java.loadClass('net.minecraft.client.Minecraft'); mc = McMinecraft.getInstance() } catch (e0) { mc = null }
  if (!mc) { console.error(TAG + 'Minecraft 인스턴스를 얻지 못했습니다.'); return }
  var McScreen = null
  try { McScreen = Java.loadClass('net.minecraft.client.gui.screens.Screen') } catch (e1) { McScreen = null }
  if (!McScreen) { console.error(TAG + 'Screen 클래스를 읽지 못했습니다.'); return }
  var RenderSysCls = null
  try { RenderSysCls = Java.loadClass('com.mojang.blaze3d.systems.RenderSystem') } catch (eRs) { RenderSysCls = null }
  var McSoundEvents = null
  try { McSoundEvents = Java.loadClass('net.minecraft.sounds.SoundEvents') } catch (e2) { McSoundEvents = null }
  var McSimpleSound = null
  try { McSimpleSound = Java.loadClass('net.minecraft.client.resources.sounds.SimpleSoundInstance') } catch (e3) { McSimpleSound = null }

  var errOnce = {}
  function logOnce(key, err) {
    if (errOnce[key]) return
    errOnce[key] = true
    try { console.error(TAG + key + ' 오류: ' + err) } catch (e) {}
  }

  // ══════════════════════════════════════════════════════════════
  // 1. 색 · 치수 — 확정 시안 RS-A (1600×900 논리)
  // ══════════════════════════════════════════════════════════════
  function argb(a, r, g, b) {
    return (((a & 0xFF) << 24) | ((r & 0xFF) << 16) | ((g & 0xFF) << 8) | (b & 0xFF)) | 0
  }
  function clamp(v, lo, hi) {
    if (!(v >= lo)) return lo
    if (v > hi) return hi
    return v
  }
  // 글자 알파를 어두운 유리 배경(~11,12,15)에 미리 합성한 불투명 색으로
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
  var FAINT = T(146, 155, 170, 1)
  var EMERALD = T(52, 211, 153, 1)
  var EMERALD_HI = T(110, 231, 183, 1)
  var GOLD = T(240, 200, 120, 1)
  var GOLD_HI = T(255, 228, 165, 1)
  var RED = T(255, 122, 112, 1)
  var RED_SOFT = T(255, 190, 184, 1)
  var DARK_TXT = T(7, 34, 26, 1)
  var MINT_DEEP = T(9, 58, 44, 1)
  var RAR_RGB = {
    common: [203, 212, 224], uncommon: [110, 231, 183], rare: [124, 183, 255], epic: [216, 166, 255]
  }
  var RAR_COL = {
    common: T(203, 212, 224, 1), uncommon: T(110, 231, 183, 1),
    rare: T(124, 183, 255, 1), epic: T(216, 166, 255, 1)
  }
  function rarRgb(rar) {
    var v = RAR_RGB[String(rar || 'common')]
    return v || RAR_RGB.common
  }
  function rarCol(rar) {
    var c = RAR_COL[String(rar || 'common')]
    return c === undefined ? RAR_COL.common : c
  }

  // 캔버스 · 창 좌표 (render_a.py 그대로)
  var GW = 1600
  var GH = 900
  var WIN_X = 70
  var WIN_Y = 62
  var WIN_W = 1460
  var WIN_H = 804
  var WIN_X1 = 1530
  var WIN_Y1 = 866
  var DOCK_X = 84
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
  var WALLET_X = 1238
  var WALLET_Y = 92
  var WALLET_W = 268
  var WALLET_H = 48
  var JTAB_X0 = 168
  var JTAB_Y0 = 154
  var JTAB_H = 44
  var JTAB_W = 108
  var JTAB_GAP = 8
  var SUB_X0 = 168
  var SUB_Y = 212
  var SUB_H = 30
  var SUB_RIGHT = 1506
  var GRID_TOP = 252
  var GRID_BOT = 838
  // 2027-01-01 페이지네이션 — 한 페이지 6줄(카드 높이 91 · 줄 간격 8 = 252~838 꽉 참) · 6줄 넘으면 페이지 넘김
  var GRID_ROWS_PER_PAGE = 6
  var GRID_GAPY = 8
  var PAGE_Y = 843
  var PAGE_H = 20
  var JOB_GX = 222
  var JOB_CW = 204
  var JOB_GAPX = 12
  var JOB_MED_X = 168
  var GEN_GX = 168
  var GEN_CW = 212
  var GEN_CH = 168
  var GEN_GAPX = 12
  var GEN_GAPY = 10
  var DP_X = 1090
  var DP_Y = 252
  var DP_W = 416
  var DP_H = 586
  var DP_X1 = 1506
  var DP_Y1 = 838
  var DX0 = 1106
  var DX1 = 1490
  var DW = 384
  var BUY_Y = DP_Y1 - 64
  var BUY_H = 46
  var PRICE_DIV_Y = DP_Y1 - 138
  var FOOT_Y = 880

  // ══════════════════════════════════════════════════════════════
  // 2. 텍스처 — assets/kubejs/textures/gui/shop_rsa/
  // ══════════════════════════════════════════════════════════════
  var SH = 'textures/gui/shop_rsa/'
  var TEXDEF = {
    backdrop: { path: SH + 'backdrop.png', size: [800, 450] },
    glow: { path: SH + 'glow.png', size: [128, 128] },
    icons: { path: SH + 'icons.png', size: [2560, 128] },
    money: { path: 'textures/gui/money_won.png', size: [32, 32] },
    win9: { path: SH + 'win9.png', size: [136, 136], corner: 34 },
    panel: { path: SH + 'panel.png', size: [88, 88], corner: 22 },
    glassSoft: { path: SH + 'glassSoft.png', size: [64, 64], corner: 16 },
    ringRar: { path: SH + 'ringRar.png', size: [64, 64], corner: 16 },
    fillTint: { path: SH + 'fillTint.png', size: [64, 64], corner: 16 },
    cardNormal: { path: SH + 'cardNormal.png', size: [64, 64], corner: 16 },
    cardSel: { path: SH + 'cardSel.png', size: [64, 64], corner: 16 },
    cardHov: { path: SH + 'cardHov.png', size: [64, 64], corner: 16 },
    dockOn: { path: SH + 'dockOn.png', size: [64, 64], corner: 16 },
    dockOff: { path: SH + 'dockOff.png', size: [64, 64], corner: 16 },
    tabOn: { path: SH + 'tabOn.png', size: [88, 88], corner: 22 },
    tabOff: { path: SH + 'tabOff.png', size: [88, 88], corner: 22 },
    chipOn: { path: SH + 'chipOn.png', size: [60, 60], corner: 15 },
    chipOff: { path: SH + 'chipOff.png', size: [60, 60], corner: 15 },
    chipTint: { path: SH + 'chipTint.png', size: [60, 60], corner: 15 },
    qtyOn: { path: SH + 'qtyOn.png', size: [72, 72], corner: 18 },
    qtyOff: { path: SH + 'qtyOff.png', size: [72, 72], corner: 18 },
    btnBuy: { path: SH + 'btnBuy.png', size: [92, 92], corner: 23 },
    btnNo: { path: SH + 'btnNo.png', size: [92, 92], corner: 23 },
    wallet: { path: SH + 'wallet.png', size: [96, 96], corner: 24 },
    cmp: { path: SH + 'cmp.png', size: [52, 52], corner: 13 },
    medOn: { path: SH + 'medOn.png', size: [60, 60], corner: 15 },
    medOff: { path: SH + 'medOff.png', size: [60, 60], corner: 15 },
    medMuted: { path: SH + 'medMuted.png', size: [60, 60], corner: 15 },
    well11: { path: SH + 'well11.png', size: [44, 44], corner: 11 },
    well13: { path: SH + 'well13.png', size: [52, 52], corner: 13 },
    brand: { path: SH + 'brand.png', size: [72, 72], corner: 18 },
    closeC: { path: SH + 'closeC.png', size: [76, 76], corner: 19 }
  }
  // icons.png 칸 순서 — rpgshop_rsa_art/build_textures.py ICONS 와 같아야 한다
  var ICON_IDX = {
    storefront: 0, sword: 1, knife: 2, target: 3, wand: 4,
    helmet: 5, shirt: 6, pants: 7, boot: 8, check: 9,
    cart: 10, prohibit: 11, x: 12, user: 13, chart: 14,
    sparkle: 15, plant: 16, users: 17, book: 18, gear: 19
  }
  var ICON_CELL = 128
  var ICON_N = 20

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
  // 9-slice — 텍스처 한 변 = 2 × corner(논리) · 가운데 스트립은 2px 소스(균일 영역)를 늘린다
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
  // 등급 색 틴트 9-slice (ringRar · fillTint)
  function txNineRar(g, key, x, y, w, h, rar, alpha) {
    var c = rarRgb(rar)
    return txNine(g, key, x, y, w, h, c[0] / 255, c[1] / 255, c[2] / 255, alpha)
  }

  // ══════════════════════════════════════════════════════════════
  // 3. 그리기 기본 (논리 px · fill 은 끝점 두 개)
  // ══════════════════════════════════════════════════════════════
  function fillRect(g, x, y, w, h, col) {
    if (!(w > 0) || !(h > 0)) return
    try { g.fill(Math.round(x), Math.round(y), Math.round(x + w), Math.round(y + h), (col | 0)) } catch (e) {}
  }
  function boxFallback(g, x, y, w, h, fillCol, borderCol) {
    fillRect(g, x, y, w, h, fillCol === undefined || fillCol === null ? argb(200, 17, 19, 24) : fillCol)
    if (borderCol === null) return
    var bc = borderCol === undefined ? argb(34, 255, 255, 255) : borderCol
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
  function hit(mx, my, x, y, w, h) {
    return mx >= x && mx < x + w && my >= y && my < y + h
  }
  var DRAW_STR_SIG = 'drawString(net.minecraft.client.gui.Font,java.lang.String,int,int,int,boolean)'
  function drawStr(g, font, text, x, y, color, shadow) {
    var s = String(text === undefined || text === null ? '' : text)
    if (!s) return
    var x0 = Math.round(x)
    var y0 = Math.round(y)
    var sh = !!shadow
    var col = color | 0
    try {
      if (typeof g[DRAW_STR_SIG] === 'function') { g[DRAW_STR_SIG](font, s, x0, y0, col, sh); return }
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
      if (ch === '\n') {
        lines.push('')
        continue
      }
      var cur = lines.length > 0 ? lines[lines.length - 1] : ''
      if (cur === undefined) cur = ''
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
  function nowMs() {
    try { var n = Date.now(); if (n) return Number(n) } catch (e) {}
    return 0
  }

  // ── 사운드 ─────────────────────────────────────────────────────
  function sound(name, pitch) {
    try {
      var ra = (typeof global !== 'undefined' && global) ? global.RaksAudio : null
      if (ra && ra.cli && typeof ra.cli.playUi === 'function') return ra.cli.playUi(name, pitch)
    } catch (eRa) {}
    try {
      var ev = McSoundEvents ? McSoundEvents[name] : null
      if (ev && typeof ev.value === 'function') ev = ev.value()
      if (!ev) return
      mc.getSoundManager().play(McSimpleSound.forUI(ev, pitch || 1.0))
    } catch (e) {}
  }

  // ── 아이템 스택 · 아이콘 ───────────────────────────────────────
  var itemCache = {}
  function stackOf(id) {
    if (itemCache[id] !== undefined) return itemCache[id]
    var stk = null
    try { stk = Item.of(String(id)) } catch (e0) { stk = null }
    if (stk && typeof stk.isEmpty === 'function') {
      try { if (stk.isEmpty()) stk = null } catch (e2) {}
    }
    itemCache[id] = stk
    return stk
  }
  function drawItemAt(g, id, cx, cy, size) {
    var stk = stackOf(id)
    if (!stk) return
    var sz = Number(size) || 16
    var sc = sz / 16
    var pushed = false
    try {
      g.pose().pushPose()
      pushed = true
      g.pose().translate(cx - sz / 2, cy - sz / 2, 0)
      if (sc !== 1) g.pose().scale(sc, sc, 1)
      g.renderItem(stk, 0, 0)
    } catch (e) {
    } finally {
      if (pushed) { try { g.pose().popPose() } catch (e2) {} }
    }
  }
  function drawMoneyIcon(g, cx, cy, size) {
    var s = Math.max(8, Math.round(size || 20))
    if (txFull(g, 'money', cx - s / 2, cy - s / 2, s, s, 1, 1, 1, 1)) return true
    // 폴백 동전
    fillRect(g, cx - s / 3, cy - s / 2, s * 2 / 3, s, T(214, 162, 42, 1))
    fillRect(g, cx - s / 2, cy - s / 3, s, s * 2 / 3, T(214, 162, 42, 1))
    return false
  }

  // ══════════════════════════════════════════════════════════════
  // 4. 상태 · 레이아웃(스케일) · 데이터
  // ══════════════════════════════════════════════════════════════
  var st = {
    open: false, tab: 'warrior', sub: 'armor', part: 'all', qty: 1, page: 0,
    selId: '', hoverId: '', hoverClose: false,
    balance: 0, status: '', statusOk: true, hasStatus: false
  }
  var currentScreen = null
  var clickPool = []
  var detailCache = {}
  var LAY = { k: 1, ox: 0, oy: 0 }

  function layout(sw, sh) {
    var w = Number(sw) || 1600
    var h = Number(sh) || 900
    var k = Math.min(w / GW, h / GH)
    if (!(k > 0.01)) k = 0.01
    LAY.k = k
    LAY.ox = Math.round((w - GW * k) / 2)
    LAY.oy = Math.round((h - GH * k) / 2)
    return LAY
  }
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
        try { var kk = d(); if (kk) { try { out = dimNorm(kk.location()) } catch (eL) { out = '' } if (!out) out = dimNorm(kk) } } catch (eD) {}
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
    var mci = mc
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
  function isAdventureDimNow() {
    var d = dimIdNow()
    try { if (typeof CORE.isAdventureDim === 'function') return !!CORE.isAdventureDim(d) } catch (e0) {}
    return d === CORE.DIM || d === 'kubejs:rrpg_boss'
  }
  var DOCK_FALLBACK = [
    { id: 'character', label: '캐릭터' }, { id: 'stats', label: '능력치' }, { id: 'skill', label: '스킬' },
    { id: 'life', label: '생활' }, { id: 'adventureshop', label: '모험상점' }, { id: 'party', label: '파티' },
    { id: 'codex', label: '도감' }, { id: 'menu', label: '메뉴' }
  ]
  function sideTabsNow() {
    try {
      var mc0 = (typeof global !== 'undefined' && global) ? global.MenuCore : null
      if (mc0 && typeof mc0.tabsForDim === 'function') {
        var t0 = mc0.tabsForDim(dimIdNow())
        if (t0 && t0.length) return t0
      }
    } catch (eT) {}
    return DOCK_FALLBACK
  }
  function dockGlyphOf(id) {
    var k = String(id || '')
    if (k === 'character') return 'user'
    if (k === 'stats') return 'chart'
    if (k === 'skill') return 'sparkle'
    if (k === 'life') return 'plant'
    if (k === 'adventureshop' || k === 'shop') return 'storefront'
    if (k === 'party') return 'users'
    if (k === 'codex') return 'book'
    if (k === 'menu') return 'gear'
    return 'gear'
  }
  function jobIconOf(job) {
    var k = String(job || '')
    if (k === 'warrior') return 'sword'
    if (k === 'rogue') return 'knife'
    if (k === 'archer') return 'target'
    if (k === 'mage') return 'wand'
    return 'storefront'
  }
  function slotIconOf(slot) {
    var k = String(slot || '')
    if (k === '1') return 'helmet'
    if (k === '2') return 'shirt'
    if (k === '3') return 'pants'
    if (k === '4') return 'boot'
    return ''
  }

  // 페이지 정보 — 현재 탭/필터의 전체 줄 목록과 페이지 수. st.page 를 항상 유효 범위로 맞춘다.
  function jobPageInfo() {
    var all = CORE.jobRows(st.tab, st.sub, st.part)
    var pages = Math.max(1, Math.ceil(all.length / GRID_ROWS_PER_PAGE))
    var page = Math.floor(Number(st.page) || 0)
    if (page < 0) page = 0
    if (page >= pages) page = pages - 1
    st.page = page
    return { all: all, pages: pages, page: page, total: all.length }
  }
  function meta() { return CORE.shopOf(CORE.SHOP_KEY) || CORE.SHOPS[0] }
  function isGeneral() { return st.tab === 'general' }
  function entryOf(id) { return id ? CORE.findItem(CORE.SHOP_KEY, id) : null }
  function entriesNow() {
    if (isGeneral()) return CORE.entriesFor('general', st.sub, 'all')
    return CORE.entriesFor(st.tab, st.sub, st.part)
  }
  function tabCountOf(id) { return CORE.tabCount(id) }
  function qtyNow() {
    if (!isGeneral()) return 1
    var q = Math.floor(Number(st.qty) || 1)
    if (q < 1) q = 1
    if (q > CORE.MAX_QTY) q = CORE.MAX_QTY
    return q
  }
  function detailOf(e) {
    var key = String(e.id)
    if (!detailCache[key]) detailCache[key] = CORE.detail(e)
    return detailCache[key]
  }
  function syncSelection() {
    var list = entriesNow()
    var i
    if (!list || list.length === 0) { st.selId = ''; return }
    for (i = 0; i < list.length; i++) if (list[i].id === st.selId) return
    st.selId = list[0].id
  }
  function defaultJobTab() {
    try {
      var R = (typeof global !== 'undefined' && global) ? global.RpgLevel : null
      if (R && R.cli && typeof R.cli.state === 'function') {
        var s0 = R.cli.state()
        var j = s0 ? String(s0.job || '') : ''
        if (j === 'warrior' || j === 'rogue' || j === 'archer' || j === 'mage') return j
      }
    } catch (e0) {}
    return 'warrior'
  }
  function nbtStr(data, key) {
    if (!data) return ''
    try { if (typeof data.getString === 'function') return String(data.getString(key) || '') } catch (e1) {}
    try { var v = data[key]; if (v !== undefined && v !== null) return String(v) } catch (e2) {}
    return ''
  }
  function nbtNum(data, key) {
    if (!data) return 0
    try { if (typeof data.getDouble === 'function') return Number(data.getDouble(key)) } catch (e1) {}
    try { if (typeof data.getInt === 'function') return Number(data.getInt(key)) } catch (e2) {}
    try { var n = Number(data[key]); if (isFinite(n)) return n } catch (e3) {}
    return 0
  }
  function sendBuy(id, qty) {
    try { mc.player.sendData(CH.BUY, { id: String(id), qty: Number(qty) }); return true } catch (e0) {}
    return false
  }

  // ══════════════════════════════════════════════════════════════
  // 5. 장착 중 비교 (EquipCompare 재사용)
  // ══════════════════════════════════════════════════════════════
  function equipCmpOf(e) {
    var out = null
    try {
      var G = (typeof global !== 'undefined' && global) ? global.RpgGearStats : null
      if (!G || !G.cli || typeof G.cli.equipCompareBlock !== 'function') return null
      var stk = stackOf(e.id)
      if (!stk) return null
      var b = G.cli.equipCompareBlock(stk)
      if (!b) return null
      var dbg = G.cli.equipCompareDebug || null
      var isArmor = (e.shop === 'armor')
      var slot = ''
      try { if (dbg && typeof dbg.targetSlotOf === 'function') slot = String(dbg.targetSlotOf(e.id, isArmor ? 'armor' : 'weapon') || '') } catch (e1) {}
      var eqStack = null
      try { if (dbg && typeof dbg.wornStackOf === 'function' && slot) eqStack = dbg.wornStackOf(slot) } catch (e2) {}
      var eqId = ''
      try { if (eqStack) eqId = String(eqStack.id || '') } catch (e3) {}
      var ef = null
      try { if (dbg && typeof dbg.statsOf === 'function' && eqStack) ef = dbg.statsOf(eqStack, slot, eqId) } catch (e4) {}
      var eqVal = null
      var newVal = null
      if (isArmor) {
        newVal = Number(e.def) || 0
        if (ef && ef.def !== null && ef.def !== undefined && isFinite(Number(ef.def))) eqVal = Number(ef.def)
      } else {
        var ai = CORE.atkInfo(e)
        newVal = Number(ai.value) || 0
        if (ef && ef.atk !== null && ef.atk !== undefined && isFinite(Number(ef.atk))) eqVal = Number(ef.atk)
      }
      out = { block: b, slot: slot, eqId: eqId, eqVal: eqVal, newVal: newVal, isArmor: isArmor }
    } catch (err) { out = null }
    return out
  }
  function mainRowOf(b, isArmor) {
    var rows = (b && b.rows) ? b.rows : []
    var want = isArmor ? 'def' : 'atk'
    var i
    for (i = 0; i < rows.length; i++) {
      if (String(rows[i].key || '') === want) return rows[i]
    }
    if (rows.length > 0) return rows[0]
    return null
  }
  function mainStatLabelOf(e) {
    if (e.shop === 'armor') return '방어력'
    var ai = CORE.atkInfo(e)
    return ai.ranged ? '원거리 공격력' : '공격력'
  }
  function fmtStat(e, v) {
    if (v === null || v === undefined || !isFinite(Number(v))) return '—'
    if (e.shop === 'armor') return CORE.numText(v)
    return CORE.statText(v)
  }

  // ══════════════════════════════════════════════════════════════
  // 6. 동작
  // ══════════════════════════════════════════════════════════════
  function closeScreenNow() {
    try { mc.setScreen(null) } catch (e0) {}
    currentScreen = null
    st.open = false
    st.hoverId = ''
    st.hoverClose = false
  }
  function resetForOpen(msg) {
    st.open = true
    st.tab = defaultJobTab()
    st.sub = 'armor'
    st.part = 'all'
    st.page = 0
    st.qty = 1
    st.selId = ''
    st.hoverId = ''
    st.hoverClose = false
    st.status = String(msg || '')
    st.hasStatus = !!st.status
    st.statusOk = true
    detailCache = {}
  }
  function switchDockTab(id) {
    var t = String(id || '')
    if (!t || t === 'adventureshop') return true
    try {
      var mcore = (typeof global !== 'undefined' && global) ? global.MapCore : null
      var cli = mcore ? mcore.cli : null
      if (cli && typeof cli.tapTab === 'function') {
        try { if (cli.tapTab(t)) return true } catch (e1) {}
      }
    } catch (e0) {}
    try {
      var mc0 = (typeof global !== 'undefined' && global) ? global.MenuCore : null
      if (mc0 && mc0.cli && typeof mc0.cli.openTab === 'function' && mc0.cli.openTab(t)) return true
    } catch (e2) {}
    return false
  }
  function handleClick(kind, arg) {
    var a = String(arg === undefined || arg === null ? '' : arg)
    if (kind === 'close') {
      sound('UI_BUTTON_CLICK', 0.8)
      closeScreenNow()
      return
    }
    if (kind === 'dock') {
      sound('UI_BUTTON_CLICK', 0.95)
      switchDockTab(a)
      return
    }
    if (kind === 'page') {
      if (isGeneral()) return
      var pinfo = jobPageInfo()
      var moved = false
      if (a === 'next' && pinfo.page < pinfo.pages - 1) {
        st.page = pinfo.page + 1
        moved = true
        sound('UI_BUTTON_CLICK', 1.08)
      } else if (a === 'prev' && pinfo.page > 0) {
        st.page = pinfo.page - 1
        moved = true
        sound('UI_BUTTON_CLICK', 0.96)
      }
      if (moved) {
        // 페이지를 넘기면 그 페이지 첫 카드를 선택한다 (상세 패널이 이전 페이지 상품을 붙들고 있지 않게)
        var pinfo2 = jobPageInfo()
        var firstRow = pinfo2.all[pinfo2.page * GRID_ROWS_PER_PAGE]
        if (firstRow && firstRow.items && firstRow.items.length > 0) {
          st.selId = firstRow.items[0].id
          st.status = ''
          st.hasStatus = false
        }
      }
      return
    }
    if (kind === 'jtab') {
      if (st.tab === a) return
      var fromGeneral = (st.tab === 'general')
      var toGeneral = (a === 'general')
      st.tab = a
      st.part = 'all'
      st.page = 0
      if (toGeneral || fromGeneral) {
        st.sub = toGeneral ? 'all' : 'armor'
        st.qty = 1
      } else if (st.sub !== 'all' && st.sub !== 'weapon' && st.sub !== 'armor') {
        st.sub = 'armor'
      }
      st.selId = ''
      st.status = ''
      st.hasStatus = false
      syncSelection()
      sound('UI_BUTTON_CLICK', 1.0)
      return
    }
    if (kind === 'sub') {
      st.sub = a
      st.part = 'all'
      st.page = 0
      st.status = ''
      st.hasStatus = false
      syncSelection()
      sound('UI_BUTTON_CLICK', 1.04)
      return
    }
    if (kind === 'part') {
      st.part = a
      st.page = 0
      st.status = ''
      st.hasStatus = false
      syncSelection()
      sound('UI_BUTTON_CLICK', 1.06)
      return
    }
    if (kind === 'qty') {
      var maxQ = Math.max(1, Math.floor(Number(CORE.MAX_QTY) || 10))
      var q = Math.floor(Number(a) || 1)
      if (q < 1) q = 1
      if (q > maxQ) q = maxQ
      st.qty = q
      st.status = ''
      st.hasStatus = false
      sound('UI_BUTTON_CLICK', 1.1)
      return
    }
    if (kind === 'card') {
      if (st.selId !== a) {
        st.selId = a
        st.status = ''
        st.hasStatus = false
        if (String(a).length > 0) {
          var ce = entryOf(a)
          if (ce && ce.shop !== 'general') st.qty = 1
        }
      }
      sound('UI_BUTTON_CLICK', 1.0)
      return
    }
    if (kind === 'buy') {
      var e = entryOf(a)
      if (!e) return
      var qty = (e.shop === 'general') ? qtyNow() : 1
      var total = Math.floor(Number(e.price) || 0) * qty
      if (st.balance < total) {
        sound('VILLAGER_NO', 0.9)
        st.status = '잔액이 부족합니다. (필요: ' + CORE.won(total) + ' / 보유: ' + CORE.won(st.balance) + ')'
        st.statusOk = false
        st.hasStatus = true
        return
      }
      sound('UI_BUTTON_CLICK', 1.15)
      st.status = e.name + (qty > 1 ? (' ×' + qty) : '') + ' 구매 요청 중…'
      st.statusOk = true
      st.hasStatus = true
      sendBuy(e.id, qty)
      return
    }
  }

  // ══════════════════════════════════════════════════════════════
  // 7. 그리기 — 껍데기(배경·창·브랜드·닫기) · 독 · 헤더 · 탭
  // ══════════════════════════════════════════════════════════════
  function drawBackdrop(g) {
    if (txFull(g, 'backdrop', 0, 0, GW, GH, 1, 1, 1, 1)) return
    fillRect(g, 0, 0, GW, GH, argb(255, 11, 12, 16))
  }
  function drawBrandPill(g, font) {
    var word = '모험 상점'
    var wBrand = twOf(font, 'RAKS CREATE', 14)
    var wWord = twOf(font, word, 14)
    var w = 16 + 9 + 9 + wBrand + 14 + 1 + 14 + wWord + 16
    box(g, 'brand', BRAND_X, BRAND_Y, w, BRAND_H, argb(190, 14, 16, 20), argb(77, 255, 255, 255))
    var cx = BRAND_X + 16
    var cy = BRAND_Y + 18
    txGlow(g, cx, cy, 18, 18, 52, 211, 153, 0.55)
    txNine(g, 'fillTint', cx - 3.5, cy - 3.5, 7, 7, 110 / 255, 231 / 255, 183 / 255, 1.0)
    var tx0 = BRAND_X + 16 + 9 + 9
    textL(g, font, 'RAKS CREATE', tx0, BRAND_Y + 17.5, 14, WHITE, false)
    var dx = tx0 + wBrand + 14
    fillRect(g, Math.round(dx), BRAND_Y + 10, 1, 16, T(255, 255, 255, 0.28))
    textL(g, font, word, dx + 14, BRAND_Y + 17.5, 14, T(245, 247, 250, 0.80), false)
  }
  function drawCloseBtn(g, font, mx, my) {
    var bx = CLOSE_CX - CLOSE_R
    var by = CLOSE_CY - CLOSE_R
    var hov = hit(mx, my, bx, by, CLOSE_R * 2, CLOSE_R * 2)
    st.hoverClose = hov
    if (hov) txGlow(g, CLOSE_CX, CLOSE_CY, 56, 56, 255, 255, 255, 0.16)
    box(g, 'closeC', bx, by, CLOSE_R * 2, CLOSE_R * 2, argb(184, 14, 16, 20), argb(87, 255, 255, 255))
    txIcon(g, 'x', CLOSE_CX, CLOSE_CY, 15, T(255, 255, 255, 0.92), 1.0)
    clickPool.push({ x: bx, y: by, w: CLOSE_R * 2, h: CLOSE_R * 2, kind: 'close', arg: '' })
  }
  function drawWindow(g) {
    box(g, 'win9', WIN_X, WIN_Y, WIN_W, WIN_H, argb(220, 14, 15, 18), argb(51, 255, 255, 255))
  }
  function drawDock(g, font, mx, my) {
    var tabs = sideTabsNow()
    var n = tabs.length
    var i, ty
    fillRect(g, RAIL_X, RAIL_Y0, 1, RAIL_Y1 - RAIL_Y0, T(255, 255, 255, 0.08))
    var topCount = 0
    for (i = 0; i < n; i++) if (String(tabs[i].id) !== 'menu') topCount++
    var topIdx = 0
    for (i = 0; i < n; i++) {
      var tb = tabs[i]
      var id = String(tb.id)
      var label = String(tb.label || id)
      if (id === 'menu') ty = DOCK_MENU_Y
      else { ty = DOCK_TOP_Y + topIdx * DOCK_STEP; topIdx++ }
      var x = DOCK_TAB_X
      var cx = x + DOCK_TAB_W / 2
      var on = (id === 'adventureshop')
      var hov = !on && hit(mx, my, x, ty, DOCK_TAB_W, DOCK_TAB_W)
      if (on) {
        txGlow(g, cx, ty + DOCK_TAB_W / 2, 84, 84, 52, 211, 153, 0.30)
        box(g, 'dockOn', x, ty, DOCK_TAB_W, DOCK_TAB_W, argb(225, 18, 52, 42), argb(184, 110, 231, 183))
        txIcon(g, dockGlyphOf(id), cx, ty + 22, 22, EMERALD_HI, 1.0)
        textC(g, font, label, cx, ty + 44, 9.6, WHITE, false)
      } else {
        box(g, 'dockOff', x, ty, DOCK_TAB_W, DOCK_TAB_W, argb(12, 255, 255, 255), null)
        if (hov) txNine(g, 'fillTint', x, ty, DOCK_TAB_W, DOCK_TAB_W, 1, 1, 1, 0.05)
        txIcon(g, dockGlyphOf(id), cx, ty + 22, 21, T(255, 255, 255, hov ? 0.78 : 0.58), 1.0)
        textC(g, font, label, cx, ty + 44, 9.6, T(176, 184, 197, hov ? 0.95 : 0.80), false)
      }
      clickPool.push({ x: x, y: ty, w: DOCK_TAB_W, h: DOCK_TAB_W, kind: 'dock', arg: id })
    }
  }
  function drawHeader(g, font) {
    txIcon(g, 'storefront', 184, 112, 22, EMERALD_HI, 1.0)
    textL(g, font, '모험 상점', 202, 111, 27, T(245, 247, 250, 0.98), false)
    textFitL(g, font, String(meta().sub || CORE.summary()), 202, 134, 11.5, 1000, T(176, 184, 197, 0.9), false, 0.82)
    // 지갑 잔액 판
    box(g, 'wallet', WALLET_X, WALLET_Y, WALLET_W, WALLET_H, argb(204, 20, 22, 27), argb(87, 240, 200, 120))
    drawMoneyIcon(g, 1266, 116, 24)
    textL(g, font, '지갑 잔액', 1288, 106, 10, T(255, 228, 165, 0.92), false)
    textFitL(g, font, CORE.won(st.balance), 1288, 125, 18, WALLET_X + WALLET_W - 12 - 1288, GOLD_HI, false, 0.8)
  }
  function drawJobTabs(g, font, mx, my) {
    var tabs = CORE.TABS
    var x = JTAB_X0
    var i
    for (i = 0; i < tabs.length; i++) {
      var tb = tabs[i]
      var key = String(tb.id)
      if (key === 'general') {
        x += 12
        fillRect(g, x - 6, JTAB_Y0 + 8, 1, JTAB_H - 16, T(255, 255, 255, 0.14))
      }
      var w = JTAB_W
      var boxY = JTAB_Y0
      var on = (st.tab === key)
      var hov = !on && hit(mx, my, x, boxY, w, JTAB_H)
      if (on) {
        txGlow(g, x + w / 2, boxY + JTAB_H / 2, 130, 70, 52, 211, 153, 0.28)
        box(g, 'tabOn', x, boxY, w, JTAB_H, argb(255, 52, 211, 153), argb(140, 200, 255, 232))
      } else {
        box(g, 'tabOff', x, boxY, w, JTAB_H, argb(13, 255, 255, 255), argb(41, 255, 255, 255))
        if (hov) txNine(g, 'fillTint', x, boxY, w, JTAB_H, 1, 1, 1, 0.04)
      }
      var label = String(tb.label || key)
      var cnt = String(tabCountOf(key))
      var twL = twOf(font, label, 14)
      var twC = twOf(font, cnt, 10.5)
      var total = 15 + 6 + twL + 6 + twC
      var sx = x + (w - total) / 2
      if (on) {
        txIcon(g, jobIconOf(key), sx + 8, boxY + 21.5, 15, T(7, 34, 26, 0.95), 1.0)
        textL(g, font, label, sx + 22, boxY + 21.5, 14, DARK_TXT, false)
        textL(g, font, cnt, sx + 22 + twL + 6, boxY + 22.5, 10.5, MINT_DEEP, false)
      } else {
        txIcon(g, jobIconOf(key), sx + 8, boxY + 21.5, 15, T(245, 247, 250, 0.82), 1.0)
        textL(g, font, label, sx + 22, boxY + 21.5, 14, T(245, 247, 250, 0.88), false)
        textL(g, font, cnt, sx + 22 + twL + 6, boxY + 22.5, 10.5, FAINT, false)
      }
      clickPool.push({ x: x, y: boxY, w: w, h: JTAB_H, kind: 'jtab', arg: key })
      x += w + JTAB_GAP
    }
  }
  // 필터 알약 — style: 'solid' | 'soft', icon: 아이콘 이름 또는 ''
  function drawChipPill(g, font, x, y, h, label, active, style, icon, px, pad) {
    var tw = twOf(font, label, px)
    var iw = icon ? (px + 2 + 5) : 0
    var w = pad * 2 + tw + iw
    var onTex = (style === 'solid') ? 'chipOn' : 'chipTint'
    if (active) box(g, onTex, x, y, w, h, argb(242, 52, 211, 153), argb(153, 110, 231, 183))
    else box(g, 'chipOff', x, y, w, h, argb(12, 255, 255, 255), argb(36, 255, 255, 255))
    var col = active ? (style === 'solid' ? DARK_TXT : EMERALD_HI) : (style === 'soft' ? WHITE : MUTED)
    var sx = x + pad
    var cy = y + h / 2 - 0.5
    if (icon) {
      var icol = active ? (style === 'solid' ? T(7, 34, 26, 0.95) : EMERALD_HI) : T(176, 184, 197, 0.85)
      txIcon(g, icon, sx + (px + 2) / 2, cy, px + 2, icol, 1.0)
      sx += px + 2 + 5
    }
    textL(g, font, label, sx, cy, px, col, false)
    return w
  }
  function drawSubbar(g, font, mx, my) {
    var x = SUB_X0
    var y = SUB_Y
    var h = SUB_H
    var i, w
    if (isGeneral()) {
      var subs = CORE.GENERAL_SUBS
      for (i = 0; i < subs.length; i++) {
        var gsb = subs[i]
        var gid = String(gsb.id)
        w = drawChipPill(g, font, x, y, h, String(gsb.label), st.sub === gid, 'solid', '', 12.5, 14)
        clickPool.push({ x: x, y: y, w: w, h: h, kind: 'sub', arg: gid })
        x += w + 6
      }
      var potN = CORE.generalEntries('potion').length
      var tkN = CORE.generalEntries('ticket').length
      var gtxt = '잡화 ' + CORE.generalEntries('all').length + '종 · 포션 ' + potN + ' + 초기화권 ' + tkN + ' · 수량 1 / 5 / 10'
      textFitR(g, font, gtxt, SUB_RIGHT, y + 15, 11.5, 700, FAINT, false, 0.82)
      return
    }
    var jsubs = CORE.JOB_SUBS
    for (i = 0; i < jsubs.length; i++) {
      var sb = jsubs[i]
      var sid = String(sb.id)
      w = drawChipPill(g, font, x, y, h, String(sb.label), st.sub === sid, 'solid', '', 12.5, 14)
      clickPool.push({ x: x, y: y, w: w, h: h, kind: 'sub', arg: sid })
      x += w + 6
    }
    x += 8
    fillRect(g, x, y + 6, 1, h - 12, T(255, 255, 255, 0.14))
    x += 14
    var parts = CORE.PART_FILTERS
    for (i = 0; i < parts.length; i++) {
      var pf = parts[i]
      var pid = String(pf.id)
      w = drawChipPill(g, font, x, y, h, String(pf.label), st.part === pid, 'soft', slotIconOf(pid), 12, 12)
      clickPool.push({ x: x, y: y, w: w, h: h, kind: 'part', arg: pid })
      x += w + 6
    }
    var jtxt
    if (st.sub === 'weapon') {
      jtxt = '무기 ' + CORE.jobWeaponsOf(st.tab).length + '종 · 필요 레벨순'
    } else if (st.sub === 'all') {
      var wn = CORE.jobWeaponsOf(st.tab).length
      var an = CORE.entriesFor(st.tab, 'armor', 'all').length
      jtxt = '무기 ' + wn + ' + 방어구 ' + an + ' = ' + (wn + an) + '종 · Lv.1 공용 + 직업 Lv.5~30'
    } else if (st.part !== 'all') {
      var pLabel = String(st.part)
      for (i = 0; i < parts.length; i++) if (String(parts[i].id) === String(st.part)) pLabel = String(parts[i].label)
      jtxt = pLabel + ' ' + CORE.entriesFor(st.tab, 'armor', st.part).length + '종 · Lv.1 공용 + 직업 Lv.5~30'
    } else {
      jtxt = '방어구 ' + CORE.entriesFor(st.tab, 'armor', 'all').length + '종 · Lv.1 공용 + 직업 Lv.5~30'
    }
    var rightMax = SUB_RIGHT - (x + 10)
    if (rightMax < 120) rightMax = 120
    textFitR(g, font, jtxt, SUB_RIGHT, y + 15, 11.5, rightMax, FAINT, false, 0.72)
  }

  // ══════════════════════════════════════════════════════════════
  // 8. 그리기 — 상품 카드 · 그리드
  // ══════════════════════════════════════════════════════════════
  function drawCheckBadge(g, cx, cy, r) {
    if (!txNine(g, 'fillTint', cx - r, cy - r, r * 2, r * 2, 52 / 255, 211 / 255, 153 / 255, 0.95)) {
      fillRect(g, cx - r, cy - r, r * 2, r * 2, EMERALD)
    }
    txIcon(g, 'check', cx, cy, r + 1.5, DARK_TXT, 1.0)
  }
  function cardTexOf(state) {
    if (state === 'sel') return 'cardSel'
    if (state === 'hov') return 'cardHov'
    return 'cardNormal'
  }
  function drawCardBg(g, x, y, w, h, state, rar) {
    if (state === 'sel') txGlow(g, x + w / 2, y + h / 2, w * 1.02, h * 1.15, 52, 211, 153, 0.22)
    if (state === 'sel') box(g, 'cardSel', x, y, w, h, argb(214, 16, 34, 30), argb(219, 110, 231, 183))
    else if (state === 'hov') box(g, 'cardHov', x, y, w, h, argb(208, 26, 25, 22), argb(209, 255, 228, 165))
    else box(g, 'cardNormal', x, y, w, h, argb(200, 17, 19, 24), argb(33, 255, 255, 255))
    var rc = rarRgb(rar)
    fillRect(g, x + 3, y + 16, 3, h - 32, argb(235, rc[0], rc[1], rc[2]))
  }
  // 장비 카드(방어구·무기) — h:104↑(기본 108) / h<104(전체 6줄 91)
  function drawEquipCard(g, font, e, x, y, w, h, state) {
    var sel = (state === 'sel')
    var hov = (state === 'hov')
    drawCardBg(g, x, y, w, h, state, e.rarity)
    var isArmor = (e.shop === 'armor')
    var big = h >= 104
    var wellSize = big ? 40 : 36
    var wellY = big ? y + 12 : y + 8
    var cxIcon = x + 14 + wellSize / 2
    var cyIcon = wellY + wellSize / 2
    var nameY = big ? y + 68 : y + 56
    var lineY = big ? y + 90 : y + 76
    box(g, big ? 'well11' : 'well11', x + 14, wellY, wellSize, wellSize, argb(14, 255, 255, 255), argb(26, 255, 255, 255))
    drawItemAt(g, e.id, cxIcon, cyIcon, big ? 32 : 28)
    // 오른쪽 위 태그 — 방어구: 부위(아이콘+이름) / 무기: 실제 필요 레벨 badge (2027-01-01 수정 ①)
    var tagY = wellY + 10
    if (isArmor) {
      var sl = String(e.slotLabel || '')
      var twSl = twOf(font, sl, 10.5)
      var ix = x + w - 12 - twSl
      textL(g, font, sl, ix, tagY, 10.5, T(176, 184, 197, 0.92), false)
      txIcon(g, slotIconOf(e.slot), ix - 8, tagY, 11, T(176, 184, 197, 0.8), 1.0)
    } else {
      textFitR(g, font, String(e.badge || ''), x + w - 12, tagY, 10.5, w - 24 - wellSize, T(176, 184, 197, 0.92), false, 0.8)
    }
    // 이름 — 등급 색
    var nameMax = w - 24 - (sel ? 20 : 0)
    textFitL(g, font, String(e.name || ''), x + 14, nameY, big ? 13.2 : 12.4, nameMax, rarCol(e.rarity), false, 0.84)
    if (nameMax < 40) nameMax = 40
    // 능력치 · 가격
    var price = Math.floor(Number(e.price) || 0)
    var pTxt = CORE.won(price)
    var pEm = 11.8
    var pW = twOf(font, pTxt, pEm)
    var leftMax = w - 14 - 12 - pW - 6
    if (leftMax < 40) leftMax = 40
    var statLabel, statVal, valCol
    if (isArmor) {
      statLabel = '방어력'
      statVal = '+' + CORE.numText(e.def)
      valCol = EMERALD_HI
    } else {
      var ai = CORE.atkInfo(e)
      statLabel = ai.ranged ? '원거리 공격력' : '공격력'
      statVal = CORE.statText(ai.value)
      valCol = EMERALD_HI
    }
    var lw = twOf(font, statLabel, 10.5)
    var vw = twOf(font, statVal, 12.5)
    var labEm = 10.5
    var valEm = big ? 12.5 : 11.8
    if (lw + 2 + vw > leftMax) {
      var scL = (leftMax - 2 - vw) / lw
      if (scL < 0.82) {
        // 값부터 줄인다
        var scV = Math.max(0.7, (leftMax - 2 - lw) / vw)
        valEm = valEm * scV
        vw = twOf(font, statVal, valEm)
      } else {
        labEm = 10.5 * scL
        lw = twOf(font, statLabel, labEm)
      }
    }
    textL(g, font, statLabel, x + 14, lineY, labEm, T(176, 184, 197, 0.90), false)
    if (lw + 2 < leftMax) textFitL(g, font, statVal, x + 14 + lw + 2, lineY, valEm, leftMax - lw - 2, valCol, false, 0.7)
    textR(g, font, pTxt, x + w - 12, lineY, pEm, GOLD_HI, false)
    if (sel) drawCheckBadge(g, x + w - 16, big ? y + 66 : y + 58, 8)
  }
  // 잡화 카드 — 포션·초기화권 (212×168)
  function drawGeneralCard(g, font, e, x, y, w, h, state) {
    var sel = (state === 'sel')
    drawCardBg(g, x, y, w, h, state, e.rarity)
    box(g, 'well13', x + 12, y + 12, 52, 52, argb(14, 255, 255, 255), argb(26, 255, 255, 255))
    drawItemAt(g, e.id, x + 38, y + 38, 48)
    textFitR(g, font, String(e.badge || ''), x + w - 12, y + 22, 10.5, w - 24 - 56, T(176, 184, 197, 0.92), false, 0.8)
    var nameMax = w - 24 - (sel ? 20 : 0)
    textFitL(g, font, String(e.name || ''), x + 12, y + 86, 14, nameMax, rarCol(e.rarity), false, 0.84)
    if (nameMax < 40) nameMax = 40
    var d = detailOf(e)
    // 2027-01-02 개선 38번 — 효과 설명 카드 요약(효과 줄 + 쿨타임/사용처 줄)
    var ec = (typeof CORE.generalEffectCard === 'function') ? CORE.generalEffectCard(e) : null
    var eac = genAccentRgb(ec ? ec.accent : 'ticket')
    var line2 = ec ? String(ec.short || '') : ''
    if (!line2) line2 = (e.cat === 'potion') ? (d.stats.length > 0 ? String(d.stats[0]) : String(e.effectText || '')) : ('사용 시 초기화 · ' + String(d.rarityLabel || ''))
    var line3 = ec ? String(ec.hint || '') : ''
    textFitL(g, font, line2, x + 12, y + 106, 11.4, w - 24, T(eac[0], eac[1], eac[2], 1), false, 0.8)
    if (line3) textFitL(g, font, line3, x + 12, y + 124, 10.4, w - 24, T(146, 155, 170, 0.95), false, 0.8)
    var perTxt = '개당'
    var perW = twOf(font, perTxt, 10)
    textL(g, font, perTxt, x + 12, y + h - 22, 10, T(176, 184, 197, 0.85), false)
    var pTxt = CORE.won(Math.floor(Number(e.price) || 0))
    var pMax = w - 12 - (12 + perW + 6) - (sel ? 22 : 0)
    textFitL(g, font, pTxt, x + 12 + perW + 6, y + h - 22, 13, pMax, GOLD_HI, false, 0.8)
    if (sel) drawCheckBadge(g, x + w - 18, y + h - 22, 8)
  }
  function drawTierMedallion(g, font, x, y, label, state) {
    var key = state === 'active' ? 'medOn' : (state === 'muted' ? 'medMuted' : 'medOff')
    box(g, key, x, y, 42, 30, argb(10, 255, 255, 255), argb(36, 255, 255, 255))
    var col = state === 'active' ? EMERALD_HI : (state === 'muted' ? FAINT : T(245, 247, 250, 0.9))
    textFitC(g, font, String(label), x + 21, y + 14.5, 10.6, 38, col, false, 0.72)
  }
  function drawJobGrid(g, font, mx, my) {
    var info = jobPageInfo()
    var allRows = info.all
    st.hoverId = ''
    if (allRows.length === 0) {
      textC(g, font, '판매 중인 상품이 없습니다.', (JOB_MED_X + DP_X) / 2, GRID_TOP + 80, 14, FAINT, false)
      return
    }
    var start = info.page * GRID_ROWS_PER_PAGE
    var rows = allRows.slice(start, start + GRID_ROWS_PER_PAGE)
    var R = rows.length
    var gapY = (info.pages > 1 || R >= 6) ? GRID_GAPY : 11
    var ch
    if (info.pages > 1) {
      // 여러 페이지 — 6줄 고정 높이(91)로 페이지마다 같은 카드 크기
      ch = Math.floor((GRID_BOT - GRID_TOP - (GRID_ROWS_PER_PAGE - 1) * gapY) / GRID_ROWS_PER_PAGE)
    } else {
      ch = Math.floor((GRID_BOT - GRID_TOP - (R - 1) * gapY) / R)
      if (ch > 108) ch = 108
      if (ch < 60) ch = 60
    }
    var selE = entryOf(st.selId)
    var r, ci
    for (r = 0; r < R; r++) {
      var row = rows[r]
      var ry = GRID_TOP + r * (ch + gapY)
      var medState = 'off'
      if (selE && row.items && row.items.length > 0) {
        for (ci = 0; ci < row.items.length; ci++) if (row.items[ci].id === selE.id) { medState = 'active'; break }
      }
      if (medState !== 'active' && row.key === 'lv1') medState = 'muted'
      drawTierMedallion(g, font, JOB_MED_X, ry + ch / 2 - 15, row.label, medState)
      for (ci = 0; ci < row.items.length; ci++) {
        var e = row.items[ci]
        var cx = JOB_GX + ci * (JOB_CW + JOB_GAPX)
        var isSel = (st.selId === e.id)
        var isHov = hit(mx, my, cx, ry, JOB_CW, ch)
        if (isHov) st.hoverId = e.id
        var state = isSel ? 'sel' : (isHov ? 'hov' : 'norm')
        drawEquipCard(g, font, e, cx, ry, JOB_CW, ch, state)
        clickPool.push({ x: cx, y: ry, w: JOB_CW, h: ch, kind: 'card', arg: e.id })
      }
    }
    drawPageBar(g, font, info)
  }
  // 페이지 바 — 그리드 아래 창 안쪽(843~863). 2페이지 이상일 때만 그린다.
  function drawPageBar(g, font, info) {
    if (!info || info.pages <= 1) return
    var y = PAGE_Y
    var h = PAGE_H
    var cy = y + h / 2
    var cx = (JOB_MED_X + DP_X) / 2
    var prevLabel = '◀ 이전'
    var nextLabel = '다음 ▶'
    var infoTxt = '페이지 ' + String(info.page + 1) + ' / ' + String(info.pages)
    var prevW = twOf(font, prevLabel, 10.5) + 20
    var nextW = twOf(font, nextLabel, 10.5) + 20
    var infoW = twOf(font, infoTxt, 10.5)
    var gap = 10
    var total = prevW + gap + infoW + gap + nextW
    var x = cx - total / 2
    var canPrev = info.page > 0
    box(g, 'chipOff', x, y, prevW, h, canPrev ? argb(18, 255, 255, 255) : argb(8, 255, 255, 255), canPrev ? argb(56, 255, 255, 255) : argb(22, 255, 255, 255))
    textC(g, font, prevLabel, x + prevW / 2, cy - 0.5, 10.5, canPrev ? T(240, 244, 250, 0.95) : T(146, 155, 170, 0.55), false)
    if (canPrev) clickPool.push({ x: x, y: y, w: prevW, h: h, kind: 'page', arg: 'prev' })
    x += prevW + gap
    textC(g, font, infoTxt, x + infoW / 2, cy - 0.5, 10.5, T(176, 184, 197, 0.95), false)
    x += infoW + gap
    var canNext = info.page < info.pages - 1
    box(g, 'chipOff', x, y, nextW, h, canNext ? argb(18, 255, 255, 255) : argb(8, 255, 255, 255), canNext ? argb(56, 255, 255, 255) : argb(22, 255, 255, 255))
    textC(g, font, nextLabel, x + nextW / 2, cy - 0.5, 10.5, canNext ? T(240, 244, 250, 0.95) : T(146, 155, 170, 0.55), false)
    if (canNext) clickPool.push({ x: x, y: y, w: nextW, h: h, kind: 'page', arg: 'next' })
  }
  function drawGeneralGrid(g, font, mx, my) {
    var sections = CORE.generalSections(st.sub)
    st.hoverId = ''
    var yHeader = 250
    var s, i, r, c
    for (s = 0; s < sections.length; s++) {
      var sec = sections[s]
      var titleCol = (sec.cat === 'potion') ? EMERALD_HI : GOLD_HI
      var twT = textL(g, font, String(sec.title), GEN_GX, yHeader, 13, titleCol, false)
      var tW = twOf(font, String(sec.title), 13)
      textFitL(g, font, String(sec.info), GEN_GX + Math.max(40, tW + 10), yHeader, 11, GEN_GX + 800, FAINT, false, 0.8)
      var cardsY = yHeader + 12
      var cols = 4
      var items = sec.items || []
      for (i = 0; i < items.length; i++) {
        var e = items[i]
        r = Math.floor(i / cols)
        c = i % cols
        var cx = GEN_GX + c * (GEN_CW + GEN_GAPX)
        var cy = cardsY + r * (GEN_CH + GEN_GAPY)
        var isSel = (st.selId === e.id)
        var isHov = hit(mx, my, cx, cy, GEN_CW, GEN_CH)
        if (isHov) st.hoverId = e.id
        var state = isSel ? 'sel' : (isHov ? 'hov' : 'norm')
        drawGeneralCard(g, font, e, cx, cy, GEN_CW, GEN_CH, state)
        clickPool.push({ x: cx, y: cy, w: GEN_CW, h: GEN_CH, kind: 'card', arg: e.id })
      }
      var nRows = Math.max(1, Math.ceil(items.length / cols))
      var bottom = cardsY + nRows * GEN_CH + (nRows - 1) * GEN_GAPY
      yHeader = bottom + 16
    }
    if (sections.length === 0) {
      textC(g, font, '판매 중인 상품이 없습니다.', 620, GRID_TOP + 80, 14, FAINT, false)
    }
  }

  // ══════════════════════════════════════════════════════════════
  // 9. 그리기 — 우측 상세 패널 (장비 · 잡화)
  // ══════════════════════════════════════════════════════════════
  function drawChip(g, font, x, y, h, label, rar, alignRight) {
    var tw = twOf(font, label, 10.5)
    var w = tw + 18
    var bx = alignRight ? (x - w) : x
    if (rar) {
      var rc = rarRgb(rar)
      if (!txNine(g, 'fillTint', bx, y, w, h, rc[0] / 255, rc[1] / 255, rc[2] / 255, 0.16)) {
        fillRect(g, bx, y, w, h, T(rc[0], rc[1], rc[2], 0.16))
      }
      if (!txNine(g, 'ringRar', bx, y, w, h, rc[0] / 255, rc[1] / 255, rc[2] / 255, 0.55)) {
        boxFallback(g, bx, y, w, h, argb(0, 0, 0, 0), T(rc[0], rc[1], rc[2], 0.55))
      }
      textFitC(g, font, label, bx + w / 2, y + h / 2 - 0.5, 10.5, w - 8, rarCol(rar), false, 0.78)
      return w
    }
    if (!txNine(g, 'fillTint', bx, y, w, h, 1, 1, 1, 0.08)) fillRect(g, bx, y, w, h, argb(20, 255, 255, 255))
    if (!txNine(g, 'ringRar', bx, y, w, h, 1, 1, 1, 0.24)) boxFallback(g, bx, y, w, h, argb(0, 0, 0, 0), argb(61, 255, 255, 255))
    textFitC(g, font, label, bx + w / 2, y + h / 2 - 0.5, 10.5, w - 8, GOLD_HI, false, 0.78)
    return w
  }
  function drawShowcase(g, e, x, y, w, h, iconSize) {
    var rar = e.rarity
    var rc = rarRgb(rar)
    box(g, 'glassSoft', x, y, w, h, argb(10, 255, 255, 255), argb(26, 255, 255, 255))
    if (!txNine(g, 'fillTint', x, y, w, h, rc[0] / 255, rc[1] / 255, rc[2] / 255, 0.07)) fillRect(g, x, y, w, h, T(rc[0], rc[1], rc[2], 0.07))
    if (!txNine(g, 'ringRar', x, y, w, h, rc[0] / 255, rc[1] / 255, rc[2] / 255, 0.42)) boxFallback(g, x, y, w, h, argb(0, 0, 0, 0), T(rc[0], rc[1], rc[2], 0.42))
    var gcx = x + w / 2
    var gcy = y + h / 2 + 2
    txGlow(g, gcx, gcy, iconSize * 1.5, iconSize * 1.5, rc[0], rc[1], rc[2], 0.28)
    drawItemAt(g, e.id, gcx, gcy, iconSize)
  }
  function drawPriceBlock(g, font, x0, x1, yDiv, labelTxt, priceTxt, priceEm, afterTxt, spentTxt, ok, rightNoteTxt) {
    fillRect(g, x0, yDiv, x1 - x0, 1, T(255, 255, 255, 0.10))
    textL(g, font, labelTxt, x0, yDiv + 20, 10.5, T(176, 184, 197, 0.9), false)
    textR(g, font, '구매 후 잔액', x1, yDiv + 20, 10.5, T(176, 184, 197, 0.9), false)
    drawMoneyIcon(g, x0 + 12, yDiv + 44, 20)
    var pw = textFitL(g, font, priceTxt, x0 + 26, yDiv + 43, priceEm, 190, GOLD_HI, false, 0.78)
    if (rightNoteTxt) {
      textFitL(g, font, rightNoteTxt, x0 + 26 + pw + 10, yDiv + 45, 11, 130, T(176, 184, 197, 0.88), false, 0.78)
    }
    var balCol = ok ? T(245, 247, 250, 0.9) : RED
    textFitR(g, font, afterTxt, x1, yDiv + 42, 13, 190, balCol, false, 0.78)
    textFitR(g, font, spentTxt, x1, yDiv + 60, 10.5, 190, ok ? FAINT : T(255, 122, 112, 0.95), false, 0.78)
  }
  function drawBuyButton(g, font, label, sub, ok) {
    var x = DX0
    var y = BUY_Y
    var w = DW
    var h = BUY_H
    var cx = x + w / 2
    var cy = y + h / 2 - 0.5
    var col
    if (ok) {
      txGlow(g, cx, cy, w * 0.75, h * 1.25, 52, 211, 153, 0.26)
      box(g, 'btnBuy', x, y, w, h, argb(255, 52, 211, 153), argb(140, 200, 255, 232))
      col = DARK_TXT
    } else {
      box(g, 'btnNo', x, y, w, h, argb(51, 255, 122, 112), argb(140, 255, 122, 112))
      col = RED_SOFT
    }
    var twL = twOf(font, label, 15)
    var twS = twOf(font, sub, 13.5)
    var total = twL + twS + 22
    var sx = cx - total / 2
    txIcon(g, ok ? 'cart' : 'prohibit', sx + 8, cy, 16, col, 1.0)
    textL(g, font, label, sx + 22, cy, 15, col, false)
    textL(g, font, sub, sx + 22 + twL, cy, 13.5, col, false)
  }
  function drawCompareBlock(g, font, e, x0, x1, y0) {
    var w = x1 - x0
    box(g, 'cmp', x0, y0, w, 88, argb(12, 255, 255, 255), argb(77, 240, 200, 120))
    var head = '[장착 중 비교]'
    var info = equipCmpOf(e)
    textL(g, font, head, x0 + 12, y0 + 18, 11.5, GOLD_HI, false)
    var hw = twOf(font, head, 11.5)
    if (!info) {
      textFitL(g, font, '· 비교 정보를 불러오지 못했습니다.', x0 + 12 + hw + 6, y0 + 18, 11.2, w - 24 - hw - 6, T(176, 184, 197, 0.92), false, 0.82)
      textL(g, font, '장착 중 장비와 자동으로 비교합니다.', x0 + 12, y0 + 50, 11.2, T(176, 184, 197, 0.85), false)
      return
    }
    var b = info.block
    var status = String(b.status || '')
    var right = String(b.right || '')
    if (right) textFitL(g, font, '· ' + right, x0 + 12 + hw + 6, y0 + 18, 11.2, w - 24 - hw - 6, T(176, 184, 197, 0.92), false, 0.82)
    var mainLabel = mainStatLabelOf(e)
    var eqRow = (status === 'compare' || status === 'same')
    var row = mainRowOf(b, info.isArmor)
    var rowRightReserve = 0
    if (eqRow) {
      box(g, 'well11', x0 + 12, y0 + 30, 26, 26, argb(14, 255, 255, 255), argb(26, 255, 255, 255))
      if (info.eqId) drawItemAt(g, info.eqId, x0 + 25, y0 + 43, 22)
      var eqStatTxt = ''
      if (info.eqVal !== null) {
        if (info.isArmor) eqStatTxt = '방어력 +' + CORE.numText(info.eqVal)
        else eqStatTxt = '공격력 ' + CORE.statText(info.eqVal)
      }
      var eqStatW = eqStatTxt ? twOf(font, eqStatTxt, 11.5) : 0
      textL(g, font, '장착 중', x0 + 46, y0 + 43, 10.5, T(176, 184, 197, 0.9), false)
      var lw0 = twOf(font, '장착 중 ', 10.5)
      var nameMax = (x1 - 12) - (x0 + 46 + lw0) - eqStatW - 8
      if (nameMax < 30) nameMax = 30
      var eqName = String(b.equippedName || '')
      if (eqName) textFitL(g, font, eqName, x0 + 46 + lw0, y0 + 43, 11.8, nameMax, T(245, 247, 250, 0.92), false, 0.78)
      if (eqStatTxt) textR(g, font, eqStatTxt, x1 - 12, y0 + 43, 11.5, T(176, 184, 197, 0.92), false)
    } else {
      var emptyTxt = (status === 'same') ? '장착 중인 장비와 동일' : (status === 'noDiff' ? '장착한 장비와 차이 없음' : '장착 중 없음')
      textL(g, font, emptyTxt, x0 + 12, y0 + 43, 11.5, T(176, 184, 197, 0.9), false)
    }
    fillRect(g, x0 + 12, y0 + 62, w - 24, 1, T(255, 255, 255, 0.08))
    // 증감 줄
    var col = MUTED
    var arrow = ''
    var valTxt = ''
    var dir = 0
    var deltaLabel = row && row.label ? String(row.label) : mainLabel
    if (row) {
      dir = Number(row.dir) > 0 ? 1 : -1
      col = dir > 0 ? EMERALD_HI : RED
      arrow = dir > 0 ? '▲' : '▼'
      valTxt = String(row.value === undefined || row.value === null ? '' : row.value)
    }
    textL(g, font, deltaLabel, x0 + 12, y0 + 74, 12.5, dir === 0 ? MUTED : col, false)
    if (dir !== 0) {
      textL(g, font, arrow, x0 + 20 + twOf(font, deltaLabel, 12.5), y0 + 74, 11, col, false)
      textL(g, font, valTxt, x0 + 20 + twOf(font, deltaLabel, 12.5) + twOf(font, arrow, 11) + 5, y0 + 74, 12.8, col, false)
    } else {
      var sameTxt = (status === 'same') ? '현재와 동일' : '변화 없음'
      textL(g, font, sameTxt, x0 + 20 + twOf(font, deltaLabel, 12.5), y0 + 74, 11.5, MUTED, false)
    }
    // 오른쪽 — 구매 시 스탯 변화
    var noteTxt = ''
    if (info.eqVal !== null && info.newVal !== null && Math.abs(info.newVal - info.eqVal) > 0.0001) {
      noteTxt = '구매 시 ' + mainLabel + ' ' + fmtStat(e, info.eqVal) + ' → ' + fmtStat(e, info.newVal)
    } else if (status === 'same' || status === 'noDiff' || dir === 0) {
      noteTxt = '현재와 동일'
    }
    if (noteTxt) {
      var leftEnd = x0 + 20 + twOf(font, deltaLabel, 12.5) + 40
      var rightMax = (x1 - 12) - leftEnd
      if (rightMax < 60) rightMax = 60
      textFitR(g, font, noteTxt, x1 - 12, y0 + 74, 10.8, rightMax, MUTED, false, 0.74)
    }
  }
  // 방어구 세트 효과 한 줄 — 왼쪽 라벨(2세트/4세트) + 오른쪽 효과 문구(폭에 맞춰 줄임 · 겹침 0)
  function drawArmorSetLine(g, font, label, value, y) {
    var lc = (label === '2세트') ? EMERALD_HI : GOLD_HI
    textL(g, font, label, DX0, y, 11.5, lc, false)
    var lw = twOf(font, label, 11.5)
    var vx = DX0 + lw + 9
    var vMax = DX1 - vx
    if (!value) {
      textL(g, font, '—', vx, y, 11.5, FAINT, false)
      return
    }
    textFitL(g, font, value, vx, y, 11.5, vMax, T(245, 247, 250, 0.95), false, 0.72)
  }
  function drawDetailEquipment(g, font, e) {
    var rar = e.rarity
    drawShowcase(g, e, DX0, DP_Y + 12, DW, 124, 96)
    drawChip(g, font, DX0 + 10, DP_Y + 28, 22, String(e.badge || ''), '', false)
    var d0 = detailOf(e)
    drawChip(g, font, DX1 - 10, DP_Y + 28, 22, String(d0.rarityLabel || '') + ' ' + String(CORE.RARITY_STARS[e.rarity] || ''), rar, true)
    textFitL(g, font, String(e.name || ''), DX0, DP_Y + 160, 24, DW, rarCol(rar), false, 0.8)
    textFitL(g, font, String(d0.tag || ''), DX0, DP_Y + 186, 12, DW, T(176, 184, 197, 0.92), false, 0.82)
    fillRect(g, DX0, DP_Y + 204, DW, 1, T(255, 255, 255, 0.10))
    var y = DP_Y + 228
    var i
    if (e.shop === 'armor') {
      textL(g, font, '방어력', DX0, y, 12.5, T(176, 184, 197, 0.95), false)
      textR(g, font, '+' + CORE.numText(e.def), DX1, y - 1, 26, EMERALD_HI, false)
      y += 28
      var jl = (e.job === 'common') ? '공용' : String(e.jobLabel || CORE.JOB_LABEL[e.job] || '')
      textL(g, font, jl + ' 세트 합계', DX0, y, 12, T(176, 184, 197, 0.92), false)
      textR(g, font, CORE.numText(e.setDef), DX1, y, 13.5, T(245, 247, 250, 0.95), false)
      y += 21
      var b2 = String(e.setBonus2 || '')
      var b4 = String(e.setBonus4 || '')
      if (b2 || b4) {
        drawArmorSetLine(g, font, '2세트', b2, y)
        y += 17
        drawArmorSetLine(g, font, '4세트', b4, y)
      } else {
        textL(g, font, '세트 보너스', DX0, y, 12, T(176, 184, 197, 0.92), false)
        textR(g, font, '—', DX1, y, 13, FAINT, false)
      }
    } else {
      var ai = CORE.atkInfo(e)
      var mainLabel = ai.ranged ? '원거리 공격력' : '공격력'
      textL(g, font, mainLabel, DX0, y, 12.5, T(176, 184, 197, 0.95), false)
      textR(g, font, CORE.statText(ai.value), DX1, y - 1, 26, EMERALD_HI, false)
      y += 30
      var sp = CORE.speedOf(e)
      textL(g, font, '공격 속도', DX0, y, 12, T(176, 184, 197, 0.92), false)
      textR(g, font, sp > 0 ? (CORE.statText(sp) + '회/초') : '—', DX1, y, 13.5, T(245, 247, 250, 0.95), false)
      y += 22
      textL(g, font, '등급', DX0, y, 12, T(176, 184, 197, 0.92), false)
      textFitR(g, font, String(d0.rarityLabel || '') + ' ' + String(CORE.RARITY_STARS[e.rarity] || ''), DX1, y, 13, 200, rarCol(rar), false, 0.82)
    }
    drawCompareBlock(g, font, e, DX0, DX1, DP_Y + 308)
    // 설명 — 부위까지 담은 구조화 flavor (2027-01-01 수정 ②)
    var lines = wrapLines(font, String(e.flavor || ''), DW, 11.2, 3)
    for (i = 0; i < lines.length; i++) {
      textFitL(g, font, lines[i], DX0, 656 + i * 16, 11.2, DW, T(176, 184, 197, 0.9), false, 0.86)
    }
    // 가격 · 구매
    var price = Math.floor(Number(e.price) || 0)
    var ok = st.balance >= price
    drawPriceBlock(g, font, DX0, DX1, PRICE_DIV_Y, '가격', CORE.won(price), 21,
      CORE.won(Math.max(0, st.balance - price)), '− ' + CORE.won(price), ok, '')
    if (ok) drawBuyButton(g, font, '구매하기', ' · ' + CORE.won(price), true)
    else drawBuyButton(g, font, '잔액 부족', ' (필요: ' + CORE.won(price) + ')', false)
    clickPool.push({ x: DX0, y: BUY_Y, w: DW, h: BUY_H, kind: 'buy', arg: e.id })
  }
  // ── 잡화 효과 설명 카드 (2027-01-02 · 개선 38번) ─────────────────
  //   실제 서버 수치(RpgShop_Shared_v1.js generalEffectCard)를 RS-A 모노 다크 글래스 카드로 그린다.
  //   accent 색: 체력=에메랄드 · 마나=스카이 · 비약=골드 · 초기화권=바이올렛
  function genAccentRgb(accent) {
    if (accent === 'heal') return [52, 211, 153]
    if (accent === 'mana') return [124, 183, 255]
    if (accent === 'tonic') return [240, 200, 120]
    return [216, 166, 255]
  }
  function drawGeneralEffectCard(g, font, card, y0) {
    if (!card) return
    var x0 = DX0
    var w = DW
    var h = 124
    var ac = genAccentRgb(card.accent)
    box(g, 'glassSoft', x0, y0, w, h, argb(10, 255, 255, 255), argb(26, 255, 255, 255))
    if (!txNine(g, 'fillTint', x0, y0, w, h, ac[0] / 255, ac[1] / 255, ac[2] / 255, 0.07)) fillRect(g, x0, y0, w, h, T(ac[0], ac[1], ac[2], 0.07))
    if (!txNine(g, 'ringRar', x0, y0, w, h, ac[0] / 255, ac[1] / 255, ac[2] / 255, 0.42)) boxFallback(g, x0, y0, w, h, argb(0, 0, 0, 0), T(ac[0], ac[1], ac[2], 0.42))
    // 왼쪽 강조 띠 — 등급 띠와 같은 3px
    fillRect(g, x0 + 4, y0 + 14, 3, h - 28, argb(235, ac[0], ac[1], ac[2]))
    var tx = x0 + 15
    var tmax = w - 27
    // 제목(효과) · 보조 줄(쿨타임/소모)
    textFitL(g, font, String(card.headline || ''), tx, y0 + 19, 16.5, tmax, T(ac[0], ac[1], ac[2], 1), false, 0.78)
    textFitL(g, font, String(card.subline || ''), tx, y0 + 40, 11.5, tmax, T(176, 184, 197, 0.95), false, 0.8)
    fillRect(g, x0 + 13, y0 + 51, w - 26, 1, T(255, 255, 255, 0.10))
    var rows = card.rows || []
    var i, lw
    var labW = 0
    for (i = 0; i < rows.length; i++) {
      lw = twOf(font, String(rows[i].label || ''), 10.2)
      if (lw > labW) labW = lw
    }
    labW = Math.round(labW) + 10
    var vx = tx + labW
    var vmax = x0 + w - 12 - vx
    var step = rows.length > 4 ? 13.5 : 15.5
    for (i = 0; i < rows.length; i++) {
      var ry = y0 + 64 + i * step
      var isDesc = (String(rows[i].label || '') === '설명')
      textL(g, font, String(rows[i].label || ''), tx, ry, 10.2, T(176, 184, 197, 0.82), false)
      textFitL(g, font, String(rows[i].value || ''), vx, ry, 10.6, vmax, isDesc ? T(176, 184, 197, 0.92) : T(245, 247, 250, 0.94), false, 0.78)
    }
  }
  function drawDetailGeneral(g, font, e) {
    var rar = e.rarity
    drawShowcase(g, e, DX0, DP_Y + 12, DW, 150, 112)
    drawChip(g, font, DX0 + 10, DP_Y + 28, 22, String(e.badge || ''), '', false)
    var d0 = detailOf(e)
    drawChip(g, font, DX1 - 10, DP_Y + 28, 22, String(d0.rarityLabel || ''), rar, true)
    textFitL(g, font, String(e.name || ''), DX0, DP_Y + 184, 24, DW, rarCol(rar), false, 0.8)
    textFitL(g, font, String(d0.tag || ''), DX0, DP_Y + 210, 12, DW, T(176, 184, 197, 0.92), false, 0.82)
    fillRect(g, DX0, DP_Y + 228, DW, 1, T(255, 255, 255, 0.10))
    // 효과 설명 카드 — 실제 서버 수치 기준 (체력·마나 회복량 · 비약 지속/가산 · 쿨타임 · 사용처 · 조건)
    var card = (typeof CORE.generalEffectCard === 'function') ? CORE.generalEffectCard(e) : null
    drawGeneralEffectCard(g, font, card, DP_Y + 236)
    // 수량 ×1 / ×5 / ×10
    var qy = DP_Y + 378
    fillRect(g, DX0, qy - 14, DW, 1, T(255, 255, 255, 0.10))
    textL(g, font, '수량', DX0, qy + 6, 11, GOLD_HI, false)
    var perTxt = '개당 ' + CORE.won(e.price) + ' · 최대 ' + CORE.numText(CORE.MAX_QTY) + '개'
    textFitR(g, font, perTxt, DX1, qy + 6, 10.8, 250, T(176, 184, 197, 0.9), false, 0.8)
    var steps = CORE.QTY_STEPS
    var qx = DX0
    var qty = qtyNow()
    var i
    for (i = 0; i < steps.length; i++) {
      var n = Math.floor(Number(steps[i]) || 1)
      var lb = '×' + n
      var twQ = twOf(font, lb, 13.5)
      var wQ = Math.max(58, twQ + 36)
      var qOn = (n === qty)
      if (qOn) box(g, 'qtyOn', qx, qy + 20, wQ, 36, argb(250, 52, 211, 153), argb(153, 110, 231, 183))
      else box(g, 'qtyOff', qx, qy + 20, wQ, 36, argb(13, 255, 255, 255), argb(41, 255, 255, 255))
      textC(g, font, lb, qx + wQ / 2, qy + 37.5, 13.5, qOn ? DARK_TXT : T(245, 247, 250, 0.86), false)
      clickPool.push({ x: qx, y: qy + 20, w: wQ, h: 36, kind: 'qty', arg: String(n) })
      qx += wQ + 8
    }
    var total = Math.floor(Number(e.price) || 0) * qty
    var ty = qy + 70
    fillRect(g, DX0, ty - 8, DW, 1, T(255, 255, 255, 0.10))
    textL(g, font, '합계', DX0, ty + 12, 10.5, T(176, 184, 197, 0.9), false)
    textR(g, font, '구매 후 잔액', DX1, ty + 12, 10.5, T(176, 184, 197, 0.9), false)
    drawMoneyIcon(g, DX0 + 12, ty + 42, 20)
    var ok = st.balance >= total
    var twT = textFitL(g, font, CORE.won(total), DX0 + 26, ty + 40, 23, 150, GOLD_HI, false, 0.78)
    var noteTxt = CORE.won(e.price) + ' × ' + qty
    var noteX = DX0 + 26 + twT + 10
    textFitL(g, font, noteTxt, noteX, ty + 44, 11, 130, T(176, 184, 197, 0.88), false, 0.78)
    var balCol = ok ? T(245, 247, 250, 0.9) : RED
    textFitR(g, font, CORE.won(Math.max(0, st.balance - total)), DX1, ty + 40, 13, 190, balCol, false, 0.78)
    textFitR(g, font, '− ' + CORE.won(total), DX1, ty + 58, 10.5, 190, ok ? FAINT : T(255, 122, 112, 0.95), false, 0.78)
    if (ok) {
      var bl = (qty === 1) ? '구매하기' : (qty + '개 구매')
      drawBuyButton(g, font, bl, ' · ' + CORE.won(total), true)
    } else {
      drawBuyButton(g, font, '잔액 부족', ' (필요: ' + CORE.won(total) + ')', false)
    }
    clickPool.push({ x: DX0, y: BUY_Y, w: DW, h: BUY_H, kind: 'buy', arg: e.id })
  }
  function drawDetailPanel(g, font, mx, my) {
    box(g, 'panel', DP_X, DP_Y, DP_W, DP_H, argb(214, 13, 15, 19), argb(46, 255, 255, 255))
    var e = entryOf(st.selId)
    if (!e) {
      textC(g, font, '상품을 선택하세요', DP_X + DP_W / 2, DP_Y + DP_H / 2 - 10, 15, T(176, 184, 197, 0.92), false)
      textC(g, font, '왼쪽 카드를 누르면 여기에 표시됩니다', DP_X + DP_W / 2, DP_Y + DP_H / 2 + 12, 12, FAINT, false)
      return
    }
    if (e.shop === 'general') drawDetailGeneral(g, font, e)
    else drawDetailEquipment(g, font, e)
  }
  // 하단 — ESC 키캡 + 안내 (서버 sync 결과가 있으면 그 메시지)
  function drawFooter(g, font) {
    if (st.hasStatus && st.status) {
      var scol = st.statusOk ? EMERALD_HI : RED
      txNine(g, 'fillTint', 24, FOOT_Y - 9, 7, 7, ((scol >> 16) & 255) / 255, ((scol >> 8) & 255) / 255, (scol & 255) / 255, 0.95)
      textFitL(g, font, String(st.status), 24, FOOT_Y, 12.5, GW - 48, scol, false, 0.78)
      return
    }
    var parts
    if (isGeneral()) {
      parts = ['ESC', '닫기', '좌클릭 = 상품 선택', '수량 ×1 / ×5 / ×10 · 최대 10개', '인벤이 가득 차면 초과분은 우편함으로 발송']
    } else {
      parts = ['ESC', '닫기', '좌클릭 = 상품 선택', '상단 직업 탭으로 전사·도적·궁수·법사·잡화 전환', '같은 부위 장착 장비와 자동 비교 · 우측 [구매하기]로 결제']
    }
    var cur = 24
    var i
    for (i = 0; i < parts.length; i++) {
      var t = String(parts[i])
      if (i === 0) {
        var kw = twOf(font, t, 10.5) + 20
        box(g, 'chipOff', cur, FOOT_Y - 11, kw, 22, argb(31, 255, 255, 255), argb(61, 255, 255, 255))
        textC(g, font, t, cur + kw / 2, FOOT_Y - 0.5, 10.5, T(240, 244, 250, 0.95), false)
        cur += kw + 8
      } else {
        var dw0 = twOf(font, '·', 13)
        textL(g, font, '·', cur, FOOT_Y - 1, 13, T(146, 155, 170, 0.9), false)
        cur += dw0 + 6
        var wT = textFitL(g, font, t, cur, FOOT_Y - 1, 12.5, GW - 24 - cur, T(176, 184, 197, 0.92), false, 0.8)
        cur += (wT || twOf(font, t, 12.5)) + 12
      }
    }
  }

  function renderAll(g, font, L, mx, my) {
    clickPool = []
    syncSelection()
    drawBackdrop(g)
    drawWindow(g)
    drawBrandPill(g, font)
    drawCloseBtn(g, font, mx, my)
    drawDock(g, font, mx, my)
    drawHeader(g, font)
    drawJobTabs(g, font, mx, my)
    drawSubbar(g, font, mx, my)
    if (isGeneral()) drawGeneralGrid(g, font, mx, my)
    else drawJobGrid(g, font, mx, my)
    drawDetailPanel(g, font, mx, my)
    drawFooter(g, font)
  }

  // ══════════════════════════════════════════════════════════════
  // 10. 화면 클래스
  // ══════════════════════════════════════════════════════════════
  function makeScreen() {
    var scr = new JavaAdapter(McScreen, {
      init() { this.super$init() },
      renderBackground(g, mx, my, partialTick) {},
      render(g, mx, my, partialTick) {
        try {
          this.super$renderBackground(g, mx, my, partialTick)
        } catch (eBg) {}
        var font = this.font
        var sw = 0
        var sh = 0
        try { sw = Number(this.width) } catch (eW) { sw = 0 }
        try { sh = Number(this.height) } catch (eH) { sh = 0 }
        if (!sw || !sh) {
          try { sw = mc.getWindow().getGuiScaledWidth(); sh = mc.getWindow().getGuiScaledHeight() } catch (eW2) {}
        }
        if (!sw || !sh) return
        var L = layout(sw, sh)
        var k = L.k
        var vmx = (mx - L.ox) / k
        var vmy = (my - L.oy) / k
        var pushed = false
        try {
          g.pose().pushPose()
          pushed = true
          g.pose().translate(L.ox, L.oy, 0)
          if (k !== 1) g.pose().scale(k, k, 1)
          renderAll(g, font, L, vmx, vmy)
        } catch (eP) {
          try { console.error(TAG + ' 그리기 오류: ' + eP) } catch (eP0) {}
        } finally {
          if (pushed) { try { g.pose().popPose() } catch (eP2) {} }
        }
      },
      mouseClicked(mx, my, button) {
        try {
          if (this.super$mouseClicked(mx, my, button)) return true
          if (button !== 0) return false
          var L = layout(this.width, this.height)
          var vx = (mx - L.ox) / L.k
          var vy = (my - L.oy) / L.k
          if (vx < 0 || vy < 0 || vx > GW || vy > GH) return false
          for (var i = clickPool.length - 1; i >= 0; i--) {
            var a = clickPool[i]
            if (!hit(vx, vy, a.x, a.y, a.w, a.h)) continue
            handleClick(a.kind, a.arg)
            return true
          }
          // 창 바깥 빈 곳 — 닫지 않는다(실수 방지)
          return true
        } catch (e) {
          try { console.error(TAG + ' 클릭 오류: ' + e) } catch (e2) {}
          return true
        }
      },
      mouseScrolled(mx, my, scrollX, scrollY) {
        // 2027-01-01 페이지네이션 — 휠 아래(-)/위(+) 로 페이지 넘김 (여러 페이지일 때만)
        try {
          if (!isGeneral() && scrollY) {
            var info = jobPageInfo()
            if (info.pages > 1) {
              handleClick('page', scrollY < 0 ? 'next' : 'prev')
              return true
            }
          }
        } catch (eSc) {}
        try {
          if (this.super$mouseScrolled) return this.super$mouseScrolled(mx, my, scrollX, scrollY)
        } catch (e) {}
        return false
      },
      keyPressed(keyCode, scanCode, modifiers) {
        try {
          if (keyCode === 256) { handleClick('close'); return true }
          if (keyCode === 69) { handleClick('close'); return true }
          return this.super$keyPressed(keyCode, scanCode, modifiers)
        } catch (e) { return true }
      },
      isPauseScreen() { return false },
      removed() {
        try {
          if (currentScreen === this) {
            currentScreen = null
            st.open = false
            st.hoverId = ''
            st.hoverClose = false
          }
        } catch (e) {}
      }
    }, Text.of('모험 상점'))
    return scr
  }
  function openScreen() {
    st.open = true
    if (currentScreen && mc.screen === currentScreen) return true
    try {
      currentScreen = makeScreen()
      mc.setScreen(currentScreen)
      return true
    } catch (e) {
      try { console.error(TAG + ' 화면 열기 실패: ' + e) } catch (e2) {}
      st.open = false
      return false
    }
  }
  // 탭 클릭 → 서버에 열기 요청 (rpgshop:req) · 서버 rpgshop:open 이 오면 화면을 연다
  function requestOpen() {
    if (!isAdventureDimNow()) return false
    try { if (mc.player) mc.player.sendData(CH.REQ, {}) } catch (e0) { return false }
    try { if (currentScreen && mc.screen === currentScreen) closeScreenNow() } catch (e1) {}
    return true
  }

  // ══════════════════════════════════════════════════════════════
  // 11. 패킷 · 틱
  // ══════════════════════════════════════════════════════════════
  try {
    NetworkEvents.dataReceived(CH.OPEN, function (event) {
      try {
        var d = null
        try { d = event.data } catch (e0) { d = null }
        var msg = nbtStr(d, 'msg')
        st.balance = Math.max(0, nbtNum(d, 'balance'))
        resetForOpen(msg)
        syncSelection()
        openScreen()
      } catch (e) { try { console.error(TAG + CH.OPEN + ' 처리 실패: ' + e) } catch (e2) {} }
    })
  } catch (eNet) { console.error(TAG + CH.OPEN + ' 수신기 등록 실패: ' + eNet) }

  try {
    NetworkEvents.dataReceived(CH.SYNC, function (event) {
      try {
        var d2 = null
        try { d2 = event.data } catch (e0) { d2 = null }
        st.balance = Math.max(0, nbtNum(d2, 'balance'))
        st.status = nbtStr(d2, 'msg')
        st.hasStatus = !!st.status
        st.statusOk = nbtNum(d2, 'ok') > 0
        sound(st.statusOk ? 'UI_BUTTON_CLICK' : 'VILLAGER_NO', st.statusOk ? 1.3 : 0.9)
      } catch (e) { try { console.error(TAG + CH.SYNC + ' 처리 실패: ' + e) } catch (e2) {} }
    })
  } catch (eNet2) { console.error(TAG + CH.SYNC + ' 수신기 등록 실패: ' + eNet2) }

  try {
    if (typeof ClientEvents !== 'undefined' && ClientEvents && typeof ClientEvents.tick === 'function') {
      ClientEvents.tick(function (event) {
        if (!currentScreen) return
        if (mc.screen !== currentScreen) {
          currentScreen = null
          st.open = false
          st.hoverId = ''
          st.hoverClose = false
        }
      })
    }
  } catch (eTick) {}

  // ══════════════════════════════════════════════════════════════
  // 12. QA · 미리보기용 참조
  // ══════════════════════════════════════════════════════════════
  CORE.cli = {
    state: st,
    layout: layout,
    openScreen: openScreen,
    closeScreenNow: closeScreenNow,
    handleClick: handleClick,
    requestOpen: requestOpen,
    isOpen: function () { return !!(currentScreen && mc.screen === currentScreen) },
    screen: function () { return currentScreen },
    clicks: function () { return clickPool.slice() },
    entries: entriesNow,
    pageInfo: function () { return isGeneral() ? { all: [], pages: 1, page: 0, total: 0 } : jobPageInfo() },
    resetCaches: function () { detailCache = {}; itemCache = {} },
    boxes: {
      W: GW, H: GH, WIN_X: WIN_X, WIN_Y: WIN_Y, WIN_W: WIN_W, WIN_H: WIN_H,
      DP_X: DP_X, DP_Y: DP_Y, DP_W: DP_W, DP_H: DP_H, BUY_Y: BUY_Y, BUY_H: BUY_H
    }
  }

  console.info(TAG + '클라이언트 준비 완료 — 모험 상점 RS-A (모노 다크 글래스 · 1600×900 · 5직업 탭 · 통합 136종 · 6줄 페이지네이션 · 텍스처 shop_rsa)')
})()
