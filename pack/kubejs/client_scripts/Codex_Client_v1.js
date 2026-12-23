// kubejs/client_scripts/Codex_Client_v1.js
// 📖 인벤토리 도감 탭 (v1 · 2026-12-21) — 밝은 베이지/회색(#A99B84 · #453D33) + 세이지 올리브(#506B3E)
//
// 필요: kubejs/startup_scripts/Codex_Shared_v1.js (global.CodexCore — 분류 · 필터 · 등급 · 몬스터 표)
//       kubejs/startup_scripts/Menu_Shared_v1.js (7탭 독 · MenuCore 다리)
//       kubejs/startup_scripts/RpgWeapon_Shared_v1.js · RpgJob_Shared_v1.js · RpgSkill_Shared_v1.js
//       kubejs/startup_scripts/RRPG_World_Shared_v1.js (구역 · 장소 — 있으면 그대로 읽는다)
//
// ── 무엇을 하나 ────────────────────────────────────────────────────
//   왼쪽 7탭 사이드 독의 '도감' 탭을 누르면(또는 MenuCore.cli.openTab('codex')) 이 화면이 열린다.
//   본문 위쪽 분류 탭 3종:
//     ① 무기 도감      — global.RpgWeapon(공용 기본 검 6종 + 직업별 전용 무기)과 global.RpgCustomWeapons 에서
//                        매번 새로 읽어 만든다(다른 스크립트가 무기를 추가하면 자동 반영).
//                        왼쪽 직업 필터 7종(전체·공용·전사·도적·궁수·법사·도사) + 검색칸 + 페이지 목록(2열 12칸)
//                        + 오른쪽 상세(아이콘 · 이름 · 아이디 · 직업 · 등급 · 공격력/공속 · 직업 스킬 · 획득 안내).
//     ② 직업 · 스킬 도감 — global.RpgJob.JOBS · global.RpgSkill 에서 5개 직업의 역할·주요 스탯·패시브·
//                        Lv.1 장비 세트와 Lv.1/Lv.5 액티브 스킬(발동 조건·쿨타임·마나·계수·범위)을 보여 준다.
//     ③ 구역 · 몬스터 도감 — global.RRPGWorld.ZONES/POIS 의 4구역(초원·숲·어두운 숲·늪지) + 안전지대와
//                        실제 스폰 스크립트 값(Codex_Shared.ZONE_MONSTERS)의 몬스터 안내. 없는 몬스터·수치는 만들지 않는다.
//   · 새 단축키는 없다 — 도감 탭 클릭으로만 연다.
//
// ── 그리기 규칙 (다른 화면과 같다) ────────────────────────────────
//   · 창 틀·7탭 독·크기(608×316)은 Menu_Client_v1.js 와 같은 텍스처(life_parchment frame·widgets·icons)를 쓴다.
//   · g.fill 은 끝점 좌표 → fillRect 헬퍼만. 8자리 색은 |0. drawString 은 시그니처를 명시한다.
//   · Rhino: var 만 · 화살표 함수/템플릿/구조분해 금지.
//   · 검색칸(EditBox)만 화면 좌표 — 화면이 작으면 창 전체를 k 배율로 줄인다 (Menu_Client 와 같은 layout).
(() => {
  'use strict'

  var CC = (typeof global !== 'undefined' && global) ? global.CodexCore : null
  if (!CC) {
    console.error('[도감] kubejs/startup_scripts/Codex_Shared_v1.js 가 없습니다. 파일을 넣고 게임을 "재시작"하세요.')
    return
  }
  var MC = (typeof global !== 'undefined' && global) ? global.MenuCore : null
  var logTag = '[도감] '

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
  var McEditBox = null
  try { McEditBox = Java.loadClass('net.minecraft.client.gui.components.EditBox') } catch (eEb) { McEditBox = null }

  // ══════════════════════════════════════════════════════════════
  // 1. 색 — 창 틀/독(C) + 도감 본문(JC: 밝은 베이지/회색 #A99B84 · #453D33 + 올리브)
  // ══════════════════════════════════════════════════════════════
  var C = {
    ink: (0xFF2E2A22 | 0), inkSoft: (0xFF57503F | 0), inkFaint: (0xFF7A7260 | 0),
    paper: (0xFFC5B9A1 | 0), paperHi: (0xFFD6CCB7 | 0), paperDk: (0xFFB6AA92 | 0),
    card: (0xFFD0C5AF | 0), cardHi: (0xFFD9CFBB | 0),
    line: (0xFF6E6654 | 0), lineSoft: (0x886E6654 | 0), edgeDark: (0xFF4A4232 | 0),
    sage: (0xFF506B3E | 0), sageHi: (0xFF92B27A | 0), sageDk: (0xFF33462A | 0),
    sageDeep: (0xFF3D562F | 0), sageLight: (0xFFCDE6B6 | 0),
    wash: (0x1F506B3E | 0), red: (0xFFA1453C | 0), offwhite: (0xFFF4F1EA | 0), cream: (0xFFFFF9EC | 0),
    shadow: (0x66000000 | 0)
  }
  var JC = {
    bg: (0xFFA99B84 | 0), bgHi: (0xFFB6AA94 | 0), card: (0xFFB3A690 | 0), cardHi: (0xFFC4B8A3 | 0),
    cell: (0xFFCBC0AA | 0), sel: (0xFFDCD2BE | 0), paper: (0xFFD3C8B4 | 0),
    ink: (0xFF453D33 | 0), inkSoft: (0xFF5C5245 | 0), inkFaint: (0xFF776C5C | 0),
    line: (0xFF6A6151 | 0), lineSoft: (0x886A6151 | 0), edge: (0xFF3A332A | 0),
    sage: (0xFF506B3E | 0), sageHi: (0xFF92B27A | 0), sageDeep: (0xFF3D562F | 0), sageDk: (0xFF33462A | 0),
    sageWash: (0x22506B3E | 0), sageWashHi: (0x33506B3E | 0),
    cream: (0xFFFFF9EC | 0), red: (0xFFA1453C | 0), gold: (0xFF8A6A22 | 0), white: (0xFFF4F1EA | 0),
    hiLine: (0x66FFF7E8 | 0), shadow: (0x55000000 | 0),
    shared: (0xFF8A7F6D | 0), brownMob: (0xFF8A6A3A | 0), redMob: (0xFFA1453C | 0)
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
    check: [144, 96, 48, 48], book: [192, 96, 48, 48], skill: [288, 192, 48, 48], calendar: [240, 96, 48, 48],
    crown: [288, 96, 48, 48], scales: [336, 96, 48, 48],
    mail: [0, 144, 48, 48], leggings: [48, 144, 48, 48], shield: [96, 144, 48, 48],
    sort_name: [144, 144, 48, 48], sort_count: [192, 144, 48, 48],
    sort_type: [240, 144, 48, 48], sort_merge: [288, 144, 48, 48], craft_arrow: [336, 144, 48, 48],
    knight: [0, 192, 48, 48],
    armor_helmet: [48, 192, 48, 48], armor_chest: [96, 192, 48, 48],
    armor_leggings: [144, 192, 48, 48], armor_boots: [192, 192, 48, 48],
    armor_shield: [240, 192, 48, 48]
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
  function trimStr(s) {
    var t = String(s === undefined || s === null ? '' : s)
    return t.replace(/^\s+|\s+$/g, '')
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
      g.pose().translate(Math.round(x), Math.round(y), 0)
      g.pose().scale(sc, sc, 1)
      drawStr(g, font, s, 0, 0, color, shadow)
      g.pose().popPose()
    } catch (e) {
      try { g.pose().popPose() } catch (e2) {}
      drawStr(g, font, s, x, y, color, shadow)
    }
  }
  function drawCenterStr(g, font, text, cx, y, color, shadow) {
    var s = String(text === undefined || text === null ? '' : text)
    drawStr(g, font, s, Math.round(cx - strW(font, s) / 2), y, color, shadow)
  }
  function drawCenterScaled(g, font, text, cx, y, scale, color, shadow) {
    var s = String(text === undefined || text === null ? '' : text)
    var sc = Number(scale) || 1
    var w = strW(font, s) * sc
    drawTextScaled(g, font, s, Math.round(cx - w / 2), y, sc, color, shadow)
  }
  function drawRightStr(g, font, text, right, y, color, shadow) {
    var s = String(text === undefined || text === null ? '' : text)
    drawStr(g, font, s, Math.round(right - strW(font, s)), y, color, shadow)
  }
  function drawScaledFit(g, font, text, x, y, maxW, color, shadow) {
    var s = String(text === undefined || text === null ? '' : text)
    if (!s) return
    var w = strW(font, s)
    if (!(w > 0)) return
    var sc = (w > maxW) ? (maxW / w) : 1
    if (sc < 0.55) sc = 0.55
    if (sc < 0.999) drawTextScaled(g, font, s, x, y, sc, color, shadow)
    else drawStr(g, font, s, x, y, color, shadow)
  }
  function fit(font, text, maxW) {
    var s = String(text === undefined || text === null ? '' : text)
    if (maxW <= 0) return ''
    if (strW(font, s) <= maxW) return s
    var out = s
    while (out.length > 1 && strW(font, out + '…') > maxW) out = out.substring(0, out.length - 1)
    return out + '…'
  }
  function wrapText(font, text, maxW) {
    var s = String(text === undefined || text === null ? '' : text)
    var lines = []
    if (!s) return lines
    var paras = s.split('\n')
    var pi, p, words, wi, w, cur, cand, ci, ch, piece, glue
    for (pi = 0; pi < paras.length; pi++) {
      p = paras[pi]
      if (p === '') { lines.push(''); continue }
      words = p.split(' ')
      cur = ''
      for (wi = 0; wi < words.length; wi++) {
        w = words[wi]
        if (w === '') continue
        // 짧은 구분 기호는 앞 말에 붙인다
        glue = (w === '·' || w === '—' || w === '→')
        if (glue && cur !== '') { cur = cur + ' ' + w; continue }
        cand = (cur === '') ? w : (cur + ' ' + w)
        if (strW(font, cand) <= maxW || cur === '') {
          if (strW(font, w) <= maxW || cur !== '') { cur = cand; continue }
        }
        // 새 줄로 넘긴다
        if (cur !== '') { lines.push(cur); cur = '' }
        if (strW(font, w) <= maxW) { cur = w; continue }
        // 너무 긴 토막은 글자 단위로 나눈다
        piece = ''
        for (ci = 0; ci < w.length; ci++) {
          ch = w.charAt(ci)
          if (strW(font, piece + ch) > maxW && piece.length > 0) { lines.push(piece); piece = ch }
          else piece += ch
        }
        cur = piece
      }
      if (cur !== '') lines.push(cur)
    }
    return lines
  }
  // 조각 목록을 구분자와 함께 줄맞춤 ('전사 검 · 전사 투구 · …' 처럼 조각 중간에서 끊지 않는다)
  function wrapParts(font, parts, sep, maxW) {
    var lines = []
    if (!parts || parts.length === 0) return lines
    var cur = ''
    for (var i = 0; i < parts.length; i++) {
      var p = String(parts[i] === undefined || parts[i] === null ? '' : parts[i])
      if (!p) continue
      if (cur === '') { cur = p; continue }
      var next = cur + sep + p
      if (strW(font, next) > maxW) { lines.push(cur); cur = p }
      else cur = next
    }
    if (cur !== '') lines.push(cur)
    return lines
  }

  // 아이템 아이콘을 (cx, cy) 가운데 · scale 배로 그린다
  function drawItem(g, st, cx, cy, scale) {
    if (!st) return false
    var sc = Number(scale) || 1
    var half = 8 * sc
    try {
      g.pose().pushPose()
      g.pose().translate(cx - half, cy - half, 0)
      g.pose().scale(sc, sc, 1)
      g.renderItem(st, 0, 0)
      g.pose().popPose()
      return true
    } catch (e) {
      try { g.pose().popPose() } catch (e2) {}
      return false
    }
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
    page: [['UI_BUTTON_CLICK', 0.92, 0.26]],
    open: [['UI_TOAST_IN', 1.02, 0.3]]
  }
  function playSfxSet(key) {
    var set = SFX[key]
    if (!set) return
    for (var i = 0; i < set.length; i++) playSfx(set[i][0], set[i][1], set[i][2])
  }

  // ══════════════════════════════════════════════════════════════
  // 5. 화면 배치 — 설계 좌표 608×316 (Menu_Client 와 같은 창 틀·7탭 독)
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

  // 본문 좌표
  var BX = 60, BY = 46, BW = 534, BH = 246
  var CAT_Y = 52, CAT_H = 20, CAT_W = 100, CAT_X0 = 70, CAT_GAP = 4
  var CY = 78, CH = 206
  // 무기 탭 3열
  var WR_X = 70, WR_W = 82
  var WL_X = 158, WL_W = 196
  var WD_X = 360, WD_W = 226
  var CELL_W = 92, CELL_H = 28, CELL_COLS = 2, CELL_ROWS = 6, CELL_PER = 12
  var GRID_Y = 100
  // 직업 탭
  var JR_X = 70, JR_W = 112
  var JD_X = 188, JD_W = 398
  // 구역 탭
  var ZR_X = 70, ZR_W = 118
  var ZD_X = 194, ZD_W = 392
  // 검색칸(설계 좌표) — EditBox 만 화면 좌표
  var SB_X = 386, SB_Y = 54, SB_W = 130, SB_H = 16

  // ══════════════════════════════════════════════════════════════
  // 6. 데이터 — 런타임에 실제 스크립트 표를 새로 읽는다
  // ══════════════════════════════════════════════════════════════
  function gObj(name) {
    try { if (typeof global !== 'undefined' && global && global[name]) return global[name] } catch (e) {}
    return null
  }
  function rpgWeapon() { return gObj('RpgWeapon') }
  function rpgJob() { return gObj('RpgJob') }
  function rpgSkill() { return gObj('RpgSkill') }
  function rrpgWorld() { return gObj('RRPGWorld') }
  function rpgState() {
    try {
      var R = gObj('RpgLevel')
      if (R && R.cli && typeof R.cli.state === 'function') return R.cli.state()
    } catch (e) {}
    return null
  }
  function inList(arr, v) {
    if (!arr) return false
    for (var i = 0; i < arr.length; i++) if (arr[i] === v) return true
    return false
  }
  function jobList() {
    var J = rpgJob()
    if (J && J.JOBS && J.JOBS.length) return J.JOBS
    var out = []
    for (var i = 0; i < CC.JOB_IDS.length; i++) {
      var id = CC.JOB_IDS[i]
      var f = CC.JOB_FALLBACK[id] || { label: id, role: '', color: (0xFF777777 | 0), weaponName: '' }
      out.push({ id: id, label: f.label, role: f.role, color: f.color, mainStats: '', passive: '', weapon: '', weaponBonus: 0, gear: [], gearNames: [], weaponName: f.weaponName })
    }
    return out
  }
  function jobDef(id) {
    var list = jobList()
    for (var i = 0; i < list.length; i++) if (list[i].id === String(id || '')) return list[i]
    return null
  }
  function jobColor(id) {
    if (id === 'shared') return JC.shared
    var jd = jobDef(id)
    if (jd && jd.color) return (Number(jd.color) | 0)
    return JC.shared
  }
  function zoneList() {
    var rw = rrpgWorld()
    if (rw && rw.ZONES && rw.ZONES.length) return rw.ZONES
    return [
      { id: 0, key: 'safe', shell: '안전지대', name: '모험가 마을', short: '안전지대', lvText: '안전지대', color: (0xFFE8D9A8 | 0) },
      { id: 1, key: 'zone1', shell: '1구역', name: '초원', short: '초원', lvText: 'Lv.1~4', color: (0xFF9BD46A | 0) },
      { id: 2, key: 'zone2', shell: '2구역', name: '숲', short: '숲', lvText: 'Lv.5~9', color: (0xFF3E8E52 | 0) },
      { id: 3, key: 'zone3', shell: '3구역', name: '어두운 숲', short: '어두운 숲', lvText: 'Lv.10~14', color: (0xFF7A5F3C | 0) },
      { id: 4, key: 'zone4', shell: '4구역', name: '늪지', short: '늪지', lvText: 'Lv.15~20', color: (0xFF8C7AA8 | 0) }
    ]
  }
  function zoneById(id) {
    var zs = zoneList()
    for (var i = 0; i < zs.length; i++) if (Number(zs[i].id) === Number(id)) return zs[i]
    return zs[0]
  }
  function poisOfZone(zid) {
    var rw = rrpgWorld()
    var out = []
    if (!rw || !rw.POIS) return out
    for (var i = 0; i < rw.POIS.length; i++) {
      var p = rw.POIS[i]
      if (!p) continue
      if (Number(p.zone) === Number(zid)) out.push(p)
    }
    return out
  }
  function skillsOfJob(jobId, style) {
    var S = rpgSkill()
    if (S && typeof S.forJob === 'function') {
      try { return S.forJob(jobId, style) || [] } catch (e) { return [] }
    }
    if (S && S.SKILLS) {
      var out = []
      for (var i = 0; i < S.SKILLS.length; i++) {
        if (S.SKILLS[i].job === jobId && (!style || String(S.SKILLS[i].style || 'single') === String(style))) out.push(S.SKILLS[i])
      }
      return out
    }
    return []
  }

  // ── 아이템 이름 · 스택 · 등급 · 툴팁 수치 ─────────────────────────
  var NAME_CACHE = {}
  var STACK_CACHE = {}
  var RARITY_CACHE = {}
  var STAT_CACHE = {}
  var TIP_BROKEN = false
  var TIP_CTX_CLS = null
  var TIP_FLAG_CLS = null

  function stackOf(id) {
    var sid = String(id || '')
    if (!sid) return null
    if (STACK_CACHE[sid] !== undefined) return STACK_CACHE[sid]
    var st = null
    // 실제 게임에서는 TradeAuction.makeDisplayStack(없는 ID 면 null)을 먼저 쓴다
    try {
      var TA = gObj('TradeAuction')
      if (TA && typeof TA.makeDisplayStack === 'function') st = TA.makeDisplayStack(sid, 1, '', null)
    } catch (e0) { st = null }
    if (!st) { try { st = Item.of(sid) } catch (e) { st = null } }
    if (st) { try { if (st.isEmpty()) st = null } catch (e2) {} }
    STACK_CACHE[sid] = st
    return st
  }
  function prettifyId(id) {
    var s = String(id || '')
    var c = s.indexOf(':')
    if (c >= 0) s = s.substring(c + 1)
    return s.split('_').join(' ')
  }
  function fallbackName(id) {
    var sid = String(id || '')
    if (CC.SHARED_SWORD_NAMES && CC.SHARED_SWORD_NAMES[sid]) return CC.SHARED_SWORD_NAMES[sid]
    var cdef = customDefOf(sid)
    if (cdef) {
      var cn = ''
      try { cn = String(cdef.name || cdef.displayName || cdef.korean || cdef.label || '') } catch (e0) { cn = '' }
      if (cn) return cn
    }
    var jobs = jobList()
    for (var i = 0; i < jobs.length; i++) {
      if (String(jobs[i].weapon || '') === sid && jobs[i].weaponName) return String(jobs[i].weaponName)
    }
    return prettifyId(sid)
  }
  function itemName(id) {
    var sid = String(id || '')
    if (!sid) return ''
    if (NAME_CACHE[sid] !== undefined) return NAME_CACHE[sid]
    var n = ''
    var st = stackOf(sid)
    if (st) { try { n = String(st.getHoverName().getString()) } catch (e0) { n = '' } }
    if (!n || n === sid) n = fallbackName(sid)
    if (!n) n = sid
    NAME_CACHE[sid] = n
    return n
  }

  // ── 커스텀 무기 정의 (있으면 이름·등급·수치를 우선 사용) ──────────
  var CUSTOM_AT = -1
  var CUSTOM_MAP = {}
  function collectCustom() {
    var out = {}
    function add(e, fid) {
      if (e === undefined || e === null) return
      if (typeof e === 'string') { var s = trimStr(e); if (s && !out[s]) out[s] = { id: s }; return }
      if (typeof e !== 'object') return
      var id = ''
      try { id = String(e.id || e.item || e.itemId || e.weapon || '') } catch (e0) { id = '' }
      id = trimStr(id)
      if (!id) id = String(fid || '')
      if (!id) return
      if (!out[id]) out[id] = e
    }
    function scan(obj) {
      if (!obj) return
      var keys = ['WEAPONS', 'ITEMS', 'ALL', 'LIST', 'DEFS', 'WEAPON_LIST', 'CUSTOM_WEAPONS', 'CUSTOM']
      for (var i = 0; i < keys.length; i++) {
        var arr = null
        try { arr = obj[keys[i]] } catch (eK) { arr = null }
        if (!arr) continue
        if (Object.prototype.toString.call(arr) === '[object Array]') {
          for (var k = 0; k < arr.length; k++) add(arr[k], '')
        } else if (typeof arr === 'object') {
          for (var key in arr) {
            if (!arr.hasOwnProperty(key)) continue
            add(arr[key], key)
          }
        }
      }
      // 아이디를 키로 바로 두는 맵 형태 { 'kubejs:무기': { job, ... } }
      for (var own in obj) {
        if (!obj.hasOwnProperty(own)) continue
        if (String(own).indexOf(':') < 0) continue
        add(obj[own], own)
      }
    }
    scan(gObj('RpgCustomWeapons'))
    scan(rpgWeapon())
    return out
  }
  function customDefOf(id) {
    var sid = String(id || '')
    if (!sid) return null
    if (CUSTOM_AT < 0) { CUSTOM_MAP = collectCustom(); CUSTOM_AT = nowMs() }
    return CUSTOM_MAP[sid] || null
  }
  function customNumber(id, keys) {
    var def = customDefOf(id)
    if (!def) return null
    for (var i = 0; i < keys.length; i++) {
      var v = null
      try { v = def[keys[i]] } catch (e0) { v = null }
      if (v !== undefined && v !== null && v !== '') {
        var n = Number(v)
        if (!isNaN(n)) return n
      }
    }
    return null
  }
  function customString(id, keys) {
    var def = customDefOf(id)
    if (!def) return ''
    for (var i = 0; i < keys.length; i++) {
      var v = ''
      try { v = def[keys[i]] } catch (e0) { v = '' }
      if (v !== undefined && v !== null && String(v) !== '') return String(v)
    }
    return ''
  }

  // 등급 — 커스텀 정의 grade/rarity → 없으면 실제 ItemStack.getRarity()
  function rarityOf(id, st) {
    var sid = String(id || '')
    var ck = sid + '|' + (st ? 'st' : 'no')
    if (RARITY_CACHE[ck] !== undefined) return RARITY_CACHE[ck]
    var g = customString(sid, ['grade', 'rarity', 'tierGrade'])
    if (!g && st) {
      try {
        var r = st.getRarity()
        if (r) g = (typeof r.name === 'function') ? String(r.name()) : String(r)
      } catch (e1) { g = '' }
    }
    g = String(g || '').toLowerCase()
    var out = CC.RARITY.common
    if (g.indexOf('myth') >= 0 || g.indexOf('legend') >= 0 || g.indexOf('epic') >= 0 || g.indexOf('영웅') >= 0 || g.indexOf('전설') >= 0 || g.indexOf('에픽') >= 0) out = CC.RARITY.epic
    else if (g.indexOf('rare') >= 0 || g.indexOf('레어') >= 0 || g.indexOf('희귀') >= 0) out = CC.RARITY.rare
    else if (g.indexOf('uncommon') >= 0 || g.indexOf('고급') >= 0) out = CC.RARITY.uncommon
    else if (g.indexOf('normal') >= 0 || g.indexOf('common') >= 0 || g.indexOf('노말') >= 0 || g.indexOf('일반') >= 0) out = CC.RARITY.common
    else {
      for (var k in CC.RARITY) {
        if (CC.RARITY[k].label === g) { out = CC.RARITY[k]; break }
      }
    }
    RARITY_CACHE[ck] = out
    return out
  }

  function cleanLine(c) {
    var s = ''
    try { s = String(c.getString()) } catch (e) { s = String(c) }
    var out = ''
    for (var i = 0; i < s.length; i++) {
      if (s.charCodeAt(i) === 167) { i++; continue }
      out += s.charAt(i)
    }
    return out
  }
  function numIn(t) {
    var m = String(t).match(/-?\d+(?:\.\d+)?/)
    return m ? m[0] : ''
  }
  // 실제 아이템 툴팁에서 공격력·공격 속도를 읽는다 (없으면 빈 값 → 화면은 '—')
  function statsOf(id, st) {
    var sid = String(id || '')
    if (STAT_CACHE[sid] !== undefined) return STAT_CACHE[sid]
    var out = { atk: '', spd: '' }
    // 커스텀 무기 정의에 수치가 있으면 그것을 먼저 쓴다
    var ca = customNumber(sid, ['attackDamage', 'atk', 'damage', 'attack'])
    var cs = customNumber(sid, ['attackSpeed', 'spd', 'speed'])
    if (ca !== null) out.atk = String(ca)
    if (cs !== null) out.spd = String(cs)
    if ((out.atk === '' || out.spd === '') && !TIP_BROKEN && st && mc && mc.level) {
      try {
        if (!TIP_CTX_CLS) {
          TIP_CTX_CLS = Java.loadClass('net.minecraft.world.item.Item$TooltipContext')
          TIP_FLAG_CLS = Java.loadClass('net.minecraft.world.item.TooltipFlag$Default')
        }
        var list = st.getTooltipLines(TIP_CTX_CLS.of(mc.level), mc.player, TIP_FLAG_CLS.NORMAL)
        if (list) {
          for (var i = 0; i < list.size(); i++) {
            var t = cleanLine(list.get(i))
            if (!t) continue
            var low = t.toLowerCase()
            if (out.spd === '' && (t.indexOf('공격 속도') >= 0 || low.indexOf('attack speed') >= 0)) {
              var ns = numIn(t)
              if (ns !== '') { out.spd = ns; continue }
            }
            if (out.atk === '' && (t.indexOf('공격력') >= 0 || t.indexOf('공격 피해') >= 0 || low.indexOf('attack damage') >= 0)) {
              var na = numIn(t)
              if (na !== '') { out.atk = na; continue }
            }
          }
        }
      } catch (eTip) {
        TIP_BROKEN = true
      }
    }
    STAT_CACHE[sid] = out
    return out
  }

  // ── 무기 목록 — global.RpgWeapon + global.RpgCustomWeapons 를 매번 새로 읽는다 ──
  var WD = { list: [], counts: {}, at: -1, total: 0 }
  function customJobOf(cid, def) {
    var j = ''
    try { j = String(def.job || def.cls || def.classId || '') } catch (e0) { j = '' }
    if (!j) { try { j = String(def.jobId || '') } catch (e1) { j = '' } }
    if (j && j !== 'shared' && !inList(CC.JOB_IDS, j)) j = ''
    if (!j) {
      var W = rpgWeapon()
      if (W && typeof W.jobOfItem === 'function') {
        try { j = String(W.jobOfItem(cid) || '') } catch (e2) { j = '' }
      }
    }
    if (j !== 'shared' && !inList(CC.JOB_IDS, j)) j = 'shared'
    return j
  }
  function buildWeapons() {
    var list = []
    var seen = {}
    function push(id, job) {
      var sid = trimStr(id)
      if (!sid || seen[sid]) return
      seen[sid] = 1
      list.push({ id: sid, job: job })
    }
    var W = rpgWeapon()
    var i, k
    if (W) {
      if (W.SHARED_SWORDS) {
        for (i = 0; i < W.SHARED_SWORDS.length; i++) push(W.SHARED_SWORDS[i], 'shared')
      }
      if (W.JOB_WEAPONS) {
        for (i = 0; i < CC.JOB_IDS.length; i++) {
          var jid = CC.JOB_IDS[i]
          var arr = null
          try { arr = W.JOB_WEAPONS[jid] } catch (eA) { arr = null }
          if (!arr) continue
          for (k = 0; k < arr.length; k++) push(arr[k], jid)
        }
      }
    }
    var cmap = collectCustom()
    CUSTOM_MAP = cmap
    CUSTOM_AT = nowMs()
    for (var cid in cmap) {
      if (!cmap.hasOwnProperty(cid) || seen[cid]) continue
      push(cid, customJobOf(cid, cmap[cid]))
    }
    var counts = { all: list.length, shared: 0 }
    for (i = 0; i < CC.JOB_IDS.length; i++) counts[CC.JOB_IDS[i]] = 0
    for (i = 0; i < list.length; i++) {
      var jb = list[i].job
      if (counts[jb] === undefined) counts[jb] = 0
      counts[jb]++
    }
    WD.list = list
    WD.counts = counts
    WD.total = list.length
    WD.at = nowMs()
    return WD
  }
  function refreshWeapons(force) {
    var now = nowMs()
    if (force || WD.at < 0 || now - WD.at > 1000) buildWeapons()
    return WD
  }
  function filterWeapons() {
    refreshWeapons(false)
    var list = WD.list
    var f = ST.filter
    var q = trimStr(ST.search).toLowerCase()
    var tokens = q ? q.split(' ') : []
    var out = []
    for (var i = 0; i < list.length; i++) {
      var e = list[i]
      if (f === 'shared') { if (e.job !== 'shared') continue }
      else if (f !== 'all') { if (e.job !== f) continue }
      if (tokens.length > 0) {
        var hay = String(itemName(e.id) + ' ' + e.id).toLowerCase()
        var ok = true
        for (var t = 0; t < tokens.length; t++) {
          if (tokens[t] && hay.indexOf(tokens[t]) < 0) { ok = false; break }
        }
        if (!ok) continue
      }
      out.push(e)
    }
    return out
  }
  function weaponCount() { refreshWeapons(false); return WD.total }

  function jobOfWeaponId(id) {
    refreshWeapons(false)
    for (var i = 0; i < WD.list.length; i++) if (WD.list[i].id === id) return WD.list[i].job
    return 'shared'
  }
  function acquireLines(e) {
    var id = String(e.id || '')
    var job = e.job
    var jd = job === 'shared' ? null : jobDef(job)
    var l1 = ''
    if (id.indexOf('minecraft:') === 0) {
      if (id === 'minecraft:bow') l1 = '직업 선택 시 1회 지급 (궁수 활)'
      else if (job === 'shared') l1 = '기본 제작 (바닐라 기본 검)'
      else l1 = '바닐라 장비 — 제작 또는 드롭'
    } else if (id.indexOf('kubejs:') === 0) {
      if (jd && jd.weapon === id) l1 = '직업 선택 시 1회 지급 (Lv.1 장비)'
      else l1 = '드롭·보상 전용 (제작 레시피 없음)'
    } else {
      if (CC.NO_CRAFT && CC.NO_CRAFT[id]) l1 = '제작 차단 · 드롭·보상 획득'
      else l1 = '모드 획득 (드롭·전리품·제작)'
    }
    var l2 = ''
    if (job === 'shared') l2 = '전 차원 · 전 직업 공용'
    else if (jd) l2 = 'RRPG에서 ' + jd.label + ' 전용 · 생활 월드는 자유'
    return [l1, l2]
  }

  // ══════════════════════════════════════════════════════════════
  // 7. 상태 · 동작
  // ══════════════════════════════════════════════════════════════
  var ST = { cat: 'weapon', filter: 'all', search: '', selW: '', selJobId: 'warrior', selZone: 1, page: 0 }
  var currentScreen = null
  var searchBox = null

  function setCat(id) {
    var cid = String(id || 'weapon')
    var ok = false
    for (var i = 0; i < CC.CATS.length; i++) if (CC.CATS[i].id === cid) ok = true
    if (!ok) return false
    if (ST.cat !== cid) { ST.cat = cid; playSfxSet('tab') }
    syncSearchBox()
    return true
  }
  function setFilter(id) {
    var fid = String(id || 'all')
    var ok = false
    for (var i = 0; i < CC.FILTERS.length; i++) if (CC.FILTERS[i].id === fid) ok = true
    if (!ok) return false
    if (ST.filter !== fid) {
      ST.filter = fid
      ST.page = 0
      ST.selW = ''
      refreshWeapons(true)
      playSfxSet('click')
    }
    return true
  }
  function setSearch(text) {
    var v = trimStr(text)
    if (v === ST.search) return false
    ST.search = v
    ST.page = 0
    ST.selW = ''
    return true
  }
  function selectWeapon(id) {
    ST.selW = String(id || '')
    playSfxSet('click')
    return true
  }
  function selectJob(id) {
    var jd = jobDef(id)
    if (!jd) return false
    ST.selJobId = jd.id
    playSfxSet('click')
    return true
  }
  function selectZone(id) {
    ST.selZone = Number(id) || 0
    playSfxSet('click')
    return true
  }
  function pageCount(listLen) { return Math.max(1, Math.ceil(listLen / CELL_PER)) }
  function pageStep(dir) {
    if (ST.cat !== 'weapon') return false
    var fl = filterWeapons()
    var pages = pageCount(fl.length)
    var np = ST.page + (dir < 0 ? -1 : 1)
    if (np < 0) np = 0
    if (np > pages - 1) np = pages - 1
    if (np !== ST.page) { ST.page = np; playSfxSet('page') }
    return true
  }
  function ensureWeaponSel() {
    var fl = filterWeapons()
    var found = -1
    for (var i = 0; i < fl.length; i++) if (fl[i].id === ST.selW) { found = i; break }
    if (found < 0) { ST.selW = fl.length > 0 ? fl[0].id : ''; ST.page = 0 }
    var pages = pageCount(fl.length)
    if (ST.page > pages - 1) ST.page = pages - 1
    if (ST.page < 0) ST.page = 0
    return fl
  }

  function placeBoxIn(box, L, rx, ry, rw, rh) {
    if (!box) return
    var x = Math.round(L.ox + rx * L.k)
    var y = Math.round(L.oy + ry * L.k)
    var w = Math.max(8, Math.round(rw * L.k))
    var h = Math.max(8, Math.round(rh * L.k))
    try { box.setX(x) } catch (e1) { try { box.x = x } catch (e2) {} }
    try { box.setY(y) } catch (e3) { try { box.y = y } catch (e4) {} }
    try { box.setWidth(w) } catch (e5) { try { box.width = w } catch (e6) {} }
    try { box.setHeight(h) } catch (e7) { try { box.height = h } catch (e8) {} }
  }
  function syncSearchBox() {
    if (!searchBox) return
    var show = (ST.cat === 'weapon')
    try { searchBox.setVisible(show) } catch (e1) {}
    try { if (String(searchBox.getValue() || '') !== String(ST.search)) searchBox.setValue(String(ST.search)) } catch (e2) {}
    try { if (!show) { searchBox.setFocused(false) } } catch (e3) {}
  }

  // ══════════════════════════════════════════════════════════════
  // 8. 공용 그리기 — 창 · 독 · 머리띠 (Menu_Client 와 같은 모양)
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
    if (!txIcon(g, 'book', WX + 12, 10, 18)) fillRect(g, WX + 15, 13, 12, 12, C.sage)
    drawTextScaled(g, font, '도감', WX + 36, 8, 1.8, C.ink, false)
    var tw = strW(font, '도감') * 1.8
    drawStr(g, font, '· 무기 · 직업 · 구역', Math.round(WX + 36 + tw + 8), 16, C.inkSoft, false)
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
  // 9. 본문 공통 — 바탕 · 분류 탭 · 검색칸 틀
  // ══════════════════════════════════════════════════════════════
  function drawBodyBg(g, font) {
    roundRect(g, BX, BY, BW, BH, 6, JC.bg, JC.edge)
    fillRect(g, BX + 5, BY + 2, BW - 10, 1, JC.hiLine)
    fillRect(g, BX + 3, BY + 3, 2, BH - 6, (0x22FFF7E8 | 0))
  }
  function drawCatTabs(g, font, mx, my, pushClick) {
    for (var i = 0; i < CC.CATS.length; i++) {
      var cat = CC.CATS[i]
      var x = CAT_X0 + i * (CAT_W + CAT_GAP)
      var y = CAT_Y
      var sel = (ST.cat === cat.id)
      var hov = !sel && hit(mx, my, x, y, CAT_W, CAT_H)
      if (sel) {
        roundRect(g, x, y, CAT_W, CAT_H, 4, JC.sage, JC.sageDk)
        fillRect(g, x + 5, y + 2, CAT_W - 10, 1, (0x55FFF9EC | 0))
        fillRect(g, x + 5, y + CAT_H - 3, CAT_W - 10, 1, JC.sageDeep)
      } else {
        roundRect(g, x, y, CAT_W, CAT_H, 4, hov ? JC.cardHi : JC.card, hov ? JC.sage : JC.line)
      }
      drawCenterStr(g, font, fit(font, cat.label, CAT_W - 10), x + CAT_W / 2, y + 5,
        sel ? JC.cream : (hov ? JC.ink : JC.inkSoft), false)
      pushClick(x, y, CAT_W, CAT_H, 'cx:cat:' + cat.id)
    }
  }
  function drawSearchWell(g, font, mx, my) {
    var hov = hit(mx, my, SB_X, SB_Y, SB_W, SB_H)
    roundRect(g, SB_X, SB_Y, SB_W, SB_H, 4, JC.paper, hov ? JC.sage : JC.line)
    fillRect(g, SB_X + 3, SB_Y + 2, SB_W - 6, 1, (0x33FFF7E8 | 0))
    if (trimStr(ST.search) === '') {
      drawStr(g, font, '무기 이름 검색', SB_X + 6, SB_Y + 4, JC.inkFaint, false)
    }
  }
  function drawTopRightInfo(g, font) {
    if (ST.cat === 'weapon') {
      refreshWeapons(false)
      drawRightStr(g, font, '전체 ' + String(WD.total) + '종', BX + BW - 8, SB_Y + 4, JC.inkSoft, false)
    } else if (ST.cat === 'job') {
      var jobs = jobList()
      var totalSkills = 0
      for (var i = 0; i < jobs.length; i++) totalSkills += skillsOfJob(jobs[i].id).length
      drawRightStr(g, font, '직업 ' + jobs.length + '종 · 액티브 스킬 ' + totalSkills + '종', BX + BW - 8, SB_Y + 4, JC.inkSoft, false)
    } else {
      var zs = zoneList()
      drawRightStr(g, font, '구역 ' + Math.max(0, zs.length - 1) + ' · 안전지대 1 · 몬스터 ' + totalMonsters(), BX + BW - 8, SB_Y + 4, JC.inkSoft, false)
    }
  }
  function totalMonsters() {
    var n = 0
    for (var k in CC.ZONE_MONSTERS) {
      if (!CC.ZONE_MONSTERS.hasOwnProperty(k)) continue
      var a = CC.ZONE_MONSTERS[k]
      if (a && a.length) n += a.length
    }
    return n
  }
  function sectionLabel(g, font, x, y, text, col) {
    fillRect(g, x, y + 1, 3, 9, JC.sage)
    fillRect(g, x + 1, y + 2, 1, 7, JC.sageHi)
    drawStr(g, font, text, x + 8, y, col || JC.sageDeep, false)
  }

  // ══════════════════════════════════════════════════════════════
  // 10. 무기 도감 탭
  // ══════════════════════════════════════════════════════════════
  function drawWeaponRail(g, font, mx, my, pushClick) {
    roundRect(g, WR_X, CY, WR_W, CH, 5, JC.card, JC.line)
    fillRect(g, WR_X + 4, CY + 3, WR_W - 8, 1, JC.hiLine)
    sectionLabel(g, font, WR_X + 7, CY + 6, '분류', JC.ink)
    refreshWeapons(false)
    var counts = WD.counts
    for (var i = 0; i < CC.FILTERS.length; i++) {
      var f = CC.FILTERS[i]
      var x = WR_X + 4
      var y = CY + 20 + i * 25
      var w = WR_W - 8
      var h = 22
      var sel = (ST.filter === f.id)
      var hov = !sel && hit(mx, my, x, y, w, h)
      if (sel) {
        roundRect(g, x, y, w, h, 3, JC.sage, JC.sageDk)
        fillRect(g, x + 3, y + 2, w - 6, 1, (0x44FFF9EC | 0))
      } else if (hov) {
        roundRect(g, x, y, w, h, 3, JC.cardHi, JC.sage)
      }
      var dot = (f.id === 'all') ? JC.sageHi : jobColor(f.id)
      fillRect(g, x + 7, y + 8, 6, 6, sel ? JC.cream : dot)
      if (!sel) fillRect(g, x + 7, y + 8, 6, 1, (0x55000000 | 0))
      drawStr(g, font, f.label, x + 17, y + 7, sel ? JC.cream : (hov ? JC.ink : JC.inkSoft), false)
      var cnt = counts[f.id] === undefined ? 0 : counts[f.id]
      drawRightStr(g, font, String(cnt), x + w - 5, y + 7, sel ? JC.sageLight || JC.cream : JC.inkFaint, false)
      pushClick(x, y, w, h, 'cx:filter:' + f.id)
    }
  }
  function drawWeaponCell(g, font, x, y, e, sel, hov) {
    var st = stackOf(e.id)
    if (sel) {
      roundRect(g, x, y, CELL_W, CELL_H, 3, JC.sel, JC.sage)
      boxBorder(g, x + 1, y + 1, CELL_W - 2, CELL_H - 2, JC.sageHi)
    } else if (hov) {
      roundRect(g, x, y, CELL_W, CELL_H, 3, JC.cardHi, JC.sageHi)
    } else {
      roundRect(g, x, y, CELL_W, CELL_H, 3, JC.cell, JC.lineSoft)
    }
    // 왼쪽 직업 색 띠
    fillRect(g, x + 2, y + 5, 2, CELL_H - 10, jobColor(e.job))
    // 아이콘
    if (st) drawItem(g, st, x + 14, y + CELL_H / 2, 1)
    else fillRect(g, x + 10, y + 10, 8, 8, jobColor(e.job))
    // 이름 · 등급
    var nm = fit(font, itemName(e.id), CELL_W - 28)
    drawStr(g, font, nm, x + 23, y + 4, JC.ink, false)
    var rare = rarityOf(e.id, st)
    fillRect(g, x + 24, y + 17, 4, 4, rare.dot)
    drawStr(g, font, rare.label, x + 31, y + 14, rare.color, false)
    var jd = e.job === 'shared' ? null : jobDef(e.job)
    var jtxt = jd ? jd.label : '공용'
    drawRightStr(g, font, jtxt, x + CELL_W - 4, y + 14, JC.inkFaint, false)
  }
  function drawWeaponList(g, font, mx, my, pushClick) {
    roundRect(g, WL_X, CY, WL_W, CH, 5, JC.paper, JC.line)
    fillRect(g, WL_X + 4, CY + 2, WL_W - 8, 1, (0x55FFF7E8 | 0))
    var fl = ensureWeaponSel()
    var pages = pageCount(fl.length)
    drawStr(g, font, '무기 목록', WL_X + 8, CY + 5, JC.ink, false)
    var cntTxt = fl.length + '종'
    drawStr(g, font, '· ' + cntTxt, WL_X + 8 + strW(font, '무기 목록') + 5, CY + 5, JC.inkFaint, false)
    // 페이지 표시 + ◀ ▶
    var pgTxt = (ST.page + 1) + '/' + pages
    var pgW = strW(font, pgTxt)
    var nextX = WL_X + WL_W - 16
    var pgX = nextX - 4 - pgW
    var prevX = pgX - 4 - 12
    var arrowY = CY + 3
    var canPrev = ST.page > 0
    var canNext = ST.page < pages - 1
    var prevHov = canPrev && hit(mx, my, prevX, arrowY, 12, 14)
    var nextHov = canNext && hit(mx, my, nextX, arrowY, 12, 14)
    if (canPrev) {
      if (prevHov) fillRect(g, prevX, arrowY, 12, 14, JC.sageWash)
      drawCenterStr(g, font, '◀', prevX + 6, arrowY + 3, prevHov ? JC.sageDeep : JC.inkSoft, false)
      pushClick(prevX, arrowY, 12, 14, 'cx:page:-1')
    } else drawCenterStr(g, font, '◀', prevX + 6, arrowY + 3, (0x55776C5C | 0), false)
    drawStr(g, font, pgTxt, pgX, CY + 6, JC.inkSoft, false)
    if (canNext) {
      if (nextHov) fillRect(g, nextX, arrowY, 12, 14, JC.sageWash)
      drawCenterStr(g, font, '▶', nextX + 6, arrowY + 3, nextHov ? JC.sageDeep : JC.inkSoft, false)
      pushClick(nextX, arrowY, 12, 14, 'cx:page:1')
    } else drawCenterStr(g, font, '▶', nextX + 6, arrowY + 3, (0x55776C5C | 0), false)
    dashedLine(g, WL_X + 8, CY + 18, WL_W - 16, JC.lineSoft)

    if (fl.length === 0) {
      drawCenterStr(g, font, '검색 결과가 없어요', WL_X + WL_W / 2, CY + 98, JC.inkSoft, false)
      drawCenterStr(g, font, '다른 이름이나 직업으로 찾아보세요', WL_X + WL_W / 2, CY + 112, JC.inkFaint, false)
      return
    }
    var start = ST.page * CELL_PER
    var hovCell = null
    var i
    for (i = 0; i < CELL_PER; i++) {
      var idx = start + i
      if (idx >= fl.length) break
      var e = fl[idx]
      var col = i % CELL_COLS
      var row = Math.floor(i / CELL_COLS)
      var x = WL_X + 4 + col * (CELL_W + 4)
      var y = GRID_Y + row * (CELL_H + 2)
      var sel = (e.id === ST.selW)
      var hov = !sel && hit(mx, my, x, y, CELL_W, CELL_H)
      if (hov) { hovCell = { x: x, y: y, e: e }; continue }
      drawWeaponCell(g, font, x, y, e, sel, false)
    }
    if (hovCell) drawWeaponCell(g, font, hovCell.x, hovCell.y, hovCell.e, false, true)
    for (i = 0; i < CELL_PER; i++) {
      var idx2 = start + i
      if (idx2 >= fl.length) break
      var e2 = fl[idx2]
      var col2 = i % CELL_COLS
      var row2 = Math.floor(i / CELL_COLS)
      var x2 = WL_X + 4 + col2 * (CELL_W + 4)
      var y2 = GRID_Y + row2 * (CELL_H + 2)
      pushClick(x2, y2, CELL_W, CELL_H, 'cx:wsel:' + e2.id)
    }
  }
  function drawWeaponDetail(g, font, mx, my) {
    var x0 = WD_X, y0 = CY, w = WD_W, h = CH
    roundRect(g, x0, y0, w, h, 5, JC.paper, JC.line)
    fillRect(g, x0 + 4, y0 + 2, w - 8, 1, (0x66FFF7E8 | 0))
    var fl = ensureWeaponSel()
    var selE = null
    for (var i = 0; i < fl.length; i++) if (fl[i].id === ST.selW) { selE = fl[i]; break }
    if (!selE) {
      if (!txIcon(g, 'book', x0 + w / 2 - 16, y0 + 60, 32)) fillRect(g, x0 + w / 2 - 12, y0 + 64, 24, 24, JC.card)
      drawCenterStr(g, font, '표시할 무기가 없어요', x0 + w / 2, y0 + 100, JC.inkSoft, false)
      return
    }
    var id = selE.id
    var st = stackOf(id)
    var jd = selE.job === 'shared' ? null : jobDef(selE.job)
    var rare = rarityOf(id, st)
    var stats = statsOf(id, st)

    // ── 머리 — 아이콘 · 이름 · 직업/등급 · 아이디 ──
    var wellX = x0 + 10, wellY = y0 + 6, wellS = 42
    roundRect(g, wellX, wellY, wellS, wellS, 4, JC.cardHi, JC.line)
    fillRect(g, wellX + 2, wellY + 1, wellS - 4, 1, JC.hiLine)
    if (st) drawItem(g, st, wellX + wellS / 2, wellY + wellS / 2, 2.25)
    else fillRect(g, wellX + 16, wellY + 16, 10, 10, jobColor(selE.job))

    var tx = x0 + 58
    var tw = x0 + w - 8 - tx
    var nmTxt = fit(font, itemName(id), Math.floor(tw / 1.2) - 2)
    drawTextScaled(g, font, nmTxt, tx, y0 + 7, 1.2, JC.ink, false)

    // 직업 칩 + 등급
    var jlabel = jd ? (jd.label + ' 전용') : '공용'
    var chipW = Math.max(40, strW(font, jlabel) + 18)
    var chipY = y0 + 24
    roundRect(g, tx, chipY, chipW, 14, 3, JC.cardHi, JC.line)
    fillRect(g, tx + 5, chipY + 4, 6, 6, jobColor(selE.job))
    drawStr(g, font, jlabel, tx + 14, chipY + 3, JC.ink, false)
    fillRect(g, tx + chipW + 7, chipY + 5, 5, 5, rare.dot)
    drawStr(g, font, rare.label, tx + chipW + 15, chipY + 3, rare.color, false)
    // 아이디
    drawStr(g, font, fit(font, id, tw), tx, y0 + 41, JC.inkFaint, false)

    fillRect(g, x0 + 10, y0 + 52, w - 20, 1, JC.lineSoft)

    // ── 기본 성능 (2×2) ──
    var gx1 = x0 + 12, gx2 = x0 + 118, colW = 94
    var rowA = y0 + 57, rowB = y0 + 69
    drawStr(g, font, '공격력', gx1, rowA, JC.inkFaint, false)
    drawRightStr(g, font, stats.atk !== '' ? stats.atk : '—', gx1 + colW, rowA, JC.sageDeep, false)
    drawStr(g, font, '공격 속도', gx2 - 6, rowA, JC.inkFaint, false)
    drawRightStr(g, font, stats.spd !== '' ? stats.spd : '—', gx2 + colW - 6, rowA, JC.sageDeep, false)
    drawStr(g, font, '직업', gx1, rowB, JC.inkFaint, false)
    drawRightStr(g, font, jd ? jd.label + ' 전용' : '공용', gx1 + colW, rowB, JC.sageDeep, false)
    drawStr(g, font, '등급', gx2 - 6, rowB, JC.inkFaint, false)
    drawRightStr(g, font, rare.label, gx2 + colW - 6, rowB, rare.color, false)

    // 한 줄 안내 (직업 무기만 — 공용은 아래 획득 안내에 표시)
    if (jd) {
      var note = ''
      if (jd.weapon === id && jd.weaponBonus > 0) note = 'RRPG 직업 보너스 +' + jd.weaponBonus + ' (레벨 보정 별도)'
      else note = 'RRPG 차원에서 ' + jd.label + ' 전용'
      drawStr(g, font, fit(font, note, w - 24), x0 + 12, y0 + 82, JC.gold, false)
    }

    fillRect(g, x0 + 10, y0 + 94, w - 20, 1, JC.lineSoft)

    // ── 직업 스킬 (2026-12-24: '스킬 연동' 표기 제거 — 평타 자동 발동 없음, 스킬은 지정 단축키로만) ──
    var isRogueWeapon = !!(jd && jd.id === 'rogue')
    var isWarriorWeapon = !!(jd && jd.id === 'warrior')
    var isArcherWeapon = !!(jd && jd.id === 'archer')
    var isMageWeaponJob = !!(jd && jd.id === 'mage')
    var isShamanWeaponJob = !!(jd && jd.id === 'shaman')
    var skillLinkLabel = isRogueWeapon ? '직업 스킬 (단도 / 쌍도)'
      : (isWarriorWeapon ? '직업 스킬 (검방 / 대검)'
        : (isArcherWeapon ? '직업 스킬 (단궁 / 장궁)'
          : (isMageWeaponJob ? '직업 스킬 (지팡이 / 마도서)'
            : (isShamanWeaponJob ? '직업 스킬 (부적 / 부채)' : '직업 스킬'))))
    sectionLabel(g, font, x0 + 10, y0 + 97, skillLinkLabel, JC.sageDeep)
    var sy = y0 + 110
    if (!jd) {
      drawStr(g, font, '공용 무기 — 직업 전용 스킬 없음', x0 + 12, sy, JC.inkSoft, false)
      drawStr(g, font, '어떤 직업이든 일반 공격으로 사용', x0 + 12, sy + 11, JC.inkFaint, false)
    } else {
      var pLines = wrapText(font, '패시브 · ' + jd.passive, w - 26)
      if ((isMageWeaponJob || isShamanWeaponJob) && pLines.length > 1) { pLines.length = 1; pLines[0] = fit(font, pLines[0], w - 26) }
      else if (pLines.length > 2) { pLines[1] = fit(font, pLines[1] + '…', w - 26); pLines.length = 2 }
      for (var p = 0; p < pLines.length; p++) { drawStr(g, font, pLines[p], x0 + 12, sy, JC.inkSoft, false); sy += 10 }
      sy += 3
      var sl = skillsOfJob(jd.id)
      if (isRogueWeapon) {
        // 도적 무기 — 5노드를 단도 / 쌍도 이름 병기로 보여 준다
        var slD = skillsOfJob('rogue', 'dual')
        for (var sr = 0; sr < sl.length && sr < 5; sr++) {
          var skR = sl[sr]
          var skD = slD.length > sr ? slD[sr] : null
          var rName = 'Lv.' + skR.unlock + ' ' + skR.name + (skD ? (' / ' + skD.name) : '')
          drawScaledFit(g, font, rName, x0 + 12, sy, w - 24 - 84, JC.ink, false)
          var cdTxtR = '쿨 ' + skR.cooldownSec + '초' + (skR.manaCost > 0 ? (' · 마나 ' + skR.manaCost) : '')
          drawRightStr(g, font, cdTxtR, x0 + w - 10, sy, JC.sageDeep, false)
          sy += 11
        }
      } else if (isWarriorWeapon) {
        // 전사 무기 — 5노드를 검방 / 대검 이름 병기로 보여 준다
        var slW = skillsOfJob('warrior', 'greatsword')
        for (var sw = 0; sw < sl.length && sw < 5; sw++) {
          var skW = sl[sw]
          var skG = slW.length > sw ? slW[sw] : null
          var wName = 'Lv.' + skW.unlock + ' ' + skW.name + (skG ? (' / ' + skG.name) : '')
          drawScaledFit(g, font, wName, x0 + 12, sy, w - 24 - 84, JC.ink, false)
          var cdTxtW = '쿨 ' + skW.cooldownSec + '초' + (skW.manaCost > 0 ? (' · 마나 ' + skW.manaCost) : '')
          drawRightStr(g, font, cdTxtW, x0 + w - 10, sy, JC.sageDeep, false)
          sy += 11
        }
      } else if (isArcherWeapon) {
        // 궁수 무기 — 5노드를 단궁 / 장궁 이름 병기로 보여 준다
        var slL = skillsOfJob('archer', 'longbow')
        for (var sa = 0; sa < sl.length && sa < 5; sa++) {
          var skA = sl[sa]
          var skL = slL.length > sa ? slL[sa] : null
          var aName = 'Lv.' + skA.unlock + ' ' + skA.name + (skL ? (' / ' + skL.name) : '')
          drawScaledFit(g, font, aName, x0 + 12, sy, w - 24 - 84, JC.ink, false)
          var cdTxtA = '쿨 ' + skA.cooldownSec + '초' + (skA.manaCost > 0 ? (' · 마나 ' + skA.manaCost) : '')
          drawRightStr(g, font, cdTxtA, x0 + w - 10, sy, JC.sageDeep, false)
          sy += 11
        }
      } else if (isMageWeaponJob) {
        // 법사 무기 — 지팡이 / 마도서 두 트리 이름을 나란히 보여 주고, 이 무기가 어느 트리인지 알려 준다
        var slT = skillsOfJob('mage', 'tome')
        var isTomeW = false
        try {
          var MSx = (typeof global !== 'undefined' && global) ? global.RpgMageStyle : null
          if (MSx && typeof MSx.isTome === 'function') isTomeW = !!MSx.isTome(id)
        } catch (eMT) {}
        drawScaledFit(g, font, '이 무기 트리: ' + (isTomeW ? '마도서 — 속사·단일 폭딜' : '지팡이 — 광역·대폭발'), x0 + 12, sy, w - 24, JC.sageDeep, false)
        sy += 10
        for (var sm = 0; sm < sl.length && sm < 5; sm++) {
          var skM = sl[sm]
          var skT = slT.length > sm ? slT[sm] : null
          var mName = 'Lv.' + skM.unlock + ' ' + skM.name + (skT ? (' / ' + skT.name) : '')
          drawScaledFit(g, font, mName, x0 + 12, sy, w - 24, JC.ink, false)
          sy += 8
        }
      } else if (isShamanWeaponJob) {
        // 도사 무기 — 부적 / 부채 두 트리 이름을 나란히 보여 주고, 이 무기가 어느 트리인지 알려 준다
        var slFan = skillsOfJob('shaman', 'fan')
        var isFanW = false
        try {
          var SSx = (typeof global !== 'undefined' && global) ? global.RpgShamanStyle : null
          if (SSx && typeof SSx.isFanId === 'function') isFanW = !!SSx.isFanId(id)
        } catch (eSH) {}
        drawScaledFit(g, font, '이 무기 트리: ' + (isFanW ? '부채 — 바람 딜·CC·밀어내기' : '부적 — 힐·결계·정화'), x0 + 12, sy, w - 24, JC.sageDeep, false)
        sy += 10
        for (var sf = 0; sf < sl.length && sf < 5; sf++) {
          var skSh = sl[sf]
          var skFan = slFan.length > sf ? slFan[sf] : null
          var shName = 'Lv.' + skSh.unlock + ' ' + skSh.name + (skFan ? (' / ' + skFan.name) : '')
          drawScaledFit(g, font, shName, x0 + 12, sy, w - 24, JC.ink, false)
          sy += 8
        }
      } else {
        for (var s = 0; s < sl.length && s < 5; s++) {
          var sk = sl[s]
          drawStr(g, font, 'Lv.' + sk.unlock + ' ' + sk.name, x0 + 12, sy, JC.ink, false)
          var cdTxt = '쿨 ' + sk.cooldownSec + '초' + (sk.manaCost > 0 ? (' · 마나 ' + sk.manaCost) : '')
          drawRightStr(g, font, cdTxt, x0 + w - 10, sy, JC.sageDeep, false)
          sy += 11
        }
      }
      if (sl.length === 0) drawStr(g, font, '등록된 스킬 없음', x0 + 12, sy, JC.inkFaint, false)
    }

    fillRect(g, x0 + 10, y0 + 174, w - 20, 1, JC.lineSoft)

    // ── 획득 안내 ──
    sectionLabel(g, font, x0 + 10, y0 + 176, '획득 안내', JC.sageDeep)
    var acq = acquireLines(selE)
    drawStr(g, font, fit(font, acq[0], w - 24), x0 + 12, y0 + 186, JC.ink, false)
    drawStr(g, font, fit(font, acq[1], w - 24), x0 + 12, y0 + 195, JC.inkFaint, false)
  }

  // ══════════════════════════════════════════════════════════════
  // 11. 직업 · 스킬 도감 탭
  // ══════════════════════════════════════════════════════════════
  function drawJobRail(g, font, mx, my, pushClick) {
    roundRect(g, JR_X, CY, JR_W, CH, 5, JC.card, JC.line)
    fillRect(g, JR_X + 4, CY + 3, JR_W - 8, 1, JC.hiLine)
    sectionLabel(g, font, JR_X + 7, CY + 6, '직업', JC.ink)
    var jobs = jobList()
    var st = rpgState()
    var curId = st ? String(st.job || '') : ''
    for (var i = 0; i < jobs.length; i++) {
      var jd = jobs[i]
      var x = JR_X + 5
      var y = CY + 20 + i * 36
      var w = JR_W - 10
      var h = 34
      var sel = (ST.selJobId === jd.id)
      var hov = !sel && hit(mx, my, x, y, w, h)
      if (sel) {
        roundRect(g, x, y, w, h, 3, JC.sage, JC.sageDk)
        fillRect(g, x + 3, y + 2, w - 6, 1, (0x44FFF9EC | 0))
      } else if (hov) {
        roundRect(g, x, y, w, h, 3, JC.cardHi, JC.sage)
      }
      var col = (Number(jd.color) | 0) || JC.shared
      fillRect(g, x + 5, y + 5, 3, h - 10, sel ? JC.cream : col)
      drawTextScaled(g, font, jd.label, x + 13, y + 6, 1.15, sel ? JC.cream : JC.ink, false)
      if (curId === jd.id) drawRightStr(g, font, '현재', x + w - 5, y + 7, sel ? JC.cream : JC.sageDeep, false)
      drawStr(g, font, fit(font, jd.role, w - 18), x + 13, y + 20, sel ? JC.cream : JC.inkSoft, false)
      pushClick(x, y, w, h, 'cx:job:' + jd.id)
    }
  }
  function skillDetailParts(sk) {
    var parts = []
    if (sk.coef > 0) {
      if (sk.rays > 0) parts.push(sk.rays + '발 · 계수 ' + Math.round(sk.coef * 100) + '%')
      else parts.push('계수 ' + Math.round(sk.coef * 100) + '%')
    } else if (sk.range > 0) parts.push('사거리 ' + sk.range + '칸')
    if (sk.reduce > 0) parts.push('받는 피해 -' + Math.round(sk.reduce * 100) + '%')
    if (sk.durationTicks > 0) parts.push(Math.round(sk.durationTicks / 20) + '초 지속')
    if (sk.radius > 0) parts.push('반경 ' + sk.radius + '칸')
    if (sk.knockback > 0) parts.push('넉백 ' + sk.knockback)
    return parts
  }
  function fitParts(font, parts, maxW) {
    var out = ''
    for (var i = 0; i < parts.length; i++) {
      var next = out === '' ? String(parts[i]) : (out + ' · ' + parts[i])
      if (strW(font, next) > maxW) break
      out = next
    }
    if (out === '' && parts.length > 0) out = fit(font, parts[0], maxW)
    return out
  }
  function drawSkillCard(g, font, sk, x, y, w, h) {
    roundRect(g, x, y, w, h, 4, JC.cardHi, JC.line)
    fillRect(g, x + 3, y + 2, w - 6, 2, JC.sage)
    drawStr(g, font, fit(font, sk.name, w - 46), x + 7, y + 6, JC.ink, false)
    var lvTxt = 'Lv.' + sk.unlock
    var lvW = Math.max(26, strW(font, lvTxt) + 10)
    roundRect(g, x + w - 5 - lvW, y + 4, lvW, 12, 3, sk.ult ? JC.gold : JC.sage, sk.ult ? (0xFF6A4E14 | 0) : JC.sageDk)
    drawCenterStr(g, font, lvTxt, x + w - 5 - lvW / 2, y + 6, sk.ult ? JC.cream : JC.cream, false)
    drawStr(g, font, fit(font, String(sk.effectShort || sk.effectLong || ''), w - 14), x + 7, y + 19, JC.sageDeep, false)
    var cdTxt = '쿨 ' + sk.cooldownSec + '초 · ' + (sk.manaCost > 0 ? ('마나 ' + sk.manaCost) : '마나 없음')
    drawStr(g, font, fit(font, cdTxt, w - 14), x + 7, y + 29, JC.ink, false)
    drawStr(g, font, fit(font, fitParts(font, skillDetailParts(sk), w - 14), w - 14), x + 7, y + 38, JC.inkFaint, false)
  }
  function drawJobDetail(g, font) {
    var x0 = JD_X, y0 = CY, w = JD_W, h = CH
    roundRect(g, x0, y0, w, h, 5, JC.paper, JC.line)
    fillRect(g, x0 + 4, y0 + 2, w - 8, 1, (0x66FFF7E8 | 0))
    var jd = jobDef(ST.selJobId) || jobList()[0]
    if (!jd) { drawCenterStr(g, font, '직업 정보가 없어요', x0 + w / 2, y0 + 96, JC.inkSoft, false); return }
    var st = rpgState()
    var isCur = !!(st && String(st.job || '') === jd.id)
    var col = (Number(jd.color) | 0) || JC.sage

    // 머리글
    fillRect(g, x0 + 12, y0 + 9, 4, 14, col)
    drawTextScaled(g, font, jd.label, x0 + 20, y0 + 7, 1.5, JC.ink, false)
    var nw = strW(font, jd.label) * 1.5
    drawStr(g, font, jd.role, Math.round(x0 + 20 + nw + 8), y0 + 12, JC.inkSoft, false)
    if (isCur) {
      var chip = '현재 직업'
      var cw = strW(font, chip) + 16
      roundRect(g, x0 + w - 12 - cw, y0 + 8, cw, 15, 3, JC.sage, JC.sageDk)
      drawCenterStr(g, font, chip, x0 + w - 12 - cw / 2, y0 + 11, JC.cream, false)
    } else {
      drawRightStr(g, font, '직업 초기화권으로 변경', x0 + w - 12, y0 + 12, JC.inkFaint, false)
    }

    // 주요 스탯 · 무기 · 마나
    var ix = x0 + 14, iy = y0 + 28
    drawStr(g, font, '주요 스탯', ix, iy, JC.inkFaint, false)
    drawStr(g, font, String(jd.mainStats || '—'), ix + 52, iy, JC.sageDeep, false)
    drawStr(g, font, '대표 무기', ix + 140, iy, JC.inkFaint, false)
    drawStr(g, font, String(jd.weaponName || '—'), ix + 192, iy, JC.sageDeep, false)
    var manaTxt = '마나 사용 (최대 100 + 레벨×2)'
    drawStr(g, font, '마나', ix + 286, iy, JC.inkFaint, false)
    drawStr(g, font, manaTxt, ix + 314, iy, JC.sageDeep, false)

    // 패시브 상자
    var pboxY = y0 + 41
    roundRect(g, x0 + 12, pboxY, w - 24, 24, 4, JC.card, JC.line)
    fillRect(g, x0 + 15, pboxY + 2, w - 30, 1, JC.hiLine)
    fillRect(g, x0 + 18, pboxY + 7, 3, 9, JC.sage)
    drawStr(g, font, '패시브', x0 + 25, pboxY + 7, JC.sageDeep, false)
    var passTxt = fit(font, String(jd.passive || '—'), w - 24 - 78)
    drawStr(g, font, passTxt, x0 + 68, pboxY + 7, JC.ink, false)

    // Lv.1 장비 세트 — 라벨 옆에서 조각 단위로 줄맞춤
    var gLabel = 'Lv.1 장비'
    drawStr(g, font, gLabel, x0 + 14, y0 + 69, JC.inkFaint, false)
    var gx = x0 + 14 + strW(font, gLabel) + 10
    var gParts = []
    if (jd.gearNames && jd.gearNames.length) { for (var gi = 0; gi < jd.gearNames.length; gi++) gParts.push(jd.gearNames[gi]) }
    else gParts.push('—')
    var gLines = wrapParts(font, gParts, '·', x0 + w - 14 - gx)
    for (var gl = 0; gl < gLines.length && gl < 2; gl++) {
      drawStr(g, font, gl === 0 ? gLines[gl] : fit(font, gLines[gl], x0 + w - 14 - gx), gx, y0 + 69 + gl * 10, JC.inkSoft, false)
    }

    fillRect(g, x0 + 12, y0 + 90, w - 24, 1, JC.lineSoft)

    // 액티브 스킬 5종(Lv.1·5·10·20·30) — 도적 단도/쌍도 · 전사 검방/대검 · 궁수 단궁/장궁 · 법사 지팡이/마도서 두 트리를 나란히 보여 준다
    var sl = skillsOfJob(jd.id)
    var isRogueJob = (jd.id === 'rogue')
    var isWarriorJob = (jd.id === 'warrior')
    var isArcherJob = (jd.id === 'archer')
    var isMageJob = (jd.id === 'mage')
    var isShamanJob = (jd.id === 'shaman')
    if (isRogueJob) {
      sectionLabel(g, font, x0 + 12, y0 + 93, '액티브 스킬 5종 (단도 / 쌍도)', JC.sageDeep)
      drawRightStr(g, font, '무기 자세에 따라 자동 전환', x0 + w - 12, y0 + 94, JC.inkFaint, false)
    } else if (isWarriorJob) {
      sectionLabel(g, font, x0 + 12, y0 + 93, '액티브 스킬 5종 (검방 / 대검)', JC.sageDeep)
      drawRightStr(g, font, '무기 자세에 따라 자동 전환', x0 + w - 12, y0 + 94, JC.inkFaint, false)
    } else if (isArcherJob) {
      sectionLabel(g, font, x0 + 12, y0 + 93, '액티브 스킬 5종 (단궁 / 장궁)', JC.sageDeep)
      drawRightStr(g, font, '활 자세에 따라 자동 전환', x0 + w - 12, y0 + 94, JC.inkFaint, false)
    } else if (isMageJob) {
      sectionLabel(g, font, x0 + 12, y0 + 93, '액티브 스킬 5종 (지팡이 / 마도서)', JC.sageDeep)
      drawRightStr(g, font, '무기 자세에 따라 자동 전환', x0 + w - 12, y0 + 94, JC.inkFaint, false)
    } else if (isShamanJob) {
      sectionLabel(g, font, x0 + 12, y0 + 93, '액티브 스킬 5종 (부적 / 부채)', JC.sageDeep)
      drawRightStr(g, font, '무기 자세에 따라 자동 전환', x0 + w - 12, y0 + 94, JC.inkFaint, false)
    } else {
      sectionLabel(g, font, x0 + 12, y0 + 93, '액티브 스킬 5종', JC.sageDeep)
      drawRightStr(g, font, 'RRPG 전용 · 스킬 탭에서 단축키 지정', x0 + w - 12, y0 + 94, JC.inkFaint, false)
    }
    if (sl.length === 0) {
      drawCenterStr(g, font, '등록된 스킬 없음', x0 + w / 2, y0 + 130, JC.inkSoft, false)
    } else if (isRogueJob || isMageJob) {
      var slAlt = skillsOfJob(jd.id, isMageJob ? 'tome' : 'dual')
      var colW = Math.floor((w - 36) / 2)
      var colR = x0 + 14 + colW + 8
      drawStr(g, font, isMageJob ? '지팡이 — 광역·대폭발' : '단도 — 단일·암살', x0 + 14, y0 + 103, isMageJob ? (0xFFB8862E | 0) : (0xFFB6444C | 0), false)
      drawStr(g, font, isMageJob ? '마도서 — 속사·단일 폭딜' : '쌍도 — 연타·교차', colR, y0 + 103, JC.sageDeep, false)
      fillRect(g, x0 + 14 + colW + 3, y0 + 102, 1, 84, JC.lineSoft)
      for (var sr = 0; sr < 5; sr++) {
        var skS = sl.length > sr ? sl[sr] : null
        var skD2 = slAlt.length > sr ? slAlt[sr] : null
        var ry2 = y0 + 113 + sr * 17
        if (skS) {
          drawScaledFit(g, font, 'Lv.' + skS.unlock + ' ' + skS.name, x0 + 14, ry2, colW - 2, JC.ink, false)
          drawScaledFit(g, font, String(skS.effectShort || ''), x0 + 14, ry2 + 8, colW - 2, JC.inkFaint, false)
        }
        if (skD2) {
          drawScaledFit(g, font, 'Lv.' + skD2.unlock + ' ' + skD2.name, colR, ry2, colW - 2, JC.ink, false)
          drawScaledFit(g, font, String(skD2.effectShort || ''), colR, ry2 + 8, colW - 2, JC.inkFaint, false)
        }
      }
    } else if (isWarriorJob) {
      var slGreat = skillsOfJob('warrior', 'greatsword')
      var wColW = Math.floor((w - 36) / 2)
      var wColR = x0 + 14 + wColW + 8
      drawStr(g, font, '검방 — 탱킹·보호', x0 + 14, y0 + 103, (0xFF9A7428 | 0), false)
      drawStr(g, font, '대검 — 파쇄·광전사', wColR, y0 + 103, (0xFFB4552A | 0), false)
      fillRect(g, x0 + 14 + wColW + 3, y0 + 102, 1, 84, JC.lineSoft)
      for (var wr = 0; wr < 5; wr++) {
        var skWS = sl.length > wr ? sl[wr] : null
        var skWG = slGreat.length > wr ? slGreat[wr] : null
        var ryW = y0 + 113 + wr * 17
        if (skWS) {
          drawScaledFit(g, font, 'Lv.' + skWS.unlock + ' ' + skWS.name, x0 + 14, ryW, wColW - 2, JC.ink, false)
          drawScaledFit(g, font, String(skWS.effectShort || ''), x0 + 14, ryW + 8, wColW - 2, JC.inkFaint, false)
        }
        if (skWG) {
          drawScaledFit(g, font, 'Lv.' + skWG.unlock + ' ' + skWG.name, wColR, ryW, wColW - 2, JC.ink, false)
          drawScaledFit(g, font, String(skWG.effectShort || ''), wColR, ryW + 8, wColW - 2, JC.inkFaint, false)
        }
      }
    } else if (isArcherJob) {
      var slLong = skillsOfJob('archer', 'longbow')
      var aColW = Math.floor((w - 36) / 2)
      var aColR = x0 + 14 + aColW + 8
      drawStr(g, font, '단궁 — 속사·기동·연타', x0 + 14, y0 + 103, (0xFF1E8A66 | 0), false)
      drawStr(g, font, '장궁 — 저격·관통·포격', aColR, y0 + 103, (0xFF14606E | 0), false)
      fillRect(g, x0 + 14 + aColW + 3, y0 + 102, 1, 84, JC.lineSoft)
      for (var ar = 0; ar < 5; ar++) {
        var skAS = sl.length > ar ? sl[ar] : null
        var skAL = slLong.length > ar ? slLong[ar] : null
        var ryA = y0 + 113 + ar * 17
        if (skAS) {
          drawScaledFit(g, font, 'Lv.' + skAS.unlock + ' ' + skAS.name, x0 + 14, ryA, aColW - 2, JC.ink, false)
          drawScaledFit(g, font, String(skAS.effectShort || ''), x0 + 14, ryA + 8, aColW - 2, JC.inkFaint, false)
        }
        if (skAL) {
          drawScaledFit(g, font, 'Lv.' + skAL.unlock + ' ' + skAL.name, aColR, ryA, aColW - 2, JC.ink, false)
          drawScaledFit(g, font, String(skAL.effectShort || ''), aColR, ryA + 8, aColW - 2, JC.inkFaint, false)
        }
      }
    } else if (isShamanJob) {
      var slFanJ = skillsOfJob('shaman', 'fan')
      var sColW = Math.floor((w - 36) / 2)
      var sColR = x0 + 14 + sColW + 8
      drawStr(g, font, '부적 — 힐·결계·정화', x0 + 14, y0 + 103, (0xFF1E8A7A | 0), false)
      drawStr(g, font, '부채 — 바람 딜·CC·밀어내기', sColR, y0 + 103, (0xFF1B6E4E | 0), false)
      fillRect(g, x0 + 14 + sColW + 3, y0 + 102, 1, 84, JC.lineSoft)
      for (var shr = 0; shr < 5; shr++) {
        var skShS = sl.length > shr ? sl[shr] : null
        var skShF = slFanJ.length > shr ? slFanJ[shr] : null
        var ryS = y0 + 113 + shr * 17
        if (skShS) {
          drawScaledFit(g, font, 'Lv.' + skShS.unlock + ' ' + skShS.name, x0 + 14, ryS, sColW - 2, JC.ink, false)
          drawScaledFit(g, font, String(skShS.effectShort || ''), x0 + 14, ryS + 8, sColW - 2, JC.inkFaint, false)
        }
        if (skShF) {
          drawScaledFit(g, font, 'Lv.' + skShF.unlock + ' ' + skShF.name, sColR, ryS, sColW - 2, JC.ink, false)
          drawScaledFit(g, font, String(skShF.effectShort || ''), sColR, ryS + 8, sColW - 2, JC.inkFaint, false)
        }
      }
    } else {
      for (var s = 0; s < sl.length && s < 5; s++) {
        var sk = sl[s]
        var ry = y0 + 101 + s * 19
        drawStr(g, font, 'Lv.' + sk.unlock + ' ' + sk.name + ' · ' + String(sk.triggerShort || ''), x0 + 14, ry, JC.ink, false)
        var cdTxt = '쿨타임 ' + sk.cooldownSec + '초 · ' + (sk.manaCost > 0 ? ('마나 ' + sk.manaCost) : '마나 없음')
        drawRightStr(g, font, cdTxt, x0 + w - 12, ry, sk.ult ? JC.gold : JC.sageDeep, false)
        var eTxt = String(sk.effectShort || '')
        var pTxt = fitParts(font, skillDetailParts(sk), w - 24)
        var both = pTxt ? (eTxt + ' · ' + pTxt) : eTxt
        if (strW(font, both) > w - 24) both = eTxt
        drawStr(g, font, both, x0 + 14, ry + 9, JC.inkFaint, false)
      }
    }
    drawStr(g, font, fit(font, '모든 스킬은 RRPG 전용 · 직업 변경 시 스탯 포인트 무료 초기화', w - 28), x0 + 14, y0 + 197, JC.inkFaint, false)
  }

  // ══════════════════════════════════════════════════════════════
  // 12. 구역 · 몬스터 도감 탭
  // ══════════════════════════════════════════════════════════════
  function zoneLabelOf(z) {
    if (!z) return ''
    return Number(z.id) === 0 ? '안전지대' : String(z.name || z.short || '')
  }
  function drawZoneRail(g, font, mx, my, pushClick) {
    roundRect(g, ZR_X, CY, ZR_W, CH, 5, JC.card, JC.line)
    fillRect(g, ZR_X + 4, CY + 3, ZR_W - 8, 1, JC.hiLine)
    sectionLabel(g, font, ZR_X + 7, CY + 6, '구역', JC.ink)
    var zs = zoneList()
    for (var i = 0; i < zs.length; i++) {
      var z = zs[i]
      var x = ZR_X + 5
      var y = CY + 20 + i * 36
      var w = ZR_W - 10
      var h = 34
      var sel = (Number(ST.selZone) === Number(z.id))
      var hov = !sel && hit(mx, my, x, y, w, h)
      if (sel) {
        roundRect(g, x, y, w, h, 3, JC.sage, JC.sageDk)
        fillRect(g, x + 3, y + 2, w - 6, 1, (0x44FFF9EC | 0))
      } else if (hov) {
        roundRect(g, x, y, w, h, 3, JC.cardHi, JC.sage)
      }
      var zc = (Number(z.color) | 0) || JC.sage
      fillRect(g, x + 5, y + 5, 4, h - 10, sel ? JC.cream : zc)
      drawTextScaled(g, font, zoneLabelOf(z), x + 14, y + 6, 1.15, sel ? JC.cream : JC.ink, false)
      var sub = Number(z.id) === 0 ? String(z.name || '모험가 마을') : String(z.lvText || '')
      drawStr(g, font, fit(font, sub, w - 20), x + 14, y + 20, sel ? JC.cream : JC.inkSoft, false)
      pushClick(x, y, w, h, 'cx:zone:' + z.id)
    }
  }
  function drawZoneDetail(g, font, mx, my) {
    var x0 = ZD_X, y0 = CY, w = ZD_W, h = CH
    roundRect(g, x0, y0, w, h, 5, JC.paper, JC.line)
    fillRect(g, x0 + 4, y0 + 2, w - 8, 1, (0x66FFF7E8 | 0))
    var z = zoneById(ST.selZone)
    if (!z) { drawCenterStr(g, font, '구역 정보가 없어요', x0 + w / 2, y0 + 96, JC.inkSoft, false); return }
    var zid = Number(z.id) || 0
    var zc = (Number(z.color) | 0) || JC.sage

    // 머리글
    fillRect(g, x0 + 12, y0 + 8, 4, 14, zc)
    var title = zid === 0 ? '안전지대 · 모험가 마을' : (String(z.shell || '') + ' · ' + String(z.name || ''))
    drawTextScaled(g, font, title, x0 + 20, y0 + 7, 1.35, JC.ink, false)
    var chip = zid === 0 ? '안전지대' : ('권장 ' + String(z.lvText || ''))
    var cw = Math.max(44, strW(font, chip) + 16)
    roundRect(g, x0 + w - 12 - cw, y0 + 7, cw, 15, 3, JC.cardHi, JC.line)
    drawCenterStr(g, font, chip, x0 + w - 12 - cw / 2, y0 + 10, zid === 0 ? JC.gold : JC.sageDeep, false)
    fillRect(g, x0 + 12, y0 + 26, w - 24, 1, JC.lineSoft)

    var y = y0 + 31
    var pois = poisOfZone(zid)
    var mons = CC.ZONE_MONSTERS[zid] || []
    var innerW = w - 28
    var i

    // 안전지대 — 규칙 안내 + 장소
    if (zid === 0) {
      for (i = 0; i < CC.SAFE_TIPS.length; i++) {
        fillRect(g, x0 + 14, y + 3, 4, 4, JC.sage)
        drawStr(g, font, fit(font, CC.SAFE_TIPS[i], innerW - 10), x0 + 22, y, JC.inkSoft, false)
        y += 11
      }
      y += 4
    }

    // 장소 (RRPGWorld.POIS — 마을 · 포탈 · 사냥터 · 보스 입구)
    if (pois.length > 0) {
      sectionLabel(g, font, x0 + 12, y, zid === 0 ? '장소' : '사냥터 · 장소', JC.sageDeep)
      y += 13
      var maxDesc = mons.length > 0 ? 1 : 2
      for (i = 0; i < pois.length && i < 3; i++) {
        var p = pois[i]
        var pc = (p.type === 'hunt') ? JC.sage : (p.type === 'boss' ? JC.red : (p.type === 'portal' ? JC.gold : JC.inkSoft))
        fillRect(g, x0 + 14, y + 4, 4, 4, pc)
        drawStr(g, font, String(p.name || p.tag || ''), x0 + 22, y, JC.ink, false)
        var rightTxt = ''
        if (p.lvText) rightTxt = String(p.lvText)
        var rx = x0 + w - 12
        if (p.x !== undefined && p.z !== undefined) {
          var coords = '(' + Math.round(Number(p.x)) + ', ' + Math.round(Number(p.z)) + ')'
          drawRightStr(g, font, coords, rx, y, JC.inkFaint, false)
          rx -= strW(font, coords) + 8
        }
        if (rightTxt) drawRightStr(g, font, rightTxt, rx, y, pc, false)
        y += 10
        if (p.desc) {
          var dLines = wrapText(font, String(p.desc), innerW - 6)
          for (var dl = 0; dl < dLines.length && dl < maxDesc; dl++) {
            var line = dLines[dl]
            if (dl === maxDesc - 1 && dLines.length > maxDesc) line = fit(font, line + '…', innerW - 6)
            drawStr(g, font, line, x0 + 22, y, JC.inkFaint, false)
            y += 10
          }
        }
        y += 2
        if (y > y0 + 168) break
      }
    }

    // 몬스터
    sectionLabel(g, font, x0 + 12, y, '몬스터', JC.sageDeep)
    if (mons.length === 0) {
      drawRightStr(g, font, '전용 배치 몬스터 없음', x0 + w - 12, y, JC.inkFaint, false)
      y += 14
      var ruleLines = wrapText(font, CC.SPAWN_RULE, innerW - 4)
      for (i = 0; i < ruleLines.length && i < 2; i++) { drawStr(g, font, ruleLines[i], x0 + 14, y, JC.inkSoft, false); y += 10 }
    } else {
      y += 13
      for (i = 0; i < mons.length; i++) {
        var m = mons[i]
        var cardH = 54
        if (y + cardH > y0 + h - 16) break
        roundRect(g, x0 + 12, y, w - 24, cardH, 4, JC.cardHi, JC.line)
        fillRect(g, x0 + 15, y + 1, w - 30, 1, JC.hiLine)
        var mcol = (m.kind === 'hostile') ? JC.redMob : JC.brownMob
        fillRect(g, x0 + 15, y + 5, 3, cardH - 10, mcol)
        drawStr(g, font, m.name, x0 + 23, y + 2, JC.ink, false)
        var kw = Math.max(22, strW(font, m.kindLabel) + 12)
        roundRect(g, x0 + 23 + strW(font, m.name) + 6, y + 2, kw, 11, 3, m.kind === 'hostile' ? JC.red : JC.sage, JC.lineSoft)
        drawCenterStr(g, font, m.kindLabel, x0 + 23 + strW(font, m.name) + 6 + kw / 2, y + 3, JC.cream, false)
        drawRightStr(g, font, m.lvText, x0 + w - 18, y + 3, JC.sageDeep, false)
        drawStr(g, font, '체력 ' + m.hp + ' · 공격 ' + m.atk + ' · 방어 ' + m.armor + ' · 추적 ' + m.follow + '칸', x0 + 23, y + 14, JC.inkSoft, false)
        drawStr(g, font, fit(font, '스폰: ' + m.spawn, innerW - 14), x0 + 23, y + 24, JC.inkFaint, false)
        drawStr(g, font, fit(font, '간격: ' + m.spacing, innerW - 14), x0 + 23, y + 34, JC.inkFaint, false)
        drawStr(g, font, fit(font, m.note, innerW - 14), x0 + 23, y + 44, JC.inkFaint, false)
        y += cardH + 3
      }
    }

    // 바닥 안내
    drawStr(g, font, fit(font, CC.LEVEL_NOTE, w - 24), x0 + 12, y0 + h - 12, JC.inkSoft, false)
  }

  // ══════════════════════════════════════════════════════════════
  // 13. 화면 열기 · 닫기 · 입력
  // ══════════════════════════════════════════════════════════════
  function closeScreenNow() {
    try { mc.setScreen(null) } catch (e) {}
    if (currentScreen) currentScreen = null
    searchBox = null
  }
  function openOtherTab(id) {
    var t = String(id || '')
    if (!t || t === 'codex') return true
    playSfxSet('tab')
    try {
      if (MC && MC.cli && typeof MC.cli.openTab === 'function') {
        if (MC.cli.openTab(t)) return true
      }
    } catch (e1) {}
    if (t === 'menu' || t === 'stats') {
      try {
        if (MC && MC.cli && typeof MC.cli.openMenu === 'function' && t === 'menu') { if (MC.cli.openMenu()) return true }
      } catch (e2) {}
    }
    return false
  }
  function onSearchInput(v) {
    setSearch(String(v || ''))
  }

  function openScreen() {
    refreshWeapons(true)
    var scr = new JavaAdapter(McScreen, {
      init() {
        this.super$init()
        searchBox = null
        if (!McEditBox) return
        try {
          var b = new McEditBox(this.font, 0, 0, 100, 12, Text.of('무기 이름 검색'))
          try { b.setMaxLength(24) } catch (e1) {}
          try { b.setBordered(false) } catch (e2) {}
          try { b.setTextColor(JC.ink) } catch (e3) {}
          try { b.setTextShadow(false) } catch (e4) {}
          try { b.setValue(String(ST.search || '')) } catch (e5) {}
          // responder 대신 render() 에서 b.getValue() 를 읽어 바뀐 검색어를 반영한다 (안정적)
          searchBox = b
          syncSearchBox()
        } catch (eB) { searchBox = null }
      },

      renderBackground(g, mx, my, partialTick) {},

      render(g, mx, my, partialTick) {
        this.super$renderBackground(g, mx, my, partialTick)
        // 검색칸에 타이핑된 값을 읽어 검색어를 갱신한다
        try {
          if (ST.cat === 'weapon' && searchBox) {
            var typed = String(searchBox.getValue() || '')
            if (typed !== ST.search) onSearchInput(typed)
          }
        } catch (eTyped) {}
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
          drawDock(g, font, 'codex', vmx, vmy, pushClick)
          drawHeader(g, font, vmx, vmy, pushClick)
          drawBodyBg(g, font)
          drawCatTabs(g, font, vmx, vmy, pushClick)
          if (ST.cat === 'weapon') drawSearchWell(g, font, vmx, vmy)
          drawTopRightInfo(g, font)
          if (ST.cat === 'weapon') {
            drawWeaponRail(g, font, vmx, vmy, pushClick)
            drawWeaponList(g, font, vmx, vmy, pushClick)
            drawWeaponDetail(g, font, vmx, vmy)
          } else if (ST.cat === 'job') {
            drawJobRail(g, font, vmx, vmy, pushClick)
            drawJobDetail(g, font)
          } else {
            drawZoneRail(g, font, vmx, vmy, pushClick)
            drawZoneDetail(g, font, vmx, vmy)
          }
        } catch (eDraw) {
          console.error(logTag + '그리기 오류(' + ST.cat + '): ' + eDraw)
        }

        try { g.pose().popPose() } catch (ePop) {}
        this.clicks = clicks

        // 검색칸(EditBox) — 화면 좌표에 따로 앉힌다 (Menu_Client·Mail 과 같은 방식)
        try {
          if (ST.cat === 'weapon' && searchBox) {
            placeBoxIn(searchBox, L, SB_X + 5, SB_Y + 3, SB_W - 10, 11)
            try { searchBox.setVisible(true) } catch (eV) {}
            if (typeof searchBox.render === 'function') searchBox.render(g, mx, my, partialTick)
          } else if (searchBox) {
            try { if (searchBox.visible !== false) searchBox.setVisible(false) } catch (eV2) {}
          }
        } catch (eBox) {}
      },

      mouseClicked(mx, my, button) {
        try { if (this.super$mouseClicked(mx, my, button)) return true } catch (eS) {}
        if (button !== 0) return false
        var L = layout(this.width, this.height)
        var vx = (mx - L.ox) / L.k
        var vy = (my - L.oy) / L.k
        // 검색칸 클릭 → 포커스
        try {
          if (ST.cat === 'weapon' && searchBox && searchBox.visible !== false) {
            if (typeof searchBox.isMouseOver === 'function' && searchBox.isMouseOver(mx, my)) {
              try { this.setFocused(searchBox) } catch (eF) {}
              try { searchBox.mouseClicked(mx, my, button) } catch (eC) {}
              return true
            }
          }
        } catch (e0) {}
        var cl = this.clicks || []
        for (var i = cl.length - 1; i >= 0; i--) {
          var a = cl[i]
          if (!a) continue
          if (!hit(vx, vy, a.x, a.y, a.w, a.h)) continue
          var act = String(a.action || '')
          if (act === 'close') { playSfxSet('click'); closeScreenNow(); return true }
          if (act.indexOf('tab:') === 0) { openOtherTab(act.substring(4)); return true }
          if (act.indexOf('cx:cat:') === 0) { setCat(act.substring(7)); return true }
          if (act.indexOf('cx:filter:') === 0) { setFilter(act.substring(10)); return true }
          if (act.indexOf('cx:wsel:') === 0) { selectWeapon(act.substring(8)); return true }
          if (act.indexOf('cx:page:') === 0) { pageStep(act.substring(8) === '-1' ? -1 : 1); return true }
          if (act.indexOf('cx:job:') === 0) { selectJob(act.substring(7)); return true }
          if (act.indexOf('cx:zone:') === 0) { selectZone(act.substring(8)); return true }
          return true
        }
        return false
      },

      mouseScrolled(mx, my, scrollX, scrollY) {
        try {
          if (ST.cat === 'weapon' && scrollY) {
            pageStep(scrollY < 0 ? 1 : -1)
            return true
          }
        } catch (eSc) {}
        try { return this.super$mouseScrolled ? this.super$mouseScrolled(mx, my, scrollX, scrollY) : false } catch (eS2) { return false }
      },

      keyPressed(keyCode, scanCode, modifiers) {
        if (keyCode === 256) {
          var bf = false
          try { bf = !!(searchBox && typeof searchBox.isFocused === 'function' && searchBox.isFocused()) } catch (e1) {}
          if (bf && ST.cat === 'weapon') {
            try { searchBox.setFocused(false) } catch (e2) {}
            try { this.setFocused(null) } catch (e3) {}
            return true
          }
          playSfxSet('click')
          closeScreenNow()
          return true
        }
        try { return this.super$keyPressed(keyCode, scanCode, modifiers) } catch (eK) { return false }
      },

      charTyped(ch, modifiers) {
        try { return this.super$charTyped(ch, modifiers) } catch (eC) { return false }
      },

      removed() {
        if (currentScreen === this) currentScreen = null
        searchBox = null
      },

      isPauseScreen() { return false }
    }, Text.of('도감'))

    currentScreen = scr
    try {
      mc.setScreen(scr)
      playSfxSet('open')
    } catch (eSet) {
      console.error(logTag + '화면 전환 실패: ' + eSet)
      currentScreen = null
    }
    return true
  }

  // ══════════════════════════════════════════════════════════════
  // 14. 다리 (MenuCore.cli.openTab('codex') → 이 화면)
  // ══════════════════════════════════════════════════════════════
  try {
    CC.cli.open = function () { return openScreen() }
    CC.cli.close = function () { closeScreenNow() }
    CC.cli.isOpen = function () { return !!currentScreen }
    CC.cli.kind = function () { return currentScreen ? 'codex' : '' }
    CC.cli.state = function () {
      return { cat: ST.cat, filter: ST.filter, search: ST.search, selW: ST.selW, selJobId: ST.selJobId, selZone: ST.selZone, page: ST.page }
    }
    CC.cli.debug = {
      open: function () { return openScreen() },
      layout: function () { return LAY },
      clicks: function () { return (currentScreen && currentScreen.clicks) ? currentScreen.clicks : [] },
      setCat: setCat,
      setFilter: setFilter,
      setSearch: setSearch,
      selectWeapon: selectWeapon,
      selectJob: selectJob,
      selectZone: selectZone,
      pageStep: pageStep,
      refreshWeapons: function () { refreshWeapons(true); return WD.list.length },
      weapons: function () { return filterWeapons() },
      allWeapons: function () { refreshWeapons(true); return WD.list },
      counts: function () { refreshWeapons(true); return WD.counts },
      names: function () { return itemName },
      statsOf: function (id) { return statsOf(id, stackOf(id)) },
      rarityOf: function (id) { return rarityOf(id, stackOf(id)) },
      acquire: function (id) { return acquireLines({ id: String(id || ''), job: jobOfWeaponId(String(id || '')) }) },
      box: function () { return searchBox },
      screen: function () { return currentScreen },
      zoneList: zoneList,
      poisOfZone: poisOfZone
    }
  } catch (eCl) {
    console.error(logTag + '다리 연결 실패: ' + eCl)
  }

  console.info(logTag + '클라 v1 준비 완료 (도감 탭 — 무기 · 직업·스킬 · 구역·몬스터)')
})()
