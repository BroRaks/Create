// kubejs/client_scripts/MainMenu_Client_v1.js
// 🖼️ Raks Create 메인 화면 — KubeJS 클라이언트 (v1 · 2026-12-23)
//
// ── 무엇을 하나 ──────────────────────────────────────────────────────────────
//   · FancyMenu 3.11.2 · Konkrete · Melody 를 빼면서, 그 모드가 그려 주던 타이틀 화면을
//     이 스크립트가 만드는 Screen 하나로 그대로(1:1) 대신 그린다.
//   · ScreenEvent$Opening 으로 바닐라 TitleScreen 이 열리려 할 때 화면을 바꿔 끼운다.
//       (NeoForge 1.21.1 의 Minecraft.setScreen: Opening 이벤트 → event.getNewScreen() 을 연다)
//   · 안전망 — ClientTickEvent$Pre(타이틀 화면에서도 매 틱)에서 mc.screen 이 바닐라 TitleScreen 이면
//       첫 틱(렌더 전)에 곧바로 우리 화면으로 바꾼다. Opening 을 놓친 경우·ESC→타이틀·재접속·설정 복귀 모두 잡는다.
//       (KubeJS ClientEvents.tick 은 level·player 가 있을 때만 불려 타이틀 화면에서는 못 쓴다)
//   · 판정은 반드시 instanceof(Java.loadClass('...TitleScreen')) + String(s) 폴백 —
//       KubeJS Rhino 의 Java 객체에는 getClass() 가 없어서 s.getClass().getName() 은 항상 예외→false 가 된다.
//       (2026-12-24 1.5.41 실기 버그: 그래서 바닐라 타이틀 화면이 그대로 떴다)
//   · 화면 순서·좌표·텍스처는 예전 FancyMenu 레이아웃(raks_create_main_menu.txt) 과 같다.
//       배경(화면 꽉) → 사이드바(왼쪽) → 게임 시작 → 설정 → 게임 종료 → 배지(오른쪽 위)
//       → 저작권 문구(오른쪽 아래, 바닐라 TitleScreen 과 동일) → 버전 문구(왼쪽 아래, 바닐라와 동일)
//   · 버튼 동작도 예전 FancyMenu 액션 그대로다.
//       게임 시작 → joinserver  raks.kro.kr        (서버 목록에 없으면 추가 후 ConnectScreen)
//       설정      → opengui     options_screen     (OptionsScreen — 닫으면 이 화면으로 돌아옴)
//       게임 종료 → quitgame                       (Minecraft.stop)
//     저작권 문구 클릭 → CreditsAndAttributionScreen (바닐라 TitleScreen 의 그 버튼과 같음)
//
// ── 좌표 규칙 (FancyMenu CalculatorPlaceholder 와 같은 계산) ────────────────
//   H = 화면 높이(GUI 좌표, Screen.height), W = 화면 너비(Screen.width), k = H / 1080
//   calc(decimal=false) 는 Math.round(식) 이므로 모든 값은 반올림(R(v) = floor(v + 0.5)).
//     사이드바  x = 0                    y = 0                    w = R(k*474)             h = H
//     버튼 3개  x = R(k*34)              y = R(k*384 | 478 | 572) w = R(k*362)             h = R(k*72)
//     배지      x = R(W - k*468)         y = R(k*52)              w = R(k*372)             h = R(k*56)
//   H 기준이라 해상도·GUI 배율(2/3/4)이 달라도 비율이 그대로다.
//
// ── 그리기 방식 (FancyMenu 와 같게) ─────────────────────────────────────────
//   · 배경·버튼 : 바닐라 GuiGraphics.blit 그대로(텍스처 기본 필터) — FancyMenu 도 같은 blit.
//   · 사이드바·배지 : FancyMenu 는 부드러운 이미지 셰이더로 줄여 그렸다 → 여기서는 그 텍스처만
//     선형 필터(AbstractTexture.setFilter(true, false))를 켜 같은 '부드러운 축소'를 낸다.
//   · 버튼은 마우스가 올라가 있거나 키보드 포커스(Tab)면 hover 텍스처, 아니면 normal 텍스처.
//     (FancyMenu ExtendedButton 도 isHoveredOrFocused 로 같은 선택을 했다)
//   · 클릭 소리: 바닐라 버튼과 같은 UI_BUTTON_CLICK(피치 1.0). 누른 자리에서 떼면 동작.
//   · ESC 로는 닫히지 않는다(바닐라 TitleScreen 과 같음). Tab/Shift+Tab 으로 포커스 이동,
//     Enter·Space 로 포커스된 버튼 누르기.
//
// ── 텍스처 ──────────────────────────────────────────────────────────────────
//   pack/kubejs/assets/kubejs/textures/gui/main_menu/  (예전 config/fancymenu/assets/raks/ 그대로)
//
// ── Rhino 규칙: var 만 · 화살표 함수/템플릿/let/const 금지 · Java.loadClass 는 try/catch 안에서만 ──
(function () {
  'use strict'

  var logTag = '[메인화면] '

  var McScreen = null
  try { McScreen = Java.loadClass('net.minecraft.client.gui.screens.Screen') } catch (e0) { McScreen = null }
  if (!McScreen) {
    console.error(logTag + 'Screen 클래스를 읽지 못했습니다 — 메인 화면을 대체하지 않습니다.')
    return
  }
  var McMinecraft = null
  try { McMinecraft = Java.loadClass('net.minecraft.client.Minecraft') } catch (e1) { McMinecraft = null }

  // ⚠️ 2026-12-24 1.5.41 실기 버그(바닐라 타이틀 화면이 그대로 뜸)의 원인:
  //   KubeJS Rhino(dev.latvian.mods.rhino 2101.2.7)의 Java 객체에는 getClass() 가 없다.
  //   (스크립트에서 s.getClass() → TypeError: Cannot find function getClass in object ...)
  //   v1 은 isVanillaTitleScreen 에서 s.getClass().getName() 을 try/catch 안에서 불렀고,
  //   매번 예외 → catch 가 false 를 돌려줘 ScreenEvent$Opening 이 TitleScreen 을 한 번도 못 바꿨다.
  //   → 클래스 객체를 미리 읽어 instanceof 로 판정하고, 실패할 때만 String(s) 로 폴백한다.
  var McTitleScreen = null
  try { McTitleScreen = Java.loadClass('net.minecraft.client.gui.screens.TitleScreen') } catch (eTs) { McTitleScreen = null }

  // Minecraft.getInstance() 는 클라이언트 스크립트가 로드될 때 이미 준비되어 있지만(모드 로딩이
  // Minecraft 생성 중에 돌기 때문 — 실기 로그에서 'Setting user' 다음에 KubeJS Client 스크립트 로드),
  // 혹시 비어 있으면 화면이 열릴 때·틱마다 다시 잡는다.
  var mc = null
  function refreshMc() {
    if (mc) return mc
    try { mc = McMinecraft ? McMinecraft.getInstance() : null } catch (e2) { mc = null }
    return mc
  }
  if (!refreshMc()) {
    console.error(logTag + 'Minecraft 인스턴스를 아직 얻지 못했습니다 — 화면이 열릴 때 다시 확인합니다.')
  }

  // ══════════════════════════════════════════════════════════════════════════
  // 1) 텍스처 · 좌표
  // ══════════════════════════════════════════════════════════════════════════
  var TEX_BASE = 'textures/gui/main_menu/'
  var TEX = {
    bg: TEX_BASE + 'bg_train_village.png',
    sidebar: TEX_BASE + 'sidebar_bronze.png',
    badge: TEX_BASE + 'badge_server.png',
    startN: TEX_BASE + 'btn_start_normal.png',
    startH: TEX_BASE + 'btn_start_hover.png',
    settingsN: TEX_BASE + 'btn_settings_normal.png',
    settingsH: TEX_BASE + 'btn_settings_hover.png',
    quitN: TEX_BASE + 'btn_quit_normal.png',
    quitH: TEX_BASE + 'btn_quit_hover.png'
  }
  // 텍스처 원본 크기 (uv 0..1 전체를 그대로 늘려 그린다 — blit 인자용)
  var SZ_BG = [1920, 1080]
  var SZ_SIDEBAR = [948, 2160]
  var SZ_BADGE = [744, 112]
  var SZ_BTN = [724, 144]

  // FancyMenu 레이아웃의 디자인 숫자 (1920×1080 기준)
  var BTN_DESIGN_Y = [384, 478, 572]     // 게임 시작 · 설정 · 게임 종료
  var BTN_KEY_N = ['startN', 'settingsN', 'quitN']
  var BTN_KEY_H = ['startH', 'settingsH', 'quitH']
  var BTN_IDS = ['start', 'settings', 'quit']
  var FOCUS_COUNT = 4                    // 버튼 3개 + 저작권 문구
  var FOCUS_COPYRIGHT = 3

  // FancyMenu CalculatorPlaceholder: decimal=false → Math.round(식)
  function R(v) { return Math.floor(v + 0.5) }

  function layout(W, H) {
    var k = H / 1080
    var bx = R(k * 34)
    var bw = R(k * 362)
    var bh = R(k * 72)
    var btns = []
    var i
    for (i = 0; i < BTN_DESIGN_Y.length; i++) {
      btns.push({ x: bx, y: R(k * BTN_DESIGN_Y[i]), w: bw, h: bh })
    }
    return {
      sidebar: { x: 0, y: 0, w: R(k * 474), h: H },
      badge: { x: R(W - k * 468), y: R(k * 52), w: R(k * 372), h: R(k * 56) },
      buttons: btns
    }
  }

  function inRect(mx, my, r) {
    return !!r && mx >= r.x && mx < r.x + r.w && my >= r.y && my < r.y + r.h
  }

  // ══════════════════════════════════════════════════════════════════════════
  // 2) 텍스처 ResourceLocation · 그리기 도우미
  // ══════════════════════════════════════════════════════════════════════════
  var RL_CLS = null
  var RL_TRIED = false
  var RL_CACHE = {}

  function rlOf(path) {
    if (RL_CACHE[path] !== undefined) return RL_CACHE[path]
    var rl = null
    try {
      if (!RL_TRIED) {
        RL_TRIED = true
        try { RL_CLS = Java.loadClass('net.minecraft.resources.ResourceLocation') } catch (e0) { RL_CLS = null }
      }
      if (RL_CLS) {
        try { if (typeof RL_CLS.fromNamespaceAndPath === 'function') rl = RL_CLS.fromNamespaceAndPath('kubejs', path) } catch (e1) { rl = null }
        if (!rl) { try { rl = RL_CLS.parse('kubejs:' + path) } catch (e2) { rl = null } }
        if (!rl) { try { rl = RL_CLS.tryParse('kubejs:' + path) } catch (e3) { rl = null } }
      }
    } catch (eAll) { rl = null }
    RL_CACHE[path] = rl
    return rl
  }

  var FILTERED = {}

  // FancyMenu ImageElement 는 부드러운 이미지 셰이더로 그렸다 → 사이드바·배지 텍스처만 선형 필터로 맞춘다.
  // 배경·버튼은 FancyMenu 도 바닐라 blit 그대로라 필터를 건드리지 않는다.
  function smoothTexture(key, path) {
    if (FILTERED[key]) return
    try {
      var tm = mc.getTextureManager()
      var rl = rlOf(path)
      if (!tm || !rl) return
      var tex = tm.getTexture(rl)
      if (!tex) return
      tex.setFilter(true, false)
      FILTERED[key] = true
    } catch (e) { FILTERED[key] = 'fail' }
  }

  var blitFailLogged = false
  function blitFull(g, path, x, y, w, h, tw, th) {
    var ww = Math.round(w), hh = Math.round(h)
    if (!(ww > 0) || !(hh > 0)) return false
    var rl = rlOf(path)
    if (!rl) return false
    try {
      g.blit(rl, Math.round(x), Math.round(y), ww, hh, 0, 0, tw, th, tw, th)
      return true
    } catch (e) {
      if (!blitFailLogged) {
        blitFailLogged = true
        console.error(logTag + '텍스처 blit 실패: ' + e)
      }
      return false
    }
  }

  var DRAW_STR_SIG = 'drawString(net.minecraft.client.gui.Font,java.lang.String,int,int,int,boolean)'
  var DRAW_COMP_SIG = 'drawString(net.minecraft.client.gui.Font,net.minecraft.network.chat.Component,int,int,int,boolean)'

  function drawStr(g, font, text, x, y, color) {
    var s = String(text === undefined || text === null ? '' : text)
    if (!s) return
    var x0 = Math.round(x), y0 = Math.round(y)
    var c = color | 0
    try {
      if (typeof g[DRAW_STR_SIG] === 'function') { g[DRAW_STR_SIG](font, s, x0, y0, c, true); return }
    } catch (e0) {}
    try { g.drawString(font, s, x0, y0, c, true); return } catch (e1) {}
    try { g.drawString(font, s, x0, y0, c) } catch (e2) {}
  }

  function drawComp(g, font, comp, x, y, color) {
    if (!comp) return false
    var x0 = Math.round(x), y0 = Math.round(y)
    var c = color | 0
    try {
      if (typeof g[DRAW_COMP_SIG] === 'function') { g[DRAW_COMP_SIG](font, comp, x0, y0, c, true); return true }
    } catch (e0) {}
    try { g.drawString(font, comp, x0, y0, c, true); return true } catch (e1) {}
    try { g.drawString(font, comp, x0, y0, c); return true } catch (e2) {}
    return false
  }

  function strWidth(font, s) {
    try { return Number(font.width(String(s))) || 0 } catch (e) {}
    try { return Number(font.width(Text.of(String(s)))) || 0 } catch (e2) {}
    return String(s).length * 6
  }

  // ══════════════════════════════════════════════════════════════════════════
  // 3) 바닐라가 그리던 문구 2개 (TitleScreen.render · PlainTextButton)
  // ══════════════════════════════════════════════════════════════════════════
  var I18N_CLS = null
  var I18N_TRIED = false
  function i18n(key, fallback) {
    try {
      if (!I18N_TRIED) {
        I18N_TRIED = true
        try { I18N_CLS = Java.loadClass('net.minecraft.client.resources.language.I18n') } catch (e0) { I18N_CLS = null }
      }
      if (I18N_CLS) return String(I18N_CLS.get(key))
    } catch (e1) {}
    return fallback
  }

  // 바닐라 TitleScreen.render 의 왼쪽 아래 버전 문구
  //   "Minecraft <버전>" + (데모 " Demo" / 비배포 "/<versionType>") + (모드 있음 I18n(menu.modded))
  var SC_CLS = null
  var SC_TRIED = false
  function versionString() {
    var name = ''
    try {
      if (!SC_TRIED) {
        SC_TRIED = true
        try { SC_CLS = Java.loadClass('net.minecraft.SharedConstants') } catch (eSc) { SC_CLS = null }
      }
      if (SC_CLS) name = String(SC_CLS.getCurrentVersion().getName())
    } catch (e0) { name = '' }
    var s = 'Minecraft ' + (name || '1.21.1')
    var demo = false
    try { demo = !!mc.isDemo() } catch (e1) { demo = false }
    if (demo) {
      s = s + ' Demo'
    } else {
      var vt = 'release'
      try { vt = String(mc.getVersionType()) } catch (e2) { vt = 'release' }
      if (vt.toLowerCase() !== 'release') s = s + '/' + vt
    }
    try {
      if (McMinecraft && typeof McMinecraft.checkModStatus === 'function') {
        var stat = McMinecraft.checkModStatus()
        if (stat && typeof stat.shouldReportAsModified === 'function' && stat.shouldReportAsModified()) {
          s = s + i18n('menu.modded', ' (Modded)')
        }
      }
    } catch (e3) {}
    return s
  }

  // 바닐라 TitleScreen 의 저작권 PlainTextButton (title.credits) — 오른쪽 아래, 누르면 CreditsAndAttributionScreen
  var CREDIT_CACHE = null
  function copyrightInfo() {
    if (CREDIT_CACHE) return CREDIT_CACHE
    var str = i18n('title.credits', 'Copyright Mojang AB. Do not distribute!')
    var normal = null
    var under = null
    try {
      if (typeof Text !== 'undefined' && Text && typeof Text.translatable === 'function') {
        normal = Text.translatable('title.credits')
        try {
          var StyleCls = Java.loadClass('net.minecraft.network.chat.Style')
          under = normal.copy().withStyle(StyleCls.EMPTY.withUnderlined(true))
        } catch (eUnder) { under = null }
      }
    } catch (e0) { normal = null }
    if (!normal) {
      try { if (typeof Text !== 'undefined' && Text && typeof Text.of === 'function') normal = Text.of(str) } catch (e1) { normal = null }
    }
    CREDIT_CACHE = { str: str, normal: normal, under: under }
    return CREDIT_CACHE
  }

  // PlainTextButton 의 젤 경계: x = W - 글자폭 - 2, y = H - 10, w = 글자폭, h = 10
  function copyrightRect(W, H, font) {
    var ci = copyrightInfo()
    var tw = strWidth(font, ci.str)
    return { x: W - tw - 2, y: H - 10, w: tw, h: 10 }
  }

  // ══════════════════════════════════════════════════════════════════════════
  // 4) 버튼 동작 (예전 FancyMenu 액션 그대로)
  // ══════════════════════════════════════════════════════════════════════════
  var JOIN_HOST = 'raks.kro.kr'
  var JOIN_PORT = 25565

  var logged = {}
  function logOnce(key, e) {
    if (logged[key]) return
    logged[key] = true
    try { console.error(logTag + key + ' 실패: ' + e) } catch (e2) {}
  }

  function playClick() {
    try { var ra = (typeof global !== 'undefined' && global) ? global.RaksAudio : null; if (ra && ra.cli && typeof ra.cli.playUi === 'function') return ra.cli.playUi('UI_BUTTON_CLICK', 1.0) } catch (eRa) {}   // 🔊 18번: UI 배율
    try {
      var SE = Java.loadClass('net.minecraft.sounds.SoundEvents')
      var SSI = Java.loadClass('net.minecraft.client.resources.sounds.SimpleSoundInstance')
      var sm = mc.getSoundManager()
      var snd = null
      try { snd = SSI.forUI(SE.UI_BUTTON_CLICK, 1.0) } catch (eA) {
        snd = SSI['forUI(net.minecraft.core.Holder,float)'](SE.UI_BUTTON_CLICK, 1.0)
      }
      sm.play(snd)
    } catch (e) { logOnce('클릭 소리', e) }
  }

  // FancyMenu JoinServerAction(joinserver) 과 같은 순서:
  //   주소 정리(공백 제거·:포트 분리) → ServerList 에서 같은 ip 찾고, 없으면 추가·저장
  //   → ConnectScreen.startConnecting(지금 화면, Minecraft, ServerAddress, ServerData, false, null)
  function joinServer(parent) {
    try {
      var cleaned = String(JOIN_HOST).split(' ').join('')
      var host = cleaned
      var port = JOIN_PORT
      var ci = cleaned.indexOf(':')
      if (ci >= 0) {
        var pstr = cleaned.substring(ci + 1)
        if (pstr.length > 0 && /^[0-9]+$/.test(pstr)) {
          host = cleaned.substring(0, ci)
          port = parseInt(pstr, 10)
        }
      }
      var ServerList = Java.loadClass('net.minecraft.client.multiplayer.ServerList')
      var ServerData = Java.loadClass('net.minecraft.client.multiplayer.ServerData')
      var SDType = Java.loadClass('net.minecraft.client.multiplayer.ServerData$Type')
      var ServerAddress = Java.loadClass('net.minecraft.client.multiplayer.resolver.ServerAddress')
      var ConnectScreen = Java.loadClass('net.minecraft.client.gui.screens.ConnectScreen')

      var list = new ServerList(mc)
      try { list.load() } catch (eLoad) {}
      var sd = null
      var n = 0
      try { n = Number(list.size()) || 0 } catch (eSize) { n = 0 }
      var i
      for (i = 0; i < n; i++) {
        try {
          var one = list.get(i)
          if (one && String(one.ip) === cleaned) { sd = one; break }
        } catch (eGet) {}
      }
      if (!sd) {
        sd = new ServerData(cleaned, cleaned, SDType.OTHER)
        try { list.add(sd, false) } catch (eAdd) {}
        try { list.save() } catch (eSave) {}
      }
      var addr = new ServerAddress(host, port)
      ConnectScreen.startConnecting(parent, mc, addr, sd, false, null)
    } catch (e) { logOnce('서버 접속', e) }
  }

  // FancyMenu OpenScreenAction(opengui = options_screen): new OptionsScreen(지금 화면, mc.options)
  function openSettings(parent) {
    try {
      var OptionsScreen = Java.loadClass('net.minecraft.client.gui.screens.options.OptionsScreen')
      var scr = new OptionsScreen(parent, mc.options)
      mc.setScreen(scr)
    } catch (e) { logOnce('설정 화면', e) }
  }

  // FancyMenu QuitGameAction(quitgame): Minecraft.stop()
  function quitGame() {
    try { mc.stop() } catch (e) { logOnce('게임 종료', e) }
  }

  // 바닐라 TitleScreen 저작권 PlainTextButton 의 onPress: new CreditsAndAttributionScreen(지금 화면)
  function openCopyright(parent) {
    try {
      var C = Java.loadClass('net.minecraft.client.gui.screens.CreditsAndAttributionScreen')
      mc.setScreen(new C(parent))
    } catch (e) { logOnce('저작권 화면', e) }
  }

  // ══════════════════════════════════════════════════════════════════════════
  // 5) 화면 상태 (포커스 · 누름)
  // ══════════════════════════════════════════════════════════════════════════
  var focusIdx = -1
  var pressedIdx = -1

  function hitIndex(scr, mx, my) {
    var W = Number(scr.width) || 0
    var H = Number(scr.height) || 0
    if (!(W > 0) || !(H > 0)) return -1
    var L = layout(W, H)
    var i
    for (i = 0; i < L.buttons.length; i++) {
      if (inRect(mx, my, L.buttons[i])) return i
    }
    var f = null
    try { f = scr.font } catch (e0) { f = null }
    if (!f) { try { f = mc ? mc.font : null } catch (eF0) { f = null } }
    if (f) {
      if (inRect(mx, my, copyrightRect(W, H, f))) return FOCUS_COPYRIGHT
    }
    return -1
  }

  function activate(scr, idx) {
    if (idx === 0) { joinServer(scr); return }
    if (idx === 1) { openSettings(scr); return }
    if (idx === 2) { quitGame(); return }
    if (idx === FOCUS_COPYRIGHT) { openCopyright(scr); return }
  }

  function activateFocused(scr) {
    if (focusIdx < 0) return false
    var idx = focusIdx
    playClick()
    activate(scr, idx)
    return true
  }

  // ══════════════════════════════════════════════════════════════════════════
  // 6) 커스텀 Screen (JavaAdapter) — 바닐라 TitleScreen 대신 열린다
  // ══════════════════════════════════════════════════════════════════════════
  var menuScreen = null

  // 예전에는 바닐라 TitleScreen 이 실제로 열려 init() 이 불렸고, 그때 Iris(MixinTitleScreen)가
  // 셰이더 파이프라인을 미리 준비했다(Iris.onLoadingComplete). TitleScreen 을 만들지 않으니
  // 그 한 가지 준비만 여기서 그대로 해 준다 — Iris 가 없으면 조용히 넘어간다.
  var irisTried = false
  function irisPrewarm() {
    if (irisTried) return
    irisTried = true
    try {
      var IrisCls = Java.loadClass('net.irisshaders.iris.Iris')
      if (IrisCls && typeof IrisCls.onLoadingComplete === 'function') IrisCls.onLoadingComplete()
    } catch (eIris) {}
  }

  function buildScreen() {
    var impl = {
      init: function () {
        // 화면이 열리거나 창 크기가 바뀔 때마다 불린다 — 상태만 초기화한다 (바닐라 위젯은 만들지 않는다)
        focusIdx = -1
        pressedIdx = -1
        irisPrewarm()
      },

      renderBackground: function (g, mx, my, partialTick) {
        // 우리 렌더가 배경을 직접 그린다 — 바닐라 흙/파노라마 배경은 끈다
      },

      render: function (g, mx, my, partialTick) {
        try {
          var W = Number(this.width) || 0
          var H = Number(this.height) || 0
          if (!(W > 0) || !(H > 0)) return
          var font = null
          try { font = this.font } catch (eF) { font = null }
          if (!font) { try { font = mc ? mc.font : null } catch (eF2) { font = null } }
          var L = layout(W, H)

          // 1) 배경 — 화면 꽉 (FancyMenu ImageMenuBackground.renderFullScreen 과 같은 blit)
          blitFull(g, TEX.bg, 0, 0, W, H, SZ_BG[0], SZ_BG[1])

          // 2) 사이드바 — 부드러운 축소 (FancyMenu ImageElement 는 smooth 이미지 렌더)
          smoothTexture('sidebar', TEX.sidebar)
          blitFull(g, TEX.sidebar, L.sidebar.x, L.sidebar.y, L.sidebar.w, L.sidebar.h, SZ_SIDEBAR[0], SZ_SIDEBAR[1])

          // 3) 버튼 3개 — 마우스가 위에 있거나 키보드 포커스면 hover 텍스처
          var i
          for (i = 0; i < L.buttons.length; i++) {
            var r = L.buttons[i]
            var hot = (focusIdx === i) || inRect(mx, my, r)
            var path = hot ? TEX[BTN_KEY_H[i]] : TEX[BTN_KEY_N[i]]
            blitFull(g, path, r.x, r.y, r.w, r.h, SZ_BTN[0], SZ_BTN[1])
          }

          // 4) 배지 (오른쪽 위) — 부드러운 축소
          smoothTexture('badge', TEX.badge)
          blitFull(g, TEX.badge, L.badge.x, L.badge.y, L.badge.w, L.badge.h, SZ_BADGE[0], SZ_BADGE[1])

          // 5) 저작권 문구 (오른쪽 아래) — 바닐라 PlainTextButton 과 같다: 올리거나 포커스면 밑줄
          if (font) {
            var cr = copyrightRect(W, H, font)
            var cHot = (focusIdx === FOCUS_COPYRIGHT) || inRect(mx, my, cr)
            var ci = copyrightInfo()
            var drawn = false
            if (cHot && ci.under) drawn = drawComp(g, font, ci.under, cr.x, cr.y, -1)
            if (!cHot && ci.normal) drawn = drawComp(g, font, ci.normal, cr.x, cr.y, -1)
            if (!drawn) {
              drawStr(g, font, ci.str, cr.x, cr.y, -1)
              if (cHot) {
                try { g.fill(cr.x, cr.y + 9, cr.x + cr.w, cr.y + 10, -1 | 0) } catch (eU) {}
              }
            }
          }

          // 6) 버전 문구 (왼쪽 아래) — 바닐라 TitleScreen.render 와 같은 자리·색·그림자
          if (font) {
            drawStr(g, font, versionString(), 2, H - 10, -1)
          }
        } catch (e) { logOnce('화면 그리기', e) }
      },

      mouseClicked: function (mx, my, button) {
        try {
          if (button !== 0) return false
          var idx = hitIndex(this, mx, my)
          if (idx < 0) return false
          pressedIdx = idx
          return true
        } catch (e) { return false }
      },

      mouseReleased: function (mx, my, button) {
        try {
          if (button !== 0) return false
          var idx = pressedIdx
          pressedIdx = -1
          if (idx < 0) return false
          if (hitIndex(this, mx, my) === idx) {
            playClick()
            activate(this, idx)
          }
          return true
        } catch (e) { return false }
      },

      keyPressed: function (keyCode, scanCode, modifiers) {
        try {
          if (keyCode === 256) return false                      // ESC: 닫히지 않는다 (TitleScreen 과 같음)
          if (keyCode === 258) {                                // Tab / Shift+Tab — 포커스 이동
            var shift = (Number(modifiers) & 1) !== 0
            if (focusIdx < 0) focusIdx = shift ? FOCUS_COUNT - 1 : 0
            else focusIdx = (focusIdx + (shift ? FOCUS_COUNT - 1 : 1)) % FOCUS_COUNT
            return true
          }
          if (keyCode === 257 || keyCode === 335 || keyCode === 32) {   // Enter · numpad Enter · Space
            if (focusIdx >= 0) { activateFocused(this); return true }
            return false
          }
        } catch (e) {}
        return false
      },

      mouseScrolled: function (mx, my, scrollX, scrollY) { return false },

      isPauseScreen: function () { return false },
      shouldCloseOnEsc: function () { return false },

      removed: function () {
        focusIdx = -1
        pressedIdx = -1
      }
    }
    var title = null
    try { title = Text.of('Raks Create') } catch (eT) { title = null }
    return new JavaAdapter(McScreen, impl, title)
  }

  function getMenuScreen() {
    if (!menuScreen) menuScreen = buildScreen()
    return menuScreen
  }

  // ══════════════════════════════════════════════════════════════════════════
  // 7) 바닐라 TitleScreen 이 열리려 하면 우리 화면으로 바꿔 끼운다 (+ 틱 안전망)
  // ══════════════════════════════════════════════════════════════════════════
  var TITLE_SCREEN_CLASS = 'net.minecraft.client.gui.screens.TitleScreen'

  // 바닐라 TitleScreen 인지 판정한다.
  //  · getClass() 를 쓰면 안 된다 — KubeJS Rhino 의 Java 객체에는 getClass 가 없어(2101.2.7 확인)
  //    TypeError 로 빠지고, try/catch 가 삼키면 항상 false 가 되어 화면이 영영 안 바뀐다.
  //  · 1순위: Java.loadClass('...TitleScreen') 클래스와 instanceof (하위 클래스 포함)
  //  · 2순위: Java 객체의 Object.toString() 은 "net.minecraft.client.gui.screens.TitleScreen@<hash>" 이므로
  //           정확히 그 접두어일 때만 true (다른 모드·우리 커스텀 화면·KubeJSErrorScreen 은 걸리지 않는다)
  function isVanillaTitleScreen(s) {
    if (!s) return false
    if (McTitleScreen) {
      try { if (s instanceof McTitleScreen) return true } catch (e0) {}
    }
    var str = ''
    try { str = String(s) } catch (e1) { str = '' }
    if (!str) return false
    if (str === TITLE_SCREEN_CLASS) return true
    if (str.indexOf(TITLE_SCREEN_CLASS + '@') === 0) return true
    if (str.indexOf('class ' + TITLE_SCREEN_CLASS) === 0) return true
    return false
  }

  var replacedOnce = false
  function noteReplaced(how) {
    if (replacedOnce) return
    replacedOnce = true
    console.info(logTag + '바닐라 TitleScreen → 커스텀 메인 화면으로 교체했습니다 (' + how + ').')
  }

  function onOpening(event) {
    try {
      refreshMc()
      var ns = null
      try { ns = event.getNewScreen() } catch (eG) { ns = null }
      if (!ns) { try { ns = event.getScreen() } catch (eS) { ns = null } }
      if (!isVanillaTitleScreen(ns)) return
      var scr = getMenuScreen()
      if (!scr) return
      event.setNewScreen(scr)
      noteReplaced('ScreenEvent$Opening')
    } catch (e) { logOnce('TitleScreen 대체', e) }
  }

  // 안전망 — ScreenEvent$Opening 을 놓쳤거나(스크립트 로드 타이밍·다른 모드가 먼저 가로챈 경우),
  // 재접속·ESC→타이틀 나가기·설정 화면에서 돌아오기 등으로 mc.screen 이 바닐라 TitleScreen 인 채
  // 남아 있으면 다음 틱(렌더 전)에 곧바로 우리 화면으로 바꾼다.
  //  · KubeJS ClientEvents.tick 은 mc.level != null && mc.player != null 일 때만 불린다
  //    (KubeJS MinecraftClientMixin.kjs$postTickClient 바이트코드 확인) → 타이틀 화면에서는 한 번도 안 온다.
  //  · NeoForge ClientTickEvent$Pre 는 타이틀 화면을 포함해 매 틱 온다.
  function onClientTick(event) {
    try {
      var m = refreshMc()
      if (!m) return
      var cur = null
      try { cur = m.screen } catch (e0) { cur = null }
      if (!isVanillaTitleScreen(cur)) return
      var scr = getMenuScreen()
      if (!scr) return
      m.setScreen(scr)
      noteReplaced('틱 안전망')
    } catch (e) { logOnce('틱 안전망', e) }
  }

  try {
    NativeEvents.onEvent('net.neoforged.neoforge.client.event.ScreenEvent$Opening', onOpening)
    console.info(logTag + '준비 완료 — FancyMenu 없이 KubeJS 메인 화면(배경·사이드바·버튼 3개·배지·버전/저작권 문구)을 띄웁니다.')
  } catch (eReg) {
    console.error(logTag + 'ScreenEvent$Opening 등록 실패: ' + eReg)
  }
  try {
    NativeEvents.onEvent('net.neoforged.neoforge.client.event.ClientTickEvent$Pre', onClientTick)
  } catch (eRegTick) {
    console.error(logTag + 'ClientTickEvent$Pre 안전망 등록 실패: ' + eRegTick)
  }
})()
