// kubejs/client_scripts/RpgHud_Client_v1.js
// ⚔️ RRPG 전용 RPG HUD — 4번 · 클래식 다크 판타지 (철제 프레임 · 사선 게이지) (v1 · 2026-12-23)
//   필요: startup_scripts/RpgJob_Shared_v1.js · RpgLevel_Shared_v1.js · RpgSkill_Shared_v1.js
//         (선택) startup_scripts/SkillTab_Shared_v1.js — 단축키 라벨용 SkillTabCore.bindingOfSkill
//         (선택) client_scripts/RpgPotionQuick_Client_v1.js — 물약 개수/쿨타임 (RpgPotion.cli)
//         server_scripts/RpgCombatHud_Server_v1.js (rpg:hud_cd) · RpgLevel_Server_v1.js (rpg:state)
//
// ── 무엇을 하나 ──────────────────────────────────────────────────
//   1) RRPG 차원(kubejs:rrpg)에서만 바닐라 HUD 레이어 5종을 숨긴다.
//      RenderGuiLayerEvent$Pre(취소 가능) 에서
//        minecraft:player_health · armor_level · food_level · experience_bar · experience_level
//      만 취소한다. 핫바 · 크로스헤어 · 채팅 · 보스바 · 액션바 · 공기(물속)·탈것 체력은 유지.
//      생활 월드(RRPG 밖)에서는 아무 레이어도 취소하지 않는다 → 100% 기본 마인크래프트 UI.
//   2) 그 자리에 4번 시안(클래식 다크 판타지) 스타일 HUD 를 그린다 (RenderGuiEvent$Post · LOW).
//      · 좌하단 단일 통합 클러스터 — 단조 철제 프레임(어두운 철판 + 청동/샴페인 금 테두리 + 모서리 리벳)
//          · 크리스탈 Lv.N 엠블럼
//          · 사선(기울어진) HP 게이지 (현재 / 최대 · 흡수 금색 · 피격 번쩍임 · 저체력 맥박)
//          · 사선 MP 게이지 (현재 / 최대 · 전 직업 · 사용 번쩍임)
//          · 세그먼트 EXP 바 (EXP 현재 / 필요 · % · 만렙 MAX)
//          (2026-12-23: 체력바가 너무 크다는 피드백으로 클러스터 폭·높이·여백·폰트를 약 30% 축소)
//      · 클러스터 바로 오른쪽 전용 포션 칸 2개 (세로형 철제 프레임 — [1] HP · [2] MP 아이콘·개수·쿨타임)
//          RpgPotionQuick 연동 · 아래쪽 도킹 줄은 제거했다.
//      · 하단 클러스터 바로 위 중앙 컴팩트 스킬 바 (2026-12-23 우하단 → 체력바 위로 이동 · 18px 슬롯 5칸 · 108×30)
//          왼쪽에 무기 트리 뱃지 소형 탭(단도·쌍도·검방·대검·단궁·장궁·지팡이·마도서·부적·부채)
//          + 철제 프레임 스킬 5슬롯(아이콘 · 단축키 키캡 · 쿨타임 덮개/초 · 잠김 Lv.N · 마나 부족 · 발동 번쩍임)
//   ※ 기존 RpgSkill_Client_v1.js 의 마나 바는 이 파일로 통합했다(중복 표시 없음).
//   ※ 새 단축키는 없다. 생활 월드에서는 HUD 자체를 그리지 않는다.
//   ※ GUI 스케일(1080p GUI 2·3·4 · 창모드)에 따라 클러스터 크기를 비례 보정해
//      하단 클러스터와 그 위 스킬 바가 화면 좌우·상단 안에 들어오게 맞춘다.
//   ※ 텍스처 없이 코드(fill)만으로 그린다 — Rhino 규칙: var 만 · 화살표 함수/템플릿 금지 ·
//      8자리 색은 |0 · drawString 시그니처 명시 · 블록 안 var 금지 · global 새 키 대입 금지.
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
    'minecraft:experience_level': true,
    // 2026-12-23: RRPG 에서는 바닐라 핫바(퀵슬롯 9칸)도 숨긴다 — 1번 칸 고정 + 하단 중앙 HUD.
    //   생활 월드에서는 isRrpgClient() 가 false 라 아무 레이어도 취소하지 않는다(기본 마크 핫바 복귀).
    'minecraft:hotbar': true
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

  // ── 색 — 4번 다크 판타지 팔레트 (단조 철 · 청동/샴페인 금 · 크리스탈 로즈) ──
  var C = {
    ink: (0xFF07080A | 0),
    iron: (0xFF262A31 | 0),
    ironMid: (0xFF1B1D22 | 0),
    ironDk: (0xFF121418 | 0),
    ironDeep: (0xFF0A0B0D | 0),
    bronzeHi: (0xFFF0D590 | 0),
    bronze: (0xFFC49A52 | 0),
    bronzeMid: (0xFF8C6A34 | 0),
    bronzeDk: (0xFF5C4424 | 0),
    bronzeDeep: (0xFF2E1F0E | 0),
    cream: (0xFFF6EFD9 | 0),
    creamDim: (0xFFCBBE9E | 0),
    grey: (0xFFA8A294 | 0),
    greyDk: (0xFF6E685E | 0),
    gold: (0xFFF2C94C | 0),
    goldHi: (0xFFFFE58A | 0),
    goldDk: (0xFF9A7220 | 0),
    ready: (0xFF3DDC84 | 0),
    readyHi: (0xFF9CFFC0 | 0),
    skyBlue: (0xFF9CC8FF | 0),
    hpHi: (0xFFF06A5A | 0),
    hpMain: (0xFFC53A36 | 0),
    hpLo: (0xFF5A1014 | 0),
    hpLowHi: (0xFFFFA46B | 0),
    hpLowMain: (0xFFE2583C | 0),
    hpLowLo: (0xFF7C2418 | 0),
    hpTrack: (0xFF1B0F10 | 0),
    absorbMain: (0xFFE8C34A | 0),
    absorbHi: (0xFFFBE58A | 0),
    absorbLo: (0xFF9C7A1F | 0),
    mpHi: (0xFF6FB2F0 | 0),
    mpMain: (0xFF3B6EC0 | 0),
    mpLo: (0xFF122852 | 0),
    mpLowHi: (0xFFB49AE0 | 0),
    mpLowMain: (0xFF7B5BA6 | 0),
    mpLowLo: (0xFF463262 | 0),
    mpTrack: (0xFF0E1520 | 0),
    xpHi: (0xFFFFE79C | 0),
    xpMain: (0xFFD6A444 | 0),
    xpLo: (0xFF8F6420 | 0),
    xpTrack: (0xFF1E1913 | 0),
    cryHi1: (0xFFFFD2CE | 0),
    cryHi2: (0xFFDE6E86 | 0),
    cryMid1: (0xFFCC5272 | 0),
    cryMid2: (0xFF983056 | 0),
    cryLo2: (0xFF3E1026 | 0),
    white: (0xFFFFFFFF | 0)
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
      // 스킬 슬롯 5칸 (s0..s4) — 없는 칸은 "" 라 자연스럽게 건너뛴다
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
  function clamp01(v) {
    var n = Number(v)
    if (!isFinite(n)) return 0
    if (n < 0) return 0
    if (n > 1) return 1
    return n
  }
  function mixRgb(c1, c2, t) {
    var k = clamp01(t)
    var r = Math.round((((c1 >> 16) & 0xFF) * (1 - k)) + (((c2 >> 16) & 0xFF) * k))
    var g = Math.round((((c1 >> 8) & 0xFF) * (1 - k)) + (((c2 >> 8) & 0xFF) * k))
    var b = Math.round(((c1 & 0xFF) * (1 - k)) + ((c2 & 0xFF) * k))
    return ((0xFF000000 | (r << 16) | (g << 8) | b) | 0)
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
  // 픽셀 아이콘을 배율(k)로 확대해 그린다 (pose 스케일 — GUI 스케일과 무관하게 같은 비율)
  function drawPixScaled(g, rows, pal, x, y, k) {
    var kk = Number(k)
    if (!(kk > 0)) kk = 1
    if (kk > 0.985 && kk < 1.015) { drawPix(g, rows, pal, Math.round(x), Math.round(y)); return }
    try {
      g.pose().pushPose()
      g.pose().translate(Math.round(x), Math.round(y), 0)
      g.pose().scale(kk, kk, 1)
      drawPix(g, rows, pal, 0, 0)
      try { g.pose().popPose() } catch (eP1) {}
    } catch (e) { drawPix(g, rows, pal, Math.round(x), Math.round(y)) }
  }
  // 배율(k) 글자 — k≈1 이면 일반 drawString 그대로
  function drawScaled(g, font, text, x, y, color, shadow, k) {
    var s0 = String(text === undefined || text === null ? '' : text)
    if (!s0) return
    var kk = Number(k)
    if (!(kk > 0)) kk = 1
    if (kk > 0.985 && kk < 1.015) { drawStr(g, font, s0, x, y, color, shadow); return }
    try {
      g.pose().pushPose()
      g.pose().translate(x, y, 0)
      g.pose().scale(kk, kk, 1)
      drawStr(g, font, s0, 0, 0, color, shadow)
      try { g.pose().popPose() } catch (eP2) {}
    } catch (e) { drawStr(g, font, s0, x, y, color, shadow) }
  }
  // 정렬(l/c/r) + 최대 폭(maxW)에 맞춰 필요하면 더 줄여 그린다. 실제 그린 폭(px)을 돌려준다.
  function drawScaledAt(g, font, text, x, y, color, shadow, k, align, maxW) {
    var t = String(text === undefined || text === null ? '' : text)
    if (!t) return 0
    var kk = Number(k)
    if (!(kk > 0)) kk = 1
    var w = strWidth(font, t) * kk
    if (maxW && maxW > 0 && w > maxW && w > 0) { kk = kk * (maxW / w); w = maxW }
    var x0 = x
    if (align === 'c') x0 = x - w / 2
    else if (align === 'r') x0 = x - w
    drawScaled(g, font, t, Math.round(x0), y, color, shadow, kk)
    return w
  }
  // 세로로 쌓인 여백이 있는 둥근(모서리 깎인) 사각형 채우기 — 철제 프레임 기본 도형
  function fillChamfer(g, x, y, w, h, ch, col) {
    var ww = Math.round(w), hh = Math.round(h), c2 = Math.round(ch)
    var xx = Math.round(x), yy = Math.round(y)
    if (ww <= 0 || hh <= 0) return
    if (c2 < 1) { fillRect(g, xx, yy, ww, hh, col); return }
    if (c2 * 2 > hh) c2 = Math.floor(hh / 2)
    if (c2 * 2 > ww) c2 = Math.floor(ww / 2)
    if (c2 < 1) { fillRect(g, xx, yy, ww, hh, col); return }
    var r
    for (r = 0; r < c2; r++) fillRect(g, xx + c2 - r, yy + r, ww - 2 * (c2 - r), 1, col)
    fillRect(g, xx, yy + c2, ww, hh - 2 * c2, col)
    for (r = 0; r < c2; r++) fillRect(g, xx + c2 - r, yy + hh - 1 - r, ww - 2 * (c2 - r), 1, col)
  }
  // 청동 테두리 + 어두운 면 판때기 (키캡 · 물약 칩 · 트리 뱃지)
  function drawPlate(g, x, y, w, h, ch, borderCol, fillCol) {
    var c2 = Math.max(0, Math.round(ch))
    fillChamfer(g, x, y, w, h, c2, borderCol)
    fillChamfer(g, x + 1, y + 1, w - 2, h - 2, c2 > 0 ? c2 - 1 : 0, fillCol)
  }
  // ── 미리 구운 HUD 텍스처 (매 프레임 fill 수백 번 → blit 1회) ─────────
  //   pack/kubejs/assets/kubejs/textures/gui/rrpg_hud/*.png (rpghud_qa/gen_hud_textures.py 로 생성)
  var McRL = null
  try { McRL = Java.loadClass('net.minecraft.resources.ResourceLocation') } catch (eRL) { McRL = null }
  var TEX_BASE = 'kubejs:textures/gui/rrpg_hud/'
  var TEX_FILE = {
    frame: 'hud_frame.png', crystal: 'crystal.png', lvPlate: 'lv_plate.png',
    hpBg: 'gauge_hp_bg.png', mpBg: 'gauge_mp_bg.png', expBg: 'exp_bg.png',
    potionHp: 'potion_hp.png', potionMp: 'potion_mp.png', skillBar: 'skill_bar.png',
    icons: 'icons_skills.png', misc: 'icons_misc.png'
  }
  var TEX_PX = {
    frame: [416, 176], crystal: [76, 144], lvPlate: [60, 64],
    hpBg: [300, 48], mpBg: [304, 44], expBg: [304, 16],
    potionHp: [80, 96], potionMp: [80, 96], skillBar: [432, 120],
    icons: [384, 192], misc: [128, 32]
  }
  var texRLs = {}
  var texOK = {}
  var texRetryAt = {}
  function texRL(name) {
    try {
      if (texRLs[name] !== undefined) return texRLs[name]
      var file = TEX_FILE[name]
      if (!file || !McRL) return null
      var rl = null
      if (typeof McRL.parse === 'function') rl = McRL.parse(TEX_BASE + file)
      else rl = new McRL(TEX_BASE + file)
      texRLs[name] = rl
      return rl
    } catch (e) { return null }
  }
  function texReady(name) {
    var v = texOK[name]
    if (v === true) return true
    if (v === false) {
      var nowT = Date.now()
      if (nowT - (texRetryAt[name] || 0) < 5000) return false
    }
    var ok = false
    try {
      var rl = texRL(name)
      if (rl && mc && typeof mc.getResourceManager === 'function') {
        var res = mc.getResourceManager().getResource(rl)
        if (res) ok = (typeof res.isPresent === 'function') ? !!res.isPresent() : !!res
      }
    } catch (e2) { ok = false }
    texOK[name] = ok
    if (!ok) texRetryAt[name] = Date.now()
    return ok
  }
  function blitFull(g, name, x, y, w, h) {
    if (!(w > 0) || !(h > 0)) return false
    if (!texReady(name)) return false
    var rl = texRL(name)
    var px = TEX_PX[name]
    if (!rl || !px) return false
    var x0 = Math.round(x), y0 = Math.round(y), w0 = Math.round(w), h0 = Math.round(h)
    try {
      g.blit(rl, x0, y0, w0, h0, 0, 0, px[0], px[1], px[0], px[1])
      return true
    } catch (e1) {
      try { g.blit(rl, x0, y0, 0, 0, w0, h0, px[0], px[1]); return true } catch (e2) {}
    }
    return false
  }
  function blitUV(g, name, x, y, w, h, u, v, uw, vh) {
    if (!(w > 0) || !(h > 0)) return false
    if (!texReady(name)) return false
    var rl = texRL(name)
    var px = TEX_PX[name]
    if (!rl || !px) return false
    var x0 = Math.round(x), y0 = Math.round(y), w0 = Math.round(w), h0 = Math.round(h)
    try {
      g.blit(rl, x0, y0, w0, h0, u, v, uw, vh, px[0], px[1])
      return true
    } catch (e1) {}
    return false
  }
  // 소형 픽셀 아이콘 아틀라스(icons_misc.png — 4칸 × 8×8 design ×4 = 32px 셀)
  var MISC_UV = { heart: [0, 7, 6], drop: [32, 6, 7], star: [64, 5, 5], lock: [96, 7, 8] }
  function drawMiscIcon(g, which, x, y, k) {
    var uv = MISC_UV[which]
    if (!uv) return false
    var kk = Number(k)
    if (!(kk > 0)) kk = 1
    if (blitUV(g, 'misc', Math.round(x), Math.round(y), uv[1] * kk, uv[2] * kk, uv[0], 0, uv[1] * 4, uv[2] * 4)) return true
    if (which === 'heart') drawPixScaled(g, PIX_HEART, PAL_HEART, x, y, kk)
    else if (which === 'drop') drawPixScaled(g, PIX_DROP, PAL_DROP, x, y, kk)
    else if (which === 'star') drawPixScaled(g, PIX_STAR, PAL_STAR, x, y, kk)
    else if (which === 'lock') drawPixScaled(g, PIX_LOCK, PAL_LOCK, x, y, kk)
    return false
  }
  // 25종 스킬 아이콘 아틀라스 (icons_skills.png — 8열 × 12×12 design ×4 = 48px 셀)
  var ICON_UV = {
    shield_rush: [0, 0], whirl_slash: [1, 0], backstab: [2, 0], shadow_step: [3, 0],
    pierce_shot: [4, 0], multi_shot: [5, 0], fireball: [6, 0], lightning: [7, 0],
    heal_field: [0, 1], barrier: [1, 1], earth_shatter: [2, 1], iron_roar: [3, 1],
    lava_cleave: [4, 1], venom_flurry: [5, 1], smoke_veil: [6, 1], abyss_exec: [7, 1],
    gale_rain: [0, 2], vine_snare: [1, 2], star_meteor: [2, 2], frost_lance: [3, 2],
    meteor_fall: [4, 2], thunder_storm: [5, 2], pure_talisman: [6, 2], spirit_totem: [7, 2],
    immortal_palace: [0, 3]
  }

  // 스캔라인 다각형 채우기 (크리스탈 등)
  function fillPoly(g, pts, col) {
    var n = pts.length
    if (n < 3) return
    var minY = pts[0][1], maxY = pts[0][1], i
    for (i = 1; i < n; i++) {
      if (pts[i][1] < minY) minY = pts[i][1]
      if (pts[i][1] > maxY) maxY = pts[i][1]
    }
    var y0 = Math.floor(minY), y1 = Math.ceil(maxY)
    var y, yc, xs, a, b, ya, yb, t, j, xa, xb
    for (y = y0; y < y1; y++) {
      yc = y + 0.5
      xs = []
      for (i = 0; i < n; i++) {
        a = pts[i]; b = pts[(i + 1) % n]
        ya = a[1]; yb = b[1]
        if ((ya <= yc && yc < yb) || (yb <= yc && yc < ya)) {
          t = (yc - ya) / (yb - ya)
          xs.push(a[0] + (b[0] - a[0]) * t)
        }
      }
      if (xs.length < 2) continue
      xs.sort(function (p, q) { return p - q })
      for (j = 0; j + 1 < xs.length; j += 2) {
        xa = Math.round(xs[j]); xb = Math.round(xs[j + 1])
        if (xb > xa) fillRect(g, xa, y, xb - xa, 1, col)
      }
    }
  }
  // 사선 도형의 행 구간 채우기 — 같은 가로 오프셋이 이어지는 행은 한 번에 채운다.
  //   x0,yTop,w,h,skew: 도형 좌표 / dyA..dyB: 그릴 행 범위 / dx: 왼쪽 안쪽 여백 / wRow: 채울 폭
  function slantRowFill(g, x0, yTop, h, skew, dyA, dyB, dx, wRow, col) {
    if (!(wRow > 0)) return
    if (dyB > h) dyB = h
    if (dyA < 0) dyA = 0
    if (dyB <= dyA) return
    if (h <= 1) { fillRect(g, x0 + dx, yTop + dyA, wRow, dyB - dyA, col); return }
    var dy = dyA
    var span = h - 1
    while (dy < dyB) {
      var off = Math.round(skew * (1 - dy / span))
      var j = dy + 1
      while (j < dyB) {
        if (Math.round(skew * (1 - j / span)) !== off) break
        j++
      }
      fillRect(g, x0 + off + dx, yTop + dy, wRow, j - dy, col)
      dy = j
    }
  }

  // ── 소형 픽셀 아이콘 (하트 · 물방울 · 별 · 자물쇠 · 물약병) ─────────
  var PIX_HEART = [
    '.oo.oo.',
    'ohaaaho',
    'oaaaaao',
    '.oaaao.',
    '..oao..',
    '...o...'
  ]
  var PAL_HEART = { o: (0xFF3A0C0E | 0), a: (0xFFE46A5E | 0), h: (0xFFFFD2C8 | 0) }
  var PIX_DROP = [
    '..oo..',
    '.oaao.',
    '.oaao.',
    'oaaaao',
    'oaaaao',
    'oaabao',
    '.oooo.'
  ]
  var PAL_DROP = { o: (0xFF0C1A30 | 0), a: (0xFF9CC8FF | 0), b: (0xFFF0F8FF | 0) }
  var PIX_STAR = [
    '..o..',
    '.oho.',
    'ohaho',
    '.oho.',
    '..o..'
  ]
  var PAL_STAR = { o: (0xFF9A7220 | 0), h: (0xFFFFE79C | 0), a: (0xFFFFF6D0 | 0) }
  var PIX_LOCK = [
    '..ooo..',
    '.oo.oo.',
    '.oo.oo.',
    'ooooooo',
    'obbbbbo',
    'obbdbbo',
    'obbbbbo',
    'ooooooo'
  ]
  var PAL_LOCK = { o: (0xFFE0D6BE | 0), b: (0xFFA79C84 | 0), d: (0xFF2A2418 | 0) }
  var PIX_FLASK = [
    '..oo..',
    '..bb..',
    '.obbo.',
    'obhcbo',
    'ohccco',
    'occcco',
    '.ocbo.',
    '..oo..'
  ]
  var PAL_FLASK_HP = { o: (0xFF1A0C0E | 0), b: (0xFFC9D6E4 | 0), h: (0xFFFF9C94 | 0), c: (0xFFD63A3E | 0) }
  var PAL_FLASK_MP = { o: (0xFF0C1420 | 0), b: (0xFFC9D6E4 | 0), h: (0xFFA8D4FF | 0), c: (0xFF3B7AD0 | 0) }

  // ── 12×12 스킬 아이콘 50종 ──────────────────────────────────────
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
  function iconKeyOf(id) {
    var key = String(id || '')
    if (ICONS[key]) return key
    var base = key
    var sfx = ['_greatsword', '_longbow', '_dual', '_tome', '_fan']
    for (var si = 0; si < sfx.length; si++) {
      var sf = sfx[si]
      if (base.length > sf.length && base.substring(base.length - sf.length) === sf) { base = base.substring(0, base.length - sf.length); break }
    }
    if (ICONS[base]) return base
    try {
      var SKd = (typeof global !== 'undefined' && global) ? global.RpgSkill : null
      if (SKd && typeof SKd.byId === 'function') {
        var sd = SKd.byId(key)
        if (sd && sd.baseId && ICONS[String(sd.baseId)]) return String(sd.baseId)
      }
    } catch (eIcon) {}
    return ''
  }
  function drawSkillIcon(g, id, x, y) {
    var key = iconKeyOf(id)
    var ic = key ? ICONS[key] : null
    if (!ic) {
      // 아이콘 정의가 없는 스킬은 금색 다이아몬드로 대신한다
      drawDiamond(g, x + 6, y + 6, 4, C.gold)
      return
    }
    drawPix(g, ic.rows, ic.pal, x, y)
  }
  // 12×12 스킬 아이콘을 슬롯 안쪽 크기에 맞춰 — 아틀라스 텍스처 1 blit (실패 시 픽셀 fill 폴백)
  function drawSkillIconScaled(g, id, x, y, k) {
    var kk = Number(k)
    if (!(kk > 0)) kk = 1
    var key = iconKeyOf(id)
    var uv = key ? ICON_UV[key] : null
    if (uv) {
      var sz = 12 * kk
      if (blitUV(g, 'icons', x, y, sz, sz, uv[0] * 48, uv[1] * 48, 48, 48)) return
    }
    if (kk > 0.985 && kk < 1.015) { drawSkillIcon(g, id, Math.round(x), Math.round(y)); return }
    try {
      g.pose().pushPose()
      g.pose().translate(Math.round(x), Math.round(y), 0)
      g.pose().scale(kk, kk, 1)
      drawSkillIcon(g, id, 0, 0)
      try { g.pose().popPose() } catch (eP3) {}
    } catch (e) { drawSkillIcon(g, id, Math.round(x), Math.round(y)) }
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
  var LAYER_POST_EVENT = 'net.neoforged.neoforge.client.event.RenderGuiLayerEvent$Post'
  var layerShiftDepth = {}
  // 2026-12-23: 스킬 바가 하단 클러스터 위로 올라온 만큼(HUD_TOP_H) 채팅·액션바를 그 위로 올린다.
  function hudTopLift(sc) {
    return Math.round(HUD_TOP_H * sc)
  }
  // 바닐라 채팅 최하단(y = h - 40 + 8)이 스킬 바 상단과 0px 겹치지 않게 HUD 높이 + 여유(12)만큼 위로
  function chatLiftFor(sc) {
    return hudTopLift(sc) + Math.max(10, Math.round(12 * sc))
  }
  // 바닐라 액션바(overlay_message) 텍스트 하단은 h - 63 — 스킬 바 상단 + 6px 여유 위로 (스킬 알림이 스킬 바를 가리지 않게)
  function actionBarLiftFor(sc) {
    var need = hudTopLift(sc) + 6 - 63
    return need > 0 ? need : 0
  }
  function liftForLayer(id, sc) {
    if (id === 'minecraft:chat') return chatLiftFor(sc)
    if (id === 'minecraft:overlay_message') return actionBarLiftFor(sc)
    return 0
  }
  function onLayerPre(event) {
    try {
      if (!isRrpgClient()) return
      var id = layerIdOf(event.getName ? event.getName() : (event.name !== undefined ? event.name : null))
      if (HIDE_LAYERS[id]) {
        try { if (typeof event.setCanceled === 'function') event.setCanceled(true) } catch (eC) {}
        return
      }
      if (id === 'minecraft:chat' || id === 'minecraft:overlay_message') {
        var g = evGui(event)
        if (!g) return
        var sz = screenSize(g)
        var sc = hudScaleFor(sz.w, sz.h)
        var lift = liftForLayer(id, sc)
        if (lift > 0) {
          try {
            g.pose().pushPose()
            g.pose().translate(0, -lift, 0)
            layerShiftDepth[id] = (layerShiftDepth[id] || 0) + 1
          } catch (eChat) {}
        }
      }
    } catch (e) { logOnce('layer', e) }
  }
  function onLayerPost(event) {
    try {
      var id = layerIdOf(event.getName ? event.getName() : (event.name !== undefined ? event.name : null))
      var d = layerShiftDepth[id] || 0
      if (d <= 0) return
      var g = evGui(event)
      if (g) { try { g.pose().popPose() } catch (ePop) {} }
      layerShiftDepth[id] = d - 1
      if (layerShiftDepth[id] < 0) layerShiftDepth[id] = 0
    } catch (e) { logOnce('layerpost', e) }
  }
  function registerLayerHide() {
    try {
      NativeEvents.onEvent('LOWEST', LAYER_EVENT, function (event) { onLayerPre(event) })
      try { NativeEvents.onEvent('LOWEST', LAYER_POST_EVENT, function (event) { onLayerPost(event) }) } catch (ePost) { logOnce('layerPostReg', ePost) }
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
  // 4) HUD 그리기 — 4번 클래식 다크 판타지
  //    좌하단 통합 클러스터(크리스탈 Lv · 사선 HP/MP · 세그먼트 EXP · 포션 도킹)
  //    우하단 스킬 바(트리 뱃지 · 철제 프레임 5슬롯 · 키캡)
  // ══════════════════════════════════════════════════════════════
  var PADX = 4
  var PADB = 4
  var MAIN_W = 104         // 하단 중앙 본체 클러스터 기준 폭(설계 단위 · s=1) — 기존 142×61 에서 약 28~30% 축소
  var MAIN_H = 44
  var POT_W = 20           // 클러스터 바로 오른쪽 전용 포션 칸(세로형 철제 프레임) 2칸
  var POT_H = 24
  var POT_JOIN = 2         // 본체 클러스터 ↔ 첫 포션 칸 간격
  var POT_GAP = 2          // 포션 칸 사이 간격
  var LEFT_W = MAIN_W + POT_JOIN + POT_W * 2 + POT_GAP   // 148 — 하단 중앙 전체(본체 + 포션 칸) 폭
  var LEFT_H = MAIN_H
  // 2026-12-23: 우하단 스킬 바를 하단 클러스터 바로 위 중앙으로 — 18px 컴팩트 슬롯 5칸(108×30) + 왼쪽 트리 뱃지 소형 탭(38×16)
  var SLOT_SZ = 18
  var SLOT_GAP = 3
  var SLOT_PAD = 3
  var SKILL_PAD_TOP = 3
  var SKILL_W = SLOT_SZ * 5 + SLOT_GAP * 4 + SLOT_PAD * 2   // 108
  var SKILL_H = 30
  var SKILL_GAP = 4        // 하단 클러스터(본체 프레임) ↔ 스킬 바 바닥 간격 — 포션 [1]/[2] 명판과 3px 여유
  var BADGE_W = 38         // 왼쪽 트리 뱃지 소형 탭 고정 폭 (2~3글자 트리 이름 모두 수용)
  var BADGE_H = 16
  var BADGE_GAP = 2
  var TOP_W = BADGE_W + BADGE_GAP + SKILL_W   // 148 — 하단 본체+포션 합폭(LEFT_W)과 같은 폭으로 정렬
  var HUD_TOP_H = PADB + LEFT_H + SKILL_GAP + SKILL_H   // 82 — 화면 바닥부터 스킬 바 상단까지

  // GUI 폭에 따른 비례 배율 — 1080p GUI 2(960) · 3(640) · 4(480) 모두 같은 물리 크기.
  //   하단 클러스터와 그 위 스킬 바(TOP_W=LEFT_W)가 화면 좌우·상단 안에 들어오게 상한을 건다.
  function hudScaleFor(w, h) {
    var s = w / 480
    var fitW = (w - PADX * 2) / LEFT_W
    if (s > fitW) s = fitW
    var fitH = (h * 0.56) / HUD_TOP_H
    if (s > fitH) s = fitH
    if (s > 2.4) s = 2.4
    if (s < 0.45) s = 0.45
    return s
  }

  // 단조 철제 프레임 — 바깥 청동 테두리 · 어두운 홈 · 철판(윗면 반사) · 모서리 리벳
  function drawIronFrame(g, x, y, w, h, s) {
    if (blitFull(g, 'frame', x, y, w, h)) return
    var ch = Math.max(2, Math.round(4 * s))
    var o1 = Math.max(1, Math.round(s))
    var o2 = Math.max(2, Math.round(2 * s))
    var o3 = Math.max(3, Math.round(3 * s))
    fillChamfer(g, x, y, w, h, ch, C.bronzeDk)
    fillChamfer(g, x + o1, y + o1, w - 2 * o1, h - 2 * o1, Math.max(1, ch - 1), C.bronzeMid)
    fillChamfer(g, x + o2, y + o2, w - 2 * o2, h - 2 * o2, Math.max(1, ch - 2), C.ink)
    fillChamfer(g, x + o3, y + o3, w - 2 * o3, h - 2 * o3, Math.max(1, ch - 2), C.ironMid)
    // 철판 윗면 반사 띠
    var bandH = Math.max(1, Math.round((h - 2 * o3) * 0.34))
    fillChamfer(g, x + o3, y + o3, w - 2 * o3, bandH, Math.max(1, ch - 2), C.iron)
    // 청동 림 위쪽 밝은 선
    fillRect(g, x + ch, y + o1, w - 2 * ch, Math.max(1, Math.round(s)), C.bronze)
    // 모서리 리벳 4개
    var rw = Math.max(1, Math.round(2 * s))
    var rx1 = x + ch + o1, rx2 = x + w - ch - o1 - rw
    var ry1 = y + o1, ry2 = y + h - o1 - Math.max(1, Math.round(s))
    fillRect(g, rx1, ry1, rw, Math.max(1, Math.round(s)), C.bronzeHi)
    fillRect(g, rx2, ry1, rw, Math.max(1, Math.round(s)), C.bronzeHi)
    fillRect(g, rx1, ry2, rw, Math.max(1, Math.round(s)), C.bronzeHi)
    fillRect(g, rx2, ry2, rw, Math.max(1, Math.round(s)), C.bronzeHi)
  }

  // ── 크리스탈 Lv.N 엠블럼 ────────────────────────────────────────
  var CRYSTAL_ROWS = 36
  function crystalHalfW(r) {
    if (r < 0 || r >= CRYSTAL_ROWS) return -1
    if (r <= 8) return Math.round(5 * r / 8)
    if (r <= 24) return 5 + Math.round(2 * (r - 8) / 16)
    return 7 - Math.round(7 * (r - 24) / 11)
  }
  // 19×36 기준 격자에 크리스탈을 그린다 (호출부에서 pose 스케일)
  function drawCrystalRef(g) {
    var r, hw, left, right, leftCol, rightCol, hw2, l2, r2
    // 금테 실루엣
    for (r = 0; r < CRYSTAL_ROWS; r++) {
      hw = crystalHalfW(r)
      hw2 = hw + 1
      l2 = 8 - hw2 + 1
      r2 = 9 + hw2 + 1
      fillRect(g, l2, r, r2 - l2, 1, (r < 10) ? C.bronzeHi : C.bronze)
    }
    // 면(패싯) — 위쪽 밝은 분홍, 아래쪽 짙은 로즈
    for (r = 0; r < CRYSTAL_ROWS; r++) {
      hw = crystalHalfW(r)
      if (hw < 0) continue
      left = 9 - hw
      right = 9 + hw + 1
      if (r < 11) { leftCol = C.cryHi1; rightCol = C.cryHi2 }
      else if (r < 24) { leftCol = C.cryMid1; rightCol = C.cryMid2 }
      else { leftCol = C.cryMid2; rightCol = C.cryLo2 }
      if (9 > left) fillRect(g, left, r, 9 - left, 1, leftCol)
      if (right > 9) fillRect(g, 9, r, right - 9, 1, rightCol)
    }
    // 중앙 능선 하이라이트
    fillRect(g, 9, 1, 1, 34, withAlpha(0xFFF2B8, 90))
    fillRect(g, 9, 0, 1, 1, C.bronzeHi)
  }
  function drawCrystalEmblem(g, font, x, y, w, h, s, level, now) {
    // 컴팩트 크기 — 주어진 기둥(w×h) 안에 들어가도록 폭·높이 양쪽에서 배율을 제한한다
    var scW = (w - 2 * s) / 19
    var scH = (h - 4 * s) / CRYSTAL_ROWS
    var sc = scW < scH ? scW : scH
    if (!(sc > 0.2)) sc = 0.2
    var cw = 19 * sc
    var chh = CRYSTAL_ROWS * sc
    var cx0 = x + (w - cw) / 2
    var pedH = Math.max(2, Math.round(2 * s))
    var cy0 = y + Math.round((h - chh - pedH) / 2)
    var midX = cx0 + cw / 2
    var midY = cy0 + chh / 2
    // 미리 구운 크리스탈 텍스처 1회 blit (실패 시에만 기존 fill 드로잉 폴백)
    if (!blitFull(g, 'crystal', cx0, cy0, cw, chh)) {
      drawDiamond(g, midX, midY, Math.round(7 * s), withAlpha(0xFFE85A7A, 26))
      try {
        g.pose().pushPose()
        g.pose().translate(Math.round(cx0), Math.round(cy0), 0)
        g.pose().scale(sc, sc, 1)
        drawCrystalRef(g)
        try { g.pose().popPose() } catch (eP4) {}
      } catch (e0) { drawCrystalRef(g) }
    }
    // 받침대
    var pw = Math.round(12 * s)
    var px = Math.round(midX - pw / 2)
    var py = Math.round(cy0 + chh + Math.round(s))
    fillRect(g, px - Math.round(1 * s), py, pw + Math.round(2 * s), pedH, C.bronzeDk)
    fillRect(g, px, py, pw, Math.max(1, pedH - Math.round(s)), C.bronze)
    fillRect(g, px + Math.round(2 * s), py, pw - Math.round(4 * s), Math.max(1, Math.round(s)), C.bronzeHi)
    // Lv 명판 (짙은 띠 + 금테) — 텍스처 blit, Lv. 와 숫자는 명판 정중앙에 세로 중앙 정렬
    var bw = Math.round(15 * s), bh = Math.round(16 * s)
    var bx = Math.round(midX - bw / 2), by = Math.round(midY - bh / 2)
    if (!blitFull(g, 'lvPlate', bx, by, bw, bh)) {
      drawPlate(g, bx, by, bw, bh, Math.max(1, Math.round(2 * s)), withAlpha(0xFFE8C27A, 225), (0xE01A0A12 | 0))
    }
    var maxTW = bw - Math.round(4 * s)
    var lvTxt = 'Lv.'
    var numTxt = String(level)
    var kLv = 0.5 * s
    var kNum = 0.8 * s
    var lvW = strWidth(font, lvTxt) * kLv
    if (lvW > maxTW && lvW > 0) kLv = kLv * (maxTW / lvW)
    var numW = strWidth(font, numTxt) * kNum
    if (numW > maxTW && numW > 0) kNum = kNum * (maxTW / numW)
    var lhLv = 8 * kLv
    var lhNum = 8 * kNum
    var gapY = Math.max(1, Math.round(1 * s))
    var blockH = lhLv + gapY + lhNum
    var ty0 = Math.round(midY - blockH / 2)
    drawScaledAt(g, font, lvTxt, midX, ty0, C.creamDim, true, kLv, 'c', maxTW)
    drawScaledAt(g, font, numTxt, midX, ty0 + Math.round(lhLv + gapY), C.white, true, kNum, 'c', maxTW)
  }

  // ── 사선 게이지 공통 (기울어진 평행사변형 철제 트랙 + 밝기 3단 채움) ──
  //   bgName 텍스처가 있으면 테두리·트랙·눈금 배경은 blit 1회, 매 프레임 칠하는 건 채움(3단)뿐.
  function drawSlantGauge(g, x, y, w, h, skew, th, ratio, cols, frameCol, bgName, lowTint) {
    var r = clamp01(ratio)
    var usedBg = bgName ? blitFull(g, bgName, x, y, w, h) : false
    var iy0 = th, iy1 = h - th
    if (iy1 <= iy0) iy1 = iy0 + 1
    var iw = w - th * 2
    if (iw < 2) return
    if (!usedBg) {
      // 바깥 철제 테두리 (텍스처 없을 때 폴백)
      slantRowFill(g, x, y, h, skew, 0, h, 0, w, frameCol)
      slantRowFill(g, x, y, h, skew, 0, Math.max(1, Math.round(th * 0.5)), 0, w, mixRgb(0xFFF0D590, frameCol, 0.3))
      slantRowFill(g, x, y, h, skew, h - 1, h, 0, w, C.bronzeDk)
      slantRowFill(g, x, y, h, skew, iy0, iy1, th, iw, cols.track)
      slantRowFill(g, x, y, h, skew, iy0, Math.min(iy1, iy0 + 1), th, iw, withAlpha(0x000000, 120))
    } else if (lowTint) {
      // 저체력·마나 부족 맥박 — 게이지 위에 옅은 경고 기운
      fillRect(g, x, y, w, h, lowTint)
    }
    // 채움
    var fw = iw * r
    if (fw > 0.01) {
      var ih = iy1 - iy0
      var b1 = iy0 + Math.round(ih * 0.36)
      var b2 = iy0 + Math.round(ih * 0.74)
      if (b1 <= iy0) b1 = iy0 + 1
      if (b2 <= b1) b2 = b1
      if (b2 >= iy1) b2 = iy1 - 1
      slantRowFill(g, x, y, h, skew, iy0, b1, th, fw, cols.hi)
      if (b1 < b2) slantRowFill(g, x, y, h, skew, b1, b2, th, fw, cols.mid)
      if (b2 < iy1) slantRowFill(g, x, y, h, skew, b2, iy1, th, fw, cols.lo)
      // 채움 끝 밝은 선
      if (fw < iw - 0.5 && fw > 1.5) slantRowFill(g, x, y, h, skew, iy0, iy1, th + fw - 1, 1, cols.edge)
    }
    // 25% 눈금 3개 — 사선 행 분할 대신 1px 세로선 3개 (fill 3회)
    if (h >= 8) {
      var k, nx
      for (k = 1; k <= 3; k++) {
        nx = th + Math.round(iw * k / 4)
        fillRect(g, x + nx, y + th, 1, h - th * 2, (0x4C000000 | 0))
      }
    }
  }

  // 하단 중앙 체력 게이지 — 흡수 금색 · 피격 번쩍임 · 저체력 맥박
  var lastHp = -1
  var hitFlashUntil = 0
  function drawHpGauge(g, font, x, y, w, h, s, hp, maxHp, absorb, now) {
    var ratio = maxHp > 0 ? hp / maxHp : 0
    ratio = clamp01(ratio)
    var low = ratio <= 0.3
    var flashA = hitFlashUntil > now ? (hitFlashUntil - now) / 380 : 0
    if (flashA < 0) flashA = 0
    if (flashA > 1) flashA = 1
    var skew = Math.round(4 * s)
    var th = Math.max(1, Math.round(2 * s))
    var shake = 0
    if (flashA > 0) shake = Math.round(Math.sin(now / 16) * 1.3 * s * Math.min(1, flashA * 1.6))
    var bx = x + shake
    var cols = low
      ? { hi: C.hpLowHi, mid: C.hpLowMain, lo: C.hpLowLo, track: C.hpTrack, edge: withAlpha(0xFFFFC9A8, 220) }
      : { hi: C.hpHi, mid: C.hpMain, lo: C.hpLo, track: C.hpTrack, edge: withAlpha(0xFFFFD9C2, 200) }
    var frame = C.bronze
    var lowTint = 0
    if (low) {
      var pulse = 0.5 + 0.5 * Math.sin(now / 140)
      frame = withAlpha(0xFFE2583C, Math.round(150 + 100 * pulse))
      lowTint = withAlpha(0xFFE2583C, Math.round(50 + 55 * pulse))
    }
    drawSlantGauge(g, bx, y, w, h, skew, th, ratio, cols, frame, 'hpBg', lowTint)
    // 흡수 — 체력 오른쪽에 이어 금색으로
    if (absorb >= 0.5 && maxHp > 0) {
      var iw = w - th * 2
      var startF = ratio
      if (startF > 1) startF = 1
      var absF = absorb / maxHp
      if (absF > 1 - startF) absF = 1 - startF
      var ax = th + iw * startF
      var aw = iw * absF
      if (aw > 0.5) {
        var ih = h - th * 2
        var iy0 = th, iy1 = h - th
        var b1 = iy0 + Math.round(ih * 0.4)
        slantRowFill(g, bx, y, h, skew, iy0, b1, ax, aw, C.absorbHi)
        slantRowFill(g, bx, y, h, skew, b1, iy1, ax, aw, C.absorbMain)
      }
    }
    // 피격 강조 — 밝은 테두리 맥박 (게이지 배경은 텍스처)
    if (flashA > 0) {
      fillRect(g, bx + th, y + th, w - th * 2, h - th * 2, withAlpha(0xFFFFFF, Math.round(flashA * 120)))
      var ec = withAlpha(0xFFFFD9C8, Math.round(flashA * 235))
      fillRect(g, bx, y, w, 1, ec)
      fillRect(g, bx, y + h - 1, w, 1, ec)
    }
    // 아이콘 · 라벨 · 수치 (컴팩트 — 아이콘 0.85 · 라벨 0.64 · 수치 0.72)
    var icK = 0.85 * s
    var midOff = Math.round(skew / 2)
    var labelK = 0.64 * s
    var cy = y + Math.round((h - 8 * labelK) / 2)
    drawMiscIcon(g, 'heart', bx + midOff + Math.round(2 * s), y + Math.round((h - 6 * icK) / 2), icK)
    drawScaled(g, font, 'HP', bx + midOff + Math.round(8 * s), cy, C.cream, true, labelK)
    var valK = 0.72 * s
    var valTxt = Math.max(0, Math.ceil(hp)) + ' / ' + Math.max(1, Math.ceil(maxHp))
    var rightX = bx + w - Math.round(4 * s)
    var vy = y + Math.round((h - 8 * valK) / 2)
    var iconZone = Math.round(18 * s)   // 아이콘 + 'HP' 라벨이 차지하는 왼쪽 폭
    var vw = drawScaledAt(g, font, valTxt, rightX, vy, C.cream, true, valK, 'r', Math.max(8, w - iconZone - Math.round(2 * s)))
    if (absorb >= 0.5) {
      var absK = 0.62 * s
      var aRight = rightX - vw - Math.round(2 * s)
      var aMax = aRight - (bx + iconZone) - Math.round(2 * s)
      drawScaledAt(g, font, '+' + Math.ceil(absorb), aRight, y + Math.round((h - 8 * absK) / 2), C.goldHi, true, absK, 'r', aMax > 6 ? aMax : 6)
    }
  }

  // 하단 중앙 마나 게이지 — 전 직업 · 사용 직후 파란 번쩍임
  var lastMana = -1
  var manaFlashUntil = 0
  function drawMpGauge(g, font, x, y, w, h, s, mana, manaMax, now) {
    var ratio = manaMax > 0 ? mana / manaMax : 0
    ratio = clamp01(ratio)
    var low = ratio <= 0.2
    var skew = Math.round(3 * s)
    var th = Math.max(1, Math.round(2 * s))
    var cols = low
      ? { hi: C.mpLowHi, mid: C.mpLowMain, lo: C.mpLowLo, track: C.mpTrack, edge: withAlpha(0xFFE0D0FF, 200) }
      : { hi: C.mpHi, mid: C.mpMain, lo: C.mpLo, track: C.mpTrack, edge: withAlpha(0xFFCFE6FF, 200) }
    var frameCol = low ? mixRgb(C.bronze, C.mpLowHi, 0.55) : C.bronze
    var lowTint = low ? withAlpha(C.mpLowMain, 46) : 0
    drawSlantGauge(g, x, y, w, h, skew, th, ratio, cols, frameCol, 'mpBg', lowTint)
    var flashA = manaFlashUntil > now ? (manaFlashUntil - now) / 320 : 0
    if (flashA > 0) {
      if (flashA > 1) flashA = 1
      fillRect(g, x, y, w, 1, withAlpha(0xFF9CD0FF, Math.round(flashA * 200)))
      fillRect(g, x, y + h - 1, w, 1, withAlpha(0xFF9CD0FF, Math.round(flashA * 200)))
    }
    var icK = 0.85 * s
    var midOff = Math.round(skew / 2)
    var labelK = 0.64 * s
    var cy = y + Math.round((h - 8 * labelK) / 2)
    drawMiscIcon(g, 'drop', x + midOff + Math.round(2 * s), y + Math.round((h - 7 * icK) / 2), icK)
    drawScaled(g, font, 'MP', x + midOff + Math.round(8 * s), cy, C.cream, true, labelK)
    var valK = 0.72 * s
    var valTxt = Math.floor(Math.max(0, mana)) + ' / ' + Math.max(0, Math.floor(manaMax))
    var mpMaxW = w - Math.round(18 * s) - Math.round(2 * s)
    drawScaledAt(g, font, valTxt, x + w - Math.round(4 * s), y + Math.round((h - 8 * valK) / 2), C.cream, true, valK, 'r', mpMaxW > 8 ? mpMaxW : 8)
  }

  // 하단 중앙 세그먼트 EXP 바 — EXP 현재 / 필요 · % (만렙 MAX)
  function drawExpRow(g, font, x, txtY, segY, w, s, st) {
    var ratio = 1
    if (!st.maxed) ratio = st.need > 0 ? st.exp / st.need : 0
    ratio = clamp01(ratio)
    var kTxt = 0.64 * s
    var kPct = 0.68 * s
    var pctTxt = st.maxed ? 'MAX' : (Math.round(ratio * 100) + '%')
    var coreTxt = st.maxed ? 'EXP MAX' : ('EXP ' + st.exp + ' / ' + st.need)
    var pw = strWidth(font, pctTxt) * kPct
    drawMiscIcon(g, 'star', x, txtY + Math.round(s), 0.8 * s)
    drawScaledAt(g, font, coreTxt, x + Math.round(6 * s), txtY, C.cream, true, kTxt, 'l', w - pw - Math.round(8 * s))
    drawScaledAt(g, font, pctTxt, x + w - Math.round(4 * s), txtY, C.goldHi, true, kPct, 'r', 0)
    // 세그먼트 바 (사선 12칸) — 컴팩트 높이 4 · 배경은 텍스처 1 blit
    var segH = Math.max(3, Math.round(4 * s))
    var segSkew = Math.max(1, Math.round(2 * s))
    var segs = 12
    var padX = Math.max(1, Math.round(s))
    var gap = Math.max(1, Math.round(2 * s))
    var innerW = w - padX * 2
    var segW = (innerW - gap * (segs - 1)) / segs
    if (segW < 1) return
    var sInnerH = segH - Math.round(2 * s)
    if (sInnerH < 2) sInnerH = 2
    var sy0 = segY + Math.round(s)
    var half = Math.max(1, Math.round(sInnerH * 0.45))
    var filled = ratio * segs
    var i, fx, ww, part
    var usedBg = blitFull(g, 'expBg', x, segY, w, segH)
    if (!usedBg) slantRowFill(g, x, segY, segH, segSkew, 0, segH, 0, w, C.ink)
    for (i = 0; i < segs; i++) {
      fx = x + padX + i * (segW + gap)
      if (!usedBg) slantRowFill(g, fx, sy0, sInnerH, Math.max(1, segSkew - 1), 0, sInnerH, 0, segW, C.xpTrack)
      ww = 0
      if (i < Math.floor(filled)) ww = segW
      else if (i === Math.floor(filled)) {
        part = filled - Math.floor(filled)
        ww = segW * part
      }
      if (ww > 0.5) {
        slantRowFill(g, fx, sy0, sInnerH, Math.max(1, segSkew - 1), 0, Math.min(half, sInnerH), 0, ww, C.xpHi)
        if (half < sInnerH) slantRowFill(g, fx, sy0, sInnerH, Math.max(1, segSkew - 1), half, sInnerH, 0, ww, C.xpMain)
      }
    }
    if (st.maxed) fillRect(g, x, segY + Math.round(1 * s), w, Math.max(1, Math.round(s)), withAlpha(0xFFFFF2B0, 220))
  }

  // ── 전용 포션 칸 2개 (체력/마나 바 바로 오른쪽 · 세로형 철제 프레임) ──
  //    [1] HP(붉은 플라스크) · [2] MP(푸른 플라스크) — 아이콘 · 개수(×N) · 쿨타임 덮개/초/게이지
  function numSafe(v, defVal) {
    var n = Number(v)
    return isFinite(n) ? n : defVal
  }
  function potionCli() {
    var P = (typeof global !== 'undefined' && global) ? global.RpgPotion : null
    if (!P || !P.cli) return null
    return P.cli
  }
  var potionSnap = null
  function refreshPotionSnap() {
    var cli = potionCli()
    var cnt = { hp: 0, mp: 0 }
    var healRem = 0, healCd = 12000, manaRem = 0, manaCd = 12000
    var c0 = null, ps = null
    if (cli) {
      try { if (typeof cli.counts === 'function') { c0 = cli.counts(); if (c0) cnt = c0 } } catch (e1) {}
      try {
        if (typeof cli.potionState === 'function') {
          ps = cli.potionState()
          if (ps) {
            healRem = numSafe(ps.healRem, 0)
            healCd = numSafe(ps.healCd, 12000)
            manaRem = numSafe(ps.manaRem, 0)
            manaCd = numSafe(ps.manaCd, 12000)
          }
        }
      } catch (e2) {}
    }
    potionSnap = {
      hp: numSafe(cnt.hp, 0), mp: numSafe(cnt.mp, 0),
      healRem: healRem, healCd: healCd, manaRem: manaRem, manaCd: manaCd
    }
  }
  function drawPotionCell(g, font, x, y, w, h, s, keyTxt, kind, count, rem, cd, now) {
    var isHp = kind === 'hp'
    var inset = Math.max(2, Math.round(3 * s))
    // 미리 구운 포션 칸(철제 프레임 + 안쪽 면 + 플라스크) 1 blit — 없으면 기존 fill 폴백
    if (!blitFull(g, isHp ? 'potionHp' : 'potionMp', x, y, w, h)) {
      drawIronFrame(g, x, y, w, h, s)
      fillChamfer(g, x + inset, y + inset, w - inset * 2, h - inset * 2, Math.max(1, Math.round(2 * s)), isHp ? (0xFF1B1012 | 0) : (0xFF0F1622 | 0))
      var fk = 1.05 * s
      var fw = 6 * fk
      drawPixScaled(g, PIX_FLASK, isHp ? PAL_FLASK_HP : PAL_FLASK_MP, x + Math.round((w - fw) / 2), y + Math.round(5.2 * s), fk)
    }
    var dim = !(count > 0)
    // 개수 (×N) — 아이콘 아래
    var cntK = 0.64 * s
    drawScaledAt(g, font, '×' + Math.max(0, Math.floor(count)), x + w / 2, y + Math.round(13.8 * s), dim ? C.greyDk : C.cream, true, cntK, 'c', w - Math.round(4 * s))
    // 쿨타임 덮개 · 남은 초 · 바닥 진행 게이지
    if (rem > 0) {
      fillRect(g, x + inset, y + inset, w - inset * 2, h - inset * 2, (0xAA0B0A09 | 0))
      var frac = cd > 0 ? clamp01(rem / cd) : 0
      var secTxt = (Math.ceil(rem / 100) / 10).toFixed(1)
      var secK = 0.6 * s
      drawScaledAt(g, font, secTxt, x + w / 2, y + Math.round((h - 8 * secK) / 2), C.goldHi, true, secK, 'c', w - Math.round(6 * s))
      var barH = Math.max(1, Math.round(2 * s))
      var barY = y + h - inset - barH
      var barW = w - inset * 2
      fillRect(g, x + inset, barY, barW, barH, (0xE60E0D0B | 0))
      var pw = Math.round(barW * (1 - frac))
      if (pw > 0) fillRect(g, x + inset, barY, pw, barH, C.gold)
    }
    // 단축키 명판 [1]/[2] — 칸 위쪽 가장자리에 겹쳐 단다 (2겹 사각 명판 = fill 2회)
    var kk = 0.52 * s
    var kt = '[' + keyTxt + ']'
    var kh = Math.round(8 * s)
    var kw = Math.round(strWidth(font, kt) * kk) + Math.round(5 * s)
    if (kw < Math.round(11 * s)) kw = Math.round(11 * s)
    var kx = Math.round(x + w / 2 - kw / 2)
    var ky = y - Math.round(4 * s)
    fillRect(g, kx, ky, kw, kh, C.bronze)
    fillRect(g, kx + 1, ky + 1, kw - 2, kh - 2, (0xFF211810 | 0))
    drawScaledAt(g, font, kt, kx + kw / 2, ky + Math.round((kh - 8 * kk) / 2), C.cream, true, kk, 'c', kw - Math.round(2 * s))
  }
  function drawPotionCells(g, font, x, y, w, h, s, now) {
    var p = potionSnap
    if (!p) { refreshPotionSnap(); p = potionSnap }
    var gap = Math.round(POT_GAP * s)
    drawPotionCell(g, font, x, y, w, h, s, '1', 'hp', p.hp, p.healRem, p.healCd, now)
    drawPotionCell(g, font, x + w + gap, y, w, h, s, '2', 'mp', p.mp, p.manaRem, p.manaCd, now)
  }

  // ── 하단 중앙 통합 클러스터 (본체 철제 프레임 + 크리스탈 · HP/MP · EXP) ──────
  function drawLeftCluster(g, font, lx, ly, lw, lh, s, now, hp, maxHp, absorb, st) {
    if (!blitFull(g, 'frame', lx, ly, lw, lh)) drawIronFrame(g, lx, ly, lw, lh, s)
    var pad = Math.max(2, Math.round(3 * s))
    var ix = lx + pad, iy = ly + pad
    var iw = lw - pad * 2, ih = lh - pad * 2
    var emW = Math.round(16 * s)
    drawCrystalEmblem(g, font, ix, iy, emW, ih, s, st.level, now)
    var bx = ix + emW + Math.round(2 * s)
    var bw = ix + iw - bx
    // 세로 배치 (설계 단위 · 컴팩트): HP 0~12 · MP 13~24 · EXP글자 26~31 · EXP칸 32~36  (안쪽 높이 38)
    // 사선 기울기(skew)만큼 오른쪽 폭을 비워 두어 게이지 윗변이 프레임 안쪽을 벗어나지 않게 한다
    var hpW = bw - Math.round(5 * s)
    var mpW = bw - Math.round(4 * s)
    var expW = bw - Math.round(4 * s)
    drawHpGauge(g, font, bx, iy, hpW, Math.max(6, Math.round(12 * s)), s, hp, maxHp, absorb, now)
    drawMpGauge(g, font, bx, iy + Math.round(13 * s), mpW, Math.max(5, Math.round(11 * s)), s, st.mana, st.manaMax, now)
    drawExpRow(g, font, bx, iy + Math.round(26 * s), iy + Math.round(32 * s), expW, s, st)
  }

  // ── 스킬 단축키 라벨 — SkillTabCore(startup_scripts/SkillTab_Shared_v1.js) 조회 ──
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
  // 현재 무기 트리 뱃지 — 이름과 강조색
  function skillTreeOf(jobNow, rStyle, wStyle, aStyle, mStyle, sStyle) {
    if (jobNow === 'rogue') return { tag: (rStyle === 'dual') ? '쌍도' : '단도', accent: (rStyle === 'dual') ? (0xFFE58AFF | 0) : (0xFFE5484D | 0) }
    if (jobNow === 'warrior') return { tag: (wStyle === 'greatsword') ? '대검' : '검방', accent: (wStyle === 'greatsword') ? (0xFFFF8C42 | 0) : (0xFFE7C96B | 0) }
    if (jobNow === 'archer') return { tag: (aStyle === 'shortbow') ? '단궁' : '장궁', accent: (aStyle === 'shortbow') ? (0xFF78F5C4 | 0) : (0xFF24BAD0 | 0) }
    if (jobNow === 'mage') return { tag: (mStyle === 'tome') ? '마도서' : '지팡이', accent: (mStyle === 'tome') ? (0xFFC29BFF | 0) : (0xFFFFB454 | 0) }
    if (jobNow === 'shaman') return { tag: (sStyle === 'fan') ? '부채' : '부적', accent: (sStyle === 'fan') ? (0xFF2EE6A8 | 0) : (0xFF66E6C7 | 0) }
    return null
  }

  // ── 우하단 스킬 슬롯 1칸 ────────────────────────────────────────
  function drawSkillSlot(g, font, x, y, ss, s, sk, rem, total, locked, noMana, ready, now, primed, accent, framed) {
    var flashA = (flashUntil[sk.id] || 0) > now ? ((flashUntil[sk.id] - now) / 350) : 0
    if (flashA < 0) flashA = 0
    if (flashA > 1) flashA = 1
    var ch = Math.max(1, Math.round(1.5 * s))
    var rim = Math.max(1, Math.round(1 * s))
    var rimCol = locked ? C.bronzeDk : (noMana ? (0xFF5E84B8 | 0) : (rem > 0 ? C.bronzeMid : (accent || C.bronze)))
    if (flashA > 0) rimCol = mixRgb(rimCol, C.goldHi, 0.75)
    var ix = x + rim, iy = y + rim, isz = ss - rim * 2
    var bw, bh1, bx1, bx2, rt
    if (!framed) {
      // 폴백 — 바깥 청동 림 + 안쪽 철제 홈 + 모서리 볼트 4개
      fillChamfer(g, x, y, ss, ss, ch, rimCol)
      fillChamfer(g, ix, iy, isz, isz, Math.max(0, ch - 1), C.ironDeep)
      bw = Math.max(1, Math.round(2 * s))
      bh1 = Math.max(1, Math.round(s))
      bx1 = x + ch
      bx2 = x + ss - ch - bw
      fillRect(g, bx1, y, bw, bh1, C.bronzeHi)
      fillRect(g, bx2, y, bw, bh1, C.bronzeHi)
      fillRect(g, bx1, y + ss - bh1, bw, bh1, C.bronzeHi)
      fillRect(g, bx2, y + ss - bh1, bw, bh1, C.bronzeHi)
    } else {
      // 텍스처에 구운 슬롯 프레임 위에 상태 색 림만 얇게 덧칠 (4줄)
      rt = Math.max(1, Math.round(s))
      fillRect(g, x + ch, y, ss - ch * 2, rt, rimCol)
      fillRect(g, x + ch, y + ss - rt, ss - ch * 2, rt, rimCol)
      fillRect(g, x, y + ch, rt, ss - ch * 2, rimCol)
      fillRect(g, x + ss - rt, y + ch, rt, ss - ch * 2, rimCol)
    }
    // 아이콘 (12×12 → 슬롯 안쪽 크기 · 아틀라스 텍스처 1 blit)
    drawSkillIconScaled(g, sk.id, ix, iy, isz / 12)
    // 상태 덮개
    var frac, veilH, progW, txt, bh, barY, dx, dy, ds, kCd, kM, kLk, lkK, lkTxt, lkW
    if (locked) {
      fillRect(g, ix, iy, isz, isz, (0xC2080810 | 0))
      lkK = (isz * 0.36) / 8
      drawMiscIcon(g, 'lock', ix + Math.round((isz - 7 * lkK) / 2), iy + Math.round(isz * 0.08), lkK)
      // 18px 슬롯 — 'Lv.20' 한 줄을 내부 폭에 맞춰 그린다
      kLk = 0.58 * s
      lkTxt = 'Lv.' + (sk.unlock || 1)
      lkW = strWidth(font, lkTxt) * kLk
      if (lkW > isz && lkW > 0) kLk = kLk * (isz / lkW)
      drawScaledAt(g, font, lkTxt, ix + isz / 2, iy + isz - Math.round(8 * kLk) - Math.round(0.5 * s), C.goldHi, true, kLk, 'c', isz)
    } else if (rem > 0) {
      frac = total > 0 ? clamp01(rem / total) : 0
      veilH = Math.max(1, Math.round(isz * frac))
      fillRect(g, ix, iy, isz, veilH, (0xAA0B0A09 | 0))
      // 바닥 쿨타임 진행 게이지
      bh = Math.max(1, Math.round(2 * s))
      barY = iy + isz - bh - Math.max(1, Math.round(s))
      fillRect(g, ix, barY, isz, bh, (0xE60E0D0B | 0))
      progW = Math.round(isz * (1 - frac))
      if (progW > 0) fillRect(g, ix, barY, progW, bh, C.gold)
      txt = (Math.ceil(rem / 100) / 10).toFixed(1)
      kCd = 0.78 * s
      drawScaledAt(g, font, txt, ix + isz / 2, iy + Math.round((isz - 8 * kCd) / 2), C.goldHi, true, kCd, 'c', isz)
    } else if (noMana) {
      fillRect(g, ix, iy, isz, isz, (0x9A101A24 | 0))
      kM = 0.62 * s
      drawScaledAt(g, font, '마나', ix + isz / 2, iy + Math.round(isz * 0.16), C.skyBlue, true, kM, 'c', isz - 2)
      drawScaledAt(g, font, '부족', ix + isz / 2, iy + Math.round(isz * 0.56), C.skyBlue, true, kM, 'c', isz - 2)
    } else if (ready) {
      // 준비 완료 — 작은 에메랄드 점(오른쪽 위)
      ds = Math.max(2, Math.round(3 * s))
      dx = ix + isz - ds - Math.round(1 * s)
      dy = iy + Math.round(1 * s)
      fillRect(g, dx, dy, ds, ds, C.ink)
      fillRect(g, dx, dy, ds - 1, ds - 1, C.ready)
      fillRect(g, dx, dy, ds - 2, Math.max(1, ds - 2), C.readyHi)
    }
    // 방금 발동 — 금빛 테두리 번쩍임
    if (flashA > 0) {
      fillRect(g, ix, iy, isz, isz, withAlpha(0xFFFFF2B0, Math.round(flashA * 70)))
      var gcol = withAlpha(0xFFFFE58A, Math.round(flashA * 220))
      var et = Math.max(1, Math.round(s))
      fillRect(g, x - et, y - et, ss + et * 2, et, gcol)
      fillRect(g, x - et, y + ss, ss + et * 2, et, gcol)
      fillRect(g, x - et, y - et, et, ss + et * 2, gcol)
      fillRect(g, x + ss, y - et, et, ss + et * 2, gcol)
    }
    // 법사 스킬 선택(프라이밍) — 황금 이중 발광 + ▶ 마커
    if (primed) {
      var pc1 = Math.floor(Number(primed.c1) || 0) & 0xFFFFFF
      var pulse = 0.72 + 0.28 * Math.sin(now / 170)
      var glowA = Math.round(210 * pulse)
      var e1 = Math.max(1, Math.round(s))
      fillRect(g, x - e1, y - e1, ss + 2 * e1, e1, withAlpha(0xFFFFD96A, glowA))
      fillRect(g, x - e1, y + ss, ss + 2 * e1, e1, withAlpha(0xFFFFD96A, glowA))
      fillRect(g, x - e1, y - e1, e1, ss + 2 * e1, withAlpha(0xFFFFD96A, glowA))
      fillRect(g, x + ss, y - e1, e1, ss + 2 * e1, withAlpha(0xFFFFD96A, glowA))
      fillRect(g, ix, iy, isz, e1, withAlpha(0xFF000000 | pc1, 235))
      fillRect(g, ix, iy + isz - e1, isz, e1, withAlpha(0xFF000000 | pc1, 235))
      fillRect(g, ix, iy, e1, isz, withAlpha(0xFF000000 | pc1, 235))
      fillRect(g, ix + isz - e1, iy, e1, isz, withAlpha(0xFF000000 | pc1, 235))
      var mkS = Math.max(3, Math.round(4 * s))
      var mkX = x + ss - mkS - Math.round(1.5 * s), mkY = y + Math.round(2 * s)
      var mkT = Math.max(1, Math.round(s))
      fillRect(g, mkX, mkY, mkS, mkT, C.goldHi)
      fillRect(g, mkX + mkT, mkY + mkT, mkS - mkT * 2, mkT, C.goldHi)
      fillRect(g, mkX, mkY + mkT * 2, mkS, mkT, C.goldHi)
    }
  }

  // ── 무기 트리 뱃지 — 스킬 바 왼쪽 소형 탭 (고정 폭 38×16 · 다이아 마커 + 트리 이름) ──
  function drawTreeBadge(g, font, rx, ry, rh, s, tree, accent) {
    if (!tree || !tree.tag) return
    var bw = Math.round(BADGE_W * s), bh = Math.round(BADGE_H * s)
    var bgap = Math.round(BADGE_GAP * s)
    var bx = rx - bgap - bw
    var by = ry + Math.round((rh - bh) / 2)
    drawPlate(g, bx, by, bw, bh, Math.max(1, Math.round(2 * s)), C.bronze, (0xFF17181B | 0))
    fillRect(g, bx + Math.round(3 * s), by + 1, bw - Math.round(6 * s), Math.max(1, Math.round(s * 0.8)), withAlpha(accent, 200))
    var tkk = 0.62 * s
    var ttw = strWidth(font, tree.tag) * tkk
    var dmk = Math.max(3, Math.round(4.5 * s))
    var dgap = Math.round(2 * s)
    var innerW = dmk + dgap + ttw
    var maxIn = bw - Math.round(4 * s)
    if (innerW > maxIn) innerW = maxIn
    var cx0 = Math.round(bx + (bw - innerW) / 2)
    var dmy = by + Math.round((bh - dmk) / 2)
    // 다이아 마커
    fillRect(g, cx0 + Math.round(dmk * 0.2), dmy, dmk - Math.round(dmk * 0.4), dmk, accent)
    fillRect(g, cx0, dmy + Math.round(dmk * 0.2), dmk, dmk - Math.round(dmk * 0.4), accent)
    fillRect(g, cx0 + Math.round(dmk * 0.35), dmy + Math.round(dmk * 0.35), Math.max(1, Math.round(dmk * 0.3)), Math.max(1, Math.round(dmk * 0.3)), withAlpha(0xFFFFFFFF, 170))
    var tx0 = cx0 + dmk + dgap
    drawScaledAt(g, font, tree.tag, tx0, by + Math.round((bh - 8 * tkk) / 2), C.cream, true, tkk, 'l', bw - (tx0 - bx) - Math.round(2 * s))
  }

  // ── 하단 중앙 컴팩트 스킬 바 (왼쪽 트리 뱃지 탭 + 철제 프레임 5슬롯 + 키캡) ──────
  //   2026-12-23: 우하단 → 하단 클러스터 바로 위 중앙. 슬롯 18px · 바 108×30 · 뱃지 탭 38×16
  //   view: refreshHudSnap 이 tick 마다 만들어 둔 { list, keyLabels, tree, accent, primed }
  function drawSkillBar(g, font, rx, ry, rw, rh, s, now, view, st) {
    if (!view || !st) return false
    var list = view.list
    var count = list.length
    if (!count) return false
    var tree = view.tree
    var accent = view.accent
    var framed = blitFull(g, 'skillBar', rx, ry, rw, rh)
    if (!framed) drawIronFrame(g, rx, ry, rw, rh, s)
    var pad = Math.round(SLOT_PAD * s)
    var padTop = Math.round(SKILL_PAD_TOP * s)
    var ss = Math.round(SLOT_SZ * s)
    var gap = Math.round(SLOT_GAP * s)
    var slotY = ry + padTop
    var ps = view.primed
    var primedId = (ps && ps.skill) ? String(ps.skill) : ''
    var i, sx, sk, rem, total, locked, cost, noMana, ready, isPrimed
    var keyLabel, kk, kw, kw2, kh, kx, ky
    for (i = 0; i < count; i++) {
      sk = list[i]
      sx = rx + pad + i * (ss + gap)
      rem = (cdUntil[sk.id] || 0) - now
      if (rem < 0) rem = 0
      total = Number(sk.cooldownMs)
      if (!(total > 0)) total = Math.max(1, Number(sk.cooldownSec || 1) * 1000)
      locked = st.level < (sk.unlock || 1)
      cost = Math.max(0, Number(sk.manaCost) || 0)
      noMana = !locked && rem <= 0 && cost > 0 && st.mana < cost
      ready = !locked && rem <= 0 && !noMana
      isPrimed = !!(primedId && String(sk.id) === primedId && !locked && rem <= 0)
      drawSkillSlot(g, font, sx, slotY, ss, s, sk, rem, total, locked, noMana, ready, now, isPrimed ? ps : null, accent, framed)
      // 키캡 명판 — 슬롯 아래 가장자리에 겹쳐 단 소형 명판 (18px 슬롯용 · 높이 9 · 글자 0.62)
      keyLabel = view.keyLabels[i] || ''
      kk = 0.62 * s
      kw = Math.round(10 * s)
      if (keyLabel) {
        kw2 = Math.round(strWidth(font, keyLabel) * kk) + Math.round(6 * s)
        if (kw2 > kw) kw = kw2
      }
      kh = Math.round(9 * s)
      kx = Math.round(sx + ss / 2 - kw / 2)
      ky = slotY + ss - Math.round(2 * s)
      fillRect(g, kx, ky, kw, kh, locked ? C.bronzeDk : C.bronze)
      fillRect(g, kx + 1, ky + 1, kw - 2, kh - 2, (0xFF211810 | 0))
      if (keyLabel) {
        drawScaledAt(g, font, keyLabel, kx + kw / 2, ky + Math.round((kh - 8 * kk) / 2), locked ? C.grey : C.cream, true, kk, 'c', kw - 4)
      }
    }
    // 트리 뱃지 — 스킬 바 왼쪽 소형 탭 (바 높이에 세로 중앙 정렬)
    if (tree && tree.tag) drawTreeBadge(g, font, rx, ry, rh, s, tree, accent)
    return true
  }

  // ── HUD 전체 배치 — 하단 중앙 클러스터 + 오른쪽 포션 칸 2개 + 그 위 중앙 컴팩트 스킬 바 ──
  function drawHud(g, font, w, h, now, snap) {
    var s = hudScaleFor(w, h)
    var lw = Math.round(MAIN_W * s), lh = Math.round(LEFT_H * s)
    var pw = Math.round(POT_W * s), ph = Math.round(POT_H * s)
    var join = Math.round(POT_JOIN * s)
    var groupW = lw + join + pw * 2 + Math.round(POT_GAP * s)
    var lx = Math.round((w - groupW) / 2)
    if (lx < PADX) lx = PADX
    var ly = h - PADB - lh
    drawLeftCluster(g, font, lx, ly, lw, lh, s, now, snap.hp, snap.maxHp, snap.absorb, snap.st)
    // 본체 클러스터 바로 오른쪽 — 전용 포션 칸 2개([1] HP · [2] MP)
    var px = lx + lw + join
    var py = ly + Math.max(2, Math.round(3 * s))
    drawPotionCells(g, font, px, py, pw, ph, s, now)
    if (snap.view) {
      // 스킬 바 — 하단 클러스터 바로 위·수평 중앙 정렬 (트리 뱃지 탭 + 스킬 바 합폭 148 = 하단 합폭)
      var sw = Math.round(SKILL_W * s), sh = Math.round(SKILL_H * s)
      var bw = Math.round(BADGE_W * s), bgap = Math.round(BADGE_GAP * s)
      var topW = bw + bgap + sw
      var tx = Math.round((w - topW) / 2)
      if (tx < PADX) tx = PADX
      var gap = Math.round(SKILL_GAP * s)
      var ry = ly - gap - sh
      var rx = tx + bw + bgap
      drawSkillBar(g, font, rx, ry, sw, sh, s, now, snap.view, snap.st)
    }
  }

  // ── tick 마다 한 번만 계산하는 HUD 스냅숏 (렌더는 읽기만 한다) ──────
  var hudSnap = null
  function buildSkillView(st) {
    if (!S || !st.job) return null
    var jobNow = String(st.job)
    var rStyle = (jobNow === 'rogue') ? rogueStyleNow() : ''
    var wStyle = (jobNow === 'warrior') ? warriorStyleNow() : ''
    var aStyle = (jobNow === 'archer') ? archerStyleNow() : ''
    var mStyle = (jobNow === 'mage') ? mageStyleNow() : ''
    var sStyle = (jobNow === 'shaman') ? shamanStyleNow() : ''
    var listStyle = (jobNow === 'rogue') ? rStyle : ((jobNow === 'warrior') ? wStyle : ((jobNow === 'archer') ? aStyle : ((jobNow === 'mage') ? mStyle : sStyle)))
    var list = null
    try { list = S.forJob(st.job, listStyle) } catch (eL) { list = null }
    if (!list || list.length === 0) return null
    var count = list.length
    if (count > 5) count = 5
    var arr = []
    var keys = []
    var i, sk
    for (i = 0; i < count; i++) {
      sk = list[i]
      arr.push(sk)
      keys.push(keycapLabelOf(sk.id))
    }
    var tree = skillTreeOf(jobNow, rStyle, wStyle, aStyle, mStyle, sStyle)
    return { list: arr, keyLabels: keys, tree: tree, accent: tree ? tree.accent : C.bronze, primed: primedSkillOf() }
  }
  function refreshHudSnap() {
    if (!mc || !mc.player) { hudSnap = null; return }
    var now = Date.now()
    var hp = 20, maxHp = 20, absorb = 0
    try { hp = Number(mc.player.getHealth()); if (!isFinite(hp)) hp = 20 } catch (eHp) {}
    try { maxHp = Number(mc.player.getMaxHealth()); if (!(maxHp > 0)) maxHp = 20 } catch (eMx) {}
    try { absorb = Number(mc.player.getAbsorptionAmount()); if (!isFinite(absorb)) absorb = 0 } catch (eAb) {}
    var st = resolveState()
    // 피격 감지 — 체력이 줄면 체력바를 번쩍인다
    if (lastHp >= 0 && hp < lastHp - 0.001) hitFlashUntil = now + 380
    lastHp = hp
    // 마나 사용 감지 — 마나가 줄면 마나바를 번쩍인다
    if (lastMana >= 0 && st.mana < lastMana - 0.5 && st.manaMax > 0) manaFlashUntil = now + 320
    lastMana = st.mana
    refreshPotionSnap()
    hudSnap = { hp: hp, maxHp: maxHp, absorb: absorb, st: st, at: now, view: buildSkillView(st) }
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
    var snap = hudSnap
    if (!snap) {
      refreshHudSnap()
      snap = hudSnap
      if (!snap) return
    }
    drawHud(g, font, size.w, size.h, now, snap)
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

  // ══════════════════════════════════════════════════════════════
  // 5) RRPG 핫바 잠금 — 바닐라 핫바 숨김 + 1번 칸(무기) 고정 + 키 3~9 무시 + 휠 차단
  //    · RRPG(kubejs:rrpg) 에서만. 키 1/2 는 RpgPotionQuick_Client_v1.js 가 HP/MP 포션으로 가로챈다.
  //    · 생활 월드에서는 아무것도 가로채지 않는다 — 바닐라 핫바·키·휠 100% 복구.
  // ══════════════════════════════════════════════════════════════
  var HOTBAR_IGNORE_KEYS = { 51: true, 52: true, 53: true, 54: true, 55: true, 56: true, 57: true }  // 숫자키 3~9
  var KEY_EVENT_CLS = 'net.neoforged.neoforge.client.event.InputEvent$Key'
  var SCROLL_EVENT_CLS = 'net.neoforged.neoforge.client.event.InputEvent$MouseScrollingEvent'
  function playerInventory() {
    if (!mc || !mc.player) return null
    var inv = null
    try { if (typeof mc.player.getInventory === 'function') inv = mc.player.getInventory() } catch (e0) { inv = null }
    if (!inv) { try { inv = mc.player.inventory } catch (e1) { inv = null } }
    return inv
  }
  function selectedSlotNow() {
    var inv = playerInventory()
    if (!inv) return -1
    var v = NaN
    try { v = Number(inv.selected) } catch (e0) { v = NaN }
    if (isNaN(v)) { try { v = Number(inv.selectedSlot) } catch (e1) { v = NaN } }
    return isNaN(v) ? -1 : Math.floor(v)
  }
  function drainHotbarKeyClicks() {
    var arr = null
    try { arr = mc.options.keyHotbarSlots } catch (e0) { arr = null }
    if (!arr) return
    var i, km, n
    for (i = 0; i < arr.length; i++) {
      km = arr[i]
      if (!km) continue
      try {
        if (typeof km.consumeClick === 'function') {
          n = 0
          while (n < 8 && km.consumeClick()) n++
        }
      } catch (e1) {}
      try { if (typeof km.setDown === 'function') km.setDown(false) } catch (e2) {}
    }
  }
  var CarriedItemPacketCls = null
  var carriedPacketTried = false
  function sendCarriedSlotToServer(slot) {
    // 바닐라 핫바 키·휠 전환은 클라+서버를 함께 바꾸므로, 강제로 되돌릴 때는 서버에도 슬롯 0 을 알려야
    // 서버 스크립트(RpgJob_Server · RpgLevel_Server 등)가 읽는 selected 가 어긋나지 않는다.
    try {
      if (!carriedPacketTried) {
        carriedPacketTried = true
        try { CarriedItemPacketCls = Java.loadClass('net.minecraft.network.protocol.game.ServerboundSetCarriedItemPacket') } catch (eP) { CarriedItemPacketCls = null }
      }
      if (!CarriedItemPacketCls) return false
      var conn = null
      try { conn = mc.player.connection } catch (eC) { conn = null }
      if (!conn || typeof conn.send !== 'function') return false
      conn.send(new CarriedItemPacketCls(Math.floor(Number(slot) || 0)))
      return true
    } catch (eSnd) { return false }
  }
  function forceSlotZero() {
    var inv = playerInventory()
    if (!inv) return
    if (selectedSlotNow() !== 0) {
      try { inv.selected = 0 } catch (e0) {}
      if (selectedSlotNow() !== 0) { try { inv.selectedSlot = 0 } catch (e1) {} }
      if (selectedSlotNow() === 0) sendCarriedSlotToServer(0)
    }
  }
  function canLockHotbarNow() {
    if (!mc || !mc.player) return false
    if (!isRrpgClient()) return false
    return true
  }
  function onHotbarKeyEvent(event) {
    try {
      var key = 0, action = 0
      try { key = Number(event.getKey()) } catch (e0) { key = Number(event.key) || 0 }
      try { action = Number(event.getAction()) } catch (e1) { action = Number(event.action) || 0 }
      if (action !== 1) return
      if (!HOTBAR_IGNORE_KEYS[key]) return
      if (!canLockHotbarNow()) return
      try { if (mc.screen != null) return } catch (eS) {}
      try { if (typeof event.setCanceled === 'function') event.setCanceled(true) } catch (eC) {}
      drainHotbarKeyClicks()
      forceSlotZero()
    } catch (e) { logOnce('hotbarkey', e) }
  }
  function onMouseScrollEvent(event) {
    try {
      if (!canLockHotbarNow()) return
      try { if (mc.screen != null) return } catch (eS) {}
      try { if (typeof event.setCanceled === 'function') event.setCanceled(true) } catch (eC) {}
      drainHotbarKeyClicks()
      forceSlotZero()
    } catch (e) { logOnce('scroll', e) }
  }
  try {
    if (typeof NativeEvents !== 'undefined' && NativeEvents && typeof NativeEvents.onEvent === 'function') {
      NativeEvents.onEvent(KEY_EVENT_CLS, function (event) { onHotbarKeyEvent(event) })
      NativeEvents.onEvent(SCROLL_EVENT_CLS, function (event) { onMouseScrollEvent(event) })
    }
  } catch (eRegLock) { logOnce('lockReg', eRegLock) }

  function onClientTick() {
    try {
      if (!mc || !mc.player) return
      if (!isRrpgClient()) {
        lastHp = -1
        lastMana = -1
        hudSnap = null
        return
      }
      // RRPG — 항상 1번 칸(무기) 고정 + 2~9 칸 클릭 대기열 비움
      drainHotbarKeyClicks()
      forceSlotZero()
      // HP/MP/EXP/포션/스킬 스타일 등 상태 계산은 tick 에서만
      refreshHudSnap()
    } catch (e) { logOnce('tick', e) }
  }
  try {
    if (typeof ClientEvents !== 'undefined' && ClientEvents && typeof ClientEvents.tick === 'function') {
      ClientEvents.tick(function () { onClientTick() })
    }
  } catch (eRegTick) { console.error(TAG + ' ClientEvents.tick 등록 실패: ' + eRegTick) }

  console.info(TAG + '클라 v1 준비 완료 (RRPG 전용 바닐라 HUD 6종 숨김[+핫바] · 4번 다크 판타지 HUD — 하단 중앙 컴팩트 클러스터[크리스탈 Lv · 사선 HP/MP · 세그먼트 EXP] + 오른쪽 전용 포션 칸[[1] HP · [2] MP] + 바로 위 중앙 컴팩트 스킬 바[18px 5슬롯 · 왼쪽 트리 뱃지 탭] · 핫바 1번칸 고정·키3~9 무시·휠 차단·채팅/액션바 HUD 위로 · 생활 월드 기본 UI 복귀)')
})()
