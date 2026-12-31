// kubejs/client_scripts/RpgBossRecord_Client_v1.js
// 🏆 RRPG 보스 처치 기록판 — 클라이언트 (추가 10종 중 5번 · 2027-01-01)
//
//   서버: server_scripts/RpgBossRecord_Server_v1.js
//         · 'raks:boss_record_req' (클라 → 서버) { act:'open'|'refresh' }
//         · 'raks:boss_record'     (서버 → 클라) { act:'state', json } · { act:'news', ... }
//
// ── 무엇을 하나 ──────────────────────────────────────────────────────────────
//   1) 「보스 처치 기록판」 화면 — ESC-A · 보스 딜 미터기와 같은 모노 다크 글래스 톤
//        · 왼쪽: 보스 선택 목록 12종(기록 보유 보스는 '기록 N', 없으면 '—')
//        · 오른쪽 위: 보스 이름 · 난이도 탭 [쉬움][보통][어려움]
//        · 카드 2장: ◆ 최단 처치 시간(파티 · 달성일) / ◆ 최고 단위 DPS(달성자 · 달성일)
//        · 아래: 최근 처치 5건 표(날짜 · 소요 시간 · 1등 딜러 · 기여도% · 총 피해 · 인원)
//        · 기록이 없는 보스·난이도는 카드·표 모두 '아직 처치 기록 없음' 빈 상태(가짜 기록 0)
//   2) 진입 — 기존 「보스 던전」 UI(BossDungeon_Client_v1.js)의 히어로 아래 [기록] 버튼 → S.record.open('spore', 난이도)
//        새 명령어 · 새 키바인드 · 새 HUD 위젯 없음.
//   3) 조작 — 클릭: 보스/난이도 탭/새로고침/닫기 · 키: ESC 닫기 · ←/→ 보스 이동 · 1/2/3 난이도 · R 새로고침
//   4) [신기록!] 알림 배지 — 처치로 최단 시간 또는 최고 DPS 가 경신되면 서버가 참가자에게 'news' 를 보내고,
//        화면 위 가운데에 6초간 금색 테두리 배지(◆ [신기록!] 보스 · 난이도 / 최단 처치 시간 … / 최고 단위 DPS …)를 띄운다.
//        (다른 화면이 열려 있거나 HUD 숨김 상태면 그리지 않는다)
//   5) 좌표계 — 논리 1600×900 캔버스에 그린 뒤 k = min(sw/1600, sh/900) 로 통째로 확대/축소(ESC-A 와 같은 방식).
//        글자 크기는 '논리 px 높이' 로 지정하고 drawTxt 가 pose scale(size/8) 로 그린다.
//   6) 블렌드 가드 — 반투명 fill 전에 enableBlend + defaultBlendFunc + setShaderColor(1,1,1,1), 끝나면 이전 색 복원.
//   7) 텍스처 없음(전부 fill 선 그리기) — 검정 사각형 사고 위험 없음.
//
//   Rhino 규칙: var 만 · 화살표 함수/템플릿 금지 · 블록 안 var 금지 · global 새 키 대입 금지
//               (startup 이 만든 global.RpgBossSpore 의 속성 record 만 채운다).
(function () {
  'use strict'

  var TAG = '[보스기록UI] '
  var CH_REC = 'raks:boss_record'
  var CH_REQ = 'raks:boss_record_req'
  var DIFF_ORDER = ['easy', 'normal', 'hard']
  var DIFF_NAMES = { easy: '쉬움', normal: '보통', hard: '어려움' }
  var RECENT_MAX = 5
  var TOAST_MS = 6000
  var TOAST_FADE_MS = 600

  var S = (typeof global !== 'undefined' && global) ? global.RpgBossSpore : null

  var mc = null
  try { mc = Java.loadClass('net.minecraft.client.Minecraft').getInstance() } catch (e0) { mc = null }
  if (!mc) { console.error(TAG + 'Minecraft 인스턴스를 얻지 못했습니다.'); return }
  var McScreen = null
  try { McScreen = Java.loadClass('net.minecraft.client.gui.screens.Screen') } catch (e1) { McScreen = null }
  if (!McScreen) { console.error(TAG + 'Screen 클래스를 읽지 못했습니다.'); return }
  var RenderSysCls = null
  try { RenderSysCls = Java.loadClass('com.mojang.blaze3d.systems.RenderSystem') } catch (e2) { RenderSysCls = null }
  var McSoundEvents = null
  try { McSoundEvents = Java.loadClass('net.minecraft.sounds.SoundEvents') } catch (e3) { McSoundEvents = null }
  var McSimpleSound = null
  try { McSimpleSound = Java.loadClass('net.minecraft.client.resources.sounds.SimpleSoundInstance') } catch (e4) { McSimpleSound = null }

  var logged = {}
  function logOnce(what, err) {
    var k = what + ':' + String(err)
    if (logged[k]) return
    logged[k] = true
    try { console.error(TAG + what + ': ' + err) } catch (e4) {}
  }
  function safe(label, fn) {
    try { return fn() } catch (e) { logOnce(label, e); return undefined }
  }

  // ── 색 — 모노 다크 글래스 (ESC-A · 보스 딜 미터기와 같은 톤) ─────────────────
  var C_BG = (0xB8060810 | 0)            // 전체 딤 배경
  var C_SHADOW = (0x55000000 | 0)
  var C_WIN = (0xF20B0E15 | 0)
  var C_WIN_BORDER = (0x663C4A62 | 0)
  var C_WIN_TOP = (0x18FFFFFF | 0)
  var C_PANEL = (0xCC10141D | 0)
  var C_PANEL_BORDER = (0x403C4A62 | 0)
  var C_PANEL_TOP = (0x14FFFFFF | 0)
  var C_DIVIDER = (0x333C4A62 | 0)
  var C_GOLD = (0xFFFFD166 | 0)
  var C_GOLD_SOFT = (0xFFB79A55 | 0)
  var C_GOLD_SELF = (0xFFFFE7A3 | 0)
  var C_GOLD_TINT = (0x33FFD166 | 0)
  var C_GOLD_LINE = (0x99FFD166 | 0)
  var C_TITLE = (0xFFF4F6FA | 0)
  var C_TEXT = (0xFFE8ECF3 | 0)
  var C_SUB = (0xFFBFC8D6 | 0)
  var C_DIM = (0xFF9AA4B5 | 0)
  var C_FAINT = (0xFF6F7B8F | 0)
  var C_EMPTY = (0xFF7A8699 | 0)
  var C_PCT = (0xFFBFD7F5 | 0)
  var C_RANK_DIM = (0xFF7A8699 | 0)
  var C_CHIP = (0x14FFFFFF | 0)
  var C_CHIP_HOVER = (0x26FFFFFF | 0)
  var C_CHIP_BORDER = (0x333C4A62 | 0)
  var C_ROW_HOVER = (0x14FFFFFF | 0)
  var C_ROW_ALT = (0x0AFFFFFF | 0)

  // ── 배치 — 논리 1600×900 ────────────────────────────────────────────────────
  var LW = 1600
  var LH = 900
  var WX = 110
  var WY = 64
  var WW = 1380
  var WH = 772
  var HDR_H = 112
  var PAD = 32
  var BODY_Y = WY + HDR_H                       // 176
  var BODY_B = WY + WH - 76                     // 760
  var BODY_H = BODY_B - BODY_Y                  // 584
  var LIST_X = WX + PAD                         // 142
  var LIST_W = 400
  var MAIN_X = LIST_X + LIST_W + 20             // 562
  var MAIN_W = (WX + WW - PAD) - MAIN_X         // 896
  var LIST_HEAD_H = 46
  var LIST_PAD = 12
  var ROW_H = 41
  var ROW_GAP = 2
  var TAB_W = 112
  var TAB_H = 40
  var TAB_GAP = 8
  var TABS_X = MAIN_X + MAIN_W - (TAB_W * 3 + TAB_GAP * 2)   // 1106
  var TABS_Y = BODY_Y + 2
  var CARD_Y = BODY_Y + 88                      // 264
  var CARD_H = 172
  var CARD_GAP = 16
  var CARD_W = Math.floor((MAIN_W - CARD_GAP) / 2)           // 440
  var TBL_Y = CARD_Y + CARD_H + 16              // 452
  var TBL_H = BODY_B - TBL_Y                    // 308
  var TBL_ROW_H = 43
  var TBL_HEAD_Y = 52
  var TBL_COLHEAD_Y = 52
  var TBL_ROWS_Y = 78
  var COL_RANK = 22
  var COL_DATE = 62
  var COL_TIME_R = 326
  var COL_TOP = 366
  var COL_PCT_R = 660
  var COL_TOTAL_R = 790
  var COL_N_R = 874
  var TOP_NAME_MAX = 200
  var BTN_CLOSE = { x: WX + WW - PAD - 128, y: WY + 30, w: 128, h: 40 }
  var BTN_REFRESH = { x: WX + WW - PAD - 128 - 12 - 148, y: WY + 30, w: 148, h: 40 }
  var FOOTER_LINE_Y = WY + WH - 56              // 780
  var FOOTER_TXT_Y = WY + WH - 42               // 794

  // ── 패킷 읽기 도우미 — CompoundTag(Java) · 일반 객체(목) 둘 다 ────────────────
  function dStr(d, key, defVal) {
    if (!d) return defVal === undefined ? '' : defVal
    try {
      if (typeof d.getString === 'function') {
        var v = String(d.getString(key) || '')
        if (v) return v
      }
    } catch (e1) {}
    var raw = ''
    try { var t = d[key]; if (t !== undefined && t !== null) raw = String(t) } catch (e2) { raw = '' }
    if (raw.length >= 2 && raw.charAt(0) === '"' && raw.charAt(raw.length - 1) === '"') raw = raw.substring(1, raw.length - 1)
    if (!raw && defVal !== undefined) return defVal
    return raw
  }
  function dNum(d, key, defVal) {
    if (!d) return defVal
    var has = true
    try { if (typeof d.contains === 'function') has = !!d.contains(key) } catch (eC) {}
    if (!has) {
      try { var v0 = Number(d[key]); if (isFinite(v0)) return v0 } catch (e0) {}
      return defVal
    }
    var cand = [NaN, NaN, NaN]
    try { if (typeof d.getDouble === 'function') cand[0] = Number(d.getDouble(key)) } catch (e1) {}
    try { if (typeof d.getInt === 'function') cand[1] = Number(d.getInt(key)) } catch (e2) {}
    try { if (typeof d.getLong === 'function') cand[2] = Number(d.getLong(key)) } catch (e3) {}
    var i
    for (i = 0; i < 3; i++) { if (isFinite(cand[i]) && cand[i] !== 0) return cand[i] }
    for (i = 0; i < 3; i++) { if (isFinite(cand[i])) return cand[i] }
    return defVal
  }
  function dBool(d, key) {
    var s = dStr(d, key, '')
    return s === '1' || s === 'true' || s === 'True'
  }

  // ── 그리기 기본 ─────────────────────────────────────────────────────────────
  function tw(font, s) {
    var str = String(s === undefined || s === null ? '' : s)
    if (!str) return 0
    try {
      if (font && typeof font.width === 'function') {
        var w = Number(font.width(str))
        if (isFinite(w) && w >= 0) return w
      }
    } catch (e2) {}
    var est = 0
    var i, c
    for (i = 0; i < str.length; i++) {
      c = str.charCodeAt(i)
      est += (c < 128) ? 6 : 9
    }
    return est
  }
  function textWpx(font, s, size) {
    var sc = Number(size) / 8
    if (!(sc > 0)) sc = 1
    return tw(font, s) * sc
  }
  function fitText(font, s, maxW, size) {
    var str = String(s === undefined || s === null ? '' : s)
    var sc = Number(size) / 8
    if (!(sc > 0)) sc = 1
    if (tw(font, str) * sc <= maxW) return str
    var out = str
    while (out.length > 1 && tw(font, out + '..') * sc > maxW) out = out.substring(0, out.length - 1)
    return out + '..'
  }
  function fillRect(g, x, y, w, h, col) {
    if (!(w > 0) || !(h > 0)) return
    try { g.fill(Math.round(x), Math.round(y), Math.round(x + w), Math.round(y + h), col | 0) } catch (e) {}
  }
  function strokeRect(g, x, y, w, h, col) {
    if (!(w > 0) || !(h > 0)) return
    fillRect(g, x, y, w, 1, col)
    fillRect(g, x, y + h - 1, w, 1, col)
    if (h > 2) {
      fillRect(g, x, y + 1, 1, h - 2, col)
      fillRect(g, x + w - 1, y + 1, 1, h - 2, col)
    }
  }
  var DRAW_STR_SIG = 'drawString(net.minecraft.client.gui.Font,java.lang.String,int,int,int,boolean)'
  function drawRaw(g, font, s, x, y, col, shadow) {
    var str = String(s === undefined || s === null ? '' : s)
    if (!str) return
    var x0 = Math.round(x), y0 = Math.round(y), c = col | 0
    try {
      if (typeof g[DRAW_STR_SIG] === 'function') { g[DRAW_STR_SIG](font, str, x0, y0, c, !!shadow); return }
    } catch (e1) {}
    try { g.drawString(font, str, x0, y0, c, !!shadow) } catch (e2) {}
  }
  // size = 논리 px 글자 상자 높이 → pose scale(size/8)
  function drawTxt(g, font, s, x, y, size, col, shadow) {
    var str = String(s === undefined || s === null ? '' : s)
    var sc = Number(size) / 8
    var ok = false
    if (!str) return 0
    if (!(sc > 0)) sc = 1
    if (Math.abs(sc - 1) < 0.0001) { drawRaw(g, font, str, x, y, col, shadow); return tw(font, str) }
    try {
      g.pose().pushPose()
      g.pose().translate(Math.round(x), Math.round(y), 0)
      g.pose().scale(sc, sc, 1)
      drawRaw(g, font, str, 0, 0, col, shadow)
      ok = true
    } catch (e1) { ok = false }
    if (ok) { try { g.pose().popPose() } catch (e2) {} } else { drawRaw(g, font, str, x, y, col, shadow) }
    return tw(font, str) * sc
  }
  function drawTxtC(g, font, s, cx, y, size, col, shadow) {
    var w = textWpx(font, s, size)
    return drawTxt(g, font, s, cx - w / 2, y, size, col, shadow)
  }
  function drawTxtR(g, font, s, rx, y, size, col, shadow) {
    var w = textWpx(font, s, size)
    return drawTxt(g, font, s, rx - w, y, size, col, shadow)
  }
  function alphaCol(col, a) {
    var c = col | 0
    if (a >= 0.999) return c
    if (a <= 0) return (c & 0x00FFFFFF)
    var al = Math.round(((c >>> 24) & 0xFF) * a)
    if (al < 0) al = 0
    if (al > 255) al = 255
    return ((al << 24) | (c & 0xFFFFFF)) | 0
  }

  // ── 알파 블렌딩 가드 (보스 딜 미터기와 같은 방식) ──────────────────────────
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
    if (prev && prev.length >= 4) {
      try { RenderSysCls.setShaderColor(prev[0], prev[1], prev[2], prev[3]) } catch (e0) {}
    } else {
      try { RenderSysCls.setShaderColor(1, 1, 1, 1) } catch (e1) {}
    }
    try { RenderSysCls.enableBlend() } catch (e2) {}
    try { RenderSysCls.defaultBlendFunc() } catch (e3) {}
  }

  // ── 숫자 · 시간 표기 ────────────────────────────────────────────────────────
  function fmtInt(n) {
    var v = Math.round(Number(n) || 0)
    var neg = v < 0
    if (neg) v = -v
    var s = String(v)
    var out = ''
    var i
    for (i = 0; i < s.length; i++) {
      if (i > 0 && (s.length - i) % 3 === 0) out += ','
      out += s.charAt(i)
    }
    return (neg ? '-' : '') + out
  }
  function fmtSec(sec) {
    var v = Number(sec) || 0
    if (!(v > 0)) v = 0
    if (v < 60) return String(Math.round(v * 10) / 10) + '초'
    var m = Math.floor(v / 60)
    var rem = v - m * 60
    var tenths = Math.round(rem * 10) / 10
    if (tenths >= 59.95) { m += 1; tenths = 0 }
    var whole = Math.floor(tenths)
    var frac = Math.round((tenths - whole) * 10)
    return m + ':' + (whole < 10 ? '0' : '') + whole + (frac > 0 ? '.' + frac : '')
  }
  function fmtPct(p) {
    var v = Math.round((Number(p) || 0) * 10) / 10
    return String(v) + '%'
  }
  function fmtDps(v) {
    return fmtInt(v) + ' /s'
  }
  function normDiff(id) {
    var k = String(id === undefined || id === null ? '' : id).toLowerCase()
    if (k === 'easy' || k === '쉬움') return 'easy'
    if (k === 'hard' || k === '어려움') return 'hard'
    if (k === 'normal' || k === '보통') return 'normal'
    return ''
  }

  // ── 상태 ────────────────────────────────────────────────────────────────────
  //   data = { bosses:[{key,name}], store:{ v:1, b:{ <bossKey>:{ name, diffs:{ easy:{time,dps,kills,recent} } } } } }
  var data = null
  var loadErr = false
  var selBoss = ''
  var selDiff = 'normal'
  var currentScreen = null
  var lastMouse = { x: -1, y: -1 }
  var clickPool = []
  var newsToast = null

  function bossList() {
    return (data && data.bosses && data.bosses.length) ? data.bosses : []
  }
  function bossByKey(k) {
    var l = bossList()
    var i
    for (i = 0; i < l.length; i++) if (l[i] && l[i].key === k) return l[i]
    return null
  }
  function currentBoss() { return bossByKey(selBoss) }
  function recFor(bossKey, diff) {
    if (!data || !data.store || !data.store.b) return null
    var b = data.store.b[bossKey]
    if (!b || !b.diffs) return null
    var r = b.diffs[diff]
    return r || null
  }
  function killsOf(bossKey, diff) {
    var r = recFor(bossKey, diff)
    if (!r) return 0
    return Math.max(0, Math.floor(Number(r.kills) || 0))
  }
  function killsTotal(bossKey) {
    var n = 0
    var i
    for (i = 0; i < DIFF_ORDER.length; i++) n += killsOf(bossKey, DIFF_ORDER[i])
    return n
  }
  function hasRecord(bossKey) {
    var i
    var r
    for (i = 0; i < DIFF_ORDER.length; i++) {
      r = recFor(bossKey, DIFF_ORDER[i])
      if (r && ((r.time && Number(r.time.sec) > 0) || (r.dps && Number(r.dps.value) > 0) || killsOf(bossKey, DIFF_ORDER[i]) > 0)) return true
    }
    return false
  }
  function defaultBossKey() {
    var l = bossList()
    var i
    for (i = 0; i < l.length; i++) { if (hasRecord(l[i].key)) return l[i].key }
    return l.length ? l[0].key : ''
  }
  function defaultDiffFor(bossKey) {
    var i
    var r
    for (i = 0; i < DIFF_ORDER.length; i++) {
      r = recFor(bossKey, DIFF_ORDER[i])
      if (r && ((r.time && Number(r.time.sec) > 0) || (r.dps && Number(r.dps.value) > 0) || killsOf(bossKey, DIFF_ORDER[i]) > 0)) return DIFF_ORDER[i]
    }
    return 'normal'
  }
  function ensureSelection() {
    if (!bossByKey(selBoss)) selBoss = defaultBossKey()
    if (DIFF_ORDER.indexOf(selDiff) < 0) selDiff = 'normal'
  }
  function applyStateObj(obj) {
    if (!obj || typeof obj !== 'object') { loadErr = true; return false }
    if (!obj.bosses) obj.bosses = []
    if (!obj.store) obj.store = { v: 1, b: {} }
    data = obj
    loadErr = false
    ensureSelection()
    return true
  }
  function applyStatePacket(d) {
    var raw = ''
    if (!d) return false
    try {
      if (typeof d.getString === 'function') raw = String(d.getString('json') || '')
    } catch (e0) { raw = '' }
    if (!raw) { try { raw = String(d.json || '') } catch (e1) { raw = '' } }
    if (!raw) { data = null; loadErr = true; return false }
    try {
      var obj = JSON.parse(raw)
      return applyStateObj(obj)
    } catch (e2) { data = null; loadErr = true; return false }
  }

  // ── 네트워크 ────────────────────────────────────────────────────────────────
  function onNews(d) {
    var nt = dBool(d, 'newTime')
    var nd = dBool(d, 'newDps')
    var now = Date.now()
    if (!nt && !nd) return
    newsToast = {
      bossName: dStr(d, 'bossName', '보스'),
      diffName: dStr(d, 'diffName', ''),
      newTime: nt, newDps: nd,
      sec: dNum(d, 'sec', 0),
      dps: Math.round(dNum(d, 'dps', 0)),
      dpsName: dStr(d, 'dpsName', ''),
      at: now, until: now + TOAST_MS
    }
  }
  try {
    NetworkEvents.dataReceived(CH_REC, function (event) {
      safe('packet', function () {
        var d = null
        var act = ''
        try { d = event ? event.data : null } catch (e0) { d = null }
        if (!d) return
        act = dStr(d, 'act', '')
        if (act === 'state') { applyStatePacket(d); return }
        if (act === 'news') { onNews(d); return }
      })
    })
  } catch (eRegNet) { console.error(TAG + CH_REC + ' 수신기 등록 실패: ' + eRegNet) }

  function requestState() {
    var act = data ? 'refresh' : 'open'
    try {
      if (mc && mc.player && typeof mc.player.sendData === 'function') {
        mc.player.sendData(CH_REQ, { act: act })
        return true
      }
    } catch (e0) { logOnce('req', e0) }
    return false
  }

  // ── 소리 ────────────────────────────────────────────────────────────────────
  function sound(name, pitch) {
    try { var ra = (typeof global !== 'undefined' && global) ? global.RaksAudio : null; if (ra && ra.cli && typeof ra.cli.playUi === 'function') return ra.cli.playUi(name, pitch) } catch (eRa) {}
    try {
      var ev = McSoundEvents ? McSoundEvents[name] : null
      if (ev && typeof ev.value === 'function') ev = ev.value()
      if (!ev) return
      mc.getSoundManager().play(McSimpleSound.forUI(ev, pitch || 1.0))
    } catch (e) {}
  }

  // ── 레이아웃 · 클릭 ─────────────────────────────────────────────────────────
  function layout(w, h) {
    var sw = Number(w) || 0
    var sh = Number(h) || 0
    var k
    if (!(sw > 0) || !(sh > 0)) { sw = 960; sh = 540 }
    k = Math.min(sw / LW, sh / LH)
    if (!(k > 0)) k = 1
    return { k: k, ox: Math.round((sw - LW * k) / 2), oy: Math.round((sh - LH * k) / 2) }
  }
  function hit(mx, my, x, y, w, h) {
    return mx >= x && mx < x + w && my >= y && my < y + h
  }
  function tabX(i) { return TABS_X + i * (TAB_W + TAB_GAP) }

  function stepBoss(dir) {
    var l = bossList()
    var n = l.length
    var i
    var cur = -1
    var nxt
    if (!n) return
    for (i = 0; i < n; i++) if (l[i].key === selBoss) cur = i
    nxt = (cur + (dir >= 0 ? 1 : -1) + n) % n
    if (l[nxt].key === selBoss) return
    selBoss = l[nxt].key
    sound('UI_BUTTON_CLICK', 1.15)
  }
  function setDiff(id) {
    var k = normDiff(id)
    if (!k || k === selDiff) return
    selDiff = k
    sound('UI_BUTTON_CLICK', 1.2)
  }
  function handleClick(kind, arg) {
    if (kind === 'close') { sound('UI_BUTTON_CLICK', 0.9); closeScreen(); return }
    if (kind === 'refresh') { sound('UI_BUTTON_CLICK', 1.3); requestState(); return }
    if (kind === 'boss') {
      if (!arg || arg === selBoss) return
      selBoss = String(arg)
      sound('UI_BUTTON_CLICK', 1.15)
      return
    }
    if (kind === 'diff') { setDiff(arg); return }
  }
  function closeScreen() {
    try { mc.setScreen(null) } catch (e0) {}
    currentScreen = null
  }
  function open(bossKey, diff) {
    var d = normDiff(diff)
    if (bossKey) selBoss = String(bossKey)
    if (d) selDiff = d
    if (currentScreen && mc.screen === currentScreen) { requestState(); return true }
    try {
      currentScreen = makeScreen()
      mc.setScreen(currentScreen)
      requestState()
      sound('UI_BUTTON_CLICK', 1.1)
      return true
    } catch (e) { logOnce('open', e); return false }
  }

  // ── 화면 그리기 ─────────────────────────────────────────────────────────────
  function panel(g, x, y, w, h) {
    fillRect(g, x, y, w, h, C_PANEL)
    strokeRect(g, x, y, w, h, C_PANEL_BORDER)
    fillRect(g, x + 1, y + 1, w - 2, 1, C_PANEL_TOP)
  }
  function drawWindowFrame(g, font) {
    fillRect(g, 0, 0, LW, LH, C_BG)
    fillRect(g, WX - 8, WY - 6, WW + 16, WH + 16, 0x26000000 | 0)
    fillRect(g, WX - 4, WY - 3, WW + 8, WH + 8, 0x3A000000 | 0)
    fillRect(g, WX, WY, WW, WH, C_WIN)
    strokeRect(g, WX, WY, WW, WH, C_WIN_BORDER)
    fillRect(g, WX + 1, WY + 1, WW - 2, 1, C_WIN_TOP)
    // 좌상단 금색 코너 액센트
    fillRect(g, WX, WY, 72, 3, C_GOLD)
    fillRect(g, WX, WY, 3, 72, C_GOLD)
  }
  function drawChip(g, font, b, mx, my, label) {
    var hov = hit(mx, my, b.x, b.y, b.w, b.h)
    fillRect(g, b.x, b.y, b.w, b.h, hov ? C_CHIP_HOVER : C_CHIP)
    strokeRect(g, b.x, b.y, b.w, b.h, hov ? C_GOLD_LINE : C_CHIP_BORDER)
    if (hov) fillRect(g, b.x, b.y + b.h - 3, b.w, 3, C_GOLD_LINE)
    drawTxtC(g, font, label, b.x + b.w / 2, b.y + 10, 18, hov ? C_GOLD_SELF : C_TEXT, false)
  }
  function drawHeader(g, font, mx, my) {
    drawTxt(g, font, '◆', WX + 34, WY + 22, 30, C_GOLD, false)
    drawTxt(g, font, '보스 처치 기록판', WX + 78, WY + 20, 34, C_TITLE, false)
    drawTxt(g, font, '최단 처치 시간 · 최고 단위 DPS · 최근 5전 — 난이도별 기록', WX + 80, WY + 64, 17, C_DIM, false)
    drawChip(g, font, BTN_REFRESH, mx, my, '새로고침  R')
    clickPool.push({ kind: 'refresh', arg: '', x: BTN_REFRESH.x, y: BTN_REFRESH.y, w: BTN_REFRESH.w, h: BTN_REFRESH.h })
    drawChip(g, font, BTN_CLOSE, mx, my, '닫기  ESC')
    clickPool.push({ kind: 'close', arg: '', x: BTN_CLOSE.x, y: BTN_CLOSE.y, w: BTN_CLOSE.w, h: BTN_CLOSE.h })
    fillRect(g, WX + PAD, WY + HDR_H - 12, WW - PAD * 2, 1, C_DIVIDER)
  }
  function drawBossList(g, font, mx, my) {
    var x = LIST_X
    var y = BODY_Y
    var w = LIST_W
    var h = BODY_H
    var l = bossList()
    var i
    var boss
    var ry
    var rx
    var rw
    var hov
    var sel
    var kills
    var nm
    var st
    var n
    var avail
    var rh
    var rg
    var totalH
    panel(g, x, y, w, h)
    drawTxt(g, font, '보스 선택', x + 18, y + 13, 18, C_GOLD, false)
    drawTxtR(g, font, l.length + '종', x + w - 18, y + 15, 15, C_FAINT, false)
    fillRect(g, x + LIST_PAD, y + 40, w - LIST_PAD * 2, 1, C_DIVIDER)
    n = l.length
    if (n === 0) {
      drawTxtC(g, font, loadErr ? '기록을 불러올 수 없습니다' : '보스 목록을 불러오는 중…', x + w / 2, y + h / 2 - 12, 18, C_EMPTY, false)
      return
    }
    // 기본 12종은 ROW_H 41 그대로 — 카탈로그 밖 보스가 늘어 12종을 넘으면 행 높이를 줄여 전부 보이게 한다
    avail = h - LIST_HEAD_H - 8
    rh = ROW_H
    rg = ROW_GAP
    totalH = n * rh + (n - 1) * rg
    if (totalH > avail) {
      rg = 1
      rh = Math.floor((avail - (n - 1) * rg) / n)
      if (rh < 22) rh = 22
    }
    for (i = 0; i < n; i++) {
      boss = l[i]
      ry = y + LIST_HEAD_H + i * (rh + rg)
      rx = x + LIST_PAD
      rw = w - LIST_PAD * 2
      if (ry + rh > y + h - 4) break
      hov = hit(mx, my, rx, ry, rw, rh)
      sel = (boss.key === selBoss)
      if (sel) {
        fillRect(g, rx, ry, rw, rh, C_GOLD_TINT)
        fillRect(g, rx, ry, 3, rh, C_GOLD)
        strokeRect(g, rx, ry, rw, rh, C_GOLD_LINE)
      } else if (hov) {
        fillRect(g, rx, ry, rw, rh, C_ROW_HOVER)
      }
      kills = killsTotal(boss.key)
      st = kills > 0 ? ('기록 ' + kills) : '—'
      nm = fitText(font, boss.name, rw - 18 - 12 - textWpx(font, '기록 999', 15) - 8, 20)
      drawTxt(g, font, nm, rx + 18, ry + Math.round((rh - 20) / 2), 20, sel ? C_GOLD_SELF : (hov ? C_TITLE : C_TEXT), false)
      drawTxtR(g, font, st, rx + rw - 12, ry + Math.round((rh - 15) / 2), 15, kills > 0 ? C_GOLD_SOFT : C_FAINT, false)
      clickPool.push({ kind: 'boss', arg: boss.key, x: rx, y: ry, w: rw, h: rh })
    }
  }
  function drawTabs(g, font, mx, my) {
    var i
    var id
    var tx
    var ty
    var act
    var hov
    var label
    ty = TABS_Y
    for (i = 0; i < DIFF_ORDER.length; i++) {
      id = DIFF_ORDER[i]
      tx = tabX(i)
      act = (id === selDiff)
      hov = hit(mx, my, tx, ty, TAB_W, TAB_H)
      if (act) {
        fillRect(g, tx, ty, TAB_W, TAB_H, C_GOLD_TINT)
        strokeRect(g, tx, ty, TAB_W, TAB_H, C_GOLD)
        fillRect(g, tx + 2, ty + TAB_H - 4, TAB_W - 4, 3, C_GOLD)
      } else if (hov) {
        fillRect(g, tx, ty, TAB_W, TAB_H, C_CHIP_HOVER)
        strokeRect(g, tx, ty, TAB_W, TAB_H, C_CHIP_BORDER)
      } else {
        fillRect(g, tx, ty, TAB_W, TAB_H, C_CHIP)
        strokeRect(g, tx, ty, TAB_W, TAB_H, C_CHIP_BORDER)
      }
      label = DIFF_NAMES[id]
      drawTxtC(g, font, label, tx + TAB_W / 2, ty + 10, 20, act ? C_GOLD_SELF : (hov ? C_TITLE : C_DIM), false)
      clickPool.push({ kind: 'diff', arg: id, x: tx, y: ty, w: TAB_W, h: TAB_H })
    }
  }
  function drawCards(g, font, mx, my) {
    var rec = recFor(selBoss, selDiff)
    var time = rec ? rec.time : null
    var dps = rec ? rec.dps : null
    var kills = rec ? killsOf(selBoss, selDiff) : 0
    var x1 = MAIN_X
    var y1 = CARD_Y
    var x2 = MAIN_X + CARD_W + CARD_GAP
    var y2 = CARD_Y
    var w = CARD_W
    var h = CARD_H
    var party
    var partyTxt
    var i
    var hasTime = !!(time && Number(time.sec) > 0)
    var hasDps = !!(dps && Number(dps.value) > 0)
    // ── 카드 1 — 최단 처치 시간 ──
    panel(g, x1, y1, w, h)
    fillRect(g, x1, y1, 3, 26, C_GOLD)
    drawTxt(g, font, '◆ 최단 처치 시간', x1 + 22, y1 + 18, 19, C_GOLD, false)
    drawTxtR(g, font, '누적 처치 ' + kills + '회', x1 + w - 22, y1 + 20, 15, C_FAINT, false)
    if (hasTime) {
      drawTxt(g, font, fmtSec(time.sec), x1 + 22, y1 + 50, 44, C_TITLE, false)
      party = (time.party && time.party.length) ? time.party : []
      if (party.length > 1) partyTxt = '파티 ' + party.length + '인  ' + party.join(' · ')
      else if (party.length === 1) partyTxt = '솔로  ' + party[0]
      else partyTxt = '파티  —'
      drawTxt(g, font, fitText(font, partyTxt, w - 44, 17), x1 + 22, y1 + 110, 17, C_SUB, false)
      drawTxt(g, font, (time.date ? String(time.date) + ' 달성' : '달성 기록'), x1 + 22, y1 + 138, 16, C_DIM, false)
    } else {
      drawTxt(g, font, '—', x1 + 22, y1 + 52, 40, C_EMPTY, false)
      drawTxt(g, font, '아직 처치 기록 없음', x1 + 22, y1 + 106, 21, C_EMPTY, false)
      drawTxt(g, font, '처치하면 최단 시간이 자동으로 기록됩니다', x1 + 22, y1 + 138, 15, C_FAINT, false)
    }
    // ── 카드 2 — 최고 단위 DPS ──
    panel(g, x2, y2, w, h)
    fillRect(g, x2, y2, 3, 26, C_GOLD)
    drawTxt(g, font, '◆ 최고 단위 DPS', x2 + 22, y2 + 18, 19, C_GOLD, false)
    if (hasDps) {
      drawTxt(g, font, fmtDps(dps.value), x2 + 22, y2 + 50, 44, C_TITLE, false)
      drawTxt(g, font, fitText(font, dps.name || '—', w - 44, 21), x2 + 22, y2 + 108, 21, C_GOLD_SELF, false)
      drawTxt(g, font, (dps.date ? String(dps.date) + ' 달성' : '달성 기록'), x2 + 22, y2 + 138, 16, C_DIM, false)
    } else {
      drawTxt(g, font, '—', x2 + 22, y2 + 52, 40, C_EMPTY, false)
      drawTxt(g, font, '아직 처치 기록 없음', x2 + 22, y2 + 106, 21, C_EMPTY, false)
      drawTxt(g, font, '처치하면 1인 최고 DPS가 기록됩니다', x2 + 22, y2 + 138, 15, C_FAINT, false)
    }
  }
  function drawRecent(g, font, mx, my) {
    var x = MAIN_X
    var y = TBL_Y
    var w = MAIN_W
    var h = TBL_H
    var rec = recFor(selBoss, selDiff)
    var recent = (rec && rec.recent) ? rec.recent : []
    var n = recent.length
    var i
    var e
    var ry
    var shown = 0
    panel(g, x, y, w, h)
    drawTxt(g, font, '최근 처치 5건', x + 22, y + 15, 19, C_GOLD, false)
    drawTxtR(g, font, DIFF_NAMES[selDiff] + ' · 최신순', x + w - 22, y + 17, 15, C_FAINT, false)
    fillRect(g, x + 22, y + 42, w - 44, 1, C_DIVIDER)
    if (n === 0) {
      drawTxtC(g, font, '아직 처치 기록 없음', x + w / 2, y + 118, 24, C_EMPTY, false)
      drawTxtC(g, font, '보스를 처치하면 최단 시간 · 최고 DPS · 최근 5건이 자동 기록됩니다', x + w / 2, y + 158, 16, C_FAINT, false)
      return
    }
    drawTxt(g, font, '#', x + COL_RANK, y + TBL_COLHEAD_Y, 14, C_FAINT, false)
    drawTxt(g, font, '날짜', x + COL_DATE, y + TBL_COLHEAD_Y, 14, C_FAINT, false)
    drawTxtR(g, font, '소요 시간', x + COL_TIME_R, y + TBL_COLHEAD_Y, 14, C_FAINT, false)
    drawTxt(g, font, '1등 딜러', x + COL_TOP, y + TBL_COLHEAD_Y, 14, C_FAINT, false)
    drawTxtR(g, font, '기여도', x + COL_PCT_R, y + TBL_COLHEAD_Y, 14, C_FAINT, false)
    drawTxtR(g, font, '총 피해', x + COL_TOTAL_R, y + TBL_COLHEAD_Y, 14, C_FAINT, false)
    drawTxtR(g, font, '인원', x + COL_N_R, y + TBL_COLHEAD_Y, 14, C_FAINT, false)
    fillRect(g, x + 22, y + TBL_ROWS_Y - 8, w - 44, 1, C_DIVIDER)
    for (i = 0; i < n && i < RECENT_MAX; i++) {
      e = recent[i]
      if (!e) continue
      ry = y + TBL_ROWS_Y + i * TBL_ROW_H
      if (i % 2 === 1) fillRect(g, x + 12, ry - 5, w - 24, TBL_ROW_H - 4, C_ROW_ALT)
      drawTxt(g, font, String(i + 1), x + COL_RANK, ry, 17, i === 0 ? C_GOLD : C_RANK_DIM, false)
      drawTxt(g, font, String(e.date || '—'), x + COL_DATE, ry, 17, C_SUB, false)
      drawTxtR(g, font, fmtSec(e.sec), x + COL_TIME_R, ry, 17, C_TITLE, false)
      drawTxt(g, font, fitText(font, String(e.top || '—'), TOP_NAME_MAX, 17), x + COL_TOP, ry, 17, C_GOLD_SELF, false)
      drawTxtR(g, font, fmtPct(e.topPct), x + COL_PCT_R, ry, 17, C_PCT, false)
      drawTxtR(g, font, fmtInt(e.total), x + COL_TOTAL_R, ry, 17, C_TEXT, false)
      drawTxtR(g, font, Math.max(0, Math.floor(Number(e.n) || 0)) + '명', x + COL_N_R, ry, 17, C_DIM, false)
      shown++
    }
  }
  function drawTitles(g, font) {
    var boss = currentBoss()
    var sub
    if (!boss) {
      drawTxt(g, font, loadErr ? '기록을 불러올 수 없습니다' : '기록을 불러오는 중…', MAIN_X + 2, BODY_Y + 6, 30, C_EMPTY, false)
      return
    }
    drawTxt(g, font, fitText(font, boss.name, TABS_X - (MAIN_X + 8) - 16, 32), MAIN_X + 2, BODY_Y + 4, 32, C_TITLE, false)
    var k = killsTotal(boss.key)
    sub = k > 0 ? ('누적 처치 ' + k + '회') : '아직 처치 기록 없음'
    drawTxt(g, font, sub, MAIN_X + 4, BODY_Y + 46, 17, C_DIM, false)
  }
  function drawFooter(g, font) {
    fillRect(g, WX + PAD, FOOTER_LINE_Y, WW - PAD * 2, 1, C_DIVIDER)
    drawTxtC(g, font, '[ESC] 닫기 · [좌우 방향키] 보스 이동 · [1·2·3] 난이도 · [R] 새로고침', WX + WW / 2, FOOTER_TXT_Y, 16, C_FAINT, false)
  }
  function renderAll(g, font, mx, my, now) {
    clickPool = []
    drawWindowFrame(g, font)
    drawHeader(g, font, mx, my)
    drawTitles(g, font)
    drawTabs(g, font, mx, my)
    drawBossList(g, font, mx, my)
    drawCards(g, font, mx, my)
    drawRecent(g, font, mx, my)
    drawFooter(g, font)
  }

  // ── [신기록!] 알림 배지 (HUD 위 가운데 · 6초) ────────────────────────────────
  function evGui(e) {
    try { if (e && e.getGuiGraphics) return e.getGuiGraphics() } catch (x) {}
    try { if (e && e.guiGraphics) return e.guiGraphics } catch (x2) {}
    return null
  }
  function screenSize() {
    var sw = 0
    var sh = 0
    try {
      var win = mc.getWindow()
      sw = Number(win.getGuiScaledWidth())
      sh = Number(win.getGuiScaledHeight())
    } catch (e1) { sw = 0; sh = 0 }
    if (!(sw > 0) || !(sh > 0)) {
      try {
        if (mc.screen) {
          if (!(sw > 0)) sw = Number(mc.screen.width)
          if (!(sh > 0)) sh = Number(mc.screen.height)
        }
      } catch (e2) {}
    }
    if (!(sw > 0)) sw = 320
    if (!(sh > 0)) sh = 240
    return { w: sw, h: sh }
  }
  function mcFont() {
    var f = null
    try { f = mc.font } catch (eF) { f = null }
    return f
  }
  function drawToast(g, font, sw, sh, t, now) {
    var header = '◆ [신기록!] ' + t.bossName + (t.diffName ? ' · ' + t.diffName : '')
    var l1Label = '최단 처치 시간'
    var l1Val = fmtSec(t.sec)
    var l2Label = '최고 단위 DPS'
    var l2Val = fmtDps(t.dps)
    var l2Who = t.dpsName ? ('(' + t.dpsName + ')') : ''
    var nLines = (t.newTime ? 1 : 0) + (t.newDps ? 1 : 0)
    var lineW = tw(font, header)
    var t1 = 0
    var t2 = 0
    var w
    var h
    var x
    var y
    var rem
    var alpha
    var ly
    if (t.newTime) {
      t1 = tw(font, l1Label) + 6 + tw(font, l1Val)
      if (t1 > lineW) lineW = t1
    }
    if (t.newDps) {
      t2 = tw(font, l2Label) + 6 + tw(font, l2Val) + (l2Who ? (5 + tw(font, l2Who)) : 0)
      if (t2 > lineW) lineW = t2
    }
    w = lineW + 24
    if (w < 220) w = 220
    if (w > sw - 12) w = Math.max(120, sw - 12)
    h = nLines >= 2 ? 46 : 35
    x = Math.round((sw - w) / 2)
    y = 10
    rem = t.until - now
    alpha = 1
    if (rem < TOAST_FADE_MS) {
      alpha = rem / TOAST_FADE_MS
      if (alpha < 0) alpha = 0
      if (alpha > 1) alpha = 1
    }
    fillRect(g, x, y, w, h, alphaCol(0xE60B0E15, alpha))
    strokeRect(g, x, y, w, h, alphaCol(0xCCFFD166, alpha))
    fillRect(g, x + 1, y + 1, w - 2, 1, alphaCol(0x1FFFFFFF, alpha))
    fillRect(g, x, y, 2, h, alphaCol(C_GOLD, alpha))
    ly = y + 7
    drawRaw(g, font, header, x + 10, ly, alphaCol(C_GOLD, alpha), false)
    ly = y + 20
    if (t.newTime) {
      drawRaw(g, font, l1Label, x + 10, ly, alphaCol(C_DIM, alpha), false)
      drawRaw(g, font, l1Val, x + 10 + tw(font, l1Label) + 6, ly, alphaCol(C_TITLE, alpha), false)
      ly += 11
    }
    if (t.newDps) {
      drawRaw(g, font, l2Label, x + 10, ly, alphaCol(C_DIM, alpha), false)
      drawRaw(g, font, l2Val, x + 10 + tw(font, l2Label) + 6, ly, alphaCol(C_TITLE, alpha), false)
      if (l2Who) drawRaw(g, font, l2Who, x + 10 + tw(font, l2Label) + 6 + tw(font, l2Val) + 5, ly, alphaCol(C_GOLD_SOFT, alpha), false)
    }
  }
  function onHud(event) {
    var now
    var g
    var font
    var size
    var prev = null
    var began = false
    if (!mc) return
    try { if (!mc.player) return } catch (eP) { return }
    try { if (mc.options && mc.options.hideGui) return } catch (eH) {}
    try { if (mc.screen != null) return } catch (eS) { return }
    if (!newsToast) return
    now = Date.now()
    if (now >= newsToast.until) { newsToast = null; return }
    g = evGui(event)
    if (!g) return
    font = mcFont()
    if (!font) return
    size = screenSize()
    try {
      prev = blendBegin()
      began = true
      drawToast(g, font, size.w, size.h, newsToast, now)
    } catch (eD) { logOnce('toast', eD) }
    if (began) blendEnd(prev)
  }

  // ── Screen 클래스 ──────────────────────────────────────────────────────────
  function makeScreen() {
    return new JavaAdapter(McScreen, {
      init() { this.super$init() },
      renderBackground(g, mx, my, pt) { this.super$renderBackground(g, mx, my, pt) },
      render(g, mx, my, pt) {
        var L
        var k
        var vmx
        var vmy
        var okPose = false
        var prevBlend = null
        var began = false
        try {
          L = layout(this.width, this.height)
          k = L.k
          vmx = (mx - L.ox) / k
          vmy = (my - L.oy) / k
          lastMouse.x = vmx
          lastMouse.y = vmy
          try {
            g.pose().pushPose()
            g.pose().translate(L.ox, L.oy, 0)
            if (k !== 1) g.pose().scale(k, k, 1)
            okPose = true
          } catch (ePose) { okPose = false }
          try {
            prevBlend = blendBegin()
            began = true
            renderAll(g, this.font, vmx, vmy, Date.now())
          } catch (eDraw) {
            try { console.error(TAG + '그리기 오류: ' + eDraw) } catch (e2) {}
          }
          if (began) { blendEnd(prevBlend); began = false }
          if (okPose) { try { g.pose().popPose() } catch (ePop) {} }
        } catch (e) {
          if (began) { try { blendEnd(prevBlend) } catch (eB) {} }
          if (okPose) { try { g.pose().popPose() } catch (ePop2) {} }
          try { console.error(TAG + '렌더 오류: ' + e) } catch (e3) {}
        }
      },
      mouseClicked(mx, my, button) {
        var L
        var vx
        var vy
        var i
        var a
        var hitIt = false
        try {
          if (this.super$mouseClicked(mx, my, button)) return true
          if (button !== 0) return false
          L = layout(this.width, this.height)
          vx = (mx - L.ox) / L.k
          vy = (my - L.oy) / L.k
          for (i = clickPool.length - 1; i >= 0; i--) {
            a = clickPool[i]
            if (!hit(vx, vy, a.x, a.y, a.w, a.h)) continue
            handleClick(a.kind, a.arg)
            hitIt = true
            break
          }
          if (hitIt) return true
          if (!hit(vx, vy, WX, WY, WW, WH)) { closeScreen(); return true }
          return true
        } catch (e) {
          try { console.error(TAG + '클릭 오류: ' + e) } catch (e2) {}
          return true
        }
      },
      keyPressed(keyCode, scanCode, modifiers) {
        try {
          if (keyCode === 256) { closeScreen(); return true }
          if (keyCode === 262) { stepBoss(1); return true }
          if (keyCode === 263) { stepBoss(-1); return true }
          if (keyCode === 49) { setDiff('easy'); return true }
          if (keyCode === 50) { setDiff('normal'); return true }
          if (keyCode === 51) { setDiff('hard'); return true }
          if (keyCode === 82) { requestState(); return true }
          return this.super$keyPressed(keyCode, scanCode, modifiers)
        } catch (e) { return true }
      },
      isPauseScreen() { return false }
    }, Text.of('보스 처치 기록판'))
  }

  // ── HUD 알림 등록 (보스 딜 미터기와 같은 RenderGuiEvent$Post · LOWEST) ──────
  try {
    NativeEvents.onEvent('LOWEST', 'net.neoforged.neoforge.client.event.RenderGuiEvent$Post', function (event) {
      safe('hud_post', function () { onHud(event) })
    })
  } catch (e1) {
    try {
      NativeEvents.onEvent('net.neoforged.neoforge.client.event.RenderGuiEvent$Post', function (event) {
        safe('hud_post', function () { onHud(event) })
      })
    } catch (e2) { console.error(TAG + ' RenderGuiEvent$Post 등록 실패: ' + e2) }
  }

  // ── 다른 화면(보스 던전)에서 열 수 있게 API 노출 — global.RpgBossSpore.record ─
  if (S) {
    S.record = {
      VERSION: 1,
      CH_REC: CH_REC,
      CH_REQ: CH_REQ,
      DIFF_ORDER: DIFF_ORDER,
      DIFF_NAMES: DIFF_NAMES,
      open: open,
      close: closeScreen,
      isOpen: function () { return !!(currentScreen && mc.screen === currentScreen) },
      screen: function () { return currentScreen },
      requestState: requestState,
      handleClick: handleClick,
      stepBoss: stepBoss,
      setDiff: setDiff,
      applyStatePacket: applyStatePacket,
      applyStateObj: applyStateObj,
      onNews: onNews,
      toast: function () { return newsToast },
      clearToast: function () { newsToast = null },
      state: function () { return data },
      selection: function () { return { boss: selBoss, diff: selDiff } },
      select: function (b, d) { if (b) selBoss = String(b); if (d) selDiff = normDiff(d) || selDiff },
      clicks: function () { return clickPool.slice() },
      layout: layout,
      renderAll: renderAll,
      drawToast: drawToast,
      fmt: { int: fmtInt, sec: fmtSec, pct: fmtPct, dps: fmtDps },
      boxes: {
        win: { x: WX, y: WY, w: WW, h: WH },
        closeBtn: BTN_CLOSE, refreshBtn: BTN_REFRESH,
        list: { x: LIST_X, y: BODY_Y, w: LIST_W, h: BODY_H },
        main: { x: MAIN_X, y: BODY_Y, w: MAIN_W, h: BODY_H },
        cardTime: { x: MAIN_X, y: CARD_Y, w: CARD_W, h: CARD_H },
        cardDps: { x: MAIN_X + CARD_W + CARD_GAP, y: CARD_Y, w: CARD_W, h: CARD_H },
        table: { x: MAIN_X, y: TBL_Y, w: MAIN_W, h: TBL_H },
        tabs: { x: TABS_X, y: TABS_Y, w: TAB_W, h: TAB_H, gap: TAB_GAP },
        row: { h: ROW_H, gap: ROW_GAP, head: LIST_HEAD_H },
        cols: { rank: COL_RANK, date: COL_DATE, timeR: COL_TIME_R, top: COL_TOP, pctR: COL_PCT_R, totalR: COL_TOTAL_R, nR: COL_N_R }
      },
      design: { LW: LW, LH: LH }
    }
  } else {
    console.error(TAG + ' global.RpgBossSpore 없음 — 보스 처치 기록판 API 를 노출하지 못했습니다(게임 재시작 필요).')
  }

  console.info(TAG + '클라 v1 준비 완료 — 보스 처치 기록판(모노 다크 글래스 · 보스 12종 · 난이도 3탭 · 최단 시간/최고 DPS 카드 · 최근 5건 표 · [신기록!] 알림 배지 · 진입: 보스 던전 [기록])')
})()
