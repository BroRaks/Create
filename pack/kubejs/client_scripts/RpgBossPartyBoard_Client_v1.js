// kubejs/client_scripts/RpgBossPartyBoard_Client_v1.js
// 🤝 RRPG 보스 파티 모집 게시판 — 클라이언트 (추가 10종 중 2번 · 2027-01-01)
//
//   서버: server_scripts/RpgBossPartyBoard_Server_v1.js
//         · 'raks:boss_party_req' (클라 → 서버) { act:'open'|'refresh'|'post'|'join'|'leave'|'cancel'|'close'|'bye', ... }
//         · 'raks:boss_party'     (서버 → 클라) { act:'state', json } · { act:'notice', kind, title, line }
//
// ── 무엇을 하나 ──────────────────────────────────────────────────────────────
//   1) 「보스 파티 모집 게시판」 화면 — 보스 처치 기록판(561f8c7) · 보스 딜 미터기와 같은 모노 다크 글래스 + 골드 포인트
//        · 위: 난이도 필터 [전체][쉬움][보통][어려움] + 보스 필터 [전체] + 보스 12종 칩
//        · 왼쪽: 모집 중인 파티 목록 (5줄씩 페이지 · 보스/난이도/방장/인원/남은 시간/한 줄 메모 · [참가] 원클릭)
//            - 내가 참가한 글은 [참가 취소], 내 글은 [내 모집] (참가 불가)
//            - 모집 글이 없으면 '현재 모집 중인 파티가 없습니다' 빈 상태 (가짜 모집 글 0)
//        · 오른쪽: 「내 모집 글 등록」 — 보스(◀ ▶)·난이도·목표 인원(2~6명)·한 줄 메모(최대 30자 입력칸)·[모집 등록]
//            - 내 모집 글이 있으면 「내 모집 글」 카드 — 참가자 명단 · [마감] [취소]
//   2) 진입 — 기존 「보스 던전」 UI(BossDungeon_Client_v1.js) 히어로 아래 띠의 [파티 모집] 버튼 → S.partyBoard.open('spore', 난이도)
//        새 명령어 · 새 키바인드 · 새 HUD 위젯 없음.
//   3) 조작 — 클릭: 필터·페이지·[참가]/[참가 취소]/[마감]/[취소]/폼 · 키: ESC 닫기 · R 새로고침 · 메모칸 클릭 후 타이핑 · Backspace · Enter 등록
//   4) 알림 토스트 — 참가/모집 완료/취소/만료/오타(오류) 패킷을 받으면 게시판 위 또는 HUD 위 가운데에 5초 배지(끝 0.5초 페이드아웃)
//   5) 좌표계 — 논리 1600×900 캔버스에 그린 뒤 k = min(sw/1600, sh/900) 로 통째로 확대/축소(보스 처치 기록판과 같은 방식).
//   6) 블렌드 가드 — 반투명 fill 전에 enableBlend + defaultBlendFunc + setShaderColor(1,1,1,1), 끝나면 이전 색 복원.
//   7) 텍스처 없음(전부 fill 그리기) — 검정 사각형 사고 위험 없음.
//
//   Rhino 규칙: var 만 · 화살표 함수/템플릿 금지 · 블록 안 var 금지 · global 새 키 대입 금지
//               (startup 이 만든 global.RpgBossSpore 의 속성 partyBoard 만 채운다).
(function () {
  'use strict'

  var TAG = '[파티모집UI] '
  var CH_RESP = 'raks:boss_party'
  var CH_REQ = 'raks:boss_party_req'
  var DIFF_ORDER = ['easy', 'normal', 'hard']
  var DIFF_NAMES = { easy: '쉬움', normal: '보통', hard: '어려움' }
  var MEMO_MAX = 30
  var CAP_MIN = 2
  var CAP_MAX = 6
  var TOAST_MS = 5000
  var TOAST_FADE_MS = 500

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

  // ── 색 — 모노 다크 글래스 + 골드 포인트 (보스 처치 기록판 · ESC-A 와 같은 톤) ──────
  var C_BG = (0xB8060810 | 0)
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
  var C_CHIP = (0x14FFFFFF | 0)
  var C_CHIP_HOVER = (0x26FFFFFF | 0)
  var C_CHIP_BORDER = (0x333C4A62 | 0)
  var C_ROW_HOVER = (0x14FFFFFF | 0)
  var C_ROW_ALT = (0x0AFFFFFF | 0)
  var C_ERR = (0xFFFF8A80 | 0)
  var C_ERR_TEXT = (0xFFFFB4AC | 0)
  var C_OK = (0xFF9BE3A6 | 0)
  // 난이도 배지 색 — 쉬움(초록) · 보통(골드) · 어려움(장미)
  var C_EASY_BG = (0x266FD08C | 0)
  var C_EASY_EDGE = (0x8072D68C | 0)
  var C_EASY_TX = (0xFF9BE3A6 | 0)
  var C_NORM_BG = (0x33FFD166 | 0)
  var C_NORM_EDGE = (0x99FFD166 | 0)
  var C_NORM_TX = (0xFFFFE7A3 | 0)
  var C_HARD_BG = (0x26FF7B7B | 0)
  var C_HARD_EDGE = (0x99FF8A80 | 0)
  var C_HARD_TX = (0xFFFFA8A0 | 0)

  // ── 배치 — 논리 1600×900 ────────────────────────────────────────────────────
  var LW = 1600
  var LH = 900
  var WX = 110
  var WY = 64
  var WW = 1380
  var WH = 772
  var HDR_H = 112
  var PAD = 32
  var FILTER_X = WX + PAD                  // 142
  var FILTER_Y = WY + HDR_H                // 176
  var FILTER_W = WW - PAD * 2              // 1316
  var FILTER_H = 126
  var BODY_Y = FILTER_Y + FILTER_H + 12    // 314
  var BODY_B = WY + WH - 76                // 760
  var BODY_H = BODY_B - BODY_Y             // 446
  var LIST_X = FILTER_X                    // 142
  var LIST_W = 858
  var MY_X = LIST_X + LIST_W + 16          // 1016
  var MY_W = (WX + WW - PAD) - MY_X        // 442
  var MY_IN_X = MY_X + 22                  // 1038
  var MY_IN_W = MY_W - 44                  // 398
  var LIST_HEAD_H = 46
  var ROW_H = 74
  var ROW_GAP = 6
  var PAGE_SIZE = 5
  var DIFF_LABEL_X = 160
  var DIFF_ROW_Y = 184
  var DIFF_CHIP_W = 84
  var DIFF_CHIP_H = 30
  var DIFF_CHIP_GAP = 8
  var CHIP_X0 = 224
  var CHIP_X1 = 1440
  var BOSS_ROW_Y = 224
  var BOSS_CHIP_H = 28
  var BOSS_CHIP_GAP = 6
  var BOSS_CHIP_PAD = 18
  var BTN_CLOSE = { x: WX + WW - PAD - 128, y: WY + 30, w: 128, h: 40 }              // 1330, 94
  var BTN_REFRESH = { x: WX + WW - PAD - 128 - 12 - 148, y: WY + 30, w: 148, h: 40 }  // 1170, 94
  var FOOTER_LINE_Y = WY + WH - 56         // 780
  var FOOTER_TXT_Y = WY + WH - 42          // 794
  var MEMO_BOX = { x: MY_IN_X, y: BODY_Y + 290, w: MY_IN_W, h: 40 }
  var SUBMIT_BTN = { x: MY_IN_X, y: BODY_Y + 382, w: MY_IN_W, h: 48 }

  // ── 패킷 읽기 도우미 — CompoundTag(Java) · 일반 객체(목) 둘 다 ────────────────
  function dStr(d, key, defVal) {
    var raw = ''
    var t = null
    if (!d) return defVal === undefined ? '' : defVal
    try {
      if (typeof d.getString === 'function') {
        var v = String(d.getString(key) || '')
        if (v) return v
      }
    } catch (e1) {}
    try {
      t = d[key]
      if (t !== undefined && t !== null) {
        raw = String(t)
        if (raw !== '[object Object]') {
          if (raw.length >= 2 && raw.charAt(0) === '"' && raw.charAt(raw.length - 1) === '"') raw = raw.substring(1, raw.length - 1)
          if (raw) return raw
        }
      }
    } catch (e2) {}
    return defVal === undefined ? '' : defVal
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
    var i = 0
    var c = 0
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
    var out = str
    if (!(sc > 0)) sc = 1
    if (tw(font, str) * sc <= maxW) return str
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
    var x0 = 0
    var y0 = 0
    if (!str) return
    x0 = Math.round(x)
    y0 = Math.round(y)
    try {
      if (typeof g[DRAW_STR_SIG] === 'function') { g[DRAW_STR_SIG](font, str, x0, y0, col | 0, !!shadow); return }
    } catch (e1) {}
    try { g.drawString(font, str, x0, y0, col | 0, !!shadow) } catch (e2) {}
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
    var al = 0
    if (a >= 0.999) return c
    if (a <= 0) return (c & 0x00FFFFFF)
    al = Math.round(((c >>> 24) & 0xFF) * a)
    if (al < 0) al = 0
    if (al > 255) al = 255
    return ((al << 24) | (c & 0xFFFFFF)) | 0
  }

  // ── 알파 블렌딩 가드 (보스 처치 기록판과 같은 방식) ──────────────────────────
  function blendBegin() {
    var prev = null
    var c = null
    if (!RenderSysCls) return prev
    try {
      c = RenderSysCls.getShaderColor()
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

  // ── 표기 도우미 ─────────────────────────────────────────────────────────────
  function fmtTime(sec) {
    var s = Math.max(0, Math.floor(Number(sec) || 0))
    var m = Math.floor(s / 60)
    var r = s % 60
    return m + ':' + (r < 10 ? '0' : '') + r
  }
  function fmtAgo(sec) {
    var s = Math.max(0, Math.floor(Number(sec) || 0))
    if (s < 15) return '방금 전'
    if (s < 60) return s + '초 전'
    return Math.floor(s / 60) + '분 전'
  }
  function normDiff(id) {
    var k = String(id === undefined || id === null ? '' : id).toLowerCase()
    if (k === 'easy' || k === '쉬움') return 'easy'
    if (k === 'hard' || k === '어려움') return 'hard'
    if (k === 'normal' || k === '보통') return 'normal'
    return ''
  }
  function charCodeOf(ch) {
    if (typeof ch === 'number') return ch
    var s = String(ch)
    if (!s) return 0
    return s.charCodeAt(0)
  }

  // ── 상태 ────────────────────────────────────────────────────────────────────
  var data = null            // { v, now, my, myName, bosses:[{key,name}], diffs:[{id,name}], posts:[…], mine:{…}|null, total }
  var stateAt = 0
  var loadErr = false
  var filter = { boss: 'all', diff: 'all' }
  var page = 0
  var form = { boss: 'spore', diff: 'normal', cap: 4, memo: '', focus: false }
  var currentScreen = null
  var lastMouse = { x: -1, y: -1 }
  var clickPool = []
  var toast = null

  function bossList() { return (data && data.bosses && data.bosses.length) ? data.bosses : [] }
  function diffList() {
    var out = []
    var i = 0
    var ds = (data && data.diffs && data.diffs.length) ? data.diffs : null
    if (ds) return ds
    for (i = 0; i < DIFF_ORDER.length; i++) out.push({ id: DIFF_ORDER[i], name: DIFF_NAMES[DIFF_ORDER[i]] })
    return out
  }
  function bossByKey(k) {
    var l = bossList()
    var i = 0
    for (i = 0; i < l.length; i++) if (l[i] && l[i].key === k) return l[i]
    return null
  }
  function minePost() { return (data && data.mine) ? data.mine : null }
  function remLeft(post, now) {
    var left = Number(post.rem) - (now - stateAt) / 1000
    if (!isFinite(left) || left < 0) left = 0
    return left
  }
  function agoNow(sec, now) {
    var v = Number(sec) + (now - stateAt) / 1000
    if (!isFinite(v) || v < 0) v = 0
    return v
  }
  function filteredPosts() {
    var all = (data && data.posts) ? data.posts : []
    var out = []
    var i = 0
    var p = null
    for (i = 0; i < all.length; i++) {
      p = all[i]
      if (!p) continue
      if (filter.boss !== 'all' && p.boss !== filter.boss) continue
      if (filter.diff !== 'all' && p.diff !== filter.diff) continue
      out.push(p)
    }
    return out
  }
  function pagesOf(total) {
    var n = Math.ceil((Number(total) || 0) / PAGE_SIZE)
    return n < 1 ? 1 : n
  }
  function clampPage() {
    var list = filteredPosts()
    var pages = pagesOf(list.length)
    if (page >= pages) page = pages - 1
    if (page < 0) page = 0
    return pages
  }
  function applyStateObj(obj) {
    if (!obj || typeof obj !== 'object') { loadErr = true; return false }
    if (!obj.bosses) obj.bosses = []
    if (!obj.diffs) obj.diffs = []
    if (!obj.posts) obj.posts = []
    data = obj
    stateAt = Date.now()
    loadErr = false
    if (!bossByKey(form.boss) && obj.bosses.length) form.boss = obj.bosses[0].key
    if (!normDiff(form.diff)) form.diff = 'normal'
    if (obj.mine) form.focus = false
    clampPage()
    return true
  }
  function applyStatePacket(d) {
    var raw = ''
    if (!d) return false
    try { if (typeof d.getString === 'function') raw = String(d.getString('json') || '') } catch (e0) { raw = '' }
    if (!raw) { try { raw = String(d.json || '') } catch (e1) { raw = '' } }
    if (!raw) { data = null; loadErr = true; return false }
    try {
      return applyStateObj(JSON.parse(raw))
    } catch (e2) { data = null; loadErr = true; return false }
  }
  function onNotice(d) {
    var kind = ''
    var title = ''
    var line = ''
    var now = Date.now()
    if (!d) return
    kind = dStr(d, 'kind', 'ok') || 'ok'
    title = dStr(d, 'title', '')
    line = dStr(d, 'line', '')
    if (!title && !line) return
    toast = { kind: kind, title: title || '◆ [파티 모집]', line: line, at: now, until: now + TOAST_MS }
  }
  function clearToast() { toast = null }

  // ── 네트워크 ────────────────────────────────────────────────────────────────
  try {
    NetworkEvents.dataReceived(CH_RESP, function (event) {
      safe('packet', function () {
        var d = null
        var act = ''
        try { d = event ? event.data : null } catch (e0) { d = null }
        if (!d) return
        act = dStr(d, 'act', '')
        if (act === 'state') { applyStatePacket(d); return }
        if (act === 'notice') { onNotice(d); return }
      })
    })
  } catch (eRegNet) { console.error(TAG + CH_RESP + ' 수신기 등록 실패: ' + eRegNet) }

  function sendAct(payload) {
    try {
      if (mc && mc.player && typeof mc.player.sendData === 'function') { mc.player.sendData(CH_REQ, payload); return true }
    } catch (e0) { logOnce('send', e0) }
    return false
  }
  function requestState() { return sendAct({ act: data ? 'refresh' : 'open' }) }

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
    var k = 1
    if (!(sw > 0) || !(sh > 0)) { sw = 960; sh = 540 }
    k = Math.min(sw / LW, sh / LH)
    if (!(k > 0)) k = 1
    return { k: k, ox: Math.round((sw - LW * k) / 2), oy: Math.round((sh - LH * k) / 2) }
  }
  function hit(mx, my, x, y, w, h) {
    return mx >= x && mx < x + w && my >= y && my < y + h
  }
  function stepFormBoss(dir) {
    var bs = bossList()
    var n = bs.length
    var i = 0
    var cur = -1
    var nxt = 0
    if (!n) return
    for (i = 0; i < n; i++) if (bs[i].key === form.boss) cur = i
    nxt = (cur + (dir >= 0 ? 1 : -1) + n) % n
    form.boss = bs[nxt].key
    sound('UI_BUTTON_CLICK', 1.2)
  }
  function submitForm() {
    var boss = String(form.boss || 'spore')
    var diff = normDiff(form.diff) || 'normal'
    var cap = Number(form.cap) || 4
    if (cap < CAP_MIN) cap = CAP_MIN
    if (cap > CAP_MAX) cap = CAP_MAX
    sendAct({ act: 'post', boss: boss, diff: diff, cap: String(cap), memo: String(form.memo || '') })
    form.focus = false
    sound('UI_BUTTON_CLICK', 1.2)
    return true
  }
  function handleClick(kind, arg) {
    var pages = 1
    var d = ''
    var c = 0
    if (kind === 'close') { sound('UI_BUTTON_CLICK', 0.9); closeScreen(); return }
    if (kind === 'refresh') { sound('UI_BUTTON_CLICK', 1.3); sendAct({ act: 'refresh' }); return }
    if (kind === 'memo') { form.focus = true; sound('UI_BUTTON_CLICK', 1.4); return }
    form.focus = false
    if (kind === 'f_boss') { filter.boss = String(arg || 'all'); page = 0; sound('UI_BUTTON_CLICK', 1.2); return }
    if (kind === 'f_diff') { filter.diff = normDiff(arg) || 'all'; page = 0; sound('UI_BUTTON_CLICK', 1.2); return }
    if (kind === 'pg_prev') { if (page > 0) { page = page - 1; sound('UI_BUTTON_CLICK', 1.2) } return }
    if (kind === 'pg_next') { pages = pagesOf(filteredPosts().length); if (page < pages - 1) { page = page + 1; sound('UI_BUTTON_CLICK', 1.2) } return }
    if (kind === 'boss_prev') { stepFormBoss(-1); return }
    if (kind === 'boss_next') { stepFormBoss(1); return }
    if (kind === 'frm_diff') { d = normDiff(arg); if (d) { form.diff = d; sound('UI_BUTTON_CLICK', 1.2) } return }
    if (kind === 'frm_cap') {
      c = parseInt(String(arg), 10)
      if (isFinite(c) && c >= CAP_MIN && c <= CAP_MAX) { form.cap = c; sound('UI_BUTTON_CLICK', 1.2) }
      return
    }
    if (kind === 'submit') { submitForm(); return }
    if (kind === 'join') { if (arg) { sendAct({ act: 'join', id: String(arg) }); sound('UI_BUTTON_CLICK', 1.15) } return }
    if (kind === 'leave') { if (arg) { sendAct({ act: 'leave', id: String(arg) }); sound('UI_BUTTON_CLICK', 1.15) } return }
    if (kind === 'my_close') {
      if (data && data.mine) { sendAct({ act: 'close', id: String(data.mine.id) }); sound('UI_BUTTON_CLICK', 1.1) }
      return
    }
    if (kind === 'my_cancel') {
      if (data && data.mine) { sendAct({ act: 'cancel', id: String(data.mine.id) }); sound('UI_BUTTON_CLICK', 0.95) }
      return
    }
  }
  function closeScreen() {
    try { if (currentScreen && mc.screen === currentScreen) sendAct({ act: 'bye' }) } catch (e1) {}
    try { mc.setScreen(null) } catch (e0) {}
    currentScreen = null
    form.focus = false
  }
  function open(bossKey, diff) {
    var b = String(bossKey || '')
    var d = normDiff(diff)
    if (b) form.boss = b
    if (d) form.diff = d
    page = 0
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
    var sub = '난이도별 구인 · 원클릭 참가 · 10분 자동 마감 — 보스 12종 × 쉬움 / 보통 / 어려움'
    var subW = BTN_REFRESH.x - 24 - (WX + 80)
    drawTxt(g, font, '◆', WX + 34, WY + 22, 30, C_GOLD, false)
    drawTxt(g, font, '보스 파티 모집 게시판', WX + 78, WY + 20, 34, C_TITLE, false)
    drawTxt(g, font, fitText(font, sub, subW, 17), WX + 80, WY + 64, 17, C_DIM, false)
    drawChip(g, font, BTN_REFRESH, mx, my, '새로고침  R')
    clickPool.push({ kind: 'refresh', arg: '', x: BTN_REFRESH.x, y: BTN_REFRESH.y, w: BTN_REFRESH.w, h: BTN_REFRESH.h })
    drawChip(g, font, BTN_CLOSE, mx, my, '닫기  ESC')
    clickPool.push({ kind: 'close', arg: '', x: BTN_CLOSE.x, y: BTN_CLOSE.y, w: BTN_CLOSE.w, h: BTN_CLOSE.h })
    fillRect(g, WX + PAD, WY + HDR_H - 12, WW - PAD * 2, 1, C_DIVIDER)
  }

  function tabChip(g, font, x, y, w, h, label, active, hov, size) {
    if (active) {
      fillRect(g, x, y, w, h, C_GOLD_TINT)
      strokeRect(g, x, y, w, h, C_GOLD)
      fillRect(g, x + 2, y + h - 4, w - 4, 3, C_GOLD)
    } else if (hov) {
      fillRect(g, x, y, w, h, C_CHIP_HOVER)
      strokeRect(g, x, y, w, h, C_GOLD_LINE)
    } else {
      fillRect(g, x, y, w, h, C_CHIP)
      strokeRect(g, x, y, w, h, C_CHIP_BORDER)
    }
    drawTxtC(g, font, label, x + w / 2, y + Math.round((h - size) / 2), size, active ? C_GOLD_SELF : (hov ? C_TITLE : C_DIM), false)
  }

  function bossChips(font) {
    var out = []
    var list = [{ key: 'all', name: '전체' }]
    var bs = bossList()
    var i = 0
    var x = CHIP_X0
    var y = BOSS_ROW_Y
    var w = 0
    for (i = 0; i < bs.length; i++) list.push({ key: bs[i].key, name: bs[i].name })
    for (i = 0; i < list.length; i++) {
      w = Math.ceil(textWpx(font, list[i].name, 14)) + BOSS_CHIP_PAD
      if (x + w > CHIP_X1 && x > CHIP_X0) { x = CHIP_X0; y = y + BOSS_CHIP_H + BOSS_CHIP_GAP }
      out.push({ key: list[i].key, name: list[i].name, x: x, y: y, w: w, h: BOSS_CHIP_H })
      x = x + w + BOSS_CHIP_GAP
    }
    return out
  }

  function drawFilters(g, font, mx, my) {
    var diffs = [{ id: 'all', name: '전체' }]
    var ds = diffList()
    var i = 0
    var dx = 0
    var chips = null
    var c = null
    var hov = false
    var totalTxt = ''
    panel(g, FILTER_X, FILTER_Y, FILTER_W, FILTER_H)
    drawTxt(g, font, '난이도', DIFF_LABEL_X, DIFF_ROW_Y + 5, 17, C_GOLD, false)
    for (i = 0; i < ds.length; i++) diffs.push({ id: ds[i].id, name: ds[i].name })
    for (i = 0; i < diffs.length; i++) {
      dx = CHIP_X0 + i * (DIFF_CHIP_W + DIFF_CHIP_GAP)
      hov = hit(mx, my, dx, DIFF_ROW_Y, DIFF_CHIP_W, DIFF_CHIP_H)
      tabChip(g, font, dx, DIFF_ROW_Y, DIFF_CHIP_W, DIFF_CHIP_H, diffs[i].name, filter.diff === diffs[i].id, hov, 16)
      clickPool.push({ kind: 'f_diff', arg: diffs[i].id, x: dx, y: DIFF_ROW_Y, w: DIFF_CHIP_W, h: DIFF_CHIP_H })
    }
    if (!data) totalTxt = loadErr ? '불러오기 실패' : '불러오는 중…'
    else totalTxt = '모집 중 ' + Math.max(0, Math.floor(Number(data.total) || 0)) + '개'
    drawTxtR(g, font, totalTxt, CHIP_X1, DIFF_ROW_Y + 7, 16, C_DIM, false)
    drawTxt(g, font, '보스', DIFF_LABEL_X, BOSS_ROW_Y + 5, 17, C_GOLD, false)
    chips = bossChips(font)
    for (i = 0; i < chips.length; i++) {
      c = chips[i]
      if (c.y + c.h > FILTER_Y + FILTER_H - 6) continue
      hov = hit(mx, my, c.x, c.y, c.w, c.h)
      tabChip(g, font, c.x, c.y, c.w, c.h, c.name, filter.boss === c.key, hov, 14)
      clickPool.push({ kind: 'f_boss', arg: c.key, x: c.x, y: c.y, w: c.w, h: c.h })
    }
  }

  function diffColors(diff) {
    if (diff === 'easy') return { bg: C_EASY_BG, edge: C_EASY_EDGE, tx: C_EASY_TX }
    if (diff === 'hard') return { bg: C_HARD_BG, edge: C_HARD_EDGE, tx: C_HARD_TX }
    return { bg: C_NORM_BG, edge: C_NORM_EDGE, tx: C_NORM_TX }
  }
  function drawDiffBadge(g, font, x, y, diff, diffName) {
    var st = diffColors(diff)
    fillRect(g, x, y, 58, 24, st.bg)
    strokeRect(g, x, y, 58, 24, st.edge)
    drawTxtC(g, font, diffName || DIFF_NAMES[diff] || '보통', x + 29, y + 5, 14, st.tx, false)
  }

  function drawButton(g, font, bx, by, bw, bh, label, style, hov, size) {
    var body = C_CHIP
    var edge = C_CHIP_BORDER
    var tx = C_TEXT
    if (style === 'gold') {
      body = hov ? (0xFFFFE7A3 | 0) : C_GOLD
      edge = (0xFFFFF0C2 | 0)
      tx = 0xFF171207 | 0
    } else if (style === 'rose') {
      body = hov ? (0x33FF8A80 | 0) : (0x22FF7B7B | 0)
      edge = hov ? (0xCCFF8A80 | 0) : (0x99FF8A80 | 0)
      tx = C_ERR_TEXT
    } else if (style === 'disabled') {
      body = (0x12FFFFFF | 0)
      edge = C_CHIP_BORDER
      tx = C_FAINT
    } else {
      body = hov ? C_CHIP_HOVER : C_CHIP
      edge = hov ? C_GOLD_LINE : C_CHIP_BORDER
      tx = hov ? C_GOLD_SELF : C_TEXT
    }
    fillRect(g, bx, by, bw, bh, body)
    strokeRect(g, bx, by, bw, bh, edge)
    if (style !== 'gold' && hov) fillRect(g, bx, by + bh - 3, bw, 3, C_GOLD_LINE)
    drawTxtC(g, font, label, bx + bw / 2, by + Math.round((bh - size) / 2), size, tx, false)
  }

  function drawList(g, font, mx, my, now) {
    var x = LIST_X
    var y = BODY_Y
    var w = LIST_W
    var h = BODY_H
    var list = filteredPosts()
    var pages = pagesOf(list.length)
    var i = 0
    var p = null
    var rx = 0
    var ry = 0
    var rw = 0
    var hovRow = false
    var btn = null
    var hovBtn = false
    var nextBtn = null
    var prevBtn = null
    var pgTxt = ''
    var pgW = 0
    var ttl = ''
    var sub = ''
    panel(g, x, y, w, h)
    drawTxt(g, font, '◆ 모집 중인 파티', x + 22, y + 14, 19, C_GOLD, false)
    if (pages > 1) {
      nextBtn = { x: x + w - 22 - 28, y: y + 10, w: 28, h: 26 }
      pgTxt = (page + 1) + ' / ' + pages
      pgW = textWpx(font, pgTxt, 15)
      prevBtn = { x: nextBtn.x - 10 - pgW - 10 - 28, y: y + 10, w: 28, h: 26 }
      drawButton(g, font, prevBtn.x, prevBtn.y, prevBtn.w, prevBtn.h, '<', 'dark', hit(mx, my, prevBtn.x, prevBtn.y, prevBtn.w, prevBtn.h), 18)
      drawTxtR(g, font, pgTxt, nextBtn.x - 10, y + 17, 15, C_DIM, false)
      drawButton(g, font, nextBtn.x, nextBtn.y, nextBtn.w, nextBtn.h, '>', 'dark', hit(mx, my, nextBtn.x, nextBtn.y, nextBtn.w, nextBtn.h), 18)
      clickPool.push({ kind: 'pg_prev', arg: '', x: prevBtn.x, y: prevBtn.y, w: prevBtn.w, h: prevBtn.h })
      clickPool.push({ kind: 'pg_next', arg: '', x: nextBtn.x, y: nextBtn.y, w: nextBtn.w, h: nextBtn.h })
    } else {
      drawTxtR(g, font, list.length + '개 · 최신순', x + w - 22, y + 17, 15, C_FAINT, false)
    }
    fillRect(g, x + 22, y + 42, w - 44, 1, C_DIVIDER)
    if (!data) {
      ttl = loadErr ? '모집 목록을 불러올 수 없습니다' : '모집 목록을 불러오는 중…'
      sub = loadErr ? '새로고침(R)을 눌러 다시 요청하세요' : '잠시만 기다려 주세요'
      drawTxtC(g, font, ttl, x + w / 2, y + 190, 25, C_EMPTY, false)
      drawTxtC(g, font, sub, x + w / 2, y + 232, 16, C_FAINT, false)
      return
    }
    if (list.length === 0) {
      if ((Number(data.total) || 0) === 0) {
        ttl = '현재 모집 중인 파티가 없습니다'
        sub = '오른쪽 [내 모집 글 등록]으로 첫 모집 글을 올려 보세요'
      } else {
        ttl = '조건에 맞는 모집 글이 없습니다'
        sub = '보스 · 난이도 필터를 [전체]로 바꿔 보세요'
      }
      drawTxtC(g, font, ttl, x + w / 2, y + 190, 25, C_EMPTY, false)
      drawTxtC(g, font, sub, x + w / 2, y + 232, 16, C_FAINT, false)
      return
    }
    for (i = 0; i < PAGE_SIZE; i++) {
      p = list[page * PAGE_SIZE + i]
      if (!p) break
      rx = x + 12
      rw = w - 24
      ry = y + LIST_HEAD_H + i * (ROW_H + ROW_GAP)
      hovRow = hit(mx, my, rx, ry, rw, ROW_H)
      btn = { x: rx + 732, y: ry + 21, w: 88, h: 32 }
      hovBtn = hit(mx, my, btn.x, btn.y, btn.w, btn.h)
      fillRect(g, rx, ry, rw, ROW_H, hovRow ? C_ROW_HOVER : C_ROW_ALT)
      strokeRect(g, rx, ry, rw, ROW_H, hovRow ? C_GOLD_LINE : C_PANEL_BORDER)
      drawDiffBadge(g, font, rx + 14, ry + 11, p.diff, p.diffName)
      drawTxt(g, font, fitText(font, p.bossName, 300, 22), rx + 84, ry + 10, 22, C_TITLE, false)
      drawTxt(g, font, fitText(font, '방장 ' + p.ownerName, 150, 16), rx + 392, ry + 15, 16, C_SUB, false)
      drawTxt(g, font, (Number(p.n) || 1) + '/' + (Number(p.cap) || 2) + '명', rx + 552, ry + 13, 17, (Number(p.n) >= Number(p.cap)) ? C_GOLD : C_TEXT, false)
      drawTxtR(g, font, '남은 ' + fmtTime(remLeft(p, now)), rx + 720, ry + 14, 15, C_GOLD_SOFT, false)
      if (p.memo) drawTxt(g, font, fitText(font, p.memo, 636, 15), rx + 84, ry + 43, 15, C_SUB, false)
      else drawTxt(g, font, '메모 없음', rx + 84, ry + 43, 15, C_FAINT, false)
      if (p.mine) {
        drawButton(g, font, btn.x, btn.y, btn.w, btn.h, '내 모집', 'disabled', false, 16)
      } else if (p.joined) {
        drawButton(g, font, btn.x, btn.y, btn.w, btn.h, '참가 취소', 'rose', hovBtn, 14)
        clickPool.push({ kind: 'leave', arg: p.id, x: btn.x, y: btn.y, w: btn.w, h: btn.h })
      } else {
        drawButton(g, font, btn.x, btn.y, btn.w, btn.h, '참가', 'gold', hovBtn, 17)
        clickPool.push({ kind: 'join', arg: p.id, x: btn.x, y: btn.y, w: btn.w, h: btn.h })
      }
    }
  }

  function drawForm(g, font, mx, my, now) {
    var by = BODY_Y
    var i = 0
    var ds = diffList()
    var dx = 0
    var cx = 0
    var hov = false
    var prevB = { x: MY_IN_X, y: by + 76, w: 36, h: 40 }
    var nextB = { x: MY_X + MY_W - 22 - 36, y: by + 76, w: 36, h: 40 }
    var b = bossByKey(form.boss)
    var nm = b ? b.name : '불러오는 중…'
    var memoW = 0
    var placeholder = '한 줄 메모 입력 (최대 30자)'
    var hint = '등록 후 10분 자동 마감 · 방장 종료 시 자동 마감'
    drawTxt(g, font, '◆ 내 모집 글 등록', MY_IN_X, by + 15, 19, C_GOLD, false)
    drawTxtR(g, font, '1인 1개 · 10분 자동 마감', MY_X + MY_W - 22, by + 18, 12, C_FAINT, false)
    fillRect(g, MY_IN_X, by + 44, MY_IN_W, 1, C_DIVIDER)
    // 보스 선택
    drawTxt(g, font, '보스', MY_IN_X, by + 56, 15, C_DIM, false)
    drawButton(g, font, prevB.x, prevB.y, prevB.w, prevB.h, '<', 'dark', hit(mx, my, prevB.x, prevB.y, prevB.w, prevB.h), 18)
    clickPool.push({ kind: 'boss_prev', arg: '', x: prevB.x, y: prevB.y, w: prevB.w, h: prevB.h })
    drawTxtC(g, font, fitText(font, nm, 310, 20), MY_X + MY_W / 2, by + 86, 20, C_TITLE, false)
    drawButton(g, font, nextB.x, nextB.y, nextB.w, nextB.h, '>', 'dark', hit(mx, my, nextB.x, nextB.y, nextB.w, nextB.h), 18)
    clickPool.push({ kind: 'boss_next', arg: '', x: nextB.x, y: nextB.y, w: nextB.w, h: nextB.h })
    // 난이도
    drawTxt(g, font, '난이도', MY_IN_X, by + 134, 15, C_DIM, false)
    for (i = 0; i < DIFF_ORDER.length; i++) {
      dx = MY_IN_X + i * (126 + 10)
      hov = hit(mx, my, dx, by + 154, 126, 36)
      tabChip(g, font, dx, by + 154, 126, 36, DIFF_NAMES[DIFF_ORDER[i]], form.diff === DIFF_ORDER[i], hov, 17)
      clickPool.push({ kind: 'frm_diff', arg: DIFF_ORDER[i], x: dx, y: by + 154, w: 126, h: 36 })
    }
    // 목표 인원
    drawTxt(g, font, '목표 인원', MY_IN_X, by + 202, 15, C_DIM, false)
    drawTxtR(g, font, '2 ~ 6명', MY_X + MY_W - 22, by + 204, 13, C_FAINT, false)
    for (i = 0; i < (CAP_MAX - CAP_MIN + 1); i++) {
      cx = MY_IN_X + i * (72 + 9)
      hov = hit(mx, my, cx, by + 222, 72, 36)
      tabChip(g, font, cx, by + 222, 72, 36, String(CAP_MIN + i) + '명', form.cap === (CAP_MIN + i), hov, 17)
      clickPool.push({ kind: 'frm_cap', arg: String(CAP_MIN + i), x: cx, y: by + 222, w: 72, h: 36 })
    }
    // 한 줄 메모
    drawTxt(g, font, '한 줄 메모', MY_IN_X, by + 270, 15, C_DIM, false)
    drawTxtR(g, font, String(form.memo.length) + '/' + MEMO_MAX, MY_X + MY_W - 22, by + 272, 13, C_FAINT, false)
    fillRect(g, MEMO_BOX.x, MEMO_BOX.y, MEMO_BOX.w, MEMO_BOX.h, form.focus ? (0x1FFFD166 | 0) : (0x14FFFFFF | 0))
    strokeRect(g, MEMO_BOX.x, MEMO_BOX.y, MEMO_BOX.w, MEMO_BOX.h, form.focus ? C_GOLD : C_CHIP_BORDER)
    if (!form.focus) fillRect(g, MEMO_BOX.x + 1, MEMO_BOX.y + 1, MEMO_BOX.w - 2, 1, C_PANEL_TOP)
    if (form.memo) {
      drawTxt(g, font, fitText(font, form.memo, MEMO_BOX.w - 24, 17), MEMO_BOX.x + 12, MEMO_BOX.y + 12, 17, C_TEXT, false)
      if (form.focus) {
        memoW = textWpx(font, form.memo, 17)
        if (memoW <= MEMO_BOX.w - 24) drawTxt(g, font, '|', MEMO_BOX.x + 12 + memoW, MEMO_BOX.y + 12, 17, C_GOLD, false)
      }
    } else if (form.focus) {
      drawTxt(g, font, '|', MEMO_BOX.x + 12, MEMO_BOX.y + 12, 17, C_GOLD, false)
    } else {
      drawTxt(g, font, fitText(font, placeholder, MEMO_BOX.w - 24, 17), MEMO_BOX.x + 12, MEMO_BOX.y + 12, 17, C_FAINT, false)
    }
    clickPool.push({ kind: 'memo', arg: '', x: MEMO_BOX.x, y: MEMO_BOX.y, w: MEMO_BOX.w, h: MEMO_BOX.h })
    drawTxt(g, font, fitText(font, hint, MY_IN_W, 13), MY_IN_X, by + 340, 13, C_FAINT, false)
    drawButton(g, font, SUBMIT_BTN.x, SUBMIT_BTN.y, SUBMIT_BTN.w, SUBMIT_BTN.h, '모집 등록', 'gold', hit(mx, my, SUBMIT_BTN.x, SUBMIT_BTN.y, SUBMIT_BTN.w, SUBMIT_BTN.h), 20)
    clickPool.push({ kind: 'submit', arg: '', x: SUBMIT_BTN.x, y: SUBMIT_BTN.y, w: SUBMIT_BTN.w, h: SUBMIT_BTN.h })
  }

  function drawMine(g, font, mx, my, now) {
    var by = BODY_Y
    var m = minePost()
    var i = 0
    var ry = 0
    var stateTxt = '모집 중'
    var stateCol = C_GOLD
    var full = false
    var b1 = { x: MY_IN_X, y: by + 382, w: 190, h: 44 }
    var b2 = { x: MY_X + 230, y: by + 382, w: 190, h: 44 }
    var bAll = { x: MY_IN_X, y: by + 382, w: MY_IN_W, h: 44 }
    var entries = []
    var e = null
    var count = 0
    var nm = ''
    var note = ''
    if (m.closed) {
      if (m.reason === 'full') { stateTxt = '모집 완료'; stateCol = C_OK; full = true }
      else { stateTxt = '마감됨'; stateCol = C_DIM }
    }
    drawTxt(g, font, '◆ 내 모집 글', MY_IN_X, by + 15, 19, C_GOLD, false)
    drawTxtR(g, font, stateTxt, MY_X + MY_W - 22, by + 17, 15, stateCol, false)
    drawTxt(g, font, fitText(font, m.bossName, MY_IN_W, 24), MY_IN_X, by + 52, 24, C_TITLE, false)
    drawDiffBadge(g, font, MY_IN_X, by + 90, m.diff, m.diffName)
    drawTxt(g, font, '목표 ' + (Number(m.cap) || 2) + '명', MY_IN_X + 70, by + 94, 16, C_DIM, false)
    drawTxtR(g, font, '현재 ' + (Number(m.n) || 1) + '/' + (Number(m.cap) || 2) + '명', MY_X + MY_W - 22, by + 93, 17, full ? C_OK : C_GOLD_SOFT, false)
    if (m.memo) drawTxt(g, font, fitText(font, m.memo, MY_IN_W, 16), MY_IN_X, by + 128, 16, C_SUB, false)
    else drawTxt(g, font, '메모 없음', MY_IN_X, by + 128, 16, C_FAINT, false)
    fillRect(g, MY_IN_X, by + 158, MY_IN_W, 1, C_DIVIDER)
    drawTxt(g, font, '참가자 명단', MY_IN_X, by + 170, 15, C_GOLD, false)
    drawTxtR(g, font, ((Number(m.n) || 1) + '명'), MY_X + MY_W - 22, by + 172, 13, C_FAINT, false)
    entries.push({ name: m.ownerName, role: '방장', ago: Number(m.age) || 0 })
    if (m.members && m.members.length) {
      for (i = 0; i < m.members.length; i++) entries.push({ name: m.members[i].n, role: '참가', ago: Number(m.members[i].ago) || 0 })
    }
    for (i = 0; i < entries.length && i < CAP_MAX; i++) {
      e = entries[i]
      ry = by + 196 + i * 27
      drawTxt(g, font, e.role, MY_IN_X, ry + 6, 13, i === 0 ? C_GOLD : C_DIM, false)
      drawTxt(g, font, fitText(font, e.name, 220, 17), MY_IN_X + 50, ry + 4, 17, i === 0 ? C_GOLD_SELF : C_TEXT, false)
      drawTxtR(g, font, fmtAgo(agoNow(e.ago, now)), MY_X + MY_W - 22, ry + 7, 13, C_FAINT, false)
      count++
    }
    if (m.closed) {
      note = full ? '모집 완료 — 파티원과 함께 보스 던전에 입장하세요' : '방장이 모집을 마감했습니다 — 더 이상 참가할 수 없습니다'
      drawTxt(g, font, fitText(font, note, MY_IN_W, 13), MY_IN_X, by + 364, 13, full ? C_GOLD_SOFT : C_DIM, false)
    }
    if (!m.closed) {
      drawButton(g, font, b1.x, b1.y, b1.w, b1.h, '마감', 'dark', hit(mx, my, b1.x, b1.y, b1.w, b1.h), 17)
      clickPool.push({ kind: 'my_close', arg: '', x: b1.x, y: b1.y, w: b1.w, h: b1.h })
      drawButton(g, font, b2.x, b2.y, b2.w, b2.h, '취소', 'rose', hit(mx, my, b2.x, b2.y, b2.w, b2.h), 17)
      clickPool.push({ kind: 'my_cancel', arg: '', x: b2.x, y: b2.y, w: b2.w, h: b2.h })
    } else {
      drawButton(g, font, bAll.x, bAll.y, bAll.w, bAll.h, '모집 취소', 'rose', hit(mx, my, bAll.x, bAll.y, bAll.w, bAll.h), 17)
      clickPool.push({ kind: 'my_cancel', arg: '', x: bAll.x, y: bAll.y, w: bAll.w, h: bAll.h })
    }
  }

  function drawMyPanel(g, font, mx, my, now) {
    panel(g, MY_X, BODY_Y, MY_W, BODY_H)
    if (minePost()) drawMine(g, font, mx, my, now)
    else drawForm(g, font, mx, my, now)
  }

  function drawFooter(g, font) {
    fillRect(g, WX + PAD, FOOTER_LINE_Y, WW - PAD * 2, 1, C_DIVIDER)
    drawTxtC(g, font, '[ESC] 닫기 · [R] 새로고침 · 보스/난이도 칩으로 필터 · [참가] 원클릭 · 메모칸 클릭 후 입력 · [Enter] 등록', WX + WW / 2, FOOTER_TXT_Y, 16, C_FAINT, false)
  }

  function drawToastBoard(g, font, now) {
    var t = toast
    var rem = 0
    var alpha = 1
    var wTitle = 0
    var wLine = 0
    var w = 0
    var h = 0
    var x = 0
    var y = 12
    var edge = 0
    var bar = 0
    var txCol = 0
    if (!t) return
    rem = t.until - now
    if (rem <= 0) { toast = null; return }
    if (rem < TOAST_FADE_MS) {
      alpha = rem / TOAST_FADE_MS
      if (alpha < 0) alpha = 0
      if (alpha > 1) alpha = 1
    }
    wTitle = textWpx(font, t.title, 19)
    wLine = t.line ? textWpx(font, t.line, 15) : 0
    w = Math.max(wTitle, wLine) + 36
    if (w > LW - 40) w = LW - 40
    h = t.line ? 58 : 40
    x = Math.round((LW - w) / 2)
    edge = t.kind === 'err' ? C_ERR : C_GOLD
    bar = t.kind === 'err' ? C_ERR : C_GOLD
    txCol = t.kind === 'err' ? C_ERR_TEXT : C_GOLD
    fillRect(g, x, y, w, h, alphaCol(0xF20B0E15, alpha))
    strokeRect(g, x, y, w, h, alphaCol(edge, alpha))
    fillRect(g, x + 1, y + 1, w - 2, 1, alphaCol(0x1FFFFFFF, alpha))
    fillRect(g, x, y, 3, h, alphaCol(bar, alpha))
    drawTxt(g, font, fitText(font, t.title, w - 34, 19), x + 16, y + 8, 19, alphaCol(txCol, alpha), false)
    if (t.line) drawTxt(g, font, fitText(font, t.line, w - 34, 15), x + 16, y + 33, 15, alphaCol(C_TEXT, alpha), false)
  }

  function renderAll(g, font, mx, my, now) {
    clickPool = []
    drawWindowFrame(g, font)
    drawHeader(g, font, mx, my)
    drawFilters(g, font, mx, my)
    drawList(g, font, mx, my, now)
    drawMyPanel(g, font, mx, my, now)
    drawFooter(g, font)
    drawToastBoard(g, font, now)
  }

  // ── HUD 알림 배지 (다른 화면이 없을 때 · RenderGuiEvent$Post LOWEST) ───────────
  function evGui(e) {
    try { if (e && e.getGuiGraphics) return e.getGuiGraphics() } catch (x) {}
    try { if (e && e.guiGraphics) return e.guiGraphics } catch (x2) {}
    return null
  }
  function screenSize() {
    var sw = 0
    var sh = 0
    var win = null
    try {
      win = mc.getWindow()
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
  function drawToastHud(g, font, sw, sh, t, now) {
    var wTitle = tw(font, t.title)
    var wLine = t.line ? tw(font, t.line) : 0
    var w = Math.max(wTitle, wLine) + 24
    var h = t.line ? 34 : 22
    var x = 0
    var y = 10
    var rem = t.until - now
    var alpha = 1
    var edge = 0
    var txCol = 0
    if (w < 220) w = 220
    if (w > sw - 12) w = Math.max(120, sw - 12)
    x = Math.round((sw - w) / 2)
    if (rem < TOAST_FADE_MS) {
      alpha = rem / TOAST_FADE_MS
      if (alpha < 0) alpha = 0
      if (alpha > 1) alpha = 1
    }
    edge = t.kind === 'err' ? C_ERR : C_GOLD
    txCol = t.kind === 'err' ? C_ERR_TEXT : C_GOLD
    fillRect(g, x, y, w, h, alphaCol(0xE60B0E15, alpha))
    strokeRect(g, x, y, w, h, alphaCol(edge, alpha))
    fillRect(g, x + 1, y + 1, w - 2, 1, alphaCol(0x1FFFFFFF, alpha))
    fillRect(g, x, y, 2, h, alphaCol(edge, alpha))
    drawRaw(g, font, t.title, x + 10, y + 5, alphaCol(txCol, alpha), false)
    if (t.line) drawRaw(g, font, t.line, x + 10, y + 17, alphaCol(C_TEXT, alpha), false)
  }
  function onHud(event) {
    var now = 0
    var g = null
    var font = null
    var size = null
    var prev = null
    var began = false
    if (!mc) return
    try { if (!mc.player) return } catch (eP) { return }
    try { if (mc.options && mc.options.hideGui) return } catch (eH) {}
    try { if (mc.screen != null) return } catch (eS) { return }
    if (!toast) return
    now = Date.now()
    if (now >= toast.until) { toast = null; return }
    g = evGui(event)
    if (!g) return
    font = mcFont()
    if (!font) return
    size = screenSize()
    try {
      prev = blendBegin()
      began = true
      drawToastHud(g, font, size.w, size.h, toast, now)
    } catch (eD) { logOnce('toast', eD) }
    if (began) blendEnd(prev)
  }

  // ── Screen 클래스 ──────────────────────────────────────────────────────────
  function makeScreen() {
    return new JavaAdapter(McScreen, {
      init() { this.super$init() },
      renderBackground(g, mx, my, pt) { this.super$renderBackground(g, mx, my, pt) },
      render(g, mx, my, pt) {
        var L = null
        var k = 1
        var vmx = 0
        var vmy = 0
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
        var L = null
        var vx = 0
        var vy = 0
        var i = 0
        var a = null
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
          if (form.focus) form.focus = false
          if (!hit(vx, vy, WX, WY, WW, WH)) { closeScreen(); return true }
          return true
        } catch (e) {
          try { console.error(TAG + '클릭 오류: ' + e) } catch (e2) {}
          return true
        }
      },
      keyPressed(keyCode, scanCode, modifiers) {
        var code = Number(keyCode)
        try {
          if (code === 256) {
            if (form.focus) { form.focus = false; return true }
            closeScreen()
            return true
          }
          if (form.focus && !minePost()) {
            if (code === 259) {
              if (form.memo.length > 0) {
                form.memo = form.memo.substring(0, form.memo.length - 1)
                sound('UI_BUTTON_CLICK', 1.4)
              }
              return true
            }
            if (code === 257) { submitForm(); return true }
            return false
          }
          if (code === 82) { sendAct({ act: 'refresh' }); sound('UI_BUTTON_CLICK', 1.3); return true }
          return this.super$keyPressed(keyCode, scanCode, modifiers)
        } catch (e) { return true }
      },
      charTyped(ch, modifiers) {
        var code = 0
        var sup = null
        try {
          if (!minePost() && form.focus) {
            code = charCodeOf(ch)
            if (code === 167) return true
            if (code >= 32 && code !== 127) {
              if (form.memo.length < MEMO_MAX) form.memo = form.memo + String.fromCharCode(code)
              return true
            }
            return false
          }
          try { sup = this.super$charTyped } catch (eS) { sup = null }
          if (typeof sup === 'function') return sup.call(this, ch, modifiers)
          return false
        } catch (e) { return true }
      },
      isPauseScreen() { return false }
    }, Text.of('보스 파티 모집 게시판'))
  }

  // ── HUD 알림 등록 (보스 처치 기록판과 같은 RenderGuiEvent$Post · LOWEST) ──────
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

  // ── 다른 화면이 닫혀 다른 화면으로 바뀌면 시청 해제(bye) ──────────────────────
  try {
    if (typeof ClientEvents !== 'undefined' && ClientEvents && typeof ClientEvents.tick === 'function') {
      ClientEvents.tick(function (event) {
        if (!currentScreen) return
        if (mc.screen !== currentScreen) {
          try { sendAct({ act: 'bye' }) } catch (e0) {}
          currentScreen = null
          form.focus = false
        }
      })
    }
  } catch (eTick) {}

  // ── 다른 화면(보스 던전)에서 열 수 있게 API 노출 — global.RpgBossSpore.partyBoard ─
  if (S) {
    S.partyBoard = {
      VERSION: 1,
      CH_RESP: CH_RESP,
      CH_REQ: CH_REQ,
      DIFF_ORDER: DIFF_ORDER,
      DIFF_NAMES: DIFF_NAMES,
      MEMO_MAX: MEMO_MAX,
      CAP_MIN: CAP_MIN,
      CAP_MAX: CAP_MAX,
      open: open,
      close: closeScreen,
      isOpen: function () { return !!(currentScreen && mc.screen === currentScreen) },
      screen: function () { return currentScreen },
      requestState: requestState,
      handleClick: handleClick,
      stepFormBoss: stepFormBoss,
      submitForm: submitForm,
      applyStatePacket: applyStatePacket,
      applyStateObj: applyStateObj,
      onNotice: onNotice,
      toast: function () { return toast },
      clearToast: clearToast,
      state: function () { return data },
      filters: function () { return { boss: filter.boss, diff: filter.diff } },
      setFilter: function (b, d) { if (b) filter.boss = String(b); if (d !== undefined) filter.diff = String(d); page = 0; clampPage() },
      page: function () { return page },
      setPage: function (p) { page = Math.floor(Number(p) || 0); clampPage(); return page },
      pages: function () { return pagesOf(filteredPosts().length) },
      filtered: function () { return filteredPosts() },
      form: form,
      setForm: function (o) {
        if (!o) return
        if (o.boss !== undefined) form.boss = String(o.boss)
        if (o.diff !== undefined) form.diff = normDiff(o.diff) || form.diff
        if (o.cap !== undefined) { var c = parseInt(String(o.cap), 10); if (isFinite(c) && c >= CAP_MIN && c <= CAP_MAX) form.cap = c }
        if (o.memo !== undefined) form.memo = String(o.memo).substring(0, MEMO_MAX)
        if (o.focus !== undefined) form.focus = !!o.focus
      },
      clicks: function () { return clickPool.slice() },
      layout: layout,
      renderAll: renderAll,
      drawToastBoard: drawToastBoard,
      drawToastHud: drawToastHud,
      remLeft: remLeft,
      fmt: { time: fmtTime, ago: fmtAgo },
      boxes: {
        win: { x: WX, y: WY, w: WW, h: WH },
        closeBtn: BTN_CLOSE, refreshBtn: BTN_REFRESH,
        filter: { x: FILTER_X, y: FILTER_Y, w: FILTER_W, h: FILTER_H },
        list: { x: LIST_X, y: BODY_Y, w: LIST_W, h: BODY_H },
        my: { x: MY_X, y: BODY_Y, w: MY_W, h: BODY_H },
        memoBox: MEMO_BOX, submitBtn: SUBMIT_BTN,
        row: { h: ROW_H, gap: ROW_GAP, head: LIST_HEAD_H, pageSize: PAGE_SIZE }
      },
      design: { LW: LW, LH: LH }
    }
  } else {
    console.error(TAG + ' global.RpgBossSpore 없음 — 파티 모집 게시판 API 를 노출하지 못했습니다(게임 재시작 필요).')
  }

  console.info(TAG + '클라 v1 준비 완료 — 보스 파티 모집 게시판(모노 다크 글래스 · 보스 12종×난이도 필터 · 원클릭 참가/취소/마감 · 내 모집 글 등록 · 알림 토스트 · 진입: 보스 던전 [파티 모집])')
})()
