// kubejs/startup_scripts/RRPG_World_Shared_v1.js
// 🗺️ RRPG 시작 섬 단일 세계 — 서버/클라 공용 정의 (v1 · 2026-12-20 v7 4구역 통합)
//
//   · 2026-12-20 v7(4구역 단순화): 세부 사냥터 8곳을 없애고 구역 대표 4곳(초원·숲·어두운 숲·늪지)만 둔다.
//       - 구역 1 초원(Lv.1~4): 남서 반도 · grass_block
//       - 구간 2 숲(Lv.5~9): 중앙~남쪽 · moss_block
//       - 구역 3 어두운 숲(Lv.10~14): 북서 덩어리 · podzol (회백토)
//       - 구역 4 늪지(Lv.15~20): 동쪽 전체 · mycelium (균사체)
//     도로는 각 구역 곳곳을 누비는 갈래길·순환길·호숫가/해안길 + 늪지 보스 텔포진 길로 짜고,
//     물을 건너는 모든 도로 구간은 서버가 나무 다리로 깐다.
//     보스는 늪지(4구역) 동쪽 해안 쪽 보스 텔포진 1곳만 둔다(어두운 숲 보스 없음).
//   · 2026-12-23 v10(초원 경계 확장): 형락님이 지도에 흰 선으로 그은 경계(STARTER.meadowEdge)의
//       왼쪽(남서쪽) 전체가 1구역 초원이다. 보로노이는 2~4구역만 정하고, 1구역은 경계선이 정한다.
//       경계선·지형·나무·장식·몹 스폰·구역 배너·지도 텍스처가 모두 starterZoneOf 를 쓰므로 자동 일치한다.
//   · 구역은 다중 시드 가중 보로노이(Voronoi) + fBm 도메인 워핑으로 들쭉날쭉하게 맞물리고,
//     해안선은 깊은 만·뾰족한 반도·협곡·내륙 호수·강줄기가 있는 역동적인 단일 섬(반경 ~580)이다.
//   · 부속 섬/암초 섬 없음(단일 섬 1개).
//   · 채널  : 'rrpg:map_state' (서버 → 클라 지도 상태) · 'rrpg:map_act' (클라 → 서버 동작 요청)
//   · 지도  : 1024x1024 PNG 텍스처(assets/kubejs/textures/gui/rrpg_map/starter_map.png) 가 월드 x,z ∈ [-640, 640] 을 1:1 로 덮는다.
//             POI 의 mx,my 는 그 텍스처 픽셀 좌표(실제 월드 좌표를 그대로 투영 — 마커 보정 없음).
//   · 서버 쪽 다리 그릇 : global.RRPGWorld.srv  ← RRPG_Continent_Server_v1.js(단일 섬 다리) · RRPG_Portal_Server_v1.js · RRPG_Server_v1.js
//       srv.isIslandBuilt(server, id) · srv.ensureIsland(server, id) · srv.ensureStarter(server) · srv.isStarterBuilt(server)
//       srv.isInSafeZone(x, z) · srv.openMap(player)
//   · 클라 쪽 다리 그릇 : global.RRPGWorld.cli  ← RRPG_Map_Client_v1.js 가 채운다
//       cli.open() · cli.close() · cli.state()
//
// ※ startup 파일이라 이 파일을 바꾸면 게임을 "재시작"해야 적용됩니다.
// ※ 접속하는 모든 클라이언트의 kubejs/startup_scripts 에도 같은 파일이 있어야 합니다.
// ※ Rhino 규칙: var 만 사용 · 8자리 색은 |0 · 화살표 함수/템플릿/전개 연산자 금지.
global.RRPGWorld = (function () {
  var VERSION = 8

  // ── 채널 · 동작 ──────────────────────────────────────────────
  var CH = {
    STATE: 'rrpg:map_state',   // 서버 → 클라 { ver, open, msg, msgOk, dim, unlocked, built, visited, zone, px, py, pz, yaw, cur, nav, navX, navZ, navName }
    ACT: 'rrpg:map_act'        // 클라 → 서버 { act: 'open'|'refresh'|'warp'|'nav'|'nav_stop', poi }
  }
  var ACT = {
    OPEN: 'open',
    REFRESH: 'refresh',
    WARP: 'warp',
    NAV: 'nav',
    NAV_STOP: 'nav_stop'
  }

  var DIM = 'kubejs:rrpg'
  var TOP_Y = 64              // 섬 지표 기준 높이 (안전구역 섬·마을은 y=64 평지, 발 y=65)
  var SAFE_R = 38             // 안전지대 최소 보장 반경 (안전구역 섬 마을 — 실제 판정은 섬 모양 inSafeIsland 기준)
  var PORTAL_R = 4.5          // 포탈 제단 자동 판정 반경(4블록)
  var NAV_DONE_R = 6          // 길 안내 도착 판정 반경
  // ── 도로 규격 (2026-12-27) ─────────────────────────────────────
  //   · 모든 도로 반폭 +3 → 전체 폭 +6칸 확대 (기존 반폭 1.55~2.15 → 4.55~5.15 · 전체 9.1~10.3칸)
  //   · 도로 높이는 길을 따라 완만하게 다듬은 프로필(Road profile)로 평평하게 깔고,
  //     가장자리에서 ROAD_BLEND(6) 블록에 걸쳐 자연 지형으로 부드럽게 이어 붙인다.
  var ROAD_HALF_EXTRA = 3
  var ROAD_BLEND = 6
  var STARTER_ID = 'starter'
  var UNLOCK_KEY = 'rrpg_unlocked_islands'
  var VISITED_KEY = 'rrpg_visited_pois'
  var NAV_KEY = 'rrpg_nav_target'
  var BUILT_KEY_PREFIX = 'rrpg_island_built_'
  // 시작 섬 생성 완료 표식 — 2026-12-23 v10(1구역 초원 ↔ 2구역 숲 경계를 손그림 흰 선(meadowEdge)으로 확장 · 혼합 방지).
  //   v9 이하(이전 초원 경계) 서버는 첫 부팅 때 시작 섬 전체(본섬 + 외해 안전구역 섬)를 새로 만든다.
  var STARTER_BUILT_KEY = 'rrpg_built_v10'
  var STARTER_LEGACY_BUILT_KEY = 'rrpg_built_v9'
  var STARTER_LEGACY_BUILT_KEYS = ['rrpg_built_v9', 'rrpg_built_v8', 'rrpg_built_v7', 'rrpg_built_v6', 'rrpg_built_v5', 'rrpg_built_v4', 'rrpg_built_v3']

  // ── 시작 섬(v8 · 별도 안전구역 섬 + 4구역 통합 단일 섬) 설정 ──
  //   · 중심 (0,0) · 기본 반경 580 · 깊은 만과 반도가 있는 구불구불한 해안선(단일 섬, 부속 섬 없음)
  //   · 안전구역(모험가 마을)은 남서쪽 **외해 별도 섬**(-1000,540 · 자연형 비대칭 섬, 반경 37~58)으로 멀리 분리했다.
  //     본섬 해안과 최소 약 490블록 바다 간격 — 24청크(384블록) 시야에서도 서로 보이지 않는다.
  //     스폰은 마을 중앙 광장(반경 7) — 분수·기둥 없이 탁 트인 평지.
  //   · 옛 광장 자리(-382,330)는 모험 대륙 도착 관문이자 시작의 섬 메인 도로 출발점이다.
  //   · 구역은 거리 원호가 아니라 시드 보로노이 + 도메인 워핑으로 정해진다(zoneSeeds).
  //       손그림 구도 — 1구역 초원(Lv.1~4): 남서 반도 · 2구역 숲(Lv.5~9): 중앙~남쪽
  //                    3구역 어두운 숲(Lv.10~14): 북서 덩어리 · 4구역 늪지(Lv.15~20): 동쪽 전체
  var STARTER = {
    radius: 580,
    village: { x: -1000, z: 540 },
    // 옛 남서 반도 모험가 캠프 자리 — 2026-12-23 안전구역 섬 분리로 폐지 (지도 생성기 호환용 빈 영역)
    camp: { x0: 1000000, x1: 1000000, z0: 0, z1: 0 },
    // ── 안전구역 섬(모험가 마을) ───────────────────────────────────────────
    //   · 시작의 섬(모험 대륙)과 시야에 절대 보이지 않을 만큼 멀리 떨어진 외해 섬. 중심 (-1000,540) · 자연형 비대칭 섬(반경 37~58).
    //   · 해안선: 남서·북북동 완만한 곶, 북서·남동 들어간 만(코브), 남남동·서쪽 작은 자갈/바위 곶, 만 안쪽 넓은 모래사장, 물가 얕은 모래톱(한 칸 낮은 shelf).
    //   · 중앙 광장(반경 7) = 스폰 지점 — 스폰 반경 5블록 안에는 바닥 돌 외에 아무것도 없다(분수·기둥 없음).
    //   · 동쪽 출구 = 모험 대륙 출발 포탈(+28,0) → 모험 대륙 관문(-382,330)으로 이동.
    //   · 서쪽 출구 = 생활 월드 귀환 포탈(-28,0) → 생활 월드로 복귀.
    //   · 북쪽 = 훈련 허수아비 구역(0,-22), 남쪽 외곽 = 작은 우물·분수대(0,+25 — 스폰에서 25블록).
    //   · 네 모서리 = 대장간·잡화 상점·여관·약초 상점(7×7 소형 집).
    //   · 좌표는 모두 섬 중심 기준 상대값(dx 동쪽+, dz 남쪽+).
    safeIsland: {
      x: -1000, z: 540,
      r: 44, minR: 36, maxR: 60, seed: 9173, edgeWobble: 1.8, shore: 2.5,
      scanR: 66, shelf: 2.5,
      // 1024 지도 텍스처(starter_map.png) 안의 외해 미니 인셋 — 본섬 남서 바다 빈 곳에 따로 그린다.
      //   cx, cy: 인셋 중심 픽셀 · scale: 픽셀/블록 · radius: 인셋이 담는 반경(블록) · gapText: 거리 안내
      inset: { cx: 86, cy: 944, scale: 1.0, radius: 62, gapText: '서남쪽 외해 약 490블록' },
      // v8까지 쓰던 옛 안전구역 섬 자리 — v8 → v9 마이그레이션 때 잔여물을 비운다
      legacySpots: [ { x: -520, z: 420, r: 46 } ],
      plazaR: 7,
      portal: { dx: 28, dz: 0 },
      homePortal: { dx: -28, dz: 0 },
      gate: { x: -382, z: 330 },
      fountain: { dx: 0, dz: 25, basinR: 3.2, plazaR: 5.5 },
      dummy: { dx: 0, dz: -22, yard: { x0: -6, x1: 6, z0: -27, z1: -18 } },
      roads: [
        { x0: 6, z0: -1, x1: 25, z1: 1 },
        { x0: -25, z0: -1, x1: -6, z1: 1 },
        { x0: -1, z0: -18, x1: 1, z1: -6 },
        { x0: -1, z0: 6, x1: 1, z1: 19 }
      ],
      houses: [
        { kind: 'smith', dx: -16, dz: -16, door: 'east', wall: 'minecraft:cobblestone', roof: 'minecraft:deepslate_tiles', post: 'minecraft:stripped_oak_log', floor: 'minecraft:cobblestone' },
        { kind: 'store', dx: 16, dz: -16, door: 'west', wall: 'minecraft:oak_planks', roof: 'minecraft:spruce_planks', post: 'minecraft:stripped_spruce_log', floor: 'minecraft:oak_planks' },
        { kind: 'inn', dx: 16, dz: 16, door: 'west', wall: 'minecraft:spruce_planks', roof: 'minecraft:dark_oak_planks', post: 'minecraft:stripped_oak_log', floor: 'minecraft:spruce_planks' },
        { kind: 'alchemy', dx: -16, dz: 16, door: 'east', wall: 'minecraft:stone_bricks', roof: 'minecraft:mossy_stone_bricks', post: 'minecraft:stripped_oak_log', floor: 'minecraft:stone_bricks' }
      ],
      lamps: [
        [5, 5], [-5, 5], [5, -5], [-5, -5],
        [11, 2], [11, -2], [20, 2], [20, -2], [-11, 2], [-11, -2], [-20, 2], [-20, -2],
        [2, -10], [-2, -10], [2, -15], [-2, -15], [2, 10], [-2, 10], [2, 15], [-2, 15]
      ],
      benches: [
        [3, 8, 'north'], [-3, 8, 'north'], [3, -8, 'south'], [-3, -8, 'south']
      ],
      trees: [
        { dx: 9, dz: 9, kind: 'cherry', h: 4 }, { dx: -9, dz: 9, kind: 'cherry', h: 4 },
        { dx: 9, dz: -9, kind: 'cherry', h: 4 }, { dx: -9, dz: -9, kind: 'cherry', h: 4 },
        { dx: 27, dz: 11, kind: 'oak', h: 4 }, { dx: 27, dz: -11, kind: 'oak', h: 4 },
        { dx: -27, dz: 11, kind: 'oak', h: 4 }, { dx: -27, dz: -11, kind: 'oak', h: 4 },
        { dx: 11, dz: -31, kind: 'oak', h: 4 }, { dx: -11, dz: -31, kind: 'oak', h: 4 },
        { dx: 13, dz: 31, kind: 'cherry', h: 4 }, { dx: -13, dz: 31, kind: 'cherry', h: 4 }
      ],
      flowers: [
        [7, 4], [4, 7], [-7, 4], [-4, 7], [7, -4], [4, -7], [-7, -4], [-4, -7],
        [20, 8], [-20, 8], [20, -8], [-20, -8], [8, 20], [-8, 20], [8, -20], [-8, -20]
      ],
      rocks: [
        { dx: -32, dz: 35, kind: 'gravel' }, { dx: 13, dz: 40, kind: 'gravel' }, { dx: -37, dz: -8, kind: 'stone' },
        { dx: -4, dz: 42, kind: 'gravel' }, { dx: -15, dz: 42, kind: 'stone' }, { dx: 20, dz: -37, kind: 'stone' },
        { dx: -26, dz: -15, kind: 'gravel' }
      ],
      signs: [
        { dx: -4, dz: 6, rot: 0, l1: '모험가 마을', l2: '동쪽: 모험 대륙 · 서쪽: 생활 월드' },
        { dx: 24, dz: 3, rot: 12, l1: '모험 대륙 출발 포탈', l2: '우클릭 → 모험 대륙 관문' },
        { dx: -24, dz: 3, rot: 4, l1: '생활 월드 귀환 포탈', l2: '우클릭 → 생활 월드' },
        { dx: -2, dz: -17, rot: 8, l1: '훈련 허수아비 구역', l2: '허수아비를 쳐서 DPS 측정' },
        { dx: 4, dz: 21, rot: 0, l1: '마을 우물 · 분수대', l2: '남쪽 외곽 (스폰 광장 아님)' }
      ]
    },
    islets: [],
    // ── 1구역 초원 ↔ 2구역 숲 경계 (2026-12-23 형락님 손그림 흰 선) ──────────────
    //   · 북서 해안 만 끝(-352,66)에서 시작해 초원 POI 오른쪽을 S자로 감아 남동 해안 바다(-173,413)까지 내려간다.
    //   · 이 선의 왼쪽(남서쪽) 전체가 1구역 초원(grass_block) — 선 오른쪽(동쪽)은 2~4구역 보로노이.
    //   · 지도 스크린샷(829² · 2배 확대)의 흰 선 중심선을 월드 좌표로 옮긴 점열(약 12블록 간격).
    meadowEdge: [
      [-351.8, 66.2], [-339.4, 65.1], [-327.5, 62.8], [-315.6, 59.0], [-303.7, 61.1],
      [-295.4, 70.6], [-289.7, 81.2], [-287.1, 93.1], [-286.9, 105.6], [-287.6, 118.1],
      [-291.2, 130.0], [-292.5, 142.5], [-292.5, 155.0], [-292.5, 167.5], [-290.1, 179.4],
      [-284.0, 190.0], [-276.6, 200.0], [-268.7, 209.4], [-261.2, 219.4], [-257.1, 231.2],
      [-256.9, 243.8], [-259.7, 255.6], [-263.8, 267.5], [-264.4, 280.0], [-255.6, 288.7],
      [-244.4, 293.1], [-233.8, 300.1], [-225.0, 308.8], [-217.2, 318.8], [-211.7, 330.0],
      [-207.1, 341.2], [-203.4, 353.1], [-199.3, 365.0], [-193.8, 376.2], [-188.2, 386.9],
      [-182.3, 398.1], [-176.5, 408.7], [-173.5, 413.1]
    ],
    // 가중 보로노이 시드: [x, z, zone, weight] — weight 가 작을수록 그 시드의 구역이 넓어진다.
    //   1구역 초원은 보로노이 경쟁에서 빠진다 — meadowEdge 경계선이 1구역을 정한다 (v10).
    //   1구역 시드 5개는 고도 블렌드(지형 높이)에만 그대로 참여한다 (v9 지형 높이 유지).
    zoneSeeds: [
      // 1구역 — 남서 돌출 반도 (v10: 구역 경쟁 제외 · 고도 블렌드 전용)
      [-380, 300, 1, 1.00], [-322, 252, 1, 1.00], [-335, 352, 1, 1.00], [-432, 278, 1, 0.94], [-296, 315, 1, 1.05],
      // 2구역 — 중앙 ~ 남쪽 본섬 (서쪽 끝은 meadowEdge 경계선에 맞춰 1구역과 맞닿는다)
      [-190, 260, 2, 0.86], [-95, 215, 2, 0.86], [18, 320, 2, 0.86], [-190, 395, 2, 0.88], [22, 168, 2, 0.88],
      [-104, 400, 2, 0.88], [58, 250, 2, 0.90], [-238, 350, 2, 0.92], [-40, 100, 2, 0.90], [70, 410, 2, 0.92],
      [-120, 100, 2, 0.92],
      // 3구역 — 북서 덩어리
      [-310, -110, 3, 1.06], [-180, -230, 3, 1.04], [-75, -345, 3, 1.02], [-388, -165, 3, 1.04],
      [-225, -140, 3, 1.08], [-10, -240, 3, 1.14], [-424, -55, 3, 1.05], [-258, -318, 3, 1.04],
      // 4구역 — 동쪽 전체
      [292, -270, 4, 1.02], [304, -95, 4, 1.04], [342, 60, 4, 1.02], [390, -150, 4, 1.00],
      [430, 60, 4, 1.00], [495, -42, 4, 0.98], [286, 188, 4, 1.06], [318, 300, 4, 1.02], [350, -286, 4, 1.02],
      [210, 312, 4, 1.10], [480, 180, 4, 1.05]
    ],
    ponds: [
      { x: -217, z: 203, rx: 17.0, rz: 11.2, rot: 0.10 },   // 연못1 — 숲 메인 도로가 나무 다리로 가로지르는 연못
      { x: -126, z: 87, rx: 30.0, rz: 20.5, rot: 0.35 },    // 거울호수 — 숲(2구역) 내륙 큰 호수(강줄기 발원 · 호숫가 순환길)
      { x: -46, z: -298, rx: 15.5, rz: 11.0, rot: -0.20 },  // 이끼 연못 — 어두운 숲(3구역)
      { x: 236, z: -112, rx: 16.5, rz: 11.5, rot: 0.15 },   // 늪지 호수 — 늪지(4구역) · 호수 위 나무다리
      { x: 368, z: 168, rx: 11.0, rz: 8.0, rot: 0.25 },     // 늪지 남쪽 물웅덩이
      { x: 262, z: -300, rx: 12.0, rz: 8.5, rot: 0.30 },    // 늪지 북쪽 물웅덩이
      { x: 452, z: -206, rx: 10.0, rz: 7.5, rot: -0.20 }    // 늪지 북동 물웅덩이
    ],
    // 강줄기 조절점 — 거울호수(-126,87)에서 남쪽 바다로 구불구불 흐르고, 메인 도로와 남쪽 숲 순환길이 나무 다리로 건넌다.
    streamCtrl: [
      [-126, 87], [-110, 99], [-93, 112], [-83, 127], [-75, 141], [-66, 160], [-50, 183],
      [-26, 210], [2, 241], [24, 275], [30, 316], [36, 356], [46, 400], [53, 452], [62, 512], [72, 582]
    ],
    streamHalf: 3.0,
    streamShore: 5.4,
    streamBlend: 8.6,
    // 협곡/고개 — 3구역과 4구역 사이 능선을 가로지르는 좁은 협곡(메인 도로가 이 고개를 넘는다)
    gorgeCtrl: [[124, -352], [110, -282], [98, -232], [86, -176], [72, -118], [56, -62]],
    gorgeHalf: 5.0,
    gorgeBlend: 19.0,
    gorgeDepth: 8.5,
    // 보스 텔포진 — 늪지(4구역) 동쪽 해안 쪽 평탄 지대에 깔리는 작은 원형 마법진(반경 4.5).
    //   · 어두운 숲(3구역) 쪽 보스는 없다(2026-12-20 지시).
    bossPad: { x: 500, z: 38, r: 4.5 },
    // 도로 조절점(카트멀-롬 스플라인으로 이어 구불구불한 길을 만든다)
    //   · main = 광장 → 초원 → 숲 → 어두운 숲 → 늪지 순환 간선
    //   · 각 구역 안 곳곳을 누비는 갈래길·순환길·호숫가/해안길, 늪지 보스 텔포진으로 이어지는 길
    //   · 물(연못·개울)을 건너는 모든 도로 구간은 서버가 나무 다리로 깐다(rrpgBuildRoadBridges)
    roads: {
      main: {
        width: 2.15,
        ctrl: [
          [-382, 330], [-352, 330], [-338, 323], [-324, 311], [-308, 296], [-292, 281], [-274, 263], [-258, 246],
          [-248, 230], [-240, 214], [-238, 203], [-217, 203], [-196, 203], [-186, 196], [-170, 186], [-140, 172],
          [-112, 168], [-90, 150], [-77, 136], [-58, 128],
          [-40, 116], [-22, 96], [-8, 72], [-28, 30], [-70, -30], [-120, -90], [-170, -150], [-205, -190],
          [-190, -250], [-144, -298], [-104, -312], [-82, -308], [-82, -326], [-58, -334], [-30, -322], [-6, -296],
          [16, -262], [40, -232], [72, -210], [110, -196], [150, -186], [190, -176], [240, -164], [292, -168],
          [325, -120], [348, -60], [350, 0],
          [338, 55], [322, 108]
        ]
      },
      // ── 1구역 초원 — 광장 테두리를 감는 초원 순환길 + 해안길 + 안쪽 갈림길 ──
      meadowLoop: {
        width: 1.85,
        ctrl: [
          [-382, 361], [-402, 364], [-424, 356], [-440, 336], [-444, 312], [-438, 288], [-424, 268], [-402, 252],
          [-376, 248], [-350, 254], [-326, 268], [-310, 284], [-308, 296]
        ]
      },
      meadowEast: {
        width: 1.8,
        ctrl: [
          [-352, 330], [-347, 350], [-338, 364], [-326, 372], [-314, 366], [-306, 350], [-300, 332], [-298, 314], [-298, 300], [-292, 281]
        ]
      },
      meadowCross: {
        width: 1.65,
        ctrl: [[-376, 301], [-364, 284], [-350, 270], [-334, 268], [-318, 278], [-310, 284]]
      },
      // ── 2구역 숲 — 호숫가 순환길 · 연못1 남쪽 길 · 남쪽 개울 건너는 숲 순환길 · 동쪽 숲길 ──
      forestLake: {
        width: 1.8,
        ctrl: [
          [-140, 172], [-158, 155], [-172, 134], [-180, 110], [-178, 84], [-166, 62], [-146, 46], [-120, 39],
          [-93, 45], [-73, 62], [-62, 86], [-58, 108], [-58, 128]
        ]
      },
      forestPondLoop: {
        width: 1.65,
        ctrl: [[-240, 214], [-242, 232], [-228, 244], [-208, 246], [-190, 238], [-180, 222], [-186, 196]]
      },
      forestSouth: {
        width: 1.85,
        ctrl: [
          [-40, 116], [-14, 136], [12, 162], [34, 194], [50, 228], [56, 264], [50, 296], [38, 318], [26, 334],
          [12, 348], [-4, 364], [4, 382], [24, 390], [44, 382], [54, 364], [52, 344], [40, 328], [38, 318]
        ]
      },
      forestEast: {
        width: 1.75,
        ctrl: [
          [56, 264], [86, 256], [112, 240], [134, 216], [148, 188], [152, 158], [150, 126], [140, 98], [120, 76],
          [96, 64], [72, 66], [52, 82], [34, 102], [16, 118], [-14, 136]
        ]
      },
      forestShelter: {
        width: 1.6,
        ctrl: [[-140, 172], [-133, 180], [-124, 185], [-112, 191], [-98, 197], [-84, 196], [-72, 190]]
      },
      // ── 2구역 숲 → 4구역 늪지 연결길 (2026-12-27 "도로 숲에서 늪으로도 갈수있게") ──
      //   숲 동쪽 숲길(152,158)에서 늪지 남쪽 순환길·메인 도로가 만나는 (322,108) 로 이어진다.
      //   늪지 버드나무(280,120) 남쪽을 돌아가고 연못·개울을 건너지 않는다.
      forestSwamp: {
        width: 1.85,
        ctrl: [
          [152, 158], [170, 165], [190, 169], [212, 170], [234, 167], [256, 160], [278, 151], [298, 140],
          [312, 126], [322, 108]
        ]
      },
      // ── 3구역 어두운 숲 — 서쪽 해안 순환길 · 북쪽 순환길 · 이끼 연못 순환길 · 동쪽 숲길 ──
      darkWest: {
        width: 1.8,
        ctrl: [
          [-205, -190], [-244, -204], [-288, -206], [-330, -192], [-366, -170], [-392, -142], [-402, -116],
          [-396, -98], [-380, -84], [-360, -72], [-338, -66], [-314, -76], [-286, -84], [-248, -88], [-206, -92], [-170, -98], [-144, -98], [-120, -90]
        ]
      },
      darkNorth: {
        width: 1.8,
        ctrl: [
          [-190, -250], [-228, -268], [-268, -286], [-308, -302], [-328, -326], [-304, -348], [-264, -356],
          [-220, -354], [-176, -346], [-134, -342], [-96, -346], [-72, -342], [-82, -326]
        ]
      },
      darkPond: {
        width: 1.65,
        ctrl: [[-82, -308], [-86, -288], [-74, -272], [-50, -264], [-24, -268], [-8, -282], [-6, -296]]
      },
      darkEast: {
        width: 1.75,
        ctrl: [[-6, -296], [28, -314], [62, -314], [92, -294], [108, -264], [102, -232], [82, -214], [72, -210]]
      },
      darkNorthCape: {
        width: 1.65,
        ctrl: [[62, -314], [56, -345], [70, -376], [96, -394], [122, -386], [136, -358], [130, -330], [118, -300], [108, -264]]
      },
      darkAltarPath: {
        width: 1.6,
        ctrl: [[-244, -204], [-244, -222], [-236, -236], [-242, -252], [-258, -266], [-268, -286]]
      },
      darkRuinLoop: {
        width: 1.6,
        ctrl: [[-366, -170], [-354, -156], [-344, -140], [-346, -118], [-334, -96], [-314, -76]]
      },
      // ── 4구역 늪지 — 늪지 호숫가 순환길 · 호수 위 나무다리 · 보스 텔포진 길 · 동쪽 해안 순환길 · 남쪽·북쪽 늪길 ──
      swampLake: {
        width: 1.8,
        ctrl: [
          [240, -164], [214, -158], [196, -136], [192, -110], [200, -86], [218, -70], [244, -64], [264, -76],
          [274, -100], [294, -122], [325, -120]
        ]
      },
      swampBoardwalk: {
        width: 1.55,
        ctrl: [[194, -113], [214, -114], [236, -112], [258, -106], [272, -100]]
      },
      swampBoss: {
        width: 1.85,
        ctrl: [[350, 0], [382, 4], [414, 16], [446, 28], [478, 35], [497, 38]]
      },
      swampBossLoop: {
        width: 1.75,
        ctrl: [[497, 38], [506, 56], [492, 80], [462, 96], [426, 102], [392, 100], [364, 86], [338, 55]]
      },
      swampCoast: {
        width: 1.8,
        ctrl: [
          [325, -120], [360, -142], [398, -146], [436, -132], [470, -108], [500, -75], [522, -38], [528, 0],
          [518, 36], [506, 68], [486, 96], [454, 112], [420, 122], [386, 120], [356, 112], [322, 108]
        ]
      },
      swampSouth: {
        width: 1.75,
        ctrl: [[322, 108], [332, 142], [350, 176], [378, 200], [410, 208], [442, 198], [466, 176], [478, 148], [478, 120], [462, 96]]
      },
      swampNorth: {
        width: 1.75,
        ctrl: [[240, -164], [250, -200], [280, -234], [320, -258], [360, -254], [394, -230], [416, -196], [420, -162], [400, -146]]
      },
      swampNorthCape: {
        width: 1.65,
        ctrl: [[320, -258], [326, -292], [320, -322], [304, -344], [280, -360], [255, -356], [235, -328], [228, -300], [236, -268], [252, -246], [280, -234]]
      },
      swampRuinPath: {
        width: 1.6,
        ctrl: [[420, 122], [416, 140], [430, 158], [452, 168], [464, 174]]
      }
    },
    // 구간 경계 관문(메인 도로 위) — 좌표 · 진행축 · 표지 문구 (3곳: 2·3·4구역 입구)
    gates: [
      { x: -253, z: 240, alongZ: false, title: '2구역 · 숲', sub: '권장 Lv.5~9' },
      { x: -99, z: -65, alongZ: false, title: '3구역 · 어두운 숲', sub: '권장 Lv.10~14' },
      { x: 157, z: -184, alongZ: false, title: '4구역 · 늪지', sub: '권장 Lv.15~20' }
    ],
    // 랜드마크 좌표(서버 생성기와 지도 텍스처가 같은 값을 쓴다)
    landmarks: {
      watchtower: { x: -92, z: 208 },                       // 숲(2구역) 보초탑 (속 채운 돌 탑)
      shelter: { x: -116, z: 178 },                         // 숲(2구역) 열린 쉼터
      ruins: [{ x: 404, z: 134 }, { x: 448, z: 150 }],      // 늪지(4구역) 이끼 낀 고대 폐허 탑 (2026-12-27 첫 탑을 도로 확장분 밖(404,134)으로 옮김)
      darkAltar: { x: -252, z: -232 },                      // 어두운 숲(3구역) 이끼 제단
      darkRuin: { x: -330, z: -130 },                       // 어두운 숲(3구역) 무너진 석조 유적
      jackLanterns: [[-98, -300], [-72, -292], [-92, -322], [-66, -316]],
      gazebo: { x: -345, z: 290 },                          // 초원(1구역) 아담한 정자 (속 채움)
      windmill: { x: -425, z: 330 },                        // 초원(1구역) 아담한 풍차 (속 채움)
      swampWillows: [{ x: 430, z: -150 }, { x: 280, z: 120 }, { x: 412, z: 160 }]  // 늪지(4구역) 덩굴 낀 늪지 버드나무
    }
  }

  // ── 지도 텍스처 좌표 (1024 x 1024 PNG · 월드 [-640, 640]) ─────
  var MAP = {
    TEX: 1024,
    WORLD: 640,            // 텍스처가 덮는 월드 반경 (x,z ∈ [-640, 640])
    BLOCK_SPAN: 1280,      // 2 * WORLD
    PX_PER_BLOCK: 0.8,     // 1024 / 1280
    VIEW_W: 512, VIEW_H: 302
  }
  function worldToTex(x, z) {
    return {
      x: (Number(x) + MAP.WORLD) * MAP.PX_PER_BLOCK,
      y: (Number(z) + MAP.WORLD) * MAP.PX_PER_BLOCK
    }
  }
  function texToWorld(tx, ty) {
    return {
      x: Number(tx) / MAP.PX_PER_BLOCK - MAP.WORLD,
      z: Number(ty) / MAP.PX_PER_BLOCK - MAP.WORLD
    }
  }

  // ── 구역 (안전지대 0 · 1~4구역 — 초원 · 숲 · 어두운 숲 · 늪지) ──
  var ZONES = [
    { id: 0, key: 'safe', shell: '안전지대', name: '모험가 마을', short: '안전지대', lvMin: 1, lvMax: 20, lvText: '안전지대', color: (0xFFE8D9A8 | 0) },
    { id: 1, key: 'zone1', shell: '1구역', name: '초원', short: '초원', lvMin: 1, lvMax: 4, lvText: 'Lv.1~4', color: (0xFF9BD46A | 0) },
    { id: 2, key: 'zone2', shell: '2구역', name: '숲', short: '숲', lvMin: 5, lvMax: 9, lvText: 'Lv.5~9', color: (0xFF3E8E52 | 0) },
    { id: 3, key: 'zone3', shell: '3구역', name: '어두운 숲', short: '어두운 숲', lvMin: 10, lvMax: 14, lvText: 'Lv.10~14', color: (0xFF7A5F3C | 0) },
    { id: 4, key: 'zone4', shell: '4구역', name: '늪지', short: '늪지', lvMin: 15, lvMax: 20, lvText: 'Lv.15~20', color: (0xFF8C7AA8 | 0) }
  ]
  function zoneById(id) {
    var n = Number(id)
    if (!isFinite(n) || n < 0 || n >= ZONES.length) return ZONES[0]
    return ZONES[Math.floor(n)]
  }

  // ── POI 종류 (마을 · 사냥터 · 포탈 · 보스 텔포진) ───────────────
  var POI_TYPES = {
    village: { id: 'village', label: '마을' },
    hunt: { id: 'hunt', label: '사냥터' },
    portal: { id: 'portal', label: '포탈' },
    boss: { id: 'boss', label: '보스 입구' }
  }
  var LEGEND = [
    { id: 'village', label: '마을' },
    { id: 'hunt', label: '사냥터' },
    { id: 'portal', label: '포탈' },
    { id: 'boss', label: '보스 입구' }
  ]

  // ── 수학 · 노이즈 도우미 ─────────────────────────────────────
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
  function hash2s(x, z, seed) {
    var n = Math.imul(x | 0, 374761393) + Math.imul(z | 0, 668265263) + Math.imul(seed | 0, 1442695041)
    n = (n ^ (n >>> 13)) | 0
    n = Math.imul(n, 1274126177) | 0
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296
  }
  // 값 노이즈(0..1) — 연속 좌표
  function vnoise2(x, z, seed) {
    var xi = Math.floor(x), zi = Math.floor(z)
    var xf = x - xi, zf = z - zi
    var u = xf * xf * (3 - 2 * xf), v = zf * zf * (3 - 2 * zf)
    var a = hash2s(xi, zi, seed), b = hash2s(xi + 1, zi, seed)
    var c = hash2s(xi, zi + 1, seed), d = hash2s(xi + 1, zi + 1, seed)
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v
  }
  function fbm01(x, z, seed, oct) {
    var sum = 0, amp = 0.5, norm = 0
    var fx = x, fz = z, n = oct || 2
    for (var i = 0; i < n; i++) {
      sum += amp * vnoise2(fx, fz, seed + i * 131)
      norm += amp
      var nfx = fx * 2.03 + 17.1, nfz = fz * 2.03 - 9.4
      fx = nfx; fz = nfz; amp *= 0.5
    }
    return sum / norm
  }

  // ── 대륙 목록 (단일 시작 섬) ──────────────────────────────────
  var CONTINENTS = [
    { id: 'all', name: '시작의 섬', short: '시작 섬', color: (0xFF8CCB6B | 0), islands: [] },
    { id: 'starter', name: '시작의 섬', short: '시작 섬', color: (0xFF8CCB6B | 0), islands: ['starter'] }
  ]
  var CONTINENT_BY_ID = {}
  ;(function () {
    for (var ci = 0; ci < CONTINENTS.length; ci++) CONTINENT_BY_ID[CONTINENTS[ci].id] = CONTINENTS[ci]
  })()

  // ── 단일 섬 원본 표 ──────────────────────────────────────────
  //   poi 줄: [type, tag, name, x, z, lvMin, lvMax, 설명] — x,z 는 월드 절대 좌표(섬 중심 0,0 기준).
  var RAW = [
    {
      id: 'starter', idx: 0, continent: 'starter',
      name: '시작의 섬', short: '시작 섬',
      biome: 'minecraft:plains', cx: 0, cz: 0, radius: 580, minLv: 1, maxLv: 20,
      seed: 1.0, style: 'starter', builtBy: 'legacy',
      villageName: '모험가 마을', portalName: '모험 대륙 관문', portalNext: '',
      blurb: '안전구역 마을 섬 → 남서 초원 → 동쪽 늪지 (Lv.1~20 · 4구역: 초원·숲·어두운 숲·늪지)',
      palette: { base: (0xFF83C163 | 0), dark: (0xFF5A9A4E | 0), hi: (0xFFA6D97C | 0), shore: (0xFFE3D89B | 0), halo: (0xFF9AD9F2 | 0) },
      pois: [
        ['village', 'village', '모험가 마을', -1000, 540, 1, 20, '서남쪽 외해 안전구역 섬의 아늑한 마을 — 중앙 광장 스폰, 대장간·상점·여관·약초 상점, 외곽 우물·분수대, 훈련 허수아비 구역'],
        ['portal', 'portal', '모험 대륙 관문', -382, 330, 1, 20, '안전구역 마을에서 출발 포탈로 넘어오는 모험 대륙 입구 — 관문 우클릭으로 마을로 돌아와요'],
        ['hunt', 'meadow', '초원', -305, 292, 1, 4, '1구역 초원 · 잔디 언덕과 꽃밭, 벚꽃나무가 어우러진 남서 반도'],
        ['hunt', 'forest', '숲', -112, 168, 5, 9, '2구역 숲 · 이끼 블록 위 자작나무와 참나무가 우거진 숲과 거울호수·개울'],
        ['hunt', 'darkforest', '어두운 숲', -205, -190, 10, 14, '3구역 어두운 숲 · 회백토 위 짙은 참나무와 가문비 거목, 이끼 낀 돌 유적·제단'],
        ['hunt', 'swamp', '늪지', 350, 0, 15, 20, '4구역 늪지 · 균사체 위 거대 버섯과 덩굴 낀 늪지 나무, 늪지 연못과 고대 폐허'],
        ['boss', 'boss', '늪지 보스 입구', 500, 38, 15, 20, '4구역 늪지 동쪽 해안 쪽 보스 텔포진 — 작은 원형 마법진 위로 서면 보스방으로 이어져요']
      ]
    }
  ]

  // ── 섬 · POI 객체로 확장 + 지도 텍스처 좌표 계산 ──────────────
  var ISLANDS = []
  var ISLAND_BY_ID = {}
  var POIS = []
  var POI_BY_ID = {}

  function projectWorld(x, z) { return worldToTex(x, z) }

  function lvTextOf(type, lvMin, lvMax) {
    if (type === 'village') return '안전지대 · Lv.1~20'
    if (type === 'portal') return '귀환 포탈'
    if (type === 'boss') return '보스 텔포진 · Lv.' + lvMin + '~' + lvMax
    if (lvMin === lvMax) return 'Lv.' + lvMin
    return 'Lv.' + lvMin + '~' + lvMax
  }

  function expand() {
    var i, j
    for (i = 0; i < RAW.length; i++) {
      var src = RAW[i]
      var vdx = 0, vdz = 0, pdx = 0, pdz = 0, foundV = false, foundP = false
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
      isl.mr = round2(src.radius * MAP.PX_PER_BLOCK)
      isl.mapBounds = { x0: round2((-MAP.WORLD) * MAP.PX_PER_BLOCK), x1: round2(MAP.WORLD * MAP.PX_PER_BLOCK), y0: round2((-MAP.WORLD) * MAP.PX_PER_BLOCK), y1: round2(MAP.WORLD * MAP.PX_PER_BLOCK) }
      isl.labelY = round2(MAP.TEX - 14)
      ISLANDS.push(isl)
      ISLAND_BY_ID[isl.id] = isl
      if (CONTINENT_BY_ID['all'].islands.indexOf(isl.id) < 0) CONTINENT_BY_ID['all'].islands.push(isl.id)
      var cdef = CONTINENT_BY_ID[isl.continent]
      if (cdef && cdef.islands.indexOf(isl.id) < 0) cdef.islands.push(isl.id)
    }
    for (i = 0; i < ISLANDS.length; i++) {
      var isl2 = ISLANDS[i]
      for (j = 0; j < isl2.rawPois.length; j++) {
        var p = isl2.rawPois[j]
        var type = p[0], tag = p[1], pname = p[2], dx = p[3], dz = p[4], lvMin = p[5], lvMax = p[6], desc = p[7]
        var pj = projectWorld(isl2.center.x + dx, isl2.center.z + dz)
        // 먼 외해의 안전구역 섬(마을)은 지도 텍스처의 미니 인셋 자리에 찍는다
        if (type === 'village' && STARTER.safeIsland && STARTER.safeIsland.inset) pj = { x: STARTER.safeIsland.inset.cx, y: STARTER.safeIsland.inset.cy }
        var zid = starterZoneOf(isl2.center.x + dx, isl2.center.z + dz)
        var zone = zoneById(zid)
        var poi = {
          id: isl2.id + ':' + tag, tag: tag, island: isl2.id, type: type,
          name: pname, dx: dx, dz: dz,
          x: isl2.center.x + dx, z: isl2.center.z + dz,
          lvMin: lvMin, lvMax: lvMax,
          lvText: lvTextOf(type, lvMin, lvMax),
          zone: zid, zoneName: zone.shell,
          desc: desc,
          mx: round2(pj.x), my: round2(pj.y)
        }
        if (type === 'portal') { poi.next = isl2.portalNext || ''; isl2.portal.x = poi.x; isl2.portal.z = poi.z }
        if (type === 'village') { isl2.village.x = poi.x; isl2.village.z = poi.z }
        isl2.pois.push(poi)
        isl2.poiById[poi.id] = poi
        POIS.push(poi)
        POI_BY_ID[poi.id] = poi
      }
    }
  }

  // ══════════════════════════════════════════════════════════════
  // 자연형 섬 모양 · 구역(Voronoi + 워핑) · 지형 높이
  // ══════════════════════════════════════════════════════════════
  var DEG = Math.PI / 180
  function gaussAngle(a, a0, sig) {
    var d = (a - a0 + Math.PI) % (2 * Math.PI) - Math.PI
    if (d < -Math.PI) d += 2 * Math.PI
    return Math.exp(-(d * d) / (2 * sig * sig))
  }

  // 손그림 해안 구도: 남서 돌출 반도 + 북서 덩어리 + 동쪽 덩어리, 깊은 만으로 파인 구불구불한 단일 섬.
  //   단위원 방향의 fBm 워블 + 위치 기반 미세 노이즈로 해안을 들쭉날쭉하게 깎는다.
  function starterShapeRadius(dx, dz) {
    var a = Math.atan2(dz, dx)
    var f = 0.815
    // 큰 덩어리(반도·곶) — 손그림 구도: 북서 덩어리 + 남서 돌출 반도 + 동쪽 덩어리
    f += 0.275 * gaussAngle(a, 139 * DEG, 17 * DEG)    // 남서 돌출 반도 (1구역)
    f += 0.205 * gaussAngle(a, -134 * DEG, 28 * DEG)   // 북서 덩어리 (3구역)
    f += 0.170 * gaussAngle(a, 14 * DEG, 34 * DEG)     // 동쪽 덩어리 (4구역)
    f += 0.075 * gaussAngle(a, -64 * DEG, 16 * DEG)    // 북동 어깨
    f += 0.075 * gaussAngle(a, 68 * DEG, 15 * DEG)     // 남동 어깨
    // 깊게 들어간 만 · 좁은 협만
    f -= 0.330 * gaussAngle(a, 105 * DEG, 15 * DEG)    // 남쪽 만 (반도 동쪽 목을 조인다)
    f -= 0.260 * gaussAngle(a, 165 * DEG, 11 * DEG)    // 서쪽 만 (반도 위쪽 목)
    f -= 0.200 * gaussAngle(a, -92 * DEG, 12 * DEG)    // 북쪽 만 (북서·동쪽 사이)
    f -= 0.140 * gaussAngle(a, 42 * DEG, 8 * DEG)      // 남동 작은 협만
    f -= 0.150 * gaussAngle(a, -170 * DEG, 9 * DEG)    // 서북쪽 작은 만
    f -= 0.085 * gaussAngle(a, -56 * DEG, 6 * DEG)     // 북동 작은 협만
    f -= 0.090 * gaussAngle(a, 74 * DEG, 5 * DEG)      // 남동 해안 작은 만
    f -= 0.080 * gaussAngle(a, -115 * DEG, 5 * DEG)    // 북서 해안 작은 만
    // 뾰족한 곶
    f += 0.080 * gaussAngle(a, 133 * DEG, 7 * DEG)     // 남서 반도 끝 곶
    f += 0.055 * gaussAngle(a, -8 * DEG, 6 * DEG)      // 동쪽 곶
    f += 0.070 * gaussAngle(a, -150 * DEG, 7 * DEG)    // 북서 곶
    // 단위원 위의 매끄러운 방향 워블
    var cx = Math.cos(a), sz = Math.sin(a)
    var wob = fbm01(cx * 2.1 + 11.3, sz * 2.1 - 4.7, 5, 3) - 0.5
    f += wob * 0.28
    var wob2 = fbm01(cx * 5.3 - 7.9, sz * 5.3 + 3.4, 7, 2) - 0.5
    f += wob2 * 0.14
    // 위치 기반 큰 굴곡 + 해안 요철(구불구불한 암벽·모래톱) — 원형에서 완전히 벗어난다
    var large = fbm01(dx * 0.0042 + 21.7, dz * 0.0042 - 15.2, 13, 3) - 0.5
    f += large * 0.34
    var jag = fbm01(dx * 0.011 + 3.1, dz * 0.011 - 7.3, 9, 3) - 0.5
    f += jag * 0.21
    var cren = fbm01(dx * 0.019 + 41.7, dz * 0.019 + 12.3, 11, 2) - 0.5
    f += cren * 0.060
    if (f < 0.50) f = 0.50
    if (f > 1.10) f = 1.10
    return STARTER.radius * f * 0.955
  }
  // 부속 섬 없음 — 호환용으로 항상 null
  function starterIsletAt(dx, dz) { return null }
  function starterInsideWithMargin(dx, dz, margin) {
    var m = Number(margin) || 0
    var r = Math.sqrt(dx * dx + dz * dz)
    if (r <= starterShapeRadius(dx, dz) + m) return true
    // 별도 안전구역 섬(모험가 마을)도 시작 세계권에 포함한다
    return inSafeIsland(dx, dz, m)
  }
  function insideStarter(x, z, margin) {
    var ex = Number(x), ez = Number(z)
    if (!isFinite(ex) || !isFinite(ez)) return false
    return starterInsideWithMargin(ex, ez, margin)
  }

  // 해안 절벽 성향(0..1.2) — 방향 로브 + fBm 패치로 자연스럽게 나타난다
  function starterCliffAt(x, z) {
    var a = Math.atan2(z, x)
    var base = 0.95 * gaussAngle(a, 183 * DEG, 24 * DEG)    // 서쪽 곶
      + 0.90 * gaussAngle(a, -130 * DEG, 20 * DEG)          // 북서 곶
      + 0.72 * gaussAngle(a, -32 * DEG, 18 * DEG)           // 북동 곶
      + 0.40 * gaussAngle(a, 48 * DEG, 12 * DEG)
    var n = fbm01(x * 0.0095 + 7.7, z * 0.0095 - 3.3, 601, 2)
    var c = base + (n - 0.48) * 1.25
    if (c < 0) c = 0
    if (c > 1.2) c = 1.2
    return c
  }

  // ── 안전구역 섬(모험가 마을) 모양 · 바닥 ───────────────────────
  //   2026-12-23 v9 — 원형(40±1.8)을 버리고 자연형 비대칭 섬 실루엣.
  //     · 남서·북북동 = 완만하게 뻗은 큰 곶 (남서 곶은 자갈·바위 해안)
  //     · 남남동·서쪽 = 작은 자갈/바위 곶
  //     · 북서·남동 = 깊게 들어간 만(코브) — 만 안쪽은 모래사장이 넓다
  //     · 방향 워블(fbm) + 위치 기반 노이즈로 해안을 들쭉날쭉하게 굴린다 (min 37.4 · max 57.6 · 비율 1.54)
  //     · 모든 시설은 해안에서 최소 8블록 안쪽 평지 위에 있어 해안 절벽/바다로 떨어지지 않는다.
  var SI = STARTER.safeIsland
  var SI_SEED = (typeof SI.seed === 'number') ? SI.seed : 9173
  function safeIslandRadiusAt(x, z) {
    var dx = Number(x) - SI.x, dz = Number(z) - SI.z
    var r = Math.sqrt(dx * dx + dz * dz)
    if (r < 0.001) return SI.r
    var a = Math.atan2(dz, dx)
    var f = 1.0
    // 큰 곶 (남서 · 북북동) 과 작은 곶 (남남동 · 서쪽)
    f += 0.30 * gaussAngle(a, 132 * DEG, 24 * DEG)     // 남서 완만한 곶 (1구역 쪽)
    f += 0.21 * gaussAngle(a, -72 * DEG, 20 * DEG)     // 북북동 곶
    f += 0.13 * gaussAngle(a, 72 * DEG, 13 * DEG)      // 남남동 작은 자갈 곶
    f += 0.10 * gaussAngle(a, -168 * DEG, 12 * DEG)    // 서쪽 뾰족 곶
    // 들어간 만(코브) — 북서 · 남동 · 북동(본섬 바다 쪽)
    f -= 0.17 * gaussAngle(a, -138 * DEG, 20 * DEG)    // 북서 만
    f -= 0.16 * gaussAngle(a, 40 * DEG, 17 * DEG)      // 남동 만
    f -= 0.09 * gaussAngle(a, -28 * DEG, 14 * DEG)     // 북동 만
    // 매끄러운 방향 워블 + 위치 기반 큰 굴곡 + 잔물결 (원형에서 완전히 벗어난다)
    var cx = Math.cos(a), sz = Math.sin(a)
    var wob = fbm01(cx * 2.3 + 31.3, sz * 2.3 - 12.7, SI_SEED, 3) - 0.5
    f += wob * 0.12
    var large = fbm01(dx * 0.045 + 5.1, dz * 0.045 - 3.3, SI_SEED + 7, 2) - 0.5
    f += large * 0.10
    var jag = fbm01(dx * 0.11 + 17.7, dz * 0.11 + 9.1, SI_SEED + 13, 2) - 0.5
    f += jag * 0.05
    var R = SI.r * f
    var lo = (typeof SI.minR === 'number') ? SI.minR : 36
    var hi = (typeof SI.maxR === 'number') ? SI.maxR : 60
    if (R < lo) R = lo
    if (R > hi) R = hi
    return R
  }
  // 해안 모래사장 너비(블록) — 만 안쪽은 넓고(NW·SE·S), 곶 끝은 좁다(SW·SSE·W). 노이즈로도 변한다.
  function safeIslandShoreAt(x, z) {
    var dx = Number(x) - SI.x, dz = Number(z) - SI.z
    var a = Math.atan2(dz, dx)
    var w = SI.shore + 0.6
    w += 1.9 * gaussAngle(a, -138 * DEG, 20 * DEG)     // 북서 만 — 넓은 모래사장
    w += 1.6 * gaussAngle(a, 40 * DEG, 17 * DEG)       // 남동 만 — 넓은 모래사장
    w += 1.1 * gaussAngle(a, 95 * DEG, 22 * DEG)       // 남쪽 해변
    w -= 1.3 * gaussAngle(a, 132 * DEG, 24 * DEG)      // 남서 곶 — 좁은 자갈/바위 해안
    w -= 1.1 * gaussAngle(a, -72 * DEG, 20 * DEG)      // 북북동 곶
    w -= 1.0 * gaussAngle(a, 72 * DEG, 13 * DEG)       // 남남동 자갈 곶
    var n = fbm01(dx * 0.07 + 2.3, dz * 0.07 + 6.1, SI_SEED + 29, 2) - 0.5
    w += n * 1.8
    if (w < 1.2) w = 1.2
    if (w > 5.5) w = 5.5
    return w
  }
  // 해안 모래/자갈 구분 — 자갈·바위 곶(남서·남남동·서쪽)은 자갈+바위, 나머지 해변은 모래
  function safeIslandShoreId(x, z) {
    var dx = Number(x) - SI.x, dz = Number(z) - SI.z
    var a = Math.atan2(dz, dx)
    var rocky = 1.00 * gaussAngle(a, 132 * DEG, 12 * DEG)
      + 0.95 * gaussAngle(a, 72 * DEG, 8 * DEG)
      + 0.95 * gaussAngle(a, -168 * DEG, 8 * DEG)
    var n = fbm01(dx * 0.16 + 9.4, dz * 0.16 - 4.2, SI_SEED + 47, 2)
    if (rocky + (n - 0.5) * 0.7 > 0.42) return (hash2(Math.floor(x), Math.floor(z)) < 0.22) ? 'minecraft:stone' : 'minecraft:gravel'
    return 'minecraft:sand'
  }
  function safeIslandDist(x, z) {
    var dx = Number(x) - SI.x, dz = Number(z) - SI.z
    return Math.sqrt(dx * dx + dz * dz)
  }
  function inSafeIsland(x, z, margin) {
    var ex = Number(x), ez = Number(z)
    if (!isFinite(ex) || !isFinite(ez)) return false
    var m = Number(margin) || 0
    return safeIslandDist(ex, ez) <= safeIslandRadiusAt(ex, ez) + m
  }
  // 십자 돌길 판정 — 0 도로 아님 · 1 가운데 줄 · 2 가장자리 줄
  function safeIslandRoadAt(dx, dz) {
    for (var i = 0; i < SI.roads.length; i++) {
      var rd = SI.roads[i]
      if (dx < rd.x0 || dx > rd.x1 || dz < rd.z0 || dz > rd.z1) continue
      if ((rd.x1 - rd.x0) >= (rd.z1 - rd.z0)) return (dz === 0) ? 1 : 2
      return (dx === 0) ? 1 : 2
    }
    return 0
  }
  // 안전구역 섬 바닥 블록 (y=64 표면) — 스폰 광장 · 포탈 광장 · 우물 광장 · 집 바닥 · 훈련장 · 돌길 · 모래 · 잔디
  function safeIslandSurfaceId(x, z) {
    var ex = Number(x), ez = Number(z)
    var dx = ex - SI.x, dz = ez - SI.z
    var r = Math.sqrt(dx * dx + dz * dz)
    var hsh = hash2(ex, ez)
    var i, pc, pdx, pdz, hs, fdx, fdz, fr2, rk
    // 1) 중앙 스폰 광장 — 반경 7 돌바닥 (그 위에는 아무것도 없는 평지)
    if (r <= SI.plazaR) {
      if (r <= 2.2) return 'minecraft:polished_andesite'
      if (r <= 5.0) return 'minecraft:stone_bricks'
      rk = safeIslandRoadAt(dx, dz)
      if (rk === 1) return 'minecraft:stone_bricks'
      if (rk === 2) return 'minecraft:cobblestone'
      return hsh < 0.55 ? 'minecraft:polished_andesite' : 'minecraft:andesite'
    }
    // 2) 동쪽 모험 대륙 출발 포탈 · 서쪽 생활 월드 귀환 포탈 광장
    for (i = 0; i < 2; i++) {
      pc = (i === 0) ? SI.portal : SI.homePortal
      pdx = dx - pc.dx; pdz = dz - pc.dz
      if (pdx * pdx + pdz * pdz <= 4.2 * 4.2) {
        if (Math.abs(pdz) <= 0.9) return 'minecraft:stone_bricks'
        return hsh < 0.5 ? 'minecraft:polished_andesite' : 'minecraft:stone_bricks'
      }
    }
    // 3) 남쪽 외곽 우물·분수대 광장
    fdx = dx - SI.fountain.dx; fdz = dz - SI.fountain.dz
    fr2 = fdx * fdx + fdz * fdz
    if (fr2 <= SI.fountain.plazaR * SI.fountain.plazaR) {
      if (fr2 <= (SI.fountain.basinR + 0.4) * (SI.fountain.basinR + 0.4)) return 'minecraft:stone_bricks'
      return hsh < 0.5 ? 'minecraft:polished_andesite' : 'minecraft:andesite'
    }
    // 4) 집 바닥 (7×7)
    for (i = 0; i < SI.houses.length; i++) {
      hs = SI.houses[i]
      if (Math.abs(dx - hs.dx) <= 3 && Math.abs(dz - hs.dz) <= 3) return hs.floor
    }
    // 5) 북쪽 훈련장 마당 (울타리 안)
    var yd = SI.dummy.yard
    if (dx >= yd.x0 + 1 && dx <= yd.x1 - 1 && dz >= yd.z0 + 1 && dz <= yd.z1 - 1) return 'minecraft:coarse_dirt'
    // 6) 십자 돌길
    rk = safeIslandRoadAt(dx, dz)
    if (rk === 1) return 'minecraft:stone_bricks'
    if (rk === 2) {
      if (hsh < 0.45) return 'minecraft:cobblestone'
      if (hsh < 0.72) return 'minecraft:mossy_stone_bricks'
      return 'minecraft:andesite'
    }
    // 7) 해안 — 물가 한 칸 낮은 얕은 모래톱(r ≥ 육지 반경) · 가변 폭 모래사장/자갈·바위 곶 · 잔디
    var rad = safeIslandRadiusAt(ex, ez)
    if (r >= rad) return 'minecraft:sand'
    if (r > rad - safeIslandShoreAt(ex, ez)) return safeIslandShoreId(ex, ez)
    return 'minecraft:grass_block'
  }

  // ── 1구역 초원 경계(meadowEdge) — 손그림 선의 왼쪽(남서쪽) 판정 ───────────
  //   meadowEdge 점열을 따라가다 선 끝(남동 바다)에서 남서 외해로 돌아 시작점과 닫는 다각형.
  //   점-다각형(ray casting) 안이면 1구역 초원. 빠른 배제 — 본섬 남서쪽(x<-160 · 50<z<520)만 검사.
  var MEADOW_POLY = null
  function meadowPoly() {
    if (MEADOW_POLY) return MEADOW_POLY
    var pts = []
    var e = STARTER.meadowEdge || []
    for (var i = 0; i < e.length; i++) pts.push([e[i][0], e[i][1]])
    // 닫힘 꼭짓점 — 선 끝에서 남서 외해를 거쳐 시작점 서쪽으로 돌아온다 (섬 서남쪽 전체가 안쪽)
    pts.push([-300, 1000])
    pts.push([-1000, 1000])
    pts.push([-1000, (e.length ? e[0][1] : 66) - 4])
    MEADOW_POLY = pts
    return MEADOW_POLY
  }
  function starterMeadowSide(x, z) {
    var ex = Number(x), ez = Number(z)
    if (!isFinite(ex) || !isFinite(ez)) return false
    // 빠른 배제 — 초원은 본섬 남서쪽뿐 (안전구역 섬 z=540 도 여기서 걸러진다)
    if (ex > -160 || ez < 50 || ez > 520) return false
    var poly = meadowPoly()
    var inside = false
    var n = poly.length
    var j = n - 1
    for (var i = 0; i < n; i++) {
      var xi = poly[i][0], zi = poly[i][1]
      var xj = poly[j][0], zj = poly[j][1]
      if (((zi > ez) !== (zj > ez)) && (ex < (xj - xi) * (ez - zi) / (zj - zi) + xi)) inside = !inside
      j = i
    }
    return inside
  }

  // ── 구역 시드 보로노이 + 도메인 워핑 ─────────────────────────
  var ZONE_ELEV = [64, 64.6, 67.6, 71.2, 75.4]
  var SEEDS = STARTER.zoneSeeds
  var _zf = { x: NaN, z: NaN, zone: 1, elev: 67, biome: 0 }

  function starterZoneField(x, z) {
    var ex = Number(x), ez = Number(z)
    if (ex === _zf.x && ez === _zf.z) return _zf
    // 안전지대 — 별도 안전구역 섬(모험가 마을) 전체
    if (inSafeIsland(ex, ez, 2)) {
      _zf.x = ex; _zf.z = ez; _zf.zone = 0; _zf.elev = 64; _zf.biome = 0
      return _zf
    }
    // 도메인 워핑 — 큰 물결(±70) + 잔물결(±16)
    var wx = ex + (fbm01(ex * 0.0062 + 17.3, ez * 0.0062 - 9.1, 71, 2) - 0.5) * 150
      + (fbm01(ex * 0.021 + 3.7, ez * 0.021 + 8.4, 73, 2) - 0.5) * 34
    var wz = ez + (fbm01(ex * 0.0062 - 24.6, ez * 0.0062 + 5.2, 72, 2) - 0.5) * 150
      + (fbm01(ex * 0.021 - 11.2, ez * 0.021 + 31.5, 74, 2) - 0.5) * 34
    var best = 1e30, bz = 1
    var wsum = 0, esum = 0
    for (var i = 0; i < SEEDS.length; i++) {
      var sd = SEEDS[i]
      var ddx = wx - sd[0], ddz = wz - sd[1]
      var d2 = ddx * ddx + ddz * ddz
      // 1구역 시드는 보로노이 경쟁에서 뺀다 (1구역은 meadowEdge 경계선이 정한다) — 고도 블렌드에는 그대로 참여
      if (sd[2] !== 1) {
        var sc = d2 * sd[3]
        if (sc < best) { best = sc; bz = sd[2] }
      }
      var w = 1 / (1 + d2 * 0.000065)
      wsum += w
      esum += w * ZONE_ELEV[sd[2]]
    }
    var elev = wsum > 0 ? esum / wsum : 67
    // 1구역 초원 — 손그림 경계선(meadowEdge) 왼쪽(남서쪽) 전체. 오른쪽은 2~4구역 보로노이 결과 그대로.
    var zone = starterMeadowSide(ex, ez) ? 1 : bz
    _zf.x = ex; _zf.z = ez; _zf.zone = zone; _zf.elev = elev
    return _zf
  }

  // 0 = 안전지대(안전구역 섬) · 1 = 초원(meadowEdge 왼쪽) · 2~4 = 구간(Voronoi + 워핑)
  function starterZoneOf(x, z) {
    return starterZoneField(x, z).zone
  }

  // 같은 구역 여백 판정 — 중심과 반경 margin 8방향이 모두 zone 이어야 true.
  //   나무·꽃·장식이 경계를 넘어 다른 구역으로 섞이지 않게 배치 검증에 쓴다 (서버 산개 장식·식물).
  function starterZoneMarginOk(x, z, zone, margin) {
    if (starterZoneOf(x, z) !== zone) return false
    var m = Number(margin) || 0
    if (m <= 0) return true
    for (var k = 0; k < 8; k++) {
      var a = k * Math.PI / 4
      if (starterZoneOf(x + Math.cos(a) * m, z + Math.sin(a) * m) !== zone) return false
    }
    return true
  }

  // 세부 포인트(구역 안 로컬 코드 0..2) — 바닥은 구역 대표 블록 한 가지로 통일하고,
  //   코드는 '구역 테마 포인트 장식'(벚꽃 해안·자작나무 숲·호박 포인트·늪지 폐허)의 밀도만 바꾼다.
  //   1구역 초원: 0 잔디 초원 · 1 벚꽃 해안(스타트 광장 일대)
  //   2구역 숲:   0 이끼 숲 · 1 자작나무 숲(숲 POI 일대)
  //   3구역 어두운 숲: 0 회백토 침엽수림 · 1 호박 포인트(이끼 연못 일대)
  //   4구역 늪지: 0 균사체 늪지 · 2 고대 폐허 터(늪지 남동 폐허 일대)
  //   바닥 팔레트와 월드 지표 블록은 starterZoneOf 결과만으로 정해진다(같은 구역 = 같은 바닥색).
  function starterBiomeAt(x, z) {
    var zf = starterZoneField(x, z)
    var zn = zf.zone
    if (zn <= 0) return 0
    var qx, qz
    if (zn === 1) {
      // 1구역 초원 — 벚꽃 해안 포인트: 스타트 광장 남서 끝 일대
      qx = x + 390; qz = z - 340
      if (qx * qx + qz * qz < 62 * 62) return 1
      return 0
    }
    if (zn === 2) {
      // 2구역 숲 — 자작나무 숲 포인트: 숲 POI(-112,168) 일대
      qx = x + 112; qz = z - 168
      if (qx * qx + qz * qz < 56 * 56) return 1
      return 0
    }
    if (zn === 3) {
      // 3구역 어두운 숲 — 호박·잭오랜턴 포인트: 이끼 연못(-46,-298) 일대
      qx = x + 70; qz = z + 305
      if (qx * qx + qz * qz < 60 * 60) return 1
      return 0
    }
    // 4구역 늪지 — 고대 폐허 터 포인트: 남동 폐허(430,140) 일대
    qx = x - 430; qz = z - 140
    if (qx * qx + qz * qz < 58 * 58) return 2
    return 0
  }

  // ── 연못 회전 캐시 · 도로/강줄기/협곡 스플라인 표본 + 격자 거리 ──
  var PONDS = []
  var ROAD_SEGS = [], ROAD_GRID = null
  var STREAM_SEGS = [], STREAM_GRID = null
  var GORGE_SEGS = [], GORGE_GRID = null

  function sampleSpline(ctrl, step) {
    var pts = []
    var n = ctrl.length
    var i, s
    for (i = 0; i < n - 1; i++) {
      var p0 = ctrl[Math.max(0, i - 1)]
      var p1 = ctrl[i]
      var p2 = ctrl[i + 1]
      var p3 = ctrl[Math.min(n - 1, i + 2)]
      var dxs = p2[0] - p1[0], dzs = p2[1] - p1[1]
      var segLen = Math.sqrt(dxs * dxs + dzs * dzs)
      var steps = Math.max(1, Math.round(segLen / step))
      for (s = 0; s < steps; s++) {
        var t = s / steps
        var t2 = t * t, t3 = t2 * t
        var x = 0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3)
        var z = 0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3)
        pts.push([x, z])
      }
    }
    pts.push([ctrl[n - 1][0], ctrl[n - 1][1]])
    return pts
  }

  function buildSegGrid(segs, cell) {
    var buckets = {}
    var i, gx, gz
    for (i = 0; i < segs.length; i++) {
      var s = segs[i]
      var minx = Math.min(s.ax, s.bx), maxx = Math.max(s.ax, s.bx)
      var minz = Math.min(s.az, s.bz), maxz = Math.max(s.az, s.bz)
      var gx0 = Math.floor(minx / cell), gx1 = Math.floor(maxx / cell)
      var gz0 = Math.floor(minz / cell), gz1 = Math.floor(maxz / cell)
      for (gx = gx0; gx <= gx1; gx++) {
        for (gz = gz0; gz <= gz1; gz++) {
          var key = gx + ',' + gz
          if (!buckets[key]) buckets[key] = []
          buckets[key].push(i)
        }
      }
    }
    return { cell: cell, buckets: buckets }
  }

  function segDistPoint(px, pz, s) {
    var vx = s.bx - s.ax, vz = s.bz - s.az
    var wx = px - s.ax, wz = pz - s.az
    var len2 = vx * vx + vz * vz
    var t = len2 > 0 ? (wx * vx + wz * vz) / len2 : 0
    if (t < 0) t = 0
    if (t > 1) t = 1
    var dx = px - (s.ax + vx * t), dz = pz - (s.az + vz * t)
    return Math.sqrt(dx * dx + dz * dz)
  }

  function rebuildPonds() {
    PONDS = []
    var i
    for (i = 0; i < STARTER.ponds.length; i++) {
      var p = STARTER.ponds[i]
      p.ca = Math.cos(p.rot)
      p.sa = Math.sin(p.rot)
      PONDS.push(p)
    }
  }

  function rebuildPaths() {
    var name, i
    ROAD_SEGS = []
    for (name in STARTER.roads) {
      var rd = STARTER.roads[name]
      if (!rd || !rd.ctrl) continue
      var pts = sampleSpline(rd.ctrl, 6)
      rd.pts = pts
      rd.half = rd.width + ROAD_HALF_EXTRA      // 실제 반폭 (전체 폭 = half × 2)
      rd.seg0 = ROAD_SEGS.length
      for (i = 0; i < pts.length - 1; i++) {
        ROAD_SEGS.push({ ax: pts[i][0], az: pts[i][1], bx: pts[i + 1][0], bz: pts[i + 1][1], width: rd.half, baseWidth: rd.width, name: name, ay: 64, by: 64, road: name, si: i })
      }
    }
    ROAD_GRID = buildSegGrid(ROAD_SEGS, 32)
    STARTER.stream = sampleSpline(STARTER.streamCtrl, 5)
    STREAM_SEGS = []
    for (i = 0; i < STARTER.stream.length - 1; i++) {
      STREAM_SEGS.push({ ax: STARTER.stream[i][0], az: STARTER.stream[i][1], bx: STARTER.stream[i + 1][0], bz: STARTER.stream[i + 1][1] })
    }
    STREAM_GRID = buildSegGrid(STREAM_SEGS, 32)
    STARTER.gorge = sampleSpline(STARTER.gorgeCtrl, 6)
    GORGE_SEGS = []
    for (i = 0; i < STARTER.gorge.length - 1; i++) {
      GORGE_SEGS.push({ ax: STARTER.gorge[i][0], az: STARTER.gorge[i][1], bx: STARTER.gorge[i + 1][0], bz: STARTER.gorge[i + 1][1] })
    }
    GORGE_GRID = buildSegGrid(GORGE_SEGS, 32)
  }

  function rawSegDistance(px, pz, segs, grid) {
    if (!grid) return 1e9
    var cell = grid.cell
    var gx = Math.floor(px / cell), gz = Math.floor(pz / cell)
    var best = 1e9
    var dx, dz, k
    for (dx = -1; dx <= 1; dx++) {
      for (dz = -1; dz <= 1; dz++) {
        var arr = grid.buckets[(gx + dx) + ',' + (gz + dz)]
        if (!arr) continue
        for (k = 0; k < arr.length; k++) {
          var d = segDistPoint(px, pz, segs[arr[k]])
          if (d < best) best = d
        }
      }
    }
    return best
  }

  // 도로 질의 — 가장 가까운 도로 세그먼트까지의 부호 거리(도로 폭 안이면 0 이하)와
  //   그 지점의 도로 높이(프로필 보간)를 한 번에 구한다. 결과는 공용 스크래치 _rq 에 쓴다.
  var _rq = { d: 1e9, y: 64 }
  function roadQuery(x, z) {
    if (!ROAD_GRID) { _rq.d = 1e9; _rq.y = 64; return _rq }
    var cell = ROAD_GRID.cell
    var gx = Math.floor(x / cell), gz = Math.floor(z / cell)
    var best = 1e9, by = 64
    var dx, dz, k
    for (dx = -1; dx <= 1; dx++) {
      for (dz = -1; dz <= 1; dz++) {
        var arr = ROAD_GRID.buckets[(gx + dx) + ',' + (gz + dz)]
        if (!arr) continue
        for (k = 0; k < arr.length; k++) {
          var s = ROAD_SEGS[arr[k]]
          var vx = s.bx - s.ax, vz = s.bz - s.az
          var wx = x - s.ax, wz = z - s.az
          var len2 = vx * vx + vz * vz
          var t = len2 > 0 ? (wx * vx + wz * vz) / len2 : 0
          if (t < 0) t = 0
          else if (t > 1) t = 1
          var qx = s.ax + vx * t, qz = s.az + vz * t
          var ddx = x - qx, ddz = z - qz
          var d = Math.sqrt(ddx * ddx + ddz * ddz) - s.width
          if (d < best) { best = d; by = s.ay + (s.by - s.ay) * t }
        }
      }
    }
    _rq.d = best
    _rq.y = by
    return _rq
  }

  // 도로 경계까지의 부호 거리 — 도로 폭 안이면 0 이하, 멀면 큰 양수
  function starterRoadDistance(x, z) {
    return roadQuery(x, z).d
  }

  // 도로 중심 프로필 높이(반올림 정수) — 도로 칸·가장자리는 이 높이로 평평하게 깔린다
  function starterRoadYAt(x, z) {
    roadQuery(x, z)
    return Math.round(_rq.y)
  }

  // 도로 프로필 — 길을 따라 자연 지형 높이를 표본으로 잡아 이동평균으로 다듬고,
  //   표본 간격(약 6블록)마다 높이 변화 ≤ 1칸으로 제한한다 (2026-12-27 "도로 깔끔하게").
  function buildRoadProfiles() {
    var name, i, j, pass
    for (name in STARTER.roads) {
      var rd = STARTER.roads[name]
      if (!rd || !rd.pts || rd.pts.length < 2) continue
      var pts = rd.pts
      var n = pts.length
      var ys = []
      for (i = 0; i < n; i++) {
        var hf = starterNaturalFloat(pts[i][0], pts[i][1])
        var yv = hf < 63.5 ? 64 : Math.floor(hf + 0.5)
        if (yv < 64) yv = 64
        if (yv > 92) yv = 92
        ys.push(yv)
      }
      for (pass = 0; pass < 2; pass++) {
        var src = ys.slice()
        for (i = 0; i < n; i++) {
          var sum = 0, cnt = 0
          for (j = i - 2; j <= i + 2; j++) {
            if (j < 0 || j >= n) continue
            sum += src[j]; cnt++
          }
          ys[i] = sum / cnt
        }
      }
      for (i = 1; i < n; i++) ys[i] = clamp(ys[i], ys[i - 1] - 1, ys[i - 1] + 1)
      for (i = n - 2; i >= 0; i--) ys[i] = clamp(ys[i], ys[i + 1] - 1, ys[i + 1] + 1)
      var prof = []
      for (i = 0; i < n; i++) prof.push(Math.round(ys[i]))
      rd.profileY = prof
      for (i = 0; i < n - 1; i++) {
        var seg = ROAD_SEGS[rd.seg0 + i]
        if (seg) { seg.ay = prof[i]; seg.by = prof[i + 1] }
      }
    }
  }

  function starterRoadNameAt(x, z) {
    if (!ROAD_GRID) return ''
    var cell = ROAD_GRID.cell
    var gx = Math.floor(x / cell), gz = Math.floor(z / cell)
    var best = 1e9, name = ''
    var dx, dz, k
    for (dx = -1; dx <= 1; dx++) {
      for (dz = -1; dz <= 1; dz++) {
        var arr = ROAD_GRID.buckets[(gx + dx) + ',' + (gz + dz)]
        if (!arr) continue
        for (k = 0; k < arr.length; k++) {
          var s = ROAD_SEGS[arr[k]]
          var d = segDistPoint(x, z, s) - s.width
          if (d < best) { best = d; name = s.name }
        }
      }
    }
    return best <= 0.4 ? name : ''
  }

  function starterStreamDistance(x, z) {
    return rawSegDistance(x, z, STREAM_SEGS, STREAM_GRID)
  }

  function starterGorgeDistance(x, z) {
    return rawSegDistance(x, z, GORGE_SEGS, GORGE_GRID)
  }

  rebuildPonds()
  rebuildPaths()
  buildRoadProfiles()

  function starterPondE(x, z) {
    var best = 1e9
    for (var i = 0; i < PONDS.length; i++) {
      var p = PONDS[i]
      var dx = x - p.x, dz = z - p.z
      var ex = (dx * p.ca + dz * p.sa) / p.rx
      var ez = (-dx * p.sa + dz * p.ca) / p.rz
      var e = Math.sqrt(ex * ex + ez * ez)
      if (e < 1.8) {
        var n = fbm01(x * 0.045 + i * 7.3, z * 0.045 - i * 3.1, 501 + i, 2) - 0.5
        e *= (1 + n * 0.30)
      }
      if (e < best) best = e
    }
    return best
  }

  // ── 지형 높이 (순수 함수) ─────────────────────────────────────
  //   바다(섬 밖)는 TOP_Y, 연못·강 바닥 62(물 63), 호안 63, 육지 64~92.
  //   starterNaturalFloat = 도로와 무관한 자연 지형. starterTerrainFloat = 도로 프로필 블렌드까지 포함한 최종 높이.
  function starterNaturalFloat(x, z) {
    var r = Math.sqrt(x * x + z * z)
    var sr = starterShapeRadius(x, z)
    if (r > sr + 1) return TOP_Y
    var edge = sr - r
    var zf = starterZoneField(x, z)
    var ze = zf.elev
    var coastT = smooth(clamp(edge / 74, 0, 1))
    var h = 64.4 + (ze - 64.4) * (0.22 + 0.78 * coastT)
    h += (fbm01(x * 0.0082 + 4.1, z * 0.0082 - 2.7, 201, 3) - 0.5) * 5.2 * (0.35 + 0.65 * coastT)
    h += (fbm01(x * 0.0215 - 8.4, z * 0.0215 + 6.1, 202, 2) - 0.5) * 1.8 * coastT
    // 높은 구역의 능선 (Voronoi 구역을 따라 자연스럽게 솟는다)
    var ridgeN = 1 - Math.abs(2 * fbm01(x * 0.0068 + 14.2, z * 0.0068 + 3.9, 203, 3) - 1)
    var ridgeW = smooth(clamp((ze - 67.2) / 7.2, 0, 1))
    h += ridgeN * ridgeN * 4.8 * ridgeW * coastT
    // 협곡/고개 — 능선을 가로로 깎아 좁은 통로를 만든다
    var gd = starterGorgeDistance(x, z)
    if (gd < STARTER.gorgeBlend) {
      var gt = 1 - smooth(clamp((gd - STARTER.gorgeHalf) / (STARTER.gorgeBlend - STARTER.gorgeHalf), 0, 1))
      h -= STARTER.gorgeDepth * gt
      if (h < 66.2) h = 66.2
    }
    // 해안 절벽
    var cliff = starterCliffAt(x, z)
    if (edge < 46) {
      var et = smooth(clamp(edge / 46, 0, 1))
      if (cliff > 0.35) {
        var bedge = 64.2 + 5.4 * cliff + 0.8 * Math.sin(x * 0.06 + z * 0.05)
        h = bedge + (h - bedge) * et
      } else {
        h = 64.2 + (h - 64.2) * et
      }
    }
    // 연못 · 강줄기
    var e = starterPondE(x, z)
    if (e < 0.58) return 62
    if (e < 1.0) return 63
    if (e < 1.65) {
      var w = smooth(clamp((e - 1.0) / 0.65, 0, 1))
      h = 64 + (h - 64) * w
    }
    var sd = starterStreamDistance(x, z)
    if (sd < STARTER.streamHalf) return 62
    if (sd < STARTER.streamShore) return 63
    if (sd < STARTER.streamBlend) {
      var ws = smooth(clamp((sd - STARTER.streamShore) / (STARTER.streamBlend - STARTER.streamShore), 0, 1))
      h = 64 + (h - 64) * ws
    }
    return h
  }
  // 도로 평탄화(2026-12-27) — 도로 칸은 프로필 높이로 완전히 평평하게(횡단 경사·단차 제거),
  //   가장자리 ROAD_BLEND 블록은 평탄한 도로 높이에서 자연 지형으로 부드럽게 이어 붙인다.
  //   물(62/63)은 그대로 둬서 연못·개울 위를 나무 다리가 건너게 한다.
  function starterTerrainFloat(x, z) {
    var h = starterNaturalFloat(x, z)
    if (h >= 63.5 && ROAD_GRID) {
      roadQuery(x, z)
      var rd = _rq.d
      if (rd < ROAD_BLEND) {
        var ry = _rq.y
        if (rd <= 0) {
          h = ry
        } else {
          var bw = smooth(clamp(rd / ROAD_BLEND, 0, 1))
          h = ry + (h - ry) * bw
        }
        if (h < 64.3) h = 64.3
      }
    }
    return h
  }
  function clampTerrainInt(h) {
    var out = Math.floor(h + 0.5)
    if (out < 64) out = 64
    if (out > 92) out = 92
    return out
  }
  function starterHeightAt(x, z) {
    // 안전구역 섬 — 마을 전체가 y=64 평지
    if (inSafeIsland(x, z, 3)) return TOP_Y
    var hf = starterTerrainFloat(x, z)
    if (hf < 63.5) return Math.floor(hf)
    return clampTerrainInt(hf)
  }

  // ── 섬 모양 · 지형 높이 (공용 진입점) ────────────────────────
  function shapeRadius(isl, dx, dz) {
    if (isl && isl.id === STARTER_ID) return starterShapeRadius(dx, dz)
    return STARTER.radius * 0.95
  }
  function insideIsland(isl, dx, dz) {
    var r = Math.sqrt(dx * dx + dz * dz)
    return r <= shapeRadius(isl, dx, dz)
  }
  function terrainHeight(isl, dx, dz) {
    if (isl && isl.id === STARTER_ID) return starterHeightAt(dx, dz)
    return TOP_Y
  }

  // ── 섬 판정 도우미 ───────────────────────────────────────────
  function islandById(id) { return ISLAND_BY_ID[String(id || '')] || null }
  function poiById(id) { return POI_BY_ID[String(id || '')] || null }
  function continentById(id) { return CONTINENT_BY_ID[String(id || '')] || null }
  function islandAt(x, z, margin) {
    var ex = Number(x), ez = Number(z)
    if (!isFinite(ex) || !isFinite(ez)) return null
    var mg = margin || 0
    if (starterInsideWithMargin(ex, ez, mg)) return ISLAND_BY_ID[STARTER_ID] || null
    return null
  }
  function nearestIsland(x, z) {
    var ex = Number(x), ez = Number(z)
    if (!isFinite(ex) || !isFinite(ez)) return null
    return ISLAND_BY_ID[STARTER_ID] || null
  }
  function nextIsland(id) { return null }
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
  function inSafeZone(x, z) {
    var ex = Number(x), ez = Number(z)
    if (!isFinite(ex) || !isFinite(ez)) return false
    // 안전지대 = 안전구역 섬(모험가 마을) 전체 (+ 여유 2블록)
    if (inSafeIsland(ex, ez, 2)) return true
    var c = STARTER.village
    var dx = ex - c.x, dz = ez - c.z
    return dx * dx + dz * dz <= (SAFE_R + 0.5) * (SAFE_R + 0.5)
  }
  function distToVillage(islandId, x, z) {
    var dx = Number(x) - STARTER.village.x, dz = Number(z) - STARTER.village.z
    return Math.sqrt(dx * dx + dz * dz)
  }

  // ── 해금 · 방문 목록 문자열 도우미 ──────────────────────────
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
  function parseVisited(csv) {
    var out = {}
    var parts = String(csv || '').split(',')
    for (var i = 0; i < parts.length; i++) {
      var s = parts[i].replace(/^\s+|\s+$/g, '')
      if (s && POI_BY_ID[s]) out[s] = true
    }
    return out
  }
  function visitedCsv(map) {
    var out = []
    for (var i = 0; i < POIS.length; i++) {
      var id = POIS[i].id
      if (map && map[id]) out.push(id)
    }
    return out.join(',')
  }
  function builtFlagKey(id) { return BUILT_KEY_PREFIX + String(id) }

  expand()

  // ── 서버 · 클라 다리 그릇 ───────────────────────────────────
  var srv = {}   // RRPG_Continent_Server_v1.js · RRPG_Portal_Server_v1.js · RRPG_Server_v1.js 가 채움
  var cli = {}   // RRPG_Map_Client_v1.js 가 채움

  return {
    VERSION: VERSION,
    CH: CH, ACT: ACT,
    DIM: DIM, TOP_Y: TOP_Y, SAFE_R: SAFE_R, PORTAL_R: PORTAL_R, NAV_DONE_R: NAV_DONE_R,
    ROAD_HALF_EXTRA: ROAD_HALF_EXTRA, ROAD_BLEND: ROAD_BLEND,
    STARTER_ID: STARTER_ID, UNLOCK_KEY: UNLOCK_KEY, VISITED_KEY: VISITED_KEY, NAV_KEY: NAV_KEY, BUILT_KEY_PREFIX: BUILT_KEY_PREFIX,
    STARTER_BUILT_KEY: STARTER_BUILT_KEY, STARTER_LEGACY_BUILT_KEY: STARTER_LEGACY_BUILT_KEY, STARTER_LEGACY_BUILT_KEYS: STARTER_LEGACY_BUILT_KEYS,
    STARTER: STARTER,
    // 도로 폭 도우미 — 도로 이름을 주면 확장된 반폭(전체 폭/2)을 돌려준다
    roadHalfWidthOf: function (name) { var rd = STARTER.roads[String(name || '')]; return rd ? (rd.half || (rd.width + ROAD_HALF_EXTRA)) : 0 },
    MAP: MAP, worldToTex: worldToTex, texToWorld: texToWorld, projectWorld: projectWorld,
    ZONES: ZONES, zoneById: zoneById,
    POI_TYPES: POI_TYPES, LEGEND: LEGEND,
    CONTINENTS: CONTINENTS, CONTINENT_BY_ID: CONTINENT_BY_ID,
    ISLANDS: ISLANDS, ISLAND_BY_ID: ISLAND_BY_ID,
    POIS: POIS, POI_BY_ID: POI_BY_ID,
    clamp: clamp, smooth: smooth, round2: round2, hash2: hash2, hash3: hash3,
    vnoise2: vnoise2, fbm01: fbm01,
    shapeRadius: shapeRadius, insideIsland: insideIsland, terrainHeight: terrainHeight,
    starterShapeRadius: starterShapeRadius, starterIsletAt: starterIsletAt,
    starterInsideWithMargin: starterInsideWithMargin, insideStarter: insideStarter,
    starterHeightAt: starterHeightAt, starterZoneOf: starterZoneOf, starterCliffAt: starterCliffAt,
    starterMeadowSide: starterMeadowSide, starterZoneMarginOk: starterZoneMarginOk,
    safeIslandRadiusAt: safeIslandRadiusAt, safeIslandShoreAt: safeIslandShoreAt, safeIslandShoreId: safeIslandShoreId,
    inSafeIsland: inSafeIsland, safeIslandDist: safeIslandDist,
    safeIslandRoadAt: safeIslandRoadAt, safeIslandSurfaceId: safeIslandSurfaceId,
    starterZoneField: starterZoneField, starterBiomeAt: starterBiomeAt,
    starterRoadDistance: starterRoadDistance, starterRoadNameAt: starterRoadNameAt, starterRoadYAt: starterRoadYAt, roadQuery: roadQuery,
    starterStreamDistance: starterStreamDistance, starterPondE: starterPondE,
    starterGorgeDistance: starterGorgeDistance,
    islandById: islandById, poiById: poiById, continentById: continentById,
    islandAt: islandAt, nearestIsland: nearestIsland, nextIsland: nextIsland,
    portalPoiOf: portalPoiOf, villagePoiOf: villagePoiOf,
    inSafeZone: inSafeZone, distToVillage: distToVillage,
    parseUnlocked: parseUnlocked, unlockedCsv: unlockedCsv, unlockedList: unlockedList,
    parseVisited: parseVisited, visitedCsv: visitedCsv,
    builtFlagKey: builtFlagKey,
    srv: srv, cli: cli
  }
})()
