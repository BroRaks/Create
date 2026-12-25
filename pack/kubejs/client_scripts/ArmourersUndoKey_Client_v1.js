// kubejs/client_scripts/ArmourersUndoKey_Client_v1.js
// v1 (2026-12-25) — Armourer's Workshop 되돌리기 키 Ctrl+Z → Ctrl+Shift+Z
//
// 왜 이 파일이 필요한가
//   · AW 모드 기본 되돌리기 키는 Ctrl+Z 다 (ModKeyBindings: cmd = CONTROL 수식키 + Z).
//     형락님 지시: "컨트롤 z 되돌리기키 컨트롤쉬프트 z로 바꿔줘".
//   · NeoForge/AW 키매핑 수식키는 1개만 지원해 Ctrl+Shift 조합을 키매핑으로 만들 수 없다.
//   · 그래서 AW undo 키매핑 자체는 지정 안 함으로 두고(ArmourersKeys_Client_v1 + options.txt unknown,
//     Ctrl+Z 로는 더 이상 동작하지 않음), 이 스크립트가 Ctrl+Shift+Z 입력을 직접 보고
//     모드 내부 되돌리기 동작(InputMotionHandler.sendUndo)을 그대로 호출한다.
//   · 기존 유저·신규 유저 모두 동일하게 적용된다 (키 설정 파일과 무관).
//   · 화면(채팅·인벤토리 등)이 열려 있을 때는 무시한다. InputEvent$Key 는 화면 없을 때만 온다.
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
  var Handler = null
  try { Handler = Java.loadClass('moe.plushie.armourers_workshop.init.client.InputMotionHandler') } catch (e1) { Handler = null }
  if (!Handler) {
    console.error(TAG + 'Armourer\'s Workshop InputMotionHandler 없음 — Ctrl+Shift+Z 되돌리기를 사용할 수 없습니다.')
    return
  }
  var errLogged = false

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
        var scr = null
        try { scr = mc.screen } catch (eS) { scr = null }
        if (scr) return
        Handler.sendUndo()
      } catch (eI) {
        if (!errLogged) { errLogged = true; console.error(TAG + 'Ctrl+Shift+Z 되돌리기 실패: ' + eI) }
      }
    })
  } catch (eReg) {
    console.error(TAG + 'InputEvent$Key 등록 실패: ' + eReg)
    return
  }

  console.info(TAG + '로드 — Armourer\'s Workshop 되돌리기 Ctrl+Shift+Z (Ctrl+Z 비활성)')
})()
