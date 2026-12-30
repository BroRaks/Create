// kubejs/client_scripts/RpgShop_Client_v1.js
// 🏪 RRPG 상인 상점 — 클라이언트 UI v2 (2026-12-25)
//   필요: startup_scripts/RpgShop_Shared_v1.js · server_scripts/RpgShop_Server_v1.js
//
// ── 무엇을 하나 ────────────────────────────────────────────────────
//   모험가 마을 상인 3명(무기 · 갑옷 · 잡화)의 **RRPG 전용 상인 상점 창** — 생활 상점(Shop_Client_v21)과
//   완전히 분리된 자기 스크립트지만, **모양은 생활 월드 상점과 한 벌**이다 (2026-12-25 형락님 지시
//   "상점모양 생활월드처럼").
//
//   · 설계 584 × 340 (shop_parchment/window.png 9조각 창) + 왼쪽 8탭 생활 독(48px · '상점' 탭 활성)
//     화면에 맞게 통째로 스케일 (shopLayout — 생활 상점과 같은 식)
//   · 위 칸: 동전주머니 아이콘 + 상점 이름('무기 상인' / '갑옷 상인' / '잡화 상인') + 잔액 판(원) + [✕]
//   · 가로 탭(생활 상점 '상점/장바구니/거래기록' 자리): 직업 탭(전체·전사·도적·궁수·법사)
//     잡화는 전체 · 포션 · 초기화권
//   · 그 아래 한 줄(생활 상점 카테고리 줄 자리): 갑옷은 부위 필터(전체·투구·갑옷·바지·신발),
//     무기·잡화는 생활 상점 잡화상인처럼 세이지 안내 띠
//   · 격자: 카드 4열 × 3행 (생활 상점 카드 틀 · 아이콘 홈 · 이름(등급 색) · 무제한 칩 · 가격)
//     고른 카드는 '선택' 테두리, 호버 카드는 '호버' 테두리 + 툴팁
//   · 페이지: 아래 줄 < 1 / 3 > · 마우스 휠로도 페이지 넘김 · 오른쪽에 'N종'
//   · 오른쪽 상세 패널: 전시대(큰 아이콘) · 세이지 이름 리본 · 전용 직업/레벨 · 능력치 · 설명
//     · 정보 격자(가격/합계/보유/상태/등급/분류) · 잡화 수량 [×1][×5][×10] · [구매하기 · N원]
//     잔액이 모자라면 빨간 [잔액 부족] 버튼 (눌러도 패킷을 보내지 않는다)
//   · 아래 상태 줄: 서버 rpgshop:sync 결과/안내 칩 (생활 상점과 같은 칩) · ESC 닫기
//   · 호버 툴팁: **z = 400** 최상위 레이어 (생활 상점 툴팁과 같은 값) — 뒤쪽 상품 아이콘(z≈150)이
//     배경·글씨를 뚫고 올라오지 않는다. 툴팁 안 아이콘은 그 위 **z = 401** (2026-12-25 제보 수정).
//   · 헤더 오른쪽 'RRPG 전용 · …' 문구는 없앴다 (2026-12-25 지시).
//   · 구매: 클라 → 서버 'rpgshop:buy' { id, qty } · 서버 'rpgshop:sync' 로 잔액·결과 갱신
//   · 닫기: ESC · E · [✕] (바깥 클릭으로는 닫지 않는다 — 실수 방지)
//   · 왼쪽 생활 독의 다른 탭(캐릭터·능력치·…)은 생활 상점과 같이 Life_Client 탭 전환에 맡긴다.
//
//   Rhino 규칙: var 만 · 화살표/템플릿 금지 · 블록 안 var 금지 · global 새 키 대입 없음.
(function () {
  'use strict'

  var TAG = '[RRPG상점UI] '
  var CORE = (typeof global !== 'undefined' && global) ? global.RpgShop : null
  if (!CORE) {
    console.error(TAG + 'kubejs/startup_scripts/RpgShop_Shared_v1.js 가 없습니다. 파일을 넣고 게임을 "재시작"하세요.')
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
  var McSoundEvents = null
  try { McSoundEvents = Java.loadClass('net.minecraft.sounds.SoundEvents') } catch (e2) { McSoundEvents = null }
  var McSimpleSound = null
  try { McSimpleSound = Java.loadClass('net.minecraft.client.resources.sounds.SimpleSoundInstance') } catch (e3) { McSimpleSound = null }

  // ══════════════════════════════════════════════════════════════
  // 0. 설계 치수 · 팔레트 · 텍스처 (생활 상점 Shop_Client_v21 과 같은 값)
  // ══════════════════════════════════════════════════════════════
  var WIN_W = 584
  var WIN_H = 340
  var PAD = 12
  var COLS = 4
  var ROWS = 3
  var GRID_GAP = 3
  // 툴팁은 생활 상점과 같은 최상위 z. 아이콘은 그 위 (뒤쪽 상품 아이콘 z≈150 이 못 뚫는다)
  var TOOLTIP_Z = 400
  var TOOLTIP_ICON_Z = 401
  var BIG_ITEM_Z = 120

  // 왼쪽 8탭 생활 독 — Life_Client_v19 · Shop_Client_v21 과 같은 목록
  var TAB_W = 48
  var TAB_H = 28
  var TAB_GAP = 2
  var TAB_STEP = TAB_H + TAB_GAP
  var DOCK_TOP = 14
  var DOCK_BOTTOM = 14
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

  // 다크 베이지 & 올리브 팔레트 (Shop_Client_v21 TH 와 같은 값)
  var TH = {
    ink: (0xFF2E2A22 | 0),
    inkSoft: (0xFF57503F | 0),
    inkFaint: (0xFF7A7260 | 0),
    inkGold: (0xFF6E5A2C | 0),
    inkGoldHi: (0xFF8A6D2F | 0),
    inkGreen: (0xFF4E6E42 | 0),
    inkRed: (0xFFA8433A | 0),
    inkBlue: (0xFF3E5F7A | 0),
    inkPurple: (0xFF6A3E8E | 0),
    cream: (0xFFF4F1EA | 0),
    creamHi: (0xFFF4F1EA | 0),
    creamDim: (0xFFD6CEBC | 0),
    wood: (0xFFC5B9A1 | 0),
    woodHi: (0xFFD6CCB7 | 0),
    woodDark: (0xFFB3A68D | 0),
    brass: (0xFF8C7A54 | 0),
    brassHi: (0xFFCDBE9C | 0),
    brassDark: (0xFF5E523E | 0),
    paper: (0xFFC8BCA4 | 0),
    paperHi: (0xFFD2C8B3 | 0),
    paperEdge: (0xFF6E6654 | 0),
    paperShade: (0xFFAFA38B | 0),
    card: (0xFFD0C5AF | 0),
    cardHi: (0xFFD6CCB7 | 0),
    sage: (0xFF506B3E | 0),
    sageHi: (0xFF92B27A | 0),
    sageDk: (0xFF33462A | 0),
    terra: (0xFFB8968A | 0),
    terraDk: (0xFF8E6C60 | 0),
    offwhite: (0xFFF4F1EA | 0),
    emerald: (0xFF4E6E42 | 0),
    emeraldHi: (0xFFB5CC9E | 0),
    emeraldDk: (0xFF3F5B36 | 0),
    ruby: (0xFFC0524A | 0),
    rubyHi: (0xFFE89089 | 0),
    shade: (0x331A1812 | 0),
    glow: (0x405D7E4F | 0),
    hi: (0x55FFF7E8 | 0)
  }

  // 텍스처 — 생활 상점과 같은 파일 (하나라도 없으면 그 부분만 fill 그리기로 자동 폴백)
  var TEX = {
    frame: 'kubejs:textures/gui/life_parchment/frame.png',
    widgets: 'kubejs:textures/gui/life_parchment/widgets.png',
    icons: 'kubejs:textures/gui/life_parchment/icons.png',
    window: 'kubejs:textures/gui/shop_parchment/window.png',
    swidgets: 'kubejs:textures/gui/shop_parchment/widgets.png',
    showcase: 'kubejs:textures/gui/shop_parchment/showcase.png',
    money: 'kubejs:textures/gui/money_won.png'
  }
  var TEX_SIZE = {
    frame: [256, 256],
    widgets: [256, 128],
    icons: [384, 240],
    window: [584, 340],
    swidgets: [256, 64],
    showcase: [468, 348],
    money: [32, 32]
  }
  // 9조각 판 — [x, y, 모서리c, 변e]
  var N9 = {
    win: [0, 0, 12, 16],
    card: [44, 0, 8, 8],
    cardHi: [72, 0, 8, 8],
    well: [100, 0, 4, 6],
    wellHot: [118, 0, 4, 6],
    chip: [136, 0, 5, 6],
    shadow: [156, 0, 14, 8]
  }
  // 생활 위젯 (life_parchment/widgets.png) — 9조각 [x, y, c, e] · 고정 [x, y, w, h]
  var WG = {
    btn_mint_normal: [0, 0, 4, 6], btn_mint_hover: [16, 0, 4, 6], btn_mint_disabled: [32, 0, 4, 6],
    btn_glass_normal: [0, 16, 4, 6], btn_glass_hover: [16, 16, 4, 6], btn_glass_disabled: [32, 16, 4, 6],
    btn_ghost_normal: [0, 32, 4, 6], btn_ghost_hover: [16, 32, 4, 6], btn_ghost_disabled: [32, 32, 4, 6],
    chip: [48, 0, 5, 6], chipMint: [66, 0, 5, 6], chipDark: [84, 0, 5, 6],
    barTrack: [48, 18, 2, 6], barMint: [60, 18, 2, 6], barGold: [72, 18, 2, 6], barRed: [84, 18, 2, 6],
    tab_off: [0, 52, 6, 8], tab_on: [44, 52, 6, 8], tab_hover: [88, 52, 6, 8],
    node_off: [0, 80, 18, 18], node_on: [20, 80, 18, 18], node_done: [40, 80, 18, 18],
    close0: [60, 80, 14, 14], close1: [76, 80, 14, 14]
  }
  // 상점 전용 위젯 (shop_parchment/widgets.png)
  var SW = {
    btn_terra_normal: [0, 0, 4, 6], btn_terra_hover: [16, 0, 4, 6], btn_terra_disabled: [32, 0, 4, 6],
    field: [48, 0, 4, 6],
    chipTerra: [64, 0, 5, 6],
    card_hov: [84, 0, 8, 8],
    card_sel: [112, 0, 8, 8]
  }
  // 48x48 컬러 아이콘 (life_parchment/icons.png) — 8열 × 5행
  var ICON_CELL = 48
  var IC = {
    knight: [0, 192, 48, 48], map: [144, 0, 48, 48],
    coinbag: [96, 0, 48, 48], sprout: [48, 0, 48, 48], party: [192, 0, 48, 48],
    crest: [240, 0, 48, 48], gear: [288, 0, 48, 48], coin: [336, 0, 48, 48],
    calendar: [240, 96, 48, 48], crown: [288, 96, 48, 48], scales: [336, 96, 48, 48],
    mail: [0, 144, 48, 48], check: [144, 96, 48, 48], lock: [96, 96, 48, 48],
    arrow: [48, 96, 48, 48], book: [192, 96, 48, 48], skill: [288, 192, 48, 48]
  }

  // 카드 배지(등급별 작은 리본) 색 — 생활 상점의 인기/추천 태그 자리
  var TAG_STYLE = {
    common: { fill: (0xFFE6DDC8 | 0), border: (0xFF8C836E | 0), text: (0xFF57503F | 0) },
    uncommon: { fill: (0xFFE2EAD6 | 0), border: (0xFF506B3E | 0), text: (0xFF3A5330 | 0) },
    rare: { fill: (0xFFDCE8F2 | 0), border: (0xFF3E6A92 | 0), text: (0xFF2B527A | 0) },
    epic: { fill: (0xFFEFE0F5 | 0), border: (0xFF7A3FA8 | 0), text: (0xFF5E2E86 | 0) }
  }
  function tagStyleOf(r) {
    var s = TAG_STYLE[String(r || 'common')]
    return s || TAG_STYLE.common
  }
  function rarityHex(rarity) {
    if (rarity === 'epic') return (0xFF7A3FA8 | 0)
    if (rarity === 'rare') return (0xFF0E6FA8 | 0)
    if (rarity === 'uncommon') return (0xFF4E6E42 | 0)
    return (0xFF2E2A22 | 0)
  }

  var st = {
    open: false, shop: 'weapon', tab: 'all', part: 'all', qty: 1, page: 0,
    selId: '', hoverId: '', hoverClose: false, hoverTab: '',
    balance: 0, status: '', statusOk: true, hasStatus: false
  }
  var currentScreen = null
  var clickPool = []
  var itemCache = {}
  var detailCache = {}
  var LAY = null
  var lastTip = null
  var widthCache = {}
  var widthFont = null

  // ══════════════════════════════════════════════════════════════
  // 1. 그리기 기본
  // ══════════════════════════════════════════════════════════════
  function fillRect(g, x, y, w, h, col) {
    if (!(w > 0) || !(h > 0)) return
    try { g.fill(Math.round(x), Math.round(y), Math.round(x + w), Math.round(y + h), (col | 0)) } catch (e) {}
  }
  function drawBoxBorder(g, x, y, w, h, col) {
    var c = (col | 0)
    g.fill(x, y, x + w, y + 1, c)
    g.fill(x, y + h - 1, x + w, y + h, c)
    g.fill(x, y, x + 1, y + h, c)
    g.fill(x + w - 1, y, x + w, y + h, c)
  }
  // 세로 그라데이션 — fillGradient 없이도 어디서나 안전한 줄 채우기
  function vgrad(g, x, y, w, h, c0, c1) {
    if (!(w > 0) || !(h > 0)) return
    var r0 = (c0 >> 16) & 255, g0 = (c0 >> 8) & 255, b0 = c0 & 255
    var r1 = (c1 >> 16) & 255, g1 = (c1 >> 8) & 255, b1 = c1 & 255
    for (var i = 0; i < h; i++) {
      var t = h <= 1 ? 0 : i / (h - 1)
      var r = Math.round(r0 * (1 - t) + r1 * t)
      var gg = Math.round(g0 * (1 - t) + g1 * t)
      var b = Math.round(b0 * (1 - t) + b1 * t)
      fillRect(g, x, y + i, w, 1, (0xFF000000 | (r << 16) | (gg << 8) | b) | 0)
    }
  }
  var DRAW_STR_SIG = 'drawString(net.minecraft.client.gui.Font,java.lang.String,int,int,int,boolean)'
  function drawStr(g, font, text, x, y, color, shadow) {
    var s = String(text === undefined || text === null ? '' : text)
    if (!s) return
    var x0 = Math.round(x), y0 = Math.round(y), c = (color | 0), sh = !!shadow
    try {
      if (typeof g[DRAW_STR_SIG] === 'function') { g[DRAW_STR_SIG](font, s, x0, y0, c, sh); return }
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
    } catch (e) { drawStr(g, font, text, x, y, color, shadow) }
  }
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
  function drawCenterStr(g, font, text, cx, y, color, shadow) {
    var s = String(text === undefined || text === null ? '' : text)
    if (!s) return
    drawStr(g, font, s, Math.round(cx - font.width(s) / 2), y, color, shadow)
  }
  function drawRightStr(g, font, text, right, y, color, shadow) {
    var s = String(text === undefined || text === null ? '' : text)
    if (!s) return
    drawStr(g, font, s, Math.round(right - font.width(s)), y, color, shadow)
  }
  function fitText(font, text, maxW) {
    var s = String(text === undefined || text === null ? '' : text)
    if (!s) return ''
    try {
      if (font.width(s) <= maxW) return s
      var cut = String(font.plainSubstrByWidth(s, Math.max(0, maxW - font.width('..'))))
      return cut + '..'
    } catch (e) {
      var out = s
      while (out.length > 1 && textW(font, out + '..') > maxW) out = out.substring(0, out.length - 1)
      return out + '..'
    }
  }
  function fit(font, text, maxW) {
    var s = String(text === undefined || text === null ? '' : text)
    if (textW(font, s) <= maxW) return s
    var out = s
    while (out.length > 1 && textW(font, out + '…') > maxW) out = out.substring(0, out.length - 1)
    return out + '…'
  }
  function hit(mx, my, x, y, w, h) {
    return mx >= x && mx < x + w && my >= y && my < y + h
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
  function stackOf(id) {
    if (itemCache[id] !== undefined) return itemCache[id]
    var stk = null
    try { stk = Item.of(String(id)) } catch (e) { stk = null }
    if (stk && typeof stk.isEmpty === 'function') {
      try { if (stk.isEmpty()) stk = null } catch (e2) {}
    }
    itemCache[id] = stk
    return stk
  }
  // 아이템 아이콘 — pose z 를 zAdd 만큼 올려 그린다 (툴팁 안에서는 401 → 툴팁 z=400 위)
  function drawItemAt(g, id, cx, cy, scale, zAdd) {
    var stk = stackOf(id)
    if (!stk) return
    var sc = Number(scale) || 1
    var half = 8 * sc
    var pushed = false
    try {
      g.pose().pushPose()
      pushed = true
      g.pose().translate(cx - half, cy - half, Number(zAdd) || 0)
      if (sc !== 1) g.pose().scale(sc, sc, 1)
      g.renderItem(stk, 0, 0)
    } catch (e) {
    } finally {
      if (pushed) { try { g.pose().popPose() } catch (e2) {} }
    }
  }
  function wrap(font, text, maxW) {
    var out = []
    var paras = String(text === undefined || text === null ? '' : text).split('\n')
    for (var p = 0; p < paras.length; p++) {
      var s = paras[p]
      if (!s) continue
      var cur = ''
      for (var i = 0; i < s.length; i++) {
        var ch = s.charAt(i)
        if (cur && textW(font, cur + ch) > maxW) { out.push(cur); cur = '' }
        cur += ch
      }
      if (cur) out.push(cur)
    }
    return out
  }
  function wrapLines(font, text, maxW, maxLines) {
    var all = wrap(font, text, maxW)
    if (all.length > maxLines) {
      all = all.slice(0, maxLines)
      var last = String(all[maxLines - 1])
      all[maxLines - 1] = fit(font, last + '…', maxW)
    }
    return all
  }

  // ══════════════════════════════════════════════════════════════
  // 2. 텍스처 (Shop_Client_v21 과 같은 9조각 · 없으면 조용히 기본 그리기)
  // ══════════════════════════════════════════════════════════════
  var TX = { tried: false, ok: false, map: {}, n: 0 }
  function txRl(path) {
    try {
      var RL = Java.loadClass('net.minecraft.resources.ResourceLocation')
      try { return RL.fromNamespaceAndPath('kubejs', path) } catch (e1) {}
      try { return RL.parse('kubejs:' + path) } catch (e2) {}
      return null
    } catch (e) { return null }
  }
  function txInit() {
    if (TX.tried) return TX.ok
    TX.tried = true
    try {
      var mci = McMinecraft.getInstance()
      var rm = mci.getResourceManager()
      if (!rm) return false
      var any = false
      for (var k in TEX) {
        try {
          var p = String(TEX[k])
          if (p.indexOf('kubejs:') === 0) p = p.substring(7)
          var rl = txRl(p)
          if (!rl) continue
          var res = rm.getResource(rl)
          var present = !!(res && (typeof res.isPresent === 'function' ? res.isPresent() : true))
          if (present) { TX.map[k] = rl; any = true }
        } catch (e1) {}
      }
      TX.ok = any
      if (!any) console.info(TAG + '생활 상점 GUI 텍스처를 찾지 못해 기본 그리기로 표시합니다.')
      return any
    } catch (e) {
      TX.ok = false
      return false
    }
  }
  function txBlit(g, key, dx, dy, dw, dh, u, v, sw, sh) {
    if (!TX.tried) txInit()
    var rl = TX.map[key]
    var sz = TEX_SIZE[key]
    if (!rl || !sz) return false
    dx = Math.round(dx); dy = Math.round(dy)
    dw = Math.round(dw); dh = Math.round(dh)
    if (!(dw > 0) || !(dh > 0) || !(sw > 0) || !(sh > 0)) return true
    try {
      g.blit(rl, dx, dy, dw, dh, u, v, sw, sh, sz[0], sz[1])
      TX.n++
      return true
    } catch (e) {
      TX.ok = false
      TX.map = {}
      console.info(TAG + '텍스처 blit 실패 → 기본 그리기로 전환: ' + e)
      return false
    }
  }
  function txNineScale(g, key, reg, x, y, w, h) {
    if (!reg) return false
    if (!TX.tried) txInit()
    if (!TX.map[key]) return false
    var sx = reg[0], sy = reg[1], c = reg[2], e = reg[3]
    var full = 2 * c + e
    x = Math.round(x); y = Math.round(y); w = Math.round(w); h = Math.round(h)
    if (!(w > 0) || !(h > 0)) return true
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
  function txNineW(g, reg, x, y, w, h) { return txNineScale(g, 'widgets', reg, x, y, w, h) }
  function txNineS(g, reg, x, y, w, h) { return txNineScale(g, 'swidgets', reg, x, y, w, h) }
  function txSprite(g, key, reg, x, y, w, h) {
    if (!reg) return false
    return txBlit(g, key, x, y, w, h, reg[0], reg[1], reg[2], reg[3])
  }
  function txIcon(g, name, x, y, size) {
    var reg = IC[name]
    var s = size || 16
    if (!reg) return false
    return txBlit(g, 'icons', x, y, s, s, reg[0], reg[1], ICON_CELL, ICON_CELL)
  }
  function drawMoneyIcon(g, x, y, size) {
    var s = Math.max(6, Math.round(size || 9))
    if (txBlit(g, 'money', x, y, s, s, 0, 0, 32, 32)) return true
    drawCoinIcon(g, x, y)
    return false
  }
  function drawCoinIcon(g, x, y) {
    g.fill(x + 1, y, x + 4, y + 1, (0xFFC9902A | 0))
    g.fill(x, y + 1, x + 5, y + 6, (0xFFD6A22A | 0))
    g.fill(x + 1, y + 6, x + 4, y + 7, (0xFFC9902A | 0))
    g.fill(x + 1, y + 2, x + 3, y + 3, (0xFF8A5A00 | 0))
    g.fill(x + 3, y + 4, x + 5, y + 6, (0xFF8A6A1A | 0))
  }
  function compactMoney(n) {
    var v = Math.floor(Number(n) || 0)
    if (v >= 10000) {
      var tenK = v / 10000
      if (tenK >= 100) return String(Math.round(tenK)) + '만'
      var s = String(Math.round(v / 1000) / 10)
      if (s.length > 2 && s.substring(s.length - 2) === '.0') s = s.substring(0, s.length - 2)
      return s + '만'
    }
    return CORE.format(v)
  }
  // 값 칸이 좁으면 '12만원' 처럼 줄인다
  function fitMoney(font, txt, maxW) {
    var s = String(txt === undefined || txt === null ? '' : txt)
    if (font.width(s) <= maxW) return s
    var digits = s.replace(/[^0-9]/g, '')
    if (digits && s.indexOf('원') >= 0) {
      var n = Number(digits)
      if (isFinite(n) && n > 0) {
        var c = compactMoney(n) + '원'
        if (font.width(c) <= maxW) return c
        return fitText(font, c, maxW)
      }
    }
    return fitText(font, s, maxW)
  }

  // ══════════════════════════════════════════════════════════════
  // 3. 생활 상점 부품 — 창 · 카드 틀 · 버튼 · 칩 · 잔액 판 · 닫기 · 태그 · 독
  // ══════════════════════════════════════════════════════════════
  function drawWindow(g, x, y, w, h) {
    if (!txNineScale(g, 'frame', N9.shadow, x - 6, y - 5, w + 12, h + 14)) {
      try {
        g.fill(x + 2, y + 3, x + w + 2, y + h + 4, (0x55000000 | 0))
        g.fill(x + 1, y + 1, x + w + 1, y + h + 2, (0x33000000 | 0))
      } catch (e0) {}
    }
    if (txBlit(g, 'window', x, y, w, h, 0, 0, TEX_SIZE.window[0], TEX_SIZE.window[1])) {
      fillRect(g, x + 12, y + 3, w - 24, 1, (0x33FFF7E8 | 0))
      return
    }
    vgrad(g, x, y, w, h, (0xFFD6CCB7 | 0), (0xFFB8AC93 | 0))
    drawBoxBorder(g, x, y, w, h, (0xFF4A4232 | 0))
    drawBoxBorder(g, x + 2, y + 2, w - 4, h - 4, TH.paperEdge)
    fillRect(g, x + 10, y + 52, w - 20, h - 58, (0x18A09070 | 0))
  }
  function drawPaper(g, x, y, w, h) {
    if (!(w > 0) || !(h > 0)) return false
    if (txNineScale(g, 'frame', N9.cardHi, x, y, w, h)) return true
    vgrad(g, x, y, w, h, TH.cardHi, TH.card)
    drawBoxBorder(g, x, y, w, h, TH.paperEdge)
    return true
  }
  function drawSlotBox(g, x, y, w, h) {
    if (!(w > 0) || !(h > 0)) return
    if (txNineScale(g, 'frame', N9.well, x, y, w, h)) return
    fillRect(g, x, y, w, h, (0xFFBEB39C | 0))
    drawBoxBorder(g, x, y, w, h, TH.brassDark)
    drawBoxBorder(g, x + 1, y + 1, w - 2, h - 2, TH.brass)
  }
  function drawCardFrame(g, x, y, w, h, state) {
    var okTex = false
    if (state === 'sel') okTex = txNineS(g, SW.card_sel, x, y, w, h)
    else if (state === 'hov') okTex = txNineS(g, SW.card_hov, x, y, w, h)
    if (!okTex) okTex = txNineScale(g, 'frame', N9.cardHi, x, y, w, h)
    if (!okTex) {
      g.fill(x + 1, y + 1, x + w + 1, y + h + 1, (0x40000000 | 0))
      vgrad(g, x, y, w, h, TH.cardHi, TH.card)
      drawBoxBorder(g, x, y, w, h, TH.paperEdge)
      fillRect(g, x + 1, y + 1, w - 2, 1, (0x60FFFFFF | 0))
    }
    if (state === 'sel' && !TX.map.swidgets) {
      drawBoxBorder(g, x, y, w, h, TH.sage)
      drawBoxBorder(g, x - 1, y - 1, w + 2, h + 2, (0x88506B3E | 0))
      fillRect(g, x + 1, y + 1, w - 2, h - 2, (0x18506B3E | 0))
    } else if (state === 'hov' && !TX.map.swidgets) {
      drawBoxBorder(g, x, y, w, h, TH.brass)
    }
  }
  // 버튼 — kind: 'gold'(세이지) · 'dark'/'bronze'(베이지) · 'red'(테라코타)
  function drawButton(g, font, x, y, w, h, label, opt) {
    var o = opt || {}
    var kind = o.kind || 'dark'
    var active = o.active === false ? false : true
    var hovered = Boolean(o.hovered) && active
    var sage = (kind === 'gold')
    var terra = (kind === 'red')
    var toneBase = terra ? 'terra' : (sage ? 'mint' : 'glass')
    var stt = !active ? 'disabled' : (hovered ? 'hover' : 'normal')
    var reg = null
    var drew = false
    if (terra) {
      reg = SW['btn_terra_' + stt]
      if (reg) drew = txNineS(g, reg, x, y, w, h)
    } else {
      reg = WG['btn_' + toneBase + '_' + stt]
      if (reg) drew = txNineW(g, reg, x, y, w, h)
    }
    if (!drew) {
      var top = sage ? (0xFF688954 | 0) : (terra ? (0xFFCEACA0 | 0) : (0xFFD5CAB4 | 0))
      var bot = sage ? (0xFF3E582F | 0) : (terra ? (0xFF9E7E72 | 0) : (0xFFC2B69E | 0))
      if (!active) { top = (0xFFB6ADA0 | 0); bot = (0xFFA69E90 | 0) }
      g.fill(x + 1, y + 1, x + w + 1, y + h + 1, (0x30000000 | 0))
      vgrad(g, x, y, w, h, top, bot)
      drawBoxBorder(g, x, y, w, h, sage ? TH.sageDk : (terra ? (0xFF6C4E44 | 0) : TH.paperEdge))
      fillRect(g, x + 1, y + 1, w - 2, 1, (0x50FFFFFF | 0))
    }
    var light = !(sage || terra)
    var col = o.color !== undefined && o.color !== null ? (o.color | 0) : (light ? TH.ink : TH.offwhite)
    var shadow = o.shadow !== undefined && o.shadow !== null ? Boolean(o.shadow) : !light
    if (!active) { col = light ? TH.inkFaint : (0xFFE4DED2 | 0); shadow = false }
    var ty = y + Math.floor((h - 8) / 2)
    var txt = fitText(font, label, w - 3)
    if (o.align === 'left') drawStr(g, font, txt, x + 8, ty, col, shadow)
    else if (o.align === 'right') drawRightStr(g, font, txt, x + w - 7, ty, col, shadow)
    else drawCenterStr(g, font, txt, x + Math.floor(w / 2), ty, col, shadow)
    return drew
  }
  function drawChip(g, font, x, y, w, h, text, col) {
    if (!(w > 0)) return
    if (!txNineW(g, WG.chip, x, y, w, h)) {
      vgrad(g, x, y, w, h, (0xFFD7CCB6 | 0), TH.card)
      drawBoxBorder(g, x, y, w, h, TH.paperEdge)
    }
    drawCenterStr(g, font, text, x + Math.floor(w / 2), y + Math.floor((h - 8) / 2), col || TH.inkSoft, false)
  }
  function drawBalance(g, font, x, y, w, h, text) {
    if (!txNineW(g, WG.chip, x, y, w, h)) {
      vgrad(g, x, y, w, h, (0xFFD7CCB6 | 0), TH.wood)
      drawBoxBorder(g, x, y, w, h, TH.brass)
    }
    var coinS = h >= 16 ? 12 : 10
    var coinX = x + 6
    var coinY = y + Math.round((h - coinS) / 2)
    drawMoneyIcon(g, coinX, coinY, coinS)
    var tx0 = coinX + coinS + 3
    var tw = (x + w - 6) - tx0
    if (tw < 8) tw = 8
    drawStr(g, font, fitText(font, text, tw), tx0, y + Math.floor((h - 8) / 2), TH.inkGold, false)
  }
  function drawCloseBtn(g, font, x, y, size, hovered) {
    var s = size || 14
    var reg = hovered ? WG.close1 : WG.close0
    if (txSprite(g, 'widgets', reg, x, y, s, s)) return
    var bg = hovered ? (0xFFDEB2A8 | 0) : (0xFFCEBE9E | 0)
    var ring = hovered ? (0xFF8A4B42 | 0) : TH.paperEdge
    var fg = hovered ? (0xFF6B2E28 | 0) : TH.ink
    g.fill(x + 1, y, x + s - 1, y + s, bg)
    g.fill(x, y + 1, x + s, y + s - 1, bg)
    drawBoxBorder(g, x + 1, y, s - 2, s, ring)
    drawBoxBorder(g, x, y + 1, s, s - 2, ring)
    var pad2 = Math.max(3, Math.floor(s / 4))
    var x0 = x + pad2, y0 = y + pad2, x1 = x + s - pad2, y1 = y + s - pad2
    for (var i = 0; i <= x1 - x0; i++) {
      var t = (x1 === x0) ? 0 : i / (x1 - x0)
      var yy = Math.round(y0 + (y1 - y0) * t)
      g.fill(x0 + i, yy, x0 + i + 1, yy + 1, fg)
      g.fill(x0 + i, y1 - (yy - y0), x0 + i + 1, y1 - (yy - y0) + 1, fg)
    }
  }
  function drawTag(g, font, x, y, label, style, h, pad) {
    var txt = String(label || '')
    if (!txt || !style) return 0
    var th = h || 10
    var pd = (pad === undefined || pad === null) ? 5 : pad
    var w = font.width(txt) + pd
    g.fill(x + 1, y + 1, x + w + 1, y + th + 1, (0x40000000 | 0))
    g.fill(x, y, x + w, y + th, style.fill)
    drawBoxBorder(g, x, y, w, th, style.border)
    drawCenterStr(g, font, txt, x + Math.floor(w / 2), y + Math.floor((th - 8) / 2), style.text, false)
    return w
  }
  function tabRectAt(dock, idx, tabCount) {
    var n = (tabCount && tabCount > 0) ? tabCount : sideTabsNow().length
    var y = dock.y + idx * dock.step
    if (dock.menuY !== undefined && dock.menuY !== null && idx === n - 1) y = dock.menuY
    return { x: dock.x, y: y, w: TAB_W, h: dock.tabH }
  }
  function drawSideTab(g, font, x, y, tab, sel, hov, tabH) {
    var th = tabH || TAB_H
    var ox = sel ? -4 : 0
    var ow = sel ? TAB_W + 4 : TAB_W
    var bx = x + ox
    var reg = sel ? WG.tab_on : (hov ? WG.tab_hover : WG.tab_off)
    if (!txNineW(g, reg, bx, y, ow, th)) {
      fillRect(g, bx, y, ow, th, sel ? TH.sage : (hov ? TH.paperHi : TH.paper))
      drawBoxBorder(g, bx, y, ow, th, sel ? TH.sageDk : TH.paperEdge)
    }
    var isz = th >= 26 ? 16 : (th >= 22 ? 12 : 10)
    if (!txIcon(g, tab.glyph, bx + Math.round((ow - isz) / 2), y + 1, isz)) {
      fillRect(g, bx + Math.round((ow - 6) / 2), y + 3, 6, 6, sel ? TH.offwhite : TH.paperEdge)
    }
    var label = fitText(font, tab.label, ow - 4)
    drawCenterStr(g, font, label, bx + Math.round(ow / 2), y + th - 10, sel ? TH.offwhite : (hov ? TH.ink : TH.inkSoft), false)
  }
  function drawTabStrip(g, font, L, mx, my) {
    var dock = { x: L.dockX, y: L.dockY, step: TAB_STEP, tabH: TAB_H, menuY: L.dockMenuY }
    var i
    var hovIdx = -1
    var rects = []
    var tabs = sideTabsNow()
    var n = tabs.length
    for (i = 0; i < n; i++) {
      var r = tabRectAt(dock, i, n)
      rects.push(r)
      var sel = (tabs[i].id === 'shop')
      var hov = !sel && hit(mx, my, r.x, r.y, r.w, r.h)
      if (hov) { hovIdx = i; continue }
      drawSideTab(g, font, r.x, r.y, tabs[i], sel, false, dock.tabH)
    }
    if (hovIdx >= 0) {
      var hr = rects[hovIdx]
      drawSideTab(g, font, hr.x, hr.y, tabs[hovIdx], false, true, dock.tabH)
    }
    for (i = 0; i < n; i++) {
      if (tabs[i].id === 'shop') continue
      var ar = rects[i]
      clickPool.push({ x: ar.x, y: ar.y, w: ar.w, h: ar.h, kind: 'side', arg: tabs[i].id })
    }
  }
  // 다른 생활 탭 — Life_Client 탭 전환(MapCore.cli.tapTab)에 그대로 맡긴다 (생활 상점과 같은 길)
  function switchSideTab(id) {
    if (id === 'shop') return true
    try {
      var core = (typeof global !== 'undefined' && global) ? global.MapCore : null
      var cli = core ? core.cli : null
      if (cli && typeof cli.tapTab === 'function') {
        try { if (cli.tapTab(id)) return true } catch (e1) {}
      }
    } catch (e0) {}
    return false
  }

  // ══════════════════════════════════════════════════════════════
  // 4. 데이터 · 패킷
  // ══════════════════════════════════════════════════════════════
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
  function metaOf(shop) {
    var m = CORE.shopOf(String(shop || ''))
    return m || CORE.SHOPS[0]
  }
  function tabsOf(shop) {
    var m = metaOf(shop)
    return m.tabs || []
  }
  function filtersOf(shop) {
    var m = metaOf(shop)
    return m.filters || []
  }
  function qtyNow() {
    var m = metaOf(st.shop)
    return m.hasQty ? Math.max(1, Math.floor(Number(st.qty) || 1)) : 1
  }
  function entriesNow() {
    return CORE.filterEntries(st.shop, st.tab, st.part)
  }
  function detailOf(e) {
    var key = st.shop + '|' + e.id
    if (!detailCache[key]) detailCache[key] = CORE.detail(e)
    return detailCache[key]
  }
  function totalPagesNow() {
    var n = entriesNow().length
    var per = COLS * ROWS
    return Math.max(1, Math.ceil(n / per))
  }
  function clampPage() {
    var tp = totalPagesNow()
    if (st.page > tp - 1) st.page = tp - 1
    if (st.page < 0) st.page = 0
  }
  // 고른 상품이 지금 탭/필터 목록에 없으면 첫 상품을 고른다 (생활 상점과 같은 방식)
  function syncSelection() {
    var list = entriesNow()
    var i
    if (list.length === 0) { st.selId = ''; return }
    for (i = 0; i < list.length; i++) if (list[i].id === st.selId) return
    st.selId = list[0].id
  }
  function catOf(e) {
    if (e.shop === 'weapon') return String(e.jobLabel || '')
    if (e.shop === 'armor') return String(e.slotLabel || '')
    return String(e.catLabel || '')
  }
  function closeScreenNow() {
    try { mc.setScreen(null) } catch (e0) {}
    currentScreen = null
    st.open = false
    st.hoverId = ''
    st.hoverClose = false
    lastTip = null
  }
  function selectCard(id) {
    st.selId = String(id)
    st.hoverId = st.selId
  }

  // ══════════════════════════════════════════════════════════════
  // 5. 레이아웃 — 생활 상점과 같은 식 (왼쪽 독 48 + 창 584×340 · 화면에 맞게 통째로 스케일)
  // ══════════════════════════════════════════════════════════════
  function layout(w, h) {
    var sw = Number(w) || 480, sh = Number(h) || 270
    var totalW = TAB_W + WIN_W
    var k = 1
    var availW = sw - 6, availH = sh - 4
    if (totalW > availW || WIN_H > availH) {
      k = Math.min(availW / totalW, availH / WIN_H)
      if (k < 0.5) k = 0.5
    }
    var ox = Math.round((sw - totalW * k) / 2 + TAB_W * k)
    var oy = Math.round((sh - WIN_H * k) / 2)
    var pw = WIN_W, ph = WIN_H
    var cx = PAD + 2
    var cwFull = pw - 2 * (PAD + 2)
    var rpw = 168
    var rpx = pw - PAD - 2 - rpw
    var cw = rpx - 8 - cx
    var top = 58
    var bot = ph - 10
    var catH = 15
    var bottomH = 16
    var statusH = 14
    var gridTop = top + catH + 4
    var gridBot = bot - bottomH - statusH - 2
    var cardW = Math.floor((cw - (COLS - 1) * GRID_GAP) / COLS)
    var cardH = Math.floor((gridBot - gridTop - (ROWS - 1) * GRID_GAP) / ROWS)
    var L = {
      k: k, ox: ox, oy: oy, totalW: totalW * k, h: ph * k,
      px: 0, py: 0, pw: pw, ph: ph, pad: PAD,
      headerH: 26, barY: 10, barH: 16, barX: cx, barW: cwFull,
      titleX: 34, titleY: 14,
      tabX: cx, tabY: 34, tabH: 18, tabGap: 3, tabW: 54,
      rpx: rpx, rpw: rpw, cx: cx, cy: top, cw: cw, cwFull: cwFull,
      top: top, bot: bot, catH: catH, bottomH: bottomH, statusH: statusH,
      gridTop: gridTop, gridBot: gridBot,
      cols: COLS, rows: ROWS, gap: GRID_GAP, cardW: cardW, cardH: cardH,
      dockX: -TAB_W, dockY: DOCK_TOP, dockMenuY: ph - DOCK_BOTTOM - TAB_H,
      closeX: pw - PAD - 2 - 14, closeY: 10 + Math.round((16 - 14) / 2), closeS: 14
    }
    LAY = L
    return L
  }

  // ══════════════════════════════════════════════════════════════
  // 6. 동작
  // ══════════════════════════════════════════════════════════════
  function handleClick(kind, arg) {
    if (kind === 'close') {
      sound('UI_BUTTON_CLICK', 0.8)
      closeScreenNow()
      return
    }
    if (kind === 'side') {
      sound('UI_BUTTON_CLICK', 0.95)
      switchSideTab(String(arg))
      return
    }
    if (kind === 'tab') {
      st.tab = String(arg)
      st.page = 0
      st.hoverId = ''
      syncSelection()
      sound('UI_BUTTON_CLICK', 1.0)
      return
    }
    if (kind === 'part') {
      st.part = String(arg)
      st.page = 0
      st.hoverId = ''
      syncSelection()
      sound('UI_BUTTON_CLICK', 1.05)
      return
    }
    if (kind === 'qty') {
      var maxQ = Math.max(1, Math.floor(Number(CORE.MAX_QTY) || 10))
      var q = Math.floor(Number(arg) || 1)
      if (q < 1) q = 1
      if (q > maxQ) q = maxQ
      st.qty = q
      sound('UI_BUTTON_CLICK', 1.1)
      return
    }
    if (kind === 'page') {
      var tp = totalPagesNow()
      if (String(arg) === 'prev' && st.page > 0) { st.page--; sound('UI_BUTTON_CLICK', 0.9) }
      if (String(arg) === 'next' && st.page < tp - 1) { st.page++; sound('UI_BUTTON_CLICK', 0.9) }
      return
    }
    if (kind === 'card') {
      selectCard(String(arg))
      sound('UI_BUTTON_CLICK', 1.0)
      return
    }
    if (kind === 'buy') {
      var e = CORE.findItem(st.shop, String(arg))
      if (!e) return
      var qty = qtyNow()
      var total = Math.floor(Number(e.price) || 0) * qty
      if (st.balance < total) {
        sound('VILLAGER_NO', 0.9)
        st.status = '잔액이 부족합니다. (필요: ' + CORE.won(total) + ')'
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
  // 7. 그리기 — 상점 창
  // ══════════════════════════════════════════════════════════════
  function drawTopBar(g, font, L, mx, my) {
    var pw = L.pw
    var title = String(metaOf(st.shop).title || '상점')
    if (!txIcon(g, 'coinbag', L.titleX - 18, L.titleY - 4, 14)) {
      fillRect(g, L.titleX - 14, L.titleY, 8, 8, TH.inkGold)
    }
    drawStr(g, font, title, L.titleX, L.titleY, TH.ink, false)

    var balStr = CORE.won(st.balance)
    var balW = Math.min(166, Math.max(74, font.width(balStr) + 32))
    var balH = 16
    var closeS = L.closeS
    var closeX = L.closeX
    var closeY = L.closeY
    var balX = closeX - 6 - balW
    drawBalance(g, font, balX, L.barY, balW, balH, balStr)

    var closeHov = hit(mx, my, closeX, closeY, closeS, closeS)
    st.hoverClose = closeHov
    drawCloseBtn(g, font, closeX, closeY, closeS, closeHov)
    clickPool.push({ x: closeX, y: closeY, w: closeS, h: closeS, kind: 'close', arg: '' })
  }

  // 가로 탭 — 생활 상점 '상점/장바구니/거래기록' 자리. 직업(또는 잡화 분류) 탭
  function drawShopTabs(g, font, L, mx, my) {
    var tabs = tabsOf(st.shop)
    var tx = L.tabX
    var i, hovId = ''
    for (i = 0; i < tabs.length; i++) {
      var tb = tabs[i]
      var tw = Math.max(46, font.width(tb.label) + 18)
      var sel = (st.tab === tb.id)
      var tbHov = !sel && hit(mx, my, tx, L.tabY, tw, L.tabH)
      if (tbHov) hovId = tb.id
      var reg = sel ? WG.tab_on : (tbHov ? WG.tab_hover : WG.tab_off)
      if (!txNineW(g, reg, tx, L.tabY, tw, L.tabH)) {
        vgrad(g, tx, L.tabY, tw, L.tabH, sel ? TH.sageHi : TH.cardHi, sel ? TH.sage : TH.paper)
        drawBoxBorder(g, tx, L.tabY, tw, L.tabH, sel ? TH.sageDk : TH.paperEdge)
        fillRect(g, tx + 1, L.tabY + 1, tw - 2, 1, sel ? (0x40FFFFFF | 0) : (0x40FFF7E8 | 0))
      }
      drawCenterStr(g, font, fitText(font, tb.label, tw - 8), tx + Math.round(tw / 2),
        L.tabY + Math.floor((L.tabH - 8) / 2), sel ? TH.offwhite : (tbHov ? TH.ink : TH.inkSoft), false)
      clickPool.push({ x: tx, y: L.tabY, w: tw, h: L.tabH, kind: 'tab', arg: tb.id })
      tx += tw + L.tabGap
    }
    st.hoverTab = hovId
  }

  // 카테고리 줄 — 생활 상점 카테고리 버튼 자리. 갑옷은 부위 필터 버튼, 무기·잡화는 세이지 안내 띠
  function drawCategoryRow(g, font, L, mx, my) {
    var cx = L.cx, cw = L.cw
    var filters = filtersOf(st.shop)
    var i
    if (filters.length > 0) {
      var n = filters.length
      var gap = 2
      var w = Math.floor((cw - (n - 1) * gap) / n)
      var x = cx
      for (i = 0; i < n; i++) {
        var f = filters[i]
        var sel = (st.part === f.id)
        var hov = hit(mx, my, x, L.cy, w, L.catH)
        drawButton(g, font, x, L.cy, w, L.catH, f.label, { kind: sel ? 'gold' : 'dark', hovered: hov })
        clickPool.push({ x: x, y: L.cy, w: w, h: L.catH, kind: 'part', arg: f.id })
        x += w + gap
      }
      return
    }
    var banner = ''
    if (st.shop === 'weapon') banner = '직업 무기 — 필요 레벨순'
    else if (st.shop === 'general') banner = '잡화 상품 — 포션 · 초기화권'
    else banner = String(metaOf(st.shop).title || '')
    fillRect(g, cx, L.cy, cw, L.catH, TH.sage)
    fillRect(g, cx, L.cy, cw, 1, TH.sageHi)
    fillRect(g, cx, L.cy + L.catH - 1, cw, 1, TH.sageDk)
    drawCenterStr(g, font, banner, cx + Math.floor(cw / 2), L.cy + 3, TH.creamHi, false)
  }

  // 카드 한 장 — 생활 상점 카드와 같은 골격 (틀 · 아이콘 홈 · 태그 · 이름 · 칩 · 가격)
  function drawRpgCard(g, font, e, x, y, w, h, selected, hovered) {
    drawCardFrame(g, x, y, w, h, selected ? 'sel' : (hovered ? 'hov' : 'normal'))

    var priceY = y + h - 12
    var chipH = 12
    var chipY = priceY - 14
    var nameY = chipY - 11
    var wellY = y + 4
    var wellX = x + 4
    var wellW = w - 8
    var wellH = Math.max(12, nameY - 2 - wellY)
    drawSlotBox(g, wellX, wellY, wellW, wellH)

    // 왼쪽 위 태그 — 무기 Lv.N · 갑옷 부위 · 잡화 종류 (생활 상점 인기/추천 태그 자리)
    var bdg = String(e.badge || '')
    var bTxt = ''
    if (bdg) bTxt = (font.width(bdg) + 4 + 26 > wellW) ? String(bdg).charAt(0) : bdg
    var bTagW = bTxt ? (font.width(bTxt) + 4) : 0

    // 아이콘 — 홈이 넉넉하면 키워서, 태그에 가리지 않게
    var isc = (wellH >= 46 && wellW >= 46) ? 2 : ((wellH >= 28 && wellW >= 34) ? 1.5 : 1)
    var iconHalf = Math.round(8 * isc)
    var wellCX = wellX + Math.floor(wellW / 2)
    var bRight = wellX + 2 + bTagW + 1
    if (bTagW > 0 && wellCX - iconHalf < bRight) {
      wellCX = bRight + iconHalf
      var maxCX = wellX + wellW - 2 - iconHalf
      if (wellCX > maxCX) wellCX = maxCX
    }
    var wellCY = wellY + Math.floor(wellH / 2)
    drawItemAt(g, e.id, wellCX, wellCY, isc, 0)
    if (bTagW > 0) drawTag(g, font, wellX + 2, wellY + 2, bTxt, tagStyleOf(e.rarity), 9, 4)

    // 이름
    drawCenterStr(g, font, fitText(font, e.name, w - 4), x + Math.floor(w / 2), nameY, rarityHex(e.rarity), false)

    // 칩 — 생활 상점 재고 칩 자리 (RRPG 상점은 재고 무제한)
    var chipTxt = '무제한'
    var chipW = Math.min(w - 6, font.width(chipTxt) + 9)
    drawChip(g, font, x + Math.floor((w - chipW) / 2), chipY, chipW, chipH, chipTxt, TH.inkSoft)

    // 가격 (화폐 아이콘 + 숫자) — 가운데 정렬
    var price = Math.floor(Number(e.price) || 0)
    var pCol = TH.inkGold
    var iconS = 8
    var pTxt = CORE.won(price)
    var room = w - 12
    if (font.width(pTxt) > room - iconS - 6) pTxt = compactMoney(price) + '원'
    var pW = font.width(pTxt) + iconS + 4
    var pX = x + Math.floor((w - pW) / 2)
    drawMoneyIcon(g, pX, priceY - 1, iconS)
    drawStr(g, font, pTxt, pX + iconS + 3, priceY, pCol, false)
  }

  function drawGrid(g, font, L, mx, my) {
    var entries = entriesNow()
    var cx = L.cx
    var gap = L.gap
    var cols = L.cols
    var rows = L.rows
    var cardW = L.cardW
    var cardH = L.cardH
    var per = cols * rows
    var i, r, c
    st.hoverId = ''
    if (entries.length === 0) {
      drawCenterStr(g, font, '판매 중인 상품이 없습니다.', cx + Math.floor(L.cw / 2), L.gridTop + 40, TH.inkFaint, false)
      return
    }
    for (i = 0; i < per; i++) {
      c = i % cols
      r = Math.floor(i / cols)
      var x = cx + c * (cardW + gap)
      var y = L.gridTop + r * (cardH + gap)
      var idx = st.page * per + i
      if (idx >= entries.length) {
        // 빈 칸 — 생활 상점과 같은 옅은 홈
        fillRect(g, x, y, cardW, cardH, (0x10F4F1EA | 0))
        drawBoxBorder(g, x, y, cardW, cardH, (0x406E6654 | 0))
        continue
      }
      var e = entries[idx]
      var isSel = (st.selId === e.id)
      var isHov = hit(mx, my, x, y, cardW, cardH)
      if (isHov) st.hoverId = e.id
      drawRpgCard(g, font, e, x, y, cardW, cardH, isSel, isHov)
      clickPool.push({ x: x, y: y, w: cardW, h: cardH, kind: 'card', arg: e.id })
    }
  }

  // 오른쪽 상세 패널 — 생활 상점 상세 패널과 같은 골격 (전시대 · 리본 · 격자 · 수량 · 구매)
  function drawDetailPanel(g, font, L, mx, my) {
    var x = L.rpx, y = L.top, w = L.rpw, h = L.bot - L.top
    if (w < 40 || h < 60) return
    drawPaper(g, x, y, w, h)
    var innerX = x + 6
    var innerW = w - 12
    var rpBot = y + h - 5

    var e = st.selId ? CORE.findItem(st.shop, st.selId) : null
    if (!e) {
      drawCenterStr(g, font, '상품을 선택하세요', x + Math.floor(w / 2), y + Math.floor(h / 2) - 6, TH.inkSoft, false)
      drawCenterStr(g, font, '왼쪽 카드를 누르면', x + Math.floor(w / 2), y + Math.floor(h / 2) + 5, TH.inkFaint, false)
      drawCenterStr(g, font, '여기에 표시됩니다', x + Math.floor(w / 2), y + Math.floor(h / 2) + 15, TH.inkFaint, false)
      return
    }
    var d = detailOf(e)
    var m = metaOf(st.shop)
    var qty = qtyNow()
    var price = Math.floor(Number(e.price) || 0)
    var total = price * qty
    var ok = st.balance >= total
    var i

    // 아래에서부터 자리 잡기
    var buyH = Math.min(20, Math.max(16, Math.round(h * 0.09)))
    var buyY = rpBot - buyH
    var stepH = 14
    var stepY = m.hasQty ? (buyY - 3 - stepH) : buyY
    var gridH = 34
    var gridY = stepY - 3 - gridH

    // 글 블록 (태그 · 능력치 · 설명) — 격자 위에 붙인다
    var descLines = wrapLines(font, d.desc, innerW - 4, 2)
    var textH = 9 + d.stats.length * 10 + descLines.length * 9 + (descLines.length > 0 ? 2 : 0) + 2
    var textBottom = gridY - 4
    var textTop = textBottom - textH
    var ribH = 14
    var ribY = textTop - 3 - ribH
    var showTop = y + 6
    var showH = ribY - 4 - showTop
    if (showH < 26) showH = 26

    // 전시대
    var showW = Math.min(innerW, Math.round(showH * 1.6))
    var showX = innerX + Math.floor((innerW - showW) / 2)
    if (!txBlit(g, 'showcase', showX, showTop, showW, showH, 0, 0, TEX_SIZE.showcase[0], TEX_SIZE.showcase[1])) {
      vgrad(g, showX, showTop, showW, showH, (0xFFE8D5AE | 0), (0xFFD2B982 | 0))
      drawBoxBorder(g, showX, showTop, showW, showH, TH.brassDark)
      drawBoxBorder(g, showX + 1, showTop + 1, showW - 2, showH - 2, TH.brass)
    }
    var isc = showH >= 86 ? 3 : (showH >= 62 ? 2.4 : (showH >= 44 ? 2 : 1.6))
    drawItemAt(g, e.id, showX + Math.floor(showW / 2), showTop + Math.floor(showH * 0.56), isc, BIG_ITEM_Z)

    // 이름 리본 — 세이지 올리브 (밝은 글씨)
    if (!txNineW(g, WG.tab_on, x + 3, ribY, w - 6, ribH)) {
      vgrad(g, x + 4, ribY, w - 8, ribH, TH.sageHi, TH.sage)
      drawBoxBorder(g, x + 4, ribY, w - 8, ribH, TH.sageDk)
    }
    drawCenterStr(g, font, fitText(font, e.name, w - 20), x + Math.floor(w / 2), ribY + Math.floor((ribH - 8) / 2), TH.offwhite, false)

    // 태그 · 능력치 · 설명
    var ty = textTop
    drawCenterStr(g, font, fitText(font, d.tag, innerW - 2), x + Math.floor(w / 2), ty, TH.inkSoft, false)
    ty += 9
    for (i = 0; i < d.stats.length; i++) {
      drawCenterStr(g, font, fitText(font, d.stats[i], innerW - 2), x + Math.floor(w / 2), ty, TH.ink, false)
      ty += 10
    }
    if (descLines.length > 0) {
      ty += 2
      for (i = 0; i < descLines.length; i++) {
        drawCenterStr(g, font, descLines[i], x + Math.floor(w / 2), ty, TH.inkFaint, false)
        ty += 9
      }
    }

    // 정보 격자 (2열 × 3행 · 줄 간격 10)
    var colW = Math.floor(innerW / 2)
    var cells = [
      ['가격', CORE.won(price), TH.inkGold],
      (qty > 1 ? ['합계', CORE.won(total), TH.inkGold] : ['수량', '×1', TH.ink]),
      ['보유', CORE.won(st.balance), ok ? TH.ink : TH.inkRed],
      ['상태', ok ? '구매 가능' : '잔액 부족', ok ? TH.inkGreen : TH.inkRed],
      ['등급', String(d.rarityLabel || ''), rarityHex(d.rarity)],
      ['분류', catOf(e), TH.ink]
    ]
    g.fill(innerX, gridY, innerX + innerW, gridY + gridH, (0x2A6E6654 | 0))
    drawBoxBorder(g, innerX, gridY, innerW, gridH, (0x666E6654 | 0))
    for (i = 0; i < cells.length; i++) {
      var crow = Math.floor(i / 2)
      var ccol = i % 2
      var cellX = innerX + 2 + ccol * colW
      var cellY = gridY + 2 + crow * 10
      var lbl = cells[i][0]
      drawStr(g, font, lbl, cellX, cellY, TH.inkFaint, false)
      var valMax = colW - 5 - font.width(lbl)
      var val = fitMoney(font, cells[i][1], valMax)
      drawRightStr(g, font, val, cellX + colW - 3, cellY, cells[i][2], false)
      if (ccol === 0) fillRect(g, cellX + colW - 3, cellY - 1, 1, 10, (0x556E6654 | 0))
    }

    // 잡화 수량 — 생활 상점 수량 스테퍼 자리 (1 · 5 · 10)
    if (m.hasQty) {
      var steps = CORE.QTY_STEPS || [1, 5, 10]
      var sbW = Math.floor((innerW - (steps.length - 1) * 2) / steps.length)
      for (i = 0; i < steps.length; i++) {
        var qv = Math.floor(Number(steps[i]) || 1)
        var qx = innerX + i * (sbW + 2)
        var qsel = (st.qty === qv)
        drawButton(g, font, qx, stepY, sbW, stepH, '×' + qv, { kind: qsel ? 'gold' : 'dark', hovered: hit(mx, my, qx, stepY, sbW, stepH) })
        clickPool.push({ x: qx, y: stepY, w: sbW, h: stepH, kind: 'qty', arg: String(qv) })
      }
    }

    // 구매하기 (세이지) — 모자라면 빨간 [잔액 부족]
    if (ok) {
      var buyLabel = '구매하기 · ' + CORE.won(total)
      if (font.width(buyLabel) > innerW - 8) buyLabel = '구매하기'
      drawButton(g, font, innerX, buyY, innerW, buyH, buyLabel, { kind: 'gold', hovered: hit(mx, my, innerX, buyY, innerW, buyH) })
    } else {
      fillRect(g, innerX, buyY, innerW, buyH, (0xFFA1453C | 0))
      drawBoxBorder(g, innerX, buyY, innerW, buyH, (0xFF6E2C26 | 0))
      fillRect(g, innerX + 1, buyY + 1, innerW - 2, 1, (0x40FFFFFF | 0))
      drawCenterStr(g, font, '잔액 부족', innerX + Math.floor(innerW / 2), buyY + Math.floor((buyH - 8) / 2), TH.creamHi, false)
    }
    clickPool.push({ x: innerX, y: buyY, w: innerW, h: buyH, kind: 'buy', arg: e.id })
  }

  // 아래 줄 — 페이지 · 종 수, 상태 칩 · ESC 닫기
  function drawBottomRows(g, font, L, mx, my) {
    var cx = L.cx, cw = L.cw
    var by = L.bot - L.bottomH
    var bh = Math.min(15, L.bottomH - 1)
    var bY = by + Math.floor((L.bottomH - bh) / 2)
    var tp = totalPagesNow()
    var pgW = 13
    var pgTxt = (st.page + 1) + ' / ' + tp
    var labelW = Math.max(34, font.width(pgTxt) + 10)
    var pgTotal = pgW * 2 + labelW + 4
    var pgX = cx + Math.floor((cw - pgTotal) / 2)
    drawButton(g, font, pgX, bY, pgW, bh, '<', { kind: 'dark', active: st.page > 0, hovered: hit(mx, my, pgX, bY, pgW, bh) })
    clickPool.push({ x: pgX, y: bY, w: pgW, h: bh, kind: 'page', arg: 'prev' })
    drawCenterStr(g, font, pgTxt, pgX + pgW + 2 + Math.floor(labelW / 2), bY + Math.floor((bh - 8) / 2), TH.ink, false)
    var nx = pgX + pgW + 2 + labelW + 2
    drawButton(g, font, nx, bY, pgW, bh, '>', { kind: 'dark', active: st.page < tp - 1, hovered: hit(mx, my, nx, bY, pgW, bh) })
    clickPool.push({ x: nx, y: bY, w: pgW, h: bh, kind: 'page', arg: 'next' })

    var cntTxt = entriesNow().length + '종'
    drawRightStr(g, font, cntTxt, cx + cw, bY + Math.floor((bh - 8) / 2), TH.inkFaint, false)

    var smY = L.bot - L.bottomH - L.statusH + 1
    if (st.hasStatus && st.status) {
      var smTxt = fitText(font, st.status, cw - 64)
      var smW = font.width(smTxt) + 14
      drawChip(g, font, cx, smY, smW, 12, smTxt, st.statusOk ? TH.inkGreen : TH.inkRed)
    } else {
      drawStr(g, font, '카드를 누르면 오른쪽에 상세 정보', cx + 2, smY + 2, TH.inkFaint, false)
    }
    drawRightStr(g, font, 'ESC 닫기', cx + cw, smY + 2, TH.inkFaint, false)
  }

  // 호버 툴팁 — z=400 (생활 상점 툴팁과 같은 최상위 레이어), 아이콘은 z=401
  function drawTooltip(g, font, e, mx, my) {
    var d = detailOf(e)
    var qty = qtyNow()
    var price = Math.floor(Number(e.price) || 0)
    var total = price * qty
    var ok = st.balance >= total
    var tw = 200
    var padX = 10
    var maxLineW = tw - padX * 2
    var i

    var descLines = wrap(font, d.desc, Math.round(maxLineW / 0.82))
    var rows = []
    rows.push({ t: d.tag, c: TH.inkSoft, s: 0.86 })
    for (i = 0; i < d.stats.length; i++) rows.push({ t: d.stats[i], c: TH.ink, s: 0.88 })
    for (i = 0; i < descLines.length; i++) rows.push({ t: descLines[i], c: TH.inkFaint, s: 0.82 })
    var priceTxt = '가격 ' + CORE.won(price) + (qty > 1 ? (' ×' + qty + ' = ' + CORE.won(total)) : '')
    rows.push({ t: priceTxt, c: TH.inkGold, s: 0.88 })
    var balTxt = ok ? ('보유 ' + CORE.won(st.balance) + ' — 구매 가능') : ('잔액 부족 · 보유 ' + CORE.won(st.balance))
    rows.push({ t: balTxt, c: ok ? TH.inkGreen : TH.inkRed, s: 0.82 })
    var splitIdx = rows.length - 2

    var h = 30
    for (i = 0; i < rows.length; i++) h += Math.ceil(10 * rows[i].s) + 2
    if (splitIdx > 0) h += 4
    h += 6

    var x = Math.round(mx + 14)
    if (x + tw > WIN_W - 4) x = Math.round(mx - tw - 12)
    if (x < 4) x = 4
    if (x + tw > WIN_W - 4) x = WIN_W - 4 - tw
    var y = Math.round(my - 10)
    if (y + h > WIN_H - 4) y = WIN_H - 4 - h
    if (y < 4) y = 4
    lastTip = { x: x, y: y, w: tw, h: h }

    var pushed = false
    try {
      g.pose().pushPose()
      pushed = true
      g.pose().translate(0, 0, TOOLTIP_Z)
      fillRect(g, x + 2, y + 3, tw, h, (0x44000000 | 0))
      if (!txNineScale(g, 'frame', N9.cardHi, x, y, tw, h)) {
        vgrad(g, x, y, tw, h, TH.cardHi, TH.paper)
        drawBoxBorder(g, x, y, tw, h, TH.paperEdge)
        fillRect(g, x + 1, y + 1, tw - 2, 1, (0x50FFF7E8 | 0))
      }
      // 제목 줄 — 아이콘은 툴팁(z=400) 위 z=401 · 이름은 등급 색
      drawItemAt(g, e.id, x + 16, y + 16, 1.0, TOOLTIP_ICON_Z)
      var titleCol = rarityHex(d.rarity)
      var title = fit(font, e.name, (tw - 34 - 8) / 1.05)
      drawStrScaled(g, font, title, x + 28, y + 10, 1.05, titleCol, false)

      var ty = y + 27
      for (i = 0; i < rows.length; i++) {
        if (i === splitIdx) {
          fillRect(g, x + padX, ty + 1, tw - padX * 2, 1, TH.paperShade)
          ty += 4
        }
        var r = rows[i]
        drawStrScaled(g, font, r.t, x + padX, ty, r.s, r.c, false)
        ty += Math.ceil(10 * r.s) + 2
      }
    } catch (eT) {
    } finally {
      if (pushed) { try { g.pose().popPose() } catch (e2) {} }
    }
  }

  function renderAll(g, font, L, mx, my) {
    clickPool = []
    lastTip = null
    syncSelection()
    clampPage()
    drawWindow(g, 0, 0, WIN_W, WIN_H)
    drawTabStrip(g, font, L, mx, my)
    drawTopBar(g, font, L, mx, my)
    drawShopTabs(g, font, L, mx, my)
    drawCategoryRow(g, font, L, mx, my)
    drawGrid(g, font, L, mx, my)
    drawDetailPanel(g, font, L, mx, my)
    drawBottomRows(g, font, L, mx, my)
    // 툴팁 — 다른 모든 그리기 뒤, z=400 최상위
    if (st.hoverId) {
      var he = CORE.findItem(st.shop, st.hoverId)
      if (he) drawTooltip(g, font, he, mx, my)
    }
  }

  // ══════════════════════════════════════════════════════════════
  // 8. 화면 클래스
  // ══════════════════════════════════════════════════════════════
  function makeScreen() {
    var scr = new JavaAdapter(McScreen, {
      init() { this.super$init() },
      renderBackground(g, mx, my, partialTick) {},
      render(g, mx, my, partialTick) {
        try {
          this.super$renderBackground(g, mx, my, partialTick)
          var font = this.font
          var L = layout(this.width, this.height)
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
        } catch (e) {
          try { console.error(TAG + ' 그리기 오류: ' + e) } catch (e2) {}
        }
      },
      mouseClicked(mx, my, button) {
        try {
          if (this.super$mouseClicked(mx, my, button)) return true
          if (button !== 0) return false
          var L = layout(this.width, this.height)
          var vx = (mx - L.ox) / L.k
          var vy = (my - L.oy) / L.k
          if (!hit(vx, vy, -TAB_W - 1, 0, WIN_W + TAB_W + 2, WIN_H)) return false
          for (var i = clickPool.length - 1; i >= 0; i--) {
            var a = clickPool[i]
            if (!hit(vx, vy, a.x, a.y, a.w, a.h)) continue
            handleClick(a.kind, a.arg)
            return true
          }
          return true
        } catch (e) {
          try { console.error(TAG + ' 클릭 오류: ' + e) } catch (e2) {}
          return true
        }
      },
      mouseScrolled(mx, my, scrollX, scrollY) {
        try {
          var dir = Number(scrollY) > 0 ? -1 : (Number(scrollY) < 0 ? 1 : 0)
          if (dir !== 0) {
            var tp = totalPagesNow()
            var next = st.page + dir
            if (next < 0) next = 0
            if (next > tp - 1) next = tp - 1
            if (next !== st.page) { st.page = next; sound('UI_BUTTON_CLICK', 0.9) }
            return true
          }
          if (this.super$mouseScrolled) return this.super$mouseScrolled(mx, my, scrollX, scrollY)
          return false
        } catch (e) { return false }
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
          if (currentScreen === this) { currentScreen = null; st.open = false; st.hoverId = ''; lastTip = null }
        } catch (e) {}
      }
    }, Text.of('RRPG 상점'))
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

  // ══════════════════════════════════════════════════════════════
  // 9. 패킷 · 틱
  // ══════════════════════════════════════════════════════════════
  try {
    NetworkEvents.dataReceived(CH.OPEN, function (event) {
      try {
        var d = null
        try { d = event.data } catch (e0) { d = null }
        var shop = nbtStr(d, 'shop')
        var meta = CORE.shopOf(shop)
        st.shop = meta ? meta.key : 'weapon'
        st.tab = 'all'
        st.part = 'all'
        st.qty = 1
        st.page = 0
        st.hoverId = ''
        st.selId = ''
        st.balance = Math.max(0, nbtNum(d, 'balance'))
        st.status = nbtStr(d, 'msg')
        st.hasStatus = !!st.status
        st.statusOk = true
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
          lastTip = null
        }
      })
    }
  } catch (eTick) {}

  // ══════════════════════════════════════════════════════════════
  // 10. QA · 미리보기용 참조
  // ══════════════════════════════════════════════════════════════
  CORE.cli = {
    state: st,
    layout: layout,
    openScreen: openScreen,
    closeScreenNow: closeScreenNow,
    handleClick: handleClick,
    isOpen: function () { return !!(currentScreen && mc.screen === currentScreen) },
    screen: function () { return currentScreen },
    clicks: function () { return clickPool.slice() },
    entries: entriesNow,
    tip: function () { return lastTip },
    totalPages: totalPagesNow,
    resetDetailCache: function () { detailCache = {}; itemCache = {} },
    boxes: {
      W: WIN_W, H: WIN_H, hdr: 26, rows: ROWS, cols: COLS, gridX: PAD + 2,
      cardW: Math.floor((WIN_W - PAD - 2 - 168 - 8 - (PAD + 2) - (COLS - 1) * GRID_GAP) / COLS),
      cardH: Math.floor(((WIN_H - 10) - 16 - 14 - 2 - (58 + 15 + 4) - (ROWS - 1) * GRID_GAP) / ROWS),
      close: { x: WIN_W - PAD - 2 - 14, y: 11, w: 14, h: 14 }
    }
  }

  console.info(TAG + '클라이언트 준비 완료 (생활 상점 스타일 v2 · 584×340 + 생활 독 · 툴팁 z=400/401)')
})()
