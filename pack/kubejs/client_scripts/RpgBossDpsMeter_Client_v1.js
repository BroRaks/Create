// kubejs/client_scripts/RpgBossDpsMeter_Client_v1.js
// ⚔️ RRPG 보스전 실시간 딜 미터기 HUD — 클라이언트 (추가 7 · 2026-12-30)
//
// 형락님 지시(추가 10종 중 7번): "보스전 딜 미터기 (클리어 시 파티 DPS · 기여도 순위 요약)"
//   서버: server_scripts/RpgBossDpsMeter_Server_v1.js (채널 'raks:boss_dps' · 서버 → 클라)
//
// ── 무엇을 하나 ──────────────────────────────────────────────────
//   1) 보스전(kubejs:rrpg_boss 차원) 중 화면 우측 중간에 실시간 딜 미터기 패널을 띄운다.
//        · 헤더: ◆ 보스 이름 … 경과 시간(m:ss)
//        · 줄:  순위 · 닉네임 · 누적 피해량 · DPS(/s) + 가로 비율 바(1위 피해 기준) — 상위 3줄까지
//        · 꼬리: 총딜 · 참여 인원 · 경과 초
//        · 본인 줄은 금색 틴트 + 금색 이름으로 강조. 1·2·3위는 금/은/동색.
//        · 2027-01-02 컴팩트 축소: 화면을 가리지 않도록 폭 216→132 · 줄높이 15→12 · 최대 3줄
//          (3줄 216×87 → 132×64 = 면적 45%) · 줄에서 기여도% 글자는 빼고 비율 바로 보여 준다.
//   2) 보스 처치(t:'end') → 8초간 최종 딜량 요약 패널(헤더 '◆ {보스} 처치',
//      아래 금색 진행선이 8초에 걸쳐 줄어들고 마지막 0.6초 페이드아웃).
//   3) 서버 패킷이 3초 넘게 끊기면(차원 이탈·전투 종료) 실시간 패널은 자동으로 숨는다.
//      t:'clear' 를 받으면 즉시 숨긴다. 채팅 요약은 보내지 않는다(기존 RpgBossMeter 채팅과 중복 방지).
//   4) HUD 편집(HudEdit_Client_v1.js) 위젯 'boss_dps_meter' (라벨 '보스 딜 미터기') 로 등록.
//      기본 자리: 화면 오른쪽 중간(오른쪽 여백 8 · 세로 가운데) · 폭 132 · 높이는 줄 수에 따라 28+12n.
//      기본값(dx=0, dy=0, scale=1)이면 pose 변환 없음. 편집 중에는 실데이터가 없어도 데모 3줄을 보여 준다.
//   5) 블렌드 가드: 그리기 전 enableBlend + defaultBlendFunc + setShaderColor(1,1,1,1),
//      끝나면 이전 셰이더 색 복원 + 바닐라 GUI 표준(블렌드 켜짐).
//
// ── 톤 ──────────────────────────────────────────────────────────
//   모노 다크 글래스 — 반투명 차콜(0xCC0B0E15) · 스틸 테두리(0x663C4A62) · 흰 글자 · 금색 강조(0xFFFFD166)
//
//   Rhino 규칙: var 만 · 화살표 함수/템플릿 금지 · 8자리 색은 |0 · drawString 시그니처 명시 ·
//               블록 안 var 금지 · global 새 키 대입 금지.
(function () {
  'use strict'

  var TAG = '[보스딜미터UI] '
  var CH = 'raks:boss_dps'
  var DIM_BOSS = 'kubejs:rrpg_boss'
  var WIDGET_ID = 'boss_dps_meter'
  var WIDGET_LABEL = '보스 딜 미터기'

  // ── 배치 · 치수 (논리 GUI px) ─ 2027-01-02 컴팩트 축소 ────────────
  var W_D = 132
  var PAD_X = 4
  var PAD_T = 3
  var HEADER_H = 10
  var ROW_H = 12
  var FOOTER_H = 9
  var PAD_B = 3
  var BAR_Y = 10
  var BAR_H = 2
  var NAME_X = 10
  var NAME_W = 27                     // 한글 3자(27px)까지 — 넘으면 '..' 말줄임
  var INNER_W = W_D - PAD_X * 2       // 124
  var DMG_R = INNER_W - 44            // 80 — 오른쪽 DPS 칸(42px + 2px)을 남기고 오른쪽 정렬
  var DPS_R = INNER_W                 // 124
  var RIGHT_MARGIN = 8
  var MAX_ROWS = 3                    // 표시는 상위 3줄까지(참여 인원은 꼬리에 n명 그대로)
  // 시간
  var STALE_MS = 3000                // 서버 스냅샷 0.5초 주기 — 3초 끊기면 숨김
  var RESULT_MS = 8000               // 처치 최종 요약 8초
  var FADE_OUT_MS = 600

  // ── 색 ─────────────────────────────────────────────────────────
  var COL_BG = (0xCC0B0E15 | 0)
  var COL_BORDER = (0x663C4A62 | 0)
  var COL_TOP_LINE = (0x14FFFFFF | 0)
  var COL_DIVIDER = (0x333C4A62 | 0)
  var COL_ROW_TOP = (0x14FFD166 | 0)
  var COL_ROW_SELF = (0x24FFD166 | 0)
  var COL_TITLE = (0xFFF4F6FA | 0)
  var COL_TEXT = (0xFFE8ECF3 | 0)
  var COL_DIM = (0xFF9AA4B5 | 0)
  var COL_GOLD = (0xFFFFD166 | 0)
  var COL_SELF = (0xFFFFE7A3 | 0)
  var COL_SILVER = (0xFFC9D4E3 | 0)
  var COL_BRONZE = (0xFFD9A066 | 0)
  var COL_STEEL = (0xFF7FA6D8 | 0)
  var COL_RANK_DIM = (0xFF7A8699 | 0)
  var COL_BAR_BG = (0x26FFFFFF | 0)

  // HUD 편집 중 보여 주는 데모 (3인 · 12.3초 · 합계 25,400 = 48.6 / 32.3 / 19.1%)
  var DEMO = {
    id: 0, name: '균사체 포자 군주', total: 25400, sec: 12.3, n: 3,
    rows: [
      { name: '형락', dmg: 12345, dps: 1004 },
      { name: '민수', dmg: 8210, dps: 667 },
      { name: '지우', dmg: 4845, dps: 394 }
    ]
  }

  var mc = null
  try { mc = Java.loadClass('net.minecraft.client.Minecraft').getInstance() } catch (eMc) { mc = null }
  if (!mc) {
    try { console.error(TAG + 'Minecraft 인스턴스를 얻지 못했습니다.') } catch (e0) {}
    return
  }
  var HudEditApi = (typeof global !== 'undefined' && global && global.HudEdit) ? global.HudEdit : null
  var RenderSysCls = null
  try { RenderSysCls = Java.loadClass('com.mojang.blaze3d.systems.RenderSystem') } catch (eRS) { RenderSysCls = null }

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

  // ── 패킷 읽기 도우미 — CompoundTag(Java) · 일반 객체(목) 둘 다 ────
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

  // ── 상태 ───────────────────────────────────────────────────────
  // live   = { id, name, total, sec, n, rows:[{name,dmg,dps}], at }
  // result = { ..., at, until }
  var live = null
  var result = null

  function parseRows(d) {
    var raw = dStr(d, 'rows', '')
    var out = []
    if (!raw) return out
    var lines = raw.split('\n')
    var i
    for (i = 0; i < lines.length && out.length < MAX_ROWS; i++) {
      var ln = lines[i]
      if (!ln) continue
      if (ln.charAt(ln.length - 1) === '\r') ln = ln.substring(0, ln.length - 1)
      var f = ln.split('|')
      if (f.length < 3) continue
      var nm = String(f[0] || '')
      var dm = Number(f[1])
      var dp = Number(f[2])
      if (!isFinite(dm) || dm < 0) dm = 0
      if (!isFinite(dp) || dp < 0) dp = 0
      if (!nm) nm = '플레이어'
      out.push({ name: nm, dmg: dm, dps: dp })
    }
    return out
  }
  function readSnap(d, now) {
    var rows = parseRows(d)
    var n = Math.round(dNum(d, 'n', rows.length))
    if (!(n > rows.length)) n = rows.length
    var snap = {
      id: Math.floor(dNum(d, 'id', 0)),
      name: dStr(d, 'name', '보스'),
      total: Math.max(0, Math.round(dNum(d, 'total', 0))),
      sec: Math.max(0, dNum(d, 'sec', 0)),
      n: n,
      rows: rows,
      at: now
    }
    return snap
  }
  function onPacket(event) {
    var d = null
    try { d = event.data } catch (e0) { return }
    if (!d) return
    var now = Date.now()
    var t = dStr(d, 't', '')
    if (t === 'end') {
      var snap = readSnap(d, now)
      if (!(snap.rows.length > 0)) return
      snap.until = now + RESULT_MS
      result = snap
      live = null
      return
    }
    if (t === 'clear') {
      if (!live) return
      var cid = Math.floor(dNum(d, 'id', 0))
      if (cid > 0 && live.id !== cid) return
      live = null
      return
    }
    if (t !== 'live') return
    var s = readSnap(d, now)
    if (!(s.rows.length > 0)) return
    if (result) {
      if (result.id === s.id) return   // 이미 처치 결과 표시 중 — 같은 전투의 뒤늦은 live 무시
      result = null
    }
    live = s
  }
  function clearAll() {
    live = null
    result = null
  }
  try {
    NetworkEvents.dataReceived(CH, function (event) {
      safe('packet', function () { onPacket(event) })
    })
  } catch (eRegNet) { console.error(TAG + CH + ' 수신기 등록 실패: ' + eRegNet) }
  try {
    if (typeof ClientEvents !== 'undefined' && ClientEvents && typeof ClientEvents.loggedOut === 'function') {
      ClientEvents.loggedOut(function () { clearAll() })
    }
  } catch (eLogout) {}
  try {
    if (typeof ClientEvents !== 'undefined' && ClientEvents && typeof ClientEvents.loggedIn === 'function') {
      ClientEvents.loggedIn(function () { clearAll() })
    }
  } catch (eLogin) {}

  // ── 차원 읽기 (RRPG_ZoneBadge_Client_v1.js 와 같은 3중 안전화) ────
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
        try {
          var k = d()
          if (k) {
            try { out = dimNorm(k.location()) } catch (eL) { out = '' }
            if (!out) out = dimNorm(k)
          }
        } catch (eD) {}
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
    try { out = dimReadOf(mc.level) } catch (eA) { out = '' }
    if (out) return out
    try {
      var pl = mc.player
      if (pl) {
        var lv1 = null
        try { lv1 = (typeof pl.level === 'function') ? pl.level() : pl.level } catch (eP) { lv1 = null }
        out = dimReadOf(lv1)
        if (out) return out
      }
    } catch (eB) {}
    return out || ''
  }

  // ── 그리기 기본 ────────────────────────────────────────────────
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
  function truncName(font, name, maxW) {
    var s = String(name === undefined || name === null ? '' : name)
    if (tw(font, s) <= maxW) return s
    while (s.length > 1 && tw(font, s + '..') > maxW) s = s.substring(0, s.length - 1)
    while (s.length > 1 && s.charAt(s.length - 1) === ' ') s = s.substring(0, s.length - 1)
    return s + '..'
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
  function drawTxt(g, font, s, x, y, col) {
    var str = String(s === undefined || s === null ? '' : s)
    if (!str) return
    var x0 = Math.round(x), y0 = Math.round(y), c = col | 0
    try {
      if (typeof g[DRAW_STR_SIG] === 'function') { g[DRAW_STR_SIG](font, str, x0, y0, c, false); return }
    } catch (e1) {}
    try { g.drawString(font, str, x0, y0, c, false) } catch (e2) {}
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

  // ── 숫자 · 시간 표기 ─────────────────────────────────────────────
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
  function fmtDmg(n) {
    var v = Math.round(Number(n) || 0)
    if (v >= 1000000) return String(Math.round(v / 10000) / 100) + 'M'
    return fmtInt(v)
  }
  function fmtDps(n) {
    var v = Math.round(Number(n) || 0)
    if (v >= 100000) return String(Math.round(v / 1000)) + 'K/s'
    if (v >= 10000) return String(Math.round(v / 100) / 10) + 'K/s'
    return fmtInt(v) + '/s'
  }
  function fmtPct(p) {
    var v = Math.round(Number(p) * 10) / 10
    return String(v) + '%'
  }
  function fmtSec(sec) {
    var v = Number(sec) || 0
    if (v < 60) return (Math.round(v * 10) / 10) + '초'
    var m = Math.floor(v / 60)
    var s = Math.floor(v % 60)
    return m + ':' + (s < 10 ? '0' : '') + s
  }
  function fmtClock(sec) {
    var v = Math.max(0, Number(sec) || 0)
    var m = Math.floor(v / 60)
    var s = Math.floor(v % 60)
    return m + ':' + (s < 10 ? '0' : '') + s
  }

  // ── 패널 박스 ──────────────────────────────────────────────────
  function panelHeight(n) {
    if (!(n >= 1)) n = 1
    return PAD_T + HEADER_H + 1 + n * ROW_H + 2 + FOOTER_H + PAD_B
  }
  function panelBox(sw, sh, n) {
    var h = panelHeight(n)
    var w = W_D
    if (w > sw - 8) w = Math.max(96, Math.round(sw - 8))
    var x = sw - w - RIGHT_MARGIN
    if (x < 4) x = 4
    var y = Math.round((sh - h) / 2)
    if (y < 4) y = 4
    if (y > sh - h - 4) y = sh - h - 4
    return { x: x, y: y, w: w, h: h }
  }

  // ── 알파 블렌딩 가드 (RpgHud_Client_v1.js 와 같은 방식) ───────────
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

  // ── 화면 · 이벤트 도우미 ─────────────────────────────────────────
  function evGui(e) {
    try { if (e && e.getGuiGraphics) return e.getGuiGraphics() } catch (x) {}
    try { if (e && e.guiGraphics) return e.guiGraphics } catch (x2) {}
    return null
  }
  function screenSize() {
    var sw = 0, sh = 0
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
  function selfName() {
    try {
      var p = mc.player
      if (!p) return ''
      try {
        var gp = p.getGameProfile()
        if (gp) { var n = String(gp.getName()); if (n) return n }
      } catch (e1) {}
      try {
        var nm = p.getName()
        if (nm) {
          var t = String((typeof nm.getString === 'function') ? nm.getString() : nm)
          if (t) return t
        }
      } catch (e2) {}
    } catch (e0) {}
    return ''
  }
  function heEditing() {
    return !!(HudEditApi && typeof HudEditApi.isEditing === 'function' && HudEditApi.isEditing())
  }

  // ── 패널 그리기 ────────────────────────────────────────────────
  function drawPanel(g, font, box, mode, data, alpha, remainFrac) {
    var rows = data.rows || []
    if (rows.length === 0) return
    var n = rows.length
    var x = box.x, y = box.y, w = box.w, h = box.h
    var innerW = w - PAD_X * 2
    var self = selfName()
    var topDmg = rows[0].dmg > 0 ? rows[0].dmg : 0

    // 배경 · 테두리 · 윗줄 하이라이트 · 왼쪽 금색 띠
    fillRect(g, x, y, w, h, alphaCol(COL_BG, alpha))
    strokeRect(g, x, y, w, h, alphaCol(COL_BORDER, alpha))
    fillRect(g, x + 1, y + 1, w - 2, 1, alphaCol(COL_TOP_LINE, alpha))
    fillRect(g, x, y, 2, PAD_T + HEADER_H, alphaCol(COL_GOLD, alpha))

    // 헤더 (결과 모드: 보스 이름 + 금색 '처치', 오른쪽은 비움 — 이름이 잘리지 않게)
    var hy = y + PAD_T
    var isRes = (mode === 'result')
    var rightTxt = isRes ? '' : fmtClock(data.sec)
    var rightW = Math.round(tw(font, rightTxt))
    var rightX = x + w - PAD_X - rightW
    var suffix = isRes ? ' 처치' : ''
    var suffixW = Math.round(tw(font, suffix))
    var nameMax = innerW - 10 - rightW - 3 - suffixW
    if (nameMax < 20) nameMax = 20
    var nameTxt = truncName(font, data.name, nameMax)
    drawTxt(g, font, '◆', x + PAD_X, hy + 1, alphaCol(COL_GOLD, alpha))
    drawTxt(g, font, nameTxt, x + PAD_X + 10, hy + 1, alphaCol(isRes ? COL_GOLD : COL_TITLE, alpha))
    if (isRes) drawTxt(g, font, suffix, x + PAD_X + 10 + Math.round(tw(font, nameTxt)), hy + 1, alphaCol(COL_GOLD, alpha))
    if (rightTxt) drawTxt(g, font, rightTxt, rightX, hy + 1, alphaCol(COL_DIM, alpha))
    var divY = hy + HEADER_H
    fillRect(g, x + PAD_X, divY, innerW, 1, alphaCol(COL_DIVIDER, alpha))

    // 줄들 — 순위 · 닉네임 · 누적 피해량 · DPS(/s) + 비율 바(기여도% 글자는 빼고 바 길이로 보여 준다)
    var rowTop = divY + 1
    var i
    for (i = 0; i < n; i++) {
      var r = rows[i]
      var ry = rowTop + i * ROW_H
      var isSelf = !!self && r.name === self
      if (isSelf) fillRect(g, x + 2, ry, w - 4, ROW_H - 1, alphaCol(COL_ROW_SELF, alpha))
      else if (i === 0) fillRect(g, x + 2, ry, w - 4, ROW_H - 1, alphaCol(COL_ROW_TOP, alpha))
      var rcol = i === 0 ? COL_GOLD : (i === 1 ? COL_SILVER : (i === 2 ? COL_BRONZE : COL_RANK_DIM))
      drawTxt(g, font, String(i + 1), x + PAD_X, ry + 1, alphaCol(rcol, alpha))
      var nmTxt = truncName(font, r.name, NAME_W)
      drawTxt(g, font, nmTxt, x + PAD_X + NAME_X, ry + 1, alphaCol(isSelf ? COL_SELF : COL_TEXT, alpha))
      var dTxt = fmtDmg(r.dmg)
      drawTxt(g, font, dTxt, x + PAD_X + DMG_R - Math.round(tw(font, dTxt)), ry + 1, alphaCol(COL_TITLE, alpha))
      var sTxt = fmtDps(r.dps)
      drawTxt(g, font, sTxt, x + PAD_X + DPS_R - Math.round(tw(font, sTxt)), ry + 1, alphaCol(COL_DIM, alpha))
      // 가로 비율 바 (1위 피해 기준)
      var frac = topDmg > 0 ? r.dmg / topDmg : 0
      if (frac < 0) frac = 0
      if (frac > 1) frac = 1
      fillRect(g, x + PAD_X, ry + BAR_Y, innerW, BAR_H, alphaCol(COL_BAR_BG, alpha))
      var fw = Math.round(innerW * frac)
      if (fw < 1) fw = 1
      var bcol = isSelf ? COL_SELF : (i === 0 ? COL_GOLD : (i === 1 ? COL_SILVER : (i === 2 ? COL_BRONZE : COL_STEEL)))
      fillRect(g, x + PAD_X, ry + BAR_Y, fw, BAR_H, alphaCol(bcol, alpha))
    }

    // 꼬리 — 왼쪽 총딜 · 오른쪽 인원·경과 초
    var fy = rowTop + n * ROW_H + 2
    var footR = (data.n || n) + '명 ' + fmtSec(data.sec)
    var footRW = Math.round(tw(font, footR))
    var footLMax = innerW - footRW - 4
    if (footLMax < 24) footLMax = 24
    var footL = '총딜 ' + fmtDmg(data.total)
    drawTxt(g, font, truncName(font, footL, footLMax), x + PAD_X, fy, alphaCol(COL_DIM, alpha))
    drawTxt(g, font, footR, x + w - PAD_X - footRW, fy, alphaCol(COL_DIM, alpha))

    // 처치 결과 — 아래쪽 금색 진행선(8초에 걸쳐 줄어듦)
    if (isRes) {
      var pw = Math.round((w - 2) * remainFrac)
      if (pw > 0) fillRect(g, x + 1, y + h - 3, pw, 2, alphaCol(COL_GOLD, alpha))
    }
  }

  function onHud(event) {
    if (!mc) return
    var editing = heEditing()
    try { if (mc.options && mc.options.hideGui) return } catch (eH) {}
    try { if (!mc.player) return } catch (eP) { return }
    try { if (mc.screen != null && !editing) return } catch (eS) {}
    var now = Date.now()
    if (live && (now - live.at > STALE_MS)) live = null
    if (result && now >= result.until) result = null
    var mode = ''
    var data = null
    var alpha = 1
    var remainFrac = 1
    if (live) {
      mode = 'live'
      data = live
    } else if (result) {
      mode = 'result'
      data = result
      var rem = result.until - now
      if (rem < FADE_OUT_MS) {
        alpha = rem / FADE_OUT_MS
        if (alpha < 0) alpha = 0
        if (alpha > 1) alpha = 1
      }
      remainFrac = rem / RESULT_MS
      if (remainFrac < 0) remainFrac = 0
      if (remainFrac > 1) remainFrac = 1
    } else if (editing) {
      mode = 'demo'
      data = DEMO
    } else {
      return
    }
    if (mode !== 'demo' && !editing && dimIdNow() !== DIM_BOSS) return
    var g = evGui(event)
    if (!g) return
    var font = mcFont()
    if (!font) return
    var size = screenSize()
    var sw = size.w, sh = size.h
    var rows = data.rows || []
    var n = rows.length > 0 ? rows.length : 1
    var box = panelBox(sw, sh, n)
    // HUD 편집(2026-12-30) — 숨김 · 오프셋 · 배율. 기본값이면 pose 변환 없음(0px 동일)
    var heOff = null
    if (HudEditApi && typeof HudEditApi.getOffset === 'function') {
      try { heOff = HudEditApi.getOffset(WIDGET_ID, sw, sh) } catch (eO) { heOff = null }
      if (heOff && heOff.hidden) return
    }
    var hePose = false
    if (heOff && heOff.active && HudEditApi && typeof HudEditApi.beginPose === 'function') {
      hePose = !!HudEditApi.beginPose(g, WIDGET_ID, box.x, box.y, box.w, box.h)
    }
    var prev = blendBegin()
    try {
      drawPanel(g, font, box, mode, data, alpha, remainFrac)
    } finally {
      blendEnd(prev)
      if (hePose && HudEditApi && typeof HudEditApi.endPose === 'function') { try { HudEditApi.endPose(g) } catch (eEp) {} }
    }
  }

  // ── HUD 편집 등록 — 기본 자리: 오른쪽 중간 · 오른쪽 여백 8 · 세로 가운데 ──
  try {
    if (HudEditApi && typeof HudEditApi.register === 'function') {
      HudEditApi.register(WIDGET_ID, {
        label: WIDGET_LABEL,
        bounds: function (sw, sh) {
          var n = 3
          var d = live || result
          if (d && d.rows && d.rows.length > 0) n = d.rows.length
          var box = panelBox(sw, sh, n)
          return { x: box.x, y: box.y, w: box.w, h: box.h }
        }
      })
    }
  } catch (eHeReg) {}

  try {
    NativeEvents.onEvent('LOWEST', 'net.neoforged.neoforge.client.event.RenderGuiEvent$Post', function (event) {
      safe('hud_post', function () { onHud(event) })
    })
  } catch (e1) {
    try {
      NativeEvents.onEvent('net.neoforged.neoforge.client.event.RenderGuiEvent$Post', function (event) {
        safe('hud_post', function () { onHud(event) })
      })
    } catch (e2) {
      console.error(TAG + ' RenderGuiEvent$Post 등록 실패: ' + e2)
    }
  }

  console.info(TAG + '클라 v1 컴팩트 준비 완료 — 우측 중간 132×64(상위 3줄) 모노 다크 글래스 딜 미터기(순위·닉네임·누적 피해·DPS + 비율 바 · 본인 줄 금색 강조 · 처치 후 8초 최종 요약 · HUD 편집 boss_dps_meter)')
})()
