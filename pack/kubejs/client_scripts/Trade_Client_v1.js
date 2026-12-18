// kubejs/client_scripts/Trade_Client_v1.js
// ══════════════════════════════════════════════════════════════════════
//  🤝 1:1 안전 거래 — 화면 (클라이언트)
//
//  필요: startup_scripts/TradeAuction_Shared_v1.js · server_scripts/Trade_Server_v1.js
//        assets/kubejs/textures/gui/trade_v1/*.png   (없으면 코드 그림으로 자동 폴백)
//
//  화면 구성
//    왼쪽   내 가방 목록 (클릭 → 거래 칸에 올림, 휠 스크롤)
//    가운데 내 제안 (6칸 + 송금액)  →  상대 제안 (6칸 + 상대 송금액)
//    아래   상태 문구 · 남은 시간 · [준비 완료] [거래 확정] [취소]
//
//  안전장치(서버)와 짝을 이루는 표시
//    · 아이템·금액이 바뀌면 서버가 양쪽 '준비'를 즉시 푼다 → 화면도 바로 반영
//    · 양쪽 준비 완료 전에는 [거래 확정] 이 잠긴다 (누를 수 없다)
//    · 확정 뒤 한쪽이 바꾸면 다시 준비 단계로 돌아간다
//
//  KubeJS Rhino 1.21.1 규칙
//    · 변수는 전부 var (블록 안 선언 금지) · 8자리 색은 | 0
//    · blit 은 11인자 스케일 시그니처만, 실패하면 9인자 → 코드 그림 폴백
//    · drawString 은 6인자 명시 시그니처 + 폴백
//    · g.fill 은 끝점 → fillRect(g, x, y, w, h, col) 로만
//    · Java 객체(g·font·mc·screen)에 임의 필드 대입 금지
// ══════════════════════════════════════════════════════════════════════
(() => {
  var TA = global.TradeAuction
  if (!TA) {
    console.error('[거래] startup_scripts/TradeAuction_Shared_v1.js 가 없습니다. 파일을 넣고 게임을 "재시작"하세요.')
    return
  }
  var T = TA.TRADE
  var ST = TA.STAGE
  var CH = TA.CH

  var McMinecraft = Java.loadClass('net.minecraft.client.Minecraft')
  var McScreen = Java.loadClass('net.minecraft.client.gui.screens.Screen')
  var McEditBox = Java.loadClass('net.minecraft.client.gui.components.EditBox')
  var mc = McMinecraft.getInstance()

  var McRL = null
  try { McRL = Java.loadClass('net.minecraft.resources.ResourceLocation') } catch (eRL) { McRL = null }

  // ══════════════════════════════════════════════════════════════
  // 텍스처 — kubejs/assets/kubejs/textures/gui/trade_v1/
  // ══════════════════════════════════════════════════════════════
  var TEX_BASE = 'kubejs:textures/gui/trade_v1/'
  var TEX = {
    window: TEX_BASE + 'window.png',
    shadow: TEX_BASE + 'window_shadow.png',
    title: TEX_BASE + 'title_plate.png',
    panel: TEX_BASE + 'panel.png',
    inset: TEX_BASE + 'inset.png',
    slot: TEX_BASE + 'slot.png',
    slotSel: TEX_BASE + 'slot_sel.png',
    rowSel: TEX_BASE + 'row_sel.png',
    btnGold: TEX_BASE + 'button_gold.png',
    btnOk: TEX_BASE + 'button_ok.png',
    btnOff: TEX_BASE + 'button_off.png',
    btnDanger: TEX_BASE + 'button_danger.png',
    chip: TEX_BASE + 'chip.png',
    close: TEX_BASE + 'close.png',
    coin: TEX_BASE + 'coin.png',
    arrow: TEX_BASE + 'arrow.png',
    seal: TEX_BASE + 'seal.png'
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
    btnGold: [384, 256],
    btnOk: [384, 256],
    btnOff: [384, 256],
    btnDanger: [384, 256],
    chip: [400, 72],
    close: [64, 64],
    coin: [64, 64],
    arrow: [128, 64],
    seal: [192, 192]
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

  // 9-슬라이스 — 모서리는 원본 그대로, 변만 늘린다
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
      console.error('[거래] ' + label + ': ' + e)
      return undefined
    }
  }

  // ══════════════════════════════════════════════════════════════
  // 색 · 그리기 도구
  // ══════════════════════════════════════════════════════════════
  var C = {
    dim: (0x90000000 | 0),
    dim2: (0x60000000 | 0),
    txt: (0xFF453D33 | 0),
    txtDim: (0xFF5A5044 | 0),
    txtFaint: (0xFF7A6F5F | 0),
    gold: (0xFF8A6420 | 0),
    goldHi: (0xFF453D33 | 0),
    goldLo: (0xFF8A7F6C | 0),
    brass: (0xFF8A7F6C | 0),
    cream: (0xFF453D33 | 0),
    ink: (0xFF93866E | 0),
    paper: (0xFF453D33 | 0),
    red: (0xFFB03A2E | 0),
    redHi: (0xFF9E2B1E | 0),
    green: (0xFF5F7D4F | 0),
    greenHi: (0xFF4A6B3E | 0),
    blue: (0xFF8DAAC7 | 0),
    shadow: (0xA0000000 | 0),
    slotBg: (0xB3A99B84 | 0),
    slotEdge: (0xFF8A7F6C | 0)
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
    var a = Math.round(a1 + (a2 - a1) * k)
    var r = Math.round(r1 + (r2 - r1) * k)
    var gg = Math.round(g1 + (g2 - g1) * k)
    var b = Math.round(b1 + (b2 - b1) * k)
    return ((a << 24) | (r << 16) | (gg << 8) | b) | 0
  }

  function vgrad(g, x, y, w, h, top, bot) {
    var hh = Math.round(Number(h) || 0)
    if (!(hh > 0)) return
    var step = 2
    for (var i = 0; i < hh; i += step) {
      var t = hh <= step ? 0 : i / hh
      var band = Math.min(step, hh - i)
      fillRect(g, x, y + i, w, band, mixColor(top, bot, t))
    }
  }

  function bevel(g, x, y, w, h, top, bot, edge) {
    if (!(w > 0) || !(h > 0)) return
    vgrad(g, x, y, w, h, top, bot)
    box(g, x, y, w, h, edge)
    fillRect(g, x + 1, y + 1, w - 2, 1, mixColor(edge, C.cream, 0.5))
    fillRect(g, x + 1, y + h - 2, w - 2, 1, mixColor(edge, C.ink, 0.6))
  }

  var DRAW_STR_SIG = 'drawString(net.minecraft.client.gui.Font,java.lang.String,int,int,int,boolean)'

  function drawStr(g, font, text, x, y, color, shadow) {
    var s = String(text === undefined || text === null ? '' : text)
    if (!s) return
    var x0 = Math.round(x)
    var y0 = Math.round(y)
    var sh = !!shadow
    try {
      if (typeof g[DRAW_STR_SIG] === 'function') {
        g[DRAW_STR_SIG](font, s, x0, y0, (color | 0), sh)
        return
      }
    } catch (e0) {}
    try {
      g.drawString(font, s, x0, y0, (color | 0), sh)
      return
    } catch (e1) {}
    try { g.drawString(font, s, x0, y0, (color | 0)) } catch (e2) {}
  }

  function strW(font, text) {
    var w = 0
    try { w = font.width(String(text === undefined || text === null ? '' : text)) } catch (e) { w = 0 }
    return w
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

  // 서버 금액이 바뀌었을 때 입력칸 값을 맞춘다 (사용자가 입력 중이면 건드리지 않는다)
  function syncMoneyBox(st, screen) {
    if (!st || !st.moneyBox) return
    if (!st.boxDirty) return
    var focused = null
    try { focused = screen && screen.getFocused ? screen.getFocused() : null } catch (e) { focused = null }
    if (focused === st.moneyBox) return
    try { st.moneyBox.setValue(String(st.moneyText || '0')) } catch (e2) {}
    st.boxDirty = false
  }

  // EditBox 는 화면이 직접 그려 준다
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
  // renderItem 이 한 번 터진 아이템은 다시 그리지 않는다 (매 프레임 재시도 방지)
  var badItemKeys = {}

  // 인첸트 직접 세팅용 레지스트리 (없으면 글린트·툴팁 폴백)
  function regAccess() {
    try { return (mc && mc.level) ? mc.level.registryAccess() : null } catch (e) { return null }
  }

  function stackFor(rec) {
    if (!rec) return null
    var key = String(rec.id) + '\u0001' + String(rec.comps || '')
    if (stackCache[key] !== undefined) {
      var cached = stackCache[key]
      if (cached) {
        try { cached.setCount(Math.max(1, Math.floor(Number(rec.count) || 1))) } catch (eC) {}
      }
      return cached
    }
    // ⚠ Item.of/makeStack 직접 호출 금지 — 없는 ID·인첸트 컴포넌트는
    //   클라이언트에서 잡히지 않는 예외를 던진다(2026-12-16 렌더 크래시).
    //   표시용은 makeDisplayStack 만 쓴다. 실패(null)도 캐시해 재시도하지 않는다.
    var st = null
    try {
      st = TA.makeDisplayStack(String(rec.id), Math.max(1, Math.floor(Number(rec.count) || 1)), String(rec.comps || ''), regAccess())
    } catch (e) { st = null }
    stackCache[key] = st
    return st
  }

  function drawItemAt(g, rec, cx, cy, scale) {
    if (!g || !rec) return
    var badKey = String(rec.id) + '\u0001' + String(rec.comps || '')
    if (badItemKeys[badKey]) return
    var st = null
    try { st = stackFor(rec) } catch (e0) { st = null }
    if (!st) return
    var s = Number(scale) || 1
    if (!isFinite(s) || s <= 0) s = 1
    if (s > 4) s = 4
    var half = 8 * s
    var pushed = false
    try {
      g.pose().pushPose()
      pushed = true
      g.pose().translate(Math.round(cx - half), Math.round(cy - half), 0)
      g.pose().scale(s, s, 1)
      g.renderItem(st, 0, 0)
    } catch (e) {
      badItemKeys[badKey] = 1
      try { console.error('[거래] 아이템 그리기 실패, 건너뜀: ' + rec.id + ' / ' + e) } catch (eLog) {}
    } finally {
      if (pushed) { try { g.pose().popPose() } catch (e2) {} }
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
        var pl = mc ? mc.player : null
        if (pl && typeof pl.playSound === 'function') { pl.playSound(ev, vol, p); return true }
      } catch (e6) {}
      return false
    } catch (eAll) { return false }
  }

  var SFX = {
    click: [['UI_BUTTON_CLICK', 1.0, 0.30]],
    open: [['UI_TOAST_IN', 1.05, 0.30], ['AMETHYST_BLOCK_CHIME', 1.3, 0.14]],
    add: [['ITEM_PICKUP', 1.4, 0.22]],
    remove: [['UI_BUTTON_CLICK', 0.8, 0.22]],
    ready: [['NOTE_BLOCK_PLING', 1.5, 0.30], ['AMETHYST_BLOCK_CHIME', 1.1, 0.16]],
    unready: [['NOTE_BLOCK_BASS', 0.9, 0.24]],
    confirm: [['ANVIL_USE', 1.15, 0.40], ['NOTE_BLOCK_PLING', 1.7, 0.24]],
    done: [['PLAYER_LEVELUP', 1.0, 0.85], ['AMETHYST_BLOCK_CHIME', 1.45, 0.5], ['NOTE_BLOCK_PLING', 1.8, 0.2]],
    cancel: [['ANVIL_LAND', 0.6, 0.6], ['NOTE_BLOCK_BASS', 0.55, 0.3]],
    invite: [['NOTE_BLOCK_PLING', 1.35, 0.34], ['UI_TOAST_IN', 1.1, 0.24]]
  }

  function playSfxSet(key) {
    var set = SFX[key]
    if (!set) return
    for (var i = 0; i < set.length; i++) playSfx(set[i][0], set[i][1], set[i][2])
  }

  // ══════════════════════════════════════════════════════════════
  // 레이아웃
  // ══════════════════════════════════════════════════════════════
  var SLOT = 22          // 제안 칸 한 칸 크기
  var ROW_H = 11         // 가방 목록 한 줄
  var MONEY_H = 16

  function layoutOf(sw, sh) {
    var W = Math.min(478, Math.max(404, sw - 20))
    var H = Math.min(268, Math.max(228, sh - 14))
    var x = Math.floor((sw - W) / 2)
    var y = Math.floor((sh - H) / 2)
    var inner = 28
    var consoleH = clampInt(Math.round(H * 0.198), 50, 56)
    var consoleY = y + H - 26 - consoleH
    var bodyY = y + 30
    var bodyH = Math.max(62, consoleY - 5 - bodyY)
    var availW = W - inner * 2
    var leftW = clampInt(Math.round(availW * 0.335), 122, 150)
    var gap = 8
    var rightW = availW - leftW - gap
    var arrowW = 16
    var colW = Math.floor((rightW - arrowW - 6) / 2)
    var inv = { x: x + inner, y: bodyY, w: leftW, h: bodyH }
    var mine = { x: x + inner + leftW + gap, y: bodyY, w: colW, h: bodyH }
    var arrow = { x: mine.x + colW + 3, y: bodyY + Math.floor(bodyH / 2) - 6, w: 10, h: 12 }
    var theirs = { x: mine.x + colW + arrowW + 6, y: bodyY, w: colW, h: bodyH }
    // 제안 칸: 3열 × 2행
    var gridW = SLOT * 3 + 4
    var gridH = SLOT * 2 + 2
    var gx = mine.x + Math.floor((colW - gridW) / 2)
    var gy = mine.y + 13
    var tgx = theirs.x + Math.floor((colW - gridW) / 2)
    var tgy = theirs.y + 13
    // 가방 목록 줄 수
    var listTop = inv.y + 14
    var listH = inv.h - 14 - 4
    var rows = Math.max(3, Math.floor(listH / ROW_H))
    // console
    var btnH = 20
    var btnY = consoleY + consoleH - 4 - btnH
    var cancelW = 46
    var confirmW = 64
    var readyW = 66
    var pad = 3
    var cancelX = x + inner + availW - cancelW
    var confirmX = cancelX - pad - confirmW
    var readyX = confirmX - pad - readyW
    var moneyBoxW = Math.min(58, colW - 40)
    var moneyBox = { x: mine.x + 20, y: gy + gridH + 15, w: moneyBoxW, h: 13 }
    return {
      sw: sw, sh: sh,
      x: x, y: y, w: W, h: H, inner: inner,
      title: { x: x + Math.floor((W - 168) / 2), y: y + 3, w: 168, h: 22 },
      close: { x: x + W - 28, y: y + 4, w: 17, h: 17 },
      bodyY: bodyY, bodyH: bodyH,
      inv: inv, mine: mine, theirs: theirs, arrow: arrow,
      gridW: gridW, gridH: gridH, gx: gx, gy: gy, tgx: tgx, tgy: tgy,
      listTop: listTop, listH: listH, rows: rows,
      console: { x: x + inner, y: consoleY, w: availW, h: consoleH },
      btnY: btnY, btnH: btnH,
      ready: { x: readyX, y: btnY, w: readyW, h: btnH },
      confirm: { x: confirmX, y: btnY, w: confirmW, h: btnH },
      cancel: { x: cancelX, y: btnY, w: cancelW, h: btnH },
      moneyBox: moneyBox,
      apply: { x: moneyBox.x + moneyBox.w + 3, y: moneyBox.y, w: 22, h: 13 },
      q1: { x: mine.x + 16, y: moneyBox.y + MONEY_H, w: 18, h: 12 },
      q2: { x: mine.x + 16 + 20, y: moneyBox.y + MONEY_H, w: 18, h: 12 },
      q3: { x: mine.x + 16 + 40, y: moneyBox.y + MONEY_H, w: 18, h: 12 },
      q4: { x: mine.x + 16 + 60, y: moneyBox.y + MONEY_H, w: 18, h: 12 },
      q5: { x: mine.x + 16 + 80, y: moneyBox.y + MONEY_H, w: 24, h: 12 }
    }
  }

  // ══════════════════════════════════════════════════════════════
  // 상태
  // ══════════════════════════════════════════════════════════════
  function newState() {
    return {
      kind: 'open',
      sid: '',
      stage: ST.OPEN,
      side: 'A',
      meName: '',
      otherName: '',
      myItems: [],
      otherItems: [],
      myMoney: 0,
      otherMoney: 0,
      myReady: false,
      otherReady: false,
      myConfirm: false,
      otherConfirm: false,
      myBalance: -1,
      inv: [],
      msg: '',
      deadline: 0,
      skew: 0,
      invScroll: 0,
      moneyText: '0',
      moneySent: 0,
      ended: false,
      endOk: false,
      endAt: 0,
      openedAt: 0,
      hoverTip: null,
      lastRefresh: 0,
      moneyBox: null,
      boxDirty: false,
      readyAt: 0,
      lastSpaceAt: 0
    }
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

  // 조각 전송된 긴 텍스트 합치기 (구형 서버의 단일 필드도 폴백으로 읽는다)
  function joinedText(d, key) {
    var n = 0
    try { n = Math.floor(TA.numOf(d.getDouble(key + 'Parts'), 0)) } catch (e) { n = 0 }
    if (!(n > 0)) return String(d.getString(key) || '')
    if (n > 512) n = 512
    var parts = []
    for (var i = 0; i < n; i++) parts.push(String(d.getString(key + i) || ''))
    return parts.join('')
  }

  // 긴 텍스트를 12000자 조각 필드로 나눠 담기 (서버 joinedText가 합친다)
  function putChunked(data, key, full) {
    var s = String(full || '')
    var parts = []
    for (var ci = 0; ci < s.length && parts.length < 512; ci += 12000) {
      parts.push(s.substring(ci, ci + 12000))
    }
    if (parts.length === 0) parts.push('')
    data[key + 'Parts'] = parts.length
    for (var pi = 0; pi < parts.length; pi++) data[key + pi] = parts[pi]
    data[key] = ''
    return data
  }

  function applyPatch(st, d) {
    st.sid = String(TA.unesc(String(d.getString('sid') || '')))
    st.stage = String(d.getString('stage') || ST.OPEN)
    st.side = String(d.getString('side') || 'A')
    st.meName = TA.unesc(String(d.getString('meName') || ''))
    st.otherName = TA.unesc(String(d.getString('otherName') || ''))
    st.myItems = TA.decodeItems(joinedText(d, 'myItems'))
    st.otherItems = TA.decodeItems(joinedText(d, 'otherItems'))
    var prevMoney = Math.floor(Number(st.myMoney) || 0)
    st.myMoney = Math.floor(TA.numOf(d.getDouble('myMoney'), 0))
    // 서버가 알려 준 송금액이 기준이다 — 입력칸도 따라가게 표시(입력 중이면 syncMoneyBox 가 건너뛴다)
    st.moneySent = st.myMoney
    st.moneyText = String(st.myMoney)
    st.boxDirty = true
    st.otherMoney = Math.floor(TA.numOf(d.getDouble('otherMoney'), 0))
    var wasReady = Boolean(st.myReady)
    st.myReady = Boolean(d.getBoolean('myReady'))
    if (st.myReady && !wasReady) st.readyAt = nowMs()
    st.otherReady = Boolean(d.getBoolean('otherReady'))
    st.myConfirm = Boolean(d.getBoolean('myConfirm'))
    st.otherConfirm = Boolean(d.getBoolean('otherConfirm'))
    st.myBalance = Math.floor(TA.numOf(d.getDouble('myBalance'), -1))
    st.inv = decodeInv(joinedText(d, 'invText'))
    st.msg = TA.unesc(String(d.getString('msg') || ''))
    st.deadline = Number(TA.numOf(d.getDouble('deadline'), 0))
    var srvNow = Math.round(TA.numOf(d.getDouble('now'), 0))
    if (srvNow > 0) st.skew = srvNow - nowMs()
    if (st.stage !== ST.OPEN && st.stage !== ST.READY && st.stage !== ST.CONFIRM) {
      st.ended = true
      st.endOk = (st.stage === ST.DONE)
    }
  }

  // ══════════════════════════════════════════════════════════════
  // 화면
  // ══════════════════════════════════════════════════════════════
  var activeTrade = null

  function openTradeScreen(st, d) {
    var scr = null
    var closeSent = false

    function sendCloseOnce() {
      if (closeSent) return
      try { if (scr && scr.__tradeEnded) return } catch (e0) {}
      closeSent = true
      try { if (mc.player) mc.player.sendData(CH.TRADE_ACT, { act: 'close', sid: String(st.sid || '') }) } catch (e) {}
    }

    function doAction(st2, action) {
      if (!action) return
      if (action === 'cancel') {
        playSfxSet('cancel')
        try { mc.player.sendData(CH.TRADE_ACT, { act: 'cancel', sid: String(st2.sid || '') }) } catch (e1) {}
        return
      }
      if (action === 'ready') {
        if (st2.ended) return
        var on = !st2.myReady
        playSfxSet(on ? 'ready' : 'unready')
        try { mc.player.sendData(CH.TRADE_ACT, { act: 'ready', on: on, sid: String(st2.sid || '') }) } catch (e2) {}
        return
      }
      if (action === 'confirm') {
        if (st2.ended) return
        if (!(st2.myReady && st2.otherReady)) {
          st2.msg = '양쪽 모두 준비 완료해야 확정할 수 있습니다.'
          return
        }
        playSfxSet('confirm')
        try { mc.player.sendData(CH.TRADE_ACT, { act: 'confirm', sid: String(st2.sid || '') }) } catch (e3) {}
        return
      }
      if (action.indexOf('add:') === 0) {
        var slot = Math.floor(Number(action.substring(4)))
        if (!(slot >= 0)) return
        if (st2.myItems.length >= T.MAX_SLOTS) {
          st2.msg = '거래 칸은 ' + T.MAX_SLOTS + '칸까지입니다.'
          playSfxSet('unready')
          return
        }
        playSfxSet('add')
        var expectAdd = ''
        for (var ai = 0; ai < st2.inv.length; ai++) {
          if (st2.inv[ai].slot === slot) { expectAdd = String(st2.inv[ai].key || ''); break }
        }
        try { mc.player.sendData(CH.TRADE_ACT, putChunked({ act: 'add', slot: slot, sid: String(st2.sid || '') }, 'expectKey', expectAdd)) } catch (e4) {}
        return
      }
      if (action.indexOf('take:') === 0) {
        var idx = Math.floor(Number(action.substring(5)))
        if (!(idx >= 0)) return
        playSfxSet('remove')
        var expectTake = (idx < st2.myItems.length) ? String(st2.myItems[idx].key || '') : ''
        try { mc.player.sendData(CH.TRADE_ACT, putChunked({ act: 'take', idx: idx, sid: String(st2.sid || '') }, 'expectKey', expectTake)) } catch (e5) {}
        return
      }
      if (action.indexOf('money:') === 0) {
        if (action === 'money:all') {
          var bal = Math.floor(Number(st2.myBalance) || 0)
          sendMoney(st2, Math.max(0, Math.min(T.MAX_MONEY, bal)))
          return
        }
        if (action === 'money:zero') {
          sendMoney(st2, 0)
          return
        }
        var add = Math.floor(Number(action.substring(6)))
        if (!isFinite(add)) return
        var next = Math.max(0, Math.floor(Number(st2.moneySent) || 0) + add)
        if (next > T.MAX_MONEY) next = T.MAX_MONEY
        sendMoney(st2, next)
        return
      }
    }

    function sendMoney(st2, amount) {
      var raw = Number(amount)
      if (!isFinite(raw)) raw = 0
      var amt = Math.max(0, Math.min(T.MAX_MONEY, Math.floor(raw)))
      if (amt === Math.floor(Number(st2.moneySent) || 0)) return
      st2.moneySent = amt
      st2.moneyText = String(amt)
      playSfxSet('click')
      try { mc.player.sendData(CH.TRADE_ACT, { act: 'money', amount: amt, sid: String(st2.sid || '') }) } catch (e) {}
    }

    function applyMoneyBox(st2) {
      var box = st2.moneyBox
      if (!box) return
      var raw = String(box.getValue() || '')
      var v = TA.parseMoney(raw)
      if (v < 0) {
        st2.msg = '금액은 숫자로 입력해 주세요.'
        try { box.setValue(String(st2.moneySent)) } catch (e) {}
        return
      }
      sendMoney(st2, v)
    }

    scr = new JavaAdapter(McScreen, {
      init() {
        this.super$init()
        var L = layoutOf(this.width, this.height)
        var box = new McEditBox(this.font, L.moneyBox.x, L.moneyBox.y, L.moneyBox.w, L.moneyBox.h, Text.of('송금액'))
        try { box.setMaxLength(12) } catch (e1) {}
        try { box.setValue(String(st.moneyText || '0')) } catch (e2) {}
        try { box.setHint(Text.of('송금액')) } catch (e3) {}
        // addRenderableWidget 금지: 직접 그리기와 겹쳐 글자가 두 겹이 된다 (포커스는 클릭에서 수동 지정)
        st.moneyBox = box
      },

      renderBackground(g, mx, my, partialTick) {},

      render(g, mx, my, partialTick) {
        this.super$renderBackground(g, mx, my, partialTick)
        var font = this.font
        var st2 = st
        st.hoverTip = null
        var clicks = []
        var L = layoutOf(this.width, this.height)

        // 창 위치가 바뀌어도 입력칸이 따라간다
        try {
          if (st2.moneyBox) {
            st2.moneyBox.setX(L.moneyBox.x)
            st2.moneyBox.setY(L.moneyBox.y)
          }
        } catch (eMW) {}
        syncMoneyBox(st2, this)

        // 배경
        fillRect(g, 0, 0, this.width, this.height, C.dim)
        // 창 뒤 그림자 (은은한 테두리 빛)
        blitTex(g, 'shadow', L.x - 5, L.y - 5, L.w + 10, L.h + 10)
        var panelOk = blitNine(g, 'window', L.x, L.y, L.w, L.h, 96, 28)
        if (!panelOk) {
          vgrad(g, L.x, L.y, L.w, L.h, (0xF091836C | 0), (0xF08A7D66 | 0))
          box(g, L.x, L.y, L.w, L.h, C.goldLo)
          box(g, L.x + 2, L.y + 2, L.w - 4, L.h - 4, (0x80EEE0C7 | 0))
          box(g, L.x + 3, L.y + 3, L.w - 6, L.h - 6, C.ink)
        }

        // 제목
        var tp = blitTex(g, 'title', L.title.x, L.title.y, L.title.w, L.title.h)
        if (!tp) {
          bevel(g, L.title.x, L.title.y, L.title.w, L.title.h, (0xFF9F9077 | 0), (0xFF93866E | 0), C.goldLo)
        }
        drawCenter(g, font, '1 : 1  안 전  거 래', L.x + L.w / 2, L.title.y + 7, C.goldHi, true)

        // 닫기
        var closeHov = hit(mx, my, L.close.x, L.close.y, L.close.w, L.close.h)
        var closeOk = blitTex(g, 'close', L.close.x, L.close.y, L.close.w, L.close.h)
        if (!closeOk) {
          bevel(g, L.close.x, L.close.y, L.close.w, L.close.h, closeHov ? C.brass : (0xFF9F9077 | 0), (0xFF90826A | 0), C.goldLo)
          drawCenter(g, font, 'X', L.close.x + L.close.w / 2, L.close.y + 4, C.cream, false)
        }
        clicks.push({ x: L.close.x, y: L.close.y, w: L.close.w, h: L.close.h, action: 'cancel' })

        drawInvList(g, font, L, st2, mx, my, clicks)
        drawOfferCol(g, font, L, st2, true, mx, my, clicks)
        drawOfferCol(g, font, L, st2, false, mx, my, clicks)
        drawArrow(g, font, L, st2, mx, my)
        drawConsole(g, font, L, st2, mx, my, clicks)

        if (st2.ended) drawResult(g, font, L, st2, mx, my)
        drawWidgetAt(g, st2.moneyBox, mx, my, partialTick, st2.ended ? 410 : 0)
        if (st2.hoverTip) drawTooltip(g, font, mx, my, this.width, this.height, st2.hoverTip)

        this.__clicks = clicks
      },

      mouseClicked(mx, my, button) {
        if (button !== 0) return this.super$mouseClicked(mx, my, button)
        var st2 = st
        if (st2.ended) {
          // 결과 화면은 아무 곳이나 누르면 닫힌다
          if ((nowMs() - Number(st2.endAt)) > 350) {
            try { if (scr) scr.__tradeEnded = true } catch (eE) {}
            mc.setScreen(null)
          }
          return true
        }
        // 송금액 입력칸은 위젯 목록에 없으므로(직접 그리기와 이중 표시 방지) 포커스를 수동 지정한다
        try {
          if (st2.moneyBox && st2.moneyBox.visible !== false && st2.moneyBox.isMouseOver(mx, my)) {
            try { this.setFocused(st2.moneyBox) } catch (eFoc) {}
            try { st2.moneyBox.mouseClicked(mx, my, button) } catch (eClk) {}
            return true
          }
        } catch (eBox) {}
        if (this.__clicks) {
          for (var i = this.__clicks.length - 1; i >= 0; i--) {
            var a = this.__clicks[i]
            if (!hit(mx, my, a.x, a.y, a.w, a.h)) continue
            if (a.action === 'apply') {
              applyMoneyBox(st2)
              return true
            }
            if (a.action) doAction(st2, a.action)
            return true
          }
        }
        return this.super$mouseClicked(mx, my, button)
      },

      mouseScrolled(mx, my, sx, sy) {
        var L = layoutOf(this.width, this.height)
        var st2 = st
        if (!hit(mx, my, L.inv.x, L.inv.y, L.inv.w, L.inv.h)) return false
        var rows = L.rows
        var maxScroll = Math.max(0, st2.inv.length - rows)
        st2.invScroll = clampInt(st2.invScroll + (sy < 0 ? 1 : -1), 0, maxScroll)
        return true
      },

      keyPressed(keyCode, scanCode, modifiers) {
        var st2 = st
        if (keyCode === 256) {
          if (st2.ended) {
            try { if (scr) scr.__tradeEnded = true } catch (eE2) {}
            mc.setScreen(null)
            return true
          }
          playSfxSet('cancel')
          sendCloseOnce()
          mc.setScreen(null)
          return true
        }
        var boxFocused = false
        try {
          var focused = (typeof this.getFocused === 'function') ? this.getFocused() : null
          boxFocused = Boolean(st2.moneyBox && (focused === st2.moneyBox ||
            (typeof st2.moneyBox.isFocused === 'function' && st2.moneyBox.isFocused())))
        } catch (eF) { boxFocused = false }
        if (keyCode === 257 && st2.moneyBox && boxFocused) {
          // Enter — 송금액 적용 (입력칸에 포커스가 있을 때만)
          applyMoneyBox(st2)
          return true
        }
        if (keyCode === 32) {
          // 금액 입력 중 스페이스바는 확정/준비가 아니다 — 입력칸이 받게 넘긴다
          if (boxFocused) return this.super$keyPressed(keyCode, scanCode, modifiers)
          if (st2.ended) return true
          var nowK = nowMs()
          // 키를 누르고 있으면 반복 입력이 들어온다 — 준비 직후 곧바로 확정되는 것을 막는다
          if ((nowK - Number(st2.lastSpaceAt || 0)) < 400) return true
          st2.lastSpaceAt = nowK
          if (st2.myReady) {
            if ((nowK - Number(st2.readyAt || 0)) < 600) return true
            doAction(st2, 'confirm')
          } else doAction(st2, 'ready')
          return true
        }
        return this.super$keyPressed(keyCode, scanCode, modifiers)
      },

      removed() {
        sendCloseOnce()
      },

      isPauseScreen() { return false }
    }, Text.of('1:1 안전 거래'))

    try { scr.__tradeState = st } catch (eS) {}
    return scr
  }

  function openTrade(st, d) {
    var scr = openTradeScreen(st, d)
    mc.setScreen(scr)
    activeTrade = scr
    playSfxSet('open')
  }

  // ══════════════════════════════════════════════════════════════
  // 왼쪽 — 내 가방
  // ══════════════════════════════════════════════════════════════
  function drawInvList(g, font, L, st, mx, my, clicks) {
    var r = L.inv
    var ok = blitNine(g, 'panel', r.x, r.y, r.w, r.h, 64, 6)
    if (!ok) {
      vgrad(g, r.x, r.y, r.w, r.h, (0xE0988A74 | 0), (0xE08F826B | 0))
      box(g, r.x, r.y, r.w, r.h, C.goldLo)
    }
    drawStr(g, font, '내 가방', r.x + 6, r.y + 4, C.gold, true)
    drawRight(g, font, st.inv.length + '칸', r.x + r.w - 6, r.y + 4, C.txtFaint, false)

    var rows = L.rows
    var maxScroll = Math.max(0, st.inv.length - rows)
    st.invScroll = clampInt(st.invScroll, 0, maxScroll)
    var y = L.listTop
    if (st.inv.length === 0) {
      drawCenter(g, font, '가방이 비어 있습니다.', r.x + r.w / 2, y + 14, C.txtFaint, false)
      return
    }
    for (var i = 0; i < rows; i++) {
      var idx = st.invScroll + i
      if (idx >= st.inv.length) break
      var it = st.inv[idx]
      var ry = y + i * ROW_H
      var hov = hit(mx, my, r.x + 3, ry - 1, r.w - 6, ROW_H)
      if (hov) {
        var rs = blitTex(g, 'rowSel', r.x + 3, ry - 1, r.w - 6, ROW_H)
        if (!rs) fillRect(g, r.x + 3, ry - 1, r.w - 6, ROW_H, (0x50EEE0C7 | 0))
        st.hoverTip = itemTip(it)
      }
      drawItemAt(g, it, r.x + 10, ry + 4, 0.5)
      var nameColor = it.grade ? TA.gradeColor(it.grade) : C.txt
      var nm = fitText(font, it.name, r.w - 40)
      drawStr(g, font, nm, r.x + 19, ry, nameColor, false)
      if (it.count > 1) drawRight(g, font, 'x' + it.count, r.x + r.w - 5, ry, C.txtDim, false)
      if (it.enh > 0) {
        var tag = '+' + it.enh
        drawStr(g, font, tag, r.x + 19 + strW(font, nm) + 3, ry, C.goldHi, false)
      }
      clicks.push({ x: r.x + 3, y: ry - 1, w: r.w - 6, h: ROW_H, action: 'add:' + it.slot })
    }
    // 스크롤 표시
    if (maxScroll > 0) {
      var trackH = rows * ROW_H
      var barH = Math.max(8, Math.round(trackH * rows / st.inv.length))
      var barY = L.listTop + Math.round((trackH - barH) * (st.invScroll / maxScroll))
      fillRect(g, r.x + r.w - 3, L.listTop, 2, trackH, (0x40000000 | 0))
      fillRect(g, r.x + r.w - 3, barY, 2, barH, C.goldLo)
    }
  }

  // ══════════════════════════════════════════════════════════════
  // 가운데 — 제안 칸
  // ══════════════════════════════════════════════════════════════
  function drawOfferCol(g, font, L, st, isMine, mx, my, clicks) {
    var r = isMine ? L.mine : L.theirs
    var ok = blitNine(g, 'inset', r.x, r.y, r.w, r.h, 48, 6)
    if (!ok) {
      vgrad(g, r.x, r.y, r.w, r.h, (0xC094856B | 0), (0xC08D7F66 | 0))
      box(g, r.x, r.y, r.w, r.h, C.goldLo)
    }
    var title = isMine ? '내 제안' : (String(st.otherName || '') + '의 제안')
    var titleColor = isMine ? C.gold : C.paper
    drawCenter(g, font, fitText(font, title, r.w - 8), r.x + r.w / 2, r.y + 4, titleColor, true)

    var items = isMine ? st.myItems : st.otherItems
    var gx = isMine ? L.gx : L.tgx
    var gy = isMine ? L.gy : L.tgy
    for (var i = 0; i < T.MAX_SLOTS; i++) {
      var col = i % 3
      var row = Math.floor(i / 3)
      var sx = gx + col * (SLOT + 2)
      var sy = gy + row * (SLOT + 1)
      var it = i < items.length ? items[i] : null
      var hov = hit(mx, my, sx, sy, SLOT, SLOT)
      var name = it ? 'slotSel' : 'slot'
      var drawn = blitTex(g, name, sx, sy, SLOT, SLOT)
      if (!drawn) {
        fillRect(g, sx, sy, SLOT, SLOT, C.slotBg)
        box(g, sx, sy, SLOT, SLOT, hov ? C.gold : C.slotEdge)
      }
      if (it) {
        drawItemAt(g, it, sx + SLOT / 2, sy + SLOT / 2, 1)
        if (it.count > 1) drawRight(g, font, String(it.count), sx + SLOT - 1, sy + SLOT - 9, C.cream, true)
        if (hov) {
          st.hoverTip = itemTip(it)
          fillRect(g, sx, sy, SLOT, 1, C.goldHi)
          if (isMine) clicks.push({ x: sx, y: sy, w: SLOT, h: SLOT, action: 'take:' + i })
        }
      }
    }

    // 송금액 표시
    var money = isMine ? st.myMoney : st.otherMoney
    var moneyLabel = TA.fmtMoney(money) + '원'
    if (isMine) {
      var mY = L.moneyBox.y
      // 입력칸 + 적용 + 빠른 금액
      drawStr(g, font, '송금', r.x + 4, mY + 3, C.txtDim, false)
      var aOk = blitTex(g, 'chip', L.apply.x, L.apply.y, L.apply.w, L.apply.h)
      if (!aOk) {
        bevel(g, L.apply.x, L.apply.y, L.apply.w, L.apply.h, (0xFFA6967B | 0), (0xFF958569 | 0), C.goldLo)
      }
      drawCenter(g, font, '적용', L.apply.x + L.apply.w / 2, L.apply.y + 3, C.goldHi, false)
      clicks.push({ x: L.apply.x, y: L.apply.y, w: L.apply.w, h: L.apply.h, action: 'apply' })
      // 핸들러(698행)는 'money:' 접두사만 받는다 — 접두사 없는 '+1000' 은 아무 동작도 안 했다
      drawQuick(g, font, L, '1천', L.q1, 'money:+1000', mx, my, clicks)
      drawQuick(g, font, L, '1만', L.q2, 'money:+10000', mx, my, clicks)
      drawQuick(g, font, L, '10만', L.q3, 'money:+100000', mx, my, clicks)
      drawQuick(g, font, L, '최대', L.q4, 'money:all', mx, my, clicks)
      drawQuick(g, font, L, '0', L.q5, 'money:zero', mx, my, clicks)
      // 안내 — 아래 빈자리
      var hintY = L.q1.y + L.q1.h + 5
      if (hintY + 18 < r.y + r.h) {
        drawStr(g, font, fitText(font, '가방 클릭 = 올리기', r.w - 8), r.x + 4, hintY, C.txtFaint, false)
        drawStr(g, font, fitText(font, '제안 칸 클릭 = 내리기', r.w - 8), r.x + 4, hintY + 9, C.txtFaint, false)
      }
    } else {
      var tY = gy + L.gridH + 8
      var ix = r.x + Math.floor(r.w / 2) - 22
      var coinOk = blitTex(g, 'coin', ix, tY - 1, 12, 12)
      if (!coinOk) {
        fillRect(g, ix + 2, tY + 2, 8, 8, (0xFFEDDDC2 | 0))
        box(g, ix + 2, tY + 2, 8, 8, C.goldLo)
      }
      drawStr(g, font, moneyLabel, ix + 15, tY + 2, money > 0 ? C.goldHi : C.txtFaint, true)
    }
  }

  function drawQuick(g, font, L, label, box2, action, mx, my, clicks) {
    var hov = hit(mx, my, box2.x, box2.y, box2.w, box2.h)
    var drawn = blitTex(g, 'chip', box2.x, box2.y, box2.w, box2.h)
    if (!drawn) {
      bevel(g, box2.x, box2.y, box2.w, box2.h,
        hov ? (0xFFAD9E83 | 0) : (0xFF9F9077 | 0), (0xFF918166 | 0), C.goldLo)
    }
    drawCenter(g, font, label, box2.x + box2.w / 2, box2.y + 2, hov ? C.goldHi : C.txtDim, false)
    clicks.push({ x: box2.x, y: box2.y, w: box2.w, h: box2.h, action: action })
  }

  function drawArrow(g, font, L, st, mx, my) {
    var a = L.arrow
    var ok = blitTex(g, 'arrow', a.x, a.y, a.w, a.h)
    if (!ok) {
      // ⇄ 코드 그림
      var midY = a.y + Math.floor(a.h / 2)
      fillRect(g, a.x + 1, midY - 1, a.w - 2, 2, C.goldLo)
      fillRect(g, a.x, midY - 2, 2, 4, C.goldLo)
      fillRect(g, a.x + a.w - 2, midY - 2, 2, 4, C.goldLo)
    }
    var both = (st.myReady && st.otherReady)
    if (both) {
      var pulse = 0.5 + 0.5 * Math.sin(nowMs() / 180)
      fillRect(g, a.x, a.y + a.h + 2, a.w, 2, mixColor(C.goldLo, C.goldHi, pulse))
    }
  }

  // ══════════════════════════════════════════════════════════════
  // 아래 — 상태 · 버튼
  // ══════════════════════════════════════════════════════════════
  function drawConsole(g, font, L, st, mx, my, clicks) {
    var r = L.console
    var ok = blitNine(g, 'panel', r.x, r.y, r.w, r.h, 64, 6)
    if (!ok) {
      vgrad(g, r.x, r.y, r.w, r.h, (0xE0988A74 | 0), (0xE08F826B | 0))
      box(g, r.x, r.y, r.w, r.h, C.goldLo)
    }
    // 왼쪽: 잔액 · 남은 시간 · 상태 문구
    var bal = Math.floor(Number(st.myBalance) || 0)
    var coinOk = blitTex(g, 'coin', r.x + 6, r.y + 4, 11, 11)
    if (!coinOk) {
      fillRect(g, r.x + 8, r.y + 6, 7, 7, (0xFFEDDDC2 | 0))
      box(g, r.x + 8, r.y + 6, 7, 7, C.goldLo)
    }
    var balTxt = (st.myBalance < 0) ? '잔액 확인 불가' : (TA.fmtMoney(bal) + '원')
    drawStr(g, font, balTxt, r.x + 20, r.y + 5, st.myBalance < 0 ? C.red : C.gold, true)

    var remainTxt = ''
    if (st.deadline > 0 && !st.ended) {
      var left = Math.max(0, Number(st.deadline) - (nowMs() + Number(st.skew || 0)))
      remainTxt = TA.fmtClock(left)
    }
    if (remainTxt) {
      var col = C.txtDim
      drawRight(g, font, '남은 시간 ' + remainTxt, r.x + r.w - 6, r.y + 5, col, false)
    }

    // 상태 두 줄
    var line1 = st.msg
    if (!line1) {
      if (st.ended) line1 = st.endOk ? '거래가 완료되었습니다.' : '거래가 취소되었습니다.'
      else if (st.myConfirm && !st.otherConfirm) line1 = '내가 확정했습니다. 상대의 확정을 기다리는 중…'
      else if (st.myReady && st.otherReady) line1 = '양쪽 준비 완료 — [거래 확정] 을 누르면 교환합니다.'
      else if (st.myReady) line1 = '상대가 준비할 때까지 기다리는 중…'
      else line1 = '아이템·금액을 올린 뒤 [준비 완료] 를 누르세요.'
    }
    var txtMax = Math.max(60, L.ready.x - r.x - 12)
    drawStr(g, font, fitText(font, line1, txtMax), r.x + 6, r.y + 16, C.cream, false)

    // 상대 상태 칩
    var chipTxt = String(st.otherName || '상대') + ' : ' + (st.otherConfirm ? '확정' : (st.otherReady ? '준비 완료' : '준비 중'))
    var chipCol = st.otherConfirm ? C.green : (st.otherReady ? C.gold : C.txtFaint)
    drawStr(g, font, fitText(font, chipTxt, txtMax), r.x + 6, r.y + 28, chipCol, true)

    // 버튼 — 준비 · 확정 · 취소
    drawButton(g, font, L.ready, st.myReady ? '준비 취소' : '준비 완료', 'ready',
      st.ended ? 'off' : (st.myReady ? 'gold' : 'ok'), mx, my, clicks)
    var canConfirm = st.myReady && st.otherReady && !st.ended
    drawButton(g, font, L.confirm, st.myConfirm ? '확정 완료' : '거래 확정', 'confirm',
      (!canConfirm || st.myConfirm) ? 'off' : 'ok', mx, my, clicks)
    drawButton(g, font, L.cancel, '취소', 'cancel', 'danger', mx, my, clicks)
  }

  function drawButton(g, font, rect, label, action, kind, mx, my, clicks) {
    var hov = hit(mx, my, rect.x, rect.y, rect.w, rect.h)
    var texName = 'btnOff'
    if (kind === 'ok') texName = 'btnOk'
    else if (kind === 'gold') texName = 'btnGold'
    else if (kind === 'danger') texName = 'btnDanger'
    var drawn = blitTex(g, texName, rect.x, rect.y, rect.w, rect.h)
    if (!drawn) {
      var top = (0xFFA6967B | 0)
      var bot = (0xFF958569 | 0)
      var edge = C.goldLo
      if (kind === 'ok') { top = (0xFF4A6B56 | 0); bot = (0xFF243428 | 0); edge = (0xFF9CC7AE | 0) }
      else if (kind === 'gold') { top = (0xFFBCA887 | 0); bot = (0xFF9F8C6B | 0); edge = C.gold }
      else if (kind === 'danger') { top = (0xFF6B312F | 0); bot = (0xFF2A1210 | 0); edge = (0xFFE07A6A | 0) }
      if (hov && kind !== 'off') { top = mixColor(top, C.cream, 0.18); edge = mixColor(edge, C.cream, 0.3) }
      bevel(g, rect.x, rect.y, rect.w, rect.h, top, bot, edge)
    } else if (hov && kind !== 'off') {
      fillRect(g, rect.x + 1, rect.y + 1, rect.w - 2, 1, (0x40FFFFFF | 0))
    }
    var txtCol = (kind === 'off') ? C.txtFaint : (kind === 'ok' ? C.greenHi : (kind === 'danger' ? C.redHi : C.goldHi))
    drawCenter(g, font, label, rect.x + rect.w / 2, rect.y + Math.floor((rect.h - 8) / 2), txtCol, false)
    clicks.push({ x: rect.x, y: rect.y, w: rect.w, h: rect.h, action: action })
  }

  // ══════════════════════════════════════════════════════════════
  // 결과 화면
  // ══════════════════════════════════════════════════════════════
  function drawResult(g, font, L, st, mx, my) {
    var t = nowMs() - Number(st.endAt)
    var k = Math.max(0, Math.min(1, t / 220))
    var bw = Math.round((L.w - 60) * (0.6 + 0.4 * k))
    var bh = 58
    var bx = L.x + Math.floor((L.w - bw) / 2)
    var by = L.y + Math.floor((L.h - bh) / 2)
    fillRect(g, L.x, L.y, L.w, L.h, (0x80000000 | 0))
    var top = st.endOk ? (0xFF4A6B56 | 0) : (0xFF5A2E2C | 0)
    var bot = st.endOk ? (0xFF203024 | 0) : (0xFF24110F | 0)
    vgrad(g, bx, by, bw, bh, top, bot)
    box(g, bx, by, bw, bh, st.endOk ? C.greenHi : C.redHi)
    box(g, bx + 2, by + 2, bw - 4, bh - 4, (0x60FFFFFF | 0))
    var title = st.endOk ? '거래 완료' : '거래 취소'
    drawCenter(g, font, title, bx + bw / 2, by + 10, st.endOk ? C.greenHi : C.redHi, true)
    var sub = st.msg || (st.endOk ? '아이템과 금액이 교환되었습니다.' : '아이템은 모두 돌아왔습니다.')
    drawCenter(g, font, fitText(font, sub, bw - 14), bx + bw / 2, by + 36, C.cream, false)
    var hint = '아무 곳이나 누르면 닫힙니다'
    var pulse = 0.45 + 0.35 * Math.sin(nowMs() / 260)
    drawCenter(g, font, hint, bx + bw / 2, by + bh - 12, mixColor(bot, C.cream, pulse), false)
    // 인장
    var sealOk = blitTex(g, 'seal', bx + bw - 34, by + bh - 34, 28, 28)
    if (!sealOk && st.endOk) {
      fillRect(g, bx + bw - 32, by + bh - 32, 24, 24, (0x30FFFFFF | 0))
      box(g, bx + bw - 32, by + bh - 32, 24, 24, C.gold)
    }
  }

  // ══════════════════════════════════════════════════════════════
  // 툴팁
  // ══════════════════════════════════════════════════════════════
  var TOOLTIP_Z = 400

  var ENCH_NAMES = {
    sharpness: '날카로움', smite: '강타', bane_of_arthropods: '살충', knockback: '밀쳐내기',
    fire_aspect: '발화', looting: '약탈', sweeping_edge: '휩쓸기', efficiency: '효율',
    silk_touch: '섬세한 손길', unbreaking: '내구성', fortune: '행운', power: '힘',
    punch: '밀어내기', flame: '화염', infinity: '무한', protection: '보호',
    fire_protection: '화염으로부터 보호', feather_falling: '가벼운 착지',
    blast_protection: '폭발로부터 보호', projectile_protection: '발사체로부터 보호',
    respiration: '호흡', aqua_affinity: '친수성', thorns: '가시', depth_strider: '물갈퀴',
    frost_walker: '차가운 걸음', binding_curse: '귀속 저주', soul_speed: '영혼 가속',
    swift_sneak: '신속한 잠행', mending: '수선', vanishing_curse: '소실 저주',
    impaling: '찌르기', riptide: '급류', loyalty: '충성', channeling: '집전',
    multishot: '다중 발사', quick_charge: '빠른 장전', piercing: '관통',
    luck_of_the_sea: '바다의 행운', lure: '미끼', density: '밀도', breach: '돌파', wind_burst: '돌풍'
  }
  var ROMAN = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X']

  // minecraft:enchantments={levels:{"minecraft:sharpness":5}} 최상위 컴포넌트만 읽는다
  function enchantLines(it) {
    var out = []
    var comps = String(it.comps || '')
    var names = ['enchantments', 'stored_enchantments']
    for (var n = 0; n < names.length; n++) {
      var raw = ''
      try { raw = TA.topComponent(comps, names[n]) } catch (e) { raw = '' }
      if (!raw) continue
      var levels = ''
      try { levels = TA.topKeyValue(raw, 'levels') } catch (e2) { levels = '' }
      var body = levels || raw
      if (body.charAt(0) === '{' && body.charAt(body.length - 1) === '}') body = body.substring(1, body.length - 1)
      var parts = TA.splitTopLevel(body, ',')
      for (var i = 0; i < parts.length; i++) {
        var part = String(parts[i]).trim()
        var m = part.match(/^"?([a-z0-9_.-]+(?::[a-z0-9_.\/-]+)?)"?\s*:\s*(\d+)/)
        if (!m) continue
        var id = m[1]
        var short = id.indexOf(':') >= 0 ? id.substring(id.indexOf(':') + 1) : id
        var label = ENCH_NAMES[short] || short.replace(/_/g, ' ')
        var lv = Math.floor(Number(m[2]) || 0)
        out.push(label + (lv > 1 ? ' ' + (ROMAN[lv] || lv) : ''))
      }
    }
    return out
  }

  function durabilityLine(it) {
    var comps = String(it.comps || '')
    var dmg = 0
    var max = 0
    try { dmg = Math.floor(Number(TA.topComponent(comps, 'damage')) || 0) } catch (e) {}
    try { max = Math.floor(Number(TA.topComponent(comps, 'max_damage')) || 0) } catch (e2) {}
    if (!(max > 0)) {
      var st = stackFor(it)
      if (st) {
        try { max = Math.floor(Number(st.getMaxDamage())) } catch (e3) {}
        if (!(dmg > 0)) {
          try { dmg = Math.floor(Number(st.getDamageValue())) } catch (e4) {}
        }
      }
    }
    if (!(max > 0)) return ''
    var left = Math.max(0, max - dmg)
    return '내구도 ' + left + ' / ' + max
  }

  function itemTip(it) {
    var lines = []
    var nameCol = it.grade ? TA.gradeColor(it.grade) : C.cream
    lines.push({ text: it.name, color: nameCol })
    if (it.grade) lines.push({ text: '등급 · ' + TA.gradeName(it.grade), color: TA.gradeColorHi(it.grade) })
    if (it.enh > 0) lines.push({ text: '강화 +' + it.enh, color: C.goldHi })
    var ench = enchantLines(it)
    for (var i = 0; i < ench.length; i++) lines.push({ text: ench[i], color: C.blue })
    var dur = durabilityLine(it)
    if (dur) lines.push({ text: dur, color: C.txtDim })
    if (it.count > 1) lines.push({ text: '수량 ' + it.count + '개', color: C.txtDim })
    lines.push({ text: '클릭하면 거래 칸에 올립니다', color: C.txtFaint })
    return lines
  }

  function drawTooltip(g, font, mx, my, sw, sh, lines) {
    if (!lines || lines.length === 0) return
    var maxW = 0
    var i
    for (i = 0; i < lines.length; i++) {
      var w = strW(font, String(lines[i].text))
      if (w > maxW) maxW = w
    }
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
      vgrad(g, tx, ty, boxW, boxH, (0xFF988D7C | 0), (0xFF8C806B | 0))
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
  var lastEndedSid = ''
  NetworkEvents.dataReceived(CH.TRADE_STATE, event => safe('state', () => {
    var d = event.data
    var kind = String(d.getString('kind') || 'open')
    var pktSid = String(TA.unesc(String(d.getString('sid') || '')))
    if (kind !== 'end' && pktSid && pktSid === lastEndedSid) return
    if (activeTrade && mc.screen === activeTrade) {
      var prevStage = String(activeTrade.__tradeState ? activeTrade.__tradeState.stage : '')
      applyPatch(activeTrade.__tradeState, d)
      var st = activeTrade.__tradeState
      if (st.ended && !st.endAt) {
        lastEndedSid = String(st.sid || '')
        st.endAt = nowMs()
        playSfxSet(st.endOk ? 'done' : 'cancel')
      }
      if (st.stage === ST.CONFIRM && prevStage !== ST.CONFIRM && !st.ended) playSfxSet('confirm')
      try { activeTrade.__tradeEnded = st.ended } catch (eE) {}
      return
    }
    if (kind === 'end') return
    var st2 = newState()
    applyPatch(st2, d)
    st2.openedAt = nowMs()
    st2.moneySent = st2.myMoney
    st2.moneyText = String(st2.myMoney)
    if (st2.ended) st2.endAt = nowMs()
    openTrade(st2, d)
  }))

  NetworkEvents.dataReceived(CH.TRADE_INVITE, event => safe('invite', () => {
    playSfxSet('invite')
  }))

  // 창을 열어 둔 동안 내 가방이 바뀌면 주기적으로 새로 받는다 (3초)
  var refreshCounter = 0
  ClientEvents.tick(event => {
    refreshCounter++
    if (refreshCounter % 60 !== 0) return
    if (!activeTrade || mc.screen !== activeTrade) return
    var st = null
    try { st = activeTrade.__tradeState } catch (e) { st = null }
    if (!st || st.ended) return
    try { if (mc.player) mc.player.sendData(CH.TRADE_ACT, { act: 'refresh', sid: String(st.sid || '') }) } catch (e2) {}
  })
})()
