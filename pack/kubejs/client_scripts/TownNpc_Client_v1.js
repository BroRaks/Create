// kubejs/client_scripts/TownNpc_Client_v1.js
// 🧙 모험가 마을 자체 NPC 6인방 — 클라이언트 (v1 · 2026-12-24)
//   필요: startup_scripts/TownNpc_Shared_v1.js · server_scripts/TownNpc_Server_v1.js
//
//   · 대장장이 우클릭 → 서버가 'townnpc:smith_ui' 를 보내면 베이지 & 올리브 대화 카드가 뜬다.
//       카드 구성 (설계 380 × 214 · 화면에 맞게 통째로 스케일)
//         헤더   '대장장이' + 오른쪽 '모험가 마을 · 장비 단조'
//         초상   왼쪽 액자 (모루 아이콘 + 망치 문양)
//         말풍선 '어서 오게, 모험가! 장비를 강화할 텐가, 아니면 마력을 새길 텐가?'
//         버튼   [강화] (올리브 주 버튼 · 모루 아이콘)  [각인] (베이지 보조 버튼 · 마법책 아이콘)
//         안내   'ESC 또는 빈 곳 클릭 — 닫기'
//   · [강화] → 'townnpc:smith_action' { act:'forge' }   → Forge_Server_v9.openForgeNormal
//     [각인] → 'townnpc:smith_action' { act:'engrave' } → Engrave_Server_v2.openEngrave ('npc')
//   · 다른 NPC(무기·갑옷·잡화·감정사·전직관)는 서버가 기존 창을 바로 열므로 이 파일은 대장장이 카드만 맡는다.
//
//   Rhino 규칙: var 만 · 화살표/템플릿 금지 · 블록 안 var 금지 · global 새 키 대입 없음.
(function () {
  'use strict'

  var TAG = '[마을NPCUI] '
  var CORE = (typeof global !== 'undefined' && global) ? global.TownNpcCore : null
  if (!CORE) {
    console.error(TAG + 'kubejs/startup_scripts/TownNpc_Shared_v1.js 가 없습니다. 파일을 넣고 게임을 "재시작"하세요.')
    return
  }
  var CH_UI = CORE.CH.SMITH_UI
  var CH_ACT = CORE.CH.SMITH_ACT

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
  // 0. 디자인 크기 · 팔레트 (다크 베이지 & 세이지 올리브 — 다른 화면과 같은 값)
  // ══════════════════════════════════════════════════════════════
  var W = 380
  var H = 214
  var COMPACT = 0.86
  var HDR_H = 30
  var PORT = { x: 12, y: 38, w: 92, h: 108 }
  var BUB = { x: 112, y: 38, w: 256, h: 72 }
  var B1 = { x: 12, y: 152, w: 172, h: 42 }
  var B2 = { x: 196, y: 152, w: 172, h: 42 }
  var LAY = { k: 1, ox: 0, oy: 0 }

  var C = {
    ink: (0xFF2E2A22 | 0), inkSoft: (0xFF57503F | 0), inkFaint: (0xFF7A7260 | 0),
    cream: (0xFFFFF6E0 | 0), creamDim: (0xFFE7DCBC | 0),
    paperHi: (0xFFD9CFBB | 0), paper: (0xFFD0C5AF | 0), paperDk: (0xFFB6AA92 | 0), paperEdge: (0xFF6E6654 | 0),
    edge: (0xFF4A4232 | 0), edgeSoft: (0xFF7A715C | 0),
    olive: (0xFF506B3E | 0), oliveHi: (0xFF6C7848 | 0), oliveDk: (0xFF33462A | 0), oliveLt: (0xFF92B27A | 0), sageLight: (0xFFCDE6B6 | 0),
    gold: (0xFFE7C65A | 0), goldDk: (0xFF8A6A22 | 0),
    red: (0xFFA1453C | 0), white: (0xFFFFFFFF | 0), offwhite: (0xFFF4F1EA | 0),
    shadow: (0x66000000 | 0), shade: (0x33000000 | 0)
  }

  var st = { open: false, role: 'smith', hover: '' }
  var currentScreen = null
  var clickPool = []

  // ══════════════════════════════════════════════════════════════
  // 1. 그리기 기본 (BossDungeon_Client 와 같은 방식)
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
  // 8자리 색은 | 0. 둥근 모서리 모사 — 모서리 픽셀 깎기
  function roundRect(g, x, y, w, h, r, body, edge) {
    if (w <= 0 || h <= 0) return
    fillRect(g, x + r, y, w - r * 2, h, body)
    fillRect(g, x, y + r, r, h - r * 2, body)
    fillRect(g, x + w - r, y + r, r, h - r * 2, body)
    // 모서리 안쪽 채움
    fillRect(g, x + 1, y + 1, r - 1, 1, body)
    fillRect(g, x + w - r, y + 1, r - 1, 1, body)
    fillRect(g, x + 1, y + h - 2, r - 1, 1, body)
    fillRect(g, x + w - r, y + h - 2, r - 1, 1, body)
    if (edge === undefined || edge === null) return
    fillRect(g, x + r, y, w - r * 2, 1, edge)
    fillRect(g, x + r, y + h - 1, w - r * 2, 1, edge)
    fillRect(g, x, y + r, 1, h - r * 2, edge)
    fillRect(g, x + w - 1, y + r, 1, h - r * 2, edge)
    fillRect(g, x + 1, y + 1, 2, 1, edge)
    fillRect(g, x + w - 3, y + 1, 2, 1, edge)
    fillRect(g, x + 1, y + h - 2, 2, 1, edge)
    fillRect(g, x + w - 3, y + h - 2, 2, 1, edge)
    fillRect(g, x + 1, y + 1, 1, 2, edge)
    fillRect(g, x + w - 2, y + 1, 1, 2, edge)
    fillRect(g, x + 1, y + h - 3, 1, 2, edge)
    fillRect(g, x + w - 2, y + h - 3, 1, 2, edge)
  }
  function hgrad(g, x, y, w, h, c0, c1) {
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
  function drawItemScaled(g, stk, cx, cy, scale) {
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

  // ══════════════════════════════════════════════════════════════
  // 2. 상태 · 동작
  // ══════════════════════════════════════════════════════════════
  function sendAct(act) {
    try { mc.player.sendData(CH_ACT, { act: String(act) }); return true } catch (e0) {}
    try { if (mc.player) { mc.player.sendData(CH_ACT, { act: String(act) }); return true } } catch (e1) {}
    return false
  }
  function closeScreenNow() {
    try { mc.setScreen(null) } catch (e0) {}
    currentScreen = null
    st.open = false
    st.hover = ''
  }
  function handleClick(kind) {
    if (kind === 'forge') {
      sound('UI_BUTTON_CLICK', 1.0)
      sendAct('forge')
      closeScreenNow()
      return
    }
    if (kind === 'engrave') {
      sound('UI_BUTTON_CLICK', 1.1)
      sendAct('engrave')
      closeScreenNow()
      return
    }
    if (kind === 'close') {
      sound('UI_BUTTON_CLICK', 0.8)
      closeScreenNow()
      return
    }
  }

  // ══════════════════════════════════════════════════════════════
  // 3. 레이아웃 — 화면에 맞게 통째로 스케일
  // ══════════════════════════════════════════════════════════════
  function layout(w, h) {
    var sw = Number(w) || 480, sh = Number(h) || 270
    var k = Math.min(sw * 0.94 / W, sh * 0.94 / H) * COMPACT
    if (!(k > 0)) k = 1
    if (k > 2.0) k = 2.0
    LAY.k = k
    LAY.ox = Math.round((sw - W * k) / 2)
    LAY.oy = Math.round((sh - H * k) / 2)
    return LAY
  }

  // ══════════════════════════════════════════════════════════════
  // 4. 그리기
  // ══════════════════════════════════════════════════════════════
  function drawButton(g, font, x, y, w, h, label, caption, hover, primary, kind, iconId) {
    var body = primary ? (hover ? C.oliveHi : C.olive) : (hover ? (0xFFE6DCC4 | 0) : 0xFFD3C7AC)
    var edge = primary ? C.oliveDk : C.edge
    var tc = primary ? C.cream : C.ink
    var cc = primary ? C.sageLight : C.inkSoft
    // 그림자
    fillRect(g, x + 2, y + h, w - 2, 2, (0x55000000 | 0))
    // 본체
    roundRect(g, x, y, w, h, 5, (body | 0), edge)
    // 위쪽 하이라이트
    hgrad(g, x + 4, y + 2, w - 8, Math.floor(h / 2) - 1, primary ? (0x33FFFFFF | 0) : (0x44FFF9EC | 0), primary ? (0x08FFFFFF | 0) : (0x08FFF9EC | 0))
    // 아이콘 (모루 / 마법책)
    var stk = null
    try { stk = Item.of(String(iconId)) } catch (eI) { stk = null }
    if (stk) {
      try { drawItemScaled(g, stk, x + 22, y + Math.floor(h / 2), 1.35) } catch (eS) {}
    } else {
      fillRect(g, x + 10, y + Math.floor(h / 2) - 8, 22, 16, edge)
    }
    drawStrScaled(g, font, label, x + 42, y + 7, 1.25, tc, false)
    drawStr(g, font, fit(font, caption, w - 48), x + 42, y + 24, cc, false)
    clickPool.push({ x: x, y: y, w: w, h: h, kind: kind })
  }

  function renderAll(g, font, mx, my) {
    clickPool = []
    // 바깥 어둠
    fillRect(g, -6, -6, W + 12, H + 12, (0x66000000 | 0))
    // 카드 그림자
    fillRect(g, 4, 5, W, H, (0x55000000 | 0))
    // 카드 본체
    roundRect(g, 0, 0, W, H, 9, C.paperHi, C.edge)
    boxBorder(g, 2, 2, W - 4, H - 4, (0x66F4F1EA | 0))
    // 헤더 (올리브)
    hgrad(g, 3, 3, W - 6, HDR_H - 3, C.oliveHi, C.olive)
    fillRect(g, 3, HDR_H, W - 6, 1, C.oliveDk)
    fillRect(g, 3, HDR_H + 1, W - 6, 1, (0x55FFFFFF | 0))
    drawStrScaled(g, font, '대장장이', 14, 8, 1.25, C.cream, false)
    var sub = '모험가 마을 · 장비 단조'
    drawStr(g, font, sub, W - 12 - textW(font, sub), 11, C.sageLight, false)
    // 작은 망치 문양 (헤더 왼쪽 장식)
    fillRect(g, 3 + 96, 12, 6, 6, C.gold)
    fillRect(g, 3 + 98, 18, 2, 8, C.creamDim)

    // 초상 액자 — 베이지 판 + 모루 아이콘 + 대장장이 문양
    roundRect(g, PORT.x, PORT.y, PORT.w, PORT.h, 6, C.paperDk, C.edge)
    fillRect(g, PORT.x + 3, PORT.y + 3, PORT.w - 6, PORT.h - 6, 0xFFB6AA92)
    // 배경 불꽃빛 (아래쪽 주황 그라데이션)
    for (var fy = 0; fy < 34; fy++) {
      var ft = fy / 33
      fillRect(g, PORT.x + 4, PORT.y + PORT.h - 38 + fy, PORT.w - 8, 1, (0xFF000000 | (Math.round(120 + 90 * ft) << 16) | (Math.round(70 + 55 * ft) << 8) | Math.round(40 + 20 * ft)) | 0)
    }
    var anvil = null
    try { anvil = Item.of('minecraft:anvil') } catch (eA) { anvil = null }
    if (anvil) {
      try { drawItemScaled(g, anvil, PORT.x + Math.floor(PORT.w / 2), PORT.y + 60, 3.0) } catch (eD) {}
    }
    // 액자 아래 이름표
    roundRect(g, PORT.x + 10, PORT.y + PORT.h - 24, PORT.w - 20, 18, 4, C.olive, C.oliveDk)
    drawCenter(g, font, '대장장이', PORT.x + Math.floor(PORT.w / 2), PORT.y + PORT.h - 21, 1.0, C.cream, false)

    // 말풍선
    roundRect(g, BUB.x, BUB.y, BUB.w, BUB.h, 7, C.offwhite, C.paperEdge)
    // 꼬리 (왼쪽 초상 쪽)
    fillRect(g, BUB.x - 8, BUB.y + 22, 8, 2, C.offwhite)
    fillRect(g, BUB.x - 6, BUB.y + 24, 6, 1, C.offwhite)
    fillRect(g, BUB.x - 10, BUB.y + 21, 2, 1, C.paperEdge)
    fillRect(g, BUB.x - 7, BUB.y + 24, 1, 2, C.paperEdge)
    drawStr(g, font, '어서 오게, 모험가!', BUB.x + 10, BUB.y + 9, C.ink, false)
    drawStr(g, font, fit(font, '장비를 강화할 텐가, 아니면 마력을 새길 텐가?', BUB.w - 20), BUB.x + 10, BUB.y + 28, C.inkSoft, false)
    drawStr(g, font, '무엇을 도와줄까?', BUB.x + 10, BUB.y + 46, C.inkFaint, false)

    // 버튼 2개 — [강화] · [각인]
    var hv1 = hit(mx, my, B1.x, B1.y, B1.w, B1.h)
    var hv2 = hit(mx, my, B2.x, B2.y, B2.w, B2.h)
    st.hover = hv1 ? 'forge' : (hv2 ? 'engrave' : '')
    drawButton(g, font, B1.x, B1.y, B1.w, B1.h, '강화', '모루 · 장비 강화', hv1, true, 'forge', 'minecraft:anvil')
    drawButton(g, font, B2.x, B2.y, B2.w, B2.h, '각인', '마력 각인 · 인챈트', hv2, false, 'engrave', 'minecraft:enchanted_book')

    // 하단 안내
    drawCenter(g, font, 'ESC 또는 빈 곳 클릭 — 닫기', Math.floor(W / 2), H - 14, 0.92, C.inkFaint, false)
  }

  // ══════════════════════════════════════════════════════════════
  // 5. 화면 클래스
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
          for (var i = clickPool.length - 1; i >= 0; i--) {
            var a = clickPool[i]
            if (!hit(vx, vy, a.x, a.y, a.w, a.h)) continue
            handleClick(a.kind)
            return true
          }
          // 카드 바깥 클릭 — 닫기
          if (!hit(vx, vy, 0, 0, W, H)) { handleClick('close'); return true }
          return false
        } catch (e) {
          try { console.error(TAG + ' 클릭 오류: ' + e) } catch (e2) {}
          return true
        }
      },
      keyPressed(keyCode, scanCode, modifiers) {
        try {
          if (keyCode === 256) { handleClick('close'); return true }
          return this.super$keyPressed(keyCode, scanCode, modifiers)
        } catch (e) { return true }
      },
      isPauseScreen() { return false }
    }, Text.of('대장장이'))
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
  // 6. 패킷 · 틱
  // ══════════════════════════════════════════════════════════════
  try {
    NetworkEvents.dataReceived(CH_UI, function (event) {
      try {
        st.role = 'smith'
        openScreen()
      } catch (e) { try { console.error(TAG + CH_UI + ' 처리 실패: ' + e) } catch (e2) {} }
    })
  } catch (eNet) { console.error(TAG + CH_UI + ' 수신기 등록 실패: ' + eNet) }

  try {
    if (typeof ClientEvents !== 'undefined' && ClientEvents && typeof ClientEvents.tick === 'function') {
      ClientEvents.tick(function (event) {
        if (!currentScreen) return
        if (mc.screen !== currentScreen) {
          // 다른 화면(ESC 메뉴·상점 등)이 대신 열렸다 — 카드만 닫는다
          currentScreen = null
          st.open = false
          st.hover = ''
        }
      })
    }
  } catch (eTick) {}

  // ══════════════════════════════════════════════════════════════
  // 7. QA · 미리보기용 참조 (startup 이 만든 CORE 의 속성만 채운다)
  // ══════════════════════════════════════════════════════════════
  CORE.cli = {
    state: st,
    layout: layout,
    openScreen: openScreen,
    closeScreenNow: closeScreenNow,
    handleClick: handleClick,
    isOpen: function () { return !!(currentScreen && mc.screen === currentScreen) },
    clicks: function () { return clickPool.slice() },
    boxes: { port: PORT, bubble: BUB, forge: B1, engrave: B2, design: { W: W, H: H } }
  }

  console.info(TAG + '클라이언트 준비 완료 (대장장이 대화 카드 v1 · 베이지 & 올리브 · [강화] [각인])')
})()
