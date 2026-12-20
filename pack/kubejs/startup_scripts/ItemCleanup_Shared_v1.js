// kubejs/startup_scripts/ItemCleanup_Shared_v1.js
// 🧹 바닥 청소 배너 — 서버(ItemCleanup_Server_v1)·클라(ItemCleanup_Client_v1) 공용 정의
//
// 형락님 요청(2026-12-20): 청소 알림을 채팅창 대신 "핫바 위 반투명 가로 배너"로.
//   · 2줄 구성 — 1줄 제목(시안색) · 2줄 부제(흰색), 가운데 정렬
//   · 글자는 굵게(bold)·그림자 없이 한 겹으로만 그린다 (메이플체에서 두 겹으로 겹쳐 보이던 문제 제거)
//   · 배경 폭은 글자 길이에 맞춰(max(제목폭, 부제폭) + 좌우 여백) 컴팩트하게, 글씨도 조금 작게
//   · 표시 타이밍 — 30초 1회 · 20초 1회 · 10초 1회(각 2.5초 표시) · 5·4·3·2·1초 각 1초씩 이어서
//   · 알림음(2026-12-20 조정) — 30초와 5 · 4 · 3 · 2초는 똑같은 음(피치 1.0)으로 알리고,
//     1초에만 피치 1.5 로 확실히 높여 '땡!' 하고 울린다. 20 · 10초와 완료는 무음(배너만).
//
// 이 파일은 startup 스크립트라서, 넣은 뒤 게임을 한 번 "재시작"해야 적용됩니다.
//   startup_scripts/ItemCleanup_Shared_v1.js   ← 이 파일 (채널 · 색 · 배치 · 문구 · 소리)
//   server_scripts/ItemCleanup_Server_v1.js    (주기 · 카운트다운 · 훑기 · 보호 · /청소)
//   client_scripts/ItemCleanup_Client_v1.js    (RenderGuiEvent$Post 배너 그리기 · 만료/페이드)
global.ItemCleanupShared = (function () {
  var VERSION = 2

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
  //   배경 폭은 화면 전체가 아니라 max(제목폭 × TITLE_SCALE, 부제폭 × SUB_SCALE) + PAD_X × 2,
  //   가운데 정렬한다. MARGIN_X 는 화면이 아주 좁을 때만 걸리는 최소 좌우 여백이다.
  var LAYOUT = {
    MARGIN_X: 4,
    HEIGHT: 26,
    TOP_FROM_BOTTOM: 82,
    TITLE_DY: 4,
    SUB_DY: 14,
    PAD_X: 10,
    TITLE_SCALE: 0.88,
    SUB_SCALE: 0.75
  }

  // ── 표시 시간 (ms) ───────────────────────────────────────────
  var TIMING = {
    FADE_IN_MS: 150,       // 처음 나타날 때 알파 페이드 인
    PREVIEW_SHOW_MS: 2500, // 30 · 20 · 10초 예고 — 1회 표시하고 스스로 사라진다
    STEP_SHOW_MS: 1000,    // 5 · 4 · 3 · 2 · 1초 — 1초씩 이어서 (다음 패킷이 이어 받는다)
    DONE_SHOW_MS: 3000,    // 청소 완료 배너가 보이는 시간
    FADE_OUT_MS: 300,      // 예고 · 완료 · 오류가 사라지기 직전 페이드 아웃
    ERROR_SHOW_MS: 5000    // 오류 배너가 보이는 시간
  }

  // ── 알림음 ───────────────────────────────────────────────────
  //   30 · 5 · 4 · 3 · 2 · 1초에만 소리 — 30·5·4·3·2초는 똑같이 1.0, 1초만 1.5 로 올려 '땡!'.
  //   20 · 10초와 완료(0초)에는 소리가 없다 (화면 배너만).
  //   소리는 서버가 플레이어에게 playNotifySound(SoundEvent, SoundSource, vol, pitch) 로 보낸다.
  var SOUND_ID = 'minecraft:block.note_block.pling'
  var SOUND_VOL = 1.0
  var SOUND_PITCH = { '30': 1.0, '5': 1.0, '4': 1.0, '3': 1.0, '2': 1.0, '1': 1.5 }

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
