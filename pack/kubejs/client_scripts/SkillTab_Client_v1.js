// kubejs/client_scripts/SkillTab_Client_v1.js
// 🎯 인벤토리 스킬 탭 (v2 · 2026-12-24 SP 기반 12트리 개편) — 밝은 베이지/회색(#A99B84 · #453D33) + 세이지 올리브(#506B3E)
//
// 필요: kubejs/startup_scripts/SkillTab_Shared_v1.js (global.SkillTabCore — 슬롯 · 키 이름 · 채널 · 조회 함수)
//       kubejs/startup_scripts/Menu_Shared_v1.js (8탭 독 · MenuCore 다리)
//       kubejs/startup_scripts/RpgSkill_Shared_v1.js (12트리 128스킬 · SP · atLevel)
//       kubejs/startup_scripts/RpgJob_Shared_v1.js · RpgLevel_Shared_v1.js
//       kubejs/server_scripts/SkillTab_Server_v1.js (지정 키 발동 · SP 일괄 적용 · 상태 동기화 · 초기화)
//
// ── 무엇을 하나 ────────────────────────────────────────────────────
//   왼쪽 8탭 사이드 독의 '스킬' 탭을 누르면(또는 MenuCore.cli.openTab('skill')) 이 화면이 열린다.
//   · 위 — 직업 띠(직업 · Lv · 패시브 · 전직 배지) + 트리 탭([전사 트리] · [전직 트리]) + 티어 탭(Lv.1/5/10/15 · 전직은 Lv.20/30)
//   · 왼쪽 — 고른 티어의 스킬 4개 카드.
//       [+]/[−] 로 SP 를 미리 찍는다(적용 전 미리보기 — 초록색 변화량 / 다음 레벨 피해 표시).
//       보유(스킬 레벨 1 이상)한 스킬만 작은 [1]~[5] 버튼으로 하단 단축키 슬롯에 장착·교체·해제.
//   · 오른쪽 — SP 현황(가용/총 SP · 투자) · 스킬 단축키 슬롯 5칸(기본 빈 칸) · [되돌리기] [적용] · [스킬 초기화]
//   · [적용] → 2단계 확인 모달 [적용 확인] 을 눌러야 skilltab:batch 로 한 번에 전송한다.
//       서버 RpgSkill.srv.applySkillBatch 가 skill_batch 원자 검증(스킬 · 0~5레벨 · 직업 · 트리 · 해금 · 총 SP)을 하고,
//       하나라도 틀리면 0건 반영한다. 성공 결과(skilltab:batchresult)를 받아야 투자 레벨이 확정된다.
//   · [스킬 초기화] → 확인 모달 → skilltab:reset. 스킬 초기화권 1장 소모 · 투자 SP 전액 환급 · 단축키 5칸 비움.
//   · 저장 — 게임 폴더 루트 raks_skill_keys.json (패치 삭제 대상 kubejs/ 밖) (슬롯 5칸 · 기본 전부 빈 칸).
//   · 발동 — RRPG 차원(kubejs:rrpg)에서 지정 키를 누르면 skilltab:cast 로 서버에 요청해 스킬이 즉시 발동한다.
//       채팅·GUI(어떤 Screen)가 열려 있거나 생활 월드에서는 요청하지 않는다.
//
// ── 그리기 규칙 (다른 화면과 같다) ────────────────────────────────
//   · 창 틀·8탭 독·크기(608×316)는 Menu_Client_v1.js 와 같은 텍스처(life_parchment frame·widgets·icons)를 쓴다.
//   · g.fill 은 끝점 좌표 → fillRect 헬퍼만. 8자리 색은 |0. drawString 은 시그니처를 명시한다.
//   · Rhino: var 만 · 화살표 함수/템플릿/구조분해 금지 · 블록 안 function 선언 금지.
(() => {
  'use strict'

  var ST = (typeof global !== 'undefined' && global) ? global.SkillTabCore : null
  if (!ST) {
    console.error('[스킬탭] kubejs/startup_scripts/SkillTab_Shared_v1.js 가 없습니다. 파일을 넣고 게임을 "재시작"하세요.')
    return
  }
  var MC = (typeof global !== 'undefined' && global) ? global.MenuCore : null
  var logTag = '[스킬탭] '
  // 2026-12-26 형락님 — "스킬창 일단 안에 텅비워둬 스킬 하나씩 만들어서 넣어보자"
  //   스킬창 표시부터 비운다: 본문(직업 띠·트리·SP·단축키 슬롯·버튼)을 그리지 않고 클릭도 받지 않는다.
  //   삭제 범위는 표시뿐 — 투자 SP·장착 슬롯·단축키 저장 파일·서버 데이터·직업은 건드리지 않아
  //   이 값을 false 로 되돌리면 기존 화면이 그대로 복구된다.
  var SKILL_WINDOW_EMPTY = true
  var DIM = 'kubejs:rrpg'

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
  var McInputConstants = null
  try { McInputConstants = Java.loadClass('com.mojang.blaze3d.platform.InputConstants') } catch (eS3) { McInputConstants = null }
  var GlfwCls = null
  try { GlfwCls = Java.loadClass('org.lwjgl.glfw.GLFW') } catch (eS4) { GlfwCls = null }
  var McAttributes = null
  try { McAttributes = Java.loadClass('net.minecraft.world.entity.ai.attributes.Attributes') } catch (eS5) { McAttributes = null }

  var errOnce = {}
  function logOnce(key, err) {
    if (errOnce[key]) return
    errOnce[key] = true
    try { console.error(logTag + key + ' 오류: ' + err) } catch (e) {}
  }

  // ══════════════════════════════════════════════════════════════
  // 1. 색
  // ══════════════════════════════════════════════════════════════
  var C = {
    ink: (0xFF2E2A22 | 0), inkSoft: (0xFF57503F | 0), inkFaint: (0xFF7A7260 | 0),
    paper: (0xFFC5B9A1 | 0), paperHi: (0xFFD6CCB7 | 0), paperDk: (0xFFB6AA92 | 0),
    card: (0xFFD0C5AF | 0), cardHi: (0xFFD9CFBB | 0),
    line: (0xFF6E6654 | 0), lineSoft: (0x886E6654 | 0), edgeDark: (0xFF4A4232 | 0),
    sage: (0xFF506B3E | 0), sageHi: (0xFF92B27A | 0), sageDk: (0xFF33462A | 0),
    sageDeep: (0xFF3D562F | 0), offwhite: (0xFFF4F1EA | 0), cream: (0xFFFFF9EC | 0),
    red: (0xFFA1453C | 0), white: (0xFFFFFFFF | 0)
  }
  var JC = {
    bg: (0xFFA99B84 | 0), bgHi: (0xFFB6AA94 | 0), card: (0xFFB3A690 | 0), cardHi: (0xFFC4B8A3 | 0),
    cell: (0xFFCBC0AA | 0), sel: (0xFFDCD2BE | 0), paper: (0xFFD3C8B4 | 0),
    ink: (0xFF453D33 | 0), inkSoft: (0xFF5C5245 | 0), inkFaint: (0xFF776C5C | 0),
    line: (0xFF6A6151 | 0), lineSoft: (0x886A6151 | 0), edge: (0xFF3A332A | 0),
    sage: (0xFF506B3E | 0), sageHi: (0xFF92B27A | 0), sageDeep: (0xFF3D562F | 0), sageDk: (0xFF33462A | 0),
    sageWash: (0x22506B3E | 0), sageWashHi: (0x33506B3E | 0),
    cream: (0xFFFFF9EC | 0), red: (0xFFA1453C | 0), gold: (0xFF8A6A22 | 0), white: (0xFFF4F1EA | 0),
    good: (0xFF2E7D32 | 0), goodHi: (0xFF43A047 | 0),
    hiLine: (0x66FFF7E8 | 0), shadow: (0x55000000 | 0)
  }

  // ══════════════════════════════════════════════════════════════
  // 2. 텍스처 (Menu_Client_v1.js 와 같은 파일·같은 좌표)
  // ══════════════════════════════════════════════════════════════
  var TEX = {
    icons: 'kubejs:textures/gui/life_parchment/icons.png',
    widgets: 'kubejs:textures/gui/life_parchment/widgets.png',
    frame: 'kubejs:textures/gui/life_parchment/frame.png',
    skillIcons: 'kubejs:textures/gui/rrpg_hud/icons_skills.png'
  }
  var TEX_SIZE = { icons: [384, 240], widgets: [256, 128], frame: [256, 256], skillIcons: [384, 192] }
  // 25종 스킬 아이콘 아틀라스(rrpg_hud/icons_skills.png — 48px 셀) — HUD 와 같은 baseId → [열, 행]
  var SK_ICON_UV = {
    shield_rush: [0, 0], whirl_slash: [1, 0], backstab: [2, 0], shadow_step: [3, 0],
    pierce_shot: [4, 0], multi_shot: [5, 0], fireball: [6, 0], lightning: [7, 0],
    heal_field: [0, 1], barrier: [1, 1], earth_shatter: [2, 1], iron_roar: [3, 1],
    lava_cleave: [4, 1], venom_flurry: [5, 1], smoke_veil: [6, 1], abyss_exec: [7, 1],
    gale_rain: [0, 2], vine_snare: [1, 2], star_meteor: [2, 2], frost_lance: [3, 2],
    meteor_fall: [4, 2], thunder_storm: [5, 2], pure_talisman: [6, 2], spirit_totem: [7, 2],
    immortal_palace: [0, 3],
    // 2026-12-30 Lv.1 회피 선택 — 아이콘 아틀라스 빈 칸 [1,3] 구르기(회전 화살표) · [2,3] 스텝(이중 화살표)
    evade_roll: [1, 3], evade_step: [2, 3]
  }
  var N9 = {
    win: [0, 0, 12, 16],
    card: [44, 0, 8, 8],
    cardHi: [72, 0, 8, 8],
    well: [100, 0, 4, 6],
    chip: [136, 0, 5, 6],
    shadow: [156, 0, 14, 8]
  }
  var WG = {
    tab_off: [0, 52, 6, 8], tab_on: [44, 52, 6, 8], tab_hover: [88, 52, 6, 8],
    close0: [60, 80, 14, 14], close1: [76, 80, 14, 14]
  }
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
  var ICON_CELL = 48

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
    try {
      g.blit(rl, dx, dy, dw, dh, u, v, sw, sh, sz[0], sz[1])
      TX.n++
      return true
    } catch (e) {
      TX.fail++
      delete TX.map[key]
      console.error(logTag + '텍스처 blit 실패(' + key + ') → 기본 그리기로 전환: ' + e)
      return false
    }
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
  function txNine(g, key, name, x, y, w, h) { return txNineReg(g, key, N9[name], x, y, w, h) }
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
  // 스킬 아이콘 — baseId 별 아이콘 아틀라스(실패 시 기본 skill 글리프로 폴백)
  function txSkillIcon(g, sk, x, y, size) {
    var s = size || 16
    var key = (sk && sk.baseId) ? String(sk.baseId) : ''
    var uv = key ? SK_ICON_UV[key] : null
    if (uv) {
      if (txBlit(g, 'skillIcons', x, y, s, s, uv[0] * 48, uv[1] * 48, 48, 48)) return true
    }
    return txIcon(g, 'skill', x, y, s)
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
      g.pose().translate(x, y, 0)
      g.pose().scale(sc, sc, 1)
      drawStr(g, font, s, 0, 0, color, shadow)
      try { g.pose().popPose() } catch (eP) {}
      return
    } catch (e) {}
    drawStr(g, font, s, x, y, color, shadow)
  }
  function drawCenterScaled(g, font, text, cx, y, scale, color, shadow) {
    var s = String(text === undefined || text === null ? '' : text)
    if (!s) return
    var w = strW(font, s) * (Number(scale) || 1)
    drawTextScaled(g, font, s, cx - w / 2, y, scale, color, shadow)
  }
  function drawCenterStr(g, font, text, cx, y, color, shadow) {
    drawCenterScaled(g, font, text, cx, y, 1, color, shadow)
  }
  function drawRightStr(g, font, text, right, y, color, shadow) {
    var s = String(text === undefined || text === null ? '' : text)
    if (!s) return
    drawStr(g, font, s, right - strW(font, s), y, color, shadow)
  }
  function fit(font, text, maxW) {
    var s = String(text === undefined || text === null ? '' : text)
    if (maxW <= 0) return ''
    if (strW(font, s) <= maxW) return s
    var out = s
    while (out.length > 1 && strW(font, out + '…') > maxW) out = out.substring(0, out.length - 1)
    return out + '…'
  }
  function drawFitLine(g, font, text, x, y, maxW, color, minScale) {
    var s = String(text === undefined || text === null ? '' : text)
    if (!s) return
    var w = strW(font, s)
    if (w <= maxW) { drawStr(g, font, s, x, y, color, false); return }
    var sc = maxW / w
    var lo = Number(minScale) || 0.8
    if (sc < lo) { drawStr(g, font, fit(font, s, maxW), x, y, color, false); return }
    drawTextScaled(g, font, s, x, y, sc, color, false)
  }
  function drawFitCenter(g, font, text, cx, y, maxW, color, minScale) {
    var s = String(text === undefined || text === null ? '' : text)
    if (!s) return
    var w = strW(font, s)
    if (w <= maxW) { drawCenterStr(g, font, s, cx, y, color, false); return }
    var sc = maxW / w
    var lo = Number(minScale) || 0.6
    if (sc < lo) { drawCenterStr(g, font, fit(font, s, maxW), cx, y, color, false); return }
    drawCenterScaled(g, font, s, cx, y, sc, color, false)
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
  // 5. 로컬 설정 파일 — 게임 폴더 루트 raks_skill_keys.json
  //    v3 (2026-12-26): java.io/java.nio 는 KubeJS 클래스 필터가 막아 기존 저장/읽기가
  //    전부 실패했고(등록·핫키가 재시작마다 사라짐), kubejs/ 안 파일은 패치 때 삭제된다.
  //    commons-io FileUtils + 게임 폴더 루트로 옮기고, 옛 kubejs/config 파일이 있으면 읽어 온다.
  //    { "version": 1, "slots": [ 5칸 ] } — 기본 전부 빈 칸
  // ══════════════════════════════════════════════════════════════
  var FileUtilsCls = null
  try { FileUtilsCls = Java.loadClass('org.apache.commons.io.FileUtils') } catch (eFU) { FileUtilsCls = null }

  var slots = ST.defaultSlots()      // 전역 5칸 — 모든 트리 공용 단축키 슬롯
  var captureSlot = 0
  var captureWarnSlot = 0
  var captureWarnUntil = 0
  // 스킬 포인트 투자 상태
  var invested = {}                  // 서버가 확정한 스킬 레벨 { id: 1..5 }
  var pending = {}                   // [적용] 전에 미리 찍은 목표 레벨 { id: 0..5 }
  var stateReady = false
  var confirmModalOpen = false
  var batchBusy = false
  var batchNotice = ''
  var batchNoticeOk = true
  var batchNoticeUntil = 0
  // 스킬 초기화(스킬 초기화권) — 2단계 확인 모달 · 결과 안내
  var resetModalOpen = false
  var resetBusy = false
  var resetNotice = ''
  var resetNoticeOk = true
  var resetNoticeUntil = 0
  // 2026-12-30 Lv.1 회피 선택 화면 안내 한 줄 (잠김 · 장착 안내)
  var evadeNotice = ''
  var evadeNoticeOk = false
  var evadeNoticeUntil = 0
  // skilltab:state / resetresult 가 보내 준 스킬 초기화권 보유 수 — rpg:state(skillTickets) 가 아직
  // 갱신되기 전에도 바로 반영되도록 둘 중 큰 값을 쓴다 (2026-12-25 보유 0장 오표시 버그)
  var skillStateTickets = 0
  var cfgLoaded = false
  var cfgWarned = false
  // 보기 상태 — 고른 트리(2차 스킬 트리 id 또는 '' = 1차 직업 트리)
  var viewTree = ''
  // 슬롯 장착 피커 — 0 = 닫힘 · 1~5 = 그 슬롯에 장착할 스킬을 고르는 팝업
  var pickerSlot = 0
  // 이번 프레임에 마우스가 올라간 스킬 타일(호버 툴팁용) — 그리기 시작 때 비운다
  var hoverSkill = null
  var hoverAnchor = null

  function slotIndex(slot) {
    var n = Math.floor(Number(slot) || 0)
    for (var i = 0; i < slots.length; i++) {
      if (Number(slots[i].slot) === n) return i
    }
    return -1
  }
  function slotSkill(slot) {
    var i = slotIndex(slot)
    return i >= 0 ? String(slots[i].skill || '') : ''
  }
  function slotKeyLabel(slot) {
    var i = slotIndex(slot)
    return i >= 0 ? String(slots[i].keyLabel || '') : ''
  }

  function cfgFile() {
    // 게임 폴더 루트 — 런처 패치 삭제 루트(mods/config/kubejs/resourcepacks/shaderpacks) 밖이라 유지된다
    try {
      var base = mc.gameDirectory
      if (!base) return null
      return base.toPath().resolve(ST.CFG_FILE).toFile()
    } catch (e) { return null }
  }
  function legacyCfgFile() {
    try {
      var base = mc.gameDirectory
      if (!base) return null
      return base.toPath().resolve('kubejs').resolve('config').resolve(ST.CFG_FILE).toFile()
    } catch (e) { return null }
  }
  function escJson(s) {
    var t = String(s === undefined || s === null ? '' : s)
    var out = ''
    for (var i = 0; i < t.length; i++) {
      var c = t.charAt(i)
      if (c === '\\') out += '\\\\'
      else if (c === '"') out += '\\"'
      else if (c === '\n') out += '\\n'
      else if (c === '\r') out += '\\r'
      else if (c === '\t') out += '\\t'
      else out += c
    }
    return out
  }
  function serializeSlotRows(arr, pad) {
    var rows = []
    var i
    for (i = 0; i < arr.length; i++) {
      var s = arr[i]
      var row = pad + '{ "slot": ' + (Number(s.slot) || (i + 1)) +
        ', "skill": "' + escJson(s.skill) +
        '", "keyType": "' + escJson(s.keyType) +
        '", "keyCode": ' + (Math.floor(Number(s.keyCode)) || 0) +
        ', "keyLabel": "' + escJson(s.keyLabel) + '" }'
      if (i < arr.length - 1) row += ','
      rows.push(row)
    }
    return rows
  }
  function serializeCfg() {
    var out = ['{', '  "version": ' + ST.CFG_VERSION + ',', '  "slots": [']
    var rows = serializeSlotRows(slots, '    ')
    for (var i = 0; i < rows.length; i++) out.push(rows[i])
    out.push('  ]')
    out.push('}', '')
    return out.join('\n')
  }
  function parseSlotArray(arr) {
    var next = ST.defaultSlots()
    if (!arr || !arr.length) return next
    var i, j
    for (i = 0; i < arr.length; i++) {
      var raw = arr[i]
      if (!raw) continue
      var n = Math.floor(Number(raw.slot) || 0)
      if (n < 1 || n > ST.SLOT_COUNT) continue
      for (j = 0; j < next.length; j++) {
        if (next[j].slot === n) next[j] = ST.normalizeSlot(n, raw)
      }
    }
    return next
  }
  function applyCfgText(text) {
    var data = null
    try { data = JSON.parse(String(text)) } catch (e0) { data = null }
    if (!data) return false
    var arr = null
    try { arr = data.slots } catch (e1) { arr = null }
    if (!arr || !arr.length) return false
    slots = parseSlotArray(arr)
    cancelCapture()
    return true
  }
  function readCfgFile(f) {
    if (!f || !FileUtilsCls) return ''
    try {
      if (!f.exists()) return ''
      return String(FileUtilsCls.readFileToString(f, 'UTF-8') || '')
    } catch (e) { return '' }
  }
  function loadCfg() {
    slots = ST.defaultSlots()
    var text = readCfgFile(cfgFile())
    if (!text) text = readCfgFile(legacyCfgFile()) // 옛 위치 마이그레이션
    if (!text) return false
    return applyCfgText(text)
  }
  function saveCfg() {
    var f = cfgFile()
    if (!f || !FileUtilsCls) {
      if (!cfgWarned) { cfgWarned = true; console.error(logTag + '스킬 등록 저장 불가 (FileUtils/게임 폴더 없음) — 이번 실행에만 기억합니다.') }
      return false
    }
    try {
      FileUtilsCls.writeStringToFile(f, serializeCfg(), 'UTF-8', false)
      return true
    } catch (e) {
      if (!cfgWarned) { cfgWarned = true; console.error(logTag + '스킬 등록 저장 실패: ' + e) }
      return false
    }
  }
  function initCfg() {
    if (!FileUtilsCls || !cfgFile()) return false
    loadCfg()
    cfgLoaded = true
    return true
  }
  initCfg()

  // ── 슬롯 조작 (스킬 단축키 5칸 — 기본 빈 칸) ────────────────────
  //   장착은 '보유(적용된 스킬 레벨 1 이상)' 스킬만 가능하다.
  function equipSkill(slot, skillId) {
    var i = slotIndex(slot)
    if (i < 0) return false
    var id = String(skillId === undefined || skillId === null ? '' : skillId)
    if (!id) return false
    if (slots[i].skill === id) {
      // 같은 스킬을 같은 슬롯에서 다시 누르면 해제
      slots[i].skill = ''
      saveCfg()
      return true
    }
    if (!isOwned(id)) return false
    // 같은 스킬이 다른 슬롯에 있으면 그 슬롯을 비운다 (한 스킬이 두 슬롯에 겹치지 않게)
    for (var k = 0; k < slots.length; k++) {
      if (k !== i && slots[k].skill === id) slots[k].skill = ''
    }
    slots[i].skill = id
    saveCfg()
    return true
  }
  function unequipSlot(slot) {
    var i = slotIndex(slot)
    if (i < 0) return false
    slots[i].skill = ''
    saveCfg()
    return true
  }
  function clearKey(slot) {
    var i = slotIndex(slot)
    if (i < 0) return false
    slots[i].keyType = ''
    slots[i].keyCode = 0
    slots[i].keyLabel = ''
    saveCfg()
    return true
  }
  function bindKey(slot, keyType, keyCode) {
    var i = slotIndex(slot)
    if (i < 0) return false
    var kt = String(keyType || '')
    var code = Math.floor(Number(keyCode) || 0)
    if (kt !== 'keyboard' && kt !== 'mouse') return false
    if (kt === 'keyboard' && code <= 0) return false
    if (kt === 'mouse' && code < 0) return false
    try { if (ST.isReservedKey && ST.isReservedKey(kt, code)) return false } catch (eR) {}
    // 같은 키가 다른 슬롯에 있으면 그 슬롯의 키를 비운다 (한 키가 두 슬롯에 겹치지 않게)
    for (var k = 0; k < slots.length; k++) {
      if (k !== i && slots[k].keyType === kt && slots[k].keyCode === code) {
        slots[k].keyType = ''
        slots[k].keyCode = 0
        slots[k].keyLabel = ''
      }
    }
    slots[i].keyType = kt
    slots[i].keyCode = code
    slots[i].keyLabel = ST.keyLabel(kt, code, '')
    saveCfg()
    return true
  }
  function startCapture(slot) {
    if (slotIndex(slot) < 0) return false
    captureSlot = Math.floor(Number(slot) || 0)
    captureWarnSlot = 0
    captureWarnUntil = 0
    return true
  }
  function cancelCapture() {
    captureSlot = 0
    captureWarnSlot = 0
    captureWarnUntil = 0
  }
  // 단축키 슬롯 5칸 모두 비우기 — 스킬 초기화·직업 초기화 성공 때 클라가 부른다
  function clearAllBindings() {
    slots = ST.defaultSlots()
    cancelCapture()
    saveCfg()
    return true
  }
  function countEquippedSlots() {
    var n = 0
    for (var i = 0; i < slots.length; i++) if (slots[i] && slots[i].skill) n++
    return n
  }
  function slotsSnapshot() {
    var out = []
    for (var i = 0; i < slots.length; i++) out.push(ST.cloneSlot(slots[i]))
    return out
  }

  // ══════════════════════════════════════════════════════════════
  // 6. 화면 배치 — 설계 좌표 608×316 (Menu_Client 와 같은 창 틀·8탭 독)
  // ══════════════════════════════════════════════════════════════
  var W = 608
  var HT = 316
  var WX = 48
  var WW = 560
  var WH = 316
  var TAB_W = 48
  var TAB_H = 28
  var TAB_STEP = 30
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
  var DOCK_Y = 14
  var DOCK_MENU_Y = HT - 14 - TAB_H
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
  function dockRect(i, tabCount) { return { x: 0, y: dockRectY(i, tabCount), w: TAB_W, h: TAB_H } }

  // 본문 좌표 — 왼쪽: 직업 띠 · [1차 스킬] [2차 스킬] 탭 · 스킬 트리 격자(Lv.행 × 4칸) / 오른쪽: SP · 단축키 5칸 · 버튼
  var BX = 60, BY = 44, BW = 534, BH = 250
  var LX = 68, LW = 302
  var RX = 378, RW = 210
  var JOB_Y = 48, JOB_H = 26
  var TREE_TAB_Y = 77, TREE_TAB_H = 13, TREE_TAB_W = 104, TREE_TAB_GAP = 4
  // 스킬 트리 격자 — 왼쪽 행 라벨(Lv.1 등) + 오른쪽 스킬 타일 4칸
  var GRID_Y = 93, GRID_BOTTOM = 290, GRID_X = 94, LABEL_W = 24, TILE_W = 66, TILE_GAP = 3, ROW_GAP = 3
  var SP_Y = 48, SP_H = 30
  var SLOT_Y0 = 92, SLOT_H = 26, SLOT_GAP = 2
  var BTN_Y = 233, BTN_H = 18
  var RESET_Y = 254, RESET_H = 16

  // ══════════════════════════════════════════════════════════════
  // 7. 데이터 — 런타임에 실제 스크립트 표를 새로 읽는다
  // ══════════════════════════════════════════════════════════════
  function gObj(name) {
    try { if (typeof global !== 'undefined' && global && global[name]) return global[name] } catch (e) {}
    return null
  }
  function rpgState() {
    try {
      var R = gObj('RpgLevel')
      if (R && R.cli && typeof R.cli.state === 'function') return R.cli.state()
    } catch (e) {}
    return null
  }
  var lastSyncAt = 0
  function rpgRequestSync(force) {
    var now = nowMs()
    if (!force && now - lastSyncAt < 2000) return
    lastSyncAt = now
    try {
      var R = gObj('RpgLevel')
      if (R && R.cli && typeof R.cli.request === 'function') R.cli.request('sync', '', '')
    } catch (e) {}
  }
  function rpgJob(id) {
    try {
      var J = gObj('RpgJob')
      if (J && typeof J.jobById === 'function') return J.jobById(id)
    } catch (e) {}
    return null
  }
  function rpgSkill() { return gObj('RpgSkill') }
  function skillById(id) {
    var S = rpgSkill()
    if (!S || typeof S.byId !== 'function') return null
    try { return S.byId(String(id || '')) } catch (e) { return null }
  }
  function maxSkillLv() {
    var S = rpgSkill()
    return (S && S.MAX_SKILL_LV) ? Math.floor(Number(S.MAX_SKILL_LV)) : 5
  }
  function playerAttack() {
    if (mc && mc.player && McAttributes && McAttributes.ATTACK_DAMAGE) {
      try {
        var v = Number(mc.player.getAttributeValue(McAttributes.ATTACK_DAMAGE))
        if (isFinite(v) && v > 0) return v
      } catch (e0) {}
    }
    var st = rpgState()
    if (st) {
      var effStr = Number(st.str) || 0
      try {
        var RL = gObj('RpgLevel')
        if (RL && typeof RL.effectiveStat === 'function') effStr = RL.effectiveStat(effStr, st.level || 1)
      } catch (eEff) {}
      return 1 + effStr * 0.4
    }
    return NaN
  }
  function atLevelOf(skill, lv) {
    var S = rpgSkill()
    if (!skill) return null
    if (S && typeof S.atLevel === 'function') {
      try { return S.atLevel(skill, lv) || skill } catch (e0) {}
    }
    return skill
  }
  function estimateOf(skill, st, lv) {
    if (!skill) return NaN
    var S = rpgSkill()
    if (!S || typeof S.skillPower !== 'function') return NaN
    var eff = atLevelOf(skill, lv || 1)
    var atk = playerAttack()
    if (!isFinite(atk)) return NaN
    var fix = 0
    try { fix = Number(S.weaponFixOf(skill.job)) || 0 } catch (e1) {}
    var spent = eff.manaCost > 0 ? eff.manaCost : 0
    var v = NaN
    try { v = Number(S.skillPower(skill.job, atk + fix, 0, eff.coef, spent, eff.manaPower)) } catch (e3) {}
    return v
  }
  function isHealSkill(skill) {
    if (!skill) return false
    var b = String(skill.baseId || '')
    return b === 'heal_field' || b === 'spirit_totem' || b === 'immortal_palace'
  }
  function estText(skill, st, lv) {
    if (!skill) return ''
    var eff = atLevelOf(skill, lv || 1)
    var v = estimateOf(skill, st, lv || 1)
    if (isHealSkill(skill) && isFinite(v) && v > 0) return '예상 회복 ' + v.toFixed(1)
    if (Number(eff.reduce) > 0) return '받는 피해 -' + Math.round(Number(eff.reduce) * 100) + '% · ' + Math.round((Number(eff.durationTicks) || 0) / 20) + '초'
    if (Number(skill.coef) > 0 && isFinite(v) && v > 0) return '예상 피해 ' + v.toFixed(1)
    return ''
  }
  // 레벨 lv 하나의 효과 값만 짧게 (툴팁 '현재 Lv.2 · 피해 115%')
  function effectValueText(sk, lv) {
    if (!sk) return ''
    var eff = atLevelOf(sk, lv)
    if (Number(sk.evadeDist) > 0) return evadeStatText(sk, lv)
    if (Number(sk.coef) > 0) return '피해 ' + Math.round(Number(eff.coef) * 100) + '%'
    var dur = Number(eff.durationTicks) || 0
    if (dur > 0) return '지속 ' + (dur / 20).toFixed(1) + '초'
    if (Number(sk.reduce) > 0) return '받는 피해 -' + Math.round(Number(eff.reduce) * 100) + '%'
    if (Number(sk.ambushCoef) > 0) return '암습 +' + Math.round(Number(eff.ambushCoef) * 100) + '%'
    return 'Lv.' + lv + ' 효과 강화'
  }
  // 레벨 lv 의 계수/지속을 'Lv.1 → Lv.2' 비교 문장으로 (미리보기 초록 글자)
  function previewText(sk, baseLv, lv) {
    if (!sk) return ''
    var eff = atLevelOf(sk, lv)
    if (Number(sk.evadeDist) > 0) {
      var eFrom = (baseLv > 0) ? atLevelOf(sk, baseLv) : null
      var dTo = Number(eff.evadeDist) || Number(sk.evadeDist) || 0
      var cdTo = fmtEvadeCd(eff, sk)
      var iTo = fmtEvadeSec(Number(eff.iframeTicks) || Number(sk.iframeTicks) || 1)
      if (eFrom) return '거리 ' + fmtEvadeDist(eFrom.evadeDist) + '→' + fmtEvadeDist(dTo) + '칸 · 쿨 ' + fmtEvadeCd(eFrom, sk) + '→' + cdTo + '초 · 무적 ' + fmtEvadeSec(eFrom.iframeTicks) + '→' + iTo + '초'
      return '거리 ' + fmtEvadeDist(dTo) + '칸 · 쿨 ' + cdTo + '초 · 무적 ' + iTo + '초'
    }
    // baseLv 가 0(미투자)이고 lv가 2 이상이면 Lv.1 기준과 비교해 보여 준다
    var baseEff = null
    if (baseLv > 0) baseEff = atLevelOf(sk, baseLv)
    else if (lv > 1) baseEff = atLevelOf(sk, 1)
    if (Number(sk.coef) > 0) {
      var cur = Math.round(Number(eff.coef) * 100)
      if (baseEff) return '피해 ' + Math.round(Number(baseEff.coef) * 100) + '%→' + cur + '%'
      return '피해 ' + cur + '%'
    }
    var dur = Number(eff.durationTicks) || 0
    if (dur > 0) {
      var cs = (dur / 20).toFixed(1)
      if (baseEff) return '지속 ' + (Number(baseEff.durationTicks) / 20).toFixed(1) + '→' + cs + '초'
      return '지속 ' + cs + '초'
    }
    if (Number(sk.reduce) > 0) {
      if (baseEff) return '감소 ' + Math.round(Number(baseEff.reduce) * 100) + '%→' + Math.round(Number(eff.reduce) * 100) + '%'
      return '받는 피해 -' + Math.round(Number(eff.reduce) * 100) + '%'
    }
    if (Number(sk.ambushCoef) > 0) {
      if (baseEff) return '암습 +' + Math.round(Number(baseEff.ambushCoef) * 100) + '→' + Math.round(Number(eff.ambushCoef) * 100) + '%'
      return '암습 +' + Math.round(Number(eff.ambushCoef) * 100) + '%'
    }
    return 'Lv.' + lv + ' 효과 강화'
  }

  // ── SP · 투자 상태 ──────────────────────────────────────────────
  // 스킬 초기화권 보유 수 — rpg:state(skillTickets) 와 skilltab:state(tickets) 중 큰 값
  function skillTicketsNow(st) {
    var s = st || rpgState()
    var a = s ? Math.max(0, Math.floor(Number(s.skillTickets) || 0)) : 0
    var b = Math.max(0, Math.floor(Number(skillStateTickets) || 0))
    return a > b ? a : b
  }
  function spTotalNow(st) {
    var s = st || rpgState()
    var lv = s ? Math.max(0, Math.floor(Number(s.level) || 0)) : 0
    var S = rpgSkill()
    if (S && typeof S.spTotalOf === 'function') { try { return Number(S.spTotalOf(lv)) || 0 } catch (e0) {} }
    var per = (S && S.SP_PER_LEVEL) ? Math.floor(Number(S.SP_PER_LEVEL)) : 2
    return Math.max(0, lv) * per
  }
  function invLv(id) {
    var v = Math.floor(Number(invested[String(id)]) || 0)
    return v > 0 ? v : 0
  }
  function lvOf(id) {
    var k = String(id)
    if (pending[k] !== undefined && pending[k] !== null) return Math.max(0, Math.floor(Number(pending[k]) || 0))
    return invLv(k)
  }
  function isOwned(id) { return invLv(id) >= 1 }
  function sumMap(obj) {
    var s = 0
    for (var k in obj) s += Math.max(0, Math.floor(Number(obj[k]) || 0))
    return s
  }
  function spInvestedNow() { return sumMap(invested) }
  function spInvestedPreview() {
    var s = sumMap(invested)
    for (var k in pending) {
      var from = invLv(k)
      var to = Math.max(0, Math.floor(Number(pending[k]) || 0))
      s += (to - from)
    }
    return s
  }
  function spAvailNow(st) { return Math.max(0, spTotalNow(st) - spInvestedNow()) }
  function spAvailPreview(st) { return Math.max(0, spTotalNow(st) - spInvestedPreview()) }
  function pendingCount() {
    var n = 0
    for (var k in pending) {
      if (Math.max(0, Math.floor(Number(pending[k]) || 0)) !== invLv(k)) n++
    }
    return n
  }
  function pendingSpDelta() { return spInvestedPreview() - spInvestedNow() }
  // 지금 이 플레이어가 열 수 있는 트리 id (기본 직업 + 고른 전직)
  function treeAccessOf(sk, st) {
    var S = rpgSkill()
    var s = st || rpgState()
    if (!sk || !s) return false
    if (S && typeof S.treeAccessible === 'function') {
      try { return !!S.treeAccessible(sk, String(s.job || ''), String(s.adv || '')) } catch (e0) {}
    }
    return String(sk.job || '') === String(s.job || '')
  }
  function accessibleTreeIds(st) {
    var S = rpgSkill()
    var s = st || rpgState()
    var out = []
    if (!s) return out
    var job = String(s.job || '')
    var adv = String(s.adv || '')
    if (S && typeof S.accessibleTreeIds === 'function') {
      try { return S.accessibleTreeIds(job, adv) || [] } catch (e0) {}
    }
    if (job) out.push(job)
    if (adv) out.push(adv)
    return out
  }
  function treeInfo(tid) {
    var S = rpgSkill()
    if (S && typeof S.treeById === 'function') {
      try { var t = S.treeById(String(tid)); if (t) return t } catch (e0) {}
    }
    return null
  }
  function treeTiers(tid) {
    var t = treeInfo(tid)
    if (t && t.tiers) return t.tiers.slice()
    return [1, 5, 10, 15]
  }
  function treeLabel(tid) {
    if (String(tid === undefined || tid === null ? '' : tid) === 'common') return '전 직업 공통'
    var t = treeInfo(tid)
    if (t && t.label) return String(t.label)
    var j = rpgJob(tid)
    return j ? String(j.label) : String(tid || '')
  }
  function skillsInTier(tid, tier) {
    var S = rpgSkill()
    if (S && typeof S.skillsOfTier === 'function') {
      try { return S.skillsOfTier(tid, tier) || [] } catch (e0) {}
    }
    return []
  }
  function skillsOfTree(tid) {
    var S = rpgSkill()
    if (S && typeof S.skillsOfTree === 'function') {
      try { return S.skillsOfTree(tid) || [] } catch (e0) {}
    }
    return []
  }
  // 지금 직업·전직으로 쓸 수 있는 트리에서 배운(투자 Lv.1+) 스킬 전부 — 장착 피커 목록
  function ownedSkillList(st) {
    var s = st || rpgState()
    var out = []
    if (!s) return out
    var ids = accessibleTreeIds(s)
    for (var i = 0; i < ids.length; i++) {
      var list = skillsOfTree(ids[i])
      for (var k = 0; k < list.length; k++) {
        if (isOwned(list[k].id)) out.push(list[k])
      }
    }
    // 2026-12-30 전 직업 공통 회피(구르기·스텝) — 직업 트리 밖이라 따로 넣는다
    var commons = commonSkillsOf()
    for (var c = 0; c < commons.length; c++) {
      if (isOwned(commons[c].id)) out.push(commons[c])
    }
    return out
  }
  function skillName(id) {
    var sk = skillById(id)
    return sk ? String(sk.name || id) : String(id || '')
  }
  function currentTreeId(st) {
    var s = st || rpgState()
    var ids = accessibleTreeIds(s)
    var want = String(viewTree || '')
    if (want && ids.indexOf(want) >= 0) return want
    return ids.length ? ids[0] : ''
  }
  // 긴 문장을 폭에 맞춰 여러 줄로 나눈다 (공백 우선 줄바꿈)
  function wrapLines(font, text, maxW) {
    var s = String(text === undefined || text === null ? '' : text)
    var lines = []
    var cur = ''
    for (var i = 0; i < s.length; i++) {
      var ch = s.charAt(i)
      if (ch === '\n') { if (cur) lines.push(cur); cur = ''; continue }
      var test = cur + ch
      if (strW(font, test) > maxW && cur.length > 0) {
        var sp = cur.lastIndexOf(' ')
        if (sp > 0 && ch !== ' ') {
          lines.push(cur.substring(0, sp))
          cur = cur.substring(sp + 1) + ch
        } else {
          lines.push(cur)
          cur = (ch === ' ' ? '' : ch)
        }
      } else {
        cur = test
      }
    }
    if (cur.length > 0) lines.push(cur)
    return lines
  }

  // ── 2026-12-30 Lv.1 회피 선택(구르기·스텝 — 상호 배타) ─────────────
  function commonSkillsOf() {
    var S = rpgSkill()
    if (S && typeof S.commonSkills === 'function') {
      try { return S.commonSkills() || [] } catch (e0) {}
    }
    return []
  }
  function evadePairIds() {
    var S = rpgSkill()
    if (S && S.EVADE_IDS) { try { return S.EVADE_IDS.slice() } catch (e1) {} }
    return ['evade_roll', 'evade_step']
  }
  function evadeCounterpartId(id) {
    var s = String(id === undefined || id === null ? '' : id)
    if (!s) return ''
    var S = rpgSkill()
    if (S && typeof S.evadeCounterpart === 'function') {
      try { var c = String(S.evadeCounterpart(s) || ''); if (c) return c } catch (e2) {}
    }
    if (s === 'evade_roll') return 'evade_step'
    if (s === 'evade_step') return 'evade_roll'
    return ''
  }
  // 다른 쪽 회피를 이미 배웠거나 미리 찍었으면 그 id, 아니면 '' — 잠김 판정
  function evadeLockedBy(sk) {
    if (!sk) return ''
    var id = String(sk.id || '')
    var c = evadeCounterpartId(id)
    if (!c) return ''
    return lvOf(c) > 0 ? c : ''
  }
  // 받침에 맞는 주제 조사 — '구르기는' · '스텝은'
  function withTopicParticle(name) {
    var s = String(name === undefined || name === null ? '' : name)
    if (!s) return s
    var c = s.charCodeAt(s.length - 1)
    if (c < 0xAC00 || c > 0xD7A3) return s + '는'
    return s + (((c - 0xAC00) % 28) !== 0 ? '은' : '는')
  }
  // 목적격 조사 — '구르기를' · '스텝을'
  function withObjectParticle(name) {
    var s = String(name === undefined || name === null ? '' : name)
    if (!s) return s
    var c = s.charCodeAt(s.length - 1)
    if (c < 0xAC00 || c > 0xD7A3) return s + '를'
    return s + (((c - 0xAC00) % 28) !== 0 ? '을' : '를')
  }
  function fmtEvadeDist(v) {
    var n = Math.round((Number(v) || 0) * 100) / 100
    return String(n)
  }
  function fmtEvadeCd(eff, sk) {
    var sec = Number(eff && eff.cooldownSec)
    if (!(sec > 0)) sec = Number(sk && sk.cooldownSec) || 0
    return String(Math.round(sec * 10) / 10)
  }
  function fmtEvadeSec(ticks) {
    // 2026-12-31 무적 시간도 레벨 성장 — 소수 틱(구르기 5.6틱 = 0.28초 등) 그대로 초로 바꾼다
    var ms = Math.max(1, Math.round((Number(ticks) || 0) * 50))
    var t = ms / 1000
    var s = t.toFixed(2)
    if (s.charAt(s.length - 1) === '0') s = s.substring(0, s.length - 1)
    if (s.charAt(s.length - 1) === '0') s = s.substring(0, s.length - 1)
    return s
  }
  function evadeStatText(sk, lv) {
    if (!sk) return ''
    var eff = atLevelOf(sk, lv || 1)
    var dist = Number(eff.evadeDist) || Number(sk.evadeDist) || 0
    var ticks = Number(eff.iframeTicks) || Number(sk.iframeTicks) || 1
    return '거리 ' + fmtEvadeDist(dist) + '칸 · 쿨 ' + fmtEvadeCd(eff, sk) + '초 · 무적 ' + fmtEvadeSec(ticks) + '초'
  }

  // ── 투자 조작 (미리 찍기) ────────────────────────────────────────
  function canInvest(sk, st) {
    if (!sk) return false
    var s = st || rpgState()
    if (!s) return false
    var lv = Math.max(0, Math.floor(Number(s.level) || 0))
    if (lv < (Number(sk.unlock) || 1)) return false
    if (!treeAccessOf(sk, s)) return false
    // 2026-12-30 구르기·스텝은 하나만 — 다른 쪽을 배웠으면 잠김
    if (evadeLockedBy(sk)) return false
    return true
  }
  function addPoint(sk) {
    if (!sk) return false
    var id = String(sk.id)
    if (!canInvest(sk)) return false
    var cur = lvOf(id)
    if (cur >= maxSkillLv()) return false
    if (spAvailPreview() < 1) return false
    var next = cur + 1
    if (next === invLv(id)) delete pending[id]
    else pending[id] = next
    return true
  }
  function removePoint(sk) {
    if (!sk) return false
    var id = String(sk.id)
    var cur = lvOf(id)
    var base = invLv(id)
    if (cur <= base) return false
    var next = cur - 1
    if (next === base) delete pending[id]
    else pending[id] = next
    return true
  }
  function revertPending() {
    pending = {}
    return true
  }
  function allocStringOfPending() {
    var changed = {}
    var k
    for (k in pending) {
      var to = Math.max(0, Math.floor(Number(pending[k]) || 0))
      if (to !== invLv(k)) changed[k] = to
    }
    return ST.formatLvList(changed)
  }
  function openConfirm() {
    if (batchBusy) return false
    if (!pendingCount()) return false
    confirmModalOpen = true
    return true
  }
  function confirmApply() {
    if (batchBusy) return false
    var alloc = allocStringOfPending()
    if (!alloc) { confirmModalOpen = false; return false }
    confirmModalOpen = false
    batchBusy = true
    try {
      if (mc && mc.player && typeof mc.player.sendData === 'function') {
        mc.player.sendData(ST.CH.BATCH, { alloc: alloc })
        return true
      }
    } catch (eSend) { logOnce('batch_send', eSend) }
    batchBusy = false
    return false
  }

  // ── 서버 상태 반영 ──────────────────────────────────────────────
  function readStr(d, key) {
    if (!d) return ''
    try { if (typeof d.getString === 'function') return String(d.getString(key) || '') } catch (e0) {}
    try { var v = d[key]; return v === undefined || v === null ? '' : String(v) } catch (e1) {}
    return ''
  }
  function readNum(d, key, defVal) {
    if (!d) return defVal
    try { if (typeof d.getInt === 'function') { var a = Number(d.getInt(key)); return isFinite(a) ? a : defVal } } catch (e0) {}
    try { var b = Number(d[key]); return isFinite(b) ? b : defVal } catch (e1) {}
    return defVal
  }
  // 적용된 스킬 레벨(서버 확정)을 반영하고, 못 쓰게 된 슬롯을 비운다
  function applyStatePayload(p) {
    if (!p) return false
    invested = ST.parseLvList(String(p.lv || ''))
    if (p.tickets !== undefined && p.tickets !== null) {
      var tk = Math.floor(Number(p.tickets))
      if (isFinite(tk) && tk >= 0) skillStateTickets = tk
    }
    stateReady = true
    pending = {}
    pruneSlots()
    return true
  }
  // 소유하지 않았거나(레벨 0) 지금 직업·전직으로 못 쓰는 스킬이 낀 슬롯은 자동으로 비운다
  function pruneSlots() {
    if (!stateReady) return false
    var changed = false
    var s = rpgState()
    for (var i = 0; i < slots.length; i++) {
      var id = String(slots[i].skill || '')
      if (!id) continue
      var sk = skillById(id)
      var ok = isOwned(id) && sk && treeAccessOf(sk, s)
      if (!ok) {
        slots[i].skill = ''
        slots[i].keyType = ''
        slots[i].keyCode = 0
        slots[i].keyLabel = ''
        changed = true
      }
    }
    if (changed) saveCfg()
    return changed
  }
  function requestState() {
    try {
      if (mc && mc.player && typeof mc.player.sendData === 'function') {
        mc.player.sendData(ST.CH.SYNC, {})
        return true
      }
    } catch (e0) { logOnce('sync_send', e0) }
    return false
  }

  // ══════════════════════════════════════════════════════════════
  // 8. 공용 그리기 — 창 · 8탭 독 · 머리띠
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
    if (!txIcon(g, tab.glyph, iconX, y + 1, isz)) fillRect(g, iconX + 3, y + 4, 10, 10, sel ? C.sageHi : C.sageDeep)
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
    if (hovIdx >= 0) drawSideTab(g, font, rects[hovIdx].x, rects[hovIdx].y, tabs[hovIdx], false, true)
    for (i = 0; i < n; i++) {
      if (tabs[i].id === activeId) continue
      var ar = rects[i]
      pushClick(ar.x, ar.y, ar.w, ar.h, 'tab:' + tabs[i].id)
    }
  }
  function drawHeader(g, font, mx, my, pushClick) {
    if (!txIcon(g, 'skill', WX + 12, 10, 18)) fillRect(g, WX + 15, 13, 12, 12, C.sage)
    drawTextScaled(g, font, '스킬', WX + 36, 8, 1.8, C.ink, false)
    var tw = strW(font, '스킬') * 1.8
    var stH = rpgState()
    var jobH = stH ? rpgJob(stH.job) : null
    var advH = ''
    try {
      var JH = gObj('RpgJob')
      if (JH && stH && stH.adv && typeof JH.advById === 'function') {
        var ad = JH.advById(String(stH.adv))
        if (ad) advH = String(ad.label || '')
      }
    } catch (eAdvH) {}
    var headSub = SKILL_WINDOW_EMPTY ? '· Lv.1 회피 선택 — 구르기 / 스텝 (모든 직업 공통 · 하나만 선택)'
      : (jobH ? ('· ' + jobH.label + (advH ? (' · ' + advH + ' 전직') : ' · 전직 전') + ' · 12트리 · 스킬당 최대 Lv.5 · 레벨업당 2 SP')
      : '· SP 로 스킬을 찍는 12트리 스킬 트리 · 레벨업당 2 SP · 스킬당 최대 Lv.5')
    drawFitLine(g, font, headSub, Math.round(WX + 36 + tw + 8), 16, WW - 140, C.inkSoft, 0.7)
    var cx = WX + WW - 26
    var cy = 10
    var cs = 14
    var chov = hit(mx, my, cx, cy, cs, cs)
    if (!txWidgetSprite(g, chov ? WG.close1 : WG.close0, cx, cy)) {
      roundRect(g, cx, cy, cs, cs, 3, chov ? C.red : C.paperDk, C.line)
      drawCenterStr(g, font, '✕', cx + cs / 2, cy + 3, chov ? C.offwhite : C.ink, false)
    }
    pushClick(cx, cy, cs, cs, 'close')
    fillRect(g, WX + 12, 36, WW - 24, 1, (0xAA6E6654 | 0))
    fillRect(g, WX + 12, 37, WW - 24, 1, (0x33FFF7E8 | 0))
  }

  // ══════════════════════════════════════════════════════════════
  // 9. 본문 그리기
  // ══════════════════════════════════════════════════════════════
  function drawBodyBg(g) {
    roundRect(g, BX, BY, BW, BH, 6, JC.bg, JC.edge)
    fillRect(g, BX + 5, BY + 2, BW - 10, 1, JC.hiLine)
    fillRect(g, BX + 3, BY + 3, 2, BH - 6, (0x22FFF7E8 | 0))
  }

  function drawJobStrip(g, font, st) {
    var x = LX, y = JOB_Y, w = LW, h = JOB_H
    roundRect(g, x, y, w, h, 5, JC.cardHi, JC.line)
    fillRect(g, x + 5, y + 1, w - 10, 1, JC.hiLine)
    if (!txIcon(g, 'skill', x + 7, y + 4, 16)) fillRect(g, x + 10, y + 7, 10, 10, JC.sage)
    var job = (st && st.job) ? rpgJob(st.job) : null
    var level = st ? (Number(st.level) || 1) : 1
    var title = job ? job.label : '직업 없음'
    drawTextScaled(g, font, title, x + 27, y + 2, 1.15, JC.ink, false)
    var tw = strW(font, title) * 1.15
    var lvTxt = 'Lv.' + level
    var lvX = Math.round(x + 27 + tw + 5)
    drawStr(g, font, lvTxt, lvX, y + 5, JC.sageDeep, false)
    // 전직 배지 — 고른 전직 이름 또는 '전직 전'
    var advLabel = ''
    try {
      var J = gObj('RpgJob')
      if (J && st && st.adv && typeof J.advById === 'function') {
        var ad = J.advById(String(st.adv))
        if (ad) advLabel = String(ad.label || '')
      }
    } catch (eA) {}
    var badge = advLabel ? ('전직: ' + advLabel) : '전직 전'
    var bw = strW(font, badge) + 12
    var bx = x + w - bw - 4
    var bg = advLabel ? JC.sageDeep : JC.sageDk
    var be = advLabel ? JC.sageDk : JC.edge
    roundRect(g, bx, y + 3, bw, 13, 3, bg, be)
    drawCenterStr(g, font, badge, bx + bw / 2, y + 6, JC.cream, false)
    // 마나 — 레벨 오른쪽, 배지 왼쪽까지 (넘치면 말줄임)
    var manaTxt = ''
    if (st && st.manaMax > 0) manaTxt = '마나 ' + Math.floor(Number(st.mana) || 0) + ' / ' + Math.floor(Number(st.manaMax) || 0)
    if (manaTxt) {
      var mx1 = lvX + strW(font, lvTxt) + 9
      var mroom = bx - mx1 - 4
      if (mroom > 34) drawStr(g, font, fit(font, manaTxt, mroom), mx1, y + 5, JC.inkSoft, false)
    }
    // 둘째 줄 — 패시브 (배지 왼쪽까지 한 줄, 넘치면 말줄임)
    var sub = job ? ('패시브: ' + job.passive) : '능력치 탭에서 직업을 선택하면 스킬 트리가 열려요'
    if (!job) {
      var unlockLv = 5
      try { var JU = gObj('RpgJob'); if (JU && JU.JOB_UNLOCK_LEVEL) unlockLv = Math.floor(Number(JU.JOB_UNLOCK_LEVEL)) || 5 } catch (eUL) {}
      if (level < unlockLv) sub = 'Lv.' + unlockLv + ' 달성 시 직업을 선택할 수 있어요 (능력치 탭)'
    }
    var subW = bx - (x + 27) - 6
    if (subW > 30) drawStr(g, font, fit(font, sub, subW), x + 27, y + 15, JC.inkSoft, false)
  }

  // [1차 스킬] [2차 스킬] — 2차 스킬은 전직 전이면 '2차 스킬 (Lv.20+ · 보스)' 로 잠김
  function drawTreeTabs(g, font, mx, my, pushClick, st) {
    var ids = accessibleTreeIds(st)
    if (!ids.length) return
    var advId = (st && st.adv) ? String(st.adv) : ''
    var defs = []
    defs.push({ id: ids[0], label: '1차 스킬', locked: false })
    if (advId && ids.indexOf(advId) >= 0) defs.push({ id: advId, label: '2차 스킬', locked: false })
    else defs.push({ id: '__adv_locked', label: '2차 스킬 (Lv.20+ · 보스)', locked: true })
    var cur = currentTreeId(st)
    var i2, tx, ty, sel, hov, locked
    for (i2 = 0; i2 < defs.length; i2++) {
      tx = LX + i2 * (TREE_TAB_W + TREE_TAB_GAP)
      ty = TREE_TAB_Y
      locked = !!defs[i2].locked
      sel = !locked && (defs[i2].id === cur)
      hov = !sel && !locked && hit(mx, my, tx, ty, TREE_TAB_W, TREE_TAB_H)
      roundRect(g, tx, ty, TREE_TAB_W, TREE_TAB_H, 3,
        sel ? JC.sage : (locked ? JC.cardHi : (hov ? JC.paper : JC.cardHi)),
        sel ? JC.sageDk : (locked ? JC.lineSoft : JC.line))
      if (sel) fillRect(g, tx + 4, ty + 1, TREE_TAB_W - 8, 1, (0x44FFF9EC | 0))
      drawFitCenter(g, font, defs[i2].label, tx + TREE_TAB_W / 2, ty + 3, TREE_TAB_W - 8,
        sel ? JC.cream : (locked ? JC.inkFaint : (hov ? JC.ink : JC.inkSoft)), 0.6)
      if (!sel && !locked && pushClick) pushClick(tx, ty, TREE_TAB_W, TREE_TAB_H, 'tree:' + defs[i2].id)
    }
    if (advId) {
      var hintW = LW - (defs.length * TREE_TAB_W + (defs.length - 1) * TREE_TAB_GAP) - 6
      if (hintW > 30) drawRightStr(g, font, fit(font, treeLabel(advId) + ' 2차 스킬', hintW), LX + LW, TREE_TAB_Y + 3, JC.inkFaint, false)
    }
  }

  // 스킬 타일 — [큰 아이콘] + [짧은 이름] + [작은 레벨 배지] + [−] [+]
  //   설명 · 쿨타임 · 마나 · 계수/피해 · 다음 레벨 미리보기는 마우스를 올렸을 때만 툴팁으로 보여 준다.
  function drawSkillTile(g, font, mx, my, pushClick, st, sk, x, y, w, h) {
    if (!sk) {
      roundRect(g, x, y, w, h, 4, JC.card, JC.lineSoft)
      return
    }
    var id = String(sk.id)
    var level = st ? (Number(st.level) || 1) : 1
    var unlocked = level >= (Number(sk.unlock) || 1) && treeAccessOf(sk, st)
    var baseLv = invLv(id)
    var curLv = lvOf(id)
    var changed = curLv !== baseLv
    var slotted = 0
    try { slotted = ST.slotOfSkill ? Number(ST.slotOfSkill(id)) || 0 : 0 } catch (eSl) { slotted = 0 }
    var hov = hit(mx, my, x, y, w, h)
    if (hov) { hoverSkill = sk; hoverAnchor = { x: x, y: y, w: w, h: h } }
    // 타일 전체 클릭 = +1 SP 미리 찍기 ([−]/[+] 버튼보다 먼저 쌓아 버튼이 우선되게 한다)
    if (pushClick) pushClick(x, y, w, h, 'sk:tile:' + id)
    roundRect(g, x, y, w, h, 4, changed ? JC.sel : (hov ? JC.cardHi : JC.card),
      changed ? JC.good : (hov ? JC.sage : (slotted > 0 ? JC.sageDeep : JC.line)))
    if (changed) boxBorder(g, x + 1, y + 1, w - 2, h - 2, JC.goodHi)
    fillRect(g, x + 4, y + 1, w - 8, 1, JC.hiLine)
    // 큰 아이콘 상자
    var big = h >= 56
    var ib = big ? 36 : 25
    var ibx = x + Math.floor((w - ib) / 2)
    var iby = y + (big ? 3 : 2)
    roundRect(g, ibx, iby, ib, ib, 4, unlocked ? JC.paper : JC.cardHi, unlocked ? (hov ? JC.sage : JC.sageDk) : JC.lineSoft)
    var isz = ib - 4
    if (!txSkillIcon(g, sk, ibx + 2, iby + 2, isz)) fillRect(g, ibx + 5, iby + 5, isz - 6, isz - 6, unlocked ? JC.sage : JC.inkFaint)
    if (!unlocked) {
      var lsz = big ? 14 : 11
      txIcon(g, 'lock', ibx + ib - lsz + 1, iby + ib - lsz + 1, lsz)
    }
    // 장착 중이면 왼쪽 위에 슬롯 번호 배지
    if (slotted > 0 && unlocked) {
      roundRect(g, x + 2, y + 2, 11, 11, 2, JC.sage, JC.sageDk)
      drawCenterStr(g, font, String(slotted), x + 7, y + 4, JC.cream, false)
    }
    // 짧은 이름
    var nameY = big ? y + 41 : y + 28
    drawFitCenter(g, font, String(sk.name || ''), x + w / 2, nameY, w - 6, unlocked ? JC.ink : JC.inkFaint, 0.55)
    // 아래 줄 — [−] [+] · 레벨 배지
    var btnH = big ? 12 : 10
    var btnW = big ? 14 : 11
    var by = y + h - btnH - 1
    var canMinus = unlocked && curLv > baseLv
    var canPlus = unlocked && curLv < maxSkillLv() && spAvailPreview() >= 1
    var mHov = canMinus && hit(mx, my, x + 3, by, btnW, btnH)
    roundRect(g, x + 3, by, btnW, btnH, 2, canMinus ? (mHov ? JC.paper : JC.cardHi) : JC.card, canMinus ? JC.line : JC.lineSoft)
    drawCenterStr(g, font, '−', x + 3 + btnW / 2, by + (big ? 2 : 1), canMinus ? (mHov ? JC.ink : JC.inkSoft) : JC.inkFaint, false)
    if (canMinus && pushClick) pushClick(x + 3, by, btnW, btnH, 'sk:minus:' + id)
    var px = x + 3 + btnW + 1
    var pHov = canPlus && hit(mx, my, px, by, btnW, btnH)
    roundRect(g, px, by, btnW, btnH, 2, canPlus ? (pHov ? JC.sageHi : JC.sage) : JC.card, canPlus ? JC.sageDk : JC.lineSoft)
    drawCenterStr(g, font, '+', px + btnW / 2, by + (big ? 2 : 1), canPlus ? JC.cream : JC.inkFaint, false)
    if (canPlus && pushClick) pushClick(px, by, btnW, btnH, 'sk:plus:' + id)
    var badge = ''
    var bcol = JC.inkFaint
    if (!unlocked) { badge = 'Lv.' + sk.unlock + ' 잠김'; bcol = JC.red }
    else if (changed) { badge = 'Lv.' + baseLv + '→' + curLv; bcol = JC.good }
    else if (baseLv > 0) { badge = 'Lv.' + baseLv + '/' + maxSkillLv(); bcol = JC.sageDeep }
    else { badge = '미투자'; bcol = JC.inkFaint }
    var badgeW = big ? 30 : 34
    drawFitCenter(g, font, badge, x + w - 3 - badgeW / 2, by + (big ? 3 : 2), badgeW, bcol, 0.55)
  }

  // 스킬 트리 격자 — 한 화면에 트리 전체: Lv.1 / Lv.5 / Lv.10 / Lv.15 행 (2차 스킬은 Lv.20 / Lv.30)
  function drawTreeGrid(g, font, mx, my, pushClick, st, tid) {
    var tiers = treeTiers(tid)
    var n = tiers.length
    if (!n) return
    var avail = GRID_BOTTOM - GRID_Y
    var rowH = Math.floor((avail - ROW_GAP * (n - 1)) / n)
    if (rowH > 72) rowH = 72
    var total = rowH * n + ROW_GAP * (n - 1)
    var top0 = GRID_Y + Math.floor((avail - total) / 2)
    var level = st ? Math.max(0, Math.floor(Number(st.level) || 0)) : 0
    var r, c
    for (r = 0; r < n; r++) {
      var tl = Number(tiers[r]) || 1
      var ry = top0 + r * (rowH + ROW_GAP)
      var lockedRow = level < tl
      var ly = ry + Math.floor(rowH / 2) - 8
      roundRect(g, LX, ly, LABEL_W, 16, 3, lockedRow ? JC.cardHi : JC.card, lockedRow ? JC.lineSoft : JC.line)
      drawFitCenter(g, font, 'Lv.' + tl, LX + LABEL_W / 2, ly + 4, LABEL_W - 4, lockedRow ? JC.inkFaint : JC.inkSoft, 0.58)
      var list = skillsInTier(tid, tl)
      for (c = 0; c < 4; c++) {
        var tx = GRID_X + c * (TILE_W + TILE_GAP)
        drawSkillTile(g, font, mx, my, pushClick, st, list.length > c ? list[c] : null, tx, ry, TILE_W, rowH)
      }
    }
  }

  // 오른쪽 위 — SP 현황 상자
  function drawSpBox(g, font, st) {
    var x = RX, y = SP_Y, w = RW, h = SP_H
    roundRect(g, x, y, w, h, 4, JC.cardHi, JC.line)
    fillRect(g, x + 5, y + 1, w - 10, 1, JC.hiLine)
    var total = spTotalNow(st)
    var avail = spAvailPreview(st)
    var delta = pendingSpDelta()
    var availCol = (avail <= 0 && pendingCount() > 0) ? JC.red : JC.good
    drawStr(g, font, 'SP', x + 8, y + 6, JC.inkFaint, false)
    drawTextScaled(g, font, String(avail), x + 25, y + 3, 1.3, availCol, false)
    var aw = strW(font, String(avail)) * 1.3
    drawStr(g, font, '/ ' + total + ' 사용 가능', Math.round(x + 25 + aw + 4), y + 6, JC.inkSoft, false)
    drawRightStr(g, font, '투자 ' + spInvestedPreview(), x + w - 7, y + 6, JC.inkSoft, false)
    var line2 = ''
    var col2 = JC.inkFaint
    if (delta !== 0) {
      line2 = '미리 찍음 ' + (delta > 0 ? ('+' + delta) : String(delta)) + ' SP · [적용]을 누르세요'
      col2 = JC.good
    } else if (pendingCount() > 0) {
      line2 = '변경 사항이 있어요 · [되돌리기] / [적용]'
      col2 = JC.gold
    } else {
      line2 = '레벨업마다 +2 SP · 스킬당 최대 Lv.' + maxSkillLv()
      col2 = JC.inkFaint
    }
    drawFitLine(g, font, line2, x + 8, y + 18, w - 16, col2, 0.72)
  }

  // 단축키 슬롯 1칸 — [슬롯N] [아이콘] [스킬명] [비우기] / [키 라벨] [키 지정] [해제]
  //   슬롯의 메인 영역(번호·아이콘·이름)을 클릭하면 장착 피커 팝업이 열린다.
  function drawSlotCard(g, font, mx, my, pushClick, st, slot, topY) {
    var x = RX, y = topY, w = RW, h = SLOT_H
    var cap = (captureSlot === slot)
    var skId = slotSkill(slot)
    var sk = skId ? skillById(skId) : null
    var mainHov = !cap && hit(mx, my, x + 2, y + 1, w - 4, 12)
    roundRect(g, x, y, w, h, 4, cap ? JC.sageWashHi : (mainHov ? JC.cardHi : JC.card), cap ? JC.sage : (mainHov ? JC.sageDeep : JC.line))
    fillRect(g, x + 5, y + 1, w - 10, 1, JC.hiLine)
    // 슬롯 번호 배지
    roundRect(g, x + 4, y + 2, 24, 11, 2, JC.sageDeep, JC.sageDk)
    drawCenterStr(g, font, '슬롯' + slot, x + 16, y + 4, JC.cream, false)
    // 스킬 아이콘 (장착 시)
    var nx = x + 32
    if (sk) {
      roundRect(g, x + 31, y + 2, 11, 11, 2, JC.paper, JC.sage)
      if (!txSkillIcon(g, sk, x + 32, y + 3, 9)) fillRect(g, x + 34, y + 5, 5, 5, JC.sage)
      nx = x + 45
    }
    var nameTxt = sk ? String(sk.name) : (skId ? skId : '빈 칸')
    var nameMax = w - (nx - x) - (skId ? 36 : 4) - 2
    drawFitLine(g, font, nameTxt, nx, y + 4, nameMax, sk ? JC.ink : JC.inkFaint, 0.72)
    // 메인 영역 클릭 → 장착 피커 (비우기 버튼보다 먼저 쌓아 버튼이 우선)
    if (!cap && pushClick) pushClick(x + 2, y + 1, w - 4, 12, 'sk:pick:' + slot)
    if (skId) {
      var ubx = x + w - 4 - 30, uby = y + 2, ubw = 30, ubh = 11
      var uhov = hit(mx, my, ubx, uby, ubw, ubh)
      roundRect(g, ubx, uby, ubw, ubh, 2, uhov ? JC.cardHi : JC.paper, JC.line)
      drawCenterStr(g, font, '비우기', ubx + ubw / 2, uby + 2, uhov ? JC.ink : JC.inkSoft, false)
      if (pushClick) pushClick(ubx, uby, ubw, ubh, 'sk:unequip:' + slot)
    }
    if (cap) {
      roundRect(g, x + 4, y + 14, w - 8, 11, 2, JC.cream, JC.sage)
      var warn = (captureWarnSlot === slot && captureWarnUntil > nowMs())
      var prompt = warn ? '1·2 는 포션 전용 키라 지정할 수 없어요' : '키를 누르세요 (ESC 취소 · 우클릭 해제)'
      drawFitCenter(g, font, prompt, x + w / 2, y + 16, w - 12, warn ? JC.red : JC.sageDeep, 0.55)
      return
    }
    var hasKey = !!slotKeyLabel(slot)
    var kx = x + 4, ky = y + 14, kw = 46, kh = 11
    roundRect(g, kx, ky, kw, kh, 2, hasKey ? JC.cream : JC.cardHi, hasKey ? JC.line : JC.lineSoft)
    if (hasKey) {
      drawFitCenter(g, font, slotKeyLabel(slot), kx + kw / 2, ky + 2, kw - 4, JC.ink, 0.55)
    } else {
      drawCenterStr(g, font, '없음', kx + kw / 2, ky + 2, JC.inkFaint, false)
    }
    var kx2 = x + 54, kw2 = 42
    var khov = hit(mx, my, kx2, ky, kw2, kh)
    roundRect(g, kx2, ky, kw2, kh, 2, khov ? JC.sageHi : JC.sage, JC.sageDk)
    drawCenterStr(g, font, '키 지정', kx2 + kw2 / 2, ky + 2, JC.cream, false)
    if (pushClick) pushClick(kx2, ky, kw2, kh, 'sk:key:' + slot)
    var cx2 = x + 100, cw = 26
    var chov = hasKey && hit(mx, my, cx2, ky, cw, kh)
    roundRect(g, cx2, ky, cw, kh, 2, hasKey ? (chov ? JC.cardHi : JC.paper) : JC.cardHi, hasKey ? JC.line : JC.lineSoft)
    drawCenterStr(g, font, '해제', cx2 + cw / 2, ky + 2, hasKey ? JC.ink : JC.inkFaint, false)
    if (hasKey && pushClick) pushClick(cx2, ky, cw, kh, 'sk:keyclear:' + slot)
  }

  // ══════════════════════════════════════════════════════════════
  // 9-1. 마우스 호버 툴팁 — 스킬 타일/피커 칸 위에 마우스를 올리면 최상단에 그린다
  // ══════════════════════════════════════════════════════════════
  var TT_W = 256
  function drawSkillTooltip(g, font, sk, st, ax, ay, aw, ah) {
    if (!sk) return
    var id = String(sk.id)
    var level = st ? (Number(st.level) || 1) : 1
    var unlocked = level >= (Number(sk.unlock) || 1) && treeAccessOf(sk, st)
    var baseLv = invLv(id)
    var curLv = lvOf(id)
    var changed = curLv !== baseLv
    var maxLv = maxSkillLv()
    var padX = 9, padY = 8
    var innerW = TT_W - padX * 2
    // 전체 설명 — effectLong (반복 꼬리 문구는 뺀다)
    var desc = String(sk.effectLong || sk.effectShort || sk.triggerLong || '')
    desc = desc.split(' · 스킬 레벨이 오를 때마다 피해·효과 +15%').join('')
    // 쿨타임·마나는 바로 아래 전용 줄에 따로 보여 주니 설명에서는 덜어 낸다
    var cutCd = desc.indexOf(' · 쿨타임 ')
    if (cutCd >= 0) desc = desc.substring(0, cutCd)
    var dLines = wrapLines(font, desc, innerW - 2)
    if (dLines.length > 5) dLines = dLines.slice(0, 5)
    // 상태 안내
    var notice = '', noticeCol = JC.gold
    var jobOk = sk.common === true || String(sk.job || '') === String(st ? st.job : '') || (!!st && st.job === 'shaman' && sk.job === 'mage')
    if (!jobOk) { notice = '다른 직업 전용 스킬'; noticeCol = JC.red }
    else if (!treeAccessOf(sk, st)) { notice = '2차 스킬 — 전직 후 열림'; noticeCol = JC.red }
    else if (evadeLockedBy(sk) && baseLv === 0 && !changed) { notice = skillName(evadeCounterpartId(id)) + ' 선택 중 — 잠김 (스킬 초기화로 다시 선택)'; noticeCol = JC.red }
    else if (level < (Number(sk.unlock) || 1)) { notice = 'Lv.' + sk.unlock + ' 부터 해금'; noticeCol = JC.red }
    else if (sk.common === true && baseLv === 0 && !changed) { notice = '미투자 — 타일 클릭 또는 [+] 로 SP 1 투자 · 구르기/스텝 중 하나만'; noticeCol = JC.gold }
    else if (baseLv === 0 && !changed) { notice = '미투자 — 타일 클릭 또는 [+] 로 SP 1 투자'; noticeCol = JC.gold }
    else if (curLv >= maxLv) { notice = '최대 레벨 (Lv.' + maxLv + ')'; noticeCol = JC.sageDeep }
    var curEffLv = Math.max(1, curLv)
    var nextLine = ''
    if (unlocked && curLv < maxLv) nextLine = '다음 Lv.' + (curLv + 1) + ' · ' + previewText(sk, curLv, curLv + 1)
    // 높이 계산
    var lineH = 10
    var h = padY + 11 + 12 + 4 + 1 + 5 + dLines.length * lineH + 2 + lineH + lineH + 1
    if (nextLine) h += lineH + 1
    if (notice) h += lineH + 1
    h += padY - 2
    if (h > 306) h = 306
    var tx = ax + aw + 5
    if (tx + TT_W > 604) tx = ax - TT_W - 5
    if (tx < 4) tx = 4
    var ty = ay + Math.floor((ah - h) / 2)
    if (ty + h > 311) ty = 311 - h
    if (ty < 4) ty = 4
    // 카드 (최상단 z-order)
    roundRect(g, tx + 2, ty + 2, TT_W, h, 5, (0x55000000 | 0), null)
    roundRect(g, tx, ty, TT_W, h, 5, JC.cream, JC.edge)
    boxBorder(g, tx + 1, ty + 1, TT_W - 2, h - 2, (0x886A6151 | 0))
    fillRect(g, tx + 6, ty + 1, TT_W - 12, 1, (0xCCFFF7E8 | 0))
    var cy = ty + padY
    // 제목 + 현재/미리 찍은 레벨
    drawFitLine(g, font, String(sk.name || id), tx + padX, cy, innerW - 62, JC.ink, 0.72)
    var lvTxt = '', lvCol = JC.inkFaint
    if (!unlocked) { lvTxt = 'Lv.' + sk.unlock + ' 잠김'; lvCol = JC.red }
    else if (changed) { lvTxt = 'Lv.' + baseLv + '→' + curLv + ' / ' + maxLv; lvCol = JC.good }
    else if (baseLv > 0) { lvTxt = 'Lv.' + baseLv + ' / ' + maxLv; lvCol = JC.sageDeep }
    else { lvTxt = '미투자'; lvCol = JC.inkFaint }
    drawRightStr(g, font, lvTxt, tx + TT_W - padX, cy, lvCol, false)
    cy += 11
    drawFitLine(g, font, treeLabel(sk.tree) + ' · 해금 Lv.' + sk.unlock + ' · 스킬당 최대 Lv.' + maxLv, tx + padX, cy, innerW, JC.inkFaint, 0.68)
    cy += 12
    fillRect(g, tx + padX, cy, innerW, 1, (0x556A6151 | 0))
    cy += 5
    // 설명
    var i
    for (i = 0; i < dLines.length; i++) {
      drawStr(g, font, dLines[i], tx + padX, cy, JC.inkSoft, false)
      cy += lineH
    }
    cy += 2
    // 쿨타임 · 마나 · 현재 계수/피해/지속/감소
    var manaTxt = Number(sk.manaCost) > 0 ? ('마나 ' + sk.manaCost) : '마나 없음'
    // 쿨타임은 지금 보고 있는 레벨(미리 찍은 레벨 포함)의 실제 값 — 구르기·스텝은 레벨마다 줄어든다
    var cdShowEff = atLevelOf(sk, curEffLv)
    drawStr(g, font, '쿨타임 ' + fmtEvadeCd(cdShowEff, sk) + '초 · ' + manaTxt + ' · 지정 키 발동', tx + padX, cy, JC.ink, false)
    cy += lineH + 1
    if (changed) {
      var chTxt = baseLv >= 1 ? previewText(sk, baseLv, curLv) : effectValueText(sk, curEffLv)
      drawFitLine(g, font, '미리 찍음 Lv.' + curLv + ' · ' + chTxt, tx + padX, cy, innerW, JC.good, 0.62)
    } else if (baseLv > 0) {
      drawFitLine(g, font, '현재 Lv.' + baseLv + ' · ' + effectValueText(sk, baseLv), tx + padX, cy, innerW, JC.sageDeep, 0.7)
    } else {
      drawFitLine(g, font, 'Lv.1 기준 · ' + effectValueText(sk, 1), tx + padX, cy, innerW, JC.inkSoft, 0.7)
    }
    cy += lineH + 1
    if (nextLine) {
      drawFitLine(g, font, nextLine, tx + padX, cy, innerW, JC.good, 0.68)
      cy += lineH + 1
    }
    if (notice) {
      drawFitLine(g, font, notice, tx + padX, cy, innerW, noticeCol, 0.66)
      cy += lineH + 1
    }
  }

  // ══════════════════════════════════════════════════════════════
  // 9-2. 슬롯 장착 피커 팝업 — 슬롯 카드를 클릭하면 열리는 보유 스킬 아이콘 격자
  // ══════════════════════════════════════════════════════════════
  function drawPicker(g, font, st, mx, my, pushClick) {
    var slot = pickerSlot
    var PW = 400
    var owned = ownedSkillList(st)
    var cols = 4, rowsMax = 6
    var cw = 90, chh = 25, cgx = 4, cgy = 2
    // 보유 스킬 수에 맞춰 팝업 높이를 줄인다 (최대 6행 = 24칸)
    var rowsN = Math.max(1, Math.min(rowsMax, Math.ceil(owned.length / cols)))
    var gridH = rowsN * chh + (rowsN - 1) * cgy
    var PH = 30 + gridH + 38
    var PXm = BX + Math.round((BW - PW) / 2)
    var PYm = BY + Math.round((BH - PH) / 2)
    fillRect(g, BX, BY, BW, BH, (0x99000000 | 0))
    // 바깥 클릭 → 닫기 (창 전체가 바깥 영역)
    if (pushClick) pushClick(0, 0, W, HT, 'sk:pickclose')
    roundRect(g, PXm, PYm, PW, PH, 7, JC.paper, JC.edge)
    boxBorder(g, PXm + 2, PYm + 2, PW - 4, PH - 4, JC.gold)
    if (pushClick) pushClick(PXm, PYm, PW, PH, 'sk:noop')
    drawStr(g, font, '슬롯 ' + slot + ' · 장착할 스킬 선택', PXm + 14, PYm + 10, JC.ink, false)
    drawRightStr(g, font, '보유 스킬 ' + owned.length + '개', PXm + PW - 14, PYm + 10, JC.sageDeep, false)
    fillRect(g, PXm + 12, PYm + 24, PW - 24, 1, JC.lineSoft)
    var gx0 = PXm + 14, gy0 = PYm + 30
    var curSlotSkill = slotSkill(slot)
    var pickerHoverSk = null
    var pickerHoverAnchor = null
    if (!owned.length) {
      drawCenterStr(g, font, 'SP로 스킬을 먼저 배워 주세요', PXm + PW / 2, gy0 + Math.floor(gridH / 2) - 4, JC.inkSoft, false)
    }
    var i
    for (i = 0; i < owned.length && i < cols * rowsMax; i++) {
      var sk = owned[i]
      var r = Math.floor(i / cols), c = i % cols
      var cx2 = gx0 + c * (cw + cgx)
      var cy2 = gy0 + r * (chh + cgy)
      var id = String(sk.id)
      var hov = hit(mx, my, cx2, cy2, cw, chh)
      var isCur = curSlotSkill === id
      var atSlot = 0
      try { atSlot = ST.slotOfSkill ? Number(ST.slotOfSkill(id)) || 0 : 0 } catch (eSl2) { atSlot = 0 }
      if (hov) { pickerHoverSk = sk; pickerHoverAnchor = { x: cx2, y: cy2, w: cw, h: chh } }
      roundRect(g, cx2, cy2, cw, chh, 4, isCur ? JC.sel : (hov ? JC.cardHi : JC.card), isCur ? JC.good : (hov ? JC.sage : JC.line))
      roundRect(g, cx2 + 3, cy2 + 3, 19, 19, 3, JC.paper, hov ? JC.sage : JC.sageDk)
      if (!txSkillIcon(g, sk, cx2 + 4, cy2 + 4, 17)) fillRect(g, cx2 + 7, cy2 + 7, 11, 11, JC.sage)
      var nameMax = cw - 25 - (atSlot > 0 ? 14 : 2)
      drawFitLine(g, font, String(sk.name || id), cx2 + 25, cy2 + 8, nameMax, isCur ? JC.sageDeep : JC.ink, 0.6)
      if (atSlot > 0) {
        roundRect(g, cx2 + cw - 13, cy2 + 6, 11, 13, 2, atSlot === slot ? JC.sage : JC.cardHi, atSlot === slot ? JC.sageDk : JC.line)
        drawCenterStr(g, font, String(atSlot), cx2 + cw - 8, cy2 + 8, atSlot === slot ? JC.cream : JC.inkSoft, false)
      }
      if (pushClick) pushClick(cx2, cy2, cw, chh, 'sk:pickequip:' + slot + ':' + id)
    }
    // 아래 안내 + [비우기] [닫기]
    fillRect(g, PXm + 12, PYm + PH - 32, PW - 24, 1, JC.lineSoft)
    var bW = 62, bH = 18, bY = PYm + PH - 26
    var canClear = !!curSlotSkill
    var clX = PXm + PW - 14 - bW * 2 - 8
    var ncX = PXm + PW - 14 - bW
    var clHov = canClear && hit(mx, my, clX, bY, bW, bH)
    var ncHov = hit(mx, my, ncX, bY, bW, bH)
    roundRect(g, clX, bY, bW, bH, 4, canClear ? (clHov ? JC.cardHi : JC.paper) : JC.card, canClear ? JC.line : JC.lineSoft)
    drawCenterStr(g, font, '비우기', clX + bW / 2, bY + 5, canClear ? (clHov ? JC.ink : JC.inkSoft) : JC.inkFaint, false)
    if (canClear && pushClick) pushClick(clX, bY, bW, bH, 'sk:pickclear:' + slot)
    roundRect(g, ncX, bY, bW, bH, 4, ncHov ? JC.sageHi : JC.sage, JC.sageDk)
    drawCenterStr(g, font, '닫기', ncX + bW / 2, bY + 5, JC.cream, false)
    if (pushClick) pushClick(ncX, bY, bW, bH, 'sk:pickclose')
    var hintW = clX - (PXm + 14) - 6
    if (hintW > 30) drawFitLine(g, font, '아이콘 클릭 → 이 슬롯에 장착 · ESC/바깥 클릭 닫기', PXm + 14, PYm + PH - 24, hintW, JC.inkFaint, 0.6)
    if (pickerHoverSk) drawSkillTooltip(g, font, pickerHoverSk, st, pickerHoverAnchor.x, pickerHoverAnchor.y, pickerHoverAnchor.w, pickerHoverAnchor.h)
  }

  // ══════════════════════════════════════════════════════════════
  // 9-3. 2026-12-30 Lv.1 전 직업 공통 회피 선택 — [구르기] / [스텝] (상호 배타 택1)
  //   왼쪽: 직업 띠 · 'Lv.1 회피 선택' · 카드 2장(구르기 · 스텝) · 안내 상자 / 오른쪽: SP · 단축키 슬롯 5칸(공용)
  // ══════════════════════════════════════════════════════════════
  var EV_CARD_Y = 96, EV_CARD_H = 120, EV_CARD_W = 148, EV_CARD_GAP = 6
  var EV_INFO_Y = 222, EV_INFO_H = 68

  function drawEvadeCard(g, font, mx, my, pushClick, st, sk, x, y, w, h) {
    if (!sk) {
      roundRect(g, x, y, w, h, 6, JC.card, JC.lineSoft)
      return
    }
    var id = String(sk.id)
    var level = st ? Math.max(0, Math.floor(Number(st.level) || 0)) : 0
    var unlocked = level >= (Number(sk.unlock) || 1) && treeAccessOf(sk, st)
    var baseLv = invLv(id)
    var curLv = lvOf(id)
    var changed = curLv !== baseLv
    var lockId = evadeLockedBy(sk)
    var locked = !!lockId && baseLv === 0 && !changed
    var chosen = curLv > 0
    var isRoll = (id === 'evade_roll')
    var maxLv = maxSkillLv()
    var slotted = 0
    try { slotted = ST.slotOfSkill ? Number(ST.slotOfSkill(id)) || 0 : 0 } catch (eSl) { slotted = 0 }
    var hov = hit(mx, my, x, y, w, h)
    if (hov) { hoverSkill = sk; hoverAnchor = { x: x, y: y, w: w, h: h } }
    if (locked) {
      if (pushClick) pushClick(x, y, w, h, 'sk:eva_locked:' + id)
    } else {
      if (pushClick) pushClick(x, y, w, h, 'sk:tile:' + id)
    }
    roundRect(g, x, y, w, h, 6, locked ? JC.card : (chosen ? JC.sel : (hov ? JC.cardHi : JC.card)),
      chosen ? JC.sage : (locked ? JC.lineSoft : (hov ? JC.sage : JC.line)))
    if (chosen) boxBorder(g, x + 1, y + 1, w - 2, h - 2, JC.goodHi)
    fillRect(g, x + 7, y + 1, w - 14, 1, JC.hiLine)
    // 큰 아이콘 상자
    var ib = 34, ibx = x + 8, iby = y + 8
    roundRect(g, ibx, iby, ib, ib, 5, locked ? JC.cardHi : JC.paper, chosen ? JC.sage : (locked ? JC.lineSoft : JC.sageDk))
    if (!txSkillIcon(g, sk, ibx + 3, iby + 3, ib - 6)) fillRect(g, ibx + 8, iby + 8, ib - 16, ib - 16, locked ? JC.inkFaint : JC.sage)
    if (locked) txIcon(g, 'lock', ibx + ib - 12, iby + ib - 12, 12)
    // 이름 + 한 줄 소개
    drawTextScaled(g, font, String(sk.name || ''), ibx + ib + 7, y + 8, 1.35, locked ? JC.inkFaint : JC.ink, false)
    var tag = isRoll ? '긴 거리 · 넉넉한 무적' : '짧은 거리 · 빠른 쿨타임'
    drawFitLine(g, font, tag, ibx + ib + 7, y + 26, w - ib - 22, locked ? JC.inkFaint : JC.inkSoft, 0.62)
    if (slotted > 0) {
      var sTxt = '슬롯 ' + slotted
      var sW = strW(font, sTxt) + 8
      roundRect(g, x + w - sW - 6, y + 6, sW, 12, 3, JC.sage, JC.sageDk)
      drawCenterStr(g, font, sTxt, x + w - 6 - sW / 2, y + 8, JC.cream, false)
    }
    // 수치 4줄 — 현재 레벨(미투자면 Lv.1) 실제 값 · 다음 레벨(또는 최대 레벨) 성장치
    var showLv = curLv > 0 ? curLv : 1
    var eNow = atLevelOf(sk, showLv)
    var dNow = Number(eNow.evadeDist) || Number(sk.evadeDist) || 0
    var iNow = Number(eNow.iframeTicks) || Number(sk.iframeTicks) || 1
    var cdNow = fmtEvadeCd(eNow, sk)
    var eMax = atLevelOf(sk, maxLv)
    var dMax = Number(eMax.evadeDist) || dNow
    var cdMax = fmtEvadeCd(eMax, sk)
    var tc = locked ? JC.inkFaint : JC.ink
    var sc = locked ? JC.inkFaint : JC.inkSoft
    var ly = y + 47
    drawStr(g, font, '전방 ' + fmtEvadeDist(dNow) + '칸 ' + (isRoll ? '구르기' : '스텝'), x + 9, ly, tc, false)
    drawStr(g, font, '무적 ' + fmtEvadeSec(iNow) + '초 · 쿨타임 ' + cdNow + '초', x + 9, ly + 11, sc, false)
    drawStr(g, font, '마나 ' + (Number(sk.manaCost) || 0) + ' · 스킬 최대 Lv.' + maxLv, x + 9, ly + 22, sc, false)
    var growTxt = ''
    if (curLv > 0 && curLv < maxLv) {
      var eNext = atLevelOf(sk, curLv + 1)
      growTxt = '다음 Lv.' + (curLv + 1) + ' → ' + fmtEvadeDist(eNext.evadeDist) + '칸 · 쿨 ' + fmtEvadeCd(eNext, sk) + '초'
    } else if (curLv >= maxLv) {
      growTxt = '최대 Lv.' + maxLv + ' — ' + fmtEvadeDist(dMax) + '칸 · 쿨 ' + cdMax + '초'
    } else {
      growTxt = '최대 Lv.' + maxLv + ' → ' + fmtEvadeDist(dMax) + '칸 · 쿨 ' + cdMax + '초'
    }
    drawFitLine(g, font, growTxt, x + 9, ly + 33, w - 16, locked ? JC.inkFaint : JC.sageDeep, 0.62)
    // 아래 줄 — [−] [+] · 레벨 배지 · [장착]
    var by = y + h - 17
    var bh = 12, bw = 14
    if (locked) {
      drawFitCenter(g, font, '잠김 — ' + skillName(lockId) + ' 선택 중', x + w / 2, by + 2, w - 16, JC.red, 0.7)
      return
    }
    var canMinus = unlocked && curLv > baseLv
    var canPlus = unlocked && curLv < maxLv && spAvailPreview() >= 1
    var mHov = canMinus && hit(mx, my, x + 8, by, bw, bh)
    roundRect(g, x + 8, by, bw, bh, 2, canMinus ? (mHov ? JC.paper : JC.cardHi) : JC.card, canMinus ? JC.line : JC.lineSoft)
    drawCenterStr(g, font, '−', x + 8 + bw / 2, by + 2, canMinus ? (mHov ? JC.ink : JC.inkSoft) : JC.inkFaint, false)
    if (canMinus && pushClick) pushClick(x + 8, by, bw, bh, 'sk:minus:' + id)
    var px = x + 8 + bw + 1
    var pHov = canPlus && hit(mx, my, px, by, bw, bh)
    roundRect(g, px, by, bw, bh, 2, canPlus ? (pHov ? JC.sageHi : JC.sage) : JC.card, canPlus ? JC.sageDk : JC.lineSoft)
    drawCenterStr(g, font, '+', px + bw / 2, by + 2, canPlus ? JC.cream : JC.inkFaint, false)
    if (canPlus && pushClick) pushClick(px, by, bw, bh, 'sk:plus:' + id)
    var badge = '미투자', bcol = JC.inkFaint
    if (!unlocked) { badge = 'Lv.' + sk.unlock + ' 잠김'; bcol = JC.red }
    else if (changed) { badge = 'Lv.' + baseLv + '→' + curLv; bcol = JC.good }
    else if (baseLv > 0) { badge = 'Lv.' + baseLv + '/' + maxLv; bcol = JC.sageDeep }
    drawFitCenter(g, font, badge, x + 68, by + 2, 44, bcol, 0.6)
    var eqX = x + w - 8 - 42, eqW = 42
    var eqCan = baseLv >= 1 && unlocked && slotted === 0
    var eqHov = eqCan && hit(mx, my, eqX, by, eqW, bh)
    roundRect(g, eqX, by, eqW, bh, 2, eqCan ? (eqHov ? JC.sageHi : JC.sage) : JC.cardHi, eqCan ? JC.sageDk : JC.lineSoft)
    var eqTxt = (baseLv >= 1 && slotted > 0) ? '장착됨' : '장착'
    drawCenterStr(g, font, eqTxt, eqX + eqW / 2, by + 2, eqCan ? JC.cream : JC.inkFaint, false)
    if (pushClick) pushClick(eqX, by, eqW, bh, 'sk:eva_equip:' + id)
  }

  function drawEvadeInfo(g, font, st) {
    var x = LX, y = EV_INFO_Y, w = LW, h = EV_INFO_H
    roundRect(g, x, y, w, h, 5, JC.cardHi, JC.line)
    fillRect(g, x + 5, y + 1, w - 10, 1, JC.hiLine)
    var ids = evadePairIds()
    var chosenCommitted = '', chosenPending = ''
    var i, id
    for (i = 0; i < ids.length; i++) {
      id = String(ids[i] || '')
      if (invLv(id) > 0) chosenCommitted = id
      else if (lvOf(id) > 0) chosenPending = id
    }
    var head = '', hcol = JC.ink
    if (chosenCommitted) {
      head = '선택 완료 — ' + skillName(chosenCommitted) + ' · ' + withTopicParticle(skillName(evadeCounterpartId(chosenCommitted))) + ' 잠겨 있어요'
      hcol = JC.sageDeep
    } else if (chosenPending) {
      head = '미리 선택: ' + skillName(chosenPending) + ' · [적용]을 눌러 확정하세요'
      hcol = JC.good
    } else {
      head = 'Lv.1 회피 스킬을 골라 주세요 — [구르기] 또는 [스텝]'
      hcol = JC.ink
    }
    drawFitLine(g, font, head, x + 8, y + 7, w - 16, hcol, 0.7)
    drawFitLine(g, font, '· 하나만 배울 수 있어요 · 바꾸려면 [스킬 초기화] 후 다시 선택', x + 8, y + 21, w - 16, JC.inkSoft, 0.7)
    drawFitLine(g, font, '· 카드 [장착] 또는 오른쪽 슬롯 클릭 → 스킬 선택 → [키 지정]', x + 8, y + 34, w - 16, JC.inkSoft, 0.7)
    var line4 = '· RRPG 차원에서 지정 키로 발동 · 스킬 초기화 시 슬롯·단축키도 비워져요'
    var col4 = JC.inkFaint
    if (evadeNotice && nowMs() < evadeNoticeUntil) {
      line4 = evadeNotice
      col4 = evadeNoticeOk ? JC.sageDeep : JC.red
    }
    drawFitLine(g, font, line4, x + 8, y + 47, w - 16, col4, 0.64)
  }

  function drawEvasionLeft(g, font, mx, my, pushClick, st) {
    drawJobStrip(g, font, st)
    // 머리말 — Lv.1 회피 선택
    drawTextScaled(g, font, 'Lv.1 회피 선택', LX + 2, 78, 1.15, JC.ink, false)
    var tw0 = strW(font, 'Lv.1 회피 선택') * 1.15
    drawFitLine(g, font, '모든 직업 공통 · 하나만 배울 수 있어요', Math.round(LX + 6 + tw0), 81, LW - tw0 - 10, JC.inkFaint, 0.66)
    var ids = evadePairIds()
    var i, sk, cx
    for (i = 0; i < ids.length && i < 2; i++) {
      sk = skillById(ids[i])
      cx = LX + i * (EV_CARD_W + EV_CARD_GAP)
      drawEvadeCard(g, font, mx, my, pushClick, st, sk, cx, EV_CARD_Y, EV_CARD_W, EV_CARD_H)
    }
    drawEvadeInfo(g, font, st)
  }

  function drawBody(g, font, mx, my, pushClick) {
    hoverSkill = null
    hoverAnchor = null
    var st = rpgState()
    if (!st) rpgRequestSync(false)
    drawBodyBg(g)
    var i
    if (SKILL_WINDOW_EMPTY) {
      // 2026-12-30 — 12트리 격자 표시는 비운 상태 유지(2026-12-26 "스킬 하나씩 만들어서 넣어보자").
      //   지금은 Lv.1 전 직업 공통 회피 선택(구르기 / 스텝)만 왼쪽에 보여 준다.
      drawEvasionLeft(g, font, mx, my, pushClick, st)
    } else {
      drawJobStrip(g, font, st)
      var tid = currentTreeId(st)
      if (!tid) {
        drawStr(g, font, '능력치 탭에서 직업을 먼저 선택하면 스킬 트리가 열려요', LX + 8, 120, JC.inkSoft, false)
      } else {
        drawTreeTabs(g, font, mx, my, pushClick, st)
        drawTreeGrid(g, font, mx, my, pushClick, st, tid)
      }
    }

    // 오른쪽 — SP 현황 · 스킬 단축키 슬롯 5칸
    drawSpBox(g, font, st)
    drawStr(g, font, '스킬 단축키 · 슬롯을 클릭해 장착', RX, 81, JC.sageDeep, false)
    for (i = 0; i < ST.SLOT_COUNT; i++) {
      drawSlotCard(g, font, mx, my, pushClick, st, i + 1, SLOT_Y0 + i * (SLOT_H + SLOT_GAP))
    }
    // [되돌리기] [적용]
    var pn = pendingCount()
    var rbX = RX, rbY = BTN_Y, rbW = 100, rbH = BTN_H
    var rbHov = pn > 0 && hit(mx, my, rbX, rbY, rbW, rbH)
    roundRect(g, rbX, rbY, rbW, rbH, 4, pn > 0 ? (rbHov ? JC.cardHi : JC.paper) : JC.card, pn > 0 ? JC.line : JC.lineSoft)
    drawCenterStr(g, font, '되돌리기', rbX + rbW / 2, rbY + 5, pn > 0 ? (rbHov ? JC.ink : JC.inkSoft) : JC.inkFaint, false)
    if (pn > 0 && pushClick) pushClick(rbX, rbY, rbW, rbH, 'sk:revert')
    var apX = RX + RW - 106, apW = 106
    var apCan = pn > 0 && !batchBusy
    var apHov = apCan && hit(mx, my, apX, rbY, apW, rbH)
    roundRect(g, apX, rbY, apW, rbH, 4, apCan ? (apHov ? JC.goodHi : JC.sage) : JC.card, apCan ? JC.sageDk : JC.lineSoft)
    drawCenterStr(g, font, batchBusy ? '적용 중…' : '적용', apX + apW / 2, rbY + 5, apCan ? JC.cream : JC.inkFaint, false)
    if (apCan && pushClick) pushClick(apX, rbY, apW, rbH, 'sk:apply')

    // [스킬 초기화] — 스킬 초기화권 보유 수 + 2단계 확인 모달
    var skTickets = skillTicketsNow(st)
    var srbX = RX, srbY = RESET_Y, srbW = RW, srbH = RESET_H
    var srbHov = hit(mx, my, srbX, srbY, srbW, srbH)
    roundRect(g, srbX, srbY, srbW, srbH, 4, srbHov ? JC.cardHi : (skTickets > 0 ? JC.paper : JC.card),
      srbHov ? JC.sage : (skTickets > 0 ? JC.line : JC.lineSoft))
    drawStr(g, font, '스킬 초기화', srbX + 8, srbY + 4, skTickets > 0 ? JC.ink : JC.inkFaint, false)
    drawRightStr(g, font, '스킬 초기화권 ' + skTickets + '장', srbX + srbW - 8, srbY + 4, skTickets > 0 ? JC.sageDeep : JC.inkFaint, false)
    if (pushClick) pushClick(srbX, srbY, srbW, srbH, 'sk:resetopen')

    // 아래 안내 2줄 — 결과/적용 안내가 있으면 잠깐 그 문구를 보여 준다
    var note1 = '· RRPG 전용 — 생활 월드·화면 열림 시 무동작'
    var note2 = '· 스킬 초기화권으로 투자 SP 전액 환급 · 단축키 비움'
    var note1Col = JC.inkSoft
    var note2Col = JC.inkSoft
    if (batchNotice && nowMs() < batchNoticeUntil) {
      note2 = fit(font, batchNotice, RW)
      note2Col = batchNoticeOk ? JC.good : JC.red
    } else if (resetNotice && nowMs() < resetNoticeUntil) {
      note2 = fit(font, resetNotice, RW)
      note2Col = resetNoticeOk ? JC.good : JC.red
    }
    drawFitLine(g, font, note1, RX, 273, RW, note1Col, 0.72)
    drawFitLine(g, font, note2, RX, 283, RW, note2Col, 0.72)
  }

  // ── [적용] 2단계 확인 모달 — 여기서 [적용 확인] 을 눌러야 skilltab:batch 로 전송한다 ──
  function drawConfirmModal(g, font, st, mx, my, pushClick) {
    var changes = []
    var k
    for (k in pending) {
      var to = Math.max(0, Math.floor(Number(pending[k]) || 0))
      var from = invLv(k)
      if (to === from) continue
      var sk = skillById(k)
      changes.push({ id: k, name: sk ? String(sk.name) : k, from: from, to: to })
    }
    var BWm = 318, BHm = 168
    var BXm = Math.round((48 + 608) / 2 - BWm / 2)
    var BYm = Math.round(46 + (246 - BHm) / 2)
    fillRect(g, 48, 38, 560, 277, (0x99000000 | 0))
    roundRect(g, BXm, BYm, BWm, BHm, 7, JC.paper, JC.edge)
    boxBorder(g, BXm + 2, BYm + 2, BWm - 4, BHm - 4, JC.gold)
    drawStr(g, font, '스킬 포인트 적용', BXm + 16, BYm + 11, JC.ink, false)
    drawRightStr(g, font, '가용 SP ' + spAvailPreview(st) + ' / ' + spTotalNow(st), BXm + BWm - 14, BYm + 11, JC.sageDeep, false)
    fillRect(g, BXm + 12, BYm + 26, BWm - 24, 1, JC.lineSoft)
    drawStr(g, font, '아래 변경을 스킬 포인트(SP)에 한 번에 적용합니다.', BXm + 16, BYm + 32, JC.inkSoft, false)
    var i, ly
    for (i = 0; i < changes.length && i < 6; i++) {
      var c = changes[i]
      ly = BYm + 47 + i * 12
      var arrow = (c.from > 0 ? ('Lv.' + c.from) : '미투자') + ' → Lv.' + c.to
      drawFitLine(g, font, String(c.name) + '  ' + arrow, BXm + 18, ly, BWm - 110, JC.good, 0.75)
      drawRightStr(g, font, (c.to > c.from ? '+' : '') + (c.to - c.from) + ' SP', BXm + BWm - 16, ly, JC.inkSoft, false)
    }
    if (changes.length > 6) drawStr(g, font, '… 외 ' + (changes.length - 6) + '개', BXm + 18, BYm + 47 + 6 * 12, JC.inkFaint, false)
    var sumLine = '총 투자 ' + spInvestedNow() + ' → ' + spInvestedPreview() + ' SP · 가용 SP ' + spAvailNow(st) + ' → ' + spAvailPreview(st)
    drawFitLine(g, font, sumLine, BXm + 16, BYm + BHm - 58, BWm - 32, JC.ink, 0.78)
    drawFitLine(g, font, '[적용 확인]을 누르면 확정됩니다 · 되돌리기는 [되돌리기]', BXm + 16, BYm + BHm - 45, BWm - 32, JC.gold, 0.72)
    fillRect(g, BXm + 12, BYm + BHm - 36, BWm - 24, 1, JC.lineSoft)
    var btnW = 74, btnH = 20, btnY = BYm + BHm - 29
    var cX = BXm + BWm - 16 - btnW * 2 - 8
    var oX = BXm + BWm - 16 - btnW
    var cHov = hit(mx, my, cX, btnY, btnW, btnH)
    var oHov = hit(mx, my, oX, btnY, btnW, btnH)
    roundRect(g, cX, btnY, btnW, btnH, 4, cHov ? JC.cardHi : JC.paper, JC.line)
    drawCenterStr(g, font, '취소', cX + btnW / 2, btnY + 6, JC.ink, false)
    roundRect(g, oX, btnY, btnW, btnH, 4, oHov ? JC.goodHi : JC.sage, JC.sageDk)
    drawCenterStr(g, font, '적용 확인', oX + btnW / 2, btnY + 6, JC.cream, false)
    if (pushClick) pushClick(cX, btnY, btnW, btnH, 'sk:confirmcancel')
    if (pushClick) pushClick(oX, btnY, btnW, btnH, 'sk:confirmok')
  }

  // ── 스킬 초기화 확인 모달 — 2단계 확인 뒤에만 서버(skilltab:reset)로 요청한다 ──
  function drawSkillResetModal(g, font, st, mx, my, pushClick) {
    var skTickets = skillTicketsNow(st)
    var investedNow = spInvestedNow()
    if (st && Number(st.spInvested) > investedNow) investedNow = Math.floor(Number(st.spInvested) || 0)
    var bound = countEquippedSlots()
    var need = investedNow > 0 || pendingCount() > 0 || bound > 0
    var can = need && skTickets >= 1 && !resetBusy
    var BWm = 304, BHm = 138
    var BXm = Math.round((48 + 608) / 2 - BWm / 2)
    var BYm = Math.round(46 + (246 - BHm) / 2)
    fillRect(g, 48, 38, 560, 277, (0x99000000 | 0))
    roundRect(g, BXm, BYm, BWm, BHm, 7, JC.paper, JC.edge)
    boxBorder(g, BXm + 2, BYm + 2, BWm - 4, BHm - 4, JC.gold)
    drawStr(g, font, '스킬 초기화', BXm + 16, BYm + 11, JC.ink, false)
    drawRightStr(g, font, '스킬 초기화권 ' + skTickets + '장', BXm + BWm - 14, BYm + 11, skTickets > 0 ? JC.sageDeep : JC.red, false)
    fillRect(g, BXm + 12, BYm + 26, BWm - 24, 1, JC.lineSoft)
    drawStr(g, font, '투자한 스킬과 스킬 포인트(SP)를 전액 환급합니다.', BXm + 16, BYm + 33, JC.inkSoft, false)
    drawStr(g, font, '장착한 스킬 단축키 슬롯 5칸도 함께 비워집니다.', BXm + 16, BYm + 46, JC.inkSoft, false)
    drawStr(g, font, '투자 SP ' + investedNow + ' · 장착 슬롯 ' + bound + '칸', BXm + 16, BYm + 62, JC.inkFaint, false)
    if (resetBusy) {
      drawStr(g, font, '스킬 초기화권을 확인하는 중…', BXm + 16, BYm + 77, JC.inkSoft, false)
    } else if (skTickets < 1) {
      drawStr(g, font, '스킬 초기화권이 없어요 (보유 0장)', BXm + 16, BYm + 77, JC.red, false)
    } else if (!need) {
      drawStr(g, font, fit(font, '초기화할 스킬이 없어요 (스킬 초기화권은 소모되지 않아요)', BWm - 32), BXm + 16, BYm + 77, JC.red, false)
    } else {
      drawStr(g, font, fit(font, '스킬 초기화권 1장이 소모됩니다 · 되돌릴 수 없어요', BWm - 32), BXm + 16, BYm + 77, JC.gold, false)
    }
    fillRect(g, BXm + 12, BYm + BHm - 38, BWm - 24, 1, JC.lineSoft)
    var btnW = 70, btnH = 20, btnY = BYm + BHm - 30
    var cX = BXm + BWm - 16 - btnW * 2 - 8
    var oX = BXm + BWm - 16 - btnW
    var cHov = hit(mx, my, cX, btnY, btnW, btnH)
    var oHov = can && hit(mx, my, oX, btnY, btnW, btnH)
    roundRect(g, cX, btnY, btnW, btnH, 4, cHov ? JC.cardHi : JC.paper, JC.line)
    drawCenterStr(g, font, '취소', cX + btnW / 2, btnY + 5, JC.ink, false)
    roundRect(g, oX, btnY, btnW, btnH, 4, can ? (oHov ? JC.sageHi : JC.sage) : JC.card, can ? JC.sageDk : JC.lineSoft)
    drawCenterStr(g, font, '초기화', oX + btnW / 2, btnY + 5, can ? JC.cream : JC.inkFaint, false)
    if (pushClick) pushClick(cX, btnY, btnW, btnH, 'sk:resetcancel')
    if (pushClick && can) pushClick(oX, btnY, btnW, btnH, 'sk:resetconfirm')
  }

  // ══════════════════════════════════════════════════════════════
  // 10. 화면 열기 · 닫기 · 입력
  // ══════════════════════════════════════════════════════════════
  var currentScreen = null
  var cachedScreen = null

  function closeScreenNow() {
    try { mc.setScreen(null) } catch (e) {}
    if (currentScreen) currentScreen = null
    captureSlot = 0
  }
  function openOtherTab(id) {
    var t = String(id || '')
    if (!t || t === 'skill') return true
    playSfxSet('tab')
    try {
      if (MC && MC.cli && typeof MC.cli.openTab === 'function') {
        if (MC.cli.openTab(t)) return true
      }
    } catch (e1) {}
    return false
  }

  // 2026-12-30 회피 카드 [장착] — 첫 빈 슬롯에 바로 장착 (이미 장착·미투자·빈 슬롯 없음은 안내)
  function handleEvadeEquip(id) {
    var sk = skillById(id)
    if (!sk) return false
    if (!isOwned(id)) {
      evadeNotice = (lvOf(id) > 0) ? '미리 선택한 스킬이에요 — [적용]을 눌러 배운 뒤 장착할 수 있어요' : '먼저 [적용]으로 스킬을 배운 뒤 장착할 수 있어요'
      evadeNoticeOk = false
      evadeNoticeUntil = nowMs() + 3000
      playSfxSet('toggleOff')
      return false
    }
    var cur = 0
    try { cur = ST.slotOfSkill ? Number(ST.slotOfSkill(id)) || 0 : 0 } catch (eSl0) { cur = 0 }
    if (cur > 0) {
      evadeNotice = '이미 슬롯 ' + cur + '에 장착돼 있어요 — 슬롯의 [키 지정]으로 단축키를 정하세요'
      evadeNoticeOk = true
      evadeNoticeUntil = nowMs() + 3000
      playSfxSet('click')
      return true
    }
    var emptySlotN = 0
    for (var k = 0; k < slots.length; k++) {
      if (!slots[k].skill) { emptySlotN = Number(slots[k].slot) || 0; break }
    }
    if (!emptySlotN) {
      evadeNotice = '빈 슬롯이 없어요 — 오른쪽 슬롯 [비우기] 후 다시 장착해 주세요'
      evadeNoticeOk = false
      evadeNoticeUntil = nowMs() + 3000
      playSfxSet('toggleOff')
      return false
    }
    var ok = equipSkill(emptySlotN, id)
    evadeNotice = ok ? ('슬롯 ' + emptySlotN + '에 장착했어요 — 슬롯의 [키 지정]으로 단축키를 정하세요') : '장착하지 못했어요'
    evadeNoticeOk = !!ok
    evadeNoticeUntil = nowMs() + 3200
    playSfxSet(ok ? 'click' : 'toggleOff')
    return ok
  }

  function onSlotClick(action) {
    // sk:tile:<id> · sk:plus:<id> · sk:minus:<id> · sk:pick:<slot> · sk:pickequip:<slot>:<id> · sk:pickclear:<slot> · sk:pickclose
    // sk:eva_locked:<id> · sk:eva_equip:<id> (2026-12-30 Lv.1 회피 선택 화면)
    // sk:equip:<slot>:<id> · sk:unequip:<slot> · sk:key:<slot> · sk:keyclear:<slot>
    // sk:revert · sk:apply · sk:confirmok · sk:confirmcancel · sk:resetopen · sk:resetcancel · sk:resetconfirm · sk:noop
    var act = String(action || '')
    if (act.indexOf('sk:tile:') === 0) {
      var skT = skillById(act.substring(8))
      if (addPoint(skT)) playSfxSet('click'); else playSfxSet('toggleOff')
      return true
    }
    if (act.indexOf('sk:plus:') === 0) {
      var skPlus = skillById(act.substring(8))
      if (addPoint(skPlus)) {
        playSfxSet('click')
      } else {
        // 다른 회피를 고른 상태에서 반대 카드 [+] → 잠김 안내
        var pl0 = (skPlus && skPlus.id) ? evadeLockedBy(skPlus) : ''
        if (pl0) {
          evadeNotice = withObjectParticle(skillName(pl0)) + ' 배우는 중이라 ' + withTopicParticle(skillName(skPlus.id)) + ' 잠겨 있어요 — 바꾸려면 [스킬 초기화]'
          evadeNoticeOk = false
          evadeNoticeUntil = nowMs() + 3200
        }
        playSfxSet('toggleOff')
      }
      return true
    }
    if (act.indexOf('sk:eva_locked:') === 0) {
      var idL = act.substring(14)
      var cpL = evadeCounterpartId(idL)
      evadeNotice = withObjectParticle(skillName(cpL)) + ' 배우는 중이라 ' + withTopicParticle(skillName(idL)) + ' 잠겨 있어요 — 바꾸려면 [스킬 초기화]'
      evadeNoticeOk = false
      evadeNoticeUntil = nowMs() + 3200
      playSfxSet('toggleOff')
      return true
    }
    if (act.indexOf('sk:eva_equip:') === 0) {
      cancelCapture()
      handleEvadeEquip(act.substring(13))
      return true
    }
    if (act.indexOf('sk:minus:') === 0) {
      if (removePoint(skillById(act.substring(9)))) playSfxSet('toggleOff')
      return true
    }
    if (act.indexOf('sk:pickequip:') === 0) {
      var restP = act.substring(13)
      var cp = restP.indexOf(':')
      if (cp <= 0) return false
      var slP = Math.floor(Number(restP.substring(0, cp)) || 0)
      var idP = restP.substring(cp + 1)
      cancelCapture()
      if (slotIndex(slP) < 0) return false
      // 지금 이 슬롯에 이미 그 스킬이면 그대로 닫기만 한다 (빼기는 [비우기] 로)
      if (slotSkill(slP) === idP) { pickerSlot = 0; playSfxSet('click'); return true }
      var okPe = equipSkill(slP, idP)
      if (okPe) pickerSlot = 0
      playSfxSet(okPe ? 'click' : 'toggleOff')
      return true
    }
    if (act.indexOf('sk:pickclear:') === 0) {
      cancelCapture()
      var slC = Math.floor(Number(act.substring(13)) || 0)
      if (slotIndex(slC) >= 0) { unequipSlot(slC); pickerSlot = 0 }
      playSfxSet('click')
      return true
    }
    if (act.indexOf('sk:pick:') === 0) {
      var slO = Math.floor(Number(act.substring(8)) || 0)
      if (slotIndex(slO) < 0) return false
      cancelCapture()
      pickerSlot = slO
      playSfxSet('click')
      return true
    }
    if (act === 'sk:pickclose') {
      pickerSlot = 0
      playSfxSet('tab')
      return true
    }
    if (act === 'sk:noop') return true
    if (act === 'sk:revert') {
      revertPending()
      playSfxSet('tab')
      return true
    }
    if (act === 'sk:apply') {
      if (openConfirm()) playSfxSet('click')
      return true
    }
    if (act === 'sk:confirmcancel') {
      confirmModalOpen = false
      playSfxSet('tab')
      return true
    }
    if (act === 'sk:confirmok') {
      confirmApply()
      playSfxSet('click')
      return true
    }
    if (act === 'sk:resetopen') {
      cancelCapture()
      resetModalOpen = true
      resetNotice = ''
      playSfxSet('click')
      return true
    }
    if (act === 'sk:resetcancel') {
      resetModalOpen = false
      playSfxSet('tab')
      return true
    }
    if (act === 'sk:resetconfirm') {
      var stR = rpgState()
      var tkR = skillTicketsNow(stR)
      var spR = Math.max(spInvestedNow(), stR ? Math.max(0, Math.floor(Number(stR.spInvested) || 0)) : 0)
      var boundR = countEquippedSlots()
      if (resetBusy || tkR < 1 || (spR < 1 && pendingCount() < 1 && boundR < 1)) { playSfxSet('toggleOff'); return true }
      resetModalOpen = false
      resetBusy = true
      playSfxSet('click')
      try {
        if (mc && mc.player && typeof mc.player.sendData === 'function') {
          mc.player.sendData(ST.CH.RESET, { act: 'request', bound: Number(boundR) || 0 })
        }
      } catch (eRst) { resetBusy = false; logOnce('reset_send', eRst) }
      return true
    }
    if (act.indexOf('sk:equip:') === 0) {
      var rest = act.substring(9)
      var c = rest.indexOf(':')
      if (c <= 0) return false
      var sl = Math.floor(Number(rest.substring(0, c)) || 0)
      var skId = rest.substring(c + 1)
      cancelCapture()
      var okEq = equipSkill(sl, skId)
      playSfxSet(okEq ? 'click' : 'toggleOff')
      return true
    }
    if (act.indexOf('sk:unequip:') === 0) {
      cancelCapture()
      unequipSlot(act.substring(11))
      playSfxSet('click')
      return true
    }
    if (act.indexOf('sk:keyclear:') === 0) {
      cancelCapture()
      clearKey(act.substring(12))
      playSfxSet('tab')
      return true
    }
    if (act.indexOf('sk:key:') === 0) {
      startCapture(Math.floor(Number(act.substring(7)) || 0))
      playSfxSet('click')
      return true
    }
    return false
  }

  function makeScreen() {
    return new JavaAdapter(McScreen, {
      init() { this.super$init() },

      renderBackground(g, mx, my, partialTick) {},

      render(g, mx, my, partialTick) {
        this.super$renderBackground(g, mx, my, partialTick)
        var font = this.font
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
          var modalOpen = confirmModalOpen || resetModalOpen || pickerSlot > 0
          var basePush = modalOpen ? function () {} : pushClick
          drawDock(g, font, 'skill', vmx, vmy, basePush)
          drawHeader(g, font, vmx, vmy, basePush)
          drawBody(g, font, vmx, vmy, basePush)
          if (pickerSlot > 0) drawPicker(g, font, rpgState(), vmx, vmy, pushClick)
          else if (confirmModalOpen) drawConfirmModal(g, font, rpgState(), vmx, vmy, pushClick)
          else if (resetModalOpen) drawSkillResetModal(g, font, rpgState(), vmx, vmy, pushClick)
          else if (hoverSkill && hoverAnchor) drawSkillTooltip(g, font, hoverSkill, rpgState(), hoverAnchor.x, hoverAnchor.y, hoverAnchor.w, hoverAnchor.h)
        } catch (eDraw) {
          console.error(logTag + '그리기 오류: ' + eDraw)
        }

        try { g.pose().popPose() } catch (ePop) {}
        this.clicks = clicks
      },

      mouseClicked(mx, my, button) {
        // 키 지정 중 — 우클릭=해제, 그 밖의 마우스 버튼=그 버튼을 단축키로 저장
        if (captureSlot > 0) {
          var cs = captureSlot
          captureSlot = 0
          if (button === 1) {
            clearKey(cs)
            playSfxSet('tab')
            return true
          }
          if (bindKey(cs, 'mouse', button)) playSfxSet('click')
          return true
        }
        try { if (this.super$mouseClicked(mx, my, button)) return true } catch (eS) {}
        if (button !== 0) return false
        var L = layout(this.width, this.height)
        var vx = (mx - L.ox) / L.k
        var vy = (my - L.oy) / L.k
        var cl = this.clicks || []
        for (var i = cl.length - 1; i >= 0; i--) {
          var a = cl[i]
          if (!a) continue
          if (!hit(vx, vy, a.x, a.y, a.w, a.h)) continue
          var act = String(a.action || '')
          if (act === 'close') { playSfxSet('click'); closeScreenNow(); return true }
          if (act.indexOf('tab:') === 0) {
            var tid = act.substring(4)
            if (tid !== 'skill') {
              if (MC && typeof MC.markTabSwitch === 'function') { try { MC.markTabSwitch() } catch (eM) {} }
              openOtherTab(tid)
            }
            return true
          }
          if (act.indexOf('tree:') === 0) {
            viewTree = act.substring(5)
            cancelCapture()
            playSfxSet('tab')
            return true
          }
          if (act.indexOf('sk:') === 0) { onSlotClick(act); return true }
          return true
        }
        return false
      },

      keyPressed(keyCode, scanCode, modifiers) {
        // 장착 피커 팝업 — ESC=닫기 (다른 입력은 팝업이 삼킨다)
        if (pickerSlot > 0) {
          if (keyCode === 256) { pickerSlot = 0; playSfxSet('tab') }
          return true
        }
        // 확인 모달 — ESC=닫기
        if (confirmModalOpen) {
          if (keyCode === 256) { confirmModalOpen = false; playSfxSet('tab') }
          return true
        }
        if (resetModalOpen) {
          if (keyCode === 256) { resetModalOpen = false; playSfxSet('tab') }
          return true
        }
        // 키 지정 중 — ESC=취소, 그 밖의 키=그 키를 단축키로 저장 (1·2 는 포션 전용이라 거절)
        if (captureSlot > 0) {
          var cs = captureSlot
          if (keyCode === 256) {
            captureSlot = 0
            captureWarnSlot = 0
            playSfxSet('tab')
            return true
          }
          if (ST.isReservedKey && ST.isReservedKey('keyboard', keyCode)) {
            captureWarnSlot = cs
            captureWarnUntil = nowMs() + 1600
            playSfxSet('toggleOff')
            return true
          }
          captureSlot = 0
          captureWarnSlot = 0
          if (bindKey(cs, 'keyboard', keyCode)) playSfxSet('click')
          return true
        }
        if (keyCode === 256) {
          playSfxSet('click')
          closeScreenNow()
          return true
        }
        try { return this.super$keyPressed(keyCode, scanCode, modifiers) } catch (eK) { return false }
      },

      removed() {
        if (currentScreen === this) currentScreen = null
        captureSlot = 0
        captureWarnSlot = 0
        confirmModalOpen = false
        resetModalOpen = false
        pickerSlot = 0
      },

      isPauseScreen() { return false }
    }, Text.of('스킬'))
  }

  function openScreen() {
    if (currentScreen && mc && mc.screen === currentScreen) return true
    var fromTab = false
    try { if (MC && typeof MC.takeTabSwitch === 'function') fromTab = MC.takeTabSwitch() } catch (eTS) {}
    captureSlot = 0
    captureWarnSlot = 0
    confirmModalOpen = false
    resetModalOpen = false
    resetBusy = false
    batchBusy = false
    resetNotice = ''
    batchNotice = ''
    evadeNotice = ''
    evadeNoticeUntil = 0
    viewTree = ''        // 열 때는 항상 1차 스킬 트리부터
    pickerSlot = 0
    hoverSkill = null
    hoverAnchor = null
    if (!cachedScreen) cachedScreen = makeScreen()
    var scr = cachedScreen
    currentScreen = scr
    try {
      mc.setScreen(scr)
      if (!fromTab) playSfxSet('open')
    } catch (eSet) {
      console.error(logTag + '화면 전환 실패: ' + eSet)
      currentScreen = null
    }
    requestState()
    return true
  }

  // ══════════════════════════════════════════════════════════════
  // 11. 지정 단축키로 스킬 즉시 발동 (게임 중 · 화면 없을 때만)
  //     + 2026-12-31 왼쪽 Alt = 구르기/스텝 회피 전용 키 (EF 자체 Alt 회피 해제 뒤 연결)
  // ══════════════════════════════════════════════════════════════
  var keyDebounce = {}
  var pollPrev = {}
  var lastCast = { slot: 0, skill: '', key: '', at: 0 }
  var pollWarned = false
  var ALT_EVADE_KEY = 342            // GLFW_KEY_LEFT_ALT
  var ALT_EVADE_LABEL = 'L-Alt'
  var altCastAt = 0                  // 왼쪽 Alt 회피 발동 150ms 디바운스
  var altPrevDown = false            // tick 폴링 왼쪽 Alt 눌림 전이(엣지)
  var altPending = false             // 누름 엣지 접수 → 같은/다음 틱에 1회 발동 (다른 키·마우스·포커스 이탈 조합이면 취소)
  var altPendingAt = 0

  function clientDimId() {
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
  // K 키 자체 스킬창 — 모험 차원(rrpg · rrpg_boss)에서만 연다. 생활 월드에서는 열지 않는다 (2026-12-26)
  function isAdventureDim() {
    var dim = clientDimId()
    return dim === DIM || dim === 'kubejs:rrpg_boss'
  }
  function tryOpenSkillWindowByKey() {
    if (!mc || !mc.player) return false
    var scr = null
    try { scr = mc.screen } catch (eScr) { scr = null }
    if (scr !== null && scr !== undefined) return false   // GUI · 채팅창 열림 → 열지 않음
    if (!isAdventureDim()) return false                  // 생활 월드 → 열지 않음
    openScreen()
    return true
  }
  function gameplaySlots() { return slots }
  function findSlotByKey(kind, code, list) {
    var kt = String(kind || '')
    var cd = Math.floor(Number(code) || 0)
    if (!kt) return null
    var arr = list || gameplaySlots()
    for (var i = 0; i < arr.length; i++) {
      var s = arr[i]
      if (!s.skill) continue
      if (String(s.keyType || '') !== kt) continue
      if ((Number(s.keyCode) || 0) !== cd) continue
      return s
    }
    return null
  }
  function canCastByKeyNow() {
    if (!mc || !mc.player) return false
    var scr = null
    try { scr = mc.screen } catch (e0) { scr = null }
    if (scr !== null && scr !== undefined) return false   // GUI · 채팅창 열림 → 발동 안 함
    var dim = clientDimId()
    if (!dim || dim.indexOf(DIM) < 0) return false        // RRPG 차원에서만
    // 2026-12-25 ` 키 = 바닐라 핫바 모드 ON 이면 스킬 발동 잠금 (포션 [1]/[2] 만 작동)
    try {
      var RL = gObj('RpgLevel')
      if (RL && RL.cli && typeof RL.cli.vanillaHotbarMode === 'function' && RL.cli.vanillaHotbarMode()) return false
    } catch (eHot) {}
    return true
  }
  // 2026-12-31 회피 스킬 입력 방향 — 스킬 키를 누른 순간 눌려 있는 WASD (W=87 A=65 S=83 D=68). 없으면 '' (바라보는 방향)
  function evadeDirFromKeys() {
    try {
      if (glfwKeyDown(87)) return 'forward'
      if (glfwKeyDown(83)) return 'backward'
      if (glfwKeyDown(65)) return 'left'
      if (glfwKeyDown(68)) return 'right'
    } catch (eDir0) {}
    return ''
  }
  // ── 2026-12-31 왼쪽 Alt → 구르기/스텝 스킬 ──────────────────────────
  //   형락님 "EF 자체 Alt 회피는 끄고, 왼쪽 Alt를 우리 구르기/스텝 스킬 발동 키로 연결"
  //   · 모험 월드(kubejs:rrpg · kubejs:rrpg_boss) + GUI/채팅 닫힘 + 생존(비관전) 일 때만.
  //   · 지금 투자(Lv.1 이상)한 회피 스킬(evade_roll 또는 evade_step)을 기존 skilltab:cast + WASD 방향(dir)으로 보낸다.
  //   · 생활 월드 · 화면 열림 · 미습득(Lv.0) 은 조용히 스킵(패킷 0회). 기존 스킬 슬롯 키 경로는 그대로.
  function altEvadePlayerOk() {
    var p = mc ? mc.player : null
    if (!p) return false
    try { if (typeof p.isAlive === 'function' && !p.isAlive()) return false } catch (e0) {}
    try { if (typeof p.isDeadOrDying === 'function' && p.isDeadOrDying()) return false } catch (e1) {}
    try { if (typeof p.isSpectator === 'function' && p.isSpectator()) return false } catch (e2) {}
    return true
  }
  // 확정 투자(invested) 기준 — 아직 서버에 적용하지 않은 미리 찍기(pending)는 보지 않는다
  function investedEvadeIdNow() {
    if (invLv('evade_roll') >= 1) return 'evade_roll'
    if (invLv('evade_step') >= 1) return 'evade_step'
    return ''
  }
  function equippedSlotOfSkill(id) {
    var list = gameplaySlots()
    for (var i = 0; i < list.length; i++) {
      if (list[i] && String(list[i].skill || '') === String(id || '')) return Number(list[i].slot) || 0
    }
    return 0
  }
  function altWindowActive() {
    try { if (mc && typeof mc.isWindowActive === 'function') return !!mc.isWindowActive() } catch (e0) {}
    return true
  }
  function canCastAltEvadeNow() {
    if (!canCastByKeyNow()) return false      // 화면 열림 · RRPG 밖 · 바닐라 핫바 모드 잠금
    if (!isAdventureDim()) return false       // kubejs:rrpg · kubejs:rrpg_boss 정확히만
    if (!altWindowActive()) return false      // Alt+Tab 등으로 창 포커스를 잃으면 발동 안 함
    return altEvadePlayerOk()
  }
  function cancelAltPending() {
    altPending = false
    altPendingAt = 0
  }
  // 누른 순간 접수만 해 두고, 실제 전송은 같은/다음 틱의 flushAltEvade 가 한다.
  //   Alt+Tab·Alt+다른 모드 키·Alt+마우스 조합이면 그 사이 다른 입력이 들어와 취소된다.
  function requestEvadeByAlt() {
    try {
      if (!canCastAltEvadeNow()) return false
      if (!investedEvadeIdNow()) return false  // 아직 구르기·스텝을 안 배웠으면 무해하게 스킵
      var now = nowMs()
      if (altCastAt > 0 && now - altCastAt < 150) return false
      if (!altPending) altPendingAt = now
      altPending = true
      altPrevDown = true
      return true
    } catch (eReq) { logOnce('alt_req', eReq); return false }
  }
  function flushAltEvade() {
    if (!altPending) return false
    var now = nowMs()
    if (altPendingAt > 0 && now - altPendingAt > 250) { cancelAltPending(); return false }
    altPending = false
    altPendingAt = 0
    return tryCastEvadeByAlt()
  }
  function tryCastEvadeByAlt() {
    try {
      if (!canCastAltEvadeNow()) return false
      var id = investedEvadeIdNow()
      if (!id) return false                   // 아직 구르기·스텝을 안 배웠으면 무해하게 스킵
      var now = nowMs()
      if (altCastAt > 0 && now - altCastAt < 150) return false
      altCastAt = now
      var slotNo = equippedSlotOfSkill(id)
      altPrevDown = true                // 같은 누름을 tick 폴백이 뒤늦게 또 발동하지 않게 소비 표시
      lastCast = { slot: slotNo, skill: id, key: ALT_EVADE_LABEL, at: now }
      try {
        mc.player.sendData(ST.CH.CAST, { skill: id, slot: slotNo, key: ALT_EVADE_LABEL, dir: String(evadeDirFromKeys()) })
      } catch (eSend) { logOnce('alt_send', eSend); return false }
      return true
    } catch (e) { logOnce('alt_cast', e); return false }
  }
  function tryCastFromKey(kind, code) {
    try {
      // 키보드 1·2 는 RRPG 전용 포션 퀵슬롯 키 — 스킬 단축키로 발동하지 않는다
      // K(75)는 자체 스킬창 전용 — 예전에 K 로 지정해 둔 슬롯이 있어도 발동하지 않는다 (2026-12-26)
      // 왼쪽 Alt(342)는 회피 전용 키 — 슬롯에 남아 있어도 일반 스킬 키로 발동하지 않는다 (2026-12-31)
      if (String(kind) === 'keyboard' && (Math.floor(Number(code) || 0) === 49 || Math.floor(Number(code) || 0) === 50 || Math.floor(Number(code) || 0) === 75 || Math.floor(Number(code) || 0) === ALT_EVADE_KEY)) return false
      if (!canCastByKeyNow()) return false
      var list = gameplaySlots()
      var s = findSlotByKey(kind, code, list)
      if (!s) return false
      var now = nowMs()
      var dkey = 'slot:' + Number(s.slot)
      var db = keyDebounce[dkey] || 0
      if (now - db < 150) return false
      keyDebounce[dkey] = now
      lastCast = { slot: Number(s.slot), skill: String(s.skill), key: String(s.keyLabel || ''), at: now }
      try { mc.player.sendData(ST.CH.CAST, { skill: String(s.skill), slot: Number(s.slot), key: String(s.keyLabel || ''), dir: String(evadeDirFromKeys()) }) } catch (eSend) { logOnce('send', eSend); return false }
      return true
    } catch (e) { logOnce('cast', e); return false }
  }

  function glfwKeyDown(code) {
    if (!McInputConstants) return false
    try {
      var win = null
      try { win = mc.getWindow().getWindow() } catch (eW) { win = null }
      if (!win) return false
      return !!McInputConstants.isKeyDown(win, Math.floor(Number(code) || 0))
    } catch (e) { return false }
  }
  function glfwMouseDown(code) {
    if (!GlfwCls) return false
    try {
      var win = null
      try { win = mc.getWindow().getWindow() } catch (eW) { win = null }
      if (!win) return false
      if (typeof GlfwCls.glfwGetMouseButton !== 'function') return false
      return Number(GlfwCls.glfwGetMouseButton(win, Math.floor(Number(code) || 0))) === 1
    } catch (e) { return false }
  }
  function pollTick() {
    if (!mc || !mc.player) { altPrevDown = false; return }
    var rrpg = false
    try {
      var d = clientDimId()
      rrpg = !!d && d.indexOf(DIM) >= 0
    } catch (eDim) { rrpg = false }
    var blocked = false
    try { blocked = mc.screen !== null && mc.screen !== undefined } catch (eScr) { blocked = true }
    var list = gameplaySlots()
    for (var i = 0; i < list.length; i++) {
      var s = list[i]
      var pkey = 'slot:' + s.slot
      if (!s.skill || !s.keyType) { pollPrev[pkey] = false; continue }
      var down = false
      if (s.keyType === 'keyboard') down = glfwKeyDown(s.keyCode)
      else if (s.keyType === 'mouse') down = glfwMouseDown(s.keyCode)
      var prev = !!pollPrev[pkey]
      // RRPG 차원 + 화면 닫힘일 때만 발동 — 생활 월드에서는 상태만 갱신하고 전송하지 않는다
      if (down && !prev && rrpg && !blocked) tryCastFromKey(s.keyType, s.keyCode)
      pollPrev[pkey] = down
    }
    // 왼쪽 Alt 엣지 폴백 — InputEvent 가 안 올 때도 눌림 전이에서 1회만(꾹 눌러도 유지 중엔 미발동)
    var altDown = glfwKeyDown(ALT_EVADE_KEY)
    var altWas = altPrevDown
    altPrevDown = altDown
    if (altDown && !altWas && rrpg && !blocked) requestEvadeByAlt()
  }

  // rpg:state 변화 감시 — 직업 · 전직 · 레벨 · 티켓이 바뀌면 스킬 상태를 다시 받고 슬롯을 정리한다
  var lastWatch = ''
  var watchTick = 0
  function watchState() {
    watchTick++
    if (watchTick % 10 !== 0) return
    var st = rpgState()
    if (!st) return
    var sig = String(st.job || '') + '|' + String(st.adv || '') + '|' + (Math.floor(Number(st.level) || 1)) + '|' + (Math.floor(Number(st.skillTickets) || 0))
    if (sig === lastWatch) return
    var first = (lastWatch === '')
    lastWatch = sig
    if (first) return
    viewTree = ''
    pickerSlot = 0
    requestState()
  }

  function cancelInputEvent(event) {
    try { if (event && typeof event.setCanceled === 'function') { event.setCanceled(true); return true } } catch (e0) {}
    return false
  }
  try {
    NativeEvents.onEvent('net.neoforged.neoforge.client.event.InputEvent$Key', function (event) {
      try {
        var key = 0, action = 0, mods = 0
        try { key = Number(event.getKey()) } catch (e1) { key = Number(event.key) || 0 }
        try { action = Number(event.getAction()) } catch (e2) { action = Number(event.action) || 0 }
        if (action !== 1) return   // GLFW_PRESS 만 (GLFW_REPEAT=2 는 무시 → 꾹 눌러도 연타 없음)
        // 왼쪽 Alt 누름 접수 뒤 같은 틱 안에 다른 키(Alt+Tab · 다른 모드 키)가 눌리면 조합으로 보고 취소한다.
        //   WASD(87·65·83·68)는 회피 방향 입력이라 취소하지 않는다.
        if (altPending && key !== ALT_EVADE_KEY && key !== 87 && key !== 65 && key !== 83 && key !== 68) cancelAltPending()
        if (key === ALT_EVADE_KEY) {
          // 왼쪽 Alt — 단독 누름만 (Shift/Ctrl/Super 조합 = 다른 모드 단축키는 건너뛴다. ALT 비트 자체는 보지 않는다)
          try { mods = Number(event.getModifiers()) || 0 } catch (eMod) { mods = 0 }
          if ((mods & 1) === 0 && (mods & 2) === 0 && (mods & 8) === 0) {
            if (requestEvadeByAlt()) cancelInputEvent(event)
          }
          return
        }
        if (key === 75) {          // K — 자체 스킬창 (모험 차원에서만)
          if (tryOpenSkillWindowByKey()) cancelInputEvent(event)
          return
        }
        var fired = tryCastFromKey('keyboard', key)
        if (fired) cancelInputEvent(event)
      } catch (e) { logOnce('key_event', e) }
    })
  } catch (eReg1) { console.error(logTag + ' InputEvent$Key 등록 실패: ' + eReg1) }

  try {
    NativeEvents.onEvent('net.neoforged.neoforge.client.event.InputEvent$MouseButton$Pre', function (event) {
      try {
        var btn = 0, act2 = 0
        try { btn = Number(event.getButton()) } catch (e1) { btn = Number(event.button) || 0 }
        try { act2 = Number(event.getAction()) } catch (e2) { act2 = Number(event.action) || 0 }
        if (act2 !== 1) return   // GLFW_PRESS 만
        if (altPending) cancelAltPending()   // Alt+마우스 버튼 조합(다른 모드 단축키) 취소
        var firedM = tryCastFromKey('mouse', btn)
        if (firedM) cancelInputEvent(event)
      } catch (e) { logOnce('mouse_event', e) }
    })
  } catch (eReg2) { console.error(logTag + ' InputEvent$MouseButton$Pre 등록 실패: ' + eReg2) }

  try {
    if (ClientEvents.tick) {
      ClientEvents.tick(function (event) {
        try {
          if (!cfgLoaded) initCfg()
          pollTick()
          flushAltEvade()
          watchState()
        } catch (e) { logOnce('tick', e) }
      })
    }
  } catch (eReg3) { console.error(logTag + ' ClientEvents.tick 등록 실패: ' + eReg3) }

  try {
    if (ClientEvents.loggedIn) {
      ClientEvents.loggedIn(function (event) {
        keyDebounce = {}
        pollPrev = {}
        altCastAt = 0
        altPrevDown = false
        cancelAltPending()
        lastWatch = ''
        try { initCfg() } catch (e1) {}
        requestState()
      })
    }
  } catch (eReg4) {}

  // ── 서버 → 클라: skilltab:state (스킬 레벨 · SP 상태) ─────────────
  try {
    NetworkEvents.dataReceived(ST.CH.STATE, function (event) {
      try {
        var d = event ? event.data : null
        if (!d) return
        applyStatePayload({
          lv: readStr(d, 'lv'),
          level: readNum(d, 'level', 1),
          job: readStr(d, 'job'),
          adv: readStr(d, 'adv'),
          spTotal: readNum(d, 'spTotal', 0),
          spInvested: readNum(d, 'spInvested', 0),
          spAvail: readNum(d, 'spAvail', 0),
          tickets: readNum(d, 'tickets', 0)
        })
      } catch (eSt) { logOnce('state', eSt) }
    })
  } catch (eRegState) { console.error(logTag + ' ' + ST.CH.STATE + ' 등록 실패: ' + eRegState) }

  // ── 서버 → 클라: skilltab:batchresult (SP 일괄 적용 결과) ─────────
  try {
    NetworkEvents.dataReceived(ST.CH.BATCH_RESULT, function (event) {
      try {
        var d = event ? event.data : null
        if (!d) return
        var ok = readNum(d, 'ok', 0) ? true : false
        var msg = readStr(d, 'msg')
        batchBusy = false
        batchNoticeOk = ok
        batchNotice = msg || (ok ? '스킬 포인트를 적용했어요.' : '스킬 포인트를 적용하지 못했어요.')
        batchNoticeUntil = nowMs() + 6000
        if (ok) {
          applyStatePayload({
            lv: readStr(d, 'lv'),
            level: readNum(d, 'level', 1),
            job: readStr(d, 'job'),
            adv: readStr(d, 'adv'),
            spTotal: readNum(d, 'spTotal', 0),
            spInvested: readNum(d, 'spInvested', 0),
            spAvail: readNum(d, 'spAvail', 0),
            tickets: readNum(d, 'tickets', 0)
          })
          rpgRequestSync(true)
        }
      } catch (eBr) { logOnce('batch_result', eBr) }
    })
  } catch (eRegBr) { console.error(logTag + ' ' + ST.CH.BATCH_RESULT + ' 등록 실패: ' + eRegBr) }

  // ── 서버 → 클라: skilltab:resetresult (스킬 초기화 결과) ─────────
  try {
    NetworkEvents.dataReceived(ST.CH.RESET_RESULT, function (event) {
      try {
        var d = event ? event.data : null
        if (!d) return
        var ok = readNum(d, 'ok', 0) ? true : false
        var msg = readStr(d, 'msg')
        resetBusy = false
        resetModalOpen = false
        resetNoticeOk = ok
        resetNotice = msg || (ok ? '스킬을 초기화했어요.' : '스킬을 초기화하지 못했어요.')
        resetNoticeUntil = nowMs() + 6000
        var tkAfter = Math.floor(Number(readNum(d, 'tickets', -1)))
        if (isFinite(tkAfter) && tkAfter >= 0) skillStateTickets = tkAfter
        if (ok) {
          // 전체 슬롯·단축키 비움 + 투자 상태 0 (서버가 전액 환급했다)
          clearAllBindings()
          invested = {}
          pending = {}
          stateReady = true
          rpgRequestSync(true)
          requestState()
        }
      } catch (eRes) { logOnce('reset_result', eRes) }
    })
  } catch (eRegRes) { console.error(logTag + ' ' + ST.CH.RESET_RESULT + ' 등록 실패: ' + eRegRes) }

  // ══════════════════════════════════════════════════════════════
  // 12. 다리 (MenuCore.cli.openTab('skill') → 이 화면 · HUD 조회 함수 · QA)
  // ══════════════════════════════════════════════════════════════
  try {
    ST.cli.clearAllBindings = function () { return clearAllBindings() }
    ST.cli.countEquippedSlots = function () { return countEquippedSlots() }
    ST.cli.open = function () { return openScreen() }
    ST.cli.close = function () { return closeScreenNow() }
    ST.cli.isOpen = function () { return !!currentScreen }
    ST.cli.kind = function () { return currentScreen ? 'skill' : '' }
    ST.cli.slotsSnapshot = function () { return slotsSnapshot() }
    ST.cli.slotsOf = function () { return slotsSnapshot() }
    ST.cli.getSlots = function () { return slotsSnapshot() }
    ST.cli.getSlot = function (n) {
      var want = Math.floor(Number(n) || 0)
      for (var k = 0; k < slots.length; k++) if (Number(slots[k].slot) === want) return ST.cloneSlot(slots[k])
      return ST.emptySlot(want || 1)
    }
    ST.cli.keyLabelOfSlot = function (n) { return slotKeyLabel(n) }
    ST.cli.skillOfSlot = function (n) { return slotSkill(n) }
    ST.cli.slotOfSkill = function (id) {
      var s = String(id === undefined || id === null ? '' : id)
      if (!s) return 0
      for (var k = 0; k < slots.length; k++) if (slots[k].skill === s) return Number(slots[k].slot) || 0
      return 0
    }
    ST.cli.bindingOfSkill = function (id) { return ST.bindingOfSkill ? ST.bindingOfSkill(id) : null }
    ST.cli.activeTree = function () { return currentTreeId(rpgState()) }
    ST.cli.treeOfSkill = function (id) { return ST.treeOfSkill(id) }
    ST.cli.pruneSlots = function () { return pruneSlots() }
    ST.cli.debug = {
      open: function () { return openScreen() },
      close: function () { closeScreenNow() },
      layout: function () { return LAY },
      clicks: function () { return (currentScreen && currentScreen.clicks) ? currentScreen.clicks : [] },
      screen: function () { return currentScreen },
      capture: function () { return captureSlot },
      resetModal: function () { return resetModalOpen },
      resetBusy: function () { return resetBusy },
      resetNotice: function () { return { text: resetNotice, ok: resetNoticeOk, until: resetNoticeUntil } },
      confirmModal: function () { return confirmModalOpen },
      batchBusy: function () { return batchBusy },
      batchNotice: function () { return { text: batchNotice, ok: batchNoticeOk, until: batchNoticeUntil } },
      equipped: function () { return countEquippedSlots() },
      clearAll: function () { return clearAllBindings() },
      slots: function () { return slotsSnapshot() },
      tree: function () { return currentTreeId(rpgState()) },
      setView: function (treeId) { viewTree = String(treeId || ''); return currentTreeId(rpgState()) },
      picker: function () { return pickerSlot },
      openPicker: function (slot) { return onSlotClick('sk:pick:' + Math.floor(Number(slot) || 0)) },
      closePicker: function () { pickerSlot = 0 },
      ownedList: function () {
        var l = ownedSkillList(rpgState())
        var out = []
        for (var i = 0; i < l.length; i++) out.push(String(l[i].id))
        return out
      },
      hover: function () { return hoverSkill ? String(hoverSkill.id) : '' },
      // 2026-12-30 Lv.1 회피 선택(구르기·스텝)
      evadeLockedBy: function (id) { return evadeLockedBy(skillById(id)) },
      evadeCounterpart: function (id) { return evadeCounterpartId(id) },
      evadeEquip: function (id) { return handleEvadeEquip(id) },
      evadeNotice: function () { return { text: evadeNotice, ok: evadeNoticeOk, until: evadeNoticeUntil } },
      evadeStatText: function (id, lv) { return evadeStatText(skillById(id), lv || 1) },
      evadeCards: function () { return evadePairIds() },
      commonSkills: function () { var cs = commonSkillsOf(); var o = []; for (var ci = 0; ci < cs.length; ci++) o.push(String(cs[ci].id)); return o },
      invested: function () { var o = {}; for (var k in invested) o[k] = invested[k]; return o },
      pending: function () { var o = {}; for (var k in pending) o[k] = pending[k]; return o },
      lvOf: function (id) { return lvOf(id) },
      invLv: function (id) { return invLv(id) },
      owned: function (id) { return isOwned(id) },
      addPoint: function (id) { return addPoint(skillById(id)) },
      removePoint: function (id) { return removePoint(skillById(id)) },
      revert: function () { return revertPending() },
      applyOpen: function () { return openConfirm() },
      applyConfirm: function () { return confirmApply() },
      spTotal: function () { return spTotalNow(rpgState()) },
      spInvested: function () { return spInvestedNow() },
      spInvestedPreview: function () { return spInvestedPreview() },
      spAvail: function () { return spAvailPreview(rpgState()) },
      pendingCount: function () { return pendingCount() },
      alloc: function () { return allocStringOfPending() },
      requestState: function () { return requestState() },
      applyState: function (p) { return applyStatePayload(p) },
      prune: function () { return pruneSlots() },
      batchResult: function (p) {
        var o = { ok: p.ok ? 1 : 0, msg: p.msg || '', lv: p.lv || '', level: p.level || 1, job: p.job || '', adv: p.adv || '', spTotal: p.spTotal || 0, spInvested: p.spInvested || 0, spAvail: p.spAvail || 0, tickets: p.tickets || 0 }
        var ok = !!p.ok
        batchBusy = false
        batchNoticeOk = ok
        batchNotice = p.msg || (ok ? '스킬 포인트를 적용했어요.' : '스킬 포인트를 적용하지 못했어요.')
        batchNoticeUntil = nowMs() + 6000
        if (ok) applyStatePayload(o)
        return batchNotice
      },
      resetResultApply: function (ok, msg) {
        resetBusy = false
        resetModalOpen = false
        resetNoticeOk = !!ok
        resetNotice = msg || (ok ? '스킬을 초기화했어요.' : '스킬을 초기화하지 못했어요.')
        resetNoticeUntil = nowMs() + 6000
        if (ok) { clearAllBindings(); invested = {}; pending = {}; stateReady = true }
        return resetNotice
      },
      estimate: function (id) { return estimateOf(skillById(id), rpgState(), invLv(id) || 1) },
      estText: function (id) { var sk = skillById(id); return estText(sk, rpgState(), invLv(id) || 1) },
      previewText: function (id, from, to) { return previewText(skillById(id), from, to) },
      equip: equipSkill,
      unequip: unequipSlot,
      bindKey: bindKey,
      clearKey: clearKey,
      startCapture: startCapture,
      cancelCapture: cancelCapture,
      save: saveCfg,
      load: loadCfg,
      cfgPath: function () { var f = cfgFile(); return f ? String(f.getPath()) : '' },
      serialize: function () { return serializeCfg() },
      applyText: function (text) { return applyCfgText(text) },
      keyLabel: function (kt, code) { return ST.keyLabel(kt, code, '') },
      pressKey: function (kind, code) { return tryCastFromKey(kind, code) },
      pressAlt: function () { return tryCastEvadeByAlt() },
      altPending: function () { return altPending },
      altCastAt: function () { return altCastAt },
      canCast: function () { return canCastByKeyNow() },
      lastCast: function () { return lastCast },
      setDim: function () {},
      reset: function () {
        slots = ST.defaultSlots()
        captureSlot = 0
        captureWarnSlot = 0
        confirmModalOpen = false
        resetModalOpen = false
        pickerSlot = 0
        hoverSkill = null
        hoverAnchor = null
        resetBusy = false
        batchBusy = false
        resetNotice = ''
        batchNotice = ''
        evadeNotice = ''
        evadeNoticeUntil = 0
        invested = {}
        pending = {}
        stateReady = false
        viewTree = ''
        keyDebounce = {}
        pollPrev = {}
        altCastAt = 0
        altPrevDown = false
        cancelAltPending()
        lastCast = { slot: 0, skill: '', key: '', at: 0 }
      }
    }
  } catch (eCl) {
    console.error(logTag + '다리 연결 실패: ' + eCl)
  }

  console.info(logTag + '클라 v3 준비 완료 (스킬 탭 — 1차/2차 스킬 전체 트리 격자 Lv.1~15×4칸 · 큰 아이콘+이름+레벨 배지+[−][+] · 호버 툴팁 · 슬롯 클릭 장착 피커 · 단축키 5칸 기본 빈 칸 · 8탭 독)')
})()
