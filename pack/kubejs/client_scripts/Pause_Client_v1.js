// kubejs/client_scripts/Pause_Client_v1.js
// ESC 일시정지 메뉴 — 「오래된 양피지 + 밝은 양피지」 (인벤토리·파티와 같은 스타일)
// 필요: kubejs/assets/kubejs/textures/gui/pause_parchment/ · kubejs/assets/minecraft/font/maplestory.ttf
//
// ── 무엇을 하나 ────────────────────────────────────────────────────
//   ESC 를 누르면 바닐라 PauseScreen 대신 이 창이 뜬다.
//     · 좌측: 계속하기(민트 발광) · 설정 · 나가기 — 같은 크기의 유리 카드 3장
//     · 우측: 2×3 타일 — 프로필 · 상점 · 출석 · 우편함 · 랭킹 · 거래소
//         누르면 창을 닫고 각각 /프로필 /상점 /출석 /우편함 /랭킹 /경매 를 실행한다
//     · 상단: PAUSE / 일시 정지 + 서버 상태 뱃지 · 하단: [ESC] · [TAB] 안내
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
//   · 텍스처는 1:1 픽셀 blit (11인자). 디자인 캔버스 640x360 기준 크기 그대로 찍는다.
//   · 화면이 작으면 k = min((w-8)/640, (h-8)/360) 로 통째로 줄이고 가운데 정렬한다 (최대 2배).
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
    W: 640, H: 360,
    cardX: 92, cardW: 196, cardH: 63, cardPad: 5,
    cardIcon: 20, cardIconX: 18, cardTextX: 46, cardTextScale: 2,
    tileX: 358, tileW: 90, tileGap: 10, tileH: 63, tilePad: 4,
    tileIcon: 34, tileIconY: 6, tileTextY: 44,
    rows: [90, 163, 236],
    head: { x: 24, titleY: 28, titleScale: 2, subY: 50, ruleY: 64, ruleW: 22, right: 616, rightY: 28 },
    // 하단 안내는 창 테두리 안쪽에 둔다 — 예전 textY 344 는 키캡 하단이 359(캔버스 360)에
    // 붙어 화면 맨 아래 테두리에 걸쳤다 (2026-12-18). 12px 올리고 좌우 여백도 넓혔다.
    foot: { lineY: 324, bandY: 325, textY: 332, pad: 32, keyW: 27, keyH: 14, keyPad: 2 },
    confirm: { w: 240, h: 104, pad: 6, btnW: 84, btnH: 20, btnY: 68 }
  }

  var TILES = [
    { id: 'profile', label: '프로필', cmd: '프로필', col: 0, row: 0 },
    { id: 'shop', label: '상점', cmd: '상점', col: 1, row: 0 },
    { id: 'attend', label: '출석', cmd: '출석', col: 0, row: 1 },
    { id: 'mail', label: '우편함', cmd: '우편함', col: 1, row: 1 },
    { id: 'rank', label: '랭킹', cmd: '랭킹', col: 0, row: 2 },
    { id: 'exchange', label: '거래소', cmd: '경매', col: 1, row: 2 }
  ]

  var CARDS = [
    { id: 'resume', label: '계속하기', row: 0, icon: 'ic_play', tex: 'card_off', texHover: 'card_on_hover' },
    { id: 'settings', label: '설정', row: 1, icon: 'ic_gear', tex: 'card_off', texHover: 'card_off_hover' },
    { id: 'quit', label: '나가기', row: 2, icon: 'ic_power', tex: 'card_off', texHover: 'card_off_hover' }
  ]

  var COL = {
    white: (0xFF4A341C | 0),
    mintWhite: (0xFF5A3A14 | 0),
    silver: (0xFF6B4E2A | 0),
    muted: (0xFF8A6B42 | 0),
    key: (0xFF4A341C | 0)
  }

  // ══════════════════════════════════════════════════════════════
  //  텍스처
  // ══════════════════════════════════════════════════════════════
  var TEX = {
    window: 'kubejs:textures/gui/pause_parchment/window.png',
    card_on: 'kubejs:textures/gui/pause_parchment/card_on.png',
    card_on_hover: 'kubejs:textures/gui/pause_parchment/card_on_hover.png',
    card_off: 'kubejs:textures/gui/pause_parchment/card_off.png',
    card_off_hover: 'kubejs:textures/gui/pause_parchment/card_off_hover.png',
    tile: 'kubejs:textures/gui/pause_parchment/tile.png',
    tile_hover: 'kubejs:textures/gui/pause_parchment/tile_hover.png',
    chip: 'kubejs:textures/gui/pause_parchment/chip.png',
    confirm: 'kubejs:textures/gui/pause_parchment/confirm.png',
    pill: 'kubejs:textures/gui/pause_parchment/pill.png',
    pill_hover: 'kubejs:textures/gui/pause_parchment/pill_hover.png',
    pill_on: 'kubejs:textures/gui/pause_parchment/pill_on.png',
    pill_on_hover: 'kubejs:textures/gui/pause_parchment/pill_on_hover.png',
    keycap: 'kubejs:textures/gui/pause_parchment/keycap.png',
    dot: 'kubejs:textures/gui/pause_parchment/dot.png',
    ic_play: 'kubejs:textures/gui/pause_parchment/ic_play.png',
    ic_gear: 'kubejs:textures/gui/pause_parchment/ic_gear.png',
    ic_power: 'kubejs:textures/gui/pause_parchment/ic_power.png',
    ic_profile: 'kubejs:textures/gui/pause_parchment/ic_profile.png',
    ic_shop: 'kubejs:textures/gui/pause_parchment/ic_shop.png',
    ic_attend: 'kubejs:textures/gui/pause_parchment/ic_attend.png',
    ic_mail: 'kubejs:textures/gui/pause_parchment/ic_mail.png',
    ic_rank: 'kubejs:textures/gui/pause_parchment/ic_rank.png',
    ic_exchange: 'kubejs:textures/gui/pause_parchment/ic_exchange.png',
    ic_wifi: 'kubejs:textures/gui/pause_parchment/ic_wifi.png'
  }
  var TEX_SIZE = {
    window: [640, 360],
    card_on: [206, 73], card_on_hover: [206, 73],
    card_off: [206, 73], card_off_hover: [206, 73],
    tile: [98, 71], tile_hover: [98, 71],
    chip: [42, 20], confirm: [252, 116],
    pill: [90, 26], pill_hover: [90, 26], pill_on: [90, 26], pill_on_hover: [90, 26],
    keycap: [31, 18], dot: [7, 7],
    ic_play: [20, 20], ic_gear: [20, 20], ic_power: [20, 20],
    ic_profile: [128, 128], ic_shop: [128, 128], ic_attend: [128, 128],
    ic_mail: [128, 128], ic_rank: [128, 128], ic_exchange: [128, 128], ic_wifi: [13, 13]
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
  var LZ = { k: 1, ox: 0, oy: 0 }

  function layout(sw, sh) {
    // 화면 가장자리 여백 12px — 예전 4px 는 창이 화면 끝에 붙어 보였다 (2026-12-18)
    var k = Math.min((sw - 24) / S.W, (sh - 24) / S.H)
    if (!(k > 0.05)) k = 0.05
    if (k > 2.0) k = 2.0
    LZ.k = k
    LZ.ox = Math.round((sw - S.W * k) / 2)
    LZ.oy = Math.round((sh - S.H * k) / 2)
    return LZ
  }

  function cardRect(i) {
    return { x: S.cardX, y: S.rows[i], w: S.cardW, h: S.cardH }
  }

  function tileRect(t) {
    return {
      x: S.tileX + t.col * (S.tileW + S.tileGap),
      y: S.rows[t.row],
      w: S.tileW,
      h: S.tileH
    }
  }

  function confirmRects() {
    var cw = S.confirm.w, ch = S.confirm.h
    var cx = (S.W - cw) / 2
    var cy = (S.H - ch) / 2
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
      var r = cardRect(CARDS[i].row)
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
  function nowClock() {
    try {
      var d = new Date()
      var hh = d.getHours(), mm = d.getMinutes()
      return (hh < 10 ? '0' + hh : '' + hh) + ':' + (mm < 10 ? '0' + mm : '' + mm)
    } catch (e) { return '' }
  }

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

  function pingMs() {
    try {
      var conn = mc.getConnection()
      var pl = mc.player
      if (!conn || !pl) return -1
      var info = conn.getPlayerInfo(pl.getUUID())
      if (!info) return -1
      var ms = Number(info.getLatency())
      if (!isFinite(ms) || ms < 0) return -1
      return ms
    } catch (e) { return -1 }
  }

  // 우측 상단 — 접속 중인 서버 이름 · 핑 · 시간 (실제 값만 쓴다)
  function drawServerChip(g, font) {
    var H = S.head
    var clock = nowClock()
    var rightEdge = H.right
    var clockW = 0
    if (clock) {
      drawRight(g, font, clock, rightEdge, H.rightY, 1, COL.silver, false)
      clockW = textW(font, clock, 1)
    }
    var wifiX = rightEdge - (clock ? clockW + 5 : 0) - 13
    if (!txBlit(g, 'ic_wifi', wifiX, H.rightY + 1, 13, 13)) {
      fillRect(g, wifiX + 1, H.rightY + 4, 11, 1, (0x996B4E2A | 0))
      fillRect(g, wifiX + 9, H.rightY + 8, 3, 2, (0x996B4E2A | 0))
    }

    var ms = pingMs()
    var chipW = 38
    var chipX = wifiX - 6 - chipW
    if (ms >= 0) {
      if (!txBlit(g, 'chip', chipX - 2, H.rightY - 2, chipW + 4, 20)) {
        roundRect(g, chipX, H.rightY - 1, chipW, 16, 4, (0x99E8D5A8 | 0), (0x66A87C3A | 0))
      }
      drawCenter(g, font, ms + 'ms', chipX + chipW / 2, H.rightY + 3, 1, COL.silver, false)
    } else {
      chipX = wifiX + 6
    }

    drawRight(g, font, 'SERVER: ' + serverName(), chipX - 9, H.rightY, 1, (0xFF6B4E2A | 0), false)
  }

  function drawHeader(g, font) {
    var H = S.head
    drawStrScaled(g, font, 'PAUSE', H.x, H.titleY, H.titleScale, COL.white, false)
    drawStr(g, font, '일시 정지', H.x + 1, H.subY, COL.muted, false)
    fillRect(g, H.x, H.ruleY, H.ruleW, 1, (0xE8A87C3A | 0))
    fillRect(g, H.x + H.ruleW + 5, H.ruleY, 2, 2, (0x78A87C3A | 0))
    fillRect(g, H.x + H.ruleW + 10, H.ruleY, 2, 2, (0x46A87C3A | 0))
    drawServerChip(g, font)
  }

  function drawCard(g, font, card, isHover) {
    var r = cardRect(card.row)
    var pad = S.cardPad
    var key = isHover ? card.texHover : card.tex
    if (!txBlit(g, key, r.x - pad, r.y - pad, r.w + pad * 2, r.h + pad * 2)) {
      var body = (0x9AF2E2B8 | 0)
      var edge = (0x40FFFFFF | 0)
      roundRect(g, r.x, r.y, r.w, r.h, 8, body, isHover ? (0x9AC49448 | 0) : edge)
    }
    var iconKey = card.icon
    if (!txBlit(g, iconKey, r.x + S.cardIconX, r.y + (r.h - S.cardIcon) / 2, S.cardIcon, S.cardIcon)) {
      fillRect(g, r.x + S.cardIconX + 4, r.y + r.h / 2 - 5, 10, 10, (0x66A87C3A | 0))
    }
    drawStrScaled(g, font, card.label, r.x + S.cardTextX, r.y + (r.h - 8 * S.cardTextScale) / 2,
      S.cardTextScale, isHover ? COL.mintWhite : COL.white, false)
    if (card.id === 'resume' && isHover) {
      // 은은한 점 — 천천히 커졌다 작아진다
      var t = 0
      try { t = Date.now() % 1600 } catch (eT) { t = 0 }
      var ph = t / 1600
      var pulse = 0.5 + 0.5 * Math.sin(ph * Math.PI * 2)
      var dsz = 5 + pulse * 3
      var dx = r.x + r.w - 27 - (dsz - 5) / 2
      var dy = r.y + r.h / 2 - dsz / 2
      if (!txBlit(g, 'dot', dx, dy, dsz, dsz)) {
        fillRect(g, r.x + r.w - 27, r.y + r.h / 2 - 2, 4, 4, (0xF0C49448 | 0))
      }
    }
  }

  function drawTile(g, font, t, isHover) {
    var r = tileRect(t)
    var pad = S.tilePad
    var key = isHover ? 'tile_hover' : 'tile'
    if (!txBlit(g, key, r.x - pad, r.y - pad, r.w + pad * 2, r.h + pad * 2)) {
      roundRect(g, r.x, r.y, r.w, r.h, 8, (0xB2F2E2B8 | 0), isHover ? (0xA0C49448 | 0) : (0x46A87C3A | 0))
    }
    var ic = 'ic_' + t.id
    if (!txBlit(g, ic, r.x + (r.w - S.tileIcon) / 2, r.y + S.tileIconY, S.tileIcon, S.tileIcon)) {
      fillRect(g, r.x + r.w / 2 - 8, r.y + S.tileIconY + 3, 16, 16, (0x66A87C3A | 0))
    }
    drawCenter(g, font, t.label, r.x + r.w / 2, r.y + S.tileTextY, 1,
      isHover ? (0xFF5A3A14 | 0) : COL.white, false)
  }

  function drawKeyCap(g, font, x, y, label) {
    var f = S.foot
    if (!txBlit(g, 'keycap', x - f.keyPad, y - 3, f.keyW + f.keyPad * 2, f.keyH + f.keyPad * 2)) {
      roundRect(g, x, y - 2, f.keyW, f.keyH + 1, 3, (0xC0E8D5A8 | 0), (0x66A87C3A | 0))
    }
    drawCenter(g, font, label, x + f.keyW / 2, y, 1, COL.key, false)
  }

  function drawFooter(g, font) {
    var f = S.foot
    drawKeyCap(g, font, f.pad, f.textY, 'ESC')
    drawStr(g, font, '게임으로 돌아가기', f.pad + f.keyW + 8, f.textY, COL.muted, false)

    var rightText = 'UI 숨기기'
    drawRight(g, font, rightText, S.W - f.pad, f.textY, 1, COL.muted, false)
    var keyX = S.W - f.pad - textW(font, rightText, 1) - 8 - f.keyW
    drawKeyCap(g, font, keyX, f.textY, 'TAB')
  }

  function drawConfirm(g, font) {
    fillRect(g, 0, 0, S.W, S.H, (0x703A2812 | 0))
    var c = confirmRects()
    var cp = S.confirm.pad
    if (!txBlit(g, 'confirm', c.cx - cp, c.cy - cp, S.confirm.w + cp * 2, S.confirm.h + cp * 2)) {
      roundRect(g, c.cx, c.cy, S.confirm.w, S.confirm.h, 10, (0xF0F2E2B8 | 0), (0x50A87C3A | 0))
    }
    drawStr(g, font, '게임을 나갈까요?', c.cx + 18, c.cy + 15, COL.white, false)
    var body = '연결을 끊고 타이틀 화면으로 돌아갑니다.'
    try { if (mc.hasSingleplayerServer()) body = '월드를 저장하고 타이틀 화면으로 돌아갑니다.' } catch (eB) {}
    drawStr(g, font, body, c.cx + 18, c.cy + 33, COL.muted, false)

    var okHover = hoverId === 'confirm_ok'
    var cancelHover = hoverId === 'confirm_cancel'
    if (!txBlit(g, okHover ? 'pill_on_hover' : 'pill', c.ok.x - 3, c.ok.y - 3, c.ok.w + 6, c.ok.h + 6)) {
      roundRect(g, c.ok.x, c.ok.y, c.ok.w, c.ok.h, 5, (0xCCF2E2B8 | 0),
        okHover ? (0xC8A87C3A | 0) : (0x66A87C3A | 0))
    }
    drawCenter(g, font, '나가기', c.ok.x + c.ok.w / 2, c.ok.y + 6, 1,
      okHover ? (0xFF5A3A14 | 0) : COL.silver, false)

    if (!txBlit(g, cancelHover ? 'pill_hover' : 'pill', c.cancel.x - 3, c.cancel.y - 3,
      c.cancel.w + 6, c.cancel.h + 6)) {
      roundRect(g, c.cancel.x, c.cancel.y, c.cancel.w, c.cancel.h, 5, (0xCCF2E2B8 | 0),
        cancelHover ? (0xC8A87C3A | 0) : (0x66A87C3A | 0))
    }
    drawCenter(g, font, '취소', c.cancel.x + c.cancel.w / 2, c.cancel.y + 6, 1,
      cancelHover ? (0xFF5A3A14 | 0) : COL.silver, false)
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

        // 배경이 밝아도 헤더·하단이 읽히게 위아래만 살짝 더 어둡게 (화면 전체 기준)
        vgrad(g, 0, 0, sw, sh * 0.27, (0x26000000 | 0), (0x00000000 | 0))
        vgrad(g, 0, sh * 0.86, sw, sh * 0.14, (0x00000000 | 0), (0x1A000000 | 0))
        // 하단 안내 띠 — 창 폭이 남아도 화면 끝까지 (딱 떨어지는 세로 경계가 보이지 않게)
        var footPx = L.oy + S.foot.lineY * k
        fillRect(g, 0, footPx, sw, 1, (0x1CA87C3A | 0))
        fillRect(g, 0, footPx + k, sw, sh - (footPx + k) + 1, (0x00000000 | 0))

        var font = this.font
        try {
          g.pose().pushPose()
          g.pose().translate(L.ox, L.oy, 0)
          if (k !== 1) g.pose().scale(k, k, 1)
        } catch (ePose) {}

        if (!txBlit(g, 'window', 0, 0, S.W, S.H)) {
          roundRect(g, 2, 2, S.W - 4, S.H - 4, 14, (0xFFD8B67C | 0), (0xFF6E4E26 | 0))
          roundRect(g, 12, 12, S.W - 24, S.H - 24, 11, (0xFFFAECC8 | 0), (0xFFA87C3A | 0))
        }
        drawHeader(g, font)

        var i = 0
        for (i = 0; i < CARDS.length; i++) {
          drawCard(g, font, CARDS[i], hoverId === CARDS[i].id)
        }
        for (i = 0; i < TILES.length; i++) {
          drawTile(g, font, TILES[i], hoverId === ('tile:' + TILES[i].id))
        }
        drawFooter(g, font)
        if (confirmOpen) drawConfirm(g, font)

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

  console.info(logTag + 'ESC 메뉴(양피지 v1) 준비 완료 — 텍스처 ' +
    Object.keys(TEX).length + '종 · 타일 6개 · 카드 3개')
})()
