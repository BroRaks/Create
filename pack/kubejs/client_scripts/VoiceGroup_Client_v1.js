// kubejs/client_scripts/VoiceGroup_Client_v1.js
// ══════════════════════════════════════════════════════════════════════
//  그룹 보이스 화면 — ` 키로 열리는 그룹 보이스 설정 · 초대 · 그룹 목록 UI
//     (2026-12-25 부터 RRPG · 보스 차원의 ` 키는 그룹창 대신 바닐라 핫바 모드 토글 — 생활 월드만 그룹창)
//  (다크 베이지 & 올리브 · 인벤토리/파티/우편함/청크/거래소와 같은 양피지 톤)
//
//  v1 (2026-12-19) — 새 기능
//    · ` 키(GLFW 96 = GRAVE_ACCENT)로 연다 — FtbMapKeyFix 처럼 KeyMapping 과 무관하게 GLFW 키를 직접 본다
//      (InputEvent$Key + tick 폴백). ` 를 쓰던 다른 키매핑은 비워 준다.
//      ESC 또는 닫기 단추로 닫는다.
//    · G 키 그룹 보이스 입력 모드 토글은 2026-12-26 형락님 지시로 지정 안 함(단축키 없음)으로
//      바꿨다 — G 를 눌러도 아무 일도 없고, G 를 다른 기능에 지정하면 그대로 유지된다.
//      입력 모드는 그룹 보이스 창의 보이스 설정에서 바꾼다.
//    · 창은 사용자가 직접 ` 키 · 메뉴/파티의 [그룹 보이스] · /그룹 명령으로 열 때만 열린다.
//      접속 · 월드/차원 이동 · act_init 응답 등 어떤 vg:state 에도 자동으로 열지 않는다.
//    · 왼쪽 9탭 독은 Life_Client_v18 · Party_Client_v2 와 같은 life_parchment 판·아이콘을 그대로 쓴다.
//      (그룹 보이스는 독 탭이 따로 없어 강조 탭이 없고, 누르면 그 화면으로 이동한다)
//    · 바깥 틀 · 헤더 · 카드 · 단추 · 토글은 party_parchment 텍스처를 그대로 쓰고,
//      아이콘 아틀라스만 voicegroup_parchment/icons.png (파티 아이콘 14 + 보이스 아이콘 8) 를 쓴다.
//    · 그룹에 속했을 때: 왼쪽 그룹원 카드 · 오른쪽 4탭
//        초대하기 (접속자 / 보낸 초대 / 받은 초대) · 그룹 관리 (가입 신청 / 그룹 설정) ·
//        그룹 목록 · 보이스 설정 (그룹 보이스 토글 · 입력 모드 상속/음성 감지/눌러서 말하기 · 내 보이스 상태)
//    · 그룹에 속하지 않았을 때: 왼쪽 새 그룹 만들기(이름 · 공개/비공개) + 받은 초대,
//        오른쪽 2탭 (그룹 목록 / 보이스)
//    · 받은 초대는 채팅의 [수락] [거절] [그룹 열기] 단추와 이 화면 양쪽에서 처리한다.
//    · 텍스처가 없거나 blit 이 실패하면 그 조각만 fill 그리기로 폴백한다.
//
// 필요: kubejs/startup_scripts/VoiceGroup_Shared_v1.js · server_scripts/VoiceGroup_Server_v1.js
//
// 규칙 (다른 UI 스크립트와 같다)
//   · 설계 좌표 = GUI 논리 픽셀 1:1 (인벤토리와 같은 크기) · 블록 560x316 (독 48 + 창 512)
//   · g.fill 은 끝점 → fillRect 헬퍼만 · 8자리 색은 | 0 · drawString 시그니처 명시
//   · 텍스처는 11인자 blit — (x,y,w,h,u,v,sw,sh,texW,texH)
// ══════════════════════════════════════════════════════════════════════
(() => {
  var S = global.VoiceGroupShared
  if (!S) {
    console.error('[VoiceGroup] kubejs/startup_scripts/VoiceGroup_Shared_v1.js 가 없습니다. 파일을 넣고 게임을 "재시작"하세요.')
    return
  }
  var logTag = '[VoiceGroup] '
  var ACT = S.ACT
  // 공유 파일이 v1 이라도 화면이 죽지 않게 기본값을 갖는다
  var PVN = (S.PV && S.PV.ACTIVATION) ? String(S.PV.ACTIVATION) : 'groups'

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
  //  배치 — 설계 좌표 (GUI 논리 픽셀 1:1 · 인벤토리 · 파티와 같은 크기)
  //    블록 560 x 316 = [왼쪽 9탭 독 48] + [그룹 보이스 창 512]
  // ══════════════════════════════════════════════════════════════
  var W = 560
  var H = 316

  // 왼쪽 9탭 독 — Life_Client_v18 · Party_Client_v2 와 같은 순서·아이콘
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

  // 그룹 보이스 창 (블록 좌표)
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
  var SETROW = { y: 241, h: 17 }
  var BTN = { y: 279, h: 22, gap: 6 }
  var CONFIRM = { w: 250, h: 104, btnW: 78, btnH: 20 }
  var NOBODY = {
    card: { x: 62, y: 50, w: 272, h: 136 },
    inv: { x: 62, y: 192, w: 272, h: 82 }
  }
  var INV_ROW_H = 21
  var RECV = { rowH: 25, btnH: 13 }
  var REQ = { rowH: 22, btnW: 40, btnH: 14, btnW2: 34 }
  var GROUP_ROW = { h: 28, step: 30, btnW: 54, btnH: 13 }

  // ══════════════════════════════════════════════════════════════
  //  팔레트 — 다크 베이지 & 올리브 (life_parchment · party_parchment 와 같은 값)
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
  //  텍스처 — party_parchment (틀·단추·토글·닫기·얼굴틀) + voicegroup_parchment/icons.png
  //    · TEX_SCALE: 설계 px → 텍스처 texel 배율 (party_parchment = 2배, 아이콘·life = 1배)
  //    · 텍스처가 없거나 blit 이 실패하면 그 조각만 fill 그리기로 폴백
  // ══════════════════════════════════════════════════════════════
  var PP = 'kubejs:textures/gui/party_parchment/'
  var VP = 'kubejs:textures/gui/voicegroup_parchment/'
  var TEX = {
    frame: PP + 'frame.png',
    icons: VP + 'icons.png',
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
    frame: [512, 512], icons: [384, 144],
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
  // voicegroup_parchment/icons.png — 48x48 셀 · 8열 x 3행 (설계 px = texel)
  //   행 0~1 = party_parchment/icons.png 와 같은 14종 · 행 2 = 보이스 아이콘 8종
  var IC = {
    crown: [0, 0, 48, 48], pin: [48, 0, 48, 48], swap: [96, 0, 48, 48], kick: [144, 0, 48, 48],
    search: [192, 0, 48, 48], plus: [240, 0, 48, 48], link: [288, 0, 48, 48], refresh: [336, 0, 48, 48],
    chevron: [0, 48, 48, 48], close: [48, 48, 48, 48], dotOn: [96, 48, 48, 48], dotOff: [144, 48, 48, 48],
    banner: [192, 48, 48, 48], users: [240, 48, 48, 48],
    mic: [0, 96, 48, 48], micOff: [48, 96, 48, 48], speaker: [96, 96, 48, 48], speakerOff: [144, 96, 48, 48],
    globe: [192, 96, 48, 48], gear: [240, 96, 48, 48], wave: [288, 96, 48, 48], inbox: [336, 96, 48, 48]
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

  // 48x48 아이콘 (voicegroup_parchment/icons.png) — 화면에는 size(12~16) 크기로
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
  //  소리 · 명령 · 화면 전환 (Life_Client_v18 · Party_Client_v2 와 같은 경로)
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
  //  🔔 19번 — 그룹 보이스 알림음도 파티와 같은 6종(디스코드풍)으로 통일
  //    · 음원 Kenney 「Interface Sounds」 (CC0 1.0 · www.kenney.nl) — assets/kubejs/sounds/party/*.ogg
  //    · 재생 global.RaksAudio.cli.playByName(id, pitch, 'notify', vol) → 「알림 / 시스템」 볼륨 배율
  //    · 같은 키는 cd(ms) 안에 한 번만 (중복 재생 방지)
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
      mc.player.sendData('shop:refresh', {})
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

  function openMapTab() {
    // 지도는 이제 RRPG 대륙지도 하나로 통일 (2026-12-20 형락님)
    try {
      var rw = global.RRPGWorld
      if (rw && rw.cli && typeof rw.cli.open === 'function') {
        if (rw.cli.open()) return true
      }
    } catch (eRW) {}
    return runCommand('대륙지도')
  }

  // 사이드 독의 탭을 누르면 — 그룹 보이스 창을 닫고 Life 와 같은 경로로 그 화면을 연다
  function switchSideTab(id) {
    if (!id || id === 'menu') return false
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
        var fcV = global.FishingCore
        if (fcV && fcV.cli && typeof fcV.cli.openSell === 'function' && fcV.cli.openSell()) return true
      } catch (eFv) {}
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
    if (id === 'party') return openPartyTab()
    return false
  }

  function openPartyTab() {
    try {
      var PS = global.PartyShared
      if (PS && PS.cli && typeof PS.cli.requestOpen === 'function') {
        PS.cli.requestOpen()
        return true
      }
    } catch (e) {}
    return runCommand('파티')
  }

  // ══════════════════════════════════════════════════════════════
  //  Plasmo Voice 클라이언트 — groups 활성화 입력 모드 · 그룹 화면 열기
  // ══════════════════════════════════════════════════════════════
  //  · 서버(pv-addon-groups)가 등록한 'groups' 활성화를 찾는다
  //  · 입력 모드(ClientActivation$Type): INHERIT(상속) / VOICE(음성 감지) / PUSH_TO_TALK(눌러서 말하기)
  //    — 설정 칸 이름이 버전마다 다르다: 2.2.x = 활성화 이름(String) → getOrCreateActivation(name)
  //  · 그룹 보이스를 끄면 그 활성화만 disabled — 그룹 소리는 계속 들린다(받는 쪽은 서버 소스)
  //  · 처음 한 번(서버가 actInit=0 으로 알려 줄 때) 기본값 눌러서 말하기를 상속으로 맞춘다.
  //    한 번 맞춘 뒤에는 유저가 고른 값을 건드리지 않는다.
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

  var pvState = { at: 0, present: false, disabled: false, type: '', initSent: false, warned: false }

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

  // 활성화 상태 읽기 (1초 캐시) — st.voiceType 을 화면 표시용으로 채운다
  function pvRefreshType(force) {
    var now = Date.now()
    if (!force && (now - pvState.at) < 1000) return pvState
    pvState.at = now
    pvState.present = false
    pvState.type = ''
    pvState.disabled = false
    var act = pvActivation()
    if (!act) { st.voiceType = ''; return pvState }
    var inst = pvClient()
    var entry = inst ? pvConfigEntry(inst, act) : null
    pvState.type = pvEntryType(entry)
    try { pvState.disabled = !!act.isDisabled() } catch (e1) { pvState.disabled = false }
    pvState.present = true
    st.voiceType = pvState.type
    return pvState
  }

  // 입력 모드 바꾸기 — 상속 / 음성 감지 / 눌러서 말하기
  function pvApplyType(modeId) {
    var id = String(modeId || '')
    if (id !== 'INHERIT' && id !== 'VOICE' && id !== 'PUSH_TO_TALK') return false
    var act = pvActivation()
    var inst = pvClient()
    if (!act || !inst) {
      st.msg = '음성 서버에 연결되면 입력 모드를 바꿀 수 있습니다.'
      st.msgKind = 'err'
      st.msgAt = Date.now()
      return false
    }
    var entry = pvConfigEntry(inst, act)
    var ce = pvConfigEntryOf(entry)
    if (!ce) return false
    var target = null
    try { target = McPVType ? McPVType[id] : null } catch (e0) { target = null }
    if (!target) return false
    try {
      ce.set(target)
      try { inst.getConfig().save(false) } catch (eS) { console.warn(logTag + '음성 설정 저장 실패: ' + eS) }
      pvState.type = id
      pvState.at = 0
      st.voiceType = id
      console.info(logTag + '그룹 보이스 입력 모드 → ' + id)
      return true
    } catch (e) {
      console.error(logTag + '입력 모드 변경 실패: ' + e)
      return false
    }
  }

  // 상태(그룹 · 내 보이스 설정)에 맞춰 groups 활성화를 켜고 끄고, 첫 한 번 입력 모드를 맞춘다
  function pvApplyFromState() {
    var act = pvActivation()
    if (!act) return
    var inst = pvClient()
    var wantOff = !(st.hasGroup && st.voiceOn && st.addonReady)
    try {
      var dis = false
      try { dis = act.isDisabled() ? true : false } catch (e0) { dis = false }
      if (dis !== wantOff) act.setDisabled(wantOff)
    } catch (e1) {}

    if (!st.actInit && !pvState.initSent && inst) {
      var entry = pvConfigEntry(inst, act)
      var cur = pvEntryType(entry)
      if (!cur) return
      if (cur !== 'PUSH_TO_TALK') {
        pvState.initSent = true
        try { sendAct({ act: ACT.ACT_INIT }) } catch (e2) {}
        return
      }
      if (pvApplyType('INHERIT')) {
        pvState.initSent = true
        console.info(logTag + '그룹 보이스 입력 모드를 상속(INHERIT)으로 맞췄습니다 — 평소 음성 설정을 따라 그룹으로도 말합니다')
        try { sendAct({ act: ACT.ACT_INIT }) } catch (e3) {}
      }
    }
  }

  // 마이크(음성) 설정 화면 — Plasmo Voice 모드 C 단축키(ModVoiceClient.onKeyPressed)와 같은 입구로 연다
  //   · VoiceScreens.INSTANCE.openSettings(inst) → 화면을 ScreenWrapper 로 감싸 띄우고,
  //     음성 서버에 연결되지 않았으면 모드의 '이용 불가' 안내 화면을 대신 띄운다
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
          console.error(logTag + '음성 설정 화면을 열지 못했습니다: ' + e)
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
          console.error(logTag + '음성 설정 화면을 열지 못했습니다: ' + e2)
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

  // pv-addon-groups 의 그룹 화면(음성 설정 > Groups 탭) 열기 — 폴백 경로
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
      if (!nav) return true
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
        console.error(logTag + '그룹 화면을 열지 못했습니다: ' + e)
      }
      st.msg = '그룹 보이스는 음성 설정의 Groups 탭에서 열 수 있습니다.'
      st.msgKind = ''
      st.msgAt = Date.now()
      return false
    }
  }

  // ══════════════════════════════════════════════════════════════
  //  상태
  // ══════════════════════════════════════════════════════════════
  var st = {
    hasGroup: false, gId: '', gName: '', gOwner: '', gOwnerName: '', gPrivate: false,
    gCount: 0, gOnline: 0, gVoice: 0, gIsOwner: false,
    addonReady: true, pvVoiceReady: false, voiceOn: true, mic: false, voiceConn: false, actInit: false,
    members: [], invites: [], sent: [], groupList: [], requests: [], online: [],
    me: '', tab: 'browse', invMode: 'online', manageMode: 'requests',
    scroll: 0, invScroll: 0, listScroll: 0, reqScroll: 0, recvScroll: 0, sentScroll: 0,
    confirm: null, msg: '', msgKind: '', msgAt: 0, loaded: false, tabAt: 0, lastState: 0,
    createPrivate: false, dirty: false, settingPrivate: false,
    pendingInvite: '', pendingInviteUuid: '', pendingInviteAt: 0,
    voiceType: '', voiceTypeAt: 0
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

  function showLocalToast(text, kind) {
    st.msg = String(text === undefined || text === null ? '' : text)
    st.msgKind = kind || ''
    st.msgAt = Date.now()
    if (kind === 'err') notifySfx('decline')
  }

  function sendAct(data, quiet) {
    try {
      mc.player.sendData(S.PACKET_ACT, data)
      return true
    } catch (e) {
      console.error(logTag + '동작 전송 실패: ' + e)
      var a = data ? String(data.act || '') : ''
      var housekeeping = (a === ACT.OPEN || a === ACT.CLOSE || a === ACT.PING || a === ACT.ACT_INIT)
      if (!quiet && !housekeeping) {
        showLocalToast('서버로 요청을 보내지 못했습니다. 잠시 뒤 다시 시도해 주세요.', 'err')
      }
      return false
    }
  }

  function requestOpen() {
    pendingOpen = true
    pendingAt = Date.now()
    try { if (global.UiLoading) global.UiLoading.show('그룹 보이스') } catch (eUL) {}
    return sendAct({ act: ACT.OPEN })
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

  function tabsFor() {
    return st.hasGroup ? S.TABS : S.TABS_NOGROUP
  }

  function validTab(id) {
    var tabs = tabsFor()
    for (var i = 0; i < tabs.length; i++) if (tabs[i].id === id) return true
    return false
  }

  function clearPendingInvite() {
    st.pendingInvite = ''
    st.pendingInviteUuid = ''
    st.pendingInviteAt = 0
  }

  function hasSentInvite(uuid, name) {
    var u = String(uuid || '')
    var n = String(name || '')
    for (var i = 0; i < st.sent.length; i++) {
      var s = st.sent[i]
      if (u && String(s.uuid) === u) return true
      if (n && String(s.name) === n) return true
    }
    return false
  }

  function applyData(d) {
    if (!d) return
    // buildState 가 실패해 토스트만 따로 보낸 경우 — 지금 화면 상태는 건드리지 않는다
    if (dNum(d, 'keepState', 0) === 1) {
      var keepMsg = dStr(d, 'msg')
      if (keepMsg) {
        st.msg = keepMsg
        st.msgKind = dStr(d, 'msgKind') || 'err'
        st.msgAt = Date.now()
        // 🔔 19번 — 바닐라 팅/베이스 대신 통일된 알림음 (서버 sfx 칸 우선)
        var keepSfx = stateSfxKey(st.msgKind, dStr(d, 'sfx'))
        if (keepSfx) notifySfx(keepSfx)
        if (st.pendingInvite) clearPendingInvite()
      }
      return
    }
    var wasGroup = st.hasGroup
    var wasAddon = st.addonReady
    st.hasGroup = dNum(d, 'hasGroup', 0) === 1
    st.gId = dStr(d, 'gId')
    st.gName = dStr(d, 'gName')
    st.gOwner = dStr(d, 'gOwner')
    st.gOwnerName = dStr(d, 'gOwnerName')
    st.gPrivate = dNum(d, 'gPrivate', 0) === 1
    st.gCount = Math.floor(dNum(d, 'gCount', 0))
    st.gOnline = Math.floor(dNum(d, 'gOnline', 0))
    st.gVoice = Math.floor(dNum(d, 'gVoice', 0))
    st.gIsOwner = dNum(d, 'gIsOwner', 0) === 1
    st.addonReady = dNum(d, 'addonReady', 0) === 1
    st.pvVoiceReady = dNum(d, 'pvVoiceReady', 0) === 1
    st.voiceOn = dNum(d, 'voiceOn', 1) !== 0
    st.mic = dNum(d, 'mic', 0) === 1
    st.voiceConn = dNum(d, 'voiceConn', 0) === 1
    st.actInit = dNum(d, 'actInit', 0) === 1
    st.me = dStr(d, 'me')
    st.members = S.decMembers(dStr(d, 'members'))
    st.invites = S.decInvites(dStr(d, 'invites'))
    st.sent = S.decSent(dStr(d, 'sent'))
    st.groupList = S.decGroups(dStr(d, 'groupList'))
    st.requests = S.decRequests(dStr(d, 'requests'))
    st.online = S.decOnline(dStr(d, 'online'))
    st.lastState = Date.now()
    st.loaded = true
    for (var i = 0; i < st.members.length; i++) {
      var m = st.members[i]
      setSkinSource(m.uuid, m.name, m.skinv, m.skinsig)
    }
    for (var j = 0; j < st.online.length; j++) {
      var o = st.online[j]
      setSkinSource(o.uuid, o.name, o.skinv, o.skinsig)
    }
    if (!st.addonReady && wasAddon) {
      st.msg = '그룹 보이스 애드온(pv-addon-groups)을 찾지 못했습니다.'
      st.msgKind = 'err'
      st.msgAt = Date.now()
    }
    if (!wasGroup && st.hasGroup) {
      // 방금 그룹에 들어갔다 — 초대 탭부터 보여 준다
      st.tab = 'invite'
      st.invMode = 'online'
      st.dirty = false
      st.settingPrivate = st.gPrivate
    }
    if (wasGroup && !st.hasGroup) {
      st.tab = 'browse'
      st.manageMode = 'requests'
      st.dirty = false
    }
    if (!validTab(st.tab)) st.tab = st.hasGroup ? 'invite' : 'browse'
    if (st.tab === 'manage' && st.manageMode !== 'requests' && st.manageMode !== 'settings') st.manageMode = 'requests'
    if (st.tab === 'invite' && st.invMode !== 'online' && st.invMode !== 'sent' && st.invMode !== 'recv') st.invMode = 'online'
    if (!st.dirty) {
      st.settingPrivate = st.gPrivate
    }
    var msgText = dStr(d, 'msg')
    if (msgText) {
      st.msg = msgText
      st.msgKind = dStr(d, 'msgKind')
      st.msgAt = Date.now()
      // 🔔 19번 — 바닐라 팅/베이스 대신 통일된 알림음 (서버 sfx 칸 우선 · 없으면 ok→accept · err→decline)
      var stSfx = stateSfxKey(st.msgKind, dStr(d, 'sfx'))
      if (stSfx) notifySfx(stSfx)
      if (st.pendingInvite) clearPendingInvite()
    } else if (st.pendingInvite && hasSentInvite(st.pendingInviteUuid, st.pendingInvite)) {
      // 응답 메시지를 놓쳐도 보낸 초대 목록에 들어왔으면 요청 완료로 본다
      clearPendingInvite()
    }
    pvApplyFromState()
    pvRefreshType(false)
  }

  function memberByUuid(u) {
    for (var i = 0; i < st.members.length; i++) if (st.members[i].uuid === u) return st.members[i]
    return null
  }

  // ══════════════════════════════════════════════════════════════
  //  배치 — 화면에 맞춘 배율 (Life · Party 와 같은 방식 · 큰 화면은 1:1)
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

  // 오른쪽 탭 — 204 폭에 고르게 (그룹 있음 4탭 · 없음 2탭)
  function rtabW() {
    var n = tabsFor().length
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

  function setRowRect() {
    return { x: RIGHT.x, y: SETROW.y, w: RIGHT.w, h: SETROW.h }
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
  //  그리기 — 왼쪽 9탭 독 (Life_Client_v18 · Party 와 같은 모양 · 강조 탭 없음)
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
      var sel = (tabs[i].id === 'menu')
      var hov = !sel && hit(mx, my, r.x, r.y, r.w, r.h)
      if (hov) { hovIdx = i; continue }
      drawSideTab(g, font, r.x, r.y, tabs[i], sel, false)
    }
    if (hovIdx >= 0) {
      drawSideTab(g, font, rects[hovIdx].x, rects[hovIdx].y, tabs[hovIdx], false, true)
    }
    for (i = 0; i < n; i++) {
      if (tabs[i].id === 'menu') continue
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
    drawStrScaled(g, font, 'VOICE GROUP', h.titleX, h.titleY, h.titleScale, C.ink, false)
    var titleW = textW(font, 'VOICE GROUP', h.titleScale)
    var subX = h.titleX + titleW + h.subGap
    drawStr(g, font, '· 그룹 보이스', subX, h.subY, C.inkSoft, false)
    h.subX = subX
    var subW = textW(font, '· 그룹 보이스')
    var badgeX = Math.round(subX + subW + 10)
    var badgeText = st.hasGroup ? st.gName : '그룹 없음'
    var maxBadgeW = Math.max(40, h.countRight - 52 - badgeX)
    var bw0 = Math.max(34, Math.round(textW(font, badgeText)) + 22)
    var bw = Math.min(maxBadgeW, bw0)
    var bkind = st.hasGroup ? 'pillSage' : 'pillNeutral'
    if (!txNine(g, 'frame', bkind, badgeX, h.badgeY, bw, h.badgeH)) {
      roundRect(g, badgeX, h.badgeY, bw, h.badgeH, h.badgeH / 2, st.hasGroup ? C.sage : C.inkFaint, C.edgeDark)
    }
    var dotCol = st.hasGroup ? (st.gPrivate ? (0xFFE4B36A | 0) : C.sageLight) : C.inkFaint
    gemDot(g, badgeX + 7, h.badgeY + Math.round(h.badgeH / 2), 2, dotCol)
    drawStr(g, font, fit(font, badgeText, bw - 19), badgeX + 13, h.badgeY + Math.round((h.badgeH - 9) / 2),
      st.hasGroup ? C.offwhite : C.cream, false)
    // 인원수 (애드온이 없으면 그 안내)
    var countText = !st.addonReady ? '애드온 없음' : (st.hasGroup ? (st.gOnline + ' / ' + st.gCount + '명') : '미가입')
    drawRight(g, font, countText, h.countRight, h.countY, 1,
      !st.addonReady ? C.red : (st.hasGroup ? C.ink : C.inkFaint), false)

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
  //  그리기 — 그룹원 카드 (왼쪽 목록 · 그룹에 속했을 때)
  // ══════════════════════════════════════════════════════════════
  function memberVoiceText(m) {
    if (!m.online) return '오프라인'
    if (!m.voiceConn) return '음성 채팅 꺼짐'
    if (m.mic) return '보이스 연결됨 · 마이크 음소거'
    return '보이스 연결됨 · 마이크 켜짐'
  }

  function memberVoiceCol(m) {
    if (!m.online) return C.inkFaint
    if (!m.voiceConn) return C.inkFaint
    if (m.mic) return C.amber
    return C.sageDeep
  }

  function memberPosText(m) {
    if (!m.online) return '위치 비공개 (오프라인)'
    if (m.uuid === st.me) return 'X: ' + S.fmtInt(m.x) + ', Z: ' + S.fmtInt(m.z)
    if (String(m.dim) && String(m.dim) !== myDim()) return '다른 차원'
    var mp = myPos()
    var d = mp.ok ? S.distText(m.x - mp.x, m.z - mp.z) : ''
    return 'X: ' + S.fmtInt(m.x) + ', Z: ' + S.fmtInt(m.z) + (d ? ' · ' + d : '')
  }

  function drawCard(g, font, m, r, mx, my, clicks, index) {
    var cd = CARD
    var hov = hit(mx, my, r.x, r.y, r.w, r.h)
    var isLead = !!m.owner
    var key = hov ? 'cardHover' : 'card'
    if (!txNine(g, 'frame', key, r.x, r.y, r.w, r.h)) {
      roundRect(g, r.x, r.y, r.w, r.h, 6, C.sand, C.line)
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
    var rankText = isLead ? '그룹장' : '멤버'
    var micOn = !!(m.mic && m.online && m.voiceConn)
    var rankW = Math.round(textW(font, rankText)) + (isLead ? 17 : 12)
    var micW = micOn ? (Math.round(textW(font, '음소거')) + 12) : 0
    var iconsW = isLead ? 40 : 32
    var nameMax = r.w - cd.textX - 6 - iconsW - rankW - 5 - (micW > 0 ? micW + 4 : 0)
    if (nameMax < 22) nameMax = 22
    var nameShown = fit(font, m.name, nameMax)
    drawStr(g, font, nameShown, tx, r.y + 7, C.ink, false)
    var nameW = Math.min(nameMax, Math.round(textW(font, m.name)))
    var badgeX = tx + nameW + 5
    var rkind = isLead ? 'pillSage' : 'pillNeutral'
    var rdot = isLead ? C.sageLight : null
    var rw = pillBadge(g, font, rankText, badgeX, r.y + 6, 13, rkind, rdot)
    if (micOn) {
      pillBadge(g, font, '음소거', badgeX + rw + 4, r.y + 6, 13, 'pillAmber', null)
    }

    // 오른쪽 위 아이콘 — 왕관(그룹장) · 온라인 점 / 보이스 점
    var dotSize = 9
    var dotX = r.x + r.w - 16
    if (!txIcon(g, m.online ? 'dotOn' : 'dotOff', dotX, r.y + 9, dotSize)) {
      dot(g, dotX + 4, r.y + 13, 2, m.online ? C.sage : C.inkFaint)
    }
    if (isLead) {
      if (!txIcon(g, 'crown', dotX - 17, r.y + 5, 14)) gemDot(g, dotX - 10, r.y + 12, 2, C.amber)
    } else if (m.online) {
      if (!txIcon(g, m.voiceConn && !m.mic ? 'mic' : 'micOff', dotX - 16, r.y + 5, 14)) {
        gemDot(g, dotX - 9, r.y + 12, 2, m.voiceConn && !m.mic ? C.sage : C.inkFaint)
      }
    }

    // 체력 바 + 퍼센트
    var barX = tx
    var barY = r.y + 21
    var barW = 132
    var barH = 7
    var pct = S.hpPercent(m.hp, m.maxHp)
    drawHpBar(g, barX, barY, barW, barH, pct, m.online)
    drawStr(g, font, pct + '%', barX + barW + 6, r.y + 20, m.online ? C.ink : C.inkFaint, false)

    // 체력 수치
    var hpText = m.online ? (S.fmtInt(m.hp) + ' / ' + S.fmtInt(m.maxHp) + ' HP') : '오프라인'
    drawStr(g, font, fit(font, hpText, 150), barX, r.y + 31, C.inkSoft, false)

    // 보이스 상태
    drawStr(g, font, fit(font, memberVoiceText(m), 200), barX, r.y + 42, memberVoiceCol(m), false)

    // 좌표 · 거리
    drawStr(g, font, fit(font, memberPosText(m), 190), barX, r.y + 53, C.inkFaint, false)

    // 그룹장용 [위임] [추방] — 그룹장 카드가 아닌 사람에게
    if (st.gIsOwner && !isLead) {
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
      clicks.push({ x: swapX, y: by, w: bsz, h: bsz, kind: 'transfer', name: m.name, uuid: m.uuid })
      clicks.push({ x: kickX, y: by, w: bsz, h: bsz, kind: 'kick', name: m.name, uuid: m.uuid })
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
    // 남는 자리 — 그룹원 초대하기 점선 카드 (누르면 초대 탭으로)
    for (var e = count; e < vis; e++) {
      var er = cardRect(e)
      roundRect(g, er.x, er.y, er.w, er.h, 6, (0x1FD6CCB7 | 0), null)
      dashBorder(g, er.x, er.y, er.w, er.h, C.lineSoft, 5, 4)
      var hovE = hit(mx, my, er.x, er.y, er.w, er.h)
      if (hovE) fillRect(g, er.x + 2, er.y + 2, er.w - 4, er.h - 4, (0x22FFF7E0 | 0))
      var icX = er.x + er.w / 2 - 8
      if (!txIcon(g, 'plus', icX, er.y + er.h / 2 - 22, 16)) dot(g, er.x + er.w / 2, er.y + er.h / 2 - 14, 3, C.inkFaint)
      drawCenter(g, font, '그룹원 초대하기', er.x + er.w / 2, er.y + er.h / 2 + 3, 1, hovE ? C.sageDeep : C.inkSoft, false)
      clicks.push({ x: er.x, y: er.y, w: er.w, h: er.h, kind: 'tab', tab: 'invite' })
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
    var foot = '그룹원 ' + st.gCount + '명 · 온라인 ' + st.gOnline + '명' +
      (st.requests.length > 0 ? ' · 신청 ' + st.requests.length + '건' : '')
    drawStr(g, font, fit(font, foot, maxScroll > 0 ? 206 : 272), LEFT.x, fy, C.inkSoft, false)
    if (maxScroll > 0) drawRight(g, font, '휠: 스크롤', LEFT.x + LEFT.w, fy, 1, C.inkFaint, false)
  }

  // ══════════════════════════════════════════════════════════════
  //  그리기 — 오른쪽 탭
  // ══════════════════════════════════════════════════════════════
  function drawTabs(g, font, mx, my, clicks) {
    var tabs = tabsFor()
    for (var i = 0; i < tabs.length; i++) {
      var t = tabs[i]
      var r = rightTabRect(i)
      var sel = (st.tab === t.id)
      var hov = hit(mx, my, r.x, r.y, r.w, r.h)
      var key = sel ? 'tab_on' : (hov ? 'tab_hover' : 'tab_off')
      if (!txNine(g, 'frame', key, r.x, r.y, r.w, r.h)) {
        roundRect(g, r.x, r.y, r.w, r.h, 5, sel ? C.sage : C.paper, sel ? C.sageDk : C.line)
      }
      drawCenter(g, font, fit(font, t.label, r.w - 6), r.x + r.w / 2, r.y + Math.round((r.h - 9) / 2),
        1, sel ? C.offwhite : (hov ? C.ink : C.inkSoft), false)
      // 가입 신청·받은 초대 개수 점
      var badgeN = 0
      if (t.id === 'manage' && st.hasGroup) badgeN = st.requests.length
      if (t.id === 'invite' && st.hasGroup) badgeN = st.invites.length
      if (badgeN > 0) {
        var bx = r.x + r.w - 5
        var by = r.y + 1
        fillRect(g, bx - 5, by, 10, 10, C.red)
        drawCenter(g, font, badgeN > 9 ? '9+' : String(badgeN), bx, by + 1, 1, C.cream, false)
      }
      clicks.push({ x: r.x, y: r.y, w: r.w, h: r.h, kind: 'tab', tab: t.id })
    }
  }

  // 작은 칩 단추 줄 — 폭을 글자에 맞춰 고르게
  function drawChips(g, font, x, w, y0, chips, activeId, mx, my, clicks, kind) {
    var n = chips.length
    var gap = 3
    var need = []
    var total = 0
    for (var i = 0; i < n; i++) {
      var nw = Math.min(96, Math.max(36, Math.round(textW(font, chips[i].label)) + 12))
      need.push(nw)
      total += nw
    }
    total += gap * (n - 1)
    var scale = total > w ? (w - gap * (n - 1)) / (total - gap * (n - 1)) : 1
    var cx = x
    for (var j = 0; j < n; j++) {
      var cw = Math.floor(need[j] * scale)
      var cr = { x: cx, y: y0, w: cw, h: 13 }
      var on = activeId === chips[j].id
      var hovC = hit(mx, my, cr.x, cr.y, cr.w, cr.h)
      button(g, font, on ? 'btnSage' : 'btn', on ? 'btnSageHover' : 'btnHover', cr.x, cr.y, cr.w, cr.h,
        chips[j].label, hovC, true, on ? C.offwhite : C.ink)
      clicks.push({ x: cr.x, y: cr.y, w: cr.w, h: cr.h, kind: kind, mode: chips[j].id })
      cx += cw + gap
    }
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

  // ── 초대하기 탭 ───────────────────────────────────────────────
  function visibleInvRows(topY) {
    var area = PANEL.y + PANEL.h - 4 - topY
    return Math.max(1, Math.floor(area / INV_ROW_H))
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
      if (String(st.sent[s2].uuid) === String(p.uuid)) wasSent = true
    }
    var isPending = (st.pendingInvite && String(st.pendingInvite) === String(p.name))
    if (isPending) {
      button(g, font, 'btn', 'btnHover', br.x, br.y, br.w, br.h, '초대 중…', false, false, C.inkFaint)
    } else if (wasSent) {
      button(g, font, 'btn', 'btnHover', br.x, br.y, br.w, br.h, '초대함', false, false, C.inkFaint)
    } else if (p.canInvite) {
      button(g, font, 'btnSage', 'btnSageHover', br.x, br.y, br.w, br.h, '초대', hovB, true, C.offwhite)
      clicks.push({ x: br.x, y: br.y, w: br.w, h: br.h, kind: 'invite', name: p.name, uuid: p.uuid })
    } else {
      button(g, font, 'btn', 'btnHover', br.x, br.y, br.w, br.h, '그룹 있음', false, false, C.inkFaint)
    }
  }

  function drawInviteList(g, font, mx, my, clicks, x, w, top, list, btnW1, btnW2, kindA, kindD, idOf) {
    var rowH = RECV.rowH
    var vis = Math.max(1, Math.floor((PANEL.y + PANEL.h - 4 - top) / rowH))
    var maxScroll = Math.max(0, list.length - vis)
    if (st.recvScroll > maxScroll) st.recvScroll = maxScroll
    if (st.recvScroll < 0) st.recvScroll = 0
    var count = Math.min(vis, list.length - st.recvScroll)
    for (var j = 0; j < count; j++) {
      var inv = list[st.recvScroll + j]
      var ry = top + j * rowH
      var id = idOf(inv)
      if (hit(mx, my, x, ry, w, rowH - 2)) fillRect(g, x, ry, w, rowH - 2, (0x2AFFF7E0 | 0))
      fillRect(g, x + 4, ry + 6, 3, 11, inv.isPrivate ? C.terra : C.sage)
      var bh = RECV.btnH
      var rr = { x: x + w - btnW2 - 2, y: ry + Math.round((rowH - 2 - bh) / 2), w: btnW2, h: bh }
      var ar = { x: rr.x - btnW1 - 3, y: rr.y, w: btnW1, h: bh }
      var textMax = (kindA ? ar.x : rr.x) - (x + 11) - 4
      drawStr(g, font, fit(font, inv.name, textMax), x + 11, ry + 2, C.ink, false)
      var sub2 = inv.sub
      drawStr(g, font, fit(font, sub2, textMax), x + 11, ry + 11, C.inkSoft, false)
      if (kindA) {
        button(g, font, 'btnSage', 'btnSageHover', ar.x, ar.y, btnW1, bh, '수락', hit(mx, my, ar.x, ar.y, btnW1, bh), true, C.offwhite)
        clicks.push({ x: ar.x, y: ar.y, w: btnW1, h: bh, kind: kindA, id: id })
      }
      if (kindD) {
        var dx = kindA ? rr.x : x + w - btnW2 - 2
        button(g, font, 'btn', 'btnHover', dx, rr.y, btnW2, bh, inv.btn || '거절', hit(mx, my, dx, rr.y, btnW2, bh), true, kindD === 'cancelInvite' ? C.red : C.ink)
        clicks.push({ x: dx, y: rr.y, w: btnW2, h: bh, kind: kindD, id: id, uuid: inv.uuid, name: inv.name })
      }
    }
    if (maxScroll > 0) {
      var trackX = RIGHT.x + RIGHT.w - 3
      var area = PANEL.y + PANEL.h - 4 - top
      fillRect(g, trackX, top, 2, area, C.lineSoft)
      var knobH = Math.max(10, Math.round(area * vis / list.length))
      fillRect(g, trackX, top + Math.round((area - knobH) * (st.recvScroll / maxScroll)), 2, knobH, C.sage)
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
    var chips = [
      { id: 'online', label: '접속자' },
      { id: 'sent', label: '보낸 초대' + (st.sent.length ? ' ' + st.sent.length : '') },
      { id: 'recv', label: '받은 초대' + (st.invites.length ? ' ' + st.invites.length : '') }
    ]
    drawChips(g, font, x, w, y0, chips, st.invMode, mx, my, clicks, 'invMode')

    if (st.invMode === 'sent') {
      var sentList = []
      for (var si = 0; si < st.sent.length; si++) {
        sentList.push({ uuid: st.sent[si].uuid, name: st.sent[si].name, sub: '수락을 기다리는 중', btn: '취소', isPrivate: false })
      }
      var topS = y0 + 17
      if (!sentList.length) {
        drawCenter(g, font, '보낸 초대가 없습니다', p.x + p.w / 2, p.y + 62, 1, C.inkSoft, false)
        drawCenter(g, font, '접속자 목록에서 그룹원을 초대해 보세요', p.x + p.w / 2, p.y + 76, 1, C.inkFaint, false)
        return
      }
      drawStr(g, font, '보낸 초대 ' + sentList.length + '건', x, topS - 1, C.inkFaint, false)
      drawInviteList(g, font, mx, my, clicks, x, w, topS + 10, sentList, 0, 40, '', 'cancelInvite', function (v) { return v.uuid })
      return
    }
    if (st.invMode === 'recv') {
      var recvList = []
      for (var ri = 0; ri < st.invites.length; ri++) {
        var inv = st.invites[ri]
        recvList.push({
          id: inv.id, name: inv.name, isPrivate: inv.isPrivate,
          sub: inv.inviter + '님 초대' + (inv.count > 0 ? ' · ' + inv.count + '명' : '')
        })
      }
      var topR = y0 + 17
      if (!recvList.length) {
        drawCenter(g, font, '받은 초대가 없습니다', p.x + p.w / 2, p.y + 62, 1, C.inkSoft, false)
        drawCenter(g, font, '초대되면 채팅에 [수락] 단추가 뜹니다', p.x + p.w / 2, p.y + 76, 1, C.inkFaint, false)
        return
      }
      drawInviteList(g, font, mx, my, clicks, x, w, topR, recvList, 40, 28, 'accept', 'decline', function (v) { return v.id })
      return
    }

    // 접속자 — 검색 + 목록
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
    var vis = visibleInvRows(top)
    var maxScroll = Math.max(0, list.length - vis)
    if (st.invScroll > maxScroll) st.invScroll = maxScroll
    if (st.invScroll < 0) st.invScroll = 0
    if (!list.length) {
      drawCenter(g, font, st.online.length ? '검색 결과가 없습니다' : '초대할 접속자가 없습니다',
        p.x + p.w / 2, top + 26, 1, C.inkFaint, false)
      return
    }
    for (var j = 0; j < Math.min(vis, list.length - st.invScroll); j++) {
      var pp = list[st.invScroll + j]
      drawInviteRow(g, font, pp, x, w, top + j * INV_ROW_H, mx, my, clicks)
    }
    if (maxScroll > 0) {
      var trackX = p.x + p.w - 3
      var area = p.y + p.h - 4 - top
      fillRect(g, trackX, top, 2, area, C.lineSoft)
      var knobH = Math.max(10, Math.round(area * vis / list.length))
      fillRect(g, trackX, top + Math.round((area - knobH) * (st.invScroll / maxScroll)), 2, knobH, C.sage)
    }
  }

  // ── 그룹 관리 탭 (가입 신청 / 그룹 설정) ──────────────────────
  function drawTabManage(g, font, mx, my, clicks) {
    var p = panelRect()
    if (!txNine(g, 'frame', 'panel', p.x, p.y, p.w, p.h)) {
      roundRect(g, p.x, p.y, p.w, p.h, 5, C.card, C.line)
    }
    var x = p.x + 8
    var w = p.w - 16
    var y0 = p.y + 5
    var chips = [
      { id: 'requests', label: '가입 신청' + (st.requests.length ? ' ' + st.requests.length : '') },
      { id: 'settings', label: '그룹 설정' }
    ]
    drawChips(g, font, x, w, y0, chips, st.manageMode, mx, my, clicks, 'manageMode')

    if (st.manageMode === 'settings') {
      // 그룹 이름
      drawStr(g, font, '그룹 이름', x, p.y + 24, C.inkSoft, false)
      drawRight(g, font, S.NAME_MIN + '~' + S.NAME_MAX + '자', x + w, p.y + 24, 1, C.inkFaint, false)
      var fld = { x: x, y: p.y + 34, w: w, h: 17 }
      if (!txNine(g, 'frame', 'field', fld.x, fld.y, fld.w, fld.h)) roundRect(g, fld.x, fld.y, fld.w, fld.h, 4, (0xFFD8CEBA | 0), C.line)
      if ((!nameBox || String(nameBox.getValue() || '') === '')) {
        drawStr(g, font, '그룹 이름', fld.x + 5, fld.y + 4, C.inkFaint, false)
      }
      var saveR = { x: x + w - 56, y: p.y + 55, w: 56, h: 16 }
      var canEdit = st.gIsOwner
      button(g, font, canEdit ? 'btnSage' : 'btn', 'btnSageHover', saveR.x, saveR.y, saveR.w, saveR.h, '적용',
        canEdit && hit(mx, my, saveR.x, saveR.y, saveR.w, saveR.h), canEdit, canEdit ? C.offwhite : C.inkFaint)
      if (canEdit) clicks.push({ x: saveR.x, y: saveR.y, w: saveR.w, h: saveR.h, kind: 'settingsSave' })
      if (!canEdit) drawStr(g, font, '그룹장만 바꿀 수 있습니다', x, p.y + 59, C.inkFaint, false)
      else drawStr(g, font, fit(font, 'Plasmo Voice 그룹 이름', w - 62), x, p.y + 59, C.inkFaint, false)

      // 비공개 그룹 토글
      var pvY = p.y + 80
      drawStr(g, font, '비공개 그룹', x, pvY + 1, C.ink, false)
      var pvTr = { x: x + w - VOICE.tw, y: pvY, w: VOICE.tw, h: VOICE.th }
      var pvText = st.settingPrivate ? '신청 후 수락' : '누구나 바로 가입'
      drawRight(g, font, fit(font, pvText, pvTr.x - x - 52), pvTr.x - 6, pvY + 2, 1, st.settingPrivate ? C.sageDeep : C.inkSoft, false)
      var pvHov = canEdit && hit(mx, my, pvTr.x - 2, pvTr.y - 2, pvTr.w + 4, pvTr.h + 4)
      drawToggle(g, pvTr.x, pvTr.y, st.settingPrivate, pvHov, canEdit)
      if (canEdit) {
        clicks.push({ x: pvTr.x - 2, y: pvTr.y - 2, w: pvTr.w + 4, h: pvTr.h + 4, kind: 'privateToggle' })
        clicks.push({ x: x, y: pvY - 2, w: pvTr.x - x - 2, h: pvTr.h + 4, kind: 'privateToggle' })
      }
      drawStr(g, font, fit(font, st.settingPrivate ? '켜면 가입 신청을 받아 수락합니다' : '끄면 누구나 바로 가입합니다', w), x, p.y + 96, C.inkFaint, false)

      fillRect(g, x, p.y + 109, w, 1, C.lineSoft)
      drawStr(g, font, fit(font, 'Plasmo Voice 그룹과 연동됩니다', w), x, p.y + 114, C.inkFaint, false)
      drawStr(g, font, fit(font, '거리·차원 상관없이 그룹원에게 들립니다', w), x, p.y + 126, C.inkFaint, false)
      return
    }

    // 가입 신청
    if (!st.requests.length) {
      drawCenter(g, font, '들어온 가입 신청이 없습니다', p.x + p.w / 2, p.y + 62, 1, C.inkSoft, false)
      drawCenter(g, font, '비공개 그룹에 들어온 신청이 여기 보입니다', p.x + p.w / 2, p.y + 76, 1, C.inkFaint, false)
      drawCenter(g, font, st.gPrivate ? '지금은 비공개 그룹입니다' : '지금은 공개 그룹 — 누구나 바로 가입', p.x + p.w / 2, p.y + 90, 1,
        st.gPrivate ? C.sageDeep : C.inkFaint, false)
      return
    }
    var top2 = y0 + 17
    drawStr(g, font, '가입 신청 ' + st.requests.length + '건 · 그룹원이 처리합니다', x, top2, C.inkSoft, false)
    top2 += 11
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
      button(g, font, 'btnSage', 'btnSageHover', accX, by, bw, bh, '수락', hit(mx, my, accX, by, bw, bh), true, C.offwhite)
      button(g, font, 'btn', 'btnHover', decX, by, bw2, bh, '거절', hit(mx, my, decX, by, bw2, bh), true, C.red)
      clicks.push({ x: accX, y: by, w: bw, h: bh, kind: 'reqAccept', uuid: rq.uuid })
      clicks.push({ x: decX, y: by, w: bw2, h: bh, kind: 'reqDecline', uuid: rq.uuid })
    }
    if (maxScroll > 0) {
      var trackX = p.x + p.w - 3
      var area2 = p.y + p.h - 4 - top2
      fillRect(g, trackX, top2, 2, area2, C.lineSoft)
      var knobH = Math.max(10, Math.round(area2 * vis / st.requests.length))
      fillRect(g, trackX, top2 + Math.round((area2 - knobH) * (st.reqScroll / maxScroll)), 2, knobH, C.sage)
    }
  }

  // ── 그룹 목록 탭 (그룹 있음 · 없음 공용) ──────────────────────
  function visibleGroupRows() {
    var p = panelRect()
    var area = p.y + p.h - 4 - (p.y + 22)
    return Math.max(1, Math.floor(area / GROUP_ROW.step))
  }

  function groupRowButton(pt) {
    if (pt.status === 'member') return { text: '내 그룹', enabled: false, kind: 'btn', act: '' }
    if (st.hasGroup) return { text: '그룹 있음', enabled: false, kind: 'btn', act: '' }
    if (pt.status === 'invited') return { text: '초대 수락', enabled: true, kind: 'btnSage', act: 'accept' }
    if (pt.status === 'requested') return { text: '신청됨', enabled: false, kind: 'btn', act: '' }
    if (pt.isPrivate) return { text: '가입 신청', enabled: true, kind: 'btnSage', act: 'joinReq' }
    return { text: '바로 가입', enabled: true, kind: 'btnSage', act: 'join' }
  }

  function drawGroupRow(g, font, pt, x, y, w, h, mx, my, clicks) {
    var hov = hit(mx, my, x, y, w, h)
    if (!txNine(g, 'frame', hov ? 'cardHover' : 'card', x, y, w, h)) {
      roundRect(g, x, y, w, h, 4, hov ? (0xFFDCD2BC | 0) : C.sand, C.line)
    }
    fillRect(g, x + 4, y + 7, 3, 13, pt.isPrivate ? C.terra : C.sage)

    var br = groupRowButton(pt)
    var btnW = GROUP_ROW.btnW
    var btnH = GROUP_ROW.btnH
    var btnX = x + w - btnW - 4
    var btnY = y + 12

    // 1줄 — 그룹 이름 (왼쪽) · 온라인/전체 인원 (오른쪽)
    var countText = '온라인 ' + pt.online + '/' + pt.count
    var countW = Math.round(textW(font, countText))
    var nameMax = w - 10 - countW - 12
    if (nameMax < 24) nameMax = 24
    drawStr(g, font, fit(font, pt.name, nameMax), x + 10, y + 2, C.ink, false)
    drawRight(g, font, countText, x + w - 5, y + 2, 1, pt.online > 0 ? C.sageDeep : C.inkFaint, false)

    // 2줄 — 공개 범위 · 그룹장 · 오른쪽 단추
    var sub = (pt.isPrivate ? '비공개 · ' : '공개 · ') + '그룹장 ' + pt.owner
    var subMax = btnX - (x + 10) - 4
    if (subMax < 24) subMax = 24
    drawStr(g, font, fit(font, sub, subMax), x + 10, y + 13, pt.isPrivate ? C.inkSoft : C.sageDeep, false)

    var hovB = br.enabled && hit(mx, my, btnX, btnY, btnW, btnH)
    var key = br.enabled ? br.kind : 'btn'
    var keyH = br.enabled && br.kind === 'btnSage' ? 'btnSageHover' : 'btnHover'
    button(g, font, key, keyH, btnX, btnY, btnW, btnH, br.text, hovB, br.enabled, br.enabled ? C.offwhite : C.inkFaint)
    if (br.enabled) clicks.push({ x: btnX, y: btnY, w: btnW, h: btnH, kind: br.act, id: pt.short })
  }

  function drawGroupList(g, font, mx, my, clicks) {
    var p = panelRect()
    if (!txNine(g, 'frame', 'panel', p.x, p.y, p.w, p.h)) {
      roundRect(g, p.x, p.y, p.w, p.h, 5, C.card, C.line)
    }
    var x = p.x + 8
    var w = p.w - 16
    var top = p.y + 22
    drawStr(g, font, '서버 그룹 목록', x, p.y + 6, C.inkSoft, false)
    drawRight(g, font, st.groupList.length ? (st.groupList.length + '곳') : '', x + w, p.y + 6, 1, C.sage, false)
    if (!st.groupList.length) {
      var cy = p.y + Math.round(p.h * 0.42)
      drawCenter(g, font, '아직 만들어진 그룹이 없습니다', p.x + p.w / 2, cy, 1, C.inkSoft, false)
      drawCenter(g, font, '첫 그룹을 만들어 보세요', p.x + p.w / 2, cy + 14, 1, C.inkFaint, false)
      return
    }
    var rowH = GROUP_ROW.h
    var step = GROUP_ROW.step
    var vis = visibleGroupRows()
    var maxScroll = Math.max(0, st.groupList.length - vis)
    if (st.listScroll > maxScroll) st.listScroll = maxScroll
    if (st.listScroll < 0) st.listScroll = 0
    var count = Math.min(vis, st.groupList.length - st.listScroll)
    for (var i = 0; i < count; i++) {
      var pt = st.groupList[st.listScroll + i]
      drawGroupRow(g, font, pt, x, top + i * step, w, rowH, mx, my, clicks)
    }
    if (maxScroll > 0) {
      var trackX = p.x + p.w - 3
      var area = p.y + p.h - 4 - top
      fillRect(g, trackX, top, 2, area, C.lineSoft)
      var knobH = Math.max(10, Math.round(area * vis / st.groupList.length))
      fillRect(g, trackX, top + Math.round((area - knobH) * (st.listScroll / maxScroll)), 2, knobH, C.sage)
    }
  }

  // ── 보이스 탭 ────────────────────────────────────────────────
  function voiceTypeLabel() {
    var label = S.modeLabel ? S.modeLabel(st.voiceType) : ''
    return label || '—'
  }

  function shortModeDesc(id) {
    if (id === 'INHERIT') return '평소 음성 설정을 따라 그룹으로 말합니다'
    if (id === 'VOICE') return '목소리가 감지되면 그룹으로 말합니다'
    if (id === 'PUSH_TO_TALK') return '정해 둔 키를 누르는 동안 그룹으로 말합니다'
    return '음성 서버에 연결되면 입력 모드를 볼 수 있습니다'
  }

  function drawTabVoice(g, font, mx, my, clicks) {
    var p = panelRect()
    if (!txNine(g, 'frame', 'panel', p.x, p.y, p.w, p.h)) {
      roundRect(g, p.x, p.y, p.w, p.h, 5, C.card, C.line)
    }
    var x = p.x + 8
    var w = p.w - 16

    // 그룹 보이스 토글
    var canToggle = st.hasGroup && st.addonReady
    drawStr(g, font, '그룹 보이스', x, p.y + 6, C.ink, false)
    var vtr = { x: x + w - VOICE.tw, y: p.y + 5, w: VOICE.tw, h: VOICE.th }
    var vText = !st.addonReady ? '애드온 없음' : (!st.hasGroup ? '그룹 없음' : (st.voiceOn ? '켜짐' : '꺼짐'))
    var vCol = !st.addonReady ? C.red : (!st.hasGroup ? C.inkFaint : (st.voiceOn ? C.sage : C.inkFaint))
    drawRight(g, font, fit(font, vText, vtr.x - x - 56), vtr.x - 6, p.y + 8, 1, vCol, false)
    var vHov = canToggle && hit(mx, my, vtr.x - 2, vtr.y - 2, vtr.w + 4, vtr.h + 4)
    drawToggle(g, vtr.x, vtr.y, st.voiceOn && canToggle, vHov, canToggle)
    if (canToggle) clicks.push({ x: vtr.x - 2, y: vtr.y - 2, w: vtr.w + 4, h: vtr.h + 4, kind: 'voice' })

    fillRect(g, x, p.y + 23, w, 1, C.lineSoft)

    // 내 보이스 상태
    drawStr(g, font, '내 보이스', x, p.y + 29, C.ink, false)
    var mText = !st.pvVoiceReady ? 'Plasmo Voice 없음' : (st.voiceConn ? (st.mic ? '연결됨 · 마이크 음소거' : '연결됨 · 마이크 켜짐') : '음성 채팅 꺼짐')
    var mCol = !st.pvVoiceReady ? C.inkFaint : (st.voiceConn ? (st.mic ? C.amber : C.sageDeep) : C.inkFaint)
    drawRight(g, font, fit(font, mText, w - 54), x + w, p.y + 29, 1, mCol, false)

    // 입력 모드
    drawStr(g, font, '입력 모드', x, p.y + 43, C.ink, false)
    drawRight(g, font, fit(font, pvState.present ? voiceTypeLabel() : '연결 안 됨', 80), x + w, p.y + 43, 1,
      pvState.present ? C.sageDeep : C.inkFaint, false)
    var modes = S.MODES || []
    var gap = 4
    // 글자 길이에 맞춰 폭을 나눈다 — '눌러서 말하기' 가 잘리지 않게
    var needM = []
    var totalM = 0
    for (var mi = 0; mi < modes.length; mi++) {
      var nw = Math.max(44, Math.round(textW(font, modes[mi].label)) + 14)
      needM.push(nw)
      totalM += nw
    }
    totalM += gap * (modes.length - 1)
    var scaleM = totalM > w ? (w - gap * (modes.length - 1)) / (totalM - gap * (modes.length - 1)) : 1
    var my0 = p.y + 55
    var mx0 = x
    for (var i = 0; i < modes.length; i++) {
      var mo = modes[i]
      var mw = Math.floor(needM[i] * scaleM)
      var mr = { x: mx0, y: my0, w: mw, h: 18 }
      mx0 += mw + gap
      var on = pvState.present && st.voiceType === mo.id
      var hovM = hit(mx, my, mr.x, mr.y, mr.w, mr.h)
      button(g, font, on ? 'btnSage' : 'btn', on ? 'btnSageHover' : 'btnHover', mr.x, mr.y, mr.w, mr.h,
        mo.label, hovM, pvState.present, on ? C.offwhite : C.ink)
      if (pvState.present) clicks.push({ x: mr.x, y: mr.y, w: mr.w, h: mr.h, kind: 'vtype', mode: mo.id })
    }
    drawStr(g, font, fit(font, shortModeDesc(st.voiceType), w), x, p.y + 78, C.inkFaint, false)

    // 바로가기 단추 — 음성 설정 · PV 그룹 탭
    var bw = Math.floor((w - 6) / 2)
    var by = p.y + 94
    var b1 = { x: x, y: by, w: bw, h: 17 }
    var b2 = { x: x + bw + 6, y: by, w: bw, h: 17 }
    button(g, font, 'btn', 'btnHover', b1.x, b1.y, b1.w, b1.h, '음성 설정 열기', hit(mx, my, b1.x, b1.y, b1.w, b1.h), true, C.ink)
    button(g, font, 'btn', 'btnHover', b2.x, b2.y, b2.w, b2.h, 'PV 그룹 탭', hit(mx, my, b2.x, b2.y, b2.w, b2.h), true, C.ink)
    clicks.push({ x: b1.x, y: b1.y, w: b1.w, h: b1.h, kind: 'voiceSettings' })
    clicks.push({ x: b2.x, y: b2.y, w: b2.w, h: b2.h, kind: 'groupsTab' })

    drawStr(g, font, fit(font, '끄면 듣기만 하고 내 목소리는 안 나감', w), x, p.y + 117, C.inkFaint, false)
    drawStr(g, font, fit(font, '거리·차원 상관없이 그룹원에게 들립니다', w), x, p.y + 129, C.inkFaint, false)
  }

  // ── 우측 하단 — 그룹 보이스 토글 · 보이스 설정 줄 · 액션 버튼 ──
  function drawVoiceRow(g, font, mx, my, clicks) {
    var f = VOICE
    var x = RIGHT.x
    var canToggle = st.hasGroup && st.addonReady
    drawStr(g, font, '그룹 보이스', x + 2, f.y + 2, C.ink, false)
    var vState = !st.addonReady ? '애드온 없음' : (!st.hasGroup ? '그룹 없음' : (st.voiceOn ? ('켜짐 · ' + st.gVoice + '/' + st.gCount) : '꺼짐'))
    var vStateCol = !st.addonReady ? C.red : (!st.hasGroup ? C.inkFaint : (st.voiceOn ? C.sage : C.inkFaint))
    var vtr = voiceToggleRect()
    drawRight(g, font, fit(font, vState, 112), vtr.x - 6, f.y + 2, 1, vStateCol, false)
    var vHov = canToggle && hit(mx, my, vtr.x - 2, vtr.y - 2, vtr.w + 4, vtr.h + 4)
    drawToggle(g, vtr.x, vtr.y, st.voiceOn && canToggle, vHov, canToggle)
    if (canToggle) clicks.push({ x: vtr.x - 2, y: vtr.y - 2, w: vtr.w + 4, h: vtr.h + 4, kind: 'voice' })
  }

  // 보이스 설정 줄 — 누르면 보이스 탭으로
  function drawSettingsRow(g, font, mx, my, clicks) {
    var gr = setRowRect()
    var hov = hit(mx, my, gr.x, gr.y, gr.w, gr.h)
    if (!txNine(g, 'frame', 'rowBar', gr.x, gr.y, gr.w, gr.h)) {
      roundRect(g, gr.x, gr.y, gr.w, gr.h, 5, C.paperHi, C.line)
    }
    if (hov) fillRect(g, gr.x + 2, gr.y + 2, gr.w - 4, gr.h - 4, (0x2EFFF7E0 | 0))
    drawStr(g, font, '보이스 설정', gr.x + 8, gr.y + 4, C.ink, false)
    var tText = pvState.present ? (voiceTypeLabel() + (st.voiceOn && st.hasGroup ? ' · 켜짐' : '')) : '연결 안 됨'
    var tCol = pvState.present ? C.sage : C.inkFaint
    drawRight(g, font, fit(font, tText, gr.w - 74), gr.x + gr.w - 18, gr.y + 4, 1, tCol, false)
    if (!txIcon(g, 'chevron', gr.x + gr.w - 13, gr.y + 3, 11)) {
      drawRight(g, font, '›', gr.x + gr.w - 5, gr.y + 4, 1, hov ? C.sage : C.inkSoft, false)
    }
    clicks.push({ x: gr.x, y: gr.y, w: gr.w, h: gr.h, kind: 'tab', tab: 'voice' })
  }

  function drawFooter(g, font, mx, my, clicks) {
    var br = footerBtnRects()
    drawVoiceRow(g, font, mx, my, clicks)
    drawSettingsRow(g, font, mx, my, clicks)
    if (!st.hasGroup) {
      var hovR = hit(mx, my, br.left.x, br.left.y, br.left.w, br.left.h)
      button(g, font, 'btn', 'btnHover', br.left.x, br.left.y, br.left.w, br.left.h, '새로고침', hovR, true, C.ink)
      clicks.push({ x: br.left.x, y: br.left.y, w: br.left.w, h: br.left.h, kind: 'refresh' })
      var hovC = hit(mx, my, br.right.x, br.right.y, br.right.w, br.right.h)
      button(g, font, 'btnSage', 'btnSageHover', br.right.x, br.right.y, br.right.w, br.right.h, '음성 설정', hovC, true, C.offwhite)
      clicks.push({ x: br.right.x, y: br.right.y, w: br.right.w, h: br.right.h, kind: 'voiceSettings' })
      return
    }
    var dangerLabel = st.gIsOwner ? '그룹 해산' : '그룹 나가기'
    var dangerKind = st.gIsOwner ? 'disband' : 'leave'
    var hovD = hit(mx, my, br.left.x, br.left.y, br.left.w, br.left.h)
    button(g, font, 'btnDanger', 'btnDangerHover', br.left.x, br.left.y, br.left.w, br.left.h, dangerLabel, hovD, true, C.offwhite)
    clicks.push({ x: br.left.x, y: br.left.y, w: br.left.w, h: br.left.h, kind: dangerKind })
    var hovI = hit(mx, my, br.right.x, br.right.y, br.right.w, br.right.h)
    button(g, font, 'btnSage', 'btnSageHover', br.right.x, br.right.y, br.right.w, br.right.h, '초대하기', hovI, true, C.offwhite)
    clicks.push({ x: br.right.x, y: br.right.y, w: br.right.w, h: br.right.h, kind: 'tab', tab: 'invite' })
  }

  // ══════════════════════════════════════════════════════════════
  //  그리기 — 그룹 없음 화면 (새 그룹 만들기 · 받은 초대)
  // ══════════════════════════════════════════════════════════════
  function drawCreateCard(g, font, mx, my, clicks) {
    var n = NOBODY.card
    if (!txNine(g, 'frame', 'card', n.x, n.y, n.w, n.h)) {
      roundRect(g, n.x, n.y, n.w, n.h, 6, C.sand, C.line)
    }
    var x = n.x + 14
    var w = n.w - 28
    if (!txIcon(g, 'wave', x, n.y + 10, 26)) dot(g, x + 13, n.y + 23, 4, C.sage)
    drawStrScaled(g, font, '새 그룹 만들기', x + 34, n.y + 12, 1.25, C.ink, false)
    drawStr(g, font, fit(font, '그룹 보이스로 함께 이야기할 그룹', w - 34), x + 34, n.y + 28, C.inkSoft, false)

    drawStr(g, font, '그룹 이름', x, n.y + 44, C.inkSoft, false)
    drawRight(g, font, S.NAME_MIN + '~' + S.NAME_MAX + '자', x + w, n.y + 44, 1, C.inkFaint, false)
    var fb = { x: x, y: n.y + 54, w: w, h: 20 }
    if (!txNine(g, 'frame', 'field', fb.x, fb.y, fb.w, fb.h)) {
      roundRect(g, fb.x, fb.y, fb.w, fb.h, 4, (0xFFD8CEBA | 0), C.line)
    }
    if (!createBox || String(createBox.getValue() || '') === '') {
      drawStr(g, font, '예) 수다방', fb.x + 8, fb.y + 6, C.inkFaint, false)
    }

    // 비공개 그룹 토글
    var pvY = n.y + 81
    drawStr(g, font, '비공개 그룹', x, pvY + 1, C.ink, false)
    var pvTr = { x: x + w - VOICE.tw, y: pvY, w: VOICE.tw, h: VOICE.th }
    var pvText = st.createPrivate ? '가입 신청 후 수락' : '누구나 바로 가입'
    drawRight(g, font, fit(font, pvText, pvTr.x - x - 54), pvTr.x - 6, pvY + 2, 1, st.createPrivate ? C.sageDeep : C.inkSoft, false)
    var pvHov = hit(mx, my, pvTr.x - 2, pvTr.y - 2, pvTr.w + 4, pvTr.h + 4)
    drawToggle(g, pvTr.x, pvTr.y, st.createPrivate, pvHov, true)
    clicks.push({ x: pvTr.x - 2, y: pvTr.y - 2, w: pvTr.w + 4, h: pvTr.h + 4, kind: 'createPrivate' })
    clicks.push({ x: x, y: pvY - 2, w: pvTr.x - x - 2, h: pvTr.h + 4, kind: 'createPrivate' })

    var mk = { x: x, y: n.y + 104, w: w, h: 22 }
    button(g, font, 'btnSage', 'btnSageHover', mk.x, mk.y, mk.w, mk.h, '그룹 만들기',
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
      drawCenter(g, font, '받은 초대가 없습니다', iv.x + iv.w / 2, iv.y + 36, 1, C.inkSoft, false)
      drawCenter(g, font, '초대되면 채팅에 [수락] 단추가 뜹니다', iv.x + iv.w / 2, iv.y + 49, 1, C.inkFaint, false)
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
      fillRect(g, x + 4, ry + 6, 3, 11, inv.isPrivate ? C.terra : C.sage)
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
      clicks.push({ x: ar.x, y: ar.y, w: aw, h: bh, kind: 'accept', id: inv.id })
      clicks.push({ x: rr.x, y: rr.y, w: aw2, h: bh, kind: 'decline', id: inv.id })
    }
    if (maxScroll > 0) {
      var trackX = iv.x + iv.w - 4
      var area = iv.y + iv.h - 4 - top
      fillRect(g, trackX, top, 2, area, C.lineSoft)
      var knobH = Math.max(8, Math.round(area * vis / st.invites.length))
      fillRect(g, trackX, top + Math.round((area - knobH) * (st.recvScroll / maxScroll)), 2, knobH, C.sage)
    }
  }

  function drawNoGroup(g, font, mx, my, clicks) {
    drawCreateCard(g, font, mx, my, clicks)
    drawInvitePanel(g, font, mx, my, clicks)
    var fy = LEFT.footY
    var foot = '받은 초대 ' + st.invites.length + '건 · 그룹 ' + st.groupList.length + '곳'
    drawStr(g, font, fit(font, foot, 272), LEFT.x, fy, C.inkSoft, false)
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
    if (nameBox) placeBox(nameBox, L, RIGHT.x + 8 + 4, PANEL.y + 34 + 3, RIGHT.w - 16 - 8, 12)
    try { if (createBox) createBox.visible = !st.hasGroup } catch (e1) {}
    try { if (searchBox) searchBox.visible = st.hasGroup && st.tab === 'invite' && st.invMode === 'online' } catch (e2) {}
    try { if (nameBox) nameBox.visible = st.hasGroup && st.tab === 'manage' && st.manageMode === 'settings' && st.gIsOwner } catch (e3) {}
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
    if (focused === nameBox) return
    if (!st.dirty) {
      if (nameBox && st.hasGroup && st.tab === 'manage' && st.manageMode === 'settings') {
        try { if (String(nameBox.getValue() || '') !== st.gName) nameBox.setValue(st.gName) } catch (e1) {}
      }
    }
    if (st.hasGroup && nameBox && focused !== nameBox && st.tab !== 'manage' && st.dirty) {
      st.dirty = false
      st.settingPrivate = st.gPrivate
    }
  }

  // ══════════════════════════════════════════════════════════════
  //  동작
  // ══════════════════════════════════════════════════════════════
  function switchTab(id) {
    if (!validTab(id)) return
    st.tab = id
    st.tabAt = Date.now()
    st.scroll = 0
    st.invScroll = 0
    st.reqScroll = 0
    st.listScroll = 0
    st.dirty = false
    if (id === 'manage' && st.manageMode !== 'settings') st.manageMode = 'requests'
    if (id === 'manage' && st.manageMode === 'settings') st.settingPrivate = st.gPrivate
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
    if (c.kind === 'kick') sendAct({ act: ACT.KICK, uuid: c.uuid, name: c.name })
    else if (c.kind === 'transfer') sendAct({ act: ACT.TRANSFER, uuid: c.uuid, name: c.name })
    else if (c.kind === 'leave') sendAct({ act: ACT.LEAVE })
    else if (c.kind === 'disband') sendAct({ act: ACT.DISBAND })
  }

  function doCreate() {
    var name = createBox ? String(createBox.getValue() || '') : ''
    name = S.cleanGroupName(name)
    if (!S.validGroupName(name)) {
      st.msg = '그룹 이름은 ' + S.NAME_MIN + '~' + S.NAME_MAX + '자로 지어 주세요.'
      st.msgKind = 'err'
      st.msgAt = Date.now()
      notifySfx('decline')
      return
    }
    sound('UI_BUTTON_CLICK', 1.2)
    sendAct({ act: ACT.CREATE, name: name, private: st.createPrivate ? 1 : 0 })
  }

  function doSettings() {
    var nm = nameBox ? String(nameBox.getValue() || '') : st.gName
    nm = S.cleanGroupName(nm)
    if (!S.validGroupName(nm)) {
      st.msg = '그룹 이름은 ' + S.NAME_MIN + '~' + S.NAME_MAX + '자로 지어 주세요.'
      st.msgKind = 'err'
      st.msgAt = Date.now()
      notifySfx('decline')
      return
    }
    sound('UI_BUTTON_CLICK', 1.2)
    st.dirty = false
    sendAct({ act: ACT.SETTINGS, name: nm, private: st.settingPrivate ? 1 : 0 })
  }

  function handleClick(kind, a, mx, my) {
    if (kind === 'sideTab') return switchSideTab(a.id)
    if (kind === 'close') return closeScreen()
    if (kind === 'tab') return switchTab(a.tab)
    if (kind === 'invMode') {
      st.invMode = a.mode
      st.invScroll = 0
      st.recvScroll = 0
      sound('UI_BUTTON_CLICK', 1.2)
      syncBoxes(currentScreen)
      return
    }
    if (kind === 'manageMode') {
      st.manageMode = a.mode
      st.reqScroll = 0
      st.dirty = false
      st.settingPrivate = st.gPrivate
      sound('UI_BUTTON_CLICK', 1.2)
      syncBoxes(currentScreen)
      return
    }
    if (kind === 'createPrivate') {
      st.createPrivate = !st.createPrivate
      sound('UI_BUTTON_CLICK', 1.2)
      return
    }
    if (kind === 'privateToggle') {
      if (!st.gIsOwner) return
      st.settingPrivate = !st.settingPrivate
      st.dirty = true
      sound('UI_BUTTON_CLICK', 1.2)
      return
    }
    if (kind === 'invite') {
      if (st.pendingInvite) {
        showLocalToast('「' + st.pendingInvite + '」 님 초대 요청을 기다리는 중입니다…', '')
        return
      }
      sound('UI_BUTTON_CLICK', 1.3)
      st.pendingInvite = String(a.name || '')
      st.pendingInviteUuid = String(a.uuid || '')
      st.pendingInviteAt = Date.now()
      showLocalToast('「' + st.pendingInvite + '」 님에게 초대를 보내는 중…', '')
      if (!sendAct({ act: ACT.INVITE, name: a.name, uuid: a.uuid }, true)) {
        clearPendingInvite()
        showLocalToast('서버로 초대 요청을 보내지 못했습니다. 잠시 뒤 다시 시도해 주세요.', 'err')
      }
      return
    }
    if (kind === 'cancelInvite') {
      sound('UI_BUTTON_CLICK', 1.1)
      sendAct({ act: ACT.CANCEL_INVITE, uuid: a.uuid, name: a.name })
      return
    }
    if (kind === 'accept') {
      sound('UI_BUTTON_CLICK', 1.3)
      sendAct({ act: ACT.ACCEPT, id: a.id })
      return
    }
    if (kind === 'decline') {
      sound('UI_BUTTON_CLICK', 1.0)
      sendAct({ act: ACT.DECLINE, id: a.id })
      return
    }
    if (kind === 'join') {
      sound('UI_BUTTON_CLICK', 1.3)
      sendAct({ act: ACT.JOIN, id: a.id })
      return
    }
    if (kind === 'joinReq') {
      sound('UI_BUTTON_CLICK', 1.3)
      sendAct({ act: ACT.JOIN_REQUEST, id: a.id })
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
    if (kind === 'kick') {
      return askConfirm('kick', '그룹원 내보내기', '「' + a.name + '」 님을 그룹에서 내보낼까요?\n내보낸 사람은 다시 초대해야 합니다.', '내보내기', { uuid: a.uuid, name: a.name })
    }
    if (kind === 'transfer') {
      return askConfirm('transfer', '그룹장 위임', '「' + a.name + '」 님에게 그룹장을 넘길까요?\n넘긴 뒤에는 내가 그룹원이 됩니다.', '위임', { uuid: a.uuid, name: a.name })
    }
    if (kind === 'leave') {
      return askConfirm('leave', '그룹 나가기', '이 그룹에서 나갈까요?\n그룹 보이스도 함께 끊어집니다.', '나가기')
    }
    if (kind === 'disband') {
      return askConfirm('disband', '그룹 해산', '그룹을 해산할까요?\n그룹원 전원이 그룹에서 나가게 됩니다.', '해산')
    }
    if (kind === 'voice') {
      if (!st.hasGroup || !st.addonReady) return
      sound('UI_BUTTON_CLICK', 1.2)
      sendAct({ act: ACT.VOICE, on: st.voiceOn ? 0 : 1 })
      return
    }
    if (kind === 'voiceSettings') {
      sound('UI_BUTTON_CLICK', 1.1)
      openVoiceSettings()
      return
    }
    if (kind === 'groupsTab') {
      sound('UI_BUTTON_CLICK', 1.1)
      openGroupsScreen()
      return
    }
    if (kind === 'vtype') {
      sound('UI_BUTTON_CLICK', 1.2)
      pvApplyType(a.mode)
      return
    }
    if (kind === 'refresh') {
      sound('UI_BUTTON_CLICK', 1.2)
      sendAct({ act: ACT.PING })
      return
    }
    if (kind === 'create') return doCreate()
    if (kind === 'settingsSave') return doSettings()
    if (kind === 'confirmCancel') { st.confirm = null; sound('UI_BUTTON_CLICK', 0.9); return }
    if (kind === 'confirmOk') return doConfirm()
  }

  function handleClickSafe(kind, a, mx, my) {
    try {
      handleClick(kind, a, mx, my)
    } catch (e) {
      console.error(logTag + '클릭 처리 실패: ' + e)
      showLocalToast('요청을 처리하지 못했습니다. 잠시 뒤 다시 시도해 주세요.', 'err')
    }
  }

  // ══════════════════════════════════════════════════════════════
  //  화면 클래스
  // ══════════════════════════════════════════════════════════════
  var clickPool = []

  function makeScreen() {
    var scr = new JavaAdapter(McScreen, {
      init() {
        this.super$init()
        createBox = newBox(this, 0, 0, 10, 10, '그룹 이름', S.NAME_MAX, '')
        searchBox = newBox(this, 0, 0, 10, 10, '플레이어 검색', 16, '')
        nameBox = newBox(this, 0, 0, 10, 10, '그룹 이름', S.NAME_MAX, st.gName)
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
          pvRefreshType(false)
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
          drawTabs(g, font, vmx, vmy, clickPool)
          if (st.hasGroup) {
            drawMembers(g, font, vmx, vmy, clickPool)
            if (st.tab === 'invite') drawTabInvite(g, font, vmx, vmy, clickPool)
            else if (st.tab === 'manage') drawTabManage(g, font, vmx, vmy, clickPool)
            else if (st.tab === 'voice') drawTabVoice(g, font, vmx, vmy, clickPool)
            else drawGroupList(g, font, vmx, vmy, clickPool)
          } else {
            drawNoGroup(g, font, vmx, vmy, clickPool)
            if (st.tab === 'voice') drawTabVoice(g, font, vmx, vmy, clickPool)
            else drawGroupList(g, font, vmx, vmy, clickPool)
          }
          drawFooter(g, font, vmx, vmy, clickPool)
          drawToast(g, font)
          drawConfirm(g, font, vmx, vmy, clickPool)
          try { g.pose().popPose() } catch (ePop) {}
          // 입력칸은 화면 좌표에 직접 그린다 (글자 크기는 게임 폰트 그대로)
          drawBox(g, createBox, this, mx, my)
          drawBox(g, searchBox, this, mx, my)
          drawBox(g, nameBox, this, mx, my)
        } catch (e) {
          console.error(logTag + '그리기 오류: ' + e)
        }
      },

      mouseClicked(mx, my, button) {
        try {
          // super 쪽(포커스된 입력칸 등)이 예외를 내도 우리 클릭 처리는 계속한다
          try { if (this.super$mouseClicked(mx, my, button)) return true } catch (eSuper) {
            console.error(logTag + '입력칸 클릭 처리 오류: ' + eSuper)
          }
          if (button !== 0) return false
          var L = layout(this.width, this.height)
          var vx = (mx - L.ox) / L.k
          var vy = (my - L.oy) / L.k
          if (st.confirm) {
            // 확인 창이 떠 있으면 확인 창 단추만 받는다
            for (var c = clickPool.length - 1; c >= 0; c--) {
              var ca = clickPool[c]
              if (ca.kind !== 'confirmOk' && ca.kind !== 'confirmCancel') continue
              if (!hit(vx, vy, ca.x, ca.y, ca.w, ca.h)) continue
              handleClickSafe(ca.kind, ca, vx, vy)
              return true
            }
            return true
          }
          // 입력칸 먼저
          var boxes = [createBox, searchBox, nameBox]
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
            handleClickSafe(a.kind, a, vx, vy)
            return true
          }
          return false
        } catch (e) {
          console.error(logTag + '클릭 오류: ' + e)
          showLocalToast('클릭을 처리하지 못했습니다. 잠시 뒤 다시 시도해 주세요.', 'err')
          return true
        }
      },

      mouseScrolled(mx, my, sx, sy) {
        var L = layout(this.width, this.height)
        var vx = (mx - L.ox) / L.k
        var vy = (my - L.oy) / L.k
        if (st.confirm) return false
        var pr = panelRect()
        var inPanel = vx >= pr.x && vx <= pr.x + pr.w && vy >= pr.y && vy <= pr.y + pr.h
        if (!st.hasGroup) {
          // 왼쪽 받은 초대
          var ir = NOBODY.inv
          if (vx >= ir.x && vx <= ir.x + ir.w && vy >= ir.y && vy <= ir.y + ir.h) {
            var maxR = Math.max(0, st.invites.length - visibleRecvRows())
            if (maxR <= 0) return false
            if (sy > 0 && st.recvScroll > 0) { st.recvScroll--; return true }
            if (sy < 0 && st.recvScroll < maxR) { st.recvScroll++; return true }
            return false
          }
        } else {
          // 왼쪽 그룹원 카드
          if (vx >= LEFT.x && vx <= LEFT.x + LEFT.w && vy >= LEFT.y && vy <= LEFT.y + LEFT.viewH) {
            var vis = visibleCards()
            var max = Math.max(0, st.members.length - vis)
            if (max <= 0) return false
            if (sy > 0 && st.scroll > 0) { st.scroll--; return true }
            if (sy < 0 && st.scroll < max) { st.scroll++; return true }
            return false
          }
        }
        if (inPanel) {
          if (st.tab === 'browse') {
            var maxB = Math.max(0, st.groupList.length - visibleGroupRows())
            if (maxB <= 0) return false
            if (sy > 0 && st.listScroll > 0) { st.listScroll--; return true }
            if (sy < 0 && st.listScroll < maxB) { st.listScroll++; return true }
            return false
          }
          if (st.hasGroup && st.tab === 'invite') {
            if (st.invMode === 'online') {
              var q = searchBox ? String(searchBox.getValue() || '').toLowerCase().trim() : ''
              var n = 0
              for (var i = 0; i < st.online.length; i++) {
                if (q && String(st.online[i].name).toLowerCase().indexOf(q) < 0) continue
                n++
              }
              var topI = PANEL.y + 5 + 17 + 17 + 2
              var visI = visibleInvRows(topI)
              var maxI = Math.max(0, n - visI)
              if (maxI <= 0) return false
              if (sy > 0 && st.invScroll > 0) { st.invScroll--; return true }
              if (sy < 0 && st.invScroll < maxI) { st.invScroll++; return true }
              return false
            }
            // 보낸/받은 초대
            var rowsL = st.invMode === 'sent' ? st.sent.length : st.invites.length
            var topL = PANEL.y + 5 + 17 + 10
            var visL = Math.max(1, Math.floor((PANEL.y + PANEL.h - 4 - topL) / RECV.rowH))
            var maxL = Math.max(0, rowsL - visL)
            if (maxL <= 0) return false
            if (sy > 0 && st.recvScroll > 0) { st.recvScroll--; return true }
            if (sy < 0 && st.recvScroll < maxL) { st.recvScroll++; return true }
            return false
          }
          if (st.hasGroup && st.tab === 'manage' && st.manageMode === 'requests') {
            var topQ = PANEL.y + 5 + 17 + 11
            var visQ = Math.max(1, Math.floor((PANEL.y + PANEL.h - 4 - topQ) / REQ.rowH))
            var maxQ = Math.max(0, st.requests.length - visQ)
            if (maxQ <= 0) return false
            if (sy > 0 && st.reqScroll > 0) { st.reqScroll--; return true }
            if (sy < 0 && st.reqScroll < maxQ) { st.reqScroll++; return true }
            return false
          }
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
            var tabs = tabsFor()
            var idx = 0
            for (var i = 0; i < tabs.length; i++) if (tabs[i].id === st.tab) idx = i
            switchTab(tabs[(idx + 1) % tabs.length].id)
            return true
          }
          if (keyCode === 257) {
            // Enter — 열려 있는 입력칸에 맞춰 적용
            if (st.hasGroup && st.tab === 'manage' && st.manageMode === 'settings' && st.gIsOwner) { doSettings(); return true }
            if (!st.hasGroup) { doCreate(); return true }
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
    }, Text.of('그룹 보이스'))
    return scr
  }

  // ══════════════════════════════════════════════════════════════
  //  키 직접 판정 — KeyMapping 에 기대지 않는다
  // ══════════════════════════════════════════════════════════════
  //   · Chunk_Client_v1(T 키) 과 같은 방법: GLFW 키를 InputEvent$Key 로 받고
  //     ClientEvents.tick 에서 InputConstants.isKeyDown 폴백.
  //   · ` (GLFW 96 = GRAVE_ACCENT) = 그룹 보이스 창 열기
  //   · G 키 입력 모드 토글은 지정 안 함으로 해제했다 (2026-12-26) — G 는 건드리지 않는다.
  //   · 화면(채팅·인벤토리 등)이 열려 있거나 F3 조합일 때는 무시한다.
  //   · ` 를 쓰던 다른 키매핑은 FtbMapKeyFix 처럼 한 번 비워 우리 단축키와 겹치지 않게 한다.
  var GRAVE_GLFW_KEY = 96
  var F3_GLFW_KEY = 292
  var uiPollDown = false
  var gErrLogged = false
  var uiErrLogged = false
  var gFixDone = false
  var gFixErrLogged = false
  var MODE_CYCLE = ['INHERIT', 'VOICE', 'PUSH_TO_TALK']
  var MODE_LABELS = { INHERIT: '상속', VOICE: '음성 감지', PUSH_TO_TALK: '눌러서 말하기' }

  function glfwKeyDown(code) {
    if (!McInputConstants) return false
    try {
      var h = mc.getWindow().getWindow()
      return !!McInputConstants.isKeyDown(h, code)
    } catch (e) { return false }
  }

  // ── 2026-12-25 ` 키 = RRPG · 보스 차원에서는 바닐라 핫바 모드 토글 ────────────
  //   형락님: "RRPG에서 ` 누르면 그룹창 켜지지말고" · "` 누르면 바닐라인벤토리 활성화/비활성화 시키자"
  //   · RRPG 차원(및 kubejs:rrpg_boss)에서는 그룹 보이스를 열지 않고 RpgHud_Client 의
  //     RpgLevel.cli.vanillaHotbarToggle() 을 부른다. 생활 월드는 100% 그대로(그룹창 열기).
  function clientDimIdNow() {
    var out = ''
    try {
      var lv = mc ? mc.level : null
      if (lv) {
        try { out = String(lv.dimension().location()) } catch (e0) { out = '' }
        if (!out || out === 'undefined') {
          try { var d0 = lv.dimension; if (d0 !== undefined && d0 !== null) out = String(d0) } catch (e1) {}
        }
      }
    } catch (e2) {}
    if (out === 'undefined' || out === 'null') out = ''
    return out
  }
  function isRrpgDimNow() {
    var d = clientDimIdNow()
    return !!d && d.indexOf('kubejs:rrpg') >= 0   // kubejs:rrpg · kubejs:rrpg_boss 둘 다
  }
  function hotbarToggleByGrave() {
    try {
      var RL = (typeof global !== 'undefined' && global) ? global.RpgLevel : null
      if (RL && RL.cli && typeof RL.cli.vanillaHotbarToggle === 'function') {
        RL.cli.vanillaHotbarToggle()
        return true
      }
    } catch (eHT) {}
    return false
  }

  // 게임 중 화면(채팅 · 인벤토리 등)이 없고 F3 조합이 아닐 때만 단축키를 받는다
  function canPressByKey() {
    if (!mc || !mc.player) return false
    var scr = null
    try { scr = mc.screen } catch (e0) { scr = null }
    if (scr) return false
    if (glfwKeyDown(F3_GLFW_KEY)) return false
    return true
  }

  function openByUI() {
    try {
      if (currentScreen && mc.screen === currentScreen) return
      requestOpen()
    } catch (eG) {
      if (!uiErrLogged) { uiErrLogged = true; console.error(logTag + '` 키 처리 실패: ' + eG) }
    }
  }

  // 액션바(화면 위 한 줄) — 실패하면 채팅 줄로라도 보여 준다
  function actionBar(text) {
    var s = String(text === undefined || text === null ? '' : text)
    try { mc.player.displayClientMessage(Text.of(s), true); return } catch (e0) {}
    try { chat(s) } catch (e1) {}
  }

  function modeKo(id) {
    var s = String(id || '')
    if (MODE_LABELS[s]) return MODE_LABELS[s]
    return s
  }

  // 그룹 보이스 입력 모드 순환: 상속 → 음성 감지 → 눌러서 말하기 → 상속 (단축키 없음 — 창/디버그에서만 호출)
  function toggleGroupInputMode() {
    if (!mc || !mc.player) return false
    var pv = pvRefreshType(true)
    if (!pv.present) {
      actionBar('[그룹 보이스] 음성 서버에 연결되면 입력 모드를 바꿀 수 있습니다.')
      return false
    }
    var cur = String(pv.type || '')
    var idx = -1
    var i = 0
    for (i = 0; i < MODE_CYCLE.length; i++) if (MODE_CYCLE[i] === cur) idx = i
    var next = MODE_CYCLE[(idx + 1) % MODE_CYCLE.length]
    // 유저가 직접 골랐다 — 1회 자동 상속 설정이 덮어쓰지 않게 하고 서버에도 완료를 알린다
    pvState.initSent = true
    st.voiceType = next
    if (pvApplyType(next)) {
      try { sendAct({ act: ACT.ACT_INIT }) } catch (eA) {}
      actionBar('[그룹 보이스] 입력 모드: ' + modeKo(next))
      return true
    }
    actionBar('[그룹 보이스] 입력 모드를 바꿀 수 없습니다.')
    return false
  }

  // ` 키를 쓰던 다른 키매핑을 비운다 — 한 번만. G 를 쓰는 키매핑은 건드리지 않는다.
  //   FtbMapKeyFix 와 같은 이유로 로드 직후에는 모드 키매핑이 아직 없을 수 있어
  //   'key.jetpack' 이 보이거나 몇 초 지날 때까지 tick 에서 다시 본다. 유저가 나중에 정한 키는 건드리지 않는다.
  var G_FIX_MAX_TRIES = 400
  var gFixTries = 0
  var gFixErrLogged2 = false

  function unknownKeyObj() {
    if (!McInputConstants) return null
    var u = null
    try { u = McInputConstants.UNKNOWN } catch (e1) { u = null }
    if (!u) { try { u = McInputConstants.getKey('key.keyboard.unknown') } catch (e2) { u = null } }
    return u
  }

  function applyGKeyFix() {
    if (gFixDone) return true
    var opts = null
    try { opts = mc.options } catch (e0) { opts = null }
    if (!opts) return false
    var mappings = null
    try { mappings = opts.keyMappings } catch (e2) { mappings = null }
    if (!mappings || mappings.length === 0) return false
    var unknown = unknownKeyObj()
    if (!unknown) return false
    var KeyMapping = null
    try { KeyMapping = Java.loadClass('net.minecraft.client.KeyMapping') } catch (eKM) { KeyMapping = null }
    var changed = false
    var sawMod = false
    for (var i = 0; i < mappings.length; i++) {
      var km = mappings[i]
      if (!km) continue
      var name = ''
      try { name = String(km.getName()) } catch (e4) { continue }
      if (name.indexOf('key.jetpack') === 0) sawMod = true
      // 우리가 직접 보는 키( ` ) — Plasmo Voice 단축키는 마인크래프트 키매핑이 아니다
      var cur = ''
      try { cur = String(km.saveString()) } catch (e5) { cur = '' }
      if (!cur) { try { cur = String(km.getKey().getName()) } catch (e6) { cur = '' } }
      var curBase = cur
      var cut = curBase.indexOf(':')
      if (cut >= 0) curBase = curBase.substring(0, cut)
      if (curBase !== 'key.keyboard.grave.accent') continue
      try {
        km.setKey(unknown)
        changed = true
        console.info(logTag + '` 키와 겹치던 키매핑 해제: ' + name + ' (기존 ' + cur + ')')
      } catch (e7) {}
    }
    if (changed) {
      if (KeyMapping) { try { KeyMapping.resetMapping() } catch (e8) {} }
      try { opts.save() } catch (e9) {}
      console.info(logTag + '` 키 겹침 정리 완료 · options.txt 저장')
    }
    // 모드 키매핑이 아직 안 보이면 잠시 더 기다린다
    if (!sawMod) {
      gFixTries++
      if (gFixTries < G_FIX_MAX_TRIES) return false
    }
    gFixDone = true
    return true
  }

  try { applyGKeyFix() } catch (eFixLoad) {}
  try {
    if (ClientEvents.loggedIn) {
      ClientEvents.loggedIn(event => {
        // 접속할 때 이전 세션에서 남은 열기 요청이 있으면 버린다 — 접속만으로 창이 열리면 안 된다
        pendingOpen = false
        pendingAt = 0
        try { applyGKeyFix() } catch (eFixLogin) {}
      })
    }
  } catch (eLoginReg) {}

  try {
    NativeEvents.onEvent('net.neoforged.neoforge.client.event.InputEvent$Key', event => {
      try {
        var key = 0
        var action = 0
        try { key = Number(event.getKey()) } catch (eK) { key = 0 }
        try { action = Number(event.getAction()) } catch (eA) { action = 0 }
        if (key !== GRAVE_GLFW_KEY) return
        if (action !== 1) return // GLFW_PRESS (0 = release, 2 = repeat)
        if (!canPressByKey()) return
        uiPollDown = true // 같은 누름을 tick 폴백이 또 처리하지 않게
        // 2026-12-25 RRPG · 보스 차원 — 그룹 보이스 창 대신 바닐라 핫바 모드 ON/OFF 토글
        if (isRrpgDimNow()) { hotbarToggleByGrave(); return }
        openByUI()
      } catch (eI) {
        if (!gErrLogged) { gErrLogged = true; console.error(logTag + '키 이벤트 처리 실패: ' + eI) }
      }
    })
  } catch (eRegG) {
    console.error(logTag + 'InputEvent$Key 등록 실패: ' + eRegG)
  }

  // ══════════════════════════════════════════════════════════════
  //  패킷 · 주기
  // ══════════════════════════════════════════════════════════════
  // 화면은 사용자가 직접 열었을 때만 연다.
  //   · pendingOpen = 이 클라이언트가 ` 키 · 메뉴/파티 UI 버튼 · /그룹 명령으로 연 요청이 진행 중
  //   · force = 서버가 그 열기 요청(또는 /그룹 명령)에 대한 응답으로 보낸 상태
  //   그 밖의 vg:state(접속 직후 act_init 응답 · 차원 이동 뒤 동기화 · 주기 푸시 · 스크립트 리로드 뒤 상태)는
  //   상태 값만 조용히 갱신하고 mc.screen 이 null 이어도 화면을 열지 않는다.
  NetworkEvents.dataReceived(S.PACKET_STATE, event => {
    try {
      applyData(event.data)
      var same = currentScreen && mc.screen === currentScreen
      var force = dNum(event.data, 'force', 0) === 1
      var keep = dNum(event.data, 'keepState', 0) === 1
      if (!same && !keep) {
        if (pendingOpen || force) {
          pendingOpen = false
          pendingAt = 0
          openScreen()
        }
      }
    } catch (e) {
      console.error(logTag + 'vg:state 처리 실패: ' + e)
    }
  })

  // 🔔 19번 — 서버가 보낸 그룹 보이스 알림음 키 (초대 도착 · 가입 신청 · 보이스 입장/퇴장 등)
  NetworkEvents.dataReceived('vg:sfx', event => {
    try {
      notifySfx(dStr(event.data, 'key'))
    } catch (e) {}
  })

  var tickN = 0
  ClientEvents.tick(event => {
    tickN++
    if (!gFixDone) {
      try { applyGKeyFix() } catch (eFK) {
        if (!gFixErrLogged2) { gFixErrLogged2 = true; console.error(logTag + '` 키 정리 실패: ' + eFK) }
      }
    }
    // InputEvent$Key 가 안 올 때를 위한 폴백 — ` = UI 열기(RRPG·보스 차원은 바닐라 핫바 토글)
    var uiDown = glfwKeyDown(GRAVE_GLFW_KEY)
    if (uiDown && !uiPollDown) {
      uiPollDown = true
      if (canPressByKey()) {
        if (isRrpgDimNow()) hotbarToggleByGrave()
        else openByUI()
      }
    } else if (!uiDown) {
      uiPollDown = false
    }
    // 그룹 보이스 활성화 상태는 서버에 들어간 뒤에야 잡힌다 — 1초에 한 번 맞춘다
    if (tickN % 20 === 0) {
      try { pvApplyFromState() } catch (ePV) {}
      try { pvRefreshType(false) } catch (ePT) {}
    }
    // 초대 요청은 보냈는데 서버 응답이 3초 넘게 없으면 멈춘 버튼으로 두지 않고 이유를 알려 준다
    if (st.pendingInvite && (Date.now() - st.pendingInviteAt) > 3000) {
      var stuckName = st.pendingInvite
      clearPendingInvite()
      showLocalToast('「' + stuckName + '」 님 초대 요청에 응답이 없습니다. 다시 시도해 주세요.', 'err')
    }
    // 서버 응답이 없어도 ` 키로 요청한 뒤 3초가 지나면 빈 화면으로라도 연다
    //   (그 사이 월드에서 나갔거나 다른 화면을 열었으면 열지 않고 요청만 버린다)
    if (pendingOpen && (Date.now() - pendingAt) > 3000) {
      var canOpenTimeout = !!(mc && mc.player && mc.screen === null)
      pendingOpen = false
      pendingAt = 0
      if (canOpenTimeout) {
        openScreen()
        return
      }
    }
    if (!currentScreen || mc.screen !== currentScreen) return
    if (tickN % 20 !== 0) return
    sendAct({ act: ACT.PING })
  })

  // 다른 스크립트(채팅 우클릭 메뉴 등)가 부를 수 있는 연결 — startup 이 담아 둔 S.cli 그릇만 채운다
  if (!S.cli) S.cli = {}
  var CLI = S.cli
  CLI.requestOpen = function () {
    requestOpen()
    return true
  }
  CLI.isOpen = function () { return !!(currentScreen && mc.screen === currentScreen) }
  CLI.openVoiceSettings = function () { return openVoiceSettings() }
  CLI.state = st
  // QA·미리보기용 — 화면의 입력칸 · 클릭 영역 · 레이아웃
  CLI.debug = {
    boxes: function () {
      return { create: createBox, search: searchBox, name: nameBox }
    },
    pvRefresh: function () {
      pvState.at = 0
      return pvRefreshType(true)
    },
    pvApplyType: function (mode) { return pvApplyType(mode) },
    toggleInputMode: function () { return toggleGroupInputMode() },
    pvState: function () { return pvState },
    clicks: function () { return clickPool.slice() },
    layout: function () { return LAY }
  }

  console.info(logTag + '클라이언트 준비 완료 ( ` 키 UI · 그룹 보이스 v1 )')
})()
