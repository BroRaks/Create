// kubejs/startup_scripts/ItemRename_Shared_v1.js
// ══════════════════════════════════════════════════════════════════════
//  /이름변경 — 손에 든 아이템의 이름을 바꾸는 전용 UI (서버·클라 공용 정의)
//
//  v1 (2026-12-19) — 새 기능
//    · 예전 모루(AnvilMenu)를 서버에서 막아 두어 아이템 이름을 바꿀 수 없게 되자,
//      형락님 요청으로 만든 전용 이름 변경창.
//      "/이름변경" → UI 가 뜨고 입력칸에 글자를 적으면 바뀐다.
//    · 이름은 1.21.1 의 DataComponents.CUSTOM_NAME (Component.literal) 으로 붙인다.
//      강화(fsys_enh) · 등급(fsys_grade) · 각인(fsys_seal*) 은 custom_data 에 따로 있어
//      아이템 이름을 바꿔도 그대로다. Tooltip_Client_v1 은 getHoverName() 을 읽어
//      "+5 <이름>" 처럼 강화 단계를 이름 앞에 붙여 그린다.
//    · 이름 규칙 (cleanName):
//        - § 서식 코드(§a · §l …)와 & 색상 코드(&a · &l · &#RRGGBB)는 지운다
//        - 제어문자(\n · \r · \t · NUL …)는 공백으로 바꾼다 (툴팁 줄 위조 방지)
//        - 앞뒤 공백 정리 · 연속 공백 하나로
//        - 최대 32자 (서로게이트 쌍을 자르지 않는다)
//    · 패킷 칸은 '|' · '%' · '~' 를 esc() 로 감싸 한 줄로 나른다 (VoiceGroup 과 같은 규칙)
//
// 필요:
//   kubejs/startup_scripts/ItemRename_Shared_v1.js   ← 이 파일 (게임 재시작 필요)
//   kubejs/server_scripts/ItemRename_Server_v1.js
//   kubejs/client_scripts/ItemRename_Client_v1.js
//   textures : kubejs:textures/gui/party_parchment/ (frame · close · close_hover) 재사용
// ══════════════════════════════════════════════════════════════════════
global.ItemRenameShared = (function () {
  var VERSION = 1

  // 채널 (서버·클라가 같은 상수 이름을 쓴다 — 채널 대조 검사가 이 표현을 그대로 맞춘다)
  var PACKET_OPEN = 'ir:open'      // 서버 → 클라 (이름 변경창 열기 · 현재 아이템 정보)
  var PACKET_ACT = 'ir:act'        // 클라 → 서버 (적용 · 초기화 · 닫기)
  var PACKET_RESULT = 'ir:result'  // 서버 → 클라 (성공/실패 · 안내 문구)

  // 동작 이름 — 서버·클라가 같은 문자열을 쓴다
  var ACT = {
    APPLY: 'apply',   // name = 새 이름 (이미 cleanName 으로 다듬은 값)
    RESET: 'reset',   // CUSTOM_NAME 제거 (원래 이름으로)
    CLOSE: 'close'    // 창 닫기 (세션 정리)
  }

  var MAX_LEN = 32                 // 최대 글자 수 (코드 포인트 기준)
  var SESSION_MS = 5 * 60 * 1000   // 열어 둔 창의 유효 시간 5분
  var PREFIX = '[이름변경] '

  // ───────────────────────── 글자 ─────────────────────────
  // 서로게이트 쌍(이모지 등)을 반으로 자르지 않고 앞에서 max 글자까지 자른다
  function cutCodePoints(s, max) {
    var out = ''
    var n = 0
    var i = 0
    var n0 = s.length
    var lim = Math.max(0, Math.floor(Number(max) || 0))
    while (i < n0 && n < lim) {
      var c = s.charCodeAt(i)
      var take = 1
      if (c >= 0xD800 && c <= 0xDBFF && i + 1 < n0) {
        var d = s.charCodeAt(i + 1)
        if (d >= 0xDC00 && d <= 0xDFFF) take = 2
      }
      out += s.substring(i, i + take)
      i += take
      n++
    }
    return out
  }

  // 글자 수 (코드 포인트) — 서로게이트 쌍 하나를 1자로 센다
  function nameLen(text) {
    var s = String(text === undefined || text === null ? '' : text)
    var n = 0
    var i = 0
    while (i < s.length) {
      var c = s.charCodeAt(i)
      if (c >= 0xD800 && c <= 0xDBFF && i + 1 < s.length) {
        var d = s.charCodeAt(i + 1)
        if (d >= 0xDC00 && d <= 0xDFFF) i += 2
        else i += 1
      } else {
        i += 1
      }
      n++
    }
    return n
  }

  // 아이템 이름 정리 — 색상 코드·제어문자 제거, 공백 정리, 32자 제한
  function cleanName(text) {
    var s = String(text === undefined || text === null ? '' : text)
    // 1) Minecraft 서식 코드 (§a · §l …) 와 홀로 남은 §
    s = s.replace(/§[0-9a-fk-orx]/gi, '')
    s = s.replace(/§/g, '')
    // 2) 플러그인식 & 색상 코드 (&a · &l · &#RRGGBB) — Component.literal 은 & 를 해석하지 않지만
    //    다른 모드/채팅 표시에서 색으로 보이지 않게 미리 지운다
    s = s.replace(/&#[0-9a-fA-F]{6}/g, '')
    s = s.replace(/&[0-9a-fk-orx]/gi, '')
    // 3) 제어문자 (\n · \r · \t · NUL · DEL …) → 공백 (툴팁 줄바꿈·가짜 로어 방지)
    s = s.replace(/[\u0000-\u001f\u007f]+/g, ' ')
    // 4) 연속 공백 하나로 · 앞뒤 공백 정리
    s = s.replace(/ +/g, ' ')
    s = s.replace(/^\s+|\s+$/g, '')
    // 5) 최대 32자 (자른 뒤 끝 공백이 남지 않게 한 번 더 정리)
    s = cutCodePoints(s, MAX_LEN)
    s = s.replace(/\s+$/g, '')
    return s
  }

  // 공백만 있는지 (빈 이름 판정)
  function isBlankName(text) {
    return cleanName(text) === ''
  }

  // 패킷 한 칸에 안전하게 넣기 — cleanText 후 % | ~ 를 이스케이프
  function esc(text) {
    var s = String(text === undefined || text === null ? '' : text)
    s = s.replace(/§[0-9a-fk-orx]/gi, '')
    s = s.replace(/§/g, '')
    s = s.replace(/[\u0000-\u001f\u007f]/g, ' ')
    s = s.replace(/%/g, '%25')
    s = s.replace(/\|/g, '%7C')
    s = s.replace(/~/g, '%7E')
    return s
  }

  function unesc(text) {
    var s = String(text === undefined || text === null ? '' : text)
    s = s.replace(/%(25|7c|7e)/gi, function (m, code) {
      var c = String(code).toLowerCase()
      if (c === '25') return '%'
      if (c === '7c') return '|'
      return '~'
    })
    return s
  }

  return {
    VERSION: VERSION,
    PACKET_OPEN: PACKET_OPEN,
    PACKET_ACT: PACKET_ACT,
    PACKET_RESULT: PACKET_RESULT,
    ACT: ACT,
    MAX_LEN: MAX_LEN,
    SESSION_MS: SESSION_MS,
    PREFIX: PREFIX,
    cutCodePoints: cutCodePoints,
    nameLen: nameLen,
    cleanName: cleanName,
    isBlankName: isBlankName,
    esc: esc,
    unesc: unesc
  }
})()
