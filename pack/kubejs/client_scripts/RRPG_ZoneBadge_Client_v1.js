// kubejs/client_scripts/RRPG_ZoneBadge_Client_v1.js
// 📍 RRPG 모험월드 좌상단 상시 구역 배지 — 클라이언트 (v1 · 2026-12-30)
//
// 형락님: "모험월드 지금 어디구역에있는지 왼쪽상단에 이렇게뜨는거만들어줘"
//   참고 사진: 반투명 다크 박스 · 한 줄 — [구역 이름(흰색)] [Lv.최소 ~ 최대(금색)]
//     예) 1구역 초원  Lv.1 ~ 4 · 5구역 붉은 사막  Lv.21 ~ 25 · 안전구역(안전지대)
//
// ── 무엇을 하나 ──────────────────────────────────────────────────
//   1) 모험월드(kubejs:rrpg)에서만 · 화면 왼쪽 위(기본 x=8, y=8)에 한 줄 배지를 항상 띄운다.
//      구역 판정은 RRPG_World_Shared_v1.js 그대로 — inSafeZone() → '안전구역',
//      그 밖에는 starterZoneOf(x,z) 1~12 → ZONES[id] '구역번호 이름' + 'Lv.최소 ~ 최대'.
//      (1·2·3섬 = 1~12구역 · 0구역은 안전구역: 안전구역 섬 · 2섬 모래 관문 부두 · 3섬 산호 부두)
//   2) 다른 차원(생활 월드 overworld · kubejs:rrpg_boss 등) · 섬 밖 · 화면 열림 중
//      (인벤토리·지도·채팅 등) · F1(숨은 HUD) · 타이틀에서는 그리지 않는다.
//      단 HUD 편집 중에는 화면이 열려 있어도 데모 미리보기('1구역 초원  Lv.1 ~ 4')를 보여 준다.
//   3) HUD 편집(HudEdit_Client_v1.js) 위젯 'zone_corner_badge' (라벨 '구역 위치 배지') 로 등록.
//      기본값(dx=0, dy=0, scale=1)이면 좌상단 고정 · 원래 그리기와 픽셀 100% 동일.
//      드래그·배율·숨김은 HudEdit 의 getOffset/beginPose 그대로 따른다.
//
// ── 디자인 ───────────────────────────────────────────────────────
//   · 반투명 다크 박스(0xB40B0E15) + 1px 옅은 테두리(0x59FFFFFF) · 모서리 각짐 · 그림자 없음
//   · 왼쪽: 구역 이름 (흰색 0xFFFFFFFF) · 오른쪽: 한 칸(6px) 띄고 레벨 (금색 0xFFFFCC33)
//   · 안전구역은 이름 '안전구역' 만(레벨 표기 생략)
//   · 글자 높이 8px + 위아래 여백 4px = 박스 높이 16px · 좌우 여백 7px
//   · 기존 구역 진입 중앙 배너(RRPG_ZoneBanner_Client_v1.js · rrpg:zone_banner)는 그대로 둔다.
//
// ── 블렌드 가드 ──────────────────────────────────────────────────
//   RenderGuiEvent$Post 는 앞 GUI 레이어의 GL 상태를 물려받아 블렌드가 꺼져 있을 수 있다 →
//   그리기 전 enableBlend + defaultBlendFunc + 셰이더 색(1,1,1,1), 끝나면 이전 셰이더 색 복원 +
//   바닐라 GUI 표준(블렌드 켜짐)으로 되돌린다 (RpgHud_Client_v1.js 와 같은 방식).
//
//   Rhino 규칙: var 만 · 화살표 함수/템플릿 금지 · 8자리 색은 |0 · drawString 시그니처 명시 ·
//               블록 안 var 금지 · global 새 키 대입 금지.
(function () {
  'use strict'

  var TAG = '[RRPG구역배지] '
  var DIM = 'kubejs:rrpg'
  var WIDGET_ID = 'zone_corner_badge'
  var WIDGET_LABEL = '구역 위치 배지'
  var SAFE_LABEL = '안전구역'
  var TICK_STEP = 5          // 5틱(0.25초)마다 구역 판정
  var STALE_MS = 250         // tick 이 멈춰도(HUD 렌더 시) 이보다 오래됐으면 다시 판정

  // ── 배치 · 색 ──────────────────────────────────────────────────
  var BASE_X = 8
  var BASE_Y = 8
  var PAD_X = 7
  var PAD_Y = 4
  var TEXT_H = 8
  var BOX_H = TEXT_H + PAD_Y * 2   // 16
  var GAP = 6
  var COL_BG = (0xB40B0E15 | 0)
  var COL_BORDER = (0x59FFFFFF | 0)
  var COL_NAME = (0xFFFFFFFF | 0)
  var COL_LV = (0xFFFFCC33 | 0)

  // 구역 표 — RRPG_World_Shared ZONES 와 같은 값(zoneById 가 없을 때만 쓰는 안전판)
  var FALLBACK = [
    { shell: '안전지대', name: '모험가 마을', lvMin: 1, lvMax: 20 },
    { shell: '1구역', name: '초원', lvMin: 1, lvMax: 4 },
    { shell: '2구역', name: '숲', lvMin: 5, lvMax: 9 },
    { shell: '3구역', name: '어두운 숲', lvMin: 10, lvMax: 14 },
    { shell: '4구역', name: '늪지', lvMin: 15, lvMax: 20 },
    { shell: '5구역', name: '붉은 사막', lvMin: 21, lvMax: 25 },
    { shell: '6구역', name: '얼어붙은 협곡', lvMin: 26, lvMax: 30 },
    { shell: '7구역', name: '잿빛 협곡', lvMin: 31, lvMax: 35 },
    { shell: '8구역', name: '심연의 성채', lvMin: 36, lvMax: 40 },
    { shell: '9구역', name: '에메랄드 산호초', lvMin: 41, lvMax: 45 },
    { shell: '10구역', name: '진주만 폐허', lvMin: 46, lvMax: 50 },
    { shell: '11구역', name: '해구 균열', lvMin: 51, lvMax: 55 },
    { shell: '12구역', name: '아틀란티스 신전', lvMin: 56, lvMax: 60 }
  ]
  // HUD 편집 중 실제 구역이 없을 때 보여 주는 데모 미리보기
  var DEMO_INFO = { zone: 1, name: '1구역 초원', lv: 'Lv.1 ~ 4' }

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

  // ── 차원 읽기 (RRPG_Map_Client_v1.js 와 같은 3중 안전화) ─────────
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

  // ── 구역 판정 ──────────────────────────────────────────────────
  function rrpgWorld() {
    try {
      if (typeof global !== 'undefined' && global && global.RRPGWorld) return global.RRPGWorld
    } catch (eW) {}
    return null
  }
  // 구역 이름 · 레벨 문구 — RRPG_World_Shared ZONES 그대로
  function zoneLabelOf(W, zid) {
    var z = null
    try { if (W && typeof W.zoneById === 'function') z = W.zoneById(zid) } catch (eZ) { z = null }
    var f = (zid >= 0 && zid < FALLBACK.length) ? FALLBACK[zid] : FALLBACK[1]
    var shell = (z && z.shell !== undefined && z.shell !== null) ? String(z.shell) : f.shell
    var name = (z && z.name !== undefined && z.name !== null) ? String(z.name) : f.name
    var lvMin = (z && isFinite(Number(z.lvMin))) ? Math.floor(Number(z.lvMin)) : f.lvMin
    var lvMax = (z && isFinite(Number(z.lvMax))) ? Math.floor(Number(z.lvMax)) : f.lvMax
    return { zone: zid, name: shell + ' ' + name, lv: 'Lv.' + lvMin + ' ~ ' + lvMax }
  }
  // 현재 좌표의 구역 — 없으면 null(배지 숨김)
  function zoneInfoAt(W, x, z) {
    if (!W) return null
    var ex = Number(x), ez = Number(z)
    if (!isFinite(ex) || !isFinite(ez)) return null
    var inS = false, in2 = false, in3 = false
    try { inS = (typeof W.insideStarter === 'function') ? !!W.insideStarter(ex, ez, 8) : true } catch (e1) {}
    try { in2 = (typeof W.insideIsland2 === 'function') ? !!W.insideIsland2(ex, ez, 8) : false } catch (e2) {}
    try { in3 = (typeof W.insideIsland3 === 'function') ? !!W.insideIsland3(ex, ez, 8) : false } catch (e3) {}
    if (!inS && !in2 && !in3) return null
    var safeZone = false
    try { safeZone = (typeof W.inSafeZone === 'function') ? !!W.inSafeZone(ex, ez) : false } catch (e4) {}
    if (safeZone) return { zone: 0, name: SAFE_LABEL, lv: '' }
    var zid = -1
    try { zid = Math.floor(Number(W.starterZoneOf(ex, ez))) } catch (e5) { zid = -1 }
    if (!(zid >= 1 && zid <= 12)) return null
    return zoneLabelOf(W, zid)
  }

  // ── 상태 ───────────────────────────────────────────────────────
  var snap = null          // { zone, name, lv } | null
  var lastRefresh = 0
  var tickN = 0

  function refreshNow() {
    lastRefresh = Date.now()
    if (!mc || !mc.player) { snap = null; return }
    if (dimIdNow() !== DIM) { snap = null; return }
    var W = rrpgWorld()
    if (!W) { snap = null; return }
    var px = 0, pz = 0
    try { px = Number(mc.player.getX()); pz = Number(mc.player.getZ()) } catch (eP) { snap = null; return }
    snap = zoneInfoAt(W, px, pz)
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
  function boxWidthOf(font, info) {
    var nameW = tw(font, info.name)
    var lvW = info.lv ? tw(font, info.lv) : 0
    var cw = nameW + (lvW > 0 ? GAP + lvW : 0)
    return Math.ceil(cw) + PAD_X * 2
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

  function drawBadge(g, font, sw, sh, info) {
    var nameW = tw(font, info.name)
    var lvW = info.lv ? tw(font, info.lv) : 0
    var gap = lvW > 0 ? GAP : 0
    var w = Math.ceil(nameW + gap + lvW) + PAD_X * 2
    var h = BOX_H
    var maxW = sw - BASE_X * 2
    if (maxW < 40) maxW = sw
    if (w > maxW) w = maxW
    var x = BASE_X
    var y = BASE_Y
    // HUD 편집(2026-12-30) — 숨김·오프셋·배율. 기본값이면 pose 변환 없음(0px 동일)
    var heOff = null
    if (HudEditApi && typeof HudEditApi.getOffset === 'function') {
      heOff = HudEditApi.getOffset(WIDGET_ID, sw, sh)
      if (heOff && heOff.hidden) return
    }
    var hePose = false
    if (heOff && heOff.active && HudEditApi && typeof HudEditApi.beginPose === 'function') {
      hePose = !!HudEditApi.beginPose(g, WIDGET_ID, x, y, w, h)
    }
    var prev = blendBegin()
    try {
      fillRect(g, x, y, w, h, COL_BG)
      strokeRect(g, x, y, w, h, COL_BORDER)
      drawTxt(g, font, info.name, x + PAD_X, y + PAD_Y, COL_NAME)
      if (info.lv) drawTxt(g, font, info.lv, x + PAD_X + nameW + GAP, y + PAD_Y, COL_LV)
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
    var now = Date.now()
    if (now - lastRefresh > STALE_MS) refreshNow()
    var info = snap
    if (!info && editing) info = DEMO_INFO
    if (!info) return
    var g = evGui(event)
    if (!g) return
    var font = mcFont()
    if (!font) return
    var size = screenSize()
    drawBadge(g, font, size.w, size.h, info)
  }

  // ── tick — 0.25초마다 현재 구역 판정 ────────────────────────────
  try {
    if (typeof ClientEvents !== 'undefined' && ClientEvents && typeof ClientEvents.tick === 'function') {
      ClientEvents.tick(function () {
        tickN++
        if (tickN % TICK_STEP !== 0) return
        safe('tick', refreshNow)
      })
    }
  } catch (eTick) { logOnce('tickReg', eTick) }
  try {
    if (typeof ClientEvents !== 'undefined' && ClientEvents && typeof ClientEvents.loggedIn === 'function') {
      ClientEvents.loggedIn(function () { snap = null; lastRefresh = 0 })
    }
  } catch (eLogin) {}
  try {
    if (typeof ClientEvents !== 'undefined' && ClientEvents && typeof ClientEvents.loggedOut === 'function') {
      ClientEvents.loggedOut(function () { snap = null; lastRefresh = 0 })
    }
  } catch (eLogout) {}

  // HUD 편집 등록(2026-12-30) — 기본 자리: 화면 왼쪽 위 8/8px · 높이 16 · 폭은 현재 글자(없으면 데모 글자) 기준
  try {
    if (HudEditApi && typeof HudEditApi.register === 'function') {
      HudEditApi.register(WIDGET_ID, {
        label: WIDGET_LABEL,
        bounds: function (sw, sh) {
          var info = snap || DEMO_INFO
          return { x: BASE_X, y: BASE_Y, w: boxWidthOf(mcFont(), info), h: BOX_H }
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

  console.info(TAG + '클라 v1 준비 완료 — 좌상단 구역 배지(기본 8/8px · 반투명 다크 박스 · 흰 이름+금색 Lv.최소 ~ 최대 · 안전구역 · 모험월드 kubejs:rrpg 전용 · HUD 편집 zone_corner_badge)')
})()
