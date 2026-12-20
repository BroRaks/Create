// kubejs/startup_scripts/RRPG_World_Shared_v1.js
// 🗺️ RRPG 다중 대륙 · 포탈 해금 · 대륙 지도 — 서버/클라 공용 정의 (v1 · 2026-12-20)
//
//   · 채널  : 'rrpg:map_state' (서버 → 클라 지도 상태) · 'rrpg:map_act' (클라 → 서버 동작 요청)
//   · 데이터: 시작 섬(1) + 4대륙 8개 테마 섬 = 총 9개 구역 / 64개 POI(마을·사냥터·보스·시련의 탑·정예 거처·사신 출몰지·포탈)
//   · 지도  : 480x270 GUI 설계 좌표 · 파스텔 블루 바다 위 9개 섬 픽셀 실루엣(2px 셀) · POI 는 섬 중심 둘레에
//             겹치지 않게 방사형(고리) 배치한 '맵 위 표시 좌표'(mx,my)를 미리 계산해 둔다.
//   · 서버 쪽 다리 그릇 : global.RRPGWorld.srv  ← RRPG_Continent_Server_v1.js 가 채운다
//       srv.buildIsland(server, id, force) · srv.ensureIsland(server, id) · srv.isIslandBuilt(server, id)
//       srv.rescueTarget(player) · srv.isInSafeZone(x, z) · srv.mobLevelAt(x, z)
//   · 클라 쪽 다리 그릇 : global.RRPGWorld.cli  ← RRPG_Map_Client_v1.js 가 채운다
//
// ※ startup 파일이라 이 파일을 바꾸면 게임을 "재시작"해야 적용됩니다.
// ※ 접속하는 모든 클라이언트의 kubejs/startup_scripts 에도 같은 파일이 있어야 합니다.
// ※ Rhino 규칙: var 만 사용 · 8자리 색은 |0 · 화살표 함수/템플릿/전개 연산자 금지.
global.RRPGWorld = (function () {
  var VERSION = 1

  // ── 채널 · 동작 ──────────────────────────────────────────────
  var CH = {
    STATE: 'rrpg:map_state',   // 서버 → 클라 { ver, open, msg, msgOk, dim, unlocked, built, px, py, pz, yaw, cur, nav, navX, navZ, navName }
    ACT: 'rrpg:map_act'        // 클라 → 서버 { act: 'open'|'refresh'|'warp'|'nav'|'nav_stop', island, poi }
  }
  var ACT = {
    OPEN: 'open',
    REFRESH: 'refresh',
    WARP: 'warp',
    NAV: 'nav',
    NAV_STOP: 'nav_stop'
  }

  var DIM = 'kubejs:rrpg'
  var TOP_Y = 64              // 섬 지표 기준 높이 (마을·광장은 y=64 평지, 발 y=65)
  var SAFE_R = 14             // 마을 안전지대 반경 (적대 몹 스폰/침입 차단 · PvP 차단)
  var PORTAL_R = 4.5          // 포탈 제단 / 마을 중심 자동 해금 반경(4블록)
  var NAV_DONE_R = 6          // 길 안내 도착 판정 반경
  var STARTER_ID = 'starter'
  var UNLOCK_KEY = 'rrpg_unlocked_islands'
  var NAV_KEY = 'rrpg_nav_target'
  var BUILT_KEY_PREFIX = 'rrpg_island_built_'
  // 시작 섬 생성 완료 표식 — 2026-12-20 v4(반경 300 대개편). v3 는 구버전(반경 96) 판별에만 쓴다.
  var STARTER_BUILT_KEY = 'rrpg_built_v4'
  var STARTER_LEGACY_BUILT_KEY = 'rrpg_built_v3'

  // ── 시작 섬(예시 · 반경 300 대개편) 설정 ──────────────────────
  //   · 중심 (0,0) · 기본 반경 300블록(면적 약 9.4배) · 불규칙한 해안선(만·곶·반도)
  //   · 남서쪽 해안(-180,150)의 「모험가 광장」에서 동북쪽 끝 심층 유적(195,-165)으로 갈수록 어려워진다.
  //     1구간 d≤140 (Lv.1~4) → 2구간 d≤250 (Lv.5~10) → 3구간 d≤400 (Lv.11~16) → 4구간 d>400 (Lv.17~21)
  //     (d = 광장 중심에서의 거리)
  //   · 주변 부속 섬 8곳 · 연못 4곳 · 남쪽으로 흐르는 개울(강) 1줄기 · 도로 5줄기
  var STARTER = {
    radius: 300,
    village: { x: -180, z: 150 },
    camp: { x0: -195, x1: -186, z0: 135, z1: 144 },
    zone1R: 14, zone2R: 140, zone3R: 250, zone4R: 400,
    islets: [
      [-330, 115, 24, 21],
      [-175, 285, 26, 22],
      [-20, 305, 20, 23],
      [150, 330, 22, 24],
      [350, 110, 20, 25],
      [225, -265, 26, 26],
      [-310, -185, 22, 27],
      [-95, -300, 20, 28]
    ],
    ponds: [
      { x: -112, z: 105, rx: 8.5, rz: 5.5 },
      { x: -65, z: 45, rx: 9.5, rz: 7.0 },
      { x: 25, z: -75, rx: 8.0, rz: 6.0 },
      { x: 95, z: -155, rx: 8.5, rz: 6.5 }
    ],
    stream: [[-65, 45], [-48, 56], [-34, 78], [-28, 108], [-23, 148], [-20, 190], [-18, 238]],
    streamHalf: 1.3,
    streamShore: 2.5,
    streamBlend: 4.0,
    roads: {
      main: {
        width: 1.65,
        pts: [[-180, 150], [-166, 150], [-155, 122], [-130, 80], [-100, 74], [-70, 84], [-40, 80], [-36, 52], [-30, 26], [-25, -5], [18, -18], [55, -35], [54, -85], [45, -140], [92, -132], [145, -100], [172, -135], [188, -155]]
      },
      hunt2: { width: 1.4, pts: [[-180, 150], [-180, 164], [-163, 186], [-130, 200], [-100, 205]] },
      north: { width: 1.3, pts: [[-180, 150], [-180, 136], [-166, 124], [-155, 122]] },
      west: { width: 1.1, pts: [[-180, 150], [-194, 150], [-212, 146], [-228, 128]] },
      pond1: { width: 1.1, pts: [[-130, 80], [-126, 92], [-124, 105]] }
    },
    // 구간 경계 관문(메인 도로 위) — 좌표 · 진행축 · 표지 문구
    gates: [
      { x: -57, z: 82, alongZ: false, title: '2구간 · 자작나무·참나무 숲', sub: '권장 Lv.5~10' },
      { x: 8, z: -15, alongZ: false, title: '3구간 · 어두운 이끼·바위 언덕', sub: '권장 Lv.11~16' },
      { x: 119, z: -116, alongZ: false, title: '4구간 · 고대 유적 고지대', sub: '권장 Lv.17~21' }
    ]
  }

  // ── 대륙 지도 설계 좌표 (480 x 270 GUI 단위) ───────────────────
  //   시작 섬이 반경 300 으로 커져 9개 섬 전체가 들어오도록 기준 배율과 중심을 조정했다(0.185 → 0.17).
  var MAP = {
    W: 480, H: 270,
    CX: 240, CY: 133,           // 화면 중심 (줌 0 · 전체 보기 기준)
    MID_X: 980, MID_Z: -17,     // 화면 중심에 두는 월드 좌표
    BASE_SCALE: 0.17,           // 줌 0 에서 1블록 = 몇 설계 px 인가
    CELL_PX: 2,                 // 실루엣 픽셀 한 칸 = 설계 2px (줌 0 기준)
    ZOOMS: [0.17, 0.24, 0.30, 0.38, 0.48, 0.62, 0.80, 1.05],   // px / block
    TOPBAR_H: 42,               // 상단 바(탭·제목·줌)가 덮는 높이
    LEGEND_Y: 240,              // 하단 범례 바 시작 y
    LEGEND_H: 28
  }
  var ZOOM_FACTORS = []
  ;(function () {
    for (var zi = 0; zi < MAP.ZOOMS.length; zi++) ZOOM_FACTORS.push(MAP.ZOOMS[zi] / MAP.BASE_SCALE)
  })()

  // ── POI 종류 ─────────────────────────────────────────────────
  var POI_TYPES = {
    village: { id: 'village', label: '마을' },
    hunt: { id: 'hunt', label: '사냥터' },
    boss: { id: 'boss', label: '보스' },
    trial: { id: 'trial', label: '시련의 탑' },
    elite: { id: 'elite', label: '정예 거처' },
    shinigami: { id: 'shinigami', label: '사신 출몰지' },
    portal: { id: 'portal', label: '포탈' }
  }
  var LEGEND = [
    { id: 'locked', label: '잠긴 마을' },
    { id: 'hunt', label: '사냥터' },
    { id: 'boss', label: '보스' },
    { id: 'trial', label: '시련의 탑' },
    { id: 'elite', label: '정예 거처' },
    { id: 'shinigami', label: '사신 출몰지' },
    { id: 'portal', label: '포탈' }
  ]

  // ── 테마별 지형 · 실루엣 설정 ────────────────────────────────
  //   amp: 언덕 진폭 · rim: 외곽 전망 구릉 · terrace: 계단(고원) 높이 · maxH: 지형 상한
  var STYLES = {
    starter: { amp: 0, rim: 0, terrace: 0, maxH: 88 },
    sakura_mushroom: { amp: 2.2, rim: 1.6, terrace: 0, maxH: 70 },
    dark_pumpkin: { amp: 2.6, rim: 1.8, terrace: 0, maxH: 71 },
    rock_savanna: { amp: 2.8, rim: 2.0, terrace: 2, maxH: 72 },
    desert_pyramid: { amp: 2.4, rim: 2.2, terrace: 0, maxH: 71 },
    frozen_peaks: { amp: 5.2, rim: 3.0, terrace: 0, maxH: 75 },
    cursed_grave: { amp: 2.6, rim: 2.0, terrace: 0, maxH: 71 },
    ruined_factory: { amp: 1.6, rim: 1.4, terrace: 0, maxH: 68 },
    dragon_jungle: { amp: 3.4, rim: 2.2, terrace: 0, maxH: 73 }
  }

  // ── 수학 도우미 ──────────────────────────────────────────────
  function clamp(v, lo, hi) {
    if (v < lo) return lo
    if (v > hi) return hi
    return v
  }
  function smooth(t) { return t * t * (3 - 2 * t) }
  function round2(v) { return Math.round(Number(v) * 100) / 100 }
  function hash2(x, z) {
    var n = Math.imul(x | 0, 374761393) + Math.imul(z | 0, 668265263)
    n = (n ^ (n >>> 13)) | 0
    n = Math.imul(n, 1274126177) | 0
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296
  }
  function hash3(x, y, z) {
    var n = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(z | 0, 1274126177)
    n = (n ^ (n >>> 13)) | 0
    n = Math.imul(n, 1103515245) | 0
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296
  }

  // ── 4대륙 + 시작 섬 ──────────────────────────────────────────
  var CONTINENTS = [
    { id: 'all', name: '전체 대륙', short: '전체', color: (0xFF7FB2E5 | 0), islands: [] },
    { id: 'starter', name: '시작의 섬', short: '시작 섬', color: (0xFF8CCB6B | 0), islands: ['starter'] },
    { id: 'c1', name: '초원·숲 군도', short: '초원·숲 군도', color: (0xFFF2A7C6 | 0), islands: ['sakura_mushroom', 'dark_pumpkin'] },
    { id: 'c2', name: '사막·설원 고원', short: '사막·설원 고원', color: (0xFFE8CF8A | 0), islands: ['rock_savanna', 'desert_pyramid', 'frozen_peaks'] },
    { id: 'c3', name: '저주받은 땅', short: '저주받은 땅', color: (0xFF8A7389 | 0), islands: ['cursed_grave'] },
    { id: 'c4', name: '고대 왕국 & 용의 밀림', short: '고대 왕국·밀림', color: (0xFF67B761 | 0), islands: ['ruined_factory', 'dragon_jungle'] }
  ]
  var CONTINENT_BY_ID = {}
  ;(function () {
    for (var ci = 0; ci < CONTINENTS.length; ci++) CONTINENT_BY_ID[CONTINENTS[ci].id] = CONTINENTS[ci]
    // '전체'의 섬 목록 = 모든 섬 (뒤에서 채움)
  })()

  // ── 9개 섬 원본 표 ───────────────────────────────────────────
  //   poi 줄: [type, tag, name, dx, dz, lvMin, lvMax, 설명]
  //     dx,dz 는 섬 중심 기준 월드 오프셋 (실제 구조물·좌표).
  //     '마을(village)'는 (0,0) 고정, '포탈(portal)'은 (10,0) 고정.
  //   고리(rǎng) 배치 순서 = 표에 적힌 순서 그대로 (포탈이 0°=동쪽).
  var RAW = [
    {
      id: 'starter', idx: 0, continent: 'starter',
      name: '시작의 섬', short: '시작 섬',
      biome: 'minecraft:plains', cx: 0, cz: 0, radius: 300, minLv: 1, maxLv: 21,
      seed: 1.0, style: 'starter', builtBy: 'legacy',
      villageName: '모험가 광장', portalName: '초원 포탈', portalNext: 'sakura_mushroom',
      blurb: '남서 해안 모험가 광장 → 동북 심층 유적 (Lv.1~21)',
      palette: { base: (0xFF83C163 | 0), dark: (0xFF5A9A4E | 0), hi: (0xFFA6D97C | 0), shore: (0xFFE3D89B | 0), halo: (0xFF9AD9F2 | 0) },
      pois: [
        ['village', 'village', '모험가 광장', -180, 150, 1, 21, '남서쪽 해안가 안전지대 · 분수 워프 제단과 모험가 캠프'],
        ['portal', 'portal', '초원 포탈', -166, 150, 1, 21, '동쪽 관문 너머 제1대륙 「벚꽃 숲 & 버섯골」로 이어지는 포탈'],
        ['hunt', 'hunt1', '평원 초원', -130, 80, 1, 4, '1구간 · 꽃밭과 나무 다리 연못이 있는 평원 초원'],
        ['hunt', 'hunt2', '벚꽃 해안', -100, 205, 1, 4, '1구간 · 벚꽃나무가 흐드러진 남쪽 모래 해안'],
        ['hunt', 'hunt3', '자작나무 숲길', -40, 80, 5, 8, '2구간 · 하얀 자작나무가 길게 이어지는 숲길'],
        ['hunt', 'hunt4', '참나무 숲과 바위 지대', -25, -5, 8, 10, '2구간 · 굵은 참나무와 이끼 바위 · 무너진 석조 유적'],
        ['hunt', 'hunt5', '어두운 이끼 언덕', 55, -35, 11, 14, '3구간 · 짙은 이끼와 가문비나무가 우거진 어두운 언덕'],
        ['hunt', 'hunt6', '잿빛 바위 고지대', 45, -140, 14, 16, '3구간 · 바위 절벽과 부러진 석주가 이어지는 고지대'],
        ['hunt', 'hunt7', '고대 유적 고지대', 145, -100, 17, 20, '4구간 · 심층암 제단과 보초탑이 남은 고대 유적 고지대'],
        ['boss', 'boss', '유적의 수호자', 195, -165, 21, 21, '4구간 심층암 거대 제단에 출몰하는 시작 섬의 보스']
      ]
    },
    {
      id: 'sakura_mushroom', idx: 1, continent: 'c1',
      name: '벚꽃 숲 & 버섯골', short: '벚꽃 숲',
      biome: 'minecraft:cherry_grove', cx: 420, cz: -120, radius: 80, minLv: 11, maxLv: 20,
      seed: 1.7, style: 'sakura_mushroom', builtBy: 'continent',
      villageName: '벚꽃 마을', portalName: '벚꽃 포탈', portalNext: 'dark_pumpkin',
      blurb: '제1대륙 · 분홍 벚꽃나무와 거대 버섯이 우거진 완만한 숲섬',
      palette: { base: (0xFFF2A7C6 | 0), dark: (0xFFD77FA6 | 0), hi: (0xFFFFD3E4 | 0), shore: (0xFFB8DD92 | 0), halo: (0xFFA6E0F5 | 0) },
      pois: [
        ['village', 'village', '벚꽃 마을', 0, 0, 11, 20, '벚꽃 petals 광장 · 대장간과 여관, 포탈 제단이 있는 안전지대'],
        ['portal', 'portal', '벚꽃 포탈', 10, 0, 11, 20, '제1대륙 다음 섬 「어두운 이끼 숲 & 호박숲」으로 이어지는 포탈'],
        ['hunt', 'hunt1', '벚꽃 숲', -28, 24, 12, 15, '분홍 벚꽃나무가 흐드러진 숲길 · 벚꽃잎이 쌓인 언덕'],
        ['hunt', 'hunt2', '버섯 골', 26, 34, 16, 18, '거대 붉은 버섯과 갈색 버섯이 모여 있는 골짜기'],
        ['boss', 'boss', '거대 버섯 왕', -30, -26, 20, 20, '원형 버섯 제단에 출몰하는 벚꽃 섬의 보스'],
        ['hunt', 'hunt3', '수정 연못가', 34, -30, 15, 17, '반짝이는 물가와 수정·벚꽃 그늘이 있는 사냥터'],
        ['trial', 'trial', '벚꽃 시련의 탑', 2, -50, 18, 20, '높이 솟은 분홍 석탑 · 시련을 통과하면 강해지는 시련의 탑']
      ]
    },
    {
      id: 'dark_pumpkin', idx: 2, continent: 'c1',
      name: '어두운 이끼 숲 & 호박숲', short: '호박숲',
      biome: 'minecraft:dark_forest', cx: 440, cz: 260, radius: 80, minLv: 21, maxLv: 30,
      seed: 2.9, style: 'dark_pumpkin', builtBy: 'continent',
      villageName: '이끼 마을', portalName: '호박 포탈', portalNext: 'rock_savanna',
      blurb: '제1대륙 · 짙은 이끼 숲과 주황 호박등이 빛나는 으스스한 숲섬',
      palette: { base: (0xFF4E6B45 | 0), dark: (0xFF33492F | 0), hi: (0xFF6E8A54 | 0), shore: (0xFF7D8A5A | 0), halo: (0xFF8FD0E8 | 0) },
      pois: [
        ['village', 'village', '이끼 마을', 0, 0, 21, 30, '짙은 이끼와 호박등이 반짝이는 숲속 마을 · 안전지대'],
        ['portal', 'portal', '호박 포탈', 10, 0, 21, 30, '제2대륙 「바위 고원 & 사바나」로 이어지는 포탈'],
        ['hunt', 'hunt1', '이끼 숲', -30, 22, 22, 25, '거대 버섯과 이끼 덮인 큰 나무가 빽빽한 어두운 숲'],
        ['hunt', 'hunt2', '호박밭', 28, 30, 26, 28, '주황 호박과 잭오랜턴이 줄지어 선 호박밭'],
        ['boss', 'boss', '대호박 마귀', -30, -24, 30, 30, '검은 호박 제단에 출몰하는 호박숲의 보스'],
        ['hunt', 'hunt3', '가시덤불 언덕', 34, -28, 25, 27, '가문비 고목과 어두운 이끼 바위가 있는 언덕'],
        ['elite', 'elite', '호박 정예 거처', 2, -50, 28, 30, '정예 몹이 도사리는 으스스한 호박 제단']
      ]
    },
    {
      id: 'rock_savanna', idx: 3, continent: 'c2',
      name: '바위 고원 & 사바나', short: '바위 고원',
      biome: 'minecraft:savanna', cx: 920, cz: 40, radius: 85, minLv: 31, maxLv: 42,
      seed: 3.6, style: 'rock_savanna', builtBy: 'continent',
      villageName: '바위 고원 마을', portalName: '사바나 포탈', portalNext: 'desert_pyramid',
      blurb: '제2대륙 · 계단식 바위 고원과 아카시아 사바나가 펼쳐진 건조한 섬',
      palette: { base: (0xFFA8A45E | 0), dark: (0xFF7E7A42 | 0), hi: (0xFFC7BE7C | 0), shore: (0xFFD4C28C | 0), halo: (0xFF9AD9F2 | 0) },
      pois: [
        ['village', 'village', '바위 고원 마을', 0, 0, 31, 42, '테라코타 지붕과 돌담이 있는 고원 마을 · 안전지대'],
        ['portal', 'portal', '사바나 포탈', 10, 0, 31, 42, '제2대륙 다음 섬 「태양 사막 & 피라미드」로 이어지는 포탈'],
        ['hunt', 'hunt1', '바위 고원', -32, 26, 32, 36, '층층이 솟은 이끼 바위와 아카시아 나무 고원'],
        ['hunt', 'hunt2', '아카시아 사바나', 30, 32, 35, 38, '아카시아 그늘 아래 마른 풀과 흙길이 이어지는 사바나'],
        ['boss', 'boss', '바위 거상', -30, -28, 42, 42, '거대 바위 원형 투기장에 출몰하는 고원의 보스'],
        ['hunt', 'hunt3', '붉은 흙 협곡', 36, -26, 37, 40, '붉은 모래와 석회암 절벽 사이의 협곡'],
        ['elite', 'elite', '고원 정예 거처', 0, -52, 40, 42, '고원 바람이 부는 정예 거처 · 사암 제단']
      ]
    },
    {
      id: 'desert_pyramid', idx: 4, continent: 'c2',
      name: '태양 사막 & 피라미드', short: '태양 사막',
      biome: 'minecraft:desert', cx: 1240, cz: 220, radius: 90, minLv: 43, maxLv: 55,
      seed: 4.4, style: 'desert_pyramid', builtBy: 'continent',
      villageName: '태양 마을', portalName: '사막 포탈', portalNext: 'frozen_peaks',
      blurb: '제2대륙 · 모래 언덕과 거대 피라미드가 우뚝 솟은 태양의 사막섬',
      palette: { base: (0xFFE8CF8A | 0), dark: (0xFFCDAE64 | 0), hi: (0xFFF5E3AC | 0), shore: (0xFFF0DCA0 | 0), halo: (0xFFB5E4F7 | 0) },
      pois: [
        ['village', 'village', '태양 마을', 0, 0, 43, 55, '사암 건물과 야자 그늘, 오아시스 우물이 있는 사막 마을'],
        ['portal', 'portal', '사막 포탈', 10, 0, 43, 55, '제2대륙 마지막 섬 「혹한의 설원」으로 이어지는 포탈'],
        ['hunt', 'hunt1', '태양 사막', -34, 26, 44, 47, '끝없이 펼쳐진 모래 언덕과 선인장 군락'],
        ['hunt', 'hunt2', '피라미드', 32, 32, 48, 51, '계단식 사암 피라미드와 그늘진 내부 통로'],
        ['boss', 'boss', '피라미드의 파라오', -30, -30, 55, 55, '황금 사암 제단에 출몰하는 사막의 보스'],
        ['hunt', 'hunt3', '해골 바위 사구', 36, -28, 50, 53, '뼈처럼 하얀 사암 바위와 붉은 모래가 섞인 사구'],
        ['trial', 'trial', '태양 시련의 탑', 2, -54, 52, 55, '뙤약볕 아래 우뚝 선 사암 오벨리스크 · 시련의 탑']
      ]
    },
    {
      id: 'frozen_peaks', idx: 5, continent: 'c2',
      name: '혹한의 설원', short: '혹한의 설원',
      biome: 'minecraft:snowy_plains', cx: 1060, cz: -300, radius: 85, minLv: 56, maxLv: 65,
      seed: 5.2, style: 'frozen_peaks', builtBy: 'continent',
      villageName: '설원 마을', portalName: '혹한 포탈', portalNext: 'cursed_grave',
      blurb: '제2대륙 · 얼음 첨탑과 눈보라가 몰아치는 혹한의 설원섬',
      palette: { base: (0xFFD7EAF3 | 0), dark: (0xFFA7C6D6 | 0), hi: (0xFFF4FBFF | 0), shore: (0xFFBFDDEC | 0), halo: (0xFFB8E6FA | 0) },
      pois: [
        ['village', 'village', '설원 마을', 0, 0, 56, 65, '얼음벽과 가문비 통나무집이 모인 눈 덮인 마을'],
        ['portal', 'portal', '혹한 포탈', 10, 0, 56, 65, '제3대륙 「무덤 언덕 & 저주받은 땅」으로 이어지는 포탈'],
        ['hunt', 'hunt1', '눈보라 설원', -32, 24, 57, 59, '눈보라가 몰아치는 광활한 설원과 가문비 숲'],
        ['hunt', 'hunt2', '얼음 첨탑', 30, 30, 60, 62, '하늘로 솟은 푸른 얼음 첨탑 군락'],
        ['boss', 'boss', '혹한의 설왕', -28, -28, 65, 65, '얼음 왕좌 제단에 출몰하는 혹한의 보스'],
        ['hunt', 'hunt3', '얼어붙은 호수', 32, -28, 61, 63, '꽁꽁 언 호수와 눈 덮인 소나무 둔덕'],
        ['trial', 'trial', '혹한 시련의 탑', 0, -50, 63, 65, '푸른 얼음으로 지은 설탑 · 시련의 탑']
      ]
    },
    {
      id: 'cursed_grave', idx: 6, continent: 'c3',
      name: '무덤 언덕 & 저주받은 땅', short: '저주받은 땅',
      biome: 'minecraft:soul_sand_valley', cx: 1680, cz: -80, radius: 90, minLv: 66, maxLv: 80,
      seed: 6.1, style: 'cursed_grave', builtBy: 'continent',
      villageName: '망자의 안식처', portalName: '저주 포탈', portalNext: 'ruined_factory',
      blurb: '제3대륙 · 영혼모래와 묘비, 영혼불이 타오르는 저주받은 땅',
      palette: { base: (0xFF6B5A6B | 0), dark: (0xFF473B4E | 0), hi: (0xFF8A7389 | 0), shore: (0xFF8C7A66 | 0), halo: (0xFF7CC0DE | 0) },
      pois: [
        ['village', 'village', '망자의 안식처', 0, 0, 66, 80, '흑석 제단과 영혼랜턴이 타오르는 고요한 안식처 · 안전지대'],
        ['portal', 'portal', '저주 포탈', 10, 0, 66, 80, '제4대륙 「무너진 왕국 & 고대 공장」으로 이어지는 포탈'],
        ['hunt', 'hunt1', '무덤 언덕', -34, 26, 67, 71, '묘비와 뼈 더미가 늘어선 안개 낀 언덕'],
        ['hunt', 'hunt2', '저주받은 땅', 32, 32, 72, 75, '검은 흙과 소울파이어가 흩뿌려진 저주받은 평원'],
        ['hunt', 'hunt3', '영혼모래 골짜기', 36, -28, 75, 78, '영혼모래가 흐르는 움푹한 골짜기'],
        ['boss', 'boss', '무덤의 군주', -30, -30, 80, 80, '거대 흑석 관을 둘러싼 무덤 투기장의 보스'],
        ['shinigami', 'shinigami', '사신 출몰지', 0, -54, 78, 80, '영혼을 거두는 사신이 출몰한다는 검은 제단'],
        ['elite', 'elite', '저주 정예 거처', -2, 52, 76, 80, '저주받은 기사들이 도사리는 흑석 거처']
      ]
    },
    {
      id: 'ruined_factory', idx: 7, continent: 'c4',
      name: '무너진 왕국 & 고대 공장', short: '무너진 왕국',
      biome: 'minecraft:stony_peaks', cx: 2160, cz: -240, radius: 85, minLv: 81, maxLv: 90,
      seed: 7.3, style: 'ruined_factory', builtBy: 'continent',
      villageName: '폐허의 터전', portalName: '고대 포탈', portalNext: 'dragon_jungle',
      blurb: '제4대륙 · 무너진 석조 왕궁과 톱니 고대 공장이 잠든 폐허섬',
      palette: { base: (0xFF9AA0A2 | 0), dark: (0xFF6E7476 | 0), hi: (0xFFBEC4C4 | 0), shore: (0xFFB7B29A | 0), halo: (0xFF92D2EA | 0) },
      pois: [
        ['village', 'village', '폐허의 터전', 0, 0, 81, 90, '무너진 석벽 사이에 세워진 모험가 거점 · 안전지대'],
        ['portal', 'portal', '고대 포탈', 10, 0, 81, 90, '제4대륙 마지막 섬 「용의 밀림 & 심해 해역」으로 이어지는 포탈'],
        ['hunt', 'hunt1', '무너진 왕국', -32, 24, 82, 85, '부서진 석주와 왕궁 계단이 남은 왕국 유적'],
        ['hunt', 'hunt2', '고대 공장', 30, 30, 85, 88, '굴뚝과 톱니 구조물, 쇠사슬이 늘어진 고대 공장'],
        ['boss', 'boss', '왕국의 파수꾼', -28, -28, 90, 90, '왕좌 홀 투기장에 출몰하는 폐허 왕국의 보스'],
        ['hunt', 'hunt3', '잿빛 폐광 언덕', 34, -26, 86, 89, '석탄과 쇠광석이 드러난 잿빛 폐광 언덕'],
        ['trial', 'trial', '고대 시련의 탑', 0, -50, 88, 90, '반쯤 무너진 고대 석탑 · 시련의 탑']
      ]
    },
    {
      id: 'dragon_jungle', idx: 8, continent: 'c4',
      name: '용의 밀림 & 심해 해역', short: '용의 밀림',
      biome: 'minecraft:jungle', cx: 2220, cz: 180, radius: 95, minLv: 91, maxLv: 100,
      seed: 8.7, style: 'dragon_jungle', builtBy: 'continent',
      villageName: '밀림의 정착지', portalName: '용의 포탈', portalNext: '',
      blurb: '제4대륙 · 거대 정글 나무와 고대 용의 기운이 감도는 최종 섬',
      palette: { base: (0xFF3F8F4E | 0), dark: (0xFF2A6B3A | 0), hi: (0xFF67B761 | 0), shore: (0xFFE2D8A0 | 0), halo: (0xFF9AD9F2 | 0) },
      pois: [
        ['village', 'village', '밀림의 정착지', 0, 0, 91, 100, '거대 정글 나무 위에 지은 통나무 거점 · 안전지대'],
        ['portal', 'portal', '용의 포탈', 10, 0, 91, 100, '최종 섬의 포탈 · 모든 대륙을 돌파하면 다시 어디로든 이동할 수 있어요'],
        ['hunt', 'hunt1', '용의 밀림', -36, 28, 91, 94, '하늘을 가린 거대 정글 나무와 덩굴이 얽힌 밀림'],
        ['hunt', 'hunt2', '심해 해역', 34, 34, 95, 97, '짙푸른 물빛 호수와 산호·해초가 있는 심해 해역'],
        ['hunt', 'hunt3', '거대 나무 정글', 38, -30, 96, 98, '중심부의 거대한 정글 나무 군락'],
        ['boss', 'boss', '고대 용의 지배자', -32, -30, 100, 100, '용의 화석과 제단이 있는 최종 보스 투기장'],
        ['shinigami', 'shinigami', '사신 출몰지', 2, -58, 98, 100, '용의 무덤가에 나타나는 사신의 출몰지'],
        ['elite', 'elite', '밀림 정예 거처', -2, 58, 97, 100, '거대 나무 뿌리 아래 숨겨진 정예 거처']
      ]
    }
  ]

  // ── 섬 · POI 객체로 확장 + 맵 위 표시 좌표 계산 ─────────────
  var ISLANDS = []
  var ISLAND_BY_ID = {}
  var POIS = []
  var POI_BY_ID = {}

  function projectWorld(x, z) {
    return {
      x: MAP.CX + (Number(x) - MAP.MID_X) * MAP.BASE_SCALE,
      y: MAP.CY + (Number(z) - MAP.MID_Z) * MAP.BASE_SCALE
    }
  }

  function lvTextOf(type, lvMin, lvMax) {
    if (type === 'village') return '안전지대 · Lv.' + lvMin + '~' + lvMax
    if (type === 'portal') return '다음 지역 연결'
    if (lvMin === lvMax) return 'Lv.' + lvMin
    return 'Lv.' + lvMin + '~' + lvMax
  }

  // 시작 섬 POI 마커는 실제 월드 좌표를 따라가되 서로 겹치지 않게 결정적으로 조금씩 밀어낸다.
  //   (포탈은 마을 바로 동쪽 십자 관문이라 지도에서는 마을에서 11px 오른쪽에 세운다)
  function relaxStarterMarkers(isl) {
    var i, j
    var vp = isl.poiById[isl.id + ':village']
    var list = []
    for (i = 0; i < isl.pois.length; i++) {
      if (isl.pois[i].type === 'village') continue
      list.push(isl.pois[i])
    }
    for (i = 0; i < list.length; i++) {
      if (list[i].type === 'portal') { list[i].mx = round2(vp.mx + 11); list[i].my = vp.my }
    }
    var MIN_D = 10.6
    for (var iter = 0; iter < 80; iter++) {
      var moved = false
      for (i = 0; i < list.length; i++) {
        for (j = i + 1; j < list.length; j++) {
          var a = list[i], b = list[j]
          var dx = b.mx - a.mx, dy = b.my - a.my
          var d = Math.sqrt(dx * dx + dy * dy)
          if (d >= MIN_D - 0.001) continue
          if (d < 0.001) { dx = 1; dy = 0; d = 1 }
          var push = (MIN_D - d) / 2 + 0.02
          var ux = dx / d, uy = dy / d
          a.mx = round2(a.mx - ux * push); a.my = round2(a.my - uy * push)
          b.mx = round2(b.mx + ux * push); b.my = round2(b.my + uy * push)
          moved = true
        }
        var p = list[i]
        var vx = p.mx - vp.mx, vy = p.my - vp.my
        var vd = Math.sqrt(vx * vx + vy * vy)
        if (vd < MIN_D) {
          if (vd < 0.001) { vx = 1; vy = 0; vd = 1 }
          p.mx = round2(vp.mx + (vx / vd) * MIN_D); p.my = round2(vp.my + (vy / vd) * MIN_D)
          moved = true
        }
      }
      if (!moved) break
    }
    for (i = 0; i < list.length; i++) {
      var q = list[i]
      if (q.mx < 6) q.mx = 6
      if (q.mx > 474) q.mx = 474
      if (q.my < 46) q.my = 46
      if (q.my > 238) q.my = 238
    }
  }

  function expand() {
    var i, j
    for (i = 0; i < RAW.length; i++) {
      var src = RAW[i]
      // 마을·포탈 실제 좌표 (시작 섬은 마을이 남서쪽 구석 (-180,150), 테마 섬은 중심·중심+10)
      var vdx = 0, vdz = 0, pdx = 10, pdz = 0, foundV = false, foundP = false
      for (j = 0; j < src.pois.length; j++) {
        var rw = src.pois[j]
        if (rw[0] === 'village' && !foundV) { vdx = rw[3]; vdz = rw[4]; foundV = true }
        if (rw[0] === 'portal' && !foundP) { pdx = rw[3]; pdz = rw[4]; foundP = true }
      }
      var isl = {
        id: src.id, idx: src.idx, continent: src.continent,
        name: src.name, short: src.short,
        biome: src.biome,
        center: { x: src.cx, z: src.cz },
        radius: src.radius, minLv: src.minLv, maxLv: src.maxLv,
        seed: src.seed, style: src.style, builtBy: src.builtBy,
        villageName: src.villageName, portalName: src.portalName, portalNext: src.portalNext,
        blurb: src.blurb, palette: src.palette,
        rawPois: src.pois,
        pois: [], poiById: {},
        village: { name: src.villageName, x: src.cx + vdx, z: src.cz + vdz, safe: SAFE_R },
        portal: { name: src.portalName, x: src.cx + pdx, z: src.cz + pdz, next: src.portalNext }
      }
      var ic = projectWorld(src.cx, src.cz)
      isl.mxc = round2(ic.x)
      isl.myc = round2(ic.y)
      isl.mr = round2(src.radius * MAP.BASE_SCALE)
      ISLANDS.push(isl)
      ISLAND_BY_ID[isl.id] = isl
      CONTINENT_BY_ID[isl.continent].islands = CONTINENT_BY_ID[isl.continent].islands || []
    }
    for (i = 0; i < ISLANDS.length; i++) {
      var isl2 = ISLANDS[i]
      // '전체' 대륙에도 섬 목록 채움
      if (CONTINENT_BY_ID['all'].islands.indexOf(isl2.id) < 0) CONTINENT_BY_ID['all'].islands.push(isl2.id)
      var isStarter = isl2.id === STARTER_ID
      // 고리(방사형) 배치 — 테마 섬은 마을=중심, 나머지는 반지름 ringR 원 위에 등각 배치
      // 시작 섬은 반경 300 대개편에 맞춰 실제 월드 좌표를 지도에 그대로 투영한다.
      var ring = []
      for (j = 0; j < isl2.rawPois.length; j++) {
        var row = isl2.rawPois[j]
        if (row[0] !== 'village') ring.push(row)
      }
      var ringR = ring.length >= 7 ? 14 : 13
      var ringIdx = 0
      for (j = 0; j < isl2.rawPois.length; j++) {
        var p = isl2.rawPois[j]
        var type = p[0], tag = p[1], pname = p[2], dx = p[3], dz = p[4], lvMin = p[5], lvMax = p[6], desc = p[7]
        var poi = {
          id: isl2.id + ':' + tag, tag: tag, island: isl2.id, type: type,
          name: pname, dx: dx, dz: dz,
          x: isl2.center.x + dx, z: isl2.center.z + dz,
          lvMin: lvMin, lvMax: lvMax,
          lvText: lvTextOf(type, lvMin, lvMax),
          desc: desc,
          mx: 0, my: 0
        }
        if (type === 'portal') {
          poi.next = isl2.portalNext || ''
          isl2.portal.x = poi.x
          isl2.portal.z = poi.z
        }
        if (type === 'village') {
          isl2.village.x = poi.x
          isl2.village.z = poi.z
        }
        if (isStarter) {
          var pj = projectWorld(poi.x, poi.z)
          poi.mx = round2(pj.x)
          poi.my = round2(pj.y)
        } else if (type === 'village') {
          poi.mx = isl2.mxc
          poi.my = isl2.myc
        } else {
          var ang = (ringIdx * 2 * Math.PI) / ring.length - Math.PI / 2 * 0 // 0° = 동쪽
          poi.mx = round2(isl2.mxc + Math.cos(ang) * ringR)
          poi.my = round2(isl2.myc + Math.sin(ang) * ringR)
          ringIdx++
        }
        isl2.pois.push(poi)
        isl2.poiById[poi.id] = poi
        POIS.push(poi)
        POI_BY_ID[poi.id] = poi
      }
      if (isStarter) {
        relaxStarterMarkers(isl2)
        // 부속 섬까지 포함한 지도 투영 범위와 섬 이름 라벨 위치(남쪽 끝 아래)
        var q0 = projectWorld(-360, -325)
        var q1 = projectWorld(375, 356)
        isl2.mapBounds = { x0: round2(q0.x), x1: round2(q1.x), y0: round2(q0.y), y1: round2(q1.y) }
        isl2.labelY = round2(q1.y + 4)
      }
    }
  }
  expand()

  // ── 시작 섬 모양 · 지형 (반경 300 · 불규칙 해안선 + 만·곶·부속 섬·연못·개울) ─────────
  function gaussAngle(a, a0, sig) {
    var d = (a - a0 + Math.PI) % (2 * Math.PI) - Math.PI
    if (d < -Math.PI) d += 2 * Math.PI
    return Math.exp(-(d * d) / (2 * sig * sig))
  }
  function starterShapeRadius(dx, dz) {
    var a = Math.atan2(dz, dx)
    var f = 0.955
      + 0.105 * Math.sin(2 * a + 0.55)
      + 0.070 * Math.sin(3 * a - 1.75)
      + 0.048 * Math.sin(5 * a + 2.40)
      + 0.025 * Math.sin(8 * a + 0.35)
      + 0.015 * Math.sin(13 * a - 1.10)
    var nx = Math.cos(a), nz = Math.sin(a)
    f += 0.030 * Math.sin(nx * 7.3 + nz * 4.1 + 1.2) * Math.cos(nz * 6.7 - nx * 3.9 + 0.4)
    f += 0.018 * Math.sin(nx * 15.1 - nz * 12.7 + 2.3)
    f += 0.100 * gaussAngle(a, 140 * Math.PI / 180, 30 * Math.PI / 180)   // 남서 해안 로브(마을)
    f += 0.075 * gaussAngle(a, -37 * Math.PI / 180, 26 * Math.PI / 180)  // 북동 곶(심층 유적)
    f += 0.055 * gaussAngle(a, 8 * Math.PI / 180, 14 * Math.PI / 180)    // 동쪽 곶
    f += 0.050 * gaussAngle(a, 187 * Math.PI / 180, 16 * Math.PI / 180)  // 서쪽 곶
    f -= 0.130 * gaussAngle(a, 77 * Math.PI / 180, 16 * Math.PI / 180)   // 남동 만
    f -= 0.100 * gaussAngle(a, -118 * Math.PI / 180, 14 * Math.PI / 180) // 북북서 협만
    if (f < 0.72) f = 0.72
    if (f > 1.07) f = 1.07
    return STARTER.radius * f
  }
  function starterIsletAt(dx, dz) {
    var ls = STARTER.islets
    for (var i = 0; i < ls.length; i++) {
      var il = ls[i]
      var ex = dx - il[0], ez = dz - il[1]
      var d = Math.sqrt(ex * ex + ez * ez)
      if (d > il[2] * 1.25) continue
      var a = Math.atan2(ez, ex)
      var rr = il[2] * (0.86 + 0.12 * Math.sin(3 * a + il[3]) + 0.06 * Math.sin(5 * a - il[3] * 1.3))
      if (d <= rr) return { idx: i, d: d, rr: rr, def: il }
    }
    return null
  }
  function starterInsideWithMargin(dx, dz, margin) {
    var m = Number(margin) || 0
    var r = Math.sqrt(dx * dx + dz * dz)
    if (r <= starterShapeRadius(dx, dz) + m) return true
    if (starterIsletAt(dx, dz)) return true
    if (m > 0) {
      var ls = STARTER.islets
      for (var i = 0; i < ls.length; i++) {
        var q = ls[i]
        var ex = dx - q[0], ez = dz - q[1]
        var d = Math.sqrt(ex * ex + ez * ez)
        if (d <= q[2] * 1.04 + m) return true
      }
    }
    return false
  }
  function insideStarter(x, z, margin) {
    var ex = Number(x), ez = Number(z)
    if (!isFinite(ex) || !isFinite(ez)) return false
    return starterInsideWithMargin(ex, ez, margin)
  }
  function starterCliffAt(x, z) {
    var a = Math.atan2(z, x)
    return 0.9 * gaussAngle(a, -37 * Math.PI / 180, 20 * Math.PI / 180)
      + 0.9 * gaussAngle(a, 187 * Math.PI / 180, 16 * Math.PI / 180)
      + 0.7 * gaussAngle(a, 8 * Math.PI / 180, 12 * Math.PI / 180)
  }
  function starterZoneOf(x, z) {
    var dx = x - STARTER.village.x, dz = z - STARTER.village.z
    var d2 = dx * dx + dz * dz
    if (d2 <= STARTER.zone1R * STARTER.zone1R) return 0
    if (d2 <= STARTER.zone2R * STARTER.zone2R) return 1
    if (d2 <= STARTER.zone3R * STARTER.zone3R) return 2
    if (d2 <= STARTER.zone4R * STARTER.zone4R) return 3
    return 4
  }
  function starterHeightAt(x, z) {
    var vx = STARTER.village.x, vz = STARTER.village.z
    var dxv = x - vx, dzv = z - vz
    var dV = Math.sqrt(dxv * dxv + dzv * dzv)
    if (dV <= 14) return TOP_Y
    if (x >= STARTER.camp.x0 && x <= STARTER.camp.x1 && z >= STARTER.camp.z0 && z <= STARTER.camp.z1) return TOP_Y
    var il = starterIsletAt(x, z)
    if (il) {
      var ti = il.d / il.rr
      if (ti > 0.82) return 63
      var hi = 64 + (il.idx % 2 === 0 ? 1 : 0) + (ti < 0.45 ? 1 : 0)
      if (hi > 66) hi = 66
      return hi
    }
    var r = Math.sqrt(x * x + z * z)
    var sr = starterShapeRadius(x, z)
    if (r > sr + 1) return TOP_Y
    var h = 64.9
      + 1.15 * Math.sin(x * 0.031 + 0.4) * Math.cos(z * 0.027 - 0.8)
      + 0.85 * Math.sin((x + z) * 0.021 + 1.1)
      + 0.45 * Math.cos(x * 0.071 - z * 0.057)
    h += 2.4 * smooth(clamp((dV - 95) / 150, 0, 1))
    h += 4.6 * smooth(clamp((dV - 225) / 160, 0, 1))
    h += 5.2 * smooth(clamp((dV - 375) / 130, 0, 1))
    h += smooth(clamp((dV - 190) / 110, 0, 1)) * 1.5 * Math.sin(x * 0.047 - z * 0.039 + 1.0) * Math.cos(z * 0.043 + x * 0.02 - 0.4)
    h += smooth(clamp((dV - 350) / 100, 0, 1)) * 1.9 * Math.sin(x * 0.083 + z * 0.061 + 2.0) * Math.sin(z * 0.077 - x * 0.05 + 0.6)
    h += 0.35 * Math.sin(x * 0.19 + z * 0.13) * Math.sin(z * 0.17 - x * 0.11 + 0.7)
    var cliff = starterCliffAt(x, z)
    var edge = sr - r
    if (edge < 26) {
      var et = smooth(clamp(edge / 26, 0, 1))
      if (cliff > 0.35) {
        var bedge = 64 + 4.5 * cliff + 1.2 * Math.sin(x * 0.15 + z * 0.11)
        h = bedge + (h - bedge) * et
      } else {
        h = 64 + (h - 64) * et
      }
    }
    var tv = smooth(clamp((dV - 14) / 20, 0, 1))
    h = 64 + (h - 64) * tv
    var e = starterPondE(x, z)
    if (e < 0.55) return 62
    if (e < 1.0) return 63
    if (e < 1.6) {
      var w = smooth(clamp((e - 1.0) / 0.6, 0, 1))
      h = 64 + (h - 64) * w
    }
    var sd = starterStreamDistance(x, z)
    if (sd < STARTER.streamHalf) return 62
    if (sd < STARTER.streamShore) return 63
    if (sd < STARTER.streamBlend) {
      var ws = smooth(clamp((sd - STARTER.streamShore) / (STARTER.streamBlend - STARTER.streamShore), 0, 1))
      h = 64 + (h - 64) * ws
    }
    var out = Math.floor(h + 0.5)
    if (out < 64) out = 64
    if (out > 88) out = 88
    return out
  }
  function segDist(px, pz, ax, az, bx, bz) {
    var vx = bx - ax, vz = bz - az
    var l2 = vx * vx + vz * vz
    if (l2 <= 0.0001) return Math.sqrt((px - ax) * (px - ax) + (pz - az) * (pz - az))
    var t = ((px - ax) * vx + (pz - az) * vz) / l2
    if (t < 0) t = 0
    if (t > 1) t = 1
    var qx = ax + vx * t, qz = az + vz * t
    return Math.sqrt((px - qx) * (px - qx) + (pz - qz) * (pz - qz))
  }
  var STARTER_ROAD_SEGS = []
  ;(function () {
    for (var k in STARTER.roads) {
      var rd = STARTER.roads[k]
      for (var i = 0; i < rd.pts.length - 1; i++) {
        var ax = rd.pts[i][0], az = rd.pts[i][1], bx = rd.pts[i + 1][0], bz = rd.pts[i + 1][1]
        STARTER_ROAD_SEGS.push({
          ax: ax, az: az, bx: bx, bz: bz, w: rd.width, name: k,
          x0: Math.min(ax, bx), x1: Math.max(ax, bx), z0: Math.min(az, bz), z1: Math.max(az, bz)
        })
      }
    }
  })()
  var STARTER_STREAM_SEGS = []
  ;(function () {
    var st = STARTER.stream
    for (var i = 0; i < st.length - 1; i++) {
      var ax = st[i][0], az = st[i][1], bx = st[i + 1][0], bz = st[i + 1][1]
      STARTER_STREAM_SEGS.push({
        ax: ax, az: az, bx: bx, bz: bz,
        x0: Math.min(ax, bx), x1: Math.max(ax, bx), z0: Math.min(az, bz), z1: Math.max(az, bz)
      })
    }
  })()
  // 도로 중심선까지 거리에서 도로 반폭을 뺀 값 (≤0 이면 도로 위)
  //   선분마다 넉넉한 경계상자로 먼저 걸러 27만 칸 지형 계산을 빠르게 한다
  var STARTER_ROAD_PAD = 9
  function starterRoadDistance(x, z) {
    var best = 1e9
    for (var i = 0; i < STARTER_ROAD_SEGS.length; i++) {
      var s = STARTER_ROAD_SEGS[i]
      var pad = s.w + STARTER_ROAD_PAD
      if (x < s.x0 - pad || x > s.x1 + pad || z < s.z0 - pad || z > s.z1 + pad) continue
      var d = segDist(x, z, s.ax, s.az, s.bx, s.bz) - s.w
      if (d < best) best = d
    }
    return best
  }
  function starterRoadNameAt(x, z) {
    var best = 1e9, name = ''
    for (var i = 0; i < STARTER_ROAD_SEGS.length; i++) {
      var s = STARTER_ROAD_SEGS[i]
      var pad = s.w + STARTER_ROAD_PAD
      if (x < s.x0 - pad || x > s.x1 + pad || z < s.z0 - pad || z > s.z1 + pad) continue
      var d = segDist(x, z, s.ax, s.az, s.bx, s.bz) - s.w
      if (d < best) { best = d; name = s.name }
    }
    return name
  }
  function starterStreamDistance(x, z) {
    var best = 1e9
    for (var i = 0; i < STARTER_STREAM_SEGS.length; i++) {
      var s = STARTER_STREAM_SEGS[i]
      if (x < s.x0 - STARTER_ROAD_PAD || x > s.x1 + STARTER_ROAD_PAD || z < s.z0 - STARTER_ROAD_PAD || z > s.z1 + STARTER_ROAD_PAD) continue
      var d = segDist(x, z, s.ax, s.az, s.bx, s.bz)
      if (d < best) best = d
    }
    return best
  }
  function starterPondE(x, z) {
    var best = 1e9
    var ps = STARTER.ponds
    for (var i = 0; i < ps.length; i++) {
      var p = ps[i]
      var ex = (x - p.x) / p.rx, ez = (z - p.z) / p.rz
      var e = Math.sqrt(ex * ex + ez * ez)
      if (e < best) best = e
    }
    return best
  }

  // ── 섬 모양 · 지형 높이 (순수 함수 — 서버 생성기와 QA 가 같이 쓴다) ──
  //   테마 섬: 각도에 따른 결정적 울퉁불퉁 반경 (0.805 ~ 1.035 × radius)
  //   시작 섬: 반경 300 불규칙 해안선(다중 옥타브 + 2D 노이즈 + 만·곶) + 부속 섬
  function shapeRadius(isl, dx, dz) {
    if (isl && isl.id === STARTER_ID) return starterShapeRadius(dx, dz)
    var a = Math.atan2(dz, dx)
    var ph = isl.seed * 1.7
    var f = 0.92 + 0.06 * Math.sin(3 * a + ph) + 0.035 * Math.sin(5 * a - ph * 1.3) + 0.02 * Math.sin(8 * a + 0.8)
    return isl.radius * f
  }
  function insideIsland(isl, dx, dz) {
    var r = Math.sqrt(dx * dx + dz * dz)
    if (r <= shapeRadius(isl, dx, dz)) return true
    if (isl && isl.id === STARTER_ID && starterIsletAt(dx, dz)) return true
    return false
  }
  // 지표(맨 위 고체 블록)의 y. 테마 섬 안전지대(r≤14)는 64 평지, 밖은 완만한 언덕 + 외곽 구릉.
  //   시작 섬은 시작 섬 전용 입체 지형 함수(광장 64 · 구간별 상승 64→88 · 연못/개울 분지 62~63)를 쓴다.
  function terrainHeight(isl, dx, dz) {
    if (isl && isl.id === STARTER_ID) return starterHeightAt(dx, dz)
    var r = Math.sqrt(dx * dx + dz * dz)
    if (r <= SAFE_R) return TOP_Y
    var st = STYLES[isl.style] || STYLES.starter
    if (!st.amp) return TOP_Y
    var seed = isl.seed
    var t = smooth(clamp((r - SAFE_R) / 10, 0, 1))
    var wave = st.amp * 0.5 * Math.sin(dx * 0.07 + seed) * Math.cos(dz * 0.06 - seed * 0.6)
      + st.amp * 0.35 * Math.sin((dx + dz) * 0.045 + seed * 1.7)
      + 0.5 * Math.sin(dx * 0.19 - dz * 0.15 + seed)
    var h = TOP_Y + 1.0 + wave * t
    var rimT = clamp((r - isl.radius * 0.78) / (isl.radius * 0.17), 0, 1)
    h += rimT * rimT * st.rim
    h += 0.35 * Math.sin(dx * 0.41 + seed) * Math.sin(dz * 0.37 - seed)
    var out = Math.round(h)
    if (st.terrace > 0) out = Math.round(out / st.terrace) * st.terrace
    if (out < TOP_Y) out = TOP_Y
    if (out > st.maxH) out = st.maxH
    return out
  }

  // ── 섬 판정 도우미 ───────────────────────────────────────────
  function islandById(id) { return ISLAND_BY_ID[String(id || '')] || null }
  function poiById(id) { return POI_BY_ID[String(id || '')] || null }
  function continentById(id) { return CONTINENT_BY_ID[String(id || '')] || null }
  // 좌표가 섬 안(해안선 안쪽)이면 그 섬, 아니면 null. margin>0 이면 해안선 밖 여유까지 포함.
  function islandAt(x, z, margin) {
    var ex = Number(x), ez = Number(z)
    if (!isFinite(ex) || !isFinite(ez)) return null
    var best = null
    var bestR = 0
    var mg = margin || 0
    for (var i = 0; i < ISLANDS.length; i++) {
      var isl = ISLANDS[i]
      var dx = ex - isl.center.x, dz = ez - isl.center.z
      var r = Math.sqrt(dx * dx + dz * dz)
      var sr = shapeRadius(isl, dx, dz) + mg
      var hit = r <= sr
      if (!hit && isl.id === STARTER_ID) hit = starterInsideWithMargin(dx, dz, mg)
      if (hit) {
        if (best === null || isl.radius > bestR) { best = isl; bestR = isl.radius }
      }
    }
    return best
  }
  // 가장 가까운 섬 (해안선 안쪽이 아니어도) — void 안내/구제용
  function nearestIsland(x, z) {
    var ex = Number(x), ez = Number(z)
    if (!isFinite(ex) || !isFinite(ez)) return null
    var best = null, bestD = 1e18
    for (var i = 0; i < ISLANDS.length; i++) {
      var isl = ISLANDS[i]
      var dx = ex - isl.center.x, dz = ez - isl.center.z
      var d = dx * dx + dz * dz
      if (d < bestD) { bestD = d; best = isl }
    }
    return best
  }
  function nextIsland(id) {
    var isl = islandById(id)
    if (!isl || !isl.portalNext) return null
    return islandById(isl.portalNext)
  }
  function portalPoiOf(islandId) {
    var isl = islandById(islandId)
    if (!isl) return null
    for (var i = 0; i < isl.pois.length; i++) if (isl.pois[i].type === 'portal') return isl.pois[i]
    return null
  }
  function villagePoiOf(islandId) {
    var isl = islandById(islandId)
    if (!isl) return null
    for (var i = 0; i < isl.pois.length; i++) if (isl.pois[i].type === 'village') return isl.pois[i]
    return null
  }
  // 섬들만이 아니라 '마을 반경 SAFE_R' 안인지 (PvP/몹 차단 공용 판정)
  function inSafeZone(x, z) {
    var ex = Number(x), ez = Number(z)
    if (!isFinite(ex) || !isFinite(ez)) return false
    for (var i = 0; i < ISLANDS.length; i++) {
      var c = ISLANDS[i].village
      var dx = ex - c.x, dz = ez - c.z
      if (dx * dx + dz * dz <= (SAFE_R + 0.5) * (SAFE_R + 0.5)) return true
    }
    return false
  }
  function distToVillage(islandId, x, z) {
    var isl = islandById(islandId)
    if (!isl) return 1e18
    var dx = Number(x) - isl.village.x, dz = Number(z) - isl.village.z
    return Math.sqrt(dx * dx + dz * dz)
  }

  // ── 해금 목록 문자열 도우미 ─────────────────────────────────
  //   CSV 'starter,sakura_mushroom' ↔ { starter:true, sakura_mushroom:true } (starter 는 항상 포함)
  function parseUnlocked(csv) {
    var out = {}
    out[STARTER_ID] = true
    var parts = String(csv || '').split(',')
    for (var i = 0; i < parts.length; i++) {
      var s = parts[i].replace(/^\s+|\s+$/g, '')
      if (s && ISLAND_BY_ID[s]) out[s] = true
    }
    return out
  }
  function unlockedCsv(map) {
    var out = []
    for (var i = 0; i < ISLANDS.length; i++) {
      var id = ISLANDS[i].id
      if (map && map[id]) out.push(id)
    }
    if (out.indexOf(STARTER_ID) < 0) out.unshift(STARTER_ID)
    return out.join(',')
  }
  function unlockedList(csv) {
    var m = parseUnlocked(csv)
    var out = []
    for (var i = 0; i < ISLANDS.length; i++) if (m[ISLANDS[i].id]) out.push(ISLANDS[i].id)
    return out
  }
  function builtFlagKey(id) { return BUILT_KEY_PREFIX + String(id) }

  // ── 픽셀 실루엣 미리 계산 (지도 렌더용) ─────────────────────
  //   각 섬: 전역 셀 [gx, gy, tone] — gx,gy 는 섬 맵 중심에서의 CELL_PX 격자 오프셋 (줌 0)
  //   tone: 0 기본 · 1 어두움 · 2 밝음 · 3 해안 · 4 얕은 바다 테두리
  function starterSilhouetteTone(zone, d, n) {
    if (d > 0.84) return 3
    if (zone === 0) return n > 0.5 ? 2 : 0
    if (zone === 1) return n < 0.28 ? 2 : (n < 0.72 ? 0 : 1)
    if (zone === 2) return n < 0.34 ? 0 : (n < 0.72 ? 1 : 2)
    if (zone === 3) return n < 0.55 ? 1 : (n < 0.8 ? 0 : 2)
    return n < 0.78 ? 1 : 0
  }
  function buildStarterSilhouette(isl) {
    var cells = []
    var cellWorld = MAP.CELL_PX / MAP.BASE_SCALE
    var radCells = Math.ceil((400 * MAP.BASE_SCALE + 4) / MAP.CELL_PX)
    var gx, gy
    var ls = STARTER.islets
    for (gy = -radCells; gy <= radCells; gy++) {
      for (gx = -radCells; gx <= radCells; gx++) {
        var dx = gx * cellWorld, dz = gy * cellWorld
        var r = Math.sqrt(dx * dx + dz * dz)
        var sr = starterShapeRadius(dx, dz)
        var n = hash2(gx + 11, gy - 5)
        if (r <= sr) {
          cells.push([gx, gy, starterSilhouetteTone(starterZoneOf(dx, dz), r / sr, n)])
        } else if (r <= sr * 1.07) {
          cells.push([gx, gy, 4])
        } else {
          var il = starterIsletAt(dx, dz)
          if (il) {
            var td = il.d / il.rr
            var tone = 0
            if (td > 0.78) tone = 3
            else {
              var zz = starterZoneOf(dx, dz)
              tone = zz >= 4 ? 1 : (n < 0.35 ? 1 : (n > 0.7 ? 2 : 0))
            }
            cells.push([gx, gy, tone])
          } else {
            var halo = false
            for (var q = 0; q < ls.length; q++) {
              var ex = dx - ls[q][0], ez = dz - ls[q][1]
              if (ex * ex + ez * ez <= (ls[q][2] * 1.28) * (ls[q][2] * 1.28)) { halo = true; break }
            }
            if (halo) cells.push([gx, gy, 4])
          }
        }
      }
    }
    return cells
  }
  function buildSilhouette(isl) {
    if (isl && isl.id === STARTER_ID) return buildStarterSilhouette(isl)
    var cells = []
    var cellWorld = MAP.CELL_PX / MAP.BASE_SCALE
    var radCells = Math.ceil((isl.radius * MAP.BASE_SCALE + 4) / MAP.CELL_PX)
    var gx, gy
    for (gy = -radCells; gy <= radCells; gy++) {
      for (gx = -radCells; gx <= radCells; gx++) {
        var dx = gx * cellWorld
        var dz = gy * cellWorld
        var r = Math.sqrt(dx * dx + dz * dz)
        var sr = shapeRadius(isl, dx, dz)
        if (r <= sr) {
          var d = r / sr
          var tone = 0
          if (d > 0.84) tone = 3
          else {
            var n = hash2(gx + isl.idx * 37, gy - isl.idx * 19)
            var n2 = hash2(Math.round(dx / 22) + 11 + isl.idx * 7, Math.round(dz / 22) - 5)
            if (n < 0.36) tone = 1
            else if (n > 0.66 || n2 > 0.72) tone = 2
            else tone = 0
          }
          cells.push([gx, gy, tone])
        } else if (r <= sr * 1.10) {
          cells.push([gx, gy, 4])
        }
      }
    }
    return cells
  }
  ;(function () {
    for (var i = 0; i < ISLANDS.length; i++) ISLANDS[i].cells = buildSilhouette(ISLANDS[i])
  })()

  // ── 서버 · 클라 다리 그릇 ───────────────────────────────────
  var srv = {}   // RRPG_Continent_Server_v1.js 가 채움
  var cli = {}   // RRPG_Map_Client_v1.js 가 채움

  return {
    VERSION: VERSION,
    CH: CH, ACT: ACT,
    DIM: DIM, TOP_Y: TOP_Y, SAFE_R: SAFE_R, PORTAL_R: PORTAL_R, NAV_DONE_R: NAV_DONE_R,
    STARTER_ID: STARTER_ID, UNLOCK_KEY: UNLOCK_KEY, NAV_KEY: NAV_KEY, BUILT_KEY_PREFIX: BUILT_KEY_PREFIX,
    STARTER_BUILT_KEY: STARTER_BUILT_KEY, STARTER_LEGACY_BUILT_KEY: STARTER_LEGACY_BUILT_KEY,
    STARTER: STARTER,
    MAP: MAP, ZOOM_FACTORS: ZOOM_FACTORS,
    POI_TYPES: POI_TYPES, LEGEND: LEGEND, STYLES: STYLES,
    CONTINENTS: CONTINENTS, CONTINENT_BY_ID: CONTINENT_BY_ID,
    ISLANDS: ISLANDS, ISLAND_BY_ID: ISLAND_BY_ID,
    POIS: POIS, POI_BY_ID: POI_BY_ID,
    clamp: clamp, smooth: smooth, round2: round2, hash2: hash2, hash3: hash3,
    projectWorld: projectWorld,
    shapeRadius: shapeRadius, insideIsland: insideIsland, terrainHeight: terrainHeight,
    starterShapeRadius: starterShapeRadius, starterIsletAt: starterIsletAt,
    starterInsideWithMargin: starterInsideWithMargin, insideStarter: insideStarter,
    starterHeightAt: starterHeightAt, starterZoneOf: starterZoneOf, starterCliffAt: starterCliffAt,
    starterRoadDistance: starterRoadDistance, starterRoadNameAt: starterRoadNameAt,
    starterStreamDistance: starterStreamDistance, starterPondE: starterPondE,
    islandById: islandById, poiById: poiById, continentById: continentById,
    islandAt: islandAt, nearestIsland: nearestIsland, nextIsland: nextIsland,
    portalPoiOf: portalPoiOf, villagePoiOf: villagePoiOf,
    inSafeZone: inSafeZone, distToVillage: distToVillage,
    parseUnlocked: parseUnlocked, unlockedCsv: unlockedCsv, unlockedList: unlockedList,
    builtFlagKey: builtFlagKey,
    srv: srv, cli: cli
  }
})()
