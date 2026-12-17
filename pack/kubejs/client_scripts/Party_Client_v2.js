// kubejs/client_scripts/Party_Client_v2.js
// v2 (2026-12-17): 파티 전용 보이스 — 푸터에 파티 보이스 ON/OFF 토글, 파티원별 보이스/마이크/말하는 중 표시,
//                 Plasmo Voice 활성화('party_voice')를 근거리와 병행(INHERIT)으로 켜고 끼다.
// 파티 화면 — 「모던 글래스」 (시안 2 · ESC 메뉴 pause_glass 와 같은 재료)
// 필요: kubejs/startup_scripts/Party_Shared_v2.js · server_scripts/Party_Server_v2.js
//        kubejs/assets/kubejs/textures/gui/party_glass/*.png
//
// 화면
//   · 헤더: PARTY · 파티 관리 + 민트 밑줄 · 파티 이름 뱃지 · 인원(3 / 4) · 닫기
//   · 좌측: 파티원 카드 — 얼굴 스킨 · 닉네임 · 파티장 배지 · 실시간 HP · 좌표/거리
//           파티장이면 카드 오른쪽에 [위임] [추방]
//   · 우측: 3탭(멤버 · 초대하기 · 파티 설정) + 검색/온라인 초대 목록 + 청크 공유 토글 + 탈퇴/해산
//   · 미가입: 새 파티 만들기(이름·색) + 받은 초대(수락/거절)
//   · 확인 창: 위임 · 추방 · 탈퇴 · 해산
//
// 규칙 (다른 UI 스크립트와 같다)
//   · 디자인 캔버스 480x270 · k = min((w-8)/480, (h-8)/270) (최대 2.6) · 가운데 정렬
//   · 텍스처는 1:1 픽셀 blit (11인자), TEX_SIZE 는 PNG 크기와 같다
//   · g.fill 은 끝점 → fillRect 헬퍼만 · 8자리 색은 |0 · drawString 시그니처 명시
//   · 텍스처가 없거나 blit 이 실패하면 그 조각만 fill 로 폴백
(() => {
  var S = global.PartyShared
  if (!S) {
    console.error('[Party] kubejs/startup_scripts/Party_Shared_v2.js 가 없습니다. 파일을 넣고 게임을 "재시작"하세요.')
    return
  }
  var logTag = '[Party] '
  var ACT = S.ACT
  // 공유 파일이 v1 이라도 화면이 죽지 않게 기본값을 갖는다
  var PVN = (S.PV && S.PV.ACTIVATION) ? String(S.PV.ACTIVATION) : 'party_voice'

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
  var FaceCls = null
  try { FaceCls = Java.loadClass('net.minecraft.client.gui.components.PlayerFaceRenderer') } catch (e5) { FaceCls = null }
  var GameProfileCls = null
  try { GameProfileCls = Java.loadClass('com.mojang.authlib.GameProfile') } catch (e6) { GameProfileCls = null }
  var PropertyCls = null
  try { PropertyCls = Java.loadClass('com.mojang.authlib.properties.Property') } catch (e7) { PropertyCls = null }
  var UUIDCls = null
  try { UUIDCls = Java.loadClass('java.util.UUID') } catch (e8) { UUIDCls = null }

  // ══════════════════════════════════════════════════════════════
  //  좌표 — party_art/spec.py 와 같은 값
  // ══════════════════════════════════════════════════════════════
  var S_L = {}
  S_L.W = 480
  S_L.H = 270
  S_L.win = { x: 8, y: 8, w: 464, h: 254, pad: 8, radius: 10 }
  S_L.head = {
    titleX: 24, titleY: 16, titleScale: 1.5, subX: 92, subY: 23,
    ruleX: 24, ruleY: 38, ruleW: 26, ruleH: 2,
    badgeX: 152, badgeY: 21, badgeH: 16, badgeMaxW: 176,
    countRight: 430, countY: 23, closeX: 440, closeY: 22, closeSize: 16,
    divY: 46, divX0: 24, divX1: 456
  }
  S_L.left = { x: 24, y: 56, w: 252, h: 202, footY: 240 }
  S_L.card = {
    h: 56, gap: 6, pad: 3, radius: 8, face: 36, faceX: 6, faceY: 6,
    lvX: 6, lvY: 42, lvW: 30, lvH: 10, textX: 48, nameY: 6,
    barY: 21, barW: 100, barH: 6, hpY: 29, posY: 40,
    iconY: 7, iconSize: 10, btnY: 34, btnSize: 16, btnGap: 2
  }
  S_L.right = { x: 284, y: 56, w: 172, h: 202 }
  S_L.tab = { y: 56, h: 18, w: 55, gap: 3 }
  S_L.body = { y0: 80, y1: 182 }
  S_L.rf = {
    divY: 186, voiceY: 188, voiceLabelY: 190, chunkY: 204, chunkLabelY: 206,
    groupY: 220, groupH: 16, toggleW: 28, toggleH: 14, btnY: 238, btnH: 18, btnW: 84, btnGap: 4
  }
  S_L.confirm = { w: 240, h: 104, pad: 6, btnW: 76, btnH: 20, btnY: 70 }
  S_L.nobody = {
    card: { x: 24, y: 56, w: 252, h: 198 },
    logoX: 48, logoY: 72, logo: 28, titleX: 86, titleY: 76, titleScale: 1.3, subX: 86, subY: 92,
    nameLabelY: 112, nameBox: { x: 48, y: 124, w: 204, h: 18 },
    colorLabelY: 152, swY: 164, sw: 18, swGap: 4,
    make: { x: 48, y: 196, w: 150, h: 20 }, hintY: 222
  }

  var W = S_L.W
  var H = S_L.H

  // ══════════════════════════════════════════════════════════════
  //  색
  // ══════════════════════════════════════════════════════════════
  var C = {
    white: (0xFFE9F1EE | 0),
    whiteHi: (0xFFF6FBF9 | 0),
    mint: (0xFF34D399 | 0),
    mintHi: (0xFF6EF0C4 | 0),
    mintDim: (0xFF1F8F6B | 0),
    silver: (0xFFC6D0CD | 0),
    muted: (0xFF8A9A95 | 0),
    faint: (0xFF6A7A76 | 0),
    red: (0xFFF07070 | 0),
    redDim: (0xFFB05252 | 0),
    amber: (0xFFF5C36B | 0),
    shade: (0x44000000 | 0),
    track: (0x33FFFFFF | 0),
    line: (0x26FFFFFF | 0),
    lineDim: (0x1AFFFFFF | 0),
    glass: (0x14FFFFFF | 0),
    glassHi: (0x24FFFFFF | 0),
    dim: (0x66000000 | 0),
    faceBg: (0xFF101617 | 0)
  }

  // ══════════════════════════════════════════════════════════════
  //  텍스처
  // ══════════════════════════════════════════════════════════════
  var TB = 'kubejs:textures/gui/party_glass/'
  var TEX = {
    window: TB + 'window.png',
    card: TB + 'card.png',
    cardHover: TB + 'card_hover.png',
    cardLead: TB + 'card_lead.png',
    cardMe: TB + 'card_me.png',
    panel: TB + 'panel.png',
    tabOn: TB + 'tab_on.png',
    tabOff: TB + 'tab_off.png',
    tabHover: TB + 'tab_hover.png',
    btn: TB + 'btn.png',
    btnHover: TB + 'btn_hover.png',
    btnMint: TB + 'btn_mint.png',
    btnMintHover: TB + 'btn_mint_hover.png',
    btnDanger: TB + 'btn_danger.png',
    btnDangerHover: TB + 'btn_danger_hover.png',
    pill: TB + 'pill.png',
    pillDim: TB + 'pill_dim.png',
    toggleOn: TB + 'toggle_on.png',
    toggleOff: TB + 'toggle_off.png',
    field: TB + 'field.png',
    faceFrame: TB + 'face_frame.png',
    confirm: TB + 'confirm.png',
    crown: TB + 'crown.png',
    dotOn: TB + 'dot_on.png',
    dotOff: TB + 'dot_off.png',
    knobOn: TB + 'knob_on.png',
    knobOff: TB + 'knob_off.png',
    logo: TB + 'logo.png',
    icCrown: TB + 'ic_crown.png',
    icPin: TB + 'ic_pin.png',
    icShield: TB + 'ic_shield.png',
    icSwap: TB + 'ic_swap.png',
    icKick: TB + 'ic_kick.png',
    icSearch: TB + 'ic_search.png',
    icRefresh: TB + 'ic_refresh.png',
    icClose: TB + 'ic_close.png',
    icCheck: TB + 'ic_check.png',
    icPlus: TB + 'ic_plus.png',
    icLink: TB + 'ic_link.png',
    icUsers: TB + 'ic_users.png',
    icGear: TB + 'ic_gear.png',
    icFlag: TB + 'ic_flag.png'
  }
  var TEX_SIZE = {
    window: [480, 270],
    card: [258, 62], cardHover: [258, 62], cardLead: [258, 62], cardMe: [258, 62],
    panel: [178, 208],
    tabOn: [59, 22], tabOff: [59, 22], tabHover: [59, 22],
    btn: [90, 24], btnHover: [90, 24], btnMint: [90, 24], btnMintHover: [90, 24],
    btnDanger: [90, 24], btnDangerHover: [90, 24],
    pill: [44, 18], pillDim: [44, 18],
    toggleOn: [32, 18], toggleOff: [32, 18],
    field: [176, 22], faceFrame: [42, 42], confirm: [252, 116],
    crown: [14, 10], dotOn: [7, 7], dotOff: [7, 7], logo: [24, 24],
    knobOn: [10, 10], knobOff: [10, 10],
    icCrown: [12, 12], icPin: [12, 12], icShield: [12, 12], icSwap: [12, 12],
    icKick: [12, 12], icSearch: [12, 12], icRefresh: [12, 12], icClose: [14, 14],
    icCheck: [12, 12], icPlus: [12, 12], icLink: [12, 12], icUsers: [12, 12],
    icGear: [12, 12], icFlag: [12, 12]
  }
  var PAD = { card: 3, panel: 3, tab: 2, btn: 3, pill: 2, toggle: 2, field: 2, faceFrame: 3, confirm: 6 }

  var TX = { tried: false, map: {}, fail: 0 }

  function txRl(path) {
    try {
      var RL = Java.loadClass('net.minecraft.resources.ResourceLocation')
      try { return RL.fromNamespaceAndPath('kubejs', path) } catch (e1) {}
      try { return RL.parse('kubejs:' + path) } catch (e2) {}
    } catch (e) {}
    return null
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

  // 11인자 blit — 목적 사각형과 소스 사각형을 따로 준다
  function txBlit(g, key, dx, dy, dw, dh, u, v, sw, sh) {
    if (!TX.tried) txInit()
    var rl = TX.map[key]
    var sz = TEX_SIZE[key]
    if (!rl || !sz) return false
    var x0 = Math.round(dx)
    var y0 = Math.round(dy)
    var w0 = Math.round(dw)
    var h0 = Math.round(dh)
    if (w0 <= 0 || h0 <= 0) return true
    try {
      g.blit(rl, x0, y0, w0, h0, Math.round(u), Math.round(v), Math.round(sw), Math.round(sh), sz[0], sz[1])
      return true
    } catch (e) {
      TX.fail++
      delete TX.map[key]
      if (TX.fail <= 3) console.error(logTag + 'blit 실패(' + key + ') → fill 폴백: ' + e)
      return false
    }
  }

  function txAt(g, key, x, y) {
    var sz = TEX_SIZE[key]
    if (!sz) return false
    return txBlit(g, key, x, y, sz[0], sz[1], 0, 0, sz[0], sz[1])
  }

  // 패드가 있는 텍스처를 논리 사각형에 맞춰 찍는다 (글로우 여백 유지)
  function txPadded(g, key, x, y, w, h, pad) {
    var sz = TEX_SIZE[key]
    if (!sz) return false
    var p = (pad === undefined) ? 0 : pad
    return txBlit(g, key, x - p, y - p, w + p * 2, h + p * 2, 0, 0, sz[0], sz[1])
  }

  // 9조각 — 모서리는 그대로, 가운데만 늘린다 (알약·단추)
  function txNine(g, key, x, y, w, h, srcBorder, pad) {
    var sz = TEX_SIZE[key]
    if (!sz) return false
    var p = pad || 0
    var b = srcBorder
    var tw = sz[0] - p * 2
    var th = sz[1] - p * 2
    if (w < b * 2 + 2 || h < b * 2 + 2) return txPadded(g, key, x, y, w, h, p)
    var xs = [x, x + b, x + w - b]
    var ws = [b, w - b * 2, b]
    var us = [p, p + b, p + tw - b]
    var uws = [b, tw - b * 2, b]
    var ys = [y, y + b, y + h - b]
    var hs = [b, h - b * 2, b]
    var vs = [p, p + b, p + th - b]
    var vhs = [b, th - b * 2, b]
    var okAll = true
    for (var r = 0; r < 3; r++) {
      for (var c = 0; c < 3; c++) {
        if (ws[c] <= 0 || hs[r] <= 0) continue
        if (!txBlit(g, key, xs[c], ys[r], ws[c], hs[r], us[c], vs[r], uws[c], vhs[r])) okAll = false
      }
    }
    return okAll
  }

  // ══════════════════════════════════════════════════════════════
  //  그리기 기본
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

  // 점선 테두리 — 빈 자리 카드용
  function dashBorder(g, x, y, w, h, col, dash, gap) {
    var d = Math.max(2, dash || 4)
    var gp = Math.max(2, gap || 3)
    var i
    for (i = 0; i < w; i += d + gp) {
      var sw = Math.min(d, w - i)
      fillRect(g, x + i, y, sw, 1, col)
      fillRect(g, x + i, y + h - 1, sw, 1, col)
    }
    for (i = 0; i < h; i += d + gp) {
      var sh = Math.min(d, h - i)
      fillRect(g, x, y + i, 1, sh, col)
      fillRect(g, x + w - 1, y + i, 1, sh, col)
    }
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

  function dot(g, cx, cy, r, col) {
    fillRect(g, cx - r, cy, r * 2, 1, col)
    fillRect(g, cx, cy - r, 1, r * 2, col)
  }

  function hit(mx, my, x, y, w, h) {
    return mx >= x && mx < x + w && my >= y && my < y + h
  }

  // 버튼 — 텍스처(9조각) + 가운데 글자. 클릭 영역은 부르는 쪽이 넣는다
  function button(g, font, key, keyHover, x, y, w, h, label, hov, enabled, colText) {
    var key2 = hov ? keyHover : key
    if (!txNine(g, key2, x, y, w, h, 5, PAD.btn)) {
      roundRect(g, x, y, w, h, 4, hov ? C.glassHi : C.glass, C.line)
    }
    var tc = colText === undefined || colText === null ? (enabled ? C.white : C.faint) : colText
    drawCenter(g, font, label, x + w / 2, y + Math.round((h - 9) / 2) + 1, 1, tc, false)
  }

  function labelBadge(g, font, text, x, y, h, tint, colText, dim) {
    var padL = tint ? 9 : 6
    var w = Math.max(16, Math.round(textW(font, text)) + padL + 6)
    var ok = txNine(g, dim ? 'pillDim' : 'pill', x, y, w, h, 5, PAD.pill)
    if (!ok) roundRect(g, x, y, w, h, h / 2, C.glass, C.line)
    if (tint) fillRect(g, x + 3, y + Math.round(h / 2) - 1, 2, 2, tint)
    drawStr(g, font, fit(font, text, w - padL - 4), x + padL, y + Math.round((h - 9) / 2), colText || C.white, false)
    return w
  }

  function iconAt(g, key, x, y, size) {
    var sz = TEX_SIZE[key]
    if (!sz) return false
    return txBlit(g, key, x, y, size, size, 0, 0, sz[0], sz[1])
  }

  // ══════════════════════════════════════════════════════════════
  //  얼굴(스킨)
  // ══════════════════════════════════════════════════════════════
  var SK = { src: {}, ready: {}, pending: {}, fail: {} }
  var FACE_FAIL_MS = 30000

  function uuidObjOf(text) {
    var s = String(text || '')
    if (!s || s.length < 32) return null
    try { return UUIDCls.fromString(s) } catch (e) {}
    return null
  }

  function setSkinSource(uuid, name, v, sig) {
    var key = String(uuid || '')
    if (!key) return
    var cur = SK.src[key]
    if (cur && cur.v === String(v || '') && cur.s === String(sig || '')) return
    SK.src[key] = { name: String(name || (cur && cur.name) || ''), v: String(v || ''), s: String(sig || '') }
    if (SK.ready[key]) delete SK.ready[key]
    if (SK.pending[key]) delete SK.pending[key]
    if (SK.fail[key]) delete SK.fail[key]
  }

  function realTextureOf(skin) {
    if (!skin) return null
    var url = null
    try { url = skin.textureUrl() } catch (e0) { url = null }
    if (!url) return null
    try { return skin.texture() } catch (e1) {}
    return null
  }

  function onlineInfoOf(uuid) {
    var conn = null
    try { conn = mc.getConnection() } catch (e0) { conn = null }
    if (!conn) return null
    var u = uuidObjOf(uuid)
    if (!u) return null
    try { return conn.getPlayerInfo(u) } catch (e1) {}
    return null
  }

  function startLoad(key) {
    var src = SK.src[key]
    var vend = src ? src.v : ''
    if (!GameProfileCls || !PropertyCls) return
    var u = uuidObjOf(key)
    if (!u) return
    var sm = null
    try { sm = mc.getSkinManager() } catch (e0) { sm = null }
    if (!sm) return
    try {
      var prof = new GameProfileCls(u, (src && src.name) ? src.name : 'player')
      if (src && src.v) {
        var prop = null
        if (src.s) {
          try { prop = new PropertyCls('textures', src.v, src.s) } catch (e1) { prop = null }
        }
        if (!prop) prop = new PropertyCls('textures', src.v)
        prof.getProperties().put('textures', prop)
      }
      var fut = null
      try { fut = sm.getOrLoad(prof) } catch (e2) { fut = null }
      if (!fut) { SK.fail[key] = { at: Date.now(), v: vend }; return }
      try {
        var quick = sm.getInsecureSkin(prof)
        var qtex = realTextureOf(quick)
        if (qtex) { SK.ready[key] = { tex: qtex, checkedAt: Date.now() }; return }
      } catch (e3) {}
      var done = false
      try { done = !!fut.isDone() } catch (e4) { done = false }
      if (done) {
        var skin = null
        try { skin = fut.join() } catch (e5) { skin = null }
        var tex = realTextureOf(skin)
        if (tex) SK.ready[key] = { tex: tex, checkedAt: Date.now() }
        else SK.fail[key] = { at: Date.now(), v: vend }
        return
      }
      SK.pending[key] = { fut: fut, v: vend }
    } catch (e) {}
  }

  function faceTextureFor(uuid, name) {
    var key = String(uuid || '')
    if (!key) return null
    var info = onlineInfoOf(key)
    if (info) {
      var skin = null
      try { skin = info.getSkin() } catch (e0) { skin = null }
      var live = realTextureOf(skin)
      if (live) {
        SK.ready[key] = { tex: live, checkedAt: Date.now() }
        return live
      }
    }
    var r = SK.ready[key]
    if (r && r.tex) return r.tex
    var p = SK.pending[key]
    if (p) {
      var done = false
      try { done = !!p.fut.isDone() } catch (e1) { done = false }
      if (done) {
        var sk = null
        try { sk = p.fut.join() } catch (e2) { sk = null }
        delete SK.pending[key]
        var tx = realTextureOf(sk)
        if (tx) { SK.ready[key] = { tex: tx, checkedAt: Date.now() }; return tx }
        SK.fail[key] = { at: Date.now(), v: p.v }
      }
      return null
    }
    var f = SK.fail[key]
    var src = SK.src[key]
    if (f && f.v === (src ? src.v : '') && (Date.now() - f.at) < FACE_FAIL_MS) return null
    if (!SK.src[key] && name) SK.src[key] = { name: String(name), v: '', s: '' }
    startLoad(key)
    r = SK.ready[key]
    return (r && r.tex) ? r.tex : null
  }

  function drawFace(g, tex, x, y, size) {
    if (!FaceCls || !tex) return false
    try {
      FaceCls.draw(g, tex, Math.round(x), Math.round(y), Math.round(size), true, false)
      return true
    } catch (e) { return false }
  }

  function initialOf(name) {
    var s = String(name || '?').replace(/^[\[\](){}<>《》\s]+/, '')
    return s ? s.charAt(0).toUpperCase() : '?'
  }

  // ══════════════════════════════════════════════════════════════
  //  소리
  // ══════════════════════════════════════════════════════════════
  function sound(name, pitch) {
    try {
      var ev = McSoundEvents ? McSoundEvents[name] : null
      if (ev && typeof ev.value === 'function') ev = ev.value()
      if (!ev) return
      mc.getSoundManager().play(McSimpleSound.forUI(ev, pitch || 1.0))
    } catch (e) {}
  }

  // 명령 실행 — /청크 같은 다른 화면으로 넘길 때 (생활 수첩 탭과 같은 경로)
  function runCommand(cmd) {
    var c = String(cmd === undefined || cmd === null ? '' : cmd)
    if (c.charAt(0) === '/') c = c.substring(1)
    try { mc.player.connection.sendCommand(c); return true } catch (e) {}
    try { mc.player.connection.sendUnsignedCommand(c); return true } catch (e2) {}
    return false
  }

  // ══════════════════════════════════════════════════════════════
  //  파티 보이스 (Plasmo Voice 클라이언트)
  // ══════════════════════════════════════════════════════════════
  //  · 서버가 등록한 'party_voice' 활성화를 찾아
  //    - 설정 타입을 '상속(INHERIT)' 으로 한 번 맞춘다 → 평소 말할 때 근거리와 동시에 파티로도 나간다
  //    - 파티 보이스를 끄면 그 활성화만 disabled → 근거리 음성은 그대로
  //  · 설정 항목 이름이 버전마다 다르다: 2.2.x = 활성화 이름(String), 2.1.x = UUID → 둘 다 시도
  //  · 확인한 바이트코드 (plasmovoice 2.2.1)
  //    ModVoiceClient.INSTANCE · getActivationManager().getActivationByName(name)
  //    ClientActivation.setDisabled/isDisabled · getConfig().getActivations().getOrCreateActivation(name)
  //    ConfigClientActivation.getConfigType() → EnumConfigEntry.value()/set(Type)
  //    new VoiceSettingsScreen(BaseVoiceClient) · Minecraft.setScreen(Screen)
  var McPVClient = null
  try { McPVClient = Java.loadClass('su.plo.voice.client.ModVoiceClient') } catch (ePV0) { McPVClient = null }
  var McPVType = null
  try { McPVType = Java.loadClass('su.plo.voice.api.client.audio.capture.ClientActivation$Type') } catch (ePV1) { McPVType = null }
  var McPVScreen = null
  try { McPVScreen = Java.loadClass('su.plo.voice.client.gui.settings.VoiceSettingsScreen') } catch (ePV2) { McPVScreen = null }

  var pvState = { at: 0, inheritMarked: false, warned: false }

  function pvClient() {
    if (!McPVClient) return null
    try { return McPVClient.INSTANCE } catch (e) { return null }
  }

  function pvActivation() {
    var inst = pvClient()
    if (!inst) return null
    var mgr = null
    try { mgr = inst.getActivationManager() } catch (e) { return null }
    if (!mgr) return null
    try {
      var o = mgr.getActivationByName(PVN)
      if (o && o.isPresent()) return o.get()
    } catch (e2) {}
    return null
  }

  function pvConfigEntry(inst, act) {
    var cfg = null
    try { cfg = inst.getConfig() } catch (e0) { return null }
    if (!cfg) return null
    var acts = null
    try { acts = cfg.getActivations() } catch (e1) { return null }
    if (!acts) return null
    try {
      if (acts.getOrCreateActivation) return acts.getOrCreateActivation(String(act.getName()))
    } catch (e2) {}
    try {
      var o = acts.getActivation(act.getId())
      if (o && o.isPresent) return o.orElse(null)
      return o
    } catch (e3) {}
    return null
  }

  // 상태(파티·내 보이스 설정)에 맞춰 활성화를 켜고 끼다
  function pvApplyFromState() {
    var act = pvActivation()
    if (!act) return
    var wantOff = !(st.hasParty && st.voiceOn)

    if (!pvState.inheritMarked && McPVType) {
      var inst = pvClient()
      var entry = inst ? pvConfigEntry(inst, act) : null
      if (entry) {
        var cur = ''
        try { cur = String(entry.getConfigType().value()) } catch (e4) { cur = '' }
        if (cur === 'PUSH_TO_TALK') {
          try {
            entry.getConfigType().set(McPVType.INHERIT)
            try { inst.getConfig().save(false) } catch (eS) {}
            pvState.inheritMarked = true
            console.info('[Party] 파티 보이스 활성화를 상속(INHERIT) 모드로 맞춤 — 근거리와 함께 나간다')
          } catch (e5) {}
        } else if (cur) {
          pvState.inheritMarked = true // 유저가 정해 둔 값 — 건드리지 않는다
        }
      }
    }

    try {
      var dis = false
      try { dis = act.isDisabled() ? true : false } catch (e6) { dis = false }
      if (dis !== wantOff) act.setDisabled(wantOff)
    } catch (e7) {}
  }

  // ── 그룹 보이스 (pv-addon-groups) ─────────────────────────────
  //   · 이 애드온은 자기 화면을 Plasmo Voice 설정 창의 'Groups' 탭으로 꽂는다
  //     (MixinVoiceSettingsNavigation → VoiceSettingsNavigation.addTab → GroupsTabWidget)
  //   · 그래서 설정 창을 열고 getNavigation().openTab(i) 로 탭을 넘겨
  //     활성 탭 클래스가 GroupsTabWidget 인 자리를 찾아 그 탭으로 맞춘다
  var McGroupsClient = null
  try { McGroupsClient = Java.loadClass('su.plo.voice.groups.client.service.GroupsClient') } catch (eG0) { McGroupsClient = null }
  var gState = { at: 0, name: '', online: 0, count: 0, has: false, ok: false }

  function groupsService() {
    if (!McGroupsClient) return null
    try { return McGroupsClient.getService() } catch (e) { return null }
  }

  // 지금 참여 중인 그룹 — 2초에 한 번만 읽는다
  function groupInfo() {
    var now = Date.now()
    if (now - gState.at < 2000) return gState
    gState.at = now
    gState.ok = false
    gState.has = false
    gState.name = ''
    gState.online = 0
    gState.count = 0
    var svc = groupsService()
    if (!svc) return gState
    try {
      var state = svc.getState()
      if (!state) return gState
      gState.ok = true
      var cur = state.getCurrent()
      if (cur) {
        var sum = cur.getSummary()
        if (sum) {
          gState.has = true
          gState.name = S.cleanText(String(sum.getName() || ''))
          gState.online = Number(sum.getOnlineCount() || 0)
          gState.count = Number(sum.getPlayerCount() || 0)
        }
      }
    } catch (e) {}
    return gState
  }

  function openGroupsScreen() {
    var inst = pvClient()
    if (!inst || !McPVScreen) return false
    try {
      mc.setScreen(new McPVScreen(inst))
      var scr = mc.screen
      var nav = null
      try { nav = scr.getNavigation() } catch (eN) { nav = null }
      if (!nav) return true // 설정 창이라도 열린다
      var found = -1
      for (var i = 0; i < 12; i++) {
        try { nav.openTab(i) } catch (eT) { break }
        var cls = ''
        try {
          var t = nav.getActiveTab()
          if (t && t.isPresent && t.isPresent()) cls = String(t.get().getClass().getName())
        } catch (eC) { cls = '' }
        if (cls.indexOf('GroupsTabWidget') >= 0) { found = i; break }
      }
      if (found < 0) {
        try { nav.openTab(0) } catch (eR) {}
        st.msg = '음성 설정에서 Groups 탭을 열어 주세요.'
        st.msgKind = ''
        st.msgAt = Date.now()
      }
      return true
    } catch (e) {
      if (!pvState.warned) {
        pvState.warned = true
        console.error('[Party] 그룹 보이스 화면을 열지 못했습니다: ' + e)
      }
      st.msg = '그룹 보이스는 음성 설정의 Groups 탭에서 열 수 있습니다.'
      st.msgKind = ''
      st.msgAt = Date.now()
      return false
    }
  }

  function openVoiceSettings() {
    var inst = pvClient()
    var ok = false
    if (inst && McPVScreen) {
      try {
        mc.setScreen(new McPVScreen(inst))
        ok = true
      } catch (e) {
        if (!pvState.warned) {
          pvState.warned = true
          console.error('[Party] 음성 설정 화면을 열지 못했습니다: ' + e)
        }
        ok = false
      }
    }
    if (!ok) {
      st.msg = '음성 설정은 C 키로 열 수 있습니다.'
      st.msgKind = ''
      st.msgAt = Date.now()
    }
    return ok
  }

  // ══════════════════════════════════════════════════════════════
  //  상태
  // ══════════════════════════════════════════════════════════════
  var st = {
    hasParty: false, name: '', desc: '', color: '#34D399', owner: '', ownerName: '', short: '',
    count: 0, maxSize: 0, invited: 0, isOwner: false, canManage: false,
    chunkShare: false, chunkReady: true, freeJoin: false,
    voiceOn: true, voiceReady: false, voiceCount: 0,
    members: [], invites: [], sent: [], online: [], allies: [],
    me: '', tab: 'members', selUuid: '', scroll: 0, invScroll: 0,
    confirm: null, hover: '', msg: '', msgKind: '', msgAt: 0,
    loaded: false, tabAt: 0, lastState: 0, settingColor: '#34D399', dirty: false, allyFor: false
  }
  var LAY = { k: 1, ox: 0, oy: 0 }
  var currentScreen = null
  var pendingOpen = false
  var pendingAt = 0

  function meName() {
    try { return String(mc.player.getName().getString()) } catch (e) {}
    return ''
  }

  function myDim() {
    try { return String(mc.player.level().dimension().location()) } catch (e) {}
    return ''
  }

  function myPos() {
    var out = { x: 0, z: 0, ok: false }
    try {
      out.x = Number(mc.player.getX())
      out.z = Number(mc.player.getZ())
      out.ok = true
    } catch (e) {}
    return out
  }

  function sendAct(data) {
    try { mc.player.sendData(S.PACKET_ACT, data) } catch (e) {
      console.error(logTag + '동작 전송 실패: ' + e)
    }
  }

  function requestOpen() {
    pendingOpen = true
    pendingAt = Date.now()
    sendAct({ act: ACT.OPEN })
  }

  // 패킷 읽기 — event.data 는 CompoundTag 라 data.key 로는 Tag 가 나온다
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

  function applyData(d) {
    if (!d) return
    var wasParty = st.hasParty
    st.hasParty = dNum(d, 'hasParty', 0) === 1
    st.name = dStr(d, 'name')
    st.desc = dStr(d, 'desc')
    st.color = dStr(d, 'color', '#34D399')
    st.owner = dStr(d, 'owner')
    st.ownerName = dStr(d, 'ownerName')
    st.short = dStr(d, 'short')
    st.count = Math.floor(dNum(d, 'count', 0))
    st.maxSize = Math.floor(dNum(d, 'maxSize', 0))
    st.invited = Math.floor(dNum(d, 'invited', 0))
    st.isOwner = dNum(d, 'isOwner', 0) === 1
    st.canManage = dNum(d, 'canManage', 0) === 1
    st.chunkShare = dNum(d, 'chunkShare', 0) === 1
    st.chunkReady = dNum(d, 'chunkReady', 0) === 1
    st.freeJoin = dNum(d, 'freeJoin', 0) === 1
    st.voiceOn = dNum(d, 'voiceOn', 1) !== 0
    st.voiceReady = dNum(d, 'voiceReady', 0) === 1
    st.voiceCount = Math.floor(dNum(d, 'voiceCount', 0))
    st.me = dStr(d, 'me')
    st.members = S.decMembers(dStr(d, 'members'))
    st.invites = S.decInvites(dStr(d, 'invites'))
    st.sent = S.decSent(dStr(d, 'sent'))
    st.online = S.decOnline(dStr(d, 'online'))
    st.allies = S.decAllies(dStr(d, 'allies'))
    st.lastState = Date.now()
    st.loaded = true
    // 스킨 값 등록
    for (var i = 0; i < st.members.length; i++) {
      var m = st.members[i]
      setSkinSource(m.uuid, m.name, m.skinv, m.skinsig)
    }
    for (var j = 0; j < st.online.length; j++) {
      var o = st.online[j]
      setSkinSource(o.uuid, o.name, o.skinv, o.skinsig)
    }
    // 선택 보정
    if (!selMember()) {
      var first = st.members.length ? st.members[0].uuid : ''
      st.selUuid = first
    }
    if (!st.hasParty) st.tab = 'invite'
    else if (st.tab !== 'members' && st.tab !== 'invite' && st.tab !== 'settings') st.tab = 'members'
    if (!wasParty && st.hasParty) {
      // 방금 파티가 생겼다 — 파티원 탭부터 보여 준다
      st.tab = 'members'
      st.dirty = false
      st.settingColor = st.color
    }
    var msgText = dStr(d, 'msg')
    if (msgText) {
      st.msg = msgText
      st.msgKind = dStr(d, 'msgKind')
      st.msgAt = Date.now()
      if (st.msgKind === 'ok') sound('NOTE_BLOCK_PLING', 1.4)
      else if (st.msgKind === 'err') sound('NOTE_BLOCK_BASS', 0.8)
    }
    if (!st.dirty) {
      st.settingColor = st.color
    }
    pvApplyFromState()
  }

  function selMember() {
    if (!st.selUuid) return null
    for (var i = 0; i < st.members.length; i++) {
      if (st.members[i].uuid === st.selUuid) return st.members[i]
    }
    return null
  }

  function memberByUuid(u) {
    for (var i = 0; i < st.members.length; i++) if (st.members[i].uuid === u) return st.members[i]
    return null
  }

  // ══════════════════════════════════════════════════════════════
  //  배치
  // ══════════════════════════════════════════════════════════════
  function layout(sw, sh) {
    var k = Math.min((sw - 8) / W, (sh - 8) / H)
    if (!(k > 0.05)) k = 0.05
    if (k > 2.6) k = 2.6
    LAY.k = k
    LAY.ox = Math.round((sw - W * k) / 2)
    LAY.oy = Math.round((sh - H * k) / 2)
    return LAY
  }

  function cardRect(i) {
    var cd = S_L.card
    return { x: S_L.left.x, y: S_L.left.y + i * (cd.h + cd.gap), w: S_L.left.w, h: cd.h }
  }

  function visibleCards() {
    var cd = S_L.card
    return Math.max(1, Math.floor((S_L.left.h + cd.gap) / (cd.h + cd.gap)))
  }

  function tabRect(i) {
    var t = S_L.tab
    return { x: S_L.right.x + i * (t.w + t.gap), y: t.y, w: t.w, h: t.h }
  }

  function footerBtnRects() {
    var f = S_L.rf
    var y = f.btnY
    return {
      left: { x: S_L.right.x, y: y, w: f.btnW, h: f.btnH },
      right: { x: S_L.right.x + f.btnW + f.btnGap, y: y, w: f.btnW, h: f.btnH }
    }
  }

  function toggleRect() {
    var f = S_L.rf
    return { x: S_L.right.x + S_L.right.w - f.toggleW, y: f.voiceY, w: f.toggleW, h: f.toggleH }
  }

  function chunkToggleRect() {
    var f = S_L.rf
    return { x: S_L.right.x + S_L.right.w - f.toggleW, y: f.chunkY, w: f.toggleW, h: f.toggleH }
  }

  function confirmRects() {
    var cf = S_L.confirm
    var cx = (W - cf.w) / 2
    var cy = (H - cf.h) / 2
    var okX = cx + cf.w - 18 - cf.btnW
    var cancelX = okX - 8 - cf.btnW
    return {
      cx: cx, cy: cy,
      ok: { x: okX, y: cy + cf.btnY, w: cf.btnW, h: cf.btnH },
      cancel: { x: cancelX, y: cy + cf.btnY, w: cf.btnW, h: cf.btnH }
    }
  }

  // ══════════════════════════════════════════════════════════════
  //  그리기 — 창 · 헤더
  // ══════════════════════════════════════════════════════════════
  function drawWindow(g) {
    if (!txAt(g, 'window', 0, 0)) {
      roundRect(g, S_L.win.x, S_L.win.y, S_L.win.w, S_L.win.h, S_L.win.radius, (0xE6101719 | 0), C.line)
    }
  }

  function drawHeader(g, font, mx, my, clicks) {
    var h = S_L.head
    drawStrScaled(g, font, 'PARTY', h.titleX, h.titleY, h.titleScale, C.whiteHi, false)
    drawStr(g, font, '· 파티 관리', h.subX, h.subY, C.muted, false)
    fillRect(g, h.ruleX, h.ruleY, h.ruleW, h.ruleH, C.mint)

    // 파티 이름 뱃지 — 팀 색 점 + 이름
    var badgeText = st.hasParty ? st.name : '파티 없음'
    var badgeCol = st.hasParty ? S.parseHex(st.color) : null
    var tint = badgeCol ? ((0xFF000000 | (badgeCol.r << 16) | (badgeCol.g << 8) | badgeCol.b) | 0) : C.faint
    var maxW = h.badgeMaxW
    var bw = Math.min(maxW, Math.max(34, Math.round(textW(font, badgeText)) + 16))
    var okBadge = txNine(g, st.hasParty ? 'pill' : 'pillDim', h.badgeX, h.badgeY, bw, h.badgeH, 5, PAD.pill)
    if (!okBadge) roundRect(g, h.badgeX, h.badgeY, bw, h.badgeH, 8, C.glass, C.line)
    fillRect(g, h.badgeX + 5, h.badgeY + Math.round(h.badgeH / 2) - 1, 3, 3, tint)
    drawStr(g, font, fit(font, badgeText, bw - 16), h.badgeX + 12, h.badgeY + 4,
      st.hasParty ? C.white : C.muted, false)

    // 인원
    var countText = st.hasParty ? (st.count + (st.maxSize > 0 ? ' / ' + st.maxSize : '명')) : '미가입'
    drawRight(g, font, countText, h.countRight, h.countY, 1, st.hasParty ? C.silver : C.faint, false)

    // 닫기
    var chov = hit(mx, my, h.closeX, h.closeY, h.closeSize, h.closeSize)
    if (chov) fillRect(g, h.closeX - 2, h.closeY - 2, h.closeSize + 4, h.closeSize + 4, C.glass)
    if (!iconAt(g, 'icClose', h.closeX + 1, h.closeY + 1, 14)) {
      drawCenter(g, font, '×', h.closeX + h.closeSize / 2, h.closeY + 3, 1, C.silver, false)
    }
    clicks.push({ x: h.closeX, y: h.closeY, w: h.closeSize, h: h.closeSize, kind: 'close' })

    fillRect(g, h.divX0, h.divY, h.divX1 - h.divX0, 1, C.line)
  }

  // ══════════════════════════════════════════════════════════════
  //  그리기 — 파티원 카드
  // ══════════════════════════════════════════════════════════════
  function hpColor(pct) {
    if (pct > 55) return C.mint
    if (pct > 25) return C.amber
    return C.red
  }

  function drawCard(g, font, m, r, mx, my, clicks, index) {
    var cd = S_L.card
    var hov = hit(mx, my, r.x, r.y, r.w, r.h)
    var isSel = (m.uuid === st.selUuid)
    var isMe = (m.uuid === st.me)
    var isLead = (m.rank === 'owner')
    var key = isLead ? 'cardLead' : (isMe ? 'cardMe' : (hov ? 'cardHover' : 'card'))
    if (!txNine(g, key, r.x, r.y, r.w, r.h, 10, PAD.card)) {
      roundRect(g, r.x, r.y, r.w, r.h, 8, isLead ? (0x33207A5E | 0) : C.glass, isLead ? C.mintDim : C.line)
    }
    if (isSel) {
      // 선택 표시 — 왼쪽 민트 띠
      fillRect(g, r.x + 1, r.y + 10, 2, r.h - 20, C.mint)
    }

    // 얼굴
    var fx = r.x + cd.faceX
    var fy = r.y + cd.faceY
    var fs = cd.face
    if (!txPadded(g, 'faceFrame', fx, fy, fs, fs, PAD.faceFrame)) {
      fillRect(g, fx, fy, fs, fs, C.faceBg)
    }
    var face = null
    try { face = faceTextureFor(m.uuid, m.name) } catch (eF) { face = null }
    var drew = false
    if (face) drew = drawFace(g, face, fx + 3, fy + 3, fs - 6)
    if (!drew) {
      fillRect(g, fx + 3, fy + 3, fs - 6, fs - 6, C.faceBg)
      drawCenter(g, font, initialOf(m.name), fx + fs / 2, fy + Math.round((fs - 9) / 2), 1,
        isLead ? C.mintHi : C.silver, false)
    }
    // 말하는 중 — 얼굴 틀 둘레에 민트 테두리
    if (m.speaking && m.online) boxBorder(g, fx - 1, fy - 1, fs + 2, fs + 2, C.mintHi)
    // Lv 칩 (얼굴 아래)
    var lvText = m.lv > 0 ? ('Lv.' + m.lv) : 'Lv.-'
    var lvW = Math.max(cd.lvW, Math.round(textW(font, lvText)) + 8)
    var lvX = fx + Math.round((fs - lvW) / 2)
    if (!txNine(g, 'pillDim', lvX, r.y + cd.lvY, lvW, cd.lvH, 4, PAD.pill)) {
      roundRect(g, lvX, r.y + cd.lvY, lvW, cd.lvH, 4, C.glass, C.line)
    }
    drawCenter(g, font, lvText, lvX + lvW / 2, r.y + cd.lvY + 1, 1, C.muted, false)

    // 이름 + 등급 배지
    var tx = r.x + cd.textX
    var nameMax = r.w - cd.textX - 74
    drawStr(g, font, fit(font, m.name, nameMax), tx, r.y + cd.nameY, isMe ? C.mintHi : C.white, false)
    var nameW = Math.min(nameMax, textW(font, m.name))
    var badgeKey = m.rank === 'owner' ? C.mint : (m.rank === 'officer' ? C.amber : C.muted)
    var badgeW = labelBadge(g, font, S.rankLabel(m.rank), tx + nameW + 5, r.y + cd.nameY - 1, 12,
      m.rank === 'owner' ? C.mint : null, badgeKey, m.rank !== 'owner')
    // 마이크 음소거 — 등급 배지 옆에 호박색 칩
    if (m.mic && m.online) {
      labelBadge(g, font, '음소거', tx + nameW + 5 + badgeW + 4, r.y + cd.nameY - 1, 12, null, C.amber, true)
    }

    // 오른쪽 아이콘 — 접속 상태 · 위치 표시
    var ix = r.x + r.w - 15
    if (!iconAt(g, m.online ? 'dotOn' : 'dotOff', ix + 2, r.y + cd.iconY, 7)) {
      dot(g, ix + 5, r.y + cd.iconY + 3, 2, m.online ? C.mint : C.faint)
    }
    if (m.online) {
      iconAt(g, 'icPin', ix - 12, r.y + cd.iconY - 1, 11)
    }
    if (m.rank === 'owner') {
      if (!iconAt(g, 'icCrown', ix - 27, r.y + cd.iconY - 1, 11)) dot(g, ix - 22, r.y + cd.iconY + 4, 2, C.mintHi)
    }

    // HP 게이지
    var barX = tx
    var barY = r.y + cd.barY
    var barW = cd.barW
    var pct = S.hpPercent(m.hp, m.maxHp)
    fillRect(g, barX, barY, barW, cd.barH, C.track)
    if (m.online && pct > 0) {
      var fillW = Math.max(2, Math.round(barW * pct / 100))
      fillRect(g, barX, barY, fillW, cd.barH, hpColor(pct))
      fillRect(g, barX, barY, fillW, 1, (0x55FFFFFF | 0))
    }
    drawStr(g, font, pct + '%', barX + barW + 5, r.y + cd.barY - 2,
      m.online ? C.silver : C.faint, false)

    // HP 수치
    var hpText = m.online ? (S.fmtInt(m.hp) + ' / ' + S.fmtInt(m.maxHp) + ' HP') : '오프라인'
    drawStr(g, font, fit(font, hpText, 84), barX, r.y + cd.hpY, C.muted, false)

    // 좌표 · 거리 (내 카드면 '나')
    var posText = ''
    if (!m.online) {
      posText = '마지막 접속 정보 없음'
    } else if (m.uuid === st.me) {
      posText = 'X: ' + S.fmtInt(m.x) + ', Z: ' + S.fmtInt(m.z)
    } else if (String(m.dim) && String(m.dim) !== myDim()) {
      posText = '다른 차원에 있습니다'
    } else {
      var mp = myPos()
      var d = mp.ok ? S.distText(m.x - mp.x, m.z - mp.z) : ''
      posText = 'X: ' + S.fmtInt(m.x) + ', Z: ' + S.fmtInt(m.z) + (d ? ' · ' + d : '')
    }
    drawStr(g, font, fit(font, posText, 150), barX, r.y + cd.posY, C.faint, false)

    // 카드 선택 (버튼보다 먼저 넣어야 버튼이 클릭을 가져간다 — 역순 탐색)
    clicks.push({ x: r.x, y: r.y, w: r.w, h: r.h, kind: 'selMember', uuid: m.uuid })

    // 파티장용 [위임] [추방] — 파티장 카드가 아닌 사람에게
    if (st.canManage && m.rank !== 'owner') {
      var bsz = cd.btnSize
      var by = r.y + cd.btnY
      var kickX = r.x + r.w - bsz - 5
      var swapX = kickX - bsz - cd.btnGap
      var hovSwap = hit(mx, my, swapX, by, bsz, bsz)
      var hovKick = hit(mx, my, kickX, by, bsz, bsz)
      if (hovSwap) fillRect(g, swapX, by, bsz, bsz, C.glassHi)
      if (hovKick) fillRect(g, kickX, by, bsz, bsz, (0x33F07070 | 0))
      if (!iconAt(g, 'icSwap', swapX + 2, by + 2, 12)) drawCenter(g, font, '↑', swapX + bsz / 2, by + 4, 1, C.silver, false)
      if (!iconAt(g, 'icKick', kickX + 2, by + 2, 12)) drawCenter(g, font, '×', kickX + bsz / 2, by + 4, 1, C.red, false)
      clicks.push({ x: swapX, y: by, w: bsz, h: bsz, kind: 'transfer', name: m.name })
      clicks.push({ x: kickX, y: by, w: bsz, h: bsz, kind: 'kick', name: m.name })
    }

  }

  function drawMembers(g, font, mx, my, clicks) {
    var vis = visibleCards()
    var total = st.members.length
    var maxScroll = Math.max(0, total - vis)
    if (st.scroll > maxScroll) st.scroll = maxScroll
    if (st.scroll < 0) st.scroll = 0
    var count = Math.min(vis, total - st.scroll)
    for (var i = 0; i < count; i++) {
      var m = st.members[st.scroll + i]
      var r = cardRect(i)
      drawCard(g, font, m, r, mx, my, clicks, i)
    }
    // 빈 자리 — 남은 슬롯을 점선 카드로
    for (var e = count; e < vis; e++) {
      var er = cardRect(e)
      dashBorder(g, er.x, er.y, er.w, er.h, C.line, 5, 4)
      var iconX = er.x + er.w / 2 - 6
      iconAt(g, 'icPlus', iconX, er.y + er.h / 2 - 12, 12)
      drawCenter(g, font, '빈 자리', er.x + er.w / 2, er.y + er.h / 2 + 2, 1, C.faint, false)
    }
    // 스크롤 막대
    if (maxScroll > 0) {
      var trackX = S_L.left.x + S_L.left.w + 2
      var trackY = S_L.left.y
      var trackH = vis * (S_L.card.h + S_L.card.gap) - S_L.card.gap
      fillRect(g, trackX, trackY, 2, trackH, C.lineDim)
      var knobH = Math.max(12, Math.round(trackH * vis / total))
      var knobY = trackY + Math.round((trackH - knobH) * (st.scroll / maxScroll))
      fillRect(g, trackX, knobY, 2, knobH, C.mintDim)
    }
    // 아래 안내
    var fy = S_L.left.footY
    var foot = st.hasParty
      ? ('파티원 ' + st.count + '명' + (st.invited > 0 ? ' · 초대 ' + st.invited + '명' : ''))
      : '파티에 가입하면 파티원과 땅을 함께 씁니다'
    drawStr(g, font, fit(font, foot, 200), S_L.left.x, fy, C.muted, false)
    if (maxScroll > 0) drawRight(g, font, '휠: 스크롤', S_L.left.x + S_L.left.w, fy, 1, C.faint, false)
  }

  // ══════════════════════════════════════════════════════════════
  //  그리기 — 우측 탭
  // ══════════════════════════════════════════════════════════════
  function drawTabs(g, font, mx, my, clicks) {
    for (var i = 0; i < S.TABS.length; i++) {
      var t = S.TABS[i]
      var r = tabRect(i)
      var sel = (st.tab === t.id)
      var hov = hit(mx, my, r.x, r.y, r.w, r.h)
      var key = sel ? 'tabOn' : (hov ? 'tabHover' : 'tabOff')
      if (!txPadded(g, key, r.x, r.y, r.w, r.h, PAD.tab)) {
        if (sel) fillRect(g, r.x, r.y + r.h - 2, r.w, 2, C.mintHi)
      }
      drawCenter(g, font, fit(font, t.label, r.w - 6), r.x + r.w / 2, r.y + 5, 1,
        sel ? C.whiteHi : (hov ? C.silver : C.muted), false)
      clicks.push({ x: r.x, y: r.y, w: r.w, h: r.h, kind: 'tab', tab: t.id })
    }
  }

  // ── 멤버 탭 ──────────────────────────────────────────────────
  function drawTabMembers(g, font, mx, my, clicks) {
    var x = S_L.right.x + 8
    var w = S_L.right.w - 16
    var m = selMember()
    drawStr(g, font, '선택한 파티원', x, S_L.body.y0, C.muted, false)
    if (!m) {
      drawCenter(g, font, '파티원을 고르세요', S_L.right.x + S_L.right.w / 2, S_L.body.y0 + 36, 1, C.faint, false)
      return
    }
    // 얼굴 + 이름 + 등급
    var fy = S_L.body.y0 + 12
    if (!txPadded(g, 'faceFrame', x, fy, 22, 22, PAD.faceFrame)) fillRect(g, x, fy, 22, 22, C.faceBg)
    var face = null
    try { face = faceTextureFor(m.uuid, m.name) } catch (eF) { face = null }
    var drew = false
    if (face) drew = drawFace(g, face, x + 2, fy + 2, 18)
    if (!drew) drawCenter(g, font, initialOf(m.name), x + 11, fy + 7, 1, C.silver, false)
    drawStr(g, font, fit(font, m.name, w - 50), x + 28, fy + 1, C.white, false)
    var rankCol = m.rank === 'owner' ? C.mint : (m.rank === 'officer' ? C.amber : C.muted)
    labelBadge(g, font, S.rankLabel(m.rank), x + 28, fy + 11, 11,
      m.rank === 'owner' ? C.mint : null, rankCol, m.rank !== 'owner')
    // 생활 레벨은 이름줄 오른쪽으로 — 상태줄은 보이스 표시에 넓게 쓴다
    var lvText = m.lv > 0 ? ('생활 Lv.' + m.lv) : '생활 기록 없음'
    drawRight(g, font, lvText, x + w, fy + 1, 1, C.silver, false)

    var ly = fy + 30
    drawStr(g, font, '상태', x, ly, C.faint, false)
    var statusText = '오프라인'
    var statusCol = C.faint
    if (m.online) {
      statusCol = m.voice ? C.mint : C.muted
      if (m.speaking) {
        statusText = '말하는 중 · ' + (m.voice ? '보이스 켬' : '보이스 끔')
        statusCol = C.mintHi
      } else {
        statusText = '온라인 · ' + (m.voice ? '보이스 켬' : '보이스 끔')
      }
    }
    var micW = (m.online && m.mic) ? 46 : 0
    drawStr(g, font, fit(font, statusText, w - 34 - micW), x + 34, ly, statusCol, false)
    if (micW > 0) drawRight(g, font, '마이크 끔', x + w, ly, 1, C.amber, false)

    ly += 12
    var posText = ''
    if (!m.online) posText = '위치 비공개 (오프라인)'
    else if (m.uuid === st.me) posText = 'X: ' + S.fmtInt(m.x) + ', Z: ' + S.fmtInt(m.z)
    else if (String(m.dim) && String(m.dim) !== myDim()) posText = '다른 차원'
    else {
      var mp = myPos()
      var d = mp.ok ? S.distText(m.x - mp.x, m.z - mp.z) : ''
      posText = 'X: ' + S.fmtInt(m.x) + ', Z: ' + S.fmtInt(m.z) + (d ? ' · ' + d : '')
    }
    drawStr(g, font, '위치', x, ly, C.faint, false)
    drawStr(g, font, fit(font, posText, w - 36), x + 34, ly, C.silver, false)

    ly += 12
    var hpText = m.online ? (S.fmtInt(m.hp) + ' / ' + S.fmtInt(m.maxHp) + ' HP (' + S.hpPercent(m.hp, m.maxHp) + '%)') : '—'
    drawStr(g, font, '체력', x, ly, C.faint, false)
    drawStr(g, font, fit(font, hpText, w - 36), x + 34, ly, C.silver, false)

    // 위임 / 추방
    if (st.canManage && m.rank !== 'owner') {
      var by = ly + 14
      var bw = (w - 6) / 2
      button(g, font, 'btn', 'btnHover', x, by, bw, 16, '파티장 위임', hit(mx, my, x, by, bw, 16), true, C.silver)
      button(g, font, 'btnDanger', 'btnDangerHover', x + bw + 6, by, bw, 16, '내보내기', hit(mx, my, x + bw + 6, by, bw, 16), true, C.red)
      clicks.push({ x: x, y: by, w: bw, h: 16, kind: 'transfer', name: m.name })
      clicks.push({ x: x + bw + 6, y: by, w: bw, h: 16, kind: 'kick', name: m.name })
    }

    // 파티 설명 — 있으면 한 줄
    var dy = ly + 14
    if (st.desc) {
      drawStr(g, font, '설명', x, dy, C.faint, false)
      drawStr(g, font, fit(font, st.desc, w - 36), x + 34, dy, C.muted, false)
    }

    // 동맹 요약 — 관리 화면은 초대 탭 / 오른쪽은 음성 설정 바로가기
    var ay = S_L.rf.divY - 12
    drawStr(g, font, '동맹 ' + st.allies.length + '팀', x, ay, C.faint, false)
    var vsLabel = '음성 설정 C'
    var vsW = Math.round(textW(font, vsLabel))
    var vsHov = hit(mx, my, x + w - vsW - 2, ay - 2, vsW + 4, 12)
    drawRight(g, font, vsLabel, x + w, ay, 1, vsHov ? C.mintHi : C.mint, false)
    clicks.push({ x: x + w - vsW - 2, y: ay - 2, w: vsW + 4, h: 12, kind: 'voiceSettings' })
  }

  // ── 초대 탭 (초대 / 동맹) ─────────────────────────────────────
  var invMode = 'invite'

  function drawTabInvite(g, font, mx, my, clicks) {
    var x = S_L.right.x + 8
    var w = S_L.right.w - 16
    var y0 = S_L.body.y0
    // 모드 칩
    var chips = [{ id: 'invite', label: '초대' }, { id: 'ally', label: '동맹' }]
    var cw = 42
    for (var i = 0; i < chips.length; i++) {
      var cp = chips[i]
      var cr = { x: x + i * (cw + 3), y: y0 - 2, w: cw, h: 13 }
      var on = invMode === cp.id
      var hovC = hit(mx, my, cr.x, cr.y, cr.w, cr.h)
      button(g, font, on ? 'btnMint' : 'btn', on ? 'btnMintHover' : 'btnHover', cr.x, cr.y, cr.w, cr.h,
        cp.label + (cp.id === 'ally' && st.allies.length ? ' ' + st.allies.length : ''), hovC, true, on ? C.whiteHi : C.silver)
      clicks.push({ x: cr.x, y: cr.y, w: cr.w, h: cr.h, kind: 'invMode', mode: cp.id })
    }

    if (invMode === 'ally') {
      drawTabAlly(g, font, mx, my, clicks, x, w, y0 + 20)
      return
    }

    // 동맹 맺기 모드 — 파티에 속한 사람만 고른다
    if (st.allyFor) {
      drawStr(g, font, '동맹으로 맺을 파티원을 고르세요', x, y0 + 22, C.mintHi, false)
      var cancelR = { x: x + w - 34, y: y0 + 20, w: 34, h: 13 }
      button(g, font, 'btn', 'btnHover', cancelR.x, cancelR.y, cancelR.w, cancelR.h, '취소',
        hit(mx, my, cancelR.x, cancelR.y, cancelR.w, cancelR.h), true, C.muted)
      clicks.push({ x: cancelR.x, y: cancelR.y, w: cancelR.w, h: cancelR.h, kind: 'allyCancel' })
      var topA = y0 + 34
      var rowHA = 22
      var areaA = S_L.rf.divY - 4 - topA
      var visA = Math.max(1, Math.floor(areaA / rowHA))
      var listA = []
      for (var ia = 0; ia < st.online.length; ia++) if (!st.online[ia].canInvite) listA.push(st.online[ia])
      if (!listA.length) {
        drawCenter(g, font, '동맹을 맺을 수 있는 파티원이 없습니다', S_L.right.x + S_L.right.w / 2, topA + 24, 1, C.faint, false)
        return
      }
      for (var ja = 0; ja < Math.min(visA, listA.length); ja++) {
        var pa = listA[ja]
        var rya = topA + ja * rowHA
        if (hit(mx, my, x, rya, w, rowHA - 2)) fillRect(g, x, rya, w, rowHA - 2, C.glass)
        var faceA = null
        try { faceA = faceTextureFor(pa.uuid, pa.name) } catch (eFA) { faceA = null }
        var drewA = false
        if (faceA) drewA = drawFace(g, faceA, x + 4, rya + 4, 14)
        if (!drewA) drawCenter(g, font, initialOf(pa.name), x + 11, rya + 7, 1, C.silver, false)
        drawStr(g, font, fit(font, pa.name, w - 76), x + 26, rya + 1, C.white, false)
        drawStr(g, font, pa.lv > 0 ? ('Lv.' + pa.lv) : '생활 기록 없음', x + 26, rya + 11, C.faint, false)
        var brA = { x: x + w - 44, y: rya + 4, w: 44, h: 14 }
        button(g, font, 'btnMint', 'btnMintHover', brA.x, brA.y, brA.w, brA.h, '동맹',
          hit(mx, my, brA.x, brA.y, brA.w, brA.h), true, C.whiteHi)
        clicks.push({ x: brA.x, y: brA.y, w: brA.w, h: brA.h, kind: 'allyAdd', name: pa.name })
      }
      return
    }

    // 초대 — 검색 + 접속자 목록 (보낸 초대는 목록에 '초대함' 표시)
    var fieldY = y0 + 11
    var fieldW = w - 42
    if (!txNine(g, 'field', x, fieldY, fieldW, 18, 4, PAD.field)) {
      roundRect(g, x, fieldY, fieldW, 18, 4, (0xCC0B1112 | 0), C.line)
    }
    iconAt(g, 'icSearch', x + 4, fieldY + 3, 12)
    if (!searchBox || String(searchBox.getValue() || '') === '') {
      drawStr(g, font, '플레이어 검색', x + 19, fieldY + 5, C.faint, false)
    }
    var refR = { x: x + w - 36, y: fieldY, w: 36, h: 18 }
    button(g, font, 'btn', 'btnHover', refR.x, refR.y, refR.w, refR.h, '새로고침',
      hit(mx, my, refR.x, refR.y, refR.w, refR.h), true, C.silver)
    clicks.push({ x: refR.x, y: refR.y, w: refR.w, h: refR.h, kind: 'refresh' })

    var q = searchBox ? String(searchBox.getValue() || '').toLowerCase().trim() : ''
    var list = []
    for (var i2 = 0; i2 < st.online.length; i2++) {
      var o = st.online[i2]
      if (q && String(o.name).toLowerCase().indexOf(q) < 0) continue
      list.push(o)
    }
    var top = fieldY + 21
    var rowH = 22
    var area = S_L.rf.divY - 4 - top
    var vis = Math.max(1, Math.floor(area / rowH))
    var maxScroll = Math.max(0, list.length - vis)
    if (st.invScroll > maxScroll) st.invScroll = maxScroll
    if (st.invScroll < 0) st.invScroll = 0
    if (!list.length) {
      drawCenter(g, font, st.online.length ? '검색 결과가 없습니다' : '접속 중인 다른 플레이어가 없습니다',
        S_L.right.x + S_L.right.w / 2, top + 26, 1, C.faint, false)
      return
    }
    var sentMap = {}
    for (var s2 = 0; s2 < st.sent.length; s2++) sentMap[String(st.sent[s2].name).toLowerCase()] = 1
    for (var j = 0; j < Math.min(vis, list.length - st.invScroll); j++) {
      var p = list[st.invScroll + j]
      var ry = top + j * rowH
      var hov = hit(mx, my, x, ry, w, rowH - 2)
      if (hov) fillRect(g, x, ry, w, rowH - 2, C.glass)
      if (!txPadded(g, 'faceFrame', x + 2, ry + 2, 18, 18, PAD.faceFrame)) fillRect(g, x + 2, ry + 2, 18, 18, C.faceBg)
      var face = null
      try { face = faceTextureFor(p.uuid, p.name) } catch (eF) { face = null }
      var drew = false
      if (face) drew = drawFace(g, face, x + 4, ry + 4, 14)
      if (!drew) drawCenter(g, font, initialOf(p.name), x + 11, ry + 7, 1, C.silver, false)
      drawStr(g, font, fit(font, p.name, w - 76), x + 26, ry + 1, C.white, false)
      drawStr(g, font, p.lv > 0 ? ('Lv.' + p.lv) : '생활 기록 없음', x + 26, ry + 11, C.faint, false)
      var br = { x: x + w - 44, y: ry + 4, w: 44, h: 14 }
      var wasSent = !!sentMap[String(p.name).toLowerCase()]
      if (wasSent) {
        button(g, font, 'btn', 'btnHover', br.x, br.y, br.w, br.h, '초대함', false, false, C.mintDim)
      } else if (p.canInvite) {
        button(g, font, 'btnMint', 'btnMintHover', br.x, br.y, br.w, br.h, '초대',
          hit(mx, my, br.x, br.y, br.w, br.h), true, C.whiteHi)
        clicks.push({ x: br.x, y: br.y, w: br.w, h: br.h, kind: 'invite', name: p.name })
      } else {
        button(g, font, 'btn', 'btnHover', br.x, br.y, br.w, br.h, '파티 있음', false, false, C.faint)
      }
    }
    if (maxScroll > 0) {
      var trackX = S_L.right.x + S_L.right.w - 3
      fillRect(g, trackX, top, 2, area, C.lineDim)
      var knobH = Math.max(10, Math.round(area * vis / list.length))
      fillRect(g, trackX, top + Math.round((area - knobH) * (st.invScroll / maxScroll)), 2, knobH, C.mintDim)
    }
  }

  // ── 초대 탭 > 동맹 ───────────────────────────────────────────
  function drawTabAlly(g, font, mx, my, clicks, x, w, top) {
    drawStr(g, font, '동맹 파티 — 서로의 땅을 함께 씁니다', x, top, C.faint, false)
    if (st.canManage) {
      var addR = { x: x + w - 48, y: top - 3, w: 48, h: 14 }
      button(g, font, 'btn', 'btnHover', addR.x, addR.y, addR.w, addR.h, '+ 동맹 맺기',
        hit(mx, my, addR.x, addR.y, addR.w, addR.h), true, C.mintHi)
      clicks.push({ x: addR.x, y: addR.y, w: addR.w, h: addR.h, kind: 'allyPick' })
    }
    var listTop = top + 14
    var rows = st.allies
    if (!rows.length) {
      drawCenter(g, font, '아직 동맹이 없습니다', S_L.right.x + S_L.right.w / 2, listTop + 26, 1, C.faint, false)
      drawCenter(g, font, '다른 파티원을 동맹으로 맺어 보세요', S_L.right.x + S_L.right.w / 2, listTop + 40, 1, C.faint, false)
      return
    }
    var rowH = 22
    var area = S_L.rf.divY - 4 - listTop
    var vis = Math.max(1, Math.floor(area / rowH))
    for (var i = 0; i < Math.min(vis, rows.length); i++) {
      var a = rows[i]
      var ry = listTop + i * rowH
      fillRect(g, x, ry, w, rowH - 2, C.glass)
      drawStr(g, font, fit(font, a.team || a.name, w - 56), x + 6, ry + 5, C.silver, false)
      var rem = { x: x + w - 42, y: ry + 3, w: 40, h: 14 }
      if (st.canManage) {
        button(g, font, 'btn', 'btnHover', rem.x, rem.y, rem.w, rem.h, '해제',
          hit(mx, my, rem.x, rem.y, rem.w, rem.h), true, C.red)
        clicks.push({ x: rem.x, y: rem.y, w: rem.w, h: rem.h, kind: 'allyRemove', uuid: a.uuid, name: a.team || a.name })
      }
    }
  }

  // ── 설정 탭 ──────────────────────────────────────────────────
  function drawTabSettings(g, font, mx, my, clicks) {
    var x = S_L.right.x + 8
    var w = S_L.right.w - 16
    // 이름
    drawStr(g, font, '파티 이름', x, 78, C.muted, false)
    if (!txNine(g, 'field', x, 87, w, 18, 4, PAD.field)) roundRect(g, x, 87, w, 18, 4, (0xCC0B1112 | 0), C.line)
    // 설명
    drawStr(g, font, '설명', x, 109, C.muted, false)
    if (!txNine(g, 'field', x, 118, w, 18, 4, PAD.field)) roundRect(g, x, 118, w, 18, 4, (0xCC0B1112 | 0), C.line)
    // 색
    drawStr(g, font, '파티 색', x, 140, C.muted, false)
    var swY = 150
    var sw = 16
    var gap = 3
    for (var i = 0; i < S.COLORS.length; i++) {
      var cx = x + i * (sw + gap)
      var col = S.COLORS[i].hex
      var hex = S.parseHex(col)
      var colInt = (0xFF000000 | (hex.r << 16) | (hex.g << 8) | hex.b) | 0
      var chosen = String(st.settingColor).toUpperCase() === String(col).toUpperCase()
      if (chosen) fillRect(g, cx - 1, swY - 1, sw + 2, sw + 2, C.whiteHi)
      fillRect(g, cx, swY, sw, sw, colInt)
      fillRect(g, cx, swY, sw, 1, (0x44FFFFFF | 0))
      clicks.push({ x: cx, y: swY, w: sw, h: sw, kind: 'color', color: col })
    }
    var by = swY + sw + 3
    var saveR = { x: x + w - 62, y: by, w: 62, h: 15 }
    var disabled = !st.canManage
    button(g, font, disabled ? 'btn' : 'btnMint', 'btnMintHover', saveR.x, saveR.y, saveR.w, saveR.h, '적용',
      !disabled && hit(mx, my, saveR.x, saveR.y, saveR.w, saveR.h), !disabled, disabled ? C.faint : C.whiteHi)
    if (!disabled) clicks.push({ x: saveR.x, y: saveR.y, w: saveR.w, h: saveR.h, kind: 'settingsSave' })
    if (disabled) drawStr(g, font, '파티장만 바꿀 수 있습니다', x, by + 4, C.faint, false)
    else drawStr(g, font, 'FTB 저장', x, by + 3, C.faint, false)
  }

  // ── 우측 하단 (항상) ──────────────────────────────────────────
  function drawFooter(g, font, mx, my, clicks) {
    var f = S_L.rf
    var x = S_L.right.x
    var w = S_L.right.w
    fillRect(g, x, f.divY, w, 1, C.line)
    if (!st.hasParty) {
      drawStr(g, font, fit(font, '파티에 가입하면 체력·위치·땅·파티 보이스를 함께 씁니다', w - 4), x + 2, f.voiceLabelY, C.muted, false)
      var br2 = footerBtnRects()
      button(g, font, 'btn', 'btnHover', br2.left.x, br2.left.y, br2.left.w, br2.left.h, '새로고침',
        hit(mx, my, br2.left.x, br2.left.y, br2.left.w, br2.left.h), true, C.silver)
      clicks.push({ x: br2.left.x, y: br2.left.y, w: br2.left.w, h: br2.left.h, kind: 'refresh' })
      button(g, font, 'btn', 'btnHover', br2.right.x, br2.right.y, br2.right.w, br2.right.h, '청크 지도',
        hit(mx, my, br2.right.x, br2.right.y, br2.right.w, br2.right.h), true, C.muted)
      clicks.push({ x: br2.right.x, y: br2.right.y, w: br2.right.w, h: br2.right.h, kind: 'chunksInfo' })
      drawGroupRow(g, font, mx, my, clicks)
      return
    }

    // ── 파티 보이스 (내 설정 — 파티원 누구나 바꿀 수 있다)
    var vOn = st.voiceOn
    var vReady = st.voiceReady
    var vCount = st.voiceCount
    var vName = vOn ? C.whiteHi : C.muted
    drawStr(g, font, '파티 보이스', x + 2, f.voiceLabelY, vName, false)
    var vState = !vReady ? '준비 안 됨' : (vOn ? ('켜짐 · ' + vCount + '/' + st.count) : '꺼짐')
    var vStateCol = !vReady ? C.faint : (vOn ? C.mint : C.faint)
    var vtr = toggleRect()
    drawRight(g, font, vState, vtr.x - 5, f.voiceLabelY, 1, vStateCol, false)
    if (!txNine(g, vOn && vReady ? 'toggleOn' : 'toggleOff', vtr.x, vtr.y, vtr.w, vtr.h, 6, PAD.toggle)) {
      roundRect(g, vtr.x, vtr.y, vtr.w, vtr.h, vtr.h / 2, vOn && vReady ? C.mintDim : C.glass, C.line)
    }
    var vKnob = 10
    var vKnobX = vOn && vReady ? vtr.x + vtr.w - vKnob - 2 : vtr.x + 2
    if (!iconAt(g, vOn && vReady ? 'knobOn' : 'knobOff', vKnobX, vtr.y + Math.round((vtr.h - vKnob) / 2), vKnob)) {
      fillRect(g, vKnobX, vtr.y + 4, vKnob, vKnob, vOn && vReady ? C.whiteHi : C.silver)
    }
    if (vReady) clicks.push({ x: vtr.x - 2, y: vtr.y - 2, w: vtr.w + 4, h: vtr.h + 4, kind: 'voice' })

    // ── 청크 공유 (파티장·부파티장)
    drawStr(g, font, '청크 공유', x + 2, f.chunkLabelY, C.white, false)
    var ctr = chunkToggleRect()
    var canToggle = st.hasParty && st.canManage && st.chunkReady
    var on = st.chunkShare
    var cState = !st.chunkReady ? 'FTB Chunks 없음' : (on ? '동맹에게 열림' : '파티만')
    drawRight(g, font, cState, ctr.x - 5, f.chunkLabelY, 1, st.chunkReady ? C.faint : C.faint, false)
    if (!txNine(g, on ? 'toggleOn' : 'toggleOff', ctr.x, ctr.y, ctr.w, ctr.h, 6, PAD.toggle)) {
      roundRect(g, ctr.x, ctr.y, ctr.w, ctr.h, ctr.h / 2, on ? C.mintDim : C.glass, C.line)
    }
    var knobSize = 10
    var knobX = on ? ctr.x + ctr.w - knobSize - 2 : ctr.x + 2
    if (!iconAt(g, on ? 'knobOn' : 'knobOff', knobX, ctr.y + Math.round((ctr.h - knobSize) / 2), knobSize)) {
      fillRect(g, knobX, ctr.y + 4, knobSize, knobSize, on ? C.whiteHi : C.silver)
    }
    if (canToggle) clicks.push({ x: ctr.x - 2, y: ctr.y - 2, w: ctr.w + 4, h: ctr.h + 4, kind: 'chunk' })

    drawGroupRow(g, font, mx, my, clicks)

    var br = footerBtnRects()
    if (st.hasParty) {
      var dangerLabel = st.isOwner ? '파티 해산' : '파티 탈퇴'
      var dangerKind = st.isOwner ? 'disband' : 'leave'
      button(g, font, 'btnDanger', 'btnDangerHover', br.left.x, br.left.y, br.left.w, br.left.h, dangerLabel,
        hit(mx, my, br.left.x, br.left.y, br.left.w, br.left.h), true, C.red)
      clicks.push({ x: br.left.x, y: br.left.y, w: br.left.w, h: br.left.h, kind: dangerKind })
      button(g, font, 'btnMint', 'btnMintHover', br.right.x, br.right.y, br.right.w, br.right.h, '초대하기',
        hit(mx, my, br.right.x, br.right.y, br.right.w, br.right.h), true, C.whiteHi)
      clicks.push({ x: br.right.x, y: br.right.y, w: br.right.w, h: br.right.h, kind: 'tab', tab: 'invite' })
    } else {
      button(g, font, 'btn', 'btnHover', br.left.x, br.left.y, br.left.w, br.left.h, '새로고침',
        hit(mx, my, br.left.x, br.left.y, br.left.w, br.left.h), true, C.silver)
      clicks.push({ x: br.left.x, y: br.left.y, w: br.left.w, h: br.left.h, kind: 'refresh' })
      button(g, font, 'btn', 'btnHover', br.right.x, br.right.y, br.right.w, br.right.h, 'FTB Chunks',
        hit(mx, my, br.right.x, br.right.y, br.right.w, br.right.h), true, C.muted)
      clicks.push({ x: br.right.x, y: br.right.y, w: br.right.w, h: br.right.h, kind: 'chunksInfo' })
    }
  }

  // 그룹 보이스 줄 — 누르면 pv-addon-groups 의 그룹 화면(음성 설정 > Groups 탭)이 열린다
  function drawGroupRow(g, font, mx, my, clicks) {
    var f = S_L.rf
    var x = S_L.right.x
    var w = S_L.right.w
    var gy = f.groupY
    var gi = groupInfo()
    var hov = hit(mx, my, x, gy, w, f.groupH)
    // '칸' — 유리 바탕 + 민트 테두리 (텍스처 없이도 항상 보이게)
    fillRect(g, x, gy, w, f.groupH, hov ? (0x3AFFFFFF | 0) : (0x24FFFFFF | 0))
    boxBorder(g, x, gy, w, f.groupH, hov ? C.mintHi : C.mintDim)
    drawStr(g, font, '그룹 보이스', x + 6, gy + 4, C.white, false)
    var gText = !gi.ok ? '연결 안 됨' : (gi.has ? (gi.name + ' · ' + gi.online + '/' + gi.count) : '참여 없음')
    var gCol = !gi.ok ? C.faint : (gi.has ? C.mint : C.muted)
    drawRight(g, font, fit(font, gText, w - 84), x + w - 14, gy + 4, 1, gCol, false)
    drawRight(g, font, '›', x + w - 5, gy + 3, 1, hov ? C.mintHi : C.muted, false)
    clicks.push({ x: x, y: gy, w: w, h: f.groupH, kind: 'groups' })
  }

  // ══════════════════════════════════════════════════════════════
  //  그리기 — 미가입 화면
  // ══════════════════════════════════════════════════════════════
  function drawNoParty(g, font, mx, my, clicks) {
    var n = S_L.nobody
    var c = n.card
    if (!txNine(g, 'card', c.x, c.y, c.w, c.h, 10, PAD.card)) roundRect(g, c.x, c.y, c.w, c.h, 8, C.glass, C.line)
    if (!iconAt(g, 'logo', n.logoX, n.logoY, n.logo)) dot(g, n.logoX + n.logo / 2, n.logoY + n.logo / 2, 4, C.mint)
    drawStrScaled(g, font, '새 파티 만들기', n.titleX, n.titleY, n.titleScale, C.whiteHi, false)
    drawStr(g, font, '이름을 정하면 바로 파티가 만들어집니다', n.subX, n.subY, C.muted, false)

    drawStr(g, font, '파티 이름', n.nameBox.x, n.nameLabelY, C.muted, false)
    if (!txNine(g, 'field', n.nameBox.x, n.nameBox.y, n.nameBox.w, n.nameBox.h, 4, PAD.field)) {
      roundRect(g, n.nameBox.x, n.nameBox.y, n.nameBox.w, n.nameBox.h, 4, (0xCC0B1112 | 0), C.line)
    }
    if (!createBox || String(createBox.getValue() || '') === '') {
      drawStr(g, font, '예) 아스테리아 길드', n.nameBox.x + 6, n.nameBox.y + 5, C.faint, false)
    }

    drawStr(g, font, '파티 색', n.nameBox.x, n.colorLabelY, C.muted, false)
    for (var i = 0; i < S.COLORS.length; i++) {
      var cx = n.nameBox.x + i * (n.sw + n.swGap)
      var hex = S.parseHex(S.COLORS[i].hex)
      var colInt = (0xFF000000 | (hex.r << 16) | (hex.g << 8) | hex.b) | 0
      var chosen = String(st.settingColor).toUpperCase() === String(S.COLORS[i].hex).toUpperCase()
      if (chosen) fillRect(g, cx - 1, n.swY - 1, n.sw + 2, n.sw + 2, C.whiteHi)
      fillRect(g, cx, n.swY, n.sw, n.sw, colInt)
      fillRect(g, cx, n.swY, n.sw, 1, (0x44FFFFFF | 0))
      clicks.push({ x: cx, y: n.swY, w: n.sw, h: n.sw, kind: 'color', color: S.COLORS[i].hex })
    }

    var mk = n.make
    var hov = hit(mx, my, mk.x, mk.y, mk.w, mk.h)
    button(g, font, 'btnMint', 'btnMintHover', mk.x, mk.y, mk.w, mk.h, '파티 만들기', hov, true, C.whiteHi)
    clicks.push({ x: mk.x, y: mk.y, w: mk.w, h: mk.h, kind: 'create' })
    drawStr(g, font, S.NAME_MIN + '~' + S.NAME_MAX + '자 · 만든 사람이 파티장이 됩니다', n.nameBox.x, n.hintY, C.faint, false)
    fillRect(g, n.nameBox.x, n.hintY + 12, n.nameBox.w, 1, C.lineDim)
    drawStr(g, font, '파티를 만들면 초대 탭에서 친구를 부를 수 있어요', n.nameBox.x, n.hintY + 18, C.faint, false)

    // 받은 초대
    var x = S_L.right.x + 4
    var w = S_L.right.w - 8
    drawStr(g, font, '받은 초대', x, S_L.body.y0 - 14, C.muted, false)
    if (!st.invites.length) {
      drawCenter(g, font, '받은 초대가 없습니다', S_L.right.x + S_L.right.w / 2, S_L.body.y0 + 26, 1, C.faint, false)
      drawCenter(g, font, '초대되면 채팅에 [수락] 단추가 뜹니다', S_L.right.x + S_L.right.w / 2, S_L.body.y0 + 40, 1, C.faint, false)
      return
    }
    var rowH = 48
    var area = S_L.rf.divY - 6 - S_L.body.y0
    var vis = Math.max(1, Math.floor(area / rowH))
    for (var j = 0; j < Math.min(vis, st.invites.length); j++) {
      var inv = st.invites[j]
      var ry = S_L.body.y0 + j * rowH
      if (!txNine(g, 'card', x, ry, w, rowH - 6, 6, PAD.card)) roundRect(g, x, ry, w, rowH - 6, 6, C.glass, C.line)
      var hex2 = S.parseHex(inv.color)
      var cInt = (0xFF000000 | (hex2.r << 16) | (hex2.g << 8) | hex2.b) | 0
      fillRect(g, x + 7, ry + 8, 3, 10, cInt)
      drawStr(g, font, fit(font, inv.name, w - 26), x + 14, ry + 6, C.white, false)
      var sub2 = inv.inviter + '님 초대' + (inv.count > 0 ? ' · ' + inv.count + '명' : '')
      drawStr(g, font, fit(font, sub2, w - 26), x + 14, ry + 17, C.faint, false)
      var aw = 54
      var ar = { x: x + w - aw * 2 - 10, y: ry + 26, w: aw, h: 14 }
      var rr = { x: x + w - aw - 4, y: ry + 26, w: aw, h: 14 }
      button(g, font, 'btnMint', 'btnMintHover', ar.x, ar.y, aw, 14, '수락', hit(mx, my, ar.x, ar.y, aw, 14), true, C.whiteHi)
      button(g, font, 'btn', 'btnHover', rr.x, rr.y, aw, 14, '거절', hit(mx, my, rr.x, rr.y, aw, 14), true, C.silver)
      clicks.push({ x: ar.x, y: ar.y, w: aw, h: 14, kind: 'accept', short: inv.short })
      clicks.push({ x: rr.x, y: rr.y, w: aw, h: 14, kind: 'decline', short: inv.short })
    }
  }

  // ══════════════════════════════════════════════════════════════
  //  그리기 — 확인 창 · 알림
  // ══════════════════════════════════════════════════════════════
  function drawConfirm(g, font, mx, my, clicks) {
    if (!st.confirm) return
    var cf = S_L.confirm
    var r = confirmRects()
    fillRect(g, 0, 0, W, H, (0x99000000 | 0))
    if (!txPadded(g, 'confirm', r.cx, r.cy, cf.w, cf.h, PAD.confirm)) {
      roundRect(g, r.cx, r.cy, cf.w, cf.h, 10, (0xF0141A1B | 0), C.line)
    }
    drawStrScaled(g, font, st.confirm.title, r.cx + 16, r.cy + 16, 1.2, C.whiteHi, false)
    var lines = String(st.confirm.body || '').split('\n')
    for (var i = 0; i < lines.length && i < 3; i++) {
      drawStr(g, font, fit(font, lines[i], cf.w - 32), r.cx + 16, r.cy + 40 + i * 12, C.muted, false)
    }
    button(g, font, 'btn', 'btnHover', r.cancel.x, r.cancel.y, r.cancel.w, r.cancel.h, '취소',
      hit(mx, my, r.cancel.x, r.cancel.y, r.cancel.w, r.cancel.h), true, C.silver)
    button(g, font, 'btnDanger', 'btnDangerHover', r.ok.x, r.ok.y, r.ok.w, r.ok.h, st.confirm.ok || '확인',
      hit(mx, my, r.ok.x, r.ok.y, r.ok.w, r.ok.h), true, C.red)
    clicks.push({ x: r.cancel.x, y: r.cancel.y, w: r.cancel.w, h: r.cancel.h, kind: 'confirmCancel' })
    clicks.push({ x: r.ok.x, y: r.ok.y, w: r.ok.w, h: r.ok.h, kind: 'confirmOk' })
  }

  function drawToast(g, font) {
    if (!st.msg) return
    var age = Date.now() - st.msgAt
    if (age > 4000) return
    var alpha = age > 3200 ? Math.max(0, 1 - (age - 3200) / 800) : 1
    var col = st.msgKind === 'err' ? C.red : (st.msgKind === 'ok' ? C.mintHi : C.silver)
    var w = Math.min(W - 60, textW(font, st.msg) + 24)
    var x = (W - w) / 2
    var y = 244
    fillRect(g, x, y, w, 14, (0xE60B1112 | 0))
    boxBorder(g, x, y, w, 14, (0x44FFFFFF | 0))
    drawCenter(g, font, fit(font, st.msg, w - 12), W / 2, y + 3, 1, col, false)
  }

  // ══════════════════════════════════════════════════════════════
  //  입력칸 (EditBox)
  // ══════════════════════════════════════════════════════════════
  var createBox = null
  var searchBox = null
  var nameBox = null
  var descBox = null

  function newBox(screen, x, y, w, h, hint, maxLen, value) {
    if (!McEditBox) return null
    var b = new McEditBox(screen.font, Math.round(x), Math.round(y), Math.round(w), Math.round(h), Text.of(hint))
    try { b.setMaxLength(maxLen) } catch (e1) {}
    try { b.setValue(String(value || '')) } catch (e2) {}
    try { b.setBordered(false) } catch (e3) {}
    try { b.setTextColor((0xFFE9F1EE | 0)) } catch (e4) {}
    try { b.setTextShadow(false) } catch (e5) {}
    return b
  }

  function screenPos(L, x, y, w, h) {
    return {
      x: L.ox + x * L.k,
      y: L.oy + y * L.k,
      w: Math.max(8, w * L.k),
      h: Math.max(6, h * L.k)
    }
  }

  function placeBox(b, L, x, y, w, h) {
    if (!b) return
    var p = screenPos(L, x, y, w, h)
    try { b.setX(Math.round(p.x)) } catch (e1) {
      try { b.x = Math.round(p.x) } catch (e2) {}
    }
    try { b.setY(Math.round(p.y)) } catch (e3) {
      try { b.y = Math.round(p.y) } catch (e4) {}
    }
    try { b.setWidth(Math.round(p.w)) } catch (e5) {
      try { b.width = Math.round(p.w) } catch (e6) {}
    }
  }

  function syncBoxes(screen) {
    if (!screen) return
    var L = layout(screen.width, screen.height)
    var n = S_L.nobody
    if (createBox) placeBox(createBox, L, n.nameBox.x + 4, n.nameBox.y + 3, n.nameBox.w - 8, n.nameBox.h - 6)
    if (searchBox) placeBox(searchBox, L, S_L.right.x + 8 + 19, S_L.body.y0 + 15, S_L.right.w - 16 - 42 - 22, 12)
    if (nameBox) placeBox(nameBox, L, S_L.right.x + 12, 90, S_L.right.w - 24, 12)
    if (descBox) placeBox(descBox, L, S_L.right.x + 12, 121, S_L.right.w - 24, 12)
    try { if (createBox) createBox.visible = !st.hasParty } catch (e1) {}
    try { if (searchBox) searchBox.visible = st.hasParty && st.tab === 'invite' } catch (e2) {}
    try {
      if (nameBox) nameBox.visible = st.hasParty && st.tab === 'settings' && st.canManage
      if (descBox) descBox.visible = st.hasParty && st.tab === 'settings' && st.canManage
    } catch (e3) {}
  }

  function drawBox(g, b, screen, mx, my) {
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

  function syncBoxValues() {
    var focused = null
    try { focused = currentScreen ? currentScreen.getFocused() : null } catch (eFoc) { focused = null }
    if (focused === nameBox || focused === descBox) return
    if (!st.dirty) {
      if (nameBox && st.hasParty && st.tab === 'settings') {
        try { if (String(nameBox.getValue() || '') !== st.name) nameBox.setValue(st.name) } catch (e1) {}
      }
      if (descBox && st.hasParty && st.tab === 'settings') {
        try { if (String(descBox.getValue() || '') !== st.desc) descBox.setValue(st.desc) } catch (e2) {}
      }
    }
  }

  // ══════════════════════════════════════════════════════════════
  //  동작
  // ══════════════════════════════════════════════════════════════
  function switchTab(id) {
    st.tab = id
    st.tabAt = Date.now()
    st.scroll = 0
    st.invScroll = 0
    st.dirty = false
    sound('UI_BUTTON_CLICK', 1.2)
    syncBoxes(currentScreen)
    syncBoxValues()
  }

  function openScreen() {
    var scr = makeScreen()
    currentScreen = scr
    try { mc.setScreen(scr) } catch (e) {
      console.error(logTag + '화면 열기 실패: ' + e)
      currentScreen = null
    }
  }

  function closeScreen() {
    sound('UI_BUTTON_CLICK', 0.9)
    try { sendAct({ act: ACT.CLOSE }) } catch (e) {}
    try { mc.setScreen(null) } catch (e2) {}
    currentScreen = null
    pendingOpen = false
  }

  function askConfirm(kind, title, body, okLabel, payload) {
    st.confirm = { kind: kind, title: title, body: body, ok: okLabel }
    if (payload) {
      for (var k in payload) st.confirm[k] = payload[k]
    }
    sound('UI_BUTTON_CLICK', 0.8)
  }

  function doConfirm() {
    var c = st.confirm
    st.confirm = null
    if (!c) return
    sound('UI_BUTTON_CLICK', 1.1)
    if (c.kind === 'kick') sendAct({ act: ACT.KICK, name: c.name })
    else if (c.kind === 'transfer') sendAct({ act: ACT.TRANSFER, name: c.name })
    else if (c.kind === 'leave') sendAct({ act: ACT.LEAVE })
    else if (c.kind === 'disband') sendAct({ act: ACT.DISBAND })
  }

  function doCreate() {
    var name = createBox ? String(createBox.getValue() || '') : ''
    name = S.cleanPartyName(name)
    if (!S.validPartyName(name)) {
      st.msg = '파티 이름은 ' + S.NAME_MIN + '~' + S.NAME_MAX + '자로 지어 주세요.'
      st.msgKind = 'err'
      st.msgAt = Date.now()
      sound('NOTE_BLOCK_BASS', 0.8)
      return
    }
    sound('UI_BUTTON_CLICK', 1.2)
    sendAct({ act: ACT.CREATE, name: name, desc: '', color: st.settingColor })
  }

  function doSettings() {
    var nm = nameBox ? String(nameBox.getValue() || '') : st.name
    var ds = descBox ? String(descBox.getValue() || '') : st.desc
    nm = S.cleanPartyName(nm)
    if (!S.validPartyName(nm)) {
      st.msg = '파티 이름은 ' + S.NAME_MIN + '~' + S.NAME_MAX + '자로 지어 주세요.'
      st.msgKind = 'err'
      st.msgAt = Date.now()
      sound('NOTE_BLOCK_BASS', 0.8)
      return
    }
    sound('UI_BUTTON_CLICK', 1.2)
    st.dirty = false
    sendAct({ act: ACT.SETTINGS, name: nm, desc: ds, color: st.settingColor })
  }

  function handleClick(kind, a, mx, my) {
    if (kind === 'close') return closeScreen()
    if (kind === 'tab') return switchTab(a.tab)
    if (kind === 'selMember') {
      st.selUuid = a.uuid
      sound('UI_BUTTON_CLICK', 1.3)
      return
    }
    if (kind === 'invite') {
      sound('UI_BUTTON_CLICK', 1.3)
      sendAct({ act: ACT.INVITE, name: a.name })
      return
    }
    if (kind === 'kick') {
      return askConfirm('kick', '파티원 내보내기', '「' + a.name + '」 님을 파티에서 내보낼까요?\n내보낸 사람은 다시 초대해야 합니다.', '내보내기', { name: a.name })
    }
    if (kind === 'transfer') {
      return askConfirm('transfer', '파티장 위임', '「' + a.name + '」 님에게 파티장을 넘길까요?\n넘긴 뒤에는 내가 파티원이 됩니다.', '위임', { name: a.name })
    }
    if (kind === 'leave') {
      return askConfirm('leave', '파티 탈퇴', '이 파티에서 나갈까요?\n파티 땅에서 함께 쓰던 권한도 사라집니다.', '탈퇴')
    }
    if (kind === 'disband') {
      return askConfirm('disband', '파티 해산', '파티를 해산할까요?\n파티원 전원이 파티에서 나가게 됩니다.', '해산')
    }
    if (kind === 'invMode') {
      invMode = a.mode
      st.allyFor = false
      sound('UI_BUTTON_CLICK', 1.3)
      return
    }
    if (kind === 'allyPick') {
      invMode = 'invite'
      st.allyFor = true
      sound('UI_BUTTON_CLICK', 1.2)
      return
    }
    if (kind === 'allyCancel') {
      st.allyFor = false
      return
    }
    if (kind === 'allyAdd') {
      sound('UI_BUTTON_CLICK', 1.3)
      st.allyFor = false
      sendAct({ act: ACT.ALLY_ADD, name: a.name })
      return
    }
    if (kind === 'allyRemove') {
      sound('UI_BUTTON_CLICK', 1.2)
      sendAct({ act: ACT.ALLY_REMOVE, uuid: a.uuid })
      return
    }
    if (kind === 'voice') {
      if (!st.voiceReady) return
      sound('UI_BUTTON_CLICK', 1.2)
      sendAct({ act: ACT.VOICE, on: st.voiceOn ? 0 : 1 })
      return
    }
    if (kind === 'voiceSettings') {
      sound('UI_BUTTON_CLICK', 1.1)
      openVoiceSettings()
      return
    }
    if (kind === 'groups') {
      sound('UI_BUTTON_CLICK', 1.1)
      openGroupsScreen()
      return
    }
    if (kind === 'chunk') {
      if (!st.canManage) return
      sound('UI_BUTTON_CLICK', 1.2)
      sendAct({ act: ACT.CHUNK, on: st.chunkShare ? 0 : 1 })
      return
    }
    if (kind === 'refresh') {
      sound('UI_BUTTON_CLICK', 1.2)
      sendAct({ act: ACT.PING })
      return
    }
    if (kind === 'chunksInfo') {
      // 영토 보호 화면(/청크)으로 넘긴다 — 없으면 안내만
      sound('UI_BUTTON_CLICK', 1.1)
      if (!runCommand('청크')) {
        st.msg = 'FTB Chunks 지도(J)에서 청크를 claim 하면 파티 땅이 됩니다.'
        st.msgKind = ''
        st.msgAt = Date.now()
      }
      return
    }
    if (kind === 'color') {
      st.settingColor = a.color
      st.dirty = true
      sound('UI_BUTTON_CLICK', 1.4)
      return
    }
    if (kind === 'create') return doCreate()
    if (kind === 'settingsSave') return doSettings()
    if (kind === 'accept') {
      sound('UI_BUTTON_CLICK', 1.3)
      sendAct({ act: ACT.ACCEPT, short: a.short })
      return
    }
    if (kind === 'decline') {
      sound('UI_BUTTON_CLICK', 1.0)
      sendAct({ act: ACT.DECLINE, short: a.short })
      return
    }
    if (kind === 'confirmCancel') { st.confirm = null; sound('UI_BUTTON_CLICK', 0.9); return }
    if (kind === 'confirmOk') return doConfirm()
  }

  // ══════════════════════════════════════════════════════════════
  //  화면 클래스
  // ══════════════════════════════════════════════════════════════
  var clickPool = []

  function makeScreen() {
    var scr = new JavaAdapter(McScreen, {
      init() {
        this.super$init()
        var L = layout(this.width, this.height)
        createBox = newBox(this, 0, 0, 10, 10, '파티 이름', S.NAME_MAX, '')
        searchBox = newBox(this, 0, 0, 10, 10, '플레이어 검색', 16, '')
        nameBox = newBox(this, 0, 0, 10, 10, '파티 이름', S.NAME_MAX, st.name)
        descBox = newBox(this, 0, 0, 10, 10, '설명', S.DESC_MAX, st.desc)
        syncBoxes(this)
        syncBoxValues()
      },

      renderBackground(g, mx, my, pt) {
        // 바닐라 어둡기만 — 게임 화면이 비쳐 보인다
        this.super$renderBackground(g, mx, my, pt)
      },

      render(g, mx, my, pt) {
        try {
          var font = this.font
          var L = layout(this.width, this.height)
          var k = L.k
          var vmx = (mx - L.ox) / k
          var vmy = (my - L.oy) / k
          syncBoxes(this)
          syncBoxValues()
          try {
            g.pose().pushPose()
            g.pose().translate(L.ox, L.oy, 0)
            if (k !== 1) g.pose().scale(k, k, 1)
          } catch (eP) {}
          clickPool = []
          drawWindow(g)
          drawHeader(g, font, vmx, vmy, clickPool)
          if (st.hasParty) {
            drawTabs(g, font, vmx, vmy, clickPool)
            drawMembers(g, font, vmx, vmy, clickPool)
            if (st.tab === 'members') drawTabMembers(g, font, vmx, vmy, clickPool)
            else if (st.tab === 'invite') drawTabInvite(g, font, vmx, vmy, clickPool)
            else drawTabSettings(g, font, vmx, vmy, clickPool)
            drawFooter(g, font, vmx, vmy, clickPool)
          } else {
            drawNoParty(g, font, vmx, vmy, clickPool)
            drawFooter(g, font, vmx, vmy, clickPool)
          }
          drawConfirm(g, font, vmx, vmy, clickPool)
          drawToast(g, font)
          try { g.pose().popPose() } catch (ePop) {}
          // 입력칸은 화면 좌표에 직접 그린다 (글자 크기는 게임 폰트 그대로)
          drawBox(g, createBox, this, mx, my)
          drawBox(g, searchBox, this, mx, my)
          drawBox(g, nameBox, this, mx, my)
          drawBox(g, descBox, this, mx, my)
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
          // 입력칸 먼저
          var boxes = [createBox, searchBox, nameBox, descBox]
          for (var b = 0; b < boxes.length; b++) {
            var box = boxes[b]
            if (!boxAt(box, mx, my)) continue
            try { this.setFocused(box) } catch (eF) {}
            try { box.mouseClicked(mx, my, button) } catch (eC) {}
            return true
          }
          try { this.setFocused(null) } catch (eNull) {}
          for (var i = clickPool.length - 1; i >= 0; i--) {
            var a = clickPool[i]
            if (!hit(vx, vy, a.x, a.y, a.w, a.h)) continue
            handleClick(a.kind, a, vx, vy)
            return true
          }
          return false
        } catch (e) {
          console.error(logTag + '클릭 오류: ' + e)
          return true
        }
      },

      mouseScrolled(mx, my, sx, sy) {
        var L = layout(this.width, this.height)
        var vx = (mx - L.ox) / L.k
        var vy = (my - L.oy) / L.k
        if (!st.hasParty) return false
        if (st.confirm) return false
        if (vx >= S_L.left.x && vx <= S_L.left.x + S_L.left.w && vy >= S_L.left.y && vy <= S_L.left.y + S_L.left.h) {
          var vis = visibleCards()
          var max = Math.max(0, st.members.length - vis)
          if (max <= 0) return false
          if (sy > 0 && st.scroll > 0) { st.scroll--; return true }
          if (sy < 0 && st.scroll < max) { st.scroll++; return true }
        }
        if (st.tab === 'invite' && vx >= S_L.right.x && vx <= S_L.right.x + S_L.right.w && vy >= S_L.body.y0 && vy <= S_L.rf.divY) {
          var area = S_L.rf.divY - 6 - (S_L.body.y0 + 26)
          var vis2 = Math.max(1, Math.floor(area / 30))
          var max2 = Math.max(0, st.online.length - vis2)
          if (max2 <= 0) return false
          if (sy > 0 && st.invScroll > 0) { st.invScroll--; return true }
          if (sy < 0 && st.invScroll < max2) { st.invScroll++; return true }
        }
        return false
      },

      keyPressed(keyCode, scanCode, modifiers) {
        try {
          if (keyCode === 256) {
            if (st.confirm) { st.confirm = null; return true }
            if (this.getFocused && this.getFocused()) {
              try { this.setFocused(null) } catch (e1) {}
              return true
            }
            closeScreen()
            return true
          }
          if (keyCode === 258) {
            var ids = ['members', 'invite', 'settings']
            var idx = 0
            for (var i = 0; i < ids.length; i++) if (ids[i] === st.tab) idx = i
            switchTab(ids[(idx + 1) % ids.length])
            return true
          }
          if (keyCode === 257) {
            // Enter — 열려 있는 입력칸에 맞춰 적용
            if (st.hasParty && st.tab === 'settings' && st.canManage) { doSettings(); return true }
            if (!st.hasParty) { doCreate(); return true }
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
    }, Text.of('파티'))
    return scr
  }

  // ══════════════════════════════════════════════════════════════
  //  패킷 · 주기
  // ══════════════════════════════════════════════════════════════
  NetworkEvents.dataReceived(S.PACKET_STATE, event => {
    try {
      applyData(event.data)
      var same = currentScreen && mc.screen === currentScreen
      var force = dNum(event.data, 'force', 0) === 1
      if (!same) {
        if (force || pendingOpen || mc.screen === null) {
          pendingOpen = false
          openScreen()
        }
      }
    } catch (e) {
      console.error(logTag + 'party:state 처리 실패: ' + e)
    }
  })

  var tickN = 0
  ClientEvents.tick(event => {
    tickN++
    // 파티 보이스: 활성화는 서버에 들어간 뒤에야 등록된다 — 1초에 한 번 맞춘다
    if (tickN % 20 === 0) {
      try { pvApplyFromState() } catch (ePV) {}
    }
    // 서버 응답이 없어도 3초 뒤에는 빈 화면으로라도 연다
    if (pendingOpen && (Date.now() - pendingAt) > 3000) {
      pendingOpen = false
      openScreen()
      return
    }
    if (!currentScreen || mc.screen !== currentScreen) return
    if (tickN % 20 !== 0) return
    sendAct({ act: ACT.PING })
  })

  // 생활 수첩의 '파티' 탭이 부른다 → global.PartyShared.cli (Life_Client_v18)
  //   ⚠ KubeJS 1.21 은 client/server 스크립트가 global 에 '키'를 새로 만들지 못한다.
  //      (global.PartyClient = {...} 로 쓰면 이 파일 로드가 통째로 실패한다 —
  //       'global' cannot be assigned to in client or server scripts)
  //      규칙은 global 의 '키'에만 걸린다. startup(Party_Shared_v2)이 담아 둔 객체의
  //      '속성'은 그대로 채울 수 있으므로, 그 그릇(cli)에만 넣는다.
  if (!S.cli) S.cli = {}
  var CLI = S.cli
  CLI.requestOpen = function () {
    requestOpen()
    return true
  }
  CLI.isOpen = function () { return !!(currentScreen && mc.screen === currentScreen) }
  CLI.state = st
  // QA·미리보기용 — 화면의 입력칸을 직접 만질 수 있게
  CLI.debug = {
    boxes: function () {
      return { create: createBox, search: searchBox, name: nameBox, desc: descBox }
    },
    // QA·미리보기용 — 그룹 상태 읽기 캐시(2초)를 버리고 바로 다시 읽게 한다
    groupRefresh: function () {
      gState.at = 0
      gState.has = false
      gState.name = ''
    }
  }

  console.info(logTag + '클라이언트 준비 완료 ( /파티 )')
})()
