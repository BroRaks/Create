// kubejs/client_scripts/Exchange_Client_v1.js
// ══════════════════════════════════════════════════════════════════════
//  📈 서버 거래소 — 화면 (클라이언트)
//
//  탭 3종  [판매 주문] [구매 주문] [내 주문]  + [우편함] [+ 주문 등록]
//    판매 주문 : 남이 올려 둔 물량을 개당 가격으로 원하는 수량만큼 산다
//    구매 주문 : 남이 사겠다고 올려 둔 주문에 내 가방의 동일 아이템을 판다
//    내 주문   : 내가 올린 주문 · [주문 취소]
//    등록      : 가방 아이템을 골라 판매/구매 토글 · 개당 가격 · 수량 지정
//                (판매는 아이템 예치, 구매는 총액 에스크로 예치 — 서버 처리)
//    수수료    : 판매자 부담 (상태 패킷 feePct, 기본 5%)
//
//  프로토콜 (서버 담당과 합의)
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
//        assets/kubejs/textures/gui/exchange_parchment/*.png
//        (상점과 통일한 밝은 양피지 전용 텍스처, 없으면 코드 그림 폴백)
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

  var McRL = null
  try { McRL = Java.loadClass('net.minecraft.resources.ResourceLocation') } catch (eRL) { McRL = null }

  // ══════════════════════════════════════════════════════════════
  // 텍스처
  // ══════════════════════════════════════════════════════════════
  var TEX_BASE = 'kubejs:textures/gui/exchange_parchment/'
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
    coin: TEX_BASE + 'coin.png'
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
    coin: [64, 64]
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
      console.error('[거래소] ' + label + ': ' + e)
      return undefined
    }
  }

  // ══════════════════════════════════════════════════════════════
  // 색 · 도구
  // ══════════════════════════════════════════════════════════════
  // 밝은 양피지(#F6E7C3~#F2EBDB) 위 잉크 글자 — 상점 양피지 팔레트와 통일.
  // goldHi 는 양피지/금 버튼 위에서 읽히는 진한 호박색, greenHi/redHi 는
  // 초록/빨강 버튼 위 크림 글자다. 양피지 위 글자는 그림자 없이 그린다.
  var C = {
    dim: (0x8C241708 | 0),
    txt: (0xFF453D33 | 0),
    txtDim: (0xFF5A5044 | 0),
    txtFaint: (0xFF7A6F5F | 0),
    gold: (0xFF794700 | 0),
    goldHi: (0xFF6B4200 | 0),
    goldLo: (0xFF795416 | 0),
    brass: (0xFF7C4D0A | 0),
    cream: (0xFFD8CDB8 | 0),
    ink: (0xFF453D33 | 0),
    red: (0xFF9E2B1E | 0),
    redHi: (0xFFBDA396 | 0),
    green: (0xFF4A6B3E | 0),
    greenHi: (0xFFD8CDB8 | 0),
    blue: (0xFF1F4C7A | 0),
    purple: (0xFF5E2E82 | 0),
    slotBg: (0xFFAC9158 | 0),
    slotEdge: (0xFF8A7F6C | 0),
    paper: (0xFF4A3618 | 0)
  }

  // 등급 색은 유지하되 밝은 양피지에서 읽히도록 진하게 바꾼다
  // (공유 파일의 등급 색은 어두운 배경 기준이라 그대로 쓰면 씻겨 보인다)
  var GRADE_INK = {
    normal: (0xFF5A6572 | 0), uncommon: (0xFF2E7D4F | 0),
    rare: (0xFF1F5FA8 | 0), epic: (0xFF7B2FBF | 0),
    unique: (0xFF825100 | 0), legendary: (0xFF903700 | 0),
    mythic: (0xFFC21847 | 0)
  }
  var GRADE_INK_HI = {
    normal: (0xFF6B7684 | 0), uncommon: (0xFF35915E | 0),
    rare: (0xFF2A6FB8 | 0), epic: (0xFF8A3FD1 | 0),
    unique: (0xFF8E5B00 | 0), legendary: (0xFF9B3E00 | 0),
    mythic: (0xFFD12A55 | 0)
  }
  function gradeCol(grade) {
    var c = GRADE_INK[String(grade || '')]
    if (c !== undefined) return c
    return mixColor(TA.gradeColor(grade), C.ink, 0.42)
  }
  function gradeColHi(grade) {
    var c = GRADE_INK_HI[String(grade || '')]
    if (c !== undefined) return c
    return mixColor(TA.gradeColorHi(grade), C.ink, 0.45)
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

  // 입력칸은 테두리를 끄고 양피지 홈(fillRect) 위에 잉크 글자로 그린다
  function styleBox(box) {
    if (!box) return box
    try { box.setBordered(false) } catch (eB) {}
    try { box.setTextColor(C.txt) } catch (eT) {}
    try { box.setTextColorUneditable(C.txtFaint) } catch (eU) {}
    // EditBox 기본 글자 그림자는 밝은 양피지 위에서 글자가 두 겹으로 보인다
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
      fillRect(g, x, y, w, 2, (0xFF000000 | 0))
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
      fillRect(g, x, y, w, 10, (0xC03A2A14 | 0))
      drawRight(g, font, txt, rightX - 2, y + 1, C.cream, false)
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
  // 레이아웃
  // ══════════════════════════════════════════════════════════════
  var CARD_H = 28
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
    var detailX = x + inner + leftW + gap
    var actBtnY = bodyY + bodyH - 22
    var qtyY = actBtnY - 18
    return {
      sw: sw, sh: sh,
      x: x, y: y, w: W, h: H, inner: inner,
      title: { x: x + Math.floor((W - 160) / 2), y: topY - 2, w: 160, h: 22 },
      close: { x: x + W - 27, y: topY, w: 17, h: 17 },
      tabY: tabY, tabH: tabH,
      tabX: x + inner, tabW: 62, tabGap: 3,
      mailBtn: { x: x + W - inner - 64 - 4 - 52, y: tabY, w: 52, h: tabH },
      regBtn: { x: x + W - inner - 64, y: tabY, w: 64, h: tabH },
      filterY: filterY, filterH: filterH,
      search: { x: x + inner, y: filterY, w: 96, h: filterH },
      catX: x + inner + 100, catY: filterY, catW: 34, catGap: 2, catH: filterH,
      sortBtn: { x: x + inner + availW - 64, y: filterY, w: 64, h: filterH },
      bodyY: bodyY, bodyH: bodyH,
      list: { x: x + inner, y: bodyY, w: leftW, h: bodyH },
      detail: { x: detailX, y: bodyY, w: rightW, h: bodyH },
      status: { x: x + inner, y: statusY, w: availW, h: statusH },
      modal: modalGeom(sw, sh),
      // 상세 안쪽 — 수량 입력줄과 체결/취소 단추는 아래에 고정
      qtyBox: { x: detailX + 40, y: qtyY, w: 52, h: 13 },
      qtyMinus: { x: detailX + 96, y: qtyY, w: 16, h: 13 },
      qtyPlus: { x: detailX + 114, y: qtyY, w: 16, h: 13 },
      qtyMax: { x: detailX + 132, y: qtyY, w: 34, h: 13 },
      actBtn: { x: detailX + 6, y: actBtnY, w: rightW - 12, h: 16 }
    }
  }

  function modalGeom(sw, sh) {
    var w = Math.min(448, Math.max(320, sw - 20))
    var h = Math.min(244, Math.max(200, sh - 20))
    var x = Math.floor((sw - w) / 2)
    var y = Math.floor((sh - h) / 2)
    var pad = 10
    var cell = 24
    var cols = 6
    var rows = 4
    var gridW = cols * cell + (cols - 1) * 2
    var gridH = rows * (cell + 2) - 2
    var rightX = x + pad + gridW + 16
    var gridY = y + 52
    return {
      x: x, y: y, w: w, h: h, rightX: rightX,
      gridX: x + pad, gridY: gridY, gridW: gridW, gridH: gridH,
      cell: cell, cols: cols, rows: rows,
      itemSearch: { x: x + pad, y: y + 32, w: gridW, h: 14 },
      sideY: gridY, sideW: 78, sideH: 18,
      priceBox: { x: rightX, y: gridY + 44, w: 104, h: 15 },
      qtyBox: { x: rightX + 112, y: gridY + 44, w: 54, h: 15 },
      infoY: gridY + 68,
      ok: { x: x + w - pad - 92, y: y + h - pad - 20, w: 92, h: 20 },
      cancel: { x: x + w - pad - 92 - 6 - 52, y: y + h - pad - 20, w: 52, h: 20 }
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

    function syncWidgets(st2, L, sel) {
      var vis = []
      function place(box, show, x, y) {
        if (!box) return
        try { box.setVisible(Boolean(show)) } catch (e1) { try { box.visible = Boolean(show) } catch (e1b) {} }
        try { box.setX(x) } catch (e2) {}
        try { box.setY(y) } catch (e3) {}
        if (show) vis.push(box)
      }
      place(st2.searchBox, !st2.modal, L.search.x + 4, L.search.y + 2)
      // 수량칸: 남의 주문을 골랐을 때만 (내 주문은 취소 단추만)
      place(st2.qtyBox, Boolean(!st2.modal && st2.tab !== 'logs' && sel && !sel.mine), L.qtyBox.x + 4, L.qtyBox.y + 2)
      var showReg = Boolean(st2.modal && st2.modal.kind === 'register')
      place(st2.priceBox, showReg, L.modal.priceBox.x + 4, L.modal.priceBox.y + 2)
      place(st2.regQtyBox, showReg, L.modal.qtyBox.x + 4, L.modal.qtyBox.y + 2)
      place(st2.itemSearchBox, Boolean(showReg && st2.modal.side === 'buy'),
        L.modal.itemSearch.x + 4, L.modal.itemSearch.y + 3)
      var focused = null
      try { focused = scr.getFocused() } catch (eF) { focused = null }
      if (focused && vis.indexOf(focused) < 0) {
        try { scr.setFocused(null) } catch (eF2) {}
      }
    }

    scr = new JavaAdapter(McScreen, {
      init() {
        this.super$init()
        var L = layoutOf(this.width, this.height)

        var sb = styleBox(new McEditBox(this.font, L.search.x + 4, L.search.y + 2, L.search.w - 8, L.search.h, Text.of('검색')))
        try { sb.setMaxLength(24) } catch (e1) {}
        try { sb.setValue(String(st.search || '')) } catch (e2) {}
        try { sb.setHint(Text.of('아이템·주문자 검색')) } catch (e3) {}
        // addRenderableWidget 금지: 직접 그리기와 겹쳐 글자가 두 겹이 된다 (포커스는 클릭에서 수동 지정)
        st.searchBox = sb

        var qb = styleBox(new McEditBox(this.font, L.qtyBox.x + 4, L.qtyBox.y + 2, L.qtyBox.w - 8, L.qtyBox.h, Text.of('수량')))
        try { qb.setMaxLength(9) } catch (e5) {}
        try { qb.setValue('1') } catch (e6) {}
        try { qb.setHint(Text.of('수량')) } catch (e7) {}
        // addRenderableWidget 금지: 직접 그리기와 겹쳐 글자가 두 겹이 된다 (포커스는 클릭에서 수동 지정)
        st.qtyBox = qb

        var pb = styleBox(new McEditBox(this.font, L.modal.priceBox.x + 4, L.modal.priceBox.y + 2, L.modal.priceBox.w - 8, L.modal.priceBox.h, Text.of('개당 가격')))
        try { pb.setMaxLength(12) } catch (e9) {}
        try { pb.setHint(Text.of('개당 가격')) } catch (e10) {}
        // addRenderableWidget 금지: 직접 그리기와 겹쳐 글자가 두 겹이 된다 (포커스는 클릭에서 수동 지정)
        st.priceBox = pb

        var rb = styleBox(new McEditBox(this.font, L.modal.qtyBox.x + 4, L.modal.qtyBox.y + 2, L.modal.qtyBox.w - 8, L.modal.qtyBox.h, Text.of('수량')))
        try { rb.setMaxLength(9) } catch (e12) {}
        try { rb.setHint(Text.of('수량')) } catch (e13) {}
        // addRenderableWidget 금지: 직접 그리기와 겹쳐 글자가 두 겹이 된다 (포커스는 클릭에서 수동 지정)
        st.regQtyBox = rb

        var ib = styleBox(new McEditBox(this.font, L.modal.itemSearch.x + 4, L.modal.itemSearch.y + 3, L.modal.itemSearch.w - 8, L.modal.itemSearch.h, Text.of('아이템 이름 검색')))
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
        var L = layoutOf(this.width, this.height)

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

        syncWidgets(st2, L, sel)

        // ── 창 ──
        fillRect(g, 0, 0, this.width, this.height, C.dim)
        blitTex(g, 'shadow', L.x - 5, L.y - 5, L.w + 10, L.h + 10)
        var okWin = blitNine(g, 'window', L.x, L.y, L.w, L.h, 96, 26)
        if (!okWin) {
          vgrad(g, L.x, L.y, L.w, L.h, (0xFFA88341 | 0), (0xFF956B23 | 0)) // 외곽은 오래된 양피지, 안쪽 패널만 밝게
          box(g, L.x, L.y, L.w, L.h, C.goldLo)
          box(g, L.x + 2, L.y + 2, L.w - 4, L.h - 4, (0x708A7F6C | 0))
          box(g, L.x + 3, L.y + 3, L.w - 6, L.h - 6, C.ink)
        }

        // 제목
        var tp = blitTex(g, 'title', L.title.x, L.title.y, L.title.w, L.title.h)
        if (!tp) bevel(g, L.title.x, L.title.y, L.title.w, L.title.h, (0xFFD8CDB8 | 0), (0xFFCFC2AA | 0), C.goldLo)
        var ci = blitTex(g, 'coin', L.title.x + 5, L.title.y + 3, 16, 16)
        if (!ci) {
          fillRect(g, L.title.x + 8, L.title.y + 6, 10, 10, (0xFFA87C1A | 0))
          box(g, L.title.x + 8, L.title.y + 6, 10, 10, C.goldLo)
        }
        drawCenter(g, font, '서 버  거 래 소', L.x + L.w / 2, L.title.y + 7, C.goldHi, false)

        // 닫기
        var closeHov = hit(mx, my, L.close.x, L.close.y, L.close.w, L.close.h)
        var closeOk = blitTex(g, 'close', L.close.x, L.close.y, L.close.w, L.close.h)
        if (!closeOk) {
          bevel(g, L.close.x, L.close.y, L.close.w, L.close.h, closeHov ? C.brass : (0xFFD8CDB8 | 0), (0xFFAC9158 | 0), C.goldLo)
          drawCenter(g, font, 'X', L.close.x + L.close.w / 2, L.close.y + 4, C.red, false)
        }
        clicks.push({ x: L.close.x, y: L.close.y, w: L.close.w, h: L.close.h, action: 'close' })

        // 잔액 — 닫기 단추 왼쪽
        drawMoneyChip(g, font, L.close.x - 6, L.close.y, st2)

        drawTabs(g, font, L, st2, mx, my, clicks)
        if (st2.tab === 'logs') {
          drawLogs(g, font, L, st2, mx, my, clicks)
        } else {
          drawFilters(g, font, L, st2, mx, my, clicks)
          drawCards(g, font, L, st2, list, rows, mx, my, clicks)
          drawDetail(g, font, L, st2, sel, mx, my, clicks)
        }
        drawStatus(g, font, L, st2, mx, my, clicks)

        if (st2.modal) drawRegisterModal(g, font, L, st2, mx, my, clicks)

        // 입력칸 — 등록 창 입력칸은 모달 위 레이어에 그린다
        drawWidgetAt(g, st2.searchBox, mx, my, partialTick, 0)
        drawWidgetAt(g, st2.qtyBox, mx, my, partialTick, 0)
        drawWidgetAt(g, st2.priceBox, mx, my, partialTick, 320)
        drawWidgetAt(g, st2.regQtyBox, mx, my, partialTick, 320)
        drawWidgetAt(g, st2.itemSearchBox, mx, my, partialTick, 320)

        if (st2.hoverTip) drawTooltip(g, font, mx, my, this.width, this.height, st2.hoverTip)
       } catch (eRender) {
        try { console.error('[거래소] 그리기 오류: ' + eRender) } catch (eLog) {}
       }
        this.__clicks = clicks
      },

      mouseClicked(mx, my, button) {
       try {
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
                try { focusBox.mouseClicked(mx, my, button) } catch (eClk) {}
              }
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
        var L = layoutOf(this.width, this.height)
        if (st2.modal && st2.modal.kind === 'register') {
          var mg = L.modal
          if (hit(mx, my, mg.gridX, mg.gridY, mg.gridW, mg.gridH)) {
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
        if (hit(mx, my, L.list.x, L.list.y, L.list.w, L.list.h)) {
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
  // 그리기 — 머리 · 탭 · 필터
  // ══════════════════════════════════════════════════════════════
  function drawMoneyChip(g, font, right, y, st) {
    var txt = (st.balance < 0) ? '잔액 ?' : TA.fmtMoneyShort(st.balance)
    var w = Math.max(52, strW(font, txt) + 20)
    var x = Math.round(right - w)
    var h = 14
    var drawn = blitTex(g, 'chip', x, y, w, h)
    if (!drawn) bevel(g, x, y, w, h, (0xFFB8A87A | 0), (0xFFB19B66 | 0), C.goldLo)
    var ci = blitTex(g, 'coin', x + 2, y + 2, 11, 11)
    if (!ci) {
      fillRect(g, x + 4, y + 4, 7, 7, (0xFFA87C1A | 0))
      box(g, x + 4, y + 4, 7, 7, C.goldLo)
    }
    drawRight(g, font, txt, x + w - 4, y + 4, st.balance < 0 ? C.red : C.goldHi, false)
  }

  function drawChipBtn(g, font, r, label, on, hov, col) {
    var drawn = blitTex(g, on ? 'chipOn' : 'chip', r.x, r.y, r.w, r.h)
    if (!drawn) {
      bevel(g, r.x, r.y, r.w, r.h,
        on ? (0xFFB89F5A | 0) : (hov ? (0xFFB6A06A | 0) : (0xFFB8A87A | 0)),
        on ? (0xFFAE8C39 | 0) : (0xFFB19B66 | 0),
        on ? C.gold : C.slotEdge)
    }
    drawCenter(g, font, fitText(font, label, r.w - 4), r.x + r.w / 2, r.y + 3,
      col || (on ? C.goldHi : C.txtDim), false)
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
    if (a === '구매') return (0xFF955300 | 0)
    if (a === '판매') return C.green
    if (a === '만료') return C.red
    return C.txtDim
  }
  function drawLogs(g, font, L, st, mx, my, clicks) {
    var x = L.list.x, y = L.filterY, w = L.detail.x + L.detail.w - x
    var h = L.status.y - 3 - y
    var ok = blitNine(g, 'panel', x, y, w, h, 64, 5)
    if (!ok) { vgrad(g, x, y, w, h, (0xFFB8A579 | 0), (0xFFB29B66 | 0)); box(g, x, y, w, h, C.goldLo) }
    var cx = x + 8, cw = w - 16, cy = y + 6
    drawStr(g, font, '내 기록 ' + st.logs.length + '건', cx, cy, C.txtDim, false)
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
    var hdrY = cy + 14
    var colPlayer = cx + 62, colAction = colPlayer + 64, colItem = colAction + 34
    drawStr(g, font, '시각', cx, hdrY, C.txtFaint, false)
    drawStr(g, font, '상대', colPlayer, hdrY, C.txtFaint, false)
    drawStr(g, font, '구분', colAction, hdrY, C.txtFaint, false)
    drawStr(g, font, '아이템', colItem, hdrY, C.txtFaint, false)
    drawRight(g, font, '금액', cx + cw, hdrY, C.txtFaint, false)
    fillRect(g, cx, hdrY + 9, cw, 1, (0x558A7F6C | 0))
    var per = Math.max(5, Math.floor((h - 58) / 16))
    var pages = Math.max(1, Math.ceil(rows.length / per))
    st.logPage = clampInt(st.logPage, 0, pages - 1)
    if (rows.length === 0) drawCenter(g, font, '거래 기록이 없습니다.', x + w / 2, y + h / 2 - 4, C.txtFaint, false)
    for (var li = 0; li < per; li++) {
      var idx = st.logPage * per + li
      if (idx >= rows.length) break
      var r = rows[idx]
      var ry = hdrY + 13 + li * 16
      if (li % 2 === 1) fillRect(g, cx, ry - 2, cw, 15, (0x108A7F6C | 0))
      drawStr(g, font, fitText(font, r.time, 58), cx, ry, C.txtFaint, false)
      drawStr(g, font, fitText(font, r.player || '-', 60), colPlayer, ry, C.txt, false)
      var aCol = logActionColor(r.action)
      drawStr(g, font, r.action, colAction, ry, aCol, false)
      var amt = r.amount === 0 ? '-' : ((r.amount > 0 ? '+' : '-') + TA.fmtMoney(Math.abs(r.amount)) + '원')
      var amtW = strW(font, amt)
      var name = displayName({ itemId: r.itemId, name: r.label }) + ' x' + r.count
      drawStr(g, font, fitText(font, name, cw - (colItem - cx) - amtW - 12), colItem, ry, C.txtDim, false)
      drawRight(g, font, amt, cx + cw, ry, aCol, false)
    }
    var by = y + h - 18
    var pgLabel = (st.logPage + 1) + ' / ' + pages
    var pgW = strW(font, pgLabel) + 34
    var pgX = x + Math.floor((w - pgW) / 2)
    var prev = { x: pgX, y: by, w: 14, h: 13 }, next = { x: pgX + pgW - 14, y: by, w: 14, h: 13 }
    drawChipBtn(g, font, prev, '◀', false, hit(mx, my, prev.x, prev.y, 14, 13))
    drawChipBtn(g, font, next, '▶', false, hit(mx, my, next.x, next.y, 14, 13))
    drawCenter(g, font, pgLabel, pgX + pgW / 2, by + 3, C.txt, false)
    clicks.push({ x: prev.x, y: by, w: 14, h: 13, action: 'log_prev' })
    clicks.push({ x: next.x, y: by, w: 14, h: 13, action: 'log_next' })
    drawRight(g, font, '총 ' + rows.length + '건 표시 중', cx + cw, by + 3, C.txtFaint, false)
  }

  function drawTabs(g, font, L, st, mx, my, clicks) {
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
      var w = L.tabW
      var drawn = blitTex(g, on ? 'tabOn' : 'tabOff', x, L.tabY, w, L.tabH)
      if (!drawn) {
        bevel(g, x, L.tabY, w, L.tabH,
          on ? (0xFFB89F5A | 0) : (0xFFAE9865 | 0), on ? (0xFFB69B55 | 0) : (0xFFA3864A | 0),
          on ? C.gold : C.goldLo)
      }
      drawCenter(g, font, fitText(font, t.label, w - 6), x + w / 2, L.tabY + 3, on ? C.goldHi : C.txtDim, false)
      clicks.push({ x: x, y: L.tabY, w: w, h: L.tabH, action: 'tab:' + t.id })
      x = x + w + L.tabGap
    }
    // 우편함 — 체결/반환은 우편으로 온다
    var mb = L.mailBtn
    drawChipBtn(g, font, mb, '우편함' + (st.pendingCount > 0 ? ' ' + st.pendingCount : ''),
      false, hit(mx, my, mb.x, mb.y, mb.w, mb.h), st.pendingCount > 0 ? C.goldHi : C.txtDim)
    clicks.push({ x: mb.x, y: mb.y, w: mb.w, h: mb.h, action: 'mailbox' })
    // 주문 등록
    var rb = L.regBtn
    var hov = hit(mx, my, rb.x, rb.y, rb.w, rb.h)
    var okR = blitTex(g, 'btnGold', rb.x, rb.y, rb.w, rb.h)
    if (!okR) bevel(g, rb.x, rb.y, rb.w, rb.h, hov ? (0xFFB38D33 | 0) : (0xFFB18928 | 0), (0xFF8E5700 | 0), C.gold)
    drawCenter(g, font, '+ 주문 등록', rb.x + rb.w / 2, rb.y + 3, C.ink, false)
    clicks.push({ x: rb.x, y: rb.y, w: rb.w, h: rb.h, action: 'register' })
  }

  function drawFilters(g, font, L, st, mx, my, clicks) {
    // 검색칸 자리(빈 홈) — EditBox 가 위에 그려진다
    fillRect(g, L.search.x, L.search.y, L.search.w, L.search.h, (0xFFBDB396 | 0))
    box(g, L.search.x, L.search.y, L.search.w, L.search.h, C.slotEdge)
    clicks.push({ x: L.search.x, y: L.search.y, w: L.search.w, h: L.search.h, action: 'modal_focus', which: 'search' })

    var x = L.catX
    for (var i = 0; i < CATEGORIES.length; i++) {
      var cat = CATEGORIES[i]
      var r = { x: x, y: L.catY, w: L.catW, h: L.catH }
      drawChipBtn(g, font, r, String(cat.label), st.cat === cat.id, hit(mx, my, r.x, r.y, r.w, r.h))
      clicks.push({ x: r.x, y: r.y, w: r.w, h: r.h, action: 'cat:' + cat.id })
      x = x + L.catW + L.catGap
    }
    // 정렬 — 누를 때마다 가격 낮은순 → 높은순 → 최신순
    var sb = L.sortBtn
    drawChipBtn(g, font, sb, sortLabelOf(st.sort), false, hit(mx, my, sb.x, sb.y, sb.w, sb.h))
    clicks.push({ x: sb.x, y: sb.y, w: sb.w, h: sb.h, action: 'sort' })
  }

  // ══════════════════════════════════════════════════════════════
  // 그리기 — 카드 목록
  // ══════════════════════════════════════════════════════════════
  function sideLabel(o) { return o.side === 'buy' ? '구매' : '판매' }
  function sideColor(o) { return o.side === 'buy' ? C.blue : C.green }

  function drawCards(g, font, L, st, list, rows, mx, my, clicks) {
    var r = L.list
    var ok = blitNine(g, 'panel', r.x, r.y, r.w, r.h, 64, 5)
    if (!ok) {
      vgrad(g, r.x, r.y, r.w, r.h, (0xFFB8A579 | 0), (0xFFB29B66 | 0))
      box(g, r.x, r.y, r.w, r.h, C.goldLo)
    }
    var pages = Math.max(1, Math.ceil(list.length / rows))
    var page = clampInt(st.page, 0, pages - 1)
    var start = page * rows
    if (list.length === 0) {
      var empty1 = st.tab === 'mine' ? '올린 주문이 없습니다.'
        : (st.tab === 'buy' ? '조건에 맞는 구매 주문이 없습니다.' : '조건에 맞는 판매 주문이 없습니다.')
      drawCenter(g, font, empty1, r.x + r.w / 2, r.y + r.h / 2 - 8, C.txtFaint, false)
      drawCenter(g, font, st.tab === 'mine' ? '[+ 주문 등록] 으로 첫 주문을 올려 보세요' : '검색어·분류를 바꿔 보세요',
        r.x + r.w / 2, r.y + r.h / 2 + 4, C.txtFaint, false)
      return
    }
    for (var i = 0; i < rows; i++) {
      var idx = start + i
      if (idx >= list.length) break
      var o = list[idx]
      var ry = r.y + 4 + i * (CARD_H + 1)
      var on = (String(st.selId) === String(o.id))
      var hov = hit(mx, my, r.x + 3, ry, r.w - 6, CARD_H)
      if (on) {
        var rs = blitTex(g, 'rowSel', r.x + 3, ry, r.w - 6, CARD_H)
        if (!rs) fillRect(g, r.x + 3, ry, r.w - 6, CARD_H, (0x59AE8C39 | 0))
      } else if (hov) {
        fillRect(g, r.x + 3, ry, r.w - 6, CARD_H, (0x33A8842C | 0))
      }
      // 아이콘 + 잔량
      drawItemAt(g, o, r.x + 15, ry + 14, 1)
      if (o.count > 1) drawCountBadge(g, font, o.count, r.x + 24, ry + 17)
      // 이름 (+ 내 주문 탭에서는 판매/구매 구분, 그 외 탭에서는 내 주문 표시)
      var nameCol = o.grade ? gradeCol(o.grade) : C.txt
      var badge = ''
      var badgeCol = C.gold
      if (st.tab === 'mine') { badge = sideLabel(o); badgeCol = sideColor(o) }
      else if (o.mine) { badge = '내 주문'; badgeCol = C.gold }
      var badgeW = badge ? strW(font, badge) + 5 : 0
      var nm = fitText(font, displayName(o), r.w - 104 - badgeW)
      drawStr(g, font, nm, r.x + 27, ry + 3, nameCol, false)
      if (badge) drawStr(g, font, badge, r.x + 27 + strW(font, nm) + 4, ry + 3, badgeCol, false)
      // 아랫줄: 잔량/원래수량 · 총액
      var sub = '잔량 ' + o.count + '/' + o.origCount + ' · 총 ' + TA.fmtMoneyShort(o.price * o.count) + '원'
      if (o.enh > 0) sub = '+' + o.enh + ' · ' + sub
      drawStr(g, font, fitText(font, sub, r.w - 108), r.x + 27, ry + 15, C.txtFaint, false)
      // 오른쪽: 개당 가격 · 주문자/남은 시간
      var px = r.x + r.w - 6
      drawRight(g, font, '개당 ' + TA.fmtMoneyShort(o.price) + '원', px, ry + 3, C.goldHi, false)
      var remain = remainOf(st, o)
      var remTxt = remain < 0 ? '' : (remain <= 0 ? '만료' : TA.fmtClock(remain))
      var remCol = remain >= 0 && remain < 3600000 ? C.red : (remain < 6 * 3600000 ? C.gold : C.txtDim)
      var ownerTxt = o.mine ? '나' : o.owner
      var rightSub = remTxt ? (ownerTxt + ' · ' + remTxt) : ownerTxt
      drawRight(g, font, fitText(font, rightSub, 96), px, ry + 15, remCol, false)
      clicks.push({ x: r.x + 3, y: ry, w: r.w - 6, h: CARD_H, action: 'sel:' + o.id })
      if (hov) st.hoverTip = orderTip(o, st)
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
  function infoRow(g, font, r, y, label, value, col) {
    drawStr(g, font, label, r.x + 6, y, C.txtFaint, false)
    drawRight(g, font, fitText(font, value, r.w - 62), r.x + r.w - 6, y, col, false)
  }

  function drawDetail(g, font, L, st, o, mx, my, clicks) {
    var r = L.detail
    var ok = blitNine(g, 'inset', r.x, r.y, r.w, r.h, 48, 5)
    if (!ok) {
      vgrad(g, r.x, r.y, r.w, r.h, (0xFFBAAC85 | 0), (0xFFB6A06A | 0))
      box(g, r.x, r.y, r.w, r.h, C.goldLo)
    }
    if (!o) {
      drawCenter(g, font, '왼쪽에서 주문을 고르세요', r.x + r.w / 2, r.y + r.h / 2 - 4, C.txtFaint, false)
      return
    }
    var compact = r.h < 160
    var slotSize = compact ? 24 : 28
    var sx = r.x + Math.floor((r.w - slotSize) / 2)
    var sy = r.y + 4
    var drawn = blitTex(g, 'slot', sx, sy, slotSize, slotSize)
    if (!drawn) {
      fillRect(g, sx, sy, slotSize, slotSize, C.slotBg)
      box(g, sx, sy, slotSize, slotSize, C.slotEdge)
    }
    drawItemAt(g, o, sx + slotSize / 2, sy + slotSize / 2, compact ? 1.1 : 1.35)
    if (o.count > 1) drawCountBadge(g, font, o.count, sx + slotSize - 1, sy + slotSize - 10)
    if (hit(mx, my, sx, sy, slotSize, slotSize)) st.hoverTip = orderTip(o, st)

    // 이름 · 등급 · 주문자
    var nameCol = o.grade ? gradeCol(o.grade) : C.txt
    drawCenter(g, font, fitText(font, displayName(o), r.w - 12), r.x + r.w / 2, sy + slotSize + 1, nameCol, false)
    var sub = [sideLabel(o) + ' 주문']
    if (o.grade) sub.push(TA.gradeName(o.grade))
    if (o.enh > 0) sub.push('+' + o.enh)
    sub.push(TA.categoryLabel(o.category))
    var ownerLabel = (o.side === 'buy' ? '구매자 ' : '판매자 ') + (o.mine ? '나' : o.owner)
    if (compact) sub.push(ownerLabel)
    drawCenter(g, font, fitText(font, sub.join(' · '), r.w - 12), r.x + r.w / 2, sy + slotSize + 9, sideColor(o), false)
    var infoTop = sy + slotSize + (compact ? 19 : 27)
    if (!compact) {
      drawCenter(g, font, fitText(font, ownerLabel, r.w - 12), r.x + r.w / 2, sy + slotSize + 17,
        o.mine ? C.gold : C.txtDim, false)
    }

    // 아래 고정 영역의 맨 위 (정보 줄이 여기까지만 그려진다)
    var actY = L.actBtn.y
    var qtyY = L.qtyBox.y
    var hintY = qtyY - 10
    var stackTop = o.mine ? (actY - 12) : hintY
    var fillRec = null
    if (!o.mine && o.side === 'buy') {
      // 동일 아이템 슬롯 고르기 줄까지 자리를 잡는다
      stackTop = hintY - 38
      fillRec = effectiveFillRec(st, o)
    }

    var remain = remainOf(st, o)
    var remCol = remain >= 0 && remain < 3600000 ? C.red : C.paper
    var rows = []
    rows.push(['개당 가격', TA.fmtMoney(o.price) + '원', C.goldHi])
    rows.push(['잔량', o.count + ' / ' + o.origCount + '개', C.paper])
    rows.push(['잔량 총액', TA.fmtMoney(o.price * o.count) + '원', C.paper])
    rows.push(['만료까지', remain < 0 ? '-' : (remain <= 0 ? '만료' : TA.fmtDuration(remain)), remCol])
    rows.push(['수수료', '판매자 ' + st.feePct + '%', C.txtFaint])
    var lineH = 9
    var fit = Math.floor((stackTop - 2 - infoTop) / lineH)
    for (var ri = 0; ri < rows.length && ri < fit; ri++) {
      infoRow(g, font, r, infoTop + ri * lineH, rows[ri][0], rows[ri][1], rows[ri][2])
    }

    // 내 주문 — 취소만
    if (o.mine) {
      drawStr(g, font, fitText(font, '취소하면 남은 물량/예치금이 반환됩니다', r.w - 12),
        r.x + 6, actY - 10, C.txtFaint, false)
      var cb = L.actBtn
      var hovC = hit(mx, my, cb.x, cb.y, cb.w, cb.h)
      var okC = blitTex(g, 'btnDanger', cb.x, cb.y, cb.w, cb.h)
      if (!okC) bevel(g, cb.x, cb.y, cb.w, cb.h, hovC ? (0xFFC4634F | 0) : (0xFFB0503C | 0), (0xFF96402F | 0), C.red)
      drawCenter(g, font, '주문 취소', cb.x + cb.w / 2, cb.y + 4, C.redHi, false)
      clicks.push({ x: cb.x, y: cb.y, w: cb.w, h: cb.h, action: 'cancel_order' })
      return
    }

    // 구매 주문 — 내 가방에서 동일 아이템 슬롯 고르기
    if (o.side === 'buy') {
      var matches = matchingInv(st, o)
      var labelY = hintY - 38
      var cellY = hintY - 28
      if (matches.length === 0) {
        drawStr(g, font, fitText(font, '가방에 동일 아이템이 없습니다', r.w - 12), r.x + 6, labelY, C.red, false)
      } else {
        drawStr(g, font, '팔 아이템 고르기 (동일 아이템)', r.x + 6, labelY, C.txtDim, false)
        var cell = 16
        var maxCells = Math.max(1, Math.floor((r.w - 12) / (cell + 1)))
        var shown = Math.min(matches.length, maxCells)
        for (var mi = 0; mi < shown; mi++) {
          var rec = matches[mi]
          var cx = r.x + 6 + mi * (cell + 1)
          var isSel = fillRec && rec.slot === fillRec.slot
          var dCell = blitTex(g, isSel ? 'slotSel' : 'slot', cx, cellY, cell, cell)
          if (!dCell) {
            fillRect(g, cx, cellY, cell, cell, C.slotBg)
            box(g, cx, cellY, cell, cell, isSel ? C.gold : C.slotEdge)
          }
          drawItemAt(g, rec, cx + cell / 2, cellY + cell / 2, 0.8)
          if (rec.count > 1) drawCountBadge(g, font, rec.count, cx + cell - 1, cellY + cell - 10)
          clicks.push({ x: cx, y: cellY, w: cell, h: cell, action: 'fillslot:' + rec.slot })
          if (hit(mx, my, cx, cellY, cell, cell)) st.hoverTip = itemTip(rec)
        }
        if (matches.length > shown) {
          drawStr(g, font, '+' + (matches.length - shown), r.x + 6 + shown * (cell + 1) + 2, cellY + 4, C.txtFaint, false)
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
    drawStr(g, font, fitText(font, hint, r.w - 12), r.x + 6, hintY, C.txtFaint, false)

    // 수량 입력줄 — EditBox 가 위에 그려진다
    drawStr(g, font, '수량', r.x + 6, qtyY + 3, C.txtDim, false)
    fillRect(g, L.qtyBox.x, L.qtyBox.y, L.qtyBox.w, L.qtyBox.h, (0xFFBDB396 | 0))
    box(g, L.qtyBox.x, L.qtyBox.y, L.qtyBox.w, L.qtyBox.h, C.slotEdge)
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
    var okA = blitTex(g, canFill ? 'btnOk' : 'btnOff', ab.x, ab.y, ab.w, ab.h)
    if (!okA) {
      bevel(g, ab.x, ab.y, ab.w, ab.h,
        canFill ? (hovA ? (0xFF6FA877 | 0) : (0xFF4E8A5E | 0)) : (0xFFAC9A6B | 0),
        (0xFF3E7A4E | 0), canFill ? C.green : C.slotEdge)
    }
    var actLabel = o.side === 'sell' ? '구매하기' : (canFill ? '판매하기' : '팔 아이템 없음')
    drawCenter(g, font, actLabel, ab.x + ab.w / 2, ab.y + 4, canFill ? C.greenHi : C.txtFaint, false)
    clicks.push({ x: ab.x, y: ab.y, w: ab.w, h: ab.h, action: 'fill' })
  }

  // ══════════════════════════════════════════════════════════════
  // 그리기 — 상태줄
  // ══════════════════════════════════════════════════════════════
  function drawStatus(g, font, L, st, mx, my, clicks) {
    var r = L.status
    var msg = String(st.msg || '')
    if (msg && (nowMs() - Number(st.lastMsgAt || 0)) > 4500) msg = ''
    if (msg) {
      drawStr(g, font, fitText(font, msg, r.w - 44), r.x, r.y + 2, C.gold, false)
    } else if (st.tab === 'sell') {
      drawStr(g, font, fitText(font, '판매 주문에서 원하는 수량만 골라 삽니다 · 수수료는 판매자 ' + st.feePct + '% · 휠로 페이지 · R 새로고침', r.w - 44),
        r.x, r.y + 2, C.txtFaint, false)
    } else if (st.tab === 'buy') {
      drawStr(g, font, fitText(font, '구매 주문에 내 가방의 동일 아이템을 팝니다 · 수수료는 판매자(나) ' + st.feePct + '% · 휠로 페이지 · R 새로고침', r.w - 44),
        r.x, r.y + 2, C.txtFaint, false)
    } else if (st.tab === 'logs') {
      drawStr(g, font, fitText(font, '내 거래 기록 · 구매/판매/취소/만료 · 검색으로 찾기 · R 새로고침', r.w - 44),
        r.x, r.y + 2, C.txtFaint, false)
    } else {
      var limit = st.maxOrders > 0 ? (' / ' + st.maxOrders) : ''
      drawStr(g, font, fitText(font, '내 주문 ' + myOrderCount(st) + limit + '개 · 취소하면 남은 물량/예치금이 반환됩니다', r.w - 44),
        r.x, r.y + 2, C.txtFaint, false)
    }
    // 새로고침
    var rb = { x: r.x + r.w - 38, y: r.y, w: 38, h: 13 }
    drawChipBtn(g, font, rb, '새로고침', false, hit(mx, my, rb.x, rb.y, rb.w, rb.h))
    clicks.push({ x: rb.x, y: rb.y, w: rb.w, h: rb.h, action: 'refresh' })
  }

  // ══════════════════════════════════════════════════════════════
  // 그리기 — 주문 등록 창
  // ══════════════════════════════════════════════════════════════
  function drawRegisterModal(g, font, L, st, mx, my, clicks) {
    var mg = L.modal
    var modal = st.modal
    fillRect(g, L.x, L.y, L.w, L.h, (0x7A3A2A14 | 0))
    clicks.push({ x: L.x, y: L.y, w: L.w, h: L.h, action: 'modal_bg', modal: true })
    // 모달 안쪽은 닫지 않는다 (뒤에 깔린 modal_bg 보다 나중에 쌓여 먼저 맞는다)
    clicks.push({ x: mg.x, y: mg.y, w: mg.w, h: mg.h, action: 'modal_panel', modal: true })

    var ok = blitNine(g, 'window', mg.x, mg.y, mg.w, mg.h, 96, 18)
    if (!ok) {
      vgrad(g, mg.x, mg.y, mg.w, mg.h, (0xFFA88341 | 0), (0xFF956B23 | 0))
      box(g, mg.x, mg.y, mg.w, mg.h, C.gold)
    }
    drawCenter(g, font, '주문 등록', mg.x + mg.w / 2, mg.y + 7, C.goldHi, false)
    var cl = { x: mg.x + mg.w - 20, y: mg.y + 5, w: 14, h: 14 }
    var okC = blitTex(g, 'close', cl.x, cl.y, cl.w, cl.h)
    if (!okC) {
      bevel(g, cl.x, cl.y, cl.w, cl.h, (0xFFD8CDB8 | 0), (0xFFAC9158 | 0), C.goldLo)
      drawCenter(g, font, 'X', cl.x + cl.w / 2, cl.y + 3, C.red, false)
    }
    clicks.push({ x: cl.x, y: cl.y, w: cl.w, h: cl.h, action: 'reg_cancel', modal: true })

    // 가방 격자 — 판매는 팔 아이템, 구매는 사고 싶은 아이템(템플릿)
    drawStr(g, font, modal.side === 'buy' ? '구매할 아이템 (가방에서 고르거나 이름 검색)' : '팔 아이템', mg.gridX, mg.itemSearch.y - 10, C.txtDim, false)
    if (modal.side === 'buy') {
      fillRect(g, mg.itemSearch.x, mg.itemSearch.y, mg.itemSearch.w, mg.itemSearch.h, (0xFFBDB396 | 0))
      box(g, mg.itemSearch.x, mg.itemSearch.y, mg.itemSearch.w, mg.itemSearch.h, C.slotEdge)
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
      var drawn = blitTex(g, isSel ? 'slotSel' : 'slot', cx, cy, mg.cell, mg.cell)
      if (!drawn) {
        fillRect(g, cx, cy, mg.cell, mg.cell, C.slotBg)
        box(g, cx, cy, mg.cell, mg.cell, isSel ? C.gold : C.slotEdge)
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
      fillRect(g, mg.gridX, mg.gridY, mg.gridW, mg.gridH, (0xFFBDB396 | 0))
      box(g, mg.gridX, mg.gridY, mg.gridW, mg.gridH, C.slotEdge)
      var sStart = clampInt(modal.searchScroll, 0, Math.max(0, searchResults.length - 8))
      var rowH = Math.floor(mg.gridH / 8)
      for (var ri = 0; ri < 8 && sStart + ri < searchResults.length; ri++) {
        var rit = searchResults[sStart + ri]
        var ry2 = mg.gridY + ri * rowH
        var rSel = Boolean(modal.pickedItem && modal.pickedItem.id === rit.id)
        if (rSel) fillRect(g, mg.gridX + 1, ry2 + 1, mg.gridW - 2, rowH - 1, (0xFFCFC2AA | 0))
        drawItemAt(g, rit, mg.gridX + 9, ry2 + rowH / 2, 0.75)
        drawStr(g, font, fitText(font, rit.name, mg.gridW - 22), mg.gridX + 19, ry2 + 2, rSel ? C.goldHi : C.txt, false)
        clicks.push({ x: mg.gridX, y: ry2, w: mg.gridW, h: rowH, action: 'pick_item:' + rit.id, modal: true })
        if (hit(mx, my, mg.gridX, ry2, mg.gridW, rowH)) st.hoverTip = itemTip(rit)
      }
      if (searchResults.length === 0) {
        drawCenter(g, font, '검색 결과 없음', mg.gridX + mg.gridW / 2, mg.gridY + mg.gridH / 2, C.txtFaint, false)
      } else if (searchResults.length > 8) {
        drawRight(g, font, (sStart + 1) + '-' + Math.min(searchResults.length, sStart + 8) + '/' + searchResults.length,
          mg.gridX + mg.gridW - 2, mg.gridY + mg.gridH - 9, C.txtFaint, false)
      }
    }
    if (st.inv.length === 0 && !searchResults) {
      drawCenter(g, font, '가방이 비어 있습니다', mg.gridX + mg.gridW / 2, mg.gridY + mg.gridH / 2, C.txtFaint, false)
    }
    var picked = invRecOf(st, modal.slot)
    if (!picked && modal.side === 'buy' && modal.pickedItem) picked = modal.pickedItem
    var pickY = mg.gridY + mg.gridH + 6
    if (picked) {
      drawStr(g, font, fitText(font, '선택 · ' + displayName(picked), mg.gridW), mg.gridX, pickY,
        picked.grade ? gradeCol(picked.grade) : C.goldHi, false)
      drawStr(g, font, (modal.pickedItem && picked === modal.pickedItem ? '이름 검색으로 선택 · 차감 없음' : '보유 ' + picked.count + '개' + (modal.side === 'buy' ? ' · 차감 없음' : '')),
        mg.gridX, pickY + 10, C.txtFaint, false)
    } else {
      drawStr(g, font, fitText(font, modal.side === 'buy' ? '사고 싶은 아이템을 고르세요' : '팔 아이템을 고르세요', mg.gridW),
        mg.gridX, pickY, C.txtFaint, false)
    }

    // 오른쪽 — 판매/구매 토글 · 개당 가격 · 수량
    var px = mg.rightX
    var rightW = mg.x + mg.w - 8 - px
    drawStr(g, font, '주문 종류', px, mg.sideY - 9, C.txtDim, false)
    var sides = [
      { id: 'sell', label: '판매 주문', col: C.green },
      { id: 'buy', label: '구매 주문', col: C.blue }
    ]
    for (var si = 0; si < sides.length; si++) {
      var sr = { x: px + si * (mg.sideW + 4), y: mg.sideY, w: mg.sideW, h: mg.sideH }
      var sOn = modal.side === sides[si].id
      drawChipBtn(g, font, sr, sides[si].label, sOn,
        hit(mx, my, sr.x, sr.y, sr.w, sr.h), sOn ? sides[si].col : C.txtDim)
      clicks.push({ x: sr.x, y: sr.y, w: sr.w, h: sr.h, action: 'side:' + sides[si].id, modal: true })
    }

    drawStr(g, font, '개당 가격', mg.priceBox.x, mg.priceBox.y - 9, C.txtDim, false)
    fillRect(g, mg.priceBox.x, mg.priceBox.y, mg.priceBox.w, mg.priceBox.h, (0xFFBDB396 | 0))
    box(g, mg.priceBox.x, mg.priceBox.y, mg.priceBox.w, mg.priceBox.h, C.slotEdge)
    // 입력칸 클릭은 포커스만 — 모달이 닫히지 않는다
    clicks.push({ x: mg.priceBox.x - 1, y: mg.priceBox.y - 1, w: mg.priceBox.w + 2, h: mg.priceBox.h + 2, action: 'modal_focus', which: 'price', modal: true })

    drawStr(g, font, '수량', mg.qtyBox.x, mg.qtyBox.y - 9, C.txtDim, false)
    fillRect(g, mg.qtyBox.x, mg.qtyBox.y, mg.qtyBox.w, mg.qtyBox.h, (0xFFBDB396 | 0))
    box(g, mg.qtyBox.x, mg.qtyBox.y, mg.qtyBox.w, mg.qtyBox.h, C.slotEdge)
    clicks.push({ x: mg.qtyBox.x - 1, y: mg.qtyBox.y - 1, w: mg.qtyBox.w + 2, h: mg.qtyBox.h + 2, action: 'modal_focus', which: 'regqty', modal: true })

    // 총액 · 에스크로/수수료 안내
    var price = TA.parseMoney(modal.price)
    var qty = TA.parseMoney(modal.qty)
    var lines = []
    if (price >= 1 && qty >= 1) {
      var total = price * qty
      lines.push(['총액 ' + TA.fmtMoney(total) + '원 (개당 ' + TA.fmtMoney(price) + '원 × ' + qty + '개)', C.goldHi])
      if (modal.side === 'sell') {
        lines.push(['등록하면 아이템 ' + qty + '개가 예치됩니다', C.txtDim])
        lines.push(['전량 판매 시 수수료 ' + st.feePct + '%를 뺀 ' + TA.fmtMoney(total - feeOfTotal(st, total)) + '원 수령', C.txtFaint])
      } else {
        lines.push(['등록하면 총액 ' + TA.fmtMoney(total) + '원이 예치됩니다', C.txtDim])
        lines.push(['취소·만료 시 남은 예치금이 반환됩니다 · 수수료는 판매자 부담', C.txtFaint])
        if (st.balance >= 0) {
          lines.push(['잔액 ' + TA.fmtMoney(st.balance) + '원' + (st.balance < total ? ' (부족)' : ''),
            st.balance < total ? C.red : C.txtFaint])
        }
      }
    } else {
      lines.push([modal.side === 'sell'
        ? '수량은 고른 슬롯 수량 이하로 입력하세요'
        : '아이템은 템플릿으로만 쓰이고 차감되지 않습니다', C.txtFaint])
      lines.push(['수수료는 판매자 ' + st.feePct + '%', C.txtFaint])
    }
    if (st.maxOrders > 0) {
      lines.push(['내 주문 ' + myOrderCount(st) + ' / ' + st.maxOrders + '개', C.txtFaint])
    }
    var maxLines = Math.max(1, Math.floor((mg.ok.y - 4 - mg.infoY) / 10))
    for (var li = 0; li < lines.length && li < maxLines; li++) {
      drawStr(g, font, fitText(font, lines[li][0], rightW), px, mg.infoY + li * 10, lines[li][1], false)
    }

    // 단추
    var okB = mg.ok
    var hovOk = hit(mx, my, okB.x, okB.y, okB.w, okB.h)
    var okOk = blitTex(g, 'btnOk', okB.x, okB.y, okB.w, okB.h)
    if (!okOk) bevel(g, okB.x, okB.y, okB.w, okB.h, hovOk ? (0xFF6FA877 | 0) : (0xFF4E8A5E | 0), (0xFF3E7A4E | 0), C.green)
    drawCenter(g, font, modal.side === 'buy' ? '구매 주문 등록' : '판매 주문 등록', okB.x + okB.w / 2, okB.y + 5, C.greenHi, false)
    clicks.push({ x: okB.x, y: okB.y, w: okB.w, h: okB.h, action: 'reg_ok', modal: true })

    var cb = mg.cancel
    var okCb = blitTex(g, 'btnOff', cb.x, cb.y, cb.w, cb.h)
    if (!okCb) bevel(g, cb.x, cb.y, cb.w, cb.h, (0xFFAC9A6B | 0), (0xFFA3864A | 0), C.slotEdge)
    drawCenter(g, font, '취소', cb.x + cb.w / 2, cb.y + 5, C.txtDim, false)
    clicks.push({ x: cb.x, y: cb.y, w: cb.w, h: cb.h, action: 'reg_cancel', modal: true })
  }

  // ══════════════════════════════════════════════════════════════
  // 툴팁
  // ══════════════════════════════════════════════════════════════
  var TOOLTIP_Z = 400

  function itemTip(it) {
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

  function orderTip(o, st) {
    var out = itemTip(o)
    out.push({ text: sideLabel(o) + ' 주문 · 개당 ' + TA.fmtMoney(o.price) + '원', color: sideColor(o) })
    out.push({ text: '잔량 ' + o.count + '/' + o.origCount + '개 · 총 ' + TA.fmtMoney(o.price * o.count) + '원', color: C.goldHi })
    out.push({ text: (o.side === 'buy' ? '구매자 ' : '판매자 ') + (o.mine ? '나' : o.owner), color: C.txtDim })
    var remain = remainOf(st, o)
    if (remain >= 0) out.push({ text: '만료까지 ' + TA.fmtDuration(remain), color: C.txtDim })
    return out
  }

  function drawTooltip(g, font, mx, my, sw, sh, lines) {
    if (!lines || lines.length === 0) return
    if (!isFinite(mx)) mx = 0
    if (!isFinite(my)) my = 0
    if (!(sw > 0)) sw = 320
    if (!(sh > 0)) sh = 240
    var maxW = 0
    var boxH = 6
    var i
    for (i = 0; i < lines.length; i++) {
      if (!lines[i]) continue
      var w = strW(font, String(lines[i].text || ''))
      if (lines[i].bar !== undefined && w < 96) w = 96
      if (w > maxW) maxW = w
      boxH += lines[i].spacer ? 5 : 10
      if (lines[i].bar !== undefined) boxH += 5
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
      fillRect(g, tx - 1, ty - 1, boxW + 2, boxH + 2, (0x664A3618 | 0))
      vgrad(g, tx, ty, boxW, boxH, (0xFFBDB396 | 0), (0xFFD8CDB8 | 0))
      box(g, tx, ty, boxW, boxH, C.goldLo)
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
          fillRect(g, tx + 5, ly - 3, bw, 3, (0xFF453D33 | 0))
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
