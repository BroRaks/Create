// kubejs/client_scripts/VoiceSettingsKey_Client_v1.js
// v1 (2026-12-21) — 형락님: "C 단축키에 마이크 설정키 빼버리고 메뉴에다가 추가해줘"
//
// 왜 이 파일이 필요한가
//   · C 키로 열리던 '음성(마이크) 설정'은 Plasmo Voice 의 마인크래프트 키매핑
//     key.plasmovoice.settings (기본 C) 이다. pack/options.txt 에 key_key.plasmovoice.settings:key.keyboard.c 로 들어 있다.
//   · pack/options.txt 는 수정 금지이고, 이미 options.txt 가 있는 유저 PC 는 패처가 보존하므로
//     실행 중에 그 키매핑만 key.keyboard.unknown 으로 풀어 준다 (HotkeyLayout_Client_v1 과 같은 방식).
//   · 마이크 설정 화면은 이제 메뉴 화면(Menu_Client_v1)의 '마이크 설정' 카드가 연다.
//   · 같은 C 를 쓰는 다른 키매핑(loconautics.casing_picker 등)은 건드리지 않는다 — 이 이름 하나만 본다.
//   · 키매핑은 모드 로드 뒤에야 mc.options.keyMappings 에 보이므로 로드 · 접속 · tick 에서 기다렸다가 적용한다.
//   · 유저가 게임 설정에서 이 키를 C 가 아닌 다른 키로 바꿔 두었으면 그대로 둔다.
(() => {
  var TAG = '[VoiceSettingsKey] '
  var KEYMAP_NAME = 'key.plasmovoice.settings'
  var KEY_C = 'key.keyboard.c'
  var UNKNOWN_KEY_NAME = 'key.keyboard.unknown'
  var MAX_TRIES = 400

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

  // 반환값: 이번 실행에서 할 일을 마쳤으면 true (바꿈 · 이미 C 아님 · 충분히 기다림)
  function applyOnce() {
    if (done) return true
    var opts = null
    try { opts = mc.options } catch (e0) { opts = null }
    if (!opts) return false
    var mappings = null
    try { mappings = opts.keyMappings } catch (e1) { mappings = null }
    if (!mappings || mappings.length === 0) return false

    var unknown = unknownKeyObj()
    if (!unknown) return false

    var km = null
    var i = 0
    for (i = 0; i < mappings.length; i++) {
      var m = mappings[i]
      if (!m) continue
      var name = ''
      try { name = String(m.getName()) } catch (e4) { continue }
      if (name === KEYMAP_NAME) { km = m; break }
    }

    // Plasmo Voice 키매핑이 아직 등록되지 않았으면 다음 tick 에 다시 본다
    if (!km) {
      tryCount++
      if (tryCount >= MAX_TRIES) {
        log(KEYMAP_NAME + ' 키매핑을 찾지 못해 이번 실행에서는 넘어갑니다.')
        done = true
        return true
      }
      return false
    }

    var cur = baseKeyName(km)
    if (cur !== KEY_C) {
      log(KEYMAP_NAME + ' 가 C 가 아니어서 그대로 둡니다 (' + cur + ')')
      done = true
      return true
    }

    try {
      km.setKey(unknown)
      if (KeyMapping) { try { KeyMapping.resetMapping() } catch (e8) {} }
      try { opts.save() } catch (e9) { console.error(TAG + 'options.txt 저장 실패: ' + e9) }
      log('마이크 설정 키 C 해제 완료 (key.plasmovoice.settings → unknown) · options.txt 저장')
    } catch (e5) {
      if (!errLogged) { errLogged = true; console.error(TAG + '마이크 설정 키 해제 실패: ' + e5) }
      return false
    }
    done = true
    return true
  }

  try {
    if (!applyOnce()) log('Plasmo Voice 키매핑이 아직 등록 전 — 접속 후 다시 확인합니다.')
  } catch (eLoad) {
    console.error(TAG + '초기 키 해제 실패: ' + eLoad)
  }

  try {
    if (ClientEvents.loggedIn) {
      ClientEvents.loggedIn(event => {
        try { applyOnce() } catch (eL) { console.error(TAG + '접속 후 키 해제 실패: ' + eL) }
      })
    }
  } catch (eRegL) {}

  try {
    ClientEvents.tick(event => {
      if (done) return
      tickN++
      if (tickN % 10 !== 0) return
      try { applyOnce() } catch (eT) {
        if (!errLogged) { errLogged = true; console.error(TAG + 'tick 키 해제 실패: ' + eT) }
      }
    })
  } catch (eRegT) {}
})()
