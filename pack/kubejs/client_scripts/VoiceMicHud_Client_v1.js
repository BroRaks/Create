// kubejs/client_scripts/VoiceMicHud_Client_v1.js
// 🎙 마이크 상태 아이콘(음소거 UI) — 오른쪽 아래 · 생활 월드 돈 UI 바로 위 (v1 · 2026-12-24)
//
//   형락님: "마이크 음소거 UI 위치 이동 → 오른쪽 아래 (생활 월드 돈 UI 위쪽)"
//
// ── 왜 직접 그리나 ──────────────────────────────────────────────
//   · PlasmoVoice 2.2.1 의 마이크 활성화 아이콘(HudIconRenderer)은 client.toml [overlay]
//     activation_icon_position enum 하나로만 자리를 정한다 — X/Y 오프셋 설정이 없다.
//       BOTTOM_CENTER(현재) · BOTTOM_RIGHT = (화면폭−32, 화면높이−32) 고정 16×16.
//     BOTTOM_RIGHT 는 우하단 돈 HUD(오른쪽 8 · 아래 8 · 높이 20)와 12px 겹친다.
//   · 그래서 모드 아이콘은 show_activation_icon = false 로 끄고,
//     이 스크립트가 같은 아이콘 텍스처(plasmovoice:textures/icons/*.png)로 같은 상태 규칙을
//     그대로 따라 그리되, 위치만 「오른쪽 여백 8 · 돈 UI 위 6px 간격」으로 옮겨 그린다.
//       x = 화면폭 − 8 − 16
//       y = 화면높이 − 8(바닥 여백) − 20(돈 UI 높이) − 6(간격) − 16(아이콘) = 화면높이 − 50
//   · 모드 아이콘과 같은 표시 조건: 서버 접속 + UDP 연결 + 플레이어 있음 + F1 아님.
//   · 모드 아이콘과 같은 상태 순서:
//       연결 시간초과 → microphone_disconnected
//       보이스 끔     → speaker_disabled
//       서버 뮤트     → microphone_muted
//       마이크 끔(N)  → microphone_disabled
//       말하는 중     → microphone
//   · 이미 설치한 유저의 client.toml 에는 show_activation_icon = true 가 남아 있다.
//     처음 한 번만 false 로 바꿔 저장하고 기록 파일(.raks-voice-micpos-v1.txt)을 남긴다.
//     기록이 있는 뒤 사용자가 모드 음성 설정에서 직접 다시 켜면(show_activation_icon = true)
//     이 스크립트는 손대지 않고 모드 아이콘에 맡긴다(중복 표시 없음).
//   · pack/config/plasmovoice/client.toml 기본값도 show_activation_icon = false 로 맞춰 두었다.
//
//   Rhino 규칙: var 만 · 화살표 함수/템플릿 금지 · 8자리 색은 |0 · global 새 키 대입 금지.
(function () {
  var TAG = '[마이크HUD] '
  var MARKER_NAME = '.raks-voice-micpos-v1.txt'
  var POST_EVENT = 'net.neoforged.neoforge.client.event.RenderGuiEvent$Post'

  var ModClient = null
  try { ModClient = Java.loadClass('su.plo.voice.client.ModVoiceClient') } catch (e0) {
    console.warn(TAG + 'PlasmoVoice 클래스를 찾지 못했습니다: ' + e0)
    return
  }
  var ResourceLocationCls = null
  try { ResourceLocationCls = Java.loadClass('net.minecraft.resources.ResourceLocation') } catch (eRL) { ResourceLocationCls = null }

  var mc = null
  try { mc = Java.loadClass('net.minecraft.client.Minecraft').getInstance() } catch (eMc) { mc = null }
  if (!mc) { console.warn(TAG + 'Minecraft 인스턴스를 얻지 못했습니다.'); return }
  // HUD 편집 모드 공통 모듈(2026-12-30) — 없으면 100% 기존 동작
  var HudEditApi = (typeof global !== 'undefined' && global && global.HudEdit) ? global.HudEdit : null

  // ── 배치 (GUI 픽셀) — MoneyHud_Client_v1.js 와 같은 값 ──────────────
  var ICON = 16
  var RIGHT_MARGIN = 8
  var BOTTOM_MARGIN = 8
  var MONEY_H = 20       // MoneyHud_Client_v1.js H
  var GAP = 6            // 돈 UI 위 6px 간격
  var Y_ABOVE = BOTTOM_MARGIN + MONEY_H + GAP   // 34 → 아이콘 상단 = h − 34 − 16 = h − 50

  var ICON_TEX = {
    active: 'plasmovoice:textures/icons/microphone.png',
    muted: 'plasmovoice:textures/icons/microphone_muted.png',
    disabled: 'plasmovoice:textures/icons/microphone_disabled.png',
    disconnected: 'plasmovoice:textures/icons/microphone_disconnected.png',
    speakerOff: 'plasmovoice:textures/icons/speaker_disabled.png'
  }
  var RL_CACHE = {}

  function rlOf(key) {
    if (RL_CACHE[key]) return RL_CACHE[key]
    var path = ICON_TEX[key]
    if (!path || !ResourceLocationCls) return null
    var rl = null
    try { rl = ResourceLocationCls.parse(path) } catch (e1) {}
    if (!rl) {
      try { rl = ResourceLocationCls.fromNamespaceAndPath('plasmovoice', 'textures/icons/' + path.substring(path.lastIndexOf('/') + 1)) } catch (e2) {}
    }
    if (rl) RL_CACHE[key] = rl
    return rl
  }

  var warned = {}
  function warnOnce(key, err) {
    if (warned[key]) return
    warned[key] = true
    try { console.warn(TAG + key + ' — ' + err) } catch (e) {}
  }

  // ── 기록 파일 도우미 (VoiceOverlay_Client_v1.js 와 같은 방식) ──────────
  function markerOf(folder) {
    if (folder == null) return null
    try {
      var path = folder.toPath()
      if (path == null) return null
      var resolved = path.resolve(MARKER_NAME)
      if (resolved == null) return null
      return resolved.toFile()
    } catch (e) { return null }
  }
  function createMarker(folder, marker) {
    try {
      if (!folder.exists()) folder.mkdirs()
      if (!marker.exists()) marker.createNewFile()
      return !!marker.exists()
    } catch (e) { return false }
  }

  // ── 상태 ─────────────────────────────────────────────────────────
  var hijackDone = false   // 모드 아이콘 끄기+기록 완료
  var hijacked = false     // 기록 파일이 있어 이 스크립트가 아이콘을 대신 그리는 상태
  var ticks = 0
  var saveFails = 0
  var nextTryTick = 0
  var warnedWait = false

  function tryHijack() {
    var inst = ModClient.INSTANCE
    if (inst == null) return false
    var folder = null
    try { folder = inst.getConfigFolder() } catch (eF) { folder = null }
    if (folder == null) return false
    var marker = markerOf(folder)
    if (marker == null) return false
    var exists = false
    try { if (folder.exists()) exists = !!marker.exists() } catch (eEx) { return false }
    if (exists) { hijacked = true; hijackDone = true; return true }

    var config = null
    try { config = inst.getConfig() } catch (eC) { config = null }
    if (config == null) return false
    var cfgFile = null
    try { cfgFile = config.getConfigFile() } catch (eCF) { cfgFile = null }
    if (cfgFile == null) return false
    var overlay = null
    try { overlay = config.getOverlay() } catch (eO) { overlay = null }
    if (overlay == null) return false
    var entry = null
    try { entry = overlay.getShowActivationIcon() } catch (eE) { entry = null }
    if (entry == null) return false
    var cur = null
    try { cur = entry.value() } catch (eV) { cur = null }
    if (cur === null || cur === undefined) return false

    if (cur === false) {
      // 새 설치(팩 기본값 false) — 기록만 남기고 이 스크립트가 그린다
      if (createMarker(folder, marker)) {
        hijacked = true
        hijackDone = true
        console.info(TAG + '마이크 아이콘 — 모드 아이콘 꺼짐 확인 · 기록 남김 (' + MARKER_NAME + ')')
        return true
      }
      saveFails += 1
      nextTryTick = ticks + 100 * saveFails
      return false
    }

    // 켜져 있었으면 끄고 저장 (실패하면 되돌리고 재시도)
    try { entry.set(false) } catch (eSet) {}
    var nowVal = null
    try { nowVal = entry.value() } catch (eV2) { nowVal = null }
    if (nowVal !== false) {
      saveFails += 1
      nextTryTick = ticks + 100 * saveFails
      return false
    }
    try {
      config.save(false)
    } catch (eSave) {
      try { entry.set(true) } catch (eRes) {}
      saveFails += 1
      nextTryTick = ticks + 100 * saveFails
      if (saveFails <= 5) console.warn(TAG + 'client.toml 저장 실패(' + saveFails + '/5): ' + eSave)
      return false
    }
    createMarker(folder, marker)
    hijacked = true
    hijackDone = true
    console.info(TAG + '마이크 아이콘 — 모드 내장 아이콘을 끄고(show_activation_icon=false) 오른쪽 아래 커스텀 HUD 로 옮겼습니다')
    return true
  }

  // ── 아이콘 상태 판정 ──────────────────────────────────────────────
  //   반환: 'disconnected' | 'speakerOff' | 'muted' | 'disabled' | 'active' | '' (표시 안 함)
  function iconStateNow(inst, config) {
    var serverInfo = null
    try { serverInfo = inst.getServerInfo() } catch (e0) { return '' }
    if (!serverInfo || !serverInfo.isPresent()) return ''
    var udpMgr = null
    try { udpMgr = inst.getUdpClientManager() } catch (e1) { return '' }
    if (!udpMgr) return ''
    var udpOpt = null
    try { udpOpt = udpMgr.getClient() } catch (e2) { return '' }
    if (!udpOpt || !udpOpt.isPresent()) return ''
    var udp = null
    try { udp = udpOpt.get() } catch (e3) { return '' }
    if (!udp) return ''
    try { if (udp.isTimedOut()) return 'disconnected' } catch (e4) {}

    var voice = null
    try { voice = config.getVoice() } catch (e5) { voice = null }
    if (voice) {
      var dis = null
      try { dis = voice.getDisabled().value() } catch (e6) { dis = null }
      if (dis === true) return 'speakerOff'
    }
    var capture = null
    try { capture = inst.getAudioCapture() } catch (e7) { capture = null }
    if (capture) {
      var sm = false
      try { sm = !!capture.isServerMuted() } catch (e8) { sm = false }
      if (sm) return 'muted'
    }
    if (voice) {
      var md = null
      try { md = voice.getMicrophoneDisabled().value() } catch (e9) { md = null }
      if (md === true) return 'disabled'
    }
    // 말하는 중 — 활성화 목록 중 하나라도 isActive() 면 microphone 아이콘
    try {
      var mgr = inst.getActivationManager()
      if (mgr) {
        var list = mgr.getActivations()
        if (list && !list.isEmpty()) {
          var i
          for (i = list.size() - 1; i >= 0; i--) {
            var act = list.get(i)
            if (act && typeof act.isActive === 'function' && act.isActive()) return 'active'
          }
        }
      }
    } catch (e10) {}
    return ''
  }

  // ── 그리기 ────────────────────────────────────────────────────────
  function evGui(e) {
    try { if (e && typeof e.getGuiGraphics === 'function') return e.getGuiGraphics() } catch (x) {}
    try { if (e && e.guiGraphics) return e.guiGraphics } catch (x2) {}
    return null
  }
  function drawIcon(g, key, x, y) {
    var rl = rlOf(key)
    if (!rl) return false
    try {
      g.blit(rl, Math.round(x), Math.round(y), ICON, ICON, 0, 0, ICON, ICON, ICON, ICON)
      return true
    } catch (e1) {}
    try {
      g.blit(rl, Math.round(x), Math.round(y), Math.round(x) + ICON, Math.round(y) + ICON, 0, 0, ICON, ICON, ICON, ICON)
      return true
    } catch (e2) {}
    return false
  }

  // ── 프레임 최적화(2026-12-31) — PlasmoVoice 상태 폴링(자바 호출 ~20회/프레임)을 100ms TTL 로 묶는다 ──
  //   아이콘 상태·모드 아이콘 설정은 100ms 안에 한 번만 다시 읽는다(아이콘 표시 지연 ≤ 0.1초).
  var STATE_TTL_MS = 100
  var stateCache = { ok: false, at: 0, inst: null, config: null, skip: false, st: '' }
  function pollStateCached(inst) {
    var now = Date.now()
    var c = stateCache
    var age = now - c.at
    if (c.ok && c.inst === inst && age >= 0 && age < STATE_TTL_MS) return c
    c.ok = true
    c.at = now
    c.inst = inst
    c.config = null
    c.skip = false
    c.st = ''
    try { c.config = inst.getConfig() } catch (eC) { c.config = null }
    if (c.config == null) return c
    // 사용자가 모드 음성 설정에서 직접 다시 켠 경우 → 모드 아이콘에 맡긴다
    try {
      var ov = c.config.getOverlay()
      if (ov) {
        var entry = ov.getShowActivationIcon()
        if (entry && entry.value() === true) { c.skip = true; return c }
      }
    } catch (eO) {}
    c.st = iconStateNow(inst, c.config)
    return c
  }

  function onRender(event) {
    if (!hijacked) return
    if (!mc || !mc.player) return
    try { if (mc.options && mc.options.hideGui) return } catch (eH) {}
    var inst = ModClient.INSTANCE
    if (inst == null) return
    var cs = pollStateCached(inst)
    if (cs.skip) return
    if (cs.config == null) return
    var st = cs.st
    if (!st) return
    var g = evGui(event)
    if (!g) return
    var sw = 0, sh = 0
    try {
      var win = mc.getWindow()
      if (win) { sw = Number(win.getGuiScaledWidth()); sh = Number(win.getGuiScaledHeight()) }
    } catch (eW) {}
    if (!(sw > 0)) sw = 480
    if (!(sh > 0)) sh = 270
    var x = sw - RIGHT_MARGIN - ICON
    var y = sh - Y_ABOVE - ICON
    if (y < 0) y = 0
    // HUD 편집(2026-12-30) — 숨김·오프셋·배율. 기본값이면 pose 변환 없음(0px 동일)
    var heOff = null
    if (HudEditApi && typeof HudEditApi.getOffset === 'function') {
      heOff = HudEditApi.getOffset('voice_mic', sw, sh)
      if (heOff && heOff.hidden) return
    }
    var hePose = false
    if (heOff && heOff.active && HudEditApi && typeof HudEditApi.beginPose === 'function') {
      hePose = !!HudEditApi.beginPose(g, 'voice_mic', x, y, ICON, ICON)
    }
    try { drawIcon(g, st, x, y) } finally {
      if (hePose && HudEditApi && typeof HudEditApi.endPose === 'function') { try { HudEditApi.endPose(g) } catch (eHeP) {} }
    }
  }

  function registerRender() {
    try {
      if (typeof NativeEvents !== 'undefined' && NativeEvents && typeof NativeEvents.onEvent === 'function') {
        NativeEvents.onEvent('LOW', POST_EVENT, function (event) {
          try { onRender(event) } catch (e) { warnOnce('render', e) }
        })
        return true
      }
    } catch (e1) {
      try {
        NativeEvents.onEvent(POST_EVENT, function (event) {
          try { onRender(event) } catch (e) { warnOnce('render', e) }
        })
        return true
      } catch (e2) { warnOnce('reg', e2) }
    }
    return false
  }
  registerRender()

  try {
    if (typeof ClientEvents !== 'undefined' && ClientEvents && typeof ClientEvents.tick === 'function') {
      ClientEvents.tick(function () {
        if (hijackDone) return
        ticks += 1
        if (ticks % 20 !== 1) return
        if (ticks < nextTryTick) return
        if (saveFails >= 5) return
        if (ticks > 12000) { hijackDone = true; return }
        try {
          tryHijack()
        } catch (e) { warnOnce('tick', e) }
        if (!hijackDone && !warnedWait && ticks >= 600) {
          warnedWait = true
          console.warn(TAG + 'PlasmoVoice 설정을 아직 못 찾았습니다. 계속 다시 시도합니다.')
        }
      })
    }
  } catch (eTick) {}

  // QA·다른 스크립트가 읽을 수 있는 참조 (새 global 키 없이 기존 클래스 정적 필드만 추가)
  try {
    ModClient.cli = {
      ICON: ICON, RIGHT_MARGIN: RIGHT_MARGIN, BOTTOM_MARGIN: BOTTOM_MARGIN, MONEY_H: MONEY_H, GAP: GAP,
      iconPos: function (w, h) { return { x: w - RIGHT_MARGIN - ICON, y: h - Y_ABOVE - ICON } },
      iconStateNow: iconStateNow,
      isHijacked: function () { return hijacked },
      ICON_TEX: ICON_TEX
    }
  } catch (eCli) {}

  // HUD 편집 등록(2026-12-30) — 기본 자리: 오른쪽 8px · 돈 HUD 위 6px · 16×16
  try {
    if (HudEditApi && typeof HudEditApi.register === 'function') {
      HudEditApi.register('voice_mic', {
        label: '마이크 상태',
        bounds: function (w, h) { return { x: w - RIGHT_MARGIN - ICON, y: h - Y_ABOVE - ICON, w: ICON, h: ICON } }
      })
    }
  } catch (eHeReg) {}

  console.info(TAG + '클라 v1 준비 완료 — 마이크 음소거 UI 를 오른쪽 아래(돈 HUD 바로 위 6px)로 이동')
})()
