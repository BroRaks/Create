// kubejs/client_scripts/ArmourersUndoKey_Client_v1.js
// v3 (2026-12-28) — Armourer's Workshop 되돌리기 = Shift + Z (화면이 열려 있을 때만 보조)
//
// v3 에서 바뀐 것
//   · 되돌리기 키매핑(key.armourers_workshop.undo)을 이제 Shift+Z 로 직접 쓴다.
//       pack/options.txt                          key_key.armourers_workshop.undo:key.keyboard.z:SHIFT
//       ArmourersKeys_Client_v1.js                setKeyModifierAndCode(KeyModifier.SHIFT, key.keyboard.z)
//     NeoForge 1.21.1 KeyMapping 은 수식키 1개를 지원하므로(Shift+Z) 키매핑만으로 동작한다.
//   · v2 처럼 undo 키매핑을 '지정 안 함'으로 강제 해제하지 않는다. (그 강제 해제는 삭제)
//   · 게임 중(화면 없음)에는 AW 키매핑이 되돌리기를 보내므로(InputMotionHandler.sendUndo,
//     수식키가 SHIFT 이면 redo 여부 = Screen.hasControlDown() → Shift+Z 는 되돌리기)
//     이 파일은 아무것도 하지 않는다 — 두 번 보내지 않기 위해서다.
//   · 화면(GUI)이 열려 있을 때만 Shift+Z 를 직접 받아 UndoActionPacket(false) 를 보낸다.
//     AW 키매핑은 KeyConflictContext.IN_GAME 이라 화면이 열리면 isDown() 이 false 가 되어
//     GUI 안에서는 발동하지 않기 때문이다 (v2 가 Ctrl+Shift+Z 로 GUI 안에서도 되돌리기를
//     지원했던 동작을 유지).
//   · 채팅 입력 중에는 무시한다.
(function () {
  var TAG = '[ArmourersUndoKey] '
  var Z_GLFW_KEY = 90
  // GLFW modifiers 비트: SHIFT=1, CONTROL=2 (Caps/Num 비트는 무시)
  var MOD_SHIFT = 1
  var MOD_CONTROL = 2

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
    console.error(TAG + 'Armourer\'s Workshop 패킷 클래스를 찾지 못했습니다 — GUI 안 Shift+Z 되돌리기 보조를 사용할 수 없습니다.')
    return
  }
  var ChatScreenCls = null
  try { ChatScreenCls = Java.loadClass('net.minecraft.client.gui.screens.ChatScreen') } catch (e5) { ChatScreenCls = null }

  var errLogged = false

  function sendUndo() {
    // isRedo=false 고정 — 항상 되돌리기
    NetworkManager.sendToServer(new UndoPacket(false))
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
        if ((mods & MOD_SHIFT) === 0) return
        if ((mods & MOD_CONTROL) !== 0) return // Ctrl+Shift+Z 는 되돌리기 아님
        if (!mc.player) return
        var scr = null
        try { scr = mc.screen } catch (eS) { scr = null }
        if (!scr) return // 게임 중에는 키매핑(ArmourersKeys_Client_v1)이 처리한다
        if (ChatScreenCls) {
          var isChat = false
          try { isChat = !!ChatScreenCls.isInstance(scr) } catch (eN) { isChat = false }
          if (isChat) return
        }
        sendUndo()
      } catch (eI) {
        if (!errLogged) { errLogged = true; console.error(TAG + 'GUI 안 Shift+Z 되돌리기 실패: ' + eI) }
      }
    })
  } catch (eReg) {
    console.error(TAG + 'InputEvent$Key 등록 실패: ' + eReg)
    return
  }

  console.info(TAG + '로드 — Armourer\'s Workshop 되돌리기 Shift+Z (게임 중=키매핑 · GUI 안=이 파일 보조)')
})()
