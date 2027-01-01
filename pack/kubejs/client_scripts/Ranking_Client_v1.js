// kubejs/client_scripts/Ranking_Client_v1.js
// 필요: kubejs/startup_scripts/Ranking_Shared_v1.js + 서버의 Ranking_Server_v1.js
//        kubejs/assets/kubejs/textures/gui/ranking_parchment/*.png (랭킹 전용 — 4배 슈퍼샘플)
//        kubejs/assets/kubejs/textures/gui/life_parchment/*.png    (왼쪽 9탭 — 인벤토리와 같은 부품)
//
// v2 리뉴얼 (2026-12-18) — 인벤토리 9탭 일체형 · 다크 베이지 & 올리브
//   · 왼쪽에 Life_Client_v18 과 똑같은 세로 9탭(캐릭터·상점·거래소·우편함·생활·지도·파티·출석·랭킹)을
//     창 왼쪽에 밀착 — '랭킹' 탭이 세이지 올리브(#506B3E) 활성 + 오프화이트 글자.
//     아이콘은 life_parchment/icons.png 의 48x48 컬러 RPG 아이콘을 그대로 쓴다.
//     다른 탭을 누르면 지도 창(Map_Client_v1)과 같은 길(global.MapCore.cli.tapTab)로 이동한다.
//   · 창 크기 520x302 (프로필 · 생활 수첩 · 파티와 같은 카드). 작은 화면이면 통째로 축소한다.
//   · 바깥 틀 #C5B9A1 매트 다크 베이지 · 외곽선 #4A4232 · 안쪽 카드 #D0C5AF/#D6CCB7 ·
//     활성/선택 #506B3E 세이지 올리브 · 글자 #2E2A22.
//   · 위에서부터: 머리(서버 랭킹 · 새로고침 · 닫기) — 분야 탭 5개(자산·강화·생활·전투·시간) —
//     분야 머리 — 1~3위 단상(금·은·동 메달 테 + 왕관 + 분야 1위 리본) — 4~10위 목록(얼굴 스킨) —
//     내 순위 바.
//   · 텍스처가 없거나 blit 이 실패하면 그 조각만 fill 그리기로 폴백한다.
//   · 동작(패킷 ranking:open·ranking:refresh · 스킨 얼굴 로딩 · 휠 스크롤 · R 새로고침 · 축소)은 그대로.
//   · 2026-12-19 비율 수정 — 단상 48/44/40 으로 축소, 얼굴 메달 44·스킨 32 로 확대,
//     3위 단상에도 세부 문구(생활 최고 스킬·레벨) 표시, 4등 이하 목록 줄 20(4줄·얼굴 14).
//   · 2026-12-19 사각 얼굴 · 생활 종합 레벨 — 둥근 원 메달 테를 모두 빼고 마크 사각 얼굴만
//     (단상 36 · 목록 16 · 내 순위 16 · 1px 사각 테), 생활 탭은 최고 분야 대신 종합 레벨만 표시.
//
// Rhino 규칙: var 만 사용, 8자리 색은 | 0, blit 은 11인자, drawString 은 시그니처 명시.
(() => {
  var S = global.RankingShared
  if (!S) {
    console.error('[Ranking] kubejs/startup_scripts/Ranking_Shared_v1.js 가 없습니다. 파일을 넣고 게임을 "재시작"하세요.')
    return
  }
  var logTag = '[Ranking] '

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
  var McInventoryScreen = null
  try { McInventoryScreen = Java.loadClass('net.minecraft.client.gui.screens.inventory.InventoryScreen') } catch (eInv) { McInventoryScreen = null }
  var McSimpleSound = null
  try { McSimpleSound = Java.loadClass('net.minecraft.client.resources.sounds.SimpleSoundInstance') } catch (e2) { McSimpleSound = null }
  var McSoundEvents = null
  try { McSoundEvents = Java.loadClass('net.minecraft.sounds.SoundEvents') } catch (e3) { McSoundEvents = null }

  // 캐릭터 얼굴(스킨) — 1.21.1 바이트코드로 확인한 공개 메서드만 쓴다
  //   PlayerFaceRenderer.draw(GuiGraphics, ResourceLocation, int, int, int, boolean hat, boolean flip)
  //   SkinManager.getOrLoad(GameProfile) → CompletableFuture<PlayerSkin> · getInsecureSkin(GameProfile) → PlayerSkin
  var FaceCls = null
  try { FaceCls = Java.loadClass('net.minecraft.client.gui.components.PlayerFaceRenderer') } catch (e4) { FaceCls = null }
  var GameProfileCls = null
  try { GameProfileCls = Java.loadClass('com.mojang.authlib.GameProfile') } catch (e5) { GameProfileCls = null }
  var PropertyCls = null
  try { PropertyCls = Java.loadClass('com.mojang.authlib.properties.Property') } catch (e6) { PropertyCls = null }
  var UUIDCls = null
  try { UUIDCls = Java.loadClass('java.util.UUID') } catch (e7) { UUIDCls = null }
  var FileCls = null
  try { FileCls = Java.loadClass('java.io.File') } catch (e8) { FileCls = null }
  var FilesCls = null
  try { FilesCls = Java.loadClass('java.nio.file.Files') } catch (e9) { FilesCls = null }
  var PathsCls = null
  try { PathsCls = Java.loadClass('java.nio.file.Paths') } catch (e10) { PathsCls = null }
  var CharsetsCls = null
  try { CharsetsCls = Java.loadClass('java.nio.charset.StandardCharsets') } catch (e11) { CharsetsCls = null }

  // ══════════════════════════════════════════════════════════════
  // 색 — 우편함톤 2번 '차분한 다크 베이지' (Life_Client_v18 · Profile · Party 와 같은 값)
  // ══════════════════════════════════════════════════════════════
  var TH = {
    mat: (0xFFC5B9A1 | 0), matHi: (0xFFD6CCB7 | 0), matDk: (0xFFB3A68D | 0),
    edge: (0xFF4A4232 | 0), edgeMid: (0xFF6E6654 | 0), edgeSoft: (0xFF7C715D | 0),
    card: (0xFFD0C5AF | 0), cardHi: (0xFFD6CCB7 | 0), paper: (0xFFC8BCA4 | 0), paperEdge: (0xFF6E6654 | 0),
    ink: (0xFF2E2A22 | 0), inkSoft: (0xFF57503F | 0), inkFaint: (0xFF7A7260 | 0), inkGold: (0xFF6E5A2C | 0),
    inkGreen: (0xFF3F5B36 | 0), inkRed: (0xFF9E4238 | 0),
    sage: (0xFF506B3E | 0), sageDk: (0xFF33462A | 0), sageHi: (0xFF92B27A | 0), offwhite: (0xFFF4F1EA | 0),
    gold: (0xFF8A6420 | 0), goldHi: (0xFFB08A32 | 0), goldDk: (0xFF5E4A1E | 0),
    silver: (0xFF4C5765 | 0), bronze: (0xFF7A4A22 | 0),
    emerald: (0xFF4A6B3E | 0),
    line: (0x556E6654 | 0), lineSoft: (0x338A7F6C | 0),
    shade: (0x661A1812 | 0), shadeSoft: (0x331A1812 | 0),
    barTrack: (0xFF9C9079 | 0), barFill: (0xFF506B3E | 0),
    hover: (0x33FFF7E0 | 0)
  }

  // ══════════════════════════════════════════════════════════════
  // 텍스처 — assets/kubejs/textures/gui/ranking_parchment/ + life_parchment/(9탭 부품)
  //   · TEX_SIZE = PNG 픽셀 크기 (11인자 blit 의 texW/texH)
  //   · TEX_SCALE = 설계 px → PNG texel 배율 (ranking_parchment = 2배 · life 원본 = 1배)
  //   · 텍스처가 없거나 blit 이 실패하면 그 조각만 fill 그리기로 폴백
  // ══════════════════════════════════════════════════════════════
  var RP = 'kubejs:textures/gui/ranking_parchment/'
  var LP = 'kubejs:textures/gui/life_parchment/'
  var TEX = {
    frame: RP + 'frame.png',
    icons: RP + 'icons.png',
    podium1: RP + 'podium1.png',
    podium2: RP + 'podium2.png',
    podium3: RP + 'podium3.png',
    crownKing: RP + 'crown_king.png',
    crownSilver: RP + 'crown_silver.png',
    crownBronze: RP + 'crown_bronze.png',
    ribbon: RP + 'ribbon.png',
    lwidgets: LP + 'widgets.png',
    licons: LP + 'icons.png'
  }
  var TEX_SIZE = {
    frame: [512, 512],
    icons: [288, 48],
    podium1: [300, 96],
    podium2: [300, 88],
    podium3: [300, 80],
    crownKing: [40, 32],
    crownSilver: [28, 22],
    crownBronze: [28, 22],
    ribbon: [136, 24],
    lwidgets: [256, 128],
    licons: [384, 240]
  }
  var TEX_SCALE = {
    frame: 2, icons: 1,
    podium1: 2, podium2: 2, podium3: 2,
    crownKing: 2, crownSilver: 2, crownBronze: 2,
    ribbon: 2,
    lwidgets: 1, licons: 1
  }
  // frame.png 9조각 — [x, y, 모서리 c, 변 e] (설계 px · ranking_parchment_art/build.py 의 N9 와 같다)
  var N9 = {
    win: [0, 0, 14, 16],
    card: [48, 0, 9, 10],
    cardHi: [80, 0, 9, 10],
    cardSel: [112, 0, 9, 10],
    panel: [144, 0, 7, 8],
    inset: [170, 0, 5, 8],
    pillSage: [192, 0, 5, 6],
    pillNeutral: [212, 0, 5, 6],
    pillGold: [232, 0, 5, 6],
    tabOn: [0, 48, 6, 8],
    tabOff: [24, 48, 6, 8],
    tabHover: [48, 48, 6, 8],
    btn: [72, 48, 6, 8],
    btnHover: [96, 48, 6, 8],
    rowOff: [0, 84, 4, 6],
    rowHover: [20, 84, 4, 6],
    rowMe: [40, 84, 4, 6],
    shadow: [0, 108, 14, 8]
  }
  // life widgets.png — 9조각 [x, y, c, e] · 닫기 단추 [x, y, 14, 14]
  var LWID = {
    tab_off: [0, 52, 6, 8], tab_on: [44, 52, 6, 8], tab_hover: [88, 52, 6, 8],
    close0: [60, 80, 14, 14], close1: [76, 80, 14, 14]
  }
  // ranking icons.png — 48x48 셀 · 6열 1행
  var ICON_CELL = 48
  var RIC = {
    coin: [0, 0, 48, 48], anvil: [48, 0, 48, 48], sprout: [96, 0, 48, 48],
    sword: [144, 0, 48, 48], hourglass: [192, 0, 48, 48], refresh: [240, 0, 48, 48]
  }
  // life icons.png — 48x48 셀 · 8열 5행 (9탭 아이콘)
  var LIC = {
    knight: [0, 192, 48, 48], sprout: [48, 0, 48, 48], coinbag: [96, 0, 48, 48], map: [144, 0, 48, 48],
    party: [192, 0, 48, 48], crest: [240, 0, 48, 48], gear: [288, 0, 48, 48], coin: [336, 0, 48, 48],
    lock: [96, 96, 48, 48], check: [144, 96, 48, 48], book: [192, 96, 48, 48], skill: [288, 192, 48, 48], calendar: [240, 96, 48, 48],
    crown: [288, 96, 48, 48], scales: [336, 96, 48, 48], mail: [0, 144, 48, 48], arrow: [48, 96, 48, 48],
    head: [240, 48, 48, 48]
  }
  // 카테고리 → 분야 아이콘 키 (ranking_parchment/icons.png)
  var CAT_ICON = {
    wealth: 'coin',
    forge: 'anvil',
    life: 'sprout',
    combat: 'sword',
    play: 'hourglass'
  }
  // 분야별 단상·왕관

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
  }

  // 11인자 blit — u/v/sw/sh 는 설계 px 로 넘기고 여기서 TEX_SCALE 배 한다
  function txBlit(g, key, dx, dy, dw, dh, u, v, sw, sh) {
    if (!TX.tried) txInit()
    var rl = TX.map[key]
    var sz = TEX_SIZE[key]
    if (!rl || !sz) return false
    var x0 = Math.round(dx)
    var y0 = Math.round(dy)
    var w0 = Math.round(dw)
    var h0 = Math.round(dh)
    if (w0 <= 0 || h0 <= 0 || sw <= 0 || sh <= 0) return true
    var sc = TEX_SCALE[key] || 1
    try {
      g.blit(rl, x0, y0, w0, h0, Math.round(u * sc), Math.round(v * sc), Math.round(sw * sc), Math.round(sh * sc), sz[0], sz[1])
      return true
    } catch (e) {
      TX.fail++
      delete TX.map[key]
      console.error(logTag + '텍스처 blit 실패(11인자, ' + key + ') → 기본 그리기로 전환: ' + e)
      return false
    }
  }

  // 1:1 그리기 (설계 크기 그대로)
  function txFit(g, key, x, y, w, h) {
    var sz = TEX_SIZE[key]
    if (!sz) return false
    var sc = TEX_SCALE[key] || 1
    return txBlit(g, key, x, y, w, h, 0, 0, sz[0] / sc, sz[1] / sc)
  }

  // 9조각 — reg [x, y, 모서리 c, 변 e] (설계 px). 모서리는 1:1, 변·가운데는 늘린다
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

  function txIcon(g, name, x, y, size) {
    var reg = RIC[name]
    if (!reg) return false
    var s = size || 12
    return txBlit(g, 'icons', x, y, s, s, reg[0], reg[1], ICON_CELL, ICON_CELL)
  }

  function txLifeIcon(g, name, x, y, size) {
    var reg = LIC[name]
    if (!reg) return false
    var s = size || 16
    return txBlit(g, 'licons', x, y, s, s, reg[0], reg[1], ICON_CELL, ICON_CELL)
  }

  // ══════════════════════════════════════════════════════════════
  // 그리기 기본 — g.fill 은 끝점 좌표라 fillRect 로 통일
  // ══════════════════════════════════════════════════════════════
  function fillRect(g, x, y, w, h, col) {
    if (w <= 0 || h <= 0) return
    try { g.fill(Math.round(x), Math.round(y), Math.round(x + w), Math.round(y + h), (col | 0)) } catch (e) {}
  }

  function withAlpha(col, a) {
    return ((((col | 0) & 0xFFFFFF) | ((a & 0xFF) << 24)) | 0)
  }

  var GRAD_OK = true
  function vgrad(g, x, y, w, h, top, bot) {
    if (w <= 0 || h <= 0) return
    if (GRAD_OK) {
      try {
        g.fillGradient(Math.round(x), Math.round(y), Math.round(x + w), Math.round(y + h), top | 0, bot | 0)
        return
      } catch (e) {
        GRAD_OK = false
        console.error(logTag + 'fillGradient 사용 불가 → 단색으로: ' + e)
      }
    }
    fillRect(g, x, y, w, h, top)
  }

  function boxBorder(g, x, y, w, h, col) {
    fillRect(g, x, y, w, 1, col)
    fillRect(g, x, y + h - 1, w, 1, col)
    fillRect(g, x, y, 1, h, col)
    fillRect(g, x + w - 1, y, 1, h, col)
  }

  function dot(g, cx, cy, r, col) {
    fillRect(g, cx - r, cy, r * 2, 1, col)
    fillRect(g, cx, cy - r, 1, r * 2, col)
  }

  // 글자 — Rhino 에서 6인자 drawString 은 int/float 오버로드가 겹쳐 터진다
  var DRAW_STR_SIG = 'drawString(net.minecraft.client.gui.Font,java.lang.String,int,int,int,boolean)'
  function drawStr(g, font, text, x, y, color, shadow) {
    var s = String(text === undefined || text === null ? '' : text)
    if (!s) return
    var x0 = Math.round(x)
    var y0 = Math.round(y)
    var c = (color | 0)
    var sh = false // 베이지 배경 — 그림자 겹침 방지
    try {
      if (typeof g[DRAW_STR_SIG] === 'function') {
        g[DRAW_STR_SIG](font, s, x0, y0, c, sh)
        return
      }
    } catch (e1) {}
    try { g.drawString(font, s, x0, y0, c, sh); return } catch (e2) {}
    try { g.drawString(font, s, x0, y0, c) } catch (e3) {}
  }

  // 글자 폭 캐시 — 같은 문자열을 매 프레임 다시 재지 않는다 (폰트 바뀌면 비운다)
  var widthCache = {}
  var widthCacheCount = 0
  var widthCacheFont = null
  function textWidth(font, text) {
    var s = String(text === undefined || text === null ? '' : text)
    if (!s) return 0
    if (widthCacheFont !== font) {
      widthCache = {}
      widthCacheCount = 0
      widthCacheFont = font
      fitCache = {}
      fitCacheCount = 0
    }
    var w = widthCache[s]
    if (w === undefined) {
      w = font.width(s)
      if (widthCacheCount > 512) { widthCache = {}; widthCacheCount = 0 }
      widthCache[s] = w
      widthCacheCount++
    }
    return w
  }

  function drawCenterStr(g, font, text, cx, y, color, shadow) {
    var s = String(text === undefined || text === null ? '' : text)
    if (!s) return
    drawStr(g, font, s, cx - textWidth(font, s) / 2, y, color, shadow)
  }

  function drawRightStr(g, font, text, right, y, color, shadow) {
    var s = String(text === undefined || text === null ? '' : text)
    if (!s) return
    drawStr(g, font, s, right - textWidth(font, s), y, color, shadow)
  }

  function drawScaledCenter(g, font, text, cx, y, color, scale) {
    var s = String(text === undefined || text === null ? '' : text)
    if (!s) return
    var k = Number(scale) || 1
    var w = textWidth(font, s)
    try {
      g.pose().pushPose()
      g.pose().translate(Math.round(cx), Math.round(y), 0)
      g.pose().scale(k, k, 1)
      drawStr(g, font, s, -w / 2, 0, color, false)
      g.pose().popPose()
      return
    } catch (e) {}
    drawCenterStr(g, font, s, cx, y, color, false)
  }

  var fitCache = {}
  var fitCacheCount = 0
  function fitText(font, text, maxW) {
    var s = String(text === undefined || text === null ? '' : text)
    if (maxW <= 0) return ''
    var cacheKey = maxW + '|' + s
    var cached = fitCache[cacheKey]
    if (cached !== undefined) return cached
    var result = s
    if (textWidth(font, s) > maxW) {
      var out = ''
      for (var i = 0; i < s.length; i++) {
        if (textWidth(font, out + s.charAt(i) + '..') > maxW) break
        out += s.charAt(i)
      }
      result = out.length > 0 ? (out + '..') : ''
    }
    if (fitCacheCount > 512) { fitCache = {}; fitCacheCount = 0 }
    fitCache[cacheKey] = result
    fitCacheCount++
    return result
  }

  // 값 표기 캐시 (카테고리|값 → 문자열)
  var fmtCache = {}
  var fmtCacheCount = 0
  function fmtValueCached(catId, value) {
    var key = catId + '|' + value
    var v = fmtCache[key]
    if (v === undefined) {
      v = S.fmtValue(catId, value)
      if (fmtCacheCount > 256) { fmtCache = {}; fmtCacheCount = 0 }
      fmtCache[key] = v
      fmtCacheCount++
    }
    return v
  }

  function hit(mx, my, x, y, w, h) {
    return mx >= x && mx < x + w && my >= y && my < y + h
  }

  function ease(t) {
    if (t < 0) t = 0
    if (t > 1) t = 1
    return 1 - (1 - t) * (1 - t)
  }

  // 1.21.1 의 SoundEvents 는 Holder<SoundEvent> 다 — value() 로 벗겨서 쓴다.
  // (벗기지 않고 forUI 에 넘기면 조용히 아무 소리도 나지 않는다)
  function soundField(name) {
    if (!McSoundEvents) return null
    try {
      var v = McSoundEvents[name]
      if (v === undefined || v === null) return null
      try { if (typeof v.value === 'function') return v.value() } catch (e1) {}
      try {
        var inner = v.value
        if (inner !== undefined && inner !== null && typeof inner !== 'function') return inner
      } catch (e2) {}
      return v
    } catch (e3) {}
    return null
  }

  function sound(name, pitch) {
    try { var ra = (typeof global !== 'undefined' && global) ? global.RaksAudio : null; if (ra && ra.cli && typeof ra.cli.playUi === 'function') return ra.cli.playUi(name, pitch) } catch (eRa) {}   // 🔊 18번 사운드 믹서: UI 배율(0~100%) 곱해 재생 — 실패/음소거 시 아래 원래 경로
    try {
      var ev = soundField(name)
      if (!ev) return false
      var p = Number(pitch)
      if (!p || p <= 0 || isNaN(p)) p = 1
      var played = false
      try {
        if (McSimpleSound && mc && typeof mc.getSoundManager === 'function') {
          var mgr = mc.getSoundManager()
          if (mgr) {
            var inst = null
            try { inst = McSimpleSound.forUI(ev, p) } catch (e4) { inst = McSimpleSound.forUI(ev, p, 0.4) }
            if (inst) { mgr.play(inst); played = true }
          }
        }
      } catch (e5) { played = false }
      if (!played) {
        try {
          var pl = mc ? mc.player : null
          if (pl && typeof pl.playSound === 'function') { pl.playSound(ev, 0.4, p); played = true }
        } catch (e6) { played = false }
      }
      return played
    } catch (eAll) {}
    return false
  }

  // ══════════════════════════════════════════════════════════
  // 캐릭터 얼굴 — 스킨 로딩 · 캐시
  //
  //   1) 지금 접속 중이면 탭 목록의 PlayerInfo.getSkin() → PlayerSkin.texture() 를 바로 쓴다
  //   2) 접속 중이 아니어도 서버가 함께 내려준 textures 프로퍼티(값/서명)로 GameProfile 을 만들어
  //      SkinManager.getOrLoad(GameProfile) 로 비동기 로드한다 (바닐라 스킨 디스크 캐시도 그대로 탐)
  //   3) 접속 중에 받은 텍스처 프로퍼티는 클라이언트 메모리와 config/ranking_skins_v1.txt 에 챙겨 둔다
  //   4) 아직 로딩 중이거나 스킨이 없으면 null → 화면은 첫 글자 메달리온으로 폴백
  // ══════════════════════════════════════════════════════════
  var FACE_FILE = 'ranking_skins_v1.txt'
  var FACE_FAIL_MS = 30000
  var FACE_DISK_MAX = 200
  var SK = {
    src: {},       // uuid -> { name, v, s } — textures 프로퍼티 (서버 패킷 · 접속자 · 디스크)
    ready: {},     // uuid -> { tex, name, v } — 그릴 수 있는 얼굴
    pending: {},   // uuid -> { fut, name, v, at }
    fail: {},      // uuid -> { at, v }
    uuids: {},     // uuid 문자열 -> java.util.UUID | null
    diskTried: false,
    dirty: false,
    lastSave: 0
  }

  function isUuidText(key) {
    var s = String(key || '')
    if (s.length !== 36) return false
    for (var i = 0; i < 36; i++) {
      var c = s.charAt(i)
      if (i === 8 || i === 13 || i === 18 || i === 23) {
        if (c !== '-') return false
        continue
      }
      if (!((c >= '0' && c <= '9') || (c >= 'a' && c <= 'f') || (c >= 'A' && c <= 'F'))) return false
    }
    return true
  }

  function uuidObjOf(uuid) {
    var key = String(uuid || '')
    if (!key) return null
    if (SK.uuids[key] !== undefined) return SK.uuids[key]
    if (!UUIDCls || !isUuidText(key)) { SK.uuids[key] = null; return null }
    var u = null
    try { u = UUIDCls.fromString(key) } catch (e) { u = null }
    SK.uuids[key] = u
    return u
  }

  function plainName(name) {
    var s = String(name === undefined || name === null ? '' : name).trim()
    var i = s.indexOf('] ')
    if (i >= 0) s = s.substring(i + 2)
    if (!s) s = 'player'
    return s
  }

  // GameProfile 의 properties 에서 textures 프로퍼티 하나를 꺼낸다
  function texturesOfProfile(prof) {
    if (!prof) return null
    try {
      var props = prof.getProperties()
      if (!props) return null
      var col = props.get('textures')
      if (!col) return null
      var it = null
      try { it = col.iterator() } catch (e1) { it = null }
      if (!it || !it.hasNext()) return null
      var pr = it.next()
      if (!pr) return null
      var v = ''
      try { v = String(pr.value() || '') } catch (e2) { v = '' }
      if (!v) return null
      var s = ''
      try {
        var sg = pr.signature()
        if (sg !== null && sg !== undefined) s = String(sg)
      } catch (e3) { s = '' }
      return { v: v, s: s }
    } catch (eAll) {}
    return null
  }

  function texturesOfInfo(info) {
    if (!info) return null
    var prof = null
    try { prof = info.getProfile() } catch (e0) { prof = null }
    if (!prof) return null
    var tx = texturesOfProfile(prof)
    if (!tx) return null
    var nm = ''
    try { nm = String(prof.getName() || '') } catch (e1) { nm = '' }
    return { v: tx.v, s: tx.s, name: nm }
  }

  function setSkinSource(uuid, name, v, s) {
    var key = String(uuid || '')
    if (!key || !v) return
    var cur = SK.src[key]
    if (cur && cur.v === v) {
      if (name && !cur.name) cur.name = String(name)
      if (s && !cur.s) cur.s = String(s)
      return
    }
    SK.src[key] = {
      name: String(name || (cur && cur.name) || ''),
      v: String(v),
      s: String(s || '')
    }
    SK.dirty = true
    // 텍스처가 바뀌었으면(스킨 변경) 예전 얼굴을 버리고 다시 불러오게 한다
    if (SK.ready[key]) delete SK.ready[key]
    if (SK.pending[key]) delete SK.pending[key]
    if (SK.fail[key]) delete SK.fail[key]
  }

  // ── 클라이언트 디스크 캐시 (config/ranking_skins_v1.txt) ──────────
  function skinFilePath() {
    if (!FileCls) return ''
    var base = null
    try { base = mc.gameDirectory } catch (e0) { base = null }
    if (!base) return ''
    try {
      var dir = new FileCls(base, 'config')
      var f = new FileCls(dir, FACE_FILE)
      return String(f.getPath())
    } catch (e1) {}
    return ''
  }

  function loadSkinDisk() {
    if (SK.diskTried) return
    SK.diskTried = true
    if (!FilesCls || !PathsCls) return
    var path = skinFilePath()
    if (!path) return
    try {
      var p = PathsCls.get(path)
      if (!FilesCls.exists(p)) return
      var text = ''
      try { text = String(FilesCls.readString(p)) } catch (e1) { text = '' }
      if (!text) return
      var lines = text.split('\n')
      var n = 0
      for (var i = 0; i < lines.length && n < FACE_DISK_MAX; i++) {
        var line = String(lines[i]).trim()
        if (!line) continue
        var a = line.split('|')
        if (a.length < 3) continue
        var uuid = a[0]
        var nm = a[1]
        var v = a[2]
        var s = a[3] || ''
        if (!isUuidText(uuid) || !v) continue
        if (!SK.src[uuid]) {
          SK.src[uuid] = { name: nm, v: v, s: s }
          n++
        }
      }
    } catch (e) {}
  }

  function saveSkinDisk() {
    if (!SK.dirty) return
    var now = Date.now()
    if (!FilesCls || !PathsCls) { SK.dirty = false; return }
    var path = skinFilePath()
    if (!path) { SK.dirty = false; return }
    var lines = []
    for (var uuid in SK.src) {
      var it = SK.src[uuid]
      if (!it || !it.v || !isUuidText(uuid)) continue
      lines.push([uuid, String(it.name || ''), String(it.v), String(it.s || '')].join('|'))
      if (lines.length >= FACE_DISK_MAX) break
    }
    try {
      var p = PathsCls.get(path)
      try { if (p.getParent()) FilesCls.createDirectories(p.getParent()) } catch (e0) {}
      var text = lines.join('\n') + '\n'
      var ok = false
      try { FilesCls.writeString(p, text); ok = true } catch (e1) { ok = false }
      if (!ok) {
        try { FilesCls.writeString(p, text, CharsetsCls.UTF_8); ok = true } catch (e2) { ok = false }
      }
      if (ok) { SK.dirty = false; SK.lastSave = now }
    } catch (eAll) {}
  }

  // ── 접속 중 PlayerInfo · SkinManager ───────────────────────────
  function onlineInfoOf(uuid) {
    var conn = null
    try { conn = mc.getConnection() } catch (e0) { conn = null }
    if (!conn) return null
    var u = uuidObjOf(uuid)
    if (!u) return null
    try {
      var info = conn.getPlayerInfo(u)
      if (info) return info
    } catch (e1) {}
    return null
  }

  // 기본(스티브) 스킨은 textureUrl() 이 null 이다 — 진짜로 불러온 스킨만 쓴다
  function realTextureOf(skin) {
    if (!skin) return null
    var url = null
    try { url = skin.textureUrl() } catch (e0) { url = null }
    if (!url) return null
    var tex = null
    try { tex = skin.texture() } catch (e1) { tex = null }
    return tex || null
  }

  function resolveSkinFuture(uuid, fut, nm, vend) {
    var skin = null
    try { skin = fut.join() } catch (e0) { skin = null }
    delete SK.pending[uuid]
    var tex = realTextureOf(skin)
    if (tex) {
      SK.ready[uuid] = { tex: tex, name: nm, v: vend, checkedAt: Date.now() }
      delete SK.fail[uuid]
    } else {
      SK.fail[uuid] = { at: Date.now(), v: vend }
    }
  }

  function startSkinLoad(uuid, displayName) {
    var src = SK.src[uuid]
    var vend = src ? src.v : ''
    if (!GameProfileCls || !PropertyCls) {
      SK.fail[uuid] = { at: Date.now(), v: vend }
      return
    }
    var u = uuidObjOf(uuid)
    if (!u) {
      SK.fail[uuid] = { at: Date.now(), v: vend }
      return
    }
    var nm = (src && src.name) ? src.name : plainName(displayName)
    if (!nm) nm = 'player'
    var sm = null
    try { sm = mc.getSkinManager() } catch (e0) { sm = null }
    if (!sm) {
      SK.fail[uuid] = { at: Date.now(), v: vend }
      return
    }
    try {
      var profile = new GameProfileCls(u, nm)
      if (src && src.v) {
        var prop = null
        if (src.s) {
          try { prop = new PropertyCls('textures', src.v, src.s) } catch (e1) { prop = null }
        }
        if (!prop) prop = new PropertyCls('textures', src.v)
        profile.getProperties().put('textures', prop)
      }
      var fut = null
      try { fut = sm.getOrLoad(profile) } catch (e2) { fut = null }
      if (!fut) {
        SK.fail[uuid] = { at: Date.now(), v: vend }
        return
      }
      // 이미 메모리 캐시에 올라와 있으면 즉시 쓴다
      try {
        var quick = sm.getInsecureSkin(profile)
        var qtex = realTextureOf(quick)
        if (qtex) {
          SK.ready[uuid] = { tex: qtex, name: nm, v: vend, checkedAt: Date.now() }
          delete SK.pending[uuid]
          delete SK.fail[uuid]
          return
        }
      } catch (e3) {}
      var done = false
      try { done = !!fut.isDone() } catch (e4) { done = false }
      if (done) {
        resolveSkinFuture(uuid, fut, nm, vend)
        if (SK.ready[uuid]) return
        return
      }
      SK.pending[uuid] = { fut: fut, name: nm, v: vend, at: Date.now() }
    } catch (eAll) {
      SK.fail[uuid] = { at: Date.now(), v: vend }
    }
  }

  // 이 uuid 에 그릴 수 있는 스킨 텍스처(ResourceLocation). 없으면 null → 첫 글자 메달리온
  var FACE_READY_TTL_MS = 1000

  function faceTextureFor(uuid, displayName) {
    var key = String(uuid || '')
    if (!key || !isUuidText(key)) return null
    if (!SK.diskTried) loadSkinDisk()
    // 이미 그릴 수 있는 얼굴은 1초에 한 번만 접속자 목록과 대조한다
    // (매 프레임 PlayerInfo 조회·프로퍼티 파싱을 반복하지 않는다)
    var readyNow = SK.ready[key]
    if (readyNow && readyNow.tex && (Date.now() - (readyNow.checkedAt || 0)) < FACE_READY_TTL_MS) {
      return readyNow.tex
    }

    // 1) 지금 접속 중이면 탭 목록의 PlayerSkin 을 바로 쓴다
    var info = onlineInfoOf(key)
    if (info) {
      var tx = texturesOfInfo(info)
      if (tx) setSkinSource(key, tx.name || plainName(displayName), tx.v, tx.s)
      var skin = null
      try { skin = info.getSkin() } catch (e0) { skin = null }
      var liveTex = realTextureOf(skin)
      if (liveTex) {
        SK.ready[key] = { tex: liveTex, name: (tx && tx.name) ? tx.name : plainName(displayName), v: tx ? tx.v : '', checkedAt: Date.now() }
        delete SK.pending[key]
        delete SK.fail[key]
        saveSkinDisk()
        return liveTex
      }
    }

    // 2) 메모리에 이미 불러 둔 얼굴
    var r = SK.ready[key]
    if (r && r.tex) {
      r.checkedAt = Date.now()
      return r.tex
    }

    // 3) 비동기 로드가 끝났는지 확인
    var p = SK.pending[key]
    if (p) {
      var isDone = false
      try { isDone = !!p.fut.isDone() } catch (e1) { isDone = false }
      if (isDone) {
        resolveSkinFuture(key, p.fut, p.name, p.v)
        r = SK.ready[key]
        if (r && r.tex) return r.tex
      }
      return null
    }

    // 4) 실패한 뒤에는 잠시 기다린다 (같은 텍스처면 30초에 한 번 다시 시도)
    var src = SK.src[key]
    var sv = src ? src.v : ''
    var f = SK.fail[key]
    if (f) {
      if (f.v === sv && (Date.now() - f.at) < FACE_FAIL_MS) return null
      delete SK.fail[key]
    }

    // 5) 새로 불러온다 — 서버 패킷/접속 중에 챙긴 textures 프로퍼티로 GameProfile 을 만든다
    startSkinLoad(key, displayName)
    saveSkinDisk()
    r = SK.ready[key]
    return (r && r.tex) ? r.tex : null
  }

  function drawFace(g, tex, x, y, size, hat) {
    if (!FaceCls || !tex) return false
    try {
      FaceCls.draw(g, tex, Math.round(x), Math.round(y), Math.round(size), !!hat, false)
      return true
    } catch (e) {
      return false
    }
  }

  // 사각 얼굴 테 — 둥근 원 메달 테 없이 1px 사각 테두리(+옅은 그림자)만 뒤에 깐다
  function avatarPlate(g, x, y, size, borderCol, shadowOff) {
    if (shadowOff) fillRect(g, x - 1 + shadowOff, y - 1 + shadowOff, size + 2, size + 2, TH.shadeSoft)
    fillRect(g, x - 1, y - 1, size + 2, size + 2, borderCol)
  }

  // 스킨을 아직 못 불러왔을 때 — 얼굴 자리에 사각 판을 깔고 첫 글자를 가운데에 그린다
  function drawAvatarInitial(g, font, text, x, y, size, color) {
    fillRect(g, x, y, size, size, TH.paper)
    fillRect(g, x, y, size, 1, TH.cardHi)
    fillRect(g, x, y, 1, size, TH.cardHi)
    drawCenterStr(g, font, text, x + size / 2, y + Math.round((size - 9) / 2), color, false)
  }

  // ══════════════════════════════════════════════════════════════
  // 상태 · 패킷
  // ══════════════════════════════════════════════════════════════
  var WIN_W = 520
  var WIN_H = 302
  // 왼쪽 9탭 독 — Life_Client_v18 의 TABS 와 같은 순서·아이콘
  var TAB_W = 48
  var TAB_H = 28
  var TAB_GAP = 2
  var TAB_STEP = TAB_H + TAB_GAP
  var TAB_COUNT = 7
  var TAB_STRIP_H = (9 - 1) * TAB_STEP + TAB_H   // 9탭 최대 기준(차원별 7 또는 8)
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
  var DOCK_X = -TAB_W
  // 2026-12-20 형락님: 위 6탭은 창 맨 위에서 시작 · '메뉴' 탭 1개만 창 맨 아래 고정
  var DOCK_TOP = 14
  var DOCK_BOTTOM = 14
  var DOCK_Y = DOCK_TOP                                   // 14 — 첫 탭(캐릭터) 위 여백
  var DOCK_MENU_Y = WIN_H - DOCK_BOTTOM - TAB_H           // 302 → 260

  var state = {
    tab: 'wealth',
    cats: {},
    updated: 0,
    total: 0,
    msg: '',
    tabAt: 0,
    refreshAt: 0,
    scroll: 0,
    scrollAt: 0,
    hasData: false,
    dataVersion: 0,
    meName: ''
  }
  var LAY = { k: 1, ox: 0, oy: 0, w: WIN_W, h: WIN_H }
  var currentScreen = null
  var frameNow = 0

  // 클릭 영역 풀 — 매 프레임 객체·클로저를 만들지 않고 재사용한다
  var clickPool = []
  var clickCount = 0
  function addClick(x, y, w, h, kind, id) {
    var a = clickPool[clickCount]
    if (!a) {
      a = { x: 0, y: 0, w: 0, h: 0, kind: '', id: '' }
      clickPool.push(a)
    }
    a.x = x; a.y = y; a.w = w; a.h = h; a.kind = kind; a.id = id || ''
    clickCount++
  }

  function dStr(data, key) {
    if (!data) return ''
    var v = ''
    try { v = String(data.getString(key) || '') } catch (e) { v = '' }
    if (v.length >= 2 && v.charAt(0) === '"' && v.charAt(v.length - 1) === '"') v = v.substring(1, v.length - 1)
    return v
  }

  function dNum(data, key) {
    var s = dStr(data, key)
    var n = parseInt(s, 10)
    return isNaN(n) ? 0 : n
  }

  function parseMe(text) {
    var a = String(text || '').split('|')
    return {
      rank: parseInt(a[0], 10) || 0,
      value: parseInt(a[1], 10) || 0,
      extra: S.unescapeField(a.slice(2).join('|'))
    }
  }

  // 서버가 내려준 스킨 텍스처 목록
  //   지금 형식: 신원번호|textures값 (uuid·이름·서명은 보내지 않는다)
  //   예전 형식: uuid|name|value|signature 도 읽는다
  function applyPacketSkins(text, ids) {
    if (!SK.diskTried) loadSkinDisk()
    var s = String(text === undefined || text === null ? '' : text)
    if (!s) return
    var lines = s.split('\n')
    for (var i = 0; i < lines.length; i++) {
      var line = String(lines[i]).trim()
      if (!line) continue
      var a = line.split('|')
      if (a.length >= 2 && isUuidText(a[0])) {
        // 예전 형식
        if (a.length < 3 || !a[2]) continue
        setSkinSource(a[0], S.unescapeField(a[1] || ''), a[2], a[3] || '')
        continue
      }
      var who = (ids || [])[parseInt(a[0], 10)]
      if (!who || !who.uuid || a.length < 2) continue
      var v = S.unescapeField(a.slice(1).join('|'))
      if (!v) continue
      setSkinSource(who.uuid, plainName(who.name), v, '')
    }
    saveSkinDisk()
  }

  function applyData(data) {
    var idsText = dStr(data, 'ids')
    var ids = idsText ? S.decodeIds(idsText) : null
    var cats = {}
    for (var c = 0; c < S.CATEGORIES.length; c++) {
      var id = S.CATEGORIES[c].id
      cats[id] = {
        rows: ids ? S.decodeRowsIndexed(dStr(data, 'rows_' + id), ids) : S.decodeRows(dStr(data, 'rows_' + id)),
        me: parseMe(dStr(data, 'me_' + id)),
        count: dNum(data, 'count_' + id)
      }
    }
    state.cats = cats
    state.updated = dNum(data, 'updated')
    state.total = dNum(data, 'total')
    state.msg = S.cleanText(dStr(data, 'msg'))
    state.hasData = true
    state.dataVersion++
    if (!state.cats[state.tab]) state.tab = S.CATEGORIES[0].id
    state.meName = ''
    if (ids) {
      var me = myUuid()
      for (var i = 0; i < ids.length; i++) {
        if (ids[i].uuid === me) { state.meName = ids[i].name; break }
      }
    }
    try { applyPacketSkins(dStr(data, 'skins'), ids) } catch (eSk) {}
  }

  var myUuidCache = ''
  function myUuid() {
    if (myUuidCache) return myUuidCache
    try { myUuidCache = String(mc.player.uuid) } catch (e) { myUuidCache = '' }
    return myUuidCache
  }

  // 새로고침 쿨다운 (서버 쿨다운과 같은 간격) — 연타해도 패킷을 보내지 않는다
  var REFRESH_COOLDOWN_MS = 5000
  var lastRefreshSentAt = 0
  function requestRefresh() {
    var now = Date.now()
    if (now - lastRefreshSentAt < REFRESH_COOLDOWN_MS) return false
    lastRefreshSentAt = now
    try { mc.player.sendData(S.PACKET_REFRESH, {}) } catch (e) {
      console.error(logTag + 'refresh 전송 실패: ' + e)
      return false
    }
    return true
  }

  // ══════════════════════════════════════════════════════════════
  // 레이아웃 — 논리 좌표 [독 48 + 창 520] x 302 를 화면에 맞춰 축소
  // ══════════════════════════════════════════════════════════════
  function layout(sw, sh) {
    var totalW = TAB_W + WIN_W
    var k = 1
    var availW = sw - 6
    var availH = sh - 4
    if (totalW > availW || WIN_H > availH) {
      k = Math.min(availW / totalW, availH / WIN_H)
      if (k < 0.5) k = 0.5
    }
    LAY.k = k
    LAY.w = totalW * k
    LAY.h = WIN_H * k
    LAY.ox = Math.round((sw - totalW * k) / 2 + TAB_W * k)
    LAY.oy = Math.round((sh - WIN_H * k) / 2)
    return LAY
  }

  // 분야 탭 (창 안쪽 좌표)
  var CTAB = { x0: 12, y: 32, w: 96, h: 22, gap: 4 }
  // 머리 · 분야 머리
  var HDR = { iconX: 12, iconY: 6, iconS: 16, titleX: 32, titleY: 10, divX: 92, subX: 98,
              refW: 66, refH: 16, refY: 7, closeX: 494, closeY: 8, closeS: 14 }
  var HEAD_Y = 58
  // 단상 (1위 가운데) — 2026-12-19 비율 수정 · 사각 얼굴
  //   · 단상 높이를 줄여(60/52/44 → 48/44/40) 값이 알차게 차도록 했다
  //   · 둥근 메달 테를 빼고 마크 사각 얼굴만 36×36 으로 크게 — 1px 사각 테두리 + 그림자
  var POD_W = 150
  var POD_GAP = 8
  var POD_BOTTOM = 182
  var POD_FACE = 36      // 단상 마크 사각 얼굴 크기 (원형 메달 테 없음)
  // idx = 표에서 몇 번째 사람인지. 동점이면 등수가 같아도 자리(왼쪽·가운데·오른쪽)는
  // 상위 3명으로 채운다 — 등수로 찾으면 동점자 한 명이 단상에서도 목록에서도 사라진다.
  var POD = [
    { rank: 2, idx: 1, h: 44, crown: 'crownSilver', crownW: 14, crownH: 11, pkey: 'podium2' },
    { rank: 1, idx: 0, h: 48, crown: 'crownKing', crownW: 20, crownH: 16, pkey: 'podium1' },
    { rank: 3, idx: 2, h: 40, crown: 'crownBronze', crownW: 14, crownH: 11, pkey: 'podium3' }
  ]
  // 목록 · 내 순위 — 단상을 줄여 확보한 자리로 4등 이하 줄을 15 → 20 으로 키웠다 (4줄 + 휠 스크롤)
  var LIST_Y = 186
  var ROW_H = 20
  var LIST_ROWS = 4
  var LIST_X = 14
  var ROW_FACE = 16      // 목록 줄 마크 사각 얼굴 크기 (원형 메달 테 없음)
  var ME_FACE = 16       // 하단 내 순위 마크 사각 얼굴 크기
  var ME_Y = 268
  var ME_H = 22

  function catTabX(i) {
    return CTAB.x0 + i * (CTAB.w + CTAB.gap)
  }

  function podX(i) {
    var total = 3 * POD_W + 2 * POD_GAP
    return Math.round((WIN_W - total) / 2) + i * (POD_W + POD_GAP)
  }

  function podTop(i) {
    return POD_BOTTOM - POD[i].h
  }

  // ══════════════════════════════════════════════════════════════
  // 화면
  // ══════════════════════════════════════════════════════════════
  function catOf(id) {
    if (state.cats && state.cats[id]) return state.cats[id]
    return { rows: [], me: { rank: 0, value: 0, extra: '' }, count: 0 }
  }

  var extraCache = {}
  var extraCacheCount = 0
  function extraInfo(catId, extra) {
    var key = catId + '|' + String(extra || '')
    var hitInfo = extraCache[key]
    if (hitInfo) return hitInfo
    var info = { text: computeExtraText(catId, extra), color: computeExtraColor(catId, extra) }
    if (extraCacheCount > 256) { extraCache = {}; extraCacheCount = 0 }
    extraCache[key] = info
    extraCacheCount++
    return info
  }

  function extraText(catId, extra) {
    if (!extra) return ''
    return extraInfo(catId, extra).text
  }

  function computeExtraText(catId, extra) {
    var s = String(extra || '')
    if (!s) return ''
    var a = s.split('~')
    if (catId === 'forge') {
      var itemId = a[0] || ''
      var gradeId = a[1] || ''
      var name = shortId(itemId)
      try {
        // Item.of 직접 호출 금지 — 없는 ID 는 잡히지 않는 예외를 던진다
        var TA = null
        try { TA = global.TradeAuction } catch (eTA) { TA = null }
        var st = (TA && TA.makeDisplayStack) ? TA.makeDisplayStack(itemId, 1, '', null) : null
        if (st) {
          var hn = st.getHoverName()
          var t = String(hn && hn.getString ? hn.getString() : hn)
          // 번역이 없으면 아이템 ID 가 그대로 나온다 — 그때는 짧은 이름으로
          if (t && t !== itemId) name = t
        }
      } catch (e) {}
      var gname = S.gradeName(gradeId)
      return S.cleanText(gname ? (gname + ' ' + name) : name)
    }
    // 생활 탭은 최고 분야(채광·농사 …)를 나누지 않고 값(종합 레벨)만 보여준다
    return ''
  }

  // minecraft:diamond_pickaxe → diamond pickaxe
  function shortId(itemId) {
    var s = String(itemId || '')
    var i = s.indexOf(':')
    if (i >= 0) s = s.substring(i + 1)
    return s.split('_').join(' ')
  }

  function extraColor(catId, extra) {
    if (!extra) return TH.inkSoft
    return extraInfo(catId, extra).color
  }

  function computeExtraColor(catId, extra) {
    if (catId === 'forge') {
      var a = String(extra || '').split('~')
      var gc = S.gradeColor(a[1] || '')
      var gr = ((gc >> 16) & 255) * 0.58 + 0x45 * 0.42
      var gg = ((gc >> 8) & 255) * 0.58 + 0x3D * 0.42
      var gb = (gc & 255) * 0.58 + 0x33 * 0.42
      return ((((0xFF << 24) | (Math.round(gr) << 16) | (Math.round(gg) << 8) | Math.round(gb))) | 0)
    }
    return TH.inkSoft
  }

  // 창 바탕 — 그림자 · 매트 창틀 · 안쪽 빛살
  function drawWindow(g) {
    if (!txNineReg(g, 'frame', N9.shadow, -6, -5, WIN_W + 12, WIN_H + 14)) {
      fillRect(g, 2, 4, WIN_W, WIN_H, TH.shadeSoft)
    }
    if (!txNineReg(g, 'frame', N9.win, 0, 0, WIN_W, WIN_H)) {
      vgrad(g, 0, 0, WIN_W, WIN_H, TH.matHi, TH.mat)
      boxBorder(g, 0, 0, WIN_W, WIN_H, TH.edge)
      boxBorder(g, 3, 3, WIN_W - 6, WIN_H - 6, TH.edgeMid)
    }
    fillRect(g, 14, 3, WIN_W - 28, 1, (0x33FFF7E8 | 0))
  }

  function drawClose(g, x, y, s, hovered) {
    var reg = hovered ? LWID.close1 : LWID.close0
    if (txBlit(g, 'lwidgets', x, y, s, s, reg[0], reg[1], 14, 14)) return
    vgrad(g, x, y, s, s, hovered ? (0xFFD06A60 | 0) : (0xFFD5C9B2 | 0), hovered ? (0xFF9E3E36 | 0) : (0xFFBEB29A | 0))
    boxBorder(g, x, y, s, s, TH.paperEdge)
    var pad = 3
    var x0 = x + pad, y0 = y + pad, x1 = x + s - pad - 1, y1 = y + s - pad - 1
    var c = hovered ? TH.offwhite : TH.ink
    fillRect(g, x0, y0, x1 - x0 + 1, 1, c)
    fillRect(g, x0, y1, x1 - x0 + 1, 1, c)
    fillRect(g, x0, y0, 1, y1 - y0 + 1, c)
    fillRect(g, x1, y0, 1, y1 - y0 + 1, c)
  }

  function drawHeader(g, font, mx, my) {
    if (!txLifeIcon(g, 'crown', HDR.iconX, HDR.iconY, HDR.iconS)) dot(g, HDR.iconX + 8, HDR.iconY + 8, 4, TH.goldDk)
    drawStr(g, font, '서버 랭킹', HDR.titleX, HDR.titleY, TH.ink, false)
    fillRect(g, HDR.divX, 9, 1, 12, withAlpha(TH.paperEdge, 150))
    drawStr(g, font, 'SERVER RANKING', HDR.subX, HDR.titleY + 1, TH.inkFaint, false)

    // 새로고침 단추
    var bx = HDR.closeX - 6 - HDR.refW
    var by = HDR.refY
    var hov = hit(mx, my, bx, by, HDR.refW, HDR.refH)
    if (!txNineReg(g, 'frame', hov ? N9.btnHover : N9.btn, bx, by, HDR.refW, HDR.refH)) {
      vgrad(g, bx, by, HDR.refW, HDR.refH, hov ? (0xFFEEE5D4 | 0) : (0xFFE2D8C6 | 0), hov ? (0xFFCFC4AF | 0) : (0xFFC2B6A0 | 0))
      boxBorder(g, bx, by, HDR.refW, HDR.refH, hov ? TH.sageDk : TH.edge)
    }
    var ix = bx + 5
    var iy = by + 2
    var spin = (frameNow - state.refreshAt) < 900
    if (spin) {
      var cx = ix + 6
      var cy = iy + 6
      for (var d = 0; d < 8; d++) {
        var ang = (frameNow % 900) / 900 * Math.PI * 2 + d * Math.PI / 4
        var px = cx + Math.cos(ang) * 8
        var py = cy + Math.sin(ang) * 8
        fillRect(g, px - 1, py - 1, 2, 2, TH.sage)
      }
    }
    if (!txIcon(g, 'refresh', ix, iy, 12)) dot(g, ix + 6, iy + 6, 3, TH.sage)
    drawStr(g, font, '새로고침', bx + 21, by + 4, hov ? TH.inkGold : TH.ink, false)
    addClick(bx, by, HDR.refW, HDR.refH, 'refresh', '')

    // 닫기
    var chov = hit(mx, my, HDR.closeX, HDR.closeY, HDR.closeS, HDR.closeS)
    drawClose(g, HDR.closeX, HDR.closeY, HDR.closeS, chov)
    addClick(HDR.closeX, HDR.closeY, HDR.closeS, HDR.closeS, 'close', '')
  }

  function doRefresh() {
    if (!requestRefresh()) return
    state.refreshAt = Date.now()
    sound('UI_BUTTON_CLICK', 1.2)
  }

  var TAB_NUM = ['1', '2', '3', '4', '5']
  function drawCatTabs(g, font, mx, my) {
    for (var i = 0; i < S.CATEGORIES.length; i++) {
      var cat = S.CATEGORIES[i]
      var on = state.tab === cat.id
      var tx = catTabX(i)
      var hov = hit(mx, my, tx, CTAB.y, CTAB.w, CTAB.h)
      var reg = on ? N9.tabOn : (hov ? N9.tabHover : N9.tabOff)
      if (!txNineReg(g, 'frame', reg, tx, CTAB.y, CTAB.w, CTAB.h)) {
        fillRect(g, tx, CTAB.y, CTAB.w, CTAB.h, on ? TH.sage : (hov ? (0xFFC1B59E | 0) : (0xFFB1A58D | 0)))
        boxBorder(g, tx, CTAB.y, CTAB.w, CTAB.h, on ? TH.sageDk : TH.edgeMid)
      }
      var ikey = CAT_ICON[cat.id] || 'coin'
      if (!txIcon(g, ikey, tx + 8, CTAB.y + 4, 14)) dot(g, tx + 15, CTAB.y + 11, 3, on ? TH.offwhite : TH.inkSoft)
      drawStr(g, font, cat.short, tx + 27, CTAB.y + 7, on ? TH.offwhite : (hov ? TH.ink : TH.inkSoft), false)
      drawRightStr(g, font, TAB_NUM[i] || '', tx + CTAB.w - 8, CTAB.y + 7, on ? withAlpha(TH.offwhite, 190) : TH.inkFaint, false)
      addClick(tx, CTAB.y, CTAB.w, CTAB.h, 'cat', cat.id)
    }
  }

  function selectCat(id) {
    if (state.tab === id) return
    state.tab = id
    state.tabAt = Date.now()
    state.scroll = 0
    sound('UI_BUTTON_CLICK', 1.0)
  }

  function drawCatHead(g, font, cat, info) {
    var y = HEAD_Y
    var ikey = CAT_ICON[cat.id] || 'coin'
    if (!txIcon(g, ikey, 14, y, 14)) dot(g, 21, y + 7, 3, TH.inkGold)
    drawStr(g, font, cat.label, 33, y + 2, TH.ink, false)
    var descX = 33 + textWidth(font, cat.label) + 8
    drawStr(g, font, cat.desc, descX, y + 3, TH.inkFaint, false)
    var right = '참가 ' + info.count + '명'
    var ago = updatedAgo()
    if (ago) right = right + ' · ' + ago
    drawRightStr(g, font, right, WIN_W - 14, y + 3, TH.inkSoft, false)
    fillRect(g, 14, 73, WIN_W - 28, 1, TH.line)
  }

  var initialCache = {}
  var initialCacheCount = 0
  function initialOf(name) {
    var key = String(name || '')
    var hitInit = initialCache[key]
    if (hitInit !== undefined) return hitInit
    var s = S.cleanText(key)
    var i = s.indexOf('] ')
    if (i >= 0) s = s.substring(i + 2)
    s = s.trim()
    var out = s.length > 0 ? s.charAt(0) : '?'
    if (initialCacheCount > 256) { initialCache = {}; initialCacheCount = 0 }
    initialCache[key] = out
    initialCacheCount++
    return out
  }

  function drawPodium(g, font, cat, info) {
    var me = myUuid()
    for (var i = 0; i < 3; i++) {
      var def = POD[i]
      var x = podX(i)
      var top = podTop(i)
      var row = def.idx < info.rows.length ? info.rows[def.idx] : null
      var bob = def.rank === 1 ? Math.sin((frameNow % 4000) / 4000 * Math.PI * 2) * 1.2 : 0
      // ── 단상
      if (!txFit(g, def.pkey, x, top, POD_W, def.h)) {
        vgrad(g, x, top, POD_W, def.h, TH.cardHi, TH.card)
        boxBorder(g, x, top, POD_W, def.h, def.rank === 1 ? TH.gold : TH.edgeMid)
      }
      // ── 1위 리본 — 단상 위쪽에 건다
      if (def.rank === 1) {
        var rbW = 68
        var rbH = 12
        var rbX = x + Math.round((POD_W - rbW) / 2)
        var rbY = top + 1
        if (!txFit(g, 'ribbon', rbX, rbY, rbW, rbH)) {
          fillRect(g, rbX, rbY, rbW, rbH, TH.sage)
          boxBorder(g, rbX, rbY, rbW, rbH, TH.sageDk)
        }
        drawCenterStr(g, font, '분야 1위', rbX + rbW / 2, rbY + 2, TH.offwhite, false)
      }
      // ── 값 (단상 몸통) — 세부 문구 유무에 따라 값 높이를 맞춘다
      if (row) {
        var bigScale = def.rank === 1 ? 1.3 : (def.rank === 2 ? 1.15 : 1.05)
        var bigColor = def.rank === 1 ? TH.goldDk : (def.rank === 2 ? TH.silver : TH.bronze)
        // 부가 정보(강화 아이템·등급) — 1·2·3위 모두 값 아래에 새긴다.
        // 세부 문구가 없는 분야(자산·생활·전투·시간)는 값이 빈칸 가운데 오도록 조금 내린다.
        var ex = extraText(cat.id, row.extra)
        var bigY
        var exY
        if (def.rank === 1) { bigY = top + (ex ? 15 : 19); exY = top + 29 }
        else if (def.rank === 2) { bigY = top + (ex ? 11 : 17); exY = top + 24 }
        else { bigY = top + (ex ? 10 : 16); exY = top + 22 }
        drawScaledCenter(g, font, fmtValueCached(cat.id, row.value), x + POD_W / 2, bigY, bigColor, bigScale)
        if (ex) {
          var exColor = extraColor(cat.id, row.extra)
          drawCenterStr(g, font, fitText(font, ex, POD_W - 18), x + POD_W / 2, exY, exColor, false)
        }
      } else {
        drawCenterStr(g, font, '기록 없음', x + POD_W / 2, top + Math.round(def.h / 2) - 4, TH.inkFaint, false)
      }
      // ── 아바타 · 이름 · 왕관 — 둥근 원 메달 테 없이 마크 사각 얼굴만 (36×36 + 1px 사각 테)
      var fs = POD_FACE
      var avX = x + Math.round((POD_W - fs) / 2)
      var avY = top - fs - 1 + Math.round(bob)
      var isMe = row && me && row.uuid === me
      var avBorder = isMe ? TH.sage : (def.rank === 1 ? TH.gold : (def.rank === 2 ? TH.silver : TH.bronze))
      if (row) {
        var podFace = null
        try { podFace = faceTextureFor(row.uuid, row.name) } catch (eFc) { podFace = null }
        avatarPlate(g, avX, avY, fs, avBorder, 2)
        var drewPodFace = false
        if (podFace) drewPodFace = drawFace(g, podFace, avX, avY, fs, true)
        if (!drewPodFace) {
          drawAvatarInitial(g, font, initialOf(row.name), avX, avY, fs, def.rank === 1 ? TH.goldDk : TH.inkSoft)
        }
        // 이름 (폭에 맞춰 자르고, 왼쪽에 왕관)
        var label = fitText(font, row.name, POD_W - 26)
        var nameColor = def.rank === 1 ? TH.ink : TH.ink
        if (isMe) nameColor = TH.inkGreen
        var nameY = avY - 10
        var cw = def.crownW
        var chh = def.crownH
        var labelW = textWidth(font, label)
        var groupX = x + Math.round((POD_W - (cw + 3 + labelW)) / 2)
        if (groupX < x + 2) groupX = x + 2
        drawStr(g, font, label, groupX + cw + 3, nameY, nameColor, false)
        var cx = groupX
        var cy = nameY - (def.rank === 1 ? 4 : 1) + Math.round(bob)
        if (!txFit(g, def.crown, cx, cy, cw, chh)) {
          dot(g, cx + cw / 2, cy + Math.round(chh / 2), 2, def.rank === 1 ? TH.gold : (def.rank === 2 ? TH.silver : TH.bronze))
        }
      } else {
        avatarPlate(g, avX, avY, fs, TH.edgeMid, 2)
        drawCenterStr(g, font, '-', x + POD_W / 2, avY + Math.round((fs - 9) / 2), TH.inkFaint, false)
      }
    }
  }

  // 아래 목록 — 단상(상위 3명)에 이미 나온 사람은 빼고 4번째 사람부터 보여준다.
  // 동점이면 등수 표시는 3위일 수 있지만, 단상에 못 올라간 사람은 사라지지 않고 여기 이어진다.
  // 내가 목록 밖이면 내 줄도 붙인다.
  // 데이터·탭이 바뀔 때만 다시 만들고, 매 프레임은 캐시를 쓴다.
  var modelCache = { key: '', model: null }
  function listModel(cat) {
    var key = state.dataVersion + '|' + cat.id
    if (modelCache.key === key && modelCache.model) return modelCache.model
    var info = catOf(cat.id)
    var out = []
    for (var i = 3; i < info.rows.length; i++) out.push({ kind: 'row', e: info.rows[i] })
    var me = myUuid()
    var inTop = false
    for (var r = 0; r < info.rows.length; r++) {
      if (info.rows[r].uuid === me) inTop = true
    }
    if (me && !inTop && info.me && info.me.rank > 0) {
      out.push({ kind: 'sep', e: null })
      out.push({
        kind: 'row',
        e: { rank: info.me.rank, uuid: me, name: '(나) ' + (state.meName || myName()), value: info.me.value, extra: info.me.extra }
      })
    }
    if (!out.length) out.push({ kind: info.rows.length ? 'empty4' : 'empty', e: null })
    modelCache.key = key
    modelCache.model = out
    return out
  }

  var myNameCache = ''
  var myNameCacheAt = 0
  function myName() {
    var now = Date.now()
    if (myNameCache && now - myNameCacheAt < 1000) return myNameCache
    var n = '나'
    try {
      var cn = mc.player.getCustomName()
      var t = cn ? String(cn.getString()) : ''
      if (t) n = t
      else n = String(mc.player.getName().getString())
    } catch (e) {}
    myNameCache = S.cleanText(n)
    myNameCacheAt = now
    return myNameCache
  }

  function drawList(g, font, cat, info) {
    var model = listModel(cat)
    var maxScroll = Math.max(0, model.length - LIST_ROWS)
    if (state.scroll > maxScroll) state.scroll = maxScroll
    if (state.scroll < 0) state.scroll = 0
    var me = myUuid()
    var rowW = WIN_W - 28
    for (var i = 0; i < LIST_ROWS; i++) {
      var idx = i + state.scroll
      if (idx >= model.length) break
      var item = model[idx]
      var y = LIST_Y + i * ROW_H
      var app = ease((frameNow - state.tabAt) / 240 - i * 0.05)
      var dx = Math.round((1 - app) * 8)
      var x = LIST_X + dx
      if (item.kind === 'empty' || item.kind === 'empty4') {
        drawCenterStr(g, font, item.kind === 'empty4' ? '4위부터는 아직 기록이 없습니다.' : '아직 기록이 없습니다. 조금 뒤 새로고침해 보세요.', WIN_W / 2, y + 6, TH.inkFaint, false)
        break
      }
      if (item.kind === 'sep') {
        drawCenterStr(g, font, '· · ·', WIN_W / 2, y + 6, TH.edgeMid, false)
        continue
      }
      var e = item.e
      var isMe = e.uuid === me
      if (!txNineReg(g, 'frame', isMe ? N9.rowMe : N9.rowOff, x, y, rowW, ROW_H - 1)) {
        fillRect(g, x, y, rowW, ROW_H - 1, isMe ? (0xFFD8E0C5 | 0) : (0xFFD8CFBD | 0))
        boxBorder(g, x, y, rowW, ROW_H - 1, isMe ? TH.sage : TH.edgeMid)
      }
      var rankCol = e.rank === 1 ? TH.goldDk : (e.rank === 2 ? TH.silver : (e.rank === 3 ? TH.bronze : TH.inkFaint))
      // 줄 안 세로 가운데 — 20 높이 줄(그리는 높이 19)에 9px 글자를 맞춘다
      var ty = y + Math.round((ROW_H - 1 - 9) / 2)
      // 순위 — 오른쪽 정렬
      drawRightStr(g, font, String(e.rank), x + 26, ty, rankCol, false)
      // 4위 이하 목록의 얼굴 — 둥근 메달 테 없이 마크 사각 얼굴 16×16 + 1px 사각 테
      var avX = x + 30
      var avY = y + Math.round((ROW_H - 1 - ROW_FACE) / 2)
      var avCol = isMe ? TH.sage : rankCol
      var rowFace = null
      try { rowFace = faceTextureFor(e.uuid, e.name) } catch (eRf) { rowFace = null }
      avatarPlate(g, avX, avY, ROW_FACE, avCol, 0)
      var drewRowFace = false
      if (rowFace) drewRowFace = drawFace(g, rowFace, avX, avY, ROW_FACE, true)
      if (!drewRowFace) {
        drawAvatarInitial(g, font, initialOf(e.name), avX, avY, ROW_FACE, isMe ? TH.inkGreen : rankCol)
      }
      var nameColor = isMe ? TH.inkGreen : (e.rank <= 3 ? TH.ink : TH.inkSoft)
      // 사각 얼굴(x+30~x+45)과 이름 사이에 5px 여백 → x+51
      drawStr(g, font, fitText(font, e.name, 200), x + 51, ty, nameColor, false)
      var ex = extraText(cat.id, e.extra)
      if (ex) {
        drawRightStr(g, font, fitText(font, ex, 108), x + rowW - 105, ty, extraColor(cat.id, e.extra), false)
      }
      drawRightStr(g, font, fmtValueCached(cat.id, e.value), x + rowW - 10, ty, rankCol, false)
    }
    // 스크롤 막대
    if (maxScroll > 0) {
      var trackX = WIN_W - 9
      var trackY = LIST_Y
      var trackH = LIST_ROWS * ROW_H
      fillRect(g, trackX, trackY, 2, trackH, TH.lineSoft)
      var knobH = Math.max(10, Math.round(trackH * LIST_ROWS / model.length))
      var knobY = trackY + Math.round((trackH - knobH) * (state.scroll / maxScroll))
      fillRect(g, trackX, knobY, 2, knobH, TH.sage)
    }
    return { model: model, maxScroll: maxScroll }
  }

  function drawMeBar(g, font, cat, info) {
    var y = ME_Y
    var me = catOf(cat.id).me
    if (!txNineReg(g, 'frame', N9.cardSel, LIST_X, y, WIN_W - 28, ME_H)) {
      fillRect(g, LIST_X, y, WIN_W - 28, ME_H, TH.cardHi)
      boxBorder(g, LIST_X, y, WIN_W - 28, ME_H, TH.sage)
    }
    // 하단 내 순위 아바타 — 둥근 메달 테 없이 마크 사각 얼굴 16×16 + 1px 사각 테
    var av = ME_FACE
    var avX = LIST_X + 6
    var avY = y + Math.round((ME_H - av) / 2)
    var meUuid = myUuid()
    var meNm = myName()
    var meFace = null
    try { meFace = faceTextureFor(meUuid, meNm) } catch (eMf) { meFace = null }
    avatarPlate(g, avX, avY, av, TH.sage, 0)
    var drewMeFace = false
    if (meFace) drewMeFace = drawFace(g, meFace, avX, avY, av, true)
    if (!drewMeFace) drawAvatarInitial(g, font, initialOf(meNm), avX, avY, av, TH.inkGreen)
    var tx = avX + av + 6
    drawStr(g, font, '내 순위', tx, y + 7, TH.inkGold, false)
    var rankText = S.fmtRank(me.rank)
    var rankColor = me.rank === 1 ? TH.goldDk : (me.rank > 0 ? TH.ink : TH.inkFaint)
    var labelW = textWidth(font, '내 순위')
    drawStr(g, font, rankText, tx + labelW + 5, y + 7, rankColor, false)
    var ex = extraText(cat.id, me.extra)
    if (ex) {
      var exX = tx + labelW + 5 + textWidth(font, rankText) + 8
      drawStr(g, font, fitText(font, ex, 120), exX, y + 7, extraColor(cat.id, me.extra), false)
    }
    drawRightStr(g, font, fmtValueCached(cat.id, me.value), WIN_W - 24, y + 7, me.rank > 0 ? TH.ink : TH.inkFaint, false)
  }

  // 화면의 '몇 분 전 갱신' — 초가 바뀔 때만 다시 만든다
  var agoCache = { sec: -1, updated: 0, text: '' }
  function updatedAgo() {
    if (!(state.updated > 0)) return ''
    var sec = Math.max(0, Math.floor((frameNow - state.updated) / 1000))
    if (agoCache.sec === sec && agoCache.updated === state.updated) return agoCache.text
    var text
    if (sec < 10) text = '방금 갱신'
    else if (sec < 60) text = sec + '초 전'
    else if (sec < 3600) text = Math.floor(sec / 60) + '분 전'
    else text = Math.floor(sec / 3600) + '시간 전'
    agoCache.sec = sec
    agoCache.updated = state.updated
    agoCache.text = text
    return text
  }

  function drawScrollHint(g, font, info) {
    if (!state.msg) return
    drawCenterStr(g, font, fitText(font, state.msg, WIN_W - 40), WIN_W / 2, ME_Y + ME_H + 2, TH.inkGreen, false)
  }

  // ── 왼쪽 9탭 (인벤토리와 똑같은 모양 · Map_Client_v1 의 다리를 그대로 쓴다) ──
  function drawSideTabOne(g, font, x, y, tab, sel, hov) {
    var ox = sel ? -4 : 0
    var ow = sel ? TAB_W + 4 : TAB_W
    var bx = x + ox
    var reg = sel ? LWID.tab_on : (hov ? LWID.tab_hover : LWID.tab_off)
    if (!txNineReg(g, 'lwidgets', reg, bx, y, ow, TAB_H)) {
      fillRect(g, bx, y, ow, TAB_H, sel ? TH.sage : TH.cardHi)
      boxBorder(g, bx, y, ow, TAB_H, sel ? TH.sageDk : TH.edgeMid)
    }
    if (!txLifeIcon(g, tab.glyph, bx + Math.round((ow - 16) / 2), y + 1, 16)) dot(g, bx + ow / 2, y + 8, 3, TH.inkSoft)
    drawCenterStr(g, font, fitText(font, tab.label, ow - 4), bx + Math.round(ow / 2), y + TAB_H - 10,
      sel ? TH.offwhite : (hov ? TH.ink : TH.inkSoft), false)
  }

  function drawDock(g, font, mx, my) {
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
      addClick(ar.x, ar.y, ar.w, ar.h, 'side', tabs[i].id)
    }
  }

  function runCmd(cmd) {
    var c = String(cmd === undefined || cmd === null ? '' : cmd)
    if (c.charAt(0) === '/') c = c.substring(1)
    try { if (global.UiLoading) global.UiLoading.beforeCommand(c) } catch (eUL) {}
    try { mc.player.connection.sendCommand(c); return true } catch (e) {}
    try { mc.player.connection.sendUnsignedCommand(c); return true } catch (e2) {}
    return false
  }

  function switchSideTab(id) {
    if (!id || id === 'menu') return true
    var core = null
    var cli = null
    var ps = null
    var pc = null
    try { core = global.MapCore; cli = core ? core.cli : null } catch (e0) { cli = null }
    if (cli && typeof cli.tapTab === 'function') {
      try { if (cli.tapTab(id)) return true } catch (e1) {}
    }
    // 폴백 — Life_Client_v18 이 없을 때도 탭이 동작하게 (Profile · Map 과 같은 순서)
    if (id === 'character') {
      try {
        if (McInventoryScreen) { mc.setScreen(new McInventoryScreen(mc.player)); return true }
      } catch (e2) {}
      try { mc.setScreen(null) } catch (e3) {}
      return true
    }
    if (id === 'shop') {
      try { try { if (global.UiLoading) global.UiLoading.beforeChannel('shop:refresh') } catch (eUL) {}; mc.player.sendData('shop:refresh', {}); return true } catch (e4) {}
      return runCmd('상점')
    }
    if (id === 'trade') return runCmd('경매')
    if (id === 'mail') return runCmd('우편함')
    if (id === 'life') {
      try { try { if (global.UiLoading) global.UiLoading.beforeChannel('life:request_open') } catch (eUL) {}; mc.player.sendData('life:request_open', {}); return true } catch (e5) {}
      return runCmd('생활')
    }
    if (id === 'stats' || id === 'skill' || id === 'codex' || id === 'menu' || id === 'adventureshop') {
      try {
        var mc0 = global.MenuCore
        if (mc0 && mc0.cli && typeof mc0.cli.openTab === 'function' && mc0.cli.openTab(id)) return true
      } catch (eM) {}
      if (id === 'menu') return runCmd('메뉴')
      return false
    }
    if (id === 'map') {
      // 지도는 RRPG 대륙지도 하나로 통일 (2026-12-20)
      try {
        var rw = global.RRPGWorld
        if (rw && rw.cli && typeof rw.cli.open === 'function' && rw.cli.open()) return true
      } catch (e6) {}
      return runCmd('대륙지도')
    }
    if (id === 'party') {
      try {
        ps = global.PartyShared
        pc = ps ? ps.cli : null
        if (pc && typeof pc.requestOpen === 'function' && pc.requestOpen()) return true
      } catch (e7) {}
      return runCmd('파티')
    }
    if (id === 'attendance') return runCmd('출석')
    return false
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
    try { mc.setScreen(null) } catch (e) {}
    currentScreen = null
  }

  function makeScreen() {
    return new JavaAdapter(McScreen, {
      init() {
        this.super$init()
      },

      renderBackground(g, mx, my, pt) {
        // 바닐라 배경(게임 화면 + 어둡기)은 super 에 맡긴다
        this.super$renderBackground(g, mx, my, pt)
      },

      render(g, mx, my, pt) {
        try { this.super$renderBackground(g, mx, my, pt) } catch (e0) {}
        frameNow = Date.now()
        clickCount = 0
        var font = this.font
        var L = layout(this.width, this.height)
        var k = L.k
        var vmx = (mx - L.ox) / k
        var vmy = (my - L.oy) / k
        try {
          g.pose().pushPose()
          g.pose().translate(L.ox, L.oy, 0)
          if (k !== 1) g.pose().scale(k, k, 1)
        } catch (eP) {}

        drawWindow(g)
        drawHeader(g, font, vmx, vmy)
        drawCatTabs(g, font, vmx, vmy)
        drawDock(g, font, vmx, vmy)

        var cat = S.category(state.tab)
        var info = catOf(cat.id)
        drawCatHead(g, font, cat, info)
        drawPodium(g, font, cat, info)
        drawList(g, font, cat, info)
        drawMeBar(g, font, cat, info)
        drawScrollHint(g, font, info)

        try { g.pose().popPose() } catch (ePop) {}
      },

      mouseClicked(mx, my, button) {
        if (this.super$mouseClicked(mx, my, button)) return true
        if (button !== 0) return false
        var L = layout(this.width, this.height)
        var vx = (mx - L.ox) / L.k
        var vy = (my - L.oy) / L.k
        for (var i = clickCount - 1; i >= 0; i--) {
          var a = clickPool[i]
          if (hit(vx, vy, a.x, a.y, a.w, a.h)) {
            if (a.kind === 'close') closeScreen()
            else if (a.kind === 'refresh') doRefresh()
            else if (a.kind === 'cat') selectCat(a.id)
            else if (a.kind === 'side') switchSideTab(a.id)
            return true
          }
        }
        return false
      },

      mouseScrolled(mx, my, sx, sy) {
        var L = layout(this.width, this.height)
        var vx = (mx - L.ox) / L.k
        var vy = (my - L.oy) / L.k
        if (vy < LIST_Y - 4 || vy > ME_Y) return false
        var cat = S.category(state.tab)
        var model = listModel(cat)
        var maxScroll = Math.max(0, model.length - LIST_ROWS)
        if (maxScroll <= 0) return false
        if (sy > 0 && state.scroll > 0) {
          state.scroll--
          return true
        }
        if (sy < 0 && state.scroll < maxScroll) {
          state.scroll++
          return true
        }
        return false
      },

      keyPressed(key, sc, mods) {
        if (this.super$keyPressed(key, sc, mods)) return true
        if (key === 82) { // R — 새로고침
          doRefresh()
          return true
        }
        return false
      },

      isPauseScreen() {
        return false
      }
    }, Text.of('서버 랭킹'))
  }

  // ══════════════════════════════════════════════════════════════
  // 패킷
  // ══════════════════════════════════════════════════════════════
  NetworkEvents.dataReceived(S.PACKET_OPEN, event => {
    try {
      applyData(event.data)
      var same = currentScreen && mc.screen === currentScreen
      if (same) {
        sound('UI_BUTTON_CLICK', 1.4)
      } else {
        state.tabAt = Date.now()
        state.scroll = 0
        openScreen()
      }
    } catch (e) {
      console.error(logTag + 'ranking:open 처리 실패: ' + e)
    }
  })

  console.info(logTag + '클라이언트 랭킹판 준비 완료 ( /랭킹 )')
})()
