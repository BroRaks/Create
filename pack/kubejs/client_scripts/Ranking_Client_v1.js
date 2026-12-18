// kubejs/client_scripts/Ranking_Client_v1.js
// 필요: kubejs/startup_scripts/Ranking_Shared_v1.js + 서버의 Ranking_Server_v1.js
//        kubejs/assets/kubejs/textures/gui/ranking_v1/*.png
//
// 서버 랭킹판 화면 — /랭킹 (서버가 보내는 'ranking:open' 패킷으로 열립니다)
//   · 상단 1~3위 단상(포디움) + 4~10위 목록 + 하단 내 순위 고정
//     (동점이면 단상은 상위 3명 자리로 채우고 나머지는 목록에 이어진다 — 사라지는 사람 없음)
//   · 탭 5개(자산·강화·생활·전투·시간) — 전환 애니메이션
//   · 새로고침 단추(서버에 재집계 요청) · 마우스 휠 스크롤 · 작은 해상도 자동 축소
//
// Rhino 규칙: var 만 사용, 8자리 색은 |0, blit 은 11인자, drawString 은 시그니처 명시.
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
  // 색 — 인벤토리 베이지 통일 · 금박 · 등급색
  // ══════════════════════════════════════════════════════════════
  var TH = {
    gold: (0xFF8A6420 | 0),
    goldHi: (0xFF453D33 | 0),
    goldDk: (0xFF8A7F6C | 0),
    cream: (0xFF453D33 | 0),
    creamDim: (0xFF5A5044 | 0),
    ink: (0xFFE6DCC8 | 0),
    ink2: (0xFFD8CDB8 | 0),
    shade: (0x66000000 | 0),
    shade2: (0x33000000 | 0),
    line: (0x668A7F6C | 0),
    silver: (0xFF6B7280 | 0),
    bronze: (0xFF9A5F2E | 0),
    ruby: (0xFFB03A2E | 0),
    emerald: (0xFF4A6B3E | 0),
    faint: (0xFF7A6F5F | 0)
  }

  // ══════════════════════════════════════════════════════════════
  // 텍스처 — assets/kubejs/textures/gui/ranking_v1/
  //   TEX_SIZE 는 PNG 픽셀 크기와 반드시 같아야 한다 (11인자 blit 의 texW/texH)
  // ══════════════════════════════════════════════════════════════
  var TEX_BASE = 'kubejs:textures/gui/ranking_v1/'
  var TEX = {
    window: TEX_BASE + 'window.png',
    shadow: TEX_BASE + 'shadow.png',
    title: TEX_BASE + 'title.png',
    panel: TEX_BASE + 'panel.png',
    tabOn: TEX_BASE + 'tab_on.png',
    tabOff: TEX_BASE + 'tab_off.png',
    rowOff: TEX_BASE + 'row_off.png',
    rowOn: TEX_BASE + 'row_on.png',
    rowMe: TEX_BASE + 'row_me.png',
    podium1: TEX_BASE + 'podium1.png',
    podium2: TEX_BASE + 'podium2.png',
    podium3: TEX_BASE + 'podium3.png',
    crownGold: TEX_BASE + 'crown_gold.png',
    crownSilver: TEX_BASE + 'crown_silver.png',
    crownBronze: TEX_BASE + 'crown_bronze.png',
    crownKing: TEX_BASE + 'crown_king.png',
    avatar: TEX_BASE + 'avatar.png',
    avatarMe: TEX_BASE + 'avatar_me.png',
    avatarGold: TEX_BASE + 'avatar_gold.png',
    avatarSilver: TEX_BASE + 'avatar_silver.png',
    avatarBronze: TEX_BASE + 'avatar_bronze.png',
    ringMe: TEX_BASE + 'ring_me.png',
    ringGold: TEX_BASE + 'ring_gold.png',
    ringSilver: TEX_BASE + 'ring_silver.png',
    ringBronze: TEX_BASE + 'ring_bronze.png',
    buttonGold: TEX_BASE + 'button_gold.png',
    close: TEX_BASE + 'close.png',
    refresh: TEX_BASE + 'refresh.png',
    iconCoin: TEX_BASE + 'icon_coin.png',
    iconAnvil: TEX_BASE + 'icon_anvil.png',
    iconSprout: TEX_BASE + 'icon_sprout.png',
    iconSkull: TEX_BASE + 'icon_skull.png',
    iconHourglass: TEX_BASE + 'icon_hourglass.png',
    tagKing: TEX_BASE + 'tag_king.png'
  }
  var TEX_SIZE = {
    window: [784, 528],
    shadow: [784, 528],
    title: [300, 56],
    panel: [384, 384],
    tabOn: [144, 36],
    tabOff: [144, 36],
    rowOff: [744, 16],
    rowOn: [744, 16],
    rowMe: [744, 16],
    podium1: [208, 112],
    podium2: [208, 96],
    podium3: [208, 80],
    crownGold: [48, 48],
    crownSilver: [48, 48],
    crownBronze: [48, 48],
    crownKing: [56, 48],
    avatar: [48, 48],
    avatarMe: [48, 48],
    avatarGold: [48, 48],
    avatarSilver: [48, 48],
    avatarBronze: [48, 48],
    ringMe: [48, 48],
    ringGold: [48, 48],
    ringSilver: [48, 48],
    ringBronze: [48, 48],
    buttonGold: [124, 36],
    close: [28, 28],
    refresh: [32, 32],
    iconCoin: [32, 32],
    iconAnvil: [32, 32],
    iconSprout: [32, 32],
    iconSkull: [32, 32],
    iconHourglass: [32, 32],
    tagKing: [136, 24]
  }
  // 카테고리 → 탭 아이콘 키
  var CAT_ICON = {
    wealth: 'iconCoin',
    forge: 'iconAnvil',
    life: 'iconSprout',
    combat: 'iconSkull',
    play: 'iconHourglass'
  }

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


  // 11인자 blit — 목적 크기와 소스 사각형을 따로 준다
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
    try {
      g.blit(rl, x0, y0, w0, h0, Math.round(u), Math.round(v), Math.round(sw), Math.round(sh), sz[0], sz[1])
      return true
    } catch (e) {
      TX.fail++
      delete TX.map[key]
      console.error(logTag + '텍스처 blit 실패(' + key + ') → 기본 그리기로: ' + e)
      return false
    }
  }

  // 1:1 그리기 (원본 픽셀을 목적 크기로)
  function txFit(g, key, x, y, w, h) {
    var sz = TEX_SIZE[key]
    if (!sz) return false
    return txBlit(g, key, x, y, w, h, 0, 0, sz[0], sz[1])
  }

  // 9조각 — 모서리는 원본 그대로, 가운데만 늘린다
  // 9조각 좌표 작업 배열 — 매 프레임 새로 만들지 않고 재사용한다
  var TX9_X = [0, 0, 0]
  var TX9_W = [0, 0, 0]
  var TX9_U = [0, 0, 0]
  var TX9_UW = [0, 0, 0]
  var TX9_Y = [0, 0, 0]
  var TX9_H = [0, 0, 0]
  var TX9_V = [0, 0, 0]
  var TX9_VH = [0, 0, 0]

  function txNine(g, key, x, y, w, h, bsrc, bdst) {
    var sz = TEX_SIZE[key]
    if (!sz) return false
    var tw = sz[0]
    var th = sz[1]
    var b = Math.max(2, Math.round(bdst))
    var bs = Math.max(2, Math.round(bsrc))
    if (w < b * 3 || h < b * 3 || bs * 2 > tw || bs * 2 > th) return txFit(g, key, x, y, w, h)
    TX9_X[0] = x; TX9_X[1] = x + b; TX9_X[2] = x + w - b
    TX9_W[0] = b; TX9_W[1] = w - b * 2; TX9_W[2] = b
    TX9_U[0] = 0; TX9_U[1] = bs; TX9_U[2] = tw - bs
    TX9_UW[0] = bs; TX9_UW[1] = tw - bs * 2; TX9_UW[2] = bs
    TX9_Y[0] = y; TX9_Y[1] = y + b; TX9_Y[2] = y + h - b
    TX9_H[0] = b; TX9_H[1] = h - b * 2; TX9_H[2] = b
    TX9_V[0] = 0; TX9_V[1] = bs; TX9_V[2] = th - bs
    TX9_VH[0] = bs; TX9_VH[1] = th - bs * 2; TX9_VH[2] = bs
    var okAll = true
    for (var rr = 0; rr < 3; rr++) {
      for (var cc = 0; cc < 3; cc++) {
        if (TX9_W[cc] <= 0 || TX9_H[rr] <= 0) continue
        if (!txBlit(g, key, TX9_X[cc], TX9_Y[rr], TX9_W[cc], TX9_H[rr], TX9_U[cc], TX9_V[rr], TX9_UW[cc], TX9_VH[rr])) okAll = false
      }
    }
    return okAll
  }

  // ══════════════════════════════════════════════════════════════
  // 그리기 기본 — g.fill 은 끝점 좌표라 fillRect 로 통일
  // ══════════════════════════════════════════════════════════════
  function fillRect(g, x, y, w, h, col) {
    if (w <= 0 || h <= 0) return
    try { g.fill(Math.round(x), Math.round(y), Math.round(x + w), Math.round(y + h), (col | 0)) } catch (e) {}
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
      drawStr(g, font, s, -w / 2, 0, color, true)
      g.pose().popPose()
      return
    } catch (e) {}
    drawCenterStr(g, font, s, cx, y, color, true)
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

  // 8x8 첫 글자 메달리온 글자 — 작은 칸에 맞춰 줄여 가운데 그린다
  function drawMiniCenter(g, font, text, cx, cy, color) {
    var s = String(text === undefined || text === null ? '' : text)
    if (!s) return
    var w = textWidth(font, s)
    try {
      g.pose().pushPose()
      g.pose().translate(Math.round(cx), Math.round(cy), 0)
      g.pose().scale(0.62, 0.62, 1)
      drawStr(g, font, s, Math.round(-w / 2), -4, color, true)
      g.pose().popPose()
      return
    } catch (e) {}
    drawCenterStr(g, font, s, cx, cy - 4, color, true)
  }

  // ══════════════════════════════════════════════════════════════
  // 상태 · 패킷
  // ══════════════════════════════════════════════════════════════
  var W = 392
  var H = 264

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
  var LAY = { k: 1, ox: 0, oy: 0, w: W, h: H }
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
  // 레이아웃 — 논리 좌표 392x264 를 화면에 맞춰 축소
  // ══════════════════════════════════════════════════════════════
  function layout(sw, sh) {
    var k = 1
    var availW = sw - 32
    var availH = sh - 24
    k = Math.min(1, availW / W, availH / H)
    if (k < 0.4) k = 0.4
    LAY.k = k
    LAY.w = W * k
    LAY.h = H * k
    LAY.ox = Math.round((sw - LAY.w) / 2)
    LAY.oy = Math.round((sh - LAY.h) / 2)
    return LAY
  }

  var TAB_W = 70
  var TAB_H = 18
  var TAB_Y = 40
  var TAB_GAP = 4
  var POD_BOTTOM = 168
  var LIST_Y = 174
  var ROW_H = 13
  var LIST_ROWS = 5
  var ME_Y = 241
  var ME_H = 17

  function tabX(i) {
    var total = S.CATEGORIES.length * TAB_W + (S.CATEGORIES.length - 1) * TAB_GAP
    return Math.round((W - total) / 2) + i * (TAB_W + TAB_GAP)
  }

  // ── 단상 좌표 (1위 가운데) ────────────────────────────────
  var POD_W = 104
  var POD_GAP = 8
  // idx = 표에서 몇 번째 사람인지. 동점이면 등수가 같아도 자리(왼쪽·가운데·오른쪽)는
  // 상위 3명으로 채운다 — 등수로 찾으면 동점자 한 명이 단상에서도 목록에서도 사라진다.
  var POD = [
    { rank: 2, idx: 1, h: 48, crown: 'crownSilver', avatar: 'avatarSilver', ring: 'ringSilver', pkey: 'podium2' },
    { rank: 1, idx: 0, h: 56, crown: 'crownGold', avatar: 'avatarGold', ring: 'ringGold', pkey: 'podium1' },
    { rank: 3, idx: 2, h: 40, crown: 'crownBronze', avatar: 'avatarBronze', ring: 'ringBronze', pkey: 'podium3' }
  ]

  function podX(i) {
    var total = 3 * POD_W + 2 * POD_GAP
    return Math.round((W - total) / 2) + i * (POD_W + POD_GAP)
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
    if (catId === 'life') {
      var sid = a[0] || ''
      var lv = parseInt(a[1], 10) || 0
      if (!sid) return ''
      return S.skillName(sid) + ' ' + lv + 'Lv'
    }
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
    if (!extra) return TH.creamDim
    return extraInfo(catId, extra).color
  }

  function computeExtraColor(catId, extra) {
    if (catId === 'forge') {
      var a = String(extra || '').split('~')
      var gc = S.gradeColor(a[1] || '')
      var gr = ((gc >> 16) & 255) * 0.58 + 0x45 * 0.42
      var gg = ((gc >> 8) & 255) * 0.58 + 0x3D * 0.42
      var gb = (gc & 255) * 0.58 + 0x33 * 0.42
      return ((0xFF000000 | (Math.round(gr) << 16) | (Math.round(gg) << 8) | Math.round(gb)) | 0)
    }
    return TH.creamDim
  }

  function drawWindow(g, L) {
    var ox = Math.round(-LAY.ox / LAY.k)
    var oy = Math.round(-LAY.oy / LAY.k)
    var overW = Math.round((LAY.ox / LAY.k) * 2 + W)
    var overH = Math.round((LAY.oy / LAY.k) * 2 + H)
    fillRect(g, ox, oy, overW, overH, (0x40000000 | 0))
    if (!txFit(g, 'shadow', 3, 6, W, H)) fillRect(g, 2, 4, W, H, TH.shade)
    if (!txFit(g, 'window', 0, 0, W, H)) {
      vgrad(g, 0, 0, W, H, (0xFFE6DCC8 | 0), (0xFFD8CDB8 | 0))
      boxBorder(g, 0, 0, W, H, TH.goldDk)
      boxBorder(g, 3, 3, W - 6, H - 6, TH.line)
    }
  }

  function drawTitle(g, font) {
    var tw = 150
    var th = 30
    var tx = Math.round((W - tw) / 2)
    if (!txFit(g, 'title', tx, 6, tw, th)) {
      fillRect(g, tx, 6, tw, th, TH.ink)
      boxBorder(g, tx, 6, tw, th, TH.gold)
    }
    drawCenterStr(g, font, '서버 랭킹', W / 2, 10, TH.goldHi, true)
    var sub = 'SERVER RANKING'
    drawCenterStr(g, font, sub, W / 2, 21, TH.gold, false)
  }

  function drawClose(g, font, mx, my) {
    var bx = W - 24
    var by = 14
    var hov = hit(mx, my, bx, by, 14, 14)
    if (!txFit(g, 'close', bx, by, 14, 14)) {
      fillRect(g, bx, by, 14, 14, hov ? TH.gold : TH.ink2)
      boxBorder(g, bx, by, 14, 14, TH.gold)
    }
    if (hov) boxBorder(g, bx - 1, by - 1, 16, 16, (0xFFA8842C | 0))
    addClick(bx, by, 14, 14, 'close', '')
  }

  function drawRefresh(g, font, mx, my) {
    var spin = (frameNow - state.refreshAt) < 900
    var bx = W - 96
    var by = 12
    var bw = 62
    var bh = 18
    var hov = hit(mx, my, bx, by, bw, bh)
    if (!txFit(g, 'buttonGold', bx, by, bw, bh)) {
      fillRect(g, bx, by, bw, bh, hov ? (0xFFC4B59A | 0) : (0xFFD8CDB8 | 0))
      boxBorder(g, bx, by, bw, bh, TH.gold)
    }
    if (hov) boxBorder(g, bx - 1, by - 1, bw + 2, bh + 2, (0xFFA8842C | 0))
    var ix = bx + 4
    var iy = by + 1
    var t = frameNow
    if (spin) {
      // 회전 — 텍스처는 고정, 주위에 도는 점을 찍어 회전을 보여준다
      var cx = ix + 8
      var cy = iy + 8
      for (var d = 0; d < 8; d++) {
        var ang = (t % 900) / 900 * Math.PI * 2 + d * Math.PI / 4
        var px = cx + Math.cos(ang) * 8
        var py = cy + Math.sin(ang) * 8
        fillRect(g, px - 1, py - 1, 2, 2, (0xFFA8842C | 0))
      }
    }
    if (!txFit(g, 'refresh', ix, iy, 16, 16)) {
      fillRect(g, ix + 2, iy + 2, 12, 12, TH.gold)
      fillRect(g, ix + 5, iy + 5, 6, 6, TH.ink2)
    }
    drawStr(g, font, '새로고침', bx + 22, by + 5, TH.goldHi, true)
    addClick(bx, by, bw, bh, 'refresh', '')
  }

  function doRefresh() {
    if (!requestRefresh()) return
    state.refreshAt = Date.now()
    sound('UI_BUTTON_CLICK', 1.2)
  }

  var TAB_NUM = ['1', '2', '3', '4', '5']
  function drawTabs(g, font, mx, my) {
    for (var i = 0; i < S.CATEGORIES.length; i++) {
      var cat = S.CATEGORIES[i]
      var on = state.tab === cat.id
      var tx = tabX(i)
      var hov = hit(mx, my, tx, TAB_Y, TAB_W, TAB_H)
      var key = on ? 'tabOn' : 'tabOff'
      if (!txFit(g, key, tx, TAB_Y, TAB_W, TAB_H)) {
        fillRect(g, tx, TAB_Y, TAB_W, TAB_H, on ? (0xFFC4B59A | 0) : TH.ink2)
        boxBorder(g, tx, TAB_Y, TAB_W, TAB_H, on ? TH.gold : TH.goldDk)
      }
      if (hov && !on) boxBorder(g, tx, TAB_Y, TAB_W, TAB_H, (0x66A8842C | 0))
      var ikey = CAT_ICON[cat.id] || 'iconCoin'
      var isz = 13
      var iy = TAB_Y + Math.round((TAB_H - isz) / 2)
      if (!txFit(g, ikey, tx + 5, iy, isz, isz)) dot(g, tx + 11, TAB_Y + 9, 3, on ? TH.goldHi : TH.goldDk)
      drawStr(g, font, cat.short, tx + 22, TAB_Y + 5, on ? TH.goldHi : TH.creamDim, on)
      drawRightStr(g, font, TAB_NUM[i] || '', tx + TAB_W - 7, TAB_Y + 5, on ? TH.gold : (0x668A6420 | 0), false)
      addClick(tx, TAB_Y, TAB_W, TAB_H, 'tab', cat.id)
    }
  }

  function switchTab(id) {
    if (state.tab === id) return
    state.tab = id
    state.tabAt = Date.now()
    state.scroll = 0
    sound('UI_BUTTON_CLICK', 1.0)
  }

  function drawCatHead(g, font, cat, info) {
    var y = 62
    var iconKey = CAT_ICON[cat.id] || 'iconCoin'
    if (!txFit(g, iconKey, 12, y, 12, 12)) dot(g, 18, y + 6, 3, TH.gold)
    drawStr(g, font, cat.label, 28, y + 2, TH.goldHi, true)
    var descX = 28 + textWidth(font, cat.label) + 8
    drawStr(g, font, cat.desc, descX, y + 3, TH.faint, false)
    var right = '참가 ' + info.count + '명'
    var ago = updatedAgo()
    if (ago) right = right + ' · ' + ago
    drawRightStr(g, font, right, W - 12, y + 3, TH.creamDim, false)
    fillRect(g, 12, y + 15, W - 24, 1, TH.line)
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
      var pkey = def.pkey
      if (!txFit(g, pkey, x, top, POD_W, def.h)) {
        fillRect(g, x, top, POD_W, def.h, TH.ink2)
        boxBorder(g, x, top, POD_W, def.h, def.rank === 1 ? TH.gold : TH.goldDk)
      }
      // ── 1위 리본 — 단상 앞면 위쪽에 건다
      if (def.rank === 1) {
        // 글자 '분야 1위'(약 39px)가 좌우 장식(마름모)에 붙지 않게 폭을 넉넉히 준다
        var rbW = 68
        var rbH = 12
        var rbX = x + Math.round((POD_W - rbW) / 2)
        var rbY = top + 1
        if (!txFit(g, 'tagKing', rbX, rbY, rbW, rbH)) {
          fillRect(g, rbX, rbY, rbW, rbH, TH.ink)
          boxBorder(g, rbX, rbY, rbW, rbH, TH.gold)
        }
        drawCenterStr(g, font, '분야 1위', rbX + rbW / 2, rbY + 2, TH.goldHi, false)
      }
      // ── 값 (단상 몸통)
      if (row) {
        var bigScale = def.rank === 1 ? 1.4 : (def.rank === 2 ? 1.2 : 1.05)
        var bigY = top + (def.rank === 1 ? 17 : (def.rank === 2 ? 13 : 12))
        var bigColor = def.rank === 1 ? TH.goldHi : (def.rank === 2 ? TH.silver : TH.bronze)
        drawScaledCenter(g, font, fmtValueCached(cat.id, row.value), x + POD_W / 2, bigY, bigColor, bigScale)
        // 3위 단상은 높이가 모자라 부가 정보를 생략한다
        if (def.rank !== 3) {
          var ex = extraText(cat.id, row.extra)
          if (ex) {
            var exColor = extraColor(cat.id, row.extra)
            drawCenterStr(g, font, fitText(font, ex, POD_W - 12), x + POD_W / 2, top + 31, exColor, false)
          }
        }
      } else {
        drawCenterStr(g, font, '기록 없음', x + POD_W / 2, top + 20, TH.faint, false)
      }
      // ── 아바타 · 이름 · 왕관
      var avSize = 24
      var avX = x + Math.round((POD_W - avSize) / 2)
      var avY = top - avSize - 2 + Math.round(bob)
      var isMe = row && me && row.uuid === me
      var akey = isMe ? 'avatarMe' : def.avatar
      var podFace = null
      if (row) {
        try { podFace = faceTextureFor(row.uuid, row.name) } catch (eFc) { podFace = null }
      }
      if (!podFace && !txFit(g, akey, avX, avY, avSize, avSize)) {
        fillRect(g, avX, avY, avSize, avSize, TH.ink2)
        boxBorder(g, avX, avY, avSize, avSize, def.rank === 1 ? TH.gold : TH.goldDk)
      }
      if (row) {
        var drewPodFace = false
        if (podFace) {
          // 얼굴 16x16 — 원형 틀의 안쪽 지름(20)보다 조금 큰 정사각형이라 네 모서리가 테두리 띠 안으로 숨어든다
          var fs = 16
          var fx = avX + Math.round((avSize - fs) / 2)
          var fy = avY + Math.round((avSize - fs) / 2)
          drewPodFace = drawFace(g, podFace, fx, fy, fs, true)
          if (drewPodFace) {
            // 얼굴 위에 테두리 띠만 다시 덮어 원형 프레임으로 마감한다
            txFit(g, isMe ? 'ringMe' : def.ring, avX, avY, avSize, avSize)
          }
        }
        if (!drewPodFace) {
          drawCenterStr(g, font, initialOf(row.name), avX + avSize / 2, avY + 8, def.rank === 1 ? TH.goldHi : TH.cream, true)
        }
        // 이름 (폭에 맞춰 자르고, 왼쪽에 왕관)
        var label = fitText(font, row.name, POD_W - 18)
        var nameColor = def.rank === 1 ? TH.goldHi : TH.cream
        if (isMe) nameColor = TH.emerald
        var nameY = avY - 10
        var ck = def.rank === 1 ? 'crownKing' : def.crown
        var cw = def.rank === 1 ? 15 : 12
        var chh = def.rank === 1 ? 13 : 12
        var labelW = textWidth(font, label)
        var groupX = x + Math.round((POD_W - (cw + 2 + labelW)) / 2)
        if (groupX < x + 1) groupX = x + 1
        drawStr(g, font, label, groupX + cw + 2, nameY, nameColor, true)
        var cx = groupX
        var cy = nameY - 2 + Math.round(bob)
        if (!txFit(g, ck, cx, cy, cw, chh)) dot(g, cx + cw / 2, cy + chh / 2, 2, TH.gold)
      } else {
        drawCenterStr(g, font, '-', x + POD_W / 2, avY + 8, TH.faint, false)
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
    var rowW = W - 20
    for (var i = 0; i < LIST_ROWS; i++) {
      var idx = i + state.scroll
      if (idx >= model.length) break
      var item = model[idx]
      var y = LIST_Y + i * ROW_H
      var app = ease((frameNow - state.tabAt) / 240 - i * 0.05)
      var dx = (1 - app) * 8
      var x = 10 + dx
      if (item.kind === 'empty' || item.kind === 'empty4') {
        drawCenterStr(g, font, item.kind === 'empty4' ? '4위부터는 아직 기록이 없습니다.' : '아직 기록이 없습니다. 조금 뒤 새로고침해 보세요.', W / 2, y + 2, TH.faint, false)
        break
      }
      if (item.kind === 'sep') {
        drawCenterStr(g, font, '· · ·', W / 2, y + 2, TH.goldDk, false)
        continue
      }
      var e = item.e
      var isMe = e.uuid === me
      fillRect(g, x, y, rowW, ROW_H - 1, isMe ? (0xFFDCE2CC | 0) : (0xFFEDE4D2 | 0))
      boxBorder(g, x, y, rowW, ROW_H - 1, isMe ? TH.emerald : TH.goldDk)
      var rankCol = e.rank === 1 ? TH.goldHi : (e.rank === 2 ? TH.silver : (e.rank === 3 ? TH.bronze : TH.creamDim))
      // 순위 — 오른쪽 정렬
      drawRightStr(g, font, String(e.rank), x + 18, y + 2, rankCol, false)
      // 4위 이하 목록의 얼굴 — 8x8 (스킨 머리가 원래 8x8 텍셀이라 그대로 1:1)
      var rowFace = null
      try { rowFace = faceTextureFor(e.uuid, e.name) } catch (eRf) { rowFace = null }
      var drewRowFace = false
      if (rowFace) drewRowFace = drawFace(g, rowFace, x + 22, y + 1, 10, true)
      if (!drewRowFace) {
        // 첫 글자 메달리온 — 8x8 작은 틀 안에 첫 글자
        var miniX = x + 22
        var miniY = y
        var miniKey = isMe ? 'avatarMe' : 'avatar'
        if (!txFit(g, miniKey, miniX, miniY, 8, 8)) {
          fillRect(g, miniX, miniY + 1, 10, 10, (0xFFA99B84 | 0))
        }
        drawMiniCenter(g, font, initialOf(e.name), miniX + 5, miniY + 5, isMe ? TH.goldHi : rankCol)
      }
      var nameColor = isMe ? TH.emerald : (e.rank <= 3 ? TH.cream : (0xFF5A5044 | 0))
      // 8x8 얼굴(x+22~x+30)과 이름 사이에 6px 여백을 둔다
      drawStr(g, font, fitText(font, e.name, 150), x + 36, y + 2, nameColor, false)
      var ex = extraText(cat.id, e.extra)
      if (ex) {
        drawRightStr(g, font, fitText(font, ex, 92), x + rowW - 92, y + 2, extraColor(cat.id, e.extra), false)
      }
      drawRightStr(g, font, fmtValueCached(cat.id, e.value), x + rowW - 8, y + 2, rankCol, false)
    }
    // 스크롤 막대
    if (maxScroll > 0) {
      var trackX = W - 8
      var trackY = LIST_Y
      var trackH = LIST_ROWS * ROW_H
      fillRect(g, trackX, trackY, 2, trackH, (0x408A7F6C | 0))
      var knobH = Math.max(8, Math.round(trackH * LIST_ROWS / model.length))
      var knobY = trackY + Math.round((trackH - knobH) * (state.scroll / maxScroll))
      fillRect(g, trackX, knobY, 2, knobH, TH.gold)
    }
    return { model: model, maxScroll: maxScroll }
  }

  function drawMeBar(g, font, cat, info) {
    var y = ME_Y
    var me = catOf(cat.id).me
    if (!txNine(g, 'panel', 10, y, W - 20, ME_H, 26, 6)) {
      fillRect(g, 10, y, W - 20, ME_H, (0xFFD8CDB8 | 0))
      boxBorder(g, 10, y, W - 20, ME_H, TH.goldDk)
    }
    var av = 13
    var meUuid = myUuid()
    var meNm = myName()
    var meFace = null
    try { meFace = faceTextureFor(meUuid, meNm) } catch (eMf) { meFace = null }
    if (!txFit(g, 'avatarMe', 17, y + 2, av, av)) dot(g, 23, y + 8, 3, TH.gold)
    var drewMeFace = false
    if (meFace) {
      var mfs = 8
      var mfx = 17 + Math.floor((av - mfs) / 2)
      var mfy = y + 2 + Math.floor((av - mfs) / 2)
      drewMeFace = drawFace(g, meFace, mfx, mfy, mfs, true)
      if (drewMeFace) txFit(g, 'ringMe', 17, y + 2, av, av)
    }
    if (!drewMeFace) drawCenterStr(g, font, initialOf(meNm), 17 + av / 2, y + 4, TH.goldHi, true)
    drawStr(g, font, '내 순위', 35, y + 5, TH.gold, true)
    var rankText = S.fmtRank(me.rank)
    var rankColor = me.rank === 1 ? TH.goldHi : (me.rank > 0 ? TH.cream : TH.faint)
    var labelW = textWidth(font, '내 순위')
    drawStr(g, font, rankText, 35 + labelW + 6, y + 5, rankColor, true)
    var ex = extraText(cat.id, me.extra)
    if (ex) {
      var exX = 35 + labelW + 6 + textWidth(font, rankText) + 8
      drawStr(g, font, fitText(font, ex, 96), exX, y + 5, extraColor(cat.id, me.extra), false)
    }
    drawRightStr(g, font, fmtValueCached(cat.id, me.value), W - 16, y + 5, me.rank > 0 ? TH.goldHi : TH.faint, true)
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
    drawCenterStr(g, font, fitText(font, state.msg, W - 30), W / 2, ME_Y + ME_H + 2, TH.emerald, false)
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

        drawWindow(g, L)
        drawTitle(g, font)
        drawRefresh(g, font, vmx, vmy)
        drawClose(g, font, vmx, vmy)
        drawTabs(g, font, vmx, vmy)

        var cat = S.category(state.tab)
        var info = catOf(cat.id)
        drawCatHead(g, font, cat, info)
        drawPodium(g, font, cat, info)
        drawList(g, font, cat, info, vmx, vmy)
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
            else if (a.kind === 'tab') switchTab(a.id)
            return true
          }
        }
        return false
      },

      mouseScrolled(mx, my, sx, sy) {
        var L = layout(this.width, this.height)
        var vx = (mx - L.ox) / L.k
        var vy = (my - L.oy) / L.k
        if (vy < LIST_Y - 4 || vy > LIST_Y + LIST_ROWS * ROW_H + 4) return false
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
