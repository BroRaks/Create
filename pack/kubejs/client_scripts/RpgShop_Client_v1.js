// kubejs/client_scripts/RpgShop_Client_v1.js
// 🏪 RRPG 전용 상인 상점 — 클라이언트 UI (v1 · 2026-12-24)
//   필요: startup_scripts/RpgShop_Shared_v1.js · server_scripts/RpgShop_Server_v1.js
//
// ── 무엇을 하나 ────────────────────────────────────────────────────
//   모험가 마을 상인 3명(무기 · 갑옷 · 잡화)의 **RRPG 전용 상점 창** — 생활 상점(Shop_Client_v21)과 완전히 분리.
//   베이지 & 올리브 RPG 카드 톤 통일 (대장장이 대화 카드 · 능력치 창과 같은 팔레트).
//
//   · 설계 420 × 240 · 화면에 맞게 통째로 스케일 (최대 2.0배)
//   · 헤더: 초상 없는 올리브 바 — 상점 아이콘 + 제목('무기 상인') + 'RRPG 전용 · 직업 무기' + [✕]
//   · 탭: 무기/갑옷 = 직업 탭(전체·전사·도적·궁수·법사) · 갑옷은 부위 필터(전체·투구·갑옷·바지·신발) 한 줄 더
//         잡화 = 전체 · 포션 · 초기화권
//   · 격자: 카드 4열 × 3행 (96×45) — 아이콘 + 이름 + 가격 + [구매] 버튼 · 부족하면 빨간색 [잔액 부족]
//           마우스 휠로 스크롤 (오른쪽 얇은 스크롤바 · 탭 줄 오른쪽 '1 / 5' 페이지 표시)
//   · 호버 툴팁: 이름 · 전용 직업/레벨 · 능력치(공격력·공격 속도 / 방어력 / 회복량·쿨타임) · 설명 · 가격 · 잔액 여부
//   · 하단 바: 🪙 보유 골드(원) 실시간 표시 · 잡화는 수량 [1][5][10] 선택 · 오른쪽 결과/안내 문구
//   · 구매: 클라 → 서버 'rpgshop:buy' { id, qty } · 서버 'rpgshop:sync' 로 잔액·결과 갱신
//   · 닫기: ESC · E · [✕] (바깥 클릭으로는 닫지 않는다 — 실수 방지)
//
//   Rhino 규칙: var 만 · 화살표/템플릿 금지 · 블록 안 var 금지 · global 새 키 대입 없음.
(function () {
  'use strict'

  var TAG = '[RRPG상점UI] '
  var CORE = (typeof global !== 'undefined' && global) ? global.RpgShop : null
  if (!CORE) {
    console.error(TAG + 'kubejs/startup_scripts/RpgShop_Shared_v1.js 가 없습니다. 파일을 넣고 게임을 "재시작"하세요.')
    return
  }
  var CH = CORE.CH

  var McMinecraft = null
  var mc = null
  try { McMinecraft = Java.loadClass('net.minecraft.client.Minecraft'); mc = McMinecraft.getInstance() } catch (e0) { mc = null }
  if (!mc) { console.error(TAG + 'Minecraft 인스턴스를 얻지 못했습니다.'); return }
  var McScreen = null
  try { McScreen = Java.loadClass('net.minecraft.client.gui.screens.Screen') } catch (e1) { McScreen = null }
  if (!McScreen) { console.error(TAG + 'Screen 클래스를 읽지 못했습니다.'); return }
  var McSoundEvents = null
  try { McSoundEvents = Java.loadClass('net.minecraft.sounds.SoundEvents') } catch (e2) { McSoundEvents = null }
  var McSimpleSound = null
  try { McSimpleSound = Java.loadClass('net.minecraft.client.resources.sounds.SimpleSoundInstance') } catch (e3) { McSimpleSound = null }

  // ══════════════════════════════════════════════════════════════
  // 0. 디자인 크기 · 팔레트 (베이지 & 올리브 — 다른 화면과 같은 값)
  // ══════════════════════════════════════════════════════════════
  var W = 420
  var H = 240
  var HDR_H = 26
  var COLS = 4
  var ROWS = 3
  var CARD_W = 96
  var CARD_H = 45
  var CARD_GX = 5
  var CARD_GY = 4
  var GRID_X = 10
  var BAR_Y = H - 32
  var BAR_H = 24

  var C = {
    ink: (0xFF2E2A22 | 0), inkSoft: (0xFF57503F | 0), inkFaint: (0xFF7A7260 | 0),
    cream: (0xFFFFF6E0 | 0), creamDim: (0xFFE7DCBC | 0), sageLight: (0xFFCDE6B6 | 0),
    paperHi: (0xFFD9CFBB | 0), paper: (0xFFD0C5AF | 0), paperDk: (0xFFB6AA92 | 0), paperEdge: (0xFF6E6654 | 0),
    card: (0xFFCFC4AE | 0), cardHover: (0xFFE6DCC4 | 0), plate: (0xFFB9AE97 | 0), plateEdge: (0xFF8C836E | 0),
    edge: (0xFF4A4232 | 0), edgeSoft: (0xFF7A715C | 0),
    olive: (0xFF506B3E | 0), oliveHi: (0xFF6C7848 | 0), oliveDk: (0xFF33462A | 0), oliveLt: (0xFF92B27A | 0),
    gold: (0xFFE7C65A | 0), goldDk: (0xFF7A5A12 | 0), goldPale: (0xFFF3E6BC | 0),
    red: (0xFFA1453C | 0), redDk: (0xFF6E2C26 | 0), redSoft: (0xFFF6DAD5 | 0),
    blue: (0xFF2B5A8C | 0), green: (0xFF2F6B3A | 0), amber: (0xFF8A5A12 | 0),
    white: (0xFFFFFFFF | 0), offwhite: (0xFFF6EEDC | 0), shadow: (0x55000000 | 0)
  }
  function rarityCol(r) {
    if (r === 'uncommon') return C.green
    if (r === 'rare') return C.blue
    if (r === 'epic') return C.amber
    return C.ink
  }

  var st = {
    open: false, shop: 'weapon', tab: 'all', part: 'all', qty: 1, scroll: 0,
    hoverId: '', hoverClose: false, hoverTab: '',
    balance: 0, status: '', statusOk: true, hasStatus: false
  }
  var currentScreen = null
  var clickPool = []
  var itemCache = {}
  var detailCache = {}
  var LAY = { k: 1, ox: 0, oy: 0 }

  // ══════════════════════════════════════════════════════════════
  // 1. 그리기 기본 (TownNpc_Client · BossDungeon_Client 와 같은 방식)
  // ══════════════════════════════════════════════════════════════
  function fillRect(g, x, y, w, h, col) {
    if (w <= 0 || h <= 0) return
    try { g.fill(Math.round(x), Math.round(y), Math.round(x + w), Math.round(y + h), (col | 0)) } catch (e) {}
  }
  function boxBorder(g, x, y, w, h, col) {
    fillRect(g, x, y, w, 1, col)
    fillRect(g, x, y + h - 1, w, 1, col)
    fillRect(g, x, y, 1, h, col)
    fillRect(g, x + w - 1, y, 1, h, col)
  }
  function roundRect(g, x, y, w, h, r, body, edge) {
    if (w <= 0 || h <= 0) return
    if (r > Math.floor(w / 2)) r = Math.floor(w / 2)
    if (r > Math.floor(h / 2)) r = Math.floor(h / 2)
    if (r < 1) r = 1
    fillRect(g, x + r, y, w - r * 2, h, body)
    fillRect(g, x, y + r, r, h - r * 2, body)
    fillRect(g, x + w - r, y + r, r, h - r * 2, body)
    fillRect(g, x + 1, y + 1, r - 1, 1, body)
    fillRect(g, x + w - r, y + 1, r - 1, 1, body)
    fillRect(g, x + 1, y + h - 2, r - 1, 1, body)
    fillRect(g, x + w - r, y + h - 2, r - 1, 1, body)
    if (edge === undefined || edge === null) return
    fillRect(g, x + r, y, w - r * 2, 1, edge)
    fillRect(g, x + r, y + h - 1, w - r * 2, 1, edge)
    fillRect(g, x, y + r, 1, h - r * 2, edge)
    fillRect(g, x + w - 1, y + r, 1, h - r * 2, edge)
    fillRect(g, x + 1, y + 1, r - 1, 1, edge)
    fillRect(g, x + w - r, y + 1, r - 1, 1, edge)
    fillRect(g, x + 1, y + h - 2, r - 1, 1, edge)
    fillRect(g, x + w - r, y + h - 2, r - 1, 1, edge)
    fillRect(g, x + 1, y + 1, 1, r - 1, edge)
    fillRect(g, x + w - 2, y + 1, 1, r - 1, edge)
    fillRect(g, x + 1, y + h - r, 1, r - 1, edge)
    fillRect(g, x + w - 2, y + h - r, 1, r - 1, edge)
  }
  // 세로 그라데이션 (위 c0 → 아래 c1)
  function vgrad(g, x, y, w, h, c0, c1) {
    for (var i = 0; i < h; i++) {
      var t = h <= 1 ? 0 : i / (h - 1)
      var r = Math.round(((c0 >> 16) & 255) * (1 - t) + ((c1 >> 16) & 255) * t)
      var gg = Math.round(((c0 >> 8) & 255) * (1 - t) + ((c1 >> 8) & 255) * t)
      var b = Math.round((c0 & 255) * (1 - t) + (c1 & 255) * t)
      fillRect(g, x, y + i, w, 1, (0xFF000000 | (r << 16) | (gg << 8) | b) | 0)
    }
  }
  var DRAW_STR_SIG = 'drawString(net.minecraft.client.gui.Font,java.lang.String,int,int,int,boolean)'
  function drawStr(g, font, text, x, y, color, shadow) {
    var s = String(text === undefined || text === null ? '' : text)
    if (!s) return
    var x0 = Math.round(x), y0 = Math.round(y), c = (color | 0), sh = !!shadow
    try {
      if (typeof g[DRAW_STR_SIG] === 'function') { g[DRAW_STR_SIG](font, s, x0, y0, c, sh); return }
    } catch (e1) {}
    try { g.drawString(font, s, x0, y0, c, sh); return } catch (e2) {}
    try { g.drawString(font, s, x0, y0, c) } catch (e3) {}
  }
  function drawStrScaled(g, font, text, x, y, sc, color, shadow) {
    var s = Number(sc)
    if (!s || s === 1) { drawStr(g, font, text, x, y, color, shadow); return }
    try {
      g.pose().pushPose()
      g.pose().translate(Math.round(x), Math.round(y), 0)
      g.pose().scale(s, s, 1)
      drawStr(g, font, text, 0, 0, color, shadow)
      g.pose().popPose()
    } catch (e) { drawStr(g, font, text, x, y, color, shadow) }
  }
  var widthCache = {}
  var widthFont = null
  function textW(font, text, sc) {
    var s = String(text === undefined || text === null ? '' : text)
    if (!s) return 0
    if (widthFont !== font) { widthCache = {}; widthFont = font }
    var w = widthCache[s]
    if (w === undefined) {
      try { w = Number(font.width(s)) || 0 } catch (e) { w = s.length * 6 }
      widthCache[s] = w
    }
    return w * (sc || 1)
  }
  function drawCenter(g, font, text, cx, y, sc, color, shadow) {
    drawStrScaled(g, font, text, cx - textW(font, text, sc) / 2, y, sc, color, shadow)
  }
  function fit(font, text, maxW) {
    var s = String(text === undefined || text === null ? '' : text)
    if (textW(font, s) <= maxW) return s
    var out = s
    while (out.length > 1 && textW(font, out + '…') > maxW) out = out.substring(0, out.length - 1)
    return out + '…'
  }
  function hit(mx, my, x, y, w, h) {
    return mx >= x && mx < x + w && my >= y && my < y + h
  }
  function sound(name, pitch) {
    try {
      var ev = McSoundEvents ? McSoundEvents[name] : null
      if (ev && typeof ev.value === 'function') ev = ev.value()
      if (!ev) return
      mc.getSoundManager().play(McSimpleSound.forUI(ev, pitch || 1.0))
    } catch (e) {}
  }
  function stackOf(id) {
    if (itemCache[id] !== undefined) return itemCache[id]
    var stk = null
    try { stk = Item.of(String(id)) } catch (e) { stk = null }
    if (stk && typeof stk.isEmpty === 'function') {
      try { if (stk.isEmpty()) stk = null } catch (e2) {}
    }
    itemCache[id] = stk
    return stk
  }
  function drawItemScaled(g, id, cx, cy, scale) {
    var stk = stackOf(id)
    if (!stk) return
    var half = 8 * scale
    var pushed = false
    try {
      g.pose().pushPose()
      pushed = true
      g.pose().translate(cx - half, cy - half, 0)
      g.pose().scale(scale, scale, 1)
      g.renderItem(stk, 0, 0)
    } catch (e) {
    } finally {
      if (pushed) { try { g.pose().popPose() } catch (e2) {} }
    }
  }
  // 동전 픽셀 (16×16 · 황동) — 텍스처 없이 어디서나 선명
  var COIN_MAP = [
    '.....dddddd.....',
    '...ddlllllldd...',
    '..dlhhhhgggbd...',
    '..dlhggggggbd...',
    '.dlhggwwwwggbd..',
    '.dlggwggggwgbd..',
    '.dlggwggggwgbd..',
    '.dlggwwwwgggbd..',
    '.dlgggwwwgggbd..',
    '.dlggggwggggbd..',
    '.dlgwwwwwwggbd..',
    '..dlggggggbd....',
    '..dlgggggbbd....',
    '...ddbbbbdd.....',
    '.....dddd.......',
    '................'
  ]
  var COIN_PAL = {
    d: (0xFF4A3E2C | 0), b: (0xFF6E5329 | 0), g: (0xFFC9A23E | 0), l: (0xFFE7C65A | 0),
    h: (0xFFF7E9B0 | 0), w: (0xFF6B4A0C | 0)
  }
  function drawCoin(g, x, y) {
    var xx = Math.round(x), yy = Math.round(y)
    for (var row = 0; row < COIN_MAP.length; row++) {
      var line = COIN_MAP[row]
      for (var col = 0; col < line.length; col++) {
        var c = COIN_PAL[line.charAt(col)]
        if (c !== undefined) fillRect(g, xx + col, yy + row, 1, 1, c)
      }
    }
  }
  function wrap(font, text, maxW) {
    var out = []
    var paras = String(text === undefined || text === null ? '' : text).split('\n')
    for (var p = 0; p < paras.length; p++) {
      var s = paras[p]
      if (!s) continue
      var cur = ''
      for (var i = 0; i < s.length; i++) {
        var ch = s.charAt(i)
        if (cur && textW(font, cur + ch) > maxW) { out.push(cur); cur = '' }
        cur += ch
      }
      if (cur) out.push(cur)
    }
    return out
  }

  // ══════════════════════════════════════════════════════════════
  // 2. 데이터 · 패킷
  // ══════════════════════════════════════════════════════════════
  function nbtStr(data, key) {
    if (!data) return ''
    try { if (typeof data.getString === 'function') return String(data.getString(key) || '') } catch (e1) {}
    try { var v = data[key]; if (v !== undefined && v !== null) return String(v) } catch (e2) {}
    return ''
  }
  function nbtNum(data, key) {
    if (!data) return 0
    try { if (typeof data.getDouble === 'function') return Number(data.getDouble(key)) } catch (e1) {}
    try { if (typeof data.getInt === 'function') return Number(data.getInt(key)) } catch (e2) {}
    try { var n = Number(data[key]); if (isFinite(n)) return n } catch (e3) {}
    return 0
  }
  function sendBuy(id, qty) {
    try { mc.player.sendData(CH.BUY, { id: String(id), qty: Number(qty) }); return true } catch (e0) {}
    return false
  }
  function metaOf(shop) {
    var m = CORE.shopOf(String(shop || ''))
    return m || CORE.SHOPS[0]
  }
  function tabsOf(shop) {
    var m = metaOf(shop)
    return m.tabs || []
  }
  function filtersOf(shop) {
    var m = metaOf(shop)
    return m.filters || []
  }
  function qtyNow() {
    var m = metaOf(st.shop)
    return m.hasQty ? Math.max(1, Math.floor(Number(st.qty) || 1)) : 1
  }
  function entriesNow() {
    return CORE.filterEntries(st.shop, st.tab, st.part)
  }
  function detailOf(e) {
    var key = st.shop + '|' + e.id
    if (!detailCache[key]) detailCache[key] = CORE.detail(e)
    return detailCache[key]
  }
  function gridY() { return st.shop === 'armor' ? 62 : 50 }
  function totalRowsNow() {
    var n = entriesNow().length
    return Math.ceil(n / COLS)
  }
  function maxScrollNow() {
    var m = totalRowsNow() - ROWS
    return m > 0 ? m : 0
  }

  function closeScreenNow() {
    try { mc.setScreen(null) } catch (e0) {}
    currentScreen = null
    st.open = false
    st.hoverId = ''
    st.hoverClose = false
  }

  // ══════════════════════════════════════════════════════════════
  // 3. 레이아웃 — 화면에 맞게 통째로 스케일
  // ══════════════════════════════════════════════════════════════
  function layout(w, h) {
    var sw = Number(w) || 480, sh = Number(h) || 270
    var k = Math.min(sw * 0.96 / W, sh * 0.96 / H)
    if (!(k > 0)) k = 1
    if (k > 2.2) k = 2.2
    LAY.k = k
    LAY.ox = Math.round((sw - W * k) / 2)
    LAY.oy = Math.round((sh - H * k) / 2)
    return LAY
  }

  // ══════════════════════════════════════════════════════════════
  // 4. 동작
  // ══════════════════════════════════════════════════════════════
  function handleClick(kind, arg) {
    if (kind === 'close') {
      sound('UI_BUTTON_CLICK', 0.8)
      closeScreenNow()
      return
    }
    if (kind === 'tab') {
      st.tab = String(arg)
      st.scroll = 0
      st.hoverId = ''
      sound('UI_BUTTON_CLICK', 1.0)
      return
    }
    if (kind === 'part') {
      st.part = String(arg)
      st.scroll = 0
      st.hoverId = ''
      sound('UI_BUTTON_CLICK', 1.05)
      return
    }
    if (kind === 'qty') {
      st.qty = Math.max(1, Math.floor(Number(arg) || 1))
      sound('UI_BUTTON_CLICK', 1.1)
      return
    }
    if (kind === 'buy') {
      var e = CORE.findItem(st.shop, String(arg))
      if (!e) return
      var qty = qtyNow()
      var total = Math.floor(Number(e.price) || 0) * qty
      if (st.balance < total) {
        sound('VILLAGER_NO', 0.9)
        st.status = '잔액이 부족합니다. (필요: ' + CORE.won(total) + ')'
        st.statusOk = false
        st.hasStatus = true
        return
      }
      sound('UI_BUTTON_CLICK', 1.15)
      st.status = e.name + ' 구매 요청 중…'
      st.statusOk = true
      st.hasStatus = true
      sendBuy(e.id, qty)
      return
    }
  }

  // ══════════════════════════════════════════════════════════════
  // 5. 그리기
  // ══════════════════════════════════════════════════════════════
  function drawCloseButton(g, font, x, y, hovered) {
    roundRect(g, x, y, 13, 13, 3, hovered ? C.red : C.oliveDk, hovered ? C.redDk : C.oliveDk)
    for (var i = 0; i < 5; i++) {
      fillRect(g, x + 4 + i, y + 4 + i, 1, 1, C.cream)
      fillRect(g, x + 8 - i, y + 4 + i, 1, 1, C.cream)
    }
    clickPool.push({ x: x, y: y, w: 13, h: 13, kind: 'close', arg: '' })
  }
  function drawChip(g, font, x, y, w, h, label, active, hovered, kind, arg) {
    var body = active ? C.olive : (hovered ? (0xFFC8BCA4 | 0) : C.paperDk)
    var edge = active ? C.oliveDk : C.paperEdge
    var tc = active ? C.cream : C.inkSoft
    roundRect(g, x, y, w, h, 3, body, edge)
    if (active) fillRect(g, x + 3, y + 1, w - 6, 1, (0x33FFFFFF | 0))
    drawCenter(g, font, label, x + w / 2, y + Math.round((h - 8 * 0.9) / 2), 0.9, tc, false)
    clickPool.push({ x: x, y: y, w: w, h: h, kind: kind, arg: arg })
  }

  function drawHeader(g, font, mx, my) {
    var m = metaOf(st.shop)
    vgrad(g, 3, 3, W - 6, HDR_H - 3, C.oliveHi, C.olive)
    fillRect(g, 3, HDR_H, W - 6, 1, C.oliveDk)
    fillRect(g, 3, HDR_H + 1, W - 6, 1, (0x55FFFFFF | 0))
    // 상점 아이콘 + 제목
    drawItemScaled(g, m.icon, 19, 14, 0.95)
    drawStrScaled(g, font, m.title, 32, 8, 1.25, C.cream, true)
    // 부제 (오른쪽)
    var subW = textW(font, m.sub, 0.85)
    drawStrScaled(g, font, m.sub, W - 28 - subW, 10, 0.85, C.sageLight, false)
    // 닫기 [✕]
    var hv = hit(mx, my, W - 21, 6, 13, 13)
    st.hoverClose = hv
    drawCloseButton(g, font, W - 21, 6, hv)
  }

  function drawTabs(g, font, mx, my) {
    var tabs = tabsOf(st.shop)
    var filters = filtersOf(st.shop)
    var y1 = st.shop === 'armor' ? 29 : 31
    var h1 = st.shop === 'armor' ? 13 : 15
    var tw = st.shop === 'armor' ? 35 : 38
    var gap = st.shop === 'armor' ? 3 : 4
    var x = GRID_X, i
    st.hoverTab = ''
    for (i = 0; i < tabs.length; i++) {
      var t = tabs[i]
      var tx = x + i * (tw + gap)
      var hov = hit(mx, my, tx, y1, tw, h1)
      drawChip(g, font, tx, y1, tw, h1, t.label, st.tab === t.id, hov, 'tab', t.id)
    }
    if (filters.length > 0) {
      var y2 = 44, h2 = 13, w2 = 35, g2 = 3
      for (i = 0; i < filters.length; i++) {
        var f = filters[i]
        var fx = GRID_X + i * (w2 + g2)
        var hov2 = hit(mx, my, fx, y2, w2, h2)
        drawChip(g, font, fx, y2, w2, h2, f.label, st.part === f.id, hov2, 'part', f.id)
      }
    }
    // 페이지 표시 (탭 줄 오른쪽)
    var rows = totalRowsNow()
    var pages = Math.max(1, Math.ceil(rows / ROWS))
    var cur = Math.min(pages, Math.floor((st.scroll + ROWS - 1) / ROWS) + 1)
    var pageTxt = cur + ' / ' + pages
    var pw = textW(font, pageTxt, 0.85)
    drawStrScaled(g, font, pageTxt, W - 12 - pw, y1 + (h1 - 8 * 0.85) / 2, 0.85, C.inkFaint, false)
  }

  function drawCard(g, font, e, x, y, hovered, canAfford) {
    var body = hovered ? C.cardHover : C.card
    var edge = hovered ? C.olive : C.paperEdge
    roundRect(g, x, y, CARD_W, CARD_H, 5, body, edge)
    if (hovered) fillRect(g, x + 4, y + 1, CARD_W - 8, 1, (0x55FFFFFF | 0))
    // 아이콘 판
    roundRect(g, x + 4, y + 4, 22, 22, 4, C.plate, C.plateEdge)
    drawItemScaled(g, e.id, x + 15, y + 15, 1.3)
    // 배지 (아이콘 판 아래 겹침) — 무기 Lv. / 갑옷 부위 / 잡화 종류
    var badge = String(e.badge || '')
    if (badge) {
      var bw = Math.min(24, Math.max(16, Math.round(textW(font, badge, 0.6) + 4)))
      roundRect(g, x + 15 - Math.round(bw / 2), y + 22, bw, 8, 2, C.oliveDk, C.oliveDk)
      drawCenter(g, font, badge, x + 15, y + 23, 0.6, C.cream, false)
    }
    // 이름
    var nameW = CARD_W - 30
    var nm = fit(font, e.name, nameW / 0.86)
    drawStrScaled(g, font, nm, x + 29, y + 5, 0.86, rarityCol(e.rarity), false)
    // 가격 (작은 동전 + 금액)
    var priceCol = canAfford ? C.goldDk : C.red
    var coinHi = canAfford ? C.goldPale : C.redSoft
    var coinMid = canAfford ? C.gold : C.red
    var coinEdge = canAfford ? C.goldDk : C.redDk
    fillRect(g, x + 31, y + 16, 4, 1, coinHi)
    fillRect(g, x + 30, y + 17, 6, 3, coinMid)
    fillRect(g, x + 31, y + 20, 4, 1, coinEdge)
    fillRect(g, x + 32, y + 17, 2, 2, coinHi)
    var pTxt = fit(font, CORE.won(e.price), (nameW - 10) / 0.82)
    drawStrScaled(g, font, pTxt, x + 38, y + 16, 0.82, priceCol, false)
    // 구매 버튼
    var bx = x + 4, by = y + 31, bw2 = CARD_W - 8, bh = 11
    if (canAfford) {
      roundRect(g, bx, by, bw2, bh, 3, hovered ? C.oliveHi : C.olive, C.oliveDk)
      var lbl = qtyNow() > 1 && e.shop === 'general' ? ('구매 ×' + qtyNow()) : '구매'
      drawCenter(g, font, lbl, bx + bw2 / 2, by + 2, 0.82, C.cream, false)
    } else {
      roundRect(g, bx, by, bw2, bh, 3, C.red, C.redDk)
      drawCenter(g, font, '잔액 부족', bx + bw2 / 2, by + 2, 0.78, C.redSoft, false)
    }
    clickPool.push({ x: x, y: y, w: CARD_W, h: CARD_H, kind: 'buy', arg: e.id })
  }

  function drawGrid(g, font, mx, my) {
    var entries = entriesNow()
    var gy = gridY()
    var ms = maxScrollNow()
    if (st.scroll > ms) st.scroll = ms
    if (st.scroll < 0) st.scroll = 0
    var qty = qtyNow()
    var anyHover = false
    st.hoverId = ''
    if (entries.length === 0) {
      drawCenter(g, font, '판매 중인 상품이 없습니다.', W / 2, gy + 60, 1.0, C.inkFaint, false)
      return
    }
    for (var r = 0; r < ROWS; r++) {
      for (var c = 0; c < COLS; c++) {
        var idx = (st.scroll + r) * COLS + c
        if (idx >= entries.length) break
        var e = entries[idx]
        var x = GRID_X + c * (CARD_W + CARD_GX)
        var y = gy + r * (CARD_H + CARD_GY)
        var total = Math.floor(Number(e.price) || 0) * (e.shop === 'general' ? qty : 1)
        var canAfford = st.balance >= total
        var hov = hit(mx, my, x, y, CARD_W, CARD_H)
        if (hov) { st.hoverId = e.id; anyHover = true }
        drawCard(g, font, e, x, y, hov, canAfford)
      }
    }
    // 스크롤바
    if (ms > 0) {
      var trackH = ROWS * CARD_H + (ROWS - 1) * CARD_GY
      var sx = W - 7
      fillRect(g, sx, gy, 2, trackH, (0x33000000 | 0))
      var thumbH = Math.max(16, Math.round(trackH * ROWS / totalRowsNow()))
      var thumbY = gy + Math.round((trackH - thumbH) * st.scroll / ms)
      fillRect(g, sx, thumbY, 2, thumbH, C.olive)
      fillRect(g, sx, thumbY, 1, 2, C.oliveLt)
    }
    if (!anyHover) st.hoverId = ''
  }

  function drawBottomBar(g, font, mx, my) {
    var bx = 8, by = BAR_Y, bw = W - 16, bh = BAR_H
    roundRect(g, bx, by, bw, bh, 5, C.paperDk, C.paperEdge)
    fillRect(g, bx + 3, by + 1, bw - 6, 1, (0x66FFFFFF | 0))
    // 왼쪽: 보유 골드
    drawCoin(g, bx + 6, by + 4)
    drawStrScaled(g, font, '보유', bx + 25, by + 8, 0.82, C.inkSoft, false)
    var amt = CORE.won(st.balance)
    var amtX = bx + 25 + textW(font, '보유', 0.82) + 4
    drawStrScaled(g, font, amt, amtX, by + 7, 1.05, C.ink, false)

    // 가운데: 잡화 수량 선택
    var m = metaOf(st.shop)
    if (m.hasQty) {
      var qx = 140
      drawStrScaled(g, font, '수량', qx, by + 8, 0.82, C.inkSoft, false)
      var steps = CORE.QTY_STEPS || [1, 5, 10]
      for (var i = 0; i < steps.length; i++) {
        var v = steps[i]
        var cx = qx + 22 + i * 21
        drawChip(g, font, cx, by + 5, 18, 14, String(v), st.qty === v, hit(mx, my, cx, by + 5, 18, 14), 'qty', String(v))
      }
      if (st.qty > 1 && st.hoverId) {
        var he = CORE.findItem(st.shop, st.hoverId)
        if (he) {
          var tot = Math.floor(Number(he.price) || 0) * st.qty
          drawStrScaled(g, font, '×' + st.qty + ' · ' + CORE.won(tot), qx + 86, by + 8, 0.8, C.goldDk, false)
        }
      }
    }
    // 오른쪽: 결과/안내 문구
    var txt = ''
    var col = C.inkFaint
    if (st.hasStatus && st.status) {
      txt = st.status
      col = st.statusOk ? C.oliveDk : C.red
    } else {
      txt = 'ESC 닫기'
    }
    var maxTw = m.hasQty ? 118 : 200
    var sc = 0.8
    var fitted = fit(font, txt, maxTw / sc)
    drawStrScaled(g, font, fitted, W - 14 - textW(font, fitted, sc), by + 8, sc, col, false)
  }

  function drawTooltip(g, font, e, mx, my) {
    var d = detailOf(e)
    var qty = qtyNow()
    var total = Math.floor(Number(e.price) || 0) * qty
    var ok = st.balance >= total
    var tw = 196
    var padX = 9
    var maxLineW = tw - padX * 2

    // 설명 줄 미리 계산
    var descLines = wrap(font, d.desc, Math.round(maxLineW / 0.82))
    var rows = []
    var i
    rows.push({ t: d.tag, c: C.inkSoft, s: 0.85 })
    for (i = 0; i < d.stats.length; i++) rows.push({ t: d.stats[i], c: C.ink, s: 0.88 })
    for (i = 0; i < descLines.length; i++) rows.push({ t: descLines[i], c: C.inkFaint, s: 0.82 })
    var priceTxt = '가격 ' + CORE.won(e.price) + (qty > 1 ? (' ×' + qty + ' = ' + CORE.won(total)) : '')
    rows.push({ t: priceTxt, c: C.goldDk, s: 0.88 })
    var balTxt = ok ? ('보유 ' + CORE.won(st.balance) + ' — 구매 가능') : ('잔액 부족 · 보유 ' + CORE.won(st.balance))
    rows.push({ t: balTxt, c: ok ? C.olive : C.red, s: 0.82 })
    // rows 의 마지막 두 줄은 구분선 아래
    var splitIdx = rows.length - 2

    // 높이 계산
    var h = 30
    for (i = 0; i < rows.length; i++) h += Math.ceil(10 * rows[i].s) + 2
    if (splitIdx > 0) h += 4
    h += 6

    var x = Math.round(mx + 12)
    if (x + tw > W - 2) x = Math.round(mx - tw - 10)
    if (x < 2) x = 2
    if (x + tw > W - 2) x = W - 2 - tw
    var y = Math.round(my - 10)
    if (y + h > H - 2) y = H - 2 - h
    if (y < 2) y = 2

    fillRect(g, x + 2, y + 2, tw, h, (0x44000000 | 0))
    roundRect(g, x, y, tw, h, 5, C.offwhite, C.edge)
    fillRect(g, x + 4, y + 3, tw - 8, 1, C.olive)
    // 제목 줄 — 아이콘 + 이름
    drawItemScaled(g, e.id, x + 15, y + 15, 1.0)
    var titleCol = rarityCol(d.rarity)
    var title = fit(font, d.name, (tw - 30 - 8) / 1.05)
    drawStrScaled(g, font, title, x + 26, y + 9, 1.05, titleCol, false)

    var ty = y + 26
    for (i = 0; i < rows.length; i++) {
      if (i === splitIdx) {
        fillRect(g, x + padX, ty + 1, tw - padX * 2, 1, C.paperDk)
        ty += 4
      }
      var r = rows[i]
      drawStrScaled(g, font, r.t, x + padX, ty, r.s, r.c, false)
      ty += Math.ceil(10 * r.s) + 2
    }
  }

  function renderAll(g, font, mx, my) {
    clickPool = []
    // 바깥 어둠
    fillRect(g, -8, -8, W + 16, H + 16, (0x66000000 | 0))
    // 카드 그림자 + 본체
    fillRect(g, 3, 4, W, H, C.shadow)
    roundRect(g, 0, 0, W, H, 9, C.paperHi, C.edge)
    boxBorder(g, 2, 2, W - 4, H - 4, (0x66F4F1EA | 0))
    drawHeader(g, font, mx, my)
    drawTabs(g, font, mx, my)
    drawGrid(g, font, mx, my)
    drawBottomBar(g, font, mx, my)
    // 툴팁 (맨 위)
    if (st.hoverId) {
      var he = CORE.findItem(st.shop, st.hoverId)
      if (he) drawTooltip(g, font, he, mx, my)
    }
  }

  // ══════════════════════════════════════════════════════════════
  // 6. 화면 클래스
  // ══════════════════════════════════════════════════════════════
  function makeScreen() {
    var scr = new JavaAdapter(McScreen, {
      init() { this.super$init() },
      renderBackground(g, mx, my, pt) {},
      render(g, mx, my, pt) {
        try {
          var font = this.font
          var L = layout(this.width, this.height)
          var k = L.k
          var vmx = (mx - L.ox) / k
          var vmy = (my - L.oy) / k
          try {
            g.pose().pushPose()
            g.pose().translate(L.ox, L.oy, 0)
            if (k !== 1) g.pose().scale(k, k, 1)
            renderAll(g, font, vmx, vmy)
            g.pose().popPose()
          } catch (eP) { try { g.pose().popPose() } catch (eP2) {} }
        } catch (e) {
          try { console.error(TAG + ' 그리기 오류: ' + e) } catch (e2) {}
        }
      },
      mouseClicked(mx, my, button) {
        try {
          if (this.super$mouseClicked(mx, my, button)) return true
          if (button !== 0) return false
          var L = layout(this.width, this.height)
          var vx = (mx - L.ox) / L.k
          var vy = (my - L.oy) / L.k
          if (!hit(vx, vy, 0, 0, W, H)) return false
          for (var i = clickPool.length - 1; i >= 0; i--) {
            var a = clickPool[i]
            if (!hit(vx, vy, a.x, a.y, a.w, a.h)) continue
            handleClick(a.kind, a.arg)
            return true
          }
          return true
        } catch (e) {
          try { console.error(TAG + ' 클릭 오류: ' + e) } catch (e2) {}
          return true
        }
      },
      mouseScrolled(mx, my, scrollX, scrollY) {
        try {
          var dir = Number(scrollY) > 0 ? -1 : (Number(scrollY) < 0 ? 1 : 0)
          if (dir !== 0) {
            var ms = maxScrollNow()
            var next = st.scroll + dir
            if (next < 0) next = 0
            if (next > ms) next = ms
            if (next !== st.scroll) st.scroll = next
            return true
          }
          if (this.super$mouseScrolled) return this.super$mouseScrolled(mx, my, scrollX, scrollY)
          return false
        } catch (e) { return false }
      },
      keyPressed(keyCode, scanCode, modifiers) {
        try {
          if (keyCode === 256) { handleClick('close'); return true }
          if (keyCode === 69) { handleClick('close'); return true }
          return this.super$keyPressed(keyCode, scanCode, modifiers)
        } catch (e) { return true }
      },
      isPauseScreen() { return false },
      removed() { try { if (currentScreen === this) { currentScreen = null; st.open = false; st.hoverId = '' } } catch (e) {} }
    }, Text.of('RRPG 상점'))
    return scr
  }

  function openScreen() {
    st.open = true
    if (currentScreen && mc.screen === currentScreen) return true
    try {
      currentScreen = makeScreen()
      mc.setScreen(currentScreen)
      return true
    } catch (e) {
      try { console.error(TAG + ' 화면 열기 실패: ' + e) } catch (e2) {}
      st.open = false
      return false
    }
  }

  // ══════════════════════════════════════════════════════════════
  // 7. 패킷 · 틱
  // ══════════════════════════════════════════════════════════════
  try {
    NetworkEvents.dataReceived(CH.OPEN, function (event) {
      try {
        var d = null
        try { d = event.data } catch (e0) { d = null }
        var shop = nbtStr(d, 'shop')
        var meta = CORE.shopOf(shop)
        st.shop = meta ? meta.key : 'weapon'
        st.tab = 'all'
        st.part = 'all'
        st.qty = 1
        st.scroll = 0
        st.hoverId = ''
        st.balance = Math.max(0, nbtNum(d, 'balance'))
        st.status = nbtStr(d, 'msg')
        st.hasStatus = !!st.status
        st.statusOk = true
        openScreen()
      } catch (e) { try { console.error(TAG + CH.OPEN + ' 처리 실패: ' + e) } catch (e2) {} }
    })
  } catch (eNet) { console.error(TAG + CH.OPEN + ' 수신기 등록 실패: ' + eNet) }

  try {
    NetworkEvents.dataReceived(CH.SYNC, function (event) {
      try {
        var d2 = null
        try { d2 = event.data } catch (e0) { d2 = null }
        st.balance = Math.max(0, nbtNum(d2, 'balance'))
        st.status = nbtStr(d2, 'msg')
        st.hasStatus = !!st.status
        st.statusOk = nbtNum(d2, 'ok') > 0
        sound(st.statusOk ? 'UI_BUTTON_CLICK' : 'VILLAGER_NO', st.statusOk ? 1.3 : 0.9)
      } catch (e) { try { console.error(TAG + CH.SYNC + ' 처리 실패: ' + e) } catch (e2) {} }
    })
  } catch (eNet2) { console.error(TAG + CH.SYNC + ' 수신기 등록 실패: ' + eNet2) }

  try {
    if (typeof ClientEvents !== 'undefined' && ClientEvents && typeof ClientEvents.tick === 'function') {
      ClientEvents.tick(function (event) {
        if (!currentScreen) return
        if (mc.screen !== currentScreen) {
          currentScreen = null
          st.open = false
          st.hoverId = ''
        }
      })
    }
  } catch (eTick) {}

  // ══════════════════════════════════════════════════════════════
  // 8. QA · 미리보기용 참조
  // ══════════════════════════════════════════════════════════════
  CORE.cli = {
    state: st,
    layout: layout,
    openScreen: openScreen,
    closeScreenNow: closeScreenNow,
    handleClick: handleClick,
    isOpen: function () { return !!(currentScreen && mc.screen === currentScreen) },
    screen: function () { return currentScreen },
    clicks: function () { return clickPool.slice() },
    entries: entriesNow,
    resetDetailCache: function () { detailCache = {}; itemCache = {} },
    boxes: {
      W: W, H: H, hdr: HDR_H, cardW: CARD_W, cardH: CARD_H, rows: ROWS, cols: COLS,
      gridX: GRID_X, barY: BAR_Y, barH: BAR_H, close: { x: W - 21, y: 6, w: 13, h: 13 }
    }
  }

  console.info(TAG + '클라이언트 준비 완료 (RRPG 전용 상점 UI v1 · 베이지 & 올리브 · 420×240)')
})()
