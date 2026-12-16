// kubejs/client_scripts/Auction_Client_v1.js
// ══════════════════════════════════════════════════════════════════════
//  🔨 서버 경매장 — 화면 (클라이언트)
//
//  탭 3종  [경매 목록] [내 경매] [수령함 N]
//    목록 : 검색 · 분류(전체/장비/재료·강화/소모품/기타) · 정렬(마감임박/최저가/최고가/최신)
//           카드 목록(5개/페이지) → 오른쪽 상세에서 입찰 · 즉시구매
//    내 경매 : 내가 올린 경매 · [내리기] (입찰이 없을 때만)
//    수령함 : 낙찰 아이템 · 정산금 · 유찰 반환 · 입찰 환불 → [받기] / [모두 받기]
//    [등록] 단추 → 가방에서 아이템 고르고 시작가·즉시구매가·기간(12/24/48시간) 지정
//
//  필요: startup_scripts/TradeAuction_Shared_v1.js · server_scripts/Auction_Server_v1.js
//        assets/kubejs/textures/gui/auction_v1/*.png (없으면 코드 그림 폴백)
// ══════════════════════════════════════════════════════════════════════
(() => {
  var TA = global.TradeAuction
  if (!TA) {
    console.error('[경매] startup_scripts/TradeAuction_Shared_v1.js 가 없습니다. 파일을 넣고 게임을 "재시작"하세요.')
    return
  }
  var A = TA.AUCTION
  var CH = TA.CH

  var McMinecraft = Java.loadClass('net.minecraft.client.Minecraft')
  var McScreen = Java.loadClass('net.minecraft.client.gui.screens.Screen')
  var McEditBox = Java.loadClass('net.minecraft.client.gui.components.EditBox')
  var mc = McMinecraft.getInstance()

  var McRL = null
  try { McRL = Java.loadClass('net.minecraft.resources.ResourceLocation') } catch (eRL) { McRL = null }

  // ══════════════════════════════════════════════════════════════
  // 텍스처
  // ══════════════════════════════════════════════════════════════
  var TEX_BASE = 'kubejs:textures/gui/auction_v1/'
  var TEX = {
    window: TEX_BASE + 'window.png',
    shadow: TEX_BASE + 'window_shadow.png',
    title: TEX_BASE + 'title_plate.png',
    panel: TEX_BASE + 'panel.png',
    inset: TEX_BASE + 'inset.png',
    slot: TEX_BASE + 'slot.png',
    slotSel: TEX_BASE + 'slot_sel.png',
    rowSel: TEX_BASE + 'row_sel.png',
    tabOn: TEX_BASE + 'tab_on.png',
    tabOff: TEX_BASE + 'tab_off.png',
    btnGold: TEX_BASE + 'button_gold.png',
    btnOk: TEX_BASE + 'button_ok.png',
    btnOff: TEX_BASE + 'button_off.png',
    btnDanger: TEX_BASE + 'button_danger.png',
    chip: TEX_BASE + 'chip.png',
    chipOn: TEX_BASE + 'chip_on.png',
    close: TEX_BASE + 'close.png',
    coin: TEX_BASE + 'coin.png',
    gavel: TEX_BASE + 'gavel.png'
  }
  var TEX_SIZE = {
    window: [956, 536],
    shadow: [956, 536],
    title: [600, 104],
    panel: [384, 384],
    inset: [192, 192],
    slot: [96, 96],
    slotSel: [96, 96],
    rowSel: [512, 88],
    tabOn: [336, 84],
    tabOff: [336, 84],
    btnGold: [384, 256],
    btnOk: [384, 256],
    btnOff: [384, 256],
    btnDanger: [384, 256],
    chip: [400, 72],
    chipOn: [400, 72],
    close: [64, 64],
    coin: [64, 64],
    gavel: [192, 192]
  }
  var texCache = {}

  function texRL(name) {
    try {
      var path = TEX[name]
      if (!path || !McRL) return null
      if (typeof McRL.parse === 'function') return McRL.parse(path)
      return new McRL(path)
    } catch (e) { return null }
  }

  function texReady(name) {
    if (texCache[name] !== undefined) return texCache[name]
    var ok = false
    try {
      var rl = texRL(name)
      if (rl && mc && typeof mc.getResourceManager === 'function') {
        var res = mc.getResourceManager().getResource(rl)
        if (res) ok = (typeof res.isPresent === 'function') ? !!res.isPresent() : !!res
      }
    } catch (e2) { ok = false }
    texCache[name] = ok
    return ok
  }

  function blitTex(g, name, x, y, w, h) {
    if (!(w > 0) || !(h > 0)) return false
    if (!texReady(name)) return false
    var rl = texRL(name)
    if (!rl) return false
    var sz = TEX_SIZE[name] || [256, 256]
    var x0 = Math.round(x)
    var y0 = Math.round(y)
    var w0 = Math.round(w)
    var h0 = Math.round(h)
    var tw = Math.round(sz[0])
    var th = Math.round(sz[1])
    try {
      g.blit(rl, x0, y0, w0, h0, 0, 0, tw, th, tw, th)
      return true
    } catch (e1) {
      try {
        if (w0 === tw && h0 === th) {
          g.blit(rl, x0, y0, 0, 0, w0, h0, tw, th)
          return true
        }
      } catch (e2) {}
    }
    return false
  }

  function blitNine(g, name, x, y, w, h, bsrc, bdst) {
    if (!(w > 0) || !(h > 0)) return false
    if (!texReady(name)) return false
    var rl = texRL(name)
    if (!rl) return false
    var sz = TEX_SIZE[name] || [256, 256]
    var tw = Math.round(sz[0])
    var th = Math.round(sz[1])
    var x0 = Math.round(x)
    var y0 = Math.round(y)
    var w0 = Math.round(w)
    var h0 = Math.round(h)
    var b = Math.max(2, Math.round(bdst || 6))
    var bs = Math.max(2, Math.round(bsrc || b * 2))
    if (w0 < b * 3 + 2 || h0 < b * 3 + 2) return blitTex(g, name, x0, y0, w0, h0)
    if (bs * 2 > tw || bs * 2 > th) return blitTex(g, name, x0, y0, w0, h0)
    var xs = [x0, x0 + b, x0 + w0 - b]
    var ws = [b, w0 - b * 2, b]
    var us = [0, bs, tw - bs]
    var uw = [bs, tw - bs * 2, bs]
    var ys = [y0, y0 + b, y0 + h0 - b]
    var hs = [b, h0 - b * 2, b]
    var vs = [0, bs, th - bs]
    var vh = [bs, th - bs * 2, bs]
    try {
      for (var rr = 0; rr < 3; rr++) {
        for (var cc = 0; cc < 3; cc++) {
          if (ws[cc] <= 0 || hs[rr] <= 0) continue
          g.blit(rl, xs[cc], ys[rr], ws[cc], hs[rr], us[cc], vs[rr], uw[cc], vh[rr], tw, th)
        }
      }
      return true
    } catch (eNine) {}
    return blitTex(g, name, x0, y0, w0, h0)
  }

  function safe(label, fn) {
    try { return fn() } catch (e) {
      console.error('[경매] ' + label + ': ' + e)
      return undefined
    }
  }

  // ══════════════════════════════════════════════════════════════
  // 색 · 도구
  // ══════════════════════════════════════════════════════════════
  var C = {
    dim: (0x94000000 | 0),
    txt: (0xFFEDE6D2 | 0),
    txtDim: (0xFFA9A18C | 0),
    txtFaint: (0xFF7C7666 | 0),
    gold: (0xFFE8C482 | 0),
    goldHi: (0xFFFFE8B4 | 0),
    goldLo: (0xFF8E6E34 | 0),
    brass: (0xFFAC8148 | 0),
    cream: (0xFFF6EFDC | 0),
    ink: (0xFF141018 | 0),
    red: (0xFFE0604C | 0),
    redHi: (0xFFFF9280 | 0),
    green: (0xFF63C48E | 0),
    greenHi: (0xFFA8F2C8 | 0),
    blue: (0xFF7FB6FF | 0),
    purple: (0xFFB98BE0 | 0),
    slotBg: (0xB00E0A12 | 0),
    slotEdge: (0xFF5E4A28 | 0),
    paper: (0xFFE6D6B2 | 0)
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

  function vgrad(g, x, y, w, h, top, bot) {
    var hh = Math.round(Number(h) || 0)
    if (!(hh > 0)) return
    for (var i = 0; i < hh; i += 2) {
      var t = hh <= 2 ? 0 : i / hh
      fillRect(g, x, y + i, w, Math.min(2, hh - i), mixColor(top, bot, t))
    }
  }

  function bevel(g, x, y, w, h, top, bot, edge) {
    if (!(w > 0) || !(h > 0)) return
    vgrad(g, x, y, w, h, top, bot)
    box(g, x, y, w, h, edge)
    fillRect(g, x + 1, y + 1, w - 2, 1, mixColor(edge, C.cream, 0.45))
    fillRect(g, x + 1, y + h - 2, w - 2, 1, mixColor(edge, C.ink, 0.6))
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

  function drawScaled(g, font, text, x, y, scale, color, shadow) {
    var s = String(text === undefined || text === null ? '' : text)
    if (!s) return
    try {
      g.pose().pushPose()
      g.pose().translate(x, y, 0)
      g.pose().scale(scale, scale, 1)
      drawStr(g, font, s, 0, 0, color, shadow)
      g.pose().popPose()
    } catch (e) {
      try { g.pose().popPose() } catch (e2) {}
      drawStr(g, font, s, x, y, color, shadow)
    }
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

  // EditBox 는 화면이 직접 그려 준다 (Forge/Shop 과 같은 방식)
  function drawWidgetAt(g, widget, mx, my, pt, z) {
    if (!widget) return false
    var vis = true
    try { vis = (widget.visible !== false) } catch (eV) { vis = true }
    if (!vis) return false
    g.pose().pushPose()
    try {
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
    } finally {
      g.pose().popPose()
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

  function stackFor(rec) {
    if (!rec) return null
    var key = String(rec.id) + '\u0001' + String(rec.comps || '')
    if (stackCache[key] !== undefined) return stackCache[key]
    var comps = String(rec.comps || '')
    var st = null
    try {
      st = (comps && comps !== '[]') ? Item.of(String(rec.id) + comps) : Item.of(String(rec.id))
    } catch (e) { st = null }
    if (st) {
      try { if (st.isEmpty()) st = null } catch (e2) {}
    }
    if (st) {
      try { st.setCount(Math.max(1, Math.floor(Number(rec.count) || 1))) } catch (e3) {}
    }
    stackCache[key] = st
    return st
  }

  function drawItemAt(g, rec, cx, cy, scale) {
    var st = stackFor(rec)
    if (!st) return
    var s = Number(scale) || 1
    var half = 8 * s
    try {
      g.pose().pushPose()
      g.pose().translate(Math.round(cx - half), Math.round(cy - half), 0)
      g.pose().scale(s, s, 1)
      g.renderItem(st, 0, 0)
      g.pose().popPose()
    } catch (e) {
      try { g.pose().popPose() } catch (e2) {}
    }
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
    bid: [['ANVIL_USE', 1.25, 0.35], ['NOTE_BLOCK_PLING', 1.7, 0.20]],
    buy: [['PLAYER_LEVELUP', 1.0, 0.8], ['AMETHYST_BLOCK_CHIME', 1.5, 0.5]],
    take: [['ITEM_PICKUP', 1.35, 0.28]],
    fail: [['NOTE_BLOCK_BASS', 0.7, 0.30], ['ANVIL_LAND', 0.6, 0.25]],
    money: [['NOTE_BLOCK_PLING', 2.0, 0.22], ['AMETHYST_BLOCK_CHIME', 1.6, 0.2]]
  }

  function playSfxSet(key) {
    var set = SFX[key]
    if (!set) return
    for (var i = 0; i < set.length; i++) playSfx(set[i][0], set[i][1], set[i][2])
  }

  // ══════════════════════════════════════════════════════════════
  // 레이아웃
  // ══════════════════════════════════════════════════════════════
  var CARD_H = 25
  var ROWS = 5

  function layoutOf(sw, sh) {
    var W = Math.min(480, Math.max(420, sw - 16))
    var H = Math.min(270, Math.max(232, sh - 12))
    var x = Math.floor((sw - W) / 2)
    var y = Math.floor((sh - H) / 2)
    var inner = 26
    var availW = W - inner * 2
    var topY = y + 3
    var tabY = y + 25
    var tabH = 15
    var filterY = tabY + tabH + 3
    var filterH = 13
    var bodyY = filterY + filterH + 4
    var statusH = 15
    var statusY = y + H - 23
    var bodyH = Math.max(70, statusY - 3 - bodyY)
    var leftW = clampInt(Math.round(availW * 0.52), 200, 250)
    var gap = 6
    var rightW = availW - leftW - gap
    return {
      sw: sw, sh: sh,
      x: x, y: y, w: W, h: H, inner: inner,
      title: { x: x + Math.floor((W - 160) / 2), y: topY - 2, w: 160, h: 22 },
      close: { x: x + W - 27, y: topY, w: 17, h: 17 },
      tabY: tabY, tabH: tabH,
      tabX: x + inner, tabW: 66, tabGap: 3,
      regBtn: { x: x + W - inner - 56, y: tabY, w: 56, h: tabH },
      filterY: filterY, filterH: filterH,
      search: { x: x + inner, y: filterY, w: 96, h: filterH },
      catX: x + inner + 100, catY: filterY, catW: 34, catGap: 2, catH: filterH,
      sortBtn: { x: x + inner + availW - 60, y: filterY, w: 60, h: filterH },
      bodyY: bodyY, bodyH: bodyH,
      list: { x: x + inner, y: bodyY, w: leftW, h: bodyH },
      detail: { x: x + inner + leftW + gap, y: bodyY, w: rightW, h: bodyH },
      status: { x: x + inner, y: statusY, w: availW, h: statusH },
      pagePrev: { x: x + inner, y: statusY - 12, w: 14, h: 11 },
      pageNext: { x: x + inner + 30, y: statusY - 12, w: 14, h: 11 },
      // 등록 창
      modal: modalGeom(sw, sh),
      // 상세 안쪽
      bidBox: { x: x + inner + leftW + gap + 6, y: bodyY + bodyH - 46, w: rightW - 12, h: 12 },
      bidBtn: { x: x + inner + leftW + gap + 6, y: bodyY + bodyH - 32, w: Math.floor((rightW - 16) / 2), h: 15 },
      buyBtn: { x: x + inner + leftW + gap + 6 + Math.floor((rightW - 16) / 2) + 4, y: bodyY + bodyH - 32, w: rightW - 12 - Math.floor((rightW - 16) / 2) - 4, h: 15 }
    }
  }

  function modalGeom(sw, sh) {
    var w = Math.min(322, Math.max(276, sw - 120))
    var h = Math.min(150, Math.max(140, sh - 116))
    var x = Math.floor((sw - w) / 2)
    var y = Math.floor((sh - h) / 2)
    var pad = 8
    var cell = 16
    var cols = 6
    var rows = 4
    var gridW = cols * cell + (cols - 1)
    var gridH = rows * (cell + 1) - 1
    var rightX = x + pad + gridW + 12
    return {
      x: x, y: y, w: w, h: h,
      gridX: x + pad, gridY: y + 22, gridW: gridW, gridH: gridH,
      cell: cell, cols: cols, rows: rows,
      priceBox: { x: rightX, y: y + 32, w: 72, h: 13 },
      buyoutBox: { x: rightX, y: y + 60, w: 72, h: 13 },
      durY: y + 88, durW: 40, durH: 14,
      ok: { x: x + w - pad - 62, y: y + h - pad - 17, w: 62, h: 17 },
      cancel: { x: x + w - pad - 62 - 4 - 40, y: y + h - pad - 17, w: 40, h: 17 },
      pickY: y + 22
    }
  }

  // ══════════════════════════════════════════════════════════════
  // 상태
  // ══════════════════════════════════════════════════════════════
  function newState() {
    return {
      meName: '',
      isOp: false,
      balance: -1,
      listings: [],
      mine: [],
      mail: [],
      inv: [],
      msg: '',
      tab: 'list',        // list | mine | mail
      page: 0,
      cat: 'all',
      sort: 'end',
      search: '',
      selId: '',
      hoverTip: null,
      skew: 0,
      timeAt: 0,
      modal: null,        // null | { kind:'register', slot:-1, invScroll:0, dur:'12h', price:'', buyout:'' }
      openedAt: 0,
      mailAll: false,
      // 위젯
      searchBox: null,
      bidBox: null,
      priceBox: null,
      buyoutBox: null,
      pendingFocus: '',
      lastMsgAt: 0,
      msgKind: 'info'
    }
  }

  function decodeListing(line) {
    var f = TA.unpackRec(line)
    if (f.length < 15) return null
    return {
      id: String(f[0]),
      idNum: Math.floor(TA.numOf(f[0], 0)),
      itemId: String(f[1]),
      count: Math.max(1, Math.floor(TA.numOf(f[2], 1))),
      comps: String(f[3]),
      name: String(f[4] || f[1]),
      grade: String(f[5]),
      enh: Math.floor(TA.numOf(f[6], 0)),
      start: Math.floor(TA.numOf(f[7], 0)),
      buyout: Math.floor(TA.numOf(f[8], 0)),
      endAt: Math.floor(TA.numOf(f[9], 0)),
      topBid: Math.floor(TA.numOf(f[10], 0)),
      topName: String(f[11]),
      category: String(f[12] || 'etc'),
      seller: String(f[13]),
      isMine: String(f[14]) === '1',
      key: String(f[1]) + '\u0001' + TA.compsKey(f[3])
    }
  }

  function decodeList(text) {
    var lines = TA.splitLines(text)
    var out = []
    for (var i = 0; i < lines.length; i++) {
      var L = decodeListing(lines[i])
      if (L) out.push(L)
    }
    return out
  }

  function decodeMail(line) {
    var f = TA.unpackRec(line)
    if (f.length < 10) return null
    return {
      mid: String(f[0]),
      kind: String(f[1]),
      itemId: String(f[2]),
      count: Math.max(1, Math.floor(TA.numOf(f[3], 1))),
      comps: String(f[4]),
      name: String(f[5]),
      grade: String(f[6]),
      enh: Math.floor(TA.numOf(f[7], 0)),
      note: String(f[8]),
      at: Math.floor(TA.numOf(f[9], 0))
    }
  }

  function decodeMailList(text) {
    var lines = TA.splitLines(text)
    var out = []
    for (var i = 0; i < lines.length; i++) {
      var m = decodeMail(lines[i])
      if (m) out.push(m)
    }
    return out
  }

  function decodeInv(text) {
    var lines = TA.splitLines(text)
    var out = []
    for (var i = 0; i < lines.length; i++) {
      var f = TA.unpackRec(lines[i])
      if (f.length < 7) continue
      out.push({
        slot: Math.floor(TA.numOf(f[0], -1)),
        id: String(f[1]),
        count: Math.max(1, Math.floor(TA.numOf(f[2], 1))),
        comps: String(f[3]),
        name: String(f[4] || f[1]),
        grade: String(f[5]),
        enh: Math.floor(TA.numOf(f[6], 0)),
        key: String(f[1]) + '\u0001' + TA.compsKey(f[3])
      })
    }
    return out
  }

  function rowsOf(L) {
    var r = L.list
    var n = Math.floor((r.h - 18) / (CARD_H + 1))
    return Math.max(3, Math.min(ROWS, n))
  }

  function priceOf(L) {
    return L.topBid > 0 ? L.topBid : L.start
  }

  function remainOf(st, L) {
    var now = nowMs() + Number(st.skew || 0)
    return Math.max(0, Number(L.endAt) - now)
  }

  function visibleListings(st) {
    var src = (st.tab === 'mine') ? st.mine : st.listings
    var out = []
    var q = String(st.search || '').toLowerCase()
    for (var i = 0; i < src.length; i++) {
      var L = src[i]
      if (st.cat !== 'all' && L.category !== st.cat) continue
      if (q) {
        if (String(L.name).toLowerCase().indexOf(q) < 0 && String(L.seller).toLowerCase().indexOf(q) < 0) continue
      }
      out.push(L)
    }
    out.sort(function (a, b) {
      if (st.sort === 'cheap') return priceOf(a) - priceOf(b)
      if (st.sort === 'expensive') return priceOf(b) - priceOf(a)
      if (st.sort === 'new') return b.idNum - a.idNum
      return a.endAt - b.endAt
    })
    return out
  }

  function findById(st, id) {
    var want = String(id)
    var i
    for (i = 0; i < st.listings.length; i++) if (st.listings[i].id === want) return st.listings[i]
    for (i = 0; i < st.mine.length; i++) if (st.mine[i].id === want) return st.mine[i]
    return null
  }

  // ══════════════════════════════════════════════════════════════
  // 화면
  // ══════════════════════════════════════════════════════════════
  var activeAuction = null

  function openAuctionScreen(st) {
    var scr = null

    function send(act, extra) {
      var payload = extra || {}
      payload.act = act
      try { if (mc.player) mc.player.sendData(CH.AUCTION_ACT, payload) } catch (e) {}
    }

    function setMsg(st2, text) {
      st2.msg = String(text || '')
      st2.lastMsgAt = nowMs()
    }

    function doAction(st2, action) {
      if (!action) return
      var L = null
      if (action.indexOf('tab:') === 0) {
        var tab = action.substring(4)
        if (tab !== 'list' && tab !== 'mine' && tab !== 'mail') return
        st2.tab = tab
        st2.page = 0
        st2.selId = ''
        playSfxSet('tab')
        return
      }
      if (action.indexOf('cat:') === 0) {
        st2.cat = action.substring(4)
        st2.page = 0
        playSfxSet('click')
        return
      }
      if (action === 'sort') {
        var idx = 0
        for (var s = 0; s < A.SORTS.length; s++) if (A.SORTS[s].id === st2.sort) idx = s
        st2.sort = A.SORTS[(idx + 1) % A.SORTS.length].id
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
        playSfxSet('click')
        return
      }
      if (action === 'register') {
        if (st2.inv.length === 0) {
          setMsg(st2, '가방이 비어 있습니다.')
          playSfxSet('fail')
          return
        }
        st2.modal = { kind: 'register', slot: -1, invScroll: 0, dur: A.DEFAULT_DURATION, price: '', buyout: '' }
        st2.pendingFocus = 'price'
        playSfxSet('open')
        return
      }
      if (action.indexOf('pick:') === 0) {
        var slot = Math.floor(Number(action.substring(5)))
        if (!(slot >= 0)) return
        if (st2.modal) st2.modal.slot = slot
        playSfxSet('click')
        return
      }
      if (action.indexOf('dur:') === 0) {
        if (!st2.modal) return
        st2.modal.dur = action.substring(4)
        playSfxSet('click')
        return
      }
      if (action === 'reg_ok') {
        if (!st2.modal) return
        var m = st2.modal
        if (!(m.slot >= 0)) {
          setMsg(st2, '올릴 아이템을 골라 주세요.')
          playSfxSet('fail')
          return
        }
        var price = TA.parseMoney(m.price)
        if (price < 0) {
          setMsg(st2, '시작가를 숫자로 입력해 주세요.')
          playSfxSet('fail')
          return
        }
        var buyout = 0
        if (String(m.buyout || '').length > 0) {
          buyout = TA.parseMoney(m.buyout)
          if (buyout < 0) {
            setMsg(st2, '즉시구매가를 숫자로 입력해 주세요.')
            playSfxSet('fail')
            return
          }
        }
        send('register', { slot: m.slot, start: price, buyout: buyout, dur: m.dur })
        st2.modal = null
        playSfxSet('click')
        return
      }
      if (action === 'reg_cancel') {
        st2.modal = null
        playSfxSet('click')
        return
      }
        if (action === 'bid') {
        L = findById(st2, st2.selId)
        if (!L) return
        var raw = st2.bidBox ? String(st2.bidBox.getValue() || '') : ''
        var amt = TA.parseMoney(raw)
        if (amt < 0) {
          setMsg(st2, '입찰가를 숫자로 입력해 주세요.')
          playSfxSet('fail')
          return
        }
        var v = TA.validBid(amt, L.topBid, L.start, L.buyout)
        if (!v.ok) {
          setMsg(st2, v.why)
          playSfxSet('fail')
          return
        }
        send('bid', { id: L.id, amount: amt })
        playSfxSet('bid')
        return
      }
      if (action === 'buy') {
        L = findById(st2, st2.selId)
        if (!L) return
        if (!(L.buyout > 0)) return
        if (st2.balance >= 0 && st2.balance < L.buyout) {
          setMsg(st2, '잔액이 부족합니다. (필요 ' + TA.fmtMoney(L.buyout) + '원)')
          playSfxSet('fail')
          return
        }
        send('buy', { id: L.id })
        playSfxSet('buy')
        return
      }
      if (action === 'cancel_listing') {
        L = findById(st2, st2.selId)
        if (!L) return
        if (L.topBid > 0) {
          setMsg(st2, '입찰이 들어온 경매는 내릴 수 없습니다.')
          playSfxSet('fail')
          return
        }
        send('cancel', { id: L.id })
        playSfxSet('click')
        return
      }
      if (action.indexOf('take:') === 0) {
        send('take', { mid: action.substring(5) })
        playSfxSet('take')
        return
      }
      if (action === 'take_all') {
        send('take_all')
        playSfxSet('take')
        return
      }
      if (action === 'refresh_btn') {
        send('refresh')
        return
      }
    }

    function syncWidgets(st2, L) {
      var vis = []
      var i
      // 검색칸: 목록·내 경매 탭에서만
      if (st2.searchBox) {
        var showSearch = (st2.tab === 'list' || st2.tab === 'mine') && !st2.modal
        try { st2.searchBox.setVisible(showSearch) } catch (e1) { try { st2.searchBox.visible = showSearch } catch (e1b) {} }
        try { st2.searchBox.setX(L.search.x) } catch (e2) {}
        try { st2.searchBox.setY(L.search.y) } catch (e3) {}
        if (showSearch) vis.push(st2.searchBox)
      }
      // 입찰가: 목록 탭에서 남의 경매를 골랐을 때
      if (st2.bidBox) {
        var showBid = (st2.tab === 'list' && !st2.modal && L && !L.isMine)
        try { st2.bidBox.setVisible(Boolean(showBid)) } catch (e4) { try { st2.bidBox.visible = Boolean(showBid) } catch (e4b) {} }
        try { st2.bidBox.setX(L_bidX(L)) } catch (e5) {}
        try { st2.bidBox.setY(L_bidY(L)) } catch (e6) {}
        if (showBid) vis.push(st2.bidBox)
      }
      // 등록 창 입력칸
      var modal = st2.modal
      var showReg = Boolean(modal && modal.kind === 'register')
      if (st2.priceBox) {
        try { st2.priceBox.setVisible(showReg) } catch (e7) { try { st2.priceBox.visible = showReg } catch (e7b) {} }
        try { st2.priceBox.setX(L.modal.priceBox.x) } catch (e8) {}
        try { st2.priceBox.setY(L.modal.priceBox.y) } catch (e9) {}
        if (showReg) vis.push(st2.priceBox)
      }
      if (st2.buyoutBox) {
        try { st2.buyoutBox.setVisible(showReg) } catch (e10) { try { st2.buyoutBox.visible = showReg } catch (e10b) {} }
        try { st2.buyoutBox.setX(L.modal.buyoutBox.x) } catch (e11) {}
        try { st2.buyoutBox.setY(L.modal.buyoutBox.y) } catch (e12) {}
        if (showReg) vis.push(st2.buyoutBox)
      }
      var focused = null
      try { focused = scr.getFocused() } catch (e13) { focused = null }
      if (focused && vis.indexOf(focused) < 0) {
        try { scr.setFocused(null) } catch (e14) {}
      }
    }

    function L_bidX(L) { return L.bidBox.x }
    function L_bidY(L) { return L.bidBox.y }

    scr = new JavaAdapter(McScreen, {
      init() {
        this.super$init()
        var L = layoutOf(this.width, this.height)

        var sb = new McEditBox(this.font, L.search.x, L.search.y, L.search.w, L.search.h, Text.of('검색'))
        try { sb.setMaxLength(24) } catch (e1) {}
        try { sb.setValue(String(st.search || '')) } catch (e2) {}
        try { sb.setHint(Text.of('아이템·판매자 검색')) } catch (e3) {}
        try { this.addRenderableWidget(sb) } catch (e4) {}
        st.searchBox = sb

        var bb = new McEditBox(this.font, L.bidBox.x, L.bidBox.y, L.bidBox.w, L.bidBox.h, Text.of('입찰가'))
        try { bb.setMaxLength(12) } catch (e5) {}
        try { bb.setHint(Text.of('입찰가 (원)')) } catch (e6) {}
        try { this.addRenderableWidget(bb) } catch (e7) {}
        st.bidBox = bb

        var pb = new McEditBox(this.font, L.modal.priceBox.x, L.modal.priceBox.y, L.modal.priceBox.w, L.modal.priceBox.h, Text.of('시작가'))
        try { pb.setMaxLength(12) } catch (e8) {}
        try { pb.setHint(Text.of('시작가')) } catch (e9) {}
        try { this.addRenderableWidget(pb) } catch (e10) {}
        st.priceBox = pb

        var ob = new McEditBox(this.font, L.modal.buyoutBox.x, L.modal.buyoutBox.y, L.modal.buyoutBox.w, L.modal.buyoutBox.h, Text.of('즉시구매가'))
        try { ob.setMaxLength(12) } catch (e11) {}
        try { ob.setHint(Text.of('즉시구매가(선택)')) } catch (e12) {}
        try { this.addRenderableWidget(ob) } catch (e13) {}
        st.buyoutBox = ob
      },

      renderBackground(g, mx, my, partialTick) {},

      render(g, mx, my, partialTick) {
        this.super$renderBackground(g, mx, my, partialTick)
        var font = this.font
        var st2 = st
        var L = layoutOf(this.width, this.height)

        st2.hoverTip = null
        // 위젯 → 상태
        if (st2.searchBox && st2.tab !== 'mail' && !st2.modal) {
          var sv = ''
          try { sv = String(st2.searchBox.getValue() || '') } catch (e0) { sv = st2.search }
          if (sv !== st2.search) st2.search = sv
        }
        if (st2.modal && st2.modal.kind === 'register') {
          try { if (st2.priceBox) st2.modal.price = String(st2.priceBox.getValue() || '') } catch (e1) {}
          try { if (st2.buyoutBox) st2.modal.buyout = String(st2.buyoutBox.getValue() || '') } catch (e2) {}
        }

        var list = visibleListings(st2)
        var rows = rowsOf(L)
        var pages = Math.max(1, Math.ceil(list.length / rows))
        st2.page = clampInt(st2.page, 0, pages - 1)
        var L2 = null
        var selId = String(st2.selId || '')
        if (!selId && list.length > 0) {
          st2.selId = list[0].id
          selId = st2.selId
        }
        L2 = findById(st2, selId)

        syncWidgets(st2, L)

        // ── 창 ──
        fillRect(g, 0, 0, this.width, this.height, C.dim)
        blitTex(g, 'shadow', L.x - 5, L.y - 5, L.w + 10, L.h + 10)
        var okWin = blitNine(g, 'window', L.x, L.y, L.w, L.h, 96, 26)
        if (!okWin) {
          vgrad(g, L.x, L.y, L.w, L.h, (0xF0161220 | 0), (0xF00A0810 | 0))
          box(g, L.x, L.y, L.w, L.h, C.goldLo)
          box(g, L.x + 2, L.y + 2, L.w - 4, L.h - 4, (0x70E8C482 | 0))
          box(g, L.x + 3, L.y + 3, L.w - 6, L.h - 6, C.ink)
        }

        // 제목
        var tp = blitTex(g, 'title', L.title.x, L.title.y, L.title.w, L.title.h)
        if (!tp) bevel(g, L.title.x, L.title.y, L.title.w, L.title.h, (0xFF2E2438 | 0), (0xFF161020 | 0), C.goldLo)
        var gv = blitTex(g, 'gavel', L.title.x + 4, L.title.y + 3, 16, 16)
        if (!gv) {
          fillRect(g, L.title.x + 6, L.title.y + 12, 10, 2, C.gold)
          fillRect(g, L.title.x + 10, L.title.y + 6, 2, 8, C.gold)
        }
        drawCenter(g, font, '서 버  경 매 장', L.x + L.w / 2, L.title.y + 7, C.goldHi, true)

        // 닫기
        var closeHov = hit(mx, my, L.close.x, L.close.y, L.close.w, L.close.h)
        var closeOk = blitTex(g, 'close', L.close.x, L.close.y, L.close.w, L.close.h)
        if (!closeOk) {
          bevel(g, L.close.x, L.close.y, L.close.w, L.close.h, closeHov ? C.brass : (0xFF2E2438 | 0), (0xFF120C18 | 0), C.goldLo)
          drawCenter(g, font, 'X', L.close.x + L.close.w / 2, L.close.y + 4, C.cream, false)
        }
        var clicks = []
        clicks.push({ x: L.close.x, y: L.close.y, w: L.close.w, h: L.close.h, action: 'close' })

        // 잔액(풍선) — 닫기 단추 왼쪽
        drawMoneyChip(g, font, L.close.x - 6, L.close.y, st2)

        drawTabs(g, font, L, st2, mx, my, clicks)
        if (st2.tab !== 'mail') drawFilters(g, font, L, st2, mx, my, clicks)

        if (st2.tab === 'mail') {
          drawMailTab(g, font, L, st2, mx, my, clicks)
        } else {
          drawCards(g, font, L, st2, list, rows, mx, my, clicks)
          drawDetail(g, font, L, st2, L2, mx, my, clicks)
        }

        drawStatus(g, font, L, st2, mx, my, clicks)

        if (st2.modal) drawRegisterModal(g, font, L, st2, mx, my, clicks)

        // 입력칸 — 등록 창 입력칸은 모달 위 레이어에 그린다
        drawWidgetAt(g, st2.searchBox, mx, my, partialTick, 0)
        drawWidgetAt(g, st2.bidBox, mx, my, partialTick, 0)
        drawWidgetAt(g, st2.priceBox, mx, my, partialTick, 320)
        drawWidgetAt(g, st2.buyoutBox, mx, my, partialTick, 320)

        if (st2.hoverTip) drawTooltip(g, font, mx, my, this.width, this.height, st2.hoverTip)

        this.__clicks = clicks
      },

      mouseClicked(mx, my, button) {
        if (button !== 0) return this.super$mouseClicked(mx, my, button)
        var st2 = st
        var inModal = Boolean(st2.modal)
        if (this.__clicks) {
          for (var i = this.__clicks.length - 1; i >= 0; i--) {
            var a = this.__clicks[i]
            if (!hit(mx, my, a.x, a.y, a.w, a.h)) continue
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
            if (a.action === 'modal_focus') {
              var which = String(a.which || '')
              try {
                if (which === 'price' && st2.priceBox) this.setFocused(st2.priceBox)
                else if (which === 'buyout' && st2.buyoutBox) this.setFocused(st2.buyoutBox)
                else if (which === 'bid' && st2.bidBox) this.setFocused(st2.bidBox)
                else if (which === 'search' && st2.searchBox) this.setFocused(st2.searchBox)
              } catch (eF) {}
              return true
            }
            if (a.action) doAction(st2, a.action)
            return true
          }
        }
        return this.super$mouseClicked(mx, my, button)
      },

      mouseScrolled(mx, my, sx, sy) {
        var st2 = st
        var L = layoutOf(this.width, this.height)
        if (st2.modal && st2.modal.kind === 'register') {
          var mg = L.modal
          if (hit(mx, my, mg.gridX, mg.gridY, mg.gridW, mg.gridH)) {
            var maxStart = Math.max(0, 41 - (mg.cols * mg.rows))
            st2.modal.invScroll = clampInt(clampInt(st2.modal.invScroll, 0, maxStart) + (sy < 0 ? mg.cols : -mg.cols), 0, maxStart)
            return true
          }
          return false
        }
        if (st2.tab === 'list' || st2.tab === 'mine') {
          if (hit(mx, my, L.list.x, L.list.y, L.list.w, L.list.h)) {
            var list = visibleListings(st2)
            var pages = Math.max(1, Math.ceil(list.length / rowsOf(L)))
            st2.page = clampInt(st2.page + (sy < 0 ? 1 : -1), 0, pages - 1)
            return true
          }
        }
        return false
      },

      keyPressed(keyCode, scanCode, modifiers) {
        var st2 = st
        if (keyCode === 256) {
          if (st2.modal) {
            st2.modal = null
            return true
          }
          mc.setScreen(null)
          return true
        }
        if (st2.modal && keyCode === 257) {
          doAction(st2, 'reg_ok')
          return true
        }
        if (!st2.modal && keyCode === 82) {
          doAction(st2, 'refresh')
          return true
        }
        return this.super$keyPressed(keyCode, scanCode, modifiers)
      },

      removed() {},
      isPauseScreen() { return false }
    }, Text.of('서버 경매장'))

    try { scr.__auctionState = st } catch (eS) {}
    return scr
  }

  function openAuction(st) {
    var scr = openAuctionScreen(st)
    mc.setScreen(scr)
    activeAuction = scr
    playSfxSet('open')
  }

  // ══════════════════════════════════════════════════════════════
  // 그리기 — 머리 · 탭 · 필터
  // ══════════════════════════════════════════════════════════════
  function drawMoneyChip(g, font, right, y, st) {
    var txt = (st.balance < 0) ? '잔액 ?' : TA.fmtMoneyShort(st.balance)
    var w = Math.max(52, strW(font, txt) + 20)
    var x = Math.round(right - w)
    var h = 14
    var drawn = blitTex(g, 'chip', x, y, w, h)
    if (!drawn) bevel(g, x, y, w, h, (0xFF2A2234 | 0), (0xFF141020 | 0), C.goldLo)
    var ci = blitTex(g, 'coin', x + 2, y + 2, 11, 11)
    if (!ci) {
      fillRect(g, x + 4, y + 4, 7, 7, (0xFFE8C482 | 0))
      box(g, x + 4, y + 4, 7, 7, C.goldLo)
    }
    drawRight(g, font, txt, x + w - 4, y + 4, st.balance < 0 ? C.red : C.goldHi, true)
  }

  function drawTabs(g, font, L, st, mx, my, clicks) {
    var tabs = [
      { id: 'list', label: '경매 목록' },
      { id: 'mine', label: '내 경매' },
      { id: 'mail', label: '수령함' }
    ]
    var x = L.tabX
    for (var i = 0; i < tabs.length; i++) {
      var t = tabs[i]
      var on = (st.tab === t.id)
      var w = L.tabW
      var label = t.label
      if (t.id === 'mail') label = '수령함 ' + (st.mail.length > 0 ? String(st.mail.length) : '')
      var drawn = blitTex(g, on ? 'tabOn' : 'tabOff', x, L.tabY, w, L.tabH)
      if (!drawn) {
        bevel(g, x, L.tabY, w, L.tabH,
          on ? (0xFF4A3A20 | 0) : (0xFF201A28 | 0), on ? (0xFF2A2010 | 0) : (0xFF120E18 | 0),
          on ? C.gold : C.goldLo)
      }
      drawCenter(g, font, fitText(font, label, w - 6), x + w / 2, L.tabY + 3, on ? C.goldHi : C.txtDim, on)
      clicks.push({ x: x, y: L.tabY, w: w, h: L.tabH, action: 'tab:' + t.id })
      x = x + w + L.tabGap
    }
    // 등록 단추는 목록·내 경매 탭 모두에서
    if (st.tab !== 'mail') {
      var rb = L.regBtn
      var hov = hit(mx, my, rb.x, rb.y, rb.w, rb.h)
      var okR = blitTex(g, 'btnGold', rb.x, rb.y, rb.w, rb.h)
      if (!okR) bevel(g, rb.x, rb.y, rb.w, rb.h, hov ? (0xFF7A5620 | 0) : (0xFF4A3418 | 0), (0xFF241808 | 0), C.gold)
      drawCenter(g, font, '+ 등록', rb.x + rb.w / 2, rb.y + 3, C.goldHi, true)
      clicks.push({ x: rb.x, y: rb.y, w: rb.w, h: rb.h, action: 'register' })
    }
  }

  function drawFilters(g, font, L, st, mx, my, clicks) {
    // 검색칸 자리(빈 홈) — EditBox 가 위에 그려진다
    fillRect(g, L.search.x, L.search.y, L.search.w, L.search.h, (0xB0120E18 | 0))
    box(g, L.search.x, L.search.y, L.search.w, L.search.h, C.slotEdge)

    var x = L.catX
    for (var i = 0; i < A.CATEGORIES.length; i++) {
      var cat = A.CATEGORIES[i]
      var on = (st.cat === cat.id)
      var w = L.catW
      var drawn = blitTex(g, on ? 'chipOn' : 'chip', x, L.catY, w, L.catH)
      if (!drawn) {
        bevel(g, x, L.catY, w, L.catH, on ? (0xFF4A3A20 | 0) : (0xFF1C1624 | 0), on ? (0xFF241A0C | 0) : (0xFF100C16 | 0),
          on ? C.gold : C.slotEdge)
      }
      drawCenter(g, font, cat.label, x + w / 2, L.catY + 3, on ? C.goldHi : C.txtDim, false)
      clicks.push({ x: x, y: L.catY, w: w, h: L.catH, action: 'cat:' + cat.id })
      x = x + w + L.catGap
    }
    // 정렬
    var sb = L.sortBtn
    var hov = hit(mx, my, sb.x, sb.y, sb.w, sb.h)
    var okS = blitTex(g, 'chip', sb.x, sb.y, sb.w, sb.h)
    if (!okS) bevel(g, sb.x, sb.y, sb.w, sb.h, hov ? (0xFF3A2E1A | 0) : (0xFF1C1624 | 0), (0xFF100C16 | 0), C.slotEdge)
    drawCenter(g, font, TA.sortLabel(st.sort), sb.x + sb.w / 2, sb.y + 3, C.txtDim, false)
    clicks.push({ x: sb.x, y: sb.y, w: sb.w, h: sb.h, action: 'sort' })
  }

  // ══════════════════════════════════════════════════════════════
  // 그리기 — 카드 목록
  // ══════════════════════════════════════════════════════════════
  function drawCards(g, font, L, st, list, rows, mx, my, clicks) {
    var r = L.list
    var ok = blitNine(g, 'panel', r.x, r.y, r.w, r.h, 64, 5)
    if (!ok) {
      vgrad(g, r.x, r.y, r.w, r.h, (0xE0161220 | 0), (0xE00C0912 | 0))
      box(g, r.x, r.y, r.w, r.h, C.goldLo)
    }
    var pages = Math.max(1, Math.ceil(list.length / rows))
    var page = clampInt(st.page, 0, pages - 1)
    var start = page * rows
    if (list.length === 0) {
      drawCenter(g, font, st.tab === 'mine' ? '올린 경매가 없습니다.' : '조건에 맞는 경매가 없습니다.',
        r.x + r.w / 2, r.y + r.h / 2 - 8, C.txtFaint, false)
      drawCenter(g, font, st.tab === 'mine' ? '[+ 등록] 으로 첫 경매를 올려 보세요' : '검색어·분류를 바꿔 보세요',
        r.x + r.w / 2, r.y + r.h / 2 + 4, C.txtFaint, false)
      return
    }
    for (var i = 0; i < rows; i++) {
      var idx = start + i
      if (idx >= list.length) break
      var L2 = list[idx]
      var ry = r.y + 4 + i * (CARD_H + 1)
      var on = (String(st.selId) === String(L2.id))
      var hov = hit(mx, my, r.x + 3, ry, r.w - 6, CARD_H)
      if (on) {
        var rs = blitTex(g, 'rowSel', r.x + 3, ry, r.w - 6, CARD_H)
        if (!rs) fillRect(g, r.x + 3, ry, r.w - 6, CARD_H, (0x46E8C482 | 0))
      } else if (hov) {
        fillRect(g, r.x + 3, ry, r.w - 6, CARD_H, (0x24E8C482 | 0))
      }
      // 아이콘
      drawItemAt(g, L2, r.x + 15, ry + 13, 1)
      if (L2.count > 1) drawRight(g, font, String(L2.count), r.x + 23, ry + 16, C.cream, true)
      // 이름 + 등급
      var nameCol = L2.grade ? TA.gradeColor(L2.grade) : C.cream
      var nm = fitText(font, L2.name, r.w - 96)
      drawStr(g, font, nm, r.x + 27, ry + 3, nameCol, true)
      var sub = TA.categoryLabel(L2.category)
      if (L2.enh > 0) sub = '+' + L2.enh + ' · ' + sub
      drawStr(g, font, sub, r.x + 27, ry + 13, C.txtFaint, false)
      // 가격 · 남은 시간
      var px = r.x + r.w - 6
      var priceTxt = TA.fmtMoneyShort(priceOf(L2)) + '원'
      drawRight(g, font, priceTxt, px, ry + 3, C.goldHi, true)
      var remain = remainOf(st, L2)
      var remTxt = remain <= 0 ? '마감' : TA.fmtClock(remain)
      var remCol = remain < 3600000 ? C.red : (remain < 6 * 3600000 ? C.gold : C.txtDim)
      drawRight(g, font, remTxt, px, ry + 13, remCol, false)
      if (L2.topBid > 0) {
        drawStr(g, font, '입찰', r.x + 27 + strW(font, nm) + 3, ry + 3, C.green, false)
      }
      clicks.push({ x: r.x + 3, y: ry, w: r.w - 6, h: CARD_H, action: 'sel:' + L2.id })
      if (hov) st.hoverTip = listingTip(L2, st)
    }
    // 페이지
    if (pages > 1) {
      var py = r.y + r.h - 13
      drawStr(g, font, '◀', r.x + 5, py, C.goldLo, false)
      clicks.push({ x: r.x + 3, y: py - 1, w: 11, h: 11, action: 'prev' })
      drawCenter(g, font, (page + 1) + ' / ' + pages, r.x + r.w / 2, py, C.txtDim, false)
      drawRight(g, font, '▶', r.x + r.w - 9, py, C.goldLo, false)
      clicks.push({ x: r.x + r.w - 13, y: py - 1, w: 11, h: 11, action: 'next' })
    }
  }

  // ══════════════════════════════════════════════════════════════
  // 그리기 — 상세
  // ══════════════════════════════════════════════════════════════
  function drawDetail(g, font, L, st, L2, mx, my, clicks) {
    var r = L.detail
    var ok = blitNine(g, 'inset', r.x, r.y, r.w, r.h, 48, 5)
    if (!ok) {
      vgrad(g, r.x, r.y, r.w, r.h, (0xD0181424 | 0), (0xD00A0812 | 0))
      box(g, r.x, r.y, r.w, r.h, C.goldLo)
    }
    if (!L2) {
      drawCenter(g, font, '왼쪽에서 경매를 고르세요', r.x + r.w / 2, r.y + r.h / 2 - 4, C.txtFaint, false)
      return
    }
    // 아이템 전시 (창이 낮으면 조금 작게)
    var compact = r.h < 160
    var slotSize = compact ? 26 : 30
    var sx = r.x + Math.floor((r.w - slotSize) / 2)
    var sy = r.y + 5
    var drawn = blitTex(g, 'slot', sx, sy, slotSize, slotSize)
    if (!drawn) {
      fillRect(g, sx, sy, slotSize, slotSize, C.slotBg)
      box(g, sx, sy, slotSize, slotSize, C.slotEdge)
    }
    drawItemAt(g, L2, sx + slotSize / 2, sy + slotSize / 2, compact ? 1.2 : 1.45)
    if (L2.count > 1) drawRight(g, font, String(L2.count), sx + slotSize - 2, sy + slotSize - 9, C.cream, true)
    if (hit(mx, my, sx, sy, slotSize, slotSize)) st.hoverTip = listingTip(L2, st)

    // 이름 · 등급 · 판매자
    var nameCol = L2.grade ? TA.gradeColor(L2.grade) : C.cream
    drawCenter(g, font, fitText(font, L2.name, r.w - 12), r.x + r.w / 2, sy + slotSize + 1, nameCol, true)
    var sub = []
    if (L2.grade) sub.push(TA.gradeName(L2.grade))
    if (L2.enh > 0) sub.push('+' + L2.enh)
    if (L2.count > 1) sub.push('x' + L2.count)
    sub.push(TA.categoryLabel(L2.category))
    if (compact) sub.push(L2.isMine ? '나' : L2.seller)
    drawCenter(g, font, fitText(font, sub.join(' · '), r.w - 12), r.x + r.w / 2, sy + slotSize + 9, C.txtFaint, false)
    var infoTop = sy + slotSize + (compact ? 19 : 27)
    if (!compact) {
      drawCenter(g, font, fitText(font, '판매자 ' + (L2.isMine ? '나' : L2.seller), r.w - 12),
        r.x + r.w / 2, sy + slotSize + 17, L2.isMine ? C.gold : C.txtDim, false)
    }

    // 정보 줄 — 자리가 모자라면 아래 단추 위쪽까지만 그린다 (겹침 방지)
    var remain = remainOf(st, L2)
    var remCol = remain <= 0 ? C.red : (remain < 3600000 ? C.red : C.paper)
    var rows = []
    rows.push(['시작가', TA.fmtMoney(L2.start) + '원', C.paper])
    rows.push([L2.topBid > 0 ? '현재가' : '현재가 (입찰 없음)', TA.fmtMoney(priceOf(L2)) + '원',
      L2.topBid > 0 ? C.greenHi : C.txtDim])
    rows.push(['즉시구매', L2.buyout > 0 ? (TA.fmtMoney(L2.buyout) + '원') : '없음',
      L2.buyout > 0 ? C.goldHi : C.txtFaint])
    rows.push(['남은 시간', remain <= 0 ? '마감' : TA.fmtDuration(remain), remCol])
    rows.push(['수수료', A.FEE_PCT + '% · ' + TA.fmtMoney(TA.netOf(priceOf(L2))) + '원', C.txtFaint])
    if (L2.topBid > 0) rows.push(['최고 입찰', L2.topName, C.green])

    var areaTop = L2.isMine ? (r.y + r.h - 34) : (compact ? (r.y + r.h - 54) : (r.y + r.h - 60))
    var lineH = 9
    var fit = Math.floor((areaTop - infoTop) / lineH)
    for (var ri = 0; ri < rows.length && ri < fit; ri++) {
      infoRow(g, font, r, infoTop + ri * lineH, rows[ri][0], rows[ri][1], rows[ri][2])
    }
    // 수수료 줄이 들어가지 못한 좁은 창에서는 단추 위 안내줄에 수수료를 적는다
    var feeShown = fit >= 5
    var feeText = '수수료 ' + A.FEE_PCT + '% · ' + TA.fmtMoney(TA.netOf(priceOf(L2))) + '원'

    // 입찰 / 즉시구매 / 내리기
    if (L2.isMine) {
      var cw = r.w - 12
      var cy = r.y + r.h - 20
      var canCancel = L2.topBid <= 0
      // 좁은 창에서는 수수료를 내리기 단추 바로 위에 적는다
      if (!feeShown) drawStr(g, font, fitText(font, feeText, cw), r.x + 6, cy - 10, C.txtFaint, false)
      var hovC = hit(mx, my, r.x + 6, cy, cw, 16)
      var okC = blitTex(g, canCancel ? 'btnDanger' : 'btnOff', r.x + 6, cy, cw, 16)
      if (!okC) bevel(g, r.x + 6, cy, cw, 16, canCancel ? (0xFF6B2320 | 0) : (0xFF241C2C | 0), (0xFF1A0A0A | 0), canCancel ? C.red : C.slotEdge)
      drawCenter(g, font, canCancel ? '경매 내리기' : '입찰이 있어 내릴 수 없음', r.x + 6 + cw / 2, cy + 4,
        canCancel ? C.redHi : C.txtFaint, false)
      clicks.push({ x: r.x + 6, y: cy, w: cw, h: 16, action: 'cancel_listing' })
      return
    }
    // 입찰칸 — EditBox 가 위에 그려진다
    var bidY = compact ? (r.y + r.h - 40) : (r.y + r.h - 46)
    var bb = { x: r.x + 6, y: bidY, w: r.w - 12, h: 12 }
    fillRect(g, bb.x, bb.y, bb.w, bb.h, (0xC00C0912 | 0))
    box(g, bb.x, bb.y, bb.w, bb.h, C.slotEdge)
    if (hit(mx, my, bb.x, bb.y, bb.w, bb.h)) {
      clicks.push({ x: bb.x - 1, y: bb.y - 1, w: bb.w + 2, h: bb.h + 2, action: 'modal_focus', which: 'bid' })
    }
    var minNext = TA.minNextBid(L2.topBid, L2.start)
    var hint = '최소 ' + TA.fmtMoneyShort(minNext) + '원'
    if (!feeShown) hint = hint + ' · 수수료 ' + A.FEE_PCT + '%'
    drawStr(g, font, fitText(font, hint, r.w - 12), r.x + 6, bb.y - 10, C.txtFaint, false)

    var halfW = Math.floor((r.w - 16) / 2)
    var by = bidY + 14
    var bidOk = true
    var b1 = { x: r.x + 6, y: by, w: halfW, h: 14 }
    var h1 = hit(mx, my, b1.x, b1.y, b1.w, b1.h)
    var d1 = blitTex(g, bidOk ? 'btnOk' : 'btnOff', b1.x, b1.y, b1.w, b1.h)
    if (!d1) bevel(g, b1.x, b1.y, b1.w, b1.h, bidOk ? (0xFF2F6B45 | 0) : (0xFF241C2C | 0), (0xFF12301B | 0), bidOk ? C.green : C.slotEdge)
    drawCenter(g, font, '입찰', b1.x + b1.w / 2, b1.y + 4, bidOk ? C.greenHi : C.txtFaint, false)
    clicks.push({ x: b1.x, y: b1.y, w: b1.w, h: b1.h, action: 'bid' })

    var b2 = { x: r.x + 6 + halfW + 4, y: by, w: r.w - 12 - halfW - 4, h: 14 }
    var canBuy = L2.buyout > 0
    var d2 = blitTex(g, canBuy ? 'btnGold' : 'btnOff', b2.x, b2.y, b2.w, b2.h)
    if (!d2) bevel(g, b2.x, b2.y, b2.w, b2.h, canBuy ? (0xFF7A5620 | 0) : (0xFF241C2C | 0), (0xFF2A1C08 | 0), canBuy ? C.gold : C.slotEdge)
    drawCenter(g, font, canBuy ? '즉시구매' : '즉시구매 없음', b2.x + b2.w / 2, b2.y + 4, canBuy ? C.goldHi : C.txtFaint, false)
    clicks.push({ x: b2.x, y: b2.y, w: b2.w, h: b2.h, action: 'buy' })
  }

  function infoRow(g, font, r, y, label, value, col) {
    drawStr(g, font, label, r.x + 6, y, C.txtFaint, false)
    drawRight(g, font, value, r.x + r.w - 6, y, col, false)
  }

  // ══════════════════════════════════════════════════════════════
  // 그리기 — 수령함
  // ══════════════════════════════════════════════════════════════
  function drawMailTab(g, font, L, st, mx, my, clicks) {
    var r = { x: L.list.x, y: L.bodyY, w: L.list.w + 6 + L.detail.w, h: L.bodyH }
    var ok = blitNine(g, 'panel', r.x, r.y, r.w, r.h, 64, 5)
    if (!ok) {
      vgrad(g, r.x, r.y, r.w, r.h, (0xE0161220 | 0), (0xE00C0912 | 0))
      box(g, r.x, r.y, r.w, r.h, C.goldLo)
    }
    drawStr(g, font, '수령함', r.x + 7, r.y + 5, C.gold, true)
    var count = st.mail.length
    drawStr(g, font, count + '칸', r.x + 7 + strW(font, '수령함') + 6, r.y + 5, C.txtFaint, false)
    // 모두 받기
    var allBtn = { x: r.x + r.w - 66, y: r.y + 3, w: 60, h: 13 }
    var hovAll = hit(mx, my, allBtn.x, allBtn.y, allBtn.w, allBtn.h)
    var okA = blitTex(g, 'btnGold', allBtn.x, allBtn.y, allBtn.w, allBtn.h)
    if (!okA) bevel(g, allBtn.x, allBtn.y, allBtn.w, allBtn.h, (0xFF4A3418 | 0), (0xFF241808 | 0), C.gold)
    drawCenter(g, font, '모두 받기', allBtn.x + allBtn.w / 2, allBtn.y + 3, C.goldHi, false)
    clicks.push({ x: allBtn.x, y: allBtn.y, w: allBtn.w, h: allBtn.h, action: 'take_all' })

    if (count === 0) {
      drawCenter(g, font, '수령함이 비어 있습니다.', r.x + r.w / 2, r.y + r.h / 2 - 4, C.txtFaint, false)
      return
    }
    var rowH = 18
    var top = r.y + 18
    var rows = Math.max(1, Math.floor((r.h - 22) / rowH))
    var cols = Math.max(1, Math.floor((r.w - 10) / 210))
    var perPage = rows * cols
    var pages = Math.max(1, Math.ceil(count / perPage))
    var page = clampInt(st.page, 0, pages - 1)
    var start = page * perPage
    for (var i = 0; i < perPage; i++) {
      var idx = start + i
      if (idx >= count) break
      var m = st.mail[idx]
      var cx = r.x + 6 + Math.floor(i / rows) * 210
      var cy = top + (i % rows) * rowH
      var isMoney = (m.kind === 'money')
      if (isMoney) {
        var ci = blitTex(g, 'coin', cx, cy + 1, 13, 13)
        if (!ci) {
          fillRect(g, cx + 2, cy + 3, 9, 9, (0xFFE8C482 | 0))
          box(g, cx + 2, cy + 3, 9, 9, C.goldLo)
        }
      } else {
        drawItemAt(g, m, cx + 7, cy + 8, 0.75)
      }
      var label = isMoney ? (TA.fmtMoney(m.count) + '원') : (m.name + ' x' + m.count)
      var labelCol = isMoney ? C.goldHi : (m.grade ? TA.gradeColor(m.grade) : C.cream)
      drawStr(g, font, fitText(font, label, 118), cx + 17, cy + 1, labelCol, true)
      drawStr(g, font, fitText(font, String(m.note || ''), 118), cx + 17, cy + 10, C.txtFaint, false)
      var takeB = { x: cx + 138, y: cy + 2, w: 30, h: 14 }
      var hovT = hit(mx, my, takeB.x, takeB.y, takeB.w, takeB.h)
      var okT = blitTex(g, 'chip', takeB.x, takeB.y, takeB.w, takeB.h)
      if (!okT) bevel(g, takeB.x, takeB.y, takeB.w, takeB.h, hovT ? (0xFF3A2E1A | 0) : (0xFF1C1624 | 0), (0xFF100C16 | 0), C.goldLo)
      drawCenter(g, font, '받기', takeB.x + takeB.w / 2, takeB.y + 3, hovT ? C.goldHi : C.txtDim, false)
      clicks.push({ x: takeB.x, y: takeB.y, w: takeB.w, h: takeB.h, action: 'take:' + m.mid })
      if (hit(mx, my, cx, cy, 150, rowH - 2)) st.hoverTip = mailTip(m)
    }
    if (pages > 1) {
      var py = r.y + r.h - 12
      drawStr(g, font, '◀', r.x + 5, py, C.goldLo, false)
      clicks.push({ x: r.x + 3, y: py - 1, w: 11, h: 11, action: 'prev' })
      drawCenter(g, font, (page + 1) + ' / ' + pages, r.x + r.w / 2, py, C.txtDim, false)
      drawRight(g, font, '▶', r.x + r.w - 9, py, C.goldLo, false)
      clicks.push({ x: r.x + r.w - 13, y: py - 1, w: 11, h: 11, action: 'next' })
    }
  }

  // ══════════════════════════════════════════════════════════════
  // 그리기 — 상태줄
  // ══════════════════════════════════════════════════════════════
  function drawStatus(g, font, L, st, mx, my, clicks) {
    var r = L.status
    var msg = String(st.msg || '')
    // 오래된 안내는 자동으로 사라지게 (탭 설명이 계속 가려지지 않도록)
    if (msg && (nowMs() - Number(st.lastMsgAt || 0)) > 4500) msg = ''
    if (msg) {
      drawStr(g, font, fitText(font, msg, r.w - 40), r.x, r.y + 2, C.gold, false)
    } else if (st.tab === 'list') {
      var txt = '카드를 누르면 상세가 열립니다 · 휠로 페이지 · R 새로고침 · 낙찰 수수료 ' + A.FEE_PCT + '%'
      drawStr(g, font, fitText(font, txt, r.w - 40), r.x, r.y + 2, C.txtFaint, false)
    } else if (st.tab === 'mine') {
      drawStr(g, font, fitText(font, '내가 올린 경매 ' + st.mine.length + ' / ' + A.MAX_LISTINGS + '개 · 입찰이 없으면 내릴 수 있습니다', r.w - 40),
        r.x, r.y + 2, C.txtFaint, false)
    } else {
      drawStr(g, font, fitText(font, '받기 를 누르면 가방으로, 정산금은 계좌로 들어갑니다', r.w - 40), r.x, r.y + 2, C.txtFaint, false)
    }
    // 새로고침
    var rb = { x: r.x + r.w - 16, y: r.y, w: 16, h: 13 }
    var hov = hit(mx, my, rb.x, rb.y, rb.w, rb.h)
    var okR = blitTex(g, 'chip', rb.x, rb.y, rb.w, rb.h)
    if (!okR) bevel(g, rb.x, rb.y, rb.w, rb.h, hov ? (0xFF3A2E1A | 0) : (0xFF1C1624 | 0), (0xFF100C16 | 0), C.slotEdge)
    drawCenter(g, font, 'R', rb.x + rb.w / 2, rb.y + 3, hov ? C.goldHi : C.txtDim, false)
    clicks.push({ x: rb.x, y: rb.y, w: rb.w, h: rb.h, action: 'refresh' })
  }

  // ══════════════════════════════════════════════════════════════
  // 그리기 — 등록 창
  // ══════════════════════════════════════════════════════════════
  function drawRegisterModal(g, font, L, st, mx, my, clicks) {
    var mg = L.modal
    var modal = st.modal
    fillRect(g, L.x, L.y, L.w, L.h, (0x90000000 | 0))
    clicks.push({ x: L.x, y: L.y, w: L.w, h: L.h, action: 'modal_bg', modal: true })

    var ok = blitNine(g, 'window', mg.x, mg.y, mg.w, mg.h, 96, 18)
    if (!ok) {
      vgrad(g, mg.x, mg.y, mg.w, mg.h, (0xF0201830 | 0), (0xF00C0912 | 0))
      box(g, mg.x, mg.y, mg.w, mg.h, C.gold)
    }
    drawCenter(g, font, '경매 등록', mg.x + mg.w / 2, mg.y + 7, C.goldHi, true)
    // 닫기
    var cl = { x: mg.x + mg.w - 20, y: mg.y + 5, w: 14, h: 14 }
    var okC = blitTex(g, 'close', cl.x, cl.y, cl.w, cl.h)
    if (!okC) {
      bevel(g, cl.x, cl.y, cl.w, cl.h, (0xFF3A2418 | 0), (0xFF120C18 | 0), C.goldLo)
      drawCenter(g, font, 'X', cl.x + cl.w / 2, cl.y + 3, C.cream, false)
    }
    clicks.push({ x: cl.x, y: cl.y, w: cl.w, h: cl.h, action: 'reg_cancel', modal: true })

    // 가방 격자
    drawStr(g, font, '올릴 아이템', mg.gridX, mg.gridY - 9, C.txtDim, false)
    var startIdx = clampInt(modal.invScroll, 0, Math.max(0, 41 - (mg.cols * mg.rows)))
    for (var i = 0; i < mg.cols * mg.rows; i++) {
      var slotIdx = startIdx + i
      var col = i % mg.cols
      var row = Math.floor(i / mg.cols)
      var cx = mg.gridX + col * (mg.cell + 1)
      var cy = mg.gridY + row * (mg.cell + 1)
      var rec = null
      for (var k = 0; k < st.inv.length; k++) {
        if (st.inv[k].slot === slotIdx) { rec = st.inv[k]; break }
      }
      var isSel = (rec && modal.slot === slotIdx)
      var drawn = blitTex(g, isSel ? 'slotSel' : 'slot', cx, cy, mg.cell, mg.cell)
      if (!drawn) {
        fillRect(g, cx, cy, mg.cell, mg.cell, C.slotBg)
        box(g, cx, cy, mg.cell, mg.cell, isSel ? C.gold : C.slotEdge)
      }
      if (rec) {
        drawItemAt(g, rec, cx + mg.cell / 2, cy + mg.cell / 2, 0.8)
        if (rec.count > 1) drawRight(g, font, String(rec.count), cx + mg.cell - 1, cy + mg.cell - 8, C.cream, true)
        clicks.push({ x: cx, y: cy, w: mg.cell, h: mg.cell, action: 'pick:' + slotIdx, modal: true })
        if (hit(mx, my, cx, cy, mg.cell, mg.cell)) st.hoverTip = itemTip(rec)
      }
    }
    if (st.inv.length === 0) {
      drawCenter(g, font, '가방이 비어 있습니다', mg.gridX + mg.gridW / 2, mg.gridY + mg.gridH / 2, C.txtFaint, false)
    }
    // 선택한 아이템 안내 (격자 아래 빈자리)
    var picked = null
    for (var pi = 0; pi < st.inv.length; pi++) {
      if (st.inv[pi].slot === modal.slot) { picked = st.inv[pi]; break }
    }
    var pickY2 = mg.gridY + mg.gridH + 5
    if (picked) {
      drawStr(g, font, fitText(font, '선택 · ' + picked.name, mg.gridW), mg.gridX, pickY2,
        picked.grade ? TA.gradeColor(picked.grade) : C.goldHi, true)
      drawStr(g, font, '마감 ' + TA.fmtDate(nowMs() + TA.durationOf(modal.dur).ms), mg.gridX, pickY2 + 10, C.txtFaint, false)
    } else {
      drawStr(g, font, '가방에서 올릴 아이템을 고르세요', mg.gridX, pickY2, C.txtFaint, false)
    }

    // 오른쪽 — 가격 · 기간
    var px = mg.priceBox.x
    drawStr(g, font, '시작가', px - 0, mg.priceBox.y - 9, C.txtDim, false)
    fillRect(g, mg.priceBox.x, mg.priceBox.y, mg.priceBox.w, mg.priceBox.h, (0xC00C0912 | 0))
    box(g, mg.priceBox.x, mg.priceBox.y, mg.priceBox.w, mg.priceBox.h, C.slotEdge)
    drawStr(g, font, '원', mg.priceBox.x + mg.priceBox.w + 2, mg.priceBox.y + 3, C.txtFaint, false)

    drawStr(g, font, '즉시구매가(선택)', mg.buyoutBox.x, mg.buyoutBox.y - 9, C.txtDim, false)
    fillRect(g, mg.buyoutBox.x, mg.buyoutBox.y, mg.buyoutBox.w, mg.buyoutBox.h, (0xC00C0912 | 0))
    box(g, mg.buyoutBox.x, mg.buyoutBox.y, mg.buyoutBox.w, mg.buyoutBox.h, C.slotEdge)
    drawStr(g, font, '원', mg.buyoutBox.x + mg.buyoutBox.w + 2, mg.buyoutBox.y + 3, C.txtFaint, false)

    drawStr(g, font, '기간', px, mg.durY - 9, C.txtDim, false)
    var dx = px
    for (var d = 0; d < A.DURATIONS.length; d++) {
      var du = A.DURATIONS[d]
      var on = (modal.dur === du.id)
      var okD = blitTex(g, on ? 'chipOn' : 'chip', dx, mg.durY, mg.durW, mg.durH)
      if (!okD) bevel(g, dx, mg.durY, mg.durW, mg.durH, on ? (0xFF4A3A20 | 0) : (0xFF1C1624 | 0), (0xFF100C16 | 0), on ? C.gold : C.slotEdge)
      drawCenter(g, font, du.short, dx + mg.durW / 2, mg.durY + 3, on ? C.goldHi : C.txtDim, false)
      clicks.push({ x: dx, y: mg.durY, w: mg.durW, h: mg.durH, action: 'dur:' + du.id, modal: true })
      dx = dx + mg.durW + 2
    }
    // 수수료 안내
    drawStr(g, font, '낙찰 시 수수료 ' + A.FEE_PCT + '%', px, mg.durY + 18, C.txtFaint, false)
    var priceNow = TA.parseMoney(modal.price)
    if (priceNow > 0) {
      drawStr(g, font, '받게 되는 금액 ' + TA.fmtMoney(TA.netOf(priceNow)) + '원', px, mg.durY + 28, C.gold, false)
    }

    // 단추
    var okB = mg.ok
    var hovOk = hit(mx, my, okB.x, okB.y, okB.w, okB.h)
    var okOk = blitTex(g, 'btnOk', okB.x, okB.y, okB.w, okB.h)
    if (!okOk) bevel(g, okB.x, okB.y, okB.w, okB.h, hovOk ? (0xFF3E8155 | 0) : (0xFF2F6B45 | 0), (0xFF12301B | 0), C.green)
    drawCenter(g, font, '등록하기', okB.x + okB.w / 2, okB.y + 5, C.greenHi, false)
    clicks.push({ x: okB.x, y: okB.y, w: okB.w, h: okB.h, action: 'reg_ok', modal: true })

    var cb = mg.cancel
    var okCb = blitTex(g, 'btnOff', cb.x, cb.y, cb.w, cb.h)
    if (!okCb) bevel(g, cb.x, cb.y, cb.w, cb.h, (0xFF241C2C | 0), (0xFF120E18 | 0), C.slotEdge)
    drawCenter(g, font, '취소', cb.x + cb.w / 2, cb.y + 5, C.txtDim, false)
    clicks.push({ x: cb.x, y: cb.y, w: cb.w, h: cb.h, action: 'reg_cancel', modal: true })
  }

  // ══════════════════════════════════════════════════════════════
  // 툴팁
  // ══════════════════════════════════════════════════════════════
  var TOOLTIP_Z = 400

  function itemTip(it) {
    var out = []
    out.push({ text: it.name, color: it.grade ? TA.gradeColor(it.grade) : C.cream })
    if (it.grade) out.push({ text: '등급 · ' + TA.gradeName(it.grade), color: TA.gradeColorHi(it.grade) })
    if (it.enh > 0) out.push({ text: '강화 +' + it.enh, color: C.goldHi })
    if (it.count > 1) out.push({ text: '수량 ' + it.count + '개', color: C.txtDim })
    return out
  }

  function listingTip(L, st) {
    var out = itemTip(L)
    out.push({ text: '현재가 ' + TA.fmtMoney(priceOf(L)) + '원', color: C.goldHi })
    out.push({ text: '남은 시간 ' + TA.fmtDuration(remainOf(st, L)), color: C.txtDim })
    return out
  }

  function mailTip(m) {
    if (m.kind === 'money') {
      return [{ text: TA.fmtMoney(m.count) + '원', color: C.goldHi }, { text: m.note, color: C.txtDim }]
    }
    var out = itemTip(m)
    out.push({ text: m.note, color: C.txtDim })
    return out
  }

  function drawTooltip(g, font, mx, my, sw, sh, lines) {
    if (!lines || lines.length === 0) return
    var maxW = 0
    var i
    for (i = 0; i < lines.length; i++) maxW = Math.max(maxW, strW(font, String(lines[i].text)))
    var boxW = maxW + 10
    var boxH = lines.length * 10 + 6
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
      fillRect(g, tx - 1, ty - 1, boxW + 2, boxH + 2, (0x70000000 | 0))
      vgrad(g, tx, ty, boxW, boxH, (0xFF1E1A2A | 0), (0xFF0C0912 | 0))
      box(g, tx, ty, boxW, boxH, C.goldLo)
      for (var j = 0; j < lines.length; j++) {
        drawStr(g, font, String(lines[j].text), tx + 5, ty + 4 + j * 10, (lines[j].color | 0), true)
      }
    } finally {
      if (pushed) { try { g.pose().popPose() } catch (eP) {} }
    }
  }

  // ══════════════════════════════════════════════════════════════
  // 패킷
  // ══════════════════════════════════════════════════════════════
  NetworkEvents.dataReceived(CH.AUCTION_STATE, event => safe('state', () => {
    var d = event.data
    var st = null
    if (activeAuction && mc.screen === activeAuction) {
      try { st = activeAuction.__auctionState } catch (e0) { st = null }
    }
    if (!st) {
      st = newState()
      st.openedAt = nowMs()
      var fresh = st
      applyState(fresh, d)
      openAuction(fresh)
      return
    }
    applyState(st, d)
  }))

  function applyState(st, d) {
    var prevMail = st.mail.length
    var prevMsg = st.msg
    st.meName = TA.unesc(String(d.getString('meName') || ''))
    st.isOp = Boolean(d.getBoolean('isOp'))
    st.balance = Math.floor(TA.numOf(d.getDouble('balance'), -1))
    st.listings = decodeList(String(d.getString('liveText') || ''))
    st.mine = decodeList(String(d.getString('mineText') || ''))
    st.mail = decodeMailList(String(d.getString('mailText') || ''))
    st.inv = decodeInv(String(d.getString('invText') || ''))
    var serverNow = Math.floor(TA.numOf(d.getDouble('now'), 0))
    if (serverNow > 0) {
      st.skew = serverNow - nowMs()
      st.timeAt = nowMs()
    }
    var msg = TA.unesc(String(d.getString('msg') || ''))
    if (msg) {
      st.msg = msg
      st.lastMsgAt = nowMs()
    } else if (st.msg && (nowMs() - st.lastMsgAt) > 3000) {
      st.msg = ''
    }
    // 수령함이 늘었으면 소리로 알린다
    if (st.mail.length > prevMail && prevMail > 0) playSfxSet('money')
    if (st.modal && st.modal.kind === 'register') {
      // 등록 중 가방이 바뀌었을 수 있으니 선택이 사라졌으면 해제
      var still = false
      for (var i = 0; i < st.inv.length; i++) if (st.inv[i].slot === st.modal.slot) still = true
      if (!still) st.modal.slot = -1
    }
  }

  NetworkEvents.dataReceived(CH.AUCTION_NEWS, event => safe('news', () => {
    var d = event.data
    var kind = String(d.getString('kind') || 'info')
    var text = TA.unesc(String(d.getString('text') || ''))
    if (kind === 'won' || kind === 'sold') playSfxSet('buy')
    else if (kind === 'outbid') playSfxSet('money')
    else if (kind === 'unsold') playSfxSet('fail')
    try { if (mc.player && Text && Text.of) mc.player.tell(Text.of('[경매] ' + text)) } catch (e) {}
    if (activeAuction && mc.screen === activeAuction) {
      var st = null
      try { st = activeAuction.__auctionState } catch (e2) { st = null }
      if (st) {
        st.msg = text
        st.lastMsgAt = nowMs()
      }
    }
  }))

  // 30초에 한 번 자동 새로고침 (남은 시간·입찰 현황)
  var refreshCounter = 0
  ClientEvents.tick(event => {
    refreshCounter++
    if (refreshCounter % 600 !== 0) return
    if (!activeAuction || mc.screen !== activeAuction) return
    try { if (mc.player) mc.player.sendData(CH.AUCTION_ACT, { act: 'refresh' }) } catch (e) {}
  })
})()
