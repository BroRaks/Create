// kubejs/client_scripts/Chat_Client_v1.js
// 채팅 확장 클라이언트 — ① 채팅 이름 우클릭 메뉴 ② 채팅 탭(전체 / 일반 / 파티 / 귓속말 / 시스템)
//
// 필요 파일
//   kubejs/server_scripts/Chat_Server_v1.js       (chat:who · chat:invite · chat:party_msg · chat:whisper_msg)
//   kubejs/server_scripts/Profile_Server_v18.js   (이름에 아이디 삽입 + chat:player 표식)
//   kubejs/assets/kubejs/textures/gui/chat_v1/panel.png · tab_on.png · tab_off.png   (차콜 슬레이트 카드 · 알약 탭)
//   kubejs/assets/kubejs/textures/gui/chat_slate/frame.png · icons.png                (설계 px×2 아틀라스 · 48x48 아이콘 6종)
//
// 디자인 (2026-12-18 · 3번 시안 '차콜 슬레이트 모던 RPG')
//   · 채팅창 전체(메시지 · 탭 · 입력줄)를 어두운 차콜 슬레이트 반투명 라운드 카드(#1E2229 + #3A414E 테두리)로 감싼다.
//     카드 배경은 RenderGuiEvent$Post(모든 바닐라 HUD — 핫바·체력·갑옷·경험치·배고픔 — 가 끝난 뒤)에서 Z=500 · 깊이 검사 끔으로 그려
//     HUD 가 카드 위로 올라오지 않게 한다(2026-12-19 '채팅창이 핫바에 가려져' 수정). ChatScreen.render 는 그 뒤라 채팅 글자·입력 글자는 카드 위다.
//     탭·테두리 링·팝업은 ScreenEvent$Render$Post 에서 그린다.
//     왼쪽 여백(PANEL_X=8)을 두어 라운드 모서리가 화면 밖으로 잘리지 않게 하고, 채팅 화면을 오른쪽으로 민 양만큼 EditBox 도 안쪽 패딩에 맞춘다.
//   · 팝업(우클릭 메뉴·프로필 카드)은 카드(CHAT_Z=500)보다 위 Z(POP_Z=650)에서 깊이 검사를 끄고 g.flush() 로 그린다.
//     (RenderType.gui 는 깊이 검사(LEQUAL)·깊이 쓰기를 함께 해서, 카드가 남긴 z=500 깊이보다 아래 Z(예전 400)에 그린 팝업은
//      그 깊이가 남아 있으면 가려져 안 보인다 — 2026-12-19)
//   · 채팅 화면을 오른쪽으로 민 양(chatShiftX)은 마우스 좌표 → 바닐라 채팅 좌표 변환에도 그대로 쓴다:
//     ChatComponent.getClickedComponentStyleAt(x, y) 는 밀기 전 좌표계 기준이라 x 에서 chatShiftX 를 빼고 조회한다.
//     (안 빼면 닉네임보다 12px 오른쪽 글자를 찾아 우클릭해도 아무것도 안 뜨거나 강조 칸이 닉네임 왼쪽에 어긋난다)
//   · 탭은 둥근 알약(pill) — 활성 탭은 청록 테두리(#4AB3D4) · 비활성은 차분한 슬레이트 알약.
//   · 우클릭 팝업·프로필 카드: 둥근 슬레이트 카드 + 얼굴 액자 + 닉네임 + [칭호] + 생활 Lv.XX + 구분선
//     + 각 행 앞 모던 아이콘(정보 · 초대 · 귓속말 · 우편 · 거래) + 호버 시 슬레이트 하이라이트 바.
//     텍스처가 없거나 blit 이 실패하면 그 조각만 fill 그리기로 폴백한다.
//
// 동작
//   · 채팅창(ChatScreen) 왼쪽 아래, 입력줄 바로 위 빈 띠에 [전체][일반][파티][귓속말][시스템] 탭을 그린다.
//     한글패치 모드의 [한글]/[ENG] 표시 자리(height-27 ~ height-16)를 비켜 탭을 height-39 에 앉힌다 (아래 TAB_TOP).
//     탭을 누르면 그 분류의 메시지만 보인다 (전체 = 모드 발전과제만 빼고 모두, 일반 = 일반 채팅만,
//     파티 = 파티 채팅, 귓속말 = 귓속말, 시스템 = 입장·알림·발전과제 전부).
//     발전과제는 기본(minecraft:)만 전체에도 뜨고, 그 밖(모드·커스텀)은 시스템 탭에만 뜬다 (2026-12-20).
//     '파티' 탭에서 글을 치면 /파티 를 치지 않아도 파티원에게만 간다 (ClientChatEvent → chat:party_msg).
//     '귓속말' 탭에서 글을 치면 마지막 귓속말 상대에게 간다 (ClientChatEvent → chat:whisper_msg,
//     상대는 서버가 기억하고 chat:whisper_peer 로 알려 준다. 상대가 없으면 서버가 안내를 띄운다).
//   · 채팅에서 사람 이름(칭호·닉네임)을 우클릭하면 마우스 옆에 작은 메뉴가 뜬다.
//        [face] [칭호] 닉네임            생활 42
//        ────────────────────────────────
//        정보 보기
//        파티 초대                     같은 파티
//        ────────────────────────────────
//        귓속말
//        우편 보내기
//        거래 신청                     오프라인
//     · 정보 보기 = 프로필 카드(착용 칭호·보유 칭호·생활 6종·플레이 시간·파티)
//     · 파티 초대 = 한 번 더 묻고(350ms 클릭 가드) [취소]/[초대] → 서버가 FTB Teams 로 초대
//     · 귓속말    = 채팅 입력창을 열고 `/w <아이디> ` 를 채워 둔다 (이어서 쓰고 Enter)
//     · 우편 보내기 = 우편함 쓰기 화면(Mail_Client_v1)을 열면서 받는 사람을 채운다 (오프라인도 가능)
//     · 거래 신청  = `/거래 <아이디>` 를 서버로 바로 보낸다 (거리·전투 판정은 Trade_Server_v1 이 한다)
//     · 접속하지 않은 사람에게는 귓속말·거래 행을 `오프라인` 으로 비활성 (우편은 그대로 보낼 수 있다)
//     · 자기 이름도 우클릭으로 열린다 (2026-12-19) — 정보 보기만 되고 초대·귓속말·우편·거래는 `본인` 으로 비활성
//     · 팝업 밖 클릭 · ESC · 휠 = 팝업만 닫힌다 (채팅창은 그대로)
//     · 우클릭 한 번에 채팅 조회(자바 호출)는 1회, 서버 전송 1회. 메뉴는 즉시 열고 값만 답이 오면 채운다
//     · 이 경로에서 예외가 두 번 나면 5초만 쉽다 (이번 판 내내 끄지 않는다 — 조용히 안 뜨는 상태 방지)
//
// 분류 표식 (Profile_Server_v18 · Chat_Server_v1 이 심는다)
//   줄 맨 앞 Style.insertion = 'chat:player' | 'chat:party' | 'chat:whisper'
//                              | 'chat:adv_basic'(기본 발전과제) | 'chat:adv_mod'(그 밖 발전과제, ProfileNick_Server_v1)
//                              → 화면에는 안 보이고 분류에만 쓴다
//   표식이 없는 바닐라 귓속말(/w 선택자 등 서버가 못 가로챈 것)은 번역 키·문구로 귓속말로 분류한다
//   이름 부분 Style.insertion = 아이디                         → 우클릭 대상 식별
//
// Rhino 규칙
//   · var 만 쓴다 (let/const/템플릿리터럴/옵셔널체이닝 금지) · 함수 선언은 밖에 두고 콜백에서는 부르기만
//   · g.fill 은 끝점 좌표 → fillRect(g,x,y,w,h,col) 로 통일
//   · drawString 은 시그니처를 명시한다 (6인자 int/float 오버로드 충돌)
//   · blit 은 11인자만 — 얼굴도 PlayerFaceRenderer(블렌드를 직접 끄고 켬) 대신 11인자 blit 으로 그린다
//   · 서버 답(chat:who_res) 처리와 틱 안전망에서는 자바 렌더·레이아웃 호출을 하지 않는다(표시만 세우고 렌더 단계에서 반영)
(() => {
  var TAG = '[Chat] '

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

  var SHARED = global.ProfileShared

  // ══════════════════════════════════════════════
  // 색 — 차콜 슬레이트 + 청록 포인트 (3번 시안)
  // ══════════════════════════════════════════════
  var C_TEAL = (0xFF5CC6E8 | 0)         // 청록 테두리 · 강조
  var C_TEAL_TXT = (0xFFA9E9FC | 0)     // 활성 탭 · 하이라이트 글자
  var C_TEAL_BG = (0xFF1B3A47 | 0)      // 활성 탭 바탕(폴백)
  var C_TEXT = (0xFFEDF2F9 | 0)         // 본문 글자
  var C_DIM = (0xFFAEB9C9 | 0)          // 보조 글자(라벨 · 비활성 탭)
  var C_DIM2 = (0xFF6F7A8B | 0)         // 흐린 글자(오프라인 · 구분)
  var C_GREEN = (0xFF79D794 | 0)        // 생활 Lv
  var C_GOLD = (0xFFE9C46A | 0)         // 칭호 기본색
  var C_BG = (0xEA1B1F27 | 0)           // 카드 바탕(폴백)
  var C_BG_HI = (0xFF262C36 | 0)
  var C_BG_LO = (0xFF141A21 | 0)
  var C_BORDER = (0xFF3A414E | 0)
  var C_BORDER_HI = (0xFF59657A | 0)
  var C_LINE = (0x993A414E | 0)         // 구분선
  var C_ROW_HOV = (0xFF2E3542 | 0)      // 호버 행 바탕(폴백)

  // ══════════════════════════════════════════════
  // 텍스처 — assets/kubejs/textures/gui/chat_v1/
  //   panel.png 32x32 (모서리 8 = 9조각 1:1) · tab_on/tab_off 32x12 (양끝 6 = 3조각 1:1)
  // ══════════════════════════════════════════════
  var TEX = {
    panel: 'kubejs:textures/gui/chat_v1/panel.png',
    tabOn: 'kubejs:textures/gui/chat_v1/tab_on.png',
    tabOff: 'kubejs:textures/gui/chat_v1/tab_off.png'
  }
  var TEX_SIZE = { panel: [32, 32], tabOn: [32, 12], tabOff: [32, 12] }

  // 차콜 슬레이트 아틀라스 — assets/kubejs/textures/gui/chat_slate/ (4배 슈퍼샘플 → 설계 px×2)
  var SL = 'kubejs:textures/gui/chat_slate/'
  var STEX = { frame: SL + 'frame.png', icons: SL + 'icons.png' }
  var STEX_SIZE = { frame: [256, 256], icons: [288, 48] }
  var STEX_SCALE = { frame: 2, icons: 1 }
  // frame.png 9조각 [x, y, 모서리 c, 변 e] (설계 px)
  var N9 = {
    card: [0, 0, 12, 16],
    rowHover: [48, 16, 5, 12],
    btnSlate: [74, 16, 6, 12],
    btnSlateH: [102, 16, 6, 12],
    btnTeal: [0, 48, 6, 12],
    btnTealH: [28, 48, 6, 12],
    faceFrame: [56, 48, 7, 10]
  }
  // frame.png 3조각 [x, y, w, h, cap] (설계 px) — 입력줄 알약 바 · 테두리 링
  var S3 = {
    input: [48, 0, 32, 12, 6],
    inputRing: [84, 0, 32, 12, 6]
  }
  // icons.png — 48x48 셀 6개 (화면에는 12px 안팎)
  var IC = {
    info: [0, 0, 48, 48], invite: [48, 0, 48, 48], whisper: [96, 0, 48, 48],
    mail: [144, 0, 48, 48], trade: [192, 0, 48, 48], send: [240, 0, 48, 48]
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
      if (!rm) { TX.tried = false; return }
      for (var grp = 0; grp < 2; grp++) {
        var tbl = grp === 0 ? TEX : STEX
        for (var k in tbl) {
          try {
            var p = String(tbl[k])
            if (p.indexOf('kubejs:') === 0) p = p.substring(7)
            var rl = txRl(p)
            if (!rl) continue
            var res = rm.getResource(rl)
            var present = !!(res && (typeof res.isPresent === 'function' ? res.isPresent() : true))
            if (present) TX.map[k] = rl
          } catch (e1) {}
        }
      }
    } catch (e) {}
  }

  // 11인자 blit — u/v/sw/sh 는 설계 px 로 넘기고 아틀라스(STEX_SCALE)만 배 해 준다
  function txBlit(g, key, dx, dy, dw, dh, u, v, sw, sh) {
    if (!TX.tried) txInit()
    var rl = TX.map[key]
    var sz = TEX_SIZE[key] || STEX_SIZE[key]
    if (!rl || !sz) return false
    dx = Math.round(dx); dy = Math.round(dy); dw = Math.round(dw); dh = Math.round(dh)
    if (dw <= 0 || dh <= 0 || sw <= 0 || sh <= 0) return true
    var sc = STEX_SCALE[key] || 1
    try {
      g.blit(rl, dx, dy, dw, dh, u * sc, v * sc, sw * sc, sh * sc, sz[0], sz[1])
      return true
    } catch (e) {
      delete TX.map[key]
      logOnce('텍스처 blit(' + key + ')', e)
      return false
    }
  }

  // 9조각 (모서리 1:1, 가운데만 늘림)
  function txNine(g, key, x, y, w, h, c) {
    if (!TX.tried) txInit()
    var sz = TEX_SIZE[key]
    if (!sz || !TX.map[key]) return false
    var tw = sz[0], th = sz[1]
    x = Math.round(x); y = Math.round(y); w = Math.round(w); h = Math.round(h)
    if (w <= 0 || h <= 0) return true
    var d = Math.min(c, Math.floor(w / 2) - 1, Math.floor(h / 2) - 1)
    if (d < 2) return txBlit(g, key, x, y, w, h, 0, 0, tw, th)
    if (!txBlit(g, key, x, y, d, d, 0, 0, c, c)) return false
    if (!txBlit(g, key, x + w - d, y, d, d, tw - c, 0, c, c)) return false
    if (!txBlit(g, key, x, y + h - d, d, d, 0, th - c, c, c)) return false
    if (!txBlit(g, key, x + w - d, y + h - d, d, d, tw - c, th - c, c, c)) return false
    if (!txBlit(g, key, x + d, y, w - 2 * d, d, c, 0, tw - 2 * c, c)) return false
    if (!txBlit(g, key, x + d, y + h - d, w - 2 * d, d, c, th - c, tw - 2 * c, c)) return false
    if (!txBlit(g, key, x, y + d, d, h - 2 * d, 0, c, c, th - 2 * c)) return false
    if (!txBlit(g, key, x + w - d, y + d, d, h - 2 * d, tw - c, c, c, th - 2 * c)) return false
    return txBlit(g, key, x + d, y + d, w - 2 * d, h - 2 * d, c, c, tw - 2 * c, th - 2 * c)
  }

  // 3조각 (양끝 1:1, 가운데만 늘림)
  function txThree(g, key, x, y, w, h, cap) {
    if (!TX.tried) txInit()
    var sz = TEX_SIZE[key]
    if (!sz || !TX.map[key]) return false
    var tw = sz[0], th = sz[1]
    x = Math.round(x); y = Math.round(y); w = Math.round(w); h = Math.round(h)
    if (w <= 0 || h <= 0) return true
    if (w < 2 * cap + 2) return txBlit(g, key, x, y, w, h, 0, 0, tw, th)
    if (!txBlit(g, key, x, y, cap, h, 0, 0, cap, th)) return false
    if (!txBlit(g, key, x + w - cap, y, cap, h, tw - cap, 0, cap, th)) return false
    return txBlit(g, key, x + cap, y, w - 2 * cap, h, cap, 0, tw - 2 * cap, th)
  }

  // 아틀라스(frame.png) 9조각 — reg = [x, y, 모서리 c, 변 e] (설계 px)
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
    return txBlit(g, key, x + c, y + c, mw, mh, sx + c, sy + c, e, e)
  }

  function txNineSlate(g, name, x, y, w, h) {
    return txNineReg(g, 'frame', N9[name], x, y, w, h)
  }

  // 아틀라스(frame.png) 3조각 — reg = [x, y, w, h, cap] (설계 px)
  function txThreeReg(g, key, reg, x, y, w, h) {
    if (!reg) return false
    var sx = reg[0], sy = reg[1], sw = reg[2], sh = reg[3], cap = reg[4]
    x = Math.round(x); y = Math.round(y); w = Math.round(w); h = Math.round(h)
    if (w <= 0 || h <= 0) return true
    if (w < 2 * cap + 2) return txBlit(g, key, x, y, w, h, sx, sy, sw, sh)
    if (!txBlit(g, key, x, y, cap, h, sx, sy, cap, sh)) return false
    if (!txBlit(g, key, x + w - cap, y, cap, h, sx + sw - cap, sy, cap, sh)) return false
    return txBlit(g, key, x + cap, y, w - 2 * cap, h, sx + cap, sy, sw - 2 * cap, sh)
  }

  function txThreeSlate(g, name, x, y, w, h) {
    return txThreeReg(g, 'frame', S3[name], x, y, w, h)
  }

  // 48x48 아이콘 (chat_slate/icons.png) — 화면에는 12px 안팎으로 그린다
  function txIcon(g, name, x, y, s) {
    var reg = IC[name]
    if (!reg) return false
    return txBlit(g, 'icons', x, y, s, s, reg[0], reg[1], reg[2], reg[3])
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

  var DRAW_STR_SIG = 'drawString(net.minecraft.client.gui.Font,java.lang.String,int,int,int,boolean)'
  var DRAW_COMP_SIG = 'drawString(net.minecraft.client.gui.Font,net.minecraft.network.chat.Component,int,int,int,boolean)'

  function componentOf(s, bold) {
    var t = Text.of(String(s === undefined || s === null ? '' : s))
    if (bold) {
      try { t = t.bold() } catch (e) {}
    }
    return t
  }

  // 글자 — 굵게는 Component 오버로드, 실패하면 한 번 더 그려 흉내 낸다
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

  function drawTxtR(g, font, s, right, y, col, shadow, bold) {
    drawTxt(g, font, s, right - tw(font, s, bold), y, col, shadow, bold)
  }

  function drawTxtC(g, font, s, cx, y, col, shadow, bold) {
    drawTxt(g, font, s, Math.round(cx - tw(font, s, bold) / 2), y, col, shadow, bold)
  }

  function fitText(font, s, maxW, bold) {
    var str = String(s === undefined || s === null ? '' : s)
    if (tw(font, str, bold) <= maxW) return str
    var out = ''
    for (var i = 0; i < str.length; i++) {
      if (tw(font, out + str.charAt(i) + '..', bold) > maxW) break
      out += str.charAt(i)
    }
    return out.length > 0 ? out + '..' : ''
  }

  var logged = {}
  function logOnce(what, err) {
    var k = what + ':' + String(err)
    if (logged[k]) return
    logged[k] = true
    // 다음에 또 터질 때 원인을 바로 찾을 수 있게 스택이 있으면 같이 남긴다
    var stack = ''
    try { if (err && err.stack) stack = ' @ ' + String(err.stack) } catch (e3) {}
    console.error(TAG + what + ': ' + err + stack)
  }

  function safe(label, fn) {
    try { return fn() } catch (e) { logOnce(label, e) }
    return undefined
  }

  // 숫자로 쓸 수 없는 값(NaN·Infinity)은 기본값으로 — 좌표가 NaN 이면 fill/blit 이 화면을 깨뜨린다
  function num(v, defVal) {
    var n = Number(v)
    if (n !== n || n === Infinity || n === -Infinity) return defVal
    return n
  }

  // ══════════════════════════════════════════════
  // 우클릭 메뉴 안전장치
  //   · 우클릭 한 번에 자바 쪽을 여러 번 두드리지 않는다 (조회 1회 + 전송 1회)
  //   · 이 경로에서 예외가 나면 [Chat] 으로 한 번만 남긴다
  //   · 같은 예외가 두 번 나면 5초만 쉰다 — 예전처럼 이번 판 내내 메뉴를 꺼 버리면
  //     "우클릭해도 아무것도 안 뜬다" 가 조용히 계속되므로, 잠깐 쉬고 다시 시도한다
  // ══════════════════════════════════════════════
  var MENU_FAIL_MAX = 2
  var MENU_BACKOFF_MS = 5000
  var menuFails = 0
  var menuBanUntil = 0

  function menuOff() { return Date.now() < menuBanUntil }

  function menuFail(where, e) {
    menuFails++
    logOnce('우클릭 메뉴 ' + where, e)
    if (menuFails >= MENU_FAIL_MAX) {
      menuFails = 0
      menuBanUntil = Date.now() + MENU_BACKOFF_MS
      closePop()
    }
  }

  // 한 번 제대로 그려졌으면 실패 수를 되돌린다 (가끔 나는 한 번짜리 오류로 잠기지 않게)
  function menuOk() {
    if (menuFails > 0) menuFails = menuFails - 1
  }

  // 진단용 — client.log 에 남길 줄을 이번 판에서 몇 줄로 제한한다 (로그 더미가 되지 않게)
  var dbgLeft = 8

  function dbg(msg) {
    if (dbgLeft <= 0) return
    dbgLeft--
    try { console.info(TAG + msg) } catch (e) {}
  }

  // 탭 분류·전환 진단 — 이번 판에서 16줄만 client.log 에 남긴다 (탭이 안 걸러지는 문제 추적용)
  var kindLogLeft = 16

  function kindLog(msg) {
    if (kindLogLeft <= 0) return
    kindLogLeft--
    try { console.info(TAG + msg) } catch (e) {}
  }

  // 우클릭 메뉴 경로 전용 — 어떤 예외도 밖으로 내보내지 않는다
  function menuTry(where, fn, defVal) {
    try { return fn() } catch (e) { menuFail(where, e); return defVal }
  }

  // ══════════════════════════════════════════════
  // 화면 · 이벤트 도우미
  // ══════════════════════════════════════════════
  function isChat(s) {
    if (!s) return false
    if (ChatScreenCls) {
      try { return s instanceof ChatScreenCls } catch (e) {}
    }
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

  // 내 이름 — 한 번만 읽어 둔다 (우클릭마다 프로필 조회를 하지 않게)
  var myNameCache = ''

  function strOf(v) {
    if (v === null || v === undefined) return ''
    try { if (typeof v.getString === 'function') return String(v.getString()) } catch (e) {}
    try { return String(v) } catch (e2) {}
    return ''
  }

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
  // 탭
  // ══════════════════════════════════════════════
  var TAB_ALL = 0, TAB_GENERAL = 1, TAB_PARTY = 2, TAB_WHISPER = 3, TAB_SYS = 4
  var TAB_LABELS = ['전체', '일반', '파티', '귓속말', '시스템']
  var tab = TAB_ALL
  var lastWhisper = { name: '', nick: '' }   // 서버(chat:whisper_peer)가 알려 주는 마지막 귓속말 상대

  var arch = []          // 받은 메시지 (최신이 0번) { msg, kind, name }
  var ARCH_MAX = 100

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

  // 표식 없는 바닐라 귓속말 판정 — 번역 키가 정확하고, 문구는 폴백이다
  //   수신 commands.message.display.incoming / 발신 commands.message.display.outgoing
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

  // 표식은 루트뿐 아니라 자식 조각에도 있을 수 있다 (빈 루트 표식이 전송 중 떨어지는 경우 대비)
  function findMark(comp, depth) {
    if (!comp || depth > 6) return ''
    var ins = compInsertion(comp)
    if (ins === 'chat:party' || ins === 'chat:whisper' || ins === 'chat:player') return ins
    if (ins === 'chat:adv_basic' || ins === 'chat:adv_mod') return ins
    try {
      var sibs = comp.getSiblings()
      if (sibs) {
        for (var i = 0; i < sibs.size(); i++) {
          var found = findMark(sibs.get(i), depth + 1)
          if (found) return found
        }
      }
    } catch (e) {}
    return ''
  }

  // 분류 표식(chat:...)이 떨어져도 프로필 채팅 줄에만 심는 '이름 칸 아이디'(ASCII 아이디)가 남아 있으면
  // 일반 채팅 줄이다 — Profile_Server_v18 이 이름 칸에만 아이디를 심고 분류 표식은 chat: 로 시작한다.
  function hasPlayerNameMark(comp, depth) {
    if (!comp || depth > 6) return false
    var ins = compInsertion(comp)
    if (ins && ins.indexOf('chat:') !== 0 && /^[A-Za-z0-9_]{2,16}$/.test(ins)) return true
    try {
      var sibs = comp.getSiblings()
      if (sibs) {
        for (var i = 0; i < sibs.size(); i++) {
          if (hasPlayerNameMark(sibs.get(i), depth + 1)) return true
        }
      }
    } catch (e) {}
    return false
  }

  // 시스템 알림에 쓰는 [태그] — 프로필 채팅의 [칭호] 와 구별하는 데만 쓴다
  var SYSTEM_TAGS = {
    '파티': 1, '귓속말': 1, '우편': 1, '우편함': 1, '청소': 1, '출석': 1, '거래': 1, '경매': 1,
    '상점': 1, '모루': 1, '강화': 1, '각인': 1, '감정': 1, '영토': 1, '생활': 1, '랭킹': 1,
    '서버': 1, '공지': 1, '알림': 1, '시스템': 1, '채팅': 1, '사냥': 1, '요리': 1, '채굴': 1,
    '제련': 1, '낚시': 1, '축산': 1, '농사': 1, 'Forge': 1, 'Engrave': 1, 'Appraise': 1,
    'Life': 1, 'Ranking': 1, 'Attendance': 1, 'Chunk': 1, 'Party': 1, 'Trade': 1, 'Mail': 1,
    'Exchange': 1, 'Shop': 1, 'Chat': 1, 'Voice': 1, 'Group': 1, 'FTB': 1, 'Server': 1, 'WorldEdit': 1
  }

  // 표식도 이름 삽입값도 없이 글자만 남은 프로필 형식 일반 채팅: "[칭호] 닉네임 : 내용" / "닉네임 : 내용"
  //   ' : ' 앞은 (선택)[칭호] + 닉네임(한글/영문/숫자/_/공백 1~16자 — /프로필 닉네임 규칙)이어야 한다.
  //   [우편]·[청소]·[출석] 같은 시스템 태그나 안내 문장은 걸러진다.
  function looksLikeProfileChat(t) {
    if (!t) return false
    var idx = t.indexOf(' : ')
    if (idx <= 0 || idx > 36) return false
    var head = t.substring(0, idx)
    var body = t.substring(idx + 3)
    if (!body) return false
    if (head.charAt(0) === ' ') return false   // 앞공백으로 시작하는 안내·진단 문장("  L1 루트 테이블 : …") 제외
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

  // ClientChatReceivedEvent$Player(PlayerChatMessage) 인가 — 플레이어가 친 채팅은 표식이 없어도 일반 대화다
  function isPlayerChatEvent(event) {
    try {
      if (event && typeof event.getPlayerChatMessage === 'function') return true
    } catch (e1) {}
    try {
      if (event && typeof event.isSystem === 'function') return event.isSystem() === false
    } catch (e2) {}
    return false
  }

  // 'chat' = 일반 플레이어 채팅 · 'party' = 파티 채팅 · 'whisper' = 귓속말 · 'system' = 그 밖(입장·알림)
  // 'adv_basic' = 기본(minecraft:) 발전과제 · 'adv_mod' = 모드·커스텀 발전과제 (시스템 탭에만)
  function kindOf(comp, fromPlayer) {
    var ins = findMark(comp, 0)
    if (ins === 'chat:party') return 'party'
    if (ins === 'chat:whisper') return 'whisper'
    if (ins === 'chat:player') return 'chat'
    if (ins === 'chat:adv_basic') return 'adv_basic'
    if (ins === 'chat:adv_mod') return 'adv_mod'
    var t = plainOf(comp)
    // 표식이 떨어져도 분류하는 폴백 — 파티·귓속말은 접두사, 일반 채팅은 아래 규칙.
    // (파티 메시지가 '시스템'으로 분류돼 파티 탭에서 숨겨졌던 것과 같은 일이 일반 채팅에도 생긴다)
    if (t.indexOf('[파티] ') === 0 || t.indexOf('[파티]') === 0) return 'party'
    if (isVanillaWhisper(comp, t)) return 'whisper'
    if (t.charAt(0) === '<') {
      var gt = t.indexOf('> ')
      if (gt > 0 && t.substring(0, gt).indexOf(' @') > 0) return 'party'   // FTB 팀 채팅 "<이름 @팀> ..."
      if (gt > 0) return 'chat'                                            // 바닐라 플레이어 채팅 "<이름> 내용"
    }
    if (fromPlayer) return 'chat'
    // 표식 없는 발전과제 줄(표식 유실·바닐라 방송) — 기본인지 알 수 없으니 전체에는 안 띄우고 시스템에만 둔다
    if ((t.indexOf('발전과제 [') >= 0 && t.indexOf('달성') >= 0) ||
        t.indexOf('has made the advancement [') >= 0 ||
        t.indexOf('has completed the challenge [') >= 0 ||
        t.indexOf('has reached the goal [') >= 0) return 'adv_mod'
    if (hasPlayerNameMark(comp, 0)) return 'chat'
    if (looksLikeProfileChat(t)) return 'chat'
    return 'system'
  }

  function allowed(kind) {
    // 전체 = 모드·커스텀 발전과제만 빼고 모두 (기본 발전과제는 전체에도 뜬다)
    if (tab === TAB_ALL) return kind !== 'adv_mod'
    if (tab === TAB_GENERAL) return kind === 'chat'
    if (tab === TAB_PARTY) return kind === 'party'
    if (tab === TAB_WHISPER) return kind === 'whisper'
    // 시스템 = 입장·알림 + 발전과제 전부 (기본·모드 모두)
    return kind === 'system' || kind === 'adv_basic' || kind === 'adv_mod'
  }

  // 탭을 바꾸면 지금 탭에 맞는 메시지만 남기고 다시 채운다 (바닐라 API 만 쓴다)
  //   1.21.1 ChatComponent.clearMessages(boolean) · addMessage(Component[, MessageSignature, GuiMessageTag])
  //   (javap 로 확인한 시그니처 그대로 — 달라지면 addMessage 1인자로 한 번 더 시도한다)
  function rebuild() {
    var c = hud()
    if (!c) return -1
    try { c.clearMessages(false) } catch (e1) { logOnce('clearMessages', e1); return -1 }
    var n = 0
    for (var i = arch.length - 1; i >= 0; i--) {
      if (!allowed(arch[i].kind)) continue
      var added = false
      try { c.addMessage(arch[i].msg, null, null); added = true } catch (e2a) {}
      if (!added) {
        try { c.addMessage(arch[i].msg); added = true } catch (e2b) { logOnce('addMessage', e2b); break }
      }
      if (!added) break
      n++
      if (n >= 100) break
    }
    return n
  }

  function switchTab(i) {
    if (tab === i) return
    tab = i
    closePop()
    var shown = rebuild()
    kindLog('탭 → ' + TAB_LABELS[i] + ' · 표시 ' + shown + '줄 / 보관 ' + arch.length + '줄')
  }

  // 메뉴 화면(켜고 끄기 › 채팅 기본 탭)에서 부르는 탭 설정 — 탭 5종(전체0 · 일반1 · 파티2 · 귓속말3 · 시스템4)
  //   메뉴의 전체/파티/시스템은 CHAT_TAB_IDS [0, 2, 4] 로 온다
  function menuSetTab(i) {
    var t = Math.floor(Number(i) || 0)
    if (t !== TAB_ALL && t !== TAB_GENERAL && t !== TAB_PARTY && t !== TAB_WHISPER && t !== TAB_SYS) t = TAB_ALL
    if (tab === t) return true
    tab = t
    try { closePop() } catch (e0) {}
    try { rebuild() } catch (e1) {}
    try { kindLog('메뉴 기본 탭 → ' + TAB_LABELS[t]) } catch (e2) {}
    return true
  }
  var menuTabApplied = false
  function applyMenuDefaultTab() {
    if (menuTabApplied) return false
    try {
      var mc0 = global.MenuCore
      // 메뉴 설정 파일을 아직 읽지 않았으면 다음 틱에 다시 (Menu_Client 가 cfgLoaded 를 세운다)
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

  // 탭 줄 자리 — 화면 아래에서 탭 위까지 39px (탭 높이 12 → 탭은 height-39 ~ height-28)
  //
  //  왜 39 인가 (한글패치 KoreanPatch 1.9.6 Neoforge 의 [한글]/[ENG] 표시와 겹치지 않게)
  //   · 배지 상자는 ChatScreenMixin 이 height-27 에 놓고 높이 12 (테두리 1 + 글자 9 + 여백 2)
  //     → 배지가 height-27 ~ height-16 을 차지한다. x 는 채팅 커서를 따라 움직인다.
  //   · 배지는 x 가 커서를 따라가서 옆으로 비켜 설 수 없다 → 탭을 배지 위로 올린다.
  //   · 바닐라 채팅 글은 화면 아래 40px(OFFSET_FROM_BOTTOM)까지만 그려진다 → height-40 은 빈 줄.
  //     39 로 두면 글자와 1px 틈, 배지 윗테두리와는 딱 붙는다 (겹침 0).
  //   · 입력줄 배경은 height-14 부터라 배지 아래로는 자리가 없다 (height-15 한 줄뿐).
  var TAB_TOP = 39
  var TAB_H = 12

  // 패널 여백 · 최상단 Z
  //   PANEL_X  화면 왼쪽 여백 — 카드 라운드 모서리가 화면 밖으로 잘리지 않게(X >= 8)
  //   PANEL_PAD 패널 안쪽 여백 — 탭 알약 · 채팅 글자 시작
  //   INPUT_PAD 입력 테두리 안쪽 여백 — 입력 글자(EditBox) · 안내 문구 시작
  //   CHAT_Z   RenderGuiEvent$Post 에서 HUD 를 덮는 카드의 Z
  var PANEL_X = 8
  var PANEL_PAD = 8
  var INPUT_PAD = 8
  var CHAT_Z = 500

  // 채팅 카드 영역 — 채팅 HUD 가 쓰는 폭(getWidth) · 높이(getHeight) · 배율(getChatScale) 에 맞춘다
  //   기본값: 폭 320 · 높이 180(20줄) · 배율 1.  테스트 목처럼 메서드가 없으면 기본값을 쓴다.
  function chatMetrics() {
    var w = 320, ht = 180, sc = 1
    var c = hud()
    if (c) {
      try { if (typeof c.getWidth === 'function') w = num(c.getWidth(), 320) } catch (e1) {}
      try { if (typeof c.getHeight === 'function') ht = num(c.getHeight(), 180) } catch (e2) {}
      try { if (typeof c.getChatScale === 'function') sc = num(c.getChatScale(), 1) } catch (e3) {}
      try { if (sc === 1 && typeof c.getScale === 'function') sc = num(c.getScale(), 1) } catch (e4) {}
    }
    if (!(w > 60)) w = 320
    if (!(ht > 18)) ht = 180
    if (!(sc > 0.25)) sc = 1
    if (sc > 4) sc = 4
    return { w: w, h: ht, sc: sc }
  }

  // 지금 채팅창에 보이는 줄 수 어림 — 지금 탭에 맞는 보관 메시지 수(최대 표시 줄 수까지)
  //   3번 시안처럼 메시지가 적을 때는 카드가 그만큼만 감싸고, 많으면 표시 한도까지 늘어난다
  function visibleLineCount() {
    var m = chatMetrics()
    var cap = Math.floor(m.h / 9)
    if (cap < 3) cap = 3
    if (cap > 40) cap = 40
    var chars = Math.floor(m.w / 7)
    if (chars < 8) chars = 8
    var n = 0
    for (var i = 0; i < arch.length && n < cap; i++) {
      if (!allowed(arch[i].kind)) continue
      var len = 0
      if (typeof arch[i].len === 'number') len = arch[i].len
      else { try { len = String(plainOf(arch[i].msg)).length } catch (eL) { len = 0 } }
      var wrap = Math.ceil(len / chars)
      if (!(wrap >= 1)) wrap = 1
      n += wrap
    }
    if (n < 1) n = 1
    if (n > cap) n = cap
    return n
  }

  // 카드 사각형 — 화면 아래 왼쪽. 채팅 줄 + 탭 + 입력줄을 한 카드로 감싼다
  function cardRect(s) {
    var sw = num(s && s.width, 320)
    var sh = num(s && s.height, 240)
    if (sw <= 0 || sh <= 0) { sw = 320; sh = 240 }
    var m = chatMetrics()
    var cw = Math.round(m.w * m.sc) + 20
    var maxW = sw - PANEL_X * 2
    if (maxW < 80) maxW = Math.max(40, sw - 4)
    if (cw > maxW) cw = maxW
    if (cw < 120) cw = Math.min(maxW, 120)
    var cx = PANEL_X
    if (cx + cw > sw - 2) cx = Math.max(2, sw - 2 - cw)
    var lines = visibleLineCount()
    var msgH = Math.round(lines * 9 * m.sc)
    var top = Math.round(sh - 40 - msgH - 6)
    if (top < 2) top = 2
    var bottom = Math.round(sh)
    if (bottom < top + 40) bottom = top + 40
    return { x: cx, y: top, w: cw, h: bottom - top }
  }

  // 입력줄 알약 자리 — 카드 안쪽 좌우 6 여백, 화면 아래 height-14 ~ height-2 (높이 12)
  function inputGeom(s) {
    var card = cardRect(s)
    var sh = num(s && s.height, 240)
    return { x: card.x + 6, y: Math.round(sh - 14), w: card.w - 12, h: 12, card: card, sh: sh }
  }

  function tabRects(s) {
    var out = []
    var card = cardRect(s)
    var y = s.height - TAB_TOP
    var x = card.x + PANEL_PAD
    for (var i = 0; i < TAB_LABELS.length; i++) {
      var w = Math.max(26, tw(mc.font, TAB_LABELS[i], false) + 12)
      out.push({ x: x, y: y, w: w, h: TAB_H, i: i })
      x += w + 3
    }
    return out
  }

  function drawTabs(g, font, s, mx, my) {
    var rects = tabRects(s)
    for (var i = 0; i < rects.length; i++) {
      var r = rects[i]
      var on = r.i === tab
      var hov = !on && hit(mx, my, r)
      var key = on ? 'tabOn' : 'tabOff'
      if (!txThree(g, key, r.x, r.y, r.w, r.h, 6)) {
        fillRect(g, r.x, r.y, r.w, r.h, on ? C_TEAL_BG : C_BG_HI)
        boxBorder(g, r.x, r.y, r.w, r.h, on ? C_TEAL : C_BORDER)
      }
      if (hov) fillRect(g, r.x + 7, r.y + 1, r.w - 14, 1, C_BORDER_HI)
      // 선택된 탭은 청록 알약 위의 밝은 청록 글자다.
      //   굵게(bold)는 마인크래프트가 같은 글자를 1px 옆에 한 번 더 찍는 방식이라,
      //   한글은 "글씨가 두 번 적힌" 것처럼 보였다 → 한 번만 또렷하게 그린다 (shadow=false)
      drawTxtC(g, font, TAB_LABELS[i], r.x + Math.floor(r.w / 2), r.y + 2, on ? C_TEAL_TXT : (hov ? C_TEXT : C_DIM), false, false)
    }
    // 파티·귓속말 탭일 때만 — 지금 치는 말이 어디로 가는지 안내 (카드 안쪽으로 줄여 맞춘다)
    if (tab === TAB_PARTY || tab === TAB_WHISPER) {
      var last = rects[rects.length - 1]
      var hint = '파티에게 말하는 중'
      if (tab === TAB_WHISPER) {
        hint = lastWhisper.name
          ? '귓속말 상대: ' + (lastWhisper.nick || lastWhisper.name)
          : '귓속말 상대 없음 — /w 이름 으로 먼저 보내세요'
      }
      var card = cardRect(s)
      var hintX = last.x + last.w + 8
      var hintMax = Math.max(0, card.x + card.w - 8 - hintX)
      if (hintMax > 24) drawTxt(g, font, fitText(font, hint, hintMax, false), hintX, last.y + 2, C_TEAL, false, false)
    }
  }

  // 입력칸 글자 읽기 — 비었을 때만 안내 문구를 그린다. 못 읽으면 null (바닐라 글자에 손대지 않는다)
  function inputTextOf(s) {
    try {
      if (!s || typeof s.getFocused !== 'function') return null
      var w = s.getFocused()
      if (!w || typeof w.getValue !== 'function') return null
      var v = w.getValue()
      return (v === null || v === undefined) ? '' : String(v)
    } catch (eF) { return null }
  }

  // 채팅 카드 위 얹는 장식 (Post) — 메시지↔탭 구분선 · 입력줄 테두리 링 · 보내기 화살
  //   입력줄 가운데는 투명으로 둔다 (바닐라 입력 글자를 가리지 않는다)
  function drawChatFrame(g, font, s) {
    var io = inputGeom(s)
    var card = io.card
    fillRect(g, card.x + PANEL_PAD, Math.round(io.sh - 40), card.w - PANEL_PAD * 2, 1, C_LINE)
    var ix = io.x, iy = io.y, iw = io.w, ih = io.h
    if (iw > 24) {
      if (!txThreeSlate(g, 'inputRing', ix, iy, iw, ih)) {
        boxBorder(g, ix, iy, iw, ih, C_BORDER_HI)
      }
      if (!txIcon(g, 'send', ix + iw - 15, iy + 1, 10)) {
        fillRect(g, ix + iw - 13, iy + 5, 6, 2, C_DIM2)
      }
      // 입력칸이 비어 있으면 안내 문구 (글자가 있으면 바닐라가 그린 글자를 그대로 둔다)
      //   시작 자리 = EditBox 글자와 같은 테두리 안쪽 패딩(ix + INPUT_PAD), 세로 iy + 2
      if (inputTextOf(s) === '') {
        var phMax = iw - INPUT_PAD - 18
        if (phMax < 0) phMax = 0
        var ph = fitText(font, '메시지를 입력하세요... (Enter)', phMax, false)
        drawTxt(g, font, ph, ix + INPUT_PAD, iy + 2, (0xFF8C97A9 | 0), false, false)
      }
    }
  }

  // 채팅 입력 위젯(EditBox) — ChatScreen.getFocused() 또는 필드 input
  function inputWidgetOf(s) {
    var w = null
    try { if (s && typeof s.getFocused === 'function') w = s.getFocused() } catch (e1) { w = null }
    if (!w) { try { w = s && s.input ? s.input : null } catch (e2) { w = null } }
    if (w && typeof w.setX === 'function') return w
    return null
  }

  // 채팅 화면을 오른쪽으로 미는 거리(px) — 바닐라 ChatComponent 줄은 x = 4*chatScale 에서 시작한다
  //   패널 왼쪽 여백(PANEL_X) 안쪽(PANEL_PAD)에서 글자가 시작하도록 그만큼 화면을 민다
  function chatTextShift() {
    var m = chatMetrics()
    var dx = (PANEL_X + PANEL_PAD) - Math.round(4 * m.sc)
    if (dx < 0) dx = 0
    if (dx > 24) dx = 24
    return dx
  }

  // EditBox 자리를 커스텀 입력 테두리 안쪽 패딩에 맞춘다
  //   · setBordered(false) → 글자·커서는 getX(), getY() 에서 시작하고 폭은 getWidth() 그대로 쓴다
  //   · 화면 자체를 shift 만큼 민 상태(ScreenEvent$Render$Pre)라 위젯 좌표는 shift 를 빼 둔다
  //   · 세로는 테두리 안(height 12)에 9px 글자가 가운데 오도록 +2 (바닐라 테두리 입력칸과 같은 계산)
  function fitInputBox(s, shift) {
    var w = inputWidgetOf(s)
    if (!w) return
    var io = inputGeom(s)
    if (!(io.w > 24)) return
    var pad = num(shift, 0)
    var bx = Math.round(io.x + INPUT_PAD - pad)
    var by = Math.round(io.y + 2)
    var bw = Math.round(io.w - INPUT_PAD * 2)
    if (bw < 16) bw = 16
    try { if (typeof w.setBordered === 'function') w.setBordered(false) } catch (e1) {}
    try { if (typeof w.setX === 'function' && Math.floor(num(w.getX(), -99999)) !== bx) w.setX(bx) } catch (e2) {}
    try { if (typeof w.setY === 'function' && Math.floor(num(w.getY(), -99999)) !== by) w.setY(by) } catch (e3) {}
    try { if (typeof w.setWidth === 'function' && Math.floor(num(w.getWidth(), -99999)) !== bw) w.setWidth(bw) } catch (e4) {}
  }

  // 채팅 카드 배경 (RenderGuiEvent$Post) — 모든 바닐라 HUD 가 끝난 뒤 HUD 위에 그린다
  //   채팅창(ChatScreen)이 열려 있을 때만. ChatScreen.render 가 이어서 채팅 글자·입력 글자를 카드 위에 그린다.
  function drawChatBackdrop(g, s) {
    if (!isChat(s)) return
    try { if (mc.options && mc.options.hideGui) return } catch (eH) {}
    var card = cardRect(s)
    if (!(card.w > 40) || !(card.h > 40)) return
    if (!txNineSlate(g, 'card', card.x, card.y, card.w, card.h)) {
      fillRect(g, card.x, card.y, card.w, card.h, C_BG)
      boxBorder(g, card.x, card.y, card.w, card.h, C_BORDER)
      boxBorder(g, card.x + 1, card.y + 1, card.w - 2, card.h - 2, (0x5559657A | 0))
    }
    // 입력줄 알약 바 — 바닐라가 그 위에 반투명 입력 띠를 덮으므로 여기서는 채움만 깐다
    var io = inputGeom(s)
    if (io.w > 24) {
      if (!txThreeSlate(g, 'input', io.x, io.y, io.w, io.h)) {
        fillRect(g, io.x, io.y, io.w, io.h, C_BG_HI)
      }
    }
  }

  // ══════════════════════════════════════════════
  // 우클릭 팝업
  // ══════════════════════════════════════════════
  var PAD = 7, HEAD_H = 28, ROW_H = 14, SEP_H = 5, MIN_W = 138, EDGE = 3
  // 팝업 Z — 채팅 카드(CHAT_Z=500)보다 위에 그려야 카드/깊이 버퍼에 가리지 않는다.
  //   Tooltip_Client_v1 의 아이템 카드(CARD_Z=800)보다는 아래라 팝업 위에 아이템 툴팁은 그대로 뜬다.
  var POP_Z = 650
  var ASK_GUARD_MS = 350
  var WAIT_MS = 3000
  var LIT_COLS = 40            // 강조 칸 좌우 조회 한도 (최대 80회)
  // 메뉴 줄 — sep 은 묶음 사이 구분선(높이 SEP_H). 순서를 바꾸면 클릭 검사도 같이 따라간다(rowRect)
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
  var FACE_FRAME = 24, FACE_SZ = 20     // 얼굴 액자(24) · 스킨 얼굴(20)
  var ROW_ICON = 12                     // 행 앞 아이콘 크기(48x48 셀을 줄여 그린다)
  var ROW_TX = 22                       // 행 글씨 시작(행 왼쪽 + 22)

  var pop = null
  var pending = null

  function closePop() {
    pop = null
    pending = null
  }

  // x, y 는 마우스 화면 좌표 — 바닐라 ChatComponent 는 채팅 화면을 오른쪽으로 민 양(chatShiftX)을 모르는
  //   밀기 전 좌표계로 글자를 찾으므로, 민 양만큼 빼서 넘긴다.
  //   (안 빼면 화면에 보이는 닉네임보다 12px 오른쪽 글자를 찾아 우클릭이 빗나갔다 — 2026-12-19)
  function styleAt(x, y) {
    var c = hud()
    if (!c) return null
    try { return c.getClickedComponentStyleAt(num(x, 0) - chatShiftX, num(y, 0)) } catch (e) { return null }
  }

  // 마우스 아래 글자의 삽입값 = 아이디 (chat: 로 시작하면 우리 표식이므로 대상 아님)
  //   삽입값이 없는 줄(우리 서버 형식이 아닌 바닐라·다른 모드 채팅)은 툴팁에서 아이디를 줍는다
  //   → 그런 줄에만 해당하고, Profile v18 은 hover 에 "… (아이디)" 를 붙인다
  function nameFromHover(st) {
    if (!st || !HoverActionCls) return ''
    var txt = ''
    try {
      var hv = st.getHoverEvent()
      if (!hv) return ''
      var comp = null
      try { comp = hv.getValue(HoverActionCls.SHOW_TEXT) } catch (e1) { comp = null }
      if (!comp) return ''
      txt = String(comp.getString())
    } catch (e) { return '' }
    if (!txt) return ''
    var m = txt.match(/\(([A-Za-z0-9_]{2,16})\)/)
    if (!m) return ''
    var nm = String(m[1])
    if (!nm) return ''
    return nm
  }

  // mx, my — 마우스 화면 좌표 (styleAt 이 chatShiftX 를 빼고 바닐라 좌표로 조회한다)
  function whoAt(mx, my) {
    var st = styleAt(mx, my)
    var ins = styleInsertion(st)
    if (ins) return ins.indexOf('chat:') === 0 ? '' : ins
    return nameFromHover(st)
  }

  function sameWho(x, y, name) {
    return whoAt(x, y) === name
  }

  // 이름 칸(줄의 왼쪽 부분)을 찾아 옅게 표시한다
  //   좌우로만(LIT_COLS 칸), 같은 높이에서만 잰다 — 예전에는 위아래까지 240번 조회해 클릭 순간이 무거웠다
  //   whoAt 이 화면 좌표를 그대로 받아 내부에서 chatShiftX 를 빼므로, 돌려주는 x·w 도 화면(그리기) 좌표다
  function litRect(mx, my, name) {
    var cx = Math.floor(mx)
    var x0 = cx, x1 = cx
    var n = 0
    while (n < LIT_COLS && sameWho(x0 - 1, my, name)) { x0--; n++ }
    while (n < LIT_COLS && sameWho(x1 + 1, my, name)) { x1++; n++ }
    return { x: x0, y: Math.floor(my) - 3, w: x1 - x0 + 1, h: 9, cx: cx, cy: Math.floor(my) }
  }

  // 팝업 레이어 — 채팅 카드(CHAT_Z=500)보다 위 Z(POP_Z=650) · 깊이 검사 끔으로 그린다
  //   · RenderType.gui 는 깊이 검사(LEQUAL)·깊이 쓰기를 함께 해서, 카드가 쓴 깊이(z=500)보다 낮은 Z(z=400)에 그린 팝업은 그 깊이가 남아 있으면 가려진다
  //   · RenderSystem.disableDepthTest() 같은 상태는 g.flush() 되는 순간 적용되므로
  //     그리기 전에 한 번 flush(이전 배치를 원래 상태로 비움) → disableDepthTest → 그리기 → flush → popPose → enableDepthTest
  //   · 중간에 무엇이 터져도 finally 에서 endPopLayer 로 자세·깊이 상태를 되돌린다
  function beginPopLayer(g) {
    var layer = { pushed: false, depthOff: false }
    try { if (typeof g.flush === 'function') g.flush() } catch (eF) {}
    if (RenderSysCls) {
      try { RenderSysCls.disableDepthTest(); layer.depthOff = true } catch (eD) {}
    }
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
    // 그린 배치를 지금 상태(Z=POP_Z · 깊이 검사 끔)로 먼저 비운 뒤에 자세·상태를 되돌린다
    try { if (typeof g.flush === 'function') g.flush() } catch (eF) {}
    if (layer.pushed) { try { g.pose().popPose() } catch (eP) {} }
    if (layer.depthOff && RenderSysCls) { try { RenderSysCls.enableDepthTest() } catch (eE) {} }
  }

  // 우클릭 → 메뉴는 곧바로 뜬다 (서버 답을 기다리지 않는다)
  //   예전에는 chat:who_res 가 와야 메뉴를 열어서, 답이 없으면 우클릭해도 화면에 아무것도 안 떴다
  //   (그래서 "우클릭하면 프로필이 안 뜬다" 로 보였다). 이제 이름만 알면 메뉴·카드를 먼저 열고,
  //   값은 답이 오면 그 자리에서 채운다. 답이 끝내 없으면 카드에 '정보 없음' 만 남는다.
  function blankPop(name, mx, my) {
    return {
      name: String(name),
      nick: String(name),
      title: '없음',
      titleColor: '',
      nickColor: 'white',
      life: 0,
      tier: '',
      skills: '',
      play: -1,
      party: '',
      partyN: 0,
      myParty: '',
      same: false,
      canInvite: false,
      owned: 0,
      ownedMax: 0,
      ready: false,
      failed: false,
      expired: false,
      litPending: false,
      mx: Math.floor(num(mx, 0)),
      my: Math.floor(num(my, 0)),
      lit: null,
      mode: 'menu',
      back: 'menu',
      ask: 0,
      x: 0, y: 0, w: 0, h: 0
    }
  }

  // 우클릭 한 번 = 채팅 조회 1회 + chat:who 전송 1회
  function openWho(name, mx, my) {
    if (!name || menuOff()) return false
    var p = blankPop(name, mx, my)
    pop = p
    pending = { name: p.name, mx: p.mx, my: p.my, at: Date.now(), lit: null }
    // 자리 계산이 실패해도 메뉴는 열고 서버 조회는 보낸다 (크기 0 이면 렌더 단계에서 한 번 더 배치한다)
    try { place(p, mc.screen, mc.font) } catch (ePl) { logOnce('팝업 배치', ePl) }
    dbg('우클릭 → ' + p.name + ' (chat:who 전송)')
    try {
      mc.player.sendData('chat:who', { name: p.name })
    } catch (e) {
      menuFail('chat:who 전송', e)
      p.failed = true
    }
    return true
  }

  // ══════════════════════════════════════════════
  // 메뉴 동작 — 귓속말 · 우편 보내기 · 거래 신청
  //   · 모두 closePop() 으로 팝업만 닫고 채팅창·다른 화면을 새로 연다
  //   · 실패해도 예외를 밖으로 내보내지 않는다 (메뉴 경로와 같은 규칙)
  // ══════════════════════════════════════════════

  // 채팅 입력창을 열고 글자를 미리 채워 둔다 (플레이어가 이어서 쓰고 Enter)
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

  // 명령 실행 — 입력 기록에 "/거래 닉네임" 이 남지 않게 서버로 바로 보낸다.
  //   sendCommand(서명 없는 명령) → sendUnsignedCommand → 둘 다 없으면 입력창에 채워 둔다
  function runCommand(cmd) {
    var text = String(cmd === undefined || cmd === null ? '' : cmd).replace(/^\s+|\s+$/g, '')
    if (!text) return false
    var conn = null
    try { if (mc.player) conn = mc.player.connection } catch (e0) { conn = null }
    if (!conn) { try { conn = mc.getConnection() } catch (e1) { conn = null } }
    var sent = false
    try {
      if (conn && typeof conn.sendCommand === 'function') {
        conn.sendCommand(text)
        sent = true
      }
    } catch (e2) { sent = false }
    if (!sent) {
      try {
        if (conn && typeof conn.sendUnsignedCommand === 'function') {
          conn.sendUnsignedCommand(text)
          sent = true
        }
      } catch (e3) { sent = false }
    }
    if (!sent) prefillChat('/' + text)
    return sent
  }

  // 귓속말 — 바닐라 /w <아이디> 뒤에 커서가 있는 채팅 입력창
  function doWhisper(name) {
    var who = String(name === undefined || name === null ? '' : name)
    if (!who) return false
    dbg('메뉴 → 귓속말 ' + who)
    return prefillChat('/w ' + who + ' ')
  }

  // 우편 보내기 — 우편함 쓰기 화면(Mail_Client_v1 의 Mail.cli)을 열면서 받는 사람을 채운다.
  //   우편함 스크립트가 없으면 /우편함 으로 받은함부터 연다 (받는 사람은 손으로).
  function doMail(name) {
    var who = String(name === undefined || name === null ? '' : name)
    if (!who) return false
    closePop()
    var M = null
    try { M = global.Mail } catch (e0) { M = null }
    try {
      if (M && M.cli && typeof M.cli.newState === 'function' && typeof M.cli.openScreen === 'function') {
        var st = M.cli.newState()
        st.tab = M.TAB.WRITE       // 쓰기 탭
        st.toText = who            // init 에서 받는 사람 칸에 그대로 들어간다
        st.openedAt = Date.now()
        M.cli.openScreen(st)
        dbg('메뉴 → 우편 쓰기 ' + who)
        // 잔액·가방·명단은 서버가 채운다 — 열자마자 한 번 새로고침
        try {
          if (mc.player) mc.player.sendData(M.CH.ACT, { act: M.ACT.REFRESH, tab: st.tab })
        } catch (eR) { logOnce('우편 새로고침', eR) }
        return true
      }
    } catch (e) { logOnce('우편 쓰기 열기', e) }
    runCommand('우편함')
    return false
  }

  // 거래 신청 — /거래 <아이디>. 거리(12블록)·전투 중·이미 거래 중 판정은 Trade_Server_v1 이 한다
  function doTrade(name) {
    var who = String(name === undefined || name === null ? '' : name)
    if (!who) return false
    closePop()
    dbg('메뉴 → 거래 신청 ' + who)
    return runCommand('거래 ' + who)
  }

  // 이름은 굵게 그리지 않는다 — 마인크래프트의 굵게(bold)는 같은 글자를 1px 옆에 한 번 더 찍는
  //   방식이라, 한글 닉네임은 "두 번 겹쳐 찍힌" 것처럼 보였다
  //   (2026-12-16 보고: 프로필 카드 헤더 [광부] 디훈 의 '디훈' 이 굵게 두 번)
  //   → 칭호·닉네임 모두 한 번만 또렷하게 그리고, 구분은 색으로만 한다
  function nameParts(p) {
    var out = []
    var title = String(p.title || '')
    if (title && title !== '없음') out.push({ s: '[' + title + '] ', c: colorInt(p.titleColor || 'gold'), b: false })
    out.push({ s: String(p.nick || p.name || '?'), c: colorInt(p.nickColor || 'white'), b: false })
    return out
  }

  function nameWidth(font, p) {
    var parts = nameParts(p)
    var w = 0
    for (var i = 0; i < parts.length; i++) w += tw(font, parts[i].s, parts[i].b)
    return w
  }

  function drawName(g, font, p, x, y) {
    var parts = nameParts(p)
    var cx = x
    for (var i = 0; i < parts.length; i++) {
      drawTxt(g, font, parts[i].s, cx, y, parts[i].c, true, parts[i].b)
      cx += tw(font, parts[i].s, parts[i].b)
    }
  }

  function colorInt(id) {
    var cid = String(id || 'white')
    if (SHARED && SHARED.CHAT_COLORS) {
      for (var i = 0; i < SHARED.CHAT_COLORS.length; i++) {
        if (SHARED.CHAT_COLORS[i].id === cid) return (0xFF000000 | (SHARED.CHAT_COLORS[i].hex | 0)) | 0
      }
    }
    if (cid === 'red') return (0xFFFF5555 | 0)
    if (cid === 'gold') return (0xFFFFAA00 | 0)
    if (cid === 'gray') return (0xFFAAAAAA | 0)
    return (0xFFFFFFFF | 0)
  }

  // 얼굴 스킨 텍스처 — 이름마다 한 번씩만 조회해 캐시한다 (매 프레임 getPlayerInfo/getSkin 호출 금지)
  //   실제 스킨이 붙기 전에는 서버가 기본 스킨(스티브 등)을 준다 — 그 텍스처도 그대로 쓴다(바닐라와 같음)
  //   못 받은 이름(null)은 3초 뒤 다시 시도한다 (막 접속해 스킨을 불러오는 중일 수 있다)
  var FACE_TEX = {}
  var FACE_TTL = 60000
  var FACE_NULL_TTL = 3000

  function skinOf(name) {
    var nm = String(name === undefined || name === null ? '' : name)
    if (!nm) return null
    var c = FACE_TEX[nm]
    var now = Date.now()
    if (c) {
      var ttl = c.tex ? FACE_TTL : FACE_NULL_TTL
      if (now - c.at < ttl) return c.tex || null
    }
    var tex = null
    try {
      var conn = mc.getConnection()
      if (conn) {
        var info = null
        try { info = conn.getPlayerInfo(nm) } catch (e1) { info = null }
        if (info) {
          var skin = null
          try { skin = info.getSkin() } catch (e2) { skin = null }
          if (skin) { try { tex = skin.texture() } catch (e3) { tex = null } }
        }
      }
    } catch (e) { tex = null }
    FACE_TEX[nm] = { tex: tex || null, at: now }
    return tex || null
  }

  // 얼굴 — PlayerFaceRenderer 를 거치지 않고 우리가 이미 쓰는 11인자 blit 으로 직접 그린다
  //   · 바닐라 PlayerFaceRenderer.draw(…, hat=true) 는 안에서 RenderSystem.enableBlend/disableBlend 를 직접 부른다.
  //     그 상태 변화가 뒤따라 그리는 다른 GUI/모드 렌더 상태를 꼬을 수 있어 쓰지 않는다.
  //   · 텍스처 좌표는 바닐라와 같은 머리 부분 (u=8, v=8, 8x8, 시트 64x64).
  function faceBlit(g, tex, px, py, ps) {
    try {
      g.blit(tex, px, py, ps, ps, 8, 8, 8, 8, 64, 64)
      return true
    } catch (e) {
      logOnce('얼굴', e)
      return false
    }
  }

  function drawFace(g, name, x, y, s) {
    var tex = skinOf(name)
    var ok = false
    var px = Math.round(x), py = Math.round(y), ps = Math.round(s)
    if (tex && ps > 0) ok = faceBlit(g, tex, px, py, ps)
    if (!ok) {
      fillRect(g, x, y, s, s, C_BG_HI)
      fillRect(g, x + 2, y + s - 5, s - 4, 3, C_BORDER)
    }
    boxBorder(g, px - 1, py - 1, ps + 2, ps + 2, C_BORDER)
  }

  // 얼굴 액자 — 어두운 홈(24x24 9조각) 위에 스킨 얼굴(20x20)
  function drawFaceBox(g, name, x, y, ps) {
    var fr = ps + 4
    if (!txNineSlate(g, 'faceFrame', x, y, fr, fr)) {
      fillRect(g, x, y, fr, fr, C_BG_LO)
      boxBorder(g, x, y, fr, fr, C_BORDER)
    }
    drawFace(g, name, x + 2, y + 2, ps)
  }

  function subText(p) {
    if (!p.ready) return p.failed ? '정보 없음' : '불러오는 중'
    var life = Math.floor(Number(p.life) || 0)
    return '생활 Lv.' + life
  }

  function rowH(i) {
    return ROWS[i] && ROWS[i].k === 'sep' ? SEP_H : ROW_H
  }

  // 메뉴 판 높이 — 머리 + 줄들(+구분선) + 아래 여백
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

  // 본인 이름인가 — 본인은 정보 보기만 되고 초대·귓속말·우편·거래는 할 수 없다 (2026-12-19)
  //   서버 답을 기다리지 않고 이름만으로 판정한다 (우클릭 즉시 행을 비활성으로 그려야 한다)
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

  // 이 자리에 올 수 없는 사람에게만 이유를 적는다 (누르면 아무 일도 안 한다)
  function rowOff(p, row) {
    var k = row && row.k ? String(row.k) : ''
    if (k === 'invite') return canInviteRow(p) ? '' : inviteBlockWhy(p)
    if (selfOf(p)) return '본인'
    if (k === 'whisper' || k === 'trade') return onlineNow(p) ? '' : '오프라인'
    return ''
  }

  // 접속 여부 — chat:who 는 접속 중인 사람에게만 답하므로, 답이 없으면(정보 없음) 오프라인으로 본다.
  //   답을 기다리는 동안은 눌러 볼 수 있게 둔다 (최종 판정은 서버·바닐라 명령이 한다)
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

  function askRect(p, side) {
    var r = rowRect(p, 1)
    var half = Math.floor(r.w / 2)
    if (side === 0) return { x: r.x, y: r.y, w: half - 1, h: r.h }
    return { x: r.x + half + 1, y: r.y, w: r.w - half - 1, h: r.h }
  }

  function askReady(p) { return Date.now() - Number(p.ask || 0) >= ASK_GUARD_MS }

  // 팝업 크기·자리 — 마우스 오른쪽 위, 넘치면 아래/왼쪽으로 뒤집는다
  function place(p, s, font) {
    // 좌표·화면 크기가 숫자로 쓸 수 없는 값이면 그리지 않는다 (NaN 좌표는 fill/blit 을 깨뜨린다)
    p.mx = num(p.mx, 0)
    p.my = num(p.my, 0)
    var sw = num(s && s.width, 320)
    var sh = num(s && s.height, 240)
    if (sw <= 0 || sh <= 0) { sw = 320; sh = 240 }
    if (p.mode === 'info') {
      p.w = INFO_W
      p.h = infoHeight(p)
    } else {
      // 새 머리(얼굴 액자 + 닉네임 + [칭호] + 생활 Lv)에 맞춘 폭 — 세 줄 중 가장 넓은 줄
      var nameW = tw(font, String(p.nick || p.name || '?'), false)
      var ttl = String(p.title || '')
      if (p.ready && ttl && ttl !== '없음') {
        var tW = tw(font, '[' + ttl + ']', false)
        if (tW > nameW) nameW = tW
      }
      var subW = tw(font, subText(p), false)
      if (subW > nameW) nameW = subW
      p.w = Math.max(MIN_W, PAD + FACE_FRAME + 6 + nameW + PAD + 4)
      p.h = menuHeight()
    }
    // 줄 오른쪽 안내(같은 파티 · 권한 없음 · 오프라인)까지 들어갈 만큼 넓힌다
    var hintW = tw(font, '권한 없음', false)
    if (hintW < tw(font, '오프라인', false)) hintW = tw(font, '오프라인', false)
    var labelW = 0
    for (var ri = 0; ri < ROWS.length; ri++) {
      var lw = tw(font, ROWS[ri].label, false)
      if (lw > labelW) labelW = lw
    }
    var needW = ROW_TX + labelW + 8 + hintW + 8
    if (p.w < needW) p.w = needW
    // 채팅 카드 안 이름을 우클릭한 경우 → 카드를 가리지 않게 카드 오른쪽 옆에 세운다 (3번 시안처럼 옆에선다)
    var card = null
    try { if (isChat(s)) card = cardRect(s) } catch (eC) { card = null }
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

  function infoLineY(p, i) {
    return p.y + PAD + INFO_HEAD + 9 + i * INFO_LINE
  }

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

  // 팝업 판 — 차콜 슬레이트 반투명 라운드 카드 (chat_v1/panel.png 9조각 · 모서리 8)
  function drawShell(g, font, p) {
    if (!txNine(g, 'panel', p.x, p.y, p.w, p.h, 8)) {
      fillRect(g, p.x, p.y, p.w, p.h, C_BG)
      boxBorder(g, p.x, p.y, p.w, p.h, C_BORDER)
      boxBorder(g, p.x + 1, p.y + 1, p.w - 2, p.h - 2, (0x5559657A | 0))
    }
  }

  // 머리 — 얼굴 액자(24) + 스킨 얼굴(20), 닉네임 · [칭호] · 생활 Lv.XX 세 줄
  function drawHeader(g, font, p) {
    var fx = p.x + PAD
    var fy = p.y + PAD
    drawFaceBox(g, p.name, fx, fy, FACE_SZ)
    var tx = fx + FACE_FRAME + 6
    var avail = p.w - (tx - p.x) - PAD
    if (avail < 30) avail = 30
    // 1줄 — 닉네임 (굵게는 1px 두 번 찍기라 한글이 겹쳐 보여서 쓰지 않는다)
    var nick = String(p.nick || p.name || '?')
    drawTxt(g, font, fitText(font, nick, avail, false), tx, fy, colorInt(p.nickColor || 'white'), true, false)
    // 2줄 — [칭호] (골드 계열)
    var title = String(p.title || '')
    if (p.ready) {
      if (title && title !== '없음') {
        drawTxt(g, font, fitText(font, '[' + title + ']', avail, false), tx, fy + 9, colorInt(p.titleColor || 'gold'), false, false)
      } else {
        drawTxt(g, font, '칭호 없음', tx, fy + 9, C_DIM2, false, false)
      }
    }
    // 3줄 — 생활 Lv.XX (초록) · 불러오는 중 / 정보 없음
    var sub = subText(p)
    drawTxt(g, font, fitText(font, sub, avail, false), tx, fy + 18, p.ready ? C_GREEN : C_DIM2, false, false)
  }

  // 메뉴 행 앞 아이콘 이름
  function rowIcon(k) {
    if (k === 'info') return 'info'
    if (k === 'invite') return 'invite'
    if (k === 'whisper') return 'whisper'
    if (k === 'mail') return 'mail'
    if (k === 'trade') return 'trade'
    return ''
  }

  // 행 판 — 호버면 슬레이트 하이라이트 바(9조각), 비활성이면 옅은 그늘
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
        // 묶음 사이 구분선 — (정보·파티) 와 (귓속말·우편·거래)
        fillRect(g, r.x + 4, r.y + Math.floor(SEP_H / 2), r.w - 8, 1, C_LINE)
        continue
      }
      off = rowOff(p, ROWS[i])
      hov = !off && hit(mx, my, r)
      drawRowPlate(g, r, hov, off)
      drawRowIcon(g, ROWS[i].k, r, off)
      // 굵게는 1px 두 번 찍기라 한글이 겹쳐 보인다 → 한 번만 또렷하게 (hover 는 흰색)
      drawTxt(g, font, ROWS[i].label, r.x + ROW_TX, r.y + 3, off ? C_DIM2 : (hov ? (0xFFFFFFFF | 0) : C_TEXT), false, false)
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
        // 마우스를 올리면 색만 바꾼다 — 굵게는 1px 두 번 찍기라 한글이 겹쳐 보인다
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
    // 머리 — 메뉴와 같은 차콜 슬레이트 머리 + 아이디
    drawHeader(g, font, p)
    drawTxtR(g, font, fitText(font, '@' + String(p.name || ''), 80, false), p.x + p.w - PAD, p.y + PAD + 18, C_DIM2, false, false)

    fillRect(g, p.x + PAD + 1, p.y + PAD + INFO_HEAD, p.w - (PAD + 1) * 2, 1, C_LINE)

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
    // 단계 합은 Lv 와 같은 값이라 오른쪽에 또 쓰지 않는다 (겹침 방지)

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

    // 아래 단추 — [← 돌아가기]  [파티 초대]
    var btns = infoButtons(p)
    var left = btns.left
    var right = btns.right
    fillRect(g, p.x + 8, left.y - 6, p.w - 16, 1, C_LINE)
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
    // 우클릭한 줄 — 강조 칸은 클릭 직후 렌더 단계에서 한 번만 재 둔다 (여기서 채팅 조회를 다시 하지 않는다)
    if (p.lit && p.mode !== 'info') {
      fillRect(g, p.lit.x, p.lit.y, p.lit.w, p.lit.h, (0x3363C8E8 | 0))
    }
    drawShell(g, font, p)
    if (p.mode === 'info') {
      drawInfo(g, font, p, mx, my)
      return
    }
    drawHeader(g, font, p)
    fillRect(g, p.x + PAD + 1, p.y + PAD + HEAD_H, p.w - (PAD + 1) * 2, 1, C_LINE)
    if (p.mode === 'ask') drawAsk(g, font, p, mx, my)
    else drawMenu(g, font, p, mx, my)
  }

  // ══════════════════════════════════════════════
  // 서버 답 — chat:who_res
  // ══════════════════════════════════════════════
  // 답이 끝내 안 오면(서버가 안 받았거나 늦음) 카드에 '정보 없음' 만 남긴다
  //   여기서는 표시만 세워 둔다 — 자바 호출(place 등)은 다음 렌더 단계(화면·폰트가 확실한 곳)에서 한다
  function whoFailed() {
    var nm = pending ? String(pending.name) : ''
    // 다른 사람 메뉴를 열어 둔 상태라면 건드리지 않는다
    if (pop && !pop.ready && (!nm || String(pop.name) === nm)) {
      dbg('who_res 없음 — 카드에 정보 없음 표시')
      pop.expired = true
    }
    pending = null
  }

  // 서버 답은 값만 담아 둔다 (데이터 처리만 — 레이아웃·폰트·채팅 조회 같은 자바 호출 없음)
  //   받자마자 자바 렌더 API 를 부르면 패킷이 처리되는 시점(티크/네트워크 문맥)에 따라
  //   잡히지 않는 자바 오류로 게임이 통째로 튕길 수 있다. 그리기는 렌더 핸들러가 맡는다.
  NetworkEvents.dataReceived('chat:who_res', event => safe('who_res', () => {
    var d = event.data
    if (!d) return
    if (!pending) return
    if (Date.now() - Number(pending.at || 0) > WAIT_MS) { whoFailed(); return }
    var name = nbtStr(d, 'name', pending.name)
    if (String(name) !== String(pending.name)) return
    if (nbtInt(d, 'ok', 0) !== 1) { dbg('who_res ' + name + ' ok 아님 — 정보 없음'); whoFailed(); return }
    // 이미 열어 둔 메뉴가 있으면 그 자리에 값을 채운다 (모드·자리 유지)
    var p = (pop && String(pop.name) === String(name)) ? pop : blankPop(name, pending.mx, pending.my)
    p.nick = nbtStr(d, 'nick', name)
    p.title = nbtStr(d, 'title', '없음')
    p.titleColor = nbtStr(d, 'titleColor', '')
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
    if (!p.lit) p.litPending = true     // 강조 칸은 다음 렌더에서 한 번만 잰다
    dbg('who_res ' + name + ' ok — 카드 채움')
    pending = null
    pop = p
  }))

  // ══════════════════════════════════════════════
  // 채팅 받기 — 분류해서 보관하고, 지금 탭에 안 맞으면 화면에 안 띄운다
  // ══════════════════════════════════════════════
  function onChatReceived(event) {
    var msg = null
    try { msg = event.getMessage() } catch (e) { return }
    if (!msg) return
    var fromPlayer = isPlayerChatEvent(event)
    var kind = kindOf(msg, fromPlayer)
    var name = kind === 'chat' ? compInsertion(msg) : ''
    // 줄 너비 어림용 글자 수 — 매 프레임 getString 을 다시 부르지 않게 받을 때 한 번만 잰다
    var raw = ''
    try { raw = plainOf(msg) } catch (eLen) { raw = '' }
    var plen = raw.length
    arch.unshift({ msg: msg, kind: kind, name: name, len: plen })
    while (arch.length > ARCH_MAX) arch.pop()
    // 진단 — 어떤 줄이 어떤 종류로 분류됐는지 처음 몇 줄만 남긴다
    if (kind !== 'chat' || kindLogLeft > 8) {
      kindLog('수신 ' + kind + (fromPlayer ? '(player)' : '(system)') + ' 「' + String(raw).substring(0, 32) + '」')
    }
    if (!allowed(kind)) {
      try { event.setCanceled(true) } catch (e2) { logOnce('메시지 숨기기', e2) }
    }
  }

  function tryNative(priority, cls, handler) {
    try {
      NativeEvents.onEvent(priority, cls, handler)
      return true
    } catch (e1) {
      try {
        NativeEvents.onEvent(cls, handler)
        return true
      } catch (e2) {
        logOnce('이벤트 등록 ' + cls, e2)
        return false
      }
    }
  }

  // 1) 채팅 수신 — 탭 분류
  tryNative('HIGHEST', 'net.neoforged.neoforge.client.event.ClientChatReceivedEvent', event => safe('chat_in', () => onChatReceived(event)))

  // 1-2) 채팅 카드 배경 — RenderGuiEvent$Post
  //   모든 바닐라 HUD(핫바·체력·갑옷·경험치·배고픔)가 그려진 뒤에, Z=500 · 깊이 검사 끔으로 그려
  //   카드가 HUD 위를 덮게 한다(2026-12-19 '채팅창이 인벤토리 핫바에 가려져' 수정).
  //   채팅창(ChatScreen)이 열려 있을 때만 그린다. ChatScreen.render 는 이 뒤(화면 단계)에 실행되므로
  //   채팅 글자·입력 글자는 카드 위에 그대로 그려진다. 실패해도 게임에는 영향이 없게 safe 로 감싼다.
  tryNative('LOWEST', 'net.neoforged.neoforge.client.event.RenderGuiEvent$Post', event => safe('hud_post', () => {
    var g = evGui(event)
    if (!g) return
    if (!mc.screen || !isChat(mc.screen)) return
    try { if (mc.options && mc.options.hideGui) return } catch (eH) {}
    var s = mc.screen
    try { if (typeof g.flush === 'function') g.flush() } catch (eF0) {}
    var pose = null
    var pushed = false
    try {
      pose = g.pose()
      pose.pushPose()
      pushed = true
      pose.translate(0, 0, CHAT_Z)
    } catch (eP) {
      if (pushed) { try { pose.popPose() } catch (eP2) {} }
      pushed = false
      pose = null
      logOnce('채팅 카드 pose', eP)
    }
    try { if (RenderSysCls) RenderSysCls.disableDepthTest() } catch (eD) {}
    try {
      drawChatBackdrop(g, s)
      try { if (typeof g.flush === 'function') g.flush() } catch (eF1) {}
    } catch (eB) {
      logOnce('채팅 카드', eB)
    } finally {
      if (pushed) { try { pose.popPose() } catch (eP3) {} }
      try { if (RenderSysCls) RenderSysCls.enableDepthTest() } catch (eE) {}
    }
  }))

  // 2) 마지막 귓속말 상대 — 서버가 귓속말을 주고받을 때마다 알려 준다 (탭 안내 표시용)
  NetworkEvents.dataReceived('chat:whisper_peer', event => safe('whisper_peer', () => {
    var d = event.data
    if (!d) return
    lastWhisper.name = nbtStr(d, 'name', '')
    lastWhisper.nick = nbtStr(d, 'nick', lastWhisper.name)
  }))

  // 3) 파티·귓속말 탭에서 보낸 일반 채팅은 그 채널로만 (명령어는 이 이벤트를 타지 않는다)
  tryNative('HIGHEST', 'net.neoforged.neoforge.client.event.ClientChatEvent', event => safe('chat_out', () => {
    if (tab !== TAB_PARTY && tab !== TAB_WHISPER) return
    var text = ''
    try { text = String(event.getMessage() || '') } catch (e) { text = '' }
    if (!text) return
    try { event.setCanceled(true) } catch (e2) {}
    // § 색상코드는 보내기 전에 제거 (서버에서도 제거하지만 이중 방어)
    text = text.replace(/§[0-9a-fk-orx]/gi, '').replace(/§/g, '')
    if (tab === TAB_PARTY) {
      try { mc.player.sendData('chat:party_msg', { msg: text }) } catch (e3) { logOnce('chat:party_msg 전송', e3) }
    } else {
      // 상대는 서버가 기억한 마지막 귓속말 상대 — 없으면 서버가 귓속말 표식 안내를 띄운다
      try { mc.player.sendData('chat:whisper_msg', { msg: text }) } catch (e4) { logOnce('chat:whisper_msg 전송', e4) }
    }
  }))

  // 3-0) 채팅 화면 열림(ScreenEvent$Render$Pre — ChatScreen.render 직전)
  //   · 패널 왼쪽 여백 밖에서 바닐라 채팅 줄(x = 4*chatScale)이 시작하지 않도록 채팅 화면을 오른쪽으로 민다
  //     (ScreenEvent$Render$Post 에서 popPose 로 되돌린다)
  //   · EditBox 를 커스텀 입력 테두리 안쪽 패딩에 맞춘다 — 같은 프레임의 ChatScreen.render 부터 새 자리로 그린다
  //   · chatShiftX = 실제로 적용된 이동(px). 마우스는 이 이동을 모르므로 whoAt/styleAt·EditBox 클릭에서 이만큼 뺀다
  //     (chatScreenShift 는 Pre→Post 사이에만 살아 있는 pose 복구용 값이라 따로 둔다)
  var chatScreenShift = 0
  var chatShiftX = 0
  tryNative('HIGHEST', 'net.neoforged.neoforge.client.event.ScreenEvent$Render$Pre', event => safe('render_pre', () => {
    chatScreenShift = 0
    chatShiftX = 0
    var s = evScreen(event)
    if (!isChat(s)) return
    var g = evGui(event)
    var dx = chatTextShift()
    if (g && dx > 0) {
      var pose = null
      try {
        pose = g.pose()
        pose.pushPose()
        try { pose.translate(dx, 0, 0) } catch (eT) { try { pose.popPose() } catch (eT2) {}; pose = null; throw eT }
        chatScreenShift = dx
        chatShiftX = dx
      } catch (eShift) {
        chatScreenShift = 0
        chatShiftX = 0
        logOnce('채팅 화면 이동', eShift)
      }
    }
    fitInputBox(s, chatScreenShift)
  }))

  // 3) 그리기 — 탭 + 입력줄 장식 + 팝업
  tryNative('LOWEST', 'net.neoforged.neoforge.client.event.ScreenEvent$Render$Post', event => safe('render', () => {
    var s = evScreen(event)
    if (!isChat(s)) return
    var g = evGui(event)
    // 3-0) 에서 민 화면 자리를 먼저 되돌린다 (탭·테두리·팝업은 화면 좌표 그대로)
    if (chatScreenShift > 0) {
      chatScreenShift = 0
      if (g) { try { g.pose().popPose() } catch (ePop) { logOnce('채팅 화면 복구', ePop) } }
    }
    if (!g) return
    var font = mc.font
    var mx = evMouseX(event)
    var my = evMouseY(event)
    drawTabs(g, font, s, mx, my)
    drawChatFrame(g, font, s)
    if (!pop) return
    if (menuOff()) { closePop(); return }
    // 서버 답·시간 초과로 세워 둔 표시를 렌더 단계에서 반영한다 (모두 menuTry 로 감싼다)
    if (pop.litPending) {
      pop.litPending = false
      menuTry('강조 칸', () => { if (pop) pop.lit = litRect(pop.mx, pop.my, pop.name) }, null)
      if (pop) menuOk()
    }
    if (!pop) return
    if (pop.expired) {
      pop.expired = false
      if (!pop.ready) pop.failed = true
      menuTry('답 없음 배치', () => { if (pop) place(pop, s, font) }, null)
      if (!pop) return
    }
    // 자리·크기가 비어 있으면(openWho 의 place 가 실패한 경우) 렌더 단계에서 한 번 더 배치한다
    //   크기 0 인 팝업은 아무것도 안 보이므로 조용히 실패한 상태로 두지 않는다
    if (!(pop.w > 0) || !(pop.h > 0)) {
      menuTry('팝업 재배치', () => { if (pop) place(pop, s, font) }, null)
      if (!pop) return
    }
    // 팝업은 카드(CHAT_Z=500)보다 위 Z(POP_Z=650) · 깊이 검사 끔 · flush 로 그리고 finally 에서 상태를 되돌린다
    var layer = beginPopLayer(g)
    try {
      drawPop(g, font, pop, mx, my)
      menuOk()
    } catch (e) {
      menuFail('팝업 그리기', e)
    } finally {
      endPopLayer(g, layer)
    }
  }))

  // 4) 클릭 — 팝업 → 탭 → 이름 우클릭
  tryNative('HIGHEST', 'net.neoforged.neoforge.client.event.ScreenEvent$MouseButtonPressed$Pre', event => safe('click', () => {
    var s = evScreen(event)
    if (!isChat(s)) return
    var mx = evMouseX(event)
    var my = evMouseY(event)
    var b = evButton(event)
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
            try { mc.player.sendData('chat:invite', { name: p.name }) } catch (e1) { logOnce('chat:invite 전송', e1) }
          }
          return
        }
        if (p.mode === 'info') {
          var btns = infoButtons(p)
          var left = btns.left
          var right = btns.right
          if (hit(mx, my, left)) { p.mode = 'menu'; place(p, s, mc.font); return }
          if (hit(mx, my, right)) {
            if (canInviteRow(p)) { p.mode = 'ask'; p.back = 'info'; p.ask = Date.now(); place(p, s, mc.font) }
            return
          }
          return
        }
        for (var i = 0; i < ROWS.length; i++) {
          if (ROWS[i].k === 'sep') continue
          if (!hit(mx, my, rowRect(p, i))) continue
          if (ROWS[i].k === 'invite') {
            if (!canInviteRow(p)) return
            p.mode = 'ask'
            p.back = 'menu'
            p.ask = Date.now()
            place(p, s, mc.font)
            return
          }
          if (ROWS[i].k === 'info') {
            p.mode = 'info'
            place(p, s, mc.font)
            return
          }
          // 오프라인 등 지금 할 수 없는 항목 — 아무것도 보내지 않는다
          if (rowOff(p, ROWS[i])) return
          if (ROWS[i].k === 'whisper') { menuTry('귓속말', () => { doWhisper(p.name) }, null); return }
          if (ROWS[i].k === 'mail') { menuTry('우편 보내기', () => { doMail(p.name) }, null); return }
          if (ROWS[i].k === 'trade') { menuTry('거래 신청', () => { doTrade(p.name) }, null); return }
          return
        }
        return
      }
      closePop()
      if (b !== 1) {
        try { event.setCanceled(true) } catch (e2) {}
        return
      }
    }

    // 탭
    var rects = tabRects(s)
    if (b === 0) {
      for (var t = 0; t < rects.length; t++) {
        if (!hit(mx, my, rects[t])) continue
        try { event.setCanceled(true) } catch (e3) {}
        switchTab(rects[t].i)
        return
      }
    }

    // 입력줄 클릭 — 채팅 화면을 민 양(chatTextShift)만큼 EditBox 좌표와 화면 좌표가 다르다
    //   입력 테두리 안을 왼쪽 클릭하면 보정한 좌표로 EditBox 에 넘긴다 (커서가 클릭 지점에 오도록)
    if (b === 0) {
      var iio = inputGeom(s)
      if (iio.w > 24 && hit(mx, my, { x: iio.x, y: iio.y, w: iio.w, h: iio.h })) {
        var icw = inputWidgetOf(s)
        if (icw && typeof icw.mouseClicked === 'function') {
          try {
            icw.mouseClicked(mx - chatShiftX, my, b)
            try { event.setCanceled(true) } catch (eIC) {}
            return
          } catch (eMC) { logOnce('입력줄 클릭', eMC) }
        }
      }
    }

    // 이름 우클릭 — 여기가 크래시 보고(2026-12-15 22:30:03)가 난 자리다.
    //   클릭 한 번에 자바 호출을 최소로 줄이고(조회 1회 + 전송 1회), 예외는 전부 menuTry 로 삼킨다.
    if (b !== 1) return
    if (menuOff()) return
    menuTry('이름 찾기', () => {
      var who = whoAt(mx, my)
      if (!who) return
      try { event.setCanceled(true) } catch (e6) {}
      openWho(who, mx, my)
    }, null)
  }))

  // 5) ESC — 팝업만 닫는다
  tryNative('HIGHEST', 'net.neoforged.neoforge.client.event.ScreenEvent$KeyPressed$Pre', event => safe('key', () => {
    if (!pop) return
    if (!isChat(evScreen(event))) return
    var code = 0
    try { code = Math.floor(num(event.getKeyCode(), 0)) } catch (e) { code = 0 }
    if (code !== 256) return
    closePop()
    try { event.setCanceled(true) } catch (e2) {}
  }))

  // 6) 휠 — 팝업만 닫는다 (스크롤은 그대로)
  tryNative('HIGHEST', 'net.neoforged.neoforge.client.event.ScreenEvent$MouseScrolled$Pre', event => safe('scroll', () => {
    if (!pop) return
    if (!isChat(evScreen(event))) return
    closePop()
  }))

  // 7) 팝업이 떠 있는 동안 바닐라 이름 툴팁은 끈다
  tryNative('HIGHEST', 'net.neoforged.neoforge.client.event.RenderTooltipEvent$Pre', event => safe('tooltip', () => {
    if (!pop) return
    if (!isChat(mc.screen)) return
    try { event.setCanceled(true) } catch (e2) {}
  }))

  // 8) 채팅창 닫기 — 팝업도 닫는다
  tryNative('NORMAL', 'net.neoforged.neoforge.client.event.ScreenEvent$Closing', event => safe('closing', () => {
    if (isChat(evScreen(event))) closePop()
  }))

  // 9) 안전망 — 채팅창을 벗어나거나 답이 너무 늦으면 쌓인 상태를 스스로 비운다
  //   틱에서는 표시(expired)만 세운다 — 자바 레이아웃 호출은 렌더 핸들러가 한다
  //   + 메뉴 › '채팅 기본 탭' 설정을 월드에 들어온 뒤 한 번 맞춘다 (2026-12-20)
  try {
    ClientEvents.tick(event => safe('tick_net', () => {
      if (!menuTabApplied && mc.player) applyMenuDefaultTab()
      if (!pop && !pending) return
      if (!isChat(mc.screen)) { closePop(); return }
      if (pending && Date.now() - Number(pending.at || 0) > WAIT_MS) whoFailed()
    }))
  } catch (eTick) {
    logOnce('ClientEvents.tick 등록', eTick)
  }

  // 메뉴 화면 다리 — global.MenuCore.cli (startup Menu_Shared_v1 이 만든 그릇)
  try {
    var menuBridge = global.MenuCore
    if (menuBridge && menuBridge.cli) {
      menuBridge.cli.chatSetTab = function (i) { return menuSetTab(i) }
      menuBridge.cli.chatGetTab = function () { return tab }
    }
  } catch (eBridge) {}

  console.info(TAG + '채팅 클라이언트 준비 완료 (탭 5종 · 이름 우클릭 메뉴)')
})()
