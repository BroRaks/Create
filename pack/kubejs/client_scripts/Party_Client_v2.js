// kubejs/client_scripts/Party_Client_v2.js
// ══════════════════════════════════════════════════════════════════════
//  파티 화면 — 2번 시안 · 인벤토리 9탭 일체형 (다크 베이지 & 올리브)
//
//  v3 (2026-12-18) — 인벤토리(Life_Client_v18)·인벤토리 조회(InvSee_Client_v1)와
//    같은 '다크 베이지 & 올리브' 카드형 텍스처로 전면 교체.
//    · 텍스처 assets/kubejs/textures/gui/party_parchment/ (4배 슈퍼샘플 → 설계 px×2)
//      frame.png · icons.png · toggle_*.png · close*.png · face_frame.png
//    · 왼쪽 9탭 세로 독은 Life_Client_v18 과 똑같다 — life_parchment/widgets.png 의
//      tab_on·tab_hover·tab_off 판과 life_parchment/icons.png 의 48x48 컬러 아이콘을 그대로 쓴다.
//      '파티' 탭이 세이지 올리브(#506B3E) 활성 · 다른 탭을 누르면 Life 와 같은 경로로 화면 전환.
//    · 바깥 틀 #C5B9A1 매트 다크 베이지 · 외곽 #4A4232
//      헤더: PARTY · 파티 관리 · [파티명 배지] · 인원수(3/4) · 닫기(✕)
//    · 왼쪽: 파티원 카드(웜 샌드 #D6CCB7 · 선택 시 세이지 하이라이트) — 초상화 · Lv 칩 ·
//      이름 · 등급/음소거 배지 · 올리브 체력 바 · HP/좌표 · 왕관/핀/온라인 점 · 위임/추방 단추
//    · 오른쪽: 3탭(멤버/초대하기/파티 설정 — 활성 #506B3E) → 상세 카드 → 파티 보이스/청크 공유
//      토글 → 그룹 보이스 줄 → 파티 해산(테라코타 #B8968A)/초대하기(세이지 #506B3E)
//    · 미가입 화면도 같은 9탭 독 + 다크 베이지 & 올리브(파티 만들기 · 받은 초대 · 그룹 보이스)
//    · 텍스처가 없거나 blit 이 실패하면 그 조각만 fill 그리기로 폴백한다.
//    · 동작(생성·초대·수락·추방·위임·설정·청크·보이스·동맹·그룹 보이스·확인 창)은 그대로.
//  v4 (2026-12-19) — 서버 파티 목록 · 가입 신청
//    · 미가입 화면: 왼쪽 [새 파티 만들기(압축) + 받은 초대], 오른쪽 [서버 파티 목록(스크롤)]
//    · 가입 화면: 오른쪽 4번째 탭 [파티 목록] + 초대 탭 칩 [신청 N] (들어온 가입 신청 수락/거절)
//    · 설정 탭에 [공개 파티] 토글 (누구나 바로 가입 — FTB Teams FREE_TO_JOIN)
//
// 필요: kubejs/startup_scripts/Party_Shared_v2.js · server_scripts/Party_Server_v2.js
//
// 규칙 (다른 UI 스크립트와 같다)
//   · 설계 좌표 = GUI 논리 픽셀 1:1 (인벤토리와 같은 크기) · 블록 560x316 (독 48 + 창 512)
//     화면이 작으면 Life 처럼 통째로 k 배율로 줄인다 (pose translate + scale)
//   · g.fill 은 끝점 → fillRect 헬퍼만 · 8자리 색은 | 0 · drawString 시그니처 명시
//   · 텍스처는 11인자 blit — (x,y,w,h,u,v,sw,sh,texW,texH)
// ══════════════════════════════════════════════════════════════════════
(() => {
  var S = global.PartyShared
  if (!S) {
    console.error('[Party] kubejs/startup_scripts/Party_Shared_v2.js 가 없습니다. 파일을 넣고 게임을 "재시작"하세요.')
    return
  }
  var logTag = '[Party] '
  var ACT = S.ACT
  // 공유 파일이 v1 이라도 화면이 죽지 않게 기본값을 갖는다
  var PVN = (S.PV && S.PV.ACTIVATION) ? String(S.PV.ACTIVATION) : 'party_voice'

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
  var FaceCls = null
  try { FaceCls = Java.loadClass('net.minecraft.client.gui.components.PlayerFaceRenderer') } catch (e5) { FaceCls = null }
  var GameProfileCls = null
  try { GameProfileCls = Java.loadClass('com.mojang.authlib.GameProfile') } catch (e6) { GameProfileCls = null }
  var PropertyCls = null
  try { PropertyCls = Java.loadClass('com.mojang.authlib.properties.Property') } catch (e7) { PropertyCls = null }
  var UUIDCls = null
  try { UUIDCls = Java.loadClass('java.util.UUID') } catch (e8) { UUIDCls = null }
  var McInventoryScreen = null
  try { McInventoryScreen = Java.loadClass('net.minecraft.client.gui.screens.inventory.InventoryScreen') } catch (e9) { McInventoryScreen = null }
  var McInputConstants = null
  try { McInputConstants = Java.loadClass('com.mojang.blaze3d.platform.InputConstants') } catch (e10) { McInputConstants = null }

  // ══════════════════════════════════════════════════════════════
  //  배치 — 설계 좌표 (GUI 논리 픽셀 1:1 · Life_Client_v18 과 같은 크기)
  //    블록 560 x 316 = [왼쪽 9탭 독 48] + [파티 창 512]
  // ══════════════════════════════════════════════════════════════
  var W = 560
  var H = 316

  // 왼쪽 9탭 독 — Life_Client_v18 의 TABS 와 같은 순서·아이콘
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
  var TAB_STRIP_W = TAB_W
  var TAB_STRIP_H = (TAB_ROWS - 1) * TAB_STEP + TAB_H   // 208 (참고값)
  // 2026-12-20 형락님: 위 6탭은 창 맨 위에서 시작 · '메뉴' 탭 1개만 창 맨 아래 고정
  var DOCK_TOP = 14
  var DOCK_BOTTOM = 14
  var DOCK_Y = DOCK_TOP                                   // 14 — 첫 탭(캐릭터) 위 여백
  var DOCK_MENU_Y = H - DOCK_BOTTOM - TAB_H               // 316 → 274
  // Life 아이콘 (life_parchment/icons.png 48x48 셀 · 8열x5행) — Life_Client_v18 의 IC 와 같은 값
  var LIC = {
    knight: [0, 192, 48, 48], sprout: [48, 0, 48, 48], coinbag: [96, 0, 48, 48],
    map: [144, 0, 48, 48], party: [192, 0, 48, 48], calendar: [240, 96, 48, 48],
    crown: [288, 96, 48, 48], scales: [336, 96, 48, 48], mail: [0, 144, 48, 48],
    crest: [240, 0, 48, 48], gear: [288, 0, 48, 48], book: [192, 96, 48, 48], skill: [288, 192, 48, 48]
  }
  // Life 위젯 탭 판 (life_parchment/widgets.png 1:1) — Life_Client_v18 의 W 와 같은 값
  var LW = { tab_off: [0, 52, 6, 8], tab_on: [44, 52, 6, 8], tab_hover: [88, 52, 6, 8] }

  // 파티 창 (블록 좌표)
  var M = { x: 48, y: 0, w: 512, h: 316 }
  var HDR = { titleX: 64, titleY: 12, titleScale: 1.8, subGap: 7, subX: 0, subY: 17,
              badgeY: 13, badgeH: 16, countRight: 518, countY: 17,
              closeX: 528, closeY: 10, closeSize: 18, divY: 40, divX0: 62, divX1: 546 }
  var LEFT = { x: 62, y: 50, w: 272, viewH: 228, footY: 286 }
  var RIGHT = { x: 342, y: 50, w: 204 }
  var CARD = { h: 72, gap: 5, face: 40, faceX: 7, faceY: 7, textX: 54 }
  var RTAB = { y: 50, h: 20, w: 65, gap: 4 }
  var PANEL = { y: 73, h: 145 }
  var VOICE = { y: 223, tw: 26, th: 13 }
  var CHUNK = { y: 238, tw: 26, th: 13 }
  var GROUP = { y: 255, h: 17 }
  var BTN = { y: 279, h: 22, gap: 6 }
  var CONFIRM = { w: 250, h: 104, btnW: 78, btnH: 20 }
  var NOBODY = {
    card: { x: 62, y: 50, w: 272, h: 142 },
    inv: { x: 62, y: 198, w: 272, h: 76 },
    list: { x: 342, y: 50, w: 204, h: 200 }
  }
  var RECV = { rowH: 25, btnH: 13 }
  var REQ = { rowH: 22, btnW: 40, btnH: 14, btnW2: 34 }

  // ══════════════════════════════════════════════════════════════
  //  팔레트 — 다크 베이지 & 올리브 (life_parchment · invsee_parchment 와 같은 값)
  // ══════════════════════════════════════════════════════════════
  var C = {
    ink: (0xFF2E2A22 | 0), inkSoft: (0xFF57503F | 0), inkFaint: (0xFF7A7260 | 0),
    paper: (0xFFC5B9A1 | 0), paperHi: (0xFFD6CCB7 | 0), paperDk: (0xFFB6AA92 | 0),
    sand: (0xFFD6CCB7 | 0), card: (0xFFD0C5AF | 0),
    line: (0xFF6E6654 | 0), edgeDark: (0xFF4A4232 | 0), edgeMid: (0xFF6E6654 | 0),
    offwhite: (0xFFF4F1EA | 0), cream: (0xFFFFF9EC | 0),
    sage: (0xFF506B3E | 0), sageHi: (0xFF92B27A | 0), sageDk: (0xFF33462A | 0), sageDeep: (0xFF3D562F | 0),
    sageLight: (0xFFCDE6B6 | 0),
    terra: (0xFFB8968A | 0), red: (0xFFA1453C | 0), redDim: (0xFF8E3A30 | 0),
    amber: (0xFF8A6420 | 0), blue: (0xFF425E78 | 0),
    white: (0xFFFFFFFF | 0), dim: (0xB316130E | 0), dimSoft: (0x99120F0B | 0),
    shadow: (0x66000000 | 0), hoverWash: (0x55FFF7E0 | 0), dangerWash: (0x38A1453C | 0),
    faceBg: (0xFF3A3026 | 0), faceBgHi: (0xFF6B5B45 | 0),
    lineSoft: (0x886E6654 | 0), hiLine: (0x66F7F0E0 | 0)
  }
  var HP_COL = { olive: (0xFF7BA35A | 0), amber: (0xFFC8943A | 0), red: (0xFFBE5846 | 0) }

  // ══════════════════════════════════════════════════════════════
  //  텍스처 — assets/kubejs/textures/gui/party_parchment/ (+ life_parchment 탭·아이콘)
  //    · TEX_SCALE: 설계 px → 텍스처 texel 배율 (party_parchment = 2배, life 원본 = 1배)
  //    · 텍스처가 없거나 blit 이 실패하면 그 조각만 fill 그리기로 폴백
  // ══════════════════════════════════════════════════════════════
  var PP = 'kubejs:textures/gui/party_parchment/'
  var TEX = {
    frame: PP + 'frame.png',
    icons: PP + 'icons.png',
    toggleOn: PP + 'toggle_on.png',
    toggleOnHover: PP + 'toggle_on_hover.png',
    toggleOff: PP + 'toggle_off.png',
    toggleOffHover: PP + 'toggle_off_hover.png',
    close: PP + 'close.png',
    closeHover: PP + 'close_hover.png',
    faceFrame: PP + 'face_frame.png',
    lifeWidgets: 'kubejs:textures/gui/life_parchment/widgets.png',
    lifeIcons: 'kubejs:textures/gui/life_parchment/icons.png'
  }
  var TEX_SIZE = {
    frame: [512, 512], icons: [384, 96],
    toggleOn: [52, 26], toggleOnHover: [52, 26], toggleOff: [52, 26], toggleOffHover: [52, 26],
    close: [36, 36], closeHover: [36, 36], faceFrame: [80, 80],
    lifeWidgets: [256, 128], lifeIcons: [384, 240]
  }
  var TEX_SCALE = {
    frame: 2, icons: 1,
    toggleOn: 2, toggleOnHover: 2, toggleOff: 2, toggleOffHover: 2,
    close: 2, closeHover: 2, faceFrame: 2,
    lifeWidgets: 1, lifeIcons: 1
  }
  // frame.png 9조각 — [x, y, 모서리 c, 변 e] (설계 px)
  var N9 = {
    win: [0, 0, 14, 16],
    card: [48, 0, 9, 10],
    cardHover: [80, 0, 9, 10],
    cardSel: [112, 0, 9, 10],
    panel: [144, 0, 7, 8],
    field: [170, 0, 5, 8],
    rowBar: [192, 0, 6, 8],
    shadow: [0, 48, 14, 8],
    tab_on: [44, 48, 6, 8],
    tab_off: [68, 48, 6, 8],
    tab_hover: [92, 48, 6, 8],
    btn: [116, 48, 6, 8],
    btnHover: [140, 48, 6, 8],
    btnSage: [164, 48, 6, 8],
    btnSageHover: [188, 48, 6, 8],
    btnDanger: [212, 48, 6, 8],
    btnDangerHover: [236, 48, 6, 8],
    pillSage: [0, 84, 5, 6],
    pillNeutral: [20, 84, 5, 6],
    pillAmber: [40, 84, 5, 6],
    pillDark: [60, 84, 5, 6],
    barTrack: [96, 84, 2, 6],
    barOlive: [108, 84, 2, 6],
    barAmber: [120, 84, 2, 6],
    barRed: [132, 84, 2, 6]
  }
  // party_parchment/icons.png — 48x48 셀 · 8열 x 2행 (설계 px = texel)
  var IC = {
    crown: [0, 0, 48, 48], pin: [48, 0, 48, 48], swap: [96, 0, 48, 48], kick: [144, 0, 48, 48],
    search: [192, 0, 48, 48], plus: [240, 0, 48, 48], link: [288, 0, 48, 48], refresh: [336, 0, 48, 48],
    chevron: [0, 48, 48, 48], close: [48, 48, 48, 48], dotOn: [96, 48, 48, 48], dotOff: [144, 48, 48, 48],
    banner: [192, 48, 48, 48], users: [240, 48, 48, 48]
  }
  var TX = { tried: false, map: {}, n: 0, fail: 0 }

  function txRl(path) {
    try {
      var RL = Java.loadClass('net.minecraft.resources.ResourceLocation')
      try { return RL.fromNamespaceAndPath('kubejs', path) } catch (e1) {}
      try { return RL.parse('kubejs:' + path) } catch (e2) {}
      return null
    } catch (e) { return null }
  }

  function txInit() {
    if (TX.tried) return
    TX.tried = true
    try {
      var rm = null
      try { rm = mc.getResourceManager() } catch (eRm) { rm = null }
      if (!rm) {
        TX.tried = false
        return
      }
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
    } catch (e) {}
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

  // 48x48 아이콘 (party_parchment/icons.png) — 화면에는 size(12~16) 크기로
  function txIcon(g, name, x, y, size) {
    var reg = IC[name]
    if (!reg) return false
    var s = size || 16
    return txBlit(g, 'icons', x, y, s, s, reg[0], reg[1], 48, 48)
  }

  // 48x48 Life 아이콘 (life_parchment/icons.png) — 탭 독 전용
  function txLifeIcon(g, name, x, y, size) {
    var reg = LIC[name]
    if (!reg) return false
    var s = size || 16
    return txBlit(g, 'lifeIcons', x, y, s, s, reg[0], reg[1], 48, 48)
  }

  // ══════════════════════════════════════════════════════════════
  //  그리기 기본
  // ══════════════════════════════════════════════════════════════
  function fillRect(g, x, y, w, h, col) {
    if (w <= 0 || h <= 0) return
    try { g.fill(Math.round(x), Math.round(y), Math.round(x + w), Math.round(y + h), (col | 0)) } catch (e) {}
  }

  var GRAD_OK = true
  function vgrad(g, x, y, w, h, topC, botC) {
    if (w <= 0 || h <= 0) return
    if (GRAD_OK) {
      try {
        g.fillGradient(Math.round(x), Math.round(y), Math.round(x + w), Math.round(y + h), topC | 0, botC | 0)
        return
      } catch (e) {
        GRAD_OK = false
        console.error(logTag + 'fillGradient 불가 → 단색: ' + e)
      }
    }
    fillRect(g, x, y, w, h, topC)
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

  function dashBorder(g, x, y, w, h, col, dash, gap) {
    var d = Math.max(2, dash || 4)
    var gp = Math.max(2, gap || 3)
    var i
    for (i = 0; i < w; i += d + gp) {
      var sw = Math.min(d, w - i)
      fillRect(g, x + i, y, sw, 1, col)
      fillRect(g, x + i, y + h - 1, sw, 1, col)
    }
    for (i = 0; i < h; i += d + gp) {
      var sh = Math.min(d, h - i)
      fillRect(g, x, y + i, 1, sh, col)
      fillRect(g, x + w - 1, y + i, 1, sh, col)
    }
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

  // 작은 마름모 점 — 배지 앞 점 표식
  function gemDot(g, cx, cy, r, col) {
    fillRect(g, cx - 1, cy - r, 3, r * 2 + 1, col)
    fillRect(g, cx - r, cy - 1, r * 2 + 1, 3, col)
  }

  function dot(g, cx, cy, r, col) {
    fillRect(g, cx - r, cy, r * 2, 1, col)
    fillRect(g, cx, cy - r, 1, r * 2, col)
  }

  function hit(mx, my, x, y, w, h) {
    return mx >= x && mx < x + w && my >= y && my < y + h
  }

  // 버튼 — 9조각 텍스처 + 가운데 글자
  function button(g, font, key, keyHover, x, y, w, h, label, hov, enabled, colText) {
    var key2 = hov ? keyHover : key
    if (!txNine(g, 'frame', enabled ? key2 : 'btn', x, y, w, h)) {
      roundRect(g, x, y, w, h, 4, hov ? C.paperHi : C.paper, C.edgeDark)
    }
    var tc = colText === undefined || colText === null ? (enabled ? C.ink : C.inkFaint) : colText
    if (!enabled) tc = C.inkFaint
    drawCenter(g, font, fit(font, label, w - 8), x + w / 2, y + Math.round((h - 9) / 2), 1, tc, false)
  }

  // 알약 배지 — kind: pillSage / pillNeutral / pillAmber / pillDark
  function pillBadge(g, font, text, x, y, h, kind, dotCol) {
    var padL = dotCol ? 11 : 6
    var w = Math.max(16, Math.round(textW(font, text)) + padL + 6)
    if (!txNine(g, 'frame', kind, x, y, w, h)) {
      var bc = kind === 'pillSage' ? C.sage : (kind === 'pillAmber' ? C.amber : (kind === 'pillDark' ? C.inkSoft : C.inkFaint))
      roundRect(g, x, y, w, h, h / 2, bc, C.edgeDark)
    }
    if (dotCol) gemDot(g, x + 6, y + Math.round(h / 2), 1, dotCol)
    var tc = (kind === 'pillDark') ? C.cream : C.offwhite
    drawStr(g, font, fit(font, text, w - padL - 4), x + padL, y + Math.round((h - 9) / 2), tc, false)
    return w
  }

  // 체력 바 — 트랙 + 올리브/호박/붉은 채움
  function drawHpBar(g, x, y, w, h, pct, online) {
    if (!txNine(g, 'frame', 'barTrack', x, y, w, h)) {
      roundRect(g, x, y, w, h, 2, (0xFFA89C86 | 0), C.line)
    }
    if (!online || pct <= 0) return
    var fw = Math.max(3, Math.round(w * pct / 100))
    var reg = pct > 55 ? 'barOlive' : (pct > 25 ? 'barAmber' : 'barRed')
    if (!txNine(g, 'frame', reg, x, y, fw, h)) {
      fillRect(g, x + 1, y + 1, fw - 2, h - 2, pct > 55 ? HP_COL.olive : (pct > 25 ? HP_COL.amber : HP_COL.red))
    }
  }

  // 토글 — 26x13 스프라이트 (켜짐/꺼짐 · 호버)
  function drawToggle(g, x, y, on, hov, enabled) {
    var key = on ? (hov ? 'toggleOnHover' : 'toggleOn') : (hov ? 'toggleOffHover' : 'toggleOff')
    if (!txSprite(g, key, x, y, VOICE.tw, VOICE.th)) {
      roundRect(g, x, y, VOICE.tw, VOICE.th, VOICE.th / 2, on ? C.sage : C.paperDk, C.line)
      var ks = 9
      var kx2 = on ? x + VOICE.tw - ks - 2 : x + 2
      fillRect(g, kx2, y + 2, ks, ks, C.offwhite)
    }
    if (!enabled) fillRect(g, x, y, VOICE.tw, VOICE.th, (0x33FFFFFF | 0))
  }

  // ══════════════════════════════════════════════════════════════
  //  얼굴(스킨)
  // ══════════════════════════════════════════════════════════════
  var SK = { src: {}, ready: {}, pending: {}, fail: {} }
  var FACE_FAIL_MS = 30000

  function uuidObjOf(text) {
    var s = String(text || '')
    if (!s || s.length < 32) return null
    try { return UUIDCls.fromString(s) } catch (e) {}
    return null
  }

  function setSkinSource(uuid, name, v, sig) {
    var key = String(uuid || '')
    if (!key) return
    var cur = SK.src[key]
    if (cur && cur.v === String(v || '') && cur.s === String(sig || '')) return
    SK.src[key] = { name: String(name || (cur && cur.name) || ''), v: String(v || ''), s: String(sig || '') }
    if (SK.ready[key]) delete SK.ready[key]
    if (SK.pending[key]) delete SK.pending[key]
    if (SK.fail[key]) delete SK.fail[key]
  }

  function realTextureOf(skin) {
    if (!skin) return null
    var url = null
    try { url = skin.textureUrl() } catch (e0) { url = null }
    if (!url) return null
    try { return skin.texture() } catch (e1) {}
    return null
  }

  function onlineInfoOf(uuid) {
    var conn = null
    try { conn = mc.getConnection() } catch (e0) { conn = null }
    if (!conn) return null
    var u = uuidObjOf(uuid)
    if (!u) return null
    try { return conn.getPlayerInfo(u) } catch (e1) {}
    return null
  }

  function startLoad(key) {
    var src = SK.src[key]
    var vend = src ? src.v : ''
    if (!GameProfileCls || !PropertyCls) return
    var u = uuidObjOf(key)
    if (!u) return
    var sm = null
    try { sm = mc.getSkinManager() } catch (e0) { sm = null }
    if (!sm) return
    try {
      var prof = new GameProfileCls(u, (src && src.name) ? src.name : 'player')
      if (src && src.v) {
        var prop = null
        if (src.s) {
          try { prop = new PropertyCls('textures', src.v, src.s) } catch (e1) { prop = null }
        }
        if (!prop) prop = new PropertyCls('textures', src.v)
        prof.getProperties().put('textures', prop)
      }
      var fut = null
      try { fut = sm.getOrLoad(prof) } catch (e2) { fut = null }
      if (!fut) { SK.fail[key] = { at: Date.now(), v: vend }; return }
      try {
        var quick = sm.getInsecureSkin(prof)
        var qtex = realTextureOf(quick)
        if (qtex) { SK.ready[key] = { tex: qtex, checkedAt: Date.now() }; return }
      } catch (e3) {}
      var done = false
      try { done = !!fut.isDone() } catch (e4) { done = false }
      if (done) {
        var skin = null
        try { skin = fut.join() } catch (e5) { skin = null }
        var tex = realTextureOf(skin)
        if (tex) SK.ready[key] = { tex: tex, checkedAt: Date.now() }
        else SK.fail[key] = { at: Date.now(), v: vend }
        return
      }
      SK.pending[key] = { fut: fut, v: vend }
    } catch (e) {}
  }

  function faceTextureFor(uuid, name) {
    var key = String(uuid || '')
    if (!key) return null
    var info = onlineInfoOf(key)
    if (info) {
      var skin = null
      try { skin = info.getSkin() } catch (e0) { skin = null }
      var live = realTextureOf(skin)
      if (live) {
        SK.ready[key] = { tex: live, checkedAt: Date.now() }
        return live
      }
    }
    var r = SK.ready[key]
    if (r && r.tex) return r.tex
    var p = SK.pending[key]
    if (p) {
      var done = false
      try { done = !!p.fut.isDone() } catch (e1) { done = false }
      if (done) {
        var sk = null
        try { sk = p.fut.join() } catch (e2) { sk = null }
        delete SK.pending[key]
        var tx = realTextureOf(sk)
        if (tx) { SK.ready[key] = { tex: tx, checkedAt: Date.now() }; return tx }
        SK.fail[key] = { at: Date.now(), v: p.v }
      }
      return null
    }
    var f = SK.fail[key]
    var src = SK.src[key]
    if (f && f.v === (src ? src.v : '') && (Date.now() - f.at) < FACE_FAIL_MS) return null
    if (!SK.src[key] && name) SK.src[key] = { name: String(name), v: '', s: '' }
    startLoad(key)
    r = SK.ready[key]
    return (r && r.tex) ? r.tex : null
  }

  function drawFace(g, tex, x, y, size) {
    if (!FaceCls || !tex) return false
    try {
      FaceCls.draw(g, tex, Math.round(x), Math.round(y), Math.round(size), true, false)
      return true
    } catch (e) { return false }
  }

  function initialOf(name) {
    var s = String(name || '?').replace(/^[\[\](){}<>《》\s]+/, '')
    return s ? s.charAt(0).toUpperCase() : '?'
  }

  // 초상화 — 틀 텍스처(face_frame.png) + 얼굴. 틀 두께 = size/10 (40→4 · 24→2)
  function drawPortrait(g, font, m, x, y, size) {
    var ok = txSprite(g, 'faceFrame', x, y, size, size)
    var o = Math.max(2, Math.round(size * 0.1))
    if (!ok) {
      roundRect(g, x, y, size, size, 4, C.faceBgHi, C.edgeDark)
      o = Math.max(2, Math.round(size * 0.12))
    }
    var fs = size - o * 2
    var face = null
    try { face = faceTextureFor(m.uuid, m.name) } catch (eF) { face = null }
    var drew = false
    if (face) drew = drawFace(g, face, x + o, y + o, fs)
    if (!drew) {
      fillRect(g, x + o, y + o, fs, fs, C.faceBg)
      drawCenter(g, font, initialOf(m.name), x + size / 2, y + Math.round((size - 9) / 2), 1, C.sageHi, false)
    }
    if (m.speaking && m.online) boxBorder(g, x - 1, y - 1, size + 2, size + 2, C.sageHi)
  }

  // ══════════════════════════════════════════════════════════════
  //  소리 · 명령 · 화면 전환 (Life_Client_v18 과 같은 경로)
  // ══════════════════════════════════════════════════════════════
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
  //  🔔 19번 — 파티 알림음(디스코드풍) 통일
  //    · 음원 Kenney 「Interface Sounds」 (CC0 1.0 · www.kenney.nl) 원본 — 합성음 없음
  //      assets/kubejs/sounds/party/{invite,accept,decline,leave,voice_join,voice_leave}.ogg (mono 44.1kHz · A-weighted −15 dBFS)
  //    · 재생 global.RaksAudio.cli.playByName(id, pitch, 'notify', vol)
  //      → 「알림 / 시스템」 볼륨(전체 × 알림) 배율이 곱해지고, 0% · 음소거면 재생하지 않는다
  //    · 중복 방지 같은 키는 cd(ms) 안에 한 번만 — 서버도 같은 이벤트를 상태(msg)와 패킷으로 겹쳐 보내지 않는다
  //      (패킷 키는 Party_Server_v2.js 의 sendSfx · 상태의 sfx 칸 — 두 파일의 키 이름이 같아야 한다)
  // ══════════════════════════════════════════════════════════════
  var PARTY_SFX = {
    invite:      { id: 'kubejs:party.invite',      pitch: 1.0, vol: 0.50, cd: 1200 },
    accept:      { id: 'kubejs:party.accept',      pitch: 1.0, vol: 0.50, cd: 1200 },
    decline:     { id: 'kubejs:party.decline',     pitch: 1.0, vol: 0.50, cd: 1200 },
    leave:       { id: 'kubejs:party.leave',       pitch: 1.0, vol: 0.50, cd: 1200 },
    voice_join:  { id: 'kubejs:party.voice_join',  pitch: 1.0, vol: 0.50, cd: 700 },
    voice_leave: { id: 'kubejs:party.voice_leave', pitch: 1.0, vol: 0.50, cd: 700 }
  }
  var sfxLastAt = {}
  var McSfxEvent = null
  var McSfxRL = null

  function playSfxDirect(id, pitch, vol) {
    try {
      if (!McSfxEvent) McSfxEvent = Java.loadClass('net.minecraft.sounds.SoundEvent')
      if (!McSfxRL) McSfxRL = Java.loadClass('net.minecraft.resources.ResourceLocation')
      var ev = McSfxEvent.createVariableRangeEvent(McSfxRL.parse(String(id)))
      if (!ev || !mc || typeof mc.getSoundManager !== 'function') return false
      mc.getSoundManager().play(McSimpleSound.forUI(ev, pitch, vol))
      return true
    } catch (e) { return false }
  }

  // 알림음 하나 재생 — 키를 모르거나 쿨다운 중이면 아무것도 하지 않는다
  function notifySfx(key) {
    var k = String(key || '')
    if (!k || k === 'none') return false
    var def = PARTY_SFX[k]
    if (!def) return false
    var now = Date.now()
    if (sfxLastAt[k] && (now - sfxLastAt[k]) < def.cd) return false
    sfxLastAt[k] = now
    try {
      var ra = (typeof global !== 'undefined' && global) ? global.RaksAudio : null
      if (ra && ra.cli && typeof ra.cli.playByName === 'function') {
        if (ra.cli.playByName(def.id, def.pitch, 'notify', def.vol)) return true
      }
    } catch (eRa) {}
    return playSfxDirect(def.id, def.pitch, def.vol)
  }

  // 상태(msg) 종류 → 알림음 키 — 서버가 보낸 sfx 가 있으면 그것, 없으면 ok→accept · err→decline
  function stateSfxKey(msgKind, sfx) {
    var k = String(sfx || '')
    if (k === 'none') return ''
    if (k) return k
    if (msgKind === 'ok') return 'accept'
    if (msgKind === 'err') return 'decline'
    return ''
  }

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

  function openAttendanceTab() { return runCommand('출석') }
  function openRankingTab() { return runCommand('랭킹') }
  function openTradeTab() { return runCommand('경매') }
  function openMailTab() { return runCommand('우편함') }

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
    } catch (e) {}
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

  // 사이드 독의 다른 탭을 누르면 — 파티 창을 닫고 Life 와 같은 경로로 그 화면을 연다
  function switchSideTab(id) {
    if (!id || id === 'party') return false
    sound('UI_BUTTON_CLICK', 1.1)
    try { sendAct({ act: ACT.CLOSE }) } catch (e0) {}
    try { mc.setScreen(null) } catch (e1) {}
    currentScreen = null
    pendingOpen = false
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
        var fcP = global.FishingCore
        if (fcP && fcP.cli && typeof fcP.cli.openSell === 'function' && fcP.cli.openSell()) return true
      } catch (eFp) {}
      return runCommand('물고기판매')
    }
    if (id === 'character') return openCharacterTab()
    if (id === 'life') return openLifeTab()
    if (id === 'shop') return openShopTab()
    if (id === 'map') return openMapTab()
    if (id === 'attendance') return openAttendanceTab()
    if (id === 'ranking') return openRankingTab()
    if (id === 'trade') return openTradeTab()
    if (id === 'mail') return openMailTab()
    return false
  }

  // ══════════════════════════════════════════════════════════════
  //  파티 보이스 (Plasmo Voice 클라이언트)
  // ══════════════════════════════════════════════════════════════
  //  · 서버가 등록한 'party_voice' 활성화를 찾아
  //    - 설정 타입을 '상속(INHERIT)' 으로 한 번 맞춘다 → 평소 말할 때 근거리와 동시에 파티로도 나간다
  //    - 파티 보이스를 끄면 그 활성화만 disabled → 근거리 음성은 그대로
  //  · 설정 항목 이름이 버전마다 다르다: 2.2.x = 활성화 이름(String), 2.1.x = UUID → 둘 다 시도
  var McPVClient = null
  try { McPVClient = Java.loadClass('su.plo.voice.client.ModVoiceClient') } catch (ePV0) { McPVClient = null }
  var McPVType = null
  try { McPVType = Java.loadClass('su.plo.voice.api.client.audio.capture.ClientActivation$Type') } catch (ePV1) { McPVType = null }
  var McPVScreen = null
  try { McPVScreen = Java.loadClass('su.plo.voice.client.gui.settings.VoiceSettingsScreen') } catch (ePV2) { McPVScreen = null }
  // 2.x 의 VoiceSettingsScreen 은 바닐라 Screen 이 아니라 모드 자체 GuiScreen(ScreenWrapper 로 감싸 열림)이라
  // mc.setScreen(new VoiceSettingsScreen(inst)) 로는 열리지 않는다 — 모드 C 단축키와 같은 입구가 VoiceScreens.openSettings
  var McPVScreens = null
  try { McPVScreens = Java.loadClass('su.plo.voice.client.gui.settings.VoiceScreens') } catch (ePV3) { McPVScreens = null }

  var pvState = { at: 0, inheritMarked: false, warned: false }

  function pvClient() {
    if (!McPVClient) return null
    try { return McPVClient.INSTANCE } catch (e) { return null }
  }

  function pvActivation() {
    var inst = pvClient()
    if (!inst) return null
    var mgr = null
    try { mgr = inst.getActivationManager() } catch (e) { return null }
    if (!mgr) return null
    try {
      var o = mgr.getActivationByName(PVN)
      if (o && o.isPresent()) return o.get()
    } catch (e2) {}
    return null
  }

  function pvConfigEntry(inst, act) {
    var cfg = null
    try { cfg = inst.getConfig() } catch (e0) { return null }
    if (!cfg) return null
    var acts = null
    try { acts = cfg.getActivations() } catch (e1) { return null }
    if (!acts) return null
    try {
      if (acts.getOrCreateActivation) return acts.getOrCreateActivation(String(act.getName()))
    } catch (e2) {}
    try {
      var o = acts.getActivation(act.getId())
      if (o && o.isPresent) return o.orElse(null)
      return o
    } catch (e3) {}
    return null
  }

  // getOrCreateActivation(name) → ConfigClientActivation
  //   .getConfigType() → EnumConfigEntry<ClientActivation$Type> (value() / set(E))
  function pvConfigEntryOf(entry) {
    if (!entry) return null
    try {
      var ce = entry.getConfigType()
      if (ce) return ce
    } catch (e0) {}
    return entry
  }

  function pvEntryType(entry) {
    var ce = pvConfigEntryOf(entry)
    if (!ce) return ''
    try {
      var v = ce.value()
      if (v !== null && v !== undefined) return String(v)
    } catch (e1) {}
    try {
      var g = ce.get()
      if (g !== null && g !== undefined) return String(g)
    } catch (e2) {}
    return ''
  }

  // 지금 파티 보이스 활성화의 입력 모드 (연결 안 됨이면 '')
  function pvCurrentType() {
    var act = pvActivation()
    var inst = pvClient()
    if (!act || !inst) return ''
    return pvEntryType(pvConfigEntry(inst, act))
  }

  // 입력 모드 바꾸기 — 상속 / 음성 감지 / 눌러서 말하기
  function pvSetType(modeId) {
    var id = String(modeId || '')
    if (id !== 'INHERIT' && id !== 'VOICE' && id !== 'PUSH_TO_TALK') return false
    var act = pvActivation()
    var inst = pvClient()
    if (!act || !inst) return false
    var ce = pvConfigEntryOf(pvConfigEntry(inst, act))
    if (!ce) return false
    var target = null
    try { target = McPVType ? McPVType[id] : null } catch (e0) { target = null }
    if (!target) return false
    try {
      ce.set(target)
      try { inst.getConfig().save(false) } catch (eS) { console.warn(logTag + '음성 설정 저장 실패: ' + eS) }
      pvState.inheritMarked = true // 유저가 고른 값 — 1회 자동 설정이 덮지 않게
      console.info(logTag + '파티 보이스 입력 모드 → ' + id)
      return true
    } catch (e) {
      console.error(logTag + '파티 보이스 입력 모드 변경 실패: ' + e)
      return false
    }
  }

  // 상태(파티·내 보이스 설정)에 맞춰 활성화를 켜고 끼다
  function pvApplyFromState() {
    var act = pvActivation()
    if (!act) return
    var wantOff = !(st.hasParty && st.voiceOn)

    if (!pvState.inheritMarked && McPVType) {
      var inst = pvClient()
      var entry = inst ? pvConfigEntry(inst, act) : null
      if (entry) {
        var cur = ''
        try { cur = String(entry.getConfigType().value()) } catch (e4) { cur = '' }
        if (cur === 'PUSH_TO_TALK') {
          try {
            entry.getConfigType().set(McPVType.INHERIT)
            try { inst.getConfig().save(false) } catch (eS) {}
            pvState.inheritMarked = true
            console.info('[Party] 파티 보이스 활성화를 상속(INHERIT) 모드로 맞춤 — 근거리와 함께 나간다')
          } catch (e5) {}
        } else if (cur) {
          pvState.inheritMarked = true // 유저가 정해 둔 값 — 건드리지 않는다
        }
      }
    }

    try {
      var dis = false
      try { dis = act.isDisabled() ? true : false } catch (e6) { dis = false }
      if (dis !== wantOff) act.setDisabled(wantOff)
    } catch (e7) {}
  }

  // ── 그룹 보이스 (pv-addon-groups) ─────────────────────────────
  var McGroupsClient = null
  try { McGroupsClient = Java.loadClass('su.plo.voice.groups.client.service.GroupsClient') } catch (eG0) { McGroupsClient = null }
  var gState = { at: 0, name: '', online: 0, count: 0, has: false, ok: false }

  function groupsService() {
    if (!McGroupsClient) return null
    try { return McGroupsClient.getService() } catch (e) { return null }
  }

  // 지금 참여 중인 그룹 — 2초에 한 번만 읽는다
  function groupInfo() {
    var now = Date.now()
    if (now - gState.at < 2000) return gState
    gState.at = now
    gState.ok = false
    gState.has = false
    gState.name = ''
    gState.online = 0
    gState.count = 0
    var svc = groupsService()
    if (!svc) return gState
    try {
      var state = svc.getState()
      if (!state) return gState
      gState.ok = true
      var cur = state.getCurrent()
      if (cur) {
        var sum = cur.getSummary()
        if (sum) {
          gState.has = true
          gState.name = S.cleanText(String(sum.getName() || ''))
          gState.online = Number(sum.getOnlineCount() || 0)
          gState.count = Number(sum.getPlayerCount() || 0)
        }
      }
    } catch (e) {}
    return gState
  }

  // 파티 창의 '그룹 보이스' 줄 → 우리 그룹 보이스 UI(VoiceGroup_Client_v1)를 바로 연다.
  //   · VoiceGroup_Client_v1 은 startup 의 global.VoiceGroupShared.cli.requestOpen 으로 열린다
  //     (서버에 vg:act open 을 보내고, vg:state(force=1)가 오면 그 화면으로 바뀐다 — 응답이 없어도 3초 뒤 연다)
  //   · 그 스크립트가 없는 클라이언트에서만 예전처럼 Plasmo Voice 설정(그룹 탭) 화면으로 넘어간다
  function openVoiceGroupUI() {
    try {
      var VG = global.VoiceGroupShared
      if (VG && VG.cli && typeof VG.cli.requestOpen === 'function') {
        return VG.cli.requestOpen()
      }
    } catch (eVG) {}
    return openGroupsScreen()
  }

  function openGroupsScreen() {
    var inst = pvClient()
    var modEntry = !!(McPVScreens && McPVScreens.INSTANCE && typeof McPVScreens.INSTANCE.openSettings === 'function')
    if (!inst || (!modEntry && !McPVScreen)) return false
    try {
      if (modEntry) McPVScreens.INSTANCE.openSettings(inst)
      else mc.setScreen(new McPVScreen(inst))
      // 모드 입구(openSettings)는 화면을 ScreenWrapper 로 감싸 띄운다 — 안쪽 GuiScreen 에서 내비게이션을 꺼낸다
      var scr = mc.screen
      var inner = scr
      try { if (scr && typeof scr.getScreen === 'function') inner = scr.getScreen() } catch (eS1) { inner = scr }
      var nav = null
      try { nav = inner.getNavigation() } catch (eN) { nav = null }
      if (!nav) return true // 설정 창이라도 열린다
      var found = -1
      for (var i = 0; i < 12; i++) {
        try { nav.openTab(i) } catch (eT) { break }
        var cls = ''
        try {
          var t = nav.getActiveTab()
          if (t && t.isPresent && t.isPresent()) cls = String(t.get().getClass().getName())
        } catch (eC) { cls = '' }
        if (cls.indexOf('GroupsTabWidget') >= 0) { found = i; break }
      }
      if (found < 0) {
        try { nav.openTab(0) } catch (eR) {}
        st.msg = '음성 설정에서 Groups 탭을 열어 주세요.'
        st.msgKind = ''
        st.msgAt = Date.now()
      }
      return true
    } catch (e) {
      if (!pvState.warned) {
        pvState.warned = true
        console.error('[Party] 그룹 보이스 화면을 열지 못했습니다: ' + e)
      }
      st.msg = '그룹 보이스는 음성 설정의 Groups 탭에서 열 수 있습니다.'
      st.msgKind = ''
      st.msgAt = Date.now()
      return false
    }
  }

  // 마이크(음성) 설정 화면 — Plasmo Voice 모드 C 단축키(ModVoiceClient.onKeyPressed)와 같은 입구로 연다
  function openVoiceSettings() {
    var inst = pvClient()
    var ok = false
    if (inst && McPVScreens && McPVScreens.INSTANCE && typeof McPVScreens.INSTANCE.openSettings === 'function') {
      try {
        McPVScreens.INSTANCE.openSettings(inst)
        ok = true
      } catch (e) {
        if (!pvState.warned) {
          pvState.warned = true
          console.error('[Party] 음성 설정 화면을 열지 못했습니다: ' + e)
        }
        ok = false
      }
    } else if (inst && McPVScreen) {
      // 구버전/목 환경 폴백 — 실제 2.1.17·2.2.1 에서는 위 VoiceScreens 입구를 쓴다
      try {
        mc.setScreen(new McPVScreen(inst))
        ok = true
      } catch (e2) {
        if (!pvState.warned) {
          pvState.warned = true
          console.error('[Party] 음성 설정 화면을 열지 못했습니다: ' + e2)
        }
        ok = false
      }
    }
    if (!ok) {
      st.msg = '마이크 설정을 열 수 없어요 — Plasmo Voice 모드 설치를 확인해 주세요.'
      st.msgKind = ''
      st.msgAt = Date.now()
    }
    return ok
  }

  // ══════════════════════════════════════════════════════════════
  //  상태
  // ══════════════════════════════════════════════════════════════
  var st = {
    hasParty: false, name: '', desc: '', color: '#34D399', owner: '', ownerName: '', short: '',
    count: 0, maxSize: 0, invited: 0, isOwner: false, canManage: false,
    chunkShare: false, chunkReady: true, freeJoin: false,
    voiceOn: true, voiceReady: false, voiceCount: 0,
    members: [], invites: [], sent: [], online: [], allies: [],
    partyList: [], requests: [],
    me: '', tab: 'members', selUuid: '', scroll: 0, invScroll: 0,
    listScroll: 0, reqScroll: 0, recvScroll: 0,
    confirm: null, hover: '', msg: '', msgKind: '', msgAt: 0,
    loaded: false, tabAt: 0, lastState: 0, settingColor: '#34D399', dirty: false, allyFor: false
  }
  var LAY = { k: 1, ox: 0, oy: 0 }
  var currentScreen = null
  var pendingOpen = false
  var pendingAt = 0

  function meName() {
    try { return String(mc.player.getName().getString()) } catch (e) {}
    return ''
  }

  function myDim() {
    try { return String(mc.player.level().dimension().location()) } catch (e) {}
    return ''
  }

  function myPos() {
    var out = { x: 0, z: 0, ok: false }
    try {
      out.x = Number(mc.player.getX())
      out.z = Number(mc.player.getZ())
      out.ok = true
    } catch (e) {}
    return out
  }

  function sendAct(data) {
    try { mc.player.sendData(S.PACKET_ACT, data) } catch (e) {
      console.error(logTag + '동작 전송 실패: ' + e)
    }
  }

  function requestOpen() {
    pendingOpen = true
    pendingAt = Date.now()
    try { if (global.UiLoading) global.UiLoading.show('파티') } catch (eUL) {}
    sendAct({ act: ACT.OPEN })
  }

  // 패킷 읽기 — event.data 는 CompoundTag 라 data.key 로는 Tag 가 나온다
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

  function applyData(d) {
    if (!d) return
    var wasParty = st.hasParty
    st.hasParty = dNum(d, 'hasParty', 0) === 1
    st.name = dStr(d, 'name')
    st.desc = dStr(d, 'desc')
    st.color = dStr(d, 'color', '#34D399')
    st.owner = dStr(d, 'owner')
    st.ownerName = dStr(d, 'ownerName')
    st.short = dStr(d, 'short')
    st.count = Math.floor(dNum(d, 'count', 0))
    st.maxSize = Math.floor(dNum(d, 'maxSize', 0))
    st.invited = Math.floor(dNum(d, 'invited', 0))
    st.isOwner = dNum(d, 'isOwner', 0) === 1
    st.canManage = dNum(d, 'canManage', 0) === 1
    st.chunkShare = dNum(d, 'chunkShare', 0) === 1
    st.chunkReady = dNum(d, 'chunkReady', 0) === 1
    st.freeJoin = dNum(d, 'freeJoin', 0) === 1
    st.voiceOn = dNum(d, 'voiceOn', 1) !== 0
    st.voiceReady = dNum(d, 'voiceReady', 0) === 1
    st.voiceCount = Math.floor(dNum(d, 'voiceCount', 0))
    st.me = dStr(d, 'me')
    st.members = S.decMembers(dStr(d, 'members'))
    st.invites = S.decInvites(dStr(d, 'invites'))
    st.sent = S.decSent(dStr(d, 'sent'))
    st.online = S.decOnline(dStr(d, 'online'))
    st.allies = S.decAllies(dStr(d, 'allies'))
    st.partyList = S.decParties(dStr(d, 'partyList'))
    st.requests = S.decRequests(dStr(d, 'requests'))
    st.lastState = Date.now()
    st.loaded = true
    // 스킨 값 등록
    for (var i = 0; i < st.members.length; i++) {
      var m = st.members[i]
      setSkinSource(m.uuid, m.name, m.skinv, m.skinsig)
    }
    for (var j = 0; j < st.online.length; j++) {
      var o = st.online[j]
      setSkinSource(o.uuid, o.name, o.skinv, o.skinsig)
    }
    // 선택 보정
    if (!selMember()) {
      var first = st.members.length ? st.members[0].uuid : ''
      st.selUuid = first
    }
    if (!st.hasParty) st.tab = 'invite'
    else if (st.tab !== 'members' && st.tab !== 'invite' && st.tab !== 'settings' && st.tab !== 'browse') st.tab = 'members'
    if (!wasParty && st.hasParty) {
      // 방금 파티가 생겼다 — 파티원 탭부터 보여 준다
      st.tab = 'members'
      st.dirty = false
      st.settingColor = st.color
    }
    var msgText = dStr(d, 'msg')
    if (msgText) {
      st.msg = msgText
      st.msgKind = dStr(d, 'msgKind')
      st.msgAt = Date.now()
      // 🔔 19번 — 바닐라 팅/베이스 대신 통일된 파티 알림음 (서버 sfx 칸 우선 · 없으면 ok→accept · err→decline)
      var stSfx = stateSfxKey(st.msgKind, dStr(d, 'sfx'))
      if (stSfx) notifySfx(stSfx)
    }
    if (!st.dirty) {
      st.settingColor = st.color
    }
    pvApplyFromState()
  }

  function selMember() {
    if (!st.selUuid) return null
    for (var i = 0; i < st.members.length; i++) {
      if (st.members[i].uuid === st.selUuid) return st.members[i]
    }
    return null
  }

  function memberByUuid(u) {
    for (var i = 0; i < st.members.length; i++) if (st.members[i].uuid === u) return st.members[i]
    return null
  }

  // ══════════════════════════════════════════════════════════════
  //  배치 — 화면에 맞춘 배율 (Life 의 lifeLayout 과 같은 방식 · 큰 화면은 1:1)
  // ══════════════════════════════════════════════════════════════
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

  function cardRect(i) {
    return { x: LEFT.x, y: LEFT.y + i * (CARD.h + CARD.gap), w: LEFT.w, h: CARD.h }
  }

  function visibleCards() {
    return Math.max(1, Math.floor((LEFT.viewH + CARD.gap) / (CARD.h + CARD.gap)))
  }

  // 4탭(멤버·초대하기·파티 설정·파티 목록)이 204 폭에 고르게 들어가도록 폭을 나눈다
  function rtabW() {
    var n = S.TABS ? S.TABS.length : 3
    if (n <= 0) return RTAB.w
    return Math.floor((RIGHT.w - RTAB.gap * (n - 1)) / n)
  }

  function rightTabRect(i) {
    var tw = rtabW()
    return { x: RIGHT.x + i * (tw + RTAB.gap), y: RTAB.y, w: tw, h: RTAB.h }
  }

  function panelRect() {
    return { x: RIGHT.x, y: PANEL.y, w: RIGHT.w, h: PANEL.h }
  }

  function footerBtnRects() {
    var w = Math.round((RIGHT.w - BTN.gap) / 2)
    return {
      left: { x: RIGHT.x, y: BTN.y, w: w, h: BTN.h },
      right: { x: RIGHT.x + w + BTN.gap, y: BTN.y, w: w, h: BTN.h }
    }
  }

  function voiceToggleRect() {
    return { x: RIGHT.x + RIGHT.w - VOICE.tw, y: VOICE.y, w: VOICE.tw, h: VOICE.th }
  }

  function chunkToggleRect() {
    return { x: RIGHT.x + RIGHT.w - CHUNK.tw, y: CHUNK.y, w: CHUNK.tw, h: CHUNK.th }
  }

  function groupRect() {
    return { x: RIGHT.x, y: GROUP.y, w: RIGHT.w, h: GROUP.h }
  }

  function confirmRects() {
    var cf = CONFIRM
    var cx = Math.round((W - cf.w) / 2)
    var cy = Math.round((H - cf.h) / 2)
    var okX = cx + cf.w - 18 - cf.btnW
    var cancelX = okX - 8 - cf.btnW
    return {
      cx: cx, cy: cy,
      ok: { x: okX, y: cy + cf.h - 8 - cf.btnH, w: cf.btnW, h: cf.btnH },
      cancel: { x: cancelX, y: cy + cf.h - 8 - cf.btnH, w: cf.btnW, h: cf.btnH }
    }
  }

  // ══════════════════════════════════════════════════════════════
  //  그리기 — 왼쪽 9탭 독 (Life_Client_v18 과 같은 모양)
  // ══════════════════════════════════════════════════════════════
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
    drawCenter(g, font, label, bx + Math.round(ow / 2), y + th - 10,
      1, sel ? C.offwhite : (hov ? C.ink : C.inkSoft), false)
  }

  function drawSidebar(g, font, mx, my, clicks) {
    var i
    var hovIdx = -1
    var rects = []
    var tabs = sideTabsNow()
    var n = tabs.length
    for (i = 0; i < n; i++) {
      var r = sideTabRect(i, n)
      rects.push(r)
      var sel = (tabs[i].id === 'party')
      var hov = !sel && hit(mx, my, r.x, r.y, r.w, r.h)
      if (hov) { hovIdx = i; continue }
      drawSideTab(g, font, r.x, r.y, tabs[i], sel, false)
    }
    if (hovIdx >= 0) {
      drawSideTab(g, font, rects[hovIdx].x, rects[hovIdx].y, tabs[hovIdx], false, true)
    }
    for (i = 0; i < n; i++) {
      if (tabs[i].id === 'party') continue
      var ar = rects[i]
      clicks.push({ x: ar.x, y: ar.y, w: ar.w, h: ar.h, kind: 'sideTab', id: tabs[i].id })
    }
  }

  // ══════════════════════════════════════════════════════════════
  //  그리기 — 창 · 헤더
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

  function drawHeader(g, font, mx, my, clicks) {
    var h = HDR
    drawStrScaled(g, font, 'PARTY', h.titleX, h.titleY, h.titleScale, C.ink, false)
    var titleW = textW(font, 'PARTY', h.titleScale)
    var subX = h.titleX + titleW + h.subGap
    drawStr(g, font, '· 파티 관리', subX, h.subY, C.inkSoft, false)
    h.subX = subX
    var subW = textW(font, '· 파티 관리')
    var badgeX = Math.round(subX + subW + 10)
    var badgeText = st.hasParty ? st.name : '파티 없음'
    var maxBadgeW = Math.max(40, h.countRight - 44 - badgeX)
    var bw0 = Math.max(34, Math.round(textW(font, badgeText)) + 22)
    var bw = Math.min(maxBadgeW, bw0)
    var bkind = st.hasParty ? 'pillSage' : 'pillNeutral'
    if (!txNine(g, 'frame', bkind, badgeX, h.badgeY, bw, h.badgeH)) {
      roundRect(g, badgeX, h.badgeY, bw, h.badgeH, h.badgeH / 2, st.hasParty ? C.sage : C.inkFaint, C.edgeDark)
    }
    var dotCol = C.sageLight
    if (st.hasParty) {
      try {
        var pc = S.parseHex(st.color)
        dotCol = (0xFF000000 | (pc.r << 16) | (pc.g << 8) | pc.b) | 0
      } catch (eC) { dotCol = C.sageLight }
    }
    gemDot(g, badgeX + 7, h.badgeY + Math.round(h.badgeH / 2), 2, dotCol)
    drawStr(g, font, fit(font, badgeText, bw - 19), badgeX + 13, h.badgeY + Math.round((h.badgeH - 9) / 2),
      C.offwhite, false)
    // 인원수
    var countText = st.hasParty ? (st.count + (st.maxSize > 0 ? ' / ' + st.maxSize : '명')) : '미가입'
    drawRight(g, font, countText, h.countRight, h.countY, 1, st.hasParty ? C.ink : C.inkFaint, false)

    // 닫기 — 텍스처 단추
    var cb = { x: h.closeX, y: h.closeY, w: h.closeSize, h: h.closeSize }
    var chov = hit(mx, my, cb.x, cb.y, cb.w, cb.h)
    if (!txSprite(g, chov ? 'closeHover' : 'close', cb.x, cb.y, cb.w, cb.h)) {
      roundRect(g, cb.x, cb.y, cb.w, cb.h, 4, chov ? C.terra : C.inkSoft, C.edgeDark)
      drawCenter(g, font, '✕', cb.x + cb.w / 2, cb.y + 5, 1, C.cream, false)
    }
    clicks.push({ x: cb.x, y: cb.y, w: cb.w, h: cb.h, kind: 'close' })

    // 구분선 — 가는 선 + 아래 밝은 선
    fillRect(g, h.divX0, h.divY, h.divX1 - h.divX0, 1, C.lineSoft)
    fillRect(g, h.divX0, h.divY + 1, h.divX1 - h.divX0, 1, C.hiLine)
  }

  // ══════════════════════════════════════════════════════════════
  //  그리기 — 파티원 카드 (왼쪽 목록)
  // ══════════════════════════════════════════════════════════════
  function memberStatus(m) {
    if (!m.online) return { text: '오프라인', col: C.inkFaint }
    if (m.speaking) return { text: '말하는 중 · ' + (m.voice ? '보이스 켬' : '보이스 끔'), col: C.sageDeep }
    return { text: '온라인 · ' + (m.voice ? '보이스 켬' : '보이스 끔'), col: m.voice ? C.sage : C.inkSoft }
  }

  function memberPosText(m) {
    if (!m.online) return '위치 비공개 (오프라인)'
    // 관전 모드·투명 상태인 파티원은 좌표·거리를 보여 주지 않는다 (서버가 위치를 안 보낸다)
    if (m.hidden) return '위치 비공개 (관전 중)'
    if (m.uuid === st.me) return 'X: ' + S.fmtInt(m.x) + ', Z: ' + S.fmtInt(m.z)
    if (String(m.dim) && String(m.dim) !== myDim()) return '다른 차원'
    var mp = myPos()
    var d = mp.ok ? S.distText(m.x - mp.x, m.z - mp.z) : ''
    return 'X: ' + S.fmtInt(m.x) + ', Z: ' + S.fmtInt(m.z) + (d ? ' · ' + d : '')
  }

  function drawCard(g, font, m, r, mx, my, clicks, index) {
    var cd = CARD
    var hov = hit(mx, my, r.x, r.y, r.w, r.h)
    var isSel = (m.uuid === st.selUuid)
    var isLead = (m.rank === 'owner')
    var key = isSel ? 'cardSel' : (hov ? 'cardHover' : 'card')
    if (!txNine(g, 'frame', key, r.x, r.y, r.w, r.h)) {
      roundRect(g, r.x, r.y, r.w, r.h, 6, isSel ? (0xFFDCD2BC | 0) : C.sand, isSel ? C.sage : C.line)
    }
    if (isSel) {
      // 선택 표시 — 왼쪽 세이지 띠
      fillRect(g, r.x + 2, r.y + 14, 2, r.h - 28, C.sage)
    }

    // 초상화 + Lv 칩
    var fx = r.x + cd.faceX
    var fy = r.y + cd.faceY
    drawPortrait(g, font, m, fx, fy, cd.face)
    var lvText = m.lv > 0 ? ('Lv.' + m.lv) : 'Lv.-'
    var lvW = Math.max(30, Math.round(textW(font, lvText)) + 12)
    var lvX = fx + Math.round((cd.face - lvW) / 2)
    var lvY = r.y + 40
    if (!txNine(g, 'frame', 'pillDark', lvX, lvY, lvW, 12)) roundRect(g, lvX, lvY, lvW, 12, 4, C.inkSoft, C.edgeDark)
    drawCenter(g, font, lvText, lvX + lvW / 2, lvY + 1, 1, C.cream, false)

    // 이름 + 배지
    var tx = r.x + cd.textX
    var rankText = S.rankLabel(m.rank)
    var micOn = !!(m.mic && m.online)
    var rankW = Math.round(textW(font, rankText)) + (isLead || m.rank === 'officer' ? 17 : 12)
    var micW = micOn ? (Math.round(textW(font, '음소거')) + 12) : 0
    var iconsW = isLead ? 40 : (m.online ? 34 : 22)
    var nameMax = r.w - cd.textX - 6 - iconsW - rankW - 5 - (micW > 0 ? micW + 4 : 0)
    if (nameMax < 22) nameMax = 22
    var nameShown = fit(font, m.name, nameMax)
    drawStr(g, font, nameShown, tx, r.y + 8, C.ink, false)
    var nameW = Math.min(nameMax, Math.round(textW(font, m.name)))
    var badgeX = tx + nameW + 5
    var rkind = (isLead || m.rank === 'officer') ? 'pillSage' : 'pillNeutral'
    var rdot = (isLead || m.rank === 'officer') ? C.sageLight : null
    var rw = pillBadge(g, font, rankText, badgeX, r.y + 7, 13, rkind, rdot)
    if (micOn) {
      pillBadge(g, font, '음소거', badgeX + rw + 4, r.y + 7, 13, 'pillAmber', null)
    }

    // 오른쪽 위 아이콘 — 왕관(파티장) / 핀(접속 중) · 온라인 점
    var dotSize = 9
    var dotX = r.x + r.w - 16
    if (!txIcon(g, m.online ? 'dotOn' : 'dotOff', dotX, r.y + 9, dotSize)) {
      dot(g, dotX + 4, r.y + 13, 2, m.online ? C.sage : C.inkFaint)
    }
    if (isLead) {
      if (!txIcon(g, 'crown', dotX - 17, r.y + 5, 14)) gemDot(g, dotX - 10, r.y + 12, 2, C.amber)
    } else if (m.online) {
      if (!txIcon(g, 'pin', dotX - 16, r.y + 6, 13)) gemDot(g, dotX - 10, r.y + 12, 2, C.terra)
    }

    // 체력 바 + 퍼센트
    var barX = tx
    var barY = r.y + 25
    var barW = 132
    var barH = 7
    var pct = S.hpPercent(m.hp, m.maxHp)
    drawHpBar(g, barX, barY, barW, barH, pct, m.online)
    drawStr(g, font, pct + '%', barX + barW + 6, r.y + 24, m.online ? C.ink : C.inkFaint, false)

    // 체력 수치
    var hpText = m.online ? (S.fmtInt(m.hp) + ' / ' + S.fmtInt(m.maxHp) + ' HP') : '오프라인'
    drawStr(g, font, fit(font, hpText, 150), barX, r.y + 36, C.inkSoft, false)

    // 좌표 · 거리
    drawStr(g, font, fit(font, memberPosText(m), 190), barX, r.y + 48, C.inkFaint, false)

    // 카드 선택 (버튼보다 먼저 넣어야 버튼이 클릭을 가져간다 — 역순 탐색)
    clicks.push({ x: r.x, y: r.y, w: r.w, h: r.h, kind: 'selMember', uuid: m.uuid })

    // 파티장용 [위임] [추방] — 파티장 카드가 아닌 사람에게
    if (st.canManage && m.rank !== 'owner') {
      var bsz = 16
      var by = r.y + r.h - 21
      var kickX = r.x + r.w - 20
      var swapX = kickX - 19
      var hovSwap = hit(mx, my, swapX, by, bsz, bsz)
      var hovKick = hit(mx, my, kickX, by, bsz, bsz)
      if (hovSwap) fillRect(g, swapX - 1, by - 1, bsz + 2, bsz + 2, C.hoverWash)
      if (hovKick) fillRect(g, kickX - 1, by - 1, bsz + 2, bsz + 2, C.dangerWash)
      if (!txIcon(g, 'swap', swapX, by, bsz)) drawCenter(g, font, '↑', swapX + bsz / 2, by + 4, 1, C.sage, false)
      if (!txIcon(g, 'kick', kickX, by, bsz)) drawCenter(g, font, '×', kickX + bsz / 2, by + 4, 1, C.red, false)
      clicks.push({ x: swapX, y: by, w: bsz, h: bsz, kind: 'transfer', name: m.name })
      clicks.push({ x: kickX, y: by, w: bsz, h: bsz, kind: 'kick', name: m.name })
    }
  }

  function drawMembers(g, font, mx, my, clicks) {
    var vis = visibleCards()
    var total = st.members.length
    var maxScroll = Math.max(0, total - vis)
    if (st.scroll > maxScroll) st.scroll = maxScroll
    if (st.scroll < 0) st.scroll = 0
    var count = Math.min(vis, total - st.scroll)
    for (var i = 0; i < count; i++) {
      var m = st.members[st.scroll + i]
      var r = cardRect(i)
      drawCard(g, font, m, r, mx, my, clicks, i)
    }
    // 빈 자리 — 남은 슬롯을 점선 카드로
    for (var e = count; e < vis; e++) {
      var er = cardRect(e)
      roundRect(g, er.x, er.y, er.w, er.h, 6, (0x1FD6CCB7 | 0), null)
      dashBorder(g, er.x, er.y, er.w, er.h, C.lineSoft, 5, 4)
      var icX = er.x + er.w / 2 - 8
      if (!txIcon(g, 'plus', icX, er.y + er.h / 2 - 20, 16)) dot(g, er.x + er.w / 2, er.y + er.h / 2 - 12, 3, C.inkFaint)
      drawCenter(g, font, '빈 자리', er.x + er.w / 2, er.y + er.h / 2 + 1, 1, C.inkFaint, false)
    }
    // 스크롤 막대
    if (maxScroll > 0) {
      var trackX = LEFT.x + LEFT.w + 3
      var trackY = LEFT.y
      var trackH = LEFT.viewH - 2
      fillRect(g, trackX, trackY, 2, trackH, C.lineSoft)
      var knobH = Math.max(14, Math.round(trackH * vis / total))
      var knobY = trackY + Math.round((trackH - knobH) * (st.scroll / maxScroll))
      fillRect(g, trackX, knobY, 2, knobH, C.sage)
    }
    // 아래 안내
    var fy = LEFT.footY
    var foot = st.hasParty
      ? ('파티원 ' + st.count + '명' + (st.invited > 0 ? ' · 초대 ' + st.invited + '명' : '') +
          (st.requests.length > 0 ? ' · 신청 ' + st.requests.length + '건' : ''))
      : ''
    drawStr(g, font, fit(font, foot, 190), LEFT.x, fy, C.inkSoft, false)
    if (maxScroll > 0) drawRight(g, font, '휠: 스크롤', LEFT.x + LEFT.w, fy, 1, C.inkFaint, false)
  }

  // ══════════════════════════════════════════════════════════════
  //  그리기 — 오른쪽 3탭
  // ══════════════════════════════════════════════════════════════
  function drawTabs(g, font, mx, my, clicks) {
    for (var i = 0; i < S.TABS.length; i++) {
      var t = S.TABS[i]
      var r = rightTabRect(i)
      var sel = (st.tab === t.id)
      var hov = hit(mx, my, r.x, r.y, r.w, r.h)
      var key = sel ? 'tab_on' : (hov ? 'tab_hover' : 'tab_off')
      if (!txNine(g, 'frame', key, r.x, r.y, r.w, r.h)) {
        roundRect(g, r.x, r.y, r.w, r.h, 5, sel ? C.sage : C.paper, sel ? C.sageDk : C.line)
      }
      drawCenter(g, font, fit(font, t.label, r.w - 6), r.x + r.w / 2, r.y + Math.round((r.h - 9) / 2),
        1, sel ? C.offwhite : (hov ? C.ink : C.inkSoft), false)
      clicks.push({ x: r.x, y: r.y, w: r.w, h: r.h, kind: 'tab', tab: t.id })
    }
  }

  // ── 멤버 탭 — 선택한 파티원 상세 카드 ─────────────────────────
  function drawTabMembers(g, font, mx, my, clicks) {
    var p = panelRect()
    if (!txNine(g, 'frame', 'panel', p.x, p.y, p.w, p.h)) {
      roundRect(g, p.x, p.y, p.w, p.h, 5, C.card, C.line)
    }
    var x = p.x + 8
    var w = p.w - 16
    var right = x + w
    var m = selMember()
    drawStr(g, font, '선택한 파티원', x, p.y + 7, C.inkSoft, false)
    if (!m) {
      drawCenter(g, font, '파티원을 고르세요', p.x + p.w / 2, p.y + 62, 1, C.inkFaint, false)
      return
    }
    // 초상화 + 이름 + 등급 + 생활 Lv
    var fy = p.y + 19
    drawPortrait(g, font, m, x, fy, 24)
    drawStr(g, font, fit(font, m.name, w - 36 - 64), x + 30, fy + 1, C.ink, false)
    var lvText = m.lv > 0 ? ('생활 Lv.' + m.lv) : '생활 기록 없음'
    drawRight(g, font, lvText, right, fy + 1, 1, C.inkSoft, false)
    var isLead = (m.rank === 'owner')
    var rkind = (isLead || m.rank === 'officer') ? 'pillSage' : 'pillNeutral'
    var rdot = (isLead || m.rank === 'officer') ? C.sageLight : null
    pillBadge(g, font, S.rankLabel(m.rank), x + 30, fy + 13, 11, rkind, rdot)
    if (m.online && m.mic) drawRight(g, font, '마이크 끔', right, fy + 14, 1, C.amber, false)

    // 상세 줄 — 라벨 / 값
    var lx = x
    var vx = x + 32
    var vw = w - 32
    var ly = p.y + 50
    var lh = 11
    var status = memberStatus(m)
    drawStr(g, font, '상태', lx, ly, C.inkFaint, false)
    drawStr(g, font, fit(font, status.text, vw), vx, ly, status.col, false)
    ly += lh
    drawStr(g, font, '위치', lx, ly, C.inkFaint, false)
    drawStr(g, font, fit(font, memberPosText(m), vw), vx, ly, C.ink, false)
    ly += lh
    var hpText = m.online ? (S.fmtInt(m.hp) + ' / ' + S.fmtInt(m.maxHp) + ' HP (' + S.hpPercent(m.hp, m.maxHp) + '%)') : '—'
    drawStr(g, font, '체력', lx, ly, C.inkFaint, false)
    drawStr(g, font, fit(font, hpText, vw), vx, ly, C.ink, false)
    ly += lh
    drawStr(g, font, '설명', lx, ly, C.inkFaint, false)
    drawStr(g, font, fit(font, st.desc ? st.desc : '—', vw), vx, ly, st.desc ? C.ink : C.inkFaint, false)
    ly += lh
    var allyText = '없음'
    if (st.allies.length > 0) {
      var a0 = st.allies[0]
      allyText = st.allies.length + '팀 · ' + String(a0.team || a0.name)
      if (st.allies.length > 1) allyText = allyText + ' 외'
    }
    drawStr(g, font, '동맹', lx, ly, C.inkFaint, false)
    drawStr(g, font, fit(font, allyText, vw), vx, ly, st.allies.length ? C.ink : C.inkFaint, false)

    // 파티장·부파티장 — 위임 / 내보내기 (선택한 파티원이 파티장이 아닐 때)
    if (st.canManage && m.rank !== 'owner') {
      var by = p.y + 106
      var bw2 = Math.round((w - 6) / 2)
      var hovT = hit(mx, my, x, by, bw2, 14)
      var hovK = hit(mx, my, x + bw2 + 6, by, bw2, 14)
      button(g, font, 'btn', 'btnHover', x, by, bw2, 14, '파티장 위임', hovT, true, C.ink)
      button(g, font, 'btnDanger', 'btnDangerHover', x + bw2 + 6, by, bw2, 14, '내보내기', hovK, true, C.offwhite)
      clicks.push({ x: x, y: by, w: bw2, h: 14, kind: 'transfer', name: m.name })
      clicks.push({ x: x + bw2 + 6, y: by, w: bw2, h: 14, kind: 'kick', name: m.name })
    }

    // 아래 — 음성 설정 바로가기 (오른쪽)
    var vsLabel = '음성 설정'
    var vsW = Math.round(textW(font, vsLabel))
    var vsX = right - vsW
    var vsY = p.y + p.h - 17
    var vsHov = hit(mx, my, vsX - 3, vsY - 2, vsW + 6, 13)
    if (vsHov) fillRect(g, vsX - 3, vsY + 9, vsW + 6, 1, C.sage)
    drawStr(g, font, vsLabel, vsX, vsY, vsHov ? C.sageDeep : C.sage, false)
    clicks.push({ x: vsX - 3, y: vsY - 2, w: vsW + 6, h: 13, kind: 'voiceSettings' })
  }

  // ── 초대 탭 (초대 / 동맹) ─────────────────────────────────────
  var invMode = 'invite'
  var INV_LIST_TOP = 114
  var INV_ROW_H = 21

  function visibleInvRows() {
    var area = PANEL.y + PANEL.h - 4 - INV_LIST_TOP
    return Math.max(1, Math.floor(area / INV_ROW_H))
  }

  function drawSearchField(g, font, x, y, w, h, hint) {
    if (!txNine(g, 'frame', 'field', x, y, w, h)) {
      roundRect(g, x, y, w, h, 4, (0xFFD8CEBA | 0), C.line)
      boxBorder(g, x, y, w, h, C.line)
    }
    if (!txIcon(g, 'search', x + 2, y + 2, 12)) dot(g, x + 7, y + 7, 2, C.inkFaint)
    var empty = !searchBox || String(searchBox.getValue() || '') === ''
    if (empty) drawStr(g, font, hint, x + 16, y + Math.round((h - 9) / 2), C.inkFaint, false)
  }

  function drawInviteRow(g, font, p, x, w, ry, mx, my, clicks) {
    var rowH = INV_ROW_H
    var hov = hit(mx, my, x, ry, w, rowH - 2)
    if (hov) fillRect(g, x, ry, w, rowH - 2, (0x33FFF7E0 | 0))
    drawPortrait(g, font, p, x + 1, ry + 2, 16)
    drawStr(g, font, fit(font, p.name, w - 78), x + 21, ry + 1, C.ink, false)
    drawStr(g, font, p.lv > 0 ? ('Lv.' + p.lv) : '생활 기록 없음', x + 21, ry + 10, C.inkFaint, false)
    var br = { x: x + w - 54, y: ry + 3, w: 54, h: 14 }
    var hovB = hit(mx, my, br.x, br.y, br.w, br.h)
    var wasSent = false
    for (var s2 = 0; s2 < st.sent.length; s2++) {
      if (String(st.sent[s2].name).toLowerCase() === String(p.name).toLowerCase()) wasSent = true
    }
    if (wasSent) {
      button(g, font, 'btn', 'btnHover', br.x, br.y, br.w, br.h, '초대함', false, false, C.inkFaint)
    } else if (p.canInvite) {
      button(g, font, 'btnSage', 'btnSageHover', br.x, br.y, br.w, br.h, '초대', hovB, true, C.offwhite)
      clicks.push({ x: br.x, y: br.y, w: br.w, h: br.h, kind: 'invite', name: p.name })
    } else {
      button(g, font, 'btn', 'btnHover', br.x, br.y, br.w, br.h, '파티 있음', false, false, C.inkFaint)
    }
  }

  function drawTabInvite(g, font, mx, my, clicks) {
    var p = panelRect()
    if (!txNine(g, 'frame', 'panel', p.x, p.y, p.w, p.h)) {
      roundRect(g, p.x, p.y, p.w, p.h, 5, C.card, C.line)
    }
    var x = p.x + 8
    var w = p.w - 16
    var y0 = p.y + 5
    // 모드 칩 — 초대 / 동맹 / 신청(들어온 가입 신청)
    var chips = [
      { id: 'invite', label: '초대' },
      { id: 'ally', label: '동맹' + (st.allies.length ? ' ' + st.allies.length : '') },
      { id: 'requests', label: '신청' + (st.requests.length ? ' ' + st.requests.length : '') }
    ]
    var cw = 44
    for (var i = 0; i < chips.length; i++) {
      var cp = chips[i]
      var cr = { x: x + i * (cw + 3), y: y0, w: cw, h: 13 }
      var on = invMode === cp.id
      var hovC = hit(mx, my, cr.x, cr.y, cr.w, cr.h)
      button(g, font, on ? 'btnSage' : 'btn', on ? 'btnSageHover' : 'btnHover', cr.x, cr.y, cr.w, cr.h,
        cp.label, hovC, true, on ? C.offwhite : C.ink)
      clicks.push({ x: cr.x, y: cr.y, w: cr.w, h: cr.h, kind: 'invMode', mode: cp.id })
    }

    if (invMode === 'ally') {
      drawTabAlly(g, font, mx, my, clicks, x, w, y0 + 22)
      return
    }
    if (invMode === 'requests') {
      drawTabRequests(g, font, mx, my, clicks)
      return
    }

    // 동맹 맺기 모드 — 파티에 속한 사람만 고른다
    if (st.allyFor) {
      drawStr(g, font, fit(font, '동맹으로 맺을 파티원을 고르세요', w - 38), x, y0 + 18, C.sageDeep, false)
      var cancelR = { x: x + w - 34, y: y0 + 16, w: 34, h: 13 }
      button(g, font, 'btn', 'btnHover', cancelR.x, cancelR.y, cancelR.w, cancelR.h, '취소',
        hit(mx, my, cancelR.x, cancelR.y, cancelR.w, cancelR.h), true, C.ink)
      clicks.push({ x: cancelR.x, y: cancelR.y, w: cancelR.w, h: cancelR.h, kind: 'allyCancel' })
      var topA = y0 + 32
      var rowHA = 21
      var visA = Math.max(1, Math.floor((p.y + p.h - 4 - topA) / rowHA))
      var listA = []
      for (var ia = 0; ia < st.online.length; ia++) if (!st.online[ia].canInvite) listA.push(st.online[ia])
      if (!listA.length) {
        drawCenter(g, font, '동맹을 맺을 수 있는 파티원이 없습니다', p.x + p.w / 2, topA + 26, 1, C.inkFaint, false)
        return
      }
      for (var ja = 0; ja < Math.min(visA, listA.length); ja++) {
        var pa = listA[ja]
        var rya = topA + ja * rowHA
        if (hit(mx, my, x, rya, w, rowHA - 2)) fillRect(g, x, rya, w, rowHA - 2, (0x33FFF7E0 | 0))
        drawPortrait(g, font, pa, x + 1, rya + 2, 16)
        drawStr(g, font, fit(font, pa.name, w - 62), x + 21, rya + 1, C.ink, false)
        drawStr(g, font, pa.lv > 0 ? ('Lv.' + pa.lv) : '생활 기록 없음', x + 21, rya + 10, C.inkFaint, false)
        var brA = { x: x + w - 44, y: rya + 3, w: 44, h: 14 }
        button(g, font, 'btnSage', 'btnSageHover', brA.x, brA.y, brA.w, brA.h, '동맹',
          hit(mx, my, brA.x, brA.y, brA.w, brA.h), true, C.offwhite)
        clicks.push({ x: brA.x, y: brA.y, w: brA.w, h: brA.h, kind: 'allyAdd', name: pa.name })
      }
      return
    }

    // 초대 — 검색 + 접속자 목록
    var fieldY = y0 + 17
    var fieldH = 17
    var fieldW = w - 50
    drawSearchField(g, font, x, fieldY, fieldW, fieldH, '플레이어 검색')
    var refR = { x: x + fieldW + 4, y: fieldY, w: 46, h: fieldH }
    var hovRef = hit(mx, my, refR.x, refR.y, refR.w, refR.h)
    button(g, font, 'btn', 'btnHover', refR.x, refR.y, refR.w, refR.h, '새로고침', hovRef, true, C.ink)
    clicks.push({ x: refR.x, y: refR.y, w: refR.w, h: refR.h, kind: 'refresh' })

    var q = searchBox ? String(searchBox.getValue() || '').toLowerCase().trim() : ''
    var list = []
    for (var i2 = 0; i2 < st.online.length; i2++) {
      var o = st.online[i2]
      if (q && String(o.name).toLowerCase().indexOf(q) < 0) continue
      list.push(o)
    }
    var top = fieldY + fieldH + 2
    var rowH = INV_ROW_H
    var vis = visibleInvRows()
    var maxScroll = Math.max(0, list.length - vis)
    if (st.invScroll > maxScroll) st.invScroll = maxScroll
    if (st.invScroll < 0) st.invScroll = 0
    if (!list.length) {
      drawCenter(g, font, st.online.length ? '검색 결과가 없습니다' : '접속 중인 다른 플레이어가 없습니다',
        p.x + p.w / 2, top + 26, 1, C.inkFaint, false)
      return
    }
    for (var j = 0; j < Math.min(vis, list.length - st.invScroll); j++) {
      var pp = list[st.invScroll + j]
      drawInviteRow(g, font, pp, x, w, top + j * rowH, mx, my, clicks)
    }
    if (maxScroll > 0) {
      var trackX = p.x + p.w - 3
      var area = p.y + p.h - 4 - top
      fillRect(g, trackX, top, 2, area, C.lineSoft)
      var knobH = Math.max(10, Math.round(area * vis / list.length))
      fillRect(g, trackX, top + Math.round((area - knobH) * (st.invScroll / maxScroll)), 2, knobH, C.sage)
    }
  }

  // ── 초대 탭 > 신청 (들어온 가입 신청 수락/거절) ────────────────
  function drawTabRequests(g, font, mx, my, clicks) {
    var p = panelRect()
    var x = p.x + 8
    var w = p.w - 16
    var y0 = p.y + 5
    if (!st.requests.length) {
      drawCenter(g, font, '들어온 가입 신청이 없습니다', p.x + p.w / 2, p.y + 62, 1, C.inkSoft, false)
      drawCenter(g, font, '파티 목록에서 신청을 받을 수 있어요', p.x + p.w / 2, p.y + 76, 1, C.inkFaint, false)
      if (st.freeJoin) drawCenter(g, font, '공개 파티 — 누구나 바로 가입', p.x + p.w / 2, p.y + 90, 1, C.sageDeep, false)
      return
    }
    drawStr(g, font, st.canManage ? '들어온 가입 신청' : '파티장·부파티장만 처리할 수 있어요', x, y0 + 17, C.inkSoft, false)
    var top2 = y0 + 30
    var vis = Math.max(1, Math.floor((p.y + p.h - 4 - top2) / REQ.rowH))
    var maxScroll = Math.max(0, st.requests.length - vis)
    if (st.reqScroll > maxScroll) st.reqScroll = maxScroll
    if (st.reqScroll < 0) st.reqScroll = 0
    var count = Math.min(vis, st.requests.length - st.reqScroll)
    for (var j = 0; j < count; j++) {
      var rq = st.requests[st.reqScroll + j]
      var ry = top2 + j * REQ.rowH
      if (hit(mx, my, x, ry, w, REQ.rowH - 2)) fillRect(g, x, ry, w, REQ.rowH - 2, (0x33FFF7E0 | 0))
      drawPortrait(g, font, { uuid: rq.uuid, name: rq.name, online: true, speaking: false }, x + 1, ry + 2, 16)
      var bw = REQ.btnW
      var bw2 = REQ.btnW2
      var bh = REQ.btnH
      var by = ry + Math.round((REQ.rowH - 2 - bh) / 2)
      var decX = x + w - bw2 - 2
      var accX = decX - bw - 3
      var nameMax = accX - (x + 21) - 4
      if (nameMax < 20) nameMax = 20
      drawStr(g, font, fit(font, rq.name, nameMax), x + 21, ry + 1, C.ink, false)
      drawStr(g, font, rq.lv > 0 ? ('Lv.' + rq.lv) : '생활 기록 없음', x + 21, ry + 10, C.inkFaint, false)
      var accOn = st.canManage
      button(g, font, accOn ? 'btnSage' : 'btn', 'btnSageHover', accX, by, bw, bh, '수락',
        accOn && hit(mx, my, accX, by, bw, bh), accOn, accOn ? C.offwhite : C.inkFaint)
      button(g, font, 'btn', 'btnHover', decX, by, bw2, bh, '거절',
        accOn && hit(mx, my, decX, by, bw2, bh), accOn, accOn ? C.red : C.inkFaint)
      if (accOn) {
        clicks.push({ x: accX, y: by, w: bw, h: bh, kind: 'reqAccept', uuid: rq.uuid })
        clicks.push({ x: decX, y: by, w: bw2, h: bh, kind: 'reqDecline', uuid: rq.uuid })
      }
    }
    if (maxScroll > 0) {
      var trackX = p.x + p.w - 3
      var area2 = p.y + p.h - 4 - top2
      fillRect(g, trackX, top2, 2, area2, C.lineSoft)
      var knobH = Math.max(10, Math.round(area2 * vis / st.requests.length))
      fillRect(g, trackX, top2 + Math.round((area2 - knobH) * (st.reqScroll / maxScroll)), 2, knobH, C.sage)
    }
  }

  // ── 초대 탭 > 동맹 ───────────────────────────────────────────
  function drawTabAlly(g, font, mx, my, clicks, x, w, top) {
    drawStr(g, font, fit(font, '동맹 파티 — 서로의 땅을 함께 씁니다', w), x, top, C.inkFaint, false)
    if (st.canManage) {
      var addR = { x: x + w - 62, y: top + 13, w: 62, h: 14 }
      button(g, font, 'btnSage', 'btnSageHover', addR.x, addR.y, addR.w, addR.h, '동맹 맺기',
        hit(mx, my, addR.x, addR.y, addR.w, addR.h), true, C.offwhite)
      clicks.push({ x: addR.x, y: addR.y, w: addR.w, h: addR.h, kind: 'allyPick' })
    }
    var listTop = top + 32
    var rows = st.allies
    if (!rows.length) {
      drawCenter(g, font, '아직 동맹이 없습니다', RIGHT.x + RIGHT.w / 2, listTop + 22, 1, C.inkFaint, false)
      drawCenter(g, font, '다른 파티원을 동맹으로 맺어 보세요', RIGHT.x + RIGHT.w / 2, listTop + 36, 1, C.inkFaint, false)
      return
    }
    var rowH = 21
    var area = PANEL.y + PANEL.h - 4 - listTop
    var vis = Math.max(1, Math.floor(area / rowH))
    for (var i = 0; i < Math.min(vis, rows.length); i++) {
      var a = rows[i]
      var ry = listTop + i * rowH
      fillRect(g, x, ry, w, rowH - 2, (0x2AFFF7E0 | 0))
      drawStr(g, font, fit(font, a.team || a.name, w - 48), x + 6, ry + 5, C.ink, false)
      if (st.canManage) {
        var rem = { x: x + w - 40, y: ry + 3, w: 38, h: 14 }
        button(g, font, 'btn', 'btnHover', rem.x, rem.y, rem.w, rem.h, '해제',
          hit(mx, my, rem.x, rem.y, rem.w, rem.h), true, C.red)
        clicks.push({ x: rem.x, y: rem.y, w: rem.w, h: rem.h, kind: 'allyRemove', uuid: a.uuid, name: a.team || a.name })
      }
    }
  }

  // ── 설정 탭 ──────────────────────────────────────────────────
  function drawTabSettings(g, font, mx, my, clicks) {
    var p = panelRect()
    if (!txNine(g, 'frame', 'panel', p.x, p.y, p.w, p.h)) {
      roundRect(g, p.x, p.y, p.w, p.h, 5, C.card, C.line)
    }
    var x = p.x + 8
    var w = p.w - 16
    drawStr(g, font, '파티 이름', x, p.y + 6, C.inkSoft, false)
    if (!txNine(g, 'frame', 'field', x, p.y + 16, w, 17)) roundRect(g, x, p.y + 16, w, 17, 4, (0xFFD8CEBA | 0), C.line)
    drawStr(g, font, '설명', x, p.y + 37, C.inkSoft, false)
    if (!txNine(g, 'frame', 'field', x, p.y + 47, w, 17)) roundRect(g, x, p.y + 47, w, 17, 4, (0xFFD8CEBA | 0), C.line)
    drawStr(g, font, '파티 색', x, p.y + 68, C.inkSoft, false)
    var swY = p.y + 78
    var sw = 16
    var gap = 4
    for (var i = 0; i < S.COLORS.length; i++) {
      var cx = x + i * (sw + gap)
      var col = S.COLORS[i].hex
      var hex = S.parseHex(col)
      var colInt = (0xFF000000 | (hex.r << 16) | (hex.g << 8) | hex.b) | 0
      var chosen = String(st.settingColor).toUpperCase() === String(col).toUpperCase()
      if (chosen) boxBorder(g, cx - 2, swY - 2, sw + 4, sw + 4, C.cream)
      fillRect(g, cx, swY, sw, sw, colInt)
      boxBorder(g, cx, swY, sw, sw, chosen ? C.sageDk : C.line)
      fillRect(g, cx + 1, swY + 1, sw - 2, 1, (0x55FFFFFF | 0))
      clicks.push({ x: cx, y: swY, w: sw, h: sw, kind: 'color', color: col })
    }
    var by = p.y + 101
    var saveR = { x: x + w - 64, y: by, w: 64, h: 16 }
    var disabled = !st.canManage
    button(g, font, disabled ? 'btn' : 'btnSage', 'btnSageHover', saveR.x, saveR.y, saveR.w, saveR.h, '적용',
      !disabled && hit(mx, my, saveR.x, saveR.y, saveR.w, saveR.h), !disabled, disabled ? C.inkFaint : C.offwhite)
    if (!disabled) clicks.push({ x: saveR.x, y: saveR.y, w: saveR.w, h: saveR.h, kind: 'settingsSave' })
    if (disabled) drawStr(g, font, '파티장만 바꿀 수 있습니다', x, by + 4, C.inkFaint, false)
    else drawStr(g, font, fit(font, 'FTB 저장', w - 70), x, by + 4, C.inkFaint, false)

    // 공개 파티 — 누구나 바로 가입 (FTB Teams FREE_TO_JOIN)
    var fjY = p.y + 122
    drawStr(g, font, '공개 파티', x, fjY + 2, C.ink, false)
    var fjText = st.freeJoin ? '누구나 바로 가입' : '신청 후 수락'
    var fjTr = { x: x + w - VOICE.tw, y: fjY, w: VOICE.tw, h: VOICE.th }
    drawRight(g, font, fit(font, fjText, fjTr.x - x - 46), fjTr.x - 6, fjY + 2, 1, st.freeJoin ? C.sageDeep : C.inkSoft, false)
    var fjHov = !disabled && hit(mx, my, fjTr.x - 2, fjTr.y - 2, fjTr.w + 4, fjTr.h + 4)
    drawToggle(g, fjTr.x, fjTr.y, st.freeJoin, fjHov, !disabled)
    if (!disabled) clicks.push({ x: fjTr.x - 2, y: fjTr.y - 2, w: fjTr.w + 4, h: fjTr.h + 4, kind: 'freeJoin' })
  }

  // ── 우측 하단 — 파티 보이스 · 청크 공유 · 그룹 보이스 · 액션 버튼 ──
  function drawVoiceRow(g, font, mx, my, clicks) {
    var f = VOICE
    var x = RIGHT.x
    var vOn = st.voiceOn
    var vReady = st.voiceReady
    var vCount = st.voiceCount
    drawStr(g, font, '파티 보이스', x + 2, f.y + 2, C.ink, false)
    var vState = !vReady ? '준비 안 됨' : (vOn ? ('켜짐 · ' + vCount + '/' + st.count) : '꺼짐')
    var vStateCol = !vReady ? C.inkFaint : (vOn ? C.sage : C.inkFaint)
    var vtr = voiceToggleRect()
    drawRight(g, font, vState, vtr.x - 6, f.y + 2, 1, vStateCol, false)
    var vHov = vReady && hit(mx, my, vtr.x - 2, vtr.y - 2, vtr.w + 4, vtr.h + 4)
    drawToggle(g, vtr.x, vtr.y, vOn && vReady, vHov, vReady)
    if (vReady) clicks.push({ x: vtr.x - 2, y: vtr.y - 2, w: vtr.w + 4, h: vtr.h + 4, kind: 'voice' })
  }

  function drawChunkRow(g, font, mx, my, clicks) {
    var c = CHUNK
    var x = RIGHT.x
    var canToggle = st.hasParty && st.canManage && st.chunkReady
    var on = st.chunkShare
    drawStr(g, font, '청크 공유', x + 2, c.y + 2, C.ink, false)
    var cState = !st.chunkReady ? 'FTB Chunks 없음' : (on ? '동맹에게 열림' : '파티만')
    var ctr = chunkToggleRect()
    drawRight(g, font, cState, ctr.x - 6, c.y + 2, 1, !st.chunkReady ? C.inkFaint : (on ? C.sage : C.inkSoft), false)
    var cHov = canToggle && hit(mx, my, ctr.x - 2, ctr.y - 2, ctr.w + 4, ctr.h + 4)
    drawToggle(g, ctr.x, ctr.y, on, cHov, canToggle)
    if (canToggle) clicks.push({ x: ctr.x - 2, y: ctr.y - 2, w: ctr.w + 4, h: ctr.h + 4, kind: 'chunk' })
  }

  // 그룹 보이스 줄 — 누르면 우리 그룹 보이스 UI(VoiceGroup_Client_v1)가 열린다 (없으면 pv-addon-groups 의 그룹 화면)
  function drawGroupRow(g, font, mx, my, clicks) {
    var gr = groupRect()
    var gi = groupInfo()
    var hov = hit(mx, my, gr.x, gr.y, gr.w, gr.h)
    if (!txNine(g, 'frame', 'rowBar', gr.x, gr.y, gr.w, gr.h)) {
      roundRect(g, gr.x, gr.y, gr.w, gr.h, 5, C.paperHi, C.line)
    }
    if (hov) fillRect(g, gr.x + 2, gr.y + 2, gr.w - 4, gr.h - 4, (0x2EFFF7E0 | 0))
    drawStr(g, font, '그룹 보이스', gr.x + 8, gr.y + 4, C.ink, false)
    var gText = !gi.ok ? '연결 안 됨' : (gi.has ? (gi.name + ' · ' + gi.online + '/' + gi.count) : '참여 없음')
    var gCol = !gi.ok ? C.inkFaint : (gi.has ? C.sage : C.inkSoft)
    drawRight(g, font, fit(font, gText, gr.w - 72), gr.x + gr.w - 18, gr.y + 4, 1, gCol, false)
    if (!txIcon(g, 'chevron', gr.x + gr.w - 13, gr.y + 3, 11)) {
      drawRight(g, font, '›', gr.x + gr.w - 5, gr.y + 4, 1, hov ? C.sage : C.inkSoft, false)
    }
    clicks.push({ x: gr.x, y: gr.y, w: gr.w, h: gr.h, kind: 'groups' })
  }

  function drawFooter(g, font, mx, my, clicks) {
    var br = footerBtnRects()
    if (!st.hasParty) {
      drawGroupRow(g, font, mx, my, clicks)
      var hovR = hit(mx, my, br.left.x, br.left.y, br.left.w, br.left.h)
      button(g, font, 'btn', 'btnHover', br.left.x, br.left.y, br.left.w, br.left.h, '새로고침', hovR, true, C.ink)
      clicks.push({ x: br.left.x, y: br.left.y, w: br.left.w, h: br.left.h, kind: 'refresh' })
      var hovC = hit(mx, my, br.right.x, br.right.y, br.right.w, br.right.h)
      button(g, font, 'btnSage', 'btnSageHover', br.right.x, br.right.y, br.right.w, br.right.h, '청크 지도', hovC, true, C.offwhite)
      clicks.push({ x: br.right.x, y: br.right.y, w: br.right.w, h: br.right.h, kind: 'chunksInfo' })
      return
    }

    drawVoiceRow(g, font, mx, my, clicks)
    drawChunkRow(g, font, mx, my, clicks)
    drawGroupRow(g, font, mx, my, clicks)

    var dangerLabel = st.isOwner ? '파티 해산' : '파티 탈퇴'
    var dangerKind = st.isOwner ? 'disband' : 'leave'
    var hovD = hit(mx, my, br.left.x, br.left.y, br.left.w, br.left.h)
    button(g, font, 'btnDanger', 'btnDangerHover', br.left.x, br.left.y, br.left.w, br.left.h, dangerLabel, hovD, true, C.offwhite)
    clicks.push({ x: br.left.x, y: br.left.y, w: br.left.w, h: br.left.h, kind: dangerKind })
    var hovI = hit(mx, my, br.right.x, br.right.y, br.right.w, br.right.h)
    button(g, font, 'btnSage', 'btnSageHover', br.right.x, br.right.y, br.right.w, br.right.h, '초대하기', hovI, true, C.offwhite)
    clicks.push({ x: br.right.x, y: br.right.y, w: br.right.w, h: br.right.h, kind: 'tab', tab: 'invite' })
  }

  // ══════════════════════════════════════════════════════════════
  //  그리기 — 미가입 화면 (새 파티 만들기 · 받은 초대)
  // ══════════════════════════════════════════════════════════════
  function drawCreateCard(g, font, mx, my, clicks) {
    var n = NOBODY.card
    if (!txNine(g, 'frame', 'card', n.x, n.y, n.w, n.h)) {
      roundRect(g, n.x, n.y, n.w, n.h, 6, C.sand, C.line)
    }
    var x = n.x + 14
    var w = n.w - 28
    if (!txIcon(g, 'banner', x, n.y + 10, 26)) dot(g, x + 13, n.y + 23, 4, C.sage)
    drawStrScaled(g, font, '새 파티 만들기', x + 34, n.y + 12, 1.25, C.ink, false)
    drawStr(g, font, fit(font, '이름을 정하면 바로 만들어집니다', w - 34), x + 34, n.y + 28, C.inkSoft, false)

    drawStr(g, font, '파티 이름', x, n.y + 44, C.inkSoft, false)
    drawRight(g, font, S.NAME_MIN + '~' + S.NAME_MAX + '자', x + w, n.y + 44, 1, C.inkFaint, false)
    var fb = { x: x, y: n.y + 54, w: w, h: 20 }
    if (!txNine(g, 'frame', 'field', fb.x, fb.y, fb.w, fb.h)) {
      roundRect(g, fb.x, fb.y, fb.w, fb.h, 4, (0xFFD8CEBA | 0), C.line)
    }
    if (!createBox || String(createBox.getValue() || '') === '') {
      drawStr(g, font, '예) 아스테리아 길드', fb.x + 8, fb.y + 6, C.inkFaint, false)
    }

    drawStr(g, font, '파티 색', x, n.y + 79, C.inkSoft, false)
    var sw = 20
    var gap = 5
    var swY = n.y + 89
    for (var i = 0; i < S.COLORS.length; i++) {
      var cx = x + i * (sw + gap)
      var hex = S.parseHex(S.COLORS[i].hex)
      var colInt = (0xFF000000 | (hex.r << 16) | (hex.g << 8) | hex.b) | 0
      var chosen = String(st.settingColor).toUpperCase() === String(S.COLORS[i].hex).toUpperCase()
      if (chosen) boxBorder(g, cx - 2, swY - 2, sw + 4, sw + 4, C.cream)
      fillRect(g, cx, swY, sw, sw, colInt)
      boxBorder(g, cx, swY, sw, sw, chosen ? C.sageDk : C.line)
      fillRect(g, cx + 1, swY + 1, sw - 2, 1, (0x55FFFFFF | 0))
      clicks.push({ x: cx, y: swY, w: sw, h: sw, kind: 'color', color: S.COLORS[i].hex })
    }

    var mk = { x: x, y: n.y + 114, w: w, h: 22 }
    button(g, font, 'btnSage', 'btnSageHover', mk.x, mk.y, mk.w, mk.h, '파티 만들기',
      hit(mx, my, mk.x, mk.y, mk.w, mk.h), true, C.offwhite)
    clicks.push({ x: mk.x, y: mk.y, w: mk.w, h: mk.h, kind: 'create' })
  }

  function visibleRecvRows() {
    var iv = NOBODY.inv
    var area = iv.y + iv.h - 4 - (iv.y + 20)
    return Math.max(1, Math.floor(area / RECV.rowH))
  }

  function drawInvitePanel(g, font, mx, my, clicks) {
    var iv = NOBODY.inv
    if (!txNine(g, 'frame', 'panel', iv.x, iv.y, iv.w, iv.h)) {
      roundRect(g, iv.x, iv.y, iv.w, iv.h, 5, C.card, C.line)
    }
    var x = iv.x + 10
    var w = iv.w - 20
    drawStr(g, font, '받은 초대', x, iv.y + 6, C.inkSoft, false)
    drawRight(g, font, st.invites.length ? (st.invites.length + '건') : '', x + w, iv.y + 6, 1, C.sage, false)
    if (!st.invites.length) {
      drawCenter(g, font, '받은 초대가 없습니다', iv.x + iv.w / 2, iv.y + 34, 1, C.inkSoft, false)
      drawCenter(g, font, '초대되면 채팅에 [수락] 단추가 뜹니다', iv.x + iv.w / 2, iv.y + 47, 1, C.inkFaint, false)
      return
    }
    var rowH = RECV.rowH
    var top = iv.y + 20
    var vis = visibleRecvRows()
    var maxScroll = Math.max(0, st.invites.length - vis)
    if (st.recvScroll > maxScroll) st.recvScroll = maxScroll
    if (st.recvScroll < 0) st.recvScroll = 0
    var count = Math.min(vis, st.invites.length - st.recvScroll)
    for (var j = 0; j < count; j++) {
      var inv = st.invites[st.recvScroll + j]
      var ry = top + j * rowH
      if (hit(mx, my, x, ry, w, rowH - 2)) fillRect(g, x, ry, w, rowH - 2, (0x2AFFF7E0 | 0))
      var hex2 = S.parseHex(inv.color)
      var cInt = (0xFF000000 | (hex2.r << 16) | (hex2.g << 8) | hex2.b) | 0
      fillRect(g, x + 4, ry + 6, 3, 11, cInt)
      var aw = 44
      var aw2 = 32
      var bh = RECV.btnH
      var rr = { x: x + w - aw2 - 2, y: ry + Math.round((rowH - 2 - bh) / 2), w: aw2, h: bh }
      var ar = { x: rr.x - aw - 3, y: rr.y, w: aw, h: bh }
      var textMax = ar.x - (x + 11) - 4
      drawStr(g, font, fit(font, inv.name, textMax), x + 11, ry + 2, C.ink, false)
      var sub2 = inv.inviter + '님 초대' + (inv.count > 0 ? ' · ' + inv.count + '명' : '')
      drawStr(g, font, fit(font, sub2, textMax), x + 11, ry + 11, C.inkSoft, false)
      button(g, font, 'btnSage', 'btnSageHover', ar.x, ar.y, aw, bh, '수락', hit(mx, my, ar.x, ar.y, aw, bh), true, C.offwhite)
      button(g, font, 'btn', 'btnHover', rr.x, rr.y, aw2, bh, '거절', hit(mx, my, rr.x, rr.y, aw2, bh), true, C.ink)
      clicks.push({ x: ar.x, y: ar.y, w: aw, h: bh, kind: 'accept', short: inv.short })
      clicks.push({ x: rr.x, y: rr.y, w: aw2, h: bh, kind: 'decline', short: inv.short })
    }
    if (maxScroll > 0) {
      var trackX = iv.x + iv.w - 4
      var area = iv.y + iv.h - 4 - top
      fillRect(g, trackX, top, 2, area, C.lineSoft)
      var knobH = Math.max(8, Math.round(area * vis / st.invites.length))
      fillRect(g, trackX, top + Math.round((area - knobH) * (st.recvScroll / maxScroll)), 2, knobH, C.sage)
    }
  }

  // ══════════════════════════════════════════════════════════════
  //  그리기 — 서버 파티 목록 (미가입 오른쪽 · 가입 화면 [파티 목록] 탭 공용)
  // ══════════════════════════════════════════════════════════════
  var PARTY_LIST_ROW = { h: 28, step: 30, btnW: 52, btnH: 13 }

  function partyPanelRect() {
    if (st.hasParty) return panelRect()
    return NOBODY.list
  }
  function partyListTop() { return partyPanelRect().y + (st.hasParty ? 20 : 22) }
  function visiblePartyRows() {
    var p = partyPanelRect()
    var area = p.y + p.h - 4 - partyListTop()
    return Math.max(1, Math.floor(area / PARTY_LIST_ROW.step))
  }

  function partyRowButton(pt) {
    if (pt.status === 'member') return { text: '내 파티', enabled: false, kind: 'btn', act: '' }
    if (st.hasParty) return { text: '파티 있음', enabled: false, kind: 'btn', act: '' }
    if (pt.status === 'invited') return { text: '초대 수락', enabled: true, kind: 'btnSage', act: 'accept' }
    if (pt.status === 'requested') return { text: '신청됨', enabled: false, kind: 'btn', act: '' }
    if (st.maxSize > 0 && pt.count >= st.maxSize) return { text: '인원 마감', enabled: false, kind: 'btn', act: '' }
    return { text: '가입 신청', enabled: true, kind: 'btnSage', act: 'joinReq' }
  }

  function drawPartyRow(g, font, pt, x, y, w, h, mx, my, clicks) {
    var hov = hit(mx, my, x, y, w, h)
    if (!txNine(g, 'frame', hov ? 'cardHover' : 'card', x, y, w, h)) {
      roundRect(g, x, y, w, h, 4, hov ? (0xFFDCD2BC | 0) : C.sand, C.line)
    }
    var hex = S.parseHex(pt.color)
    var cInt = (0xFF000000 | (hex.r << 16) | (hex.g << 8) | hex.b) | 0
    fillRect(g, x + 4, y + 7, 3, 13, cInt)

    var br = partyRowButton(pt)
    var btnW = PARTY_LIST_ROW.btnW
    var btnH = PARTY_LIST_ROW.btnH
    var btnX = x + w - btnW - 4
    var btnY = y + 12

    // 1줄 — 파티 이름 (왼쪽) · 온라인/전체 인원 (오른쪽)
    var countText = '온라인 ' + pt.online + '/' + pt.count
    var countW = Math.round(textW(font, countText))
    var nameMax = w - 10 - countW - 12
    if (nameMax < 24) nameMax = 24
    drawStr(g, font, fit(font, pt.name, nameMax), x + 10, y + 2, C.ink, false)
    drawRight(g, font, countText, x + w - 5, y + 2, 1, pt.online > 0 ? C.sageDeep : C.inkFaint, false)

    // 2줄 — 파티장 (+ 공개 표시) · 오른쪽 단추
    var sub = (pt.freeJoin ? '공개 · ' : '') + '파티장 ' + pt.owner
    var subMax = btnX - (x + 10) - 4
    if (subMax < 24) subMax = 24
    drawStr(g, font, fit(font, sub, subMax), x + 10, y + 13, pt.freeJoin ? C.sageDeep : C.inkSoft, false)

    var hovB = br.enabled && hit(mx, my, btnX, btnY, btnW, btnH)
    var key = br.enabled ? br.kind : 'btn'
    var keyH = br.enabled && br.kind === 'btnSage' ? 'btnSageHover' : 'btnHover'
    button(g, font, key, keyH, btnX, btnY, btnW, btnH, br.text, hovB, br.enabled, br.enabled ? C.offwhite : C.inkFaint)
    if (br.enabled) clicks.push({ x: btnX, y: btnY, w: btnW, h: btnH, kind: br.act, short: pt.short })
  }

  function drawPartyList(g, font, mx, my, clicks) {
    var p = partyPanelRect()
    if (!txNine(g, 'frame', 'panel', p.x, p.y, p.w, p.h)) {
      roundRect(g, p.x, p.y, p.w, p.h, 5, C.card, C.line)
    }
    var x = p.x + 8
    var w = p.w - 16
    drawStr(g, font, '서버 파티 목록', x, p.y + 6, C.inkSoft, false)
    drawRight(g, font, st.partyList.length ? (st.partyList.length + '곳') : '', x + w, p.y + 6, 1, C.sage, false)
    if (!st.partyList.length) {
      var cy = p.y + Math.round(p.h * 0.42)
      drawCenter(g, font, '아직 만들어진 파티가 없습니다', p.x + p.w / 2, cy, 1, C.inkSoft, false)
      drawCenter(g, font, '첫 파티를 만들어 보세요', p.x + p.w / 2, cy + 14, 1, C.inkFaint, false)
      return
    }
    var rowH = PARTY_LIST_ROW.h
    var step = PARTY_LIST_ROW.step
    var top = partyListTop()
    var vis = visiblePartyRows()
    var maxScroll = Math.max(0, st.partyList.length - vis)
    if (st.listScroll > maxScroll) st.listScroll = maxScroll
    if (st.listScroll < 0) st.listScroll = 0
    var count = Math.min(vis, st.partyList.length - st.listScroll)
    for (var i = 0; i < count; i++) {
      var pt = st.partyList[st.listScroll + i]
      drawPartyRow(g, font, pt, x, top + i * step, w, rowH, mx, my, clicks)
    }
    if (maxScroll > 0) {
      var trackX = p.x + p.w - 3
      var area = p.y + p.h - 4 - top
      fillRect(g, trackX, top, 2, area, C.lineSoft)
      var knobH = Math.max(10, Math.round(area * vis / st.partyList.length))
      fillRect(g, trackX, top + Math.round((area - knobH) * (st.listScroll / maxScroll)), 2, knobH, C.sage)
    }
  }

  // 가입 화면 [파티 목록] 탭 — 다른 파티 구경 (가입은 미가입 상태에서)
  function drawTabBrowse(g, font, mx, my, clicks) {
    drawPartyList(g, font, mx, my, clicks)
  }

  function drawNoParty(g, font, mx, my, clicks) {
    drawCreateCard(g, font, mx, my, clicks)
    drawInvitePanel(g, font, mx, my, clicks)
    drawPartyList(g, font, mx, my, clicks)
  }

  // ══════════════════════════════════════════════════════════════
  //  그리기 — 확인 창 · 알림
  // ══════════════════════════════════════════════════════════════
  function drawConfirm(g, font, mx, my, clicks) {
    if (!st.confirm) return
    var cf = CONFIRM
    var r = confirmRects()
    if (!txNine(g, 'frame', 'shadow', r.cx - 6, r.cy - 4, cf.w + 12, cf.h + 10)) {}
    if (!txNine(g, 'frame', 'win', r.cx, r.cy, cf.w, cf.h)) {
      roundRect(g, r.cx, r.cy, cf.w, cf.h, 10, C.paperHi, C.edgeDark)
      boxBorder(g, r.cx + 4, r.cy + 4, cf.w - 8, cf.h - 8, C.line)
    }
    var tx = r.cx + 18
    drawStrScaled(g, font, st.confirm.title, tx, r.cy + 14, 1.2, C.ink, false)
    var lines = String(st.confirm.body || '').split('\n')
    for (var i = 0; i < lines.length && i < 3; i++) {
      drawStr(g, font, fit(font, lines[i], cf.w - 36), tx, r.cy + 36 + i * 11, C.inkSoft, false)
    }
    button(g, font, 'btn', 'btnHover', r.cancel.x, r.cancel.y, r.cancel.w, r.cancel.h, '취소',
      hit(mx, my, r.cancel.x, r.cancel.y, r.cancel.w, r.cancel.h), true, C.ink)
    button(g, font, 'btnDanger', 'btnDangerHover', r.ok.x, r.ok.y, r.ok.w, r.ok.h, st.confirm.ok || '확인',
      hit(mx, my, r.ok.x, r.ok.y, r.ok.w, r.ok.h), true, C.offwhite)
    clicks.push({ x: r.cancel.x, y: r.cancel.y, w: r.cancel.w, h: r.cancel.h, kind: 'confirmCancel' })
    clicks.push({ x: r.ok.x, y: r.ok.y, w: r.ok.w, h: r.ok.h, kind: 'confirmOk' })
  }

  function drawToast(g, font) {
    if (!st.msg) return
    var age = Date.now() - st.msgAt
    if (age > 4000) return
    var col = st.msgKind === 'err' ? (0xFFFFD2C2 | 0) : (st.msgKind === 'ok' ? (0xFFD6EFC0 | 0) : C.cream)
    var w = Math.min(M.w - 40, textW(font, st.msg) + 26)
    var x = Math.round(M.x + (M.w - w) / 2)
    var y = 301
    if (!txNine(g, 'frame', 'pillDark', x, y, w, 13)) {
      roundRect(g, x, y, w, 13, 5, C.edgeDark, C.sageDk)
    }
    drawCenter(g, font, fit(font, st.msg, w - 14), M.x + M.w / 2, y + 2, 1, col, false)
  }

  // ══════════════════════════════════════════════════════════════
  //  입력칸 (EditBox)
  // ══════════════════════════════════════════════════════════════
  var createBox = null
  var searchBox = null
  var nameBox = null
  var descBox = null

  function newBox(screen, x, y, w, h, hint, maxLen, value) {
    if (!McEditBox) return null
    var b = new McEditBox(screen.font, Math.round(x), Math.round(y), Math.round(w), Math.round(h), Text.of(hint))
    try { b.setMaxLength(maxLen) } catch (e1) {}
    try { b.setValue(String(value || '')) } catch (e2) {}
    try { b.setBordered(false) } catch (e3) {}
    try { b.setTextColor((0xFF2E2A22 | 0)) } catch (e4) {}
    try { b.setTextShadow(false) } catch (e5) {}
    return b
  }

  function screenPos(L, x, y, w, h) {
    return {
      x: L.ox + x * L.k,
      y: L.oy + y * L.k,
      w: Math.max(8, w * L.k),
      h: Math.max(6, h * L.k)
    }
  }

  function placeBox(b, L, x, y, w, h) {
    if (!b) return
    var p = screenPos(L, x, y, w, h)
    try { b.setX(Math.round(p.x)) } catch (e1) {
      try { b.x = Math.round(p.x) } catch (e2) {}
    }
    try { b.setY(Math.round(p.y)) } catch (e3) {
      try { b.y = Math.round(p.y) } catch (e4) {}
    }
    try { b.setWidth(Math.round(p.w)) } catch (e5) {
      try { b.width = Math.round(p.w) } catch (e6) {}
    }
  }

  function syncBoxes(screen) {
    if (!screen) return
    var L = layout(screen.width, screen.height)
    var nc = NOBODY.card
    if (createBox) placeBox(createBox, L, nc.x + 14 + 6, nc.y + 54 + 3, nc.w - 28 - 12, 13)
    if (searchBox) placeBox(searchBox, L, RIGHT.x + 8 + 16, PANEL.y + 5 + 17 + 2, RIGHT.w - 16 - 50 - 20, 13)
    if (nameBox) placeBox(nameBox, L, RIGHT.x + 12, PANEL.y + 19, RIGHT.w - 24, 12)
    if (descBox) placeBox(descBox, L, RIGHT.x + 12, PANEL.y + 50, RIGHT.w - 24, 12)
    try { if (createBox) createBox.visible = !st.hasParty } catch (e1) {}
    try { if (searchBox) searchBox.visible = st.hasParty && st.tab === 'invite' && invMode === 'invite' && !st.allyFor } catch (e2) {}
    try {
      if (nameBox) nameBox.visible = st.hasParty && st.tab === 'settings' && st.canManage
      if (descBox) descBox.visible = st.hasParty && st.tab === 'settings' && st.canManage
    } catch (e3) {}
  }

  function drawBox(g, b, screen, mx, my) {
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

  function syncBoxValues() {
    var focused = null
    try { focused = currentScreen ? currentScreen.getFocused() : null } catch (eFoc) { focused = null }
    if (focused === nameBox || focused === descBox) return
    if (!st.dirty) {
      if (nameBox && st.hasParty && st.tab === 'settings') {
        try { if (String(nameBox.getValue() || '') !== st.name) nameBox.setValue(st.name) } catch (e1) {}
      }
      if (descBox && st.hasParty && st.tab === 'settings') {
        try { if (String(descBox.getValue() || '') !== st.desc) descBox.setValue(st.desc) } catch (e2) {}
      }
    }
  }

  // ══════════════════════════════════════════════════════════════
  //  동작
  // ══════════════════════════════════════════════════════════════
  function switchTab(id) {
    st.tab = id
    st.tabAt = Date.now()
    st.scroll = 0
    st.invScroll = 0
    st.dirty = false
    sound('UI_BUTTON_CLICK', 1.2)
    syncBoxes(currentScreen)
    syncBoxValues()
  }

  function openScreen() {
    var scr = makeScreen()
    currentScreen = scr
    try { mc.setScreen(scr) } catch (e) {
      console.error(logTag + '화면 열기 실패: ' + e)
      currentScreen = null
    }
  }

  function closeScreen() {
    sound('UI_BUTTON_CLICK', 0.9)
    try { sendAct({ act: ACT.CLOSE }) } catch (e) {}
    try { mc.setScreen(null) } catch (e2) {}
    currentScreen = null
    pendingOpen = false
  }

  function askConfirm(kind, title, body, okLabel, payload) {
    st.confirm = { kind: kind, title: title, body: body, ok: okLabel }
    if (payload) {
      for (var k in payload) st.confirm[k] = payload[k]
    }
    sound('UI_BUTTON_CLICK', 0.8)
  }

  function doConfirm() {
    var c = st.confirm
    st.confirm = null
    if (!c) return
    sound('UI_BUTTON_CLICK', 1.1)
    if (c.kind === 'kick') sendAct({ act: ACT.KICK, name: c.name })
    else if (c.kind === 'transfer') sendAct({ act: ACT.TRANSFER, name: c.name })
    else if (c.kind === 'leave') sendAct({ act: ACT.LEAVE })
    else if (c.kind === 'disband') sendAct({ act: ACT.DISBAND })
  }

  function doCreate() {
    var name = createBox ? String(createBox.getValue() || '') : ''
    name = S.cleanPartyName(name)
    if (!S.validPartyName(name)) {
      st.msg = '파티 이름은 ' + S.NAME_MIN + '~' + S.NAME_MAX + '자로 지어 주세요.'
      st.msgKind = 'err'
      st.msgAt = Date.now()
      notifySfx('decline')
      return
    }
    sound('UI_BUTTON_CLICK', 1.2)
    sendAct({ act: ACT.CREATE, name: name, desc: '', color: st.settingColor })
  }

  function doSettings() {
    var nm = nameBox ? String(nameBox.getValue() || '') : st.name
    var ds = descBox ? String(descBox.getValue() || '') : st.desc
    nm = S.cleanPartyName(nm)
    if (!S.validPartyName(nm)) {
      st.msg = '파티 이름은 ' + S.NAME_MIN + '~' + S.NAME_MAX + '자로 지어 주세요.'
      st.msgKind = 'err'
      st.msgAt = Date.now()
      notifySfx('decline')
      return
    }
    sound('UI_BUTTON_CLICK', 1.2)
    st.dirty = false
    sendAct({ act: ACT.SETTINGS, name: nm, desc: ds, color: st.settingColor })
  }

  function handleClick(kind, a, mx, my) {
    if (kind === 'sideTab') return switchSideTab(a.id)
    if (kind === 'close') return closeScreen()
    if (kind === 'tab') return switchTab(a.tab)
    if (kind === 'selMember') {
      st.selUuid = a.uuid
      sound('UI_BUTTON_CLICK', 1.3)
      return
    }
    if (kind === 'invite') {
      sound('UI_BUTTON_CLICK', 1.3)
      sendAct({ act: ACT.INVITE, name: a.name })
      return
    }
    if (kind === 'kick') {
      return askConfirm('kick', '파티원 내보내기', '「' + a.name + '」 님을 파티에서 내보낼까요?\n내보낸 사람은 다시 초대해야 합니다.', '내보내기', { name: a.name })
    }
    if (kind === 'transfer') {
      return askConfirm('transfer', '파티장 위임', '「' + a.name + '」 님에게 파티장을 넘길까요?\n넘긴 뒤에는 내가 파티원이 됩니다.', '위임', { name: a.name })
    }
    if (kind === 'leave') {
      return askConfirm('leave', '파티 탈퇴', '이 파티에서 나갈까요?\n파티 땅에서 함께 쓰던 권한도 사라집니다.', '탈퇴')
    }
    if (kind === 'disband') {
      return askConfirm('disband', '파티 해산', '파티를 해산할까요?\n파티원 전원이 파티에서 나가게 됩니다.', '해산')
    }
    if (kind === 'invMode') {
      invMode = a.mode
      st.allyFor = false
      sound('UI_BUTTON_CLICK', 1.3)
      return
    }
    if (kind === 'allyPick') {
      invMode = 'invite'
      st.allyFor = true
      sound('UI_BUTTON_CLICK', 1.2)
      return
    }
    if (kind === 'allyCancel') {
      st.allyFor = false
      return
    }
    if (kind === 'allyAdd') {
      sound('UI_BUTTON_CLICK', 1.3)
      st.allyFor = false
      sendAct({ act: ACT.ALLY_ADD, name: a.name })
      return
    }
    if (kind === 'allyRemove') {
      sound('UI_BUTTON_CLICK', 1.2)
      sendAct({ act: ACT.ALLY_REMOVE, uuid: a.uuid })
      return
    }
    if (kind === 'voice') {
      if (!st.voiceReady) return
      sound('UI_BUTTON_CLICK', 1.2)
      sendAct({ act: ACT.VOICE, on: st.voiceOn ? 0 : 1 })
      return
    }
    if (kind === 'voiceSettings') {
      sound('UI_BUTTON_CLICK', 1.1)
      openVoiceSettings()
      return
    }
    if (kind === 'groups') {
      sound('UI_BUTTON_CLICK', 1.1)
      openVoiceGroupUI()
      return
    }
    if (kind === 'chunk') {
      if (!st.canManage) return
      sound('UI_BUTTON_CLICK', 1.2)
      sendAct({ act: ACT.CHUNK, on: st.chunkShare ? 0 : 1 })
      return
    }
    if (kind === 'refresh') {
      sound('UI_BUTTON_CLICK', 1.2)
      sendAct({ act: ACT.PING })
      return
    }
    if (kind === 'chunksInfo') {
      // 영토 보호 화면(/청크)으로 넘긴다 — 없으면 안내만
      sound('UI_BUTTON_CLICK', 1.1)
      if (!runCommand('청크')) {
        st.msg = 'FTB Chunks 지도(J)에서 청크를 claim 하면 파티 땅이 됩니다.'
        st.msgKind = ''
        st.msgAt = Date.now()
      }
      return
    }
    if (kind === 'color') {
      st.settingColor = a.color
      st.dirty = true
      sound('UI_BUTTON_CLICK', 1.4)
      return
    }
    if (kind === 'create') return doCreate()
    if (kind === 'settingsSave') return doSettings()
    if (kind === 'accept') {
      sound('UI_BUTTON_CLICK', 1.3)
      sendAct({ act: ACT.ACCEPT, short: a.short })
      return
    }
    if (kind === 'decline') {
      sound('UI_BUTTON_CLICK', 1.0)
      sendAct({ act: ACT.DECLINE, short: a.short })
      return
    }
    if (kind === 'joinReq') {
      sound('UI_BUTTON_CLICK', 1.3)
      sendAct({ act: ACT.JOIN_REQUEST, short: a.short })
      return
    }
    if (kind === 'reqAccept') {
      sound('UI_BUTTON_CLICK', 1.3)
      sendAct({ act: ACT.REQ_ACCEPT, uuid: a.uuid })
      return
    }
    if (kind === 'reqDecline') {
      sound('UI_BUTTON_CLICK', 1.0)
      sendAct({ act: ACT.REQ_DECLINE, uuid: a.uuid })
      return
    }
    if (kind === 'freeJoin') {
      if (!st.canManage) return
      sound('UI_BUTTON_CLICK', 1.2)
      sendAct({ act: ACT.FREE_JOIN, on: st.freeJoin ? 0 : 1 })
      return
    }
    if (kind === 'confirmCancel') { st.confirm = null; sound('UI_BUTTON_CLICK', 0.9); return }
    if (kind === 'confirmOk') return doConfirm()
  }

  // ══════════════════════════════════════════════════════════════
  //  화면 클래스
  // ══════════════════════════════════════════════════════════════
  var clickPool = []

  function makeScreen() {
    var scr = new JavaAdapter(McScreen, {
      init() {
        this.super$init()
        var L = layout(this.width, this.height)
        createBox = newBox(this, 0, 0, 10, 10, '파티 이름', S.NAME_MAX, '')
        searchBox = newBox(this, 0, 0, 10, 10, '플레이어 검색', 16, '')
        nameBox = newBox(this, 0, 0, 10, 10, '파티 이름', S.NAME_MAX, st.name)
        descBox = newBox(this, 0, 0, 10, 10, '설명', S.DESC_MAX, st.desc)
        syncBoxes(this)
        syncBoxValues()
      },

      renderBackground(g, mx, my, pt) {
        // 바닐라 어둡기만 — 게임 화면이 비쳐 보인다
        this.super$renderBackground(g, mx, my, pt)
      },

      render(g, mx, my, pt) {
        try {
          var font = this.font
          var L = layout(this.width, this.height)
          var k = L.k
          var vmx = (mx - L.ox) / k
          var vmy = (my - L.oy) / k
          syncBoxes(this)
          syncBoxValues()
          if (st.confirm) fillRect(g, 0, 0, this.width, this.height, C.dimSoft)
          try {
            g.pose().pushPose()
            g.pose().translate(L.ox, L.oy, 0)
            if (k !== 1) g.pose().scale(k, k, 1)
          } catch (eP) {}
          clickPool = []
          drawWindow(g)
          drawSidebar(g, font, vmx, vmy, clickPool)
          drawHeader(g, font, vmx, vmy, clickPool)
          if (st.hasParty) {
            drawTabs(g, font, vmx, vmy, clickPool)
            drawMembers(g, font, vmx, vmy, clickPool)
            if (st.tab === 'members') drawTabMembers(g, font, vmx, vmy, clickPool)
            else if (st.tab === 'invite') drawTabInvite(g, font, vmx, vmy, clickPool)
            else if (st.tab === 'browse') drawTabBrowse(g, font, vmx, vmy, clickPool)
            else drawTabSettings(g, font, vmx, vmy, clickPool)
            drawFooter(g, font, vmx, vmy, clickPool)
          } else {
            drawNoParty(g, font, vmx, vmy, clickPool)
            drawFooter(g, font, vmx, vmy, clickPool)
          }
          drawToast(g, font)
          drawConfirm(g, font, vmx, vmy, clickPool)
          try { g.pose().popPose() } catch (ePop) {}
          // 입력칸은 화면 좌표에 직접 그린다 (글자 크기는 게임 폰트 그대로)
          drawBox(g, createBox, this, mx, my)
          drawBox(g, searchBox, this, mx, my)
          drawBox(g, nameBox, this, mx, my)
          drawBox(g, descBox, this, mx, my)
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
          // 입력칸 먼저
          var boxes = [createBox, searchBox, nameBox, descBox]
          for (var b = 0; b < boxes.length; b++) {
            var box = boxes[b]
            if (!boxAt(box, mx, my)) continue
            try { this.setFocused(box) } catch (eF) {}
            try { box.mouseClicked(mx, my, button) } catch (eC) {}
            return true
          }
          try { this.setFocused(null) } catch (eNull) {}
          for (var i = clickPool.length - 1; i >= 0; i--) {
            var a = clickPool[i]
            if (!hit(vx, vy, a.x, a.y, a.w, a.h)) continue
            handleClick(a.kind, a, vx, vy)
            return true
          }
          return false
        } catch (e) {
          console.error(logTag + '클릭 오류: ' + e)
          return true
        }
      },

      mouseScrolled(mx, my, sx, sy) {
        var L = layout(this.width, this.height)
        var vx = (mx - L.ox) / L.k
        var vy = (my - L.oy) / L.k
        if (st.confirm) return false
        if (!st.hasParty) {
          // 서버 파티 목록 (오른쪽)
          var lr = NOBODY.list
          if (vx >= lr.x && vx <= lr.x + lr.w && vy >= lr.y && vy <= lr.y + lr.h) {
            var maxL = Math.max(0, st.partyList.length - visiblePartyRows())
            if (maxL <= 0) return false
            if (sy > 0 && st.listScroll > 0) { st.listScroll--; return true }
            if (sy < 0 && st.listScroll < maxL) { st.listScroll++; return true }
            return false
          }
          // 받은 초대 (왼쪽 아래)
          var ir = NOBODY.inv
          if (vx >= ir.x && vx <= ir.x + ir.w && vy >= ir.y && vy <= ir.y + ir.h) {
            var maxR = Math.max(0, st.invites.length - visibleRecvRows())
            if (maxR <= 0) return false
            if (sy > 0 && st.recvScroll > 0) { st.recvScroll--; return true }
            if (sy < 0 && st.recvScroll < maxR) { st.recvScroll++; return true }
            return false
          }
          return false
        }
        // 왼쪽 파티원 목록
        if (vx >= LEFT.x && vx <= LEFT.x + LEFT.w && vy >= LEFT.y && vy <= LEFT.y + LEFT.viewH) {
          var vis = visibleCards()
          var max = Math.max(0, st.members.length - vis)
          if (max <= 0) return false
          if (sy > 0 && st.scroll > 0) { st.scroll--; return true }
          if (sy < 0 && st.scroll < max) { st.scroll++; return true }
        }
        // 오른쪽 [파티 목록] 탭
        if (st.tab === 'browse' && vx >= RIGHT.x && vx <= RIGHT.x + RIGHT.w && vy >= PANEL.y && vy <= PANEL.y + PANEL.h) {
          var maxB = Math.max(0, st.partyList.length - visiblePartyRows())
          if (maxB <= 0) return false
          if (sy > 0 && st.listScroll > 0) { st.listScroll--; return true }
          if (sy < 0 && st.listScroll < maxB) { st.listScroll++; return true }
          return false
        }
        // 초대 탭 > 신청 (받은 가입 신청)
        if (st.tab === 'invite' && invMode === 'requests' &&
            vx >= RIGHT.x && vx <= RIGHT.x + RIGHT.w && vy >= PANEL.y && vy <= PANEL.y + PANEL.h) {
          var rTop = PANEL.y + 10 + 30
          var visR = Math.max(1, Math.floor((PANEL.y + PANEL.h - 4 - rTop) / REQ.rowH))
          var maxQ = Math.max(0, st.requests.length - visR)
          if (maxQ <= 0) return false
          if (sy > 0 && st.reqScroll > 0) { st.reqScroll--; return true }
          if (sy < 0 && st.reqScroll < maxQ) { st.reqScroll++; return true }
          return false
        }
        // 초대 목록
        if (st.tab === 'invite' && invMode === 'invite' && !st.allyFor &&
            vx >= RIGHT.x && vx <= RIGHT.x + RIGHT.w && vy >= INV_LIST_TOP && vy <= PANEL.y + PANEL.h) {
          var vis2 = visibleInvRows()
          var max2 = Math.max(0, st.online.length - vis2)
          if (max2 <= 0) return false
          if (sy > 0 && st.invScroll > 0) { st.invScroll--; return true }
          if (sy < 0 && st.invScroll < max2) { st.invScroll++; return true }
        }
        return false
      },

      keyPressed(keyCode, scanCode, modifiers) {
        try {
          if (keyCode === 256) {
            if (st.confirm) { st.confirm = null; return true }
            if (this.getFocused && this.getFocused()) {
              try { this.setFocused(null) } catch (e1) {}
              return true
            }
            closeScreen()
            return true
          }
          if (keyCode === 258) {
            var ids = ['members', 'invite', 'settings', 'browse']
            var idx = 0
            for (var i = 0; i < ids.length; i++) if (ids[i] === st.tab) idx = i
            switchTab(ids[(idx + 1) % ids.length])
            return true
          }
          if (keyCode === 257) {
            // Enter — 열려 있는 입력칸에 맞춰 적용
            if (st.hasParty && st.tab === 'settings' && st.canManage) { doSettings(); return true }
            if (!st.hasParty) { doCreate(); return true }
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
    }, Text.of('파티'))
    return scr
  }

  // ══════════════════════════════════════════════════════════════
  //  P 키 — 파티 보이스 입력 모드 토글 (GLFW 80)
  // ══════════════════════════════════════════════════════════════
  //   · KeyMapping 에 기대지 않고 GLFW P 를 직접 본다 (Chunk T · VoiceGroup ` · G 와 같은 방식)
  //   · InputEvent$Key(누름만) + ClientEvents.tick 의 InputConstants.isKeyDown 폴백
  //   · 화면(채팅·인벤토리 등)이 열려 있거나 F3 조합일 때는 무시한다
  //   · P 에 있던 다른 키매핑(socialInteractions 등)은 HotkeyLayout_Client_v1 · options.txt 가 비운다
  var P_GLFW_KEY = 80
  var F3_GLFW_KEY = 292
  var pPollDown = false
  var pErrLogged = false
  var PMODE_CYCLE = ['INHERIT', 'VOICE', 'PUSH_TO_TALK']
  var PMODE_LABELS = { INHERIT: '상속', VOICE: '음성 감지', PUSH_TO_TALK: '눌러서 말하기' }

  function glfwKeyDown(code) {
    if (!McInputConstants) return false
    try {
      var h = mc.getWindow().getWindow()
      return !!McInputConstants.isKeyDown(h, code)
    } catch (e) { return false }
  }

  // 게임 중 화면(채팅 · 인벤토리 등)이 없고 F3 조합이 아닐 때만 단축키를 받는다
  function canPressByP() {
    if (!mc || !mc.player) return false
    var scr = null
    try { scr = mc.screen } catch (e0) { scr = null }
    if (scr) return false
    if (glfwKeyDown(F3_GLFW_KEY)) return false
    return true
  }

  // 액션바(화면 위 한 줄) — 실패하면 채팅 줄로라도 보여 준다
  function pActionBar(text) {
    var s = String(text === undefined || text === null ? '' : text)
    try { mc.player.displayClientMessage(Text.of(s), true); return } catch (e0) {}
    try { chat(s) } catch (e1) {}
  }

  function pModeKo(id) {
    var s = String(id || '')
    if (PMODE_LABELS[s]) return PMODE_LABELS[s]
    return s
  }

  // P 키 — 파티 보이스 입력 모드 순환: 상속 → 음성 감지 → 눌러서 말하기 → 상속
  function togglePartyInputMode() {
    if (!mc || !mc.player) return false
    var cur = pvCurrentType()
    if (!pvActivation()) {
      pActionBar('[파티 보이스] 음성 서버에 연결되면 입력 모드를 바꿀 수 있습니다.')
      return false
    }
    var idx = -1
    var i = 0
    for (i = 0; i < PMODE_CYCLE.length; i++) if (PMODE_CYCLE[i] === cur) idx = i
    var next = PMODE_CYCLE[(idx + 1) % PMODE_CYCLE.length]
    if (pvSetType(next)) {
      pActionBar('[파티 보이스] 입력 모드: ' + pModeKo(next))
      return true
    }
    pActionBar('[파티 보이스] 입력 모드를 바꿀 수 없습니다.')
    return false
  }

  try {
    NativeEvents.onEvent('net.neoforged.neoforge.client.event.InputEvent$Key', event => {
      try {
        var key = 0
        var action = 0
        try { key = Number(event.getKey()) } catch (eK) { key = 0 }
        try { action = Number(event.getAction()) } catch (eA) { action = 0 }
        if (key !== P_GLFW_KEY) return
        if (action !== 1) return // GLFW_PRESS (0 = release, 2 = repeat)
        if (!canPressByP()) return
        pPollDown = true // 같은 누름을 tick 폴백이 또 처리하지 않게
        togglePartyInputMode()
      } catch (eI) {
        if (!pErrLogged) { pErrLogged = true; console.error(logTag + 'P 키 이벤트 처리 실패: ' + eI) }
      }
    })
  } catch (eRegP) {
    console.error(logTag + 'InputEvent$Key 등록 실패: ' + eRegP)
  }

  // ══════════════════════════════════════════════════════════════
  //  패킷 · 주기
  // ══════════════════════════════════════════════════════════════
  NetworkEvents.dataReceived(S.PACKET_STATE, event => {
    try {
      applyData(event.data)
      var same = currentScreen && mc.screen === currentScreen
      var force = dNum(event.data, 'force', 0) === 1
      if (!same) {
        if (force || pendingOpen || mc.screen === null) {
          pendingOpen = false
          openScreen()
        }
      }
    } catch (e) {
      console.error(logTag + 'party:state 처리 실패: ' + e)
    }
  })

  // 🔔 19번 — 서버가 보낸 파티 알림음 키 (초대 도착 · 가입 신청 · 보이스 입장/퇴장 등)
  NetworkEvents.dataReceived('party:sfx', event => {
    try {
      notifySfx(dStr(event.data, 'key'))
    } catch (e) {}
  })

  var tickN = 0
  ClientEvents.tick(event => {
    tickN++
    // InputEvent$Key 가 안 올 때를 위한 폴백 — P = 파티 보이스 입력 모드 토글
    var pDown = glfwKeyDown(P_GLFW_KEY)
    if (pDown && !pPollDown) {
      pPollDown = true
      if (canPressByP()) togglePartyInputMode()
    } else if (!pDown) {
      pPollDown = false
    }
    // 파티 보이스: 활성화는 서버에 들어간 뒤에야 등록된다 — 1초에 한 번 맞춘다
    if (tickN % 20 === 0) {
      try { pvApplyFromState() } catch (ePV) {}
    }
    // 서버 응답이 없어도 3초 뒤에는 빈 화면으로라도 연다
    if (pendingOpen && (Date.now() - pendingAt) > 3000) {
      pendingOpen = false
      openScreen()
      return
    }
    if (!currentScreen || mc.screen !== currentScreen) return
    if (tickN % 20 !== 0) return
    sendAct({ act: ACT.PING })
  })

  // 생활 수첩의 '파티' 탭이 부른다 → global.PartyShared.cli (Life_Client_v18)
  //   ⚠ KubeJS 1.21 은 client/server 스크립트가 global 에 '키'를 새로 만들지 못한다.
  //      global 의 '키'에만 걸린다. startup(Party_Shared_v2)이 담아 둔 객체의
  //      '속성'은 그대로 채울 수 있으므로, 그 그릇(cli)에만 넣는다.
  if (!S.cli) S.cli = {}
  var CLI = S.cli
  CLI.requestOpen = function () {
    requestOpen()
    return true
  }
  CLI.isOpen = function () { return !!(currentScreen && mc.screen === currentScreen) }
  CLI.state = st
  // QA·미리보기용 — 화면의 입력칸을 직접 만질 수 있게
  CLI.debug = {
    boxes: function () {
      return { create: createBox, search: searchBox, name: nameBox, desc: descBox }
    },
    // QA·미리보기용 — 그룹 상태 읽기 캐시(2초)를 버리고 바로 다시 읽게 한다
    groupRefresh: function () {
      gState.at = 0
      gState.has = false
      gState.name = ''
    },
    // QA·미리보기용 — 마지막 render 가 만든 클릭 영역(블록 좌표)
    clicks: function () { return clickPool.slice() },
    toggleInputMode: function () { return togglePartyInputMode() },
    layout: function () { return LAY }
  }

  console.info(logTag + '클라이언트 준비 완료 ( /파티 ) — 인벤토리 9탭 일체형 v3')
})()
