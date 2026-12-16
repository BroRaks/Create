// kubejs/client_scripts/VoiceMute_Client_v1.js
// v1 (2026-12-15) — 형락님: "지금 마이크 음소거 버튼 M인데 N으로 바꿔줘"
//
// 왜 options.txt 가 아니라 스크립트인가
//   · 마이크 음소거는 PlasmoVoice(plasmovoice-neoforge-1.21.1-2.1.17) 의 '단축키'라서
//     마인크래프트 키 설정(options.txt)에 없다. PlasmoVoice 는 자기 단축키를
//     config/plasmovoice/client.toml 에 두고, '기본값과 같은 키'는 파일에 기록하지 않는다.
//     (기본값 M 을 쓰는 사람의 client.toml 에는 음소거 항목이 아예 없다 → 파일로는 못 바꾼다.)
//   · options.txt · config/*-client.toml 은 패처가 '보존'하는 파일이라, 팩 기본값을 고쳐도
//     이미 설치한 사람에게는 새 값이 가지 않는다.
//   · 그래서 게임이 켜질 때 한 번, 아직 기본값(M)일 때만 N 으로 바꾼다.
//     직접 다른 키로 바꿔 둔 사람의 단축키는 그대로 둔다(건드리지 않는다).
//   · 파일은 건드리지 않는다(실행 중인 값만 바꾼다). 게임을 다시 켜면 이 스크립트가 또 맞춰 준다.
//
// 참고: options.txt 의 M 은 Xaero 월드맵 열기(gui.xaero_open_map)라서, 음소거와 겹치던 키를 뺀다.
//       N 은 BuildPrint 의 assist(buildprint.assist) 키와 겹친다. (빌드프린트 도구를 들고 있을 때만 동작)

(function () {
  var HOTKEY_NAME = 'key.plasmovoice.general.mute_microphone'
  var GLFW_KEY_M = 77
  var GLFW_KEY_N = 78

  var ModClient = null
  try {
    ModClient = Java.loadClass('su.plo.voice.client.ModVoiceClient')
  } catch (e) {
    console.warn('[VoiceMute] PlasmoVoice 클래스를 찾지 못했습니다: ' + e)
    return
  }

  var TypeCls = null
  try {
    TypeCls = Java.loadClass('su.plo.voice.api.client.config.hotkey.Hotkey$Type')
  } catch (e2) {
    console.warn('[VoiceMute] Hotkey$Type 을 찾지 못했습니다: ' + e2)
    return
  }

  var done = false
  var warned = false
  var ticks = 0
  var stableState = '' // 마지막으로 본 단축키 상태
  var stableCount = 0 // 같은 상태를 연속으로 본 횟수 (1초 간격 확인)

  function typeName(key) {
    try { return String(key.getType()) } catch (e) { return '' }
  }

  // 같은 상태가 3번 연속(≈3초) 보이면 설정 로드가 끝난 값으로 본다.
  // 로드 도중의 일시적인 값을 '유저가 정한 값'으로 오인해 조기 종료하지 않기 위해서다.
  function seenStable(state) {
    if (state === stableState) {
      stableCount += 1
    } else {
      stableState = state
      stableCount = 1
    }
    return stableCount >= 3
  }

  // true 를 돌려주면 더 볼 필요가 없다(바꿨거나, 바꾸지 않기로 정했거나)
  function tryApply() {
    var inst = ModClient.INSTANCE
    if (inst == null) return false

    var hotkeys = inst.getHotkeys()
    if (hotkeys == null) return false

    var hk = hotkeys.getHotkey(HOTKEY_NAME).orElse(null)
    if (hk == null) return false

    var keys = hk.getKeys()
    // 설정 로드 전에는 키 목록이 비어 있거나 null 일 수 있다. 여기서 '끝'으로
    // 처리하면 M → N 이 영영 안 된다 — 로드될 때까지 다시 본다.
    // (유저가 일부러 비워 둔 경우에도 건드리지 않고, 10분 뒤 확인만 멈춘다.)
    if (keys == null || keys.size() === 0) {
      stableState = ''
      stableCount = 0
      return false
    }
    if (keys.size() > 1) return seenStable('multi:' + keys.size()) // 여러 키 조합 = 사용자가 직접 정한 값

    var key = keys.iterator().next()
    var type = typeName(key)
    if (type !== 'KEYSYM') return seenStable('type:' + type) // 마우스 등으로 바꿔 둔 경우 → 그대로 둔다
    var code = key.getCode()
    if (code !== GLFW_KEY_M) return seenStable('code:' + code) // 이미 M 이 아니면 손대지 않는다
    // M 도 로드가 끝나 값이 굳은 뒤에만 바꾼다 (유저 설정이 뒤늦게 덮어쓰는 경우 방지)
    if (!seenStable('code:' + code)) return false

    keys.clear()
    keys.add(TypeCls.KEYSYM.getOrCreate(GLFW_KEY_N))
    hk.resetState()

    console.info('[VoiceMute] 마이크 음소거 키를 M → N 으로 바꿨습니다 (PlasmoVoice 단축키)')
    return true
  }

  ClientEvents.tick(function (event) {
    if (done) return
    ticks += 1
    if (ticks % 20 !== 1) return // 매 틱이 아니라 1초에 한 번만 확인
    if (ticks > 12000) { done = true; return } // 10분 넘게 못 찾으면 이번 실행에서는 포기

    var ok = false
    try {
      ok = tryApply()
    } catch (e) {
      if (!warned) {
        warned = true
        console.error('[VoiceMute] 단축키 변경 실패: ' + e)
      }
      return
    }

    if (ok) {
      done = true
      return
    }

    // PlasmoVoice 설정이 아직 올라오기 전이면 1초 뒤에 다시 본다 (30초쯤 지나면 한 번만 알린다)
    if (ticks >= 600 && !warned) {
      warned = true
      console.warn('[VoiceMute] PlasmoVoice 단축키를 아직 찾지 못했습니다. 계속 다시 시도합니다.')
    }
  })
})()
