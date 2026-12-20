// kubejs/client_scripts/DodgeRollHud_Client_v1.js
// v1 (2026-12-20) — Bosses'Rise Dodge Roll 충전 표시 UI 제거
//
//   지시: "dodge roll 오른쪽아래에 UI 뜨는거 지워봐"
//   정체: Bosses'Rise(block_factorys_bosses) 롤 충전 대시 아이콘.
//         기본 앵커 HOTBAR_RIGHT(핫바 오른쪽)라 화면 오른쪽 아래에 뜬다.
//         모드 클라이언트 설정 ROLL_GUI
//         ("Will there be a GUI element displaying current roll count",
//          기본 true) 를 false 로 하면 렌더 자체가 꺼진다.
//         롤 기능 자체(키·충전·쿨다운)는 그대로다.
//
//   · 신규 유저: pack/config/block_factorys_bosses-client.toml 에 false 로 들어간다.
//   · 기존 유저: *-client.toml 이 패처에 보존돼서 파일만으론 안 바뀌므로
//     이 스크립트가 한 번만 false 로 바꾸고 저장한 뒤
//     config/.raks-dodge-roll-hud-v1.txt 기록을 남긴다.
//     그 뒤 유저가 설정 파일에서 직접 다시 켜면 덮어쓰지 않는다.
//   · 클라이언트 설정이 아직 로드 전이면 get() 이 던지므로
//     로드 시 · loggedIn · tick 에서 될 때까지 다시 본다.
//     (NewModHotkeys_Client_v1 과 같은 방식)
(() => {
  var TAG = '[DodgeRollHud] '
  var MARKER_NAME = '.raks-dodge-roll-hud-v1.txt'

  var mc = null
  try { mc = Java.loadClass('net.minecraft.client.Minecraft').getInstance() } catch (e0) { mc = null }
  if (!mc) {
    console.error(TAG + 'Minecraft 인스턴스를 얻지 못했습니다.')
    return
  }
  var Cfg = null
  try { Cfg = Java.loadClass('net.unusual.block_factorys_bosses.configuration.ClientConfiguration') } catch (e1) { Cfg = null }
  var JBoolean = null
  try { JBoolean = Java.loadClass('java.lang.Boolean') } catch (e2) { JBoolean = null }
  if (!Cfg || !JBoolean) {
    console.error(TAG + 'BossesRise 클라이언트 설정을 찾지 못했습니다.')
    return
  }

  var done = false
  var tickN = 0
  var attempts = 0
  var errLogged = false

  function log(msg) {
    try { console.info(TAG + msg) } catch (e) {}
  }

  function markerFile() {
    try {
      var base = mc.gameDirectory
      if (!base) return null
      var root = base.toPath()
      if (!root) return null
      var cfg = root.resolve('config')
      if (!cfg) return null
      return cfg.resolve(MARKER_NAME).toFile()
    } catch (e) {
      return null
    }
  }

  function markerExists() {
    var f = markerFile()
    if (!f) return false
    try { return !!f.exists() } catch (e) { return false }
  }

  function writeMarker() {
    var f = markerFile()
    if (!f) return false
    try {
      var dir = f.getParentFile()
      if (dir && !dir.exists()) dir.mkdirs()
      if (!f.exists()) f.createNewFile()
      return !!f.exists()
    } catch (e) {
      return false
    }
  }

  // 반환값: 이번 실행에서 할 일을 마쳤으면 true
  function applyOnce() {
    if (done) return true
    if (markerExists()) {
      done = true
      return true
    }

    var rollGui = null
    try { rollGui = Cfg.ROLL_GUI } catch (e3) { rollGui = null }
    if (!rollGui) return false

    var current = null
    try {
      current = rollGui.get()
    } catch (e4) {
      // 클라이언트 설정 로드 전 — 기록을 남기지 않고 다음 기회에 다시 본다
      return false
    }

    if (current) {
      attempts++
      try {
        rollGui.set(JBoolean.FALSE)
        rollGui.save()
      } catch (e5) {
        if (!errLogged) {
          errLogged = true
          console.error(TAG + 'Dodge Roll UI 끄기 실패: ' + e5)
        }
        // 저장까지 안 되면 기록을 남기지 않는다 (다음 실행에 다시 시도).
        // 단, 이번 세션에서 계속 재시도하지는 않는다.
        if (attempts >= 5) done = true
        return done
      }
      log('Dodge Roll 충전 표시 UI 끔 · 클라이언트 설정 저장')
    } else {
      log('Dodge Roll 충전 표시 UI 이미 꺼짐 (변경 없음)')
    }
    writeMarker()
    done = true
    return true
  }

  try {
    if (!applyOnce()) log('클라이언트 설정 로드 전 — 접속 후 다시 확인합니다.')
  } catch (eLoad) {
    console.error(TAG + '초기 UI 끄기 실패: ' + eLoad)
  }

  try {
    if (ClientEvents.loggedIn) {
      ClientEvents.loggedIn(event => {
        try { applyOnce() } catch (eL) { console.error(TAG + '접속 후 UI 끄기 실패: ' + eL) }
      })
    }
  } catch (eRegL) {}

  try {
    ClientEvents.tick(event => {
      if (done) return
      tickN++
      if (tickN % 10 !== 0) return
      try { applyOnce() } catch (eT) {
        if (!errLogged) { errLogged = true; console.error(TAG + 'tick UI 끄기 실패: ' + eT) }
      }
    })
  } catch (eRegT) {}
})()
