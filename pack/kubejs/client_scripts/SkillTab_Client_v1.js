// kubejs/client_scripts/SkillTab_Client_v1.js
// ══════════════════════════════════════════════════════════════════════
//  ⚔️ 스킬 탭 — 확정 시안 SKL-C «RPG 직업 엠블럼 집중형» (2026-12-31 반영)
//
//  · 설계 좌표 = 논리 1600×900 (ESC-A·사운드 믹서·출석부 AT-B 와 같은 캔버스 · 화면에 맞춰 k 배율)
//    창 (70,62) 1460×804 · 왼쪽 엠블럼 패널 96..456 · 오른쪽 496..1504
//    왼쪽: 금장 메달리온(24눈금 링·직업 엠블럼) → 세리프 직업명 → 패시브 → 마나 → SP 박스
//          → [되돌리기] [적용] → [스킬 초기화] → 안내 2줄 → 다음 전직
//    오른쪽: 1차 스킬 탭 → 「Lv.1 회피 선택」(구르기 / 스텝 카드 2장) → 회피 안내 패널
//            → Lv.1~5 성장표(구르기·스텝) → 선택한 스킬 상세 스트립 → 스킬 단축키 5칸 가로 바
//    상단: ● RAKS CREATE | 스킬 브랜드 필 · 닫기 ✕ / 하단: ESC 키캡 힌트
//  · 색: 금장 #F0C878/#FFE4A5 · 에메랄드 #34D399/#6EE7B7 · 하늘(마나) #7DD3FC · 글자 #F5F7FA / #B0B8C5 / #7A8392
//  · 텍스처 assets/kubejs/textures/gui/skill_sklc/ (모두 8-bit RGBA · 완전 검정 0픽셀 · rgb<4 0픽셀)
//      backdrop.png 800×450 · glow.png 128×128 · icons.png 18칸(128px 셀, 흰 글리프 → 셰이더 색 틴트)
//      emblem.png 376×376(188 논리 · 금장 메달리온 링) · 9-slice 유리: win9 · card_gold/hover/soft/lock ·
//      panel_gold/soft · chip_on/off · btn_primary/ghost/dim/reset · circle · circle_sel
//  · 모든 blit 은 rawBlit 하나를 거친다 — RenderSystem.enableBlend() · defaultBlendFunc() ·
//    setShaderColor(1,1,1,1) → (틴트 있으면 setShaderColor) → g.blit → finally 복원. 텍스처가 없으면 fill 폴백.
//  · SKILL_WINDOW_EMPTY = true 유지 — 2026-12-26 형락님 "스킬창 일단 안에 텅비워둬 스킬 하나씩 만들어서 넣어보자"
//      → 2026-12-31 형락님 SKL-C 반영 확정 + "회피만남겨" : 12트리 격자(4티어 16스킬)는 그리지 않고
//        Lv.1 전 직업 공통 회피 선택(구르기 · 스텝 — 상호 배타 택1)만 노출한다.
//  · 기존 기능 100% 유지: Lv.1~5 구르기·스텝 성장표(atLevel) · 상호 배타 잠금 · 마나 30/15 ·
//      [−][+] 미리 찍기 · [되돌리기] [적용](2단계 확인 → skilltab:batch) · [스킬 초기화](2단계 확인 → skilltab:reset) ·
//      카드 [장착] · 슬롯 클릭 장착 피커 · [키 지정]/키 캡처/해제 · raks_skill_keys.json 저장 ·
//      지정 키 발동(skilltab:cast) · 왼쪽 Alt 단독 회피 발동(d2d296c) · EpicFightAnimBridge(서버) ·
//      패킷 채널·필드명 전부 그대로.
//  · 12트리 격자 표시 함수(drawTreeGrid 등)는 제거했다 — 되살리려면 git 이력의 12-26 이전 화면을 참고.
//
// 필요 파일
//   kubejs/startup_scripts/SkillTab_Shared_v1.js (global.SkillTabCore — 슬롯 · 키 이름 · 채널 · 조회 함수)
//   kubejs/startup_scripts/Menu_Shared_v1.js (MenuCore 다리)
//   kubejs/startup_scripts/RpgSkill_Shared_v1.js (12트리 128스킬 · SP · atLevel · common 회피 2종)
//   kubejs/startup_scripts/RpgJob_Shared_v1.js · RpgLevel_Shared_v1.js
//   kubejs/server_scripts/SkillTab_Server_v1.js (지정 키 발동 · SP 일괄 적용 · 상태 동기화 · 초기화)
//
// ── KubeJS Rhino 1.21.1 규칙 ─────────────────────────────────────
//   · blit 은 11인자(확대/축소)만 · drawString 은 6인자 명시 시그니처 + 5인자 폴백
//   · g.fill 은 끝점 두 개 → 폭/높이는 fillRect 헬퍼로만 · 변수는 전부 var (블록 밖 var 금지)
// ══════════════════════════════════════════════════════════════════════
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
  //   2026-12-31 SKL-C 반영 확정 + "회피만남겨" — 이 값은 true 그대로 둔다.
  //   스킬창 본문은 Lv.1 전 직업 공통 회피 선택(구르기 / 스텝)만 그린다.
  //   투자 SP·장착 슬롯·단축키 저장 파일·서버 데이터·직업은 이 값과 무관하게 그대로 동작한다.
  var SKILL_WINDOW_EMPTY = true
  var DIM = 'kubejs:rrpg'

  var McMinecraft = Java.loadClass('net.minecraft.client.Minecraft')
  var mc = McMinecraft.getInstance()
  var McScreen = null
  try { McScreen = Java.loadClass('net.minecraft.client.gui.screens.Screen') } catch (e0) { McScreen = null }
  if (!McScreen) { console.error(logTag + 'Screen 클래스를 읽지 못했습니다.'); return }

  var RenderSysCls = null
  try { RenderSysCls = Java.loadClass('com.mojang.blaze3d.systems.RenderSystem') } catch (eRS0) { RenderSysCls = null }
  var McSoundEvents = null
  try { McSoundEvents = Java.loadClass('net.minecraft.sounds.SoundEvents') } catch (eSnd) { McSoundEvents = null }
  var McSimpleSound = null
  try { McSimpleSound = Java.loadClass('net.minecraft.client.resources.sounds.SimpleSoundInstance') } catch (eSS) { McSimpleSound = null }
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
  // 1. 색 — 확정 시안 SKL-C 팔레트
  // ══════════════════════════════════════════════════════════════
  function argb(a, r, g, b) {
    return (((a & 0xFF) << 24) | ((r & 0xFF) << 16) | ((g & 0xFF) << 8) | (b & 0xFF)) | 0
  }
  function rgbOf(col) {
    var c = col | 0
    return { r: (c >> 16) & 0xFF, g: (c >> 8) & 0xFF, b: c & 0xFF, a: (c >>> 24) & 0xFF }
  }
  function clamp(v, lo, hi) {
    if (!(v >= lo)) return lo
    if (v > hi) return hi
    return v
  }
  // 글자 알파를 어두운 유리 배경(~11,12,15)에 미리 합성한 불투명 색으로 — 게임 글꼴의 투명 색 처리 차이 방지
  var BG_R = 11
  var BG_G = 12
  var BG_B = 15
  function tone(r, g, b, a) {
    var k = clamp(Number(a), 0, 1)
    return argb(255, Math.round(r * k + BG_R * (1 - k)), Math.round(g * k + BG_G * (1 - k)),
      Math.round(b * k + BG_B * (1 - k)))
  }
  var WHITE = argb(255, 245, 247, 250)
  var PURE = argb(255, 255, 255, 255)
  var MUTED = argb(255, 176, 184, 197)
  var FAINT = argb(255, 122, 131, 146)
  var EMERALD = argb(255, 52, 211, 153)
  var EMERALD_HI = argb(255, 110, 231, 183)
  var EMERALD_DEEP = argb(255, 16, 185, 129)
  var SKY = argb(255, 125, 211, 252)
  var GOLD = argb(255, 240, 200, 122)
  var GOLD_HI = argb(255, 255, 228, 165)
  var RED = argb(255, 255, 107, 99)
  var DARK_TXT = argb(255, 7, 34, 26)
  var GOLD_DARK = argb(255, 40, 30, 10)
  var CREAM = argb(245, 245, 247, 250)
  var SHADOW_RGBA = argb(0x99, 0, 0, 0)

  // ══════════════════════════════════════════════════════════════
  // 2. 텍스처 — assets/kubejs/textures/gui/skill_sklc/
  // ══════════════════════════════════════════════════════════════
  var SV = 'textures/gui/skill_sklc/'
  var TEXDEF = {
    backdrop: { path: SV + 'backdrop.png', size: [800, 450] },
    glow: { path: SV + 'glow.png', size: [128, 128] },
    icons: { path: SV + 'icons.png', size: [2304, 128] },
    emblem: { path: SV + 'emblem.png', size: [376, 376] },
    win9: { path: SV + 'win9.png', size: [192, 192], corner: 48 },
    cardGold: { path: SV + 'card_gold.png', size: [96, 96], corner: 24 },
    cardHover: { path: SV + 'card_hover.png', size: [96, 96], corner: 24 },
    cardSoft: { path: SV + 'card_soft.png', size: [96, 96], corner: 24 },
    cardLock: { path: SV + 'card_lock.png', size: [96, 96], corner: 24 },
    panelGold: { path: SV + 'panel_gold.png', size: [88, 88], corner: 22 },
    panelSoft: { path: SV + 'panel_soft.png', size: [88, 88], corner: 22 },
    chipOn: { path: SV + 'chip_on.png', size: [72, 72], corner: 18 },
    chipOff: { path: SV + 'chip_off.png', size: [72, 72], corner: 18 },
    btnPrimary: { path: SV + 'btn_primary.png', size: [80, 80], corner: 20 },
    btnGhost: { path: SV + 'btn_ghost.png', size: [80, 80], corner: 20 },
    btnDim: { path: SV + 'btn_dim.png', size: [80, 80], corner: 20 },
    btnReset: { path: SV + 'btn_reset.png', size: [72, 72], corner: 18 },
    circle: { path: SV + 'circle.png', size: [96, 96] },
    circleSel: { path: SV + 'circle_sel.png', size: [96, 96] },
    // 기존 25종 스킬 아이콘 아틀라스 — 회피 외 스킬(장착 피커 보유 목록)의 아이콘 폴백 겸용
    skillIcons: { path: 'textures/gui/rrpg_hud/icons_skills.png', size: [384, 192] }
  }
  // icons.png 칸 순서 — skill_sklc_art/build_textures.py 의 ICONS 와 같아야 한다
  var ICON_IDX = {
    sword: 0, knife: 1, crosshair: 2, wand: 3, shield: 4,
    target: 5, sparkle: 6, lock: 7, diamond: 8, check: 9,
    evadeRoll: 10, footprints: 11, plus: 12, minus: 13,
    caretRight: 14, x: 15, rotate: 16, info: 17
  }
  var ICON_CELL = 128
  var ICON_N = 18
  // 기존 스킬 아이콘 아틀라스(48px 셀) — baseId → [열, 행] (회피 2종은 icons.png 글리프 사용)
  var SK_ICON_UV = {
    shield_rush: [0, 0], whirl_slash: [1, 0], backstab: [2, 0], shadow_step: [3, 0],
    pierce_shot: [4, 0], multi_shot: [5, 0], fireball: [6, 0], lightning: [7, 0],
    heal_field: [0, 1], barrier: [1, 1], earth_shatter: [2, 1], iron_roar: [3, 1],
    lava_cleave: [4, 1], venom_flurry: [5, 1], smoke_veil: [6, 1], abyss_exec: [7, 1],
    gale_rain: [0, 2], vine_snare: [1, 2], star_meteor: [2, 2], frost_lance: [3, 2],
    meteor_fall: [4, 2], thunder_storm: [5, 2], pure_talisman: [6, 2], spirit_totem: [7, 2],
    immortal_palace: [0, 3]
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
  // 색 틴트 파일 blit — col 은 0xAARRGGBB, am 은 추가 알파 배율
  function txTint(g, key, x, y, w, h, col, am) {
    var c = rgbOf(col)
    var a = (c.a / 255) * (am === undefined ? 1 : am)
    return txFull(g, key, x, y, w, h, c.r / 255, c.g / 255, c.b / 255, a)
  }
  // 아이콘 아틀라스 — 가운데(cx,cy) 기준 size 정사각형
  function txIcon(g, name, cx, cy, size, col, am) {
    var idx = ICON_IDX[name]
    if (idx === undefined) return false
    if (!TX.tried) txInit()
    var rl = TX.map.icons
    if (!rl) return false
    var c = rgbOf(col)
    var a = (c.a / 255) * (am === undefined ? 1 : am)
    return rawBlit(g, rl, cx - size / 2, cy - size / 2, size, size, idx * ICON_CELL, 0,
      ICON_CELL, ICON_CELL, ICON_CELL * ICON_N, ICON_CELL, c.r / 255, c.g / 255, c.b / 255, a)
  }
  // 방사형 글로우 — 중심(cx,cy) 기준 w×h 상자에 꽉 채워 blit
  function txGlow(g, cx, cy, w, h, col, am) {
    if (!TX.tried) txInit()
    var rl = TX.map.glow
    if (!rl) return false
    var c = rgbOf(col)
    var a = (c.a / 255) * (am === undefined ? 1 : am)
    return rawBlit(g, rl, cx - w / 2, cy - h / 2, w, h, 0, 0, 128, 128, 128, 128,
      c.r / 255, c.g / 255, c.b / 255, a)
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
    var cs = Math.round(twx / 2)          // 텍스처 px 모서리 크기 (= C × 2)
    var mx0 = Math.round(twx / 2) - 1
    var my0 = Math.round(thx / 2) - 1
    if (w <= C * 2 && h <= C * 2) {
      return rawBlit(g, rl, x, y, w, h, 0, 0, twx, thx, twx, thx, r2, g2, b2, a2)
    }
    if (h <= C * 2) {
      // 가로 3조각 (높이가 모서리 2개분 이하 — 버튼 등)
      var midW1 = w - C * 2
      if (!rawBlit(g, rl, x, y, C, h, 0, 0, cs, thx, twx, thx, r2, g2, b2, a2)) return false
      if (!rawBlit(g, rl, x + w - C, y, C, h, twx - cs, 0, cs, thx, twx, thx, r2, g2, b2, a2)) return false
      if (midW1 > 0) {
        if (!rawBlit(g, rl, x + C, y, midW1, h, mx0, 0, 2, thx, twx, thx, r2, g2, b2, a2)) return false
      }
      return true
    }
    if (w <= C * 2) {
      // 세로 3조각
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
    if (w <= 0 || h <= 0) return
    try { g.fill(Math.round(x), Math.round(y), Math.round(x + w), Math.round(y + h), (col | 0)) } catch (e) {}
  }
  var GRAD_OK = true
  function vgrad(g, x, y, w, h, topCol, botCol) {
    if (w <= 0 || h <= 0) return
    if (GRAD_OK) {
      try {
        g.fillGradient(Math.round(x), Math.round(y), Math.round(x + w), Math.round(y + h), topCol | 0, botCol | 0)
        return
      } catch (e) { GRAD_OK = false }
    }
    fillRect(g, x, y, w, h, topCol)
  }
  // 둥근 사각형 — 행마다 좌우 들여쓰기를 계산해 fillRect 로 그린다 (알파 있는 색도 그대로)
  function rowInset(i, h, r) {
    if (r <= 0) return 0
    var rr = Math.min(r, h / 2)
    var dy = 0
    if (i < rr) dy = rr - (i + 0.5)
    else if (i >= h - rr) dy = (i + 0.5) - (h - rr)
    else return 0
    var t = rr * rr - dy * dy
    if (t <= 0) return rr
    return rr - Math.sqrt(t)
  }
  function fillRoundRect(g, x, y, w, h, r, col) {
    x = Math.round(x); y = Math.round(y); w = Math.round(w); h = Math.round(h)
    if (w <= 0 || h <= 0) return
    var rad = Math.max(0, Math.min(Number(r) || 0, w / 2, h / 2))
    if (rad < 0.75 || h <= rad * 2 + 2) { fillRect(g, x, y, w, h, col); return }
    var i
    for (i = 0; i < h; i++) {
      var ins = Math.round(rowInset(i, h, rad))
      if (w - ins * 2 <= 0) continue
      fillRect(g, x + ins, y + i, w - ins * 2, 1, col)
    }
  }
  function ringRoundRect(g, x, y, w, h, r, t, col) {
    x = Math.round(x); y = Math.round(y); w = Math.round(w); h = Math.round(h)
    if (w <= 0 || h <= 0) return
    var th = Math.max(1, Math.round(Number(t) || 1))
    var rad = Math.max(0, Math.min(Number(r) || 0, w / 2, h / 2))
    if (rad < 0.75) {
      fillRect(g, x, y, w, th, col); fillRect(g, x, y + h - th, w, th, col)
      fillRect(g, x, y, th, h, col); fillRect(g, x + w - th, y, th, h, col)
      return
    }
    var ih = h - th * 2
    var iw = w - th * 2
    var irad = Math.max(0, rad - th)
    var i
    for (i = 0; i < h; i++) {
      var o = Math.round(rowInset(i, h, rad))
      var j = i - th
      var hasIn = (j >= 0 && j < ih && iw > 0)
      var a0 = x + o
      var a1 = x + w - o
      if (!hasIn) {
        fillRect(g, a0, y + i, a1 - a0, 1, col)
        continue
      }
      var oi = Math.round(rowInset(j, ih, irad))
      var b0 = x + th + oi
      var b1 = x + w - th - oi
      if (b0 > a0) fillRect(g, a0, y + i, b0 - a0, 1, col)
      if (a1 > b1) fillRect(g, b1, y + i, a1 - b1, 1, col)
    }
  }
  function fillPill(g, x, y, w, h, col) { fillRoundRect(g, x, y, w, h, h / 2, col) }
  function ringPill(g, x, y, w, h, t, col) { ringRoundRect(g, x, y, w, h, h / 2, t, col) }
  function fillCircle(g, cx, cy, r, col) {
    var rr = Math.round(r)
    if (rr <= 0) return
    for (var dy = -rr; dy <= rr; dy++) {
      var t = rr * rr - dy * dy
      if (t < 0) continue
      var half = Math.floor(Math.sqrt(t) + 0.35)
      if (half <= 0) { fillRect(g, cx, cy + dy, 1, 1, col); continue }
      fillRect(g, cx - half, cy + dy, half * 2 + 1, 1, col)
    }
  }
  function ringCircle(g, cx, cy, rad, col, thick) {
    var rr = Math.round(rad)
    if (rr <= 0) return
    var tw = Math.max(1, Math.round(thick || 1))
    var innerR = Math.max(0, rad - tw)
    for (var dy = -rr; dy <= rr; dy++) {
      var t1 = rad * rad - dy * dy
      if (t1 < 0) continue
      var outer = Math.round(Math.sqrt(t1))
      if (outer <= 0) continue
      var t2 = innerR * innerR - dy * dy
      var inner = t2 > 0 ? Math.round(Math.sqrt(t2)) : 0
      if (inner <= 0) {
        fillRect(g, cx - outer, cy + dy, outer * 2 + 1, 1, col)
      } else {
        fillRect(g, cx - outer, cy + dy, outer - inner, 1, col)
        fillRect(g, cx + inner, cy + dy, outer - inner, 1, col)
      }
    }
  }
  function hit(mx, my, x, y, w, h) {
    return mx >= x && mx < x + w && my >= y && my < y + h
  }
  function nowMs() {
    try { var n = Date.now(); if (n) return Number(n) } catch (e) {}
    try { if (SysClass) return Number(SysClass.currentTimeMillis()) } catch (e2) {}
    return 0
  }

  // ── 글자 — 6인자 명시 시그니처 + 5인자 폴백 · TS(em) 배율 ──────────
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
    try {
      g.pose().pushPose()
      g.pose().translate(x, y, 0)
      g.pose().scale(sc, sc, 1)
      drawStr(g, font, s, 0, 0, color, shadow)
      g.pose().popPose()
    } catch (e) {
      try { g.pose().popPose() } catch (e2) {}
      drawStr(g, font, s, x, y, color, shadow)
    }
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
  function fitEm(font, text, maxW, em) {
    var w = strW(font, text) * TS(em)
    if (w <= maxW || w <= 0) return em
    return Math.max(em * 0.62, em * (maxW / w))
  }
  // 폭에 맞춰 줄이거나(최소 minScale) 말줄임 — 왼쪽 정렬
  function textFitL(g, font, text, x, cy, em, maxW, col, shadow, minScale) {
    var s = String(text === undefined || text === null ? '' : text)
    if (!s) return
    var w = strW(font, s) * TS(em)
    if (w <= maxW) { textL(g, font, s, x, cy, em, col, shadow); return }
    var lo = Number(minScale) || 0.76
    var sc = maxW / w
    if (sc >= lo) { textL(g, font, s, x, cy, em * sc, col, shadow); return }
    var cut = s
    var fem = em * lo
    while (cut.length > 1 && strW(font, cut + '…') * TS(fem) > maxW) cut = cut.substring(0, cut.length - 1)
    textL(g, font, cut + '…', x, cy, fem, col, shadow)
  }
  function textFitR(g, font, text, right, cy, em, maxW, col, shadow, minScale) {
    var s = String(text === undefined || text === null ? '' : text)
    if (!s) return
    var w = strW(font, s) * TS(em)
    if (w <= maxW) { textR(g, font, s, right, cy, em, col, shadow); return }
    var lo = Number(minScale) || 0.76
    var sc = maxW / w
    if (sc >= lo) { textR(g, font, s, right, cy, em * sc, col, shadow); return }
    var cut = s
    var fem = em * lo
    while (cut.length > 1 && strW(font, cut + '…') * TS(fem) > maxW) cut = cut.substring(0, cut.length - 1)
    textR(g, font, cut + '…', right, cy, fem, col, shadow)
  }
  function textFitC(g, font, text, cx, cy, em, maxW, col, shadow, minScale) {
    var s = String(text === undefined || text === null ? '' : text)
    if (!s) return
    var w = strW(font, s) * TS(em)
    if (w <= maxW) { textC(g, font, s, cx, cy, em, col, shadow); return }
    var lo = Number(minScale) || 0.76
    var sc = maxW / w
    if (sc >= lo) { textC(g, font, s, cx, cy, em * sc, col, shadow); return }
    var cut = s
    var fem = em * lo
    while (cut.length > 1 && strW(font, cut + '…') * TS(fem) > maxW) cut = cut.substring(0, cut.length - 1)
    textC(g, font, cut + '…', cx, cy, fem, col, shadow)
  }
  // 긴 문장을 폭에 맞춰 여러 줄로 나눈다 (공백 우선 줄바꿈 · 최대 maxLines 줄)
  function wrapLinesEm(font, text, maxW, em, maxLines) {
    var s = String(text === undefined || text === null ? '' : text)
    var lines = []
    var cur = ''
    var i
    for (i = 0; i < s.length; i++) {
      var ch = s.charAt(i)
      if (ch === '\n') { if (cur) lines.push(cur); cur = ''; continue }
      var test = cur + ch
      if (twOf(font, test, em) > maxW && cur.length > 0) {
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
    if (maxLines && lines.length > maxLines) lines = lines.slice(0, maxLines)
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
  // 6. 화면 배치 — 설계 좌표 = 논리 1600×900 (확정 시안 SKL-C)
  //    창 (70,62) 1460×804 · 왼쪽 엠블럼 패널 96..456 · 오른쪽 496..1504
  // ══════════════════════════════════════════════════════════════
  var GW = 1600
  var GH = 900
  var LAY = { k: 1, ox: 0, oy: 0, vw: 1600, vh: 900 }

  function layout(sw, sh) {
    var k = Math.min(Number(sw) / GW, Number(sh) / GH)
    if (!(k > 0.05)) k = 0.05
    LAY.k = k
    LAY.ox = Math.round((Number(sw) - GW * k) / 2)
    LAY.oy = Math.round((Number(sh) - GH * k) / 2)
    LAY.vw = Number(sw) / k
    LAY.vh = Number(sh) / k
    return LAY
  }

  var G = {
    WIN_X: 70, WIN_Y: 62, WIN_W: 1460, WIN_H: 804,
    EX0: 96, EX1: 456, ECX: 276, ECY: 196,
    CM0: 496, CM1: 1504,
    CARD_Y: 170, CARD_W: 497, CARD_H: 110, CARD_GAP: 14,
    STATUS_Y: 300, STATUS_H: 100,
    GROW_Y: 412, GROW_H: 268,
    DS_Y: 696, DS_H: 72,
    BAR_Y: 778, BAR_H: 72,
    FOOT_Y: 880
  }

  // 상세 스트립(하단 '선택한 스킬')에 보여 줄 스킬 — 마우스를 올린 회피 카드가 마지막 값으로 남는다
  var detailSkillId = 'evade_roll'

  // 직업·전직별 엠블럼 글리프 (icons.png 칸 이름)
  function emblemIconOf(jobId, advId) {
    var a = String(advId === undefined || advId === null ? '' : advId)
    if (a === 'guardian') return 'shield'
    if (a === 'berserker') return 'sword'
    if (a === 'assassin' || a === 'dualist') return 'knife'
    if (a === 'ranger') return 'crosshair'
    if (a === 'sniper') return 'target'
    if (a === 'elementalist') return 'wand'
    if (a === 'priest') return 'sparkle'
    var j = String(jobId === undefined || jobId === null ? '' : jobId)
    if (j === 'rogue') return 'knife'
    if (j === 'archer') return 'crosshair'
    if (j === 'mage') return 'wand'
    return 'sword'
  }
  // 회피 스킬(evade_roll · evade_step) 글리프 — 확정 시안 그대로 Phosphor arrows-clockwise / footprints
  function skillGlyphName(sk) {
    if (!sk) return ''
    var id = String(sk.id || '')
    if (id === 'evade_roll') return 'evadeRoll'
    if (id === 'evade_step') return 'footprints'
    return ''
  }
  // 스킬 글리프 — 회피 2종은 icons.png(틴트) · 그 외는 기존 icons_skills.png 아틀라스(자연색)
  function drawSkillGlyph(g, sk, cx, cy, size, col, am) {
    var gn = skillGlyphName(sk)
    if (gn) return txIcon(g, gn, cx, cy, size, col, am)
    var key = (sk && sk.baseId) ? String(sk.baseId) : ''
    var uv = key ? SK_ICON_UV[key] : null
    if (uv) {
      if (!TX.tried) txInit()
      var rl = TX.map.skillIcons
      if (rl) {
        var c = rgbOf(col)
        var a = (c.a / 255) * (am === undefined ? 1 : am)
        return rawBlit(g, rl, cx - size / 2, cy - size / 2, size, size, uv[0] * 48, uv[1] * 48, 48, 48, 384, 192, 1, 1, 1, a)
      }
    }
    return txIcon(g, 'sparkle', cx, cy, size, col, am)
  }
  function advOf(id) {
    try {
      var J = gObj('RpgJob')
      if (J && typeof J.advById === 'function' && id) return J.advById(String(id))
    } catch (e) {}
    return null
  }
  function advListOfJob(jobId) {
    try {
      var J = gObj('RpgJob')
      if (J && typeof J.advancementsForJob === 'function' && jobId) return J.advancementsForJob(String(jobId)) || []
    } catch (e) {}
    return []
  }
  function spPerLevelNow() {
    var S = rpgSkill()
    if (S && S.SP_PER_LEVEL) return Math.floor(Number(S.SP_PER_LEVEL)) || 2
    return 2
  }
  // 직업 이름을 자간 넓게 — '전 사' (2~4글자, 시안의 세리프 자간 대신 게임 글꼴로)
  function spacedTitle(s) {
    var t = String(s === undefined || s === null ? '' : s)
    if (t.length < 2 || t.length > 4) return t
    var out = ''
    for (var i = 0; i < t.length; i++) {
      if (i > 0) out += ' '
      out += t.charAt(i)
    }
    return out
  }

  // ══════════════════════════════════════════════════════════════
  // 8. 공용 그리기 — 배경 · 창 · 브랜드 필 · 닫기 · 하단 힌트
  // ══════════════════════════════════════════════════════════════
  function drawBackdrop(g) {
    var vx = -LAY.ox / LAY.k
    var vy = -LAY.oy / LAY.k
    var vw = LAY.vw
    var vh = LAY.vh
    if (!txFull(g, 'backdrop', vx, vy, vw, vh, 1, 1, 1, 1)) {
      vgrad(g, vx, vy, vw, vh, argb(0xE0, 10, 10, 12), argb(0xF0, 8, 8, 10))
    }
  }

  function drawWindow(g) {
    var x = G.WIN_X, y = G.WIN_Y, w = G.WIN_W, h = G.WIN_H
    if (!txNine(g, 'win9', x, y, w, h)) {
      fillRoundRect(g, x, y, w, h, 34, argb(217, 14, 15, 18))
      ringRoundRect(g, x, y, w, h, 34, 2, argb(77, 240, 200, 122))
      ringRoundRect(g, x + 8, y + 8, w - 16, h - 16, 28, 1, argb(33, 240, 200, 122))
      ringRoundRect(g, x + 8, y + 8, w - 16, h - 16, 28, 1, argb(33, 240, 200, 122))
    }
    // 모서리 안쪽 얇은 상단 하이라이트 (면 전체 그라데이션은 경계선이 보여 쓰지 않는다)
    fillRect(g, x + 40, y + 2, w - 80, 1, argb(16, 255, 255, 255))
  }

  function drawBrandPill(g, font) {
    var x = 24, y = 16, h = 36
    var wBrand = twOf(font, 'RAKS CREATE', 14)
    var wWord = twOf(font, '스킬', 14)
    var w = 16 + 9 + 9 + wBrand + 14 + 1 + 14 + wWord + 16
    fillRoundRect(g, x, y, w, h, 18, argb(189, 14, 16, 20))
    ringRoundRect(g, x, y, w, h, 18, 1, argb(77, 255, 255, 255))
    vgrad(g, x + 10, y + 1, w - 20, 14, argb(13, 255, 255, 255), argb(0, 255, 255, 255))
    var cx = x + 16
    var dotY = y + 18
    txGlow(g, cx, dotY, 26, 26, EMERALD, 0.6)
    fillCircle(g, cx, dotY, 3.5, EMERALD_HI)
    var tx0 = x + 16 + 9 + 9
    textL(g, font, 'RAKS CREATE', tx0, y + 17.5, 14, tone(245, 247, 250, 0.95), false)
    var dx = tx0 + wBrand + 14
    fillRect(g, dx, y + 10, 1, 16, argb(71, 255, 255, 255))
    textL(g, font, '스킬', dx + 14, y + 17.5, 14, tone(245, 247, 250, 0.80), false)
  }

  function drawCloseBtn(g, font, mx, my, pushClick) {
    var cx = 1552, cy = 34, r = 19
    var hov = hit(mx, my, cx - r, cy - r, r * 2, r * 2)
    fillRoundRect(g, cx - r, cy - r, r * 2, r * 2, r, argb(hov ? 215 : 184, 14, 16, 20))
    ringRoundRect(g, cx - r, cy - r, r * 2, r * 2, r, 1, argb(hov ? 150 : 87, 255, 255, 255))
    txIcon(g, 'x', cx, cy, 15, PURE, hov ? 1.0 : 0.92)
    pushClick(cx - r, cy - r, r * 2, r * 2, 'close')
  }

  function drawFooter(g, font) {
    var y = G.FOOT_Y
    var cur = 24
    var kw = Math.max(30, twOf(font, 'ESC', 10.5) + 18)
    fillRoundRect(g, cur, y - 11, kw, 22, 7, argb(235, 32, 36, 43))
    ringRoundRect(g, cur, y - 11, kw, 22, 7, 1, argb(87, 255, 255, 255))
    textC(g, font, 'ESC', cur + kw / 2, y - 0.5, 10.5, tone(255, 255, 255, 0.96), false)
    cur += kw + 8
    var items = ['닫기', '카드 클릭 = SP +1 미리 찍기', '[키 지정] 후 키를 누르면 단축키 등록']
    var i
    for (i = 0; i < items.length; i++) {
      textL(g, font, '·', cur, y - 1, 13, tone(122, 131, 146, 0.9), false)
      cur += 12
      textL(g, font, items[i], cur, y - 1, 12.5, tone(176, 184, 197, 0.92), false)
      cur += twOf(font, items[i], 12.5) + 10
    }
  }

  // ══════════════════════════════════════════════════════════════
  // 9. 왼쪽 엠블럼 패널 — 메달리온 · 직업 · 패시브 · 마나 · SP · 버튼 · 다음 전직
  // ══════════════════════════════════════════════════════════════
  function drawEmblem(g, font, jobId, advId) {
    var ecx = G.ECX, ecy = G.ECY
    txGlow(g, ecx, ecy, 220, 220, GOLD, 0.16)
    txGlow(g, ecx, ecy, 140, 140, EMERALD, 0.12)
    if (!txFull(g, 'emblem', ecx - 94, ecy - 94, 188, 188, 1, 1, 1, 1)) {
      fillCircle(g, ecx, ecy, 94, argb(235, 18, 19, 22))
      ringCircle(g, ecx, ecy, 94, argb(184, 255, 228, 165), 2)
      ringCircle(g, ecx, ecy, 72, argb(107, 52, 211, 153), 1.4)
    }
    txGlow(g, ecx, ecy, 92, 92, GOLD, 0.30)
    txIcon(g, emblemIconOf(jobId, advId), ecx, ecy, 74, GOLD_HI, 1.0)
  }

  function drawLeftPanel(g, font, st, mx, my, pushClick) {
    var EX0 = G.EX0, EX1 = G.EX1, ECX = G.ECX
    var jobId = st ? String(st.job || '') : ''
    var advId = st ? String(st.adv || '') : ''
    var job = jobId ? rpgJob(jobId) : null
    var adv = advId ? advOf(advId) : null
    var level = st ? Math.max(1, Math.floor(Number(st.level) || 1)) : 1

    // ── 메달리온 ──
    drawEmblem(g, font, jobId, advId)

    // ── 직업 이름 · Lv · 전직 · 역할 ──
    var title = job ? String(job.label) : '직업 없음'
    textFitC(g, font, spacedTitle(title), ECX, 322, 46, EX1 - EX0 - 16, GOLD_HI, true, 0.62)
    var subParts = ['Lv.' + level]
    if (adv) subParts.push(String(adv.label || advId))
    else subParts.push('전직 전')
    if (adv && adv.role) subParts.push(String(adv.role))
    else if (job && job.role) subParts.push(String(job.role))
    textFitC(g, font, subParts.join(' · '), ECX, 358, 13, EX1 - EX0 - 12, tone(176, 184, 197, 0.95), false, 0.72)

    // ── 구분선 + 다이아몬드 ──
    fillRect(g, EX0 + 20, 388, ECX - 12 - (EX0 + 20), 1, argb(77, 240, 200, 122))
    fillRect(g, ECX + 12, 388, EX1 - 20 - (ECX + 12), 1, argb(77, 240, 200, 122))
    txIcon(g, 'diamond', ECX, 388, 9, GOLD_HI, 0.85)

    // ── 패시브 ──
    textC(g, font, '패 시 브', ECX, 410, 10.5, tone(255, 228, 165, 0.9), false)
    var pText = ''
    if (job) pText = String(job.passive || '')
    else {
      var unlockLv = 5
      try {
        var JU = gObj('RpgJob')
        if (JU && JU.JOB_UNLOCK_LEVEL) unlockLv = Math.floor(Number(JU.JOB_UNLOCK_LEVEL)) || 5
      } catch (eUL) {}
      pText = level < unlockLv ? 'Lv.' + unlockLv + ' 달성 시 직업을 선택할 수 있어요 (능력치 탭)'
        : '능력치 탭에서 직업을 선택하면 스킬 트리가 열려요'
    }
    var pLines = wrapLinesEm(font, pText, EX1 - EX0 - 32, 13, 3)
    var pi
    for (pi = 0; pi < pLines.length; pi++) {
      textFitC(g, font, pLines[pi], ECX, 432 + pi * 16, 13, EX1 - EX0 - 24, tone(245, 247, 250, 0.94), false, 0.7)
    }

    // ── 마나 ──
    var manaNow = (st && st.manaMax > 0) ? Math.floor(Number(st.mana) || 0) : 0
    var manaMax = (st && st.manaMax > 0) ? Math.floor(Number(st.manaMax) || 0) : 0
    textL(g, font, '마나', EX0 + 14, 482, 11, tone(125, 211, 252, 0.85), false)
    textR(g, font, manaNow + ' / ' + manaMax, EX1 - 14, 482, 12.5, tone(125, 211, 252, 0.95), false)
    fillRoundRect(g, EX0 + 14, 495, EX1 - 14 - (EX0 + 14), 6, 3, argb(23, 255, 255, 255))
    if (manaMax > 0 && manaNow > 0) {
      var mw = (EX1 - 14 - (EX0 + 14)) * clamp(manaNow / manaMax, 0, 1)
      if (mw > 4) fillRoundRect(g, EX0 + 14, 495, mw, 6, 3, argb(230, 125, 211, 252))
    }

    // ── 가용 SP 박스 ──
    var spX = EX0, spY = 514, spW = EX1 - EX0, spH = 96
    if (!txNine(g, 'panelGold', spX, spY, spW, spH)) {
      fillRoundRect(g, spX, spY, spW, spH, 16, argb(199, 20, 22, 26))
      ringRoundRect(g, spX, spY, spW, spH, 16, 1, argb(87, 240, 200, 122))
    }
    var total = spTotalNow(st)
    var avail = spAvailPreview(st)
    var delta = pendingSpDelta()
    var availCol = (avail <= 0 && pendingCount() > 0) ? RED : EMERALD_HI
    textL(g, font, '가용 SP', spX + 16, 533, 11, tone(255, 228, 165, 0.95), false)
    textR(g, font, '투자 ' + spInvestedPreview(), spX + spW - 16, 533, 11.5, tone(176, 184, 197, 0.95), false)
    var availTxt = String(avail)
    textL(g, font, availTxt, spX + 16, 566, 32, availCol, false)
    var aw = twOf(font, availTxt, 32)
    textFitL(g, font, '/ ' + total + ' 사용 가능', spX + 16 + aw + 7, 569, 13,
      spW - 16 - 46 - (16 + aw + 7), tone(176, 184, 197, 0.95), false, 0.7)
    txGlow(g, spX + spW - 30, 566, 62, 62, EMERALD, 0.35)
    txIcon(g, 'diamond', spX + spW - 30, 566, 26, EMERALD_HI, 0.85)
    var line3 = ''
    var col3 = FAINT
    if (delta !== 0) {
      line3 = '미리 찍음 ' + (delta > 0 ? ('+' + delta) : String(delta)) + ' SP · [적용]을 누르세요'
      col3 = EMERALD_HI
    } else if (pendingCount() > 0) {
      line3 = '변경 사항이 있어요 · [되돌리기] / [적용]'
      col3 = GOLD
    } else {
      line3 = '레벨업마다 +' + spPerLevelNow() + ' SP · 스킬당 최대 Lv.' + maxSkillLv()
      col3 = tone(122, 131, 146, 0.92)
    }
    textFitL(g, font, line3, spX + 16, 592, 11.5, spW - 32, col3, false, 0.74)

    // ── [되돌리기] [적용] ──
    var pn = pendingCount()
    var rbX = EX0, rbY = 624, rbW = 174, rbH = 40
    var rbCan = pn > 0
    var rbHov = rbCan && hit(mx, my, rbX, rbY, rbW, rbH)
    if (!txNine(g, rbCan ? 'btnGhost' : 'btnDim', rbX, rbY, rbW, rbH)) {
      fillRoundRect(g, rbX, rbY, rbW, rbH, 20, rbCan ? argb(15, 255, 255, 255) : argb(8, 255, 255, 255))
      ringRoundRect(g, rbX, rbY, rbW, rbH, 20, 1, rbCan ? argb(71, 255, 255, 255) : argb(26, 255, 255, 255))
    }
    if (rbHov) ringRoundRect(g, rbX, rbY, rbW, rbH, 20, 1, argb(150, 255, 255, 255))
    txIcon(g, 'rotate', rbX + 24, 644, 13, WHITE, rbCan ? 0.9 : 0.35)
    textL(g, font, '되돌리기', rbX + 38, 643.5, 13.5, rbCan ? tone(245, 247, 250, 0.94) : tone(122, 131, 146, 0.7), false)
    if (rbCan) pushClick(rbX, rbY, rbW, rbH, 'sk:revert')

    var apX = EX0 + 182, apY = 624, apW = EX1 - (EX0 + 182), apH = 40
    var apCan = pn > 0 && !batchBusy
    var apHov = apCan && hit(mx, my, apX, apY, apW, apH)
    if (apCan) {
      txGlow(g, apX + apW / 2, apY + apH / 2, apW + 44, apH + 36, EMERALD, 0.30)
      if (!txNine(g, 'btnPrimary', apX, apY, apW, apH)) {
        fillRoundRect(g, apX, apY, apW, apH, 20, EMERALD)
        ringRoundRect(g, apX, apY, apW, apH, 20, 1, argb(140, 200, 255, 232))
      }
    } else {
      if (!txNine(g, 'btnDim', apX, apY, apW, apH)) fillRoundRect(g, apX, apY, apW, apH, 20, argb(8, 255, 255, 255))
    }
    if (apHov) ringRoundRect(g, apX, apY, apW, apH, 20, 1, argb(170, 200, 255, 232))
    var apTxt = batchBusy ? '적용 중…' : '적용'
    var apTw = twOf(font, apTxt, 14.5)
    var apSx = apX + apW / 2 - (apTw + 18) / 2
    txIcon(g, 'check', apSx + 7, 643.5, 14, DARK_TXT, apCan ? 1.0 : 0.4)
    textL(g, font, apTxt, apSx + 18, 643.5, 14.5, apCan ? DARK_TXT : tone(122, 131, 146, 0.7), false)
    if (apCan) pushClick(apX, apY, apW, apH, 'sk:apply')

    // ── [스킬 초기화] 행 ──
    var skTickets = skillTicketsNow(st)
    var rsX = EX0, rsY = 674, rsW = EX1 - EX0, rsH = 36
    var rsHov = hit(mx, my, rsX, rsY, rsW, rsH)
    if (!txNine(g, 'btnReset', rsX, rsY, rsW, rsH)) {
      fillRoundRect(g, rsX, rsY, rsW, rsH, 18, argb(11, 255, 255, 255))
      ringRoundRect(g, rsX, rsY, rsW, rsH, 18, 1, argb(66, 240, 200, 122))
    }
    if (rsHov) ringRoundRect(g, rsX, rsY, rsW, rsH, 18, 1, argb(140, 240, 200, 122))
    txIcon(g, 'rotate', rsX + 20, 692, 12, GOLD_HI, 0.85)
    textL(g, font, '스킬 초기화', rsX + 32, 691.5, 12.5, tone(245, 247, 250, 0.94), false)
    textR(g, font, '초기화권 ' + skTickets + '장', rsX + rsW - 14, 691.5, 12,
      skTickets > 0 ? tone(255, 228, 165, 0.95) : tone(122, 131, 146, 0.9), false)
    pushClick(rsX, rsY, rsW, rsH, 'sk:resetopen')

    // ── 안내 2줄 (결과/적용 안내가 있으면 둘째 줄에 잠깐 표시) ──
    var note1 = '· RRPG 전용 — 생활 월드·화면 열림 시 무동작'
    var note2 = '· 스킬 초기화권으로 투자 SP 전액 환급 · 단축키 비움'
    var note2Col = tone(122, 131, 146, 0.95)
    var nn = nowMs()
    if (batchNotice && nn < batchNoticeUntil) {
      note2 = batchNotice
      note2Col = batchNoticeOk ? EMERALD_HI : RED
    } else if (resetNotice && nn < resetNoticeUntil) {
      note2 = resetNotice
      note2Col = resetNoticeOk ? EMERALD_HI : RED
    }
    textFitL(g, font, note1, EX0 + 6, 728, 11, EX1 - EX0 - 12, tone(122, 131, 146, 0.95), false, 0.74)
    textFitL(g, font, note2, EX0 + 6, 744, 11, EX1 - EX0 - 12, note2Col, false, 0.74)

    // ── 다음 전직 ──
    fillRect(g, EX0 + 14, 762, EX1 - 14 - (EX0 + 14), 1, argb(46, 240, 200, 122))
    textL(g, font, '다음 전직', EX0 + 14, 780, 11, tone(255, 228, 165, 0.9), false)
    if (adv) {
      textFitL(g, font, '전직 완료 — ' + String(adv.label || '') + '(' + String(adv.weapon || '') + ')', EX0 + 14, 800, 11.5,
        EX1 - EX0 - 28, tone(245, 247, 250, 0.9), false, 0.74)
      textFitL(g, font, String(adv.role || adv.weaponDesc || ''), EX0 + 14, 820, 11.5,
        EX1 - EX0 - 28, tone(176, 184, 197, 0.95), false, 0.74)
      textL(g, font, '2차 스킬 트리(Lv.20 · 30) 개방됨', EX0 + 14, 840, 11, tone(122, 131, 146, 0.95), false)
    } else {
      textFitL(g, font, 'Lv.20 달성 + 1번째 보스 처치 후 해금', EX0 + 14, 800, 11.5,
        EX1 - EX0 - 28, tone(176, 184, 197, 0.95), false, 0.74)
      var advs = jobId ? advListOfJob(jobId) : []
      var optTxt = ''
      var ai
      for (ai = 0; ai < advs.length; ai++) {
        if (optTxt) optTxt += ' · '
        optTxt += String(advs[ai].label || advs[ai].id || '') + '(' + String(advs[ai].weapon || '') + ')'
      }
      if (!optTxt) optTxt = '직업을 선택하면 전직 갈래가 열려요'
      textFitL(g, font, optTxt, EX0 + 14, 820, 11.5, EX1 - EX0 - 28, tone(245, 247, 250, 0.9), false, 0.74)
      textL(g, font, '전직하면 2차 스킬 트리(Lv.20 · 30) 개방', EX0 + 14, 840, 11, tone(122, 131, 146, 0.95), false)
    }
  }

  // ══════════════════════════════════════════════════════════════
  // 9-1. 오른쪽 — 1차 스킬 탭 · Lv.1 회피 선택 · 회피 카드 2장
  // ══════════════════════════════════════════════════════════════
  function drawRightHeader(g, font, st) {
    var CM0 = G.CM0, CM1 = G.CM1, ty = 110
    txIcon(g, 'sparkle', CM0 + 8, ty, 16, GOLD_HI, 1.0)
    textL(g, font, '1차 스킬', CM0 + 22, ty - 0.5, 14.5, PURE, false)
    var uw = twOf(font, '1차 스킬', 14.5)
    if (uw < 72) uw = 72
    fillRoundRect(g, CM0 + 20, 126, uw + 12, 3, 1.5, argb(230, 255, 228, 165))
    var lx = CM0 + 20 + uw + 12 + 26
    txIcon(g, 'lock', lx, ty, 12, FAINT, 0.7)
    textL(g, font, '2차 스킬 (Lv.20+ · 보스)', lx + 13, ty - 0.5, 13, tone(176, 184, 197, 0.8), false)
    var ids = accessibleTreeIds(st)
    var primary = (st && st.job) ? String(st.job) : (ids.length ? String(ids[0]) : '')
    var lbl = primary ? treeLabel(primary) : '직업'
    var evN = evadePairIds().length
    var rt = SKILL_WINDOW_EMPTY ? (lbl + ' 1차 스킬 · Lv.1 회피 ' + evN + '종') : (lbl + ' 1차 스킬')
    textFitR(g, font, rt, CM1, ty, 12, 240, tone(122, 131, 146, 0.95), false, 0.74)
  }

  function drawEvasionHeading(g, font) {
    var CM0 = G.CM0, CM1 = G.CM1
    textL(g, font, 'Lv.1 회피 선택', CM0, 156, 20, GOLD_HI, false)
    var hw = twOf(font, 'Lv.1 회피 선택', 20)
    textFitL(g, font, '모든 직업 공통 · 하나만 배울 수 있어요', CM0 + hw + 14, 158, 12.5,
      CM1 - (CM0 + hw + 14) - 170, tone(176, 184, 197, 0.9), false, 0.72)
    var chipTxt = '상호 배타 · 하나만 선택'
    var cw = twOf(font, chipTxt, 11.5) + 22
    var cbX = CM1 - cw
    fillRoundRect(g, cbX, 145, cw, 21, 10.5, argb(33, 240, 200, 122))
    ringRoundRect(g, cbX, 145, cw, 21, 10.5, 1, argb(107, 240, 200, 122))
    textC(g, font, chipTxt, cbX + cw / 2, 155, 11.5, tone(255, 228, 165, 1.0), false)
  }

  function drawEvadeCard(g, font, mx, my, pushClick, st, sk, x, y, w, h) {
    if (!sk) return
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
    if (hov) {
      hoverSkill = sk
      hoverAnchor = { x: x, y: y, w: w, h: h }
      detailSkillId = id
    }
    if (locked) {
      if (pushClick) pushClick(x, y, w, h, 'sk:eva_locked:' + id)
    } else {
      if (pushClick) pushClick(x, y, w, h, 'sk:tile:' + id)
    }
    // 선택 카드 뒤 금빛 글로우
    if (chosen) txGlow(g, x + w / 2, y + h / 2, w + 40, h + 46, GOLD, 0.16)
    // 카드 유리 9-slice
    var key = locked ? 'cardLock' : (chosen ? 'cardGold' : (hov ? 'cardHover' : 'cardSoft'))
    if (!txNine(g, key, x, y, w, h)) {
      fillRoundRect(g, x, y, w, h, 18, locked ? argb(6, 255, 255, 255) : (chosen ? argb(199, 22, 24, 26) : argb(14, 255, 255, 255)))
      ringRoundRect(g, x, y, w, h, 18, 1, chosen ? argb(184, 255, 228, 165) : argb(40, 255, 255, 255))
    }
    // 원형 아이콘 배경 + 스킬 글리프
    var ccx = x + 36, ccy = y + 44
    if (chosen) {
      if (!txFull(g, 'circleSel', ccx - 24, ccy - 24, 48, 48, 1, 1, 1, 1)) {
        fillCircle(g, ccx, ccy, 22, argb(46, 52, 211, 153))
        ringCircle(g, ccx, ccy, 22, argb(179, 255, 228, 165), 1.6)
      }
      drawSkillGlyph(g, sk, ccx, ccy, 23, EMERALD_HI, 1.0)
    } else if (locked) {
      if (!txTint(g, 'circle', ccx - 24, ccy - 24, 48, 48, PURE, 0.09)) {
        fillCircle(g, ccx, ccy, 22, argb(8, 255, 255, 255))
      }
      drawSkillGlyph(g, sk, ccx, ccy, 23, PURE, 0.26)
    } else {
      if (!txTint(g, 'circle', ccx - 24, ccy - 24, 48, 48, PURE, 0.18)) {
        fillCircle(g, ccx, ccy, 22, argb(13, 255, 255, 255))
      }
      drawSkillGlyph(g, sk, ccx, ccy, 23, PURE, 0.75)
    }
    if (locked) {
      fillRoundRect(g, ccx + 3, ccy + 3, 20, 20, 10, argb(255, 14, 15, 18))
      txIcon(g, 'lock', ccx + 13, ccy + 13, 11, RED, 0.95)
    }
    // 이름 · 한 줄 소개
    textFitL(g, font, String(sk.name || ''), x + 72, y + 25, 19, w - 72 - 76, locked ? tone(122, 131, 146, 0.72) : PURE, false, 0.74)
    var tag = isRoll ? '긴 거리 · 넉넉한 무적' : '짧은 거리 · 빠른 쿨타임'
    textFitL(g, font, tag, x + 72, y + 47, 12, w - 72 - 30, locked ? tone(122, 131, 146, 0.6) : tone(176, 184, 197, 0.9), false, 0.74)
    // 슬롯 배지 (선택 + 장착 중)
    if (chosen && slotted > 0) {
      var sTxt = '슬롯 ' + slotted
      var sW = twOf(font, sTxt, 11.5) + 20
      fillRoundRect(g, x + w - 14 - sW, y + 11, sW, 19, 9.5, argb(242, 255, 228, 165))
      textC(g, font, sTxt, x + w - 14 - sW / 2, y + 20, 11.5, GOLD_DARK, false)
    }
    // 현재 레벨 수치 (미투자면 Lv.1 기준)
    var showLv = curLv > 0 ? curLv : 1
    var eNow = atLevelOf(sk, showLv)
    var dNow = Number(eNow.evadeDist) || Number(sk.evadeDist) || 0
    var iNow = Number(eNow.iframeTicks) || Number(sk.iframeTicks) || 1
    var cdNow = fmtEvadeCd(eNow, sk)
    var stats = '전방 ' + fmtEvadeDist(dNow) + '칸 ' + (isRoll ? '구르기' : '스텝') + ' · 무적 ' + fmtEvadeSec(iNow) +
      '초 · 쿨타임 ' + cdNow + '초 · 마나 ' + (Number(sk.manaCost) || 0)
    textFitL(g, font, stats, x + 14, y + 75, 12, w - 28, locked ? tone(122, 131, 146, 0.55) : tone(245, 247, 250, 0.9), false, 0.74)
    // 아래 줄 — 잠김 / [−] [+] Lv / 성장치 / [장착]
    var sy = y + h - 16
    if (locked) {
      var lockTxt = '잠김 — ' + skillName(lockId) + ' 선택 중'
      textFitL(g, font, lockTxt, x + 14, sy, 12.5, w - 220, tone(255, 107, 99, 0.95), false, 0.8)
      var lockLw = twOf(font, lockTxt, 12.5)
      if (lockLw > w - 220) lockLw = w - 220
      var lockMax = 'Lv.' + maxLv + ' ' + previewText(sk, 0, maxLv)
      var lockRoom = w - 14 - (14 + lockLw + 12) - 10
      if (lockRoom > 40) textFitR(g, font, lockMax, x + w - 14, sy, 10.5, lockRoom, tone(122, 131, 146, 0.65), false, 0.72)
      return
    }
    var by = sy - 10
    var bh = 20
    var canMinus = unlocked && curLv > baseLv
    var canPlus = unlocked && curLv < maxLv && spAvailPreview() >= 1
    // [−]
    var mHov = canMinus && hit(mx, my, x + 14, by, 22, bh)
    fillRoundRect(g, x + 14, by, 22, bh, 6, canMinus ? argb(mHov ? 40 : 26, 255, 255, 255) : argb(8, 255, 255, 255))
    ringRoundRect(g, x + 14, by, 22, bh, 6, 1, canMinus ? argb(71, 255, 255, 255) : argb(18, 255, 255, 255))
    txIcon(g, 'minus', x + 25, sy, 10, PURE, canMinus ? 0.9 : 0.22)
    if (canMinus && pushClick) pushClick(x + 14, by, 22, bh, 'sk:minus:' + id)
    // [+]
    var pHov = canPlus && hit(mx, my, x + 40, by, 22, bh)
    if (canPlus) {
      fillRoundRect(g, x + 40, by, 22, bh, 6, argb(pHov ? 255 : 242, 52, 211, 153))
      ringRoundRect(g, x + 40, by, 22, bh, 6, 1, argb(140, 110, 231, 183))
      txIcon(g, 'plus', x + 51, sy, 10, DARK_TXT, 1.0)
    } else {
      fillRoundRect(g, x + 40, by, 22, bh, 6, argb(8, 255, 255, 255))
      ringRoundRect(g, x + 40, by, 22, bh, 6, 1, argb(18, 255, 255, 255))
      txIcon(g, 'plus', x + 51, sy, 10, PURE, 0.22)
    }
    if (canPlus && pushClick) pushClick(x + 40, by, 22, bh, 'sk:plus:' + id)
    // 레벨
    var lvTxt = changed ? ('Lv.' + baseLv + '→' + curLv + ' / ' + maxLv) : ('Lv.' + curLv + ' / ' + maxLv)
    var lvCol = changed ? argb(255, 153, 246, 228) : (baseLv > 0 ? EMERALD_HI : tone(122, 131, 146, 0.92))
    textL(g, font, lvTxt, x + 68, sy, 12, lvCol, false)
    // 최대 성장치 미리보기
    var growTxt = 'Lv.' + maxLv + ' ' + previewText(sk, 0, maxLv)
    var growRoom = (x + w - 80) - (x + 68 + twOf(font, lvTxt, 12) + 8)
    if (growRoom > 40) {
      textFitR(g, font, growTxt, x + w - 80, sy, 10.5, growRoom, tone(110, 231, 183, 0.85), false, 0.78)
    }
    // [장착] / [장착됨]
    var eqW = 58, eqH = 20
    var eqX = x + w - 14 - eqW
    var eqCan = baseLv >= 1 && unlocked && slotted === 0
    var eqEquipped = baseLv >= 1 && slotted > 0
    var eqHov = eqCan && hit(mx, my, eqX, by, eqW, eqH)
    var eqTxt = eqEquipped ? '장착됨' : '장착'
    if (eqEquipped) {
      fillRoundRect(g, eqX, by, eqW, eqH, 10, argb(242, 255, 228, 165))
      textC(g, font, eqTxt, eqX + eqW / 2, sy, 11, GOLD_DARK, false)
    } else if (eqCan) {
      fillRoundRect(g, eqX, by, eqW, eqH, 10, argb(eqHov ? 71 : 41, 255, 228, 165))
      ringRoundRect(g, eqX, by, eqW, eqH, 10, 1, argb(eqHov ? 200 : 140, 255, 228, 165))
      textC(g, font, eqTxt, eqX + eqW / 2, sy, 11, tone(255, 228, 165, 1.0), false)
    } else {
      fillRoundRect(g, eqX, by, eqW, eqH, 10, argb(10, 255, 255, 255))
      ringRoundRect(g, eqX, by, eqW, eqH, 10, 1, argb(26, 255, 255, 255))
      textC(g, font, eqTxt, eqX + eqW / 2, sy, 11, tone(122, 131, 146, 0.85), false)
    }
    if (pushClick) pushClick(eqX, by, eqW, eqH, 'sk:eva_equip:' + id)
  }

  function drawEvadeCards(g, font, mx, my, pushClick, st) {
    var ids = evadePairIds()
    var i, sk, cx
    for (i = 0; i < ids.length && i < 2; i++) {
      sk = skillById(ids[i])
      cx = G.CM0 + i * (G.CARD_W + G.CARD_GAP)
      drawEvadeCard(g, font, mx, my, pushClick, st, sk, cx, G.CARD_Y, G.CARD_W, G.CARD_H)
    }
  }

  // ══════════════════════════════════════════════════════════════
  // 9-2. 회피 안내 패널 · Lv.1~5 성장표 (빈 트리 격자 자리 — 회피만 노출)
  // ══════════════════════════════════════════════════════════════
  function drawEvadeInfo(g, font, st, mx, my) {
    var x = G.CM0, w = G.CM1 - G.CM0, y = G.STATUS_Y, h = G.STATUS_H
    if (!txNine(g, 'panelSoft', x, y, w, h)) {
      fillRoundRect(g, x, y, w, h, 16, argb(11, 255, 255, 255))
      ringRoundRect(g, x, y, w, h, 16, 1, argb(36, 255, 255, 255))
    }
    var ids = evadePairIds()
    var chosenCommitted = '', chosenPending = ''
    var i, id
    for (i = 0; i < ids.length; i++) {
      id = String(ids[i] || '')
      if (invLv(id) > 0) chosenCommitted = id
      else if (lvOf(id) > 0) chosenPending = id
    }
    var head = '', hcol = PURE
    if (chosenCommitted) {
      head = '선택 완료 — ' + skillName(chosenCommitted) + ' · ' + withTopicParticle(skillName(evadeCounterpartId(chosenCommitted))) + ' 잠겨 있어요'
      hcol = EMERALD_HI
    } else if (chosenPending) {
      head = '미리 선택: ' + skillName(chosenPending) + ' · [적용]을 눌러 확정하세요'
      hcol = EMERALD_HI
    } else {
      head = 'Lv.1 회피 스킬을 골라 주세요 — [구르기] 또는 [스텝]'
      hcol = PURE
    }
    txIcon(g, chosenCommitted || chosenPending ? 'check' : 'info', x + 26, y + 24, 15, hcol, 0.95)
    textFitL(g, font, head, x + 42, y + 24, 14.5, w - 42 - 22, hcol, false, 0.74)
    textFitL(g, font, '· 하나만 배울 수 있어요 · 바꾸려면 [스킬 초기화] 후 다시 선택', x + 22, y + 49, 12,
      w - 44, tone(176, 184, 197, 0.9), false, 0.74)
    textFitL(g, font, '· 카드 [장착] 또는 오른쪽 슬롯 클릭 → 스킬 선택 → [키 지정]', x + 22, y + 67, 12,
      w - 44, tone(176, 184, 197, 0.9), false, 0.74)
    var line4 = '· RRPG 차원에서 지정 키로 발동 · 스킬 초기화 시 슬롯·단축키도 비워져요'
    var col4 = tone(122, 131, 146, 0.95)
    if (evadeNotice && nowMs() < evadeNoticeUntil) {
      line4 = '· ' + evadeNotice
      col4 = evadeNoticeOk ? EMERALD_HI : RED
    }
    textFitL(g, font, line4, x + 22, y + 85, 12, w - 44, col4, false, 0.74)
  }

  function drawGrowthPanel(g, font, st) {
    var x = G.CM0, y = G.GROW_Y, w = G.CM1 - G.CM0, h = G.GROW_H
    if (!txNine(g, 'panelSoft', x, y, w, h)) {
      fillRoundRect(g, x, y, w, h, 16, argb(11, 255, 255, 255))
      ringRoundRect(g, x, y, w, h, 16, 1, argb(36, 255, 255, 255))
    }
    txIcon(g, 'caretRight', x + 24, y + 24, 12, GOLD_HI, 0.9)
    textL(g, font, 'Lv.1~5 성장표', x + 36, y + 24, 14.5, tone(255, 228, 165, 0.95), false)
    var tw0 = twOf(font, 'Lv.1~5 성장표', 14.5)
    textFitL(g, font, '스킬 레벨을 올릴 때마다 이동 거리·무적이 늘고 쿨타임이 줄어요 · 최대 Lv.' + maxSkillLv(),
      x + 36 + tw0 + 14, y + 25, 11.5, w - 36 - tw0 - 14 - 22, tone(176, 184, 197, 0.9), false, 0.74)
    var ids = evadePairIds()
    var colW = (w - 48 - 16) / 2.0
    var maxLv = maxSkillLv()
    var ci
    for (ci = 0; ci < ids.length && ci < 2; ci++) {
      var sk = skillById(ids[ci])
      if (!sk) continue
      var x0 = x + 24 + ci * (colW + 16)
      drawGrowthColumn(g, font, st, sk, x0, y, colW, maxLv)
    }
    // 가운데 구분선
    fillRect(g, x + w / 2, y + 44, 1, h - 60, argb(23, 255, 255, 255))
  }

  function drawGrowthColumn(g, font, st, sk, x0, y, colW, maxLv) {
    var id = String(sk.id)
    var baseLv = invLv(id)
    var curLv = lvOf(id)
    var changed = curLv !== baseLv
    var lockId = evadeLockedBy(sk)
    var locked = !!lockId && baseLv === 0 && !changed
    var isRoll = (id === 'evade_roll')
    // 열 머리 — 아이콘 + 이름 + 현재 상태
    txGlow(g, x0 + 10, y + 57, 36, 36, locked ? FAINT : EMERALD, 0.28)
    drawSkillGlyph(g, sk, x0 + 10, y + 57, 18, locked ? PURE : EMERALD_HI, locked ? 0.4 : 1.0)
    textL(g, font, String(sk.name || ''), x0 + 26, y + 57, 14, locked ? tone(122, 131, 146, 0.8) : PURE, false)
    var stTxt = ''
    var stCol = tone(122, 131, 146, 0.92)
    if (locked) { stTxt = '잠김 — ' + skillName(lockId) + ' 선택 중'; stCol = tone(255, 107, 99, 0.9) }
    else if (changed) { stTxt = '미리 Lv.' + baseLv + '→' + curLv; stCol = argb(255, 153, 246, 228) }
    else if (baseLv > 0) { stTxt = 'Lv.' + baseLv + ' / ' + maxLv; stCol = tone(255, 228, 165, 0.95) }
    else { stTxt = '미투자 · Lv.1 기준'; stCol = tone(122, 131, 146, 0.92) }
    textFitR(g, font, stTxt, x0 + colW - 8, y + 57, 11.5, colW - 70, stCol, false, 0.74)
    // 표 머리
    var heads = ['Lv', '이동 거리', '무적', '쿨타임', '마나']
    var offs = [10, 62, 168, 256, 348]
    var hi
    for (hi = 0; hi < heads.length; hi++) {
      textL(g, font, heads[hi], x0 + offs[hi], y + 82, 10.5, tone(122, 131, 146, 0.95), false)
    }
    fillRect(g, x0, y + 92, colW - 8, 1, argb(20, 255, 255, 255))
    // Lv.1~5 행
    var lv, ry, eff
    for (lv = 1; lv <= maxLv; lv++) {
      ry = y + 110 + (lv - 1) * 29
      var isCur = (lv === curLv) && curLv > 0
      var isBase = (lv === baseLv) && baseLv > 0
      if (isCur) {
        fillRoundRect(g, x0 - 6, ry - 12, colW - 2, 24, 8, argb(26, 52, 211, 153))
        ringRoundRect(g, x0 - 6, ry - 12, colW - 2, 24, 8, 1, argb(115, 110, 231, 183))
      } else if (isBase) {
        fillRoundRect(g, x0 - 6, ry - 12, colW - 2, 24, 8, argb(18, 240, 200, 122))
        ringRoundRect(g, x0 - 6, ry - 12, colW - 2, 24, 8, 1, argb(70, 240, 200, 122))
      }
      eff = atLevelOf(sk, lv)
      var dv = Number(eff.evadeDist) || Number(sk.evadeDist) || 0
      var iv = Number(eff.iframeTicks) || Number(sk.iframeTicks) || 1
      var cv = fmtEvadeCd(eff, sk)
      var cLv = locked ? tone(122, 131, 146, 0.55) : (isCur ? argb(255, 153, 246, 228) : (isBase ? tone(255, 228, 165, 1.0) : tone(245, 247, 250, 0.88)))
      var cVal = locked ? tone(122, 131, 146, 0.5) : (isCur ? PURE : tone(245, 247, 250, 0.82))
      textL(g, font, 'Lv.' + lv, x0 + offs[0], ry, 12, cLv, false)
      textL(g, font, fmtEvadeDist(dv) + '칸', x0 + offs[1], ry, 12, cVal, false)
      textL(g, font, fmtEvadeSec(iv) + '초', x0 + offs[2], ry, 12, cVal, false)
      textL(g, font, cv + '초', x0 + offs[3], ry, 12, cVal, false)
      textL(g, font, String(Number(sk.manaCost) || 0), x0 + offs[4], ry, 12, cVal, false)
    }
  }

  // ══════════════════════════════════════════════════════════════
  // 9-3. 하단 '선택한 스킬' 상세 스트립
  // ══════════════════════════════════════════════════════════════
  function drawDetailStrip(g, font, st) {
    var CM0 = G.CM0, CM1 = G.CM1, y = G.DS_Y, h = G.DS_H, w = CM1 - CM0
    if (!txNine(g, 'panelGold', CM0, y, w, h)) {
      fillRoundRect(g, CM0, y, w, h, 16, argb(199, 19, 20, 24))
      ringRoundRect(g, CM0, y, w, h, 16, 1, argb(97, 240, 200, 122))
    }
    var sk = skillById(detailSkillId)
    if (!sk) {
      var ids = evadePairIds()
      sk = skillById(ids[0]) || null
      if (sk) detailSkillId = String(sk.id)
    }
    if (!sk) return
    var id = String(sk.id)
    var maxLv = maxSkillLv()
    var baseLv = invLv(id)
    var curLv = lvOf(id)
    var changed = curLv !== baseLv
    var lockId = evadeLockedBy(sk)
    var locked = !!lockId && baseLv === 0 && !changed
    var showLv = curLv > 0 ? curLv : 1
    var eNow = atLevelOf(sk, showLv)
    var dNow = Number(eNow.evadeDist) || Number(sk.evadeDist) || 0
    var iNow = Number(eNow.iframeTicks) || Number(sk.iframeTicks) || 1
    var cdNow = fmtEvadeCd(eNow, sk)
    // 아이콘 박스
    var ibX = CM0 + 12, ibY = y + 14
    fillRoundRect(g, ibX, ibY, 44, 44, 12, argb(41, 52, 211, 153))
    ringRoundRect(g, ibX, ibY, 44, 44, 12, 1, argb(140, 255, 228, 165))
    drawSkillGlyph(g, sk, ibX + 22, ibY + 22, 24, locked ? PURE : EMERALD_HI, locked ? 0.45 : 1.0)
    // 이름 + Lv
    var nmX = CM0 + 66
    textFitL(g, font, String(sk.name || ''), nmX, y + 24, 17, 120, locked ? tone(122, 131, 146, 0.8) : PURE, false, 0.74)
    var nmW = Math.min(twOf(font, String(sk.name || ''), 17), 120)
    textL(g, font, 'Lv.' + curLv + ' / ' + maxLv, nmX + nmW + 10, y + 25, 13, tone(255, 228, 165, 1.0), false)
    var jobId = st ? String(st.job || '') : ''
    var job = jobId ? rpgJob(jobId) : null
    var owner = (sk.tree === 'common') ? (job ? String(job.label) : '전 직업 공통') : treeLabel(sk.tree)
    textFitL(g, font, owner + ' · 해금 Lv.' + (Number(sk.unlock) || 1) + ' · 스킬당 최대 Lv.' + maxLv,
      nmX, y + 46, 11, CM0 + 258 - nmX, tone(176, 184, 197, 0.9), false, 0.74)
    // 구분선 1
    fillRect(g, CM0 + 264, y + 12, 1, h - 24, argb(51, 240, 200, 122))
    // 설명 블록 — 회피 스킬은 현재 레벨(미투자면 Lv.1) 수치로
    var dx = CM0 + 276
    var isEv = Number(sk.evadeDist) > 0
    var desc1 = isEv ? ('전방 ' + fmtEvadeDist(dNow) + '칸 ' + (id === 'evade_roll' ? '구르기' : '스텝') + ' · 무적 ' + fmtEvadeSec(iNow) + '초')
      : String(sk.effectShort || sk.effectLong || '')
    textFitL(g, font, desc1, dx, y + 22, 12.5, CM0 + 478 - dx,
      locked ? tone(122, 131, 146, 0.7) : tone(245, 247, 250, 0.92), false, 0.74)
    textFitL(g, font, '쿨타임 ' + cdNow + '초 · 마나 ' + (Number(sk.manaCost) || 0) + ' · 지정 키 발동', dx, y + 46, 11.5,
      CM0 + 478 - dx, tone(245, 247, 250, 0.95), false, 0.74)
    // 구분선 2
    fillRect(g, CM0 + 488, y + 12, 1, h - 24, argb(51, 240, 200, 122))
    // 현재 Lv 값
    var cx1 = CM0 + 500
    textL(g, font, '현재 Lv.' + curLv, cx1, y + 19, 10.5, tone(176, 184, 197, 0.9), false)
    var curVal = curLv > 0 ? ('전방 ' + fmtEvadeDist(dNow) + '칸 · 무적 ' + fmtEvadeSec(iNow) + '초 · 쿨 ' + cdNow + '초') : '미투자'
    textFitL(g, font, curVal, cx1, y + 45, 13.5, CM0 + 746 - cx1, locked ? tone(122, 131, 146, 0.7) : EMERALD_HI, false, 0.72)
    // 구분선 3
    fillRect(g, CM0 + 758, y + 12, 1, h - 24, argb(51, 240, 200, 122))
    // 다음 Lv 값 / 최대
    var cx2 = CM0 + 770
    var nxRoom = CM0 + 996 - cx2
    if (curLv >= maxLv) {
      textL(g, font, '최대 레벨 (Lv.' + maxLv + ')', cx2, y + 19, 10.5, tone(176, 184, 197, 0.9), false)
      textFitL(g, font, '최대 성장 달성', cx2, y + 45, 13.5, nxRoom, tone(255, 228, 165, 0.95), false, 0.72)
    } else {
      var nextLv = curLv + 1
      var eNx = atLevelOf(sk, nextLv)
      var dNx = Number(eNx.evadeDist) || dNow
      var iNx = Number(eNx.iframeTicks) || iNow
      var cdNx = fmtEvadeCd(eNx, sk)
      textL(g, font, '다음 Lv.' + nextLv, cx2, y + 19, 10.5, tone(176, 184, 197, 0.9), false)
      var nxVal = '전방 ' + fmtEvadeDist(dNx) + '칸 · 무적 ' + fmtEvadeSec(iNx) + '초 · 쿨 ' + cdNx + '초'
      textFitL(g, font, nxVal, cx2, y + 45, 13.5, nxRoom, locked ? tone(122, 131, 146, 0.6) : tone(110, 231, 183, 0.9), false, 0.72)
    }
  }

  // ══════════════════════════════════════════════════════════════
  // 9-4. 스킬 단축키 5칸 — 하단 가로 바 (HUD 스트립과 같은 문법)
  // ══════════════════════════════════════════════════════════════
  function drawSlotChip(g, font, mx, my, pushClick, st, slot, x, y, w, h) {
    var cap = (captureSlot === slot)
    var skId = slotSkill(slot)
    var sk = skId ? skillById(skId) : null
    var equipped = !!skId
    var keyLbl = slotKeyLabel(slot)
    var hasKey = !!keyLbl
    if (!txNine(g, equipped || cap ? 'chipOn' : 'chipOff', x, y, w, h)) {
      fillRoundRect(g, x, y, w, h, 14, equipped ? argb(14, 255, 255, 255) : argb(6, 255, 255, 255))
      ringRoundRect(g, x, y, w, h, 14, 1, equipped ? argb(77, 240, 200, 122) : argb(20, 255, 255, 255))
    }
    if (cap) ringRoundRect(g, x, y, w, h, 14, 1, argb(220, 110, 231, 183))
    // 슬롯 번호 배지
    fillRoundRect(g, x + 10, y + 7, 42, 18, 6, argb(equipped ? 43 : 13, 52, 211, 153))
    textC(g, font, '슬롯' + slot, x + 31, y + 16, 10, equipped ? EMERALD_HI : tone(122, 131, 146, 0.9), false)
    // 메인 영역(번호·이름) 클릭 → 장착 피커
    if (!cap && pushClick) pushClick(x + 2, y + 34, w - 4, h - 36, 'sk:pick:' + slot)
    if (!cap && pushClick) pushClick(x + 8, y + 4, 48, 24, 'sk:pick:' + slot)
    // 단축키 칸
    var kx = x + 58
    if (hasKey) {
      var kw = Math.max(30, twOf(font, keyLbl, 10) + 14)
      fillRoundRect(g, kx, y + 7, kw, 18, 6, argb(26, 255, 255, 255))
      ringRoundRect(g, kx, y + 7, kw, 18, 6, 1, argb(77, 255, 255, 255))
      textFitC(g, font, keyLbl, kx + kw / 2, y + 16, 10, kw - 8, tone(255, 255, 255, 0.96), false, 0.7)
      var clrX = kx + kw + 6
      var clrW = twOf(font, '해제', 9.5) + 10
      var clrHov = hit(mx, my, clrX - 3, y + 5, clrW, 22)
      textL(g, font, '해제', clrX, y + 16, 9.5, clrHov ? WHITE : tone(176, 184, 197, 0.85), false)
      if (pushClick) pushClick(clrX - 3, y + 5, clrW, 22, 'sk:keyclear:' + slot)
    } else {
      fillRoundRect(g, kx, y + 7, 34, 18, 6, argb(8, 255, 255, 255))
      textC(g, font, '없음', kx + 17, y + 16, 9.5, tone(122, 131, 146, 0.8), false)
    }
    // [키 지정]
    var abW = 44
    var abX = x + w - 10 - abW
    var abHov = hit(mx, my, abX, y + 6, abW, 19)
    fillRoundRect(g, abX, y + 6, abW, 19, 9.5, argb(abHov ? 56 : 41, 52, 211, 153))
    ringRoundRect(g, abX, y + 6, abW, 19, 9.5, 1, argb(abHov ? 190 : 128, 52, 211, 153))
    textC(g, font, '키 지정', abX + abW / 2, y + 15.5, 9.5, EMERALD_HI, false)
    if (pushClick) pushClick(abX, y + 6, abW, 19, 'sk:key:' + slot)
    fillRect(g, x + 10, y + 31, w - 20, 1, argb(18, 255, 255, 255))
    // 아래 줄
    if (cap) {
      var warn = (captureWarnSlot === slot && captureWarnUntil > nowMs())
      var prompt = warn ? '1·2 는 포션 전용 키라 지정할 수 없어요' : '키를 누르세요 (ESC 취소 · 우클릭 해제)'
      fillRoundRect(g, x + 6, y + 36, w - 12, 28, 8, CREAM)
      ringRoundRect(g, x + 6, y + 36, w - 12, 28, 8, 1, EMERALD)
      textFitC(g, font, prompt, x + w / 2, y + 50, 10.5, w - 20, warn ? RED : argb(255, 16, 120, 96), false, 0.56)
      return
    }
    if (equipped) {
      fillRoundRect(g, x + 10, y + 39, 24, 24, 7, argb(38, 52, 211, 153))
      ringRoundRect(g, x + 10, y + 39, 24, 24, 7, 1, argb(102, 52, 211, 153))
      if (sk) drawSkillGlyph(g, sk, x + 22, y + 51, 15, EMERALD_HI, 1.0)
      else txIcon(g, 'sparkle', x + 22, y + 51, 15, EMERALD_HI, 1.0)
      var nameTxt = sk ? String(sk.name) : String(skId)
      textFitL(g, font, nameTxt, x + 40, y + 50, 13, w - 40 - 46, PURE, false, 0.72)
      var ubW = 36
      var ubX = x + w - 10 - ubW
      var ubHov = hit(mx, my, ubX, y + 40, ubW, 22)
      textR(g, font, '비우기', x + w - 10, y + 50, 9.5, ubHov ? WHITE : tone(176, 184, 197, 0.85), false)
      if (pushClick) pushClick(ubX, y + 40, ubW, 22, 'sk:unequip:' + slot)
    } else {
      fillRoundRect(g, x + 10, y + 40, 16, 20, 6, argb(8, 255, 255, 255))
      txIcon(g, 'plus', x + 18, y + 50, 10, PURE, 0.4)
      textL(g, font, '빈 칸', x + 34, y + 50, 12.5, tone(122, 131, 146, 0.8), false)
    }
  }

  function drawShortcutBar(g, font, mx, my, pushClick, st) {
    var CM0 = G.CM0, CM1 = G.CM1, y = G.BAR_Y, h = G.BAR_H
    var n = ST.SLOT_COUNT || 5
    var gap = 8
    var cw = (CM1 - CM0 - gap * (n - 1)) / n
    var i
    for (i = 0; i < n; i++) {
      drawSlotChip(g, font, mx, my, pushClick, st, i + 1, CM0 + i * (cw + gap), y, cw, h)
    }
  }

  // ══════════════════════════════════════════════════════════════
  // 9-5. 마우스 호버 툴팁 — 회피 카드 / 피커 칸 위에서 최상단에 그린다
  // ══════════════════════════════════════════════════════════════
  var TT_W = 320
  function drawSkillTooltip(g, font, sk, st, ax, ay, aw, ah) {
    if (!sk) return
    var id = String(sk.id)
    var level = st ? (Number(st.level) || 1) : 1
    var unlocked = level >= (Number(sk.unlock) || 1) && treeAccessOf(sk, st)
    var baseLv = invLv(id)
    var curLv = lvOf(id)
    var changed = curLv !== baseLv
    var maxLv = maxSkillLv()
    var padX = 14, padY = 12
    var innerW = TT_W - padX * 2
    // 전체 설명 — effectLong (반복 꼬리 문구는 뺀다)
    var desc = String(sk.effectLong || sk.effectShort || sk.triggerLong || '')
    desc = desc.split(' · 스킬 레벨이 오를 때마다 피해·효과 +15%').join('')
    var cutCd = desc.indexOf(' · 쿨타임 ')
    if (cutCd >= 0) desc = desc.substring(0, cutCd)
    var dLines = wrapLinesEm(font, desc, innerW - 2, 11.5, 6)
    if (dLines.length > 6) dLines = dLines.slice(0, 6)
    // 상태 안내
    var notice = '', noticeCol = GOLD
    var jobOk = sk.common === true || String(sk.job || '') === String(st ? st.job : '') || (!!st && st.job === 'shaman' && sk.job === 'mage')
    if (!jobOk) { notice = '다른 직업 전용 스킬'; noticeCol = RED }
    else if (!treeAccessOf(sk, st)) { notice = '2차 스킬 — 전직 후 열림'; noticeCol = RED }
    else if (evadeLockedBy(sk) && baseLv === 0 && !changed) { notice = skillName(evadeCounterpartId(id)) + ' 선택 중 — 잠김 (스킬 초기화로 다시 선택)'; noticeCol = RED }
    else if (level < (Number(sk.unlock) || 1)) { notice = 'Lv.' + sk.unlock + ' 부터 해금'; noticeCol = RED }
    else if (sk.common === true && baseLv === 0 && !changed) { notice = '미투자 — 카드 클릭 또는 [+] 로 SP 1 투자 · 구르기/스텝 중 하나만'; noticeCol = GOLD }
    else if (baseLv === 0 && !changed) { notice = '미투자 — 카드 클릭 또는 [+] 로 SP 1 투자'; noticeCol = GOLD }
    else if (curLv >= maxLv) { notice = '최대 레벨 (Lv.' + maxLv + ')'; noticeCol = EMERALD_HI }
    var curEffLv = Math.max(1, curLv)
    var nextLine = ''
    if (unlocked && curLv < maxLv) nextLine = '다음 Lv.' + (curLv + 1) + ' · ' + previewText(sk, curLv, curLv + 1)
    var lineH = 15
    var h = padY + 20 + 16 + 8 + 1 + 8 + dLines.length * lineH + 4 + lineH + lineH + 2
    if (nextLine) h += lineH + 2
    if (notice) h += lineH + 2
    h += padY - 4
    if (h > 560) h = 560
    var tx = ax + aw + 10
    if (tx + TT_W > G.WIN_X + G.WIN_W - 8) tx = ax - TT_W - 10
    if (tx < 8) tx = 8
    var ty = ay + Math.floor((ah - h) / 2)
    if (ty + h > G.WIN_Y + G.WIN_H - 8) ty = G.WIN_Y + G.WIN_H - 8 - h
    if (ty < 8) ty = 8
    // 카드 (최상단 z-order)
    fillRoundRect(g, tx + 2, ty + 3, TT_W, h, 12, argb(110, 0, 0, 0))
    fillRoundRect(g, tx, ty, TT_W, h, 12, argb(244, 15, 17, 21))
    ringRoundRect(g, tx, ty, TT_W, h, 12, 1, argb(115, 240, 200, 122))
    fillRect(g, tx + 10, ty + 1, TT_W - 20, 1, argb(40, 255, 255, 255))
    var cy = ty + padY
    // 제목 + 현재/미리 찍은 레벨
    textFitL(g, font, String(sk.name || id), tx + padX, cy + 7, 14.5, innerW - 92, PURE, false, 0.74)
    var lvTxt = '', lvCol = FAINT
    if (!unlocked) { lvTxt = 'Lv.' + sk.unlock + ' 잠김'; lvCol = RED }
    else if (changed) { lvTxt = 'Lv.' + baseLv + '→' + curLv + ' / ' + maxLv; lvCol = argb(255, 153, 246, 228) }
    else if (baseLv > 0) { lvTxt = 'Lv.' + baseLv + ' / ' + maxLv; lvCol = tone(255, 228, 165, 0.95) }
    else { lvTxt = '미투자'; lvCol = tone(122, 131, 146, 0.95) }
    textR(g, font, lvTxt, tx + TT_W - padX, cy + 7, 12, lvCol, false)
    cy += 20
    textFitL(g, font, treeLabel(sk.tree) + ' · 해금 Lv.' + sk.unlock + ' · 스킬당 최대 Lv.' + maxLv, tx + padX, cy + 4, 10.5, innerW,
      tone(122, 131, 146, 0.95), false, 0.72)
    cy += 16
    fillRect(g, tx + padX, cy, innerW, 1, argb(26, 255, 255, 255))
    cy += 8
    // 설명
    var i
    for (i = 0; i < dLines.length; i++) {
      textFitL(g, font, dLines[i], tx + padX, cy + 5, 11.5, innerW, tone(176, 184, 197, 0.94), false, 0.7)
      cy += lineH
    }
    cy += 4
    // 쿨타임 · 마나 · 현재 계수/피해/지속/감소
    var manaTxt = Number(sk.manaCost) > 0 ? ('마나 ' + sk.manaCost) : '마나 없음'
    var cdShowEff = atLevelOf(sk, curEffLv)
    textFitL(g, font, '쿨타임 ' + fmtEvadeCd(cdShowEff, sk) + '초 · ' + manaTxt + ' · 지정 키 발동', tx + padX, cy + 5, 11.5, innerW,
      tone(245, 247, 250, 0.95), false, 0.72)
    cy += lineH + 1
    if (changed) {
      var chTxt = baseLv >= 1 ? previewText(sk, baseLv, curLv) : effectValueText(sk, curEffLv)
      textFitL(g, font, '미리 찍음 Lv.' + curLv + ' · ' + chTxt, tx + padX, cy + 5, 11.5, innerW, argb(255, 153, 246, 228), false, 0.72)
    } else if (baseLv > 0) {
      textFitL(g, font, '현재 Lv.' + baseLv + ' · ' + effectValueText(sk, baseLv), tx + padX, cy + 5, 11.5, innerW, EMERALD_HI, false, 0.72)
    } else {
      textFitL(g, font, 'Lv.1 기준 · ' + effectValueText(sk, 1), tx + padX, cy + 5, 11.5, innerW, tone(176, 184, 197, 0.94), false, 0.72)
    }
    cy += lineH + 1
    if (nextLine) {
      textFitL(g, font, nextLine, tx + padX, cy + 5, 11.5, innerW, tone(110, 231, 183, 0.92), false, 0.72)
      cy += lineH + 2
    }
    if (notice) {
      textFitL(g, font, notice, tx + padX, cy + 5, 11.5, innerW, noticeCol, false, 0.7)
      cy += lineH + 2
    }
  }

  // ══════════════════════════════════════════════════════════════
  // 9-6. 슬롯 장착 피커 팝업 — 슬롯 칩을 클릭하면 열리는 보유 스킬 격자
  // ══════════════════════════════════════════════════════════════
  function drawPicker(g, font, st, mx, my, pushClick) {
    var slot = pickerSlot
    var owned = ownedSkillList(st)
    var PW = 620
    var cols = 4, rowsMax = 6
    var cw = 140, chh = 34, cgx = 6, cgy = 4
    var rowsN = Math.max(1, Math.min(rowsMax, Math.ceil(owned.length / cols)))
    var gridH = rowsN * chh + (rowsN - 1) * cgy
    var PH = 44 + gridH + 60
    var PXm = G.WIN_X + Math.round((G.WIN_W - PW) / 2)
    var PYm = G.WIN_Y + Math.round((G.WIN_H - PH) / 2)
    fillRect(g, G.WIN_X, G.WIN_Y, G.WIN_W, G.WIN_H, SHADOW_RGBA)
    // 바깥 클릭 → 닫기 (창 전체가 바깥 영역)
    if (pushClick) pushClick(0, 0, GW, GH, 'sk:pickclose')
    if (!txNine(g, 'panelGold', PXm, PYm, PW, PH)) {
      fillRoundRect(g, PXm, PYm, PW, PH, 16, argb(248, 17, 19, 23))
      ringRoundRect(g, PXm, PYm, PW, PH, 16, 1, argb(150, 240, 200, 122))
    }
    if (pushClick) pushClick(PXm, PYm, PW, PH, 'sk:noop')
    textL(g, font, '슬롯 ' + slot + ' · 장착할 스킬 선택', PXm + 18, PYm + 22, 15, PURE, false)
    textR(g, font, '보유 스킬 ' + owned.length + '개', PXm + PW - 18, PYm + 22, 12, EMERALD_HI, false)
    fillRect(g, PXm + 16, PYm + 34, PW - 32, 1, argb(26, 255, 255, 255))
    var gx0 = PXm + 16, gy0 = PYm + 44
    var curSlotSkill = slotSkill(slot)
    var pickerHoverSk = null
    var pickerHoverAnchor = null
    if (!owned.length) {
      textC(g, font, 'SP로 스킬을 먼저 배워 주세요', PXm + PW / 2, gy0 + Math.floor(gridH / 2), 13, tone(176, 184, 197, 0.9), false)
    }
    var i
    for (i = 0; i < owned.length && i < cols * rowsMax; i++) {
      var sk = owned[i]
      var r = Math.floor(i / cols)
      var c = i % cols
      var cx2 = gx0 + c * (cw + cgx)
      var cy2 = gy0 + r * (chh + cgy)
      var id = String(sk.id)
      var hov = hit(mx, my, cx2, cy2, cw, chh)
      var isCur = curSlotSkill === id
      var atSlot = 0
      try { atSlot = ST.slotOfSkill ? Number(ST.slotOfSkill(id)) || 0 : 0 } catch (eSl2) { atSlot = 0 }
      if (hov) { pickerHoverSk = sk; pickerHoverAnchor = { x: cx2, y: cy2, w: cw, h: chh } }
      fillRoundRect(g, cx2, cy2, cw, chh, 8, isCur ? argb(36, 52, 211, 153) : (hov ? argb(23, 255, 255, 255) : argb(11, 255, 255, 255)))
      ringRoundRect(g, cx2, cy2, cw, chh, 8, 1, isCur ? argb(178, 110, 231, 183) : (hov ? argb(153, 240, 200, 122) : argb(31, 255, 255, 255)))
      txGlow(g, cx2 + 17, cy2 + 17, 28, 28, isCur ? EMERALD : FAINT, isCur ? 0.35 : 0.18)
      drawSkillGlyph(g, sk, cx2 + 17, cy2 + 17, 18, isCur ? EMERALD_HI : PURE, isCur ? 1.0 : 0.8)
      var nameMax = cw - 30 - (atSlot > 0 ? 20 : 8)
      textFitL(g, font, String(sk.name || id), cx2 + 30, cy2 + 17, 12, nameMax, isCur ? argb(255, 153, 246, 228) : PURE, false, 0.66)
      if (atSlot > 0) {
        fillRoundRect(g, cx2 + cw - 20, cy2 + 8, 14, 18, 5, atSlot === slot ? argb(242, 52, 211, 153) : argb(23, 255, 255, 255))
        textC(g, font, String(atSlot), cx2 + cw - 13, cy2 + 17, 10, atSlot === slot ? DARK_TXT : tone(245, 247, 250, 0.9), false)
      }
      if (pushClick) pushClick(cx2, cy2, cw, chh, 'sk:pickequip:' + slot + ':' + id)
    }
    // 아래 안내 + [비우기] [닫기]
    fillRect(g, PXm + 16, PYm + PH - 42, PW - 32, 1, argb(26, 255, 255, 255))
    var bW = 84, bH = 26, bY = PYm + PH - 34
    var canClear = !!curSlotSkill
    var clX = PXm + PW - 18 - bW * 2 - 8
    var ncX = PXm + PW - 18 - bW
    var clHov = canClear && hit(mx, my, clX, bY, bW, bH)
    var ncHov = hit(mx, my, ncX, bY, bW, bH)
    if (!txNine(g, canClear ? 'btnGhost' : 'btnDim', clX, bY, bW, bH)) {
      fillRoundRect(g, clX, bY, bW, bH, 13, canClear ? argb(15, 255, 255, 255) : argb(8, 255, 255, 255))
    }
    if (clHov) ringRoundRect(g, clX, bY, bW, bH, 13, 1, argb(150, 255, 255, 255))
    textC(g, font, '비우기', clX + bW / 2, bY + 13, 12.5, canClear ? tone(245, 247, 250, 0.95) : tone(122, 131, 146, 0.8), false)
    if (canClear && pushClick) pushClick(clX, bY, bW, bH, 'sk:pickclear:' + slot)
    if (!txNine(g, 'btnPrimary', ncX, bY, bW, bH)) fillRoundRect(g, ncX, bY, bW, bH, 13, EMERALD)
    if (ncHov) ringRoundRect(g, ncX, bY, bW, bH, 13, 1, argb(170, 255, 255, 255))
    textC(g, font, '닫기', ncX + bW / 2, bY + 13, 12.5, DARK_TXT, false)
    if (pushClick) pushClick(ncX, bY, bW, bH, 'sk:pickclose')
    var hintW = clX - (PXm + 18) - 10
    if (hintW > 40) {
      textFitL(g, font, '아이콘 클릭 → 이 슬롯에 장착 · ESC/바깥 클릭 닫기', PXm + 18, bY + 13, 11, hintW,
        tone(122, 131, 146, 0.95), false, 0.7)
    }
    if (pickerHoverSk) drawSkillTooltip(g, font, pickerHoverSk, st, pickerHoverAnchor.x, pickerHoverAnchor.y, pickerHoverAnchor.w, pickerHoverAnchor.h)
  }

  // ══════════════════════════════════════════════════════════════
  // 9-7. [적용] 2단계 확인 모달 — 여기서 [적용 확인] 을 눌러야 skilltab:batch 로 전송한다
  // ══════════════════════════════════════════════════════════════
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
    var BWm = 640, BHm = 310
    var BXm = G.WIN_X + Math.round((G.WIN_W - BWm) / 2)
    var BYm = G.WIN_Y + Math.round((G.WIN_H - BHm) / 2)
    fillRect(g, G.WIN_X, G.WIN_Y, G.WIN_W, G.WIN_H, SHADOW_RGBA)
    if (!txNine(g, 'panelGold', BXm, BYm, BWm, BHm)) {
      fillRoundRect(g, BXm, BYm, BWm, BHm, 16, argb(248, 17, 19, 23))
      ringRoundRect(g, BXm, BYm, BWm, BHm, 16, 1, argb(150, 240, 200, 122))
    }
    textL(g, font, '스킬 포인트 적용', BXm + 22, BYm + 26, 17, PURE, false)
    textR(g, font, '가용 SP ' + spAvailPreview(st) + ' / ' + spTotalNow(st), BXm + BWm - 22, BYm + 26, 12.5, EMERALD_HI, false)
    fillRect(g, BXm + 20, BYm + 44, BWm - 40, 1, argb(26, 255, 255, 255))
    textL(g, font, '아래 변경을 스킬 포인트(SP)에 한 번에 적용합니다.', BXm + 22, BYm + 64, 12.5, tone(176, 184, 197, 0.94), false)
    var i, ly
    for (i = 0; i < changes.length && i < 6; i++) {
      var c = changes[i]
      ly = BYm + 92 + i * 23
      var arrow = (c.from > 0 ? ('Lv.' + c.from) : '미투자') + ' → Lv.' + c.to
      textFitL(g, font, String(c.name) + '  ' + arrow, BXm + 26, ly, 12.5, BWm - 150, argb(255, 153, 246, 228), false, 0.74)
      textR(g, font, (c.to > c.from ? '+' : '') + (c.to - c.from) + ' SP', BXm + BWm - 24, ly, 12, tone(245, 247, 250, 0.92), false)
    }
    if (changes.length > 6) {
      textL(g, font, '… 외 ' + (changes.length - 6) + '개', BXm + 26, BYm + 92 + 6 * 23, 11.5, tone(122, 131, 146, 0.95), false)
    }
    var sumLine = '총 투자 ' + spInvestedNow() + ' → ' + spInvestedPreview() + ' SP · 가용 SP ' + spAvailNow(st) + ' → ' + spAvailPreview(st)
    textFitL(g, font, sumLine, BXm + 22, BYm + BHm - 96, 12.5, BWm - 44, PURE, false, 0.74)
    textFitL(g, font, '[적용 확인]을 누르면 확정됩니다 · 되돌리기는 [되돌리기]', BXm + 22, BYm + BHm - 72, 11.5, BWm - 44,
      tone(255, 228, 165, 0.92), false, 0.74)
    fillRect(g, BXm + 20, BYm + BHm - 54, BWm - 40, 1, argb(26, 255, 255, 255))
    var btnW = 104, btnH = 32, btnY = BYm + BHm - 44
    var cX = BXm + BWm - 22 - btnW * 2 - 10
    var oX = BXm + BWm - 22 - btnW
    var cHov = hit(mx, my, cX, btnY, btnW, btnH)
    var oHov = hit(mx, my, oX, btnY, btnW, btnH)
    if (!txNine(g, 'btnGhost', cX, btnY, btnW, btnH)) fillRoundRect(g, cX, btnY, btnW, btnH, 16, argb(15, 255, 255, 255))
    if (cHov) ringRoundRect(g, cX, btnY, btnW, btnH, 16, 1, argb(150, 255, 255, 255))
    textC(g, font, '취소', cX + btnW / 2, btnY + 16, 13.5, tone(245, 247, 250, 0.95), false)
    if (!txNine(g, 'btnPrimary', oX, btnY, btnW, btnH)) fillRoundRect(g, oX, btnY, btnW, btnH, 16, EMERALD)
    if (oHov) ringRoundRect(g, oX, btnY, btnW, btnH, 16, 1, argb(170, 255, 255, 255))
    textC(g, font, '적용 확인', oX + btnW / 2, btnY + 16, 13.5, DARK_TXT, false)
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
    var BWm = 600, BHm = 270
    var BXm = G.WIN_X + Math.round((G.WIN_W - BWm) / 2)
    var BYm = G.WIN_Y + Math.round((G.WIN_H - BHm) / 2)
    fillRect(g, G.WIN_X, G.WIN_Y, G.WIN_W, G.WIN_H, SHADOW_RGBA)
    if (!txNine(g, 'panelGold', BXm, BYm, BWm, BHm)) {
      fillRoundRect(g, BXm, BYm, BWm, BHm, 16, argb(248, 17, 19, 23))
      ringRoundRect(g, BXm, BYm, BWm, BHm, 16, 1, argb(150, 240, 200, 122))
    }
    textL(g, font, '스킬 초기화', BXm + 22, BYm + 26, 17, PURE, false)
    textR(g, font, '스킬 초기화권 ' + skTickets + '장', BXm + BWm - 22, BYm + 26, 12.5,
      skTickets > 0 ? tone(255, 228, 165, 0.95) : RED, false)
    fillRect(g, BXm + 20, BYm + 44, BWm - 40, 1, argb(26, 255, 255, 255))
    textL(g, font, '투자한 스킬과 스킬 포인트(SP)를 전액 환급합니다.', BXm + 22, BYm + 66, 12.5, tone(176, 184, 197, 0.94), false)
    textL(g, font, '장착한 스킬 단축키 슬롯 5칸도 함께 비워집니다.', BXm + 22, BYm + 88, 12.5, tone(176, 184, 197, 0.94), false)
    textL(g, font, '투자 SP ' + investedNow + ' · 장착 슬롯 ' + bound + '칸', BXm + 22, BYm + 114, 11.5, tone(122, 131, 146, 0.95), false)
    if (resetBusy) {
      textFitL(g, font, '스킬 초기화권을 확인하는 중…', BXm + 22, BYm + 144, 12.5, BWm - 44, tone(176, 184, 197, 0.94), false, 0.74)
    } else if (skTickets < 1) {
      textFitL(g, font, '스킬 초기화권이 없어요 (보유 0장)', BXm + 22, BYm + 144, 12.5, BWm - 44, RED, false, 0.74)
    } else if (!need) {
      textFitL(g, font, '초기화할 스킬이 없어요 (스킬 초기화권은 소모되지 않아요)', BXm + 22, BYm + 144, 12.5, BWm - 44, RED, false, 0.74)
    } else {
      textFitL(g, font, '스킬 초기화권 1장이 소모됩니다 · 되돌릴 수 없어요', BXm + 22, BYm + 144, 12.5, BWm - 44,
        tone(255, 228, 165, 0.95), false, 0.74)
    }
    fillRect(g, BXm + 20, BYm + BHm - 54, BWm - 40, 1, argb(26, 255, 255, 255))
    var btnW = 96, btnH = 32, btnY = BYm + BHm - 44
    var cX = BXm + BWm - 22 - btnW * 2 - 10
    var oX = BXm + BWm - 22 - btnW
    var cHov = hit(mx, my, cX, btnY, btnW, btnH)
    var oHov = can && hit(mx, my, oX, btnY, btnW, btnH)
    if (!txNine(g, 'btnGhost', cX, btnY, btnW, btnH)) fillRoundRect(g, cX, btnY, btnW, btnH, 16, argb(15, 255, 255, 255))
    if (cHov) ringRoundRect(g, cX, btnY, btnW, btnH, 16, 1, argb(150, 255, 255, 255))
    textC(g, font, '취소', cX + btnW / 2, btnY + 16, 13.5, tone(245, 247, 250, 0.95), false)
    if (can) {
      if (!txNine(g, 'btnPrimary', oX, btnY, btnW, btnH)) fillRoundRect(g, oX, btnY, btnW, btnH, 16, EMERALD)
      if (oHov) ringRoundRect(g, oX, btnY, btnW, btnH, 16, 1, argb(170, 255, 255, 255))
    } else {
      if (!txNine(g, 'btnDim', oX, btnY, btnW, btnH)) fillRoundRect(g, oX, btnY, btnW, btnH, 16, argb(8, 255, 255, 255))
    }
    textC(g, font, '초기화', oX + btnW / 2, btnY + 16, 13.5, can ? DARK_TXT : tone(122, 131, 146, 0.8), false)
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
        var sw = 0
        var sh = 0
        try { sw = Number(this.width) } catch (eW) { sw = 0 }
        try { sh = Number(this.height) } catch (eH) { sh = 0 }
        if (!sw || !sh) {
          try { sw = mc.getWindow().getGuiScaledWidth(); sh = mc.getWindow().getGuiScaledHeight() } catch (eW2) {}
        }
        if (!sw || !sh) return
        var L = layout(sw, sh)
        var k = L.k
        var vmx = (mx - L.ox) / k
        var vmy = (my - L.oy) / k
        try {
          g.pose().pushPose()
          g.pose().translate(L.ox, L.oy, 0)
          if (k !== 1) g.pose().scale(k, k, 1)
        } catch (ePose) {}

        try {
          hoverSkill = null
          hoverAnchor = null
          var st = rpgState()
          if (!st) rpgRequestSync(false)
          var modalOpen = confirmModalOpen || resetModalOpen || pickerSlot > 0
          var basePush = modalOpen ? function () {} : pushClick
          drawBackdrop(g)
          drawWindow(g)
          drawBrandPill(g, font)
          drawCloseBtn(g, font, vmx, vmy, basePush)
          drawLeftPanel(g, font, st, vmx, vmy, basePush)
          drawRightHeader(g, font, st)
          drawEvasionHeading(g, font)
          drawEvadeCards(g, font, vmx, vmy, basePush, st)
          drawEvadeInfo(g, font, st, vmx, vmy)
          drawGrowthPanel(g, font, st)
          drawDetailStrip(g, font, st)
          drawShortcutBar(g, font, vmx, vmy, basePush, st)
          drawFooter(g, font)
          if (pickerSlot > 0) drawPicker(g, font, st, vmx, vmy, pushClick)
          else if (confirmModalOpen) drawConfirmModal(g, font, st, vmx, vmy, pushClick)
          else if (resetModalOpen) drawSkillResetModal(g, font, st, vmx, vmy, pushClick)
          else if (hoverSkill && hoverAnchor) drawSkillTooltip(g, font, hoverSkill, st, hoverAnchor.x, hoverAnchor.y, hoverAnchor.w, hoverAnchor.h)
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
    viewTree = ''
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

  console.info(logTag + '클라 v4 준비 완료 (스킬 탭 SKL-C — 직업 엠블럼 메달리온 · Lv.1 회피 선택(구르기/스텝)만 노출 · Lv.1~5 성장표 · 선택한 스킬 상세 스트립 · 단축키 5칸 가로 바 · 호버 툴팁 · 슬롯 클릭 장착 피커)')
})()
