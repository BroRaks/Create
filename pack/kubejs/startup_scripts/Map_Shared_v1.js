// kubejs/startup_scripts/Map_Shared_v1.js
// 인벤토리 사이드바형 전용 지도 — 서버(Map_Server_v1) · 클라(Map_Client_v1) 공용 정의.
//   · 채널  : 'maptab:req' (클라→서버 요청) · 'maptab:state' (서버→클라 지도 데이터)
//   · 격자  : 64 x 64 칸 · 1칸 = 4블록 → 256 x 256블록 = 16 x 16청크 (요청 청크 중심 반경 8청크)
//   · 색    : 칸마다 RGB555(15비트) → base36 3글자. 'zzz' = 미탐사(로드되지 않은 청크)
//   · 팔레트·텍스처·9조각 좌표는 Life_Client_v18(life_parchment · 다크 베이지 & 올리브)과 같은 값.
//   · MapCore.cli 는 client 스크립트가 채우는 다리 그릇이다:
//       cli.open     ← Map_Client_v1  (생활 인벤토리 '지도' 탭 → 이 지도 창 열기)
//       cli.tapTab   ← Life_Client_v18 (지도 창의 왼쪽 9탭 → 기존 탭 전환 그대로)
// ※ startup 파일이라 이 파일을 바꾸면 게임을 "재시작"해야 적용됩니다.
// ※ 접속하는 모든 클라이언트의 kubejs/startup_scripts 에도 같은 파일이 있어야 합니다.
global.MapCore = (function () {
  var VERSION = 1

  // ── 채널 ─────────────────────────────────────────────────────
  //   서버/클라 모두 문자열 리터럴로 직접 쓴다 (audit_qa 채널 대조가 정적으로 잡도록)
  var CH = {
    REQ: 'maptab:req',     // 클라 → 서버 { act, cx, cz }
    STATE: 'maptab:state'  // 서버 → 클라 { open, ready, dim, cx, cz, n, cell, px, py, pz, yaw, cols, players, markers, msg }
  }
  var ACT = { OPEN: 'open', VIEW: 'view' }

  // ── 지형 격자 ────────────────────────────────────────────────
  var GRID = {
    N: 64,              // 가로·세로 칸 수
    CELL: 4,            // 1칸이 덮는 블록 수
    SPAN: 256,          // 한 변이 덮는 블록 수 (64 * 4)
    CHUNKS: 16,         // 한 변이 덮는 청크 수 (256 / 16)
    HALF: 8,            // 중심 청크에서 사방으로 덮는 청크 수
    PER_CHUNK: 4        // 청크 하나 = 4 x 4 칸
  }
  var UNKNOWN = 'zzz'
  var B36 = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ'

  // ── 팔레트 — 우편함톤 2번 '차분한 다크 베이지' (Life_Client_v18 TH 와 같은 값) ──
  var TH = {
    woodDk: (0xFFB3A68D | 0),
    wood: (0xFFC5B9A1 | 0),
    woodHi: (0xFFD6CCB7 | 0),
    brass: (0xFF8C7A54 | 0),
    brassHi: (0xFFCDBE9C | 0),
    brassMd: (0xFF7A6743 | 0),
    brassDk: (0xFF5E523E | 0),
    brassDeep: (0xFF3F382B | 0),
    copper: (0xFFA89670 | 0),
    copperHi: (0xFFD0C4A8 | 0),
    paper: (0xFFC8BCA4 | 0),
    paperHi: (0xFFD2C8B3 | 0),
    paper2: (0xFFBEB29A | 0),
    paperDk: (0xFFAFA38B | 0),
    paperEdge: (0xFF6E6654 | 0),
    slot: (0xFFBEB39C | 0),
    slotS: (0xFF9C9079 | 0),
    ink: (0xFF2E2A22 | 0),
    inkSoft: (0xFF57503F | 0),
    inkFaint: (0xFF7A7260 | 0),
    inkGold: (0xFF6E5A2C | 0),
    cream: (0xFF2E2A22 | 0),
    creamDim: (0xFF57503F | 0),
    gold: (0xFF6E5A2C | 0),
    emerald: (0xFF4E6E42 | 0),
    emeraldHi: (0xFFB5CC9E | 0),
    emeraldDk: (0xFF3F5B36 | 0),
    ruby: (0xFFC0524A | 0),
    rubyHi: (0xFFE89089 | 0),
    shade: (0x331A1812 | 0),
    shade2: (0x1F1A1812 | 0),
    glow: (0x405D7E4F | 0),
    hi: (0x55FFF7E8 | 0),
    offwhite: (0xFFF4F1EA | 0),
    sage: (0xFF506B3E | 0),
    sageHi: (0xFF92B27A | 0),
    sageDk: (0xFF33462A | 0)
  }
  // 지도 전용 색
  var MAPC = {
    bg: (0xFF2C2920 | 0),          // 지도 판 바탕 (짙은 올리브-브라운)
    unknown: (0xFF241F18 | 0),     // 미탐사 칸
    grid: (0x2AF4F1EA | 0),        // 청크 격자선
    gridHi: (0x58F4F1EA | 0),      // 4청크마다 조금 진한 선
    player: (0xFFF4F1EA | 0),      // 내 화살표
    edge: (0xCC1A1812 | 0),        // 마커 테두리 · 그림자
    other: (0xFF3E6E8C | 0),       // 다른 플레이어 (딥 틸)
    otherHi: (0xFF8FBAD6 | 0),
    party: (0xFF5D7E4F | 0),       // 파티원 (세이지)
    partyHi: (0xFFB5CC9E | 0),
    marker: (0xFFC99A3C | 0),      // 웨이포인트 (골드)
    markerHi: (0xFFFFE0A0 | 0),
    hover: (0xB0FFF7E8 | 0),
    sep: (0x556E6654 | 0),
    lane: (0x22000000 | 0)
  }

  // ── 텍스처 — life_parchment (Life_Client_v18 · 다크 베이지 & 올리브) 그대로 ──
  var TEX = {
    frame: 'kubejs:textures/gui/life_parchment/frame.png',
    widgets: 'kubejs:textures/gui/life_parchment/widgets.png',
    icons: 'kubejs:textures/gui/life_parchment/icons.png'
  }
  var TEX_SIZE = {
    frame: [256, 256],
    widgets: [256, 128],
    icons: [384, 240]
  }

  // 9조각 판 — [x, y, 모서리c, 변e]
  var N9 = {
    win: [0, 0, 12, 16],
    card: [44, 0, 8, 8],
    cardHi: [72, 0, 8, 8],
    well: [100, 0, 4, 6],
    wellHot: [118, 0, 4, 6],
    chip: [136, 0, 5, 6],
    shadow: [156, 0, 14, 8]
  }
  // 위젯 (widgets.png) — 9조각은 [x, y, c, e]
  var W = {
    btn_mint_normal: [0, 0, 4, 6], btn_mint_hover: [16, 0, 4, 6], btn_mint_disabled: [32, 0, 4, 6],
    btn_glass_normal: [0, 16, 4, 6], btn_glass_hover: [16, 16, 4, 6], btn_glass_disabled: [32, 16, 4, 6],
    btn_ghost_normal: [0, 32, 4, 6], btn_ghost_hover: [16, 32, 4, 6], btn_ghost_disabled: [32, 32, 4, 6],
    chip: [48, 0, 5, 6], chipMint: [66, 0, 5, 6], chipDark: [84, 0, 5, 6],
    barTrack: [48, 18, 2, 6], barMint: [60, 18, 2, 6], barGold: [72, 18, 2, 6], barRed: [84, 18, 2, 6],
    tab_off: [0, 52, 6, 8], tab_on: [44, 52, 6, 8], tab_hover: [88, 52, 6, 8],
    close0: [60, 80, 14, 14], close1: [76, 80, 14, 14]
  }
  // 아이콘 (icons.png) — 48x48 셀 · 8열 x 5행 (v18.5 컬러 아틀라스)
  var ICON_CELL = 48
  var IC = {
    knight: [0, 192, 48, 48], map: [144, 0, 48, 48],
    coinbag: [96, 0, 48, 48], sprout: [48, 0, 48, 48], party: [192, 0, 48, 48],
    crest: [240, 0, 48, 48], gear: [288, 0, 48, 48], coin: [336, 0, 48, 48],
    calendar: [240, 96, 48, 48], crown: [288, 96, 48, 48], scales: [336, 96, 48, 48],
    mail: [0, 144, 48, 48], check: [144, 96, 48, 48], lock: [96, 96, 48, 48],
    arrow: [48, 96, 48, 48], book: [192, 96, 48, 48], skill: [288, 192, 48, 48]
  }

  // ══════════════════════════════════════════════════════════════
  // 도우미
  // ══════════════════════════════════════════════════════════════
  function clampInt(v, lo, hi) {
    var n = Math.floor(Number(v) || 0)
    if (n < lo) n = lo
    if (n > hi) n = hi
    return n
  }

  function clamp5(v) {
    var n = Math.floor(Number(v) || 0)
    if (n < 0) n = 0
    if (n > 31) n = 31
    return n
  }

  // RGB(0..255) → base36 3글자 (RGB555)
  function enc555(r, g, b) {
    var v = (clamp5(Number(r) >> 3) << 10) | (clamp5(Number(g) >> 3) << 5) | clamp5(Number(b) >> 3)
    return B36.charAt(Math.floor(v / 1296)) + B36.charAt(Math.floor(v / 36) % 36) + B36.charAt(v % 36)
  }

  // base36 3글자 → 0xFFRRGGBB (부호 없는 32비트) · 미탐사/잘못된 코드는 -1
  //   ⚠ 순백(0xFFFFFFFF)을 부호 있는 int32 로 두면 -1 이 되어 미탐사와 겹친다 — 반드시 >>> 0
  function dec555(code) {
    if (!code || code === UNKNOWN || code.length < 3) return -1
    var v = 0
    for (var i = 0; i < 3; i++) {
      var d = B36.indexOf(code.charAt(i))
      if (d < 0) return -1
      v = v * 36 + d
    }
    if (v > 32767) return -1
    var r5 = (v >> 10) & 31
    var g5 = (v >> 5) & 31
    var b5 = v & 31
    var r = (r5 << 3) | (r5 >> 2)
    var g = (g5 << 3) | (g5 >> 2)
    var b = (b5 << 3) | (b5 >> 2)
    return ((0xFF000000 | (r << 16) | (g << 8) | b) >>> 0)
  }

  // 차원 표기 정리 — 'ResourceKey[...]' 같은 표기에서 'namespace:path' 만
  function normalizeDim(raw) {
    var s = String(raw === undefined || raw === null ? '' : raw)
    var m = s.match(/[a-z0-9_.-]+:[a-z0-9_\/.-]+/g)
    if (m && m.length > 0) return m[m.length - 1]
    var k = s.indexOf(':')
    return k > 0 ? s.substring(k + 1) : s
  }

  // 차원 이름 — 오버월드 / 네더 / 엔더 / 모드 차원은 경로 그대로
  function dimLabel(dim) {
    var s = normalizeDim(dim)
    if (!s) return '차원'
    if (s === 'minecraft:overworld') return '오버월드'
    if (s === 'minecraft:the_nether') return '네더'
    if (s === 'minecraft:the_end') return '엔더'
    var k = s.indexOf(':')
    var path = k >= 0 ? s.substring(k + 1) : s
    return path
  }

  // 바라보는 방향 — 마인크래프트 yaw (0=남 +Z · 90=서 -X · 180=북 -Z · -90=동 +X)
  //   화면 위가 북(-Z)이다.
  var FACE_NAMES = ['북', '북동', '동', '남동', '남', '남서', '서', '북서']
  var FACE_SHORT = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW']
  function facingIndex(yaw) {
    var y = Number(yaw) || 0
    var deg = ((y + 180) % 360 + 360) % 360
    return Math.round(deg / 45) % 8
  }
  function facingName(yaw) { return FACE_NAMES[facingIndex(yaw)] }
  function facingShort(yaw) { return FACE_SHORT[facingIndex(yaw)] }

  // 문자열 정리 — 구분자('|')·줄바꿈·색코드 제거
  function cleanName(s) {
    var t = String(s === undefined || s === null ? '' : s)
    t = t.replace(/\u00a7./g, '')
    t = t.replace(/[|\r\n\t;]/g, ' ')
    if (t.length > 20) t = t.substring(0, 20)
    return t
  }

  // 숫자 → "1,234" (좌표 표시용)
  function fmtInt(n) {
    var v = Math.round(Number(n) || 0)
    var neg = v < 0
    var s = String(neg ? -v : v)
    var out = ''
    var cnt = 0
    for (var i = s.length - 1; i >= 0; i--) {
      out = s.charAt(i) + out
      cnt++
      if (cnt % 3 === 0 && i > 0) out = ',' + out
    }
    return (neg ? '-' : '') + out
  }

  // client 스크립트가 채우는 다리 그릇 (global 의 '키'가 아니라 startup 객체의 속성)
  var CLI = {}

  return {
    VERSION: VERSION,
    CH: CH,
    ACT: ACT,
    GRID: GRID,
    UNKNOWN: UNKNOWN,
    B36: B36,
    TH: TH,
    MAPC: MAPC,
    TEX: TEX,
    TEX_SIZE: TEX_SIZE,
    N9: N9,
    W: W,
    IC: IC,
    ICON_CELL: ICON_CELL,
    clampInt: clampInt,
    clamp5: clamp5,
    enc555: enc555,
    dec555: dec555,
    normalizeDim: normalizeDim,
    dimLabel: dimLabel,
    facingIndex: facingIndex,
    facingName: facingName,
    facingShort: facingShort,
    cleanName: cleanName,
    fmtInt: fmtInt,
    cli: CLI
  }
})()
