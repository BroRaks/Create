// kubejs/client_scripts/MinimapPosition_Client_v1.js
// v2 (2026-12-29) — 형락님: "미니맵도 오른쪽위로 위치바꾸고 보이스 오버레이 좌측상단으로 바꾸고" (12-26)
//                   "미니맵 확대 키는 X야" → "생활월드에서만" → "지금 z눌러야작동해" → "모험은 키할당하지말고" (12-29)
//
// 무엇을 하나
//   1) Xaero's Minimap HUD 모듈 위치를 우측 상단으로 한 번만 옮긴다.
//      · Xaero 내장 프리셋 TOP_RIGHT 와 같은 값이다 (xaerominimap 26.6.0 jar 바이트코드 확인):
//        x=0, y=0, centered=false, fromRight=true, fromBottom=false, flippedHor=false, flippedVer=false
//        (BuiltInHudPresets.TOP_RIGHT → ModulePreset.setPlacement(0,0,false,true,false,false,false),
//         ModuleTransform 의 public 필드 x/y/centered/fromRight/fromBottom/flippedHor/flippedVer)
//      · config/.raks-minimap-pos-v2.txt 기록 파일이 없을 때만 적용하고, 적용하면 기록을 남긴다.
//        그 뒤 유저가 설정 화면에서 직접 옮긴 위치는 덮지 않는다 (VoiceOverlay 와 같은 방식).
//      · 위치는 HudModule.getConfirmedTransform() 에 직접 넣고 ModSettings.saveSettings() 로 저장한다.
//   2) 미니맵 확대(gui.xaero_enlarge_map) 키 — 차원에 따라 동적으로 바꾼다 (v2).
//      · 생활 월드(오버월드·네더·엔더 등 모험/보스가 아닌 모든 차원): key.keyboard.x 로 강제 지정.
//        → 기존 유저는 options.txt 가 보존되어 Z 로 남아 있을 수 있으니(first join) X 로 교정한다.
//      · 모험(kubejs:rrpg) · 보스(kubejs:rrpg_boss) 월드: key.keyboard.unknown 으로 키 할당 해제.
//        → 차원 판별은 MenuCore.isAdventureDim · Life_Client_v19 의 dimIdNow 기준과 같다.
//      · key.wi_zoom.zoom(Z 줌)은 건드리지 않는다.
//      · 매 틱 덮어쓰지 않는다 — 최초 진입 · 차원 변경 · 설정(키 설정) 화면을 닫은 때만 확인하고,
//        이미 원하는 키면 아무것도 하지 않는다(options.txt 저장도 키가 바뀐 때만).
//      · Xaero 26.6.0 바이트코드 확인: gui.xaero_enlarge_map 은 Xaero 자체 키 컨트롤러
//        (MinimapKeyMappings.ENLARGE_MAP → KeyMappingTickHandler → KeyMappingUtils.isPhysicallyDown,
//         consumeClick)가 읽는다. isPhysicallyDown 은 바인딩된 키 값이 -1(InputConstants.UNKNOWN)이면
//        false 를 돌려주므로, 모험 월드에서 UNKNOWN 으로 비워 두면 확대가 완전히 꺼진다.
//      · pack/options.txt 기본값 key_gui.xaero_enlarge_map:key.keyboard.x 는 신규 설치용으로 그대로 둔다.
(function () {
  var TAG = '[MinimapPosition] '
  var MARKER_NAME = '.raks-minimap-pos-v2.txt'
  var ENLARGE_NAME = 'gui.xaero_enlarge_map'
  var WANT_KEY = 'key.keyboard.x'
  var UNKNOWN = 'key.keyboard.unknown'
  var DIM = 'kubejs:rrpg'
  var DIM_BOSS = 'kubejs:rrpg_boss'

  var mc = null
  try { mc = Java.loadClass('net.minecraft.client.Minecraft').getInstance() } catch (e0) { mc = null }
  if (!mc) { console.error(TAG + 'Minecraft 인스턴스를 얻지 못했습니다.'); return }

  var HudMod = null
  try { HudMod = Java.loadClass('xaero.common.HudMod') } catch (eH) { HudMod = null }
  var BuiltInHudModules = null
  try { BuiltInHudModules = Java.loadClass('xaero.hud.minimap.BuiltInHudModules') } catch (eB) { BuiltInHudModules = null }
  var InputConstants = null
  try { InputConstants = Java.loadClass('com.mojang.blaze3d.platform.InputConstants') } catch (eI) { InputConstants = null }
  var KeyMappingCls = null
  try { KeyMappingCls = Java.loadClass('net.minecraft.client.KeyMapping') } catch (eK) { KeyMappingCls = null }

  var posDone = false
  var posAppliedAt = -1 // 적용한 틱 — 이후 200틱 동안 되돌려지는지 재확인한다
  var enlargeMapping = null
  var tickN = 0
  var errLogged = false
  var lastDim = null // 마지막으로 확대 키를 맞춘 차원 — 바뀔 때만 다시 맞춘다
  var keyInitialized = false
  var settingsOpenLast = false
  var needReapply = false
  var keyErrLogged = false

  // 기록 파일 — mc.gameDirectory(java.io.File) 의 인스턴스 메서드만 쓴다 (HotkeyLayout 과 같은 방식)
  function markerFile() {
    try {
      var base = mc.gameDirectory
      if (!base) return null
      var cfg = base.toPath().resolve('config')
      return cfg.resolve(MARKER_NAME).toFile()
    } catch (e) { return null }
  }
  function markerExists() {
    var f = markerFile()
    if (!f) return null
    try { return !!f.exists() } catch (e) { return null }
  }
  function createMarker() {
    var f = markerFile()
    if (!f) return false
    try {
      var parent = f.getParentFile()
      if (parent && !parent.exists()) parent.mkdirs()
      if (!f.exists()) f.createNewFile()
      return !!f.exists()
    } catch (e) { return false }
  }

  // 미니맵 위치를 우측 상단으로 한 번만 옮긴다. true = 이번 실행에서 더 볼 필요 없음
  function inWorld() {
    try { return !!(mc.level && mc.player) } catch (e) { return false }
  }
  function applyPositionOnce() {
    if (posDone) return true
    var exists = markerExists()
    if (exists === null) return false
    if (exists && posAppliedAt < 0) { posDone = true; return true }
    // v2: 스크립트 로드 시점(타이틀)에 적용하면 Xaero 설정 로드가 뒤늦게 덮어써
    // 좌측 상단으로 돌아가고 기록 파일 때문에 재시도도 안 됐다 (1.5.56 실측).
    // 월드 입장 후에만 적용하고, 적용 뒤 200틱 동안 되돌려지면 다시 적용한다.
    if (!inWorld()) return false
    if (!HudMod || !BuiltInHudModules) { posDone = true; return true } // 미니맵 모드 없음

    var inst = null
    try { inst = HudMod.INSTANCE } catch (e0) { inst = null }
    if (!inst) return false
    var module = null
    try { module = BuiltInHudModules.MINIMAP } catch (e1) { module = null }
    if (!module) return false
    var transform = null
    try { transform = module.getConfirmedTransform() } catch (e2) { transform = null }
    if (!transform) return false

    try {
      transform.x = 0
      transform.y = 0
      transform.centered = false
      transform.fromRight = true
      transform.fromBottom = false
      transform.flippedHor = false
      transform.flippedVer = false
      try { transform.fromOldSystem = false } catch (eFO) {}
      try { module.setTransform(transform) } catch (e3) {}
      var settings = null
      try { settings = inst.getSettings() } catch (e4) { settings = null }
      if (settings) { try { settings.saveSettings() } catch (e5) { console.error(TAG + 'Xaero 설정 저장 실패: ' + e5) } }
      console.info(TAG + '미니맵 위치를 우측 상단으로 옮겼습니다 (x=0, y=0, fromRight=true, fromBottom=false)')
    } catch (e6) {
      if (!errLogged) { errLogged = true; console.error(TAG + '미니맵 위치 적용 실패: ' + e6) }
      return false
    }
    if (posAppliedAt < 0) posAppliedAt = tickN
    if (tickN - posAppliedAt < 200) return false // 재확인 기간 — 되돌려지면 위에서 다시 적용
    if (createMarker()) { posDone = true; return true }
    return false
  }

  // 키매핑에 저장된 키 문자열 — 'key.keyboard.x' · 'key.keyboard.x:SHIFT' · 'key.keyboard.unknown'
  function keyString(km) {
    var s = ''
    try { s = String(km.saveString()) } catch (e1) { s = '' }
    if (!s) { try { s = String(km.getKey().getName()) } catch (e2) { s = '' } }
    return s
  }

  // 차원 이름 정리 — Life_Client_v19 · Menu_Shared_v1 과 같은 규칙 ('namespace:path' 만 뽑는다)
  function normDim(raw) {
    var s = String(raw === undefined || raw === null ? '' : raw)
    var m = s.match(/[a-z0-9_.-]+:[a-z0-9_\/.-]+/g)
    if (m && m.length > 0) return m[m.length - 1]
    return ''
  }
  function readDimOf(lv) {
    if (!lv) return ''
    var out = ''
    try {
      var d = lv.dimension
      if (typeof d === 'function') {
        try { var k = d(); if (k) { try { out = normDim(k.location()) } catch (eL) { out = '' } if (!out) out = normDim(k) } } catch (eD0) {}
      } else if (d) {
        try { out = normDim(d.location()) } catch (eL2) { out = '' }
        if (!out) out = normDim(d)
      }
    } catch (e1) { out = '' }
    if (!out) { try { out = normDim(lv.dimension().location()) } catch (e2) {} }
    if (!out) { try { out = normDim(lv.dimension()) } catch (e3) {} }
    return out
  }
  // Life_Client_v19 의 dimIdNow() 와 같은 3중 읽기 — 캐시하지 않는다(차원 이동 즉시 반영)
  function dimIdNow() {
    var out = ''
    try { out = readDimOf(mc ? mc.level : null) } catch (eA) { out = '' }
    if (out) return out
    try {
      var pl0 = mc ? mc.player : null
      if (pl0) {
        var lv1 = null
        try { lv1 = (typeof pl0.level === 'function') ? pl0.level() : pl0.level } catch (eP0) { lv1 = null }
        out = readDimOf(lv1)
        if (out) return out
      }
    } catch (eB) {}
    try {
      if (typeof Client !== 'undefined' && Client) {
        var clv = Client.level
        if (typeof clv === 'function') clv = clv()
        out = readDimOf(clv)
      }
    } catch (eC) { out = '' }
    return out || ''
  }
  // 모험·보스 차원 판별 — MenuCore.isAdventureDim(kubejs:rrpg · kubejs:rrpg_boss) 우선, 없으면 같은 값 폴백
  function isAdvDim(d) {
    if (!d) return false
    try {
      var MC = (typeof global !== 'undefined' && global) ? global.MenuCore : null
      if (MC && typeof MC.isAdventureDim === 'function') return !!MC.isAdventureDim(d)
    } catch (eMC) {}
    var n = normDim(d)
    return n === DIM || n === DIM_BOSS
  }

  // 설정(옵션·조작·키 설정) 화면인가 — Rhino 엔 선 getClass() 가 없어 String(scr) 클래스 이름으로 본다
  function isSettingsScreen(scr) {
    if (!scr) return false
    var cn = ''
    try { cn = String(scr) } catch (e0) { cn = '' }
    if (cn.indexOf('OptionsScreen') >= 0 || cn.indexOf('KeyBinds') >= 0 || cn.indexOf('ControlsScreen') >= 0) return true
    if (cn.indexOf('screens.options.') >= 0) return true
    return false
  }

  function findEnlargeMapping() {
    if (enlargeMapping) return enlargeMapping
    var opts = null
    try { opts = mc.options } catch (e0) { opts = null }
    if (!opts || !opts.keyMappings) return null
    for (var i = 0; i < opts.keyMappings.length; i++) {
      var m = opts.keyMappings[i]
      if (!m) continue
      var name = ''
      try { name = String(m.getName()) } catch (e1) { continue }
      if (name !== ENLARGE_NAME) continue
      enlargeMapping = m
      return m
    }
    return null
  }

  function keyObjectFor(name) {
    if (!InputConstants) return null
    var k = null
    if (name === UNKNOWN) {
      try { k = InputConstants.UNKNOWN } catch (eU) { k = null }
      if (!k) { try { k = InputConstants.getKey(UNKNOWN) } catch (eU2) { k = null } }
      return k
    }
    try { k = InputConstants.getKey(name) } catch (eK) { k = null }
    return k
  }

  // 차원에 맞는 확대 키로 맞춘다. true = 이번 차원에 적용됐다(이미 맞아도 true)
  function applyEnlargeKey(dim) {
    var m = findEnlargeMapping()
    if (!m) return false
    var adv = isAdvDim(dim)
    var want = adv ? UNKNOWN : WANT_KEY
    var cur = keyString(m)
    if (cur !== want) {
      var keyObj = keyObjectFor(want)
      if (!keyObj) return false
      try {
        m.setKey(keyObj)
        if (KeyMappingCls) { try { KeyMappingCls.resetMapping() } catch (eR) {} }
        var opts = null
        try { opts = mc.options } catch (eO) { opts = null }
        if (opts) { try { opts.save() } catch (eS) { console.error(TAG + 'options.txt 저장 실패: ' + eS) } }
        if (adv) console.info(TAG + '미니맵 확대 키 해제(모험 월드): ' + cur + ' → ' + want)
        else console.info(TAG + '미니맵 확대 키 지정(생활 월드): ' + cur + ' → ' + want)
      } catch (eA) {
        if (!keyErrLogged) { keyErrLogged = true; console.error(TAG + '미니맵 확대 키 변경 실패: ' + eA) }
        return false
      }
    }
    if (adv) {
      // 모험 월드에 들어오는 순간 — 눌림·클릭 상태를 비운다(확대가 켜진 채 남지 않게)
      try { m.setDown(false) } catch (eD) {}
      try { while (m.consumeClick()) {} } catch (eC) {}
    }
    return true
  }

  // 매 틱 불리지만 실제로 키를 바꾸는 것은 최초 진입 · 차원 변경 · 설정 화면을 닫은 때뿐이다
  function updateEnlargeKey() {
    if (!InputConstants) return
    var scr = null
    try { scr = mc.screen } catch (e0) { scr = null }
    var setOpen = isSettingsScreen(scr)
    var settingsClosed = settingsOpenLast && !setOpen
    settingsOpenLast = setOpen
    if (settingsClosed) needReapply = true
    if (setOpen) return

    var dim = dimIdNow()
    if (!dim) { lastDim = null; return } // 타이틀·로딩 — 월드에 들어가면 그때 맞춘다
    var dimChanged = (lastDim === null || dim !== lastDim)
    if (!dimChanged && !needReapply && keyInitialized) return
    var ok = false
    try { ok = applyEnlargeKey(dim) } catch (eA) { ok = false }
    if (!ok) return
    lastDim = dim
    keyInitialized = true
    needReapply = false
  }

  // 접속할 때마다 — 새 월드에 들어가면 그 차원 기준으로 다시 맞춘다
  try {
    if (ClientEvents.loggedIn) ClientEvents.loggedIn(function (event) { lastDim = null; keyInitialized = false })
  } catch (eL) {}

  // 위치 적용은 월드 입장 후 틱에서만 한다 (로드 시점 적용은 Xaero 설정 로드에 덮인다)
  ClientEvents.tick(function (event) {
    tickN++
    if (!posDone && tickN % 10 === 0) {
      try { applyPositionOnce() } catch (eT) {}
    }
    try { updateEnlargeKey() } catch (eU) {}
  })
})()
