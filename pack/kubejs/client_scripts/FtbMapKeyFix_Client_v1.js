// kubejs/client_scripts/FtbMapKeyFix_Client_v1.js
// T 키 = FTB Chunks 기본 청크 점유 화면(ChunkScreen) 열기 (claim_manager)
//   · 2026-12-20 전환: T 키를 누르면 우리 커스텀 창이 아니라 FTB Chunks 의 기본 청크 점유 화면
//     (dev.ftb.mods.ftbchunks.client.gui.ChunkScreen.openChunkScreen) 이 바로 열린다.
//     Chunk_Client_v1.js 의 ScreenEvent$Opening 가드는 제거됐고, FTB 키매핑 key.ftbchunks.claim_manager 가
//     T 에 묶여 있으면 FTB 가 직접 ChunkScreen 을 띄운다(Caps Lock 등 modifiers 로 씹힐 때는
//     Chunk_Client_v1.js 가 GLFW T 를 직접 보고 openChunkScreen() 을 호출하는 폴백을 담당).
//   · 기존에는 T 가 key.ftbchunks.map(LargeMapScreen, FTB 청크 지도)에 묶여 있어
//     T 를 눌러도 청크 점유 화면이 아니라 FTB 청크 지도가 열렸다.
//     → T 를 claim_manager 로 옮기고 map 은 해제한다.
//     옵션 리셋(v5)이 map=T 로 되돌린 유저도 여기서 바로잡는다.
//     지도 자체는 Xaero 지도(M)가 그대로 담당한다.
// H 키는 이제 제트팩 호버 모드(key.jetpack.toggle_hover.description)가 쓴다 — 여기서 지우지 않는다.
// (2026-12-19 형락님 단축키 정리: J = 제트팩 엔진 · H = 호버 모드 · HotkeyLayout_Client_v1 이 맞춘다)
// TalkingHeads 토글 · Create Kart 오버레이 키는 계속 해제한다.
//
// ⚠ 예전에는 스크립트 로드 시점에 1회만 실행했는데, 그때는 FTB Chunks 의
//   키매핑(key.ftbchunks.claim_manager 등)이 아직 mc.options.keyMappings 에
//   등록되기 전이라 아무것도 못 바꾸고 지나갔다(로컬 options.txt 의 map=T 가
//   그대로 남아 T 를 누르면 FTB 청크 지도가 열림).
//   → 로드 시 1회 + 월드 접속(loggedIn) + tick(키매핑이 보일 때까지 최초 1회)
//     에서 applyKeyFix() 를 실행하고, 한 번 확인·교정하면 applied 로 멈춘다.
//     (유저가 설정에서 나중에 직접 바꾼 키는 다시 덮어쓰지 않는다.)
(() => {
  var TAG = '[FtbMap] '
  var CLAIM_NAME = 'key.ftbchunks.claim_manager'
  var T_KEY_NAME = 'key.keyboard.t'
  var UNKNOWN_KEY_NAME = 'key.keyboard.unknown'
  var CLEAR_NAMES = [
    'key.ftbchunks.map',
    'talkingheads.keybinding.modToggle',
    'key.create_kart.toggle_overlay'
  ]
  var applied = false
  var tickErrLogged = false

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
  if (!InputConstants) {
    console.error(TAG + 'InputConstants 클래스를 찾지 못했습니다.')
    return
  }

  function getUnknownKey() {
    var u = null
    try { u = InputConstants.UNKNOWN } catch (e) { u = null }
    if (!u) {
      try { u = InputConstants.getKey(UNKNOWN_KEY_NAME) } catch (e2) { u = null }
    }
    return u
  }

  // KeyMapping 에 저장된 현재 키 이름 (예: 'key.keyboard.t', 'key.keyboard.unknown')
  function currentKeyName(km) {
    var n = ''
    try { n = String(km.saveString()) } catch (e) { n = '' }
    if (n) return n
    try { n = String(km.getKey().getName()) } catch (e2) { n = '' }
    return n
  }

  // 반환값: claim_manager 키매핑을 발견해 확인(교정 포함)했으면 true, 아직 없으면 false
  function applyKeyFix() {
    if (applied) return true
    var opts = null
    try { opts = mc.options } catch (e) { opts = null }
    if (!opts) return false
    var mappings = null
    try { mappings = opts.keyMappings } catch (e2) { mappings = null }
    if (!mappings) return false

    var tKey = null
    try { tKey = InputConstants.getKey(T_KEY_NAME) } catch (e3) { tKey = null }
    var unknownKey = getUnknownKey()
    if (!tKey || !unknownKey) return false

    var foundClaim = false
    var changed = false
    for (var i = 0; i < mappings.length; i++) {
      var km = mappings[i]
      if (!km) continue
      var name = ''
      try { name = String(km.getName()) } catch (e4) { continue }

      if (name === CLAIM_NAME) {
        foundClaim = true
        if (currentKeyName(km) !== T_KEY_NAME) {
          km.setKey(tKey)
          changed = true
          console.info(TAG + '청크 점유 화면 키 T 로 설정 (claim_manager)')
        }
      } else if (CLEAR_NAMES.indexOf(name) >= 0) {
        var before = currentKeyName(km)
        if (before !== UNKNOWN_KEY_NAME) {
          km.setKey(unknownKey)
          changed = true
          console.info(TAG + '키 해제: ' + name + ' (기존 ' + before + ')')
        }
      }
    }

    if (!foundClaim) return false

    if (changed) {
      if (KeyMapping) {
        try { KeyMapping.resetMapping() } catch (e5) { console.error(TAG + 'resetMapping 실패: ' + e5) }
      }
      try { opts.save() } catch (e6) { console.error(TAG + 'options.txt 저장 실패: ' + e6) }
      console.info(TAG + '키 설정 교정 완료 · options.txt 저장')
    } else {
      console.info(TAG + '키 설정 이미 정상 (변경 없음)')
    }
    applied = true
    return true
  }

  // 1) 스크립트 로드 시점 1회 시도 (키매핑이 이미 등록돼 있으면 여기서 끝난다)
  try {
    var initFound = applyKeyFix()
    if (!initFound) console.info(TAG + 'FTB 청크 키매핑이 아직 등록 전 — 접속 후 재시도합니다.')
  } catch (eInit) {
    console.error(TAG + '초기 키 설정 실패: ' + eInit)
  }

  // 2) 월드 접속 후 1회
  try {
    ClientEvents.loggedIn(event => {
      try { applyKeyFix() } catch (eL) { console.error(TAG + '접속 후 키 설정 실패: ' + eL) }
    })
  } catch (eRegL) {
    console.error(TAG + 'ClientEvents.loggedIn 등록 실패: ' + eRegL)
  }

  // 3) 키매핑이 보일 때까지 tick 에서 최초 1회 확인 (applied 되면 즉시 빠져나간다)
  try {
    ClientEvents.tick(event => {
      if (applied) return
      try { applyKeyFix() } catch (eT) {
        if (!tickErrLogged) { tickErrLogged = true; console.error(TAG + 'tick 키 설정 실패: ' + eT) }
      }
    })
  } catch (eRegT) {
    console.error(TAG + 'ClientEvents.tick 등록 실패: ' + eRegT)
  }
})()
