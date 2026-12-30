// kubejs/client_scripts/Menu_Client_v1.js
// 🧭 메뉴 화면 (v1 · 2026-12-20) — 인벤토리 7탭 통일 · 다크 베이지 & 세이지 올리브(#506B3E)
//
// 필요: kubejs/startup_scripts/Menu_Shared_v1.js (탭 · 카드 · 설정 정의 · 채널)
//       kubejs/server_scripts/Menu_Server_v1.js  (/메뉴 · 설정 동기화)
//
// ── 무엇을 하나 ────────────────────────────────────────────────────
//   · 왼쪽 7탭 사이드 독의 마지막 '메뉴' 탭을 누르면(또는 /메뉴) 이 화면이 열린다.
//     탭 순서: 캐릭터 · 능력치 · 생활 · 상점 · 파티 · 도감 · 메뉴
//   · 참고 사진의 2분할 구조 — 왼쪽: 분류별 4열 아이콘 카드 그리드 / 오른쪽: '켜고 끄기' 스위치 목록
//     ① 소통 · 경제 : 우편함(/우편함) · 출석(/출석) · 거래소(/거래소) · 랭킹(/랭킹)
//     ② 이동 · 모험 : 지도(/대륙지도 — RRPG 대륙지도) · 영토 보호(/청크) · 그룹 보이스(그룹 보이스 UI) · 이름변경(/이름변경)
//     ③ 안내 · 기타 : 서버 안내 · 조작 안내 · ESC 메뉴(일시정지 메뉴) · 마이크 설정(Plasmo Voice 음성 설정)
//   · 오른쪽 '켜고 끄기' — 실제로 동작하는 설정만 (startup Menu_Shared.SETTINGS):
//       청소 알림음   : 서버 ItemCleanup 이 카운트다운 소리를 낼지 (menu:pref 로 서버에 전달)
//       청소 배너     : ItemCleanup_Client 가 화면 아래 배너를 그릴지 (MenuCore.cfg)
//       채팅 기본 탭  : Chat_Client 탭 [전체·파티·귀속말·시스템] 중 기본 탭 (전체→파티→시스템 순환)
//       겹친 키 자동 정리 : HotkeyLayout_Client 가 접속 때 단축키를 정리할지
//       JEI 자동 숨김 : JeiToggle_Client 가 월드 입장 때 JEI 를 끌지
//     설정은 게임 폴더 config/.raks-menu-v1.txt 에 저장되고, 바꾸는 즉시 적용된다.
//   · 같은 파일이 '능력치'(RPG 레벨·경험치·스탯 분배 + 전투력 + 능력치) · '도감'(준비 중 안내) · '서버 안내' · '조작 안내' 화면도 그린다.
//     모두 같은 7탭 독을 쓰고, 능력치/도감은 그 탭이 활성으로 보인다.
//
// ── 그리기 규칙 (다른 화면과 같다) ────────────────────────────────
//   · 텍스처: life_parchment(frame·widgets·icons) + voicegroup_parchment/icons + party_parchment/toggle_*
//     없거나 blit 실패하면 그 조각만 fill 로 폴백.
//   · g.fill 은 끝점 좌표 → fillRect 헬퍼만. 8자리 색은 |0. drawString 은 시그니처를 명시한다.
//   · Rhino: var 만 · 화살표 함수/템플릿/구조분해 금지.
(() => {
  'use strict'

  var MC = (typeof global !== 'undefined' && global) ? global.MenuCore : null
  if (!MC) {
    console.error('[메뉴] kubejs/startup_scripts/Menu_Shared_v1.js 가 없습니다. 파일을 넣고 게임을 "재시작"하세요.')
    return
  }
  var logTag = '[메뉴] '

  var McMinecraft = Java.loadClass('net.minecraft.client.Minecraft')
  var mc = McMinecraft.getInstance()
  var McScreen = null
  try { McScreen = Java.loadClass('net.minecraft.client.gui.screens.Screen') } catch (e0) { McScreen = null }
  if (!McScreen) { console.error(logTag + 'Screen 클래스를 읽지 못했습니다.'); return }

  var McSoundEvents = null
  try { McSoundEvents = Java.loadClass('net.minecraft.sounds.SoundEvents') } catch (eS0) { McSoundEvents = null }
  var McSimpleSound = null
  try { McSimpleSound = Java.loadClass('net.minecraft.client.resources.sounds.SimpleSoundInstance') } catch (eS1) { McSimpleSound = null }
  var SysClass = null
  try { SysClass = Java.loadClass('java.lang.System') } catch (eS2) { SysClass = null }

  // ══════════════════════════════════════════════════════════════
  // 1. 색 — 다크 베이지 & 세이지 올리브 (다른 화면과 같은 값)
  // ══════════════════════════════════════════════════════════════
  var C = {
    ink: (0xFF2E2A22 | 0), inkSoft: (0xFF57503F | 0), inkFaint: (0xFF7A7260 | 0),
    inkGold: (0xFF6E5A2C | 0),
    paper: (0xFFC5B9A1 | 0), paperHi: (0xFFD6CCB7 | 0), paperDk: (0xFFB6AA92 | 0),
    card: (0xFFD0C5AF | 0), cardHi: (0xFFD9CFBB | 0),
    line: (0xFF6E6654 | 0), lineSoft: (0x886E6654 | 0), edgeDark: (0xFF4A4232 | 0),
    hiLine: (0x66F7F0E0 | 0), offwhite: (0xFFF4F1EA | 0), cream: (0xFFFFF9EC | 0),
    sage: (0xFF506B3E | 0), sageHi: (0xFF92B27A | 0), sageDk: (0xFF33462A | 0),
    sageDeep: (0xFF3D562F | 0), sageLight: (0xFFCDE6B6 | 0),
    wash: (0x1F506B3E | 0), washHi: (0x2E506B3E | 0),
    red: (0xFFA1453C | 0),
    shadow: (0x66000000 | 0), shade: (0x22000000 | 0),
    white: (0xFFFFFFFF | 0)
  }

  // 직업 초기화권 재선택 창 전용 톤 — 밝은 베이지/회색 인벤 맞춤 톤(#A99B84 · #453D33)
  var JC = {
    bg: (0xFFA99B84 | 0), bgHi: (0xFFB6AA94 | 0), card: (0xFFB3A690 | 0), cardHi: (0xFFC4B8A3 | 0), paper: (0xFFD3C8B4 | 0),
    ink: (0xFF453D33 | 0), inkSoft: (0xFF5C5245 | 0), inkFaint: (0xFF776C5C | 0),
    line: (0xFF6A6151 | 0), lineSoft: (0x886A6151 | 0), edge: (0xFF3A332A | 0),
    sage: (0xFF506B3E | 0), sageHi: (0xFF92B27A | 0), sageDeep: (0xFF3D562F | 0), sageDk: (0xFF33462A | 0),
    cream: (0xFFFFF9EC | 0), red: (0xFFA1453C | 0), gold: (0xFF8A6A22 | 0), white: (0xFFF4F1EA | 0)
  }

  // ══════════════════════════════════════════════════════════════
  // 2. 텍스처
  // ══════════════════════════════════════════════════════════════
  var TEX = {
    icons: 'kubejs:textures/gui/life_parchment/icons.png',
    widgets: 'kubejs:textures/gui/life_parchment/widgets.png',
    frame: 'kubejs:textures/gui/life_parchment/frame.png',
    voiceIcons: 'kubejs:textures/gui/voicegroup_parchment/icons.png',
    toggleOn: 'kubejs:textures/gui/party_parchment/toggle_on.png',
    toggleOnHover: 'kubejs:textures/gui/party_parchment/toggle_on_hover.png',
    toggleOff: 'kubejs:textures/gui/party_parchment/toggle_off.png',
    toggleOffHover: 'kubejs:textures/gui/party_parchment/toggle_off_hover.png'
  }
  var TEX_SIZE = {
    icons: [384, 240], widgets: [256, 128], frame: [256, 256], voiceIcons: [384, 144],
    toggleOn: [52, 26], toggleOnHover: [52, 26], toggleOff: [52, 26], toggleOffHover: [52, 26]
  }
  var TEX_SCALE = {
    icons: 1, widgets: 1, frame: 1, voiceIcons: 1,
    toggleOn: 2, toggleOnHover: 2, toggleOff: 2, toggleOffHover: 2
  }
  // 능력치 탭 전용 미니 아이콘 (48x48 RGBA · stat_icons_art/build.py) — 다크 베이지 & 올리브 메달리온
  //   2026-12-24 형락님: "능력치창 안에 아이콘들도 이쁘게 바꾸고" — 기존 48px 아틀라스 아이콘 대신 전용 세트
  var STAT_ICON_TEX = [
    ['str', 'str'], ['vit', 'vit'], ['agi', 'agi'], ['luk', 'luk'],
    ['atk', 'atk'], ['aspd', 'aspd'], ['def', 'def'], ['hp', 'hp'],
    ['move', 'move'], ['mana', 'mana'], ['ability', 'ability'], ['power', 'power'],
    ['crit', 'crit'], ['critdmg', 'critdmg'], ['cdr', 'cdr']
  ]
  for (var _statIx = 0; _statIx < STAT_ICON_TEX.length; _statIx++) {
    var _statKey = 'sc_' + STAT_ICON_TEX[_statIx][0]
    TEX[_statKey] = 'kubejs:textures/gui/stat_icons/' + STAT_ICON_TEX[_statIx][1] + '.png'
    TEX_SIZE[_statKey] = [48, 48]
    TEX_SCALE[_statKey] = 1
  }
  // 능력치 창 고퀄 버튼 텍스처 (stat_icons_art/build_buttons.py) — +/- 정사각 버튼 · 되돌리기/적용 9조각 판
  var STAT_BTN_TEX = [
    ['sb_plus_n', 'plus_normal'], ['sb_plus_h', 'plus_hover'], ['sb_plus_d', 'plus_disabled'],
    ['sb_minus_n', 'minus_normal'], ['sb_minus_h', 'minus_hover'], ['sb_minus_d', 'minus_disabled'],
    ['sb_btn_n', 'btn_normal'], ['sb_btn_h', 'btn_hover'], ['sb_btn_p', 'btn_primary'],
    ['sb_btn_ph', 'btn_primary_hover'], ['sb_btn_d', 'btn_disabled']
  ]
  for (var _btnIx = 0; _btnIx < STAT_BTN_TEX.length; _btnIx++) {
    var _btnKey = STAT_BTN_TEX[_btnIx][0]
    TEX[_btnKey] = 'kubejs:textures/gui/stat_buttons/' + STAT_BTN_TEX[_btnIx][1] + '.png'
    TEX_SIZE[_btnKey] = [48, 48]
    TEX_SCALE[_btnKey] = 1
  }
  // frame.png 9조각 — [x, y, 모서리 c, 변 e] (Life_Client 와 같은 값)
  var N9 = {
    win: [0, 0, 12, 16],
    card: [44, 0, 8, 8],
    cardHi: [72, 0, 8, 8],
    well: [100, 0, 4, 6],
    wellHot: [118, 0, 4, 6],
    chip: [136, 0, 5, 6],
    shadow: [156, 0, 14, 8]
  }
  // widgets.png — 탭 판 · 닫기 단추 [x, y, w, h] / 9조각 [x, y, c, e]
  var WG = {
    tab_off: [0, 52, 6, 8], tab_on: [44, 52, 6, 8], tab_hover: [88, 52, 6, 8],
    close0: [60, 80, 14, 14], close1: [76, 80, 14, 14]
  }
  // life_parchment/icons.png — 48x48 셀 · 8열 x 5행
  var ICON_CELL = 48
  var IC = {
    helmet: [0, 0, 48, 48], sprout: [48, 0, 48, 48], coinbag: [96, 0, 48, 48],
    map: [144, 0, 48, 48], party: [192, 0, 48, 48], crest: [240, 0, 48, 48],
    gear: [288, 0, 48, 48], coin: [336, 0, 48, 48],
    necklace: [0, 48, 48, 48], ring: [48, 48, 48, 48], belt: [96, 48, 48, 48],
    charm: [144, 48, 48, 48], back: [192, 48, 48, 48], head: [240, 48, 48, 48],
    hands: [288, 48, 48, 48], feet: [336, 48, 48, 48],
    trinket: [0, 96, 48, 48], arrow: [48, 96, 48, 48], lock: [96, 96, 48, 48],
    check: [144, 96, 48, 48], book: [192, 96, 48, 48], calendar: [240, 96, 48, 48],
    crown: [288, 96, 48, 48], scales: [336, 96, 48, 48],
    mail: [0, 144, 48, 48], leggings: [48, 144, 48, 48], shield: [96, 144, 48, 48],
    sort_name: [144, 144, 48, 48], sort_count: [192, 144, 48, 48],
    sort_type: [240, 144, 48, 48], sort_merge: [288, 144, 48, 48], craft_arrow: [336, 144, 48, 48],
    knight: [0, 192, 48, 48],
    armor_helmet: [48, 192, 48, 48], armor_chest: [96, 192, 48, 48],
    armor_leggings: [144, 192, 48, 48], armor_boots: [192, 192, 48, 48],
    armor_shield: [240, 192, 48, 48],
    skill: [288, 192, 48, 48]
  }
  // voicegroup_parchment/icons.png — 48x48 · 8열 x 3행 (3행: mic …)
  var VOICE_IC = {
    mic: [0, 96, 48, 48], micOff: [48, 96, 48, 48], speaker: [96, 96, 48, 48],
    speakerOff: [144, 96, 48, 48], globe: [192, 96, 48, 48], gear: [240, 96, 48, 48],
    wave: [288, 96, 48, 48], inbox: [336, 96, 48, 48]
  }

  var TX = { tried: false, map: {}, n: 0, fail: 0 }

  function txRl(path) {
    try {
      var RL = Java.loadClass('net.minecraft.resources.ResourceLocation')
      try { if (typeof RL.fromNamespaceAndPath === 'function') return RL.fromNamespaceAndPath('kubejs', path) } catch (e0) {}
      try { return RL.parse('kubejs:' + path) } catch (e1) {}
      return null
    } catch (e2) { return null }
  }

  function txInit() {
    if (TX.tried) return
    TX.tried = true
    try {
      var rm = null
      try { rm = mc.getResourceManager() } catch (eRm) { rm = null }
      if (!rm) { TX.tried = false; return }
      for (var k in TEX) {
        try {
          var p = String(TEX[k])
          if (p.indexOf('kubejs:') === 0) p = p.substring(7)
          var rl = txRl(p)
          if (!rl) continue
          var res = rm.getResource(rl)
          var ok = false
          try { ok = !!(res && res.isPresent()) } catch (eP) { ok = false }
          if (ok) TX.map[k] = rl
        } catch (eOne) {}
      }
    } catch (eAll) { TX.tried = false }
  }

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

  function txSprite(g, key, x, y, w, h) {
    var sz = TEX_SIZE[key]
    if (!sz) return false
    var sc = TEX_SCALE[key] || 1
    return txBlit(g, key, x, y, w, h, 0, 0, sz[0] / sc, sz[1] / sc)
  }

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

  // widgets.png 고정 스프라이트 — reg [x, y, w, h] (닫기 단추 등 · 1:1)
  function txWidgetSprite(g, reg, x, y) {
    if (!reg) return false
    return txBlit(g, 'widgets', x, y, reg[2], reg[3], reg[0], reg[1], reg[2], reg[3])
  }

  function txIcon(g, name, x, y, size) {
    var reg = IC[name]
    if (!reg) return false
    var s = size || 16
    return txBlit(g, 'icons', x, y, s, s, reg[0], reg[1], ICON_CELL, ICON_CELL)
  }

  function txVoiceIcon(g, name, x, y, size) {
    var reg = VOICE_IC[name]
    if (!reg) return false
    var s = size || 16
    return txBlit(g, 'voiceIcons', x, y, s, s, reg[0], reg[1], 48, 48)
  }

  // 능력치 탭 전용 아이콘 (stat_icons/<name>.png · 48px 원본을 size 로 축소 blit)
  //   텍스처가 없거나 blit 이 실패하면 그 자리에 작은 올리브 메달리온을 대신 그린다.
  function txStatIcon(g, name, x, y, size) {
    var s = size || 16
    if (txBlit(g, 'sc_' + name, x, y, s, s, 0, 0, 48, 48)) return true
    var r = Math.max(2, Math.round(s / 3))
    roundRect(g, x, y, s, s, r, C.sage, C.sageDk)
    fillRect(g, x + Math.round(s * 0.3), y + Math.round(s * 0.3), Math.max(2, Math.round(s * 0.4)), Math.max(2, Math.round(s * 0.4)), C.sageHi)
    return false
  }

  // ══════════════════════════════════════════════════════════════
  // 3. 그리기 기본
  // ══════════════════════════════════════════════════════════════
  function fillRect(g, x, y, w, h, col) {
    if (w <= 0 || h <= 0) return
    try { g.fill(Math.round(x), Math.round(y), Math.round(x + w), Math.round(y + h), (col | 0)) } catch (e) {}
  }

  function boxBorder(g, x, y, w, h, col) {
    if (w <= 0 || h <= 0) return
    fillRect(g, x, y, w, 1, col)
    fillRect(g, x, y + h - 1, w, 1, col)
    fillRect(g, x, y, 1, h, col)
    fillRect(g, x + w - 1, y, 1, h, col)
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

  var GRAD_OK = true
  function vgrad(g, x, y, w, h, top, bot) {
    if (w <= 0 || h <= 0) return
    if (GRAD_OK) {
      try {
        g.fillGradient(Math.round(x), Math.round(y), Math.round(x + w), Math.round(y + h), top | 0, bot | 0)
        return
      } catch (e) { GRAD_OK = false }
    }
    fillRect(g, x, y, w, h, top)
  }

  function dashedLine(g, x, y, w, col) {
    for (var i = 0; i < w; i += 4) fillRect(g, x + i, y, Math.min(2, w - i), 1, col)
  }

  function hit(mx, my, x, y, w, h) {
    return mx >= x && mx < x + w && my >= y && my < y + h
  }

  function nowMs() {
    try { var n = Date.now(); if (n) return Number(n) } catch (e) {}
    try { if (SysClass) return Number(SysClass.currentTimeMillis()) } catch (e2) {}
    return 0
  }

  // ── 글자 — 6인자 명시 시그니처 + 폴백 ──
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

  function drawTextScaled(g, font, text, x, y, scale, color, shadow) {
    var s = String(text === undefined || text === null ? '' : text)
    if (!s) return
    var sc = Number(scale) || 1
    if (sc <= 0.01) return
    if (Math.abs(sc - 1) < 0.01) { drawStr(g, font, s, x, y, color, shadow); return }
    try {
      g.pose().pushPose()
      g.pose().translate(Math.round(x), Math.round(y), 0)
      g.pose().scale(sc, sc, 1)
      drawStr(g, font, s, 0, 0, color, shadow)
      g.pose().popPose()
    } catch (e) {
      try { g.pose().popPose() } catch (e2) {}
      drawStr(g, font, s, x, y, color, shadow)
    }
  }

  function drawCenterScaled(g, font, text, cx, y, scale, color, shadow) {
    var s = String(text === undefined || text === null ? '' : text)
    var sc = Number(scale) || 1
    var w = strW(font, s) * sc
    drawTextScaled(g, font, s, Math.round(cx - w / 2), y, sc, color, shadow)
  }

  function drawCenterStr(g, font, text, cx, y, color, shadow) {
    var s = String(text === undefined || text === null ? '' : text)
    drawStr(g, font, s, Math.round(cx - strW(font, s) / 2), y, color, shadow)
  }

  function drawRightStr(g, font, text, right, y, color, shadow) {
    var s = String(text === undefined || text === null ? '' : text)
    drawStr(g, font, s, Math.round(right - strW(font, s)), y, color, shadow)
  }

  function fit(font, text, maxW) {
    var s = String(text === undefined || text === null ? '' : text)
    if (strW(font, s) <= maxW) return s
    var out = s
    while (out.length > 1 && strW(font, out + '…') > maxW) out = out.substring(0, out.length - 1)
    return out + '…'
  }

  // 글자 단위 줄바꿈 — 한글은 글자 폭이 넓어 charAt 폭을 그대로 잰다
  function wrapText(font, text, maxW) {
    var s = String(text === undefined || text === null ? '' : text)
    var lines = []
    if (!s) return lines
    var cur = ''
    var curW = 0
    for (var i = 0; i < s.length; i++) {
      var ch = s.charAt(i)
      if (ch === '\n') { lines.push(cur); cur = ''; curW = 0; continue }
      var cw = strW(font, ch)
      if (curW + cw > maxW && cur.length > 0) {
        lines.push(cur)
        cur = ''
        curW = 0
      }
      cur += ch
      curW += cw
    }
    if (cur.length > 0) lines.push(cur)
    return lines
  }

  // ══════════════════════════════════════════════════════════════
  // 4. 효과음
  // ══════════════════════════════════════════════════════════════
  function soundField(name) {
    if (!McSoundEvents) return null
    try {
      var v = McSoundEvents[name]
      if (v === undefined || v === null) return null
      try { if (typeof v.value === 'function') return v.value() } catch (e1) {}
      try { var inner = v.value; if (inner !== undefined && inner !== null) return inner } catch (e2) {}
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
    } catch (eAll) { return false }
  }

  var SFX = {
    click: [['UI_BUTTON_CLICK', 1.0, 0.33]],
    tab: [['UI_BUTTON_CLICK', 1.24, 0.28]],
    toggleOn: [['UI_BUTTON_CLICK', 1.1, 0.3], ['NOTE_BLOCK_PLING', 1.6, 0.12]],
    toggleOff: [['UI_BUTTON_CLICK', 0.9, 0.28]],
    open: [['UI_TOAST_IN', 1.02, 0.3]]
  }
  function playSfxSet(key) {
    var set = SFX[key]
    if (!set) return
    for (var i = 0; i < set.length; i++) playSfx(set[i][0], set[i][1], set[i][2])
  }

  // ══════════════════════════════════════════════════════════════
  // 5. 설정 파일 (config/.raks-menu-v1.txt) · 서버 동기화
  // ══════════════════════════════════════════════════════════════
  var FileCls = null
  try { FileCls = Java.loadClass('java.io.File') } catch (eF0) { FileCls = null }
  var FilesCls = null
  try { FilesCls = Java.loadClass('java.nio.file.Files') } catch (eF1) { FilesCls = null }
  var PathsCls = null
  try { PathsCls = Java.loadClass('java.nio.file.Paths') } catch (eF2) { PathsCls = null }
  var CharsetsCls = null
  try { CharsetsCls = Java.loadClass('java.nio.charset.StandardCharsets') } catch (eF3) { CharsetsCls = null }

  function cfgPath() {
    if (!FileCls) return ''
    var base = null
    try { base = mc.gameDirectory } catch (e0) { base = null }
    if (!base) return ''
    try {
      var dir = new FileCls(base, MC.CFG_DIR)
      var f = new FileCls(dir, MC.CFG_FILE)
      return String(f.getPath())
    } catch (e1) {}
    return ''
  }

  function loadCfg() {
    MC.cfgReset()
    if (!FilesCls || !PathsCls) return false
    var path = cfgPath()
    if (!path) return false
    try {
      var p = PathsCls.get(path)
      if (!FilesCls.exists(p)) return false
      var text = ''
      try { text = String(FilesCls.readString(p)) } catch (e1) { text = '' }
      if (!text) return false
      var lines = text.split('\n')
      for (var i = 0; i < lines.length; i++) {
        var line = String(lines[i]).trim()
        if (!line || line.charAt(0) === '#') continue
        var eq = line.indexOf('=')
        if (eq <= 0) continue
        var k = String(line.substring(0, eq)).trim()
        var v = String(line.substring(eq + 1)).trim()
        var def = MC.settingById(k)
        if (!def) continue
        var n = Math.floor(Number(v))
        if (isNaN(n)) continue
        if (def.kind === 'toggle') MC.cfg[k] = n ? 1 : 0
        else if (def.kind === 'cycle' && n >= 0 && n < def.values.length) MC.cfg[k] = n
      }
      return true
    } catch (e2) {}
    return false
  }

  function saveCfg() {
    if (!FilesCls || !PathsCls) return false
    var path = cfgPath()
    if (!path) return false
    var lines = ['# Raks Create Server — 메뉴 설정 v1', '# 게임 안 메뉴 화면에서 바꿀 수 있습니다.']
    for (var i = 0; i < MC.SETTINGS.length; i++) {
      var s = MC.SETTINGS[i]
      lines.push(s.id + '=' + MC.cfgInt(s.id))
    }
    var text = lines.join('\n') + '\n'
    try {
      var p = PathsCls.get(path)
      try { FilesCls.writeString(p, text); return true } catch (e1) {}
      try { if (CharsetsCls) { FilesCls.writeString(p, text, CharsetsCls.UTF_8); return true } } catch (e2) {}
    } catch (e3) {}
    return false
  }

  function sendPref(key, on) {
    try {
      var pl = mc ? mc.player : null
      if (pl && typeof pl.sendData === 'function') {
        pl.sendData('menu:pref', { key: String(key), value: on ? '1' : '0' })
        return true
      }
    } catch (e) {}
    return false
  }

  // 설정 하나를 실제 스크립트에 적용
  function applySetting(id) {
    var v = MC.cfgInt(id)
    if (id === 'cleanupSound') { sendPref('cleanupSound', v !== 0); return }
    if (id === 'chatTab') {
      try {
        if (MC.cli && typeof MC.cli.chatSetTab === 'function') {
          MC.cli.chatSetTab(MC.CHAT_TAB_IDS[v] || 0)
        }
      } catch (e) {}
      return
    }
    // cleanupBanner · hotkeyFix · jeiAutoHide 는 각 스크립트가 MenuCore.cfgInt(...) 를 그때그때 읽는다
  }

  function toggleSetting(id) {
    var def = MC.settingById(id)
    if (!def) return false
    if (def.kind === 'toggle') {
      MC.cfg[id] = MC.cfgInt(id) ? 0 : 1
    } else if (def.kind === 'cycle') {
      var n = MC.cfgInt(id) + 1
      if (n >= def.values.length) n = 0
      MC.cfg[id] = n
    }
    saveCfg()
    applySetting(id)
    if (def.kind === 'toggle') playSfxSet(MC.cfgInt(id) ? 'toggleOn' : 'toggleOff')
    else playSfxSet('click')
    return true
  }

  // 설정 파일을 읽고 '읽음' 표시 — 게임 폴더(mc.gameDirectory)가 준비되기 전이면 다음 틱에 다시 시도한다
  function initCfg() {
    var p = cfgPath()
    if (!FilesCls || !PathsCls || !p) return false
    loadCfg()
    try { MC.cli.cfgLoaded = true } catch (eLoaded) {}
    return true
  }
  initCfg()
  try {
    ClientEvents.tick(function (event) {
      try { if (!MC.cli.cfgLoaded) initCfg() } catch (e) {}
    })
  } catch (eCfgTick) {}

  // ══════════════════════════════════════════════════════════════
  // 6. 화면 배치 — 설계 좌표 608x316 = [왼쪽 7탭 독 48] + [창 560x316]
  // ══════════════════════════════════════════════════════════════
  var W = 608
  var HT = 316
  var WX = 48
  var WW = 560
  var WH = 316

  var TAB_W = 48
  var TAB_H = 28
  var TAB_GAP = 2
  var TAB_STEP = TAB_H + TAB_GAP
  // 2026-12-29 — 사이드 독 탭을 차원별로 통일 (생활 7탭 · 모험/보스 7탭). 예전 MC.TABS 고정 → global.MenuCore.tabsForDim(dimIdNow())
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
  var TAB_ROWS = SIDE_BASE_TABS.length
  var TAB_STRIP_H = (TAB_ROWS - 1) * TAB_STEP + TAB_H   // 7탭 → 6*30 + 28 = 208
  // 2026-12-20 형락님: 위 6탭은 창 맨 위에서 시작 · '메뉴' 탭 1개만 창 맨 아래 고정
  var DOCK_TOP = 14
  var DOCK_BOTTOM = 14
  var DOCK_Y = DOCK_TOP                                  // 14 — 첫 탭(캐릭터) 위 여백
  var DOCK_MENU_Y = HT - DOCK_BOTTOM - TAB_H             // 316 → 274 (메뉴 탭 위끝 · 아래 여백 14)

  // 메뉴 왼쪽 카드 그리드
  var GRID_X = 60
  var GRID_W = 330
  var CARD_W = 78
  var CARD_H = 62
  var CARD_GAP = 6
  var CAT_TITLE_Y = [42, 124, 206]
  var CARD_TOP_Y = [54, 136, 218]
  // 오른쪽 '켜고 끄기' 패널
  var PANEL_X = 398
  var PANEL_Y = 42
  var PANEL_W = 196
  var PANEL_H = 262
  var ROWS_Y = 72
  var ROW_H = 42

  var LAY = { k: 1, ox: 0, oy: 0 }

  function layout(sw, sh) {
    var k = 1
    var availW = sw - 12
    var availH = sh - 8
    if (W > availW || HT > availH) {
      k = Math.min(availW / W, availH / HT)
      if (k < 0.45) k = 0.45
    }
    LAY.k = k
    LAY.ox = Math.round((sw - W * k) / 2)
    LAY.oy = Math.round((sh - HT * k) / 2)
    return LAY
  }

  function dockRectY(i, tabCount) {
    var n = (tabCount && tabCount > 0) ? tabCount : sideTabsNow().length
    if (i === n - 1) return DOCK_MENU_Y
    return DOCK_Y + i * TAB_STEP
  }

  function dockRect(i, tabCount) {
    return { x: 0, y: dockRectY(i, tabCount), w: TAB_W, h: TAB_H }
  }

  // ══════════════════════════════════════════════════════════════
  // 7. 공용 그리기 — 창 · 독 · 머리띠
  // ══════════════════════════════════════════════════════════════
  function drawWindow(g) {
    try { txNine(g, 'frame', 'shadow', WX - 6, -5, WW + 12, WH + 14) } catch (e0) {}
    if (!txNine(g, 'frame', 'win', WX, 0, WW, WH)) {
      vgrad(g, WX, 0, WW, WH, C.paperHi, C.paperDk)
      boxBorder(g, WX, 0, WW, WH, C.edgeDark)
      boxBorder(g, WX + 4, 4, WW - 8, WH - 8, C.line)
    }
    fillRect(g, WX + 12, 3, WW - 24, 1, (0x33FFF7E8 | 0))
  }

  function drawSideTab(g, font, x, y, tab, sel, hov) {
    var ox = sel ? -4 : 0
    var ow = sel ? TAB_W + 4 : TAB_W
    var bx = x + ox
    var reg = sel ? WG.tab_on : (hov ? WG.tab_hover : WG.tab_off)
    if (!txNineReg(g, 'widgets', reg, bx, y, ow, TAB_H)) {
      roundRect(g, bx, y, ow, TAB_H, 4, sel ? C.sage : (hov ? C.paperHi : C.paper), sel ? C.sageDk : C.line)
    }
    var isz = 16
    var iconX = bx + Math.round((ow - isz) / 2)
    if (!txIcon(g, tab.glyph, iconX, y + 1, isz)) {
      fillRect(g, iconX + 3, y + 4, 10, 10, sel ? C.sageHi : C.sageDeep)
    }
    var label = fit(font, tab.label, ow - 4)
    drawCenterScaled(g, font, label, bx + Math.round(ow / 2), y + TAB_H - 10, 1,
      sel ? C.offwhite : (hov ? C.ink : C.inkSoft), false)
  }

  function drawDock(g, font, activeId, mx, my, pushClick) {
    var i
    var hovIdx = -1
    var rects = []
    var tabs = sideTabsNow()
    var n = tabs.length
    for (i = 0; i < n; i++) {
      var r = dockRect(i, n)
      rects.push(r)
      var sel = (tabs[i].id === activeId)
      var hov = !sel && hit(mx, my, r.x, r.y, r.w, r.h)
      if (hov) { hovIdx = i; continue }
      drawSideTab(g, font, r.x, r.y, tabs[i], sel, false)
    }
    if (hovIdx >= 0) {
      drawSideTab(g, font, rects[hovIdx].x, rects[hovIdx].y, tabs[hovIdx], false, true)
    }
    if (pushClick) {
      for (i = 0; i < n; i++) {
        if (tabs[i].id === activeId) continue
        var ar = rects[i]
        pushClick(ar.x, ar.y, ar.w, ar.h, 'tab:' + tabs[i].id)
      }
    }
  }

  var HEAD_ICON = { menu: 'gear', stats: 'crest', skill: 'skill', codex: 'book', rules: 'book', keys: 'check', jobreset: 'crest', advance: 'crest' }
  var HEAD_TITLE = { menu: '메뉴', stats: '내 정보', skill: '스킬', codex: '도감', rules: '서버 안내', keys: '조작 안내', jobreset: '직업 선택', advance: '전직' }
  var HEAD_SUB = {
    menu: '· 서버 메뉴와 설정',
    stats: '· RPG 레벨 · 스탯 · 전투력 (RRPG 전용)',
    skill: '· 직업 스킬 · 슬롯 · 단축키',
    codex: '· 수집 도감',
    rules: '· 이 서버의 규칙',
    keys: '· 단축키와 명령어',
    jobreset: '· 직업 초기화권으로 다시 선택',
    advance: '· Lv.20 + 1번째 보스 처치 후 전직 8종 해금'
  }

  function drawHeader(g, font, kind, mx, my, pushClick) {
    var icon = HEAD_ICON[kind] || 'gear'
    var title = HEAD_TITLE[kind] || '메뉴'
    var sub = HEAD_SUB[kind] || ''
    if (kind === 'stats') {
      // 능력치 화면 머리 아이콘 — 새 stat_icons 세트의 '능력치' 메달리온
      if (!txStatIcon(g, 'ability', WX + 10, 8, 20)) {
        if (!txIcon(g, icon, WX + 12, 10, 18)) fillRect(g, WX + 15, 13, 12, 12, C.sage)
      }
    } else if (!txIcon(g, icon, WX + 12, 10, 18)) fillRect(g, WX + 15, 13, 12, 12, C.sage)
    drawTextScaled(g, font, title, WX + 36, 8, 1.8, C.ink, false)
    var tw = strW(font, title) * 1.8
    if (kind === 'stats') {
      // 2026-12-30 「내 정보」 — 머리띠 오른쪽에 하위 탭 3개 (능력치 · 상세 정보 · 스탯 분배)
      drawStatsSubTabs(g, font, Math.round(WX + 36 + tw + 14), 9, mx, my, pushClick)
    } else {
      drawStr(g, font, sub, Math.round(WX + 36 + tw + 8), 16, C.inkSoft, false)
    }

    // 닫기 (오른쪽 위)
    var cx = WX + WW - 26
    var cy = 10
    var cs = 14
    var chov = hit(mx, my, cx, cy, cs, cs)
    if (!txWidgetSprite(g, chov ? WG.close1 : WG.close0, cx, cy)) {
      roundRect(g, cx, cy, cs, cs, 3, chov ? C.red : C.paperDk, C.line)
      drawCenterStr(g, font, '✕', cx + cs / 2, cy + 3, chov ? C.offwhite : C.ink, false)
    }
    if (pushClick) pushClick(cx, cy, cs, cs, 'close')

    // 안내 화면 — 메뉴로 돌아가기
    if (kind === 'rules' || kind === 'keys') {
      var bw = 70
      var bh = 14
      var bx = cx - 8 - bw
      var by = 10
      var bhov = hit(mx, my, bx, by, bw, bh)
      if (!txNine(g, 'frame', 'chip', bx, by, bw, bh)) {
        roundRect(g, bx, by, bw, bh, 3, bhov ? C.paperHi : C.card, C.line)
      }
      drawCenterStr(g, font, '← 메뉴로', bx + bw / 2, by + 3, bhov ? C.ink : C.inkSoft, false)
      if (pushClick) pushClick(bx, by, bw, bh, 'back')
    }

    fillRect(g, WX + 12, 36, WW - 24, 1, (0xAA6E6654 | 0))
    fillRect(g, WX + 12, 37, WW - 24, 1, (0x33FFF7E8 | 0))
  }

  // ══════════════════════════════════════════════════════════════
  // 8. 메뉴 화면 — 왼쪽 카드 그리드 · 오른쪽 켜고 끄기
  // ══════════════════════════════════════════════════════════════
  function drawSectionTitle(g, font, x, y, text, w) {
    fillRect(g, x, y + 1, 3, 8, C.sage)
    fillRect(g, x + 1, y + 2, 1, 6, C.sageHi)
    drawStr(g, font, text, x + 9, y, C.sageDeep, false)
    var lx = x + 9 + strW(font, text) + 8
    if (lx < x + w) fillRect(g, lx, y + 4, x + w - lx, 1, (0x556E6654 | 0))
  }

  function drawCard(g, font, x, y, item, hov, cw) {
    // cw: 한 줄에 카드가 5장 이상일 때만 줄인 카드 폭 (기본 CARD_W=78 · 기존 4장 줄은 그대로)
    var cardW = (cw && cw > 0) ? cw : CARD_W
    if (hov) fillRect(g, x + 1, y + 3, cardW, CARD_H, C.shade)
    if (!txNine(g, 'frame', hov ? 'cardHi' : 'card', x, y, cardW, CARD_H)) {
      vgrad(g, x, y, cardW, CARD_H, hov ? C.paperHi : C.paper, C.paperDk)
      boxBorder(g, x, y, cardW, CARD_H, C.line)
    }
    if (hov) {
      fillRect(g, x + 2, y + 2, cardW - 4, CARD_H - 4, C.wash)
      boxBorder(g, x, y, cardW, CARD_H, C.sage)
      boxBorder(g, x + 1, y + 1, cardW - 2, CARD_H - 2, C.sageHi)
      fillRect(g, x + 6, y + 2, cardW - 12, 1, (0x88FFF7E8 | 0))
    }
    var isz = 32
    var ix = x + Math.round((cardW - isz) / 2)
    var iy = y + 7
    var ok = false
    if (item.atlas === 'voice') ok = txVoiceIcon(g, item.icon, ix, iy, isz)
    else ok = txIcon(g, item.icon, ix, iy, isz)
    if (!ok) {
      roundRect(g, ix + 6, iy + 6, isz - 12, isz - 12, 3, C.sage, C.sageDk)
    }
    var label = fit(font, item.label, cardW - 8)
    drawCenterStr(g, font, label, x + Math.round(cardW / 2), y + CARD_H - 16,
      hov ? C.ink : C.inkSoft, false)
  }

  function drawToggle(g, x, y, on, hov) {
    var key = on ? (hov ? 'toggleOnHover' : 'toggleOn') : (hov ? 'toggleOffHover' : 'toggleOff')
    if (!txSprite(g, key, x, y, 26, 13)) {
      roundRect(g, x, y, 26, 13, 6, on ? C.sage : C.paperDk, C.line)
      var ks = 9
      fillRect(g, on ? x + 26 - ks - 2 : x + 2, y + 2, ks, ks, C.offwhite)
    }
    return true
  }

  function drawSettingRow(g, font, def, idx, mx, my, pushClick) {
    var rowX = PANEL_X + 6
    var rowW = PANEL_W - 12
    var ry = ROWS_Y + idx * ROW_H
    var rowH = ROW_H - 2
    var hov = hit(mx, my, rowX, ry, rowW, rowH)
    if (hov) {
      fillRect(g, rowX, ry, rowW, rowH, C.wash)
      fillRect(g, rowX, ry, 2, rowH, C.sage)
    }
    var val = MC.cfgInt(def.id)
    var ty = ry + Math.round((rowH - 9) / 2)
    if (def.kind === 'toggle') {
      var on = val !== 0
      drawToggle(g, rowX + 8, ry + Math.round((rowH - 13) / 2), on, hov)
      drawStr(g, font, def.label, rowX + 42, ty, C.ink, false)
      drawRightStr(g, font, on ? '켬' : '끔', rowX + rowW - 8, ty, on ? C.sage : C.inkFaint, false)
    } else {
      drawStr(g, font, def.label, rowX + 10, ty, C.ink, false)
      var txt = ''
      try { txt = String(def.values[val]) } catch (eT) { txt = '' }
      var cw = Math.max(36, strW(font, txt) + 14)
      var cx = rowX + rowW - 8 - cw
      if (!txNine(g, 'frame', hov ? 'wellHot' : 'well', cx, ty - 3, cw, 15)) {
        roundRect(g, cx, ty - 3, cw, 15, 3, hov ? C.paperHi : C.paper, C.line)
      }
      drawCenterStr(g, font, txt, cx + cw / 2, ty, C.sageDeep, false)
    }
    if (idx < MC.SETTINGS.length - 1) dashedLine(g, rowX + 8, ry + ROW_H - 4, rowW - 16, (0x556E6654 | 0))
    pushClick(rowX, ry, rowW, rowH, 'set:' + def.id)
  }

  function drawSettingsPanel(g, font, mx, my, pushClick) {
    if (!txNine(g, 'frame', 'card', PANEL_X, PANEL_Y, PANEL_W, PANEL_H)) {
      roundRect(g, PANEL_X, PANEL_Y, PANEL_W, PANEL_H, 5, C.card, C.line)
    }
    // 머리 — 작은 올리브 표식 + '켜고 끄기'
    fillRect(g, PANEL_X + 10, PANEL_Y + 12, 3, 9, C.sage)
    fillRect(g, PANEL_X + 11, PANEL_Y + 13, 1, 7, C.sageHi)
    drawStr(g, font, '켜고 끄기', PANEL_X + 18, PANEL_Y + 12, C.ink, false)
    fillRect(g, PANEL_X + 10, PANEL_Y + 26, PANEL_W - 20, 1, C.lineSoft)
    for (var i = 0; i < MC.SETTINGS.length; i++) {
      drawSettingRow(g, font, MC.SETTINGS[i], i, mx, my, pushClick)
    }
    drawCenterStr(g, font, '누르면 바로 적용 · 이 PC에 저장', PANEL_X + PANEL_W / 2, PANEL_Y + PANEL_H - 14, C.inkFaint, false)
  }

  // 한 줄 카드 폭/간격 — 카드가 4장 이하면 기존 그대로(78/6), 5장 이상이면 GRID_W 안에 들어가게 줄인다
  //   (2026-12-22 '물고기 판매' 카드 추가로 '소통 · 경제'가 5장이 됐다 — 다른 줄은 모양 그대로)
  function rowCardMetrics(count) {
    if (!(count > 4)) return { w: CARD_W, gap: CARD_GAP }
    var gap = 4
    var w = Math.floor((GRID_W - gap * (count - 1)) / count)
    if (w < 48) w = 48
    return { w: w, gap: gap }
  }

  function drawMenuBody(g, font, mx, my, pushClick) {
    var cats = MC.CATEGORIES
    var c = 0
    var i = 0
    var hoverCard = null
    for (c = 0; c < cats.length; c++) {
      var titleY = CAT_TITLE_Y[c] !== undefined ? CAT_TITLE_Y[c] : (42 + c * 82)
      var top = CARD_TOP_Y[c] !== undefined ? CARD_TOP_Y[c] : (54 + c * 82)
      drawSectionTitle(g, font, GRID_X, titleY, cats[c].label, GRID_W)
      var items = cats[c].items
      var met = rowCardMetrics(items.length)
      for (i = 0; i < items.length; i++) {
        var x = GRID_X + i * (met.w + met.gap)
        if (hit(mx, my, x, top, met.w, CARD_H)) { hoverCard = { item: items[i], x: x, y: top, w: met.w }; continue }
        drawCard(g, font, x, top, items[i], false, met.w)
      }
    }
    if (hoverCard) drawCard(g, font, hoverCard.x, hoverCard.y, hoverCard.item, true, hoverCard.w)

    for (c = 0; c < cats.length; c++) {
      var top2 = CARD_TOP_Y[c] !== undefined ? CARD_TOP_Y[c] : (54 + c * 82)
      var items2 = cats[c].items
      var met2 = rowCardMetrics(items2.length)
      for (i = 0; i < items2.length; i++) {
        var x2 = GRID_X + i * (met2.w + met2.gap)
        pushClick(x2, top2, met2.w, CARD_H, 'card:' + items2[i].id)
      }
    }

    if (cardNotice && (nowMs() - cardNoticeAt) < CARD_NOTICE_MS) {
      drawCenterStr(g, font, fit(font, cardNotice, GRID_W), GRID_X + GRID_W / 2, 292, C.red, false)
    } else {
      drawCenterStr(g, font, '카드를 누르면 해당 화면이 열립니다', GRID_X + GRID_W / 2, 292, C.inkFaint, false)
    }
    drawSettingsPanel(g, font, mx, my, pushClick)
  }

  // ══════════════════════════════════════════════════════════════
  // 9. 능력치 화면 — 기본 플레이어 스탯 요약
  // ══════════════════════════════════════════════════════════════
  var McAttributes = null
  try { McAttributes = Java.loadClass('net.minecraft.world.entity.ai.attributes.Attributes') } catch (eA0) { McAttributes = null }

  function playerName() {
    try { if (mc && mc.player && typeof mc.player.getName === 'function') return String(mc.player.getName().getString()) } catch (e0) {}
    try { if (mc && mc.player && mc.player.name) return String(mc.player.name) } catch (e1) {}
    return '플레이어'
  }

  function attrNum(attrName) {
    if (!mc || !mc.player) return NaN
    var h = null
    try { if (McAttributes) h = McAttributes[attrName] } catch (e0) { h = null }
    if (h === undefined || h === null) return NaN
    try {
      if (typeof mc.player.getAttributeValue === 'function') {
        var v = mc.player.getAttributeValue(h)
        if (v !== undefined && v !== null) return Number(v)
      }
    } catch (e1) {}
    try {
      if (typeof mc.player.getAttributeTotalValue === 'function') {
        var v2 = mc.player.getAttributeTotalValue(h)
        if (v2 !== undefined && v2 !== null) return Number(v2)
      }
    } catch (e2) {}
    return NaN
  }

  function fmtAttr(v, digits) {
    if (isNaN(v)) return '—'
    var n = Number(v)
    if (!isFinite(n)) return '—'
    return n.toFixed(digits)
  }

  // 능력치 항목 — icon 은 stat_icons/<icon>.png (txStatIcon)
  //   2026-12-24 2차: 2열 그리드 — 왼쪽 열 기본 능력치 / 오른쪽 열 세부 전투 수치(치명타 확률·치명타 피해·쿨타임 감소·이동 속도)
  var STAT_ROWS = [
    { label: '최대 체력', key: 'MAX_HEALTH', digits: 1, icon: 'hp', fmt: 'hp' },
    { label: '공격력', key: 'ATTACK_DAMAGE', digits: 1, icon: 'atk', fmt: 'atk' },
    { label: '방어력', key: 'ARMOR', digits: 1, icon: 'def', fmt: 'def' },
    { label: '공격 속도', key: 'ATTACK_SPEED', digits: 2, icon: 'aspd', fmt: 'aspd' },
    { label: '치명타 확률', key: 'CRIT_CHANCE', digits: 1, icon: 'crit', fmt: 'crit' },
    { label: '치명타 피해', key: 'CRIT_DMG', digits: 1, icon: 'critdmg', fmt: 'critdmg' },
    { label: '쿨타임 감소', key: 'CDR', digits: 1, icon: 'cdr', fmt: 'cdr' },
    { label: '이동 속도', key: 'MOVEMENT_SPEED', digits: 2, icon: 'move', fmt: 'move' }
  ]

  // RPG 상태 — RpgLevel_Client_v1.js 가 서버(rpg:state)에서 받아 global.RpgLevel.cli 에 둔다
  var rpgLastSyncReq = 0
  function rpgState() {
    try {
      var R = global.RpgLevel
      if (R && R.cli && typeof R.cli.state === 'function') return R.cli.state()
    } catch (e) {}
    return null
  }
  function rpgRequest(act, stat, extra) {
    try {
      var R = global.RpgLevel
      if (R && R.cli && typeof R.cli.request === 'function') return R.cli.request(act, stat, extra)
    } catch (e) {}
    return false
  }
  function rpgLevelDef() {
    try { return (typeof global !== 'undefined' && global) ? global.RpgLevel : null } catch (e0) { return null }
  }
  function rlCall(name, a, b, c) {
    var RL = rpgLevelDef()
    if (RL && typeof RL[name] === 'function') {
      try { return RL[name](a, b, c) } catch (e0) {}
    }
    return null
  }
  var rpgJobConfirmId = ''
  var rpgJobConfirmAt = 0
  // ── 직업 초기화권 재선택 창 상태 ──
  var rpgJobResetToken = ''
  var rpgJobResetSel = ''
  var rpgJobResetMsg = ''
  var rpgJobResetBusy = false
  // ── 능력치 창 초기화 버튼(스탯·직업·전직) — 2단계 확인 모달 상태 (2026-12-24) ──
  var rpgResetModal = ''          // '' | 'stat' | 'job' | 'adv'
  var rpgResetBusy = false
  var rpgResetNotice = ''         // 결과 안내 (초기화권 카드 상단에 5초 표시)
  var rpgResetNoticeOk = true
  var rpgResetNoticeUntil = 0
  function rpgResetInfoOf(kind, st) {
    var k = String(kind || '')
    var s = st || {}
    var tickets = 0
    var title = ''
    var ticketLabel = ''
    var desc = []
    var warn = ''
    var need = false
    if (k === 'stat') {
      tickets = Math.max(0, Math.floor(Number(s.statTickets) || 0))
      title = '스탯 초기화'
      ticketLabel = '스탯 초기화권'
      desc = ['투자한 스탯을 모두 초기화하고', '스탯 포인트를 전액 환급합니다.']
      need = ((Number(s.spent) || 0) >= 1) || ((Number(s.str) || 0) + (Number(s.vit) || 0) + (Number(s.agi) || 0) + (Number(s.luk) || 0) >= 1)
      if (!need) warn = '초기화할 스탯이 없어요 (초기화권은 소모되지 않아요)'
      else if (tickets < 1) warn = '스탯 초기화권이 없어요 (보유 0장)'
    } else if (k === 'job') {
      tickets = Math.max(0, Math.floor(Number(s.jobTickets) || 0))
      title = '직업 초기화'
      ticketLabel = '직업 초기화권'
      desc = ['직업을 초기화하고 스탯·전직·스킬을', '함께 정리합니다. 레벨은 유지됩니다.']
      need = !!String(s.job || '')
      if (!need) warn = '초기화할 직업이 없어요 (초기화권은 소모되지 않아요)'
      else if (tickets < 1) warn = '직업 초기화권이 없어요 (보유 0장)'
    } else {
      tickets = Math.max(0, Math.floor(Number(s.advTickets) || 0))
      title = '전직 초기화'
      ticketLabel = '전직 초기화권'
      desc = ['전직만 초기화합니다. 기본 직업과 레벨,', '스탯은 그대로 유지됩니다.']
      need = !!String(s.adv || '')
      if (!need) warn = '초기화할 전직이 없어요 (초기화권은 소모되지 않아요)'
      else if (tickets < 1) warn = '전직 초기화권이 없어요 (보유 0장)'
    }
    return { kind: k, title: title, ticketLabel: ticketLabel, tickets: tickets, desc: desc, warn: warn, can: need && tickets >= 1 }
  }
  function rpgJobDefs() {
    try {
      var J = global.RpgJob
      if (J && J.JOBS) return J.JOBS
    } catch (e) {}
    return []
  }
  function rpgJobById(id) {
    var defs = rpgJobDefs()
    for (var i = 0; i < defs.length; i++) {
      if (defs[i].id === String(id || '')) return defs[i]
    }
    return null
  }
  // 직업 선택 해금 레벨 (2026-12-24 — Lv.5). RpgJob_Shared.JOB_UNLOCK_LEVEL 과 같은 값.
  function rpgJobUnlockLevel() {
    try {
      var J = (typeof global !== 'undefined' && global) ? global.RpgJob : null
      if (J && J.JOB_UNLOCK_LEVEL) {
        var n = Math.floor(Number(J.JOB_UNLOCK_LEVEL))
        if (n >= 1) return n
      }
    } catch (e0) {}
    return 5
  }
  function rpgJobUnlockHint() {
    try {
      var J = (typeof global !== 'undefined' && global) ? global.RpgJob : null
      if (J && J.JOB_UNLOCK_HINT) return String(J.JOB_UNLOCK_HINT)
    } catch (e1) {}
    return 'Lv.5 달성 시 직업을 선택할 수 있습니다.'
  }
  // ── 전직 8종 (2026-12-24) — 수호기사/광전사 · 암살자/쌍검사 · 레인저/저격수 · 원소술사/성직자 ──
  var rpgAdvConfirmId = ''
  var rpgAdvConfirmAt = 0
  function rpgAdvById(id) {
    try {
      var J = (typeof global !== 'undefined' && global) ? global.RpgJob : null
      if (J && typeof J.advById === 'function') return J.advById(String(id || ''))
    } catch (e0) {}
    return null
  }
  function rpgAdvDefsFor(jobId) {
    try {
      var J = (typeof global !== 'undefined' && global) ? global.RpgJob : null
      if (J && typeof J.advancementsForJob === 'function') return J.advancementsForJob(String(jobId || '')) || []
    } catch (e1) {}
    return []
  }
  function rpgAdvAll() {
    try {
      var J = (typeof global !== 'undefined' && global) ? global.RpgJob : null
      if (J && J.ADVANCEMENTS) return J.ADVANCEMENTS
    } catch (e2) {}
    return []
  }
  function rpgAdvUnlockHint() {
    try {
      var J = (typeof global !== 'undefined' && global) ? global.RpgJob : null
      if (J && J.ADV_UNLOCK_HINT) return String(J.ADV_UNLOCK_HINT)
    } catch (e3) {}
    return 'Lv.20 달성 + 1번째 보스 처치 후 전직 해금'
  }
  // 현재 상태의 전직(직업이 맞는 것만) — 없으면 null
  function rpgAdvOfState(st) {
    if (!st || !st.adv || !st.job) return null
    var a = rpgAdvById(st.adv)
    if (!a || a.job !== String(st.job)) return null
    return a
  }
  // 스탯 4행 — 라벨·설명은 직업별로 달라진다(법사 str = 지능). 상시 설명은 없앴고 호버 툴팁으로 보여 준다.
  var RPG_STAT_ROWS = [
    { id: 'str', icon: 'str' },
    { id: 'vit', icon: 'vit' },
    { id: 'agi', icon: 'agi' },
    { id: 'luk', icon: 'luk' }
  ]
  var RPG_STAT_IDS = ['str', 'vit', 'agi', 'luk']
  function statLabelOf(job, id) {
    var v = rlCall('statLabel', String(job || ''), String(id || ''))
    if (v) return String(v)
    if (id === 'str') return String(job || '') === 'mage' ? '지능' : '힘'
    if (id === 'vit') return '체력'
    if (id === 'agi') return '민첩'
    if (id === 'luk') return '행운'
    return String(id || '')
  }
  function statLinesOf(job, id) {
    var v = rlCall('statLines', String(job || ''), String(id || ''))
    return v && v.length ? v : []
  }
  function softCapHintLines(level) {
    var v = rlCall('softCapHint', Math.floor(Number(level) || 0))
    return v && v.length ? v : ['많이 찍을수록 효율이 조금씩 줄어요', 'Lv.' + (Math.floor(Number(level) || 0)) + ' 기준']
  }

  // ── 2단계 스탯 적용 (2026-12-24 2차) ────────────────────────────
  //   + / - 는 클라 임시 대기(pending)만 바꾸고, [적용] → 확인 모달 → [확인] 때 서버로 alloc_batch 를 한 번에 보낸다.
  var allocPending = { str: 0, vit: 0, agi: 0, luk: 0 }
  var allocConfirmOpen = false
  function pendingOf(id) { return Number(allocPending[id] || 0) || 0 }
  function pendingTotal() { return pendingOf('str') + pendingOf('vit') + pendingOf('agi') + pendingOf('luk') }
  function pendingClear() {
    allocPending.str = 0; allocPending.vit = 0; allocPending.agi = 0; allocPending.luk = 0
    allocConfirmOpen = false
  }
  function pendingAdd(id, st) {
    if (!st) return
    if (allocPending[id] === undefined) return
    var pts = Math.max(0, Math.floor(Number(st.points) || 0))
    if (pendingTotal() >= pts) return
    allocPending[id] = pendingOf(id) + 1
  }
  function pendingSub(id) {
    if (allocPending[id] === undefined) return
    if (pendingOf(id) > 0) allocPending[id] = pendingOf(id) - 1
  }
  function pendingPayload() {
    return 'str=' + pendingOf('str') + ',vit=' + pendingOf('vit') + ',agi=' + pendingOf('agi') + ',luk=' + pendingOf('luk')
  }
  function statsWithPending(st) {
    return {
      str: (Number(st && st.str) || 0) + pendingOf('str'),
      vit: (Number(st && st.vit) || 0) + pendingOf('vit'),
      agi: (Number(st && st.agi) || 0) + pendingOf('agi'),
      luk: (Number(st && st.luk) || 0) + pendingOf('luk')
    }
  }
  function statsPlain(st) {
    return { str: Number(st && st.str) || 0, vit: Number(st && st.vit) || 0, agi: Number(st && st.agi) || 0, luk: Number(st && st.luk) || 0 }
  }
  function zeroEffects() {
    return { atk: 0, hp: 0, def: 0, aspd: 0, crit: 0, critDmg: 0, cdr: 0, cast: 0, manaMax: 0, manaRegen: 0 }
  }
  function statEffectsFor(st, statsObj) {
    var lv = st ? Math.max(0, Math.floor(Number(st.level) || 0)) : 0
    var job = st ? String(st.job || '') : ''
    var RL = rpgLevelDef()
    if (RL && typeof RL.statEffects === 'function') {
      try { return RL.statEffects(job, statsObj, lv) } catch (e0) {}
    }
    return zeroEffects()
  }

  // 숫자에 천 단위 쉼표 — 7,811
  function fmtComma(n) {
    var v = Math.round(Number(n) || 0)
    var neg = v < 0
    if (neg) v = -v
    var s = String(v)
    var out = ''
    for (var i = 0; i < s.length; i++) {
      if (i > 0 && (s.length - i) % 3 === 0) out += ','
      out += s.charAt(i)
    }
    return (neg ? '-' : '') + out
  }

  // 소프트캡 실효 스탯 — RpgLevel.effectiveStat 과 같은 식(그 함수가 없으면 같은 값을 직접 계산)
  function effectiveStatOf(val, level) {
    var v = Number(val) || 0
    if (v < 0) v = 0
    try {
      var RL0 = global.RpgLevel
      if (RL0 && typeof RL0.effectiveStat === 'function') {
        var e = Number(RL0.effectiveStat(v, level))
        if (isFinite(e)) return Math.round(e * 100) / 100
      }
    } catch (e0) {}
    var lv = Math.max(0, Math.min(100, Math.floor(Number(level) || 0)))
    var c = 10 + lv
    var eff = Math.min(v, c)
    if (v > c) eff += Math.min(v - c, c) * 0.5
    if (v > 2 * c) eff += (v - 2 * c) * 0.25
    return Math.round(eff * 100) / 100
  }

  // 능력치 값 읽기 — RRPG 차원 방어력은 바닐라 ARMOR 속성을 0으로 막고 따로 계산하므로 동기화된 RRPG 방어력을 보여 준다
  function statValOf(row, st) {
    var v = attrNum(row.key)
    if (row.key === 'ARMOR' && st && st.inRrpg) {
      try {
        var GSmenu = (typeof global !== 'undefined' && global) ? global.RpgGearStats : null
        if (GSmenu && GSmenu.cli && typeof GSmenu.cli.defense === 'function') {
          var gdMenu = GSmenu.cli.defense()
          if (gdMenu !== null && gdMenu !== undefined && isFinite(gdMenu)) v = Number(gdMenu)
        }
      } catch (eGsMenu) {}
    }
    if (row.key === 'ATTACK_DAMAGE' && (isNaN(v) || !isFinite(v)) && st && st.inRrpg) {
      try {
        var GSa = (typeof global !== 'undefined' && global) ? global.RpgGearStats : null
        if (GSa && GSa.cli && typeof GSa.cli.attack === 'function') {
          var gaMenu = GSa.cli.attack()
          if (gaMenu !== null && gaMenu !== undefined && isFinite(gaMenu)) v = Number(gaMenu)
        }
      } catch (eGsAtk) {}
    }
    return v
  }

  // 전투력 — 보스 던전 '내 전투력'(RpgBossSpore_Server myPowerOf)과 같은 함수·같은 숫자
  //   전투력 = 공격력 × 280 + 방어력 × 90 + 레벨 × 60 + 스탯 보너스(체력·공속·치명·쿨감·캐스팅·마나)
  //   · 공격력·방어력에는 장비와 직업별 스탯 공격/방어 몫이 이미 얹혀 있다 (스탯 방어력은 RpgGearStats 가 합산)
  //   · 몫 나누기: 스탯 = 스탯 공격 몫×280 + 스탯 방어 몫×90 + 스탯 보너스 · 레벨 = 레벨×60 · 나머지 = 장비 몫
  function powerMod() {
    try { return (typeof global !== 'undefined' && global) ? global.RpgBossSpore : null } catch (e0) { return null }
  }
  function combatPowerOf(st, statsOverride) {
    var lv = st ? Math.max(0, Math.floor(Number(st.level) || 0)) : 0
    var atk = statValOf({ key: 'ATTACK_DAMAGE' }, st)
    if (!isFinite(atk)) atk = 0
    var def = statValOf({ key: 'ARMOR' }, st)
    if (!isFinite(def)) def = 0
    var mod = powerMod()
    var inRpg = !!(st && st.inRrpg)
    var job = st ? String(st.job || '') : ''
    var statsObj = statsOverride || statsPlain(st)
    var statBonus = 0
    var atkStat = 0
    var defStat = 0
    if (inRpg) {
      if (mod && typeof mod.statPower === 'function') {
        try { statBonus = Number(mod.statPower(job, statsObj, lv)) || 0 } catch (eSP0) {}
        try { atkStat = Number(mod.atkStat(job, statsObj, lv)) || 0 } catch (eAS0) {}
        try { defStat = Number(mod.defStat(job, statsObj, lv)) || 0 } catch (eDS0) {}
      }
      if (statBonus < 0) statBonus = 0
    }
    var lvlPart = lv * 60
    var total = 0
    if (mod && typeof mod.powerOf === 'function') total = Number(mod.powerOf(atk, def, lv, statBonus)) || 0
    else total = Math.round(atk * 280 + def * 90 + lvlPart + statBonus)
    if (!(total > 0)) total = 0
    var statPart = Math.round(atkStat * 280) + Math.round(defStat * 90) + statBonus
    if (statPart < 0) statPart = 0
    var gearPart = total - statPart - lvlPart
    if (gearPart < 0) {
      gearPart = 0
      statPart = Math.max(0, Math.min(statPart, total - lvlPart))
      if (statPart < 0) statPart = 0
      if (statPart + lvlPart > total) lvlPart = Math.max(0, total - statPart)
    }
    return { total: total, gear: gearPart, stat: statPart, lvl: lvlPart }
  }
  // 적용 전 미리보기 전투력 — 임시 배분(+/-)이 반영된 공격력·방어력·스탯 보너스로 다시 계산
  function combatPowerPreview(st) {
    var base = combatPowerOf(st)
    if (!st || !st.inRrpg || pendingTotal() <= 0) return { base: base, total: base.total, delta: 0 }
    var lv = Math.max(0, Math.floor(Number(st.level) || 0))
    var job = String(st.job || '')
    var mod = powerMod()
    var eNow = statEffectsFor(st, statsPlain(st))
    var eNext = statEffectsFor(st, statsWithPending(st))
    var atk = statValOf({ key: 'ATTACK_DAMAGE' }, st)
    if (!isFinite(atk)) atk = 0
    var def = statValOf({ key: 'ARMOR' }, st)
    if (!isFinite(def)) def = 0
    var atk2 = atk + (Number(eNext.atk) - Number(eNow.atk))
    var def2 = def + (Number(eNext.def) - Number(eNow.def))
    var statsNext = statsWithPending(st)
    var spNext = 0
    if (mod && typeof mod.statPower === 'function') {
      try { spNext = Number(mod.statPower(job, statsNext, lv)) || 0 } catch (eSP1) {}
    }
    if (spNext < 0) spNext = 0
    var total2 = 0
    if (mod && typeof mod.powerOf === 'function') total2 = Number(mod.powerOf(atk2, def2, lv, spNext)) || 0
    else total2 = Math.round(atk2 * 280 + def2 * 90 + lv * 60 + spNext)
    if (!(total2 > 0)) total2 = 0
    return { base: base, total: total2, delta: total2 - base.total }
  }

  // 부호 붙은 소수 — +0.12 / +1.2 / +1 / -0.3 (뒤쪽 0은 다듬는다)
  function fmtSigned(v, digits) {
    var n = Number(v) || 0
    var d = digits === undefined ? 2 : digits
    var r = Math.round(n * Math.pow(10, d)) / Math.pow(10, d)
    if (Math.abs(r) < 0.00001) return ''
    var s = r.toFixed(d)
    if (d > 0) s = s.replace(/0+$/, '').replace(/\.$/, '')
    return (r > 0 ? '+' : '') + s
  }

  // 능력치 셀 미리보기 — 현재 값 텍스트 / 임시 배분 반영 변화량(초록 +·빨강 -)
  function abilityCellOf(ab, st, efNow, efNext, previewOn) {
    var inRpg = !!(st && st.inRrpg)
    var out = { txt: '—', delta: '' }
    if (!st) return out
    var dAtk = inRpg ? (Number(efNext.atk) - Number(efNow.atk)) : 0
    var dHp = inRpg ? (Number(efNext.hp) - Number(efNow.hp)) : 0
    var dDef = inRpg ? (Number(efNext.def) - Number(efNow.def)) : 0
    var dAspd = inRpg ? (Number(efNext.aspd) - Number(efNow.aspd)) : 0
    var dCrit = inRpg ? (Number(efNext.crit) - Number(efNow.crit)) : 0
    var dCritDmg = inRpg ? (Number(efNext.critDmg) - Number(efNow.critDmg)) : 0
    var dCdr = inRpg ? (Number(efNext.cdr) - Number(efNow.cdr)) : 0
    var dManaMax = inRpg ? (Number(efNext.manaMax) - Number(efNow.manaMax)) : 0
    if (ab.fmt === 'hp') {
      out.txt = fmtAttr(statValOf(ab, st), 1)
      if (previewOn) out.delta = fmtSigned(dHp, 2)
    } else if (ab.fmt === 'atk') {
      out.txt = fmtAttr(statValOf(ab, st), 1)
      if (previewOn) out.delta = fmtSigned(dAtk, 2)
    } else if (ab.fmt === 'def') {
      out.txt = fmtAttr(statValOf(ab, st), 1)
      if (previewOn) out.delta = fmtSigned(dDef, 2)
    } else if (ab.fmt === 'aspd') {
      var av = attrNum('ATTACK_SPEED')
      out.txt = fmtAttr(av, 2)
      if (previewOn && dAspd !== 0) out.delta = fmtSigned(dAspd * 100, 1) + '%'
    } else if (ab.fmt === 'move') {
      out.txt = fmtAttr(attrNum('MOVEMENT_SPEED'), 2)
    } else if (ab.fmt === 'crit') {
      var cc = Number(st.critChance) || 0
      out.txt = (cc * 100).toFixed(1) + '%'
      if (previewOn && dCrit !== 0) out.delta = fmtSigned(dCrit * 100, 1) + '%'
    } else if (ab.fmt === 'critdmg') {
      var cd = Number(st.critDmg) || 1.5
      out.txt = (cd * 100).toFixed(1) + '%'
      if (previewOn && dCritDmg !== 0) out.delta = fmtSigned(dCritDmg * 100, 1) + '%'
    } else if (ab.fmt === 'cdr') {
      var cr = Number(st.cdr) || 0
      out.txt = (cr * 100).toFixed(1) + '%'
      if (previewOn && dCdr !== 0) out.delta = fmtSigned(dCdr * 100, 1) + '%'
    } else if (ab.fmt === 'mana') {
      var mm = Math.floor(Number(st.manaMax) || 0)
      out.txt = Math.floor(Number(st.mana) || 0) + ' / ' + Math.max(0, Math.round(mm + dManaMax))
      if (previewOn && dManaMax !== 0) out.delta = fmtSigned(dManaMax, 0)
    }
    return out
  }

  // 고퀄 버튼 텍스처 9조각 — 48x48 판(모서리 16px)을 원하는 크기로
  function txNineTex(g, key, x, y, w, h, c) {
    x = Math.round(x); y = Math.round(y); w = Math.round(w); h = Math.round(h)
    if (w <= 0 || h <= 0) return true
    var cc = c || 8
    if (w < cc * 2 + 2 || h < cc * 2 + 2) return txBlit(g, key, x, y, w, h, 0, 0, 48, 48)
    var e = 48 - cc * 2
    var mw = w - cc * 2
    var mh = h - cc * 2
    if (!txBlit(g, key, x, y, cc, cc, 0, 0, cc, cc)) return false
    if (!txBlit(g, key, x + w - cc, y, cc, cc, 48 - cc, 0, cc, cc)) return false
    if (!txBlit(g, key, x, y + h - cc, cc, cc, 0, 48 - cc, cc, cc)) return false
    if (!txBlit(g, key, x + w - cc, y + h - cc, cc, cc, 48 - cc, 48 - cc, cc, cc)) return false
    if (!txBlit(g, key, x + cc, y, mw, cc, cc, 0, e, cc)) return false
    if (!txBlit(g, key, x + cc, y + h - cc, mw, cc, cc, 48 - cc, e, cc)) return false
    if (!txBlit(g, key, x, y + cc, cc, mh, 0, cc, cc, e)) return false
    if (!txBlit(g, key, x + w - cc, y + cc, cc, mh, 48 - cc, cc, cc, e)) return false
    if (!txBlit(g, key, x + cc, y + cc, mw, mh, cc, cc, e, e)) return false
    return true
  }

  // 스탯 줄 호버 툴팁 — 현재 직업 기준 1포인트당 상승 효과 + 쉬운 말 소프트캡 안내
  function drawStatTooltip(g, font, row, st, level, anchorX, anchorTop, anchorBottom) {
    var job = String(st.job || '')
    var label = statLabelOf(job, row.id)
    var lines = statLinesOf(job, row.id)
    var hints = softCapHintLines(level)
    var title = label + ' · 1포인트당'
    var tw = strW(font, title)
    var i, w
    for (i = 0; i < lines.length; i++) {
      w = strW(font, '· ' + lines[i]) + 14
      if (w > tw) tw = w
    }
    for (i = 0; i < hints.length; i++) {
      w = strW(font, hints[i])
      if (w > tw) tw = w
    }
    var boxW = Math.min(250, tw + 22)
    var boxH = 12 + 12 + lines.length * 11 + 8 + hints.length * 11 + 8
    var bx = anchorX
    if (bx + boxW > 596) bx = 596 - boxW
    if (bx < 52) bx = 52
    var by = anchorBottom + 2
    if (by + boxH > 304) by = anchorTop - boxH - 2
    if (by < 40) by = 40
    roundRect(g, bx, by, boxW, boxH, 5, (0xF52B261E | 0), (0xFFC9A85A | 0))
    boxBorder(g, bx + 1, by + 1, boxW - 2, boxH - 2, (0x55FFF1C8 | 0))
    var ty = by + 8
    drawStr(g, font, title, bx + 10, ty, (0xFFFFE9A8 | 0), false)
    ty += 12
    for (i = 0; i < lines.length; i++) {
      drawStr(g, font, '· ' + lines[i], bx + 10, ty, (0xFFCDE6B6 | 0), false)
      ty += 11
    }
    ty += 4
    fillRect(g, bx + 8, ty, boxW - 16, 1, (0x55FFF1C8 | 0))
    ty += 5
    for (i = 0; i < hints.length; i++) {
      drawStr(g, font, hints[i], bx + 10, ty, i === 0 ? (0xFFFFE9A8 | 0) : (0xFFE3D7BA | 0), false)
      ty += 11
    }
  }

  // 적용 확인 모달 — 임시 배분 요약 + 전투력 변화 + [취소] [확인]
  function drawAllocModal(g, font, st, mx, my, pushClick) {
    var lv = Math.max(0, Math.floor(Number(st.level) || 0))
    var efNow = statEffectsFor(st, statsPlain(st))
    var efNext = statEffectsFor(st, statsWithPending(st))
    var cpPrev = combatPowerPreview(st)
    var rows = []
    for (var i = 0; i < RPG_STAT_IDS.length; i++) {
      var id = RPG_STAT_IDS[i]
      var p = pendingOf(id)
      if (p <= 0) continue
      var curRaw = Number(st[id]) || 0
      var curEff = effectiveStatOf(curRaw, lv)
      var nextRaw = curRaw + p
      var nextEff = effectiveStatOf(nextRaw, lv)
      var numTxt = String(nextRaw)
      if (nextEff !== nextRaw) numTxt = nextRaw + ' (실효 ' + nextEff + ')'
      rows.push({ id: id, add: p, txt: statLabelOf(st.job, id) + '  +' + p + '   ' + curRaw + ' → ' + numTxt })
    }
    var BHm = 82 + rows.length * 15 + 24
    var BWm = 286
    var BXm = Math.round((48 + 608) / 2 - BWm / 2)
    var BYm = Math.round(46 + (258 - BHm) / 2)
    fillRect(g, 48, 38, 560, 277, (0x99000000 | 0))
    roundRect(g, BXm, BYm, BWm, BHm, 7, C.paperHi, C.edgeDark)
    boxBorder(g, BXm + 2, BYm + 2, BWm - 4, BHm - 4, C.inkGold)
    drawStr(g, font, '적용할까요?', BXm + 16, BYm + 11, C.ink, false)
    drawRightStr(g, font, '확인을 눌러야 실제로 적용돼요', BXm + BWm - 14, BYm + 11, C.inkFaint, false)
    fillRect(g, BXm + 12, BYm + 26, BWm - 24, 1, C.lineSoft)
    var sy = BYm + 33
    for (var ri = 0; ri < rows.length; ri++) {
      var rr = rows[ri]
      if (!txStatIcon(g, rr.id, BXm + 14, sy - 2, 14)) fillRect(g, BXm + 16, sy + 1, 8, 8, C.sage)
      drawStr(g, font, rr.txt, BXm + 33, sy + 1, C.ink, false)
      sy += 15
    }
    fillRect(g, BXm + 12, sy + 2, BWm - 24, 1, C.lineSoft)
    sy += 8
    drawStr(g, font, '전투력', BXm + 16, sy + 1, C.inkSoft, false)
    var cpT = fmtComma(cpPrev.base.total) + ' → ' + fmtComma(cpPrev.total)
    drawRightStr(g, font, cpT, BXm + BWm - 16, sy + 1, C.sageDeep, false)
    if (cpPrev.delta > 0) drawRightStr(g, font, '+' + fmtComma(cpPrev.delta), BXm + BWm - 16 - strW(font, cpT) - 8, sy + 1, (0xFF2E7D32 | 0), false)
    // 버튼 — 취소(베이지) · 확인(올리브 금테)
    var btnW = 70, btnH = 20, btnY = BYm + BHm - 30
    var cX = BXm + BWm - 16 - btnW * 2 - 8
    var oX = BXm + BWm - 16 - btnW
    var cHov = hit(mx, my, cX, btnY, btnW, btnH)
    var oHov = hit(mx, my, oX, btnY, btnW, btnH)
    if (!txNineTex(g, cHov ? 'sb_btn_h' : 'sb_btn_n', cX, btnY, btnW, btnH, 8)) roundRect(g, cX, btnY, btnW, btnH, 4, cHov ? C.cardHi : C.paper, C.line)
    drawCenterStr(g, font, '취소', cX + btnW / 2, btnY + 5, C.ink, false)
    if (!txNineTex(g, oHov ? 'sb_btn_ph' : 'sb_btn_p', oX, btnY, btnW, btnH, 8)) roundRect(g, oX, btnY, btnW, btnH, 4, oHov ? C.sageHi : C.sage, C.sageDk)
    drawCenterStr(g, font, '확인', oX + btnW / 2, btnY + 5, C.cream, false)
    if (pushClick) pushClick(cX, btnY, btnW, btnH, 'alloc:cancel')
    if (pushClick) pushClick(oX, btnY, btnW, btnH, 'alloc:confirm')
  }

  // ── 초기화 확인 모달 (능력치 창) — 2단계 확인 뒤에만 서버로 요청한다 ──
  function drawResetModal(g, font, st, mx, my, pushClick) {
    var info = rpgResetInfoOf(rpgResetModal, st)
    var BWm = 300, BHm = 126
    var BXm = Math.round((48 + 608) / 2 - BWm / 2)
    var BYm = Math.round(46 + (258 - BHm) / 2)
    fillRect(g, 48, 38, 560, 277, (0x99000000 | 0))
    roundRect(g, BXm, BYm, BWm, BHm, 7, C.paperHi, C.edgeDark)
    boxBorder(g, BXm + 2, BYm + 2, BWm - 4, BHm - 4, C.inkGold)
    drawStr(g, font, info.title, BXm + 16, BYm + 11, C.ink, false)
    drawRightStr(g, font, info.ticketLabel + ' ' + info.tickets + '장', BXm + BWm - 14, BYm + 11,
      info.tickets > 0 ? C.sageDeep : C.red, false)
    fillRect(g, BXm + 12, BYm + 26, BWm - 24, 1, C.lineSoft)
    for (var di = 0; di < info.desc.length; di++) {
      drawStr(g, font, info.desc[di], BXm + 16, BYm + 33 + di * 13, C.inkSoft, false)
    }
    var infoY = BYm + 33 + info.desc.length * 13 + 3
    if (info.warn) {
      drawStr(g, font, fit(font, info.warn, BWm - 32), BXm + 16, infoY, C.red, false)
    } else {
      drawStr(g, font, fit(font, info.ticketLabel + ' 1장이 소모됩니다 · 되돌릴 수 없어요', BWm - 32), BXm + 16, infoY, C.inkGold, false)
    }
    fillRect(g, BXm + 12, BYm + BHm - 38, BWm - 24, 1, C.lineSoft)
    var btnW = 70, btnH = 20, btnY = BYm + BHm - 30
    var cX = BXm + BWm - 16 - btnW * 2 - 8
    var oX = BXm + BWm - 16 - btnW
    var cHov = hit(mx, my, cX, btnY, btnW, btnH)
    var oHov = info.can && hit(mx, my, oX, btnY, btnW, btnH)
    if (!txNineTex(g, cHov ? 'sb_btn_h' : 'sb_btn_n', cX, btnY, btnW, btnH, 8)) roundRect(g, cX, btnY, btnW, btnH, 4, cHov ? C.cardHi : C.paper, C.line)
    drawCenterStr(g, font, '취소', cX + btnW / 2, btnY + 5, C.ink, false)
    if (!txNineTex(g, oHov ? 'sb_btn_ph' : (info.can ? 'sb_btn_p' : 'sb_btn_d'), oX, btnY, btnW, btnH, 8)) {
      roundRect(g, oX, btnY, btnW, btnH, 4, oHov ? C.sageHi : (info.can ? C.sage : C.paperDk), info.can ? C.sageDk : C.lineSoft)
    }
    drawCenterStr(g, font, '초기화', oX + btnW / 2, btnY + 5, info.can ? C.cream : C.inkFaint, false)
    if (pushClick) pushClick(cX, btnY, btnW, btnH, 'reset:cancel')
    if (pushClick && info.can) pushClick(oX, btnY, btnW, btnH, 'reset:confirm:' + info.kind)
  }

  function drawAllocBody(g, font, mx, my, realClick) {
    var LX = 60, LY = 46, LW = 298, LH = 258
    var RX = 364, RY = 46, RW = 230, RH = 76
    var AY = 126, AH = 134
    var CY = 264, CH = 40
    var pushClick = (allocConfirmOpen || rpgResetModal) ? null : realClick
    if (!txNine(g, 'frame', 'card', LX, LY, LW, LH)) roundRect(g, LX, LY, LW, LH, 6, C.card, C.line)
    if (!txNine(g, 'frame', 'cardHi', RX, RY, RW, RH)) roundRect(g, RX, RY, RW, RH, 6, C.cardHi, C.line)
    if (!txNine(g, 'frame', 'card', RX, AY, RW, AH)) roundRect(g, RX, AY, RW, AH, 6, C.card, C.line)
    if (!txNine(g, 'frame', 'card', RX, CY, RW, CH)) roundRect(g, RX, CY, RW, CH, 6, C.card, C.line)

    var st = rpgState()
    if (!st) {
      var now = nowMs()
      if (now - rpgLastSyncReq > 2000) { rpgLastSyncReq = now; rpgRequest('sync', '') }
    }
    var level = st ? st.level : 0
    var exp = st ? st.exp : 0
    var need = st ? st.need : 0
    var points = st ? st.points : 0
    var rpgMaxLevel = 100
    try {
      var RCap = global.RpgLevel
      if (RCap && RCap.MAX_LEVEL) rpgMaxLevel = Number(RCap.MAX_LEVEL) || 100
    } catch (eCap0) {}
    var isMaxLevel = level >= rpgMaxLevel
    var jobId = st ? String(st.job || '') : ''
    var curJob = st ? rpgJobById(jobId) : null
    var pTotal = pendingTotal()
    var previewOn = !!st && st.inRrpg && pTotal > 0

    // ── 왼쪽 — RPG 레벨 · 경험치 · 스탯 분배 ──
    if (!txIcon(g, 'crest', LX + 10, LY + 7, 16)) fillRect(g, LX + 14, LY + 11, 8, 8, C.sage)
    drawStr(g, font, playerName(), LX + 30, LY + 10, C.ink, false)
    var chipTxt = st ? ('Lv.' + level + (isMaxLevel ? ' MAX' : '') + (curJob ? ' · ' + curJob.label : ' · 무직')) : '불러오는 중'
    var chipW = Math.max(48, strW(font, chipTxt) + 16)
    var chipX = LX + LW - 12 - chipW
    if (!txNine(g, 'frame', 'well', chipX, LY + 8, chipW, 15)) roundRect(g, chipX, LY + 8, chipW, 15, 3, C.paper, C.line)
    drawCenterStr(g, font, chipTxt, chipX + chipW / 2, LY + 12, C.sageDeep, false)
    fillRect(g, LX + 12, LY + 27, LW - 24, 1, C.lineSoft)

    // 경험치 바
    var expTxt = !st ? '불러오는 중' : ((isMaxLevel || need <= 0) ? ('최대 레벨 (Lv.' + rpgMaxLevel + ')') : (exp + ' / ' + need + ' EXP'))
    drawStr(g, font, 'RPG 경험치', LX + 12, LY + 31, C.inkSoft, false)
    drawRightStr(g, font, expTxt, LX + LW - 12, LY + 31, C.sageDeep, false)
    var barX = LX + 12, barY = LY + 43, barW = LW - 24, barH = 8
    roundRect(g, barX, barY, barW, barH, 3, C.paperDk, C.line)
    var ratio = (need > 0 && !isMaxLevel) ? Math.max(0, Math.min(1, exp / need)) : 1
    if (ratio > 0) {
      var fillW = Math.max(4, Math.round((barW - 2) * ratio))
      fillRect(g, barX + 1, barY + 1, fillW, barH - 2, C.sage)
      fillRect(g, barX + 1, barY + 1, fillW, 2, C.sageHi)
    }
    if (need > 0 && !isMaxLevel) drawCenterStr(g, font, Math.floor(ratio * 100) + '%', barX + barW / 2, barY, C.cream, true)
    else if (st && isMaxLevel) drawCenterStr(g, font, 'MAX', barX + barW / 2, barY, C.cream, true)

    // 남은 스탯 포인트 (임시 배분 반영)
    var ptsLeft = Math.max(0, Math.floor(Number(points) || 0) - pTotal)
    drawStr(g, font, '남은 스탯 포인트', LX + 12, LY + 56, C.ink, false)
    drawStr(g, font, String(ptsLeft), LX + 12 + strW(font, '남은 스탯 포인트') + 8, LY + 56, ptsLeft > 0 ? C.inkGold : C.inkFaint, false)
    if (pTotal > 0) drawRightStr(g, font, '임시 +' + pTotal + ' 적용 대기', LX + LW - 12, LY + 56, (0xFF2E7D32 | 0), false)
    else if (points > 0) drawRightStr(g, font, '+ 버튼으로 분배', LX + LW - 12, LY + 56, C.inkFaint, false)

    // 스탯 4행 — 상시 설명 없음. 라벨 위에 마우스를 올리면 호버 툴팁(1포인트당 상승 효과)
    var rowY0 = LY + 72
    var rowH = 26
    var hoverRow = -1
    for (var i = 0; i < RPG_STAT_ROWS.length; i++) {
      var row = RPG_STAT_ROWS[i]
      var ry = rowY0 + i * rowH
      if (i % 2 === 0) fillRect(g, LX + 8, ry - 2, LW - 16, 24, (0x0E506B3E | 0))
      if (!txStatIcon(g, row.icon, LX + 12, ry + 1, 20)) fillRect(g, LX + 16, ry + 5, 10, 10, C.sage)
      var sLabel = statLabelOf(jobId, row.id)
      drawStr(g, font, sLabel, LX + 36, ry + 4, C.ink, false)
      var pv = pendingOf(row.id)
      if (pv > 0) drawStr(g, font, '+' + pv, LX + 36 + strW(font, sLabel) + 6, ry + 4, (0xFF2E7D32 | 0), false)
      var val = st ? Number(st[row.id] || 0) : 0
      var eff = effectiveStatOf(val, level)
      var valTxt = st ? (eff === val ? String(val) : (val + ' → ' + eff)) : '-'
      // [-][+] 버튼 자리 — value 는 버튼 왼쪽에 오른쪽 정렬
      var minusX = LX + LW - 46, plusX = LX + LW - 24, btnY = ry + 2, btnS = 19
      drawRightStr(g, font, valTxt, minusX - 5, ry + 4, C.sageDeep, false)
      if (st) {
        var minusOn = pv > 0
        var minusHov = minusOn && hit(mx, my, minusX, btnY, btnS, btnS)
        if (!txBlit(g, minusHov ? 'sb_minus_h' : (minusOn ? 'sb_minus_n' : 'sb_minus_d'), minusX, btnY, btnS, btnS, 0, 0, 48, 48)) {
          roundRect(g, minusX, btnY, btnS, btnS, 4, minusOn ? C.paper : C.paperDk, C.lineSoft)
          drawCenterStr(g, font, '−', minusX + btnS / 2, btnY + 4, minusOn ? C.ink : C.inkFaint, false)
        }
        if (minusOn && pushClick) pushClick(minusX, btnY, btnS, btnS, 'alloc:sub:' + row.id)
        var plusOn = ptsLeft > 0
        var plusHov = plusOn && hit(mx, my, plusX, btnY, btnS, btnS)
        if (!txBlit(g, plusHov ? 'sb_plus_h' : (plusOn ? 'sb_plus_n' : 'sb_plus_d'), plusX, btnY, btnS, btnS, 0, 0, 48, 48)) {
          roundRect(g, plusX, btnY, btnS, btnS, 4, plusHov ? C.sageHi : (plusOn ? C.sage : C.paperDk), plusOn ? C.sageDk : C.lineSoft)
          drawCenterStr(g, font, '+', plusX + btnS / 2, btnY + 4, plusOn ? C.cream : C.inkFaint, false)
        }
        if (plusOn && pushClick) pushClick(plusX, btnY, btnS, btnS, 'alloc:add:' + row.id)
      }
      if (!allocConfirmOpen && st && hit(mx, my, LX + 8, ry - 2, LW - 58, 24)) hoverRow = i
    }

    // ── 직업 · 전직 · 적용 버튼 ──
    fillRect(g, LX + 12, LY + 179, LW - 24, 1, C.lineSoft)
    var jobDefs = rpgJobDefs()
    var jobTitle = '직업' + (curJob ? ' · ' + curJob.label + ' (' + curJob.role + ')' : ' · 아직 없음')
    drawStr(g, font, jobTitle, LX + 12, LY + 183, C.ink, false)
    if (!curJob && st) drawRightStr(g, font, '처음 한 번만 선택', LX + LW - 12, LY + 183, C.inkFaint, false)
    if (curJob) {
      drawStr(g, font, fit(font, '패시브: ' + curJob.passive, LW - 28), LX + 12, LY + 197, C.inkSoft, false)
      var advNow = rpgAdvOfState(st)
      var advUnlocked = !!(st && st.advUnlocked)
      var advBarX = LX + 12, advBarY = LY + 209, advBarW = LW - 24, advBarH = 17
      var advHov = st && hit(mx, my, advBarX, advBarY, advBarW, advBarH)
      var advLine = ''
      var advCol = C.inkSoft
      if (advNow) {
        advLine = '전직: ' + advNow.label + ' (' + advNow.weapon + ' · ' + advNow.role + ')'
        advCol = C.sageDeep
      } else if (advUnlocked) {
        advLine = '전직 가능 — 직업별 2가지 전직 중 선택'
        advCol = C.inkGold
      } else {
        advLine = '전직 잠김 — ' + rpgAdvUnlockHint()
        advCol = C.inkFaint
      }
      roundRect(g, advBarX, advBarY, advBarW, advBarH, 3, advHov ? C.cardHi : C.paper, advNow ? C.sage : C.line)
      drawStr(g, font, fit(font, advLine, advBarW - 44), advBarX + 6, advBarY + 4, advCol, false)
      drawRightStr(g, font, advNow ? '변경 ›' : '보기 ›', advBarX + advBarW - 6, advBarY + 4, C.sageDeep, false)
      if (st && pushClick) pushClick(advBarX, advBarY, advBarW, advBarH, 'rpg:advopen')
    } else {
      // Lv.5 직업 선택 해금 (2026-12-24) — Lv.1~4 동안은 직업 버튼 잠금 + 안내
      var jobUnlockLv = rpgJobUnlockLevel()
      var jobUnlocked = !!st && level >= jobUnlockLv
      var jobHint = (!st || jobUnlocked)
        ? ('안전지대에서 직업을 고르면 직업 기본 무기(Lv.' + jobUnlockLv + ')를 받아요')
        : (rpgJobUnlockHint() + ' (현재 Lv.' + level + ')')
      drawStr(g, font, fit(font, jobHint, LW - 28), LX + 12, LY + 197, jobUnlocked ? C.inkFaint : C.inkSoft, false)
      var jobBtnW = 62, jobBtnH = 18, jobGap = 5
      var jobBtnY = LY + 211
      for (var ji = 0; ji < jobDefs.length; ji++) {
        var jd = jobDefs[ji]
        var jx = LX + 12 + ji * (jobBtnW + jobGap)
        var confirming = jobUnlocked && rpgJobConfirmId === jd.id && (nowMs() - rpgJobConfirmAt < 3000)
        var jobOn = jobUnlocked
        var jobHover = jobOn && hit(mx, my, jx, jobBtnY, jobBtnW, jobBtnH)
        roundRect(g, jx, jobBtnY, jobBtnW, jobBtnH, 3,
          confirming ? C.inkGold : (jobHover ? C.cardHi : (jobOn ? C.paper : C.paperDk)),
          confirming ? C.inkGold : (jobOn ? C.line : C.lineSoft))
        drawCenterStr(g, font, confirming ? '선택?' : jd.label, jx + jobBtnW / 2, jobBtnY + 4,
          confirming ? C.cream : (jobOn ? C.ink : C.inkFaint), false)
        if (jobOn && pushClick) pushClick(jx, jobBtnY, jobBtnW, jobBtnH, 'rpg:job:' + jd.id)
      }
    }
    // [되돌리기] [적용] — 고퀄 버튼 판(9조각 텍스처) · 적용은 확인 모달을 거친다
    var actY = LY + 235, actH = 19, actW = 70
    var revertX = LX + 12, applyX = LX + LW - 12 - actW
    var revertOn = pTotal > 0
    var applyOn = pTotal > 0 && !!st
    var rvHov = revertOn && hit(mx, my, revertX, actY, actW, actH)
    if (!txNineTex(g, rvHov ? 'sb_btn_h' : (revertOn ? 'sb_btn_n' : 'sb_btn_d'), revertX, actY, actW, actH, 8)) {
      roundRect(g, revertX, actY, actW, actH, 4, rvHov ? C.cardHi : (revertOn ? C.paper : C.paperDk), revertOn ? C.line : C.lineSoft)
    }
    drawCenterStr(g, font, '되돌리기', revertX + actW / 2, actY + 5, revertOn ? C.ink : C.inkFaint, false)
    if (revertOn && pushClick) pushClick(revertX, actY, actW, actH, 'alloc:reset')
    var apHov = applyOn && hit(mx, my, applyX, actY, actW, actH)
    if (!txNineTex(g, apHov ? 'sb_btn_ph' : (applyOn ? 'sb_btn_p' : 'sb_btn_d'), applyX, actY, actW, actH, 8)) {
      roundRect(g, applyX, actY, actW, actH, 4, apHov ? C.sageHi : (applyOn ? C.sage : C.paperDk), applyOn ? C.sageDk : C.lineSoft)
    }
    drawCenterStr(g, font, '적용', applyX + actW / 2, actY + 5, applyOn ? C.cream : C.inkFaint, false)
    if (applyOn && pushClick) pushClick(applyX, actY, actW, actH, 'alloc:open')

    // ── 오른쪽 위 — 전투력 엠블럼 카드 (장비 + 스탯 + 레벨 · 적용 전 변화량 미리보기) ──
    var cpPrev = combatPowerPreview(st)
    var cp = cpPrev.base
    if (!txStatIcon(g, 'power', RX + 8, RY + 5, 32)) roundRect(g, RX + 11, RY + 8, 26, 26, 8, C.sage, C.sageDk)
    drawTextScaled(g, font, '전투력', RX + 46, RY + 4, 1.15, C.inkGold, false)
    var cpTxt = fmtComma(cp.total)
    var cpScale = 1.9
    var cpW = strW(font, cpTxt) * cpScale
    drawTextScaled(g, font, cpTxt, RX + RW - 12 - cpW, RY + 12, cpScale, C.ink, false)
    if (previewOn && cpPrev.delta > 0) {
      drawRightStr(g, font, '+' + fmtComma(cpPrev.delta), RX + RW - 12, RY + 32, (0xFF2E7D32 | 0), false)
      drawRightStr(g, font, '▲', RX + RW - 12 - strW(font, '+' + fmtComma(cpPrev.delta)) - 4, RY + 32, (0xFF2E7D32 | 0), false)
    }
    // 몫: 장비 · 스탯 · 레벨
    var pbX = RX + 8, pbY = RY + 45, pbW = RW - 16, pbH = 25
    fillRect(g, pbX, pbY, pbW, pbH, (0x1F506B3E | 0))
    boxBorder(g, pbX, pbY, pbW, pbH, (0x556E6654 | 0))
    var colW = Math.floor(pbW / 3)
    var parts = [
      { label: '장비', value: cp.gear },
      { label: '스탯', value: cp.stat },
      { label: '레벨', value: cp.lvl }
    ]
    for (var pi = 0; pi < parts.length; pi++) {
      var pcx = pbX + colW * pi + Math.floor(colW / 2)
      if (pi > 0) fillRect(g, pbX + colW * pi, pbY + 4, 1, pbH - 8, (0x556E6654 | 0))
      drawCenterStr(g, font, parts[pi].label, pcx, pbY + 2, C.inkSoft, false)
      drawCenterStr(g, font, fmtComma(parts[pi].value), pcx, pbY + 12, C.sageDeep, false)
    }

    // ── 오른쪽 아래 — 능력치 2열 그리드 (기본 4 + 세부 전투 수치 4 + 마나) · 아담한 22px 행 ──
    if (!txStatIcon(g, 'ability', RX + 10, AY + 4, 18)) fillRect(g, RX + 14, AY + 8, 8, 8, C.sage)
    drawStr(g, font, '능력치', RX + 32, AY + 7, C.ink, false)
    var rpgOn = !!(st && st.inRrpg)
    drawRightStr(g, font, rpgOn ? 'RRPG 차원 적용 중' : '생활 월드 · 효과 없음', RX + RW - 10, AY + 7, rpgOn ? C.sageDeep : C.inkFaint, false)
    fillRect(g, RX + 10, AY + 22, RW - 20, 1, C.lineSoft)

    var efNow = st ? statEffectsFor(st, statsPlain(st)) : zeroEffects()
    var efNext = st ? statEffectsFor(st, statsWithPending(st)) : zeroEffects()
    var cellX0 = RX + 8, cellW = Math.floor((RW - 16) / 2), cellH = 22, gridY = AY + 25
    var gridRows = [
      [STAT_ROWS[0], STAT_ROWS[4]],
      [STAT_ROWS[1], STAT_ROWS[5]],
      [STAT_ROWS[2], STAT_ROWS[6]],
      [STAT_ROWS[3], STAT_ROWS[7]]
    ]
    for (var gr = 0; gr < gridRows.length; gr++) {
      for (var gc = 0; gc < 2; gc++) {
        var ab = gridRows[gr][gc]
        var cx0 = cellX0 + gc * cellW
        var gy = gridY + gr * cellH
        if ((gr + gc) % 2 === 0) fillRect(g, cx0 + 1, gy - 1, cellW - 2, cellH - 2, (0x0E506B3E | 0))
        if (!txStatIcon(g, ab.icon, cx0 + 3, gy + 3, 15)) fillRect(g, cx0 + 6, gy + 6, 9, 9, C.sage)
        drawStr(g, font, ab.label, cx0 + 21, gy + 1, C.inkSoft, false)
        var cell = abilityCellOf(ab, st, efNow, efNext, previewOn)
        var dCol = cell.delta && cell.delta.charAt(0) === '-' ? C.red : (0xFF2E7D32 | 0)
        if (previewOn && cell.delta) {
          drawRightStr(g, font, cell.delta, cx0 + cellW - 4, gy + 11, dCol, false)
          drawRightStr(g, font, cell.txt, cx0 + cellW - 4 - strW(font, cell.delta) - 4, gy + 11, C.sageDeep, false)
        } else {
          drawRightStr(g, font, cell.txt, cx0 + cellW - 4, gy + 11, C.sageDeep, false)
        }
      }
    }
    // 마나 — 마나를 쓰는 직업만 한 줄 더 (2열 그리드 아래 전체 폭)
    if (st && st.manaMax > 0) {
      var manaAb = { label: '마나', fmt: 'mana', icon: 'mana' }
      var my2 = gridY + 4 * cellH + 2
      fillRect(g, RX + 8, my2 - 1, RW - 16, 18, (0x0E506B3E | 0))
      if (!txStatIcon(g, 'mana', RX + 11, my2, 15)) fillRect(g, RX + 14, my2 + 3, 9, 9, C.sage)
      drawStr(g, font, '마나', RX + 29, my2 + 2, C.inkSoft, false)
      var mCell = abilityCellOf(manaAb, st, efNow, efNext, previewOn)
      if (previewOn && mCell.delta) {
        drawRightStr(g, font, mCell.delta, RX + RW - 12, my2 + 2, (0xFF2E7D32 | 0), false)
        drawRightStr(g, font, mCell.txt, RX + RW - 12 - strW(font, mCell.delta) - 5, my2 + 2, C.sageDeep, false)
      } else {
        drawRightStr(g, font, mCell.txt, RX + RW - 12, my2 + 2, C.sageDeep, false)
      }
    }

    // ── 오른쪽 맨 아래 — 초기화권 카드 (스탯·직업·전직 초기화 버튼 · 보유 수량 표시) ──
    var noticeOn = !!rpgResetNotice && nowMs() < rpgResetNoticeUntil
    if (noticeOn) {
      drawStr(g, font, fit(font, rpgResetNotice, RW - 16), RX + 8, CY + 3, rpgResetNoticeOk ? C.sageDeep : C.red, false)
    } else {
      drawStr(g, font, '초기화권', RX + 8, CY + 3, C.inkSoft, false)
      drawRightStr(g, font, '버튼으로만 사용', RX + RW - 8, CY + 3, C.inkFaint, false)
    }
    var resetDefs = [
      { kind: 'stat', label: '스탯 초기화', n: st ? Math.max(0, Math.floor(Number(st.statTickets) || 0)) : 0 },
      { kind: 'job', label: '직업 초기화', n: st ? Math.max(0, Math.floor(Number(st.jobTickets) || 0)) : 0 },
      { kind: 'adv', label: '전직 초기화', n: st ? Math.max(0, Math.floor(Number(st.advTickets) || 0)) : 0 }
    ]
    var rbW = 68, rbH = 24, rbGap = 4, rbY = CY + 14
    for (var ri2 = 0; ri2 < resetDefs.length; ri2++) {
      var rd = resetDefs[ri2]
      var rbx = RX + 8 + ri2 * (rbW + rbGap)
      var rHov = !!st && hit(mx, my, rbx, rbY, rbW, rbH)
      var rOn = rd.n > 0
      roundRect(g, rbx, rbY, rbW, rbH, 4, rHov ? C.cardHi : (rOn ? C.paper : C.paperDk), rHov ? C.inkGold : (rOn ? C.line : C.lineSoft))
      drawCenterStr(g, font, rd.label, rbx + rbW / 2, rbY + 2, rOn ? C.ink : C.inkFaint, false)
      drawCenterStr(g, font, '보유 ' + rd.n + '장', rbx + rbW / 2, rbY + 13, rOn ? C.sageDeep : C.inkFaint, false)
      if (st && pushClick) pushClick(rbx, rbY, rbW, rbH, 'reset:open:' + rd.kind)
    }

    // ── 호버 툴팁 (스탯 행 위에 마우스를 올리면 · 맨 위 레이어) ──
    if (hoverRow >= 0 && st) {
      var hRow = RPG_STAT_ROWS[hoverRow]
      var hTop = rowY0 + hoverRow * rowH - 2
      drawStatTooltip(g, font, hRow, st, level, LX + 150, hTop, hTop + 24)
    }

    // ── 적용 확인 모달 (맨 위 레이어) ──
    if (allocConfirmOpen && st) drawAllocModal(g, font, st, mx, my, realClick)
    // ── 초기화 확인 모달 (맨 위 레이어) ──
    else if (rpgResetModal && st) drawResetModal(g, font, st, mx, my, realClick)
  }

  // ══════════════════════════════════════════════════════════════
  // 9-1. 「내 정보」 — 능력치 · 상세 정보 (2026-12-30 리뉴얼)
  //   형락님 참고 사진(1000030634 · 1000030636) 구성:
  //     ① 능력치   : 왼쪽 닉네임·직업·칭호 + 캐릭터 미리보기 + 장착 6칸 + Lv·경험치 바
  //                  오른쪽 위 전투력 / 생존력 카드(같은 레벨 기준 대비 %) · 아래 공격 / 생존 / 기타 2열 표
  //     ② 상세 정보: 왼쪽 출처별 분해표(능력치 | 장비 | 패시브/세트 | 합계)
  //                  오른쪽 「같은 레벨 대비」 5각형 레이더(내 장비 vs 평균) + 5지표 %
  //   · 수치는 서버 rpg:detail 스냅샷(global.RpgDetail.cli.state) — 없으면 기존 클라 값으로 임시 표시.
  //   · 기존 스탯 분배·직업 선택·초기화권·전직 창은 「스탯 분배」 하위 탭(drawAllocBody)으로 그대로 보존.
  // ══════════════════════════════════════════════════════════════
  var McInvScreen = null
  try { McInvScreen = Java.loadClass('net.minecraft.client.gui.screens.inventory.InventoryScreen') } catch (eInv0) { McInvScreen = null }
  var McEquipSlot = null
  try { McEquipSlot = Java.loadClass('net.minecraft.world.entity.EquipmentSlot') } catch (eEq0) { McEquipSlot = null }

  var STATS_SUBTABS = [
    { id: 'ability', label: '능력치' },
    { id: 'detail', label: '상세 정보' },
    { id: 'alloc', label: '스탯 분배' }
  ]
  var statsSub = 'ability'

  function drawStatsSubTabs(g, font, x, y, mx, my, pushClick) {
    var sx = x
    for (var i = 0; i < STATS_SUBTABS.length; i++) {
      var tb = STATS_SUBTABS[i]
      var sw = strW(font, tb.label) + 18
      var on = (tb.id === statsSub)
      var hov = !on && hit(mx, my, sx, y, sw, 19)
      if (on) {
        roundRect(g, sx, y, sw, 19, 4, C.sage, C.sageDk)
        fillRect(g, sx + 3, y + 1, sw - 6, 1, (0x66FFF7E8 | 0))
      } else if (!txNine(g, 'frame', hov ? 'wellHot' : 'well', sx, y, sw, 19)) {
        roundRect(g, sx, y, sw, 19, 4, hov ? C.paperHi : C.paper, hov ? C.sage : C.line)
      }
      drawCenterStr(g, font, tb.label, sx + Math.round(sw / 2), y + 5, on ? C.cream : (hov ? C.ink : C.inkSoft), false)
      if (pushClick) pushClick(sx, y, sw, 19, 'stsub:' + tb.id)
      sx += sw + 3
    }
  }

  // 서버 능력치 상세 스냅샷 (client_scripts/RpgDetail_Client_v1.js 가 채운다)
  function rpgDetail() {
    try {
      var RD = (typeof global !== 'undefined' && global) ? global.RpgDetail : null
      if (RD && RD.cli && typeof RD.cli.state === 'function') return RD.cli.state()
    } catch (e0) {}
    return null
  }
  function rpgDetailShared() {
    try { return (typeof global !== 'undefined' && global) ? global.RpgDetail : null } catch (e0) { return null }
  }
  var detailLastReq = 0
  function requestDetail(force) {
    var now = nowMs()
    if (!force && now - detailLastReq < 1200) return
    detailLastReq = now
    try {
      var RD = rpgDetailShared()
      if (RD && RD.cli && typeof RD.cli.request === 'function') RD.cli.request()
    } catch (e1) {}
  }

  // ── 숫자 표기 ──────────────────────────────────────────────────
  function fmtDec(v, dec) {
    var n = Number(v)
    if (!isFinite(n) || isNaN(n)) return '—'
    var d = dec === undefined ? 1 : dec
    var s = n.toFixed(d)
    if (d > 0 && s.indexOf('.') >= 0) s = s.replace(/0+$/, '').replace(/\.$/, '')
    if (s === '-0') s = '0'
    return s
  }
  function fmtSignedVal(v, dec, unit) {
    var n = Number(v)
    if (!isFinite(n) || isNaN(n)) return '—'
    if (Math.abs(n) < 0.05) return '—'
    return (n > 0 ? '+' : '') + fmtDec(n, dec) + String(unit || '')
  }
  function fmtStatTotal(v, row) {
    var n = Number(v)
    if (!isFinite(n) || isNaN(n)) return '—'
    var u = String(row && row.unit ? row.unit : '')
    var d = row && row.dec !== undefined ? row.dec : 1
    if (d === 0) return fmtComma(Math.round(n)) + u
    return fmtDec(n, d) + u
  }
  function fmtPlainPct(v, dec) {
    var n = Number(v)
    if (!isFinite(n) || isNaN(n)) return '—'
    return fmtDec(n, dec === undefined ? 1 : dec) + '%'
  }
  function fmtSignedPct(v, dec) {
    var n = Number(v)
    if (!isFinite(n) || isNaN(n)) return '—'
    if (Math.abs(n) < 0.05) return '—'
    return (n > 0 ? '+' : '') + fmtDec(n, dec === undefined ? 1 : dec) + '%'
  }

  // ── 능력치 값 모음 (서버 상세 스냅샷 우선 · 없으면 기존 클라 값) ─────────
  function abilityInfo(st) {
    var RD = rpgDetailShared()
    var D = rpgDetail()
    var level = st ? Math.max(0, Math.floor(Number(st.level) || 0)) : (D ? D.level : 0)
    var jobId = st ? String(st.job || '') : (D ? String(D.job || '') : '')
    var info = {
      haveD: !!D, inRpg: D ? !!D.inRrpg : !!(st && st.inRrpg), level: level, jobId: jobId,
      nick: (D && D.nick) ? String(D.nick) : playerName(),
      title: (D && D.title) ? String(D.title) : '없음',
      advId: D ? String(D.adv || '') : (st ? String(st.adv || '') : ''),
      exp: st ? (Number(st.exp) || 0) : 0, need: st ? (Number(st.need) || 0) : 0,
      atk: NaN, ranged: NaN, critC: NaN, critD: NaN, cdr: NaN, aspd: NaN,
      hp: NaN, def: NaN, dr: NaN, kb: NaN, mana: NaN, manaMax: NaN, mreg: NaN, move: NaN, dodge: NaN,
      critMult: NaN, bl: null, power: NaN, basePower: 0, powerPct: -1, surv: NaN, baseSurv: 0, survPct: -1
    }
    if (D) {
      info.atk = D.atk; info.ranged = D.ranged; info.critC = D.critC; info.critD = D.critD
      info.cdr = D.cdr; info.aspd = D.aspd; info.hp = D.hp; info.def = D.def; info.dr = D.dr; info.kb = D.kb
      info.mana = D.mana; info.manaMax = D.manaMax; info.mreg = D.mreg; info.move = D.move; info.dodge = D.dodge
      info.critMult = D.critMult
    } else if (st && st.inRrpg && RD) {
      // 상세 스냅샷이 오기 전 잠깐 — 기존 클라 계산으로 자리만 채운다
      var GSd = (typeof global !== 'undefined' && global) ? global.RpgGearStats : null
      var atk0 = attrNum('ATTACK_DAMAGE')
      if ((isNaN(atk0) || !isFinite(atk0)) && GSd && GSd.cli && typeof GSd.cli.attack === 'function') atk0 = Number(GSd.cli.attack())
      var def0 = NaN
      if (GSd && GSd.cli && typeof GSd.cli.defense === 'function') def0 = Number(GSd.cli.defense())
      if (isNaN(def0) || !isFinite(def0)) def0 = attrNum('ARMOR')
      var ef0 = statEffectsFor(st, statsPlain(st))
      info.atk = atk0
      info.def = def0
      info.hp = attrNum('MAX_HEALTH')
      info.critC = (Number(st.critChance) || 0) * 100
      info.critD = (Number(st.critDmg) || 1.5) * 100
      info.cdr = (Number(st.cdr) || 0) * 100
      info.aspd = (Number(ef0.aspd) || 0) * 100
      if (isFinite(def0) && def0 > 0) {
        info.dr = RD.damageReductionOf(def0) * 100
        info.kb = RD.knockbackOf(def0) * 100
      }
      info.mana = Number(st.mana) || 0
      info.manaMax = Number(st.manaMax) || 0
      info.mreg = Number(st.manaRegen) || 0
      info.critMult = RD.critMultOf(info.critC, info.critD)
    }
    var bl = null
    if (RD && typeof RD.baseline === 'function') bl = RD.baseline(level, jobId)
    info.bl = bl
    if (st && st.inRrpg) {
      var cpH = combatPowerOf(st)
      info.power = cpH ? cpH.total : NaN
      if (RD && isFinite(Number(info.hp)) && isFinite(Number(info.def))) {
        info.surv = RD.survivalOf(info.hp, info.def, (Number(info.dr) || 0) / 100, (Number(info.kb) || 0) / 100, info.manaMax)
      }
    }
    if (bl) {
      info.basePower = bl.power
      info.baseSurv = bl.survival
      info.powerPct = (st && st.inRrpg) ? RD.pctOf(info.power, bl.power) : -1
      info.survPct = (st && st.inRrpg) ? RD.pctOf(info.surv, bl.survival) : -1
    }
    return info
  }

  // 같은 레벨 대비 5축 % — 공격력 · 치명타(기대 배율) · 마나 · 생명력 · 방어력 (기준 0 이하면 -1 → '—')
  function radarPcts(info) {
    var out = []
    var RD = rpgDetailShared()
    var bl = info.bl
    var i
    if (!bl || !info.inRpg || !RD) {
      for (i = 0; i < 5; i++) out.push(-1)
      return out
    }
    out.push(RD.pctOf(info.atk, bl.atk))
    out.push(RD.pctOf(info.critMult, bl.critMult))
    out.push(RD.pctOf(info.manaMax, bl.mana))
    out.push(RD.pctOf(info.hp, bl.hp))
    out.push(RD.pctOf(info.def, bl.def))
    return out
  }

  // ── 장착 칸 · 캐릭터 미리보기 ────────────────────────────────────
  function stackEmptyOf(st) {
    if (!st) return true
    try { if (typeof st.isEmpty === 'function' && st.isEmpty()) return true } catch (e0) {}
    var id = ''
    try { id = String(st.id === undefined || st.id === null ? '' : st.id) } catch (e1) { id = '' }
    if (!id) { try { id = String(st.getItem ? st.getItem() : '') } catch (e2) { id = '' } }
    return (!id || id === 'minecraft:air' || id === 'air')
  }
  function equipStackOf(slotName) {
    if (!mc || !mc.player) return null
    var s = String(slotName || '')
    // 다른 화면(RpgGearStats_Client wornStackOf · RpgFastBow_Client)과 같은 방식 — 플레이어 장비 속성 먼저
    try {
      if (s === 'HEAD') return mc.player.headArmorItem
      if (s === 'CHEST') return mc.player.chestArmorItem
      if (s === 'LEGS') return mc.player.legsArmorItem
      if (s === 'FEET') return mc.player.feetArmorItem
      if (s === 'MAINHAND') return mc.player.mainHandItem
      if (s === 'OFFHAND') return mc.player.offHandItem
    } catch (e1) {}
    try {
      if (McEquipSlot && typeof mc.player.getItemBySlot === 'function') {
        var slot = McEquipSlot[s]
        if (slot !== undefined && slot !== null) return mc.player.getItemBySlot(slot)
      }
    } catch (e0) {}
    return null
  }
  function drawPreviewFallback(g, cx, by) {
    // 캐릭터 미리보기를 그리지 못했을 때 자리에 남는 실루엣 (빈 상자 금지)
    fillRect(g, cx - 11, by - 62, 22, 22, C.sageDeep)
    fillRect(g, cx - 12, by - 40, 24, 26, C.sage)
    fillRect(g, cx - 18, by - 38, 6, 18, C.sageDk)
    fillRect(g, cx + 12, by - 38, 6, 18, C.sageDk)
    fillRect(g, cx - 11, by - 14, 10, 14, C.sageDk)
    fillRect(g, cx + 1, by - 14, 10, 14, C.sageDk)
  }
  // 바닐라 인벤토리 미리보기(renderEntityInInventoryFollowsMouse)를 그대로 쓴다 — Life_Client 와 같은 방식
  function drawPlayerPreview(g, x, y, w, h, mx, my) {
    var drew = false
    var pushed = false
    try {
      if (mc && mc.player && McInvScreen && typeof McInvScreen.renderEntityInInventoryFollowsMouse === 'function') {
        var sc = Math.round(h * 0.36)
        if (sc < 16) sc = 16
        g.pose().pushPose()
        pushed = true
        g.pose().translate(0, 0, 100)
        McInvScreen.renderEntityInInventoryFollowsMouse(g, x + 2, y + 2, x + w - 2, y + h, sc, 0.0625, mx, my, mc.player)
        drew = true
      }
    } catch (ePv) { drew = false }
    if (pushed) { try { g.pose().popPose() } catch (ePv2) {} }
    if (!drew) drawPreviewFallback(g, x + Math.round(w / 2), y + h - 6)
  }

  // ── 선 · 다각형 (레이더) ─────────────────────────────────────────
  function drawLine(g, x1, y1, x2, y2, col) {
    var ax = Math.round(x1), ay = Math.round(y1), bx = Math.round(x2), by = Math.round(y2)
    var dx = Math.abs(bx - ax), dy = Math.abs(by - ay)
    var sx = ax < bx ? 1 : -1, sy = ay < by ? 1 : -1
    var err = dx - dy
    var guard = 0
    while (guard < 400) {
      guard++
      fillRect(g, ax, ay, 1, 1, col)
      if (ax === bx && ay === by) break
      var e2 = err * 2
      if (e2 > -dy) { err -= dy; ax += sx }
      if (e2 < dx) { err += dx; ay += sy }
    }
  }
  function pentPointOf(cx, cy, r, i) {
    var rad = (-90 + 72 * i) * Math.PI / 180
    return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) }
  }
  function pentPointsOf(cx, cy, r) {
    var pts = []
    for (var i = 0; i < 5; i++) pts.push(pentPointOf(cx, cy, r, i))
    return pts
  }
  function strokePoly(g, pts, col) {
    for (var i = 0; i < pts.length; i++) {
      var pa = pts[i], pb = pts[(i + 1) % pts.length]
      drawLine(g, pa.x, pa.y, pb.x, pb.y, col)
    }
  }
  // 볼록 다각형 채우기 — 가로 스캔라인 (레이더 오각형 전용)
  function fillPoly(g, pts, col) {
    var n = pts.length
    if (n < 3) return
    var minY = pts[0].y, maxY = pts[0].y
    var i
    for (i = 1; i < n; i++) {
      if (pts[i].y < minY) minY = pts[i].y
      if (pts[i].y > maxY) maxY = pts[i].y
    }
    var y0 = Math.ceil(minY), y1 = Math.floor(maxY)
    var y
    for (y = y0; y <= y1; y++) {
      var xa = NaN, xb = NaN
      var yy = y + 0.5
      for (i = 0; i < n; i++) {
        var p1 = pts[i], p2 = pts[(i + 1) % n]
        if ((p1.y <= yy && p2.y > yy) || (p2.y <= yy && p1.y > yy)) {
          var tt = (yy - p1.y) / (p2.y - p1.y)
          var xx = p1.x + tt * (p2.x - p1.x)
          if (isNaN(xa)) xa = xx
          else if (isNaN(xb)) xb = xx
        }
      }
      if (!isNaN(xa) && !isNaN(xb)) {
        var lx = Math.min(xa, xb), rx = Math.max(xa, xb)
        var wpx = Math.max(1, Math.round(rx) - Math.round(lx))
        fillRect(g, Math.round(lx), y, wpx, 1, col)
      }
    }
  }

  // ── 능력치 탭 — 왼쪽 정보 카드 · 전투력/생존력 카드 · 공격/생존/기타 표 ────────
  function drawCombatCard(g, font, x, y, w, h, label, value, pct, hov) {
    roundRect(g, x, y, w, h, 5, hov ? C.sage : C.sageDeep, hov ? C.sageHi : C.sageDk)
    fillRect(g, x + 4, y + 1, w - 8, 1, (0x66FFF7E0 | 0))
    fillRect(g, x + 4, y + h - 2, w - 8, 1, (0x33000000 | 0))
    drawStr(g, font, label, x + 11, y + 8, C.sageLight, false)
    var ratioTxt = (pct !== undefined && pct !== null && pct >= 0) ? ('기준의 ' + pct + '%') : '기준 —'
    drawRightStr(g, font, ratioTxt, x + w - 12, y + 8, (0xFFFFE08A | 0), false)
    drawTextScaled(g, font, String(value), x + 11, y + 22, 1.9, C.cream, false)
    drawRightStr(g, font, '›', x + w - 14, y + 27, (0xCCFFF7E0 | 0), false)
  }

  // 한 묶음(공격·생존·기타) — 제목 + 밑줄 + 2열 행. 다음 y 를 돌려준다.
  function drawInfoSection(g, font, x1, x2, colW, y, title, rows) {
    drawStr(g, font, title, x1, y, C.sageDeep, false)
    fillRect(g, x1, y + 11, colW * 2 - 6, 1, (0x556E6654 | 0))
    var ry = y + 15
    for (var i = 0; i < rows.length; i++) {
      var row = rows[i]
      drawStr(g, font, row[0], x1, ry, C.inkSoft, false)
      drawRightStr(g, font, row[1], x1 + colW - 12, ry, C.ink, false)
      if (row.length > 2 && row[2]) {
        drawStr(g, font, row[2], x2, ry, C.inkSoft, false)
        drawRightStr(g, font, row[3], x2 + colW - 6, ry, C.ink, false)
      }
      ry += 15
    }
    return ry
  }

  function drawStatsAbilityBody(g, font, mx, my, pushClick, st) {
    requestDetail(false)
    var info = abilityInfo(st)
    var on = info.inRpg
    var LX = 56, LY = 42, LW = 186, LH = 262
    if (!txNine(g, 'frame', 'card', LX, LY, LW, LH)) roundRect(g, LX, LY, LW, LH, 6, C.card, C.line)

    // ── 왼쪽 — 닉네임 · 직업 · 칭호 ──
    var curJob = rpgJobById(info.jobId)
    var advDef = info.advId ? rpgAdvById(info.advId) : null
    var jobTxt = curJob ? (curJob.label + (advDef && advDef.job === curJob.id ? ' · ' + advDef.label : '')) : '무직'
    var jw = Math.max(24, strW(font, jobTxt) + 12)
    var jx = LX + LW - 8 - jw
    drawTextScaled(g, font, fit(font, info.nick, jx - LX - 14), LX + 10, LY + 7, 1.12, C.ink, false)
    if (!txNine(g, 'frame', 'well', jx, LY + 6, jw, 14)) roundRect(g, jx, LY + 6, jw, 14, 3, C.paper, C.line)
    drawCenterStr(g, font, jobTxt, jx + Math.round(jw / 2), LY + 9, C.sageDeep, false)
    var hasTitle = !!(info.title && info.title !== '없음')
    var titleTxt = hasTitle ? ('[' + info.title + ']') : '칭호 없음'
    drawStr(g, font, fit(font, titleTxt, LW - 20), LX + 10, LY + 24, hasTitle ? C.sageDeep : C.inkFaint, false)

    // ── 캐릭터 미리보기 상자 ──
    var pvX = LX + 10, pvY = LY + 38, pvW = LW - 20, pvH = 140
    if (!txNine(g, 'frame', 'well', pvX, pvY, pvW, pvH)) roundRect(g, pvX, pvY, pvW, pvH, 4, C.paperDk, C.line)
    fillRect(g, pvX + 2, pvY + 2, pvW - 4, pvH - 4, (0x33506B3E | 0))
    drawPlayerPreview(g, pvX + 2, pvY + 4, pvW - 4, pvH - 8, mx, my)

    // ── 장착 6칸 (투구 · 갑옷 · 바지 · 신발 · 주무기 · 보조손) ──
    var eqDefs = [
      { slot: 'HEAD', icon: 'armor_helmet', kind: 'icon' },
      { slot: 'CHEST', icon: 'armor_chest', kind: 'icon' },
      { slot: 'LEGS', icon: 'armor_leggings', kind: 'icon' },
      { slot: 'FEET', icon: 'armor_boots', kind: 'icon' },
      { slot: 'MAINHAND', icon: 'atk', kind: 'stat' },
      { slot: 'OFFHAND', icon: 'armor_shield', kind: 'icon' }
    ]
    var ecell = 24, egap = 2
    var eqX0 = LX + Math.round((LW - (eqDefs.length * ecell + (eqDefs.length - 1) * egap)) / 2)
    var eqY = LY + 184
    for (var ei = 0; ei < eqDefs.length; ei++) {
      var ed = eqDefs[ei]
      var ex = eqX0 + ei * (ecell + egap)
      roundRect(g, ex, eqY, ecell, ecell, 3, C.paper, C.line)
      fillRect(g, ex + 1, eqY + 1, ecell - 2, ecell - 2, (0x14506B3E | 0))
      var stk = equipStackOf(ed.slot)
      var isEmpty = stackEmptyOf(stk)
      if (!isEmpty) {
        try { g.renderItem(stk, ex + 4, eqY + 4) } catch (eRi) { isEmpty = true }
      }
      if (isEmpty) {
        var iconOk = false
        if (ed.kind === 'stat') iconOk = txStatIcon(g, ed.icon, ex + 5, eqY + 5, 14)
        else iconOk = txIcon(g, ed.icon, ex + 5, eqY + 5, 14)
        if (!iconOk) fillRect(g, ex + 8, eqY + 8, 8, 8, C.paperDk)
        // 빈 칸 — 유령 아이콘을 양피지로 살짝 덮어 비어 있음을 표시
        fillRect(g, ex + 1, eqY + 1, ecell - 2, ecell - 2, (0x99CFC4AE | 0))
      }
    }

    // ── Lv · 경험치 바 ──
    var maxLvA = 100
    try {
      var RCapA = global.RpgLevel
      if (RCapA && RCapA.MAX_LEVEL) maxLvA = Number(RCapA.MAX_LEVEL) || 100
    } catch (eCapA) {}
    var maxedA = info.level >= maxLvA
    var lvTxt = 'Lv.' + info.level + (maxedA ? ' MAX' : '')
    drawTextScaled(g, font, lvTxt, LX + 10, LY + 210, 1.3, C.ink, false)
    var expPct = 0
    if (maxedA) expPct = 100
    else if (info.need > 0) expPct = Math.max(0, Math.min(100, Math.floor(info.exp / info.need * 100)))
    drawRightStr(g, font, maxedA ? 'MAX' : (expPct + '%'), LX + LW - 10, LY + 214, C.sageDeep, false)
    var bxA = LX + 10, byA = LY + 234, bwA = LW - 20, bhA = 7
    roundRect(g, bxA, byA, bwA, bhA, 3, C.paperDk, C.line)
    if (expPct > 0) {
      var fwA = Math.max(3, Math.round((bwA - 2) * expPct / 100))
      fillRect(g, bxA + 1, byA + 1, fwA, bhA - 2, C.sage)
      fillRect(g, bxA + 1, byA + 1, fwA, 2, C.sageHi)
    }

    // ── 오른쪽 위 — 전투력 · 생존력 카드 (같은 레벨 기준 대비 %) ──
    var cw2 = 172, ch2 = 52, cgap = 8
    var c1x = 248, c2x = c1x + cw2 + cgap, cy2 = 42
    var p1Hov = hit(mx, my, c1x, cy2, cw2, ch2)
    var p2Hov = hit(mx, my, c2x, cy2, cw2, ch2)
    drawCombatCard(g, font, c1x, cy2, cw2, ch2, '전투력', on ? fmtComma(info.power) : '—', info.powerPct, p1Hov)
    drawCombatCard(g, font, c2x, cy2, cw2, ch2, '생존력', on ? fmtComma(info.surv) : '—', info.survPct, p2Hov)
    if (pushClick) {
      pushClick(c1x, cy2, cw2, ch2, 'stsub:detail')
      pushClick(c2x, cy2, cw2, ch2, 'stsub:detail')
    }

    // ── 오른쪽 아래 — 공격 / 생존 / 기타 2열 표 ──
    var BX = 248, BY = 100, BW = 352, BH = 204
    if (!txNine(g, 'frame', 'card', BX, BY, BW, BH)) roundRect(g, BX, BY, BW, BH, 6, C.card, C.line)
    var colW = 166, x1 = BX + 10, x2 = x1 + colW
    var yS = BY + 10
    yS = drawInfoSection(g, font, x1, x2, colW, yS, '공격', [
      ['공격력', on ? fmtDec(info.atk, 1) : '—', '원거리 공격력', (on && info.ranged > 0) ? fmtDec(info.ranged, 1) : '—'],
      ['치명타 확률', on ? fmtPlainPct(info.critC, 1) : '—', '치명타 피해', on ? fmtPlainPct(info.critD, 0) : '—'],
      ['쿨타임 감소', on ? fmtPlainPct(info.cdr, 1) : '—', '공격 속도', (on && info.aspd > 0) ? fmtSignedPct(info.aspd, 1) : '—']
    ])
    yS += 6
    yS = drawInfoSection(g, font, x1, x2, colW, yS, '생존', [
      ['생명력', on ? fmtDec(info.hp, 1) : '—', '방어력', on ? fmtDec(info.def, 1) : '—'],
      ['받는 피해 감소', (on && info.dr > 0) ? fmtPlainPct(info.dr, 0) : '—', '넉백 저항', (on && info.kb > 0) ? fmtPlainPct(info.kb, 1) : '—']
    ])
    yS += 6
    yS = drawInfoSection(g, font, x1, x2, colW, yS, '기타', [
      ['마나', (on && info.manaMax > 0) ? (fmtComma(info.mana) + ' / ' + fmtComma(info.manaMax)) : '—', '마나 회복', (on && info.mreg > 0) ? (fmtDec(info.mreg, 2) + '/초') : '—'],
      ['이동 속도', (on && info.move > 0) ? fmtSignedPct(info.move, 1) : '—', '구르기 재충전', (on && info.dodge > 0) ? fmtSignedPct(info.dodge, 0) : '—']
    ])
    // 안내 + 상세 정보 바로가기
    drawStr(g, font, fit(font, on ? '기준 = 같은 레벨 권장 장비 · 스탯' : 'RRPG 차원에서만 적용돼요', 240), x1, BY + BH - 24, C.inkFaint, false)
    var lx2 = BX + BW - 10 - 66, ly2 = BY + BH - 27, lw2 = 66, lh2 = 16
    var lHov = hit(mx, my, lx2, ly2, lw2, lh2)
    if (!txNine(g, 'frame', lHov ? 'wellHot' : 'well', lx2, ly2, lw2, lh2)) roundRect(g, lx2, ly2, lw2, lh2, 4, lHov ? C.paperHi : C.paper, lHov ? C.sage : C.line)
    drawCenterStr(g, font, '상세 정보 ›', lx2 + Math.round(lw2 / 2), ly2 + 4, lHov ? C.ink : C.sageDeep, false)
    if (pushClick) pushClick(lx2, ly2, lw2, lh2, 'stsub:detail')
  }

  // ── 상세 정보 탭 — 출처별 분해표 · 같은 레벨 대비 레이더 ────────────────
  function drawStatsDetailBody(g, font, mx, my, pushClick, st) {
    requestDetail(false)
    var D = rpgDetail()
    var info = abilityInfo(st)
    var RD = rpgDetailShared()
    var on = !!(D && D.inRrpg)

    // ── 왼쪽 — 출처별 분해표 ──
    var TX = 56, TY = 42, TW = 326, TH = 262
    if (!txNine(g, 'frame', 'card', TX, TY, TW, TH)) roundRect(g, TX, TY, TW, TH, 6, C.card, C.line)
    var colAx = 175, colGx = 222, colPx = 282, colTx = 346
    var hdrY = TY + 7
    drawCenterStr(g, font, '능력치', colAx, hdrY, C.inkSoft, false)
    drawCenterStr(g, font, '장비', colGx, hdrY, C.inkSoft, false)
    drawCenterStr(g, font, '패시브/세트', colPx, hdrY, C.inkSoft, false)
    drawCenterStr(g, font, '합계', colTx, hdrY, C.sageDeep, false)
    fillRect(g, TX + 8, TY + 19, TW - 16, 1, (0xAA6E6654 | 0))

    var rowsAll = (RD && RD.ROWS) ? RD.ROWS : []
    var groupsAll = (RD && RD.GROUPS) ? RD.GROUPS : ['공격', '생존', '기타']
    var yT = TY + 24
    var rowIdx = 0
    for (var gi = 0; gi < groupsAll.length; gi++) {
      var grp = groupsAll[gi]
      drawSectionTitle(g, font, 64, yT, grp, 310)
      yT += 16
      for (var ri = 0; ri < rowsAll.length; ri++) {
        var row = rowsAll[ri]
        if (row.grp !== grp) continue
        if (rowIdx % 2 === 0) fillRect(g, 62, yT - 2, 314, 14, (0x0E506B3E | 0))
        drawStr(g, font, row.label, 64, yT, C.ink, false)
        var va = on ? Number(D[row.id + '_a']) : NaN
        var vg = on ? Number(D[row.id + '_g']) : NaN
        var vp = on ? Number(D[row.id + '_p']) : NaN
        var vt = on ? Number(D[row.id + '_t']) : NaN
        drawRightStr(g, font, fmtSignedVal(va, row.dec, row.unit), 196, yT, C.inkSoft, false)
        drawRightStr(g, font, fmtSignedVal(vg, row.dec, row.unit), 244, yT, C.inkSoft, false)
        drawRightStr(g, font, fmtSignedVal(vp, row.dec, row.unit), 314, yT, C.inkSoft, false)
        drawRightStr(g, font, fmtStatTotal(vt, row), 372, yT, C.sageDeep, false)
        yT += 15
        rowIdx++
      }
      yT += 4
    }
    var footTxt = on ? '장비 = 기본값 + 무기 · 방어구 · 장신구' : (D ? '생활 월드 — RRPG 능력치는 RRPG 차원에서만 적용돼요' : '능력치 불러오는 중…')
    drawStr(g, font, fit(font, footTxt, TW - 16), 64, TY + TH - 14, C.inkFaint, false)

    // ── 오른쪽 — 같은 레벨 대비 레이더 ──
    var PX = 388, PY = 42, PW = 212, PH = 262
    if (!txNine(g, 'frame', 'card', PX, PY, PW, PH)) roundRect(g, PX, PY, PW, PH, 6, C.card, C.line)
    roundRect(g, PX + 2, PY + 2, PW - 4, 17, 4, C.sageDeep, C.sageDk)
    fillRect(g, PX + 6, PY + 3, PW - 12, 1, (0x55FFF7E0 | 0))
    drawStr(g, font, '같은 레벨 대비', PX + 10, PY + 6, C.cream, false)

    // 범례 — 내 장비(금) · 평균(회색 100% 오각형)
    var lgy = PY + 24
    fillRect(g, PX + 10, lgy + 1, 7, 7, (0xFFB8893C | 0))
    boxBorder(g, PX + 10, lgy + 1, 7, 7, (0xFF7A5B1E | 0))
    drawStr(g, font, '내 장비', PX + 21, lgy, C.inkSoft, false)
    fillRect(g, PX + 68, lgy + 1, 7, 7, (0xFF8A8577 | 0))
    boxBorder(g, PX + 68, lgy + 1, 7, 7, (0xFF5E594E | 0))
    drawStr(g, font, '평균', PX + 79, lgy, C.inkSoft, false)
    drawRightStr(g, font, '권장 기준', PX + PW - 10, lgy, C.inkFaint, false)

    var cxm = PX + 106, cym = PY + 130
    var rOut = 62
    var rMax = (RD && RD.RADAR_MAX_PCT) ? Number(RD.RADAR_MAX_PCT) : 150
    var r100 = rOut * 100 / rMax
    // 격자 — 50% · 100%(평균) · 150%(바깥)
    strokePoly(g, pentPointsOf(cxm, cym, rOut * 0.5), (0x336E6654 | 0))
    strokePoly(g, pentPointsOf(cxm, cym, rOut), (0x886E6654 | 0))
    var axPtsOut = pentPointsOf(cxm, cym, rOut)
    for (var si = 0; si < axPtsOut.length; si++) drawLine(g, cxm, cym, axPtsOut[si].x, axPtsOut[si].y, (0x336E6654 | 0))
    // 평균 — 기준 100% 오각형
    var avgPts = pentPointsOf(cxm, cym, r100)
    fillPoly(g, avgPts, (0x558A8577 | 0))
    strokePoly(g, avgPts, (0xFF6E695C | 0))
    // 내 장비 — 축마다 기준 대비 %
    var pcts = radarPcts(info)
    if (on) {
      var myPts = []
      for (var pi = 0; pi < 5; pi++) {
        var pv = pcts[pi] < 0 ? 0 : pcts[pi]
        var frac = pv / rMax
        if (frac < 0.03) frac = 0.03
        if (frac > 1) frac = 1
        myPts.push(pentPointOf(cxm, cym, rOut * frac, pi))
      }
      fillPoly(g, myPts, (0x66C9A85A | 0))
      strokePoly(g, myPts, (0xFF8A6220 | 0))
      for (var di = 0; di < myPts.length; di++) fillRect(g, Math.round(myPts[di].x) - 1, Math.round(myPts[di].y) - 1, 2, 2, (0xFF8A6220 | 0))
    }
    // 축 이름
    drawCenterStr(g, font, '공격력', cxm, cym - rOut - 16, C.inkSoft, false)
    drawStr(g, font, '치명타', cxm + rOut - 3, cym - 25, C.inkSoft, false)
    drawStr(g, font, '마나', cxm + Math.round(rOut * 0.59) + 6, cym + Math.round(rOut * 0.81) + 1, C.inkSoft, false)
    drawRightStr(g, font, '생명력', cxm - Math.round(rOut * 0.59) - 6, cym + Math.round(rOut * 0.81) + 1, C.inkSoft, false)
    drawRightStr(g, font, '방어력', cxm - rOut + 1, cym - 25, C.inkSoft, false)

    // 5지표 % — 공격력 · 치명타 · 마나 · 생명력 · 방어력
    fillRect(g, PX + 10, PY + 193, PW - 20, 1, (0x446E6654 | 0))
    var axLabels = ['공격력', '치명타', '마나', '생명력', '방어력']
    var mty = PY + 199
    for (var mi = 0; mi < axLabels.length; mi++) {
      var mp = pcts[mi]
      drawStr(g, font, axLabels[mi], PX + 12, mty, C.inkSoft, false)
      var mTxt = mp >= 0 ? (mp + '%') : '—'
      var mCol = mp < 0 ? C.inkFaint : (mp >= 100 ? (0xFF2E7D32 | 0) : (mp >= 70 ? C.ink : C.red))
      drawRightStr(g, font, mTxt, PX + PW - 20, mty, mCol, false)
      drawStr(g, font, '›', PX + PW - 15, mty, C.inkFaint, false)
      mty += 12
    }
  }

  // 「내 정보」 맨 몸 — 하위 탭 분기 (능력치 · 상세 정보 · 기존 스탯 분배)
  function drawStatsBody(g, font, mx, my, realClick) {
    var stD = rpgState()
    if (!stD) {
      var nowD = nowMs()
      if (nowD - rpgLastSyncReq > 2000) { rpgLastSyncReq = nowD; rpgRequest('sync', '') }
    }
    if (statsSub === 'detail') { drawStatsDetailBody(g, font, mx, my, realClick, stD); return }
    if (statsSub === 'alloc') { drawAllocBody(g, font, mx, my, realClick); return }
    drawStatsAbilityBody(g, font, mx, my, realClick, stD)
  }

  // ══════════════════════════════════════════════════════════════
  // 9-2. 직업 초기화권 재선택 창 — 5개 직업을 한눈에 비교하고 선택·확정
  //   톤: 밝은 베이지/회색(#A99B84 · #453D33). 창을 닫거나 취소하면 서버로 아무것도 보내지 않는다(미소모).
  // ══════════════════════════════════════════════════════════════
  function drawJobResetBody(g, font, mx, my, pushClick) {
    var BX = 60, BY = 46, BW = 534, BH = 246
    var st = rpgState()
    var curJob = st ? rpgJobById(st.job) : null
    var curId = curJob ? curJob.id : ''
    var jobDefs = rpgJobDefs()
    var selId = rpgJobResetSel
    var selJob = selId ? rpgJobById(selId) : null
    var i, k

    roundRect(g, BX, BY, BW, BH, 6, JC.bg, JC.edge)
    fillRect(g, BX + 5, BY + 2, BW - 10, 1, (0x55FFF7E8 | 0))

    drawTextScaled(g, font, '직업 다시 선택', BX + 14, BY + 7, 1.35, JC.ink, false)
    drawStr(g, font, '직업 초기화권 · 새 직업을 확정할 때만 1개 소모 · 전사/도적/궁수/법사 4직업', BX + 128, BY + 11, JC.inkSoft, false)
    var curTxt = '현재: ' + (curJob ? curJob.label : '없음')
    var curW = Math.max(46, strW(font, curTxt) + 14)
    var curX = BX + BW - 14 - curW
    roundRect(g, curX, BY + 7, curW, 15, 3, JC.paper, JC.line)
    drawCenterStr(g, font, curTxt, curX + curW / 2, BY + 11, JC.sageDeep, false)
    fillRect(g, BX + 12, BY + 26, BW - 24, 1, JC.lineSoft)

    // 4개 직업 카드 — 역할 · 주요 스탯 · 패시브 · Lv.1/Lv.5 스킬 · Lv.1 장비 (2026-12-24 도사 제거 → 4직업)
    var cardW = 122, gap = 6, cardX0 = BX + 14, cardY = BY + 31, cardH = 170
    for (i = 0; i < jobDefs.length; i++) {
      var job = jobDefs[i]
      var x = cardX0 + i * (cardW + gap)
      var sel = (job.id === selId)
      var isCur = (job.id === curId)
      var hov = hit(mx, my, x, cardY, cardW, cardH)
      roundRect(g, x, cardY, cardW, cardH, 4, sel ? JC.cardHi : (hov ? JC.cardHi : JC.card), sel ? JC.sage : JC.line)
      if (sel) boxBorder(g, x + 1, cardY + 1, cardW - 2, cardH - 2, JC.sageHi)
      var accent = (0xFF000000 | (Number(job.color) || 0x777777)) | 0
      fillRect(g, x + 3, cardY + 3, cardW - 6, 3, accent)
      drawCenterScaled(g, font, job.label, x + cardW / 2, cardY + 7, 1.35, sel ? JC.sageDeep : JC.ink, false)
      drawCenterStr(g, font, (isCur ? '현재 · ' : '') + job.role, x + cardW / 2, cardY + 21, isCur ? JC.sageDeep : JC.inkSoft, false)
      fillRect(g, x + 7, cardY + 32, cardW - 14, 1, JC.lineSoft)
      drawStr(g, font, '주요 스탯', x + 7, cardY + 36, JC.inkFaint, false)
      drawStr(g, font, job.mainStats, x + 7, cardY + 45, JC.sageDeep, false)
      var pLines = wrapText(font, job.passive, cardW - 16)
      for (k = 0; k < pLines.length && k < 4; k++) {
        var pLine = pLines[k]
        if (k === 3 && pLines.length > 4) pLine = fit(font, pLine + '…', cardW - 16)
        drawStr(g, font, pLine, x + 7, cardY + 56 + k * 10, JC.inkSoft, false)
      }
      fillRect(g, x + 7, cardY + 97, cardW - 14, 1, JC.lineSoft)
      var skList = []
      try {
        if (typeof global !== 'undefined' && global.RpgSkill && typeof global.RpgSkill.forJob === 'function') skList = global.RpgSkill.forJob(job.id)
      } catch (eSk) { skList = [] }
      for (k = 0; k < 2; k++) {
        var sk = skList[k]
        var sy = cardY + 101 + k * 30
        if (sk) {
          drawStr(g, font, fit(font, sk.name, cardW - 34), x + 7, sy, JC.ink, false)
          drawRightStr(g, font, 'Lv.' + sk.unlock, x + cardW - 7, sy, JC.sageDeep, false)
          var eLines = wrapText(font, sk.effectShort, cardW - 16)
          if (eLines.length > 0) drawStr(g, font, eLines[0], x + 7, sy + 10, JC.inkFaint, false)
          if (eLines.length > 1) drawStr(g, font, fit(font, eLines.slice(1).join(' '), cardW - 16), x + 7, sy + 19, JC.inkFaint, false)
        }
      }
      drawStr(g, font, fit(font, '장비: ' + job.weaponName, cardW - 14), x + 7, cardY + cardH - 11, JC.inkFaint, false)
      if (pushClick) pushClick(x, cardY, cardW, cardH, 'jreset:pick:' + job.id)
    }

    // 아래 안내 + 취소/확정
    var notice = ''
    var noticeCol = JC.inkSoft
    if (rpgJobResetMsg) { notice = rpgJobResetMsg; noticeCol = JC.red }
    else if (rpgJobResetBusy) { notice = '직업 초기화권을 확인하는 중…'; noticeCol = JC.inkSoft }
    else if (!selJob) { notice = '다시 선택할 직업을 고르세요'; noticeCol = JC.inkSoft }
    else if (selId === curId) { notice = '현재 직업이에요 — 다른 직업을 선택하세요'; noticeCol = JC.red }
    else { notice = '선택: ' + selJob.label + ' · 확정하면 직업 초기화권 1개가 소모됩니다'; noticeCol = JC.ink }
    drawStr(g, font, fit(font, notice, 340), BX + 14, BY + BH - 34, noticeCol, false)
    drawStr(g, font, '창을 닫거나 취소하면 초기화권은 소모되지 않아요', BX + 14, BY + BH - 20, JC.inkFaint, false)

    var btnH = 20, btnY = BY + BH - 31
    var cancelW = 58, confirmW = 88
    var confirmX = BX + BW - 14 - confirmW
    var cancelX = confirmX - 6 - cancelW
    var cancelHov = hit(mx, my, cancelX, btnY, cancelW, btnH)
    roundRect(g, cancelX, btnY, cancelW, btnH, 3, cancelHov ? JC.cardHi : JC.paper, JC.line)
    drawCenterStr(g, font, '취소', cancelX + cancelW / 2, btnY + 5, JC.ink, false)
    if (pushClick) pushClick(cancelX, btnY, cancelW, btnH, 'jreset:cancel')
    var confirmOn = !!(selJob && selId !== curId && !rpgJobResetBusy)
    var confirmHov = confirmOn && hit(mx, my, confirmX, btnY, confirmW, btnH)
    roundRect(g, confirmX, btnY, confirmW, btnH, 3, confirmOn ? (confirmHov ? JC.sageHi : JC.sage) : JC.card, confirmOn ? JC.sageDk : JC.lineSoft)
    drawCenterStr(g, font, '이 직업 확정', confirmX + confirmW / 2, btnY + 5, confirmOn ? JC.cream : JC.inkFaint, false)
    if (confirmOn && pushClick) pushClick(confirmX, btnY, confirmW, btnH, 'jreset:confirm')
  }

  // ══════════════════════════════════════════════════════════════
  // 9-3. 전직 8종 창 — Lv.20 달성 + 1번째 보스 처치 후 해금 (2026-12-24)
  //   수호기사/광전사 · 암살자/쌍검사 · 레인저/저격수 · 원소술사/성직자
  //   현재 직업의 카드만 누를 수 있다. 조건 미달이면 안내만 띄운다(서버도 같은 조건으로 막는다).
  // ══════════════════════════════════════════════════════════════
  function drawAdvanceBody(g, font, mx, my, pushClick) {
    var BX = 60, BY = 46, BW = 534, BH = 246
    var st = rpgState()
    var curJob = st ? rpgJobById(st.job) : null
    var curJobId = curJob ? curJob.id : ''
    var advNow = rpgAdvOfState(st)
    var unlocked = !!(st && st.advUnlocked)
    var level = st ? (Number(st.level) || 1) : 1
    var bossCleared = !!(st && st.bossCleared)
    var i, k, adv, x, y, hov, isCurJob, isNow, isSel
    roundRect(g, BX, BY, BW, BH, 6, JC.bg, JC.edge)
    fillRect(g, BX + 5, BY + 2, BW - 10, 1, (0x55FFF7E8 | 0))
    drawTextScaled(g, font, '전직 8종', BX + 14, BY + 7, 1.35, JC.ink, false)
    drawStr(g, font, '기본 직업 4종 × 2전직 — 왕도 판타지', BX + 96, BY + 11, JC.inkSoft, false)
    var curTxt = '현재: ' + (curJob ? (curJob.label + (advNow ? ' · ' + advNow.label : ' · 전직 전')) : '직업 없음')
    var curW = Math.max(60, strW(font, curTxt) + 14)
    var curX = BX + BW - 14 - curW
    roundRect(g, curX, BY + 7, curW, 15, 3, JC.paper, JC.line)
    drawCenterStr(g, font, curTxt, curX + curW / 2, BY + 11, JC.sageDeep, false)
    fillRect(g, BX + 12, BY + 26, BW - 24, 1, JC.lineSoft)

    // 해금 안내 배너 — 2026-12-24: 첫 전직은 무료 · 이미 전직한 뒤 바꿀 때는 전직 초기화권 1장 필요
    var tickets = Math.max(0, Math.floor(Number(st && st.advTickets) || 0))
    var banX = BX + 12, banY = BY + 30, banW = BW - 24, banH = 17
    if (unlocked) {
      roundRect(g, banX, banY, banW, banH, 3, (0x2E4E7A3A | 0), JC.sage)
      if (advNow) {
        drawStr(g, font, '전직 변경 — 다른 전직으로 바꾸려면 전직 초기화권 1장이 필요해요', banX + 8, banY + 4, JC.sageDeep, false)
        drawRightStr(g, font, '전직 초기화권 ' + tickets + '장 보유', banX + banW - 8, banY + 4, tickets > 0 ? JC.sageDeep : JC.red, false)
      } else {
        drawStr(g, font, '전직 해금 완료 — 첫 전직은 무료! 현재 직업(' + (curJob ? curJob.label : '-') + ')의 전직 2가지 중 하나를 고르세요', banX + 8, banY + 4, JC.sageDeep, false)
      }
    } else {
      roundRect(g, banX, banY, banW, banH, 3, JC.card, JC.line)
      drawStr(g, font, rpgAdvUnlockHint(), banX + 8, banY + 4, JC.red, false)
      var det = 'Lv.' + level + ' / Lv.20 · 1번째 보스 ' + (bossCleared ? '처치 완료' : '미처치')
      drawRightStr(g, font, det, banX + banW - 8, banY + 4, JC.inkSoft, false)
    }

    // 4직업 열 × 2전직 카드
    var colW = 124, colGap = 4, colX0 = BX + 12, colY0 = BY + 51
    var cardW = colW, cardH = 72, cardGap = 4
    var jobOrder = ['warrior', 'rogue', 'archer', 'mage']
    var notice = ''
    var noticeCol = JC.inkSoft
    var selDef = rpgAdvConfirmId ? rpgAdvById(rpgAdvConfirmId) : null
    if (rpgAdvConfirmId && !(nowMs() - rpgAdvConfirmAt < 4000)) { rpgAdvConfirmId = ''; selDef = null }
    for (k = 0; k < jobOrder.length; k++) {
      var jid = jobOrder[k]
      var jdef = rpgJobById(jid)
      var cx = colX0 + k * (colW + colGap)
      drawStr(g, font, (jdef ? jdef.label : jid) + (jid === curJobId ? ' · 현재 직업' : ''), cx + 4, colY0, jid === curJobId ? JC.sageDeep : JC.inkSoft, false)
      var list = rpgAdvDefsFor(jid)
      for (i = 0; i < list.length && i < 2; i++) {
        adv = list[i]
        x = cx
        y = colY0 + 13 + i * (cardH + cardGap)
        isCurJob = (jid === curJobId)
        isNow = !!(advNow && advNow.id === adv.id)
        isSel = !!(rpgAdvConfirmId && rpgAdvConfirmId === adv.id)
        hov = hit(mx, my, x, y, cardW, cardH)
        var cardBg = isNow ? JC.cardHi : (hov && isCurJob ? JC.cardHi : JC.card)
        roundRect(g, x, y, cardW, cardH, 4, cardBg, isNow ? JC.sage : (isSel ? JC.sageHi : JC.line))
        if (isSel) boxBorder(g, x + 1, y + 1, cardW - 2, cardH - 2, JC.sageHi)
        var accent = (0xFF000000 | (Number(adv.color) || 0x777777)) | 0
        if (!isCurJob) accent = (0x66000000 | accent) | 0
        fillRect(g, x + 3, y + 3, cardW - 6, 2, accent)
        drawStr(g, font, adv.label, x + 7, y + 8, isCurJob ? JC.ink : JC.inkFaint, false)
        var badge = isNow ? '현재' : (isCurJob ? (unlocked ? (advNow ? '변경' : '가능') : '잠김') : '다른 직업')
        drawRightStr(g, font, badge, x + cardW - 7, y + 9, isNow ? JC.sageDeep : (isCurJob && unlocked ? JC.sageDeep : JC.inkFaint), false)
        drawStr(g, font, fit(font, adv.weapon + ' · ' + adv.role, cardW - 14), x + 7, y + 20, isCurJob ? JC.inkSoft : JC.inkFaint, false)
        var dlines = wrapText(font, adv.desc, cardW - 14)
        for (var dl = 0; dl < dlines.length && dl < 3; dl++) {
          var ltxt = dlines[dl]
          if (dl === 2 && dlines.length > 3) ltxt = fit(font, ltxt + '…', cardW - 14)
          drawStr(g, font, ltxt, x + 7, y + 32 + dl * 10, isCurJob ? JC.inkSoft : JC.inkFaint, false)
        }
        if (isCurJob && pushClick) pushClick(x, y, cardW, cardH, 'adv:pick:' + adv.id)
      }
    }

    // 안내 + 닫기
    if (!curJob) { notice = '직업을 먼저 선택하세요.'; noticeCol = JC.red }
    else if (!unlocked) { notice = rpgAdvUnlockHint(); noticeCol = JC.red }
    else if (selDef) {
      if (selDef.id === (advNow ? advNow.id : '')) { notice = '이미 ' + selDef.label + ' 전직이에요.'; noticeCol = JC.red }
      else if (selDef.job !== curJobId) { notice = '지금 직업의 전직이 아니에요.'; noticeCol = JC.red }
      else if (advNow) {
        if (tickets < 1) { notice = '전직 초기화권이 필요합니다. (보유 0장 — 전직 초기화권 1장 필요)'; noticeCol = JC.red }
        else { notice = selDef.label + ' 전직으로 변경 — 전직 초기화권 1장을 사용합니다 (보유 ' + tickets + '장)'; noticeCol = JC.ink }
      } else { notice = selDef.label + ' 전직으로 확정 — 한 번 더 누르세요 (첫 전직 무료)'; noticeCol = JC.ink }
    } else if (advNow) { notice = '현재 전직: ' + advNow.label + ' — 다른 전직으로 변경하려면 전직 초기화권 1장이 필요해요'; noticeCol = JC.inkSoft }
    else { notice = '같은 직업의 전직 카드를 고르세요 (첫 전직은 무료)'; noticeCol = JC.inkSoft }
    drawStr(g, font, fit(font, notice, 420), BX + 14, BY + BH - 22, noticeCol, false)
    var btnW = 58, btnH = 18, btnX = BX + BW - 14 - btnW, btnY = BY + BH - 27
    var bh2 = hit(mx, my, btnX, btnY, btnW, btnH)
    roundRect(g, btnX, btnY, btnW, btnH, 3, bh2 ? JC.sageHi : JC.sage, JC.sageDk)
    drawCenterStr(g, font, '닫기', btnX + btnW / 2, btnY + 4, JC.cream, false)
    if (pushClick) pushClick(btnX, btnY, btnW, btnH, 'adv:close')
  }

  // ══════════════════════════════════════════════════════════════
  // 10. 도감 화면 — 준비 중 안내
  // ══════════════════════════════════════════════════════════════
  function drawCodexBody(g, font, mx, my) {
    var BX = 60, BY = 46, BW = 534, BH = 246
    if (!txNine(g, 'frame', 'card', BX, BY, BW, BH)) roundRect(g, BX, BY, BW, BH, 6, C.card, C.line)
    var cx = WX + WW / 2
    if (!txIcon(g, 'book', cx - 32, BY + 34, 64)) roundRect(g, cx - 24, BY + 42, 48, 48, 5, C.sage, C.sageDk)
    drawCenterScaled(g, font, '도감은 준비 중입니다', cx, BY + 116, 1.5, C.ink, false)
    drawCenterStr(g, font, '몬스터 · 장비 · 재료 도감을 차례로 준비하고 있어요.', cx, BY + 146, C.inkSoft, false)
    drawCenterStr(g, font, '다음 업데이트에서 만나요!', cx, BY + 162, C.inkFaint, false)
    // 어떤 도감이 들어올지 미리 보여 주는 표식 (누를 수 없는 안내 칩)
    var chips = ['몬스터', '장비', '재료']
    var cw = 62
    var gap = 8
    var total = chips.length * cw + (chips.length - 1) * gap
    var sx = Math.round(cx - total / 2)
    for (var i = 0; i < chips.length; i++) {
      var x = sx + i * (cw + gap)
      if (!txNine(g, 'frame', 'chip', x, BY + 186, cw, 18)) roundRect(g, x, BY + 186, cw, 18, 4, C.paper, C.line)
      drawCenterStr(g, font, chips[i], x + cw / 2, BY + 191, C.inkSoft, false)
    }
    fillRect(g, cx - 60, BY + 178, 120, 1, (0x446E6654 | 0))
  }

  // ══════════════════════════════════════════════════════════════
  // 11. 안내 화면 — 서버 안내 · 조작 안내
  // ══════════════════════════════════════════════════════════════
  var RULES = [
    { h: '바닥 청소', b: '15분마다 30초 이상 바닥에 있는 아이템만 정리합니다.\n귀중품 · 강화·각인 장비 · 인첸트 장비 · 이름 붙인 아이템 · Create 기계 위 아이템은 그대로 둡니다.' },
    { h: '엔더맨', b: '엔더맨이 블록을 옮기거나 부수지 않습니다.' },
    { h: '침대 부활', b: '침대에서 자면 그 자리가 부활 지점이 되고, 죽으면 그 침대 옆으로 돌아옵니다.' },
    { h: '영토 보호', b: '메뉴 › 영토 보호 · T 키 · /청크. 점령 18청크, 청크로드 6개까지.' },
    { h: '텔포비석', b: '이동에 경험치가 들지 않습니다.' },
    { h: '지도', b: '메뉴 › 지도 · /대륙지도 · /지도 로 RRPG 대륙 지도를 엽니다.' }
  ]
  var KEYS = [
    { k: '`', b: '그룹 보이스 UI 열기' },
    { k: 'G', b: '그룹 보이스 입력 모드 토글' },
    { k: 'P', b: '파티 보이스 입력 모드 토글' },
    { k: 'T', b: '영토 보호 화면 열기' },
    { k: 'N', b: '마이크 음소거 (Plasmo Voice)' },
    { k: 'J / H', b: '제트팩 켜기·끄기 / 호버 모드' },
    { k: 'ESC', b: '일시정지 · 빠른 메뉴' },
    { k: '/메뉴', b: '메뉴 화면 열기' }
  ]

  function drawGuideBody(g, font, kind, mx, my) {
    var BX = 60, BY = 46, BW = 534, BH = 246
    if (!txNine(g, 'frame', 'card', BX, BY, BW, BH)) roundRect(g, BX, BY, BW, BH, 6, C.card, C.line)
    var y = BY + 14
    if (kind === 'rules') {
      for (var i = 0; i < RULES.length; i++) {
        var r = RULES[i]
        fillRect(g, BX + 16, y + 3, 4, 4, C.sage)
        drawStr(g, font, r.h, BX + 26, y, C.ink, false)
        var ls = wrapText(font, r.b, BW - 60)
        var by = y + 12
        for (var l = 0; l < ls.length; l++) {
          drawStr(g, font, ls[l], BX + 26, by, C.inkSoft, false)
          by += 11
        }
        y = by + 5
      }
    } else {
      for (var q = 0; q < KEYS.length; q++) {
        var it = KEYS[q]
        var kw = Math.max(26, strW(font, it.k) + 14)
        if (!txNine(g, 'frame', 'well', BX + 16, y - 3, kw, 15)) roundRect(g, BX + 16, y - 3, kw, 15, 3, C.paper, C.line)
        drawCenterStr(g, font, it.k, BX + 16 + kw / 2, y + 1, C.sageDeep, false)
        drawStr(g, font, it.b, BX + 16 + kw + 12, y, C.inkSoft, false)
        if (q < KEYS.length - 1) dashedLine(g, BX + 16, y + 17, BW - 32, (0x446E6654 | 0))
        y += 23
      }
    }
  }

  // ══════════════════════════════════════════════════════════════
  // 12. 동작 — 카드 · 설정 · 탭 · 명령
  // ══════════════════════════════════════════════════════════════
  var currentScreen = null
  var currentTabId = ''   // 2026-12-28 — 현재 열린 메뉴 코어 탭(menu/stats/skill/...) — 차원 이동 시 생활 월드에서 숨긴 탭 자동 닫기용

  // 카드가 화면을 열지 못했을 때 메뉴 아래 줄에 잠깐 보여 주는 안내 (무반응 금지)
  var cardNotice = ''
  var cardNoticeAt = 0
  var CARD_NOTICE_MS = 4500
  function setCardNotice(text) {
    cardNotice = String(text === undefined || text === null ? '' : text)
    cardNoticeAt = nowMs()
  }

  function runCommand(cmd) {
    var c = String(cmd === undefined || cmd === null ? '' : cmd)
    if (c.charAt(0) === '/') c = c.substring(1)
    try { if (global.UiLoading) global.UiLoading.beforeCommand(c) } catch (eUL) {}
    try { mc.player.connection.sendCommand(c); return true } catch (e) {}
    try { mc.player.connection.sendUnsignedCommand(c); return true } catch (e2) {}
    return false
  }

  function closeScreenNow() {
    try { mc.setScreen(null) } catch (e) {}
    if (currentScreen) currentScreen = null
    currentTabId = ''
    pendingClear()   // 적용하지 않은 임시 배분은 화면을 닫으면 버린다
    rpgResetModal = ''
    rpgResetBusy = false
  }

  function openContinentMap() {
    try {
      var rw = global.RRPGWorld
      if (rw && rw.cli && typeof rw.cli.open === 'function') {
        if (rw.cli.open()) return true
      }
    } catch (e0) {}
    closeScreenNow()
    return runCommand('대륙지도')
  }

  function doCard(id) {
    var t = String(id || '')
    if (t === 'rules') { playSfxSet('tab'); return openScreen('rules') }
    if (t === 'keys') { playSfxSet('tab'); return openScreen('keys') }
    if (t === 'fishsale') {
      // 메뉴 › 물고기 판매 — Fishing_Client_v1.js 의 전용 판매 화면으로 넘긴다
      playSfxSet('click')
      try {
        var fishCore = (typeof global !== 'undefined' && global) ? global.FishingCore : null
        if (fishCore && fishCore.cli && typeof fishCore.cli.openSell === 'function') {
          closeScreenNow()
          if (fishCore.cli.openSell()) return true
        }
      } catch (eFishSale) { console.error(logTag + '물고기 판매 화면 열기 실패: ' + eFishSale) }
      return false
    }
    playSfxSet('click')
    if (t === 'map') return openContinentMap()
    if (t === 'voice') {
      try {
        var vg = global.VoiceGroupShared
        if (vg && vg.cli && typeof vg.cli.requestOpen === 'function') {
          closeScreenNow()
          vg.cli.requestOpen()
          return true
        }
      } catch (e0) {}
      closeScreenNow()
      return runCommand('그룹')
    }
    if (t === 'pause') {
      closeScreenNow()
      try {
        var PS = Java.loadClass('net.minecraft.client.gui.screens.PauseScreen')
        mc.setScreen(new PS(true))
        return true
      } catch (e1) {}
      return false
    }
    if (t === 'mic') {
      // 예전 C 단축키(key.plasmovoice.settings)를 빼고 메뉴 › 마이크 설정으로 옮겼다.
      // Plasmo Voice 2.x 의 VoiceSettingsScreen 은 바닐라 Screen 이 아니라 모드 자체 GuiScreen 이라서
      // mc.setScreen(new VoiceSettingsScreen(inst)) 로는 열리지 않는다(인자 타입 불일치로 예외 → 삼켜져 무반응).
      // 모드 C 단축키(ModVoiceClient.onKeyPressed)와 같은 입구 VoiceScreens.INSTANCE.openSettings(inst) 로 연다.
      var micOpened = false
      try {
        var vgMic = global.VoiceGroupShared
        if (vgMic && vgMic.cli && typeof vgMic.cli.openVoiceSettings === 'function') {
          micOpened = !!vgMic.cli.openVoiceSettings()
        }
      } catch (eMic0) {
        console.error(logTag + '마이크 설정 열기 실패(VoiceGroup): ' + eMic0)
        micOpened = false
      }
      if (!micOpened) {
        var pvInst = null
        var pvScreens = null
        try {
          pvInst = Java.loadClass('su.plo.voice.client.ModVoiceClient').INSTANCE
          pvScreens = Java.loadClass('su.plo.voice.client.gui.settings.VoiceScreens')
        } catch (eMicAbsent) {
          pvInst = null
          pvScreens = null
        }
        if (pvInst && pvScreens && pvScreens.INSTANCE) {
          try {
            pvScreens.INSTANCE.openSettings(pvInst)
            micOpened = true
          } catch (eMic1) {
            console.error(logTag + '마이크 설정 화면 열기 실패: ' + eMic1)
          }
        }
      }
      if (!micOpened) {
        setCardNotice('마이크 설정을 열 수 없어요 · Plasmo Voice 모드 설치 확인')
        playSfxSet('tab')
      }
      return micOpened
    }
    closeScreenNow()
    if (t === 'mail') return runCommand('우편함')
    if (t === 'attendance') return runCommand('출석')
    if (t === 'exchange') return runCommand('거래소')
    if (t === 'ranking') return runCommand('랭킹')
    if (t === 'chunk') return runCommand('청크')
    if (t === 'rename') return runCommand('이름변경')
    return false
  }

  // 다른 화면의 7탭 독 → 이 화면(또는 기존 화면)으로
  function openTabById(id) {
    var t = String(id || '')
    // 탭 클릭으로 화면이 바뀔 때는 '열림' 소리를 줄이고(탭 소리는 이미 났다) 같은 화면은 재사용한다
    try { if (MC && typeof MC.markTabSwitch === 'function') MC.markTabSwitch() } catch (eMk) {}
    if (t === 'menu') return openScreen('menu')
    if (t === 'stats') return openScreen('stats')
    if (t === 'skill') return openScreen('skill')
    if (t === 'codex') return openScreen('codex')
    if (t === 'map') return openContinentMap()
    if (t === 'fishing') {
      try {
        var fc = global.FishingCore
        if (fc && fc.cli && typeof fc.cli.openSell === 'function') { if (fc.cli.openSell()) return true }
      } catch (eF) {}
      return runCommand('물고기판매')
    }
    if (t === 'character' || t === 'life' || t === 'shop' || t === 'party') {
      try {
        var core = global.MapCore
        if (core && core.cli && typeof core.cli.tapTab === 'function') {
          if (core.cli.tapTab(t)) return true
        }
      } catch (e0) {}
      if (t === 'character') {
        try {
          var InvScr = Java.loadClass('net.minecraft.client.gui.screens.inventory.InventoryScreen')
          mc.setScreen(new InvScr(mc.player))
          return true
        } catch (e1) {}
        try { mc.setScreen(null) } catch (e2) {}
        return true
      }
      if (t === 'shop') { closeScreenNow(); return runCommand('상점') }
      if (t === 'life') {
        try { try { if (global.UiLoading) global.UiLoading.beforeChannel('life:request_open') } catch (eUL) {}; mc.player.sendData('life:request_open', {}); return true } catch (e3) {}
        closeScreenNow()
        return runCommand('생활')
      }
      if (t === 'party') {
        try {
          var ps = global.PartyShared
          var pc = ps ? ps.cli : null
          if (pc && typeof pc.requestOpen === 'function' && pc.requestOpen()) return true
        } catch (e4) {}
        closeScreenNow()
        return runCommand('파티')
      }
    }
    return false
  }

  // ══════════════════════════════════════════════════════════════
  // 12-2. 직업 초기화권 재선택 창 · 서버(rpg:jobreset) 응답
  // ══════════════════════════════════════════════════════════════
  function openJobReset(token) {
    rpgJobResetToken = String(token || '')
    rpgJobResetSel = ''
    rpgJobResetMsg = ''
    rpgJobResetBusy = false
    return openScreen('jobreset')
  }
  function closeJobReset() {
    // 창을 닫거나 취소하면 서버로 아무것도 보내지 않는다 — 초기화권은 소모되지 않는다
    rpgJobResetToken = ''
    rpgJobResetSel = ''
    rpgJobResetMsg = ''
    rpgJobResetBusy = false
    closeScreenNow()
  }
  function submitJobReset() {
    if (rpgJobResetBusy) return false
    var st = rpgState()
    var curJob = st ? rpgJobById(st.job) : null
    var curId = curJob ? curJob.id : ''
    if (!rpgJobResetSel) { rpgJobResetMsg = '다시 선택할 직업을 고르세요.'; return false }
    if (rpgJobResetSel === curId) { rpgJobResetMsg = '이미 같은 직업이에요. 다른 직업을 선택하세요.'; return false }
    rpgJobResetBusy = false
    rpgJobResetMsg = '직업 초기화는 능력치 창의 [직업 초기화] 버튼으로만 할 수 있어요.'
    return false
  }

  // ══════════════════════════════════════════════════════════════
  // 13. Screen
  // ══════════════════════════════════════════════════════════════
  function activeTabOf(kind) {
    if (kind === 'stats' || kind === 'jobreset' || kind === 'advance') return 'stats'
    if (kind === 'skill') return 'skill'
    if (kind === 'codex') return 'codex'
    return MC.MENU_TAB
  }

  // 같은 메뉴 화면 객체를 그 자리에서 종류만 바꿔 쓴다 (탭 전환 시 닫혔다 다시 열리며 깜빡임 방지 · 개선 7)
  function reuseScreenFor(kd) {
    if (!currentScreen) return false
    var curK = ''
    try { curK = String(currentScreen.__menuKind || '') } catch (e0) { curK = '' }
    if (!curK) return false
    try { if (mc.screen !== currentScreen) return false } catch (e1) { return false }
    try { currentScreen.__menuKind = kd } catch (e2) { return false }
    try { currentScreen.__clicks = [] } catch (e3) {}
    return true
  }

  // SkillTab_Client_v1.js 가 없을 때만 보여 주는 대체 안내 (정상 설치에선 도달하지 않는다)
  function drawSkillFallbackBody(g, font) {
    var BXf = 60, BYf = 46, BWf = 534, BHf = 246
    if (!txNine(g, 'frame', 'card', BXf, BYf, BWf, BHf)) roundRect(g, BXf, BYf, BWf, BHf, 6, C.card, C.line)
    var cx = WX + WW / 2
    if (!txIcon(g, 'skill', cx - 32, BYf + 34, 64)) roundRect(g, cx - 24, BYf + 42, 48, 48, 5, C.sage, C.sageDk)
    drawCenterScaled(g, font, '스킬 화면을 불러오지 못했어요', cx, BYf + 116, 1.5, C.ink, false)
    drawCenterStr(g, font, 'SkillTab_Client_v1.js / SkillTab_Shared_v1.js 를 확인하고 게임을 재시작하세요.', cx, BYf + 146, C.inkSoft, false)
  }

  function openScreen(kind) {
    var kd = String(kind || 'menu')
    currentTabId = kd
    // 도감 탭 — 도감 전용 화면(Codex_Client_v1.js · startup Codex_Shared_v1.js)이 있으면 그 화면에 넘긴다.
    // 없으면 아래의 '준비 중' 안내 화면으로 그대로 동작한다.
    if (kd === 'codex') {
      try {
        var codexCore = (typeof global !== 'undefined' && global) ? global.CodexCore : null
        if (codexCore && codexCore.cli && typeof codexCore.cli.open === 'function') {
          if (codexCore.cli.open()) {
            try { if (MC && typeof MC.takeTabSwitch === 'function') MC.takeTabSwitch() } catch (eCxT) {}
            return true
          }
        }
      } catch (eCodex) { console.error(logTag + '도감 화면 열기 실패: ' + eCodex) }
    }
    // 스킬 탭 — 스킬 전용 화면(SkillTab_Client_v1.js · startup SkillTab_Shared_v1.js)에 넘긴다.
    if (kd === 'skill') {
      try {
        var skillCore = (typeof global !== 'undefined' && global) ? global.SkillTabCore : null
        if (skillCore && skillCore.cli && typeof skillCore.cli.open === 'function') {
          if (skillCore.cli.open()) return true
        }
      } catch (eSkill) { console.error(logTag + '스킬 화면 열기 실패: ' + eSkill) }
    }
    if (kd !== 'stats') pendingClear()
    if (kd === 'advance') rpgAdvConfirmId = ''
    if (kd === 'stats') rpgResetModal = ''
    if (kd === 'stats') { statsSub = 'ability'; requestDetail(true) }
    if (kd === 'stats' && reuseScreenFor(kd)) allocConfirmOpen = false
    if (kd === 'stats' || kd === 'jobreset' || kd === 'advance') { try { rpgRequest('sync', '') } catch (eSync) {} }
    if (kd !== 'menu' && kd !== 'stats' && kd !== 'skill' && kd !== 'codex' && kd !== 'rules' && kd !== 'keys' && kd !== 'jobreset' && kd !== 'advance') kd = 'menu'
    // 같은 메뉴 화면이 이미 열려 있으면 새로 만들지 않고 종류만 바꾼다 (탭 전환 깜빡임 방지)
    if (kd !== 'jobreset' && kd !== 'advance' && reuseScreenFor(kd)) {
      try { if (MC && typeof MC.clearTabSwitch === 'function') MC.clearTabSwitch() } catch (eTs0) {}
      return true
    }
    var fromTab = false
    try { if (MC && typeof MC.takeTabSwitch === 'function') fromTab = MC.takeTabSwitch() } catch (eTs) {}
    var scr = new JavaAdapter(McScreen, {
      init() { this.super$init() },

      renderBackground(g, mx, my, partialTick) {},

      render(g, mx, my, partialTick) {
        this.super$renderBackground(g, mx, my, partialTick)
        var font = this.font
        var k = this.__menuKind || 'menu'
        var clicks = []
        var pushClick = function (x, y, w, h, action) { clicks.push({ x: x, y: y, w: w, h: h, action: action }) }
        var L = layout(this.width, this.height)
        var sc = L.k
        var vmx = (mx - L.ox) / sc
        var vmy = (my - L.oy) / sc
        try {
          g.pose().pushPose()
          g.pose().translate(L.ox, L.oy, 0)
          if (sc !== 1) g.pose().scale(sc, sc, 1)
        } catch (ePose) {}

        try {
          drawWindow(g)
          if (k === 'jobreset') {
            drawHeader(g, font, k, vmx, vmy, pushClick)
            drawJobResetBody(g, font, vmx, vmy, pushClick)
          } else if (k === 'advance') {
            drawHeader(g, font, k, vmx, vmy, pushClick)
            drawAdvanceBody(g, font, vmx, vmy, pushClick)
          } else {
            var chromeClick = (k === 'stats' && (allocConfirmOpen || rpgResetModal)) ? null : pushClick
            drawDock(g, font, activeTabOf(k), vmx, vmy, chromeClick)
            drawHeader(g, font, k, vmx, vmy, chromeClick)
            if (k === 'menu') drawMenuBody(g, font, vmx, vmy, pushClick)
            else if (k === 'stats') drawStatsBody(g, font, vmx, vmy, pushClick)
            else if (k === 'skill') drawSkillFallbackBody(g, font)
            else if (k === 'codex') drawCodexBody(g, font, vmx, vmy)
            else if (k === 'rules' || k === 'keys') drawGuideBody(g, font, k, vmx, vmy)
          }
        } catch (eDraw) {
          console.error(logTag + '그리기 오류(' + k + '): ' + eDraw)
        }

        try { g.pose().popPose() } catch (ePop) {}
        this.__clicks = clicks
      },

      mouseClicked(mx, my, button) {
        try { if (this.super$mouseClicked(mx, my, button)) return true } catch (eS) {}
        if (button !== 0) return false
        var L = layout(this.width, this.height)
        var vx = (mx - L.ox) / L.k
        var vy = (my - L.oy) / L.k
        var cl = this.__clicks || []
        for (var i = cl.length - 1; i >= 0; i--) {
          var a = cl[i]
          if (!a) continue
          if (hit(vx, vy, a.x, a.y, a.w, a.h)) {
            var act = String(a.action || '')
            if (act === 'close') {
              playSfxSet('click')
              if ((this.__menuKind || '') === 'jobreset') closeJobReset()
              else closeScreenNow()
              return true
            }
            if (act === 'back') { playSfxSet('tab'); openScreen('menu'); return true }
            if (act.indexOf('stsub:') === 0) {
              playSfxSet('tab')
              var subPick = act.substring(6)
              if (subPick === 'ability' || subPick === 'detail' || subPick === 'alloc') statsSub = subPick
              if (statsSub !== 'alloc') requestDetail(true)
              return true
            }
            if (act.indexOf('tab:') === 0) {
              playSfxSet('tab')
              try { if (MC && typeof MC.markTabSwitch === 'function') MC.markTabSwitch() } catch (eTm) {}
              openTabById(act.substring(4))
              return true
            }
            if (act.indexOf('card:') === 0) { doCard(act.substring(5)); return true }
            if (act.indexOf('set:') === 0) { toggleSetting(act.substring(4)); return true }
            if (act.indexOf('alloc:add:') === 0) { playSfxSet('click'); pendingAdd(act.substring(10), rpgState()); return true }
            if (act.indexOf('alloc:sub:') === 0) { playSfxSet('click'); pendingSub(act.substring(10)); return true }
            if (act === 'alloc:reset') { playSfxSet('tab'); pendingClear(); return true }
            if (act === 'alloc:open') {
              if (pendingTotal() > 0) { playSfxSet('click'); allocConfirmOpen = true }
              return true
            }
            if (act === 'alloc:cancel') { playSfxSet('tab'); allocConfirmOpen = false; return true }
            if (act === 'alloc:confirm') {
              playSfxSet('click')
              if (pendingTotal() > 0) {
                rpgRequest('alloc_batch', pendingPayload())
              }
              pendingClear()
              return true
            }
            if (act.indexOf('reset:open:') === 0) {
              playSfxSet('click')
              pendingClear()
              rpgResetModal = act.substring(11)
              return true
            }
            if (act === 'reset:cancel') { playSfxSet('tab'); rpgResetModal = ''; return true }
            if (act.indexOf('reset:confirm:') === 0) {
              var rk = act.substring(14)
              var rst = rpgState()
              var rinfo = rpgResetInfoOf(rk, rst)
              if (rinfo.can && !rpgResetBusy) {
                playSfxSet('click')
                rpgResetBusy = true
                rpgResetModal = ''
                var rAct = (rk === 'stat') ? 'stat_reset' : ((rk === 'job') ? 'job_reset' : 'adv_reset')
                rpgRequest(rAct, '')
              }
              return true
            }
            if (act.indexOf('rpg:job:') === 0) {
              var stj = rpgState()
              var lvj = stj ? (Number(stj.level) || 1) : 1
              if (lvj < rpgJobUnlockLevel()) { playSfxSet('tab'); return true }   // Lv.5 미만 — 직업 선택 잠김
              playSfxSet('click')
              var jobId = act.substring(8)
              if (rpgJobConfirmId === jobId && nowMs() - rpgJobConfirmAt < 3000) {
                rpgJobConfirmId = ''
                rpgRequest('job', jobId)
              } else {
                rpgJobConfirmId = jobId
                rpgJobConfirmAt = nowMs()
              }
              return true
            }
            if (act === 'rpg:advopen') { playSfxSet('click'); openScreen('advance'); return true }
            if (act === 'adv:close') { playSfxSet('click'); rpgAdvConfirmId = ''; closeScreenNow(); return true }
            if (act.indexOf('adv:pick:') === 0) {
              playSfxSet('click')
              var advPick = act.substring(9)
              if (rpgAdvConfirmId === advPick && nowMs() - rpgAdvConfirmAt < 4000) {
                rpgAdvConfirmId = ''
                rpgRequest('advance', advPick)
              } else {
                rpgAdvConfirmId = advPick
                rpgAdvConfirmAt = nowMs()
              }
              return true
            }
            if (act.indexOf('jreset:pick:') === 0) {
              playSfxSet('click')
              rpgJobResetSel = act.substring(12)
              rpgJobResetMsg = ''
              return true
            }
            if (act === 'jreset:cancel') { playSfxSet('tab'); closeJobReset(); return true }
            if (act === 'jreset:confirm') { playSfxSet('click'); submitJobReset(); return true }
            return true
          }
        }
        return false
      },

      keyPressed(keyCode, scanCode, modifiers) {
        if (keyCode === 256) {
          if (allocConfirmOpen) { allocConfirmOpen = false; return true }   // ESC = 확인 모달 닫기
          if (rpgResetModal) { rpgResetModal = ''; return true }            // ESC = 초기화 확인 모달 닫기
          if ((this.__menuKind || '') === 'jobreset') closeJobReset()   // ESC = 취소(초기화권 미소모)
          else closeScreenNow()
          return true
        }
        var kd = this.__menuKind || 'menu'
        if ((kd === 'rules' || kd === 'keys') && keyCode === 259) { openScreen('menu'); return true } // Backspace → 메뉴로
        try { return this.super$keyPressed(keyCode, scanCode, modifiers) } catch (e) { return false }
      },

      removed() {
        if (currentScreen === this) currentScreen = null
      },

      isPauseScreen() { return false }
    }, Text.of('메뉴'))

    try { scr.__menuKind = kd } catch (eK) {}
    currentScreen = scr
    try {
      mc.setScreen(scr)
      if (!fromTab) playSfxSet('open')
    } catch (eSet) {
      console.error(logTag + '화면 전환 실패: ' + eSet)
      currentScreen = null
    }
    return true
  }

  // ══════════════════════════════════════════════════════════════
  // 14. 다리 · 채널
  // ══════════════════════════════════════════════════════════════
  try {
    MC.cli.openTab = function (id) { return openTabById(id) }
    MC.cli.currentTab = function () { return currentTabId }
    MC.cli.openMenu = function () { return openScreen('menu') }
    MC.cli.openStats = function () { return openScreen('stats') }
    MC.cli.openCodex = function () { return openScreen('codex') }
    MC.cli.openJobReset = function (token) { return openJobReset(token) }
    MC.cli.jobResetState = function () {
      return { token: rpgJobResetToken, sel: rpgJobResetSel, msg: rpgJobResetMsg, busy: rpgJobResetBusy }
    }
    MC.cli.close = function () { closeScreenNow() }
    MC.cli.kind = function () { return currentScreen ? String(currentScreen.__menuKind || '') : '' }
    MC.cli.toggle = function (id) { return toggleSetting(id) }
    MC.cli.doCard = function (id) { return doCard(id) }
    MC.cli.reloadCfg = function () { return loadCfg() }
    MC.cli.saveCfg = function () { return saveCfg() }
    MC.cli.cfgPath = function () { return cfgPath() }
    MC.cli.debug = {
      open: function (kind) { return openScreen(kind) },
      layout: function () { return LAY },
      clicks: function () { return (currentScreen && currentScreen.__clicks) ? currentScreen.__clicks : [] },
      settings: function () { return MC.SETTINGS },
      categories: function () { return MC.CATEGORIES },
      cfg: function () { return MC.cfg },
      windowRect: function () { return { x: WX, y: 0, w: WW, h: WH } },
      dockY: function () { return DOCK_Y },
      dockMenuY: function () { return DOCK_MENU_Y },
      dockRect: function (i) { return dockRect(i) },
      pending: function () { return { str: pendingOf('str'), vit: pendingOf('vit'), agi: pendingOf('agi'), luk: pendingOf('luk'), total: pendingTotal(), modal: allocConfirmOpen } },
      clearPending: function () { pendingClear() }
    }
  } catch (eCl) {
    console.error(logTag + '다리 연결 실패: ' + eCl)
  }

  // /메뉴 명령 (Menu_Server) → 메뉴 열기
  NetworkEvents.dataReceived('menu:open', function (event) {
    try {
      // 2026-12-24 — { kind: 'advance' } 가 오면 전직 창을 바로 연다 (능력치 탭 아래 전직).
      //   kind 가 없거나 모르는 값이면 기존처럼 메뉴 화면.
      var kd = 'menu'
      try {
        var d = event ? event.data : null
        if (d) {
          var raw = ''
          try { raw = String(d.getString('kind') || '') } catch (e0) { raw = String(d.kind || '') }
          if (raw === 'advance' || raw === 'stats' || raw === 'skill' || raw === 'codex' || raw === 'rules' || raw === 'keys' || raw === 'jobreset') kd = raw
        }
      } catch (e1) {}
      openScreen(kd)
    } catch (e) { console.error(logTag + '메뉴 열기 실패: ' + e) }
  })

  // 능력치 창 초기화 결과 (RpgLevel_Server / RpgJob_Server → 클라 rpg:resetresult)
  try {
    NetworkEvents.dataReceived('rpg:resetresult', function (event) {
      try {
        var rd = event ? event.data : null
        if (!rd) return
        var rkind = ''
        try { rkind = String(rd.getString('kind') || '') } catch (e0) { rkind = String(rd.kind || '') }
        var rok = 0
        try { rok = Number(rd.getInt('ok')) || 0 } catch (e1) { rok = Number(rd.ok) || 0 }
        var rmsg = ''
        try { rmsg = String(rd.getString('msg') || '') } catch (e2) { rmsg = String(rd.msg || '') }
        var rclear = 0
        try { rclear = Number(rd.getInt('clearBindings')) || 0 } catch (e3) { rclear = Number(rd.clearBindings) || 0 }
        rpgResetBusy = false
        rpgResetModal = ''
        rpgResetNoticeOk = !!rok
        rpgResetNotice = rmsg || (rok ? '초기화했어요.' : '초기화하지 못했어요.')
        rpgResetNoticeUntil = nowMs() + 5000
        if (rok) {
          if (rclear) {
            try {
              var stCore = (typeof global !== 'undefined' && global) ? global.SkillTabCore : null
              if (stCore && stCore.cli && typeof stCore.cli.clearAllBindings === 'function') stCore.cli.clearAllBindings()
            } catch (eClr) { console.error(logTag + '초기화 단축키 비우기 실패: ' + eClr) }
          }
          try { rpgRequest('sync', '') } catch (eSync) {}
        }
      } catch (eRes) { console.error(logTag + '초기화 응답 처리 오류: ' + eRes) }
    })
  } catch (eRegResetRes) { console.error(logTag + 'rpg:resetresult 등록 실패: ' + eRegResetRes) }

  // (구) 직업 초기화권 재선택 창 — 우클릭 제거로 더 이상 서버가 열지 않는다. 화면 코드만 호환 유지
  try {
    NetworkEvents.dataReceived('rpg:jobreset', function (event) {
      try {
        var d = event ? event.data : null
        if (!d) return
        var act = ''
        try { act = String(d.getString('act') || '') } catch (e0) { act = String(d.act || '') }
        if (act === 'open') {
          var tk = ''
          try { tk = String(d.getString('token') || '') } catch (e1) { tk = String(d.token || '') }
          openJobReset(tk)
          return
        }
        if (act === 'result') {
          var ok = 0
          try { ok = Number(d.getInt('ok')) || 0 } catch (e2) { ok = Number(d.ok) || 0 }
          var msg = ''
          try { msg = String(d.getString('msg') || '') } catch (e3) { msg = String(d.msg || '') }
          rpgJobResetBusy = false
          if (ok) {
            rpgJobResetToken = ''
            rpgJobResetSel = ''
            rpgJobResetMsg = ''
            if (currentScreen && (currentScreen.__menuKind || '') === 'jobreset') closeScreenNow()
            else if (!currentScreen) closeScreenNow()
            try { rpgRequest('sync', '') } catch (e4) {}
          } else {
            rpgJobResetMsg = msg || '변경하지 못했어요.'
          }
        }
      } catch (e) { console.error(logTag + '직업 초기화 응답 처리 오류: ' + e) }
    })
  } catch (eRegJR) { console.error(logTag + 'rpg:jobreset 등록 실패: ' + eRegJR) }

  // 월드에 들어가면 서버가 확인하는 설정을 한 번 맞춰 둔다
  try {
    if (ClientEvents.loggedIn) {
      ClientEvents.loggedIn(function (event) {
        try { sendPref('cleanupSound', MC.cfgInt('cleanupSound')) } catch (e) {}
      })
    }
  } catch (eL) {}

  console.info(logTag + '클라 v1 준비 완료 (7탭 독 · 메뉴 · 능력치 · 도감 · 안내 · 설정 ' + MC.SETTINGS.length + '종)')
})()
