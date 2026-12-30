// kubejs/client_scripts/ItemRename_Client_v1.js
// ══════════════════════════════════════════════════════════════════════
//  /이름변경 — 손에 든 아이템 이름 변경창 (클라이언트 UI)
//
//  v1 (2026-12-19) — 새 기능
//    · 서버가 ir:open 을 보내면 다크 베이지 & 올리브 양피지 톤의 작은 모달이 뜬다.
//      (인벤토리 · 파티 · 우편함 · 그룹 보이스와 같은 party_parchment 틀·닫기·단추 텍스처)
//    · 구성 (설계 320 x 220)
//        머리말  '아이템 이름 변경' + 설명 + [커스텀 이름 / 기본 이름] 배지 + ✕
//        아이템 카드  아이콘 칸 + 기본 이름 · 현재 이름 · 바뀔 이름(실시간 미리보기)
//        입력칸  EditBox (최대 32자 · 한글/영문 · Enter 로 바로 적용)
//        안내줄  오류 메시지 / 이름 규칙 안내
//        단추    [초기화] [취소] [변경하기]
//        꼬리말  Enter 적용 · ESC 닫기
//    · 동작
//        [변경하기] · Enter  → ir:act { act:'apply', token, name }
//        [초기화]            → ir:act { act:'reset', token }   (원래 이름으로)
//        [취소] · ✕ · ESC    → ir:act { act:'close', token } 후 닫기
//        ir:result ok=1 → 닫기 (서버가 채팅으로 결과 안내) · ok=0 → 창 안 빨간 줄에 오류 표시
//    · 이름 표시는 클라이언트 언어로 보정한다 — 서버 호버명은 영어일 수 있어서
//      손에 든 스택의 CUSTOM_NAME 만 뺀 복사본에서 한국어 기본 이름을 읽는다.
//    · 텍스처가 없거나 blit 이 실패하면 그 조각만 fill 그리기로 폴백한다.
//
// 필요: kubejs/startup_scripts/ItemRename_Shared_v1.js · server_scripts/ItemRename_Server_v1.js
//
// 규칙 (다른 UI 스크립트와 같다)
//   · 설계 좌표 = GUI 논리 픽셀 1:1 · 8자리 색은 | 0 · drawString 시그니처 명시
//   · 텍스처는 11인자 blit — (x,y,w,h,u,v,sw,sh,texW,texH)
//   · let/const · 블록 스코프 var 금지 (모든 var 는 함수 맨 위)
// ══════════════════════════════════════════════════════════════════════
(() => {
  var S = global.ItemRenameShared
  if (!S) {
    console.error('[ItemRename] kubejs/startup_scripts/ItemRename_Shared_v1.js 가 없습니다. 파일을 넣고 게임을 "재시작"하세요.')
    return
  }
  var logTag = '[ItemRename] '
  var ACT = S.ACT

  var mc = null
  try { mc = Java.loadClass('net.minecraft.client.Minecraft').getInstance() } catch (e0) { mc = null }
  if (!mc) {
    console.error(logTag + 'Minecraft 인스턴스를 얻지 못했습니다.')
    return
  }
  var McScreen = null
  try { McScreen = Java.loadClass('net.minecraft.client.gui.screens.Screen') } catch (e1) { McScreen = null }
  if (!McScreen) {
    console.error(logTag + 'Screen 클래스를 읽지 못했습니다.')
    return
  }
  var McEditBox = null
  try { McEditBox = Java.loadClass('net.minecraft.client.gui.components.EditBox') } catch (e2) { McEditBox = null }
  var McSoundEvents = null
  try { McSoundEvents = Java.loadClass('net.minecraft.sounds.SoundEvents') } catch (e3) { McSoundEvents = null }
  var McSimpleSound = null
  try { McSimpleSound = Java.loadClass('net.minecraft.client.resources.sounds.SimpleSoundInstance') } catch (e4) { McSimpleSound = null }
  var McDataComponents = null
  try { McDataComponents = Java.loadClass('net.minecraft.core.component.DataComponents') } catch (e5) { McDataComponents = null }

  // ══════════════════════════════════════════════════════════════
  // 0. 배치 — 설계 좌표 320 x 220 (인벤토리 · 파티와 같은 픽셀)
  // ══════════════════════════════════════════════════════════════
  var W = 320
  var H = 220
  var M = { x: 0, y: 0, w: W, h: H }
  var HDR = {
    titleX: 18, titleY: 11, titleScale: 1.5, subX: 18, subY: 31,
    closeX: W - 30, closeY: 10, closeSize: 18,
    badgeRight: W - 36, badgeY: 12, badgeH: 15,
    divY: 46, divX0: 16, divX1: W - 16
  }
  var CARD = { x: 16, y: 54, w: W - 32, h: 58 }
  var SLOT = { x: 24, y: 63, w: 40, h: 40, cx: 44, cy: 83, scale: 2.0 }
  var ROW = { labelX: 72, valueX: 122, y1: 62, y2: 76, y3: 90, valueMax: 174 }
  var IN = {
    labelY: 119, x: 16, y: 133, w: W - 32, h: 24,
    padX: 10, padY: 8, boxH: 10, counterRight: W - 18
  }
  var MSG = { x: 18, y: 162, maxW: W - 36 }
  var BTN = { y: 177, h: 22 }
  var B_RESET = { x: 16, w: 76 }
  var B_CANCEL = { x: 100, w: 76 }
  var B_APPLY = { x: 184, w: 120 }
  var FOOT = { y: 203 }

  // ══════════════════════════════════════════════════════════════
  // 1. 팔레트 — 다크 베이지 & 올리브 (life_parchment · party_parchment 와 같은 값)
  // ══════════════════════════════════════════════════════════════
  var C = {
    ink: (0xFF2E2A22 | 0), inkSoft: (0xFF57503F | 0), inkFaint: (0xFF7A7260 | 0),
    paper: (0xFFC5B9A1 | 0), paperHi: (0xFFD6CCB7 | 0), paperDk: (0xFFB6AA92 | 0),
    sand: (0xFFD6CCB7 | 0), card: (0xFFD0C5AF | 0),
    line: (0xFF6E6654 | 0), edgeDark: (0xFF4A4232 | 0),
    offwhite: (0xFFF4F1EA | 0), cream: (0xFFFFF9EC | 0),
    sage: (0xFF506B3E | 0), sageHi: (0xFF92B27A | 0), sageDk: (0xFF33462A | 0), sageDeep: (0xFF3D562F | 0),
    sageLight: (0xFFCDE6B6 | 0),
    terra: (0xFFB8968A | 0), red: (0xFFA1453C | 0),
    dim: (0xB316130E | 0), shadow: (0x66000000 | 0),
    lineSoft: (0x886E6654 | 0), hiLine: (0x66F7F0E0 | 0),
    slotBg: (0xFFC9BEA8 | 0), fieldBg: (0xFFD8CEBA | 0)
  }

  // ══════════════════════════════════════════════════════════════
  // 2. 텍스처 — party_parchment (틀 · 닫기) 재사용 · 없으면 fill 폴백
  // ══════════════════════════════════════════════════════════════
  var PP = 'kubejs:textures/gui/party_parchment/'
  var TEX = {
    frame: PP + 'frame.png',
    close: PP + 'close.png',
    closeHover: PP + 'close_hover.png'
  }
  var TEX_SIZE = { frame: [512, 512], close: [36, 36], closeHover: [36, 36] }
  var TEX_SCALE = { frame: 2, close: 2, closeHover: 2 }
  // frame.png 9조각 — [x, y, 모서리 c, 변 e] (설계 px)
  var N9 = {
    win: [0, 0, 14, 16],
    shadow: [0, 48, 14, 8],
    card: [48, 0, 9, 10],
    panel: [144, 0, 7, 8],
    field: [170, 0, 5, 8],
    btn: [116, 48, 6, 8],
    btnHover: [140, 48, 6, 8],
    btnSage: [164, 48, 6, 8],
    btnSageHover: [188, 48, 6, 8],
    btnDanger: [212, 48, 6, 8],
    btnDangerHover: [236, 48, 6, 8],
    pillSage: [0, 84, 5, 6],
    pillNeutral: [20, 84, 5, 6]
  }
  var TX = { tried: false, map: {} }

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
      if (!rm) {
        TX.tried = false
        return
      }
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

  function txBlit(g, key, dx, dy, dw, dh, u, v, sw, sh) {
    if (!TX.tried) txInit()
    var rl = TX.map[key]
    var sz = TEX_SIZE[key]
    if (!rl || !sz) return false
    dx = Math.round(dx); dy = Math.round(dy)
    dw = Math.round(dw); dh = Math.round(dh)
    if (dw <= 0 || dh <= 0 || sw <= 0 || sh <= 0) return true
    var sc = TEX_SCALE[key] || 1
    try {
      g.blit(rl, dx, dy, dw, dh, u * sc, v * sc, sw * sc, sh * sc, sz[0], sz[1])
      return true
    } catch (e) {
      delete TX.map[key]
      console.error(logTag + '텍스처 blit 실패(' + key + ') → 기본 그리기로 전환: ' + e)
      return false
    }
  }

  function txSprite(g, key, x, y, w, h) {
    var sz = TEX_SIZE[key]
    if (!sz) return false
    var sc = TEX_SCALE[key] || 1
    return txBlit(g, key, x, y, w, h, 0, 0, sz[0] / sc, sz[1] / sc)
  }

  function txNineReg(g, key, reg, x, y, w, h) {
    if (!reg) return false
    var sx = reg[0], sy = reg[1], c = reg[2], e = reg[3]
    x = Math.round(x); y = Math.round(y); w = Math.round(w); h = Math.round(h)
    if (w <= 0 || h <= 0) return true
    var full = 2 * c + e
    if (w < 2 * c + 2 || h < 2 * c + 2) return txBlit(g, key, x, y, w, h, sx, sy, full, full)
    var mw = w - 2 * c
    var mh = h - 2 * c
    if (!txBlit(g, key, x, y, c, c, sx, sy, c, c)) return false
    if (!txBlit(g, key, x + w - c, y, c, c, sx + c + e, sy, c, c)) return false
    if (!txBlit(g, key, x, y + h - c, c, c, sx, sy + c + e, c, c)) return false
    if (!txBlit(g, key, x + w - c, y + h - c, c, c, sx + c + e, sy + c + e, c, c)) return false
    if (!txBlit(g, key, x + c, y, mw, c, sx + c, sy, e, c)) return false
    if (!txBlit(g, key, x + c, y + h - c, mw, c, sx + c, sy + c + e, e, c)) return false
    if (!txBlit(g, key, x, y + c, c, mh, sx, sy + c, c, e)) return false
    if (!txBlit(g, key, x + w - c, y + c, c, mh, sx + c + e, sy + c, c, e)) return false
    if (!txBlit(g, key, x + c, y + c, mw, mh, sx + c, sy + c, e, e)) return false
    return true
  }

  function txNine(g, key, name, x, y, w, h) {
    return txNineReg(g, key, N9[name], x, y, w, h)
  }

  // ══════════════════════════════════════════════════════════════
  // 3. 그리기 기본
  // ══════════════════════════════════════════════════════════════
  function fillRect(g, x, y, w, h, col) {
    if (w <= 0 || h <= 0) return
    try { g.fill(Math.round(x), Math.round(y), Math.round(x + w), Math.round(y + h), (col | 0)) } catch (e) {}
  }

  var GRAD_OK = true
  function vgrad(g, x, y, w, h, topC, botC) {
    if (w <= 0 || h <= 0) return
    if (GRAD_OK) {
      try {
        g.fillGradient(Math.round(x), Math.round(y), Math.round(x + w), Math.round(y + h), topC | 0, botC | 0)
        return
      } catch (e) {
        GRAD_OK = false
        console.error(logTag + 'fillGradient 불가 → 단색: ' + e)
      }
    }
    fillRect(g, x, y, w, h, topC)
  }

  function roundRect(g, x, y, w, h, r, body, edge) {
    if (w <= 0 || h <= 0) return
    fillRect(g, x + r, y, w - r * 2, h, body)
    fillRect(g, x, y + r, r, h - r * 2, body)
    fillRect(g, x + w - r, y + r, r, h - r * 2, body)
    if (edge === undefined || edge === null) return
    fillRect(g, x + r, y, w - r * 2, 1, edge)
    fillRect(g, x + r, y + h - 1, w - r * 2, 1, edge)
    fillRect(g, x, y + r, 1, h - r * 2, edge)
    fillRect(g, x + w - 1, y + r, 1, h - r * 2, edge)
  }

  function boxBorder(g, x, y, w, h, col) {
    fillRect(g, x, y, w, 1, col)
    fillRect(g, x, y + h - 1, w, 1, col)
    fillRect(g, x, y, 1, h, col)
    fillRect(g, x + w - 1, y, 1, h, col)
  }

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

  function drawStrScaled(g, font, text, x, y, sc, color, shadow) {
    var s = Number(sc)
    if (!s || s === 1) { drawStr(g, font, text, x, y, color, shadow); return }
    try {
      g.pose().pushPose()
      g.pose().translate(Math.round(x), Math.round(y), 0)
      g.pose().scale(s, s, 1)
      drawStr(g, font, text, 0, 0, color, shadow)
      g.pose().popPose()
    } catch (e) {
      drawStr(g, font, text, x, y, color, shadow)
    }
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

  function drawRight(g, font, text, right, y, sc, color, shadow) {
    drawStrScaled(g, font, text, right - textW(font, text, sc), y, sc, color, shadow)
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

  function gemDot(g, cx, cy, r, col) {
    fillRect(g, cx - 1, cy - r, 3, r * 2 + 1, col)
    fillRect(g, cx - r, cy - 1, r * 2 + 1, 3, col)
  }

  function hit(mx, my, x, y, w, h) {
    return mx >= x && mx < x + w && my >= y && my < y + h
  }

  // 버튼 — 9조각 텍스처 + 가운데 글자
  function button(g, font, key, keyHover, x, y, w, h, label, hov, enabled, colText) {
    var key2 = hov ? keyHover : key
    if (!txNine(g, 'frame', enabled ? key2 : 'btn', x, y, w, h)) {
      roundRect(g, x, y, w, h, 4, hov ? C.paperHi : C.paper, C.edgeDark)
    }
    var tc = colText === undefined || colText === null ? (enabled ? C.ink : C.inkFaint) : colText
    if (!enabled) tc = C.inkFaint
    drawCenter(g, font, fit(font, label, w - 8), x + w / 2, y + Math.round((h - 9) / 2), 1, tc, false)
  }

  function drawItemScaled(g, stk, cx, cy, scale) {
    var half = 8 * scale
    if (!stk) return
    try {
      g.pose().pushPose()
      g.pose().translate(cx - half, cy - half, 0)
      g.pose().scale(scale, scale, 1)
      g.renderItem(stk, 0, 0)
      g.pose().popPose()
    } catch (e) {
      try { g.pose().popPose() } catch (e2) {}
    }
  }

  function sound(name, pitch) {
    try { var ra = (typeof global !== 'undefined' && global) ? global.RaksAudio : null; if (ra && ra.cli && typeof ra.cli.playUi === 'function') return ra.cli.playUi(name, pitch) } catch (eRa) {}   // 🔊 18번 사운드 믹서: UI 배율(0~100%) 곱해 재생 — 실패/음소거 시 아래 원래 경로
    try {
      var ev = McSoundEvents ? McSoundEvents[name] : null
      if (ev && typeof ev.value === 'function') ev = ev.value()
      if (!ev) return
      mc.getSoundManager().play(McSimpleSound.forUI(ev, pitch || 1.0))
    } catch (e) {}
  }

  // ══════════════════════════════════════════════════════════════
  // 4. 상태 · 패킷 읽기
  // ══════════════════════════════════════════════════════════════
  var LAY = { k: 1, ox: 0, oy: 0 }
  var currentScreen = null
  var editBox = null
  var clickPool = []
  var lastRaw = null
  var iconCache = null

  var st = {
    open: false, token: '', itemId: '', count: 1,
    baseName: '', currentName: '', hasCustom: false,
    maxLen: S.MAX_LEN, prefill: '', err: '', busy: false, busyAt: 0,
    preview: '', rawLen: 0, openedAt: 0
  }

  function dStr(d, key, defVal) {
    if (!d) return defVal || ''
    try {
      if (typeof d.getString === 'function') {
        var v = String(d.getString(key) || '')
        if (v) return v
      }
    } catch (e) {}
    var raw = ''
    try { var t = d[key]; if (t !== undefined && t !== null) raw = String(t) } catch (e2) { raw = '' }
    if (raw.length >= 2 && raw.charAt(0) === '"' && raw.charAt(raw.length - 1) === '"') raw = raw.substring(1, raw.length - 1)
    if (!raw && defVal !== undefined) return defVal
    return raw
  }

  function dNum(d, key, defVal) {
    if (!d) return defVal
    try {
      if (typeof d.getDouble === 'function') {
        if (typeof d.contains !== 'function' || d.contains(key)) {
          var n = Number(d.getDouble(key))
          if (isFinite(n)) return n
        }
      }
    } catch (e) {}
    try {
      var v = Number(d[key])
      if (isFinite(v)) return v
    } catch (e2) {}
    return defVal
  }

  // ── 손에 든 스택 · 클라이언트 언어 이름 ────────────────────────
  function localMain() {
    var stk = null
    try { stk = mc.player.getMainHandItem() } catch (e) { stk = null }
    if (!stk) { try { stk = mc.player.mainHandItem } catch (e2) { stk = null } }
    if (!stk) return null
    try { if (stk.isEmpty && stk.isEmpty()) return null } catch (e3) {}
    return stk
  }

  function idOfStack(stk) {
    try { var s = String(stk.id); if (s && s !== 'undefined' && s !== 'null') return s } catch (e) {}
    return ''
  }

  function localNames(state) {
    var out = { ok: false, base: state.baseName, cur: state.currentName }
    var stk = localMain()
    if (!stk) return out
    var lid = idOfStack(stk)
    if (state.itemId && lid && lid !== state.itemId) return out
    try {
      out.cur = String(stk.getHoverName().getString())
      var copy = null
      try { copy = stk.copy() } catch (e1) { copy = null }
      if (copy && McDataComponents && McDataComponents.CUSTOM_NAME) {
        try { copy.remove(McDataComponents.CUSTOM_NAME) } catch (e2) {}
      }
      var src = copy || stk
      out.base = String(src.getHoverName().getString())
      out.ok = true
    } catch (e) {}
    return out
  }

  function iconStackOf() {
    var stk = localMain()
    if (stk && st.itemId && idOfStack(stk) === st.itemId) return stk
    if (iconCache && iconCache.id === st.itemId) return iconCache
    var made = null
    try { made = Item.of(st.itemId) } catch (e) { made = null }
    if (made && !(made.isEmpty && made.isEmpty())) { iconCache = made; return made }
    return null
  }

  // ══════════════════════════════════════════════════════════════
  // 5. 동작
  // ══════════════════════════════════════════════════════════════
  function sendAct(data) {
    try { mc.player.sendData(S.PACKET_ACT, data) } catch (e) {
      console.error(logTag + '동작 전송 실패: ' + e)
    }
  }

  function applyOpen(data) {
    st.open = true
    st.token = S.unesc(dStr(data, 'token', ''))
    st.itemId = S.unesc(dStr(data, 'itemId', ''))
    st.count = Math.max(1, Math.floor(dNum(data, 'count', 1)))
    st.baseName = S.unesc(dStr(data, 'baseName', ''))
    st.currentName = S.unesc(dStr(data, 'currentName', ''))
    st.hasCustom = (dStr(data, 'hasCustom', '0') === '1')
    var ml = Math.floor(dNum(data, 'maxLen', S.MAX_LEN))
    st.maxLen = (ml > 0 && ml <= 64) ? ml : S.MAX_LEN
    st.err = ''
    st.busy = false
    st.busyAt = 0
    st.openedAt = Date.now()
    st.preview = ''
    st.rawLen = 0
    iconCache = null
    var ln = localNames(st)
    if (ln.ok) {
      if (ln.base) st.baseName = ln.base
      if (st.hasCustom && ln.cur) st.currentName = ln.cur
    }
    if (!st.hasCustom) st.currentName = st.baseName
    st.prefill = st.hasCustom ? st.currentName : ''
    lastRaw = null
    openScreen()
  }

  function openScreen() {
    var scr = makeScreen()
    currentScreen = scr
    try { mc.setScreen(scr) } catch (e) {
      console.error(logTag + '화면 열기 실패: ' + e)
      currentScreen = null
      st.open = false
    }
  }

  function closeScreen(notify) {
    if (notify) sendAct({ act: ACT.CLOSE, token: S.esc(st.token) })
    try { mc.setScreen(null) } catch (e) {}
    currentScreen = null
    editBox = null
    st.open = false
    st.busy = false
    st.busyAt = 0
  }

  function doApply() {
    if (!st.open) return
    if (st.busy) return
    var raw = editBox ? String(editBox.getValue() || '') : ''
    var clean = S.cleanName(raw)
    st.preview = clean
    if (!clean) {
      st.err = '이름을 입력해 주세요.'
      sound('UI_BUTTON_CLICK', 0.6)
      return
    }
    st.err = ''
    st.busy = true
    st.busyAt = Date.now()
    sound('UI_BUTTON_CLICK', 1.1)
    sendAct({ act: ACT.APPLY, token: S.esc(st.token), name: S.esc(clean) })
  }

  function doReset() {
    if (!st.open || st.busy) return
    if (!st.hasCustom) {
      st.err = '이미 원래 이름입니다.'
      sound('UI_BUTTON_CLICK', 0.6)
      return
    }
    st.err = ''
    st.busy = true
    st.busyAt = Date.now()
    sound('UI_BUTTON_CLICK', 0.95)
    sendAct({ act: ACT.RESET, token: S.esc(st.token) })
  }

  function doCancel() {
    if (!st.open) return
    if (st.busy) return
    sound('UI_BUTTON_CLICK', 0.9)
    closeScreen(true)
  }

  function handleClick(kind) {
    if (kind === 'close') return doCancel()
    if (kind === 'cancel') return doCancel()
    if (kind === 'reset') return doReset()
    if (kind === 'apply') return doApply()
  }

  function onResult(data) {
    var ok = (dStr(data, 'ok', '0') === '1')
    var msg = S.unesc(dStr(data, 'msg', ''))
    if (ok) {
      sound('UI_BUTTON_CLICK', 1.25)
      closeScreen(false)
    } else {
      st.busy = false
      st.busyAt = 0
      st.err = msg || '이름을 바꾸지 못했습니다.'
      sound('UI_BUTTON_CLICK', 0.6)
    }
  }

  // ══════════════════════════════════════════════════════════════
  // 6. 입력칸 (EditBox) · 배치
  // ══════════════════════════════════════════════════════════════
  function newBox(screen, x, y, w, h, maxLen, value) {
    if (!McEditBox) return null
    var b = new McEditBox(screen.font, Math.round(x), Math.round(y), Math.round(w), Math.round(h), Text.of(''))
    try { b.setMaxLength(maxLen) } catch (e1) {}
    try { b.setValue(String(value || '')) } catch (e2) {}
    try { b.setBordered(false) } catch (e3) {}
    try { b.setTextColor(C.ink) } catch (e4) {}
    try { b.setTextShadow(false) } catch (e5) {}
    return b
  }

  function layout(sw, sh) {
    var k = 1
    var availW = sw - 12
    var availH = sh - 8
    if (W > availW || H > availH) {
      k = Math.min(availW / W, availH / H)
      if (k < 0.45) k = 0.45
    }
    LAY.k = k
    LAY.ox = Math.round((sw - W * k) / 2)
    LAY.oy = Math.round((sh - H * k) / 2)
    return LAY
  }

  function placeBox(b, L, x, y, w, h) {
    if (!b) return
    var px = Math.round(L.ox + x * L.k)
    var py = Math.round(L.oy + y * L.k)
    var pw = Math.max(8, Math.round(w * L.k))
    var ph = Math.max(6, Math.round(h * L.k))
    try { b.setX(px) } catch (e1) { try { b.x = px } catch (e2) {} }
    try { b.setY(py) } catch (e3) { try { b.y = py } catch (e4) {} }
    try { b.setWidth(pw) } catch (e5) { try { b.width = pw } catch (e6) {} }
    try { b.setHeight(ph) } catch (e7) { try { b.height = ph } catch (e8) {} }
  }

  function syncBox(screen) {
    if (!screen || !editBox) return
    var L = layout(screen.width, screen.height)
    placeBox(editBox, L, IN.x + IN.padX, IN.y + IN.padY, IN.w - IN.padX * 2, IN.boxH)
  }

  function drawBox(g, b, mx, my) {
    if (!b) return
    var vis = true
    try { vis = b.visible !== false } catch (e) {}
    if (!vis) return
    try { b.render(g, mx, my, 0) } catch (e1) {}
  }

  function boxAt(b, mx, my) {
    if (!b) return false
    var vis = true
    try { vis = b.visible !== false } catch (e) {}
    if (!vis) return false
    try { return !!b.isMouseOver(mx, my) } catch (e1) {}
    return false
  }

  function boxFocused() {
    try { return !!(currentScreen && editBox && currentScreen.getFocused() === editBox) } catch (e) {}
    return false
  }

  // ══════════════════════════════════════════════════════════════
  // 7. 그리기
  // ══════════════════════════════════════════════════════════════
  function drawWindow(g) {
    if (!txNine(g, 'frame', 'shadow', M.x - 6, M.y - 4, M.w + 12, M.h + 10)) {
      fillRect(g, M.x - 4, M.y + 2, M.w + 8, M.h + 2, C.shadow)
    }
    if (!txNine(g, 'frame', 'win', M.x, M.y, M.w, M.h)) {
      vgrad(g, M.x, M.y, M.w, M.h, C.paperHi, C.paperDk)
      boxBorder(g, M.x, M.y, M.w, M.h, C.edgeDark)
      boxBorder(g, M.x + 4, M.y + 4, M.w - 8, M.h - 8, C.line)
    }
  }

  function drawHeader(g, font, mx, my) {
    var h = HDR
    drawStrScaled(g, font, '아이템 이름 변경', h.titleX, h.titleY, h.titleScale, C.ink, false)
    drawStr(g, font, '손에 든 아이템의 이름을 바꿉니다', h.subX, h.subY, C.inkSoft, false)

    // 상태 배지 (오른쪽 · 닫기 왼쪽)
    var bText = st.hasCustom ? '커스텀 이름' : '기본 이름'
    var bKind = st.hasCustom ? 'pillSage' : 'pillNeutral'
    var bw = Math.max(34, Math.round(textW(font, bText)) + 20)
    var bx = Math.round(h.badgeRight - bw)
    if (!txNine(g, 'frame', bKind, bx, h.badgeY, bw, h.badgeH)) {
      roundRect(g, bx, h.badgeY, bw, h.badgeH, h.badgeH / 2, st.hasCustom ? C.sage : C.inkFaint, C.edgeDark)
    }
    gemDot(g, bx + 8, h.badgeY + Math.round(h.badgeH / 2), 2, st.hasCustom ? C.sageLight : C.cream)
    drawStr(g, font, fit(font, bText, bw - 18), bx + 14, h.badgeY + Math.round((h.badgeH - 9) / 2), C.cream, false)

    // 닫기 — 텍스처 단추
    var cb = { x: h.closeX, y: h.closeY, w: h.closeSize, h: h.closeSize }
    var chov = hit(mx, my, cb.x, cb.y, cb.w, cb.h)
    if (!txSprite(g, chov ? 'closeHover' : 'close', cb.x, cb.y, cb.w, cb.h)) {
      roundRect(g, cb.x, cb.y, cb.w, cb.h, 4, chov ? C.terra : C.inkSoft, C.edgeDark)
      drawCenter(g, font, '✕', cb.x + cb.w / 2, cb.y + 5, 1, C.cream, false)
    }
    clickPool.push({ x: cb.x, y: cb.y, w: cb.w, h: cb.h, kind: 'close' })

    // 구분선
    fillRect(g, h.divX0, h.divY, h.divX1 - h.divX0, 1, C.lineSoft)
    fillRect(g, h.divX0, h.divY + 1, h.divX1 - h.divX0, 1, C.hiLine)
  }

  function drawItemCard(g, font) {
    var cd = CARD
    if (!txNine(g, 'frame', 'card', cd.x, cd.y, cd.w, cd.h)) {
      roundRect(g, cd.x, cd.y, cd.w, cd.h, 6, C.sand, C.line)
    }
    // 아이콘 칸
    var sl = SLOT
    roundRect(g, sl.x, sl.y, sl.w, sl.h, 6, C.slotBg, C.line)
    boxBorder(g, sl.x + 1, sl.y + 1, sl.w - 2, sl.h - 2, (0x66F7F0E0 | 0))
    var iconStk = iconStackOf()
    if (iconStk) drawItemScaled(g, iconStk, sl.cx, sl.cy, sl.scale)
    else drawCenter(g, font, '?', sl.cx, sl.y + 15, 1, C.inkFaint, false)

    // 세 줄 — 기본 이름 / 현재 이름 / 바뀔 이름(실시간 미리보기)
    var lx = ROW.labelX
    var vx = ROW.valueX
    var vm = ROW.valueMax
    drawStr(g, font, '기본 이름', lx, ROW.y1, C.inkSoft, false)
    drawStr(g, font, fit(font, st.baseName || st.itemId || '—', vm), vx, ROW.y1, C.ink, false)
    drawStr(g, font, '현재 이름', lx, ROW.y2, C.inkSoft, false)
    if (st.hasCustom) drawStr(g, font, fit(font, st.currentName || '—', vm), vx, ROW.y2, C.sageDeep, false)
    else drawStr(g, font, '기본 이름 그대로', vx, ROW.y2, C.inkFaint, false)
    drawStr(g, font, '바뀔 이름', lx, ROW.y3, C.inkSoft, false)
    if (st.preview) drawStr(g, font, fit(font, st.preview, vm), vx, ROW.y3, C.sageDeep, false)
    else drawStr(g, font, '—', vx, ROW.y3, C.inkFaint, false)
  }

  function drawInput(g, font, raw) {
    var inp = IN
    drawStr(g, font, '새 이름', inp.x + 2, inp.labelY, C.ink, false)
    var cnt = String(raw.length) + ' / ' + String(st.maxLen)
    drawRight(g, font, cnt, inp.counterRight, inp.labelY, 1, raw.length >= st.maxLen ? C.red : C.inkFaint, false)
    if (!txNine(g, 'frame', 'field', inp.x, inp.y, inp.w, inp.h)) {
      roundRect(g, inp.x, inp.y, inp.w, inp.h, 4, C.fieldBg, C.line)
      boxBorder(g, inp.x, inp.y, inp.w, inp.h, C.line)
    }
    if (boxFocused()) boxBorder(g, inp.x + 1, inp.y + 1, inp.w - 2, inp.h - 2, C.sage)
    if (!raw) drawStr(g, font, '바꿀 이름을 입력하세요', inp.x + inp.padX + 1, inp.y + inp.padY, C.inkFaint, false)
  }

  function drawMessage(g, font) {
    if (st.err) {
      drawStr(g, font, fit(font, st.err, MSG.maxW), MSG.x, MSG.y, C.red, false)
    } else {
      drawStr(g, font, fit(font, '최대 32자 · 색상 코드(§, &)와 제어문자는 지워집니다', MSG.maxW), MSG.x, MSG.y, C.inkFaint, false)
    }
  }

  function drawButtons(g, font, mx, my) {
    var y = BTN.y
    var h = BTN.h
    var canApply = !!st.preview && !st.busy
    var canReset = st.hasCustom && !st.busy
    var hovR = hit(mx, my, B_RESET.x, y, B_RESET.w, h)
    button(g, font, 'btn', 'btnHover', B_RESET.x, y, B_RESET.w, h, '초기화', hovR, canReset, C.ink)
    clickPool.push({ x: B_RESET.x, y: y, w: B_RESET.w, h: h, kind: 'reset' })
    var hovC = hit(mx, my, B_CANCEL.x, y, B_CANCEL.w, h)
    button(g, font, 'btn', 'btnHover', B_CANCEL.x, y, B_CANCEL.w, h, '취소', hovC, !st.busy, C.ink)
    clickPool.push({ x: B_CANCEL.x, y: y, w: B_CANCEL.w, h: h, kind: 'cancel' })
    var hovA = hit(mx, my, B_APPLY.x, y, B_APPLY.w, h)
    button(g, font, 'btnSage', 'btnSageHover', B_APPLY.x, y, B_APPLY.w, h, st.busy ? '적용 중…' : '변경하기', hovA, canApply, C.offwhite)
    clickPool.push({ x: B_APPLY.x, y: y, w: B_APPLY.w, h: h, kind: 'apply' })
  }

  function drawFooter(g, font) {
    drawCenter(g, font, 'Enter 적용 · ESC 닫기', W / 2, FOOT.y, 1, C.inkFaint, false)
  }

  // ══════════════════════════════════════════════════════════════
  // 8. 화면 클래스
  // ══════════════════════════════════════════════════════════════
  function makeScreen() {
    var scr = new JavaAdapter(McScreen, {
      init() {
        this.super$init()
        var keep = (editBox && typeof editBox.getValue === 'function') ? String(editBox.getValue() || '') : st.prefill
        editBox = newBox(this, 0, 0, 10, 10, st.maxLen, keep)
        syncBox(this)
        try { if (editBox) this.setFocused(editBox) } catch (eF) {}
      },

      renderBackground(g, mx, my, pt) {
        this.super$renderBackground(g, mx, my, pt)
      },

      render(g, mx, my, pt) {
        try {
          var font = this.font
          var L = layout(this.width, this.height)
          var k = L.k
          var vmx = (mx - L.ox) / k
          var vmy = (my - L.oy) / k
          syncBox(this)
          var raw = editBox ? String(editBox.getValue() || '') : ''
          if (raw !== lastRaw) {
            lastRaw = raw
            if (st.err) st.err = ''
          }
          st.preview = S.cleanName(raw)
          st.rawLen = raw.length
          try {
            g.pose().pushPose()
            g.pose().translate(L.ox, L.oy, 0)
            if (k !== 1) g.pose().scale(k, k, 1)
          } catch (eP) {}
          clickPool = []
          drawWindow(g)
          drawHeader(g, font, vmx, vmy)
          drawItemCard(g, font)
          drawInput(g, font, raw)
          drawMessage(g, font)
          drawButtons(g, font, vmx, vmy)
          drawFooter(g, font)
          try { g.pose().popPose() } catch (ePop) {}
          drawBox(g, editBox, mx, my)
        } catch (e) {
          console.error(logTag + '그리기 오류: ' + e)
        }
      },

      mouseClicked(mx, my, button) {
        try {
          if (this.super$mouseClicked(mx, my, button)) return true
          if (button !== 0) return false
          var L = layout(this.width, this.height)
          var vx = (mx - L.ox) / L.k
          var vy = (my - L.oy) / L.k
          if (st.busy) return true
          if (boxAt(editBox, mx, my)) {
            try { this.setFocused(editBox) } catch (eF) {}
            try { editBox.mouseClicked(mx, my, button) } catch (eC) {}
            return true
          }
          try { this.setFocused(null) } catch (eNull) {}
          for (var i = clickPool.length - 1; i >= 0; i--) {
            var a = clickPool[i]
            if (!hit(vx, vy, a.x, a.y, a.w, a.h)) continue
            handleClick(a.kind)
            return true
          }
          return false
        } catch (e) {
          console.error(logTag + '클릭 오류: ' + e)
          return true
        }
      },

      keyPressed(keyCode, scanCode, modifiers) {
        try {
          if (keyCode === 256) {
            if (st.busy) return true
            doCancel()
            return true
          }
          if (keyCode === 257) {
            doApply()
            return true
          }
          return this.super$keyPressed(keyCode, scanCode, modifiers)
        } catch (e) {
          return true
        }
      },

      charTyped(ch, modifiers) {
        try { return this.super$charTyped(ch, modifiers) } catch (e) { return true }
      },

      isPauseScreen() { return false }
    }, Text.of('아이템 이름 변경'))
    return scr
  }

  // ══════════════════════════════════════════════════════════════
  // 9. 패킷 · 주기
  // ══════════════════════════════════════════════════════════════
  NetworkEvents.dataReceived(S.PACKET_OPEN, event => {
    try { applyOpen(event.data) } catch (e) { console.error(logTag + 'ir:open 처리 실패: ' + e) }
  })

  NetworkEvents.dataReceived(S.PACKET_RESULT, event => {
    try { onResult(event.data) } catch (e) { console.error(logTag + 'ir:result 처리 실패: ' + e) }
  })

  ClientEvents.tick(event => {
    if (!currentScreen) return
    if (mc.screen !== currentScreen) {
      // 다른 화면이 대신 열렸다 — 세션을 닫는다
      try { sendAct({ act: ACT.CLOSE, token: S.esc(st.token) }) } catch (e) {}
      currentScreen = null
      editBox = null
      st.open = false
      st.busy = false
      st.busyAt = 0
      return
    }
    if (st.busy && st.busyAt && (Date.now() - st.busyAt) > 4000) {
      st.busy = false
      st.busyAt = 0
      st.err = '서버 응답이 없습니다. 잠시 후 다시 시도해 주세요.'
    }
  })

  // QA · 미리보기용 — startup 이 담아 둔 S.cli 그릇만 채운다
  if (!S.cli) S.cli = {}
  var CLI = S.cli
  CLI.state = st
  CLI.isOpen = function () { return !!(currentScreen && mc.screen === currentScreen) }
  CLI.debug = {
    boxes: function () { return { name: editBox } },
    clicks: function () { return clickPool.slice() },
    layout: function () { return LAY }
  }

  console.info(logTag + '클라이언트 준비 완료 (/이름변경 이름 변경창 v1)')
})()
