// kubejs/client_scripts/VoiceActivation_Client_v2.js
// v2 (2026-12-17): Plasmo Voice 2.2.1 대응 — 활성화 설정 칸의 키가 UUID → 이름(String) 으로 바뀌었다.
//                 (2.2.x: getOrCreateActivation(name) · 2.1.x: getActivation(UUID).orElse(null))
// v1 (2026-12-16) — 형락님: "근거리 음성채팅 눌러서 말하기 되어있는거 음성감지로 바꿔줘"
//
// 무엇을 하나
//   · PlasmoVoice(plasmovoice-neoforge-1.21.1-2.1.17) 의 근거리 음성채팅 활성화 방식
//     (ClientActivation.Type: PUSH_TO_TALK / VOICE / INHERIT) 은 '서버 활성화(activation)별'로
//     config/plasmovoice/client.toml 에 저장된다.
//   · 모드가 코드에 박아 둔 기본값이 PUSH_TO_TALK 라서, 새로 설치하면 전부 '눌러서 말하기' 로 시작한다.
//     (ConfigClientActivation 의 configType 기본값 = PUSH_TO_TALK)
//   · 그래서 클라이언트가 켜져 있는 동안, 아직 '눌러서 말하기' 인 근거리 활성화를 '음성 감지(VOICE)' 로
//     바꾸고 client.toml 에 저장한다. 다음부터는 파일에 VOICE 로 남아 있어 그대로 유지된다.
//
// 왜 config 파일을 팩에 넣지 않고 스크립트로 하나
//   · client.toml 은 유저 개인 설정(마이크 장치·볼륨·단축키)이 같이 들어 있는 파일이라,
//     팩에 넣어 배포하면 유저 설정을 통째로 갈아엎게 된다.
//     (pack-builder 의 preserve 목록도 options.txt 처럼 이 파일을 건드리지 않게 되어 있다)
//   · 그래서 파일은 유저 것을 그대로 두고, 실행 중인 값만 바꿔서 저장한다.
//     눌러서 말하기 키를 바꾸는 VoiceMute_Client_v1.js 와 같은 방식이다.
//
// 왜 '한 번만' 바꾸나 — 유저가 직접 고른 값은 덮어쓰지 않는다
//   · 게임 안 설정(음성 설정 → 활성화)에서 유저가 다시 '눌러서 말하기' 로 되돌릴 수 있다.
//     그걸 켤 때마다 되돌리면 스크립트가 유저 선택을 무시하는 셈이다.
//   · 그래서 '이미 처리한 활성화'의 UUID 를 config/plasmovoice/.raks-voice-activation.txt 에 적어 두고,
//     거기에 없는 활성화만 본다. 한 번 처리한 활성화는 그 뒤로 절대 건드리지 않는다.
//   · 패처는 이 파일을 모르므로(manifest 에 없는 파일) 패치·업데이트로 지워지지 않는다.
//
// 타 서버에서는 바꾸지 않는다
//   · 처음 보는 활성화를 묻지 않고 상시 마이크(음성 감지)로 바꾸면, 다른 서버에 접속했을 때도
//     마이크가 상시 켜지는 셈이라 위험하다. 그래서 우리 서버(raks.kro.kr)·싱글·로컬에서만
//     자동 전환하고, 그 밖의 서버에서는 건드리지 않고 '처리함'으로만 기록한다
//     (그 서버에서 음성 감지를 원하면 음성 설정에서 직접 바꾸면 되고, 그 값은 덮지 않는다).
//   · 접속 서버를 확인할 수 없으면 바꾸지 않고 다음 틱에 다시 본다.
//
// 참고
//   · 마이크 음소거 키 M → N 은 VoiceMute_Client_v1.js 가 계속 맡는다. 이 파일은 단축키를 건드리지 않는다.
//   · 근거리(proximity) 활성화만 대상으로 한다. 모드는 근거리 활성화에 INHERIT 를 허용하지 않는다.
//   · 바꾼 뒤에는 게임 안 '음성 설정 → 활성화' 탭에서 '음성 감지' 로 보인다.
//     마이크가 작게 잡히면 그 화면의 임계값(activation threshold, 기본 -30dB)을 내리면 된다.

(function () {
  // 2.2.x 로 올리면 client.toml 의 활성화 설정 칸 이름이 UUID → 이름으로 바뀌어
  // 예전 값이 없는 칸으로 보인다(기본 눌러서 말하기). 그래서 기록 파일 이름을 v2 로 새로 써서
  // 이번 한 번은 다시 '음성 감지' 로 맞춰 준다. 이후 유지은 기존과 같다(한 번 처리한 활성화는 안 건드린다).
  var MARKER_NAME = '.raks-voice-activation-v2.txt'
  var TYPE_PUSH_TO_TALK = 'PUSH_TO_TALK'
  var TYPE_VOICE = 'VOICE'

  var ModClient = null
  try {
    ModClient = Java.loadClass('su.plo.voice.client.ModVoiceClient')
  } catch (e) {
    console.warn('[VoiceActivation] PlasmoVoice 클래스를 찾지 못했습니다: ' + e)
    return
  }

  var TypeCls = null
  try {
    TypeCls = Java.loadClass('su.plo.voice.api.client.audio.capture.ClientActivation$Type')
  } catch (e2) {
    console.warn('[VoiceActivation] ClientActivation$Type 을 찾지 못했습니다: ' + e2)
    return
  }

  // 기록 파일용 API — 막혀 있으면 '기록 없이' 동작한다(그래도 활성화 방식은 바꾼다)
  var File = null
  var FileReader = null
  var BufferedReader = null
  var Files = null
  try {
    File = Java.loadClass('java.io.File')
    FileReader = Java.loadClass('java.io.FileReader')
    BufferedReader = Java.loadClass('java.io.BufferedReader')
    Files = Java.loadClass('java.nio.file.Files')
  } catch (e3) {
    File = null
    FileReader = null
    BufferedReader = null
    Files = null
    //  KubeJS 2101 은 java.io.File · java.nio.file.Files 를 '클래스 필터'로 막는다
    //  (Class is not allowed by class filter!). 이 팩에서는 늘 그렇기 때문에 WARN 을 남기지 않는다.
    //  기록 파일이 없으면 '기록 없이' 동작한다 — 접속할 때마다 한 번 활성화 방식을 VOICE 로 맞춘다(예전과 같다).
    console.info('[VoiceActivation] 파일 API 는 이 KubeJS 버전에서 막혀 있습니다(클래스 필터) — 기록 없이 동작')
  }

  var known = null // { '활성화 UUID': true } — 이미 처리한 활성화
  var ticks = 0
  var passedOnce = false
  var waitWarned = false
  var errorWarned = false
  var saveFails = 0
  var errorFails = 0 // 활성화 처리 중 예외 횟수 (연속) — 백오프 간격 계산용
  var retryAtTick = 0 // 실패 시 이 틱 전에는 다시 시도하지 않는다 (매 틱 재시도·로그 폭주 방지)

  // 우리 서버/싱글/로컬인가 — true/false, 확인 불가면 null
  var McCls = null
  try { McCls = Java.loadClass('net.minecraft.client.Minecraft') } catch (eMc) { McCls = null }
  function onOwnServer() {
    if (!McCls) return null
    try {
      var mc = McCls.getInstance()
      if (!mc) return null
      try { if (mc.hasSingleplayerServer && mc.hasSingleplayerServer()) return true } catch (e0) {}
      var sd = null
      try { sd = mc.getCurrentServer() } catch (e1) { sd = null }
      if (!sd) return null // 아직 접속 정보 없음 — 판단 보류
      var ip = ''
      try { ip = String(sd.ip || '') } catch (e2) { ip = '' }
      ip = ip.toLowerCase().trim()
      if (!ip) return null
      var host = ip.split(':')[0]
      return host === 'raks.kro.kr' || host.endsWith('.raks.kro.kr')
        || host === 'localhost' || host === '127.0.0.1' || host === '::1'
    } catch (e) {
      return null
    }
  }

  function markerFile(inst) {
    if (File == null) return null
    var folder = null
    try {
      folder = inst.getConfigFolder()
    } catch (e) {
      return null
    }
    if (folder == null) return null
    return new File(folder, MARKER_NAME)
  }

  function loadKnown(inst) {
    known = {}
    if (FileReader == null || BufferedReader == null) return

    var file = markerFile(inst)
    if (file == null || !file.isFile()) return

    var reader = null
    try {
      reader = new BufferedReader(new FileReader(file))
      var line = null
      while ((line = reader.readLine()) != null) {
        var text = String(line).trim()
        if (text.length > 0) known[text] = true
      }
    } catch (e) {
      console.warn('[VoiceActivation] 기록 파일을 읽지 못했습니다(빈 기록으로 봅니다): ' + e)
    } finally {
      if (reader != null) {
        try { reader.close() } catch (e2) { /* 무시 */ }
      }
    }
  }

  // known 전체를 파일에 다시 쓴다 (작은 파일이라 통째로 쓰는 편이 단순하다)
  function writeKnown(inst) {
    if (Files == null) return

    var file = markerFile(inst)
    if (file == null) return

    var lines = []
    for (var key in known) {
      if (known[key]) lines.push(key)
    }
    var text = lines.length > 0 ? lines.join('\n') + '\n' : ''

    try {
      // FileWriter/BufferedWriter 의 write·println 은 Rhino 가 write(char) 로 잡아 문자열을 못 쓴다
      Files.writeString(file.toPath(), text)
    } catch (e) {
      // 기록을 못 남겨도 client.toml 에는 이미 VOICE 로 저장되어 있다.
      console.warn('[VoiceActivation] 기록 파일에 쓰지 못했습니다: ' + e)
    }
  }

  function typeName(entry) {
    try {
      var value = entry.value()
      if (value == null) return ''
      return String(value)
    } catch (e) {
      return ''
    }
  }

  function activationName(activation) {
    try {
      return String(activation.getName())
    } catch (e) {
      return String(activation.getId())
    }
  }

  // true = 이번 틱에 처리할 일을 다 봤다 (바꿀 게 없었어도 true)
  function tryApply() {
    var inst = ModClient.INSTANCE
    if (inst == null) return false // 아직 모드 초기화 전

    if (known == null) loadKnown(inst)

    var manager = inst.getActivationManager()
    if (manager == null) return false

    var activations = manager.getActivations()
    if (activations == null || activations.isEmpty()) return false // 서버 접속·활성화 등록 전

    var own = onOwnServer()
    if (own === null) return false // 접속 서버 확인 전에는 마이크 방식을 바꾸지 않는다

    var config = inst.getConfig()
    if (config == null) return false
    var configActivations = config.getActivations()
    if (configActivations == null) return true

    var changed = [] // 이번에 새로 바꿔서 client.toml 저장이 필요한 활성화
    var unchanged = [] // 이미 처리된 상태라 저장 없이 기록만 하면 되는 활성화
    var actFailed = false // 활성화 하나라도 예외로 건너뛰면 백오프 후 다시 본다

    var it = activations.iterator()
    while (it.hasNext()) {
      var activation = it.next()
      var proximity = false
      try {
        proximity = activation.isProximity()
      } catch (e) {
        proximity = false
      }
      if (!proximity) continue // 근거리 활성화만 대상

      // 활성화 단위 예외는 그 활성화만 건너뛴다 — 전체를 던지면 매 틱 처음부터
      // 다시 시도하면서 뒤 활성화까지 영영 처리되지 않는다.
      var id = null
      try {
        id = activation.getId()
      } catch (eId) {
        actFailed = true
        if (!errorWarned) {
          errorWarned = true
          console.error('[VoiceActivation] 활성화 ID 를 읽지 못했습니다: ' + eId)
        }
        continue
      }
      var key = String(id)
      if (known[key]) continue // 이미 처리한 활성화 — 유저가 직접 고른 값도 그대로 둔다

      var activationConfig = null
      try {
        // 2.2.x — 설정 칸이 활성화 이름으로 잡힌다
        if (configActivations.getOrCreateActivation) {
          activationConfig = configActivations.getOrCreateActivation(String(activationName(activation)))
        }
      } catch (e2a) {
        activationConfig = null
      }
      if (activationConfig == null) {
        // 2.1.x — UUID 로 찾는다 (Optional)
        try {
          activationConfig = configActivations.getActivation(id).orElse(null)
        } catch (e2) {
          activationConfig = null
        }
      }
      if (activationConfig == null) continue // 설정 항목이 아직 없으면 다음 틱에 다시 본다

      var entry = null
      try {
        entry = activationConfig.getConfigType()
      } catch (eEntry) {
        actFailed = true
        if (!errorWarned) {
          errorWarned = true
          console.error('[VoiceActivation] 활성화 설정을 읽지 못했습니다: ' + eEntry)
        }
        continue
      }
      if (entry == null) continue

      if (!own) {
        unchanged.push(key) // 타 서버 — 묻지 않고 상시 마이크로 바꾸지 않는다
      } else if (typeName(entry) === TYPE_PUSH_TO_TALK) {
        try {
          entry.set(TypeCls.VOICE)
        } catch (eSet) {
          // 기록하지 않으므로 백오프 뒤 다시 시도한다 (이미 바꾼 다른 활성화는 아래에서 저장된다)
          actFailed = true
          if (!errorWarned) {
            errorWarned = true
            console.error('[VoiceActivation] 음성 감지로 바꾸지 못했습니다: ' + eSet)
          }
          continue
        }
        changed.push({ key: key, entry: entry })
        console.info('[VoiceActivation] "' + activationName(activation) + '" 활성화를 눌러서 말하기 → 음성 감지로 바꿨습니다')
      } else {
        unchanged.push(key) // 이미 음성 감지 등 → 건드리지 않고 기록만
      }
    }

    if (changed.length > 0) {
      try {
        config.save(false) // false = 바로 저장 (비동기 아님). 실패하면 IllegalStateException
        console.info('[VoiceActivation] 음성 감지 설정을 config/plasmovoice/client.toml 에 저장했습니다')
      } catch (e4) {
        // 저장에 실패하면 방금 바꾼 값을 되돌리고 '처리 완료'로 기록하지 않는다
        // → 다음 틱·다음 실행에서 다시 시도한다 (파일에는 아직 PUSH_TO_TALK 이므로 상태가 엇갈리지 않게)
        for (var r = 0; r < changed.length; r++) {
          try { changed[r].entry.set(TypeCls.PUSH_TO_TALK) } catch (e5) { /* 무시 */ }
        }
        saveFails++
        // 매 틱 다시 시도하면 로그가 폭주한다 — 간격을 늘리고, 5번 실패하면 이번 실행에서는 포기
        retryAtTick = ticks + Math.min(1200, 100 * saveFails * saveFails)
        if (saveFails >= 5) {
          console.error('[VoiceActivation] client.toml 저장에 계속 실패해 이번 실행에서는 중단합니다: ' + e4)
        } else {
          console.error('[VoiceActivation] client.toml 저장 실패 (' + saveFails + '/5, 잠시 후 재시도): ' + e4)
        }
        return false
      }
    }

    if (unchanged.length > 0 || changed.length > 0) {
      var i
      for (i = 0; i < unchanged.length; i++) known[unchanged[i]] = true
      for (i = 0; i < changed.length; i++) known[changed[i].key] = true
      writeKnown(inst)
    }

    if (actFailed) {
      // 예외로 건너뛴 활성화가 있다 — 매 틱 다시 던지지 않게 간격을 늘려 가며 재시도
      errorFails++
      retryAtTick = ticks + Math.min(1200, 100 * errorFails * errorFails)
      return false
    }
    errorFails = 0
    return true
  }

  // 서버를 옮겨 다녀도 새 활성화를 처리할 수 있게, 매 틱 확인하되 이미 처리한 것은 바로 건너뛴다.
  ClientEvents.tick(function (event) {
    ticks += 1
    if (saveFails >= 5) return
    if (ticks < retryAtTick) return
    if (passedOnce && ticks % 20 !== 0) return // 적용 뒤에는 새 활성화 확인을 1초에 한 번만

    var ok = false
    try {
      ok = tryApply()
    } catch (e) {
      if (!errorWarned) {
        errorWarned = true
        console.error('[VoiceActivation] 활성화 방식 변경 실패: ' + e)
      }
      // 예외가 계속 나면 매 틱 재시도하지 않게 간격을 늘린다 (최대 60초)
      errorFails++
      retryAtTick = ticks + Math.min(1200, 100 * errorFails * errorFails)
      return
    }

    if (ok) passedOnce = true

    // 활성화 목록은 서버에 들어가서야 채워진다. 그 전까지는 조용히 다시 본다. (30초 뒤 한 번만 알림)
    if (ticks === 600 && !passedOnce && !waitWarned) {
      waitWarned = true
      console.warn('[VoiceActivation] 아직 등록된 근거리 활성화가 없습니다. 서버에 들어가면 적용됩니다.')
    }
  })
})()
