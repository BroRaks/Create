// kubejs/startup_scripts/Chunk_Shared_v1.js
// 서버(Chunk_Server_v1)·클라(Chunk_Client_v1)가 함께 쓰는 정의입니다.
//   · 채널 이름 · 색 · 화면 좌표(LAYOUT) · 텍스처 목록 · 파티 권한 프로퍼티 표
// ※ startup 파일이라 이 파일을 바꾸면 게임을 "재시작"해야 적용됩니다.
// ※ 접속하는 모든 클라이언트의 kubejs/startup_scripts 에도 같은 파일이 있어야 합니다.
// ※ 텍스처: kubejs/assets/kubejs/textures/gui/chunk_v1/ (모두 GUI 단위의 2배 크기)
//
// 화면 구조 (3번 시안 · 슬레이트 전술 맵)
//   헤더 : 영토 보호 (FTB Chunks) · 서버/파티 칩 · 점령·포스로드 프로그레스 바 · 설정/도움말/닫기
//   좌   : 조작 단추(확대·축소·새로고침·내 위치) + 15x15 청크 그리드(지형색 · 영토 · 포스로드 · 플레이어) + 범례
//   우   : 클릭 모드 선택 · 파티 권한 설정(5줄) · 영역 관리(확인 창)
global.ChunkCore = (function () {
  var VERSION = 1

  // ── 채널 ─────────────────────────────────────────────────────
  var CH = {
    OPEN: 'chunk:open',   // 서버 → 클라 (화면 열기 + 지도/쿼터/권한 데이터)
    ACT: 'chunk:act'      // 클라 → 서버 (점령·해제·포스로드·권한·새로고침)
  }

  // ── 색 (다크 차콜-슬레이트 + 스카이블루/골드) ───────────────────
  var C = {
    bg: (0xFF0D141C | 0),
    bg2: (0xFF141D27 | 0),
    card: (0xFF1B242E | 0),
    cardHi: (0xFF232F3C | 0),
    line: (0xFF2E3C4B | 0),
    lineHi: (0xFF3E5062 | 0),
    txt: (0xFFE6EDF5 | 0),
    txtDim: (0xFF9FB0C2 | 0),
    txtFaint: (0xFF6C7C8C | 0),
    sky: (0xFF3FA9E8 | 0),
    skyHi: (0xFF7FD3FF | 0),
    skyDk: (0xFF1E6F9E | 0),
    gold: (0xFFE0A23F | 0),
    goldHi: (0xFFFFCB6B | 0),
    goldDk: (0xFF8A5A18 | 0),
    green: (0xFF5FD08A | 0),
    red: (0xFFE0685C | 0),
    white: (0xFFFFFFFF | 0),
    shade: (0x66000000 | 0),
    shade2: (0x33000000 | 0),
    grid: (0x1ADCE9F5 | 0),
    // 영토 종류별 틴트 (세포 위에 덧씌우는 반투명 색)
    tintMine: (0x993FA9E8 | 0),
    tintForce: (0x99E0A23F | 0),
    tintAlly: (0x7A46C46E | 0),
    tintOther: (0x70A8B6C4 | 0)
  }

  // ── 화면 좌표 (GUI 단위) ─────────────────────────────────────
  //   work/chunk_art/make_tex.py 의 layout.json 과 반드시 같아야 한다 (chunk_qa 가 대조)
  var LAYOUT = {
    W: 456, H: 262, HEADER: 48,
    MAP: { x: 8, y: 54, w: 244, h: 202 },
    GRID: { x: 38, y: 74, cell: 11, n: 15 },
    TOOLS: { x: 16, y: 58, size: 12, gap: 2 },
    CLICK: { x: 256, y: 54, w: 192, h: 68 },
    PERM: { x: 256, y: 126, w: 192, h: 86 },
    AREA: { x: 256, y: 216, w: 192, h: 40 },
    TITLE: { x: 40, y: 8 },
    ICON: { x: 12, y: 10, size: 22 },
    BAR1: { x: 180, y: 20, w: 90, h: 8 },
    BAR2: { x: 286, y: 20, w: 90, h: 8 },
    BTN_GEAR: { x: 396, y: 8, w: 12, h: 12 },
    BTN_HELP: { x: 412, y: 8, w: 12, h: 12 },
    BTN_CLOSE: { x: 428, y: 8, w: 12, h: 12 },
    CHIPS_Y: 30,
    CLICK_BTN: { x: 262, w: 182, h: 16, y1: 68, y2: 87, rowY: 106 },
    PERM_ROW0: 142, PERM_ROW_H: 13,
    AREA_BTN: { y: 230, h: 16, w: 88, x1: 262, x2: 354 }
  }

  // ── 텍스처 ───────────────────────────────────────────────────
  var TEX_BASE = 'kubejs:textures/gui/chunk_v1/'
  var TEX = {
    window: TEX_BASE + 'window.png',
    shadow: TEX_BASE + 'shadow.png',
    panel: TEX_BASE + 'panel.png',
    barTrack: TEX_BASE + 'bar_track.png',
    barSky: TEX_BASE + 'bar_fill_sky.png',
    barGold: TEX_BASE + 'bar_fill_gold.png',
    btnOff: TEX_BASE + 'btn_off.png',
    btnHover: TEX_BASE + 'btn_hover.png',
    btnSky: TEX_BASE + 'btn_sky.png',
    btnGold: TEX_BASE + 'btn_gold.png',
    checkOn: TEX_BASE + 'check_on.png',
    checkOff: TEX_BASE + 'check_off.png',
    pin: TEX_BASE + 'pin_sky.png',
    anchor: TEX_BASE + 'anchor_gold.png',
    flag: TEX_BASE + 'flag_ally.png',
    person: TEX_BASE + 'person_other.png',
    ring: TEX_BASE + 'ring_cell.png',
    iconMap: TEX_BASE + 'icon_map.png',
    tooltip: TEX_BASE + 'tooltip.png',
    chip: TEX_BASE + 'chip.png',
    hatchSky: TEX_BASE + 'hatch_sky.png',
    hatchGold: TEX_BASE + 'hatch_gold.png',
    glowSky: TEX_BASE + 'glow_sky.png',
    glowGold: TEX_BASE + 'glow_gold.png',
    icPlus: TEX_BASE + 'ic_plus.png',
    icMinus: TEX_BASE + 'ic_minus.png',
    icRefresh: TEX_BASE + 'ic_refresh.png',
    icLocate: TEX_BASE + 'ic_locate.png',
    icGear: TEX_BASE + 'ic_gear.png',
    icHelp: TEX_BASE + 'ic_help.png',
    icClose: TEX_BASE + 'ic_close.png',
    arrow_0: TEX_BASE + 'arrow_0.png',
    arrow_1: TEX_BASE + 'arrow_1.png',
    arrow_2: TEX_BASE + 'arrow_2.png',
    arrow_3: TEX_BASE + 'arrow_3.png',
    arrow_4: TEX_BASE + 'arrow_4.png',
    arrow_5: TEX_BASE + 'arrow_5.png',
    arrow_6: TEX_BASE + 'arrow_6.png',
    arrow_7: TEX_BASE + 'arrow_7.png'
  }
  // TEX_SIZE 는 PNG 픽셀 크기와 반드시 같다 (11인자 blit 의 texW/texH)
  var TEX_SIZE = {
    window: [912, 524],
    shadow: [944, 556],
    panel: [128, 128],
    barTrack: [190, 16],
    barSky: [190, 16],
    barGold: [190, 16],
    btnOff: [190, 36],
    btnHover: [190, 36],
    btnSky: [190, 36],
    btnGold: [190, 36],
    checkOn: [18, 18],
    checkOff: [18, 18],
    pin: [24, 28],
    anchor: [24, 24],
    flag: [22, 26],
    person: [22, 24],
    ring: [28, 28],
    iconMap: [44, 44],
    tooltip: [96, 96],
    chip: [96, 28],
    hatchSky: [22, 22],
    hatchGold: [22, 22],
    glowSky: [40, 40],
    glowGold: [40, 40],
    icPlus: [24, 24],
    icMinus: [24, 24],
    icRefresh: [24, 24],
    icLocate: [24, 24],
    icGear: [24, 24],
    icHelp: [24, 24],
    icClose: [24, 24],
    arrow_0: [28, 28],
    arrow_1: [28, 28],
    arrow_2: [28, 28],
    arrow_3: [28, 28],
    arrow_4: [28, 28],
    arrow_5: [28, 28],
    arrow_6: [28, 28],
    arrow_7: [28, 28]
  }

  // ── 영토 종류 ────────────────────────────────────────────────
  //   0 미점령 · 1 내 영토 · 2 동맹 · 3 타인
  var REL = { NONE: 0, MINE: 1, ALLY: 2, OTHER: 3 }

  // ── 파티 권한 (FTB Chunks 실제 프로퍼티) ──────────────────────
  //   FTBChunksProperties 의 PrivacyProperty 4종 + '타인 출입 허용'(전체 공개) 파생 줄
  //   값: 0 = PRIVATE(파티원만) · 1 = ALLIES(동맹까지) · 2 = PUBLIC(모두)
  var PERMS = [
    {
      id: 'edit', prop: 'BLOCK_EDIT_MODE', kind: 'privacy',
      label: '블록 파괴 · 설치 허용', short: '빌드',
      tip: 'BLOCK_EDIT_MODE — 다른 팀이 내 영토의 블록을 캐거나 놓을 수 있는 범위'
    },
    {
      id: 'interact', prop: 'BLOCK_INTERACT_MODE', kind: 'privacy',
      label: '상자 · 보관함 접근', short: '상자',
      tip: 'BLOCK_INTERACT_MODE — 상자·문·레드스톤 장치를 여는 범위'
    },
    {
      id: 'entity', prop: 'ENTITY_INTERACT_MODE', kind: 'privacy',
      label: '엔티티 상호작용', short: '엔티티',
      tip: 'ENTITY_INTERACT_MODE — 동물·주민·마인카트 등 엔티티를 다루는 범위'
    },
    {
      id: 'device', prop: 'NONLIVING_ENTITY_ATTACK_MODE', kind: 'privacy',
      label: '레드스톤 · 장치 작동', short: '장치',
      tip: 'NONLIVING_ENTITY_ATTACK_MODE — 비생명 엔티티(액자·방어구 거치대·마인카트)를 건드리는 범위'
    },
    {
      id: 'guest', prop: '', kind: 'guest',
      label: '타인 출입 허용', short: '타인',
      tip: '위 네 가지를 모두 PUBLIC(누구나) 로 — 끄면 ALLIES(동맹까지) 로 되돌립니다'
    }
  ]
  var PERM_NAMES = ['파티원만', '동맹까지', '전체 공개']

  // ── 확대 단계 (한 칸이 덮는 청크 수) ──────────────────────────
  //   span = 그리드 전체가 덮는 청크 수. 15 → 1칸 = 1청크
  var SPANS = [7, 15, 25]
  var SPAN_DEFAULT = 1

  // ══════════════════════════════════════════════════════════════
  // 도우미
  // ══════════════════════════════════════════════════════════════
  function clampInt(v, lo, hi) {
    var n = Math.floor(Number(v) || 0)
    if (n < lo) n = lo
    if (n > hi) n = hi
    return n
  }

  // 청크 → 그리드 칸 (span 단계에 맞춰 반올림)
  function cellOfChunk(cx, centerCx, span, n) {
    var step = span / n
    var v = Math.round((cx - centerCx) / step + (n - 1) / 2)
    return clampInt(v, 0, n - 1)
  }

  // 그리드 칸 → 청크
  function chunkOfCell(i, centerCx, span, n) {
    var step = span / n
    return Math.round(centerCx + (i - (n - 1) / 2) * step)
  }

  // 팀 이름 정리 — 구분자('|')·줄바꿈·색코드 제거
  function cleanName(s) {
    var t = String(s === undefined || s === null ? '' : s)
    t = t.replace(/\u00a7./g, '')
    t = t.replace(/[|\r\n\t]/g, ' ')
    if (t.length > 24) t = t.substring(0, 24)
    return t
  }

  function privacyName(idx) {
    var i = clampInt(idx, 0, 2)
    return PERM_NAMES[i]
  }

  function spanOf(idx) {
    var i = clampInt(idx, 0, SPANS.length - 1)
    return SPANS[i]
  }

  function spanIndex(span) {
    for (var i = 0; i < SPANS.length; i++) if (SPANS[i] === span) return i
    return SPAN_DEFAULT
  }

  // 색 → 6자리 HEX (지형색 전송용)
  function hex6(col) {
    var c = (col | 0) & 0xFFFFFF
    var s = c.toString(16)
    while (s.length < 6) s = '0' + s
    return s
  }

  return {
    VERSION: VERSION,
    CH: CH,
    C: C,
    LAYOUT: LAYOUT,
    TEX: TEX,
    TEX_SIZE: TEX_SIZE,
    REL: REL,
    PERMS: PERMS,
    PERM_NAMES: PERM_NAMES,
    SPANS: SPANS,
    SPAN_DEFAULT: SPAN_DEFAULT,
    clampInt: clampInt,
    cellOfChunk: cellOfChunk,
    chunkOfCell: chunkOfCell,
    cleanName: cleanName,
    privacyName: privacyName,
    spanOf: spanOf,
    spanIndex: spanIndex,
    hex6: hex6
  }
})()
