// kubejs/client_scripts/Mail_Client_v1.js
// ══════════════════════════════════════════════════════════════════════
//  ✉️  우 편 함 — 화면 (클라이언트)
//
//  필요: startup_scripts/Mail_Shared_v1.js · server_scripts/Mail_Server_v1.js
//        assets/kubejs/textures/gui/mail_parchment/*.png (밝은 양피지, 없으면 코드 그림 폴백)
//
//  화면 구성
//    [받은 우편함] 왼쪽 우편 목록 → 오른쪽 편지지(본문·첨부 4칸·원) · [수령하기] [삭제]
//    [우편 쓰기]   받는 사람 고르기 → 제목·내용(편지지 미리보기) → 첨부·송금액 → [발송]
//    아래줄        [첨부 모두 받기] · 안내 문구 · 보유 금액
//
//  KubeJS Rhino 1.21.1 규칙
//    · 변수는 전부 var (블록 안 let/const 금지) · 8자리 색은 | 0
//    · blit 은 11인자 스케일 시그니처만, 실패하면 9인자 → 코드 그림 폴백
//    · drawString 은 6인자 명시 시그니처 + 폴백
//    · g.fill 은 끝점 → fillRect(g, x, y, w, h, col) 로만
//    · Java 객체(g·font·mc·screen)에 임의 필드 대입 금지
// ══════════════════════════════════════════════════════════════════════
(() => {
  var Mail = global.Mail
  if (!Mail) {
    console.error('[우편함] startup_scripts/Mail_Shared_v1.js 가 없습니다. 파일을 넣고 게임을 "재시작"하세요.')
    return
  }
  var CFG = Mail.CFG
  var CH = Mail.CH
  var ACT = Mail.ACT
  var TAB = Mail.TAB
  // 밝은 양피지 텍스처(mail_parchment) — 공유 파일의 TEX 를 그대로 복사한다.
  var TEX = {}
  for (var texKey in Mail.TEX) TEX[texKey] = Mail.TEX[texKey]
  // C: 어두운 가죽 배경 전제였던 색을 밝은 양피지(#F6E7C3~#F2EBDB) 기준으로 다시 잡는다.
  //    금색/종이색 글자(goldHi·paper 등)는 잉크색으로, 테두리는 금박(#A99B84/#B7A98F)으로.
  var C = {}
  for (var cKey in Mail.C) C[cKey] = Mail.C[cKey]
  C.ink = (0xFF453D33 | 0)
  C.inkSoft = (0xFF5A5044 | 0)
  C.inkFaint = (0xFF7A6F5F | 0)
  C.paper = (0xFFD8CDB8 | 0)
  C.paperHi = (0xFFE6DCC8 | 0)
  C.paperDk = (0xFFB7A98F | 0)
  C.line = (0xFF8A7F6C | 0)
  C.leather = (0xFFC4B59A | 0)
  C.leatherHi = (0xFFE6DCC8 | 0)
  C.leatherDk = (0xFFC4B59A | 0)
  C.gold = (0xFFA8842C | 0)
  C.goldHi = (0xFF453D33 | 0)      // 옛 금색 글자 자리 → 잉크 (양피지 위 대비)
  C.goldLo = (0xFF8A7F6C | 0)
  C.brass = (0xFF8A7F6C | 0)
  C.cream = (0xFFE6DCC8 | 0)
  C.wax = (0xFFA02A1E | 0)
  C.waxHi = (0xFFC44536 | 0)
  C.waxDk = (0xFF6E1F16 | 0)
  C.green = (0xFF5F7D4F | 0)
  C.greenHi = (0xFF4A6B3E | 0)     // 옛 밝은 초록 글자 → 진한 초록 잉크
  C.greenDk = (0xFF4A6B3E | 0)
  C.red = (0xFFB03A2E | 0)
  C.redHi = (0xFF9E2B1E | 0)       // 옛 밝은 빨강 글자 → 밀랍 잉크
  C.redDk = (0xFF7A241B | 0)
  C.blue = (0xFF1F4C7A | 0)
  C.white = (0xFFE6DCC8 | 0)       // 아이템 수량(그림자 동반) 전용으로 유지
  C.gray = (0xFF7A6F5F | 0)        // 옛 회색 글자 → 옅은 잉크
  C.grayDk = (0xFF5A5044 | 0)
  C.slotBg = (0x66B7A98F | 0)
  C.slotEdge = (0xFF8A7F6C | 0)
  TEX.claimStamp = 'kubejs:textures/gui/mail_parchment/claim_stamp.png'  // 수령 완료 도장 (신규)
  var SZ = {}
  for (var szKey in Mail.TEX_SIZE) SZ[szKey] = Mail.TEX_SIZE[szKey]
  SZ.claimStamp = [256, 256]
  var NINE = Mail.NINE

  var McMinecraft = Java.loadClass('net.minecraft.client.Minecraft')
  var McScreen = Java.loadClass('net.minecraft.client.gui.screens.Screen')
  var McEditBox = Java.loadClass('net.minecraft.client.gui.components.EditBox')
  var mc = McMinecraft.getInstance()

  var McRL = null
  try { McRL = Java.loadClass('net.minecraft.resources.ResourceLocation') } catch (eRL) { McRL = null }
  var RenderSysCls = null
  try { RenderSysCls = Java.loadClass('com.mojang.blaze3d.systems.RenderSystem') } catch (eRS) { RenderSysCls = null }

  function safe(label, fn) {
    try { return fn() } catch (e) {
      console.error('[우편함] ' + label + ': ' + e)
      return undefined
    }
  }

  function nowMs() {
    try { var n = Date.now(); if (n) return Number(n) } catch (e) {}
    return 0
  }

  function clampInt(v, lo, hi) {
    var n = Math.floor(Number(v) || 0)
    if (n < lo) n = lo
    if (n > hi) n = hi
    return n
  }

  // ══════════════════════════════════════════════════════════════
  // 1. 텍스처
  // ══════════════════════════════════════════════════════════════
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
    if (!g || !(w > 0) || !(h > 0) || !isFinite(x) || !isFinite(y)) return false
    if (!texReady(name)) return false
    var rl = texRL(name)
    if (!rl) return false
    var sz = SZ[name] || [256, 256]
    var x0 = Math.round(x)
    var y0 = Math.round(y)
    var w0 = Math.round(w)
    var h0 = Math.round(h)
    var tw = Math.round(Number(sz[0]) || 0)
    var th = Math.round(Number(sz[1]) || 0)
    // 원본 크기가 0/NaN 이면 blit 내부 나눗셈이 터질 수 있어 코드 그림 폴백으로 넘긴다
    if (!(w0 > 0) || !(h0 > 0) || !(tw > 0) || !(th > 0)) return false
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
    if (!g || !(w > 0) || !(h > 0) || !isFinite(x) || !isFinite(y)) return false
    if (!texReady(name)) return false
    var rl = texRL(name)
    if (!rl) return false
    var sz = SZ[name] || [256, 256]
    var tw = Math.round(Number(sz[0]) || 0)
    var th = Math.round(Number(sz[1]) || 0)
    if (!(tw > 0) || !(th > 0)) return false
    var x0 = Math.round(x)
    var y0 = Math.round(y)
    var w0 = Math.round(w)
    var h0 = Math.round(h)
    if (!(w0 > 0) || !(h0 > 0)) return false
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

  // ══════════════════════════════════════════════════════════════
  // 2. 그리기 도구
  // ══════════════════════════════════════════════════════════════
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

  // ── 최상단 레이어 ─────────────────────────────────────────────
  //   GuiGraphics 는 그리기 명령을 RenderType 별 버퍼에 쌓아 두었다가 g.flush() 때 그린다.
  //   RenderSystem.disableDepthTest() 같은 깊이 상태는 flush 되는 순간에 적용되므로,
  //   레이어 경계에서 g.flush() 로 배치를 먼저 비워야 깊이 검사가 실제로 먹는다.
  //   Z 계층은 레이어 안의 renderItem(+150)·개수/내구도 바(+300)·renderItemDecorations(+200)가
  //   다음 레이어 Z 에 닿지 못하게 넉넉히 벌린다: 고르기 창 400 → 개수 선택 창 1000 → 툴팁 1500.
  //   끝나면 반드시 g.flush() 후 popPose + enableDepthTest 로 되돌린다.
  var topLayerDepth = 0

  // 버퍼에 쌓인 그리기 명령을 지금의 GL 상태 그대로 즉시 그려 낸다
  function flushGfx(g) {
    if (!g) return
    try { if (typeof g.flush === 'function') g.flush() } catch (eFl) {}
  }

  function beginTopLayer(g, z) {
    var layer = { pushed: false, depthOff: false }
    // 이전 레이어 배치를 지금 상태(깊이 검사 켜짐)로 먼저 비운다
    flushGfx(g)
    if (RenderSysCls) {
      try { RenderSysCls.disableDepthTest(); layer.depthOff = true; topLayerDepth++ } catch (eD) {}
    }
    try {
      g.pose().pushPose()
      layer.pushed = true
      g.pose().translate(0, 0, Number(z) || 0)
    } catch (eZ) {
      if (layer.pushed) { try { g.pose().popPose() } catch (eZ2) {} }
      layer.pushed = false
    }
    return layer
  }

  function endTopLayer(g, layer) {
    if (!layer) return
    // 이 레이어 배치는 자세를 되돌리기 전에, 깊이 검사가 꺼진 상태로 지금 그려 낸다
    flushGfx(g)
    if (layer.pushed) { try { g.pose().popPose() } catch (eP) {} }
    if (layer.depthOff && RenderSysCls) {
      if (topLayerDepth > 0) topLayerDepth--
      if (topLayerDepth === 0) { try { RenderSysCls.enableDepthTest() } catch (eE) {} }
    }
  }

  // 아이템 개수 — renderItem 은 깊이(Z)를 갖고 그려져서, 그냥 뒤에 쓴 숫자가
  // 아이콘 뒤에 가려 안 보인다. 툴팁보다는 아래, 아이콘보다는 위인 Z 에서 쓴다
  // (모달 레이어 안에서는 그 레이어의 Z 에 더해진다).
  function drawCount(g, font, count, right, y) {
    var pushed = false
    try {
      g.pose().pushPose()
      pushed = true
      g.pose().translate(0, 0, 300)
    } catch (eZ) {
      if (pushed) { try { g.pose().popPose() } catch (eZ2) {} }
      pushed = false
    }
    try {
      drawRight(g, font, String(count), right, y, C.white, true)
    } catch (e) {} finally {
      if (pushed) { try { g.pose().popPose() } catch (eP) {} }
    }
  }

  function fitText(font, text, maxW) {
    var s = String(text === undefined || text === null ? '' : text)
    if (!(maxW > 0)) return ''
    if (strW(font, s) <= maxW) return s
    var out = s
    while (out.length > 1 && strW(font, out + '…') > maxW) out = out.substring(0, out.length - 1)
    return out + '…'
  }

  function hit(mx, my, x, y, w, h) {
    return mx >= x && mx < x + w && my >= y && my < y + h
  }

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

  // ══════════════════════════════════════════════════════════════
  // 3. 소리
  // ══════════════════════════════════════════════════════════════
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
    open: [['UI_TOAST_IN', 1.05, 0.30], ['AMETHYST_BLOCK_CHIME', 1.25, 0.14]],
    click: [['UI_BUTTON_CLICK', 1.0, 0.30]],
    tab: [['BOOK_PAGE_TURN', 1.25, 0.34], ['UI_BUTTON_CLICK', 1.5, 0.14]],
    send: [['ITEM_BOOK_PUT', 1.0, 0.50], ['AMETHYST_BLOCK_CHIME', 1.5, 0.20]],
    receive: [['PLAYER_LEVELUP', 1.0, 0.60], ['ITEM_PICKUP', 1.2, 0.30], ['AMETHYST_BLOCK_CHIME', 1.6, 0.18]],
    money: [['EXPERIENCE_ORB_PICKUP', 1.4, 0.30]],
    error: [['NOTE_BLOCK_BASS', 0.7, 0.35]],
    remove: [['ANVIL_LAND', 0.55, 0.45], ['NOTE_BLOCK_BASS', 0.6, 0.28]],
    attach: [['ITEM_PICKUP', 1.4, 0.22]],
    detach: [['UI_BUTTON_CLICK', 0.8, 0.20]],
    newmail: [['NOTE_BLOCK_PLING', 1.35, 0.34], ['UI_TOAST_IN', 1.1, 0.24]]
  }

  function playSfxSet(key) {
    var set = SFX[key]
    if (!set) return
    for (var i = 0; i < set.length; i++) playSfx(set[i][0], set[i][1], set[i][2])
  }

  // ══════════════════════════════════════════════════════════════
  // 4. 아이템 그리기
  // ══════════════════════════════════════════════════════════════
  var stackCache = {}
  // renderItem 이 한 번 터진 아이템은 다시 그리지 않는다 (매 프레임 재시도 → 크래시 반복 방지)
  var badItemKeys = {}

  // 인첸트 직접 세팅용 레지스트리 (없으면 글린트·툴팁 폴백)
  function regAccess() {
    try { return (mc && mc.level) ? mc.level.registryAccess() : null } catch (e) { return null }
  }

  function stackFor(rec) {
    if (!rec || !rec.id) return null
    var count = Math.max(1, Math.min(999, Math.floor(Number(rec.count) || 1)))
    var key = String(rec.id) + '\u0001' + String(rec.comps || '') + '\u0001' + count
    if (stackCache[key] !== undefined) return stackCache[key]
    var st = null
    try {
      // ⚠ makeStack(서버 지급용) 금지 — 인첸트 컴포넌트를 클라이언트에서
      //   Item.of 로 파싱하면 잡히지 않는 예외로 렌더가 죽는다(2026-12-16).
      //   표시용은 위험 컴포넌트를 파서에 넣지 않는 makeDisplayStack 만 쓴다.
      st = Mail.makeDisplayStack(String(rec.id), count, String(rec.comps || ''), regAccess())
      if (st) {
        try { if (st.isEmpty()) st = null } catch (e2) { st = null }
      }
      if (st) {
        try { st.setCount(count) } catch (e3) {}
      }
    } catch (e) {
      st = null
    }
    if (Object.keys(stackCache).length > 500) stackCache = {}
    stackCache[key] = st
    return st
  }

  function drawItemAt(g, rec, cx, cy, scale) {
    if (!g || !rec || !rec.id || !isFinite(cx) || !isFinite(cy)) return false
    var badKey = String(rec.id) + '\u0001' + String(rec.comps || '')
    if (badItemKeys[badKey]) return false
    var st = null
    try { st = stackFor(rec) } catch (e0) { st = null }
    if (!st) return false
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
      // 윗 레이어(깊이 검사 끔) 안에서 그리는 아이콘은 3D 아이템 렌더가 깊이를 쓸 수 있게
      // 잠깐 깊이 검사를 켰다가 끝나면 다시 끈다. 깊이 상태는 flush 되는 순간 적용되므로
      // 켜기 전과 끄기 전에 각각 flush 해서 이 아이콘만 깊이 검사 켠 상태로 그려지게 한다.
      var depthWasOff = topLayerDepth > 0
      if (depthWasOff && RenderSysCls) {
        flushGfx(g)
        try { RenderSysCls.enableDepthTest() } catch (eOn) {}
      }
      try {
        g.renderItem(st, 0, 0)
        if (depthWasOff && RenderSysCls) flushGfx(g)
      } finally {
        if (depthWasOff && RenderSysCls) { try { RenderSysCls.disableDepthTest() } catch (eOff) {} }
      }
      drawn = true
    } catch (e) {
      // 이 아이템만 건너뛰고 나머지는 계속 그린다
      badItemKeys[badKey] = 1
      try { console.error('[우편함] 아이템 그리기 실패, 건너뜀: ' + rec.id + ' / ' + e) } catch (eLog) {}
      return false
    } finally {
      if (pushed) { try { g.pose().popPose() } catch (e2) {} }
    }
    if (drawn) drawIconDurability(g, rec, st, cx, cy, s)
    return drawn
  }

  // ══════════════════════════════════════════════════════════════
  // 호버 툴팁 — 인벤토리처럼 실제 아이템 설명 + 내구도
  //   표시용 스택에서 바닐라 툴팁 줄(인첸트·공격력·방어력·설명 등)을
  //   그대로 가져오고, 등급/강화와 내구도(수치+바)를 덧붙인다.
  //   인첸트 직접 세팅이 실패한 경우에만 문자열 인첸트 줄로 보완한다.
  // ══════════════════════════════════════════════════════════════
  var tipCtxCls = null
  var tipFlagCls = null
  var tipApiBroken = false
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
    if (tipApiBroken || !st) return null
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
      // 이 환경에서 툴팁 API 를 쓸 수 없으면 다시 시도하지 않고 요약으로 대체한다
      tipApiBroken = true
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
        if (!lastSpacer) { lines.push({ text: '', color: C.inkFaint, spacer: true }); lastSpacer = true }
        continue
      }
      if (t === name) continue
      // 고급 툴팁의 내구도 줄은 아래 바+수치로 대신 보여 준다
      if (/^내구도\s*[:：]?\s*\d+\s*\/\s*\d+/.test(t)) continue
      var col = C.inkSoft
      if (ench.indexOf(t) >= 0) col = C.blue
      else if (/^\s*\+/.test(t)) col = C.blue
      else if (/^\s*-\d/.test(t)) col = C.red
      lines.push({ text: t, color: col })
      lastSpacer = false
    }
    while (lines.length > 0 && lines[lines.length - 1].spacer) lines.pop()
  }

  function appendDurabilityLine(lines, rec, st) {
    if (isUnbreakable(rec)) {
      for (var i = 0; i < lines.length; i++) {
        if (String(lines[i].text).indexOf('파괴 불가') >= 0) return
      }
      lines.push({ text: '파괴 불가', color: C.inkSoft })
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

  // 아이템 이름 한글화 — 서버 이름이 영어면 클라이언트 언어 이름으로 다시 조회
  var displayNameCache = {}
  function displayName(it) {
    if (!it) return ''
    var raw = String(it.name || '')
    if (/[가-힣]/.test(raw)) return raw
    var key = String(it.id || '') + '\u0001' + String(it.comps || '')
    if (displayNameCache[key] !== undefined) return displayNameCache[key]
    var n = ''
    try {
      var st = stackFor(it)
      if (st && !st.isEmpty()) n = String(st.getHoverName().getString())
    } catch (e) { n = '' }
    if (!n) n = raw || String(it.id || '')
    if (Object.keys(displayNameCache).length > 500) displayNameCache = {}
    displayNameCache[key] = n
    return n
  }

  // ══════════════════════════════════════════════════════════════
  // 5. 상태
  // ══════════════════════════════════════════════════════════════
  function newState() {
    return {
      tab: TAB.INBOX,
      meName: '',
      mailCount: 0,
      unread: 0,
      pending: 0,
      balance: -1,
      mails: [],
      people: [],
      inv: [],
      msg: '',
      msgAt: 0,
      msgErr: false,
      now: 0,
      skew: 0,
      selId: '',
      listScroll: 0,
      peopleScroll: 0,
      invScroll: 0,
      attach: [],
      attachCounts: {},       // 칸 -> 첨부 개수 (없으면 칸 전체)
      countPick: null,        // 개수 고르기 창 {slot, max, cur, wasChosen}
      toText: '',
      titleText: '',
      bodyText: '',
      moneyText: '0',
      sentOk: false,
      // (OP) 관리 발송 탭
      isOp: false,
      adminCount: 0,
      adminOnline: 0,
      adminList: [],
      adminSel: [],             // 관리 발송에서 고른 대상 ref (UUID 아님)
      adminSelInit: false,      // 한 번이라도 손댔는지 (처음 열면 전원 선택)
      adminScroll: 0,
      adminAttach: [],
      adminAttachCounts: {},
      adminFromText: '서버',
      adminTitleText: '',
      adminBodyText: '',
      adminMoneyText: '0',
      adminOk: false,
      boxAdminFrom: null,
      boxAdminTitle: null,
      boxAdminBody: null,
      boxAdminMoney: null,
      toRef: '',                // 명단에서 고른 수신자 ref (이름이 같아도 정확한 사람)
      toRefName: '',
      sendReqId: '',            // 발송 멱등 키 (더블 클릭 중복 방지)
      adminIdem: '',            // 관리 발송 멱등 키
      adminConfirm: '',         // 관리 발송 확인 토큰 (서버가 발급)
      picker: false,
      pickScroll: 0,
      delArmId: '',
      delArmAt: 0,
      hoverTip: null,
      boxTo: null,
      boxTitle: null,
      boxBody: null,
      boxMoney: null,
      openedAt: 0,
      freshAt: 0
    }
  }

  function decodeMails(mailText, attText) {
    var out = []
    var byId = {}
    var lines = Mail.splitLines(mailText)
    var i
    for (i = 0; i < lines.length; i++) {
      var f = Mail.unpackRec(lines[i])
      if (f.length < 9) continue
      var m = {
        id: String(f[0]),
        fromName: String(f[1]),
        sentAt: Math.floor(Mail.numOf(f[2], 0)),
        read: String(f[3]) === '1',
        claimed: String(f[4]) === '1',
        title: String(f[5]),
        body: String(f[6]),
        money: Math.max(0, Math.floor(Mail.numOf(f[7], 0))),
        count: Math.max(0, Math.floor(Mail.numOf(f[8], 0))),
        items: []
      }
      out.push(m)
      byId[m.id] = m
    }
    var alines = Mail.splitLines(attText)
    for (i = 0; i < alines.length; i++) {
      var g2 = Mail.unpackRec(alines[i])
      if (g2.length < 8) continue
      var owner = byId[String(g2[0])]
      if (!owner) continue
      owner.items.push({
        id: String(g2[2]),
        count: Math.max(1, Math.floor(Mail.numOf(g2[3], 1))),
        comps: String(g2[4]),
        name: String(g2[5] || g2[2]),
        grade: String(g2[6]),
        enh: Math.floor(Mail.numOf(g2[7], 0))
      })
    }
    return out
  }

  function decodePeople(text) {
    var out = []
    var lines = Mail.splitLines(text)
    var i
    for (i = 0; i < lines.length; i++) {
      var f = Mail.unpackRec(lines[i])
      if (f.length < 3) continue
      var uname = String(f[1] || '')
      // 4번째 = 프로필 닉네임 (구형 서버면 없음 → 아이디로 표시)
      var nick = (f.length > 3 && String(f[3] || '')) ? String(f[3]) : uname
      out.push({
        ref: String(f[0]),
        name: uname, username: uname, nick: nick,
        label: personLabel(nick, uname),
        online: String(f[2]) === '1'
      })
    }
    return out
  }

  // 받는 사람 표시 — 프로필 닉네임이 있으면 "닉네임 (아이디)", 없거나 같으면 아이디만
  function personLabel(nick, username) {
    var u = String(username === undefined || username === null ? '' : username).trim()
    var n = String(nick === undefined || nick === null ? '' : nick).replace(/§./g, '').trim()
    if (!n) return u
    if (!u) return n
    if (n.toLowerCase() === u.toLowerCase()) return u
    return n + ' (' + u + ')'
  }

  // 관리 발송 대상 목록 — 'ref|아이디|온라인(1/0)|프로필닉네임' 줄 (UUID 는 서버가 숨긴다)
  function decodeTargets(text) {
    var out = []
    var lines = Mail.splitLines(text)
    var i
    for (i = 0; i < lines.length; i++) {
      var f = Mail.unpackRec(lines[i])
      if (f.length < 2) continue
      var uname2 = String(f[1] || '')
      var nick2 = (f.length > 3 && String(f[3] || '')) ? String(f[3]) : uname2
      out.push({
        ref: String(f[0]),
        name: uname2, username: uname2, nick: nick2,
        label: personLabel(nick2, uname2),
        online: String(f.length > 2 ? f[2] : '0') === '1'
      })
    }
    return out
  }

  function decodeInv(text) {
    var out = []
    var lines = Mail.splitLines(text)
    var i
    for (i = 0; i < lines.length && out.length < 200; i++) {
      var f = Mail.unpackRec(lines[i])
      if (f.length < 7) continue
      var slot = Math.floor(Mail.numOf(f[0], -1))
      var id = String(f[1] || '')
      // 깨진 레코드는 버린다 — 잘못된 슬롯/ID 가 고르기 창 렌더를 죽이지 않게
      if (!(slot >= 0 && slot <= 200)) continue
      if (!id || id.indexOf(':') < 0) continue
      out.push({
        slot: slot,
        id: id,
        count: Math.max(1, Math.min(999, Math.floor(Mail.numOf(f[2], 1)))),
        comps: String(f[3] || ''),
        name: String(f[4] || f[1]),
        grade: String(f[5] || ''),
        enh: Math.floor(Mail.numOf(f[6], 0))
      })
    }
    return out
  }

  function dataStr(d, key) {
    var s = ''
    try { s = String(d.getString(key) || '') } catch (e) { s = '' }
    return s
  }

  // 조각 전송된 긴 텍스트 합치기 (구형 서버의 단일 필드도 폴백으로 읽는다)
  function joinedText(d, key) {
    var n = Math.floor(dataNum(d, key + 'Parts', 0))
    if (!(n > 0)) return dataStr(d, key)
    if (n > 512) n = 512
    var parts = []
    for (var i = 0; i < n; i++) parts.push(dataStr(d, key + i))
    return parts.join('')
  }

  function dataNum(d, key, defVal) {
    var n = defVal
    try { n = Number(d.getDouble(key)) } catch (e) { n = defVal }
    if (!isFinite(n)) n = defVal
    return n
  }

  function applyState(st, d) {
    st.meName = Mail.unesc(dataStr(d, 'meName'))
    st.mailCount = Math.floor(dataNum(d, 'mailCount', 0))
    st.unread = Math.floor(dataNum(d, 'unread', 0))
    st.pending = Math.floor(dataNum(d, 'pending', 0))
    st.balance = Math.floor(dataNum(d, 'balance', -1))
    if (dataNum(d, 'lite', 0) > 0) {
      // 바뀐 게 없어 서버가 본문을 생략한 상태 — 기존 목록을 그대로 둔다
    } else {
      st.mails = decodeMails(joinedText(d, 'mails'), joinedText(d, 'atts'))
    }
    // 서버가 지금 탭에 필요 없는 섹션은 빼고 보낸다 — 그때는 기존 목록을 유지한다
    if (dataNum(d, 'secPeople', 1) > 0) st.people = decodePeople(joinedText(d, 'people'))
    if (dataNum(d, 'secInv', 1) > 0) st.inv = decodeInv(joinedText(d, 'inv'))
    var msg = Mail.unesc(dataStr(d, 'msg'))
    if (msg) {
      st.msg = msg
      st.msgAt = nowMs()
      st.msgErr = (msg.indexOf('부족') >= 0 || msg.indexOf('없') >= 0 || msg.indexOf('못') >= 0 || msg.indexOf('실패') >= 0)
    }
    var nowSrv = Math.floor(dataNum(d, 'now', 0))
    if (nowSrv > 0) st.now = nowSrv
    var sentOk = false
    try { sentOk = !!d.getBoolean('sentOk') } catch (e) { sentOk = dataNum(d, 'sentOk', 0) > 0 }
    st.sentOk = sentOk
    st.isOp = dataNum(d, 'isOp', 0) > 0
    if (dataNum(d, 'secAdmin', 1) > 0) {
      st.adminCount = Math.floor(dataNum(d, 'adminCount', 0))
      st.adminOnline = Math.floor(dataNum(d, 'adminOnline', 0))
    }
    if (dataNum(d, 'secAdmin', 1) > 0) st.adminList = decodeTargets(joinedText(d, 'adminList'))
    st.adminOk = dataNum(d, 'adminOk', 0) > 0
    // 확인 토큰은 새로 발급됐을 때만 바꾼다 (주기 새로고침이 지우지 않게)
    var confirmTok = Mail.unesc(dataStr(d, 'adminConfirm'))
    if (confirmTok) st.adminConfirm = confirmTok
    // 고른 대상 유지 — 처음 연 화면은 전원 선택, 그 뒤에는 사라진 사람만 빼고 그대로
    var keepSel = []
    var haveUuid = {}
    var si
    for (si = 0; si < st.adminList.length; si++) haveUuid[String(st.adminList[si].ref)] = 1
    if (!st.adminSelInit && st.adminList.length > 0) {
      // 처음 받은 명단은 전원 선택으로 시작한다 (예전 '전체 발송'과 같은 기본값)
      for (si = 0; si < st.adminList.length; si++) keepSel.push(String(st.adminList[si].ref))
      st.adminSel = keepSel
      st.adminSelInit = true
    } else {
      var picked = st.adminSel || []
      var seenUuid = {}
      for (si = 0; si < picked.length; si++) {
        var pu = String(picked[si])
        if (!pu || !haveUuid[pu] || seenUuid[pu]) continue
        seenUuid[pu] = 1
        keepSel.push(pu)
      }
      st.adminSel = keepSel
    }
    if (!st.isOp) st.adminSel = []
    // 고른 편지 유지
    var found = null
    var i
    for (i = 0; i < st.mails.length; i++) {
      if (st.mails[i].id === st.selId) { found = st.mails[i]; break }
    }
    if (!found && st.mails.length > 0) found = st.mails[0]
    st.selId = found ? found.id : ''
    // 첨부로 고른 칸이 사라졌으면 정리 (쓰기 · 관리 발송 둘 다)
    st.attach = keepSlotsInInv(st.attach, st.inv)
    st.adminAttach = keepSlotsInInv(st.adminAttach, st.inv)
    if (!st.isOp) st.adminAttach = []
    if (st.listScroll > Math.max(0, st.mails.length - 1)) st.listScroll = Math.max(0, st.mails.length - 1)
  }

  function keepSlotsInInv(list, inv) {
    var keep = []
    var i
    var k
    if (!list) return keep
    for (i = 0; i < list.length; i++) {
      var slot = list[i]
      var okSlot = false
      for (k = 0; k < inv.length; k++) {
        if (inv[k].slot === slot) { okSlot = true; break }
      }
      if (okSlot) keep.push(slot)
    }
    return keep
  }

  function selMail(st) {
    var i
    for (i = 0; i < st.mails.length; i++) {
      if (st.mails[i].id === st.selId) return st.mails[i]
    }
    return null
  }

  function attachRecordsFor(st, slots) {
    var out = []
    var i
    var k
    if (!slots) return out
    for (i = 0; i < slots.length; i++) {
      for (k = 0; k < st.inv.length; k++) {
        if (st.inv[k].slot === slots[i]) {
          out.push(st.inv[k])
          break
        }
      }
    }
    return out
  }

  function attachRecords(st) {
    return attachRecordsFor(st, st.attach)
  }

  // 지금 탭의 첨부 고른 칸 목록 (쓰기 탭 · 관리 발송 탭)
  function attachList(st) {
    if (st.tab === TAB.ADMIN) {
      if (!st.adminAttach) st.adminAttach = []
      return st.adminAttach
    }
    if (!st.attach) st.attach = []
    return st.attach
  }

  function attachCounts(st) {
    if (st.tab === TAB.ADMIN) {
      if (!st.adminAttachCounts) st.adminAttachCounts = {}
      return st.adminAttachCounts
    }
    if (!st.attachCounts) st.attachCounts = {}
    return st.attachCounts
  }

  function pickCount(st) {
    return (st.adminSel || []).length
  }

  function isPicked(st, ref) {
    var u = String(ref === undefined || ref === null ? '' : ref)
    if (!u) return false
    var list = st.adminSel || []
    for (var i = 0; i < list.length; i++) {
      if (String(list[i]) === u) return true
    }
    return false
  }

  function togglePick(st, ref) {
    var u = String(ref === undefined || ref === null ? '' : ref)
    if (!u) return
    if (!st.adminSel) st.adminSel = []
    st.adminSelInit = true
    for (var i = 0; i < st.adminSel.length; i++) {
      if (String(st.adminSel[i]) === u) {
        st.adminSel.splice(i, 1)
        playSfxSet('detach')
        return
      }
    }
    st.adminSel.push(u)
    playSfxSet('attach')
  }

  function pickAllTargets(st) {
    var out = []
    var list = st.adminList || []
    for (var i = 0; i < list.length; i++) out.push(String(list[i].ref))
    st.adminSel = out
    st.adminSelInit = true
  }

  function pickNoTargets(st) {
    st.adminSel = []
    st.adminSelInit = true
  }

  // 받는 대상 요약 — 전원이면 '서버 전체 11명 선택', 아니면 '선택 3명 / 전체 11명'
  function pickSummary(st) {
    var total = (st.adminList || []).length
    var n = pickCount(st)
    if (total > 0 && n >= total) return '서버 전체 ' + total + '명 선택'
    return '선택 ' + n + '명 / 전체 ' + total + '명'
  }

  // 발송 단추 글자 — 0명 '선택 0명' / 전원 '전체 발송' / 일부 '선택 발송 (N명)'
  function pickLabel(st) {
    var total = (st.adminList || []).length
    var n = pickCount(st)
    if (n <= 0) return '선택 0명'
    if (total > 0 && n >= total) return '전체 발송'
    return '선택 발송 (' + n + '명)'
  }

  // ══════════════════════════════════════════════════════════════
  // 6. 배치
  // ══════════════════════════════════════════════════════════════
  function layoutOf(sw, sh) {
    var margin = 12
    var W = clampInt(sw - margin * 2, 424, 720)
    var H = clampInt(sh - margin * 2, 236, 400)
    if (W > sw - 8) W = sw - 8
    if (H > sh - 8) H = sh - 8
    var x = Math.floor((sw - W) / 2)
    var y = Math.floor((sh - H) / 2)
    var pad = 12
    var titleH = 30
    var tabH = 22
    var footH = 22
    var tabsY = y + titleH
    var bodyY = tabsY + tabH + 4
    var bodyH = (y + H - footH - 6) - bodyY
    if (bodyH < 90) bodyH = 90
    var innerW = W - pad * 2
    var tabW = clampInt(Math.round(innerW * 0.20), 74, 104)
    var listW = clampInt(Math.round(innerW * 0.42), 148, 262)
    var detailX = x + pad + listW + 8
    var detailW = (x + W - pad) - detailX
    var rowH = 24
    var listTop = bodyY + 18
    var rows = Math.max(CFG.ROWS_MIN, Math.floor((bodyY + bodyH - 6 - listTop) / (rowH + 2)))

    var lx = detailX + 10
    var lw = detailW - 20
    var attachY = bodyY + bodyH - 52
    var moneyY = attachY + 24
    var btnY = moneyY + 18
    if (btnY + 18 > bodyY + bodyH - 4) {
      attachY = bodyY + bodyH - 74
      moneyY = attachY + 24
      btnY = moneyY + 18
    }

    var colA = listW
    var colC = clampInt(Math.round(innerW * 0.23), 104, 148)
    var colB = innerW - colA - colC - 16
    if (colB < 96) colB = 96
    var ax = x + pad
    var bx = ax + colA + 8
    var cx = bx + colB + 8
    // '아는 사람' 머리글 상자 — 첫 번째 사람 줄이 이 아래에서 시작해야 겹치지 않는다
    var peopleHead = { x: ax + 8, y: bodyY + 42, w: colA - 16, h: 10 }
    var peopleTop = bodyY + 56
    var peopleRowH = 18
    var peopleRows = Math.max(2, Math.floor((bodyY + bodyH - 6 - peopleTop) / peopleRowH))
    var slot2 = 22
    var gridW = slot2 * 2 + 6
    var gridX = cx + Math.floor((colC - gridW) / 2)
    var gridY = bodyY + 16
    var pickY = gridY + slot2 * 2 + 12
    var moneyBoxY = pickY + 30

    // 관리 발송 탭 (OP) — 쓰기와 같은 3열 뼈대(대상 / 편지지 / 선물·금액)를 쓴다
    var aChipW = Math.floor((colB - 20 - 4) / 2)
    var aFromBox = { x: bx + 10, y: bodyY + 16, w: colB - 20, h: 12 }
    var aFromServer = { x: bx + 10, y: bodyY + 33, w: aChipW, h: 12 }
    var aFromAdmin = { x: bx + 10 + aChipW + 4, y: bodyY + 33, w: colB - 20 - aChipW - 4, h: 12 }
    var aTitleBox = { x: bx + 10, y: bodyY + 61, w: colB - 20, h: 12 }
    var aBodyBox = { x: bx + 10, y: bodyY + 87, w: colB - 20, h: 12 }
    var aPrevY = bodyY + 113
    var aPreview = { x: bx + 10, y: aPrevY, w: colB - 20, h: Math.max(16, bodyH - (aPrevY - bodyY) - 8) }
    var aSelH = 12
    var aSelY = bodyY + 44
    var aSelW = Math.floor((colA - 16 - 4) / 2)
    var aSelAll = { x: ax + 8, y: aSelY, w: aSelW, h: aSelH }
    var aSelNone = { x: ax + 8 + aSelW + 4, y: aSelY, w: colA - 16 - aSelW - 4, h: aSelH }
    var aListTop = aSelY + aSelH + 4
    var aListRowH = 16
    var aListRows = Math.max(2, Math.floor((bodyY + bodyH - 6 - aListTop) / aListRowH))

    // 첨부 고르기 창 — 실제 인벤토리와 같은 9열×4행(36칸) 고정.
    // 예전엔 창 너비만큼 열이 늘어나(14열) 빈 칸이 과하게 많고 창 밖으로 넘쳐 보였다.
    // 36칸을 넘는 아이템(갑옷·보조손 등)은 휠 스크롤로 본다.
    var pickCols = 9
    var pickRows = 4
    var cell = 20
    if (sw < pickCols * cell + 40 || sh < 150) cell = 18
    var pickPad = 12
    var pickW = pickCols * cell + pickPad * 2
    var pickH = 28 + pickRows * cell + 18
    var pickX = Math.max(4, Math.floor((sw - pickW) / 2))
    var pickY2 = Math.max(4, Math.floor((sh - pickH) / 2))

    return {
      sw: sw, sh: sh,
      x: x, y: y, w: W, h: H, pad: pad,
      title: { x: x + Math.floor((W - Math.min(260, W - 150)) / 2), y: y + 2, w: Math.min(260, W - 150), h: 26 },
      close: { x: x + W - 26, y: y + 5, w: 16, h: 16 },
      tabs: [
        { id: TAB.INBOX, x: x + pad, y: tabsY, w: tabW, h: tabH },
        { id: TAB.WRITE, x: x + pad + tabW + 4, y: tabsY, w: tabW, h: tabH },
        { id: TAB.ADMIN, x: x + pad + (tabW + 4) * 2, y: tabsY, w: tabW, h: tabH }
      ],
      tabChip: { x: x + W - pad - Math.min(148, Math.round(innerW * 0.28)), y: tabsY + 3, w: Math.min(148, Math.round(innerW * 0.28)), h: 16 },
      bodyY: bodyY, bodyH: bodyH,
      list: { x: x + pad, y: bodyY, w: listW, h: bodyH },
      listHeadY: bodyY + 5,
      listTop: listTop, rowH: rowH, rows: rows,
      listScroll: { x: x + pad + listW - 5, y: listTop, w: 3, h: Math.max(8, rows * (rowH + 2) - 2) },
      detail: { x: detailX, y: bodyY, w: detailW, h: bodyH },
      lx: lx, lw: lw,
      dStamp: { x: detailX + detailW - 34, y: bodyY + 6, w: 24, h: 30 },
      dSeal: { x: detailX + detailW - 26, y: bodyY + bodyH - 40, w: 18, h: 18 },
      dBodyTop: bodyY + 54,
      dBodyBottom: attachY - 4,
      attachY: attachY,
      dSlots: [
        { x: lx, y: attachY, w: slot2, h: slot2 },
        { x: lx + slot2 + 3, y: attachY, w: slot2, h: slot2 },
        { x: lx + (slot2 + 3) * 2, y: attachY, w: slot2, h: slot2 },
        { x: lx + (slot2 + 3) * 3, y: attachY, w: slot2, h: slot2 }
      ],
      dMoney: { x: lx, y: moneyY, w: Math.max(70, lw - 2), h: 14 },
      dClaim: { x: lx, y: btnY, w: 78, h: 18 },
      dDelete: { x: lx + 84, y: btnY, w: 50, h: 18 },
      dInfo: { x: detailX + detailW - 34, y: attachY, w: 26, h: slot2 },
      footY: y + H - footH + 2,
      claimAll: { x: x + pad, y: y + H - footH + 2, w: 112, h: 16 },
      balance: { x: x + W - pad - 138, y: y + H - footH + 2, w: 138, h: 16 },
      msgArea: { x: x + pad + 118, y: y + H - footH + 4, w: W - pad * 2 - 118 - 142, h: 14 },
      // 쓰기 탭
      ax: ax, bx: bx, cx: cx, colA: colA, colB: colB, colC: colC,
      wRecipPanel: { x: ax, y: bodyY, w: colA, h: bodyH },
      wToBox: { x: ax + 6, y: bodyY + 18, w: colA - 12, h: 14 },
      wPeopleHead: peopleHead,
      wPeopleTop: peopleTop, wPeopleRowH: peopleRowH, wPeopleRows: peopleRows,
      wPeople: { x: ax + 4, y: peopleTop, w: colA - 8, h: peopleRows * peopleRowH },
      // 관리 발송 탭 (OP 전용)
      aFromLabelY: bodyY + 5,
      aFromBox: aFromBox,
      aFromServer: aFromServer,
      aFromAdmin: aFromAdmin,
      aTitleLabelY: bodyY + 49,
      aTitleBox: aTitleBox,
      aBodyLabelY: bodyY + 76,
      aBodyBox: aBodyBox,
      aPrevLabelY: bodyY + 102,
      aPreview: aPreview,
      aListTop: aListTop, aListRowH: aListRowH, aListRows: aListRows,
      aSelY: aSelY, aSelAll: aSelAll, aSelNone: aSelNone,
      aList: { x: ax + 4, y: aListTop, w: colA - 8, h: aListRows * aListRowH },
      aNote1Y: moneyBoxY + 19,
      aNote2Y: moneyBoxY + 29,
      aSend: { x: cx + 6, y: bodyY + bodyH - 22, w: colC - 12, h: 20 },
      wLetter: { x: bx, y: bodyY, w: colB, h: bodyH },
      wTitleBox: { x: bx + 10, y: bodyY + 22, w: colB - 20, h: 14 },
      wBodyBox: { x: bx + 10, y: bodyY + 52, w: colB - 20, h: 14 },
      wPreview: { x: bx + 10, y: bodyY + 84, w: colB - 20, h: Math.max(20, bodyH - 98) },
      wAttachPanel: { x: cx, y: bodyY, w: colC, h: bodyH },
      wSlots: [
        { x: gridX, y: gridY, w: slot2, h: slot2 },
        { x: gridX + slot2 + 6, y: gridY, w: slot2, h: slot2 },
        { x: gridX, y: gridY + slot2 + 6, w: slot2, h: slot2 },
        { x: gridX + slot2 + 6, y: gridY + slot2 + 6, w: slot2, h: slot2 }
      ],
      wPick: { x: cx + 6, y: pickY, w: colC - 12, h: 16 },
      wMoneyLabelY: pickY + 17,
      wMoneyBox: { x: cx + 6, y: moneyBoxY, w: colC - 12, h: 14 },
      wFeeY: moneyBoxY + 19,
      wNoteY: moneyBoxY + 31,
      wEnvelope: { x: cx + Math.round((colC - Math.min(colC - 24, 92)) / 2), y: moneyBoxY + 46, w: Math.min(colC - 24, 92), h: Math.round(Math.min(colC - 24, 92) * 0.66) },
      wSend: { x: cx + 6, y: bodyY + bodyH - 22, w: colC - 12, h: 20 },
      // 아이템 고르기 창
      picker: {
        x: pickX, y: pickY2, w: pickW, h: pickH,
        close: { x: pickX + pickW - 20, y: pickY2 + 5, w: 14, h: 14 },
        cols: pickCols, rows: pickRows, cell: cell,
        gridX: pickX + pickPad, gridY: pickY2 + 28,
        gridW: pickCols * cell, gridH: pickRows * cell
      }
    }
  }

  // ══════════════════════════════════════════════════════════════
  // 7. 작은 그림 (텍스처 없을 때도 같은 모양이 나오게)
  // ══════════════════════════════════════════════════════════════
  function drawSeal(g, x, y, s, alpha) {
    if (blitTex(g, 'seal', x, y, s, s)) return
    var cx = x + s / 2
    var cy = y + s / 2
    var r = s / 2
    fillRect(g, cx - r, cy - r * 0.7, s, s * 0.7, C.waxDk)
    fillRect(g, cx - r * 0.7, cy - r, s * 0.7, s, C.wax)
    fillRect(g, cx - r * 0.35, cy - r * 0.35, s * 0.35, s * 0.35, C.waxHi)
  }

  // 수령 완료 도장 — 첨부를 받은 우편에만 찍힌다 (미수령엔 없음)
  function drawClaimStamp(g, font, x, y, s) {
    if (!g || !(s > 0) || !isFinite(x) || !isFinite(y)) return
    if (blitTex(g, 'claimStamp', x, y, s, s)) return
    // 텍스처가 없을 때 폴백: 붉은 이중 원 + 수령 글자
    var cx = x + s / 2
    var cy = y + s / 2
    var r = s / 2
    fillRect(g, cx - r, cy - 1, s, 2, C.wax)
    fillRect(g, cx - 1, cy - r, 2, s, C.wax)
    box(g, x + 2, y + 2, s - 4, s - 4, C.wax)
    if (s >= 20) drawCenter(g, font, '수령', cx, cy - 4, C.wax, false)
  }

  function drawEnvelope(g, x, y, w, h, open) {
    if (blitTex(g, 'envelope', x, y, w, h)) return
    bevel(g, x, y, w, h, C.paperHi, C.paperDk, C.line)
    if (open) {
      fillRect(g, x + 2, y + 2, w - 4, 1, C.line)
      fillRect(g, x + Math.round(w * 0.15), y + 3, Math.round(w * 0.7), 1, C.line)
    } else {
      fillRect(g, x + 2, y + 2, w - 4, 1, C.line)
      fillRect(g, x + 2, y + h / 2, w - 4, 1, C.line)
    }
  }

  function drawCoin(g, x, y, s) {
    if (blitTex(g, 'coin', x, y, s, s)) return
    fillRect(g, x + s * 0.15, y + s * 0.15, s * 0.7, s * 0.7, C.gold)
    fillRect(g, x + s * 0.3, y + s * 0.3, s * 0.4, s * 0.4, (0xFFB7A98F | 0))
  }

  function drawWaxDot(g, x, y, s) {
    if (blitTex(g, 'badgeNew', x, y, s, s)) return
    fillRect(g, x + 1, y + 1, s - 2, s - 2, C.wax)
    fillRect(g, x + 2, y + 2, s - 4, s - 4, C.waxHi)
  }

  function drawGiftBadge(g, x, y, s) {
    if (blitTex(g, 'badgeGift', x, y, s, s)) return
    fillRect(g, x + 1, y + s * 0.35, s - 2, s * 0.6, C.brass)
    fillRect(g, x + s * 0.42, y + 1, s * 0.16, s - 2, (0xFFE6DCC8 | 0))
  }

  // 단추 — 텍스처(9슬라이스) 우선, 없으면 코드 베벨
  function drawButton(g, font, r, label, kind, enabled, hovered) {
    var name = 'btnGold'
    if (kind === 'green') name = 'btnGreen'
    else if (kind === 'red') name = 'btnRed'
    else if (kind === 'off') name = 'btnOff'
    var drew = false
    if (!enabled) drew = blitNine(g, 'btnOff', r.x, r.y, r.w, r.h, 96, 10)
    else drew = blitNine(g, name, r.x, r.y, r.w, r.h, 96, 10)
    if (!drew) {
      var top = enabled ? (kind === 'green' ? (0xFFEEF0E2 | 0) : (kind === 'red' ? (0xFFD8CDB8 | 0) : (0xFFE6DCC8 | 0))) : (0xFFCFC2AA | 0)
      var bot = enabled ? (kind === 'green' ? (0xFFB9C4A4 | 0) : (kind === 'red' ? (0xFFA97150 | 0) : (0xFFB7A98F | 0))) : (0xFFA99B84 | 0)
      bevel(g, r.x, r.y, r.w, r.h, top, bot, enabled ? C.goldLo : C.gray)
    }
    if (hovered && enabled) {
      fillRect(g, r.x + 1, r.y + 1, r.w - 2, 1, (0x50D1C7BC | 0))
      fillRect(g, r.x + 1, r.y + r.h - 2, r.w - 2, 1, (0x30000000 | 0))
    }
    var col = enabled ? C.goldHi : C.gray
    if (kind === 'green' && enabled) col = C.greenHi
    if (kind === 'red' && enabled) col = C.redHi
    drawCenter(g, font, fitText(font, label, r.w - 8), r.x + r.w / 2, r.y + Math.round((r.h - 8) / 2), col, false)
  }

  // 작은 표찰 (보낸 사람 빠른 선택 등)
  function drawChip(g, font, r, label, on, hovered) {
    var drew = blitNine(g, 'chip', r.x, r.y, r.w, r.h, NINE.chip, 6)
    if (!drew) {
      fillRect(g, r.x, r.y, r.w, r.h, on ? (0xCCB28C32 | 0) : (0xB3E6DCC8 | 0))
      box(g, r.x, r.y, r.w, r.h, on ? C.gold : C.goldLo)
    }
    if (hovered) fillRect(g, r.x + 1, r.y + 1, r.w - 2, 1, (0x40D1C7BC | 0))
    drawCenter(g, font, fitText(font, label, r.w - 6), r.x + r.w / 2, r.y + Math.round((r.h - 8) / 2), on ? C.goldHi : C.gray, false)
  }

  // ══════════════════════════════════════════════════════════════
  // 8. 화면
  // ══════════════════════════════════════════════════════════════
  var activeMail = null
  var lastClosedAt = 0

  function sendAct(payload) {
    var msg = payload || {}
    try {
      if (!msg.tab && activeMail && activeMail.__mailState) msg.tab = activeMail.__mailState.tab
    } catch (eTab) {}
    try {
      if (mc.player) mc.player.sendData(CH.ACT, msg)
    } catch (e) {}
  }

  function newReqId(prefix) {
    return prefix + nowMs() + '-' + Mail.hashStr(String(Math.random()) + '|' + nowMs()).substring(0, 8)
  }

  function openMailScreen(st) {
    var scr = null

    function closeScreen() {
      lastClosedAt = nowMs()
      try { mc.setScreen(null) } catch (e) {}
    }

    function switchTab(st2, tab) {
      if (!tab || st2.tab === tab) return
      st2.tab = tab
      st2.picker = false
      playSfxSet('tab')
      syncBoxes(st2, scr)
      sendAct({ act: ACT.REFRESH })
    }

    function syncBoxes(st2, screen) {
      var boxes = [st2.boxTo, st2.boxTitle, st2.boxBody, st2.boxMoney]
      var i
      for (i = 0; i < boxes.length; i++) {
        var b = boxes[i]
        if (!b) continue
        var show = (st2.tab === TAB.WRITE) && !st2.picker
        try { b.setVisible(show) } catch (e) {}
        if (!show) {
          try { if (typeof b.setFocused === 'function') b.setFocused(false) } catch (e2a) {}
          try { if (screen && screen.getFocused && screen.getFocused() === b) screen.setFocused(null) } catch (e2) {}
        }
      }
      var aboxes = [st2.boxAdminFrom, st2.boxAdminTitle, st2.boxAdminBody, st2.boxAdminMoney]
      var showAdmin = (st2.tab === TAB.ADMIN) && !st2.picker && !!st2.isOp
      for (i = 0; i < aboxes.length; i++) {
        var ab = aboxes[i]
        if (!ab) continue
        try { ab.setVisible(showAdmin) } catch (e3) {}
        if (!showAdmin) {
          try { if (typeof ab.setFocused === 'function') ab.setFocused(false) } catch (e4a) {}
          try { if (screen && screen.getFocused && screen.getFocused() === ab) screen.setFocused(null) } catch (e4) {}
        }
      }
    }

    function pickSelection(st2, slot) {
      slot = Math.floor(Number(slot))
      if (!isFinite(slot) || slot < 0 || slot > 200) return
      if (!st2.inv) st2.inv = []
      var list = attachList(st2)
      if (!list) return
      var counts = attachCounts(st2)
      var it = null
      var i
      for (i = 0; i < st2.inv.length; i++) if (st2.inv[i].slot === slot) { it = st2.inv[i]; break }
      var max = it ? Math.max(1, Math.floor(Number(it.count) || 1)) : 1
      var chosenAt = -1
      for (i = 0; i < list.length; i++) if (list[i] === slot) chosenAt = i
      if (max <= 1) {
        if (chosenAt >= 0) { list.splice(chosenAt, 1); delete counts[slot]; playSfxSet('detach'); return }
        if (list.length >= CFG.MAX_ATTACH) {
          st2.msg = '첨부는 ' + CFG.MAX_ATTACH + '칸까지입니다.'
          st2.msgAt = nowMs(); st2.msgErr = true; playSfxSet('error'); return
        }
        list.push(slot); counts[slot] = 1; playSfxSet('attach'); return
      }
      // 개수 고르기 창 — 누른 아이템의 개수를 정한다
      if (chosenAt < 0 && list.length >= CFG.MAX_ATTACH) {
        st2.msg = '첨부는 ' + CFG.MAX_ATTACH + '칸까지입니다.'
        st2.msgAt = nowMs(); st2.msgErr = true; playSfxSet('error'); return
      }
      var cur = chosenAt >= 0 ? Math.floor(Number(counts[slot]) || max) : max
      st2.countPick = { slot: slot, max: max, cur: Math.max(1, Math.min(max, cur)), wasChosen: chosenAt >= 0, name: it ? String(it.name || it.id || '') : '' }
      playSfxSet('click')
    }

    function countPickAction(st2, kind, amount) {
      var cp = st2.countPick
      if (!cp) return
      var list = attachList(st2)
      var counts = attachCounts(st2)
      if (kind === 'countadj') {
        cp.cur = Math.max(1, Math.min(cp.max, cp.cur + Math.floor(Number(amount) || 0)))
        playSfxSet('click'); return
      }
      if (kind === 'countall') { cp.cur = cp.max; playSfxSet('click'); return }
      if (kind === 'countcancel') { st2.countPick = null; playSfxSet('click'); return }
      if (kind === 'countremove') {
        for (var i = 0; i < list.length; i++) if (list[i] === cp.slot) list.splice(i, 1)
        delete counts[cp.slot]
        st2.countPick = null; playSfxSet('detach'); return
      }
      if (kind === 'countok') {
        var found = false
        for (var j = 0; j < list.length; j++) if (list[j] === cp.slot) found = true
        if (!found) list.push(cp.slot)
        counts[cp.slot] = Math.max(1, Math.min(cp.max, cp.cur))
        st2.countPick = null; playSfxSet('attach'); return
      }
    }

    function doSend(st2) {
      var to = Mail.trimStr(st2.boxTo ? String(st2.boxTo.getValue() || '') : st2.toText)
      var title = Mail.trimStr(st2.boxTitle ? String(st2.boxTitle.getValue() || '') : st2.titleText)
      var body = String(st2.boxBody ? String(st2.boxBody.getValue() || '') : st2.bodyText)
      var rawMoney = String(st2.boxMoney ? String(st2.boxMoney.getValue() || '') : st2.moneyText)
      var money = Mail.parseMoney(rawMoney)
      if (!to) {
        st2.msg = '받는 사람 닉네임을 적어 주세요.'
        st2.msgAt = nowMs()
        st2.msgErr = true
        playSfxSet('error')
        return
      }
      if (!title) {
        st2.msg = '제목을 적어 주세요.'
        st2.msgAt = nowMs()
        st2.msgErr = true
        playSfxSet('error')
        return
      }
      if (money < 0) {
        st2.msg = '송금액은 숫자로 적어 주세요.'
        st2.msgAt = nowMs()
        st2.msgErr = true
        playSfxSet('error')
        return
      }
      if (money > 0 && st2.balance >= 0 && st2.balance < money) {
        st2.msg = '잔액이 부족합니다. (보유 ' + Mail.fmtMoney(st2.balance) + '원)'
        st2.msgAt = nowMs()
        st2.msgErr = true
        playSfxSet('error')
        return
      }
      var slots = []
      var i
      for (i = 0; i < st2.attach.length; i++) {
        var ac = Math.floor(Number((st2.attachCounts || {})[st2.attach[i]]) || 0)
        slots.push(ac > 0 ? (st2.attach[i] + ':' + ac) : st2.attach[i])
      }
      st2.msg = '보내는 중…'
      st2.msgAt = nowMs()
      st2.msgErr = false
      playSfxSet('send')
      if (!st2.sendReqId) st2.sendReqId = newReqId('s')
      sendAct({
        act: ACT.SEND,
        to: to,
        toRef: (st2.toRef && st2.toRefName === to) ? st2.toRef : '',
        title: title,
        body: body,
        money: money,
        slots: slots.join(','),
        reqId: st2.sendReqId
      })
    }

    function doAdminSend(st2) {
      if (!st2.isOp) {
        st2.msg = '관리자(OP) 전용입니다.'
        st2.msgAt = nowMs()
        st2.msgErr = true
        playSfxSet('error')
        return
      }
      var from = Mail.trimStr(st2.boxAdminFrom ? String(st2.boxAdminFrom.getValue() || '') : st2.adminFromText)
      if (!from) from = '서버'
      var title = Mail.trimStr(st2.boxAdminTitle ? String(st2.boxAdminTitle.getValue() || '') : st2.adminTitleText)
      var body = String(st2.boxAdminBody ? String(st2.boxAdminBody.getValue() || '') : st2.adminBodyText)
      var rawMoney = String(st2.boxAdminMoney ? String(st2.boxAdminMoney.getValue() || '') : st2.adminMoneyText)
      var money = Mail.parseMoney(rawMoney)
      var picked = pickCount(st2)
      if (picked <= 0) {
        st2.msg = '받는 사람을 한 명 이상 골라 주세요.'
        st2.msgAt = nowMs()
        st2.msgErr = true
        playSfxSet('error')
        return
      }
      if (!title) {
        st2.msg = '제목을 적어 주세요.'
        st2.msgAt = nowMs()
        st2.msgErr = true
        playSfxSet('error')
        return
      }
      if (money < 0) {
        st2.msg = '동봉 금액은 숫자로 적어 주세요.'
        st2.msgAt = nowMs()
        st2.msgErr = true
        playSfxSet('error')
        return
      }
      var slots = []
      var i
      var list = attachList(st2)
      var counts2 = attachCounts(st2)
      for (i = 0; i < list.length; i++) {
        var ac2 = Math.floor(Number(counts2[list[i]]) || 0)
        slots.push(ac2 > 0 ? (list[i] + ':' + ac2) : list[i])
      }
      // 전원을 골랐으면 '*' (서버 전체), 아니면 고른 사람 UUID 만
      var allPicked = (st2.adminList.length > 0 && picked >= st2.adminList.length)
      var who = allPicked ? Mail.PICK_ALL : Mail.joinPicks(st2.adminSel)
      st2.msg = (allPicked ? '전체 발송 중…' : '선택 발송 중… (' + picked + '명)')
      st2.msgAt = nowMs()
      st2.msgErr = false
      playSfxSet('send')
      if (!st2.adminIdem) st2.adminIdem = newReqId('a')
      sendAct({
        act: ACT.ADMIN_SEND,
        from: from,
        title: title,
        body: body,
        money: money,
        slots: slots.join(','),
        targets: who,
        idem: st2.adminIdem,
        confirm: st2.adminConfirm || ''
      })
    }

    function openPicker(st2, on) {
      try {
        if (!st2.inv) st2.inv = []
        st2.picker = !!on
        if (on) {
          st2.pickScroll = 0
          playSfxSet('click')
          // 고르기 창이 뜨면 입력칸 포커스를 확실히 놓는다
          // (위젯 목록에 없는 박스가 포커스를 쥐고 있으면 클릭/키 처리가 꼬인다)
          try { if (scr && typeof scr.setFocused === 'function') scr.setFocused(null) } catch (eF) {}
        }
        syncBoxes(st2, scr)
      } catch (e) {
        try { console.error('[우편함] 고르기 창 열기 오류: ' + e) } catch (eLog) {}
        st2.picker = false
      }
    }

    scr = new JavaAdapter(McScreen, {
      init() {
        this.super$init()
        var L = layoutOf(this.width, this.height)
        var st2 = st
        var boxTo = new McEditBox(this.font, L.wToBox.x, L.wToBox.y, L.wToBox.w, L.wToBox.h, Text.of('받는 사람'))
        try { boxTo.setMaxLength(CFG.NAME_MAX) } catch (e1) {}
        try { boxTo.setValue(String(st2.toText || '')) } catch (e2) {}
        try { boxTo.setBordered(false) } catch (e3) {}
        try { boxTo.setTextColor((0xFF453D33 | 0)) } catch (e4) {}
        try { boxTo.setTextShadow(false) } catch (e4s) {}
        // addRenderableWidget 금지: 직접 그리기와 겹쳐 글자가 두 겹이 된다 (포커스는 클릭에서 수동 지정)
        st2.boxTo = boxTo

        var boxTitle = new McEditBox(this.font, L.wTitleBox.x, L.wTitleBox.y, L.wTitleBox.w, L.wTitleBox.h, Text.of('제목'))
        try { boxTitle.setMaxLength(CFG.MAX_TITLE) } catch (e6) {}
        try { boxTitle.setValue(String(st2.titleText || '')) } catch (e7) {}
        try { boxTitle.setBordered(false) } catch (e8) {}
        try { boxTitle.setTextColor((0xFF453D33 | 0)) } catch (e9) {}
        try { boxTitle.setTextShadow(false) } catch (e9s) {}
        // addRenderableWidget 금지: 직접 그리기와 겹쳐 글자가 두 겹이 된다 (포커스는 클릭에서 수동 지정)
        st2.boxTitle = boxTitle

        var boxBody = new McEditBox(this.font, L.wBodyBox.x, L.wBodyBox.y, L.wBodyBox.w, L.wBodyBox.h, Text.of('내용'))
        try { boxBody.setMaxLength(CFG.MAX_BODY) } catch (e11) {}
        try { boxBody.setValue(String(st2.bodyText || '')) } catch (e12) {}
        try { boxBody.setBordered(false) } catch (e13) {}
        try { boxBody.setTextColor((0xFF453D33 | 0)) } catch (e14) {}
        try { boxBody.setTextShadow(false) } catch (e14s) {}
        // addRenderableWidget 금지: 직접 그리기와 겹쳐 글자가 두 겹이 된다 (포커스는 클릭에서 수동 지정)
        st2.boxBody = boxBody

        var boxMoney = new McEditBox(this.font, L.wMoneyBox.x, L.wMoneyBox.y, L.wMoneyBox.w, L.wMoneyBox.h, Text.of('송금액'))
        try { boxMoney.setMaxLength(12) } catch (e16) {}
        try { boxMoney.setValue(String(st2.moneyText || '0')) } catch (e17) {}
        try { boxMoney.setBordered(false) } catch (e18) {}
        try { boxMoney.setTextColor((0xFF453D33 | 0)) } catch (e19) {}
        try { boxMoney.setTextShadow(false) } catch (e19s) {}
        // addRenderableWidget 금지: 직접 그리기와 겹쳐 글자가 두 겹이 된다 (포커스는 클릭에서 수동 지정)
        st2.boxMoney = boxMoney

        // (OP) 관리 발송 탭 입력칸
        var boxAdminFrom = new McEditBox(this.font, L.aFromBox.x, L.aFromBox.y, L.aFromBox.w, L.aFromBox.h, Text.of('보낸 사람'))
        try { boxAdminFrom.setMaxLength(CFG.NAME_MAX) } catch (e21) {}
        try { boxAdminFrom.setValue(String(st2.adminFromText || '서버')) } catch (e22) {}
        try { boxAdminFrom.setBordered(false) } catch (e23) {}
        try { boxAdminFrom.setTextColor((0xFF453D33 | 0)) } catch (e24) {}
        try { boxAdminFrom.setTextShadow(false) } catch (e24s) {}
        // addRenderableWidget 금지: 직접 그리기와 겹쳐 글자가 두 겹이 된다 (포커스는 클릭에서 수동 지정)
        st2.boxAdminFrom = boxAdminFrom

        var boxAdminTitle = new McEditBox(this.font, L.aTitleBox.x, L.aTitleBox.y, L.aTitleBox.w, L.aTitleBox.h, Text.of('제목'))
        try { boxAdminTitle.setMaxLength(CFG.MAX_TITLE) } catch (e26) {}
        try { boxAdminTitle.setValue(String(st2.adminTitleText || '')) } catch (e27) {}
        try { boxAdminTitle.setBordered(false) } catch (e28) {}
        try { boxAdminTitle.setTextColor((0xFF453D33 | 0)) } catch (e29) {}
        try { boxAdminTitle.setTextShadow(false) } catch (e29s) {}
        // addRenderableWidget 금지: 직접 그리기와 겹쳐 글자가 두 겹이 된다 (포커스는 클릭에서 수동 지정)
        st2.boxAdminTitle = boxAdminTitle

        var boxAdminBody = new McEditBox(this.font, L.aBodyBox.x, L.aBodyBox.y, L.aBodyBox.w, L.aBodyBox.h, Text.of('내용'))
        try { boxAdminBody.setMaxLength(CFG.MAX_BODY) } catch (e31) {}
        try { boxAdminBody.setValue(String(st2.adminBodyText || '')) } catch (e32) {}
        try { boxAdminBody.setBordered(false) } catch (e33) {}
        try { boxAdminBody.setTextColor((0xFF453D33 | 0)) } catch (e34) {}
        try { boxAdminBody.setTextShadow(false) } catch (e34s) {}
        // addRenderableWidget 금지: 직접 그리기와 겹쳐 글자가 두 겹이 된다 (포커스는 클릭에서 수동 지정)
        st2.boxAdminBody = boxAdminBody

        var boxAdminMoney = new McEditBox(this.font, L.wMoneyBox.x, L.wMoneyBox.y, L.wMoneyBox.w, L.wMoneyBox.h, Text.of('동봉 금액'))
        try { boxAdminMoney.setMaxLength(12) } catch (e36) {}
        try { boxAdminMoney.setValue(String(st2.adminMoneyText || '0')) } catch (e37) {}
        try { boxAdminMoney.setBordered(false) } catch (e38) {}
        try { boxAdminMoney.setTextColor((0xFF453D33 | 0)) } catch (e39) {}
        try { boxAdminMoney.setTextShadow(false) } catch (e39s) {}
        // addRenderableWidget 금지: 직접 그리기와 겹쳐 글자가 두 겹이 된다 (포커스는 클릭에서 수동 지정)
        st2.boxAdminMoney = boxAdminMoney

        syncBoxes(st2, this)
      },

      renderBackground(g, mx, my, partialTick) {},

      render(g, mx, my, partialTick) {
        var st2 = st
        st2.hoverTip = null
        var clicks = []
        try {
          this.super$renderBackground(g, mx, my, partialTick)
          drawAll(g, this, st2, mx, my, partialTick, clicks)
        } catch (e) {
          console.error('[우편함] 그리기 오류: ' + e)
        }
        this.__clicks = clicks
      },

      mouseClicked(mx, my, button) {
       try {
        var st2 = st
        var L = layoutOf(this.width, this.height)
        if (button !== 0) return this.super$mouseClicked(mx, my, button)
        // 입력칸은 위젯 목록에 없으므로(직접 그리기와 이중 표시 방지) 포커스를 수동 지정한다
        var boxes = [st2.boxTo, st2.boxTitle, st2.boxBody, st2.boxMoney]
        if (st2.tab === TAB.ADMIN) boxes = [st2.boxAdminFrom, st2.boxAdminTitle, st2.boxAdminBody, st2.boxAdminMoney]
        var b = null
        var i
        if (!st2.picker && (st2.tab === TAB.WRITE || (st2.tab === TAB.ADMIN && st2.isOp))) {
          for (i = 0; i < boxes.length; i++) {
            b = boxes[i]
            if (!b) continue
            try {
              if (b.visible !== false && b.isMouseOver(mx, my)) {
                try { this.setFocused(b) } catch (eFoc) {}
                try { b.mouseClicked(mx, my, button) } catch (eClk) {}
                return true
              }
            } catch (e0) {}
          }
        }
        var list = this.__clicks
        if (list) {
          for (i = list.length - 1; i >= 0; i--) {
            var a = list[i]
            if (!hit(mx, my, a.x, a.y, a.w, a.h)) continue
            if (a.kind === 'tab') { switchTab(st2, a.tab); return true }
            if (a.kind === 'close') { playSfxSet('click'); closeScreen(); return true }
            if (a.kind === 'row') {
              st2.selId = String(a.id)
              var m = selMail(st2)
              if (m && !m.read) sendAct({ act: ACT.READ, mailId: m.id })
              playSfxSet('click')
              return true
            }
            if (a.kind === 'claim') {
              var mm = selMail(st2)
              if (mm && !mm.claimed) {
                playSfxSet('click')
                sendAct({ act: ACT.CLAIM, mailId: mm.id })
              } else {
                playSfxSet('error')
              }
              return true
            }
            if (a.kind === 'delete') {
              var md = selMail(st2)
              if (md) {
                var now = nowMs()
                var armed = (st2.delArmId === md.id) && (now - st2.delArmAt) < 3000
                if (armed) {
                  playSfxSet('remove')
                  sendAct({ act: ACT.DELETE, mailId: md.id, confirm: 1 })
                  st2.delArmId = ''
                } else {
                  st2.delArmId = md.id
                  st2.delArmAt = now
                  st2.msg = '한 번 더 누르면 이 편지가 삭제됩니다.'
                  st2.msgAt = now
                  st2.msgErr = true
                  playSfxSet('click')
                }
              }
              return true
            }
            if (a.kind === 'claimall') {
              playSfxSet('click')
              sendAct({ act: ACT.CLAIM_ALL })
              return true
            }
            if (a.kind === 'send') { doSend(st2); return true }
            if (a.kind === 'adminsend') { doAdminSend(st2); return true }
            if (a.kind === 'adminselall') { pickAllTargets(st2); playSfxSet('click'); return true }
            if (a.kind === 'adminselnone') { pickNoTargets(st2); playSfxSet('click'); return true }
            if (a.kind === 'admintarget') { togglePick(st2, a.ref); return true }
            if (a.kind === 'adminfrom') {
              var fromLabel = (a.label === 'admin') ? '관리자' : '서버'
              if (st2.boxAdminFrom) {
                try { st2.boxAdminFrom.setValue(fromLabel) } catch (eAF) {}
              }
              st2.adminFromText = fromLabel
              playSfxSet('click')
              return true
            }
            if (a.kind === 'countadj' || a.kind === 'countok' || a.kind === 'countcancel' || a.kind === 'countremove' || a.kind === 'countall') { countPickAction(st2, a.kind, a.amount); return true }
            if (a.kind === 'countblock') { return true }
            if (a.kind === 'pickopen') { openPicker(st2, true); return true }
            if (a.kind === 'pickclose') { openPicker(st2, false); return true }
            if (a.kind === 'pickblock') { return true }
            if (a.kind === 'wslot') { pickSelection(st2, a.slot); return true }
            if (a.kind === 'invslot') {
              pickSelection(st2, a.slot)
              return true
            }
            if (a.kind === 'person') {
              if (st2.boxTo) {
                try { st2.boxTo.setValue(String(a.name)) } catch (eP) {}
              }
              st2.toText = String(a.name)
              st2.toRef = String(a.ref || '')
              st2.toRefName = String(a.name)
              playSfxSet('click')
              return true
            }
            if (a.kind === 'moneyadd') {
              var cur = Mail.parseMoney(st2.boxMoney ? String(st2.boxMoney.getValue() || '') : st2.moneyText)
              if (cur < 0) cur = 0
              var next = cur + Math.floor(Number(a.amount) || 0)
              if (next < 0) next = 0
              if (next > CFG.MAX_MONEY) next = CFG.MAX_MONEY
              if (st2.boxMoney) {
                try { st2.boxMoney.setValue(String(next)) } catch (eM) {}
              }
              st2.moneyText = String(next)
              playSfxSet('click')
              return true
            }
            return true
          }
        }
        try { this.setFocused(null) } catch (eF) {}
        return this.super$mouseClicked(mx, my, button)
       } catch (eClick) {
        // 클릭 핸들러 예외는 그대로 게임 크래시가 된다 — 여기서 끊는다
        try { console.error('[우편함] 클릭 오류: ' + eClick) } catch (eLog) {}
        return true
       }
      },

      mouseScrolled(mx, my, sx, sy) {
       try {
        var st2 = st
        var L = layoutOf(this.width, this.height)
        if (st2.picker) {
          // 개수 선택 창이 떠 있는 동안에는 뒤쪽 가방 스크롤이 움직이지 않게 막는다
          if (st2.countPick) return true
          var maxPick = Math.max(0, st2.inv.length - L.picker.cols * L.picker.rows)
          st2.pickScroll = clampInt(st2.pickScroll - (sy < 0 ? 1 : -1) * L.picker.cols, 0, maxPick)
          return true
        }
        if (st2.tab === TAB.INBOX) {
          if (!hit(mx, my, L.list.x, L.list.y, L.list.w, L.list.h)) return false
          var maxScroll = Math.max(0, st2.mails.length - L.rows)
          st2.listScroll = clampInt(st2.listScroll - (sy < 0 ? 1 : -1), 0, maxScroll)
          return true
        }
        if (st2.tab === TAB.WRITE) {
          if (hit(mx, my, L.wPeople.x, L.wPeople.y, L.wPeople.w, L.wPeople.h)) {
            var maxP = Math.max(0, st2.people.length - L.wPeopleRows)
            st2.peopleScroll = clampInt(st2.peopleScroll - (sy < 0 ? 1 : -1), 0, maxP)
            return true
          }
        }
        if (st2.tab === TAB.ADMIN) {
          if (hit(mx, my, L.aList.x, L.aList.y, L.aList.w, L.aList.h)) {
            var maxA = Math.max(0, st2.adminList.length - L.aListRows)
            st2.adminScroll = clampInt(st2.adminScroll - (sy < 0 ? 1 : -1), 0, maxA)
            return true
          }
        }
        return false
       } catch (eScroll) {
        try { console.error('[우편함] 스크롤 오류: ' + eScroll) } catch (eLog) {}
        return true
       }
      },

      keyPressed(keyCode, scanCode, modifiers) {
       try {
        var st2 = st
        if (keyCode === 256) {
          if (st2.picker) {
            if (st2.countPick) { st2.countPick = null; playSfxSet('click'); return true }
            openPicker(st2, false); return true
          }
          if (st2.delArmId) { st2.delArmId = ''; return true }
          playSfxSet('click')
          closeScreen()
          return true
        }
        if (keyCode === 258) {
          if (st2.isOp) {
            var nextTab = TAB.INBOX
            if (st2.tab === TAB.INBOX) nextTab = TAB.WRITE
            else if (st2.tab === TAB.WRITE) nextTab = TAB.ADMIN
            switchTab(st2, nextTab)
          } else {
            switchTab(st2, st2.tab === TAB.INBOX ? TAB.WRITE : TAB.INBOX)
          }
          return true
        }
        return this.super$keyPressed(keyCode, scanCode, modifiers)
       } catch (eKey) {
        try { console.error('[우편함] 키 오류: ' + eKey) } catch (eLog) {}
        return true
       }
      },

      charTyped(ch, modifiers) {
        try { return this.super$charTyped(ch, modifiers) } catch (eChar) {
          try { console.error('[우편함] 문자 입력 오류: ' + eChar) } catch (eLog) {}
          return true
        }
      },

      isPauseScreen() { return false }
    }, Text.of('우편함'))

    try { scr.__mailState = st } catch (eS) {}
    try { scr.__mailSync = function () { syncBoxes(st, scr) } } catch (eS2) {}
    return scr
  }

  // ══════════════════════════════════════════════════════════════
  // 9. 그리기 — 전체
  // ══════════════════════════════════════════════════════════════
  function drawAll(g, screen, st, mx, my, pt, clicks) {
    var font = screen.font
    var L = layoutOf(screen.width, screen.height)

    // 배경
    fillRect(g, 0, 0, screen.width, screen.height, C.dim)
    fillRect(g, 0, 0, screen.width, Math.max(1, Math.round(screen.height * 0.16)), C.dim2)
    fillRect(g, 0, screen.height - Math.max(1, Math.round(screen.height * 0.16)), screen.width, Math.round(screen.height * 0.16), C.dim2)

    // 창
    if (!blitTex(g, 'shadow', L.x - 6, L.y - 5, L.w + 12, L.h + 12)) {
      fillRect(g, L.x - 5, L.y + 3, L.w + 10, L.h + 6, C.shadow)
    }
    var winOk = blitNine(g, 'window', L.x, L.y, L.w, L.h, NINE.window, 28)
    if (!winOk) {
      vgrad(g, L.x, L.y, L.w, L.h, (0xFFA88341 | 0), (0xFF956B23 | 0)) // 외곽은 오래된 양피지, 안쪽 패널만 밝게
      box(g, L.x, L.y, L.w, L.h, C.goldLo)
      box(g, L.x + 2, L.y + 2, L.w - 4, L.h - 4, (0x99A8842C | 0))
      box(g, L.x + 3, L.y + 3, L.w - 6, L.h - 6, C.leatherDk)
    }

    // 제목 판
    var titleOk = blitTex(g, 'title', L.title.x, L.title.y, L.title.w, L.title.h)
    if (!titleOk) {
      bevel(g, L.title.x, L.title.y, L.title.w, L.title.h, (0xFFE6DCC8 | 0), (0xFFB29B66 | 0), C.goldLo)
    }
    drawCenter(g, font, '우  편  함', L.x + L.w / 2, L.title.y + 9, C.goldHi, false)

    // 닫기
    var closeHov = hit(mx, my, L.close.x, L.close.y, L.close.w, L.close.h)
    if (!blitTex(g, 'close', L.close.x, L.close.y, L.close.w, L.close.h)) {
      bevel(g, L.close.x, L.close.y, L.close.w, L.close.h, closeHov ? (0xFFB28C32 | 0) : (0xFFE6DCC8 | 0), (0xFFB7A98F | 0), C.goldLo)
      drawCenter(g, font, 'X', L.close.x + L.close.w / 2, L.close.y + 4, C.redHi, false)
    }
    clicks.push({ x: L.close.x, y: L.close.y, w: L.close.w, h: L.close.h, kind: 'close' })

    // 탭
    var i
    for (i = 0; i < L.tabs.length; i++) {
      var t = L.tabs[i]
      // 관리 발송 탭은 OP에게만 보인다
      if (t.id === TAB.ADMIN && !st.isOp) continue
      var on = (st.tab === t.id)
      var hov = hit(mx, my, t.x, t.y, t.w, t.h)
      var nm = on ? 'tabOn' : 'tabOff'
      var drew = blitNine(g, nm, t.x, t.y, t.w, t.h, NINE.tabOn, 8)
      if (!drew) {
        bevel(g, t.x, t.y, t.w, t.h, on ? (0xFFB79B54 | 0) : (0xFFB4A378 | 0), on ? (0xFFA47A20 | 0) : (0xFFA08753 | 0), on ? C.gold : C.goldLo)
      }
      if (hov && !on) fillRect(g, t.x + 1, t.y + 1, t.w - 2, 1, (0x40D1C7BC | 0))
      var label = '우편 쓰기'
      if (t.id === TAB.INBOX) label = '받은 우편함'
      else if (t.id === TAB.ADMIN) label = '관리 발송'
      drawCenter(g, font, fitText(font, label, t.w - 8), t.x + t.w / 2, t.y + Math.round((t.h - 8) / 2), on ? C.goldHi : C.gray, false)
      clicks.push({ x: t.x, y: t.y, w: t.w, h: t.h, kind: 'tab', tab: t.id })
    }

    // 탭 오른쪽 표찰 — 읽지 않은 우편 · 보관 수
    var chipOk = blitNine(g, 'chip', L.tabChip.x, L.tabChip.y, L.tabChip.w, L.tabChip.h, NINE.chip, 6)
    if (!chipOk) {
      fillRect(g, L.tabChip.x, L.tabChip.y, L.tabChip.w, L.tabChip.h, (0xB3E6DCC8 | 0))
      box(g, L.tabChip.x, L.tabChip.y, L.tabChip.w, L.tabChip.h, C.goldLo)
    }
    var chipText = '읽지 않음 ' + st.unread + '통 / ' + st.mailCount + '통'
    drawCenter(g, font, fitText(font, chipText, L.tabChip.w - 10), L.tabChip.x + L.tabChip.w / 2, L.tabChip.y + 4,
      st.unread > 0 ? C.goldHi : C.gray, false)
    if (st.unread > 0) drawWaxDot(g, L.tabChip.x + 3, L.tabChip.y + Math.round(L.tabChip.h / 2) - 4, 8)

    if (st.tab === TAB.INBOX) drawInbox(g, font, L, st, mx, my, clicks)
    else if (st.tab === TAB.WRITE) drawWrite(g, font, L, st, mx, my, clicks)
    else if (st.tab === TAB.ADMIN && st.isOp) drawAdmin(g, font, L, st, mx, my, clicks)
    else drawInbox(g, font, L, st, mx, my, clicks)

    // 아래줄
    if (st.tab === TAB.INBOX) {
      var ca = L.claimAll
      drawButton(g, font, ca, '첨부 모두 받기', 'gold', true, hit(mx, my, ca.x, ca.y, ca.w, ca.h))
      clicks.push({ x: ca.x, y: ca.y, w: ca.w, h: ca.h, kind: 'claimall' })
    }

    // 안내 문구
    var msg = st.msg
    if (msg && (nowMs() - st.msgAt) < 6000) {
      var col = st.msgErr ? C.redHi : C.greenHi
      drawStr(g, font, fitText(font, msg, L.msgArea.w), L.msgArea.x, L.msgArea.y, col, false)
    } else {
      var hint = 'TAB 탭 전환 · ESC 닫기'
      if (st.tab === TAB.ADMIN && st.isOp) hint = '전체 ' + st.adminList.length + '명 중 ' + pickCount(st) + '명 선택 · OP 전용'
      drawStr(g, font, fitText(font, hint, L.msgArea.w), L.msgArea.x, L.msgArea.y, C.inkFaint, false)
    }

    // 보유 금액
    var bal = L.balance
    var bOk = blitNine(g, 'chip', bal.x, bal.y, bal.w, bal.h, NINE.chip, 6)
    if (!bOk) {
      fillRect(g, bal.x, bal.y, bal.w, bal.h, (0xB3E6DCC8 | 0))
      box(g, bal.x, bal.y, bal.w, bal.h, C.goldLo)
    }
    var balText = (st.balance < 0) ? '계좌 없음' : (Mail.fmtMoney(st.balance) + '원')
    // 코인+금액을 한 덩어리로 붙여 바 가운데에 — 코인 왼쪽 끝/금액 오른쪽 끝으로 벌리면 멀어 보인다
    var balGroupW = 10 + 4 + strW(font, balText)
    var balGroupX = Math.round(bal.x + Math.max(4, (bal.w - balGroupW) / 2))
    drawCoin(g, balGroupX, bal.y + Math.round((bal.h - 10) / 2), 10)
    drawStr(g, font, balText, balGroupX + 14, bal.y + 4, C.goldHi, false)

    // 입력칸은 화면이 직접 그린다 (편지지 위)
    if (st.tab === TAB.WRITE && !st.picker) {
      drawWidgetAt(g, st.boxTo, mx, my, pt, 0)
      drawWidgetAt(g, st.boxTitle, mx, my, pt, 0)
      drawWidgetAt(g, st.boxBody, mx, my, pt, 0)
      drawWidgetAt(g, st.boxMoney, mx, my, pt, 0)
    } else if (st.tab === TAB.ADMIN && st.isOp && !st.picker) {
      drawWidgetAt(g, st.boxAdminFrom, mx, my, pt, 0)
      drawWidgetAt(g, st.boxAdminTitle, mx, my, pt, 0)
      drawWidgetAt(g, st.boxAdminBody, mx, my, pt, 0)
      drawWidgetAt(g, st.boxAdminMoney, mx, my, pt, 0)
    }

    if (st.picker) drawPicker(g, font, L, st, mx, my, clicks)

    // 개수 선택 모달이 떠 있으면 뒤쪽 아이템 툴팁은 띄우지 않는다 (호버 관통 방지)
    if (st.countPick) st.hoverTip = null
    if (st.hoverTip) drawTooltip(g, font, mx, my, screen.width, screen.height, st.hoverTip, pt)
  }

  // 판 뒤 옅은 그림자
  function shadowRect(g, x, y, w, h) {
    fillRect(g, x + 2, y + 3, w, h, (0x30000000 | 0))
    fillRect(g, x + 1, y + 1, w, h, (0x1C000000 | 0))
  }

  // 좁은 상자에 편지지 느낌의 입력칸 바탕
  function drawField(g, r, focused) {
    fillRect(g, r.x - 2, r.y - 2, r.w + 4, r.h + 4, focused ? C.paperHi : C.paper)
    box(g, r.x - 2, r.y - 2, r.w + 4, r.h + 4, focused ? C.gold : C.line)
    fillRect(g, r.x - 2, r.y + r.h + 1, r.w + 4, 1, C.paperDk)
  }

  // ══════════════════════════════════════════════════════════════
  // 10. 받은 우편함
  // ══════════════════════════════════════════════════════════════
  function drawInbox(g, font, L, st, mx, my, clicks) {
    var i
    var k

    // 목록 판
    var list = L.list
    shadowRect(g, list.x, list.y, list.w, list.h)
    var panelOk = blitNine(g, 'panel', list.x, list.y, list.w, list.h, NINE.panel, 10)
    if (!panelOk) {
      vgrad(g, list.x, list.y, list.w, list.h, (0xFFD8CDB8 | 0), (0xFFC4B59A | 0))
      box(g, list.x, list.y, list.w, list.h, C.goldLo)
    }
    drawStr(g, font, '받은 편지', list.x + 9, L.listHeadY, C.goldHi, false)
    drawRight(g, font, st.mailCount + '통', list.x + list.w - 10, L.listHeadY, C.gray, false)
    fillRect(g, list.x + 8, L.listHeadY + 11, list.w - 16, 1, (0x668A7F6C | 0))

    if (st.mails.length === 0) {
      drawEnvelope(g, list.x + Math.round(list.w / 2) - 22, list.y + Math.round(list.h / 2) - 26, 44, 30, false)
      drawCenter(g, font, '받은 편지가 없습니다', list.x + list.w / 2, list.y + Math.round(list.h / 2) + 10, C.gray, false)
    }

    var maxScroll = Math.max(0, st.mails.length - L.rows)
    if (st.listScroll > maxScroll) st.listScroll = maxScroll
    for (i = 0; i < L.rows; i++) {
      var idx = i + st.listScroll
      if (idx >= mailCountOf(st)) break
      var m = st.mails[idx]
      var ry = L.listTop + i * (L.rowH + 2)
      var rx = list.x + 4
      var rw = list.w - 12
      var selected = (m.id === st.selId)
      var hov = hit(mx, my, rx, ry, rw, L.rowH)
      var rowOk = blitNine(g, selected ? 'rowSel' : 'row', rx, ry, rw, L.rowH, NINE.row, 7)
      if (!rowOk) {
        bevel(g, rx, ry, rw, L.rowH,
          selected ? (0xFFD8CDB8 | 0) : (hov ? (0xFFE6DCC8 | 0) : (0xFFE6DCC8 | 0)),
          selected ? (0xFFA98028 | 0) : (0xFFB19864 | 0), selected ? C.gold : (0x668A7F6C | 0))
      }
      // 새 우편 점
      if (!m.read) drawWaxDot(g, rx + 4, ry + 4, 7)
      drawStr(g, font, fitText(font, m.fromName, rw - 74), rx + (m.read ? 8 : 14), ry + 3, m.read ? C.gray : C.goldHi, false)
      drawRight(g, font, Mail.fmtAgo(m.sentAt, st.now), rx + rw - 6, ry + 3, C.gray, false)
      drawStr(g, font, fitText(font, m.title, rw - 44), rx + (m.read ? 8 : 14), ry + 13, m.read ? C.inkFaint : C.inkSoft, false)
      if (m.items.length > 0 || m.money > 0) {
        if (m.claimed) {
          drawClaimStamp(g, font, rx + rw - 25, ry + 1, 22)
        } else {
          drawGiftBadge(g, rx + rw - 20, ry + 12, 9)
        }
      }
      clicks.push({ x: rx, y: ry, w: rw, h: L.rowH, kind: 'row', id: m.id })
    }

    // 스크롤 손잡이
    if (st.mails.length > L.rows) {
      var sb = L.listScroll
      fillRect(g, sb.x, sb.y, sb.w, sb.h, (0x408A7F6C | 0))
      var trackH = sb.h
      var thumbH = Math.max(10, Math.round(trackH * L.rows / Math.max(1, st.mails.length)))
      var t = maxScroll > 0 ? (st.listScroll / maxScroll) : 0
      var thumbY = sb.y + Math.round((trackH - thumbH) * t)
      if (!blitTex(g, 'scroll', sb.x - 1, thumbY, sb.w + 2, thumbH)) {
        fillRect(g, sb.x - 1, thumbY, sb.w + 2, thumbH, C.brass)
      }
    }

    // 상세 — 편지지
    var d = L.detail
    shadowRect(g, d.x, d.y, d.w, d.h)
    var paperOk = blitNine(g, 'letter', d.x, d.y, d.w, d.h, NINE.letter, 14)
    if (!paperOk) {
      vgrad(g, d.x, d.y, d.w, d.h, C.paperHi, C.paperDk)
      box(g, d.x, d.y, d.w, d.h, C.line)
      box(g, d.x + 2, d.y + 2, d.w - 4, d.h - 4, (0x408A7F6C | 0))
    }
    var m2 = selMail(st)
    if (!m2) {
      drawEnvelope(g, d.x + Math.round(d.w / 2) - 26, d.y + Math.round(d.h / 2) - 34, 52, 36, true)
      drawCenter(g, font, '편지를 고르면 여기에 보입니다', d.x + d.w / 2, d.y + Math.round(d.h / 2) + 8, C.inkSoft, false)
      return
    }

    // 상단 — 보낸 사람 · 날짜
    drawStr(g, font, '보낸 사람', L.lx, d.y + 8, C.inkFaint, false)
    drawStr(g, font, fitText(font, m2.fromName, L.lw - 60), L.lx + 46, d.y + 8, C.ink, false)
    drawStr(g, font, Mail.fmtDate(m2.sentAt), L.lx, d.y + 19, C.inkFaint, false)
    // 우표
    if (!blitTex(g, 'stamp', L.dStamp.x, L.dStamp.y, L.dStamp.w, L.dStamp.h)) {
      fillRect(g, L.dStamp.x, L.dStamp.y, L.dStamp.w, L.dStamp.h, (0x26A02A1E | 0))
      box(g, L.dStamp.x, L.dStamp.y, L.dStamp.w, L.dStamp.h, C.waxDk)
      drawSeal(g, L.dStamp.x + 4, L.dStamp.y + 8, L.dStamp.w - 8)
    }

    // 제목
    drawStr(g, font, fitText(font, m2.title, L.lw - 6), L.lx, d.y + 33, C.ink, false)
    fillRect(g, L.lx, d.y + 44, L.lw, 1, (0x508A7F6C | 0))

    // 본문 (옅은 괘선 위에)
    var bodyTop = L.dBodyTop
    var bodyBottom = L.dBodyBottom
    var lineH = 10
    var ruleY = bodyTop + 8
    while (ruleY < bodyBottom - 2) {
      fillRect(g, L.lx, ruleY, L.lw, 1, (0x1C8A7F6C | 0))
      ruleY += lineH
    }
    if (m2.body) {
      var lines = Mail.wrapText(m2.body, L.lw, function (s) { return strW(font, s) })
      var maxLines = Math.max(1, Math.floor((bodyBottom - bodyTop) / lineH))
      for (i = 0; i < lines.length && i < maxLines; i++) {
        drawStr(g, font, String(lines[i]), L.lx, bodyTop + i * lineH, C.inkSoft, false)
      }
      if (lines.length > maxLines) {
        drawStr(g, font, '…', L.lx, bodyTop + maxLines * lineH, C.inkFaint, false)
      }
    } else {
      drawStr(g, font, '(내용 없음)', L.lx, bodyTop, C.inkFaint, false)
    }

    // 첨부 칸 4
    drawStr(g, font, '첨부', L.lx, L.attachY - 10, C.inkFaint, false)
    for (i = 0; i < 4; i++) {
      var s = L.dSlots[i]
      var it = m2.items[i]
      var slotHov = hit(mx, my, s.x, s.y, s.w, s.h)
      var okTex = blitTex(g, (it && slotHov) ? 'slotSel' : 'slot', s.x, s.y, s.w, s.h)
      if (!okTex) {
        fillRect(g, s.x, s.y, s.w, s.h, C.slotBg)
        box(g, s.x, s.y, s.w, s.h, it ? C.goldLo : C.slotEdge)
      }
      if (it) {
        drawItemAt(g, it, s.x + s.w / 2, s.y + s.h / 2 - 1, 1)
        if (it.count > 1) drawCount(g, font, it.count, s.x + s.w - 1, s.y + s.h - 9)
        if (slotHov) st.hoverTip = tooltipFor(it)
      }
    }
    // 첨부 요약
    var summary = ''
    if (m2.items.length > 0) {
      summary = displayName(m2.items[0]) + (m2.items.length > 1 ? ' 외 ' + (m2.items.length - 1) + '종' : '')
    }
    drawStr(g, font, fitText(font, summary, L.lw - 96), L.lx + 98, L.attachY + 4, C.inkSoft, false)

    // 금액
    var mny = L.dMoney
    if (m2.money > 0) {
      var mOk = blitNine(g, 'chip', mny.x, mny.y, mny.w, mny.h, NINE.chip, 6)
      if (!mOk) {
        fillRect(g, mny.x, mny.y, mny.w, mny.h, (0x308A7F6C | 0))
        box(g, mny.x, mny.y, mny.w, mny.h, C.line)
      }
      drawCoin(g, mny.x + 3, mny.y + 2, 10)
      drawStr(g, font, Mail.fmtMoney(m2.money) + '원', mny.x + 16, mny.y + 3, m2.claimed ? C.inkFaint : C.ink, false)
    } else {
      drawStr(g, font, '동봉된 금액 없음', mny.x, mny.y + 3, C.inkFaint, false)
    }

    // 단추 — 수령 / 삭제
    var canClaim = !m2.claimed && (m2.items.length > 0 || m2.money > 0)
    var claimLabel = m2.claimed ? '수령 완료' : (canClaim ? '수령하기' : '수령하기')
    drawButton(g, font, L.dClaim, claimLabel, 'green', canClaim, hit(mx, my, L.dClaim.x, L.dClaim.y, L.dClaim.w, L.dClaim.h))
    if (canClaim) clicks.push({ x: L.dClaim.x, y: L.dClaim.y, w: L.dClaim.w, h: L.dClaim.h, kind: 'claim' })
    var armed = (st.delArmId === m2.id)
    drawButton(g, font, L.dDelete, armed ? '정말?' : '삭제', 'red', true, hit(mx, my, L.dDelete.x, L.dDelete.y, L.dDelete.w, L.dDelete.h))
    clicks.push({ x: L.dDelete.x, y: L.dDelete.y, w: L.dDelete.w, h: L.dDelete.h, kind: 'delete' })

    // 수령 완료 도장 — 받은 우편에만 편지지 오른쪽 아래에 찍힌다
    if (m2.claimed && (m2.items.length > 0 || m2.money > 0)) {
      drawClaimStamp(g, font, d.x + d.w - 66, L.dBodyBottom - 54, 54)
    }

    // 왼쪽 위 봉인 도장 (편지지 머리)
    drawSeal(g, d.x + 1, d.y + 5, 8, 1)
  }

  // st.mails 길이 (그리기 편하게)
  function mailCountOf(st) {
    return st.mails ? st.mails.length : 0
  }

  function tooltipFor(it) {
    if (!it) return null
    var key = String(it.id || '') + '' + String(it.comps || '') + '' +
      String(it.grade || '') + '' + (it.enh || 0)
    var base = tipCache[key]
    if (!base) {
      base = []
      var st = null
      try { st = stackFor(it) } catch (eSt) { st = null }
      var name = displayName(it)
      base.push({ text: name, color: mixColor(Mail.gradeColorHi(it.grade), C.ink, 0.45) })
      var gname = Mail.gradeName(it.grade)
      if (gname || it.enh > 0) {
        var gtxt = (gname || '') + (it.enh > 0 ? ((gname ? ' · ' : '') + '강화 +' + it.enh) : '')
        var bonus = enhBonusText(it.id, it.enh)
        if (bonus) gtxt += ' (' + bonus + ')'
        base.push({ text: gtxt, color: mixColor(Mail.gradeColor(it.grade), C.ink, 0.35) })
      }
      appendRealTipLines(base, realTipLines(st), Mail.enchantLines(it.comps || ''), name)
      appendDurabilityLine(base, it, st)
      if (Object.keys(tipCache).length > 300) tipCache = {}
      tipCache[key] = base
    }
    var lines = base.slice()
    if (it.count > 1) lines.push({ text: '수량 ' + it.count + '개', color: C.inkSoft })
    return { lines: lines }
  }

  // ══════════════════════════════════════════════════════════════
  // 11. 우편 쓰기
  // ══════════════════════════════════════════════════════════════
  function drawWrite(g, font, L, st, mx, my, clicks) {
    var i
    var k

    // ── 받는 사람 ─────────────────────────────────────────────
    var rp = L.wRecipPanel
    shadowRect(g, rp.x, rp.y, rp.w, rp.h)
    var pOk = blitNine(g, 'panel', rp.x, rp.y, rp.w, rp.h, NINE.panel, 10)
    if (!pOk) {
      vgrad(g, rp.x, rp.y, rp.w, rp.h, (0xFFD8CDB8 | 0), (0xFFC4B59A | 0))
      box(g, rp.x, rp.y, rp.w, rp.h, C.goldLo)
    }
    drawStr(g, font, '받는 사람', rp.x + 8, rp.y + 4, C.goldHi, false)
    drawField(g, L.wToBox, false)
    fillRect(g, rp.x + 8, rp.y + 38, rp.w - 16, 1, (0x668A7F6C | 0))
    drawStr(g, font, '아는 사람', rp.x + 8, rp.y + 42, C.gray, false)

    for (i = 0; i < L.wPeopleRows; i++) {
      var idx = i + st.peopleScroll
      if (idx >= st.people.length) break
      var p = st.people[idx]
      var ry = L.wPeopleTop + i * L.wPeopleRowH
      var rx = L.wPeople.x
      var rw = L.wPeople.w
      var hov = hit(mx, my, rx, ry, rw, L.wPeopleRowH - 1)
      if (hov) {
        fillRect(g, rx, ry, rw, L.wPeopleRowH - 1, (0x33A8842C | 0))
      }
      if (p.online) {
        fillRect(g, rx + 3, ry + 5, 5, 5, C.green)
        fillRect(g, rx + 4, ry + 6, 3, 3, (0xFFAFF0C8 | 0))
      } else {
        fillRect(g, rx + 3, ry + 5, 5, 5, C.grayDk)
      }
      drawStr(g, font, fitText(font, p.label || p.name, rw - 16), rx + 12, ry + 3, p.online ? C.ink : C.inkFaint, false)
      clicks.push({ x: rx, y: ry, w: rw, h: L.wPeopleRowH - 1, kind: 'person', name: p.label || p.name, ref: p.ref })
    }
    if (st.people.length === 0) {
      drawStr(g, font, '함께 접속한 사람이 없습니다', rp.x + 8, L.wPeopleTop + 4, C.inkFaint, false)
    }

    // ── 편지지 (제목·내용·미리보기) ───────────────────────────
    var lt = L.wLetter
    shadowRect(g, lt.x, lt.y, lt.w, lt.h)
    var lOk = blitNine(g, 'letter', lt.x, lt.y, lt.w, lt.h, NINE.letter, 12)
    if (!lOk) {
      vgrad(g, lt.x, lt.y, lt.w, lt.h, C.paperHi, C.paperDk)
      box(g, lt.x, lt.y, lt.w, lt.h, C.line)
    }
    drawStr(g, font, '제목', lt.x + 10, lt.y + 8, C.inkFaint, false)
    drawField(g, L.wTitleBox, false)
    drawStr(g, font, '내용', lt.x + 10, lt.y + 39, C.inkFaint, false)
    drawStr(g, font, '편지지 미리보기', lt.x + 10, lt.y + 69, C.inkFaint, false)
    drawField(g, L.wBodyBox, false)
    fillRect(g, lt.x + 10, lt.y + 79, lt.w - 20, 1, (0x388A7F6C | 0))

    // 미리보기 — 입력한 내용이 편지지에 어떻게 보일지
    var pv = L.wPreview
    var pvRule = pv.y + 8
    while (pvRule < pv.y + pv.h - 2) {
      fillRect(g, pv.x, pvRule, pv.w, 1, (0x1C8A7F6C | 0))
      pvRule += 10
    }
    var textVal = ''
    try { textVal = st.boxBody ? String(st.boxBody.getValue() || '') : st.bodyText } catch (eP) { textVal = '' }
    if (textVal) {
      var lines = Mail.wrapText(textVal, pv.w, function (s) { return strW(font, s) })
      var maxLines = Math.max(1, Math.floor(pv.h / 10))
      for (i = 0; i < lines.length && i < maxLines; i++) {
        drawStr(g, font, String(lines[i]), pv.x, pv.y + i * 10, C.inkSoft, false)
      }
    } else {
      drawStr(g, font, '여기에 쓴 내용이 편지지로 보입니다.', pv.x, pv.y, C.inkFaint, false)
      drawStr(g, font, '받는 사람을 고르고 제목을 적어 보세요.', pv.x, pv.y + 11, C.inkFaint, false)
    }
    // 봉인
    drawSeal(g, lt.x + lt.w - 26, lt.y + lt.h - 30, 20, 1)

    // ── 첨부 · 송금 · 발송 ────────────────────────────────────
    var ap = L.wAttachPanel
    shadowRect(g, ap.x, ap.y, ap.w, ap.h)
    var aOk = blitNine(g, 'panel', ap.x, ap.y, ap.w, ap.h, NINE.panel, 10)
    if (!aOk) {
      vgrad(g, ap.x, ap.y, ap.w, ap.h, (0xFFD8CDB8 | 0), (0xFFC4B59A | 0))
      box(g, ap.x, ap.y, ap.w, ap.h, C.goldLo)
    }
    drawStr(g, font, '첨부 ' + st.attach.length + '/' + CFG.MAX_ATTACH, ap.x + 7, ap.y + 4, C.goldHi, false)
    var recs = attachRecords(st)
    for (i = 0; i < 4; i++) {
      var s = L.wSlots[i]
      var it = recs[i]
      var hov = hit(mx, my, s.x, s.y, s.w, s.h)
      var okT = blitTex(g, (it && hov) ? 'slotSel' : 'slot', s.x, s.y, s.w, s.h)
      if (!okT) {
        fillRect(g, s.x, s.y, s.w, s.h, C.slotBg)
        box(g, s.x, s.y, s.w, s.h, it ? C.goldLo : C.slotEdge)
      }
      if (it) {
        drawItemAt(g, it, s.x + s.w / 2, s.y + s.h / 2 - 1, 1)
        if (it.count > 1) drawCount(g, font, it.count, s.x + s.w - 1, s.y + s.h - 9)
        if (hov) st.hoverTip = tooltipFor(it)
        clicks.push({ x: s.x, y: s.y, w: s.w, h: s.h, kind: 'wslot', slot: it.slot })
      }
    }
    var pk = L.wPick
    drawButton(g, font, pk, '가방에서 고르기', 'gold', true, hit(mx, my, pk.x, pk.y, pk.w, pk.h))
    clicks.push({ x: pk.x, y: pk.y, w: pk.w, h: pk.h, kind: 'pickopen' })

    drawStr(g, font, '송금액', ap.x + 7, L.wMoneyLabelY + 2, C.gray, false)
    drawField(g, L.wMoneyBox, false)
    drawCoin(g, L.wMoneyBox.x + L.wMoneyBox.w - 11, L.wMoneyBox.y + 2, 10)
    drawStr(g, font, '수수료 ' + Mail.fmtMoney(CFG.FEE) + '원', ap.x + 7, L.wFeeY, C.inkFaint, false)
    drawStr(g, font, '발송하면 가방에서 빠집니다', ap.x + 7, L.wNoteY, C.inkFaint, false)
    // 봉투 — 봉인해서 보낸다는 그림 (자리가 있을 때만)
    var env = L.wEnvelope
    if (env.y + env.h < L.wSend.y - 8) {
      if (!blitTex(g, 'envelope', env.x, env.y, env.w, env.h)) {
        drawEnvelope(g, env.x, env.y, env.w, env.h, false)
      }
      drawCenter(g, font, '봉인해서 보냅니다', ap.x + ap.w / 2, env.y + env.h + 3, C.inkFaint, false)
    }

    var send = L.wSend
    drawButton(g, font, send, '발송', 'gold', true, hit(mx, my, send.x, send.y, send.w, send.h))
    clicks.push({ x: send.x, y: send.y, w: send.w, h: send.h, kind: 'send' })
  }

  // ══════════════════════════════════════════════════════════════
  // 11-b. 관리 발송 (OP 전용) — 서버 전체 선물
  //     · 받는 대상: 온라인 + 과거 접속한 모든 오프라인 유저 (몇 명인지 미리 표시)
  //     · 보낸 사람 표기(기본 서버/관리자) · 제목 · 본문 · 선물 4칸 · 동봉 금액
  //     · 가방·계좌에서 차감하지 않는다 (복제/서버 지급) — 화면에 명시
  // ══════════════════════════════════════════════════════════════
  function drawAdmin(g, font, L, st, mx, my, clicks) {
    var i

    // ── 받는 대상 ─────────────────────────────────────────────
    var rp = L.wRecipPanel
    shadowRect(g, rp.x, rp.y, rp.w, rp.h)
    var pOk = blitNine(g, 'panel', rp.x, rp.y, rp.w, rp.h, NINE.panel, 10)
    if (!pOk) {
      vgrad(g, rp.x, rp.y, rp.w, rp.h, (0xFFD8CDB8 | 0), (0xFFC4B59A | 0))
      box(g, rp.x, rp.y, rp.w, rp.h, C.goldLo)
    }
    drawStr(g, font, '받는 대상', rp.x + 8, rp.y + 4, C.goldHi, false)
    drawStr(g, font, fitText(font, pickSummary(st), rp.w - 16), rp.x + 8, rp.y + 17, C.goldHi, false)
    var offN = Math.max(0, st.adminCount - st.adminOnline)
    drawStr(g, font, fitText(font, '온라인 ' + st.adminOnline + ' · 오프라인 ' + offN, rp.w - 16), rp.x + 8, rp.y + 30, C.gray, false)
    fillRect(g, rp.x + 8, rp.y + 41, rp.w - 16, 1, (0x668A7F6C | 0))

    // ── 전체 선택 / 선택 해제 ─────────────────────────────────
    var allOn = (st.adminList.length > 0 && pickCount(st) >= st.adminList.length)
    drawChip(g, font, L.aSelAll, '전체 선택', allOn, hit(mx, my, L.aSelAll.x, L.aSelAll.y, L.aSelAll.w, L.aSelAll.h))
    clicks.push({ x: L.aSelAll.x, y: L.aSelAll.y, w: L.aSelAll.w, h: L.aSelAll.h, kind: 'adminselall' })
    var noneOn = (pickCount(st) === 0)
    drawChip(g, font, L.aSelNone, '선택 해제', noneOn, hit(mx, my, L.aSelNone.x, L.aSelNone.y, L.aSelNone.w, L.aSelNone.h))
    clicks.push({ x: L.aSelNone.x, y: L.aSelNone.y, w: L.aSelNone.w, h: L.aSelNone.h, kind: 'adminselnone' })

    var maxA = Math.max(0, st.adminList.length - L.aListRows)
    if (st.adminScroll > maxA) st.adminScroll = maxA
    if (st.adminScroll < 0) st.adminScroll = 0
    for (i = 0; i < L.aListRows; i++) {
      var idx = i + st.adminScroll
      if (idx >= st.adminList.length) break
      var tg = st.adminList[idx]
      var ry = L.aListTop + i * L.aListRowH
      var rx = L.aList.x
      var rw = L.aList.w
      var picked = isPicked(st, tg.ref)
      var rowHov = hit(mx, my, rx, ry, rw, L.aListRowH - 1)
      if (picked) fillRect(g, rx, ry, rw, L.aListRowH - 1, (0x59B28C32 | 0))
      if (rowHov) fillRect(g, rx, ry, rw, L.aListRowH - 1, picked ? (0x33D1C7BC | 0) : (0x33A8842C | 0))
      if (picked) fillRect(g, rx, ry, 2, L.aListRowH - 1, C.gold)
      // 체크 상자
      var cbx = rx + 4
      var cby = ry + 3
      fillRect(g, cbx, cby, 9, 9, picked ? (0xCCB28C32 | 0) : (0xB3E6DCC8 | 0))
      box(g, cbx, cby, 9, 9, picked ? C.goldHi : C.slotEdge)
      if (picked) {
        // ✓ — 짧은 획을 이어 붙인 체크 (1px 대각선은 점처럼 보인다)
        fillRect(g, cbx + 2, cby + 4, 2, 1, C.goldHi)
        fillRect(g, cbx + 3, cby + 5, 2, 1, C.goldHi)
        fillRect(g, cbx + 4, cby + 6, 2, 1, C.goldHi)
        fillRect(g, cbx + 5, cby + 5, 2, 1, C.goldHi)
        fillRect(g, cbx + 6, cby + 4, 2, 1, C.goldHi)
        fillRect(g, cbx + 7, cby + 3, 1, 1, C.goldHi)
      }
      drawStr(g, font, fitText(font, tg.label || tg.name, rw - 34), rx + 16, ry + 3, picked ? C.ink : C.inkFaint, false)
      // 접속 중 표시
      if (tg.online) {
        fillRect(g, rx + rw - 10, ry + 6, 5, 5, C.green)
        fillRect(g, rx + rw - 9, ry + 7, 3, 3, (0xFFAFF0C8 | 0))
      } else {
        fillRect(g, rx + rw - 10, ry + 6, 5, 5, C.grayDk)
      }
      clicks.push({ x: rx, y: ry, w: rw, h: L.aListRowH - 1, kind: 'admintarget', ref: String(tg.ref) })
    }
    if (st.adminList.length === 0) {
      drawStr(g, font, '대상이 없습니다', L.aList.x + 4, L.aListTop + 4, C.inkFaint, false)
    }
    if (st.adminList.length > L.aListRows) {
      var trackH = L.aList.h
      var thumbH = Math.max(10, Math.round(trackH * L.aListRows / Math.max(1, st.adminList.length)))
      var tRatio = maxA > 0 ? (st.adminScroll / maxA) : 0
      var thumbY = L.aList.y + Math.round((trackH - thumbH) * tRatio)
      var sbx = L.aList.x + L.aList.w - 2
      if (!blitTex(g, 'scroll', sbx, thumbY, 4, thumbH)) {
        fillRect(g, sbx, thumbY, 3, thumbH, C.brass)
      }
    }

    // ── 편지지 (보낸 사람 · 제목 · 내용 · 미리보기) ──────────────
    var lt = L.wLetter
    shadowRect(g, lt.x, lt.y, lt.w, lt.h)
    var lOk = blitNine(g, 'letter', lt.x, lt.y, lt.w, lt.h, NINE.letter, 12)
    if (!lOk) {
      vgrad(g, lt.x, lt.y, lt.w, lt.h, C.paperHi, C.paperDk)
      box(g, lt.x, lt.y, lt.w, lt.h, C.line)
    }
    drawStr(g, font, '보낸 사람', lt.x + 10, L.aFromLabelY, C.inkFaint, false)
    drawField(g, L.aFromBox, false)
    var curFrom = ''
    try { curFrom = st.boxAdminFrom ? String(st.boxAdminFrom.getValue() || '') : String(st.adminFromText || '') } catch (eF) { curFrom = '' }
    var hovS = hit(mx, my, L.aFromServer.x, L.aFromServer.y, L.aFromServer.w, L.aFromServer.h)
    drawChip(g, font, L.aFromServer, '서버', curFrom === '서버', hovS)
    clicks.push({ x: L.aFromServer.x, y: L.aFromServer.y, w: L.aFromServer.w, h: L.aFromServer.h, kind: 'adminfrom', label: 'server' })
    var hovA = hit(mx, my, L.aFromAdmin.x, L.aFromAdmin.y, L.aFromAdmin.w, L.aFromAdmin.h)
    drawChip(g, font, L.aFromAdmin, '관리자', curFrom === '관리자', hovA)
    clicks.push({ x: L.aFromAdmin.x, y: L.aFromAdmin.y, w: L.aFromAdmin.w, h: L.aFromAdmin.h, kind: 'adminfrom', label: 'admin' })
    drawStr(g, font, '제목', lt.x + 10, L.aTitleLabelY, C.inkFaint, false)
    drawField(g, L.aTitleBox, false)
    drawStr(g, font, '내용', lt.x + 10, L.aBodyLabelY, C.inkFaint, false)
    drawField(g, L.aBodyBox, false)
    drawStr(g, font, '편지지 미리보기', lt.x + 10, L.aPrevLabelY, C.inkFaint, false)

    var pv = L.aPreview
    var pvRule = pv.y + 8
    while (pvRule < pv.y + pv.h - 2) {
      fillRect(g, pv.x, pvRule, pv.w, 1, (0x1C8A7F6C | 0))
      pvRule += 10
    }
    var bodyVal = ''
    try { bodyVal = st.boxAdminBody ? String(st.boxAdminBody.getValue() || '') : st.adminBodyText } catch (eB) { bodyVal = '' }
    if (bodyVal) {
      var lines = Mail.wrapText(bodyVal, pv.w, function (s) { return strW(font, s) })
      var maxLines = Math.max(1, Math.floor(pv.h / 10))
      for (i = 0; i < lines.length && i < maxLines; i++) {
        drawStr(g, font, String(lines[i]), pv.x, pv.y + i * 10, C.inkSoft, false)
      }
    } else {
      drawStr(g, font, '전체 선물 편지입니다.', pv.x, pv.y, C.inkFaint, false)
      drawStr(g, font, '가방·계좌 차감 없음', pv.x, pv.y + 11, C.inkFaint, false)
    }
    drawSeal(g, lt.x + lt.w - 26, lt.y + lt.h - 30, 20, 1)

    // ── 선물 첨부 · 동봉 금액 · 전체 발송 ─────────────────────────
    var ap = L.wAttachPanel
    shadowRect(g, ap.x, ap.y, ap.w, ap.h)
    var aOk = blitNine(g, 'panel', ap.x, ap.y, ap.w, ap.h, NINE.panel, 10)
    if (!aOk) {
      vgrad(g, ap.x, ap.y, ap.w, ap.h, (0xFFD8CDB8 | 0), (0xFFC4B59A | 0))
      box(g, ap.x, ap.y, ap.w, ap.h, C.goldLo)
    }
    drawStr(g, font, '선물 첨부 ' + st.adminAttach.length + '/' + CFG.MAX_ATTACH, ap.x + 7, ap.y + 4, C.goldHi, false)
    var recs = attachRecordsFor(st, st.adminAttach)
    for (i = 0; i < 4; i++) {
      var s = L.wSlots[i]
      var it = recs[i]
      var hov = hit(mx, my, s.x, s.y, s.w, s.h)
      var okT = blitTex(g, (it && hov) ? 'slotSel' : 'slot', s.x, s.y, s.w, s.h)
      if (!okT) {
        fillRect(g, s.x, s.y, s.w, s.h, C.slotBg)
        box(g, s.x, s.y, s.w, s.h, it ? C.goldLo : C.slotEdge)
      }
      if (it) {
        drawItemAt(g, it, s.x + s.w / 2, s.y + s.h / 2 - 1, 1)
        if (it.count > 1) drawCount(g, font, it.count, s.x + s.w - 1, s.y + s.h - 9)
        if (hov) st.hoverTip = tooltipFor(it)
        clicks.push({ x: s.x, y: s.y, w: s.w, h: s.h, kind: 'wslot', slot: it.slot })
      }
    }
    var pk = L.wPick
    drawButton(g, font, pk, '가방에서 고르기', 'gold', true, hit(mx, my, pk.x, pk.y, pk.w, pk.h))
    clicks.push({ x: pk.x, y: pk.y, w: pk.w, h: pk.h, kind: 'pickopen' })

    drawStr(g, font, '동봉 금액', ap.x + 7, L.wMoneyLabelY + 2, C.gray, false)
    drawField(g, L.wMoneyBox, false)
    drawCoin(g, L.wMoneyBox.x + L.wMoneyBox.w - 11, L.wMoneyBox.y + 2, 10)
    drawStr(g, font, fitText(font, '가방 차감 없음(복제)', ap.w - 12), ap.x + 7, L.aNote1Y, C.inkFaint, false)
    drawStr(g, font, fitText(font, '계좌 차감 없음(서버)', ap.w - 12), ap.x + 7, L.aNote2Y, C.inkFaint, false)

    var send = L.aSend
    var canSend = (pickCount(st) > 0)
    drawButton(g, font, send, pickLabel(st), canSend ? 'gold' : 'off', canSend,
      canSend && hit(mx, my, send.x, send.y, send.w, send.h))
    if (canSend) clicks.push({ x: send.x, y: send.y, w: send.w, h: send.h, kind: 'adminsend' })
  }

  // ══════════════════════════════════════════════════════════════
  // 12. 가방에서 첨부 고르기 (모달)
  // ══════════════════════════════════════════════════════════════
  function drawPicker(g, font, L, st, mx, my, clicks) {
    var P = L.picker
    // 고르기 창 전체를 맨 위 레이어(Z=400 · 깊이 검사 끔)에 그린다 — 뒤 화면 아이콘의 깊이에 가리지 않게
    var layer = beginTopLayer(g, 400)
    try {
      fillRect(g, 0, 0, L.sw, L.sh, (0x70000000 | 0))
      shadowRect(g, P.x, P.y, P.w, P.h)
      var wOk = blitNine(g, 'window', P.x, P.y, P.w, P.h, NINE.window, 16)
      if (!wOk) {
        vgrad(g, P.x, P.y, P.w, P.h, (0xFFE6DCC8 | 0), (0xFFC4B59A | 0))
        box(g, P.x, P.y, P.w, P.h, C.goldLo)
      }
      // 모달 빈 곳 클릭이 아래 화면 버튼으로 새지 않게 먼저 막는다 (칸 클릭이 뒤에 쌓여 우선)
      clicks.push({ x: P.x, y: P.y, w: P.w, h: P.h, kind: 'pickblock' })
      drawStr(g, font, '가방에서 첨부 고르기', P.x + 10, P.y + 8, C.goldHi, false)
      var adminPick = (st.tab === TAB.ADMIN)
      var pickList = attachList(st)
      drawRight(g, font, pickList.length + ' / ' + CFG.MAX_ATTACH, P.close.x - 6, P.y + 8, C.gray, false)
      if (!blitTex(g, 'close', P.close.x, P.close.y, P.close.w, P.close.h)) {
        bevel(g, P.close.x, P.close.y, P.close.w, P.close.h, (0xFFE6DCC8 | 0), (0xFFB7A98F | 0), C.goldLo)
        drawCenter(g, font, 'X', P.close.x + P.close.w / 2, P.close.y + 3, C.redHi, false)
      }
      clicks.push({ x: P.close.x, y: P.close.y, w: P.close.w, h: P.close.h, kind: 'pickclose' })

      // 그리드 바탕 — 창 안쪽에 딱 맞는 양피지 판 (9열×4행 = 인벤토리 크기)
      fillRect(g, P.gridX - 4, P.gridY - 4, P.gridW + 8, P.gridH + 8, (0x40B7A98F | 0))
      box(g, P.gridX - 4, P.gridY - 4, P.gridW + 8, P.gridH + 8, C.goldLo)

      if (!st.inv) st.inv = []
      var maxScroll = Math.max(0, st.inv.length - P.cols * P.rows)
      st.pickScroll = clampInt(st.pickScroll, 0, maxScroll)
      // 개수 선택 창이 떠 있는 동안에는 뒤쪽 가방 칸 호버/툴팁이 관통하지 않게 막는다
      var countOpen = !!st.countPick
      var i
      for (i = 0; i < P.cols * P.rows; i++) {
        var idx = i + st.pickScroll
        var cx = P.gridX + (i % P.cols) * P.cell
        var cy = P.gridY + Math.floor(i / P.cols) * P.cell
        var r = { x: cx + 1, y: cy + 1, w: P.cell - 2, h: P.cell - 2 }
        var it = (idx < st.inv.length) ? st.inv[idx] : null
        if (!it || !it.id) {
          // 빈 칸 — 어두운 구멍이 아니라 옅은 양피지 슬롯으로
          fillRect(g, r.x, r.y, r.w, r.h, (0x33B7A98F | 0))
          box(g, r.x, r.y, r.w, r.h, (0x668A7F6C | 0))
          continue
        }
        var chosen = false
        for (var q = 0; q < pickList.length; q++) {
          if (pickList[q] === it.slot) { chosen = true; break }
        }
        var hov = !countOpen && hit(mx, my, r.x, r.y, r.w, r.h)
        var okT = blitTex(g, chosen || hov ? 'slotSel' : 'slot', r.x, r.y, r.w, r.h)
        if (!okT) {
          fillRect(g, r.x, r.y, r.w, r.h, C.slotBg)
          box(g, r.x, r.y, r.w, r.h, chosen ? C.gold : C.slotEdge)
        }
        drawItemAt(g, it, r.x + r.w / 2, r.y + r.h / 2 - 1, 1)
        var showCount = chosen ? Math.floor(Number(attachCounts(st)[it.slot]) || it.count) : it.count
        if (showCount > 1 || chosen) drawCount(g, font, showCount, r.x + r.w - 1, r.y + r.h - 9)
        if (chosen) box(g, r.x, r.y, r.w, r.h, C.gold)
        if (hov) st.hoverTip = tooltipFor(it)
        clicks.push({ x: r.x, y: r.y, w: r.w, h: r.h, kind: 'invslot', slot: it.slot })
      }
      if (st.inv.length === 0) {
        drawCenter(g, font, '가방이 비어 있습니다', P.x + P.w / 2, P.gridY + Math.floor(P.gridH / 2) - 4, C.gray, false)
      }
      var pickHint = adminPick ? '아이템을 누르면 개수를 정해 선물에 담깁니다 (가방 차감 없음)' : '아이템을 누르면 개수를 정해 첨부에 담깁니다'
      if (maxScroll > 0) {
        var pageNow = Math.floor(st.pickScroll / P.cols) + 1
        var pageAll = Math.floor(maxScroll / P.cols) + 1
        pickHint += ' · 휠로 넘기기 ' + pageNow + '/' + pageAll
      }
      drawStr(g, font, fitText(font, pickHint, P.w - 20), P.x + 10, P.y + P.h - 13, C.inkFaint, false)
    } finally {
      endTopLayer(g, layer)
    }
    // 개수 선택 창은 그 위(Z=1000)에 겹쳐 띄운다
    drawCountPick(g, font, L, st, mx, my, clicks)
  }

  // 개수 고르기 창 — 아이템을 누른 뒤 개수를 정한다
  function drawCountPick(g, font, L, st, mx, my, clicks) {
    var cp = st.countPick
    if (!cp) return
    var P = L.picker
    var w = 196
    var h = 92
    var x = P.x + Math.floor((P.w - w) / 2)
    var y = P.y + Math.floor((P.h - h) / 2)
    // 가방 아이콘·고르기 창(400 · 안쪽 숫자/내구도 바 700)보다 위인 Z=1000 · 깊이 검사 끔으로 그린다
    var layer = beginTopLayer(g, 1000)
    try {
      fillRect(g, 0, 0, L.sw, L.sh, (0x55000000 | 0))
      clicks.push({ x: 0, y: 0, w: L.sw, h: L.sh, kind: 'countblock' })
      shadowRect(g, x, y, w, h)
      vgrad(g, x, y, w, h, (0xFFE6DCC8 | 0), (0xFFB29B60 | 0))
      box(g, x, y, w, h, C.goldLo)
      box(g, x + 3, y + 3, w - 6, h - 6, (0x668A7F6C | 0))
      drawCenter(g, font, fitText(font, cp.name || '아이템', w - 20), x + w / 2, y + 8, C.goldHi, false)
      drawCenter(g, font, cp.cur + ' / ' + cp.max + '개', x + w / 2, y + 24, C.ink, false)
      var btns = [
        { label: '-10', kind: 'countadj', amount: -10 }, { label: '-1', kind: 'countadj', amount: -1 },
        { label: '+1', kind: 'countadj', amount: 1 }, { label: '+10', kind: 'countadj', amount: 10 },
        { label: '전체', kind: 'countall', amount: 0 }
      ]
      var bw = 34
      var bx = x + Math.floor((w - (bw * 5 + 16)) / 2)
      for (var i = 0; i < btns.length; i++) {
        var r = { x: bx + i * (bw + 4), y: y + 40, w: bw, h: 16 }
        drawChip(g, font, r, btns[i].label, false, hit(mx, my, r.x, r.y, r.w, r.h))
        clicks.push({ x: r.x, y: r.y, w: r.w, h: r.h, kind: btns[i].kind, amount: btns[i].amount })
      }
      var okR = { x: x + w - 62, y: y + h - 24, w: 52, h: 16 }
      drawChip(g, font, okR, '확인', true, hit(mx, my, okR.x, okR.y, okR.w, okR.h))
      clicks.push({ x: okR.x, y: okR.y, w: okR.w, h: okR.h, kind: 'countok' })
      var caR = { x: okR.x - 56, y: y + h - 24, w: 52, h: 16 }
      drawChip(g, font, caR, '취소', false, hit(mx, my, caR.x, caR.y, caR.w, caR.h))
      clicks.push({ x: caR.x, y: caR.y, w: caR.w, h: caR.h, kind: 'countcancel' })
      if (cp.wasChosen) {
        var rmR = { x: x + 10, y: y + h - 24, w: 52, h: 16 }
        drawChip(g, font, rmR, '빼기', false, hit(mx, my, rmR.x, rmR.y, rmR.w, rmR.h))
        clicks.push({ x: rmR.x, y: rmR.y, w: rmR.w, h: rmR.h, kind: 'countremove' })
      }
    } finally {
      endTopLayer(g, layer)
    }
  }

  // ══════════════════════════════════════════════════════════════
  // 13. 툴팁
  // ══════════════════════════════════════════════════════════════
  function drawTooltip(g, font, mx, my, sw, sh, tip, pt) {
    if (!g || !font || !tip) return
    var lines = tip.lines
    if (!lines || lines.length === 0) return
    if (!isFinite(mx)) mx = 0
    if (!isFinite(my)) my = 0
    if (!(sw > 0)) sw = 320
    if (!(sh > 0)) sh = 240
    var i
    var maxW = 0
    var boxH = 6
    for (i = 0; i < lines.length; i++) {
      if (!lines[i]) continue
      var w = strW(font, lines[i].text)
      if (lines[i].bar !== undefined && w < 96) w = 96
      if (w > maxW) maxW = w
      boxH += lines[i].spacer ? 5 : 11
      if (lines[i].bar !== undefined) boxH += 5
    }
    var boxW = Math.min(maxW + 10, sw - 4)
    if (boxH > sh - 4) boxH = sh - 4
    var tx = mx + 8
    var ty = my - 6
    if (tx + boxW > sw - 2) tx = mx - boxW - 8
    if (ty + boxH > sh - 2) ty = sh - 2 - boxH
    if (tx < 2) tx = 2
    if (ty < 2) ty = 2
    // 아이템 아이콘·입력칸·개수 배지·모달(400/1000)보다 위에 뜨도록 Z=1500 + 깊이 검사 끔
    var layer = beginTopLayer(g, 1500)
    try {
      fillRect(g, tx - 1, ty - 1, boxW + 2, boxH + 2, (0x70000000 | 0))
      vgrad(g, tx, ty, boxW, boxH, (0xFFE6DCC8 | 0), (0xFFD8CDB8 | 0))
      box(g, tx, ty, boxW, boxH, C.goldLo)
      var ly = ty + 4
      for (i = 0; i < lines.length; i++) {
        if (!lines[i]) continue
        if (ly + 9 > ty + boxH - 2) break
        if (lines[i].spacer) { ly += 5; continue }
        drawStr(g, font, fitText(font, String(lines[i].text || ''), boxW - 10),
          tx + 5, ly, (lines[i].color | 0), false)
        ly += 11
        if (lines[i].bar !== undefined) {
          var bw = boxW - 10
          fillRect(g, tx + 5, ly - 3, bw, 3, (0xFF453D33 | 0))
          fillRect(g, tx + 5, ly - 3, Math.max(1, Math.round(bw * lines[i].bar)), 3,
            durColorOf(lines[i].bar))
          ly += 5
        }
      }
    } catch (e) {} finally {
      endTopLayer(g, layer)
    }
  }

  // ══════════════════════════════════════════════════════════════
  // 14. 패킷
  // ══════════════════════════════════════════════════════════════
  function openMail(st) {
    var scr = openMailScreen(st)
    try { mc.setScreen(scr) } catch (e) {}
    activeMail = scr
    playSfxSet('open')
  }

  NetworkEvents.dataReceived(CH.STATE, event => safe('state', () => {
    var d = event.data
    var kind = dataStr(d, 'kind')
    if (activeMail && mc.screen === activeMail) {
      var st = activeMail.__mailState
      if (!st) return
      var before = st.mailCount
      var prevMsg = st.msg
      applyState(st, d)
      if (kind === 'admin' && st.isOp) {
        // '/우편함 관리' — 관리 발송 탭으로 연다
        st.tab = TAB.ADMIN
        st.picker = false
      }
      if (!st.isOp && st.tab === TAB.ADMIN) st.tab = TAB.INBOX
      // 수령 결과에 맞는 효과음 (성공/실패)
      if (st.msg && st.msg !== prevMsg) {
        if (st.msg.indexOf('받았습니다') >= 0) playSfxSet('receive')
        else if (st.msg.indexOf('부족') >= 0 || st.msg.indexOf('못') >= 0 || st.msg.indexOf('없') >= 0) playSfxSet('error')
      }
      if (st.adminOk) {
        st.adminOk = false
        st.adminIdem = ''
        st.adminConfirm = ''
        // 전체 발송 성공 — 보낸 사람 표기는 남기고 나머지 입력을 비운다 (관리 탭 유지)
        st.adminAttach = []
        st.adminAttachCounts = {}
        st.countPick = null
        st.adminMoneyText = '0'
        st.adminTitleText = ''
        st.adminBodyText = ''
        if (st.boxAdminTitle) { try { st.boxAdminTitle.setValue('') } catch (eAT) {} }
        if (st.boxAdminBody) { try { st.boxAdminBody.setValue('') } catch (eAB) {} }
        if (st.boxAdminMoney) { try { st.boxAdminMoney.setValue('0') } catch (eAM) {} }
        st.picker = false
        playSfxSet('send')
      }
      if (st.sentOk) {
        st.sentOk = false
        st.sendReqId = ''
        st.toRef = ''
        st.toRefName = ''
        // 보낸 편지는 받은함에서 확인하도록
        st.attach = []
        st.attachCounts = {}
        st.countPick = null
        st.moneyText = '0'
        st.titleText = ''
        st.bodyText = ''
        if (st.boxTitle) { try { st.boxTitle.setValue('') } catch (eT) {} }
        if (st.boxBody) { try { st.boxBody.setValue('') } catch (eB) {} }
        if (st.boxMoney) { try { st.boxMoney.setValue('0') } catch (eM) {} }
        st.tab = TAB.INBOX
        st.picker = false
        st.selId = st.mails.length > 0 ? st.mails[0].id : ''   // 목록은 최신순
        playSfxSet('send')
      }
      if (st.mailCount > before && before > 0) playSfxSet('newmail')
      if (activeMail.__mailSync) { try { activeMail.__mailSync() } catch (eSync) {} }
      return
    }
    if (kind === 'end') return
    // 방금 ESC로 닫았으면 늦게 도착한 상태 패킷으로 다시 열지 않는다
    if ((nowMs() - lastClosedAt) < 900) return
    var st2 = newState()
    applyState(st2, d)
    st2.openedAt = nowMs()
    st2.sentOk = false
    st2.adminOk = false
    if (kind === 'admin' && st2.isOp) st2.tab = TAB.ADMIN
    openMail(st2)
  }))

  NetworkEvents.dataReceived(CH.NEWS, event => safe('news', () => {
    playSfxSet('newmail')
  }))

  // 화면을 열어 둔 동안 가방·우편이 바뀌면 주기적으로 새로 받는다 (4초)
  var refreshCounter = 0
  ClientEvents.tick(event => {
    refreshCounter++
    if (refreshCounter % 80 !== 0) return
    if (!activeMail || mc.screen !== activeMail) return
    var st = null
    try { st = activeMail.__mailState } catch (e) { st = null }
    if (!st) return
    sendAct({ act: ACT.REFRESH })
  })

  // QA·다른 화면에서 배치를 확인할 수 있게 열어 둔다
  Mail.cli.layoutOf = layoutOf
  Mail.cli.openScreen = openMail
  Mail.cli.state = function () { return activeMail ? activeMail.__mailState : null }
  Mail.cli.newState = newState
  Mail.cli.applyState = applyState
  Mail.cli.version = Mail.VERSION
  // 관리 발송 대상 선택 도구 (QA·다른 화면에서 확인)
  Mail.cli.pickCount = pickCount
  Mail.cli.isPicked = isPicked
  Mail.cli.togglePick = togglePick
  Mail.cli.pickAll = pickAllTargets
  Mail.cli.pickNone = pickNoTargets
  Mail.cli.pickSummary = pickSummary
  Mail.cli.pickLabel = pickLabel
})()
