// kubejs/startup_scripts/ItemCleanup_Shared_v1.js
// 🧹 바닥 청소 배너 — 서버(ItemCleanup_Server_v1)·클라(ItemCleanup_Client_v1) 공용 정의
//
// 형락님 요청(2026-12-20): 청소 알림을 채팅창 대신 "핫바 위 반투명 가로 배너"로.
//   · 사진과 같은 2줄 구성 — 1줄 제목(시안색) · 2줄 부제(흰색), 중앙 정렬
//   · 카운트다운 10 · 5 · 3 · 2 · 1초에 알림음(블록 노트 '플링') — 10·5초 1.0,
//     3초 1.1 · 2초 1.2 · 1초 1.35 로 점점 높아진다. 30초 예고에는 소리가 없다.
//
// 이 파일은 startup 스크립트라서, 넣은 뒤 게임을 한 번 "재시작"해야 적용됩니다.
//   startup_scripts/ItemCleanup_Shared_v1.js   ← 이 파일 (채널 · 색 · 배치 · 문구 · 소리)
//   server_scripts/ItemCleanup_Server_v1.js    (주기 · 카운트다운 · 훑기 · 보호 · /청소)
//   client_scripts/ItemCleanup_Client_v1.js    (RenderGuiEvent$Post 배너 그리기 · 만료/페이드)
global.ItemCleanupShared = (function () {
  var VERSION = 1

  // ── 채널 (서버 → 클라) ────────────────────────────────────────
  //   서버가 sendData, 클라가 NetworkEvents.dataReceived 로 받는다.
  //   payload: { kind: 'countdown' | 'done' | 'error', sec: 남은 초, title: 제목, sub: 부제 }
  var CHANNEL = 'cleanup:banner'

  var KIND = {
    COUNTDOWN: 'countdown',
    DONE: 'done',
    ERROR: 'error'
  }

  // ── 색 (ARGB) ────────────────────────────────────────────────
  //   사진처럼 어두운 반투명 띠(0x88000000) 위에 시안 제목 · 흰색 부제.
  //   완료는 연두/민트, 오류는 붉은색.
  var COLORS = {
    bg: (0x88000000 | 0),
    titleWarn: (0xFF7FE3FF | 0),   // 하늘색/시안 — 카운트다운 제목
    titleDone: (0xFF7DF2B0 | 0),   // 연두/민트 — 청소 완료
    titleError: (0xFFFF8080 | 0),  // 붉은색 — 청소 오류
    sub: (0xFFF4F8FC | 0)          // 흰색 — 2줄 부제
  }

  // ── 배치 (GUI 단위 px) ───────────────────────────────────────
  //   화면 맨 아래에서 TOP_FROM_BOTTOM 만큼 위 = 핫바(바닥 22px) · 체력 · 경험치 줄 위의 빈 자리.
  //   좌우 MARGIN_X 만 남기고 화면 전체 폭으로 깔리는 가로 띠.
  var LAYOUT = {
    MARGIN_X: 4,
    HEIGHT: 32,
    TOP_FROM_BOTTOM: 88,
    TITLE_DY: 5,
    SUB_DY: 18,
    PAD_X: 8
  }

  // ── 표시 시간 (ms) ───────────────────────────────────────────
  var TIMING = {
    FADE_IN_MS: 180,     // 처음 나타날 때 알파 페이드 인
    DONE_SHOW_MS: 4500,  // 청소 완료 배너가 보이는 시간
    FADE_OUT_MS: 600,    // 사라지기 직전 부드럽게 페이드 아웃
    ERROR_SHOW_MS: 5000  // 오류 배너가 보이는 시간
  }

  // ── 알림음 ───────────────────────────────────────────────────
  //   10 · 5 · 3 · 2 · 1초에만 소리 — 그 밖의 초(30 · 60 · 4 · 0 완료 등)에는 없다.
  //   소리는 서버가 플레이어에게 playNotifySound(SoundEvent, SoundSource, vol, pitch) 로 보낸다.
  var SOUND_ID = 'minecraft:block.note_block.pling'
  var SOUND_VOL = 1.0
  var SOUND_PITCH = { '10': 1.0, '5': 1.0, '3': 1.1, '2': 1.2, '1': 1.35 }

  // ── 문구 ─────────────────────────────────────────────────────
  var TITLE_DONE = '청소 완료'
  var TITLE_ERROR = '청소 오류'
  // 사진의 부제와 같은 모양 — 이 서버는 바닥 아이템(minecraft:item)만 정리하므로 그렇게 적는다.
  var SUB_COUNTDOWN = '바닥 아이템이 사라집니다 (방금 떨어진 아이템 · 귀중품 · 강화 장비 · Create 기계 위 제외)'
  var SUB_ERROR = '정리 중 오류가 났습니다. 서버 로그를 확인해 주세요.'

  function countdownTitle(sec) {
    var n = Math.floor(Number(sec))
    if (!(n > 0)) n = 0
    return '청소 ' + n + '초 전'
  }

  function countdownSub() { return SUB_COUNTDOWN }
  function doneTitle() { return TITLE_DONE }
  function errorTitle() { return TITLE_ERROR }
  function errorSub() { return SUB_ERROR }

  // 그 초에 울릴 알림음 피치 (0 = 소리 없음)
  function soundPitch(sec) {
    var k = String(sec)
    if (!Object.prototype.hasOwnProperty.call(SOUND_PITCH, k)) return 0
    var p = Number(SOUND_PITCH[k])
    return (p > 0 && isFinite(p)) ? p : 0
  }

  function hasCountdownSound(sec) { return soundPitch(sec) > 0 }

  return {
    VERSION: VERSION,
    CHANNEL: CHANNEL,
    KIND: KIND,
    COLORS: COLORS,
    LAYOUT: LAYOUT,
    TIMING: TIMING,
    SOUND_ID: SOUND_ID,
    SOUND_VOL: SOUND_VOL,
    SOUND_PITCH: SOUND_PITCH,
    countdownTitle: countdownTitle,
    countdownSub: countdownSub,
    doneTitle: doneTitle,
    errorTitle: errorTitle,
    errorSub: errorSub,
    soundPitch: soundPitch,
    hasCountdownSound: hasCountdownSound
  }
})()
