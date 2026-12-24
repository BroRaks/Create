// kubejs/client_scripts/SkillTab_Client_v1.js
// 🎯 인벤토리 스킬 탭 (v1 · 2026-12-22) — 밝은 베이지/회색(#A99B84 · #453D33) + 세이지 올리브(#506B3E)
//
// 필요: kubejs/startup_scripts/SkillTab_Shared_v1.js (global.SkillTabCore — 슬롯 · 키 이름 · 채널 · 조회 함수)
//       kubejs/startup_scripts/Menu_Shared_v1.js (8탭 독 · MenuCore 다리)
//       kubejs/startup_scripts/RpgSkill_Shared_v1.js · RpgJob_Shared_v1.js · RpgLevel_Shared_v1.js
//       kubejs/server_scripts/SkillTab_Server_v1.js · RpgSkill_Server_v1.js (지정 키 즉시 발동)
//
// ── 무엇을 하나 ────────────────────────────────────────────────────
//   왼쪽 8탭 사이드 독의 '스킬' 탭(능력치 아래)을 누르면(또는 MenuCore.cli.openTab('skill')) 이 화면이 열린다.
//   · 왼쪽 — 현재 직업 · Lv · 마나 · 패시브 요약 + 내 직업의 액티브 스킬 2종(Lv.1 / Lv.5) 상세 카드
//       발동 조건 · 쿨타임 · 마나 · 계수 · 범위 · 해금 여부 · 현재 내 스탯 기준 예상 피해/회복량
//       각 카드의 [슬롯 1] / [슬롯 2] 버튼으로 스킬을 끼우거나 뺀다(같은 슬롯을 다시 누르면 해제).
//   · 오른쪽 — 스킬 슬롯 2칸(슬롯 1 · 슬롯 2)
//       [키 지정] → "원하는 키를 누르세요 (ESC 취소 · 우클릭 해제)" 안내가 뜨고,
//       유저가 키보드 키(또는 마우스 버튼)를 누르면 그 키가 그 슬롯에 저장된다.
//       ESC = 취소 · 우클릭 = 지정 키 해제. [해제] 버튼 · [비우기] 버튼도 있다.
//       기본값은 빈 상태/없음 — 새 단축키를 options.txt · KeyMapping 에 등록하지 않는다.
//   · 저장 — 게임 폴더 kubejs/config/raks_skill_keys.json (클라이언트 로컬 JSON, 바꾸는 즉시 저장).
//   · 발동 — RRPG 차원(kubejs:rrpg)에서 지정 키를 누르면 skilltab:cast 로 서버에 요청해 스킬이 즉시 발동한다.
//       채팅·GUI(어떤 Screen)가 열려 있거나 생활 월드에서는 요청하지 않는다. 서버도 RRPG 차원이 아니면 무시하고,
//       직업 · Lv.1/Lv.5 해금 · 쿨타임 · 마나 · 직업/레벨 무기 제한은 RpgSkill 규칙을 그대로 적용한다.
//       2026-12-24 — 스킬은 이 지정 키로만 발동한다. 예전 조건 자동 발동(방패 막기 뒤 공격 · 웅크리기 · 공중 우클릭 ·
//       구르기 뒤 우클릭 · 적 뒤 공격 · 대검/쌍도 공격 적중 시)은 전부 제거됐다(평타는 순수 평타만).
//   · 탭 전환(개선 7) — MenuCore.markTabSwitch() 로 탭 클릭임을 표시하면 '열림' 소리를 건너뛰고,
//       같은 화면 객체를 다시 쓰므로(캐시) 닫혔다 다시 열리며 깜빡이지 않는다.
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
  // 1. 색 — 창 틀/독(C · Menu_Client 와 같은 값) + 스킬 본문(JC: 밝은 베이지/회색 + 올리브)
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
  // life_parchment/icons.png — 48x48 셀 · 8열 x 5행
  //   skill = (288,192) 빈 칸에 새로 그린 금테 남보라 마력 별 문장 (2026-12-22)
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
  // 한 줄에 넘치면 글자 크기를 살짝 줄여 끝까지 보여 준다(최소 배율 아래면 말줄임)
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
  function wrapText(font, text, maxW) {
    var s = String(text === undefined || text === null ? '' : text)
    var out = []
    var lines = s.split('\n')
    for (var i = 0; i < lines.length; i++) {
      var cur = ''
      var ln = lines[i]
      for (var j = 0; j < ln.length; j++) {
        var ch = ln.charAt(j)
        if (strW(font, cur + ch) > maxW && cur.length > 0) { out.push(cur); cur = ch } else cur += ch
      }
      out.push(cur)
    }
    return out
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
  // ══════════════════════════════════════════════════════════════
  var FileCls = null
  try { FileCls = Java.loadClass('java.io.File') } catch (eF0) { FileCls = null }
  var FilesCls = null
  try { FilesCls = Java.loadClass('java.nio.file.Files') } catch (eF1) { FilesCls = null }
  var PathsCls = null
  try { PathsCls = Java.loadClass('java.nio.file.Paths') } catch (eF2) { PathsCls = null }
  var CharsetsCls = null
  try { CharsetsCls = Java.loadClass('java.nio.charset.StandardCharsets') } catch (eF3) { CharsetsCls = null }

  // 저장 트리 9종 — default(공통 기본) + 4직업 × 2전직 = 8트리
  //   암살자(단도)/쌍검사(쌍도) · 수호기사(검방)/광전사(대검) · 레인저(단궁)/저격수(장궁) · 원소술사(지팡이)/성직자(마도서)
  //   현재 UI 가 편집 중인 트리만 `slots` 가 가리킨다(전환 시 slots = trees[treeKey]).
  function freshTrees() {
    return {
      'default': ST.defaultSlots(),
      rogue_single: ST.defaultSlots(),
      rogue_dual: ST.defaultSlots(),
      warrior_shield: ST.defaultSlots(),
      warrior_greatsword: ST.defaultSlots(),
      archer_shortbow: ST.defaultSlots(),
      archer_longbow: ST.defaultSlots(),
      mage_staff: ST.defaultSlots(),
      mage_tome: ST.defaultSlots()
    }
  }
  var TREE_DEFAULT = ST.TREE_DEFAULT || 'default'
  var TREE_SINGLE = ST.TREE_SINGLE || 'rogue_single'
  var TREE_DUAL = ST.TREE_DUAL || 'rogue_dual'
  var TREE_SHIELD = ST.TREE_SHIELD || 'warrior_shield'
  var TREE_GREATSWORD = ST.TREE_GREATSWORD || 'warrior_greatsword'
  var TREE_ARCHER_SHORT = ST.TREE_ARCHER_SHORT || 'archer_shortbow'
  var TREE_ARCHER_LONG = ST.TREE_ARCHER_LONG || 'archer_longbow'
  var TREE_MAGE_STAFF = ST.TREE_MAGE_STAFF || 'mage_staff'
  var TREE_MAGE_TOME = ST.TREE_MAGE_TOME || 'mage_tome'
  var EXTRA_TREE_KEYS = [TREE_SINGLE, TREE_DUAL, TREE_SHIELD, TREE_GREATSWORD, TREE_ARCHER_SHORT, TREE_ARCHER_LONG,
    TREE_MAGE_STAFF, TREE_MAGE_TOME]
  var trees = freshTrees()
  var activeTreeKey = TREE_DEFAULT
  var rogueViewStyle = ''          // '' = 현재 자세 자동 · 'single'/'dual' = 유저가 탭으로 고른 견본
  var warriorViewStyle = ''        // '' = 현재 자세 자동 · 'shield'/'greatsword' = 유저가 탭으로 고른 견본
  var archerViewStyle = ''         // '' = 현재 자세 자동 · 'shortbow'/'longbow' = 유저가 탭으로 고른 견본
  var mageViewStyle = ''           // '' = 현재 자세 자동 · 'staff'/'tome' = 유저가 탭으로 고른 견본
  var slots = trees[TREE_DEFAULT]
  var captureSlot = 0
  var captureWarnSlot = 0
  var captureWarnUntil = 0
  // 스킬 초기화(스킬 초기화권) — 2단계 확인 모달 · 결과 안내 (2026-12-24)
  var resetModalOpen = false
  var resetBusy = false
  var resetNotice = ''
  var resetNoticeOk = true
  var resetNoticeUntil = 0
  var cfgLoaded = false
  var cfgWarned = false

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
  function slotKeyType(slot) {
    var i = slotIndex(slot)
    return i >= 0 ? String(slots[i].keyType || '') : ''
  }
  function slotKeyCode(slot) {
    var i = slotIndex(slot)
    return i >= 0 ? (Number(slots[i].keyCode) || 0) : 0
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
    var out = ['{', '  "version": ' + ST.CFG_VERSION + ',']
    var i, k, tk, rows
    out.push('  "slots": [')
    rows = serializeSlotRows(trees[TREE_DEFAULT], '    ')
    for (i = 0; i < rows.length; i++) out.push(rows[i])
    out.push('  ],')
    out.push('  "trees": {')
    for (k = 0; k < EXTRA_TREE_KEYS.length; k++) {
      tk = EXTRA_TREE_KEYS[k]
      out.push('    "' + tk + '": [')
      rows = serializeSlotRows(trees[tk], '      ')
      for (i = 0; i < rows.length; i++) out.push(rows[i])
      out.push(k < EXTRA_TREE_KEYS.length - 1 ? '    ],' : '    ]')
    }
    out.push('  }')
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
  // 예전 저장 파일(슬롯 하나뿐)에서 도적 단도/쌍도 트리를 만들어 준다 — 같은 키 세팅을 두 트리에 복사
  //   (스킬 id 는 각 트리에 맞는 id 로 바꿈: backstab → 단도 backstab / 쌍도 backstab_dual)
  function mapRogueTreeFrom(sourceSlots, style) {
    var out = ST.defaultSlots()
    var RS = (typeof global !== 'undefined' && global) ? global.RpgRogueStyle : null
    var i, src, dst, id, mapped
    for (i = 0; i < out.length && i < sourceSlots.length; i++) {
      src = sourceSlots[i]
      dst = out[i]
      if (!src || !src.skill) continue
      id = String(src.skill)
      mapped = ''
      if (RS && typeof RS.isRogueSkillId === 'function' && RS.isRogueSkillId(id)) {
        mapped = RS.idFor(RS.baseIdOf(id), style)
      }
      if (!mapped) continue
      dst.skill = mapped
      dst.keyType = src.keyType
      dst.keyCode = src.keyCode
      dst.keyLabel = src.keyLabel
    }
    return out
  }
  // 예전 저장 파일(슬롯 하나뿐)에서 전사 검방/대검 트리를 만들어 준다 — 같은 키 세팅을 두 트리에 복사
  //   (스킬 id 는 각 트리에 맞는 id 로 바꿈: shield_rush → 검방 shield_rush / 대검 shield_rush_greatsword)
  function mapWarriorTreeFrom(sourceSlots, style) {
    var out = ST.defaultSlots()
    var WS = (typeof global !== 'undefined' && global) ? global.RpgWarriorStyle : null
    var i, src, dst, id, mapped
    for (i = 0; i < out.length && i < sourceSlots.length; i++) {
      src = sourceSlots[i]
      dst = out[i]
      if (!src || !src.skill) continue
      id = String(src.skill)
      mapped = ''
      if (WS && typeof WS.isWarriorSkillId === 'function' && WS.isWarriorSkillId(id)) {
        mapped = WS.idFor(WS.baseIdOf(id), style)
      }
      if (!mapped) continue
      dst.skill = mapped
      dst.keyType = src.keyType
      dst.keyCode = src.keyCode
      dst.keyLabel = src.keyLabel
    }
    return out
  }
  // 예전 저장 파일(슬롯 하나뿐)에서 궁수 단궁/장궁 트리를 만들어 준다 — 같은 키 세팅을 두 트리에 복사
  //   (스킬 id 는 각 트리에 맞는 id 로 바꿈: pierce_shot → 단궁 pierce_shot / 장궁 pierce_shot_longbow)
  function mapArcherTreeFrom(sourceSlots, style) {
    var out = ST.defaultSlots()
    var AS = (typeof global !== 'undefined' && global) ? global.RpgArcherStyle : null
    var i, src, dst, id, mapped
    for (i = 0; i < out.length && i < sourceSlots.length; i++) {
      src = sourceSlots[i]
      dst = out[i]
      if (!src || !src.skill) continue
      id = String(src.skill)
      mapped = ''
      if (AS && typeof AS.isArcherSkillId === 'function' && AS.isArcherSkillId(id)) {
        mapped = AS.idFor(AS.baseIdOf(id), style)
      }
      if (!mapped) continue
      dst.skill = mapped
      dst.keyType = src.keyType
      dst.keyCode = src.keyCode
      dst.keyLabel = src.keyLabel
    }
    return out
  }
  // 예전 저장 파일(슬롯 하나뿐)에서 법사 원소술사(지팡이)/성직자(마도서) 트리를 만들어 준다 — 같은 키 세팅을 두 트리에 복사
  //   지팡이: fireball → fireball (원소술사)
  //   마도서: 성직자 전직이 생기면서 옛 마도서 단일 폭딜 id 를 성직자 스킬 id 로 옮긴다
  //          (fireball→heal_field · lightning→barrier · frost_lance→pure_talisman · meteor_fall→spirit_totem · thunder_storm→immortal_palace)
  var MAGE_TOME_LEGACY = {
    fireball: 'heal_field', lightning: 'barrier', frost_lance: 'pure_talisman',
    meteor_fall: 'spirit_totem', thunder_storm: 'immortal_palace',
    fireball_tome: 'heal_field', lightning_tome: 'barrier', frost_lance_tome: 'pure_talisman',
    meteor_fall_tome: 'spirit_totem', thunder_storm_tome: 'immortal_palace'
  }
  function mapMageTreeFrom(sourceSlots, style) {
    var out = ST.defaultSlots()
    var MS = (typeof global !== 'undefined' && global) ? global.RpgMageStyle : null
    var i, src, dst, id, mapped
    for (i = 0; i < out.length && i < sourceSlots.length; i++) {
      src = sourceSlots[i]
      dst = out[i]
      if (!src || !src.skill) continue
      id = String(src.skill)
      mapped = ''
      if (style === 'tome') {
        if (MAGE_TOME_LEGACY[id]) mapped = MAGE_TOME_LEGACY[id]
        else if (MS && typeof MS.isPriestSkillId === 'function' && MS.isPriestSkillId(id)) mapped = id
      } else if (MS && typeof MS.isMageStyleSkillId === 'function' && MS.isMageStyleSkillId(id) && MS.baseIdOf(id).indexOf('_tome') < 0) {
        mapped = MS.idFor(MS.baseIdOf(id), 'staff')
      }
      if (!mapped) continue
      dst.skill = mapped
      dst.keyType = src.keyType
      dst.keyCode = src.keyCode
      dst.keyLabel = src.keyLabel
    }
    return out
  }
  function applyCfgText(text) {
    var data = null
    try { data = JSON.parse(String(text)) } catch (e0) { data = null }
    if (!data) return false
    var arr = null
    try { arr = data.slots } catch (e1) { arr = null }
    var tr = null
    try { tr = data.trees } catch (e2) { tr = null }
    if ((!arr || !arr.length) && !tr) return false
    var nextDefault = parseSlotArray(arr)
    var nextSingle = null
    var nextDual = null
    var nextShield = null
    var nextGsword = null
    var nextAShort = null
    var nextALong = null
    var nextStaff = null
    var nextTome = null
    if (tr) {
      if (tr.rogue_single && tr.rogue_single.length) nextSingle = parseSlotArray(tr.rogue_single)
      if (tr.rogue_dual && tr.rogue_dual.length) nextDual = parseSlotArray(tr.rogue_dual)
      if (tr.warrior_shield && tr.warrior_shield.length) nextShield = parseSlotArray(tr.warrior_shield)
      if (tr.warrior_greatsword && tr.warrior_greatsword.length) nextGsword = parseSlotArray(tr.warrior_greatsword)
      if (tr.archer_shortbow && tr.archer_shortbow.length) nextAShort = parseSlotArray(tr.archer_shortbow)
      if (tr.archer_longbow && tr.archer_longbow.length) nextALong = parseSlotArray(tr.archer_longbow)
      if (tr.mage_staff && tr.mage_staff.length) nextStaff = parseSlotArray(tr.mage_staff)
      if (tr.mage_tome && tr.mage_tome.length) nextTome = parseSlotArray(tr.mage_tome)
      // 옛 도사 트리 저장은 버린다 — 부적 스킬 키는 옛 mage_tome 이 없을 때 default 매핑으로 살아난다
    }
    if (!nextSingle) nextSingle = mapRogueTreeFrom(nextDefault, 'single')
    if (!nextDual) nextDual = mapRogueTreeFrom(nextDefault, 'dual')
    if (!nextShield) nextShield = mapWarriorTreeFrom(nextDefault, 'shield')
    if (!nextGsword) nextGsword = mapWarriorTreeFrom(nextDefault, 'greatsword')
    if (!nextAShort) nextAShort = mapArcherTreeFrom(nextDefault, 'shortbow')
    if (!nextALong) nextALong = mapArcherTreeFrom(nextDefault, 'longbow')
    if (!nextStaff) nextStaff = mapMageTreeFrom(nextDefault, 'staff')
    if (!nextTome) nextTome = mapMageTreeFrom(nextDefault, 'tome')
    var nt = {}
    nt[TREE_DEFAULT] = nextDefault
    nt[TREE_SINGLE] = nextSingle
    nt[TREE_DUAL] = nextDual
    nt[TREE_SHIELD] = nextShield
    nt[TREE_GREATSWORD] = nextGsword
    nt[TREE_ARCHER_SHORT] = nextAShort
    nt[TREE_ARCHER_LONG] = nextALong
    nt[TREE_MAGE_STAFF] = nextStaff
    nt[TREE_MAGE_TOME] = nextTome
    trees = nt
    if (!trees[activeTreeKey]) activeTreeKey = TREE_DEFAULT
    slots = trees[activeTreeKey]
    return true
  }
  function loadCfg() {
    trees = freshTrees()
    if (!trees[activeTreeKey]) activeTreeKey = TREE_DEFAULT
    slots = trees[activeTreeKey]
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

  // ── 슬롯 조작 ──────────────────────────────────────────────────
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
    // RRPG 전용 물약 키 1·2(GLFW 49·50)는 스킬 단축키로 지정할 수 없다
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
  // 모든 트리의 스킬 슬롯·단축키 비우기 — 스킬 초기화 성공(또는 직업 초기화 성공) 때 클라가 부른다
  function clearAllBindings() {
    var keys = [TREE_DEFAULT, TREE_SINGLE, TREE_DUAL, TREE_SHIELD, TREE_GREATSWORD,
      TREE_ARCHER_SHORT, TREE_ARCHER_LONG, TREE_MAGE_STAFF, TREE_MAGE_TOME]
    for (var i = 0; i < keys.length; i++) trees[keys[i]] = ST.defaultSlots()
    slots = trees[activeTreeKey] || trees[TREE_DEFAULT]
    cancelCapture()
    saveCfg()
    return true
  }
  function countEquippedSlots() {
    var keys = [TREE_DEFAULT, TREE_SINGLE, TREE_DUAL, TREE_SHIELD, TREE_GREATSWORD,
      TREE_ARCHER_SHORT, TREE_ARCHER_LONG, TREE_MAGE_STAFF, TREE_MAGE_TOME]
    var n = 0
    for (var i = 0; i < keys.length; i++) {
      var arr = trees[keys[i]] || []
      for (var j = 0; j < arr.length; j++) if (arr[j] && arr[j].skill) n++
    }
    return n
  }
  function slotsSnapshot(treeId) {
    var arr = slots
    if (treeId) {
      var tk = String(treeId)
      if (trees[tk]) arr = trees[tk]
    }
    var out = []
    for (var i = 0; i < arr.length; i++) out.push(ST.cloneSlot(arr[i]))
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

  // 본문 좌표 — 직업 스킬 5종(Lv.1·5·10·20·30) 카드 5장 + 슬롯 5칸 (2026-12-22 상위 스킬 15종)
  var BX = 60, BY = 46, BW = 534, BH = 246
  var LX = 68, LW = 284
  var RX = 360, RW = 226
  var CARD_Y0 = 92, CARD_H = 36, CARD_GAP = 3
  var JOB_Y = 50, JOB_H = 38
  var SLOT_Y0 = 66, SLOT_H = 35, SLOT_GAP = 1
  // 도적 단도/쌍도 스킬트리 배치 — 직업 띠를 28px 로 줄이고 탭·5노드 트리 카드를 넣는다
  var ROGUE_JOB_Y = 50, ROGUE_JOB_H = 28
  var ROGUE_TAB_Y = 80, ROGUE_TAB_H = 14, ROGUE_TAB_W = 96, ROGUE_TAB_GAP = 4
  var ROGUE_CARD_Y0 = 96, ROGUE_CARD_H = 36, ROGUE_CARD_GAP = 3
  // 법사 지팡이/마도서 스킬트리 배치 — 같은 5노드 트리 틀에 [지팡이 트리] [마도서 트리] 탭
  var MAGE_JOB_Y = 50, MAGE_JOB_H = 28
  var MAGE_TAB_Y = 80, MAGE_TAB_H = 14, MAGE_TAB_W = 96, MAGE_TAB_GAP = 4
  var MAGE_CARD_Y0 = 96, MAGE_CARD_H = 36, MAGE_CARD_GAP = 3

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
  function rpgRequestSync() {
    var now = nowMs()
    if (now - lastSyncAt < 2000) return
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
  function skillsOfJob(jobId, style) {
    var S = gObj('RpgSkill')
    if (!S || typeof S.forJob !== 'function') return []
    try { var l = S.forJob(jobId, style); return l || [] } catch (e) { return [] }
  }
  // 도적 현재 무기 자세 — RpgRogueStyle_Shared_v1.js 단일 출처(읽기 전용)
  function rogueStanceNow() {
    var RS = gObj('RpgRogueStyle')
    if (RS && typeof RS.styleOfPlayer === 'function') {
      try { return String(RS.styleOfPlayer(mc ? mc.player : null) || 'single') } catch (e0) {}
    }
    return 'single'
  }
  // 전사 현재 무기 자세 — RpgWarriorStyle_Shared_v1.js 단일 출처(읽기 전용)
  function warriorStanceNow() {
    var WS = gObj('RpgWarriorStyle')
    if (WS && typeof WS.styleOfPlayer === 'function') {
      try { return String(WS.styleOfPlayer(mc ? mc.player : null) || 'shield') } catch (eW0) {}
    }
    return 'shield'
  }
  // 궁수 현재 활 자세 — RpgArcherStyle_Shared_v1.js 단일 출처(읽기 전용)
  function archerStanceNow() {
    var AS = gObj('RpgArcherStyle')
    if (AS && typeof AS.styleOfPlayer === 'function') {
      try { return String(AS.styleOfPlayer(mc ? mc.player : null) || 'longbow') } catch (eA0) {}
    }
    return 'longbow'
  }
  // 법사 현재 무기 자세 — RpgMageStyle_Shared_v1.js 단일 출처(읽기 전용)
  function mageStanceNow() {
    var MS = gObj('RpgMageStyle')
    if (MS && typeof MS.styleOfPlayer === 'function') {
      try { return String(MS.styleOfPlayer(mc ? mc.player : null) || 'staff') } catch (eM0) {}
    }
    return 'staff'
  }
  function skillById(id) {
    var S = gObj('RpgSkill')
    if (!S || typeof S.byId !== 'function') return null
    try { return S.byId(String(id || '')) } catch (e) { return null }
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
  function estimateOf(skill, st) {
    if (!skill) return NaN
    var S = gObj('RpgSkill')
    if (!S || typeof S.skillPower !== 'function') return NaN
    var atk = playerAttack()
    if (!isFinite(atk)) return NaN
    var fix = 0
    try { fix = Number(S.weaponFixOf(skill.job)) || 0 } catch (e1) {}
    var bonus = 0 // 이중 반영 제거 — 스탯은 최종 공격력에만 반영된다
    var spent = skill.manaCost > 0 ? skill.manaCost : 0
    var v = NaN
    try { v = Number(S.skillPower(skill.job, atk + fix, bonus, skill.coef, spent, skill.manaPower)) } catch (e3) {}
    return v
  }
  function estText(skill, st) {
    if (!skill) return ''
    if (skill.id === 'barrier') {
      return '받는 피해 -' + Math.round((Number(skill.reduce) || 0) * 100) + '% · ' + Math.round((Number(skill.durationTicks) || 0) / 20) + '초'
    }
    if (skill.id === 'iron_roar') return '저항 I · 흡수 I · ' + Math.round((Number(skill.durationTicks) || 200) / 20) + '초'
    if (skill.id === 'iron_roar_greatsword') return '힘 I · 화염 폭발 · ' + Math.round((Number(skill.durationTicks) || 200) / 20) + '초'
    if (skill.id === 'lava_cleave') return '반경 ' + skill.radius + '칸 · 저항 II·흡수 II ' + Math.round((Number(skill.durationTicks) || 160) / 20) + '초'
    if (skill.id === 'earth_shatter') return '둔화 II 3초 · 4초 저항'
    // 도적 단도 / 쌍도 — 서로 다른 버프·타수 안내
    if (skill.id === 'smoke_veil') return '이속 II · 저항 I · ' + Math.round((Number(skill.durationTicks) || 120) / 20) + '초'
    if (skill.id === 'smoke_veil_dual') return '공속 +' + (Number(skill.attackSpeedAdd) || 0.6) + ' · 이속 I · ' + Math.round((Number(skill.durationTicks) || 120) / 20) + '초'
    if (skill.id === 'shadow_step') return '이동 ' + skill.range + '칸 · 다음 일격 +' + Math.round((Number(skill.ambushCoef) || 0.9) * 100) + '%'
    if (skill.id === 'shadow_step_dual') return '대시 ' + skill.range + '칸 · 경로 베기 ' + Math.round((Number(skill.coef) || 0) * 100) + '%'
    // 성직자(마도서) — 힐·결계·정화
    var v = estimateOf(skill, st)
    if (skill.id === 'heal_field' && isFinite(v) && v > 0) return '예상 회복 ' + v.toFixed(1)
    if (skill.id === 'barrier') return '받는 피해 -' + Math.round((Number(skill.reduce) || 0) * 100) + '% · ' + Math.round((Number(skill.durationTicks) || 0) / 20) + '초'
    if (skill.id === 'pure_talisman' && isFinite(v) && v > 0) return '3연사 합 ' + (v * 3).toFixed(1)
    if (skill.id === 'immortal_palace' && isFinite(v) && v > 0) return '예상 회복 ' + v.toFixed(1)
    if (skill.id === 'spirit_totem' && isFinite(v) && v > 0) return '초당 피해 ' + (v / Math.max(1, Math.floor((Number(skill.durationTicks) || 160) / Math.max(10, Number(skill.tickIntervalTicks) || 20)))).toFixed(1)
    if (!isFinite(v) || !(v > 0)) return ''
    if (skill.id === 'backstab') return '배후 추가 피해 ' + v.toFixed(1)
    if (skill.id === 'backstab_dual') return '2타 합 ' + (v * 2).toFixed(1)
    if (skill.id === 'venom_flurry') return '맹독 5초 · 예상 ' + v.toFixed(1)
    if (skill.id === 'venom_flurry_dual') return '4타 합 ' + (v * 4).toFixed(1)
    if (skill.id === 'abyss_exec') return '단일 예상 ' + v.toFixed(1)
    if (skill.id === 'abyss_exec_dual') return '3타 합 ' + (v * 3).toFixed(1)
    // 궁수 단궁 / 장궁 — 서로 다른 타수·기동·포격 안내
    if (skill.id === 'pierce_shot') return '2타 합 ' + (v * 2).toFixed(1)
    if (skill.id === 'pierce_shot_longbow') return '관통 1타 ' + v.toFixed(1)
    if (skill.id === 'multi_shot') return '5갈래 최대 ' + (v * 5).toFixed(1)
    if (skill.id === 'multi_shot_longbow') return '2발 합 ' + (v * 2).toFixed(1)
    if (skill.id === 'gale_rain') return '3파도 합 ' + (v * 3).toFixed(1)
    if (skill.id === 'gale_rain_longbow') return '포격 ' + v.toFixed(1)
    if (skill.id === 'vine_snare') return '덫 ' + v.toFixed(1) + ' · 이속 II 3초'
    if (skill.id === 'vine_snare_longbow') return '속박 ' + v.toFixed(1) + ' · 둔화 III 4초'
    if (skill.id === 'star_meteor') return '2연속 합 ' + (v * 2).toFixed(1)
    if (skill.id === 'star_meteor_longbow') return '관통 ' + v.toFixed(1) + ' + 확산 ' + (v * 1.3 / 2.1).toFixed(1)
    return '예상 피해 ' + v.toFixed(1)
  }

  // ══════════════════════════════════════════════════════════════
  // 8. 공용 그리기 — 창 · 8탭 독 · 머리띠 (Menu_Client 와 같은 모양)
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
    var stHead = null
    try { stHead = rpgState() } catch (eHead) { stHead = null }
    var headSub = (stHead && stHead.job === 'rogue')
      ? '· 도적 전직 [암살자/쌍검사] · 슬롯 5칸 · RRPG 전용 단축키'
      : ((stHead && stHead.job === 'warrior')
        ? '· 전사 전직 [수호기사/광전사] · 슬롯 5칸 · RRPG 전용 단축키'
        : ((stHead && stHead.job === 'archer')
          ? '· 궁수 전직 [레인저/저격수] · 슬롯 5칸 · RRPG 전용 단축키'
          : ((stHead && stHead.job === 'mage')
            ? '· 법사 전직 [원소술사/성직자] · 슬롯 5칸 · RRPG 전용 단축키'
            : '· 직업 스킬 5종 · 슬롯 · RRPG 전용 단축키')))
    drawStr(g, font, headSub, Math.round(WX + 36 + tw + 8), 16, C.inkSoft, false)
    // 2026-12-22 법사 전용 안내 — 스킬 키로 선택(프라이밍) → 우클릭 캐스팅 발동
    if (stHead && stHead.job === 'mage') {
      var mhint = '원소술사: 키 선택 → 우클릭 캐스팅 · 성직자: 키 즉시 발동'
      var mhw = strW(font, mhint)
      if (mhw > WW - 190) mhw = WW - 190
      drawStr(g, font, mhint, Math.round(WX + WW - 34 - strW(font, mhint)), 16, JC.sageDeep, false)
    }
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
  // 9. 본문 — 직업 요약 · 스킬 카드 2장 · 슬롯 2칸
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
    if (!txIcon(g, 'skill', x + 8, y + 9, 20)) fillRect(g, x + 12, y + 13, 12, 12, JC.sage)
    var job = (st && st.job) ? rpgJob(st.job) : null
    var level = st ? (Number(st.level) || 1) : 1
    var title = job ? job.label : '직업 없음'
    drawTextScaled(g, font, title, x + 34, y + 5, 1.25, JC.ink, false)
    var tw = strW(font, title) * 1.25
    drawStr(g, font, 'Lv.' + level, Math.round(x + 34 + tw + 8), y + 9, JC.sageDeep, false)
    var right = ''
    if (job) right = job.role
    if (st && st.manaMax > 0) {
      var manaTxt = '마나 ' + Math.floor(Number(st.mana) || 0) + ' / ' + Math.floor(Number(st.manaMax) || 0)
      right = (job && strW(font, manaTxt + ' · ' + job.role) <= 146) ? (manaTxt + ' · ' + job.role) : manaTxt
    }
    if (right) drawRightStr(g, font, fit(font, right, 146), x + w - 8, y + 9, JC.inkSoft, false)
    var sub = job ? ('패시브: ' + job.passive) : '능력치 탭에서 직업을 선택하면 스킬 5종이 열려요'
    if (job) drawFitLine(g, font, sub, x + 34, y + 23, w - 42, JC.inkSoft, 0.82)
    else drawStr(g, font, fit(font, sub, w - 42), x + 34, y + 23, JC.inkFaint, false)
  }

  var TIER_SLOT_LV = [1, 5, 10, 20, 30]
  function drawSkillCard(g, font, mx, my, pushClick, st, idx, topY) {
    var x = LX, y = topY, w = LW, h = CARD_H
    var job = (st && st.job) ? rpgJob(st.job) : null
    var list = job ? skillsOfJob(job.id) : []
    var sk = list.length > idx ? list[idx] : null
    roundRect(g, x, y, w, h, 4, JC.card, JC.line)
    fillRect(g, x + 5, y + 1, w - 10, 1, JC.hiLine)
    if (!sk) {
      var lvTag = TIER_SLOT_LV[idx] || 1
      var msg = job ? (job.label + '의 Lv.' + lvTag + ' 스킬 정보를 찾지 못했어요')
        : '직업을 선택하면 이 직업의 스킬 5종이 여기에 표시돼요'
      drawStr(g, font, fit(font, msg, w - 24), x + 12, y + 13, JC.inkFaint, false)
      return
    }
    var level = st ? (Number(st.level) || 1) : 1
    var unlocked = level >= sk.unlock
    // 왼쪽 작은 아이콘 상자
    roundRect(g, x + 6, y + 8, 20, 20, 3, unlocked ? JC.paper : JC.cardHi, JC.line)
    if (!txIcon(g, 'skill', x + 9, y + 11, 14)) fillRect(g, x + 12, y + 14, 8, 8, JC.sage)
    // 이름 + 해금 배지
    drawTextScaled(g, font, sk.name, x + 30, y + 3, 1.15, unlocked ? JC.ink : JC.inkFaint, false)
    drawRightStr(g, font, unlocked ? ('Lv.' + sk.unlock + ' 해금') : ('Lv.' + sk.unlock + ' 잠김'),
      x + w - 8, y + 5, unlocked ? JC.sageDeep : JC.red, false)
    // 정보 줄 — 발동 방식 · 쿨타임 · 마나 · 계수 · 범위
    var info = String(sk.triggerShort || '') + ' · 쿨 ' + sk.cooldownSec + '초 · ' + (sk.manaCost > 0 ? ('마나 ' + sk.manaCost) : '마나 없음') +
      ' · ' + (sk.coef > 0 ? ('계수 ' + Math.round(sk.coef * 100) + '%') : '계수 —')
    if (sk.radius > 0) info += ' · 반경 ' + sk.radius
    else if (sk.range > 0) info += ' · 사거리 ' + sk.range
    if (sk.ult) info += ' · 궁극기'
    drawFitLine(g, font, info, x + 30, y + 16, w - 38, unlocked ? JC.inkSoft : JC.inkFaint, 0.7)
    // 슬롯 버튼 5개 — 작은 번호 버튼 (장착된 슬롯은 ✓ + 올리브)
    var capW = strW(font, '슬롯')
    drawStr(g, font, '슬롯', x + 30, y + 26, JC.inkFaint, false)
    var bw = 22, bh = 11, gap = 2, bx0 = x + 30 + capW + 4
    var s
    for (s = 1; s <= ST.SLOT_COUNT; s++) {
      var bx = bx0 + (s - 1) * (bw + gap)
      var by = y + 24
      var equipped = slotSkill(s) === sk.id
      var hov = unlocked && hit(mx, my, bx, by, bw, bh)
      roundRect(g, bx, by, bw, bh, 2,
        equipped ? (hov ? JC.sageHi : JC.sage) : (unlocked ? (hov ? JC.paper : JC.cardHi) : JC.cardHi),
        equipped ? JC.sageDk : (unlocked ? JC.line : JC.lineSoft))
      drawCenterStr(g, font, equipped ? ('✓' + s) : String(s), bx + bw / 2, by + 2,
        equipped ? JC.cream : (unlocked ? JC.ink : JC.inkFaint), false)
      if (unlocked && pushClick) pushClick(bx, by, bw, bh, 'sk:equip:' + s + ':' + sk.id)
    }
    // 예상 피해/회복 — 버튼 오른쪽 남은 자리
    var est = unlocked ? estText(sk, st) : ('Lv.' + sk.unlock + ' 해금 후 사용 가능')
    var estX = bx0 + ST.SLOT_COUNT * (bw + gap) + 3
    var estW = x + w - 6 - estX
    if (est && estW > 24) drawFitLine(g, font, est, estX, y + 26, estW, unlocked ? JC.sageDeep : JC.inkFaint, 0.62)
  }

  // ── 도적 전용 — 현재 자세 띠 · [단도 트리]/[쌍도 트리] 탭 · 5노드 연결 트리 ──
  function drawJobStripRogue(g, font, st, stance) {
    var x = LX, y = ROGUE_JOB_Y, w = LW, h = ROGUE_JOB_H
    roundRect(g, x, y, w, h, 5, JC.cardHi, JC.line)
    fillRect(g, x + 5, y + 1, w - 10, 1, JC.hiLine)
    if (!txIcon(g, 'skill', x + 7, y + 6, 16)) fillRect(g, x + 10, y + 9, 10, 10, JC.sage)
    var job = (st && st.job) ? rpgJob(st.job) : null
    var level = st ? (Number(st.level) || 1) : 1
    var title = job ? job.label : '도적'
    drawTextScaled(g, font, title, x + 27, y + 4, 1.15, JC.ink, false)
    var tw = strW(font, title) * 1.15
    drawStr(g, font, 'Lv.' + level, Math.round(x + 27 + tw + 6), y + 8, JC.sageDeep, false)
    // 현재 자세 배지 — 무기를 바꾸면 즉시 바뀐다
    var slabel = '전직: ' + ((stance === 'dual') ? '쌍검사' : '암살자')
    var sbw = strW(font, slabel) + 12
    var sbx = x + w - sbw - 5
    var sbg = (stance === 'dual') ? JC.sageDeep : (0xFF7A2433 | 0)
    var sbe = (stance === 'dual') ? JC.sageDk : (0xFF4A1520 | 0)
    roundRect(g, sbx, y + 5, sbw, 14, 3, sbg, sbe)
    drawCenterStr(g, font, slabel, sbx + sbw / 2, y + 8, JC.cream, false)
    // 아래줄 — 패시브 + 마나
    var sub = job ? ('패시브: ' + job.passive) : '도적 스킬트리'
    var manaTxt = ''
    if (st && st.manaMax > 0) manaTxt = '마나 ' + Math.floor(Number(st.mana) || 0) + ' / ' + Math.floor(Number(st.manaMax) || 0)
    var mw = manaTxt ? strW(font, manaTxt) : 0
    if (manaTxt) drawRightStr(g, font, manaTxt, x + w - 8, y + 16, JC.inkSoft, false)
    var subW = w - 35 - (mw > 0 ? (mw + 8) : 0)
    if (subW > 30) drawFitLine(g, font, sub, x + 27, y + 16, subW, JC.inkSoft, 0.7)
  }
  function drawRogueTreeTabs(g, font, mx, my, pushClick, viewStyle) {
    var defs = [
      { style: 'single', label: '암살자 트리' },
      { style: 'dual', label: '쌍검사 트리' }
    ]
    var i, tx, ty, sel, hov
    for (i = 0; i < defs.length; i++) {
      tx = LX + i * (ROGUE_TAB_W + ROGUE_TAB_GAP)
      ty = ROGUE_TAB_Y
      sel = (String(viewStyle) === defs[i].style)
      hov = !sel && hit(mx, my, tx, ty, ROGUE_TAB_W, ROGUE_TAB_H)
      roundRect(g, tx, ty, ROGUE_TAB_W, ROGUE_TAB_H, 3, sel ? JC.sage : (hov ? JC.paper : JC.cardHi), sel ? JC.sageDk : JC.line)
      if (sel) fillRect(g, tx + 4, ty + 1, ROGUE_TAB_W - 8, 1, (0x44FFF9EC | 0))
      drawCenterStr(g, font, defs[i].label, tx + ROGUE_TAB_W / 2, ty + 3, sel ? JC.cream : (hov ? JC.ink : JC.inkSoft), false)
      if (!sel && pushClick) pushClick(tx, ty, ROGUE_TAB_W, ROGUE_TAB_H, 'tree:' + defs[i].style)
    }
    var hint = (String(viewStyle) === 'dual') ? '쌍검사 · 쌍도 스킬 5노드' : '암살자 · 단도 스킬 5노드'
    drawRightStr(g, font, hint, LX + LW, ROGUE_TAB_Y + 3, JC.inkFaint, false)
  }
  function drawSkillTreeCard(g, font, mx, my, pushClick, st, sk, idx, topY, jobLabel) {
    var x = LX, y = topY, w = LW, h = ROGUE_CARD_H
    var level = st ? (Number(st.level) || 1) : 1
    roundRect(g, x, y, w, h, 4, JC.card, JC.line)
    fillRect(g, x + 5, y + 1, w - 10, 1, JC.hiLine)
    var lvTag = TIER_SLOT_LV[idx] || 1
    if (!sk) {
      drawStr(g, font, fit(font, String(jobLabel || '도적') + ' Lv.' + lvTag + ' 스킬 정보를 찾지 못했어요', w - 24), x + 12, y + 13, JC.inkFaint, false)
      return
    }
    var unlocked = level >= sk.unlock
    // 노드 아이콘 상자
    roundRect(g, x + 6, y + 8, 20, 20, 3, unlocked ? JC.paper : JC.cardHi, unlocked ? JC.sage : JC.lineSoft)
    if (!txIcon(g, 'skill', x + 9, y + 11, 14)) fillRect(g, x + 12, y + 14, 8, 8, JC.sage)
    // 이름 + 해금 배지
    drawTextScaled(g, font, String(sk.name || ''), x + 30, y + 3, 1.15, unlocked ? JC.ink : JC.inkFaint, false)
    drawRightStr(g, font, unlocked ? ('Lv.' + sk.unlock + ' 해금') : ('Lv.' + sk.unlock + ' 잠김'),
      x + w - 8, y + 5, unlocked ? JC.sageDeep : JC.red, false)
    // 설명 줄 — 효과 요약 + (법사는 캐스팅 시간) + 쿨타임 · 마나
    var desc = String(sk.effectShort || sk.triggerShort || '') + ' · 쿨 ' + sk.cooldownSec + '초 · ' +
      (sk.manaCost > 0 ? ('마나 ' + sk.manaCost) : '마나 없음')
    if (Number(sk.castMs) > 0) {
      // 법사(캐스팅 스킬) — 카드 폭이 좁아 「캐스팅 시간 · 효과 요약」만 표시(효과 앞의 중복 이름은 뺀다)
      var es0 = String(sk.effectShort || '')
      var nm0 = String(sk.name || '')
      if (nm0 && es0.indexOf(nm0 + ' · ') === 0) es0 = es0.substring(nm0.length + 3)
      desc = '캐스팅 ' + (Number(sk.castMs) / 1000).toFixed(2) + '초 · ' + (es0 || nm0)
      drawFitLine(g, font, desc, x + 30, y + 15, w - 38, unlocked ? JC.inkSoft : JC.inkFaint, 0.72)
    } else {
      drawFitLine(g, font, desc, x + 30, y + 15, w - 38, unlocked ? JC.inkSoft : JC.inkFaint, 0.62)
    }
    // 슬롯 버튼 5개 — 장착된 슬롯은 ✓ + 올리브
    var capW = strW(font, '슬롯')
    drawStr(g, font, '슬롯', x + 30, y + 26, JC.inkFaint, false)
    var bw = 22, bh = 11, gap = 2, bx0 = x + 30 + capW + 4
    var s
    for (s = 1; s <= ST.SLOT_COUNT; s++) {
      var bx = bx0 + (s - 1) * (bw + gap)
      var by = y + 24
      var equipped = slotSkill(s) === sk.id
      var hov = unlocked && hit(mx, my, bx, by, bw, bh)
      roundRect(g, bx, by, bw, bh, 2,
        equipped ? (hov ? JC.sageHi : JC.sage) : (unlocked ? (hov ? JC.paper : JC.cardHi) : JC.cardHi),
        equipped ? JC.sageDk : (unlocked ? JC.line : JC.lineSoft))
      drawCenterStr(g, font, equipped ? ('✓' + s) : String(s), bx + bw / 2, by + 2,
        equipped ? JC.cream : (unlocked ? JC.ink : JC.inkFaint), false)
      if (unlocked && pushClick) pushClick(bx, by, bw, bh, 'sk:equip:' + s + ':' + sk.id)
    }
    var est = unlocked ? estText(sk, st) : ('Lv.' + sk.unlock + ' 해금 후 사용 가능')
    var estX = bx0 + ST.SLOT_COUNT * (bw + gap) + 3
    var estW = x + w - 6 - estX
    if (est && estW > 24) drawFitLine(g, font, est, estX, y + 26, estW, unlocked ? JC.sageDeep : JC.inkFaint, 0.62)
  }
  function drawTreeSpine(g, list, st, cardY0, cardH, cardGap) {
    var level = st ? (Number(st.level) || 1) : 1
    var xSpine = BX + 4
    var i, cy, sk, nextSk, unlocked, col, segCol, y0, y1
    for (i = 0; i < 5; i++) {
      cy = cardY0 + i * (cardH + cardGap) + cardH / 2
      sk = list.length > i ? list[i] : null
      unlocked = !!(sk && level >= (sk.unlock || 1))
      col = unlocked ? JC.sageDeep : JC.lineSoft
      if (i < 4) {
        nextSk = list.length > i + 1 ? list[i + 1] : null
        segCol = (nextSk && level >= (nextSk.unlock || 1)) ? JC.sageDeep : JC.lineSoft
        y0 = cy + 4
        y1 = cardY0 + (i + 1) * (cardH + cardGap) + cardH / 2 - 4
        fillRect(g, xSpine, y0, 2, Math.max(1, y1 - y0), segCol)
      }
      // 카드 왼쪽 가장자리로 이어지는 짧은 가지 + 노드
      fillRect(g, xSpine + 2, cy - 1, Math.max(1, LX - (xSpine + 2)), 2, col)
      roundRect(g, xSpine - 3, cy - 4, 8, 8, 4, unlocked ? JC.sage : JC.cardHi, unlocked ? JC.sageDk : JC.line)
    }
  }
  function drawRogueTreeSpine(g, list, st) {
    drawTreeSpine(g, list, st, ROGUE_CARD_Y0, ROGUE_CARD_H, ROGUE_CARD_GAP)
  }
  // ── 전사 전용 — 현재 자세 띠 · [검방 트리]/[대검 트리] 탭 · 5노드 연결 트리 ──
  function drawJobStripWarrior(g, font, st, stance) {
    var x = LX, y = ROGUE_JOB_Y, w = LW, h = ROGUE_JOB_H
    roundRect(g, x, y, w, h, 5, JC.cardHi, JC.line)
    fillRect(g, x + 5, y + 1, w - 10, 1, JC.hiLine)
    if (!txIcon(g, 'skill', x + 7, y + 6, 16)) fillRect(g, x + 10, y + 9, 10, 10, JC.sage)
    var job = (st && st.job) ? rpgJob(st.job) : null
    var level = st ? (Number(st.level) || 1) : 1
    var title = job ? job.label : '전사'
    drawTextScaled(g, font, title, x + 27, y + 4, 1.15, JC.ink, false)
    var tw = strW(font, title) * 1.15
    drawStr(g, font, 'Lv.' + level, Math.round(x + 27 + tw + 6), y + 8, JC.sageDeep, false)
    // 현재 자세 배지 — 무기를 바꾸면 즉시 바뀐다 (검방=세이지 / 대검=호박-화염)
    var slabel = '전직: ' + ((stance === 'greatsword') ? '광전사' : '수호기사')
    var sbw = strW(font, slabel) + 12
    var sbx = x + w - sbw - 5
    var sbg = (stance === 'greatsword') ? (0xFF8C4A1E | 0) : JC.sageDeep
    var sbe = (stance === 'greatsword') ? (0xFF4A2410 | 0) : JC.sageDk
    roundRect(g, sbx, y + 5, sbw, 14, 3, sbg, sbe)
    drawCenterStr(g, font, slabel, sbx + sbw / 2, y + 8, JC.cream, false)
    // 아래줄 — 패시브 + 마나
    var sub = job ? ('패시브: ' + job.passive) : '전사 스킬트리'
    var manaTxt = ''
    if (st && st.manaMax > 0) manaTxt = '마나 ' + Math.floor(Number(st.mana) || 0) + ' / ' + Math.floor(Number(st.manaMax) || 0)
    var mw = manaTxt ? strW(font, manaTxt) : 0
    if (manaTxt) drawRightStr(g, font, manaTxt, x + w - 8, y + 16, JC.inkSoft, false)
    var subW = w - 35 - (mw > 0 ? (mw + 8) : 0)
    if (subW > 30) drawFitLine(g, font, sub, x + 27, y + 16, subW, JC.inkSoft, 0.7)
  }
  function drawWarriorTreeTabs(g, font, mx, my, pushClick, viewStyle) {
    var defs = [
      { style: 'shield', label: '수호기사 트리' },
      { style: 'greatsword', label: '광전사 트리' }
    ]
    var i, tx, ty, sel, hov
    for (i = 0; i < defs.length; i++) {
      tx = LX + i * (ROGUE_TAB_W + ROGUE_TAB_GAP)
      ty = ROGUE_TAB_Y
      sel = (String(viewStyle) === defs[i].style)
      hov = !sel && hit(mx, my, tx, ty, ROGUE_TAB_W, ROGUE_TAB_H)
      roundRect(g, tx, ty, ROGUE_TAB_W, ROGUE_TAB_H, 3, sel ? JC.sage : (hov ? JC.paper : JC.cardHi), sel ? JC.sageDk : JC.line)
      if (sel) fillRect(g, tx + 4, ty + 1, ROGUE_TAB_W - 8, 1, (0x44FFF9EC | 0))
      drawCenterStr(g, font, defs[i].label, tx + ROGUE_TAB_W / 2, ty + 3, sel ? JC.cream : (hov ? JC.ink : JC.inkSoft), false)
      if (!sel && pushClick) pushClick(tx, ty, ROGUE_TAB_W, ROGUE_TAB_H, 'tree:' + defs[i].style)
    }
    var hint = (String(viewStyle) === 'greatsword') ? '광전사 · 대검 스킬 5노드' : '수호기사 · 검방 스킬 5노드'
    drawRightStr(g, font, hint, LX + LW, ROGUE_TAB_Y + 3, JC.inkFaint, false)
  }
  // ── 궁수 전용 — 현재 자세 띠 · [단궁 트리]/[장궁 트리] 탭 · 5노드 연결 트리 ──
  function drawJobStripArcher(g, font, st, stance) {
    var x = LX, y = ROGUE_JOB_Y, w = LW, h = ROGUE_JOB_H
    roundRect(g, x, y, w, h, 5, JC.cardHi, JC.line)
    fillRect(g, x + 5, y + 1, w - 10, 1, JC.hiLine)
    if (!txIcon(g, 'skill', x + 7, y + 6, 16)) fillRect(g, x + 10, y + 9, 10, 10, JC.sage)
    var job = (st && st.job) ? rpgJob(st.job) : null
    var level = st ? (Number(st.level) || 1) : 1
    var title = job ? job.label : '궁수'
    drawTextScaled(g, font, title, x + 27, y + 4, 1.15, JC.ink, false)
    var tw = strW(font, title) * 1.15
    drawStr(g, font, 'Lv.' + level, Math.round(x + 27 + tw + 6), y + 8, JC.sageDeep, false)
    // 현재 자세 배지 — 활을 바꾸면 즉시 바뀐다 (단궁=민트 / 장궁=청록)
    var slabel = '전직: ' + ((stance === 'shortbow') ? '레인저' : '저격수')
    var sbw = strW(font, slabel) + 12
    var sbx = x + w - sbw - 5
    var sbg = (stance === 'shortbow') ? (0xFF1E8A66 | 0) : (0xFF14606E | 0)
    var sbe = (stance === 'shortbow') ? (0xFF145C44 | 0) : (0xFF0E3E48 | 0)
    roundRect(g, sbx, y + 5, sbw, 14, 3, sbg, sbe)
    drawCenterStr(g, font, slabel, sbx + sbw / 2, y + 8, JC.cream, false)
    // 아래줄 — 패시브 + 마나
    var sub = job ? ('패시브: ' + job.passive) : '궁수 스킬트리'
    var manaTxt = ''
    if (st && st.manaMax > 0) manaTxt = '마나 ' + Math.floor(Number(st.mana) || 0) + ' / ' + Math.floor(Number(st.manaMax) || 0)
    var mw = manaTxt ? strW(font, manaTxt) : 0
    if (manaTxt) drawRightStr(g, font, manaTxt, x + w - 8, y + 16, JC.inkSoft, false)
    var subW = w - 35 - (mw > 0 ? (mw + 8) : 0)
    if (subW > 30) drawFitLine(g, font, sub, x + 27, y + 16, subW, JC.inkSoft, 0.7)
  }
  function drawArcherTreeTabs(g, font, mx, my, pushClick, viewStyle) {
    var defs = [
      { style: 'shortbow', label: '레인저 트리' },
      { style: 'longbow', label: '저격수 트리' }
    ]
    var i, tx, ty, sel, hov
    for (i = 0; i < defs.length; i++) {
      tx = LX + i * (ROGUE_TAB_W + ROGUE_TAB_GAP)
      ty = ROGUE_TAB_Y
      sel = (String(viewStyle) === defs[i].style)
      hov = !sel && hit(mx, my, tx, ty, ROGUE_TAB_W, ROGUE_TAB_H)
      roundRect(g, tx, ty, ROGUE_TAB_W, ROGUE_TAB_H, 3, sel ? JC.sage : (hov ? JC.paper : JC.cardHi), sel ? JC.sageDk : JC.line)
      if (sel) fillRect(g, tx + 4, ty + 1, ROGUE_TAB_W - 8, 1, (0x44FFF9EC | 0))
      drawCenterStr(g, font, defs[i].label, tx + ROGUE_TAB_W / 2, ty + 3, sel ? JC.cream : (hov ? JC.ink : JC.inkSoft), false)
      if (!sel && pushClick) pushClick(tx, ty, ROGUE_TAB_W, ROGUE_TAB_H, 'tree:' + defs[i].style)
    }
    var hint = (String(viewStyle) === 'longbow') ? '저격수 · 장궁 스킬 5노드' : '레인저 · 단궁 스킬 5노드'
    drawRightStr(g, font, hint, LX + LW, ROGUE_TAB_Y + 3, JC.inkFaint, false)
  }

  // ── 법사 전용 — 현재 자세 띠 · [지팡이 트리]/[마도서 트리] 탭 · 5노드 연결 트리 ──
  function drawJobStripMage(g, font, st, stance) {
    var x = LX, y = MAGE_JOB_Y, w = LW, h = MAGE_JOB_H
    roundRect(g, x, y, w, h, 5, JC.cardHi, JC.line)
    fillRect(g, x + 5, y + 1, w - 10, 1, JC.hiLine)
    if (!txIcon(g, 'skill', x + 7, y + 6, 16)) fillRect(g, x + 10, y + 9, 10, 10, JC.sage)
    var job = (st && st.job) ? rpgJob(st.job) : null
    var level = st ? (Number(st.level) || 1) : 1
    var title = job ? job.label : '법사'
    drawTextScaled(g, font, title, x + 27, y + 4, 1.15, JC.ink, false)
    var tw = strW(font, title) * 1.15
    drawStr(g, font, 'Lv.' + level, Math.round(x + 27 + tw + 6), y + 8, JC.sageDeep, false)
    // 현재 자세 배지 — 무기를 바꾸면 즉시 바뀌다
    var slabel = '전직: ' + ((stance === 'tome') ? '성직자' : '원소술사')
    var sbw = strW(font, slabel) + 12
    var sbx = x + w - sbw - 5
    var sbg = (stance === 'tome') ? (0xFF6A3E9E | 0) : (0xFF8A6A1E | 0)
    var sbe = (stance === 'tome') ? (0xFF3E2462 | 0) : (0xFF5A4512 | 0)
    roundRect(g, sbx, y + 5, sbw, 14, 3, sbg, sbe)
    drawCenterStr(g, font, slabel, sbx + sbw / 2, y + 8, JC.cream, false)
    // 아래줄 — 패시브 + 마나
    var sub = job ? ('패시브: ' + job.passive) : '법사 스킬트리'
    var manaTxt = ''
    if (st && st.manaMax > 0) manaTxt = '마나 ' + Math.floor(Number(st.mana) || 0) + ' / ' + Math.floor(Number(st.manaMax) || 0)
    var mw = manaTxt ? strW(font, manaTxt) : 0
    if (manaTxt) drawRightStr(g, font, manaTxt, x + w - 8, y + 16, JC.inkSoft, false)
    var subW = w - 35 - (mw > 0 ? (mw + 8) : 0)
    if (subW > 30) drawFitLine(g, font, sub, x + 27, y + 16, subW, JC.inkSoft, 0.7)
  }
  function drawMageTreeTabs(g, font, mx, my, pushClick, viewStyle) {
    var defs = [
      { style: 'staff', label: '원소술사 트리' },
      { style: 'tome', label: '성직자 트리' }
    ]
    var i, tx, ty, sel, hov
    for (i = 0; i < defs.length; i++) {
      tx = LX + i * (MAGE_TAB_W + MAGE_TAB_GAP)
      ty = MAGE_TAB_Y
      sel = (String(viewStyle) === defs[i].style)
      hov = !sel && hit(mx, my, tx, ty, MAGE_TAB_W, MAGE_TAB_H)
      roundRect(g, tx, ty, MAGE_TAB_W, MAGE_TAB_H, 3, sel ? JC.sage : (hov ? JC.paper : JC.cardHi), sel ? JC.sageDk : JC.line)
      if (sel) fillRect(g, tx + 4, ty + 1, MAGE_TAB_W - 8, 1, (0x44FFF9EC | 0))
      drawCenterStr(g, font, defs[i].label, tx + MAGE_TAB_W / 2, ty + 3, sel ? JC.cream : (hov ? JC.ink : JC.inkSoft), false)
      if (!sel && pushClick) pushClick(tx, ty, MAGE_TAB_W, MAGE_TAB_H, 'tree:' + defs[i].style)
    }
    var hint = (String(viewStyle) === 'tome') ? '성직자 — 힐·결계·정화 5노드' : '원소술사 — 광역·대폭발 5노드'
    drawRightStr(g, font, hint, LX + LW, MAGE_TAB_Y + 3, JC.inkFaint, false)
  }
  function drawMageTreeSpine(g, list, st) {
    var level = st ? (Number(st.level) || 1) : 1
    var xSpine = BX + 4
    var i, cy, sk, nextSk, unlocked, col, segCol, y0, y1
    for (i = 0; i < 5; i++) {
      cy = MAGE_CARD_Y0 + i * (MAGE_CARD_H + MAGE_CARD_GAP) + MAGE_CARD_H / 2
      sk = list.length > i ? list[i] : null
      unlocked = !!(sk && level >= (sk.unlock || 1))
      col = unlocked ? JC.sageDeep : JC.lineSoft
      if (i < 4) {
        nextSk = list.length > i + 1 ? list[i + 1] : null
        segCol = (nextSk && level >= (nextSk.unlock || 1)) ? JC.sageDeep : JC.lineSoft
        y0 = cy + 4
        y1 = MAGE_CARD_Y0 + (i + 1) * (MAGE_CARD_H + MAGE_CARD_GAP) + MAGE_CARD_H / 2 - 4
        fillRect(g, xSpine, y0, 2, Math.max(1, y1 - y0), segCol)
      }
      fillRect(g, xSpine + 2, cy - 1, Math.max(1, LX - (xSpine + 2)), 2, col)
      roundRect(g, xSpine - 3, cy - 4, 8, 8, 4, unlocked ? JC.sage : JC.cardHi, unlocked ? JC.sageDk : JC.line)
    }
  }

  function drawSlotCard(g, font, mx, my, pushClick, st, slot, topY) {
    var x = RX, y = topY, w = RW, h = SLOT_H
    var cap = (captureSlot === slot)
    roundRect(g, x, y, w, h, 4, cap ? JC.sageWashHi : JC.card, cap ? JC.sage : JC.line)
    fillRect(g, x + 5, y + 1, w - 10, 1, JC.hiLine)
    roundRect(g, x + 5, y + 4, 34, 12, 2, JC.sageDeep, JC.sageDk)
    drawCenterStr(g, font, '슬롯 ' + slot, x + 5 + 17, y + 6, JC.cream, false)
    var skId = slotSkill(slot)
    var sk = skId ? skillById(skId) : null
    var nameTxt = sk ? sk.name : (skId ? skId : '비어 있음')
    drawFitLine(g, font, nameTxt, x + 44, y + 6, 132, sk ? JC.ink : JC.inkFaint, 0.8)
    if (skId) {
      var ubx = x + w - 5 - 32, uby = y + 4, ubw = 32, ubh = 12
      var uhov = hit(mx, my, ubx, uby, ubw, ubh)
      roundRect(g, ubx, uby, ubw, ubh, 2, uhov ? JC.cardHi : JC.paper, JC.line)
      drawCenterStr(g, font, '비우기', ubx + ubw / 2, uby + 2, uhov ? JC.ink : JC.inkSoft, false)
      if (pushClick) pushClick(ubx, uby, ubw, ubh, 'sk:unequip:' + slot)
    }

    if (cap) {
      roundRect(g, x + 5, y + 19, w - 10, 15, 3, JC.cream, JC.sage)
      var warn = (captureWarnSlot === slot && captureWarnUntil > nowMs())
      var prompt = warn ? '1·2 는 포션 전용 키라 지정할 수 없어요' : '원하는 키를 누르세요 (ESC 취소 · 우클릭 해제)'
      var pw = strW(font, prompt)
      var psc = 1
      if (pw > w - 16) psc = (w - 16) / pw
      if (psc < 0.6) psc = 0.6
      if (Math.abs(psc - 1) < 0.01) drawCenterStr(g, font, prompt, x + w / 2, y + 22, warn ? JC.red : JC.sageDeep, false)
      else drawCenterScaled(g, font, prompt, x + w / 2, y + 22, psc, warn ? JC.red : JC.sageDeep, false)
      return
    }
    var hasKey = !!slotKeyLabel(slot)
    // 키 칸
    roundRect(g, x + 5, y + 19, 56, 15, 3, hasKey ? JC.cream : JC.cardHi, hasKey ? JC.line : JC.lineSoft)
    if (hasKey) {
      var kl = slotKeyLabel(slot)
      var klw = strW(font, kl)
      if (klw <= 50) drawCenterStr(g, font, kl, x + 5 + 28, y + 23, JC.ink, false)
      else drawCenterScaled(g, font, kl, x + 5 + 28, y + 23, 50 / klw, JC.ink, false)
    } else {
      drawCenterStr(g, font, '없음', x + 5 + 28, y + 23, JC.inkFaint, false)
    }
    // [키 지정]
    var kx = x + 65, ky = y + 19, kw = 48, kh = 15
    var khov = hit(mx, my, kx, ky, kw, kh)
    roundRect(g, kx, ky, kw, kh, 3, khov ? JC.sageHi : JC.sage, JC.sageDk)
    drawCenterStr(g, font, '키 지정', kx + kw / 2, ky + 4, JC.cream, false)
    if (pushClick) pushClick(kx, ky, kw, kh, 'sk:key:' + slot)
    // [해제]
    var cx2 = x + 117, cw = 32
    var chov = hasKey && hit(mx, my, cx2, ky, cw, kh)
    roundRect(g, cx2, ky, cw, kh, 3, hasKey ? (chov ? JC.cardHi : JC.paper) : JC.cardHi, hasKey ? JC.line : JC.lineSoft)
    drawCenterStr(g, font, '해제', cx2 + cw / 2, ky + 4, hasKey ? JC.ink : JC.inkFaint, false)
    if (hasKey && pushClick) pushClick(cx2, ky, cw, kh, 'sk:keyclear:' + slot)
    // 쿨타임 짧게
    if (sk) drawRightStr(g, font, '쿨 ' + sk.cooldownSec + '초', x + w - 5, y + 22, JC.inkSoft, false)
  }

  function drawBody(g, font, mx, my, pushClick) {
    var st = rpgState()
    if (!st) rpgRequestSync()
    drawBodyBg(g)
    var isRogue = !!(st && st.job === 'rogue')
    var isWarrior = !!(st && st.job === 'warrior')
    var isArcher = !!(st && st.job === 'archer')
    var isMage = !!(st && st.job === 'mage')
    var i, list
    if (isRogue) {
      var stance = rogueStanceNow()
      var viewStyle = rogueViewStyle ? rogueViewStyle : stance
      if (viewStyle !== 'dual') viewStyle = 'single'
      var wantTree = ST.treeIdOfStyle(viewStyle)
      if (activeTreeKey !== wantTree) {
        slots = trees[wantTree] || trees[TREE_DEFAULT]
        activeTreeKey = wantTree
        cancelCapture()
      }
      drawJobStripRogue(g, font, st, stance)
      drawRogueTreeTabs(g, font, mx, my, pushClick, viewStyle)
      list = skillsOfJob('rogue', viewStyle)
      for (i = 0; i < 5; i++) {
        drawSkillTreeCard(g, font, mx, my, pushClick, st, list.length > i ? list[i] : null, i, ROGUE_CARD_Y0 + i * (ROGUE_CARD_H + ROGUE_CARD_GAP), '도적')
      }
      drawRogueTreeSpine(g, list, st)
    } else if (isWarrior) {
      var wstance = warriorStanceNow()
      var wView = warriorViewStyle ? warriorViewStyle : wstance
      if (wView !== 'greatsword') wView = 'shield'
      var wTree = ST.treeIdOfStyle(wView, 'warrior')
      if (activeTreeKey !== wTree) {
        slots = trees[wTree] || trees[TREE_DEFAULT]
        activeTreeKey = wTree
        cancelCapture()
      }
      drawJobStripWarrior(g, font, st, wstance)
      drawWarriorTreeTabs(g, font, mx, my, pushClick, wView)
      list = skillsOfJob('warrior', wView)
      for (i = 0; i < 5; i++) {
        drawSkillTreeCard(g, font, mx, my, pushClick, st, list.length > i ? list[i] : null, i, ROGUE_CARD_Y0 + i * (ROGUE_CARD_H + ROGUE_CARD_GAP), '전사')
      }
      drawRogueTreeSpine(g, list, st)
    } else if (isArcher) {
      var astance = archerStanceNow()
      var aView = archerViewStyle ? archerViewStyle : astance
      if (aView !== 'longbow') aView = 'shortbow'
      var aTree = ST.treeIdOfStyle(aView, 'archer')
      if (activeTreeKey !== aTree) {
        slots = trees[aTree] || trees[TREE_DEFAULT]
        activeTreeKey = aTree
        cancelCapture()
      }
      drawJobStripArcher(g, font, st, astance)
      drawArcherTreeTabs(g, font, mx, my, pushClick, aView)
      list = skillsOfJob('archer', aView)
      for (i = 0; i < 5; i++) {
        drawSkillTreeCard(g, font, mx, my, pushClick, st, list.length > i ? list[i] : null, i, ROGUE_CARD_Y0 + i * (ROGUE_CARD_H + ROGUE_CARD_GAP), '궁수')
      }
      drawRogueTreeSpine(g, list, st)
    } else if (isMage) {
      var mStance = mageStanceNow()
      var mView = mageViewStyle ? mageViewStyle : mStance
      if (mView !== 'tome') mView = 'staff'
      var mWantTree = (mView === 'tome') ? TREE_MAGE_TOME : TREE_MAGE_STAFF
      if (activeTreeKey !== mWantTree) {
        slots = trees[mWantTree] || trees[TREE_DEFAULT]
        activeTreeKey = mWantTree
        cancelCapture()
      }
      drawJobStripMage(g, font, st, mStance)
      drawMageTreeTabs(g, font, mx, my, pushClick, mView)
      list = skillsOfJob('mage', mView)
      for (i = 0; i < 5; i++) {
        drawSkillTreeCard(g, font, mx, my, pushClick, st, list.length > i ? list[i] : null, i, MAGE_CARD_Y0 + i * (MAGE_CARD_H + MAGE_CARD_GAP), '법사')
      }
      drawMageTreeSpine(g, list, st)
    } else {
      if (activeTreeKey !== TREE_DEFAULT) {
        slots = trees[TREE_DEFAULT]
        activeTreeKey = TREE_DEFAULT
        cancelCapture()
      }
      drawJobStrip(g, font, st)
      for (i = 0; i < 5; i++) {
        drawSkillCard(g, font, mx, my, pushClick, st, i, CARD_Y0 + i * (CARD_H + CARD_GAP))
      }
    }

    // 오른쪽 — 스킬 슬롯 5칸 · RRPG 전용 단축키 배지
    fillRect(g, RX, 53, 3, 8, JC.sage)
    fillRect(g, RX + 1, 54, 1, 6, JC.sageHi)
    drawStr(g, font, '스킬 슬롯 · 단축키', RX + 9, 52, JC.sageDeep, false)
    // RRPG 전용 단축키 배지 (오른쪽 위)
    var badge = 'RRPG 전용 단축키'
    var bw2 = strW(font, badge) + 10
    var badgeX = RX + RW - bw2
    roundRect(g, badgeX, 49, bw2, 14, 3, JC.sageDeep, JC.sageDk)
    drawCenterStr(g, font, badge, badgeX + bw2 / 2, 52, JC.cream, false)
    for (i = 0; i < ST.SLOT_COUNT; i++) {
      drawSlotCard(g, font, mx, my, pushClick, st, i + 1, SLOT_Y0 + i * (SLOT_H + SLOT_GAP))
    }

    // 스킬 초기화 버튼 — 스킬 초기화권 보유 수량 표시 + 2단계 확인 모달 (2026-12-24)
    var skTickets = st ? Math.max(0, Math.floor(Number(st.skillTickets) || 0)) : 0
    var srbX = RX, srbY = 249, srbW = RW, srbH = 20
    var srbHov = hit(mx, my, srbX, srbY, srbW, srbH)
    roundRect(g, srbX, srbY, srbW, srbH, 4, srbHov ? JC.cardHi : (skTickets > 0 ? JC.paper : JC.card),
      srbHov ? JC.sage : (skTickets > 0 ? JC.line : JC.lineSoft))
    drawStr(g, font, '스킬 초기화', srbX + 8, srbY + 6, skTickets > 0 ? JC.ink : JC.inkFaint, false)
    drawRightStr(g, font, '스킬 초기화권 ' + skTickets + '장', srbX + srbW - 8, srbY + 6, skTickets > 0 ? JC.sageDeep : JC.inkFaint, false)
    if (pushClick) pushClick(srbX, srbY, srbW, srbH, 'sk:resetopen')

    // 아래 안내 — RRPG 전용 · 포션 키 표기 (초기화 결과 안내가 있으면 둘째 줄에 6초 표시)
    var note2 = '· 1 HP포션 / 2 MP포션 (RRPG 전용 키)'
    var note2Col = JC.inkSoft
    if (resetNotice && nowMs() < resetNoticeUntil) {
      note2 = fit(font, resetNotice, RW)
      note2Col = resetNoticeOk ? JC.sageDeep : JC.red
    }
    drawFitLine(g, font, '· RRPG 전용 — 생활 월드·화면 열림 시 무동작', RX, 272, RW, JC.inkSoft, 0.78)
    drawFitLine(g, font, note2, RX, 282, RW, note2Col, 0.78)
  }

  // ── 스킬 초기화 확인 모달 — 2단계 확인 뒤에만 서버(skilltab:reset)로 요청한다 ──
  function drawSkillResetModal(g, font, st, mx, my, pushClick) {
    var skTickets = st ? Math.max(0, Math.floor(Number(st.skillTickets) || 0)) : 0
    var invested = st ? Math.max(0, Math.floor(Number(st.spInvested) || 0)) : 0
    var bound = countEquippedSlots()
    var need = invested > 0 || bound > 0
    var can = need && skTickets >= 1 && !resetBusy
    var BWm = 304, BHm = 134
    var BXm = Math.round((48 + 608) / 2 - BWm / 2)
    var BYm = Math.round(46 + (246 - BHm) / 2)
    fillRect(g, 48, 38, 560, 277, (0x99000000 | 0))
    roundRect(g, BXm, BYm, BWm, BHm, 7, JC.paper, JC.edge)
    boxBorder(g, BXm + 2, BYm + 2, BWm - 4, BHm - 4, JC.gold)
    drawStr(g, font, '스킬 초기화', BXm + 16, BYm + 11, JC.ink, false)
    drawRightStr(g, font, '스킬 초기화권 ' + skTickets + '장', BXm + BWm - 14, BYm + 11, skTickets > 0 ? JC.sageDeep : JC.red, false)
    fillRect(g, BXm + 12, BYm + 26, BWm - 24, 1, JC.lineSoft)
    drawStr(g, font, '투자한 스킬과 스킬 포인트(SP)를 모두 회수합니다.', BXm + 16, BYm + 33, JC.inkSoft, false)
    drawStr(g, font, '장착한 스킬 슬롯과 단축키도 함께 비워집니다.', BXm + 16, BYm + 46, JC.inkSoft, false)
    drawStr(g, font, '투자 SP ' + invested + ' · 장착 슬롯 ' + bound + '칸', BXm + 16, BYm + 62, JC.inkFaint, false)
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
    // sk:equip:<slot>:<skillId> | sk:unequip:<slot> | sk:key:<slot> | sk:keyclear:<slot>
    // sk:resetopen | sk:resetcancel | sk:resetconfirm — 스킬 초기화권(2단계 확인 모달)
    var act = String(action || '')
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
      var spR = stR ? Math.max(0, Math.floor(Number(stR.spInvested) || 0)) : 0
      var boundR = countEquippedSlots()
      if (resetBusy || tkR < 1 || (spR < 1 && boundR < 1)) { playSfxSet('toggleOff'); return true }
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
      equipSkill(sl, skId)
      playSfxSet('click')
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
          var basePush = resetModalOpen ? function () {} : pushClick
          drawDock(g, font, 'skill', vmx, vmy, basePush)
          drawHeader(g, font, vmx, vmy, basePush)
          drawBody(g, font, vmx, vmy, basePush)
          if (resetModalOpen) drawSkillResetModal(g, font, rpgState(), vmx, vmy, pushClick)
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
            var ts = act.substring(5)
            if (ts === 'single' || ts === 'dual') {
              rogueViewStyle = ts
              cancelCapture()
              playSfxSet('tab')
            } else if (ts === 'shield' || ts === 'greatsword') {
              warriorViewStyle = ts
              cancelCapture()
              playSfxSet('tab')
            } else if (ts === 'shortbow' || ts === 'longbow') {
              archerViewStyle = ts
              cancelCapture()
              playSfxSet('tab')
            } else if (ts === 'staff' || ts === 'tome') {
              mageViewStyle = ts
              cancelCapture()
              playSfxSet('tab')
            }
            return true
          }
          if (act.indexOf('sk:') === 0) { onSlotClick(act); return true }
          return true
        }
        return false
      },

      keyPressed(keyCode, scanCode, modifiers) {
        // 스킬 초기화 확인 모달 — ESC=닫기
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
    resetModalOpen = false
    resetBusy = false
    resetNotice = ''
    rogueViewStyle = ''   // 열 때는 항상 현재 무기 자세의 트리부터
    warriorViewStyle = ''
    archerViewStyle = ''
    mageViewStyle = ''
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
  // 게임 중 단축키 판정은 화면에서 고른 견본(rogueViewStyle / warriorViewStyle / archerViewStyle / mageViewStyle)이 아니라 지금 든 무기 자세의 트리를 쓴다.
  function gameplayTreeKey() {
    var st = null
    try { st = rpgState() } catch (e0) { st = null }
    if (st && String(st.job || '') === 'rogue') return ST.treeIdOfStyle(rogueStanceNow())
    if (st && String(st.job || '') === 'warrior') return ST.treeIdOfStyle(warriorStanceNow(), 'warrior')
    if (st && String(st.job || '') === 'archer') return ST.treeIdOfStyle(archerStanceNow(), 'archer')
    if (st && String(st.job || '') === 'mage') return (mageStanceNow() === 'tome') ? TREE_MAGE_TOME : TREE_MAGE_STAFF
    return TREE_DEFAULT
  }
  function gameplaySlots() {
    var tk = gameplayTreeKey()
    return trees[tk] || trees[TREE_DEFAULT]
  }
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
      var tk = gameplayTreeKey()
      var s = findSlotByKey(kind, code, list)
      if (!s) return false
      var now = nowMs()
      var dkey = tk + ':' + Number(s.slot)
      var db = keyDebounce[dkey] || 0
      if (now - db < 150) return false
      keyDebounce[dkey] = now
      lastCast = { slot: Number(s.slot), skill: String(s.skill), key: String(s.keyLabel || ''), tree: tk, at: now }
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
    var tk = gameplayTreeKey()
    var list = gameplaySlots()
    for (var i = 0; i < list.length; i++) {
      var s = list[i]
      var pkey = tk + ':' + s.slot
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
        // RRPG 차원 + 화면 닫힘에서 지정 스킬 키를 누르면 스킬 패킷을 보내고 입력을 가로챈다.
        // 생활 월드(!isRrpg)·화면 열림에서는 아무것도 하지 않는다(취소 안 함 → 바닐라 키 그대로).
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
        } catch (e) { logOnce('tick', e) }
      })
    }
  } catch (eReg3) { console.error(logTag + ' ClientEvents.tick 등록 실패: ' + eReg3) }

  try {
    if (ClientEvents.loggedIn) {
      ClientEvents.loggedIn(function (event) {
        keyDebounce = {}
        pollPrev = {}
        try { initCfg() } catch (e1) {}
      })
    }
  } catch (eReg4) {}

  // 스킬 초기화 결과 (SkillTab_Server → 클라 skilltab:resetresult)
  try {
    NetworkEvents.dataReceived(ST.CH.RESET_RESULT, function (event) {
      try {
        var d = event ? event.data : null
        if (!d) return
        var ok = 0
        try { ok = Number(d.getInt('ok')) || 0 } catch (e0) { ok = Number(d.ok) || 0 }
        var msg = ''
        try { msg = String(d.getString('msg') || '') } catch (e1) { msg = String(d.msg || '') }
        resetBusy = false
        resetModalOpen = false
        resetNoticeOk = !!ok
        resetNotice = msg || (ok ? '스킬을 초기화했어요.' : '스킬을 초기화하지 못했어요.')
        resetNoticeUntil = nowMs() + 6000
        if (ok) {
          clearAllBindings()
          // 강제 동기화 — 남은 스킬 초기화권 수량 갱신
          try {
            var RL = gObj('RpgLevel')
            if (RL && RL.cli && typeof RL.cli.request === 'function') RL.cli.request('sync', '', '')
          } catch (e2) {}
        }
      } catch (eRes) { logOnce('reset_result', eRes) }
    })
  } catch (eRegRes) { console.error(logTag + ' ' + ST.CH.RESET_RESULT + ' 등록 실패: ' + eRegRes) }

  // ══════════════════════════════════════════════════════════════
  // 12. 다리 (MenuCore.cli.openTab('skill') → 이 화면 · HUD 조회 함수)
  // ══════════════════════════════════════════════════════════════
  try {
    ST.cli.clearAllBindings = function () { return clearAllBindings() }
    ST.cli.countEquippedSlots = function () { return countEquippedSlots() }
    ST.cli.open = function () { return openScreen() }
    ST.cli.close = function () { closeScreenNow() }
    ST.cli.isOpen = function () { return !!currentScreen }
    ST.cli.kind = function () { return currentScreen ? 'skill' : '' }
    ST.cli.slotsSnapshot = function (treeId) { return slotsSnapshot(treeId) }
    ST.cli.slotsOf = function (treeId) { return slotsSnapshot(treeId) }
    ST.cli.getSlots = function (treeId) { return slotsSnapshot(treeId) }
    ST.cli.getSlot = function (n, treeId) {
      if (treeId && trees[String(treeId)]) {
        var arr = trees[String(treeId)]
        var want = Math.floor(Number(n) || 0)
        for (var k = 0; k < arr.length; k++) if (Number(arr[k].slot) === want) return ST.cloneSlot(arr[k])
        return ST.emptySlot(want || 1)
      }
      var i = slotIndex(n)
      return i >= 0 ? ST.cloneSlot(slots[i]) : ST.emptySlot(n)
    }
    ST.cli.keyLabelOfSlot = function (n, treeId) {
      if (treeId && trees[String(treeId)]) {
        var arr = trees[String(treeId)]
        var want = Math.floor(Number(n) || 0)
        for (var k = 0; k < arr.length; k++) if (Number(arr[k].slot) === want) return String(arr[k].keyLabel || '')
        return ''
      }
      return slotKeyLabel(n)
    }
    ST.cli.skillOfSlot = function (n, treeId) {
      if (treeId && trees[String(treeId)]) {
        var arr = trees[String(treeId)]
        var want = Math.floor(Number(n) || 0)
        for (var k = 0; k < arr.length; k++) if (Number(arr[k].slot) === want) return String(arr[k].skill || '')
        return ''
      }
      return slotSkill(n)
    }
    ST.cli.slotOfSkill = function (id, treeId) {
      var s = String(id === undefined || id === null ? '' : id)
      if (!s) return 0
      if (treeId && trees[String(treeId)]) {
        var arr = trees[String(treeId)]
        for (var k = 0; k < arr.length; k++) if (arr[k].skill === s) return Number(arr[k].slot) || 0
        return 0
      }
      var pref = ST.preferredTreeOfSkill ? ST.preferredTreeOfSkill(s) : TREE_DEFAULT
      var order = [pref, TREE_DEFAULT, TREE_SINGLE, TREE_DUAL, TREE_SHIELD, TREE_GREATSWORD, TREE_ARCHER_SHORT, TREE_ARCHER_LONG,
        TREE_MAGE_STAFF, TREE_MAGE_TOME]
      var seen = {}
      var t, j, tk, list
      for (t = 0; t < order.length; t++) {
        tk = order[t]
        if (seen[tk]) continue
        seen[tk] = true
        list = trees[tk]
        if (!list) continue
        for (j = 0; j < list.length; j++) if (list[j].skill === s) return Number(list[j].slot) || 0
      }
      return 0
    }
    ST.cli.bindingOfSkill = function (id) { return ST.bindingOfSkill ? ST.bindingOfSkill(id) : null }
    ST.cli.activeTree = function () { return activeTreeKey }
    ST.cli.treeOfSkill = function (id) {
      var s = String(id === undefined || id === null ? '' : id)
      if (!s) return ''
      var order = [TREE_SINGLE, TREE_DUAL, TREE_SHIELD, TREE_GREATSWORD, TREE_ARCHER_SHORT, TREE_ARCHER_LONG,
        TREE_MAGE_STAFF, TREE_MAGE_TOME, TREE_DEFAULT]
      var t, j, list
      for (t = 0; t < order.length; t++) {
        list = trees[order[t]]
        if (!list) continue
        for (j = 0; j < list.length; j++) if (list[j].skill === s) return order[t]
      }
      return ''
    }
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
      equipped: function () { return countEquippedSlots() },
      clearAll: function () { return clearAllBindings() },
      slots: function () { return slotsSnapshot() },
      tree: function () { return activeTreeKey },
      viewStyle: function () {
        var st0 = rpgState()
        if (st0 && String(st0.job || '') === 'warrior') return warriorViewStyle || warriorStanceNow()
        if (st0 && String(st0.job || '') === 'archer') return archerViewStyle || archerStanceNow()
        if (st0 && String(st0.job || '') === 'mage') return mageViewStyle || mageStanceNow()
        return rogueViewStyle || rogueStanceNow()
      },
      warriorViewStyle: function () { return warriorViewStyle || warriorStanceNow() },
      archerViewStyle: function () { return archerViewStyle || archerStanceNow() },
      mageViewStyle: function () { return mageViewStyle || mageStanceNow() },
      setView: function (style) {
        if (style === 'shield' || style === 'greatsword') { warriorViewStyle = style; return warriorViewStyle }
        if (style === 'shortbow' || style === 'longbow') { archerViewStyle = style; return archerViewStyle }
        if (style === 'staff' || style === 'tome') { mageViewStyle = style; return mageViewStyle }
        rogueViewStyle = (style === 'dual') ? 'dual' : ((style === 'single') ? 'single' : '')
        return rogueViewStyle
      },
      setWarriorView: function (style) {
        warriorViewStyle = (style === 'greatsword') ? 'greatsword' : ((style === 'shield') ? 'shield' : '')
        return warriorViewStyle
      },
      setArcherView: function (style) {
        archerViewStyle = (style === 'longbow') ? 'longbow' : ((style === 'shortbow') ? 'shortbow' : '')
        return archerViewStyle
      },
      mageView: function () { return mageViewStyle || mageStanceNow() },
      setMageView: function (style) {
        mageViewStyle = (style === 'tome') ? 'tome' : ((style === 'staff') ? 'staff' : '')
        return mageViewStyle
      },
      trees: function () {
        var o = {}
        o[TREE_DEFAULT] = slotsSnapshot(TREE_DEFAULT)
        o[TREE_SINGLE] = slotsSnapshot(TREE_SINGLE)
        o[TREE_DUAL] = slotsSnapshot(TREE_DUAL)
        o[TREE_SHIELD] = slotsSnapshot(TREE_SHIELD)
        o[TREE_GREATSWORD] = slotsSnapshot(TREE_GREATSWORD)
        o[TREE_ARCHER_SHORT] = slotsSnapshot(TREE_ARCHER_SHORT)
        o[TREE_ARCHER_LONG] = slotsSnapshot(TREE_ARCHER_LONG)
        o[TREE_MAGE_STAFF] = slotsSnapshot(TREE_MAGE_STAFF)
        o[TREE_MAGE_TOME] = slotsSnapshot(TREE_MAGE_TOME)
        return o
      },
      slotsOf: function (treeId) { return slotsSnapshot(treeId) },
      equip: equipSkill,
      equipOn: function (treeId, slot, skillId) {
        var tk = String(treeId)
        if (!trees[tk]) return false
        var prev = slots
        slots = trees[tk]
        var r = equipSkill(slot, skillId)
        slots = prev
        return r
      },
      unequip: unequipSlot,
      unequipOn: function (treeId, slot) {
        var tk = String(treeId)
        if (!trees[tk]) return false
        var prev = slots
        slots = trees[tk]
        var r = unequipSlot(slot)
        slots = prev
        return r
      },
      bindKey: bindKey,
      bindKeyOn: function (treeId, slot, kt, kc) {
        var tk = String(treeId)
        if (!trees[tk]) return false
        var prev = slots
        slots = trees[tk]
        var r = bindKey(slot, kt, kc)
        slots = prev
        return r
      },
      clearKey: clearKey,
      clearKeyOn: function (treeId, slot) {
        var tk = String(treeId)
        if (!trees[tk]) return false
        var prev = slots
        slots = trees[tk]
        var r = clearKey(slot)
        slots = prev
        return r
      },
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
      estimate: function (id) { return estimateOf(skillById(id), rpgState()) },
      estText: function (id) { return estText(skillById(id), rpgState()) },
      reset: function () {
        trees = freshTrees()
        activeTreeKey = TREE_DEFAULT
        slots = trees[TREE_DEFAULT]
        rogueViewStyle = ''
        warriorViewStyle = ''
        archerViewStyle = ''
        mageViewStyle = ''
        captureSlot = 0
        captureWarnSlot = 0
        resetModalOpen = false
        resetBusy = false
        resetNotice = ''
        keyDebounce = {}
        pollPrev = {}
        lastCast = { slot: 0, skill: '', key: '', tree: '', at: 0 }
      }
    }
  } catch (eCl) {
    console.error(logTag + '다리 연결 실패: ' + eCl)
  }

  console.info(logTag + '클라 v1 준비 완료 (스킬 탭 — 스킬 5종·슬롯 5칸 · RRPG 전용 단축키 가로채기 · 키 1/2 포션 전용 · 8탭 독)')
})()
