// kubejs/client_scripts/RRPG_Map_Client_v1.js
// 🗺️ RRPG 대륙 지도 UI (v1 · 2026-12-20) — 형락님 사진('동글 대륙 지도') 감성
// 필요: kubejs/startup_scripts/RRPG_World_Shared_v1.js + 서버의 RRPG_Continent_Server_v1.js · RRPG_Portal_Server_v1.js
//
//   · 여는 법: 인게임 N 단축키(GLFW 78 직접 판정) · /대륙지도 · /RRPG지도
//   · 화면(480x270 설계 좌표): 파스텔 블루 바다(미세한 물결) 위 4대륙 9개 섬 픽셀 실루엣
//     상단 — 지도 / 길 안내 탭 · 대륙 필터 버튼 · 제목(RRPG 대륙 지도) · 우상단 전체/−/+/닫기(✕)
//     마커 — 잠긴 마을(어두운 집+자물쇠) · 해금된 마을(빛나는 집) · 사냥터(초록 십자) · 보스(빨간 해골)
//            · 시련의 탑(보라 탑) · 정예 거처(파랑) · 사신 출몰지(회색) · 포탈(보라 포탈) · 내 위치 핀 · 길 안내 핀
//     하단 — 범례 바(잠긴 마을 · 사냥터 · 보스 · 시련의 탑 · 정예 거처 · 사신 출몰지 · 포탈) + 조작 안내
//   · 조작: 마커 호버 → 툴팁 / 클릭 → 선택(+ [이동하기]·[길 안내]) / 해금 마을 더블클릭 → 즉시 워프
//           휠 → 확대·축소 / 드래그 → 지도 이동 / ESC·N·✕ → 닫기
//   · 통신: 클라 → 서버 'rrpg:map_act' {act: open|refresh|warp|nav|nav_stop, island, poi}
//           서버 → 클라 'rrpg:map_state' {ver, open, msg, msgOk, dim, unlocked, built, px, py, pz, yaw, cur, nav, navX, navZ, navName}
//
// Rhino 규칙: var 만 · 화살표 함수/템플릿 금지 · 8자리 색은 |0 · drawString 시그니처 명시.
(function () {
  var W = (typeof global !== 'undefined' && global && global.RRPGWorld) ? global.RRPGWorld : null
  if (!W) {
    console.error('[대륙지도] kubejs/startup_scripts/RRPG_World_Shared_v1.js 가 없습니다. 파일을 넣고 게임을 "재시작"하세요.')
    return
  }
  var logTag = '[대륙지도] '
  var S = W.MAP
  var DW = S.W, DH = S.H
  var ZOOMS = S.ZOOMS
  var ZF = W.ZOOM_FACTORS
  var BASE = S.BASE_SCALE
  var CELL = S.CELL_PX

  var mc = null
  try { mc = Java.loadClass('net.minecraft.client.Minecraft').getInstance() } catch (e0) { mc = null }
  if (!mc) { console.error(logTag + 'Minecraft 인스턴스를 얻지 못했습니다.'); return }
  var McScreen = null
  try { McScreen = Java.loadClass('net.minecraft.client.gui.screens.Screen') } catch (e1) { McScreen = null }
  if (!McScreen) { console.error(logTag + 'Screen 클래스를 읽지 못했습니다.'); return }
  var McInputConstants = null
  try { McInputConstants = Java.loadClass('com.mojang.blaze3d.platform.InputConstants') } catch (e2) { McInputConstants = null }

  // ══════════════════════════════════════════════════════════════
  // 1) 색 · 아이콘 · 레이아웃
  // ══════════════════════════════════════════════════════════════
  var C = {
    seaTop: (0xFF66B8ED | 0), seaBot: (0xFF3E8BD5 | 0),
    wave: (0x33FFFFFF | 0), wave2: (0x22CDEBFF | 0),
    cream: (0xFFF3EDDC | 0), creamHi: (0xFFFCF8EC | 0), creamDk: (0xFFD9CFBA | 0),
    ink: (0xFF2E2A22 | 0), inkSoft: (0xFF57503F | 0), inkFaint: (0xFF7C7361 | 0),
    border: (0xFF4A4232 | 0), borderSoft: (0xFF8A7F68 | 0),
    gold: (0xFFE8C96A | 0), goldHi: (0xFFFFE58A | 0), goldDk: (0xFF8A5C1C | 0),
    red: (0xFFA1453C | 0), redHi: (0xFFE0685C | 0),
    green: (0xFF41692F | 0), greenHi: (0xFF5FD08A | 0),
    purple: (0xFF7A4FB0 | 0), purpleHi: (0xFFB98BE0 | 0),
    blue: (0xFF3D7FC4 | 0), blueHi: (0xFF7FC0F0 | 0),
    gray: (0xFF8A8F96 | 0), grayHi: (0xFFBCC2C8 | 0),
    white: (0xFFFFFFFF | 0), off: (0xFFF4F1EA | 0),
    shade: (0x55000000 | 0), shade2: (0x33000000 | 0),
    glow: (0x66FFE58A | 0), ring: (0xFFFFD86B | 0), navLine: (0xFFFFE27A | 0),
    toastBg: (0xE61A2530 | 0), toastTxt: (0xFFF4F1EA | 0), toastBad: (0xFFFF9A8F | 0), toastGood: (0xFFB8F0A8 | 0),
    legendBg: (0xEEF4EEDD | 0), disabled: (0xFFB7AE9C | 0), disabledTxt: (0xFF8A8170 | 0)
  }

  // 9x9 픽셀 아이콘 — o(테두리) 와 색 문자. '.' 은 투명.
  var ICONS = {
    houseDark: { rows: ['....o....', '...oao...', '..oaaao..', '.oaaaaao.', 'ooooooooo', 'oaaaaaaao', 'oaaaaaaao', 'oaaaaaaao', 'ooooooooo'], colors: { o: C.ink, a: (0xFF5F7386 | 0) } },
    lock: { rows: ['.ooo.', 'o...o', 'ooooo', 'obcbo', 'ooooo'], colors: { o: C.ink, b: (0xFFF0D37A | 0), c: (0xFF5A3D16 | 0) } },
    houseOn: { rows: ['....o....', '...oao...', '..oaaao..', '.oaaaaao.', 'ooooooooo', 'obbbbbbbo', 'obbcccbbo', 'obbcccbbo', 'ooooooooo'], colors: { o: (0xFF4A2E12 | 0), a: (0xFFF0A93B | 0), b: (0xFFFFF1C9 | 0), c: (0xFF8A5A1C | 0) } },
    hunt: { rows: ['...ooo...', '...oho...', '...ogo...', 'ooogggooo', 'ohgggggho', 'ooogggooo', '...ogo...', '...oho...', '...ooo...'], colors: { o: (0xFF1F5A22 | 0), g: (0xFF4BCB3E | 0), h: (0xFFB6F28A | 0) } },
    boss: { rows: ['..ooooo..', '.orrrrro.', 'orrrrrrro', 'orooororo', 'orrrrrrro', 'orrrrrrro', '.orrrrro.', '..oxoxo..', '...ooo...'], colors: { o: (0xFF3B0D0D | 0), r: (0xFFE24B3C | 0), x: (0xFFF5E1CE | 0) } },
    trial: { rows: ['....o....', '...opo...', '..opppo..', '..opppo..', '..ophpo..', '..opppo..', '..opppo..', '.opppppo.', 'ooooooooo'], colors: { o: (0xFF2A1640 | 0), p: (0xFF9B5DE0 | 0), h: (0xFFF3E2FF | 0) } },
    elite: { rows: ['....o....', '...obo...', '..obcbo..', '..obcbo..', '.obbcbbo.', '.obbbbbo.', '..obbbo..', '...obo...', '...ooo...'], colors: { o: (0xFF12304F | 0), b: (0xFF3F8FE0 | 0), c: (0xFFB3E0FF | 0) } },
    shinigami: { rows: ['o........', 'oo.......', 'ohg......', 'oggo.....', 'ogggo....', '.ogggo...', '..oggo...', '...ogo...', '....o....'], colors: { o: (0xFF2B3138 | 0), g: (0xFFA7AEB6 | 0), h: (0xFFDDE2E7 | 0) } },
    portal: { rows: ['.ooooooo.', 'opppppppo', 'opbbbbbpo', 'opbhhhbpo', 'opbhxhbpo', 'opbhhhbpo', 'opbbbbbpo', 'opppppppo', '.ooooooo.'], colors: { o: (0xFF2A1640 | 0), p: (0xFF8E4FD8 | 0), b: (0xFFC98BFF | 0), h: (0xFFF3E2FF | 0), x: (0xFF3A1E60 | 0) } },
    pin: { rows: ['..ooooo..', '.ohhhhho.', 'ohhccchho', 'ohhccchho', 'ohhhhhhho', '.ohhhhho.', '..ohhho..', '...oho...', '....o....'], colors: { o: (0xFF0E2A44 | 0), h: (0xFFF4FBFF | 0), c: (0xFF3FB4FF | 0) } },
    flag: { rows: ['oooo.....', 'oggggo...', 'ogggggo..', 'oggggo...', 'oggo.....', 'ogo......', 'ogo......', 'ogo......', 'ooo......'], colors: { o: (0xFF4A3208 | 0), g: (0xFFFFC93C | 0) } }
  }
  var POI_ICON = {
    village: 'houseDark', hunt: 'hunt', boss: 'boss', trial: 'trial',
    elite: 'elite', shinigami: 'shinigami', portal: 'portal'
  }
  var LEGEND_ICON = {
    locked: 'houseDark', hunt: 'hunt', boss: 'boss', trial: 'trial',
    elite: 'elite', shinigami: 'shinigami', portal: 'portal'
  }
  // 아이콘 가로 런을 미리 뽑아 둔다 (fill 호출 수를 줄임)
  function buildIconRuns(ic) {
    var runs = []
    for (var r = 0; r < ic.rows.length; r++) {
      var row = ic.rows[r]
      var c = 0
      while (c < row.length) {
        var ch = row.charAt(c)
        if (ch === '.') { c++; continue }
        var c1 = c
        while (c1 + 1 < row.length && row.charAt(c1 + 1) === ch) c1++
        runs.push([c, r, c1 - c + 1, ch])
        c = c1 + 1
      }
    }
    return runs
  }
  var ICON_RUNS = {}
  ;(function () {
    for (var k in ICONS) ICON_RUNS[k] = buildIconRuns(ICONS[k])
  })()

  // 화면 버튼 자리 (480x270 설계 좌표)
  var R = {
    tabMap: { x: 6, y: 6, w: 46, h: 16 },
    tabNav: { x: 54, y: 6, w: 52, h: 16 },
    filter: { x: 6, y: 25, w: 132, h: 15 },
    zoomAll: { x: 304, y: 6, w: 40, h: 16 },
    zoomMinus: { x: 346, y: 6, w: 16, h: 16 },
    zoomPlus: { x: 364, y: 6, w: 16, h: 16 },
    close: { x: 458, y: 6, w: 16, h: 16 },
    legend: { x: 4, y: 240, w: 472, h: 28 },
    selPanel: { x: 116, y: 210, w: 248, h: 29 },
    selWarp: { x: 120, y: 225, w: 78, h: 12 },
    selNav: { x: 202, y: 225, w: 78, h: 12 },
    selCancel: { x: 284, y: 225, w: 78, h: 12 },
    navPanel: { x: 96, y: 46, w: 288, h: 190 },
    navStop: { x: 300, y: 54, w: 76, h: 12 },
    navList: { x: 102, y: 108, w: 276, h: 122, rowH: 11, rows: 11 }
  }

  // ══════════════════════════════════════════════════════════════
  // 2) 상태
  // ══════════════════════════════════════════════════════════════
  var st = {
    have: false, dim: '', unlocked: { starter: true }, built: {},
    px: 0, py: 65, pz: 0, yaw: 0, cur: '',
    nav: { on: false, poi: '', x: 0, z: 0, name: '' },
    tab: 'map', filter: 'all', zoom: 0, camX0: S.CX, camY0: S.CY,
    hoverPoi: '', selPoi: '',
    navScroll: 0,
    msg: '', msgOk: true, msgAt: 0,
    lastClick: { poi: '', at: 0 },
    lastStateAt: 0, openedAt: 0
  }
  var currentScreen = null
  var pool = []          // 이번 프레임 클릭 영역
  var markerPool = []    // 이번 프레임 마커 영역 {poi, x, y}
  var layoutCache = null
  var runsCache = {}
  var tPoll = { down: false, err: false }
  var hb = { screen: null, openedAt: 0, lastSent: 0 }
  var errLogged = false

  // ══════════════════════════════════════════════════════════════
  // 3) 그리기 도우미
  // ══════════════════════════════════════════════════════════════
  var DRAW_STR_SIG = 'drawString(net.minecraft.client.gui.Font,java.lang.String,int,int,int,boolean)'
  function fillRect(g, x, y, w, h, col) {
    var ww = Math.round(Number(w) || 0)
    var hh = Math.round(Number(h) || 0)
    if (!(ww > 0) || !(hh > 0)) return false
    var x0 = Math.round(Number(x) || 0)
    var y0 = Math.round(Number(y) || 0)
    try { g.fill(x0, y0, x0 + ww, y0 + hh, col | 0) } catch (e) { return false }
    return true
  }
  function boxBorder(g, x, y, w, h, col) {
    fillRect(g, x, y, w, 1, col)
    fillRect(g, x, y + h - 1, w, 1, col)
    fillRect(g, x, y, 1, h, col)
    fillRect(g, x + w - 1, y, 1, h, col)
  }
  function mixColor(c1, c2, t) {
    var a1 = (c1 >> 24) & 0xFF, r1 = (c1 >> 16) & 0xFF, g1 = (c1 >> 8) & 0xFF, b1 = c1 & 0xFF
    var a2 = (c2 >> 24) & 0xFF, r2 = (c2 >> 16) & 0xFF, g2 = (c2 >> 8) & 0xFF, b2 = c2 & 0xFF
    var k = Math.max(0, Math.min(1, Number(t) || 0))
    return (((Math.round(a1 + (a2 - a1) * k)) << 24) | ((Math.round(r1 + (r2 - r1) * k)) << 16) | ((Math.round(g1 + (g2 - g1) * k)) << 8) | Math.round(b1 + (b2 - b1) * k)) | 0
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
  var widthCache = {}
  function strW(font, text) {
    var s = String(text === undefined || text === null ? '' : text)
    var v = widthCache[s]
    if (v !== undefined) return v
    var w = 0
    try { w = Number(font.width(s)) } catch (e) { w = s.length * 6 }
    if (!isFinite(w)) w = s.length * 6
    widthCache[s] = w
    return w
  }
  function fitText(font, text, maxW) {
    var s = String(text === undefined || text === null ? '' : text)
    if (maxW <= 0) return ''
    if (strW(font, s) <= maxW) return s
    var out = s
    while (out.length > 1 && strW(font, out + '..') > maxW) out = out.substring(0, out.length - 1)
    return out + '..'
  }
  function wrapText(font, text, maxW, maxLines) {
    var s = String(text === undefined || text === null ? '' : text)
    var lines = []
    var cur = ''
    var i
    for (i = 0; i < s.length; i++) {
      var ch = s.charAt(i)
      if (ch === '\n') { lines.push(cur); cur = ''; continue }
      if (strW(font, cur + ch) > maxW && cur.length > 0) {
        lines.push(cur)
        cur = ch
        if (lines.length >= maxLines) break
      } else cur += ch
    }
    if (lines.length < maxLines && cur.length > 0) lines.push(cur)
    return lines
  }
  function drawCenter(g, font, text, cx, y, color, shadow) {
    var s = String(text === undefined || text === null ? '' : text)
    drawStr(g, font, s, Math.round(cx - strW(font, s) / 2), y, color, shadow)
  }
  function drawIcon(g, name, x, y, scale) {
    var runs = ICON_RUNS[name]
    var ic = ICONS[name]
    if (!runs || !ic) return
    var s = scale || 1
    var x0 = Math.round(x), y0 = Math.round(y)
    for (var i = 0; i < runs.length; i++) {
      var rn = runs[i]
      var col = ic.colors[rn[3]]
      if (col === undefined) continue
      fillRect(g, x0 + rn[0] * s, y0 + rn[1] * s, rn[2] * s, s, col)
    }
  }
  function hasText(sub) {
    // QA 확인용 — 이번 프레임에 실제로 그린 문자열 (mock DRAWN 과 같은 역할)
    try { if (typeof DRAWN !== 'undefined') { for (var i = DRAWN.length - 1; i >= 0; i--) if (String(DRAWN[i]).indexOf(sub) >= 0) return true } } catch (e) {}
    return false
  }

  // ══════════════════════════════════════════════════════════════
  // 4) 변환 · 실루엣
  // ══════════════════════════════════════════════════════════════
  function zoomFactor() { return ZF[st.zoom] || 1 }
  function projectMapX(x0) { return S.CX + (x0 - st.camX0) * zoomFactor() }
  function projectMapY(y0) { return S.CY + (y0 - st.camY0) * zoomFactor() }
  function worldToDesign(wx, wz) {
    return { x: S.CX + (Number(wx) - S.MID_X) * BASE, y: S.CY + (Number(wz) - S.MID_Z) * BASE }
  }
  function islandVisible(isl) {
    if (st.filter === 'all') return true
    var c = W.continentById(st.filter)
    if (!c) return true
    return c.islands.indexOf(isl.id) >= 0
  }
  // 실루엣을 가로 런(같은 톤 연속)으로 합친다
  function islandRuns(isl) {
    var got = runsCache[isl.id]
    if (got) return got
    var rows = {}
    var i
    for (i = 0; i < isl.cells.length; i++) {
      var c = isl.cells[i]
      var gy = c[1]
      if (!rows[gy]) rows[gy] = []
      rows[gy].push(c)
    }
    var out = []
    for (var gyKey in rows) {
      var row = rows[gyKey]
      row.sort(function (a, b) { return a[0] - b[0] })
      var run = null
      for (i = 0; i < row.length; i++) {
        var c2 = row[i]
        if (run && c2[0] === run.gx1 + 1 && c2[2] === run.tone) run.gx1 = c2[0]
        else {
          if (run) out.push(run)
          run = { gx0: c2[0], gx1: c2[0], gy: Number(gyKey), tone: c2[2] }
        }
      }
      if (run) out.push(run)
    }
    runsCache[isl.id] = out
    return out
  }
  function toneColor(isl, tone) {
    var p = isl.palette
    if (tone === 1) return p.dark
    if (tone === 2) return p.hi
    if (tone === 3) return p.shore
    if (tone === 4) return p.halo
    return p.base
  }

  // ══════════════════════════════════════════════════════════════
  // 5) 데이터 도우미
  // ══════════════════════════════════════════════════════════════
  function isUnlocked(islandId) { return !!st.unlocked[islandId] }
  function poiPos(poi) { return { x: projectMapX(poi.mx), y: projectMapY(poi.my) } }
  function navPoi() { return st.nav.on && st.nav.poi ? W.poiById(st.nav.poi) : null }
  function filterList() {
    var out = []
    for (var i = 0; i < W.CONTINENTS.length; i++) out.push(W.CONTINENTS[i].id)
    return out
  }
  function continentName(id) {
    var c = W.continentById(id)
    return c ? c.name : '전체 대륙'
  }
  function continentShort(id) {
    var c = W.continentById(id)
    return c ? c.short : '전체'
  }
  function continentBBoxPx(cid) {
    var c = W.continentById(cid)
    if (!c || c.id === 'all') return null
    var minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9
    for (var i = 0; i < c.islands.length; i++) {
      var isl = W.islandById(c.islands[i])
      if (!isl) continue
      if (isl.mxc - isl.mr < minX) minX = isl.mxc - isl.mr
      if (isl.mxc + isl.mr > maxX) maxX = isl.mxc + isl.mr
      if (isl.myc - isl.mr < minY) minY = isl.myc - isl.mr
      if (isl.myc + isl.mr > maxY) maxY = isl.myc + isl.mr
    }
    return { x0: minX, x1: maxX, y0: minY, y1: maxY }
  }
  function applyFilterView() {
    if (st.filter === 'all') {
      st.zoom = 0
      st.camX0 = S.CX
      st.camY0 = S.CY
      return
    }
    var bb = continentBBoxPx(st.filter)
    if (!bb) { st.filter = 'all'; st.zoom = 0; st.camX0 = S.CX; st.camY0 = S.CY; return }
    st.camX0 = (bb.x0 + bb.x1) / 2
    st.camY0 = (bb.y0 + bb.y1) / 2
    var wNeed = (bb.x1 - bb.x0) + 14
    var hNeed = (bb.y1 - bb.y0) + 14
    var best = 0
    for (var i = 0; i < ZF.length; i++) {
      if (wNeed * ZF[i] <= 432 && hNeed * ZF[i] <= 168) best = i
    }
    st.zoom = best
  }
  function cycleFilter() {
    var list = filterList()
    var idx = list.indexOf(st.filter)
    st.filter = list[(idx + 1) % list.length]
    st.navScroll = 0
    applyFilterView()
    if (st.selPoi) {
      var sp = W.poiById(st.selPoi)
      if (sp && st.filter !== 'all') {
        var c = W.continentById(st.filter)
        if (c && c.islands.indexOf(sp.island) < 0) st.selPoi = ''
      }
    }
    notify('click')
  }
  function notify(id) {
    try {
      var SE = Java.loadClass('net.minecraft.sounds.SoundEvents')
      var Src = Java.loadClass('net.minecraft.sounds.SoundSource')
      var Sim = Java.loadClass('net.minecraft.client.resources.sounds.SimpleSoundInstance')
      var ev = SE.UI_BUTTON_CLICK
      if (ev && typeof Sim.forUI === 'function' && mc.getSoundManager) {
        var inst = Sim.forUI(typeof ev.value === 'function' ? ev.value() : ev, 1.0, 0.08)
        mc.getSoundManager().play(inst)
      }
    } catch (e) {}
  }
  function toast(text, ok) {
    st.msg = String(text || '')
    st.msgOk = ok !== false
    st.msgAt = Date.now()
  }

  // ══════════════════════════════════════════════════════════════
  // 6) 패킷
  // ══════════════════════════════════════════════════════════════
  function sendAct(obj) {
    try {
      if (mc && mc.player && typeof mc.player.sendData === 'function') mc.player.sendData('rrpg:map_act', obj)
    } catch (e) {
      if (!errLogged) { errLogged = true; console.error(logTag + '패킷 전송 실패: ' + e) }
    }
  }
  function dStr(d, key) {
    if (!d) return ''
    var v = ''
    try { v = String(d.getString(key)) } catch (e) { v = '' }
    if (v === 'null' || v === 'undefined') v = ''
    return v
  }
  function dInt(d, key) {
    if (!d) return 0
    var v = 0
    try { v = Number(d.getInt(key)) } catch (e0) {
      try { v = Number(d.getDouble(key)) } catch (e1) { v = 0 }
    }
    if (!isFinite(v)) v = 0
    return Math.floor(v)
  }
  function dNum(d, key) {
    if (!d) return 0
    var v = 0
    try { v = Number(d.getDouble(key)) } catch (e0) {
      try { v = Number(d.getInt(key)) } catch (e1) { v = 0 }
    }
    if (!isFinite(v)) v = 0
    return v
  }
  function applyState(d) {
    if (!d) return
    st.have = true
    st.dim = dStr(d, 'dim')
    st.unlocked = W.parseUnlocked(dStr(d, 'unlocked'))
    st.built = {}
    var bs = dStr(d, 'built').split(',')
    for (var i = 0; i < bs.length; i++) if (bs[i]) st.built[bs[i]] = true
    st.px = dNum(d, 'px')
    st.py = dNum(d, 'py')
    st.pz = dNum(d, 'pz')
    st.yaw = dNum(d, 'yaw')
    st.cur = dStr(d, 'cur')
    var navId = dStr(d, 'nav')
    st.nav = {
      on: !!navId, poi: navId,
      x: dNum(d, 'navX'), z: dNum(d, 'navZ'),
      name: dStr(d, 'navName') || (navId && W.poiById(navId) ? W.poiById(navId).name : '')
    }
    if (st.nav.on && !st.nav.name) st.nav.name = '목표'
    var msg = dStr(d, 'msg')
    if (msg) toast(msg, dInt(d, 'msgOk') !== 0)
    st.lastStateAt = Date.now()
    var wantOpen = dInt(d, 'open') === 1
    if (wantOpen && mc && mc.player) {
      if (!(currentScreen && mc.screen === currentScreen)) openScreen()
    }
  }

  // ══════════════════════════════════════════════════════════════
  // 7) 그리기 — 바다 · 섬 · 마커 · 패널
  // ══════════════════════════════════════════════════════════════
  function drawSea(g) {
    var bands = 18
    var bh = DH / bands
    for (var i = 0; i < bands; i++) {
      fillRect(g, 0, Math.floor(i * bh), DW, Math.ceil(bh) + 1, mixColor(C.seaTop, C.seaBot, i / (bands - 1)))
    }
    // 미세한 물결 — 결정적 위치의 짧은 밝은 잔물결
    var n = 40
    for (var w = 0; w < n; w++) {
      var wx = (w * 137 + (w % 5) * 31) % (DW - 26) + 4
      var wy = 44 + ((w * 53 + (w % 3) * 17) % 190)
      var ww = 8 + (w % 4) * 5
      fillRect(g, wx, wy, ww, 1, w % 2 === 0 ? C.wave : C.wave2)
      if (w % 4 === 0) fillRect(g, wx + 6, wy + 2, ww, 1, C.wave2)
    }
  }

  function drawIslands(g) {
    var k = zoomFactor()
    var i, j
    for (i = 0; i < W.ISLANDS.length; i++) {
      var isl = W.ISLANDS[i]
      if (!islandVisible(isl)) continue
      var runs = islandRuns(isl)
      for (j = 0; j < runs.length; j++) {
        var rn = runs[j]
        var x0 = isl.mxc + rn.gx0 * CELL
        var y0 = isl.myc + rn.gy * CELL
        var sx = projectMapX(x0)
        var sy = projectMapY(y0)
        var w = (rn.gx1 - rn.gx0 + 1) * CELL * k
        var h = CELL * k
        var rx = Math.round(sx)
        var ry = Math.round(sy)
        var rw = Math.max(1, Math.round(sx + w) - rx)
        var rh = Math.max(1, Math.round(sy + h) - ry)
        fillRect(g, rx, ry, rw, rh, toneColor(isl, rn.tone))
      }
    }
  }

  function drawIslandLabels(g, font) {
    for (var i = 0; i < W.ISLANDS.length; i++) {
      var isl = W.ISLANDS[i]
      if (!islandVisible(isl)) continue
      var sx = projectMapX(isl.mxc)
      var sy = projectMapY(isl.myc + isl.mr + 3)
      if (sy > 236) sy = 236
      var un = isUnlocked(isl.id)
      var label = isl.short
      drawCenter(g, font, label, sx + 1, sy + 1, (0xAA0B2540 | 0), false)
      drawCenter(g, font, label, sx, sy, un ? C.white : (0xFFD5E4F3 | 0), false)
    }
  }

  function iconNameOf(poi) {
    if (poi.type === 'village') return isUnlocked(poi.island) ? 'houseOn' : 'houseDark'
    return POI_ICON[poi.type] || 'hunt'
  }

  function drawMarkers(g, font) {
    markerPool = []
    var i
    var shown = {}
    var order = []
    // 안 보이는 필터에서도 길 안내 목표는 표시
    var np = navPoi()
    for (i = 0; i < W.ISLANDS.length; i++) {
      var isl = W.ISLANDS[i]
      if (!islandVisible(isl)) continue
      for (var j = 0; j < isl.pois.length; j++) {
        var p = isl.pois[j]
        if (shown[p.id]) continue
        shown[p.id] = true
        order.push(p)
      }
    }
    if (np && !shown[np.id]) { order.push(np); shown[np.id] = true }
    // 그리기 순서: 사냥터·특수 → 포탈 → 마을(맨 위)
    var rank = function (p) { return p.type === 'village' ? 3 : (p.type === 'portal' ? 2 : 1) }
    order.sort(function (a, b) { return rank(a) - rank(b) })
    for (i = 0; i < order.length; i++) {
      var poi = order[i]
      var pos = poiPos(poi)
      var ix = Math.round(pos.x - 4.5)
      var iy = Math.round(pos.y - 4.5)
      var evil = poi.id === st.hoverPoi || poi.id === st.selPoi || (np && np.id === poi.id)
      // 해금된 마을 — 빛나는 후광
      if (poi.type === 'village' && isUnlocked(poi.island)) {
        fillRect(g, ix - 2, iy - 2, 13, 13, C.glow)
      }
      // 잠긴 마을 — 어두운 집 + 자물쇠
      drawIcon(g, iconNameOf(poi), ix, iy, 1)
      if (poi.type === 'village' && !isUnlocked(poi.island)) drawIcon(g, 'lock', ix + 2, iy + 3, 1)
      // 길 안내 대상 — 금색 깃발
      if (np && np.id === poi.id) {
        drawIcon(g, 'flag', ix - 1, iy - 10, 1)
      }
      // 선택·호버 테두리
      if (poi.id === st.selPoi || poi.id === st.hoverPoi) {
        boxBorder(g, ix - 1, iy - 1, 11, 11, C.border)
        boxBorder(g, ix, iy, 9, 9, C.goldHi)
      }
      markerPool.push({ poi: poi, x: ix, y: iy })
    }
  }

  function drawNavLine(g) {
    if (!st.nav.on) return
    var np = navPoi()
    if (!np) return
    var tx = projectMapX(np.mx), ty = projectMapY(np.my)
    if (st.dim !== W.DIM) return
    var pd = worldToDesign(st.px, st.pz)
    var px = projectMapX(pd.x), py = projectMapY(pd.y)
    var dx = tx - px, dy = ty - py
    var dist = Math.sqrt(dx * dx + dy * dy)
    if (dist < 3) return
    var steps = Math.min(60, Math.max(2, Math.floor(dist / 6)))
    for (var i = 1; i < steps; i += 2) {
      var f = i / steps
      fillRect(g, Math.round(px + dx * f), Math.round(py + dy * f), 2, 2, C.navLine)
    }
  }

  function drawPlayerPin(g, font) {
    if (st.dim !== W.DIM) return
    var pd = worldToDesign(st.px, st.pz)
    var sx = projectMapX(pd.x), sy = projectMapY(pd.y)
    if (sx < -10 || sx > DW + 10 || sy < -10 || sy > DH + 10) return
    // 핀 — 발끝이 현재 좌표를 가리키도록 아래로 4px 올림
    drawIcon(g, 'pin', Math.round(sx - 4.5), Math.round(sy - 8.5), 1)
    drawCenter(g, font, '나', sx + 1, sy + 3, (0xAA0B2540 | 0), false)
    drawCenter(g, font, '나', sx, sy + 2, C.white, false)
  }

  function drawButton(g, font, label, r, active, disabled, fontSizeHint) {
    var bg = active ? C.gold : C.cream
    var fg = active ? C.ink : C.ink
    if (disabled) { bg = C.disabled; fg = C.disabledTxt }
    fillRect(g, r.x, r.y, r.w, r.h, bg)
    boxBorder(g, r.x, r.y, r.w, r.h, active ? C.goldDk : C.border)
    fillRect(g, r.x + 1, r.y + 1, r.w - 2, 1, active ? C.goldHi : C.creamHi)
    drawCenter(g, font, label, r.x + r.w / 2, r.y + Math.round((r.h - 7) / 2), fg, false)
  }

  function drawTopBar(g, font) {
    // 탭
    drawButton(g, font, '지도', R.tabMap, st.tab === 'map', false)
    drawButton(g, font, '길 안내', R.tabNav, st.tab === 'nav', false)
    // 대륙 필터 (사진의 '동글 대륙' 버튼 자리)
    var fLabel = '▼ ' + (st.filter === 'all' ? '전체 대륙' : continentShort(st.filter))
    fillRect(g, R.filter.x, R.filter.y, R.filter.w, R.filter.h, C.cream)
    boxBorder(g, R.filter.x, R.filter.y, R.filter.w, R.filter.h, C.border)
    fillRect(g, R.filter.x + 1, R.filter.y + 1, R.filter.w - 2, 1, C.creamHi)
    drawStr(g, font, fitText(font, fLabel, R.filter.w - 8), R.filter.x + 5, R.filter.y + 4, C.ink, false)
    // 제목
    drawCenter(g, font, 'RRPG 대륙 지도', DW / 2 + 1, 10, (0xAA0B2540 | 0), false)
    drawCenter(g, font, 'RRPG 대륙 지도', DW / 2, 9, C.white, false)
    // 줌 · 닫기
    drawButton(g, font, '전체', R.zoomAll, false, false)
    drawButton(g, font, '-', R.zoomMinus, false, false)
    drawButton(g, font, '+', R.zoomPlus, false, false)
    drawButton(g, font, '✕', R.close, false, false)
  }

  function drawLegend(g, font) {
    var L = R.legend
    fillRect(g, L.x, L.y, L.w, L.h, C.legendBg)
    boxBorder(g, L.x, L.y, L.w, L.h, C.borderSoft)
    var x = L.x + 6
    var y = L.y + 4
    for (var i = 0; i < W.LEGEND.length; i++) {
      var item = W.LEGEND[i]
      var icon = LEGEND_ICON[item.id] || 'hunt'
      drawIcon(g, icon, x, y, 1)
      if (item.id === 'locked') drawIcon(g, 'lock', x + 2, y + 3, 1)
      drawStr(g, font, item.label, x + 11, y + 1, C.ink, false)
      x += 11 + strW(font, item.label) + 8
    }
    var hint = '휠: 확대/축소 · 드래그: 지도 이동 · 클릭: 선택 · 더블클릭: 마을 이동 · N: 지도'
    drawStr(g, font, fitText(font, hint, L.w - 14), L.x + 7, L.y + 16, C.inkSoft, false)
  }

  function typeLabelOf(poi) {
    var t = W.POI_TYPES[poi.type]
    return t ? t.label : poi.type
  }

  function drawTooltip(g, font, poi, mx, my) {
    var island = W.islandById(poi.island)
    var lines = []
    lines.push({ t: poi.name, c: C.ink })
    lines.push({ t: typeLabelOf(poi) + ' · ' + poi.lvText, c: C.inkSoft })
    var un = isUnlocked(poi.island)
    var stateTxt
    if (poi.type === 'village') stateTxt = un ? '해금됨 — 더블클릭으로 이동' : '잠김 — 포탈을 해금하면 열립니다'
    else stateTxt = un ? (island ? island.name + ' · 해금된 지역' : '해금된 지역') : '잠긴 지역 — ' + (island ? island.name : '') + ' 포탈 해금 필요'
    lines.push({ t: stateTxt, c: un ? C.green : C.red })
    var descLines = wrapText(font, poi.desc || '', 158, 2)
    for (var d = 0; d < descLines.length; d++) lines.push({ t: descLines[d], c: C.inkSoft })
    var w = 120
    for (var i = 0; i < lines.length; i++) {
      var lw = strW(font, lines[i].t) + 12
      if (lw > w) w = lw
    }
    if (w > 190) w = 190
    var h = 6 + lines.length * 10 + 2
    var tx = Math.round(mx + 10), ty = Math.round(my + 8)
    if (tx + w > DW - 4) tx = Math.round(mx - w - 8)
    if (ty + h > R.legend.y - 2) ty = Math.round(my - h - 6)
    if (tx < 4) tx = 4
    if (ty < 44) ty = 44
    fillRect(g, tx, ty, w, h, (0xF7F7F2E4 | 0))
    boxBorder(g, tx, ty, w, h, C.border)
    fillRect(g, tx + 1, ty + 1, w - 2, 1, C.creamHi)
    for (var j = 0; j < lines.length; j++) {
      var txt = lines[j].t
      if (strW(font, txt) > w - 8) txt = fitText(font, txt, w - 8)
      drawStr(g, font, txt, tx + 5, ty + 5 + j * 10, lines[j].c, false)
    }
  }

  function drawSelPanel(g, font) {
    var poi = st.selPoi ? W.poiById(st.selPoi) : null
    if (!poi) return
    var P = R.selPanel
    fillRect(g, P.x, P.y, P.w, P.h, (0xF7F7F2E4 | 0))
    boxBorder(g, P.x, P.y, P.w, P.h, C.border)
    fillRect(g, P.x + 1, P.y + 1, P.w - 2, 1, C.creamHi)
    drawIcon(g, iconNameOf(poi), P.x + 5, P.y + 3, 1)
    if (poi.type === 'village' && !isUnlocked(poi.island)) drawIcon(g, 'lock', P.x + 7, P.y + 6, 1)
    drawStr(g, font, fitText(font, poi.name, 104), P.x + 17, P.y + 5, C.ink, false)
    drawStr(g, font, typeLabelOf(poi) + ' · ' + poi.lvText, P.x + P.w - 6 - strW(font, typeLabelOf(poi) + ' · ' + poi.lvText), P.y + 5, C.inkSoft, false)
    // [이동하기] — 마을 전용, 해금된 마을만 활성
    if (poi.type === 'village') {
      var canWarp = isUnlocked(poi.island)
      drawButton(g, font, canWarp ? '이동하기' : '잠김', R.selWarp, canWarp, !canWarp)
      pool.push({ kind: 'sel_warp', r: R.selWarp, id: poi.id, disabled: !canWarp })
    } else {
      drawButton(g, font, '마을만 이동', R.selWarp, false, true)
      pool.push({ kind: 'sel_warp', r: R.selWarp, id: poi.id, disabled: true })
    }
    var canNav = isUnlocked(poi.island)
    drawButton(g, font, '길 안내', R.selNav, canNav, !canNav)
    pool.push({ kind: 'sel_nav', r: R.selNav, id: poi.id, disabled: !canNav })
    drawButton(g, font, '닫기', R.selCancel, false, false)
    pool.push({ kind: 'sel_cancel', r: R.selCancel, id: poi.id, disabled: false })
  }

  function unlockedPoiList() {
    var out = []
    for (var i = 0; i < W.ISLANDS.length; i++) {
      var isl = W.ISLANDS[i]
      if (!isUnlocked(isl.id)) continue
      for (var j = 0; j < isl.pois.length; j++) out.push(isl.pois[j])
    }
    return out
  }

  function drawNavPanel(g, font) {
    var P = R.navPanel
    fillRect(g, P.x, P.y, P.w, P.h, (0xF7F7F2E4 | 0))
    boxBorder(g, P.x, P.y, P.w, P.h, C.border)
    fillRect(g, P.x + 1, P.y + 1, P.w - 2, 1, C.creamHi)
    drawStr(g, font, '길 안내', P.x + 8, P.y + 6, C.ink, false)
    if (st.nav.on) {
      var tx = st.nav.x, tz = st.nav.z
      var dirTxt = 'RRPG 차원에서만 방향이 표시돼요'
      if (st.dim === W.DIM) {
        var dx = tx - st.px, dz = tz - st.pz
        var dist = Math.round(Math.sqrt(dx * dx + dz * dz))
        var deg = Math.atan2(dx, -dz) * 180 / Math.PI
        if (deg < 0) deg += 360
        var dirs = ['북쪽', '북동쪽', '동쪽', '남동쪽', '남쪽', '남서쪽', '서쪽', '북서쪽']
        dirTxt = dirs[Math.round(deg / 45) % 8] + ' ' + dist + 'm'
      }
      drawStr(g, font, fitText(font, '목표: ' + st.nav.name, P.w - 94), P.x + 8, P.y + 18, C.goldDk, false)
      drawStr(g, font, fitText(font, dirTxt, P.w - 16), P.x + 8, P.y + 28, C.inkSoft, false)
      drawButton(g, font, '중지', R.navStop, false, false)
      pool.push({ kind: 'nav_stop', r: R.navStop, id: '', disabled: false })
    } else {
      drawStr(g, font, '목표를 고르면 나침반(액션바)으로 안내해요', P.x + 8, P.y + 18, C.inkSoft, false)
    }
    // 구분선
    fillRect(g, P.x + 6, P.y + 38, P.w - 12, 1, C.borderSoft)
    drawStr(g, font, '해금된 지역의 목표', P.x + 8, P.y + 44, C.ink, false)
    var list = unlockedPoiList()
    var L = R.navList
    var maxScroll = Math.max(0, list.length - L.rows)
    if (st.navScroll > maxScroll) st.navScroll = maxScroll
    if (st.navScroll < 0) st.navScroll = 0
    var shown = 0
    for (var i = st.navScroll; i < list.length && shown < L.rows; i++) {
      var poi = list[i]
      var ry = L.y + shown * L.rowH
      var isSel = poi.id === st.selPoi || (st.nav.on && st.nav.poi === poi.id)
      if (isSel) fillRect(g, L.x, ry, L.w, L.rowH - 1, C.gold)
      var ic = iconNameOf(poi)
      drawIcon(g, ic, L.x + 3, ry + 1, 1)
      if (poi.type === 'village' && !isUnlocked(poi.island)) drawIcon(g, 'lock', L.x + 5, ry + 4, 1)
      var line = '[' + typeLabelOf(poi) + '] ' + poi.name + ' · ' + poi.lvText
      drawStr(g, font, fitText(font, line, L.w - 18), L.x + 15, ry + 2, C.ink, false)
      pool.push({ kind: 'navrow', r: { x: L.x, y: ry, w: L.w, h: L.rowH - 1 }, id: poi.id, disabled: false })
      shown++
    }
    if (list.length > L.rows) {
      var sbH = Math.max(10, Math.round(L.h * L.rows / list.length))
      var sbY = L.y + Math.round((L.h - sbH) * (st.navScroll / maxScroll))
      fillRect(g, L.x + L.w + 2, sbY, 2, sbH, C.borderSoft)
    }
  }

  function drawToast(g, font) {
    if (!st.msg) return
    if (Date.now() - st.msgAt > 4000) return
    var w = Math.min(DW - 16, strW(font, st.msg) + 16)
    var x = Math.round((DW - w) / 2)
    var y = 46
    fillRect(g, x, y, w, 15, C.toastBg)
    boxBorder(g, x, y, w, 15, st.msgOk ? C.greenHi : C.redHi)
    drawStr(g, font, fitText(font, st.msg, w - 10), x + 6, y + 4, st.msgOk ? C.toastGood : C.toastBad, false)
  }

  function drawAll(g, font, mx, my) {
    pool = []
    drawSea(g)
    drawIslands(g)
    drawIslandLabels(g, font)
    drawNavLine(g)
    drawMarkers(g, font)
    drawPlayerPin(g, font)
    // 상단 버튼 풀
    pool.push({ kind: 'tab_map', r: R.tabMap, id: '', disabled: false })
    pool.push({ kind: 'tab_nav', r: R.tabNav, id: '', disabled: false })
    pool.push({ kind: 'filter', r: R.filter, id: '', disabled: false })
    pool.push({ kind: 'zoom_all', r: R.zoomAll, id: '', disabled: false })
    pool.push({ kind: 'zoom_minus', r: R.zoomMinus, id: '', disabled: false })
    pool.push({ kind: 'zoom_plus', r: R.zoomPlus, id: '', disabled: false })
    pool.push({ kind: 'close', r: R.close, id: '', disabled: false })
    drawTopBar(g, font)
    // 탭 패널
    if (st.tab === 'nav') drawNavPanel(g, font)
    // 선택 패널
    drawSelPanel(g, font)
    // 범례
    drawLegend(g, font)
    // 범례 위로 떠 있는 툴팁 (네비 패널이 열려 있으면 툴팁은 숨김)
    if (st.tab === 'map' && st.hoverPoi) {
      var hp = W.poiById(st.hoverPoi)
      if (hp) drawTooltip(g, font, hp, mx, my)
    }
    drawToast(g, font)
  }

  // ══════════════════════════════════════════════════════════════
  // 8) 입력
  // ══════════════════════════════════════════════════════════════
  function layoutOf(w, h) {
    var k = Math.min(w / DW, h / DH)
    if (!(k > 0)) k = 1
    return { k: k, ox: (w - DW * k) / 2, oy: (h - DH * k) / 2 }
  }
  function hit(x, y, r) { return x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h }
  function markerAt(vx, vy) {
    for (var i = markerPool.length - 1; i >= 0; i--) {
      var m = markerPool[i]
      if (vx >= m.x - 1 && vx <= m.x + 10 && vy >= m.y - 1 && vy <= m.y + 10) return m.poi
    }
    return null
  }
  function setZoom(idx) {
    if (idx < 0) idx = 0
    if (idx > ZOOMS.length - 1) idx = ZOOMS.length - 1
    st.zoom = idx
    notify('click')
  }
  function doWarp(poi) {
    if (!poi) return
    if (poi.type !== 'village') { toast('마을만 빠른 이동할 수 있어요.', false); return }
    if (!isUnlocked(poi.island)) { toast('아직 잠긴 마을이에요. 포탈을 먼저 해금하세요.', false); return }
    sendAct({ act: 'warp', island: poi.island })
    notify('click')
    closeScreen()
  }
  function doNav(poi) {
    if (!poi) return
    if (!isUnlocked(poi.island)) { toast('잠긴 지역은 길 안내를 시작할 수 없어요.', false); return }
    sendAct({ act: 'nav', poi: poi.id })
    notify('click')
    closeScreen()
  }
  function clickMarker(poi) {
    if (!poi) return
    var now = Date.now()
    var dbl = st.lastClick.poi === poi.id && (now - st.lastClick.at) <= 450
    if (dbl) {
      st.lastClick = { poi: '', at: 0 }
      if (poi.type === 'village' && isUnlocked(poi.island)) { doWarp(poi); return }
    } else {
      st.lastClick = { poi: poi.id, at: now }
    }
    st.selPoi = poi.id
    notify('click')
  }
  function handlePool(kind, id) {
    if (kind === 'tab_map') { st.tab = 'map'; notify('click'); return true }
    if (kind === 'tab_nav') { st.tab = 'nav'; notify('click'); return true }
    if (kind === 'filter') { cycleFilter(); return true }
    if (kind === 'zoom_all') { st.filter = 'all'; applyFilterView(); notify('click'); return true }
    if (kind === 'zoom_minus') { if (st.zoom <= 0) { notify('click'); return true } setZoom(st.zoom - 1); return true }
    if (kind === 'zoom_plus') { if (st.zoom >= ZOOMS.length - 1) { notify('click'); return true } setZoom(st.zoom + 1); return true }
    if (kind === 'close') { closeScreen(); return true }
    if (kind === 'sel_warp') { doWarp(W.poiById(id)); return true }
    if (kind === 'sel_nav') { doNav(W.poiById(id)); return true }
    if (kind === 'sel_cancel') { st.selPoi = ''; notify('click'); return true }
    if (kind === 'nav_stop') { sendAct({ act: 'nav_stop' }); notify('click'); return true }
    if (kind === 'navrow') { doNav(W.poiById(id)); return true }
    return false
  }
  function onMouseClicked(mx, my, button) {
    var L = layoutOf(this.width, this.height)
    var vx = (mx - L.ox) / L.k
    var vy = (my - L.oy) / L.k
    var i
    // 버튼 풀 (뒤에 그려진 것 = 위에 있는 것)
    for (i = pool.length - 1; i >= 0; i--) {
      var p = pool[i]
      if (!hit(vx, vy, p.r)) continue
      var dis = p.disabled
      if (p.kind === 'zoom_minus' || p.kind === 'zoom_plus') dis = false
      if (dis) {
        if (p.kind === 'sel_nav') toast('잠긴 지역은 길 안내를 시작할 수 없어요.', false)
        else if (p.kind === 'sel_warp') toast('아직 잠긴 마을이에요. 포탈을 먼저 해금하세요.', false)
        notify('click')
        return true
      }
      if (handlePool(p.kind, p.id)) return true
      return true
    }
    if (st.tab === 'nav') return true
    // 마커
    var mk = markerAt(vx, vy)
    if (mk) { clickMarker(mk); return true }
    // 빈 바다 — 선택 해제 + 드래그 시작
    st.drag = { on: true, moved: false, lx: vx, ly: vy, sx: mx, sy: my }
    if (button === 0) st.selPoi = ''
    return true
  }
  function onMouseDragged(mx, my, button, dx, dy) {
    if (!st.drag || !st.drag.on) return false
    var L = layoutOf(this.width, this.height)
    var vx = (mx - L.ox) / L.k
    var vy = (my - L.oy) / L.k
    var k = zoomFactor()
    var ddx = (vx - st.drag.lx) / k
    var ddy = (vy - st.drag.ly) / k
    if (Math.abs(mx - st.drag.sx) + Math.abs(my - st.drag.sy) > 2) st.drag.moved = true
    st.camX0 -= ddx
    st.camY0 -= ddy
    // 너무 멀리 못 나가게
    st.camX0 = Math.max(S.CX - 900, Math.min(S.CX + 900, st.camX0))
    st.camY0 = Math.max(S.CY - 500, Math.min(S.CY + 500, st.camY0))
    st.drag.lx = vx
    st.drag.ly = vy
    return true
  }
  function onMouseReleased(mx, my, button) {
    if (st.drag && st.drag.on) { st.drag.on = false; return true }
    return false
  }
  function onMouseScrolled(mx, my, sx, sy) {
    var L = layoutOf(this.width, this.height)
    var vx = (mx - L.ox) / L.k
    var vy = (my - L.oy) / L.k
    if (st.tab === 'nav' && hit(vx, vy, R.navPanel)) {
      st.navScroll += (sy < 0 ? 1 : -1)
      if (st.navScroll < 0) st.navScroll = 0
      return true
    }
    if (vy >= R.legend.y) return false
    if (sy > 0) setZoom(st.zoom + 1)
    else if (sy < 0) setZoom(st.zoom - 1)
    return true
  }
  function onKeyPressed(key, sc, mods) {
    if (key === 256) { closeScreen(); return true }           // ESC
    if (key === 78) { closeScreen(); return true }            // N — 다시 눌러 닫기
    if (key === 61 || key === 334) { setZoom(st.zoom + 1); return true }
    if (key === 45 || key === 333) { setZoom(st.zoom - 1); return true }
    return false
  }

  // ══════════════════════════════════════════════════════════════
  // 9) 화면 열기/닫기
  // ══════════════════════════════════════════════════════════════
  function makeScreen() {
    // 1.21.1 Screen 생성자는 Screen(Component) 하나 — 세 번째 인자 제목 컴포넌트가 반드시 필요하다
    return new JavaAdapter(McScreen, {
      init: function () { this.super$init() },
      render: function (g, mx, my, pt) {
        try { this.super$renderBackground(g, mx, my, pt) } catch (e0) {}
        var L = layoutOf(this.width, this.height)
        var vmx = (mx - L.ox) / L.k
        var vmy = (my - L.oy) / L.k
        try {
          g.pose().pushPose()
          g.pose().translate(L.ox, L.oy, 0)
          if (L.k !== 1) g.pose().scale(L.k, L.k, 1)
        } catch (eP) {}
        // 호버 마커 갱신
        try { st.hoverPoi = st.tab === 'map' ? (markerAt(vmx, vmy) ? markerAt(vmx, vmy).id : '') : '' } catch (eH) { st.hoverPoi = '' }
        try {
          var font = null
          try { font = this.font } catch (eF) { font = null }
          if (!font) try { font = mc.font } catch (eF2) { font = null }
          drawAll(g, font, vmx, vmy)
        } catch (eD) {
          console.error(logTag + '그리기 오류: ' + eD)
        }
        try { g.pose().popPose() } catch (ePop) {}
      },
      mouseClicked: function (mx, my, button) {
        try { if (this.super$mouseClicked(mx, my, button)) return true } catch (eS) {}
        try { return onMouseClicked.call(this, mx, my, button) } catch (e1) { console.error(logTag + '클릭 오류: ' + e1); return false }
      },
      mouseDragged: function (mx, my, button, dx, dy) {
        try { return onMouseDragged.call(this, mx, my, button, dx, dy) } catch (e2) { return false }
      },
      mouseReleased: function (mx, my, button) {
        try { return onMouseReleased.call(this, mx, my, button) } catch (e3) { return false }
      },
      mouseScrolled: function (mx, my, sx, sy) {
        try { return onMouseScrolled.call(this, mx, my, sx, sy) } catch (e4) { return false }
      },
      keyPressed: function (key, sc, mods) {
        try { if (this.super$keyPressed(key, sc, mods)) return true } catch (e5) {}
        try { return onKeyPressed.call(this, key, sc, mods) } catch (e6) { return false }
      },
      isPauseScreen: function () { return false },
      onClose: function () {
        currentScreen = null
        try { this.super$onClose() } catch (eC) { try { mc.setScreen(null) } catch (eC2) {} }
      },
      removed: function () {
        if (currentScreen === this) currentScreen = null
      }
    }, Text.of('RRPG 대륙 지도'))
  }
  function openScreen() {
    if (!st.have) {
      st.unlocked = st.unlocked || { starter: true }
    }
    var scr = makeScreen()
    currentScreen = scr
    st.openedAt = Date.now()
    hb.screen = null
    try { mc.setScreen(scr) } catch (e) {
      console.error(logTag + '화면 열기 실패: ' + e)
      currentScreen = null
    }
  }
  function closeScreen() {
    try { mc.setScreen(null) } catch (e) {}
    currentScreen = null
  }
  function requestOpen() {
    sendAct({ act: 'open' })
    if (!(currentScreen && mc.screen === currentScreen)) openScreen()
  }

  // ══════════════════════════════════════════════════════════════
  // 10) 서버 상태 수신
  // ══════════════════════════════════════════════════════════════
  NetworkEvents.dataReceived('rrpg:map_state', function (event) {
    try {
      var d = null
      try { d = event.data } catch (eD) { d = null }
      applyState(d)
    } catch (e) { console.error(logTag + '상태 처리 오류: ' + e) }
  })

  // ══════════════════════════════════════════════════════════════
  // 11) N 단축키 — GLFW 78 직접 판정 (M/Xaero 월드맵 · FTB 키매핑과 겹치지 않는다)
  // ══════════════════════════════════════════════════════════════
  var N_GLFW_KEY = 78
  var F3_GLFW_KEY = 292
  function glfwKeyDown(code) {
    if (!McInputConstants) return false
    try {
      var h = mc.getWindow().getWindow()
      return !!McInputConstants.isKeyDown(h, code)
    } catch (e) { return false }
  }
  function canOpenByN() {
    if (!mc || !mc.player) return false
    var scr = null
    try { scr = mc.screen } catch (e0) { scr = null }
    if (scr) return false
    if (glfwKeyDown(F3_GLFW_KEY)) return false
    return true
  }
  function openByN() {
    try {
      if (currentScreen && mc.screen === currentScreen) return
      requestOpen()
      console.info(logTag + 'N 키 → RRPG 대륙 지도 열기')
    } catch (eT) {
      if (!errLogged) { errLogged = true; console.error(logTag + 'N 키 처리 실패: ' + eT) }
    }
  }
  try {
    NativeEvents.onEvent('net.neoforged.neoforge.client.event.InputEvent$Key', function (event) {
      try {
        var key = 0, action = 0
        try { key = Number(event.getKey()) } catch (eK) { key = 0 }
        try { action = Number(event.getAction()) } catch (eA) { action = 0 }
        if (key !== N_GLFW_KEY) return
        if (action !== 1) return
        if (!canOpenByN()) return
        openByN()
      } catch (eI) {
        if (!errLogged) { errLogged = true; console.error(logTag + 'N 키 이벤트 처리 실패: ' + eI) }
      }
    })
  } catch (eRegN) {
    console.error(logTag + 'InputEvent$Key 등록 실패: ' + eRegN)
  }
  try {
    ClientEvents.tick(function (event) {
      var down = glfwKeyDown(N_GLFW_KEY)
      if (down && !tPoll.down) {
        tPoll.down = true
        if (canOpenByN()) openByN()
        return
      }
      if (!down) tPoll.down = false
    })
  } catch (ePoll) {
    console.error(logTag + 'N 키 tick 감시 등록 실패: ' + ePoll)
  }

  // ══════════════════════════════════════════════════════════════
  // 12) 상태 갱신 감시 — 화면이 열려 있으면 2.5초마다 refresh
  // ══════════════════════════════════════════════════════════════
  try {
    ClientEvents.tick(function (event) {
      if (!currentScreen) { hb.screen = null; return }
      var cur = null
      try { cur = mc.screen } catch (eA) { cur = null }
      if (cur !== currentScreen) { hb.screen = null; return }
      var now = Date.now()
      if (hb.screen !== cur) {
        hb.screen = cur
        hb.openedAt = now
        hb.lastSent = 0
      }
      if ((now - st.lastStateAt) >= 2500 && (now - hb.lastSent) >= 2000) {
        hb.lastSent = now
        sendAct({ act: 'refresh' })
      }
    })
  } catch (eHb) {
    console.error(logTag + 'tick 응답 감시 등록 실패: ' + eHb)
  }

  // 클라 다리 (다른 스크립트·QA 용)
  W.cli.open = requestOpen
  W.cli.close = closeScreen
  W.cli.state = function () { return st }

  console.info(logTag + '클라 v1 준비 완료 (N 단축키 · /대륙지도 · 파스텔 바다 · 9개 섬 실루엣 · 마커 12종 · 툴팁 · 워프 · 길 안내)')
})()
