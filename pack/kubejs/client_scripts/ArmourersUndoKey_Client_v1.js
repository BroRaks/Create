// kubejs/client_scripts/ArmourersUndoKey_Client_v1.js
// v2 (2026-12-26) — Armourer's Workshop 되돌리기 키 Ctrl+Z → Ctrl+Shift+Z
//
// 왜 이 파일이 필요한가
//   · AW 모드 기본 되돌리기 키는 Ctrl+Z 다 (ModKeyBindings: cmd = CONTROL 수식키 + Z).
//     형락님 지시: "컨트롤 z 되돌리기키 컨트롤쉬프트 z로 바꿔줘".
//   · NeoForge/AW 키매핑 수식키는 1개만 지원해 Ctrl+Shift 조합을 키매핑으로 만들 수 없다.
//   · 그래서 AW undo 키매핑 자체는 지정 안 함으로 두고(아래에서 상시 강제 해제,
//     Ctrl+Z 로는 동작하지 않음), 이 스크립트가 Ctrl+Shift+Z 입력을 직접 본다.
//
// v1 이 안 됐던 이유 (2026-12-26 jar 바이트코드 확인)
//   · v1 은 모드 내부 InputMotionHandler.sendUndo() 를 호출했는데, 그 메서드는
//     Shift 가 눌려 있으면 UndoActionPacket(isRedo=true) 를 보낸다.
//     즉 Ctrl+Shift+Z 를 누르면 되돌리기가 아니라 "다시 실행"이 나갔다.
//   · v2 는 UndoActionPacket(false) 를 직접 만들어 보내 항상 되돌리기만 한다.
//
// 그 밖에
//   · 화면(인벤토리·AW GUI 등)이 열려 있어도 동작한다. 채팅 입력 중일 때만 무시한다.
//   · AW undo 키매핑은 1초마다 확인해 지정 안 함으로 강제 해제한다.
//     (options.txt 복원·수동 재지정으로 Ctrl+Z 가 되살아나는 것을 막는다.
//      ArmourersKeys_Client_v1 의 1회 해제와 별개로 이 파일이 상시 지킨다.)
(function () {
  var TAG = '[ArmourersUndoKey] '
  var Z_GLFW_KEY = 90
  // GLFW modifiers 비트: SHIFT=1, CONTROL=2 (Caps/Num 비트는 무시)
  var MOD_SHIFT = 1
  var MOD_CONTROL = 2
  var UNDO_NAME = 'key.armourers_workshop.undo'
  var UNKNOWN_KEY_NAME = 'key.keyboard.unknown'

  var mc = null
  try { mc = Java.loadClass('net.minecraft.client.Minecraft').getInstance() } catch (e0) { mc = null }
  if (!mc) {
    console.error(TAG + 'Minecraft 인스턴스를 얻지 못했습니다.')
    return
  }
  var UndoPacket = null
  try { UndoPacket = Java.loadClass('moe.plushie.armourers_workshop.builder.network.UndoActionPacket') } catch (e1) { UndoPacket = null }
  var NetworkManager = null
  try { NetworkManager = Java.loadClass('moe.plushie.armourers_workshop.init.platform.NetworkManager') } catch (e2) { NetworkManager = null }
  if (!UndoPacket || !NetworkManager) {
    console.error(TAG + 'Armourer\'s Workshop 패킷 클래스를 찾지 못했습니다 — Ctrl+Shift+Z 되돌리기를 사용할 수 없습니다.')
    return
  }
  var InputConstants = null
  try { InputConstants = Java.loadClass('com.mojang.blaze3d.platform.InputConstants') } catch (e3) { InputConstants = null }
  var KeyMapping = null
  try { KeyMapping = Java.loadClass('net.minecraft.client.KeyMapping') } catch (e4) { KeyMapping = null }
  var ChatScreenCls = null
  try { ChatScreenCls = Java.loadClass('net.minecraft.client.gui.screens.ChatScreen') } catch (e5) { ChatScreenCls = null }

  var errLogged = false
  var tickN = 0

  function sendUndo() {
    // isRedo=false 고정 — Shift 상태와 무관하게 항상 되돌리기
    NetworkManager.sendToServer(new UndoPacket(false))
  }

  // AW undo 키매핑을 지정 안 함으로 강제 해제 (Ctrl+Z 비활성 유지)
  function forceUnbindUndo() {
    var opts = null
    try { opts = mc.options } catch (e0) { opts = null }
    if (!opts) return
    var mappings = null
    try { mappings = opts.keyMappings } catch (e1) { mappings = null }
    if (!mappings) return
    if (!InputConstants) return
    var unknown = null
    try { unknown = InputConstants.UNKNOWN } catch (e2) { unknown = null }
    if (!unknown) { try { unknown = InputConstants.getKey(UNKNOWN_KEY_NAME) } catch (e3) { unknown = null } }
    if (!unknown) return
    for (var i = 0; i < mappings.length; i++) {
      var m = mappings[i]
      if (!m) continue
      var name = ''
      try { name = String(m.getName()) } catch (e4) { continue }
      if (name !== UNDO_NAME) continue
      var cur = ''
      try { cur = String(m.saveString()) } catch (e5) { cur = '' }
      var c = cur.indexOf(':')
      if (c >= 0) cur = cur.substring(0, c)
      if (cur === UNKNOWN_KEY_NAME) return
      try {
        m.setKey(unknown)
        if (KeyMapping) { try { KeyMapping.resetMapping() } catch (e6) {} }
        try { opts.save() } catch (e7) {}
        console.info(TAG + 'AW undo 키매핑 강제 해제: ' + cur + ' → ' + UNKNOWN_KEY_NAME + ' (Ctrl+Z 비활성)')
      } catch (e8) {
        if (!errLogged) { errLogged = true; console.error(TAG + 'AW undo 키 해제 실패: ' + e8) }
      }
      return
    }
  }

  try {
    NativeEvents.onEvent('net.neoforged.neoforge.client.event.InputEvent$Key', function (event) {
      try {
        var key = 0
        var action = 0
        var mods = 0
        try { key = Number(event.getKey()) } catch (eK) { key = 0 }
        if (key !== Z_GLFW_KEY) return
        try { action = Number(event.getAction()) } catch (eA) { action = 0 }
        if (action !== 1) return // GLFW_PRESS 만 (반복/뗌 제외)
        try { mods = Number(event.getModifiers()) || 0 } catch (eM) { mods = 0 }
        if ((mods & MOD_CONTROL) === 0) return
        if ((mods & MOD_SHIFT) === 0) return
        if (!mc.player) return
        // 채팅 입력 중일 때만 무시 (인벤토리·AW GUI 등 다른 화면에서는 동작)
        var scr = null
        try { scr = mc.screen } catch (eS) { scr = null }
        if (scr && ChatScreenCls) {
          var isChat = false
          try { isChat = !!ChatScreenCls.isInstance(scr) } catch (eN) { isChat = false }
          if (isChat) return
        }
        sendUndo()
      } catch (eI) {
        if (!errLogged) { errLogged = true; console.error(TAG + 'Ctrl+Shift+Z 되돌리기 실패: ' + eI) }
      }
    })
  } catch (eReg) {
    console.error(TAG + 'InputEvent$Key 등록 실패: ' + eReg)
    return
  }

  try {
    ClientEvents.tick(function (event) {
      tickN++
      if (tickN % 20 !== 0) return
      try { forceUnbindUndo() } catch (eT) {
        if (!errLogged) { errLogged = true; console.error(TAG + 'AW undo 키 확인 실패: ' + eT) }
      }
    })
  } catch (eRegT) {
    console.error(TAG + 'tick 등록 실패: ' + eRegT)
  }

  console.info(TAG + '로드 — Armourer\'s Workshop 되돌리기 Ctrl+Shift+Z (Ctrl+Z 비활성)')
})()
