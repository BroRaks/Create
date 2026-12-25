// kubejs/client_scripts/ChunkToggleKey_Client_v1.js
// v1 (2026-12-25) — WorldEdit CUI Multi 청크 토글 키(F4) 할당 해제
//   (형락님: "f4키에있는거 빼버려")
//
// 왜 이 파일이 필요한가
//   · pack/options.txt 의 key_key.worldeditcuimulti.chunk.toggle 를
//     key.keyboard.unknown 으로 바꿔 두었다(새 설치 기본값).
//   · 이미 options.txt 가 있는 유저 PC 는 패처가 보존하므로 F4 할당이 그대로 남는다.
//   · 그래서 실행 중에 F4 로 남아 있는 이 키매핑만 key.keyboard.unknown 으로 풀어 준다
//     (ArmourersKeys_Client_v1 · CarryKey_Client_v1 과 같은 방식).
//   · 유저가 이 기능을 F4 가 아닌 다른 키로 바꿔 두었으면 그대로 둔다.
//   · 기능 자체(청크 표시 토글)는 제거하지 않는다 — 키 할당만 뺀다.
//   · 키매핑은 모드 로드 뒤에야 mc.options.keyMappings 에 보이므로 로드 · 접속 · tick 에서 기다렸다가 적용한다.
(() => {
  var TAG = '[ChunkToggleKey] '
  var NAME = 'key.worldeditcuimulti.chunk.toggle'
  var FROM = 'key.keyboard.f4'
  var UNKNOWN = 'key.keyboard.unknown'
  var MAX_TRIES = 400

  var mc = null
  try { mc = Java.loadClass('net.minecraft.client.Minecraft').getInstance() } catch (e0) { mc = null }
  if (!mc) { console.error(TAG + 'Minecraft 인스턴스를 얻지 못했습니다.'); return }
  var InputConstants = null
  try { InputConstants = Java.loadClass('com.mojang.blaze3d.platform.InputConstants') } catch (e1) { InputConstants = null }
  var KeyMapping = null
  try { KeyMapping = Java.loadClass('net.minecraft.client.KeyMapping') } catch (e2) { KeyMapping = null }

  var done = false
  var tryCount = 0
  var tickN = 0

  function baseKeyName(km) {
    var s = ''
    try { s = String(km.saveString()) } catch (e1) { s = '' }
    if (!s) { try { s = String(km.getKey().getName()) } catch (e2) { s = '' } }
    var c = s.indexOf(':')
    if (c >= 0) s = s.substring(0, c)
    return s
  }

  function applyOnce() {
    if (done) return true
    var opts = null
    try { opts = mc.options } catch (e0) { opts = null }
    if (!opts || !opts.keyMappings || opts.keyMappings.length === 0) return false
    if (!InputConstants) return false
    var unknownKey = null
    try { unknownKey = InputConstants.UNKNOWN } catch (e3) { unknownKey = null }
    if (!unknownKey) { try { unknownKey = InputConstants.getKey(UNKNOWN) } catch (e4) { unknownKey = null } }
    if (!unknownKey) return false

    for (var i = 0; i < opts.keyMappings.length; i++) {
      var m = opts.keyMappings[i]
      if (!m) continue
      var name = ''
      try { name = String(m.getName()) } catch (e5) { continue }
      if (name !== NAME) continue
      var cur = baseKeyName(m)
      if (cur === FROM) {
        try {
          m.setKey(unknownKey)
          if (KeyMapping) { try { KeyMapping.resetMapping() } catch (e6) {} }
          try { opts.save() } catch (e7) { console.error(TAG + 'options.txt 저장 실패: ' + e7) }
          console.info(TAG + '청크 토글 키 해제: ' + cur + ' → ' + UNKNOWN)
        } catch (e8) {
          console.error(TAG + '청크 토글 키 해제 실패: ' + e8)
        }
      } else {
        console.info(TAG + '청크 토글 키 F4 아님 (' + cur + ') — 그대로 둡니다')
      }
      done = true
      return true
    }
    tryCount++
    if (tryCount >= MAX_TRIES) {
      console.info(TAG + '청크 토글 키매핑을 찾지 못해 넘어갑니다.')
      done = true
      return true
    }
    return false
  }

  try { applyOnce() } catch (eLoad) { console.error(TAG + '초기 키 해제 실패: ' + eLoad) }
  try {
    if (ClientEvents.loggedIn) ClientEvents.loggedIn(event => { try { applyOnce() } catch (eL) {} })
  } catch (eRegL) {}
  try {
    ClientEvents.tick(event => {
      if (done) return
      tickN++
      if (tickN % 10 !== 0) return
      try { applyOnce() } catch (eT) {}
    })
  } catch (eRegT) {}
})()
