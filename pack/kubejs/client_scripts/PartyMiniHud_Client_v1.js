// kubejs/client_scripts/PartyMiniHud_Client_v1.js
// 👥 파티원 미니 HP/MP 바 HUD — 클라이언트 (v1 · 2026-12-30)
//
// 형락님: 추가 10종 중 2번 — "파티원 미니 HP/MP 바"
//
// ── 무엇을 하나 ──────────────────────────────────────────────────
//   1) 파티에 가입돼 있고 다른 접속 파티원이 1명 이상일 때, 화면 왼쪽 중간에
//      파티원 카드(모노 다크 글래스)를 세로로 쌓아 띄운다.
//        각 카드 : [왼쪽 직업색 띠] [직업 배지] 닉네임 ......... [상태]
//                  HP 바(초록 > 30% · 빨강 ≤ 30%)  ·  MP 바(파랑 · RRPG 에서 직업 있을 때만)
//      상태 표시 : 사망(빨강) · 숨김(관전·투명) · 다른 차원(강철회색) · 먼 거리 120m(앰버, 48m 초과)
//   2) 서버(PartyMiniHud_Server_v1.js)가 0.5초마다 'party:hud' 로 보내 주는 스냅샷을 받아
//      그대로 그린다. 거리만 내 좌표 기준으로 그리기 직전에 계산한다.
//      솔로(파티 없음 · 다른 접속 파티원 없음) → 서버가 has=0 을 보내면 숨긴다.
//      스냅샷이 6초 넘게 오지 않아도 숨긴다(안전).
//   3) 화면 열림(mc.screen != null) · F1(hideGui) · 타이틀(mc.player 없음) 중 자동 숨김.
//      단 HUD 편집 중에는 화면이 열려 있어도 데모 카드 3장(파티 최대 4명 → 나 3명)을 보여 준다.
//   4) HUD 편집(HudEdit_Client_v1.js) 위젯 'party_mini_hud' (라벨 '파티원 HP/MP 바') 로 등록.
//      기본 자리 : 왼쪽 중간(세로 가운데) · 좌상단 구역 배지(8~24px) · 좌하단 채팅 닫힘 오버레이(바닥 40px)와 안 겹침.
//      기본값(dx=0, dy=0, scale=1)이면 pose 변환 없음 — 드래그·배율·숨김은 HudEdit getOffset/beginPose 그대로.
//
// ── 디자인 ───────────────────────────────────────────────────────
//   · 카드 146×28(MP 바 없으면 23) · 카드 간격 4 · 반투명 다크 박스(0xB40B0E15) + 1px 옅은 테두리
//   · 왼쪽 2px 직업색 띠 · 직업 배지 = 직업색 25% 면 + 직업색 위아래 선 + 흰 글자
//   · HP 트랙(어두운 반투명) 위에 채움 + 1px 흰 광택선 · MP 트랙 위 파란 채움
//   · 사망 카드 = 붉은 테두리 + 이름 흐림 + HP 0 + '사망'
//   · 글자 12px 미만은 pose 축소(상태 0.85) · 닉네임은 폭에 맞게 '…' 로 자름
//
// ── 블렌드 가드 ──────────────────────────────────────────────────
//   RenderGuiEvent$Post 는 앞 GUI 레이어의 GL 상태를 물려받아 블렌드가 꺼져 있을 수 있다 →
//   그리기 전 enableBlend + defaultBlendFunc + 셰이더 색(1,1,1,1), 끝나면 이전 셰이더 색 복원 +
//   바닐라 GUI 표준(블렌드 켜짐)으로 되돌린다 (RRPG_ZoneBadge_Client_v1.js · RpgHud_Client_v1.js 와 같은 방식).
//
// ── Rhino 규칙 ──────────────────────────────────────────────────
//   var 만 · 화살표 함수/템플릿 금지 · 8자리 색은 |0 · drawString 시그니처 명시 ·
//   블록 안 var 금지 · global 새 키 대입 금지.
(function () {
  'use strict'

  var TAG = '[파티미니HUD] '
  var CH_HUD = 'party:hud'            // server_scripts/PartyMiniHud_Server_v1.js 와 같은 값
  var WIDGET_ID = 'party_mini_hud'
  var WIDGET_LABEL = '파티원 HP/MP 바'
  var STALE_MS = 6000                 // 스냅샷이 이보다 오래되면 숨김 (서버 심박 2초)
  var FAR_DIST = 48                   // 이 거리(m) 초과면 카드에 거리 표시

  // ── 배치 (GUI 논리 픽셀 1:1) ──────────────────────────────────
  var BASE_X = 8
  var CARD_W = 146
  var STRIPE_W = 2
  var PAD_L = 5                       // 직업색 띠 오른쪽 여백
  var PAD_R = 6
  var BADGE_Y = 3
  var BADGE_H = 10
  var BADGE_PAD = 4
  var TEXT_Y = 4                      // 글자 높이 8px 기준
  var GAP_BADGE = 4
  var GAP_STATUS = 4
  var HP_Y = 15
  var HP_H = 4
  var MP_Y = 21
  var MP_H = 3
  var PAD_BOTTOM = 4
  var CARD_H_MP = 28                  // MP_Y + MP_H + PAD_BOTTOM
  var CARD_H_NOMP = 23                // HP_Y + HP_H + PAD_BOTTOM
  var CARD_GAP = 4
  var EXTRA_H = 11
  var STATUS_SCALE = 0.85
  var TOP_MIN = 26                    // 좌상단 구역 배지(8~24px) 바로 아래

  var INNER_W = CARD_W - STRIPE_W - PAD_L - PAD_R   // 133
  var CONTENT_DX = STRIPE_W + PAD_L                 // 7

  // ── 색 — 모노 다크 글래스 + 의미색만 ──────────────────────────
  var COL_BG = (0xB40B0E15 | 0)
  var COL_BORDER = (0x38FFFFFF | 0)
  var COL_BORDER_DEAD = (0x66F87171 | 0)
  var COL_TEXT = (0xFFF2F5FA | 0)
  var COL_TEXT_DIM = (0xFF98A2B3 | 0)
  var COL_TRACK = (0x99000000 | 0)
  var COL_GLOSS = (0x33FFFFFF | 0)
  var COL_HP_OK = (0xFF3FD07A | 0)
  var COL_HP_LOW = (0xFFF05D5E | 0)
  var COL_MP = (0xFF4D9FFF | 0)
  var COL_DEAD = (0xFFF87171 | 0)
  var COL_HIDDEN = (0xFF8A94A6 | 0)
  var COL_OTHERDIM = (0xFF9FB3C8 | 0)
  var COL_FAR = (0xFFE8C46A | 0)
  var COL_EXTRA = (0xFF9AA4B5 | 0)
  var COL_ACCENT_FALLBACK = (0xFF8A94A6 | 0)

  // HUD 편집 중 실데이터가 없을 때 보여 주는 데모 카드 3장 (정상+먼 거리 · HP 낮음 · 사망)
  //   파티 최대 4명(나 포함) → 미니 HUD 에는 나를 뺀 3명이 최대치다.
  var DEMO_ROWS = [
    { name: '라온', job: '수호기사', jobHex: 'E7C96B', hp: 61, maxHp: 66, mp: 84, maxMp: 146, flags: 1,
      x: 0, z: 0, dim: '', demoStatus: '120m', demoStatusCol: COL_FAR },
    { name: '유하', job: '원소술사', jobHex: 'FFB454', hp: 8, maxHp: 25, mp: 132, maxMp: 156, flags: 1,
      x: 0, z: 0, dim: '', demoStatus: '', demoStatusCol: 0 },
    { name: '도윤', job: '저격수', jobHex: '24BAD0', hp: 0, maxHp: 38, mp: 0, maxMp: 120, flags: 1 | 4,
      x: 0, z: 0, dim: '', demoStatus: '사망', demoStatusCol: COL_DEAD }
  ]

  var mc = null
  try { mc = Java.loadClass('net.minecraft.client.Minecraft').getInstance() } catch (eMc) { mc = null }
  if (!mc) {
    try { console.error(TAG + 'Minecraft 인스턴스를 얻지 못했습니다.') } catch (e0) {}
    return
  }

  // HUD 편집 모드 공통 모듈(2026-12-30) — 없으면 100% 기존 동작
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
    try { return fn() } catch (e) { logOnce(label, e) }
    return undefined
  }

  // ── 문자열 정리 · 패킷 읽기 (Party_Shared_v2.js esc/unesc 와 같은 규칙) ──
  function cleanText(text) {
    var s = String(text === undefined || text === null ? '' : text)
    s = s.replace(/§[0-9a-fk-orx]/gi, '')
    s = s.replace(/§/g, '')
    s = s.replace(/[\u0000-\u001f\u007f]/g, ' ')
    return s
  }
  function unesc(text) {
    var s = String(text === undefined || text === null ? '' : text)
    s = s.replace(/%(25|7c|7e)/gi, function (m, code) {
      var c = String(code).toLowerCase()
      if (c === '25') return '%'
      if (c === '7c') return '|'
      return '~'
    })
    return cleanText(s)
  }
  function dStr(d, key, defVal) {
    if (!d) return defVal || ''
    try {
      if (typeof d.getString === 'function') {
        var v = String(d.getString(key) || '')
        if (v) return v
      }
    } catch (e) {}
    var raw = ''
    try { var t = d[key]; if (t !== undefined && t !== null) raw = String(t) } catch (e2) { raw = '' }
    if (raw.length >= 2 && raw.charAt(0) === '"' && raw.charAt(raw.length - 1) === '"') raw = raw.substring(1, raw.length - 1)
    if (!raw && defVal !== undefined) return defVal
    return raw
  }
  function dNum(d, key, defVal) {
    if (!d) return defVal
    try {
      if (typeof d.getDouble === 'function') {
        if (typeof d.contains !== 'function' || d.contains(key)) {
          var n = Number(d.getDouble(key))
          if (isFinite(n)) return n
        }
      }
    } catch (e) {}
    try {
      var v = Number(d[key])
      if (isFinite(v)) return v
    } catch (e2) {}
    return defVal
  }

  // ── 상태 ───────────────────────────────────────────────────────
  var snap = null   // { at: 받은 시각(ms), rows: [ ... ], extra: 남은 인원 }

  function applyData(d) {
    if (!d) return
    var has = dNum(d, 'has', 0) === 1
    var rowsText = has ? dStr(d, 'rows', '') : ''
    var extra = Math.floor(dNum(d, 'extra', 0))
    if (!(extra > 0)) extra = 0
    var out = []
    if (rowsText) {
      var lines = String(rowsText).split('\n')
      var i
      for (i = 0; i < lines.length; i++) {
        if (!lines[i]) continue
        var a = String(lines[i]).split('|')
        if (a.length < 13) continue
        out.push({
          uuid: unesc(a[0]), name: unesc(a[1]), job: unesc(a[2]), jobHex: String(a[3] || ''),
          lv: parseInt(a[4], 10) || 0,
          hp: parseInt(a[5], 10) || 0, maxHp: parseInt(a[6], 10) || 0,
          mp: parseInt(a[7], 10) || 0, maxMp: parseInt(a[8], 10) || 0,
          x: parseInt(a[9], 10) || 0, z: parseInt(a[10], 10) || 0,
          dim: unesc(a[11]),
          flags: parseInt(a[12], 10) || 0
        })
        if (out.length >= 4) break
      }
    }
    snap = { at: Date.now(), rows: out, extra: extra }
  }

  function freshRows() {
    if (!snap || !snap.rows || snap.rows.length === 0) return null
    if ((Date.now() - snap.at) > STALE_MS) return null
    return snap
  }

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
  function myPos() {
    var o = { x: 0, z: 0, ok: false }
    try {
      var pl = mc.player
      if (pl) {
        o.x = Number(pl.getX())
        o.z = Number(pl.getZ())
        o.ok = isFinite(o.x) && isFinite(o.z)
      }
    } catch (e) { o.ok = false }
    return o
  }

  // ── 그리기 기본 ────────────────────────────────────────────────
  function tw(font, s) {
    var str = String(s === undefined || s === null ? '' : s)
    if (!str) return 0
    try {
      if (font && typeof font.width === 'function') {
        var w = Number(font.width(str))
        if (isFinite(w) && w > 0) return w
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
  // maxW 에 안 들어가면 '…' 로 자른다 — 한 글자도 안 들어가면 빈 문자열
  function fit(font, s, maxW) {
    var str = String(s === undefined || s === null ? '' : s)
    if (!str) return ''
    if (!(maxW > 0)) return ''
    if (tw(font, str) <= maxW) return str
    var ell = tw(font, '…')
    if (ell > maxW) return ''
    var cut = str
    while (cut.length > 0 && tw(font, cut) + ell > maxW) cut = cut.substring(0, cut.length - 1)
    if (!cut) return ''
    return cut + '…'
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
  // 오른쪽 끝 정렬 + 글자 배율
  function drawScaledRight(g, font, text, rightX, y, col, scale) {
    var str = String(text === undefined || text === null ? '' : text)
    if (!str) return
    var w = tw(font, str)
    if (!(w > 0)) return
    var sc = Number(scale)
    if (!(sc > 0)) sc = 1
    var pose = null
    var pushed = false
    try {
      pose = g.pose()
      pose.pushPose()
      pushed = true
      pose.translate(rightX - w * sc, y, 0)
      pose.scale(sc, sc, 1)
      drawTxt(g, font, str, 0, 0, col)
    } catch (e1) {
      if (pushed) { try { pose.popPose() } catch (e2) {}; pushed = false }
      drawTxt(g, font, str, Math.round(rightX - w * sc), y, col)
    } finally {
      if (pushed) { try { pose.popPose() } catch (e3) {} }
    }
  }

  // ── 알파 블렌딩 가드 (RRPG_ZoneBadge_Client_v1.js 와 같은 방식) ───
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

  // ── 화면 · 이벤트 ──────────────────────────────────────────────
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

  // ── 카드 계산 ──────────────────────────────────────────────────
  function parseJobRgb(hex) {
    var s = String(hex || '').replace('#', '')
    if (!/^[0-9a-fA-F]{6}$/.test(s)) return COL_ACCENT_FALLBACK & 0xFFFFFF
    return parseInt(s, 16) & 0xFFFFFF
  }
  function tint(rgb24, alpha) {
    return (((alpha & 0xFF) << 24) | (rgb24 & 0xFFFFFF)) | 0
  }
  function cardHeight(row) {
    return (Number(row && row.maxMp) > 0) ? CARD_H_MP : CARD_H_NOMP
  }
  function totalHeight(rows, extra) {
    var h = 0
    var i
    for (i = 0; i < rows.length; i++) {
      if (i > 0) h += CARD_GAP
      h += cardHeight(rows[i])
    }
    if (extra > 0) h += EXTRA_H
    return h
  }
  // 기본 자리 — 왼쪽 중간. 좌상단 구역 배지(TOP_MIN) 아래 · 좌하단 채팅 오버레이(바닥 40px) 위
  function defaultY(sh, H) {
    var y = Math.round((sh - H) / 2)
    var maxY = sh - 46 - H
    if (y > maxY) y = maxY
    if (y < TOP_MIN) y = TOP_MIN
    return y
  }
  function distText(d) {
    if (!(d > 0)) return ''
    if (d >= 1000) return String(Math.round(d / 100) / 10) + 'km'
    return String(Math.round(d)) + 'm'
  }
  // 카드 오른쪽 위 상태 문구 — 데모 카드는 정해 둔 값, 실데이터는 깃발·차원·거리로 계산
  function statusOf(row, ctx) {
    if (row.demoStatus !== undefined) {
      var txt0 = String(row.demoStatus || '')
      if (!txt0) return null
      return { text: txt0, col: row.demoStatusCol || COL_FAR }
    }
    var flags = row.flags | 0
    if (flags & 4) return { text: '사망', col: COL_DEAD }
    if (flags & 2) return { text: '숨김', col: COL_HIDDEN }
    var rd = dimNorm(row.dim)
    var md = ctx.dim
    // 차원을 양쪽 다 읽었을 때만 비교한다 — 내 차원을 못 읽었다고 다른 차원으로 잘못 표시하지 않게
    if (rd && md) {
      if (rd !== md) return { text: '다른 차원', col: COL_OTHERDIM }
      if (ctx.pos.ok) {
        var dx = Number(row.x) - ctx.pos.x
        var dz = Number(row.z) - ctx.pos.z
        var d = Math.sqrt(dx * dx + dz * dz)
        if (isFinite(d) && d > FAR_DIST) return { text: distText(d), col: COL_FAR }
      }
    }
    return null
  }

  function drawCard(g, font, x, y, row, ctx) {
    var h = cardHeight(row)
    var flags = row.flags | 0
    var dead = (flags & 4) !== 0
    var jobRgb = parseJobRgb(row.jobHex)
    var cx = x + CONTENT_DX
    var contentRight = x + CARD_W - PAD_R

    // 카드 — 다크 글래스 + 테두리 + 왼쪽 직업색 띠
    fillRect(g, x, y, CARD_W, h, COL_BG)
    strokeRect(g, x, y, CARD_W, h, dead ? COL_BORDER_DEAD : COL_BORDER)
    fillRect(g, x, y + 1, STRIPE_W, h - 2, tint(jobRgb, 0xE6))

    // 직업 배지 + 닉네임
    var label = String(row.job || '')
    var nameX = cx
    if (label) {
      var badgeW = Math.ceil(tw(font, label)) + BADGE_PAD * 2
      fillRect(g, cx, y + BADGE_Y, badgeW, BADGE_H, tint(jobRgb, 0x3D))
      fillRect(g, cx, y + BADGE_Y, badgeW, 1, tint(jobRgb, 0xA6))
      fillRect(g, cx, y + BADGE_Y + BADGE_H - 1, badgeW, 1, tint(jobRgb, 0xA6))
      drawTxt(g, font, label, cx + BADGE_PAD, y + TEXT_Y, COL_TEXT)
      nameX = cx + badgeW + GAP_BADGE
    }

    // 상태 (오른쪽 끝) — 자리만큼 닉네임 폭을 먼저 줄인다
    var st = statusOf(row, ctx)
    var stW = st ? Math.ceil(tw(font, st.text) * STATUS_SCALE) : 0
    var nameMaxW = contentRight - nameX - (stW > 0 ? stW + GAP_STATUS : 0)
    var nm = fit(font, String(row.name || '?'), nameMaxW)
    if (nm) drawTxt(g, font, nm, nameX, y + TEXT_Y, dead ? COL_TEXT_DIM : COL_TEXT)
    if (st) drawScaledRight(g, font, st.text, contentRight, y + TEXT_Y + 1, st.col, STATUS_SCALE)

    // HP 바 — 초록(>30%) / 빨강(≤30%) · 사망이면 0
    var hpMax = Number(row.maxHp) || 0
    var hp = Number(row.hp) || 0
    var hpPct = hpMax > 0 ? hp / hpMax : 0
    if (!(hpPct > 0)) hpPct = 0
    if (hpPct > 1) hpPct = 1
    if (dead) hpPct = 0
    fillRect(g, cx, y + HP_Y, INNER_W, HP_H, COL_TRACK)
    var hpW = Math.floor(INNER_W * hpPct)
    if (hpW > 0) {
      fillRect(g, cx, y + HP_Y, hpW, HP_H, hpPct <= 0.30 ? COL_HP_LOW : COL_HP_OK)
      if (hpW >= 2) fillRect(g, cx, y + HP_Y, hpW, 1, COL_GLOSS)
    }

    // MP 바 — 파랑 · RRPG 에서 직업 있는 파티원만(maxMp > 0)
    var mpMax = Number(row.maxMp) || 0
    if (mpMax > 0) {
      var mp = Number(row.mp) || 0
      var mpPct = mp / mpMax
      if (!(mpPct > 0)) mpPct = 0
      if (mpPct > 1) mpPct = 1
      fillRect(g, cx, y + MP_Y, INNER_W, MP_H, COL_TRACK)
      var mpW = Math.floor(INNER_W * mpPct)
      if (mpW > 0) fillRect(g, cx, y + MP_Y, mpW, MP_H, COL_MP)
    }
  }

  function drawExtra(g, font, x, y, extra) {
    if (!(extra > 0)) return
    var txt = '+' + extra + '명'
    drawScaledRight(g, font, txt, x + CARD_W - PAD_R, y + 2, COL_EXTRA, STATUS_SCALE)
  }

  function drawAll(g, font, sw, sh, rows, extra) {
    var H = totalHeight(rows, extra)
    var x = BASE_X
    var y = defaultY(sh, H)
    // HUD 편집(2026-12-30) — 숨김·오프셋·배율. 기본값이면 pose 변환 없음(0px 동일)
    var heOff = null
    if (HudEditApi && typeof HudEditApi.getOffset === 'function') {
      heOff = HudEditApi.getOffset(WIDGET_ID, sw, sh)
      if (heOff && heOff.hidden) return
    }
    var hePose = false
    if (heOff && heOff.active && HudEditApi && typeof HudEditApi.beginPose === 'function') {
      hePose = !!HudEditApi.beginPose(g, WIDGET_ID, x, y, CARD_W, H)
    }
    var ctx = { pos: myPos(), dim: dimIdNow() }
    var prev = blendBegin()
    try {
      var cy = y
      var i
      for (i = 0; i < rows.length; i++) {
        drawCard(g, font, x, cy, rows[i], ctx)
        if (i < rows.length - 1) cy += cardHeight(rows[i]) + CARD_GAP
      }
      if (extra > 0) {
        cy += cardHeight(rows[rows.length - 1])
        drawExtra(g, font, x, cy, extra)
      }
    } finally {
      blendEnd(prev)
      if (hePose && HudEditApi && typeof HudEditApi.endPose === 'function') { try { HudEditApi.endPose(g) } catch (eEp) {} }
    }
  }

  function onHud(event) {
    if (!mc) return
    var editing = !!(HudEditApi && typeof HudEditApi.isEditing === 'function' && HudEditApi.isEditing())
    try { if (mc.screen != null && !editing) return } catch (eS) {}
    try { if (mc.options && mc.options.hideGui) return } catch (eH) {}
    try { if (!mc.player) return } catch (eP) { return }
    var live = freshRows()
    var rows = null
    var extra = 0
    if (live) { rows = live.rows; extra = live.extra }
    else if (editing) { rows = DEMO_ROWS; extra = 0 }
    if (!rows || rows.length === 0) return
    var g = evGui(event)
    if (!g) return
    var font = mcFont()
    if (!font) return
    var size = screenSize()
    drawAll(g, font, size.w, size.h, rows, extra)
  }

  // ── 서버 패킷 — 상태 갱신만 하고 그리기는 HUD 렌더에서 ────────────
  try {
    NetworkEvents.dataReceived(CH_HUD, function (event) {
      safe('packet', function () {
        var d = null
        try { d = event.data } catch (e) { d = null }
        if (d) applyData(d)
      })
    })
  } catch (eNet) {
    logOnce('netReg', eNet)
  }

  // ── 접속·종료 — 스냅샷 비우기 ──────────────────────────────────
  try {
    if (typeof ClientEvents !== 'undefined' && ClientEvents && typeof ClientEvents.loggedIn === 'function') {
      ClientEvents.loggedIn(function () { snap = null })
    }
  } catch (eLogin) {}
  try {
    if (typeof ClientEvents !== 'undefined' && ClientEvents && typeof ClientEvents.loggedOut === 'function') {
      ClientEvents.loggedOut(function () { snap = null })
    }
  } catch (eLogout) {}

  // ── HUD 편집 등록(2026-12-30) — 기본 자리: 왼쪽 중간 · 폭 146 · 높이는 지금 카드(없으면 데모 3장) 기준 ──
  try {
    if (HudEditApi && typeof HudEditApi.register === 'function') {
      HudEditApi.register(WIDGET_ID, {
        label: WIDGET_LABEL,
        bounds: function (sw, sh) {
          var live = freshRows()
          var rows = live ? live.rows : DEMO_ROWS
          var extra = live ? live.extra : 0
          var H = totalHeight(rows, extra)
          return { x: BASE_X, y: defaultY(sh, H), w: CARD_W, h: H }
        }
      })
    }
  } catch (eHeReg) {}

  // ── HUD 렌더 — 모든 바닐라 HUD 뒤(Post) ─────────────────────────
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
      try { console.error(TAG + ' RenderGuiEvent$Post 등록 실패: ' + e2) } catch (e3) {}
    }
  }

  // QA·미리보기용 다리 (읽기 전용 · global 새 키 없음 — 이 스크립트 안 변수만 노출하지 않는다)
  try {
    console.info(TAG + '클라 v1 준비 완료 — 파티원 미니 HP/MP 바 (좌측 중간 · 카드 146px · 최대 4명 · HUD 편집 party_mini_hud)')
  } catch (eLog) {}
})()
