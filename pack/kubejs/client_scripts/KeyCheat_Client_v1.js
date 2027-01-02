// kubejs/client_scripts/KeyCheat_Client_v1.js
// ⌨️ 인게임 단축키 치트시트 — 10번 (모험 / 생활 / 공통 분리 · 검색 · 충돌 경고)
//
// ── 무엇을 하나 ─────────────────────────────────────────────────────
//   /단축키 (또는 메뉴 › 조작 안내 의 [단축키 치트시트 열기] 버튼) → 화면을 연다.
//   KC «모노 다크 글래스» (RS-A · PF-C · AT-B v2 · exchange_glass 와 같은 디자인 언어):
//     · 논리 1600×900 캔버스 · 화면에 맞춰 k 배율 · 가운데 정렬
//     · 반투명 옵시디언 유리 · 1px 하얀 하이라이트 보더 · 에메랄드 = 활성 탭/선택 · 골드 = 주의 · 레드 = 충돌
//     · 상단 브랜드 필 (RAKS CREATE | 단축키) · 우상단 원형 닫기(✕) · 하단 ESC 키캡 안내
//     · 텍스처 assets/kubejs/textures/gui/keycheat_glass/ — 모든 blit 은 rawBlit 하나를 거친다
//         (RenderSystem.enableBlend / defaultBlendFunc / setShaderColor(1,1,1,1) → 틴트 → g.blit → finally 복원)
//       텍스처가 없거나 blit 이 실패하면 그 조각만 fill 그리기로 폴백한다 (검정 뭉개짐 방지).
//   화면 구성
//     · 헤더: 키보드 아이콘 + '단축키 치트시트' + 부제 · 오른쪽에 '지금 생활/모험 월드 · 자동 선택 탭' 칩
//     · 탭 3개 [모험] [생활] [공통] — 현재 차원에 맞는 탭이 열릴 때 자동 선택된다
//         (모험 = kubejs:rrpg · kubejs:rrpg_boss, 그 밖은 생활. MenuCore.isAdventureDim 과 같은 기준)
//     · 검색창: 타이핑 즉시 필터 (키 이름 · 기능 이름 · 설명 · 조건 · 출처)
//         검색어가 있으면 현재 탭 안에서 찾고, 다른 탭에 결과가 있으면 탭별 건수와 바로가기 칩을 보여 준다
//     · 칩 2개: [전체 N] [충돌 N건] — 충돌 칩을 켜면 그 세계에서 겹치는 키에 연루된 항목만 모아 보여 준다
//     · 목록: 2열 카드 그리드 (한 카드 = 키캡 · 기능 이름 · 설명 2줄 · 범위 태그 · 충돌/주의 배지), 휠 스크롤
//     · 오른쪽 '충돌 점검' 패널: 지금 보고 있는 탭의 세계에서 같은 키를 쓰는 항목 쌍을 위험(레드)/주의(호박)로 표시
//
// ── 충돌 판정 (같은 차원 안에서 겹치는 키만) ─────────────────────────
//   · 각 항목은 tab(모험 전용 · 생활 전용 · 공통) 을 가진다.
//   · 모험 세계에서 쓰는 키 = tab 'adventure' + 'common' / 생활 세계에서 쓰는 키 = tab 'life' + 'common'
//   · 모험 전용 키와 생활 전용 키는 같은 키여도 서로 다른 세계라 충돌이 아니다
//       (예: 1·2 = 모험의 HP/MP 포션  ↔  생활의 핫바 1~9 · grave(₩) 키 = 모험 핫바 모드  ↔  생활 그룹 보이스
//        좌·우클릭 = 모험 Epic Fight 공격/가드  ↔  생활의 공격·사용)
//   · 화면 안에서만 쓰는 단축키(kind 'screen')는 서로 다른 화면에서만 살아 있으므로 충돌 판정에서 뺀다
//   · 위험(레드) = 같은 세계에서 사람이 실제로 둘 다 누를 수 있는 키 (예: 왼쪽 Alt 회피 ↔ Create 도구 메뉴)
//   · 주의(호박) = 한쪽이 인벤토리 화면 안에서만 동작하는 등 상황이 갈리는 키 (gui: true)
//   · 충돌 칩/건수는 보고 있는 탭의 세계 기준 (공통 탭은 모험 + 생활 두 세계)
//
// ── 데이터 출처 (2027-01-02 전수 스캔 · 실제로 동작하는 키만) ──────────
//   client_scripts: SkillTab(왼쪽 Alt 회피 · K 스킬창) · RpgPotionQuick(1·2 포션) · VoiceGroup(grave 키) ·
//     Party(P) · Chunk/FtbMapKeyFix(T) · HudEdit(F12) · Fishing(좌·우클릭·Space 릴 감기) ·
//     MinimapPosition(생활 X 미니맵 확대 · 모험은 해제) · VoiceMute(N 음소거) · HotkeyLayout(J·H 제트팩) ·
//     CombatAddonKeys(공격 좌클릭 · 가드 우클릭, 나머지 Epic Fight 키 해제) · CarryKey(왼쪽 Shift) ·
//     ArmourersKeys/ArmourersUndoKey(Shift+Z 되돌리기) · WaypointKey(, 웨이포인트) · VoiceSettingsKey(C 해제) ·
//     ChunkToggleKey(F4 해제) · RpgHud(RRPG 핫바 잠금) · RpgEpicMode(Epic Fight 전환 키 상시 해제) ·
//     각 화면 keyPressed(ESC·R·Tab·Enter·Space·화살표·+/-·1~3·C·E·0·Backspace·F1)
//   pack/options.txt: 바닐라 키매핑 · 모드 키매핑 (실제로 지정된 키만 — unknown/해제된 키 · 없는 모드(Combat Roll) ·
//     해제된 G 입력 모드 · C 마이크 설정 · B 웨이포인트 · Z 미니맵 확대 같은 옛 키는 넣지 않는다)
//   Menu_Shared_v1.js: ADVENTURE_DIMS · isAdventureDim 차원 기준
//
//   Rhino 규칙: var 만 · 화살표/템플릿 금지 · 블록 안 var 금지 · global 새 키 대입 없음(MC.cli 속성만) · 8자리 색 | 0
(function () {
  'use strict'

  var MC = (typeof global !== 'undefined' && global) ? global.MenuCore : null
  var logTag = '[단축키] '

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
  var McSimpleSound = null
  try { McSimpleSound = Java.loadClass('net.minecraft.client.resources.sounds.SimpleSoundInstance') } catch (e3) { McSimpleSound = null }
  var McSoundEvents = null
  try { McSoundEvents = Java.loadClass('net.minecraft.sounds.SoundEvents') } catch (e4) { McSoundEvents = null }
  var RenderSysCls = null
  try { RenderSysCls = Java.loadClass('com.mojang.blaze3d.systems.RenderSystem') } catch (e5) { RenderSysCls = null }

  var errOnce = {}
  function logOnce(key, err) {
    if (errOnce[key]) return
    errOnce[key] = true
    try { console.error(logTag + key + ' 오류: ' + err) } catch (e) {}
  }

  // ══════════════════════════════════════════════════════════════
  // 1. 색 — 모노 다크 글래스 (RS-A · PF-C · AT-B v2 와 같은 값)
  // ══════════════════════════════════════════════════════════════
  function argb(a, r, g, b) {
    return (((a & 0xFF) << 24) | ((r & 0xFF) << 16) | ((g & 0xFF) << 8) | (b & 0xFF)) | 0
  }
  function clamp(v, lo, hi) {
    if (!(v >= lo)) return lo
    if (v > hi) return hi
    return v
  }
  var BG_R = 13
  var BG_G = 16
  var BG_B = 22
  function T(r, g, b, a) {
    var k = clamp(a === undefined || a === null ? 1 : a, 0, 1)
    return argb(255, Math.round(r * k + BG_R * (1 - k)), Math.round(g * k + BG_G * (1 - k)),
      Math.round(b * k + BG_B * (1 - k)))
  }
  var WHITE = T(245, 247, 250, 1)
  var MUTED = T(176, 184, 197, 1)
  var FAINT = T(146, 155, 170, 1)
  var EMERALD = T(52, 211, 153, 1)
  var EMERALD_HI = T(110, 231, 183, 1)
  var GOLD = T(240, 200, 120, 1)
  var GOLD_HI = T(255, 228, 165, 1)
  var RED = T(255, 122, 112, 1)
  var RED_HI = T(255, 190, 184, 1)
  var SKY_HI = T(190, 231, 255, 1)
  var LAVENDER = T(205, 196, 235, 1)
  var DARK_TXT = T(7, 34, 26, 1)
  var DIM_BG = argb(255, 10, 11, 15)

  // ══════════════════════════════════════════════════════════════
  // 2. 텍스처 — keycheat_glass/ (KC «모노 다크 글래스»)
  // ══════════════════════════════════════════════════════════════
  var KG = 'textures/gui/keycheat_glass/'
  var TEXDEF = {
    win9: { path: KG + 'win9.png', size: [136, 136], corner: 34 },
    panel: { path: KG + 'panel.png', size: [88, 88], corner: 22 },
    glassSoft: { path: KG + 'glasssoft.png', size: [64, 64], corner: 16 },
    fillTint: { path: KG + 'filltint.png', size: [64, 64], corner: 16 },
    ringSel: { path: KG + 'ringsel.png', size: [64, 64], corner: 16 },
    card: { path: KG + 'card.png', size: [60, 60], corner: 15 },
    cardHov: { path: KG + 'cardhov.png', size: [60, 60], corner: 15 },
    cardDanger: { path: KG + 'carddanger.png', size: [60, 60], corner: 15 },
    cardWarn: { path: KG + 'cardwarn.png', size: [60, 60], corner: 15 },
    tabOn: { path: KG + 'tabon.png', size: [88, 88], corner: 22 },
    tabOff: { path: KG + 'taboff.png', size: [88, 88], corner: 22 },
    tabHov: { path: KG + 'tabhov.png', size: [88, 88], corner: 22 },
    chipOn: { path: KG + 'chipon.png', size: [60, 60], corner: 15 },
    chipOff: { path: KG + 'chipoff.png', size: [60, 60], corner: 15 },
    chipHov: { path: KG + 'chiphov.png', size: [60, 60], corner: 15 },
    chipDanger: { path: KG + 'chipdanger.png', size: [60, 60], corner: 15 },
    chipWarn: { path: KG + 'chipwarn.png', size: [60, 60], corner: 15 },
    btnOn: { path: KG + 'btnon.png', size: [92, 92], corner: 23 },
    btnGhost: { path: KG + 'btnghost.png', size: [72, 72], corner: 18 },
    field: { path: KG + 'field.png', size: [60, 60], corner: 15 },
    badgeDanger: { path: KG + 'badgedanger.png', size: [56, 56], corner: 14 },
    badgeWarn: { path: KG + 'badgewarn.png', size: [56, 56], corner: 14 },
    tagSoft: { path: KG + 'tagsoft.png', size: [48, 48], corner: 12 },
    brand: { path: KG + 'brand.png', size: [72, 72], corner: 18 },
    closeC: { path: KG + 'closec.png', size: [76, 76], corner: 19 },
    scroll: { path: KG + 'scroll.png', size: [32, 32], corner: 8 },
    scrollHov: { path: KG + 'scrollhov.png', size: [32, 32], corner: 8 },
    keycap: { path: KG + 'keycap.png', size: [56, 56], corner: 14 },
    glow: { path: KG + 'glow.png', size: [128, 128] },
    backdrop: { path: KG + 'backdrop.png', size: [800, 450] },
    icons: { path: KG + 'icons.png', size: [1536, 64] }
  }
  // icons.png 칸 순서 — key_cheat_art/build_textures.py 의 ICONS 와 같아야 한다 (24칸 × 64px)
  var ICON_IDX = {
    keyboard: 0, search: 1, warning: 2, warningCircle: 3,
    x: 4, caretL: 5, caretR: 6, caretUp: 7,
    caretDown: 8, check: 9, checkCircle: 10, info: 11,
    sword: 12, plant: 13, compass: 14, users: 15,
    mic: 16, mouse: 17, gear: 18, list: 19,
    funnel: 20, sparkle: 21, backpack: 22, cursorClick: 23
  }
  var ICON_CELL = 64
  var ICON_N = 24

  var TX = { tried: false, map: {}, fail: 0 }
  var RLCls = null
  try { RLCls = Java.loadClass('net.minecraft.resources.ResourceLocation') } catch (e6) { RLCls = null }

  function txRl(path) {
    try {
      var p = String(path)
      if (p.indexOf('kubejs:') === 0) p = p.substring(7)
      if (RLCls && typeof RLCls.fromNamespaceAndPath === 'function') return RLCls.fromNamespaceAndPath('kubejs', p)
      if (RLCls && typeof RLCls.parse === 'function') return RLCls.parse('kubejs:' + p)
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
      for (var k in TEXDEF) {
        if (!Object.prototype.hasOwnProperty.call(TEXDEF, k)) continue
        try {
          var p = String(TEXDEF[k].path)
          if (p.indexOf('kubejs:') === 0) p = p.substring(7)
          var rl = txRl(p)
          if (!rl) continue
          var res = rm.getResource(rl)
          var present = !!(res && (typeof res.isPresent === 'function' ? res.isPresent() : true))
          if (present) TX.map[k] = rl
        } catch (e1) {}
      }
    } catch (e2) {}
  }

  // ── 블렌드 가드 — 모든 blit 은 rawBlit 하나로 ─────────────────
  var blendWarned = false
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
      TX.fail++
      if (!blendWarned) { blendWarned = true; try { console.error(logTag + 'blit: ' + e) } catch (e0) {} }
      return false
    } finally {
      blendEnd(prev)
    }
  }
  function txFull(g, key, x, y, w, h, tr, tg, tb, ta) {
    if (!TX.tried) txInit()
    var rl = TX.map[key]
    var def = TEXDEF[key]
    if (!rl || !def) return false
    return rawBlit(g, rl, x, y, w, h, 0, 0, def.size[0], def.size[1], def.size[0], def.size[1],
      tr === undefined ? 1 : tr, tg === undefined ? 1 : tg, tb === undefined ? 1 : tb, ta === undefined ? 1 : ta)
  }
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
  function txGlow(g, cx, cy, w, h, r, gg, b, am) {
    if (!TX.tried) txInit()
    var rl = TX.map.glow
    if (!rl) return false
    return rawBlit(g, rl, cx - w / 2, cy - h / 2, w, h, 0, 0, 128, 128, 128, 128,
      r / 255, gg / 255, b / 255, am === undefined ? 1 : am)
  }
  // 9-slice — 텍스처 한 변 = 2 × corner(논리) · 가운데 스트립은 2px 소스(균일 영역)를 늘린다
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
    var C = def.corner
    var cs = Math.round(twx / 2)
    var mx0 = Math.round(twx / 2) - 1
    var my0 = Math.round(thx / 2) - 1
    if (w <= C * 2 && h <= C * 2) {
      return rawBlit(g, rl, x, y, w, h, 0, 0, twx, thx, twx, thx, r2, g2, b2, a2)
    }
    if (h <= C * 2) {
      var midW1 = w - C * 2
      if (!rawBlit(g, rl, x, y, C, h, 0, 0, cs, thx, twx, thx, r2, g2, b2, a2)) return false
      if (!rawBlit(g, rl, x + w - C, y, C, h, twx - cs, 0, cs, thx, twx, thx, r2, g2, b2, a2)) return false
      if (midW1 > 0) {
        if (!rawBlit(g, rl, x + C, y, midW1, h, mx0, 0, 2, thx, twx, thx, r2, g2, b2, a2)) return false
      }
      return true
    }
    if (w <= C * 2) {
      var midH1 = h - C * 2
      if (!rawBlit(g, rl, x, y, w, C, 0, 0, twx, cs, twx, thx, r2, g2, b2, a2)) return false
      if (!rawBlit(g, rl, x, y + h - C, w, C, 0, thx - cs, twx, cs, twx, thx, r2, g2, b2, a2)) return false
      if (midH1 > 0) {
        if (!rawBlit(g, rl, x, y + C, w, midH1, 0, my0, twx, 2, twx, thx, r2, g2, b2, a2)) return false
      }
      return true
    }
    var midW = w - C * 2
    var midH = h - C * 2
    if (!rawBlit(g, rl, x, y, C, C, 0, 0, cs, cs, twx, thx, r2, g2, b2, a2)) return false
    if (!rawBlit(g, rl, x + w - C, y, C, C, twx - cs, 0, cs, cs, twx, thx, r2, g2, b2, a2)) return false
    if (!rawBlit(g, rl, x, y + h - C, C, C, 0, thx - cs, cs, cs, twx, thx, r2, g2, b2, a2)) return false
    if (!rawBlit(g, rl, x + w - C, y + h - C, C, C, twx - cs, thx - cs, cs, cs, twx, thx, r2, g2, b2, a2)) return false
    if (!rawBlit(g, rl, x + C, y, midW, C, mx0, 0, 2, cs, twx, thx, r2, g2, b2, a2)) return false
    if (!rawBlit(g, rl, x + C, y + h - C, midW, C, mx0, thx - cs, 2, cs, twx, thx, r2, g2, b2, a2)) return false
    if (!rawBlit(g, rl, x, y + C, C, midH, 0, my0, cs, 2, twx, thx, r2, g2, b2, a2)) return false
    if (!rawBlit(g, rl, x + w - C, y + C, C, midH, twx - cs, my0, cs, 2, twx, thx, r2, g2, b2, a2)) return false
    return rawBlit(g, rl, x + C, y + C, midW, midH, mx0, my0, 2, 2, twx, thx, r2, g2, b2, a2)
  }

  // ══════════════════════════════════════════════════════════════
  // 3. 그리기 기본 (논리 px · fill 은 끝점 두 개)
  // ══════════════════════════════════════════════════════════════
  function fillRect(g, x, y, w, h, col) {
    if (!(w > 0) || !(h > 0)) return
    try { g.fill(Math.round(x), Math.round(y), Math.round(x + w), Math.round(y + h), (col | 0)) } catch (e) {}
  }
  function boxFallback(g, x, y, w, h, fillCol, borderCol) {
    fillRect(g, x, y, w, h, fillCol === undefined || fillCol === null ? argb(210, 14, 18, 25) : fillCol)
    if (borderCol === null) return
    var bc = borderCol === undefined ? argb(34, 255, 255, 255) : borderCol
    fillRect(g, x, y, w, 1, bc)
    fillRect(g, x, y + h - 1, w, 1, bc)
    fillRect(g, x, y, 1, h, bc)
    fillRect(g, x + w - 1, y, 1, h, bc)
  }
  function box(g, key, x, y, w, h, fillCol, borderCol) {
    if (txNine(g, key, x, y, w, h)) return true
    boxFallback(g, x, y, w, h, fillCol, borderCol)
    return false
  }
  function hit(mx, my, x, y, w, h) {
    return mx >= x && mx < x + w && my >= y && my < y + h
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
  function TS(em) { return Number(em) * 0.112 }
  function twOf(font, text, em) { return strW(font, text) * TS(em) }
  function drawTextScaled(g, font, text, x, y, scale, color, shadow) {
    var s = String(text === undefined || text === null ? '' : text)
    if (!s) return
    var sc = Number(scale) || 1
    if (sc <= 0.01) return
    if (Math.abs(sc - 1) < 0.01) { drawStr(g, font, s, x, y, color, shadow); return }
    var pushed = false
    try {
      g.pose().pushPose()
      pushed = true
      g.pose().translate(x, y, 0)
      g.pose().scale(sc, sc, 1)
      drawStr(g, font, s, 0, 0, color, shadow)
    } catch (e) {
      if (pushed) { try { g.pose().popPose() } catch (eP) {} }
      drawStr(g, font, s, x, y, color, shadow)
      return
    }
    try { g.pose().popPose() } catch (e2) {}
  }
  // 왼쪽 · 세로 가운데 정렬 (글리프 높이 8px → cy - 4×scale)
  function textL(g, font, text, x, cy, em, col, shadow) {
    var sc = TS(em)
    drawTextScaled(g, font, text, x, cy - 4 * sc, sc, col, shadow)
  }
  function textR(g, font, text, right, cy, em, col, shadow) {
    var sc = TS(em)
    drawTextScaled(g, font, text, right - strW(font, text) * sc, cy - 4 * sc, sc, col, shadow)
  }
  function textC(g, font, text, cx, cy, em, col, shadow) {
    var sc = TS(em)
    drawTextScaled(g, font, text, cx - strW(font, text) * sc / 2, cy - 4 * sc, sc, col, shadow)
  }
  function textFitL(g, font, text, x, cy, em, maxW, col, shadow, minScale) {
    var s = String(text === undefined || text === null ? '' : text)
    if (!s) return 0
    if (!(maxW > 0)) return 0
    var w = strW(font, s) * TS(em)
    if (w <= maxW) { textL(g, font, s, x, cy, em, col, shadow); return w }
    var lo = Number(minScale) || 0.76
    var sc = maxW / w
    if (sc >= lo) { textL(g, font, s, x, cy, em * sc, col, shadow); return maxW }
    var cut = s
    var fem = em * lo
    while (cut.length > 1 && strW(font, cut + '…') * TS(fem) > maxW) cut = cut.substring(0, cut.length - 1)
    var out = cut + '…'
    textL(g, font, out, x, cy, fem, col, shadow)
    return strW(font, out) * TS(fem)
  }
  function textFitR(g, font, text, right, cy, em, maxW, col, shadow, minScale) {
    var s = String(text === undefined || text === null ? '' : text)
    if (!s) return 0
    if (!(maxW > 0)) return 0
    var w = strW(font, s) * TS(em)
    if (w <= maxW) { textR(g, font, s, right, cy, em, col, shadow); return w }
    var lo = Number(minScale) || 0.76
    var sc = maxW / w
    if (sc >= lo) { textR(g, font, s, right, cy, em * sc, col, shadow); return maxW }
    var cut = s
    var fem = em * lo
    while (cut.length > 1 && strW(font, cut + '…') * TS(fem) > maxW) cut = cut.substring(0, cut.length - 1)
    var out = cut + '…'
    textR(g, font, out, right, cy, fem, col, shadow)
    return strW(font, out) * TS(fem)
  }
  // 2줄 말줄임 — 폭에 맞춰 최대 2줄, 남으면 마지막 줄 끝에 …
  function clamp2(font, text, em, maxW) {
    var s = String(text === undefined || text === null ? '' : text)
    var out = []
    var rest = s
    if (!(maxW > 0)) return out
    if (strW(font, s) * TS(em) <= maxW) { out.push(s); return out }
    var guard = 0
    while (rest !== '' && out.length < 2 && guard < 4) {
      guard++
      var n = rest.length
      while (n > 1 && strW(font, rest.substring(0, n)) * TS(em) > maxW) n--
      if (n >= rest.length) { out.push(rest); rest = ''; break }
      var cut = n
      var sp = rest.lastIndexOf(' ', n)
      if (sp > 0) cut = sp
      var line = rest.substring(0, cut)
      rest = rest.substring(cut).replace(/^\s+/, '')
      if (out.length === 1) {
        if (rest !== '') {
          while (line.length > 1 && strW(font, line + '…') * TS(em) > maxW) line = line.substring(0, line.length - 1)
          line = line + '…'
        }
        out.push(line)
        rest = ''
        break
      }
      out.push(line)
    }
    return out
  }

  // ── 사운드 ─────────────────────────────────────────────────────
  function soundField(name) {
    if (!McSoundEvents) return null
    var v = null
    try { v = McSoundEvents[name] } catch (e0) { v = null }
    if (!v) return null
    try { if (typeof v.value === 'function') v = v.value() } catch (e1) {}
    return v
  }
  function sound(name, pitch) {
    if (!McSimpleSound || !mc || !mc.getSoundManager) return
    try {
      var ev = soundField(name)
      if (!ev) return
      var inst = McSimpleSound.forUI(ev, pitch === undefined ? 1.0 : pitch, 0.6)
      mc.getSoundManager().play(inst)
    } catch (e) {}
  }

  // ══════════════════════════════════════════════════════════════
  // 4. 단축키 데이터 — 실제로 동작하는 키만 (2027-01-02 전수 스캔)
  //    tab: 'adventure' 모험 전용 · 'life' 생활 전용 · 'common' 공통
  //    kind: 'global' 게임 중(화면 닫힘) · 'screen' 화면 안에서만
  //    cond: 조건 (없으면 '') · gui: 화면(GUI) 안에서만 → 겹침은 '주의(호박)'
  //    keys: 키 id 배열 (충돌 판정 단위) · keyLabel: 키캡 표시 · kw: 검색 보조어
  // ══════════════════════════════════════════════════════════════
  var GRAVE_CH = String.fromCharCode(96)
  var GROUPS = {
    combat: { label: '전투', icon: 'sword' },
    skill: { label: '스킬', icon: 'sparkle' },
    life: { label: '생활', icon: 'plant' },
    item: { label: '아이템 · 가방', icon: 'backpack' },
    move: { label: '이동 · 조작', icon: 'mouse' },
    world: { label: '지도 · 영토', icon: 'compass' },
    voice: { label: '음성 · 파티', icon: 'mic' },
    gear: { label: '편의 · 도구', icon: 'gear' },
    system: { label: '시스템', icon: 'keyboard' },
    screen: { label: '화면 단축키', icon: 'cursorClick' }
  }
  var TAB_DEFS = [
    { id: 'adventure', label: '모험', icon: 'sword' },
    { id: 'life', label: '생활', icon: 'plant' },
    { id: 'common', label: '공통', icon: 'keyboard' }
  ]
  var ENTRIES = [
    // ── 모험 (kubejs:rrpg · kubejs:rrpg_boss) ──────────────────
    { id: 'adv_evade', tab: 'adventure', kind: 'global', group: 'combat', keys: ['LALT'], keyLabel: 'L-Alt',
      title: '구르기 · 스텝 회피 (Epic Fight DodgeSkill)', cond: '전투 모드', src: 'CombatAddonKeys_Client_v1.js',
      desc: 'Epic Fight 정식 회피기(epicfight:roll · epicfight:step) 발동 — 누르고 있는 WASD 방향으로 · Lv.1 이상',
      kw: '왼쪽 alt left alt 회피 구르기 스텝 evade roll step 닷지 dodge' },
    { id: 'adv_attack', tab: 'adventure', kind: 'global', group: 'combat', keys: ['LMB'], keyLabel: '좌클릭',
      title: '공격 (Epic Fight)', cond: '전투 모드', src: 'CombatAddonKeys_Client_v1.js',
      desc: '전투 모드의 기본 공격 — 스킬도 좌클릭으로 시전',
      kw: 'left click attack 공격 에픽파이트 epic fight 마우스' },
    { id: 'adv_guard', tab: 'adventure', kind: 'global', group: 'combat', keys: ['RMB'], keyLabel: '우클릭',
      title: '가드 (Epic Fight)', cond: '전투 모드', src: 'CombatAddonKeys_Client_v1.js',
      desc: '전투 모드에서 무기로 막기',
      kw: 'right click guard 가드 막기 방어 에픽파이트 마우스' },
    { id: 'adv_skillwin', tab: 'adventure', kind: 'global', group: 'skill', keys: ['K'], keyLabel: 'K',
      title: '스킬창 열기', cond: '', src: 'SkillTab_Client_v1.js',
      desc: '자체 스킬창 — 모험 · 보스 차원에서만 열립니다 (생활 월드에서는 열리지 않음)',
      kw: 'skill window 스킬창 스킬 트리 직업 k' },
    { id: 'adv_skill_slot', tab: 'adventure', kind: 'global', group: 'skill', keys: [], keyLabel: '직접 지정',
      title: '스킬 슬롯 1~5 발동', cond: '전투 모드', src: 'SkillTab_Client_v1.js',
      desc: '스킬창(K) › 슬롯 지정 에서 키보드 · 마우스를 직접 지정 — 모험 차원에서만 발동',
      kw: 'skill slot 스킬 슬롯 단축키 지정 커스텀 키바인드' },
    { id: 'adv_hp_potion', tab: 'adventure', kind: 'global', group: 'combat', keys: ['1'], keyLabel: '1',
      title: 'HP 포션 빠른 사용', cond: '전투 모드', src: 'RpgPotionQuick_Client_v1.js',
      desc: '전투 모드(핫바 닫힘)에서 1번 키로 HP 포션을 바로 마십니다',
      kw: 'hp heal 체력 물약 포션 potion 1번' },
    { id: 'adv_mp_potion', tab: 'adventure', kind: 'global', group: 'combat', keys: ['2'], keyLabel: '2',
      title: 'MP 포션 빠른 사용', cond: '전투 모드', src: 'RpgPotionQuick_Client_v1.js',
      desc: '전투 모드(핫바 닫힘)에서 2번 키로 MP 포션을 바로 마십니다',
      kw: 'mp mana 마나 물약 포션 potion 2번' },
    { id: 'adv_hotbar_mode', tab: 'adventure', kind: 'global', group: 'combat', keys: ['GRAVE'], keyLabel: GRAVE_CH,
      title: '핫바 모드 전환', cond: '', src: 'VoiceGroup_Client_v1.js · RpgLevel_Client_v1.js',
      desc: '전투 모드 ↔ 일반 모드 — 일반 모드에서는 1~9 핫바 · 휠 · Q 가 바닐라처럼 동작',
      kw: 'hotbar 핫바 인벤토리 모드 전환 바닐라 grave ' + GRAVE_CH },

    // ── 생활 (오버월드 · 네더 · 엔더 등 모험/보스가 아닌 모든 차원) ──
    { id: 'life_minimap_zoom', tab: 'life', kind: 'global', group: 'world', keys: ['X'], keyLabel: 'X',
      title: '미니맵 확대', cond: '', src: 'MinimapPosition_Client_v1.js',
      desc: '생활 월드에서만 X — 모험 · 보스 차원에서는 키가 풀려 있습니다',
      kw: 'minimap 미니맵 확대 지도 x enlarge' },
    { id: 'life_voicegroup', tab: 'life', kind: 'global', group: 'voice', keys: ['GRAVE'], keyLabel: GRAVE_CH,
      title: '그룹 보이스 UI 열기', cond: '', src: 'VoiceGroup_Client_v1.js',
      desc: '생활 월드에서 ' + GRAVE_CH + ' — 모험에서는 핫바 모드 전환이 됩니다',
      kw: '그룹 보이스 음성 채팅 voice group ui mic ' + GRAVE_CH },
    { id: 'life_fishing', tab: 'life', kind: 'global', group: 'life', keys: ['LMB', 'RMB', 'SPACE'], keyLabel: '좌·우클릭·Space',
      title: '낚시 미니게임 — 릴 감기', cond: '미니게임 중', src: 'Fishing_Client_v1.js',
      desc: '물고기가 물면 누르고 있는 동안 릴을 감습니다 — 미니게임 중에는 점프가 막힙니다',
      kw: '낚시 fishing 릴 물고기 미니게임 space 좌클릭 우클릭 당기기' },
    { id: 'life_hotbar', tab: 'life', kind: 'global', group: 'item', keys: ['1', '2', '3', '4', '5', '6', '7', '8', '9'], keyLabel: '1~9',
      title: '핫바 칸 1~9', cond: '', src: 'pack/options.txt (바닐라)',
      desc: '생활 월드의 1~9 핫바 선택 — 모험에서는 ' + GRAVE_CH + ' 로 핫바 모드를 켰을 때만',
      kw: 'hotbar 핫바 슬롯 1 2 3 4 5 6 7 8 9 인벤토리 칸' },
    { id: 'life_attack_use', tab: 'life', kind: 'global', group: 'item', keys: ['LMB', 'RMB'], keyLabel: '좌·우클릭',
      title: '공격 · 사용', cond: '', src: 'pack/options.txt (바닐라)',
      desc: '생활 월드의 바닐라 좌클릭(공격 · 부수기) / 우클릭(사용 · 설치)',
      kw: 'attack use 공격 사용 부수기 설치 좌클릭 우클릭 마우스 바닐라' },

    // ── 공통 (모든 차원) ──────────────────────────────────────
    { id: 'c_esc', tab: 'common', kind: 'global', group: 'system', keys: ['ESC'], keyLabel: 'ESC',
      title: 'ESC 메뉴', cond: '', src: 'Pause_Client_v1.js',
      desc: 'ESC-A 런처 — 계속하기 · 설정 · 사운드 · HUD 편집 · 나가기',
      kw: 'esc menu pause 메뉴 일시정지 런처 설정' },
    { id: 'c_cmd', tab: 'common', kind: 'global', group: 'system', keys: ['SLASH'], keyLabel: '/',
      title: '명령어 입력', cond: '', src: 'pack/options.txt (바닐라)',
      desc: '채팅창에 / 입력 — /단축키 · /메뉴 · /상점 · /우편함 …',
      kw: 'command 명령어 채팅 slash /' },
    { id: 'c_chat', tab: 'common', kind: 'global', group: 'system', keys: ['ENTER'], keyLabel: 'Enter',
      title: '채팅 입력', cond: '', src: 'pack/options.txt (바닐라)',
      desc: '채팅창을 열고 메시지 입력',
      kw: 'chat 채팅 입력 엔터 enter' },
    { id: 'c_inventory', tab: 'common', kind: 'global', group: 'item', keys: ['TAB'], keyLabel: 'Tab',
      title: '인벤토리', cond: '', src: 'pack/options.txt (key.inventory = Tab)',
      desc: '인벤토리 열기 — E 가 아니라 Tab 입니다',
      kw: 'inventory 인벤토리 가방 tab e' },
    { id: 'c_move', tab: 'common', kind: 'global', group: 'move', keys: ['W', 'A', 'S', 'D'], keyLabel: 'W A S D',
      title: '이동', cond: '', src: 'pack/options.txt (바닐라)',
      desc: '앞 · 왼쪽 · 뒤 · 오른쪽',
      kw: 'move 이동 wasd 걷기 앞뒤좌우' },
    { id: 'c_jump', tab: 'common', kind: 'global', group: 'move', keys: ['SPACE'], keyLabel: 'Space',
      title: '점프', cond: '', src: 'pack/options.txt (바닐라)',
      desc: '점프 — 낚시 미니게임 중에는 릴 감기로 바뀝니다',
      kw: 'jump 점프 space 스페이스' },
    { id: 'c_sprint', tab: 'common', kind: 'global', group: 'move', keys: ['LCTRL'], keyLabel: 'L-Ctrl',
      title: '전력질주', cond: '', src: 'pack/options.txt (바닐라)',
      desc: '왼쪽 Ctrl 을 누른 채 이동하면 달립니다',
      kw: 'sprint 전력질주 달리기 ctrl 컨트롤' },
    { id: 'c_sneak', tab: 'common', kind: 'global', group: 'move', keys: ['V'], keyLabel: 'V',
      title: '웅크리기', cond: '', src: 'pack/options.txt (key.sneak = V)',
      desc: 'Shift 가 아니라 V — 왼쪽 Shift 는 Carry On 들어올리기 키',
      kw: 'sneak 웅크리기 앉기 스니크 v shift' },
    { id: 'c_drop', tab: 'common', kind: 'global', group: 'item', keys: ['Q'], keyLabel: 'Q',
      title: '아이템 버리기', cond: '', src: 'pack/options.txt (바닐라)',
      desc: '모험 전투 모드에서는 잠깁니다 (핫바 잠금)',
      kw: 'drop 버리기 q 아이템' },
    { id: 'c_offhand', tab: 'common', kind: 'global', group: 'item', keys: ['F'], keyLabel: 'F',
      title: '왼손 ↔ 주손 교체', cond: '', src: 'pack/options.txt (바닐라)',
      desc: '주손과 왼손(보조손) 아이템을 맞바꿉니다',
      kw: 'offhand swap 왼손 보조손 교체 f' },
    { id: 'c_pick', tab: 'common', kind: 'global', group: 'item', keys: ['MMB'], keyLabel: '휠클릭',
      title: '블록 지정 (스포이드)', cond: '', src: 'pack/options.txt (바닐라)',
      desc: '가리키는 블록을 핫바로 가져옵니다',
      kw: 'pick block 블록 지정 스포이드 마우스 휠클릭 middle' },
    { id: 'c_screenshot', tab: 'common', kind: 'global', group: 'system', keys: ['F2'], keyLabel: 'F2',
      title: '스크린샷', cond: '', src: 'pack/options.txt (바닐라)',
      desc: '화면을 스크린샷으로 저장',
      kw: 'screenshot 스크린샷 캡처 f2' },
    { id: 'c_perspective', tab: 'common', kind: 'global', group: 'move', keys: ['F5'], keyLabel: 'F5',
      title: '시점 전환', cond: '', src: 'pack/options.txt (바닐라)',
      desc: '1인칭 ↔ 3인칭 시점',
      kw: 'perspective 시점 전환 1인칭 3인칭 f5' },
    { id: 'c_playerlist', tab: 'common', kind: 'global', group: 'system', keys: ['F7'], keyLabel: 'F7',
      title: '플레이어 목록', cond: '', src: 'pack/options.txt (바닐라)',
      desc: '접속 중인 플레이어 목록 보기',
      kw: 'player list 플레이어 목록 접속자 f7' },
    { id: 'c_fullscreen', tab: 'common', kind: 'global', group: 'system', keys: ['F11'], keyLabel: 'F11',
      title: '전체 화면', cond: '', src: 'pack/options.txt (바닐라)',
      desc: '전체 화면 ↔ 창 모드',
      kw: 'fullscreen 전체화면 창모드 f11' },
    { id: 'c_chunk', tab: 'common', kind: 'global', group: 'world', keys: ['T'], keyLabel: 'T',
      title: '영토 보호 (청크)', cond: '', src: 'FtbMapKeyFix_Client_v1.js · Chunk_Client_v1.js',
      desc: 'FTB Chunks 청크 점유 화면 열기',
      kw: 'chunk territory 영토 보호 청크 점령 ftb t' },
    { id: 'c_partyvoice', tab: 'common', kind: 'global', group: 'voice', keys: ['P'], keyLabel: 'P',
      title: '파티 보이스 입력 모드 전환', cond: '', src: 'Party_Client_v2.js',
      desc: '상속 → 음성 감지 → 눌러서 말하기 순환',
      kw: 'party 파티 보이스 음성 입력 모드 p push to talk' },
    { id: 'c_mute', tab: 'common', kind: 'global', group: 'voice', keys: ['N'], keyLabel: 'N',
      title: '마이크 음소거', cond: '', src: 'VoiceMute_Client_v1.js (Plasmo Voice)',
      desc: 'Plasmo Voice 마이크 끄기 / 켜기',
      kw: 'mute 음소거 마이크 mic n plasmo voice' },
    { id: 'c_jetpack', tab: 'common', kind: 'global', group: 'gear', keys: ['J'], keyLabel: 'J',
      title: '제트팩 켜기 / 끄기', cond: '', src: 'HotkeyLayout_Client_v1.js (Create Jetpack)',
      desc: '입고 있는 제트팩 엔진을 켜거나 끕니다',
      kw: 'jetpack 제트팩 엔진 비행 j' },
    { id: 'c_jetpack_hover', tab: 'common', kind: 'global', group: 'gear', keys: ['H'], keyLabel: 'H',
      title: '제트팩 호버 모드', cond: '', src: 'HotkeyLayout_Client_v1.js (Create Jetpack)',
      desc: '공중에서 제자리에 떠 있는 호버 모드',
      kw: 'jetpack 호버 hover 제트팩 h' },
    { id: 'c_zoom', tab: 'common', kind: 'global', group: 'gear', keys: ['Z'], keyLabel: 'Z',
      title: '확대 (줌)', cond: '', src: 'WI-Zoom (key.wi_zoom.zoom)',
      desc: '누르고 있는 동안 화면 확대',
      kw: 'zoom 줌 확대 망원경 wi-zoom z' },
    { id: 'c_worldmap', tab: 'common', kind: 'global', group: 'world', keys: ['M'], keyLabel: 'M',
      title: '월드맵', cond: '', src: 'Xaero\'s World Map (gui.xaero_open_map)',
      desc: 'Xaero 월드맵 열기',
      kw: 'world map 월드맵 지도 xaero m' },
    { id: 'c_waypoint_add', tab: 'common', kind: 'global', group: 'world', keys: ['COMMA'], keyLabel: ',',
      title: '웨이포인트 추가', cond: '', src: 'WaypointKey_Client_v1.js (Xaero)',
      desc: '미니맵 웨이포인트 설정 — B 가 아니라 , (쉼표)',
      kw: 'waypoint 웨이포인트 추가 웨이 쉼표 comma ,' },
    { id: 'c_waypoint_list', tab: 'common', kind: 'global', group: 'world', keys: ['U'], keyLabel: 'U',
      title: '웨이포인트 목록', cond: '', src: 'Xaero (gui.xaero_waypoints_key)',
      desc: 'Xaero 웨이포인트 목록 · 설정',
      kw: 'waypoint 웨이포인트 목록 u xaero' },
    { id: 'c_minimap_settings', tab: 'common', kind: 'global', group: 'world', keys: ['Y'], keyLabel: 'Y',
      title: '미니맵 설정', cond: '', src: 'Xaero (gui.xaero_minimap_settings)',
      desc: 'Xaero 미니맵 설정 화면',
      kw: 'minimap 미니맵 설정 옵션 y' },
    { id: 'c_backpack', tab: 'common', kind: 'global', group: 'item', keys: ['B'], keyLabel: 'B',
      title: '배낭 열기', cond: '', src: 'Sophisticated Backpacks (key.sophisticatedbackpacks.open_backpack)',
      desc: '등에 멘 배낭 열기',
      kw: 'backpack 배낭 가방 b sophisticated' },
    { id: 'c_carry', tab: 'common', kind: 'global', group: 'gear', keys: ['LSHIFT'], keyLabel: 'L-Shift',
      title: '들어올리기 (Carry On)', cond: '홀드 + 우클릭', src: 'CarryKey_Client_v1.js (Carry On)',
      desc: '왼쪽 Shift 를 누른 채 빈손으로 블록 · 몹 우클릭',
      kw: 'carry on 들어올리기 옮기기 왼쪽 쉬프트 shift' },
    { id: 'c_aw_undo', tab: 'common', kind: 'global', group: 'gear', keys: ['SHIFT+Z'], keyLabel: 'Shift+Z',
      title: 'Armourer\'s Workshop 되돌리기', cond: '편집 화면', src: 'ArmourersKeys_Client_v1.js · ArmourersUndoKey_Client_v1.js',
      desc: '편집 화면 안에서 Shift+Z — 되돌리기',
      kw: 'armourers workshop 되돌리기 undo shift z' },
    { id: 'c_jei_recipe', tab: 'common', kind: 'global', group: 'gear', keys: ['R'], keyLabel: 'R', gui: true,
      title: '조합법 보기 (JEI)', cond: '인벤토리 화면', src: 'JEI (key.jei.showRecipe)',
      desc: '인벤토리에서 아이템에 마우스를 올리고 R',
      kw: 'jei recipe 조합법 레시피 r' },
    { id: 'c_jei_uses', tab: 'common', kind: 'global', group: 'gear', keys: ['U'], keyLabel: 'U', gui: true,
      title: '사용처 보기 (JEI)', cond: '인벤토리 화면', src: 'JEI (key.jei.showUses)',
      desc: '인벤토리에서 아이템에 마우스를 올리고 U',
      kw: 'jei uses 사용처 용도 u' },
    { id: 'c_jei_bookmark', tab: 'common', kind: 'global', group: 'gear', keys: ['A'], keyLabel: 'A', gui: true,
      title: '즐겨찾기 (JEI)', cond: '인벤토리 화면', src: 'JEI (key.jei.bookmark)',
      desc: '인벤토리에서 아이템에 마우스를 올리고 A',
      kw: 'jei bookmark 즐겨찾기 북마크 a' },
    { id: 'c_jei_overlay', tab: 'common', kind: 'global', group: 'gear', keys: ['CTRL+O'], keyLabel: 'Ctrl+O',
      title: 'JEI 오버레이 표시 / 숨김', cond: '', src: 'JEI (key.jei.toggleOverlay)',
      desc: 'JEI 아이템 목록 오버레이 ON / OFF',
      kw: 'jei overlay 오버레이 표시 숨김 ctrl o' },
    { id: 'c_create_toolmenu', tab: 'common', kind: 'global', group: 'gear', keys: ['LALT'], keyLabel: 'L-Alt',
      title: 'Create 도구 메뉴', cond: '도구 소지 시', src: 'Create (key_create.keyinfo.toolmenu)',
      desc: 'Create 도구를 들고 있을 때 왼쪽 Alt — 도구 메뉴 · 툴벨트',
      kw: 'create 도구 메뉴 툴벨트 toolmenu toolbelt 왼쪽 alt left alt' },
    { id: 'c_hudedit', tab: 'common', kind: 'global', group: 'system', keys: ['F12'], keyLabel: 'F12',
      title: 'HUD 편집', cond: '', src: 'HudEdit_Client_v1.js',
      desc: 'HUD 위젯을 끌어 옮기고 크기를 바꿉니다 (F12)',
      kw: 'hud 편집 위젯 옮기기 크기 f12' },

    // ── 화면 단축키 (화면 안에서만 · kind 'screen' → 충돌 판정 제외) ──
    { id: 's_refresh', tab: 'common', kind: 'screen', group: 'screen', keys: ['R'], keyLabel: 'R',
      title: '새로고침', cond: '', src: 'Ranking · Exchange · Attendance · Forge · Engrave · Appraise · RpgBossRecord',
      desc: '랭킹 · 거래소 · 출석 · 제작 · 감정 · 각인 · 보스 기록 화면',
      kw: 'refresh 새로고침 화면 r' },
    { id: 's_tab', tab: 'common', kind: 'screen', group: 'screen', keys: ['TAB'], keyLabel: 'Tab',
      title: '탭 전환', cond: '', src: 'Mail · Party · VoiceGroup · InvSee',
      desc: '우편함 · 파티 · 그룹 보이스 · 인벤토리 조회 화면',
      kw: 'tab 탭 전환 화면' },
    { id: 's_confirm', tab: 'common', kind: 'screen', group: 'screen', keys: ['ENTER', 'SPACE'], keyLabel: 'Enter·Space',
      title: '확인 · 실행', cond: '', src: 'Attendance · Forge · Engrave · Appraise · Trade · Party',
      desc: '출석 · 제작 · 감정 · 각인 화면 — 거래는 Space · 파티는 Enter 로 기본 동작',
      kw: 'confirm 확인 실행 엔터 enter space 스페이스 화면' },
    { id: 's_arrows', tab: 'common', kind: 'screen', group: 'screen', keys: ['LEFT', 'RIGHT'], keyLabel: '← →',
      title: '이전 · 다음', cond: '', src: 'Attendance · RpgBossRecord · RaksAudio',
      desc: '출석 선물 · 보스 기록 · 사운드 믹서 화면',
      kw: 'arrow 화살표 이전 다음 이동 화면' },
    { id: 's_zoom', tab: 'common', kind: 'screen', group: 'screen', keys: ['PLUS', 'MINUS'], keyLabel: '+ / −',
      title: '확대 · 축소', cond: '', src: 'RRPG_Map · Chunk',
      desc: '대륙 지도 확대/축소 · 영토 보호 격자 범위',
      kw: 'zoom 확대 축소 화면 플러스 마이너스' },
    { id: 's_diff', tab: 'common', kind: 'screen', group: 'screen', keys: ['N1', 'N2', 'N3'], keyLabel: '1 · 2 · 3',
      title: '난이도 선택', cond: '', src: 'RpgBossRecord_Client_v1.js',
      desc: '보스 도전 기록 — 쉬움 · 보통 · 어려움',
      kw: 'difficulty 난이도 보스 기록 쉬움 보통 어려움 화면' },
    { id: 's_collect', tab: 'common', kind: 'screen', group: 'screen', keys: ['C'], keyLabel: 'C',
      title: '수령 대기 받기 (출석)', cond: '', src: 'Attendance_Client_v1.js',
      desc: '출석 화면 — 수령 대기 중인 보상 한 번에 받기',
      kw: 'attendance 출석 수령 보상 받기 collect c 화면' },
    { id: 's_rpgshop_close', tab: 'common', kind: 'screen', group: 'screen', keys: ['E'], keyLabel: 'E',
      title: '닫기 (모험 상점)', cond: '', src: 'RpgShop_Client_v1.js',
      desc: '모험 상점에서 E 로 닫기',
      kw: 'shop 상점 닫기 e 모험상점 화면' },
    { id: 's_map_reset', tab: 'common', kind: 'screen', group: 'screen', keys: ['N0'], keyLabel: '0',
      title: '지도 초기화', cond: '', src: 'RRPG_Map_Client_v1.js',
      desc: '대륙 지도에서 0 또는 R — 시점 초기화',
      kw: 'map 지도 초기화 리셋 대륙 0 화면' },
    { id: 's_back', tab: 'common', kind: 'screen', group: 'screen', keys: ['BACKSPACE'], keyLabel: 'Backspace',
      title: '뒤로 (안내 화면)', cond: '', src: 'Menu_Client_v1.js',
      desc: '메뉴 › 서버 안내 · 조작 안내에서 메뉴로 돌아가기',
      kw: 'back 뒤로 돌아가기 backspace 메뉴 화면' },
    { id: 's_hidegui', tab: 'common', kind: 'screen', group: 'screen', keys: ['TAB', 'F1'], keyLabel: 'Tab·F1',
      title: 'HUD 숨기기 (ESC 메뉴)', cond: '', src: 'Pause_Client_v1.js',
      desc: 'ESC 런처에서 Tab 또는 F1 — 화면 UI 잠깐 숨기기',
      kw: 'hud 숨기기 hide gui f1 tab 스크린샷 화면' }
  ]

  // ── 키 id → 표시 이름 (충돌 그룹 키캡) ───────────────────────
  var KEY_NAMES = {
    LALT: 'L-Alt', LMB: '좌클릭', RMB: '우클릭', SPACE: 'Space', K: 'K', GRAVE: GRAVE_CH,
    LSHIFT: 'L-Shift', TAB: 'Tab', ESC: 'ESC', SLASH: '/', ENTER: 'Enter', LCTRL: 'L-Ctrl',
    V: 'V', Q: 'Q', F: 'F', MMB: '휠클릭', T: 'T', P: 'P', N: 'N', J: 'J', H: 'H', Z: 'Z',
    M: 'M', COMMA: ',', U: 'U', Y: 'Y', B: 'B', X: 'X', R: 'R', A: 'A',
    'SHIFT+Z': 'Shift+Z', 'CTRL+O': 'Ctrl+O', F2: 'F2', F5: 'F5', F7: 'F7', F11: 'F11', F12: 'F12',
    W: 'W', S: 'S', D: 'D', '1': '1', '2': '2', '3': '3', '4': '4', '5': '5', '6': '6', '7': '7', '8': '8', '9': '9',
    LEFT: '←', RIGHT: '→', PLUS: '+', MINUS: '−', N0: '0', N1: '1', N2: '2', N3: '3', BACKSPACE: 'Backspace'
  }
  var TAB_LABEL = { adventure: '모험', life: '생활', common: '공통' }
  var TAB_ORDER = { adventure: 0, life: 1, common: 2 }

  function scopeLabelOf(e) {
    if (e.kind === 'screen') return '화면'
    return TAB_LABEL[e.tab] || '공통'
  }
  function scopeColorOf(e) {
    if (e.kind === 'screen') return LAVENDER
    if (e.tab === 'adventure') return GOLD
    if (e.tab === 'life') return EMERALD_HI
    return SKY_HI
  }

  // ══════════════════════════════════════════════════════════════
  // 5. 충돌 엔진 — 같은 차원(세계) 안에서만 겹침을 본다
  // ══════════════════════════════════════════════════════════════
  function computeConflicts() {
    var out = { adventure: [], life: [] }
    var ctxList = ['adventure', 'life']
    var c, i, j, e, key, bucket, g
    for (c = 0; c < ctxList.length; c++) {
      var ctx = ctxList[c]
      var map = {}
      var order = []
      for (i = 0; i < ENTRIES.length; i++) {
        e = ENTRIES[i]
        if (e.kind !== 'global') continue
        if (!(e.tab === 'common' || e.tab === ctx)) continue
        for (j = 0; j < e.keys.length; j++) {
          key = String(e.keys[j])
          if (!map[key]) { map[key] = []; order.push(key) }
          map[key].push(e)
        }
      }
      for (i = 0; i < order.length; i++) {
        key = order[i]
        bucket = map[key]
        if (!bucket || bucket.length < 2) continue
        var ids = []
        var sigParts = []
        var warn = false
        for (j = 0; j < bucket.length; j++) {
          ids.push(bucket[j].id)
          sigParts.push(bucket[j].id)
          if (bucket[j].gui) warn = true
        }
        sigParts.sort()
        g = {
          ctx: ctx, keyId: key, keyLabel: (KEY_NAMES[key] !== undefined ? KEY_NAMES[key] : key),
          severity: warn ? 'warn' : 'danger',
          memberIds: ids, members: bucket.slice(), sig: sigParts.join('+')
        }
        out[ctx].push(g)
      }
    }
    return out
  }

  function dedupeGroups(list) {
    var out = []
    var i, j, g, found, k, m, eid
    // 같은 구성원 쌍이 여러 키에서 겹치면(예: 낚시와 공격·사용이 좌·우클릭 둘 다) 한 건으로 묶는다
    for (i = 0; i < list.length; i++) {
      g = list[i]
      found = null
      for (j = 0; j < out.length; j++) {
        if (out[j].sig === g.sig) { found = out[j]; break }
      }
      if (found) {
        if (found.ctxs.indexOf(g.ctx) < 0) found.ctxs.push(g.ctx)
        if (found.keyIds.indexOf(g.keyId) < 0) {
          found.keyIds.push(g.keyId)
          found.keyLabels.push(g.keyLabel)
        }
        if (g.severity === 'danger') found.severity = 'danger'
      } else {
        out.push({
          keyId: g.keyId, keyLabel: g.keyLabel, keyIds: [g.keyId], keyLabels: [g.keyLabel],
          severity: g.severity, memberIds: g.memberIds.slice(), members: g.members, sig: g.sig, ctxs: [g.ctx]
        })
      }
    }
    // 위험 먼저, 그 다음 엔트리 순서
    for (i = 0; i < out.length; i++) {
      k = 9999
      for (j = 0; j < out[i].memberIds.length; j++) {
        eid = out[i].memberIds[j]
        for (m = 0; m < ENTRIES.length; m++) if (ENTRIES[m].id === eid) { k = Math.min(k, m); break }
      }
      out[i].ord = k
    }
    out.sort(function (a, b) {
      if (a.severity !== b.severity) return a.severity === 'danger' ? -1 : 1
      return a.ord - b.ord
    })
    for (i = 0; i < out.length; i++) {
      var lbls = []
      for (j = 0; j < out[i].ctxs.length; j++) lbls.push(TAB_LABEL[out[i].ctxs[j]] || out[i].ctxs[j])
      out[i].ctxLabel = lbls.join('·')
      out[i].keyLabel = out[i].keyLabels.join(' · ')
    }
    return out
  }

  // ══════════════════════════════════════════════════════════════
  // 6. 상태 · 차원 · 검색
  // ══════════════════════════════════════════════════════════════
  var state = {
    open: false, tab: 'life', autoTab: 'life', query: '', conflictOnly: false, scroll: 0,
    searchOpen: false, dimId: '', advNow: false, openedAt: 0
  }
  var currentScreen = null
  var screenRef = null
  var searchBox = null
  var frameNow = 0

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
    var out = ''
    try { out = dimReadOf(mc ? mc.level : null) } catch (eA) { out = '' }
    if (out) return out
    try {
      var pl = mc ? mc.player : null
      if (pl) {
        var lv1 = null
        try { lv1 = (typeof pl.level === 'function') ? pl.level() : pl.level } catch (eP) { lv1 = null }
        out = dimReadOf(lv1)
        if (out) return out
      }
    } catch (eB) {}
    return ''
  }
  function isAdventureDimId(dim) {
    var d = dimNorm(dim)
    try {
      if (MC && typeof MC.isAdventureDim === 'function') return !!MC.isAdventureDim(d)
    } catch (e0) {}
    return d === 'kubejs:rrpg' || d === 'kubejs:rrpg_boss'
  }
  function refreshDim() {
    state.dimId = dimIdNow()
    state.advNow = isAdventureDimId(state.dimId)
  }

  function normQ(q) {
    var s = String(q === undefined || q === null ? '' : q)
    try { s = s.toLowerCase() } catch (e) {}
    s = s.replace(/^\s+|\s+$/g, '')
    return s
  }
  function entryHay(e) {
    var g = GROUPS[e.group] || {}
    var parts = [e.keyLabel || '', e.title || '', e.desc || '', e.cond || '', e.kw || '', g.label || '', scopeLabelOf(e), e.src || '']
    var i
    for (i = 0; i < e.keys.length; i++) parts.push(String(e.keys[i]) + ' ' + (KEY_NAMES[e.keys[i]] || ''))
    return parts.join(' ').toLowerCase()
  }
  var hayCache = null
  function hayOf(e) {
    if (!hayCache) hayCache = {}
    var h = hayCache[e.id]
    if (h === undefined) { h = entryHay(e); hayCache[e.id] = h }
    return h
  }
  function matchesEntry(e, qn) {
    if (!qn) return true
    var hay = hayOf(e)
    var toks = qn.split(/\s+/)
    var i
    for (i = 0; i < toks.length; i++) {
      if (!toks[i]) continue
      if (hay.indexOf(toks[i]) < 0) return false
    }
    return true
  }

  function scopeCount(tab) {
    var n = 0
    var i
    for (i = 0; i < ENTRIES.length; i++) if (ENTRIES[i].tab === tab) n++
    return n
  }
  function matchCount(tab, qn, conflictOnly) {
    if (!qn) return scopeCount(tab)
    var n = 0
    var i
    for (i = 0; i < ENTRIES.length; i++) {
      if (ENTRIES[i].tab !== tab) continue
      if (!matchesEntry(ENTRIES[i], qn)) continue
      n++
    }
    return n
  }

  function viewContexts() {
    if (state.tab === 'adventure') return ['adventure']
    if (state.tab === 'life') return ['life']
    return ['adventure', 'life']
  }
  // 지금 탭의 세계에서 겹치는 키 그룹 (공통 탭이면 두 세계를 합쳐 같은 쌍은 하나로)
  function viewConflicts() {
    var c = computeConflicts()
    var ctxs = viewContexts()
    var raw = []
    var i
    for (i = 0; i < ctxs.length; i++) {
      var arr = c[ctxs[i]] || []
      for (var j = 0; j < arr.length; j++) raw.push(arr[j])
    }
    return dedupeGroups(raw)
  }
  // 엔트리 id → { severity, ctxs[] } (지금 탭의 세계 기준)
  function conflictMapOf(groups) {
    var map = {}
    var i, j, g, id, cur
    for (i = 0; i < groups.length; i++) {
      g = groups[i]
      for (j = 0; j < g.memberIds.length; j++) {
        id = g.memberIds[j]
        cur = map[id]
        if (!cur) { map[id] = { severity: g.severity, ctxs: g.ctxs.slice(), groups: [g] } }
        else {
          if (g.severity === 'danger') cur.severity = 'danger'
          for (var k = 0; k < g.ctxs.length; k++) if (cur.ctxs.indexOf(g.ctxs[k]) < 0) cur.ctxs.push(g.ctxs[k])
          cur.groups.push(g)
        }
      }
    }
    return map
  }

  // 목록에 그릴 항목
  //   · 보통: 현재 탭 안에서 검색어로 거른다
  //   · 충돌 칩 ON: 지금 탭의 세계에서 겹치는 키 그룹의 모든 항목(다른 탭 포함) + 검색어
  function listEntries(groups, qn, conflictOnly) {
    var out = []
    var i, e, idMap, g
    if (conflictOnly) {
      idMap = {}
      for (i = 0; i < groups.length; i++) {
        g = groups[i]
        for (var j = 0; j < g.memberIds.length; j++) idMap[g.memberIds[j]] = true
      }
      for (i = 0; i < ENTRIES.length; i++) {
        e = ENTRIES[i]
        if (!idMap[e.id]) continue
        if (qn && !matchesEntry(e, qn)) continue
        out.push(e)
      }
      return out
    }
    for (i = 0; i < ENTRIES.length; i++) {
      e = ENTRIES[i]
      if (e.tab !== state.tab) continue
      if (qn && !matchesEntry(e, qn)) continue
      out.push(e)
    }
    return out
  }

  // ══════════════════════════════════════════════════════════════
  // 7. 화면 배치 — 1600×900 논리 좌표 · k 배율 · 가운데 정렬
  // ══════════════════════════════════════════════════════════════
  var GW = 1600
  var GH = 900
  var WIN_X = 56
  var WIN_Y = 44
  var WIN_W = 1488
  var WIN_H = 812
  var BRAND_X = 76
  var BRAND_Y = 62
  var BRAND_H = 36
  var CLOSE_CX = 1502
  var CLOSE_CY = 80
  var CLOSE_R = 19
  var HEAD_ICON_CX = 94
  var HEAD_ICON_CY = 132
  var HEAD_TITLE_X = 118
  var HEAD_TITLE_CY = 128
  var HEAD_SUB_X = 118
  var HEAD_SUB_CY = 154
  var DIM_RIGHT = 1520
  var DIM_CY = 132
  var DIM_H = 28
  var TAB_Y = 178
  var TAB_H = 42
  var TAB_W = 172
  var TAB_GAP = 10
  var TAB_X0 = 532
  var SEARCH_X = 80
  var SEARCH_Y = 236
  var SEARCH_W = 620
  var SEARCH_H = 40
  var CHIP_Y = 242
  var CHIP_H = 28
  var CHIP_ALL_X = 714
  var CHIP_ALL_W = 96
  var CHIP_CONFLICT_X = 818
  var CHIP_CONFLICT_W = 122
  var LIST_X = 80
  var LIST_Y = 292
  var LIST_W = 944
  var LIST_BOTTOM = 818
  var COL_GAP = 10
  var COL_W = 467
  var ROW_H = 60
  var ROW_GAP = 6
  var VIS_ROWS = 8
  var SCROLL_X = 1028
  var SCROLL_W = 4
  var PANEL_X = 1040
  var PANEL_Y = 292
  var PANEL_W = 480
  var PANEL_H = 526
  var FOOT_CY = 838
  var RIGHT_COL_W = 62   // 카드 오른쪽(범위 태그 + 충돌 배지) 예약 폭

  var LAY = { k: 1, ox: 0, oy: 0, w: GW, h: GH }
  function layout(sw, sh) {
    var w = Number(sw) || GW
    var h = Number(sh) || GH
    var k = Math.min(w / GW, h / GH)
    if (!(k > 0.01)) k = 0.01
    LAY.k = k
    LAY.w = GW * k
    LAY.h = GH * k
    LAY.ox = Math.round((w - GW * k) / 2)
    LAY.oy = Math.round((h - GH * k) / 2)
    return LAY
  }

  // 클릭 풀 (매 프레임 다시 채운다)
  var clickPool = []
  var clickCount = 0
  function addClick(x, y, w, h, kind, id) {
    if (clickCount >= clickPool.length) clickPool.push({ x: 0, y: 0, w: 0, h: 0, kind: '', id: '' })
    var c = clickPool[clickCount]
    c.x = x; c.y = y; c.w = w; c.h = h; c.kind = kind; c.id = id === undefined ? '' : String(id)
    clickCount++
  }

  // ══════════════════════════════════════════════════════════════
  // 8. 동작 — 탭 · 검색 · 칩 · 열기/닫기
  // ══════════════════════════════════════════════════════════════
  function setTab(id) {
    var t = String(id || '')
    if (t !== 'adventure' && t !== 'life' && t !== 'common') return false
    if (state.tab === t) return false
    state.tab = t
    state.scroll = 0
    sound('UI_BUTTON_CLICK', 1.0)
    return true
  }
  function setTabByIndex(idx) {
    var n = Math.floor(Number(idx) || 0)
    if (n < 0 || n >= TAB_DEFS.length) return false
    return setTab(TAB_DEFS[n].id)
  }
  function cycleTab(dir) {
    var cur = 0
    var i
    for (i = 0; i < TAB_DEFS.length; i++) if (TAB_DEFS[i].id === state.tab) cur = i
    var nx = (cur + (dir >= 0 ? 1 : -1) + TAB_DEFS.length) % TAB_DEFS.length
    return setTab(TAB_DEFS[nx].id)
  }
  function focusSearchBox() {
    if (!searchBox || !screenRef) return
    try { screenRef.setFocused(searchBox) } catch (e1) {}
    try { searchBox.setFocused(true) } catch (e2) {}
  }
  function blurSearchBox() {
    if (searchBox) { try { searchBox.setFocused(false) } catch (e1) {} }
    if (screenRef) { try { screenRef.setFocused(null) } catch (e2) {} }
  }
  function setQuery(q) {
    state.query = String(q === undefined || q === null ? '' : q)
    if (searchBox) { try { searchBox.setValue(state.query) } catch (e0) {} }
    state.scroll = 0
  }
  function openSearchFocus() {
    state.searchOpen = true
    focusSearchBox()
  }
  function clearSearch() {
    state.searchOpen = false
    setQuery('')
    blurSearchBox()
    sound('UI_BUTTON_CLICK', 0.9)
  }
  function toggleConflictOnly() {
    var vc = viewConflicts()
    if (!state.conflictOnly && vc.length === 0) return false
    state.conflictOnly = !state.conflictOnly
    state.scroll = 0
    sound('UI_BUTTON_CLICK', 1.1)
    return true
  }
  function scrollBy(delta) {
    var groups = viewConflicts()
    var n = listEntries(groups, normQ(state.query), state.conflictOnly).length
    var totalRows = Math.ceil(n / 2)
    var maxScroll = Math.max(0, totalRows - VIS_ROWS)
    var v = clamp(state.scroll + Math.floor(Number(delta) || 0), 0, maxScroll)
    if (v !== state.scroll) { state.scroll = v; return true }
    return false
  }
  function closeScreen() {
    sound('UI_BUTTON_CLICK', 0.9)
    try { mc.setScreen(null) } catch (e) {}
    currentScreen = null
    state.open = false
    state.searchOpen = false
    blurSearchBox()
  }
  function openScreen() {
    refreshDim()
    state.autoTab = state.advNow ? 'adventure' : 'life'
    state.tab = state.autoTab
    state.query = ''
    state.conflictOnly = false
    state.scroll = 0
    state.searchOpen = false
    state.openedAt = Date.now()
    if (searchBox) { try { searchBox.setValue('') } catch (e0) {} }
    var scr = makeScreen()
    currentScreen = scr
    try {
      mc.setScreen(scr)
      state.open = true
      sound('UI_BUTTON_CLICK', 1.2)
    } catch (e) {
      console.error(logTag + '화면 열기 실패: ' + e)
      currentScreen = null
      state.open = false
    }
  }

  // ══════════════════════════════════════════════════════════════
  // 9. 그리기 — 조각들
  // ══════════════════════════════════════════════════════════════
  function drawBackdrop(g) {
    if (txFull(g, 'backdrop', 0, 0, GW, GH, 1, 1, 1, 1)) return
    fillRect(g, 0, 0, GW, GH, DIM_BG)
  }
  function drawWindow(g) {
    box(g, 'win9', WIN_X, WIN_Y, WIN_W, WIN_H, argb(224, 14, 18, 25), argb(51, 255, 255, 255))
  }
  function drawBrandPill(g, font) {
    var word = '단축키'
    var wBrand = twOf(font, 'RAKS CREATE', 14)
    var wWord = twOf(font, word, 14)
    var w = 16 + 9 + 9 + wBrand + 14 + 1 + 14 + wWord + 16
    box(g, 'brand', BRAND_X, BRAND_Y, w, BRAND_H, argb(190, 14, 16, 20), argb(77, 255, 255, 255))
    var cx = BRAND_X + 16
    var cy = BRAND_Y + 18
    txGlow(g, cx, cy, 18, 18, 52, 211, 153, 0.55)
    txNine(g, 'fillTint', cx - 3.5, cy - 3.5, 7, 7, 110 / 255, 231 / 255, 183 / 255, 1.0)
    var tx0 = BRAND_X + 16 + 9 + 9
    textL(g, font, 'RAKS CREATE', tx0, BRAND_Y + 17.5, 14, WHITE, false)
    var dx = tx0 + wBrand + 14
    fillRect(g, Math.round(dx), BRAND_Y + 10, 1, 16, T(255, 255, 255, 0.28))
    textL(g, font, word, dx + 14, BRAND_Y + 17.5, 14, T(245, 247, 250, 0.80), false)
  }
  function drawCloseBtn(g, font, mx, my) {
    var bx = CLOSE_CX - CLOSE_R
    var by = CLOSE_CY - CLOSE_R
    var hov = hit(mx, my, bx, by, CLOSE_R * 2, CLOSE_R * 2)
    if (hov) txGlow(g, CLOSE_CX, CLOSE_CY, 56, 56, 255, 255, 255, 0.16)
    box(g, 'closeC', bx, by, CLOSE_R * 2, CLOSE_R * 2, argb(184, 14, 16, 20), argb(87, 255, 255, 255))
    txIcon(g, 'x', CLOSE_CX, CLOSE_CY, 15, T(255, 255, 255, 0.92), 1.0)
    addClick(bx, by, CLOSE_R * 2, CLOSE_R * 2, 'close', '')
  }
  function drawHeader(g, font) {
    txIcon(g, 'keyboard', HEAD_ICON_CX, HEAD_ICON_CY, 28, EMERALD_HI, 1.0)
    textL(g, font, '단축키 치트시트', HEAD_TITLE_X, HEAD_TITLE_CY, 30, T(245, 247, 250, 0.98), false)
    textL(g, font, 'IN-GAME HOTKEY CHEATSHEET · 모험 · 생활 · 공통', HEAD_SUB_X, HEAD_SUB_CY, 11.5, T(176, 184, 197, 0.9), false)
  }
  function drawDimChip(g, font) {
    var tabTxt = TAB_LABEL[state.tab] || '공통'
    var autoTxt = TAB_LABEL[state.autoTab] || '생활'
    var txt = '지금 ' + (state.advNow ? '모험 월드' : '생활 월드')
    if (state.tab === state.autoTab && state.autoTab !== 'common') txt += ' · ' + autoTxt + ' 탭 자동 선택'
    var em = 11
    var tw = twOf(font, txt, em)
    var w = 14 + 14 + 6 + tw + 14
    var x = DIM_RIGHT - w
    var y = DIM_CY - DIM_H / 2
    box(g, 'tagSoft', x, y, w, DIM_H, argb(200, 16, 19, 25), argb(44, 255, 255, 255))
    txIcon(g, state.advNow ? 'sword' : 'plant', x + 14 + 7, DIM_CY, 14, state.advNow ? GOLD_HI : EMERALD_HI, 1.0)
    textL(g, font, txt, x + 14 + 14 + 6, DIM_CY - 0.3, em, MUTED, false)
  }
  function drawTabs(g, font, mx, my, qn, vcLen) {
    var i
    for (i = 0; i < TAB_DEFS.length; i++) {
      var t = TAB_DEFS[i]
      var on = state.tab === t.id
      var x = TAB_X0 + i * (TAB_W + TAB_GAP)
      var y = TAB_Y
      var hov = !on && hit(mx, my, x, y, TAB_W, TAB_H)
      if (on) {
        txGlow(g, x + TAB_W / 2, y + TAB_H / 2, 190, 84, 52, 211, 153, 0.26)
        box(g, 'tabOn', x, y, TAB_W, TAB_H, argb(255, 52, 211, 153), argb(140, 200, 255, 232))
      } else {
        box(g, hov ? 'tabHov' : 'tabOff', x, y, TAB_W, TAB_H, argb(13, 255, 255, 255), argb(41, 255, 255, 255))
      }
      var cnt = qn ? matchCount(t.id, qn, false) : scopeCount(t.id)
      var cntTxt = String(cnt)
      var label = t.label
      var wL = twOf(font, label, 15)
      var wC = twOf(font, cntTxt, 10.5)
      var kcW = Math.max(22, wC + 14)
      var total = 16 + 6 + wL + 8 + kcW
      var sx = x + (TAB_W - total) / 2
      var cy = y + TAB_H / 2
      var icoCol = on ? DARK_TXT : (hov ? WHITE : T(245, 247, 250, 0.84))
      txIcon(g, t.icon, sx + 8, cy, 17, icoCol, 1.0)
      textL(g, font, label, sx + 16 + 6, cy - 0.3, 15, on ? DARK_TXT : (hov ? WHITE : T(245, 247, 250, 0.94)), false)
      var kx = sx + 16 + 6 + wL + 8
      if (on) {
        box(g, 'chipOff', kx, cy - 9.5, kcW, 19, argb(40, 7, 34, 26), null)
        textC(g, font, cntTxt, kx + kcW / 2, cy - 0.4, 10.5, DARK_TXT, false)
      } else {
        box(g, 'tagSoft', kx, cy - 9.5, kcW, 19, argb(12, 255, 255, 255), null)
        textC(g, font, cntTxt, kx + kcW / 2, cy - 0.4, 10.5, qn ? GOLD_HI : MUTED, false)
      }
      addClick(x, y, TAB_W, TAB_H, 'tab', t.id)
    }
  }
  function drawSearch(g, font, mx, my, qn) {
    var x = SEARCH_X
    var y = SEARCH_Y
    var w = SEARCH_W
    var h = SEARCH_H
    var focused = !!state.searchOpen
    var hov = hit(mx, my, x, y, w, h)
    if (focused) txGlow(g, x + w / 2, y + h / 2, w + 60, h + 46, 52, 211, 153, 0.16)
    box(g, 'field', x, y, w, h, argb(214, 8, 10, 13), argb(40, 255, 255, 255))
    if (focused) {
      // 포커스 테두리 — 에메랄드 1px
      txNine(g, 'ringSel', x, y, w, h, 110 / 255, 231 / 255, 183 / 255, 0.75)
    }
    var cy = y + h / 2
    txIcon(g, 'search', x + 22, cy, 16, focused ? EMERALD_HI : (hov ? WHITE : MUTED), 1.0)
    var tx0 = x + 42
    var clearW = 30
    var textMaxW = w - 42 - clearW - 8
    if (qn === '') {
      textFitL(g, font, '키 이름 · 기능 · 설명 검색  (예: 포션 · Alt · 지도)', tx0, cy - 0.4, 12, textMaxW, FAINT, false, 0.82)
    } else {
      var tw = strW(font, state.query) * TS(13)
      textFitL(g, font, state.query, tx0, cy - 0.4, 13, textMaxW, WHITE, false, 0.82)
      if (focused) {
        var blink = ((frameNow % 900) < 520)
        if (blink) {
          var cx0 = tx0 + Math.min(tw, textMaxW) + 2
          fillRect(g, cx0, cy - 8, 1.5, 16, EMERALD_HI)
        }
      }
    }
    if (state.query !== '') {
      var bx = x + w - 26
      var bh = hit(mx, my, bx - 11, cy - 11, 22, 22)
      if (bh) txGlow(g, bx, cy, 30, 30, 255, 255, 255, 0.14)
      box(g, bh ? 'chipHov' : 'chipOff', bx - 10, cy - 10, 20, 20, argb(20, 255, 255, 255), argb(50, 255, 255, 255))
      txIcon(g, 'x', bx, cy, 10, bh ? WHITE : MUTED, 1.0)
      addClick(bx - 12, cy - 12, 24, 24, 'clear', '')
    }
    addClick(x, y, w - (state.query !== '' ? 34 : 0), h, 'search', '')
  }
  function drawChips(g, font, mx, my, qn, listCount, vcLen) {
    var i
    var chips = [
      { id: 'chipAll', x: CHIP_ALL_X, w: CHIP_ALL_W, active: !state.conflictOnly, enabled: true,
        icon: 'list', label: '전체', count: state.conflictOnly ? (qn ? scopeCount(state.tab) : scopeCount(state.tab)) : listCount },
      { id: 'chipConflict', x: CHIP_CONFLICT_X, w: CHIP_CONFLICT_W, active: state.conflictOnly, enabled: vcLen > 0,
        icon: 'warning', label: vcLen > 0 ? '충돌' : '충돌 없음', count: vcLen, danger: true }
    ]
    for (i = 0; i < chips.length; i++) {
      var c = chips[i]
      var y = CHIP_Y
      var h = CHIP_H
      var hov = c.enabled && hit(mx, my, c.x, y, c.w, h)
      var key = 'chipOff'
      if (c.active) key = c.danger ? 'chipDanger' : 'chipOn'
      else if (!c.enabled) key = 'chipOff'
      else key = hov ? 'chipHov' : (c.danger ? 'chipWarn' : 'chipOff')
      box(g, key, c.x, y, c.w, h, argb(16, 255, 255, 255), argb(40, 255, 255, 255))
      var cy = y + h / 2
      var txt = c.label
      if (c.enabled || c.danger) {
        txt = c.danger ? (c.label + ' ' + c.count + '건') : (c.label + ' ' + c.count)
      }
      var col
      if (c.active) col = c.danger ? RED_HI : ((!c.danger) ? DARK_TXT : RED_HI)
      else if (!c.enabled) col = FAINT
      else col = c.danger ? GOLD_HI : (hov ? WHITE : MUTED)
      if (c.danger && c.enabled && !c.active) col = GOLD_HI
      var icoCol = col
      var wI = 14
      var wT = twOf(font, txt, 12)
      var total = 14 + 12 + 6 + wT + 14
      var sx = c.x + (c.w - total) / 2
      txIcon(g, c.icon, sx + 7, cy, wI, icoCol, 1.0)
      textL(g, font, txt, sx + 14 + 12 + 6, cy - 0.4, 12, col, false)
      if (c.enabled) addClick(c.x, y, c.w, h, c.id, '')
    }
  }

  // 키캡 하나 — 폭 반환. tint: 0 보통 · 1 위험(레드) · 2 주의(호박)
  function drawKeyCap(g, font, label, x, cy, h, tint, maxW) {
    var s = String(label === undefined || label === null ? '' : label)
    var em = h <= 24 ? 10.5 : (h <= 28 ? 11.5 : 13)
    var cap = maxW === undefined ? 128 : maxW
    var tw = twOf(font, s, em)
    var guard = 0
    while (em > 8.6 && tw > cap - 18 && guard < 12) { em -= 0.4; tw = twOf(font, s, em); guard++ }
    var w = Math.max(h + 14, Math.round(tw + 20))
    if (w > cap) w = cap
    var tr = 1
    var tg = 1
    var tb = 1
    if (tint === 1) { tr = 1.0; tg = 0.60; tb = 0.58 }
    else if (tint === 2) { tr = 1.0; tg = 0.84; tb = 0.56 }
    var ok = txNine(g, 'keycap', x, cy - h / 2, w, h, tr, tg, tb, 1)
    if (!ok) boxFallback(g, x, cy - h / 2, w, h, argb(240, 30, 34, 43), tint === 1 ? argb(150, 255, 122, 112) : (tint === 2 ? argb(140, 240, 200, 120) : argb(96, 255, 255, 255)))
    var col = tint === 1 ? RED_HI : (tint === 2 ? GOLD_HI : WHITE)
    if (tw > w - 8) textFitC(g, font, s, x + w / 2, cy - 0.4, em, w - 8, col, false, 0.8)
    else textC(g, font, s, x + w / 2, cy - 0.4, em, col, false)
    return w
  }

  function drawTag(g, font, text, cx, cy, col, w) {
    var tw = twOf(font, text, 9.5)
    var ww = w || Math.max(30, Math.round(tw + 14))
    box(g, 'tagSoft', cx - ww / 2, cy - 8, ww, 16, argb(18, 18, 21, 28), argb(40, 255, 255, 255))
    textC(g, font, text, cx, cy - 0.4, 9.5, col, false)
    return ww
  }
  function drawBadge(g, font, text, icon, right, cy, sev) {
    var w = 56
    var h = 22
    var x = right - w
    var y = cy - h / 2
    var key = sev === 'danger' ? 'badgeDanger' : 'badgeWarn'
    var col = sev === 'danger' ? RED_HI : GOLD_HI
    var icoCol = sev === 'danger' ? RED : GOLD
    box(g, key, x, y, w, h, argb(220, 40, 20, 18), argb(150, 255, 255, 255))
    var tw = twOf(font, text, 10.5)
    var total = 11 + 4 + tw
    var sx = x + (w - total) / 2
    txIcon(g, icon, sx + 5.5, cy, 11, icoCol, 1.0)
    textL(g, font, text, sx + 11 + 4, cy - 0.4, 10.5, col, false)
    return w
  }

  // 카드 하나 — 목록 2열 그리드
  function drawCard(g, font, e, x, y, mx, my, cmap, groups) {
    var w = COL_W
    var h = ROW_H
    var hov = hit(mx, my, x, y, w, h)
    var cm = cmap[e.id]
    var sev = cm ? cm.severity : ''
    var key = hov ? 'cardHov' : 'card'
    if (sev === 'danger') key = 'cardDanger'
    else if (sev === 'warn') key = 'cardWarn'
    box(g, key, x, y, w, h, argb(190, 17, 19, 24), argb(30, 255, 255, 255))
    var cy = y + h / 2
    // 키캡
    var tint = sev === 'danger' ? 1 : (sev === 'warn' ? 2 : 0)
    var kw = drawKeyCap(g, font, e.keyLabel, x + 10, cy, 30, tint, 122)
    var tx0 = x + 10 + kw + 12
    var txMax = x + w - 10 - RIGHT_COL_W - tx0
    // 제목
    var titleCol = sev === 'danger' ? T(255, 224, 220, 1) : (sev === 'warn' ? T(255, 240, 208, 1) : WHITE)
    textFitL(g, font, e.title, tx0, y + 19, 14.5, txMax, titleCol, false, 0.8)
    // 설명 2줄
    var descTxt = e.desc
    if (e.cond) descTxt = descTxt + ' · 조건: ' + e.cond
    var lines = clamp2(font, descTxt, 10, txMax)
    var li
    for (li = 0; li < lines.length && li < 2; li++) {
      textFitL(g, font, lines[li], tx0, y + 35 + li * 12.5, 10, txMax, MUTED, false, 0.84)
    }
    // 오른쪽 열: 범위 태그 + 충돌 배지
    var right = x + w - 10
    drawTag(g, font, scopeLabelOf(e), right - 21, y + 16, scopeColorOf(e), 42)
    if (sev === 'danger' || sev === 'warn') {
      drawBadge(g, font, sev === 'danger' ? '충돌' : '주의', 'warning', right, y + 41, sev)
    }
  }

  function drawList(g, font, mx, my, list, cmap, groups, qn) {
    if (list.length === 0) {
      drawEmpty(g, font, mx, my, qn)
      return
    }
    var totalRows = Math.ceil(list.length / 2)
    var maxScroll = Math.max(0, totalRows - VIS_ROWS)
    if (state.scroll > maxScroll) state.scroll = maxScroll
    var r, c, i, x, y, e
    for (r = 0; r < VIS_ROWS; r++) {
      var row = state.scroll + r
      for (c = 0; c < 2; c++) {
        i = row * 2 + c
        if (i >= list.length) break
        e = list[i]
        x = LIST_X + c * (COL_W + COL_GAP)
        y = LIST_Y + r * (ROW_H + ROW_GAP)
        drawCard(g, font, e, x, y, mx, my, cmap, groups)
      }
    }
    // 카드가 모자란 탭(모험 · 생활)은 아래에 다른 탭 안내를 남긴다
    if (qn === '' && !state.conflictOnly && totalRows < VIS_ROWS) {
      var hintY = LIST_Y + totalRows * (ROW_H + ROW_GAP) + 22
      var cntTxt = '모험 ' + scopeCount('adventure') + ' · 생활 ' + scopeCount('life') + ' · 공통 ' + scopeCount('common')
      txIcon(g, 'info', LIST_X + 10, hintY, 13, T(255, 255, 255, 0.45), 1.0)
      textFitL(g, font, '다른 탭에도 단축키가 있어요 — 탭 또는 Tab 키로 전환  (' + cntTxt + ')', LIST_X + 24, hintY, 11, LIST_W - 40, MUTED, false, 0.85)
    }
    // 스크롤바
    if (maxScroll > 0) {
      var trackH = LIST_BOTTOM - LIST_Y
      fillRect(g, SCROLL_X + 1, LIST_Y, 2, trackH, T(255, 255, 255, 0.06))
      var thumbH = Math.max(40, Math.round(trackH * VIS_ROWS / totalRows))
      var thumbY = LIST_Y + Math.round((trackH - thumbH) * (state.scroll / maxScroll))
      box(g, 'scroll', SCROLL_X, thumbY, SCROLL_W, thumbH, argb(80, 255, 255, 255), null)
    }
  }

  function drawEmpty(g, font, mx, my, qn) {
    var cx = LIST_X + LIST_W / 2
    var cy = LIST_Y + 190
    var other = []
    var i, t, n
    if (qn) {
      for (i = 0; i < TAB_DEFS.length; i++) {
        t = TAB_DEFS[i]
        if (t.id === state.tab) continue
        n = matchCount(t.id, qn, false)
        if (n > 0) other.push({ id: t.id, label: t.label, icon: t.icon, n: n })
      }
    }
    txGlow(g, cx, cy, 160, 160, 52, 211, 153, 0.10)
    txIcon(g, qn ? 'search' : 'funnel', cx, cy, 32, T(255, 255, 255, 0.36), 1.0)
    if (qn) {
      textC(g, font, '“' + state.query + '” 검색 결과가 없어요', cx, cy + 36, 15, WHITE, false)
      if (other.length > 0) {
        textC(g, font, '다른 탭에 있어요 — 눌러서 바로 보기', cx, cy + 58, 11, MUTED, false)
        var bw = 128
        var gap = 10
        var total = other.length * bw + (other.length - 1) * gap
        var sx = cx - total / 2
        for (i = 0; i < other.length; i++) {
          var o = other[i]
          var bx = sx + i * (bw + gap)
          var by = cy + 76
          var hov = hit(mx, my, bx, by, bw, 30)
          box(g, hov ? 'chipHov' : 'tabOff', bx, by, bw, 30, argb(16, 255, 255, 255), argb(44, 255, 255, 255))
          var icoCol = hov ? WHITE : MUTED
          var twTxt = String(o.n) + '건'
          var labelW = twOf(font, o.label, 12)
          var cntW = twOf(font, twTxt, 11)
          var tot = 14 + 6 + labelW + 8 + cntW
          var st = bx + (bw - tot) / 2
          txIcon(g, o.icon, st + 7, by + 15, 14, icoCol, 1.0)
          textL(g, font, o.label, st + 14 + 6, by + 14.6, 12, hov ? WHITE : MUTED, false)
          textL(g, font, twTxt, st + 14 + 6 + labelW + 8, by + 14.6, 11, GOLD_HI, false)
          addClick(bx, by, bw, 30, 'tab', o.id)
        }
      } else {
        textC(g, font, '키 이름(Alt, K) · 기능(포션) · 설명(회피)으로 검색해 보세요', cx, cy + 60, 11, FAINT, false)
      }
    } else {
      textC(g, font, '표시할 단축키가 없어요', cx, cy + 36, 15, WHITE, false)
      textC(g, font, '충돌 칩을 끄면 이 탭의 전체 단축키가 보입니다', cx, cy + 58, 11, FAINT, false)
    }
  }

  function memberLineText(e) {
    var s = e.title
    if (e.cond) s = s + ' · ' + e.cond
    return s
  }

  function drawConflictPanel(g, font, mx, my, groups) {
    var px = PANEL_X
    var py = PANEL_Y
    var pw = PANEL_W
    var ph = PANEL_H
    box(g, 'panel', px, py, pw, ph, argb(214, 13, 15, 19), argb(46, 255, 255, 255))
    var dangerN = 0
    var warnN = 0
    var i
    for (i = 0; i < groups.length; i++) {
      if (groups[i].severity === 'danger') dangerN++
      else warnN++
    }
    var headIconCol = groups.length > 0 ? (dangerN > 0 ? RED : GOLD) : EMERALD
    txIcon(g, groups.length > 0 ? 'warning' : 'checkCircle', px + 30, py + 30, 18, headIconCol, 1.0)
    textL(g, font, '충돌 점검', px + 46, py + 29.5, 17, WHITE, false)
    // 오른쪽 건수 알약
    var pillTxt = groups.length > 0 ? (groups.length + '건') : '없음'
    var pillW = Math.max(46, twOf(font, pillTxt, 11) + 22)
    var pillX = px + pw - 16 - pillW
    box(g, groups.length > 0 ? (dangerN > 0 ? 'badgeDanger' : 'badgeWarn') : 'tagSoft', pillX, py + 19, pillW, 22, argb(40, 30, 20, 18), argb(90, 255, 255, 255))
    textC(g, font, pillTxt, pillX + pillW / 2, py + 29.5, 11, groups.length > 0 ? (dangerN > 0 ? RED_HI : GOLD_HI) : MUTED, false)

    var ctxTxt
    if (state.tab === 'adventure') ctxTxt = '모험 차원에서 쓰는 키끼리 대조 — 위험 ' + dangerN + ' · 주의 ' + warnN
    else if (state.tab === 'life') ctxTxt = '생활 월드에서 쓰는 키끼리 대조 — 위험 ' + dangerN + ' · 주의 ' + warnN
    else ctxTxt = '모험 + 생활 두 세계 — 위험 ' + dangerN + ' · 주의 ' + warnN
    textFitL(g, font, ctxTxt, px + 18, py + 54, 10.5, pw - 36, MUTED, false, 0.82)
    fillRect(g, px + 16, py + 66, pw - 32, 1, T(255, 255, 255, 0.10))

    if (groups.length === 0) {
      txGlow(g, px + pw / 2, py + 210, 220, 220, 52, 211, 153, 0.10)
      txIcon(g, 'checkCircle', px + pw / 2, py + 190, 40, EMERALD_HI, 1.0)
      textC(g, font, '겹치는 키가 없어요', px + pw / 2, py + 238, 15, WHITE, false)
      var noneTxt = state.tab === 'adventure' ? '이 모험 차원에서 같은 키를 쓰는 단축키가 없습니다'
        : (state.tab === 'life' ? '이 생활 월드에서 같은 키를 쓰는 단축키가 없습니다'
          : '모험 · 생활 어느 세계에서도 겹치는 키가 없습니다')
      textFitC2(g, font, noneTxt, px + pw / 2, py + 262, 11, pw - 48, MUTED)
    } else {
      var gy = py + 76
      var gh = 58
      var ggap = 6
      var maxShow = 7
      for (i = 0; i < groups.length && i < maxShow; i++) {
        drawConflictGroup(g, font, mx, my, groups[i], px + 14, gy + i * (gh + ggap), pw - 28, gh)
      }
      if (groups.length > maxShow) {
        textC(g, font, '+ ' + (groups.length - maxShow) + '건 더', px + pw / 2, gy + maxShow * (gh + ggap) + 8, 10.5, FAINT, false)
      }
    }
    // 아래 안내
    var noteY = py + ph - 42
    fillRect(g, px + 16, noteY - 10, pw - 32, 1, T(255, 255, 255, 0.08))
    txIcon(g, 'info', px + 24, noteY + 4, 12, T(255, 255, 255, 0.55), 1.0)
    textFitL(g, font, '같은 차원에서 쓰는 키끼리만 대조합니다.', px + 36, noteY + 3.5, 10, pw - 60, FAINT, false, 0.82)
    textFitL(g, font, '모험 전용 키와 생활 전용 키는 같은 키여도 충돌이 아닙니다.', px + 20, noteY + 18, 10, pw - 40, FAINT, false, 0.82)
  }
  function textFitC2(g, font, text, cx, cy, em, maxW, col) {
    var tw = twOf(font, text, em)
    if (tw <= maxW) { textC(g, font, text, cx, cy, em, col, false); return }
    var sc = maxW / tw
    textC(g, font, text, cx, cy, em * Math.max(0.78, sc), col, false)
  }
  function drawConflictGroup(g, font, mx, my, grp, x, y, w, h) {
    var hov = hit(mx, my, x, y, w, h)
    var sev = grp.severity
    var key = sev === 'danger' ? 'cardDanger' : 'cardWarn'
    box(g, key, x, y, w, h, argb(200, 28, 18, 17), argb(90, 255, 255, 255))
    if (hov) txNine(g, 'fillTint', x, y, w, h, 1, 1, 1, 0.045)
    var cy = y + h / 2
    var tint = sev === 'danger' ? 1 : 2
    var kw = drawKeyCap(g, font, grp.keyLabel, x + 10, cy, 26, tint, 102)
    var lx = x + 10 + kw + 10
    var rcol = 52
    var lw = w - 20 - kw - 10 - rcol
    var m0 = grp.members[0]
    var m1 = grp.members.length > 1 ? grp.members[1] : null
    var col1 = sev === 'danger' ? T(255, 226, 222, 1) : T(255, 240, 208, 1)
    textFitL(g, font, memberLineText(m0), lx, y + 19, 11.5, lw, col1, false, 0.78)
    if (m1) textFitL(g, font, memberLineText(m1), lx, y + 36, 10.5, lw, MUTED, false, 0.78)
    // 배지 + 문맥 라벨
    drawBadge(g, font, sev === 'danger' ? '위험' : '주의', 'warning', x + w - 8, y + 19, sev)
    textR(g, font, grp.ctxLabel, x + w - 10, y + 42, 9.5, FAINT, false)
    addClick(x, y, w, h, 'group', grp.keyId)
  }

  function drawFooter(g, font) {
    var items = [
      { key: 'ESC', label: '닫기' },
      { key: 'Tab', label: '탭 전환' },
      { key: '1·2·3', label: '탭 선택' },
      { key: '휠', label: '목록 스크롤' }
    ]
    var x = WIN_X + 24
    var i, it, kw
    for (i = 0; i < items.length; i++) {
      it = items[i]
      kw = drawKeyCap(g, font, it.key, x, FOOT_CY, 20, 0, 80)
      x += kw + 6
      textL(g, font, it.label, x, FOOT_CY - 0.4, 10.5, MUTED, false)
      x += twOf(font, it.label, 10.5) + 16
    }
    textR(g, font, 'RAKS CREATE · 단축키 치트시트', WIN_X + WIN_W - 24, FOOT_CY - 0.4, 10.5, FAINT, false)
    textC(g, font, '‘/단축키’ 로 언제든 열기', WIN_X + WIN_W / 2, FOOT_CY - 0.4, 10.5, T(176, 184, 197, 0.72), false)
  }

  // ══════════════════════════════════════════════════════════════
  // 10. 프레임 그리기
  // ══════════════════════════════════════════════════════════════
  function renderAll(g, font, mx, my) {
    frameNow = Date.now()
    clickCount = 0
    refreshDim()
    var qn = normQ(state.query)
    var groups = viewConflicts()
    var cmap = conflictMapOf(groups)
    var list = listEntries(groups, qn, state.conflictOnly)
    var allCount = qn ? matchCount(state.tab, qn, false) : scopeCount(state.tab)

    drawBackdrop(g)
    drawWindow(g)
    drawBrandPill(g, font)
    drawCloseBtn(g, font, mx, my)
    drawHeader(g, font)
    drawDimChip(g, font)
    drawTabs(g, font, mx, my, qn, groups.length)
    drawSearch(g, font, mx, my, qn)
    drawChips(g, font, mx, my, qn, allCount, groups.length)
    drawList(g, font, mx, my, list, cmap, groups, qn)
    drawConflictPanel(g, font, mx, my, groups)
    drawFooter(g, font)
  }

  // ══════════════════════════════════════════════════════════════
  // 11. 화면 클래스
  // ══════════════════════════════════════════════════════════════
  function charCodeOf(ch) {
    try {
      if (typeof ch === 'string') return ch.length > 0 ? ch.charCodeAt(0) : 0
      return Number(ch) || 0
    } catch (e) { return 0 }
  }
  function makeScreen() {
    return new JavaAdapter(McScreen, {
      init() {
        try { this.super$init() } catch (e0) {}
        screenRef = this
        searchBox = null
        try {
          if (McEditBox) {
            // 화면에는 그리지 않고 입력만 받는다 — 클릭이 EditBox 에 먹히지 않게 화면 밖에 둔다
            var b = new McEditBox(this.font, -1000, -1000, 160, 12, Text.of(''))
            try { b.setMaxLength(32) } catch (e1) {}
            try { b.setBordered(false) } catch (e2) {}
            try { b.setVisible(true) } catch (e3) {}
            searchBox = b
            try { b.setValue(state.query) } catch (e4) {}
          }
        } catch (eB) { searchBox = null }
        if (state.searchOpen) focusSearchBox()
      },
      renderBackground(g, mx, my, pt) {
        try { this.super$renderBackground(g, mx, my, pt) } catch (eBg) {}
      },
      render(g, mx, my, pt) {
        try { this.super$renderBackground(g, mx, my, pt) } catch (e0) {}
        var font = this.font
        var sw = 0
        var sh = 0
        try { sw = Number(this.width) } catch (eW) { sw = 0 }
        try { sh = Number(this.height) } catch (eH) { sh = 0 }
        if (!sw || !sh) {
          try { sw = mc.getWindow().getGuiScaledWidth(); sh = mc.getWindow().getGuiScaledHeight() } catch (eW2) {}
        }
        if (!sw || !sh) return
        if (searchBox) { try { state.query = String(searchBox.getValue() || '') } catch (eQ) {} }
        var L = layout(sw, sh)
        var k = L.k
        var vmx = (mx - L.ox) / k
        var vmy = (my - L.oy) / k
        var pushed = false
        try {
          g.pose().pushPose()
          pushed = true
          g.pose().translate(L.ox, L.oy, 0)
          if (k !== 1) g.pose().scale(k, k, 1)
          renderAll(g, font, vmx, vmy)
        } catch (eP) {
          logOnce('render', eP)
        } finally {
          if (pushed) { try { g.pose().popPose() } catch (eP2) {} }
        }
      },
      mouseClicked(mx, my, button) {
        if (this.super$mouseClicked(mx, my, button)) return true
        if (button !== 0) return false
        var L = layout(this.width, this.height)
        var vx = (mx - L.ox) / L.k
        var vy = (my - L.oy) / L.k
        var i, a
        for (i = clickCount - 1; i >= 0; i--) {
          a = clickPool[i]
          if (!hit(vx, vy, a.x, a.y, a.w, a.h)) continue
          if (a.kind === 'close') { closeScreen(); return true }
          if (a.kind === 'tab') { setTab(a.id); return true }
          if (a.kind === 'chipAll') { if (state.conflictOnly) { state.conflictOnly = false; state.scroll = 0; sound('UI_BUTTON_CLICK', 1.0) } return true }
          if (a.kind === 'chipConflict') { toggleConflictOnly(); return true }
          if (a.kind === 'clear') { setQuery(''); focusSearchBox(); sound('UI_BUTTON_CLICK', 0.9); return true }
          if (a.kind === 'search') { openSearchFocus(); return true }
          if (a.kind === 'group') { if (!state.conflictOnly) toggleConflictOnly(); return true }
          return true
        }
        // 빈 곳 클릭 — 검색 포커스 해제
        if (state.searchOpen) { state.searchOpen = false; blurSearchBox() }
        return false
      },
      mouseScrolled(mx, my, sx, sy) {
        var L = layout(this.width, this.height)
        var vx = (mx - L.ox) / L.k
        var vy = (my - L.oy) / L.k
        if (vx < LIST_X || vx > PANEL_X + PANEL_W) return false
        if (vy < LIST_Y - 4 || vy > LIST_BOTTOM + 4) return false
        var d = sy > 0 ? -1 : (sy < 0 ? 1 : 0)
        if (d === 0) return false
        if (scrollBy(d)) return true
        return false
      },
      keyPressed(keyCode, scanCode, modifiers) {
        var code = Number(keyCode) || 0
        if (code === 256) {                       // ESC — 검색 지우기 → 닫기
          if (state.searchOpen || state.query !== '') { clearSearch(); return true }
          closeScreen()
          return true
        }
        if (code === 258) {                       // Tab — 다음 탭
          state.searchOpen = false
          blurSearchBox()
          cycleTab(1)
          return true
        }
        if (state.searchOpen) {                   // 타이핑 중 — EditBox 에 맡긴다
          try { return !!this.super$keyPressed(keyCode, scanCode, modifiers) } catch (eK) { return false }
        }
        if (code >= 49 && code <= 51) { setTabByIndex(code - 49); return true }
        if (code === 264) { scrollBy(1); return true }
        if (code === 265) { scrollBy(-1); return true }
        if (code === 266) { scrollBy(-VIS_ROWS); return true }
        if (code === 267) { scrollBy(VIS_ROWS); return true }
        try { return !!this.super$keyPressed(keyCode, scanCode, modifiers) } catch (eK2) { return false }
      },
      charTyped(ch, modifiers) {
        if (!state.searchOpen) openSearchFocus()
        if (searchBox) {
          try { return !!this.super$charTyped(ch, modifiers) } catch (eC) { return false }
        }
        var c = charCodeOf(ch)
        if (c >= 32 && state.query.length < 32) setQuery(state.query + String.fromCharCode(c))
        return true
      },
      isPauseScreen() {
        return false
      },
      removed() {
        if (currentScreen === this) currentScreen = null
        state.open = false
        state.searchOpen = false
        screenRef = null
      }
    }, Text.of('단축키 치트시트'))
  }

  // ══════════════════════════════════════════════════════════════
  // 12. 패킷 — /단축키 (KeyCheat_Server_v1.js → keycheat:open)
  // ══════════════════════════════════════════════════════════════
  try {
    NetworkEvents.dataReceived('keycheat:open', function (event) {
      try {
        if (currentScreen && mc.screen === currentScreen) {
          // 이미 열려 있으면 차원에 맞는 탭으로 되돌린다
          refreshDim()
          state.autoTab = state.advNow ? 'adventure' : 'life'
          setTab(state.autoTab)
          sound('UI_BUTTON_CLICK', 1.4)
          return
        }
        openScreen()
      } catch (e) { console.error(logTag + 'keycheat:open 처리 실패: ' + e) }
    })
  } catch (eReg) { console.error(logTag + '채널 등록 실패: ' + eReg) }

  // ══════════════════════════════════════════════════════════════
  // 13. 메뉴 다리 — 메뉴 › 조작 안내 의 [치트시트 열기] 버튼이 부른다
  // ══════════════════════════════════════════════════════════════
  var API = {
    version: 1,
    open: openScreen,
    close: closeScreen,
    isOpen: function () { return !!(currentScreen && mc.screen === currentScreen) },
    state: function () { return state },
    entries: function () { return ENTRIES },
    groups: GROUPS,
    tabs: TAB_DEFS,
    keyNames: KEY_NAMES,
    texdef: function () { return TEXDEF },
    iconIdx: ICON_IDX,
    computeConflicts: computeConflicts,
    viewConflicts: viewConflicts,
    conflictMap: function () { return conflictMapOf(viewConflicts()) },
    listEntries: function (q, conflictOnly) {
      var isC = conflictOnly === undefined ? state.conflictOnly : !!conflictOnly
      return listEntries(viewConflicts(), normQ(q === undefined ? state.query : q), isC)
    },
    matchCount: matchCount,
    scopeCount: scopeCount,
    setTab: setTab,
    setTabByIndex: setTabByIndex,
    cycleTab: cycleTab,
    setQuery: setQuery,
    toggleConflictOnly: toggleConflictOnly,
    clearSearch: clearSearch,
    scrollBy: scrollBy,
    openScreen: openScreen,
    refreshDim: refreshDim,
    dimIdNow: dimIdNow,
    isAdventureDimId: isAdventureDimId,
    layoutAt: layout,
    layout: function () { return LAY },
    clicks: function () { return clickPool.slice(0, clickCount) },
    screen: function () { return currentScreen },
    boxes: {
      W: GW, H: GH, WIN_X: WIN_X, WIN_Y: WIN_Y, WIN_W: WIN_W, WIN_H: WIN_H,
      TAB_X0: TAB_X0, TAB_Y: TAB_Y, TAB_W: TAB_W, TAB_H: TAB_H, TAB_GAP: TAB_GAP,
      SEARCH_X: SEARCH_X, SEARCH_Y: SEARCH_Y, SEARCH_W: SEARCH_W, SEARCH_H: SEARCH_H,
      CHIP_Y: CHIP_Y, CHIP_H: CHIP_H, CHIP_ALL_X: CHIP_ALL_X, CHIP_ALL_W: CHIP_ALL_W,
      CHIP_CONFLICT_X: CHIP_CONFLICT_X, CHIP_CONFLICT_W: CHIP_CONFLICT_W,
      LIST_X: LIST_X, LIST_Y: LIST_Y, LIST_W: LIST_W, LIST_BOTTOM: LIST_BOTTOM,
      COL_W: COL_W, COL_GAP: COL_GAP, ROW_H: ROW_H, ROW_GAP: ROW_GAP, VIS_ROWS: VIS_ROWS,
      SCROLL_X: SCROLL_X, SCROLL_W: SCROLL_W,
      PANEL_X: PANEL_X, PANEL_Y: PANEL_Y, PANEL_W: PANEL_W, PANEL_H: PANEL_H,
      FOOT_CY: FOOT_CY, CLOSE_CX: CLOSE_CX, CLOSE_CY: CLOSE_CY, CLOSE_R: CLOSE_R,
      BRAND_X: BRAND_X, BRAND_Y: BRAND_Y, BRAND_H: BRAND_H
    }
  }
  try {
    if (MC && MC.cli) {
      MC.cli.keyCheat = API
      MC.cli.openKeyCheat = function () { openScreen(); return true }
    }
  } catch (eBridge) { console.error(logTag + 'MenuCore.cli 연결 실패: ' + eBridge) }

  console.info(logTag + '클라이언트 준비 완료 — 10번 단축키 치트시트 (1600×900 모노 다크 글래스 · textures/keycheat_glass · 모험/생활/공통 · 검색 · 충돌 경고 · /단축키)')
})()
