// kubejs/startup_scripts/Chat_Shared_v1.js
// 💬 채팅창 CH-B 「미니멀 보더리스 플랫」 공용 정의 — **startup 전용** (v1 · 2026-12-30)
//
// KubeJS 1.21 규칙: `global` 의 '키' 는 startup 스크립트에서만 만들 수 있다.
//   그래서 그릇(global.ChatShared)을 여기서 만들고,
//   클라(Chat_Client_v1.js)는 ChatShared.cli.*, 서버(Chat_Server_v1.js)는 ChatShared.srv.* 속성만 채운다.
//
// 담긴 것
//   · GRADES        — 반짝이는 칭호 5등급(common·rare·legendary·mythic·event): 그라데이션 stops · 강조색 · 아이콘
//   · PACKS         — 이모티콘(콘) 팩 목록. 새 팩은 여기 1줄 + textures/gui/chat_con/<id>/ 에 48x48 PNG
//   · 콘 토큰       — 본문 속 보이지 않는 글자 \uE100<pack>:<idx>\uE101 (서버 stripCodes 가 지우지 않는 사설 영역)
//   · 기본 설정값   — raks_chat_prefs.json · 닫힘 오버레이 유지/페이드 시간
//   · ICON          — textures/gui/chat_chb/icons.png 48x48 셀 번호
//
// Rhino 규칙: var 만 · 템플릿 리터럴/화살표 함수 없음.
global.ChatShared = (function () {
  var VERSION = 1

  // ── 등급표 (시안 포스터 SHIMMER TITLE 과 같은 색) ──────────────
  //   stops: [[위치 0..1, [r,g,b]], ...] — 글자 가로 방향으로 보간
  //   iconIdx: chat_chb/icons.png 셀 번호 (48x48)
  var GRADES = {
    common: {
      key: 'common', name: '일반', icon: 'medal', iconIdx: 12,
      stops: [[0, [222, 230, 240]], [1, [152, 166, 186]]],
      col: [190, 202, 218], hi: [255, 255, 255]
    },
    rare: {
      key: 'rare', name: '희귀', icon: 'wand', iconIdx: 13,
      stops: [[0, [116, 218, 255]], [1, [86, 132, 255]]],
      col: [110, 190, 255], hi: [224, 249, 255]
    },
    legendary: {
      key: 'legendary', name: '전설', icon: 'crown', iconIdx: 14,
      stops: [[0, [255, 194, 90]], [1, [255, 90, 54]]],
      col: [255, 156, 78], hi: [255, 244, 204]
    },
    mythic: {
      key: 'mythic', name: '신화', icon: 'sparkle', iconIdx: 15,
      stops: [[0, [255, 120, 222]], [0.5, [184, 114, 255]], [1, [255, 214, 110]]],
      col: [236, 140, 255], hi: [255, 255, 255]
    },
    event: {
      key: 'event', name: '이벤트', icon: 'starFour', iconIdx: 16,
      stops: [[0, [64, 244, 184]], [1, [255, 228, 110]]],
      col: [120, 242, 196], hi: [255, 255, 255]
    }
  }
  var GRADE_ORDER = ['common', 'rare', 'legendary', 'mythic', 'event']

  // 등급 이름 정규화 — 'legend' 는 'legendary' 별칭, 모르는 값·빈 칸은 common 폴백
  function normGrade(g) {
    var s = String(g === undefined || g === null ? '' : g).replace(/^\s+|\s+$/g, '').toLowerCase()
    if (s === 'legend') s = 'legendary'
    if (s === 'rare') s = 'rare'
    if (GRADES[s]) return s
    return 'common'
  }

  // ── chat_chb/icons.png 48x48 셀 번호 ─────────────────────────
  var ICON = {
    chat: 0, smiley: 1, frameCorners: 2, bell: 3, coins: 4, send: 5,
    caretLeft: 6, caretRight: 7, checkCircle: 8, lock: 9, sealCheck: 10, bag: 11,
    medal: 12, wand: 13, crown: 14, sparkle: 15, starFour: 16, x: 17, warning: 18
  }
  var ICON_CELL = 48
  var ICON_COUNT = 19

  // ── 이모티콘(콘) 팩 ───────────────────────────────────────────
  //   file  : textures/gui/chat_con/<id>/ 아래 파일 이름
  //   frames: 1 = 정적 48x48 · 2 이상 = 48x48xN 세로 스프라이트시트
  //   fps   : frames >= 2 일 때만 의미 있음 (6~12 권장)
  function staticIcons(n) {
    var out = []
    var i
    for (i = 1; i <= n; i++) {
      out.push({ file: (i < 10 ? '0' : '') + i + '.png', frames: 1, fps: 0 })
    }
    return out
  }
  //   가격 기준: Shop v29 경제(10분 수익 4~9만 원) — 기본 반응콘 무료 입문 · 판타지 모험콘 120,000원 · 달빛 냥냥콘 230,000원
  //   free: true 인 팩은 con_owned 없이도 항상 보유(서버 conHas·conOwnedCsv 가 함께 처리)
  var PACKS = [
    {
      id: 'dalbit_nyang',
      name: '달빛 냥냥콘',
      tag: '냥냥 테마',
      price: 230000,
      free: false,
      cols: 5,
      rows: 3,
      icons: staticIcons(15)
    },
    {
      id: 'basic_reaction',
      name: '기본 반응콘',
      tag: '무료 입문',
      price: 0,
      free: true,
      cols: 5,
      rows: 3,
      icons: staticIcons(15)
    },
    {
      id: 'fantasy_adventure',
      name: '판타지 모험콘',
      tag: '모험 테마',
      price: 120000,
      free: false,
      cols: 5,
      rows: 3,
      icons: staticIcons(15)
    }
  ]
  var POPUP_COLS = 5
  var POPUP_ROWS = 3
  var CON_SIZE = 48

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

  // 본문 → 조각 배열 [{t:'txt', s}] / [{t:'con', pack, idx}] — 모르는 팩·번호 토큰은 글자로 남긴다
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
    pack: 'dalbit_nyang'
  }

  // ── 반짝이는 칭호 / 닫힘 오버레이 타이밍 ─────────────────────
  var SHIMMER_MS = 1800      // 쉬머 주기 (1.8초)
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
    GRADES: GRADES,
    GRADE_ORDER: GRADE_ORDER,
    normGrade: normGrade,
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
