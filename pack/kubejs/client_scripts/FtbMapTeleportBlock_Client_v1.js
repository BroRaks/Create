// kubejs/client_scripts/FtbMapTeleportBlock_Client_v1.js
// FTB 청크 지도(LargeMapScreen) 안에서 T 를 누르면 원래 그 지점으로 텔레포트한다(OP 전용).
// 지도 키를 T 로 되돌렸으므로, 지도 안에서 T 를 다시 누르면 텔레포트 대신 지도를 닫는다.
// 우클릭 메뉴·웨이포인트 클릭 텔레포트는 서버 쪽 FTB Chunks jar 패치가 막는다
// (TeleportFromMapPacket 권한 검사를 아무도 못 넘는 레벨로 올려 둠).
(() => {
  var TAG = '[FtbMap] '
  var GLFW_KEY_T = 84
  var warned = false

  var mc = null
  try { mc = Java.loadClass('net.minecraft.client.Minecraft').getInstance() } catch (e0) { mc = null }
  if (!mc) {
    console.error(TAG + 'Minecraft 인스턴스를 얻지 못했습니다.')
    return
  }

  var LargeMapCls = null
  try { LargeMapCls = Java.loadClass('dev.ftb.mods.ftbchunks.client.gui.LargeMapScreen') } catch (e1) { LargeMapCls = null }

  function screenName(scr) {
    if (!scr) return ''
    try { return String(scr.getClass().getName()) } catch (e) {}
    try { return String(scr) } catch (e2) {}
    return ''
  }

  function isLargeMap(scr) {
    if (!scr) return false
    try { if (LargeMapCls && (scr instanceof LargeMapCls)) return true } catch (e) {}
    return screenName(scr).indexOf('LargeMapScreen') >= 0
  }

  function evScreen(event) {
    try { if (event && event.getScreen) return event.getScreen() } catch (e) {}
    try { if (event && event.screen) return event.screen } catch (e2) {}
    return mc.screen || null
  }

  try {
    NativeEvents.onEvent('HIGHEST', 'net.neoforged.neoforge.client.event.ScreenEvent$KeyPressed$Pre', event => {
      try {
        var code = 0
        try { code = Math.floor(Number(event.getKeyCode())) } catch (e) { code = 0 }
        if (code !== GLFW_KEY_T) return
        if (!isLargeMap(evScreen(event))) return
        try { event.setCanceled(true) } catch (e2) {}
        try { mc.setScreen(null) } catch (e3) {
          if (!warned) { warned = true; console.error(TAG + '지도 닫기 실패: ' + e3) }
        }
      } catch (eAll) {
        if (!warned) { warned = true; console.error(TAG + '키 처리 실패: ' + eAll) }
      }
    })
  } catch (eReg) {
    console.error(TAG + 'ScreenEvent$KeyPressed$Pre 등록 실패: ' + eReg)
    return
  }

  console.info(TAG + '지도 안 T 텔레포트 차단 준비 완료 (T = 지도 닫기)')
})()
