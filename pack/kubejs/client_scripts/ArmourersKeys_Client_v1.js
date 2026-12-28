// kubejs/client_scripts/ArmourersKeys_Client_v1.js
// v2 (2026-12-28) — Armourer's Workshop 키바인드 정리
//   · open-wardrobe = 지정 안 함 (모드 기본 P → unknown)
//   · undo           = Shift + Z (NeoForge KeyModifier.SHIFT + key.keyboard.z)
//     형락님 지시(2026-12-28): "되돌리기키 쉬프트z로 바꿔주고"
//
// 왜 이 파일이 필요한가
//   · pack/options.txt 에 두 키를 아래처럼 넣어 두었다(새 설치 기본값).
//       key_key.armourers_workshop.open-wardrobe = key.keyboard.unknown
//       key_key.armourers_workshop.undo         = key.keyboard.z:SHIFT
//   · 이미 options.txt 가 있는 유저 PC 는 패처가 보존하므로 이 줄이 없거나 예전 값이 남는다.
//       - 모드 기본값: key.keyboard.z + CONTROL 수식키 (ModKeyBindings: cmd = CONTROL)
//       - 2026-12-26~28 이전 패치가 저장해 둔 값: key.keyboard.unknown
//     그래서 실행 중에 두 키매핑을 확인해서 위 값으로 맞춘다.
//   · NeoForge 1.21.1 KeyMapping 은 수식키 1개를 지원한다.
//       setKeyModifierAndCode(KeyModifier.SHIFT, InputConstants.getKey('key.keyboard.z'))
//       (net.neoforged.neoforge.client.settings.KeyModifier.SHIFT · IKeyMappingExtension)
//     options.txt 에는 "key.keyboard.z:SHIFT" 로 저장된다 (NeoForge Options.processOptionsForge).
//   · Armourer's Workshop 의 InputMotionHandler.sendUndo() 는 바인딩 수식키가 SHIFT 이면
//     redo 여부를 Screen.hasControlDown() 으로 정하므로 Shift+Z 는 되돌리기(redo=false)로 나간다.
//     (Ctrl+Shift+Z 를 누르면 redo=true 가 된다.)
//   · 일반 Z(수식키 없음)는 WI-Zoom(key.wi_zoom.zoom = key.keyboard.z, 수식키 없음)만 받는다.
//     NeoForge KeyMappingLookup 은 Shift 가 눌리면 SHIFT 수식키 바인드를 먼저 찾고,
//     그 바인딩이 있으면 수식키 없는 Z 바인딩은 발동하지 않는다.
//   · 되돌리기 키가 unknown 이거나 Z(수식키 무관)일 때만 Shift+Z 로 바꾼다.
//     유저가 Z 가 아닌 다른 키로 직접 바꿔 두었으면 그대로 둔다.
//   · 키매핑은 모드 로드 뒤에야 mc.options.keyMappings 에 보이므로 로드 · 접속 · tick 에서
//     기다렸다가 적용한다 (VoiceSettingsKey_Client_v1 · HotkeyLayout_Client_v1 과 같은 방식).
(() => {
  var TAG = '[ArmourersKeys] '
  var UNKNOWN_KEY_NAME = 'key.keyboard.unknown'
  var Z_KEY_NAME = 'key.keyboard.z'
  var OPEN_NAME = 'key.armourers_workshop.open-wardrobe'
  var UNDO_NAME = 'key.armourers_workshop.undo'
  var OPEN_DEFAULT = 'key.keyboard.p'
  var EXPECTED = 2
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
  var KeyModifier = null
  try { KeyModifier = Java.loadClass('net.neoforged.neoforge.client.settings.KeyModifier') } catch (e3) { KeyModifier = null }

  var SHIFT = null
  if (KeyModifier) {
    try { SHIFT = KeyModifier.SHIFT } catch (e4) { SHIFT = null }
    if (!SHIFT) { try { SHIFT = KeyModifier.valueOf('SHIFT') } catch (e5) { SHIFT = null } }
  }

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
    try { k = InputConstants.getKey(String(name)) } catch (e1) { k = null }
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

  // 현재 수식키 이름 (NONE · SHIFT · CONTROL · ALT)
  function modifierNameOf(km) {
    var n = ''
    try {
      var mod = km.getKeyModifier()
      if (mod) { n = String(mod.name()) }
    } catch (e1) { n = '' }
    return n
  }

  // 반환값: 이번 실행에서 할 일을 마쳤으면 true (바꿈 · 이미 정상 · 충분히 기다림)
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
    var zKey = keyObj(Z_KEY_NAME)

    var found = 0
    var changed = false
    var anyError = false
    var i = 0
    var m = null
    var name = ''
    var cur = ''
    var curMod = ''

    for (i = 0; i < mappings.length; i++) {
      m = mappings[i]
      if (!m) continue
      name = ''
      try { name = String(m.getName()) } catch (e4) { continue }

      // 옷장 열기 — 모드 기본 P 로 남아 있으면 해제
      if (name === OPEN_NAME) {
        found++
        cur = baseKeyName(m)
        if (cur !== OPEN_DEFAULT) continue
        try {
          m.setKey(unknown)
          changed = true
          log('키 해제: ' + name + ' (' + cur + ' → ' + UNKNOWN_KEY_NAME + ')')
        } catch (e5) {
          anyError = true
          if (!errLogged) { errLogged = true; console.error(TAG + '키 해제 실패: ' + name + ' — ' + e5) }
        }
        continue
      }

      // 되돌리기 — Shift + Z
      if (name === UNDO_NAME) {
        found++
        cur = baseKeyName(m)
        curMod = modifierNameOf(m)
        if (cur === Z_KEY_NAME && curMod === 'SHIFT') continue
        // unknown 이거나 Z(수식키 무관)일 때만 바꾼다 · 유저가 Z 가 아닌 다른 키로 바꿨으면 그대로 둔다
        if (cur !== UNKNOWN_KEY_NAME && cur !== Z_KEY_NAME) {
          log('되돌리기 키가 유저 지정 키라 그대로 둡니다: ' + cur + (curMod && curMod !== 'NONE' ? ':' + curMod : ''))
          continue
        }
        if (!zKey || !SHIFT) {
          anyError = true
          if (!errLogged) {
            errLogged = true
            console.error(TAG + 'Shift+Z 되돌리기 키를 지정할 수 없습니다. (zKey=' + (!!zKey) + ' · SHIFT=' + (!!SHIFT) + ')')
          }
          continue
        }
        var before = cur + (curMod && curMod !== 'NONE' ? ':' + curMod : '')
        try {
          m.setKeyModifierAndCode(SHIFT, zKey)
          changed = true
          log('되돌리기 키 지정: ' + name + ' (' + before + ' → ' + Z_KEY_NAME + ':SHIFT)')
        } catch (eU) {
          anyError = true
          if (!errLogged) { errLogged = true; console.error(TAG + '되돌리기 키 지정 실패: ' + name + ' — ' + eU) }
        }
        continue
      }
    }

    // Armourer's Workshop 키매핑이 아직 등록되지 않았으면 다음 tick 에 다시 본다
    if (found < EXPECTED) {
      tryCount++
      if (tryCount >= MAX_TRIES) {
        if (found > 0 && changed && !anyError) saveMapping(opts)
        log('Armourer\'s Workshop 키매핑을 찾지 못해 이번 실행에서는 넘어갑니다. (찾은 키 ' + found + '/' + EXPECTED + ')')
        done = true
        return true
      }
      return false
    }

    if (anyError) {
      tryCount++
      if (tryCount >= MAX_TRIES) {
        log('Armourer\'s Workshop 키 설정을 끝내지 못했습니다. (오류)')
        done = true
        return true
      }
      return false
    }

    if (changed) {
      saveMapping(opts)
    } else {
      log('Armourer\'s Workshop 키 설정 이미 정상 (변경 없음 · ' + found + '개 확인)')
    }
    done = true
    return true
  }

  function saveMapping(opts) {
    if (KeyMapping) { try { KeyMapping.resetMapping() } catch (e8) {} }
    try { opts.save() } catch (e9) { console.error(TAG + 'options.txt 저장 실패: ' + e9) }
    log('Armourer\'s Workshop 키 정리 완료 (되돌리기 Shift+Z) · options.txt 저장')
  }

  try {
    if (!applyOnce()) log('Armourer\'s Workshop 키매핑이 아직 등록 전 — 접속 후 다시 확인합니다.')
  } catch (eLoad) {
    console.error(TAG + '초기 키 정리 실패: ' + eLoad)
  }

  try {
    if (ClientEvents.loggedIn) {
      ClientEvents.loggedIn(event => {
        try { applyOnce() } catch (eL) { console.error(TAG + '접속 후 키 정리 실패: ' + eL) }
      })
    }
  } catch (eRegL) {}

  try {
    ClientEvents.tick(event => {
      if (done) return
      tickN++
      if (tickN % 10 !== 0) return
      try { applyOnce() } catch (eT) {
        if (!errLogged) { errLogged = true; console.error(TAG + 'tick 키 정리 실패: ' + eT) }
      }
    })
  } catch (eRegT) {}
})()
