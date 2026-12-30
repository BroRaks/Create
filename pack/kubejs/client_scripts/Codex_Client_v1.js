// kubejs/client_scripts/Codex_Client_v1.js
// 📖 인벤토리 도감 탭 — v2 (2026-12-24) · 베이지/올리브 3열 수집 도감 · 생활 도감 / RRPG 도감 차원 분리
//
// 필요: kubejs/startup_scripts/Codex_Shared_v1.js (global.CodexCore — 분류·품목·키)
//       kubejs/server_scripts/Codex_Server_v1.js (수집 기록 동기화 'codex:sync' / 'codex:req')
//       kubejs/startup_scripts/Menu_Shared_v1.js (8탭 독 · MenuCore 다리)
//
// ── 무엇을 하나 ────────────────────────────────────────────────────
//   왼쪽 8탭 사이드 독의 '도감' 탭을 누르면(또는 MenuCore.cli.openTab('codex')) 이 화면이 열린다.
//   지금 서 있는 차원에 따라 도감이 통째로 갈린다:
//     · 생활 월드(오버월드 · 네더 · 엔더 등) → 생활 도감 8종 (광물·작물·축산·어물·요리·약초·음식·잡화)
//     · RRPG 월드(kubejs:rrpg · kubejs:rrpg_boss) → RRPG 도감 6종 (장비·몬스터·몬스터 재료·던전·사냥터·보스)
//   화면 구성(3열 · 형락님 참고 사진):
//     · 좌열 : 분류 목록(링 아이콘 + 이름 + 달성률 %) · 아래 '내 도감'(다음 칭호 + 진행 바 + 보상 단계)
//     · 중열 : 큰 미리보기(미수집은 어두운 실루엣 + ???) · 이름 · 분류·번호 · 매입가/획득처 · 처음 얻은 날
//              · 아래 '최근 등록' 아이콘 줄(최근 획득 16개)
//     · 우열 : '{분류} 도감 n/N' · 검색칸(EditBox) · '못 얻은 것만' 필터 · 슬롯 그리드(8×4 · 페이지)
//              · 아래 '보상' 25% / 50% / 100% 단계 바
//   수집 기록은 서버가 persistentData 'raks_codex_v1' 에 저장하고 'codex:sync' 로 내려 준다.
//   (기존 낚시 기록 'fishing_records_v1' 은 서버가 읽기만 해서 어물 도감에 합친다.)
//   · 새 단축키는 없다 — 도감 탭 클릭으로만 연다.  무기 스킬 연결 표시 없음.
//
// ── 그리기 규칙 (다른 화면과 같다) ────────────────────────────────
//   · 창 틀·8탭 독·크기(608×316)은 Menu_Client_v1.js 와 같은 텍스처(life_parchment frame·widgets·icons)를 쓴다.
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
    page: [['UI_BUTTON_CLICK', 0.92, 0.26]],
    open: [['UI_TOAST_IN', 1.02, 0.3]]
  }
  function playSfxSet(key) {
    var set = SFX[key]
    if (!set) return
    for (var i = 0; i < set.length; i++) playSfx(set[i][0], set[i][1], set[i][2])
  }
  // ══════════════════════════════════════════════════════════════
  // 5. 화면 배치 — 설계 좌표 608×316 (베이지&올리브 3열 수집 도감)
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

  // 본문 — 3열 (좌: 분류 + 내 도감 · 중: 미리보기 + 최근 등록 · 우: 검색 + 그리드 + 보상)
  var BX = 60, BY = 44, BW = 534, BH = 260
  var LX = 66, LW = 120
  var CX = 192, CW = 160
  var RX = 358, RW = 230
  var CAT_LIST_Y = 50, CAT_ROW_H = 18, CAT_ROW_STEP = 19
  var MY_Y = 218, MY_H = 80
  var PV_Y = 50, PV_H = 98
  var GRID_COLS = 8, GRID_ROWS = 4, CELL = 24, CELL_GAP = 3, PER_PAGE = 32
  // 2026-12-30 — 몬스터 도감 탭은 8×3 (24칸 · 페이지당 24) 그리드 + 아래 상세 상자(체력·공격·방어·드롭·약점)
  var BPER_PAGE = 24
  var B_GRID_Y = 103
  var B_GRID_PANEL_H = 83
  var B_DETAIL_Y = 185, B_DETAIL_H = 113
  var GRID_X = RX + 8, GRID_Y = 104, GRID_PANEL_Y = 100, GRID_PANEL_H = 118
  var RWD_Y = 222, RWD_H = 76
  var SB_X = RX, SB_Y = 62, SB_W = RW, SB_H = 16
  var ONLY_X = RX, ONLY_Y = 82, ONLY_H = 15

  // ══════════════════════════════════════════════════════════════
  // 6. 차원 · 상태 · 수집 기록
  // ══════════════════════════════════════════════════════════════
  var REC = { map: {}, at: 0 }
  // 몬스터 도감 처치 수 — 서버 persistentData 'raks_monsterdex_v1' ({ "md:<id>": 처치 수 }) 을 'codex:sync' 의 kills 로 받는다
  var KILLS = { map: {}, at: 0 }

  function parseRec(text) {
    var out = {}
    var s = String(text || '')
    if (!s) return out
    try {
      var d = JSON.parse(s)
      if (d && typeof d === 'object' && !(d instanceof Array)) {
        for (var k in d) if (d.hasOwnProperty(k)) out[String(k)] = Number(d[k])
      }
    } catch (e) {}
    return out
  }
  function applySyncJson(text) {
    REC.map = parseRec(text)
    REC.at = nowMs()
  }
  function parseKills(text) {
    var out = {}
    var s = String(text || '')
    if (!s) return out
    try {
      var d = JSON.parse(s)
      if (d && typeof d === 'object' && !(d instanceof Array)) {
        for (var k in d) if (d.hasOwnProperty(k)) out[String(k)] = Number(d[k]) || 0
      }
    } catch (e) {}
    return out
  }
  function applyKillsJson(text) {
    KILLS.map = parseKills(text)
    KILLS.at = nowMs()
  }
  function killsOf(e) {
    if (!e || !e.key) return 0
    var v = KILLS.map[e.key]
    return (v === undefined || v === null) ? 0 : (Number(v) || 0)
  }
  function totalKills() {
    var sum = 0
    for (var k in KILLS.map) if (KILLS.map.hasOwnProperty(k)) sum += Number(KILLS.map[k]) || 0
    return sum
  }
  function isOwned(e) {
    if (!e || !e.key) return false
    if (e.cat === 'bestiary' && killsOf(e) > 0) return true
    var v = REC.map[e.key]
    return v !== undefined && v !== null
  }
  function ownedAt(e) {
    if (!e || !e.key) return 0
    var v = REC.map[e.key]
    return (v === undefined || v === null) ? 0 : Number(v)
  }
  function requestSync() {
    try {
      if (mc && mc.player && typeof mc.player.sendData === 'function') mc.player.sendData('codex:req', {})
    } catch (e) {}
  }
  function onSyncPacket(event) {
    try {
      var data = null
      try { data = event.data } catch (e0) { data = null }
      var txt = ''
      if (data) {
        try { if (typeof data.getString === 'function') txt = String(data.getString('rec') || '') } catch (e1) {}
        if (!txt) { try { txt = String(data.rec || '') } catch (e2) {} }
      }
      if (txt && txt.length >= 2 && txt.charAt(0) === '"' && txt.charAt(txt.length - 1) === '"') txt = txt.substring(1, txt.length - 1)
      applySyncJson(txt)
      var ktxt = ''
      if (data) {
        try { if (typeof data.getString === 'function') ktxt = String(data.getString('kills') || '') } catch (e3) {}
        if (!ktxt) { try { ktxt = String(data.kills || '') } catch (e4) {} }
      }
      if (ktxt && ktxt.length >= 2 && ktxt.charAt(0) === '"' && ktxt.charAt(ktxt.length - 1) === '"') ktxt = ktxt.substring(1, ktxt.length - 1)
      if (ktxt) applyKillsJson(ktxt)
    } catch (eAll) { console.error(logTag + '수집 기록 처리 실패: ' + eAll) }
  }
  try {
    NetworkEvents.dataReceived('codex:sync', function (event) { onSyncPacket(event) })
  } catch (eNet) {
    try { console.error(logTag + 'NetworkEvents 등록 실패: ' + eNet) } catch (eNet2) {}
  }

  // ── 지금 서 있는 차원 → 생활 도감 / RRPG 도감 ──────────────────
  var FORCE_DIM = ''
  function dimName() {
    if (FORCE_DIM) return String(FORCE_DIM)
    try {
      var lv = null
      try { lv = (mc && mc.level) ? mc.level : null } catch (eL0) { lv = null }
      if (!lv) { try { lv = (mc && mc.player && mc.player.level) ? mc.player.level : null } catch (eL1) { lv = null } }
      if (lv) {
        var d = null
        try { d = (typeof lv.dimension === 'function') ? lv.dimension() : lv.dimension } catch (eD0) { d = null }
        if (d) {
          var loc = (typeof d.location === 'function') ? d.location() : d
          var s = String(loc || '')
          if (s && s.indexOf(':') > 0) return s
        }
      }
    } catch (e1) {}
    try {
      var st = rpgState()
      if (st && st.inRrpg !== undefined) return st.inRrpg ? 'kubejs:rrpg' : 'minecraft:overworld'
    } catch (e2) {}
    return 'minecraft:overworld'
  }
  function sideOfDim(d) { return CC.dimSideOf(d) }

  var ST = {
    side: 'life',
    cat: { life: 'mineral', rrpg: 'gear' },
    search: { life: '', rrpg: '' },
    only: { life: false, rrpg: false },
    sel: { life: '', rrpg: '' },
    page: { life: 0, rrpg: 0 }
  }
  var VIEW = { side: 'life', catId: 'mineral', catObj: null, all: [], filtered: [], pages: 1, selE: null }
  var boxSide = ''
  var currentScreen = null
  var searchBox = null

  function rpgState() {
    try {
      var R = (typeof global !== 'undefined' && global) ? global.RpgLevel : null
      if (R && R.cli && typeof R.cli.state === 'function') return R.cli.state()
    } catch (e) {}
    return null
  }
  function curCatId() {
    var side = ST.side
    var cats = CC.catsOf(side)
    var want = ST.cat[side]
    for (var i = 0; i < cats.length; i++) if (cats[i].id === want) return want
    var first = cats.length > 0 ? cats[0].id : ''
    ST.cat[side] = first
    return first
  }
  function curCatObj() { return CC.catById(curCatId()) }

  // ── 달성률 · 보상 단계 ─────────────────────────────────────────
  function catStats(catId) {
    var list = CC.entriesOf(catId)
    var own = 0
    for (var i = 0; i < list.length; i++) if (isOwned(list[i])) own++
    var total = list.length
    return { own: own, total: total, pct: total > 0 ? Math.floor(own * 100 / total) : 0 }
  }
  function sideStats(side) {
    var cats = CC.catsOf(side)
    var own = 0
    var total = 0
    for (var i = 0; i < cats.length; i++) {
      var s = catStats(cats[i].id)
      own += s.own
      total += s.total
    }
    return { own: own, total: total, pct: total > 0 ? Math.floor(own * 100 / total) : 0 }
  }
  function msAchieved(own, total, pct) {
    return total > 0 && own > 0 && own * 100 >= pct * total
  }
  function msCount(own, total, msList) {
    var n = 0
    if (!msList) return 0
    for (var i = 0; i < msList.length; i++) if (msAchieved(own, total, msList[i][0])) n++
    return n
  }

  // ══════════════════════════════════════════════════════════════
  // 7. 데이터 조회 헬퍼 — 이름 · 등급 · 날짜 · 숫자
  // ══════════════════════════════════════════════════════════════
  var NAME_CACHE = {}
  var STACK_CACHE = {}
  var RARITY_CACHE = {}

  function stackOf(id) {
    var sid = String(id || '')
    if (!sid) return null
    if (STACK_CACHE[sid] !== undefined) return STACK_CACHE[sid]
    var st = null
    try {
      var TA = (typeof global !== 'undefined' && global) ? global.TradeAuction : null
      if (TA && typeof TA.makeDisplayStack === 'function') st = TA.makeDisplayStack(sid, 1, '', null)
    } catch (e0) { st = null }
    if (!st) { try { st = Item.of(sid) } catch (e1) { st = null } }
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
  function itemName(id) {
    var sid = String(id || '')
    if (!sid) return ''
    if (NAME_CACHE[sid] !== undefined) return NAME_CACHE[sid]
    var n = ''
    var st = stackOf(sid)
    if (st) { try { n = String(st.getHoverName().getString()) } catch (e0) { n = '' } }
    if (!n || n === sid) n = prettifyId(sid)
    NAME_CACHE[sid] = n
    return n
  }
  function nameOf(e) {
    if (!e) return ''
    if (e.name) return String(e.name)
    if (e.kind === 'item') return itemName(e.id)
    return String(e.id || '')
  }
  function rarityInfo(e) {
    var rk = e && e.rarityKey ? String(e.rarityKey) : ''
    if (!rk && e && e.kind === 'item' && !e.name) {
      var st = stackOf(e.id)
      if (st) {
        var key = 'r:' + e.id
        if (RARITY_CACHE[key] === undefined) {
          var g = ''
          try {
            var r = st.getRarity()
            if (r) g = (typeof r.name === 'function') ? String(r.name()) : String(r)
          } catch (e1) { g = '' }
          g = g.toLowerCase()
          var out = 'common'
          if (g.indexOf('epic') >= 0 || g.indexOf('legend') >= 0) out = 'epic'
          else if (g.indexOf('rare') >= 0) out = 'rare'
          else if (g.indexOf('uncommon') >= 0) out = 'uncommon'
          RARITY_CACHE[key] = out
        }
        rk = RARITY_CACHE[key]
      }
    }
    if (!rk) rk = 'common'
    return CC.RARITY[rk] || CC.RARITY.common
  }
  function pad2(n) { return n < 10 ? ('0' + n) : String(n) }
  function fmtDate(ms) {
    var t = Number(ms) || 0
    if (t <= 0) return ''
    try {
      var d = new Date(t)
      if (isNaN(d.getTime())) return ''
      return String(d.getFullYear()) + '.' + pad2(d.getMonth() + 1) + '.' + pad2(d.getDate())
    } catch (e) { return '' }
  }
  function dateLine(e) {
    if (!isOwned(e)) return '아직 없음'
    var t = ownedAt(e)
    if (t < 0) return '이전 기록'
    var s = fmtDate(t)
    return s || '아직 없음'
  }
  function fmtNum(n) {
    var v = Math.floor(Number(n) || 0)
    var s = String(v)
    var out = ''
    var cnt = 0
    for (var i = s.length - 1; i >= 0; i--) {
      out = s.charAt(i) + out
      cnt++
      if (cnt % 3 === 0 && i > 0) out = ',' + out
    }
    return out
  }

  // ── 필터(못 얻은 것만 · 검색) · 페이지 · 선택 ───────────────────
  function filteredOf(side, catId) {
    var list = CC.entriesOf(catId)
    var only = !!ST.only[side]
    var q = trimStr(ST.search[side]).toLowerCase()
    var toks = q ? q.split(' ') : []
    var catObj = CC.catById(catId)
    var catLabel = catObj ? catObj.label : ''
    var out = []
    for (var i = 0; i < list.length; i++) {
      var e = list[i]
      if (only && isOwned(e)) continue
      if (toks.length > 0) {
        var hay = (nameOf(e) + ' ' + e.id + ' ' + (e.src || '') + ' ' + (e.sub || '') + ' ' + (e.searchExtra || '') + ' ' + catLabel).toLowerCase()
        var ok = true
        for (var t = 0; t < toks.length; t++) {
          if (toks[t] && hay.indexOf(toks[t]) < 0) { ok = false; break }
        }
        if (!ok) continue
      }
      out.push(e)
    }
    return out
  }
  function perPageOf(catId) { return (String(catId) === 'bestiary') ? BPER_PAGE : PER_PAGE }
  function pagesOf(list, catId) { return Math.max(1, Math.ceil(list.length / perPageOf(catId))) }
  function ensureSel(side, fl) {
    var sel = ST.sel[side]
    var idx = -1
    for (var i = 0; i < fl.length; i++) if (fl[i].key === sel) { idx = i; break }
    if (idx < 0) {
      ST.sel[side] = fl.length > 0 ? fl[0].key : ''
      ST.page[side] = 0
    }
    return idx
  }
  function recentOf(side) {
    var cats = CC.catsOf(side)
    var arr = []
    for (var i = 0; i < cats.length; i++) {
      var list = CC.entriesOf(cats[i].id)
      for (var k = 0; k < list.length; k++) {
        var e = list[k]
        if (!isOwned(e)) continue
        var t = ownedAt(e)
        arr.push({ e: e, t: t > 0 ? t : 0, o: arr.length })
      }
    }
    arr.sort(function (a, b) {
      if (b.t !== a.t) return b.t - a.t
      return a.o - b.o
    })
    if (arr.length > 16) arr.length = 16
    return arr
  }

  function prepareView() {
    var side = ST.side
    var catId = curCatId()
    var catObj = curCatObj()
    var all = CC.entriesOf(catId)
    var fl = filteredOf(side, catId)
    ensureSel(side, fl)
    var pages = pagesOf(fl, catId)
    if (!(ST.page[side] >= 0)) ST.page[side] = 0
    if (ST.page[side] > pages - 1) ST.page[side] = pages - 1
    var selKey = ST.sel[side]
    var selE = null
    for (var i = 0; i < fl.length; i++) if (fl[i].key === selKey) { selE = fl[i]; break }
    VIEW = { side: side, catId: catId, catObj: catObj, all: all, filtered: fl, pages: pages, selE: selE }
  }

  function syncSide() {
    var d = dimName()
    var s = sideOfDim(d)
    if (s !== ST.side) {
      ST.side = s
      if (ST.page[s] === undefined) ST.page[s] = 0
      boxSide = ''
    }
    return s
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
    if (!txIcon(g, 'book', WX + 12, 9, 18)) fillRect(g, WX + 15, 12, 12, 12, C.sage)
    drawTextScaled(g, font, '도감', WX + 36, 8, 1.8, C.ink, false)
    var tw = strW(font, '도감') * 1.8
    var side = VIEW.side
    var S = CC.SIDES[side] || { label: '도감', tag: '' }
    var pill = String(S.label)
    var pw = Math.max(46, strW(font, pill) + 16)
    var px = Math.round(WX + 36 + tw + 10)
    var rr = (side === 'rrpg')
    roundRect(g, px, 11, pw, 15, 4, rr ? (0xFF7A4A3C | 0) : JC.sage, rr ? (0xFF4E2C22 | 0) : JC.sageDk)
    drawCenterStr(g, font, pill, px + pw / 2, 14, JC.cream, false)
    drawStr(g, font, String(S.tag || ''), px + pw + 8, 14, JC.inkFaint, false)

    var ss = sideStats(side)
    var recTxt = '전체 ' + ss.pct + '% · ' + ss.own + '/' + ss.total
    var closeX = WX + WW - 26
    var closeY = 10
    var cs = 14
    drawRightStr(g, font, recTxt, closeX - 8, 14, JC.inkSoft, false)
    var hov = hit(mx, my, closeX, closeY, cs, cs)
    if (!txWidgetSprite(g, hov ? WG.close1 : WG.close0, closeX, closeY)) {
      roundRect(g, closeX, closeY, cs, cs, 3, hov ? C.red : C.paperDk, C.line)
      drawCenterStr(g, font, '✕', closeX + cs / 2, closeY + 3, hov ? C.offwhite : C.ink, false)
    }
    pushClick(closeX, closeY, cs, cs, 'close')
    fillRect(g, WX + 12, 36, WW - 24, 1, (0xAA6E6654 | 0))
    fillRect(g, WX + 12, 37, WW - 24, 1, (0x33FFF7E8 | 0))
  }
  function drawBodyBg(g) {
    roundRect(g, BX, BY, BW, BH, 6, JC.bg, JC.edge)
    fillRect(g, BX + 5, BY + 2, BW - 10, 1, JC.hiLine)
    fillRect(g, BX + 3, BY + 3, 2, BH - 6, (0x22FFF7E8 | 0))
  }

  // ══════════════════════════════════════════════════════════════
  // 9. 3열 본문 — 좌열 · 중열 · 우열
  // ══════════════════════════════════════════════════════════════
  var SIL_BIG = [
    '....#####....',
    '..#########..',
    '.###########.',
    '#############',
    '#############',
    '#############',
    '.###########.',
    '..#########..',
    '...#######...',
    '....#####....',
    '...##...##...',
    '..###...###..',
    '..###...###..'
  ]
  var SIL_MINI = [
    '..###..',
    '.#####.',
    '#######',
    '#######',
    '#######',
    '.#####.',
    '..###..'
  ]
  var SIL_COL = (0xFF17140F | 0)
  var KIND_ICON = { monster: 'knight', boss: 'crown', dungeon: 'book', hunt: 'map', place: 'book' }

  function drawCircle(g, cx, cy, r, col) {
    var rr = Math.max(0, Math.round(r))
    for (var dy = -rr; dy <= rr; dy++) {
      var hw = Math.floor(Math.sqrt(rr * rr - dy * dy) + 0.5)
      fillRect(g, cx - hw, cy + dy, hw * 2 + 1, 1, col)
    }
  }
  function drawPixelShape(g, rows, cx, cy, scale, col) {
    var h = rows.length
    var wmax = 0
    var r, c
    for (r = 0; r < h; r++) if (rows[r].length > wmax) wmax = rows[r].length
    var ox = Math.round(cx - wmax * scale / 2)
    var oy = Math.round(cy - h * scale / 2)
    for (r = 0; r < h; r++) {
      var row = String(rows[r])
      for (c = 0; c < row.length; c++) {
        if (row.charAt(c) === '#') fillRect(g, ox + c * scale, oy + r * scale, scale, scale, col)
      }
    }
  }
  function drawSilhouette(g, cx, cy, scale) { drawPixelShape(g, SIL_BIG, cx, cy, scale, SIL_COL) }
  function drawMiniSilhouette(g, cx, cy, scale) { drawPixelShape(g, SIL_MINI, cx, cy, scale, SIL_COL) }
  function drawRing(g, cx, cy, col, sel) {
    drawCircle(g, cx, cy, 5, sel ? JC.cream : col)
    drawCircle(g, cx, cy, 3, sel ? JC.sage : JC.bg)
  }
  function glyphOf(e) { return (e && e.glyph) ? String(e.glyph) : (KIND_ICON[e.kind] || 'book') }
  function drawEntryGlyph(g, e, cx, cy, size) {
    var ic = glyphOf(e)
    if (!txIcon(g, ic, Math.round(cx - size / 2), Math.round(cy - size / 2), size)) {
      drawCircle(g, cx, cy, Math.round(size / 3), JC.sage)
    }
  }
  function drawMiniEntry(g, e, cx, cy) {
    if (!e) return false
    if (e.kind === 'item') {
      var st = stackOf(e.id)
      if (st) return drawItem(g, st, cx, cy, 1)
      return false
    }
    var ic = glyphOf(e)
    return txIcon(g, ic, Math.round(cx - 8), Math.round(cy - 8), 16)
  }

  // ── 좌열 ① 분류 목록 (링 + 이름 + %) ────────────────────────────
  function drawCatRail(g, font, mx, my, pushClick) {
    var side = VIEW.side
    var cats = CC.catsOf(side)
    var cur = VIEW.catId
    var y = CAT_LIST_Y
    for (var i = 0; i < cats.length; i++) {
      var cat = cats[i]
      var cs = catStats(cat.id)
      var sel = (cat.id === cur)
      var hov = !sel && hit(mx, my, LX, y, LW, CAT_ROW_H)
      if (sel) {
        roundRect(g, LX, y, LW, CAT_ROW_H, 4, JC.sage, JC.sageDk)
        fillRect(g, LX + 4, y + 1, LW - 8, 1, (0x55FFF9EC | 0))
      } else if (hov) {
        roundRect(g, LX, y, LW, CAT_ROW_H, 4, JC.cardHi, JC.sage)
      }
      drawRing(g, LX + 11, y + 9, cat.color || JC.sage, sel)
      var pctTxt = String(cs.pct) + '%'
      var pctW = strW(font, pctTxt)
      drawStr(g, font, fit(font, cat.label, LW - 21 - pctW - 12), LX + 21, y + 5, sel ? JC.cream : (hov ? JC.ink : JC.inkSoft), false)
      drawRightStr(g, font, pctTxt, LX + LW - 6, y + 5, sel ? JC.cream : JC.inkFaint, false)
      pushClick(LX, y, LW, CAT_ROW_H, 'cx:cat:' + cat.id)
      y += CAT_ROW_STEP
    }
    // 분류가 6개뿐인 RRPG 도감 — 남는 자리에 차원 안내 한 줄
    if (side === 'rrpg' && y < MY_Y - 14) {
      var noteY = y + 8
      fillRect(g, LX + 2, noteY, LW - 4, 1, JC.lineSoft)
      var nLines = wrapText(font, 'kubejs:rrpg · rrpg_boss 차원 전용', LW - 6)
      var maxNote = Math.floor((MY_Y - 6 - (noteY + 6)) / 10) + 1
      for (var n = 0; n < nLines.length && n < maxNote; n++) drawStr(g, font, nLines[n], LX + 3, noteY + 6 + n * 10, JC.inkFaint, false)
    }
  }

  // ── 좌열 ② 내 도감 (다음 칭호 + 진행 바) ────────────────────────
  function drawMyCodex(g, font) {
    var side = VIEW.side
    var x = LX, y = MY_Y, w = LW, h = MY_H
    roundRect(g, x, y, w, h, 5, JC.card, JC.line)
    fillRect(g, x + 4, y + 2, w - 8, 1, JC.hiLine)
    drawStr(g, font, '내 도감', x + 8, y + 6, JC.sageDeep, false)
    fillRect(g, x + 8, y + 17, w - 16, 1, JC.lineSoft)
    var st = sideStats(side)
    var S = CC.SIDES[side] || { ms: [] }
    var nxt = null
    for (var i = 0; i < S.ms.length; i++) {
      if (!msAchieved(st.own, st.total, S.ms[i][0])) { nxt = S.ms[i]; break }
    }
    drawStr(g, font, '다음 칭호', x + 8, y + 21, JC.inkFaint, false)
    if (nxt) {
      drawScaledFit(g, font, String(nxt[1]), x + 8, y + 32, w - 50, JC.ink, false)
      drawRightStr(g, font, st.own + '/' + st.total, x + w - 8, y + 32, JC.inkSoft, false)
    } else {
      drawScaledFit(g, font, '모든 칭호 달성', x + 8, y + 32, w - 16, JC.sageDeep, false)
    }
    var bx = x + 8, by = y + 46, bw = w - 16, bh = 6
    roundRect(g, bx, by, bw, bh, 3, JC.paperDk, JC.line)
    var fw = Math.round(bw * Math.max(0, Math.min(100, st.pct)) / 100)
    if (fw > 0) roundRect(g, bx, by, Math.max(3, fw), bh, 3, JC.sage, JC.sageDk)
    drawStr(g, font, '달성률 ' + st.pct + '%', x + 8, y + 56, JC.inkSoft, false)
    var am = msCount(st.own, st.total, S.ms)
    drawRightStr(g, font, '보상 ' + am + '/3', x + w - 8, y + 56, JC.inkFaint, false)
    drawStr(g, font, fit(font, side === 'rrpg' ? 'RRPG 월드 전용 도감' : '생활 월드 전용 도감', w - 16), x + 8, y + 68, JC.inkFaint, false)
  }

  // ── 중열 ① 미리보기 + 상세 ────────────────────────────────────
  function drawCenter(g, font) {
    if (VIEW.catId === 'bestiary') { drawCenterBestiary(g, font); return }
    roundRect(g, CX, PV_Y, CW, PV_H, 4, JC.paper, JC.line)
    fillRect(g, CX + 4, PV_Y + 2, CW - 8, 1, (0x66FFF7E8 | 0))
    fillRect(g, CX + 4, PV_Y + PV_H - 4, CW - 8, 1, (0x336A6151 | 0))
    var e = VIEW.selE
    var catL = VIEW.catObj ? VIEW.catObj.label : ''
    if (!e) {
      drawSilhouette(g, CX + CW / 2, PV_Y + 48, 3)
      drawCenterScaled(g, font, '???', CX + CW / 2, 153, 1.4, JC.ink, false)
      drawCenterStr(g, font, catL + ' · 항목 없음', CX + CW / 2, 170, JC.inkFaint, false)
      drawCenterStr(g, font, '아직 등록된 항목이 없어요', CX + CW / 2, 193, JC.inkSoft, false)
      drawStr(g, font, '최근 등록', CX, 220, JC.sageDeep, false)
      return
    }
    var owned = isOwned(e)
    if (owned) {
      if (e.kind === 'item') {
        var st = stackOf(e.id)
        if (!st || !drawItem(g, st, CX + CW / 2, PV_Y + 49, 3.2)) drawSilhouette(g, CX + CW / 2, PV_Y + 48, 3)
      } else {
        drawEntryGlyph(g, e, CX + CW / 2, PV_Y + 49, 44)
      }
    } else {
      drawSilhouette(g, CX + CW / 2, PV_Y + 48, 3)
    }
    if (owned) drawCenterScaled(g, font, fit(font, nameOf(e), CW - 14), CX + CW / 2, 154, 1.15, JC.ink, false)
    else drawCenterScaled(g, font, '???', CX + CW / 2, 153, 1.4, JC.ink, false)
    drawCenterStr(g, font, catL + ' · ' + e.noText, CX + CW / 2, 170, JC.inkFaint, false)
    var sub = owned ? String(e.sub || e.src || '') : (catL + ' 도감 · 아직 미수집')
    drawCenterStr(g, font, fit(font, sub, CW - 10), CX + CW / 2, 181, owned ? JC.sageDeep : JC.inkFaint, false)
    var priceTxt = e.price > 0 ? ('매입가 ' + fmtNum(e.price) + '원') : ('획득처 · ' + String(e.src || '—'))
    drawCenterStr(g, font, fit(font, priceTxt, CW - 10), CX + CW / 2, 193, JC.inkSoft, false)
    drawCenterStr(g, font, fit(font, '처음 얻은 날 · ' + dateLine(e), CW - 10), CX + CW / 2, 205, JC.inkSoft, false)
    // 최근 등록 아이콘 줄
    drawStr(g, font, '최근 등록', CX, 220, JC.sageDeep, false)
    var rec = recentOf(VIEW.side)
    if (rec.length === 0) {
      drawStr(g, font, '아직 등록한 항목이 없어요', CX, 236, JC.inkFaint, false)
      return
    }
    var x0 = CX + 9
    var y0 = 232
    for (var i = 0; i < rec.length && i < 16; i++) {
      var col = i % 8
      var row = Math.floor(i / 8)
      var px = x0 + col * 18
      var py = y0 + row * 19
      roundRect(g, px, py, 16, 16, 3, JC.cell, JC.lineSoft)
      if (!drawMiniEntry(g, rec[i].e, px + 8, py + 8)) drawMiniSilhouette(g, px + 8, py + 8, 2)
    }
  }

  // ── 몬스터 도감 — 중열 (미리보기 + 처치 수 · 첫 처치 · 최근 등록) ──
  function drawCenterBestiary(g, font) {
    roundRect(g, CX, PV_Y, CW, PV_H, 4, JC.paper, JC.line)
    fillRect(g, CX + 4, PV_Y + 2, CW - 8, 1, (0x66FFF7E8 | 0))
    fillRect(g, CX + 4, PV_Y + PV_H - 4, CW - 8, 1, (0x336A6151 | 0))
    var e = VIEW.selE
    if (!e) {
      drawSilhouette(g, CX + CW / 2, PV_Y + 48, 3)
      drawCenterScaled(g, font, '???', CX + CW / 2, 153, 1.4, JC.ink, false)
      drawCenterStr(g, font, '몬스터 도감 · 항목 없음', CX + CW / 2, 170, JC.inkFaint, false)
      drawCenterStr(g, font, '아직 등록된 항목이 없어요', CX + CW / 2, 193, JC.inkSoft, false)
      drawStr(g, font, '최근 등록', CX, 220, JC.sageDeep, false)
      return
    }
    var owned = isOwned(e)
    if (owned) drawEntryGlyph(g, e, CX + CW / 2, PV_Y + 49, 46)
    else drawSilhouette(g, CX + CW / 2, PV_Y + 48, 3)
    if (owned) drawCenterScaled(g, font, fit(font, nameOf(e), CW - 14), CX + CW / 2, 154, 1.15, JC.ink, false)
    else drawCenterScaled(g, font, '???', CX + CW / 2, 153, 1.4, JC.ink, false)
    var typeTxt = (e.boss ? '보스' : '필드 몹') + ' · ' + e.noText + (e.aka ? (' · ' + e.aka) : '')
    drawCenterStr(g, font, fit(font, typeTxt, CW - 8), CX + CW / 2, 170, JC.inkFaint, false)
    drawCenterStr(g, font, fit(font, String(e.zone || '') + ' · ' + String(e.lv || ''), CW - 10), CX + CW / 2, 181, JC.sageDeep, false)
    if (owned) {
      var kc = killsOf(e)
      if (kc < 1) kc = 1
      drawCenterStr(g, font, '처치 ' + fmtNum(kc) + '회', CX + CW / 2, 193, JC.ink, false)
      drawCenterStr(g, font, fit(font, '첫 처치 · ' + dateLine(e), CW - 10), CX + CW / 2, 205, JC.inkSoft, false)
    } else {
      drawCenterStr(g, font, '아직 미발견', CX + CW / 2, 193, JC.inkSoft, false)
      drawCenterStr(g, font, '첫 처치로 해금', CX + CW / 2, 205, JC.inkFaint, false)
    }
    drawStr(g, font, '최근 등록', CX, 220, JC.sageDeep, false)
    var rec = recentOf(VIEW.side)
    if (rec.length === 0) {
      drawStr(g, font, '아직 등록한 항목이 없어요', CX, 236, JC.inkFaint, false)
      return
    }
    var x0 = CX + 9
    var y0 = 232
    for (var i = 0; i < rec.length && i < 16; i++) {
      var col = i % 8
      var row = Math.floor(i / 8)
      var px = x0 + col * 18
      var py = y0 + row * 19
      roundRect(g, px, py, 16, 16, 3, JC.cell, JC.lineSoft)
      if (!drawMiniEntry(g, rec[i].e, px + 8, py + 8)) drawMiniSilhouette(g, px + 8, py + 8, 2)
    }
  }

  // ── 우열 — 분류 헤더 · 검색 · 못 얻은 것만 · 그리드 · 보상 ──────
  function drawStepRewards(g, font, x, y0, w, ms, own, total) {
    if (!ms || ms.length === 0) return
    var xs = [x + 40, x + 115, x + 190]
    var cy = y0 + 38
    fillRect(g, xs[0], cy, xs[2] - xs[0] + 1, 1, JC.lineSoft)
    for (var i = 0; i < ms.length && i < 3; i++) {
      var pct = ms[i][0]
      var nm = String(ms[i][1])
      var got = msAchieved(own, total, pct)
      drawCenterStr(g, font, String(pct) + '%', xs[i], y0 + 19, got ? JC.sageDeep : JC.inkSoft, false)
      drawCircle(g, xs[i], cy, 8, got ? JC.sageDk : JC.line)
      drawCircle(g, xs[i], cy, 7, got ? JC.sage : JC.cardHi)
      if (got) drawCircle(g, xs[i], cy, 3, (0xFFC89B3C | 0))
      else fillRect(g, xs[i] - 2, cy - 2, 5, 5, JC.inkFaint)
      var lines = wrapText(font, nm, 68)
      for (var L = 0; L < lines.length && L < 2; L++) {
        var lineTxt = (L === 1 && lines.length > 2) ? fit(font, lines[L] + '…', 68) : lines[L]
        drawCenterStr(g, font, lineTxt, xs[i], y0 + 51 + L * 9, got ? JC.sageDeep : JC.inkSoft, false)
      }
    }
  }

  function drawRight(g, font, mx, my, pushClick) {
    if (VIEW.catId === 'bestiary') { drawRightBestiary(g, font, mx, my, pushClick); return }
    var side = VIEW.side
    var catObj = VIEW.catObj
    var catL = catObj ? catObj.label : ''
    var all = VIEW.all
    var own = 0
    for (var i = 0; i < all.length; i++) if (isOwned(all[i])) own++
    var total = all.length
    drawTextScaled(g, font, catL + ' 도감', RX + 2, 50, 1.15, JC.sageDeep, false)
    drawRightStr(g, font, own + '/' + total, RX + RW - 2, 51, JC.inkSoft, false)

    // 검색칸 틀 (EditBox 는 render 끝에 화면 좌표로 앉힌다)
    var hov = hit(mx, my, SB_X, SB_Y, SB_W, SB_H)
    roundRect(g, SB_X, SB_Y, SB_W, SB_H, 4, JC.paper, hov ? JC.sage : JC.line)
    fillRect(g, SB_X + 3, SB_Y + 2, SB_W - 6, 1, (0x33FFF7E8 | 0))
    if (trimStr(ST.search[side]) === '') drawStr(g, font, '이름 · 얻는 곳 검색', SB_X + 7, SB_Y + 4, JC.inkFaint, false)

    // 못 얻은 것만 + 표시 개수 + 페이지
    var only = !!ST.only[side]
    var label = '못 얻은 것만'
    var plainW = strW(font, label) + 16
    var ohov = hit(mx, my, ONLY_X, ONLY_Y, plainW, ONLY_H)
    if (only) roundRect(g, ONLY_X, ONLY_Y, plainW, ONLY_H, 3, JC.sage, JC.sageDk)
    else roundRect(g, ONLY_X, ONLY_Y, plainW, ONLY_H, 3, ohov ? JC.cardHi : JC.card, ohov ? JC.sage : JC.line)
    drawCenterStr(g, font, label, ONLY_X + plainW / 2, ONLY_Y + 4, only ? JC.cream : (ohov ? JC.ink : JC.inkSoft), false)
    pushClick(ONLY_X, ONLY_Y, plainW, ONLY_H, 'cx:only')
    drawStr(g, font, '표시 ' + VIEW.filtered.length + '종', ONLY_X + plainW + 7, ONLY_Y + 4, JC.inkFaint, false)
    var pages = VIEW.pages
    var pgTxt = (ST.page[side] + 1) + '/' + pages
    var nextX = RX + RW - 14
    var pgW = strW(font, pgTxt)
    var pgX = nextX - 4 - pgW
    var prevX = pgX - 4 - 12
    var canPrev = ST.page[side] > 0
    var canNext = ST.page[side] < pages - 1
    var prevHov = canPrev && hit(mx, my, prevX, ONLY_Y, 12, ONLY_H)
    var nextHov = canNext && hit(mx, my, nextX, ONLY_Y, 12, ONLY_H)
    if (canPrev) {
      if (prevHov) fillRect(g, prevX, ONLY_Y, 12, ONLY_H, JC.sageWash)
      drawCenterStr(g, font, '◀', prevX + 6, ONLY_Y + 4, prevHov ? JC.sageDeep : JC.inkSoft, false)
      pushClick(prevX, ONLY_Y, 12, ONLY_H, 'cx:page:-1')
    } else drawCenterStr(g, font, '◀', prevX + 6, ONLY_Y + 4, (0x55776C5C | 0), false)
    drawStr(g, font, pgTxt, pgX, ONLY_Y + 4, JC.inkSoft, false)
    if (canNext) {
      if (nextHov) fillRect(g, nextX, ONLY_Y, 12, ONLY_H, JC.sageWash)
      drawCenterStr(g, font, '▶', nextX + 6, ONLY_Y + 4, nextHov ? JC.sageDeep : JC.inkSoft, false)
      pushClick(nextX, ONLY_Y, 12, ONLY_H, 'cx:page:1')
    } else drawCenterStr(g, font, '▶', nextX + 6, ONLY_Y + 4, (0x55776C5C | 0), false)

    // 슬롯 그리드
    roundRect(g, RX, GRID_PANEL_Y, RW, GRID_PANEL_H, 4, JC.card, JC.line)
    fillRect(g, RX + 4, GRID_PANEL_Y + 2, RW - 8, 1, JC.hiLine)
    var fl = VIEW.filtered
    var start = ST.page[side] * PER_PAGE
    if (fl.length === 0) {
      drawCenterStr(g, font, '조건에 맞는 항목이 없어요', RX + RW / 2, GRID_PANEL_Y + 48, JC.inkSoft, false)
      drawCenterStr(g, font, side === 'life' ? '생활 월드 품목만 보여 줘요' : 'RRPG 항목만 보여 줘요', RX + RW / 2, GRID_PANEL_Y + 62, JC.inkFaint, false)
    } else {
      var selKey = ST.sel[side]
      for (var k = 0; k < PER_PAGE; k++) {
        var idx = start + k
        if (idx >= fl.length) break
        var e = fl[idx]
        var col = k % GRID_COLS
        var row = Math.floor(k / GRID_COLS)
        var cxp = GRID_X + col * (CELL + CELL_GAP)
        var cyp = GRID_Y + row * (CELL + CELL_GAP)
        var sel = (e.key === selKey)
        var chov = !sel && hit(mx, my, cxp, cyp, CELL, CELL)
        if (sel) {
          roundRect(g, cxp, cyp, CELL, CELL, 3, JC.sel, JC.sage)
          boxBorder(g, cxp + 1, cyp + 1, CELL - 2, CELL - 2, JC.sageHi)
        } else if (chov) {
          roundRect(g, cxp, cyp, CELL, CELL, 3, JC.cardHi, JC.sageHi)
        } else {
          roundRect(g, cxp, cyp, CELL, CELL, 3, JC.cell, JC.lineSoft)
        }
        if (isOwned(e) && drawMiniEntry(g, e, cxp + CELL / 2, cyp + CELL / 2)) {
          // 획득한 항목 — 실제 아이콘
        } else {
          drawMiniSilhouette(g, cxp + CELL / 2, cyp + CELL / 2, 2)
        }
        pushClick(cxp, cyp, CELL, CELL, 'cx:cell:' + e.key)
      }
    }

    // 보상 25% / 50% / 100%
    roundRect(g, RX, RWD_Y, RW, RWD_H, 4, JC.card, JC.line)
    fillRect(g, RX + 4, RWD_Y + 2, RW - 8, 1, JC.hiLine)
    drawStr(g, font, '보상', RX + 8, RWD_Y + 6, JC.sageDeep, false)
    var ms = catObj ? catObj.ms : []
    var ach = msCount(own, total, ms)
    drawRightStr(g, font, ach + '/' + ms.length, RX + RW - 8, RWD_Y + 6, JC.inkSoft, false)
    drawStepRewards(g, font, RX, RWD_Y + 2, RW, ms, own, total)
  }

  // ── 몬스터 도감 — 우열 (8×3 그리드 + 상세 상자: 체력·공격·방어·드롭·약점) ──
  function drawRightScaledFit(g, font, text, right, y, maxW, color) {
    var s = String(text === undefined || text === null ? '' : text)
    if (!s) return
    var w = strW(font, s)
    if (w <= maxW || w <= 0) { drawRightStr(g, font, s, right, y, color, false); return }
    var sc = maxW / w
    if (sc < 0.6) sc = 0.6
    drawTextScaled(g, font, s, Math.round(right - strW(font, s) * sc), y, sc, color, false)
  }
  function drawBestiaryDetail(g, font, e) {
    var x = RX, y = B_DETAIL_Y, w = RW, h = B_DETAIL_H
    roundRect(g, x, y, w, h, 4, JC.card, JC.line)
    fillRect(g, x + 4, y + 2, w - 8, 1, JC.hiLine)
    if (!e) {
      drawCenterStr(g, font, '몬스터를 선택하세요', x + w / 2, y + 48, JC.inkSoft, false)
      return
    }
    var owned = isOwned(e)
    if (!owned) {
      drawCenterScaled(g, font, '???', x + w / 2, y + 22, 1.2, JC.ink, false)
      drawCenterStr(g, font, '미발견 몬스터', x + w / 2, y + 42, JC.inkSoft, false)
      drawCenterStr(g, font, '1마리 처치하면 도감에 등록됩니다', x + w / 2, y + 56, JC.inkFaint, false)
      drawCenterStr(g, font, fit(font, '등장 · ' + String(e.zone || '') + ' · ' + String(e.lv || ''), w - 16), x + w / 2, y + 76, JC.inkFaint, false)
      return
    }
    var lx = x + 8, vx = x + 38, vw = w - 46
    var note = String(e.statNote || '')
    if (e.dropNote) note = note ? (note + ' · 드롭 ' + String(e.dropNote)) : ('드롭 ' + String(e.dropNote))
    if (note) drawRightScaledFit(g, font, note, x + w - 8, y + 4, w - 16, JC.inkFaint)
    drawStr(g, font, '체력', lx, y + 13, JC.sageDeep, false)
    drawScaledFit(g, font, String(e.hp || '—'), vx, y + 13, vw, JC.ink, false)
    drawStr(g, font, '공격', lx, y + 23, JC.sageDeep, false)
    drawScaledFit(g, font, String(e.atk || '—'), vx, y + 23, vw, JC.ink, false)
    drawStr(g, font, '방어', lx, y + 33, JC.sageDeep, false)
    drawScaledFit(g, font, String(e.def || '—'), vx, y + 33, vw, JC.ink, false)
    fillRect(g, x + 8, y + 44, w - 16, 1, JC.lineSoft)
    drawStr(g, font, '드롭', lx, y + 47, JC.sageDeep, false)
    var dl = wrapText(font, String(e.drops || '—'), vw)
    var dlMax = 3
    for (var i = 0; i < dl.length && i < dlMax; i++) {
      var lineTxt = (i === dlMax - 1 && dl.length > dlMax) ? fit(font, dl[i] + '…', vw) : dl[i]
      drawStr(g, font, lineTxt, vx, y + 47 + i * 10, JC.inkSoft, false)
    }
    var wy = y + 47 + Math.min(dl.length, dlMax) * 10 + 1
    drawStr(g, font, '약점', lx, wy, JC.sageDeep, false)
    var wl = wrapText(font, String(e.weak || '—'), vw)
    var wlMax = Math.floor((h - 12 - (wy - y)) / 10) + 1
    if (wlMax > 3) wlMax = 3
    if (wlMax < 1) wlMax = 1
    for (var k = 0; k < wl.length && k < wlMax; k++) {
      var wtxt = (k === wlMax - 1 && wl.length > wlMax) ? fit(font, wl[k] + '…', vw) : wl[k]
      drawStr(g, font, wtxt, vx, wy + k * 10, JC.inkSoft, false)
    }
  }
  function drawRightBestiary(g, font, mx, my, pushClick) {
    var side = VIEW.side
    var all = VIEW.all
    var found = 0
    for (var i = 0; i < all.length; i++) if (isOwned(all[i])) found++
    var total = all.length
    drawTextScaled(g, font, '몬스터 도감', RX + 2, 50, 1.15, JC.sageDeep, false)
    drawRightScaledFit(g, font, '발견 ' + found + '/' + total + ' · 총 처치 ' + fmtNum(totalKills()), RX + RW - 2, 51, RW - 72, JC.inkSoft)

    var hov = hit(mx, my, SB_X, SB_Y, SB_W, SB_H)
    roundRect(g, SB_X, SB_Y, SB_W, SB_H, 4, JC.paper, hov ? JC.sage : JC.line)
    fillRect(g, SB_X + 3, SB_Y + 2, SB_W - 6, 1, (0x33FFF7E8 | 0))
    if (trimStr(ST.search[side]) === '') drawStr(g, font, '이름 · 얻는 곳 검색', SB_X + 7, SB_Y + 4, JC.inkFaint, false)

    var only = !!ST.only[side]
    var label = '미발견만'
    var plainW = strW(font, label) + 16
    var ohov = hit(mx, my, ONLY_X, ONLY_Y, plainW, ONLY_H)
    if (only) roundRect(g, ONLY_X, ONLY_Y, plainW, ONLY_H, 3, JC.sage, JC.sageDk)
    else roundRect(g, ONLY_X, ONLY_Y, plainW, ONLY_H, 3, ohov ? JC.cardHi : JC.card, ohov ? JC.sage : JC.line)
    drawCenterStr(g, font, label, ONLY_X + plainW / 2, ONLY_Y + 4, only ? JC.cream : (ohov ? JC.ink : JC.inkSoft), false)
    pushClick(ONLY_X, ONLY_Y, plainW, ONLY_H, 'cx:only')
    drawStr(g, font, '표시 ' + VIEW.filtered.length + '종', ONLY_X + plainW + 7, ONLY_Y + 4, JC.inkFaint, false)
    var pages = VIEW.pages
    var pgTxt = (ST.page[side] + 1) + '/' + pages
    var nextX = RX + RW - 14
    var pgW = strW(font, pgTxt)
    var pgX = nextX - 4 - pgW
    var prevX = pgX - 4 - 12
    var canPrev = ST.page[side] > 0
    var canNext = ST.page[side] < pages - 1
    var prevHov = canPrev && hit(mx, my, prevX, ONLY_Y, 12, ONLY_H)
    var nextHov = canNext && hit(mx, my, nextX, ONLY_Y, 12, ONLY_H)
    if (canPrev) {
      if (prevHov) fillRect(g, prevX, ONLY_Y, 12, ONLY_H, JC.sageWash)
      drawCenterStr(g, font, '◀', prevX + 6, ONLY_Y + 4, prevHov ? JC.sageDeep : JC.inkSoft, false)
      pushClick(prevX, ONLY_Y, 12, ONLY_H, 'cx:page:-1')
    } else drawCenterStr(g, font, '◀', prevX + 6, ONLY_Y + 4, (0x55776C5C | 0), false)
    drawStr(g, font, pgTxt, pgX, ONLY_Y + 4, JC.inkSoft, false)
    if (canNext) {
      if (nextHov) fillRect(g, nextX, ONLY_Y, 12, ONLY_H, JC.sageWash)
      drawCenterStr(g, font, '▶', nextX + 6, ONLY_Y + 4, nextHov ? JC.sageDeep : JC.inkSoft, false)
      pushClick(nextX, ONLY_Y, 12, ONLY_H, 'cx:page:1')
    } else drawCenterStr(g, font, '▶', nextX + 6, ONLY_Y + 4, (0x55776C5C | 0), false)

    roundRect(g, RX, GRID_PANEL_Y, RW, B_GRID_PANEL_H, 4, JC.card, JC.line)
    fillRect(g, RX + 4, GRID_PANEL_Y + 2, RW - 8, 1, JC.hiLine)
    var fl = VIEW.filtered
    var start = ST.page[side] * BPER_PAGE
    if (fl.length === 0) {
      drawCenterStr(g, font, '조건에 맞는 몬스터가 없어요', RX + RW / 2, GRID_PANEL_Y + 30, JC.inkSoft, false)
      drawCenterStr(g, font, only ? '모두 발견했어요!' : '검색어를 바꿔 보세요', RX + RW / 2, GRID_PANEL_Y + 44, JC.inkFaint, false)
    } else {
      var selKey = ST.sel[side]
      for (var k = 0; k < BPER_PAGE; k++) {
        var idx = start + k
        if (idx >= fl.length) break
        var e = fl[idx]
        var col = k % GRID_COLS
        var row = Math.floor(k / GRID_COLS)
        var cxp = GRID_X + col * (CELL + CELL_GAP)
        var cyp = B_GRID_Y + row * (CELL + CELL_GAP)
        var sel = (e.key === selKey)
        var chov = !sel && hit(mx, my, cxp, cyp, CELL, CELL)
        if (sel) {
          roundRect(g, cxp, cyp, CELL, CELL, 3, JC.sel, JC.sage)
          boxBorder(g, cxp + 1, cyp + 1, CELL - 2, CELL - 2, JC.sageHi)
        } else if (chov) {
          roundRect(g, cxp, cyp, CELL, CELL, 3, JC.cardHi, JC.sageHi)
        } else {
          roundRect(g, cxp, cyp, CELL, CELL, 3, JC.cell, JC.lineSoft)
        }
        if (isOwned(e) && drawMiniEntry(g, e, cxp + CELL / 2, cyp + CELL / 2)) {
          // 발견한 몬스터 — 분류 글리프 (보스 왕관 · 필드 기사)
        } else {
          drawMiniSilhouette(g, cxp + CELL / 2, cyp + CELL / 2, 2)
        }
        pushClick(cxp, cyp, CELL, CELL, 'cx:cell:' + e.key)
      }
    }
    drawBestiaryDetail(g, font, VIEW.selE)
  }

  // ══════════════════════════════════════════════════════════════
  // 10. 조작 — 분류 · 선택 · 필터 · 검색 · 페이지
  // ══════════════════════════════════════════════════════════════
  function setCategory(id) {
    var side = ST.side
    var cats = CC.catsOf(side)
    var ok = false
    for (var i = 0; i < cats.length; i++) if (cats[i].id === String(id || '')) ok = true
    if (!ok) return false
    if (ST.cat[side] !== String(id)) {
      ST.cat[side] = String(id)
      ST.page[side] = 0
      ST.sel[side] = ''
      playSfxSet('tab')
    }
    return true
  }
  function selectEntry(key) {
    ST.sel[ST.side] = String(key || '')
    playSfxSet('click')
    return true
  }
  function toggleOnly() {
    ST.only[ST.side] = !ST.only[ST.side]
    ST.page[ST.side] = 0
    ST.sel[ST.side] = ''
    playSfxSet('click')
    return true
  }
  function setSearch(text) {
    var v = trimStr(text)
    if (v === ST.search[ST.side]) return false
    ST.search[ST.side] = v
    ST.page[ST.side] = 0
    ST.sel[ST.side] = ''
    return true
  }
  function pageStep(dir) {
    var side = ST.side
    var fl = filteredOf(side, curCatId())
    var pages = pagesOf(fl, curCatId())
    var np = (ST.page[side] || 0) + (dir < 0 ? -1 : 1)
    if (np < 0) np = 0
    if (np > pages - 1) np = pages - 1
    if (np !== ST.page[side]) { ST.page[side] = np; playSfxSet('page') }
    return true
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

  // ══════════════════════════════════════════════════════════════
  // 11. 화면 열기 · 닫기 · 입력
  // ══════════════════════════════════════════════════════════════
  function closeScreenNow() {
    try { mc.setScreen(null) } catch (e) {}
    if (currentScreen) currentScreen = null
    searchBox = null
    boxSide = ''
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
    try { CC.refresh() } catch (eR) {}
    try { syncSide() } catch (eS) {}
    boxSide = ''
    requestSync()
    var scr = new JavaAdapter(McScreen, {
      init() {
        this.super$init()
        searchBox = null
        boxSide = ST.side
        if (!McEditBox) return
        try {
          var b = new McEditBox(this.font, 0, 0, 100, 12, Text.of('이름 · 얻는 곳 검색'))
          try { b.setMaxLength(24) } catch (e1) {}
          try { b.setBordered(false) } catch (e2) {}
          try { b.setTextColor(JC.ink) } catch (e3) {}
          try { b.setTextShadow(false) } catch (e4) {}
          try { b.setValue(String(ST.search[ST.side] || '')) } catch (e5) {}
          searchBox = b
        } catch (eB) { searchBox = null }
      },

      renderBackground(g, mx, my, partialTick) {},

      render(g, mx, my, partialTick) {
        this.super$renderBackground(g, mx, my, partialTick)
        try {
          var s0 = syncSide()
          if (boxSide !== s0) {
            boxSide = s0
            if (searchBox) { try { searchBox.setValue(String(ST.search[s0] || '')) } catch (eSw) {} }
          } else if (searchBox) {
            var typed = String(searchBox.getValue() || '')
            if (trimStr(typed) !== ST.search[s0]) onSearchInput(typed)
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
          prepareView()
          drawWindow(g)
          drawDock(g, font, 'codex', vmx, vmy, pushClick)
          drawHeader(g, font, vmx, vmy, pushClick)
          drawBodyBg(g)
          drawCatRail(g, font, vmx, vmy, pushClick)
          drawMyCodex(g, font)
          drawCenter(g, font)
          drawRight(g, font, vmx, vmy, pushClick)
        } catch (eDraw) {
          console.error(logTag + '그리기 오류(' + ST.side + '): ' + eDraw)
        }
        try { g.pose().popPose() } catch (ePop) {}
        this.clicks = clicks

        // 검색칸(EditBox) — 화면 좌표에 따로 앉힌다 (Menu_Client·Mail 과 같은 방식)
        try {
          if (searchBox) {
            placeBoxIn(searchBox, L, SB_X + 6, SB_Y + 3, SB_W - 12, 11)
            try { searchBox.setVisible(true) } catch (eV) {}
            if (typeof searchBox.render === 'function') searchBox.render(g, mx, my, partialTick)
          }
        } catch (eBox) {}
      },

      mouseClicked(mx, my, button) {
        try { if (this.super$mouseClicked(mx, my, button)) return true } catch (eS) {}
        if (button !== 0) return false
        var L = layout(this.width, this.height)
        var vx = (mx - L.ox) / L.k
        var vy = (my - L.oy) / L.k
        try {
          if (searchBox && searchBox.visible !== false) {
            if (typeof searchBox.isMouseOver === 'function' && searchBox.isMouseOver(mx, my)) {
              try { this.setFocused(searchBox) } catch (eF) {}
              try { searchBox.setFocused(true) } catch (eF2) {}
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
          if (act.indexOf('cx:cat:') === 0) { setCategory(act.substring(7)); return true }
          if (act.indexOf('cx:cell:') === 0) { selectEntry(act.substring(8)); return true }
          if (act === 'cx:only') { toggleOnly(); return true }
          if (act.indexOf('cx:page:') === 0) { pageStep(act.substring(8) === '-1' ? -1 : 1); return true }
          return true
        }
        // 빈 곳 클릭 → 검색칸 포커스 해제
        try { if (searchBox && searchBox.isFocused && searchBox.isFocused()) { searchBox.setFocused(false); this.setFocused(null) } } catch (eBlur) {}
        return false
      },

      mouseScrolled(mx, my, scrollX, scrollY) {
        try {
          if (scrollY) { pageStep(scrollY < 0 ? 1 : -1); return true }
        } catch (eSc) {}
        try { return this.super$mouseScrolled ? this.super$mouseScrolled(mx, my, scrollX, scrollY) : false } catch (eS2) { return false }
      },

      keyPressed(keyCode, scanCode, modifiers) {
        if (keyCode === 256) {
          var bf = false
          try { bf = !!(searchBox && typeof searchBox.isFocused === 'function' && searchBox.isFocused()) } catch (e1) {}
          if (bf) {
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
        boxSide = ''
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
  // 12. 다리 (MenuCore.cli.openTab('codex') → 이 화면) · QA 디버그
  // ══════════════════════════════════════════════════════════════
  try {
    CC.cli.open = function () { return openScreen() }
    CC.cli.close = function () { closeScreenNow() }
    CC.cli.isOpen = function () { return !!currentScreen }
    CC.cli.kind = function () { return currentScreen ? 'codex' : '' }
    CC.cli.state = function () {
      return {
        side: ST.side, cat: ST.cat[ST.side], search: ST.search[ST.side], only: !!ST.only[ST.side],
        sel: ST.sel[ST.side], page: ST.page[ST.side], rec: REC.at
      }
    }
    CC.cli.debug = {
      open: function () { return openScreen() },
      layout: function () { return LAY },
      clicks: function () { return (currentScreen && currentScreen.clicks) ? currentScreen.clicks : [] },
      screen: function () { return currentScreen },
      box: function () { return searchBox },
      dim: function () { return dimName() },
      setDim: function (d) {
        FORCE_DIM = (d === null || d === undefined || d === '') ? '' : String(d)
        syncSide()
        return ST.side
      },
      side: function () { return ST.side },
      cat: function () { return curCatId() },
      setCat: setCategory,
      setOnly: function (b) { ST.only[ST.side] = !!b; ST.page[ST.side] = 0; ST.sel[ST.side] = ''; return true },
      toggleOnly: toggleOnly,
      setSearch: setSearch,
      select: selectEntry,
      pageStep: pageStep,
      refresh: function () { CC.refresh(); NAME_CACHE = {}; STACK_CACHE = {}; RARITY_CACHE = {}; return true },
      entries: function (catId) {
        var id = String(catId || curCatId())
        var list = CC.entriesOf(id)
        var out = []
        for (var i = 0; i < list.length; i++) {
          var e = list[i]
          out.push({ key: e.key, no: e.no, noText: e.noText, kind: e.kind, id: e.id, name: nameOf(e), price: e.price, src: e.src, sub: e.sub || '', owned: isOwned(e), date: dateLine(e) })
        }
        return out
      },
      view: function () {
        var fl = VIEW.filtered
        return {
          side: VIEW.side, catId: VIEW.catId, catLabel: VIEW.catObj ? VIEW.catObj.label : '',
          total: VIEW.all.length, filtered: fl.length, pages: VIEW.pages, page: ST.page[VIEW.side],
          selKey: ST.sel[VIEW.side], selName: VIEW.selE ? nameOf(VIEW.selE) : '', selOwned: VIEW.selE ? isOwned(VIEW.selE) : false
        }
      },
      stats: function () { return { side: sideStats(ST.side), cat: catStats(curCatId()) } },
      catStats: catStats,
      sideStats: sideStats,
      setRecords: function (obj) {
        var next = {}
        if (obj) { for (var k in obj) if (obj.hasOwnProperty(k)) next[String(k)] = Number(obj[k]) }
        REC.map = next
        REC.at = nowMs()
        return true
      },
      record: function (key, ts) { REC.map[String(key)] = Number(ts); REC.at = nowMs(); return true },
      clearRecords: function () { REC.map = {}; REC.at = nowMs(); return true },
      records: function () { return REC.map },
      setKills: function (obj) {
        var next = {}
        if (obj) { for (var k in obj) if (obj.hasOwnProperty(k)) next[String(k)] = Number(obj[k]) || 0 }
        KILLS.map = next
        KILLS.at = nowMs()
        return true
      },
      kill: function (key, n) { KILLS.map[String(key)] = Number(n) || 0; KILLS.at = nowMs(); return true },
      clearKills: function () { KILLS.map = {}; KILLS.at = nowMs(); return true },
      kills: function () { return KILLS.map },
      totalKills: totalKills,
      killsOf: killsOf,
      recent: function (side) {
        var arr = recentOf(side || ST.side)
        var out = []
        for (var i = 0; i < arr.length; i++) out.push({ key: arr[i].e.key, name: nameOf(arr[i].e), t: arr[i].t })
        return out
      },
      rewards: function (catId) {
        var id = String(catId || curCatId())
        var cat = CC.catById(id)
        var st = catStats(id)
        var out = []
        if (cat && cat.ms) {
          for (var i = 0; i < cat.ms.length; i++) out.push({ pct: cat.ms[i][0], name: cat.ms[i][1], got: msAchieved(st.own, st.total, cat.ms[i][0]) })
        }
        return out
      },
      itemName: itemName,
      stackOf: stackOf
    }
  } catch (eCl) {
    console.error(logTag + '다리 연결 실패: ' + eCl)
  }

  console.info(logTag + '클라 v2 준비 완료 (도감 탭 — 생활 도감 8종 / RRPG 도감 7종 차원 분리 · 3열 수집 도감 · 몬스터 도감)')
})()
