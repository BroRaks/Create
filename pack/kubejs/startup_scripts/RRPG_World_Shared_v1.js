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

  // ── 대륙 지도 설계 좌표 (480 x 270 GUI 단위) ───────────────────
  var MAP = {
    W: 480, H: 270,
    CX: 240, CY: 133,           // 화면 중심 (줌 0 · 전체 보기 기준)
    MID_X: 1110, MID_Z: -22,    // 화면 중심에 두는 월드 좌표
    BASE_SCALE: 0.185,          // 줌 0 에서 1블록 = 몇 설계 px 인가
    CELL_PX: 2,                 // 실루엣 픽셀 한 칸 = 설계 2px (줌 0 기준)
    ZOOMS: [0.185, 0.24, 0.30, 0.38, 0.48, 0.62, 0.80, 1.05],   // px / block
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
    starter: { amp: 0, rim: 0, terrace: 0, maxH: 68 },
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
      biome: 'minecraft:plains', cx: 0, cz: 0, radius: 96, minLv: 1, maxLv: 10,
      seed: 1.0, style: 'starter', builtBy: 'legacy',
      villageName: '모험가 광장', portalName: '초원 포탈', portalNext: 'sakura_mushroom',
      blurb: '모험가 광장 · 평원 사냥터 Lv.1~10',
      palette: { base: (0xFF83C163 | 0), dark: (0xFF5A9A4E | 0), hi: (0xFFA6D97C | 0), shore: (0xFFE3D89B | 0), halo: (0xFF9AD9F2 | 0) },
      pois: [
        ['village', 'village', '모험가 광장', 0, 0, 1, 10, '적대 몹이 없는 안전지대 · 분수 워프 제단과 모험가 캠프'],
        ['portal', 'portal', '초원 포탈', 14, 0, 1, 10, '동쪽 관문 너머 제1대륙 「벚꽃 숲 & 버섯골」로 이어지는 포탈'],
        ['hunt', 'hunt1', '평원 초원', 22, -15, 1, 3, '1구간 · 꽃밭과 나무 다리 연못이 있는 평원 초원'],
        ['hunt', 'hunt2', '숲과 바위 지대', 42, 36, 4, 7, '2구간 · 굵은 참나무와 이끼 바위 · 무너진 석조 유적'],
        ['boss', 'boss', '유적의 수호자', -70, 20, 10, 10, '3구간 심층암 제단에 출몰하는 시작 섬의 보스'],
        ['hunt', 'hunt3', '고대 유적 고지대', 66, 34, 8, 10, '3구간 · 보초탑과 과녁, 어두운 가문비나무 고지대']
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

  function expand() {
    var i, j
    for (i = 0; i < RAW.length; i++) {
      var src = RAW[i]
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
        village: { name: src.villageName, x: src.cx, z: src.cz, safe: SAFE_R },
        portal: { name: src.portalName, x: src.cx + 10, z: src.cz, next: src.portalNext }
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
      // 고리(방사형) 배치 — 마을은 중심, 나머지는 중심에서 반지름 ringR 인 원 위에 등각 배치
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
        if (type === 'portal') poi.next = isl2.portalNext || ''
        if (type === 'village') {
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
    }
  }
  expand()

  // ── 섬 모양 · 지형 높이 (순수 함수 — 서버 생성기와 QA 가 같이 쓴다) ──
  //   해안선 모양: 각도에 따른 결정적 울퉁불퉁 반경 (0.805 ~ 1.035 × radius)
  function shapeRadius(isl, dx, dz) {
    var a = Math.atan2(dz, dx)
    var ph = isl.seed * 1.7
    var f = 0.92 + 0.06 * Math.sin(3 * a + ph) + 0.035 * Math.sin(5 * a - ph * 1.3) + 0.02 * Math.sin(8 * a + 0.8)
    return isl.radius * f
  }
  function insideIsland(isl, dx, dz) {
    var r = Math.sqrt(dx * dx + dz * dz)
    return r <= shapeRadius(isl, dx, dz)
  }
  // 지표(맨 위 고체 블록)의 y. 마을 안전지대(r≤14)는 64 평지, 밖은 완만한 언덕 + 외곽 구릉.
  function terrainHeight(isl, dx, dz) {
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
    for (var i = 0; i < ISLANDS.length; i++) {
      var isl = ISLANDS[i]
      var dx = ex - isl.center.x, dz = ez - isl.center.z
      var r = Math.sqrt(dx * dx + dz * dz)
      var sr = shapeRadius(isl, dx, dz) + (margin || 0)
      if (r <= sr) {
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
      var c = ISLANDS[i].center
      var dx = ex - c.x, dz = ez - c.z
      if (dx * dx + dz * dz <= (SAFE_R + 0.5) * (SAFE_R + 0.5)) return true
    }
    return false
  }
  function distToVillage(islandId, x, z) {
    var isl = islandById(islandId)
    if (!isl) return 1e18
    var dx = Number(x) - isl.center.x, dz = Number(z) - isl.center.z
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
  function buildSilhouette(isl) {
    var cells = []
    var cellWorld = MAP.CELL_PX / MAP.BASE_SCALE   // 한 셀 = 약 10.8블록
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
    MAP: MAP, ZOOM_FACTORS: ZOOM_FACTORS,
    POI_TYPES: POI_TYPES, LEGEND: LEGEND, STYLES: STYLES,
    CONTINENTS: CONTINENTS, CONTINENT_BY_ID: CONTINENT_BY_ID,
    ISLANDS: ISLANDS, ISLAND_BY_ID: ISLAND_BY_ID,
    POIS: POIS, POI_BY_ID: POI_BY_ID,
    clamp: clamp, smooth: smooth, round2: round2, hash2: hash2, hash3: hash3,
    projectWorld: projectWorld,
    shapeRadius: shapeRadius, insideIsland: insideIsland, terrainHeight: terrainHeight,
    islandById: islandById, poiById: poiById, continentById: continentById,
    islandAt: islandAt, nearestIsland: nearestIsland, nextIsland: nextIsland,
    portalPoiOf: portalPoiOf, villagePoiOf: villagePoiOf,
    inSafeZone: inSafeZone, distToVillage: distToVillage,
    parseUnlocked: parseUnlocked, unlockedCsv: unlockedCsv, unlockedList: unlockedList,
    builtFlagKey: builtFlagKey,
    srv: srv, cli: cli
  }
})()
