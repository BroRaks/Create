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
//   · 저장 — 게임 폴더 kubejs/config/raks_skill_keys.json (슬롯 5칸 · 기본 전부 빈 칸).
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
    frame: 'kubejs:textures/gui/life_parchment/frame.png'
  }
  var TEX_SIZE = { icons: [384, 240], widgets: [256, 128], frame: [256, 256] }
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
  // 5. 로컬 설정 파일 — 게임 폴더 kubejs/config/raks_skill_keys.json
  //    { "version": 1, "slots": [ 5칸 ] } — 기본 전부 빈 칸
  // ══════════════════════════════════════════════════════════════
  var FileCls = null
  try { FileCls = Java.loadClass('java.io.File') } catch (eF0) { FileCls = null }
  var FilesCls = null
  try { FilesCls = Java.loadClass('java.nio.file.Files') } catch (eF1) { FilesCls = null }
  var PathsCls = null
  try { PathsCls = Java.loadClass('java.nio.file.Paths') } catch (eF2) { PathsCls = null }
  var CharsetsCls = null
  try { CharsetsCls = Java.loadClass('java.nio.charset.StandardCharsets') } catch (eF3) { CharsetsCls = null }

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
  var cfgLoaded = false
  var cfgWarned = false
  // 보기 상태 — 고른 트리(전직 트리 id 또는 '' = 기본 직업 트리) · 고른 티어(해금 레벨) · ''
  var viewTree = ''
  var viewTier = 0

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

  function cfgPath() {
    if (!FileCls) return ''
    var base = null
    try { base = mc.gameDirectory } catch (e0) { base = null }
    if (!base) return ''
    try {
      var d1 = new FileCls(base, 'kubejs')
      var d2 = new FileCls(d1, 'config')
      var f = new FileCls(d2, ST.CFG_FILE)
      return String(f.getPath())
    } catch (e1) {}
    return ''
  }
  function ensureCfgDir() {
    if (!FileCls) return
    try {
      var base = mc.gameDirectory
      if (!base) return
      var d = new FileCls(new FileCls(base, 'kubejs'), 'config')
      if (d && typeof d.mkdirs === 'function' && typeof d.exists === 'function' && !d.exists()) d.mkdirs()
    } catch (e) {}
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
  function loadCfg() {
    slots = ST.defaultSlots()
    if (!FilesCls || !PathsCls) return false
    var path = cfgPath()
    if (!path) return false
    try {
      var p = PathsCls.get(path)
      if (!FilesCls.exists(p)) return false
      var text = ''
      try { text = String(FilesCls.readString(p)) } catch (e1) { text = '' }
      if (!text) return false
      return applyCfgText(text)
    } catch (e2) {}
    return false
  }
  function saveCfg() {
    if (!FilesCls || !PathsCls) {
      if (!cfgWarned) { cfgWarned = true; console.info(logTag + '파일 API 를 쓸 수 없어 단축키를 이번 실행에만 기억합니다.') }
      return false
    }
    var path = cfgPath()
    if (!path) return false
    ensureCfgDir()
    var text = serializeCfg()
    try {
      var p = PathsCls.get(path)
      try { FilesCls.writeString(p, text); return true } catch (e1) {}
      try { if (CharsetsCls) { FilesCls.writeString(p, text, CharsetsCls.UTF_8); return true } } catch (e2) {}
    } catch (e3) {}
    return false
  }
  function initCfg() {
    var p = cfgPath()
    if (!FilesCls || !PathsCls || !p) return false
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
  var TABS = (MC && MC.TABS) ? MC.TABS : [
    { id: 'character', label: '캐릭터', glyph: 'knight' },
    { id: 'stats', label: '능력치', glyph: 'crest' },
    { id: 'skill', label: '스킬', glyph: 'skill' },
    { id: 'life', label: '생활', glyph: 'sprout' },
    { id: 'shop', label: '상점', glyph: 'coinbag' },
    { id: 'party', label: '파티', glyph: 'party' },
    { id: 'codex', label: '도감', glyph: 'book' },
    { id: 'menu', label: '메뉴', glyph: 'gear' }
  ]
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
  function dockRectY(i) {
    if (i === TABS.length - 1) return DOCK_MENU_Y
    return DOCK_Y + i * TAB_STEP
  }
  function dockRect(i) { return { x: 0, y: dockRectY(i), w: TAB_W, h: TAB_H } }

  // 본문 좌표 — 왼쪽: 직업 띠 · 트리 탭 · 티어 탭 · 스킬 카드 4장 / 오른쪽: SP · 단축키 5칸 · 버튼
  var BX = 60, BY = 46, BW = 534, BH = 246
  var LX = 68, LW = 300
  var RX = 376, RW = 210
  var JOB_Y = 50, JOB_H = 24
  var TREE_TAB_Y = 77, TREE_TAB_H = 13, TREE_TAB_W = 98, TREE_TAB_GAP = 4
  var TIER_TAB_Y = 93, TIER_TAB_H = 13, TIER_TAB_W = 69, TIER_TAB_GAP = 3
  var CARD_Y0 = 110, CARD_H = 40, CARD_GAP = 3
  var SP_Y = 50, SP_H = 26
  var SLOT_Y0 = 80, SLOT_H = 26, SLOT_GAP = 2
  var BTN_Y = 224, BTN_H = 20
  var RESET_Y = 248, RESET_H = 18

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
  // 레벨 lv 의 계수/지속을 'Lv.1 → Lv.2' 비교 문장으로 (미리보기 초록 글자)
  function previewText(sk, baseLv, lv) {
    if (!sk) return ''
    var eff = atLevelOf(sk, lv)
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
  function spTotalNow(st) {
    var s = st || rpgState()
    var lv = s ? Math.max(1, Math.floor(Number(s.level) || 1)) : 1
    var S = rpgSkill()
    if (S && typeof S.spTotalOf === 'function') { try { return Number(S.spTotalOf(lv)) || 0 } catch (e0) {} }
    return Math.max(0, lv - 1)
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
  function defaultTierIndex(tid, st) {
    var tiers = treeTiers(tid)
    var s = st || rpgState()
    var lv = s ? Math.max(1, Math.floor(Number(s.level) || 1)) : 1
    var idx = 0
    for (var i = 0; i < tiers.length; i++) {
      if (lv >= Number(tiers[i])) idx = i
    }
    return idx
  }
  function currentTierLv(tid, st) {
    var tiers = treeTiers(tid)
    if (!tiers.length) return 0
    var idx = Math.floor(Number(viewTier) || 0)
    if (idx < 0) idx = defaultTierIndex(tid, st)
    if (idx >= tiers.length) idx = tiers.length - 1
    return Number(tiers[idx]) || 1
  }

  // ── 투자 조작 (미리 찍기) ────────────────────────────────────────
  function canInvest(sk, st) {
    if (!sk) return false
    var s = st || rpgState()
    if (!s) return false
    var lv = Math.max(1, Math.floor(Number(s.level) || 1))
    if (lv < (Number(sk.unlock) || 1)) return false
    if (!treeAccessOf(sk, s)) return false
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
    for (i = 0; i < TABS.length; i++) {
      var r = dockRect(i)
      rects.push(r)
      var sel = (TABS[i].id === activeId)
      var hov = !sel && hit(mx, my, r.x, r.y, r.w, r.h)
      if (hov) { hovIdx = i; continue }
      drawSideTab(g, font, r.x, r.y, TABS[i], sel, false)
    }
    if (hovIdx >= 0) drawSideTab(g, font, rects[hovIdx].x, rects[hovIdx].y, TABS[hovIdx], false, true)
    for (i = 0; i < TABS.length; i++) {
      if (TABS[i].id === activeId) continue
      var ar = rects[i]
      pushClick(ar.x, ar.y, ar.w, ar.h, 'tab:' + TABS[i].id)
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
    var headSub = jobH ? ('· ' + jobH.label + (advH ? (' · ' + advH + ' 전직') : ' · 전직 전') + ' · 12트리 · 스킬당 최대 Lv.5 · 레벨업당 1 SP')
      : '· SP 로 스킬을 찍는 12트리 스킬 트리 · 레벨업당 1 SP · 스킬당 최대 Lv.5'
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
    drawTextScaled(g, font, title, x + 27, y + 3, 1.15, JC.ink, false)
    var tw = strW(font, title) * 1.15
    var lvTxt = 'Lv.' + level
    drawStr(g, font, lvTxt, Math.round(x + 27 + tw + 6), y + 7, JC.sageDeep, false)
    var manaTxt = ''
    if (st && st.manaMax > 0) manaTxt = '마나 ' + Math.floor(Number(st.mana) || 0) + ' / ' + Math.floor(Number(st.manaMax) || 0)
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
    var bx = x + w - bw - 5
    if (manaTxt) {
      var mx1 = Math.round(x + 27 + tw + 6) + strW(font, lvTxt) + 8
      var mroom = bx - mx1 - 4
      if (mroom > 34) drawStr(g, font, fit(font, manaTxt, mroom), mx1, y + 7, JC.inkSoft, false)
    }
    var bg = advLabel ? JC.sageDeep : JC.sageDk
    var be = advLabel ? JC.sageDk : JC.edge
    roundRect(g, bx, y + 4, bw, 14, 3, bg, be)
    drawCenterStr(g, font, badge, bx + bw / 2, y + 7, JC.cream, false)
    // 패시브 — 배지 왼쪽까지 한 줄로 (넘치면 말줄임)
    var sub = job ? ('패시브: ' + job.passive) : '능력치 탭에서 직업을 선택하면 스킬 트리가 열려요'
    var subW = bx - (x + 27) - 6
    if (subW > 30) drawStr(g, font, fit(font, sub, subW), x + 27, y + 14, JC.inkSoft, false)
  }

  function drawTreeTabs(g, font, mx, my, pushClick, st) {
    var ids = accessibleTreeIds(st)
    if (!ids.length) return
    var defs = []
    for (var i = 0; i < ids.length; i++) defs.push({ id: ids[i], label: treeLabel(ids[i]) + ' 트리' })
    var advId = (st && st.adv) ? String(st.adv) : ''
    if (advId && ids.indexOf(advId) < 0) defs.push({ id: advId, label: treeLabel(advId) + ' 트리' })
    if (!advId && ids.length) defs.push({ id: '__adv_locked', label: '전직 트리 (Lv.20+)' })
    var cur = currentTreeId(st)
    var i2, tx, ty, sel, hov, locked
    for (i2 = 0; i2 < defs.length; i2++) {
      tx = LX + i2 * (TREE_TAB_W + TREE_TAB_GAP)
      ty = TREE_TAB_Y
      locked = (defs[i2].id === '__adv_locked')
      sel = !locked && (defs[i2].id === cur)
      hov = !sel && !locked && hit(mx, my, tx, ty, TREE_TAB_W, TREE_TAB_H)
      roundRect(g, tx, ty, TREE_TAB_W, TREE_TAB_H, 3,
        sel ? JC.sage : (locked ? JC.cardHi : (hov ? JC.paper : JC.cardHi)),
        sel ? JC.sageDk : (locked ? JC.lineSoft : JC.line))
      if (sel) fillRect(g, tx + 4, ty + 1, TREE_TAB_W - 8, 1, (0x44FFF9EC | 0))
      drawFitCenter(g, font, defs[i2].label, tx + TREE_TAB_W / 2, ty + 3, TREE_TAB_W - 6,
        sel ? JC.cream : (locked ? JC.inkFaint : (hov ? JC.ink : JC.inkSoft)), 0.62)
      if (!sel && !locked && pushClick) pushClick(tx, ty, TREE_TAB_W, TREE_TAB_H, 'tree:' + defs[i2].id)
    }
    var hint = advId ? (treeLabel(advId) + ' 전직 트리') : '전직(Lv.20+ 보스 처치) 후 전직 전용 트리 개방'
    drawRightStr(g, font, fit(font, hint, 96), LX + LW, TREE_TAB_Y + 3, JC.inkFaint, false)
  }

  function drawTierTabs(g, font, mx, my, pushClick, tid, st) {
    var tiers = treeTiers(tid)
    var curLv = currentTierLv(tid, st)
    var i, tx, sel, hov
    for (i = 0; i < tiers.length; i++) {
      var tl = Number(tiers[i]) || 1
      tx = LX + i * (TIER_TAB_W + TIER_TAB_GAP)
      sel = (tl === curLv)
      hov = !sel && hit(mx, my, tx, TIER_TAB_Y, TIER_TAB_W, TIER_TAB_H)
      var list = skillsInTier(tid, tl)
      var ownedN = 0
      for (var k = 0; k < list.length; k++) if (invLv(list[k].id) > 0) ownedN++
      var lv = st ? Math.max(1, Math.floor(Number(st.level) || 1)) : 1
      var lockedT = lv < tl
      var lbl = 'Lv.' + tl + '  ' + ownedN + '/' + list.length
      roundRect(g, tx, TIER_TAB_Y, TIER_TAB_W, TIER_TAB_H, 3,
        sel ? JC.sage : (hov ? JC.paper : JC.cardHi), sel ? JC.sageDk : (lockedT ? JC.lineSoft : JC.line))
      drawCenterStr(g, font, lbl, tx + TIER_TAB_W / 2, TIER_TAB_Y + 3,
        sel ? JC.cream : (lockedT ? JC.inkFaint : (hov ? JC.ink : JC.inkSoft)), false)
      if (!sel && pushClick) pushClick(tx, TIER_TAB_Y, TIER_TAB_W, TIER_TAB_H, 'tier:' + tl)
    }
  }

  // 스킬 카드 1장 (300×40) — [+]/[−] 미리 찍기 · 초록색 변화량 · 보유 스킬 슬롯 [1]~[5] 장착
  function drawSkillCard(g, font, mx, my, pushClick, st, sk, idx, topY) {
    var x = LX, y = topY, w = LW, h = CARD_H
    if (!sk) {
      roundRect(g, x, y, w, h, 4, JC.card, JC.line)
      drawStr(g, font, '스킬 정보를 찾지 못했어요', x + 12, y + 14, JC.inkFaint, false)
      return
    }
    var id = String(sk.id)
    var level = st ? (Number(st.level) || 1) : 1
    var unlocked = level >= (Number(sk.unlock) || 1) && treeAccessOf(sk, st)
    var baseLv = invLv(id)
    var curLv = lvOf(id)
    var changed = curLv !== baseLv
    var owned = baseLv >= 1
    roundRect(g, x, y, w, h, 4, changed ? JC.sel : JC.card, changed ? JC.sage : JC.line)
    fillRect(g, x + 5, y + 1, w - 10, 1, JC.hiLine)
    // 아이콘 상자
    roundRect(g, x + 6, y + 9, 20, 20, 3, unlocked ? JC.paper : JC.cardHi, unlocked ? JC.sage : JC.lineSoft)
    if (!txIcon(g, 'skill', x + 9, y + 12, 14)) fillRect(g, x + 12, y + 15, 8, 8, JC.sage)
    // 이름 + 해금/레벨 배지
    drawTextScaled(g, font, String(sk.name || ''), x + 30, y + 3, 1.05, unlocked ? JC.ink : JC.inkFaint, false)
    if (!unlocked) {
      drawRightStr(g, font, 'Lv.' + sk.unlock + ' 잠김', x + w - 6, y + 4, JC.red, false)
    } else if (changed) {
      var lvTxt = (baseLv > 0 ? ('Lv.' + baseLv + '→') : 'Lv.') + curLv
      drawRightStr(g, font, lvTxt + ' / ' + maxSkillLv(), x + w - 6, y + 4, JC.good, false)
    } else if (baseLv > 0) {
      drawRightStr(g, font, 'Lv.' + baseLv + ' / ' + maxSkillLv(), x + w - 6, y + 4, JC.sageDeep, false)
    } else {
      drawRightStr(g, font, '미투자', x + w - 6, y + 4, JC.inkFaint, false)
    }
    // 설명 줄 — 효과 요약 + 쿨타임 · 마나
    var desc = String(sk.effectShort || sk.triggerShort || '') + ' · 쿨 ' + sk.cooldownSec + '초 · ' +
      (sk.manaCost > 0 ? ('마나 ' + sk.manaCost) : '마나 없음')
    drawFitLine(g, font, desc, x + 30, y + 15, w - 36, unlocked ? JC.inkSoft : JC.inkFaint, 0.6)
    // 3번째 줄 — [−] Lv.N [+]  ·  초록색 변화량/다음 레벨 미리보기  ·  슬롯 [1]~[5]
    var bx = x + 30, by = y + 27, bw = 13, bh = 11
    var minusOn = unlocked && curLv > baseLv
    var plusOn = unlocked && curLv < maxSkillLv() && spAvailPreview() >= 1
    var mHov = minusOn && hit(mx, my, bx, by, bw, bh)
    roundRect(g, bx, by, bw, bh, 2, minusOn ? (mHov ? JC.paper : JC.cardHi) : JC.card, minusOn ? JC.line : JC.lineSoft)
    drawCenterStr(g, font, '−', bx + bw / 2, by + 2, minusOn ? (mHov ? JC.ink : JC.inkSoft) : JC.inkFaint, false)
    if (minusOn && pushClick) pushClick(bx, by, bw, bh, 'sk:minus:' + id)
    var px = bx + bw + 1
    var pHov = plusOn && hit(mx, my, px, by, bw, bh)
    roundRect(g, px, by, bw, bh, 2, plusOn ? (pHov ? JC.sageHi : JC.sage) : JC.card, plusOn ? JC.sageDk : JC.lineSoft)
    drawCenterStr(g, font, '+', px + bw / 2, by + 2, plusOn ? JC.cream : JC.inkFaint, false)
    if (plusOn && pushClick) pushClick(px, by, bw, bh, 'sk:plus:' + id)
    var lvX = px + bw + 3
    drawStr(g, font, 'Lv.' + curLv, lvX, by + 2, changed ? JC.good : (baseLv > 0 ? JC.ink : JC.inkFaint), false)
    // 변화량/다음 레벨 미리보기 — 초록색
    var tipX = lvX + 26
    var slotsW = 5 * 13 + 2
    var tipW = x + w - 4 - slotsW - tipX - 2
    if (unlocked && tipW > 24) {
      var tip = ''
      var tipCol = JC.inkFaint
      if (changed) { tip = previewText(sk, baseLv, curLv); tipCol = JC.good }
      else if (baseLv === 0) { tip = 'SP 1로 배우기 · ' + previewText(sk, 0, 1); tipCol = JC.inkSoft }
      else if (baseLv < maxSkillLv()) { tip = '다음 Lv.' + (baseLv + 1) + ' · ' + previewText(sk, baseLv, baseLv + 1); tipCol = JC.inkSoft }
      else { tip = '최대 레벨'; tipCol = JC.sageDeep }
      if (tip) drawFitLine(g, font, tip, tipX, by + 2, tipW, tipCol, 0.58)
    }
    // 슬롯 [1]~[5] — 보유(적용 Lv.1 이상) 스킬만 장착 가능
    var sx0 = x + w - 4 - slotsW
    for (var s = 1; s <= ST.SLOT_COUNT; s++) {
      var sbx = sx0 + (s - 1) * 13
      var equipped = slotSkill(s) === id
      var canEq = unlocked && owned
      var sHov = canEq && hit(mx, my, sbx, by, 12, bh)
      roundRect(g, sbx, by, 12, bh, 2,
        equipped ? (sHov ? JC.sageHi : JC.sage) : (canEq ? (sHov ? JC.paper : JC.cardHi) : JC.card),
        equipped ? JC.sageDk : (canEq ? JC.line : JC.lineSoft))
      drawCenterStr(g, font, String(s), sbx + 6, by + 2, equipped ? JC.cream : (canEq ? JC.ink : JC.inkFaint), false)
      if (canEq && pushClick) pushClick(sbx, by, 12, bh, 'sk:equip:' + s + ':' + id)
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
    drawStr(g, font, 'SP', x + 7, y + 4, JC.inkFaint, false)
    drawTextScaled(g, font, String(avail), x + 24, y + 2, 1.25, availCol, false)
    var aw = strW(font, String(avail)) * 1.25
    drawStr(g, font, '/ ' + total + ' 사용 가능', Math.round(x + 24 + aw + 3), y + 5, JC.inkSoft, false)
    drawRightStr(g, font, '투자 ' + spInvestedPreview(), x + w - 6, y + 5, JC.inkSoft, false)
    var line2 = ''
    var col2 = JC.inkFaint
    if (delta !== 0) {
      line2 = '미리 찍음 ' + (delta > 0 ? ('+' + delta) : String(delta)) + ' SP · [적용]을 누르세요'
      col2 = JC.good
    } else if (pendingCount() > 0) {
      line2 = '변경 사항이 있어요 · [되돌리기] / [적용]'
      col2 = JC.gold
    } else {
      line2 = '레벨업마다 +1 SP · 스킬당 최대 Lv.' + maxSkillLv()
      col2 = JC.inkFaint
    }
    drawFitLine(g, font, line2, x + 7, y + 15, w - 14, col2, 0.72)
  }

  function drawSlotCard(g, font, mx, my, pushClick, st, slot, topY) {
    var x = RX, y = topY, w = RW, h = SLOT_H
    var cap = (captureSlot === slot)
    roundRect(g, x, y, w, h, 4, cap ? JC.sageWashHi : JC.card, cap ? JC.sage : JC.line)
    fillRect(g, x + 5, y + 1, w - 10, 1, JC.hiLine)
    roundRect(g, x + 4, y + 2, 26, 11, 2, JC.sageDeep, JC.sageDk)
    drawCenterStr(g, font, '슬롯' + slot, x + 4 + 13, y + 4, JC.cream, false)
    var skId = slotSkill(slot)
    var sk = skId ? skillById(skId) : null
    var nameTxt = sk ? sk.name : (skId ? skId : '빈 칸')
    drawFitLine(g, font, nameTxt, x + 34, y + 4, 108, sk ? JC.ink : JC.inkFaint, 0.75)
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
      var kl = slotKeyLabel(slot)
      drawFitCenter(g, font, kl, kx + kw / 2, ky + 2, kw - 4, JC.ink, 0.55)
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
    if (sk) drawRightStr(g, font, '쿨 ' + sk.cooldownSec + '초', x + w - 5, y + 16, JC.inkSoft, false)
  }

  function drawBody(g, font, mx, my, pushClick) {
    var st = rpgState()
    if (!st) rpgRequestSync(false)
    drawBodyBg(g)
    drawJobStrip(g, font, st)
    var tid = currentTreeId(st)
    var i
    if (!tid) {
      drawStr(g, font, '능력치 탭에서 직업을 먼저 선택하면 스킬 트리가 열려요', LX + 8, 120, JC.inkSoft, false)
    } else {
      drawTreeTabs(g, font, mx, my, pushClick, st)
      drawTierTabs(g, font, mx, my, pushClick, tid, st)
      var tierLv = currentTierLv(tid, st)
      var list = skillsInTier(tid, tierLv)
      for (i = 0; i < 4; i++) {
        drawSkillCard(g, font, mx, my, pushClick, st, list.length > i ? list[i] : null, i, CARD_Y0 + i * (CARD_H + CARD_GAP))
      }
    }

    // 오른쪽 — SP 현황 · 스킬 단축키 슬롯 5칸
    drawSpBox(g, font, st)
    drawStr(g, font, '스킬 단축키 · 빈 칸에 보유 스킬 장착', RX, 78, JC.sageDeep, false)
    for (i = 0; i < ST.SLOT_COUNT; i++) {
      drawSlotCard(g, font, mx, my, pushClick, st, i + 1, SLOT_Y0 + i * (SLOT_H + SLOT_GAP))
    }
    // [되돌리기] [적용]
    var pn = pendingCount()
    var rbX = RX, rbY = BTN_Y, rbW = 100, rbH = BTN_H
    var rbHov = rbX >= 0 && pn > 0 && hit(mx, my, rbX, rbY, rbW, rbH)
    roundRect(g, rbX, rbY, rbW, rbH, 4, pn > 0 ? (rbHov ? JC.cardHi : JC.paper) : JC.card, pn > 0 ? JC.line : JC.lineSoft)
    drawCenterStr(g, font, '되돌리기', rbX + rbW / 2, rbY + 6, pn > 0 ? (rbHov ? JC.ink : JC.inkSoft) : JC.inkFaint, false)
    if (pn > 0 && pushClick) pushClick(rbX, rbY, rbW, rbH, 'sk:revert')
    var apX = RX + RW - 106, apW = 106
    var apCan = pn > 0 && !batchBusy
    var apHov = apCan && hit(mx, my, apX, rbY, apW, rbH)
    roundRect(g, apX, rbY, apW, rbH, 4, apCan ? (apHov ? JC.goodHi : JC.sage) : JC.card, apCan ? JC.sageDk : JC.lineSoft)
    drawCenterStr(g, font, batchBusy ? '적용 중…' : '적용', apX + apW / 2, rbY + 6, apCan ? JC.cream : JC.inkFaint, false)
    if (apCan && pushClick) pushClick(apX, rbY, apW, rbH, 'sk:apply')

    // [스킬 초기화] — 스킬 초기화권 보유 수 + 2단계 확인 모달
    var skTickets = st ? Math.max(0, Math.floor(Number(st.skillTickets) || 0)) : 0
    var srbX = RX, srbY = RESET_Y, srbW = RW, srbH = RESET_H
    var srbHov = hit(mx, my, srbX, srbY, srbW, srbH)
    roundRect(g, srbX, srbY, srbW, srbH, 4, srbHov ? JC.cardHi : (skTickets > 0 ? JC.paper : JC.card),
      srbHov ? JC.sage : (skTickets > 0 ? JC.line : JC.lineSoft))
    drawStr(g, font, '스킬 초기화', srbX + 8, srbY + 5, skTickets > 0 ? JC.ink : JC.inkFaint, false)
    drawRightStr(g, font, '스킬 초기화권 ' + skTickets + '장', srbX + srbW - 8, srbY + 5, skTickets > 0 ? JC.sageDeep : JC.inkFaint, false)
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
    drawFitLine(g, font, note1, RX, 270, RW, note1Col, 0.72)
    drawFitLine(g, font, note2, RX, 281, RW, note2Col, 0.72)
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
    var skTickets = st ? Math.max(0, Math.floor(Number(st.skillTickets) || 0)) : 0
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

  function onSlotClick(action) {
    // sk:plus:<id> · sk:minus:<id> · sk:equip:<slot>:<id> · sk:unequip:<slot> · sk:key:<slot> · sk:keyclear:<slot>
    // sk:revert · sk:apply · sk:confirmok · sk:confirmcancel · sk:resetopen · sk:resetcancel · sk:resetconfirm
    var act = String(action || '')
    if (act.indexOf('sk:plus:') === 0) {
      if (addPoint(skillById(act.substring(8)))) playSfxSet('click')
      return true
    }
    if (act.indexOf('sk:minus:') === 0) {
      if (removePoint(skillById(act.substring(9)))) playSfxSet('toggleOff')
      return true
    }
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
      var tkR = stR ? Math.max(0, Math.floor(Number(stR.skillTickets) || 0)) : 0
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
          var modalOpen = confirmModalOpen || resetModalOpen
          var basePush = modalOpen ? function () {} : pushClick
          drawDock(g, font, 'skill', vmx, vmy, basePush)
          drawHeader(g, font, vmx, vmy, basePush)
          drawBody(g, font, vmx, vmy, basePush)
          if (confirmModalOpen) drawConfirmModal(g, font, rpgState(), vmx, vmy, pushClick)
          else if (resetModalOpen) drawSkillResetModal(g, font, rpgState(), vmx, vmy, pushClick)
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
            viewTier = defaultTierIndex(viewTree, rpgState())
            cancelCapture()
            playSfxSet('tab')
            return true
          }
          if (act.indexOf('tier:') === 0) {
            var wantLv = Math.floor(Number(act.substring(5)) || 0)
            var tid2 = currentTreeId(rpgState())
            var tlist = treeTiers(tid2)
            for (var ti = 0; ti < tlist.length; ti++) if (Number(tlist[ti]) === wantLv) viewTier = ti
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
    viewTree = ''        // 열 때는 항상 기본 직업 트리부터
    viewTier = -1        // 기본 = 현재 레벨까지 열린 가장 높은 티어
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
  // ══════════════════════════════════════════════════════════════
  var keyDebounce = {}
  var pollPrev = {}
  var lastCast = { slot: 0, skill: '', key: '', at: 0 }
  var pollWarned = false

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
    return true
  }
  function tryCastFromKey(kind, code) {
    try {
      // 키보드 1·2 는 RRPG 전용 포션 퀵슬롯 키 — 스킬 단축키로 발동하지 않는다
      if (String(kind) === 'keyboard' && (Math.floor(Number(code) || 0) === 49 || Math.floor(Number(code) || 0) === 50)) return false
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
      try { mc.player.sendData(ST.CH.CAST, { skill: String(s.skill), slot: Number(s.slot), key: String(s.keyLabel || '') }) } catch (eSend) { logOnce('send', eSend); return false }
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
    if (!mc || !mc.player) return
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
    viewTier = -1
    requestState()
  }

  function cancelInputEvent(event) {
    try { if (event && typeof event.setCanceled === 'function') { event.setCanceled(true); return true } } catch (e0) {}
    return false
  }
  try {
    NativeEvents.onEvent('net.neoforged.neoforge.client.event.InputEvent$Key', function (event) {
      try {
        var key = 0, action = 0
        try { key = Number(event.getKey()) } catch (e1) { key = Number(event.key) || 0 }
        try { action = Number(event.getAction()) } catch (e2) { action = Number(event.action) || 0 }
        if (action !== 1) return   // GLFW_PRESS 만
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
      tier: function () { return currentTierLv(currentTreeId(rpgState()), rpgState()) },
      setView: function (treeId) { viewTree = String(treeId || ''); viewTier = defaultTierIndex(currentTreeId(rpgState()), rpgState()); return viewTree },
      setTier: function (lv) {
        var tlist = treeTiers(currentTreeId(rpgState()))
        for (var i = 0; i < tlist.length; i++) if (Number(tlist[i]) === Math.floor(Number(lv) || 0)) viewTier = i
        return currentTierLv(currentTreeId(rpgState()), rpgState())
      },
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
      cfgPath: function () { return cfgPath() },
      serialize: function () { return serializeCfg() },
      applyText: function (text) { return applyCfgText(text) },
      keyLabel: function (kt, code) { return ST.keyLabel(kt, code, '') },
      pressKey: function (kind, code) { return tryCastFromKey(kind, code) },
      canCast: function () { return canCastByKeyNow() },
      lastCast: function () { return lastCast },
      setDim: function () {},
      reset: function () {
        slots = ST.defaultSlots()
        captureSlot = 0
        captureWarnSlot = 0
        confirmModalOpen = false
        resetModalOpen = false
        resetBusy = false
        batchBusy = false
        resetNotice = ''
        batchNotice = ''
        invested = {}
        pending = {}
        stateReady = false
        viewTree = ''
        viewTier = 0
        keyDebounce = {}
        pollPrev = {}
        lastCast = { slot: 0, skill: '', key: '', at: 0 }
      }
    }
  } catch (eCl) {
    console.error(logTag + '다리 연결 실패: ' + eCl)
  }

  console.info(logTag + '클라 v2 준비 완료 (스킬 탭 — SP 12트리 128스킬 · 티어당 4개 · 스킬당 최대 Lv.5 · [+]/[−] 미리보기 → [적용] → 2단계 확인 모달 · 단축키 5칸 기본 빈 칸 · 8탭 독)')
})()
