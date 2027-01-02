// kubejs/client_scripts/Chat_Client_v1.js
// 💬 채팅창 CH-B 「미니멀 보더리스 플랫」 클라이언트 (2026-12-30)
//
// 형락님 선택 시안 CH-B — 테두리·카드 없이 좌하단 소프트 스크림(투명도 기본 35%, 슬라이더 0~100%),
//   얇은 하단 액센트 탭, 한 줄 플랫 메시지, 밑줄 입력줄, 입력줄 오른쪽 웃는 얼굴(스마일) 전용 버튼.
//   표시 순서(열림·닫힘 공통): [플레이어 얼굴] → [칭호] → [닉네임] → [본문(텍스트 또는 48px 콘)]
//   닫힘(오버레이): 배경 0 · 얼굴|[칭호] 닉 1줄 / 본문 2줄(콘 48px 포함) · 시스템은 종 아이콘 + 연회색 한 줄 ·
//                   최근 6줄 · 6초 유지 후 0.6초 페이드아웃 · HudEdit('chat_overlay') 로 위치·배율 연동
//   열림(채팅창): HudEdit('chat_overlay') 의 dx·dy 를 그대로 이어받아 이동(화면 안 클램프) · 최소 260×80 · '/' 띠 · 리사이즈 핸들
//
// 필요 파일
//   kubejs/startup_scripts/Chat_Shared_v1.js     (칭호 2색 규칙 · 콘 팩 · 토큰 · 기본 설정값)
//   kubejs/server_scripts/Chat_Server_v1.js      (chat:who · invite · party_msg · whisper_msg · title_defs · con · con_buy · con_sync)
//   kubejs/client_scripts/HudEdit_Client_v1.js   (채팅창(닫힘 오버레이) 위치 편집 — 열린 채팅창도 같은 dx·dy 로 이동 · 없으면 기본 좌하단)
//   assets/kubejs/textures/gui/chat_chb/{scrim,panel,icons}.png
//   assets/kubejs/textures/gui/chat_con/<pack>/*.png   (48x48 또는 48x48xN 세로 스프라이트시트)
//   assets/kubejs/textures/gui/chat_v1/* · chat_slate/*  (우클릭 메뉴·프로필 카드 — 기존 유지)
//
// 자체 렌더러
//   · 바닐라 ChatComponent 한 줄 렌더를 쓰지 않는다: 받은 메시지는 전부 setCanceled(true) 하고 우리 줄 모델(arch)에 쌓아
//     우리가 직접 그린다. ChatComponent 는 비워 둔다(clearMessages).
//   · 스크림 배경은 RenderGuiEvent$Post(Z=500 · 깊이 검사 끔 — HUD 위), 메시지·탭·프레임·슬라이더·핸들·팝업은 ScreenEvent$Render$Post.
//   · 탭 5종(전체·일반·파티·귓속말·시스템)과 이름 우클릭 메뉴(정보 보기·파티 초대·귓속말·우편 보내기·거래 신청)는 히트박스를 직접 계산해 100% 유지.
//   · 닫힘 오버레이도 같은 줄 모델을 RenderGuiEvent$Post 에서 그린다(채팅 화면이 닫혀 있을 때).
//
// 칭호 색 (2026-12-30 등급제 폐지 → 색 1개/2개)
//   · 관리자 칭호 정의(profile_titles 8번째 칸 = color2)를 서버가 chat:title_grades 로 { 칭호: "color1|color2" } 로 보내 준다.
//   · color2 없음 → color1 단색 기본 칭호 (그라데이션·쉬머 없음) · 등급 아이콘 없음
//   · color2 있음 → color1 ↔ color2 가로 그라데이션 + 1.8초 주기로 흰빛 하이라이트가 글자 위를 왼→오른쪽으로 쓸어간다. (반짝이는 칭호)
//   · 유저가 고르던 칭호 색은 쓰지 않는다 (관리자 정의 color1·color2 만). 글자 폭·보간 위치는 레이아웃 때 한 번 캐시.
//
// 검정 뭉개짐 방지
//   · 모든 blit 은 rawBlit 하나를 거친다 — RenderSystem.enableBlend() · defaultBlendFunc() · setShaderColor(1,1,1,1)
//     → (틴트가 있으면 setShaderColor) → g.blit → finally 에서 이전 셰이더 색 복원 + enableBlend/defaultBlendFunc.
//   · renderBackground 중복 호출 없음. 새 PNG 는 전부 8-bit RGBA · 완전 검정(RGB 0,0,0 · A=255) 0픽셀.
//
// Rhino 규칙
//   · var 만 · 템플릿 리터럴/화살표 함수/옵셔널체이닝 금지 · 함수 선언은 IIFE 최상단에만
//   · g.fill 은 끝점 좌표 → fillRect(g,x,y,w,h,col) · drawString 시그니처 명시 · blit 은 11인자만
(() => {
  var TAG = '[Chat] '
  var CS = global.ChatShared
  if (!CS) {
    console.error(TAG + 'kubejs/startup_scripts/Chat_Shared_v1.js 가 없습니다 — 채팅창을 켤 수 없습니다 (게임 재시작 필요)')
    return
  }

  var McMinecraft = Java.loadClass('net.minecraft.client.Minecraft')
  var mc = McMinecraft.getInstance()

  var ChatScreenCls = null
  try { ChatScreenCls = Java.loadClass('net.minecraft.client.gui.screens.ChatScreen') } catch (e0) { ChatScreenCls = null }
  var RenderSysCls = null
  try { RenderSysCls = Java.loadClass('com.mojang.blaze3d.systems.RenderSystem') } catch (eRS) { RenderSysCls = null }
  var StyleCls = null
  try { StyleCls = Java.loadClass('net.minecraft.network.chat.Style') } catch (e3) { StyleCls = null }
  var HoverActionCls = null
  try { HoverActionCls = Java.loadClass('net.minecraft.network.chat.HoverEvent$Action') } catch (e4) { HoverActionCls = null }
  var FileUtilsCls = null
  try { FileUtilsCls = Java.loadClass('org.apache.commons.io.FileUtils') } catch (eFU) { FileUtilsCls = null }
  var DefaultSkinCls = null
  try { DefaultSkinCls = Java.loadClass('net.minecraft.client.resources.DefaultPlayerSkin') } catch (eDS) { DefaultSkinCls = null }
  var HudEditApi = (typeof global !== 'undefined' && global && global.HudEdit) ? global.HudEdit : null
  var SHARED = global.ProfileShared

  // ══════════════════════════════════════════════
  // 색 — CH-B : 미니멀 보더리스 플랫 (시안 블루 #8FE2FF)
  // ══════════════════════════════════════════════
  var C_ACCENT = (0xFF8FE2FF | 0)        // 시안 블루 — 활성 탭 밑줄 · 슬라이더 · 강조
  var C_ACCENT_D = (0xFF4FB6E0 | 0)
  var C_TEXT = (0xFFF4F8FD | 0)          // 본문 글자
  var C_DIM = (0xFFBEC8D6 | 0)           // 비활성 탭
  var C_DIM2 = (0xFF8C97A9 | 0)          // placeholder · 보조
  var C_SYS = (0xFFBEC6D4 | 0)           // 시스템 알림 한 줄 (연회색)
  var C_GOLD = (0xFFE9C46A | 0)
  var C_LP = (0xFFD6A8FF | 0)            // 귓속말 표식
  var C_GREEN = (0xFF79D794 | 0)
  var C_EMER = (0xFF3DDC97 | 0)
  var C_EMER_D = (0xFF16A872 | 0)
  var C_EMER_L = (0xFF8CF5C8 | 0)
  var C_RED = (0xFFFF6F6F | 0)
  var C_WHITE = (0xFFFFFFFF | 0)
  var C_SHADOW = (0x8C000000 | 0)
  var C_LINE = (0x24FFFFFF | 0)
  var C_LINE2 = (0x66FFFFFF | 0)
  var C_HOVER = (0x22FFFFFF | 0)
  var C_SEL = (0x333DDC97 | 0)

  // 우클릭 팝업(기존 차콜 슬레이트) 색
  var C_TEAL = (0xFF5CC6E8 | 0)
  var C_TEAL_TXT = (0xFFA9E9FC | 0)
  var C_TEAL_BG = (0xFF1B3A47 | 0)
  var C_BG = (0xEA1B1F27 | 0)
  var C_BG_HI = (0xFF262C36 | 0)
  var C_BG_LO = (0xFF141A21 | 0)
  var C_BORDER = (0xFF3A414E | 0)
  var C_BORDER_HI = (0xFF59657A | 0)
  var C_LINE_SL = (0x993A414E | 0)
  var C_ROW_HOV = (0xFF2E3542 | 0)

  // ══════════════════════════════════════════════
  // 텍스처
  // ══════════════════════════════════════════════
  //  uvScale: 2 = chat_slate 아틀라스(설계 px×2) · 1 = 그대로 픽셀
  var TEXDEF = {
    panel: { path: 'textures/gui/chat_v1/panel.png', size: [32, 32], uvScale: 1 },
    tabOn: { path: 'textures/gui/chat_v1/tab_on.png', size: [32, 12], uvScale: 1 },
    tabOff: { path: 'textures/gui/chat_v1/tab_off.png', size: [32, 12], uvScale: 1 },
    frame: { path: 'textures/gui/chat_slate/frame.png', size: [256, 256], uvScale: 2 },
    icons: { path: 'textures/gui/chat_slate/icons.png', size: [288, 48], uvScale: 1 },
    scrim: { path: 'textures/gui/chat_chb/scrim.png', size: [256, 256], uvScale: 1 },
    chbPanel: { path: 'textures/gui/chat_chb/panel.png', size: [48, 48], uvScale: 1 },
    chbIcons: { path: 'textures/gui/chat_chb/icons.png', size: [912, 48], uvScale: 1 }
  }
  var TX = { tried: false, map: {} }
  var CON_TX = {}          // 'con:<pack>:<idx>' → ResourceLocation | null
  var CHW = {}             // 글자 폭 캐시

  // frame.png 9조각 [x, y, 모서리 c, 변 e] (설계 px) — 우클릭 메뉴·프로필 카드
  var N9 = {
    rowHover: [48, 16, 5, 12],
    btnSlate: [74, 16, 6, 12],
    btnSlateH: [102, 16, 6, 12],
    btnTeal: [0, 48, 6, 12],
    btnTealH: [28, 48, 6, 12],
    faceFrame: [56, 48, 7, 10]
  }
  // frame.png 3조각 [x, y, w, h, cap] (설계 px)
  var S3 = {
    input: [48, 0, 32, 12, 6],
    inputRing: [84, 0, 32, 12, 6]
  }
  // icons.png — 48x48 셀 6개
  var IC = {
    info: [0, 0, 48, 48], invite: [48, 0, 48, 48], whisper: [96, 0, 48, 48],
    mail: [144, 0, 48, 48], trade: [192, 0, 48, 48], send: [240, 0, 48, 48]
  }

  // ══════════════════════════════════════════════
  // 안전 · 공용 도구
  // ══════════════════════════════════════════════
  var logged = {}
  function logOnce(what, err) {
    var k = what + ':' + String(err)
    if (logged[k]) return
    logged[k] = true
    var stack = ''
    try { if (err && err.stack) stack = ' @ ' + String(err.stack) } catch (e3) {}
    try { console.error(TAG + what + ': ' + err + stack) } catch (e4) {}
  }
  function safe(label, fn) {
    try { return fn() } catch (e) { logOnce(label, e) }
    return undefined
  }
  function num(v, defVal) {
    var n = Number(v)
    if (n !== n || n === Infinity || n === -Infinity) return defVal
    return n
  }
  function clamp(v, lo, hi) {
    if (!(v >= lo)) return lo
    if (v > hi) return hi
    return v
  }
  function nowMs() { return Date.now() }

  // ══════════════════════════════════════════════
  // 블렌드 가드 — 모든 blit 은 rawBlit 하나로
  // ══════════════════════════════════════════════
  var blendFailLogged = false
  var curFade = 1          // 닫힘 오버레이 페이드 배율 (1 = 평소)

  function blendBegin() {
    var prev = null
    if (!RenderSysCls) return prev
    try {
      var c = RenderSysCls.getShaderColor()
      if (c && c.length >= 4) prev = [Number(c[0]), Number(c[1]), Number(c[2]), Number(c[3])]
    } catch (eC) { prev = null }
    try { RenderSysCls.enableBlend() } catch (eB) {
      if (!blendFailLogged) { blendFailLogged = true; logOnce('blend', eB) }
    }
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

  // 11인자 blit — 전후로 블렌드·셰이더 색을 강제하고 finally 로 되돌린다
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

  function txRl(path) {
    try {
      var RL = Java.loadClass('net.minecraft.resources.ResourceLocation')
      try { return RL.fromNamespaceAndPath('kubejs', path) } catch (e1) {}
      try { return RL.parse('kubejs:' + path) } catch (e2) {}
      return null
    } catch (e) { return null }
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
    } catch (e) {}
  }
  function conRl(pack, idx) {
    if (pack === undefined || pack === null) return null
    var key = 'con:' + String(pack) + ':' + String(idx)
    if (Object.prototype.hasOwnProperty.call(CON_TX, key)) return CON_TX[key]
    var ic = CS.packIcon(pack, idx)
    if (!ic) { CON_TX[key] = null; return null }
    var rl = null
    try {
      var rm = null
      try { rm = mc.getResourceManager() } catch (eRm) { rm = null }
      var cand = txRl('textures/gui/chat_con/' + String(pack) + '/' + String(ic.file))
      if (cand && (!rm || resPresent(rm, cand))) rl = cand
    } catch (e) { rl = null }
    CON_TX[key] = rl
    return rl
  }

  // 디자인 px u/v → 실제 픽셀 (uvScale 곱)
  function txBlitPx(g, key, dx, dy, dw, dh, u, v, uw, vh, alphaMul) {
    if (!TX.tried) txInit()
    var rl = TX.map[key]
    var def = TEXDEF[key]
    if (!rl || !def) return false
    var sc = def.uvScale || 1
    var a = alphaMul === undefined ? 1 : alphaMul
    return rawBlit(g, rl, dx, dy, dw, dh, u * sc, v * sc, uw * sc, vh * sc, def.size[0], def.size[1], 1, 1, 1, a)
  }

  // 9조각 — 모서리 c 1:1, 가운데만 늘림 (텍스처 전체를 9조각으로 쓰는 panel.png 용)
  //   alphaMul(선택): 0~1 — 호버 미리보기 카드의 페이드 인에 쓴다 (기본 1)
  function nineBlit(g, key, x, y, w, h, c, alphaMul) {
    if (!TX.tried) txInit()
    var def = TEXDEF[key]
    if (!def || !TX.map[key]) return false
    var twx = def.size[0], thx = def.size[1]
    var am = alphaMul === undefined ? 1 : alphaMul
    x = Math.round(x); y = Math.round(y); w = Math.round(w); h = Math.round(h)
    if (w <= 0 || h <= 0) return true
    var d = Math.min(c, Math.floor(w / 2) - 1, Math.floor(h / 2) - 1)
    if (d < 2) return txBlitPx(g, key, x, y, w, h, 0, 0, twx, thx, am)
    if (!txBlitPx(g, key, x, y, d, d, 0, 0, c, c, am)) return false
    if (!txBlitPx(g, key, x + w - d, y, d, d, twx - c, 0, c, c, am)) return false
    if (!txBlitPx(g, key, x, y + h - d, d, d, 0, thx - c, c, c, am)) return false
    if (!txBlitPx(g, key, x + w - d, y + h - d, d, d, twx - c, thx - c, c, c, am)) return false
    if (!txBlitPx(g, key, x + d, y, w - 2 * d, d, c, 0, twx - 2 * c, c, am)) return false
    if (!txBlitPx(g, key, x + d, y + h - d, w - 2 * d, d, c, thx - c, twx - 2 * c, c, am)) return false
    if (!txBlitPx(g, key, x, y + d, d, h - 2 * d, 0, c, c, thx - 2 * c, am)) return false
    if (!txBlitPx(g, key, x + w - d, y + d, d, h - 2 * d, twx - c, c, c, thx - 2 * c, am)) return false
    return txBlitPx(g, key, x + d, y + d, w - 2 * d, h - 2 * d, c, c, twx - 2 * c, thx - 2 * c, am)
  }

  // 아틀라스(frame.png) 9조각 — reg = [x, y, 모서리 c, 변 e] (설계 px)
  function txNineReg(g, key, reg, x, y, w, h) {
    if (!reg) return false
    var sx = reg[0], sy = reg[1], c = reg[2], e = reg[3]
    x = Math.round(x); y = Math.round(y); w = Math.round(w); h = Math.round(h)
    if (w <= 0 || h <= 0) return true
    var full = 2 * c + e
    if (w < 2 * c + 2 || h < 2 * c + 2) return txBlitPx(g, key, x, y, w, h, sx, sy, full, full)
    var mw = w - 2 * c
    var mh = h - 2 * c
    if (!txBlitPx(g, key, x, y, c, c, sx, sy, c, c)) return false
    if (!txBlitPx(g, key, x + w - c, y, c, c, sx + c + e, sy, c, c)) return false
    if (!txBlitPx(g, key, x, y + h - c, c, c, sx, sy + c + e, c, c)) return false
    if (!txBlitPx(g, key, x + w - c, y + h - c, c, c, sx + c + e, sy + c + e, c, c)) return false
    if (!txBlitPx(g, key, x + c, y, mw, c, sx + c, sy, e, c)) return false
    if (!txBlitPx(g, key, x + c, y + h - c, mw, c, sx + c, sy + c + e, e, c)) return false
    if (!txBlitPx(g, key, x, y + c, c, mh, sx, sy + c, c, e)) return false
    if (!txBlitPx(g, key, x + w - c, y + c, c, mh, sx + c + e, sy + c, c, e)) return false
    return txBlitPx(g, key, x + c, y + c, mw, mh, sx + c, sy + c, e, e)
  }
  function txNineSlate(g, name, x, y, w, h) {
    return txNineReg(g, 'frame', N9[name], x, y, w, h)
  }
  function txThreeSlate(g, name, x, y, w, h) {
    return txThreeReg(g, 'frame', S3[name], x, y, w, h)
  }
  function txThreeReg(g, key, reg, x, y, w, h) {
    if (!reg) return false
    var sx = reg[0], sy = reg[1], sw = reg[2], sh = reg[3], cap = reg[4]
    x = Math.round(x); y = Math.round(y); w = Math.round(w); h = Math.round(h)
    if (w <= 0 || h <= 0) return true
    if (w < 2 * cap + 2) return txBlitPx(g, key, x, y, w, h, sx, sy, sw, sh)
    if (!txBlitPx(g, key, x, y, cap, h, sx, sy, cap, sh)) return false
    if (!txBlitPx(g, key, x + w - cap, y, cap, h, sx + sw - cap, sy, cap, sh)) return false
    return txBlitPx(g, key, x + cap, y, w - 2 * cap, h, sx + cap, sy, sw - 2 * cap, sh)
  }
  // 48x48 아이콘 (chat_slate/icons.png) — 우클릭 메뉴 전용
  function txIcon(g, name, x, y, s) {
    var reg = IC[name]
    if (!reg) return false
    return txBlitPx(g, 'icons', x, y, s, s, reg[0], reg[1], reg[2], reg[3])
  }

  // chat_chb/icons.png 48x48 셀 아이콘 — 흰 글리프를 argb 색으로 곱해 그린다
  //   alphaMul(선택): 0~1 — 호버 미리보기 카드 페이드 인 (기본 1)
  function chbIcon(g, name, x, y, s, argb, alphaMul) {
    if (!TX.tried) txInit()
    var rl = TX.map.chbIcons
    if (!rl) return false
    var idx = CS.ICON[name]
    if (idx === undefined) return false
    var col = argb === undefined ? C_WHITE : (argb | 0)
    var r = ((col >> 16) & 255) / 255
    var gg = ((col >> 8) & 255) / 255
    var b = (col & 255) / 255
    var a = ((col >>> 24) & 255) / 255 * curFade * (alphaMul === undefined ? 1 : alphaMul)
    return rawBlit(g, rl, x, y, s, s, idx * 48, 0, 48, 48, 912, 48, r, gg, b, a)
  }

  // 콘 이미지 — 48x48 또는 48x48xN 세로 스프라이트시트
  //   alphaMul(선택): 0~1 — 호버 미리보기 카드 페이드 인 (기본 1)
  function conBlit(g, pack, idx, x, y, size, frame, alphaMul) {
    var ic = CS.packIcon(pack, idx)
    if (!ic) return false
    var rl = conRl(pack, idx)
    if (!rl) return false
    var frames = Math.max(1, Math.floor(Number(ic.frames) || 1))
    var f = Math.floor(Number(frame) || 0) % frames
    if (f < 0) f = 0
    var am = alphaMul === undefined ? 1 : alphaMul
    return rawBlit(g, rl, x, y, size, size, 0, f * 48, 48, 48, 48, 48 * frames, 1, 1, 1, curFade * am)
  }
  function conFrameOf(ic, t) {
    var frames = Math.max(1, Math.floor(Number(ic.frames) || 1))
    if (frames <= 1) return 0
    var fps = clamp(Math.floor(Number(ic.fps) || 8), 1, 30)
    return Math.floor((t / 1000) * fps) % frames
  }

  // ══════════════════════════════════════════════
  // 그리기 기본
  // ══════════════════════════════════════════════
  function fillRect(g, x, y, w, h, col) {
    if (!(w > 0) || !(h > 0)) return
    try { g.fill(Math.round(x), Math.round(y), Math.round(x + w), Math.round(y + h), col | 0) } catch (e) {}
  }
  function boxBorder(g, x, y, w, h, col) {
    fillRect(g, x, y, w, 1, col)
    fillRect(g, x, y + h - 1, w, 1, col)
    fillRect(g, x, y, 1, h, col)
    fillRect(g, x + w - 1, y, 1, h, col)
  }
  function ringRect(g, x, y, w, h, col, t) {
    if (!(t > 0)) t = 1
    fillRect(g, x, y, w, t, col)
    fillRect(g, x, y + h - t, w, t, col)
    fillRect(g, x, y + t, t, h - 2 * t, col)
    fillRect(g, x + w - t, y + t, t, h - 2 * t, col)
  }

  var DRAW_STR_SIG = 'drawString(net.minecraft.client.gui.Font,java.lang.String,int,int,int,boolean)'
  var DRAW_COMP_SIG = 'drawString(net.minecraft.client.gui.Font,net.minecraft.network.chat.Component,int,int,int,boolean)'

  function componentOf(s, bold) {
    var t = Text.of(String(s === undefined || s === null ? '' : s))
    if (bold) { try { t = t.bold() } catch (e) {} }
    return t
  }
  function drawTxt(g, font, s, x, y, col, shadow, bold) {
    var str = String(s === undefined || s === null ? '' : s)
    if (!str) return
    var x0 = Math.round(x)
    var y0 = Math.round(y)
    var c = col | 0
    var sh = !!shadow
    if (bold) {
      try {
        if (typeof g[DRAW_COMP_SIG] === 'function') {
          g[DRAW_COMP_SIG](font, componentOf(str, true), x0, y0, c, sh)
          return
        }
      } catch (e1) {}
    }
    try {
      if (typeof g[DRAW_STR_SIG] === 'function') {
        g[DRAW_STR_SIG](font, str, x0, y0, c, sh)
        if (bold) g[DRAW_STR_SIG](font, str, x0 + 1, y0, c, false)
        return
      }
    } catch (e2) {}
    try {
      g.drawString(font, str, x0, y0, c, sh)
      if (bold) g.drawString(font, str, x0 + 1, y0, c, false)
    } catch (e3) {}
  }
  function tw(font, s, bold) {
    var str = String(s === undefined || s === null ? '' : s)
    if (!str) return 0
    if (bold) {
      try { return Number(font.width(componentOf(str, true))) } catch (e1) {}
    }
    try { return Number(font.width(str)) } catch (e2) {}
    return str.length * 6
  }
  function charW(font, ch) {
    var w = CHW[ch]
    if (w === undefined) {
      try { w = Number(font.width(ch)) } catch (e) { w = 6 }
      if (!(w > 0)) w = 6
      CHW[ch] = w
    }
    return w
  }
  function drawTxtR(g, font, s, right, y, col, shadow, bold) {
    drawTxt(g, font, s, right - tw(font, s, bold), y, col, shadow, bold)
  }
  function drawTxtC(g, font, s, cx, y, col, shadow, bold) {
    drawTxt(g, font, s, Math.round(cx - tw(font, s, bold) / 2), y, col, shadow, bold)
  }
  function fitText(font, s, maxW, bold) {
    var str = String(s === undefined || s === null ? '' : s)
    if (maxW <= 0) return ''
    if (tw(font, str, bold) <= maxW) return str
    var out = ''
    for (var i = 0; i < str.length; i++) {
      if (tw(font, out + str.charAt(i) + '..', bold) > maxW) break
      out += str.charAt(i)
    }
    return out.length > 0 ? out + '..' : ''
  }

  // 색 도구
  function toArgb(r, g, b) {
    var ri = Math.round(clamp(r, 0, 255)), gi = Math.round(clamp(g, 0, 255)), bi = Math.round(clamp(b, 0, 255))
    return (0xFF000000 | (ri << 16) | (gi << 8) | bi) | 0
  }
  function rgbOf(argb) { return [(argb >> 16) & 255, (argb >> 8) & 255, argb & 255] }
  function shadeInt(argb, k) {
    var c = rgbOf(argb)
    return toArgb(c[0] * k, c[1] * k, c[2] * k)
  }
  function withAlpha(argb, a) {
    return ((clamp(Math.round(a), 0, 255) << 24) | (argb & 0xFFFFFF)) | 0
  }
  function mcColorInt(name) {
    switch (String(name || '')) {
      case 'black': return (0xFF000000 | 0)
      case 'dark_blue': return (0xFF0000AA | 0)
      case 'dark_green': return (0xFF00AA00 | 0)
      case 'dark_aqua': return (0xFF00AAAA | 0)
      case 'dark_red': return (0xFFAA0000 | 0)
      case 'dark_purple': return (0xFFAA00AA | 0)
      case 'gold': return (0xFFFFAA00 | 0)
      case 'gray': return (0xFFAAAAAA | 0)
      case 'dark_gray': return (0xFF555555 | 0)
      case 'blue': return (0xFF5555FF | 0)
      case 'green': return (0xFF55FF55 | 0)
      case 'aqua': return (0xFF55FFFF | 0)
      case 'red': return (0xFFFF5555 | 0)
      case 'light_purple': return (0xFFFF55FF | 0)
      case 'yellow': return (0xFFFFFF55 | 0)
      case 'white': return (0xFFFFFFFF | 0)
    }
    // 확장 칭호 팔레트 (startup Profile_Shared_v1.js TITLE_COLORS · 28색) — 바닐라 16색 밖의 hex 색
    var tk = String(name || '')
    if (tk && SHARED) {
      if (SHARED.TITLE_COLOR_HEX && Object.prototype.hasOwnProperty.call(SHARED.TITLE_COLOR_HEX, tk)) {
        return (0xFF000000 | (SHARED.TITLE_COLOR_HEX[tk] | 0)) | 0
      }
      if (SHARED.TITLE_COLORS) {
        for (var ti = 0; ti < SHARED.TITLE_COLORS.length; ti++) {
          if (SHARED.TITLE_COLORS[ti].id === tk) return (0xFF000000 | (SHARED.TITLE_COLORS[ti].hex | 0)) | 0
        }
      }
    }
    return 0
  }
  function colorInt(id) {
    var cid = String(id || 'white')
    if (SHARED && SHARED.CHAT_COLORS) {
      for (var i = 0; i < SHARED.CHAT_COLORS.length; i++) {
        if (SHARED.CHAT_COLORS[i].id === cid) return (0xFF000000 | (SHARED.CHAT_COLORS[i].hex | 0)) | 0
      }
    }
    var v = mcColorInt(cid)
    return v || C_WHITE
  }

  // ══════════════════════════════════════════════
  // 화면 · 이벤트 도우미
  // ══════════════════════════════════════════════
  function isChat(s) {
    if (!s) return false
    if (ChatScreenCls) { try { return s instanceof ChatScreenCls } catch (e) {} }
    try { return String(s).indexOf('ChatScreen') >= 0 } catch (e2) {}
    return false
  }
  function evScreen(e) {
    try { if (e && e.getScreen) return e.getScreen() } catch (x) {}
    try { if (e && e.screen) return e.screen } catch (x2) {}
    return null
  }
  function evGui(e) {
    try { if (e && e.getGuiGraphics) return e.getGuiGraphics() } catch (x) {}
    try { if (e && e.guiGraphics) return e.guiGraphics } catch (x2) {}
    return null
  }
  function evMouseX(e) {
    try { if (e && e.getMouseX) return num(e.getMouseX(), 0) } catch (x) {}
    try { if (e && e.mouseX !== undefined) return num(e.mouseX, 0) } catch (x2) {}
    return 0
  }
  function evMouseY(e) {
    try { if (e && e.getMouseY) return num(e.getMouseY(), 0) } catch (x) {}
    try { if (e && e.mouseY !== undefined) return num(e.mouseY, 0) } catch (x2) {}
    return 0
  }
  function evButton(e) {
    try { if (e && e.getButton) return Math.floor(num(e.getButton(), 0)) } catch (x) {}
    try { if (e && e.button !== undefined) return Math.floor(num(e.button, 0)) } catch (x2) {}
    return 0
  }
  function evScrollY(e) {
    try { if (e && typeof e.getScrollDeltaY === 'function') return num(e.getScrollDeltaY(), 0) } catch (x) {}
    try { if (e && typeof e.getScrollDelta === 'function') return num(e.getScrollDelta(), 0) } catch (x1) {}
    try { if (e && e.scrollDeltaY !== undefined) return num(e.scrollDeltaY, 0) } catch (x2) {}
    try { if (e && e.deltaY !== undefined) return num(e.deltaY, 0) } catch (x3) {}
    return 0
  }
  function evDragX(e) {
    try { if (e && typeof e.getDragX === 'function') return num(e.getDragX(), 0) } catch (x) {}
    try { if (e && e.dragX !== undefined) return num(e.dragX, 0) } catch (x2) {}
    return 0
  }
  function evDragY(e) {
    try { if (e && typeof e.getDragY === 'function') return num(e.getDragY(), 0) } catch (x) {}
    try { if (e && e.dragY !== undefined) return num(e.dragY, 0) } catch (x2) {}
    return 0
  }
  function strOf(v) {
    if (v === null || v === undefined) return ''
    try { if (typeof v.getString === 'function') return String(v.getString()) } catch (e) {}
    try { return String(v) } catch (e2) {}
    return ''
  }
  var myNameCache = ''
  function myName() {
    if (myNameCache) return myNameCache
    var n = ''
    try { n = strOf(mc.player.getGameProfile().getName()) } catch (e1) {}
    if (!n) { try { n = strOf(mc.player.getName()) } catch (e2) {} }
    if (!n) { try { n = strOf(mc.player.username) } catch (e3) {} }
    if (!n) { try { n = strOf(mc.player.getScoreboardName()) } catch (e4) {} }
    myNameCache = n
    return n
  }
  function hud() {
    try { return mc.gui.getChat() } catch (e) {}
    try { return mc.inGameHud.getChatHud() } catch (e2) {}
    return null
  }
  function hit(mx, my, r) {
    return !!r && mx >= r.x && mx < r.x + r.w && my >= r.y && my < r.y + r.h
  }
  function nbtStr(data, key, defVal) {
    if (!data) return defVal === undefined ? '' : defVal
    var s = ''
    try { if (typeof data.getString === 'function') s = String(data.getString(key) || '') } catch (e) { s = '' }
    if (!s) { try { s = String(data[key] || '') } catch (e2) { s = '' } }
    if (s.length >= 2 && s.charAt(0) === '"' && s.charAt(s.length - 1) === '"') s = s.substring(1, s.length - 1)
    return s || (defVal === undefined ? '' : defVal)
  }
  function nbtInt(data, key, defVal) {
    if (!data) return defVal
    try { if (typeof data.contains === 'function' && data.contains(key)) return Math.floor(Number(data.getDouble(key))) } catch (e) {}
    var s = nbtStr(data, key, '')
    var n = Number(s)
    return isNaN(n) ? defVal : Math.floor(n)
  }

  // ══════════════════════════════════════════════
  // 설정 — 게임 폴더 루트 raks_chat_prefs.json (commons-io FileUtils)
  // ══════════════════════════════════════════════
  var DEF = CS.DEFAULTS
  var prefs = {
    ver: 1,
    opacityOpen: DEF.opacityOpen,
    panelW: DEF.panelW,
    panelH: DEF.panelH,
    tab: DEF.tab,
    pack: DEF.pack
  }
  var prefsLoaded = false
  var prefsSaveAt = 0
  var prefsWarned = false

  function prefsFile() {
    try {
      var base = mc.gameDirectory
      if (!base) return null
      var p = base.toPath().resolve(CS.PREFS_FILE)
      return p.toFile()
    } catch (e) { return null }
  }
  function prefsLoad() {
    if (prefsLoaded) return
    prefsLoaded = true
    try {
      var f = prefsFile()
      if (!f || !FileUtilsCls || !f.exists()) return
      var text = String(FileUtilsCls.readFileToString(f, 'UTF-8') || '')
      if (!text) return
      var data = null
      try { data = JSON.parse(text) } catch (eP) { data = null }
      if (!data || typeof data !== 'object') return
      var n
      n = Number(data.opacityOpen); if (isFinite(n)) prefs.opacityOpen = Math.round(clamp(n, 0, 100))
      n = Number(data.panelW); if (isFinite(n)) prefs.panelW = Math.round(clamp(n, 260, 900))
      n = Number(data.panelH); if (isFinite(n)) prefs.panelH = Math.round(clamp(n, 140, 600))
      n = Number(data.tab); if (isFinite(n) && n >= 0 && n <= 4) tab = Math.floor(n)
      if (typeof data.pack === 'string' && CS.packById(data.pack)) prefs.pack = data.pack
    } catch (e) { logOnce('prefsLoad', e) }
  }
  function prefsJson() {
    return '{\n' +
      '  "ver": 1,\n' +
      '  "opacityOpen": ' + Math.round(prefs.opacityOpen) + ',\n' +
      '  "panelW": ' + Math.round(prefs.panelW) + ',\n' +
      '  "panelH": ' + Math.round(prefs.panelH) + ',\n' +
      '  "tab": ' + Math.floor(tab) + ',\n' +
      '  "pack": "' + String(prefs.pack).replace(/"/g, '') + '"\n' +
      '}\n'
  }
  function prefsSave() {
    try {
      var f = prefsFile()
      if (!f || !FileUtilsCls) {
        if (!prefsWarned) { prefsWarned = true; console.warn(TAG + '채팅 설정을 저장할 수 없습니다 (게임 폴더/FileUtils 없음)') }
        return false
      }
      FileUtilsCls.writeStringToFile(f, prefsJson(), 'UTF-8', false)
      prefsSaveAt = nowMs()
      return true
    } catch (e) {
      logOnce('prefsSave', e)
      return false
    }
  }

  // ══════════════════════════════════════════════
  // 탭 · 메시지 모델
  // ══════════════════════════════════════════════
  var TAB_ALL = 0, TAB_GENERAL = 1, TAB_PARTY = 2, TAB_WHISPER = 3, TAB_SYS = 4
  var TAB_LABELS = ['전체', '일반', '파티', '귓속말', '시스템']
  var tab = TAB_ALL
  var lastWhisper = { name: '', nick: '' }
  var arch = []
  var recent = []            // 닫힘 오버레이용 최근 줄 (최신 0번)
  var ARCH_MAX = 100
  var entrySeq = 0
  var scrollOffset = 0       // px (0 = 최신)
  var openHits = []          // 열림 창의 이름 히트박스 (마지막 렌더 기준 · 화면 좌표)
  var openPanelRect = null
  var defsVer = 0
  var titleDefs = {}         // 칭호 이름 → { color1, color2 }  (관리자 정의 고정값만 · color2 '' = 단색)
  var ownedPacks = {}        // 팩 id → true (서버 con_owned_res)
  var syncedOnce = false
  var syncAt = 0
  var vanillaCleared = false

  function clearVanilla() {
    var c = hud()
    if (!c) return false
    try { c.clearMessages(false); vanillaCleared = true; return true } catch (e) { return false }
  }

  function styleInsertion(st) {
    if (!st) return ''
    try {
      var v = st.getInsertion()
      return (v === null || v === undefined) ? '' : String(v)
    } catch (e) { return '' }
  }
  function compInsertion(comp) {
    if (!comp) return ''
    try { return styleInsertion(comp.getStyle()) } catch (e) { return '' }
  }
  function plainOf(comp) {
    try { return String(comp.getString()) } catch (e) { return '' }
  }
  function sibsOf(comp) {
    var out = []
    try {
      var s = comp.getSiblings()
      if (s) { for (var i = 0; i < s.size(); i++) out.push(s.get(i)) }
    } catch (e) {}
    return out
  }
  function styleColorInt(comp) {
    try {
      var st = comp.getStyle()
      var c = st.getColor()
      if (!c) return 0
      if (typeof c === 'string') return mcColorInt(c)
      try { var v = c.getValue(); if (typeof v === 'number') return (0xFF000000 | v) | 0 } catch (e1) {}
      try {
        var s = String(c.serialize())
        if (s.charAt(0) === '#') return (0xFF000000 | parseInt(s.substring(1), 16)) | 0
        var m = mcColorInt(s)
        if (m) return m
      } catch (e2) {}
      try { var m2 = mcColorInt(String(c.name())); if (m2) return m2 } catch (e3) {}
    } catch (e) {}
    return 0
  }

  function isVanillaWhisper(comp, t) {
    var key = ''
    try { if (comp && typeof comp.getKey === 'function') key = String(comp.getKey() || '') } catch (e1) { key = '' }
    if (!key) { try { key = String(comp.key || '') } catch (e2) { key = '' } }
    if (key === 'commands.message.display.incoming' || key === 'commands.message.display.outgoing') return true
    if (t.indexOf(' whispers to you: ') > 0) return true
    if (t.indexOf('You whisper to ') === 0) return true
    if (t.indexOf('귓속말을 보냈습니다') > 0) return true
    if (t.indexOf('귓속말: ') === 0 || t.indexOf('[귓속말]') === 0) return true
    return false
  }
  function findMark(comp, depth) {
    if (!comp || depth > 6) return ''
    var ins = compInsertion(comp)
    if (ins === 'chat:party' || ins === 'chat:whisper' || ins === 'chat:player') return ins
    if (ins === 'chat:adv_basic' || ins === 'chat:adv_mod') return ins
    var sibs = sibsOf(comp)
    for (var i = 0; i < sibs.length; i++) {
      var found = findMark(sibs[i], depth + 1)
      if (found) return found
    }
    return ''
  }
  function isPlayerIdMark(ins) {
    return !!ins && ins.indexOf('chat:') !== 0 && /^[A-Za-z0-9_]{2,16}$/.test(ins)
  }
  function hasPlayerNameMark(comp, depth) {
    if (!comp || depth > 6) return false
    if (isPlayerIdMark(compInsertion(comp))) return true
    var sibs = sibsOf(comp)
    for (var i = 0; i < sibs.length; i++) {
      if (hasPlayerNameMark(sibs[i], depth + 1)) return true
    }
    return false
  }
  function walkNames(comp, depth, out) {
    if (!comp || depth > 6 || out.length >= 4) return
    if (isPlayerIdMark(compInsertion(comp))) out.push(comp)
    var sibs = sibsOf(comp)
    for (var i = 0; i < sibs.length; i++) walkNames(sibs[i], depth + 1, out)
  }

  var SYSTEM_TAGS = {
    '파티': 1, '귓속말': 1, '우편': 1, '우편함': 1, '청소': 1, '출석': 1, '거래': 1, '경매': 1,
    '상점': 1, '모루': 1, '강화': 1, '각인': 1, '감정': 1, '영토': 1, '생활': 1, '랭킹': 1,
    '서버': 1, '공지': 1, '알림': 1, '시스템': 1, '채팅': 1, '사냥': 1, '요리': 1, '채굴': 1,
    '제련': 1, '낚시': 1, '축산': 1, '농사': 1, 'Forge': 1, 'Engrave': 1, 'Appraise': 1,
    'Life': 1, 'Ranking': 1, 'Attendance': 1, 'Chunk': 1, 'Party': 1, 'Trade': 1, 'Mail': 1,
    'Exchange': 1, 'Shop': 1, 'Chat': 1, 'Voice': 1, 'Group': 1, 'FTB': 1, 'Server': 1, 'WorldEdit': 1
  }
  function looksLikeProfileChat(t) {
    if (!t) return false
    var idx = t.indexOf(' : ')
    if (idx <= 0 || idx > 36) return false
    var head = t.substring(0, idx)
    var body = t.substring(idx + 3)
    if (!body) return false
    if (head.charAt(0) === ' ') return false
    var rest = head
    if (rest.charAt(0) === '[') {
      var close = rest.indexOf('] ')
      if (close < 2 || close > 22) return false
      var tag = rest.substring(1, close)
      if (SYSTEM_TAGS[tag]) return false
      rest = rest.substring(close + 2)
    }
    rest = rest.replace(/^\s+|\s+$/g, '')
    if (!rest || rest.length > 16) return false
    if (rest.indexOf('[') >= 0 || rest.indexOf(']') >= 0) return false
    if (SYSTEM_TAGS[rest]) return false
    return /^[가-힣A-Za-z0-9_ ]+$/.test(rest)
  }
  function isPlayerChatEvent(event) {
    try { if (event && typeof event.getPlayerChatMessage === 'function') return true } catch (e1) {}
    try { if (event && typeof event.isSystem === 'function') return event.isSystem() === false } catch (e2) {}
    return false
  }
  function kindOf(comp, fromPlayer) {
    var ins = findMark(comp, 0)
    if (ins === 'chat:party') return 'party'
    if (ins === 'chat:whisper') return 'whisper'
    if (ins === 'chat:player') return 'chat'
    if (ins === 'chat:adv_basic') return 'adv_basic'
    if (ins === 'chat:adv_mod') return 'adv_mod'
    var t = plainOf(comp)
    if (t.indexOf('[파티] ') === 0 || t.indexOf('[파티]') === 0) return 'party'
    if (isVanillaWhisper(comp, t)) return 'whisper'
    if (t.charAt(0) === '<') {
      var gt = t.indexOf('> ')
      if (gt > 0 && t.substring(0, gt).indexOf(' @') > 0) return 'party'
      if (gt > 0) return 'chat'
    }
    if (fromPlayer) return 'chat'
    if ((t.indexOf('발전과제 [') >= 0 && t.indexOf('달성') >= 0) ||
        t.indexOf('has made the advancement [') >= 0 ||
        t.indexOf('has completed the challenge [') >= 0 ||
        t.indexOf('has reached the goal [') >= 0) return 'adv_mod'
    if (hasPlayerNameMark(comp, 0)) return 'chat'
    if (looksLikeProfileChat(t)) return 'chat'
    return 'system'
  }
  function allowed(kind) {
    if (tab === TAB_ALL) return kind !== 'adv_mod'
    if (tab === TAB_GENERAL) return kind === 'chat'
    if (tab === TAB_PARTY) return kind === 'party'
    if (tab === TAB_WHISPER) return kind === 'whisper'
    return kind === 'system' || kind === 'adv_basic' || kind === 'adv_mod'
  }
  function switchTab(i) {
    if (tab === i) return
    tab = i
    scrollOffset = 0
    closePop()
    closeConPop()
    kindLog('탭 → ' + TAB_LABELS[i] + ' · 보관 ' + arch.length + '줄')
  }
  function menuSetTab(i) {
    var t = Math.floor(Number(i) || 0)
    if (t !== TAB_ALL && t !== TAB_GENERAL && t !== TAB_PARTY && t !== TAB_WHISPER && t !== TAB_SYS) t = TAB_ALL
    if (tab === t) return true
    tab = t
    scrollOffset = 0
    try { closePop() } catch (e0) {}
    try { kindLog('메뉴 기본 탭 → ' + TAB_LABELS[t]) } catch (e2) {}
    return true
  }
  var menuTabApplied = false
  function applyMenuDefaultTab() {
    if (menuTabApplied) return false
    try {
      var mc0 = global.MenuCore
      if (mc0 && mc0.cli && !mc0.cli.cfgLoaded) return false
      menuTabApplied = true
      if (mc0 && typeof mc0.cfgInt === 'function') {
        var ids = mc0.CHAT_TAB_IDS || [0, 2, 4]
        var want = mc0.cfgInt('chatTab')
        var id = ids[want] === undefined ? 0 : ids[want]
        menuSetTab(id)
        return true
      }
    } catch (eM) {}
    return false
  }

  var dbgLeft = 8
  function dbg(msg) {
    if (dbgLeft <= 0) return
    dbgLeft--
    try { console.info(TAG + msg) } catch (e) {}
  }
  var kindLogLeft = 16
  function kindLog(msg) {
    if (kindLogLeft <= 0) return
    kindLogLeft--
    try { console.info(TAG + msg) } catch (e) {}
  }

  // ══════════════════════════════════════════════
  // 줄 모델 — 받은 Component 를 한 번만 파싱해 둔다
  // ══════════════════════════════════════════════
  function newSpeaker(id, nick, title, titleColor) {
    return { name: String(id || ''), nick: String(nick || id || ''), title: String(title || ''), titleColor: titleColor || 0, _cells: null }
  }
  function nameFromNode(node) {
    var id = compInsertion(node)
    var title = ''
    var nick = ''
    // 1.21.1 Component.getString() 은 자기 글자 + 자식(형제) 글자를 모두 이어 준다
    //   — 루트에 '[칭호] ' 가 들어 있는 이름 컴포넌트(Profile_Server buildProfileName)도 칭호를 잃지 않게 전체 글자를 읽는다
    var full = plainOf(node)
    if (full) {
      var t0 = String(full).replace(/^\s+|\s+$/g, '')
      if (t0.charAt(0) === '[') {
        var cl0 = t0.indexOf('] ')
        if (cl0 > 1) { title = t0.substring(1, cl0); nick = t0.substring(cl0 + 2) }
        else nick = t0
      } else nick = t0
    } else {
      var kids = sibsOf(node)
      for (var i = 0; i < kids.length; i++) {
        var t = plainOf(kids[i])
        if (!t) continue
        if (t.charAt(0) === '[') {
          var cl = t.indexOf('] ')
          if (cl > 1) { title = t.substring(1, cl); nick += t.substring(cl + 2) }
          else nick += t
        } else nick += t
      }
    }
    nick = String(nick).replace(/^\s+|\s+$/g, '')
    title = String(title).replace(/^\s+|\s+$/g, '')
    return newSpeaker(id, nick || id, title, 0)
  }
  function parseHeadText(head) {
    var h = String(head || '').replace(/^\s+|\s+$/g, '')
    var title = ''
    var nick = h
    if (h.charAt(0) === '[') {
      var cl = h.indexOf('] ')
      if (cl > 1) { title = h.substring(1, cl); nick = h.substring(cl + 2) }
    }
    nick = nick.replace(/^\s+|\s+$/g, '')
    if (!nick) return null
    return newSpeaker('', nick, title, 0)
  }
  function buildEntry(msg, kind, fromPlayer) {
    var raw = plainOf(msg)
    var e = {
      id: ++entrySeq, kind: kind, ts: nowMs(), sys: '', prefix: null,
      speaker: null, target: null, parts: [], rawBody: '', _L: null, _C: null
    }
    var isChatLike = (kind === 'chat' || kind === 'party' || kind === 'whisper')
    if (!isChatLike) { e.sys = raw; return e }
    if (kind === 'party') e.prefix = { s: '[파티]', col: C_GOLD }
    else if (kind === 'whisper') e.prefix = { s: '[귓속말]', col: C_LP }

    var nodes = []
    walkNames(msg, 0, nodes)
    var sp = null
    var tg = null
    if (nodes.length > 0) {
      sp = nameFromNode(nodes[0])
      if (nodes.length > 1 && kind === 'whisper') tg = nameFromNode(nodes[1])
    }
    var sepIdx = raw.indexOf(' : ')
    var bodyRaw = sepIdx >= 0 ? raw.substring(sepIdx + 3) : ''
    if (!sp) {
      if (sepIdx > 0 && bodyRaw) {
        var head = raw.substring(0, sepIdx)
        if (e.prefix) {
          var pat = e.prefix.s + ' '
          if (head.indexOf(pat) === 0) head = head.substring(pat.length)
        }
        sp = parseHeadText(head)
      }
      if (!sp) {
        // "<이름> 내용" 바닐라 형식
        if (raw.charAt(0) === '<') {
          var gt = raw.indexOf('> ')
          if (gt > 1) {
            sp = newSpeaker('', raw.substring(1, gt), '', 0)
            bodyRaw = raw.substring(gt + 2)
            e.parts = CS.parseConTokens(bodyRaw)
            e.speaker = sp
            e.rawBody = bodyRaw
            return e
          }
        }
        e.sys = raw
        return e
      }
    }
    e.speaker = sp
    e.target = tg
    e.rawBody = bodyRaw
    e.parts = CS.parseConTokens(bodyRaw)
    return e
  }
  function isSystemEntry(e) { return !!e.sys }

  // ══════════════════════════════════════════════
  // 칭호 색 — 관리자 정의 color1·color2 만 (유저 선택 색 무시 · 등급제 폐지)
  //   · color2 없음 → color1 단색 기본 (그라데이션·쉬머 없음)
  //   · color2 있음 → color1 ↔ color2 그라데이션 + 1.8초 흰빛 쉬머 스윕
  // ══════════════════════════════════════════════
  function titleBaseColorOf(sp) {
    if (sp.title) {
      var d = titleDefs[sp.title]
      if (d && d.color1) { var c = mcColorInt(d.color1); if (c) return c }
    }
    if (sp.colorOverride) return sp.colorOverride | 0
    return C_GOLD
  }
  function titleColor2Of(sp) {
    if (sp.color2Override) {
      var oc = mcColorInt(sp.color2Override)
      return oc ? rgbOf(oc) : null
    }
    if (!sp.title) return null
    var d = titleDefs[sp.title]
    if (!d || !d.color2) return null
    var c = mcColorInt(d.color2)
    if (!c) return null
    return rgbOf(c)
  }
  function setTitleDefs(rawMap) {
    var data = null
    try { data = JSON.parse(String(rawMap || '{}')) } catch (e) { data = null }
    if (!data || typeof data !== 'object') return false
    var next = {}
    for (var k in data) {
      if (!Object.prototype.hasOwnProperty.call(data, k)) continue
      var v = data[k]
      var c1 = ''
      var c2 = ''
      if (typeof v === 'string') {
        var cp = v.split('|')
        c1 = cp[0] ? String(cp[0]) : ''
        c2 = cp[1] ? String(cp[1]) : ''
      } else if (v && typeof v === 'object') {
        c1 = (v.color1 || v.color) ? String(v.color1 || v.color) : ''
        c2 = v.color2 ? String(v.color2) : ''
      }
      if (c1 && !mcColorInt(c1)) c1 = ''   // 모르는 값(예전 등급 문자열 포함) → 기본 금색 폴백
      if (c2 && !mcColorInt(c2)) c2 = ''   // 모르는 값 → 단색 기본
      next[String(k)] = { color1: c1, color2: c2 }
    }
    titleDefs = next
    defsVer++
    invalidateLayouts()
    return true
  }
  function invalidateLayouts() {
    var i
    for (i = 0; i < arch.length; i++) { arch[i]._L = null; arch[i]._C = null; if (arch[i].speaker) arch[i].speaker._cells = null; if (arch[i].target) arch[i].target._cells = null }
    for (i = 0; i < recent.length; i++) { var e = recent[i].e; if (e) { e._L = null; e._C = null; if (e.speaker) e.speaker._cells = null; if (e.target) e.target._cells = null } }
  }
  function requestTitleDefs(force) {
    var t = nowMs()
    if (!force && t - syncAt < CS.TITLE_REFRESH_MS) return
    if (!mc.player) return
    syncAt = t
    try {
      mc.player.sendData(CS.CH.TITLE_DEFS, {})
      mc.player.sendData(CS.CH.CON_SYNC, {})
    } catch (e) { logOnce('title_defs 요청', e) }
  }

  // ══════════════════════════════════════════════
  // 반짝이는 칭호(2색) — color1↔color2 글자 단위 보간 + 흰빛 스윕 (1.8초 주기)
  // ══════════════════════════════════════════════
  function titleCellsFor(sp, font) {
    var baseCol = titleBaseColorOf(sp)
    var c2rgb = titleColor2Of(sp)
    var two = !!c2rgb
    var c2key = two ? ((c2rgb[0] << 16) | (c2rgb[1] << 8) | c2rgb[2]) : -1
    var c = sp._cells
    if (c && c.two === two && c.base === baseCol && c.c2key === c2key && c.font === font) return c
    var tstr = '[' + sp.title + ']'
    var tot = 0
    var ws = []
    var i
    for (i = 0; i < tstr.length; i++) {
      var w = charW(font, tstr.charAt(i))
      ws.push(w)
      tot += w
    }
    var stops = null
    var hi = null
    if (two) {
      stops = [[0, rgbOf(baseCol)], [1, c2rgb]]
      hi = [255, 255, 255]
    }
    var cells = []
    var dx = 0
    for (i = 0; i < tstr.length; i++) {
      var t = tot > 0 ? (dx + ws[i] / 2) / tot : 0
      cells.push({ ch: tstr.charAt(i), dx: dx, w: ws[i], t: t })
      dx += ws[i]
    }
    sp._cells = { text: tstr, w: tot, cells: cells, two: two, stops: stops, hi: hi, base: baseCol, c2key: c2key, font: font }
    return sp._cells
  }
  function sampleStops(stops, t) {
    if (!stops || stops.length === 0) return [255, 255, 255]
    if (t <= stops[0][0]) return stops[0][1]
    var last = stops[stops.length - 1]
    if (t >= last[0]) return last[1]
    for (var i = 1; i < stops.length; i++) {
      var a = stops[i - 1], b = stops[i]
      if (t <= b[0]) {
        var k = (t - a[0]) / (b[0] - a[0] || 1)
        return [a[1][0] + (b[1][0] - a[1][0]) * k, a[1][1] + (b[1][1] - a[1][1]) * k, a[1][2] + (b[1][2] - a[1][2]) * k]
      }
    }
    return last[1]
  }
  function shimmerPhase(t) {
    var ms = CS.SHIMMER_MS || 1800
    var p = (t % ms) / ms
    if (p < 0) p += 1
    return p
  }
  function shimmerPos(phase) { return CS.SHIMMER_OFFSET + phase * CS.SHIMMER_REACH }
  function shimmerBand(t, phase) {
    var d = (t - shimmerPos(phase)) / CS.SHIMMER_WIDTH
    return Math.exp(-0.5 * d * d)
  }
  function shimmerColorAt(cell, stops, hi, phase) {
    var col = sampleStops(stops, cell.t)
    var b = shimmerBand(cell.t, phase) * 0.85
    return toArgb(col[0] + (hi[0] - col[0]) * b, col[1] + (hi[1] - col[1]) * b, col[2] + (hi[2] - col[2]) * b)
  }
  function drawTitleCells(g, font, sp, x, y, phase) {
    var c = sp._cells
    if (!c) return 0
    if (!c.two) {
      // 단색 기본 — 프레임·시간과 무관하게 color1 하나 (그라데이션·쉬머 없음)
      for (var i0 = 0; i0 < c.cells.length; i0++) {
        var cell0 = c.cells[i0]
        drawTxt(g, font, cell0.ch, x + cell0.dx, y, c.base, true, false)
      }
      return c.w
    }
    for (var i = 0; i < c.cells.length; i++) {
      var cell = c.cells[i]
      drawTxt(g, font, cell.ch, x + cell.dx, y, shimmerColorAt(cell, c.stops, c.hi, phase), true, false)
    }
    return c.w
  }

  // ══════════════════════════════════════════════
  // 열림 창 레이아웃 (CH-B)
  //  · 스크림은 RenderGuiEvent$Post, 내용은 ScreenEvent$Render$Post
  //  · 패널은 화면 왼쪽 아래(입력줄 위) · 기본 420x230 · 우상단 핸들로 크기 조절
  // ══════════════════════════════════════════════
  var PANEL_X = 8
  var MIN_W = 260
  var MIN_H = 80             // 최소 높이 — 헤더(16)+탭(14)+메시지 1~2줄(40)+입력줄 자리가 겹침 없이 남는 가장 낮은 높이 (2027-01-02 140 → 80)
  var ROW_FACE = 22
  var ROW_GAP = 4
  var TAB_ROW_H = 14
  var HEADER_H = 16
  var CON_SIZE = CS.CON_SIZE || 48

  // ── HUD 편집 이동 연동 (2027-01-02) ──────────────────────────
  //   'chat_overlay'(채팅 닫힘 오버레이) 위젯의 dx·dy 를 열린 채팅창에도 그대로 쓴다 → 편집에서 한 번 옮기면 닫힘·열림이 같은 자리.
  //   · 닫힘 오버레이는 pose translate+scale 이지만, 열린 패널은 모든 좌표(scissor·EditBox·자동완성 띠·팝업)를 실제 좌표로 계산하므로 dx·dy 만 쓴다.
  //     (scale 은 닫힘 오버레이 전용 — 열린 패널은 자체 크기 핸들로 조절하고, 배율 pose 를 주면 scissor 좌표와 EditBox 좌표가 어긋난다)
  //   · 패널 바깥 사각형(입력줄 포함 h+16)이 화면 [2, sw-2]×[2, sh-2] 안에 남도록 panelRect 에서 클램프한다.
  function chatHudOffset(sw, sh) {
    if (!HudEditApi || typeof HudEditApi.getOffset !== 'function') return { dx: 0, dy: 0 }
    try {
      var ww = num(sw, 0), hh = num(sh, 0)
      if (!(ww > 0)) ww = 640
      if (!(hh > 0)) hh = 360
      var off = HudEditApi.getOffset('chat_overlay', ww, hh)
      if (!off) return { dx: 0, dy: 0 }
      var dx = Number(off.dx), dy = Number(off.dy)
      if (!isFinite(dx)) dx = 0
      if (!isFinite(dy)) dy = 0
      return { dx: dx, dy: dy }
    } catch (e) { return { dx: 0, dy: 0 } }
  }

  // ── 바닐라 ChatScreen.height 보정 ──────────────────────────────
  //   바닐라 ChatScreen.render 는 입력줄 배경 띠를 `this.height - 14`, 명령어 자동완성 창(CommandSuggestions)을
  //   `this.height - 12` 기준(화면 맨 아래)으로 그리고, 자동완성 창 위치는 글자를 칠 때 updateCommandInfo 에서 계산한다.
  //   → 패널을 위로 옮기면 그 둘이 화면 맨 아래에 남아 따로 논다.
  //   → 채팅 화면이 열려 있는 동안만 ChatScreen.height 를 '패널 아래 기준선 + 18'(= 옮긴 입력줄 top + 14)로 바꿔 두면
  //      바닐라 띠·자동완성 창·명령어 안내가 모두 옮긴 입력줄 바로 뒤/위에 그대로 붙는다.
  //      (기본 자리에서는 높이가 화면 높이와 같아 아무 값도 바꾸지 않는다 · 채팅 닫힘/틱 안전망에서 원래 높이로 복원)
  //   · 바닐라 입력줄 배경 띠는 화면 전체 폭으로도 그려진다(ChatScreen.render 의 fill(2, height-14, width-2, height-2)).
  //     기본 자리(화면 맨 아래)에서는 자연스럽지만 패널을 위로 옮기면 화면 가로지르는 검은 띠가 남는다
  //     → 옮긴 동안만 width 도 4 로 줄여 띠 폭을 0 으로 만든다(우리 계산은 chatRealW 로 실제 폭을 쓴다).
  //   · 기본 자리에서는 높이·폭 둘 다 실제 값 그대로라 아무것도 바꾸지 않는다 · 채팅 닫힘/틱 안전망에서 원래 크기로 복원
  //   · 우리 계산은 chatRealW/H 로 실제 화면 크기를 쓴다.
  var chatVirt = null     // { s: screen, realW, realH, virtW, virtH }
  var CHAT_VIRT_W = 4
  function chatRealW(s) {
    if (s && chatVirt && chatVirt.s === s) return chatVirt.realW
    return num(s && s.width, 0)
  }
  function chatRealH(s) {
    if (s && chatVirt && chatVirt.s === s) return chatVirt.realH
    return num(s && s.height, 0)
  }
  function restoreChatVirtualHeight(onlyS) {
    if (!chatVirt) return
    if (onlyS && chatVirt.s !== onlyS) return
    var v = chatVirt
    chatVirt = null
    try { if (v.s && num(v.s.height, 0) === v.virtH) v.s.height = v.realH } catch (e0) {}
    try { if (v.s && num(v.s.width, 0) === v.virtW) v.s.width = v.realW } catch (e0b) {}
  }
  function syncChatVirtualHeight(s) {
    if (!s || !isChat(s)) { restoreChatVirtualHeight(null); return }
    var curH = num(s.height, 0)
    var curW = num(s.width, 0)
    var realH = curH, realW = curW
    if (chatVirt) {
      if (chatVirt.s === s && curH === chatVirt.virtH && curW === chatVirt.virtW) { realH = chatVirt.realH; realW = chatVirt.realW }
      else if (chatVirt.s === s) { chatVirt = null }          // 창 크기 변경 등으로 실제 크기가 새로 들어옴
      else { restoreChatVirtualHeight(null); chatVirt = null }
    }
    if (!(realH > 0) || !(realW > 0)) {
      try {
        var win = mc.getWindow()
        if (!(realW > 0)) realW = num(win.getGuiScaledWidth(), 0)
        if (!(realH > 0)) realH = num(win.getGuiScaledHeight(), 0)
      } catch (eW) {}
    }
    if (!(realW > 0)) realW = 320
    if (!(realH > 0)) realH = 240
    // 실제 크기 기준으로 패널을 계산하기 위해 잠시 실제 크기를 기록해 둔다
    chatVirt = { s: s, realW: realW, realH: realH, virtW: realW, virtH: realH }
    var p = null
    try { p = panelRect(s) } catch (eP) { p = null }
    var vh = p ? Math.round(p.y + p.h + 18) : realH
    if (!(vh > 20) || vh === realH) {
      chatVirt = null
      try { if (num(s.height, 0) !== realH) s.height = realH } catch (eR) {}
      try { if (num(s.width, 0) !== realW) s.width = realW } catch (eR2) {}
      return
    }
    try { s.height = vh } catch (eS) {}
    if (num(s.height, 0) !== vh) { chatVirt = null; return }
    chatVirt.virtH = vh
    // 옮긴 동안 바닐라 전체폭 입력줄 배경 띠를 없앤다 (width-2 == 2 → 폭 0)
    try { s.width = CHAT_VIRT_W } catch (eSW) {}
    chatVirt.virtW = num(s.width, 0) === CHAT_VIRT_W ? CHAT_VIRT_W : realW
  }

  // 패널 크기 한계 — panelRect 와 크기조절 드래그가 같은 값을 쓴다
  function panelBounds(s) {
    var sw = chatRealW(s)
    var sh = chatRealH(s)
    if (!(sw > 0)) sw = 320
    if (!(sh > 0)) sh = 240
    // 아주 작은 GUI(480x270 · GUI 배율 2 = 240x135 등)에서도 패널이 화면 밖으로 넘치지 않게 최소 크기를 화면에 맞춘다
    var minW = Math.min(MIN_W, Math.max(80, sw - 4))
    var minH = Math.min(MIN_H, Math.max(40, sh - 22))
    var maxW = Math.max(minW, sw - PANEL_X * 2)
    var maxH = Math.max(minH, sh - 56)
    return { sw: sw, sh: sh, minW: minW, minH: minH, maxW: maxW, maxH: maxH }
  }
  function panelRect(s) {
    var b = panelBounds(s)
    var sw = b.sw, sh = b.sh
    var w = clamp(Math.round(num(prefs.panelW, DEF.panelW)), b.minW, b.maxW)
    var h = clamp(Math.round(num(prefs.panelH, DEF.panelH)), b.minH, b.maxH)
    var mv = chatHudOffset(sw, sh)
    var x = PANEL_X + mv.dx
    if (x + w > sw - 2) x = sw - 2 - w
    if (x < 2) x = 2
    // 아래 기준선 — 기본은 화면 아래 18px 위(바깥 사각형 아래 = 화면 아래 2px) · HUD 편집 오프셋 dy 만큼 같이 움직인다
    var bottom = sh - 18 + mv.dy
    if (bottom > sh - 18) bottom = sh - 18
    if (bottom < h + 2) bottom = h + 2
    // 명령어 자동완성(/) 띠를 비울 자리가 모자라면 그 동안만 패널을 위로 잠간 늘린다
    // (저장된 prefs.panelH 는 그대로 — 입력을 끝내면 원래 크기로 돌아온다 · 아래 기준선은 그대로 두고 위로만 늘린다)
    try {
      var sb = suggestionBand(s)
      if (sb && sb.h > 0) {
        var needH = sb.h + 70     // 띠 + 최신 1줄(얼굴 22 + 간격 4) 이상은 보이게
        if (needH > b.maxH) needH = b.maxH
        if (needH > bottom - 2) needH = bottom - 2
        if (h < needH) h = needH
      }
    } catch (eBand) {}
    var y = bottom - h
    if (y < 2) y = 2
    if (y + h > sh - 18) y = Math.max(2, sh - 18 - h)
    return { x: x, y: y, w: w, h: h, bottom: y + h, sw: sw, sh: sh }
  }
  // 한 덩어리 채팅 위젯 바깥 사각형 — 헤더·탭·메시지·입력줄을 모두 감싼다(기본 자리에서는 아래 = 화면 아래 2px)
  // 스크림 배경은 정확히 이 사각형과 같은 자리에 그린다.
  function outerPanelRect(s) {
    var p = panelRect(s)
    var bottom = p.y + p.h + 16
    if (bottom > p.sh - 2) bottom = p.sh - 2
    if (bottom < p.y + 1) bottom = p.y + 1
    return { x: p.x, y: p.y, w: p.w, h: bottom - p.y, bottom: bottom, p: p }
  }
  function inputGeom(s) {
    var p = panelRect(s)
    var io = { x: p.x + 8, y: Math.round(p.y + p.h + 4), w: p.w - 16, h: 12, p: p, sh: p.sh }
    io.smiley = { x: io.x + io.w - 32, y: io.y + 1, w: 14, h: 12 }
    io.send = { x: io.x + io.w - 14, y: io.y + 1, w: 12, h: 12 }
    return io
  }
  function inputTagInfo(font) {
    var t = '[' + TAB_LABELS[tab] + ']'
    return { s: t, w: tw(font, t, false) }
  }
  function inputBoxGeom(s, font) {
    var io = inputGeom(s)
    var tg = inputTagInfo(font)
    var bx = Math.round(io.x + 4 + tg.w + 6)
    var bw = Math.round(io.w - (4 + tg.w + 6) - 36)
    if (bw < 16) bw = 16
    return { bx: bx, by: io.y + 2, bw: bw, io: io, tg: tg }
  }

  function sliderGeom(s, font) {
    var p = panelRect(s)
    var valTxt = String(Math.round(prefs.opacityOpen)) + '%'
    var vw = Math.max(16, tw(font, valTxt, false))
    var labelW = tw(font, '투명도', false)
    var hx = p.x + p.w - 16
    var hy = p.y + 3
    // 오른쪽부터 쌓는다: [투명도] [트랙 64] [XX%] [크기 핸들 10] — 모두 패널 안쪽(오른쪽 여백 24px)에 고정
    var valRight = p.x + p.w - 24
    var valX = valRight - vw
    var minValX = p.x + 8 + labelW + 8 + 16 + 6
    if (valX < minValX) valX = minValX
    var tx1 = valX - 6
    var trackW = 64
    var minTx0 = p.x + 8 + labelW + 8
    if (tx1 - trackW < minTx0) trackW = Math.max(12, tx1 - minTx0)
    var tx0 = tx1 - trackW
    var labelX = tx0 - 8 - labelW
    if (labelX < p.x + 8) labelX = p.x + 8
    var ty = p.y + 9
    var knobX = tx0 + Math.round((tx1 - tx0) * clamp(prefs.opacityOpen, 0, 100) / 100)
    return {
      labelX: labelX, labelW: labelW, tx0: tx0, tx1: tx1, ty: ty, knobX: knobX,
      valX: valX, valTxt: valTxt, valW: vw, hx: hx, hy: hy,
      hitSlider: { x: tx0 - 4, y: p.y + 2, w: trackW + 8, h: 14 },
      hitHandle: { x: hx - 1, y: hy - 1, w: 12, h: 12 }
    }
  }
  function tabRects(s, font) {
    var p = panelRect(s)
    var out = []
    var x = p.x + 8
    var y = p.y + HEADER_H + 1
    for (var i = 0; i < TAB_LABELS.length; i++) {
      var w = Math.max(22, tw(font, TAB_LABELS[i], false) + 12)
      out.push({ x: x, y: y, w: w, h: TAB_ROW_H, i: i })
      x += w + 2
    }
    return out
  }
  function msgArea(s) {
    var p = panelRect(s)
    return { x: p.x + 8, top: p.y + HEADER_H + TAB_ROW_H + 4, w: p.w - 24, h: p.h - HEADER_H - TAB_ROW_H - 10, p: p }
  }
  // 실제 텍스트 줄바꿈 폭 — 메시지 영역 폭과 같다 (x: p.x+8 ~ p.x+p.w-16)
  function chatWidth(s) { return msgArea(s).w }

  // ── 명령어 자동완성(/) 띠 ─────────────────────────────────────
  //  바닐라 CommandSuggestions 팝업은 입력줄(EditBox) 바로 위에 검은 상자로 떠서(최대 10줄 · 한 줄 12px)
  //  채팅 로그 자리를 덮었고, 그 위에 다시 그려지던 우리 메시지 줄이 자동완성 글자를 가렸다.
  //  입력이 '/' 로 시작하면 입력줄 바로 위에 자동완성 전용 띠를 비워 두고, 채팅 로그는 그 위에서만 그린다.
  var SUGG_ROW_H = 12
  var SUGG_MAX_ROWS = 10
  function childNodesOf(node) {
    var out = []
    if (!node) return out
    try {
      var col = node.getChildren()
      if (!col) return out
      var it = col.iterator()
      var guard = 0
      while (it.hasNext() && guard < 4096) { out.push(it.next()); guard++ }
    } catch (eC) {}
    return out
  }
  // '/' 뒤 첫 토큰(명령어 이름)과 맞는 클라이언트 명령어 수. 인자 자리(플레이어 이름 등)처럼 셀 수 없으면 -1.
  var SUGG_CACHE = { txt: null, rows: -1, at: 0 }
  function commandSuggestRows(txt) {
    var tnow = nowMs()
    if (SUGG_CACHE.txt === txt && tnow - SUGG_CACHE.at < 250) return SUGG_CACHE.rows
    var rows = -1
    try {
      var pl = mc.player
      var conn = pl ? pl.connection : null
      if (conn && typeof conn.getCommands === 'function') {
        var disp = conn.getCommands()
        var root = disp && typeof disp.getRoot === 'function' ? disp.getRoot() : null
        if (root) {
          var body = String(txt).substring(1)
          if (body.indexOf(' ') >= 0) {
            rows = -1
          } else {
            var tok = body.toLowerCase()
            var kids = childNodesOf(root)
            var n = 0
            for (var i = 0; i < kids.length; i++) {
              var nm = ''
              try { nm = String(kids[i].getName() || '') } catch (eN) { nm = '' }
              if (nm && nm.toLowerCase().indexOf(tok) === 0) n++
            }
            rows = n
          }
        }
      }
    } catch (eS) { rows = -1 }
    SUGG_CACHE.txt = txt
    SUGG_CACHE.rows = rows
    SUGG_CACHE.at = tnow
    return rows
  }
  function suggestionBand(s) {
    var txt = inputTextOf(s)
    if (!txt || txt.charAt(0) !== '/') return { active: false, rows: 0, h: 0 }
    var rows = commandSuggestRows(txt)
    if (rows < 0) rows = SUGG_MAX_ROWS      // 셀 수 없으면 최대(10줄)로 보수적으로 비워 둔다
    if (rows > SUGG_MAX_ROWS) rows = SUGG_MAX_ROWS
    var h = rows > 0 ? rows * SUGG_ROW_H + 4 : 0
    return { active: true, rows: rows, h: h }
  }
  // 메시지가 보이는 높이(자동완성 띠만큼 아래를 비운다)
  function msgViewH(s, a) {
    var band = suggestionBand(s)
    var h = a.h - band.h
    if (h < 16) h = Math.min(a.h, 16)
    return h
  }

  // ── 열림 줄 레이아웃 ──────────────────────────────────────────
  function layoutOpenRow(e, font, contentW) {
    if (e._L && e._L.cw === contentW && e._L.font === font && e._L.ver === defsVer) return e._L
    var L = { cw: contentW, font: font, ver: defsVer, h: 14, lines: [], hits: [], system: false, faceY: 0, faceS: ROW_FACE }
    if (e.sys) {
      L.system = true
      L.h = 14
      L.sysText = fitText(font, CS.stripConTokens(e.sys), Math.max(10, contentW - 16), false)
      e._L = L
      return L
    }
    var lines = []
    var line = { items: [], x: 0, h: 12 }
    lines.push(line)
    var curX = ROW_FACE + 6
    var startX = curX

    if (e.prefix) {
      var pw = tw(font, e.prefix.s, false)
      line.items.push({ t: 'text', s: e.prefix.s, x: curX, y: 0, col: e.prefix.col })
      curX += pw + 4
    }
    // 발화자 — [얼굴] → [칭호] → [닉네임] (등급 아이콘 없음)
    var sp = e.speaker
    var nameStart = curX
    if (sp.title) {
      var tc = titleCellsFor(sp, font)
      line.items.push({ t: 'title', sp: sp, x: curX, y: 0 })
      curX += tc.w + 4
    }
    var nick = sp.nick || sp.name || '?'
    line.items.push({ t: 'text', s: nick, x: curX, y: 0, col: C_TEXT })
    curX += tw(font, nick, false)
    if (sp.name) L.hits.push({ line: line, x0: nameStart, x1: curX, name: sp.name, nick: nick })
    // 귓속말 보낸 대상
    if (e.target) {
      line.items.push({ t: 'text', s: ' → ', x: curX, y: 0, col: C_DIM })
      curX += tw(font, ' → ', false)
      var tg = e.target
      var tStart = curX
      if (tg.title) {
        var ttc = titleCellsFor(tg, font)
        line.items.push({ t: 'title', sp: tg, x: curX, y: 0 })
        curX += ttc.w + 4
      }
      var tnick = tg.nick || tg.name || '?'
      line.items.push({ t: 'text', s: tnick, x: curX, y: 0, col: C_TEXT })
      curX += tw(font, tnick, false)
      if (tg.name) L.hits.push({ line: line, x0: tStart, x1: curX, name: tg.name, nick: tnick })
    }

    // 본문
    if (e.parts && e.parts.length > 0) {
      line.items.push({ t: 'text', s: ': ', x: curX, y: 0, col: C_DIM })
      curX += tw(font, ': ', false)
      var run = null
      for (var pi = 0; pi < e.parts.length; pi++) {
        var part = e.parts[pi]
        if (part.t === 'txt') {
          var str = String(part.s || '')
          for (var ci = 0; ci < str.length; ci++) {
            var ch = str.charAt(ci)
            if (ch === '\n' || ch === '\r') continue
            var cw = charW(font, ch)
            if (curX + cw > contentW && curX > startX) {
              if (run) { line.items.push(run); run = null }
              line = { items: [], x: 0, h: 12 }
              lines.push(line)
              curX = startX
            }
            if (!run) { run = { t: 'text', s: '', x: curX, y: 0, col: C_TEXT } }
            run.s += ch
            curX += cw
          }
          if (run) { line.items.push(run); run = null }
        } else if (part.t === 'con') {
          if (run) { line.items.push(run); run = null }
          if (curX + CON_SIZE > contentW && curX > startX) {
            line = { items: [], x: 0, h: 12 }
            lines.push(line)
            curX = startX
          }
          line.items.push({ t: 'con', pack: part.pack, idx: part.idx, x: curX, y: 0, s: CON_SIZE })
          curX += CON_SIZE + 2
          if (line.h < CON_SIZE) line.h = CON_SIZE
        }
      }
      if (run) line.items.push(run)
    }

    var flowH = 0
    for (var li = 0; li < lines.length; li++) {
      lines[li].top = flowH
      flowH += lines[li].h
    }
    var H = Math.max(ROW_FACE, flowH)
    L.flowH = flowH
    L.offset = Math.round((H - flowH) / 2)
    L.faceY = Math.round((H - ROW_FACE) / 2)
    L.h = H + ROW_GAP
    L.lines = lines
    L.h = Math.max(L.h, 22)
    e._L = L
    return L
  }

  // ── 열림 줄 그리기 ───────────────────────────────────────────
  function drawFace(g, name, x, y, s, isClosed) {
    var tex = (typeof skinOf === 'function') ? skinOf(name) : null
    var ok = false
    var px = Math.round(x), py = Math.round(y), ps = Math.round(s)
    if (tex && ps > 0) ok = faceBlit(g, tex, px, py, ps)
    if (!ok) {
      fillRect(g, x, y, s, s, C_BG_HI)
      fillRect(g, x + Math.round(s * 0.2), y + Math.round(s * 0.2), Math.round(s * 0.6), Math.round(s * 0.6), C_BORDER)
    }
    ringRect(g, px, py, ps, ps, (0x55FFFFFF | 0), 1)
  }
  function drawOpenItems(g, font, e, L, x0, rowTop, phase, tnow) {
    var li, ii, item, line, lineTop, iy
    for (li = 0; li < L.lines.length; li++) {
      line = L.lines[li]
      lineTop = rowTop + L.offset + line.top
      for (ii = 0; ii < line.items.length; ii++) {
        item = line.items[ii]
        if (item.t === 'text') {
          iy = lineTop + Math.round((line.h - 9) / 2) + (item.y || 0)
          drawTxt(g, font, item.s, x0 + item.x, iy, item.col, true, false)
        } else if (item.t === 'icon') {
          iy = lineTop + Math.round((line.h - item.s) / 2)
          chbIcon(g, item.icon, x0 + item.x, iy, item.s, item.col)
        } else if (item.t === 'title') {
          iy = lineTop + Math.round((line.h - 9) / 2)
          drawTitleCells(g, font, item.sp, x0 + item.x, iy, phase)
        } else if (item.t === 'con') {
          iy = lineTop + Math.round((line.h - item.s) / 2)
          var ic = CS.packIcon(item.pack, item.idx)
          conBlit(g, item.pack, item.idx, x0 + item.x, iy, item.s, ic ? conFrameOf(ic, tnow) : 0)
        }
      }
    }
  }

  function drawRowOpen(g, font, e, x0, rowTop, contentW, phase, tnow, mx, my) {
    var L = e._L
    if (!L) return
    if (L.system) {
      chbIcon(g, 'bell', x0 + 1, rowTop + Math.round((L.h - 10) / 2), 10, C_SYS)
      drawTxt(g, font, L.sysText || '', x0 + 15, rowTop + Math.round((L.h - 9) / 2), C_SYS, true, false)
      return
    }
    // 이름 위에 마우스 → 옅은 강조
    for (var hi = 0; hi < L.hits.length; hi++) {
      var hh = L.hits[hi]
      var hy = rowTop + L.offset + hh.line.top
      var hr = { x: x0 + hh.x0 - 2, y: hy - 1, w: hh.x1 - hh.x0 + 4, h: 12 }
      if (hit(mx, my, hr)) fillRect(g, hr.x, hr.y, hr.w, hr.h, C_SEL)
      openHits.push({ x: hr.x, y: hr.y, w: hr.w, h: hr.h, name: hh.name, nick: hh.nick })
    }
    drawFace(g, e.speaker.name, x0, rowTop + L.faceY, L.faceS, false)
    drawOpenItems(g, font, e, L, x0, rowTop, phase, tnow)
  }

  // ══════════════════════════════════════════════
  // 닫힘 오버레이 줄 레이아웃 (CH-B · 완전 플랫 · 2줄)
  // ══════════════════════════════════════════════
  var CLOSED_X = 8
  var CLOSED_BOTTOM = 40
  var CLOSED_W = 300
  var CLOSED_FACE = 18
  var CLOSED_INDENT = CLOSED_FACE + 6

  function layoutClosedRow(e, font, contentW) {
    if (e._C && e._C.cw === contentW && e._C.font === font && e._C.ver === defsVer) return e._C
    var L = { cw: contentW, font: font, ver: defsVer, h: 14, lines: [], system: false }
    if (e.sys) {
      L.system = true
      L.h = 14
      L.sysText = fitText(font, CS.stripConTokens(e.sys), Math.max(10, contentW - 16), false)
      e._C = L
      return L
    }
    var lines = []
    // 1줄 — [얼굴] [칭호] 닉네임
    var head = { items: [], x: CLOSED_INDENT, h: 12, top: 0 }
    lines.push(head)
    var curX = CLOSED_INDENT
    var sp = e.speaker
    if (sp.title) {
      var tc = titleCellsFor(sp, font)
      head.items.push({ t: 'title', sp: sp, x: curX, y: 0 })
      curX += tc.w + 3
    }
    var nick = sp.nick || sp.name || '?'
    head.items.push({ t: 'text', s: nick, x: curX, y: 0, col: C_TEXT })
    curX += tw(font, nick, false)
    if (e.prefix) {
      // 닫힘 오버레이에서는 앞에 작은 표식 대신 이름 뒤에 붙이지 않고 줄 맨 앞 여백에 그린다
      head.items.push({ t: 'text', s: e.prefix.s, x: 0, y: 0, col: e.prefix.col })
    }
    // 2줄 — 본문 (콘 48px 포함)
    var bodyTop = head.h
    var line = { items: [], x: 0, h: 12, top: bodyTop }
    lines.push(line)
    curX = CLOSED_INDENT
    var startX = CLOSED_INDENT
    var run = null
    if (e.parts && e.parts.length > 0) {
      for (var pi = 0; pi < e.parts.length; pi++) {
        var part = e.parts[pi]
        if (part.t === 'txt') {
          var str = String(part.s || '')
          for (var ci = 0; ci < str.length; ci++) {
            var ch = str.charAt(ci)
            if (ch === '\n' || ch === '\r') continue
            var cw = charW(font, ch)
            if (curX + cw > contentW && curX > startX) {
              if (run) { line.items.push(run); run = null }
              bodyTop += line.h
              line = { items: [], x: 0, h: 12, top: bodyTop }
              lines.push(line)
              curX = startX
            }
            if (!run) run = { t: 'text', s: '', x: curX, y: 0, col: C_TEXT }
            run.s += ch
            curX += cw
          }
          if (run) { line.items.push(run); run = null }
        } else if (part.t === 'con') {
          if (run) { line.items.push(run); run = null }
          if (curX + CON_SIZE > contentW && curX > startX) {
            bodyTop += line.h
            line = { items: [], x: 0, h: 12, top: bodyTop }
            lines.push(line)
            curX = startX
          }
          line.items.push({ t: 'con', pack: part.pack, idx: part.idx, x: curX, y: 0, s: CON_SIZE })
          curX += CON_SIZE + 2
          if (line.h < CON_SIZE) line.h = CON_SIZE
        }
      }
      if (run) line.items.push(run)
    }
    var total = 0
    for (var li = 0; li < lines.length; li++) total += lines[li].h
    L.lines = lines
    L.h = Math.max(CLOSED_FACE, total) + 2
    L.faceY = 1
    e._C = L
    return L
  }

  function drawClosedRow(g, font, e, x0, rowTop, phase, tnow) {
    var L = e._C
    if (!L) return
    if (L.system) {
      chbIcon(g, 'bell', x0 + 1, rowTop + 2, 10, C_SYS)
      drawTxt(g, font, L.sysText || '', x0 + 16, rowTop + 2, C_SYS, true, false)
      return
    }
    drawFace(g, e.speaker.name, x0, rowTop + L.faceY, CLOSED_FACE, true)
    for (var li = 0; li < L.lines.length; li++) {
      var line = L.lines[li]
      var lineTop = rowTop + line.top
      for (var ii = 0; ii < line.items.length; ii++) {
        var item = line.items[ii]
        if (item.t === 'text') {
          drawTxt(g, font, item.s, x0 + item.x, lineTop + Math.round((line.h - 9) / 2), item.col, true, false)
        } else if (item.t === 'icon') {
          chbIcon(g, item.icon, x0 + item.x, lineTop + Math.round((line.h - item.s) / 2), item.s, item.col)
        } else if (item.t === 'title') {
          drawTitleCells(g, font, item.sp, x0 + item.x, lineTop + Math.round((line.h - 9) / 2), phase)
        } else if (item.t === 'con') {
          var ic = CS.packIcon(item.pack, item.idx)
          conBlit(g, item.pack, item.idx, x0 + item.x, lineTop + Math.round((line.h - item.s) / 2), item.s, ic ? conFrameOf(ic, tnow) : 0)
        }
      }
    }
  }

  // ══════════════════════════════════════════════
  // 얼굴 스킨 (기존 유지 — 11인자 blit)
  // ══════════════════════════════════════════════
  var FACE_TEX = {}
  var FACE_TTL = 60000
  var FACE_NULL_TTL = 3000
  var DEFAULT_FACE_TEX = null
  function defaultFaceTex() {
    if (DEFAULT_FACE_TEX) return DEFAULT_FACE_TEX
    try {
      if (DefaultSkinCls && typeof DefaultSkinCls.getDefaultTexture === 'function') {
        var rl = DefaultSkinCls.getDefaultTexture()
        if (rl) DEFAULT_FACE_TEX = rl
      }
    } catch (eD) {}
    return DEFAULT_FACE_TEX
  }
  function skinOf(name) {
    var nm = String(name === undefined || name === null ? '' : name)
    // 이름을 못 읽어도 빈 네모 대신 기본(스티브) 얼굴을 그린다
    if (!nm) return defaultFaceTex()
    var c = FACE_TEX[nm]
    var now = tNow()
    if (c) {
      // 실제 스킨(textureUrl 있음)만 60초 캐시 · 기본 스킨/실패는 3초 뒤 다시 조회해 스킨이 늦게 붙어도 곧 바뀐다
      var ttl = c.real ? FACE_TTL : FACE_NULL_TTL
      if (now - c.at < ttl) return c.tex || null
    }
    var tex = null
    var real = false
    try {
      var conn = mc.getConnection()
      if (conn) {
        var info = null
        try { info = conn.getPlayerInfo(nm) } catch (e1) { info = null }
        if (info) {
          var skin = null
          try { skin = info.getSkin() } catch (e2) { skin = null }
          if (skin) {
            try { real = !!skin.textureUrl() } catch (eU) { real = false }
            try { tex = skin.texture() } catch (e3) { tex = null }
          }
        }
      }
    } catch (e) { tex = null }
    // 접속자 목록에 없거나 스킨을 못 받은 극단적인 경우에도 기본 스티브/알렉스 얼굴로 폴백
    if (!tex) { tex = defaultFaceTex(); real = false }
    FACE_TEX[nm] = { tex: tex || null, real: real, at: now }
    return tex || null
  }
  function tNow() { return nowMs() }
  function faceBlit(g, tex, px, py, ps) {
    if (!tex) return false
    try {
      return rawBlit(g, tex, px, py, ps, ps, 8, 8, 8, 8, 64, 64, 1, 1, 1, curFade)
    } catch (e) {
      logOnce('얼굴', e)
      return false
    }
  }

  // ══════════════════════════════════════════════
  // 우클릭 팝업 · 프로필 카드 (기존 차콜 슬레이트 — 동작 그대로)
  // ══════════════════════════════════════════════
  var PAD = 7, HEAD_H = 28, ROW_H = 14, SEP_H = 5, MENU_MIN_W = 138, EDGE = 3
  var POP_Z = 650
  var ASK_GUARD_MS = 350
  var WAIT_MS = 3000
  var ROWS = [
    { k: 'info', label: '정보 보기' },
    { k: 'invite', label: '파티 초대' },
    { k: 'sep', label: '' },
    { k: 'whisper', label: '귓속말' },
    { k: 'mail', label: '우편 보내기' },
    { k: 'trade', label: '거래 신청' }
  ]
  var INFO_W = 224
  var INFO_HEAD = 28
  var INFO_LINE = 11
  var FACE_FRAME = 24, FACE_SZ = 20
  var ROW_ICON = 12
  var ROW_TX = 22
  var pop = null
  var pending = null
  var MENU_FAIL_MAX = 2
  var MENU_BACKOFF_MS = 5000
  var menuFails = 0
  var menuBanUntil = 0
  function menuOff() { return nowMs() < menuBanUntil }
  function menuFail(where, e) {
    menuFails++
    logOnce('우클릭 메뉴 ' + where, e)
    if (menuFails >= MENU_FAIL_MAX) { menuFails = 0; menuBanUntil = nowMs() + MENU_BACKOFF_MS; closePop() }
  }
  function menuOk() { if (menuFails > 0) menuFails = menuFails - 1 }
  function menuTry(where, fn, defVal) {
    try { return fn() } catch (e) { menuFail(where, e); return defVal }
  }
  function closePop() { pop = null; pending = null }

  function blankPop(name, mx, my) {
    return {
      name: String(name), nick: String(name), title: '없음', titleColor: '', nickColor: 'white',
      life: 0, tier: '', skills: '', play: -1, party: '', partyN: 0, myParty: '', same: false, canInvite: false,
      owned: 0, ownedMax: 0, ready: false, failed: false, expired: false, litPending: false,
      mx: Math.floor(num(mx, 0)), my: Math.floor(num(my, 0)), lit: null,
      mode: 'menu', back: 'menu', ask: 0, x: 0, y: 0, w: 0, h: 0
    }
  }
  function openWho(name, mx, my) {
    if (!name || menuOff()) return false
    var p = blankPop(name, mx, my)
    pop = p
    pending = { name: p.name, mx: p.mx, my: p.my, at: nowMs(), lit: null }
    try { place(p, mc.screen, mc.font) } catch (ePl) { logOnce('팝업 배치', ePl) }
    dbg('우클릭 → ' + p.name + ' (chat:who 전송)')
    try {
      mc.player.sendData(CS.CH.WHO, { name: p.name })
    } catch (e) {
      menuFail('chat:who 전송', e)
      p.failed = true
    }
    return true
  }
  function prefillChat(text) {
    closePop()
    var t = String(text === undefined || text === null ? '' : text)
    if (!t) return false
    try {
      if (!ChatScreenCls) return false
      mc.setScreen(new ChatScreenCls(t))
      return true
    } catch (e) {
      logOnce('채팅 입력창 열기', e)
      return false
    }
  }
  function runCommand(cmd) {
    var text = String(cmd === undefined || cmd === null ? '' : cmd).replace(/^\s+|\s+$/g, '')
    if (!text) return false
    var conn = null
    try { if (mc.player) conn = mc.player.connection } catch (e0) { conn = null }
    if (!conn) { try { conn = mc.getConnection() } catch (e1) { conn = null } }
    var sent = false
    try { if (conn && typeof conn.sendCommand === 'function') { conn.sendCommand(text); sent = true } } catch (e2) { sent = false }
    if (!sent) {
      try { if (conn && typeof conn.sendUnsignedCommand === 'function') { conn.sendUnsignedCommand(text); sent = true } } catch (e3) { sent = false }
    }
    if (!sent) prefillChat('/' + text)
    return sent
  }
  function doWhisper(name) {
    var who = String(name === undefined || name === null ? '' : name)
    if (!who) return false
    dbg('메뉴 → 귓속말 ' + who)
    return prefillChat('/w ' + who + ' ')
  }
  function doMail(name) {
    var who = String(name === undefined || name === null ? '' : name)
    if (!who) return false
    closePop()
    var M = null
    try { M = global.Mail } catch (e0) { M = null }
    try {
      if (M && M.cli && typeof M.cli.newState === 'function' && typeof M.cli.openScreen === 'function') {
        var st = M.cli.newState()
        st.tab = M.TAB.WRITE
        st.toText = who
        st.openedAt = nowMs()
        M.cli.openScreen(st)
        dbg('메뉴 → 우편 쓰기 ' + who)
        try { if (mc.player) mc.player.sendData(M.CH.ACT, { act: M.ACT.REFRESH, tab: st.tab }) } catch (eR) { logOnce('우편 새로고침', eR) }
        return true
      }
    } catch (e) { logOnce('우편 쓰기 열기', e) }
    runCommand('우편함')
    return false
  }
  function doTrade(name) {
    var who = String(name === undefined || name === null ? '' : name)
    if (!who) return false
    closePop()
    dbg('메뉴 → 거래 신청 ' + who)
    return runCommand('거래 ' + who)
  }
  function nameParts(p) {
    var out = []
    var title = String(p.title || '')
    if (title && title !== '없음') out.push({ s: '[' + title + '] ', c: colorInt(p.titleColor || 'gold'), b: false })
    out.push({ s: String(p.nick || p.name || '?'), c: colorInt(p.nickColor || 'white'), b: false })
    return out
  }
  function drawFaceBox(g, name, x, y, ps) {
    var fr = ps + 4
    if (!txNineSlate(g, 'faceFrame', x, y, fr, fr)) {
      fillRect(g, x, y, fr, fr, C_BG_LO)
      boxBorder(g, x, y, fr, fr, C_BORDER)
    }
    drawFace(g, name, x + 2, y + 2, ps, false)
  }
  function subText(p) {
    if (!p.ready) return p.failed ? '정보 없음' : '불러오는 중'
    var life = Math.floor(Number(p.life) || 0)
    return '생활 Lv.' + life
  }
  function rowH(i) { return ROWS[i] && ROWS[i].k === 'sep' ? SEP_H : ROW_H }
  function menuHeight() {
    var h = PAD + HEAD_H + 2 + PAD
    for (var i = 0; i < ROWS.length; i++) h += rowH(i)
    return h
  }
  function rowRect(p, i) {
    var y = p.y + PAD + HEAD_H + 2
    for (var j = 0; j < i; j++) y += rowH(j)
    return { x: p.x + 5, y: y, w: p.w - 10, h: rowH(i) }
  }
  function selfOf(p) {
    var n = String(p && p.name ? p.name : '').toLowerCase()
    var me = String(myName() || '').toLowerCase()
    return !!n && !!me && n === me
  }
  function canInviteRow(p) {
    if (selfOf(p)) return false
    if (p.same) return false
    return !!p.canInvite
  }
  function onlineNow(p) {
    if (p.ready) return true
    if (p.failed) return false
    return true
  }
  function inviteBlockWhy(p) {
    if (selfOf(p)) return '본인'
    if (!p.ready) return p.failed ? '정보 없음' : '…'
    if (p.same) return '같은 파티'
    if (!p.myParty) return '파티 없음'
    return '권한 없음'
  }
  function rowOff(p, row) {
    var k = row && row.k ? String(row.k) : ''
    if (k === 'invite') return canInviteRow(p) ? '' : inviteBlockWhy(p)
    if (selfOf(p)) return '본인'
    if (k === 'whisper' || k === 'trade') return onlineNow(p) ? '' : '오프라인'
    return ''
  }
  function askRect(p, side) {
    var r = rowRect(p, 1)
    var half = Math.floor(r.w / 2)
    if (side === 0) return { x: r.x, y: r.y, w: half - 1, h: r.h }
    return { x: r.x + half + 1, y: r.y, w: r.w - half - 1, h: r.h }
  }
  function askReady(p) { return nowMs() - Number(p.ask || 0) >= ASK_GUARD_MS }
  function place(p, s, font) {
    p.mx = num(p.mx, 0)
    p.my = num(p.my, 0)
    var sw = chatRealW(s)
    var sh = chatRealH(s)
    if (!(sw > 0) || !(sh > 0)) { sw = 320; sh = 240 }
    if (p.mode === 'info') {
      p.w = INFO_W
      p.h = infoHeight(p)
    } else {
      var nameW = tw(font, String(p.nick || p.name || '?'), false)
      var ttl = String(p.title || '')
      if (p.ready && ttl && ttl !== '없음') {
        var tW = tw(font, '[' + ttl + ']', false)
        if (tW > nameW) nameW = tW
      }
      var subW = tw(font, subText(p), false)
      if (subW > nameW) nameW = subW
      p.w = Math.max(MENU_MIN_W, PAD + FACE_FRAME + 6 + nameW + PAD + 4)
      p.h = menuHeight()
    }
    var hintW = tw(font, '권한 없음', false)
    if (hintW < tw(font, '오프라인', false)) hintW = tw(font, '오프라인', false)
    var labelW = 0
    for (var ri = 0; ri < ROWS.length; ri++) {
      var lw = tw(font, ROWS[ri].label, false)
      if (lw > labelW) labelW = lw
    }
    var needW = ROW_TX + labelW + 8 + hintW + 8
    if (p.w < needW) p.w = needW
    var card = null
    try { if (isChat(s)) card = panelRect(s) } catch (eC) { card = null }
    if (card && p.mx >= card.x - 2 && p.mx <= card.x + card.w + 2 && p.my >= card.y - 2 && p.my <= card.y + card.h + 2) {
      var nx = card.x + card.w + 8
      if (nx + p.w <= sw - EDGE) {
        var ny = card.y + 8
        if (ny + p.h > sh - EDGE) ny = sh - EDGE - p.h
        if (ny < EDGE) ny = EDGE
        p.x = Math.floor(num(nx, EDGE))
        p.y = Math.floor(num(ny, EDGE))
        return
      }
    }
    p.x = p.mx + 2
    p.y = p.my - p.h - 2
    if (p.y < EDGE) p.y = p.my + 2
    if (p.x + p.w > sw - EDGE) p.x = p.mx - p.w - 2
    if (p.x < EDGE) p.x = EDGE
    if (p.x + p.w > sw - EDGE) p.x = Math.max(EDGE, sw - EDGE - p.w)
    if (p.y + p.h > sh - EDGE) p.y = Math.max(EDGE, sh - EDGE - p.h)
    if (p.y < EDGE) p.y = EDGE
    p.x = Math.floor(num(p.x, EDGE))
    p.y = Math.floor(num(p.y, EDGE))
  }
  function infoHeight(p) {
    return PAD + INFO_HEAD + 4 + 1 + 4 + INFO_LINE * 6 + 4 + 1 + 4 + ROW_H + PAD
  }
  function infoLineY(p, i) { return p.y + PAD + INFO_HEAD + 9 + i * INFO_LINE }
  function infoButtons(p) {
    var by = p.y + p.h - PAD - ROW_H
    var bw = Math.floor((p.w - 16) / 2)
    return {
      left: { x: p.x + 6, y: by, w: bw, h: ROW_H },
      right: { x: p.x + 10 + bw, y: by, w: p.w - 16 - bw, h: ROW_H }
    }
  }
  function playText(min) {
    var m = Math.floor(Number(min))
    if (isNaN(m) || m < 0) return '—'
    if (m < 60) return m + '분'
    var h = Math.floor(m / 60)
    var mm = m % 60
    if (h >= 24) {
      var d = Math.floor(h / 24)
      return d + '일 ' + (h % 24) + '시간'
    }
    return h + '시간' + (mm > 0 ? ' ' + mm + '분' : '')
  }
  function partyText(p) {
    if (!p.ready) return p.failed ? '정보 없음' : '…'
    var name = String(p.party || '')
    var n = Math.floor(Number(p.partyN) || 0)
    if (!name) return '없음'
    var out = name + (n > 0 ? ' · ' + n + '명' : '')
    if (p.same) out = '같은 파티 · ' + out
    return out
  }
  function drawShell(g, font, p) {
    if (!nineBlit(g, 'panel', p.x, p.y, p.w, p.h, 8)) {
      fillRect(g, p.x, p.y, p.w, p.h, C_BG)
      boxBorder(g, p.x, p.y, p.w, p.h, C_BORDER)
      boxBorder(g, p.x + 1, p.y + 1, p.w - 2, p.h - 2, (0x5559657A | 0))
    }
  }
  function drawHeader(g, font, p) {
    var fx = p.x + PAD
    var fy = p.y + PAD
    drawFaceBox(g, p.name, fx, fy, FACE_SZ)
    var tx = fx + FACE_FRAME + 6
    var avail = p.w - (tx - p.x) - PAD
    if (avail < 30) avail = 30
    var nick = String(p.nick || p.name || '?')
    drawTxt(g, font, fitText(font, nick, avail, false), tx, fy, colorInt(p.nickColor || 'white'), true, false)
    var title = String(p.title || '')
    if (p.ready) {
      if (title && title !== '없음') {
        drawTxt(g, font, fitText(font, '[' + title + ']', avail, false), tx, fy + 9, colorInt(p.titleColor || 'gold'), false, false)
      } else {
        drawTxt(g, font, '칭호 없음', tx, fy + 9, C_DIM2, false, false)
      }
    }
    var sub = subText(p)
    drawTxt(g, font, fitText(font, sub, avail, false), tx, fy + 18, p.ready ? C_GREEN : C_DIM2, false, false)
  }
  function rowIcon(k) {
    if (k === 'info') return 'info'
    if (k === 'invite') return 'invite'
    if (k === 'whisper') return 'whisper'
    if (k === 'mail') return 'mail'
    if (k === 'trade') return 'trade'
    return ''
  }
  function drawRowPlate(g, r, hov, off) {
    if (hov) {
      if (!txNineSlate(g, 'rowHover', r.x, r.y, r.w, r.h)) {
        fillRect(g, r.x, r.y, r.w, r.h, C_ROW_HOV)
        boxBorder(g, r.x, r.y, r.w, r.h, C_BORDER_HI)
      }
      return
    }
    if (off) fillRect(g, r.x, r.y, r.w, r.h, (0x14000000 | 0))
  }
  function drawRowIcon(g, k, r, off) {
    var ik = rowIcon(k)
    if (!ik) return
    if (!txIcon(g, ik, r.x + 6, r.y + 1, ROW_ICON)) {
      fillRect(g, r.x + 10, r.y + 5, 4, 4, off ? C_DIM2 : C_DIM)
    }
  }
  function drawMenu(g, font, p, mx, my) {
    var i, r, hov, off
    for (i = 0; i < ROWS.length; i++) {
      r = rowRect(p, i)
      if (ROWS[i].k === 'sep') {
        fillRect(g, r.x + 4, r.y + Math.floor(SEP_H / 2), r.w - 8, 1, C_LINE_SL)
        continue
      }
      off = rowOff(p, ROWS[i])
      hov = !off && hit(mx, my, r)
      drawRowPlate(g, r, hov, off)
      drawRowIcon(g, ROWS[i].k, r, off)
      drawTxt(g, font, ROWS[i].label, r.x + ROW_TX, r.y + 3, off ? C_DIM2 : (hov ? C_WHITE : C_TEXT), false, false)
      if (off) drawTxtR(g, font, off, r.x + r.w - 6, r.y + 3, C_DIM2, false, false)
    }
  }
  function drawAsk(g, font, p, mx, my) {
    var r0 = rowRect(p, 0)
    drawTxt(g, font, '파티에 초대할까요?', r0.x + 4, r0.y + 3, C_TEXT, false, false)
    for (var side = 0; side < 2; side++) {
      var r = askRect(p, side)
      var label = side === 0 ? '취소' : '초대'
      var hov = askReady(p) && hit(mx, my, r)
      if (side === 1) {
        if (!txNineSlate(g, hov ? 'btnTealH' : 'btnTeal', r.x, r.y, r.w, r.h)) {
          fillRect(g, r.x, r.y, r.w, r.h, C_TEAL_BG)
          boxBorder(g, r.x, r.y, r.w, r.h, hov ? C_TEAL_TXT : C_TEAL)
        }
        drawTxtC(g, font, label, r.x + Math.floor(r.w / 2), r.y + 3, C_TEXT, false, false)
      } else {
        if (!txNineSlate(g, hov ? 'btnSlateH' : 'btnSlate', r.x, r.y, r.w, r.h)) {
          fillRect(g, r.x, r.y, r.w, r.h, C_BG_HI)
          boxBorder(g, r.x, r.y, r.w, r.h, hov ? C_BORDER_HI : C_BORDER)
        }
        drawTxtC(g, font, label, r.x + Math.floor(r.w / 2), r.y + 3, hov ? C_TEAL_TXT : C_DIM, false, false)
      }
    }
  }
  function skillCells(p) {
    var text = String(p.skills || '')
    var parts = text.split('|')
    var out = []
    for (var i = 0; i < parts.length; i++) {
      var s = String(parts[i]).trim()
      if (s) out.push(s)
    }
    return out
  }
  function drawInfo(g, font, p, mx, my) {
    var i, y, cells, half, first, second
    var lx = p.x + 10, vx = p.x + 58
    drawHeader(g, font, p)
    drawTxtR(g, font, fitText(font, '@' + String(p.name || ''), 80, false), p.x + p.w - PAD, p.y + PAD + 18, C_DIM2, false, false)
    fillRect(g, p.x + PAD + 1, p.y + PAD + INFO_HEAD, p.w - (PAD + 1) * 2, 1, C_LINE_SL)
    var title = String(p.title || '없음')
    var titleLine = !p.ready ? '—' : (title && title !== '없음' ? '[' + title + ']' : '없음')
    y = infoLineY(p, 0)
    drawTxt(g, font, '착용 칭호', lx, y, C_DIM, false, false)
    drawTxt(g, font, titleLine, vx, y, title && title !== '없음' ? colorInt(p.titleColor || 'gold') : C_DIM, false, false)
    var ownedLine = p.ready ? '보유 칭호 ' + (Math.floor(Number(p.owned) || 0)) + ' / ' + (Math.floor(Number(p.ownedMax) || 0)) : '보유 칭호 —'
    drawTxtR(g, font, ownedLine, p.x + p.w - 10, y, C_DIM2, false, false)
    y = infoLineY(p, 1)
    drawTxt(g, font, '생활', lx, y, C_DIM, false, false)
    var lifeLine = p.ready ? 'Lv.' + (Math.floor(Number(p.life) || 0)) : 'Lv.—'
    if (p.ready && p.tier) lifeLine += ' · ' + String(p.tier)
    drawTxt(g, font, lifeLine, vx, y, C_GREEN, false, false)
    cells = skillCells(p)
    half = Math.ceil(cells.length / 2)
    if (cells.length > 0) {
      first = ''
      second = ''
      for (i = 0; i < cells.length; i++) {
        if (i < half) first += (first ? ' · ' : '') + cells[i]
        else second += (second ? ' · ' : '') + cells[i]
      }
      y = infoLineY(p, 2)
      drawTxt(g, font, fitText(font, first, p.w - 68, false), vx, y, C_DIM, false, false)
      if (second) {
        y = infoLineY(p, 3)
        drawTxt(g, font, fitText(font, second, p.w - 68, false), vx, y, C_DIM, false, false)
      }
    }
    y = infoLineY(p, 4)
    drawTxt(g, font, '플레이', lx, y, C_DIM, false, false)
    drawTxt(g, font, playText(p.play), vx, y, C_TEXT, false, false)
    y = infoLineY(p, 5)
    drawTxt(g, font, '파티', lx, y, C_DIM, false, false)
    drawTxt(g, font, fitText(font, partyText(p), p.w - 68, false), vx, y, p.same ? C_GREEN : C_TEXT, false, false)
    var btns = infoButtons(p)
    var left = btns.left
    var right = btns.right
    fillRect(g, p.x + 8, left.y - 6, p.w - 16, 1, C_LINE_SL)
    var lh = hit(mx, my, left)
    if (!txNineSlate(g, lh ? 'btnSlateH' : 'btnSlate', left.x, left.y, left.w, left.h)) {
      fillRect(g, left.x, left.y, left.w, left.h, C_BG_HI)
      boxBorder(g, left.x, left.y, left.w, left.h, lh ? C_BORDER_HI : C_BORDER)
    }
    drawTxtC(g, font, '← 돌아가기', left.x + Math.floor(left.w / 2), left.y + 3, lh ? C_TEAL_TXT : C_TEXT, false, false)
    var rOff = !canInviteRow(p)
    var rh = !rOff && hit(mx, my, right)
    if (rOff) {
      if (!txNineSlate(g, 'btnSlate', right.x, right.y, right.w, right.h)) {
        fillRect(g, right.x, right.y, right.w, right.h, C_BG_HI)
        boxBorder(g, right.x, right.y, right.w, right.h, C_BORDER)
      }
      drawTxtC(g, font, inviteBlockWhy(p), right.x + Math.floor(right.w / 2), right.y + 3, C_DIM2, false, false)
    } else {
      if (!txNineSlate(g, rh ? 'btnTealH' : 'btnTeal', right.x, right.y, right.w, right.h)) {
        fillRect(g, right.x, right.y, right.w, right.h, C_TEAL_BG)
        boxBorder(g, right.x, right.y, right.w, right.h, rh ? C_TEAL_TXT : C_TEAL)
      }
      drawTxtC(g, font, '파티 초대', right.x + Math.floor(right.w / 2), right.y + 3, C_TEXT, false, false)
    }
  }
  function drawPop(g, font, p, mx, my) {
    if (!p) return
    if (p.lit && p.mode !== 'info') fillRect(g, p.lit.x, p.lit.y, p.lit.w, p.lit.h, (0x3363C8E8 | 0))
    drawShell(g, font, p)
    if (p.mode === 'info') { drawInfo(g, font, p, mx, my); return }
    drawHeader(g, font, p)
    fillRect(g, p.x + PAD + 1, p.y + PAD + HEAD_H, p.w - (PAD + 1) * 2, 1, C_LINE_SL)
    if (p.mode === 'ask') drawAsk(g, font, p, mx, my)
    else drawMenu(g, font, p, mx, my)
  }
  function beginPopLayer(g) {
    var layer = { pushed: false, depthOff: false }
    try { if (typeof g.flush === 'function') g.flush() } catch (eF) {}
    if (RenderSysCls) { try { RenderSysCls.disableDepthTest(); layer.depthOff = true } catch (eD) {} }
    try {
      g.pose().pushPose()
      layer.pushed = true
      g.pose().translate(0, 0, POP_Z)
    } catch (eZ) {
      if (layer.pushed) { try { g.pose().popPose() } catch (eZ2) {} }
      layer.pushed = false
    }
    return layer
  }
  function endPopLayer(g, layer) {
    if (!layer) return
    try { if (typeof g.flush === 'function') g.flush() } catch (eF) {}
    if (layer.pushed) { try { g.pose().popPose() } catch (eP) {} }
    if (layer.depthOff && RenderSysCls) { try { RenderSysCls.enableDepthTest() } catch (eE) {} }
  }
  function whoFailed() {
    var nm = pending ? String(pending.name) : ''
    if (pop && !pop.ready && (!nm || String(pop.name) === nm)) {
      dbg('who_res 없음 — 카드에 정보 없음 표시')
      pop.expired = true
    }
    pending = null
  }

  // ══════════════════════════════════════════════
  // [콘] 팝업 — 웃는 얼굴 버튼 → 팩 5x3 그리드 · [전송] / [구매]
  // ══════════════════════════════════════════════
  var conPop = { open: false, pack: '', page: 0, sel: -1, pending: '', pendingAt: 0, notice: '', noticeUntil: 0 }
  var CON_OPEN_LAST = null

  // ── 콘 타일 호버 — 큰 움직이는 미리보기 카드 ──────────────────────────
  //   타일(보유 · 미구매 잠금 포함) 위에 마우스를 올리면 팝업 바깥(오른쪽 → 왼쪽 → 아래 → 위)에
  //   96px 실프레임 애니메이션 루프 + 번호·이름(#1 · 01_arms) + 미구매 잠금 배지 카드가 떠오른다.
  //   · 진입: 140ms 페이드 인 + 0.94 → 1.0 살짝 커지기 (ease-out) · 벗어남/닫힘: 다음 렌더에 바로 사라짐
  //   · 화면 안쪽 클램프 · 팝업과 좌우/상하 겹침 0 · 좁은 화면(GUI 스케일 4)은 가장 넓은 빈 쪽에 맞춰 비율 축소(k)
  var CON_HOV_W = 120          // 카드 폭 (논리 px · 좌우 여백 12 + 미리보기 96)
  var CON_HOV_H = 138          // 카드 높이 (8 + 96 + 6 + 번호줄 + 2 + 팩 이름 + 8)
  var CON_HOV_PREV = 96        // 미리보기 한 변 (48px 원본을 2배로 그린다)
  var CON_HOV_GAP = 8          // 팝업과 카드 사이 간격
  var CON_HOV_MARGIN = 2       // 화면 가장자리 여백
  var CON_HOV_FADE_MS = 140    // 등장 페이드 시간
  var conHover = { idx: -1, at: 0 }

  function conHoverReset() { conHover.idx = -1; conHover.at = 0 }

  // 호버 카드 자리 — 팝업 바깥 빈 공간 중 가장 넓은 쪽 · 화면 안쪽 클램프 · 팝업과 겹침 0
  function conHoverGeom(sw, sh, G, idx) {
    sw = num(sw, 320); sh = num(sh, 240)
    if (sw <= 0 || sh <= 0) { sw = 320; sh = 240 }
    if (!G) return { x: 0, y: 0, w: 0, h: 0, k: 0, side: '', prev: 0, idx: idx }
    var W = CON_HOV_W, H = CON_HOV_H
    var M = CON_HOV_MARGIN, gap = CON_HOV_GAP
    var rW = sw - M - (G.x + G.w + gap), rH = sh - M * 2
    var lW = (G.x - gap) - M, lH = rH
    var bW = sw - M * 2, bH = sh - M - (G.y + G.h + gap)
    var tW = bW, tH = (G.y - gap) - M
    var sides = [
      { s: 'right', aw: rW, ah: rH },
      { s: 'left', aw: lW, ah: lH },
      { s: 'below', aw: bW, ah: bH },
      { s: 'above', aw: tW, ah: tH }
    ]
    var best = null
    var bestK = -1
    for (var i = 0; i < sides.length; i++) {
      var aw = sides[i].aw, ah = sides[i].ah
      if (!(aw > 0) || !(ah > 0)) continue
      var fk = Math.min(1, aw / W, ah / H)
      if (fk > bestK + 0.0001) { bestK = fk; best = sides[i] }
    }
    if (!best) { best = sides[0]; bestK = 0.05 }
    var k = clamp(bestK, 0.05, 1)
    var w = W * k, h = H * k
    var x = 0, y = 0
    if (best.s === 'right') {
      x = G.x + G.w + gap
      y = G.y + (G.h - h) / 2
    } else if (best.s === 'left') {
      x = G.x - gap - w
      y = G.y + (G.h - h) / 2
    } else if (best.s === 'below') {
      x = G.x + (G.w - w) / 2
      y = G.y + G.h + gap
    } else {
      x = G.x + (G.w - w) / 2
      y = G.y - gap - h
    }
    // 화면 안쪽 클램프 (좌우 · 상하)
    var maxX = Math.max(M, sw - M - w)
    var maxY = Math.max(M, sh - M - h)
    if (x < M) x = M
    if (x > maxX) x = maxX
    if (y < M) y = M
    if (y > maxY) y = maxY
    return { x: x, y: y, w: w, h: h, k: k, side: best.s, prev: CON_HOV_PREV * k, idx: idx }
  }

  // ARGB 색의 알파만 a 배율로 (페이드 인)
  function conHovCol(col, a) {
    var c = col | 0
    var al = Math.floor(((c >>> 24) & 255) * clamp(a, 0, 1))
    return ((al << 24) | (c & 0xFFFFFF)) | 0
  }

  function drawConHover(g, font, G, idx, tnow) {
    if (idx < 0 || conHover.idx !== idx) return
    var ic = CS.packIcon(G.pack.id, idx)
    if (!ic) return
    var L = conHoverGeom(G.sw, G.sh, G, idx)
    var dt = tnow - conHover.at
    if (!(dt >= 0)) dt = 0
    var p = clamp(dt / CON_HOV_FADE_MS, 0, 1)
    var ease = 1 - (1 - p) * (1 - p) * (1 - p)      // ease-out cubic
    var a = 0.15 + 0.85 * ease                      // 0.15 → 1
    var sc = L.k * (0.94 + 0.06 * ease)             // 살짝 커지며 등장
    var ox = L.x + (L.w - CON_HOV_W * sc) / 2
    var oy = L.y + (L.h - CON_HOV_H * sc) / 2
    var pose = null
    var pushed = false
    try {
      pose = g.pose()
      pose.pushPose()
      pushed = true
      pose.translate(ox, oy, 0)
      pose.scale(sc, sc, 1)
    } catch (eP) {
      logOnce('콘 호버 pose', eP)
      if (!pushed) pose = null
    }
    try {
      var W = CON_HOV_W, H = CON_HOV_H
      // 카드 판 (다크 글래스 9-slice) — 텍스처가 없으면 단색 폴백
      if (!nineBlit(g, 'chbPanel', 0, 0, W, H, 12, a)) {
        fillRect(g, 0, 0, W, H, conHovCol(0xF20A0E16, a))
        ringRect(g, 0, 0, W, H, conHovCol(0x66FFFFFF, a), 1)
      }
      var P = CON_HOV_PREV
      var px0 = Math.floor((W - P) / 2)      // 12
      var py0 = 8
      // 미리보기 자리 — 살짝 어두운 판 + 시안 테두리
      fillRect(g, px0, py0, P, P, conHovCol(0xCC070B12, a))
      ringRect(g, px0, py0, P, P, conHovCol(0x668FE2FF, a), 1)
      // 실프레임 애니메이션 루프 — 팝업 타일과 같은 박자 (conFrameOf)
      conBlit(g, G.pack.id, idx, px0, py0, P, conFrameOf(ic, tnow), a)
      // 미구매 — 미리보기 오른쪽 위 작은 잠금 배지 (보유 타일에는 붙이지 않는다)
      if (!packOwned(G.pack.id)) {
        var btxt = '미구매'
        var lw = 9
        var bw = 3 + lw + 3 + tw(font, btxt, false) + 4
        var bh = 13
        var bx = px0 + P - bw - 3
        var by = py0 + 3
        fillRect(g, bx, by, bw, bh, conHovCol(0xE60A0E16, a))
        ringRect(g, bx, by, bw, bh, conHovCol(0xAAE9C46A, a), 1)
        chbIcon(g, 'lock', bx + 3, by + 2, lw, C_GOLD, a)
        drawTxt(g, font, btxt, bx + 3 + lw + 3, by + 3, conHovCol(C_GOLD, a), false, false)
      }
      // 번호 · 이름 (파일 이름에서 .png 만 뗀다 — 예: #1 · 01_arms) + 팩 이름
      var base = String(ic.file || '')
      if (base.length > 4 && base.substring(base.length - 4).toLowerCase() === '.png') base = base.substring(0, base.length - 4)
      var title = '#' + String(idx + 1) + ' · ' + base
      drawTxtC(g, font, fitText(font, title, W - 10, false), W / 2, 110, conHovCol(C_TEXT, a), false, false)
      drawTxtC(g, font, fitText(font, G.pack.name, W - 10, false), W / 2, 122, conHovCol(C_DIM, a), false, false)
    } catch (eD) {
      logOnce('콘 호버 미리보기', eD)
    } finally {
      if (pushed && pose) { try { pose.popPose() } catch (ePop) {} }
    }
  }

  function packOwned(packId) {
    var pk = CS.packById(packId)
    if (pk && pk.free) return true    // 무료 팩은 con_owned 없이 항상 보유
    return !!ownedPacks[String(packId || '')]
  }

  // 팩 × 페이지를 한 줄로 이어 넘긴다 — 헤더의 [<] 1 / N [>] · 팩이 3종이면 1/3 → 2/3 → 3/3
  function conTotalPages() {
    var n = 0
    for (var i = 0; i < CS.PACKS.length; i++) n += CS.packPages(CS.PACKS[i].id)
    return n < 1 ? 1 : n
  }
  function conFlatIndex(packId, page) {
    var n = 0
    for (var i = 0; i < CS.PACKS.length; i++) {
      var p = CS.PACKS[i]
      var pages = CS.packPages(p.id)
      if (p.id === packId) return n + clamp(Math.floor(page), 0, pages - 1)
      n += pages
    }
    return 0
  }
  function conGoFlat(flat) {
    var f = Math.floor(Number(flat) || 0)
    var n = 0
    for (var i = 0; i < CS.PACKS.length; i++) {
      var p = CS.PACKS[i]
      var pages = CS.packPages(p.id)
      if (f >= n && f < n + pages) {
        conPop.pack = p.id
        conPop.page = f - n
        conPop.sel = -1
        conHoverReset()
        prefs.pack = p.id
        return true
      }
      n += pages
    }
    return false
  }
  // 지금 탭에서 콘을 보낼 채널 — 파티 탭 = 파티원에게만 · 귓속말 탭 = 귓속말 상대와 본인에게만
  function conChannel() {
    if (tab === TAB_PARTY) return 'party'
    if (tab === TAB_WHISPER) return 'whisper'
    return 'all'
  }
  function conChannelHint() {
    var ch = conChannel()
    if (ch === 'party') return '파티에게 전송'
    if (ch === 'whisper') {
      if (!lastWhisper.name) return '귓속말 상대 없음 — 우클릭 → 귓속말'
      return '귓속말 → ' + String(lastWhisper.nick || lastWhisper.name)
    }
    return ''
  }

  function openConPop() {
    var pk = prefs.pack && CS.packById(prefs.pack) ? prefs.pack : CS.PACKS[0].id
    conPop.open = true
    conPop.pack = pk
    conPop.page = 0
    conPop.sel = -1
    conPop.notice = ''
    conHoverReset()
    closePop()
    try { if (mc.player) mc.player.sendData(CS.CH.CON_SYNC, {}) } catch (e) {}
  }
  function closeConPop() { conPop.open = false; conPop.sel = -1; CON_OPEN_LAST = null; conHoverReset() }

  function conGeom(s, font) {
    var sw = chatRealW(s)
    var sh = chatRealH(s)
    if (!(sw > 0) || !(sh > 0)) { sw = 320; sh = 240 }
    var cols = CS.POPUP_COLS || 5
    var rows = CS.POPUP_ROWS || 3
    var tile = 44
    var gap = 6
    var pad = 10
    var gridW = cols * tile + (cols - 1) * gap
    var gridH = rows * tile + (rows - 1) * gap
    var w = gridW + pad * 2
    var headH = 28
    var infoH = 14
    var btnH = 18
    var footH = infoH + 4 + btnH
    var hintH = 12
    var h = headH + gridH + 6 + footH + 4 + hintH + 6
    var x = Math.round((sw - w) / 2)
    var y = Math.round((sh - h) / 2)
    if (y < 2) y = 2
    var pack = CS.packById(conPop.pack) || CS.PACKS[0]
    var pages = CS.packPages(pack.id)
    var page = clamp(Math.floor(conPop.page), 0, pages - 1)
    var flat = conFlatIndex(pack.id, page)
    var total = conTotalPages()
    var gx0 = x + pad
    var gy0 = y + headH
    var fy = gy0 + gridH + 6
    var infoY = fy + 1
    var btnY = fy + infoH + 4
    // [구매] 버튼 — 유료 팩(price > 0)은 가격을 버튼에 함께 보여 준다: [구매 300,000원]
    var buyLabel = pack.price > 0 ? ('구매 ' + formatWon(pack.price)) : '구매'
    var buyW = Math.max(46, 17 + tw(font, buyLabel, false) + 8)
    var buyBtn = { x: x + w - pad - buyW, y: btnY, w: buyW, h: btnH }
    var sendBtn = { x: buyBtn.x - 6 - 54, y: btnY, w: 54, h: btnH }
    return {
      x: x, y: y, w: w, h: h, sw: sw, sh: sh, pad: pad, tile: tile, gap: gap,
      gx0: gx0, gy0: gy0, gridW: gridW, gridH: gridH, headH: headH, fy: fy, infoY: infoY, footH: footH,
      prev: { x: x + pad, y: y + 7, w: 16, h: 12 },
      next: { x: x + w - pad - 16, y: y + 7, w: 16, h: 12 },
      sendBtn: sendBtn, buyBtn: buyBtn,
      hintY: fy + footH + 5, pack: pack, pages: pages, page: page,
      flat: flat, total: total, canPrev: flat > 0, canNext: flat < total - 1
    }
  }
  function conTileRect(G, i) {
    var cols = CS.POPUP_COLS || 5
    var r = Math.floor(i / cols)
    var c = i % cols
    return { x: G.gx0 + c * (G.tile + G.gap), y: G.gy0 + r * (G.tile + G.gap), w: G.tile, h: G.tile, idx: G.page * ((CS.POPUP_COLS || 5) * (CS.POPUP_ROWS || 3)) + i }
  }
  function conSendEnabled() {
    var pk = conPop.pack
    if (!packOwned(pk) || conPop.sel < 0 || CS.packIcon(pk, conPop.sel) === null) return false
    // 귓속말 탭에 상대가 없으면 보낼 수 없다 (서버도 다시 검증)
    if (conChannel() === 'whisper' && !lastWhisper.name) return false
    return true
  }
  function conBuyEnabled() {
    var p = CS.packById(conPop.pack)
    if (!p) return false
    return !packOwned(p.id)
  }

  function conNotice(text, ms) {
    conPop.notice = String(text || '')
    conPop.noticeUntil = nowMs() + (ms || 2500)
  }

  function drawConPopup(g, font, s, mx, my) {
    var G = conGeom(s, font)
    CON_OPEN_LAST = G
    // 패널 (9-slice 다크 글래스)
    if (!nineBlit(g, 'chbPanel', G.x, G.y, G.w, G.h, 12)) {
      fillRect(g, G.x, G.y, G.w, G.h, (0xF20A0E16 | 0))
      ringRect(g, G.x, G.y, G.w, G.h, (0x3AFFFFFF | 0), 1)
    }
    // 페이지가 1장뿐이면(팩 1종 × 1페이지) 화살표는 숨김 — 카운터 '1 / 1' 만 보여 준다
    if (G.total > 1) {
      if (G.canPrev) chbIcon(g, 'caretLeft', G.prev.x + 3, G.prev.y + 1, 10, C_TEXT)
      else chbIcon(g, 'caretLeft', G.prev.x + 3, G.prev.y + 1, 10, C_DIM2)
      if (G.canNext) chbIcon(g, 'caretRight', G.next.x + 3, G.next.y + 1, 10, C_TEXT)
      else chbIcon(g, 'caretRight', G.next.x + 3, G.next.y + 1, 10, C_DIM2)
    }
    // 헤더 — 팩 이름 + 태그 + 페이지
    var nameX = G.x + G.pad + (G.total > 1 ? 20 : 2)
    drawTxt(g, font, G.pack.name, nameX, G.y + 9, C_TEXT, true, false)
    var nmW = tw(font, G.pack.name, false)
    var tagX = nameX + nmW + 6
    var tagW = tw(font, G.pack.tag, false) + 8
    fillRect(g, tagX, G.y + 7, tagW, 11, (0x223DDC97 | 0))
    ringRect(g, tagX, G.y + 7, tagW, 11, (0x703DDC97 | 0), 1)
    drawTxt(g, font, G.pack.tag, tagX + 4, G.y + 8, C_EMER_L, false, false)
    var pgTxt = String(G.flat + 1) + ' / ' + String(G.total)
    drawTxtR(g, font, pgTxt, G.next.x - 4, G.y + 9, C_DIM, true, false)
    // 그리드
    var per = (CS.POPUP_COLS || 5) * (CS.POPUP_ROWS || 3)
    var start = G.page * per
    var tnow = nowMs()
    var hovIdx = -1
    for (var i = 0; i < per; i++) {
      var idx = start + i
      var ic = CS.packIcon(G.pack.id, idx)
      if (!ic) continue
      var r = conTileRect(G, i)
      conBlit(g, G.pack.id, idx, r.x, r.y, r.w, conFrameOf(ic, tnow))
      var owned = packOwned(G.pack.id)
      if (conPop.sel === idx) ringRect(g, r.x - 1, r.y - 1, r.w + 2, r.h + 2, C_EMER, 2)
      else if (hit(mx, my, r)) {
        ringRect(g, r.x - 1, r.y - 1, r.w + 2, r.h + 2, (0x66FFFFFF | 0), 1)
        hovIdx = idx
      }
      // 호버 판정은 선택 링과 무관하게 타일 위에 있으면 항상 (선택된 타일 위에서도 미리보기 표시)
      if (conPop.sel === idx && hit(mx, my, r)) hovIdx = idx
      // 모서리 배지 — 보유 ✓ / 잠금
      var bs = 11
      var bx = r.x + r.w - bs - 1
      var by = r.y + r.h - bs - 1
      fillRect(g, bx - 1, by - 1, bs + 2, bs + 2, (0xE60A0E16 | 0))
      if (owned) chbIcon(g, 'checkCircle', bx, by, bs, C_EMER)
      else chbIcon(g, 'lock', bx + 1, by + 1, bs - 2, C_DIM)
    }
    // 푸터 — (1줄) 가격·보유 수 (2줄) [전송] [구매 300,000원]  ※ 좁은 패널에서 넘치지 않게 폭을 재어 줄인다
    var fy = G.fy
    fillRect(g, G.gx0, fy, G.gridW, G.footH, (0x14FFFFFF | 0))
    ringRect(g, G.gx0, fy, G.gridW, G.footH, (0x3AFFFFFF | 0), 1)
    var infoY = G.infoY
    var ownedNow = packOwned(G.pack.id)
    // 오른쪽: 보유 수 (오른쪽 정렬)
    var ownTxt = '보유 ' + (ownedNow ? G.pack.icons.length : 0) + ' / ' + G.pack.icons.length
    var ownX = G.gx0 + G.gridW - 4 - (12 + tw(font, ownTxt, false))
    chbIcon(g, 'sealCheck', ownX, infoY + 1, 10, ownedNow ? C_EMER : C_DIM)
    drawTxt(g, font, ownTxt, ownX + 12, infoY + 2, ownedNow ? C_EMER_L : C_DIM, false, false)
    // 왼쪽: 코인 + 라벨 + 가격 — 보유 수와 안 겹치는 폭 안에서
    chbIcon(g, 'coins', G.gx0 + 4, infoY + 1, 10, C_GOLD)
    var priceTxt = G.pack.price > 0 ? formatWon(G.pack.price) : '무료'
    var footLabel = G.pack.price > 0 ? '팩 전체 구매' : '콘 팩'
    var leftMax = ownX - 5 - (G.gx0 + 17)
    if (tw(font, footLabel, false) + 4 + tw(font, priceTxt, true) > leftMax) footLabel = G.pack.price > 0 ? '팩 구매' : ''
    var px = G.gx0 + 17
    if (footLabel) {
      drawTxt(g, font, footLabel, px, infoY + 2, C_DIM, false, false)
      px += tw(font, footLabel, false) + 4
    }
    drawTxt(g, font, priceTxt, px, infoY + 2, C_GOLD, true, false)
    // [전송]
    var sb = G.sendBtn
    var sOn = conSendEnabled()
    var sHov = sOn && hit(mx, my, sb)
    fillRect(g, sb.x, sb.y, sb.w, sb.h, sOn ? (sHov ? (0x553DDC97 | 0) : (0x263DDC97 | 0)) : (0x10FFFFFF | 0))
    ringRect(g, sb.x, sb.y, sb.w, sb.h, sOn ? C_EMER : (0x44FFFFFF | 0), 1)
    chbIcon(g, 'send', sb.x + 5, sb.y + 4, 10, sOn ? C_EMER_L : C_DIM2)
    drawTxt(g, font, '전송', sb.x + 18, sb.y + 5, sOn ? C_EMER_L : C_DIM2, false, false)
    // [구매 300,000원] — 보유 중이면 같은 폭 안에 [✓ 보유]
    var bb = G.buyBtn
    var bOn = conBuyEnabled()
    var bHov = bOn && hit(mx, my, bb)
    if (bOn) {
      fillRect(g, bb.x, bb.y, bb.w, bb.h, bHov ? C_EMER : C_EMER_D)
      ringRect(g, bb.x, bb.y, bb.w, bb.h, (0x99C8FFE6 | 0), 1)
      chbIcon(g, 'bag', bb.x + 4, bb.y + 4, 10, (0xFF08241A | 0))
      drawTxt(g, font, G.pack.price > 0 ? ('구매 ' + formatWon(G.pack.price)) : '구매', bb.x + 17, bb.y + 5, (0xFF08241A | 0), false, false)
    } else {
      fillRect(g, bb.x, bb.y, bb.w, bb.h, (0x1A3DDC97 | 0))
      ringRect(g, bb.x, bb.y, bb.w, bb.h, (0x553DDC97 | 0), 1)
      var ownBtnX = bb.x + Math.floor((bb.w - 31) / 2)
      if (ownBtnX < bb.x + 4) ownBtnX = bb.x + 4
      chbIcon(g, 'checkCircle', ownBtnX, bb.y + 4, 10, C_EMER)
      drawTxt(g, font, '보유', ownBtnX + 13, bb.y + 5, C_EMER_L, false, false)
    }
    // 안내문 / 결과 알림 — 평소에는 지금 탭의 전송 채널(파티 · 귓속말)을 함께 보여 준다
    var noticeOn = !!(conPop.notice && nowMs() < conPop.noticeUntil)
    if (noticeOn) {
      drawTxtC(g, font, fitText(font, conPop.notice, G.w - 16, false), G.x + G.w / 2, G.hintY, C_ACCENT, false, false)
    } else {
      var chHint = conChannelHint()
      if (chHint) {
        var noPeer = conChannel() === 'whisper' && !lastWhisper.name
        var tailTxt = noPeer ? '' : (packOwned(conPop.pack) ? ' · 선택 후 [전송]' : ' · 미보유는 [구매]')
        var full = fitText(font, chHint + tailTxt, G.w - 16, false)
        var cut = full.indexOf(' · ')
        var head = cut > 0 ? full.substring(0, cut) : full
        var rest = cut > 0 ? full.substring(cut) : ''
        var x0 = Math.round(G.x + G.w / 2 - tw(font, full, false) / 2)
        drawTxt(g, font, head, x0, G.hintY, noPeer ? C_GOLD : C_ACCENT, false, false)
        if (rest) drawTxt(g, font, rest, x0 + tw(font, head, false), G.hintY, C_DIM2, false, false)
      } else {
        drawTxtC(g, font, fitText(font, '선택 후 [전송] · 미보유는 [구매]', G.w - 16, false), G.x + G.w / 2, G.hintY, C_DIM2, false, false)
      }
    }
    // 호버 추적 — 타일 위에 들어오면 진입 시각 기록 · 벗어나면 즉시 숨김 (다음 렌더에 안 그린다)
    if (hovIdx < 0) conHoverReset()
    else if (conHover.idx !== hovIdx) { conHover.idx = hovIdx; conHover.at = tnow }
    // 팝업 바깥 호버 미리보기 카드
    drawConHover(g, font, G, hovIdx, tnow)
  }
  function formatWon(amount) {
    try {
      if (global.RaksWallet && typeof global.RaksWallet.won === 'function') return String(global.RaksWallet.won(amount))
    } catch (e) {}
    var n = Math.floor(Number(amount) || 0)
    var s = String(n)
    var out = ''
    var c = 0
    for (var i = s.length - 1; i >= 0; i--) {
      out = s.charAt(i) + out
      c++
      if (c % 3 === 0 && i > 0) out = ',' + out
    }
    return out + '원'
  }

  // 팝업 클릭 — 처리했으면 true (이벤트 취소)
  function conPopClick(s, mx, my, b) {
    if (!conPop.open) return false
    var font = mc.font
    var G = conGeom(s, font)
    if (!hit(mx, my, { x: G.x, y: G.y, w: G.w, h: G.h })) { closeConPop(); return true }
    if (b !== 0) return true
    if (hit(mx, my, G.prev)) {
      if (G.canPrev) conGoFlat(G.flat - 1)
      try { mc.player && mc.player.playSound ? 0 : 0 } catch (e0) {}
      return true
    }
    if (hit(mx, my, G.next)) {
      if (G.canNext) conGoFlat(G.flat + 1)
      return true
    }
    if (hit(mx, my, G.sendBtn)) {
      if (conSendEnabled()) {
        var packId = conPop.pack
        var idx = conPop.sel
        var ch = conChannel()
        var payload = { pack: packId, idx: idx, tab: ch }
        if (ch === 'whisper') payload.target = String(lastWhisper.name)
        try { mc.player.sendData(CS.CH.CON, payload) } catch (e1) { logOnce('chat:con 전송', e1) }
        var chTag = ch === 'party' ? '[파티] ' : (ch === 'whisper' ? '[귓속말] ' : '')
        conNotice('전송: ' + chTag + (CS.packById(packId) ? CS.packById(packId).name : packId) + ' #' + (idx + 1), 1800)
        closeConPop()
      } else if (!packOwned(conPop.pack)) {
        // 미보유 — 전송 대신 구매 유도
        var pkU = CS.packById(conPop.pack)
        if (pkU) conNotice(pkU.price > 0 ? ('구매 후 전송할 수 있어요 · ' + formatWon(pkU.price)) : '아직 보유하지 않은 콘입니다', 2400)
      }
      return true
    }
    if (hit(mx, my, G.buyBtn)) {
      var p = CS.packById(conPop.pack)
      if (conBuyEnabled() && p) {
        if (conPop.pending === p.id && nowMs() - conPop.pendingAt < 1500) return true
        conPop.pending = p.id
        conPop.pendingAt = nowMs()
        try { mc.player.sendData(CS.CH.CON_BUY, { pack: p.id }) } catch (e2) { logOnce('chat:con_buy 전송', e2) }
        conNotice('구매 요청 중… ' + formatWon(p.price), 2500)
      }
      return true
    }
    var per = (CS.POPUP_COLS || 5) * (CS.POPUP_ROWS || 3)
    var start = G.page * per
    for (var i = 0; i < per; i++) {
      var r = conTileRect(G, i)
      if (!CS.packIcon(G.pack.id, r.idx)) continue
      if (hit(mx, my, r)) {
        conPop.sel = r.idx
        // 미보유 팩 — 미리보기는 그대로 재생되고, 선택하면 전송 대신 구매를 안내한다
        var pkT = CS.packById(conPop.pack)
        if (pkT && !packOwned(pkT.id)) conNotice(pkT.price > 0 ? ('구매 후 전송할 수 있어요 · ' + formatWon(pkT.price)) : '아직 보유하지 않은 콘입니다', 2400)
        return true
      }
    }
    return true
  }

  // ══════════════════════════════════════════════
  // 열림 창 그리기 (ScreenEvent$Render$Post)
  // ══════════════════════════════════════════════
  function drawHeaderRow(g, font, s, p, mx, my) {
    var x = p.x + 8
    var y = p.y + 5
    chbIcon(g, 'chat', x, y, 10, C_WHITE)
    drawTxt(g, font, '채팅', x + 15, y + 1, C_TEXT, true, false)
    var w1 = tw(font, '채팅', false)
    drawTxt(g, font, '·', x + 15 + w1 + 5, y + 1, C_DIM2, true, false)
    drawTxt(g, font, TAB_LABELS[tab], x + 15 + w1 + 15, y + 1, C_ACCENT, true, false)
    var sg = sliderGeom(s, font)
    drawTxt(g, font, '투명도', sg.labelX, p.y + 5, C_TEXT, true, false)
    // 슬림 트랙
    fillRect(g, sg.tx0, sg.ty, sg.tx1 - sg.tx0, 2, (0x59FFFFFF | 0))
    fillRect(g, sg.tx0, sg.ty, sg.knobX - sg.tx0, 2, C_ACCENT)
    fillRect(g, sg.knobX - 2, sg.ty - 2, 4, 6, C_WHITE)
    drawTxtR(g, font, sg.valTxt, sg.valX + sg.valW, p.y + 5, C_TEXT, true, false)
    // 크기 핸들
    var hHov = hit(mx, my, sg.hitHandle)
    chbIcon(g, 'frameCorners', sg.hx, sg.hy, 10, hHov ? C_WHITE : C_DIM)
  }
  function drawTabsRow(g, font, s, p, mx, my) {
    var rects = tabRects(s, font)
    for (var i = 0; i < rects.length; i++) {
      var r = rects[i]
      var on = r.i === tab
      var hov = !on && hit(mx, my, r)
      var col = on ? C_WHITE : (hov ? C_TEXT : C_DIM)
      drawTxtC(g, font, TAB_LABELS[r.i], r.x + r.w / 2, r.y, col, true, false)
      if (on) {
        var lw = tw(font, TAB_LABELS[r.i], false)
        fillRect(g, Math.round(r.x + (r.w - lw) / 2), r.y + TAB_ROW_H - 2, lw, 2, C_ACCENT)
      }
    }
    var lineY = p.y + HEADER_H + TAB_ROW_H + 1
    fillRect(g, p.x + 8, lineY, p.w - 16, 1, C_LINE)
    // 파티·귓속말 탭 안내
    if (tab === TAB_PARTY || tab === TAB_WHISPER) {
      var last = rects[rects.length - 1]
      var hint = tab === TAB_PARTY ? '파티에게 말하는 중'
        : (lastWhisper.name ? '귓속말 상대: ' + (lastWhisper.nick || lastWhisper.name) : '귓속말 상대 없음')
      var hx = last.x + last.w + 8
      var maxW = p.x + p.w - 8 - hx
      if (maxW > 24) drawTxt(g, font, fitText(font, hint, maxW, false), hx, last.y, C_ACCENT, true, false)
    }
  }

  function totalVisibleHeight(font, contentW) {
    var total = 0
    var n = 0
    for (var i = 0; i < arch.length; i++) {
      var e = arch[i]
      if (!allowed(e.kind)) continue
      var L = layoutOpenRow(e, font, contentW)
      total += L.h
      n++
      if (total > 4000) break
    }
    return total
  }
  function maxScroll(font, contentW, viewH) {
    var total = totalVisibleHeight(font, contentW)
    var m = total - viewH
    return m > 0 ? m : 0
  }

  function drawMessagesOpen(g, font, s, mx, my, tnow, phase) {
    var a = msgArea(s)
    openHits = []
    var contentW = chatWidth(s)
    var viewH = msgViewH(s, a)
    var viewBottom = a.top + viewH
    var ms = maxScroll(font, contentW, viewH)
    if (scrollOffset > ms) scrollOffset = ms
    if (scrollOffset < 0) scrollOffset = 0
    var clipped = false
    // 스크롤 클리핑 = 패널 안쪽 정확히 (왼쪽 p.x+2 ~ 오른쪽 p.x+p.w-4 · 위 a.top-2 ~ 아래 viewBottom+2)
    // 어떤 줄(긴 칭호·닉네임·자동완성 띠 자리 포함)도 패널 밖으로 나가지 못한다.
    try {
      if (typeof g.enableScissor === 'function') {
        g.enableScissor(Math.round(a.p.x + 2), Math.round(a.top - 2), Math.round(a.p.x + a.p.w - 4), Math.round(viewBottom + 2))
        clipped = true
      }
    } catch (eS) {}
    try {
      var bottom = viewBottom
      var yCursor = bottom + scrollOffset
      var allH = 0
      for (var i = 0; i < arch.length; i++) {
        var e = arch[i]
        if (!allowed(e.kind)) continue
        var L = layoutOpenRow(e, font, contentW)
        allH += L.h
      }
      // 두 번째 패스 — 최신(0번)부터 아래에서 위로
      var placed = 0
      yCursor = bottom + scrollOffset
      var drawn = 0
      for (var j = 0; j < arch.length; j++) {
        var e2 = arch[j]
        if (!allowed(e2.kind)) continue
        var L2 = layoutOpenRow(e2, font, contentW)
        var rowTop = yCursor - L2.h
        if (rowTop >= a.top - 1) {
          drawRowOpen(g, font, e2, a.x, rowTop, contentW, phase, tnow, mx, my)
          drawn++
        }
        yCursor = rowTop
        placed++
        if (yCursor < a.top - 200) break
      }
      // 스크롤바 (내용이 넘칠 때만)
      if (ms > 0) {
        var sh = viewH
        var barH = Math.max(12, Math.round(sh * sh / (sh + ms)))
        var barY = a.top + Math.round((sh - barH) * (scrollOffset / ms))
        fillRect(g, a.x + a.w + 4, a.top, 1, sh, (0x14FFFFFF | 0))
        fillRect(g, a.x + a.w + 4, barY, 1, barH, scrollOffset > 0 ? C_ACCENT : (0x66FFFFFF | 0))
      }
      // 맨 아래(최신)가 아니면 안내
      if (scrollOffset > 1) {
        var hintTxt = '↓ 최신'
        drawTxtR(g, font, hintTxt, a.x + a.w - 2, a.top + 1, C_ACCENT, true, false)
      }
    } finally {
      if (clipped) { try { g.disableScissor() } catch (eD) {} }
    }
  }

  function drawOpenInput(g, font, s, mx, my) {
    var io = inputGeom(s)
    var bg = inputBoxGeom(s, font)
    // 태그 [전체] 등 + 밑줄
    drawTxt(g, font, bg.tg.s, io.x + 4, io.y + 2, C_ACCENT, true, false)
    fillRect(g, io.x, io.y + 12, io.w, 1, C_LINE2)
    // 웃는 얼굴 버튼 (글자 없음 — 스마일 아이콘만)
    var sb = io.smiley
    var sHov = hit(mx, my, sb)
    var active = conPop.open
    if (active || sHov) fillRect(g, sb.x, sb.y, sb.w, sb.h, active ? C_SEL : C_HOVER)
    if (active) ringRect(g, sb.x, sb.y, sb.w, sb.h, C_ACCENT, 1)
    chbIcon(g, 'smiley', sb.x + 2, sb.y + 1, 10, active ? C_ACCENT : (sHov ? C_WHITE : C_ACCENT))
    // 보내기 아이콘
    chbIcon(g, 'send', io.send.x + 1, io.send.y + 1, 10, (0xCCF0F4FA | 0))
    // 입력칸이 비었으면 안내 문구
    var txt = inputTextOf(s)
    if (txt === '') {
      drawTxt(g, font, fitText(font, '메시지를 입력하세요…', bg.bw - 2, false), bg.bx, bg.by, C_DIM2, false, false)
    }
  }
  function inputTextOf(s) {
    try {
      if (!s || typeof s.getFocused !== 'function') return null
      var w = s.getFocused()
      if (!w || typeof w.getValue !== 'function') return null
      var v = w.getValue()
      return (v === null || v === undefined) ? '' : String(v)
    } catch (eF) { return null }
  }
  var chatScreenShift = 0
  var chatShiftX = 0
  function inputWidgetOf(s) {
    var w = null
    try { if (s && typeof s.getFocused === 'function') w = s.getFocused() } catch (e1) { w = null }
    if (!w) { try { w = s && s.input ? s.input : null } catch (e2) { w = null } }
    if (w && typeof w.setX === 'function') return w
    return null
  }
  function fitInputBox(s, shift) {
    var w = inputWidgetOf(s)
    if (!w) return
    var font = mc.font
    var bg = inputBoxGeom(s, font)
    var pad = num(shift, 0)
    var bx = Math.round(bg.bx - pad)
    var by = Math.round(bg.by)
    var bw = Math.round(bg.bw)
    try { if (typeof w.setBordered === 'function') w.setBordered(false) } catch (e1) {}
    try { if (typeof w.setX === 'function' && Math.floor(num(w.getX(), -99999)) !== bx) w.setX(bx) } catch (e2) {}
    try { if (typeof w.setY === 'function' && Math.floor(num(w.getY(), -99999)) !== by) w.setY(by) } catch (e3) {}
    try { if (typeof w.setWidth === 'function' && Math.floor(num(w.getWidth(), -99999)) !== bw) w.setWidth(bw) } catch (e4) {}
  }
  function drawChatBackdrop(g, s) {
    if (!isChat(s)) return
    try { if (mc.options && mc.options.hideGui) return } catch (eH) {}
    var p = panelRect(s)
    openPanelRect = p
    var o = outerPanelRect(s)
    var strength = clamp(Number(prefs.opacityOpen) / 100, 0, 1)
    if (strength <= 0.001) return
    if (!TX.tried) txInit()
    var rl = TX.map.scrim
    if (rl) {
      // 스크림 = 채팅 위젯(헤더·탭·메시지·입력줄)과 정확히 같은 사각형 + 2px 페더 여유
      var sx = o.x - 2
      var sy = o.y - 2
      var sw = o.w + 4
      var shh = o.h + 4
      if (sx < 0) sx = 0
      if (sy < 0) sy = 0
      if (sx + sw > p.sw) sw = p.sw - sx
      if (sy + shh > p.sh) shh = p.sh - sy
      if (sw > 0 && shh > 0) rawBlit(g, rl, sx, sy, sw, shh, 0, 0, 256, 256, 256, 256, 1, 1, 1, strength)
    } else {
      // 텍스처가 없으면 반투명 사각형 폴백 (100% 에서 스크림과 같은 최대 진하기)
      fillRect(g, o.x, o.y, o.w, o.h, withAlpha((0xFF06090E | 0), Math.round(235 * strength)))
    }
  }

  // HUD 편집 중 미리보기 — 열린 채팅창(헤더·탭·메시지·입력줄)이 나올 자리를 점선 사각형으로 보여 준다.
  //  닫힘 오버레이 위젯(chat_overlay)을 드래그하면 그 dx·dy 를 받은 이 사각형도 같이 따라 움직인다.
  function drawEditPanelPreview(g, font) {
    var sw = 0, sh = 0
    try {
      var win = mc.getWindow()
      sw = num(win.getGuiScaledWidth(), 0)
      sh = num(win.getGuiScaledHeight(), 0)
    } catch (eW) {}
    if (!(sw > 0) || !(sh > 0)) return
    var fake = { width: sw, height: sh }
    var o = null
    try { o = outerPanelRect(fake) } catch (eO) { return }
    if (!o || !(o.w > 0) || !(o.h > 0)) return
    var col = (0xAA8FE2FF | 0)
    var x = Math.round(o.x), y = Math.round(o.y), w = Math.round(o.w), h = Math.round(o.h)
    var dash = 5, gap = 3, i, len
    for (i = x; i < x + w; i += dash + gap) {
      len = Math.min(dash, x + w - i)
      fillRect(g, i, y, len, 1, col)
      fillRect(g, i, y + h - 1, len, 1, col)
    }
    for (i = y; i < y + h; i += dash + gap) {
      len = Math.min(dash, y + h - i)
      fillRect(g, x, i, 1, len, col)
      fillRect(g, x + w - 1, i, 1, len, col)
    }
    if (!font) return
    var label = '채팅창 열면 이 자리 (T)'
    var lw = tw(font, label, false)
    var lx = x
    if (lx + lw + 8 > sw - 2) lx = Math.max(2, sw - 2 - lw - 8)
    var ly = y - 13
    if (ly < 2) ly = y + 3
    fillRect(g, lx, ly, lw + 8, 11, (0xB80B0E15 | 0))
    drawTxt(g, font, label, lx + 4, ly + 2, C_ACCENT, false, false)
  }

  // ══════════════════════════════════════════════
  // 닫힘 오버레이 (RenderGuiEvent$Post)
  // ══════════════════════════════════════════════
  var overlayBox = { x: CLOSED_X, y: 0, w: CLOSED_W, h: 40 }
  var demoCache = null

  function demoEntry(name, nick, title, c1, c2, body, parts) {
    var sp = newSpeaker(name, nick, title, 0)
    sp.colorOverride = c1 ? mcColorInt(c1) : 0
    sp.color2Override = c2 || ''
    var e = { id: -1, kind: 'chat', ts: 0, sys: '', prefix: null, speaker: sp, target: null, parts: parts || [{ t: 'txt', s: body }], rawBody: body, _L: null, _C: null }
    return e
  }
  function demoEntries() {
    if (demoCache) return demoCache
    // 색2 있음(반짝임) · 색2 없음(단색 기본) 예시
    var a = demoEntry('NeonNeon0', 'NeonNeon0', '정점에 선 자', 'light_purple', 'gold', '5만이네 ㅋㅋ')
    var b = demoEntry('ARTALISS6', 'ARTALISS6', '2026 크리스마스', 'aqua', '', '사수게임 한 판 갈 사람?', [{ t: 'txt', s: '사수게임 한 판 갈 사람? ' }, { t: 'con', pack: 'usagi_con', idx: 0 }])
    var c = { id: -3, kind: 'system', ts: 0, sys: '형락 님이 접속했습니다', prefix: null, speaker: null, target: null, parts: [], rawBody: '', _L: null, _C: null }
    demoCache = [c, b, a]
    return demoCache
  }
  function overlayAlphaOf(item, t) {
    if (t <= item.until) return 1
    var a = 1 - (t - item.until) / CS.CLOSED_FADE_MS
    return a > 0 ? a : 0
  }
  function pruneRecent(t) {
    while (recent.length > 0) {
      var last = recent[recent.length - 1]
      if (overlayAlphaOf(last, t) <= 0) recent.pop()
      else break
    }
    while (recent.length > CS.CLOSED_MAX) recent.pop()
  }
  function overlayEntries(demoMode) {
    var out = []
    if (demoMode) {
      var d = demoEntries()
      for (var i = 0; i < d.length; i++) out.push({ e: d[i], alpha: 1 })
      return out
    }
    for (var j = recent.length - 1; j >= 0; j--) {
      var it = recent[j]
      var a = overlayAlphaOf(it, nowMs())
      if (a > 0) out.push({ e: it.e, alpha: a })
    }
    return out
  }
  function computeOverlayBox(sw, sh, font, entries) {
    var h = 0
    for (var i = 0; i < entries.length; i++) {
      var L = layoutClosedRow(entries[i].e, font, CLOSED_W)
      h += L.h + (i > 0 ? 2 : 0)
    }
    if (h < 14) h = 14
    return { x: CLOSED_X, y: sh - CLOSED_BOTTOM - h, w: CLOSED_W, h: h, sw: sw, sh: sh }
  }
  function drawOverlayLayer(g, font, sw, sh, entries, box) {
    var rend = RenderSysCls
    var prev = null
    if (rend) {
      try {
        var c = rend.getShaderColor()
        if (c && c.length >= 4) prev = [Number(c[0]), Number(c[1]), Number(c[2]), Number(c[3])]
      } catch (eC) { prev = null }
      try { rend.enableBlend() } catch (eB) {}
      try { rend.defaultBlendFunc() } catch (eF) {}
    }
    var tnow = nowMs()
    var phase = shimmerPhase(tnow)
    try {
      var y = box.y
      for (var i = 0; i < entries.length; i++) {
        var it = entries[i]
        var e = it.e
        var a = clamp(Number(it.alpha), 0, 1)
        curFade = a
        if (rend) { try { rend.setShaderColor(1, 1, 1, a) } catch (eS) {} }
        var L = layoutClosedRow(e, font, CLOSED_W)
        drawClosedRow(g, font, e, box.x, Math.round(y), phase, tnow)
        y += L.h + 2
      }
    } finally {
      curFade = 1
      if (rend) {
        try {
          if (prev && prev.length >= 4) rend.setShaderColor(prev[0], prev[1], prev[2], prev[3])
          else rend.setShaderColor(1, 1, 1, 1)
        } catch (eR) {}
        try { rend.enableBlend() } catch (e1) {}
        try { rend.defaultBlendFunc() } catch (e2) {}
      }
    }
  }
  function renderOverlay(g) {
    var editing = !!(HudEditApi && typeof HudEditApi.isEditing === 'function' && HudEditApi.isEditing())
    if (!mc.player) return
    if (mc.screen && isChat(mc.screen)) return
    try { if (mc.options && mc.options.hideGui && !editing) return } catch (eH) {}
    var t = nowMs()
    pruneRecent(t)
    var sw = 0, sh = 0
    try { sw = num(mc.getWindow().getGuiScaledWidth(), 0); sh = num(mc.getWindow().getGuiScaledHeight(), 0) } catch (eW) {}
    if (!(sw > 0) || !(sh > 0)) {
      try { sw = chatRealW(mc.screen ? mc.screen : null); sh = chatRealH(mc.screen ? mc.screen : null) } catch (eW2) {}
    }
    if (!(sw > 0) || !(sh > 0)) {
      try { sw = Number(mc.font && mc.font.width ? 640 : 640) } catch (eW3) { sw = 640 }
      sh = 360
      try { if (mc.window) { sw = num(mc.window.getGuiScaledWidth ? mc.window.getGuiScaledWidth() : sw, sw); sh = num(mc.window.getGuiScaledHeight ? mc.window.getGuiScaledHeight() : sh, sh) } } catch (eW4) {}
    }
    var font = mc.font
    var demo = false
    var entries = overlayEntries(false)
    if (entries.length === 0) {
      if (!editing) return
      entries = overlayEntries(true)
      demo = true
    }
    var box = computeOverlayBox(sw, sh, font, entries)
    overlayBox = box
    var heOff = null
    if (HudEditApi && typeof HudEditApi.getOffset === 'function') {
      try { heOff = HudEditApi.getOffset('chat_overlay', sw, sh) } catch (eO) { heOff = null }
      if (heOff && heOff.hidden) return
    }
    var pushed = false
    try {
      if (typeof g.flush === 'function') g.flush()
      g.pose().pushPose()
      pushed = true
      g.pose().translate(0, 0, 500)
      try { if (RenderSysCls) RenderSysCls.disableDepthTest() } catch (eD) {}
      var hePose = false
      if (heOff && heOff.active && HudEditApi && typeof HudEditApi.beginPose === 'function') {
        hePose = !!HudEditApi.beginPose(g, 'chat_overlay', box.x, box.y, box.w, box.h)
      }
      try {
        drawOverlayLayer(g, font, sw, sh, entries, box)
      } finally {
        if (hePose && HudEditApi && typeof HudEditApi.endPose === 'function') { try { HudEditApi.endPose(g) } catch (eHe) {} }
      }
      if (typeof g.flush === 'function') g.flush()
    } catch (eR) {
      logOnce('닫힘 오버레이', eR)
    } finally {
      if (pushed) { try { g.pose().popPose() } catch (eP) {} }
      try { if (RenderSysCls) RenderSysCls.enableDepthTest() } catch (eE) {}
    }
  }

  // ══════════════════════════════════════════════
  // 이름 히트박스 (직접 계산) — 우클릭 메뉴 대상
  // ══════════════════════════════════════════════
  function whoAt(mx, my) {
    for (var i = openHits.length - 1; i >= 0; i--) {
      var r = openHits[i]
      if (mx >= r.x && mx < r.x + r.w && my >= r.y && my < r.y + r.h) return r.name
    }
    return ''
  }
  function litRect(mx, my, name) {
    for (var i = 0; i < openHits.length; i++) {
      var r = openHits[i]
      if (r.name === name && mx >= r.x - 2 && mx < r.x + r.w + 2 && my >= r.y - 2 && my < r.y + r.h + 2) {
        return { x: r.x, y: r.y, w: r.w, h: r.h, cx: Math.floor(mx), cy: Math.floor(my) }
      }
    }
    return { x: Math.floor(mx) - 2, y: Math.floor(my) - 1, w: 24, h: 11, cx: Math.floor(mx), cy: Math.floor(my) }
  }

  // ══════════════════════════════════════════════
  // 상호작용 상태 (슬라이더 · 크기 핸들)
  // ══════════════════════════════════════════════
  var sliderDrag = false
  var resizeDrag = null
  var lastHandleClick = 0

  function setOpacityFromMouse(mx, s, font) {
    var sg = sliderGeom(s, font)
    var span = sg.tx1 - sg.tx0
    if (span <= 0) return
    var v = Math.round(((mx - sg.tx0) / span) * 100)
    prefs.opacityOpen = Math.round(clamp(v, 0, 100))
  }
  function defaultPanelSize() { prefs.panelW = DEF.panelW; prefs.panelH = DEF.panelH }

  // ══════════════════════════════════════════════
  // 서버 답 — chat:who_res · chat:title_grades · chat:con_owned_res
  // ══════════════════════════════════════════════
  NetworkEvents.dataReceived('chat:who_res', event => safe('who_res', () => {
    var d = event.data
    if (!d) return
    if (!pending) return
    if (nowMs() - Number(pending.at || 0) > WAIT_MS) { whoFailed(); return }
    var name = nbtStr(d, 'name', pending.name)
    if (String(name) !== String(pending.name)) return
    if (nbtInt(d, 'ok', 0) !== 1) { dbg('who_res ' + name + ' ok 아님 — 정보 없음'); whoFailed(); return }
    var p = (pop && String(pop.name) === String(name)) ? pop : blankPop(name, pending.mx, pending.my)
    p.nick = nbtStr(d, 'nick', name)
    p.title = nbtStr(d, 'title', '없음')
    p.titleColor = nbtStr(d, 'titleColor', '')
    p.titleColor2 = nbtStr(d, 'titleColor2', '')
    p.nickColor = nbtStr(d, 'nickColor', 'white')
    p.life = nbtInt(d, 'life', 0)
    p.tier = nbtStr(d, 'tier', '')
    p.skills = nbtStr(d, 'skills', '')
    p.play = nbtInt(d, 'play', -1)
    p.party = nbtStr(d, 'party', '')
    p.partyN = nbtInt(d, 'partyN', 0)
    p.myParty = nbtStr(d, 'myParty', '')
    p.same = nbtInt(d, 'same', 0) === 1
    p.canInvite = nbtInt(d, 'canInvite', 0) === 1
    p.owned = nbtInt(d, 'owned', 0)
    p.ownedMax = nbtInt(d, 'ownedMax', 0)
    p.ready = true
    p.failed = false
    p.expired = false
    if (!p.lit) p.litPending = true
    dbg('who_res ' + name + ' ok — 카드 채움')
    pending = null
    pop = p
  }))

  NetworkEvents.dataReceived('chat:title_grades', event => safe('title_grades', () => {
    var d = event.data
    if (!d) return
    setTitleDefs(nbtStr(d, 'map', '{}'))
  }))

  NetworkEvents.dataReceived('chat:con_owned_res', event => safe('con_owned_res', () => {
    var d = event.data
    if (!d) return
    var raw = nbtStr(d, 'owned', '')
    var next = {}
    var parts = raw.split(',')
    for (var i = 0; i < parts.length; i++) {
      var id = String(parts[i]).replace(/^\s+|\s+$/g, '')
      if (id && CS.packById(id)) next[id] = true
    }
    ownedPacks = next
    if (conPop.pending) {
      if (ownedPacks[conPop.pending]) {
        conNotice('구매 완료! 이제 모든 콘을 보낼 수 있어요', 2600)
        prefs.pack = conPop.pending
        try { prefsSave() } catch (eS) {}
      } else {
        conNotice('구매하지 못했습니다 — 잔액을 확인해 주세요', 2600)
      }
      conPop.pending = ''
    }
  }))

  NetworkEvents.dataReceived('chat:whisper_peer', event => safe('whisper_peer', () => {
    var d = event.data
    if (!d) return
    lastWhisper.name = nbtStr(d, 'name', '')
    lastWhisper.nick = nbtStr(d, 'nick', lastWhisper.name)
  }))

  // ══════════════════════════════════════════════
  // 채팅 받기
  // ══════════════════════════════════════════════
  function onChatReceived(event) {
    var msg = null
    try { msg = event.getMessage() } catch (e) { return }
    if (!msg) return
    if (!vanillaCleared) clearVanilla()
    var fromPlayer = isPlayerChatEvent(event)
    var kind = kindOf(msg, fromPlayer)
    var e = buildEntry(msg, kind, fromPlayer)
    arch.unshift(e)
    while (arch.length > ARCH_MAX) arch.pop()
    var t = nowMs()
    recent.unshift({ e: e, at: t, until: t + CS.CLOSED_HOLD_MS })
    while (recent.length > CS.CLOSED_MAX) recent.pop()
    scrollOffset = 0
    if (kind !== 'chat' || kindLogLeft > 8) {
      kindLog('수신 ' + kind + (fromPlayer ? '(player)' : '(system)') + ' 「' + String(e.sys || e.rawBody || '').substring(0, 32) + '」')
    }
    // 자체 렌더러 — 바닐라 ChatComponent 에는 절대 넣지 않는다
    try { event.setCanceled(true) } catch (e2) { logOnce('메시지 숨기기', e2) }
  }

  function tryNative(priority, cls, handler) {
    try {
      NativeEvents.onEvent(priority, cls, handler)
      return true
    } catch (e1) {
      try { NativeEvents.onEvent(cls, handler); return true } catch (e2) { logOnce('이벤트 등록 ' + cls, e2); return false }
    }
  }

  // 1) 채팅 수신 — 분류 · 자체 모델 보관 · 바닐라 표시 취소
  tryNative('HIGHEST', 'net.neoforged.neoforge.client.event.ClientChatReceivedEvent', function (event) { return safe('chat_in', function () { onChatReceived(event) }) })

  // 2) 스크림 배경 + 닫힘 오버레이 — RenderGuiEvent$Post (모든 바닐라 HUD 뒤 · Z=500 · 깊이 검사 끔)
  tryNative('LOWEST', 'net.neoforged.neoforge.client.event.RenderGuiEvent$Post', function (event) { return safe('hud_post', function () {
    var g = evGui(event)
    if (!g) return
    ensurePrefs()
    if (mc.screen && isChat(mc.screen)) {
      try { if (mc.options && mc.options.hideGui) return } catch (eH) {}
      var s = mc.screen
      try { if (typeof g.flush === 'function') g.flush() } catch (eF0) {}
      var pose = null
      var pushed = false
      try {
        pose = g.pose()
        pose.pushPose()
        pushed = true
        pose.translate(0, 0, 500)
      } catch (eP) {
        if (pushed) { try { pose.popPose() } catch (eP2) {} }
        pushed = false
        pose = null
        logOnce('채팅 스크림 pose', eP)
      }
      try { if (RenderSysCls) RenderSysCls.disableDepthTest() } catch (eD) {}
      try {
        drawChatBackdrop(g, s)
        try { if (typeof g.flush === 'function') g.flush() } catch (eF1) {}
      } catch (eB) {
        logOnce('채팅 스크림', eB)
      } finally {
        if (pushed) { try { pose.popPose() } catch (eP3) {} }
        try { if (RenderSysCls) RenderSysCls.enableDepthTest() } catch (eE) {}
      }
      return
    }
    renderOverlay(g)
    // HUD 편집 중 — 열린 채팅창이 나올 자리(옮긴 dx·dy 포함)를 점선으로 미리 보여 준다
    try {
      if (HudEditApi && typeof HudEditApi.isEditing === 'function' && HudEditApi.isEditing()) drawEditPanelPreview(g, mc.font)
    } catch (ePv) {}
  }) })

  // 3) 파티·귓속말 탭에서 보낸 채팅은 그 채널로만
  tryNative('HIGHEST', 'net.neoforged.neoforge.client.event.ClientChatEvent', function (event) { return safe('chat_out', function () {
    if (tab !== TAB_PARTY && tab !== TAB_WHISPER) return
    var text = ''
    try { text = String(event.getMessage() || '') } catch (e) { text = '' }
    if (!text) return
    try { event.setCanceled(true) } catch (e2) {}
    text = text.replace(/§[0-9a-fk-orx]/gi, '').replace(/§/g, '')
    if (tab === TAB_PARTY) {
      try { mc.player.sendData(CS.CH.PARTY_MSG, { msg: text }) } catch (e3) { logOnce('chat:party_msg 전송', e3) }
    } else {
      try { mc.player.sendData(CS.CH.WHISPER_MSG, { msg: text }) } catch (e4) { logOnce('chat:whisper_msg 전송', e4) }
    }
  }) })

  // 4) 채팅 화면 열림 — EditBox 를 밑줄 입력줄 안쪽으로 (바닐라 채팅 글은 비어 있으므로 화면을 밀지 않는다)
  function ensurePrefs() {
    if (!prefsLoaded) prefsLoad()
  }
  tryNative('HIGHEST', 'net.neoforged.neoforge.client.event.ScreenEvent$Render$Pre', function (event) { return safe('render_pre', function () {
    chatScreenShift = 0
    chatShiftX = 0
    var s = evScreen(event)
    if (!isChat(s)) return
    ensurePrefs()
    // HUD 편집으로 옮긴 자리에 맞춰 바닐라 ChatScreen.height 보정(입력줄 배경 띠·자동완성 창을 옮긴 입력줄에 붙인다)
    try { syncChatVirtualHeight(s) } catch (eVH) {}
    fitInputBox(s, 0)
    // 채팅창이 열려 있는 동안 바닐라 ChatComponent 는 항상 비운다 —
    // 이벤트를 거치지 않고 바로 addMessage 되는 줄(클라 모드 알림 등)이나
    // 스크립트 재적용 전의 옛 줄이 우리 패널과 겹쳐 보이지 않게.
    try { clearVanilla() } catch (eCV) {}
  }) })

  // 5) 그리기 — 헤더·탭·메시지·입력줄·팝업 (ScreenEvent$Render$Post)
  tryNative('LOWEST', 'net.neoforged.neoforge.client.event.ScreenEvent$Render$Post', function (event) { return safe('render', function () {
    var s = evScreen(event)
    if (!isChat(s)) return
    var g = evGui(event)
    if (!g) return
    ensurePrefs()
    var font = mc.font
    var mx = evMouseX(event)
    var my = evMouseY(event)
    var p = panelRect(s)
    openPanelRect = p
    var tnow = nowMs()
    var phase = shimmerPhase(tnow)
    drawHeaderRow(g, font, s, p, mx, my)
    drawTabsRow(g, font, s, p, mx, my)
    drawMessagesOpen(g, font, s, mx, my, tnow, phase)
    drawOpenInput(g, font, s, mx, my)

    if (conPop.open) {
      var cl = beginPopLayer(g)
      try { drawConPopup(g, font, s, mx, my) } catch (eC) { logOnce('콘 팝업', eC) } finally { endPopLayer(g, cl) }
      return
    }
    if (!pop) return
    if (menuOff()) { closePop(); return }
    if (pop.litPending) {
      pop.litPending = false
      menuTry('강조 칸', function () { if (pop) pop.lit = litRect(pop.mx, pop.my, pop.name) }, null)
      if (pop) menuOk()
    }
    if (!pop) return
    if (pop.expired) {
      pop.expired = false
      if (!pop.ready) pop.failed = true
      menuTry('답 없음 배치', function () { if (pop) place(pop, s, font) }, null)
      if (!pop) return
    }
    if (!(pop.w > 0) || !(pop.h > 0)) {
      menuTry('팝업 재배치', function () { if (pop) place(pop, s, font) }, null)
      if (!pop) return
    }
    var layer = beginPopLayer(g)
    try { drawPop(g, font, pop, mx, my); menuOk() } catch (e) { menuFail('팝업 그리기', e) } finally { endPopLayer(g, layer) }
  }) })

  // 6) 클릭 — 콘 팝업 → 우클릭 메뉴 → 웃는 얼굴 버튼 → 슬라이더/핸들 → 탭 → 입력줄 → 이름 우클릭
  tryNative('HIGHEST', 'net.neoforged.neoforge.client.event.ScreenEvent$MouseButtonPressed$Pre', function (event) { return safe('click', function () {
    var s = evScreen(event)
    if (!isChat(s)) return
    ensurePrefs()
    var mx = evMouseX(event)
    var my = evMouseY(event)
    var b = evButton(event)
    var font = mc.font

    // 콘 팝업이 떠 있으면 먼저 처리
    if (conPop.open) {
      try { event.setCanceled(true) } catch (eC0) {}
      conPopClick(s, mx, my, b)
      return
    }

    var p = pop
    if (p) {
      if (hit(mx, my, { x: p.x, y: p.y, w: p.w, h: p.h })) {
        try { event.setCanceled(true) } catch (e0) {}
        if (b !== 0) return
        if (p.mode === 'ask') {
          if (!askReady(p)) return
          if (hit(mx, my, askRect(p, 0))) { p.ask = 0; p.mode = p.back || 'menu'; place(p, s, mc.font); return }
          if (hit(mx, my, askRect(p, 1))) {
            closePop()
            try { mc.player.sendData(CS.CH.INVITE, { name: p.name }) } catch (e1) { logOnce('chat:invite 전송', e1) }
          }
          return
        }
        if (p.mode === 'info') {
          var btns = infoButtons(p)
          if (hit(mx, my, btns.left)) { p.mode = 'menu'; place(p, s, mc.font); return }
          if (hit(mx, my, btns.right)) {
            if (canInviteRow(p)) { p.mode = 'ask'; p.back = 'info'; p.ask = nowMs(); place(p, s, mc.font) }
            return
          }
          return
        }
        for (var i = 0; i < ROWS.length; i++) {
          if (ROWS[i].k === 'sep') continue
          if (!hit(mx, my, rowRect(p, i))) continue
          if (ROWS[i].k === 'invite') {
            if (!canInviteRow(p)) return
            p.mode = 'ask'; p.back = 'menu'; p.ask = nowMs(); place(p, s, mc.font); return
          }
          if (ROWS[i].k === 'info') { p.mode = 'info'; place(p, s, mc.font); return }
          if (rowOff(p, ROWS[i])) return
          if (ROWS[i].k === 'whisper') { menuTry('귓속말', function () { doWhisper(p.name) }, null); return }
          if (ROWS[i].k === 'mail') { menuTry('우편 보내기', function () { doMail(p.name) }, null); return }
          if (ROWS[i].k === 'trade') { menuTry('거래 신청', function () { doTrade(p.name) }, null); return }
          return
        }
        return
      }
      closePop()
      if (b !== 1) { try { event.setCanceled(true) } catch (e2) {}; return }
    }

    // 웃는 얼굴 버튼 (입력줄 오른쪽) — 콘 팝업 열기
    if (b === 0) {
      var io = inputGeom(s)
      if (hit(mx, my, io.smiley)) {
        try { event.setCanceled(true) } catch (eSm) {}
        openConPop()
        return
      }
      // 슬라이더
      var sg = sliderGeom(s, font)
      if (hit(mx, my, sg.hitSlider)) {
        try { event.setCanceled(true) } catch (eSl) {}
        sliderDrag = true
        setOpacityFromMouse(mx, s, font)
        return
      }
      // 크기 핸들 (더블클릭 = 기본 크기)
      if (hit(mx, my, sg.hitHandle)) {
        try { event.setCanceled(true) } catch (eHd) {}
        var td = nowMs()
        if (td - lastHandleClick < 300) { defaultPanelSize(); lastHandleClick = 0; prefsSave() }
        else {
          lastHandleClick = td
          resizeDrag = { mx: mx, my: my, w: panelRect(s).w, h: panelRect(s).h }
        }
        return
      }
    }

    // 탭
    var rects = tabRects(s, font)
    if (b === 0) {
      for (var t = 0; t < rects.length; t++) {
        if (!hit(mx, my, rects[t])) continue
        try { event.setCanceled(true) } catch (e3) {}
        switchTab(rects[t].i)
        return
      }
    }

    // 입력줄 클릭 — EditBox 좌표 보정
    if (b === 0) {
      var iio = inputGeom(s)
      if (iio.w > 24 && hit(mx, my, { x: iio.x, y: iio.y, w: iio.w, h: iio.h })) {
        var icw = inputWidgetOf(s)
        if (icw && typeof icw.mouseClicked === 'function') {
          try {
            icw.mouseClicked(mx, my, b)
            try { event.setCanceled(true) } catch (eIC) {}
            return
          } catch (eMC) { logOnce('입력줄 클릭', eMC) }
        }
      }
    }

    // 이름 우클릭
    if (b !== 1) return
    if (menuOff()) return
    menuTry('이름 찾기', function () {
      var who = whoAt(mx, my)
      if (!who) return
      try { event.setCanceled(true) } catch (e6) {}
      openWho(who, mx, my)
    }, null)
  }) })

  // 7) 드래그 — 슬라이더 · 크기 핸들
  tryNative('HIGHEST', 'net.neoforged.neoforge.client.event.ScreenEvent$MouseDragged$Pre', function (event) { return safe('drag', function () {
    var s = evScreen(event)
    if (!isChat(s)) return
    if (!sliderDrag && !resizeDrag) return
    var mx = evMouseX(event)
    var my = evMouseY(event)
    if (sliderDrag) {
      setOpacityFromMouse(mx, s, mc.font)
      try { event.setCanceled(true) } catch (e1) {}
    }
    if (resizeDrag) {
      var dx = mx - resizeDrag.mx
      var dy = my - resizeDrag.my
      var bnd = panelBounds(s)
      // 핸들은 패널의 '오른쪽 위 모서리' — 아래로 끌면 위 모서리가 따라 내려오며 높이가 '줄어든다'
      // (2027-01-02 수정: 부호가 반대여서 아래로 끌면 오히려 커지며 줄어들지 않던 문제)
      var nw = clamp(Math.round(resizeDrag.w + dx), bnd.minW, bnd.maxW)
      var nh = clamp(Math.round(resizeDrag.h - dy), bnd.minH, bnd.maxH)
      prefs.panelW = nw
      prefs.panelH = nh
      try { event.setCanceled(true) } catch (e2) {}
    }
  }) })

  // 8) 버튼 뗌 — 드래그 종료 + 설정 저장
  tryNative('HIGHEST', 'net.neoforged.neoforge.client.event.ScreenEvent$MouseButtonReleased$Pre', function (event) { return safe('release', function () {
    if (!sliderDrag && !resizeDrag) return
    var wasSlider = sliderDrag
    sliderDrag = false
    resizeDrag = null
    prefsSave()
    if (wasSlider) { try { event.setCanceled(true) } catch (e1) {} }
  }) })

  // 9) 키 — ESC: 콘 팝업 → 우클릭 메뉴 닫기
  tryNative('HIGHEST', 'net.neoforged.neoforge.client.event.ScreenEvent$KeyPressed$Pre', function (event) { return safe('key', function () {
    if (!conPop.open && !pop) return
    if (!isChat(evScreen(event))) return
    var code = 0
    try { code = Math.floor(num(event.getKeyCode(), 0)) } catch (e) { code = 0 }
    if (code !== 256) return
    if (conPop.open) { closeConPop(); try { event.setCanceled(true) } catch (e1) {}; return }
    closePop()
    try { event.setCanceled(true) } catch (e2) {}
  }) })

  // 10) 휠 — 콘 팝업 페이지 · 우클릭 메뉴 닫기 · 메시지 스크롤
  tryNative('HIGHEST', 'net.neoforged.neoforge.client.event.ScreenEvent$MouseScrolled$Pre', function (event) { return safe('scroll', function () {
    var s = evScreen(event)
    if (!isChat(s)) return
    var delta = evScrollY(event)
    if (conPop.open) {
      var G = conGeom(s, mc.font)
      if (delta > 0 && G.canPrev) conGoFlat(G.flat - 1)
      else if (delta < 0 && G.canNext) conGoFlat(G.flat + 1)
      try { event.setCanceled(true) } catch (e0) {}
      return
    }
    if (pop) { closePop(); try { event.setCanceled(true) } catch (e1) {}; return }
    var a = msgArea(s)
    var ms = maxScroll(mc.font, chatWidth(s), msgViewH(s, a))
    if (ms <= 0) return
    var step = 22
    scrollOffset = clamp(scrollOffset + (delta > 0 ? step : (delta < 0 ? -step : 0)), 0, ms)
    try { event.setCanceled(true) } catch (e2) {}
  }) })

  // 11) 메뉴·콘 팝업이 떠 있는 동안 바닐라 툴팁은 끈다
  tryNative('HIGHEST', 'net.neoforged.neoforge.client.event.RenderTooltipEvent$Pre', function (event) { return safe('tooltip', function () {
    if (!pop && !conPop.open) return
    if (!isChat(mc.screen)) return
    try { event.setCanceled(true) } catch (e2) {}
  }) })

  // 12) 채팅창 닫기 — 팝업 닫고 설정 저장 · 오버레이 타이머는 마지막 메시지 기준으로 다시
  tryNative('NORMAL', 'net.neoforged.neoforge.client.event.ScreenEvent$Closing', function (event) { return safe('closing', function () {
    var cs = evScreen(event)
    if (!isChat(cs)) return
    restoreChatVirtualHeight(cs)
    closePop()
    closeConPop()
    sliderDrag = false
    resizeDrag = null
    try { prefsSave() } catch (e1) {}
  }) })

  // 13) 틱 — 기본 탭 적용 · 서버 정의 동기화 · 오버레이 정리 · 안전망
  try {
    ClientEvents.tick(function (event) { return safe('tick_net', function () {
      if (!menuTabApplied && mc.player) applyMenuDefaultTab()
      if (mc.player) {
        if (!syncedOnce) { syncedOnce = true; requestTitleDefs(true) }
        if (isChat(mc.screen)) {
          // 채팅창을 열 때마다 관리자 칭호 정의·보유 콘을 가볍게 새로 받는다 (5초 스로틀)
          requestTitleDefs(false)
        }
      } else { syncedOnce = false }
      if (recent.length > 0) pruneRecent(nowMs())
      // HUD 편집으로 옮긴 채팅창 — 바닐라 ChatScreen.height 보정 유지 · 다른 화면이면 원복 (안전망)
      try {
        if (mc.screen && isChat(mc.screen)) syncChatVirtualHeight(mc.screen)
        else restoreChatVirtualHeight(null)
      } catch (eVH) {}
      if (!pop && !pending && !conPop.open) return
      if (pending && nowMs() - Number(pending.at || 0) > WAIT_MS) whoFailed()
      if (!isChat(mc.screen)) { closePop() }
    }) })
  } catch (eTick) {
    logOnce('ClientEvents.tick 등록', eTick)
  }

  // 14) HUD 편집 등록 — 닫힘 오버레이 위치·배율 (기본 좌하단 · 0px 오프셋)
  try {
    if (HudEditApi && typeof HudEditApi.register === 'function') {
      HudEditApi.register('chat_overlay', {
        label: '채팅창 (닫힘·열림)',
        bounds: function (sw, sh) {
          var ww = num(sw, 640), hh = num(sh, 360)
          var font = null
          try { font = mc.font } catch (e1) { font = null }
          var entries = overlayEntries(recent.length === 0)
          if (entries.length === 0 || !font) {
            var bh = Math.max(14, overlayBox.h || 40)
            return { x: CLOSED_X, y: hh - CLOSED_BOTTOM - bh, w: CLOSED_W, h: bh }
          }
          return computeOverlayBox(ww, hh, font, entries)
        }
      })
    }
  } catch (eHeReg) { logOnce('HudEdit 등록', eHeReg) }

  // 15) 메뉴 화면 다리 — global.MenuCore.cli
  try {
    var menuBridge = global.MenuCore
    if (menuBridge && menuBridge.cli) {
      menuBridge.cli.chatSetTab = function (i) { return menuSetTab(i) }
      menuBridge.cli.chatGetTab = function () { return tab }
    }
  } catch (eBridge) {}

  // 16) QA · 미리보기용 손잡이 (client_log·시뮬레이션 전용 — 게임 동작에는 쓰이지 않는다)
  try {
    var CLI = CS.cli
    CLI.TAB_LABELS = TAB_LABELS
    CLI.prefs = function () { return prefs }
    CLI.setPrefs = function (p) { if (p) { for (var k in p) { if (Object.prototype.hasOwnProperty.call(p, k)) prefs[k] = p[k] } } }
    CLI.arch = function () { return arch }
    CLI.recent = function () { return recent }
    CLI.tab = function () { return tab }
    CLI.openHits = function () { return openHits }
    CLI.defs = function () { return titleDefs }
    CLI.scrollOffset = function () { return scrollOffset }
    CLI.owned = function () { return ownedPacks }
    CLI.conPop = function () { return conPop }
    CLI.conGeom = conGeom
    CLI.conTileRect = conTileRect
    CLI.conHover = function () { return conHover }
    CLI.conHoverGeom = conHoverGeom
    CLI.conChannel = conChannel
    CLI.conTotalPages = conTotalPages
    CLI.conFlatIndex = conFlatIndex
    CLI.conGoFlat = conGoFlat
    CLI.inputGeom = inputGeom
    CLI.inputBoxGeom = inputBoxGeom
    CLI.chatHudOffset = chatHudOffset
    CLI.chatVirt = function () { return chatVirt ? { realW: chatVirt.realW, realH: chatVirt.realH, virtW: chatVirt.virtW, virtH: chatVirt.virtH } : null }
    CLI.chatRealW = chatRealW
    CLI.chatRealH = chatRealH
    CLI.pop = function () { return pop }
    CLI.panelRect = panelRect
    CLI.panelBounds = panelBounds
    CLI.outerPanelRect = outerPanelRect
    CLI.msgArea = msgArea
    CLI.chatWidth = chatWidth
    CLI.suggestionBand = suggestionBand
    CLI.msgViewH = msgViewH
    CLI.sliderGeom = sliderGeom
    CLI.tabRects = tabRects
    CLI.overlayBox = function () { return overlayBox }
    CLI.feed = function (comp, fromPlayer) {
      var kind = kindOf(comp, fromPlayer)
      var e = buildEntry(comp, kind, !!fromPlayer)
      arch.unshift(e)
      while (arch.length > ARCH_MAX) arch.pop()
      var t = nowMs()
      recent.unshift({ e: e, at: t, until: t + CS.CLOSED_HOLD_MS })
      while (recent.length > CS.CLOSED_MAX) recent.pop()
      scrollOffset = 0
      return e
    }
    CLI.clear = function () { arch.length = 0; recent.length = 0; scrollOffset = 0; openHits = []; pop = null; conPop.open = false; conHoverReset() }
    CLI.overlayRenderable = function () { return recent.length > 0 }
  } catch (eCli) {}

  console.info(TAG + 'CH-B 「미니멀 보더리스 플랫」 채팅 클라이언트 준비 완료 (자체 렌더러 · 탭 5종 · 칭호 색1/색2 · 콘 · 닫힘 오버레이)')
})()
