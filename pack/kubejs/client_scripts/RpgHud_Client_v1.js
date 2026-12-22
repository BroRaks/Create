// kubejs/client_scripts/RpgHud_Client_v1.js
// ⚔️ RRPG 전용 RPG HUD (v1 · 2026-12-22)
//   필요: startup_scripts/RpgJob_Shared_v1.js · RpgLevel_Shared_v1.js · RpgSkill_Shared_v1.js
//         (선택) startup_scripts/SkillTab_Shared_v1.js — 단축키 라벨용 SkillTabCore.bindingOfSkill
//         server_scripts/RpgCombatHud_Server_v1.js (rpg:hud_cd) · RpgLevel_Server_v1.js (rpg:state)
//
// ── 무엇을 하나 ──────────────────────────────────────────────────
//   1) RRPG 차원(kubejs:rrpg)에서만 바닐라 HUD 레이어 5종을 숨긴다.
//      RenderGuiLayerEvent$Pre(취소 가능) 에서
//        minecraft:player_health · armor_level · food_level · experience_bar · experience_level
//      만 취소한다. 핫바 · 크로스헤어 · 채팅 · 보스바 · 액션바 · 공기(물속)·탈것 체력은 유지.
//      생활 월드(RRPG 밖)에서는 아무 레이어도 취소하지 않는다 → 100% 기본 마인크래프트 UI.
//   2) 그 자리에 상용 RPG 느낌의 HUD 를 그린다 (RenderGuiEvent$Post · LOW).
//        · 좌측 아래: RPG 체력바(흡수 분량·피격 번쩍임·저체력 맥박) + 마나바(전 직업 · RRPG에서만)
//                     + 방어력 · 허기/포만감 소형 지표
//        · 핫바 바로 위(바닐라 경험치 바 자리): RPG 경험치 바 — Lv.X · EXP 현재 / 필요 (만렙 MAX)
//        · 우측 아래: 현재 직업 스킬 2종 슬롯(잠김 Lv.5 / 준비 / 쿨타임 숫자 / 마나 부족)
//                     + 키캡(스킬 탭에서 지정한 단축키 라벨 — SkillTabCore.bindingOfSkill · 없으면 빈 키캡)
//   ※ 기존 RpgSkill_Client_v1.js 의 마나 바는 이 파일로 통합했다(중복 표시 없음).
//   ※ 새 단축키는 없다. 생활 월드에서는 HUD 자체를 그리지 않는다.
//
//   Rhino 규칙: var 만 · 화살표 함수/템플릿 금지 · 8자리 색은 |0 · drawString 시그니처 명시 ·
//               블록 안 var 금지 · global 새 키 대입 금지.
(function () {
  var R = (typeof global !== 'undefined' && global) ? global.RpgLevel : null
  var S = (typeof global !== 'undefined' && global) ? global.RpgSkill : null
  var TAG = '[RPGHUD] '
  var DIM = (R && R.DIM) ? R.DIM : 'kubejs:rrpg'
  var MAX_LEVEL = (R && R.MAX_LEVEL) ? R.MAX_LEVEL : 100
  var CH_STATE = 'rpg:state'
  var CH_CD = 'rpg:hud_cd'

  // 숨기는 바닐라 GUI 레이어 — NeoForge 1.21.1 VanillaGuiLayers 실제 ID (javap 확인)
  var HIDE_LAYERS = {
    'minecraft:player_health': true,
    'minecraft:armor_level': true,
    'minecraft:food_level': true,
    'minecraft:experience_bar': true,
    'minecraft:experience_level': true
  }
  var LAYER_EVENT = 'net.neoforged.neoforge.client.event.RenderGuiLayerEvent$Pre'
  var POST_EVENT = 'net.neoforged.neoforge.client.event.RenderGuiEvent$Post'

  var mc = null
  try { mc = Java.loadClass('net.minecraft.client.Minecraft').getInstance() } catch (e0) { mc = null }
  if (!mc) { console.error(TAG + 'Minecraft 인스턴스를 얻지 못했습니다.'); return }

  var errOnce = {}
  function logOnce(key, err) {
    if (errOnce[key]) return
    errOnce[key] = true
    try { console.error(TAG + key + ' 오류: ' + err) } catch (e) {}
  }

  // ── 색 — RRPG 공용 팔레트(어두운 올리브 테두리 · 크림 글자 · 금색 강조) ──
  var C = {
    ink: (0xE0100D0B | 0),
    panel: (0xF21C1914 | 0),
    panelHi: (0xE62A2720 | 0),
    border: (0xFF8E9A5B | 0),
    borderHi: (0xFFDDE3A6 | 0),
    borderDk: (0xFF4E5632 | 0),
    cream: (0xFFF4F1EA | 0),
    creamDim: (0xFFC9C2B2 | 0),
    grey: (0xFFA8A294 | 0),
    greyDk: (0xFF6E685E | 0),
    gold: (0xFFF2C94C | 0),
    goldHi: (0xFFFFE58A | 0),
    goldDk: (0xFF9A7220 | 0),
    emerald: (0xFF35C97A | 0),
    emeraldHi: (0xFF8CF0B4 | 0),
    hpMain: (0xFFC9363B | 0),
    hpHi: (0xFFF26A62 | 0),
    hpLo: (0xFF7C1D22 | 0),
    hpLowMain: (0xFFE2583C | 0),
    hpLowHi: (0xFFFFA46B | 0),
    hpLowLo: (0xFF8E2A1E | 0),
    hpTrack: (0xFF26191A | 0),
    absorbMain: (0xFFE8C34A | 0),
    absorbHi: (0xFFFBE58A | 0),
    absorbLo: (0xFF9C7A1F | 0),
    mpMain: (0xFF2F66B0 | 0),
    mpHi: (0xFF74ADF2 | 0),
    mpLo: (0xFF1B3E6E | 0),
    mpLowMain: (0xFF7B5BA6 | 0),
    mpLowHi: (0xFFB49AE0 | 0),
    mpLowLo: (0xFF463262 | 0),
    mpTrack: (0xFF171C26 | 0),
    xpMain: (0xFFD9A13A | 0),
    xpHi: (0xFFF6D677 | 0),
    xpLo: (0xFF8F621F | 0),
    xpTrack: (0xFF231C17 | 0),
    white: (0xFFFFFFFF | 0),
    skyBlue: (0xFF9CC8FF | 0)
  }

  // ══════════════════════════════════════════════════════════════
  // 1) 클라 상태 — rpg:state(레벨·경험치·직업·마나) · rpg:hud_cd(스킬 쿨타임)
  // ══════════════════════════════════════════════════════════════
  var srvState = null   // { level, exp, need, job, mana, manaMax, at }
  var cdState = null    // { job, level, mana, manaMax, inRrpg, skills:[{id,until,cdMs}], at }
  var cdUntil = {}      // 스킬 id → 쿨타임 끝 시각(클라 Date.now 기준 ms)
  var flashUntil = {}   // 스킬 id → 방금 발동 번쩍임 끝 시각

  function dataNum(d, key, defVal) {
    if (!d) return defVal
    var v = NaN
    try { v = Number(d.getDouble(key)) } catch (e0) { v = NaN }
    if (isNaN(v)) { try { v = Number(d[key]) } catch (e1) { v = NaN } }
    if (isNaN(v)) { try { v = Number(d.getInt(key)) } catch (e2) { v = NaN } }
    return isNaN(v) ? defVal : v
  }
  function dataStr(d, key) {
    if (!d) return ''
    var s = ''
    try { s = String(d.getString(key) || '') } catch (e0) { s = '' }
    if (!s) { try { s = String(d[key] === undefined || d[key] === null ? '' : d[key]) } catch (e1) { s = '' } }
    if (s === 'null' || s === 'undefined') s = ''
    return s
  }
  function onStatePacket(event) {
    try {
      var d = null
      try { d = event.data } catch (e0) { return }
      var lv = Math.floor(dataNum(d, 'level', 1))
      if (!(lv >= 1)) lv = 1
      if (lv > MAX_LEVEL) lv = MAX_LEVEL
      srvState = {
        level: lv,
        exp: Math.max(0, Math.floor(dataNum(d, 'exp', 0))),
        need: Math.max(0, Math.floor(dataNum(d, 'need', 0))),
        job: dataStr(d, 'job'),
        mana: Math.max(0, dataNum(d, 'mana', 0)),
        manaMax: Math.max(0, dataNum(d, 'manaMax', 0)),
        at: Date.now()
      }
    } catch (e) { logOnce('state', e) }
  }
  function onCdPacket(event) {
    try {
      var d = null
      try { d = event.data } catch (e0) { return }
      var now = Date.now()
      var job = dataStr(d, 'job')
      var lv = Math.floor(dataNum(d, 'level', 1))
      if (!(lv >= 1)) lv = 1
      if (lv > MAX_LEVEL) lv = MAX_LEVEL
      var skills = []
      var nextUntil = {}
      var i, id, rem, cdms, until, old
      // 스킬 슬롯 5칸 (s0..s4) — 없는 칸은 "" 라 자연스럽게 건너뜁다
      for (i = 0; i < 5; i++) {
        id = dataStr(d, 's' + i)
        rem = dataNum(d, 's' + i + 'rem', 0)
        cdms = Math.max(1, dataNum(d, 's' + i + 'cd', 0))
        if (!id) continue
        until = rem > 0 ? now + rem : 0
        skills.push({ id: id, until: until, cdMs: cdms })
        nextUntil[id] = until
        old = cdUntil[id] || 0
        if (until > old + 300 && until > now) flashUntil[id] = now + 350
      }
      cdUntil = nextUntil
      cdState = {
        job: job,
        level: lv,
        mana: Math.max(0, dataNum(d, 'mana', 0)),
        manaMax: Math.max(0, dataNum(d, 'manaMax', 0)),
        inRrpg: dataNum(d, 'inRrpg', 0) !== 0,
        skills: skills,
        at: now
      }
    } catch (e) { logOnce('cd', e) }
  }
  try {
    NetworkEvents.dataReceived(CH_STATE, function (event) { onStatePacket(event) })
  } catch (eReg1) { console.error(TAG + ' rpg:state 등록 실패: ' + eReg1) }
  try {
    NetworkEvents.dataReceived(CH_CD, function (event) { onCdPacket(event) })
  } catch (eReg2) { console.error(TAG + ' rpg:hud_cd 등록 실패: ' + eReg2) }
  try {
    if (ClientEvents.loggedIn) {
      ClientEvents.loggedIn(function () {
        srvState = null
        cdState = null
        cdUntil = {}
        flashUntil = {}
        lastHp = -1
        hitFlashUntil = 0
        lastMana = -1
        manaFlashUntil = 0
      })
    }
  } catch (eReg3) {}

  function resolveState() {
    var lv = 1, exp = 0, need = 0, job = '', mana = 0, manaMax = 0
    if (srvState) {
      lv = srvState.level; exp = srvState.exp; need = srvState.need
      job = srvState.job; mana = srvState.mana; manaMax = srvState.manaMax
    }
    if (cdState && (!srvState || cdState.at >= srvState.at)) {
      job = cdState.job
      mana = cdState.mana
      manaMax = cdState.manaMax
      lv = cdState.level
    }
    var maxed = lv >= MAX_LEVEL
    if (maxed) { exp = 0; need = 0 }
    else if (!(need > 0)) {
      try { if (R && typeof R.expNeed === 'function') need = R.expNeed(lv) } catch (eN) { need = 0 }
      if (!(need > 0)) need = 80
    }
    return {
      level: lv, exp: Math.max(0, exp), need: need, job: String(job || ''),
      mana: Math.max(0, Math.floor(mana)), manaMax: Math.max(0, Math.floor(manaMax)),
      maxed: maxed
    }
  }

  // ══════════════════════════════════════════════════════════════
  // 2) 차원 · 화면 좌표 · 그리기 도우미
  // ══════════════════════════════════════════════════════════════
  var __dimCache = null // 파일별 차원 캐시 (global 대입은 클라 스크립트에서 크래시)
  function clientDimId() {
    var __now = Date.now()
    var __c = __dimCache
    if (__c && (__now - __c.at) < 250) return __c.id
    var out = ''
    try {
      var lv = mc.level
      if (lv) {
        try { out = String(lv.dimension().location()) } catch (e0) { out = '' }
        if (!out || out === 'undefined') {
          try { var d0 = lv.dimension; if (d0 !== undefined && d0 !== null) out = String(d0) } catch (e1) {}
        }
      }
    } catch (e2) {}
    if (out === 'undefined' || out === 'null') out = ''
    __dimCache = { id: out, at: __now }
    return out
  }
  function isRrpgClient() {
    var d = clientDimId()
    return !!d && d.indexOf(DIM) >= 0
  }
  function evGui(e) {
    try { if (e && typeof e.getGuiGraphics === 'function') return e.getGuiGraphics() } catch (x) {}
    try { if (e && e.guiGraphics) return e.guiGraphics } catch (x2) {}
    return null
  }
  function screenSize(g) {
    var sw = 0, sh = 0
    try {
      if (g && typeof g.guiWidth === 'function') { sw = Number(g.guiWidth()); sh = Number(g.guiHeight()) }
    } catch (e0) {}
    if (!(sw > 0) || !(sh > 0)) {
      try {
        var win = mc.getWindow()
        if (win) { sw = Number(win.getGuiScaledWidth()); sh = Number(win.getGuiScaledHeight()) }
      } catch (e1) {}
    }
    if (!(sw > 0)) sw = 480
    if (!(sh > 0)) sh = 270
    return { w: sw, h: sh }
  }
  var DRAW_STR_SIG = 'drawString(net.minecraft.client.gui.Font,java.lang.String,int,int,int,boolean)'
  function fillRect(g, x, y, w, h, col) {
    var ww = Math.round(Number(w) || 0)
    var hh = Math.round(Number(h) || 0)
    if (!(ww > 0) || !(hh > 0)) return
    try { g.fill(Math.round(x), Math.round(y), Math.round(x) + ww, Math.round(y) + hh, col | 0) } catch (e) {}
  }
  function drawStr(g, font, text, x, y, color, shadow) {
    var s = String(text === undefined || text === null ? '' : text)
    if (!s) return
    var x0 = Math.round(x), y0 = Math.round(y), sh = !!shadow
    try {
      if (typeof g[DRAW_STR_SIG] === 'function') { g[DRAW_STR_SIG](font, s, x0, y0, color | 0, sh); return }
    } catch (e0) {}
    try { g.drawString(font, s, x0, y0, color | 0, sh); return } catch (e1) {}
    try { g.drawString(font, s, x0, y0, color | 0) } catch (e2) {}
  }
  function drawCentered(g, font, text, cx, y, color, shadow) {
    var w = strWidth(font, text)
    drawStr(g, font, text, Math.round(cx - w / 2), y, color, shadow)
  }
  var widthCache = {}
  var widthCacheN = 0
  function strWidth(font, text) {
    var s = String(text === undefined || text === null ? '' : text)
    var v = widthCache[s]
    if (v !== undefined) return v
    var w = 0
    try { w = Number(font.width(s)) } catch (e) { w = s.length * 6 }
    if (!isFinite(w)) w = s.length * 6
    if (widthCacheN > 400) { widthCache = {}; widthCacheN = 0 }
    widthCache[s] = w
    widthCacheN++
    return w
  }
  function withAlpha(rgb, a) {
    var aa = Math.round(Number(a) || 0)
    if (aa < 0) aa = 0
    if (aa > 255) aa = 255
    return ((aa << 24) | (rgb & 0xFFFFFF)) | 0
  }
  function drawDiamond(g, cx, cy, r, color) {
    var x = Math.round(cx), y = Math.round(cy), rr = Math.round(Number(r) || 0)
    if (rr <= 0) { fillRect(g, x, y, 1, 1, color); return }
    var dy, half
    for (dy = -rr; dy <= rr; dy++) {
      half = rr - Math.abs(dy)
      fillRect(g, x - half, y + dy, half * 2 + 1, 1, color)
    }
  }
  function drawPix(g, rows, pal, x, y) {
    var r, c, ch, col, runCh, runStart
    for (r = 0; r < rows.length; r++) {
      var row = rows[r]
      runCh = null; runStart = 0
      for (c = 0; c <= row.length; c++) {
        ch = (c < row.length) ? row.charAt(c) : '.'
        if (ch !== runCh) {
          if (runCh !== null && runCh !== '.') {
            col = pal[runCh]
            if (col !== undefined) fillRect(g, x + runStart, y + r, c - runStart, 1, col)
          }
          runCh = ch; runStart = c
        }
      }
    }
  }

  // ── 8×8 소형 아이콘 (방어 · 허기) ───────────────────────────────
  var PIX_SHIELD = [
    '..oooo..',
    '.obbbbo.',
    'obaaaabo',
    'obaaaabo',
    '.obaaao.',
    '..obao..',
    '...oo...',
    '........'
  ]
  var PAL_SHIELD = { o: C.ink, a: (0xFFC9D4E0 | 0), b: C.white }
  var PIX_FOOD = [
    '..oooo..',
    '.obbaao.',
    'obaaaao.',
    'oaaao...',
    '.ooao...',
    '..oco...',
    '.oco....',
    '.oo.....'
  ]
  var PAL_FOOD = { o: C.ink, a: (0xFFD98A3A | 0), b: (0xFFF7C873 | 0), c: C.cream }

  // ── 12×12 스킬 아이콘 10종 ──────────────────────────────────────
  var ICONS = {
    shield_rush: {
      pal: { o: (0xFF14110E | 0), a: (0xFF4A78B8 | 0), b: (0xFF9CC8F0 | 0), c: (0xFFF2C94C | 0), d: (0xFF2B4569 | 0) },
      rows: [
        '............', '....oooo....', '...obbbbo...', '..obbbbbao..',
        '..obaaaabo..', '.obaaacaaao.', '.obaaacccao.', '.obaaacccao.',
        '.obdaaacado.', '..obdaaado..', '...obddoo...', '....oooo....'
      ]
    },
    whirl_slash: {
      pal: { o: (0xFF14110E | 0), a: (0xFFD98A3A | 0), b: (0xFFF7C873 | 0), c: (0xFFE5484D | 0), d: (0xFF8C4A1E | 0) },
      rows: [
        '....oooo....', '...obaaao...', '..obbaaaao..', '.obcaooaabo.',
        '.oboa..oaao.', 'obo..cc..oao', 'obo..cc..oao', '.oao..ao.ob.',
        '.obao..oabo.', '..oaaaoaao..', '...oaabbo...', '....oooo....'
      ]
    },
    backstab: {
      pal: { o: (0xFF14110E | 0), a: (0xFF8A6BB8 | 0), b: (0xFFC9B0EC | 0), c: (0xFFE5484D | 0), d: (0xFF4E3B6E | 0) },
      rows: [
        '..........oo', '.........obo', '........obao', '.......obao.',
        '......obao..', '.....obao...', '....obao....', '...ocao.....',
        '..ocoao.....', '.oocoo......', 'ocoo........', 'oo..........'
      ]
    },
    shadow_step: {
      pal: { o: (0xFF14110E | 0), a: (0xFF5B4B8A | 0), b: (0xFF9C8CE0 | 0), c: (0xFFF2C94C | 0), d: (0xFF241D3A | 0) },
      rows: [
        '....oooo....', '...obbbbo...', '..obaaaabo..', '.obaaaaaabo.',
        '.obaaooaabo.', '.oba.oo.abo.', '.obao..oabo.', '.obaaooaabo.',
        '..obaaaabo..', '...obbbbo...', '....oooo....', '............'
      ]
    },
    pierce_shot: {
      pal: { o: (0xFF14110E | 0), a: (0xFF4E9A5C | 0), b: (0xFFA6E0A8 | 0), c: (0xFFF2C94C | 0), d: (0xFF2C5C35 | 0) },
      rows: [
        '............', '............', '.......ooo..', '......obcbo.',
        'oooooobcaaoo', 'ocbcaabbbaao', 'ocbcaabbbaao', 'oooooobcaaoo',
        '......obcbo.', '.......ooo..', '............', '............'
      ]
    },
    multi_shot: {
      pal: { o: (0xFF14110E | 0), a: (0xFF4E9A5C | 0), b: (0xFFA6E0A8 | 0), c: (0xFFF2C94C | 0), d: (0xFF2C5C35 | 0) },
      rows: [
        '.....oo.....', '....obco....', '....obao....', '...ooboo....',
        '...obao..oo.', '.ooobao.obco', 'obcbaao.obao', 'obcbaaoobao.',
        'ocbcaaobao..', '.oooooao....', '....oo......', '............'
      ]
    },
    fireball: {
      pal: { o: (0xFF14110E | 0), a: (0xFFE2542E | 0), b: (0xFFFFC94C | 0), c: (0xFFFFF2B0 | 0), d: (0xFF8C2A16 | 0) },
      rows: [
        '.....oooo...', '....obaaao..', '...obabbbao.', '..obabbcbao.',
        '..obabbcbao.', '.obaabbbbaao', '.obaabbbbaao', '.obaaabbaaao',
        '..obaaaaao..', '...oaaaao...', '....oooo....', '............'
      ]
    },
    lightning: {
      pal: { o: (0xFF14110E | 0), a: (0xFFF2C94C | 0), b: (0xFFFFF2B0 | 0), c: (0xFF7FB2F0 | 0), d: (0xFF9A7220 | 0) },
      rows: [
        '......oooo..', '.....obbbao.', '....obbaao..', '...obbaao...',
        '..obbaaoo...', '.obbbbbbbao.', '.oaaaabbao..', '...obaaao...',
        '..obaaao....', '..obaao.....', '..oao.......', '..oo........'
      ]
    },
    heal_field: {
      pal: { o: (0xFF14110E | 0), a: (0xFF35C97A | 0), b: (0xFF8CF0B4 | 0), c: (0xFFF4F1EA | 0), d: (0xFF1E7A49 | 0) },
      rows: [
        '............', '....oooo....', '...obbbbo...', '..obbccbbo..',
        '.oobcccccbo.', '.oaaccccaa..', '.oaaccccaa..', '..oacccao...',
        '...oacoa....', '..oo.o.oo...', '.oaoo.ooao..', '..oo...oo...'
      ]
    },
    barrier: {
      pal: { o: (0xFF14110E | 0), a: (0xFF3FA9B8 | 0), b: (0xFF9CE8F0 | 0), c: (0xFFF2C94C | 0), d: (0xFF1F5C66 | 0) },
      rows: [
        '....oooo....', '..oobbbboo..', '.obbaaaabbo.', '.obaaaaaabo.',
        'obaaaccaaaao', 'obaaacacaaao', 'obaaaaaaaaao', '.obaaaaaabo.',
        '.odaaaaaado.', '..odaaaado..', '...oddddo...', '....oooo....'
      ]
    },
    // ── 상위 스킬 15종 아이콘 (2026-12-22) ──
    earth_shatter: {
      pal: { o: (0xFF14110E | 0), a: (0xFFD98A3A | 0), b: (0xFFF7C873 | 0), c: (0xFFFFF2B0 | 0) },
      rows: [
        '.....o......', '....obo.....', '....obo.....', '.oo.obo.oo..',
        'obboabaobbo.', '.obbbbbbbo..', '..oobbboo...', '...oaaao....',
        '..ooccccoo..', '.occaaaccco.', '..ooaaaooo..', '...oaaao....'
      ]
    },
    iron_roar: {
      pal: { o: (0xFF14110E | 0), a: (0xFFF2C94C | 0), b: (0xFFFFF2B0 | 0), c: (0xFFF7C873 | 0) },
      rows: [
        '....oooo....', '..ooaaaaoo..', '.oaaooooaao.', '.oaobbbboao.',
        'oaoboccoboao', 'oaobcoocboao', 'oaobcoocboao', 'oaoboccoboao',
        '.oaobbbboao.', '.oaaooooaao.', '..ooaaaaoo..', '....oooo....'
      ]
    },
    lava_cleave: {
      pal: { o: (0xFF14110E | 0), a: (0xFFE2542E | 0), b: (0xFFFFF2B0 | 0), c: (0xFFE5484D | 0) },
      rows: [
        '.........oao', '........oaba', '.......oabao', '......oabaoc',
        '.....oabaoco', '....oabaoco.', '...oabaoco..', '..oabaoco...',
        '.oabaoco....', 'oabaoco.....', 'abaoco......', 'oaoco.......'
      ]
    },
    venom_flurry: {
      pal: { o: (0xFF14110E | 0), a: (0xFFE5484D | 0), b: (0xFFB44CE0 | 0), c: (0xFF8CF0B4 | 0) },
      rows: [
        '......o.....', '.....oco....', '....o.oco...', '...obo.oco..',
        '.o..obo.oco.', 'oao..obo.oco', '.oao..obo.oc', '..oao..obo.o',
        '...oao..obo.', '....oao..o..', '.....oao....', '......o.....'
      ]
    },
    smoke_veil: {
      pal: { o: (0xFF14110E | 0), a: (0xFF6C55B8 | 0), b: (0xFFB8A0F0 | 0), c: (0xFFF04CC8 | 0), d: (0xFF3A3350 | 0) },
      rows: [
        '............', '............', '......ooo...', '....ooaaao..',
        '...odbaaaao.', '..odbbbaaao.', '.odddbdcaao.', '..odddddbo..',
        '...oadddo...', '....oooo....', '............', '............'
      ]
    },
    abyss_exec: {
      pal: { o: (0xFF14110E | 0), a: (0xFFE5484D | 0), b: (0xFFB44CE0 | 0), c: (0xFFF4F1EA | 0) },
      rows: [
        '..o......o..', '.oao....obo.', 'oaaao..obbbo', '.oacaoobcbo.',
        '..oacabcbo..', '...oaccbo...', '...obccao...', '..obcbacao..',
        '.obcbooacao.', 'obbbo..oaaao', '.obo....oao.', '..o......o..'
      ]
    },
    gale_rain: {
      pal: { o: (0xFF14110E | 0), a: (0xFF2FB8C4 | 0), b: (0xFFA6F0E0 | 0), c: (0xFFF2C94C | 0) },
      rows: [
        '..o...o..o..', '.oao.obooco.', 'obao.obcocbo', '.oao.obooco.',
        '.oao.obooco.', '.oao.obooco.', '.oao.obooco.', '.oao.obooco.',
        '.obo.oaoobo.', '..o...o..o..', '............', '............'
      ]
    },
    vine_snare: {
      pal: { o: (0xFF14110E | 0), a: (0xFF4EBA6A | 0), b: (0xFFA6E0A8 | 0), c: (0xFFF2C94C | 0) },
      rows: [
        '.....oo.....', '...oocaoo...', '..oaaooaao..', '.oaoobbooao.',
        '.oaobooboao.', 'oaobo..oboco', 'ocobo..oboao', '.oaobooboao.',
        '.oaoobbooao.', '..oaaooaao..', '...ooacoo...', '.....oo.....'
      ]
    },
    star_meteor: {
      pal: { o: (0xFF14110E | 0), a: (0xFF2FB8C4 | 0), b: (0xFFF2C94C | 0), c: (0xFFA6F0E0 | 0) },
      rows: [
        '........o...', '.......obo..', '......obobo.', '.....obacobo',
        '.....oababo.', '....oaaabo..', '...oaaaco...', '..oaacco....',
        '.oaacco.....', 'oaacoo......', 'aaco........', 'oao.........'
      ]
    },
    frost_lance: {
      pal: { o: (0xFF14110E | 0), a: (0xFF4E9AE0 | 0), b: (0xFFBFEAFF | 0), c: (0xFF7FE0F0 | 0) },
      rows: [
        '........oo..', '.......ocbo.', '.......oabbo', '......oabaco',
        '.....oabaoo.', '....oabao...', '...oabao....', '.ooabao.....',
        'ocabao......', 'oacao.......', 'abao........', 'oao.........'
      ]
    },
    meteor_fall: {
      pal: { o: (0xFF14110E | 0), a: (0xFFE2542E | 0), b: (0xFFFFF2B0 | 0), c: (0xFFF2C94C | 0) },
      rows: [
        '.......ocoo.', '......ocooco', '.....ocoocoo', '....ocoocooa',
        '.....oocooao', '...ooooooao.', '..oaaaaoao..', '..oacbaoo...',
        '..oabbao....', '..oaaaao....', '...oooo.....', '............'
      ]
    },
    thunder_storm: {
      pal: { o: (0xFF14110E | 0), a: (0xFF8C70F0 | 0), b: (0xFF7FE0F0 | 0), c: (0xFFF4F1EA | 0) },
      rows: [
        '...o...o....', '..oao.oao.o.', '..oao.oaoobo', '.oao.oao.obo',
        '.oaaooaaobo.', '..oabooacbo.', '..obbooccbo.', '..obo.ocoobo',
        '.obbo.ocoobo', '.obo.occo.o.', '..o..oco....', '......o.....'
      ]
    },
    pure_talisman: {
      pal: { o: (0xFF14110E | 0), a: (0xFF40C09A | 0), b: (0xFFFFF2B0 | 0), c: (0xFFF2C94C | 0) },
      rows: [
        '............', '...ooooo....', '..oaaaaao...', '..oaaaaao...',
        '..oabcbao...', '..oacccao...', '..oabcbao...', '..oabbbao...',
        '..oaaaaao...', '..oaaaaao...', '...ooooo....', '............'
      ]
    },
    spirit_totem: {
      pal: { o: (0xFF14110E | 0), a: (0xFF40C09A | 0), b: (0xFFFFF2B0 | 0), c: (0xFF7FE0F0 | 0) },
      rows: [
        '.....o......', '....oco.....', '...oocoo....', '..oaaaaao...',
        '..oaoboao...', '..oaoboao...', '..oabcbao...', '..oaoboao...',
        '..oaoboao...', '..oaaaaao...', '...ooooo....', '............'
      ]
    },
    immortal_palace: {
      pal: { o: (0xFF14110E | 0), a: (0xFF40C09A | 0), b: (0xFFF2C94C | 0), c: (0xFFFFF2B0 | 0) },
      rows: [
        '....obbo....', '...oaaaao...', '..oaooooao..', '.oaooccooao.',
        'oaooccccooao', 'baoccccccoab', 'baoccccccoab', 'oaooccccooao',
        '.oaooccooao.', '..oaooooao..', '...oaaaao...', '....obbo....'
      ]
    }
  }
  function drawSkillIcon(g, id, x, y) {
    var key = String(id || '')
    var ic = ICONS[key]
    if (!ic) {
      // 2026-12-23: 자세 트리 스킬(_greatsword·_longbow·_dual·_tome·_fan)은 아이콘 표에 없다 —
      //   같은 계열 기본 스킬(baseId)의 아이콘을 그대로 쓴다(없으면 예전처럼 금색 다이아몬드).
      var base = key
      var sfx = ['_greatsword', '_longbow', '_dual', '_tome', '_fan']
      for (var si = 0; si < sfx.length; si++) {
        var sf = sfx[si]
        if (base.length > sf.length && base.substring(base.length - sf.length) === sf) { base = base.substring(0, base.length - sf.length); break }
      }
      ic = ICONS[base]
      if (!ic) {
        try {
          var SKd = (typeof global !== 'undefined' && global) ? global.RpgSkill : null
          if (SKd && typeof SKd.byId === 'function') {
            var sd = SKd.byId(key)
            if (sd && sd.baseId) ic = ICONS[String(sd.baseId)]
          }
        } catch (eIcon) {}
      }
    }
    if (!ic) {
      // 아이콘 정의가 없는 스킬은 금색 다이아몬드로 대신한다
      drawDiamond(g, x + 6, y + 6, 4, C.gold)
      return
    }
    drawPix(g, ic.rows, ic.pal, x, y)
  }

  // ══════════════════════════════════════════════════════════════
  // 3) 바닐라 HUD 레이어 숨김 (RRPG 차원에서만)
  // ══════════════════════════════════════════════════════════════
  function layerIdOf(name) {
    if (name === undefined || name === null) return ''
    var s = ''
    try { s = String(name) } catch (e0) { s = '' }
    if (!s || s === '[object Object]') {
      try { if (typeof name.toString === 'function') s = String(name.toString()) } catch (e1) {}
    }
    return s
  }
  function onLayerPre(event) {
    try {
      var id = layerIdOf(event.getName ? event.getName() : (event.name !== undefined ? event.name : null))
      if (!HIDE_LAYERS[id]) return
      if (!isRrpgClient()) return
      try { if (typeof event.setCanceled === 'function') event.setCanceled(true) } catch (eC) {}
    } catch (e) { logOnce('layer', e) }
  }
  function registerLayerHide() {
    try {
      NativeEvents.onEvent('LOWEST', LAYER_EVENT, function (event) { onLayerPre(event) })
      return true
    } catch (e1) {
      try {
        NativeEvents.onEvent(LAYER_EVENT, function (event) { onLayerPre(event) })
        return true
      } catch (e2) {
        console.error(TAG + ' RenderGuiLayerEvent$Pre 등록 실패: ' + e2)
        return false
      }
    }
  }
  registerLayerHide()

  // ══════════════════════════════════════════════════════════════
  // 4) HUD 그리기 — 체력 · 마나 · 경험치 · 지표 · 스킬 슬롯
  // ══════════════════════════════════════════════════════════════
  var PADX = 8
  var BOTTOM = 8

  // 막대 공통 — 1px 잉크 테두리 + 위/왼쪽 밝은 테두리 + 원형 트랙 + 채움(상단 하이라이트 · 하단 음영)
  function drawBar(g, x, y, w, h, ratio, mainCol, hiCol, loCol, trackCol, frameCol) {
    fillRect(g, x - 1, y - 1, w + 2, h + 2, C.ink)
    fillRect(g, x - 1, y - 1, w + 2, 1, frameCol)
    fillRect(g, x - 1, y + h, w + 2, 1, C.borderDk)
    fillRect(g, x - 1, y, 1, h, frameCol)
    fillRect(g, x + w, y, 1, h, C.borderDk)
    fillRect(g, x, y, w, h, trackCol)
    var r = Number(ratio)
    if (!isFinite(r)) r = 0
    if (r < 0) r = 0
    if (r > 1) r = 1
    var innerW = w - 2
    var fw = Math.round(innerW * r)
    if (fw > 0) {
      fillRect(g, x + 1, y + 1, fw, h - 2, mainCol)
      var hiH = h >= 10 ? 3 : 2
      if (hiH > h - 2) hiH = h - 2
      fillRect(g, x + 1, y + 1, fw, hiH, hiCol)
      if (h >= 6) fillRect(g, x + 1, y + h - 2, fw, 1, loCol)
      if (fw < innerW) fillRect(g, x + fw, y + 1, 1, h - 2, hiCol)
    }
    return fw
  }

  // 좌측 아래 체력바 — 흡수 분량(금색) · 피격 번쩍임(흰 테두리+흔들림) · 저체력 맥박
  var lastHp = -1
  var hitFlashUntil = 0
  function drawHpBar(g, font, x, y, w, h, hp, maxHp, absorb, now) {
    var ratio = maxHp > 0 ? hp / maxHp : 0
    if (ratio < 0) ratio = 0
    if (ratio > 1) ratio = 1
    var low = ratio <= 0.3
    var flashA = hitFlashUntil > now ? (hitFlashUntil - now) / 380 : 0
    if (flashA < 0) flashA = 0
    if (flashA > 1) flashA = 1
    var shake = 0
    if (flashA > 0) shake = Math.round(Math.sin(now / 16) * 1.3 * Math.min(1, flashA * 1.6))
    var bx = x + shake
    var main = low ? C.hpLowMain : C.hpMain
    var hi = low ? C.hpLowHi : C.hpHi
    var lo = low ? C.hpLowLo : C.hpLo
    var frame = C.border
    if (low) {
      var pulse = 0.5 + 0.5 * Math.sin(now / 140)
      frame = withAlpha(0xFFE2583C, Math.round(150 + 100 * pulse))
    }
    drawBar(g, bx, y, w, h, ratio, main, hi, lo, C.hpTrack, frame)
    // 흡수 — 체력 오른쪽에 이어 금색으로 채운다
    if (absorb >= 0.5 && maxHp > 0) {
      var innerW = w - 2
      var startF = Math.min(1, Math.max(0, hp / maxHp))
      var absF = Math.min(1 - startF, absorb / maxHp)
      var ax = bx + 1 + Math.round(innerW * startF)
      var aw = Math.round(innerW * absF)
      if (aw > 0) {
        fillRect(g, ax, y + 1, aw, h - 2, C.absorbMain)
        fillRect(g, ax, y + 1, aw, 3, C.absorbHi)
        fillRect(g, ax, y + h - 2, aw, 1, C.absorbLo)
      }
    }
    // 피격 강조 — 흰 섬광 + 밝은 테두리 맥박
    if (flashA > 0) {
      fillRect(g, bx + 1, y + 1, w - 2, h - 2, withAlpha(0xFFFFFF, Math.round(flashA * 120)))
      var edge = withAlpha(0xFFFFD9C8, Math.round(flashA * 235))
      fillRect(g, bx - 2, y - 2, w + 4, 1, edge)
      fillRect(g, bx - 2, y + h + 1, w + 4, 1, edge)
      fillRect(g, bx - 2, y - 1, 1, h + 2, edge)
      fillRect(g, bx + w + 1, y - 1, 1, h + 2, edge)
    }
    // 글자
    var tx = bx + 5
    var ty = y + Math.round((h - 8) / 2)
    var hpTxt = 'HP ' + Math.max(0, Math.ceil(hp)) + ' / ' + Math.max(1, Math.ceil(maxHp))
    if (absorb >= 0.5) {
      drawStr(g, font, hpTxt, tx, ty, C.cream, true)
      var plusTxt = '+' + Math.ceil(absorb)
      var pw = strWidth(font, plusTxt)
      drawStr(g, font, plusTxt, bx + w - 5 - pw, ty, C.goldHi, true)
    } else {
      var tw = strWidth(font, hpTxt)
      drawStr(g, font, hpTxt, bx + Math.round((w - tw) / 2), ty, C.cream, true)
    }
  }

  // 좌측 아래 마나바 — 전 직업(manaMax > 0 · RRPG에서만) · 사용 직후 파란 번쩍임
  var lastMana = -1
  var manaFlashUntil = 0
  function drawManaBar(g, font, x, y, w, h, mana, manaMax, now) {
    var ratio = manaMax > 0 ? mana / manaMax : 0
    if (ratio < 0) ratio = 0
    if (ratio > 1) ratio = 1
    var low = ratio <= 0.2
    drawBar(g, x, y, w, h, ratio, low ? C.mpLowMain : C.mpMain, low ? C.mpLowHi : C.mpHi,
      low ? C.mpLowLo : C.mpLo, C.mpTrack, low ? C.mpLowHi : C.border)
    var flashA = manaFlashUntil > now ? (manaFlashUntil - now) / 320 : 0
    if (flashA > 0) {
      if (flashA > 1) flashA = 1
      fillRect(g, x + 1, y + 1, w - 2, h - 2, withAlpha(0xFF9CD0FF, Math.round(flashA * 110)))
      fillRect(g, x - 2, y - 2, w + 4, 1, withAlpha(0xFF9CD0FF, Math.round(flashA * 200)))
      fillRect(g, x - 2, y + h + 1, w + 4, 1, withAlpha(0xFF9CD0FF, Math.round(flashA * 200)))
    }
    var label = '마나 ' + Math.floor(Math.max(0, mana)) + ' / ' + Math.max(1, Math.floor(manaMax))
    var tw = strWidth(font, label)
    drawStr(g, font, label, x + Math.round((w - tw) / 2), y + Math.round((h - 8) / 2), C.cream, true)
  }

  // 핫바 위 RPG 경험치 바 — Lv.X · EXP 현재 / 필요 (만렙 MAX)
  function drawXpBar(g, font, x, y, w, h, st, now) {
    var ratio = 1
    if (!st.maxed) ratio = st.need > 0 ? st.exp / st.need : 0
    if (ratio < 0) ratio = 0
    if (ratio > 1) ratio = 1
    drawBar(g, x, y, w, h, ratio, C.xpMain, C.xpHi, C.xpLo, C.xpTrack, st.maxed ? C.goldHi : C.border)
    // 25% 눈금 3개
    var k, nx
    for (k = 1; k <= 3; k++) {
      nx = x + 1 + Math.round((w - 2) * k / 4)
      fillRect(g, nx, y + 1, 1, h - 2, (0x66000000 | 0))
    }
    // 채움 끝 반짝임
    if (!st.maxed && ratio > 0.02 && ratio < 0.995) {
      fillRect(g, x + Math.round((w - 2) * ratio), y, 1, h, C.goldHi)
    }
    var labelY = y - 11
    drawDiamond(g, x + 4, labelY + 4, 3, C.gold)
    drawStr(g, font, 'Lv.' + st.level, x + 10, labelY, C.goldHi, true)
    var expTxt = st.maxed ? 'MAX' : ('EXP ' + st.exp + ' / ' + st.need)
    var ew = strWidth(font, expTxt)
    drawStr(g, font, expTxt, x + w - ew, labelY, st.maxed ? C.goldHi : C.cream, true)
  }

  // 방어력 · 허기/포만감 소형 지표 (한 줄 칩)
  function chipWidth(font, label) {
    return 4 + 8 + 2 + strWidth(font, label) + 4
  }
  function drawChip(g, font, x, y, kind, label, satFrac) {
    var w = chipWidth(font, label)
    fillRect(g, x, y, w, 12, (0xD914120F | 0))
    fillRect(g, x, y, w, 1, C.border)
    fillRect(g, x, y + 11, w, 1, C.borderDk)
    fillRect(g, x, y, 1, 12, C.border)
    fillRect(g, x + w - 1, y, 1, 12, C.borderDk)
    if (kind === 'def') drawPix(g, PIX_SHIELD, PAL_SHIELD, x + 4, y + 2)
    else drawPix(g, PIX_FOOD, PAL_FOOD, x + 4, y + 2)
    drawStr(g, font, label, x + 14, y + 2, C.cream, true)
    // 허기 칩 아래 얇은 금색 선 = 포만감(0~20)
    if (kind === 'food' && satFrac !== undefined) {
      var innerW = w - 8
      var frac = Number(satFrac)
      if (!isFinite(frac)) frac = 0
      if (frac < 0) frac = 0
      if (frac > 1) frac = 1
      fillRect(g, x + 4, y + 10, innerW, 1, (0x88000000 | 0))
      if (frac > 0) fillRect(g, x + 4, y + 10, Math.max(1, Math.round(innerW * frac)), 1, C.gold)
    }
    return w
  }

  // ── 스킬 단축키 라벨 — SkillTabCore(startup_scripts/SkillTab_Shared_v1.js) 조회 ──
  //   스킬 탭에서 유저가 직접 지정한 단축키가 있으면 키캡에 짧게 표시한다.
  //   SkillTab 이 없거나 지정한 키가 없으면 빈 키캡 프레임만 둔다.
  function compactKeyLabel(label) {
    var s = String(label || '')
    if (!s) return ''
    if (s === '마우스 왼쪽') return 'M1'
    if (s === '마우스 오른쪽') return 'M2'
    if (s === '마우스 가운데') return 'M3'
    if (s === '마우스 4') return 'M4'
    if (s === '마우스 5') return 'M5'
    if (s.indexOf('마우스 ') === 0) return 'M' + s.substring(4)
    if (s === '스페이스') return 'SPC'
    if (s === 'L-Shift') return 'LSh'
    if (s === 'R-Shift') return 'RSh'
    if (s === 'L-Ctrl') return 'LCt'
    if (s === 'R-Ctrl') return 'RCt'
    if (s === 'L-Alt') return 'LAl'
    if (s === 'R-Alt') return 'RAl'
    if (s === 'Backspace') return 'BSp'
    if (s === 'PageUp') return 'PgU'
    if (s === 'PageDown') return 'PgD'
    if (s === 'CapsLock') return 'Cap'
    if (s === 'Delete') return 'Del'
    if (s === 'Insert') return 'Ins'
    if (s === 'Enter') return 'Ent'
    if (s.length > 4) return s.substring(0, 4)
    return s
  }
  function keycapLabelOf(skillId) {
    var T = (typeof global !== 'undefined' && global) ? global.SkillTabCore : null
    if (!T || typeof T.bindingOfSkill !== 'function') return ''
    var b = null
    try { b = T.bindingOfSkill(skillId) } catch (e0) { b = null }
    if (!b) return ''
    return compactKeyLabel(b.keyLabel)
  }
  // 2026-12-22 법사 스킬 선택(프라이밍) 상태 — RpgMageCast_Client 가 채우는 MC.cli.primedSkillOf() 를 읽는다.
  //   RpgMageCast 가 없는 QA 컨텍스트에서도 안전하게 null 을 돌려준다.
  function primedSkillOf() {
    var M = (typeof global !== 'undefined' && global) ? global.RpgMageCast : null
    if (!M || !M.cli || typeof M.cli.primedSkillOf !== 'function') return null
    var v = null
    try { v = M.cli.primedSkillOf() } catch (e0) { v = null }
    return v || null
  }

  // 도적 현재 자세(단도/쌍도) — RpgRogueStyle_Shared_v1.js 단일 출처
  function rogueStyleNow() {
    var RS = (typeof global !== 'undefined' && global) ? global.RpgRogueStyle : null
    if (RS && typeof RS.styleOfPlayer === 'function') {
      try { return String(RS.styleOfPlayer(mc ? mc.player : null) || 'single') } catch (e0) {}
    }
    return 'single'
  }
  // 전사 현재 자세(검방/대검) — RpgWarriorStyle_Shared_v1.js 단일 출처
  function warriorStyleNow() {
    var WS = (typeof global !== 'undefined' && global) ? global.RpgWarriorStyle : null
    if (WS && typeof WS.styleOfPlayer === 'function') {
      try { return String(WS.styleOfPlayer(mc ? mc.player : null) || 'shield') } catch (eW0) {}
    }
    return 'shield'
  }
  // 궁수 현재 활 자세(단궁/장궁) — RpgArcherStyle_Shared_v1.js 단일 출처
  function archerStyleNow() {
    var AS = (typeof global !== 'undefined' && global) ? global.RpgArcherStyle : null
    if (AS && typeof AS.styleOfPlayer === 'function') {
      try { return String(AS.styleOfPlayer(mc ? mc.player : null) || 'longbow') } catch (eA0) {}
    }
    return 'longbow'
  }
  // 법사 현재 자세(지팡이/마도서) — RpgMageStyle_Shared_v1.js 단일 출처
  function mageStyleNow() {
    var MS = (typeof global !== 'undefined' && global) ? global.RpgMageStyle : null
    if (MS && typeof MS.styleOfPlayer === 'function') {
      try { return String(MS.styleOfPlayer(mc ? mc.player : null) || 'staff') } catch (eM0) {}
    }
    return 'staff'
  }
  // 도사 현재 무기 자세(부적/부채) — RpgShamanStyle_Shared_v1.js 단일 출처
  function shamanStyleNow() {
    var SS = (typeof global !== 'undefined' && global) ? global.RpgShamanStyle : null
    if (SS && typeof SS.styleOfPlayer === 'function') {
      try { return String(SS.styleOfPlayer(mc ? mc.player : null) || 'talisman') } catch (eS0) {}
    }
    return 'talisman'
  }

  // 우측 아래 스킬 5종 슬롯 (Lv.1·5·10·20·30) — 24px 아이콘 · 4px 차 = 136px
  var SLOT_SZ = 24
  var SLOT_GAP = 4
  var SLOT_PITCH = SLOT_SZ + SLOT_GAP
  function drawCenteredFit(g, font, text, cx, y, maxW, color, shadow, minScale) {
    var s = String(text === undefined || text === null ? '' : text)
    if (!s) return
    var ms = (minScale === undefined || minScale === null) ? 0.6 : Number(minScale)
    if (!(ms > 0.3)) ms = 0.6
    var w = strWidth(font, s)
    if (w <= maxW || w <= 0) { drawCentered(g, font, s, cx, y, color, shadow); return }
    var sc = maxW / w
    if (sc < ms) {
      var cut = s
      while (cut.length > 1 && strWidth(font, cut + '…') * ms > maxW) cut = cut.substring(0, cut.length - 1)
      s = cut + '…'
      w = strWidth(font, s)
      sc = w > 0 && (w * ms) > maxW ? maxW / w : ms
    }
    try {
      g.pose().pushPose()
      g.pose().translate(cx - w * sc / 2, y, 0)
      g.pose().scale(sc, sc, 1)
      drawStr(g, font, s, 0, 0, color, shadow)
      try { g.pose().popPose() } catch (eP) {}
    } catch (e) {
      drawCentered(g, font, s, cx, y, color, shadow)
    }
  }
  // 아주 작은 문구를 폭에 깎아 맞춰 가운데 그리기 (최소 배율 제한 없이 — 슬롯 미니 태그용)
  function drawTinyCentered(g, font, text, cx, y, maxW, color) {
    var s = String(text === undefined || text === null ? '' : text)
    if (!s) return
    var w = strWidth(font, s)
    if (!(w > 0)) return
    var sc = maxW / w
    if (sc > 1) sc = 1
    if (sc < 0.35) sc = 0.35
    try {
      g.pose().pushPose()
      g.pose().translate(cx - w * sc / 2, y, 0)
      g.pose().scale(sc, sc, 1)
      drawStr(g, font, s, 0, 0, color, true)
      try { g.pose().popPose() } catch (eP) {}
    } catch (e) {
      drawCentered(g, font, s, cx, y, color, true)
    }
  }
  function drawSkillSlot(g, font, x, y, sk, rem, total, locked, noMana, ready, now, primed, accent) {
    var flashA = (flashUntil[sk.id] || 0) > now ? ((flashUntil[sk.id] - now) / 350) : 0
    if (flashA < 0) flashA = 0
    var ico = Math.round((SLOT_SZ - 12) / 2)
    // 바깥 잉크 테두리 + 바탕
    fillRect(g, x - 1, y - 1, SLOT_SZ + 2, SLOT_SZ + 2, C.ink)
    fillRect(g, x, y, SLOT_SZ, SLOT_SZ, ready ? C.panel : (0xE6181612 | 0))
    // 위쪽 은은한 광택
    fillRect(g, x + 1, y + 1, SLOT_SZ - 2, 1, (0x2EFFFFFF | 0))
    // 아이콘 (12×12 · 가운데)
    drawSkillIcon(g, sk.id, x + ico, y + ico)
    // 상태 덮입힘
    var frac, sec, txt, veilH, progW
    if (locked) {
      fillRect(g, x + 1, y + 1, SLOT_SZ - 2, SLOT_SZ - 2, (0xCC0E0D0B | 0))
      drawCenteredFit(g, font, 'Lv.' + (sk.unlock || 1), x + SLOT_SZ / 2, y + 8, SLOT_SZ - 2, C.grey, true)
    } else if (rem > 0) {
      frac = rem / total
      if (frac < 0) frac = 0
      if (frac > 1) frac = 1
      veilH = Math.max(1, Math.round((SLOT_SZ - 2) * frac))
      fillRect(g, x + 1, y + 1, SLOT_SZ - 2, veilH, (0xAA0B0A09 | 0))
      // 아래쪽 남은 쿨타임 진행 게이지(줄어드는 막대)
      fillRect(g, x + 1, y + SLOT_SZ - 3, SLOT_SZ - 2, 2, (0xE60E0D0B | 0))
      progW = Math.round((SLOT_SZ - 2) * (1 - frac))
      if (progW > 0) fillRect(g, x + 1, y + SLOT_SZ - 3, progW, 2, C.gold)
      sec = Math.ceil(rem / 100) / 10
      txt = sec.toFixed(1)
      drawCenteredFit(g, font, txt, x + SLOT_SZ / 2, y + 8, SLOT_SZ - 2, C.goldHi, true)
    } else if (noMana) {
      fillRect(g, x + 1, y + 1, SLOT_SZ - 2, SLOT_SZ - 2, (0x99101A24 | 0))
      drawCenteredFit(g, font, '마나', x + SLOT_SZ / 2, y + 4, SLOT_SZ - 2, C.skyBlue, true)
      drawCenteredFit(g, font, '부족', x + SLOT_SZ / 2, y + 13, SLOT_SZ - 2, C.skyBlue, true)
    }
    // 테두리
    var bc = locked ? C.greyDk : (rem > 0 ? (0xFF6B6648 | 0) : (noMana ? (0xFF6E8FB8 | 0) : (accent || C.border)))
    if (flashA > 0) bc = C.goldHi
    fillRect(g, x, y, SLOT_SZ, 1, bc)
    fillRect(g, x, y + SLOT_SZ - 1, SLOT_SZ, 1, bc)
    fillRect(g, x, y, 1, SLOT_SZ, bc)
    fillRect(g, x + SLOT_SZ - 1, y, 1, SLOT_SZ, bc)
    // 준비 완료 — 에메랄드 점(오른쪽 위)
    if (ready) {
      fillRect(g, x + SLOT_SZ - 8, y + 4, 5, 5, C.ink)
      fillRect(g, x + SLOT_SZ - 7, y + 5, 3, 3, C.emerald)
      fillRect(g, x + SLOT_SZ - 7, y + 5, 2, 1, C.emeraldHi)
    }
    // 단축키 표기 — 스킬 탭에서 지정한 키가 있으면 키캡에 짧게, 없으면 빈 키캡 프레임만
    var keyLabel = keycapLabelOf(sk.id)
    if (keyLabel) {
      var kw = strWidth(font, keyLabel) + 6
      if (kw < 9) kw = 9
      if (kw > SLOT_SZ - 4) kw = SLOT_SZ - 4
      fillRect(g, x + 2, y + 2, kw, 10, (0xE614120F | 0))
      fillRect(g, x + 2, y + 2, kw, 1, locked ? C.greyDk : C.border)
      fillRect(g, x + 2, y + 11, kw, 1, C.borderDk)
      fillRect(g, x + 2, y + 2, 1, 10, locked ? C.greyDk : C.border)
      fillRect(g, x + 2 + kw - 1, y + 2, 1, 10, C.borderDk)
      drawCenteredFit(g, font, keyLabel, x + 2 + kw / 2, y + 3, kw - 2, locked ? C.grey : C.cream, true)
    } else {
      fillRect(g, x + 2, y + 2, 9, 9, (0xE614120F | 0))
      fillRect(g, x + 2, y + 2, 9, 1, C.borderDk)
      fillRect(g, x + 2, y + 10, 9, 1, C.borderDk)
      fillRect(g, x + 2, y + 2, 1, 9, C.borderDk)
      fillRect(g, x + 10, y + 2, 1, 9, C.borderDk)
    }
    // 방금 발동 — 금빛 섬광
    if (flashA > 0) {
      fillRect(g, x + 1, y + 1, SLOT_SZ - 2, SLOT_SZ - 2, withAlpha(0xFFFFF2B0, Math.round(flashA * 70)))
      var gcol = withAlpha(0xFFFFE58A, Math.round(flashA * 220))
      fillRect(g, x - 2, y - 2, SLOT_SZ + 4, 1, gcol)
      fillRect(g, x - 2, y + SLOT_SZ + 1, SLOT_SZ + 4, 1, gcol)
      fillRect(g, x - 2, y - 1, 1, SLOT_SZ + 2, gcol)
      fillRect(g, x + SLOT_SZ + 1, y - 1, 1, SLOT_SZ + 2, gcol)
    }
    // 2026-12-22 로아 스킬 대기 감성 — 선택(프라이밍)된 슬롯: 황금/원소 이중 발광 테두리 + ▶ 우클릭 표시
    if (primed) {
      var pc1 = Math.floor(Number(primed.c1) || 0) & 0xFFFFFF
      var pulse = 0.72 + 0.28 * Math.sin(now / 170)
      var glowA = Math.round(210 * pulse)
      // 바깥 황금 이중 발광 테두리
      fillRect(g, x - 2, y - 2, SLOT_SZ + 4, 1, withAlpha(0xFFFFD96A, glowA))
      fillRect(g, x - 2, y + SLOT_SZ + 1, SLOT_SZ + 4, 1, withAlpha(0xFFFFD96A, glowA))
      fillRect(g, x - 2, y - 2, 1, SLOT_SZ + 4, withAlpha(0xFFFFD96A, glowA))
      fillRect(g, x + SLOT_SZ + 1, y - 2, 1, SLOT_SZ + 4, withAlpha(0xFFFFD96A, glowA))
      fillRect(g, x - 3, y - 3, SLOT_SZ + 6, 1, withAlpha(0xFFFFF0B0, Math.round(glowA * 0.45)))
      fillRect(g, x - 3, y + SLOT_SZ + 2, SLOT_SZ + 6, 1, withAlpha(0xFFFFF0B0, Math.round(glowA * 0.45)))
      // 안쪽 원소색 이중 링
      fillRect(g, x + 1, y + 1, SLOT_SZ - 2, 1, withAlpha(0xFF000000 | pc1, 235))
      fillRect(g, x + 1, y + SLOT_SZ - 2, SLOT_SZ - 2, 1, withAlpha(0xFF000000 | pc1, 235))
      fillRect(g, x + 1, y + 1, 1, SLOT_SZ - 2, withAlpha(0xFF000000 | pc1, 235))
      fillRect(g, x + SLOT_SZ - 2, y + 1, 1, SLOT_SZ - 2, withAlpha(0xFF000000 | pc1, 235))
      // ▶ 마커 (오른쪽 위)
      fillRect(g, x + SLOT_SZ - 8, y + 4, 5, 1, withAlpha(0xFFFFE58A, 255))
      fillRect(g, x + SLOT_SZ - 7, y + 5, 3, 1, withAlpha(0xFFFFE58A, 255))
      fillRect(g, x + SLOT_SZ - 8, y + 6, 5, 1, withAlpha(0xFFFFE58A, 255))
      // 하단 미니 태그 — ▶ 우클릭
      fillRect(g, x + 1, y + SLOT_SZ - 9, SLOT_SZ - 2, 8, (0xD9100E0A | 0))
      drawTinyCentered(g, font, '▶우클릭', x + SLOT_SZ / 2, y + SLOT_SZ - 8, SLOT_SZ - 3, withAlpha(0xFFFFE58A, 255))
    }
  }
  function drawSkillSlots(g, font, w, h, now, st) {
    if (!S || !st.job) return
    var jobNow = String(st.job)
    var rStyle = (jobNow === 'rogue') ? rogueStyleNow() : ''
    var wStyle = (jobNow === 'warrior') ? warriorStyleNow() : ''
    var aStyle = (jobNow === 'archer') ? archerStyleNow() : ''
    var mStyle = (jobNow === 'mage') ? mageStyleNow() : ''
    var sStyle = (jobNow === 'shaman') ? shamanStyleNow() : ''
    var listStyle = (jobNow === 'rogue') ? rStyle : ((jobNow === 'warrior') ? wStyle : ((jobNow === 'archer') ? aStyle : ((jobNow === 'mage') ? mStyle : sStyle)))
    var list = null
    try { list = S.forJob(st.job, listStyle) } catch (eL) { list = null }
    if (!list || list.length === 0) return
    var count = list.length
    if (count > 5) count = 5
    var totalW = SLOT_SZ * count + SLOT_GAP * (count - 1)
    var x0 = w - PADX - totalW
    var labelY = h - BOTTOM - 8
    var slotY = labelY - 3 - SLOT_SZ
    // 자세 색 — 도적: 단도=진홍 · 쌍도=자주 / 전사: 검방=황금 · 대검=호박-화염 / 궁수: 단궁=민트 · 장궁=청록 (무기 교체 시 5스킬·테두리·이름 색이 함께 바뀐다)
    var accent = ''
    if (jobNow === 'rogue') accent = (rStyle === 'dual') ? (0xFFE58AFF | 0) : (0xFFE5484D | 0)
    else if (jobNow === 'warrior') accent = (wStyle === 'greatsword') ? (0xFFFF8C42 | 0) : (0xFFE7C96B | 0)
    else if (jobNow === 'archer') accent = (aStyle === 'shortbow') ? (0xFF78F5C4 | 0) : (0xFF24BAD0 | 0)
    // 법사 자세 색 — 지팡이=금빛·불꽃 · 마도서=비전 보라 (무기 교체 시 5스킬·테두리·이름 색이 함께 바뀐다)
    else if (jobNow === 'mage') accent = (mStyle === 'tome') ? (0xFFC29BFF | 0) : (0xFFFFB454 | 0)
    // 도사 자세 색 — 부적=옥빛 · 부채=에메랄드 (무기 교체 시 5스킬·테두리·이름 색이 함께 바뀐다)
    else if (jobNow === 'shaman') accent = (sStyle === 'fan') ? (0xFF2EE6A8 | 0) : (0xFF66E6C7 | 0)
    // 자세 표시칩 — 도적 단도/쌍도 · 전사 검방/대검 · 궁수 단궁/장궁 · 법사 지팡이/마도서 · 도사 부적/부채
    if (jobNow === 'rogue' || jobNow === 'warrior' || jobNow === 'archer' || jobNow === 'mage' || jobNow === 'shaman') {
      var tag = (jobNow === 'rogue') ? ((rStyle === 'dual') ? '쌍도' : '단도')
        : ((jobNow === 'warrior') ? ((wStyle === 'greatsword') ? '대검' : '검방')
          : ((jobNow === 'archer') ? ((aStyle === 'shortbow') ? '단궁' : '장궁')
            : ((jobNow === 'mage') ? ((mStyle === 'tome') ? '마도서' : '지팡이')
              : ((sStyle === 'fan') ? '부채' : '부적'))))
      var tagW = (jobNow === 'mage') ? 32 : 28, tagH = 9
      var tagX = x0 + totalW - tagW
      var tagY = slotY - 33
      if (tagY >= 2) {
        fillRect(g, tagX - 1, tagY - 1, tagW + 2, tagH + 2, C.ink)
        fillRect(g, tagX, tagY, tagW, tagH, (0xE6181612 | 0))
        fillRect(g, tagX, tagY, tagW, 1, accent)
        drawTinyCentered(g, font, tag, Math.round(tagX + tagW / 2), tagY + 1, tagW - 2, C.cream)
      }
    }
    var ps = primedSkillOf()
    var primedId = (ps && ps.skill) ? String(ps.skill) : ''
    var i, sk, sx, rem, total, locked, cost, noMana, ready, lcol
    for (i = 0; i < count; i++) {
      sk = list[i]
      sx = x0 + i * SLOT_PITCH
      rem = (cdUntil[sk.id] || 0) - now
      if (rem < 0) rem = 0
      total = Number(sk.cooldownMs)
      if (!(total > 0)) total = Math.max(1, Number(sk.cooldownSec || 1) * 1000)
      locked = st.level < (sk.unlock || 1)
      cost = Math.max(0, Number(sk.manaCost) || 0)
      noMana = !locked && rem <= 0 && cost > 0 && st.mana < cost
      ready = !locked && rem <= 0 && !noMana
      var isPrimed = !!(primedId && String(sk.id) === primedId && !locked && rem <= 0)
      drawSkillSlot(g, font, sx, slotY, sk, rem, total, locked, noMana, ready, now, isPrimed ? ps : null, accent)
      // 슬롯 아래 스킬 이름 — 5칸이라 좁은 폭에 맞춰 축소(최소 0.6배, 넘치면 …)
      if (isPrimed) lcol = C.goldHi
      else lcol = locked ? C.greyDk : (noMana ? C.skyBlue : (rem > 0 ? C.creamDim : (accent || C.cream)))
      // 도적·전사·궁수·법사·도사는 긴 이름이 잘리지 않게 최소 배율을 더 낮춘다
      // 슬롯 폭이 24px 로 좁아 긴 이름은 shortName(HUD 전용 짧은 이름)이 있으면 그것으로 표시한다
      drawCenteredFit(g, font, sk.shortName || sk.name, sx + Math.round(SLOT_SZ / 2), labelY, SLOT_PITCH - 2, lcol, true,
        (jobNow === 'rogue' || jobNow === 'warrior' || jobNow === 'archer' || jobNow === 'mage' || jobNow === 'shaman') ? 0.42 : 0.6)
    }
  }

  // ── RRPG 전용 물약 퀵슬롯 — [1] HP ×N · [2] MP ×N + 쿨타임 (스킬 슬롯 위) ──
  function potionCli() {
    var P = (typeof global !== 'undefined' && global) ? global.RpgPotion : null
    if (!P || !P.cli) return null
    return P.cli
  }
  function drawPotionChip(g, font, x, y, cw, ch, keyTxt, title, count, rem, cd, accent, now) {
    fillRect(g, x - 1, y - 1, cw + 2, ch + 2, C.ink)
    fillRect(g, x, y, cw, ch, C.panel)
    fillRect(g, x, y, cw, 1, accent)
    fillRect(g, x, y + ch - 1, cw, 1, C.borderDk)
    fillRect(g, x, y, 1, ch, accent)
    fillRect(g, x + cw - 1, y, 1, ch, C.borderDk)
    var label = '[' + keyTxt + '] ' + title + ' ×' + Math.max(0, Math.floor(count))
    var tw = strWidth(font, label)
    var sc = 1
    if (tw > cw - 6 && tw > 0) sc = (cw - 6) / tw
    if (sc < 0.55) sc = 0.55
    var dim = count <= 0
    var col = dim ? C.greyDk : C.cream
    try {
      g.pose().pushPose()
      g.pose().translate(x + 3, y + 3, 0)
      g.pose().scale(sc, sc, 1)
      drawStr(g, font, label, 0, 0, col, true)
      try { g.pose().popPose() } catch (eP) {}
    } catch (e) { drawStr(g, font, label, x + 3, y + 3, col, true) }
    // 쿨타임 — 어두운 덮개 + 남은 초 + 하단 진행 바
    if (rem > 0) {
      fillRect(g, x + 1, y + 1, cw - 2, ch - 2, (0xAA0B0A09 | 0))
      var frac = cd > 0 ? rem / cd : 0
      if (frac < 0) frac = 0
      if (frac > 1) frac = 1
      var secTxt = (Math.ceil(rem / 100) / 10).toFixed(1)
      drawCenteredFit(g, font, secTxt, x + cw / 2, y + 5, cw - 8, C.goldHi, true)
      fillRect(g, x + 1, y + ch - 4, cw - 2, 2, (0xE60E0D0B | 0))
      var pw = Math.round((cw - 2) * (1 - frac))
      if (pw > 0) fillRect(g, x + 1, y + ch - 4, pw, 2, C.gold)
    }
  }
  function drawPotionQuick(g, font, w, h, now, st) {
    var cli = potionCli()
    if (!cli || typeof cli.potionState !== 'function') return
    var ps = null
    try { ps = cli.potionState() } catch (e0) { ps = null }
    if (!ps) return
    var cnt = { hp: 0, mp: 0 }
    try { if (typeof cli.counts === 'function') cnt = cli.counts() || cnt } catch (e1) {}
    var totalW = 136
    var x0 = w - PADX - totalW
    var labelY = h - BOTTOM - 8
    var slotY = labelY - 3 - SLOT_SZ
    var chipW = 65, chipH = 19, gap = 6
    var y = slotY - 4 - chipH
    if (y < 4) y = 4
    drawPotionChip(g, font, x0, y, chipW, chipH, '1', 'HP', numSafe(cnt.hp, 0), ps.healRem, ps.healCd, C.hpHi, now)
    drawPotionChip(g, font, x0 + chipW + gap, y, chipW, chipH, '2', 'MP', numSafe(cnt.mp, 0), ps.manaRem, ps.manaCd, C.skyBlue, now)
  }
  function numSafe(v, defVal) {
    var n = Number(v)
    return isFinite(n) ? n : defVal
  }

  // ── HUD 전체 배치 ──────────────────────────────────────────────
  function drawHud(g, font, w, h, now, hp, maxHp, absorb, armor, food, sat, st) {
    var half = Math.floor(w / 2)
    var hotLeft = half - 91
    var barW = Math.min(132, hotLeft - PADX - 8)
    if (barW < 78) barW = 78
    var yBottom = h - BOTTOM
    var hpH = 12
    var mpH = 10
    var chipH = 12
    var manaShown = st.manaMax > 0
    var mpY = yBottom - mpH
    var hpY = manaShown ? (mpY - 4 - hpH) : (yBottom - hpH)
    var chipY = hpY - 3 - chipH
    // 좌측 아래 — 체력 · 마나 · 지표
    drawHpBar(g, font, PADX, hpY, barW, hpH, hp, maxHp, absorb, now)
    if (manaShown) drawManaBar(g, font, PADX, mpY, barW, mpH, st.mana, st.manaMax, now)
    var defLabel = '방어 ' + Math.max(0, Math.floor(armor))
    var cw = drawChip(g, font, PADX, chipY, 'def', defLabel, -1)
    var foodLabel = '허기 ' + Math.max(0, Math.min(20, Math.floor(food))) + '/20'
    var satFrac = Math.max(0, Math.min(1, (Number(sat) || 0) / 20))
    if (PADX + cw + 4 + chipWidth(font, foodLabel) <= hotLeft - 6) {
      drawChip(g, font, PADX + cw + 4, chipY, 'food', foodLabel, satFrac)
    }
    // 핫바 바로 위 — RPG 경험치 바
    drawXpBar(g, font, hotLeft, h - 29, 182, 5, st, now)
    // 우측 아래 — 물약 퀵슬롯 + 스킬 5슬롯
    drawPotionQuick(g, font, w, h, now, st)
    drawSkillSlots(g, font, w, h, now, st)
  }

  function onHud(event) {
    var g = evGui(event)
    if (!g) return
    if (!mc || !mc.player || !mc.level) return
    try { if (mc.screen != null) return } catch (eS) {}
    try { if (mc.options && mc.options.hideGui) return } catch (eH) {}
    if (!isRrpgClient()) { lastHp = -1; lastMana = -1; return }
    var font = null
    try { font = mc.font } catch (eF) { font = null }
    if (!font) return
    var size = screenSize(g)
    var now = Date.now()
    // 플레이어 현재 값 — 체력·흡수·방어·허기는 클라 플레이어에서 바로 읽는다
    var hp = 20, maxHp = 20, absorb = 0, armor = 0, food = 20, sat = 0
    try { hp = Number(mc.player.getHealth()); if (!isFinite(hp)) hp = 20 } catch (eHp) {}
    try { maxHp = Number(mc.player.getMaxHealth()); if (!(maxHp > 0)) maxHp = 20 } catch (eMx) {}
    try { absorb = Number(mc.player.getAbsorptionAmount()); if (!isFinite(absorb)) absorb = 0 } catch (eAb) {}
    try { armor = Number(mc.player.getArmorValue()); if (!isFinite(armor)) armor = 0 } catch (eAr) {}
    // RRPG 차원 방어 표시는 RpgGearStats 가 따로 계산한 RRPG 방어력(서버 동기화)을 쓴다
    try {
      var GSdef = (typeof global !== 'undefined' && global) ? global.RpgGearStats : null
      if (GSdef && GSdef.cli && typeof GSdef.cli.defense === 'function') {
        var gd = GSdef.cli.defense()
        if (gd !== null && isFinite(gd)) armor = Math.max(0, Number(gd))
      }
    } catch (eGsDef) {}
    try {
      var fd = mc.player.getFoodData()
      if (fd) {
        food = Number(fd.getFoodLevel())
        if (!isFinite(food)) food = 20
        sat = Number(fd.getSaturationLevel())
        if (!isFinite(sat)) sat = 0
      }
    } catch (eFd) {}
    var st = resolveState()
    // 피격 감지 — 체력이 줄면 체력바를 번쩍인다
    if (lastHp >= 0 && hp < lastHp - 0.001) hitFlashUntil = now + 380
    lastHp = hp
    // 마나 사용 감지 — 마나가 줄면 마나바를 번쩍인다
    if (lastMana >= 0 && st.mana < lastMana - 0.5 && st.manaMax > 0) manaFlashUntil = now + 320
    lastMana = st.mana
    drawHud(g, font, size.w, size.h, now, hp, maxHp, absorb, armor, food, sat, st)
  }

  function registerHud() {
    try {
      NativeEvents.onEvent('LOW', POST_EVENT, function (event) {
        try { onHud(event) } catch (e) { logOnce('hud', e) }
      })
      return true
    } catch (e1) {
      try {
        NativeEvents.onEvent(POST_EVENT, function (event) {
          try { onHud(event) } catch (e) { logOnce('hud', e) }
        })
        return true
      } catch (e2) {
        console.error(TAG + ' RenderGuiEvent$Post 등록 실패: ' + e2)
        return false
      }
    }
  }
  registerHud()

  console.info(TAG + '클라 v1 준비 완료 (RRPG 전용 바닐라 HUD 5종 숨김 · 체력·마나·경험치·방어·허기·스킬 5슬롯 · [1] HP/[2] MP 물약 퀵슬롯 · 생활 월드 기본 UI 복귀)')
})()
