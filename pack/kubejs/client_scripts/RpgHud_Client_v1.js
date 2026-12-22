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
//          · 바로 아래 밀착 도킹된 포션 퀵슬롯 [1] HP ×N · [2] MP ×N (RpgPotionQuick 연동)
//      · 우하단 스킬 바 — 현재 무기 트리 뱃지(단도·쌍도·검방·대검·단궁·장궁·지팡이·마도서·부적·부채)
//          + 철제 프레임 스킬 5슬롯(아이콘 · 단축키 키캡 · 쿨타임 덮개/초 · 잠김 Lv.N · 마나 부족 · 발동 번쩍임)
//   ※ 기존 RpgSkill_Client_v1.js 의 마나 바는 이 파일로 통합했다(중복 표시 없음).
//   ※ 새 단축키는 없다. 생활 월드에서는 HUD 자체를 그리지 않는다.
//   ※ GUI 스케일(1080p GUI 2·3·4 · 창모드)에 따라 클러스터 크기를 비례 보정해
//      좌하단 · 우하단이 중앙 핫바나 서로 겹치지 않게 맞춘다.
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
  // 12×12 스킬 아이콘을 슬롯 안쪽 크기에 맞춰 배율 확대
  function drawSkillIconScaled(g, id, x, y, k) {
    var kk = Number(k)
    if (!(kk > 0)) kk = 1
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
  // 4) HUD 그리기 — 4번 클래식 다크 판타지
  //    좌하단 통합 클러스터(크리스탈 Lv · 사선 HP/MP · 세그먼트 EXP · 포션 도킹)
  //    우하단 스킬 바(트리 뱃지 · 철제 프레임 5슬롯 · 키캡)
  // ══════════════════════════════════════════════════════════════
  var PADX = 4
  var PADB = 4
  var HOTBAR_HALF = 91     // 바닐라 핫바 절반 폭(182/2)
  var LEFT_W = 142         // 좌하단 클러스터 기준 폭(설계 단위 · s=1)
  var LEFT_H = 61
  var SLOT_SZ = 24
  var SLOT_GAP = 3
  var SLOT_PAD = 3
  var SKILL_W = SLOT_SZ * 5 + SLOT_GAP * 4 + SLOT_PAD * 2   // 138
  var SKILL_H = 38

  // GUI 폭에 따른 비례 배율 — 1080p GUI 2(960) · 3(640) · 4(480) 모두 같은 물리 크기.
  //   좌우 여유(화면 끝 ~ 핫바)를 넘지 않게 상한을 건다.
  function hudScaleFor(w, h) {
    var side = Math.floor(w / 2) - HOTBAR_HALF - PADX - 1
    if (side < 40) side = 40
    var s = w / 480
    var fit = side / LEFT_W
    if (s > fit) s = fit
    var fitR = side / SKILL_W
    if (s > fitR) s = fitR
    var fitH = (h * 0.46) / LEFT_H
    if (s > fitH) s = fitH
    if (s > 2.4) s = 2.4
    if (s < 0.45) s = 0.45
    return s
  }

  // 단조 철제 프레임 — 바깥 청동 테두리 · 어두운 홈 · 철판(윗면 반사) · 모서리 리벳
  function drawIronFrame(g, x, y, w, h, s) {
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
    var sc = (20 * s) / 19
    var cw = 19 * sc
    var chh = CRYSTAL_ROWS * sc
    var cx0 = x + (w - cw) / 2
    var pedH = Math.max(2, Math.round(3 * s))
    var cy0 = y + Math.round((h - chh - pedH) / 2)
    var midX = cx0 + cw / 2
    var midY = cy0 + chh / 2
    // 은은한 로즈 기운
    drawDiamond(g, midX, midY, Math.round(10 * s), withAlpha(0xFFE85A7A, 26))
    try {
      g.pose().pushPose()
      g.pose().translate(Math.round(cx0), Math.round(cy0), 0)
      g.pose().scale(sc, sc, 1)
      drawCrystalRef(g)
      try { g.pose().popPose() } catch (eP4) {}
    } catch (e0) { drawCrystalRef(g) }
    // 받침대
    var pw = Math.round(16 * s)
    var px = Math.round(midX - pw / 2)
    var py = Math.round(cy0 + chh + Math.round(s))
    fillRect(g, px - Math.round(2 * s), py, pw + Math.round(4 * s), pedH, C.bronzeDk)
    fillRect(g, px, py, pw, Math.max(1, pedH - Math.round(s)), C.bronze)
    fillRect(g, px + Math.round(2 * s), py, pw - Math.round(4 * s), Math.max(1, Math.round(s)), C.bronzeHi)
    // Lv 명판 (짙은 띠 + 금테)
    var bw = Math.round(17 * s), bh = Math.round(17 * s)
    var bx = Math.round(midX - bw / 2), by = Math.round(midY - bh / 2)
    drawPlate(g, bx, by, bw, bh, Math.max(1, Math.round(2 * s)), withAlpha(0xFFE8C27A, 225), (0xE01A0A12 | 0))
    var kLv = 0.58 * s
    drawScaledAt(g, font, 'Lv.', midX, by + Math.round(2 * s), C.creamDim, true, kLv, 'c', bw - 4)
    var kNum = 0.92 * s
    drawScaledAt(g, font, String(level), midX, by + Math.round(2 * s + 8 * kLv + 1 * s), C.white, true, kNum, 'c', bw - 4)
  }

  // ── 사선 게이지 공통 (기울어진 평행사변형 철제 트랙 + 밝기 3단 채움) ──
  function drawSlantGauge(g, x, y, w, h, skew, th, ratio, cols, frameCol) {
    var r = clamp01(ratio)
    // 바깥 철제 테두리
    slantRowFill(g, x, y, h, skew, 0, h, 0, w, frameCol)
    slantRowFill(g, x, y, h, skew, 0, Math.max(1, Math.round(th * 0.5)), 0, w, mixRgb(0xFFF0D590, frameCol, 0.3))
    slantRowFill(g, x, y, h, skew, h - 1, h, 0, w, C.bronzeDk)
    // 안쪽 트랙
    var iy0 = th, iy1 = h - th
    if (iy1 <= iy0) iy1 = iy0 + 1
    var iw = w - th * 2
    if (iw < 2) return
    slantRowFill(g, x, y, h, skew, iy0, iy1, th, iw, cols.track)
    slantRowFill(g, x, y, h, skew, iy0, Math.min(iy1, iy0 + 1), th, iw, withAlpha(0x000000, 120))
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
    // 25% 눈금 3개
    if (h >= 8) {
      var k, nx
      for (k = 1; k <= 3; k++) {
        nx = th + Math.round(iw * k / 4)
        slantRowFill(g, x, y, h, skew, iy0, iy1, nx, 1, (0x4C000000 | 0))
      }
    }
  }

  // 좌하단 체력 게이지 — 흡수 금색 · 피격 번쩍임 · 저체력 맥박
  var lastHp = -1
  var hitFlashUntil = 0
  function drawHpGauge(g, font, x, y, w, h, s, hp, maxHp, absorb, now) {
    var ratio = maxHp > 0 ? hp / maxHp : 0
    ratio = clamp01(ratio)
    var low = ratio <= 0.3
    var flashA = hitFlashUntil > now ? (hitFlashUntil - now) / 380 : 0
    if (flashA < 0) flashA = 0
    if (flashA > 1) flashA = 1
    var skew = Math.round(5 * s)
    var th = Math.max(1, Math.round(2 * s))
    var shake = 0
    if (flashA > 0) shake = Math.round(Math.sin(now / 16) * 1.3 * s * Math.min(1, flashA * 1.6))
    var bx = x + shake
    var cols = low
      ? { hi: C.hpLowHi, mid: C.hpLowMain, lo: C.hpLowLo, track: C.hpTrack, edge: withAlpha(0xFFFFC9A8, 220) }
      : { hi: C.hpHi, mid: C.hpMain, lo: C.hpLo, track: C.hpTrack, edge: withAlpha(0xFFFFD9C2, 200) }
    var frame = C.bronze
    if (low) {
      var pulse = 0.5 + 0.5 * Math.sin(now / 140)
      frame = withAlpha(0xFFE2583C, Math.round(150 + 100 * pulse))
    }
    drawSlantGauge(g, bx, y, w, h, skew, th, ratio, cols, frame)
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
    // 피격 강조 — 흰 섬광 + 밝은 테두리 맥박
    if (flashA > 0) {
      slantRowFill(g, bx, y, h, skew, th, h - th, th, w - th * 2, withAlpha(0xFFFFFF, Math.round(flashA * 120)))
      var ec = withAlpha(0xFFFFD9C8, Math.round(flashA * 235))
      slantRowFill(g, bx, y, h, skew, 0, 1, 0, w, ec)
      slantRowFill(g, bx, y, h, skew, h - 1, h, 0, w, ec)
      slantRowFill(g, bx, y, h, skew, 0, h, 0, 1, ec)
      slantRowFill(g, bx, y, h, skew, 0, h, w - 1, 1, ec)
    }
    // 아이콘 · 라벨 · 수치
    var labelK = 0.8 * s
    var midOff = Math.round(skew / 2)
    var cy = y + Math.round((h - 8 * labelK) / 2)
    drawPixScaled(g, PIX_HEART, PAL_HEART, bx + midOff + Math.round(4 * s), y + Math.round((h - 6 * s) / 2), s)
    drawScaled(g, font, 'HP', bx + midOff + Math.round(13 * s), cy, C.cream, true, labelK)
    var valK = 0.86 * s
    var valTxt = Math.max(0, Math.ceil(hp)) + ' / ' + Math.max(1, Math.ceil(maxHp))
    var rightX = bx + w - Math.round(2 * s)
    var vy = y + Math.round((h - 8 * valK) / 2)
    var vw = drawScaledAt(g, font, valTxt, rightX, vy, C.cream, true, valK, 'r', 0)
    if (absorb >= 0.5) {
      drawScaledAt(g, font, '+' + Math.ceil(absorb), rightX - vw - Math.round(3 * s), vy, C.goldHi, true, valK, 'r', 0)
    }
  }

  // 좌하단 마나 게이지 — 전 직업 · 사용 직후 파란 번쩍임
  var lastMana = -1
  var manaFlashUntil = 0
  function drawMpGauge(g, font, x, y, w, h, s, mana, manaMax, now) {
    var ratio = manaMax > 0 ? mana / manaMax : 0
    ratio = clamp01(ratio)
    var low = ratio <= 0.2
    var skew = Math.round(4 * s)
    var th = Math.max(1, Math.round(2 * s))
    var cols = low
      ? { hi: C.mpLowHi, mid: C.mpLowMain, lo: C.mpLowLo, track: C.mpTrack, edge: withAlpha(0xFFE0D0FF, 200) }
      : { hi: C.mpHi, mid: C.mpMain, lo: C.mpLo, track: C.mpTrack, edge: withAlpha(0xFFCFE6FF, 200) }
    var frameCol = low ? mixRgb(C.bronze, C.mpLowHi, 0.55) : C.bronze
    drawSlantGauge(g, x, y, w, h, skew, th, ratio, cols, frameCol)
    var flashA = manaFlashUntil > now ? (manaFlashUntil - now) / 320 : 0
    if (flashA > 0) {
      if (flashA > 1) flashA = 1
      slantRowFill(g, x, y, h, skew, th, h - th, th, w - th * 2, withAlpha(0xFF9CD0FF, Math.round(flashA * 110)))
      var ec = withAlpha(0xFF9CD0FF, Math.round(flashA * 200))
      slantRowFill(g, x, y, h, skew, 0, 1, 0, w, ec)
      slantRowFill(g, x, y, h, skew, h - 1, h, 0, w, ec)
    }
    var labelK = 0.76 * s
    var midOff = Math.round(skew / 2)
    var cy = y + Math.round((h - 8 * labelK) / 2)
    drawPixScaled(g, PIX_DROP, PAL_DROP, x + midOff + Math.round(4 * s), y + Math.round((h - 7 * s) / 2), s)
    drawScaled(g, font, 'MP', x + midOff + Math.round(12 * s), cy, C.cream, true, labelK)
    var valK = 0.8 * s
    var valTxt = Math.floor(Math.max(0, mana)) + ' / ' + Math.max(0, Math.floor(manaMax))
    drawScaledAt(g, font, valTxt, x + w - Math.round(2 * s), y + Math.round((h - 8 * valK) / 2), C.cream, true, valK, 'r', 0)
  }

  // 좌하단 세그먼트 EXP 바 — EXP 현재 / 필요 · % (만렙 MAX)
  function drawExpRow(g, font, x, txtY, segY, w, s, st) {
    var ratio = 1
    if (!st.maxed) ratio = st.need > 0 ? st.exp / st.need : 0
    ratio = clamp01(ratio)
    var kTxt = 0.72 * s
    var kPct = 0.78 * s
    var pctTxt = st.maxed ? 'MAX' : (Math.round(ratio * 100) + '%')
    var coreTxt = st.maxed ? 'EXP MAX' : ('EXP ' + st.exp + ' / ' + st.need)
    var pw = strWidth(font, pctTxt) * kPct
    drawPixScaled(g, PIX_STAR, PAL_STAR, x, txtY + Math.round(s), 0.9 * s)
    drawScaledAt(g, font, coreTxt, x + Math.round(7 * s), txtY, C.cream, true, kTxt, 'l', w - pw - Math.round(10 * s))
    drawScaledAt(g, font, pctTxt, x + w, txtY, C.goldHi, true, kPct, 'r', 0)
    // 세그먼트 바 (사선 12칸)
    var segH = Math.max(3, Math.round(5 * s))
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
    // 뒤판
    slantRowFill(g, x, segY, segH, segSkew, 0, segH, 0, w, C.ink)
    for (i = 0; i < segs; i++) {
      fx = x + padX + i * (segW + gap)
      slantRowFill(g, fx, sy0, sInnerH, Math.max(1, segSkew - 1), 0, sInnerH, 0, segW, C.xpTrack)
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
    if (st.maxed) slantRowFill(g, x, segY, segH, segSkew, 0, Math.max(1, Math.round(s)), 0, w, withAlpha(0xFFFFF2B0, 220))
  }

  // ── 포션 퀵슬롯 (도킹) — [1] HP ×N · [2] MP ×N ──────────────────
  function numSafe(v, defVal) {
    var n = Number(v)
    return isFinite(n) ? n : defVal
  }
  function potionCli() {
    var P = (typeof global !== 'undefined' && global) ? global.RpgPotion : null
    if (!P || !P.cli) return null
    return P.cli
  }
  function drawPotionChip(g, font, x, y, w, h, s, keyTxt, kind, count, rem, cd, now) {
    var isHp = kind === 'hp'
    drawPlate(g, x, y, w, h, Math.max(1, Math.round(2 * s)), C.bronzeMid, C.ironDk)
    fillRect(g, x + Math.round(2 * s), y + 1, w - Math.round(4 * s), Math.max(1, Math.round(s * 0.5)), withAlpha(C.bronzeHi, 70))
    var dim = !(count > 0)
    var icK = 0.9 * s
    drawPixScaled(g, PIX_FLASK, isHp ? PAL_FLASK_HP : PAL_FLASK_MP, x + Math.round(3 * s), y + Math.round((h - 8 * icK) / 2), icK)
    var label = '[' + keyTxt + '] ' + (isHp ? 'HP' : 'MP') + ' ×' + Math.max(0, Math.floor(count))
    var k = 0.74 * s
    drawScaledAt(g, font, label, x + Math.round(10 * s), y + Math.round((h - 8 * k) / 2), dim ? C.greyDk : C.cream, true, k, 'l', w - Math.round(12 * s))
    if (rem > 0) {
      fillRect(g, x + 1, y + 1, w - 2, h - 2, (0xAA0B0A09 | 0))
      var frac = cd > 0 ? clamp01(rem / cd) : 0
      var secTxt = (Math.ceil(rem / 100) / 10).toFixed(1)
      drawScaledAt(g, font, secTxt, x + w / 2, y + Math.round((h - 8 * 0.8 * s) / 2), C.goldHi, true, 0.8 * s, 'c', w - Math.round(6 * s))
      var barH = Math.max(1, Math.round(2 * s))
      var barY = y + h - 1 - barH - Math.max(1, Math.round(s))
      fillRect(g, x + 1, barY, w - 2, barH, (0xE60E0D0B | 0))
      var pw = Math.round((w - 2) * (1 - frac))
      if (pw > 0) fillRect(g, x + 1, barY, pw, barH, C.gold)
    }
  }
  function drawPotionRow(g, font, x, y, w, h, s, now) {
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
    var gap = Math.round(4 * s)
    var cw = (w - gap) / 2
    drawPotionChip(g, font, x, y, cw, h, s, '1', 'hp', numSafe(cnt.hp, 0), healRem, healCd, now)
    drawPotionChip(g, font, x + cw + gap, y, cw, h, s, '2', 'mp', numSafe(cnt.mp, 0), manaRem, manaCd, now)
  }

  // ── 좌하단 통합 클러스터 ────────────────────────────────────────
  function drawLeftCluster(g, font, lx, ly, lw, lh, s, now, hp, maxHp, absorb, st) {
    drawIronFrame(g, lx, ly, lw, lh, s)
    var pad = Math.max(2, Math.round(3 * s))
    var ix = lx + pad, iy = ly + pad
    var iw = lw - pad * 2, ih = lh - pad * 2
    var emW = Math.round(28 * s)
    drawCrystalEmblem(g, font, ix, iy, emW, ih, s, st.level, now)
    var bx = ix + emW + Math.round(2 * s)
    var bw = ix + iw - bx
    // 세로 배치 (설계 단위): HP 0~14 · MP 15~27 · EXP글자 28~35 · EXP칸 35~40 · 물약 42~54
    // 사선 기울기(skew)만큼 오른쪽 폭을 비워 두어 게이지 윗변이 프레임 안쪽을 벗어나지 않게 한다
    var hpW = bw - Math.round(5 * s)
    var mpW = bw - Math.round(4 * s)
    var expW = bw - Math.max(1, Math.round(2 * s))
    drawHpGauge(g, font, bx, iy, hpW, Math.max(6, Math.round(14 * s)), s, hp, maxHp, absorb, now)
    drawMpGauge(g, font, bx, iy + Math.round(15 * s), mpW, Math.max(5, Math.round(12 * s)), s, st.mana, st.manaMax, now)
    drawExpRow(g, font, bx, iy + Math.round(28 * s), iy + Math.round(35 * s), expW, s, st)
    drawPotionRow(g, font, bx, iy + Math.round(42 * s), bw, Math.max(6, Math.round(12 * s)), s, now)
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
  function drawSkillSlot(g, font, x, y, ss, s, sk, rem, total, locked, noMana, ready, now, primed, accent) {
    var flashA = (flashUntil[sk.id] || 0) > now ? ((flashUntil[sk.id] - now) / 350) : 0
    if (flashA < 0) flashA = 0
    if (flashA > 1) flashA = 1
    var ch = Math.max(1, Math.round(2 * s))
    var rim = Math.max(1, Math.round(2 * s))
    var rimCol = locked ? C.bronzeDk : (noMana ? (0xFF5E84B8 | 0) : (rem > 0 ? C.bronzeMid : (accent || C.bronze)))
    if (flashA > 0) rimCol = mixRgb(rimCol, C.goldHi, 0.75)
    // 바깥 청동 림 + 안쪽 철제 홈
    fillChamfer(g, x, y, ss, ss, ch, rimCol)
    var ix = x + rim, iy = y + rim, isz = ss - rim * 2
    fillChamfer(g, ix, iy, isz, isz, Math.max(0, ch - 1), C.ironDeep)
    // 모서리 볼트 4개 (위·아래 가장자리)
    var bw = Math.max(1, Math.round(2 * s)), bh1 = Math.max(1, Math.round(s))
    var bx1 = x + ch, bx2 = x + ss - ch - bw
    fillRect(g, bx1, y, bw, bh1, C.bronzeHi)
    fillRect(g, bx2, y, bw, bh1, C.bronzeHi)
    fillRect(g, bx1, y + ss - bh1, bw, bh1, C.bronzeHi)
    fillRect(g, bx2, y + ss - bh1, bw, bh1, C.bronzeHi)
    // 아이콘 (12×12 → 슬롯 안쪽 크기)
    drawSkillIconScaled(g, sk.id, ix, iy, isz / 12)
    // 상태 덮개
    var frac, veilH, progW, txt, bh, barY, dx, dy, ds, kCd, kM, kLk, lkK
    if (locked) {
      fillRect(g, ix, iy, isz, isz, (0xC2080810 | 0))
      lkK = (isz * 0.46) / 8
      drawPixScaled(g, PIX_LOCK, PAL_LOCK, ix + Math.round((isz - 7 * lkK) / 2), iy + Math.round(isz * 0.12), lkK)
      kLk = 0.6 * s
      drawScaledAt(g, font, 'Lv.' + (sk.unlock || 1), ix + isz / 2, iy + isz - Math.round(8 * kLk) - Math.round(1 * s), C.goldHi, true, kLk, 'c', isz - 2)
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
      kCd = 0.82 * s
      drawScaledAt(g, font, txt, ix + isz / 2, iy + Math.round((isz - 8 * kCd) / 2), C.goldHi, true, kCd, 'c', isz - 2)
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
      var mkX = x + ss - Math.round(8 * s), mkY = y + Math.round(2 * s)
      var mkT = Math.max(1, Math.round(s))
      fillRect(g, mkX, mkY, Math.round(5 * s), mkT, C.goldHi)
      fillRect(g, mkX + mkT, mkY + mkT, Math.round(5 * s) - mkT * 2, mkT, C.goldHi)
      fillRect(g, mkX, mkY + mkT * 2, Math.round(5 * s), mkT, C.goldHi)
    }
  }

  // ── 우하단 스킬 바 (트리 뱃지 + 철제 프레임 5슬롯 + 키캡) ──────
  function drawSkillBar(g, font, rx, ry, rw, rh, s, now, st) {
    if (!S || !st.job) return false
    var jobNow = String(st.job)
    var rStyle = (jobNow === 'rogue') ? rogueStyleNow() : ''
    var wStyle = (jobNow === 'warrior') ? warriorStyleNow() : ''
    var aStyle = (jobNow === 'archer') ? archerStyleNow() : ''
    var mStyle = (jobNow === 'mage') ? mageStyleNow() : ''
    var sStyle = (jobNow === 'shaman') ? shamanStyleNow() : ''
    var listStyle = (jobNow === 'rogue') ? rStyle : ((jobNow === 'warrior') ? wStyle : ((jobNow === 'archer') ? aStyle : ((jobNow === 'mage') ? mStyle : sStyle)))
    var list = null
    try { list = S.forJob(st.job, listStyle) } catch (eL) { list = null }
    if (!list || list.length === 0) return false
    var count = list.length
    if (count > 5) count = 5
    var tree = skillTreeOf(jobNow, rStyle, wStyle, aStyle, mStyle, sStyle)
    var accent = tree ? tree.accent : C.bronze
    drawIronFrame(g, rx, ry, rw, rh, s)
    var pad = Math.round(SLOT_PAD * s)
    var ss = Math.round(SLOT_SZ * s)
    var gap = Math.round(SLOT_GAP * s)
    var slotY = ry + pad
    var ps = primedSkillOf()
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
      drawSkillSlot(g, font, sx, slotY, ss, s, sk, rem, total, locked, noMana, ready, now, isPrimed ? ps : null, accent)
      // 키캡 명판 — 슬롯 아래에 겹쳐 단축키를 표시
      keyLabel = keycapLabelOf(sk.id)
      kk = 0.72 * s
      kw = Math.round(11 * s)
      if (keyLabel) {
        kw2 = Math.round(strWidth(font, keyLabel) * kk) + Math.round(6 * s)
        if (kw2 > kw) kw = kw2
      }
      kh = Math.round(11 * s)
      kx = Math.round(sx + ss / 2 - kw / 2)
      ky = slotY + ss - Math.round(3 * s)
      drawPlate(g, kx, ky, kw, kh, Math.max(1, Math.round(1.5 * s)), locked ? C.bronzeDk : C.bronze, (0xFF211810 | 0))
      if (keyLabel) {
        drawScaledAt(g, font, keyLabel, kx + kw / 2, ky + Math.round((kh - 8 * kk) / 2), locked ? C.grey : C.cream, true, kk, 'c', kw - 4)
      }
    }
    // 트리 뱃지 — 프레임 왼쪽 위에 겹침
    if (tree && tree.tag) {
      var tkk = 0.74 * s
      var ttw = strWidth(font, tree.tag) * tkk
      var bkw = Math.round(8 * s) + Math.round(5 * s) + Math.round(2 * s) + Math.round(ttw) + Math.round(7 * s)
      var bkh = Math.round(11 * s)
      var bkx = rx + Math.round(4 * s)
      var bky = ry - Math.round(7 * s)
      drawPlate(g, bkx, bky, bkw, bkh, Math.max(1, Math.round(2 * s)), C.bronze, (0xFF17181B | 0))
      fillRect(g, bkx + Math.round(3 * s), bky + 1, bkw - Math.round(6 * s), Math.max(1, Math.round(s * 0.6)), withAlpha(accent, 200))
      // 다이아 마커
      var dmk = Math.max(3, Math.round(5 * s))
      var dmx = bkx + Math.round(5 * s), dmy = bky + Math.round((bkh - dmk) / 2)
      fillRect(g, dmx + Math.round(dmk * 0.2), dmy, dmk - Math.round(dmk * 0.4), dmk, accent)
      fillRect(g, dmx, dmy + Math.round(dmk * 0.2), dmk, dmk - Math.round(dmk * 0.4), accent)
      fillRect(g, dmx + Math.round(dmk * 0.35), dmy + Math.round(dmk * 0.35), Math.max(1, Math.round(dmk * 0.3)), Math.max(1, Math.round(dmk * 0.3)), withAlpha(0xFFFFFFFF, 170))
      drawScaled(g, font, tree.tag, bkx + Math.round(8 * s) + Math.round(5 * s) + Math.round(2 * s), bky + Math.round((bkh - 8 * tkk) / 2), C.cream, true, tkk)
    }
    return true
  }

  // ── HUD 전체 배치 ──────────────────────────────────────────────
  function drawHud(g, font, w, h, now, hp, maxHp, absorb, st) {
    var s = hudScaleFor(w, h)
    var lw = Math.round(LEFT_W * s), lh = Math.round(LEFT_H * s)
    var lx = PADX, ly = h - PADB - lh
    drawLeftCluster(g, font, lx, ly, lw, lh, s, now, hp, maxHp, absorb, st)
    if (S && st.job) {
      var rw = Math.round(SKILL_W * s), rh = Math.round(SKILL_H * s)
      var rx = w - PADX - rw, ry = h - PADB - rh
      drawSkillBar(g, font, rx, ry, rw, rh, s, now, st)
    }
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
    // 플레이어 현재 값 — 체력·흡수는 클라 플레이어에서 바로 읽는다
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
    drawHud(g, font, size.w, size.h, now, hp, maxHp, absorb, st)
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

  console.info(TAG + '클라 v1 준비 완료 (RRPG 전용 바닐라 HUD 5종 숨김 · 4번 다크 판타지 HUD — 좌하단 철제 클러스터[크리스탈 Lv · 사선 HP/MP · 세그먼트 EXP · 포션 도킹] · 우하단 스킬 바[트리 뱃지 · 5슬롯 · 키캡] · 생활 월드 기본 UI 복귀)')
})()
