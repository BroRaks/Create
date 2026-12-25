// kubejs/client_scripts/VoiceOverlay_Client_v1.js
// v1 (2026-12-19) — 형락님: "보이스 오버레이 우측 상단으로 바꿔줘"
// v2 (2026-12-26) — 형락님: "미니맵도 오른쪽위로 위치바꾸고 보이스 오버레이 좌측상단으로 바꾸고"
//   · 미니맵이 우측 상단으로 가면서 보이스 오버레이는 좌측 상단(TOP_LEFT)으로 되돌린다.
//   · 기록 파일을 v2 로 바꿔 기존 유저도 한 번만 TOP_LEFT 로 적용하고, 그 뒤 직접 바꾼 값은 덮지 않는다.
//
// 무엇을 하나
//   · PlasmoVoice 2.2.1 의 음성 채팅 HUD 오버레이(말하는 사람 아이콘·이름) 위치는
//     client.toml 의 [overlay] overlay_position 하나다.
//       - su.plo.voice.client.config.VoiceClientConfig#getOverlay()
//         → VoiceClientConfig$Overlay#getOverlayPosition()
//         → su.plo.config.entry.EnumConfigEntry<su.plo.voice.api.client.config.overlay.OverlayPosition>
//       - 값은 enum 이름 그대로: TOP_LEFT(모드 기본값) · TOP_RIGHT · BOTTOM_LEFT · BOTTOM_RIGHT
//         (EnumConfigEntry.serialize() 가 Enum.toString() = 이름을 쓰고, TOML 에는 "TOP_LEFT" 처럼 문자열로 저장된다)
//       - OverlayRenderer 가 매 프레임 getOverlayPosition().value() 를 읽어 위치를 정하므로,
//         값을 바꾸면 게임을 다시 켜지 않아도 바로 좌측 상단으로 그려진다.
//       - OverlayPosition.TOP_LEFT 는 x=4(왼쪽 기준), y=4(위 기준) — 화면 좌측 상단이다.
//   · 모드 기본값과 같은 TOP_LEFT 로 맞춘다.
//     TOP_RIGHT 등 다른 값을 쓰던 사람도 패치 후 첫 실행 때 한 번 TOP_LEFT 로 바꿔 client.toml 에 저장한다.
//   · 같은 [overlay] 의 다른 항목(activation_icon_position = "BOTTOM_CENTER" 등)과
//     [voice] 입력 감도(VoiceThreshold_Client_v1.js)는 건드리지 않는다.
//
// 왜 '한 번만' 바꾸나 — 나중에 사람이 직접 고른 값은 덮지 않는다
//   · 게임 안 음성 채팅 설정(오버레이 → 위치)에서 사람이 다시 우측 상단 등으로 바꿀 수 있다.
//     켤 때마다 TOP_LEFT 로 되돌리면 그 선택을 스크립트가 무시하는 셈이다.
//   · 그래서 config/plasmovoice/.raks-voice-overlay-v2.txt 기록 파일이 없을 때만 적용하고,
//     적용했거나 이미 TOP_LEFT 였음을 확인하면 기록 파일을 만든다. 파일이 있으면 그 뒤로는 절대 건드리지 않는다.
//   · 기록 파일은 패처의 보존 패턴(config/plasmovoice/**) 안이라 패치·업데이트로 지워지지 않는다.
//     (패처가 새로 설치할 때 넣어 주는 pack/config/plasmovoice/client.toml 도 이미 TOP_LEFT 다)
//
// 기록 파일을 어떻게 다루나 — KubeJS 클래스 필터를 피해 간다
//   · KubeJS 2101 의 클래스 필터는 java.io · java.nio 를 막아서 Java.loadClass('java.io.File') 이 실패한다.
//   · 여기서는 클래스를 새로 불러오지 않고, 모드가 이미 돌려준 File 객체(inst.getConfigFolder())의
//     메서드(toPath → resolve → toFile → exists/createNewFile)만 쓴다.
//     KubeJS 의 필터는 '패키지에서 클래스를 불러올 때(CLASS_IN_PACKAGE)'와 '클래스를 인자로 넘길 때'만 막고,
//     이미 만들어진 객체의 메서드 호출(MEMBER)은 허용한다 — VoiceThreshold_Client_v1.js 에서 검증된 방식이다.
//
// 적용 시점
//   · ModVoiceClient.onInitialize → loadConfig() 가 client.toml 을 읽어 저장하고 configFile 까지 세팅한 뒤에야
//     getConfig().getConfigFile() 이 non-null 이 된다. 로드 전에 값을 바꿔 저장하면 유저의 다른 설정을
//     기본값으로 덮을 수 있으므로, configFile 과 overlayPosition 항목이 준비된 뒤에만 진행한다.
//   · 적용 또는 기록 확인이 끝나면 이번 실행에서는 더 이상 매 틱 보지 않는다.
//   · 저장에 실패하면 값을 이전 값으로 되돌리고 기록 파일은 만들지 않은 채, 간격을 늘려 재시도한다(최대 5회).
//   · 기록 파일만 못 만든 경우에는 값이 이미 TOP_LEFT 이므로 다음 확인 때 기록 만들기만 다시 시도한다.

(function () {
  var TARGET_NAME = 'TOP_LEFT'
  var MARKER_NAME = '.raks-voice-overlay-v2.txt'

  var ModClient = null
  try {
    ModClient = Java.loadClass('su.plo.voice.client.ModVoiceClient')
  } catch (e0) {
    console.warn('[VoiceOverlay] PlasmoVoice 클래스를 찾지 못했습니다: ' + e0)
    return
  }

  // EnumConfigEntry<OverlayPosition>#set(OverlayPosition) 에 넘길 enum 값
  var PositionCls = null
  try {
    PositionCls = Java.loadClass('su.plo.voice.api.client.config.overlay.OverlayPosition')
  } catch (eP) {
    console.warn('[VoiceOverlay] OverlayPosition 클래스를 찾지 못했습니다: ' + eP)
    return
  }

  var done = false
  var ticks = 0
  var retryAtTick = 0
  var saveFails = 0
  var markerFails = 0
  var errorFails = 0
  var errorWarned = false
  var waitWarned = false
  var markerWarned = false
  var apiWarned = false

  // TOP_LEFT enum 상수 — static 필드가 안 되면 valueOf 로 한 번 더
  function targetPosition() {
    try {
      var v = PositionCls.TOP_LEFT
      if (v !== null && v !== undefined) return v
    } catch (e1) { /* 아래에서 valueOf 시도 */ }
    try {
      var v2 = PositionCls.valueOf(TARGET_NAME)
      if (v2 !== null && v2 !== undefined) return v2
    } catch (e2) { /* 못 찾음 */ }
    return null
  }

  function readPositionName(entry) {
    try {
      var v = entry.value()
      if (v === null || v === undefined) return ''
      if (typeof v === 'string') return v
      try {
        var n = v.name()
        if (n !== null && n !== undefined) return String(n)
      } catch (eN) { /* name() 이 없으면 문자열로 */ }
      return String(v)
    } catch (e) {
      return ''
    }
  }

  function matchesTarget(entry) {
    return readPositionName(entry) === TARGET_NAME
  }

  // 값을 넣고 실제로 TOP_LEFT 가 됐는지 확인한다. static 필수 값이 안 먹으면 valueOf 로 한 번 더 시도.
  function setPosition(entry, value) {
    try { entry.set(value) } catch (e1) { /* 아래에서 값으로 확인 */ }
    if (matchesTarget(entry)) return true
    try {
      var alt = PositionCls.valueOf(TARGET_NAME)
      if (alt !== null && alt !== undefined) entry.set(alt)
    } catch (e2) { /* 아래에서 확인 */ }
    return matchesTarget(entry)
  }

  function restorePosition(entry, previous) {
    if (previous === null || previous === undefined) return
    try { entry.set(previous) } catch (eR) { /* 되돌리기 실패는 무시 — 저장 실패로 기록하지 않는다 */ }
  }

  // getConfigFolder() 가 돌려준 File 에서 기록 파일 경로를 만든다 (클래스 로드 없이 인스턴스 메서드만)
  function markerOf(folder) {
    if (folder == null) return null
    try {
      var path = folder.toPath()
      if (path == null) return null
      var resolved = path.resolve(MARKER_NAME)
      if (resolved == null) return null
      return resolved.toFile()
    } catch (e) {
      return null
    }
  }

  // true = 기록 있음 · false = 없음 · null = 확인 불가
  function markerExists(folder, marker) {
    try {
      if (!folder.exists()) return false
      return !!marker.exists()
    } catch (e) {
      return null
    }
  }

  function createMarker(folder, marker) {
    try {
      if (!folder.exists()) folder.mkdirs()
      if (!marker.exists()) marker.createNewFile()
      return !!marker.exists()
    } catch (e) {
      return false
    }
  }

  // 기록 파일을 남긴다. 실패하면 간격을 늘려 다시 본다(최대 5회, 그 뒤에는 이번 실행에서 넘어감)
  function markApplied(folder, marker) {
    if (createMarker(folder, marker)) return true
    markerFails += 1
    if (markerFails >= 5) {
      if (!markerWarned) {
        markerWarned = true
        console.warn('[VoiceOverlay] 적용 기록 파일을 만들지 못해 기록 없이 넘어갑니다: ' + MARKER_NAME)
      }
      return true
    }
    retryAtTick = ticks + Math.min(1200, 100 * markerFails * markerFails)
    if (!markerWarned) {
      markerWarned = true
      console.warn('[VoiceOverlay] 적용 기록 파일을 만들지 못했습니다(잠시 후 재시도): ' + MARKER_NAME)
    }
    return false
  }

  // true = 이번 틱에 할 일을 다 봤다 (적용했거나, 이미 기록이 있거나, 이번 실행에서 포기)
  function tryApply() {
    var inst = ModClient.INSTANCE
    if (inst == null) return false

    var folder = null
    try { folder = inst.getConfigFolder() } catch (eF) { folder = null }
    if (folder == null) return false

    var marker = markerOf(folder)
    if (marker == null) {
      if (!apiWarned) {
        apiWarned = true
        console.error('[VoiceOverlay] 기록 파일 경로를 만들지 못해 이번 실행에서는 건너뜁니다.')
      }
      return true
    }

    var exists = markerExists(folder, marker)
    if (exists === null) {
      if (!apiWarned) {
        apiWarned = true
        console.error('[VoiceOverlay] 기록 파일을 확인하지 못해 이번 실행에서는 건너뜁니다.')
      }
      return true
    }
    if (exists) return true // 이미 이 버전을 적용한 기록이 있음 — 유저가 다시 바꾼 값도 그대로 둔다

    var config = null
    try { config = inst.getConfig() } catch (eC) { config = null }
    if (config == null) return false

    var cfgFile = null
    try { cfgFile = config.getConfigFile() } catch (eCF) { cfgFile = null }
    if (cfgFile == null) return false // 아직 client.toml 로드 전 — 다음 틱에 다시 본다

    var overlay = null
    try { overlay = config.getOverlay() } catch (eO) { overlay = null }
    if (overlay == null) return false

    var entry = null
    try { entry = overlay.getOverlayPosition() } catch (eE) { entry = null }
    if (entry == null) return false

    var previousName = readPositionName(entry)
    if (!previousName) return false // 아직 값이 로드되지 않음

    // 이미 TOP_LEFT 면 설정은 건드리지 않고 기록만 남긴다 (새로 설치한 유저: 팩 기본값이 이미 TOP_LEFT)
    if (previousName === TARGET_NAME) {
      if (markApplied(folder, marker)) {
        console.info('[VoiceOverlay] 보이스 오버레이 위치가 이미 ' + TARGET_NAME + ' 입니다. 적용 기록을 남겼습니다 (' + MARKER_NAME + ')')
        return true
      }
      return false
    }

    var target = targetPosition()
    if (target == null) {
      errorFails += 1
      retryAtTick = ticks + Math.min(1200, 100 * errorFails * errorFails)
      if (!errorWarned) {
        errorWarned = true
        console.error('[VoiceOverlay] OverlayPosition.' + TARGET_NAME + ' 값을 찾지 못했습니다')
      }
      return false
    }

    var previousRaw = null
    try { previousRaw = entry.value() } catch (ePR) { previousRaw = null }

    if (!setPosition(entry, target)) {
      errorFails += 1
      retryAtTick = ticks + Math.min(1200, 100 * errorFails * errorFails)
      if (!errorWarned) {
        errorWarned = true
        console.error('[VoiceOverlay] 보이스 오버레이 위치 값을 바꾸지 못했습니다 (현재 ' + previousName + ')')
      }
      return false
    }

    try {
      config.save(false) // false = 바로 저장(동기). 실패하면 IllegalStateException
    } catch (eSave) {
      // 저장에 실패하면 방금 바꾼 값을 되돌리고 '적용 완료'로 기록하지 않는다 → 다음 확인 때 다시 시도
      restorePosition(entry, previousRaw)
      saveFails += 1
      retryAtTick = ticks + Math.min(1200, 100 * saveFails * saveFails)
      if (saveFails >= 5) {
        console.error('[VoiceOverlay] client.toml 저장에 계속 실패해 이번 실행에서는 중단합니다: ' + eSave)
      } else {
        console.error('[VoiceOverlay] client.toml 저장 실패 (' + saveFails + '/5, 잠시 후 재시도): ' + eSave)
      }
      return false
    }

    console.info('[VoiceOverlay] 보이스 오버레이 위치(Overlay Position)를 ' + previousName + ' → ' + TARGET_NAME + ' 로 바꿔 저장했습니다')

    if (markApplied(folder, marker)) return true
    return false
  }

  ClientEvents.tick(function (event) {
    if (done) return
    ticks += 1
    if (saveFails >= 5) return
    if (ticks < retryAtTick) return

    var ok = false
    try {
      ok = tryApply()
    } catch (e) {
      errorFails += 1
      retryAtTick = ticks + Math.min(1200, 100 * errorFails * errorFails)
      if (!errorWarned) {
        errorWarned = true
        console.error('[VoiceOverlay] 보이스 오버레이 위치 적용 중 오류: ' + e)
      }
      return
    }

    if (ok) {
      done = true
      return
    }

    // 설정 로드가 늦어질 때 30초 뒤 한 번만 알린다 (보통은 첫 틱에 이미 준비돼 있다)
    if (ticks === 600 && !waitWarned) {
      waitWarned = true
      console.warn('[VoiceOverlay] 아직 PlasmoVoice 설정이 준비되지 않았습니다. 설정이 준비되면 적용됩니다.')
    }
  })
})()
