// kubejs/client_scripts/ZoomFix_Client_v1.js
// Z 홀드 확대 보장 — WI Zoom 키(Z)는 충돌이 없는데도 확대가 안 되는 환경이 있어,
// 키 상태를 직접 읽어 FOV 를 줄이는 방식으로 확실히 동작하게 한다.
//   · Z 를 누르고 있는 동안 FOV 90 → 30 으로 부드럽게, 떼면 원래 FOV 로 복원
//   · 화면(인벤토리·채팅 등)이 열려 있으면 확대하지 않고 즉시 복원
//   · 원래 FOV 값은 확대 시작 시점에 기억하므로 설정에서 바꾼 값도 그대로 돌아온다
(() => {
  var TAG = '[ZoomFix] '
  var GLFW_KEY_Z = 90
  var ZOOM_FOV = 30

  var McMinecraft = Java.loadClass('net.minecraft.client.Minecraft')
  var mc = McMinecraft.getInstance()
  var InputCls = null
  try { InputCls = Java.loadClass('com.mojang.blaze3d.platform.InputConstants') } catch (e) { InputCls = null }

  var zooming = false
  var savedFov = -1
  var curFov = -1
  var warned = false

  function fovOpt() {
    try { return mc.options.fov() } catch (e) { return null }
  }

  function getFov() {
    var o = fovOpt()
    if (!o) return -1
    try { return Math.floor(Number(o.get())) } catch (e) { return -1 }
  }

  function setFov(v) {
    var o = fovOpt()
    if (!o) return
    try { o.set(Math.floor(v)) } catch (e) {}
  }

  function zDown() {
    if (!InputCls) return false
    try {
      var win = mc.getWindow().getWindow()
      return !!InputCls.isKeyDown(win, GLFW_KEY_Z)
    } catch (e) {
      if (!warned) { warned = true; console.error(TAG + '키 상태 읽기 실패: ' + e) }
      return false
    }
  }

  function restore() {
    if (!zooming) return
    zooming = false
    if (savedFov > 0) setFov(savedFov)
    savedFov = -1
    curFov = -1
  }

  try {
    ClientEvents.tick(event => {
      try {
        if (!mc.player || mc.screen) { restore(); return }
        if (zDown()) {
          if (!zooming) {
            savedFov = getFov()
            if (savedFov <= ZOOM_FOV) { savedFov = -1; return }
            curFov = savedFov
            zooming = true
          }
          // 부드럽게 당긴다 (틱마다 남은 차이의 35%)
          curFov = curFov + (ZOOM_FOV - curFov) * 0.35
          if (Math.abs(curFov - ZOOM_FOV) < 0.6) curFov = ZOOM_FOV
          setFov(curFov)
        } else if (zooming) {
          // 떼면 부드럽게 되돌리고, 다 돌아오면 원래 값으로 확정
          curFov = curFov + (savedFov - curFov) * 0.35
          if (Math.abs(curFov - savedFov) < 0.6) { restore(); return }
          setFov(curFov)
        }
      } catch (e) {
        if (!warned) { warned = true; console.error(TAG + '틱 처리 실패: ' + e) }
        restore()
      }
    })
  } catch (eTick) {
    console.error(TAG + 'ClientEvents.tick 등록 실패: ' + eTick)
  }

  console.info(TAG + 'Z 홀드 확대 준비 완료')
})()
