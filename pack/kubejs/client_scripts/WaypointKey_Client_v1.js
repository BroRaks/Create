// kubejs/client_scripts/WaypointKey_Client_v1.js
// v1 (2026-12-26) — Xaero's Minimap 새 웨이포인트(웨이포인트 설정) 키 B → 쉼표(,) 로 변경
//   (형락님: "B누르면 웨이포인트 설정나오는거 ,키로 바꿔줘")
//
// 왜 이 파일이 필요한가
//   · pack/options.txt 기본값은 이미 key_gui.xaero_new_waypoint = key.keyboard.comma 다(신규 설치).
//   · 이미 options.txt 가 있는 유저 PC 는 패처가 보존하므로, 미니맵이 빠졌다가 복원되는 사이
//     모드 기본값인 B 로 남아 있는 키매핑이 그대로 남는다. B 는 배낭 열기
//     (key.sophisticatedbackpacks.open_backpack) 키와도 겹친다.
//   · 그래서 실행 중에 B 로 남아 있는 이 키매핑만 key.keyboard.comma 로 바꿔 준다
//     (ChunkToggleKey_Client_v1 · CarryKey_Client_v1 과 같은 방식).
//   · 유저가 이 기능을 B 가 아닌 다른 키(쉼표 포함)로 바꿔 두었거나 지정 안 함으로 두었으면
//     그대로 둔다 — 나중에 직접 다시 지정한 키도 이 스크립트가 되돌리지 않는다.
//   · 쉼표(,)를 쓰는 다른 키매핑은 pack/options.txt 기준 이 기능뿐이라 충돌이 없다.
//   · 키매핑은 모드 로드 뒤에야 mc.options.keyMappings 에 보이므로 로드 · 접속 · tick 에서 기다렸다가 적용한다.
(() => {
  var TAG = '[WaypointKey] '
  var NAME = 'gui.xaero_new_waypoint'
  var FROM = 'key.keyboard.b'
  var WANT = 'key.keyboard.comma'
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
      if (cur === FROM) {
        try {
          m.setKey(wantKey)
          if (KeyMapping) { try { KeyMapping.resetMapping() } catch (e5) {} }
          try { opts.save() } catch (e6) { console.error(TAG + 'options.txt 저장 실패: ' + e6) }
          console.info(TAG + '새 웨이포인트 키 변경: ' + cur + ' → ' + WANT)
        } catch (e7) {
          console.error(TAG + '새 웨이포인트 키 변경 실패: ' + e7)
        }
      } else {
        console.info(TAG + '새 웨이포인트 키 B 아님 (' + cur + ') — 그대로 둡니다')
      }
      done = true
      return true
    }
    tryCount++
    if (tryCount >= MAX_TRIES) {
      console.info(TAG + '새 웨이포인트 키매핑을 찾지 못해 넘어갑니다.')
      done = true
      return true
    }
    return false
  }

  try { applyOnce() } catch (eLoad) { console.error(TAG + '초기 키 변경 실패: ' + eLoad) }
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
