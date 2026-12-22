// kubejs/client_scripts/Pause_Client_v1.js
// ESC 일시정지 메뉴 — 「왼쪽 사이드 패널」 (시안 B, 2026-12-18)
//
// ── 무엇을 하나 ────────────────────────────────────────────────────
//   ESC 를 누르면 바닐라 PauseScreen 대신 왼쪽에 양피지 패널이 뜬다 (게임 화면은 뒤에 비친다).
//     · 상단: PAUSE / 일시 정지 · 서버 이름
//     · 목록: 프로필 · 상점 · 출석 · 우편함 · 랭킹 · 거래소 (아이콘+이름 한 줄씩)
//         누르면 창을 닫고 각각 /프로필 /상점 /출석 /우편함 /랭킹 /경매 를 실행한다
//     · 하단: 계속하기 · 설정 · 나가기 버튼 3개 (나가기는 확인 창)
//     · ESC = 게임으로, TAB/F1 = UI 숨기기 (안내 문구는 시안대로 생략)
//   바닐라의 피드백 보내기 · 버그 신고 · LAN 에 열기 · 발전 과제 · 통계 단추는 창 자체를
//   갈아 끼우므로 남지 않는다.
//
// ── 왜 FancyMenu 가 아니라 KubeJS 인가 (2026-12-17, jar 바이트코드 확인) ──
//   FancyMenu 3.11.2 는 pause_screen 레이아웃을 지원한다 (UniversalScreenIdentifierRegistry 의
//   'pause_screen' → net.minecraft.client.gui.screens.PauseScreen, PauseScreenWidgetIdentifierResolver 의
//   pause_return_to_game_button 등). 바닐라 단추 숨김도 된다 (VanillaWidgetElement 의 vanillaButtonHidden).
//   하지만 FancyMenu 의 명령 실행 액션은 ExecuteCommandAsIntegratedServerAction 하나뿐이고,
//   그 바이트코드는 Minecraft.getSingleplayerServer() 로 통합 서버를 잡은 뒤에만 명령을 돌린다
//   (Commands.performPrefixedCommand). 랙스 크리에이트는 전용 서버(raks.kro.kr)라
//   getSingleplayerServer() 가 null → 타일 6개가 아무 일도 하지 않는다. 그래서 KubeJS 로 만든다.
//   KubeJS 쪽 근거는 모두 실제 클래스에서 확인했다:
//     · ClientPacketListener.sendCommand(String)      → 있는 그대로 확인 (라이프 v16 탭과 같은 경로)
//     · Minecraft.disconnect(Screen)                  → 타이틀 화면으로 나가기 (public)
//     · OptionsScreen(Screen, Options)                → 설정
//     · Screen.renderBackground / keyPressed / isPauseScreen → JavaAdapter 로 덮어쓴다
//     · ScreenEvent$Opening (Forge_Client_v15 에서 이미 쓰는 이벤트) → PauseScreen 열림을 가로챈다
//     · Screen 에는 자체 mouseClicked 가 없고 ContainerEventHandler 기본 구현을 쓴다
//       → JavaAdapter 의 mouseClicked + ScreenEvent$MouseButtonPressed$Pre 두 길로 받는다
//
// ── 그리기 규칙 (다른 스크립트와 같다) ──────────────────────────────
//   · 패널·타일·버튼은 pause_parchment 텍스처(txBlit)로 그리고, 실패하면 그 조각만 fill 로 폴백한다. 디자인 기준 높이 360,
 //     패널 폭 216. 화면 높이에 맞춰 통째로 줄이고 왼쪽 끝에 붙인다 (최대 2.5배).
 //   · g.fill 은 끝점 좌표 → fillRect 헬퍼만 쓴다. 8자리 색은 |0.
 //   · 텍스처가 없거나 blit 이 실패하면 그 조각만 fill 로 폴백한다.

(() => {
  var McMinecraft = Java.loadClass('net.minecraft.client.Minecraft')
  var McScreen = Java.loadClass('net.minecraft.client.gui.screens.Screen')
  var mc = McMinecraft.getInstance()
  var logTag = '[Pause] '

  var McPauseScreen = null
  try { McPauseScreen = Java.loadClass('net.minecraft.client.gui.screens.PauseScreen') } catch (ePS) { McPauseScreen = null }

  // ══════════════════════════════════════════════════════════════
  //  좌표 — work/esc/spec.py 와 같은 값 (텍스처·미리보기·게임이 한 기준을 본다)
  // ══════════════════════════════════════════════════════════════
  var S = {
    W: 216, H: 360,
    head: { x: 24, titleY: 26, titleScale: 2, subY: 50, ruleY: 64 },
    tileX: 16, tileW: 184, tileH: 34, tileGap: 6, tileY: 76,
    tileIcon: 24, tileIconX: 12, tileTextX: 46, tileTextScale: 1.25,
    btnY: 318, btnW: 58, btnH: 30, btnGap: 5,
    confirm: { w: 240, h: 104, pad: 6, btnW: 84, btnH: 20, btnY: 68 }
  }

  var TILES = [
    { id: 'profile', label: '프로필', cmd: '프로필' },
    { id: 'shop', label: '상점', cmd: '상점' },
    { id: 'attend', label: '출석', cmd: '출석' },
    { id: 'mail', label: '우편함', cmd: '우편함' },
    { id: 'rank', label: '랭킹', cmd: '랭킹' },
    { id: 'exchange', label: '거래소', cmd: '경매' }
  ]

  var CARDS = [
    { id: 'resume', label: '계속하기' },
    { id: 'settings', label: '설정' },
    { id: 'quit', label: '나가기' }
  ]

  var COL = {
    title: (0xFF4F4432 | 0),
    white: (0xFF2E2717 | 0),
    mintWhite: (0xFF241E12 | 0),
    silver: (0xFF33291F | 0),
    muted: (0xFF6B604D | 0),
    key: (0xFF453D33 | 0),
    offwhite: (0xFFF4F1EA | 0),
    btnDark: (0xFF2E2A22 | 0)
  }

  // ══════════════════════════════════════════════════════════════
  //  텍스처
  // ══════════════════════════════════════════════════════════════
  var TEX = {
    panel: 'kubejs:textures/gui/pause_parchment/panel.png',
    tile: 'kubejs:textures/gui/pause_parchment/tile.png',
    tile_hover: 'kubejs:textures/gui/pause_parchment/tile_hover.png',
    btn_resume: 'kubejs:textures/gui/pause_parchment/btn_resume.png',
    btn_resume_hover: 'kubejs:textures/gui/pause_parchment/btn_resume_hover.png',
    btn_settings: 'kubejs:textures/gui/pause_parchment/btn_settings.png',
    btn_settings_hover: 'kubejs:textures/gui/pause_parchment/btn_settings_hover.png',
    btn_quit: 'kubejs:textures/gui/pause_parchment/btn_quit.png',
    btn_quit_hover: 'kubejs:textures/gui/pause_parchment/btn_quit_hover.png',
    confirm: 'kubejs:textures/gui/pause_parchment/confirm.png',
    pill: 'kubejs:textures/gui/pause_parchment/pill.png',
    pill_hover: 'kubejs:textures/gui/pause_parchment/pill_hover.png',
    pill_on: 'kubejs:textures/gui/pause_parchment/pill_on.png',
    pill_on_hover: 'kubejs:textures/gui/pause_parchment/pill_on_hover.png',
    ic_profile: 'kubejs:textures/gui/pause_parchment/ic_profile.png',
    ic_shop: 'kubejs:textures/gui/pause_parchment/ic_shop.png',
    ic_attend: 'kubejs:textures/gui/pause_parchment/ic_attend.png',
    ic_mail: 'kubejs:textures/gui/pause_parchment/ic_mail.png',
    ic_rank: 'kubejs:textures/gui/pause_parchment/ic_rank.png',
    ic_exchange: 'kubejs:textures/gui/pause_parchment/ic_exchange.png'
  }
  var TEX_SIZE = {
    panel: [432, 720],
    tile: [376, 82], tile_hover: [376, 82],
    btn_resume: [124, 72], btn_resume_hover: [124, 72],
    btn_settings: [124, 72], btn_settings_hover: [124, 72],
    btn_quit: [124, 72], btn_quit_hover: [124, 72],
    confirm: [504, 232],
    pill: [180, 52], pill_hover: [180, 52], pill_on: [180, 52], pill_on_hover: [180, 52],
    ic_profile: [144, 144], ic_shop: [144, 144], ic_attend: [144, 144],
    ic_mail: [144, 144], ic_rank: [144, 144], ic_exchange: [144, 144]
  }

  var TX = { tried: false, map: {}, fail: 0 }

  function txRl(path) {
    try {
      var RL = Java.loadClass('net.minecraft.resources.ResourceLocation')
      try { return RL.fromNamespaceAndPath('kubejs', path) } catch (e1) {}
      try { return RL.parse('kubejs:' + path) } catch (e2) {}
      return null
    } catch (e) { return null }
  }

  function txInit() {
    if (TX.tried) return
    TX.tried = true
    try {
      var rm = null
      try { rm = mc.getResourceManager() } catch (eRm) { rm = null }
      if (!rm) { TX.tried = false; return }
      for (var k in TEX) {
        try {
          var p = String(TEX[k])
          if (p.indexOf('kubejs:') === 0) p = p.substring(7)
          var rl = txRl(p)
          if (!rl) continue
          var res = rm.getResource(rl)
          var present = !!(res && (typeof res.isPresent === 'function' ? res.isPresent() : true))
          if (present) TX.map[k] = rl
        } catch (e1) {}
      }
    } catch (e) {}
  }

  // 11인자 blit — 목적 크기와 소스 사각형을 따로 준다
  function txBlit(g, key, dx, dy, dw, dh) {
    if (!TX.tried) txInit()
    var rl = TX.map[key]
    var sz = TEX_SIZE[key]
    if (!rl || !sz) return false
    dx = Math.round(dx); dy = Math.round(dy)
    dw = Math.round(dw); dh = Math.round(dh)
    if (dw <= 0 || dh <= 0) return true
    try {
      g.blit(rl, dx, dy, dw, dh, 0, 0, sz[0], sz[1], sz[0], sz[1])
      return true
    } catch (e) {
      TX.fail += 1
      delete TX.map[key]
      if (TX.fail <= 2) console.error(logTag + '텍스처 blit 실패(' + key + ') → fill 폴백: ' + e)
      return false
    }
  }

  // ══════════════════════════════════════════════════════════════
  //  그리기 기본
  // ══════════════════════════════════════════════════════════════
  function fillRect(g, x, y, w, h, col) {
    if (w <= 0 || h <= 0) return
    try { g.fill(Math.round(x), Math.round(y), Math.round(x + w), Math.round(y + h), (col | 0)) } catch (e) {}
  }

  var GRAD_OK = true
  function vgrad(g, x, y, w, h, topCol, botCol) {
    if (w <= 0 || h <= 0) return
    if (GRAD_OK) {
      try {
        g.fillGradient(Math.round(x), Math.round(y), Math.round(x + w), Math.round(y + h), topCol | 0, botCol | 0)
        return
      } catch (e) {
        GRAD_OK = false
        console.error(logTag + 'fillGradient 불가 → 단색 사용: ' + e)
      }
    }
    fillRect(g, x, y, w, h, topCol)
  }

  // 모서리가 둥근 판 — 텍스처가 없을 때만 쓴다 (픽셀 단위 계단)
  function roundRect(g, x, y, w, h, r, bodyCol, edgeCol) {
    fillRect(g, x + r, y, w - r * 2, h, bodyCol)
    fillRect(g, x, y + r, r, h - r * 2, bodyCol)
    fillRect(g, x + w - r, y + r, r, h - r * 2, bodyCol)
    if (edgeCol === undefined || edgeCol === null) return
    fillRect(g, x + r, y, w - r * 2, 1, edgeCol)
    fillRect(g, x + r, y + h - 1, w - r * 2, 1, edgeCol)
    fillRect(g, x, y + r, 1, h - r * 2, edgeCol)
    fillRect(g, x + w - 1, y + r, 1, h - r * 2, edgeCol)
  }

  // 글자 — Rhino 에서 6인자 drawString 은 int/float 오버로드가 겹쳐 터진다. 시그니처를 명시한다.
  var DRAW_STR_SIG = 'drawString(net.minecraft.client.gui.Font,java.lang.String,int,int,int,boolean)'
  function drawStr(g, font, text, x, y, color, shadow) {
    var s = String(text === undefined || text === null ? '' : text)
    if (!s) return
    var x0 = Math.round(x)
    var y0 = Math.round(y)
    var c = (color | 0)
    var sh = !!shadow
    try {
      if (typeof g[DRAW_STR_SIG] === 'function') {
        g[DRAW_STR_SIG](font, s, x0, y0, c, sh)
        return
      }
    } catch (e1) {}
    try { g.drawString(font, s, x0, y0, c, sh); return } catch (e2) {}
    try { g.drawString(font, s, x0, y0, c) } catch (e3) {}
  }

  function drawStrScaled(g, font, text, x, y, scale, color, shadow) {
    var sc = Number(scale)
    if (!sc || sc === 1) { drawStr(g, font, text, x, y, color, shadow); return }
    try {
      g.pose().pushPose()
      g.pose().translate(x, y, 0)
      g.pose().scale(sc, sc, 1)
      drawStr(g, font, text, 0, 0, color, shadow)
      g.pose().popPose()
    } catch (e) {
      drawStr(g, font, text, x, y, color, shadow)
    }
  }

  function textW(font, text, scale) {
    try { return font.width(String(text)) * (scale || 1) } catch (e) { return 0 }
  }

  function drawRight(g, font, text, right, y, scale, color, shadow) {
    drawStrScaled(g, font, text, right - textW(font, text, scale), y, scale, color, shadow)
  }

  function drawCenter(g, font, text, cx, y, scale, color, shadow) {
    drawStrScaled(g, font, text, cx - textW(font, text, scale) / 2, y, scale, color, shadow)
  }

  // ══════════════════════════════════════════════════════════════
  //  배치
  // ══════════════════════════════════════════════════════════════
  var LZ = { k: 1, ox: 0, oy: 0, vw: 640, vh: 360 }

  function layout(sw, sh) {
    // 패널은 화면 왼쪽 끝에서 위아래를 꽉 채운다. 좁은 화면에서는 패널이
    // 화면의 절반을 넘지 않게 더 줄인다.
    var k = Math.min(sh / S.H, (sw * 0.55) / S.W)
    if (!(k > 0.05)) k = 0.05
    if (k > 2.5) k = 2.5
    LZ.k = k
    LZ.ox = 0
    LZ.oy = Math.round((sh - S.H * k) / 2)
    LZ.vw = sw / k
    LZ.vh = sh / k
    return LZ
  }

  function cardRect(i) {
    return { x: S.tileX + i * (S.btnW + S.btnGap), y: S.btnY, w: S.btnW, h: S.btnH }
  }

  function tileRect(t) {
    var i = TILES.indexOf(t)
    return { x: S.tileX, y: S.tileY + i * (S.tileH + S.tileGap), w: S.tileW, h: S.tileH }
  }

  function confirmRects() {
    var cw = S.confirm.w, ch = S.confirm.h
    var cx = (LZ.vw - cw) / 2
    var cy = (LZ.vh - ch) / 2
    var okX = cx + cw - 18 - S.confirm.btnW
    var cancelX = okX - 8 - S.confirm.btnW
    return {
      cx: cx, cy: cy,
      ok: { x: okX, y: cy + S.confirm.btnY, w: S.confirm.btnW, h: S.confirm.btnH },
      cancel: { x: cancelX, y: cy + S.confirm.btnY, w: S.confirm.btnW, h: S.confirm.btnH }
    }
  }

  function hit(mx, my, x, y, w, h) {
    return mx >= x && mx < x + w && my >= y && my < y + h
  }

  // ══════════════════════════════════════════════════════════════
  //  상태
  // ══════════════════════════════════════════════════════════════
  var confirmOpen = false
  var hoverId = ''
  var pendingOpenUntil = 0    // PauseScreen 이 열리려 하면 이 시각까지 잡아 둔다
  var lastClickAt = 0
  var lastClickX = -1
  var lastClickY = -1
  var lastClickId = ''

  // ══════════════════════════════════════════════════════════════
  //  동작
  // ══════════════════════════════════════════════════════════════
  var McSoundEvents = null
  try { McSoundEvents = Java.loadClass('net.minecraft.sounds.SoundEvents') } catch (eSnd) { McSoundEvents = null }
  var McSimpleSound = null
  try { McSimpleSound = Java.loadClass('net.minecraft.client.resources.sounds.SimpleSoundInstance') } catch (eSS) { McSimpleSound = null }

  function soundField(name) {
    if (!McSoundEvents) return null
    try {
      var v = McSoundEvents[name]
      if (v === undefined || v === null) return null
      try { if (typeof v.value === 'function') return v.value() } catch (e1) {}
      return v
    } catch (e2) { return null }
  }

  function playClick() {
    try {
      var ev = soundField('UI_BUTTON_CLICK')
      if (!ev) return
      var inst = null
      try { inst = McSimpleSound.forUI(ev, 1.0) } catch (e1) { inst = McSimpleSound.forUI(ev, 1.0, 0.3) }
      mc.getSoundManager().play(inst)
    } catch (e) {}
  }

  function closeToGame() {
    try { mc.setScreen(null) } catch (e) {}
  }

  function runMenuCommand(cmd) {
    var txt = String(cmd)
    if (!txt) return false
    closeToGame()
    try { if (global.UiLoading) global.UiLoading.beforeCommand(txt) } catch (eUL) {}
    try {
      var pl = mc.player
      if (!pl) return false
      var conn = pl.connection
      if (conn && typeof conn.sendCommand === 'function') { conn.sendCommand(txt); return true }
      if (conn && typeof conn.sendUnsignedCommand === 'function') { conn.sendUnsignedCommand(txt); return true }
    } catch (e) {
      console.error(logTag + '명령 전송 실패(' + txt + '): ' + e)
    }
    return false
  }

  function openOptions() {
    try {
      var OptCls = Java.loadClass('net.minecraft.client.gui.screens.options.OptionsScreen')
      var parent = null
      try { parent = mc.screen } catch (e1) { parent = null }
      var scr = new OptCls(parent, mc.options)
      mc.setScreen(scr)
      return true
    } catch (e) {
      console.error(logTag + '설정 화면을 열지 못했습니다: ' + e)
    }
    return false
  }

  function quitToTitle() {
    // 1) 바닐라와 같은 경로 — 접속을 정리하고 타이틀 화면으로
    try {
      var TitleCls = Java.loadClass('net.minecraft.client.gui.screens.TitleScreen')
      var title = new TitleCls()
      mc.disconnect(title)
      return true
    } catch (e1) {
      console.error(logTag + 'disconnect 실패 → 소켓 종료로 폴백: ' + e1)
    }
    // 2) 폴백 — 접속 소켓을 직접 끊는다 (타이틀 화면으로 돌아간다)
    try {
      var pl = mc.player
      if (pl) {
        var TextCls = Java.loadClass('net.minecraft.network.chat.Component')
        pl.connection.getConnection().disconnect(TextCls.translatable('menu.disconnect'))
        return true
      }
    } catch (e2) {}
    return false
  }

  function toggleHideGui() {
    try {
      mc.options.hideGui = !mc.options.hideGui
      return true
    } catch (e) { return false }
  }

  // id 하나를 실행한다. hoverId · 클릭 · 키보드가 모두 이 길로 온다.
  function activate(id) {
    var key = String(id || '')
    if (!key) return false
    if (key === 'resume') { playClick(); closeToGame(); return true }
    if (key === 'settings') { playClick(); openOptions(); return true }
    if (key === 'quit') { playClick(); confirmOpen = true; return true }
    if (key === 'confirm_ok') {
      playClick()
      confirmOpen = false
      quitToTitle()
      return true
    }
    if (key === 'confirm_cancel') { playClick(); confirmOpen = false; return true }
    if (key.indexOf('tile:') === 0) {
      var tid = key.substring(5)
      var i = 0
      for (i = 0; i < TILES.length; i++) {
        if (TILES[i].id === tid) { playClick(); return runMenuCommand(TILES[i].cmd) }
      }
    }
    return false
  }

  function idAt(vmx, vmy) {
    if (confirmOpen) {
      var c = confirmRects()
      if (hit(vmx, vmy, c.ok.x, c.ok.y, c.ok.w, c.ok.h)) return 'confirm_ok'
      if (hit(vmx, vmy, c.cancel.x, c.cancel.y, c.cancel.w, c.cancel.h)) return 'confirm_cancel'
      return ''
    }
    var i = 0
    for (i = 0; i < CARDS.length; i++) {
      var r = cardRect(i)
      if (hit(vmx, vmy, r.x, r.y, r.w, r.h)) return CARDS[i].id
    }
    for (i = 0; i < TILES.length; i++) {
      var tr = tileRect(TILES[i])
      if (hit(vmx, vmy, tr.x, tr.y, tr.w, tr.h)) return 'tile:' + TILES[i].id
    }
    return ''
  }

  // ══════════════════════════════════════════════════════════════
  //  그리기 — 헤더 · 카드 · 타일 · 하단 · 확인 창
  // ══════════════════════════════════════════════════════════════
  function serverName() {
    try {
      if (mc.hasSingleplayerServer && mc.hasSingleplayerServer()) return '싱글 플레이'
    } catch (e0) {}
    try {
      var sd = mc.getCurrentServer()
      if (sd) {
        var n = String(sd.name || '')
        if (n) return n
        var ip = String(sd.ip || '')
        if (ip) return ip.split(':')[0]
      }
    } catch (e) {}
    return 'RAKS CREATE'
  }

  // 왼쪽 양피지 패널 — 코드로 그린다 (얼룩은 고정 좌표라 매 프레임 같다)
  var STAINS = [
    [30, 18, 46, 14], [120, 40, 60, 16], [70, 96, 52, 14], [150, 150, 44, 12],
    [24, 196, 58, 15], [128, 238, 54, 14], [56, 286, 62, 15], [160, 330, 40, 12],
    [96, 66, 38, 10], [176, 96, 30, 10], [40, 140, 36, 10], [104, 316, 42, 11]
  ]
  function drawPanel(g) {
    // 우편함톤 1번(다크 베이지 & 올리브) 매트 패널 텍스처 — 실패하면 코드로 그린다
    if (txBlit(g, 'panel', 0, 0, S.W, S.H)) return
    vgrad(g, 0, 0, S.W, S.H, (0xFFC7BBA5 | 0), (0xFFBCB09A | 0))
    var st = 0
    for (st = 0; st < STAINS.length; st++) {
      var sg = STAINS[st]
      roundRect(g, sg[0], sg[1], sg[2], sg[3], 6, (st % 2 ? (0x14895815 | 0) : (0x18D8CDB8 | 0)), null)
    }
    fillRect(g, 0, 0, S.W, 3, (0xFFD6CBB5 | 0))
    fillRect(g, 0, S.H - 3, S.W, 3, (0xFFD6CBB5 | 0))
    fillRect(g, 0, 0, 3, S.H, (0xFFD6CBB5 | 0))
    fillRect(g, S.W - 3, 0, 3, S.H, (0xFFD6CBB5 | 0))
    fillRect(g, S.W - 2, 0, 2, S.H, (0xFF4A4232 | 0))
  }

  function drawHeader(g, font) {
    var H = S.head
    drawStrScaled(g, font, 'PAUSE', H.x, H.titleY, H.titleScale, COL.title, false)
    drawStr(g, font, '일시 정지 · ' + serverName(), H.x + 1, H.subY, COL.muted, false)
  }

  function drawTile(g, font, t, isHover) {
    var r = tileRect(t)
    if (!txBlit(g, isHover ? 'tile_hover' : 'tile', r.x - 2, r.y - 2, r.w + 4, r.h + 7)) {
      roundRect(g, r.x, r.y, r.w, r.h, 4,
        isHover ? (0xFFE2D9C5 | 0) : (0xFFD8CDB7 | 0),
        isHover ? (0xFF5E7646 | 0) : (0xFF4E4535 | 0))
    }
    var ic = 'ic_' + t.id
    if (!txBlit(g, ic, r.x + S.tileIconX, r.y + (r.h - S.tileIcon) / 2, S.tileIcon, S.tileIcon)) {
      fillRect(g, r.x + S.tileIconX + 4, r.y + r.h / 2 - 6, 14, 14, (0x66A99B84 | 0))
    }
    drawStrScaled(g, font, t.label, r.x + S.tileTextX,
      r.y + (r.h - 8 * S.tileTextScale) / 2, S.tileTextScale,
      isHover ? COL.mintWhite : COL.white, false)
  }

  function drawButton(g, font, card, i, isHover) {
    var r = cardRect(i)
    var quit = card.id === 'quit'
    var key = 'btn_' + card.id + (isHover ? '_hover' : '')
    if (!txBlit(g, key, r.x - 2, r.y - 2, r.w + 4, r.h + 6)) {
      var body = quit
        ? (isHover ? (0xFFC2A296 | 0) : (0xFFB8968A | 0))
        : (isHover ? (0xFFC1B8A4 | 0) : (0xFFB5AB95 | 0))
      roundRect(g, r.x, r.y, r.w, r.h, 4, body,
        isHover ? (0xFF5E7646 | 0) : (0xFF5A5040 | 0))
    }
    if (card.id === 'resume') {
      drawCenter(g, font, card.label, r.x + r.w / 2, r.y + (r.h - 8) / 2, 1, COL.offwhite, false)
    } else {
      drawCenter(g, font, card.label, r.x + r.w / 2, r.y + (r.h - 8) / 2, 1, COL.btnDark, false)
    }
  }

  function drawConfirm(g, font) {
    fillRect(g, -LZ.ox / LZ.k, -LZ.oy / LZ.k, LZ.vw, LZ.vh, (0x80301F0E | 0))
    var c = confirmRects()
    var cp = S.confirm.pad
    if (!txBlit(g, 'confirm', c.cx - cp, c.cy - cp, S.confirm.w + cp * 2, S.confirm.h + cp * 2)) {
      roundRect(g, c.cx, c.cy, S.confirm.w, S.confirm.h, 10, (0xF0C8BCA4 | 0), (0xFF4A4232 | 0))
    }
    drawStr(g, font, '게임을 나갈까요?', c.cx + 18, c.cy + 15, COL.title, false)
    var body = '연결을 끊고 타이틀 화면으로 돌아갑니다.'
    try { if (mc.hasSingleplayerServer()) body = '월드를 저장하고 타이틀 화면으로 돌아갑니다.' } catch (eB) {}
    drawStr(g, font, body, c.cx + 18, c.cy + 33, COL.muted, false)

    var okHover = hoverId === 'confirm_ok'
    var cancelHover = hoverId === 'confirm_cancel'
    if (!txBlit(g, okHover ? 'pill_on_hover' : 'pill_on', c.ok.x - 3, c.ok.y - 3, c.ok.w + 6, c.ok.h + 6)) {
      roundRect(g, c.ok.x, c.ok.y, c.ok.w, c.ok.h, 4, okHover ? (0xFFC2A296 | 0) : (0xFFB8968A | 0),
        okHover ? (0xFF74584A | 0) : (0xFF684E42 | 0))
    }
    drawCenter(g, font, '나가기', c.ok.x + c.ok.w / 2, c.ok.y + 6, 1, COL.btnDark, false)

    if (!txBlit(g, cancelHover ? 'pill_hover' : 'pill', c.cancel.x - 3, c.cancel.y - 3,
      c.cancel.w + 6, c.cancel.h + 6)) {
      roundRect(g, c.cancel.x, c.cancel.y, c.cancel.w, c.cancel.h, 4,
        cancelHover ? (0xFFC1B8A4 | 0) : (0xFFB5AB95 | 0),
        cancelHover ? (0xFF665C4A | 0) : (0xFF5A5040 | 0))
    }
    drawCenter(g, font, '취소', c.cancel.x + c.cancel.w / 2, c.cancel.y + 6, 1, COL.btnDark, false)
  }

  // 같은 예외가 매 프레임 로그를 덮지 않게 한 번만 남긴다
  var reported = {}
  function reportOnce(key, e) {
    var k = String(key || '')
    if (reported[k]) return
    reported[k] = true
    try { console.error(logTag + '[' + k + '] 오류 — 창은 계속 그립니다: ' + e) } catch (eLog) {}
  }

  // ══════════════════════════════════════════════════════════════
  //  화면
  // ══════════════════════════════════════════════════════════════
  function buildScreen() {
    confirmOpen = false
    hoverId = ''
    return new JavaAdapter(McScreen, {
      init() {
        try { this.super$init() } catch (e) {}
      },

      // render 안에서 직접 부른다 (super$renderBackground 는 이 메서드를 덮어써야 생긴다)
      renderBackground(g, mx, my, pt) {},

      // 배경 — 바닐라와 같은 블러 + 어두운 그라데이션을 그대로 쓴다
      render(g, mx, my, pt) {
        var bgOK = false
        try { this.super$renderBackground(g, mx, my, pt); bgOK = true } catch (eBg) { bgOK = false }
        var sw = 0, sh = 0
        try { sw = Number(this.width) } catch (eW) { sw = 0 }
        try { sh = Number(this.height) } catch (eH) { sh = 0 }
        if (!sw || !sh) { try { sw = mc.getWindow().getGuiScaledWidth(); sh = mc.getWindow().getGuiScaledHeight() } catch (eW2) {} }
        if (!sw || !sh) return

        var L = layout(sw, sh)
        var k = L.k
        var vmx = (mx - L.ox) / k
        var vmy = (my - L.oy) / k
        hoverId = idAt(vmx, vmy)

        // 배경 블러를 못 그렸으면(다른 버전) 어둡게만이라도 깔아 글자가 읽히게
        if (!bgOK) fillRect(g, 0, 0, sw, sh, (0x99000000 | 0))

        // 글꼴 — Screen 이 init 에서 채워 주는 this.font 를 쓴다.
        //   2026-12-18: 사이드 패널로 바꾸면서 이 한 줄이 지워져
        //   render 첫 프레임에 ReferenceError("font" is not defined)로 클라이언트가 죽었다.
        var font = null
        try { font = this.font } catch (eFont) { font = null }
        if (!font) { try { font = mc.font } catch (eFont2) { font = null } }

        try {
          g.pose().pushPose()
          g.pose().translate(L.ox, L.oy, 0)
          if (k !== 1) g.pose().scale(k, k, 1)
        } catch (ePose) {}

        // 그리기 한 번이 실패해도 게임을 죽이지 않는다 (예외는 로그 한 번만)
        try {
          drawPanel(g)
          drawHeader(g, font)
          var i = 0
          for (i = 0; i < TILES.length; i++) {
            drawTile(g, font, TILES[i], hoverId === ('tile:' + TILES[i].id))
          }
          for (i = 0; i < CARDS.length; i++) {
            drawButton(g, font, CARDS[i], i, hoverId === CARDS[i].id)
          }
          if (confirmOpen) drawConfirm(g, font)
        } catch (eDraw) {
          reportOnce('draw', eDraw)
        }

        try { g.pose().popPose() } catch (ePop) {}
      },

      // ESC → 게임으로 / 확인 창이면 닫기, TAB·F1 → UI 숨기기
      keyPressed(keyCode, scanCode, modifiers) {
        var code = Number(keyCode)
        if (code === 256) {
          if (confirmOpen) { confirmOpen = false; return true }
          closeToGame()
          return true
        }
        if (code === 258 || code === 290) { toggleHideGui(); return true }
        if (code === 257 || code === 32) {
          if (hoverId) return activate(hoverId)
        }
        try { return this.super$keyPressed(keyCode, scanCode, modifiers) } catch (e) { return false }
      },

      mouseClicked(mx, my, button) {
        if (Number(button) !== 0) return false
        var sw = Number(this.width), sh = Number(this.height)
        var L = layout(sw, sh)
        var id = idAt((mx - L.ox) / L.k, (my - L.oy) / L.k)
        if (!id) return false
        if (confirmOpen && id !== 'confirm_ok' && id !== 'confirm_cancel') return true
        activate(id)
        return true
      },

      isPauseScreen() {
        return true
      }
    }, Text.of('일시 정지'))
  }

  function openMenu() {
    try {
      mc.setScreen(buildScreen())
      return true
    } catch (e) {
      console.error(logTag + '메뉴를 열지 못했습니다: ' + e)
      return false
    }
  }

  function isPauseScreen(scr) {
    if (!scr) return false
    try { if (McPauseScreen && (scr instanceof McPauseScreen)) return true } catch (e1) {}
    var n = ''
    try { n = String(scr.getClass().getName()) } catch (e2) { n = '' }
    if (!n) { try { n = String(scr) } catch (e3) { n = '' } }
    return n.indexOf('PauseScreen') >= 0
  }

  // ══════════════════════════════════════════════════════════════
  //  이벤트
  // ══════════════════════════════════════════════════════════════
  function onNative(className, label, fn) {
    try {
      NativeEvents.onEvent(className, event => {
        try { fn(event) } catch (e) { console.error(logTag + label + ' 오류: ' + e) }
      })
      return true
    } catch (e) {
      console.error(logTag + className + ' 등록 실패: ' + e)
      return false
    }
  }

  // 1) PauseScreen 이 열리려 하면 취소하고 우리 창을 연다
  onNative('net.neoforged.neoforge.client.event.ScreenEvent$Opening', 'opening', event => {
    var scr = null
    try { scr = event.getNewScreen() } catch (e0) { return }
    if (!isPauseScreen(scr)) return
    if (!mc || !mc.player) return
    try { event.setCanceled(true) } catch (eC) {}
    pendingOpenUntil = Date.now() + 3000
  })

  // 2) 다음 틱에 우리 창을 연다 (바닐라 화면이 완전히 닫힌 뒤)
  try {
    ClientEvents.tick(event => {
      if (!pendingOpenUntil) return
      if (Date.now() > pendingOpenUntil) { pendingOpenUntil = 0; return }
      if (!mc || !mc.player) { pendingOpenUntil = 0; return }
      var cur = null
      try { cur = mc.screen } catch (e1) { cur = null }
      if (cur) {
        // 다른 화면이 떠 있으면 닫고 다음 틱에 연다
        if (isPauseScreen(cur)) { pendingOpenUntil = 0; openMenu(); return }
        closeToGame()
        return
      }
      pendingOpenUntil = 0
      openMenu()
    })
  } catch (eTick) {
    console.error(logTag + 'ClientEvents.tick 등록 실패: ' + eTick)
  }

  // 3) 클릭 보조 경로 — JavaAdapter.mouseClicked 이 안 불리는 경우를 대비한다
  onNative('net.neoforged.neoforge.client.event.ScreenEvent$MouseButtonPressed$Pre', 'click', event => {
    var cur = null
    try { cur = mc.screen } catch (e1) { return }
    if (!cur) return
    var n = ''
    try { n = String(cur.getTitle()) } catch (e2) { n = '' }
    if (n.indexOf('일시 정지') < 0) return
    var btn = 0
    try { btn = Number(event.getButton()) } catch (e3) { btn = 0 }
    if (btn !== 0) return
    var mx = 0, my = 0
    try { mx = Number(event.getMouseX()) } catch (e4) {}
    try { my = Number(event.getMouseY()) } catch (e5) {}
    var sw = 0, sh = 0
    try { sw = Number(cur.width) } catch (e6) {}
    try { sh = Number(cur.height) } catch (e7) {}
    if (!sw || !sh) return
    var L = layout(sw, sh)
    var id = idAt((mx - L.ox) / L.k, (my - L.oy) / L.k)
    if (!id) return
    // 같은 클릭을 두 번 처리하지 않는다
    var now = Date.now()
    if (id === lastClickId && now - lastClickAt < 120 && Math.abs(mx - lastClickX) < 2 && Math.abs(my - lastClickY) < 2) {
      try { event.setCanceled(true) } catch (e8) {}
      return
    }
    lastClickAt = now
    lastClickX = mx
    lastClickY = my
    lastClickId = id
    try { event.setCanceled(true) } catch (e9) {}
    activate(id)
  })

  console.info(logTag + 'ESC 메뉴(왼쪽 사이드 패널) 준비 완료 — 텍스처 ' +
    Object.keys(TEX).length + '종 · 목록 6개 · 버튼 3개')
})()
