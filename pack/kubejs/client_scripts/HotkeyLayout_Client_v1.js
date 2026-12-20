// kubejs/client_scripts/HotkeyLayout_Client_v1.js
// v1 (2026-12-19) — 형락님 단축키 일괄 정리
//
//   · `  (GLFW 96 = GRAVE_ACCENT) = 그룹 보이스 UI 열기   (VoiceGroup_Client_v1 이 직접 판정)
//   · G  (GLFW 71)               = 그룹 보이스 입력 모드 토글 (VoiceGroup_Client_v1 이 직접 판정)
//   · P  (GLFW 80)               = 파티 보이스 입력 모드 토글 (Party_Client_v2 가 직접 판정)
//   · J  = 제트팩 엔진 켜기/끄기 (key.jetpack.toggle_active.description)
//   · H  = 제트팩 호버 모드 켜기/끄기 (key.jetpack.toggle_hover.description)
//
// 이 파일이 하는 일 — 기존 유저 PC 의 options.txt 에 남은 옛 키를 한 번만 정리
//   · pack/options.txt 는 처음 설치할 때 한 번만 들어가고, 이미 options.txt 가 있는 유저는
//     패처가 건드리지 않는다(유저 설정 보존). 그래서 기존 유저 PC 에는 옛 키가 그대로 남는다:
//       G = jetpack.toggle_active · P = socialInteractions · J = buildprint.editor_card ...
//   · 키매핑을 등록된 뒤(모드 로드 후) 한 번 확인해서
//       - 제트팩 키 두 개를 뺀, G · P · J · H · ` 에 묶인 키매핑은 모두 key.keyboard.unknown 으로 해제
//       - key.jetpack.toggle_active.description → key.keyboard.j
//       - key.jetpack.toggle_hover.description  → key.keyboard.h
//     로 맞추고 KeyMapping.resetMapping() · options.save() 로 저장한다.
//   · 한 번 정리한 뒤에는 config/.raks-hotkeys-v1.txt 기록 파일을 남겨
//     유저가 게임 설정 화면에서 나중에 직접 바꾼 키를 다시 덮어쓰지 않는다.
//     (기록 파일을 만들지 못하는 환경에서는 이번 실행에서만 한 번 정리한다)
//   · 키매핑은 모드가 로드된 뒤에야 mc.options.keyMappings 에 보이므로
//     로드 시 · 월드 접속(loggedIn) · tick 에서 key.jetpack.* 이 보일 때까지 기다렸다가 적용한다.
//     (FtbMapKeyFix_Client_v1 과 같은 방식 · 10틱에 한 번만 확인)
//
// 주의
//   · FtbMapKeyFix_Client_v1 의 CLEAR_NAMES 에서 key.jetpack.toggle_hover.description 을 뺐다
//     (그 파일이 매 실행마다 호버 키를 지우면 H 로 맞춘 것을 되돌리기 때문).
//   · VoiceGroup_Client_v1 의 applyGKeyFix 는 G · ` 에 겹치는 키를 지우는 같은 정리를 한다
//     (이 파일이 기록 파일을 남기지 못한 경우에도 겹치지 않게 하는 이중 안전장치).
(() => {
  var TAG = '[Hotkeys] '
  var MARKER_NAME = '.raks-hotkeys-v1.txt'
  var JETPACK_ACTIVE = 'key.jetpack.toggle_active.description'
  var JETPACK_HOVER = 'key.jetpack.toggle_hover.description'
  var KEY_J = 'key.keyboard.j'
  var KEY_H = 'key.keyboard.h'
  var UNKNOWN_KEY_NAME = 'key.keyboard.unknown'
  // 이 단축키들은 스크립트가 GLFW 키를 직접 보므로 마인크래프트 키매핑에 남아 있으면 겹친다
  var RESERVED_KEYS = [
    'key.keyboard.g',
    'key.keyboard.p',
    'key.keyboard.j',
    'key.keyboard.h',
    'key.keyboard.grave.accent'
  ]

  var mc = null
  try { mc = Java.loadClass('net.minecraft.client.Minecraft').getInstance() } catch (e0) { mc = null }
  if (!mc) {
    console.error(TAG + 'Minecraft 인스턴스를 얻지 못했습니다.')
    return
  }

  var InputConstants = null
  try { InputConstants = Java.loadClass('com.mojang.blaze3d.platform.InputConstants') } catch (e1) { InputConstants = null }
  var KeyMapping = null
  try { KeyMapping = Java.loadClass('net.minecraft.client.KeyMapping') } catch (e2) { KeyMapping = null }

  var done = false
  var tryCount = 0
  var tickN = 0
  var errLogged = false

  function log(msg) {
    try { console.info(TAG + msg) } catch (e) {}
  }

  function keyObj(name) {
    if (!InputConstants) return null
    var k = null
    try { k = InputConstants.getKey(String(name)) } catch (e) { k = null }
    return k
  }

  function unknownKeyObj() {
    if (!InputConstants) return null
    var u = null
    try { u = InputConstants.UNKNOWN } catch (e1) { u = null }
    if (!u) { try { u = InputConstants.getKey(UNKNOWN_KEY_NAME) } catch (e2) { u = null } }
    return u
  }

  // KeyMapping 에 저장된 현재 키 이름 — 수식키(':SHIFT' 등)는 떼어 기본 키만 돌려준다
  function baseKeyName(km) {
    var s = ''
    try { s = String(km.saveString()) } catch (e1) { s = '' }
    if (!s) { try { s = String(km.getKey().getName()) } catch (e2) { s = '' } }
    var c = s.indexOf(':')
    if (c >= 0) s = s.substring(0, c)
    return s
  }

  // 기록 파일 — mc.gameDirectory(java.io.File) 의 인스턴스 메서드만 쓴다
  //   (KubeJS 클래스 필터가 java.io.File 클래스 로드를 막아도 이미 만들어진 객체는 쓸 수 있다)
  function markerFile() {
    try {
      var base = mc.gameDirectory
      if (!base) return null
      var root = base.toPath()
      if (!root) return null
      var cfg = root.resolve('config')
      if (!cfg) return null
      return cfg.resolve(MARKER_NAME).toFile()
    } catch (e) {
      return null
    }
  }

  function markerExists() {
    var f = markerFile()
    if (!f) return false
    try { return !!f.exists() } catch (e) { return false }
  }

  function writeMarker() {
    var f = markerFile()
    if (!f) return false
    try {
      var dir = f.getParentFile()
      if (dir && !dir.exists()) dir.mkdirs()
      if (!f.exists()) f.createNewFile()
      return !!f.exists()
    } catch (e) {
      return false
    }
  }

  // 반환값: 이번 실행에서 할 일을 마쳤으면 true (기록 있음 · 적용 완료 · 이번 실행 포기)
  function applyOnce() {
    if (done) return true
    // 메뉴 › '겹친 키 자동 정리' 설정 — Menu_Client 가 config 를 읽기 전에는 판단하지 않는다
    var menuCore = null
    try { menuCore = (typeof global !== 'undefined' && global) ? global.MenuCore : null } catch (eM0) { menuCore = null }
    if (menuCore && menuCore.cli && !menuCore.cli.cfgLoaded) return false
    try {
      if (menuCore && typeof menuCore.cfgInt === 'function' && menuCore.cfgInt('hotkeyFix') === 0) {
        done = true
        log('겹친 키 자동 정리 꺼짐 (메뉴 설정) — 건너뜀')
        return true
      }
    } catch (eM1) {}
    var opts = null
    try { opts = mc.options } catch (e0) { opts = null }
    if (!opts) return false
    var mappings = null
    try { mappings = opts.keyMappings } catch (e1) { mappings = null }
    if (!mappings || mappings.length === 0) return false

    // 이미 한 번 정리한 유저 — 그 뒤에 유저가 게임 설정에서 바꾼 키는 건드리지 않는다
    if (markerExists()) {
      done = true
      return true
    }

    var unknown = unknownKeyObj()
    if (!unknown) return false
    var jKey = keyObj(KEY_J)
    var hKey = keyObj(KEY_H)

    var activeKm = null
    var hoverKm = null
    var changed = false
    var i = 0
    var km = null
    var name = ''
    var cur = ''

    for (i = 0; i < mappings.length; i++) {
      km = mappings[i]
      if (!km) continue
      name = ''
      try { name = String(km.getName()) } catch (e4) { continue }
      if (name === JETPACK_ACTIVE) { activeKm = km; continue }
      if (name === JETPACK_HOVER) { hoverKm = km; continue }
      cur = baseKeyName(km)
      if (RESERVED_KEYS.indexOf(cur) >= 0) {
        try {
          km.setKey(unknown)
          changed = true
          log('키 해제: ' + name + ' (기존 ' + cur + ')')
        } catch (e5) {}
      }
    }

    // 제트팩 키매핑이 아직 등록되지 않았으면 다음 tick 에 다시 본다
    if (!activeKm && !hoverKm) {
      tryCount++
      return false
    }

    if (activeKm && jKey && baseKeyName(activeKm) !== KEY_J) {
      try {
        activeKm.setKey(jKey)
        changed = true
        log('제트팩 엔진 켜기/끄기 → J (' + JETPACK_ACTIVE + ')')
      } catch (e6) {}
    }
    if (hoverKm && hKey && baseKeyName(hoverKm) !== KEY_H) {
      try {
        hoverKm.setKey(hKey)
        changed = true
        log('제트팩 호버 모드 → H (' + JETPACK_HOVER + ')')
      } catch (e7) {}
    }

    if (changed) {
      if (KeyMapping) { try { KeyMapping.resetMapping() } catch (e8) {} }
      try { opts.save() } catch (e9) { console.error(TAG + 'options.txt 저장 실패: ' + e9) }
      log('단축키 정리 완료 · options.txt 저장')
    } else {
      log('단축키 설정 이미 정상 (변경 없음)')
    }
    writeMarker()
    done = true
    return true
  }

  try {
    if (!applyOnce()) log('제트팩 키매핑이 아직 등록 전 — 접속 후 다시 확인합니다.')
  } catch (eLoad) {
    console.error(TAG + '초기 단축키 정리 실패: ' + eLoad)
  }

  try {
    if (ClientEvents.loggedIn) {
      ClientEvents.loggedIn(event => {
        try { applyOnce() } catch (eL) { console.error(TAG + '접속 후 단축키 정리 실패: ' + eL) }
      })
    }
  } catch (eRegL) {}

  try {
    ClientEvents.tick(event => {
      if (done) return
      tickN++
      if (tickN % 10 !== 0) return
      try { applyOnce() } catch (eT) {
        if (!errLogged) { errLogged = true; console.error(TAG + 'tick 단축키 정리 실패: ' + eT) }
      }
    })
  } catch (eRegT) {}
})()
