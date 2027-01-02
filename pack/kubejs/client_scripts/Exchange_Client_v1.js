// kubejs/client_scripts/Exchange_Client_v1.js
// ══════════════════════════════════════════════════════════════════════
//  📈 서버 거래소 — 화면 (클라이언트)
//
//  v3.0 (2027-01-01) — 12번 UI 통일 리뉴얼: EG «모노 다크 글래스»
//    · 옛 양피지 톤(구 거래소 전용 텍스처 + 생활 아이콘 독)을 버리고 RS-A / PF-C / AT-B v2 와
//      같은 모노 다크 글래스로 전면 교체 — 반투명 옵시디언 유리 · 1px 하이라이트 보더 ·
//      에메랄드 포인트(판매) / 스카이 포인트(구매) · 금색 지갑 판 · 등급 광택 전시대.
//    · 텍스처: assets/kubejs/textures/gui/exchange_glass/ (9-slice 28장 + glow + Phosphor 아이콘
//      24칸 아틀라스 · 8-bit RGBA · rgb<4 0픽셀) + gui/money_won.png — 없으면 그 조각만 fill 폴백.
//    · 모든 blit 은 rawBlit 하나를 거친다 (RenderSystem.enableBlend / defaultBlendFunc /
//      setShaderColor(1,1,1,1) → 틴트 → g.blit → finally 복원).
//    · 설계 캔버스·좌표·클릭 영역은 v2 와 100% 같다: 608x316 = [왼쪽 독 48] + [거래소 창 560x316].
//      화면이 작으면 통째로 k 배율로 줄이고 가운데 정렬한다 (pose translate+scale ·
//      입력칸 EditBox 만 pose 안에서 같이 그린다).
//    · 기능·프로토콜·동작은 v2.1 과 100% 같다 (서버 스크립트 무변경):
//        15번 [장착 중 비교] — 주문 카드·상세 슬롯·가방 슬롯·등록 검색 결과에서 장비에 호버하면
//          기존 툴팁 끝에 EquipCompare 결과(▲ 초록 / ▼ 빨강)를 붙인다. 화면이 짧으면 비교 줄부터 덜어 낸다.
//        탭 4종 [판매 주문] [구매 주문] [내 주문] [거래 기록] + [우편함] [+ 주문 등록]
//        판매 주문 : 남이 올려 둔 물량을 개당 가격으로 원하는 수량만큼 산다
//        구매 주문 : 남이 사겠다고 올려 둔 주문에 내 가방의 동일 아이템을 판다
//        내 주문   : 내가 올린 주문 · [주문 취소]
//        등록      : 가방 아이템을 골라 판매/구매 토글 · 개당 가격 · 수량 지정
//                    (판매는 아이템 예치, 구매는 총액 에스크로 예치 — 서버 처리)
//        수수료    : 판매자 부담 (상태 패킷 feePct, 기본 5%)
//    · 왼쪽 사이드 독은 차원별 탭(MenuCore.tabsForDim)을 다크 글래스 알약 + Phosphor 글리프로 그린다.
//      다른 탭을 누르면 기존 탭 전환(tapTab)으로 그 화면을 연다.
//
//  프로토콜 (서버 담당과 합의 — 무변경)
//    S→C exchange:state {open, meName, isOp, balance, ordersText, invText,
//                         now, feePct, maxOrders, pendingCount, msg}
//        ordersText 줄 packRec: [id, side('sell'/'buy'), itemId, count,
//          origCount, comps, name, grade, enh, price, ownerName, category,
//          createdAt, expireAt, mine]
//    C→S exchange:act {act, id, slot, price, qty, expectId, idem}
//        act ∈ open/refresh/place_sell/place_buy/fill/cancel/mailbox
//        idem 은 클릭마다 고유 nonce (중복 클릭·재전송 방지)
//    S→C exchange:news {text, kind} — 소리/채팅/상태줄 알림
//
//  필요: startup_scripts/TradeAuction_Shared_v1.js (TA.EXCHANGE · CH.EXCHANGE_*)
//        server_scripts/Exchange_Server_v1.js
//        assets/kubejs/textures/gui/exchange_glass/*.png
//        assets/kubejs/textures/gui/money_won.png
//
//  Rhino 규칙: var 만 사용, 8자리 색은 | 0, blit 은 11인자, drawString 은 시그니처 명시.
// ══════════════════════════════════════════════════════════════════════
(() => {
  var TA = global.TradeAuction
  if (!TA) {
    console.error('[거래소] startup_scripts/TradeAuction_Shared_v1.js 가 없습니다. 파일을 넣고 게임을 "재시작"하세요.')
    return
  }
  var E = TA.EXCHANGE || {}
  var CH = TA.CH || {}
  // 공유 파일에 거래소 상수가 아직 없을 때도 합의된 채널명으로 동작한다
  var CH_STATE = CH.EXCHANGE_STATE || 'exchange:state'
  var CH_ACT = CH.EXCHANGE_ACT || 'exchange:act'
  var CH_NEWS = CH.EXCHANGE_NEWS || 'exchange:news'

  var CATEGORIES = (E.CATEGORIES && E.CATEGORIES.length) ? E.CATEGORIES : [
    { id: 'all', label: '전체' },
    { id: 'equip', label: '장비' },
    { id: 'material', label: '재료·강화' },
    { id: 'consume', label: '소모품' },
    { id: 'etc', label: '기타' }
  ]
  var SORTS = (E.SORTS && E.SORTS.length) ? E.SORTS : [
    { id: 'cheap', label: '가격 낮은순' },
    { id: 'expensive', label: '가격 높은순' },
    { id: 'new', label: '최신순' }
  ]

  function sortLabelOf(id) {
    for (var i = 0; i < SORTS.length; i++) if (SORTS[i].id === id) return String(SORTS[i].label)
    return String(SORTS[0].label)
  }

  var McMinecraft = Java.loadClass('net.minecraft.client.Minecraft')
  var McScreen = Java.loadClass('net.minecraft.client.gui.screens.Screen')
  var McEditBox = Java.loadClass('net.minecraft.client.gui.components.EditBox')
  var mc = McMinecraft.getInstance()

  // ══════════════════════════════════════════════════════════════
  // 텍스처 — exchange_glass/ (EG «모노 다크 글래스») + gui/money_won.png
  //   · TEXDEF = { path, size:[w,h], corner } — 9-slice 한 변 = 4×corner px (= 2×corner 논리)
  //   · 모든 blit 은 rawBlit 하나를 거친다 — RenderSystem.enableBlend / defaultBlendFunc /
  //     setShaderColor(1,1,1,1) → 틴트 → g.blit → finally 복원 (RS-A · PF-C 와 같은 규칙)
  //   · 텍스처가 없거나 blit 이 실패하면 그 조각만 fill 그리기로 폴백
  // ══════════════════════════════════════════════════════════════
  var EG = 'textures/gui/exchange_glass/'
  var TEXDEF = {
    win9: { path: EG + 'win9.png', size: [56, 56], corner: 14 },
    modalBg: { path: EG + 'modalbg.png', size: [56, 56], corner: 14 },
    panel: { path: EG + 'panel.png', size: [40, 40], corner: 10 },
    inset: { path: EG + 'inset.png', size: [40, 40], corner: 10 },
    glassSoft: { path: EG + 'glasssoft.png', size: [32, 32], corner: 8 },
    card: { path: EG + 'card.png', size: [28, 28], corner: 7 },
    cardSel: { path: EG + 'cardsel.png', size: [28, 28], corner: 7 },
    cardHov: { path: EG + 'cardhov.png', size: [28, 28], corner: 7 },
    tabOn: { path: EG + 'tabon.png', size: [40, 40], corner: 10 },
    tabOff: { path: EG + 'taboff.png', size: [40, 40], corner: 10 },
    tabHov: { path: EG + 'tabhov.png', size: [40, 40], corner: 10 },
    chipOn: { path: EG + 'chipon.png', size: [32, 32], corner: 8 },
    chipOff: { path: EG + 'chipoff.png', size: [32, 32], corner: 8 },
    chipHov: { path: EG + 'chiphov.png', size: [32, 32], corner: 8 },
    sideBuyOn: { path: EG + 'sidebuyon.png', size: [32, 32], corner: 8 },
    btnOn: { path: EG + 'btnon.png', size: [40, 40], corner: 10 },
    btnOnHov: { path: EG + 'btnonhov.png', size: [40, 40], corner: 10 },
    btnOff: { path: EG + 'btnoff.png', size: [40, 40], corner: 10 },
    btnGhost: { path: EG + 'btnghost.png', size: [40, 40], corner: 10 },
    btnGhostHov: { path: EG + 'btnghosthov.png', size: [40, 40], corner: 10 },
    btnDanger: { path: EG + 'btndanger.png', size: [40, 40], corner: 10 },
    btnDangerHov: { path: EG + 'btndangerhov.png', size: [40, 40], corner: 10 },
    field: { path: EG + 'field.png', size: [16, 16], corner: 4 },
    slot: { path: EG + 'slot.png', size: [20, 20], corner: 5 },
    slotSel: { path: EG + 'slotsel.png', size: [20, 20], corner: 5 },
    wallet: { path: EG + 'wallet.png', size: [32, 32], corner: 8 },
    closeC: { path: EG + 'closec.png', size: [32, 32], corner: 8 },
    ringRar: { path: EG + 'ringrar.png', size: [20, 20], corner: 5 },
    fillTint: { path: EG + 'filltint.png', size: [20, 20], corner: 5 },
    tipBg: { path: EG + 'tipbg.png', size: [32, 32], corner: 8 },
    glow: { path: EG + 'glow.png', size: [128, 128] },
    icons: { path: EG + 'icons.png', size: [1536, 64] },
    money: { path: 'textures/gui/money_won.png', size: [32, 32] }
  }
  // icons.png 칸 순서 — exchange_glass_art/build_textures.py 의 ICONS 와 같아야 한다 (24칸 × 64px)
  var ICON_IDX = {
    user: 0, chart: 1, sparkle: 2, plant: 3, storefront: 4,
    fish: 5, users: 6, book: 7, grid: 8,
    coins: 9, x: 10, search: 11, refresh: 12, mail: 13,
    plus: 14, minus: 15, caretL: 16, caretR: 17, list: 18,
    funnel: 19, timer: 20, box: 21, check: 22, lock: 23
  }
  var ICON_CELL = 64
  var ICON_N = 24
  // 왼쪽 독 글리프 — MenuCore 탭 id → icons.png 이름 (PF-C · RS-A 와 같은 배정)
  var DOCK_ICON = {
    character: 'user', stats: 'chart', skill: 'sparkle', life: 'plant',
    shop: 'storefront', adventureshop: 'storefront', fishing: 'fish',
    party: 'users', codex: 'book', menu: 'grid'
  }
  // 왼쪽 9탭 — Life_Client_v18 · Shop · Attendance · Ranking 과 같은 순서·아이콘
  // 2026-12-29 — 사이드 독 탭을 차원별로 통일 (생활 7탭 · 모험/보스 7탭). 고정 TABS 대신 global.MenuCore.tabsForDim(dimIdNow())
  //   차원 읽기 3중 안전화: ① mc.level.dimension() ② mc.player.level().dimension() ③ Client.level + 'namespace:path' 정규화
  //   ('ResourceKey[minecraft:dimension / kubejs:rrpg]' 표기도 kubejs:rrpg 로 뽑는다)
  var SIDE_BASE_TABS = [
    { id: 'character', label: '캐릭터', glyph: 'knight' },
    { id: 'stats', label: '능력치', glyph: 'crest' },
    { id: 'skill', label: '스킬', glyph: 'skill' },
    { id: 'life', label: '생활', glyph: 'sprout' },
    { id: 'shop', label: '상점', glyph: 'coinbag' },
    { id: 'fishing', label: '낚시', glyph: 'fishing' },
    { id: 'party', label: '파티', glyph: 'party' },
    { id: 'codex', label: '도감', glyph: 'book' },
    { id: 'menu', label: '메뉴', glyph: 'gear' }
  ]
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
        try { var k = d(); if (k) { try { out = dimNorm(k.location()) } catch (eL) { out = '' } if (!out) out = dimNorm(k) } } catch (eD) {}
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
    var mci = null
    try { if (typeof mc !== 'undefined' && mc) mci = mc } catch (eM0) {}
    if (!mci) { try { mci = Java.loadClass('net.minecraft.client.Minecraft').getInstance() } catch (eM1) { mci = null } }
    var out = ''
    try { out = dimReadOf(mci ? mci.level : null) } catch (eA) { out = '' }
    if (out) return out
    try {
      var pl = mci ? mci.player : null
      if (pl) {
        var lv1 = null
        try { lv1 = (typeof pl.level === 'function') ? pl.level() : pl.level } catch (eP) { lv1 = null }
        out = dimReadOf(lv1)
        if (out) return out
      }
    } catch (eB) {}
    try {
      if (typeof Client !== 'undefined' && Client) {
        var clv = Client.level
        if (typeof clv === 'function') clv = clv()
        out = dimReadOf(clv)
      }
    } catch (eC) { out = '' }
    return out || ''
  }
  function sideTabsNow() {
    try {
      var mc0 = (typeof global !== 'undefined' && global) ? global.MenuCore : null
      if (mc0 && typeof mc0.tabsForDim === 'function') {
        var t0 = mc0.tabsForDim(dimIdNow())
        if (t0 && t0.length) return t0
      }
    } catch (eT) {}
    return SIDE_BASE_TABS
  }

  var TX = { tried: false, map: {}, fail: 0 }

  function txRl(path) {
    try {
      var RL = Java.loadClass('net.minecraft.resources.ResourceLocation')
      try { if (typeof RL.fromNamespaceAndPath === 'function') return RL.fromNamespaceAndPath('kubejs', path) } catch (e0) {}
      try { return RL.parse('kubejs:' + path) } catch (e1) {}
      return null
    } catch (e2) { return null }
  }

  function txInit() {
    if (TX.tried) return
    TX.tried = true
    try {
      var rm = null
      try { rm = mc.getResourceManager() } catch (eRm) { rm = null }
      if (!rm) { TX.tried = false; return }
      for (var k in TEXDEF) {
        if (!Object.prototype.hasOwnProperty.call(TEXDEF, k)) continue
        try {
          var p = String(TEXDEF[k].path)
          if (p.indexOf('kubejs:') === 0) p = p.substring(7)
          var rl = txRl(p)
          if (!rl) continue
          var res = rm.getResource(rl)
          var present = !!(res && (typeof res.isPresent === 'function' ? res.isPresent() : true))
          if (present) TX.map[k] = rl
        } catch (e1) {}
      }
    } catch (e2) {}
  }

  // ── 블렌드 가드 — 모든 blit 은 rawBlit 하나로 ─────────────────
  var RenderSysCls = null
  try { RenderSysCls = Java.loadClass('com.mojang.blaze3d.systems.RenderSystem') } catch (eRs) { RenderSysCls = null }
  var blendWarned = false
  function logOnce(what, err) {
    if (blendWarned) return
    blendWarned = true
    try { console.error('[거래소] ' + what + ': ' + err) } catch (e0) {}
  }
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
    try {
      if (prev && prev.length >= 4) RenderSysCls.setShaderColor(prev[0], prev[1], prev[2], prev[3])
      else RenderSysCls.setShaderColor(1, 1, 1, 1)
    } catch (e0) {}
    try { RenderSysCls.enableBlend() } catch (e1) {}
    try { RenderSysCls.defaultBlendFunc() } catch (e2) {}
  }
  // 11인자 blit + 틴트(셰이더 색 배율) — 전후 블렌드·셰이더 색을 강제하고 finally 로 되돌린다
  function rawBlit(g, rl, dx, dy, dw, dh, u, v, uw, vh, twx, thx, tr, tg, tb, ta) {
    if (!rl) return false
    dx = Math.round(dx); dy = Math.round(dy); dw = Math.round(dw); dh = Math.round(dh)
    if (dw <= 0 || dh <= 0 || !(uw > 0) || !(vh > 0)) return true
    var prev = blendBegin()
    try {
      if (RenderSysCls && (tr !== 1 || tg !== 1 || tb !== 1 || ta !== 1)) {
        RenderSysCls.setShaderColor(tr, tg, tb, ta)
      }
      g.blit(rl, dx, dy, dw, dh, u, v, uw, vh, twx, thx)
      return true
    } catch (e) {
      TX.fail++
      // 실패한 blit 은 false 를 돌려주고, 호출한 쪽이 같은 자리를 fill 폴백으로 그린다
      logOnce('blit', e)
      return false
    } finally {
      blendEnd(prev)
    }
  }

  // 파일 전체 blit (틴트 = 0..1 배율)
  function txFull(g, key, x, y, w, h, tr, tg, tb, ta) {
    if (!TX.tried) txInit()
    var rl = TX.map[key]
    var def = TEXDEF[key]
    if (!rl || !def) return false
    return rawBlit(g, rl, x, y, w, h, 0, 0, def.size[0], def.size[1], def.size[0], def.size[1],
      tr === undefined ? 1 : tr, tg === undefined ? 1 : tg, tb === undefined ? 1 : tb, ta === undefined ? 1 : ta)
  }

  // 아이콘 아틀라스 — 가운데(cx,cy) 기준 size 정사각형 · col 은 0xAARRGGBB · am 추가 알파 배율
  function txIcon(g, name, cx, cy, size, col, am) {
    var idx = ICON_IDX[name]
    if (idx === undefined) return false
    if (!TX.tried) txInit()
    var rl = TX.map.icons
    if (!rl) return false
    var c = col | 0
    var a = (((c >>> 24) & 0xFF) / 255) * (am === undefined ? 1 : am)
    return rawBlit(g, rl, cx - size / 2, cy - size / 2, size, size, idx * ICON_CELL, 0,
      ICON_CELL, ICON_CELL, ICON_CELL * ICON_N, ICON_CELL,
      ((c >> 16) & 0xFF) / 255, ((c >> 8) & 0xFF) / 255, (c & 0xFF) / 255, a)
  }

  // 방사형 글로우 (흰 텍스처 → 셰이더 색 틴트)
  function txGlow(g, cx, cy, w, h, r, gg, b, am) {
    if (!TX.tried) txInit()
    var rl = TX.map.glow
    if (!rl) return false
    return rawBlit(g, rl, cx - w / 2, cy - h / 2, w, h, 0, 0, 128, 128, 128, 128,
      r / 255, gg / 255, b / 255, am === undefined ? 1 : am)
  }

  // 9-slice — 텍스처 한 변 = 2 × corner(논리) · 가운데 스트립은 2px 소스(균일 영역)를 늘린다
  function txNine(g, key, x, y, w, h, tr, tg, tb, ta) {
    if (!TX.tried) txInit()
    var rl = TX.map[key]
    var def = TEXDEF[key]
    if (!rl || !def || !def.corner) return false
    var r2 = tr === undefined ? 1 : tr
    var g2 = tg === undefined ? 1 : tg
    var b2 = tb === undefined ? 1 : tb
    var a2 = ta === undefined ? 1 : ta
    x = Math.round(x); y = Math.round(y); w = Math.round(w); h = Math.round(h)
    if (w <= 0 || h <= 0) return true
    var twx = def.size[0]
    var thx = def.size[1]
    var C = def.corner
    var cs = Math.round(twx / 2)
    var mx0 = Math.round(twx / 2) - 1
    var my0 = Math.round(thx / 2) - 1
    if (w <= C * 2 && h <= C * 2) {
      return rawBlit(g, rl, x, y, w, h, 0, 0, twx, thx, twx, thx, r2, g2, b2, a2)
    }
    if (h <= C * 2) {
      var midW1 = w - C * 2
      if (!rawBlit(g, rl, x, y, C, h, 0, 0, cs, thx, twx, thx, r2, g2, b2, a2)) return false
      if (!rawBlit(g, rl, x + w - C, y, C, h, twx - cs, 0, cs, thx, twx, thx, r2, g2, b2, a2)) return false
      if (midW1 > 0) {
        if (!rawBlit(g, rl, x + C, y, midW1, h, mx0, 0, 2, thx, twx, thx, r2, g2, b2, a2)) return false
      }
      return true
    }
    if (w <= C * 2) {
      var midH1 = h - C * 2
      if (!rawBlit(g, rl, x, y, w, C, 0, 0, twx, cs, twx, thx, r2, g2, b2, a2)) return false
      if (!rawBlit(g, rl, x, y + h - C, w, C, 0, thx - cs, twx, cs, twx, thx, r2, g2, b2, a2)) return false
      if (midH1 > 0) {
        if (!rawBlit(g, rl, x, y + C, w, midH1, 0, my0, twx, 2, twx, thx, r2, g2, b2, a2)) return false
      }
      return true
    }
    var midW = w - C * 2
    var midH = h - C * 2
    if (!rawBlit(g, rl, x, y, C, C, 0, 0, cs, cs, twx, thx, r2, g2, b2, a2)) return false
    if (!rawBlit(g, rl, x + w - C, y, C, C, twx - cs, 0, cs, cs, twx, thx, r2, g2, b2, a2)) return false
    if (!rawBlit(g, rl, x, y + h - C, C, C, 0, thx - cs, cs, cs, twx, thx, r2, g2, b2, a2)) return false
    if (!rawBlit(g, rl, x + w - C, y + h - C, C, C, twx - cs, thx - cs, cs, cs, twx, thx, r2, g2, b2, a2)) return false
    if (!rawBlit(g, rl, x + C, y, midW, C, mx0, 0, 2, cs, twx, thx, r2, g2, b2, a2)) return false
    if (!rawBlit(g, rl, x + C, y + h - C, midW, C, mx0, thx - cs, 2, cs, twx, thx, r2, g2, b2, a2)) return false
    if (!rawBlit(g, rl, x, y + C, C, midH, 0, my0, cs, 2, twx, thx, r2, g2, b2, a2)) return false
    if (!rawBlit(g, rl, x + w - C, y + C, C, midH, twx - cs, my0, cs, 2, twx, thx, r2, g2, b2, a2)) return false
    return rawBlit(g, rl, x + C, y + C, midW, midH, mx0, my0, 2, 2, twx, thx, r2, g2, b2, a2)
  }

  // RGB(0~255) 틴트 9-slice — 등급 링(ringRar) · 색 채움(fillTint)
  function txNineRgb(g, key, x, y, w, h, r, gg, b, a) {
    return txNine(g, key, x, y, w, h, r / 255, gg / 255, b / 255, a)
  }

  // 색 채움 9-slice — col 은 0xAARRGGBB
  function txFillTint(g, x, y, w, h, col) {
    var c = col | 0
    return txNine(g, 'fillTint', x, y, w, h, ((c >> 16) & 0xFF) / 255, ((c >> 8) & 0xFF) / 255, (c & 0xFF) / 255, ((c >>> 24) & 0xFF) / 255)
  }

  // 원화 아이콘 (gui/money_won.png · 32x32) — 가운데(cx,cy) 기준
  function txMoney(g, cx, cy, size) {
    return txFull(g, 'money', cx - size / 2, cy - size / 2, size, size)
  }
  function safe(label, fn) {
    try { return fn() } catch (e) {
      console.error('[거래소] ' + label + ': ' + e)
      return undefined
    }
  }

  // ══════════════════════════════════════════════════════════════
  // 색 — EG «모노 다크 글래스» (RS-A · PF-C · AT-B v2 와 같은 팔레트)
  //   반투명 옵시디언 유리(~11,12,15) 위에 읽히는 밝은 글자 + 에메랄드 포인트
  // ══════════════════════════════════════════════════════════════
  function argb(a, r, g, b) {
    return (((a & 0xFF) << 24) | ((r & 0xFF) << 16) | ((g & 0xFF) << 8) | (b & 0xFF)) | 0
  }
  var BG_R = 11
  var BG_G = 12
  var BG_B = 15
  // 글자 알파를 어두운 유리 배경(~11,12,15)에 미리 합성한 불투명 색
  function T(r, g, b, a) {
    var k = Math.max(0, Math.min(1, a === undefined || a === null ? 1 : a))
    return argb(255, Math.round(r * k + BG_R * (1 - k)), Math.round(g * k + BG_G * (1 - k)),
      Math.round(b * k + BG_B * (1 - k)))
  }
  var WHITE = T(245, 247, 250, 1)
  var MUTED = T(176, 184, 197, 1)
  var FAINT = T(146, 155, 170, 1)
  var EMERALD = T(52, 211, 153, 1)
  var EMERALD_HI = T(110, 231, 183, 1)
  var GOLD = T(240, 200, 120, 1)
  var GOLD_HI = T(255, 228, 165, 1)
  var RED = T(255, 122, 112, 1)
  var RED_SOFT = T(255, 190, 184, 1)
  var SKY = T(124, 200, 255, 1)
  var SKY_HI = T(190, 231, 255, 1)
  var DARK_TXT = T(7, 34, 26, 1)
  var NAVY_TXT = T(7, 24, 40, 1)
  var MINT_DEEP = T(9, 58, 44, 1)

  var TH = {
    dim: (0xB806080C | 0),          // 화면 딤 (블러 월드 위)
    modalDim: (0xC006070A | 0),     // 등록 모달 뒤 딤
    hover: (0x14FFFFFF | 0),
    shade: (0x66040608 | 0), shadeSoft: (0x33040608 | 0)
  }

  // 기존 그리기 코드·툴팁이 쓰는 이름 — 모노 다크 글래스 팔레트로 옮긴다
  var C = {
    dim: TH.dim,
    txt: WHITE,
    txtDim: MUTED,
    txtFaint: FAINT,
    gold: GOLD,
    goldHi: GOLD_HI,
    goldLo: T(240, 200, 120, 0.62),
    brass: T(240, 200, 120, 0.78),
    cream: WHITE,
    ink: WHITE,
    red: RED,
    redHi: RED_SOFT,
    green: EMERALD,
    greenHi: EMERALD_HI,
    blue: SKY,
    purple: T(216, 166, 255, 1),
    slotBg: (0xFF0E0F13 | 0),
    slotEdge: (0x24FFFFFF | 0),
    paper: WHITE
  }

  // 등급 색 — 어두운 유리 배경 기준(공유 파일과 같은 밝은 값)
  var GRADE_INK = {
    normal: (0xFFA8B0BE | 0), uncommon: (0xFF63C08A | 0),
    rare: (0xFF6FB6FF | 0), epic: (0xFFC77DFF | 0),
    unique: (0xFFFFB23E | 0), legendary: (0xFFFF8A3D | 0),
    mythic: (0xFFFF5470 | 0)
  }
  var GRADE_INK_HI = {
    normal: (0xFFD8DEE9 | 0), uncommon: (0xFFB6F0CE | 0),
    rare: (0xFFC3E2FF | 0), epic: (0xFFEBD2FF | 0),
    unique: (0xFFFFE2A8 | 0), legendary: (0xFFFFD3AE | 0),
    mythic: (0xFFFFC2CC | 0)
  }
  function gradeCol(grade) {
    var c = GRADE_INK[String(grade || '')]
    if (c !== undefined) return c
    try { return (TA.gradeColor(grade) | 0) } catch (e) { return C.txt }
  }
  function gradeColHi(grade) {
    var c = GRADE_INK_HI[String(grade || '')]
    if (c !== undefined) return c
    try { return (TA.gradeColorHi(grade) | 0) } catch (e) { return C.txt }
  }
  function fillRect(g, x, y, w, h, col) {
    var ww = Math.round(Number(w) || 0)
    var hh = Math.round(Number(h) || 0)
    if (!(ww > 0) || !(hh > 0)) return false
    var x0 = Math.round(Number(x) || 0)
    var y0 = Math.round(Number(y) || 0)
    g.fill(x0, y0, x0 + ww, y0 + hh, col)
    return true
  }

  function box(g, x, y, w, h, col) {
    if (!(w > 0) || !(h > 0)) return
    fillRect(g, x, y, w, 1, col)
    fillRect(g, x, y + h - 1, w, 1, col)
    fillRect(g, x, y, 1, h, col)
    fillRect(g, x + w - 1, y, 1, h, col)
  }

  function roundRect(g, x, y, w, h, r, body, edge) {
    if (!(w > 0) || !(h > 0)) return
    var rr = Math.max(0, Math.round(r || 0))
    if (rr * 2 >= h) rr = Math.max(0, Math.floor(h / 2) - 1)
    if (rr * 2 >= w) rr = Math.max(0, Math.floor(w / 2) - 1)
    fillRect(g, x + rr, y, w - rr * 2, h, body)
    if (rr > 0) {
      fillRect(g, x, y + rr, rr, h - rr * 2, body)
      fillRect(g, x + w - rr, y + rr, rr, h - rr * 2, body)
    }
    if (edge === undefined || edge === null) return
    fillRect(g, x + rr, y, w - rr * 2, 1, edge)
    fillRect(g, x + rr, y + h - 1, w - rr * 2, 1, edge)
    fillRect(g, x, y + rr, 1, h - rr * 2, edge)
    fillRect(g, x + w - 1, y + rr, 1, h - rr * 2, edge)
  }

  function dot(g, cx, cy, r, col) {
    fillRect(g, cx - r, cy, r * 2, 1, col)
    fillRect(g, cx, cy - r, 1, r * 2, col)
  }

  function withAlpha(col, a) {
    return ((((col | 0) & 0xFFFFFF) | ((a & 0xFF) << 24)) | 0)
  }

  function mixColor(c1, c2, t) {
    var a1 = (c1 >> 24) & 0xFF
    var r1 = (c1 >> 16) & 0xFF
    var g1 = (c1 >> 8) & 0xFF
    var b1 = c1 & 0xFF
    var a2 = (c2 >> 24) & 0xFF
    var r2 = (c2 >> 16) & 0xFF
    var g2 = (c2 >> 8) & 0xFF
    var b2 = c2 & 0xFF
    var k = Math.max(0, Math.min(1, Number(t) || 0))
    return (((Math.round(a1 + (a2 - a1) * k)) << 24) | ((Math.round(r1 + (r2 - r1) * k)) << 16) |
      ((Math.round(g1 + (g2 - g1) * k)) << 8) | (Math.round(b1 + (b2 - b1) * k))) | 0
  }

  var GRAD_OK = true
  function vgrad(g, x, y, w, h, top, bot) {
    var ww = Math.round(Number(w) || 0)
    var hh = Math.round(Number(h) || 0)
    if (!(ww > 0) || !(hh > 0)) return
    if (GRAD_OK) {
      try {
        var x0 = Math.round(Number(x) || 0)
        var y0 = Math.round(Number(y) || 0)
        g.fillGradient(x0, y0, x0 + ww, y0 + hh, top | 0, bot | 0)
        return
      } catch (e) { GRAD_OK = false }
    }
    fillRect(g, x, y, ww, hh, top)
  }

  function bevel(g, x, y, w, h, top, bot, edge) {
    if (!(w > 0) || !(h > 0)) return
    vgrad(g, x, y, w, h, top, bot)
    box(g, x, y, w, h, edge)
    fillRect(g, x + 1, y + 1, w - 2, 1, mixColor(edge, (0xFFFFFFFF | 0), 0.35))
    fillRect(g, x + 1, y + h - 2, w - 2, 1, mixColor(edge, (0xFF04060A | 0), 0.55))
  }

  var DRAW_STR_SIG = 'drawString(net.minecraft.client.gui.Font,java.lang.String,int,int,int,boolean)'

  function drawStr(g, font, text, x, y, color, shadow) {
    var s = String(text === undefined || text === null ? '' : text)
    if (!s) return
    try {
      if (typeof g[DRAW_STR_SIG] === 'function') {
        g[DRAW_STR_SIG](font, s, Math.round(x), Math.round(y), (color | 0), !!shadow)
        return
      }
    } catch (e0) {}
    try {
      g.drawString(font, s, Math.round(x), Math.round(y), (color | 0), !!shadow)
      return
    } catch (e1) {}
    try { g.drawString(font, s, Math.round(x), Math.round(y), (color | 0)) } catch (e2) {}
  }

  function strW(font, text) {
    try { return font.width(String(text === undefined || text === null ? '' : text)) } catch (e) { return 0 }
  }

  function drawCenter(g, font, text, cx, y, color, shadow) {
    var s = String(text === undefined || text === null ? '' : text)
    drawStr(g, font, s, Math.round(cx - strW(font, s) / 2), y, color, shadow)
  }

  function drawRight(g, font, text, right, y, color, shadow) {
    var s = String(text === undefined || text === null ? '' : text)
    drawStr(g, font, s, Math.round(right - strW(font, s)), y, color, shadow)
  }

  // 오른쪽 정렬 + 축소 글자 (보조 정보 — RS-A 처럼 pose scale 로 살짝 작게)
  function drawRightScaled(g, font, text, right, y, color, sc) {
    var s = String(text === undefined || text === null ? '' : text)
    if (!s) return
    var w = strW(font, s) * sc
    var pushed = false
    try {
      g.pose().pushPose()
      pushed = true
      g.pose().translate(Math.round(right - w), Math.round(y + 8 * (1 - sc)), 0)
      g.pose().scale(sc, sc, 1)
      drawStr(g, font, s, 0, 0, color, false)
    } catch (e) {
      if (pushed) { try { g.pose().popPose() } catch (eP) {} }
      pushed = false
      drawRight(g, font, s, right, y, color, false)
      return
    }
    try { g.pose().popPose() } catch (e2) {}
  }

  function fitText(font, text, maxW) {
    var s = String(text === undefined || text === null ? '' : text)
    if (strW(font, s) <= maxW) return s
    var out = s
    while (out.length > 1 && strW(font, out + '…') > maxW) out = out.substring(0, out.length - 1)
    return out + '…'
  }

  function hit(mx, my, x, y, w, h) {
    return mx >= x && mx < x + w && my >= y && my < y + h
  }

  // 입력칸은 테두리를 끄고 어두운 유리 홈(field) 위에 밝은 글자로 그린다
  function styleBox(box) {
    if (!box) return box
    try { box.setBordered(false) } catch (eB) {}
    try { box.setTextColor(C.txt) } catch (eT) {}
    try { box.setTextColorUneditable(C.txtFaint) } catch (eU) {}
    // 어두운 유리 위에서는 EditBox 기본 그림자 없이 그린다
    try { box.setTextShadow(false) } catch (eS) {}
    return box
  }

  // EditBox 는 화면이 직접 그려 준다 (Forge/Shop 과 같은 방식)
  function drawWidgetAt(g, widget, mx, my, pt, z) {
    if (!g || !widget) return false
    var vis = true
    try { vis = (widget.visible !== false) } catch (eV) { vis = true }
    if (!vis) return false
    var pushed = false
    try {
      g.pose().pushPose()
      pushed = true
      g.pose().translate(0, 0, Number(z) || 0)
      if (typeof widget.render === 'function') {
        widget.render(g, mx, my, pt)
        return true
      }
      if (typeof widget.renderWidget === 'function') {
        widget.renderWidget(g, mx, my, pt)
        return true
      }
      return false
    } catch (e) {
      return false
    } finally {
      // push 가 실패했는데 pop 하면 바깥 pose 스택이 깨져 렌더 크래시가 난다
      if (pushed) { try { g.pose().popPose() } catch (e2) {} }
    }
  }

  function clampInt(v, lo, hi) {
    var n = Math.floor(Number(v) || 0)
    if (n < lo) n = lo
    if (n > hi) n = hi
    return n
  }

  // ══════════════════════════════════════════════════════════════
  // 아이템 · 소리 · 시간
  // ══════════════════════════════════════════════════════════════
  var stackCache = {}
  var stackCacheNoReg = {}
  // renderItem 이 한 번 터진 아이템은 다시 그리지 않는다 (매 프레임 재시도 → 크래시 반복 방지)
  var badItemKeys = {}

  // 인첸트 직접 세팅용 레지스트리 (없으면 글린트·툴팁 폴백)
  function regAccess() {
    try { return (mc && mc.level) ? mc.level.registryAccess() : null } catch (e) { return null }
  }

  function stackFor(rec) {
    if (!rec) return null
    // 주문 레코드의 id 는 주문 번호다 — 아이템 ID 는 itemId (가방 레코드는 id 가 아이템 ID)
    var itemId = String(rec.itemId || rec.id || '')
    if (!itemId || itemId.indexOf(':') < 0) return null
    var count = Math.max(1, Math.min(999, Math.floor(Number(rec.count) || 1)))
    var key = itemId + '\u0001' + String(rec.comps || '') + '\u0001' + count
    // 레지스트리 없이 만들어 인첸트/트림이 빠진 스택은, 레지스트리가
    // 생긴 뒤에는 버리고 다시 만든다 (툴팁 인첸트 줄 누락 방지)
    if (stackCache[key] !== undefined && stackCacheNoReg[key] && regAccess()) {
      delete stackCache[key]
      delete stackCacheNoReg[key]
      tipCache = {}
    }
    if (stackCache[key] !== undefined) return stackCache[key]
    // ⚠ makeStack(서버 지급용) 금지 — 인첸트 컴포넌트를 클라이언트에서
    //   Item.of 로 파싱하면 잡히지 않는 예외로 렌더가 죽는다(2026-12-16).
    var st = null
    var ra = regAccess()
    try {
      st = TA.makeDisplayStack(itemId, count, rec.comps, ra)
      if (st) {
        try { if (st.isEmpty()) st = null } catch (e2) { st = null }
      }
    } catch (e) {
      st = null
    }
    if (Object.keys(stackCache).length > 500) { stackCache = {}; stackCacheNoReg = {} }
    stackCache[key] = st
    if (!ra && /(enchantments|trim|instrument)=/.test(String(rec.comps || ''))) stackCacheNoReg[key] = 1
    return st
  }

  function drawItemAt(g, rec, cx, cy, scale) {
    if (!g || !rec || !isFinite(cx) || !isFinite(cy)) return
    var badKey = String(rec.itemId || rec.id || '') + '\u0001' + String(rec.comps || '')
    if (badItemKeys[badKey]) return
    var st = null
    try { st = stackFor(rec) } catch (e0) { st = null }
    if (!st) return
    var s = Number(scale) || 1
    if (!isFinite(s) || s <= 0) s = 1
    if (s > 4) s = 4
    var half = 8 * s
    var pushed = false
    var drawn = false
    try {
      g.pose().pushPose()
      pushed = true
      g.pose().translate(Math.round(cx - half), Math.round(cy - half), 0)
      g.pose().scale(s, s, 1)
      g.renderItem(st, 0, 0)
      drawn = true
    } catch (e) {
      // 이 아이템만 건너뛰고 나머지는 계속 그린다.
      // push 가 실패했는데 pop 하면 바깥 pose 스택이 깨져 렌더 크래시가 난다.
      badItemKeys[badKey] = 1
      try { console.error('[거래소] 아이템 그리기 실패, 건너뜀: ' + badKey + ' / ' + e) } catch (eLog) {}
    } finally {
      if (pushed) { try { g.pose().popPose() } catch (e2) {} }
    }
    if (drawn) drawIconDurability(g, rec, st, cx, cy, s)
  }

  // ══════════════════════════════════════════════════════════════
  // 호버 툴팁 — 인벤토리처럼 실제 아이템 설명 + 내구도
  //   표시용 스택에서 바닐라 툴팁 줄(인첸트·공격력·방어력·설명 등)을
  //   그대로 가져오고, 등급/강화와 내구도(수치+바)를 덧붙인다.
  //   인첸트 직접 세팅이 실패한 경우에만 문자열 인첸트 줄로 보완한다.
  // ══════════════════════════════════════════════════════════════
  var tipCtxCls = null
  var tipFlagCls = null
  var tipApiRetryAt = 0
  var tipApiWarned = false
  var tipCache = {}

  function cleanTipText(c) {
    var s = ''
    try { s = String(c.getString()) } catch (e) { s = String(c) }
    var out = ''
    for (var i = 0; i < s.length; i++) {
      if (s.charCodeAt(i) === 167) { i++; continue }
      out += s.charAt(i)
    }
    return out
  }

  function realTipLines(st) {
    if (!st) return null
    // 한 번 실패했다고 영구히 포기하지 않는다 — 월드/플레이어 준비 전
    // 첫 호버에서 실패하면 그 뒤로 계속 요약만 보이던 문제 방지
    if (tipApiRetryAt && nowMs() < tipApiRetryAt) return null
    var out = null
    try {
      if (!mc || !mc.level) return null
      if (!tipCtxCls) {
        tipCtxCls = Java.loadClass('net.minecraft.world.item.Item$TooltipContext')
        tipFlagCls = Java.loadClass('net.minecraft.world.item.TooltipFlag$Default')
      }
      var list = st.getTooltipLines(tipCtxCls.of(mc.level), mc.player, tipFlagCls.NORMAL)
      if (!list) return null
      out = []
      for (var i = 0; i < list.size() && i < 28; i++) out.push(cleanTipText(list.get(i)))
    } catch (e) {
      tipApiRetryAt = nowMs() + 5000
      tipCtxCls = null
      tipFlagCls = null
      if (!tipApiWarned) {
        tipApiWarned = true
        try { console.error('[거래소] 실제 툴팁 조회 실패, 5초 뒤 재시도: ' + e) } catch (eLog) {}
      }
      return null
    }
    return (out && out.length > 0) ? out : null
  }

  function compIntOf(comps, key) {
    var s = String(comps || '')
    var re = new RegExp('(^|[,\\[])(minecraft:)?' + key + '=(-?\\d+)')
    var m = s.match(re)
    return m ? parseInt(m[3], 10) : null
  }

  // 내구도 {remain, max, ratio, damaged} — 내구도 없는 아이템은 null
  function durabilityOf(rec, st) {
    var max = 0
    var dmg = 0
    var ok = false
    if (st) {
      try {
        max = Number(st.getMaxDamage())
        dmg = Number(st.getDamageValue())
        ok = isFinite(max) && isFinite(dmg)
      } catch (e) { ok = false }
    }
    if (!ok || !(max > 0)) {
      var cmax = compIntOf(rec ? rec.comps : '', 'max_damage')
      var cdmg = compIntOf(rec ? rec.comps : '', 'damage')
      if (cmax !== null && cmax > 0) max = cmax
      if (cdmg !== null) dmg = cdmg
      if (!(max > 0)) return null
    }
    if (!(dmg > 0)) dmg = 0
    if (dmg > max) dmg = max
    return { remain: max - dmg, max: max, ratio: (max - dmg) / max, damaged: dmg > 0 }
  }

  function durColorOf(ratio) {
    if (ratio > 0.5) return C.green
    if (ratio > 0.25) return (0xFF825100 | 0)
    return C.red
  }

  function isUnbreakable(rec) {
    return /(^|[,[])(minecraft:)?unbreakable=/.test(String(rec ? rec.comps || '' : ''))
  }

  // 아이콘 아래 바닐라식 내구도 바 (닳았을 때만)
  function drawIconDurability(g, rec, st, cx, cy, scale) {
    var d = durabilityOf(rec, st)
    if (!d || !d.damaged) return
    var w = Math.max(8, Math.round(13 * scale))
    var x = Math.round(cx - w / 2)
    var y = Math.round(cy + 6 * scale)
    var pushed = false
    try {
      g.pose().pushPose()
      pushed = true
      g.pose().translate(0, 0, 300)
      fillRect(g, x, y, w, 2, (0xE6080A0D | 0))
      fillRect(g, x, y, Math.max(1, Math.round(w * d.ratio)), 1, durColorOf(d.ratio))
    } catch (e) {} finally {
      if (pushed) { try { g.pose().popPose() } catch (eP) {} }
    }
  }

  function enhBonusText(itemId, enh) {
    if (!(enh > 0)) return ''
    var fs = null
    try { fs = global.ForgeShared } catch (e) { fs = null }
    if (!fs || typeof fs.bonusOfItem !== 'function') return ''
    var b = null
    try { b = fs.bonusOfItem(String(itemId || ''), enh, []) } catch (e2) { return '' }
    if (!b) return ''
    var parts = []
    if (b.atk > 0) parts.push('공격력 +' + (Math.round(b.atk * 100) / 100))
    if (b.armor > 0) parts.push('방어력 +' + (Math.round(b.armor * 100) / 100))
    if (b.minePct > 0) parts.push('채굴 +' + Math.round(b.minePct) + '%')
    return parts.join(' · ')
  }

  // 실제 툴팁 줄을 양피지 색으로 옮긴다 (첫 줄=이름은 호출 쪽에서 이미 넣음)
  function appendRealTipLines(lines, real, ench, name) {
    var i
    for (i = 0; i < ench.length; i++) {
      if (!real || real.indexOf(ench[i]) < 0) lines.push({ text: ench[i], color: C.blue })
    }
    if (!real) return
    var lastSpacer = true
    for (i = 1; i < real.length && lines.length < 24; i++) {
      var t = String(real[i] || '')
      if (!t.replace(/\s/g, '')) {
        if (!lastSpacer) { lines.push({ text: '', color: C.txtFaint, spacer: true }); lastSpacer = true }
        continue
      }
      if (t === name) continue
      // 고급 툴팁의 내구도 줄은 아래 바+수치로 대신 보여 준다
      if (/^내구도\s*[:：]?\s*\d+\s*\/\s*\d+/.test(t)) continue
      var col = C.txtDim
      if (ench.indexOf(t) >= 0) col = C.blue
      else if (/^\s*\+/.test(t)) col = C.blue
      else if (/^\s*-\d/.test(t)) col = C.red
      lines.push({ text: t, color: col })
      lastSpacer = false
    }
    while (lines.length > 0 && lines[lines.length - 1].spacer) lines.pop()
  }

  // comps 문자열에서 특정 컴포넌트 값 구간만 잘라낸다
  function compSegment(comps, key) {
    var s = String(comps || '')
    var re = new RegExp('(^|[,\\[])(minecraft:)?' + key + '=')
    var m = s.match(re)
    if (!m) return ''
    var start = m.index + m[0].length
    var depth = 0
    var inStr = false
    var escCh = false
    for (var i = start; i < s.length; i++) {
      var ch = s.charAt(i)
      if (inStr) {
        if (escCh) escCh = false
        else if (ch === '\\') escCh = true
        else if (ch === '"') inStr = false
        continue
      }
      if (ch === '"') { inStr = true; continue }
      if (ch === '[' || ch === '{') depth++
      else if (ch === ']' || ch === '}') {
        if (depth === 0) return s.substring(start, i)
        depth--
        if (depth === 0 && (s.charAt(start) === '[' || s.charAt(start) === '{')) {
          return s.substring(start, i + 1)
        }
      } else if (ch === ',' && depth === 0) return s.substring(start, i)
    }
    return s.substring(start)
  }

  function jsonTextFields(seg) {
    var out = []
    var re = /"text"\s*:\s*"((?:\\.|[^"\\])*)"/g
    var m = null
    while ((m = re.exec(seg)) !== null && out.length < 12) {
      try {
        var t = String(JSON.parse('"' + m[1] + '"'))
        t = t.replace(/§./g, '')
        if (t) out.push(t)
      } catch (e) {}
    }
    return out
  }

  // 표시용 스택이 버리는 lore·능력치 수정·포션 효과·상자 내용물을
  // comps 문자열에서 읽어 툴팁에 보완한다 (실제 툴팁에 이미 있으면 생략)
  function appendDroppedCompLines(lines, rec, real) {
    var comps = String(rec ? rec.comps || '' : '')
    if (!comps) return
    var joined = real ? real.join('\n') : ''
    var i
    var loreSeg = compSegment(comps, 'lore')
    if (loreSeg) {
      var loreLines = jsonTextFields(loreSeg)
      for (i = 0; i < loreLines.length; i++) {
        if (joined.indexOf(loreLines[i]) < 0) lines.push({ text: loreLines[i], color: C.purple })
      }
    }
    var attrSeg = compSegment(comps, 'attribute_modifiers')
    if (attrSeg && joined.indexOf('능력치') < 0) {
      var attrRe = /type\s*:\s*"([a-z0-9_.-]+:[a-z0-9_./-]+)"[^}]*?amount\s*:\s*(-?[0-9.]+)/g
      var am = null
      var shown = 0
      while ((am = attrRe.exec(attrSeg)) !== null && shown < 6) {
        var short = am[1].substring(am[1].indexOf(':') + 1).replace(/_/g, ' ')
        var amt = Number(am[2])
        lines.push({
          text: (amt >= 0 ? '+' : '') + amt + ' ' + short + ' (능력치 수정)',
          color: amt >= 0 ? C.blue : C.red
        })
        shown++
      }
      if (shown === 0) lines.push({ text: '능력치 수정 있음', color: C.txtDim })
    }
    var potSeg = compSegment(comps, 'potion_contents')
    if (potSeg && /custom_effects/.test(potSeg)) {
      var effRe = /id\s*:\s*"([a-z0-9_.-]+:[a-z0-9_./-]+)"/g
      var em = null
      var effs = []
      while ((em = effRe.exec(potSeg)) !== null && effs.length < 6) {
        effs.push(em[1].substring(em[1].indexOf(':') + 1).replace(/_/g, ' '))
      }
      if (effs.length) lines.push({ text: '효과: ' + effs.join(', '), color: C.blue })
    }
    var contSeg = compSegment(comps, 'container')
    if (contSeg) {
      var ids = contSeg.match(/id\s*:\s*"[a-z0-9_.-]+:[a-z0-9_./-]+"/g)
      if (ids && ids.length) {
        lines.push({ text: '내용물 ' + ids.length + '종 들어 있음', color: C.txtDim })
      }
    }
  }

  function appendDurabilityLine(lines, rec, st) {
    if (isUnbreakable(rec)) {
      for (var i = 0; i < lines.length; i++) {
        if (String(lines[i].text).indexOf('파괴 불가') >= 0) return
      }
      lines.push({ text: '파괴 불가', color: C.txtDim })
      return
    }
    var d = durabilityOf(rec, st)
    if (!d) return
    lines.push({
      text: '내구도 ' + d.remain + ' / ' + d.max,
      color: durColorOf(d.ratio),
      bar: d.ratio
    })
  }

  // 개수 배지 — renderItem 은 GUI 깊이(z≈150)로 그려져 z=0 글자가 아이콘 뒤에 깔린다.
  // 배지를 z=250 으로 올려 아이콘 앞에, 어두운 배경 위에 그린다.
  function drawCountBadge(g, font, count, rightX, y) {
    var txt = String(count)
    var w = strW(font, txt) + 4
    var x = Math.round(rightX - w)
    var pushed = false
    try {
      g.pose().pushPose(); pushed = true
      g.pose().translate(0, 0, 250)
      fillRect(g, x, y, w, 10, (0xE6082A22 | 0))
      fillRect(g, x, y, w, 1, (0x802EE6B0 | 0))
      drawRight(g, font, txt, rightX - 2, y + 1, WHITE, false)
    } catch (e) {
    } finally {
      if (pushed) { try { g.pose().popPose() } catch (e2) {} }
    }
  }
  // 아이템 이름 한글화 — 서버가 보낸 이름은 영어 호버명이라, 한글 이름이 아니면
  // 클라이언트 언어 이름으로 다시 조회한다 (상점 거래기록과 같은 방식).
  var displayNameCache = {}
  function displayName(rec) {
    if (!rec) return ''
    var raw = String(rec.name || '')
    if (/[가-힣]/.test(raw)) return raw
    var itemId = String(rec.itemId || rec.id || '')
    var key = itemId + '\u0001' + String(rec.comps || '')
    if (displayNameCache[key] !== undefined) return displayNameCache[key]
    var n = ''
    try {
      var st = stackFor(rec)
      if (st && !st.isEmpty()) n = String(st.getHoverName().getString())
    } catch (e) { n = '' }
    if (n && !/[가-힣]/.test(n)) {
      // custom_name 에 영어 기본명이 박혀 있으면(등급 시스템 등) 컴포넌트
      // 없는 기본 스택의 한글 이름으로 바꾼다. 유저가 지은 다른 이름은 유지.
      try {
        var baseSt = TA.makeDisplayStack(itemId, 1, '', regAccess())
        if (baseSt && !baseSt.isEmpty()) {
          var baseName = String(baseSt.getHoverName().getString())
          if (baseName && /[가-힣]/.test(baseName) && (n === raw || !raw)) n = baseName
        }
      } catch (eBase) {}
    }
    if (!n) n = raw || itemId
    if (Object.keys(displayNameCache).length > 500) displayNameCache = {}
    displayNameCache[key] = n
    return n
  }

  // ── 구매 주문 이름 검색: 전체 아이템 한글 이름 색인 (한 번만 구축) ──
  var itemIndex = null
  function buildItemIndex() {
    if (itemIndex) return itemIndex
    var out = []
    try {
      var list = Item.getTypeList()
      var n = 0
      try { n = Number(list.size()) } catch (eSize) { n = 0 }
      for (var i = 0; i < n; i++) {
        var id = String(list.get(i) || '')
        if (!id || id === 'minecraft:air' || id.indexOf(':') < 0) continue
        var name = ''
        try {
          var st = TA.makeDisplayStack(id, 1, '', regAccess())
          if (st && !st.isEmpty()) name = String(st.getHoverName().getString())
        } catch (eItem) { name = '' }
        out.push({ id: id, name: name || id, comps: '', count: 1, grade: '', enh: 0 })
      }
    } catch (eList) {
      try { console.error('[거래소] 아이템 목록 구축 실패: ' + eList) } catch (eLog) {}
    }
    itemIndex = out
    return out
  }

  function searchItems(query) {
    var q = String(query || '').trim().toLowerCase()
    if (!q) return []
    var idx = buildItemIndex()
    var exact = []
    var starts = []
    var contains = []
    for (var i = 0; i < idx.length; i++) {
      var it = idx[i]
      var nm = it.name.toLowerCase()
      if (nm === q) exact.push(it)
      else if (nm.indexOf(q) === 0) starts.push(it)
      else if (nm.indexOf(q) >= 0 || it.id.toLowerCase().indexOf(q) >= 0) contains.push(it)
      if (exact.length + starts.length + contains.length >= 200) break
    }
    return exact.concat(starts).concat(contains)
  }

  function nowMs() {
    try { var n = Date.now(); if (n) return Number(n) } catch (e) {}
    return 0
  }

  var McSoundEvents = null
  try { McSoundEvents = Java.loadClass('net.minecraft.sounds.SoundEvents') } catch (eS) { McSoundEvents = null }
  var McSimpleSound = null
  try { McSimpleSound = Java.loadClass('net.minecraft.client.resources.sounds.SimpleSoundInstance') } catch (eSS) { McSimpleSound = null }

  function soundField(name) {
    if (!McSoundEvents) return null
    try {
      var v = McSoundEvents[name]
      if (v === undefined || v === null) return null
      try { if (typeof v.value === 'function') return v.value() } catch (e1) {}
      return v
    } catch (e3) { return null }
  }

  function playSfx(name, pitch, volume) {
    try { var ra = (typeof global !== 'undefined' && global) ? global.RaksAudio : null; if (ra && ra.cli && typeof ra.cli.playUi === 'function') return ra.cli.playUi(name, pitch) } catch (eRa) {}   // 🔊 18번 사운드 믹서: UI 배율(0~100%) 곱해 재생 — 실패/음소거 시 아래 원래 경로
    try {
      var ev = soundField(name)
      if (!ev) return false
      var p = Number(pitch)
      if (!p || p <= 0 || isNaN(p)) p = 1
      var vol = Number(volume)
      if (!vol || vol <= 0 || isNaN(vol)) vol = 1
      try {
        if (McSimpleSound && mc && typeof mc.getSoundManager === 'function') {
          var mgr = mc.getSoundManager()
          if (mgr) {
            var inst = null
            try { inst = McSimpleSound.forUI(ev, p) } catch (e4) { inst = McSimpleSound.forUI(ev, p, vol) }
            if (inst) { mgr.play(inst); return true }
          }
        }
      } catch (e5) {}
      try {
        if (mc && mc.player && typeof mc.player.playSound === 'function') {
          mc.player.playSound(ev, vol, p)
          return true
        }
      } catch (e6) {}
      return false
    } catch (eAll) { return false }
  }

  var SFX = {
    click: [['UI_BUTTON_CLICK', 1.0, 0.30]],
    tab: [['UI_BUTTON_CLICK', 1.18, 0.28], ['NOTE_BLOCK_PLING', 1.85, 0.10]],
    open: [['UI_TOAST_IN', 1.02, 0.30], ['AMETHYST_BLOCK_CHIME', 1.32, 0.16]],
    buy: [['PLAYER_LEVELUP', 1.0, 0.8], ['AMETHYST_BLOCK_CHIME', 1.5, 0.5]],
    fail: [['NOTE_BLOCK_BASS', 0.7, 0.30], ['ANVIL_LAND', 0.6, 0.25]],
    money: [['NOTE_BLOCK_PLING', 2.0, 0.22], ['AMETHYST_BLOCK_CHIME', 1.6, 0.2]]
  }

  function playSfxSet(key) {
    var set = SFX[key]
    if (!set) return
    for (var i = 0; i < set.length; i++) playSfx(set[i][0], set[i][1], set[i][2])
  }

  // ══════════════════════════════════════════════════════════════
  // 레이아웃 — 인벤토리 9탭 일체형 (다크 베이지 & 올리브)
  //   설계 좌표 = GUI 논리 픽셀 1:1 · 블록 608x316 = [왼쪽 9탭 독 48] + [거래소 창 560x316]
  //   화면이 작으면 통째로 k 배율로 줄이고 가운데 정렬한다 (pose translate + scale)
  // ══════════════════════════════════════════════════════════════
  var WIN_W = 560
  var WIN_H = 316
  var TAB_W = 48
  var TAB_H = 28
  var TAB_GAP = 2
  var TAB_STEP = TAB_H + TAB_GAP
  var TAB_STRIP_H = (SIDE_BASE_TABS.length - 1) * TAB_STEP + TAB_H   // 9탭 최대 기준(차원별 7 또는 8)
  var DOCK_X = -TAB_W
  // 2026-12-20 형락님: 위 6탭은 창 맨 위에서 시작 · '메뉴' 탭 1개만 창 맨 아래 고정
  var DOCK_TOP = 14
  var DOCK_BOTTOM = 14
  var DOCK_Y = DOCK_TOP                                          // 14 — 첫 탭(캐릭터) 위 여백
  var DOCK_MENU_Y = WIN_H - DOCK_BOTTOM - TAB_H                 // 316 → 274
  var CARD_H = 28
  var ROWS = 6

  function modalGeom() {
    var w = 448
    var h = 244
    var x = Math.floor((WIN_W - w) / 2)     // 56
    var y = Math.floor((WIN_H - h) / 2)     // 36
    var pad = 10
    var cell = 24
    var cols = 6
    var rows = 4
    var gridW = cols * cell + (cols - 1) * 2
    var gridH = rows * (cell + 2) - 2
    var rightX = x + pad + gridW + 16
    var gridY = y + 60
    return {
      x: x, y: y, w: w, h: h, rightX: rightX,
      gridX: x + pad, gridY: gridY, gridW: gridW, gridH: gridH,
      cell: cell, cols: cols, rows: rows,
      itemSearch: { x: x + pad, y: y + 40, w: gridW, h: 14 },
      sideY: gridY, sideW: 78, sideH: 18,
      priceBox: { x: rightX, y: gridY + 44, w: 104, h: 15 },
      qtyBox: { x: rightX + 112, y: gridY + 44, w: 54, h: 15 },
      infoY: gridY + 68,
      ok: { x: x + w - pad - 92, y: y + h - pad - 20, w: 92, h: 20 },
      cancel: { x: x + w - pad - 92 - 6 - 52, y: y + h - pad - 20, w: 52, h: 20 }
    }
  }

  var LAYOUT = (function () {
    var pad = 12
    var tabY = 32
    var tabH = 20
    var filterY = 56
    var filterH = 16
    var bodyY = 76
    var statusY = 288
    var statusH = 14
    var bodyH = statusY - 4 - bodyY     // 208
    var leftW = 272
    var gap = 6
    var detailX = pad + leftW + gap     // 290
    var rightW = WIN_W - pad - detailX  // 258
    var actBtnY = bodyY + bodyH - 24    // 260
    var qtyY = actBtnY - 20             // 240
    return {
      x: 0, y: 0, w: WIN_W, h: WIN_H, pad: pad,
      titleX: 34, titleY: 11, divX: 84, subX: 90, subY: 12,
      close: { x: WIN_W - pad - 16, y: 9, w: 16, h: 16 },
      tabY: tabY, tabH: tabH, tabX: pad, tabW: 64, tabGap: 3,
      regBtn: { x: WIN_W - pad - 86, y: tabY, w: 86, h: tabH },
      mailBtn: { x: WIN_W - pad - 86 - 5 - 64, y: tabY, w: 64, h: tabH },
      filterY: filterY, filterH: filterH,
      search: { x: pad, y: filterY, w: 124, h: filterH },
      catX: pad + 130, catY: filterY, catGap: 2, catH: filterH,
      catW: [32, 32, 58, 44, 32],
      sortBtn: { x: WIN_W - pad - 84, y: filterY, w: 84, h: filterH },
      bodyY: bodyY, bodyH: bodyH,
      list: { x: pad, y: bodyY, w: leftW, h: bodyH },
      detail: { x: detailX, y: bodyY, w: rightW, h: bodyH },
      status: { x: pad, y: statusY, w: WIN_W - pad * 2, h: statusH },
      modal: modalGeom(),
      qtyBox: { x: detailX + 36, y: qtyY, w: 52, h: 14 },
      qtyMinus: { x: detailX + 90, y: qtyY, w: 18, h: 14 },
      qtyPlus: { x: detailX + 110, y: qtyY, w: 18, h: 14 },
      qtyMax: { x: detailX + 130, y: qtyY, w: 38, h: 14 },
      actBtn: { x: detailX + 8, y: actBtnY, w: rightW - 16, h: 20 }
    }
  })()

  // 화면 배치 — [독 48 + 창 560] x 316 을 화면에 맞춰 축소 · 가운데 정렬 (Ranking · Shop 과 같은 식)
  var SL = { k: 1, ox: 0, oy: 0 }
  function screenLayout(sw, sh) {
    var totalW = TAB_W + WIN_W
    var k = 1
    var availW = sw - 6
    var availH = sh - 4
    if (totalW > availW || WIN_H > availH) {
      k = Math.min(availW / totalW, availH / WIN_H)
      if (k < 0.5) k = 0.5
    }
    SL.k = k
    SL.ox = Math.round((sw - totalW * k) / 2 + TAB_W * k)
    SL.oy = Math.round((sh - WIN_H * k) / 2)
    return SL
  }

  // ══════════════════════════════════════════════════════════════
  // 상태
  // ══════════════════════════════════════════════════════════════
  function newState() {
    return {
      meName: '',
      isOp: false,
      balance: -1,
      orders: [],
      inv: [],
      feePct: Math.max(0, TA.numOf(E.FEE_PCT, 5)),
      maxOrders: Math.max(0, Math.floor(TA.numOf(E.MAX_ORDERS, 0))),
      pendingCount: 0,
      msg: '',
      tab: 'sell',        // sell | buy | mine | logs
      logs: [],
      logPage: 0,
      page: 0,
      cat: 'all',
      sort: String(SORTS[0].id),
      search: '',
      selId: '',
      qtyForId: '',       // 수량 입력칸이 어느 주문용으로 초기화됐는지
      fillSlot: -1,       // 구매 주문에 팔 때 고른 내 가방 슬롯
      hoverTip: null,
      skew: 0,
      modal: null,        // null | { kind:'register', side:'sell'|'buy', slot:-1, invScroll:0, price:'', qty:'', expect:null }
      // 위젯
      searchBox: null,
      qtyBox: null,
      priceBox: null,
      regQtyBox: null,
      itemSearchBox: null,
      lastMsgAt: 0
    }
  }

  // ordersText 한 줄: [id, side, itemId, count, origCount, comps, name,
  //   grade, enh, price, ownerName, category, createdAt, expireAt, mine]
  function decodeOrder(line) {
    var f = TA.unpackRec(line)
    if (f.length < 14) return null
    var comps = String(f[5])
    // 등급/강화는 컴포넌트(custom_data)에서 다시 읽는다 — 표시 위조 방지
    var meta = comps ? TA.metaOf(comps) : { grade: '', enh: 0 }
    var grade = meta.grade
    if (!grade && f[7] && TA.gradeName(String(f[7])) !== '미확인') grade = String(f[7])
    var enh = meta.enh > 0 ? meta.enh : clampInt(TA.numOf(f[8], 0), 0, 20)
    var count = Math.max(0, Math.floor(TA.numOf(f[3], 0)))
    var orig = Math.max(count, Math.floor(TA.numOf(f[4], count)))
    return {
      id: String(f[0]),
      idNum: Math.floor(TA.numOf(f[0], 0)),
      side: String(f[1]) === 'buy' ? 'buy' : 'sell',
      itemId: String(f[2]),
      count: count,
      origCount: orig,
      comps: comps,
      name: String(f[6] || f[2]),
      grade: grade,
      enh: enh,
      price: Math.max(0, Math.floor(TA.numOf(f[9], 0))),
      owner: String(f[10]),
      category: String(f[11] || 'etc'),
      createdAt: Math.floor(TA.numOf(f[12], 0)),
      expireAt: Math.floor(TA.numOf(f[13], 0)),
      mine: f.length > 14 && String(f[14]) === '1',
      key: String(f[2]) + '\u0001' + TA.compsKey(comps)
    }
  }

  function decodeOrders(text) {
    var lines = TA.splitLines(text)
    var out = []
    for (var i = 0; i < lines.length; i++) {
      var o = decodeOrder(lines[i])
      if (o) out.push(o)
    }
    return out
  }

  function decodeInv(text) {
    var lines = TA.splitLines(text)
    var out = []
    for (var i = 0; i < lines.length && out.length < 200; i++) {
      var f = TA.unpackRec(lines[i])
      if (f.length < 7) continue
      var slot = Math.floor(TA.numOf(f[0], -1))
      var id = String(f[1] || '')
      if (!(slot >= 0 && slot <= 200)) continue
      if (!id || id.indexOf(':') < 0) continue
      out.push({
        slot: slot,
        id: id,
        count: Math.max(1, Math.min(999, Math.floor(TA.numOf(f[2], 1)))),
        comps: String(f[3] || ''),
        name: String(f[4] || f[1]),
        grade: String(f[5] || ''),
        enh: Math.floor(TA.numOf(f[6], 0)),
        key: id + '\u0001' + TA.compsKey(f[3])
      })
    }
    return out
  }

  function rowsOf(L) {
    var r = L.list
    var n = Math.floor((r.h - 18) / (CARD_H + 1))
    return Math.max(3, Math.min(ROWS, n))
  }

  function remainOf(st, o) {
    if (!(o.expireAt > 0)) return -1
    var now = nowMs() + Number(st.skew || 0)
    return Math.max(0, Number(o.expireAt) - now)
  }

  function myOrderCount(st) {
    var n = 0
    for (var i = 0; i < st.orders.length; i++) if (st.orders[i].mine) n++
    return n
  }

  function visibleOrders(st) {
    var out = []
    var q = String(st.search || '').toLowerCase()
    for (var i = 0; i < st.orders.length; i++) {
      var o = st.orders[i]
      if (st.tab === 'mine') { if (!o.mine) continue }
      else if (o.side !== st.tab) continue
      if (st.cat !== 'all' && o.category !== st.cat) continue
      if (q) {
        if (displayName(o).toLowerCase().indexOf(q) < 0 && String(o.name).toLowerCase().indexOf(q) < 0 &&
            String(o.owner).toLowerCase().indexOf(q) < 0) continue
      }
      out.push(o)
    }
    out.sort(function (a, b) {
      if (st.sort === 'expensive' || st.sort === 'high' || st.sort === 'price_desc') {
        return (b.price - a.price) || (b.idNum - a.idNum)
      }
      if (st.sort === 'new' || st.sort === 'latest') {
        return (b.createdAt - a.createdAt) || (b.idNum - a.idNum)
      }
      if (st.sort === 'end' || st.sort === 'expire') return a.expireAt - b.expireAt
      // cheap / low / price_asc / 그 외 기본값: 가격 낮은순
      return (a.price - b.price) || (b.idNum - a.idNum)
    })
    return out
  }

  function findById(st, id) {
    var want = String(id)
    for (var i = 0; i < st.orders.length; i++) {
      if (st.orders[i].id === want) return st.orders[i]
    }
    return null
  }

  // 구매 주문과 동일 아이템(아이디+컴포넌트)인 내 가방 슬롯들
  function matchingInv(st, o) {
    var out = []
    if (!o) return out
    for (var i = 0; i < st.inv.length; i++) {
      if (st.inv[i].key === o.key) out.push(st.inv[i])
    }
    return out
  }

  // 지금 유효한 판매 슬롯 — 고른 슬롯이 사라졌으면 첫 동일 아이템으로
  function effectiveFillRec(st, o) {
    var m = matchingInv(st, o)
    if (m.length === 0) return null
    for (var i = 0; i < m.length; i++) if (m[i].slot === st.fillSlot) return m[i]
    return m[0]
  }

  // 이 주문에서 한 번에 체결할 수 있는 최대 수량
  function maxQtyOf(st, o) {
    if (!o) return 0
    if (o.side === 'buy' && !o.mine) {
      var rec = effectiveFillRec(st, o)
      if (!rec) return 0
      return Math.min(o.count, rec.count)
    }
    return o.count
  }

  function feeOfTotal(st, total) {
    var t = Math.max(0, Math.floor(Number(total) || 0))
    var fee = Math.floor(t * Math.max(0, Number(st.feePct) || 0) / 100)
    return Math.min(t, fee)
  }

  function invRecOf(st, slot) {
    for (var i = 0; i < st.inv.length; i++) if (st.inv[i].slot === slot) return st.inv[i]
    return null
  }

  // ══════════════════════════════════════════════════════════════
  // 화면
  // ══════════════════════════════════════════════════════════════
  var activeExchange = null
  var idemSeq = 0

  function newIdem() {
    idemSeq++
    return 'x' + idemSeq + '-' + nowMs() + '-' + Math.floor(Math.random() * 1000000000)
  }

  function openExchangeScreen(st) {
    var scr = null
    var L0 = LAYOUT

    // 모든 액션에 클릭마다 고유한 idem nonce 를 붙인다
    function send(act, extra) {
      var payload = extra || {}
      payload.act = act
      payload.idem = newIdem()
      try { if (mc.player) mc.player.sendData(CH_ACT, payload) } catch (e) {}
    }

    function setMsg(st2, text) {
      st2.msg = String(text || '')
      st2.lastMsgAt = nowMs()
    }

    function fail(st2, text) {
      setMsg(st2, text)
      playSfxSet('fail')
    }

    function qtyValue(st2) {
      var raw = st2.qtyBox ? String(st2.qtyBox.getValue() || '') : ''
      return TA.parseMoney(raw)
    }

    function setQty(st2, n) {
      try { if (st2.qtyBox) st2.qtyBox.setValue(String(Math.max(1, Math.floor(Number(n) || 1)))) } catch (e) {}
    }

    function doAction(st2, action) {
      if (!action) return
      var o = null
      if (action === 'mailbox') {
        send('mailbox')
        playSfxSet('tab')
        return
      }
      if (action.indexOf('tab:') === 0) {
        var tab = action.substring(4)
        if (tab !== 'sell' && tab !== 'buy' && tab !== 'mine' && tab !== 'logs') return
        st2.tab = tab
        st2.page = 0
        st2.selId = ''
        st2.fillSlot = -1
        playSfxSet('tab')
        return
      }
      if (action === 'log_prev') { st2.logPage = Math.max(0, st2.logPage - 1); playSfxSet('click'); return }
      if (action === 'log_next') { st2.logPage = st2.logPage + 1; playSfxSet('click'); return }
      if (action.indexOf('cat:') === 0) {
        st2.cat = action.substring(4)
        st2.page = 0
        playSfxSet('click')
        return
      }
      if (action === 'sort') {
        var idx = 0
        for (var s = 0; s < SORTS.length; s++) if (SORTS[s].id === st2.sort) idx = s
        st2.sort = String(SORTS[(idx + 1) % SORTS.length].id)
        st2.page = 0
        playSfxSet('click')
        return
      }
      if (action === 'prev') {
        st2.page = Math.max(0, st2.page - 1)
        playSfxSet('click')
        return
      }
      if (action === 'next') {
        st2.page = st2.page + 1
        playSfxSet('click')
        return
      }
      if (action === 'refresh') {
        send('refresh')
        playSfxSet('click')
        return
      }
      if (action.indexOf('sel:') === 0) {
        st2.selId = action.substring(4)
        st2.fillSlot = -1
        playSfxSet('click')
        return
      }
      if (action.indexOf('fillslot:') === 0) {
        st2.fillSlot = Math.floor(Number(action.substring(9)))
        playSfxSet('click')
        return
      }
      if (action.indexOf('qty:') === 0) {
        o = findById(st2, st2.selId)
        if (!o || o.mine) return
        var maxQ = Math.max(1, maxQtyOf(st2, o))
        var cur = qtyValue(st2)
        if (cur < 1) cur = 1
        var what = action.substring(4)
        if (what === 'max') setQty(st2, maxQ)
        else setQty(st2, clampInt(cur + Math.floor(Number(what) || 0), 1, maxQ))
        playSfxSet('click')
        return
      }
      if (action === 'register') {
        if (st2.inv.length === 0 && st2.tab !== 'buy') {
          fail(st2, '가방이 비어 있습니다.')
          return
        }
        if (st2.maxOrders > 0 && myOrderCount(st2) >= st2.maxOrders) {
          fail(st2, '내 주문이 최대 ' + st2.maxOrders + '개입니다. 기존 주문을 취소해 주세요.')
          return
        }
        st2.modal = {
          kind: 'register',
          side: st2.tab === 'buy' ? 'buy' : 'sell',
          slot: -1, invScroll: 0, price: '', qty: '', expect: null, itemQuery: '', pickedItem: null, searchScroll: 0
        }
        try { if (st2.priceBox) st2.priceBox.setValue('') } catch (eP) {}
        try { if (st2.regQtyBox) st2.regQtyBox.setValue('') } catch (eQ) {}
        try { if (st2.itemSearchBox) st2.itemSearchBox.setValue('') } catch (eS) {}
        playSfxSet('open')
        return
      }
      if (action.indexOf('pick:') === 0) {
        var slot = Math.floor(Number(action.substring(5)))
        if (!(slot >= 0) || !st2.modal) return
        var rec = invRecOf(st2, slot)
        if (!rec) return
        st2.modal.slot = slot
        // 기대 아이템 스냅샷 — 등록 시 서버가 expectId 로 대조한다
        st2.modal.expect = { id: rec.id, count: rec.count, key: rec.key }
        // 수량 기본값: 고른 슬롯 수량 (구매 주문은 템플릿이라 이후 수정 가능)
        try { if (st2.regQtyBox) st2.regQtyBox.setValue(String(rec.count)) } catch (eQ2) {}
        st2.modal.qty = String(rec.count)
        playSfxSet('click')
        return
      }
      if (action.indexOf('pick_item:') === 0) {
        if (!st2.modal) return
        var pid = action.substring(10)
        var found = null
        var idx2 = buildItemIndex()
        for (var pi = 0; pi < idx2.length; pi++) if (idx2[pi].id === pid) { found = idx2[pi]; break }
        if (!found) return
        st2.modal.pickedItem = { id: found.id, name: found.name, comps: '', count: 1, grade: '', enh: 0 }
        st2.modal.slot = -1
        st2.modal.expect = null
        if (!TA.parseMoney(st2.modal.qty)) {
          try { if (st2.regQtyBox) st2.regQtyBox.setValue('1') } catch (eQ3) {}
          st2.modal.qty = '1'
        }
        playSfxSet('click')
        return
      }
      if (action.indexOf('side:') === 0) {
        if (!st2.modal) return
        var side = action.substring(5)
        if (side !== 'sell' && side !== 'buy') return
        st2.modal.side = side
        playSfxSet('click')
        return
      }
      if (action === 'reg_ok') {
        if (!st2.modal) return
        var m = st2.modal
        var picked = invRecOf(st2, m.slot)
        var byName = Boolean(m.side === 'buy' && !picked && m.pickedItem)
        if (!picked && !byName) {
          fail(st2, m.side === 'buy' ? '구매할 아이템을 골라 주세요. (가방 또는 이름 검색)' : '팔 아이템을 골라 주세요.')
          return
        }
        if (byName) picked = m.pickedItem
        var price = TA.parseMoney(m.price)
        var minPrice = Math.max(1, Math.floor(TA.numOf(E.MIN_PRICE, 1)))
        if (price < minPrice) {
          fail(st2, '개당 가격을 ' + TA.fmtMoney(minPrice) + '원 이상 숫자로 입력해 주세요.')
          return
        }
        var maxPrice = Math.floor(TA.numOf(E.MAX_PRICE, 0))
        if (maxPrice > 0 && price > maxPrice) {
          fail(st2, '개당 가격이 너무 큽니다. (최대 ' + TA.fmtMoney(maxPrice) + '원)')
          return
        }
        var qty = TA.parseMoney(m.qty)
        if (qty < 1) {
          fail(st2, '수량을 숫자로 입력해 주세요.')
          return
        }
        if (m.side === 'sell' && qty > picked.count) {
          fail(st2, '수량은 고른 슬롯의 ' + picked.count + '개 이하여야 합니다.')
          return
        }
        var maxQty = Math.floor(TA.numOf(E.MAX_QTY, 0))
        if (maxQty > 0 && qty > maxQty) {
          fail(st2, '수량이 너무 큽니다. (최대 ' + TA.fmtMoney(maxQty) + '개)')
          return
        }
        var total = price * qty
        if (!isFinite(total) || total > 9007199254740991) {
          fail(st2, '총액이 너무 큽니다.')
          return
        }
        if (m.side === 'buy' && st2.balance >= 0 && st2.balance < total) {
          fail(st2, '예치할 잔액이 부족합니다. (필요 ' + TA.fmtMoney(total) + '원)')
          return
        }
        if (m.pending && nowMs() - Number(m.pendingAt || 0) < 5000) return
        if (byName) {
          send('place_buy_item', { itemId: picked.id, price: price, qty: qty, expectId: picked.id })
        } else {
          send(m.side === 'buy' ? 'place_buy' : 'place_sell', {
            slot: m.slot, price: price, qty: qty, expectId: picked.id
          })
        }
        // 서버 응답이 올 때까지 모달을 유지한다 — 성공하면 applyState 가
        // 닫고, 실패하면 입력 그대로 다시 등록할 수 있다
        m.pending = true
        m.pendingAt = nowMs()
        playSfxSet('click')
        return
      }
      if (action === 'reg_cancel') {
        st2.modal = null
        playSfxSet('click')
        return
      }
      if (action === 'fill') {
        o = findById(st2, st2.selId)
        if (!o) return
        if (o.mine) {
          fail(st2, '내 주문과는 체결할 수 없습니다.')
          return
        }
        var fq = qtyValue(st2)
        if (fq < 1) {
          fail(st2, '수량을 숫자로 입력해 주세요.')
          return
        }
        if (fq > o.count) {
          fail(st2, '잔량이 ' + o.count + '개뿐입니다.')
          setQty(st2, o.count)
          return
        }
        var fillSlot = -1
        if (o.side === 'buy') {
          var rec2 = effectiveFillRec(st2, o)
          if (!rec2) {
            fail(st2, '가방에 동일 아이템이 없습니다.')
            return
          }
          if (fq > rec2.count) {
            fail(st2, '고른 슬롯에 ' + rec2.count + '개뿐입니다.')
            setQty(st2, rec2.count)
            return
          }
          fillSlot = rec2.slot
        } else {
          var need = o.price * fq
          if (st2.balance >= 0 && st2.balance < need) {
            fail(st2, '잔액이 부족합니다. (필요 ' + TA.fmtMoney(need) + '원)')
            return
          }
        }
        send('fill', { id: o.id, slot: fillSlot, qty: fq, expectId: o.itemId })
        playSfxSet(o.side === 'buy' ? 'money' : 'buy')
        return
      }
      if (action === 'cancel_order') {
        o = findById(st2, st2.selId)
        if (!o) return
        if (!o.mine && !st2.isOp) {
          fail(st2, '내 주문만 취소할 수 있습니다.')
          return
        }
        send('cancel', { id: o.id, expectId: o.itemId })
        playSfxSet('click')
        return
      }
    }

    // 입력칸은 가상 좌표(설계 px)에 고정 — 렌더 때 pose(translate+scale) 안에서 같이 그린다
    function syncWidgets(st2, sel) {
      var vis = []
      function show(b, on) {
        if (!b) return
        try { b.setVisible(Boolean(on)) } catch (e1) { try { b.visible = Boolean(on) } catch (e1b) {} }
        if (on) vis.push(b)
      }
      show(st2.searchBox, !st2.modal)
      // 수량칸: 남의 주문을 골랐을 때만 (내 주문은 취소 단추만)
      show(st2.qtyBox, Boolean(!st2.modal && st2.tab !== 'logs' && sel && !sel.mine))
      var showReg = Boolean(st2.modal && st2.modal.kind === 'register')
      show(st2.priceBox, showReg)
      show(st2.regQtyBox, showReg)
      show(st2.itemSearchBox, Boolean(showReg && st2.modal.side === 'buy'))
      var focused = null
      try { focused = scr.getFocused() } catch (eF) { focused = null }
      if (focused && vis.indexOf(focused) < 0) {
        try { scr.setFocused(null) } catch (eF2) {}
      }
    }

    scr = new JavaAdapter(McScreen, {
      init() {
        this.super$init()
        var L = L0

        var sb = styleBox(new McEditBox(this.font, L.search.x + 4, L.search.y + 3, L.search.w - 8, 12, Text.of('검색')))
        try { sb.setMaxLength(24) } catch (e1) {}
        try { sb.setValue(String(st.search || '')) } catch (e2) {}
        try { sb.setHint(Text.of('아이템·주문자 검색')) } catch (e3) {}
        // addRenderableWidget 금지: 직접 그리기와 겹쳐 글자가 두 겹이 된다 (포커스는 클릭에서 수동 지정)
        st.searchBox = sb

        var qb = styleBox(new McEditBox(this.font, L.qtyBox.x + 4, L.qtyBox.y + 2, L.qtyBox.w - 8, 12, Text.of('수량')))
        try { qb.setMaxLength(9) } catch (e5) {}
        try { qb.setValue('1') } catch (e6) {}
        try { qb.setHint(Text.of('수량')) } catch (e7) {}
        // addRenderableWidget 금지: 직접 그리기와 겹쳐 글자가 두 겹이 된다 (포커스는 클릭에서 수동 지정)
        st.qtyBox = qb

        var pb = styleBox(new McEditBox(this.font, L.modal.priceBox.x + 4, L.modal.priceBox.y + 2, L.modal.priceBox.w - 8, 12, Text.of('개당 가격')))
        try { pb.setMaxLength(12) } catch (e9) {}
        try { pb.setHint(Text.of('개당 가격')) } catch (e10) {}
        // addRenderableWidget 금지: 직접 그리기와 겹쳐 글자가 두 겹이 된다 (포커스는 클릭에서 수동 지정)
        st.priceBox = pb

        var rb = styleBox(new McEditBox(this.font, L.modal.qtyBox.x + 4, L.modal.qtyBox.y + 2, L.modal.qtyBox.w - 8, 12, Text.of('수량')))
        try { rb.setMaxLength(9) } catch (e12) {}
        try { rb.setHint(Text.of('수량')) } catch (e13) {}
        // addRenderableWidget 금지: 직접 그리기와 겹쳐 글자가 두 겹이 된다 (포커스는 클릭에서 수동 지정)
        st.regQtyBox = rb

        var ib = styleBox(new McEditBox(this.font, L.modal.itemSearch.x + 4, L.modal.itemSearch.y + 3, L.modal.itemSearch.w - 8, 11, Text.of('아이템 이름 검색')))
        try { ib.setMaxLength(32) } catch (e14) {}
        try { ib.setHint(Text.of('한글 이름으로 검색 (예: 빵)')) } catch (e15) {}
        st.itemSearchBox = ib
      },

      renderBackground(g, mx, my, partialTick) {},

      render(g, mx, my, partialTick) {
       var clicks = []
       try {
        this.super$renderBackground(g, mx, my, partialTick)
        var font = this.font
        var st2 = st
        var L = L0
        var Ls = screenLayout(this.width, this.height)
        var k = Ls.k
        var vmx = (mx - Ls.ox) / k
        var vmy = (my - Ls.oy) / k

        st2.hoverTip = null
        // 위젯 → 상태
        if (st2.searchBox && !st2.modal) {
          var sv = ''
          try { sv = String(st2.searchBox.getValue() || '') } catch (e0) { sv = st2.search }
          if (sv !== st2.search) { st2.search = sv; st2.page = 0 }
        }
        if (st2.modal && st2.modal.kind === 'register') {
          try { if (st2.priceBox) st2.modal.price = String(st2.priceBox.getValue() || '') } catch (e1) {}
          try { if (st2.regQtyBox) st2.modal.qty = String(st2.regQtyBox.getValue() || '') } catch (e2) {}
          try {
            if (st2.itemSearchBox) {
              var iq = String(st2.itemSearchBox.getValue() || '')
              if (iq !== st2.modal.itemQuery) { st2.modal.itemQuery = iq; st2.modal.searchScroll = 0 }
            }
          } catch (e3) {}
        }

        var list = visibleOrders(st2)
        var rows = rowsOf(L)
        var pages = Math.max(1, Math.ceil(list.length / rows))
        st2.page = clampInt(st2.page, 0, pages - 1)
        // 선택이 목록에서 사라졌으면(체결 완료·만료·필터) 첫 주문으로
        var sel = null
        for (var i = 0; i < list.length; i++) {
          if (list[i].id === String(st2.selId)) { sel = list[i]; break }
        }
        if (!sel && list.length > 0) {
          sel = list[0]
          st2.selId = sel.id
          st2.fillSlot = -1
        }
        if (!sel) st2.selId = ''
        // 주문이 바뀌면 수량 입력칸을 1로 초기화 (새로고침으로는 안 건드린다)
        if (sel && st2.qtyForId !== sel.id) {
          st2.qtyForId = sel.id
          try { if (st2.qtyBox) st2.qtyBox.setValue('1') } catch (eQ) {}
        }

        syncWidgets(st2, sel)

        // 어두운 배경
        fillRect(g, 0, 0, this.width, this.height, C.dim)

        // ── 가상 캔버스(독 48 + 창 560x316) — pose 로 통째로 옮기고 줄인다 ──
        var pushed = false
        try {
          g.pose().pushPose()
          pushed = true
          g.pose().translate(Ls.ox, Ls.oy, 0)
          if (k !== 1) g.pose().scale(k, k, 1)
        } catch (ePose) {}

        try {
          drawWindow(g)
          drawDock(g, font, vmx, vmy, clicks)
          drawHeader(g, font, L, st2, vmx, vmy, clicks)
          drawTabs(g, font, L, st2, list.length, vmx, vmy, clicks)
          if (st2.tab === 'logs') {
            drawLogs(g, font, L, st2, vmx, vmy, clicks)
          } else {
            drawFilters(g, font, L, st2, vmx, vmy, clicks)
            drawCards(g, font, L, st2, list, rows, vmx, vmy, clicks)
            drawDetail(g, font, L, st2, sel, vmx, vmy, clicks)
          }
          drawStatus(g, font, L, st2, vmx, vmy, clicks)

          if (st2.modal) drawRegisterModal(g, font, L, st2, vmx, vmy, clicks)

          // 입력칸 — 등록 창 입력칸은 모달 위 레이어에 그린다 (가상 좌표 · pose 안)
          drawWidgetAt(g, st2.searchBox, vmx, vmy, partialTick, 0)
          drawWidgetAt(g, st2.qtyBox, vmx, vmy, partialTick, 0)
          drawWidgetAt(g, st2.priceBox, vmx, vmy, partialTick, 320)
          drawWidgetAt(g, st2.regQtyBox, vmx, vmy, partialTick, 320)
          drawWidgetAt(g, st2.itemSearchBox, vmx, vmy, partialTick, 320)
        } catch (eDraw) {
          try { console.error('[거래소] 그리기 오류: ' + eDraw) } catch (eLog1) {}
        }
        if (pushed) { try { g.pose().popPose() } catch (ePop) {} }

        if (st2.hoverTip) drawTooltip(g, font, mx, my, this.width, this.height, st2.hoverTip)
       } catch (eRender) {
        try { console.error('[거래소] 그리기 오류: ' + eRender) } catch (eLog2) {}
       }
        this.__clicks = clicks
      },

      mouseClicked(mx, my, button) {
       try {
        if (button !== 0) return this.super$mouseClicked(mx, my, button)
        var st2 = st
        var inModal = Boolean(st2.modal)
        var Ls = screenLayout(this.width, this.height)
        var vx = (mx - Ls.ox) / Ls.k
        var vy = (my - Ls.oy) / Ls.k
        if (this.__clicks) {
          for (var i = this.__clicks.length - 1; i >= 0; i--) {
            var a = this.__clicks[i]
            if (!hit(vx, vy, a.x, a.y, a.w, a.h)) continue
            if (inModal && a.modal !== true) continue
            if (a.action === 'close') {
              if (inModal) {
                st2.modal = null
                playSfxSet('click')
              } else {
                mc.setScreen(null)
              }
              return true
            }
            if (a.action === 'modal_bg') {
              st2.modal = null
              return true
            }
            if (a.action === 'modal_panel') {
              return true // 모달 안쪽 클릭은 닫지 않는다
            }
            if (a.action === 'modal_focus') {
              // 가격/수량 입력칸 클릭 시 포커스만 주고 모달은 닫지 않는다
              var which = String(a.which || '')
              var focusBox = null
              if (which === 'price') focusBox = st2.priceBox
              else if (which === 'regqty') focusBox = st2.regQtyBox
              else if (which === 'qty') focusBox = st2.qtyBox
              else if (which === 'search') focusBox = st2.searchBox
              else if (which === 'itemsearch') focusBox = st2.itemSearchBox
              if (focusBox) {
                try { this.setFocused(focusBox) } catch (eF) {}
                try { focusBox.mouseClicked(vx, vy, button) } catch (eClk) {}
              }
              return true
            }
            if (a.action && a.action.indexOf('dock:') === 0) {
              // 왼쪽 9탭 독 — Life 와 같은 경로로 그 화면을 연다
              if (inModal) return true
              playSfxSet('tab')
              switchSideTab(a.action.substring(5))
              return true
            }
            if (a.action) doAction(st2, a.action)
            return true
          }
        }
        return this.super$mouseClicked(mx, my, button)
       } catch (eClick) {
        // 클릭 핸들러 예외는 그대로 게임 크래시가 된다 — 여기서 끊는다
        try { console.error('[거래소] 클릭 오류: ' + eClick) } catch (eLog) {}
        return true
       }
      },

      mouseScrolled(mx, my, sx, sy) {
       try {
        var st2 = st
        var L = L0
        var Ls = screenLayout(this.width, this.height)
        var vx = (mx - Ls.ox) / Ls.k
        var vy = (my - Ls.oy) / Ls.k
        if (st2.modal && st2.modal.kind === 'register') {
          var mg = L.modal
          if (hit(vx, vy, mg.gridX, mg.gridY, mg.gridW, mg.gridH)) {
            if (st2.modal.side === 'buy' && String(st2.modal.itemQuery || '').trim()) {
              var resN = searchItems(st2.modal.itemQuery).length
              var maxS = Math.max(0, resN - 8)
              st2.modal.searchScroll = clampInt(clampInt(st2.modal.searchScroll, 0, maxS) + (sy < 0 ? 1 : -1), 0, maxS)
              return true
            }
            var maxStart = Math.max(0, 41 - (mg.cols * mg.rows))
            st2.modal.invScroll = clampInt(clampInt(st2.modal.invScroll, 0, maxStart) + (sy < 0 ? mg.cols : -mg.cols), 0, maxStart)
            return true
          }
          return false
        }
        if (hit(vx, vy, L.list.x, L.list.y, L.list.w, L.list.h)) {
          var list = visibleOrders(st2)
          var pages = Math.max(1, Math.ceil(list.length / rowsOf(L)))
          st2.page = clampInt(st2.page + (sy < 0 ? 1 : -1), 0, pages - 1)
          return true
        }
        return false
       } catch (eScroll) {
        try { console.error('[거래소] 스크롤 오류: ' + eScroll) } catch (eLog) {}
        return true
       }
      },

      keyPressed(keyCode, scanCode, modifiers) {
       try {
        var st2 = st
        if (keyCode === 256) {
          if (st2.modal) {
            st2.modal = null
            return true
          }
          mc.setScreen(null)
          return true
        }
        var focused = null
        try { focused = this.getFocused() } catch (eFoc) { focused = null }
        var typing = Boolean(focused && (focused === st2.searchBox || focused === st2.qtyBox ||
          focused === st2.priceBox || focused === st2.regQtyBox || focused === st2.itemSearchBox))
        if (!typing) {
          try { if (st2.searchBox && st2.searchBox.isFocused()) typing = true } catch (eF1) {}
          try { if (st2.qtyBox && st2.qtyBox.isFocused()) typing = true } catch (eF2) {}
          try { if (st2.priceBox && st2.priceBox.isFocused()) typing = true } catch (eF3) {}
          try { if (st2.regQtyBox && st2.regQtyBox.isFocused()) typing = true } catch (eF4) {}
          try { if (st2.itemSearchBox && st2.itemSearchBox.isFocused()) typing = true } catch (eF5) {}
        }
        if (keyCode === 257) {
          if (st2.modal && focused && focused === st2.itemSearchBox) return true
          if (st2.modal) {
            doAction(st2, 'reg_ok')
            return true
          }
          // 수량 입력 중 Enter = 체결
          if (focused && focused === st2.qtyBox) {
            doAction(st2, 'fill')
            return true
          }
        }
        if (!st2.modal && keyCode === 82 && !typing) {
          // 입력 중이면 'r' 은 글자다 — 새로고침으로 가로채지 않는다
          doAction(st2, 'refresh')
          return true
        }
        return this.super$keyPressed(keyCode, scanCode, modifiers)
       } catch (eKey) {
        try { console.error('[거래소] 키 오류: ' + eKey) } catch (eLog) {}
        return true
       }
      },

      charTyped(ch, modifiers) {
        try { return this.super$charTyped(ch, modifiers) } catch (eChar) {
          try { console.error('[거래소] 문자 입력 오류: ' + eChar) } catch (eLog) {}
          return true
        }
      },

      removed() {},
      isPauseScreen() { return false }
    }, Text.of('서버 거래소'))

    try { scr.__exchangeState = st } catch (eS) {}
    try { scr.__exchangeSend = send } catch (eS2) {}
    return scr
  }

  function openExchange(st) {
    var scr = openExchangeScreen(st)
    mc.setScreen(scr)
    activeExchange = scr
    playSfxSet('open')
  }

  // ══════════════════════════════════════════════════════════════
  // 그리기 — 창 · 왼쪽 9탭 독 · 머리 · 탭 · 필터
  // ══════════════════════════════════════════════════════════════
  function drawWindow(g) {
    if (!txNine(g, 'win9', 0, 0, WIN_W, WIN_H)) {
      vgrad(g, 0, 0, WIN_W, WIN_H, (0xF00F1115 | 0), (0xEC0B0C0F | 0))
      box(g, 0, 0, WIN_W, WIN_H, (0x33FFFFFF | 0))
      box(g, 5, 5, WIN_W - 10, WIN_H - 10, (0x0FFFFFFF | 0))
    }
  }

  // 왼쪽 독 한 칸 — 모노 다크 글래스 알약 (선택 = 에메랄드 유리 + 글로우 + 에메랄드 글리프)
  function drawSideTabOne(g, font, x, y, tab, sel, hov) {
    var cx = x + TAB_W / 2
    var glyph = DOCK_ICON[String(tab.id)] || 'grid'
    var label = fitText(font, tab.label, TAB_W - 4)
    if (sel) {
      txGlow(g, cx, y + TAB_H / 2, TAB_W - 2, TAB_H + 14, 52, 211, 153, 0.30)
      if (!txNine(g, 'cardSel', x, y, TAB_W, TAB_H)) {
        fillRect(g, x, y, TAB_W, TAB_H, (0xD9122A24 | 0))
        box(g, x, y, TAB_W, TAB_H, EMERALD_HI)
      }
      if (!txIcon(g, glyph, cx, y + 9, 14, EMERALD_HI, 1)) dot(g, cx, y + 9, 3, EMERALD_HI)
      drawCenter(g, font, label, cx, y + 17, WHITE, false)
      return
    }
    if (!txNine(g, hov ? 'chipHov' : 'glassSoft', x, y, TAB_W, TAB_H)) {
      fillRect(g, x, y, TAB_W, TAB_H, T(255, 255, 255, hov ? 0.085 : 0.05))
      box(g, x, y, TAB_W, TAB_H, T(255, 255, 255, hov ? 0.26 : 0.10))
    }
    if (!txIcon(g, glyph, cx, y + 9, 14, T(255, 255, 255, hov ? 0.88 : 0.62), 1)) dot(g, cx, y + 9, 3, MUTED)
    drawCenter(g, font, label, cx, y + 17, hov ? WHITE : MUTED, false)
  }

  function drawDock(g, font, mx, my, clicks) {
    var i = 0
    var hovIdx = -1
    var rects = []
    var tabs = sideTabsNow()
    var n = tabs.length
    for (i = 0; i < n; i++) {
      var r = { x: DOCK_X, y: (i === n - 1) ? DOCK_MENU_Y : (DOCK_Y + i * TAB_STEP), w: TAB_W, h: TAB_H }
      rects.push(r)
      var sel = (tabs[i].id === 'menu')
      var hov = !sel && hit(mx, my, r.x, r.y, r.w, r.h)
      if (hov) { hovIdx = i; continue }
      drawSideTabOne(g, font, r.x, r.y, tabs[i], sel, false)
    }
    if (hovIdx >= 0) drawSideTabOne(g, font, rects[hovIdx].x, rects[hovIdx].y, tabs[hovIdx], false, true)
    for (i = 0; i < n; i++) {
      if (tabs[i].id === 'menu') continue
      var ar = rects[i]
      clicks.push({ x: ar.x, y: ar.y, w: ar.w, h: ar.h, action: 'dock:' + tabs[i].id })
    }
  }

  // 사이드 독의 다른 탭을 누르면 — Life_Client_v18 의 탭 전환(tapTab)으로 그 화면을 연다
  function runCommand(cmd) {
    var c = String(cmd === undefined || cmd === null ? '' : cmd)
    if (c.charAt(0) === '/') c = c.substring(1)
    try { if (global.UiLoading) global.UiLoading.beforeCommand(c) } catch (eUL) {}
    try { mc.player.connection.sendCommand(c); return true } catch (e) {}
    try { mc.player.connection.sendUnsignedCommand(c); return true } catch (e2) {}
    return false
  }

  function switchSideTab(id) {
    if (!id || id === 'menu') return true
    var cli = null
    try { var core = global.MapCore; cli = core ? core.cli : null } catch (e0) { cli = null }
    if (cli && typeof cli.tapTab === 'function') {
      try { if (cli.tapTab(id)) return true } catch (e1) {}
    }
    // 폴백 — Life_Client_v18 이 없을 때도 탭이 동작하게 (Ranking · Shop 과 같은 순서)
    if (id === 'character') {
      try {
        var InvScr = Java.loadClass('net.minecraft.client.gui.screens.inventory.InventoryScreen')
        mc.setScreen(new InvScr(mc.player))
        return true
      } catch (e2) {}
      try { mc.setScreen(null) } catch (e3) {}
      return true
    }
    if (id === 'shop') {
      try { try { if (global.UiLoading) global.UiLoading.beforeChannel('shop:refresh') } catch (eUL) {}; mc.player.sendData('shop:refresh', {}); return true } catch (e4) {}
      return runCommand('상점')
    }
    if (id === 'mail') return runCommand('우편함')
    if (id === 'life') {
      try { try { if (global.UiLoading) global.UiLoading.beforeChannel('life:request_open') } catch (eUL) {}; mc.player.sendData('life:request_open', {}); return true } catch (e5) {}
      return runCommand('생활')
    }
    if (id === 'stats' || id === 'skill' || id === 'codex' || id === 'menu' || id === 'adventureshop') {
      try {
        var mc0 = global.MenuCore
        if (mc0 && mc0.cli && typeof mc0.cli.openTab === 'function' && mc0.cli.openTab(id)) return true
      } catch (eM) {}
      if (id === 'menu') return runCommand('메뉴')
      return false
    }
    if (id === 'map') {
      // 지도는 RRPG 대륙지도 하나로 통일 (2026-12-20)
      try {
        var rw = global.RRPGWorld
        if (rw && rw.cli && typeof rw.cli.open === 'function' && rw.cli.open()) return true
      } catch (e6) {}
      return runCommand('대륙지도')
    }
    if (id === 'party') {
      try {
        var ps = global.PartyShared
        var pc = ps ? ps.cli : null
        if (pc && typeof pc.requestOpen === 'function' && pc.requestOpen()) return true
      } catch (e7) {}
      return runCommand('파티')
    }
    if (id === 'attendance') return runCommand('출석')
    if (id === 'ranking') return runCommand('랭킹')
    return false
  }

  // 어두운 유리 칩 배경 — off/hover (9-slice 또는 fill 폴백)
  function chipBg(g, r, hov) {
    if (txNine(g, hov ? 'chipHov' : 'chipOff', r.x, r.y, r.w, r.h)) return true
    fillRect(g, r.x, r.y, r.w, r.h, T(255, 255, 255, hov ? 0.085 : 0.045))
    box(g, r.x, r.y, r.w, r.h, T(255, 255, 255, hov ? 0.26 : 0.14))
    return false
  }

  // 원형 닫기 단추 — 어두운 유리 원 + 흰 X 글리프
  function drawClose(g, font, x, y, s, hovered) {
    if (hovered) txGlow(g, x + s / 2, y + s / 2, s * 2.6, s * 2.6, 255, 255, 255, 0.15)
    if (!txNine(g, 'closeC', x, y, s, s)) {
      roundRect(g, x, y, s, s, Math.max(2, Math.floor(s / 2) - 1), (0xFF1B1E24 | 0), (0x57FFFFFF | 0))
    }
    if (!txIcon(g, 'x', x + s / 2, y + s / 2, Math.round(s * 0.58), hovered ? WHITE : T(255, 255, 255, 0.88), 1)) {
      drawCenter(g, font, 'X', x + s / 2, y + Math.round((s - 8) / 2), hovered ? WHITE : MUTED, false)
    }
  }

  // 아이콘 + 글자 고스트 칩 (우편함 · 정렬 · 새로고침)
  function drawGhostChip(g, font, r, label, icon, col, colHov, hov) {
    chipBg(g, r, hov)
    var iw = icon ? 11 : 0
    var gap = icon ? 3 : 0
    var txt = fitText(font, label, r.w - 8 - iw - gap)
    var total = iw + gap + strW(font, txt)
    var sx = r.x + Math.round((r.w - total) / 2)
    var cy = r.y + r.h / 2
    if (icon) txIcon(g, icon, sx + iw / 2, cy, 11, hov ? colHov : col, 1)
    drawStr(g, font, txt, sx + iw + gap, r.y + Math.round((r.h - 8) / 2), hov ? colHov : col, false)
  }

  // 지갑 잔액 판 — 금테 어두운 유리 + 원화 아이콘 + 금색 금액
  function drawMoneyChip(g, font, right, y, st) {
    var txt = (st.balance < 0) ? '잔액 ?' : (TA.fmtMoneyShort(st.balance) + '원')
    var w = Math.max(70, strW(font, txt) + 30)
    var x = Math.round(right - w)
    var h = 16
    if (!txNine(g, 'wallet', x, y, w, h)) {
      vgrad(g, x, y, w, h, (0xE014161B | 0), (0xE00E1014 | 0))
      box(g, x, y, w, h, (0x57F0C878 | 0))
    }
    if (!txMoney(g, x + 11, y + 8, 12)) dot(g, x + 11, y + 8, 2, GOLD)
    drawRight(g, font, txt, x + w - 7, y + 4, st.balance < 0 ? RED : GOLD_HI, false)
    return w
  }

  function drawHeader(g, font, L, st, mx, my, clicks) {
    txGlow(g, 21, 15, 28, 28, 52, 211, 153, 0.40)
    if (!txIcon(g, 'coins', 21, 15, 16, EMERALD_HI, 1)) dot(g, 21, 15, 4, EMERALD_HI)
    drawStr(g, font, '서버 거래소', L.titleX, L.titleY, WHITE, false)
    fillRect(g, L.divX, 9, 1, 13, T(255, 255, 255, 0.16))
    drawStr(g, font, 'SERVER EXCHANGE', L.subX, L.subY, FAINT, false)

    // 잔액 판 — 닫기 단추 왼쪽
    var c = L.close
    drawMoneyChip(g, font, c.x - 8, 9, st)

    // 닫기
    var hov = hit(mx, my, c.x, c.y, c.w, c.h)
    drawClose(g, font, c.x, c.y, c.w, hov)
    clicks.push({ x: c.x, y: c.y, w: c.w, h: c.h, action: 'close' })
  }

  // 칩 단추 — 켜짐 = 에메랄드 알약(어두운 글자) · 꺼짐 = 어두운 유리 칩
  function drawChipBtn(g, font, r, label, on, hov, col) {
    if (!txNine(g, on ? 'chipOn' : (hov ? 'chipHov' : 'chipOff'), r.x, r.y, r.w, r.h)) {
      fillRect(g, r.x, r.y, r.w, r.h, on ? EMERALD : T(255, 255, 255, hov ? 0.085 : 0.045))
      box(g, r.x, r.y, r.w, r.h, on ? EMERALD_HI : T(255, 255, 255, hov ? 0.26 : 0.14))
    }
    var col2 = (col !== undefined && col !== null) ? col : (on ? DARK_TXT : (hov ? WHITE : MUTED))
    drawCenter(g, font, fitText(font, label, r.w - 6), r.x + r.w / 2, r.y + Math.round((r.h - 8) / 2), col2, false)
  }

  // ── 거래 기록 (상점 거래기록 방식) ──
  function decodeLogs(text) {
    var out = []
    var lines = TA.splitLines(text)
    for (var i = 0; i < lines.length; i++) {
      var f = TA.unpackRec(lines[i])
      if (f.length < 7) continue
      out.push({ time: f[0], player: f[1], action: f[2], itemId: f[3],
        count: Math.floor(TA.numOf(f[4], 0)), amount: Math.floor(TA.numOf(f[5], 0)), label: f[6] })
    }
    return out
  }
  function logActionColor(a) {
    if (a === '구매') return GOLD
    if (a === '판매') return EMERALD_HI
    if (a === '만료') return RED
    return MUTED
  }
  function drawLogs(g, font, L, st, mx, my, clicks) {
    // 검색칸 홈 — 기록도 같은 검색어로 거른다
    if (!txNine(g, 'field', L.search.x, L.search.y, L.search.w, L.search.h)) {
      fillRect(g, L.search.x, L.search.y, L.search.w, L.search.h, (0xB808090C | 0))
      box(g, L.search.x, L.search.y, L.search.w, L.search.h, (0x24FFFFFF | 0))
    }
    clicks.push({ x: L.search.x, y: L.search.y, w: L.search.w, h: L.search.h, action: 'modal_focus', which: 'search' })
    drawStr(g, font, '거래 기록 검색', L.search.x + L.search.w + 8, L.filterY + 4, FAINT, false)
    var x = L.list.x, y = L.bodyY, w = L.detail.x + L.detail.w - x
    var h = L.status.y - 3 - y
    var ok = txNine(g, 'panel', x, y, w, h)
    if (!ok) { vgrad(g, x, y, w, h, (0xE00F1115 | 0), (0xE00B0D11 | 0)); box(g, x, y, w, h, (0x2EFFFFFF | 0)) }
    var cx = x + 12, cw = w - 24, cy = y + 8
    drawStr(g, font, '내 기록 ' + st.logs.length + '건', cx, cy, WHITE, false)
    var q = String(st.search || '').toLowerCase()
    var rows = []
    for (var i = 0; i < st.logs.length; i++) {
      var lg = st.logs[i]
      if (q && String(lg.label).toLowerCase().indexOf(q) < 0 &&
          String(lg.player).toLowerCase().indexOf(q) < 0 &&
          String(lg.action).indexOf(q) < 0 &&
          String(lg.itemId).toLowerCase().indexOf(q) < 0) continue
      rows.push(lg)
    }
    var hdrY = cy + 16
    var colPlayer = cx + 70, colAction = colPlayer + 64, colItem = colAction + 34
    drawStr(g, font, '시각', cx, hdrY, FAINT, false)
    drawStr(g, font, '상대', colPlayer, hdrY, FAINT, false)
    drawStr(g, font, '구분', colAction, hdrY, FAINT, false)
    drawStr(g, font, '아이템', colItem, hdrY, FAINT, false)
    drawRight(g, font, '금액', cx + cw, hdrY, FAINT, false)
    fillRect(g, cx, hdrY + 10, cw, 1, T(255, 255, 255, 0.10))
    var per = Math.max(5, Math.floor((h - 62) / 16))
    var pages = Math.max(1, Math.ceil(rows.length / per))
    st.logPage = clampInt(st.logPage, 0, pages - 1)
    if (rows.length === 0) drawCenter(g, font, '거래 기록이 없습니다.', x + w / 2, y + h / 2 - 4, FAINT, false)
    for (var li = 0; li < per; li++) {
      var idx = st.logPage * per + li
      if (idx >= rows.length) break
      var r = rows[idx]
      var ry = hdrY + 14 + li * 16
      if (li % 2 === 1) fillRect(g, cx, ry - 2, cw, 15, T(255, 255, 255, 0.035))
      drawStr(g, font, fitText(font, r.time, 66), cx, ry, FAINT, false)
      drawStr(g, font, fitText(font, r.player || '-', 60), colPlayer, ry, WHITE, false)
      var aCol = logActionColor(r.action)
      drawStr(g, font, r.action, colAction, ry, aCol, false)
      var amt = r.amount === 0 ? '-' : ((r.amount > 0 ? '+' : '-') + TA.fmtMoney(Math.abs(r.amount)) + '원')
      var amtW = strW(font, amt)
      var name = displayName({ itemId: r.itemId, name: r.label }) + ' x' + r.count
      drawStr(g, font, fitText(font, name, cw - (colItem - cx) - amtW - 12), colItem, ry, MUTED, false)
      drawRight(g, font, amt, cx + cw, ry, aCol, false)
    }
    var by = y + h - 20
    var pgLabel = (st.logPage + 1) + ' / ' + pages
    var pgW = strW(font, pgLabel) + 42
    var pgX = x + Math.floor((w - pgW) / 2)
    var prev = { x: pgX, y: by, w: 16, h: 14 }, next = { x: pgX + pgW - 16, y: by, w: 16, h: 14 }
    var hovP = hit(mx, my, prev.x, prev.y, prev.w, prev.h)
    var hovN = hit(mx, my, next.x, next.y, next.w, next.h)
    chipBg(g, prev, hovP)
    chipBg(g, next, hovN)
    txIcon(g, 'caretL', prev.x + prev.w / 2, by + 7, 9, hovP ? WHITE : MUTED, 1)
    txIcon(g, 'caretR', next.x + next.w / 2, by + 7, 9, hovN ? WHITE : MUTED, 1)
    drawCenter(g, font, pgLabel, pgX + pgW / 2, by + 3, WHITE, false)
    clicks.push({ x: prev.x, y: by, w: prev.w, h: prev.h, action: 'log_prev' })
    clicks.push({ x: next.x, y: by, w: next.w, h: next.h, action: 'log_next' })
    drawRight(g, font, '총 ' + rows.length + '건 표시 중', cx + cw, by + 3, FAINT, false)
  }

  function drawTabs(g, font, L, st, listCount, mx, my, clicks) {
    var mineN = myOrderCount(st)
    var tabs = [
      { id: 'sell', label: '판매 주문' },
      { id: 'buy', label: '구매 주문' },
      { id: 'mine', label: '내 주문' + (mineN > 0 ? ' ' + mineN : '') },
      { id: 'logs', label: '거래 기록' }
    ]
    var x = L.tabX
    for (var i = 0; i < tabs.length; i++) {
      var t = tabs[i]
      var on = (st.tab === t.id)
      var hov = hit(mx, my, x, L.tabY, L.tabW, L.tabH)
      if (on) txGlow(g, x + L.tabW / 2, L.tabY + L.tabH / 2, L.tabW * 0.9, L.tabH + 18, 52, 211, 153, 0.20)
      if (!txNine(g, on ? 'tabOn' : (hov ? 'tabHov' : 'tabOff'), x, L.tabY, L.tabW, L.tabH)) {
        bevel(g, x, L.tabY, L.tabW, L.tabH,
          on ? EMERALD : T(255, 255, 255, hov ? 0.09 : 0.05),
          on ? EMERALD : T(255, 255, 255, hov ? 0.09 : 0.05),
          on ? EMERALD_HI : T(255, 255, 255, hov ? 0.28 : 0.16))
      }
      drawCenter(g, font, fitText(font, t.label, L.tabW - 8), x + L.tabW / 2, L.tabY + 6,
        on ? DARK_TXT : (hov ? WHITE : MUTED), false)
      clicks.push({ x: x, y: L.tabY, w: L.tabW, h: L.tabH, action: 'tab:' + t.id })
      x = x + L.tabW + L.tabGap
    }
    // 목록 개수 — 탭과 우편함 사이
    var mb = L.mailBtn
    if (st.tab !== 'logs') drawRight(g, font, '주문 ' + listCount + '건', mb.x - 8, L.tabY + 6, FAINT, false)
    // 우편함 — 체결/반환은 우편으로 온다
    var mbHov = hit(mx, my, mb.x, mb.y, mb.w, mb.h)
    var pend = st.pendingCount > 0
    drawGhostChip(g, font, mb, '우편함' + (pend ? ' ' + st.pendingCount : ''), 'mail',
      pend ? GOLD_HI : MUTED, WHITE, mbHov)
    clicks.push({ x: mb.x, y: mb.y, w: mb.w, h: mb.h, action: 'mailbox' })
    // 주문 등록 — 에메랄드 기본 단추
    var rb = L.regBtn
    var hovR = hit(mx, my, rb.x, rb.y, rb.w, rb.h)
    txGlow(g, rb.x + rb.w / 2, rb.y + rb.h / 2, rb.w * 0.8, rb.h * 1.9, 52, 211, 153, 0.24)
    if (!txNine(g, hovR ? 'btnOnHov' : 'btnOn', rb.x, rb.y, rb.w, rb.h)) {
      bevel(g, rb.x, rb.y, rb.w, rb.h, hovR ? (0xFF48E2A8 | 0) : EMERALD, EMERALD, EMERALD_HI)
    }
    drawCenter(g, font, '+ 주문 등록', rb.x + rb.w / 2, rb.y + 6, DARK_TXT, false)
    clicks.push({ x: rb.x, y: rb.y, w: rb.w, h: rb.h, action: 'register' })
  }

  function drawFilters(g, font, L, st, mx, my, clicks) {
    // 검색칸 자리(어두운 유리 홈) — EditBox 가 위에 그려진다
    if (!txNine(g, 'field', L.search.x, L.search.y, L.search.w, L.search.h)) {
      fillRect(g, L.search.x, L.search.y, L.search.w, L.search.h, (0xB808090C | 0))
      box(g, L.search.x, L.search.y, L.search.w, L.search.h, (0x24FFFFFF | 0))
    }
    clicks.push({ x: L.search.x, y: L.search.y, w: L.search.w, h: L.search.h, action: 'modal_focus', which: 'search' })

    var x = L.catX
    for (var i = 0; i < CATEGORIES.length; i++) {
      var cat = CATEGORIES[i]
      var cw = (L.catW && L.catW[i]) ? L.catW[i] : 36
      var r = { x: x, y: L.catY, w: cw, h: L.catH }
      drawChipBtn(g, font, r, String(cat.label), st.cat === cat.id, hit(mx, my, r.x, r.y, r.w, r.h))
      clicks.push({ x: r.x, y: r.y, w: r.w, h: r.h, action: 'cat:' + cat.id })
      x = x + cw + L.catGap
    }
    // 정렬 — 누를 때마다 가격 낮은순 → 높은순 → 최신순 → 만료 임박
    var sb = L.sortBtn
    drawGhostChip(g, font, sb, sortLabelOf(st.sort), 'list', MUTED, WHITE, hit(mx, my, sb.x, sb.y, sb.w, sb.h))
    clicks.push({ x: sb.x, y: sb.y, w: sb.w, h: sb.h, action: 'sort' })
  }

  // ══════════════════════════════════════════════════════════════
  // 그리기 — 카드 목록
  // ══════════════════════════════════════════════════════════════
  function sideLabel(o) { return o.side === 'buy' ? '구매' : '판매' }
  function sideColor(o) { return o.side === 'buy' ? SKY_HI : EMERALD_HI }

  function drawCards(g, font, L, st, list, rows, mx, my, clicks) {
    var r = L.list
    var ok = txNine(g, 'panel', r.x, r.y, r.w, r.h)
    if (!ok) {
      vgrad(g, r.x, r.y, r.w, r.h, (0xE00F1115 | 0), (0xE00B0D11 | 0))
      box(g, r.x, r.y, r.w, r.h, (0x2EFFFFFF | 0))
    }
    var pages = Math.max(1, Math.ceil(list.length / rows))
    var page = clampInt(st.page, 0, pages - 1)
    var start = page * rows
    if (list.length === 0) {
      var empty1 = st.tab === 'mine' ? '올린 주문이 없습니다.'
        : (st.tab === 'buy' ? '조건에 맞는 구매 주문이 없습니다.' : '조건에 맞는 판매 주문이 없습니다.')
      txIcon(g, 'box', r.x + r.w / 2, r.y + r.h / 2 - 15, 20, T(255, 255, 255, 0.26), 1)
      drawCenter(g, font, empty1, r.x + r.w / 2, r.y + r.h / 2 - 1, MUTED, false)
      drawCenter(g, font, st.tab === 'mine' ? '[+ 주문 등록] 으로 첫 주문을 올려 보세요' : '검색어·분류를 바꿔 보세요',
        r.x + r.w / 2, r.y + r.h / 2 + 11, FAINT, false)
      return
    }
    for (var i = 0; i < rows; i++) {
      var idx = start + i
      if (idx >= list.length) break
      var o = list[idx]
      var ry = r.y + 4 + i * (CARD_H + 1)
      var on = (String(st.selId) === String(o.id))
      var hov = hit(mx, my, r.x + 3, ry, r.w - 6, CARD_H)
      if (on) txGlow(g, r.x + r.w / 2, ry + CARD_H / 2, r.w - 18, CARD_H + 14, 52, 211, 153, 0.14)
      if (!txNine(g, on ? 'cardSel' : (hov ? 'cardHov' : 'card'), r.x + 3, ry, r.w - 6, CARD_H)) {
        fillRect(g, r.x + 3, ry, r.w - 6, CARD_H, on ? (0xD9122A24 | 0) : (0xC6111318 | 0))
        box(g, r.x + 3, ry, r.w - 6, CARD_H, on ? EMERALD_HI : (hov ? GOLD_HI : (0x21FFFFFF | 0)))
      }
      // 아이콘 + 잔량
      drawItemAt(g, o, r.x + 15, ry + 14, 1)
      if (o.count > 1) drawCountBadge(g, font, o.count, r.x + 24, ry + 17)
      // 이름 (+ 내 주문 탭에서는 판매/구매 구분, 그 외 탭에서는 내 주문 표시)
      var nameCol = o.grade ? gradeCol(o.grade) : WHITE
      var badge = ''
      var badgeCol = GOLD_HI
      if (st.tab === 'mine') { badge = sideLabel(o); badgeCol = sideColor(o) }
      else if (o.mine) { badge = '내 주문'; badgeCol = GOLD_HI }
      // 오른쪽 두 줄(개당 가격 · 주문자/남은 시간)을 먼저 재서 왼쪽 글자의 최대 폭을 정한다 (겹침 0)
      var px = r.x + r.w - 10
      var priceTxt = '개당 ' + TA.fmtMoneyShort(o.price) + '원'
      var priceW = strW(font, priceTxt)
      var remain = remainOf(st, o)
      var remTxt = remain < 0 ? '' : (remain <= 0 ? '만료' : TA.fmtClock(remain))
      var remCol = remain >= 0 && remain < 3600000 ? RED : (remain < 6 * 3600000 ? GOLD : MUTED)
      var ownerTxt = o.mine ? '나' : o.owner
      var rightSub = remTxt ? (ownerTxt + ' · ' + remTxt) : ownerTxt
      var rsubSc = 0.85
      var rsubW = Math.min(96, strW(font, rightSub)) * rsubSc
      var leftX = r.x + 27
      var badgeW = badge ? strW(font, badge) + 5 : 0
      var nameMax = (px - priceW - 8) - leftX - (badge ? 4 + badgeW : 0)
      if (nameMax < 24) nameMax = 24
      var nm = fitText(font, displayName(o), nameMax)
      drawStr(g, font, nm, leftX, ry + 3, nameCol, false)
      if (badge) {
        var bx = leftX + strW(font, nm) + 4
        var bw = strW(font, badge) + 5
        if (!txFillTint(g, bx - 2, ry + 2, bw, 10, withAlpha(badgeCol, 0x2E))) {
          fillRect(g, bx - 2, ry + 2, bw, 10, (0x30223129 | 0))
        }
        drawStr(g, font, badge, bx, ry + 3, badgeCol, false)
      }
      // 아랫줄: 잔량/원래수량 · 총액 (오른쪽 주문자/시간 줄과 겹치지 않게 폭 제한)
      var sub = '잔량 ' + o.count + '/' + o.origCount + ' · 총 ' + TA.fmtMoneyShort(o.price * o.count) + '원'
      if (o.enh > 0) sub = '+' + o.enh + ' · ' + sub
      var subMax = (px - rsubW - 6) - leftX
      if (subMax < 24) subMax = 24
      drawStr(g, font, fitText(font, sub, subMax), leftX, ry + 15, MUTED, false)
      // 오른쪽: 개당 가격 · 주문자/남은 시간
      drawRight(g, font, fitText(font, priceTxt, 96), px, ry + 3, GOLD_HI, false)
      drawRightScaled(g, font, fitText(font, rightSub, 96), px, ry + 15, remCol, rsubSc)
      clicks.push({ x: r.x + 3, y: ry, w: r.w - 6, h: CARD_H, action: 'sel:' + o.id })
      if (hov) st.hoverTip = orderTip(o, st)
    }
    // 페이지
    if (pages > 1) {
      var py = r.y + r.h - 13
      txIcon(g, 'caretL', r.x + 9, py + 4, 10, MUTED, 1)
      clicks.push({ x: r.x + 3, y: py - 1, w: 11, h: 11, action: 'prev' })
      drawCenter(g, font, (page + 1) + ' / ' + pages, r.x + r.w / 2, py, WHITE, false)
      txIcon(g, 'caretR', r.x + r.w - 9, py + 4, 10, MUTED, 1)
      clicks.push({ x: r.x + r.w - 13, y: py - 1, w: 11, h: 11, action: 'next' })
    }
  }

  // ══════════════════════════════════════════════════════════════
  // 그리기 — 상세
  // ══════════════════════════════════════════════════════════════
  function infoRow(g, font, r, y, label, value, col) {
    drawStr(g, font, label, r.x + 10, y, FAINT, false)
    drawRight(g, font, fitText(font, value, r.w - 78), r.x + r.w - 10, y, col, false)
  }

  function drawDetail(g, font, L, st, o, mx, my, clicks) {
    var r = L.detail
    var ok = txNine(g, 'inset', r.x, r.y, r.w, r.h)
    if (!ok) {
      vgrad(g, r.x, r.y, r.w, r.h, (0xF0101216 | 0), (0xF00B0C10 | 0))
      box(g, r.x, r.y, r.w, r.h, (0x21FFFFFF | 0))
    }
    if (!o) {
      txIcon(g, 'coins', r.x + r.w / 2, r.y + r.h / 2 - 16, 20, T(255, 255, 255, 0.26), 1)
      drawCenter(g, font, '왼쪽에서 주문을 고르세요', r.x + r.w / 2, r.y + r.h / 2, FAINT, false)
      return
    }
    var compact = r.h < 160
    var slotSize = compact ? 24 : 28
    var sx = r.x + Math.floor((r.w - slotSize) / 2)
    var sy = r.y + 5
    // 등급 광택 전시대 — 글로우 + 슬롯 + 등급 색 링 (RS-A 전시대 방식)
    var gcol = o.grade ? gradeCol(o.grade) : null
    var gr = 0
    var gg = 0
    var gb = 0
    if (gcol !== null) {
      gr = (gcol >> 16) & 0xFF
      gg = (gcol >> 8) & 0xFF
      gb = gcol & 0xFF
      txGlow(g, sx + slotSize / 2, sy + slotSize / 2, slotSize * 2.0, slotSize * 2.0, gr, gg, gb, 0.26)
    }
    var drawn = txNine(g, 'slot', sx, sy, slotSize, slotSize)
    if (!drawn) {
      fillRect(g, sx, sy, slotSize, slotSize, (0xB80A0B0F | 0))
      box(g, sx, sy, slotSize, slotSize, (0x24FFFFFF | 0))
    }
    drawItemAt(g, o, sx + slotSize / 2, sy + slotSize / 2, compact ? 1.1 : 1.35)
    if (gcol !== null) txNineRgb(g, 'ringRar', sx, sy, slotSize, slotSize, gr, gg, gb, 0.46)
    if (o.count > 1) drawCountBadge(g, font, o.count, sx + slotSize - 1, sy + slotSize - 10)
    if (hit(mx, my, sx, sy, slotSize, slotSize)) st.hoverTip = orderTip(o, st)

    // 이름 · 등급 · 주문자
    var nameCol = o.grade ? gradeCol(o.grade) : WHITE
    drawCenter(g, font, fitText(font, displayName(o), r.w - 12), r.x + r.w / 2, sy + slotSize + 2, nameCol, false)
    var sub = [sideLabel(o) + ' 주문']
    if (o.grade) sub.push(TA.gradeName(o.grade))
    if (o.enh > 0) sub.push('+' + o.enh)
    sub.push(TA.categoryLabel(o.category))
    var ownerLabel = (o.side === 'buy' ? '구매자 ' : '판매자 ') + (o.mine ? '나' : o.owner)
    if (compact) sub.push(ownerLabel)
    drawCenter(g, font, fitText(font, sub.join(' · '), r.w - 12), r.x + r.w / 2, sy + slotSize + 13, sideColor(o), false)
    var infoTop = sy + slotSize + (compact ? 22 : 33)
    if (!compact) {
      drawCenter(g, font, fitText(font, ownerLabel, r.w - 12), r.x + r.w / 2, sy + slotSize + 23,
        o.mine ? GOLD_HI : MUTED, false)
    }

    // 아래 고정 영역의 맨 위 (정보 줄이 여기까지만 그려진다)
    var actY = L.actBtn.y
    var qtyY = L.qtyBox.y
    var hintY = qtyY - 11
    var stackTop = o.mine ? (actY - 12) : hintY
    var fillRec = null
    if (!o.mine && o.side === 'buy') {
      // 동일 아이템 슬롯 고르기 줄까지 자리를 잡는다
      stackTop = hintY - 38
      fillRec = effectiveFillRec(st, o)
    }

    var remain = remainOf(st, o)
    var remCol = remain >= 0 && remain < 3600000 ? RED : (remain >= 0 && remain < 6 * 3600000 ? GOLD : WHITE)
    var rows = []
    rows.push(['개당 가격', TA.fmtMoney(o.price) + '원', GOLD_HI])
    rows.push(['잔량', o.count + ' / ' + o.origCount + '개', WHITE])
    rows.push(['잔량 총액', TA.fmtMoney(o.price * o.count) + '원', WHITE])
    rows.push(['만료까지', remain < 0 ? '-' : (remain <= 0 ? '만료' : TA.fmtDuration(remain)), remCol])
    rows.push(['수수료', '판매자 ' + st.feePct + '%', FAINT])
    var lineH = 9
    var fit = Math.floor((stackTop - 2 - infoTop) / lineH)
    for (var ri = 0; ri < rows.length && ri < fit; ri++) {
      infoRow(g, font, r, infoTop + ri * lineH, rows[ri][0], rows[ri][1], rows[ri][2])
    }

    // 내 주문 — 취소만
    if (o.mine) {
      drawStr(g, font, fitText(font, '취소하면 남은 물량/예치금이 반환됩니다', r.w - 20),
        r.x + 10, actY - 11, FAINT, false)
      var cb = L.actBtn
      var hovC = hit(mx, my, cb.x, cb.y, cb.w, cb.h)
      if (!txNine(g, hovC ? 'btnDangerHov' : 'btnDanger', cb.x, cb.y, cb.w, cb.h)) {
        bevel(g, cb.x, cb.y, cb.w, cb.h, (0xB8FF7A70 | 0), (0xB8FF7A70 | 0), RED)
      }
      drawCenter(g, font, '주문 취소', cb.x + cb.w / 2, cb.y + 6, RED_SOFT, false)
      clicks.push({ x: cb.x, y: cb.y, w: cb.w, h: cb.h, action: 'cancel_order' })
      return
    }

    // 구매 주문 — 내 가방에서 동일 아이템 슬롯 고르기
    if (o.side === 'buy') {
      var matches = matchingInv(st, o)
      var labelY = hintY - 38
      var cellY = hintY - 28
      if (matches.length === 0) {
        drawStr(g, font, fitText(font, '가방에 동일 아이템이 없습니다', r.w - 20), r.x + 10, labelY, RED, false)
      } else {
        drawStr(g, font, '팔 아이템 고르기 (동일 아이템)', r.x + 10, labelY, MUTED, false)
        var cell = 16
        var maxCells = Math.max(1, Math.floor((r.w - 20) / (cell + 1)))
        var shown = Math.min(matches.length, maxCells)
        for (var mi = 0; mi < shown; mi++) {
          var rec = matches[mi]
          var cx = r.x + 10 + mi * (cell + 1)
          var isSel = fillRec && rec.slot === fillRec.slot
          if (!txNine(g, isSel ? 'slotSel' : 'slot', cx, cellY, cell, cell)) {
            fillRect(g, cx, cellY, cell, cell, (0xB80A0B0F | 0))
            box(g, cx, cellY, cell, cell, isSel ? EMERALD_HI : (0x24FFFFFF | 0))
          }
          drawItemAt(g, rec, cx + cell / 2, cellY + cell / 2, 0.8)
          if (rec.count > 1) drawCountBadge(g, font, rec.count, cx + cell - 1, cellY + cell - 10)
          clicks.push({ x: cx, y: cellY, w: cell, h: cell, action: 'fillslot:' + rec.slot })
          if (hit(mx, my, cx, cellY, cell, cell)) st.hoverTip = itemTip(rec)
        }
        if (matches.length > shown) {
          drawStr(g, font, '+' + (matches.length - shown), r.x + 10 + shown * (cell + 1) + 2, cellY + 4, FAINT, false)
        }
      }
    }

    // 수량에 따른 총액/수수료 안내
    var qtyRaw = st.qtyBox ? String(st.qtyBox.getValue() || '') : ''
    var qty = TA.parseMoney(qtyRaw)
    var hint
    if (qty < 1) {
      hint = '수량을 입력해 주세요 (최대 ' + maxQtyOf(st, o) + '개)'
    } else if (o.side === 'sell') {
      hint = '총액 ' + TA.fmtMoney(o.price * qty) + '원'
      if (st.balance >= 0) hint += ' · 잔액 ' + TA.fmtMoneyShort(st.balance) + '원'
    } else {
      var tot = o.price * qty
      hint = '총액 ' + TA.fmtMoney(tot) + '원 · 수수료 ' + st.feePct + '% · 받을 금액 ' +
        TA.fmtMoney(tot - feeOfTotal(st, tot)) + '원'
    }
    if (o.side === 'buy' && qty >= 1 && strW(font, hint) > r.w - 20) {
      // 좁은 상세 판 — 두 줄로 나눠 적는다 (받을 금액이 잘리지 않게)
      var tot2 = o.price * qty
      drawStr(g, font, fitText(font, '총액 ' + TA.fmtMoney(tot2) + '원 · 수수료 ' + st.feePct + '%', r.w - 20), r.x + 10, hintY - 10, FAINT, false)
      drawStr(g, font, fitText(font, '받을 금액 ' + TA.fmtMoney(tot2 - feeOfTotal(st, tot2)) + '원', r.w - 20), r.x + 10, hintY, GOLD_HI, false)
    } else {
      drawStr(g, font, fitText(font, hint, r.w - 20), r.x + 10, hintY, FAINT, false)
    }

    // 수량 입력줄 — EditBox 가 위에 그려진다
    drawStr(g, font, '수량', r.x + 10, qtyY + 3, MUTED, false)
    if (!txNine(g, 'field', L.qtyBox.x, L.qtyBox.y, L.qtyBox.w, L.qtyBox.h)) {
      fillRect(g, L.qtyBox.x, L.qtyBox.y, L.qtyBox.w, L.qtyBox.h, (0xB808090C | 0))
      box(g, L.qtyBox.x, L.qtyBox.y, L.qtyBox.w, L.qtyBox.h, (0x24FFFFFF | 0))
    }
    clicks.push({ x: L.qtyBox.x - 1, y: L.qtyBox.y - 1, w: L.qtyBox.w + 2, h: L.qtyBox.h + 2, action: 'modal_focus', which: 'qty' })
    drawChipBtn(g, font, L.qtyMinus, '-', false, hit(mx, my, L.qtyMinus.x, L.qtyMinus.y, L.qtyMinus.w, L.qtyMinus.h))
    clicks.push({ x: L.qtyMinus.x, y: L.qtyMinus.y, w: L.qtyMinus.w, h: L.qtyMinus.h, action: 'qty:-1' })
    drawChipBtn(g, font, L.qtyPlus, '+', false, hit(mx, my, L.qtyPlus.x, L.qtyPlus.y, L.qtyPlus.w, L.qtyPlus.h))
    clicks.push({ x: L.qtyPlus.x, y: L.qtyPlus.y, w: L.qtyPlus.w, h: L.qtyPlus.h, action: 'qty:+1' })
    drawChipBtn(g, font, L.qtyMax, '최대', false, hit(mx, my, L.qtyMax.x, L.qtyMax.y, L.qtyMax.w, L.qtyMax.h))
    clicks.push({ x: L.qtyMax.x, y: L.qtyMax.y, w: L.qtyMax.w, h: L.qtyMax.h, action: 'qty:max' })

    // 체결 단추 — 판매 주문이면 [구매], 구매 주문이면 [판매]
    var ab = L.actBtn
    var canFill = o.side === 'sell' || Boolean(fillRec)
    var hovA = hit(mx, my, ab.x, ab.y, ab.w, ab.h)
    if (canFill) txGlow(g, ab.x + ab.w / 2, ab.y + ab.h / 2, ab.w * 0.72, ab.h * 1.5, 52, 211, 153, 0.22)
    var actKey = canFill ? (hovA ? 'btnOnHov' : 'btnOn') : 'btnOff'
    if (!txNine(g, actKey, ab.x, ab.y, ab.w, ab.h)) {
      bevel(g, ab.x, ab.y, ab.w, ab.h,
        canFill ? (hovA ? (0xFF48E2A8 | 0) : EMERALD) : T(255, 255, 255, 0.035),
        canFill ? (hovA ? (0xFF48E2A8 | 0) : EMERALD) : T(255, 255, 255, 0.035),
        canFill ? EMERALD_HI : T(255, 255, 255, 0.10))
    }
    var actLabel = o.side === 'sell' ? '구매하기' : (canFill ? '판매하기' : '팔 아이템 없음')
    drawCenter(g, font, actLabel, ab.x + ab.w / 2, ab.y + 6, canFill ? DARK_TXT : FAINT, false)
    clicks.push({ x: ab.x, y: ab.y, w: ab.w, h: ab.h, action: 'fill' })
  }

  // ══════════════════════════════════════════════════════════════
  // 그리기 — 상태줄
  // ══════════════════════════════════════════════════════════════
  function drawStatus(g, font, L, st, mx, my, clicks) {
    var r = L.status
    var msg = String(st.msg || '')
    if (msg && (nowMs() - Number(st.lastMsgAt || 0)) > 4500) msg = ''
    var tw = r.w - 72
    if (msg) {
      drawStr(g, font, fitText(font, msg, tw), r.x, r.y + 3, GOLD_HI, false)
    } else if (st.tab === 'sell') {
      drawStr(g, font, fitText(font, '판매 주문에서 원하는 수량만 골라 삽니다 · 수수료는 판매자 ' + st.feePct + '% · 휠로 페이지 · R 새로고침', tw),
        r.x, r.y + 3, FAINT, false)
    } else if (st.tab === 'buy') {
      drawStr(g, font, fitText(font, '구매 주문에 내 가방의 동일 아이템을 팝니다 · 수수료는 판매자(나) ' + st.feePct + '% · 휠로 페이지 · R 새로고침', tw),
        r.x, r.y + 3, FAINT, false)
    } else if (st.tab === 'logs') {
      drawStr(g, font, fitText(font, '내 거래 기록 · 구매/판매/취소/만료 · 검색으로 찾기 · R 새로고침', tw),
        r.x, r.y + 3, FAINT, false)
    } else {
      var limit = st.maxOrders > 0 ? (' / ' + st.maxOrders) : ''
      drawStr(g, font, fitText(font, '내 주문 ' + myOrderCount(st) + limit + '개 · 취소하면 남은 물량/예치금이 반환됩니다', tw),
        r.x, r.y + 3, FAINT, false)
    }
    // 새로고침
    var rb = { x: r.x + r.w - 64, y: r.y - 1, w: 64, h: 16 }
    drawGhostChip(g, font, rb, '새로고침', 'refresh', MUTED, WHITE, hit(mx, my, rb.x, rb.y, rb.w, rb.h))
    clicks.push({ x: rb.x, y: rb.y, w: rb.w, h: rb.h, action: 'refresh' })
  }

  // ══════════════════════════════════════════════════════════════
  // 그리기 — 주문 등록 창
  // ══════════════════════════════════════════════════════════════
  function drawRegisterModal(g, font, L, st, mx, my, clicks) {
    var mg = L.modal
    var modal = st.modal
    fillRect(g, DOCK_X, 0, WIN_W - DOCK_X, WIN_H, TH.modalDim)
    clicks.push({ x: 0, y: 0, w: WIN_W, h: WIN_H, action: 'modal_bg', modal: true })
    // 모달 안쪽은 닫지 않는다 (뒤에 깔린 modal_bg 보다 나중에 쌓여 먼저 맞는다)
    clicks.push({ x: mg.x, y: mg.y, w: mg.w, h: mg.h, action: 'modal_panel', modal: true })

    var ok = txNine(g, 'modalBg', mg.x, mg.y, mg.w, mg.h)
    if (!ok) {
      vgrad(g, mg.x, mg.y, mg.w, mg.h, (0xF8121418 | 0), (0xF00B0C10 | 0))
      box(g, mg.x, mg.y, mg.w, mg.h, (0x57FFFFFF | 0))
    }
    // 제목 + 닫기
    txIcon(g, 'list', mg.x + 18, mg.y + 14, 11, EMERALD_HI, 1)
    drawStr(g, font, '주문 등록', mg.x + 29, mg.y + 10, WHITE, false)
    var cl = { x: mg.x + mg.w - 24, y: mg.y + 6, w: 15, h: 15 }
    var hovCl = hit(mx, my, cl.x, cl.y, cl.w, cl.h)
    drawClose(g, font, cl.x, cl.y, cl.w, hovCl)
    clicks.push({ x: cl.x, y: cl.y, w: cl.w, h: cl.h, action: 'reg_cancel', modal: true })

    // 가방 격자 — 판매는 팔 아이템, 구매는 사고 싶은 아이템(템플릿)
    drawStr(g, font, modal.side === 'buy' ? '구매할 아이템 (가방에서 고르거나 이름 검색)' : '팔 아이템', mg.gridX, mg.itemSearch.y - 11, MUTED, false)
    if (modal.side === 'buy') {
      if (!txNine(g, 'field', mg.itemSearch.x, mg.itemSearch.y, mg.itemSearch.w, mg.itemSearch.h)) {
        fillRect(g, mg.itemSearch.x, mg.itemSearch.y, mg.itemSearch.w, mg.itemSearch.h, (0xB808090C | 0))
        box(g, mg.itemSearch.x, mg.itemSearch.y, mg.itemSearch.w, mg.itemSearch.h, (0x24FFFFFF | 0))
      }
      clicks.push({ x: mg.itemSearch.x - 1, y: mg.itemSearch.y - 1, w: mg.itemSearch.w + 2, h: mg.itemSearch.h + 2, action: 'modal_focus', which: 'itemsearch', modal: true })
    }
    var startIdx = clampInt(modal.invScroll, 0, Math.max(0, 41 - (mg.cols * mg.rows)))
    for (var i = 0; i < mg.cols * mg.rows; i++) {
      var slotIdx = startIdx + i
      var col = i % mg.cols
      var row = Math.floor(i / mg.cols)
      var cx = mg.gridX + col * (mg.cell + 2)
      var cy = mg.gridY + row * (mg.cell + 2)
      var rec = invRecOf(st, slotIdx)
      if (rec && !rec.id) rec = null
      var isSel = Boolean(rec && modal.slot === slotIdx)
      var drawnCell = txNine(g, isSel ? 'slotSel' : 'slot', cx, cy, mg.cell, mg.cell)
      if (!drawnCell) {
        fillRect(g, cx, cy, mg.cell, mg.cell, (0xB80A0B0F | 0))
        box(g, cx, cy, mg.cell, mg.cell, isSel ? EMERALD_HI : (0x24FFFFFF | 0))
      }
      if (rec) {
        drawItemAt(g, rec, cx + mg.cell / 2, cy + mg.cell / 2, 1.15)
        if (rec.count > 1) drawCountBadge(g, font, rec.count, cx + mg.cell - 1, cy + mg.cell - 10)
        clicks.push({ x: cx, y: cy, w: mg.cell, h: mg.cell, action: 'pick:' + slotIdx, modal: true })
        if (hit(mx, my, cx, cy, mg.cell, mg.cell)) st.hoverTip = itemTip(rec)
      }
    }
    var searchResults = (modal.side === 'buy' && String(modal.itemQuery || '').trim())
      ? searchItems(modal.itemQuery) : null
    if (searchResults) {
      if (!txNine(g, 'inset', mg.gridX, mg.gridY, mg.gridW, mg.gridH)) {
        fillRect(g, mg.gridX, mg.gridY, mg.gridW, mg.gridH, (0xF008090C | 0))
        box(g, mg.gridX, mg.gridY, mg.gridW, mg.gridH, (0x24FFFFFF | 0))
      }
      var sStart = clampInt(modal.searchScroll, 0, Math.max(0, searchResults.length - 8))
      var rowH = Math.floor(mg.gridH / 8)
      for (var ri = 0; ri < 8 && sStart + ri < searchResults.length; ri++) {
        var rit = searchResults[sStart + ri]
        var ry2 = mg.gridY + ri * rowH
        var rSel = Boolean(modal.pickedItem && modal.pickedItem.id === rit.id)
        if (rSel) {
          if (!txFillTint(g, mg.gridX + 1, ry2 + 1, mg.gridW - 2, rowH - 1, withAlpha(EMERALD, 0x38))) {
            fillRect(g, mg.gridX + 1, ry2 + 1, mg.gridW - 2, rowH - 1, (0x30223129 | 0))
          }
        }
        drawItemAt(g, rit, mg.gridX + 9, ry2 + rowH / 2, 0.75)
        drawStr(g, font, fitText(font, rit.name, mg.gridW - 22), mg.gridX + 19, ry2 + 2, rSel ? GOLD_HI : WHITE, false)
        clicks.push({ x: mg.gridX, y: ry2, w: mg.gridW, h: rowH, action: 'pick_item:' + rit.id, modal: true })
        if (hit(mx, my, mg.gridX, ry2, mg.gridW, rowH)) st.hoverTip = itemTip(rit)
      }
      if (searchResults.length === 0) {
        drawCenter(g, font, '검색 결과 없음', mg.gridX + mg.gridW / 2, mg.gridY + mg.gridH / 2 - 4, FAINT, false)
      } else if (searchResults.length > 8) {
        drawRight(g, font, (sStart + 1) + '-' + Math.min(searchResults.length, sStart + 8) + '/' + searchResults.length,
          mg.gridX + mg.gridW - 4, mg.gridY + mg.gridH - 11, FAINT, false)
      }
    }
    if (st.inv.length === 0 && !searchResults) {
      drawCenter(g, font, '가방이 비어 있습니다', mg.gridX + mg.gridW / 2, mg.gridY + mg.gridH / 2 - 4, FAINT, false)
    }
    // 왼쪽 격자와 오른쪽 입력 사이 구분선
    fillRect(g, mg.rightX - 8, mg.gridY, 1, mg.gridH, T(255, 255, 255, 0.10))
    var picked = invRecOf(st, modal.slot)
    if (!picked && modal.side === 'buy' && modal.pickedItem) picked = modal.pickedItem
    var pickY = mg.gridY + mg.gridH + 8
    if (picked) {
      drawStr(g, font, fitText(font, '선택 · ' + displayName(picked), mg.gridW), mg.gridX, pickY,
        picked.grade ? gradeCol(picked.grade) : GOLD_HI, false)
      drawStr(g, font, (modal.pickedItem && picked === modal.pickedItem ? '이름 검색으로 선택 · 차감 없음' : '보유 ' + picked.count + '개' + (modal.side === 'buy' ? ' · 차감 없음' : '')),
        mg.gridX, pickY + 10, FAINT, false)
    } else {
      drawStr(g, font, fitText(font, modal.side === 'buy' ? '사고 싶은 아이템을 고르세요' : '팔 아이템을 고르세요', mg.gridW),
        mg.gridX, pickY, FAINT, false)
    }

    // 오른쪽 — 판매/구매 토글 · 개당 가격 · 수량
    var px = mg.rightX
    var rightW = mg.x + mg.w - 8 - px
    drawStr(g, font, '주문 종류', px, mg.sideY - 11, MUTED, false)
    var sides = [
      { id: 'sell', label: '판매 주문' },
      { id: 'buy', label: '구매 주문' }
    ]
    for (var si = 0; si < sides.length; si++) {
      var sr = { x: px + si * (mg.sideW + 4), y: mg.sideY, w: mg.sideW, h: mg.sideH }
      var sOn = modal.side === sides[si].id
      var sHov = hit(mx, my, sr.x, sr.y, sr.w, sr.h)
      var isBuySide = sides[si].id === 'buy'
      var sKey = sOn ? (isBuySide ? 'sideBuyOn' : 'chipOn') : (sHov ? 'chipHov' : 'chipOff')
      if (!txNine(g, sKey, sr.x, sr.y, sr.w, sr.h)) {
        fillRect(g, sr.x, sr.y, sr.w, sr.h, sOn ? (isBuySide ? SKY : EMERALD) : T(255, 255, 255, sHov ? 0.085 : 0.045))
        box(g, sr.x, sr.y, sr.w, sr.h, sOn ? (isBuySide ? SKY_HI : EMERALD_HI) : T(255, 255, 255, sHov ? 0.26 : 0.14))
      }
      var sCol = sOn ? (isBuySide ? NAVY_TXT : DARK_TXT) : (sHov ? WHITE : MUTED)
      drawCenter(g, font, fitText(font, sides[si].label, sr.w - 8), sr.x + sr.w / 2, sr.y + Math.round((sr.h - 8) / 2), sCol, false)
      clicks.push({ x: sr.x, y: sr.y, w: sr.w, h: sr.h, action: 'side:' + sides[si].id, modal: true })
    }

    drawStr(g, font, '개당 가격', mg.priceBox.x, mg.priceBox.y - 11, MUTED, false)
    if (!txNine(g, 'field', mg.priceBox.x, mg.priceBox.y, mg.priceBox.w, mg.priceBox.h)) {
      fillRect(g, mg.priceBox.x, mg.priceBox.y, mg.priceBox.w, mg.priceBox.h, (0xB808090C | 0))
      box(g, mg.priceBox.x, mg.priceBox.y, mg.priceBox.w, mg.priceBox.h, (0x24FFFFFF | 0))
    }
    // 입력칸 클릭은 포커스만 — 모달이 닫히지 않는다
    clicks.push({ x: mg.priceBox.x - 1, y: mg.priceBox.y - 1, w: mg.priceBox.w + 2, h: mg.priceBox.h + 2, action: 'modal_focus', which: 'price', modal: true })

    drawStr(g, font, '수량', mg.qtyBox.x, mg.qtyBox.y - 11, MUTED, false)
    if (!txNine(g, 'field', mg.qtyBox.x, mg.qtyBox.y, mg.qtyBox.w, mg.qtyBox.h)) {
      fillRect(g, mg.qtyBox.x, mg.qtyBox.y, mg.qtyBox.w, mg.qtyBox.h, (0xB808090C | 0))
      box(g, mg.qtyBox.x, mg.qtyBox.y, mg.qtyBox.w, mg.qtyBox.h, (0x24FFFFFF | 0))
    }
    clicks.push({ x: mg.qtyBox.x - 1, y: mg.qtyBox.y - 1, w: mg.qtyBox.w + 2, h: mg.qtyBox.h + 2, action: 'modal_focus', which: 'regqty', modal: true })

    // 총액 · 에스크로/수수료 안내
    var price = TA.parseMoney(modal.price)
    var qty = TA.parseMoney(modal.qty)
    var lines = []
    if (price >= 1 && qty >= 1) {
      var total = price * qty
      lines.push(['총액 ' + TA.fmtMoney(total) + '원 (개당 ' + TA.fmtMoney(price) + '원 × ' + qty + '개)', GOLD_HI])
      if (modal.side === 'sell') {
        lines.push(['등록하면 아이템 ' + qty + '개가 예치됩니다', MUTED])
        lines.push(['전량 판매 시 수수료 ' + st.feePct + '%를 뺀 ' + TA.fmtMoney(total - feeOfTotal(st, total)) + '원 수령', FAINT])
      } else {
        lines.push(['등록하면 총액 ' + TA.fmtMoney(total) + '원이 예치됩니다', MUTED])
        lines.push(['취소·만료 시 남은 예치금이 반환됩니다 · 수수료는 판매자 부담', FAINT])
        if (st.balance >= 0) {
          lines.push(['잔액 ' + TA.fmtMoney(st.balance) + '원' + (st.balance < total ? ' (부족)' : ''),
            st.balance < total ? RED : MUTED])
        }
      }
    } else {
      lines.push([modal.side === 'sell'
        ? '수량은 고른 슬롯 수량 이하로 입력하세요'
        : '아이템은 템플릿으로만 쓰이고 차감되지 않습니다', FAINT])
      lines.push(['수수료는 판매자 ' + st.feePct + '%', FAINT])
    }
    if (st.maxOrders > 0) {
      lines.push(['내 주문 ' + myOrderCount(st) + ' / ' + st.maxOrders + '개', FAINT])
    }
    var maxLines = Math.max(1, Math.floor((mg.ok.y - 4 - mg.infoY) / 10))
    for (var li = 0; li < lines.length && li < maxLines; li++) {
      drawStr(g, font, fitText(font, lines[li][0], rightW), px, mg.infoY + li * 10, lines[li][1], false)
    }

    // 단추
    var okB = mg.ok
    var hovOk = hit(mx, my, okB.x, okB.y, okB.w, okB.h)
    if (!txNine(g, hovOk ? 'btnOnHov' : 'btnOn', okB.x, okB.y, okB.w, okB.h)) {
      bevel(g, okB.x, okB.y, okB.w, okB.h, hovOk ? (0xFF48E2A8 | 0) : EMERALD, EMERALD, EMERALD_HI)
    }
    drawCenter(g, font, modal.side === 'buy' ? '구매 주문 등록' : '판매 주문 등록', okB.x + okB.w / 2, okB.y + 6, DARK_TXT, false)
    clicks.push({ x: okB.x, y: okB.y, w: okB.w, h: okB.h, action: 'reg_ok', modal: true })

    var cb = mg.cancel
    var hovCb = hit(mx, my, cb.x, cb.y, cb.w, cb.h)
    if (!txNine(g, hovCb ? 'btnGhostHov' : 'btnGhost', cb.x, cb.y, cb.w, cb.h)) {
      bevel(g, cb.x, cb.y, cb.w, cb.h, T(255, 255, 255, 0.05), T(255, 255, 255, 0.05), T(255, 255, 255, 0.2))
    }
    drawCenter(g, font, '취소', cb.x + cb.w / 2, cb.y + 6, hovCb ? WHITE : MUTED, false)
    clicks.push({ x: cb.x, y: cb.y, w: cb.w, h: cb.h, action: 'reg_cancel', modal: true })
  }

  // ══════════════════════════════════════════════════════════════
  // 툴팁
  // ══════════════════════════════════════════════════════════════
  var TOOLTIP_Z = 400

  // ⚖ [장착 중 비교] — 거래소 툴팁 줄 (15번 · 2026-12-31)
  //   비교 계산은 EquipCompare_Client_v1.js 한 곳에만 있다 — 여기서는 그 결과를 거래소 툴팁 줄로 옮기기만 한다.
  //   비장비·플레이어 없음이면 아무것도 붙이지 않는다 (기존 툴팁 그대로).
  //   spacer(위 여백) 뒤에 헤더 '[장착 중 비교] · 부위 · vs 장착 장비', 그 아래 상승 ▲ 초록 / 하락 ▼ 빨강 줄.
  function equipCompareBlockLines(it) {
    var out = []
    if (!it) return out
    var G = (typeof global !== 'undefined' && global) ? global.RpgGearStats : null
    if (!G || !G.cli || typeof G.cli.equipCompareBlock !== 'function') return out
    var st = null
    try { st = stackFor(it) } catch (eSt) { st = null }
    if (!st) return out
    var b = null
    try { b = G.cli.equipCompareBlock(st) } catch (e0) { b = null }
    if (!b) return out
    out.push({ text: '', color: C.txtFaint, spacer: true })
    out.push({ text: String(b.head) + ' · ' + String(b.right), color: C.goldHi, cmpHead: true })
    var rows = b.rows || []
    for (var i = 0; i < rows.length; i++) {
      out.push({
        text: String(rows[i].label) + '  ' + String(rows[i].text),
        color: rows[i].dir > 0 ? C.green : C.red,
        cmpRow: true
      })
    }
    return out
  }
  function appendEquipCompareTip(out, it) {
    var cmp = equipCompareBlockLines(it)
    for (var i = 0; i < cmp.length; i++) out.push(cmp[i])
    return out
  }

  function itemTipBase(it) {
    if (!it) return []
    var itemId = String(it.itemId || it.id || '')
    var key = itemId + '' + String(it.comps || '') + '' +
      String(it.grade || '') + '' + (it.enh || 0)
    var base = tipCache[key]
    if (!base) {
      base = []
      var st = null
      try { st = stackFor(it) } catch (eSt) { st = null }
      var name = displayName(it)
      base.push({ text: name, color: it.grade ? gradeCol(it.grade) : C.txt })
      if (it.grade || it.enh > 0) {
        var gtxt = it.grade ? ('등급 · ' + TA.gradeName(it.grade)) : ''
        if (it.enh > 0) gtxt += (gtxt ? ' · ' : '') + '강화 +' + it.enh
        var bonus = enhBonusText(itemId, it.enh)
        if (bonus) gtxt += ' (' + bonus + ')'
        base.push({ text: gtxt, color: it.grade ? gradeColHi(it.grade) : C.goldHi })
      }
      var real = realTipLines(st)
      appendRealTipLines(base, real, TA.enchantLines(it.comps || ''), name)
      appendDroppedCompLines(base, it, real)
      appendDurabilityLine(base, it, st)
      // 실제 툴팁(공격력·설명 등)을 못 얻은 요약본은 캐시하지 않는다 —
      // 다음 호버에서 다시 시도해 인벤토리와 같은 설명으로 채운다
      if (real) {
        if (Object.keys(tipCache).length > 300) tipCache = {}
        tipCache[key] = base
      }
    }
    var out = base.slice()
    if (it.count > 1) out.push({ text: '수량 ' + it.count + '개', color: C.txtDim })
    return out
  }

  // 아이템 설명 툴팁 끝에 [장착 중 비교] 블록을 붙인다 (비장비는 그대로)
  function itemTip(it) {
    return appendEquipCompareTip(itemTipBase(it), it)
  }

  function orderTip(o, st) {
    var out = itemTipBase(o)
    out.push({ text: sideLabel(o) + ' 주문 · 개당 ' + TA.fmtMoney(o.price) + '원', color: sideColor(o) })
    out.push({ text: '잔량 ' + o.count + '/' + o.origCount + '개 · 총 ' + TA.fmtMoney(o.price * o.count) + '원', color: C.goldHi })
    out.push({ text: (o.side === 'buy' ? '구매자 ' : '판매자 ') + (o.mine ? '나' : o.owner), color: C.txtDim })
    var remain = remainOf(st, o)
    if (remain >= 0) out.push({ text: '만료까지 ' + TA.fmtDuration(remain), color: C.txtDim })
    return appendEquipCompareTip(out, o)
  }

  // 툴팁 줄 높이 — 일반 10px · 구분 여백(spacer) 5px · 내구도 바 +5px · 위아래 여백 6px
  function tipLineHeight(l) {
    if (!l) return 0
    var h = l.spacer ? 5 : 10
    if (l.bar !== undefined) h += 5
    return h
  }
  function tipBoxHeight(lines) {
    var h = 9
    for (var i = 0; i < lines.length; i++) h += tipLineHeight(lines[i])
    return h
  }
  // 화면이 짧으면 [장착 중 비교] 줄부터 덜어 낸다 (기존 툴팁 내용은 그대로)
  function fitTipLines(lines, maxH) {
    if (tipBoxHeight(lines) <= maxH) return lines
    var out = lines.slice()
    var guard = 0
    while (tipBoxHeight(out) > maxH && guard < 120) {
      guard++
      var cut = -1
      var i
      for (i = out.length - 1; i >= 0; i--) {
        if (out[i] && out[i].cmpRow) { cut = i; break }
      }
      if (cut >= 0) { out.splice(cut, 1); continue }
      for (i = out.length - 1; i >= 0; i--) {
        if (out[i] && out[i].cmpHead) { cut = i; break }
      }
      if (cut >= 0) {
        out.splice(cut, 1)
        if (cut > 0 && out[cut - 1] && out[cut - 1].spacer) out.splice(cut - 1, 1)
        continue
      }
      break
    }
    return out
  }

  function drawTooltip(g, font, mx, my, sw, sh, lines) {
    if (!lines || lines.length === 0) return
    if (!isFinite(mx)) mx = 0
    if (!isFinite(my)) my = 0
    if (!(sw > 0)) sw = 320
    if (!(sh > 0)) sh = 240
    lines = fitTipLines(lines, sh - 4)
    var maxW = 0
    var boxH = 6
    var i
    for (i = 0; i < lines.length; i++) {
      if (!lines[i]) continue
      var w = strW(font, String(lines[i].text || ''))
      if (lines[i].bar !== undefined && w < 96) w = 96
      if (w > maxW) maxW = w
      boxH += tipLineHeight(lines[i])
    }
    var boxW = Math.min(maxW + 10, sw - 4)
    if (boxH > sh - 4) boxH = sh - 4
    var tx = mx + 8
    var ty = my - 6
    if (tx + boxW > sw - 4) tx = mx - boxW - 8
    if (tx < 4) tx = 4
    if (ty + boxH > sh - 4) ty = sh - boxH - 4
    if (ty < 4) ty = 4
    var pushed = false
    try {
      g.pose().pushPose()
      pushed = true
      g.pose().translate(0, 0, TOOLTIP_Z)
    } catch (eZ) {
      if (pushed) { try { g.pose().popPose() } catch (eZ2) {} }
      pushed = false
    }
    try {
      // 모노 다크 글래스 툴팁 — 어두운 옵시디언 유리 + 1px 하이라이트 보더 + 안쪽 헤어라인
      fillRect(g, tx - 1, ty - 1, boxW + 2, boxH + 2, (0x66040608 | 0))
      if (!txNine(g, 'tipBg', tx, ty, boxW, boxH)) {
        vgrad(g, tx, ty, boxW, boxH, (0xFA101216 | 0), (0xFA0A0B0F | 0))
        box(g, tx, ty, boxW, boxH, (0x47FFFFFF | 0))
        box(g, tx + 1, ty + 1, boxW - 2, boxH - 2, (0x14FFFFFF | 0))
      }
      var ly = ty + 4
      for (var j = 0; j < lines.length; j++) {
        if (!lines[j]) continue
        if (ly + 8 > ty + boxH - 2) break
        if (lines[j].spacer) { ly += 5; continue }
        drawStr(g, font, fitText(font, String(lines[j].text || ''), boxW - 10),
          tx + 5, ly, (lines[j].color | 0), false)
        ly += 10
        if (lines[j].bar !== undefined) {
          var bw = boxW - 10
          fillRect(g, tx + 5, ly - 3, bw, 3, (0xE620232B | 0))
          fillRect(g, tx + 5, ly - 3, Math.max(1, Math.round(bw * lines[j].bar)), 3,
            durColorOf(lines[j].bar))
          ly += 5
        }
      }
    } finally {
      if (pushed) { try { g.pose().popPose() } catch (eP) {} }
    }
  }

  // ══════════════════════════════════════════════════════════════
  // 패킷
  // ══════════════════════════════════════════════════════════════
  function joinedText(d, key) {
    var n = 0
    try { n = Math.floor(TA.numOf(d.getDouble(key + 'Parts'), 0)) } catch (e) { n = 0 }
    if (!(n > 0)) return String(d.getString(key) || '')
    if (n > 512) n = 512
    var parts = []
    for (var i = 0; i < n; i++) parts.push(String(d.getString(key + i) || ''))
    return parts.join('')
  }

  function applyState(st, d) {
    st.meName = TA.unesc(String(d.getString('meName') || ''))
    st.isOp = Boolean(d.getBoolean('isOp'))
    st.balance = Math.floor(TA.numOf(d.getDouble('balance'), -1))
    st.orders = decodeOrders(joinedText(d, 'ordersText'))
    st.inv = decodeInv(joinedText(d, 'invText'))
    try { st.logs = decodeLogs(TA.unesc(joinedText(d, 'logsText'))) } catch (eLog) {}
    var fee = TA.numOf(d.getDouble('feePct'), -1)
    if (fee >= 0) st.feePct = fee
    var maxOrders = Math.floor(TA.numOf(d.getDouble('maxOrders'), 0))
    if (maxOrders > 0) st.maxOrders = maxOrders
    try { st.pendingCount = Math.max(0, Math.floor(TA.numOf(d.getDouble('pendingCount'), 0))) }
    catch (ePend) { st.pendingCount = 0 }
    var serverNow = Math.floor(TA.numOf(d.getDouble('now'), 0))
    if (serverNow > 0) st.skew = serverNow - nowMs()
    var msg = TA.unesc(String(d.getString('msg') || ''))
    if (msg) {
      st.msg = msg
      st.lastMsgAt = nowMs()
    } else if (st.msg && (nowMs() - st.lastMsgAt) > 3000) {
      st.msg = ''
    }
    if (st.modal && st.modal.kind === 'register' && st.modal.pending && msg) {
      st.modal.pending = false
      if (msg.indexOf('주문 —') >= 0) st.modal = null
    }
    if (st.modal && st.modal.kind === 'register' && st.modal.slot >= 0) {
      // 등록 중 가방이 바뀌었으면 선택을 해제한다 (다른 아이템이 올라가는 것 방지)
      var rec = invRecOf(st, st.modal.slot)
      var exp = st.modal.expect
      if (!rec || (exp && rec.key !== exp.key)) {
        st.modal.slot = -1
        st.modal.expect = null
      } else if (exp) {
        exp.count = rec.count
      }
    }
  }

  NetworkEvents.dataReceived(CH_STATE, event => safe('state', () => {
    var d = event.data
    var st = null
    if (activeExchange && mc.screen === activeExchange) {
      try { st = activeExchange.__exchangeState } catch (e0) { st = null }
    }
    if (!st) {
      // open 이 명시적으로 false 면 화면을 열지 않고 안내만 채팅으로 (점검 등)
      var openFlag = true
      try { openFlag = d.getBoolean('open') } catch (eOpen) { openFlag = true }
      if (!openFlag) {
        var msg = TA.unesc(String(d.getString('msg') || ''))
        if (msg) {
          try { if (mc.player && Text && Text.of) mc.player.tell(Text.of('[거래소] ' + msg)) } catch (eTell) {}
        }
        playSfxSet('fail')
        return
      }
      st = newState()
      applyState(st, d)
      openExchange(st)
      return
    }
    applyState(st, d)
  }))

  NetworkEvents.dataReceived(CH_NEWS, event => safe('news', () => {
    var d = event.data
    var kind = String(d.getString('kind') || 'info')
    var text = TA.unesc(String(d.getString('text') || ''))
    if (kind === 'sold' || kind === 'bought' || kind === 'filled' || kind === 'won') playSfxSet('buy')
    else if (kind === 'expired' || kind === 'unsold' || kind === 'fail' || kind === 'error') playSfxSet('fail')
    else if (kind === 'money') playSfxSet('money')
    if (text) {
      try { if (mc.player && Text && Text.of) mc.player.tell(Text.of('[거래소] ' + text)) } catch (e) {}
    }
    if (activeExchange && mc.screen === activeExchange) {
      var st = null
      try { st = activeExchange.__exchangeState } catch (e2) { st = null }
      if (st && text) {
        st.msg = text
        st.lastMsgAt = nowMs()
      }
    }
  }))

  // 30초에 한 번 자동 새로고침 (잔량·만료 시간)
  var refreshCounter = 0
  ClientEvents.tick(event => {
    refreshCounter++
    if (refreshCounter % 600 !== 0) return
    if (!activeExchange || mc.screen !== activeExchange) return
    try {
      if (mc.player) mc.player.sendData(CH_ACT, { act: 'refresh', idem: newIdem() })
    } catch (e) {}
  })
})()
