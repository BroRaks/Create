// kubejs/startup_scripts/UiLoading_Shared_v1.js
// ⏳ 커스텀 UI 로딩 화면 — 공용 정의 (v1 · 2026-12-22)
//
//   사용자 요청: "UI 로딩 화면" (상점/우편함/거래소 등 서버 패킷 응답 후
//                열리는 커스텀 UI에 로딩 표시 · 5초 타임아웃 안내+닫기)
//
// ── 규칙 ─────────────────────────────────────────────────────────
//   · 화면을 여는 요청(탭·카드·ESC 메뉴 버튼·명령 전송)을 보내는 순간
//     클라이언트가 로딩 화면을 먼저 띄운다. 서버 응답 패킷이 도착해
//     실제 화면이 열리면 그 화면이 로딩 화면을 자동으로 교체한다
//     (각 화면의 기존 setScreen 동작 그대로 — 레이아웃/틀 변경 없음).
//   · 5초(TIMEOUT_MS) 안에 응답이 없으면 "응답이 늦어지고 있어요" 안내와
//     [닫기] 버튼을 보여 준다. ESC/닫기는 언제나 동작한다.
//   · 이미 즉시 열리는 화면은 대상이 아니다:
//       - RRPG 대륙지도: 화면을 먼저 열고 상태가 채워짐 (자체 표시 있음)
//       - 지도(Map) 타일: '지도 데이터를 불러오는 중...' 자체 표시 있음
//       - 메뉴/능력치/스킬/도감: 클라이언트 즉시 열림 (서버 응답 대기 없음)
//       - 파티/그룹 보이스: 기존 pendingOpen(3초 뒤 빈 화면) 유지 + 로딩만 추가
//   · 채팅에 직접 입력한 명령(/상점 등)은 클라이언트가 전송 시점을 알 수
//     없어 로딩이 뜨지 않는다 (탭/카드/버튼 경로는 전부 뜬다).
//
//   채널 없음 (클라이언트 전용). startup 파일이라 바꾸면 게임 "재시작" 필요.
//   Rhino 규칙: var 만 · 화살표 함수/템플릿 금지.
global.UiLoading = (function () {
  var VERSION = 1
  var TIMEOUT_MS = 5000

  // 명령 첫 단어 → 로딩 제목. 여기 없는 명령은 로딩을 띄우지 않는다.
  var COMMAND_TITLES = {
    '상점': '상점',
    '우편함': '우편함',
    '거래소': '거래소',
    '경매': '거래소',
    '출석': '출석',
    '랭킹': '랭킹',
    '파티': '파티',
    '생활': '생활',
    '프로필': '프로필',
    '청크': '영토 보호',
    '이름변경': '이름변경',
    '메뉴': '메뉴',
    '그룹': '그룹 보이스',
    '강화': '강화',
    '각인': '각인',
    '감정': '감정'
  }
  // 직접 패킷으로 여는 경로 → 로딩 제목
  var CHANNEL_TITLES = {
    'life:request_open': '생활',
    'shop:refresh': '상점'
  }

  // 클라 다리 그릇 — UiLoading_Client_v1.js 가 채운다 (show/hide/isShowing)
  var cli = {}

  function titleOfCommand(cmd) {
    var c = String(cmd === undefined || cmd === null ? '' : cmd)
    if (c.charAt(0) === '/') c = c.substring(1)
    var sp = c.indexOf(' ')
    var head = sp >= 0 ? c.substring(0, sp) : c
    var t = COMMAND_TITLES[head]
    return t === undefined ? '' : t
  }
  // 명령을 보내기 직전에 각 화면의 runCommand 가 부른다 (한 줄 훅)
  function beforeCommand(cmd) {
    var t = titleOfCommand(cmd)
    if (!t) return false
    if (cli && typeof cli.show === 'function') {
      try { return !!cli.show(t) } catch (e) { return false }
    }
    return false
  }
  function beforeChannel(channel) {
    var t = CHANNEL_TITLES[String(channel || '')]
    if (!t) return false
    if (cli && typeof cli.show === 'function') {
      try { return !!cli.show(t) } catch (e) { return false }
    }
    return false
  }
  function show(title) {
    if (cli && typeof cli.show === 'function') {
      try { return !!cli.show(String(title || '')) } catch (e) { return false }
    }
    return false
  }
  function hide() {
    if (cli && typeof cli.hide === 'function') {
      try { return !!cli.hide() } catch (e) { return false }
    }
    return false
  }

  return {
    VERSION: VERSION,
    TIMEOUT_MS: TIMEOUT_MS,
    COMMAND_TITLES: COMMAND_TITLES,
    CHANNEL_TITLES: CHANNEL_TITLES,
    titleOfCommand: titleOfCommand,
    beforeCommand: beforeCommand,
    beforeChannel: beforeChannel,
    show: show,
    hide: hide,
    cli: cli
  }
})()
