// kubejs/client_scripts/Chat_Client_v1.js
// 채팅 확장 클라이언트 — ① 채팅 이름 우클릭 메뉴 ② 채팅 탭(전체 / 파티 / 시스템)
//
// 필요 파일
//   kubejs/server_scripts/Chat_Server_v1.js       (chat:who · chat:invite · chat:party_msg)
//   kubejs/server_scripts/Profile_Server_v18.js   (이름에 아이디 삽입 + chat:player 표식)
//   kubejs/assets/kubejs/textures/gui/chat_v1/panel.png · tab_on.png · tab_off.png
//
// 동작
//   · 채팅창(ChatScreen) 왼쪽 아래, 입력줄 바로 위 빈 띠에 [전체][파티][시스템] 탭을 그린다.
//     한글패치 모드의 [한글]/[ENG] 표시 자리(height-27 ~ height-16)를 비켜 탭을 height-39 에 앉힌다 (아래 TAB_TOP).
//     탭을 누르면 그 분류의 메시지만 보인다 (전체 = 모두, 파티 = 파티 채팅, 시스템 = 입장·알림 등).
//     '파티' 탭에서 글을 치면 /파티 를 치지 않아도 파티원에게만 간다 (ClientChatEvent → chat:party_msg).
//   · 채팅에서 사람 이름(칭호·닉네임)을 우클릭하면 마우스 옆에 작은 메뉴가 뜬다.
//        [face] [칭호] 닉네임            생활 42
//        ────────────────────────────────
//        정보 보기
//        파티 초대                     같은 파티
//     · 정보 보기 = 프로필 카드(착용 칭호·보유 칭호·생활 6종·플레이 시간·파티)
//     · 파티 초대 = 한 번 더 묻고(350ms 클릭 가드) [취소]/[초대] → 서버가 FTB Teams 로 초대
//     · 팝업 밖 클릭 · ESC · 휠 = 팝업만 닫힌다 (채팅창은 그대로)
//     · 우클릭 한 번에 채팅 조회(자바 호출)는 1회, 서버 전송 1회. 조회 값이 이상하면 메뉴는 열지 않는다
//     · 이 경로에서 예외가 두 번 나면 이번 판에서는 우클릭 메뉴를 스스로 끈다 (클라이언트 크래시 방지)
//
// 분류 표식 (Profile_Server_v18 · Chat_Server_v1 이 심는다)
//   줄 맨 앞 Style.insertion = 'chat:player' | 'chat:party'  → 화면에는 안 보이고 분류에만 쓴다
//   이름 부분 Style.insertion = 아이디                         → 우클릭 대상 식별
//
// Rhino 규칙
//   · var 만 쓴다 (let/const/템플릿리터럴/옵셔널체이닝 금지) · 함수 선언은 밖에 두고 콜백에서는 부르기만
//   · g.fill 은 끝점 좌표 → fillRect(g,x,y,w,h,col) 로 통일
//   · drawString 은 시그니처를 명시한다 (6인자 int/float 오버로드 충돌)
//   · blit 은 11인자, 얼굴은 PlayerFaceRenderer.draw 7인자만
(() => {
  var TAG = '[Chat] '

  var McMinecraft = Java.loadClass('net.minecraft.client.Minecraft')
  var mc = McMinecraft.getInstance()

  var ChatScreenCls = null
  try { ChatScreenCls = Java.loadClass('net.minecraft.client.gui.screens.ChatScreen') } catch (e0) { ChatScreenCls = null }
  var FaceCls = null
  try { FaceCls = Java.loadClass('net.minecraft.client.gui.components.PlayerFaceRenderer') } catch (e1) { FaceCls = null }
  var RSL = null
  try { RSL = Java.loadClass('com.mojang.blaze3d.systems.RenderSystem') } catch (e2) { RSL = null }
  var StyleCls = null
  try { StyleCls = Java.loadClass('net.minecraft.network.chat.Style') } catch (e3) { StyleCls = null }

  var SHARED = global.ProfileShared

  // ══════════════════════════════════════════════
  // 색 — 짙은 호두나무 + 금장 (profile_rpg 와 같은 톤)
  // ══════════════════════════════════════════════
  var C_GOLD = (0xFFFFE9B0 | 0)
  var C_GOLD_MD = (0xFFE4C783 | 0)
  var C_GOLD_DK = (0xFFB0862F | 0)
  var C_CREAM = (0xFFF6EEDC | 0)
  var C_DIM = (0xFFC8B692 | 0)
  var C_DIM2 = (0xFF8E7B5C | 0)
  var C_INK = (0xFF2E2110 | 0)
  var C_WOOD = (0xFF33200F | 0)
  var C_LINE = (0x66C09A48 | 0)
  var C_SHADE = (0x99000000 | 0)
  var C_GREEN = (0xFF9BD9A4 | 0)
  var C_RED = (0xFFE79A90 | 0)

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

  // 11인자 blit
  function txBlit(g, key, dx, dy, dw, dh, u, v, sw, sh) {
    if (!TX.tried) txInit()
    var rl = TX.map[key]
    var sz = TEX_SIZE[key]
    if (!rl || !sz) return false
    dx = Math.round(dx); dy = Math.round(dy); dw = Math.round(dw); dh = Math.round(dh)
    if (dw <= 0 || dh <= 0 || sw <= 0 || sh <= 0) return true
    try {
      g.blit(rl, dx, dy, dw, dh, u, v, sw, sh, sz[0], sz[1])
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
  //   · 이 경로에서 예외가 나면 [Chat] 으로 한 번만 남기고,
  //     두 번 나면 이번 판에서는 메뉴를 아예 끈다 (같은 크래시가 되풀이되지 않게)
  // ══════════════════════════════════════════════
  var MENU_FAIL_MAX = 2
  var menuFails = 0
  var menuLocked = false

  function menuOff() { return menuLocked }

  function menuFail(where, e) {
    menuFails++
    logOnce('우클릭 메뉴 ' + where, e)
    if (menuFails >= MENU_FAIL_MAX && !menuLocked) {
      menuLocked = true
      pop = null
      pending = null
      try { console.error(TAG + '우클릭 메뉴를 이번 판에서 끕니다 (' + where + ': ' + e + ')') } catch (e2) {}
    }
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
  var TAB_ALL = 0, TAB_PARTY = 1, TAB_SYS = 2
  var TAB_LABELS = ['전체', '파티', '시스템']
  var tab = TAB_ALL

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

  // 'chat' = 일반 플레이어 채팅 · 'party' = 파티 채팅 · 'system' = 그 밖(입장·알림)
  function kindOf(comp) {
    var ins = compInsertion(comp)
    if (ins === 'chat:party') return 'party'
    if (ins === 'chat:player') return 'chat'
    var t = plainOf(comp)
    if (t.charAt(0) === '<') {
      var gt = t.indexOf('> ')
      if (gt > 0 && t.substring(0, gt).indexOf(' @') > 0) return 'party'   // FTB 팀 채팅 "<이름 @팀> ..."
    }
    return 'system'
  }

  function allowed(kind) {
    if (tab === TAB_ALL) return true
    if (tab === TAB_PARTY) return kind === 'party'
    return kind === 'system'
  }

  // 탭을 바꾸면 지금 탭에 맞는 메시지만 남기고 다시 채운다 (바닐라 API 만 쓴다)
  function rebuild() {
    var c = hud()
    if (!c) return
    try { c.clearMessages(false) } catch (e1) { logOnce('clearMessages', e1); return }
    var n = 0
    for (var i = arch.length - 1; i >= 0; i--) {
      if (!allowed(arch[i].kind)) continue
      try { c.addMessage(arch[i].msg, null, null); n++ } catch (e2) { logOnce('addMessage', e2); break }
      if (n >= 100) break
    }
  }

  function switchTab(i) {
    if (tab === i) return
    tab = i
    closePop()
    rebuild()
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

  function tabRects(s) {
    var out = []
    var y = s.height - TAB_TOP
    var x = 4
    for (var i = 0; i < TAB_LABELS.length; i++) {
      var w = Math.max(26, tw(mc.font, TAB_LABELS[i], false) + 12)
      out.push({ x: x, y: y, w: w, h: TAB_H, i: i })
      x += w + 2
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
        fillRect(g, r.x, r.y, r.w, r.h, on ? C_GOLD_MD : C_WOOD)
        boxBorder(g, r.x, r.y, r.w, r.h, on ? C_GOLD_DK : C_GOLD_DK)
      }
      if (hov) fillRect(g, r.x + 2, r.y + 1, r.w - 4, 1, C_GOLD)
      drawTxtC(g, font, TAB_LABELS[i], r.x + Math.floor(r.w / 2), r.y + 2, on ? C_INK : (hov ? C_CREAM : C_DIM), false, on)
    }
    // 파티 탭일 때만 — 지금 치는 말이 파티로 간다는 안내
    if (tab === TAB_PARTY) {
      var last = rects[rects.length - 1]
      drawTxt(g, font, '파티에게 말하는 중', last.x + last.w + 8, last.y + 2, C_GOLD_DK, false, false)
    }
  }

  // ══════════════════════════════════════════════
  // 우클릭 팝업
  // ══════════════════════════════════════════════
  var PAD = 6, HEAD_H = 18, ROW_H = 14, MIN_W = 132, EDGE = 3, Z = 400
  var ASK_GUARD_MS = 350
  var WAIT_MS = 3000
  var PROBE_MAX = 240
  var ROWS = [{ k: 'info', label: '정보 보기' }, { k: 'invite', label: '파티 초대' }]
  var INFO_W = 212
  var INFO_HEAD = 26
  var INFO_LINE = 11

  var pop = null
  var pending = null

  function closePop() {
    pop = null
    pending = null
  }

  function styleAt(x, y) {
    var c = hud()
    if (!c) return null
    try { return c.getClickedComponentStyleAt(x, y) } catch (e) { return null }
  }

  // 마우스 아래 글자의 삽입값 = 아이디 (chat: 로 시작하면 우리 표식이므로 대상 아님)
  function whoAt(mx, my) {
    var st = styleAt(mx, my)
    var ins = styleInsertion(st)
    if (!ins) return ''
    if (ins.indexOf('chat:') === 0) return ''
    return ins
  }

  function sameWho(x, y, name) {
    return whoAt(x, y) === name
  }

  // 이름 칸(줄의 왼쪽 부분)을 찾아 옅게 표시한다
  function litRect(mx, my, name) {
    var x0 = Math.floor(mx), x1 = Math.floor(mx)
    var y0 = Math.floor(my), y1 = Math.floor(my)
    var n = 0
    while (n < PROBE_MAX && sameWho(x0 - 1, my, name)) { x0--; n++ }
    while (n < PROBE_MAX && sameWho(x1 + 1, my, name)) { x1++; n++ }
    var lim = 9
    while (n < PROBE_MAX && y0 > Math.floor(my) - lim && sameWho(mx, y0 - 1, name)) { y0--; n++ }
    while (n < PROBE_MAX && y1 < Math.floor(my) + lim && sameWho(mx, y1 + 1, name)) { y1++; n++ }
    return { x: x0 - 1, y: y0 - 1, w: x1 - x0 + 3, h: y1 - y0 + 3, cx: Math.floor(mx), cy: Math.floor(my) }
  }

  // 우클릭 한 번 = 채팅 조회 1회 + chat:who 전송 1회. 강조 칸은 서버 답이 온 뒤에 잰다
  //   (예전에는 여기서 좌우/위아래로 240번 getClickedComponentStyleAt 를 불렀다 — 클릭 순간 자바 호출 폭주)
  function openWho(name, mx, my) {
    if (!name || menuOff()) return false
    var sent = false
    try {
      mc.player.sendData('chat:who', { name: name })
      sent = true
    } catch (e) {
      menuFail('chat:who 전송', e)
    }
    if (!sent) return false
    pending = { name: name, mx: Math.floor(mx), my: Math.floor(my), at: Date.now(), lit: null }
    return true
  }

  function nameParts(p) {
    var out = []
    var title = String(p.title || '')
    if (title && title !== '없음') out.push({ s: '[' + title + '] ', c: colorInt(p.titleColor || 'gold'), b: false })
    out.push({ s: String(p.nick || p.name || '?'), c: colorInt(p.nickColor || 'white'), b: true })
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

  function skinOf(name) {
    try {
      var conn = mc.getConnection()
      if (!conn) return null
      var info = null
      try { info = conn.getPlayerInfo(String(name)) } catch (e1) { info = null }
      if (!info) return null
      var skin = info.getSkin()
      if (!skin) return null
      var tex = skin.texture()
      return tex || null
    } catch (e) { return null }
  }

  // 얼굴 — PlayerFaceRenderer.draw 7인자만 (5인자 두 개는 Rhino 가 못 가린다)
  function drawFace(g, name, x, y, s) {
    var tex = skinOf(name)
    var ok = false
    if (FaceCls && tex) {
      try {
        if (RSL) RSL.enableBlend()
        FaceCls.draw(g, tex, Math.round(x), Math.round(y), Math.round(s), true, false)
        if (RSL) RSL.disableBlend()
        ok = true
      } catch (e) {
        if (RSL) { try { RSL.disableBlend() } catch (e2) {} }
        logOnce('얼굴', e)
      }
    }
    if (!ok) {
      fillRect(g, x, y, s, s, C_WOOD)
      fillRect(g, x + 1, y + 1, s - 2, 1, C_GOLD_DK)
    }
    boxBorder(g, Math.round(x) - 1, Math.round(y) - 1, Math.round(s) + 2, Math.round(s) + 2, C_GOLD_DK)
  }

  function subText(p) {
    var life = Math.floor(Number(p.life) || 0)
    return '생활 ' + life
  }

  function rowRect(p, i) {
    return { x: p.x + 5, y: p.y + PAD + HEAD_H + 2 + i * ROW_H, w: p.w - 10, h: ROW_H }
  }

  function canInviteRow(p) {
    if (p.same) return false
    return !!p.canInvite
  }

  function inviteBlockWhy(p) {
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
      var nameW = nameWidth(font, p)
      p.w = Math.max(MIN_W, 20 + nameW + 8 + tw(font, subText(p), false) + 12)
      p.h = PAD + HEAD_H + 2 + ROW_H * ROWS.length + PAD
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
    var name = String(p.party || '')
    var n = Math.floor(Number(p.partyN) || 0)
    if (!name) return '없음'
    var out = name + (n > 0 ? ' · ' + n + '명' : '')
    if (p.same) out = '같은 파티 · ' + out
    return out
  }

  // 팝업 판 + 머리
  function drawShell(g, font, p) {
    if (!txNine(g, 'panel', p.x, p.y, p.w, p.h, 8)) {
      fillRect(g, p.x, p.y, p.w, p.h, C_WOOD)
      boxBorder(g, p.x, p.y, p.w, p.h, C_GOLD_DK)
      boxBorder(g, p.x + 1, p.y + 1, p.w - 2, p.h - 2, C_GOLD_MD)
    }
  }

  function drawHeader(g, font, p, faceSize) {
    drawFace(g, p.name, p.x + 8, p.y + PAD, faceSize)
    drawName(g, font, p, p.x + 8 + faceSize + 4, p.y + PAD + 1)
    drawTxtR(g, font, subText(p), p.x + p.w - 8, p.y + PAD + 1, C_DIM, false, false)
  }

  function drawRowPlate(g, r, on, hov) {
    if (on) {
      if (!txThree(g, 'tabOn', r.x, r.y, r.w, r.h, 6)) {
        fillRect(g, r.x, r.y, r.w, r.h, C_GOLD_MD)
        boxBorder(g, r.x, r.y, r.w, r.h, C_GOLD_DK)
      }
    } else if (hov) {
      fillRect(g, r.x, r.y, r.w, r.h, (0x33E4C783 | 0))
      fillRect(g, r.x, r.y, r.w, 1, C_LINE)
    }
  }

  function drawMenu(g, font, p, mx, my) {
    var i, r, hov, off
    for (i = 0; i < ROWS.length; i++) {
      r = rowRect(p, i)
      off = ROWS[i].k === 'invite' && !canInviteRow(p)
      hov = !off && hit(mx, my, r)
      drawRowPlate(g, r, hov, false)
      drawTxt(g, font, ROWS[i].label, r.x + 6, r.y + 3, off ? C_DIM2 : (hov ? C_INK : C_CREAM), false, hov)
      if (off) drawTxtR(g, font, inviteBlockWhy(p), r.x + r.w - 6, r.y + 3, C_DIM2, false, false)
    }
  }

  function drawAsk(g, font, p, mx, my) {
    var r0 = rowRect(p, 0)
    drawTxt(g, font, '파티에 초대할까요?', r0.x + 6, r0.y + 3, C_CREAM, false, false)
    for (var side = 0; side < 2; side++) {
      var r = askRect(p, side)
      var label = side === 0 ? '취소' : '초대'
      var hov = askReady(p) && hit(mx, my, r)
      if (side === 1) {
        drawRowPlate(g, r, false, false)
        if (!txThree(g, 'tabOn', r.x, r.y, r.w, r.h, 6)) {
          fillRect(g, r.x, r.y, r.w, r.h, C_GOLD_MD)
        }
        drawTxtC(g, font, label, r.x + Math.floor(r.w / 2), r.y + 3, C_INK, false, true)
      } else {
        if (!txThree(g, 'tabOff', r.x, r.y, r.w, r.h, 6)) {
          fillRect(g, r.x, r.y, r.w, r.h, C_WOOD)
          boxBorder(g, r.x, r.y, r.w, r.h, C_GOLD_DK)
        }
        drawTxtC(g, font, label, r.x + Math.floor(r.w / 2), r.y + 3, hov ? C_GOLD : C_CREAM, false, hov)
      }
      if (hov) boxBorder(g, r.x, r.y, r.w, r.h, C_GOLD)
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
    // 머리
    drawFace(g, p.name, p.x + 8, p.y + PAD + 1, 16)
    drawName(g, font, p, p.x + 8 + 16 + 6, p.y + PAD + 2)
    drawTxt(g, font, '@' + String(p.name || ''), p.x + 8 + 16 + 6, p.y + PAD + 13, C_DIM2, false, false)
    drawTxtR(g, font, subText(p), p.x + p.w - 8, p.y + PAD + 2, C_GOLD_DK, false, false)

    fillRect(g, p.x + 7, p.y + PAD + INFO_HEAD, p.w - 14, 1, C_LINE)

    var title = String(p.title || '없음')
    var titleLine = title && title !== '없음' ? '[' + title + ']' : '없음'
    y = infoLineY(p, 0)
    drawTxt(g, font, '착용 칭호', p.x + 9, y, C_DIM2, false, false)
    drawTxt(g, font, titleLine, p.x + 58, y, title && title !== '없음' ? colorInt(p.titleColor || 'gold') : C_DIM, false, false)
    drawTxtR(g, font, '보유 칭호 ' + (Math.floor(Number(p.owned) || 0)) + ' / ' + (Math.floor(Number(p.ownedMax) || 0)), p.x + p.w - 9, y, C_DIM2, false, false)

    y = infoLineY(p, 1)
    drawTxt(g, font, '생활', p.x + 9, y, C_DIM2, false, false)
    var lifeLine = 'Lv.' + (Math.floor(Number(p.life) || 0))
    if (p.tier) lifeLine += ' · ' + String(p.tier)
    drawTxt(g, font, lifeLine, p.x + 58, y, C_GOLD_MD, false, false)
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
      drawTxt(g, font, fitText(font, first, p.w - 20, false), p.x + 58, y, C_DIM, false, false)
      if (second) {
        y = infoLineY(p, 3)
        drawTxt(g, font, fitText(font, second, p.w - 20, false), p.x + 58, y, C_DIM, false, false)
      }
    }

    y = infoLineY(p, 4)
    drawTxt(g, font, '플레이', p.x + 9, y, C_DIM2, false, false)
    drawTxt(g, font, playText(p.play), p.x + 58, y, C_CREAM, false, false)

    y = infoLineY(p, 5)
    drawTxt(g, font, '파티', p.x + 9, y, C_DIM2, false, false)
    drawTxt(g, font, fitText(font, partyText(p), p.w - 68, false), p.x + 58, y, p.same ? C_GREEN : C_CREAM, false, false)

    // 아래 단추 — [← 돌아가기]  [파티 초대]
    var btns = infoButtons(p)
    var left = btns.left
    var right = btns.right
    fillRect(g, p.x + 7, left.y - 6, p.w - 14, 1, C_LINE)
    var lh = hit(mx, my, left)
    if (!txThree(g, 'tabOff', left.x, left.y, left.w, left.h, 6)) {
      fillRect(g, left.x, left.y, left.w, left.h, C_WOOD)
      boxBorder(g, left.x, left.y, left.w, left.h, C_GOLD_DK)
    }
    drawTxtC(g, font, '← 돌아가기', left.x + Math.floor(left.w / 2), left.y + 3, lh ? C_GOLD : C_CREAM, false, lh)
    if (lh) boxBorder(g, left.x, left.y, left.w, left.h, C_GOLD)

    var rOff = !canInviteRow(p)
    var rh = !rOff && hit(mx, my, right)
    if (rOff) {
      if (!txThree(g, 'tabOff', right.x, right.y, right.w, right.h, 6)) fillRect(g, right.x, right.y, right.w, right.h, C_WOOD)
      drawTxtC(g, font, inviteBlockWhy(p), right.x + Math.floor(right.w / 2), right.y + 3, C_DIM2, false, false)
    } else {
      if (!txThree(g, 'tabOn', right.x, right.y, right.w, right.h, 6)) fillRect(g, right.x, right.y, right.w, right.h, C_GOLD_MD)
      drawTxtC(g, font, '파티 초대', right.x + Math.floor(right.w / 2), right.y + 3, C_INK, false, true)
      if (rh) boxBorder(g, right.x, right.y, right.w, right.h, C_GOLD)
    }
  }

  function drawPop(g, font, p, mx, my) {
    // 우클릭한 줄 — 아직 같은 줄이면 옅게 강조
    if (p.lit && p.mode !== 'info' && sameWho(p.lit.cx, p.lit.cy, p.name)) {
      fillRect(g, p.lit.x, p.lit.y, p.lit.w, p.lit.h, (0x30FFFFFF | 0))
    }
    drawShell(g, font, p)
    if (p.mode === 'info') {
      drawInfo(g, font, p, mx, my)
      return
    }
    drawHeader(g, font, p, 8)
    fillRect(g, p.x + 7, p.y + PAD + HEAD_H - 1, p.w - 14, 1, C_LINE)
    if (p.mode === 'ask') drawAsk(g, font, p, mx, my)
    else drawMenu(g, font, p, mx, my)
  }

  // ══════════════════════════════════════════════
  // 서버 답 — chat:who_res
  // ══════════════════════════════════════════════
  NetworkEvents.dataReceived('chat:who_res', event => safe('who_res', () => {
    var d = event.data
    if (!d) return
    if (nbtInt(d, 'ok', 0) !== 1) return
    if (!pending) return
    if (Date.now() - pending.at > WAIT_MS) { pending = null; return }
    if (!isChat(mc.screen)) { pending = null; return }
    var name = nbtStr(d, 'name', pending.name)
    if (String(name) !== String(pending.name)) return
    var p = {
      name: name,
      nick: nbtStr(d, 'nick', name),
      title: nbtStr(d, 'title', '없음'),
      titleColor: nbtStr(d, 'titleColor', ''),
      nickColor: nbtStr(d, 'nickColor', 'white'),
      life: nbtInt(d, 'life', 0),
      tier: nbtStr(d, 'tier', ''),
      skills: nbtStr(d, 'skills', ''),
      play: nbtInt(d, 'play', -1),
      party: nbtStr(d, 'party', ''),
      partyN: nbtInt(d, 'partyN', 0),
      myParty: nbtStr(d, 'myParty', ''),
      same: nbtInt(d, 'same', 0) === 1,
      canInvite: nbtInt(d, 'canInvite', 0) === 1,
      owned: nbtInt(d, 'owned', 0),
      ownedMax: nbtInt(d, 'ownedMax', 0),
      mx: pending.mx,
      my: pending.my,
      lit: null,
      mode: 'menu',
      back: 'menu',
      ask: 0,
      x: 0, y: 0, w: 0, h: 0
    }
    pending = null
    pop = p
    // 강조 칸은 팝업이 열린 뒤 한 번만 잰다 (그리기 전에, 예외는 여기서 삼킨다)
    menuTry('강조 칸', () => { p.lit = litRect(p.mx, p.my, p.name) }, null)
    place(pop, mc.screen, mc.font)
  }))

  // ══════════════════════════════════════════════
  // 채팅 받기 — 분류해서 보관하고, 지금 탭에 안 맞으면 화면에 안 띄운다
  // ══════════════════════════════════════════════
  function onChatReceived(event) {
    var msg = null
    try { msg = event.getMessage() } catch (e) { return }
    if (!msg) return
    var kind = kindOf(msg)
    var name = kind === 'chat' ? compInsertion(msg) : ''
    arch.unshift({ msg: msg, kind: kind, name: name })
    while (arch.length > ARCH_MAX) arch.pop()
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

  // 2) 파티 탭에서 보낸 일반 채팅은 파티에게만
  tryNative('HIGHEST', 'net.neoforged.neoforge.client.event.ClientChatEvent', event => safe('chat_out', () => {
    if (tab !== TAB_PARTY) return
    var text = ''
    try { text = String(event.getMessage() || '') } catch (e) { text = '' }
    if (!text) return
    try { event.setCanceled(true) } catch (e2) {}
    try { mc.player.sendData('chat:party_msg', { msg: text }) } catch (e3) { logOnce('chat:party_msg 전송', e3) }
  }))

  // 3) 그리기 — 탭 + 팝업
  tryNative('LOWEST', 'net.neoforged.neoforge.client.event.ScreenEvent$Render$Post', event => safe('render', () => {
    var s = evScreen(event)
    if (!isChat(s)) return
    var g = evGui(event)
    if (!g) return
    var font = mc.font
    var mx = evMouseX(event)
    var my = evMouseY(event)
    drawTabs(g, font, s, mx, my)
    if (!pop) return
    if (menuOff()) { pop = null; pending = null; return }
    var pose = null
    var pushed = false
    try {
      if (g.pose) {
        pose = g.pose()
        pose.pushPose()
        pushed = true
        pose.translate(0, 0, Z)
      }
      drawPop(g, font, pop, mx, my)
    } catch (e) {
      menuFail('팝업 그리기', e)
    } finally {
      if (pushed) { try { pose.popPose() } catch (e4) {} }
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
          if (!hit(mx, my, rowRect(p, i))) continue
          if (ROWS[i].k === 'invite') {
            if (!canInviteRow(p)) return
            p.mode = 'ask'
            p.back = 'menu'
            p.ask = Date.now()
            place(p, s, mc.font)
            return
          }
          p.mode = 'info'
          place(p, s, mc.font)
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

    // 이름 우클릭 — 여기가 크래시 보고(2026-12-15 22:30:03)가 난 자리다.
    //   클릭 한 번에 자바 호출을 최소로 줄이고(조회 1회 + 전송 1회), 예외는 전부 menuTry 로 삼킨다.
    if (b !== 1) return
    if (menuOff()) return
    menuTry('이름 찾기', () => {
      var who = whoAt(mx, my)
      if (!who) return
      if (who === myName()) return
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
  try {
    ClientEvents.tick(event => safe('tick_net', () => {
      if (!pop && !pending) return
      if (!isChat(mc.screen)) { closePop(); return }
      if (pending && Date.now() - Number(pending.at || 0) > WAIT_MS) pending = null
    }))
  } catch (eTick) {
    logOnce('ClientEvents.tick 등록', eTick)
  }

  console.info(TAG + '채팅 클라이언트 준비 완료 (탭 3종 · 이름 우클릭 메뉴)')
})()
