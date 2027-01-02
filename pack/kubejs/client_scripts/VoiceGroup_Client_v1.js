// kubejs/client_scripts/VoiceGroup_Client_v1.js
// ══════════════════════════════════════════════════════════════════════
//  그룹 보이스 화면 — ` 키로 열리는 그룹 보이스 설정 · 초대 · 그룹 목록 UI
//     (2026-12-25 부터 RRPG · 보스 차원의 ` 키는 그룹창 대신 바닐라 핫바 모드 토글 — 생활 월드만 그룹창)
//  ✨ 17번 — 모노 다크 글래스 리뉴얼 (RS-A · PF-C · AT-B v2 · mail_glass 디자인 언어)
//
//  · 논리 1600×900 캔버스 (ESC-A · PF-C · SKL-C · RS-A · mail_glass 와 같은 캔버스 · 화면에 맞춰 k 배율 · 가운데)
//    창 (70,62) 1460×804 — 반투명 옵시디언 유리(win9) · 왼쪽 다크 독 56×56 탭(차원별 탭 + 메뉴 아래 고정) ·
//    상단 브랜드 필(RAKS CREATE | 그룹 보이스) · 원형 닫기 ✕(1552,34)
//  · 헤더: 파도 아이콘 + '그룹 보이스' + 현재 탭 부제 + 그룹 배지(에메랄드 = 공개 · 골드 = 비공개 · 유리 = 그룹 없음)
//    + 오른쪽 상태 칩(온라인 N / M명 · 음성 K명 / 미가입 · 서버 그룹 N곳 / 애드온 없음)
//  · 상단 탭: 그룹 있음 4탭 — 초대하기 · 그룹 관리 · 그룹 목록 · 보이스 (가입 신청·받은 초대 개수 배지)
//              그룹 없음 2탭 — 그룹 목록 · 보이스
//  · 그룹 있음: 왼쪽 그룹원 카드 4줄(얼굴 64 · Lv 칩 · 이름 · 역할/음소거 배지 · 체력 바 · 보이스 상태 · 좌표 · [위임][추방])
//      + 빈 자리 '그룹원 초대하기' 카드 · 오른쪽 탭 패널 + 아래 고정 [그룹 보이스 토글] [보이스 설정] [그룹 해산/나가기][초대하기]
//  · 그룹 없음: 왼쪽 새 그룹 만들기(이름 · 공개/비공개 · 그룹 만들기) + 받은 초대 패널(수락/거절)
//      + 오른쪽 탭 패널(그룹 목록 / 보이스) + 아래 고정 [그룹 보이스 토글] [보이스 설정] [새로고침][음성 설정]
//  · 텍스처 assets/kubejs/textures/gui/voicegroup_glass/ — 모든 blit 은 rawBlit 하나를 거친다
//    (RenderSystem.enableBlend / defaultBlendFunc / setShaderColor(1,1,1,1) → 틴트 → g.blit → finally 복원)
//    없거나 blit 이 실패하면 그 조각만 코드 폴백(fillRect) — 텍스처 유/무 양쪽에서 예외 0
//  · 기능·패킷·동작 100% 보존 (서버 스크립트 · VoiceGroup_Shared_v1.js 무변경 → 클라이언트 리로드만으로 적용)
//    ` 키 열기 · ESC 닫기 · TAB 탭 전환 · Enter 적용 · 휠 스크롤 · 그룹 생성/가입/신청 · 초대/취소/수락/거절 ·
//    그룹 설정(이름·비공개) · 위임/추방/나가기/해산 확인 창 · 그룹 보이스 토글 · 입력 모드 3종(상속/음성 감지/눌러서 말하기) ·
//    Plasmo Voice 음성 설정·Groups 탭 열기 · 사이드 독 이동 · 알림음 6종
//
//  KubeJS Rhino 1.21.1 규칙
//    · 변수는 전부 var (블록 안 let/const 금지) · 8자리 색은 | 0
//    · blit 은 11인자 스케일 시그니처만 · drawString 은 6인자 명시 시그니처 + 폴백
//    · g.fill 은 끝점 두 개 → fillRect(g, x, y, w, h, col) 로만
//    · Java 객체(g·font·mc·screen)에 임의 필드 대입 금지
// ══════════════════════════════════════════════════════════════════════
(() => {
  var S = global.VoiceGroupShared
  if (!S) {
    console.error('[VoiceGroup] kubejs/startup_scripts/VoiceGroup_Shared_v1.js 가 없습니다. 파일을 넣고 게임을 "재시작"하세요.')
    return
  }
  var logTag = '[VoiceGroup] '
  var ACT = S.ACT
  // 공유 파일이 v1 이라도 화면이 죽지 않게 기본값을 갖는다
  var PVN = (S.PV && S.PV.ACTIVATION) ? String(S.PV.ACTIVATION) : 'groups'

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
  var McInventoryScreen = null
  try { McInventoryScreen = Java.loadClass('net.minecraft.client.gui.screens.inventory.InventoryScreen') } catch (e9) { McInventoryScreen = null }
  var McInputConstants = null
  try { McInputConstants = Java.loadClass('com.mojang.blaze3d.platform.InputConstants') } catch (e10) { McInputConstants = null }
  var RenderSysCls = null
  try { RenderSysCls = Java.loadClass('com.mojang.blaze3d.systems.RenderSystem') } catch (e11) { RenderSysCls = null }

  // ══════════════════════════════════════════════════════════════
  // 1. 색 · 치수 — 모노 다크 글래스 (1600×900 논리 · RS-A/PF-C/AT-B v2/mail_glass 와 같은 수치)
  // ══════════════════════════════════════════════════════════════
  function argb(a, r, g, b) {
    return (((a & 0xFF) << 24) | ((r & 0xFF) << 16) | ((g & 0xFF) << 8) | (b & 0xFF)) | 0
  }
  function clamp(v, lo, hi) {
    if (!(v >= lo)) return lo
    if (v > hi) return hi
    return v
  }
  // 글자 알파를 어두운 유리 배경(~11,12,15)에 미리 합성한 불투명 색
  var BG_R = 11
  var BG_G = 12
  var BG_B = 15
  function T(r, g, b, a) {
    var k = clamp(a === undefined || a === null ? 1 : a, 0, 1)
    return argb(255, Math.round(r * k + BG_R * (1 - k)), Math.round(g * k + BG_G * (1 - k)),
      Math.round(b * k + BG_B * (1 - k)))
  }
  var WHITE = T(245, 247, 250, 1)
  var MUTED = T(176, 184, 197, 1)
  var FAINT = T(150, 159, 174, 1)
  var SOFT = T(208, 216, 228, 1)
  var EMERALD = T(52, 211, 153, 1)
  var EMERALD_HI = T(110, 231, 183, 1)
  var GOLD = T(240, 200, 120, 1)
  var GOLD_HI = T(255, 228, 165, 1)
  var RED = T(255, 122, 112, 1)
  var RED_SOFT = T(255, 196, 190, 1)
  var AMBER = T(240, 180, 80, 1)
  var BLUE = T(140, 190, 255, 1)
  var DARK_TXT = T(7, 34, 26, 1)
  var WARN_TXT = T(40, 28, 6, 1)
  var C = {
    ink: WHITE, inkSoft: SOFT, inkFaint: FAINT,
    white: WHITE, green: EMERALD, red: RED, blue: BLUE, amber: AMBER,
    emerald: EMERALD, emeraldHi: EMERALD_HI, gold: GOLD, goldHi: GOLD_HI,
    redSoft: RED_SOFT, soft: SOFT, muted: MUTED, faint: FAINT,
    darkTxt: DARK_TXT, warnTxt: WARN_TXT,
    line: argb(30, 255, 255, 255),
    lineSoft: argb(20, 255, 255, 255),
    dim: argb(150, 4, 5, 7)
  }
  // 아이콘 아틀라스 틴트 색 (0xAARRGGBB)
  var IC_WHITE = argb(255, 245, 247, 250)
  var IC_MUTED = argb(255, 176, 184, 197)
  var IC_FAINT = argb(255, 150, 159, 174)
  var IC_EMERALD = argb(255, 110, 231, 183)
  var IC_GOLD = argb(255, 240, 200, 120)
  var IC_GOLD_HI = argb(255, 255, 228, 165)
  var IC_RED = argb(255, 255, 122, 112)
  var IC_DARK = argb(255, 7, 34, 26)
  var IC_WARNTXT = argb(255, 40, 28, 6)

  // ── 캔버스 · 창 좌표 (RS-A · mail_glass 와 같은 1600×900 격자) ──
  var GW = 1600
  var GH = 900
  var WIN_X = 70
  var WIN_Y = 62
  var WIN_W = 1460
  var WIN_H = 804
  var WIN_X1 = 1530
  var WIN_Y1 = 866
  var DOCK_X = 86
  var DOCK_W = 56
  var DOCK_TOP_Y = 110
  var DOCK_STEP = 74
  var DOCK_MENU_Y = 782
  var RAIL_X = 152
  var RAIL_Y0 = 96
  var RAIL_Y1 = 846
  var BRAND_X = 24
  var BRAND_Y = 16
  var BRAND_H = 36
  var CLOSE_CX = 1552
  var CLOSE_CY = 34
  var CLOSE_R = 19
  var HDR_ICON_X = 184
  var HDR_CY = 111
  var HDR_TITLE_X = 202
  var HDR_TITLE_EM = 27
  var HDR_SUB_CY = 136
  var STATUS_X = 1206
  var STATUS_Y = 96
  var STATUS_W = 300
  var STATUS_H = 36
  var JTAB_X = 168
  var JTAB_Y = 154
  var JTAB_H = 44
  var JTAB_W = 150
  var JTAB_GAP = 8
  var BODY_X = 168
  var BODY_Y = 252
  var BODY_W = 1338
  var BODY_H = 586
  // 왼쪽 — 그룹 있음(그룹원 카드) · 없음(새 그룹 만들기 + 받은 초대)
  var MLIST = { x: 168, y: 252, w: 700, h: 586 }
  var MLIST_HEAD_CY = 272
  var MLIST_DIV_Y = 284
  var MLIST_TOP = 294
  var MCARD = { x: 176, w: 676, h: 124, gap: 8 }
  var MCARD_ROWS = 4
  var MLIST_SCROLL = { x: 854, y: 294, w: 4, h: 520 }
  var MLIST_FOOT_CY = 827
  var NCREATE = { x: 168, y: 252, w: 700, h: 256 }
  var NINV = { x: 168, y: 524, w: 700, h: 314 }
  var NINV_HEAD_CY = 548
  var NINV_DIV_Y = 562
  var NINV_TOP = 570
  var NINV_ROW_H = 48
  var NINV_ROW_X = 176
  var NINV_ROW_W = 676
  var NINV_ROWS = 5
  // 오른쪽 — 탭 패널 + 아래 고정 줄
  var RIGHT = { x: 884, y: 252, w: 622, h: 446 }
  var PX = 900
  var PW = 590
  var PR = 1490
  var PSCROLL_X = 1492
  var CHIP_Y = 264
  var CHIP_H = 28
  var ROW_W = 582
  var VROW = { x: 884, y: 706, w: 622, h: 34 }
  var VROW_TGL = { x: 1454, y: 710, w: 52, h: 26 }
  var SROW = { x: 884, y: 746, w: 622, h: 30 }
  var BTN_ROW_Y = 784
  var BTN_ROW_H = 44
  var BTN_L = { x: 884, y: 784, w: 306, h: 44 }
  var BTN_R = { x: 1200, y: 784, w: 306, h: 44 }
  var INV_SEARCH = { x: 900, y: 302, w: 502, h: 32 }
  var INV_REFRESH = { x: 1410, y: 302, w: 80, h: 32 }
  var INV_ONLINE_TOP = 342
  var INV_ONLINE_ROW_H = 42
  var INV_ONLINE_ROWS = 8
  var INV_SENT_TOP = 314
  var INV_SENT_ROW_H = 42
  var INV_SENT_ROWS = 9
  var INV_RECV_TOP = 300
  var INV_RECV_ROW_H = 44
  var INV_RECV_ROWS = 8
  var MAN_FIELD = { x: 900, y: 326, w: 470, h: 34 }
  var MAN_SAVE = { x: 1388, y: 326, w: 102, h: 34 }
  var MAN_TGL = { x: 1438, y: 399, w: 52, h: 26 }
  var MAN_REQ_TOP = 316
  var MAN_REQ_ROW_H = 44
  var MAN_REQ_ROWS = 8
  var BROWSE_DIV_Y = 288
  var BROWSE_TOP = 296
  var BROWSE_ROW_H = 64
  var BROWSE_ROW_STEP = 70
  var BROWSE_ROWS = 5
  var VCE_TGL = { x: 1438, y: 265, w: 52, h: 26 }
  var VCE_MODE_Y = 356
  var VCE_MODE_H = 34
  var VCE_SHORT_Y = 430
  var VCE_SHORT_H = 34
  var TGL_W = 52
  var TGL_H = 26
  var FOOT_CY = 881
  var CONFIRM = { w: 560, h: 236, btnW: 150, btnH: 42 }
  var CREATE_FIELD = { x: 192, y: 352, w: 652, h: 34 }
  var CREATE_TGL = { x: 792, y: 397, w: 52, h: 26 }
  var CREATE_BTN = { x: 192, y: 452, w: 652, h: 44 }

  // ══════════════════════════════════════════════════════════════
  // 2. 텍스처 — assets/kubejs/textures/gui/voicegroup_glass/
  //    모든 blit 은 rawBlit 하나를 거친다 (블렌드·셰이더 색 강제 → finally 복원)
  // ══════════════════════════════════════════════════════════════
  var SH = 'textures/gui/voicegroup_glass/'
  var TEXDEF = {
    backdrop: { path: SH + 'backdrop.png', size: [800, 450] },
    glow: { path: SH + 'glow.png', size: [128, 128] },
    icons: { path: SH + 'icons.png', size: [3968, 128] },
    win9: { path: SH + 'win9.png', size: [136, 136], corner: 34 },
    panel: { path: SH + 'panel.png', size: [88, 88], corner: 22 },
    glassSoft: { path: SH + 'glasssoft.png', size: [64, 64], corner: 16 },
    fillTint: { path: SH + 'filltint.png', size: [64, 64], corner: 16 },
    ringSel: { path: SH + 'ringsel.png', size: [64, 64], corner: 16 },
    cardNormal: { path: SH + 'cardnormal.png', size: [64, 64], corner: 16 },
    cardHov: { path: SH + 'cardhov.png', size: [64, 64], corner: 16 },
    cardLead: { path: SH + 'cardlead.png', size: [64, 64], corner: 16 },
    dockOn: { path: SH + 'dockon.png', size: [64, 64], corner: 16 },
    dockOff: { path: SH + 'dockoff.png', size: [64, 64], corner: 16 },
    tabOn: { path: SH + 'tabon.png', size: [88, 88], corner: 22 },
    tabOff: { path: SH + 'taboff.png', size: [88, 88], corner: 22 },
    tabHov: { path: SH + 'tabhov.png', size: [88, 88], corner: 22 },
    chipOn: { path: SH + 'chipon.png', size: [60, 60], corner: 15 },
    chipOff: { path: SH + 'chipoff.png', size: [60, 60], corner: 15 },
    chipTint: { path: SH + 'chiptint.png', size: [60, 60], corner: 15 },
    btnPri: { path: SH + 'btnpri.png', size: [92, 92], corner: 23 },
    btnGhost: { path: SH + 'btnghost.png', size: [72, 72], corner: 18 },
    btnRed: { path: SH + 'btnred.png', size: [92, 92], corner: 23 },
    btnOff: { path: SH + 'btnoff.png', size: [92, 92], corner: 23 },
    field: { path: SH + 'field.png', size: [60, 60], corner: 15 },
    slot: { path: SH + 'slot.png', size: [72, 72], corner: 18 },
    rowNormal: { path: SH + 'rownormal.png', size: [60, 60], corner: 15 },
    rowHov: { path: SH + 'rowhov.png', size: [60, 60], corner: 15 },
    pillDark: { path: SH + 'pilldark.png', size: [64, 64], corner: 16 },
    pillOk: { path: SH + 'pillok.png', size: [64, 64], corner: 16 },
    pillWarn: { path: SH + 'pillwarn.png', size: [64, 64], corner: 16 },
    pillErr: { path: SH + 'pillerr.png', size: [64, 64], corner: 16 },
    brand: { path: SH + 'brand.png', size: [72, 72], corner: 18 },
    closeC: { path: SH + 'closec.png', size: [76, 76], corner: 19 },
    scroll: { path: SH + 'scroll.png', size: [32, 32], corner: 8 },
    toggleOn: { path: SH + 'toggleon.png', size: [52, 26] },
    toggleOnHov: { path: SH + 'toggleonhov.png', size: [52, 26] },
    toggleOff: { path: SH + 'toggleoff.png', size: [52, 26] },
    toggleOffHov: { path: SH + 'toggleoffhov.png', size: [52, 26] }
  }
  // icons.png 칸 순서 — voicegroup_glass_art/build_textures.py ICONS 와 같아야 한다
  var ICON_IDX = {
    wave: 0, mic: 1, speaker: 2, speakerOff: 3, gear: 4,
    invite: 5, list: 6, sliders: 7, crown: 8, users: 9,
    user: 10, swap: 11, kick: 12, search: 13, plus: 14,
    refresh: 15, chevron: 16, x: 17, lock: 18, unlock: 19,
    info: 20, chart: 21, sparkle: 22, plant: 23, storefront: 24,
    fish: 25, book: 26, compass: 27, coins: 28, calendar: 29,
    trophy: 30
  }
  var ICON_CELL = 128
  var ICON_N = 31

  var errOnce = {}
  function logOnce(key, err) {
    if (errOnce[key]) return
    errOnce[key] = true
    try { console.error(logTag + key + ' 오류: ' + err) } catch (e) {}
  }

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
  // 9-slice — 텍스처 한 변 = 4 × corner px (= 2 × corner 논리) · 가운데 스트립은 2px 소스(균일 영역)를 늘린다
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
    var Cc = def.corner
    var cs = Math.round(twx / 2)
    var mx0 = Math.round(twx / 2) - 1
    var my0 = Math.round(thx / 2) - 1
    if (w <= Cc * 2 && h <= Cc * 2) {
      return rawBlit(g, rl, x, y, w, h, 0, 0, twx, thx, twx, thx, r2, g2, b2, a2)
    }
    if (h <= Cc * 2) {
      var midW1 = w - Cc * 2
      if (!rawBlit(g, rl, x, y, Cc, h, 0, 0, cs, thx, twx, thx, r2, g2, b2, a2)) return false
      if (!rawBlit(g, rl, x + w - Cc, y, Cc, h, twx - cs, 0, cs, thx, twx, thx, r2, g2, b2, a2)) return false
      if (midW1 > 0) {
        if (!rawBlit(g, rl, x + Cc, y, midW1, h, mx0, 0, 2, thx, twx, thx, r2, g2, b2, a2)) return false
      }
      return true
    }
    if (w <= Cc * 2) {
      var midH1 = h - Cc * 2
      if (!rawBlit(g, rl, x, y, w, Cc, 0, 0, twx, cs, twx, thx, r2, g2, b2, a2)) return false
      if (!rawBlit(g, rl, x, y + h - Cc, w, Cc, 0, thx - cs, twx, cs, twx, thx, r2, g2, b2, a2)) return false
      if (midH1 > 0) {
        if (!rawBlit(g, rl, x, y + Cc, w, midH1, 0, my0, twx, 2, twx, thx, r2, g2, b2, a2)) return false
      }
      return true
    }
    var midW = w - Cc * 2
    var midH = h - Cc * 2
    if (!rawBlit(g, rl, x, y, Cc, Cc, 0, 0, cs, cs, twx, thx, r2, g2, b2, a2)) return false
    if (!rawBlit(g, rl, x + w - Cc, y, Cc, Cc, twx - cs, 0, cs, cs, twx, thx, r2, g2, b2, a2)) return false
    if (!rawBlit(g, rl, x, y + h - Cc, Cc, Cc, 0, thx - cs, cs, cs, twx, thx, r2, g2, b2, a2)) return false
    if (!rawBlit(g, rl, x + w - Cc, y + h - Cc, Cc, Cc, twx - cs, thx - cs, cs, cs, twx, thx, r2, g2, b2, a2)) return false
    if (!rawBlit(g, rl, x + Cc, y, midW, Cc, mx0, 0, 2, cs, twx, thx, r2, g2, b2, a2)) return false
    if (!rawBlit(g, rl, x + Cc, y + h - Cc, midW, Cc, mx0, thx - cs, 2, cs, twx, thx, r2, g2, b2, a2)) return false
    if (!rawBlit(g, rl, x, y + Cc, Cc, midH, 0, my0, cs, 2, twx, thx, r2, g2, b2, a2)) return false
    if (!rawBlit(g, rl, x + w - Cc, y + Cc, Cc, midH, twx - cs, my0, cs, 2, twx, thx, r2, g2, b2, a2)) return false
    return rawBlit(g, rl, x + Cc, y + Cc, midW, midH, mx0, my0, 2, 2, twx, thx, r2, g2, b2, a2)
  }

  // ══════════════════════════════════════════════════════════════
  // 3. 그리기 기본 (논리 px · fill 은 끝점 두 개)
  // ══════════════════════════════════════════════════════════════
  function fillRect(g, x, y, w, h, col) {
    var ww = Math.round(Number(w) || 0)
    var hh = Math.round(Number(h) || 0)
    if (!(ww > 0) || !(hh > 0)) return false
    var x0 = Math.round(Number(x) || 0)
    var y0 = Math.round(Number(y) || 0)
    try { g.fill(x0, y0, x0 + ww, y0 + hh, (col | 0)); return true } catch (e) { return false }
  }
  function hairline(g, x, y, w, alpha) {
    fillRect(g, x, Math.round(y), w, 1, T(255, 255, 255, alpha === undefined ? 0.10 : alpha))
  }
  function boxFallback(g, x, y, w, h, fillCol, borderCol) {
    fillRect(g, x, y, w, h, fillCol === undefined || fillCol === null ? argb(214, 13, 15, 19) : fillCol)
    if (borderCol === null) return
    var bc = borderCol === undefined ? argb(46, 255, 255, 255) : borderCol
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
  // 9-slice + 색 틴트 (fillTint · ringSel 등 흰색 텍스처를 색으로 입힌다)
  function boxTint(g, key, x, y, w, h, r, gg, b, a) {
    if (txNine(g, key, x, y, w, h, r, gg, b, a)) return true
    fillRect(g, x, y, w, h, argb(Math.round((a === undefined ? 1 : a) * 255), Math.round(r * 255), Math.round(gg * 255), Math.round(b * 255)))
    return false
  }
  function hit(mx, my, x, y, w, h) {
    return mx >= x && mx < x + w && my >= y && my < y + h
  }

  // ── 글자 ───────────────────────────────────────────────────────
  var DRAW_STR_SIG = 'drawString(net.minecraft.client.gui.Font,java.lang.String,int,int,int,boolean)'
  function drawStr(g, font, text, x, y, color, shadow) {
    var s = String(text === undefined || text === null ? '' : text)
    if (!s) return
    var x0 = Math.round(x)
    var y0 = Math.round(y)
    var sh = !!shadow
    try {
      if (typeof g[DRAW_STR_SIG] === 'function') { g[DRAW_STR_SIG](font, s, x0, y0, (color | 0), sh); return }
    } catch (e0) {}
    try { g.drawString(font, s, x0, y0, (color | 0), sh); return } catch (e1) {}
    try { g.drawString(font, s, x0, y0, (color | 0)) } catch (e2) {}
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
  // 폭에 맞춰 줄이거나(최소 minScale) 말줄임 — 왼쪽 · 실제 그린 폭을 돌려준다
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

  // ── 최상단 레이어 (확인 창) ────────────────────────────────────
  //   GuiGraphics 는 그리기 명령을 RenderType 별 버퍼에 쌓아 두었다가 g.flush() 때 그린다.
  //   레이어 경계에서 g.flush() 로 배치를 먼저 비워야 깊이 검사 상태가 실제로 먹는다.
  var topLayerDepth = 0
  function flushGfx(g) {
    if (!g) return
    try { if (typeof g.flush === 'function') g.flush() } catch (eFl) {}
  }
  function beginTopLayer(g, z) {
    var layer = { pushed: false, depthOff: false }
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
    flushGfx(g)
    if (layer.pushed) { try { g.pose().popPose() } catch (eP) {} }
    if (layer.depthOff && RenderSysCls) {
      if (topLayerDepth > 0) topLayerDepth--
      if (topLayerDepth === 0) { try { RenderSysCls.enableDepthTest() } catch (eE) {} }
    }
  }
  // 왼쪽 9탭 독 — Life_Client_v18 · Party_Client_v2 와 같은 순서·아이콘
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

  // ══════════════════════════════════════════════════════════════
  //  얼굴(스킨) — 접속 정보 · 오프라인 SkinManager · 디스크 텍스처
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

  // 초상화 — 둥근 유리 칸(slot) + 얼굴. 말하는 중이면 에메랄드 링
  function drawPortrait(g, font, m, x, y, size) {
    box(g, 'slot', x, y, size, size, argb(217, 17, 19, 24), argb(33, 255, 255, 255))
    var o = Math.max(3, Math.round(size * 0.06))
    var fs = size - o * 2
    var face = null
    try { face = faceTextureFor(m.uuid, m.name) } catch (eF) { face = null }
    var drew = false
    if (face) drew = drawFace(g, face, x + o, y + o, fs)
    if (!drew) {
      fillRect(g, x + o, y + o, fs, fs, argb(255, 26, 30, 38))
      if (font) textC(g, font, initialOf(m.name), x + size / 2, y + size / 2, Math.max(9, size * 0.30), EMERALD_HI, false)
    }
    if (m.speaking && m.online) {
      boxTint(g, 'ringSel', x - 2, y - 2, size + 4, size + 4, 110 / 255, 231 / 255, 183 / 255, 0.95)
    }
  }
  // ══════════════════════════════════════════════════════════════
  //  소리 · 명령 · 화면 전환 (Life_Client_v18 · Party_Client_v2 와 같은 경로)
  // ══════════════════════════════════════════════════════════════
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
  //  🔔 19번 — 그룹 보이스 알림음도 파티와 같은 6종(디스코드풍)으로 통일
  //    · 음원 Kenney 「Interface Sounds」 (CC0 1.0 · www.kenney.nl) — assets/kubejs/sounds/party/*.ogg
  //    · 재생 global.RaksAudio.cli.playByName(id, pitch, 'notify', vol) → 「알림 / 시스템」 볼륨 배율
  //    · 같은 키는 cd(ms) 안에 한 번만 (중복 재생 방지)
  // ══════════════════════════════════════════════════════════════
  var PARTY_SFX = {
    invite:      { id: 'kubejs:party.invite',      pitch: 1.0, vol: 0.50, cd: 1200 },
    accept:      { id: 'kubejs:party.accept',      pitch: 1.0, vol: 0.50, cd: 1200 },
    decline:     { id: 'kubejs:party.decline',     pitch: 1.0, vol: 0.50, cd: 1200 },
    leave:       { id: 'kubejs:party.leave',       pitch: 1.0, vol: 0.50, cd: 1200 },
    voice_join:  { id: 'kubejs:party.voice_join',  pitch: 1.0, vol: 0.50, cd: 700 },
    voice_leave: { id: 'kubejs:party.voice_leave', pitch: 1.0, vol: 0.50, cd: 700 }
  }
  var sfxLastAt = {}
  var McSfxEvent = null
  var McSfxRL = null

  function playSfxDirect(id, pitch, vol) {
    try {
      if (!McSfxEvent) McSfxEvent = Java.loadClass('net.minecraft.sounds.SoundEvent')
      if (!McSfxRL) McSfxRL = Java.loadClass('net.minecraft.resources.ResourceLocation')
      var ev = McSfxEvent.createVariableRangeEvent(McSfxRL.parse(String(id)))
      if (!ev || !mc || typeof mc.getSoundManager !== 'function') return false
      mc.getSoundManager().play(McSimpleSound.forUI(ev, pitch, vol))
      return true
    } catch (e) { return false }
  }

  // 알림음 하나 재생 — 키를 모르거나 쿨다운 중이면 아무것도 하지 않는다
  function notifySfx(key) {
    var k = String(key || '')
    if (!k || k === 'none') return false
    var def = PARTY_SFX[k]
    if (!def) return false
    var now = Date.now()
    if (sfxLastAt[k] && (now - sfxLastAt[k]) < def.cd) return false
    sfxLastAt[k] = now
    try {
      var ra = (typeof global !== 'undefined' && global) ? global.RaksAudio : null
      if (ra && ra.cli && typeof ra.cli.playByName === 'function') {
        if (ra.cli.playByName(def.id, def.pitch, 'notify', def.vol)) return true
      }
    } catch (eRa) {}
    return playSfxDirect(def.id, def.pitch, def.vol)
  }

  // 상태(msg) 종류 → 알림음 키 — 서버가 보낸 sfx 가 있으면 그것, 없으면 ok→accept · err→decline
  function stateSfxKey(msgKind, sfx) {
    var k = String(sfx || '')
    if (k === 'none') return ''
    if (k) return k
    if (msgKind === 'ok') return 'accept'
    if (msgKind === 'err') return 'decline'
    return ''
  }

  function chat(text) {
    try {
      mc.player.displayClientMessage(Text.of(String(text)), false)
      return
    } catch (e) {}
    try { mc.gui.getChat().addMessage(Text.of(String(text))) } catch (e2) {}
  }

  function runCommand(cmd) {
    var c = String(cmd === undefined || cmd === null ? '' : cmd)
    if (c.charAt(0) === '/') c = c.substring(1)
    try { mc.player.connection.sendCommand(c); return true } catch (e) {}
    try { mc.player.connection.sendUnsignedCommand(c); return true } catch (e2) {}
    chat('[안내] /' + c + ' 명령을 실행하지 못했습니다.')
    return false
  }

  function openCharacterTab() {
    try {
      if (McInventoryScreen) {
        mc.setScreen(new McInventoryScreen(mc.player))
        return true
      }
    } catch (e) {}
    try { mc.setScreen(null) } catch (e2) {}
    return false
  }

  function openLifeTab() {
    try {
      try { if (global.UiLoading) global.UiLoading.beforeChannel('life:request_open') } catch (eUL) {}; mc.player.sendData('life:request_open', {})
      return true
    } catch (e) {}
    return runCommand('생활')
  }

  function openShopTab() {
    try {
      mc.player.sendData('shop:refresh', {})
      return true
    } catch (e) {}
    return runCommand('상점')
  }

  function openAttendanceTab() { return runCommand('출석') }
  function openRankingTab() { return runCommand('랭킹') }
  function openTradeTab() { return runCommand('경매') }
  function openMailTab() { return runCommand('우편함') }

  function pressKeyByName(parts) {
    try {
      var KeyMapping = Java.loadClass('net.minecraft.client.KeyMapping')
      var maps = mc.options.keyMappings
      var n = maps.length
      for (var i = 0; i < n; i++) {
        var k = maps[i]
        var nm = String(k.getName()).toLowerCase()
        var all = true
        for (var j = 0; j < parts.length; j++) {
          if (nm.indexOf(parts[j]) < 0) all = false
        }
        if (!all) continue
        var key = k.getKey()
        try {
          KeyMapping.click(key)
          return true
        } catch (e1) {
          try {
            KeyMapping.set(key, true)
            KeyMapping.set(key, false)
            return true
          } catch (e2) {}
        }
      }
    } catch (e) {}
    return false
  }

  function openMapTab() {
    // 지도는 이제 RRPG 대륙지도 하나로 통일 (2026-12-20 형락님)
    try {
      var rw = global.RRPGWorld
      if (rw && rw.cli && typeof rw.cli.open === 'function') {
        if (rw.cli.open()) return true
      }
    } catch (eRW) {}
    return runCommand('대륙지도')
  }

  // 사이드 독의 탭을 누르면 — 그룹 보이스 창을 닫고 Life 와 같은 경로로 그 화면을 연다
  function switchSideTab(id) {
    if (!id || id === 'menu') return false
    sound('UI_BUTTON_CLICK', 1.1)
    try { sendAct({ act: ACT.CLOSE }) } catch (e0) {}
    try { mc.setScreen(null) } catch (e1) {}
    currentScreen = null
    pendingOpen = false
    if (id === 'stats' || id === 'skill' || id === 'codex' || id === 'menu' || id === 'adventureshop') {
      try {
        var mc0 = global.MenuCore
        if (mc0 && mc0.cli && typeof mc0.cli.openTab === 'function' && mc0.cli.openTab(id)) return true
      } catch (eM) {}
      if (id === 'menu') return runCommand('메뉴')
      return false
    }
    if (id === 'fishing') {
      try {
        var fcV = global.FishingCore
        if (fcV && fcV.cli && typeof fcV.cli.openSell === 'function' && fcV.cli.openSell()) return true
      } catch (eFv) {}
      return runCommand('물고기판매')
    }
    if (id === 'character') return openCharacterTab()
    if (id === 'life') return openLifeTab()
    if (id === 'shop') return openShopTab()
    if (id === 'map') return openMapTab()
    if (id === 'attendance') return openAttendanceTab()
    if (id === 'ranking') return openRankingTab()
    if (id === 'trade') return openTradeTab()
    if (id === 'mail') return openMailTab()
    if (id === 'party') return openPartyTab()
    return false
  }

  function openPartyTab() {
    try {
      var PS = global.PartyShared
      if (PS && PS.cli && typeof PS.cli.requestOpen === 'function') {
        PS.cli.requestOpen()
        return true
      }
    } catch (e) {}
    return runCommand('파티')
  }

  // ══════════════════════════════════════════════════════════════
  //  Plasmo Voice 클라이언트 — groups 활성화 입력 모드 · 그룹 화면 열기
  // ══════════════════════════════════════════════════════════════
  //  · 서버(pv-addon-groups)가 등록한 'groups' 활성화를 찾는다
  //  · 입력 모드(ClientActivation$Type): INHERIT(상속) / VOICE(음성 감지) / PUSH_TO_TALK(눌러서 말하기)
  //    — 설정 칸 이름이 버전마다 다르다: 2.2.x = 활성화 이름(String) → getOrCreateActivation(name)
  //  · 그룹 보이스를 끄면 그 활성화만 disabled — 그룹 소리는 계속 들린다(받는 쪽은 서버 소스)
  //  · 처음 한 번(서버가 actInit=0 으로 알려 줄 때) 기본값 눌러서 말하기를 상속으로 맞춘다.
  //    한 번 맞춘 뒤에는 유저가 고른 값을 건드리지 않는다.
  var McPVClient = null
  try { McPVClient = Java.loadClass('su.plo.voice.client.ModVoiceClient') } catch (ePV0) { McPVClient = null }
  var McPVType = null
  try { McPVType = Java.loadClass('su.plo.voice.api.client.audio.capture.ClientActivation$Type') } catch (ePV1) { McPVType = null }
  var McPVScreen = null
  try { McPVScreen = Java.loadClass('su.plo.voice.client.gui.settings.VoiceSettingsScreen') } catch (ePV2) { McPVScreen = null }
  // 2.x 의 VoiceSettingsScreen 은 바닐라 Screen 이 아니라 모드 자체 GuiScreen(ScreenWrapper 로 감싸 열림)이라
  // mc.setScreen(new VoiceSettingsScreen(inst)) 로는 열리지 않는다 — 모드 C 단축키와 같은 입구가 VoiceScreens.openSettings
  var McPVScreens = null
  try { McPVScreens = Java.loadClass('su.plo.voice.client.gui.settings.VoiceScreens') } catch (ePV3) { McPVScreens = null }

  var pvState = { at: 0, present: false, disabled: false, type: '', initSent: false, warned: false }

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

  // getOrCreateActivation(name) → ConfigClientActivation
  //   .getConfigType() → EnumConfigEntry<ClientActivation$Type> (value() / set(E))
  function pvConfigEntryOf(entry) {
    if (!entry) return null
    try {
      var ce = entry.getConfigType()
      if (ce) return ce
    } catch (e0) {}
    return entry
  }

  function pvEntryType(entry) {
    var ce = pvConfigEntryOf(entry)
    if (!ce) return ''
    try {
      var v = ce.value()
      if (v !== null && v !== undefined) return String(v)
    } catch (e1) {}
    try {
      var g = ce.get()
      if (g !== null && g !== undefined) return String(g)
    } catch (e2) {}
    return ''
  }

  // 활성화 상태 읽기 (1초 캐시) — st.voiceType 을 화면 표시용으로 채운다
  function pvRefreshType(force) {
    var now = Date.now()
    if (!force && (now - pvState.at) < 1000) return pvState
    pvState.at = now
    pvState.present = false
    pvState.type = ''
    pvState.disabled = false
    var act = pvActivation()
    if (!act) { st.voiceType = ''; return pvState }
    var inst = pvClient()
    var entry = inst ? pvConfigEntry(inst, act) : null
    pvState.type = pvEntryType(entry)
    try { pvState.disabled = !!act.isDisabled() } catch (e1) { pvState.disabled = false }
    pvState.present = true
    st.voiceType = pvState.type
    return pvState
  }

  // 입력 모드 바꾸기 — 상속 / 음성 감지 / 눌러서 말하기
  function pvApplyType(modeId) {
    var id = String(modeId || '')
    if (id !== 'INHERIT' && id !== 'VOICE' && id !== 'PUSH_TO_TALK') return false
    var act = pvActivation()
    var inst = pvClient()
    if (!act || !inst) {
      st.msg = '음성 서버에 연결되면 입력 모드를 바꿀 수 있습니다.'
      st.msgKind = 'err'
      st.msgAt = Date.now()
      return false
    }
    var entry = pvConfigEntry(inst, act)
    var ce = pvConfigEntryOf(entry)
    if (!ce) return false
    var target = null
    try { target = McPVType ? McPVType[id] : null } catch (e0) { target = null }
    if (!target) return false
    try {
      ce.set(target)
      try { inst.getConfig().save(false) } catch (eS) { console.warn(logTag + '음성 설정 저장 실패: ' + eS) }
      pvState.type = id
      pvState.at = 0
      st.voiceType = id
      console.info(logTag + '그룹 보이스 입력 모드 → ' + id)
      return true
    } catch (e) {
      console.error(logTag + '입력 모드 변경 실패: ' + e)
      return false
    }
  }

  // 상태(그룹 · 내 보이스 설정)에 맞춰 groups 활성화를 켜고 끄고, 첫 한 번 입력 모드를 맞춘다
  function pvApplyFromState() {
    var act = pvActivation()
    if (!act) return
    var inst = pvClient()
    var wantOff = !(st.hasGroup && st.voiceOn && st.addonReady)
    try {
      var dis = false
      try { dis = act.isDisabled() ? true : false } catch (e0) { dis = false }
      if (dis !== wantOff) act.setDisabled(wantOff)
    } catch (e1) {}

    if (!st.actInit && !pvState.initSent && inst) {
      var entry = pvConfigEntry(inst, act)
      var cur = pvEntryType(entry)
      if (!cur) return
      if (cur !== 'PUSH_TO_TALK') {
        pvState.initSent = true
        try { sendAct({ act: ACT.ACT_INIT }) } catch (e2) {}
        return
      }
      if (pvApplyType('INHERIT')) {
        pvState.initSent = true
        console.info(logTag + '그룹 보이스 입력 모드를 상속(INHERIT)으로 맞췄습니다 — 평소 음성 설정을 따라 그룹으로도 말합니다')
        try { sendAct({ act: ACT.ACT_INIT }) } catch (e3) {}
      }
    }
  }

  // 마이크(음성) 설정 화면 — Plasmo Voice 모드 C 단축키(ModVoiceClient.onKeyPressed)와 같은 입구로 연다
  //   · VoiceScreens.INSTANCE.openSettings(inst) → 화면을 ScreenWrapper 로 감싸 띄우고,
  //     음성 서버에 연결되지 않았으면 모드의 '이용 불가' 안내 화면을 대신 띄운다
  function openVoiceSettings() {
    var inst = pvClient()
    var ok = false
    if (inst && McPVScreens && McPVScreens.INSTANCE && typeof McPVScreens.INSTANCE.openSettings === 'function') {
      try {
        McPVScreens.INSTANCE.openSettings(inst)
        ok = true
      } catch (e) {
        if (!pvState.warned) {
          pvState.warned = true
          console.error(logTag + '음성 설정 화면을 열지 못했습니다: ' + e)
        }
        ok = false
      }
    } else if (inst && McPVScreen) {
      // 구버전/목 환경 폴백 — 실제 2.1.17·2.2.1 에서는 위 VoiceScreens 입구를 쓴다
      try {
        mc.setScreen(new McPVScreen(inst))
        ok = true
      } catch (e2) {
        if (!pvState.warned) {
          pvState.warned = true
          console.error(logTag + '음성 설정 화면을 열지 못했습니다: ' + e2)
        }
        ok = false
      }
    }
    if (!ok) {
      st.msg = '마이크 설정을 열 수 없어요 — Plasmo Voice 모드 설치를 확인해 주세요.'
      st.msgKind = ''
      st.msgAt = Date.now()
    }
    return ok
  }

  // pv-addon-groups 의 그룹 화면(음성 설정 > Groups 탭) 열기 — 폴백 경로
  function openGroupsScreen() {
    var inst = pvClient()
    var modEntry = !!(McPVScreens && McPVScreens.INSTANCE && typeof McPVScreens.INSTANCE.openSettings === 'function')
    if (!inst || (!modEntry && !McPVScreen)) return false
    try {
      if (modEntry) McPVScreens.INSTANCE.openSettings(inst)
      else mc.setScreen(new McPVScreen(inst))
      // 모드 입구(openSettings)는 화면을 ScreenWrapper 로 감싸 띄운다 — 안쪽 GuiScreen 에서 내비게이션을 꺼낸다
      var scr = mc.screen
      var inner = scr
      try { if (scr && typeof scr.getScreen === 'function') inner = scr.getScreen() } catch (eS1) { inner = scr }
      var nav = null
      try { nav = inner.getNavigation() } catch (eN) { nav = null }
      if (!nav) return true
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
        console.error(logTag + '그룹 화면을 열지 못했습니다: ' + e)
      }
      st.msg = '그룹 보이스는 음성 설정의 Groups 탭에서 열 수 있습니다.'
      st.msgKind = ''
      st.msgAt = Date.now()
      return false
    }
  }
  var st = {
    hasGroup: false, gId: '', gName: '', gOwner: '', gOwnerName: '', gPrivate: false,
    gCount: 0, gOnline: 0, gVoice: 0, gIsOwner: false,
    addonReady: true, pvVoiceReady: false, voiceOn: true, mic: false, voiceConn: false, actInit: false,
    members: [], invites: [], sent: [], groupList: [], requests: [], online: [],
    me: '', tab: 'browse', invMode: 'online', manageMode: 'requests',
    scroll: 0, invScroll: 0, listScroll: 0, reqScroll: 0, recvScroll: 0, sentScroll: 0,
    confirm: null, msg: '', msgKind: '', msgAt: 0, loaded: false, tabAt: 0, lastState: 0,
    createPrivate: false, dirty: false, settingPrivate: false,
    pendingInvite: '', pendingInviteUuid: '', pendingInviteAt: 0,
    voiceType: '', voiceTypeAt: 0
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

  function showLocalToast(text, kind) {
    st.msg = String(text === undefined || text === null ? '' : text)
    st.msgKind = kind || ''
    st.msgAt = Date.now()
    if (kind === 'err') notifySfx('decline')
  }

  function sendAct(data, quiet) {
    try {
      mc.player.sendData(S.PACKET_ACT, data)
      return true
    } catch (e) {
      console.error(logTag + '동작 전송 실패: ' + e)
      var a = data ? String(data.act || '') : ''
      var housekeeping = (a === ACT.OPEN || a === ACT.CLOSE || a === ACT.PING || a === ACT.ACT_INIT)
      if (!quiet && !housekeeping) {
        showLocalToast('서버로 요청을 보내지 못했습니다. 잠시 뒤 다시 시도해 주세요.', 'err')
      }
      return false
    }
  }

  function requestOpen() {
    pendingOpen = true
    pendingAt = Date.now()
    try { if (global.UiLoading) global.UiLoading.show('그룹 보이스') } catch (eUL) {}
    return sendAct({ act: ACT.OPEN })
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

  function tabsFor() {
    return st.hasGroup ? S.TABS : S.TABS_NOGROUP
  }

  function validTab(id) {
    var tabs = tabsFor()
    for (var i = 0; i < tabs.length; i++) if (tabs[i].id === id) return true
    return false
  }

  function clearPendingInvite() {
    st.pendingInvite = ''
    st.pendingInviteUuid = ''
    st.pendingInviteAt = 0
  }

  function hasSentInvite(uuid, name) {
    var u = String(uuid || '')
    var n = String(name || '')
    for (var i = 0; i < st.sent.length; i++) {
      var s = st.sent[i]
      if (u && String(s.uuid) === u) return true
      if (n && String(s.name) === n) return true
    }
    return false
  }

  function applyData(d) {
    if (!d) return
    // buildState 가 실패해 토스트만 따로 보낸 경우 — 지금 화면 상태는 건드리지 않는다
    if (dNum(d, 'keepState', 0) === 1) {
      var keepMsg = dStr(d, 'msg')
      if (keepMsg) {
        st.msg = keepMsg
        st.msgKind = dStr(d, 'msgKind') || 'err'
        st.msgAt = Date.now()
        // 🔔 19번 — 바닐라 팅/베이스 대신 통일된 알림음 (서버 sfx 칸 우선)
        var keepSfx = stateSfxKey(st.msgKind, dStr(d, 'sfx'))
        if (keepSfx) notifySfx(keepSfx)
        if (st.pendingInvite) clearPendingInvite()
      }
      return
    }
    var wasGroup = st.hasGroup
    var wasAddon = st.addonReady
    st.hasGroup = dNum(d, 'hasGroup', 0) === 1
    st.gId = dStr(d, 'gId')
    st.gName = dStr(d, 'gName')
    st.gOwner = dStr(d, 'gOwner')
    st.gOwnerName = dStr(d, 'gOwnerName')
    st.gPrivate = dNum(d, 'gPrivate', 0) === 1
    st.gCount = Math.floor(dNum(d, 'gCount', 0))
    st.gOnline = Math.floor(dNum(d, 'gOnline', 0))
    st.gVoice = Math.floor(dNum(d, 'gVoice', 0))
    st.gIsOwner = dNum(d, 'gIsOwner', 0) === 1
    st.addonReady = dNum(d, 'addonReady', 0) === 1
    st.pvVoiceReady = dNum(d, 'pvVoiceReady', 0) === 1
    st.voiceOn = dNum(d, 'voiceOn', 1) !== 0
    st.mic = dNum(d, 'mic', 0) === 1
    st.voiceConn = dNum(d, 'voiceConn', 0) === 1
    st.actInit = dNum(d, 'actInit', 0) === 1
    st.me = dStr(d, 'me')
    st.members = S.decMembers(dStr(d, 'members'))
    st.invites = S.decInvites(dStr(d, 'invites'))
    st.sent = S.decSent(dStr(d, 'sent'))
    st.groupList = S.decGroups(dStr(d, 'groupList'))
    st.requests = S.decRequests(dStr(d, 'requests'))
    st.online = S.decOnline(dStr(d, 'online'))
    st.lastState = Date.now()
    st.loaded = true
    for (var i = 0; i < st.members.length; i++) {
      var m = st.members[i]
      setSkinSource(m.uuid, m.name, m.skinv, m.skinsig)
    }
    for (var j = 0; j < st.online.length; j++) {
      var o = st.online[j]
      setSkinSource(o.uuid, o.name, o.skinv, o.skinsig)
    }
    if (!st.addonReady && wasAddon) {
      st.msg = '그룹 보이스 애드온(pv-addon-groups)을 찾지 못했습니다.'
      st.msgKind = 'err'
      st.msgAt = Date.now()
    }
    if (!wasGroup && st.hasGroup) {
      // 방금 그룹에 들어갔다 — 초대 탭부터 보여 준다
      st.tab = 'invite'
      st.invMode = 'online'
      st.dirty = false
      st.settingPrivate = st.gPrivate
    }
    if (wasGroup && !st.hasGroup) {
      st.tab = 'browse'
      st.manageMode = 'requests'
      st.dirty = false
    }
    if (!validTab(st.tab)) st.tab = st.hasGroup ? 'invite' : 'browse'
    if (st.tab === 'manage' && st.manageMode !== 'requests' && st.manageMode !== 'settings') st.manageMode = 'requests'
    if (st.tab === 'invite' && st.invMode !== 'online' && st.invMode !== 'sent' && st.invMode !== 'recv') st.invMode = 'online'
    if (!st.dirty) {
      st.settingPrivate = st.gPrivate
    }
    var msgText = dStr(d, 'msg')
    if (msgText) {
      st.msg = msgText
      st.msgKind = dStr(d, 'msgKind')
      st.msgAt = Date.now()
      // 🔔 19번 — 바닐라 팅/베이스 대신 통일된 알림음 (서버 sfx 칸 우선 · 없으면 ok→accept · err→decline)
      var stSfx = stateSfxKey(st.msgKind, dStr(d, 'sfx'))
      if (stSfx) notifySfx(stSfx)
      if (st.pendingInvite) clearPendingInvite()
    } else if (st.pendingInvite && hasSentInvite(st.pendingInviteUuid, st.pendingInvite)) {
      // 응답 메시지를 놓쳐도 보낸 초대 목록에 들어왔으면 요청 완료로 본다
      clearPendingInvite()
    }
    pvApplyFromState()
    pvRefreshType(false)
  }

  function memberByUuid(u) {
    for (var i = 0; i < st.members.length; i++) if (st.members[i].uuid === u) return st.members[i]
    return null
  }

  // ══════════════════════════════════════════════════════════════
  // 4. 배치 — 1600×900 논리 캔버스를 화면에 맞춘 배율로 가운데 (RS-A · mail_glass 와 같은 방식)
  // ══════════════════════════════════════════════════════════════
  function layout(sw, sh) {
    var w = Number(sw) || GW
    var h = Number(sh) || GH
    var k = Math.min(w / GW, h / GH)
    if (!(k > 0.01)) k = 0.01
    LAY.k = k
    LAY.ox = Math.round((w - GW * k) / 2)
    LAY.oy = Math.round((h - GH * k) / 2)
    return LAY
  }

  function dockTabRect(i, isMenu) {
    return { x: DOCK_X, y: isMenu ? DOCK_MENU_Y : (DOCK_TOP_Y + i * DOCK_STEP), w: DOCK_W, h: DOCK_W }
  }

  function tabRect(i) {
    return { x: JTAB_X + i * (JTAB_W + JTAB_GAP), y: JTAB_Y, w: JTAB_W, h: JTAB_H }
  }

  function cardRect(i) {
    return { x: MCARD.x, y: MLIST_TOP + i * (MCARD.h + MCARD.gap), w: MCARD.w, h: MCARD.h }
  }

  function visibleCards() {
    return MCARD_ROWS
  }

  function panelRect() {
    return RIGHT
  }

  function footerBtnRects() {
    return { left: BTN_L, right: BTN_R }
  }

  function voiceToggleRect() {
    return VROW_TGL
  }

  function setRowRect() {
    return SROW
  }

  function confirmRects() {
    var cf = CONFIRM
    var cx = Math.round((GW - cf.w) / 2)
    var cy = Math.round((GH - cf.h) / 2)
    var okX = cx + cf.w - 28 - cf.btnW
    var cancelX = okX - 12 - cf.btnW
    var by = cy + cf.h - 24 - cf.btnH
    return {
      cx: cx, cy: cy, w: cf.w, h: cf.h,
      ok: { x: okX, y: by, w: cf.btnW, h: cf.btnH },
      cancel: { x: cancelX, y: by, w: cf.btnW, h: cf.btnH }
    }
  }

  // ══════════════════════════════════════════════════════════════
  // 5. 그리기 도구 — 유리 판 · 입력칸 · 단추 · 칩 · 점 · 스크롤 · 토글
  // ══════════════════════════════════════════════════════════════
  function drawPanel(g, r) {
    return box(g, 'panel', r.x, r.y, r.w, r.h, argb(214, 13, 15, 19), argb(46, 255, 255, 255))
  }
  function boxFocused(b) {
    if (!b) return false
    try { if (typeof b.isFocused === 'function') return !!b.isFocused() } catch (e) {}
    return false
  }
  function drawField(g, r, focused) {
    box(g, 'field', r.x, r.y, r.w, r.h, argb(200, 8, 10, 13), argb(38, 255, 255, 255))
    if (focused) boxTint(g, 'ringSel', r.x, r.y, r.w, r.h, 110 / 255, 231 / 255, 183 / 255, 0.85)
  }
  // 단추 — style: 'pri'(에메랄드) · 'red'(위험) · 'ghost'(유리) · 'off'(잠금)
  function drawBtn(g, font, r, label, style, enabled, hovered, em) {
    var key = 'btnGhost'
    if (!enabled) key = 'btnOff'
    else if (style === 'pri') key = 'btnPri'
    else if (style === 'red') key = 'btnRed'
    else key = 'btnGhost'
    box(g, key, r.x, r.y, r.w, r.h, argb(200, 18, 20, 24), argb(52, 255, 255, 255))
    if (enabled && hovered) boxTint(g, 'fillTint', r.x, r.y, r.w, r.h, 1, 1, 1, 0.07)
    var col = FAINT
    if (enabled) {
      if (style === 'pri') col = DARK_TXT
      else if (style === 'red') col = RED_SOFT
      else col = WHITE
    }
    var e = em || 12.5
    textFitC(g, font, label, r.x + r.w / 2, r.y + r.h / 2, e, r.w - 16, col, false, 0.78)
  }
  // 칩 — 고른 것 = 에메랄드 채움(어두운 글자) · 나머지 = 유리
  function drawChipStyled(g, font, r, label, on, hovered, em) {
    var key = on ? 'chipOn' : 'chipOff'
    var col = on ? DARK_TXT : (hovered ? WHITE : MUTED)
    box(g, key, r.x, r.y, r.w, r.h, argb(200, 18, 20, 24), argb(40, 255, 255, 255))
    if (!on && hovered) boxTint(g, 'fillTint', r.x, r.y, r.w, r.h, 1, 1, 1, 0.06)
    var e = em || 12
    textFitC(g, font, label, r.x + r.w / 2, r.y + r.h / 2, e, r.w - 14, col, false, 0.78)
  }
  // 작은 발광 점 (온라인 · 선택 표시)
  function glowDot(g, cx, cy, d, r, gg, b, a, glowAm) {
    if (glowAm && glowAm > 0) txGlow(g, cx, cy, d * 7, d * 7, r, gg, b, glowAm)
    var am = a === undefined ? 1 : a
    if (!boxTint(g, 'fillTint', cx - d / 2, cy - d / 2, d, d, r / 255, gg / 255, b / 255, am)) {
      fillRect(g, cx - d / 2, cy - d / 2, d, d, argb(Math.round(am * 255), Math.round(r), Math.round(gg), Math.round(b)))
    }
  }
  function plainDot(g, cx, cy, d, r, gg, b, a) {
    glowDot(g, cx, cy, d, r, gg, b, a, 0)
  }
  function drawScroll(g, x, y, w, h, scroll, maxScroll, rows, total) {
    if (!(total > rows)) return
    fillRect(g, x, y, w, h, T(255, 255, 255, 0.06))
    var thumbH = Math.max(20, Math.round(h * rows / Math.max(1, total)))
    var t = maxScroll > 0 ? (scroll / maxScroll) : 0
    var thumbY = y + Math.round((h - thumbH) * t)
    box(g, 'scroll', x, thumbY, w, thumbH, T(255, 255, 255, 0.30), null)
  }
  // 토글 — 52×26 고정 스프라이트 (26×13 논리 ×2) · 텍스처 없으면 알약 + 노브 폴백
  function drawToggle(g, x, y, on, hov, enabled) {
    var key = on ? (hov ? 'toggleOnHov' : 'toggleOn') : (hov ? 'toggleOffHov' : 'toggleOff')
    if (!txFull(g, key, x, y, TGL_W, TGL_H)) {
      if (on) box(g, 'pillOk', x, y, TGL_W, TGL_H, argb(242, 52, 211, 153), argb(140, 200, 255, 232))
      else box(g, 'pillDark', x, y, TGL_W, TGL_H, argb(220, 14, 16, 20), argb(56, 255, 255, 255))
      var kx = on ? (x + TGL_W - 20) : (x + 7)
      boxTint(g, 'fillTint', kx, y + 6, 14, 14, on ? 245 / 255 : 208 / 255, on ? 250 / 255 : 216 / 255, on ? 248 / 255 : 228 / 255, 0.92)
    }
    if (!enabled) boxTint(g, 'fillTint', x, y, TGL_W, TGL_H, 1, 1, 1, 0.04)
  }

  // ══════════════════════════════════════════════════════════════
  // 6. 창 틀 — 배경 · 창 · 브랜드 필 · 닫기 · 독 · 헤더 · 탭
  // ══════════════════════════════════════════════════════════════
  function drawGlowBackground(g) {
    if (txFull(g, 'backdrop', 0, 0, GW, GH, 1, 1, 1, 1)) return
    fillRect(g, 0, 0, GW, GH, argb(255, 11, 12, 16))
  }
  function drawWindow(g) {
    box(g, 'win9', WIN_X, WIN_Y, WIN_W, WIN_H, argb(220, 14, 15, 18), argb(51, 255, 255, 255))
    fillRect(g, RAIL_X, RAIL_Y0, 1, RAIL_Y1 - RAIL_Y0, T(255, 255, 255, 0.08))
  }
  function drawBrandPill(g, font) {
    var word = '그룹 보이스'
    var wBrand = twOf(font, 'RAKS CREATE', 14)
    var wWord = twOf(font, word, 14)
    var w = 16 + 9 + 9 + wBrand + 14 + 1 + 14 + wWord + 16
    box(g, 'brand', BRAND_X, BRAND_Y, w, BRAND_H, argb(190, 14, 16, 20), argb(77, 255, 255, 255))
    var cx = BRAND_X + 16
    var cy = BRAND_Y + 18
    txGlow(g, cx, cy, 18, 18, 52, 211, 153, 0.55)
    boxTint(g, 'fillTint', cx - 3.5, cy - 3.5, 7, 7, 110 / 255, 231 / 255, 183 / 255, 1.0)
    var tx0 = BRAND_X + 16 + 9 + 9
    textL(g, font, 'RAKS CREATE', tx0, BRAND_Y + 17.5, 14, WHITE, false)
    var dx = tx0 + wBrand + 14
    fillRect(g, Math.round(dx), BRAND_Y + 10, 1, 16, T(255, 255, 255, 0.28))
    textL(g, font, word, dx + 14, BRAND_Y + 17.5, 14, T(245, 247, 250, 0.80), false)
  }
  function drawCloseBtn(g, font, mx, my, clicks) {
    var bx = CLOSE_CX - CLOSE_R
    var by = CLOSE_CY - CLOSE_R
    var hov = hit(mx, my, bx, by, CLOSE_R * 2, CLOSE_R * 2)
    if (hov) txGlow(g, CLOSE_CX, CLOSE_CY, 56, 56, 255, 255, 255, 0.16)
    box(g, 'closeC', bx, by, CLOSE_R * 2, CLOSE_R * 2, argb(184, 14, 16, 20), argb(87, 255, 255, 255))
    txIcon(g, 'x', CLOSE_CX, CLOSE_CY, 15, T(255, 255, 255, 0.92), 1.0)
    clicks.push({ x: bx, y: by, w: CLOSE_R * 2, h: CLOSE_R * 2, kind: 'close' })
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
    if (k === 'ranking') return 'trophy'
    if (k === 'trade') return 'coins'
    if (k === 'attendance') return 'calendar'
    if (k === 'map') return 'compass'
    return 'gear'
  }
  // 왼쪽 다크 독 56×56 — 메뉴 탭만 선택 상태(강조) · 누르면 그 화면으로 이동
  function drawDock(g, font, mx, my, clicks) {
    var tabs = sideTabsNow()
    var n = tabs.length
    var i, ty
    var topIdx = 0
    for (i = 0; i < n; i++) {
      var tb = tabs[i]
      var id = String(tb.id)
      var label = String(tb.label || id)
      var isMenu = (id === 'menu')
      if (isMenu) ty = DOCK_MENU_Y
      else { ty = DOCK_TOP_Y + topIdx * DOCK_STEP; topIdx++ }
      var r = { x: DOCK_X, y: ty, w: DOCK_W, h: DOCK_W }
      var cx = r.x + DOCK_W / 2
      var hov = !isMenu && hit(mx, my, r.x, r.y, r.w, r.h)
      if (isMenu) {
        txGlow(g, cx, ty + DOCK_W / 2, 84, 84, 52, 211, 153, 0.30)
        box(g, 'dockOn', r.x, r.y, DOCK_W, DOCK_W, argb(225, 18, 52, 42), argb(184, 110, 231, 183))
        txIcon(g, dockGlyphOf(id), cx, ty + 22, 22, IC_EMERALD, 1.0)
        textC(g, font, label, cx, ty + 44, 9.6, WHITE, false)
      } else {
        box(g, 'dockOff', r.x, r.y, DOCK_W, DOCK_W, argb(12, 255, 255, 255), null)
        if (hov) boxTint(g, 'fillTint', r.x, r.y, DOCK_W, DOCK_W, 1, 1, 1, 0.05)
        txIcon(g, dockGlyphOf(id), cx, ty + 22, 21, hov ? T(255, 255, 255, 0.78) : T(255, 255, 255, 0.58), 1.0)
        textC(g, font, label, cx, ty + 44, 9.6, hov ? T(176, 184, 197, 0.95) : T(176, 184, 197, 0.80), false)
      }
      if (!isMenu) clicks.push({ x: r.x, y: r.y, w: r.w, h: r.h, kind: 'sideTab', id: id })
    }
  }
  function tabLabelOf(id) {
    var tabs = tabsFor()
    for (var i = 0; i < tabs.length; i++) if (tabs[i].id === id) return String(tabs[i].label || id)
    return ''
  }
  function tabIconOf(id) {
    if (id === 'invite') return 'invite'
    if (id === 'manage') return 'gear'
    if (id === 'browse') return 'list'
    if (id === 'voice') return 'sliders'
    return 'gear'
  }
  function tabBadgeOf(id) {
    if (id === 'invite' && st.hasGroup) return st.invites.length
    if (id === 'manage' && st.hasGroup) return st.requests.length
    return 0
  }
  function drawHeader(g, font) {
    txIcon(g, 'wave', HDR_ICON_X, HDR_CY, 24, IC_EMERALD, 1.0)
    textL(g, font, '그룹 보이스', HDR_TITLE_X, HDR_CY, HDR_TITLE_EM, WHITE, false)
    var titleW = twOf(font, '그룹 보이스', HDR_TITLE_EM)
    var subLabel = tabLabelOf(st.tab) || '그룹 보이스'
    textL(g, font, '· ' + subLabel, HDR_TITLE_X, HDR_SUB_CY, 11.5, MUTED, false)
    // 그룹 배지 — 공개 = 에메랄드 · 비공개 = 골드 · 그룹 없음 = 유리
    var bx = Math.round(HDR_TITLE_X + titleW + 16)
    var by = 99
    var bh = 24
    var badgeText = st.hasGroup ? st.gName : '그룹 없음'
    var maxBw = 1190 - bx
    if (maxBw < 96) maxBw = 96
    var bw0 = Math.max(84, Math.round(twOf(font, badgeText, 12)) + 40)
    var bw = Math.min(maxBw, bw0)
    var bkey = 'chipOff'
    var bcol = MUTED
    if (st.hasGroup) {
      if (st.gPrivate) { bkey = 'pillWarn'; bcol = WARN_TXT } else { bkey = 'pillOk'; bcol = DARK_TXT }
    }
    box(g, bkey, bx, by, bw, bh, argb(226, 18, 52, 42), argb(120, 255, 255, 255))
    if (st.hasGroup) {
      if (st.gPrivate) plainDot(g, bx + 15, by + 12, 8, 96, 64, 12, 0.95)
      else plainDot(g, bx + 15, by + 12, 8, 7, 60, 44, 0.95)
      textFitL(g, font, badgeText, bx + 25, by + 12, 12, bw - 34, bcol, false, 0.78)
    } else {
      plainDot(g, bx + 15, by + 12, 8, 150, 159, 174, 0.80)
      textFitL(g, font, badgeText, bx + 25, by + 12, 12, bw - 34, bcol, false, 0.78)
    }
    // 오른쪽 상태 칩 — 온라인/전체 · 음성 인원 / 미가입 / 애드온 없음
    var skey = 'chipOff'
    var scol = MUTED
    var stext = ''
    if (!st.addonReady) { skey = 'pillErr'; scol = RED_SOFT; stext = '애드온 없음' }
    else if (st.hasGroup) { skey = 'chipTint'; scol = WHITE; stext = '온라인 ' + st.gOnline + ' / ' + st.gCount + '명 · 음성 ' + st.gVoice + '명' }
    else { skey = 'chipOff'; scol = MUTED; stext = '미가입 · 서버 그룹 ' + st.groupList.length + '곳' }
    box(g, skey, STATUS_X, STATUS_Y, STATUS_W, STATUS_H, argb(205, 17, 19, 24), argb(46, 255, 255, 255))
    if (!st.addonReady) {
      txIcon(g, 'info', STATUS_X + 24, STATUS_Y + STATUS_H / 2, 16, IC_RED, 1.0)
      textFitC(g, font, stext, STATUS_X + 32 + (STATUS_W - 40) / 2, STATUS_Y + STATUS_H / 2, 12, STATUS_W - 50, scol, false, 0.78)
    } else {
      textFitC(g, font, stext, STATUS_X + STATUS_W / 2, STATUS_Y + STATUS_H / 2, 12, STATUS_W - 28, scol, false, 0.78)
    }
  }
  function drawTabs(g, font, mx, my, clicks) {
    var tabs = tabsFor()
    for (var i = 0; i < tabs.length; i++) {
      var t = tabs[i]
      var r = tabRect(i)
      var on = (st.tab === t.id)
      var hov = !on && hit(mx, my, r.x, r.y, r.w, r.h)
      if (on) txGlow(g, r.x + r.w / 2, r.y + r.h / 2, 170, 78, 52, 211, 153, 0.28)
      var key = on ? 'tabOn' : (hov ? 'tabHov' : 'tabOff')
      box(g, key, r.x, r.y, r.w, r.h, argb(200, 17, 19, 24), argb(41, 255, 255, 255))
      if (!on && hov) boxTint(g, 'fillTint', r.x, r.y, r.w, r.h, 1, 1, 1, 0.05)
      txIcon(g, tabIconOf(t.id), r.x + 24, r.y + r.h / 2, 18, on ? IC_DARK : (hov ? IC_WHITE : IC_MUTED), 1.0)
      var badgeN = tabBadgeOf(t.id)
      var badgeW = 0
      if (badgeN > 0) {
        var btxt = badgeN > 9 ? '9+' : String(badgeN)
        badgeW = Math.max(20, Math.round(twOf(font, btxt, 10)) + 12)
      }
      var labelMax = r.w - 46 - (badgeW > 0 ? badgeW + 4 : 0)
      textFitL(g, font, t.label, r.x + 40, r.y + r.h / 2, 13, labelMax, on ? DARK_TXT : (hov ? WHITE : MUTED), false, 0.78)
      if (badgeN > 0) {
        var bx2 = r.x + r.w - 8 - badgeW
        var by2 = r.y + 13
        box(g, 'pillErr', bx2, by2, badgeW, 18, argb(235, 60, 18, 16), argb(178, 255, 122, 112))
        textC(g, font, btagOf(badgeN), bx2 + badgeW / 2, by2 + 9, 10, WHITE, false)
      }
      clicks.push({ x: r.x, y: r.y, w: r.w, h: r.h, kind: 'tab', tab: t.id })
    }
  }
  function btagOf(n) {
    return n > 9 ? '9+' : String(n)
  }
  // 칩 줄 — 글자 폭에 맞춰 고르게, 넘치면 비율로 줄인다
  function drawChips(g, font, x, w, y0, chips, activeId, mx, my, clicks, kind) {
    var n = chips.length
    var gap = 8
    var need = []
    var total = 0
    for (var i = 0; i < n; i++) {
      var nw = Math.min(150, Math.max(64, Math.round(twOf(font, chips[i].label, 12)) + 26))
      need.push(nw)
      total += nw
    }
    total += gap * (n - 1)
    var scale = total > w ? (w - gap * (n - 1)) / (total - gap * (n - 1)) : 1
    var cx = x
    for (var j = 0; j < n; j++) {
      var cw = Math.floor(need[j] * scale)
      var cr = { x: cx, y: y0, w: cw, h: CHIP_H }
      var on = activeId === chips[j].id
      var hovC = hit(mx, my, cr.x, cr.y, cr.w, cr.h)
      drawChipStyled(g, font, cr, chips[j].label, on, hovC, 12)
      clicks.push({ x: cr.x, y: cr.y, w: cr.w, h: cr.h, kind: kind, mode: chips[j].id })
      cx += cw + gap
    }
  }
  function drawSearchField(g, font, r, hint) {
    drawField(g, r, boxFocused(searchBox))
    txIcon(g, 'search', r.x + 18, r.y + r.h / 2, 15, IC_MUTED, 1.0)
    var empty = !searchBox || String(searchBox.getValue() || '') === ''
    if (empty) textFitL(g, font, hint, r.x + 34, r.y + r.h / 2, 11.5, r.w - 42, FAINT, false, 0.78)
  }

  // ══════════════════════════════════════════════════════════════
  // 7. 창 아래줄 — 결과 알약 · 키 안내 · 확인 창
  // ══════════════════════════════════════════════════════════════
  function drawFooterBar(g, font) {
    var now = Date.now()
    var on = st.msg && (now - st.msgAt) < 4000
    if (on) {
      var tw = twOf(font, st.msg, 12.5) + 48
      if (tw > 900) tw = 900
      if (tw < 160) tw = 160
      var tx0 = Math.round(GW / 2 - tw / 2)
      var ty0 = FOOT_CY - 14
      var th = 28
      var key = st.msgKind === 'ok' ? 'pillOk' : (st.msgKind === 'err' ? 'pillErr' : 'pillDark')
      box(g, key, tx0, ty0, tw, th, argb(235, 20, 22, 27), argb(90, 255, 255, 255))
      var col = st.msgKind === 'err' ? RED_SOFT : (st.msgKind === 'ok' ? DARK_TXT : WHITE)
      textFitC(g, font, st.msg, tx0 + tw / 2, ty0 + th / 2, 12.5, tw - 28, col, false, 0.78)
      return
    }
    var hints = [['ESC', '닫기'], ['TAB', '탭 전환'], ['Enter', '적용'], ['휠', '스크롤']]
    var cur = 24
    var i
    var dw0 = twOf(font, '·', 13)
    for (i = 0; i < hints.length; i++) {
      if (i > 0) {
        textL(g, font, '·', cur, FOOT_CY - 1, 13, FAINT, false)
        cur += dw0 + 10
      }
      var kw = twOf(font, hints[i][0], 10.5) + 18
      if (cur + kw > GW - 24) break
      box(g, 'chipOff', cur, FOOT_CY - 11, kw, 22, argb(31, 255, 255, 255), argb(61, 255, 255, 255))
      textC(g, font, hints[i][0], cur + kw / 2, FOOT_CY - 0.5, 10.5, WHITE, false)
      cur += kw + 8
      var wT = textFitL(g, font, hints[i][1], cur, FOOT_CY - 1, 12.5, GW - 24 - cur, MUTED, false, 0.80)
      cur += (wT || twOf(font, hints[i][1], 12.5)) + 14
    }
  }
  function drawConfirm(g, font, mx, my, clicks) {
    if (!st.confirm) return
    var layer = beginTopLayer(g, 400)
    try {
      fillRect(g, 0, 0, GW, GH, C.dim)
      var r = confirmRects()
      box(g, 'win9', r.cx, r.cy, r.w, r.h, argb(238, 14, 15, 18), argb(70, 255, 255, 255))
      textFitL(g, font, st.confirm.title, r.cx + 28, r.cy + 36, 19, r.w - 56, WHITE, false, 0.78)
      hairline(g, r.cx + 28, r.cy + 60, r.w - 56, 0.10)
      var lines = String(st.confirm.body || '').split('\n')
      for (var i = 0; i < lines.length && i < 3; i++) {
        textFitL(g, font, lines[i], r.cx + 28, r.cy + 88 + i * 24, 12.5, r.w - 56, SOFT, false, 0.80)
      }
      drawBtn(g, font, r.cancel, '취소', 'ghost', true, hit(mx, my, r.cancel.x, r.cancel.y, r.cancel.w, r.cancel.h), 13)
      drawBtn(g, font, r.ok, st.confirm.ok || '확인', 'red', true, hit(mx, my, r.ok.x, r.ok.y, r.ok.w, r.ok.h), 13)
      clicks.push({ x: r.cancel.x, y: r.cancel.y, w: r.cancel.w, h: r.cancel.h, kind: 'confirmCancel' })
      clicks.push({ x: r.ok.x, y: r.ok.y, w: r.ok.w, h: r.ok.h, kind: 'confirmOk' })
    } finally {
      endTopLayer(g, layer)
    }
  }

  // ══════════════════════════════════════════════════════════════
  // 8. 그리기 — 그룹원 카드 (왼쪽 목록 · 그룹에 속했을 때)
  // ══════════════════════════════════════════════════════════════
  function memberVoiceText(m) {
    if (!m.online) return '오프라인'
    if (!m.voiceConn) return '음성 채팅 꺼짐'
    if (m.mic) return '보이스 연결됨 · 마이크 음소거'
    return '보이스 연결됨 · 마이크 켜짐'
  }

  function memberVoiceCol(m) {
    if (!m.online) return FAINT
    if (!m.voiceConn) return FAINT
    if (m.mic) return GOLD_HI
    return EMERALD_HI
  }

  function memberPosText(m) {
    if (!m.online) return '위치 비공개 (오프라인)'
    if (m.uuid === st.me) return 'X: ' + S.fmtInt(m.x) + ', Z: ' + S.fmtInt(m.z)
    if (String(m.dim) && String(m.dim) !== myDim()) return '다른 차원'
    var mp = myPos()
    var d = mp.ok ? S.distText(m.x - mp.x, m.z - mp.z) : ''
    return 'X: ' + S.fmtInt(m.x) + ', Z: ' + S.fmtInt(m.z) + (d ? ' · ' + d : '')
  }

  function drawCard(g, font, m, r, mx, my, clicks, index) {
    var hov = hit(mx, my, r.x, r.y, r.w, r.h)
    var isLead = !!m.owner
    var key = isLead ? 'cardLead' : (hov ? 'cardHov' : 'cardNormal')
    box(g, key, r.x, r.y, r.w, r.h, argb(205, 17, 19, 24), argb(36, 255, 255, 255))
    if (!isLead && hov) boxTint(g, 'fillTint', r.x, r.y, r.w, r.h, 240 / 255, 200 / 255, 120 / 255, 0.05)

    // 초상화 64 + Lv 칩
    var fx = r.x + 14
    var fy = r.y + 12
    drawPortrait(g, font, m, fx, fy, 64)
    var lvText = m.lv > 0 ? ('Lv.' + m.lv) : 'Lv.-'
    var lvW = Math.max(48, Math.round(twOf(font, lvText, 10.5)) + 16)
    var lvX = fx + Math.round((64 - lvW) / 2)
    var lvY = r.y + 82
    box(g, 'pillDark', lvX, lvY, lvW, 20, argb(225, 10, 12, 16), argb(46, 255, 255, 255))
    textC(g, font, lvText, lvX + lvW / 2, lvY + 10, 10.5, WHITE, false)

    // 이름 + 역할/음소거 배지
    var nameX = r.x + 92
    var rankText = isLead ? '그룹장' : '멤버'
    var micOn = !!(m.mic && m.online && m.voiceConn)
    var rankW = Math.round(twOf(font, rankText, 11)) + (isLead ? 28 : 16)
    var micW = micOn ? (Math.round(twOf(font, '음소거', 11)) + 16) : 0
    var iconsW = 58
    var nameMax = r.w - 92 - iconsW - rankW - 8 - (micOn ? micW + 6 : 0)
    if (nameMax < 44) nameMax = 44
    var nameW = textFitL(g, font, m.name, nameX, r.y + 24, 16, nameMax, WHITE, false, 0.80)
    var badgeX = nameX + (nameW || twOf(font, m.name, 16)) + 8
    var badgeY = r.y + 13
    box(g, isLead ? 'pillOk' : 'chipOff', badgeX, badgeY, rankW, 22, argb(226, 18, 52, 42), argb(120, 255, 255, 255))
    if (isLead) {
      plainDot(g, badgeX + 12, badgeY + 11, 8, 7, 60, 44, 0.95)
      textL(g, font, rankText, badgeX + 20, badgeY + 11, 11, DARK_TXT, false)
    } else {
      textL(g, font, rankText, badgeX + 8, badgeY + 11, 11, MUTED, false)
    }
    if (micOn) {
      var mx2 = badgeX + rankW + 6
      box(g, 'pillWarn', mx2, badgeY, micW, 22, argb(242, 240, 200, 120), argb(166, 255, 228, 165))
      textL(g, font, '음소거', mx2 + 8, badgeY + 11, 11, WARN_TXT, false)
    }

    // 오른쪽 위 — 온라인 점 · 그룹장 왕관 / 내 마이크 상태 아이콘
    var dotX = r.x + r.w - 20
    var dotY = r.y + 24
    if (m.online) glowDot(g, dotX, dotY, 8, 110, 231, 183, 1, 0.35)
    else plainDot(g, dotX, dotY, 8, 150, 159, 174, 0.70)
    var icX = r.x + r.w - 46
    if (isLead) txIcon(g, 'crown', icX, dotY, 18, IC_GOLD, 1.0)
    else if (m.online && m.voiceConn) txIcon(g, 'mic', icX, dotY, 18, m.mic ? IC_GOLD : IC_EMERALD, 1.0)
    else txIcon(g, 'speakerOff', icX, dotY, 18, IC_FAINT, 1.0)

    // 체력 바 + 퍼센트 + 수치
    var barX = nameX
    var barY = r.y + 42
    var barW = 220
    var barH = 10
    var pct = S.hpPercent(m.hp, m.maxHp)
    boxTint(g, 'fillTint', barX, barY, barW, barH, 1, 1, 1, 0.10)
    if (m.online && pct > 0) {
      var fw = Math.max(6, Math.round(barW * pct / 100))
      if (pct > 55) boxTint(g, 'fillTint', barX, barY, fw, barH, 52 / 255, 211 / 255, 153 / 255, 0.95)
      else if (pct > 25) boxTint(g, 'fillTint', barX, barY, fw, barH, 240 / 255, 200 / 255, 120 / 255, 0.95)
      else boxTint(g, 'fillTint', barX, barY, fw, barH, 255 / 255, 122 / 255, 112 / 255, 0.95)
    }
    textL(g, font, pct + '%', barX + barW + 10, r.y + 47, 11.5, m.online ? WHITE : FAINT, false)
    var hpText = m.online ? (S.fmtInt(m.hp) + ' / ' + S.fmtInt(m.maxHp) + ' HP') : '오프라인'
    textFitL(g, font, hpText, barX + barW + 54, r.y + 47, 10.5, 120, SOFT, false, 0.80)

    // 보이스 상태 · 좌표
    textFitL(g, font, memberVoiceText(m), nameX, r.y + 72, 12, 330, memberVoiceCol(m), false, 0.80)
    textFitL(g, font, memberPosText(m), nameX, r.y + 94, 11, 360, FAINT, false, 0.80)

    // 그룹장용 [위임] [추방] — 그룹장 카드가 아닌 사람에게
    if (st.gIsOwner && !isLead) {
      var bw = 66
      var bh = 28
      var by2 = r.y + 84
      var kickX = r.x + r.w - 14 - bw
      var swapX = kickX - 6 - bw
      var swapR = { x: swapX, y: by2, w: bw, h: bh }
      var kickR = { x: kickX, y: by2, w: bw, h: bh }
      drawBtn(g, font, swapR, '위임', 'ghost', true, hit(mx, my, swapX, by2, bw, bh), 11.5)
      drawBtn(g, font, kickR, '추방', 'red', true, hit(mx, my, kickX, by2, bw, bh), 11.5)
      clicks.push({ x: swapX, y: by2, w: bw, h: bh, kind: 'transfer', name: m.name, uuid: m.uuid })
      clicks.push({ x: kickX, y: by2, w: bw, h: bh, kind: 'kick', name: m.name, uuid: m.uuid })
    }
  }

  // 빈 자리 — 그룹원 초대하기 (누르면 초대 탭으로)
  function drawEmptyCard(g, font, r, mx, my, clicks) {
    var hov = hit(mx, my, r.x, r.y, r.w, r.h)
    box(g, 'glassSoft', r.x, r.y, r.w, r.h, argb(14, 255, 255, 255), argb(26, 255, 255, 255))
    if (hov) boxTint(g, 'fillTint', r.x + 2, r.y + 2, r.w - 4, r.h - 4, 1, 1, 1, 0.05)
    txIcon(g, 'plus', r.x + r.w / 2, r.y + r.h / 2 - 16, 22, hov ? IC_EMERALD : IC_MUTED, 1.0)
    textC(g, font, '그룹원 초대하기', r.x + r.w / 2, r.y + r.h / 2 + 16, 13, hov ? EMERALD_HI : MUTED, false)
    clicks.push({ x: r.x, y: r.y, w: r.w, h: r.h, kind: 'tab', tab: 'invite' })
  }

  function drawMembers(g, font, mx, my, clicks) {
    drawPanel(g, MLIST)
    textL(g, font, '그룹원', 184, MLIST_HEAD_CY, 12.5, SOFT, false)
    var headRight = '온라인 ' + st.gOnline + ' / ' + st.gCount + '명'
    textFitR(g, font, headRight, 852, MLIST_HEAD_CY, 12, 220, st.gOnline > 0 ? EMERALD_HI : FAINT, false, 0.80)
    hairline(g, 184, MLIST_DIV_Y, 668, 0.08)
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
    for (var e = count; e < vis; e++) {
      drawEmptyCard(g, font, cardRect(e), mx, my, clicks)
    }
    drawScroll(g, MLIST_SCROLL.x, MLIST_SCROLL.y, MLIST_SCROLL.w, MLIST_SCROLL.h, st.scroll, maxScroll, vis, total)
    var foot = '그룹원 ' + st.gCount + '명 · 온라인 ' + st.gOnline + '명' +
      (st.requests.length > 0 ? ' · 신청 ' + st.requests.length + '건' : '')
    textFitL(g, font, foot, 182, MLIST_FOOT_CY, 10.5, maxScroll > 0 ? 620 : 670, MUTED, false, 0.80)
    if (maxScroll > 0) textFitR(g, font, '휠: 스크롤', 852, MLIST_FOOT_CY, 10, 96, FAINT, false, 0.80)
  }

  // ══════════════════════════════════════════════════════════════
  // 9. 그리기 — 오른쪽 탭 (초대하기 · 그룹 관리 · 그룹 목록 · 보이스)
  // ══════════════════════════════════════════════════════════════
  function drawEmptyMsg(g, font, title, hint, cy, col) {
    textFitC(g, font, title, PX + PW / 2, cy, 13, PW - 60, SOFT, false, 0.80)
    textFitC(g, font, hint, PX + PW / 2, cy + 24, 11, PW - 60, FAINT, false, 0.80)
    if (col) textFitC(g, font, col, PX + PW / 2, cy + 48, 11, PW - 60, EMERALD_HI, false, 0.80)
  }

  function drawInviteRow(g, font, p2, ry, mx, my, clicks) {
    var x = PX
    var w = ROW_W
    var h = 38
    var hov = hit(mx, my, x, ry, w, h)
    box(g, hov ? 'rowHov' : 'rowNormal', x, ry, w, h, argb(180, 17, 19, 24), argb(28, 255, 255, 255))
    if (hov) boxTint(g, 'fillTint', x, ry, w, h, 1, 1, 1, 0.04)
    drawPortrait(g, font, p2, x + 6, ry + 5, 28)
    var br = { x: x + w - 10 - 84, y: ry + 5, w: 84, h: 28 }
    var textMax = br.x - (x + 42) - 8
    textFitL(g, font, p2.name, x + 42, ry + 13, 13, textMax, WHITE, false, 0.80)
    textFitL(g, font, p2.lv > 0 ? ('Lv.' + p2.lv) : '생활 기록 없음', x + 42, ry + 27, 10.5, textMax, FAINT, false, 0.80)
    var hovB = hit(mx, my, br.x, br.y, br.w, br.h)
    var wasSent = false
    for (var s2 = 0; s2 < st.sent.length; s2++) {
      if (String(st.sent[s2].uuid) === String(p2.uuid)) wasSent = true
    }
    var isPending = (st.pendingInvite && String(st.pendingInvite) === String(p2.name))
    if (isPending) {
      drawBtn(g, font, br, '초대 중…', 'ghost', false, false, 11.5)
    } else if (wasSent) {
      drawBtn(g, font, br, '초대함', 'ghost', false, false, 11.5)
    } else if (p2.canInvite) {
      drawBtn(g, font, br, '초대', 'pri', true, hovB, 11.5)
      clicks.push({ x: br.x, y: br.y, w: br.w, h: br.h, kind: 'invite', name: p2.name, uuid: p2.uuid })
    } else {
      drawBtn(g, font, br, '그룹 있음', 'ghost', false, false, 11.5)
    }
  }

  function drawSentRow(g, font, inv, ry, mx, my, clicks) {
    var x = PX
    var w = ROW_W
    var h = 38
    var hov = hit(mx, my, x, ry, w, h)
    box(g, hov ? 'rowHov' : 'rowNormal', x, ry, w, h, argb(180, 17, 19, 24), argb(28, 255, 255, 255))
    if (hov) boxTint(g, 'fillTint', x, ry, w, h, 1, 1, 1, 0.04)
    var br = { x: x + w - 10 - 64, y: ry + 5, w: 64, h: 28 }
    var textMax = br.x - (x + 16) - 8
    textFitL(g, font, inv.name, x + 16, ry + 13, 13, textMax, WHITE, false, 0.80)
    textFitL(g, font, '수락을 기다리는 중', x + 16, ry + 27, 10.5, textMax, FAINT, false, 0.80)
    drawBtn(g, font, br, '취소', 'red', true, hit(mx, my, br.x, br.y, br.w, br.h), 11.5)
    clicks.push({ x: br.x, y: br.y, w: br.w, h: br.h, kind: 'cancelInvite', id: inv.uuid, uuid: inv.uuid, name: inv.name })
  }

  function drawRecvRow(g, font, inv, ry, mx, my, clicks) {
    var x = PX
    var w = ROW_W
    var h = 40
    var hov = hit(mx, my, x, ry, w, h)
    box(g, hov ? 'rowHov' : 'rowNormal', x, ry, w, h, argb(180, 17, 19, 24), argb(28, 255, 255, 255))
    if (hov) boxTint(g, 'fillTint', x, ry, w, h, 1, 1, 1, 0.04)
    txIcon(g, inv.isPrivate ? 'lock' : 'unlock', x + 18, ry + 20, 16, inv.isPrivate ? IC_GOLD : IC_EMERALD, 1.0)
    var acc = { x: x + w - 10 - 58 - 6 - 68, y: ry + 6, w: 68, h: 28 }
    var dec = { x: x + w - 10 - 58, y: ry + 6, w: 58, h: 28 }
    var textMax = acc.x - (x + 36) - 8
    textFitL(g, font, inv.name, x + 36, ry + 13, 13, textMax, WHITE, false, 0.80)
    textFitL(g, font, inv.sub, x + 36, ry + 27, 10.5, textMax, SOFT, false, 0.80)
    drawBtn(g, font, acc, '수락', 'pri', true, hit(mx, my, acc.x, acc.y, acc.w, acc.h), 11.5)
    drawBtn(g, font, dec, '거절', 'ghost', true, hit(mx, my, dec.x, dec.y, dec.w, dec.h), 11.5)
    clicks.push({ x: acc.x, y: acc.y, w: acc.w, h: acc.h, kind: 'accept', id: inv.id })
    clicks.push({ x: dec.x, y: dec.y, w: dec.w, h: dec.h, kind: 'decline', id: inv.id })
  }

  function drawTabInvite(g, font, mx, my, clicks) {
    drawPanel(g, RIGHT)
    var chips = [
      { id: 'online', label: '접속자' },
      { id: 'sent', label: '보낸 초대' + (st.sent.length ? ' ' + st.sent.length : '') },
      { id: 'recv', label: '받은 초대' + (st.invites.length ? ' ' + st.invites.length : '') }
    ]
    drawChips(g, font, PX, PW, CHIP_Y, chips, st.invMode, mx, my, clicks, 'invMode')

    if (st.invMode === 'sent') {
      var sentList = []
      for (var si = 0; si < st.sent.length; si++) {
        sentList.push({ uuid: st.sent[si].uuid, name: st.sent[si].name })
      }
      if (!sentList.length) {
        drawEmptyMsg(g, font, '보낸 초대가 없습니다', '접속자 목록에서 그룹원을 초대해 보세요', 450, '')
        return
      }
      textFitL(g, font, '보낸 초대 ' + sentList.length + '건', PX, 304, 11, 300, FAINT, false, 0.80)
      var maxS = Math.max(0, sentList.length - INV_SENT_ROWS)
      if (st.recvScroll > maxS) st.recvScroll = maxS
      if (st.recvScroll < 0) st.recvScroll = 0
      var cntS = Math.min(INV_SENT_ROWS, sentList.length - st.recvScroll)
      for (var jS = 0; jS < cntS; jS++) {
        drawSentRow(g, font, sentList[st.recvScroll + jS], INV_SENT_TOP + jS * INV_SENT_ROW_H, mx, my, clicks)
      }
      drawScroll(g, PSCROLL_X, INV_SENT_TOP, 4, 364, st.recvScroll, maxS, INV_SENT_ROWS, sentList.length)
      return
    }
    if (st.invMode === 'recv') {
      var recvList = []
      for (var ri = 0; ri < st.invites.length; ri++) {
        var inv = st.invites[ri]
        recvList.push({
          id: inv.id, name: inv.name, isPrivate: inv.isPrivate,
          sub: inv.inviter + '님 초대' + (inv.count > 0 ? ' · ' + inv.count + '명' : '')
        })
      }
      if (!recvList.length) {
        drawEmptyMsg(g, font, '받은 초대가 없습니다', '초대되면 채팅에 [수락] 단추가 뜹니다', 450, '')
        return
      }
      var maxR = Math.max(0, recvList.length - INV_RECV_ROWS)
      if (st.recvScroll > maxR) st.recvScroll = maxR
      if (st.recvScroll < 0) st.recvScroll = 0
      var cntR = Math.min(INV_RECV_ROWS, recvList.length - st.recvScroll)
      for (var jR = 0; jR < cntR; jR++) {
        drawRecvRow(g, font, recvList[st.recvScroll + jR], INV_RECV_TOP + jR * INV_RECV_ROW_H, mx, my, clicks)
      }
      drawScroll(g, PSCROLL_X, INV_RECV_TOP, 4, 386, st.recvScroll, maxR, INV_RECV_ROWS, recvList.length)
      return
    }

    // 접속자 — 검색 + 목록
    drawSearchField(g, font, INV_SEARCH, '플레이어 검색')
    drawBtn(g, font, INV_REFRESH, '새로고침', 'ghost', true, hit(mx, my, INV_REFRESH.x, INV_REFRESH.y, INV_REFRESH.w, INV_REFRESH.h), 11)
    clicks.push({ x: INV_REFRESH.x, y: INV_REFRESH.y, w: INV_REFRESH.w, h: INV_REFRESH.h, kind: 'refresh' })

    var q = searchBox ? String(searchBox.getValue() || '').toLowerCase().trim() : ''
    var list = []
    for (var i2 = 0; i2 < st.online.length; i2++) {
      var o = st.online[i2]
      if (q && String(o.name).toLowerCase().indexOf(q) < 0) continue
      list.push(o)
    }
    if (!list.length) {
      drawEmptyMsg(g, font, st.online.length ? '검색 결과가 없습니다' : '초대할 접속자가 없습니다', st.online.length ? '검색어를 바꿔 보세요' : '같이 접속한 플레이어가 있으면 여기 보입니다', 450, '')
      return
    }
    var maxScroll = Math.max(0, list.length - INV_ONLINE_ROWS)
    if (st.invScroll > maxScroll) st.invScroll = maxScroll
    if (st.invScroll < 0) st.invScroll = 0
    for (var j = 0; j < Math.min(INV_ONLINE_ROWS, list.length - st.invScroll); j++) {
      drawInviteRow(g, font, list[st.invScroll + j], INV_ONLINE_TOP + j * INV_ONLINE_ROW_H, mx, my, clicks)
    }
    drawScroll(g, PSCROLL_X, INV_ONLINE_TOP, 4, 350, st.invScroll, maxScroll, INV_ONLINE_ROWS, list.length)
  }

  // ── 그룹 관리 탭 (가입 신청 / 그룹 설정) ──────────────────────
  function drawReqRow(g, font, rq, ry, mx, my, clicks) {
    var x = PX
    var w = ROW_W
    var h = 40
    var hov = hit(mx, my, x, ry, w, h)
    box(g, hov ? 'rowHov' : 'rowNormal', x, ry, w, h, argb(180, 17, 19, 24), argb(28, 255, 255, 255))
    if (hov) boxTint(g, 'fillTint', x, ry, w, h, 1, 1, 1, 0.04)
    drawPortrait(g, font, { uuid: rq.uuid, name: rq.name, online: true, speaking: false }, x + 6, ry + 6, 28)
    var acc = { x: x + w - 10 - 58 - 6 - 68, y: ry + 6, w: 68, h: 28 }
    var dec = { x: x + w - 10 - 58, y: ry + 6, w: 58, h: 28 }
    var textMax = acc.x - (x + 42) - 8
    textFitL(g, font, rq.name, x + 42, ry + 13, 13, textMax, WHITE, false, 0.80)
    textFitL(g, font, rq.lv > 0 ? ('Lv.' + rq.lv) : '생활 기록 없음', x + 42, ry + 27, 10.5, textMax, FAINT, false, 0.80)
    drawBtn(g, font, acc, '수락', 'pri', true, hit(mx, my, acc.x, acc.y, acc.w, acc.h), 11.5)
    drawBtn(g, font, dec, '거절', 'ghost', true, hit(mx, my, dec.x, dec.y, dec.w, dec.h), 11.5)
    clicks.push({ x: acc.x, y: acc.y, w: acc.w, h: acc.h, kind: 'reqAccept', uuid: rq.uuid })
    clicks.push({ x: dec.x, y: dec.y, w: dec.w, h: dec.h, kind: 'reqDecline', uuid: rq.uuid })
  }

  function drawTabManage(g, font, mx, my, clicks) {
    drawPanel(g, RIGHT)
    var chips = [
      { id: 'requests', label: '가입 신청' + (st.requests.length ? ' ' + st.requests.length : '') },
      { id: 'settings', label: '그룹 설정' }
    ]
    drawChips(g, font, PX, PW, CHIP_Y, chips, st.manageMode, mx, my, clicks, 'manageMode')

    if (st.manageMode === 'settings') {
      // 그룹 이름
      var canEdit = st.gIsOwner
      textL(g, font, '그룹 이름', PX, 316, 12.5, SOFT, false)
      textR(g, font, S.NAME_MIN + '~' + S.NAME_MAX + '자', PR, 316, 10.5, FAINT, false)
      drawField(g, MAN_FIELD, boxFocused(nameBox))
      if ((!nameBox || String(nameBox.getValue() || '') === '')) {
        textFitL(g, font, '그룹 이름', MAN_FIELD.x + 12, MAN_FIELD.y + MAN_FIELD.h / 2, 11.5, MAN_FIELD.w - 24, FAINT, false, 0.80)
      }
      drawBtn(g, font, MAN_SAVE, '적용', canEdit ? 'pri' : 'ghost', canEdit, canEdit && hit(mx, my, MAN_SAVE.x, MAN_SAVE.y, MAN_SAVE.w, MAN_SAVE.h), 12.5)
      if (canEdit) clicks.push({ x: MAN_SAVE.x, y: MAN_SAVE.y, w: MAN_SAVE.w, h: MAN_SAVE.h, kind: 'settingsSave' })
      if (!canEdit) textFitL(g, font, '그룹장만 바꿀 수 있습니다', PX, 378, 10.5, 420, FAINT, false, 0.80)
      else textFitL(g, font, 'Plasmo Voice 그룹 이름', PX, 378, 10.5, 420, FAINT, false, 0.80)
      hairline(g, PX, 392, PW, 0.08)

      // 비공개 그룹 토글
      textL(g, font, '비공개 그룹', PX, 412, 13, WHITE, false)
      var pvText = st.settingPrivate ? '신청 후 수락' : '누구나 바로 가입'
      textFitR(g, font, pvText, MAN_TGL.x - 12, 412, 11.5, 360, st.settingPrivate ? GOLD_HI : MUTED, false, 0.80)
      var pvHov = canEdit && hit(mx, my, MAN_TGL.x - 4, MAN_TGL.y - 4, TGL_W + 8, TGL_H + 8)
      drawToggle(g, MAN_TGL.x, MAN_TGL.y, st.settingPrivate, pvHov, canEdit)
      if (canEdit) {
        clicks.push({ x: MAN_TGL.x - 4, y: MAN_TGL.y - 4, w: TGL_W + 8, h: TGL_H + 8, kind: 'privateToggle' })
        clicks.push({ x: PX, y: MAN_TGL.y - 2, w: MAN_TGL.x - 10 - PX, h: TGL_H + 10, kind: 'privateToggle' })
      }
      textFitL(g, font, st.settingPrivate ? '켜면 가입 신청을 받아 수락합니다' : '끄면 누구나 바로 가입합니다', PX, 438, 10.5, PW, FAINT, false, 0.80)
      hairline(g, PX, 454, PW, 0.08)
      textFitL(g, font, 'Plasmo Voice 그룹과 연동됩니다', PX, 474, 11, PW, FAINT, false, 0.80)
      textFitL(g, font, '거리·차원 상관없이 그룹원에게 들립니다', PX, 496, 11, PW, FAINT, false, 0.80)
      return
    }

    // 가입 신청
    if (!st.requests.length) {
      drawEmptyMsg(g, font, '들어온 가입 신청이 없습니다', '비공개 그룹에 들어온 신청이 여기 보입니다', 430,
        st.gPrivate ? '지금은 비공개 그룹입니다' : '지금은 공개 그룹 — 누구나 바로 가입')
      return
    }
    textFitL(g, font, '가입 신청 ' + st.requests.length + '건 · 그룹원이 처리합니다', PX, 304, 11, PW, SOFT, false, 0.80)
    var maxScroll = Math.max(0, st.requests.length - MAN_REQ_ROWS)
    if (st.reqScroll > maxScroll) st.reqScroll = maxScroll
    if (st.reqScroll < 0) st.reqScroll = 0
    var count = Math.min(MAN_REQ_ROWS, st.requests.length - st.reqScroll)
    for (var j = 0; j < count; j++) {
      drawReqRow(g, font, st.requests[st.reqScroll + j], MAN_REQ_TOP + j * MAN_REQ_ROW_H, mx, my, clicks)
    }
    drawScroll(g, PSCROLL_X, MAN_REQ_TOP, 4, 370, st.reqScroll, maxScroll, MAN_REQ_ROWS, st.requests.length)
  }

  // ── 그룹 목록 탭 (그룹 있음 · 없음 공용) ──────────────────────
  function groupRowButton(pt) {
    if (pt.status === 'member') return { text: '내 그룹', enabled: false, style: 'ghost', act: '' }
    if (st.hasGroup) return { text: '그룹 있음', enabled: false, style: 'ghost', act: '' }
    if (pt.status === 'invited') return { text: '초대 수락', enabled: true, style: 'pri', act: 'accept' }
    if (pt.status === 'requested') return { text: '신청됨', enabled: false, style: 'ghost', act: '' }
    if (pt.isPrivate) return { text: '가입 신청', enabled: true, style: 'pri', act: 'joinReq' }
    return { text: '바로 가입', enabled: true, style: 'pri', act: 'join' }
  }

  function drawGroupRow(g, font, pt, x, y, w, h, mx, my, clicks) {
    var hov = hit(mx, my, x, y, w, h)
    box(g, hov ? 'rowHov' : 'rowNormal', x, y, w, h, argb(180, 17, 19, 24), argb(28, 255, 255, 255))
    if (hov) boxTint(g, 'fillTint', x, y, w, h, 1, 1, 1, 0.04)
    txIcon(g, pt.isPrivate ? 'lock' : 'unlock', x + 20, y + 32, 18, pt.isPrivate ? IC_GOLD : IC_EMERALD, 1.0)

    var br = groupRowButton(pt)
    var btn = { x: x + w - 10 - 96, y: y + 17, w: 96, h: 30 }

    // 1줄 — 그룹 이름 (왼쪽) · 온라인/전체 인원 (오른쪽 · 단추 앞까지)
    var countText = '온라인 ' + pt.online + '/' + pt.count
    var countW = twOf(font, countText, 11)
    var nameMax = btn.x - (x + 38) - countW - 16
    if (nameMax < 40) nameMax = 40
    textFitL(g, font, pt.name, x + 38, y + 20, 14, nameMax, WHITE, false, 0.80)
    textR(g, font, countText, btn.x - 10, y + 20, 11, pt.online > 0 ? EMERALD_HI : FAINT, false)

    // 2줄 — 공개 범위 · 그룹장 · 오른쪽 단추
    var sub = (pt.isPrivate ? '비공개 · ' : '공개 · ') + '그룹장 ' + pt.owner
    var subMax = btn.x - (x + 38) - 8
    if (subMax < 40) subMax = 40
    textFitL(g, font, sub, x + 38, y + 44, 11, subMax, pt.isPrivate ? SOFT : EMERALD_HI, false, 0.80)

    var hovB = br.enabled && hit(mx, my, btn.x, btn.y, btn.w, btn.h)
    drawBtn(g, font, btn, br.text, br.enabled ? br.style : 'ghost', br.enabled, hovB, 11.5)
    if (br.enabled) clicks.push({ x: btn.x, y: btn.y, w: btn.w, h: btn.h, kind: br.act, id: pt.short })
  }

  function drawGroupList(g, font, mx, my, clicks) {
    drawPanel(g, RIGHT)
    textFitL(g, font, '서버 그룹 목록', PX, 276, 12.5, 400, SOFT, false, 0.80)
    if (st.groupList.length) textR(g, font, st.groupList.length + '곳', PR, 276, 12, EMERALD_HI, false)
    hairline(g, PX, BROWSE_DIV_Y, PW, 0.08)
    if (!st.groupList.length) {
      drawEmptyMsg(g, font, '아직 만들어진 그룹이 없습니다', '첫 그룹을 만들어 보세요', 446, '')
      return
    }
    var maxScroll = Math.max(0, st.groupList.length - BROWSE_ROWS)
    if (st.listScroll > maxScroll) st.listScroll = maxScroll
    if (st.listScroll < 0) st.listScroll = 0
    var count = Math.min(BROWSE_ROWS, st.groupList.length - st.listScroll)
    for (var i = 0; i < count; i++) {
      var pt = st.groupList[st.listScroll + i]
      drawGroupRow(g, font, pt, PX, BROWSE_TOP + i * BROWSE_ROW_STEP, ROW_W, BROWSE_ROW_H, mx, my, clicks)
    }
    drawScroll(g, PSCROLL_X, BROWSE_TOP, 4, BROWSE_ROWS * BROWSE_ROW_STEP - 6, st.listScroll, maxScroll, BROWSE_ROWS, st.groupList.length)
  }

  // ── 보이스 탭 ────────────────────────────────────────────────
  function voiceTypeLabel() {
    var label = S.modeLabel ? S.modeLabel(st.voiceType) : ''
    return label || '—'
  }

  function shortModeDesc(id) {
    if (id === 'INHERIT') return '평소 음성 설정을 따라 그룹으로 말합니다'
    if (id === 'VOICE') return '목소리가 감지되면 그룹으로 말합니다'
    if (id === 'PUSH_TO_TALK') return '정해 둔 키를 누르는 동안 그룹으로 말합니다'
    return '음성 서버에 연결되면 입력 모드를 볼 수 있습니다'
  }

  function drawTabVoice(g, font, mx, my, clicks) {
    drawPanel(g, RIGHT)

    // 그룹 보이스 토글
    var canToggle = st.hasGroup && st.addonReady
    textL(g, font, '그룹 보이스', PX, 278, 14, WHITE, false)
    var vText = !st.addonReady ? '애드온 없음' : (!st.hasGroup ? '그룹 없음' : (st.voiceOn ? '켜짐' : '꺼짐'))
    var vCol = !st.addonReady ? RED : (!st.hasGroup ? FAINT : (st.voiceOn ? EMERALD_HI : FAINT))
    textFitR(g, font, vText, VCE_TGL.x - 12, 278, 12, 200, vCol, false, 0.80)
    var vHov = canToggle && hit(mx, my, VCE_TGL.x - 4, VCE_TGL.y - 4, TGL_W + 8, TGL_H + 8)
    drawToggle(g, VCE_TGL.x, VCE_TGL.y, st.voiceOn && canToggle, vHov, canToggle)
    if (canToggle) clicks.push({ x: VCE_TGL.x - 4, y: VCE_TGL.y - 4, w: TGL_W + 8, h: TGL_H + 8, kind: 'voice' })
    hairline(g, PX, 296, PW, 0.08)

    // 내 보이스 상태
    textL(g, font, '내 보이스', PX, 318, 13, WHITE, false)
    var mText = !st.pvVoiceReady ? 'Plasmo Voice 없음' : (st.voiceConn ? (st.mic ? '연결됨 · 마이크 음소거' : '연결됨 · 마이크 켜짐') : '음성 채팅 꺼짐')
    var mCol = !st.pvVoiceReady ? FAINT : (st.voiceConn ? (st.mic ? GOLD_HI : EMERALD_HI) : FAINT)
    textFitR(g, font, mText, PR, 318, 12, 380, mCol, false, 0.80)

    // 입력 모드
    textL(g, font, '입력 모드', PX, 344, 13, WHITE, false)
    textFitR(g, font, pvState.present ? voiceTypeLabel() : '연결 안 됨', PR, 344, 12, 220, pvState.present ? EMERALD_HI : FAINT, false, 0.80)
    var modes = S.MODES || []
    var gap = 8
    var n = modes.length
    var mw = n > 0 ? Math.floor((PW - gap * (n - 1)) / n) : 0
    for (var i = 0; i < n; i++) {
      var mo = modes[i]
      var mr = { x: PX + i * (mw + gap), y: VCE_MODE_Y, w: mw, h: VCE_MODE_H }
      var on = pvState.present && st.voiceType === mo.id
      drawBtn(g, font, mr, mo.label, on ? 'pri' : 'ghost', pvState.present, hit(mx, my, mr.x, mr.y, mr.w, mr.h), 12)
      if (pvState.present) clicks.push({ x: mr.x, y: mr.y, w: mr.w, h: mr.h, kind: 'vtype', mode: mo.id })
    }
    textFitL(g, font, shortModeDesc(st.voiceType), PX, 410, 11, PW, FAINT, false, 0.80)

    // 바로가기 단추 — 음성 설정 · PV 그룹 탭
    var bw = Math.floor((PW - 8) / 2)
    var b1 = { x: PX, y: VCE_SHORT_Y, w: bw, h: VCE_SHORT_H }
    var b2 = { x: PX + bw + 8, y: VCE_SHORT_Y, w: bw, h: VCE_SHORT_H }
    drawBtn(g, font, b1, '음성 설정 열기', 'ghost', true, hit(mx, my, b1.x, b1.y, b1.w, b1.h), 12)
    drawBtn(g, font, b2, 'PV 그룹 탭', 'ghost', true, hit(mx, my, b2.x, b2.y, b2.w, b2.h), 12)
    clicks.push({ x: b1.x, y: b1.y, w: b1.w, h: b1.h, kind: 'voiceSettings' })
    clicks.push({ x: b2.x, y: b2.y, w: b2.w, h: b2.h, kind: 'groupsTab' })

    textFitL(g, font, '끄면 듣기만 하고 내 목소리는 안 나감', PX, 500, 11, PW, FAINT, false, 0.80)
    textFitL(g, font, '거리·차원 상관없이 그룹원에게 들립니다', PX, 522, 11, PW, FAINT, false, 0.80)
  }

  // ── 우측 아래 고정 — 그룹 보이스 토글 줄 · 보이스 설정 줄 · 액션 버튼 ──
  function drawFooter(g, font, mx, my, clicks) {
    var canToggle = st.hasGroup && st.addonReady
    box(g, 'glassSoft', VROW.x, VROW.y, VROW.w, VROW.h, argb(14, 255, 255, 255), argb(26, 255, 255, 255))
    txIcon(g, (st.hasGroup && !st.voiceOn) ? 'speakerOff' : 'speaker', VROW.x + 24, VROW.y + 17, 18,
      (st.hasGroup && st.voiceOn) ? IC_EMERALD : IC_FAINT, 1.0)
    textL(g, font, '그룹 보이스', VROW.x + 40, VROW.y + 17, 13, WHITE, false)
    var vState = !st.addonReady ? '애드온 없음' : (!st.hasGroup ? '그룹 없음' : (st.voiceOn ? ('켜짐 · ' + st.gVoice + '/' + st.gCount) : '꺼짐'))
    var vCol = !st.addonReady ? RED : (!st.hasGroup ? FAINT : (st.voiceOn ? EMERALD_HI : FAINT))
    textFitR(g, font, vState, VROW_TGL.x - 12, VROW.y + 17, 11.5, 260, vCol, false, 0.80)
    var vHov = canToggle && hit(mx, my, VROW_TGL.x - 4, VROW_TGL.y - 4, TGL_W + 8, TGL_H + 8)
    drawToggle(g, VROW_TGL.x, VROW_TGL.y, st.voiceOn && canToggle, vHov, canToggle)
    if (canToggle) clicks.push({ x: VROW_TGL.x - 4, y: VROW_TGL.y - 4, w: TGL_W + 8, h: TGL_H + 8, kind: 'voice' })

    // 보이스 설정 줄 — 누르면 보이스 탭으로
    var gr = SROW
    var hov = hit(mx, my, gr.x, gr.y, gr.w, gr.h)
    box(g, hov ? 'rowHov' : 'rowNormal', gr.x, gr.y, gr.w, gr.h, argb(180, 17, 19, 24), argb(28, 255, 255, 255))
    if (hov) boxTint(g, 'fillTint', gr.x, gr.y, gr.w, gr.h, 1, 1, 1, 0.04)
    textL(g, font, '보이스 설정', gr.x + 16, gr.y + 15, 12.5, WHITE, false)
    var tText = pvState.present ? (voiceTypeLabel() + (st.voiceOn && st.hasGroup ? ' · 켜짐' : '')) : '연결 안 됨'
    textFitR(g, font, tText, gr.x + gr.w - 34, gr.y + 15, 11.5, 380, pvState.present ? EMERALD_HI : FAINT, false, 0.80)
    txIcon(g, 'chevron', gr.x + gr.w - 18, gr.y + 15, 14, hov ? IC_WHITE : IC_MUTED, 1.0)
    clicks.push({ x: gr.x, y: gr.y, w: gr.w, h: gr.h, kind: 'tab', tab: 'voice' })

    if (!st.hasGroup) {
      drawBtn(g, font, BTN_L, '새로고침', 'ghost', true, hit(mx, my, BTN_L.x, BTN_L.y, BTN_L.w, BTN_L.h), 13.5)
      clicks.push({ x: BTN_L.x, y: BTN_L.y, w: BTN_L.w, h: BTN_L.h, kind: 'refresh' })
      drawBtn(g, font, BTN_R, '음성 설정', 'pri', true, hit(mx, my, BTN_R.x, BTN_R.y, BTN_R.w, BTN_R.h), 13.5)
      clicks.push({ x: BTN_R.x, y: BTN_R.y, w: BTN_R.w, h: BTN_R.h, kind: 'voiceSettings' })
      return
    }
    var dangerLabel = st.gIsOwner ? '그룹 해산' : '그룹 나가기'
    var dangerKind = st.gIsOwner ? 'disband' : 'leave'
    drawBtn(g, font, BTN_L, dangerLabel, 'red', true, hit(mx, my, BTN_L.x, BTN_L.y, BTN_L.w, BTN_L.h), 13.5)
    clicks.push({ x: BTN_L.x, y: BTN_L.y, w: BTN_L.w, h: BTN_L.h, kind: dangerKind })
    drawBtn(g, font, BTN_R, '초대하기', 'pri', true, hit(mx, my, BTN_R.x, BTN_R.y, BTN_R.w, BTN_R.h), 13.5)
    clicks.push({ x: BTN_R.x, y: BTN_R.y, w: BTN_R.w, h: BTN_R.h, kind: 'tab', tab: 'invite' })
  }

  // ══════════════════════════════════════════════════════════════
  // 10. 그리기 — 그룹 없음 화면 (새 그룹 만들기 · 받은 초대)
  // ══════════════════════════════════════════════════════════════
  function drawCreateCard(g, font, mx, my, clicks) {
    drawPanel(g, NCREATE)
    txIcon(g, 'wave', NCREATE.x + 34, NCREATE.y + 30, 26, IC_EMERALD, 1.0)
    textL(g, font, '새 그룹 만들기', NCREATE.x + 58, NCREATE.y + 30, 20, WHITE, false)
    textFitL(g, font, '그룹 보이스로 함께 이야기할 그룹', NCREATE.x + 58, NCREATE.y + 52, 11.5, 520, MUTED, false, 0.80)

    textL(g, font, '그룹 이름', CREATE_FIELD.x, 340, 12.5, SOFT, false)
    textR(g, font, S.NAME_MIN + '~' + S.NAME_MAX + '자', CREATE_FIELD.x + CREATE_FIELD.w, 340, 10.5, FAINT, false)
    drawField(g, CREATE_FIELD, boxFocused(createBox))
    if (!createBox || String(createBox.getValue() || '') === '') {
      textFitL(g, font, '예) 수다방', CREATE_FIELD.x + 12, CREATE_FIELD.y + CREATE_FIELD.h / 2, 11.5, CREATE_FIELD.w - 24, FAINT, false, 0.80)
    }

    // 비공개 그룹 토글
    textL(g, font, '비공개 그룹', CREATE_FIELD.x, 410, 13, WHITE, false)
    var pvText = st.createPrivate ? '가입 신청 후 수락' : '누구나 바로 가입'
    textFitR(g, font, pvText, CREATE_TGL.x - 12, 410, 11.5, 300, st.createPrivate ? GOLD_HI : MUTED, false, 0.80)
    var pvHov = hit(mx, my, CREATE_TGL.x - 4, CREATE_TGL.y - 4, TGL_W + 8, TGL_H + 8)
    drawToggle(g, CREATE_TGL.x, CREATE_TGL.y, st.createPrivate, pvHov, true)
    clicks.push({ x: CREATE_TGL.x - 4, y: CREATE_TGL.y - 4, w: TGL_W + 8, h: TGL_H + 8, kind: 'createPrivate' })
    clicks.push({ x: CREATE_FIELD.x, y: CREATE_TGL.y - 2, w: CREATE_TGL.x - 10 - CREATE_FIELD.x, h: TGL_H + 10, kind: 'createPrivate' })
    textFitL(g, font, st.createPrivate ? '켜면 가입 신청을 받아 수락합니다' : '끄면 누구나 바로 가입합니다', CREATE_FIELD.x, 432, 10.5, 652, FAINT, false, 0.80)

    drawBtn(g, font, CREATE_BTN, '그룹 만들기', 'pri', true, hit(mx, my, CREATE_BTN.x, CREATE_BTN.y, CREATE_BTN.w, CREATE_BTN.h), 14)
    clicks.push({ x: CREATE_BTN.x, y: CREATE_BTN.y, w: CREATE_BTN.w, h: CREATE_BTN.h, kind: 'create' })
  }

  function drawNInviteRow(g, font, inv, ry, mx, my, clicks) {
    var x = NINV_ROW_X
    var w = NINV_ROW_W
    var h = 44
    var hov = hit(mx, my, x, ry, w, h)
    box(g, hov ? 'rowHov' : 'rowNormal', x, ry, w, h, argb(180, 17, 19, 24), argb(28, 255, 255, 255))
    if (hov) boxTint(g, 'fillTint', x, ry, w, h, 1, 1, 1, 0.04)
    txIcon(g, inv.isPrivate ? 'lock' : 'unlock', x + 20, ry + 22, 16, inv.isPrivate ? IC_GOLD : IC_EMERALD, 1.0)
    var acc = { x: x + w - 10 - 58 - 6 - 68, y: ry + 8, w: 68, h: 28 }
    var dec = { x: x + w - 10 - 58, y: ry + 8, w: 58, h: 28 }
    var textMax = acc.x - (x + 38) - 8
    textFitL(g, font, inv.name, x + 38, ry + 14, 13.5, textMax, WHITE, false, 0.80)
    var sub2 = inv.inviter + '님 초대' + (inv.count > 0 ? ' · ' + inv.count + '명' : '')
    textFitL(g, font, sub2, x + 38, ry + 31, 10.5, textMax, SOFT, false, 0.80)
    drawBtn(g, font, acc, '수락', 'pri', true, hit(mx, my, acc.x, acc.y, acc.w, acc.h), 11.5)
    drawBtn(g, font, dec, '거절', 'ghost', true, hit(mx, my, dec.x, dec.y, dec.w, dec.h), 11.5)
    clicks.push({ x: acc.x, y: acc.y, w: acc.w, h: acc.h, kind: 'accept', id: inv.id })
    clicks.push({ x: dec.x, y: dec.y, w: dec.w, h: dec.h, kind: 'decline', id: inv.id })
  }

  function drawInvitePanel(g, font, mx, my, clicks) {
    drawPanel(g, NINV)
    textL(g, font, '받은 초대', NINV.x + 24, NINV_HEAD_CY, 12.5, SOFT, false)
    if (st.invites.length) textR(g, font, st.invites.length + '건', NINV.x + NINV.w - 24, NINV_HEAD_CY, 12, EMERALD_HI, false)
    hairline(g, NINV.x + 16, NINV_DIV_Y, NINV.w - 32, 0.08)
    if (!st.invites.length) {
      textFitC(g, font, '받은 초대가 없습니다', NINV.x + NINV.w / 2, 680, 13, NINV.w - 60, SOFT, false, 0.80)
      textFitC(g, font, '초대되면 채팅에 [수락] 단추가 뜹니다', NINV.x + NINV.w / 2, 704, 11, NINV.w - 60, FAINT, false, 0.80)
      return
    }
    var maxScroll = Math.max(0, st.invites.length - NINV_ROWS)
    if (st.recvScroll > maxScroll) st.recvScroll = maxScroll
    if (st.recvScroll < 0) st.recvScroll = 0
    var count = Math.min(NINV_ROWS, st.invites.length - st.recvScroll)
    for (var j = 0; j < count; j++) {
      drawNInviteRow(g, font, st.invites[st.recvScroll + j], NINV_TOP + j * NINV_ROW_H, mx, my, clicks)
    }
    drawScroll(g, MLIST_SCROLL.x, NINV_TOP, 4, 262, st.recvScroll, maxScroll, NINV_ROWS, st.invites.length)
  }

  function drawNoGroup(g, font, mx, my, clicks) {
    drawCreateCard(g, font, mx, my, clicks)
    drawInvitePanel(g, font, mx, my, clicks)
  }

  // ══════════════════════════════════════════════════════════════
  // 11. 입력칸 (EditBox) — 화면 좌표로 배치 · 값은 위젯이 직접 그린다
  // ══════════════════════════════════════════════════════════════
  var createBox = null
  var searchBox = null
  var nameBox = null

  function newBox(screen, x, y, w, h, hint, maxLen, value) {
    if (!McEditBox) return null
    var b = new McEditBox(screen.font, Math.round(x), Math.round(y), Math.round(w), Math.round(h), Text.of(hint))
    try { b.setMaxLength(maxLen) } catch (e1) {}
    try { b.setValue(String(value || '')) } catch (e2) {}
    try { b.setBordered(false) } catch (e3) {}
    try { b.setTextColor((0xFFF2F5F9 | 0)) } catch (e4) {}
    try { b.setTextShadow(false) } catch (e5) {}
    return b
  }

  function placeBox(b, L, r) {
    if (!b || !r) return
    var x = Math.round(L.ox + r.x * L.k)
    var y = Math.round(L.oy + r.y * L.k)
    var w = Math.max(8, Math.round(r.w * L.k))
    var h = Math.max(8, Math.round(r.h * L.k))
    try { b.setX(x) } catch (e1) { try { b.x = x } catch (e2) {} }
    try { b.setY(y) } catch (e3) { try { b.y = y } catch (e4) {} }
    try { b.setWidth(w) } catch (e5) { try { b.width = w } catch (e6) {} }
    try { b.setHeight(h) } catch (e7) { try { b.height = h } catch (e8) {} }
  }

  function syncBoxes(screen) {
    if (!screen) return
    var L = layout(screen.width, screen.height)
    if (createBox) placeBox(createBox, L, { x: CREATE_FIELD.x + 12, y: CREATE_FIELD.y + 8, w: CREATE_FIELD.w - 24, h: 18 })
    if (searchBox) placeBox(searchBox, L, { x: INV_SEARCH.x + 34, y: INV_SEARCH.y + 7, w: INV_SEARCH.w - 42, h: 18 })
    if (nameBox) placeBox(nameBox, L, { x: MAN_FIELD.x + 12, y: MAN_FIELD.y + 8, w: MAN_FIELD.w - 24, h: 18 })
    try { if (createBox) createBox.visible = !st.hasGroup } catch (e1) {}
    try { if (searchBox) searchBox.visible = st.hasGroup && st.tab === 'invite' && st.invMode === 'online' } catch (e2) {}
    try { if (nameBox) nameBox.visible = st.hasGroup && st.tab === 'manage' && st.manageMode === 'settings' && st.gIsOwner } catch (e3) {}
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
    if (focused === nameBox) return
    if (!st.dirty) {
      if (nameBox && st.hasGroup && st.tab === 'manage' && st.manageMode === 'settings') {
        try { if (String(nameBox.getValue() || '') !== st.gName) nameBox.setValue(st.gName) } catch (e1) {}
      }
    }
    if (st.hasGroup && nameBox && focused !== nameBox && st.tab !== 'manage' && st.dirty) {
      st.dirty = false
      st.settingPrivate = st.gPrivate
    }
  }

  // ══════════════════════════════════════════════════════════════
  // 12. 화면 클래스
  // ══════════════════════════════════════════════════════════════
  var clickPool = []

  function makeScreen() {
    var scr = new JavaAdapter(McScreen, {
      init() {
        this.super$init()
        createBox = newBox(this, 0, 0, 10, 10, '그룹 이름', S.NAME_MAX, '')
        searchBox = newBox(this, 0, 0, 10, 10, '플레이어 검색', 16, '')
        nameBox = newBox(this, 0, 0, 10, 10, '그룹 이름', S.NAME_MAX, st.gName)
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
          pvRefreshType(false)
          try {
            g.pose().pushPose()
            g.pose().translate(L.ox, L.oy, 0)
            if (k !== 1) g.pose().scale(k, k, 1)
          } catch (eP) {}
          clickPool = []
          drawGlowBackground(g)
          drawWindow(g)
          drawBrandPill(g, font)
          drawCloseBtn(g, font, vmx, vmy, clickPool)
          drawDock(g, font, vmx, vmy, clickPool)
          drawHeader(g, font)
          drawTabs(g, font, vmx, vmy, clickPool)
          if (st.hasGroup) {
            drawMembers(g, font, vmx, vmy, clickPool)
            if (st.tab === 'invite') drawTabInvite(g, font, vmx, vmy, clickPool)
            else if (st.tab === 'manage') drawTabManage(g, font, vmx, vmy, clickPool)
            else if (st.tab === 'voice') drawTabVoice(g, font, vmx, vmy, clickPool)
            else drawGroupList(g, font, vmx, vmy, clickPool)
          } else {
            drawNoGroup(g, font, vmx, vmy, clickPool)
            if (st.tab === 'voice') drawTabVoice(g, font, vmx, vmy, clickPool)
            else drawGroupList(g, font, vmx, vmy, clickPool)
          }
          drawFooter(g, font, vmx, vmy, clickPool)
          drawFooterBar(g, font)
          drawConfirm(g, font, vmx, vmy, clickPool)
          try { g.pose().popPose() } catch (ePop) {}
          // 입력칸은 화면 좌표에 직접 그린다 (글자 크기는 게임 폰트 그대로)
          drawBox(g, createBox, this, mx, my)
          drawBox(g, searchBox, this, mx, my)
          drawBox(g, nameBox, this, mx, my)
        } catch (e) {
          console.error(logTag + '그리기 오류: ' + e)
        }
      },

      mouseClicked(mx, my, button) {
        try {
          // super 쪽(포커스된 입력칸 등)이 예외를 내도 우리 클릭 처리는 계속한다
          try { if (this.super$mouseClicked(mx, my, button)) return true } catch (eSuper) {
            console.error(logTag + '입력칸 클릭 처리 오류: ' + eSuper)
          }
          if (button !== 0) return false
          var L = layout(this.width, this.height)
          var vx = (mx - L.ox) / L.k
          var vy = (my - L.oy) / L.k
          if (st.confirm) {
            // 확인 창이 떠 있으면 확인 창 단추만 받는다
            for (var c = clickPool.length - 1; c >= 0; c--) {
              var ca = clickPool[c]
              if (ca.kind !== 'confirmOk' && ca.kind !== 'confirmCancel') continue
              if (!hit(vx, vy, ca.x, ca.y, ca.w, ca.h)) continue
              handleClickSafe(ca.kind, ca, vx, vy)
              return true
            }
            return true
          }
          // 입력칸 먼저
          var boxes = [createBox, searchBox, nameBox]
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
            handleClickSafe(a.kind, a, vx, vy)
            return true
          }
          return false
        } catch (e) {
          console.error(logTag + '클릭 오류: ' + e)
          showLocalToast('클릭을 처리하지 못했습니다. 잠시 뒤 다시 시도해 주세요.', 'err')
          return true
        }
      },

      mouseScrolled(mx, my, sx, sy) {
        var L = layout(this.width, this.height)
        var vx = (mx - L.ox) / L.k
        var vy = (my - L.oy) / L.k
        if (st.confirm) return false
        var inPanel = vx >= RIGHT.x && vx <= RIGHT.x + RIGHT.w && vy >= RIGHT.y && vy <= RIGHT.y + RIGHT.h
        if (!st.hasGroup) {
          // 왼쪽 받은 초대
          if (vx >= NINV.x && vx <= NINV.x + NINV.w && vy >= NINV.y && vy <= NINV.y + NINV.h) {
            var maxR0 = Math.max(0, st.invites.length - NINV_ROWS)
            if (maxR0 <= 0) return false
            if (sy > 0 && st.recvScroll > 0) { st.recvScroll--; return true }
            if (sy < 0 && st.recvScroll < maxR0) { st.recvScroll++; return true }
            return false
          }
        } else {
          // 왼쪽 그룹원 카드
          if (vx >= MLIST.x && vx <= MLIST.x + MLIST.w && vy >= MLIST.y && vy <= MLIST.y + MLIST.h) {
            var vis = visibleCards()
            var max = Math.max(0, st.members.length - vis)
            if (max <= 0) return false
            if (sy > 0 && st.scroll > 0) { st.scroll--; return true }
            if (sy < 0 && st.scroll < max) { st.scroll++; return true }
            return false
          }
        }
        if (inPanel) {
          if (st.tab === 'browse') {
            var maxB = Math.max(0, st.groupList.length - BROWSE_ROWS)
            if (maxB <= 0) return false
            if (sy > 0 && st.listScroll > 0) { st.listScroll--; return true }
            if (sy < 0 && st.listScroll < maxB) { st.listScroll++; return true }
            return false
          }
          if (st.hasGroup && st.tab === 'invite') {
            if (st.invMode === 'online') {
              var q = searchBox ? String(searchBox.getValue() || '').toLowerCase().trim() : ''
              var n2 = 0
              for (var i = 0; i < st.online.length; i++) {
                if (q && String(st.online[i].name).toLowerCase().indexOf(q) < 0) continue
                n2++
              }
              var maxI = Math.max(0, n2 - INV_ONLINE_ROWS)
              if (maxI <= 0) return false
              if (sy > 0 && st.invScroll > 0) { st.invScroll--; return true }
              if (sy < 0 && st.invScroll < maxI) { st.invScroll++; return true }
              return false
            }
            // 보낸/받은 초대
            var rowsL = st.invMode === 'sent' ? st.sent.length : st.invites.length
            var visL = st.invMode === 'sent' ? INV_SENT_ROWS : INV_RECV_ROWS
            var maxL = Math.max(0, rowsL - visL)
            if (maxL <= 0) return false
            if (sy > 0 && st.recvScroll > 0) { st.recvScroll--; return true }
            if (sy < 0 && st.recvScroll < maxL) { st.recvScroll++; return true }
            return false
          }
          if (st.hasGroup && st.tab === 'manage' && st.manageMode === 'requests') {
            var maxQ = Math.max(0, st.requests.length - MAN_REQ_ROWS)
            if (maxQ <= 0) return false
            if (sy > 0 && st.reqScroll > 0) { st.reqScroll--; return true }
            if (sy < 0 && st.reqScroll < maxQ) { st.reqScroll++; return true }
            return false
          }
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
            var tabs = tabsFor()
            var idx = 0
            for (var i = 0; i < tabs.length; i++) if (tabs[i].id === st.tab) idx = i
            switchTab(tabs[(idx + 1) % tabs.length].id)
            return true
          }
          if (keyCode === 257) {
            // Enter — 열려 있는 입력칸에 맞춰 적용
            if (st.hasGroup && st.tab === 'manage' && st.manageMode === 'settings' && st.gIsOwner) { doSettings(); return true }
            if (!st.hasGroup) { doCreate(); return true }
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
    }, Text.of('그룹 보이스'))
    return scr
  }
  function switchTab(id) {
    if (!validTab(id)) return
    st.tab = id
    st.tabAt = Date.now()
    st.scroll = 0
    st.invScroll = 0
    st.reqScroll = 0
    st.listScroll = 0
    st.dirty = false
    if (id === 'manage' && st.manageMode !== 'settings') st.manageMode = 'requests'
    if (id === 'manage' && st.manageMode === 'settings') st.settingPrivate = st.gPrivate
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
    if (c.kind === 'kick') sendAct({ act: ACT.KICK, uuid: c.uuid, name: c.name })
    else if (c.kind === 'transfer') sendAct({ act: ACT.TRANSFER, uuid: c.uuid, name: c.name })
    else if (c.kind === 'leave') sendAct({ act: ACT.LEAVE })
    else if (c.kind === 'disband') sendAct({ act: ACT.DISBAND })
  }

  function doCreate() {
    var name = createBox ? String(createBox.getValue() || '') : ''
    name = S.cleanGroupName(name)
    if (!S.validGroupName(name)) {
      st.msg = '그룹 이름은 ' + S.NAME_MIN + '~' + S.NAME_MAX + '자로 지어 주세요.'
      st.msgKind = 'err'
      st.msgAt = Date.now()
      notifySfx('decline')
      return
    }
    sound('UI_BUTTON_CLICK', 1.2)
    sendAct({ act: ACT.CREATE, name: name, private: st.createPrivate ? 1 : 0 })
  }

  function doSettings() {
    var nm = nameBox ? String(nameBox.getValue() || '') : st.gName
    nm = S.cleanGroupName(nm)
    if (!S.validGroupName(nm)) {
      st.msg = '그룹 이름은 ' + S.NAME_MIN + '~' + S.NAME_MAX + '자로 지어 주세요.'
      st.msgKind = 'err'
      st.msgAt = Date.now()
      notifySfx('decline')
      return
    }
    sound('UI_BUTTON_CLICK', 1.2)
    st.dirty = false
    sendAct({ act: ACT.SETTINGS, name: nm, private: st.settingPrivate ? 1 : 0 })
  }

  function handleClick(kind, a, mx, my) {
    if (kind === 'sideTab') return switchSideTab(a.id)
    if (kind === 'close') return closeScreen()
    if (kind === 'tab') return switchTab(a.tab)
    if (kind === 'invMode') {
      st.invMode = a.mode
      st.invScroll = 0
      st.recvScroll = 0
      sound('UI_BUTTON_CLICK', 1.2)
      syncBoxes(currentScreen)
      return
    }
    if (kind === 'manageMode') {
      st.manageMode = a.mode
      st.reqScroll = 0
      st.dirty = false
      st.settingPrivate = st.gPrivate
      sound('UI_BUTTON_CLICK', 1.2)
      syncBoxes(currentScreen)
      return
    }
    if (kind === 'createPrivate') {
      st.createPrivate = !st.createPrivate
      sound('UI_BUTTON_CLICK', 1.2)
      return
    }
    if (kind === 'privateToggle') {
      if (!st.gIsOwner) return
      st.settingPrivate = !st.settingPrivate
      st.dirty = true
      sound('UI_BUTTON_CLICK', 1.2)
      return
    }
    if (kind === 'invite') {
      if (st.pendingInvite) {
        showLocalToast('「' + st.pendingInvite + '」 님 초대 요청을 기다리는 중입니다…', '')
        return
      }
      sound('UI_BUTTON_CLICK', 1.3)
      st.pendingInvite = String(a.name || '')
      st.pendingInviteUuid = String(a.uuid || '')
      st.pendingInviteAt = Date.now()
      showLocalToast('「' + st.pendingInvite + '」 님에게 초대를 보내는 중…', '')
      if (!sendAct({ act: ACT.INVITE, name: a.name, uuid: a.uuid }, true)) {
        clearPendingInvite()
        showLocalToast('서버로 초대 요청을 보내지 못했습니다. 잠시 뒤 다시 시도해 주세요.', 'err')
      }
      return
    }
    if (kind === 'cancelInvite') {
      sound('UI_BUTTON_CLICK', 1.1)
      sendAct({ act: ACT.CANCEL_INVITE, uuid: a.uuid, name: a.name })
      return
    }
    if (kind === 'accept') {
      sound('UI_BUTTON_CLICK', 1.3)
      sendAct({ act: ACT.ACCEPT, id: a.id })
      return
    }
    if (kind === 'decline') {
      sound('UI_BUTTON_CLICK', 1.0)
      sendAct({ act: ACT.DECLINE, id: a.id })
      return
    }
    if (kind === 'join') {
      sound('UI_BUTTON_CLICK', 1.3)
      sendAct({ act: ACT.JOIN, id: a.id })
      return
    }
    if (kind === 'joinReq') {
      sound('UI_BUTTON_CLICK', 1.3)
      sendAct({ act: ACT.JOIN_REQUEST, id: a.id })
      return
    }
    if (kind === 'reqAccept') {
      sound('UI_BUTTON_CLICK', 1.3)
      sendAct({ act: ACT.REQ_ACCEPT, uuid: a.uuid })
      return
    }
    if (kind === 'reqDecline') {
      sound('UI_BUTTON_CLICK', 1.0)
      sendAct({ act: ACT.REQ_DECLINE, uuid: a.uuid })
      return
    }
    if (kind === 'kick') {
      return askConfirm('kick', '그룹원 내보내기', '「' + a.name + '」 님을 그룹에서 내보낼까요?\n내보낸 사람은 다시 초대해야 합니다.', '내보내기', { uuid: a.uuid, name: a.name })
    }
    if (kind === 'transfer') {
      return askConfirm('transfer', '그룹장 위임', '「' + a.name + '」 님에게 그룹장을 넘길까요?\n넘긴 뒤에는 내가 그룹원이 됩니다.', '위임', { uuid: a.uuid, name: a.name })
    }
    if (kind === 'leave') {
      return askConfirm('leave', '그룹 나가기', '이 그룹에서 나갈까요?\n그룹 보이스도 함께 끊어집니다.', '나가기')
    }
    if (kind === 'disband') {
      return askConfirm('disband', '그룹 해산', '그룹을 해산할까요?\n그룹원 전원이 그룹에서 나가게 됩니다.', '해산')
    }
    if (kind === 'voice') {
      if (!st.hasGroup || !st.addonReady) return
      sound('UI_BUTTON_CLICK', 1.2)
      sendAct({ act: ACT.VOICE, on: st.voiceOn ? 0 : 1 })
      return
    }
    if (kind === 'voiceSettings') {
      sound('UI_BUTTON_CLICK', 1.1)
      openVoiceSettings()
      return
    }
    if (kind === 'groupsTab') {
      sound('UI_BUTTON_CLICK', 1.1)
      openGroupsScreen()
      return
    }
    if (kind === 'vtype') {
      sound('UI_BUTTON_CLICK', 1.2)
      pvApplyType(a.mode)
      return
    }
    if (kind === 'refresh') {
      sound('UI_BUTTON_CLICK', 1.2)
      sendAct({ act: ACT.PING })
      return
    }
    if (kind === 'create') return doCreate()
    if (kind === 'settingsSave') return doSettings()
    if (kind === 'confirmCancel') { st.confirm = null; sound('UI_BUTTON_CLICK', 0.9); return }
    if (kind === 'confirmOk') return doConfirm()
  }

  function handleClickSafe(kind, a, mx, my) {
    try {
      handleClick(kind, a, mx, my)
    } catch (e) {
      console.error(logTag + '클릭 처리 실패: ' + e)
      showLocalToast('요청을 처리하지 못했습니다. 잠시 뒤 다시 시도해 주세요.', 'err')
    }
  }

  // ══════════════════════════════════════════════════════════════
  //  키 직접 판정 — KeyMapping 에 기대지 않는다
  // ══════════════════════════════════════════════════════════════
  //   · Chunk_Client_v1(T 키) 과 같은 방법: GLFW 키를 InputEvent$Key 로 받고
  //     ClientEvents.tick 에서 InputConstants.isKeyDown 폴백.
  //   · ` (GLFW 96 = GRAVE_ACCENT) = 그룹 보이스 창 열기
  //   · G 키 입력 모드 토글은 지정 안 함으로 해제했다 (2026-12-26) — G 는 건드리지 않는다.
  //   · 화면(채팅·인벤토리 등)이 열려 있거나 F3 조합일 때는 무시한다.
  //   · ` 를 쓰던 다른 키매핑은 FtbMapKeyFix 처럼 한 번 비워 우리 단축키와 겹치지 않게 한다.
  var GRAVE_GLFW_KEY = 96
  var F3_GLFW_KEY = 292
  var uiPollDown = false
  var gErrLogged = false
  var uiErrLogged = false
  var gFixDone = false
  var gFixErrLogged = false
  var MODE_CYCLE = ['INHERIT', 'VOICE', 'PUSH_TO_TALK']
  var MODE_LABELS = { INHERIT: '상속', VOICE: '음성 감지', PUSH_TO_TALK: '눌러서 말하기' }

  function glfwKeyDown(code) {
    if (!McInputConstants) return false
    try {
      var h = mc.getWindow().getWindow()
      return !!McInputConstants.isKeyDown(h, code)
    } catch (e) { return false }
  }

  // ── 2026-12-25 ` 키 = RRPG · 보스 차원에서는 바닐라 핫바 모드 토글 ────────────
  //   형락님: "RRPG에서 ` 누르면 그룹창 켜지지말고" · "` 누르면 바닐라인벤토리 활성화/비활성화 시키자"
  //   · RRPG 차원(및 kubejs:rrpg_boss)에서는 그룹 보이스를 열지 않고 RpgHud_Client 의
  //     RpgLevel.cli.vanillaHotbarToggle() 을 부른다. 생활 월드는 100% 그대로(그룹창 열기).
  function clientDimIdNow() {
    var out = ''
    try {
      var lv = mc ? mc.level : null
      if (lv) {
        try { out = String(lv.dimension().location()) } catch (e0) { out = '' }
        if (!out || out === 'undefined') {
          try { var d0 = lv.dimension; if (d0 !== undefined && d0 !== null) out = String(d0) } catch (e1) {}
        }
      }
    } catch (e2) {}
    if (out === 'undefined' || out === 'null') out = ''
    return out
  }
  function isRrpgDimNow() {
    var d = clientDimIdNow()
    return !!d && d.indexOf('kubejs:rrpg') >= 0   // kubejs:rrpg · kubejs:rrpg_boss 둘 다
  }
  function hotbarToggleByGrave() {
    try {
      var RL = (typeof global !== 'undefined' && global) ? global.RpgLevel : null
      if (RL && RL.cli && typeof RL.cli.vanillaHotbarToggle === 'function') {
        RL.cli.vanillaHotbarToggle()
        return true
      }
    } catch (eHT) {}
    return false
  }

  // 게임 중 화면(채팅 · 인벤토리 등)이 없고 F3 조합이 아닐 때만 단축키를 받는다
  function canPressByKey() {
    if (!mc || !mc.player) return false
    var scr = null
    try { scr = mc.screen } catch (e0) { scr = null }
    if (scr) return false
    if (glfwKeyDown(F3_GLFW_KEY)) return false
    return true
  }

  function openByUI() {
    try {
      if (currentScreen && mc.screen === currentScreen) return
      requestOpen()
    } catch (eG) {
      if (!uiErrLogged) { uiErrLogged = true; console.error(logTag + '` 키 처리 실패: ' + eG) }
    }
  }

  // 액션바(화면 위 한 줄) — 실패하면 채팅 줄로라도 보여 준다
  function actionBar(text) {
    var s = String(text === undefined || text === null ? '' : text)
    try { mc.player.displayClientMessage(Text.of(s), true); return } catch (e0) {}
    try { chat(s) } catch (e1) {}
  }

  function modeKo(id) {
    var s = String(id || '')
    if (MODE_LABELS[s]) return MODE_LABELS[s]
    return s
  }

  // 그룹 보이스 입력 모드 순환: 상속 → 음성 감지 → 눌러서 말하기 → 상속 (단축키 없음 — 창/디버그에서만 호출)
  function toggleGroupInputMode() {
    if (!mc || !mc.player) return false
    var pv = pvRefreshType(true)
    if (!pv.present) {
      actionBar('[그룹 보이스] 음성 서버에 연결되면 입력 모드를 바꿀 수 있습니다.')
      return false
    }
    var cur = String(pv.type || '')
    var idx = -1
    var i = 0
    for (i = 0; i < MODE_CYCLE.length; i++) if (MODE_CYCLE[i] === cur) idx = i
    var next = MODE_CYCLE[(idx + 1) % MODE_CYCLE.length]
    // 유저가 직접 골랐다 — 1회 자동 상속 설정이 덮어쓰지 않게 하고 서버에도 완료를 알린다
    pvState.initSent = true
    st.voiceType = next
    if (pvApplyType(next)) {
      try { sendAct({ act: ACT.ACT_INIT }) } catch (eA) {}
      actionBar('[그룹 보이스] 입력 모드: ' + modeKo(next))
      return true
    }
    actionBar('[그룹 보이스] 입력 모드를 바꿀 수 없습니다.')
    return false
  }

  // ` 키를 쓰던 다른 키매핑을 비운다 — 한 번만. G 를 쓰는 키매핑은 건드리지 않는다.
  //   FtbMapKeyFix 와 같은 이유로 로드 직후에는 모드 키매핑이 아직 없을 수 있어
  //   'key.jetpack' 이 보이거나 몇 초 지날 때까지 tick 에서 다시 본다. 유저가 나중에 정한 키는 건드리지 않는다.
  var G_FIX_MAX_TRIES = 400
  var gFixTries = 0
  var gFixErrLogged2 = false

  function unknownKeyObj() {
    if (!McInputConstants) return null
    var u = null
    try { u = McInputConstants.UNKNOWN } catch (e1) { u = null }
    if (!u) { try { u = McInputConstants.getKey('key.keyboard.unknown') } catch (e2) { u = null } }
    return u
  }

  function applyGKeyFix() {
    if (gFixDone) return true
    var opts = null
    try { opts = mc.options } catch (e0) { opts = null }
    if (!opts) return false
    var mappings = null
    try { mappings = opts.keyMappings } catch (e2) { mappings = null }
    if (!mappings || mappings.length === 0) return false
    var unknown = unknownKeyObj()
    if (!unknown) return false
    var KeyMapping = null
    try { KeyMapping = Java.loadClass('net.minecraft.client.KeyMapping') } catch (eKM) { KeyMapping = null }
    var changed = false
    var sawMod = false
    for (var i = 0; i < mappings.length; i++) {
      var km = mappings[i]
      if (!km) continue
      var name = ''
      try { name = String(km.getName()) } catch (e4) { continue }
      if (name.indexOf('key.jetpack') === 0) sawMod = true
      // 우리가 직접 보는 키( ` ) — Plasmo Voice 단축키는 마인크래프트 키매핑이 아니다
      var cur = ''
      try { cur = String(km.saveString()) } catch (e5) { cur = '' }
      if (!cur) { try { cur = String(km.getKey().getName()) } catch (e6) { cur = '' } }
      var curBase = cur
      var cut = curBase.indexOf(':')
      if (cut >= 0) curBase = curBase.substring(0, cut)
      if (curBase !== 'key.keyboard.grave.accent') continue
      try {
        km.setKey(unknown)
        changed = true
        console.info(logTag + '` 키와 겹치던 키매핑 해제: ' + name + ' (기존 ' + cur + ')')
      } catch (e7) {}
    }
    if (changed) {
      if (KeyMapping) { try { KeyMapping.resetMapping() } catch (e8) {} }
      try { opts.save() } catch (e9) {}
      console.info(logTag + '` 키 겹침 정리 완료 · options.txt 저장')
    }
    // 모드 키매핑이 아직 안 보이면 잠시 더 기다린다
    if (!sawMod) {
      gFixTries++
      if (gFixTries < G_FIX_MAX_TRIES) return false
    }
    gFixDone = true
    return true
  }

  try { applyGKeyFix() } catch (eFixLoad) {}
  try {
    if (ClientEvents.loggedIn) {
      ClientEvents.loggedIn(event => {
        // 접속할 때 이전 세션에서 남은 열기 요청이 있으면 버린다 — 접속만으로 창이 열리면 안 된다
        pendingOpen = false
        pendingAt = 0
        try { applyGKeyFix() } catch (eFixLogin) {}
      })
    }
  } catch (eLoginReg) {}

  try {
    NativeEvents.onEvent('net.neoforged.neoforge.client.event.InputEvent$Key', event => {
      try {
        var key = 0
        var action = 0
        try { key = Number(event.getKey()) } catch (eK) { key = 0 }
        try { action = Number(event.getAction()) } catch (eA) { action = 0 }
        if (key !== GRAVE_GLFW_KEY) return
        if (action !== 1) return // GLFW_PRESS (0 = release, 2 = repeat)
        if (!canPressByKey()) return
        uiPollDown = true // 같은 누름을 tick 폴백이 또 처리하지 않게
        // 2026-12-25 RRPG · 보스 차원 — 그룹 보이스 창 대신 바닐라 핫바 모드 ON/OFF 토글
        if (isRrpgDimNow()) { hotbarToggleByGrave(); return }
        openByUI()
      } catch (eI) {
        if (!gErrLogged) { gErrLogged = true; console.error(logTag + '키 이벤트 처리 실패: ' + eI) }
      }
    })
  } catch (eRegG) {
    console.error(logTag + 'InputEvent$Key 등록 실패: ' + eRegG)
  }

  // ══════════════════════════════════════════════════════════════
  //  패킷 · 주기
  // ══════════════════════════════════════════════════════════════
  // 화면은 사용자가 직접 열었을 때만 연다.
  //   · pendingOpen = 이 클라이언트가 ` 키 · 메뉴/파티 UI 버튼 · /그룹 명령으로 연 요청이 진행 중
  //   · force = 서버가 그 열기 요청(또는 /그룹 명령)에 대한 응답으로 보낸 상태
  //   그 밖의 vg:state(접속 직후 act_init 응답 · 차원 이동 뒤 동기화 · 주기 푸시 · 스크립트 리로드 뒤 상태)는
  //   상태 값만 조용히 갱신하고 mc.screen 이 null 이어도 화면을 열지 않는다.
  NetworkEvents.dataReceived(S.PACKET_STATE, event => {
    try {
      applyData(event.data)
      var same = currentScreen && mc.screen === currentScreen
      var force = dNum(event.data, 'force', 0) === 1
      var keep = dNum(event.data, 'keepState', 0) === 1
      if (!same && !keep) {
        if (pendingOpen || force) {
          pendingOpen = false
          pendingAt = 0
          openScreen()
        }
      }
    } catch (e) {
      console.error(logTag + 'vg:state 처리 실패: ' + e)
    }
  })

  // 🔔 19번 — 서버가 보낸 그룹 보이스 알림음 키 (초대 도착 · 가입 신청 · 보이스 입장/퇴장 등)
  NetworkEvents.dataReceived('vg:sfx', event => {
    try {
      notifySfx(dStr(event.data, 'key'))
    } catch (e) {}
  })

  var tickN = 0
  ClientEvents.tick(event => {
    tickN++
    if (!gFixDone) {
      try { applyGKeyFix() } catch (eFK) {
        if (!gFixErrLogged2) { gFixErrLogged2 = true; console.error(logTag + '` 키 정리 실패: ' + eFK) }
      }
    }
    // InputEvent$Key 가 안 올 때를 위한 폴백 — ` = UI 열기(RRPG·보스 차원은 바닐라 핫바 토글)
    var uiDown = glfwKeyDown(GRAVE_GLFW_KEY)
    if (uiDown && !uiPollDown) {
      uiPollDown = true
      if (canPressByKey()) {
        if (isRrpgDimNow()) hotbarToggleByGrave()
        else openByUI()
      }
    } else if (!uiDown) {
      uiPollDown = false
    }
    // 그룹 보이스 활성화 상태는 서버에 들어간 뒤에야 잡힌다 — 1초에 한 번 맞춘다
    if (tickN % 20 === 0) {
      try { pvApplyFromState() } catch (ePV) {}
      try { pvRefreshType(false) } catch (ePT) {}
    }
    // 초대 요청은 보냈는데 서버 응답이 3초 넘게 없으면 멈춘 버튼으로 두지 않고 이유를 알려 준다
    if (st.pendingInvite && (Date.now() - st.pendingInviteAt) > 3000) {
      var stuckName = st.pendingInvite
      clearPendingInvite()
      showLocalToast('「' + stuckName + '」 님 초대 요청에 응답이 없습니다. 다시 시도해 주세요.', 'err')
    }
    // 서버 응답이 없어도 ` 키로 요청한 뒤 3초가 지나면 빈 화면으로라도 연다
    //   (그 사이 월드에서 나갔거나 다른 화면을 열었으면 열지 않고 요청만 버린다)
    if (pendingOpen && (Date.now() - pendingAt) > 3000) {
      var canOpenTimeout = !!(mc && mc.player && mc.screen === null)
      pendingOpen = false
      pendingAt = 0
      if (canOpenTimeout) {
        openScreen()
        return
      }
    }
    if (!currentScreen || mc.screen !== currentScreen) return
    if (tickN % 20 !== 0) return
    sendAct({ act: ACT.PING })
  })

  // 다른 스크립트(채팅 우클릭 메뉴 등)가 부를 수 있는 연결 — startup 이 담아 둔 S.cli 그릇만 채운다
  if (!S.cli) S.cli = {}
  var CLI = S.cli
  CLI.requestOpen = function () {
    requestOpen()
    return true
  }
  CLI.isOpen = function () { return !!(currentScreen && mc.screen === currentScreen) }
  CLI.openVoiceSettings = function () { return openVoiceSettings() }
  CLI.state = st
  // QA·미리보기용 — 화면의 입력칸 · 클릭 영역 · 레이아웃
  CLI.debug = {
    boxes: function () {
      return { create: createBox, search: searchBox, name: nameBox }
    },
    pvRefresh: function () {
      pvState.at = 0
      return pvRefreshType(true)
    },
    pvApplyType: function (mode) { return pvApplyType(mode) },
    toggleInputMode: function () { return toggleGroupInputMode() },
    pvState: function () { return pvState },
    clicks: function () { return clickPool.slice() },
    layout: function () { return LAY }
  }

  console.info(logTag + '클라이언트 준비 완료 ( ` 키 UI · 그룹 보이스 v1 )')
})()
