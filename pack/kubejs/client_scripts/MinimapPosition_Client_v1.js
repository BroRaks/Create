// kubejs/client_scripts/MinimapPosition_Client_v1.js
// v1 (2026-12-26) — 형락님: "미니맵도 오른쪽위로 위치바꾸고 보이스 오버레이 좌측상단으로 바꾸고"
//                   + "단축키 X로 넣어서 생활월드만"
//
// 무엇을 하나
//   1) Xaero's Minimap HUD 모듈 위치를 우측 상단으로 한 번만 옮긴다.
//      · Xaero 내장 프리셋 TOP_RIGHT 와 같은 값이다 (xaerominimap 26.6.0 jar 바이트코드 확인):
//        x=0, y=0, centered=false, fromRight=true, fromBottom=false, flippedHor=false, flippedVer=false
//        (BuiltInHudPresets.TOP_RIGHT → ModulePreset.setPlacement(0,0,false,true,false,false,false),
//         ModuleTransform 의 public 필드 x/y/centered/fromRight/fromBottom/flippedHor/flippedVer)
//      · config/.raks-minimap-pos-v1.txt 기록 파일이 없을 때만 적용하고, 적용하면 기록을 남긴다.
//        그 뒤 유저가 설정 화면에서 직접 옮긴 위치는 덮지 않는다 (VoiceOverlay 와 같은 방식).
//      · 위치는 HudModule.getConfirmedTransform() 에 직접 넣고 ModSettings.saveSettings() 로 저장한다.
//   2) 미니맵 확대(enlarge) 단축키 X — 생활 월드에서만 동작하게 한다.
//      · pack/options.txt 기본값이 이미 key_gui.xaero_enlarge_map = key.keyboard.x 다(신규 설치).
//      · 기존 유저는 키가 '지정 안 함'(unknown)일 때만 X 로 채워 준다. 다른 키로 바꿔 뒀으면 그대로 둔다.
//      · 모험 차원(kubejs:rrpg · kubejs:rrpg_boss)에서는 매 틱 이 키매핑의 눌림 상태를 풀어
//        (setDown(false) + consumeClick) 확대가 동작하지 않게 한다. 생활 월드에서는 건드리지 않는다.
//      · 해석 주의: "단축키 X" 는 options.txt 에서 이미 X 로 잡혀 있던 미니맵 확대 키로 해석했다.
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
  var keyDone = false
  var enlargeMapping = null
  var tickN = 0
  var errLogged = false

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

  function baseKeyName(km) {
    var s = ''
    try { s = String(km.saveString()) } catch (e1) { s = '' }
    if (!s) { try { s = String(km.getKey().getName()) } catch (e2) { s = '' } }
    var c = s.indexOf(':')
    if (c >= 0) s = s.substring(0, c)
    return s
  }

  // 확대 키매핑을 찾고, 지정 안 함이면 X 로 채운다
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
      if (!keyDone) {
        keyDone = true
        var cur = baseKeyName(m)
        if (cur === UNKNOWN && InputConstants) {
          try {
            m.setKey(InputConstants.getKey(WANT_KEY))
            if (KeyMappingCls) { try { KeyMappingCls.resetMapping() } catch (e2) {} }
            try { opts.save() } catch (e3) { console.error(TAG + 'options.txt 저장 실패: ' + e3) }
            console.info(TAG + '미니맵 확대 키 지정: ' + cur + ' → ' + WANT_KEY)
          } catch (e4) {
            console.error(TAG + '미니맵 확대 키 지정 실패: ' + e4)
          }
        } else {
          console.info(TAG + '미니맵 확대 키 이미 지정됨 (' + cur + ') — 그대로 둡니다')
        }
      }
      return m
    }
    return null
  }

  var __dimCache = null
  function clientDimId() {
    var __now = Date.now()
    if (__dimCache && (__now - __dimCache.at) < 250) return __dimCache.id
    var out = ''
    try {
      var lv = mc.level
      if (lv) {
        try { out = String(lv.dimension().location()) } catch (e0) { out = '' }
        if (!out || out === 'undefined') {
          try { var d0 = lv.dimension; if (d0 !== undefined && d0 !== null) out = String(d0) } catch (e1) {}
        }
      }
    } catch (e2) {}
    if (out === 'undefined' || out === 'null') out = ''
    __dimCache = { id: out, at: __now }
    return out
  }

  // 위치 적용은 월드 입장 후 틱에서만 한다 (로드 시점 적용은 Xaero 설정 로드에 덮인다)
  try { findEnlargeMapping() } catch (eLoad2) {}

  ClientEvents.tick(function (event) {
    tickN++
    if (!posDone && tickN % 10 === 0) {
      try { applyPositionOnce() } catch (eT) {}
    }
    // 모험 차원에서는 미니맵 확대(X)가 동작하지 않게 눌림 상태를 푼다
    var dim = clientDimId()
    if (dim !== DIM && dim !== DIM_BOSS) return
    var m = null
    try { m = findEnlargeMapping() } catch (eF) { m = null }
    if (!m) return
    try { m.setDown(false) } catch (e1) {}
    try { while (m.consumeClick()) {} } catch (e2) {}
  })
})()
