// kubejs/startup_scripts/Chat_Shared_v1.js
// 💬 채팅창 CH-B 「미니멀 보더리스 플랫」 공용 정의 — **startup 전용** (v1 · 2026-12-30)
//
// KubeJS 1.21 규칙: `global` 의 '키' 는 startup 스크립트에서만 만들 수 있다.
//   그래서 그릇(global.ChatShared)을 여기서 만들고,
//   클라(Chat_Client_v1.js)는 ChatShared.cli.*, 서버(Chat_Server_v1.js)는 ChatShared.srv.* 속성만 채운다.
//
// 담긴 것
//   · 칭호 2색 규칙 — 2026-12-30 등급제 폐지: 색2 없음 = color1 단색 기본(쉬머 없음) · 색2 있음 = color1↔color2 그라데이션 + 흰빛 쉬머
//   · PACKS         — 이모티콘(콘) 팩 목록. 새 팩은 여기 1줄 + textures/gui/chat_con/<id>/ 에 48x48(또는 48x48xN 세로 시트) PNG
//   · 콘 토큰       — 본문 속 보이지 않는 글자 \uE100<pack>:<idx>\uE101 (서버 stripCodes 가 지우지 않는 사설 영역)
//   · 기본 설정값   — raks_chat_prefs.json · 닫힘 오버레이 유지/페이드 시간
//   · ICON          — textures/gui/chat_chb/icons.png 48x48 셀 번호
//
// Rhino 규칙: var 만 · 템플릿 리터럴/화살표 함수 없음.
global.ChatShared = (function () {
  var VERSION = 1

  // ── 칭호 색 규칙 (등급제 폐지 · 2026-12-30) ──────────────────
  //   profile_titles 8번째 칸 = color2 (보조 색, 선택)
  //     · 비어 있음('' · 없음 · 예전 등급 문자열) → color1 단색 기본 칭호 (그라데이션·쉬머 없음)
  //     · 유효한 색 id → color1 ↔ color2 가로 그라데이션 + 1.8초 주기 흰빛 쉬머 스윕 (반짝이는 칭호)
  //   등급별 고정 팔레트·등급 아이콘은 쓰지 않는다.
  //   · 칭호 색 팔레트(28색 · id/한글 이름/hex)는 startup Profile_Shared_v1.js 의 TITLE_COLORS 가 원본이다.
  //     (기존 8색 + red 유지 + 확장 19색 · 2026-12-30) — 서버·클라 모두 그 표를 본다.

  // ── chat_chb/icons.png 48x48 셀 번호 ─────────────────────────
  //   셀 12~16(medal·wand·crown·sparkle·starFour)은 예전 등급 아이콘 자리 — 이제 쓰지 않는다 (아틀라스는 그대로)
  var ICON = {
    chat: 0, smiley: 1, frameCorners: 2, bell: 3, coins: 4, send: 5,
    caretLeft: 6, caretRight: 7, checkCircle: 8, lock: 9, sealCheck: 10, bag: 11,
    x: 17, warning: 18
  }
  var ICON_CELL = 48
  var ICON_COUNT = 19

  // ── 이모티콘(콘) 팩 ───────────────────────────────────────────
  //   file  : textures/gui/chat_con/<id>/ 아래 파일 이름
  //   frames: 1 = 정적 48x48 · 2 이상 = 48x48xN 세로 스프라이트시트 (v = frame*48 로 루프 재생)
  //   fps   : frames >= 2 일 때만 의미 있음 (1~30 · 클라 conFrameOf 가 clamp)
  //   free: true 인 팩은 con_owned 없이도 항상 보유(서버 conHas·conOwnedCsv 가 함께 처리)
  //
  //   2026-12-30 형락님 지시: 예전 정적 콘 3팩(달빛 냥냥콘·기본 반응콘·판타지 모험콘)은 모두 삭제하고
  //   형락님이 보내 준 움직이는 우사기 GIF 4종으로 만든 「우사기콘」 한 팩(4종)만 남긴다.
  //   2027-01-01 형락님 지시 "우사기 이모티콘에 추가" — 보내 준 GIF 3개 중 1000031268(480x270·50프레임)은
  //   04_walk 원본과 전 프레임 픽셀 동일(중복)이라 추가하지 않고, 새 2종(선글라스+금목걸이 · 젓가락 먹방)을 더해 6종이 됐다.
  //   같은 날 형락님 지시 "좋다 30만원에 판매 ㄱㄱ" → 무료(0원 · free:true)에서 유료 판매(300,000원 · free:false)로 전환.
  //   free:false 라 미구매 유저는 con_owned 에 usagi_con 이 없으면 보유 목록에 안 들어가고,
  //   chat:con 발행이 서버에서 차단되며, chat:con_buy 로 RaksWallet 300,000원 차감에 성공해야만 con_owned 에 들어간다.
  //   사라진 옛 콘 토큰(pack id 가 여기 없음)은 parseConTokens 가 깨진 글자 대신 '[콘]' 으로 안전 폴백한다.
  var PACKS = [
    {
      id: 'usagi_con',
      name: '우사기콘',
      tag: '움직이는 토끼',
      price: 300000,
      free: false,
      cols: 4,
      rows: 1,
      icons: [
        { file: '01_arms.png', frames: 29, fps: 15 },      // 팔짱 낀 우사기 (480x270 GIF 29프레임 · 1.93초 루프)
        { file: '02_wiggle.png', frames: 50, fps: 30 },    // 전신 실룩 (498x427 GIF 50프레임 · 1.67초 루프)
        { file: '03_earflap.png', frames: 42, fps: 12 },   // 귀 펄럭 실룩 (512x512 GIF 42프레임 · 3.50초 루프)
        { file: '04_walk.png', frames: 50, fps: 30 },      // 노란 옷 걷기 (480x270 GIF 50프레임 · 1.67초 루프)
        { file: '05_shades.png', frames: 25, fps: 30 },    // 선글라스+금목걸이 우사기 (512x512 GIF 25프레임 · 30ms · 0.83초 루프 · 2027-01-01 추가)
        { file: '06_eat.png', frames: 47, fps: 16 }        // 젓가락·그릇 먹방 우사기 (542x512 GIF 47프레임 · 60ms · 2.94초 루프 · 2027-01-01 추가)
      ]
    }
  ]
  var POPUP_COLS = 4
  var POPUP_ROWS = 1
  var CON_SIZE = 48

  // 예전 정적 팩(id: dalbit_nyang · basic_reaction · fantasy_adventure)은 삭제됐다.
  //   옛 con_owned 목록·옛 토큰이 남아 있어도 packById/packIcon 이 null 을 돌려줘 조용히 무시·폴백된다.
  function packById(id) {
    var k = String(id === undefined || id === null ? '' : id)
    var i
    for (i = 0; i < PACKS.length; i++) {
      if (PACKS[i].id === k) return PACKS[i]
    }
    return null
  }
  function packIndex(id) {
    var k = String(id === undefined || id === null ? '' : id)
    var i
    for (i = 0; i < PACKS.length; i++) {
      if (PACKS[i].id === k) return i
    }
    return 0
  }
  function packIcon(packId, idx) {
    var p = packById(packId)
    if (!p) return null
    var i = Math.floor(Number(idx))
    if (!(i >= 0) || i >= p.icons.length) return null
    return p.icons[i]
  }
  function packPages(packId) {
    var p = packById(packId)
    if (!p) return 1
    var per = POPUP_COLS * POPUP_ROWS
    var n = Math.ceil(p.icons.length / per)
    return n < 1 ? 1 : n
  }

  // ── 콘 토큰 ───────────────────────────────────────────────────
  //   본문 문자열에 \uE100<pack>:<idx>\uE101 로 박힌다. 사설 영역 문자라 § 색코드 제거(stripCodes)와
  //   겹치지 않고, 화면에는 우리 렌더러만 읽어 48px 콘 그림으로 바꾼다.
  var TOKEN_OPEN = '\uE100'
  var TOKEN_CLOSE = '\uE101'

  function conToken(packId, idx) {
    return TOKEN_OPEN + String(packId) + ':' + String(idx) + TOKEN_CLOSE
  }

  // 본문 → 조각 배열 [{t:'txt', s}] / [{t:'con', pack, idx}]
  //   모르는 팩·번호 토큰(사라진 예전 콘 코드 포함)은 사설영역 문자가 그대로 보이지 않게 '[콘]' 글자로 안전 폴백한다.
  function parseConTokens(text) {
    var s = String(text === undefined || text === null ? '' : text)
    var out = []
    var buf = ''
    var i = 0
    var n = s.length
    while (i < n) {
      var ch = s.charAt(i)
      if (ch === TOKEN_OPEN) {
        var end = s.indexOf(TOKEN_CLOSE, i + 1)
        if (end > i) {
          var body = s.substring(i + 1, end)
          var cp = body.split(':')
          if (cp.length === 2 && packIcon(cp[0], Math.floor(Number(cp[1])))) {
            if (buf) { out.push({ t: 'txt', s: buf }); buf = '' }
            out.push({ t: 'con', pack: String(cp[0]), idx: Math.floor(Number(cp[1])) })
            i = end + 1
            continue
          }
          // 없는 팩·번호 → 빈칸/검정 사각형 없이 '[콘]' 텍스트로 폴백
          buf += '[콘]'
          i = end + 1
          continue
        }
      }
      buf += ch
      i++
    }
    if (buf) out.push({ t: 'txt', s: buf })
    return out
  }

  // 콘 토큰을 글자로 바꾼다 (콘솔·로그·안내용)
  function stripConTokens(text) {
    var s = String(text === undefined || text === null ? '' : text)
    var out = ''
    var i = 0
    var n = s.length
    while (i < n) {
      var ch = s.charAt(i)
      if (ch === TOKEN_OPEN) {
        var end = s.indexOf(TOKEN_CLOSE, i + 1)
        if (end > i) { out += '[콘]'; i = end + 1; continue }
      }
      out += ch
      i++
    }
    return out
  }

  // ── 기본 설정값 (raks_chat_prefs.json) ───────────────────────
  var PREFS_FILE = 'raks_chat_prefs.json'
  var DEFAULTS = {
    ver: 1,
    opacityOpen: 35,     // 스크림 투명도 % (0~100 · 기본 35)
    panelW: 420,         // 열림 창 폭 (px)
    panelH: 230,         // 열림 창 높이 (px)
    tab: 0,
    pack: 'usagi_con'
  }

  // ── 반짝이는 칭호(2색) / 닫힘 오버레이 타이밍 ────────────────
  var SHIMMER_MS = 1800      // 쉬머 주기 (1.8초) — color2 가 있는 칭호에만 적용
  var SHIMMER_REACH = 1.6    // 하이라이트 밴드 이동 범위 (-0.3 → 1.3)
  var SHIMMER_OFFSET = -0.3
  var SHIMMER_WIDTH = 0.16   // 밴드 폭 (가우시안 시그마)
  var CLOSED_HOLD_MS = 6000  // 닫힘 오버레이 유지 6초
  var CLOSED_FADE_MS = 600   // 페이드아웃 0.6초
  var CLOSED_MAX = 6         // 최근 최대 6줄
  var TITLE_REFRESH_MS = 5000

  // 패킷 이름 (서버 ↔ 클라)
  var CH = {
    WHO: 'chat:who', WHO_RES: 'chat:who_res',
    INVITE: 'chat:invite', PARTY_MSG: 'chat:party_msg', WHISPER_MSG: 'chat:whisper_msg',
    WHISPER_PEER: 'chat:whisper_peer',
    TITLE_DEFS: 'chat:title_defs', TITLE_GRADES: 'chat:title_grades',
    CON: 'chat:con', CON_BUY: 'chat:con_buy', CON_SYNC: 'chat:con_sync', CON_OWNED_RES: 'chat:con_owned_res'
  }

  return {
    VERSION: VERSION,
    ICON: ICON,
    ICON_CELL: ICON_CELL,
    ICON_COUNT: ICON_COUNT,
    PACKS: PACKS,
    POPUP_COLS: POPUP_COLS,
    POPUP_ROWS: POPUP_ROWS,
    CON_SIZE: CON_SIZE,
    packById: packById,
    packIndex: packIndex,
    packIcon: packIcon,
    packPages: packPages,
    TOKEN_OPEN: TOKEN_OPEN,
    TOKEN_CLOSE: TOKEN_CLOSE,
    conToken: conToken,
    parseConTokens: parseConTokens,
    stripConTokens: stripConTokens,
    PREFS_FILE: PREFS_FILE,
    DEFAULTS: DEFAULTS,
    SHIMMER_MS: SHIMMER_MS,
    SHIMMER_REACH: SHIMMER_REACH,
    SHIMMER_OFFSET: SHIMMER_OFFSET,
    SHIMMER_WIDTH: SHIMMER_WIDTH,
    CLOSED_HOLD_MS: CLOSED_HOLD_MS,
    CLOSED_FADE_MS: CLOSED_FADE_MS,
    CLOSED_MAX: CLOSED_MAX,
    TITLE_REFRESH_MS: TITLE_REFRESH_MS,
    CH: CH,
    cli: {},   // Chat_Client_v1.js 가 함수를 채운다 (QA·미리보기용)
    srv: {}    // Chat_Server_v1.js 가 함수를 채운다
  }
})()
