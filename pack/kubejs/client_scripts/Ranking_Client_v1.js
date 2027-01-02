// kubejs/client_scripts/Ranking_Client_v1.js
// 🏆 서버 랭킹 — 11번 UI 통일 리뉴얼 «모노 다크 글래스» (2027-01-01)
//   필요: startup_scripts/Ranking_Shared_v1.js · server_scripts/Ranking_Server_v1.js
//         assets/kubejs/textures/gui/ranking_glass/*.png (랭킹 전용 — 31장 · 2배 밀도 · 8-bit RGBA)
//
// ── 무엇을 하나 ─────────────────────────────────────────────────────
//   /랭킹 (또는 메뉴 카드) → 서버가 ranking:open 패킷으로 5개 분야 순위를 내려주면 화면을 연다.
//   RS-A(모험 상점) · PF-C(프로필) · AT-B v2(출석) 와 같은 모노 다크 글래스 디자인 언어:
//     · 논리 1600×900 캔버스 · 화면에 맞춰 k 배율 · 가운데 정렬
//     · 반투명 옵시디언 유리 rgb(14,18,25) · 1px 흰색 하이라이트 보더 · 상단 광택 / 하단 반사
//     · 민트(EMERALD) = 선택/활성 · 골드(GOLD) = 1위/포인트 · 실버/브론즈 = 2·3위
//     · 상단 브랜드 필(RAKS CREATE | 서버 랭킹) · 오른쪽 위 원형 닫기(✕) · 하단 ESC 키캡 안내
//     · 왼쪽 독 56×56 (MenuCore.tabsForDim 차원별 7~8탭 · '메뉴' 활성) — 다른 탭은 MapCore.cli.tapTab
//   · 창 (70,62) 1460×804
//   · 헤더: 왕관 아이콘 + '서버 랭킹' + 'SERVER RANKING · 실시간 서버 순위' + [새로고침 R] 단추
//   · 분야 탭 5개(자산·강화·생활·전투·시간) — 활성 민트 알약 · 숫자 1~5 키 힌트
//   · 분야 머리: 아이콘 + 분야 이름 + 설명 · 오른쪽 '참가 N명 · 몇 분 전'
//   · 1~3위 단상 카드(2위 왼쪽 · 1위 가운데 금 · 3위 오른쪽 동) — 분야 1위 리본 · 왕관 ·
//     마크 사각 얼굴(64/54/48) · 이름 · 값 · (강화는) 등급+아이템
//   · 4위 이하 목록 6줄(줄 높이 45) — 순위 · 사각 얼굴 28 · 이름 · (강화) · 값 · 휠 스크롤 + 얇은 막대
//     · 10위 밖이면 '· · ·' 구분선 + 내 근처 한 줄(내 순위 하이라이트)
//   · 오른쪽 패널: 내 순위(큰 순위 · 사각 얼굴 60 · 이름 · 내 기록 / 참가 인원 / 마지막 갱신 /
//     (강화 아이템)) + 분야별 내 순위 5줄(클릭 = 그 분야로 전환)
//   · 하단: ESC 닫기 · R 새로고침 · 1-5 분야 전환 · 휠 목록 스크롤 · 분야별 내 순위 클릭 · RAKS CREATE · 랭킹
//     (서버 msg 가 있으면 그 문구를 민트로 보여준다)
//   · 텍스처 assets/kubejs/textures/gui/ranking_glass/ — 모든 blit 은 rawBlit 하나를 거친다
//     (RenderSystem.enableBlend / defaultBlendFunc / setShaderColor(1,1,1,1) → 틴트 → g.blit → finally 복원)
//   · 텍스처가 없거나 blit 이 실패하면 그 조각만 fill 그리기로 폴백한다.
//   · 동작 보존: ranking:open · ranking:refresh · 스킨 얼굴 로딩 · 휠 스크롤 · R 새로고침 · 닫기 · 독 이동
//
//   Rhino 규칙: var 만 · 화살표/템플릿 금지 · 블록 안 var 금지 · global 새 키 대입 없음 · 8자리 색 | 0
(function () {
  'use strict'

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
  var RenderSysCls = null
  try { RenderSysCls = Java.loadClass('com.mojang.blaze3d.systems.RenderSystem') } catch (eRs) { RenderSysCls = null }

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

  var errOnce = {}
  function logOnce(key, err) {
    if (errOnce[key]) return
    errOnce[key] = true
    try { console.error(logTag + key + ' 오류: ' + err) } catch (e) {}
  }

  // ══════════════════════════════════════════════════════════════
  // 1. 색 — 모노 다크 글래스 (RS-A · PF-C · AT-B v2 와 같은 값)
  //    글자 알파는 어두운 유리 배경(~13,16,22)에 미리 합성한 불투명 색으로 만든다
  // ══════════════════════════════════════════════════════════════
  function argb(a, r, g, b) {
    return (((a & 0xFF) << 24) | ((r & 0xFF) << 16) | ((g & 0xFF) << 8) | (b & 0xFF)) | 0
  }
  function clamp(v, lo, hi) {
    if (!(v >= lo)) return lo
    if (v > hi) return hi
    return v
  }
  var BG_R = 13
  var BG_G = 16
  var BG_B = 22
  function T(r, g, b, a) {
    var k = clamp(a === undefined || a === null ? 1 : a, 0, 1)
    return argb(255, Math.round(r * k + BG_R * (1 - k)), Math.round(g * k + BG_G * (1 - k)),
      Math.round(b * k + BG_B * (1 - k)))
  }
  var WHITE = T(245, 247, 250, 1)
  var MUTED = T(176, 184, 197, 1)
  var FAINT = T(146, 155, 170, 1)
  var EMERALD = T(52, 211, 153, 1)
  var EMERALD_HI = T(110, 231, 183, 1)
  var GOLD = T(240, 200, 120, 1)
  var GOLD_HI = T(255, 228, 165, 1)
  var SILVER = T(203, 212, 224, 1)
  var BRONZE = T(230, 160, 110, 1)
  var BRONZE_HI = T(255, 196, 150, 1)
  var RED = T(255, 122, 112, 1)
  var DARK_TXT = T(7, 34, 26, 1)
  var MINT_DEEP = T(9, 58, 44, 1)
  var SOFT_WHITE = T(221, 227, 236, 0.94)

  // ══════════════════════════════════════════════════════════════
  // 2. 논리 좌표 — 1600×900 캔버스 (RS-A · PF-C · AT-B v2 와 같은 캔버스)
  // ══════════════════════════════════════════════════════════════
  var GW = 1600
  var GH = 900
  var WIN_X = 70
  var WIN_Y = 62
  var WIN_W = 1460
  var WIN_H = 804
  var WIN_X1 = 1530
  var WIN_Y1 = 866
  var BRAND_X = 24
  var BRAND_Y = 16
  var BRAND_H = 36
  var CLOSE_CX = 1552
  var CLOSE_CY = 34
  var CLOSE_R = 19
  // 왼쪽 독 — RS-A 와 같은 자리 · 56×56 · 8탭
  var DOCK_TAB_X = 86
  var DOCK_TAB_W = 56
  var DOCK_TOP_Y = 110
  var DOCK_STEP = 74
  var DOCK_MENU_Y = 782
  var RAIL_X = 152
  var RAIL_Y0 = 96
  var RAIL_Y1 = 846
  // 본문 기둥
  var CX0 = 168
  var CX1 = 1506
  // 헤더
  var HEAD_ICON_CX = 186
  var HEAD_ICON_CY = 112
  var HEAD_TITLE_X = 206
  var HEAD_TITLE_CY = 110
  var HEAD_SUB_CY = 134
  // 새로고침 단추
  var REF_X = 1370
  var REF_Y = 99
  var REF_W = 136
  var REF_H = 36
  // 분야 탭 5개
  var CT_Y = 154
  var CT_H = 44
  var CT_W = 124
  var CT_GAP = 8
  // 분야 머리
  var CATHEAD_Y = 216
  var HAIR_Y = 240
  // 1~3위 단상 카드 — 바닥 y=502 에 맞춘다 (2위 왼쪽 · 1위 가운데 · 3위 오른쪽)
  var POD_X0 = 168
  var POD_W = 299
  var POD_GAP = 12
  var POD_BOT = 502
  // 4위 이하 목록 — 6줄 · 줄 높이 45 · 간격 4
  var LIST_X = 168
  var LIST_W = 922
  var LIST_HEAD_Y = 512
  var LIST_Y = 544
  var ROW_H = 45
  var ROW_GAP = 4
  var LIST_ROWS = 6
  // 오른쪽 패널 — 내 순위 + 분야별 내 순위
  var PANEL_X = 1102
  var PANEL_Y = 252
  var PANEL_W = 404
  var PANEL_H = 586
  var PIN_X = 1124
  var PIN_R = 1484
  // 하단
  var FOOT_Y = 880

  // 단상 카드 정의 (배열 순서 = 화면 왼쪽 → 오른쪽)
  var POD = [
    { rank: 2, idx: 1, top: 270, h: 232, face: 54, avTop: 312, pill: 'chipSilver', pillLabel: '2위', pillIcon: '', nameCy: 382, nameEm: 14.5, valCy: 430, valEm: 22, exCy: 460, noExDy: 8 },
    { rank: 1, idx: 0, top: 252, h: 250, face: 64, avTop: 296, pill: 'chipGold', pillLabel: '분야 1위', pillIcon: 'crown', nameCy: 376, nameEm: 15, valCy: 432, valEm: 28, exCy: 464, noExDy: 12 },
    { rank: 3, idx: 2, top: 286, h: 216, face: 48, avTop: 326, pill: 'chipBronze', pillLabel: '3위', pillIcon: '', nameCy: 390, nameEm: 14.5, valCy: 430, valEm: 20, exCy: 460, noExDy: 8 }
  ]

  // ══════════════════════════════════════════════════════════════
  // 3. 텍스처 — assets/kubejs/textures/gui/ranking_glass/
  // ══════════════════════════════════════════════════════════════
  var RG = 'textures/gui/ranking_glass/'
  var TEXDEF = {
    backdrop: { path: RG + 'backdrop.png', size: [800, 450] },
    glow: { path: RG + 'glow.png', size: [128, 128] },
    icons: { path: RG + 'icons.png', size: [2560, 128] },
    win9: { path: RG + 'win9.png', size: [136, 136], corner: 34 },
    panel: { path: RG + 'panel.png', size: [88, 88], corner: 22 },
    cardNormal: { path: RG + 'cardnormal.png', size: [64, 64], corner: 16 },
    cardHov: { path: RG + 'cardhov.png', size: [64, 64], corner: 16 },
    cardMe: { path: RG + 'cardme.png', size: [64, 64], corner: 16 },
    cardGold: { path: RG + 'cardgold.png', size: [64, 64], corner: 16 },
    cardSilver: { path: RG + 'cardsilver.png', size: [64, 64], corner: 16 },
    cardBronze: { path: RG + 'cardbronze.png', size: [64, 64], corner: 16 },
    rowNormal: { path: RG + 'rownormal.png', size: [56, 56], corner: 14 },
    rowHov: { path: RG + 'rowhov.png', size: [56, 56], corner: 14 },
    rowMe: { path: RG + 'rowme.png', size: [56, 56], corner: 14 },
    dockOn: { path: RG + 'dockon.png', size: [64, 64], corner: 16 },
    dockOff: { path: RG + 'dockoff.png', size: [64, 64], corner: 16 },
    tabOn: { path: RG + 'tabon.png', size: [88, 88], corner: 22 },
    tabOff: { path: RG + 'taboff.png', size: [88, 88], corner: 22 },
    tabHov: { path: RG + 'tabhov.png', size: [88, 88], corner: 22 },
    chipOn: { path: RG + 'chipon.png', size: [60, 60], corner: 15 },
    chipOff: { path: RG + 'chipoff.png', size: [60, 60], corner: 15 },
    chipTint: { path: RG + 'chiptint.png', size: [60, 60], corner: 15 },
    chipGold: { path: RG + 'chipgold.png', size: [52, 52], corner: 13 },
    chipSilver: { path: RG + 'chipsilver.png', size: [52, 52], corner: 13 },
    chipBronze: { path: RG + 'chipbronze.png', size: [52, 52], corner: 13 },
    btnGhost: { path: RG + 'btnghost.png', size: [72, 72], corner: 18 },
    btnHov: { path: RG + 'btnhov.png', size: [72, 72], corner: 18 },
    brand: { path: RG + 'brand.png', size: [72, 72], corner: 18 },
    closeC: { path: RG + 'closec.png', size: [76, 76], corner: 19 },
    fillTint: { path: RG + 'filltint.png', size: [64, 64], corner: 16 },
    ringRar: { path: RG + 'ringrar.png', size: [64, 64], corner: 16 }
  }
  // icons.png 칸 순서 — ranking_glass_art/build_textures.py ICONS 와 같아야 한다
  var ICON_IDX = {
    crown: 0, trophy: 1, medal: 2, coins: 3, hammer: 4,
    plant: 5, sword: 6, hourglass: 7, refresh: 8, x: 9,
    user: 10, chart: 11, sparkle: 12, storefront: 13, fish: 14,
    users: 15, book: 16, gear: 17, clock: 18, check: 19
  }
  var ICON_CELL = 128
  var ICON_N = 20
  // 분야 → 분야 아이콘 키
  var CAT_ICON = { wealth: 'coins', forge: 'hammer', life: 'plant', combat: 'sword', play: 'hourglass' }

  var TX = { tried: false, map: {} }
  function txRl(path) {
    try {
      var RL = Java.loadClass('net.minecraft.resources.ResourceLocation')
      try { if (typeof RL.fromNamespaceAndPath === 'function') return RL.fromNamespaceAndPath('kubejs', path) } catch (e1) {}
      try { return RL.parse('kubejs:' + path) } catch (e2) {}
      return null
    } catch (e3) { return null }
  }
  function resPresent(rm, rl) {
    try {
      var res = rm.getResource(rl)
      return !!(res && (typeof res.isPresent === 'function' ? res.isPresent() : true))
    } catch (e) { return false }
  }
  function txInit() {
    if (TX.tried) return
    TX.tried = true
    try {
      var rm = null
      try { rm = mc.getResourceManager() } catch (eRm) { rm = null }
      if (!rm) { TX.tried = false; return }
      for (var k in TEXDEF) {
        if (!Object.prototype.hasOwnProperty.call(TEXDEF, k)) continue
        try {
          var rl = txRl(TEXDEF[k].path)
          if (rl && resPresent(rm, rl)) TX.map[k] = rl
        } catch (e1) {}
      }
    } catch (e2) {}
  }

  // ── 블렌드 가드 — 모든 blit 은 rawBlit 하나로 ─────────────────
  function blendBegin() {
    var prev = null
    if (!RenderSysCls) return prev
    try {
      var c = RenderSysCls.getShaderColor()
      if (c && c.length >= 4) prev = [Number(c[0]), Number(c[1]), Number(c[2]), Number(c[3])]
    } catch (eC) { prev = null }
    try { RenderSysCls.enableBlend() } catch (eB) { logOnce('blend', eB) }
    try { RenderSysCls.defaultBlendFunc() } catch (eF) {}
    try { RenderSysCls.setShaderColor(1, 1, 1, 1) } catch (eS) {}
    return prev
  }
  function blendEnd(prev) {
    if (!RenderSysCls) return
    try {
      if (prev && prev.length >= 4) RenderSysCls.setShaderColor(prev[0], prev[1], prev[2], prev[3])
      else RenderSysCls.setShaderColor(1, 1, 1, 1)
    } catch (e0) {}
    try { RenderSysCls.enableBlend() } catch (e1) {}
    try { RenderSysCls.defaultBlendFunc() } catch (e2) {}
  }
  // 11인자 blit + 틴트(셰이더 색 배율) — 전후 블렌드·셰이더 색을 강제하고 finally 로 되돌린다
  function rawBlit(g, rl, dx, dy, dw, dh, u, v, uw, vh, twx, thx, tr, tg, tb, ta) {
    if (!rl) return false
    dx = Math.round(dx); dy = Math.round(dy); dw = Math.round(dw); dh = Math.round(dh)
    if (dw <= 0 || dh <= 0 || !(uw > 0) || !(vh > 0)) return true
    var prev = blendBegin()
    try {
      if (RenderSysCls && (tr !== 1 || tg !== 1 || tb !== 1 || ta !== 1)) {
        RenderSysCls.setShaderColor(tr, tg, tb, ta)
      }
      g.blit(rl, dx, dy, dw, dh, u, v, uw, vh, twx, thx)
      return true
    } catch (e) {
      logOnce('blit', e)
      return false
    } finally {
      blendEnd(prev)
    }
  }
  // 파일 전체 blit (틴트 = 0..1 배율)
  function txFull(g, key, x, y, w, h, tr, tg, tb, ta) {
    if (!TX.tried) txInit()
    var rl = TX.map[key]
    var def = TEXDEF[key]
    if (!rl || !def) return false
    return rawBlit(g, rl, x, y, w, h, 0, 0, def.size[0], def.size[1], def.size[0], def.size[1],
      tr === undefined ? 1 : tr, tg === undefined ? 1 : tg, tb === undefined ? 1 : tb, ta === undefined ? 1 : ta)
  }
  // 아이콘 아틀라스 — 가운데(cx,cy) 기준 size 정사각형 · col 은 0xAARRGGBB · am 추가 알파 배율
  function txIcon(g, name, cx, cy, size, col, am) {
    var idx = ICON_IDX[name]
    if (idx === undefined) return false
    if (!TX.tried) txInit()
    var rl = TX.map.icons
    if (!rl) return false
    var c = col | 0
    var a = (((c >>> 24) & 0xFF) / 255) * (am === undefined ? 1 : am)
    return rawBlit(g, rl, cx - size / 2, cy - size / 2, size, size, idx * ICON_CELL, 0,
      ICON_CELL, ICON_CELL, ICON_CELL * ICON_N, ICON_CELL,
      ((c >> 16) & 0xFF) / 255, ((c >> 8) & 0xFF) / 255, (c & 0xFF) / 255, a)
  }
  // 방사형 글로우
  function txGlow(g, cx, cy, w, h, r, gg, b, am) {
    if (!TX.tried) txInit()
    var rl = TX.map.glow
    if (!rl) return false
    return rawBlit(g, rl, cx - w / 2, cy - h / 2, w, h, 0, 0, 128, 128, 128, 128,
      r / 255, gg / 255, b / 255, am === undefined ? 1 : am)
  }
  // 9-slice — 텍스처 한 변 = 4 × corner(논리) · 가운데 스트립은 2px 소스(균일 영역)를 늘린다
  function txNine(g, key, x, y, w, h, tr, tg, tb, ta) {
    if (!TX.tried) txInit()
    var rl = TX.map[key]
    var def = TEXDEF[key]
    if (!rl || !def || !def.corner) return false
    var r2 = tr === undefined ? 1 : tr
    var g2 = tg === undefined ? 1 : tg
    var b2 = tb === undefined ? 1 : tb
    var a2 = ta === undefined ? 1 : ta
    x = Math.round(x); y = Math.round(y); w = Math.round(w); h = Math.round(h)
    if (w <= 0 || h <= 0) return true
    var twx = def.size[0]
    var thx = def.size[1]
    var C = def.corner
    var cs = Math.round(twx / 2)
    var mx0 = Math.round(twx / 2) - 1
    var my0 = Math.round(thx / 2) - 1
    if (w <= C * 2 && h <= C * 2) {
      return rawBlit(g, rl, x, y, w, h, 0, 0, twx, thx, twx, thx, r2, g2, b2, a2)
    }
    if (h <= C * 2) {
      var midW1 = w - C * 2
      if (!rawBlit(g, rl, x, y, C, h, 0, 0, cs, thx, twx, thx, r2, g2, b2, a2)) return false
      if (!rawBlit(g, rl, x + w - C, y, C, h, twx - cs, 0, cs, thx, twx, thx, r2, g2, b2, a2)) return false
      if (midW1 > 0) {
        if (!rawBlit(g, rl, x + C, y, midW1, h, mx0, 0, 2, thx, twx, thx, r2, g2, b2, a2)) return false
      }
      return true
    }
    if (w <= C * 2) {
      var midH1 = h - C * 2
      if (!rawBlit(g, rl, x, y, w, C, 0, 0, twx, cs, twx, thx, r2, g2, b2, a2)) return false
      if (!rawBlit(g, rl, x, y + h - C, w, C, 0, thx - cs, twx, cs, twx, thx, r2, g2, b2, a2)) return false
      if (midH1 > 0) {
        if (!rawBlit(g, rl, x, y + C, w, midH1, 0, my0, twx, 2, twx, thx, r2, g2, b2, a2)) return false
      }
      return true
    }
    var midW = w - C * 2
    var midH = h - C * 2
    if (!rawBlit(g, rl, x, y, C, C, 0, 0, cs, cs, twx, thx, r2, g2, b2, a2)) return false
    if (!rawBlit(g, rl, x + w - C, y, C, C, twx - cs, 0, cs, cs, twx, thx, r2, g2, b2, a2)) return false
    if (!rawBlit(g, rl, x, y + h - C, C, C, 0, thx - cs, cs, cs, twx, thx, r2, g2, b2, a2)) return false
    if (!rawBlit(g, rl, x + w - C, y + h - C, C, C, twx - cs, thx - cs, cs, cs, twx, thx, r2, g2, b2, a2)) return false
    if (!rawBlit(g, rl, x + C, y, midW, C, mx0, 0, 2, cs, twx, thx, r2, g2, b2, a2)) return false
    if (!rawBlit(g, rl, x + C, y + h - C, midW, C, mx0, thx - cs, 2, cs, twx, thx, r2, g2, b2, a2)) return false
    if (!rawBlit(g, rl, x, y + C, C, midH, 0, my0, cs, 2, twx, thx, r2, g2, b2, a2)) return false
    if (!rawBlit(g, rl, x + w - C, y + C, C, midH, twx - cs, my0, cs, 2, twx, thx, r2, g2, b2, a2)) return false
    return rawBlit(g, rl, x + C, y + C, midW, midH, mx0, my0, 2, 2, twx, thx, r2, g2, b2, a2)
  }

  // ══════════════════════════════════════════════════════════════
  // 4. 그리기 기본 (논리 px · fill 은 끝점 두 개)
  // ══════════════════════════════════════════════════════════════
  function fillRect(g, x, y, w, h, col) {
    if (!(w > 0) || !(h > 0)) return
    try { g.fill(Math.round(x), Math.round(y), Math.round(x + w), Math.round(y + h), (col | 0)) } catch (e) {}
  }
  function boxFallback(g, x, y, w, h, fillCol, borderCol) {
    fillRect(g, x, y, w, h, fillCol === undefined || fillCol === null ? argb(210, 14, 18, 25) : fillCol)
    if (borderCol === null) return
    var bc = borderCol === undefined ? argb(34, 255, 255, 255) : borderCol
    fillRect(g, x, y, w, 1, bc)
    fillRect(g, x, y + h - 1, w, 1, bc)
    fillRect(g, x, y, 1, h, bc)
    fillRect(g, x + w - 1, y, 1, h, bc)
  }
  // 9-slice 또는 실패 시 사각 폴백
  function box(g, key, x, y, w, h, fillCol, borderCol) {
    if (txNine(g, key, x, y, w, h)) return true
    boxFallback(g, x, y, w, h, fillCol, borderCol)
    return false
  }
  function hit(mx, my, x, y, w, h) {
    return mx >= x && mx < x + w && my >= y && my < y + h
  }
  var DRAW_STR_SIG = 'drawString(net.minecraft.client.gui.Font,java.lang.String,int,int,int,boolean)'
  function drawStr(g, font, text, x, y, color, shadow) {
    var s = String(text === undefined || text === null ? '' : text)
    if (!s) return
    var x0 = Math.round(x)
    var y0 = Math.round(y)
    var sh = !!shadow
    var col = color | 0
    try {
      if (typeof g[DRAW_STR_SIG] === 'function') { g[DRAW_STR_SIG](font, s, x0, y0, col, sh); return }
    } catch (e0) {}
    try { g.drawString(font, s, x0, y0, col, sh); return } catch (e1) {}
    try { g.drawString(font, s, x0, y0, col) } catch (e2) {}
  }
  var widthCache = {}
  var widthFont = null
  function strW(font, text) {
    var s = String(text === undefined || text === null ? '' : text)
    if (!s) return 0
    if (widthFont !== font) { widthCache = {}; widthFont = font }
    var w = widthCache[s]
    if (w === undefined) {
      try { w = Number(font.width(s)) || 0 } catch (e) { w = s.length * 6 }
      widthCache[s] = w
    }
    return w
  }
  function TS(em) { return Number(em) * 0.112 }
  function twOf(font, text, em) { return strW(font, text) * TS(em) }
  function drawTextScaled(g, font, text, x, y, scale, color, shadow) {
    var s = String(text === undefined || text === null ? '' : text)
    if (!s) return
    var sc = Number(scale) || 1
    if (sc <= 0.01) return
    if (Math.abs(sc - 1) < 0.01) { drawStr(g, font, s, x, y, color, shadow); return }
    var pushed = false
    try {
      g.pose().pushPose()
      pushed = true
      g.pose().translate(x, y, 0)
      g.pose().scale(sc, sc, 1)
      drawStr(g, font, s, 0, 0, color, shadow)
    } catch (e) {
      if (pushed) { try { g.pose().popPose() } catch (eP) {} }
      drawStr(g, font, s, x, y, color, shadow)
      return
    }
    try { g.pose().popPose() } catch (e2) {}
  }
  // 왼쪽 · 세로 가운데 정렬 (글리프 높이 8px → cy - 4×scale)
  function textL(g, font, text, x, cy, em, col, shadow) {
    var sc = TS(em)
    drawTextScaled(g, font, text, x, cy - 4 * sc, sc, col, shadow)
  }
  function textR(g, font, text, right, cy, em, col, shadow) {
    var sc = TS(em)
    drawTextScaled(g, font, text, right - strW(font, text) * sc, cy - 4 * sc, sc, col, shadow)
  }
  function textC(g, font, text, cx, cy, em, col, shadow) {
    var sc = TS(em)
    drawTextScaled(g, font, text, cx - strW(font, text) * sc / 2, cy - 4 * sc, sc, col, shadow)
  }
  // 폭에 맞춰 줄이거나(최소 minScale) 말줄임 — 왼쪽
  function textFitL(g, font, text, x, cy, em, maxW, col, shadow, minScale) {
    var s = String(text === undefined || text === null ? '' : text)
    if (!s) return 0
    if (!(maxW > 0)) return 0
    var w = strW(font, s) * TS(em)
    if (w <= maxW) { textL(g, font, s, x, cy, em, col, shadow); return w }
    var lo = Number(minScale) || 0.76
    var sc = maxW / w
    if (sc >= lo) { textL(g, font, s, x, cy, em * sc, col, shadow); return maxW }
    var cut = s
    var fem = em * lo
    while (cut.length > 1 && strW(font, cut + '…') * TS(fem) > maxW) cut = cut.substring(0, cut.length - 1)
    var out = cut + '…'
    textL(g, font, out, x, cy, fem, col, shadow)
    return strW(font, out) * TS(fem)
  }
  function textFitR(g, font, text, right, cy, em, maxW, col, shadow, minScale) {
    var s = String(text === undefined || text === null ? '' : text)
    if (!s) return 0
    if (!(maxW > 0)) return 0
    var w = strW(font, s) * TS(em)
    if (w <= maxW) { textR(g, font, s, right, cy, em, col, shadow); return w }
    var lo = Number(minScale) || 0.76
    var sc = maxW / w
    if (sc >= lo) { textR(g, font, s, right, cy, em * sc, col, shadow); return maxW }
    var cut = s
    var fem = em * lo
    while (cut.length > 1 && strW(font, cut + '…') * TS(fem) > maxW) cut = cut.substring(0, cut.length - 1)
    var out = cut + '…'
    textR(g, font, out, right, cy, fem, col, shadow)
    return strW(font, out) * TS(fem)
  }
  function textFitC(g, font, text, cx, cy, em, maxW, col, shadow, minScale) {
    var s = String(text === undefined || text === null ? '' : text)
    if (!s) return 0
    if (!(maxW > 0)) return 0
    var w = strW(font, s) * TS(em)
    if (w <= maxW) { textC(g, font, s, cx, cy, em, col, shadow); return w }
    var lo = Number(minScale) || 0.76
    var sc = maxW / w
    if (sc >= lo) { textC(g, font, s, cx, cy, em * sc, col, shadow); return maxW }
    var cut = s
    var fem = em * lo
    while (cut.length > 1 && strW(font, cut + '…') * TS(fem) > maxW) cut = cut.substring(0, cut.length - 1)
    var out = cut + '…'
    textC(g, font, out, cx, cy, fem, col, shadow)
    return strW(font, out) * TS(fem)
  }
  function ease(t) {
    if (t < 0) return 0
    if (t > 1) return 1
    return 1 - (1 - t) * (1 - t)
  }
  // 초록 점 — fillTint 9-slice 를 민트로 틴트해서 찍는다 (실패 시 작은 사각)
  function dotEmerald(g, x, cy, r, rr, gg, bb) {
    var d = (r === undefined || r === null) ? 3.5 : r
    var cr = (rr === undefined) ? 52 : rr
    var cg = (gg === undefined) ? 211 : gg
    var cb = (bb === undefined) ? 153 : bb
    if (!txNine(g, 'fillTint', x - d, cy - d, d * 2, d * 2, cr / 255, cg / 255, cb / 255, 0.95)) {
      fillRect(g, x - d, cy - d, d * 2, d * 2, EMERALD)
    }
  }

  // ── 사운드 ─────────────────────────────────────────────────────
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
      var ra = (typeof global !== 'undefined' && global) ? global.RaksAudio : null
      if (ra && ra.cli && typeof ra.cli.playUi === 'function') return ra.cli.playUi(name, pitch)
    } catch (eRa) {}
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

  // ══════════════════════════════════════════════════════════════
  // 5. 상태 · 패킷 데이터
  // ══════════════════════════════════════════════════════════════
  var state = {
    tab: 'wealth',
    cats: {},
    updated: 0,
    total: 0,
    msg: '',
    tabAt: 0,
    refreshAt: 0,
    scroll: 0,
    hasData: false,
    dataVersion: 0,
    meName: ''
  }
  var LAY = { k: 1, ox: 0, oy: 0, w: GW, h: GH }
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
    var c
    for (c = 0; c < S.CATEGORIES.length; c++) {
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

  function catOf(id) {
    if (state.cats && state.cats[id]) return state.cats[id]
    return { rows: [], me: { rank: 0, value: 0, extra: '' }, count: 0 }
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

  // ── 강화 부가 정보 (등급 + 아이템 이름) ─────────────────────────
  function shortId(itemId) {
    var s = String(itemId || '')
    var i = s.indexOf(':')
    if (i >= 0) s = s.substring(i + 1)
    return s.split('_').join(' ')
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
  function extraColor(catId, extra) {
    if (!extra) return MUTED
    return extraInfo(catId, extra).color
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
  function computeExtraColor(catId, extra) {
    if (catId === 'forge') {
      var a = String(extra || '').split('~')
      var gc = S.gradeColor(a[1] || '')
      var r = Math.min(255, ((gc >> 16) & 255) + 16)
      var g = Math.min(255, ((gc >> 8) & 255) + 16)
      var b = Math.min(255, (gc & 255) + 16)
      return T(r, g, b, 1)
    }
    return MUTED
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

  function rankColorOf(rank) {
    if (rank === 1) return GOLD_HI
    if (rank === 2) return SILVER
    if (rank === 3) return BRONZE_HI
    return WHITE
  }

  // ══════════════════════════════════════════════════════════════
  // 6. 화면 배치 — 1600×900 논리 좌표를 화면에 맞춰 k 배율 · 가운데 정렬
  // ══════════════════════════════════════════════════════════════
  function layout(sw, sh) {
    var w = Number(sw) || GW
    var h = Number(sh) || GH
    var k = Math.min(w / GW, h / GH)
    if (!(k > 0.01)) k = 0.01
    LAY.k = k
    LAY.w = GW * k
    LAY.h = GH * k
    LAY.ox = Math.round((w - GW * k) / 2)
    LAY.oy = Math.round((h - GH * k) / 2)
    return LAY
  }

  // ── 차원별 사이드 독 (MenuCore.tabsForDim) — 기존 랭킹판과 같은 3중 안전 읽기 ──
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
  function dockGlyphOf(id) {
    var k = String(id || '')
    if (k === 'character') return 'user'
    if (k === 'stats') return 'chart'
    if (k === 'skill') return 'sparkle'
    if (k === 'life') return 'plant'
    if (k === 'adventureshop' || k === 'shop') return 'storefront'
    if (k === 'fishing') return 'fish'
    if (k === 'party') return 'users'
    if (k === 'codex') return 'book'
    if (k === 'menu') return 'gear'
    return 'gear'
  }

  // ══════════════════════════════════════════════════════════════
  // 7. 동작 — 선택 · 새로고침 · 닫기 · 독 이동
  // ══════════════════════════════════════════════════════════════
  function selectCat(id) {
    if (!id || state.tab === id) return
    state.tab = id
    state.tabAt = Date.now()
    state.scroll = 0
    sound('UI_BUTTON_CLICK', 1.0)
  }
  function doRefresh() {
    if (!requestRefresh()) return
    state.refreshAt = Date.now()
    sound('UI_BUTTON_CLICK', 1.2)
  }
  function closeScreen() {
    sound('UI_BUTTON_CLICK', 0.9)
    try { mc.setScreen(null) } catch (e) {}
    currentScreen = null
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
    // 폴백 — Life_Client 가 없을 때도 탭이 동작하게 (Profile · Map 과 같은 순서)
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

  // ══════════════════════════════════════════════════════════════
  // 8. 그리기 — 껍데기(배경 · 창 · 브랜드 필 · 닫기 · 독)
  // ══════════════════════════════════════════════════════════════
  function drawBackdrop(g) {
    if (txFull(g, 'backdrop', 0, 0, GW, GH, 1, 1, 1, 1)) return
    fillRect(g, 0, 0, GW, GH, argb(255, 11, 12, 16))
  }
  function drawWindow(g) {
    box(g, 'win9', WIN_X, WIN_Y, WIN_W, WIN_H, argb(220, 14, 18, 25), argb(51, 255, 255, 255))
  }
  function drawBrandPill(g, font) {
    var word = '서버 랭킹'
    var wBrand = twOf(font, 'RAKS CREATE', 14)
    var wWord = twOf(font, word, 14)
    var w = 16 + 9 + 9 + wBrand + 14 + 1 + 14 + wWord + 16
    box(g, 'brand', BRAND_X, BRAND_Y, w, BRAND_H, argb(190, 14, 16, 20), argb(77, 255, 255, 255))
    var cx = BRAND_X + 16
    var cy = BRAND_Y + 18
    txGlow(g, cx, cy, 18, 18, 52, 211, 153, 0.55)
    txNine(g, 'fillTint', cx - 3.5, cy - 3.5, 7, 7, 110 / 255, 231 / 255, 183 / 255, 1.0)
    var tx0 = BRAND_X + 16 + 9 + 9
    textL(g, font, 'RAKS CREATE', tx0, BRAND_Y + 17.5, 14, WHITE, false)
    var dx = tx0 + wBrand + 14
    fillRect(g, Math.round(dx), BRAND_Y + 10, 1, 16, T(255, 255, 255, 0.28))
    textL(g, font, word, dx + 14, BRAND_Y + 17.5, 14, T(245, 247, 250, 0.80), false)
  }
  function drawCloseBtn(g, font, mx, my) {
    var bx = CLOSE_CX - CLOSE_R
    var by = CLOSE_CY - CLOSE_R
    var hov = hit(mx, my, bx, by, CLOSE_R * 2, CLOSE_R * 2)
    if (hov) txGlow(g, CLOSE_CX, CLOSE_CY, 56, 56, 255, 255, 255, 0.16)
    box(g, 'closeC', bx, by, CLOSE_R * 2, CLOSE_R * 2, argb(184, 14, 16, 20), argb(87, 255, 255, 255))
    txIcon(g, 'x', CLOSE_CX, CLOSE_CY, 15, T(255, 255, 255, 0.92), 1.0)
    addClick(bx, by, CLOSE_R * 2, CLOSE_R * 2, 'close', '')
  }
  function drawDock(g, font, mx, my) {
    var tabs = sideTabsNow()
    var n = tabs.length
    var i, ty
    fillRect(g, RAIL_X, RAIL_Y0, 1, RAIL_Y1 - RAIL_Y0, T(255, 255, 255, 0.08))
    var topIdx = 0
    for (i = 0; i < n; i++) {
      var tb = tabs[i]
      var id = String(tb.id)
      var label = String(tb.label || id)
      if (id === 'menu') ty = DOCK_MENU_Y
      else { ty = DOCK_TOP_Y + topIdx * DOCK_STEP; topIdx++ }
      var x = DOCK_TAB_X
      var cx = x + DOCK_TAB_W / 2
      var on = (id === 'menu')
      var hov = !on && hit(mx, my, x, ty, DOCK_TAB_W, DOCK_TAB_W)
      if (on) {
        txGlow(g, cx, ty + DOCK_TAB_W / 2, 84, 84, 52, 211, 153, 0.30)
        box(g, 'dockOn', x, ty, DOCK_TAB_W, DOCK_TAB_W, argb(225, 18, 52, 42), argb(184, 110, 231, 183))
        txIcon(g, dockGlyphOf(id), cx, ty + 22, 22, EMERALD_HI, 1.0)
        textC(g, font, label, cx, ty + 44, 9.6, WHITE, false)
      } else {
        box(g, 'dockOff', x, ty, DOCK_TAB_W, DOCK_TAB_W, argb(12, 255, 255, 255), null)
        if (hov) txNine(g, 'fillTint', x, ty, DOCK_TAB_W, DOCK_TAB_W, 1, 1, 1, 0.05)
        txIcon(g, dockGlyphOf(id), cx, ty + 22, 21, T(255, 255, 255, hov ? 0.78 : 0.58), 1.0)
        textC(g, font, label, cx, ty + 44, 9.6, T(176, 184, 197, hov ? 0.95 : 0.80), false)
      }
      addClick(x, ty, DOCK_TAB_W, DOCK_TAB_W, 'dock', id)
    }
  }

  // ══════════════════════════════════════════════════════════════
  // 9. 그리기 — 헤더 · 새로고침 · 분야 탭 · 분야 머리
  // ══════════════════════════════════════════════════════════════
  function drawHeader(g, font) {
    txIcon(g, 'crown', HEAD_ICON_CX, HEAD_ICON_CY, 24, EMERALD_HI, 1.0)
    textL(g, font, '서버 랭킹', HEAD_TITLE_X, HEAD_TITLE_CY, 27, T(245, 247, 250, 0.98), false)
    textL(g, font, 'SERVER RANKING · 실시간 서버 순위', HEAD_TITLE_X, HEAD_SUB_CY, 11.5, T(176, 184, 197, 0.9), false)
  }
  function drawRefreshBtn(g, font, mx, my) {
    var bx = REF_X
    var by = REF_Y
    var bw = REF_W
    var bh = REF_H
    var hov = hit(mx, my, bx, by, bw, bh)
    var spin = (frameNow - state.refreshAt) < 900
    if (hov) txGlow(g, bx + bw / 2, by + bh / 2, bw + 30, bh + 30, 52, 211, 153, 0.16)
    box(g, hov ? 'btnHov' : 'btnGhost', bx, by, bw, bh,
      hov ? argb(41, 52, 211, 153) : argb(14, 255, 255, 255),
      hov ? argb(153, 110, 231, 183) : argb(43, 255, 255, 255))
    var label = '새로고침'
    var wL = twOf(font, label, 13)
    var wK = twOf(font, 'R', 9.5) + 14
    var total = 16 + 6 + wL + 8 + wK
    var sx = bx + (bw - total) / 2
    var cy = by + bh / 2
    var ix = sx + 8
    var colI = hov ? EMERALD_HI : T(245, 247, 250, 0.92)
    txIcon(g, 'refresh', ix, cy, 16, colI, spin ? 0.45 : 1.0)
    if (spin) {
      var d
      for (d = 0; d < 8; d++) {
        var ang = (frameNow % 900) / 900 * Math.PI * 2 + d * Math.PI / 4
        var px = ix + Math.cos(ang) * 11
        var py = cy + Math.sin(ang) * 11
        var fade = 0.25 + 0.75 * ((d + 1) / 8)
        fillRect(g, px - 1.5, py - 1.5, 3, 3, T(110, 231, 183, fade))
      }
    }
    var colL = hov ? EMERALD_HI : WHITE
    textL(g, font, label, sx + 22, cy, 13, colL, false)
    var kx = sx + 22 + wL + 8
    box(g, 'chipOff', kx, cy - 9, wK, 18, argb(12, 255, 255, 255), argb(36, 255, 255, 255))
    textC(g, font, 'R', kx + wK / 2, cy - 0.5, 9.5, hov ? WHITE : MUTED, false)
    addClick(bx, by, bw, bh, 'refresh', '')
  }

  var TAB_NUM = ['1', '2', '3', '4', '5']
  function drawCatTabs(g, font, mx, my) {
    var i
    for (i = 0; i < S.CATEGORIES.length; i++) {
      var cat = S.CATEGORIES[i]
      var on = state.tab === cat.id
      var x = CX0 + i * (CT_W + CT_GAP)
      var y = CT_Y
      var hov = !on && hit(mx, my, x, y, CT_W, CT_H)
      if (on) {
        txGlow(g, x + CT_W / 2, y + CT_H / 2, 150, 80, 52, 211, 153, 0.26)
        box(g, 'tabOn', x, y, CT_W, CT_H, argb(255, 52, 211, 153), argb(140, 200, 255, 232))
      } else {
        box(g, hov ? 'tabHov' : 'tabOff', x, y, CT_W, CT_H, argb(13, 255, 255, 255), argb(41, 255, 255, 255))
      }
      var label = String(cat.short)
      var cnt = String(TAB_NUM[i] || '')
      var twL = twOf(font, label, 14)
      var twC = twOf(font, cnt, 10.5)
      var total = 16 + 6 + twL + 6 + twC
      var sx = x + (CT_W - total) / 2
      var cy = y + CT_H / 2
      if (!txIcon(g, CAT_ICON[cat.id] || 'coins', sx + 8, cy, 16, on ? DARK_TXT : T(245, 247, 250, 0.84), 1.0)) {
        fillRect(g, sx + 5, cy - 3, 6, 6, on ? DARK_TXT : MUTED)
      }
      textL(g, font, label, sx + 22, cy, 14, on ? DARK_TXT : T(245, 247, 250, hov ? 0.98 : 0.88), false)
      textL(g, font, cnt, sx + 22 + twL + 6, cy + 1, 10.5, on ? MINT_DEEP : FAINT, false)
      addClick(x, y, CT_W, CT_H, 'cat', cat.id)
    }
  }
  function drawCatHead(g, font, cat, info) {
    var y = CATHEAD_Y
    if (!txIcon(g, CAT_ICON[cat.id] || 'coins', 176, y, 16, EMERALD_HI, 1.0)) dotEmerald(g, 176, y)
    textL(g, font, cat.label, 192, y, 16, T(245, 247, 250, 0.98), false)
    var descX = 192 + twOf(font, cat.label, 16) + 12
    textL(g, font, cat.desc, descX, y + 0.5, 11.5, FAINT, false)
    var right = '참가 ' + info.count + '명'
    var ago = updatedAgo()
    if (ago) right = right + ' · ' + ago
    textFitR(g, font, right, CX1, y + 0.5, 12, 360, MUTED, false, 0.82)
    fillRect(g, CX0, HAIR_Y, CX1 - CX0, 1, T(255, 255, 255, 0.08))
  }

  // ══════════════════════════════════════════════════════════════
  // 10. 그리기 — 1~3위 단상 카드 (사각 얼굴만 · 둥근 메달 테 없음)
  // ══════════════════════════════════════════════════════════════
  function avatarPlate(g, x, y, size, borderCol, shadowOff) {
    if (shadowOff) fillRect(g, x - 1 + shadowOff, y - 1 + shadowOff, size + 2, size + 2, argb(110, 6, 8, 12))
    fillRect(g, x - 1, y - 1, size + 2, size + 2, borderCol)
  }
  // 스킨을 아직 못 불러왔을 때 — 얼굴 자리에 어두운 판을 깔고 첫 글자를 가운데에 그린다
  function drawAvatarInitial(g, font, text, x, y, size, color) {
    fillRect(g, x, y, size, size, argb(255, 23, 29, 39))
    fillRect(g, x, y, size, 1, argb(30, 255, 255, 255))
    fillRect(g, x, y, 1, size, argb(30, 255, 255, 255))
    textC(g, font, text, x + size / 2, y + size / 2, size * 0.46, color, false)
  }
  // 사각 얼굴 하나 — 테두리(1px 사각) + 그림자 + 스킨(실패 시 첫 글자)
  function drawAvatar(g, font, uuid, name, x, y, size, borderCol, initialCol) {
    avatarPlate(g, x, y, size, borderCol, 2)
    var tex = null
    try { tex = faceTextureFor(uuid, name) } catch (eFc) { tex = null }
    var drew = false
    if (tex) drew = drawFace(g, tex, x, y, size, true)
    if (!drew) drawAvatarInitial(g, font, initialOf(name), x, y, size, initialCol)
  }

  function drawPodium(g, font, cat, info) {
    var me = myUuid()
    var i
    for (i = 0; i < 3; i++) {
      var def = POD[i]
      var x = POD_X0 + i * (POD_W + POD_GAP)
      var cx = x + POD_W / 2
      var top = def.top
      var row = def.idx < info.rows.length ? info.rows[def.idx] : null
      var bob = def.rank === 1 ? Math.sin((frameNow % 4000) / 4000 * Math.PI * 2) * 1.2 : 0
      var isMe = !!(row && me && row.uuid === me)
      var cardKey = def.rank === 1 ? 'cardGold' : (def.rank === 2 ? 'cardSilver' : 'cardBronze')
      var borderCol = def.rank === 1 ? argb(180, 255, 228, 165) : (def.rank === 2 ? argb(160, 203, 212, 224) : argb(160, 230, 160, 110))
      if (def.rank === 1) txGlow(g, cx, top + 120, 360, 280, 255, 228, 165, 0.10)
      box(g, cardKey, x, top, POD_W, def.h, argb(210, 22, 24, 30), borderCol)

      // ── 위쪽 배지 — 1위 '분야 1위'(왕관 아이콘) / 2·3위 '2위'·'3위'
      var pillY = top + 12
      var pillH = 24
      var pText = def.pillLabel
      var pIcon = def.pillIcon
      var pCol = def.rank === 1 ? GOLD_HI : (def.rank === 2 ? SILVER : BRONZE_HI)
      var twP = twOf(font, pText, 11)
      var iconW = pIcon ? (13 + 4) : 0
      var pillW = Math.max(44, 12 + iconW + twP + 12)
      var pillX = cx - pillW / 2
      box(g, def.pill, pillX, pillY, pillW, pillH,
        def.rank === 1 ? argb(36, 240, 200, 120) : (def.rank === 2 ? argb(31, 203, 212, 224) : argb(31, 230, 160, 110)),
        def.rank === 1 ? argb(140, 240, 200, 120) : (def.rank === 2 ? argb(128, 203, 212, 224) : argb(128, 230, 160, 110)))
      var pcx = pillX + 12
      if (pIcon) {
        txIcon(g, pIcon, pcx + 6.5, pillY + pillH / 2, 13, pCol, 1.0)
        pcx += iconW
      }
      textL(g, font, pText, pcx, pillY + pillH / 2, 11, pCol, false)

      // ── 사각 얼굴
      var fs = def.face
      var avX = x + Math.round((POD_W - fs) / 2)
      var avY = def.avTop + Math.round(bob)
      var avBorder = isMe ? EMERALD_HI : (def.rank === 1 ? GOLD_HI : (def.rank === 2 ? SILVER : BRONZE))
      if (row) {
        drawAvatar(g, font, row.uuid, row.name, avX, avY, fs, avBorder, isMe ? EMERALD_HI : (def.rank === 1 ? GOLD_HI : pCol))
        // 이름
        var nameCol = isMe ? EMERALD_HI : T(245, 247, 250, 0.98)
        textFitC(g, font, row.name, cx, def.nameCy, def.nameEm, POD_W - 36, nameCol, false, 0.84)
        // 값 — 1위 금 · 2위 실버 · 3위 브론즈 · 내가 1~3위면 이름만 민트(값은 등수 색 유지)
        // 세부 문구(강화)가 없으면 값이 빈칸 가운데에 오도록 조금 내린다
        var ex = extraText(cat.id, row.extra)
        var valCol = def.rank === 1 ? GOLD_HI : (def.rank === 2 ? SILVER : BRONZE_HI)
        var valCy = def.valCy + (ex ? 0 : def.noExDy)
        textFitC(g, font, fmtValueCached(cat.id, row.value), cx, valCy, def.valEm, POD_W - 24, valCol, false, 0.8)
        // 세부 문구 (강화: 등급 + 아이템)
        if (ex) textFitC(g, font, ex, cx, def.exCy, 11.5, POD_W - 40, extraColor(cat.id, row.extra), false, 0.8)
      } else {
        avatarPlate(g, avX, avY, fs, T(255, 255, 255, 0.16), 2)
        textC(g, font, '-', cx, avY + fs / 2, fs * 0.4, FAINT, false)
        textFitC(g, font, '기록 없음', cx, top + Math.round(def.h * 0.66), 12.5, POD_W - 40, FAINT, false, 0.84)
      }
    }
  }

  // ══════════════════════════════════════════════════════════════
  // 11. 그리기 — 4위 이하 목록 (6줄 · 휠 스크롤 · 내 근처 줄)
  // ══════════════════════════════════════════════════════════════
  // 아래 목록 — 단상(상위 3명)에 이미 나온 사람은 빼고 4번째 사람부터 보여준다.
  // 동점이면 등수 표시는 3위일 수 있지만, 단상에 못 올라간 사람은 사라지지 않고 여기 이어진다.
  // 내가 목록 밖이면 내 줄도 붙인다. 데이터·탭이 바뀔 때만 다시 만들고, 매 프레임은 캐시를 쓴다.
  var modelCache = { key: '', model: null }
  function listModel(cat) {
    var key = state.dataVersion + '|' + cat.id
    if (modelCache.key === key && modelCache.model) return modelCache.model
    var info = catOf(cat.id)
    var out = []
    var i
    for (i = 3; i < info.rows.length; i++) out.push({ kind: 'row', e: info.rows[i] })
    var me = myUuid()
    var inTop = false
    for (i = 0; i < info.rows.length; i++) {
      if (info.rows[i].uuid === me) inTop = true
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

  function drawList(g, font, cat, info, mx, my) {
    var model = listModel(cat)
    var maxScroll = Math.max(0, model.length - LIST_ROWS)
    if (state.scroll > maxScroll) state.scroll = maxScroll
    if (state.scroll < 0) state.scroll = 0
    // 목록 머리 — 민트 점 + '4위 이하 순위' · 오른쪽 휠 안내
    dotEmerald(g, CX0 + 4, LIST_HEAD_Y + 10)
    textL(g, font, '4위 이하 순위', CX0 + 14, LIST_HEAD_Y + 10, 12.5, T(176, 184, 197, 0.92), false)
    if (maxScroll > 0) textR(g, font, '마우스 휠로 스크롤', LIST_X + LIST_W, LIST_HEAD_Y + 10, 11, FAINT, false)

    var me = myUuid()
    var i
    for (i = 0; i < LIST_ROWS; i++) {
      var idx = i + state.scroll
      if (idx >= model.length) break
      var item = model[idx]
      var y = LIST_Y + i * (ROW_H + ROW_GAP)
      var app = ease((frameNow - state.tabAt) / 240 - i * 0.05)
      var dx = Math.round((1 - app) * 10)
      var x = LIST_X + dx
      if (item.kind === 'empty' || item.kind === 'empty4') {
        textC(g, font, item.kind === 'empty4' ? '4위부터는 아직 기록이 없습니다.' : '아직 기록이 없습니다. 조금 뒤 새로고침해 보세요.',
          x + LIST_W / 2, y + ROW_H / 2, 12, FAINT, false)
        break
      }
      if (item.kind === 'sep') {
        textC(g, font, '· · ·', x + LIST_W / 2, y + ROW_H / 2, 12, FAINT, false)
        continue
      }
      var e = item.e
      var isMe = e.uuid === me
      var hov = !isMe && hit(mx, my, x, y, LIST_W, ROW_H)
      var texKey = isMe ? 'rowMe' : (hov ? 'rowHov' : 'rowNormal')
      var fillCol = isMe ? argb(205, 16, 40, 34) : argb(160, 17, 21, 28)
      var bdCol = isMe ? argb(179, 110, 231, 183) : argb(23, 255, 255, 255)
      box(g, texKey, x, y, LIST_W, ROW_H, fillCol, bdCol)
      var cy = y + ROW_H / 2 - 0.5
      var rkAccent = rankColorOf(e.rank)
      var rankCol = e.rank >= 1 && e.rank <= 3 ? rkAccent : (isMe ? EMERALD_HI : FAINT)
      // 순위 — 오른쪽 정렬
      textFitR(g, font, String(e.rank), x + 46, cy, 14, 36, rankCol, false, 0.7)
      // 사각 얼굴 28
      var fs = 28
      var avX = x + 60
      var avY = y + Math.round((ROW_H - fs) / 2)
      // 내 근처 줄('(나) 형락')은 괄호가 첫 글자가 되지 않게 내 닉네임으로 얼굴·첫 글자를 찾는다
      var avName = isMe ? myName() : e.name
      drawAvatar(g, font, e.uuid, avName, avX, avY, fs, isMe ? EMERALD_HI : rankCol, isMe ? EMERALD_HI : rankCol)
      // 이름
      var nameCol = isMe ? EMERALD_HI : (e.rank >= 1 && e.rank <= 3 ? T(245, 247, 250, 0.98) : SOFT_WHITE)
      textFitL(g, font, e.name, x + 98, cy, 14, 330, nameCol, false, 0.8)
      // 강화 부가 정보
      var ex = extraText(cat.id, e.extra)
      if (ex) textFitR(g, font, ex, x + LIST_W - 190, cy, 12, 218, extraColor(cat.id, e.extra), false, 0.8)
      // 값
      var valCol = isMe ? EMERALD_HI : (e.rank >= 1 && e.rank <= 3 ? rkAccent : T(245, 247, 250, 0.95))
      textFitR(g, font, fmtValueCached(cat.id, e.value), x + LIST_W - 16, cy, 14.5, 156, valCol, false, 0.8)
    }
    // 스크롤 막대 — 오른쪽 안쪽 얇은 기둥
    if (maxScroll > 0) {
      var trackX = LIST_X + LIST_W - 8
      var trackY = LIST_Y
      var trackH = LIST_ROWS * ROW_H + (LIST_ROWS - 1) * ROW_GAP
      fillRect(g, trackX, trackY, 3, trackH, T(255, 255, 255, 0.08))
      var knobH = Math.max(22, Math.round(trackH * LIST_ROWS / model.length))
      var knobY = trackY + Math.round((trackH - knobH) * (state.scroll / maxScroll))
      fillRect(g, trackX, knobY, 3, knobH, T(110, 231, 183, 0.85))
    }
    return { model: model, maxScroll: maxScroll }
  }

  // ══════════════════════════════════════════════════════════════
  // 12. 그리기 — 오른쪽 패널 (내 순위 · 분야별 내 순위)
  // ══════════════════════════════════════════════════════════════
  function statRow(g, font, cy, icon, label, value, valueCol, valueEm) {
    txIcon(g, icon, PIN_X + 6, cy, 13, T(146, 155, 170, 0.92), 1.0)
    textL(g, font, label, PIN_X + 18, cy, 12, MUTED, false)
    if (value !== '') textFitR(g, font, value, PIN_R, cy, valueEm || 13.5, 250, valueCol, false, 0.78)
  }

  function drawMePanel(g, font, cat, info, mx, my) {
    box(g, 'panel', PANEL_X, PANEL_Y, PANEL_W, PANEL_H, argb(215, 13, 16, 22), argb(46, 255, 255, 255))
    var me = catOf(cat.id).me
    var meNm = myName()
    var meUuid = myUuid()

    // ── Block A — 내 순위
    dotEmerald(g, PIN_X + 3, 284)
    textL(g, font, '내 순위', PIN_X + 14, 284, 11.5, EMERALD_HI, false)
    textR(g, font, 'MY RANK', PIN_R, 284, 10, FAINT, false)

    var rankText = S.fmtRank(me.rank)
    var rankCol = me.rank >= 1 && me.rank <= 3 ? rankColorOf(me.rank) : (me.rank > 0 ? WHITE : FAINT)
    textFitL(g, font, rankText, PIN_X, 338, me.rank > 0 ? 36 : 28, 300, rankCol, false, 0.7)

    // 사각 얼굴 60 (오른쪽 위)
    var afs = 60
    var afx = PIN_R - afs
    var afy = 308
    drawAvatar(g, font, meUuid, meNm, afx, afy, afs, EMERALD_HI, EMERALD_HI)

    // 내 이름
    textFitL(g, font, meNm, PIN_X, 388, 15, PIN_R - PIN_X, T(245, 247, 250, 0.98), false, 0.82)

    fillRect(g, PIN_X, 408, PIN_R - PIN_X, 1, T(255, 255, 255, 0.10))

    // ── 지표 4줄 — 내 기록 · 참가 인원 · 마지막 갱신 · (강화 아이템)
    //   순위가 없어도 값이 있으면(예: 생활 최소 레벨) 값을 보여준다 — 예전 내 순위 줄과 같다
    var hasRec = me.rank > 0 || me.value > 0
    var recVal = hasRec ? fmtValueCached(cat.id, me.value) : '—'
    var recCol = me.rank >= 1 && me.rank <= 3 ? rankColorOf(me.rank) : (me.rank > 0 ? WHITE : FAINT)
    statRow(g, font, 430, 'chart', '내 기록', recVal, recCol, 14)
    statRow(g, font, 464, 'users', '참가 인원', info.count + '명', WHITE, 13.5)
    var ago = updatedAgo()
    statRow(g, font, 498, 'clock', '마지막 갱신', ago ? ago : '—', ago ? WHITE : FAINT, 13.5)
    var ex = hasRec ? extraText(cat.id, me.extra) : ''
    if (ex) statRow(g, font, 532, 'hammer', '강화 아이템', ex, extraColor(cat.id, me.extra), 12.5)

    fillRect(g, PIN_X, ex ? 556 : 524, PIN_R - PIN_X, 1, T(255, 255, 255, 0.10))

    // ── Block B — 분야별 내 순위 (5줄 · 클릭 = 그 분야로 전환)
    dotEmerald(g, PIN_X + 3, 582)
    textL(g, font, '분야별 내 순위', PIN_X + 14, 582, 11.5, EMERALD_HI, false)
    textR(g, font, S.CATEGORIES.length + '개 분야', PIN_R, 582, 10, FAINT, false)

    var k
    for (k = 0; k < S.CATEGORIES.length; k++) {
      var cc = S.CATEGORIES[k]
      var cid = cc.id
      var cm = catOf(cid).me
      var ry = 596 + k * 44
      var rw = PIN_R - PIN_X
      var active = state.tab === cid
      var hov = hit(mx, my, PIN_X, ry, rw, 40)
      var rtex = active ? 'rowMe' : (hov ? 'rowHov' : 'rowNormal')
      box(g, rtex, PIN_X, ry, rw, 40,
        active ? argb(205, 16, 40, 34) : (hov ? argb(64, 255, 255, 255) : argb(140, 17, 21, 28)),
        active ? argb(179, 110, 231, 183) : argb(23, 255, 255, 255))
      var rcy = ry + 20
      txIcon(g, CAT_ICON[cid] || 'coins', PIN_X + 18, rcy, 15,
        active ? EMERALD_HI : T(176, 184, 197, hov ? 0.95 : 0.8), 1.0)
      var lcol = active ? EMERALD_HI : T(221, 227, 236, 0.90)
      textFitL(g, font, cc.label, PIN_X + 34, rcy, 13, 150, lcol, false, 0.8)
      var rkTxt = cm.rank > 0 ? S.fmtRank(cm.rank) : '—'
      var rkW = twOf(font, rkTxt, 13.5)
      var rkCol = cm.rank >= 1 && cm.rank <= 3 ? rankColorOf(cm.rank) : (cm.rank > 0 ? (active ? EMERALD_HI : SOFT_WHITE) : FAINT)
      textR(g, font, rkTxt, PIN_R - 14, rcy, 13.5, rkCol, false)
      if (cm.rank > 0 || cm.value > 0) {
        var vRight = PIN_R - 14 - rkW - 14
        var vMax = vRight - (PIN_X + 34 + twOf(font, cc.label, 13)) - 12
        textFitR(g, font, fmtValueCached(cid, cm.value), vRight, rcy, 11.5, vMax, active ? T(221, 227, 236, 0.92) : FAINT, false, 0.78)
      }
      addClick(PIN_X, ry, rw, 40, 'cat', cid)
    }
  }

  // ══════════════════════════════════════════════════════════════
  // 13. 그리기 — 하단 (키캡 안내 · 서버 msg)
  // ══════════════════════════════════════════════════════════════
  function drawFooter(g, font) {
    var rightLabel = 'RAKS CREATE · 랭킹'
    var rw = twOf(font, rightLabel, 10.5)
    if (state.msg) {
      dotEmerald(g, 28, FOOT_Y)
      textFitL(g, font, state.msg, 38, FOOT_Y, 12.5, GW - 38 - rw - 34, EMERALD_HI, false, 0.78)
      textR(g, font, rightLabel, GW - 24, FOOT_Y, 10.5, FAINT, false)
      return
    }
    var parts = ['ESC', '닫기', 'R', '새로고침', '1~5 분야 전환', '휠 목록 스크롤', '분야별 내 순위 클릭']
    var cur = 24
    var i
    for (i = 0; i < parts.length; i++) {
      var t = String(parts[i])
      var isKey = (t === 'ESC' || t === 'R')
      if (isKey) {
        var kw = twOf(font, t, 10.5) + 20
        box(g, 'chipOff', cur, FOOT_Y - 11, kw, 22, argb(31, 255, 255, 255), argb(61, 255, 255, 255))
        textC(g, font, t, cur + kw / 2, FOOT_Y - 0.5, 10.5, T(240, 244, 250, 0.95), false)
        cur += kw + 8
      } else {
        if (cur > 30) {
          var dw0 = twOf(font, '·', 13)
          textL(g, font, '·', cur, FOOT_Y - 1, 13, T(146, 155, 170, 0.9), false)
          cur += dw0 + 6
        }
        var wT = textFitL(g, font, t, cur, FOOT_Y - 1, 12.5, GW - 24 - rw - 24 - cur, T(176, 184, 197, 0.92), false, 0.8)
        cur += (wT || twOf(font, t, 12.5)) + 12
      }
    }
    textR(g, font, rightLabel, GW - 24, FOOT_Y, 10.5, FAINT, false)
  }

  function renderAll(g, font, mx, my) {
    frameNow = Date.now()
    clickCount = 0
    var cat = S.category(state.tab)
    var info = catOf(cat.id)
    drawBackdrop(g)
    drawWindow(g)
    drawBrandPill(g, font)
    drawCloseBtn(g, font, mx, my)
    drawDock(g, font, mx, my)
    drawHeader(g, font)
    drawRefreshBtn(g, font, mx, my)
    drawCatTabs(g, font, mx, my)
    drawCatHead(g, font, cat, info)
    drawPodium(g, font, cat, info)
    drawList(g, font, cat, info, mx, my)
    drawMePanel(g, font, cat, info, mx, my)
    drawFooter(g, font)
  }

  // ══════════════════════════════════════════════════════════════
  // 14. 화면 클래스
  // ══════════════════════════════════════════════════════════════
  function openScreen() {
    var scr = makeScreen()
    currentScreen = scr
    try { mc.setScreen(scr) } catch (e) {
      console.error(logTag + '화면 열기 실패: ' + e)
      currentScreen = null
    }
  }
  function makeScreen() {
    return new JavaAdapter(McScreen, {
      init() {
        this.super$init()
      },
      renderBackground(g, mx, my, pt) {
        // 바닐라 배경(게임 화면 + 어둡기)은 super 에 맡긴다
        try { this.super$renderBackground(g, mx, my, pt) } catch (eBg) {}
      },
      render(g, mx, my, pt) {
        try { this.super$renderBackground(g, mx, my, pt) } catch (e0) {}
        var font = this.font
        var sw = 0
        var sh = 0
        try { sw = Number(this.width) } catch (eW) { sw = 0 }
        try { sh = Number(this.height) } catch (eH) { sh = 0 }
        if (!sw || !sh) {
          try { sw = mc.getWindow().getGuiScaledWidth(); sh = mc.getWindow().getGuiScaledHeight() } catch (eW2) {}
        }
        if (!sw || !sh) return
        var L = layout(sw, sh)
        var k = L.k
        var vmx = (mx - L.ox) / k
        var vmy = (my - L.oy) / k
        var pushed = false
        try {
          g.pose().pushPose()
          pushed = true
          g.pose().translate(L.ox, L.oy, 0)
          if (k !== 1) g.pose().scale(k, k, 1)
          renderAll(g, font, vmx, vmy)
        } catch (eP) {
          try { console.error(logTag + ' 그리기 오류: ' + eP) } catch (eP0) {}
        } finally {
          if (pushed) { try { g.pose().popPose() } catch (eP2) {} }
        }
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
            else if (a.kind === 'dock') switchSideTab(a.id)
            return true
          }
        }
        return false
      },
      mouseScrolled(mx, my, sx, sy) {
        var L = layout(this.width, this.height)
        var vx = (mx - L.ox) / L.k
        var vy = (my - L.oy) / L.k
        if (vx < LIST_X || vx > LIST_X + LIST_W) return false
        if (vy < LIST_Y - 4) return false
        if (vy > LIST_Y + LIST_ROWS * ROW_H + (LIST_ROWS - 1) * ROW_GAP + 4) return false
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
        if (key === 256) {         // ESC — 닫기
          closeScreen()
          return true
        }
        if (key === 82) {          // R — 새로고침
          doRefresh()
          return true
        }
        if (key >= 49 && key <= 53) {  // 1~5 — 분야 전환
          var idx = key - 49
          if (idx < S.CATEGORIES.length) selectCat(S.CATEGORIES[idx].id)
          return true
        }
        return this.super$keyPressed(key, sc, mods)
      },
      isPauseScreen() {
        return false
      },
      removed() {
        if (currentScreen === this) currentScreen = null
      }
    }, Text.of('서버 랭킹'))
  }

  // ══════════════════════════════════════════════════════════════
  // 15. 패킷
  // ══════════════════════════════════════════════════════════════
  NetworkEvents.dataReceived(S.PACKET_OPEN, function (event) {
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

  // ══════════════════════════════════════════════════════════════
  // 16. QA · 미리보기용 — startup 이 담아 둔 객체(S)의 속성만 채운다 (global 새 키 금지)
  // ══════════════════════════════════════════════════════════════
  if (!S.cli) S.cli = {}
  S.cli.state = function () { return state }
  S.cli.layout = function () { return LAY }
  S.cli.layoutAt = layout
  S.cli.clicks = function () { return clickPool.slice(0, clickCount) }
  S.cli.screen = function () { return currentScreen }
  S.cli.selectCat = selectCat
  S.cli.doRefresh = doRefresh
  S.cli.closeScreen = closeScreen
  S.cli.boxes = {
    W: GW, H: GH, WIN_X: WIN_X, WIN_Y: WIN_Y, WIN_W: WIN_W, WIN_H: WIN_H,
    LIST_X: LIST_X, LIST_Y: LIST_Y, LIST_W: LIST_W, LIST_ROWS: LIST_ROWS, ROW_H: ROW_H, ROW_GAP: ROW_GAP,
    PANEL_X: PANEL_X, PANEL_Y: PANEL_Y, PANEL_W: PANEL_W, PANEL_H: PANEL_H,
    REF_X: REF_X, REF_Y: REF_Y, REF_W: REF_W, REF_H: REF_H,
    CT_X0: CX0, CT_Y: CT_Y, CT_W: CT_W, CT_GAP: CT_GAP,
    DOCK_TAB_X: DOCK_TAB_X, DOCK_TOP_Y: DOCK_TOP_Y, DOCK_STEP: DOCK_STEP, DOCK_MENU_Y: DOCK_MENU_Y, DOCK_TAB_W: DOCK_TAB_W,
    CLOSE_CX: CLOSE_CX, CLOSE_CY: CLOSE_CY, CLOSE_R: CLOSE_R
  }

  console.info(logTag + '클라이언트 랭킹판 준비 완료 — 11번 모노 다크 글래스 (1600×900 · textures/ranking_glass · /랭킹)')
})()
