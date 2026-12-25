// kubejs/client_scripts/ArmourersKeys_Client_v1.js
// v1 (2026-12-25) — Armourer's Workshop (armourers_workshop) 모드 키바인드 전부 '지정 안 함'
//
// 왜 이 파일이 필요한가
//   · pack/options.txt 에 두 키를 key.keyboard.unknown 으로 넣어 두었다(새 설치 기본값).
//     key_key.armourers_workshop.open-wardrobe = key.keyboard.unknown
//     key_key.armourers_workshop.undo         = key.keyboard.unknown
//   · 이미 options.txt 가 있는 유저 PC 는 패처가 보존하므로 이 두 줄이 없고,
//     모드가 처음 로드될 때 모드 기본값(P = 옷장 열기, Z = 되돌리기)으로 등록된다.
//   · 그래서 실행 중에 모드 기본값(P · Z)으로 남아 있는 그 두 키매핑만 key.keyboard.unknown 으로 풀어 준다
//     (VoiceSettingsKey_Client_v1 · HotkeyLayout_Client_v1 과 같은 방식).
//   · 같은 P · Z 를 쓰는 다른 키매핑(wi_zoom.zoom 의 Z 등)은 건드리지 않는다 — 이 두 이름만 본다.
//   · 유저가 게임 설정에서 이 키를 모드 기본값이 아닌 다른 키로 바꿔 두었으면 그대로 둔다.
//   · 키매핑은 모드 로드 뒤에야 mc.options.keyMappings 에 보이므로 로드 · 접속 · tick 에서 기다렸다가 적용한다.
(() => {
  var TAG = '[ArmourersKeys] '
  var UNKNOWN_KEY_NAME = 'key.keyboard.unknown'
  // 모드 기본 키 (moe.plushie.armourers_workshop.init.ModKeyBindings: open-wardrobe = P, undo = Z)
  var TARGETS = [
    { name: 'key.armourers_workshop.open-wardrobe', defaultKey: 'key.keyboard.p' },
    { name: 'key.armourers_workshop.undo', defaultKey: 'key.keyboard.z' }
  ]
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

  // 반환값: 이번 실행에서 할 일을 마쳤으면 true (바꿈 · 둘 다 모드 기본값이 아님 · 충분히 기다림)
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

    var found = 0
    var changed = false
    var anyError = false
    var i = 0
    var t = 0
    var m = null
    var name = ''
    var cur = ''
    var tgt = null

    for (i = 0; i < mappings.length; i++) {
      m = mappings[i]
      if (!m) continue
      name = ''
      try { name = String(m.getName()) } catch (e4) { continue }
      tgt = null
      for (t = 0; t < TARGETS.length; t++) {
        if (TARGETS[t].name === name) { tgt = TARGETS[t]; break }
      }
      if (!tgt) continue
      found++
      cur = baseKeyName(m)
      if (cur !== tgt.defaultKey) continue
      try {
        m.setKey(unknown)
        changed = true
        log('키 해제: ' + name + ' (' + cur + ' → ' + UNKNOWN_KEY_NAME + ')')
      } catch (e5) {
        anyError = true
        if (!errLogged) { errLogged = true; console.error(TAG + '키 해제 실패: ' + name + ' — ' + e5) }
      }
    }

    // Armourer's Workshop 키매핑이 아직 등록되지 않았으면 다음 tick 에 다시 본다
    if (found < TARGETS.length) {
      tryCount++
      if (tryCount >= MAX_TRIES) {
        if (found > 0 && changed) saveMapping(opts)
        log('Armourer\'s Workshop 키매핑을 찾지 못해 이번 실행에서는 넘어갑니다. (찾은 키 ' + found + '/' + TARGETS.length + ')')
        done = true
        return true
      }
      return false
    }

    if (changed) {
      if (anyError) { tryCount++; return false }
      saveMapping(opts)
    } else {
      log('Armourer\'s Workshop 키 설정 이미 정상 (변경 없음)')
    }
    done = true
    return true
  }

  function saveMapping(opts) {
    if (KeyMapping) { try { KeyMapping.resetMapping() } catch (e8) {} }
    try { opts.save() } catch (e9) { console.error(TAG + 'options.txt 저장 실패: ' + e9) }
    log('Armourer\'s Workshop 키 해제 완료 · options.txt 저장')
  }

  try {
    if (!applyOnce()) log('Armourer\'s Workshop 키매핑이 아직 등록 전 — 접속 후 다시 확인합니다.')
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
