// kubejs/client_scripts/CarryKey_Client_v1.js
// Carry On 키 = 왼쪽 Shift (2026-12-25 형락님: "carry on 키는 왼쪽 Shift로 해주고")
//
//   · pack/options.txt 기본값은 key.keyboard.left.shift 로 넣어 두었다(신규 설치).
//   · 이미 options.txt 가 있는 유저는 패처가 보존하므로, 키가 '지정 안 함'(unknown)인 경우에만
//     실행 중에 왼쪽 Shift 로 채워 준다. 유저가 다른 키로 바꿔 두었으면 건드리지 않는다.
//   · 웅크리기는 V 라 Shift 와 겹치지 않는다. 왼쪽 Shift 를 쓰는 다른 키(JEI 일시정지,
//     Create shift 수정자, Jade 상세 표시)는 수정자/홀드 맥락이라 Carry(Shift+우클릭, 양손 빈손)와
//     동시에 눌릴 수는 있어도 서로 막지는 않는다.
(() => {
  var TAG = '[CarryKey] '
  var NAME = 'key.carry.desc'
  var WANT = 'key.keyboard.left.shift'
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
    var wantKey = null
    try { wantKey = InputConstants.getKey(WANT) } catch (e3) { wantKey = null }
    if (!wantKey) return false

    for (var i = 0; i < opts.keyMappings.length; i++) {
      var m = opts.keyMappings[i]
      if (!m) continue
      var name = ''
      try { name = String(m.getName()) } catch (e4) { continue }
      if (name !== NAME) continue
      var cur = baseKeyName(m)
      if (cur === UNKNOWN) {
        try {
          m.setKey(wantKey)
          if (KeyMapping) { try { KeyMapping.resetMapping() } catch (e5) {} }
          try { opts.save() } catch (e6) { console.error(TAG + 'options.txt 저장 실패: ' + e6) }
          console.info(TAG + 'Carry 키 지정: ' + cur + ' → ' + WANT)
        } catch (e7) {
          console.error(TAG + 'Carry 키 지정 실패: ' + e7)
        }
      } else {
        console.info(TAG + 'Carry 키 이미 지정됨 (' + cur + ') — 그대로 둡니다')
      }
      done = true
      return true
    }
    tryCount++
    if (tryCount >= MAX_TRIES) {
      console.info(TAG + 'Carry 키매핑을 찾지 못해 넘어갑니다.')
      done = true
      return true
    }
    return false
  }

  try { applyOnce() } catch (eLoad) { console.error(TAG + '초기 키 지정 실패: ' + eLoad) }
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
