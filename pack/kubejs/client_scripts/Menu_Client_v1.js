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
    ['move', 'move'], ['mana', 'mana'], ['ability', 'ability'], ['power', 'power']
  ]
  for (var _statIx = 0; _statIx < STAT_ICON_TEX.length; _statIx++) {
    var _statKey = 'sc_' + STAT_ICON_TEX[_statIx][0]
    TEX[_statKey] = 'kubejs:textures/gui/stat_icons/' + STAT_ICON_TEX[_statIx][1] + '.png'
    TEX_SIZE[_statKey] = [48, 48]
    TEX_SCALE[_statKey] = 1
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
  var TABS = MC.TABS
  var TAB_ROWS = TABS.length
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

  function dockRectY(i) {
    if (i === TABS.length - 1) return DOCK_MENU_Y
    return DOCK_Y + i * TAB_STEP
  }

  function dockRect(i) {
    return { x: 0, y: dockRectY(i), w: TAB_W, h: TAB_H }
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
    for (i = 0; i < TABS.length; i++) {
      var r = dockRect(i)
      rects.push(r)
      var sel = (TABS[i].id === activeId)
      var hov = !sel && hit(mx, my, r.x, r.y, r.w, r.h)
      if (hov) { hovIdx = i; continue }
      drawSideTab(g, font, r.x, r.y, TABS[i], sel, false)
    }
    if (hovIdx >= 0) {
      drawSideTab(g, font, rects[hovIdx].x, rects[hovIdx].y, TABS[hovIdx], false, true)
    }
    for (i = 0; i < TABS.length; i++) {
      if (TABS[i].id === activeId) continue
      var ar = rects[i]
      pushClick(ar.x, ar.y, ar.w, ar.h, 'tab:' + TABS[i].id)
    }
  }

  var HEAD_ICON = { menu: 'gear', stats: 'crest', skill: 'skill', codex: 'book', rules: 'book', keys: 'check', jobreset: 'crest', advance: 'crest' }
  var HEAD_TITLE = { menu: '메뉴', stats: '능력치', skill: '스킬', codex: '도감', rules: '서버 안내', keys: '조작 안내', jobreset: '직업 선택', advance: '전직' }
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
    drawStr(g, font, sub, Math.round(WX + 36 + tw + 8), 16, C.inkSoft, false)

    // 닫기 (오른쪽 위)
    var cx = WX + WW - 26
    var cy = 10
    var cs = 14
    var chov = hit(mx, my, cx, cy, cs, cs)
    if (!txWidgetSprite(g, chov ? WG.close1 : WG.close0, cx, cy)) {
      roundRect(g, cx, cy, cs, cs, 3, chov ? C.red : C.paperDk, C.line)
      drawCenterStr(g, font, '✕', cx + cs / 2, cy + 3, chov ? C.offwhite : C.ink, false)
    }
    pushClick(cx, cy, cs, cs, 'close')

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
      pushClick(bx, by, bw, bh, 'back')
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
  var STAT_ROWS = [
    { label: '최대 체력', key: 'MAX_HEALTH', digits: 1, icon: 'hp' },
    { label: '공격력', key: 'ATTACK_DAMAGE', digits: 1, icon: 'atk' },
    { label: '방어력', key: 'ARMOR', digits: 1, icon: 'def' },
    { label: '공격 속도', key: 'ATTACK_SPEED', digits: 1, icon: 'aspd' },
    { label: '이동 속도', key: 'MOVEMENT_SPEED', digits: 2, icon: 'move' },
    { label: '행운', key: 'LUCK', digits: 1, icon: 'luk' }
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
  var rpgJobConfirmId = ''
  var rpgJobConfirmAt = 0
  // ── 직업 초기화권 재선택 창 상태 ──
  var rpgJobResetToken = ''
  var rpgJobResetSel = ''
  var rpgJobResetMsg = ''
  var rpgJobResetBusy = false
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
  var RPG_STAT_ROWS = [
    { id: 'str', label: '힘', desc: '공격력 +0.4', icon: 'str' },
    { id: 'vit', label: '체력', desc: '최대 체력 +2', icon: 'vit' },
    { id: 'agi', label: '민첩', desc: '공격 속도 +0.8%', icon: 'agi' },
    { id: 'luk', label: '행운', desc: '행운 +1', icon: 'luk' }
  ]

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
    var lv = Math.max(1, Math.min(100, Math.floor(Number(level) || 1)))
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
  //   전투력 = 공격력 × 280 + 방어력 × 90 + 레벨 × 60 + 스탯 보너스
  //   · 공격력은 착용 장비(무기·방어구 강화·장신구)와 RRPG 힘 스탯(+0.4/점)이 이미 얹힌 실제 값
  //   · 스탯 보너스 = 실효 민첩 × 10 + 실효 체력 × 10 + 실효 행운 × 5 — RpgBossSpore.statPower (힘은 공격력 쪽에 들어가 중복 가산 안 함)
  //   · 몫 나누기: 스탯 = strPower(힘 몫) + statPower · 레벨 = 레벨 × 60 · 나머지 = 장비 몫
  //     (세 몫의 합이 항상 총합과 같도록 장비 몫을 차액으로 맞춘다)
  function powerMod() {
    try { return (typeof global !== 'undefined' && global) ? global.RpgBossSpore : null } catch (e0) { return null }
  }
  function combatPowerOf(st) {
    var lv = st ? Math.max(1, Math.floor(Number(st.level) || 1)) : 1
    var atk = statValOf({ key: 'ATTACK_DAMAGE' }, st)
    if (!isFinite(atk)) atk = 0
    var def = statValOf({ key: 'ARMOR' }, st)
    if (!isFinite(def)) def = 0
    var mod = powerMod()
    var inRpg = !!(st && st.inRrpg)
    var statExtra = 0
    var strPart = 0
    var lvlPart = lv * 60
    if (inRpg) {
      if (mod && typeof mod.statPower === 'function') statExtra = Number(mod.statPower(st.vit, st.agi, st.luk, lv)) || 0
      else statExtra = Math.round(effectiveStatOf(st.vit, lv) * 10 + effectiveStatOf(st.agi, lv) * 10 + effectiveStatOf(st.luk, lv) * 5)
      if (statExtra < 0) statExtra = 0
      if (mod && typeof mod.strPower === 'function') strPart = Number(mod.strPower(st.str, lv)) || 0
      else strPart = Math.round(effectiveStatOf(st.str, lv) * 0.4 * 280)
      var atkCap = Math.round(Math.max(0, atk) * 280)
      if (strPart > atkCap) strPart = atkCap
      if (strPart < 0) strPart = 0
    }
    var total = 0
    if (mod && typeof mod.powerOf === 'function') total = Number(mod.powerOf(atk, def, lv, statExtra)) || 0
    else total = Math.round(atk * 280 + def * 90 + lvlPart + statExtra)
    if (!(total > 0)) total = 0
    var statPart = strPart + statExtra
    var gearPart = total - statPart - lvlPart
    if (gearPart < 0) {
      // 비정상 입력 방어 — 몫 합을 총합에 맞춘다
      gearPart = 0
      statPart = Math.max(0, Math.min(statPart, total - lvlPart))
      if (statPart < 0) statPart = 0
      if (statPart + lvlPart > total) lvlPart = Math.max(0, total - statPart)
    }
    return { total: total, gear: gearPart, stat: statPart, lvl: lvlPart }
  }

  function drawStatsBody(g, font, mx, my, pushClick) {
    var LX = 60, LY = 46, LW = 302, LH = 246
    var RX = 370, RY = 46, RW = 224, RH = 92
    var AY = 144, AH = 148
    if (!txNine(g, 'frame', 'card', LX, LY, LW, LH)) roundRect(g, LX, LY, LW, LH, 6, C.card, C.line)
    if (!txNine(g, 'frame', 'cardHi', RX, RY, RW, RH)) roundRect(g, RX, RY, RW, RH, 6, C.cardHi, C.line)
    if (!txNine(g, 'frame', 'card', RX, AY, RW, AH)) roundRect(g, RX, AY, RW, AH, 6, C.card, C.line)

    var st = rpgState()
    if (!st) {
      var now = nowMs()
      if (now - rpgLastSyncReq > 2000) { rpgLastSyncReq = now; rpgRequest('sync', '') }
    }
    var level = st ? st.level : 1
    var exp = st ? st.exp : 0
    var need = st ? st.need : 0
    var points = st ? st.points : 0
    var rpgMaxLevel = 100
    try {
      var RCap = global.RpgLevel
      if (RCap && RCap.MAX_LEVEL) rpgMaxLevel = Number(RCap.MAX_LEVEL) || 100
    } catch (eCap0) {}
    var isMaxLevel = level >= rpgMaxLevel

    // ── 왼쪽 — RPG 레벨 · 경험치 · 스탯 분배 ──
    if (!txIcon(g, 'crest', LX + 12, LY + 9, 16)) fillRect(g, LX + 16, LY + 13, 8, 8, C.sage)
    drawStr(g, font, playerName(), LX + 34, LY + 12, C.ink, false)
    var curJob = st ? rpgJobById(st.job) : null
    var chipTxt = st ? ('Lv.' + level + (isMaxLevel ? ' MAX' : '') + (curJob ? ' · ' + curJob.label : ' · 무직')) : '불러오는 중'
    var chipW = Math.max(48, strW(font, chipTxt) + 16)
    var chipX = LX + LW - 12 - chipW
    if (!txNine(g, 'frame', 'well', chipX, LY + 10, chipW, 15)) roundRect(g, chipX, LY + 10, chipW, 15, 3, C.paper, C.line)
    drawCenterStr(g, font, chipTxt, chipX + chipW / 2, LY + 14, C.sageDeep, false)
    fillRect(g, LX + 12, LY + 30, LW - 24, 1, C.lineSoft)

    // 경험치 바 (마크 경험치와 분리된 RPG 경험치 · Lv.100 만렙은 최대 레벨 표시)
    var expTxt = !st ? '불러오는 중' : ((isMaxLevel || need <= 0) ? ('최대 레벨 (Lv.' + rpgMaxLevel + ')') : (exp + ' / ' + need + ' EXP'))
    drawStr(g, font, 'RPG 경험치', LX + 14, LY + 38, C.inkSoft, false)
    drawRightStr(g, font, expTxt, LX + LW - 14, LY + 38, C.sageDeep, false)
    var barX = LX + 14, barY = LY + 52, barW = LW - 28, barH = 9
    roundRect(g, barX, barY, barW, barH, 3, C.paperDk, C.line)
    var ratio = (need > 0 && !isMaxLevel) ? Math.max(0, Math.min(1, exp / need)) : 1
    if (ratio > 0) {
      var fillW = Math.max(4, Math.round((barW - 2) * ratio))
      fillRect(g, barX + 1, barY + 1, fillW, barH - 2, C.sage)
      fillRect(g, barX + 1, barY + 1, fillW, 2, C.sageHi)
    }
    if (need > 0 && !isMaxLevel) {
      drawCenterStr(g, font, Math.floor(ratio * 100) + '%', barX + barW / 2, barY + 1, C.cream, true)
    } else if (st && isMaxLevel) {
      drawCenterStr(g, font, 'MAX', barX + barW / 2, barY + 1, C.cream, true)
    }

    // 남은 스탯 포인트
    drawStr(g, font, '남은 스탯 포인트', LX + 14, LY + 70, C.ink, false)
    var ptTxt = String(points)
    drawStr(g, font, ptTxt, LX + 14 + strW(font, '남은 스탯 포인트') + 8, LY + 70, points > 0 ? C.inkGold : C.inkFaint, false)
    if (points > 0) drawRightStr(g, font, '+ 버튼으로 분배', LX + LW - 14, LY + 70, C.inkFaint, false)

    // 스탯 4행 + [+] 버튼 — 투자는 자유, 실효값은 소프트캡(10+레벨까지 100%, 이후 50%/25%)
    for (var i = 0; i < RPG_STAT_ROWS.length; i++) {
      var row = RPG_STAT_ROWS[i]
      var ry = LY + 88 + i * 27
      if (i % 2 === 0) fillRect(g, LX + 10, ry - 2, LW - 20, 25, (0x0E506B3E | 0))
      if (!txStatIcon(g, row.icon, LX + 13, ry + 1, 20)) fillRect(g, LX + 17, ry + 5, 10, 10, C.sage)
      drawStr(g, font, row.label, LX + 39, ry + 1, C.ink, false)
      var capC = 10 + level
      drawStr(g, font, row.desc + ' · ' + capC + ' 초과 50% · ' + (capC * 2) + ' 초과 25%', LX + 40, ry + 13, C.inkFaint, false)
      var val = st ? Number(st[row.id] || 0) : 0
      var eff = effectiveStatOf(val, level)
      var valTxt = eff === val ? String(val) : (val + ' → ' + eff)
      drawRightStr(g, font, valTxt, LX + LW - 44, ry + 4, C.sageDeep, false)
      var btnX = LX + LW - 36, btnY = ry + 1, btnS = 20
      var btnOn = !!st && points > 0
      var btnHover = btnOn && hit(mx, my, btnX, btnY, btnS, btnS)
      roundRect(g, btnX, btnY, btnS, btnS, 4, btnHover ? C.sageHi : (btnOn ? C.sage : C.paperDk), btnOn ? C.sageDk : C.lineSoft)
      drawCenterStr(g, font, '+', btnX + btnS / 2, btnY + 5, btnOn ? C.cream : C.inkFaint, false)
      if (btnOn && pushClick) pushClick(btnX, btnY, btnS, btnS, 'rpg:alloc:' + row.id)
    }

    // ── 직업 (처음 한 번만 선택 — 이미 정해졌으면 현재 직업 요약만) ──
    fillRect(g, LX + 12, LY + 196, LW - 24, 1, C.lineSoft)
    var jobDefs = rpgJobDefs()
    var jobTitle = '직업' + (curJob ? ' · ' + curJob.label + ' (' + curJob.role + ')' : ' · 아직 없음')
    drawStr(g, font, jobTitle, LX + 14, LY + 201, C.ink, false)
    if (!curJob && st) drawRightStr(g, font, '처음 한 번만 선택', LX + LW - 14, LY + 201, C.inkFaint, false)
    if (curJob) {
      // 직업이 이미 정해졌으면 직업 버튼 줄은 그리지 않는다 — 현재 직업 요약 + 전직 줄만 남긴다
      drawStr(g, font, fit(font, '패시브: ' + curJob.passive, LW - 28), LX + 14, LY + 215, C.inkSoft, false)
      // ── 전직 줄 — 누르면 전직 8종 창(advance)이 열린다 ──
      var advNow = rpgAdvOfState(st)
      var advUnlocked = !!(st && st.advUnlocked)
      var advBarX = LX + 12, advBarY = LY + 227, advBarW = LW - 24, advBarH = 17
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
      drawStr(g, font, fit(font, '안전지대에서 직업을 고르면 Lv.1 기본 무기를 받아요', LW - 28), LX + 14, LY + 213, C.inkFaint, false)
      var jobBtnW = 58, jobBtnH = 18, jobGap = 5
      var jobBtnY = LY + LH - 24
      for (var ji = 0; ji < jobDefs.length; ji++) {
        var jd = jobDefs[ji]
        var jx = LX + 12 + ji * (jobBtnW + jobGap)
        var confirming = rpgJobConfirmId === jd.id && (nowMs() - rpgJobConfirmAt < 3000)
        var jobOn = !!st   // 이 줄은 직업이 없을 때만 그린다 (직업이 생기면 초기화권으로만 변경)
        var jobHover = jobOn && hit(mx, my, jx, jobBtnY, jobBtnW, jobBtnH)
        roundRect(g, jx, jobBtnY, jobBtnW, jobBtnH, 3,
          confirming ? C.inkGold : (jobHover ? C.cardHi : C.paper),
          confirming ? C.inkGold : C.line)
        drawCenterStr(g, font, confirming ? '선택?' : jd.label, jx + jobBtnW / 2, jobBtnY + 4,
          confirming ? C.cream : C.ink, false)
        if (jobOn && pushClick) pushClick(jx, jobBtnY, jobBtnW, jobBtnH, 'rpg:job:' + jd.id)
      }
    }

    // ── 오른쪽 위 — 전투력 엠블럼 카드 (장비 + 스탯 + 레벨) ──
    //   공식·숫자는 보스 던전 '내 전투력'(RpgBossSpore_Shared powerOf)과 같다:
    //     전투력 = 공격력 × 280 + 방어력 × 90 + 레벨 × 60
    var cp = combatPowerOf(st)
    if (!txStatIcon(g, 'power', RX + 13, RY + 11, 42)) roundRect(g, RX + 16, RY + 14, 36, 36, 10, C.sage, C.sageDk)
    drawTextScaled(g, font, '전투력', RX + 62, RY + 12, 1.25, C.inkGold, false)
    var cpTxt = fmtComma(cp.total)
    var cpScale = 2.4
    var cpW = strW(font, cpTxt) * cpScale
    drawTextScaled(g, font, cpTxt, RX + RW - 14 - cpW, RY + 25, cpScale, C.ink, false)

    // 몫: 장비 · 스탯 · 레벨
    var pbX = RX + 8, pbY = RY + 56, pbW = RW - 16, pbH = 30
    fillRect(g, pbX, pbY, pbW, pbH, (0x1F506B3E | 0))
    boxBorder(g, pbX, pbY, pbW, pbH, (0x556E6654 | 0))
    var colW = 69
    var parts = [
      { label: '장비', value: cp.gear },
      { label: '스탯', value: cp.stat },
      { label: '레벨', value: cp.lvl }
    ]
    for (var pi = 0; pi < parts.length; pi++) {
      var pcx = pbX + colW * pi + Math.floor(colW / 2)
      if (pi > 0) fillRect(g, pbX + colW * pi, pbY + 5, 1, pbH - 10, (0x556E6654 | 0))
      drawCenterStr(g, font, parts[pi].label, pcx, pbY + 4, C.inkSoft, false)
      drawCenterStr(g, font, fmtComma(parts[pi].value), pcx, pbY + 15, C.sageDeep, false)
    }

    // ── 오른쪽 아래 — 능력치 (직업 스킬 설명은 없앴다 · 2026-12-24) ──
    if (!txStatIcon(g, 'ability', RX + 12, AY + 8, 18)) fillRect(g, RX + 16, AY + 12, 8, 8, C.sage)
    drawStr(g, font, '능력치', RX + 35, AY + 11, C.ink, false)
    var rpgOn = !!(st && st.inRrpg)
    drawRightStr(g, font, rpgOn ? 'RRPG 차원 적용 중' : '생활 월드 · 효과 없음', RX + RW - 12, AY + 11, rpgOn ? C.sageDeep : C.inkFaint, false)
    fillRect(g, RX + 12, AY + 26, RW - 24, 1, C.lineSoft)

    var abRows = []
    for (var ai = 0; ai < STAT_ROWS.length; ai++) abRows.push(STAT_ROWS[ai])
    if (st && st.manaMax > 0) abRows.push({ label: '마나', key: 'MANA', digits: 0, icon: 'mana' })
    var abStep = abRows.length > 6 ? 16 : 18
    for (var bi = 0; bi < abRows.length; bi++) {
      var ab = abRows[bi]
      var ay2 = AY + 31 + bi * abStep
      if (bi % 2 === 0) fillRect(g, RX + 8, ay2 - 2, RW - 16, abStep - 1, (0x0E506B3E | 0))
      if (!txStatIcon(g, ab.icon, RX + 12, ay2 - 2, 16)) fillRect(g, RX + 16, ay2 + 2, 8, 8, C.sage)
      drawStr(g, font, ab.label, RX + 33, ay2 + 1, C.inkSoft, false)
      var abTxt = ''
      if (ab.key === 'MANA') abTxt = Math.floor(Number(st.mana) || 0) + ' / ' + st.manaMax
      else abTxt = fmtAttr(statValOf(ab, st), ab.digits)
      drawRightStr(g, font, abTxt, RX + RW - 12, ay2 + 1, C.sageDeep, false)
    }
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

    // 해금 안내 배너
    var banX = BX + 12, banY = BY + 30, banW = BW - 24, banH = 17
    if (unlocked) {
      roundRect(g, banX, banY, banW, banH, 3, (0x2E4E7A3A | 0), JC.sage)
      drawStr(g, font, '전직 해금 완료 — 현재 직업(' + (curJob ? curJob.label : '-') + ')의 전직 2가지 중 하나를 고르세요', banX + 8, banY + 4, JC.sageDeep, false)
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
        var badge = isNow ? '현재' : (isCurJob ? (unlocked ? '가능' : '잠김') : '다른 직업')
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
      else { notice = selDef.label + ' 전직으로 확정 — 한 번 더 누르세요 (자유롭게 변경 가능)'; noticeCol = JC.ink }
    } else if (advNow) { notice = '현재 전직: ' + advNow.label + ' — 다른 전직 카드를 눌러 변경할 수 있어요'; noticeCol = JC.inkSoft }
    else { notice = '같은 직업의 전직 카드를 고르세요'; noticeCol = JC.inkSoft }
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
    rpgJobResetBusy = true
    rpgJobResetMsg = '직업 초기화권을 확인하는 중…'
    var ok = rpgRequest('job_reset', rpgJobResetSel, rpgJobResetToken)
    if (!ok) { rpgJobResetBusy = false; rpgJobResetMsg = '서버에 요청을 보내지 못했어요.' }
    return ok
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
            drawDock(g, font, activeTabOf(k), vmx, vmy, pushClick)
            drawHeader(g, font, k, vmx, vmy, pushClick)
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
            if (act.indexOf('tab:') === 0) {
              playSfxSet('tab')
              try { if (MC && typeof MC.markTabSwitch === 'function') MC.markTabSwitch() } catch (eTm) {}
              openTabById(act.substring(4))
              return true
            }
            if (act.indexOf('card:') === 0) { doCard(act.substring(5)); return true }
            if (act.indexOf('set:') === 0) { toggleSetting(act.substring(4)); return true }
            if (act.indexOf('rpg:alloc:') === 0) { playSfxSet('click'); rpgRequest('alloc', act.substring(10)); return true }
            if (act.indexOf('rpg:job:') === 0) {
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
      dockRect: function (i) { return dockRect(i) }
    }
  } catch (eCl) {
    console.error(logTag + '다리 연결 실패: ' + eCl)
  }

  // /메뉴 명령 (Menu_Server) → 메뉴 열기
  NetworkEvents.dataReceived('menu:open', function (event) {
    try { openScreen('menu') } catch (e) { console.error(logTag + '메뉴 열기 실패: ' + e) }
  })

  // 직업 초기화권 (RpgJob_Server → 클라) — 우클릭 시 창 열기(open) · 확정 결과(result)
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
