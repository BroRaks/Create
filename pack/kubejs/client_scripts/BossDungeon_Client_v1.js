// kubejs/client_scripts/BossDungeon_Client_v1.js
// 🏰 「보스 던전」 입장 UI — 모노 다크 글래스 (v2 · 2027-01-02 · 추가 4번)
//
//   2027-01-02 (추가 4번) — 강철 기사 · 삼두 흑요석 드래곤 입장 UI 편입 + 베이지&올리브 → 모노 다크 글래스 통일.
//     · 헤더에 보스 선택 탭 3개: 균사체 포자 군주(spore) · 강철 기사(knight) · 삼두 흑요석 드래곤(dragon).
//       탭 클릭 → rpg:boss_dungeon_act { act:'refresh', boss, diff } → 서버가 그 보스의 실제 상태를 rpg:boss_dungeon 으로 보낸다.
//       [입장하기] → { act:'enter', boss, diff } → 서버가 보스별 실제 입장 경로(spore=enterArena · knight/dragon=각 서버 enterFromUi)로 보낸다.
//     · 강철 기사 · 드래곤도 난이도 탭(쉬움/보통/어려움) · 재정비 쿨타임 버튼 안 카운트다운 · [기록] · [파티 모집] 을 그대로 쓴다.
//     · 기존 76e1534 버튼 안 쿨타임([⏳ 재정비 중 · 42초] + 하단 안쪽 2px 진행 바) · 561f8c7 [기록] · 1d5fe70 [파티 모집] 100% 보존.
//     · 디자인 = RS-A / PF-C / AT-B v2 / exchange_glass «모노 다크 글래스» — 반투명 옵시디언 유리 · 1px 하이라이트 보더 ·
//       에메랄드(선택 · 입장) · 골드(재정비 · 기록 · 보상) · rgb<4 0픽셀 · 모든 blit 은 rawBlit 블렌드 가드 하나를 거친다.
//     · 텍스처: kubejs:textures/gui/boss_glass/*.png (없으면 fill 폴백) · 히어로: hero_spore / hero_knight / hero_dragon.
//
//   설계 440 x 250 · 화면에 맞게 스케일 (기존 좌표 · 클릭 영역 그대로 · SCALE_COMPACT 0.78)
//     헤더      [보스 던전] 브랜드 + 보스 선택 탭 3개 (균사체 포자 군주 · 강철 기사 · 삼두 흑요석 드래곤)
//     히어로    보스 일러스트 + 이름 · 입장 레벨 · 장소 · 난이도 탭 [쉬움] [보통] [어려움]
//               전투력/제한 시간 · 파티 인원 칩 · 내 전투력/내 레벨 · [파티 모집] [기록]
//     보상      난이도 표찰 + 일일 횟수/상시 개방 + 보상 아이콘(드래곤은 실제 스탯 정보) + 남은 횟수/처치 골드 · 인원
//     잠금 띠   다른 파티 전투 중이면 '진행 중 … 남은 시간 mm:ss' · 재정비 중이면 카운트다운 실시간 갱신
//     하단 바   [닫기] [파티 찾기] · 소지금 | 입장료 · [입장하기 / 재정비 중 · 42초]
//   Rhino 규칙: var 만 · 화살표/템플릿 금지 · 블록 안 var 금지 · global 새 키 대입 없음.
(function () {
  var TAG = '[보스던전UI] '
  var S = (typeof global !== 'undefined' && global) ? global.RpgBossSpore : null
  var CH_UI = 'rpg:boss_dungeon'
  var CH_ACT = 'rpg:boss_dungeon_act'

  var mc = null
  try { mc = Java.loadClass('net.minecraft.client.Minecraft').getInstance() } catch (e0) { mc = null }
  if (!mc) { console.error(TAG + 'Minecraft 인스턴스를 얻지 못했습니다.'); return }
  var McScreen = null
  try { McScreen = Java.loadClass('net.minecraft.client.gui.screens.Screen') } catch (e1) { McScreen = null }
  if (!McScreen) { console.error(TAG + 'Screen 클래스를 읽지 못했습니다.'); return }
  var McSoundEvents = null
  try { McSoundEvents = Java.loadClass('net.minecraft.sounds.SoundEvents') } catch (e3) { McSoundEvents = null }
  var McSimpleSound = null
  try { McSimpleSound = Java.loadClass('net.minecraft.client.resources.sounds.SimpleSoundInstance') } catch (e4) { McSimpleSound = null }
  var McMinecraft = null
  try { McMinecraft = Java.loadClass('net.minecraft.client.Minecraft') } catch (e5) { McMinecraft = null }
  var RenderSysCls = null
  try { RenderSysCls = Java.loadClass('com.mojang.blaze3d.systems.RenderSystem') } catch (eRs) { RenderSysCls = null }

  // ══════════════════════════════════════════════════════════════
  // 0. 배치 — 설계 440 x 250 (기존 좌표 유지 + 보스 선택 탭)
  // ══════════════════════════════════════════════════════════════
  var W = 440
  var H = 250
  // 2026-12-24 형락님: 전체 패널을 약 75~80% 로 컴팩트 축소 (여백 깔끔 · pose.scale 하나로 글씨·버튼·클릭 히트박스가 같은 비율)
  var SCALE_COMPACT = 0.78
  var BOSS_TABS = [
    { key: 'spore', label: '균사체 포자 군주', icon: 'skull' },
    { key: 'knight', label: '강철 기사', icon: 'sword' },
    { key: 'dragon', label: '삼두 흑요석 드래곤', icon: 'fire' }
  ]
  var B_TAB = { x: 86, y: 5, w: 112, h: 16, gap: 4 }
  var HERO = { x: 14, y: 24, w: 256, h: 166 }
  var REW = { x: 278, y: 24, w: 148, h: 166 }
  var TAB = { x: 208, y: 30, w: 56, h: 18, gap: 3 }
  var STATS = { x: 22, y: 122, w: 116, h: 30 }
  var MYPOW = { x: 22, y: 177 }   // 히어로 일러스트 왼쪽 아래 띠 안 (하단 바·잠금 띠와 겹치지 않게)
  var SLOTS = { x: 286, y: 50, cell: 32, size: 28, cols: 4, rows: 2 }
  var LOCK = { x: 14, y: 152, w: 256, h: 20 }
  var B_CLOSE = { x: 14, y: 204, w: 52, h: 24 }
  var B_PARTY = { x: 70, y: 204, w: 66, h: 24 }
  var B_ENTER = { x: 330, y: 200, w: 96, h: 32 }   // ⏳ 재도전 쿨타임 카운트다운은 이 버튼 안 자체에 그린다 (추가 22번 · 버튼 안 통합)
  var B_REC = { x: 206, y: 174, w: 56, h: 14 }   // 🏆 보스 처치 기록판(5번 · 2027-01-01) — 히어로 아래 띠 오른쪽 [기록] 버튼
  var B_BOARD = { x: 146, y: 174, w: 56, h: 14 } // 🤝 보스 파티 모집 게시판(2번 · 2027-01-01) — [기록] 왼쪽 [파티 모집] 버튼
  var FOOT = { y: 237 }

  // ══════════════════════════════════════════════════════════════
  // 1. 팔레트 — 모노 다크 글래스 (RS-A / PF-C / AT-B v2 · rgb<4 금지)
  // ══════════════════════════════════════════════════════════════
  var C = {
    text: (0xFFF2F5FA | 0), textDim: (0xFFAEB8C6 | 0), textFaint: (0xFF7C8796 | 0),
    emerald: (0xFF34D399 | 0), emeraldHi: (0xFF6EE7B7 | 0), emeraldInk: (0xFF06231C | 0),
    gold: (0xFFF0C878 | 0), goldHi: (0xFFFFE4A5 | 0), goldInk: (0xFF2A1F08 | 0),
    red: (0xFFFF7A70 | 0), redHi: (0xFFFFAAA2 | 0), sky: (0xFF7CC8FF | 0),
    white: (0xFFFFFFFF | 0), warm: (0xFFD9C48C | 0),
    lineSoft: (0x38FFFFFF | 0), lineFaint: (0x1FFFFFFF | 0), lineMid: (0x5CFFFFFF | 0),
    shade: (0xB3070A12 | 0), shadeBand: (0xCC090B11 | 0), shadeTop: (0x99090B11 | 0),
    barTrack: (0x40FFFFFF | 0),
    // 텍스처 없음 폴백 — 전부 RGB≥4 (검정 뭉개짐 방지)
    fbWin: (0xE60D0F14 | 0), fbCard: (0xB212141A | 0), fbInset: (0xB8080A0E | 0),
    fbOn: (0xFF34D399 | 0), fbOnHov: (0xFF48E2A8 | 0), fbOff: (0xFF14161C | 0),
    fbHover: (0xFF1E2530 | 0), fbGhost: (0xFF161A22 | 0), fbGhostHov: (0xFF232A36 | 0),
    fbChip: (0xFF2A2618 | 0), fbChipHov: (0xFF3D3520 | 0),
    fbEdgeOn: (0x8CC8FFE8 | 0), fbEdgeSoft: (0x55FFFFFF | 0), fbEdgeFaint: (0x2EFFFFFF | 0)
  }

  // ══════════════════════════════════════════════════════════════
  // 2. 텍스처 — assets/kubejs/textures/gui/boss_glass/
  //    모든 blit 은 rawBlit 하나를 거친다 (블렌드·셰이더 색 강제 → finally 복원)
  // ══════════════════════════════════════════════════════════════
  var BG = 'textures/gui/boss_glass/'
  var TEXDEF = {
    win9: { path: BG + 'win9.png', size: [48, 48], corner: 12 },
    card: { path: BG + 'card.png', size: [32, 32], corner: 8 },
    inset: { path: BG + 'inset.png', size: [24, 24], corner: 6 },
    slot: { path: BG + 'slot.png', size: [20, 20], corner: 5 },
    slotHov: { path: BG + 'slotHov.png', size: [20, 20], corner: 5 },
    tabOn: { path: BG + 'tabOn.png', size: [24, 24], corner: 6 },
    tabOff: { path: BG + 'tabOff.png', size: [24, 24], corner: 6 },
    tabHov: { path: BG + 'tabHov.png', size: [24, 24], corner: 6 },
    bossOn: { path: BG + 'bossOn.png', size: [28, 28], corner: 7 },
    bossOff: { path: BG + 'bossOff.png', size: [28, 28], corner: 7 },
    bossHov: { path: BG + 'bossHov.png', size: [28, 28], corner: 7 },
    btnOn: { path: BG + 'btnOn.png', size: [28, 28], corner: 7 },
    btnOnHov: { path: BG + 'btnOnHov.png', size: [28, 28], corner: 7 },
    btnOff: { path: BG + 'btnOff.png', size: [28, 28], corner: 7 },
    btnGhost: { path: BG + 'btnGhost.png', size: [28, 28], corner: 7 },
    btnGhostHov: { path: BG + 'btnGhostHov.png', size: [28, 28], corner: 7 },
    chipGold: { path: BG + 'chipGold.png', size: [20, 20], corner: 5 },
    chipGoldHov: { path: BG + 'chipGoldHov.png', size: [20, 20], corner: 5 },
    tipBg: { path: BG + 'tipBg.png', size: [24, 24], corner: 6 },
    glow: { path: BG + 'glow.png', size: [128, 128], corner: 0 },
    icons: { path: BG + 'icons.png', size: [512, 64], corner: 0 },
    heroSpore: { path: BG + 'hero_spore.png', size: [762, 504], corner: 0 },
    heroKnight: { path: BG + 'hero_knight.png', size: [762, 504], corner: 0 },
    heroDragon: { path: BG + 'hero_dragon.png', size: [762, 504], corner: 0 }
  }
  // icons.png 칸 순서 — boss_entry_glass_art/build_textures.py ICONS 와 같아야 한다
  var ICON_IDX = {
    hourglass: 0, skull: 1, sword: 2, fire: 3, trophy: 4, users: 5, coins: 6, castle: 7
  }
  var ICON_CELL = 64
  var ICON_N = 8

  var errOnce = {}
  function logOnce(key, err) {
    if (errOnce[key]) return
    errOnce[key] = true
    try { console.error(TAG + key + ' 오류: ' + err) } catch (e0) {}
  }

  var TX = { tried: false, map: {} }
  function txRl(path) {
    try {
      var RL = Java.loadClass('net.minecraft.resources.ResourceLocation')
      try { if (typeof RL.fromNamespaceAndPath === 'function') return RL.fromNamespaceAndPath('kubejs', path) } catch (e1) {}
      try { return RL.parse('kubejs:' + path) } catch (e2) {}
      return null
    } catch (e3) { return null }
  }
  function resPresent(rm, rl) {
    try {
      var res = rm.getResource(rl)
      return !!(res && (typeof res.isPresent === 'function' ? res.isPresent() : true))
    } catch (e) { return false }
  }
  function txInit() {
    if (TX.tried) return
    TX.tried = true
    try {
      var rm = null
      try { rm = mc.getResourceManager() } catch (eRm) { rm = null }
      if (!rm) { TX.tried = false; return }
      for (var k in TEXDEF) {
        if (!Object.prototype.hasOwnProperty.call(TEXDEF, k)) continue
        try {
          var rl = txRl(TEXDEF[k].path)
          if (rl && resPresent(rm, rl)) TX.map[k] = rl
        } catch (e1) {}
      }
    } catch (e2) {}
  }

  // ── 블렌드 가드 — 모든 blit 은 rawBlit 하나로 ─────────────────
  function blendBegin() {
    var prev = null
    if (!RenderSysCls) return prev
    try {
      var c = RenderSysCls.getShaderColor()
      if (c && c.length >= 4) prev = [Number(c[0]), Number(c[1]), Number(c[2]), Number(c[3])]
    } catch (eC) { prev = null }
    try { RenderSysCls.enableBlend() } catch (eB) { logOnce('blend', eB) }
    try { RenderSysCls.defaultBlendFunc() } catch (eF) {}
    try { RenderSysCls.setShaderColor(1, 1, 1, 1) } catch (eS) {}
    return prev
  }
  function blendEnd(prev) {
    if (!RenderSysCls) return
    try {
      if (prev && prev.length >= 4) RenderSysCls.setShaderColor(prev[0], prev[1], prev[2], prev[3])
      else RenderSysCls.setShaderColor(1, 1, 1, 1)
    } catch (e0) {}
    try { RenderSysCls.enableBlend() } catch (e1) {}
    try { RenderSysCls.defaultBlendFunc() } catch (e2) {}
  }
  // 11인자 blit + 틴트(셰이더 색 배율) — 전후 블렌드·셰이더 색을 강제하고 finally 로 되돌린다
  function rawBlit(g, rl, dx, dy, dw, dh, u, v, uw, vh, twx, thx, tr, tg, tb, ta) {
    if (!rl) return false
    dx = Math.round(dx); dy = Math.round(dy); dw = Math.round(dw); dh = Math.round(dh)
    if (dw <= 0 || dh <= 0 || !(uw > 0) || !(vh > 0)) return true
    var prev = blendBegin()
    try {
      if (RenderSysCls && (tr !== 1 || tg !== 1 || tb !== 1 || ta !== 1)) {
        RenderSysCls.setShaderColor(tr, tg, tb, ta)
      }
      g.blit(rl, dx, dy, dw, dh, u, v, uw, vh, twx, thx)
      return true
    } catch (e) {
      logOnce('blit', e)
      return false
    } finally {
      blendEnd(prev)
    }
  }
  // 파일 전체 blit (틴트 = 0..1 배율)
  function txFull(g, key, x, y, w, h, tr, tg, tb, ta) {
    if (!TX.tried) txInit()
    var rl = TX.map[key]
    var def = TEXDEF[key]
    if (!rl || !def) return false
    return rawBlit(g, rl, x, y, w, h, 0, 0, def.size[0], def.size[1], def.size[0], def.size[1],
      tr === undefined ? 1 : tr, tg === undefined ? 1 : tg, tb === undefined ? 1 : tb, ta === undefined ? 1 : ta)
  }
  // 아이콘 아틀라스 — 가운데(cx,cy) 기준 size 정사각형 · col 은 0xAARRGGBB · am 추가 알파 배율
  function txIcon(g, name, cx, cy, size, col, am) {
    var idx = ICON_IDX[name]
    if (idx === undefined) return false
    if (!TX.tried) txInit()
    var rl = TX.map.icons
    if (!rl) return false
    var c = col | 0
    var a = (((c >>> 24) & 0xFF) / 255) * (am === undefined ? 1 : am)
    return rawBlit(g, rl, cx - size / 2, cy - size / 2, size, size, idx * ICON_CELL, 0,
      ICON_CELL, ICON_CELL, ICON_CELL * ICON_N, ICON_CELL,
      ((c >> 16) & 0xFF) / 255, ((c >> 8) & 0xFF) / 255, (c & 0xFF) / 255, a)
  }
  function iconReady(name) {
    if (!TX.tried) txInit()
    return !!TX.map.icons && ICON_IDX[name] !== undefined
  }
  // 9-slice — 텍스처 한 변 = 4 × corner px · 가운데 스트립은 2px 소스(균일 영역)를 늘린다
  function txNine(g, key, x, y, w, h, tr, tg, tb, ta) {
    if (!TX.tried) txInit()
    var rl = TX.map[key]
    var def = TEXDEF[key]
    if (!rl || !def || !def.corner) return false
    var r2 = tr === undefined ? 1 : tr
    var g2 = tg === undefined ? 1 : tg
    var b2 = tb === undefined ? 1 : tb
    var a2 = ta === undefined ? 1 : ta
    x = Math.round(x); y = Math.round(y); w = Math.round(w); h = Math.round(h)
    if (w <= 0 || h <= 0) return true
    var twx = def.size[0]
    var thx = def.size[1]
    var Cc = def.corner
    var cs = Math.round(twx / 2)
    var mx0 = Math.round(twx / 2) - 1
    var my0 = Math.round(thx / 2) - 1
    if (w <= Cc * 2 && h <= Cc * 2) {
      return rawBlit(g, rl, x, y, w, h, 0, 0, twx, thx, twx, thx, r2, g2, b2, a2)
    }
    if (h <= Cc * 2) {
      var midW1 = w - Cc * 2
      if (!rawBlit(g, rl, x, y, Cc, h, 0, 0, cs, thx, twx, thx, r2, g2, b2, a2)) return false
      if (!rawBlit(g, rl, x + w - Cc, y, Cc, h, twx - cs, 0, cs, thx, twx, thx, r2, g2, b2, a2)) return false
      if (midW1 > 0) {
        if (!rawBlit(g, rl, x + Cc, y, midW1, h, mx0, 0, 2, thx, twx, thx, r2, g2, b2, a2)) return false
      }
      return true
    }
    if (w <= Cc * 2) {
      var midH1 = h - Cc * 2
      if (!rawBlit(g, rl, x, y, w, Cc, 0, 0, twx, cs, twx, thx, r2, g2, b2, a2)) return false
      if (!rawBlit(g, rl, x, y + h - Cc, w, Cc, 0, thx - cs, twx, cs, twx, thx, r2, g2, b2, a2)) return false
      if (midH1 > 0) {
        if (!rawBlit(g, rl, x, y + Cc, w, midH1, 0, my0, twx, 2, twx, thx, r2, g2, b2, a2)) return false
      }
      return true
    }
    var midW = w - Cc * 2
    var midH = h - Cc * 2
    if (!rawBlit(g, rl, x, y, Cc, Cc, 0, 0, cs, cs, twx, thx, r2, g2, b2, a2)) return false
    if (!rawBlit(g, rl, x + w - Cc, y, Cc, Cc, twx - cs, 0, cs, cs, twx, thx, r2, g2, b2, a2)) return false
    if (!rawBlit(g, rl, x, y + h - Cc, Cc, Cc, 0, thx - cs, cs, cs, twx, thx, r2, g2, b2, a2)) return false
    if (!rawBlit(g, rl, x + w - Cc, y + h - Cc, Cc, Cc, twx - cs, thx - cs, cs, cs, twx, thx, r2, g2, b2, a2)) return false
    if (!rawBlit(g, rl, x + Cc, y, midW, Cc, mx0, 0, 2, cs, twx, thx, r2, g2, b2, a2)) return false
    if (!rawBlit(g, rl, x + Cc, y + h - Cc, midW, Cc, mx0, thx - cs, 2, cs, twx, thx, r2, g2, b2, a2)) return false
    if (!rawBlit(g, rl, x, y + Cc, Cc, midH, 0, my0, cs, 2, twx, thx, r2, g2, b2, a2)) return false
    if (!rawBlit(g, rl, x + w - Cc, y + Cc, Cc, midH, twx - cs, my0, cs, 2, twx, thx, r2, g2, b2, a2)) return false
    return rawBlit(g, rl, x + Cc, y + Cc, midW, midH, mx0, my0, 2, 2, twx, thx, r2, g2, b2, a2)
  }
  // 9-slice 시도 → 실패(텍스처 없음)하면 폴백 둥근 사각형
  function drawBox(g, key, x, y, w, h, fbFill, fbBorder, fbR) {
    if (txNine(g, key, x, y, w, h)) return true
    roundRect(g, x, y, w, h, fbR === undefined ? 4 : fbR, fbFill, fbBorder === undefined ? null : fbBorder)
    return false
  }

  // ══════════════════════════════════════════════════════════════
  // 3. 그리기 기본
  // ══════════════════════════════════════════════════════════════
  function fillRect(g, x, y, w, h, col) {
    var ww = Math.round(Number(w) || 0)
    var hh = Math.round(Number(h) || 0)
    if (!(ww > 0) || !(hh > 0)) return false
    var x0 = Math.round(Number(x) || 0)
    var y0 = Math.round(Number(y) || 0)
    try { g.fill(x0, y0, x0 + ww, y0 + hh, (col | 0)); return true } catch (e) { return false }
  }
  function boxBorder(g, x, y, w, h, col) {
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
    var s = String(text === undefined || text === null ? '' : text)
    if (!s) return
    var n = Number(sc)
    if (!n || n === 1) { drawStr(g, font, text, x, y, color, shadow); return }
    try {
      g.pose().pushPose()
      g.pose().translate(Math.round(x), Math.round(y), 0)
      g.pose().scale(n, n, 1)
      drawStr(g, font, text, 0, 0, color, shadow)
      g.pose().popPose()
    } catch (e) { drawStr(g, font, text, x, y, color, shadow) }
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
  function drawCenter(g, font, text, cx, y, sc, color, shadow) {
    drawStrScaled(g, font, text, cx - textW(font, text, sc) / 2, y, sc, color, shadow)
  }
  function drawRight(g, font, text, right, y, sc, color, shadow) {
    drawStrScaled(g, font, text, right - textW(font, text, sc), y, sc, color, shadow)
  }
  function drawCenterFit(g, font, text, cx, y, sc, maxW, minSc, color, shadow) {
    var s = String(text === undefined || text === null ? '' : text)
    if (!s) return
    var sc0 = Number(sc) || 1
    var w = textW(font, s, sc0)
    if (w > maxW && maxW > 0) {
      sc0 = Math.max(minSc || 0.5, sc0 * maxW / w)
    }
    drawCenter(g, font, s, cx, y, sc0, color, shadow)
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
  function drawItemScaled(g, stk, cx, cy, scale) {
    if (!stk) return
    var half = 8 * scale
    var pushed = false
    try {
      g.pose().pushPose()
      pushed = true
      g.pose().translate(cx - half, cy - half, 0)
      g.pose().scale(scale, scale, 1)
      g.renderItem(stk, 0, 0)
    } catch (e) {
    } finally {
      if (pushed) { try { g.pose().popPose() } catch (e2) {} }
    }
  }
  function stackOf(id) {
    try {
      var TA = null
      try { TA = global.TradeAuction } catch (e0) { TA = null }
      if (TA && typeof TA.makeDisplayStack === 'function') {
        var mci = McMinecraft ? McMinecraft.getInstance() : null
        var ra = (mci && mci.level) ? mci.level.registryAccess() : null
        var st = TA.makeDisplayStack(String(id), 1, '', ra)
        if (st) return st
      }
    } catch (e1) {}
    try { return Item.of(String(id)) } catch (e2) {}
    return null
  }
  function wonFmt(n) {
    var v = Math.floor(Number(n) || 0)
    var s = String(Math.abs(v))
    var out = ''
    var cnt = 0
    var i
    for (i = s.length - 1; i >= 0; i--) {
      out = s.charAt(i) + out
      cnt++
      if (cnt % 3 === 0 && i > 0) out = ',' + out
    }
    return (v < 0 ? '-' : '') + out
  }
  function fmtTime(sec) {
    var s = Math.max(0, Math.floor(Number(sec) || 0))
    var m = Math.floor(s / 60), r = s % 60
    return (m < 10 ? '0' : '') + m + ':' + (r < 10 ? '0' : '') + r
  }
  function toneColor(t) {
    var s = String(t || '').toLowerCase()
    if (s === 'gold') return C.gold
    if (s === 'emerald') return C.emerald
    if (s === 'red') return C.red
    if (s === 'soft') return C.textDim
    if (s === 'faint') return C.textFaint
    return C.white
  }

  // ══════════════════════════════════════════════════════════════
  // 4. 상태 · 패킷 해석
  // ══════════════════════════════════════════════════════════════
  var st = {
    open: false, busy: false, busyAt: 0, boss: 'spore',
    bossName: '균사체 공포 기사왕', bossSub: '균사체 심장부', levelReq: 15,
    diff: 'easy', diffName: '쉬움', fee: 0,
    minPower: 3500, recPower: 4500, myPower: 0, myLevel: 1, gold: 0,
    dailyLimit: 2, dailyUsed: 0, dailyLeft: 2, partySize: 1,
    locked: 0, lockMine: 0, lockOwner: '', lockRemain: 0, lockAt: 0,
    canEnter: 0, reason: 'ok',
    cooldown: 0, cooldownMs: 0, cooldownTotalMs: 60000, cdAt: 0, cdRefreshSent: 0,
    diffList: [], rewards: [], rewardsRaw: '', diffListRaw: '',
    stat1Label: '', stat1Value: '', stat1Tone: '', info: '',
    footLeftLabel: '', footLeftValue: '', footLeftTone: '', footer: ''
  }
  var LAY = { k: 1, ox: 0, oy: 0 }
  var currentScreen = null
  var clickPool = []
  var lastMouse = { x: -1, y: -1 }
  var stackCache = {}

  function dStr(d, key, defVal) {
    if (!d) return defVal === undefined ? '' : defVal
    try { if (typeof d.getString === 'function') { var v = String(d.getString(key) || ''); if (v) return v } } catch (e1) {}
    try { var t = d[key]; if (t !== undefined && t !== null) return String(t) } catch (e2) {}
    return defVal === undefined ? '' : defVal
  }
  function dNum(d, key, defVal) {
    if (!d) return defVal
    try {
      if (typeof d.getDouble === 'function' && (typeof d.contains !== 'function' || d.contains(key))) {
        var n = Number(d.getDouble(key)); if (isFinite(n)) return n
      }
    } catch (e1) {}
    try { var n2 = Number(d[key]); if (isFinite(n2)) return n2 } catch (e2) {}
    return defVal
  }
  // 'id~name~min~max~chance;...' → [{id,name,min,max,chance}]
  function parseRewards(raw) {
    var out = []
    var s = String(raw || '')
    if (!s) return out
    var rows = s.split(';')
    for (var i = 0; i < rows.length; i++) {
      var p = String(rows[i] || '').split('~')
      if (p.length < 5) continue
      out.push({ id: p[0], name: p[1], min: Number(p[2]) || 1, max: Number(p[3]) || 1, chance: Number(p[4]) })
    }
    return out
  }
  // 'normal~보통~31000|hard~어려움~45000' → [{id,name,fee}]
  function parseDiffs(raw) {
    var out = []
    var s = String(raw || '')
    if (!s) return out
    var rows = s.split('|')
    for (var i = 0; i < rows.length; i++) {
      var p = String(rows[i] || '').split('~')
      if (p.length < 3) continue
      out.push({ id: p[0], name: p[1], fee: Number(p[2]) || 0 })
    }
    return out
  }
  // '보스 체력~21,600|공격력~27' → [{label,value}]
  function parseInfo(raw) {
    var out = []
    var s = String(raw || '')
    if (!s) return out
    var rows = s.split('|')
    for (var i = 0; i < rows.length; i++) {
      var p = String(rows[i] || '').split('~')
      if (p.length < 2) continue
      out.push({ label: p[0], value: p[1] })
    }
    return out
  }
  function applyState(d) {
    var act = dStr(d, 'act', '')
    if (act === 'close') { st.open = false; closeScreenNow(true); return false }
    st.boss = dStr(d, 'boss', st.boss || 'spore') || 'spore'
    st.bossName = dStr(d, 'bossName', st.bossName)
    st.bossSub = dStr(d, 'bossSub', st.bossSub)
    st.levelReq = dNum(d, 'levelReq', st.levelReq)
    st.diff = dStr(d, 'diff', st.diff) || 'easy'
    st.diffName = dStr(d, 'diffName', st.diffName)
    st.fee = dNum(d, 'fee', st.fee)
    st.minPower = dNum(d, 'minPower', st.minPower)
    st.recPower = dNum(d, 'recPower', st.recPower)
    st.myPower = dNum(d, 'myPower', 0)
    st.myLevel = dNum(d, 'myLevel', 1)
    st.gold = dNum(d, 'gold', 0)
    st.dailyLimit = dNum(d, 'dailyLimit', 2)
    st.dailyUsed = dNum(d, 'dailyUsed', 0)
    st.dailyLeft = dNum(d, 'dailyLeft', Math.max(0, st.dailyLimit - st.dailyUsed))
    st.partySize = dNum(d, 'partySize', 1)
    st.locked = dNum(d, 'locked', 0) ? 1 : 0
    st.lockMine = dNum(d, 'lockMine', 0) ? 1 : 0
    st.lockOwner = dStr(d, 'lockOwner', '')
    st.lockRemain = dNum(d, 'lockRemain', 0)
    st.lockAt = Date.now()
    st.canEnter = dNum(d, 'canEnter', 0) ? 1 : 0
    st.reason = dStr(d, 'reason', 'ok') || 'ok'
    // ⏳ 재도전 쿨타임 — 서버가 보낸 남은 ms 를 받은 시각(cdAt)에 앵커한다 (cooldownMs 없으면 cooldown 초 ×1000 폴백)
    st.cooldown = dNum(d, 'cooldown', 0)
    var cdMsIn = dNum(d, 'cooldownMs', -1)
    st.cooldownMs = (cdMsIn >= 0) ? cdMsIn : Math.max(0, st.cooldown * 1000)
    st.cooldownTotalMs = dNum(d, 'cooldownTotalMs', st.cooldownTotalMs)
    if (!(st.cooldownTotalMs > 0)) st.cooldownTotalMs = 60000
    st.cdAt = Date.now()
    st.cdRefreshSent = 0
    st.rewardsRaw = dStr(d, 'rewards', '')
    st.diffListRaw = dStr(d, 'diffList', '')
    st.rewards = parseRewards(st.rewardsRaw)
    st.diffList = parseDiffs(st.diffListRaw)
    st.stat1Label = dStr(d, 'stat1Label', '')
    st.stat1Value = dStr(d, 'stat1Value', '')
    st.stat1Tone = dStr(d, 'stat1Tone', '')
    st.info = dStr(d, 'info', '')
    st.footLeftLabel = dStr(d, 'footLeftLabel', '')
    st.footLeftValue = dStr(d, 'footLeftValue', '')
    st.footLeftTone = dStr(d, 'footLeftTone', '')
    st.footer = dStr(d, 'footer', '')
    st.open = true
    st.busy = false
    st.busyAt = 0
    if (McScreen) openScreen()
    return true
  }
  // 남은 시간(mm:ss) — 서버 상태 수신 시각부터 로컬 카운트다운
  function lockRemainNow(now) {
    if (!st.locked) return 0
    var t0 = (now === undefined) ? Date.now() : now
    var el = Math.max(0, Math.floor((t0 - st.lockAt) / 1000))
    return Math.max(0, st.lockRemain - el)
  }
  function lockText(now) {
    if (!st.locked) return ''
    var rem = lockRemainNow(now)
    if (st.boss === 'knight') {
      if (st.lockMine) return '전투 진행 중 · 남은 시간 ' + fmtTime(rem) + ' — 같은 전투 합류 가능'
      return '다른 파티가 전투 중 (입장 불가) · 남은 시간 ' + fmtTime(rem)
    }
    if (st.lockMine) return '진행 중 · 남은 시간 ' + fmtTime(rem) + ' — 같은 파티 합류 가능'
    return '진행 중 (입장 불가) · 남은 시간 ' + fmtTime(rem)
  }
  // ⏳ 2027-01-01 (추가 22번) — 보스 재도전 쿨타임 실시간 카운트다운 (서버 cooldownMs 앵커 → 로컬 1초 단위 감소)
  function cdRemainMs(now) {
    if (!(st.cooldownMs > 0)) return 0
    var t0 = (now === undefined) ? Date.now() : now
    var rem = st.cooldownMs - Math.max(0, t0 - st.cdAt)
    return rem > 0 ? rem : 0
  }
  function fmtCd(ms) {
    var s = Math.max(0, Math.ceil((Number(ms) || 0) / 1000))
    if (s <= 0) return ''
    if (s >= 60) {
      var m = Math.floor(s / 60), r = s % 60
      return m + '분 ' + (r < 10 ? '0' : '') + r + '초'
    }
    return s + '초'
  }
  // 버튼 안 카운트다운 문구 — '재정비 중 · 42초' / '재정비 중 · 1분 00초'
  function cdButtonText(now) {
    var rem = cdRemainMs(now)
    if (!(rem > 0)) return ''
    return '재정비 중 · ' + fmtCd(rem)
  }
  function cdStripText(now) {
    var rem = cdRemainMs(now)
    if (!(rem > 0)) return ''
    return '재정비 중 · ' + fmtCd(rem) + ' 뒤 다시 도전할 수 있습니다'
  }
  // 하단 입장 버튼 라벨
  function enterLabel(now) {
    if (st.locked && !st.lockMine) return '진행 중'
    if (st.reason === 'fee') return '입장료 부족'
    if (st.reason === 'level') return '레벨 부족'
    if (st.reason === 'daily') return '횟수 소진'
    if (st.reason === 'cooldown' || cdRemainMs(now) > 0) return '재정비 중'
    if (st.reason === 'dim') return '입장 불가'
    if (st.busy) return '입장 중…'
    return st.locked && st.lockMine ? '합류하기' : '입장하기'
  }
  function canPressEnter(now) {
    return !!st.open && !st.busy && !!st.canEnter && !(st.locked && !st.lockMine) && cdRemainMs(now) <= 0
  }
  // ⏳ 재정비 쿨타임이 입장 버튼을 잠근 주된 이유일 때만 버튼 안 카운트다운을 그린다 (진행 중·레벨 부족 등 다른 사유가 먼저면 그 라벨 유지)
  function cdButtonActive(now) {
    return cdRemainMs(now) > 0 && enterLabel(now) === '재정비 중'
  }
  function myPowerColor() {
    if (st.myPower >= st.recPower) return C.emerald
    if (st.myPower >= st.minPower) return C.gold
    return C.red
  }
  function sendAct(payload) {
    try { mc.player.sendData(CH_ACT, payload); return true } catch (e0) {}
    try { if (typeof mc.player === 'object') { mc.player.sendData(CH_ACT, payload); return true } } catch (e1) {}
    return false
  }

  // ══════════════════════════════════════════════════════════════
  // 5. 버튼 · 클릭 처리
  // ══════════════════════════════════════════════════════════════
  function drawBtn(g, font, x, y, w, h, label, hover, disabled, primary, scale) {
    var sc = scale || 0.95
    var fbFill, fbEdge, tc
    if (primary) {
      if (disabled) { fbFill = C.fbOff; fbEdge = C.fbEdgeFaint; tc = C.textFaint }
      else if (hover) { fbFill = C.fbOnHov; fbEdge = C.fbEdgeOn; tc = C.emeraldInk }
      else { fbFill = C.fbOn; fbEdge = C.fbEdgeOn; tc = C.emeraldInk }
      drawBox(g, disabled ? 'btnOff' : (hover ? 'btnOnHov' : 'btnOn'), x, y, w, h, fbFill, fbEdge, 5)
    } else {
      if (disabled) { fbFill = C.fbOff; fbEdge = C.fbEdgeFaint; tc = C.textFaint }
      else if (hover) { fbFill = C.fbGhostHov; fbEdge = C.fbEdgeSoft; tc = C.white }
      else { fbFill = C.fbGhost; fbEdge = C.fbEdgeFaint; tc = C.text }
      drawBox(g, disabled ? 'btnOff' : (hover ? 'btnGhostHov' : 'btnGhost'), x, y, w, h, fbFill, fbEdge, 5)
    }
    if (!label) return
    var tw = textW(font, label, sc)
    var ty = y + Math.round((h - 8 * sc) / 2)
    drawStrScaled(g, font, label, x + Math.round((w - tw) / 2), ty, sc, tc, false)
  }
  function drawSmallChip(g, font, box, label, iconName, hover) {
    var fbFill = hover ? C.fbChipHov : C.fbChip
    var fbEdge = hover ? C.goldHi : C.gold
    drawBox(g, hover ? 'chipGoldHov' : 'chipGold', box.x, box.y, box.w, box.h, fbFill, fbEdge, 3)
    var sc = 0.8
    var tw = textW(font, label, sc)
    var hasIc = iconName && iconReady(iconName)
    var total = tw + (hasIc ? 10 : 0)
    var gx = box.x + Math.round((box.w - total) / 2)
    var cy = box.y + box.h / 2
    var col = hover ? C.goldHi : C.gold
    if (hasIc) {
      txIcon(g, iconName, gx + 4, cy, 8, col, 1.0)
      gx += 10
    }
    drawStrScaled(g, font, label, gx, box.y + 4, sc, col, false)
  }
  function drawBossTab(g, font, tab, x, active, hover) {
    var y = B_TAB.y, w = B_TAB.w, h = B_TAB.h
    var fbFill, fbEdge, tc
    if (active) { fbFill = C.fbOn; fbEdge = C.fbEdgeOn; tc = C.emeraldInk }
    else if (hover) { fbFill = C.fbHover; fbEdge = C.fbEdgeSoft; tc = C.white }
    else { fbFill = C.fbOff; fbEdge = C.fbEdgeFaint; tc = C.textDim }
    drawBox(g, active ? 'bossOn' : (hover ? 'bossHov' : 'bossOff'), x, y, w, h, fbFill, fbEdge, 5)
    var sc = 0.8
    var tw = textW(font, tab.label, sc)
    var hasIc = tab.icon && iconReady(tab.icon)
    var total = tw + (hasIc ? 12 : 0)
    var gx = x + Math.round((w - total) / 2)
    var cy = y + h / 2
    if (hasIc) {
      txIcon(g, tab.icon, gx + 5, cy, 10, tc, 1.0)
      gx += 12
    }
    drawStrScaled(g, font, tab.label, gx, Math.round(y + (h - 8 * sc) / 2), sc, tc, false)
  }

  function handleClick(kind, arg) {
    if (kind === 'close') { closeAll(); return }
    if (kind === 'boss') {
      if (!arg || arg === st.boss) return
      sound('UI_BUTTON_CLICK', 1.1)
      st.boss = arg
      st.busy = false
      st.busyAt = 0
      st.cooldownMs = 0
      st.cooldown = 0
      st.cdRefreshSent = 0
      st.locked = 0
      st.lockMine = 0
      st.lockRemain = 0
      sendAct({ act: 'refresh', diff: st.diff, boss: arg })
      return
    }
    if (kind === 'board') {
      // 🤝 보스 파티 모집 게시판(2번 · 2027-01-01) — 보던 보스·난이도 탭을 폼 기본값으로 이어서 연다 (균사체 포자 군주 = 'spore' · 강철 기사 = 'knight' · 드래곤 = 'dragon')
      sound('UI_BUTTON_CLICK', 1.1)
      try {
        var pbApi = (S && S.partyBoard && typeof S.partyBoard.open === 'function') ? S.partyBoard : null
        if (pbApi) { pbApi.open(st.boss, st.diff); return }
      } catch (eBoard) {}
      return
    }
    if (kind === 'record') {
      // 🏆 보스 처치 기록판(5번) — 보던 보스·난이도 탭을 그대로 이어서 연다
      sound('UI_BUTTON_CLICK', 1.1)
      try {
        var recApi = (S && S.record && typeof S.record.open === 'function') ? S.record : null
        if (recApi) { recApi.open(st.boss, st.diff); return }
      } catch (eRec) {}
      return
    }
    if (kind === 'party') {
      closeAll()
      try {
        var ps = global.PartyShared
        var pc = ps ? ps.cli : null
        if (pc && typeof pc.requestOpen === 'function' && pc.requestOpen()) return
      } catch (e4) {}
      try { mc.player.connection.sendCommand('파티') } catch (e5) {
        try { mc.player.connection.sendUnsignedCommand('파티') } catch (e6) {}
      }
      return
    }
    if (kind === 'diff') {
      if (!arg || arg === st.diff) return
      sound('UI_BUTTON_CLICK', 1.1)
      st.diff = arg
      sendAct({ act: 'refresh', diff: arg, boss: st.boss })
      return
    }
    if (kind === 'enter') {
      if (!canPressEnter()) {
        if (st.reason === 'fee' || st.reason === 'cooldown' || cdRemainMs() > 0) sound('VILLAGER_NO', 0.9)
        return
      }
      sound('UI_BUTTON_CLICK', 1.0)
      st.busy = true
      st.busyAt = Date.now()
      sendAct({ act: 'enter', diff: st.diff, boss: st.boss })
      return
    }
  }
  function closeAll() {
    sendAct({ act: 'close' })
    st.open = false
    closeScreenNow(false)
  }
  function closeScreenNow(skipSend) {
    try { mc.setScreen(null) } catch (e0) {}
    currentScreen = null
  }

  // ══════════════════════════════════════════════════════════════
  // 6. 레이아웃 — 화면에 맞게 스케일
  // ══════════════════════════════════════════════════════════════
  function layout(w, h) {
    var sw = Number(w) || 480, sh = Number(h) || 270
    var k = Math.min(sw * 0.94 / W, sh * 0.94 / H) * SCALE_COMPACT
    if (!(k > 0)) k = 1
    if (k > 2.2) k = 2.2
    LAY.k = k
    LAY.ox = Math.round((sw - W * k) / 2)
    LAY.oy = Math.round((sh - H * k) / 2)
    return LAY
  }

  // ══════════════════════════════════════════════════════════════
  // 7. 그리기
  // ══════════════════════════════════════════════════════════════
  function drawBackdrop(g) {
    fillRect(g, -4, -4, W + 8, H + 8, C.shade)
  }
  function drawWindow(g) {
    if (!txNine(g, 'win9', 0, 0, W, H)) {
      fillRect(g, 0, 0, W, H, C.fbWin)
      boxBorder(g, 0, 0, W, H, C.fbEdgeSoft)
      boxBorder(g, 4, 4, W - 8, H - 8, C.fbEdgeFaint)
    }
  }
  function drawHeader(g, font, mx, my) {
    var hasBrand = iconReady('castle')
    if (hasBrand) txIcon(g, 'castle', 20, 13, 11, C.emerald, 1.0)
    drawStrScaled(g, font, '보스 던전', hasBrand ? 29 : 14, 9, 1.0, C.text, false)
    var i, x, hover
    for (i = 0; i < BOSS_TABS.length; i++) {
      x = B_TAB.x + i * (B_TAB.w + B_TAB.gap)
      hover = hit(mx, my, x, B_TAB.y, B_TAB.w, B_TAB.h)
      drawBossTab(g, font, BOSS_TABS[i], x, st.boss === BOSS_TABS[i].key, hover)
      clickPool.push({ x: x, y: B_TAB.y, w: B_TAB.w, h: B_TAB.h, kind: 'boss', arg: BOSS_TABS[i].key })
    }
  }
  function heroKeyOf(boss) {
    if (boss === 'knight') return 'heroKnight'
    if (boss === 'dragon') return 'heroDragon'
    return 'heroSpore'
  }
  function drawDiffTabs(g, font, mx, my) {
    var i, dy, hovered, key, tc, active
    for (i = 0; i < st.diffList.length; i++) {
      dy = TAB.y + i * (TAB.h + TAB.gap)
      hovered = hit(mx, my, TAB.x, dy, TAB.w, TAB.h)
      active = st.diffList[i].id === st.diff
      key = active ? 'tabOn' : (hovered ? 'tabHov' : 'tabOff')
      drawBox(g, key, TAB.x, dy, TAB.w, TAB.h, active ? C.fbOn : (hovered ? C.fbHover : C.fbOff), active ? C.fbEdgeOn : C.fbEdgeFaint, 4)
      tc = active ? C.emeraldInk : (hovered ? C.white : C.textDim)
      drawCenter(g, font, st.diffList[i].name, TAB.x + TAB.w / 2, dy + 5, 0.85, tc, false)
      clickPool.push({ x: TAB.x, y: dy, w: TAB.w, h: TAB.h, kind: 'diff', arg: st.diffList[i].id })
    }
  }
  function drawStats(g, font) {
    var sx = STATS.x, sy = STATS.y, sw = STATS.w, sh = STATS.h
    drawBox(g, 'inset', sx, sy, sw, sh, C.fbInset, C.fbEdgeFaint, 4)
    if (st.boss === 'spore' || !st.stat1Label) {
      drawStrScaled(g, font, '최소 전투력', sx + 6, sy + 4, 0.8, C.textDim, false)
      drawRight(g, font, wonFmt(st.minPower), sx + sw - 6, sy + 4, 0.85, C.white, false)
      drawStrScaled(g, font, '권장 전투력', sx + 6, sy + 16, 0.8, C.textDim, false)
      drawRight(g, font, wonFmt(st.recPower), sx + sw - 6, sy + 16, 0.85, C.gold, false)
    } else {
      drawStrScaled(g, font, fit(font, st.stat1Label, 54), sx + 6, sy + 4, 0.8, C.textDim, false)
      drawRight(g, font, st.stat1Value, sx + sw - 6, sy + 4, 0.85, toneColor(st.stat1Tone), false)
      drawStrScaled(g, font, '파티 인원', sx + 6, sy + 16, 0.8, C.textDim, false)
      drawRight(g, font, st.partySize + '인', sx + sw - 6, sy + 16, 0.85, C.gold, false)
    }
  }
  function drawHero(g, font, mx, my) {
    var hx = HERO.x, hy = HERO.y, hw = HERO.w, hh = HERO.h
    if (!txFull(g, heroKeyOf(st.boss), hx, hy, hw, hh)) {
      fillRect(g, hx, hy, hw, hh, 0xFF12151D | 0)
    }
    // 테두리 — 흰 1px 하이라이트
    boxBorder(g, hx - 1, hy - 1, hw + 2, hh + 2, C.lineSoft)
    // 가독성 — 위/아래 어두운 유리 띠 (rgb<4 금지: 9,11,17)
    fillRect(g, hx, hy, 158, 46, C.shadeTop)
    fillRect(g, hx, hy + hh - 22, hw, 22, C.shadeBand)
    // 이름 · 입장 레벨 · 장소
    drawStrScaled(g, font, st.bossName, hx + 8, hy + 7, 1.35, C.text, true)
    var lvTxt = st.levelReq > 0 ? ('입장 레벨 : ' + st.levelReq) : '입장 레벨 : 제한 없음'
    var lvCol = st.levelReq <= 0 ? C.textDim : (st.myLevel >= st.levelReq ? C.textDim : C.red)
    drawStrScaled(g, font, lvTxt, hx + 9, hy + 25, 0.9, lvCol, true)
    drawStrScaled(g, font, st.bossSub, hx + 9, hy + 36, 0.9, C.warm, true)
    // 난이도 탭 (세로 배치)
    drawDiffTabs(g, font, mx, my)
    // 전투력/제한 시간 · 파티 인원 칩
    drawStats(g, font)
    // 내 전투력 / 내 레벨 (히어로 일러스트 아래 띠)
    if (st.boss === 'spore' || !st.stat1Label) {
      drawStrScaled(g, font, '내 전투력', MYPOW.x, MYPOW.y, 0.9, C.textDim, true)
      drawStrScaled(g, font, wonFmt(st.myPower), MYPOW.x + 52, MYPOW.y - 1, 1.05, myPowerColor(), true)
    } else {
      drawStrScaled(g, font, '내 레벨', MYPOW.x, MYPOW.y, 0.9, C.textDim, true)
      var lvOk = st.levelReq <= 0 || st.myLevel >= st.levelReq
      drawStrScaled(g, font, 'Lv.' + st.myLevel, MYPOW.x + 44, MYPOW.y - 1, 1.05, lvOk ? C.emerald : C.red, true)
    }
    // 🏆 기록 · 🤝 파티 모집 — 모든 보스 공통 (레코드·게시판은 spore/knight/dragon 키를 모두 지원)
    drawSmallChip(g, font, B_BOARD, '파티 모집', 'users', hit(mx, my, B_BOARD.x, B_BOARD.y, B_BOARD.w, B_BOARD.h))
    clickPool.push({ x: B_BOARD.x, y: B_BOARD.y, w: B_BOARD.w, h: B_BOARD.h, kind: 'board' })
    drawSmallChip(g, font, B_REC, '기록', 'trophy', hit(mx, my, B_REC.x, B_REC.y, B_REC.w, B_REC.h))
    clickPool.push({ x: B_REC.x, y: B_REC.y, w: B_REC.w, h: B_REC.h, kind: 'record' })
  }
  function drawInfoRows(g, font, rx, ry, rw) {
    var rows = parseInfo(st.info)
    var i
    for (i = 0; i < rows.length && i < 4; i++) {
      var yy = ry + 54 + i * 18
      drawStrScaled(g, font, rows[i].label, rx + 10, yy, 0.85, C.textDim, false)
      drawRight(g, font, rows[i].value, rx + rw - 10, yy - 1, 0.95, i === 0 ? C.gold : C.text, false)
      if (i < rows.length - 1) fillRect(g, rx + 8, yy + 13, rw - 16, 1, C.lineFaint)
    }
    drawCenter(g, font, '처치 보상 없음', rx + rw / 2, ry + 126, 0.78, C.textFaint, false)
  }
  function drawRewards(g, font, mx, my) {
    var rx = REW.x, ry = REW.y, rw = REW.w, rh = REW.h
    drawBox(g, 'card', rx, ry, rw, rh, C.fbCard, C.fbEdgeFaint, 6)
    // 난이도 이름 표찰 (골드 유리 칩)
    drawBox(g, 'chipGold', rx + 6, ry + 5, 46, 15, C.fbChip, C.gold, 3)
    drawCenter(g, font, st.diffName, rx + 6 + 23, ry + 9, 0.8, C.goldHi, false)
    if (st.dailyLimit > 0) drawRight(g, font, '일일 ' + st.dailyUsed + '/' + st.dailyLimit, rx + rw - 7, ry + 9, 0.75, C.textDim, false)
    else drawRight(g, font, '상시 개방', rx + rw - 7, ry + 9, 0.75, C.textDim, false)
    fillRect(g, rx + 6, ry + 23, rw - 12, 1, C.lineFaint)
    var i, col, row, x, y, r, hov
    var tipDraw = null
    if (st.rewards.length > 0) {
      var s = SLOTS
      var list = st.rewards
      for (i = 0; i < list.length && i < s.cols * s.rows; i++) {
        r = list[i]
        col = i % s.cols
        row = Math.floor(i / s.cols)
        x = s.x + col * s.cell
        y = s.y + row * s.cell
        hov = hit(mx, my, x, y, s.size, s.size)
        drawBox(g, hov ? 'slotHov' : 'slot', x, y, s.size, s.size, hov ? C.fbChipHov : C.fbInset, hov ? C.emeraldHi : C.fbEdgeSoft, 4)
        var stk = stackCache[r.id]
        if (stk === undefined) { stk = stackOf(r.id); stackCache[r.id] = stk || null }
        if (stk) drawItemScaled(g, stk, x + s.size / 2, y + s.size / 2, 1.25)
        if (hov) {
          var tipName = r.name
          var tipCnt = r.min === r.max ? ('×' + r.min) : ('×' + r.min + '~' + r.max)
          var tipCh = r.chance >= 1 ? '확정' : Math.round(r.chance * 100) + '%'
          var tip = tipName + '  ' + tipCnt + ' · ' + tipCh
          var tw3 = textW(font, tip, 0.8) + 10
          var tx3 = Math.min(rx + rw - tw3 - 2, Math.max(rx + 2, x))
          var ty3 = y + s.size + 2
          tipDraw = { tip: tip, tx: tx3, ty: ty3, tw: tw3 }
        }
      }
    } else if (st.info) {
      drawInfoRows(g, font, rx, ry, rw)
    }
    // 구분선 + 남은 횟수(일일) / 처치 골드 · 파티 인원
    var by = ry + rh - 20
    fillRect(g, rx + 6, by - 4, rw - 12, 1, C.lineFaint)
    if (st.dailyLimit > 0) {
      drawStrScaled(g, font, '남은 횟수', rx + 8, by + 2, 0.8, C.textDim, false)
      drawStrScaled(g, font, st.dailyLeft + '/' + st.dailyLimit, rx + 48, by + 1, 0.95, st.dailyLeft > 0 ? C.emerald : C.red, false)
      drawRight(g, font, st.partySize + '인', rx + rw - 8, by + 2, 0.85, C.text, false)
    } else {
      var fl = st.footLeftLabel || '파티'
      var fv = st.footLeftValue || (st.partySize + '인')
      drawStrScaled(g, font, fit(font, fl, 54), rx + 8, by + 2, 0.8, C.textDim, false)
      var flx = rx + 8 + Math.round(textW(font, fl, 0.8)) + 4
      drawStrScaled(g, font, fv, flx, by + 1, 0.9, toneColor(st.footLeftTone || 'white'), false)
      drawRight(g, font, st.partySize + '인', rx + rw - 8, by + 2, 0.85, C.text, false)
    }
    if (tipDraw) {
      var tipZOk = false
      try {
        g.pose().pushPose()
        g.pose().translate(0, 0, 400)
        tipZOk = true
      } catch (eTipZ) {}
      drawBox(g, 'tipBg', tipDraw.tx, tipDraw.ty, tipDraw.tw, 13, C.fbInset, C.gold, 3)
      drawStrScaled(g, font, tipDraw.tip, tipDraw.tx + 5, tipDraw.ty + 3, 0.8, C.text, false)
      if (tipZOk) { try { g.pose().popPose() } catch (eTipP) {} }
    }
  }
  function drawLockStrip(g, font, now) {
    var cdRem = cdRemainMs(now)
    if (!st.locked && !(cdRem > 0)) return
    var txt = st.locked ? lockText(now) : cdStripText(now)
    var red = st.locked ? !st.lockMine : false
    var x = LOCK.x, y = LOCK.y, w = LOCK.w, h = LOCK.h
    drawBox(g, 'inset', x, y, w, h, C.fbInset, C.fbEdgeFaint, 4)
    fillRect(g, x + 1, y + 2, 3, h - 4, red ? C.red : C.gold)
    var sc = 0.88
    var tw2 = textW(font, txt, sc)
    if (tw2 > w - 16) sc = Math.max(0.6, sc * (w - 16) / tw2)
    drawCenter(g, font, txt, x + w / 2 + 2, y + Math.round((h - 8 * sc) / 2), sc, red ? C.redHi : C.gold, false)
  }
  // ⏳ 2027-01-01 (추가 22번 · 버튼 안 통합) — 입장 버튼 안 카운트다운
  //   쿨타임으로 잠긴 [재정비 중] 비활성 버튼 안 자체에 모래시계(6×7) + '재정비 중 · 42초 / 1분 00초' + 하단 안쪽 2px 남은 비율 막대를 그린다.
  //   버튼 위에 따로 떠 있던 배너 박스는 없앴다 — 버튼 박스(B_ENTER)와 바깥 레이아웃은 그대로.
  function drawEnterButton(g, font, mx, my, now, enabled) {
    var x = B_ENTER.x, y = B_ENTER.y, w = B_ENTER.w, h = B_ENTER.h
    var hov = hit(mx, my, x, y, w, h)
    if (!cdButtonActive(now)) {
      drawBtn(g, font, x, y, w, h, enterLabel(now), hov, !enabled, true, 0.95)
      return
    }
    // 비활성 입장 버튼 몸통(btnOff 유리 · 라벨은 아래에서 직접 그린다)
    drawBtn(g, font, x, y, w, h, '', hov, true, true, 0.95)
    var txt = cdButtonText(now)
    var sc = 0.75
    var maxTextW = w - 8 - 6 - 2   // 좌우 여백 4 · 모래시계 6 · 간격 2
    var tw2 = textW(font, txt, sc)
    if (tw2 > maxTextW) sc = Math.max(0.5, sc * maxTextW / tw2)
    tw2 = textW(font, txt, sc)
    var totalW = 6 + 2 + tw2
    var gx = Math.round(x + (w - totalW) / 2)
    var cy = y + (h - 4) / 2      // 하단 진행 바(2px)를 뺀 버튼 안쪽 세로 중앙
    var gy = Math.round(cy - 3.5)
    // 모래시계 아이콘 (6×7 · 골드 하이라이트 — 어두운 비활성 유리 위에서 또렷하게)
    fillRect(g, gx, gy, 6, 1, C.goldHi)
    fillRect(g, gx + 1, gy + 1, 4, 1, C.goldHi)
    fillRect(g, gx + 2, gy + 2, 2, 1, C.goldHi)
    fillRect(g, gx + 2, gy + 3, 2, 1, C.goldHi)
    fillRect(g, gx + 1, gy + 4, 4, 1, C.goldHi)
    fillRect(g, gx, gy + 5, 1, 1, C.goldHi)
    fillRect(g, gx + 5, gy + 5, 1, 1, C.goldHi)
    fillRect(g, gx, gy + 6, 6, 1, C.goldHi)
    // 카운트다운 문구 — 버튼 안 중앙 정렬 (골드)
    drawStrScaled(g, font, txt, gx + 8, Math.round(cy - (8 * sc) / 2), sc, C.gold, false)
    // 버튼 하단 안쪽 2px 진행 바 — 남은 쿨타임 비율(서버 cooldownTotalMs 대비)만큼 골드로 채운다
    var total = st.cooldownTotalMs > 0 ? st.cooldownTotalMs : 60000
    var ratio = Math.max(0, Math.min(1, cdRemainMs(now) / total))
    var bx = x + 3, bw = w - 6, by = y + h - 4
    fillRect(g, bx, by, bw, 2, C.barTrack)
    var fw = Math.round(bw * ratio)
    if (fw > 0) fillRect(g, bx, by, fw, 2, C.gold)
  }
  function drawBottom(g, font, mx, my, now) {
    // 하단 바 — 옵시디언 유리 띠 (9-slice inset · 텍스처 없으면 어두운 유리 폴백)
    drawBox(g, 'inset', 12, 196, W - 24, 36, 0xCC090B11 | 0, C.lineFaint, 4)
    // 닫기 · 파티 찾기
    drawBtn(g, font, B_CLOSE.x, B_CLOSE.y, B_CLOSE.w, B_CLOSE.h, '닫기', hit(mx, my, B_CLOSE.x, B_CLOSE.y, B_CLOSE.w, B_CLOSE.h), false, false, 0.95)
    clickPool.push({ x: B_CLOSE.x, y: B_CLOSE.y, w: B_CLOSE.w, h: B_CLOSE.h, kind: 'close' })
    drawBtn(g, font, B_PARTY.x, B_PARTY.y, B_PARTY.w, B_PARTY.h, '파티 찾기', hit(mx, my, B_PARTY.x, B_PARTY.y, B_PARTY.w, B_PARTY.h), false, false, 0.9)
    clickPool.push({ x: B_PARTY.x, y: B_PARTY.y, w: B_PARTY.w, h: B_PARTY.h, kind: 'party' })
    // 입장료 · 소지금 — 어두운 유리 위 골드/화이트 (부족 시 레드 · 무료는 에메랄드)
    var hasFee = st.fee > 0
    var feeTxt = hasFee ? ('입장료 ' + wonFmt(st.fee) + '원') : '입장료 무료'
    var feeCol = hasFee ? (st.gold >= st.fee ? C.gold : C.red) : C.emerald
    var goldTxt = '소지금 ' + wonFmt(st.gold) + '원'
    var midRight = B_ENTER.x - 8
    drawRight(g, font, feeTxt, midRight, 204, 0.9, feeCol, false)
    var feeW = textW(font, feeTxt, 0.9)
    fillRect(g, Math.round(midRight - feeW - 8), 203, 1, 10, C.lineFaint)
    var goldRight = midRight - feeW - 14
    var goldW = textW(font, goldTxt, 0.9)
    if (iconReady('coins')) txIcon(g, 'coins', goldRight - goldW - 8, 209, 9, C.gold, 1.0)
    drawRight(g, font, goldTxt, goldRight, 204, 0.9, C.text, false)
    // 입장 버튼 — 쿨타임 중이면 비활성 버튼 안 자체에 모래시계+카운트다운+하단 진행 바를 그린다
    var enabled = canPressEnter(now)
    drawEnterButton(g, font, mx, my, now, enabled)
    clickPool.push({ x: B_ENTER.x, y: B_ENTER.y, w: B_ENTER.w, h: B_ENTER.h, kind: 'enter' })
    // 꼬리말 — 유리 띠 아래 가운데 (버튼과 겹치지 않게 FOOT.y = 237 · 폭 넘치면 자동 축소)
    var footTxt = st.footer || '일일 횟수 · 처치·전멸·시간 종료 시 입장했던 자리로 복귀'
    drawCenterFit(g, font, footTxt, W / 2, FOOT.y, 0.72, W - 28, 0.55, C.textFaint, false)
  }

  function renderAll(g, font, mx, my, now) {
    clickPool = []
    drawBackdrop(g)
    drawWindow(g)
    drawHeader(g, font, mx, my)
    drawHero(g, font, mx, my)
    drawRewards(g, font, mx, my)
    drawLockStrip(g, font, now)
    drawBottom(g, font, mx, my, now)
  }

  // ══════════════════════════════════════════════════════════════
  // 8. 화면 클래스
  // ══════════════════════════════════════════════════════════════
  function makeScreen() {
    var scr = new JavaAdapter(McScreen, {
      init() { this.super$init() },
      renderBackground(g, mx, my, pt) { this.super$renderBackground(g, mx, my, pt) },
      render(g, mx, my, pt) {
        try {
          var font = this.font
          var L = layout(this.width, this.height)
          var k = L.k
          var vmx = (mx - L.ox) / k
          var vmy = (my - L.oy) / k
          lastMouse.x = vmx; lastMouse.y = vmy
          try {
            g.pose().pushPose()
            g.pose().translate(L.ox, L.oy, 0)
            if (k !== 1) g.pose().scale(k, k, 1)
            renderAll(g, font, vmx, vmy, Date.now())
            g.pose().popPose()
          } catch (eP) { try { g.pose().popPose() } catch (eP2) {} }
        } catch (e) {
          try { console.error(TAG + '그리기 오류: ' + e) } catch (e2) {}
        }
      },
      mouseClicked(mx, my, button) {
        try {
          if (this.super$mouseClicked(mx, my, button)) return true
          if (button !== 0) return false
          var L = layout(this.width, this.height)
          var vx = (mx - L.ox) / L.k
          var vy = (my - L.oy) / L.k
          if (st.busy) return true
          for (var i = clickPool.length - 1; i >= 0; i--) {
            var a = clickPool[i]
            if (!hit(vx, vy, a.x, a.y, a.w, a.h)) continue
            handleClick(a.kind, a.arg)
            return true
          }
          return false
        } catch (e) {
          try { console.error(TAG + '클릭 오류: ' + e) } catch (e2) {}
          return true
        }
      },
      keyPressed(keyCode, scanCode, modifiers) {
        try {
          if (keyCode === 256) { if (!st.busy) closeAll(); return true }
          return this.super$keyPressed(keyCode, scanCode, modifiers)
        } catch (e) { return true }
      },
      isPauseScreen() { return false }
    }, Text.of('보스 던전'))
    return scr
  }
  function openScreen() {
    if (currentScreen && mc.screen === currentScreen) return true
    try {
      currentScreen = makeScreen()
      mc.setScreen(currentScreen)
      return true
    } catch (e) {
      try { console.error(TAG + '화면 열기 실패: ' + e) } catch (e2) {}
      return false
    }
  }

  // ══════════════════════════════════════════════════════════════
  // 9. 패킷 · 주기
  // ══════════════════════════════════════════════════════════════
  try {
    NetworkEvents.dataReceived(CH_UI, function (event) {
      try {
        var d = event ? event.data : null
        if (!d) return
        applyState(d)
      } catch (e) { try { console.error(TAG + CH_UI + ' 처리 실패: ' + e) } catch (e2) {} }
    })
  } catch (eNet) { console.error(TAG + CH_UI + ' 수신기 등록 실패: ' + eNet) }

  try {
    if (typeof ClientEvents !== 'undefined' && ClientEvents && typeof ClientEvents.tick === 'function') {
      ClientEvents.tick(function (event) {
        if (!currentScreen) return
        if (mc.screen !== currentScreen) {
          // 다른 화면(ESC 메뉴·파티 화면 등)이 대신 열렸다 — 세션 닫기
          try { sendAct({ act: 'close' }) } catch (e0) {}
          currentScreen = null
          st.open = false
          return
        }
        if (st.busy && st.busyAt && (Date.now() - st.busyAt) > 4000) {
          st.busy = false
          st.busyAt = 0
        }
        // ⏳ 쿨타임 카운트다운 0초 도달 → 서버에 refresh 1회 (서버 틱 기준 실제 해제 시각과 맞춘다)
        if (st.open && st.cooldownMs > 0 && !st.cdRefreshSent && cdRemainMs(Date.now()) <= 0) {
          st.cdRefreshSent = 1
          sendAct({ act: 'refresh', diff: st.diff, boss: st.boss })
        }
      })
    }
  } catch (eTick) {}

  // ══════════════════════════════════════════════════════════════
  // 10. QA · 미리보기용 참조 (startup 이 만든 S.cli 그릇만 채운다)
  // ══════════════════════════════════════════════════════════════
  if (S) {
    if (!S.cli) S.cli = {}
    S.cli.dungeon = {
      state: st,
      applyState: applyState,
      parseRewards: parseRewards,
      parseDiffs: parseDiffs,
      parseInfo: parseInfo,
      layout: layout,
      lockRemainNow: lockRemainNow,
      lockText: lockText,
      cdRemainMs: cdRemainMs,
      fmtCd: fmtCd,
      cdButtonText: cdButtonText,
      cdButtonActive: cdButtonActive,
      cdStripText: cdStripText,
      enterLabel: enterLabel,
      canPressEnter: canPressEnter,
      handleClick: handleClick,
      isOpen: function () { return !!(currentScreen && mc.screen === currentScreen) },
      clicks: function () { return clickPool.slice() },
      boxes: { close: B_CLOSE, party: B_PARTY, enter: B_ENTER, tab: TAB, hero: HERO, rew: REW, lock: LOCK, record: B_REC, board: B_BOARD, bossTab: B_TAB },
      bossTabs: BOSS_TABS,
      texDef: TEXDEF,
      iconIdx: ICON_IDX,
      iconCell: ICON_CELL,
      iconN: ICON_N,
      design: { W: W, H: H }
    }
  }

  console.info(TAG + '클라이언트 준비 완료 (「보스 던전」 입장 UI v2 · 모노 다크 글래스 · 보스 3탭(포자 군주/강철 기사/드래곤) · ⏳ 재도전 쿨타임 버튼 내 카운트다운)')
})()
