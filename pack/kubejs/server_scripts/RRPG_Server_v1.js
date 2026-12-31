// RRPG 차원 (kubejs:rrpg) — 공허 월드 + 시작 섬(v16 새 동선 13구간 S01~S14 · 사냥터 공터 H1~H14 14곳 · 보스 입구 (443,-285) · 다음 섬 포탈 (544,148) · 표지판 0기) + 사냥터 보호/안내
//
// ── 2026-12-30 v16 새 동선 — 스케치 1000031251 1:1 정합 (공용 데이터 RRPG_World_Shared_v1.js V13DATA) ──
//   · 도로 16노선 → 새 길 13구간(s01~s14 · 3,674b · 폭 9.4칸=base 1.7/half 4.7): 시작 관문(-497,269) → 1구역 교차로 → 2구역 → 3구역 → 4구역 순환 + 보스/다음 섬 갈래.
//   · 사냥터 포켓 24곳 → 사냥터 공터 H1~H14 14곳(r15 · 도로 가장자리에서 19.6~20.1칸).
//   · 관문 4곳: ① 초원 고개(-266,370) ② 거목 협곡 아치교(-104,43) ③ 바위 협곡 관문(21,-172) ④ 남동 협곡 다리(75,170).
//   · 협곡 다리 3곳은 새 도로가 협곡 ft 1~4 셀을 지나므로 BRIDGE_CELLS 격자(다리 구간 칸)로 상판 높이를 판정하고, 지형은 협곡 바닥으로 두고 rrpgTaskGorgeBridges 가 상판·홍예를 얹는다.
//   · 보스 입구 예약 rrpgReserve(443,-285,14,'void_pad') · 동쪽 부두는 shore(544,148)→pier(554,158) 대각 잔교.
//   · 완료 표식 rrpg_built_v16. v15 이하 섬 서버는 OP 수동 /rrpg 1섬 재생성 때 시작 섬(본섬 ±640)을 다시 만든다(부팅 자동 생성 OFF).
//
// ── 2026-12-28 v14 시작 섬 — 시작 지점 (-497,68,269) · 도로 재배치 · 도로 위 건축물 0 ──
//   · 시작 지점: 서쪽 초원 해안 곶 (-497, 68, 269). 도착 마당(10×11) + 아치 관문(반폭 동적: 기둥이 도로 가장자리 밖 여유 ≥1칸) =
//       메인 간선(main) 출발점. 지면은 67.15(정수 67 → 발 68) 로 반경 9 평탄 + 22까지 자연 블렌드. 안전구역 마을 출발 포탈이 여기로 온다.
//   · 도로 16노선(약 4,966블록): main · forestSwamp · meadowNorth · meadowSouth · lakeDock · forestNorth · forestEast · forestSouth ·
//       darkWest · darkNorth · altar · darkRuin · swampNorth · swampNE · swampSouth · swampRuin. 관문 4곳은 서(-247,441)·북(-115,45)·북(-25,-207)·남동(74,167)으로 분산.
//   · 도로 위 건축물 0: 크기 있는 구조물(정자·풍차·보초탑·선착장·제단·유적·폐허탑·보스 제단·부두 석주·낙목·폐허 잔해)은 rrpgRoadClearFor(도로 가장자리에서
//       크기+1칸 여유)를 통과할 때만 짓는다. 관문 아치 기둥은 rrpgGateSpan / rrpgAdventureGateSpan 이 도로 밖에 세운다. 열매·수관은 RRPG_ROAD_TREE_CLEAR(8.5).
//   · 사냥터 포켓 24곳(초원 4 · 숲 6 · 어두운 숲 6 · 늪지 8) — 구역 안쪽에 고른 분산 배치(구역 안 최소 간격 100~160칸 · 해안거리 ≥38칸).
//   · 완료 표식 rrpg_built_v14. v13 이하 섬 서버는 첫 부팅 때 시작 섬 전체(본섬 ±640 + 외해 안전구역 섬)를 새로 만든다.
//
// ── 2026-12-28 v13 시작 섬 — 계단식 4단계 고도 · 도로 16노선 · 사냥터 포켓 24곳 · 표지판 0기 ──
//   · 형락님이 확정한 v13 시안(island_v13_work/v13_data.json · v13_field.npz)을 그대로 구현한다.
//     실루엣·구역·높이·협곡·물·포켓은 startup RRPG_World_Shared_v1.js 의 V13DATA(500×500 격자)가 단일 정의.
//   · 계단식 고도: 1구역 초원 67.0 → 2구역 숲 74.5 → 3구역 어두운 숲 82.5 → 4구역 늪지 4단(76.5→71.8→68.0→65.8).
//   · 경계: ① 초원 고개(사면 램프) · ② 거목 협곡 석조 아치교 · ③ 바위 협곡 관문(석조 아치교) · ④ 남동 협곡 다리(목재) — Y자 협곡계.
//   · 도로: 핵심 7(R1~R7) + 깊은 지선 9(R8~R16) = 16노선(4,436블록 · 폭 9~10칸). 노면 1~3구역 stone_bricks·연석 polished_andesite,
//     4구역 늪지 deepslate_tiles·연석 polished_deepslate. 교량 3곳 + 개울 나무다리 1곳.
//   · 사냥터 포켓 24곳(초원 4 · 숲 6 · 어두운 숲 6 · 늪지 8 · 지름 26~36칸 평탄 원형 마당) — 내부 식생/장애물 0, 길에서 바로 진입.
//   · 표지판 0기: 안전구역 마을 5 · 모험 대륙 관문 1 · 구역 관문 3 → 전부 제거(rrpgTaskVillageSigns · rrpgGateSignPos 삭제).
//   · 완료 표식 rrpg_built_v13. v12 이하 섬 서버는 첫 부팅 때 시작 섬 전체(본섬 ±640 + 외해 안전구역 섬)를 새로 만든다.
//
// ── 2026-12-23 v10 시작 섬 — 1구역 초원 경계 확장 + 구역 혼합 방지 ────────────
//   · 형락님이 지도에 흰 선으로 그은 경계(STARTER.meadowEdge)의 왼쪽(남서쪽) 전체가 1구역 초원이다.
//     경계는 북서 해안 만 끝(-352,66)에서 초원 POI 오른쪽을 S자로 감아 남동 해안 바다(-173,413)까지 내려간다.
//   · 구역 판정은 전부 공용 starterZoneOf(x,z) 하나 — 지형 바닥·나무·꽃·장식·몹 스폰·구역 배너·지도가 100% 같이 움직인다.
//   · 혼합 방지: 산개 장식(나무)은 중심+반경 6블록 8방향이 모두 같은 구역일 때만, 풀·꽃은 반경 2블록이 같은 구역일 때만 심는다.
//     → 초원에 숲의 이끼·침엽수·버섯이, 숲에 초원의 벚꽃·꽃밭이 경계를 넘어오지 않는다.
//   · 표식 키 rrpg_built_v10. v9 이하 서버는 첫 부팅 때 시작 섬 전체(본섬 ±640 + 외해 안전구역 섬)를 자동으로 다시 만든다.
//     (본섬 지형·나무 경계가 바뀌어 부분 재생성으로는 맞출 수 없다 — 안전구역 섬은 같은 모양으로 같이 지어진다.)
//
// ── 2026-12-20 시작 섬 v7(4구역 통합 · 바닥 4종 · 보스 텔포진 · 4배속 생성) 개편 ───
//   · v6 세부 사냥터 8곳을 없애고 구역 대표 4곳만 둔다 — 1구역 초원 · 2구역 숲 · 3구역 어두운 숲 · 4구역 늪지.
//   · 구역은 다중 시드 가중 보로노이(Voronoi) + fBm 도메인 워핑. 손그림 구도는 v6 와 같다:
//       1구역 초원(Lv.1~4): 남서 돌출 반도 · grass_block   | 2구역 숲(Lv.5~9): 중앙~남쪽 · moss_block
//       3구역 어두운 숲(Lv.10~14): 북서 덩어리 · podzol(회백토) | 4구역 늪지(Lv.15~20): 동쪽 전체 · mycelium(균사체)
//   · 도로는 각 구역 곳곳을 누비는 갈래길·순환길·호숫가/해안길 + 늪지 보스 텔포진 길. 물을 건너는 모든 도로 구간은
//     나무 다리(rrpgBuildRoadBridges)로 깐다.
//   · 보스는 늪지(4구역) 동쪽 해안 쪽 보스 텔포진 1곳만(STARTER.bossPad) — 어두운 숲 보스는 없다.
//   · 건물형 장식(보초탑·유적 탑·제단)은 속을 채운 단단한 블록으로 지어 안에 들어갈 수 없다.
//   · 모양·높이·구역·바이옴·도로·연못·강·협곡·POI 는 startup 의 RRPG_World_Shared_v1.js 가 단일 정의한다.
//   · 블록 약 300만 개를 한 틱에 배치하면 서버 워치독이 죽이므로 ServerEvents.tick 에서
//     매 틱 40ms/6,400블록 예산(기존 20ms/3,200의 2배속)으로 나눠 짓는 분할 생성기(rrpgBuildTick)로 만든다.
//     진행률은 콘솔 로그 + RRPG 차원 플레이어 액션바로 안내하고, 완료 표식은 rrpg_built_v10 (아래 v10 블록 참고).
//   · 구버전(v6 · v5 반경 580 · v4 반경 300 · v3 반경 96) 섬이 있던 서버는 첫 부팅 때 옛 섬 영역을 비우고 새 섬을 지으며,
//     완료 전까지 플레이어를 안전한 광장(또는 재생성 대기 발판)으로 옮긴다.
//
// ── 몹 레벨링은 자체 RPG 레벨 시스템 담당 ───────────────────────
//   (2026-12-21 Remnants 차원 밴드 레벨링을 끄고 RpgLevel_Server_v1.js 로 교체 —
//    구역 레벨·'Lv.' 이름표·별도 경험치·능력치 탭 스탯. 이 스크립트는 몹 스탯을 만지지 않는다.
//    구간 안내 문구·표지판의 권장 Lv.x~y 는 섬 설계 구간 값이다.)
//
// ── 모래·자갈 낙하 방지 ───────────────────────────────────────
//   · 지표가 모래/자갈(중력 블록)인 열은 아래 토양을 중력 없는 블록(사암/흙)으로 깔고,
//     그 아래 심층 돌 지지층을 최소 1층 보장한다. 예전에는 얕은 가장자리 열(depth<=3)에
//     심층층이 생기지 않아 모래·자갈 아래가 공허였고, 그대로 떨어져 사라졌다.
//   · 이미 생성된 섬은 부팅 때 1회 복구 스캔(rrpgRepairTick)이 설계상 모래/자갈 열만 골라
//     비어 있는 지지층과 떨어져 나간 표면을 아래층부터 채운다 (재생성 아님 · 기존 블록은 덮지 않음).
//
// ── 숲 밀도·지형 테마 장식 (2026-12-20 지시) ──────────────────
//   · 숲이 너무 비어 보여 산개 장식 목표를 크게 올렸다: 초원 90→180 · 숲 300→1,400 ·
//     어두운 숲 430→1,600 · 늪지 360→900 (구역 면적 기준 평균 간격 숲 약 24→11블록).
//     풀·꽃도 초원 1,300→3,200 · 숲 1,700→6,000 · 어두운 숲 900→5,200 · 늪지 1,000→5,200.
//   · 지형 이름에 맞게: 초원=꽃밭·건초더미·키 큰 꽃, 숲=자작/참나무 거목·진달래 덤불·이끼,
//     어두운 숲=짙은 참나무/가문비 거목·고사리·버섯 군락·호박, 늪지=거대 버섯·덩굴 버드나무·
//     고목·진흙/맹그로브 뿌리 패치·버섯.
//   · 이미 생성된 섬은 재생성 없이 부팅 때 1회 보강(rrpgDecorTick, 표식 rrpg_decor_v2)이
//     늘어난 만큼만(산개 +90/+1,100/+1,170/+540) 틱 예산으로 나눠 심는다. 기존 나무·구조물과
//     겹치는 자리는 실제 블록을 확인해 피하므로 기존 장식은 덮지 않는다.
//
// ── 나뭇잎 ─────────────────────────────────────────────────────
//   모든 *_leaves 블록은 rrpgState() 가 자동으로 persistent=true 상태로 바꿔 배치한다 — 시간이 지나도 사라지지 않는다.
//
// ── 거목 개편 (2026-12-26 지시 · 모험 차원만, 생활 월드 무관) ──
//   · 몹이 나무 아래 스폰해 낮은 잎·가지에 끼여 죽는 일이 있어, 모험 차원 나무를 전부 거목으로 바꾼다.
//     잎은 지표에서 4칸을 비우고 그 위(지표+5)부터만 자란다 — 일반 나무 줄기 8~10칸·수관 반경 3~4,
//     2×2 거목 줄기 10~13칸·수관 반경 5~6, 가문비·고목·거대 버섯·늪지 버드나무도 같은 하한을 지킨다.
//   · 이미 생성된 섬은 전체 재생성 없이 부팅 때 1회 개조 작업(rrpgTreeRetrofitTick, 표식 rrpg_big_trees_v1)이
//     기존 나무를 찾아 낮은 잎을 걷고 줄기를 올려 거목 수관을 다시 얹는다 (틱 예산 분할 · 멱등).
//   · 스폰 자리 검증 강화는 RRPG_MobSpawner/MeadowMushroomSpawn 쪽 — 3×3 발자국·머리 위 4칸·낮은 잎/원목 인접 금지.
//
// ── 명령어 (대소문자 모두 등록) ───────────────────────────────
//   /RRPG, /rrpg, /모험차원  -> RRPG 차원 안전구역 섬 「모험가 마을」 중앙 광장(-1000,540)으로 이동 (떠나기 전 위치 기억)
//   /생활월드                -> 떠나기 전 위치로 복귀 (기록이 없으면 오버월드 지표면)
//   /RRPG재생성, /rrpg재생성 -> OP 전용. 시작 섬을 분할 생성으로 처음부터 다시 만든다
//
// ── 어디에 반영하나 ───────────────────────────────────────────
//   pack/kubejs/startup_scripts/RRPG_World_Shared_v1.js  (시작 섬 모양·구역·바이옴·높이·도로·POI)
//   pack/kubejs/server_scripts/RRPG_Server_v1.js          (이 파일 — 분할 생성기 · 보호 · 안내)
//   pack/kubejs/assets/kubejs/textures/gui/rrpg_map/starter_map.png (1:1 지도 텍스처 · rrpg_map_art/gen_map.py)
//   pack/kubejs/data/kubejs/dimension/rrpg.json
//   pack/kubejs/data/kubejs/dimension_type/rrpg.json

var RRPG_DIM = 'kubejs:rrpg'
var RRPG_TOP_Y = 64
var RRPG_SAFE_RADIUS = 38
var RRPG_RADIUS = 580
var RRPG_SCAN_R = 640
// 안전구역 섬(모험가 마을) — 2026-12-23 v9 서남쪽 외해(-1000, 540). 본섬과는 최소 약 490블록 바다 간격
var RRPG_VILLAGE_X = -1000
var RRPG_VILLAGE_Z = 540
// 별도 안전구역 섬(모험가 마을) — RRPG_World_Shared STARTER.safeIsland 로 덮어쓴다
var RRPG_SAFE_ISLAND = {
  x: -1000, z: 540, r: 44, minR: 36, maxR: 60, seed: 9173, edgeWobble: 1.8, shore: 2.5, scanR: 66, shelf: 2.5,
  inset: { cx: 86, cy: 944, scale: 1.0, radius: 62 },
  legacySpots: [{ x: -520, z: 420, r: 46 }],
  plazaR: 7,
  portal: { dx: 28, dz: 0 }, homePortal: { dx: -28, dz: 0 }, gate: { x: -497, z: 269 },
  fountain: { dx: 0, dz: 25, basinR: 3.2, plazaR: 5.5 },
  dummy: { dx: 0, dz: -22, yard: { x0: -6, x1: 6, z0: -27, z1: -18 } },
  roads: [], houses: [], lamps: [], benches: [], trees: [], flowers: [], rocks: []
}
// 안전구역 섬 생성 스캔 반경 (자연형 섬 최대 반경 60 + 물가 모래톱 2.5 + 여유)
var RRPG_SAFE_SCAN = 66
// 시작 섬 생성 완료 표식 — v16(2026-12-30: 새 동선 13구간 + 사냥터 공터 H1~H14 + 보스 입구(443,-285) · 다음 섬 포탈(544,148) 이동)
var RRPG_BUILT_KEY = 'rrpg_built_v16'
var RRPG_LEGACY_BUILT_KEY = 'rrpg_built_v15'      // v15 이하 → v16: 시작 섬 전체 재생성
var RRPG_LEGACY8_BUILT_KEY = 'rrpg_built_v12'
var RRPG_LEGACY7_BUILT_KEY = 'rrpg_built_v11'
var RRPG_LEGACY6_BUILT_KEY = 'rrpg_built_v10'
var RRPG_LEGACY5_BUILT_KEY = 'rrpg_built_v9'
var RRPG_LEGACY4_BUILT_KEY = 'rrpg_built_v8'
var RRPG_LEGACY3_BUILT_KEY = 'rrpg_built_v5'
var RRPG_LEGACY2_BUILT_KEY = 'rrpg_built_v4'
var RRPG_LEGACY1_BUILT_KEY = 'rrpg_built_v3'
// 사냥터 포켓 식생 제외 여유(블록) — 포켓 반경 + 3 안쪽에는 나무·바위·버섯·풀 0 (평탄 전투 마당)
var RRPG_POCKET_CLEAR = 3.0
var RRPG_GRAVITY_REPAIR_KEY = 'rrpg_gravity_repair_v1'
var RRPG_DECOR_KEY = 'rrpg_decor_v2'
var RRPG_TREE_KEY = 'rrpg_big_trees_v1'   // 기존 섬 거목 개조 1회 완료 표식 (2026-12-26)
var RRPG_SAFE_BUILT_KEY = 'rrpg_safe_island_built_v1'   // 안전구역 섬(모험가 마을)만 재생성 완료 표식 — 1섬 표식과 분리 (2026-12-29)
// 산개 장식(나무·바위·테마 소품) 목표 — [안전지대, 초원, 숲, 어두운 숲, 늪지]
//   2구역 숲은 2026-12-27 부터 전용 배치(나무 1,480 + 비나무 320 = 1,800) — RRPG_Z2_* 상수 참고
var RRPG_SCATTER_TARGETS = [0, 180, 1800, 1600, 900]
// 풀·꽃·버섯 목표
var RRPG_PLANT_TARGETS = [0, 3200, 6000, 5200, 5200]
// 이미 생성된 섬 1회 보강분 = 새 목표 - 옛 목표(산개 90/300/430/360 · 풀 1300/1700/900/1000)
var RRPG_DECOR_SCATTER_TARGETS = [0, 90, 1100, 1170, 540]
var RRPG_DECOR_PLANT_TARGETS = [0, 1900, 4300, 4300, 4200]
var RRPG_RETURN_KEY = 'rrpg_return_pos'
var RRPG_LAST_DIM_KEY = 'rrpg_last_dim'

var RRPG_W = (typeof global !== 'undefined' && global && global.RRPGWorld) ? global.RRPGWorld : null
if (RRPG_W && RRPG_W.STARTER) {
  RRPG_RADIUS = RRPG_W.STARTER.radius
  RRPG_VILLAGE_X = RRPG_W.STARTER.village.x
  RRPG_VILLAGE_Z = RRPG_W.STARTER.village.z
  if (RRPG_W.STARTER.safeIsland) RRPG_SAFE_ISLAND = RRPG_W.STARTER.safeIsland
  if (typeof RRPG_W.SAFE_R === 'number') RRPG_SAFE_RADIUS = RRPG_W.SAFE_R
  if (typeof RRPG_SAFE_ISLAND.scanR === 'number') RRPG_SAFE_SCAN = RRPG_SAFE_ISLAND.scanR
  if (RRPG_W.STARTER_BUILT_KEY) RRPG_BUILT_KEY = RRPG_W.STARTER_BUILT_KEY
  if (RRPG_W.STARTER_LEGACY_BUILT_KEY) RRPG_LEGACY_BUILT_KEY = RRPG_W.STARTER_LEGACY_BUILT_KEY
} else {
  try { console.error('[RRPG] RRPG_World_Shared_v1.js(global.RRPGWorld) 를 찾지 못했습니다 — 시작 섬 지형 함수를 쓸 수 없어요.') } catch (e0) {}
}

// 5개 구간 안내 문구 (0 = 안전지대, 1~4 = 초원·숲·어두운 숲·늪지)
var RRPG_ZONE_TEXT = [
  '🛡 [안전지대] 모험가 마을',
  '⚔ [1구역] 초원 (권장 Lv.1~4)',
  '⚔ [2구역] 숲 (권장 Lv.5~9)',
  '☠ [3구역] 어두운 숲 (권장 Lv.10~14)',
  '☠ [4구역] 늪지 (권장 Lv.15~20)'
]

// 적대 몹 판정용 (net.minecraft.world.entity.monster.Monster 상속 + 알려진 ID)
var RRPG_HOSTILE_IDS = {
  'minecraft:zombie': 1, 'minecraft:husk': 1, 'minecraft:drowned': 1, 'minecraft:zombie_villager': 1,
  'minecraft:skeleton': 1, 'minecraft:stray': 1, 'minecraft:bogged': 1, 'minecraft:wither_skeleton': 1,
  'minecraft:creeper': 1, 'minecraft:spider': 1, 'minecraft:cave_spider': 1, 'minecraft:silverfish': 1,
  'minecraft:endermite': 1, 'minecraft:enderman': 1, 'minecraft:witch': 1, 'minecraft:slime': 1,
  'minecraft:magma_cube': 1, 'minecraft:blaze': 1, 'minecraft:ghast': 1, 'minecraft:phantom': 1,
  'minecraft:pillager': 1, 'minecraft:vindicator': 1, 'minecraft:evoker': 1, 'minecraft:ravager': 1,
  'minecraft:vex': 1, 'minecraft:illusioner': 1, 'minecraft:guardian': 1, 'minecraft:shulker': 1,
  'minecraft:breeze': 1
}
// 보스는 광장 스폰 차단·정리 대상에서 제외
var RRPG_BOSS_IDS = {
  'minecraft:wither': 1, 'minecraft:ender_dragon': 1, 'minecraft:warden': 1, 'minecraft:elder_guardian': 1
}

// 구간 경계 관문 (v13 4곳) 스타일 — RRPG_W.STARTER.gates 와 같은 순서
//   ① 초원 고개(이끼 석조) · ② 거목 협곡 석조 아치교 · ③ 바위 협곡 관문(심층암) · ④ 남동 협곡 다리(목재+석조)
var RRPG_GATE_STYLES = [
  {
    pillar: ['minecraft:mossy_stone_bricks', 'minecraft:stone_bricks', 'minecraft:stone_bricks', 'minecraft:chiseled_stone_bricks'],
    beam: 'minecraft:stone_bricks', beamEdge: 'minecraft:mossy_stone_bricks', rail: 'minecraft:stone_brick_wall'
  },
  {
    pillar: ['minecraft:deepslate_bricks', 'minecraft:mossy_stone_bricks', 'minecraft:deepslate_bricks', 'minecraft:chiseled_deepslate'],
    beam: 'minecraft:deepslate_bricks', beamEdge: 'minecraft:cracked_deepslate_bricks', rail: 'minecraft:deepslate_brick_wall'
  },
  {
    pillar: ['minecraft:deepslate_tiles', 'minecraft:deepslate_bricks', 'minecraft:cracked_deepslate_bricks', 'minecraft:chiseled_deepslate'],
    beam: 'minecraft:deepslate_tiles', beamEdge: 'minecraft:polished_deepslate', rail: 'minecraft:polished_deepslate_wall'
  },
  {
    pillar: ['minecraft:stone_bricks', 'minecraft:stripped_dark_oak_log', 'minecraft:stone_bricks', 'minecraft:chiseled_stone_bricks'],
    beam: 'minecraft:dark_oak_planks', beamEdge: 'minecraft:stone_bricks', rail: 'minecraft:stone_brick_wall'
  }
]

// 모듈 상태
var RRPG_STATES = {}
var RRPG_POS_CLASS = null
var RRPG_BLOCKS_CLASS = null
var RRPG_MONSTER_CLASS = null
var RRPG_PLAYER_CLASS = null
var RRPG_WARNED = {}
var RRPG_BUILD_ERRORS = 0
var RRPG_PLACED_COUNT = 0
// 현재 짓는 기둥(x,z) 하나에 대해 sr · zone · h 를 한 번만 계산해 재사용한다 (결과 동일 · 연산 절감)
var RRPG_COL = { x: 1000000007, z: 1000000007, sr: -1, zone: -1, h: -1 }
var RRPG_CMD_COUNT = 0
var RRPG_RNG_STATE = 20261220
var RRPG_RESERVED = []
var RRPG_ZONE_CACHE = {}
var RRPG_TICK_FALLBACK = 0
var RRPG_PROTECT_MSG_AT = {}
var RRPG_RESCUE_COUNT = 0

// 분할 생성 작업 상태 (null 이면 생성 중 아님)
var RRPG_JOB = null
// 기존 섬 모래·자갈 지지층 1회 복구 작업 상태 (null 이면 복구 중 아님)
var RRPG_REPAIR = null
// 기존 섬 숲 밀도·테마 장식 1회 보강 작업 상태 (null 이면 보강 중 아님)
var RRPG_DECOR = null
// 기존 섬 거목 개조 1회 작업 상태 (null 이면 개조 중 아님)
var RRPG_TREE_RETRO = null
// 2026-12-20 지시 — 기존 20ms/3,200블록의 2배속(40ms/6,400블록). 생성 시간이 절반으로 줄어든다.
//   · 1틱 목표 50ms 중 40ms를 생성에 쓰므로 생성 중에는 TPS가 떨어질 수 있다(워치독 60초와는 무관).
//   · fill 명령 1회 한도 32,768블록(rrpgFullClearCmds)·forceload 238청크(≤256) 한도는 그대로 지킨다.
//   · 모래·자갈 복구 스캔(rrpgRepairTick)도 같은 예산을 공유해 함께 2배속이 된다.
// 2026-12-29 형락님 "섬생성틱 30ms로" — 기존 40ms/6400 → 30ms/4800 (약 25% 완화 · TPS 여유)
var RRPG_TICK_BUDGET_MS = 30
var RRPG_MAX_OPS_PER_TICK = 4800

function rrpgWarnOnce(key, err) {
  if (RRPG_WARNED[key]) return
  RRPG_WARNED[key] = true
  try { console.error('[RRPG] ' + key + ' 오류: ' + err) } catch (e) {}
}

function rrpgW() { return RRPG_W }

// ══════════════════════════════════════════════════════════════
// 1) 차원 판정 (설계 규칙의 단일 진입점)
// ══════════════════════════════════════════════════════════════
function rrpgDimString(obj) {
  if (obj == null) return ''
  try {
    var dl = obj.level
    if (dl) {
      var d0 = dl.dimension
      if (d0 !== undefined && d0 !== null) {
        var s0 = String(d0)
        if (s0 && s0 !== 'undefined') return s0
      }
    }
  } catch (e0) {}
  try {
    var d1 = obj.dimension
    if (d1 !== undefined && d1 !== null) {
      var s1 = String(d1)
      if (s1 && s1 !== 'undefined') return s1
    }
  } catch (e1) {}
  try {
    var lv = obj.getLevel()
    if (lv) {
      var d2 = lv.dimension
      if (d2 !== undefined && d2 !== null) {
        var s2 = String(d2)
        if (s2 && s2 !== 'undefined') return s2
      }
    }
  } catch (e2) {}
  try {
    var d3 = obj.getDimension()
    if (d3 !== undefined && d3 !== null) {
      var s3 = String(d3)
      if (s3 && s3 !== 'undefined') return s3
    }
  } catch (e3) {}
  return ''
}

function isRrpgDimension(entity) {
  var d = rrpgDimString(entity)
  // 2026-12-24 보스 전용 차원(kubejs:rrpg_boss)도 RRPG 월드로 취급 — 블록 보호·폭발 보호·전투 제한 동일 적용
  return d === RRPG_DIM || d === 'kubejs:rrpg_boss'
}

// 다중 대륙 연동 지점 — 시작 섬 영역(반경 300 + 여유) 밖의 테마 섬은 대륙 스크립트가 맡는다
function rrpgOnStarterIsland(x, z) {
  var ex = Number(x), ez = Number(z)
  if (!isFinite(ex) || !isFinite(ez)) return true
  if (RRPG_W && RRPG_W.insideStarter) return RRPG_W.insideStarter(ex, ez, 8)
  var lim = RRPG_RADIUS + 8
  return (ex * ex + ez * ez) <= lim * lim
}
function rrpgContinentHook(name) {
  try {
    if (typeof global !== 'undefined' && global && global.RRPGWorld && global.RRPGWorld.srv) {
      var fn = global.RRPGWorld.srv[name]
      if (typeof fn === 'function') return fn
    }
  } catch (e) {}
  return null
}

function rrpgResourceKeyId(key) {
  if (!key) return ''
  try {
    var loc = key.location()
    var s = String(loc)
    if (s.indexOf(':') > 0) return s
  } catch (e0) {}
  try {
    var s2 = String(key)
    var m0 = /\/\s*([a-z0-9_.-]+:[a-z0-9_.\/-]+)\s*\]/.exec(s2)
    if (m0) return m0[1]
    var all = s2.match(/[a-z0-9_.-]+:[a-z0-9_.\/-]+/g)
    if (all && all.length > 0) return all[all.length - 1]
  } catch (e1) {}
  return ''
}

// ══════════════════════════════════════════════════════════════
// 2) 지형 함수 — 시작 섬 공용 함수(shared) 위에 얹는 래퍼 · 구간 판정
// ══════════════════════════════════════════════════════════════
function rrpgClamp(v, lo, hi) {
  if (v < lo) return lo
  if (v > hi) return hi
  return v
}

function rrpgSmooth(t) {
  return t * t * (3 - 2 * t)
}

function rrpgHash2(x, z) {
  var n = Math.imul(x | 0, 374761393) + Math.imul(z | 0, 668265263)
  n = (n ^ (n >>> 13)) | 0
  n = Math.imul(n, 1274126177) | 0
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296
}

function rrpgHash3(x, y, z) {
  var n = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(z | 0, 1274126177)
  n = (n ^ (n >>> 13)) | 0
  n = Math.imul(n, 1103515245) | 0
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296
}

// 2026-12-23 별도 안전구역 섬 개편 — 옛 남서 반도 캠프는 없어졌다 (호환용 빈 함수)
function rrpgInCampCell(x, z) { return false }

function rrpgStarterIsland() {
  return RRPG_W ? RRPG_W.islandById('starter') : null
}

function rrpgHeightAt(x, z) {
  if (RRPG_W && RRPG_W.starterHeightAt) return RRPG_W.starterHeightAt(x, z)
  return RRPG_TOP_Y
}

function rrpgZoneOf(x, z) {
  if (RRPG_W && RRPG_W.starterZoneOf) return RRPG_W.starterZoneOf(x, z)
  return 0
}

function rrpgZoneMessage(zone) {
  if (zone === 0) return '§b' + RRPG_ZONE_TEXT[0]
  if (zone === 1) return '§a' + RRPG_ZONE_TEXT[1]
  if (zone === 2) return '§e' + RRPG_ZONE_TEXT[2]
  if (zone === 3) return '§6' + RRPG_ZONE_TEXT[3]
  return '§c' + RRPG_ZONE_TEXT[4]
}

function rrpgInSafeZone(x, z) {
  var ex = Number(x)
  var ez = Number(z)
  if (!isFinite(ex) || !isFinite(ez)) return false
  // 안전지대 = 별도 안전구역 섬(모험가 마을) 전체
  if (rrpgOnSafeIslandLand(ex, ez, 2)) return true
  var dx = ex - RRPG_VILLAGE_X, dz = ez - RRPG_VILLAGE_Z
  if (dx * dx + dz * dz <= RRPG_SAFE_RADIUS * RRPG_SAFE_RADIUS) return true
  var hz = rrpgContinentHook('isInSafeZone')
  if (hz) {
    try { return !!hz(ex, ez) } catch (e) {}
  }
  return false
}

function rrpgOnRoadCell(x, z) {
  if (!RRPG_W || !RRPG_W.starterRoadDistance) return false
  return RRPG_W.starterRoadDistance(x, z) <= 0.25
}

// ══════════════════════════════════════════════════════════════
// 3) 지표 블록 결정 (구간별 테마 · 광장 · 도로 · 연못/개울 · 부속 섬)
// ══════════════════════════════════════════════════════════════
// ── 안전구역 섬(모험가 마을) 바닥 · 안전 판정 ──────────────────
function rrpgOnSafeIslandLand(x, z, margin) {
  if (RRPG_W && typeof RRPG_W.inSafeIsland === 'function') {
    try { return !!RRPG_W.inSafeIsland(x, z, margin || 0) } catch (e0) {}
  }
  var dx = x - RRPG_VILLAGE_X, dz = z - RRPG_VILLAGE_Z
  var r = (RRPG_SAFE_ISLAND.r || 44) + (margin || 0)
  return dx * dx + dz * dz <= r * r
}

// 안전구역 섬 바닥 — 공용 safeIslandSurfaceId(광장·포탈 광장·우물 광장·집 바닥·훈련장·돌길·모래·잔디)
function rrpgSafeFloorId(x, z) {
  if (RRPG_W && typeof RRPG_W.safeIslandSurfaceId === 'function') {
    try { return RRPG_W.safeIslandSurfaceId(x, z) } catch (e0) {}
  }
  return 'minecraft:grass_block'
}

// 물 수면 높이(없으면 -1) — v13 연못(수면 floor(wl)) · 개울 · 남동 협곡 강물
function rrpgWaterYAt(x, z) {
  if (RRPG_W && typeof RRPG_W.starterWaterYAt === 'function') return RRPG_W.starterWaterYAt(x, z)
  return -1
}
// 교량 상판 높이(교량 구간이 아니면 -1)
function rrpgBridgeDeckYAt(x, z) {
  if (RRPG_W && typeof RRPG_W.starterBridgeDeckYAt === 'function') return RRPG_W.starterBridgeDeckYAt(x, z)
  return -1
}
// 문을 선 자리 높이 — 교량 위면 상판 높이, 아니면 지면 높이
function rrpgDeckHeightAt(x, z) {
  var by = rrpgBridgeDeckYAt(x, z)
  if (by > 0) return by
  return rrpgHeightAt(x, z)
}

// 지표 블록 결정 (v13 계단식 4구역 — 초원·숲·어두운 숲·늪지 + 협곡/강/계단 림/도로 포석/해안)
function rrpgSurfaceId(x, z, h) {
  var w = RRPG_W
  if (h < 64) {
    var hp = rrpgHash2(x + 11, z - 7)
    if (h <= 62) {
      if (hp < 0.68) return 'minecraft:sand'
      if (hp < 0.86) return 'minecraft:gravel'
      return 'minecraft:clay'
    }
    if (hp < 0.42) return 'minecraft:sand'
    if (hp < 0.68) return 'minecraft:gravel'
    if (hp < 0.82) return 'minecraft:clay'
    return 'minecraft:dirt'
  }
  if (!w) return 'minecraft:grass_block'
  var colHit = (RRPG_COL.x === x && RRPG_COL.z === z)
  var zn = (colHit && RRPG_COL.zone >= 0) ? RRPG_COL.zone : w.starterZoneOf(x, z)
  var ft = (w.starterFeatureAt ? w.starterFeatureAt(x, z) : 0)
  var hp2 = rrpgHash2(x + 5, z - 3)
  // v15: 해안 앞 고체 댐(ft 5/7 인데 물이 끊긴 자리) — 해안 6.5블록 안쪽에서 물을 막는 심층암·돌 댐(중력 블록 금지)
  if ((ft === 5 || ft === 7) && rrpgWaterYAt(x, z) < 0) return zn >= 4 ? 'minecraft:deepslate' : 'minecraft:stone'
  // 교량 상판 아래(협곡 바닥·강바닥) · 물밑 — 길 포장보다 먼저
  if (ft === 6 || ft === 7) return (ft === 7 || hp2 < 0.6) ? ((ft === 7) ? 'minecraft:gravel' : 'minecraft:tuff') : 'minecraft:deepslate'
  // v16: 새 동선의 협곡 다리 구간(ft 1~4 셀)도 다리 밑은 협곡 벽·바닥 암반으로 둔다(도로 포장하지 않음 · 상판·홍예는 rrpgTaskGorgeBridges)
  if (ft === 1 || ft === 3 || ft === 2 || ft === 4) {
    if (w.starterBridgeDeckYAt && w.starterBridgeDeckYAt(x, z) >= 0) {
      if (ft === 1 || ft === 3) return zn >= 4 ? 'minecraft:deepslate' : 'minecraft:stone'
      if (ft === 2) return (hp2 < 0.55) ? 'minecraft:tuff' : 'minecraft:deepslate'
      return (hp2 < 0.5) ? 'minecraft:tuff' : 'minecraft:cobbled_deepslate'
    }
  }
  if (rrpgWaterYAt(x, z) >= 0) return (hp2 < 0.55) ? 'minecraft:gravel' : 'minecraft:sand'
  // 깔끔한 포석 도로 — 무작위 혼합 없이 구역별 한 가지 톤으로 통일 (협곡 가장자리 사면 램프 위에서도 도로가 이기게 협곡 바닥/벽보다 먼저)
  if (w.starterRoadDistance) {
    var rd = w.starterRoadDistance(x, z)
    if (rd <= 0) {
      if (rd > -1.2) return zn >= 4 ? 'minecraft:polished_deepslate' : 'minecraft:polished_andesite'
      return zn >= 4 ? 'minecraft:deepslate_tiles' : 'minecraft:stone_bricks'
    }
  }
  // 협곡 벽·바닥 (도로가 없는 곳)
  if (ft === 1 || ft === 3) return zn >= 4 ? 'minecraft:deepslate' : 'minecraft:stone'            // 협곡 벽
  if (ft === 2) return (hp2 < 0.55) ? 'minecraft:tuff' : 'minecraft:deepslate'                     // 거목 협곡 바닥
  if (ft === 4) return (hp2 < 0.5) ? 'minecraft:tuff' : 'minecraft:cobbled_deepslate'              // 바위 협곡 바닥
  if (ft === 5) return (hp2 < 0.6) ? 'minecraft:gravel' : 'minecraft:deepslate'                    // 남동 협곡 강바닥
  // 해안 모래띠 (해안에서 4.5칸)
  if (w.starterCoastDist) {
    var cd = w.starterCoastDist(x, z)
    if (cd < 4.5) return 'minecraft:sand'
  }
  // 절벽 암반(경사 급함)
  var sl = (w.starterSlopeAt ? w.starterSlopeAt(x, z) : 0)
  if (sl > 0.95) return zn >= 4 ? 'minecraft:deepslate' : (zn === 3 ? 'minecraft:cobblestone' : 'minecraft:stone')
  // 늪지 4단 계단 림(단애) — 밝은 심층암 연석
  if (zn >= 4 && sl > 0.42) return (rrpgHash2(x + 3, z + 9) < 0.5) ? 'minecraft:deepslate_tiles' : 'minecraft:polished_deepslate'
  // 구역 바닥 + 은은한 내부 색 변주 (v13 스티어링: 평지 + 바닥 블록만 권장 없이 구역별 색감 변주)
  var pf = (w.fbm01 ? w.fbm01(x * 0.035 + 11.2, z * 0.035 - 4.7, 917, 2) : 0.5)
  if (zn <= 1) {
    if (pf > 0.68) return 'minecraft:moss_block'
    if (pf < 0.27) return 'minecraft:coarse_dirt'
    return 'minecraft:grass_block'
  }
  if (zn === 2) {
    if (pf > 0.69) return 'minecraft:rooted_dirt'
    if (pf < 0.25) return 'minecraft:grass_block'
    return 'minecraft:moss_block'
  }
  if (zn === 3) {
    if (pf > 0.66) return 'minecraft:coarse_dirt'
    if (pf < 0.29) return 'minecraft:rooted_dirt'
    return 'minecraft:podzol'
  }
  if (h >= 75) return (pf > 0.70) ? 'minecraft:podzol' : 'minecraft:mycelium'
  if (h >= 70) return (pf > 0.64) ? 'minecraft:mud' : 'minecraft:mycelium'
  if (h >= 67) return (pf > 0.62) ? 'minecraft:soul_soil' : 'minecraft:mycelium'
  return (pf > 0.60) ? 'minecraft:soul_soil' : 'minecraft:mycelium'
}

function rrpgSoilId(surfaceId) {
  // 모래·자갈은 중력 블록이라 아래 토양까지 모래로 깔면 열 전체가 공허로 떨어진다.
  // 토양은 반드시 중력 없는 블록(모래→사암, 자갈→흙)으로 깐다.
  if (surfaceId === 'minecraft:sand') return 'minecraft:sandstone'
  if (surfaceId === 'minecraft:clay') return 'minecraft:clay'
  if (surfaceId === 'minecraft:gravel') return 'minecraft:dirt'
  if (surfaceId === 'minecraft:stone' || surfaceId === 'minecraft:deepslate' || surfaceId === 'minecraft:cobbled_deepslate') return 'minecraft:cobbled_deepslate'
  return 'minecraft:dirt'
}

function rrpgDeepId(x, y, z, zone, yb, islet) {
  var n = rrpgHash3(x, y, z)
  if (islet) {
    if (y <= yb + 1) return n < 0.55 ? 'minecraft:stone' : 'minecraft:deepslate'
    if (zone >= 3) return n < 0.5 ? 'minecraft:deepslate' : 'minecraft:stone'
    return n < 0.6 ? 'minecraft:stone' : 'minecraft:deepslate'
  }
  if (y <= yb + 1) {
    if (zone >= 3) return n < 0.55 ? 'minecraft:deepslate' : 'minecraft:stone'
    return n < 0.55 ? 'minecraft:stone' : 'minecraft:deepslate'
  }
  if (zone <= 1) {
    if (n < 0.72) return 'minecraft:stone'
    if (n < 0.84) return 'minecraft:andesite'
    if (n < 0.92) return 'minecraft:diorite'
    return 'minecraft:deepslate'
  }
  if (zone === 2) {
    if (n < 0.56) return 'minecraft:stone'
    if (n < 0.74) return 'minecraft:andesite'
    if (n < 0.86) return 'minecraft:tuff'
    return 'minecraft:deepslate'
  }
  if (n < 0.42) return 'minecraft:deepslate'
  if (n < 0.64) return 'minecraft:stone'
  if (n < 0.80) return 'minecraft:tuff'
  if (n < 0.92) return 'minecraft:cobbled_deepslate'
  return 'minecraft:andesite'
}

// ══════════════════════════════════════════════════════════════
// 4) 네이티브 블록 배치 도우미 (Level.setBlock)
// ══════════════════════════════════════════════════════════════
function rrpgBlocks() {
  if (RRPG_BLOCKS_CLASS !== null) return RRPG_BLOCKS_CLASS
  try { RRPG_BLOCKS_CLASS = Java.loadClass('net.minecraft.world.level.block.Blocks') } catch (e) { RRPG_BLOCKS_CLASS = undefined }
  return RRPG_BLOCKS_CLASS
}

// 속도 설정 — KubeJS 2101 은 3-double setDeltaMovement 에 @RemapForJS("setMotion") 이 붙어 JS 에 안 보인다.
//   실기 "Can't find method ... 3-double 오버로드" 오류를 재현 → Vec3 인자로만 호출한다.
var RRPG_VEC3_CLASS = null
function rrpgVec3Class() {
  if (RRPG_VEC3_CLASS !== null) return RRPG_VEC3_CLASS
  try { RRPG_VEC3_CLASS = Java.loadClass('net.minecraft.world.phys.Vec3') } catch (e) { RRPG_VEC3_CLASS = undefined }
  return RRPG_VEC3_CLASS
}
function rrpgSetVelocity(e, vx, vy, vz) {
  if (!e) return false
  var x = Number(vx), y = Number(vy), z = Number(vz)
  if (!isFinite(x)) x = 0
  if (!isFinite(y)) y = 0
  if (!isFinite(z)) z = 0
  var V = rrpgVec3Class()
  if (V) {
    try {
      if (typeof e.setDeltaMovement === 'function') { e.setDeltaMovement(new V(x, y, z)); return true }
    } catch (e0) {}
  }
  try { if (typeof e.setMotion === 'function') { e.setMotion(x, y, z); return true } } catch (e1) {}
  return false
}

function rrpgPosClass() {
  if (RRPG_POS_CLASS !== null) return RRPG_POS_CLASS
  try { RRPG_POS_CLASS = Java.loadClass('net.minecraft.core.BlockPos') } catch (e) {
    try { RRPG_POS_CLASS = BlockPos } catch (e2) { RRPG_POS_CLASS = undefined }
  }
  return RRPG_POS_CLASS
}

// 기본 상태 BlockState 캐시 — 'minecraft:oak_log' 같은 단순 ID 는 Blocks.X.defaultBlockState()
// 속성이 필요한 소수 블록은 문자열 그대로 넘겨 KubeJS 가 BlockState 로 변환하게 한다.
// 나뭇잎(*_leaves)은 항상 persistent=true 상태 문자열로 바꿔 기억한다(시간이 지나도 안 사라짐).
function rrpgState(id) {
  var cached = RRPG_STATES[id]
  if (cached !== undefined) return cached
  var realId = id
  if (realId.indexOf('_leaves') >= 0 && realId.indexOf('[') < 0 && realId.indexOf('{') < 0) realId = realId + '[persistent=true]'
  var B = rrpgBlocks()
  var st = null
  if (B && realId.indexOf('[') < 0 && realId.indexOf('{') < 0) {
    try {
      var cut = realId.indexOf(':')
      var path = cut >= 0 ? realId.substring(cut + 1) : realId
      var blk = B[path.toUpperCase()]
      if (blk && typeof blk.defaultBlockState === 'function') st = blk.defaultBlockState()
    } catch (e) {}
  }
  if (!st) st = realId
  RRPG_STATES[id] = st
  return st
}

function rrpgPlace(level, x, y, z, state) {
  var C = rrpgPosClass()
  if (!C) return false
  try {
    // 2026-12-29 형락님 "모래랑 자갈 아래로 안떨어지게하고 물도 흘러서 안떨어지게"
    //   setBlock 플래그 = 2 | 16 (UPDATE_CLIENTS | UPDATE_KNOWN_SHAPE) — 이웃 업데이트를 끄어 배치 중 모래·자갈 낙하·물 흐름 틱이 연쇄되지 않는다.
    level.setBlock(new C(x, y, z), state, 18)
    RRPG_PLACED_COUNT++
    return true
  } catch (e) {
    RRPG_BUILD_ERRORS++
    if (RRPG_BUILD_ERRORS <= 5) console.error('[RRPG] 블록 배치 실패 (' + x + ',' + y + ',' + z + '): ' + e)
    return false
  }
}

function rrpgPlaceId(level, x, y, z, id) {
  return rrpgPlace(level, x, y, z, rrpgState(id))
}

function rrpgPlaceFoundation(level, x, z, h, baseY, id) {
  for (var y = h + 1; y <= baseY; y++) rrpgPlaceId(level, x, y, z, id)
}

function rrpgCmd(server, cmd) {
  RRPG_CMD_COUNT++
  try {
    server.runCommandSilent('execute in ' + RRPG_DIM + ' run ' + cmd)
  } catch (e) {
    console.error('[RRPG] 명령 실패: ' + cmd + ' / ' + e)
  }
}

function rrpgBlockIdAt(level, x, y, z) {
  try {
    var b = level.getBlock(x, y, z)
    if (b) {
      var id = String(b.id)
      var bi = id.indexOf('[')
      if (bi >= 0) id = id.substring(0, bi)
      if (id && id.indexOf(':') > 0) return id
    }
  } catch (e) {}
  try {
    var C = rrpgPosClass()
    if (C) {
      var st = level.getBlockState(new C(x, y, z))
      if (st) {
        var id2 = ''
        try { id2 = String(st.getBlock().kjs$getId()) } catch (e2) {}
        if (!id2) { try { id2 = String(st.id) } catch (e3) {} }
        var bi2 = id2.indexOf('[')
        if (bi2 >= 0) id2 = id2.substring(0, bi2)
        if (id2 && id2.indexOf(':') > 0) return id2
      }
    }
  } catch (e4) {}
  return ''
}

// ══════════════════════════════════════════════════════════════
// 5) 구조물 도우미 — 아치 관문 · 표지판 · 캠프 · 광장 · 다리
// ══════════════════════════════════════════════════════════════
// 진행축에 수직 ±3 까지 들보가 놓인 아치 관문.
// alongZ=true 이면 길이 z 축(북/남 관문), false 면 x 축(동/서 관문).
function rrpgArchGate(level, gx, gz, alongZ, baseY, pillarH, pillarIds, beamId, beamEdgeId, halfSpan) {
  var span = (typeof halfSpan === 'number' && halfSpan >= 2) ? Math.round(halfSpan) : 2
  var beamHalf = span + 1
  var p1x = alongZ ? gx - span : gx
  var p1z = alongZ ? gz : gz - span
  var p2x = alongZ ? gx + span : gx
  var p2z = alongZ ? gz : gz + span
  var h1 = rrpgHeightAt(p1x, p1z)
  var h2 = rrpgHeightAt(p2x, p2z)
  rrpgPlaceFoundation(level, p1x, p1z, h1, baseY, pillarIds[0])
  rrpgPlaceFoundation(level, p2x, p2z, h2, baseY, pillarIds[0])
  var k
  for (k = 0; k < pillarH; k++) {
    var pid = pillarIds[Math.min(k, pillarIds.length - 1)]
    rrpgPlaceId(level, p1x, baseY + 1 + k, p1z, pid)
    rrpgPlaceId(level, p2x, baseY + 1 + k, p2z, pid)
  }
  var beamY = baseY + pillarH + 1
  for (var perp = -beamHalf; perp <= beamHalf; perp++) {
    var bx = alongZ ? gx + perp : gx
    var bz = alongZ ? gz : gz + perp
    var bid = (perp === -beamHalf || perp === beamHalf) ? beamEdgeId : beamId
    rrpgPlaceId(level, bx, beamY, bz, bid)
    if (perp === -beamHalf || perp === beamHalf) rrpgPlaceId(level, bx, beamY + 1, bz, 'minecraft:stone_brick_slab')
  }
  rrpgPlace(level, gx, beamY - 1, gz, 'minecraft:lantern[hanging=true]')
}

// rrpgJsonText · rrpgSignSnbt · rrpgPlaceSign · rrpgGateSignPos · rrpgTaskVillageSigns 는 v13 에서 전면 삭제 —
// RRPG 맵(안전구역 마을 · 모험 대륙 관문 · 구역 관문 · 부두 · 랜드마크 · 사냥터 · 보스 제단)에는 표지판(sign/hanging_sign) 0기.

function rrpgGateBaseY(gx, gz, alongZ) {
  var baseY = 0
  for (var o = -2; o <= 2; o++) {
    var h = alongZ ? rrpgDeckHeightAt(gx + o, gz) : rrpgDeckHeightAt(gx, gz + o)
    if (h > baseY) baseY = h
  }
  return baseY
}

function rrpgFootprintBaseY(cx, cz, half) {
  var baseY = 0
  for (var dx = -half; dx <= half; dx++) {
    for (var dz = -half; dz <= half; dz++) {
      var h = rrpgHeightAt(cx + dx, cz + dz)
      if (h > baseY) baseY = h
    }
  }
  return baseY
}

// ── 장식 배치 공통 도우미 ──────────────────────────────────────
function rrpgReserve(x, z, r, kind) {
  RRPG_RESERVED.push({ x: x, z: z, r: r, k: kind || '' })
}

function rrpgResetReserved() {
  RRPG_RESERVED = []
  var w = RRPG_W
  if (!w) return
  var vx = RRPG_VILLAGE_X, vz = RRPG_VILLAGE_Z
  var i
  // 안전구역 섬(모험가 마을) 전체 + 모험 대륙 관문 자리
  rrpgReserve(vx, vz, 46)
  var g = RRPG_SAFE_ISLAND.gate
  if (g) rrpgReserve(g.x, g.z, 7)
  var ps = w.STARTER.ponds
  for (i = 0; i < ps.length; i++) rrpgReserve(ps[i].x, ps[i].z, Math.max(ps[i].rx, ps[i].rz) + 2)
  var gs = w.STARTER.gates
  for (i = 0; i < gs.length; i++) rrpgReserve(gs[i].x, gs[i].z, 5)
  var bp = w.STARTER.bossPad
  if (bp) rrpgReserve(bp.x, bp.z, (bp.r || 4.5) + 2.5)
  // 2026-12-30 v16 — 공허의 꽃 보스존 입구를 (443,-285)로 이동(형락님 스케치 보라 점) — 반경 14블록 예약
  //   → 1섬을 새로 만들 때부터 제단 주변에 나무·수풀·바위가 자리지 않는다 (기존 나무는 RpgBossVoid ensurePad 가 r<=11 정리)
  rrpgReserve(443, -285, 14, 'void_pad')
  var st = w.islandById('starter')
  for (i = 0; i < st.pois.length; i++) {
    var p = st.pois[i]
    if (p.type === 'village' || p.type === 'portal') continue
    rrpgReserve(p.x, p.z, 7)
  }
  // 주요 랜드마크(보초탑 · 쉼터 · 제단 · 유적 탑)는 각 구역 작업(rrpgTaskZone)이 지으면서 직접 rrpgReserve 한다.
  //   여기서 미리 막으면 같은 자리의 고정 나무(rrpgPlaceFixedTree/BigTreeFixed)까지 거부되므로 넣지 않는다.
}

function rrpgReservedFree(x, z, margin) {
  for (var j = 0; j < RRPG_RESERVED.length; j++) {
    var q = RRPG_RESERVED[j]
    var dx = x - q.x, dz = z - q.z
    var rr = q.r + margin
    if (dx * dx + dz * dz < rr * rr) return false
  }
  return true
}

// 사냥터 포켓(평탄 전투 마당) 안인가 — 포켓 반경 + RRPG_POCKET_CLEAR 안에는 나무·바위·버섯·풀 0
function rrpgInPocket(x, z, margin) {
  if (!RRPG_W || !RRPG_W.starterInPocket) return false
  return RRPG_W.starterInPocket(x, z, (typeof margin === 'number') ? margin : RRPG_POCKET_CLEAR)
}

// 작업용 나무 자리 판정 — 도로·개울·연못·광장·캠프·포켓·예약 구역을 피한다
function rrpgTreeSpotOk(x, z, clear) {
  var w = RRPG_W
  if (!w) return false
  if (!w.insideIsland(rrpgStarterIsland(), x, z)) return false
  var h = rrpgHeightAt(x, z)
  if (h < 64) return false
  if (rrpgWaterYAt(x, z) >= 0) return false
  if (rrpgInPocket(x, z, RRPG_POCKET_CLEAR + (clear || 0) * 0.6)) return false
  if (w.starterRoadDistance(x, z) <= Math.max(clear || 2.2, RRPG_ROAD_TREE_CLEAR)) return false
  if (w.starterPondE(x, z) < 1.35) return false
  if (w.starterStreamDistance(x, z) < 3.2) return false
  var dxv = x - RRPG_VILLAGE_X, dzv = z - RRPG_VILLAGE_Z
  if (dxv * dxv + dzv * dzv <= 46 * 46) return false
  if (rrpgInCampCell(x, z)) return false
  if (!rrpgReservedFree(x, z, 0)) return false
  return true
}

function rrpgPlantableCell(x, z) {
  var w = RRPG_W
  if (!w) return false
  if (!w.insideIsland(rrpgStarterIsland(), x, z)) return false
  if (rrpgInPocket(x, z, RRPG_POCKET_CLEAR)) return false
  var h = rrpgHeightAt(x, z)
  if (h < 64) return false
  if (rrpgWaterYAt(x, z) >= 0) return false
  if (w.starterRoadDistance(x, z) <= 1.2) return false
  if (w.starterRoadDistance(x, z) <= RRPG_ROAD_VERGE_CLEAR) return false
  if (w.starterStreamDistance(x, z) <= 2.6) return false
  if (w.starterPondE(x, z) <= 1.05) return false
  if (rrpgInCampCell(x, z)) return false
  if (!rrpgReservedFree(x, z, 0)) return false
  var dxv = x - RRPG_VILLAGE_X, dzv = z - RRPG_VILLAGE_Z
  if (dxv * dxv + dzv * dzv <= 46 * 46) return false
  var s = rrpgSurfaceId(x, z, h)
  return s === 'minecraft:grass_block' || s === 'minecraft:podzol' || s === 'minecraft:moss_block' || s === 'minecraft:mycelium'
}

// 3구역 어두운 숲(회백토) 포인트 — 호박·잭오랜턴 장식 자리 (식물 지지 규칙과 별개)
function rrpgPumpkinSpot(x, z) {
  var w = RRPG_W
  if (!w || !w.insideIsland(rrpgStarterIsland(), x, z)) return false
  if (rrpgInPocket(x, z, RRPG_POCKET_CLEAR)) return false
  var h = rrpgHeightAt(x, z)
  if (h < 64) return false
  if (rrpgWaterYAt(x, z) >= 0) return false
  if (w.starterRoadDistance(x, z) <= 1.2) return false
  if (w.starterRoadDistance(x, z) <= RRPG_ROAD_VERGE_CLEAR) return false
  if (w.starterPondE(x, z) < 1.3) return false
  if (w.starterStreamDistance(x, z) < 3.0) return false
  if (rrpgInCampCell(x, z)) return false
  var dxv = x - RRPG_VILLAGE_X, dzv = z - RRPG_VILLAGE_Z
  if (dxv * dxv + dzv * dzv <= 46 * 46) return false
  if (!rrpgReservedFree(x, z, 0)) return false
  return true
}

function rrpgRnd() {
  RRPG_RNG_STATE = (RRPG_RNG_STATE + 0x6D2B79F5) | 0
  var n = RRPG_RNG_STATE
  n = Math.imul(n ^ (n >>> 15), n | 1)
  n ^= n + Math.imul(n ^ (n >>> 7), n | 61)
  return ((n ^ (n >>> 14)) >>> 0) / 4294967296
}

// ── 나무 ──────────────────────────────────────────────────────
function rrpgTrunkColumn(level, x, z, h, topY, id) {
  for (var y = h + 1; y <= topY; y++) rrpgPlaceId(level, x, y, z, id)
}

function rrpgLeafLayer(level, cx, cz, y, radius, leafId, mode, holeRate) {
  for (var dx = -radius; dx <= radius; dx++) {
    for (var dz = -radius; dz <= radius; dz++) {
      if (dx === 0 && dz === 0) continue
      var ax = Math.abs(dx), az = Math.abs(dz)
      if (mode === 'cross' && ax > 0 && az > 0) continue
      if (mode === 'round' && dx * dx + dz * dz > radius * radius + 1) continue
      if (mode === 'sum' && ax + az > radius) continue
      if (holeRate > 0 && rrpgHash3(cx + dx, y, cz + dz) < holeRate) continue
      rrpgPlaceId(level, cx + dx, y, cz + dz, leafId)
    }
  }
}

// 거목 공통 — 줄기는 최소 8칸, 잎은 지표+5 아래로 내려오지 않는다 (2026-12-26)
function rrpgGiantTrunkH(trunkH, minH) {
  var t = Math.floor(trunkH || 0) + 4
  return t < minH ? minH : t
}
// 2026-12-27 나뭇잎은 풍성하고 높게 — 2구역 숲 전용 lush 수관 프로필
//   · 기존 수관(표준)보다 가장 낮은 잎을 정확히 +5칸 위로 올리고(topY+5), 층수·반경을 키워 입체적인 다층 수관으로 만든다
//   · 1·3·4구역 및 기존 거목 개조(retrofit)는 lush 를 넘기지 않아 그대로 (undefinded/false = 표준 수관)
var RRPG_LUSH_LIFT = 5
function rrpgTreeSmallOak(level, x, z, h, trunkH, lush) {
  var base = h + rrpgGiantTrunkH(trunkH, 8)
  var topY = lush ? base + RRPG_LUSH_LIFT : base
  rrpgTrunkColumn(level, x, z, h, topY, 'minecraft:oak_log')
  if (lush) {
    // 표준: 잎 topY-2(h+6)~topY+2 · 반경 4 → lush: 잎 topY-2(h+11)~topY+5 · 반경 5 · 8층
    rrpgLeafLayer(level, x, z, topY - 2, 4, 'minecraft:oak_leaves', 'round', 0.16)
    rrpgLeafLayer(level, x, z, topY - 1, 5, 'minecraft:oak_leaves', 'round', 0.14)
    rrpgLeafLayer(level, x, z, topY, 5, 'minecraft:oak_leaves', 'round', 0.12)
    rrpgLeafLayer(level, x, z, topY + 1, 4, 'minecraft:oak_leaves', 'round', 0.12)
    rrpgLeafLayer(level, x, z, topY + 2, 4, 'minecraft:oak_leaves', 'round', 0.10)
    rrpgLeafLayer(level, x, z, topY + 3, 3, 'minecraft:oak_leaves', 'round', 0.08)
    rrpgLeafLayer(level, x, z, topY + 4, 2, 'minecraft:oak_leaves', 'round', 0.06)
    rrpgPlaceId(level, x, topY + 5, z, 'minecraft:oak_leaves')
    return
  }
  rrpgLeafLayer(level, x, z, topY - 2, 3, 'minecraft:oak_leaves', 'round', 0.14)
  rrpgLeafLayer(level, x, z, topY - 1, 4, 'minecraft:oak_leaves', 'round', 0.12)
  rrpgLeafLayer(level, x, z, topY, 3, 'minecraft:oak_leaves', 'round', 0.10)
  rrpgLeafLayer(level, x, z, topY + 1, 2, 'minecraft:oak_leaves', 'round', 0.08)
  rrpgPlaceId(level, x, topY + 2, z, 'minecraft:oak_leaves')
}

function rrpgTreeBirch(level, x, z, h, trunkH, lush) {
  var base = h + rrpgGiantTrunkH(trunkH, 9)
  var topY = lush ? base + RRPG_LUSH_LIFT : base
  rrpgTrunkColumn(level, x, z, h, topY, 'minecraft:birch_log')
  if (lush) {
    // 표준: 잎 topY-2(h+7)~topY+2 · 반경 3 → lush: 잎 topY-2(h+12)~topY+5 · 반경 5 · 8층
    rrpgLeafLayer(level, x, z, topY - 2, 4, 'minecraft:birch_leaves', 'round', 0.16)
    rrpgLeafLayer(level, x, z, topY - 1, 5, 'minecraft:birch_leaves', 'round', 0.14)
    rrpgLeafLayer(level, x, z, topY, 5, 'minecraft:birch_leaves', 'round', 0.12)
    rrpgLeafLayer(level, x, z, topY + 1, 4, 'minecraft:birch_leaves', 'round', 0.12)
    rrpgLeafLayer(level, x, z, topY + 2, 4, 'minecraft:birch_leaves', 'round', 0.10)
    rrpgLeafLayer(level, x, z, topY + 3, 3, 'minecraft:birch_leaves', 'round', 0.08)
    rrpgLeafLayer(level, x, z, topY + 4, 2, 'minecraft:birch_leaves', 'round', 0.06)
    rrpgPlaceId(level, x, topY + 5, z, 'minecraft:birch_leaves')
    return
  }
  rrpgLeafLayer(level, x, z, topY - 2, 3, 'minecraft:birch_leaves', 'round', 0.16)
  rrpgLeafLayer(level, x, z, topY - 1, 3, 'minecraft:birch_leaves', 'round', 0.13)
  rrpgLeafLayer(level, x, z, topY, 3, 'minecraft:birch_leaves', 'round', 0.11)
  rrpgLeafLayer(level, x, z, topY + 1, 2, 'minecraft:birch_leaves', 'round', 0.08)
  rrpgPlaceId(level, x, topY + 2, z, 'minecraft:birch_leaves')
}

function rrpgTreeCherry(level, x, z, h, trunkH) {
  var topY = h + rrpgGiantTrunkH(trunkH, 8)
  rrpgTrunkColumn(level, x, z, h, topY, 'minecraft:cherry_log')
  rrpgLeafLayer(level, x, z, topY - 2, 4, 'minecraft:cherry_leaves', 'round', 0.18)
  rrpgLeafLayer(level, x, z, topY - 1, 4, 'minecraft:cherry_leaves', 'round', 0.14)
  rrpgLeafLayer(level, x, z, topY, 3, 'minecraft:cherry_leaves', 'round', 0.12)
  rrpgLeafLayer(level, x, z, topY + 1, 2, 'minecraft:cherry_leaves', 'round', 0.08)
  rrpgPlaceId(level, x, topY + 2, z, 'minecraft:cherry_leaves')
  if (rrpgHash2(x + 3, z + 7) < 0.5) rrpgPlaceId(level, x + 1, topY + 2, z, 'minecraft:cherry_leaves')
}

function rrpgTreeBigOak(level, x, z, h, trunkH, lush) {
  rrpgBigTree(level, x, z, h, trunkH, 'minecraft:oak_log', 'minecraft:oak_leaves', lush)
}

// 굵은 2x2 원목 큰 나무 (참나무·어두운 참나무 공용) — 잎은 원목 기둥 4칸까지 맨해튼 거리 8 이내
function rrpgBigTree(level, x, z, h, trunkH, logId, leafId, lush) {
  var h1 = rrpgHeightAt(x, z)
  var h2 = rrpgHeightAt(x + 1, z)
  var h3 = rrpgHeightAt(x, z + 1)
  var h4 = rrpgHeightAt(x + 1, z + 1)
  var baseY = Math.max(Math.max(h1, h2), Math.max(h3, h4))
  var base = baseY + rrpgGiantTrunkH(trunkH, 10)
  var topY = lush ? base + RRPG_LUSH_LIFT : base
  rrpgTrunkColumn(level, x, z, h1, topY, logId)
  rrpgTrunkColumn(level, x + 1, z, h2, topY, logId)
  rrpgTrunkColumn(level, x, z + 1, h3, topY, logId)
  rrpgTrunkColumn(level, x + 1, z + 1, h4, topY, logId)
  // 뿌리 돌출은 지표+1 원목이라 몹이 끼는 높이라 제거 (2026-12-26 거목 개편)
  if (lush) {
    // 표준: 잎 topY-3(h+7)~topY+4 · 반경 6 → lush: 잎 topY-3(h+12)~topY+6 · 반경 7 · 10층 (맨해튼 한도 11)
    rrpgBigOakLayer(level, x, z, topY - 3, topY, 5, leafId, 0.18, 11)
    rrpgBigOakLayer(level, x, z, topY - 2, topY, 6, leafId, 0.16, 11)
    rrpgBigOakLayer(level, x, z, topY - 1, topY, 7, leafId, 0.14, 11)
    rrpgBigOakLayer(level, x, z, topY, topY, 7, leafId, 0.12, 11)
    rrpgBigOakLayer(level, x, z, topY + 1, topY, 6, leafId, 0.12, 11)
    rrpgBigOakLayer(level, x, z, topY + 2, topY, 5, leafId, 0.10, 11)
    rrpgBigOakLayer(level, x, z, topY + 3, topY, 4, leafId, 0.10, 11)
    rrpgBigOakLayer(level, x, z, topY + 4, topY, 3, leafId, 0.08, 11)
    rrpgBigOakLayer(level, x, z, topY + 5, topY, 2, leafId, 0.06, 11)
    rrpgPlaceId(level, x, topY + 6, z, leafId)
    return
  }
  rrpgBigOakLayer(level, x, z, topY - 3, topY, 5, leafId, 0.16)
  rrpgBigOakLayer(level, x, z, topY - 2, topY, 6, leafId, 0.14)
  rrpgBigOakLayer(level, x, z, topY - 1, topY, 6, leafId, 0.12)
  rrpgBigOakLayer(level, x, z, topY, topY, 5, leafId, 0.10)
  rrpgBigOakLayer(level, x, z, topY + 1, topY, 4, leafId, 0.12)
  rrpgBigOakLayer(level, x, z, topY + 2, topY, 3, leafId, 0.10)
  rrpgBigOakLayer(level, x, z, topY + 3, topY, 2, leafId, 0)
  rrpgPlaceId(level, x, topY + 4, z, leafId)
}

function rrpgBigOakLayer(level, x, z, y, topY, radius, leafId, holeRate, manLimit) {
  var dy = Math.abs(y - topY)
  var lim = manLimit || 8
  for (var dx = -radius; dx <= radius; dx++) {
    for (var dz = -radius; dz <= radius; dz++) {
      if (dx >= 0 && dx <= 1 && dz >= 0 && dz <= 1) continue
      if (dx * dx + dz * dz > radius * radius + 1) continue
      var adx = dx < 0 ? -dx : (dx > 1 ? dx - 1 : 0)
      var adz = dz < 0 ? -dz : (dz > 1 ? dz - 1 : 0)
      if (adx + adz + dy > lim) continue
      if (holeRate > 0 && rrpgHash3(x + dx, y, z + dz) < holeRate) continue
      rrpgPlaceId(level, x + dx, y, z + dz, leafId)
    }
  }
}

function rrpgTreeSpruce(level, x, z, h, trunkH) {
  // 가문비도 잎은 지표+5 위부터 — 원뿔 수관은 줄기 위쪽 6층만 (2026-12-26)
  var topY = h + rrpgGiantTrunkH(trunkH, 10)
  rrpgTrunkColumn(level, x, z, h, topY, 'minecraft:spruce_log')
  rrpgPlaceId(level, x, topY + 1, z, 'minecraft:spruce_leaves')
  rrpgLeafLayer(level, x, z, topY, 1, 'minecraft:spruce_leaves', 'cross', 0)
  rrpgLeafLayer(level, x, z, topY - 1, 2, 'minecraft:spruce_leaves', 'sum', 0.06)
  rrpgLeafLayer(level, x, z, topY - 2, 1, 'minecraft:spruce_leaves', 'cross', 0)
  rrpgLeafLayer(level, x, z, topY - 3, 3, 'minecraft:spruce_leaves', 'sum', 0.08)
  rrpgLeafLayer(level, x, z, topY - 4, 2, 'minecraft:spruce_leaves', 'sum', 0.05)
  rrpgLeafLayer(level, x, z, topY - 5, 3, 'minecraft:spruce_leaves', 'sum', 0.05)
}

function rrpgTreeDead(level, x, z, h, trunkH) {
  // 고목 가지도 지표+5 위에서만 — 낮은 가지에 몹이 끼지 않게 (2026-12-26)
  var topY = h + rrpgGiantTrunkH(trunkH, 8)
  rrpgTrunkColumn(level, x, z, h, topY, 'minecraft:spruce_log')
  rrpgPlace(level, x + 1, topY - 1, z, 'minecraft:spruce_log[axis=x]')
  if (rrpgHash2(x + 5, z + 3) < 0.7) rrpgPlace(level, x + 2, topY - 1, z, 'minecraft:spruce_log[axis=x]')
  rrpgPlace(level, x, topY - 2, z - 1, 'minecraft:spruce_log[axis=z]')
  if (rrpgHash2(x - 7, z + 1) < 0.6) rrpgPlace(level, x, topY - 2, z - 2, 'minecraft:spruce_log[axis=z]')
  rrpgPlaceId(level, x - 1, topY, z, 'minecraft:spruce_leaves')
  if (rrpgHash2(x + 2, z + 9) < 0.6) rrpgPlaceId(level, x, topY, z + 1, 'minecraft:spruce_leaves')
}

// ── 바위 · 잔해 ───────────────────────────────────────────────
function rrpgBoulder(level, x, z, matA, matB, matC) {
  var pattern = [[0, 0, 2], [1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 2], [1, 1, 1], [-1, -1, 1]]
  for (var i = 0; i < pattern.length; i++) {
    var bx = x + pattern[i][0], bz = z + pattern[i][1]
    var gh = rrpgHeightAt(bx, bz)
    if (gh < 64) continue
    if (rrpgOnRoadCell(bx, bz) || rrpgInCampCell(bx, bz)) continue
    var mat = i === 0 ? matA : (rrpgHash2(bx, bz) < 0.5 ? matB : matC)
    for (var dy = 1; dy <= pattern[i][2]; dy++) rrpgPlaceId(level, bx, gh + dy, bz, mat)
  }
}

function rrpgFallenLog(level, x, z, axis, len, logId, topId) {
  var lid = logId || 'minecraft:oak_log'
  // 이끼 토퍼(기본 moss_block)는 숲·어두운 숲용 — 초원(zone 1)은 '' 을 넘겨 이끼가 초원에 섞이지 않게 한다 (v10)
  var tp = (topId === undefined) ? 'minecraft:moss_block' : topId
  for (var i = 0; i < len; i++) {
    var lx = axis === 'x' ? x + i : x
    var lz = axis === 'z' ? z + i : z
    var gh = rrpgHeightAt(lx, lz)
    if (gh < 64) continue
    if (rrpgOnRoadCell(lx, lz) || rrpgInCampCell(lx, lz)) continue
    rrpgPlace(level, lx, gh + 1, lz, lid + '[axis=' + axis + ']')
    if (tp && i === 1 && rrpgHash2(lx + 9, lz) < 0.5) rrpgPlaceId(level, lx, gh + 2, lz, tp)
  }
}

function rrpgBrokenPillar(level, x, z, h, height) {
  var mats = ['minecraft:deepslate_bricks', 'minecraft:cracked_deepslate_bricks', 'minecraft:deepslate_tiles', 'minecraft:deepslate_bricks', 'minecraft:chiseled_deepslate']
  rrpgPlaceId(level, x, h + 1, z, 'minecraft:mossy_cobblestone')
  for (var i = 1; i < height; i++) rrpgPlaceId(level, x, h + 1 + i, z, mats[Math.min(i, mats.length - 1)])
}

function rrpgRubble(level, x, z, h) {
  var mats = ['minecraft:cobbled_deepslate', 'minecraft:mossy_cobblestone', 'minecraft:tuff', 'minecraft:cracked_deepslate_bricks', 'minecraft:deepslate']
  rrpgPlaceId(level, x, h + 1, z, mats[Math.floor(rrpgHash2(x, z) * mats.length)])
  var offs = [[1, 0], [0, 1], [-1, 0], [0, -1]]
  for (var i = 0; i < offs.length; i++) {
    if (rrpgHash2(x + offs[i][0] * 7, z + offs[i][1] * 13) > 0.45) continue
    var bx = x + offs[i][0], bz = z + offs[i][1]
    var gh = rrpgHeightAt(bx, bz)
    if (gh < 64) continue
    if (rrpgOnRoadCell(bx, bz) || rrpgInCampCell(bx, bz)) continue
    rrpgPlaceId(level, bx, gh + 1, bz, mats[Math.floor(rrpgHash2(bx, bz) * mats.length)])
  }
}

function rrpgBuildZone2Ruin(level, x, z, variant) {
  if (variant === 0) {
    var h = rrpgHeightAt(x, z)
    rrpgPlaceId(level, x, h + 1, z, 'minecraft:stone_bricks')
    rrpgPlaceId(level, x, h + 2, z, 'minecraft:mossy_stone_bricks')
    rrpgPlaceId(level, x, h + 3, z, 'minecraft:chiseled_stone_bricks')
    if (rrpgHeightAt(x + 1, z) >= 64) rrpgPlaceId(level, x + 1, rrpgHeightAt(x + 1, z) + 1, z, 'minecraft:mossy_cobblestone')
    return
  }
  if (variant === 1) {
    var ax = x - 2, bx = x + 2
    var ha = rrpgHeightAt(ax, z), hb = rrpgHeightAt(bx, z)
    var baseY = Math.max(ha, hb)
    rrpgPlaceFoundation(level, ax, z, ha, baseY, 'minecraft:stone_bricks')
    rrpgPlaceFoundation(level, bx, z, hb, baseY, 'minecraft:stone_bricks')
    var mats = ['minecraft:stone_bricks', 'minecraft:mossy_stone_bricks', 'minecraft:cracked_stone_bricks', 'minecraft:mossy_stone_bricks']
    for (var k = 0; k < 4; k++) {
      rrpgPlaceId(level, ax, baseY + 1 + k, z, mats[k])
      rrpgPlaceId(level, bx, baseY + 1 + k, z, mats[(k + 1) % 4])
    }
    for (var xx = ax; xx <= x + 1; xx++) rrpgPlaceId(level, xx, baseY + 5, z, xx % 2 === 0 ? 'minecraft:mossy_stone_bricks' : 'minecraft:stone_bricks')
    return
  }
  var baseY2 = rrpgHeightAt(x - 2, z)
  var i
  for (i = -2; i <= 2; i++) {
    if (rrpgHeightAt(x + i, z) > baseY2) baseY2 = rrpgHeightAt(x + i, z)
  }
  for (i = -2; i <= 2; i++) {
    var wx = x + i
    var wh = rrpgHeightAt(wx, z)
    rrpgPlaceFoundation(level, wx, z, wh, baseY2, 'minecraft:cobblestone')
    var hs = rrpgHash2(wx, z)
    rrpgPlaceId(level, wx, baseY2 + 1, z, hs < 0.4 ? 'minecraft:stone_bricks' : (hs < 0.7 ? 'minecraft:mossy_stone_bricks' : 'minecraft:cracked_stone_bricks'))
    if (hs > 0.25) rrpgPlaceId(level, wx, baseY2 + 2, z, hs < 0.55 ? 'minecraft:stone_bricks' : 'minecraft:mossy_stone_bricks')
    if (hs > 0.68 && Math.abs(i) <= 1) rrpgPlaceId(level, wx, baseY2 + 3, z, 'minecraft:stone_bricks')
  }
}

// ── 건물형 장식 — 속을 꽉 채운 단단한 구조(플레이어·몬스터 진입 불가) ──
//   2026-12-20 지시: 보초탑·유적 탑·제단 같은 건물형 장식은 안에 들어갈 수 없게 속을 채워 짓는다.
//   (관문 아치·나무 다리·광장 천막처럼 원래 지나다니는 통로만 열어 둔다)

// 숲(2구역) 보초탑 — 7×7 기단 + 5×5 속 채운 중세 석탑 (석벽돌·심층암 · 총안 여장 · 화살창 · 가문비 지붕 · 영혼랜턴)
function rrpgBuildWatchtower(level, cx, cz) {
  var baseY = rrpgFootprintBaseY(cx, cz, 3)
  var dx, dz, x, z, gh, corner, edge, k, id, hh
  for (dx = -3; dx <= 3; dx++) {
    for (dz = -3; dz <= 3; dz++) {
      x = cx + dx; z = cz + dz
      gh = rrpgHeightAt(x, z)
      rrpgPlaceFoundation(level, x, z, gh, baseY, 'minecraft:stone_bricks')
      hh = rrpgHash2(x * 5 + 3, z * 7 - 1)
      // 기단 2칸 — 7×7 전체 조약돌·석벽돌 바닥 (계단식 기단)
      rrpgPlaceId(level, x, baseY + 1, z, (hh < 0.42) ? 'minecraft:mossy_stone_bricks' : 'minecraft:stone_bricks')
      rrpgPlaceId(level, x, baseY + 2, z, (hh > 0.72) ? 'minecraft:mossy_stone_bricks' : 'minecraft:cracked_stone_bricks')
      // 기단 위 가장자리 1칸 테두리 (3=석벽돌)
      if (Math.abs(dx) === 3 || Math.abs(dz) === 3) {
        rrpgPlaceId(level, x, baseY + 3, z, (Math.abs(dx) === 3 && Math.abs(dz) === 3) ? 'minecraft:chiseled_stone_bricks' : 'minecraft:stone_bricks')
        continue
      }
      // 탑신 5×5 (3~9) — 바깥 테두리만 세우고 속은 y=9 바닥까지 채운다
      corner = (Math.abs(dx) === 2 && Math.abs(dz) === 2)
      edge = (Math.abs(dx) === 2 || Math.abs(dz) === 2)
      if (edge) {
        for (k = 3; k <= 9; k++) {
          if (corner) id = (k === 9) ? 'minecraft:chiseled_deepslate' : ((k % 3 === 0) ? 'minecraft:deepslate_bricks' : 'minecraft:stone_bricks')
          else if (k === 6 && (dx === 0 || dz === 0)) id = 'minecraft:chiseled_deepslate'   // 화살창
          else if (k === 4 || k === 7) id = (hh < 0.55) ? 'minecraft:mossy_stone_bricks' : 'minecraft:deepslate_bricks'
          else id = ((k % 2 === 0) ? 'minecraft:deepslate_bricks' : 'minecraft:stone_bricks')
          rrpgPlaceId(level, x, baseY + k, z, id)
        }
      } else {
        for (k = 3; k <= 9; k++) rrpgPlaceId(level, x, baseY + k, z, 'minecraft:stone_bricks')
      }
    }
  }
  // 여장 10칸 — 5×5 바닥(나무 판) + 가장자리 돌 총안
  for (dx = -2; dx <= 2; dx++) {
    for (dz = -2; dz <= 2; dz++) {
      var isEdge = (Math.abs(dx) === 2 || Math.abs(dz) === 2)
      if (isEdge) {
        var cre = ((Math.abs(dx) === 2 && Math.abs(dz) === 2) || dx === 0 || dz === 0)
        rrpgPlaceId(level, cx + dx, baseY + 10, cz + dz, cre ? ((dx === 0 && dz === 0) ? 'minecraft:stone_bricks' : 'minecraft:chiseled_deepslate') : 'minecraft:stone_bricks')
      } else rrpgPlaceId(level, cx + dx, baseY + 10, cz + dz, 'minecraft:dark_oak_planks')
    }
  }
  // 지붕 — 가문비 목재 피라미드 + 영혼랜턴
  for (dx = -1; dx <= 1; dx++) {
    for (dz = -1; dz <= 1; dz++) rrpgPlaceId(level, cx + dx, baseY + 11, cz + dz, (Math.abs(dx) === 1 || Math.abs(dz) === 1) ? 'minecraft:spruce_planks' : 'minecraft:dark_oak_planks')
  }
  rrpgPlaceId(level, cx, baseY + 12, cz, 'minecraft:spruce_planks')
  rrpgPlaceId(level, cx, baseY + 13, cz, 'minecraft:spruce_planks')
  rrpgPlaceId(level, cx, baseY + 14, cz, 'minecraft:dark_oak_fence')
  rrpgPlaceId(level, cx, baseY + 15, cz, 'minecraft:soul_lantern')
}

// 늪지(4구역) 고대 폐허 탑 — 5×5 속 채운 부서진 심층암 탑 + 무너진 문 아치 (variant 0/1)
function rrpgBuildSwampRuin(level, cx, cz, variant) {
  var baseY = rrpgFootprintBaseY(cx, cz, 2)
  var dx, dz, x, z, gh, hh, topH, k, id
  for (dx = -2; dx <= 2; dx++) {
    for (dz = -2; dz <= 2; dz++) {
      x = cx + dx; z = cz + dz
      gh = rrpgHeightAt(x, z)
      rrpgPlaceFoundation(level, x, z, gh, baseY, 'minecraft:cobbled_deepslate')
      if (gh < 64) continue
      hh = rrpgHash2(x * 3 + 11, z * 5 - 7)
      var edge = (Math.abs(dx) === 2 || Math.abs(dz) === 2)
      if (edge) {
        // 바깥 테두리 — 부서진 낮은 성벽
        topH = 1 + Math.floor(hh * 2)
        if ((dx === 2 && dz === 2) || (dx === -2 && dz === -2)) topH = 0
      } else {
        topH = 2 + Math.floor(hh * 2)
        if (dx === 0 && dz === 0) topH = 7 + (variant % 2)
        if (variant === 1 && dx === -1 && dz === -1) topH = 5
      }
      for (k = 1; k <= topH; k++) {
        id = 'minecraft:deepslate_bricks'
        if (k === topH && hh < 0.45) id = 'minecraft:cracked_deepslate_bricks'
        else if (hh > 0.64) id = 'minecraft:mossy_cobblestone'
        else if (k % 2 === 0) id = 'minecraft:cracked_deepslate_bricks'
        rrpgPlaceId(level, x, baseY + k, z, id)
      }
    }
  }
  // 문 아치 — 남쪽(z+2) 가장자리 가운데를 지나가는 폐허 아치
  var ay = baseY + 1
  rrpgPlaceId(level, cx - 1, ay, cz + 2, 'minecraft:deepslate_bricks')
  rrpgPlaceId(level, cx - 1, ay + 1, cz + 2, 'minecraft:deepslate_bricks')
  rrpgPlaceId(level, cx + 1, ay, cz + 2, 'minecraft:mossy_cobblestone')
  rrpgPlaceId(level, cx + 1, ay + 1, cz + 2, 'minecraft:deepslate_bricks')
  rrpgPlaceId(level, cx, ay + 2, cz + 2, 'minecraft:cracked_deepslate_bricks')
  rrpgPlaceId(level, cx, baseY + 9 + (variant % 2), cz, 'minecraft:soul_lantern')
}

// 어두운 숲(3구역) 이끼 낀 고대 석조 유적 — 3×3 속 채운 탑 + 무너진 회랑 기둥·아치
function rrpgBuildDarkRuin(level, cx, cz) {
  var baseY = rrpgFootprintBaseY(cx, cz, 1)
  var dx, dz, x, z, gh, hh, topH, k, id
  for (dx = -1; dx <= 1; dx++) {
    for (dz = -1; dz <= 1; dz++) {
      x = cx + dx; z = cz + dz
      gh = rrpgHeightAt(x, z)
      rrpgPlaceFoundation(level, x, z, gh, baseY, 'minecraft:cobblestone')
      if (gh < 64) continue
      hh = rrpgHash2(x * 7 + 5, z * 3 - 13)
      topH = 3 + Math.floor(hh * 2)
      if (dx === 0 && dz === 0) topH = 6
      if (dx === 1 && dz === 1) topH = 2
      for (k = 1; k <= topH; k++) {
        id = 'minecraft:stone_bricks'
        if (k === topH) id = (hh < 0.6) ? 'minecraft:mossy_stone_bricks' : 'minecraft:cracked_stone_bricks'
        else if (k === 2 && hh > 0.4) id = 'minecraft:mossy_stone_bricks'
        rrpgPlaceId(level, x, baseY + k, z, id)
      }
    }
  }
  rrpgPlaceId(level, cx, baseY + 7, cz, 'minecraft:chiseled_stone_bricks')
  rrpgPlaceId(level, cx, baseY + 8, cz, 'minecraft:lantern')
  // 무너진 회랑 — 서쪽(-x) 기둥 2개 + 이어진 아치 잔해
  var colX = cx - 4, colZ = cz - 1
  var gh1 = rrpgHeightAt(colX, colZ), gh2 = rrpgHeightAt(colX, colZ + 4)
  if (gh1 >= 64) {
    rrpgPlaceFoundation(level, colX, colZ, gh1, gh1, 'minecraft:stone_bricks')
    for (k = 1; k <= 3; k++) rrpgPlaceId(level, colX, gh1 + k, colZ, k === 2 ? 'minecraft:mossy_stone_bricks' : 'minecraft:stone_bricks')
  }
  if (gh2 >= 64) {
    rrpgPlaceFoundation(level, colX, colZ + 4, gh2, gh2, 'minecraft:stone_bricks')
    for (k = 1; k <= 4; k++) rrpgPlaceId(level, colX, gh2 + k, colZ + 4, k === 3 ? 'minecraft:cracked_stone_bricks' : 'minecraft:stone_bricks')
    rrpgPlaceId(level, colX, gh2 + 5, colZ + 3, 'minecraft:stone_brick_slab[type=top]')
    rrpgPlaceId(level, colX, gh2 + 5, colZ + 2, 'minecraft:stone_brick_slab[type=top]')
  }
}

// 어두운 숲(3구역) 이끼 제단 — 7×7 3단 계단식 이끼 석재 제단 + 제단석·자수정·영혼랜턴 기둥
function rrpgBuildDarkAltar(level, cx, cz) {
  var baseY = rrpgFootprintBaseY(cx, cz, 3)
  var dx, dz, x, z, gh, m, hh, layer, k, id, i, px, pz, gh2
  for (dx = -3; dx <= 3; dx++) {
    for (dz = -3; dz <= 3; dz++) {
      x = cx + dx; z = cz + dz
      gh = rrpgHeightAt(x, z)
      rrpgPlaceFoundation(level, x, z, gh, baseY, 'minecraft:cobbled_deepslate')
      m = Math.max(Math.abs(dx), Math.abs(dz))
      hh = rrpgHash2(x + 17, z - 29)
      layer = 3 - m
      if (m === 3 && hh < 0.35) layer = 2
      for (k = 1; k <= layer; k++) {
        if (m === 3) id = (hh < 0.5) ? 'minecraft:mossy_cobblestone' : 'minecraft:cracked_deepslate_bricks'
        else if (m === 2) id = (k === layer) ? 'minecraft:mossy_stone_bricks' : 'minecraft:deepslate_bricks'
        else if (m === 1) id = 'minecraft:deepslate_bricks'
        else id = (k === layer) ? 'minecraft:chiseled_deepslate' : 'minecraft:deepslate_tiles'
        rrpgPlaceId(level, x, baseY + k, z, id)
      }
    }
  }
  // 제단 상석 — 심층암 타일 + 흑요석 + 자수정 + 영혼랜턴
  rrpgPlaceId(level, cx, baseY + 4, cz, 'minecraft:obsidian')
  rrpgPlaceId(level, cx, baseY + 5, cz, 'minecraft:chiseled_deepslate')
  rrpgPlaceId(level, cx, baseY + 6, cz, 'minecraft:soul_lantern')
  rrpgPlaceId(level, cx - 1, baseY + 4, cz, 'minecraft:amethyst_block')
  rrpgPlaceId(level, cx + 1, baseY + 4, cz, 'minecraft:amethyst_block')
  rrpgPlaceId(level, cx, baseY + 4, cz - 1, 'minecraft:amethyst_block')
  rrpgPlaceId(level, cx, baseY + 4, cz + 1, 'minecraft:amethyst_block')
  // 네 모서리 영혼랜턴 기둥 (제단에 기대 선 석주)
  var corners = [[-3, -3], [3, -3], [-3, 3], [3, 3]]
  for (i = 0; i < corners.length; i++) {
    px = cx + corners[i][0]; pz = cz + corners[i][1]
    gh2 = rrpgHeightAt(px, pz)
    rrpgPlaceFoundation(level, px, pz, gh2, baseY, 'minecraft:cobbled_deepslate')
    rrpgPlaceId(level, px, baseY + 4, pz, 'minecraft:deepslate_bricks')
    rrpgPlaceId(level, px, baseY + 5, pz, 'minecraft:chiseled_deepslate')
    rrpgPlaceId(level, px, baseY + 6, pz, 'minecraft:soul_lantern')
  }
}

// ── 초원(1구역) 아담한 정자 — 5×5 속 채운 외관 장식용 (들어갈 수 없음) ──
function rrpgBuildMeadowGazebo(level, cx, cz) {
  var baseY = rrpgFootprintBaseY(cx, cz, 2)
  var dx, dz, x, z, gh, corner, edge, k
  for (dx = -2; dx <= 2; dx++) {
    for (dz = -2; dz <= 2; dz++) {
      x = cx + dx; z = cz + dz
      gh = rrpgHeightAt(x, z)
      rrpgPlaceFoundation(level, x, z, gh, baseY, 'minecraft:stone_bricks')
      corner = (Math.abs(dx) === 2 && Math.abs(dz) === 2)
      edge = (Math.abs(dx) === 2 || Math.abs(dz) === 2)
      rrpgPlaceId(level, x, baseY + 1, z, corner ? 'minecraft:stone_bricks' : (edge ? 'minecraft:polished_andesite' : 'minecraft:oak_planks'))
      rrpgPlaceId(level, x, baseY + 2, z, corner ? 'minecraft:stripped_oak_log' : (edge ? 'minecraft:oak_planks' : 'minecraft:oak_planks'))
      rrpgPlaceId(level, x, baseY + 3, z, corner ? 'minecraft:stripped_oak_log' : 'minecraft:oak_planks')
    }
  }
  // 처마 — 가문비 목재 계단 + 참나무 지붕 2단
  for (dx = -3; dx <= 3; dx++) {
    for (dz = -3; dz <= 3; dz++) {
      if (Math.abs(dx) === 3 && Math.abs(dz) === 3) continue
      if (Math.abs(dx) === 3 || Math.abs(dz) === 3) {
        rrpgPlaceId(level, cx + dx, baseY + 4, cz + dz, 'minecraft:spruce_planks')
        continue
      }
      rrpgPlaceId(level, cx + dx, baseY + 4, cz + dz, (Math.abs(dx) === 2 || Math.abs(dz) === 2) ? 'minecraft:spruce_planks' : 'minecraft:oak_planks')
    }
  }
  for (dx = -2; dx <= 2; dx++) {
    for (dz = -2; dz <= 2; dz++) {
      if (Math.abs(dx) === 2 || Math.abs(dz) === 2) rrpgPlaceId(level, cx + dx, baseY + 5, cz + dz, 'minecraft:spruce_stairs[facing=' + (dz < 0 ? 'south' : (dz > 0 ? 'north' : (dx < 0 ? 'east' : 'west'))) + ']')
    }
  }
  for (dx = -1; dx <= 1; dx++) {
    for (dz = -1; dz <= 1; dz++) rrpgPlaceId(level, cx + dx, baseY + 5, cz + dz, 'minecraft:spruce_planks')
  }
  for (dx = -1; dx <= 1; dx++) {
    for (dz = -1; dz <= 1; dz++) rrpgPlaceId(level, cx + dx, baseY + 6, cz + dz, 'minecraft:spruce_planks')
  }
  rrpgPlaceId(level, cx, baseY + 7, cz, 'minecraft:dark_oak_fence')
  rrpgPlaceId(level, cx, baseY + 8, cz, 'minecraft:lantern')
  // 처마 밑 매달린 랜턴 4곳
  rrpgPlaceId(level, cx - 3, baseY + 3, cz, 'minecraft:lantern[hanging=true]')
  rrpgPlaceId(level, cx + 3, baseY + 3, cz, 'minecraft:lantern[hanging=true]')
  rrpgPlaceId(level, cx, baseY + 3, cz - 3, 'minecraft:lantern[hanging=true]')
  rrpgPlaceId(level, cx, baseY + 3, cz + 3, 'minecraft:lantern[hanging=true]')
  rrpgReserve(cx, cz, 4.5)
}

// ── 초원(1구역) 중세 풍차 — 5×5 기단 + 3×3 목조 탑신 + 가문비 원추 지붕 + 네 날개 ──
function rrpgBuildMeadowWindmill(level, cx, cz) {
  var baseY = rrpgFootprintBaseY(cx, cz, 2)
  var dx, dz, x, z, gh, k, id, wy, wz, blade, cloth, hh
  for (dx = -2; dx <= 2; dx++) {
    for (dz = -2; dz <= 2; dz++) {
      x = cx + dx; z = cz + dz
      gh = rrpgHeightAt(x, z)
      rrpgPlaceFoundation(level, x, z, gh, baseY, 'minecraft:cobblestone')
      hh = rrpgHash2(x * 3 + 7, z * 5 - 11)
      var edge = (Math.abs(dx) === 2 || Math.abs(dz) === 2)
      // 기단 3칸 — 조약돌·석벽돌
      for (k = 1; k <= 3; k++) {
        if (k === 1) id = (hh < 0.4) ? 'minecraft:mossy_cobblestone' : 'minecraft:cobblestone'
        else if (k === 2) id = 'minecraft:stone_bricks'
        else id = edge ? 'minecraft:stone_bricks' : 'minecraft:chiseled_stone_bricks'
        rrpgPlaceId(level, x, baseY + k, z, id)
      }
      if (edge) continue
      // 탑신 3×3 (4~10) — 목조 골격(모서리 통나무) + 참나무 판벽
      var corner = (dx !== 0 && dz !== 0)
      for (k = 4; k <= 10; k++) {
        if (corner) id = 'minecraft:stripped_oak_log'
        else if (k === 7) id = 'minecraft:chiseled_stone_bricks'
        else if (k === 10) id = 'minecraft:dark_oak_planks'
        else id = (k % 2 === 0) ? 'minecraft:oak_planks' : 'minecraft:stripped_oak_log'
        rrpgPlaceId(level, x, baseY + k, z, id)
      }
    }
  }
  // 원추 지붕 — 가문비 목재 3×3 → 3×3 처마 → 1×1 꼭대기
  for (dx = -2; dx <= 2; dx++) {
    for (dz = -2; dz <= 2; dz++) {
      if (Math.abs(dx) === 2 && Math.abs(dz) === 2) continue
      if (Math.abs(dx) === 2 || Math.abs(dz) === 2) {
        rrpgPlaceId(level, cx + dx, baseY + 11, cz + dz, 'minecraft:spruce_stairs[facing=' + (dz < 0 ? 'south' : (dz > 0 ? 'north' : (dx < 0 ? 'east' : 'west'))) + ']')
      } else rrpgPlaceId(level, cx + dx, baseY + 11, cz + dz, 'minecraft:spruce_planks')
    }
  }
  for (dx = -1; dx <= 1; dx++) {
    for (dz = -1; dz <= 1; dz++) {
      if (Math.abs(dx) === 1 && Math.abs(dz) === 1) continue
      rrpgPlaceId(level, cx + dx, baseY + 12, cz + dz, 'minecraft:spruce_planks')
    }
  }
  for (dx = -1; dx <= 1; dx++) {
    for (dz = -1; dz <= 1; dz++) rrpgPlaceId(level, cx + dx, baseY + 13, cz + dz, 'minecraft:spruce_planks')
  }
  rrpgPlaceId(level, cx, baseY + 14, cz, 'minecraft:dark_oak_fence')
  rrpgPlaceId(level, cx, baseY + 15, cz, 'minecraft:lantern')
  // 네 날개 — 남쪽(z+) 바깥 축에 교차한 6칸 블레이드 (참나무 판자 + 흰 양털 돛)
  wy = baseY + 8
  wz = cz + 2
  blade = 'minecraft:oak_planks'
  cloth = 'minecraft:white_wool'
  rrpgPlaceId(level, cx, wy, cz + 1, 'minecraft:dark_oak_planks')
  rrpgPlaceId(level, cx, wy, wz, 'minecraft:dark_oak_planks')
  rrpgPlaceId(level, cx, wy + 1, wz, 'minecraft:dark_oak_planks')
  for (k = -6; k <= 6; k++) {
    if (k === 0) continue
    rrpgPlaceId(level, cx, wy + k, wz, blade)
    if (Math.abs(k) >= 2 && Math.abs(k) <= 5) rrpgPlaceId(level, cx + 1, wy + k, wz, cloth)
    rrpgPlaceId(level, cx + k, wy, wz, blade)
    if (Math.abs(k) >= 2 && Math.abs(k) <= 5) rrpgPlaceId(level, cx + k, wy + 1, wz, cloth)
  }
  rrpgReserve(cx, cz, 5.5)
}

// ── 거대 버섯 (늪지 4구역 장식) ───────────────────────────────
function rrpgGiantMushroom(level, x, z, capId, stemId, stemH) {
  var h = rrpgHeightAt(x, z)
  if (h < 64) return false
  var topY = h + rrpgGiantTrunkH(stemH, 8)
  var y, dx, dz, d2, i
  for (y = h + 1; y <= topY; y++) rrpgPlaceId(level, x, y, z, stemId)
  for (dx = -3; dx <= 3; dx++) {
    for (dz = -3; dz <= 3; dz++) {
      d2 = dx * dx + dz * dz
      if (d2 > 10 || (dx === 0 && dz === 0)) continue
      rrpgPlaceId(level, x + dx, topY, z + dz, capId)
      if (d2 <= 5) rrpgPlaceId(level, x + dx, topY - 1, z + dz, capId)
    }
  }
  rrpgPlaceId(level, x, topY + 1, z, capId)
  var ds = [[-1, 0], [1, 0], [0, -1], [0, 1]]
  for (i = 0; i < ds.length; i++) rrpgPlaceId(level, x + ds[i][0], topY + 1, z + ds[i][1], capId)
  return true
}

// ── 보스 텔포진 (늪지 4구역 · 작은 원형 마법진 반경 4.5) ─────────
function rrpgBossPadIdAt(r) {
  if (r < 0.9) return 'minecraft:glowstone'
  if (r < 1.8) return 'minecraft:amethyst_block'
  if (r < 2.9) return 'minecraft:obsidian'
  if (r < 4.0) return 'minecraft:deepslate_tiles'
  if (r < 4.7) return 'minecraft:crying_obsidian'
  return 'minecraft:deepslate_tiles'
}
function rrpgTaskBossPad(level) {
  // 2026-12-29 형락님 " 군주 지우고" — 늪지 균사체 포자 군주 입구 포탈/제단(500,38) 건설 비활성화.
  //   기존 월드에 남은 블록은 RRPG_OldIslandCleanup_Server_v1.js (rrpg_cleanup_old_i2i3_v1 · /RRPG구섬정리) 가 정리한다.
  return
  /* DISABLED_2026-12-29
  var w = RRPG_W
  var bp = w.STARTER.bossPad
  if (!bp) return
  var cx = bp.x, cz = bp.z, R = bp.r || 4.5
  if (!rrpgRoadClearFor(cx, cz, R + 1.5)) return   // v14 도로 위 건축물 0 — 보스 제단은 도로 밖에만
  var baseY = rrpgFootprintBaseY(cx, cz, Math.ceil(R))
  var dx, dz, r, x, z, gh, id, ang, sector, sectorAng, sx, sz, i, px, pz, ph
  for (dx = -6; dx <= 6; dx++) {
    for (dz = -6; dz <= 6; dz++) {
      r = Math.sqrt(dx * dx + dz * dz)
      if (r > R + 0.7) continue
      x = cx + dx; z = cz + dz
      gh = rrpgHeightAt(x, z)
      rrpgPlaceFoundation(level, x, z, gh, baseY, 'minecraft:cobbled_deepslate')
      id = rrpgBossPadIdAt(r)
      if (r >= 2.9 && r < 4.0) {
        ang = Math.atan2(dz, dx)
        sector = Math.round(ang / (Math.PI / 4))
        sectorAng = sector * (Math.PI / 4)
        sx = dx - Math.cos(sectorAng) * 3.45
        sz = dz - Math.sin(sectorAng) * 3.45
        if (sx * sx + sz * sz < 0.55) id = (sector % 2 === 0) ? 'minecraft:amethyst_block' : 'minecraft:glowstone'
      }
      if (r >= 1.8 && r < 2.9) {
        if ((dx === 0 || dz === 0) && Math.abs(dx) + Math.abs(dz) === 2) id = 'minecraft:crying_obsidian'
      }
      rrpgPlaceId(level, x, baseY, z, id)
    }
  }
  // 주변 어둑한 제단 장식 — 바깥 대각선 4곳 작은 영혼랜턴 기둥(1×1 · 진입·전투 방해 없음)
  var ped = [[-4, 4], [4, 4], [-4, -4], [4, -4]]
  for (i = 0; i < ped.length; i++) {
    px = cx + ped[i][0]; pz = cz + ped[i][1]
    ph = rrpgHeightAt(px, pz)
    rrpgPlaceFoundation(level, px, pz, ph, baseY, 'minecraft:cobbled_deepslate')
    rrpgPlaceId(level, px, baseY + 1, pz, 'minecraft:chiseled_deepslate')
    rrpgPlaceId(level, px, baseY + 2, pz, 'minecraft:soul_lantern')
    rrpgReserve(px, pz, 1.5)
  }
  rrpgReserve(cx, cz, Math.ceil(R) + 1.5)
  */
}

// ── 나무 다리 (모든 도로의 물 건너는 구간 자동) ───────────────────
//   2026-12-27 — 확장된 도로 반폭(rd.half = 기본 반폭 + 3)을 그대로 따라가고,
//   다리 상판 높이는 도로 프로필 높이(starterRoadYAt)에 맞춘다(물 위에 언덕길이 그대로 이어짐).
//   상판은 단일 색(spruce_planks) + 가장자리 oak_planks 연석 + 울타리, 물에서는 바닥까지 기둥(oak_log).
function rrpgRoadDeckY(px, pz) {
  var y = (RRPG_W && RRPG_W.starterRoadYAt) ? RRPG_W.starterRoadYAt(px, pz) : 64
  if (y < 64) y = 64
  if (y > 92) y = 92
  return y
}
function rrpgBuildRoadBridges(level) {
  var w = RRPG_W
  var roads = w.STARTER.roads
  var placed = 0
  var name, rd, samples, i, k, q, j, u, si, lastP
  var ax, az, bx, bz, ddx, ddz, len, n, t, s, span, dy, yy, wl
  var a, b, cells, s0, s1, segN, tt, cxs, czs, ww, steps, off, px, pz, key, h, edge, deck
  for (name in roads) {
    rd = roads[name]
    if (!rd || !rd.pts || rd.pts.length < 2) continue
    var half = (typeof rd.half === 'number') ? rd.half : (rd.base + ((w.ROAD_HALF_EXTRA) || 0))
    samples = []
    for (i = 0; i < rd.pts.length - 1; i++) {
      ax = rd.pts[i][0]; az = rd.pts[i][1]; bx = rd.pts[i + 1][0]; bz = rd.pts[i + 1][1]
      ddx = bx - ax; ddz = bz - az
      len = Math.sqrt(ddx * ddx + ddz * ddz)
      if (len < 0.001) continue
      n = Math.max(1, Math.round(len))
      for (k = 0; k < n; k++) {
        t = k / n
        samples.push({ x: ax + ddx * t, z: az + ddz * t, nx: -ddz / len, nz: ddx / len, wet: false })
      }
    }
    lastP = rd.pts[rd.pts.length - 1]
    samples.push({ x: lastP[0], z: lastP[1], nx: 0, nz: 0, wet: false })
    var spanW = half + 0.9
    for (i = 0; i < samples.length; i++) {
      s = samples[i]
      if (rrpgWaterYAt(Math.round(s.x), Math.round(s.z)) >= 0) { s.wet = true; continue }
      // 폭 전체(±span)를 쓸어봐 사선으로 걸리는 개울도 빠짐 없이 다리로 덮는다
      for (q = -spanW; q <= spanW + 0.001; q += spanW / 4) {
        if (rrpgWaterYAt(Math.round(s.x + s.nx * q), Math.round(s.z + s.nz * q)) >= 0) { s.wet = true; break }
      }
    }
    var spans = []
    var cur = null
    for (i = 0; i < samples.length; i++) {
      if (samples[i].wet) { if (!cur) cur = { a: i, b: i }; else cur.b = i }
      else if (cur) { spans.push(cur); cur = null }
    }
    if (cur) spans.push(cur)
    for (si = 0; si < spans.length; si++) {
      a = Math.max(0, spans[si].a - 2); b = Math.min(samples.length - 1, spans[si].b + 2)
      cells = {}
      for (i = a; i <= b; i++) {
        s0 = samples[i]
        s1 = samples[Math.min(samples.length - 1, i + 1)]
        segN = Math.max(1, Math.round(Math.sqrt((s1.x - s0.x) * (s1.x - s0.x) + (s1.z - s0.z) * (s1.z - s0.z)) * 4))
        for (u = 0; u < segN; u++) {
          tt = u / segN
          cxs = s0.x + (s1.x - s0.x) * tt; czs = s0.z + (s1.z - s0.z) * tt
          ww = half + 0.35
          // 상판 높이 — 도로 프로필(교량이 아닌 일반 구간)이거나 수면보다 최소 1칸 위
          dy = rrpgRoadDeckY(Math.round(cxs), Math.round(czs))
          wl = rrpgWaterYAt(Math.round(cxs), Math.round(czs))
          if (wl >= 0 && dy < wl + 1) dy = wl + 1
          steps = Math.ceil(ww / 0.25)
          for (j = -steps; j <= steps; j++) {
            off = j * 0.25
            if (off > ww || off < -ww) continue
            px = Math.round(cxs + s0.nx * off); pz = Math.round(czs + s0.nz * off)
            key = px + ',' + pz
            if (cells[key] !== undefined) continue
            cells[key] = 1
            if (rrpgWaterYAt(px, pz) < 0 && rrpgHeightAt(px, pz) >= dy) continue   // v14: 개울 둑이 상판보다 낮은 칸도 상판으로 덮는다
            edge = (Math.abs(off) > ww - 0.8)
            deck = edge ? 'minecraft:oak_planks' : 'minecraft:spruce_planks'
            rrpgPlaceId(level, px, dy, pz, deck)
            placed++
            if (edge) rrpgPlaceId(level, px, dy + 1, pz, 'minecraft:oak_fence')
          }
        }
      }
      // 기둥 — 물 밑 64 에서 상판 바로 아래까지
      var nSup = Math.max(2, Math.round((b - a + 1) / 9))
      for (var sIdx = 0; sIdx < nSup; sIdx++) {
        var idx = a + Math.round((b - a) * sIdx / Math.max(1, nSup - 1))
        var sp = samples[Math.max(0, Math.min(samples.length - 1, idx))]
        for (var side = -1; side <= 1; side += 2) {
          var sx = Math.round(sp.x + sp.nx * (half - 0.5) * side)
          var sz = Math.round(sp.z + sp.nz * (half - 0.5) * side)
          if (rrpgWaterYAt(sx, sz) >= 0) {
            dy = rrpgRoadDeckY(sx, sz)
            wl = rrpgWaterYAt(sx, sz)
            if (wl >= 0 && dy < wl + 1) dy = wl + 1
            for (yy = rrpgHeightAt(sx, sz); yy < dy; yy++) rrpgPlaceId(level, sx, yy, sz, 'minecraft:oak_log')
          }
        }
      }
    }
  }
  return placed
}

// ── 협곡 다리 3곳 (v13) — ② 거목 협곡 석조 아치교 · ③ 바위 협곡 석조 아치교 · ④ 남동 협곡 목재 다리 ──
//   상판은 도로 폭 그대로(road.half + 0.35) · 가장자리 연석 + 난간 · 아래는 지면에서 솟는 아치 홍예 + 양끝 교대.
function rrpgRoadArcPoints(road, cx, cz, sLo, sHi) {
  var pts = road.pts
  var kc = 0, bd = 1e18, i
  for (i = 0; i < pts.length; i++) {
    var dx = pts[i][0] - cx, dz = pts[i][1] - cz
    var d = dx * dx + dz * dz
    if (d < bd) { bd = d; kc = i }
  }
  // 중심점에서 양방향 누적 거리(부호) — pts 순서 방향이 + 방향
  var arc = []
  var acc = 0
  arc[kc] = 0
  for (i = kc + 1; i < pts.length; i++) { acc += Math.sqrt(Math.pow(pts[i][0] - pts[i - 1][0], 2) + Math.pow(pts[i][1] - pts[i - 1][1], 2)); arc[i] = acc }
  acc = 0
  for (i = kc - 1; i >= 0; i--) { acc -= Math.sqrt(Math.pow(pts[i + 1][0] - pts[i][0], 2) + Math.pow(pts[i + 1][1] - pts[i][1], 2)); arc[i] = acc }
  var out = []
  for (i = 0; i < pts.length - 1; i++) {
    var a0 = arc[i], a1 = arc[i + 1]
    var ax = pts[i][0], az = pts[i][1], bx = pts[i + 1][0], bz = pts[i + 1][1]
    var len = Math.sqrt(Math.pow(bx - ax, 2) + Math.pow(bz - az, 2))
    if (len < 0.001) continue
    var segLo = Math.min(a0, a1), segHi = Math.max(a0, a1)
    if (segHi < sLo || segLo > sHi) continue
    var n = Math.max(1, Math.round(len / 0.5))
    for (var k = 0; k < n; k++) {
      var t = k / n
      var sv = a0 + (a1 - a0) * t
      if (sv < sLo || sv > sHi) continue
      out.push({ x: ax + (bx - ax) * t, z: az + (bz - az) * t, nx: -(bz - az) / len, nz: (bx - ax) / len, s: sv })
    }
  }
  return out
}
function rrpgTaskGorgeBridges(level) {
  var w = RRPG_W
  var bs = w.STARTER.bridges || []
  var bi, i, j
  for (bi = 0; bi < bs.length; bi++) {
    var b = bs[bi]
    var rd = w.STARTER.roads[b.road]
    if (!rd || !rd.pts) continue
    var deckY = Math.round(b.y)
    var half = (typeof rd.half === 'number') ? rd.half : (rd.base + 3)
    var ww = half + 0.35
    var wood = (b.style === 'wood')
    var deckId = wood ? 'minecraft:spruce_planks' : 'minecraft:stone_bricks'
    var edgeId = wood ? 'minecraft:oak_planks' : 'minecraft:polished_andesite'
    var railId = wood ? 'minecraft:oak_fence' : 'minecraft:stone_brick_wall'
    var pierId = wood ? 'minecraft:dark_oak_log' : 'minecraft:stone_bricks'
    var samples = rrpgRoadArcPoints(rd, b.x, b.z, b.s0 - 0.2, b.s1 + 0.2)
    var cells = {}
    var sMid = (b.s0 + b.s1) * 0.5
    var halfSpan = Math.max(1, (b.s1 - b.s0) * 0.5)
    for (i = 0; i < samples.length; i++) {
      var sp = samples[i]
      var u = (sp.s - sMid) / halfSpan
      if (u < -1) u = -1
      if (u > 1) u = 1
      var steps = Math.ceil(ww / 0.25)
      for (j = -steps; j <= steps; j++) {
        var off = j * 0.25
        if (off > ww || off < -ww) continue
        var px = Math.round(sp.x + sp.nx * off)
        var pz = Math.round(sp.z + sp.nz * off)
        var key = px + ',' + pz
        if (cells[key] !== undefined) continue
        cells[key] = 1
        var edge = (Math.abs(off) > ww - 0.8)
        // v14: 다리 끝이 언덕(림)에 닿는 칸 — 상판 위로 솟은 흙·암반을 덮어내 통행로를 비운다(절개지)
        var gh = rrpgHeightAt(px, pz)
        if (gh > deckY) {
          for (var cyc = deckY + 1; cyc <= gh + 1; cyc++) rrpgPlaceId(level, px, cyc, pz, 'minecraft:air')
        }
        rrpgPlaceId(level, px, deckY, pz, edge ? edgeId : deckId)
        if (edge) rrpgPlaceId(level, px, deckY + 1, pz, railId)
        // 아치 홍예 — 아래 곡선에서 지면까지. 양끝(u=±1)은 지면까지 꽉 찬 교대, 중앙은 아치 구멍.
        if (gh < deckY - 1) {
          var H = deckY - 1 - gh
          var Harch = H - 2
          if (Harch > 8) Harch = 8
          if (Harch < 1) Harch = 1
          var under = gh + Harch * (1 - u * u)
          var fillFrom = Math.round(under) + 1
          if (fillFrom < gh + 1) fillFrom = gh + 1
          for (var y = fillFrom; y <= deckY - 1; y++) rrpgPlaceId(level, px, y, pz, pierId)
        }
      }
    }
    // 교량 양끝 홍예 끝 랜턴 기둥 2곳 (석조만)
    if (!wood) {
      var e0 = samples[0], e1 = samples[samples.length - 1]
      var ends = [e0, e1]
      for (i = 0; i < ends.length; i++) {
        if (!ends[i]) continue
        for (var sd = -1; sd <= 1; sd += 2) {
          var lx = Math.round(ends[i].x + ends[i].nx * (half + 0.0) * sd)
          var lz = Math.round(ends[i].z + ends[i].nz * (half + 0.0) * sd)
          rrpgPlaceId(level, lx, deckY + 1, lz, 'minecraft:stone_bricks')
          rrpgPlaceId(level, lx, deckY + 2, lz, 'minecraft:lantern')
        }
      }
    }
  }
  return bs.length
}

// ══════════════════════════════════════════════════════════════
// 6) 분할 생성기 — 스테이지별로 나눠 ServerEvents.tick 에서 조금씩 짓는다
// ══════════════════════════════════════════════════════════════
function rrpgClearOldCoreCmds() {
  var cmds = []
  for (var z = -100; z <= 100; z += 2) {
    cmds.push('fill -100 40 ' + z + ' 100 95 ' + (z + 1) + ' minecraft:air')
  }
  return cmds
}

// v4(반경 300 + 부속 섬) 옛 섬 영역 비우기 — x -360..372 (6밴드) · y 38..96 · z -325..355 (4줄) = 30,680블록 ≤ 32,768
function rrpgLegacyV4ClearCmds() {
  var cmds = []
  var xs = [-360, -230, -100, 30, 160, 290]
  var xe = [-231, -101, 29, 159, 289, 372]
  for (var xi = 0; xi < xs.length; xi++) {
    for (var z = -325; z <= 355; z += 4) {
      var z1 = Math.min(355, z + 3)
      cmds.push('fill ' + xs[xi] + ' 38 ' + z + ' ' + xe[xi] + ' 96 ' + z1 + ' minecraft:air')
    }
  }
  return cmds
}

function rrpgFullClearCmds() {
  // 1섬 본섬(±640) 전용 — x -640..639 (160칸 × 8밴드) · y 38..100 (63) · z -640..640 (3줄) = 30,240블록 ≤ 32,768 · 3,416개
  //   2026-12-29 형락님 "안전구역따로해줘": 안전구역 섬(-1000,540)과 옛 안전구역 자리(-520,420 · legacySpots)는
  //   비우지 않는다 — 옛 자리 원형은 본섬 사각 범위 안에 걸치므로 fill 밴드를 그 원만큼 잘라 제외한다.
  var cmds = []
  var xs = [-640, -480, -320, -160, 0, 160, 320, 480]
  var xe = [-481, -321, -161, -1, 159, 319, 479, 639]
  var spots = RRPG_SAFE_ISLAND.legacySpots || []
  for (var xi = 0; xi < xs.length; xi++) {
    for (var z = -640; z <= 640; z += 3) {
      var z1 = Math.min(640, z + 2)
      var segs = [[xs[xi], xe[xi]]]
      for (var si = 0; si < spots.length; si++) {
        var sp = spots[si]
        var sr = sp.r || 46
        // 밴드(z..z1) 안에서 원 중심에 가장 가까운 z 행 기준 — 원 안의 어떤 블록도 남기지 않고 제외한다
        var mdz = 0
        if (sp.z < z) mdz = z - sp.z
        else if (sp.z > z1) mdz = sp.z - z1
        if (mdz >= sr) continue
        var half = Math.ceil(Math.sqrt(sr * sr - mdz * mdz))
        if (half <= 0) continue
        var hx0 = Math.floor(sp.x - half), hx1 = Math.ceil(sp.x + half)
        var next = []
        for (var q = 0; q < segs.length; q++) {
          var sa = segs[q][0], sb = segs[q][1]
          if (hx1 < sa || hx0 > sb) { next.push([sa, sb]); continue }
          if (hx0 > sa) next.push([sa, hx0 - 1])
          if (hx1 < sb) next.push([hx1 + 1, sb])
        }
        segs = next
      }
      for (var gi = 0; gi < segs.length; gi++) {
        if (segs[gi][0] > segs[gi][1]) continue
        cmds.push('fill ' + segs[gi][0] + ' 38 ' + z + ' ' + segs[gi][1] + ' 100 ' + z1 + ' minecraft:air')
      }
    }
  }
  return cmds
}

// 안전구역 섬 영역 비우기 — fill 한도 32,768블록 이하로 쪼갠 원형 밴드
function rrpgSafeCircleClearCmds(cx, cz, R) {
  var cmds = []
  for (var z = Math.floor(cz - R); z <= Math.ceil(cz + R); z += 3) {
    var z1 = Math.min(Math.ceil(cz + R), z + 2)
    var mz = Math.max(Math.abs(z - cz), Math.abs(z1 - cz))
    if (mz >= R) continue
    var half = Math.floor(Math.sqrt(R * R - mz * mz))
    if (half <= 0) continue
    cmds.push('fill ' + Math.floor(cx - half) + ' 38 ' + z + ' ' + Math.ceil(cx + half) + ' 100 ' + z1 + ' minecraft:air')
  }
  return cmds
}
// 안전구역 섬(모험가 마을) 영역 비우기 명령 — 새 자리(외해) + v8까지 쓰던 옛 자리(-520,420)
//   · 옛 자리는 반경 46 원형으로 새 본섬 해안(최소 59블록 밖)을 건드리지 않는다
function rrpgSafeIslandClearCmds() {
  var cmds = []
  var spots = []
  spots.push({ x: RRPG_VILLAGE_X, z: RRPG_VILLAGE_Z, r: RRPG_SAFE_SCAN + 4 })
  var old = RRPG_SAFE_ISLAND.legacySpots || []
  for (var i = 0; i < old.length; i++) spots.push({ x: old[i].x, z: old[i].z, r: old[i].r || 46 })
  for (var s = 0; s < spots.length; s++) {
    var more = rrpgSafeCircleClearCmds(spots[s].x, spots[s].z, spots[s].r)
    for (var k = 0; k < more.length; k++) cmds.push(more[k])
  }
  return cmds
}

function rrpgForceloadAll(server, add) {
  // 1섬 본섬(±640 → 청크 -40..40 = 81×81)만 잠근다 — 안전구역 섬(-1000,540)은 rrpgForceloadSafeOnly 전용.
  //   · 옛 안전구역 자리(-520,420 · legacySpots) 청크는 본섬 범위 안에 걸치므로 청크 줄에서 그 구간만 잘라 제외한다.
  //   · 한 줄(최대 81청크 ≤ 256청크 한도)씩 forceload — 청크 좌표는 블록 경계로 환산.
  var tag = add ? 'add' : 'remove'
  var C0 = -40, C1 = 40
  var spots = RRPG_SAFE_ISLAND.legacySpots || []
  var holes = []
  for (var s = 0; s < spots.length; s++) {
    var sr = (spots[s].r || 46) + 2
    holes.push({
      cx0: Math.floor((spots[s].x - sr) / 16), cx1: Math.floor((spots[s].x + sr) / 16),
      cz0: Math.floor((spots[s].z - sr) / 16), cz1: Math.floor((spots[s].z + sr) / 16)
    })
  }
  for (var cz = C0; cz <= C1; cz++) {
    var segs = [[C0, C1]]
    for (var h = 0; h < holes.length; h++) {
      var ho = holes[h]
      if (cz < ho.cz0 || cz > ho.cz1) continue
      var next = []
      for (var q = 0; q < segs.length; q++) {
        var a = segs[q][0], b = segs[q][1]
        if (ho.cx1 < a || ho.cx0 > b) { next.push([a, b]); continue }
        if (ho.cx0 > a) next.push([a, ho.cx0 - 1])
        if (ho.cx1 < b) next.push([ho.cx1 + 1, b])
      }
      segs = next
    }
    for (var g = 0; g < segs.length; g++) {
      if (segs[g][0] > segs[g][1]) continue
      rrpgCmd(server, 'forceload ' + tag + ' ' + (segs[g][0] * 16) + ' ' + (cz * 16) + ' ' + (segs[g][1] * 16 + 15) + ' ' + (cz * 16 + 15))
    }
  }
}

// 사각 블록 범위를 청크 경계로 맞춰 forceload (한 명령 256청크 한도 → 초과하면 나눠서)
function rrpgForceloadBox(server, add, x0, z0, x1, z1) {
  var tag = add ? 'add' : 'remove'
  var cx0 = Math.floor(x0 / 16), cx1 = Math.floor(x1 / 16)
  var cz0 = Math.floor(z0 / 16), cz1 = Math.floor(z1 / 16)
  var maxSide = 15
  for (var cx = cx0; cx <= cx1; cx += maxSide) {
    var cxe = Math.min(cx1, cx + maxSide - 1)
    for (var cz = cz0; cz <= cz1; cz += maxSide) {
      var cze = Math.min(cz1, cz + maxSide - 1)
      rrpgCmd(server, 'forceload ' + tag + ' ' + (cx * 16) + ' ' + (cz * 16) + ' ' + (cxe * 16 + 15) + ' ' + (cze * 16 + 15))
    }
  }
}

// v8 → v9 안전구역 섬 재배치용 forceload — 옛 자리(본섬 남서 바다) + 새 자리(외해)만 잠근다
//   · 본섬 영역(±640 · 30밴드)은 건드리지 않는다 — v8 본섬 지형은 그대로 둔다
function rrpgForceloadSafeOnly(server, add) {
  rrpgForceloadBox(server, add, RRPG_VILLAGE_X - RRPG_SAFE_SCAN - 8, RRPG_VILLAGE_Z - RRPG_SAFE_SCAN - 8,
    RRPG_VILLAGE_X + RRPG_SAFE_SCAN + 8, RRPG_VILLAGE_Z + RRPG_SAFE_SCAN + 8)
  var old = RRPG_SAFE_ISLAND.legacySpots || []
  for (var i = 0; i < old.length; i++) {
    var r = (old[i].r || 46) + 2
    rrpgForceloadBox(server, add, old[i].x - r, old[i].z - r, old[i].x + r, old[i].z + r)
  }
}

function rrpgBuildColumn(level, starter, x, z) {
  var w = RRPG_W
  var h = rrpgHeightAt(x, z)
  var zone = rrpgZoneOf(x, z)
  if (RRPG_COL.x !== x || RRPG_COL.z !== z) {
    RRPG_COL.x = x; RRPG_COL.z = z
    RRPG_COL.sr = w.shapeRadius(starter, x, z)
    RRPG_COL.zone = -1
  }
  RRPG_COL.h = h
  RRPG_COL.zone = zone
  var surf = rrpgSurfaceId(x, z, h)
  var cd = (w.starterCoastDist ? w.starterCoastDist(x, z) : 15)
  var inv = cd / 15
  if (inv > 1) inv = 1
  if (inv < 0) inv = 0
  var wl = rrpgWaterYAt(x, z)
  if (wl >= 0) {
    // 물밑 칸 — 수면 wl, 바닥 h(수면-1 또는 개울 지면-2)
    rrpgPlaceId(level, x, h, z, surf)
    rrpgPlaceId(level, x, h - 1, z, rrpgSoilId(surf))
    if (h - 2 >= 40) rrpgPlaceId(level, x, h - 2, z, 'minecraft:stone')
    for (var wy = h + 1; wy <= wl; wy++) rrpgPlaceId(level, x, wy, z, 'minecraft:water')
    return
  }
  if (h < 64) {
    rrpgPlaceId(level, x, h, z, surf)
    if (h === 62) rrpgPlaceId(level, x, 63, z, 'minecraft:water')
    rrpgPlaceId(level, x, h - 1, z, rrpgSoilId(surf))
    rrpgPlaceId(level, x, h - 2, z, 'minecraft:stone')
    return
  }
  rrpgPlaceId(level, x, h, z, surf)
  var soil = rrpgSoilId(surf)
  rrpgPlaceId(level, x, h - 1, z, soil)
  if (h - 2 >= 40) rrpgPlaceId(level, x, h - 2, z, soil)
  var thick = 2.4 + 3.0 * Math.pow(1 - inv, 1.2)
    + 0.9 * Math.sin(x * 0.19 + z * 0.07) * Math.cos(z * 0.16 - 0.5)
    + 0.5 * Math.sin(x * 0.41 + 0.3)
  var spike = Math.sin(x * 0.53 + 0.3) * Math.sin(z * 0.47 + 1.1)
  if (spike > 0.8) thick += (spike - 0.8) * 9
  var depth = Math.round(thick)
  // 최소 4층(지표+토양2+심층1)을 보장한다.
  if (depth < 4) depth = 4
  var yb = h - depth + 1
  if (yb < 40) yb = 40
  for (var y = h - 3; y >= yb; y--) {
    rrpgPlaceId(level, x, y, z, rrpgDeepId(x, y, z, zone, yb, false))
  }
  if (x === RRPG_VILLAGE_X && z === RRPG_VILLAGE_Z) rrpgPlaceId(level, x, 53, z, 'minecraft:bedrock')
}

// ── 안전구역 섬(모험가 마을) 열 — 육지는 y=64 평지, 물가 모래톱(r>육지 반경)은 한 칸 낮은 y=63 모래
//    아래는 돌·심층암 지지층 ──
function rrpgBuildSafeColumn(level, x, z) {
  var top = RRPG_TOP_Y
  var surf = rrpgSafeFloorId(x, z)
  var soil = 'minecraft:dirt'
  if (surf === 'minecraft:sand') soil = 'minecraft:sandstone'
  else if (surf === 'minecraft:gravel') soil = 'minecraft:stone'
  else if (surf === 'minecraft:coarse_dirt') soil = 'minecraft:dirt'
  // 물가 얕은 모래톱 — 육지 반경 밖(여유 0)인 열은 한 칸 낮은 y=63 모래로 깔아 완만한 물가층을 만든다
  var onLand = rrpgOnSafeIslandLand(x, z, 0)
  if (!onLand) {
    rrpgPlaceId(level, x, top - 1, z, 'minecraft:sand')
    rrpgPlaceId(level, x, top - 2, z, 'minecraft:sandstone')
    var nS = rrpgHash3(x, 7, z)
    for (var ys = top - 3; ys >= 48; ys--) {
      var idS = 'minecraft:stone'
      if (ys <= 53) idS = (nS < 0.5 ? 'minecraft:deepslate' : 'minecraft:stone')
      rrpgPlaceId(level, x, ys, z, idS)
    }
    return
  }
  rrpgPlaceId(level, x, top, z, surf)
  rrpgPlaceId(level, x, top - 1, z, soil)
  rrpgPlaceId(level, x, top - 2, z, soil)
  var n = rrpgHash3(x, 7, z)
  for (var y = top - 3; y >= 48; y--) {
    var id = 'minecraft:stone'
    if (y <= 53) id = (n < 0.5 ? 'minecraft:deepslate' : 'minecraft:stone')
    else if (n < 0.15) id = 'minecraft:andesite'
    else if (n > 0.90) id = 'minecraft:deepslate'
    rrpgPlaceId(level, x, y, z, id)
  }
  if (x === RRPG_VILLAGE_X && z === RRPG_VILLAGE_Z) rrpgPlaceId(level, x, 53, z, 'minecraft:bedrock')
}

// ── 기존 섬 모래·자갈 지지층 1회 복구 ─────────────────────────
// 설계상 지표가 모래/자갈인 열만 골라, 비어 있는 지지층(심층→토양→표면 순)과
// 떨어져 나간 표면을 채운다. 이미 있는 블록은 덮지 않으므로 장식·OP 수정은 그대로 남는다.
// 섬 전체를 한 번에 스캔하면 워치독에 걸리므로 생성기와 같은 틱 예산으로 나눠 돈다.
function rrpgIsGravitySurface(id) {
  return id === 'minecraft:sand' || id === 'minecraft:gravel'
}

function rrpgRepairFillIfEmpty(level, x, y, z, id, allowWater) {
  var cur = rrpgBlockIdAt(level, x, y, z)
  if (cur !== 'minecraft:air' && cur !== 'minecraft:cave_air' && !(allowWater && cur === 'minecraft:water')) return 0
  return rrpgPlaceId(level, x, y, z, id) ? 1 : 0
}

function rrpgRepairColumn(level, x, z) {
  var h = rrpgHeightAt(x, z)
  var zone = rrpgZoneOf(x, z)
  RRPG_COL.x = x; RRPG_COL.z = z
  RRPG_COL.sr = RRPG_W.shapeRadius(rrpgStarterIsland(), x, z)
  RRPG_COL.zone = zone; RRPG_COL.h = h
  var surf = rrpgSurfaceId(x, z, h)
  if (!rrpgIsGravitySurface(surf)) return 0
  var soil = rrpgSoilId(surf)
  var filled = 0
  // 아래층부터 채워야 새로 놓는 모래·자갈이 지지층 위에서 바로 선다.
  if (h < 64) {
    filled += rrpgRepairFillIfEmpty(level, x, h - 2, z, 'minecraft:stone', false)
    filled += rrpgRepairFillIfEmpty(level, x, h - 1, z, soil, true)
    filled += rrpgRepairFillIfEmpty(level, x, h, z, surf, true)
    if (h === 62) filled += rrpgRepairFillIfEmpty(level, x, 63, z, 'minecraft:water', false)
    return filled
  }
  filled += rrpgRepairFillIfEmpty(level, x, h - 3, z, rrpgDeepId(x, h - 3, z, zone, h - 3, false), false)
  filled += rrpgRepairFillIfEmpty(level, x, h - 2, z, soil, false)
  filled += rrpgRepairFillIfEmpty(level, x, h - 1, z, soil, false)
  filled += rrpgRepairFillIfEmpty(level, x, h, z, surf, false)
  return filled
}

function rrpgStartGravityRepair(server) {
  if (RRPG_REPAIR || RRPG_JOB || !RRPG_W) return false
  var level = null
  try { level = server.getLevel(RRPG_DIM) } catch (eL) { level = null }
  if (!level) return false
  RRPG_REPAIR = {
    server: server, level: level, x: -RRPG_SCAN_R, z: -RRPG_SCAN_R,
    checked: 0, filled: 0, startedAt: Date.now()
  }
  console.info('[RRPG] 모래·자갈 지지층 복구 시작 — 떨어진 표면과 빈 지지층을 채웁니다 (재생성 아님)')
  return true
}

function rrpgRepairTick(server) {
  var job = RRPG_REPAIR
  if (!job) return
  if (!server) server = job.server
  var deadline = Date.now() + RRPG_TICK_BUDGET_MS
  var startPlaced = RRPG_PLACED_COUNT
  var starter = rrpgStarterIsland()
  var colCount = 0
  try {
    while (job.z <= RRPG_SCAN_R) {
      var x = job.x, z = job.z
      if (Math.sqrt(x * x + z * z) <= RRPG_W.shapeRadius(starter, x, z)) {
        job.checked++
        job.filled += rrpgRepairColumn(job.level, x, z)
      }
      job.x++
      if (job.x > RRPG_SCAN_R) { job.x = -RRPG_SCAN_R; job.z++; colCount = 0 }
      colCount++
      if ((RRPG_PLACED_COUNT - startPlaced) >= RRPG_MAX_OPS_PER_TICK) return
      if ((colCount & 31) === 0 && Date.now() >= deadline) return
    }
  } catch (eRepair) {
    // 실패하면 완료 표식을 남기지 않아 다음 부팅 때 다시 시도한다.
    console.error('[RRPG] 모래·자갈 지지층 복구 오류: ' + eRepair)
    RRPG_REPAIR = null
    return
  }
  try { server.persistentData.putString(RRPG_GRAVITY_REPAIR_KEY, '1') } catch (eS) {}
  console.info('[RRPG] 모래·자갈 지지층 복구 완료 — 검사 열 ' + job.checked + ' · 채운 블록 ' + job.filled + ' · ' + (Date.now() - job.startedAt) + 'ms')
  RRPG_REPAIR = null
  var decorDone = false
  try { decorDone = String(server.persistentData.getString(RRPG_DECOR_KEY) || '') === '1' } catch (eD) {}
  if (!decorDone) rrpgStartDecorTopUp(server)
  else {
    var treeDone = false
    try { treeDone = String(server.persistentData.getString(RRPG_TREE_KEY) || '') === '1' } catch (eT) {}
    if (!treeDone) rrpgStartTreeRetrofit(server)
  }
}

// ── 기존 섬 숲 밀도·테마 장식 1회 보강 ───────────────────────
// 새 목표와 옛 목표의 차이만큼만 산개 장식·풀을 더 심는다. 생성기와 같은 틱 예산으로
// 나눠 돌고, 자리는 실제 블록(rrpgDecorSpotClear)을 확인해 기존 나무·구조물을 덮지 않는다.
// 중간에 서버가 꺼지면 표식이 없어 다음 부팅 때 다시 시도한다(일부 중복 심기는 자리 확인이 막음).
function rrpgStartDecorTopUp(server) {
  if (RRPG_DECOR || RRPG_JOB || RRPG_REPAIR || !RRPG_W) return false
  var level = null
  try { level = server.getLevel(RRPG_DIM) } catch (eL) { level = null }
  if (!level) return false
  rrpgResetReserved()
  RRPG_DECOR = {
    server: server, level: level, stage: 'scatter', decorTopUp: true,
    scatter: { zone: 1, placed: 0, attempts: 0, spots: [], targets: RRPG_DECOR_SCATTER_TARGETS },
    plant: null, startedAt: Date.now(), lastLogZone: 0
  }
  console.info('[RRPG] 숲 밀도·지형 장식 보강 시작 — 숲·어두운 숲 나무와 구역 테마 장식을 더 심습니다 (재생성 아님)')
  return true
}

function rrpgDecorTick(server) {
  var job = RRPG_DECOR
  if (!job) return
  if (!server) server = job.server
  var deadline = Date.now() + RRPG_TICK_BUDGET_MS
  var startPlaced = RRPG_PLACED_COUNT
  try {
    if (job.stage === 'scatter') {
      if (job.scatter.zone !== job.lastLogZone) {
        job.lastLogZone = job.scatter.zone
        console.info('[RRPG] 장식 보강 — ' + job.scatter.zone + '구역 산개 장식 심는 중 (목표 ' + RRPG_DECOR_SCATTER_TARGETS[job.scatter.zone] + '개)')
      }
      if (!rrpgJobScatter(job, deadline, startPlaced)) return
      job.plant = { zone: 1, placed: 0, attempts: 0, targets: RRPG_DECOR_PLANT_TARGETS }
      job.stage = 'plants'
      return
    }
    if (job.stage === 'plants') {
      if (!rrpgJobPlants(job, deadline, startPlaced)) return
      job.stage = 'finish'
      return
    }
  } catch (eDecor) {
    console.error('[RRPG] 장식 보강 오류: ' + eDecor)
    RRPG_DECOR = null
    return
  }
  try { server.persistentData.putString(RRPG_DECOR_KEY, '1') } catch (eS) {}
  console.info('[RRPG] 숲 밀도·지형 장식 보강 완료 — ' + (Date.now() - job.startedAt) + 'ms')
  RRPG_DECOR = null
  var treeDone = false
  try { treeDone = String(server.persistentData.getString(RRPG_TREE_KEY) || '') === '1' } catch (eT) {}
  if (!treeDone) rrpgStartTreeRetrofit(server)
}


// ── 기존 섬 거목 개조 1회 (2026-12-26 · 재생성 아님) ─────────────
// 이미 생성된 시작 섬의 나무를 찾아 낮은 잎(지표+4 이하)을 걷고 줄기를 올려
// 거목 수관을 다시 얹는다. 전체 재생성은 하지 않으므로 지형·구조물·플레이어 기록은 그대로다.
// 중간에 서버가 꺼지면 표식이 없어 다음 부팅 때 처음부터 다시 훑는다 — 이미 개조된 나무는
// 같은 높이·수관으로 다시 만들어지는 멱등 처리라 중복 개조해도 모양이 변하지 않는다.
var RRPG_RETRO_LOGS = {
  'minecraft:oak_log': 'minecraft:oak_leaves',
  'minecraft:birch_log': 'minecraft:birch_leaves',
  'minecraft:cherry_log': 'minecraft:cherry_leaves',
  'minecraft:spruce_log': 'minecraft:spruce_leaves',
  'minecraft:dark_oak_log': 'minecraft:dark_oak_leaves'
}
function rrpgRetroBaseAt(level, x, z, logId) {
  var h = rrpgHeightAt(x, z)
  if (h < 64) return false
  return rrpgBlockIdAt(level, x, h + 1, z) === logId &&
    rrpgBlockIdAt(level, x, h + 2, z) === logId &&
    rrpgBlockIdAt(level, x, h + 3, z) === logId
}
function rrpgRetroClearLow(level, cx, cz, h, radius) {
  var dx, dz, y, id
  for (dx = -radius; dx <= radius; dx++) {
    for (dz = -radius; dz <= radius; dz++) {
      for (y = h + 1; y <= h + 4; y++) {
        id = rrpgBlockIdAt(level, cx + dx, y, cz + dz)
        if (id && (id.indexOf('_leaves') >= 0 || id.indexOf('cave_vines') >= 0 || id === 'minecraft:vine')) {
          rrpgPlaceId(level, cx + dx, y, cz + dz, 'minecraft:air')
        }
      }
    }
  }
}
function rrpgRetroColumnFree(level, x, z, h, topY, logId) {
  for (var y = h + 1; y <= topY; y++) {
    var id = rrpgBlockIdAt(level, x, y, z)
    if (!id) return false
    if (id === 'minecraft:air' || id === 'minecraft:cave_air' || id === logId) continue
    if (id.indexOf('_leaves') >= 0) continue
    return false
  }
  return true
}
function rrpgRetrofitTreeAt(level, x, z) {
  var w = RRPG_W
  if (!w || !w.insideIsland(rrpgStarterIsland(), x, z)) return false
  var zone = w.starterZoneOf ? w.starterZoneOf(x, z) : 0
  if (zone < 1 || zone > 4) return false
  var h = rrpgHeightAt(x, z)
  if (h < 64) return false
  if (w.starterRoadDistance(x, z) <= RRPG_ROAD_TREE_CLEAR) return false
  if (w.starterStreamDistance(x, z) <= 3.4) return false
  if (w.starterPondE(x, z) <= 1.32) return false
  if (rrpgInCampCell(x, z)) return false
  var dxv = x - RRPG_VILLAGE_X, dzv = z - RRPG_VILLAGE_Z
  if (dxv * dxv + dzv * dzv <= 46 * 46) return false
  if (!rrpgReservedFree(x, z, 0)) return false
  var surf = rrpgBlockIdAt(level, x, h, z)
  if (surf !== 'minecraft:grass_block' && surf !== 'minecraft:moss_block' &&
      surf !== 'minecraft:podzol' && surf !== 'minecraft:mycelium') return false
  var baseId = rrpgBlockIdAt(level, x, h + 1, z)
  var hash = rrpgHash2(x * 3 + 17, z * 5 - 11)
  var dx, dz, y, id
  // 거대 버섯 — 줄기를 올려 갓이 지표+5 위에서만 퍼지게
  if (baseId === 'minecraft:mushroom_stem') {
    if (!rrpgRetroBaseAt(level, x, z, baseId)) return false
    var capId = 'minecraft:brown_mushroom_block'
    for (dx = -2; dx <= 2; dx++) for (dz = -2; dz <= 2; dz++) for (y = h + 3; y <= h + 9; y++) {
      id = rrpgBlockIdAt(level, x + dx, y, z + dz)
      if (id === 'minecraft:red_mushroom_block') capId = id
      if (y <= h + 4 && id && id.indexOf('mushroom_block') >= 0) rrpgPlaceId(level, x + dx, y, z + dz, 'minecraft:air')
    }
    var stemTarget = 8 + Math.floor(hash * 2)
    if (!rrpgRetroColumnFree(level, x, z, h, h + stemTarget, baseId)) return false
    rrpgGiantMushroom(level, x, z, capId, baseId, stemTarget - 4)
    return true
  }
  var leafId = RRPG_RETRO_LOGS[baseId]
  if (!leafId) return false
  if (!rrpgRetroBaseAt(level, x, z, baseId)) return false
  // 2×2 거목은 북서쪽 모서리에서 한 번만 처리한다
  var big = rrpgRetroBaseAt(level, x + 1, z, baseId) && rrpgRetroBaseAt(level, x, z + 1, baseId) &&
    rrpgRetroBaseAt(level, x + 1, z + 1, baseId)
  if (!big) {
    var west = rrpgRetroBaseAt(level, x - 1, z, baseId)
    var north = rrpgRetroBaseAt(level, x, z - 1, baseId)
    if ((west && north && rrpgRetroBaseAt(level, x - 1, z - 1, baseId)) ||
        (west && rrpgRetroBaseAt(level, x, z + 1, baseId) && rrpgRetroBaseAt(level, x - 1, z + 1, baseId)) ||
        (north && rrpgRetroBaseAt(level, x + 1, z, baseId) && rrpgRetroBaseAt(level, x + 1, z - 1, baseId))) return false
  }
  if (big) {
    var bigTarget = (baseId === 'minecraft:spruce_log' ? 12 : 10) + Math.floor(hash * 3)
    var cols = [[x, z], [x + 1, z], [x, z + 1], [x + 1, z + 1]]
    for (var ci = 0; ci < 4; ci++) {
      var ch = rrpgHeightAt(cols[ci][0], cols[ci][1])
      if (!rrpgRetroColumnFree(level, cols[ci][0], cols[ci][1], ch, h + bigTarget, baseId)) return false
    }
    rrpgRetroClearLow(level, x, z, h, 6)
    rrpgRetroClearLow(level, x + 1, z + 1, h, 6)
    if (baseId === 'minecraft:spruce_log') rrpgBigSpruceTree(level, x, z, bigTarget - 4)
    else if (baseId === 'minecraft:dark_oak_log' && zone === 4) rrpgSwampWillow(level, x, z, bigTarget - 4)
    else rrpgBigTree(level, x, z, h, bigTarget - 4, baseId, leafId)
    return true
  }
  // 잎이 거의 없는 가문비는 고목으로 보고 수관 없이 줄기·가지 높이만 올린다
  var leafCount = 0
  for (dx = -3; dx <= 3; dx++) for (dz = -3; dz <= 3; dz++) for (y = h + 3; y <= h + 10; y++) {
    id = rrpgBlockIdAt(level, x + dx, y, z + dz)
    if (id && id.indexOf('_leaves') >= 0) leafCount++
  }
  var target
  if (baseId === 'minecraft:spruce_log' && leafCount < 4) target = 8 + Math.floor(hash * 3)
  else if (baseId === 'minecraft:spruce_log') target = 10 + Math.floor(hash * 3)
  else if (baseId === 'minecraft:birch_log') target = 9 + Math.floor(hash * 2)
  else target = 8 + Math.floor(hash * 3)
  if (!rrpgRetroColumnFree(level, x, z, h, h + target, baseId)) return false
  rrpgRetroClearLow(level, x, z, h, 4)
  if (baseId === 'minecraft:spruce_log' && leafCount < 4) rrpgTreeDead(level, x, z, h, target - 4)
  else if (baseId === 'minecraft:spruce_log') rrpgTreeSpruce(level, x, z, h, target - 4)
  else if (baseId === 'minecraft:birch_log') rrpgTreeBirch(level, x, z, h, target - 4)
  else if (baseId === 'minecraft:cherry_log') rrpgTreeCherry(level, x, z, h, target - 4)
  else rrpgTreeSmallOak(level, x, z, h, target - 4)
  return true
}
function rrpgStartTreeRetrofit(server) {
  if (RRPG_TREE_RETRO || RRPG_JOB || RRPG_REPAIR || RRPG_DECOR || !RRPG_W) return false
  var level = null
  try { level = server.getLevel(RRPG_DIM) } catch (eL) { level = null }
  if (!level) return false
  rrpgResetReserved()
  RRPG_TREE_RETRO = {
    server: server, level: level, x: -RRPG_SCAN_R, z: -RRPG_SCAN_R,
    checked: 0, trees: 0, startedAt: Date.now()
  }
  console.info('[RRPG] 거목 개조 시작 — 기존 나무를 거목으로 올립니다 (재생성 아님 · 잎은 지표 4칸 위부터)')
  return true
}
function rrpgTreeRetrofitTick(server) {
  var job = RRPG_TREE_RETRO
  if (!job) return
  if (!server) server = job.server
  var deadline = Date.now() + RRPG_TICK_BUDGET_MS
  var startPlaced = RRPG_PLACED_COUNT
  var colCount = 0
  try {
    while (job.z <= RRPG_SCAN_R) {
      var x = job.x, z = job.z
      job.checked++
      if (rrpgHeightAt(x, z) >= 64 && rrpgRetrofitTreeAt(job.level, x, z)) job.trees++
      job.x++
      if (job.x > RRPG_SCAN_R) { job.x = -RRPG_SCAN_R; job.z++ }
      colCount++
      if ((RRPG_PLACED_COUNT - startPlaced) >= RRPG_MAX_OPS_PER_TICK) return
      if ((colCount & 31) === 0 && Date.now() >= deadline) return
    }
  } catch (eTree) {
    console.error('[RRPG] 거목 개조 오류: ' + eTree)
    RRPG_TREE_RETRO = null
    return
  }
  try { server.persistentData.putString(RRPG_TREE_KEY, '1') } catch (eS) {}
  console.info('[RRPG] 거목 개조 완료 — 검사 열 ' + job.checked + ' · 개조한 나무 ' + job.trees + ' · ' + (Date.now() - job.startedAt) + 'ms')
  RRPG_TREE_RETRO = null
}

// 대기 발판 — 1섬 재생성은 본섬 중심(0,0) 위 y=120(비우기 범위 38..100 밖 · 본섬 forceload 안),
//   안전구역 재생성 전용 경로는 예전처럼 안전구역 마을 자리 위(y=120). job.waitX/waitZ 로 구분한다.
function rrpgBuildWaitingPlatform(level, job) {
  var vx = (job && typeof job.waitX === 'number') ? job.waitX : RRPG_VILLAGE_X
  var vz = (job && typeof job.waitZ === 'number') ? job.waitZ : RRPG_VILLAGE_Z
  var y = (job && typeof job.waitY === 'number') ? job.waitY : 120
  var dx, dz
  for (dx = -3; dx <= 3; dx++) {
    for (dz = -3; dz <= 3; dz++) rrpgPlaceId(level, vx + dx, y, vz + dz, 'minecraft:stone_bricks')
  }
  rrpgPlaceId(level, vx, y + 1, vz, 'minecraft:lantern')
}

// 대기 발판 철거 — 재생성이 끝나고 플레이어를 옮긴 뒤 공중에 발판을 남기지 않는다
function rrpgClearWaitingPlatform(level, job) {
  if (!job || typeof job.waitX !== 'number' || typeof job.waitZ !== 'number') return
  var vx = job.waitX, vz = job.waitZ, y = (typeof job.waitY === 'number') ? job.waitY : 120
  for (var dx = -3; dx <= 3; dx++) {
    for (var dz = -3; dz <= 3; dz++) rrpgPlaceId(level, vx + dx, y, vz + dz, 'minecraft:air')
  }
  rrpgPlaceId(level, vx, y + 1, vz, 'minecraft:air')
}

function rrpgGetPlayers(server) {
  var list = []
  if (!server) return list
  try { rrpgCollectInto(server.getPlayers(), list) } catch (e0) {}
  if (list.length === 0) { try { rrpgCollectInto(server.mcPlayers, list) } catch (e1) {} }
  return list
}

function rrpgMoveRrpgPlayersToVillage(server) {
  var list = rrpgGetPlayers(server)
  for (var i = 0; i < list.length; i++) {
    var p = list[i]
    if (!p) continue
    if (!isRrpgDimension(p)) continue
    var name = rrpgPlayerName(p)
    try {
      server.runCommandSilent('execute in ' + RRPG_DIM + ' run tp ' + name + ' ' +
        rrpgFormatCoord(RRPG_VILLAGE_X + 0.5) + ' ' + (RRPG_TOP_Y + 1) + ' ' + rrpgFormatCoord(RRPG_VILLAGE_Z + 0.5) + ' 0 0')
    } catch (e2) {}
    delete RRPG_ZONE_CACHE[rrpgPlayerKey(p)]
  }
}

function rrpgMoveRrpgPlayersToWait(job) {
  var server = job.server
  var list = rrpgGetPlayers(server)
  for (var i = 0; i < list.length; i++) {
    var p = list[i]
    if (!p) continue
    if (!isRrpgDimension(p)) continue
    var name = rrpgPlayerName(p)
    try {
      server.runCommandSilent('execute in ' + RRPG_DIM + ' run tp ' + name + ' ' +
        rrpgFormatCoord(job.waitX + 0.5) + ' ' + (job.waitY + 1) + ' ' + rrpgFormatCoord(job.waitZ + 0.5) + ' 0 0')
      p.tell('§e[RRPG] 시작 섬을 새로 만드는 중이에요. 완성될 때까지 대기 발판에서 잠시 기다려 주세요.')
    } catch (e2) {}
    delete RRPG_ZONE_CACHE[rrpgPlayerKey(p)]
  }
}

function rrpgMoveWaitPlayersToVillage(job) {
  var server = job.server
  var list = rrpgGetPlayers(server)
  var moved = 0
  for (var i = 0; i < list.length; i++) {
    var p = list[i]
    if (!p) continue
    if (!isRrpgDimension(p)) continue
    var py = Number(p.y)
    if (isFinite(py) && py < 110) continue
    var name = rrpgPlayerName(p)
    try {
      server.runCommandSilent('execute in ' + RRPG_DIM + ' run tp ' + name + ' ' +
        rrpgFormatCoord(RRPG_VILLAGE_X + 0.5) + ' ' + (RRPG_TOP_Y + 1) + ' ' + rrpgFormatCoord(RRPG_VILLAGE_Z + 0.5) + ' 0 0')
      p.tell('§a[RRPG] 시작 섬 생성이 끝났어요! 안전구역 마을 중앙 광장으로 이동했어요.')
      moved++
    } catch (e2) {}
    delete RRPG_ZONE_CACHE[rrpgPlayerKey(p)]
  }
  return moved
}

function rrpgNotifyRrpgPlayers(server, text) {
  var list = rrpgGetPlayers(server)
  for (var i = 0; i < list.length; i++) {
    var p = list[i]
    if (!p) continue
    if (!isRrpgDimension(p)) continue
    rrpgActionBar(p, '§e' + text)
  }
}

function rrpgStartBuild(server, force, safeMode) {
  if (!server) return false
  if (!RRPG_W) { console.error('[RRPG] 공용 설정(RRPG_World_Shared_v1.js) 없이는 시작 섬을 만들 수 없어요.'); return false }
  if (RRPG_JOB) return false
  var RRPG_LK = RRPG_W.buildLock || null
  if (RRPG_LK) {
    // 전역 순차 잠금 — 다른 섬 작업(구섬정리·2·3섬)이 실행 중이거나 끝난 직후 쿨다운이면 거절 (동시 실행 0%)
    if (RRPG_LK.busy()) return false
    if (RRPG_LK.cooldownLeft() > 0) return false
    if (RRPG_LK.isPaused(server)) return false
  }
  RRPG_REPAIR = null // 재생성이 시작되면 복구 스캔은 중단한다 (새 섬은 지지층이 보장됨)
  RRPG_DECOR = null // 재생성이 시작되면 장식 보강도 중단한다 (새 섬은 새 밀도로 지어짐)
  RRPG_TREE_RETRO = null // 재생성이 시작되면 거목 개조도 중단한다 (새 섬은 처음부터 거목)
  var level = null
  try { level = server.getLevel(RRPG_DIM) } catch (eL) { level = null }
  if (!level) {
    console.error('[RRPG] 차원 레벨을 찾지 못했습니다: ' + RRPG_DIM)
    return false
  }
  var cur = false, v12 = false, v11 = false, v10 = false, v9 = false, v8 = false, v5 = false, v4 = false, v3 = false
  try { cur = String(server.persistentData.getString(RRPG_BUILT_KEY) || '') === '1' } catch (e0) {}
  try { v12 = String(server.persistentData.getString(RRPG_LEGACY_BUILT_KEY) || '') === '1' } catch (e1) {}
  try { v11 = String(server.persistentData.getString(RRPG_LEGACY8_BUILT_KEY) || '') === '1' } catch (e1a) {}
  try { v10 = String(server.persistentData.getString(RRPG_LEGACY7_BUILT_KEY) || '') === '1' } catch (e1b) {}
  try { v9 = String(server.persistentData.getString(RRPG_LEGACY6_BUILT_KEY) || '') === '1' } catch (e1c) {}
  try { v8 = String(server.persistentData.getString(RRPG_LEGACY5_BUILT_KEY) || '') === '1' } catch (e1d) {}
  try { v5 = String(server.persistentData.getString(RRPG_LEGACY4_BUILT_KEY) || '') === '1' } catch (e1e) {}
  try { v4 = String(server.persistentData.getString(RRPG_LEGACY3_BUILT_KEY) || '') === '1' || String(server.persistentData.getString(RRPG_LEGACY1_BUILT_KEY) || '') === '1' } catch (e1f) {}
  try { v3 = String(server.persistentData.getString(RRPG_LEGACY2_BUILT_KEY) || '') === '1' } catch (e2) {}
  // 2026-12-28 v14 — 시작 지점(-497,68,269)·도로 16노선 재배치·사냥터 포켓 24곳 분산·도로 위 건축물 0.
  //   v13 이하 모든 구버전 섬은 첫 부팅 때 시작 섬 전체(본섬 ±640 + 외해 안전구역 섬)를 비우고 새로 만든다.
  var legacy12 = v12 && !cur
  var legacy11 = v11 && !cur && !v12
  var legacy10 = v10 && !cur && !v12 && !v11
  var legacy9 = v9 && !cur && !v12 && !v11 && !v10
  var legacy8 = v8 && !cur && !v12 && !v11 && !v10 && !v9
  var legacyNew = legacy12 || legacy11 || legacy10 || legacy9 || legacy8
  var safeOnly = !!safeMode
  var legacy5 = !safeOnly && v5 && !cur && !legacyNew && !v4 && !v3
  var legacy4 = !safeOnly && v4 && !cur && !legacyNew && !v3
  var fullClear = !safeOnly && ((!!force && cur) || legacyNew)
  var earlyClear = fullClear || legacy5 || legacy4
  if (RRPG_LK && !RRPG_LK.acquire(safeOnly ? 'safe' : 'island1', safeOnly ? '안전구역 재생성(본섬 ±640 미포함)' : '1섬 재생성(본섬 ±640만 — 안전구역 섬 미포함)')) return false
  if (fullClear) { try { server.persistentData.putString(RRPG_BUILT_KEY, '0') } catch (eCl0) {} }
  RRPG_BUILD_ERRORS = 0
  RRPG_PLACED_COUNT = 0
  RRPG_CMD_COUNT = 0
  RRPG_STATES = {}
  RRPG_RNG_STATE = 20261220
  RRPG_RESERVED = []
  rrpgResetReserved()
  var job = {
    server: server, level: level, force: !!force, v12: cur, v11: v11, v10: v10, v9: v9, v8: v8, v5: v5, v4: v4, v3: v3,
    legacy12: legacy12, legacy11: legacy11, legacy10: legacy10, legacy9: legacy9, legacy8: legacy8, legacy5: legacy5, legacy4: legacy4,
    fullClear: fullClear, safeOnly: safeOnly, earlyClear: earlyClear, stage: 'init', startedAt: Date.now(),
    x: 0, z: 0, cmdIdx: 0, taskIdx: 0, tasks: [],
    villageReady: false, waiting: false, waitX: safeOnly ? RRPG_VILLAGE_X : 0, waitZ: safeOnly ? RRPG_VILLAGE_Z : 0, waitY: 120,
    progress: 0, lastLogPct: -1, lastNotifyPct: -1,
    clearCmds: [], vfIx: -RRPG_SAFE_SCAN, vfIz: -RRPG_SAFE_SCAN,
    terrZ: -RRPG_SCAN_R, terrX: -RRPG_SCAN_R,
    scatter: null, plant: null,
    forceloadOn: false
  }
  RRPG_JOB = job
  var how = safeOnly ? '안전구역(모험가 마을)만 재생성 — 본섬 ±640 미포함' : (legacyNew ? '1섬(본섬 ±640)만 재생성 — 안전구역 섬 미포함 (구버전(v15 이하) 섬 → v16 새 동선 13구간 S01~S14 · 사냥터 공터 H1~H14 14곳 · 보스 입구 (443,-285) · 다음 섬 포탈 (544,148) · 도로 위 건축물 0)' : (fullClear ? '1섬(본섬 ±640)만 재생성 — 안전구역 섬 미포함 (v16 새 동선 13구간 S01~S14 · 사냥터 공터 H1~H14 14곳 · 보스 입구 (443,-285) · 다음 섬 포탈 (544,148) · 도로 위 건축물 0)' : (legacy5 ? '1섬(본섬 ±640)만 재생성 — 안전구역 섬 미포함 (구버전(v5) 섬 → v14)' : (v4 ? '1섬(본섬 ±640)만 재생성 — 안전구역 섬 미포함 (구버전(v4) 섬 → v14)' : (v3 ? '1섬(본섬 ±640)만 재생성 — 안전구역 섬 미포함 (구버전(v3) 섬 → v14)' : '1섬(본섬 ±640)만 재생성 — 안전구역 섬 미포함 (새 시작 섬 생성 v14 시작 지점 -497,68,269 · 도로 16노선 재배치 · 포켓 24곳 고른 분산 · 도로 위 건축물 0)')))))
  console.info('[RRPG] 시작 섬 생성 작업 시작 — ' + how + ' · 반경 ' + RRPG_RADIUS + ' · ' + (safeOnly ? ('안전구역 섬 ' + RRPG_VILLAGE_X + ',' + RRPG_VILLAGE_Z) : '안전구역 섬 미포함') + ' · 틱당 예산 ' + RRPG_TICK_BUDGET_MS + 'ms/' + RRPG_MAX_OPS_PER_TICK + '블록')
  return true
}

function rrpgJobProgressPct(job) {
  var st = job.stage
  var pct = 0
  var i, sum, tot
  if (st === 'init') pct = 0
  else if (st === 'forceload') pct = 1
  else if (st === 'safeisland') {
    var vspan = RRPG_SAFE_SCAN * 2 + 1
    var vfDone = (job.vfIx + RRPG_SAFE_SCAN) * vspan + (job.vfIz + RRPG_SAFE_SCAN)
    pct = 1 + Math.floor(2 * Math.max(0, Math.min(1, vfDone / (vspan * vspan))))
  }
  else if (st === 'clear') {
    var cl = job.clearCmds.length || 1
    pct = 3 + Math.floor(4 * Math.min(1, job.cmdIdx / cl))
  }
  else if (st === 'terrain') {
    var doneRows = job.terrZ + RRPG_SCAN_R
    pct = 7 + Math.floor(72 * Math.max(0, Math.min(1, doneRows / (RRPG_SCAN_R * 2 + 1))))
  }
  else if (st === 'tasks') {
    var tl = job.tasks.length || 1
    pct = 79 + Math.floor(8 * Math.min(1, job.taskIdx / tl))
  }
  else if (st === 'scatter') {
    var tgs = RRPG_SCATTER_TARGETS
    tot = 4080
    sum = 0
    if (job.scatter) {
      for (i = 1; i < job.scatter.zone && i <= 5; i++) sum += tgs[i]
      if (job.scatter.zone <= 5) sum += Math.min(tgs[job.scatter.zone], job.scatter.placed)
    }
    pct = 87 + Math.floor(10 * Math.max(0, Math.min(1, sum / tot)))
  }
  else if (st === 'plants') {
    var ptgs = RRPG_PLANT_TARGETS
    tot = 19600
    sum = 0
    if (job.plant) {
      for (i = 1; i < job.plant.zone && i <= 5; i++) sum += ptgs[i]
      if (job.plant.zone <= 5) sum += Math.min(ptgs[job.plant.zone], job.plant.placed)
    }
    pct = 97 + Math.floor(2 * Math.max(0, Math.min(1, sum / tot)))
  }
  else pct = 100
  return pct
}

function rrpgJobTickProgress(job) {
  var pct = rrpgJobProgressPct(job)
  job.progress = pct
  if (pct >= job.lastLogPct + 10) {
    job.lastLogPct = pct - (pct % 10)
    console.info('[RRPG] 시작 섬 생성 진행 ' + pct + '% — 단계 ' + job.stage + ' · 배치 ' + RRPG_PLACED_COUNT + ' · 명령 ' + RRPG_CMD_COUNT)
  }
  if (pct >= 20 && pct <= 90 && pct >= job.lastNotifyPct + 25) {
    job.lastNotifyPct = pct - (pct % 25)
    rrpgNotifyRrpgPlayers(job.server, '🏗 [RRPG] 시작 섬 생성 중... ' + pct + '% — 안전구역 마을에서 잠시 기다려 주세요')
  }
}

function rrpgBuildTick(server) {
  var job = RRPG_JOB
  if (!job) return
  if (!server) server = job.server
  if (!server) { RRPG_JOB = null; return }
  var deadline = Date.now() + RRPG_TICK_BUDGET_MS
  var startPlaced = RRPG_PLACED_COUNT
  try {
    var guard = 0
    while (guard < 5000 && RRPG_JOB === job) {
      guard++
      var st = job.stage
      if (st === 'done') break
      if (st === 'init') {
        rrpgJobInit(job)
        rrpgJobTickProgress(job)
        continue
      }
      if (st === 'forceload') {
        rrpgJobForceload(job)
        rrpgJobTickProgress(job)
        continue
      }
      if (st === 'safeisland') {
        var ve = rrpgJobSafeIsland(job, deadline, startPlaced)
        rrpgJobTickProgress(job)
        if (!ve) break
        continue
      }
      if (st === 'clear') {
        var cl = rrpgJobClear(job, deadline)
        rrpgJobTickProgress(job)
        if (!cl) break
        continue
      }
      if (st === 'terrain') {
        var te = rrpgJobTerrain(job, deadline, startPlaced)
        rrpgJobTickProgress(job)
        if (!te) break
        continue
      }
      if (st === 'tasks') {
        var tk = rrpgJobTasks(job, deadline, startPlaced)
        rrpgJobTickProgress(job)
        if (!tk) break
        continue
      }
      if (st === 'scatter') {
        var sc = rrpgJobScatter(job, deadline, startPlaced)
        rrpgJobTickProgress(job)
        if (!sc) break
        continue
      }
      if (st === 'plants') {
        var pl = rrpgJobPlants(job, deadline, startPlaced)
        rrpgJobTickProgress(job)
        if (!pl) break
        continue
      }
      if (st === 'finish') {
        rrpgJobFinish(job)
        break
      }
      console.error('[RRPG] 알 수 없는 생성 단계: ' + st)
      RRPG_JOB = null
      break
    }
  } catch (eTick) {
    console.error('[RRPG] 생성 틱 오류 (' + job.stage + '): ' + eTick)
    try { RRPG_JOB = null } catch (e2) {}
    try {
      var lkE = (RRPG_W && RRPG_W.buildLock) ? RRPG_W.buildLock : null
      if (lkE) lkE.release(job.safeOnly ? 'safe' : 'island1', 'error')
    } catch (eLkE) {}
  }
}

function rrpgJobInit(job) {
  if (job.safeOnly) {
    // (v8→v9 전용 경로 — v10 부터는 쓰지 않는다) 안전구역 섬만 재배치
    job.clearCmds = rrpgSafeIslandClearCmds()
  } else if (job.fullClear || job.legacy5) {
    job.clearCmds = rrpgFullClearCmds()
  } else if (job.v4) {
    job.clearCmds = rrpgLegacyV4ClearCmds()
  } else if (job.v3) {
    job.clearCmds = rrpgClearOldCoreCmds()
  } else {
    job.clearCmds = []
  }
  if (job.earlyClear) {
    // 전체 재생성 · 마이그레이션: 옛 섬 영역을 비우기 전에 플레이어를 대기 발판(y=120)으로 대피
    //  — 대기 발판은 새 안전구역 섬 자리(외해)에 세우므로 forceload 뒤 rrpgJobForceload 에서 만든다
    job.waiting = true
  }
  job.stage = 'forceload'
}

function rrpgJobForceload(job) {
  if (job.safeOnly) rrpgForceloadSafeOnly(job.server, true)
  else rrpgForceloadAll(job.server, true)
  job.forceloadOn = true
  if (job.waiting) {
    rrpgBuildWaitingPlatform(job.level, job)
    rrpgMoveRrpgPlayersToWait(job)
  }
  // 1섬 재생성은 안전구역 섬 단계(safeisland)를 거치지 않고 바로 본섬 지형(terrain)으로 간다
  job.stage = job.clearCmds.length > 0 ? 'clear' : (job.safeOnly ? 'safeisland' : 'terrain')
}

// 안전구역 섬(모험가 마을) — 별도 섬 전체를 먼저 짓는다 (모험 대륙 지형보다 먼저 = 플레이어가 설 자리를 보장)
function rrpgJobSafeIsland(job, deadline, startPlaced) {
  var level = job.level
  var R = RRPG_SAFE_SCAN
  var shelfM = (typeof RRPG_SAFE_ISLAND.shelf === 'number') ? RRPG_SAFE_ISLAND.shelf : 2.5
  while (job.vfIx <= R) {
    var dx = job.vfIx, dz = job.vfIz
    // 육지(반경 안) + 물가 얕은 모래톱(반경 밖 2.5블록, 한 칸 낮은 y=63)
    if (rrpgOnSafeIslandLand(RRPG_VILLAGE_X + dx, RRPG_VILLAGE_Z + dz, shelfM)) {
      rrpgBuildSafeColumn(level, RRPG_VILLAGE_X + dx, RRPG_VILLAGE_Z + dz)
    }
    job.vfIz++
    if (job.vfIz > R) { job.vfIz = -R; job.vfIx++ }
    if (Date.now() >= deadline || (RRPG_PLACED_COUNT - startPlaced) >= RRPG_MAX_OPS_PER_TICK) {
      if (job.vfIx > R) break
      return false
    }
  }
  job.villageReady = true
  if (!job.waiting) rrpgMoveRrpgPlayersToVillage(job.server)
  // v8 → v9 안전구역 섬만 재배치면 본섬 지형은 건너뛰고 마을 작업만 한다
  job.stage = job.safeOnly ? 'tasks' : 'terrain'
  return true
}

function rrpgJobClear(job, deadline) {
  var cmds = job.clearCmds
  while (job.cmdIdx < cmds.length) {
    rrpgCmd(job.server, cmds[job.cmdIdx])
    job.cmdIdx++
    if (Date.now() >= deadline) break
  }
  if (job.cmdIdx < cmds.length) return false
  job.stage = job.safeOnly ? 'safeisland' : 'terrain'
  return true
}

function rrpgJobTerrain(job, deadline, startPlaced) {
  var level = job.level
  var starter = rrpgStarterIsland()
  var w = RRPG_W
  var colCount = 0
  while (job.terrZ <= RRPG_SCAN_R) {
    var x = job.terrX, z = job.terrZ
    var onLand = (w.starterLandAt ? w.starterLandAt(x, z) : (Math.sqrt(x * x + z * z) <= w.shapeRadius(starter, x, z)))
    if (onLand) {
      RRPG_COL.x = x; RRPG_COL.z = z; RRPG_COL.sr = w.shapeRadius(starter, x, z); RRPG_COL.zone = -1; RRPG_COL.h = -1
      rrpgBuildColumn(level, starter, x, z)
    }
    job.terrX++
    if (job.terrX > RRPG_SCAN_R) {
      job.terrX = -RRPG_SCAN_R
      job.terrZ++
      colCount = 0
    }
    colCount++
    if ((RRPG_PLACED_COUNT - startPlaced) >= RRPG_MAX_OPS_PER_TICK) return false
    if ((colCount & 31) === 0 && Date.now() >= deadline) return false
  }
  job.stage = 'tasks'
  return true
}

function rrpgBuildTaskList(job) {
  job.tasks = []
  // 2026-12-29 형락님 "안전구역따로해줘" — 안전구역 재생성(safeOnly)은 마을 작업만, 1섬 재생성은 본섬 작업만.
  if (job.safeOnly) {
    // 안전구역 섬(모험가 마을) 작업 — 표지판 없음(v13: sign 0기) · 1섬 본섬 작업 0
    job.tasks = [
      { kind: 'village_lamps' },
      { kind: 'village_benches' },
      { kind: 'village_houses' },
      { kind: 'village_fountain' },
      { kind: 'village_portal', which: 'departure' },
      { kind: 'village_portal', which: 'home' },
      { kind: 'village_dummy_yard' },
      { kind: 'village_rocks' },
      { kind: 'village_trees' },
      { kind: 'village_flowers' }
    ]
    return
  }
  // 1섬 본섬(모험 대륙 ±640) 작업만 — 안전구역 마을(village_*) 작업 0
  //   · 모험 대륙 도착 관문(adventure_gate)은 본섬 쪽 출발 관문/도착 지점이라 유지한다.
  job.tasks.push({ kind: 'adventure_gate' })
  job.tasks.push({ kind: 'pond_decor' })
  job.tasks.push({ kind: 'road_bridges' })
  job.tasks.push({ kind: 'gorge_bridges' })
  job.tasks.push({ kind: 'gate', idx: 0 })
  job.tasks.push({ kind: 'gate', idx: 1 })
  job.tasks.push({ kind: 'gate', idx: 2 })
  job.tasks.push({ kind: 'gate', idx: 3 })
  job.tasks.push({ kind: 'road_lanterns' })
  job.tasks.push({ kind: 'zone', idx: 1 })
  job.tasks.push({ kind: 'zone', idx: 2 })
  job.tasks.push({ kind: 'zone', idx: 3 })
  job.tasks.push({ kind: 'zone', idx: 4 })
  job.tasks.push({ kind: 'boss_pad' })
  job.tasks.push({ kind: 'east_dock' })
}

function rrpgJobTasks(job, deadline, startPlaced) {
  if (job.tasks.length === 0) rrpgBuildTaskList(job)
  while (job.taskIdx < job.tasks.length) {
    if (Date.now() >= deadline || (RRPG_PLACED_COUNT - startPlaced) >= RRPG_MAX_OPS_PER_TICK) return false
    var task = job.tasks[job.taskIdx]
    job.taskIdx++
    try { rrpgRunTask(job, task) } catch (eT) { console.error('[RRPG] 작업 오류 ' + task.kind + ': ' + eT) }
  }
  job.stage = job.safeOnly ? 'finish' : 'scatter'
  return true
}

function rrpgRunTask(job, task) {
  var level = job.level
  var server = job.server
  var k = task.kind
  if (k === 'village_lamps') { rrpgTaskVillageLamps(level); return }
  if (k === 'village_benches') { rrpgTaskVillageBenches(level); return }
  if (k === 'village_houses') { rrpgTaskVillageHouses(level, server); return }
  if (k === 'village_fountain') { rrpgTaskVillageFountain(level); return }
  if (k === 'village_portal') { rrpgTaskVillagePortal(level, server, task.which); return }
  if (k === 'village_dummy_yard') { rrpgTaskVillageDummyYard(level, server); return }
  if (k === 'village_rocks') { rrpgTaskVillageRocks(level); return }
  if (k === 'village_trees') { rrpgTaskVillageTrees(level); return }
  if (k === 'village_flowers') { rrpgTaskVillageFlowers(level); return }
  if (k === 'adventure_gate') { rrpgTaskAdventureGate(level, server); return }
  if (k === 'pond_decor') { rrpgTaskPondDecor(level); return }
  if (k === 'road_bridges') { rrpgBuildRoadBridges(level); return }
  if (k === 'gorge_bridges') { rrpgTaskGorgeBridges(level); return }
  if (k === 'gate') { rrpgTaskGate(level, server, task.idx); return }
  if (k === 'road_lanterns') { rrpgTaskRoadLanterns(level); return }
  if (k === 'zone') { rrpgTaskZone(level, task.idx); return }
  if (k === 'boss_pad') { rrpgTaskBossPad(level); return }
  if (k === 'east_dock') { rrpgTaskEastDock(level); return }
}

// ══════════════════════════════════════════════════════════════
// 안전구역 섬(모험가 마을) 건설 — 2026-12-23
//   · 중앙 광장(반경 7) = 스폰 지점. 스폰 반경 5블록 안에는 바닥 돌 외 아무것도 놓지 않는다.
//   · 동쪽 = 모험 대륙 출발 포탈 / 서쪽 = 생활 월드 귀환 포탈 / 북쪽 = 훈련 허수아비 구역
//   · 남쪽 외곽(+25) = 작은 우물·분수대 / 네 모서리 = 대장간·잡화 상점·여관·약초 상점
//   · 좌표·배치는 전부 RRPG_World_Shared STARTER.safeIsland 에서 온다.
// ══════════════════════════════════════════════════════════════

// ── 작업: 랜턴 기둥 (광장 모서리 4 + 길가 16) ─────────────────
function rrpgTaskVillageLamps(level) {
  var top = RRPG_TOP_Y, vx = RRPG_VILLAGE_X, vz = RRPG_VILLAGE_Z
  var lamps = RRPG_SAFE_ISLAND.lamps || []
  for (var i = 0; i < lamps.length; i++) {
    var px = vx + lamps[i][0], pz = vz + lamps[i][1]
    rrpgPlaceId(level, px, top + 1, pz, 'minecraft:stone_bricks')
    rrpgPlaceId(level, px, top + 2, pz, 'minecraft:stone_bricks')
    rrpgPlaceId(level, px, top + 3, pz, 'minecraft:chiseled_stone_bricks')
    rrpgPlaceId(level, px, top + 4, pz, 'minecraft:lantern')
  }
}

// ── 작업: 벤치 (광장 가장자리 나무 계단 의자) ──────────────────
function rrpgTaskVillageBenches(level) {
  var top = RRPG_TOP_Y, vx = RRPG_VILLAGE_X, vz = RRPG_VILLAGE_Z
  var list = RRPG_SAFE_ISLAND.benches || []
  for (var i = 0; i < list.length; i++) {
    rrpgPlace(level, vx + list[i][0], top + 1, vz + list[i][1], 'minecraft:spruce_stairs[facing=' + list[i][2] + ']')
  }
}

// ── 작업: 안내 표지판 — v13 전면 폐지 (표지판 0기) ──────────────

var RRPG_HOUSE_PROPS = {
  smith: [[-1, -1, 'minecraft:anvil'], [1, -1, 'minecraft:smithing_table'], [-1, 1, 'minecraft:grindstone'], [1, 1, 'minecraft:stonecutter'], [0, -1, 'minecraft:barrel'], [0, 1, 'minecraft:lantern']],
  store: [[-1, -1, 'minecraft:barrel'], [1, -1, 'minecraft:chest'], [-1, 1, 'minecraft:barrel'], [1, 1, 'minecraft:crafting_table'], [0, 1, 'minecraft:lantern']],
  inn: [[-1, -1, 'minecraft:barrel'], [1, -1, 'minecraft:hay_block'], [-1, 1, 'minecraft:barrel'], [1, 1, 'minecraft:smoker'], [0, 1, 'minecraft:lantern']],
  alchemy: [[-1, -1, 'minecraft:brewing_stand'], [1, -1, 'minecraft:cauldron'], [-1, 1, 'minecraft:barrel'], [1, 1, 'minecraft:flower_pot'], [0, 1, 'minecraft:lantern']]
}
function rrpgTaskVillageHouses(level, server) {
  var vx = RRPG_VILLAGE_X, vz = RRPG_VILLAGE_Z
  var list = RRPG_SAFE_ISLAND.houses || []
  for (var i = 0; i < list.length; i++) rrpgBuildVillageHouse(level, vx + list[i].dx, vz + list[i].dz, list[i])
}
function rrpgBuildVillageHouse(level, cx, cz, h) {
  var top = RRPG_TOP_Y
  var dx, dz, y, r
  // 바닥 7×7 (y=64) — 바닥 블록은 safeIslandSurfaceId 와 같은 값
  for (dx = -3; dx <= 3; dx++) {
    for (dz = -3; dz <= 3; dz++) rrpgPlaceId(level, cx + dx, top, cz + dz, h.floor)
  }
  // 벽 4면 + 모서리 기둥 (y=65..68), 안쪽 면 가운데 1×2칸 문, 양옆 면 가운데 높이 창문
  for (y = 1; y <= 4; y++) {
    for (dx = -3; dx <= 3; dx++) {
      for (dz = -3; dz <= 3; dz++) {
        var edgeX = (dx === -3 || dx === 3)
        var edgeZ = (dz === -3 || dz === 3)
        if (!edgeX && !edgeZ) continue
        if (edgeX && edgeZ) { rrpgPlaceId(level, cx + dx, top + y, cz + dz, h.post); continue }
        var doorHere = false
        if (h.door === 'east' && dx === 3 && dz === 0) doorHere = true
        else if (h.door === 'west' && dx === -3 && dz === 0) doorHere = true
        else if (h.door === 'south' && dz === 3 && dx === 0) doorHere = true
        else if (h.door === 'north' && dz === -3 && dx === 0) doorHere = true
        if (doorHere && y <= 2) continue
        if (y === 2 && !doorHere && ((dx === 0 && edgeZ) || (dz === 0 && edgeX))) {
          rrpgPlaceId(level, cx + dx, top + y, cz + dz, 'minecraft:glass_pane')
          continue
        }
        rrpgPlaceId(level, cx + dx, top + y, cz + dz, h.wall)
      }
    }
  }
  // 문 앞 바깥 랜턴 (바닥 위 y=65)
  var lx = cx, lz = cz
  if (h.door === 'east') lx = cx + 4
  else if (h.door === 'west') lx = cx - 4
  else if (h.door === 'south') lz = cz + 4
  else if (h.door === 'north') lz = cz - 4
  rrpgPlaceId(level, lx, top + 1, lz, 'minecraft:lantern')
  // 계단식 지붕 7×7 → 5×5 → 3×3 → 1×1 (y=69..72)
  var ry = top + 5
  for (r = 3; r >= 0; r--) {
    for (dx = -r; dx <= r; dx++) {
      for (dz = -r; dz <= r; dz++) rrpgPlaceId(level, cx + dx, ry, cz + dz, h.roof)
    }
    ry++
  }
  // 실내 소품 (y=65)
  var props = RRPG_HOUSE_PROPS[h.kind] || []
  for (var p = 0; p < props.length; p++) rrpgPlaceId(level, cx + props[p][0], top + 1, cz + props[p][1], props[p][2])
}

// ── 작업: 남쪽 외곽 우물·분수대 (스폰 광장에서 25블록) ─────────
function rrpgTaskVillageFountain(level) {
  var top = RRPG_TOP_Y
  var fx = RRPG_VILLAGE_X + RRPG_SAFE_ISLAND.fountain.dx
  var fz = RRPG_VILLAGE_Z + RRPG_SAFE_ISLAND.fountain.dz
  var br = RRPG_SAFE_ISLAND.fountain.basinR
  var dx, dz, r2
  for (dx = -4; dx <= 4; dx++) {
    for (dz = -4; dz <= 4; dz++) {
      r2 = dx * dx + dz * dz
      if (r2 === 0) continue
      if (r2 <= 4.0) rrpgPlaceId(level, fx + dx, top + 1, fz + dz, 'minecraft:water')
      else if (r2 <= br * br + 0.6) rrpgPlaceId(level, fx + dx, top + 1, fz + dz, 'minecraft:stone_bricks')
    }
  }
  rrpgPlaceId(level, fx, top + 1, fz, 'minecraft:polished_andesite')
  rrpgPlaceId(level, fx, top + 2, fz, 'minecraft:chiseled_stone_bricks')
  rrpgPlaceId(level, fx, top + 3, fz, 'minecraft:sea_lantern')
}

// ── 작업: 동쪽 모험 대륙 출발 포탈 · 서쪽 생활 월드 귀환 포탈 아치 ──
function rrpgTaskVillagePortal(level, server, which) {
  var top = RRPG_TOP_Y, vx = RRPG_VILLAGE_X, vz = RRPG_VILLAGE_Z
  var pc = (which === 'home') ? RRPG_SAFE_ISLAND.homePortal : RRPG_SAFE_ISLAND.portal
  var gx = vx + pc.dx, gz = vz + pc.dz
  if (which === 'home') {
    rrpgArchGate(level, gx, gz, false, top, 4,
      ['minecraft:chiseled_stone_bricks', 'minecraft:mossy_stone_bricks', 'minecraft:stone_bricks', 'minecraft:mossy_stone_bricks'],
      'minecraft:stone_bricks', 'minecraft:mossy_stone_bricks')
  } else {
    rrpgArchGate(level, gx, gz, false, top, 4,
      ['minecraft:chiseled_stone_bricks', 'minecraft:stone_bricks', 'minecraft:stone_bricks', 'minecraft:mossy_stone_bricks'],
      'minecraft:stone_bricks', 'minecraft:mossy_stone_bricks')
  }
}

// ── 작업: 북쪽 훈련 허수아비 구역 (울타리 마당 · 건초 더미) ──
function rrpgTaskVillageDummyYard(level, server) {
  var top = RRPG_TOP_Y, vx = RRPG_VILLAGE_X, vz = RRPG_VILLAGE_Z
  var yd = RRPG_SAFE_ISLAND.dummy.yard
  var x, z
  for (x = yd.x0; x <= yd.x1; x++) {
    for (z = yd.z0; z <= yd.z1; z++) {
      var isFence = (x === yd.x0 || x === yd.x1 || z === yd.z0 || z === yd.z1)
      if (!isFence) continue
      // 남쪽(z1) 가운데 3칸은 입구로 열어 둔다
      if (z === yd.z1 && x >= -1 && x <= 1) continue
      rrpgPlaceId(level, vx + x, top + 1, vz + z, 'minecraft:oak_fence')
    }
  }
  // 건초 더미 표적 4곳 (모서리 안쪽)
  var hays = [[yd.x0 + 2, yd.z0 + 2], [yd.x1 - 2, yd.z0 + 2], [yd.x0 + 2, yd.z1 - 2], [yd.x1 - 2, yd.z1 - 2]]
  for (var i = 0; i < hays.length; i++) {
    rrpgPlaceId(level, vx + hays[i][0], top + 1, vz + hays[i][1], 'minecraft:hay_block')
    if (i < 2) rrpgPlaceId(level, vx + hays[i][0], top + 2, vz + hays[i][1], 'minecraft:hay_block')
  }
}

// ── 작업: 마을 나무 (벚꽃 4 + 참나무 8) ────────────────────────
function rrpgTaskVillageTrees(level) {
  var top = RRPG_TOP_Y, vx = RRPG_VILLAGE_X, vz = RRPG_VILLAGE_Z
  var list = RRPG_SAFE_ISLAND.trees || []
  for (var i = 0; i < list.length; i++) {
    var t = list[i], tx = vx + t.dx, tz = vz + t.dz
    rrpgPlaceId(level, tx, top, tz, 'minecraft:rooted_dirt')
    if (t.kind === 'cherry') rrpgTreeCherry(level, tx, tz, top, t.h)
    else if (t.kind === 'birch') rrpgTreeBirch(level, tx, tz, top, t.h)
    else rrpgTreeSmallOak(level, tx, tz, top, t.h)
  }
}

// ── 작업: 꽃단 (잔디 위 · 위가 빈 칸에만) ──────────────────────
function rrpgTaskVillageFlowers(level) {
  var top = RRPG_TOP_Y, vx = RRPG_VILLAGE_X, vz = RRPG_VILLAGE_Z
  var list = RRPG_SAFE_ISLAND.flowers || []
  var ids = ['minecraft:poppy', 'minecraft:dandelion', 'minecraft:azure_bluet', 'minecraft:oxeye_daisy', 'minecraft:cornflower', 'minecraft:allium']
  var clearR = RRPG_SAFE_ISLAND.plazaR + 0.5
  for (var i = 0; i < list.length; i++) {
    var cx = vx + list[i][0], cz = vz + list[i][1]
    for (var t = 0; t < 10; t++) {
      var fx = cx + Math.floor(rrpgRnd() * 5) - 2
      var fz = cz + Math.floor(rrpgRnd() * 5) - 2
      if (rrpgBlockIdAt(level, fx, top, fz) !== 'minecraft:grass_block') continue
      var above = rrpgBlockIdAt(level, fx, top + 1, fz)
      if (above && above !== 'minecraft:air' && above !== 'minecraft:cave_air') continue
      var ex = fx - vx, ez = fz - vz
      if (ex * ex + ez * ez <= clearR * clearR) continue
      rrpgPlaceId(level, fx, top + 1, fz, ids[Math.floor(rrpgRnd() * ids.length)])
    }
  }
}

// ── 작업: 해안 자갈·바위 곶 바위 더미 (자연스러운 바위 곶 디테일) ──
//   · 좌표는 STARTER.safeIsland.rocks · 모두 해안에서 6블록 이상 안쪽, 시설과 겹치지 않는다
function rrpgTaskVillageRocks(level) {
  var top = RRPG_TOP_Y, vx = RRPG_VILLAGE_X, vz = RRPG_VILLAGE_Z
  var list = RRPG_SAFE_ISLAND.rocks || []
  var ids = ['minecraft:cobblestone', 'minecraft:stone', 'minecraft:mossy_cobblestone', 'minecraft:andesite']
  for (var i = 0; i < list.length; i++) {
    var rx = vx + list[i].dx, rz = vz + list[i].dz
    rrpgPlaceId(level, rx, top + 1, rz, ids[i % ids.length])
    rrpgPlaceId(level, rx + 1, top + 1, rz, ids[(i + 1) % ids.length])
    rrpgPlaceId(level, rx, top + 2, rz, ids[(i + 2) % ids.length])
    rrpgPlaceId(level, rx - 1, top + 1, rz + 1, ids[(i + 3) % ids.length])
    rrpgPlaceId(level, rx, top + 1, rz - 1, ids[(i + 1) % ids.length])
    if (list[i].kind === 'stone') rrpgPlaceId(level, rx + 1, top + 2, rz - 1, 'minecraft:stone')
  }
}

// ── 작업: 모험 대륙 도착 관문 (v14 시작 지점 -497,68,269 · 시작의 섬 메인 도로 출발점) ──
function rrpgTaskAdventureGate(level, server) {
  var g = RRPG_SAFE_ISLAND.gate
  if (!g) return
  var gx = g.x, gz = g.z
  var dx, dz
  // 10×11 도착 마당 — 지형 높이를 따라 돌바닥 (가운데 줄 = stone_bricks, 양옆 = polished_andesite)
  // 2026-12-27 도로 확장(+6칸) — 마당을 도로 전체 폭(±5)을 덮는 10×11 로 넓혀 도로 끝과 깔끔하게 만난다
  for (dx = -4; dx <= 5; dx++) {
    for (dz = -5; dz <= 5; dz++) {
      var x = gx + dx, z = gz + dz
      var h = rrpgHeightAt(x, z)
      var padId = (dz >= -1 && dz <= 1) ? 'minecraft:stone_bricks' : 'minecraft:polished_andesite'
      rrpgPlaceId(level, x, h, z, padId)
    }
  }
  var baseY = rrpgGateBaseY(gx, gz, false)
  // v14: 아치 반폭 동적 — 메인 간선이 바로 곁을 지나므로 기둥이 도로 가장자리 밖(여유 ≥1칸)에 서는 반폭을 고른다
  var span = rrpgAdventureGateSpan(gx, gz)
  rrpgArchGate(level, gx, gz, false, baseY, 4,
    ['minecraft:chiseled_stone_bricks', 'minecraft:stone_bricks', 'minecraft:stone_bricks', 'minecraft:mossy_stone_bricks'],
    'minecraft:stone_bricks', 'minecraft:mossy_stone_bricks', span)
  rrpgReserve(gx, gz, span + 2)
}

// ── 작업: 연못 장식 (수련잎 · 사탕수수) — v13 연못은 수면이 각자 다르다(floor(wl)) ──────
function rrpgNearWaterCol(x, z) {
  return rrpgWaterYAt(x + 1, z) >= 0 || rrpgWaterYAt(x - 1, z) >= 0 ||
    rrpgWaterYAt(x, z + 1) >= 0 || rrpgWaterYAt(x, z - 1) >= 0
}

function rrpgTaskPondDecor(level) {
  var ps = RRPG_W.STARTER.ponds
  var i, x, z, wl
  for (i = 0; i < ps.length; i++) {
    var p = ps[i]
    var x0 = Math.floor(p.x - p.rx - 1), x1 = Math.ceil(p.x + p.rx + 1)
    var z0 = Math.floor(p.z - p.rz - 1), z1 = Math.ceil(p.z + p.rz + 1)
    for (x = x0; x <= x1; x++) {
      for (z = z0; z <= z1; z++) {
        // 도로 나무 다리가 덮는 물 칸에는 수초를 심지 않는다
        if (RRPG_W.starterRoadDistance(x, z) <= 1.2) continue
        wl = rrpgWaterYAt(x, z)
        if (wl < 0) continue
        var isPond = (RRPG_W.starterPondE(x, z) < 1.0)
        if (isPond) {
          var lilyRate = (i >= 4) ? 0.10 : 0.055
          if (rrpgHash2(x + 31, z - 17) < lilyRate) rrpgPlaceId(level, x, wl + 1, z, 'minecraft:lily_pad')
        }
      }
    }
    // 연못가 사탕수수 (물이 닿은 모래·흙 가장자리)
    for (x = x0 - 2; x <= x1 + 2; x++) {
      for (z = z0 - 2; z <= z1 + 2; z++) {
        if (RRPG_W.starterRoadDistance(x, z) <= 1.2) continue
        if (rrpgWaterYAt(x, z) >= 0) continue
        if (!rrpgNearWaterCol(x, z)) continue
        var hh = rrpgHeightAt(x, z)
        var sf = rrpgSurfaceId(x, z, hh)
        if ((sf === 'minecraft:sand' || sf === 'minecraft:dirt' || sf === 'minecraft:mud') && rrpgHash2(x + 13, z + 7) < 0.10) {
          if (rrpgBlockIdAt(level, x, hh + 1, z) === 'minecraft:air') {
            rrpgPlaceId(level, x, hh + 1, z, 'minecraft:sugar_cane')
            rrpgPlaceId(level, x, hh + 2, z, 'minecraft:sugar_cane')
          }
        }
      }
    }
  }
  // 개울가에도 사탕수수·수련잎 몇 개
  var st = RRPG_W.STARTER.stream
  for (i = 0; i < st.length - 1; i++) {
    var ax = st[i][0], az = st[i][1], bx = st[i + 1][0], bz = st[i + 1][1]
    var steps = Math.floor(Math.sqrt((bx - ax) * (bx - ax) + (bz - az) * (bz - az)) * 2)
    for (var s = 1; s < steps; s++) {
      var t = s / steps
      var cx = Math.round(ax + (bx - ax) * t), cz = Math.round(az + (bz - az) * t)
      for (var ox = -3; ox <= 3; ox++) {
        for (var oz = -3; oz <= 3; oz++) {
          var wx = cx + ox, wz = cz + oz
          if (RRPG_W.starterRoadDistance(wx, wz) <= 1.2) continue
          wl = rrpgWaterYAt(wx, wz)
          if (wl < 0) continue
          if (RRPG_W.starterPondE(wx, wz) < 1.0) continue
          if (rrpgHash2(wx + 41, wz + 5) < 0.02) rrpgPlaceId(level, wx, wl + 1, wz, 'minecraft:lily_pad')
        }
      }
    }
  }
}

// ── 작업: 구간 경계 관문 ─────────────────────────────────────
function rrpgGateSpan(g) {
  // 2026-12-27 도로 확장(+6칸) — 아치 기둥이 도로 가장자리 밖(여유 0.5칸 이상) 에 오는 가장 짧은 반폭을 찾는다
  // v16: 관문이 선 도로(g.road)의 반폭을 기준으로 시작한다(옛 'main' 고정 이름 제거).
  var hw = 4.7
  if (RRPG_W && RRPG_W.roadHalfWidthOf) {
    var gk = (g && g.road) ? String(g.road) : ''
    var ghalf = gk ? RRPG_W.roadHalfWidthOf(gk) : 0
    if (ghalf > 0) hw = ghalf
  }
  var base = Math.max(3, Math.ceil(hw + 0.6))
  if (!RRPG_W || !RRPG_W.starterRoadDistance) return base
  for (var s = base; s <= base + 6; s++) {
    var ax = g.alongZ ? g.x - s : g.x, az = g.alongZ ? g.z : g.z - s
    var bx = g.alongZ ? g.x + s : g.x, bz = g.alongZ ? g.z : g.z + s
    if (RRPG_W.starterRoadDistance(ax, az) > 0.9 && RRPG_W.starterRoadDistance(bx, bz) > 0.9 &&
        rrpgHeightAt(ax, az) >= 64 && rrpgHeightAt(bx, bz) >= 64) return s
  }
  return base
}
// ── v14 도로 위 건축물 0 도우미 ────────────────────────────────
//   점 (x,z) 가 도로 가장자리에서 half+1칸 이상 떨어져 있는가 — 크기 half 반경의 구조물은 이 검사를 통과할 때만 짓는다.
function rrpgRoadClearFor(x, z, half) {
  var w = RRPG_W
  if (!w || !w.starterRoadDistance) return true
  return w.starterRoadDistance(x, z) >= half + 1.0
}
// 모험 대륙 도착 관문(시작 지점) 아치 반폭 — 기둥 두 곳(상·하) 모두 도로 가장자리 밖(여유 ≥1칸)에 오는 가장 짧은 반폭
function rrpgAdventureGateSpan(gx, gz) {
  var w = RRPG_W
  if (!w || !w.starterRoadDistance) return 6
  for (var s = 6; s <= 11; s++) {
    if (w.starterRoadDistance(gx, gz - s) >= 1.0 && w.starterRoadDistance(gx, gz + s) >= 1.0 &&
        rrpgHeightAt(gx, gz - s) >= 64 && rrpgHeightAt(gx, gz + s) >= 64) return s
  }
  return 6
}

function rrpgTaskGate(level, server, idx) {
  var g = RRPG_W.STARTER.gates[idx]
  var st = RRPG_GATE_STYLES[idx] || RRPG_GATE_STYLES[0]
  var baseY = rrpgGateBaseY(g.x, g.z, g.alongZ)
  // 아치 기둥을 확장된 도로 가장자리 밖으로 옮긴다 (v13: ±6 ~ ±7)
  var span = rrpgGateSpan(g)
  rrpgArchGate(level, g.x, g.z, g.alongZ, baseY, 4, st.pillar, st.beam, st.beamEdge, span)
  rrpgReserve(g.x, g.z, span + 2)
}

// ── 작업: 길가 랜턴 (구간별 기둥·등 색) ─────────────────────
function rrpgTaskRoadLanterns(level) {
  var w = RRPG_W
  // 모든 도로(간선 + 갈래길·순환길·해안길·보스 텔포진 길)에 구역별 랜턴 기둥 — 도로가 늘어난 만큼 전 도로를 돈다.
  var lanes = []
  var rname, step
  for (rname in w.STARTER.roads) {
    step = (rname === 'main') ? 34 : 30
    if (rname === 'swampBoardwalk') step = 12
    lanes.push({ name: rname, step: step })
  }
  var li, i
  for (li = 0; li < lanes.length; li++) {
    var rd = w.STARTER.roads[lanes[li].name]
    if (!rd) continue
    var pts = rd.pts
    var side = 1
    var nextAt = lanes[li].step * 0.5
    var walked = 0
    for (i = 0; i < pts.length - 1; i++) {
      var ax = pts[i][0], az = pts[i][1], bx = pts[i + 1][0], bz = pts[i + 1][1]
      var vx = bx - ax, vz = bz - az
      var len = Math.sqrt(vx * vx + vz * vz)
      if (len < 0.001) continue
      while (nextAt <= walked + len) {
        var t = (nextAt - walked) / len
        var px = ax + vx * t, pz = az + vz * t
        var nx = -vz / len, nz = vx / len
        // 2026-12-27 도로 확장 — 랜턴을 확장된 도로 가장자리 밖 1.3블록 (반경 + 1.3) 에 세운다
        var halfW = (typeof rd.half === 'number') ? rd.half : (rd.width + 3)
        var off = (halfW + 1.3) * side
        side = -side
        var lx = Math.round(px + nx * off), lz = Math.round(pz + nz * off)
        nextAt += lanes[li].step
        if (!w.insideIsland(rrpgStarterIsland(), lx, lz)) continue
        var h = rrpgHeightAt(lx, lz)
        if (h < 64) continue
        if (w.starterRoadDistance(lx, lz) <= 0.7) continue
        if (w.starterStreamDistance(lx, lz) <= 3.2) continue
        if (w.starterPondE(lx, lz) <= 1.3) continue
        if (rrpgInCampCell(lx, lz)) continue
        var dxv = lx - RRPG_VILLAGE_X, dzv = lz - RRPG_VILLAGE_Z
        if (dxv * dxv + dzv * dzv <= 46 * 46) continue
        if (!rrpgReservedFree(lx, lz, 1.2)) continue
        var zn = w.starterZoneOf(lx, lz)
        var postId = 'minecraft:oak_log'
        var lightId = 'minecraft:lantern'
        if (zn === 2) { postId = 'minecraft:stone_bricks'; lightId = 'minecraft:lantern' }
        else if (zn === 3) { postId = 'minecraft:spruce_log'; lightId = 'minecraft:lantern' }
        else if (zn >= 4) { postId = 'minecraft:deepslate_tiles'; lightId = 'minecraft:soul_lantern' }
        rrpgPlaceId(level, lx, h + 1, lz, postId)
        rrpgPlaceId(level, lx, h + 2, lz, lightId)
        rrpgReserve(lx, lz, 1.6)
      }
      walked += len
    }
  }
}

// ── 작업: 사냥터별 랜드마크 ───────────────────────────────────
function rrpgPlaceFixedTree(level, kind, x, z, trunkH, lush) {
  if (!rrpgTreeSpotOk(x, z, 2.2)) return false
  var h = rrpgHeightAt(x, z)
  if (kind === 'cherry') rrpgTreeCherry(level, x, z, h, trunkH)
  else if (kind === 'birch') rrpgTreeBirch(level, x, z, h, trunkH, lush)
  else if (kind === 'oak') rrpgTreeSmallOak(level, x, z, h, trunkH, lush)
  else if (kind === 'spruce') rrpgTreeSpruce(level, x, z, h, trunkH)
  else if (kind === 'dead') rrpgTreeDead(level, x, z, h, trunkH)
  else return false
  rrpgReserve(x, z, 3, 'small')
  return true
}

function rrpgPlaceBigTreeFixed(level, kind, x, z, trunkH, lush) {
  if (!rrpgTreeSpotOk(x, z, 3) || !rrpgTreeSpotOk(x + 1, z, 3) || !rrpgTreeSpotOk(x, z + 1, 3) || !rrpgTreeSpotOk(x + 1, z + 1, 3)) return false
  var h = rrpgHeightAt(x, z)
  if (kind === 'dark') rrpgBigTree(level, x, z, h, trunkH, 'minecraft:dark_oak_log', 'minecraft:dark_oak_leaves')
  else if (kind === 'birch') rrpgBigTree(level, x, z, h, trunkH, 'minecraft:birch_log', 'minecraft:birch_leaves', lush)
  else if (kind === 'spruce') rrpgBigSpruceTree(level, x, z, trunkH)
  else rrpgBigTree(level, x, z, h, trunkH, 'minecraft:oak_log', 'minecraft:oak_leaves', lush)
  rrpgReserve(x, z, 4.5, 'big')
  return true
}

function rrpgFlowerCluster(level, cx, cz, rad, count, flowerIds, zone) {
  for (var t = 0; t < count; t++) {
    var ox = Math.floor(rrpgRnd() * (rad * 2 + 1)) - rad
    var oz = Math.floor(rrpgRnd() * (rad * 2 + 1)) - rad
    var fx = cx + ox, fz = cz + oz
    if (!rrpgPlantableCell(fx, fz)) continue
    // 구역 혼합 방지 — 꽃밭 반경이 구역 경계를 넘지 않게 (zone 을 넘긴 호출만 검사)
    if (typeof zone === 'number' && RRPG_W && RRPG_W.starterZoneMarginOk && !RRPG_W.starterZoneMarginOk(fx, fz, zone, 1)) continue
    rrpgPlaceId(level, fx, rrpgHeightAt(fx, fz) + 1, fz, flowerIds[Math.floor(rrpgRnd() * flowerIds.length)])
  }
}

// ── 거대 나무(2×2 굵은 기둥) 도우미 — 숲·어두운 숲에 섞어 심는다 ──
function rrpgBigSpruceTree(level, x, z, trunkH) {
  var h1 = rrpgHeightAt(x, z), h2 = rrpgHeightAt(x + 1, z), h3 = rrpgHeightAt(x, z + 1), h4 = rrpgHeightAt(x + 1, z + 1)
  var baseY = Math.max(Math.max(h1, h2), Math.max(h3, h4))
  var topY = baseY + rrpgGiantTrunkH(trunkH, 12)
  rrpgTrunkColumn(level, x, z, h1, topY, 'minecraft:spruce_log')
  rrpgTrunkColumn(level, x + 1, z, h2, topY, 'minecraft:spruce_log')
  rrpgTrunkColumn(level, x, z + 1, h3, topY, 'minecraft:spruce_log')
  rrpgTrunkColumn(level, x + 1, z + 1, h4, topY, 'minecraft:spruce_log')
  var layer, y, rad, dx, dz, adx, adz
  // 잎은 지표+5 위부터 — 수관은 꼭대기 7층만 (2026-12-26)
  for (layer = 0; layer < 7; layer++) {
    y = topY - layer
    rad = 1 + Math.floor(layer * 0.62)
    if (rad > 6) rad = 6
    if (layer % 2 === 1) rad = rad - 1
    if (rad < 1) rad = 1
    for (dx = -rad; dx <= 1 + rad; dx++) {
      for (dz = -rad; dz <= 1 + rad; dz++) {
        adx = dx < 0 ? -dx : (dx > 1 ? dx - 1 : 0)
        adz = dz < 0 ? -dz : (dz > 1 ? dz - 1 : 0)
        if (adx + adz > rad + 1) continue
        if (dx >= 0 && dx <= 1 && dz >= 0 && dz <= 1) continue
        if (rrpgHash3(x + dx, y, z + dz) < 0.10) continue
        rrpgPlaceId(level, x + dx, y, z + dz, 'minecraft:spruce_leaves')
      }
    }
  }
  rrpgPlaceId(level, x, topY + 1, z, 'minecraft:spruce_leaves')
  rrpgPlaceId(level, x + 1, topY + 1, z, 'minecraft:spruce_leaves')
  rrpgPlaceId(level, x, topY + 1, z + 1, 'minecraft:spruce_leaves')
  rrpgPlaceId(level, x + 1, topY + 1, z + 1, 'minecraft:spruce_leaves')
  rrpgPlaceId(level, x, topY + 2, z, 'minecraft:spruce_leaves')
}

function rrpgTryBigTreeKind(level, x, z, kind, trunkH, lush) {
  var ok = rrpgTreeSpotOk(x + 1, z, 2.2) && rrpgTreeSpotOk(x, z + 1, 2.2) && rrpgTreeSpotOk(x + 1, z + 1, 2.2)
  var h1 = rrpgHeightAt(x, z), h2 = rrpgHeightAt(x + 1, z), h3 = rrpgHeightAt(x, z + 1), h4 = rrpgHeightAt(x + 1, z + 1)
  if (!ok) return false
  var mx = Math.max(Math.max(h1, h2), Math.max(h3, h4)), mn = Math.min(Math.min(h1, h2), Math.min(h3, h4))
  if (mx - mn > 2) return false
  if (kind === 'dark') rrpgBigTree(level, x, z, h1, trunkH, 'minecraft:dark_oak_log', 'minecraft:dark_oak_leaves')
  else if (kind === 'birch') rrpgBigTree(level, x, z, h1, trunkH, 'minecraft:birch_log', 'minecraft:birch_leaves', lush)
  else if (kind === 'spruce') rrpgBigSpruceTree(level, x, z, trunkH)
  else rrpgBigTree(level, x, z, h1, trunkH, 'minecraft:oak_log', 'minecraft:oak_leaves', lush)
  return true
}

// ── 늪지(4구역) 덩굴 낀 늪지 나무 — 큰 나무 캐노피 아래로 늘어진 덩굴(동굴 덩굴 식물) ──
function rrpgSwampVines(level, x, z, trunkH) {
  var h = rrpgHeightAt(x, z)
  if (h < 64) return
  var topY = h + trunkH
  var offs = [[-3, 0], [3, 0], [0, -3], [0, 3], [-2, 2], [2, -2], [2, 2], [-2, -2], [-4, 0], [4, 0], [0, -4], [0, 4], [-4, 2], [4, -2], [2, 4], [-2, -4], [-3, 2], [3, -2], [2, 3], [-2, -3]]
  var i, k, vx, vz, len, vy
  for (i = 0; i < offs.length; i++) {
    vx = x + offs[i][0]; vz = z + offs[i][1]
    if (rrpgHeightAt(vx, vz) < 64) continue
    // 2026-12-27 도로 확장 — 도로 위로 늘어지는 덩굴은 벗긴다 (도로 침범 0)
    if (RRPG_W && RRPG_W.starterRoadDistance && RRPG_W.starterRoadDistance(vx, vz) <= 1.0) continue
    len = 1 + Math.floor(rrpgHash2(vx * 5 + 3, vz * 7 - 1) * 3)
    for (k = 0; k < len; k++) {
      vy = topY - 3 - k
      if (vy <= h + 4) break   // 덩굴도 지표+5 아래로 늘어지지 않게 (2026-12-26)
      if (k > 1 && rrpgHash2(vx + k * 11, vz - k * 7) < 0.45) break
      rrpgPlaceId(level, vx, vy, vz, 'minecraft:cave_vines_plant[berries=false]')
    }
  }
}

// ── 늪지(4구역) 덩굴 낀 늪지 버드나무 — 2×2 굵은 기둥 + 넓은 수관 + 늘어진 덩굴 ──
function rrpgSwampWillow(level, x, z, trunkH) {
  var h1 = rrpgHeightAt(x, z), h2 = rrpgHeightAt(x + 1, z), h3 = rrpgHeightAt(x, z + 1), h4 = rrpgHeightAt(x + 1, z + 1)
  var baseY = Math.max(Math.max(h1, h2), Math.max(h3, h4))
  var topY = baseY + rrpgGiantTrunkH(trunkH, 10)
  rrpgTrunkColumn(level, x, z, h1, topY, 'minecraft:dark_oak_log')
  rrpgTrunkColumn(level, x + 1, z, h2, topY, 'minecraft:dark_oak_log')
  rrpgTrunkColumn(level, x, z + 1, h3, topY, 'minecraft:dark_oak_log')
  rrpgTrunkColumn(level, x + 1, z + 1, h4, topY, 'minecraft:dark_oak_log')
  rrpgBigOakLayer(level, x, z, topY - 2, topY, 6, 'minecraft:oak_leaves', 0.16)
  rrpgBigOakLayer(level, x, z, topY - 1, topY, 6, 'minecraft:oak_leaves', 0.14)
  rrpgBigOakLayer(level, x, z, topY, topY, 5, 'minecraft:oak_leaves', 0.14)
  rrpgBigOakLayer(level, x, z, topY + 1, topY, 4, 'minecraft:oak_leaves', 0.12)
  rrpgBigOakLayer(level, x, z, topY + 2, topY, 2, 'minecraft:oak_leaves', 0.10)
  rrpgSwampVines(level, x, z, rrpgGiantTrunkH(trunkH, 10) + 1)
  rrpgReserve(x, z, 5.5)
  return true
}

// ── 숲(2구역) 열린 쉼터 — 나무 바닥 · 기둥 4개 · 양털 천막 지붕 (벽·문 없음, 지나다니는 통로) ──
function rrpgBuildForestShelter(level, cx, cz) {
  var h = rrpgHeightAt(cx, cz)
  var dx, dz, x, z, gh, i
  if (h < 64) return false
  for (dx = -2; dx <= 2; dx++) {
    for (dz = -2; dz <= 2; dz++) {
      x = cx + dx; z = cz + dz
      gh = rrpgHeightAt(x, z)
      if (gh < 64) continue
      if (gh === h) rrpgPlaceId(level, x, h, z, 'minecraft:mossy_cobblestone')
    }
  }
  var posts = [[-2, -2], [2, -2], [-2, 2], [2, 2]]
  for (i = 0; i < posts.length; i++) {
    x = cx + posts[i][0]; z = cz + posts[i][1]
    rrpgPlaceId(level, x, h + 1, z, 'minecraft:oak_log')
    rrpgPlaceId(level, x, h + 2, z, 'minecraft:oak_log')
    rrpgPlaceId(level, x, h + 3, z, 'minecraft:oak_log')
  }
  for (dx = -2; dx <= 2; dx++) {
    for (dz = -2; dz <= 2; dz++) {
      var border = (dx === -2 || dx === 2 || dz === -2 || dz === 2)
      rrpgPlaceId(level, cx + dx, h + 4, cz + dz, border ? 'minecraft:moss_block' : 'minecraft:oak_planks')
    }
  }
  rrpgPlace(level, cx, h + 3, cz, 'minecraft:lantern[hanging=true]')
  rrpgPlaceId(level, cx + 1, h + 1, cz + 1, 'minecraft:barrel')
  rrpgPlace(level, cx - 1, h + 1, cz + 1, 'minecraft:oak_log[axis=x]')
  rrpgReserve(cx, cz, 4)
  return true
}

// ── 지형 테마 소품 ────────────────────────────────────────────
// 초원 건초더미 — 건초 블록 2~3개 + 울타리 기둥
function rrpgHayStack(level, x, z) {
  var h = rrpgHeightAt(x, z)
  if (h < 64) return
  rrpgPlaceId(level, x, h + 1, z, 'minecraft:hay_block')
  if (rrpgHash2(x + 4, z - 2) < 0.75) rrpgPlaceId(level, x + 1, rrpgHeightAt(x + 1, z) + 1, z, 'minecraft:hay_block')
  if (rrpgHash2(x - 3, z + 5) < 0.55) rrpgPlaceId(level, x, h + 2, z, 'minecraft:hay_block')
  if (rrpgHash2(x + 7, z + 7) < 0.6) rrpgPlaceId(level, x - 1, rrpgHeightAt(x - 1, z) + 1, z, 'minecraft:oak_fence')
}
// 숲 진달래 덤불 군락 — 진달래/꽃핀 진달래 + 이끼 카펫
function rrpgAzaleaCluster(level, x, z) {
  var offs = [[0, 0], [1, 0], [0, 1], [-1, 1], [1, -1]]
  for (var i = 0; i < offs.length; i++) {
    var bx = x + offs[i][0], bz = z + offs[i][1]
    if (!rrpgPlantableCell(bx, bz)) continue
    var hh = rrpgHash2(bx * 3 + 1, bz * 5 - 2)
    var id = hh < 0.42 ? 'minecraft:flowering_azalea' : (hh < 0.8 ? 'minecraft:azalea' : 'minecraft:moss_carpet')
    rrpgPlaceId(level, bx, rrpgHeightAt(bx, bz) + 1, bz, id)
  }
}
// 어두운 숲·늪지 버섯 군락 — 작은 버섯 + 이끼 카펫
function rrpgMushroomCluster(level, x, z) {
  var offs = [[0, 0], [1, 0], [0, 1], [-1, 0], [1, 1], [-1, -1], [2, 0]]
  for (var i = 0; i < offs.length; i++) {
    var bx = x + offs[i][0], bz = z + offs[i][1]
    if (!rrpgPlantableCell(bx, bz)) continue
    var hh = rrpgHash2(bx * 7 - 3, bz * 3 + 4)
    var id = hh < 0.45 ? 'minecraft:brown_mushroom' : (hh < 0.8 ? 'minecraft:red_mushroom' : 'minecraft:moss_carpet')
    rrpgPlaceId(level, bx, rrpgHeightAt(bx, bz) + 1, bz, id)
  }
}
// 늪지 진흙 패치 — 지표 블록을 진흙/맹그로브 뿌리로 바꿔 늪 바닥 느낌을 낸다 (높이 그대로)
function rrpgMudPatch(level, x, z) {
  var offs = [[0, 0], [1, 0], [0, 1], [-1, 0], [0, -1], [1, 1], [-1, 1]]
  for (var i = 0; i < offs.length; i++) {
    var bx = x + offs[i][0], bz = z + offs[i][1]
    if (!rrpgPlantableCell(bx, bz)) continue
    var hh = rrpgHash2(bx * 5 + 2, bz * 7 + 1)
    if (hh > 0.82) continue
    rrpgPlaceId(level, bx, rrpgHeightAt(bx, bz), bz, hh < 0.62 ? 'minecraft:mud' : 'minecraft:mangrove_roots')
  }
}
// 키 큰 식물(2칸) — 아래/위 반쪽을 함께 놓아야 사라지지 않는다
var RRPG_TALL_PLANTS = {
  'minecraft:sunflower': 1, 'minecraft:lilac': 1, 'minecraft:peony': 1,
  'minecraft:rose_bush': 1, 'minecraft:large_fern': 1, 'minecraft:tall_grass': 1
}
function rrpgPlacePlant(level, x, y, z, id) {
  if (RRPG_TALL_PLANTS[id]) {
    var above = rrpgBlockIdAt(level, x, y + 1, z)
    if (above && above !== 'minecraft:air' && above !== 'minecraft:cave_air') return false
    rrpgPlace(level, x, y, z, id + '[half=lower]')
    rrpgPlace(level, x, y + 1, z, id + '[half=upper]')
    return true
  }
  rrpgPlaceId(level, x, y, z, id)
  return true
}

// ── 작업: 구역 대표 랜드마크·테마 장식 (v13) ──────────────────────────────
//   1구역 초원: 정자 · 풍차 · 들꽃 군락 · 벚꽃 해안(+분홍 꽃잎) · 건초·울타리·들판 바위
//   2구역 숲: 보초탑 · 거울호수 선착장(나무 부두) · 거목·낙목·이끼 바위 · 진달래
//   3구역 어두운 숲: 이끼 제단 · 고대 석조 유적(무너진 회랑) · 이끼 연못 호박밭·잭오랜턴 · 버섯·이끼 바위
//   4구역 늪지: 고대 폐허 탑 2곳 · 덩굴 버드나무 3그루 · 거대 버섯 · 진흙·고목 · 고대 폐허 부두(동쪽 해안)
function rrpgTaskZone(level, idx) {
  var w = RRPG_W
  var lm = w.STARTER.landmarks || {}
  var i, j, k, t, px, pz, qx, qz, ox, oz, gh
  if (idx === 1) {
    // ── 1구역 초원 ──
    var gz = lm.gazebo || { x: -438, z: 366 }
    if (rrpgRoadClearFor(gz.x, gz.z, 4.5)) { rrpgBuildMeadowGazebo(level, gz.x, gz.z); rrpgReserve(gz.x, gz.z, 10) }   // 반경 10 = 구조물 3 + 거목 수관 7 — 나뭇잎이 구조물을 덮지 않게
    var wm = lm.windmill || { x: -272, z: 282 }
    if (rrpgRoadClearFor(wm.x, wm.z, 6.0) && rrpgRoadClearFor(wm.x + 6, wm.z + 2, 1.0) && rrpgRoadClearFor(wm.x - 6, wm.z + 2, 1.0)) {
      rrpgBuildMeadowWindmill(level, wm.x, wm.z)
      rrpgReserve(wm.x, wm.z, 13)
    }
    // 풍차 앞 울타리 마당 — 참나무 울타리 기둥 + 건초 더미 (도로·포켓 피함)
    var fencePts = [[-421, 306], [-420, 312], [-421, 318], [-435, 307], [-437, 313], [-437, 319], [-428, 321]]
    for (i = 0; i < fencePts.length; i++) {
      qx = wm.x + (fencePts[i][0] + 428); qz = wm.z + (fencePts[i][1] - 314)
      if (!rrpgPlantableCell(qx, qz)) continue
      if (w.starterRoadDistance(qx, qz) <= 0.8) continue
      rrpgPlaceId(level, qx, rrpgHeightAt(qx, qz) + 1, qz, 'minecraft:oak_fence')
      rrpgReserve(qx, qz, 1)
    }
    if (w.starterRoadDistance(wm.x + 8, wm.z - 3) > 1.5) { rrpgHayStack(level, wm.x + 8, wm.z - 3); rrpgReserve(wm.x + 8, wm.z - 3, 2) }
    if (w.starterRoadDistance(wm.x + 10, wm.z + 4) > 1.5) { rrpgHayStack(level, wm.x + 10, wm.z + 4); rrpgReserve(wm.x + 10, wm.z + 4, 2) }
    // 들꽃 군락 — 초원 곳곳 연노랑·분홍·흰 꽃밭 (v13 래스터 들꽃 군락 자리)
    var flowers1 = ['minecraft:poppy', 'minecraft:dandelion', 'minecraft:azure_bluet', 'minecraft:oxeye_daisy', 'minecraft:cornflower', 'minecraft:allium', 'minecraft:lily_of_the_valley']
    var c1 = [[-300, 318], [-372, 356], [-420, 318], [-340, 268], [-462, 322], [-356, 420], [-300, 298], [-392, 300], [-446, 286], [-396, 392], [-330, 350], [-470, 250]]
    for (i = 0; i < c1.length; i++) rrpgFlowerCluster(level, c1[i][0], c1[i][1], 6, 26, flowers1, 1)
    // 들판 바위 · 낙목
    var b1 = [[-384, 306], [-330, 322], [-448, 296], [-360, 254], [-402, 402]]
    for (i = 0; i < b1.length; i++) {
      if (!rrpgTreeSpotOk(b1[i][0], b1[i][1], 2)) continue
      rrpgBoulder(level, b1[i][0], b1[i][1], 'minecraft:mossy_cobblestone', 'minecraft:cobblestone', 'minecraft:stone')
      rrpgReserve(b1[i][0], b1[i][1], 2.5)
    }
    if (rrpgRoadClearFor(-312, 330, 3.0)) { rrpgFallenLog(level, -312, 330, 'x', 4); rrpgReserve(-312, 330, 3.5) }
    // 남서 끝 벚꽃 해안 — 벚꽃 군락 + 분홍 꽃잎 (v13 해안 벚꽃 중심 -404,372 · 반경 60)
    var chS = [[-430, 382], [-414, 392], [-442, 366], [-424, 374], [-404, 388], [-452, 352], [-390, 404], [-438, 334], [-410, 420], [-458, 384], [-394, 358], [-428, 408], [-378, 420], [-466, 342], [-446, 398]]
    for (i = 0; i < chS.length; i++) rrpgPlaceFixedTree(level, 'cherry', chS[i][0], chS[i][1], 4 + (i % 2))
    for (t = 0; t < 320; t++) {
      ox = Math.floor(rrpgRnd() * 111) - 55; oz = Math.floor(rrpgRnd() * 111) - 55
      qx = -404 + ox; qz = 372 + oz
      if (!rrpgPlantableCell(qx, qz)) continue
      if (rrpgHash2(qx, qz) < 0.5) rrpgPlaceId(level, qx, rrpgHeightAt(qx, qz) + 1, qz, 'minecraft:pink_petals')
    }
    return
  }
  if (idx === 2) {
    // ── 2구역 숲 ──
    var wk = lm.watchtower || { x: -124, z: 148 }
    if (rrpgRoadClearFor(wk.x, wk.z, 4.5)) { rrpgBuildWatchtower(level, wk.x, wk.z); rrpgReserve(wk.x, wk.z, 10) }
    // 거울호수 선착장 — 호수 남안(-130,120)에서 호수 안으로 뻗는 나무 부두
    var dk = lm.dock || { x: -130, z: 120 }
    if (rrpgRoadClearFor(dk.x, dk.z + 1, 3.0) && rrpgRoadClearFor(dk.x, dk.z - 5, 3.0)) { rrpgBuildLakeDock(level, dk.x, dk.z); rrpgReserve(dk.x, dk.z, 10) }
    // 보초탑 주변 숲 — lush 수관 고정 나무 (기둥 간격 ≥8.5 · 도로 여유 8.5 · 포켓 제외)
    var f2 = [['birch', -132, 184, 5], ['oak', -104, 188, 5], ['birch', -100, 206, 5], ['oak', -130, 210, 5], ['birch', -140, 198, 5], ['oak', -112, 174, 4]]
    for (i = 0; i < f2.length; i++) rrpgPlaceFixedTree(level, f2[i][0], f2[i][1], f2[i][2], f2[i][3], true)
    rrpgPlaceBigTreeFixed(level, 'oak', -136, 176, 6, true)
    rrpgPlaceBigTreeFixed(level, 'birch', -96, 196, 7, true)
    // 숲 중앙 사거리(-95,165) 주변 거목·바위
    var f2b = [['oak', -108, 152, 5], ['birch', -86, 156, 5], ['oak', -80, 174, 5], ['birch', -112, 180, 4]]
    for (i = 0; i < f2b.length; i++) rrpgPlaceFixedTree(level, f2b[i][0], f2b[i][1], f2b[i][2], f2b[i][3], true)
    if (rrpgTreeSpotOk(-116, 204, 2.5)) { rrpgBoulder(level, -116, 204, 'minecraft:mossy_cobblestone', 'minecraft:cobblestone', 'minecraft:moss_block'); rrpgReserve(-116, 204, 2.5) }
    if (rrpgTreeSpotOk(-142, 222, 3)) { rrpgFallenLog(level, -142, 222, 'x', 4); rrpgReserve(-142, 222, 3.5) }
    rrpgAzaleaCluster(level, -126, 178)
    rrpgAzaleaCluster(level, -102, 214)
    return
  }
  if (idx === 3) {
    // ── 3구역 어두운 숲 ──
    var da = lm.darkAltar || { x: -298, z: -162 }
    if (rrpgRoadClearFor(da.x, da.z, 4.5)) { rrpgBuildDarkAltar(level, da.x, da.z); rrpgReserve(da.x, da.z, 11) }
    var dr = lm.darkRuin || { x: -8, z: -302 }
    if (rrpgRoadClearFor(dr.x, dr.z, 5.5)) { rrpgBuildDarkRuin(level, dr.x, dr.z); rrpgReserve(dr.x, dr.z, 13) }
    // 제단 주변 원시림 — 2×2 짙은 참나무·가문비 거목 (포켓·도로 제외)
    var f3 = [['spruce', -134, -62, 6], ['dark', -110, -60, 7], ['spruce', -132, -80, 6], ['dark', -108, -80, 7], ['spruce', -124, -94, 6]]
    for (i = 0; i < f3.length; i++) {
      if (f3[i][0] === 'dark') rrpgPlaceBigTreeFixed(level, 'dark', f3[i][1], f3[i][2], f3[i][3])
      else rrpgPlaceFixedTree(level, 'spruce', f3[i][1], f3[i][2], f3[i][3])
    }
    // 유적 주변 — 부러진 기둥·이끼 바위
    var f3b = [['dark', -34, -164, 7], ['spruce', -10, -160, 6], ['dark', -14, -140, 6]]
    for (i = 0; i < f3b.length; i++) {
      if (f3b[i][0] === 'dark') rrpgPlaceBigTreeFixed(level, 'dark', f3b[i][1], f3b[i][2], f3b[i][3])
      else rrpgPlaceFixedTree(level, 'spruce', f3b[i][1], f3b[i][2], f3b[i][3])
    }
    var b3 = [[-126, -84], [-110, -66], [-30, -156], [-12, -148]]
    for (i = 0; i < b3.length; i++) {
      if (!rrpgTreeSpotOk(b3[i][0], b3[i][1], 2)) continue
      rrpgBoulder(level, b3[i][0], b3[i][1], 'minecraft:mossy_cobblestone', 'minecraft:cobblestone', 'minecraft:moss_block')
      rrpgReserve(b3[i][0], b3[i][1], 2.5)
    }
    // 이끼 연못(-170,-270) 주변 호박밭 · 잭오랜턴 · 버섯
    var lampX = -170, lampZ = -270
    var patches = [[-24, -4], [-26, 10], [24, -6], [22, 12], [0, 24], [-12, 20], [12, 22], [-30, -18], [28, -20]]
    for (i = 0; i < patches.length; i++) {
      var pcx = lampX + patches[i][0], pcz = lampZ + patches[i][1]
      for (j = -2; j <= 2; j++) {
        for (k = -2; k <= 2; k++) {
          if (rrpgHash2(pcx + j * 3, pcz + k * 5) < 0.42) continue
          var fx = pcx + j, fz = pcz + k
          if (!rrpgPumpkinSpot(fx, fz)) continue
          rrpgPlaceId(level, fx, rrpgHeightAt(fx, fz) + 1, fz, 'minecraft:pumpkin')
        }
      }
    }
    var jacks = [[-196, -262], [-146, -264], [-186, -292], [-156, -290], [-170, -300], [-200, -278]]
    for (i = 0; i < jacks.length; i++) {
      var jx = jacks[i][0], jz = jacks[i][1]
      if (!rrpgPumpkinSpot(jx, jz)) continue
      var jh = rrpgHeightAt(jx, jz)
      rrpgPlaceId(level, jx, jh + 1, jz, 'minecraft:oak_fence')
      rrpgPlaceId(level, jx, jh + 2, jz, 'minecraft:jack_o_lantern')
      rrpgReserve(jx, jz, 1.5)
    }
    var mush = ['minecraft:red_mushroom', 'minecraft:brown_mushroom', 'minecraft:brown_mushroom']
    for (t = 0; t < 90; t++) {
      var mx2 = lampX + Math.floor(rrpgRnd() * 81) - 40
      var mz2 = lampZ + Math.floor(rrpgRnd() * 81) - 40
      if (!rrpgPlantableCell(mx2, mz2)) continue
      rrpgPlaceId(level, mx2, rrpgHeightAt(mx2, mz2) + 1, mz2, mush[Math.floor(rrpgRnd() * mush.length)])
    }
    return
  }
  if (idx === 4) {
    // ── 4구역 늪지 ──
    var rs = lm.ruins || [{ x: 362, z: 78 }, { x: 396, z: 78 }]
    for (i = 0; i < rs.length; i++) {
      if (!rrpgRoadClearFor(rs[i].x, rs[i].z, 4.0)) continue
      rrpgBuildSwampRuin(level, rs[i].x, rs[i].z, i % 2)
      rrpgReserve(rs[i].x, rs[i].z, 11)
    }
    // 폐허 잔해 — 무너진 벽 조각·이끼 낀 바위·부러진 기둥 (도로 여유 검사 통과분만)
    if (rs.length > 0) {
      if (rrpgRoadClearFor(rs[0].x - 10, rs[0].z + 6, 2.5)) {
        rrpgBoulder(level, rs[0].x - 10, rs[0].z + 6, 'minecraft:mossy_cobblestone', 'minecraft:cobblestone', 'minecraft:mossy_stone_bricks')
        rrpgReserve(rs[0].x - 10, rs[0].z + 6, 2.5)
      }
      var q4 = rrpgHeightAt(rs[0].x + 4, rs[0].z + 10)
      if (q4 >= 64 && rrpgRoadClearFor(rs[0].x + 4, rs[0].z + 10, 2.0)) { rrpgBrokenPillar(level, rs[0].x + 4, rs[0].z + 10, q4, 3); rrpgReserve(rs[0].x + 4, rs[0].z + 10, 2) }
    }
    if (rs.length > 1) {
      if (rrpgRoadClearFor(rs[1].x + 8, rs[1].z + 8, 2.5)) {
        rrpgBoulder(level, rs[1].x + 8, rs[1].z + 8, 'minecraft:mossy_cobblestone', 'minecraft:cobblestone', 'minecraft:mossy_stone_bricks')
        rrpgReserve(rs[1].x + 8, rs[1].z + 8, 2.5)
      }
      var q5 = rrpgHeightAt(rs[1].x - 9, rs[1].z + 4)
      if (q5 >= 64 && rrpgRoadClearFor(rs[1].x - 9, rs[1].z + 4, 2.0)) { rrpgBrokenPillar(level, rs[1].x - 9, rs[1].z + 4, q5, 2); rrpgReserve(rs[1].x - 9, rs[1].z + 4, 2) }
    }
    // 덩굴 낀 늪지 버드나무 3그루
    var wl = lm.swampWillows || [{ x: 230, z: 60 }, { x: 100, z: -120 }, { x: 334, z: -32 }]
    for (i = 0; i < wl.length; i++) {
      if (rrpgTreeSpotOk(wl[i].x, wl[i].z, 3) && rrpgTreeSpotOk(wl[i].x + 1, wl[i].z, 3) && rrpgTreeSpotOk(wl[i].x, wl[i].z + 1, 3) && rrpgTreeSpotOk(wl[i].x + 1, wl[i].z + 1, 3)) {
        rrpgSwampWillow(level, wl[i].x, wl[i].z, 6 + (i % 2))
        rrpgReserve(wl[i].x, wl[i].z, 4.5)
      }
    }
    // 거대 버섯 군락 — 늪지 중앙(265,30) 주변·호수(185,-70) 주변 (포켓·도로 제외)
    var gm = [[-20, -14, 'brown'], [16, -22, 'red'], [24, 14, 'brown'], [-18, 22, 'red'], [-32, 4, 'brown'], [32, -4, 'brown'], [4, 28, 'red'], [-42, -26, 'red'], [44, 22, 'brown'], [10, -34, 'brown']]
    for (i = 0; i < gm.length; i++) {
      var gx2 = 265 + gm[i][0], gz2 = 30 + gm[i][1]
      if (!rrpgTreeSpotOk(gx2, gz2, 2.6)) continue
      rrpgGiantMushroom(level, gx2, gz2, gm[i][2] === 'red' ? 'minecraft:red_mushroom_block' : 'minecraft:brown_mushroom_block', 'minecraft:mushroom_stem', 4 + (i % 3))
      rrpgReserve(gx2, gz2, 3)
    }
    var gm2 = [[-22, 12, 'red'], [20, 18, 'brown'], [-8, -24, 'brown'], [24, -14, 'red']]
    for (i = 0; i < gm2.length; i++) {
      var gx3 = 185 + gm2[i][0], gz3 = -70 + gm2[i][1]
      if (!rrpgTreeSpotOk(gx3, gz3, 2.6)) continue
      rrpgGiantMushroom(level, gx3, gz3, gm2[i][2] === 'red' ? 'minecraft:red_mushroom_block' : 'minecraft:brown_mushroom_block', 'minecraft:mushroom_stem', 4 + (i % 3))
      rrpgReserve(gx3, gz3, 3)
    }
    // 고목·진흙 패치·바위
    var d4 = [[242, 6, 'brown'], [296, 44, 'red'], [380, 30, 'brown'], [220, 88, 'red']]
    for (i = 0; i < d4.length; i++) {
      if (!rrpgTreeSpotOk(d4[i][0], d4[i][1], 2)) continue
      rrpgTreeDead(level, d4[i][0], d4[i][1], rrpgHeightAt(d4[i][0], d4[i][1]), 4 + (i % 2))
      rrpgReserve(d4[i][0], d4[i][1], 2.5)
    }
    var md4 = [[250, 44], [300, 34], [340, 78], [225, -20], [260, 56]]
    for (i = 0; i < md4.length; i++) {
      if (!rrpgTreeSpotOk(md4[i][0], md4[i][1], 2)) continue
      rrpgMudPatch(level, md4[i][0], md4[i][1])
      rrpgReserve(md4[i][0], md4[i][1], 2.5)
    }
    return
  }
}

// ── 작업: 거울호수 선착장 — 호수 남안 부두(참나무 목재 · 기둥 · 난간 · 랜턴) ────────
function rrpgBuildLakeDock(level, dx, dz) {
  var w = RRPG_W
  var wl = rrpgWaterYAt(dx, dz - 4)
  if (wl < 0) wl = 71
  var deckY = wl + 1
  var x, z, y, id
  for (z = dz + 1; z >= dz - 10; z--) {
    for (x = dx - 2; x <= dx + 2; x++) {
      var edge = (x === dx - 2 || x === dx + 2)
      var shore = (rrpgWaterYAt(x, z) < 0)
      if (shore && z < dz - 0) continue
      rrpgPlaceId(level, x, deckY, z, edge ? 'minecraft:oak_planks' : 'minecraft:spruce_planks')
      if (edge && !shore) rrpgPlaceId(level, x, deckY + 1, z, 'minecraft:oak_fence')
      if ((x === dx - 2 || x === dx + 2) && (z === dz - 10 || z === dz - 5 || z === dz)) {
        for (y = rrpgHeightAt(x, z); y < deckY; y++) rrpgPlaceId(level, x, y, z, 'minecraft:oak_log')
      }
    }
  }
  rrpgPlaceId(level, dx - 2, deckY + 1, dz - 10, 'minecraft:oak_fence')
  rrpgPlaceId(level, dx + 2, deckY + 1, dz - 10, 'minecraft:oak_fence')
  rrpgPlaceId(level, dx - 2, deckY + 2, dz - 10, 'minecraft:lantern')
  rrpgPlaceId(level, dx + 2, deckY + 2, dz - 10, 'minecraft:lantern')
}

// ── 작업: 동쪽 고대 폐허 부두 (4구역 늪지 동쪽 해안 · 다음 섬 뱃길 출발지) ──────────
//   v16 — shore(544,148) 에서 pier(554,158) 로 동남쪽 바다로 뻗는 심층암·참나무 부두(대각 잔교 · 다음 섬 포탈 노란 점 540,151).
//   표지판 0기 · 낡은 폐허 석주 2개 + 랜턴 기둥 + 널판 길.
function rrpgTaskEastDock(level) {
  var w = RRPG_W
  var ed = w.STARTER.eastDock || { shore: [544, 148], pier: [554, 158] }
  var sx = ed.shore[0], sz = ed.shore[1]
  var px2 = ed.pier[0], pz2 = ed.pier[1]
  var vx = px2 - sx, vz = pz2 - sz
  var vlen = Math.sqrt(vx * vx + vz * vz)
  if (vlen < 0.001) vlen = 1
  var ux = vx / vlen, uz = vz / vlen        // shore → pier 방향
  var nx = -uz, nz = ux                     // 옆 방향(수직)
  var deckY = rrpgHeightAt(sx, sz)
  if (rrpgWaterYAt(sx, sz) >= 0) deckY = rrpgWaterYAt(sx, sz) + 1
  var x, z, y, i, k, t, off, cx, cz, edgeZ, overSea, dy, h0, qx, qz, qh, ckey
  // 부두 앞 작은 포석 광장 (5×5) — shore 안쪽 (방향축 -3..+1 × 옆 -2..+2)
  for (t = -3; t <= 1; t++) {
    for (off = -2; off <= 2; off++) {
      x = Math.round(sx + ux * t + nx * off)
      z = Math.round(sz + uz * t + nz * off)
      if (!w.starterLandAt(x, z)) continue
      if (rrpgWaterYAt(x, z) >= 0) continue
      h0 = rrpgHeightAt(x, z)
      rrpgPlaceId(level, x, h0, z, (Math.abs(off) <= 1) ? 'minecraft:deepslate_tiles' : 'minecraft:polished_deepslate')
    }
  }
  // 목재 잔교 — shore 에서 pier + 2칸까지 3칸 폭 (방향축을 따라 0.5칸 간격 표본의 반올림 칸)
  var endT = Math.ceil((vlen + 2) / 0.5) * 0.5
  var nStep = Math.round(endT / 0.5)
  var cells = {}
  for (k = 0; k <= nStep; k++) {
    t = k * 0.5
    for (i = -1; i <= 1; i++) {
      cx = sx + ux * t + nx * i
      cz = sz + uz * t + nz * i
      x = Math.round(cx); z = Math.round(cz)
      ckey = x + ',' + z
      if (cells[ckey]) continue
      cells[ckey] = 1
      edgeZ = (i !== 0)
      overSea = !w.starterLandAt(x, z)
      dy = overSea ? deckY : rrpgHeightAt(x, z)
      if (dy < deckY - 1) dy = deckY - 1
      rrpgPlaceId(level, x, dy, z, edgeZ ? 'minecraft:dark_oak_planks' : 'minecraft:spruce_planks')
      if (overSea) {
        for (y = dy - 1; y >= dy - 8; y--) rrpgPlaceId(level, x, y, z, 'minecraft:dark_oak_log')
      }
    }
  }
  // 난간 말뚝 + 랜턴 (끝머리 양쪽)
  var endCx = sx + ux * endT, endCz = sz + uz * endT
  for (i = 0; i < 2; i++) {
    off = (i === 0) ? -1 : 1
    x = Math.round(endCx + nx * off); z = Math.round(endCz + nz * off)
    rrpgPlaceId(level, x, deckY + 1, z, 'minecraft:dark_oak_fence')
    rrpgPlaceId(level, x, deckY + 2, z, 'minecraft:dark_oak_fence')
    if (i === 0) rrpgPlaceId(level, x, deckY + 3, z, 'minecraft:soul_lantern')
    else rrpgPlaceId(level, x, deckY + 3, z, 'minecraft:lantern')
  }
  // 난간 말뚝 — 방향축 4칸 간격 (양옆)
  for (k = 8; k < nStep; k += 8) {
    t = k * 0.5
    for (i = 0; i < 2; i++) {
      off = (i === 0) ? -1 : 1
      x = Math.round(sx + ux * t + nx * off); z = Math.round(sz + uz * t + nz * off)
      rrpgPlaceId(level, x, deckY + 1, z, 'minecraft:dark_oak_fence')
    }
  }
  // 낡은 폐허 석주 2개 (심층암 벽돌 — 표지판 없음) — shore 뒤쪽 양옆
  var pil = [[-4, -4], [-4, 4]]
  for (i = 0; i < pil.length; i++) {
    qx = Math.round(sx + ux * pil[i][0] + nx * pil[i][1])
    qz = Math.round(sz + uz * pil[i][0] + nz * pil[i][1])
    if (!rrpgRoadClearFor(qx, qz, 1.5)) continue
    qh = rrpgHeightAt(qx, qz)
    if (qh < 64) continue
    for (y = 1; y <= 4; y++) rrpgPlaceId(level, qx, qh + y, qz, y === 4 ? 'minecraft:chiseled_deepslate' : (y === 2 ? 'minecraft:mossy_cobblestone' : 'minecraft:deepslate_bricks'))
    rrpgPlaceId(level, qx, qh + 5, qz, 'minecraft:soul_lantern')
  }
  rrpgReserve(sx, sz, 9)
  rrpgReserve(px2, pz2, 5)
}

// ── 산개 장식 (구역별 나무·바위·폐허) ─────────────────────────
// 구역별 산개 최소 간격 — 숲·어두운 숲은 울창하게 좁히고, 초원은 탁 트이게 넓게 둔다 (숲 2구역은 2026-12-27 전용 나무 배치 사용)
var RRPG_SCATTER_SPACING = [0, 8, 5, 5.5, 6.5]
// 2026-12-27 도로 여유 — 도로 가장자리에서 나무 기둥·수관까지 침범 0건 (도로 폭 +6칸 확장분은 starterRoadDistance 가 이미 반영)
//   · 나무 기둥 중심 기준 가장자리 여유 8.5블록: 숲 2구역 거목(2×2) 수관 최대 반경 7.5(중심 기준) + 1 (안전) → 잎이 도로 위로 넘어오지 않는다
//   · 풀·꽃·버섯·호박 등 지표 식물은 가장자리에서 2.0블록 밖
var RRPG_ROAD_TREE_CLEAR = 8.5
var RRPG_ROAD_VERGE_CLEAR = 2.0
// 구역 혼합 방지 여백 (블록) — 나무·바위 등 산개 장식은 중심+반경 7(숲 2구역 거목 수관 반경 7까지 덮음),
//   풀·꽃은 반경 2. 중심과 8방향이 모두 같은 구역이어야 심는다 (v10 · 2026-12-27 6→7).
var RRPG_SCATTER_ZONE_MARGIN = 7
var RRPG_PLANT_ZONE_MARGIN = 2
// ── 2구역 숲 전용 나무 배치 (2026-12-27) ─────────────────────────
//   · 곰 2배(히트박스 폭 1.4×2.0 = 2.8칸)가 여러 마리 나란히 지나다닐 수 있게 기둥 순수 간격 확보
//     + 지터드 삼각 격자(포아송식)로 고른 밀도 — 기존 무작위 산개보다 빽빽하고 고르게.
//   · 거리 기준 = 기둥 중심끼리 (1×1 기둥 중심 (x+0.5,z+0.5) · 2×2 거목 중심 (x+1,z+1))
//       1×1–1×1 중심 8.0  · 1×1–2×2 중심 8.5  · 2×2–2×2 중심 9.0  → 기둥 순수 간격 ≥ 7.0칸
//       (곰 2.8칸 두 마리 = 5.6칸이 여유 1.4칸으로 어디서든 동시 통과)
//   · 2구역 안쪽(경계 여유 7 · 도로 여유 8.5) 실측 면적 127,000블록² 기준 밀도의 기하학적 한계로,
//     간격을 8.5칸으로 올리면 최대 약 920그루(기존 1,156그루보다 감소) 밖에 불가능해
//     "나무를 더 많이" 요구와 양립할 수 있는 7.0칸을 채택했다.
var RRPG_Z2_GAP = 7.0
var RRPG_Z2_TREE_TARGET = 1450     // 2구역 나무 목표 (2026-12-27 이전 실측 1,156그루 → 약 1.25배)
var RRPG_Z2_BIG_TARGET = 300       // 그중 2×2 거목 목표 (이전 349)
var RRPG_Z2_OTHER_TARGET = 320     // 바위·진달래·낙목·버섯 등 비나무 장식 목표
var RRPG_Z2_BIG_PHASES = 2
var RRPG_Z2_SMALL_PHASES = 8
var RRPG_Z2_FILL_MAX = 160000
var RRPG_Z2_OTHER_MAX = 15000
var RRPG_Z2_CHECKS_PER_TICK = 500  // 한 틱에 검사할 후보 수 (버려지는 후보가 많아 자체 예산)
function rrpgScatterSiteOk(x, z, zone, resMargin) {
  var w = RRPG_W
  if (rrpgInCampCell(x, z)) return false
  var dxv = x - RRPG_VILLAGE_X, dzv = z - RRPG_VILLAGE_Z
  if (dxv * dxv + dzv * dzv <= 46 * 46) return false
  if (rrpgInPocket(x, z, RRPG_POCKET_CLEAR + 2.5)) return false   // 바위·수관이 포켓 안으로 걸치지 않게 +2.5 여유
  var h = rrpgHeightAt(x, z)
  if (h < 64) return false
  if (rrpgWaterYAt(x, z) >= 0) return false
  if (w.starterRoadDistance(x, z) <= RRPG_ROAD_TREE_CLEAR) return false
  if (w.starterStreamDistance(x, z) <= 3.4) return false
  if (w.starterPondE(x, z) <= 1.32) return false
  if (w.starterCoastDist && w.starterCoastDist(x, z) < 7) return false
  if (w.starterSlopeAt && w.starterSlopeAt(x, z) > 0.95) return false
  if (!rrpgReservedFree(x, z, (typeof resMargin === 'number') ? resMargin : 0.5)) return false
  // 구역 경계 여유 — 수관·장식이 경계를 넘어 다른 구역으로 타지 않게 (구역 혼합 방지)
  if (w.starterZoneMarginOk && !w.starterZoneMarginOk(x, z, zone || 2, RRPG_SCATTER_ZONE_MARGIN)) return false
  return true
}
function rrpgScatterSpotFree(x, z, spots, zone) {
  if (!rrpgScatterSiteOk(x, z, zone)) return false
  var spacing = RRPG_SCATTER_SPACING[zone || 2] || 6.5
  for (var i = 0; i < spots.length; i++) {
    var dx = x - spots[i][0], dz = z - spots[i][1]
    if (dx * dx + dz * dz < spacing * spacing) return false
  }
  return true
}

function rrpgTryBigTree(level, x, z, logId, leafId, trunkH, lush) {
  var ok = rrpgTreeSpotOk(x + 1, z, 2.2) && rrpgTreeSpotOk(x, z + 1, 2.2) && rrpgTreeSpotOk(x + 1, z + 1, 2.2)
  var h1 = rrpgHeightAt(x, z), h2 = rrpgHeightAt(x + 1, z), h3 = rrpgHeightAt(x, z + 1), h4 = rrpgHeightAt(x + 1, z + 1)
  if (!ok) return false
  var mx = Math.max(Math.max(h1, h2), Math.max(h3, h4)), mn = Math.min(Math.min(h1, h2), Math.min(h3, h4))
  if (mx - mn > 2) return false
  rrpgBigTree(level, x, z, h1, trunkH, logId, leafId, lush)
  return true
}

function rrpgTryGiantMushroom(level, x, z, kind) {
  if (!rrpgTreeSpotOk(x, z, 2.6) || !rrpgTreeSpotOk(x + 1, z, 2.6) || !rrpgTreeSpotOk(x, z + 1, 2.6) || !rrpgTreeSpotOk(x + 1, z + 1, 2.6)) return false
  var h1 = rrpgHeightAt(x, z), h2 = rrpgHeightAt(x + 1, z), h3 = rrpgHeightAt(x, z + 1), h4 = rrpgHeightAt(x + 1, z + 1)
  var mx = Math.max(Math.max(h1, h2), Math.max(h3, h4)), mn = Math.min(Math.min(h1, h2), Math.min(h3, h4))
  if (mx - mn > 2) return false
  var cap = (kind === 'red') ? 'minecraft:red_mushroom_block' : 'minecraft:brown_mushroom_block'
  rrpgGiantMushroom(level, x, z, cap, 'minecraft:mushroom_stem', 4 + Math.floor(rrpgRnd() * 3))
  return true
}

function rrpgPlaceScatterFeature(level, x, z, zone, forcedRoll) {
  var roll = (typeof forcedRoll === 'number') ? forcedRoll : rrpgRnd()
  var h = rrpgHeightAt(x, z)
  var w = RRPG_W
  var bn = w && w.starterBiomeAt ? w.starterBiomeAt(x, z) : 0
  if (zone === 1) {
    // 1구역 초원 — 잔디·활엽 소목·벚꽃 해안 포인트(code1)
    if (bn === 1) {
      if (roll < 0.64) { rrpgTreeCherry(level, x, z, h, 4 + Math.floor(rrpgRnd() * 2)); return }
      if (roll < 0.84) { rrpgTreeSmallOak(level, x, z, h, 3 + Math.floor(rrpgRnd() * 2)); return }
      if (roll < 0.92) { rrpgBoulder(level, x, z, 'minecraft:mossy_cobblestone', 'minecraft:cobblestone', 'minecraft:stone'); return }
      rrpgTreeCherry(level, x, z, h, 4); return
    }
    if (roll < 0.30) { rrpgTreeSmallOak(level, x, z, h, 3 + Math.floor(rrpgRnd() * 2)); return }
    if (roll < 0.50) { rrpgTreeBirch(level, x, z, h, 4 + Math.floor(rrpgRnd() * 2)); return }
    if (roll < 0.62) { rrpgTreeCherry(level, x, z, h, 4 + Math.floor(rrpgRnd() * 2)); return }
    if (roll < 0.72) { rrpgHayStack(level, x, z); return }
    if (roll < 0.86) { rrpgFlowerCluster(level, x, z, 3, 14, ['minecraft:poppy', 'minecraft:dandelion', 'minecraft:azure_bluet', 'minecraft:oxeye_daisy', 'minecraft:cornflower', 'minecraft:allium'], 1); return }
    if (roll < 0.93) { rrpgBoulder(level, x, z, 'minecraft:mossy_cobblestone', 'minecraft:cobblestone', 'minecraft:stone'); return }
    if (roll < 0.97) { rrpgFallenLog(level, x, z, rrpgRnd() < 0.5 ? 'x' : 'z', 3, 'minecraft:oak_log', ''); return }
    rrpgTreeSmallOak(level, x, z, h, 3 + Math.floor(rrpgRnd() * 2)); return
  }
  if (zone === 2) {
    // 2구역 숲 — 훨씬 울창하게: 자작·참나무 + 2×2 대형 참나무·자작나무 (2026-12-27 lush: 잎 시작 +5칸 · 풍성)
    if (bn === 1) {
      if (roll < 0.36) { rrpgTreeBirch(level, x, z, h, 4 + Math.floor(rrpgRnd() * 2), true); return }
      if (roll < 0.54) { rrpgTreeSmallOak(level, x, z, h, 4 + Math.floor(rrpgRnd() * 2), true); return }
      if (roll < 0.72) { rrpgTryBigTreeKind(level, x, z, 'birch', 5 + Math.floor(rrpgRnd() * 2), true); return }
      if (roll < 0.82) { rrpgTryBigTreeKind(level, x, z, 'oak', 5 + Math.floor(rrpgRnd() * 2), true); return }
      if (roll < 0.88) { rrpgAzaleaCluster(level, x, z); return }
      if (roll < 0.93) { rrpgBoulder(level, x, z, 'minecraft:mossy_cobblestone', 'minecraft:cobblestone', 'minecraft:stone'); return }
      if (roll < 0.97) { rrpgFallenLog(level, x, z, rrpgRnd() < 0.5 ? 'x' : 'z', 3 + Math.floor(rrpgRnd() * 2)); return }
      rrpgTreeBirch(level, x, z, h, 4, true); return
    }
    if (roll < 0.30) { rrpgTreeSmallOak(level, x, z, h, 4 + Math.floor(rrpgRnd() * 2), true); return }
    if (roll < 0.48) { rrpgTreeBirch(level, x, z, h, 4 + Math.floor(rrpgRnd() * 2), true); return }
    if (roll < 0.66) { rrpgTryBigTreeKind(level, x, z, 'oak', 5 + Math.floor(rrpgRnd() * 2), true); return }
    if (roll < 0.74) { rrpgTryBigTreeKind(level, x, z, 'birch', 5 + Math.floor(rrpgRnd() * 2), true); return }
    if (roll < 0.80) { rrpgTreeSmallOak(level, x, z, h, 4, true); return }
    if (roll < 0.87) { rrpgAzaleaCluster(level, x, z); return }
    if (roll < 0.92) { rrpgBoulder(level, x, z, 'minecraft:mossy_cobblestone', 'minecraft:cobblestone', 'minecraft:stone'); return }
    if (roll < 0.96) { rrpgFallenLog(level, x, z, rrpgRnd() < 0.5 ? 'x' : 'z', 3 + Math.floor(rrpgRnd() * 2)); return }
    if (roll < 0.98) { rrpgMushroomCluster(level, x, z); return }
    rrpgTreeSmallOak(level, x, z, h, 4, true); return
  }
  if (zone === 3) {
    // 3구역 어두운 숲 — 울창한 침엽수림: 가문비 + 2×2 짙은 참나무·가문비 거목 + 고목
    if (bn === 1) {
      if (roll < 0.20) { rrpgTreeSpruce(level, x, z, h, 5 + Math.floor(rrpgRnd() * 3)); return }
      if (roll < 0.40) { rrpgTryBigTreeKind(level, x, z, 'dark', 5 + Math.floor(rrpgRnd() * 2)); return }
      if (roll < 0.54) { rrpgTryBigTreeKind(level, x, z, 'spruce', 8 + Math.floor(rrpgRnd() * 3)); return }
      if (roll < 0.66) { rrpgTreeDead(level, x, z, h, 3 + Math.floor(rrpgRnd() * 3)); return }
      if (roll < 0.76) { rrpgBoulder(level, x, z, 'minecraft:mossy_cobblestone', 'minecraft:cobblestone', 'minecraft:moss_block'); return }
      if (roll < 0.88) {
        if (rrpgPumpkinSpot(x, z)) rrpgPlaceId(level, x, h + 1, z, 'minecraft:pumpkin')
        if (rrpgPumpkinSpot(x + 1, z)) rrpgPlaceId(level, x + 1, rrpgHeightAt(x + 1, z) + 1, z, 'minecraft:pumpkin')
        return
      }
      if (roll < 0.92) { rrpgMushroomCluster(level, x, z); return }
      if (roll < 0.96) { rrpgBrokenPillar(level, x, z, h, 2 + Math.floor(rrpgRnd() * 2)); return }
      rrpgFallenLog(level, x, z, rrpgRnd() < 0.5 ? 'x' : 'z', 3 + Math.floor(rrpgRnd() * 2), 'minecraft:spruce_log'); return
    }
    if (roll < 0.26) { rrpgTreeSpruce(level, x, z, h, 5 + Math.floor(rrpgRnd() * 3)); return }
    if (roll < 0.48) { rrpgTryBigTreeKind(level, x, z, 'dark', 5 + Math.floor(rrpgRnd() * 2)); return }
    if (roll < 0.62) { rrpgTryBigTreeKind(level, x, z, 'spruce', 9 + Math.floor(rrpgRnd() * 3)); return }
    if (roll < 0.72) { rrpgTreeDead(level, x, z, h, 3 + Math.floor(rrpgRnd() * 3)); return }
    if (roll < 0.80) { rrpgBoulder(level, x, z, 'minecraft:mossy_cobblestone', 'minecraft:cobblestone', 'minecraft:moss_block'); return }
    if (roll < 0.87) { rrpgMushroomCluster(level, x, z); return }
    if (roll < 0.92) { rrpgBrokenPillar(level, x, z, h, 2 + Math.floor(rrpgRnd() * 2)); return }
    if (roll < 0.96) { rrpgFallenLog(level, x, z, rrpgRnd() < 0.5 ? 'x' : 'z', 3 + Math.floor(rrpgRnd() * 2), 'minecraft:spruce_log'); return }
    rrpgTreeSpruce(level, x, z, h, 5); return
  }
  // 4구역 늪지 — 거대 버섯 · 덩굴 낀 늪지 나무 · 고목 · 이끼 바위 (code2 고대 폐허 터)
  if (bn === 2) {
    if (roll < 0.26) { rrpgBrokenPillar(level, x, z, h, 2 + Math.floor(rrpgRnd() * 2)); return }
    if (roll < 0.50) { rrpgRubble(level, x, z, h); return }
    if (roll < 0.66) { rrpgTreeDead(level, x, z, h, 3 + Math.floor(rrpgRnd() * 3)); return }
    if (roll < 0.82) { rrpgBoulder(level, x, z, 'minecraft:stone', 'minecraft:cobbled_deepslate', 'minecraft:mossy_cobblestone'); return }
    if (roll < 0.92) { rrpgTryBigTreeKind(level, x, z, 'dark', 5 + Math.floor(rrpgRnd() * 2)); return }
    rrpgTreeSpruce(level, x, z, h, 4 + Math.floor(rrpgRnd() * 2)); return
  }
  if (roll < 0.14) { if (rrpgTryGiantMushroom(level, x, z, 'brown')) return }
  if (roll < 0.26) { if (rrpgTryGiantMushroom(level, x, z, 'red')) return }
  if (roll < 0.50) {
    if (rrpgTryBigTreeKind(level, x, z, 'dark', 5 + Math.floor(rrpgRnd() * 2))) { rrpgSwampVines(level, x, z, 11); return }
  }
  if (roll < 0.62) { rrpgTreeSmallOak(level, x, z, h, 4 + Math.floor(rrpgRnd() * 2)); return }
  if (roll < 0.74) { rrpgTreeDead(level, x, z, h, 3 + Math.floor(rrpgRnd() * 3)); return }
  if (roll < 0.82) { rrpgMudPatch(level, x, z); return }
  if (roll < 0.89) { rrpgMushroomCluster(level, x, z); return }
  if (roll < 0.95) { rrpgBoulder(level, x, z, 'minecraft:mossy_cobblestone', 'minecraft:cobblestone', 'minecraft:mossy_stone_bricks'); return }
  if (roll < 0.98) { rrpgFallenLog(level, x, z, rrpgRnd() < 0.5 ? 'x' : 'z', 3 + Math.floor(rrpgRnd() * 2), 'minecraft:dark_oak_log'); return }
  rrpgRubble(level, x, z, h); return
}

// 구역 대략 범위 안에서만 뽑는다 — 섬 전체(±640)에서 뽑으면 대부분 다른 구역이라 버려진다
//   v13 격자 구역에서 실측한 bbox 로 맞춰다 (gen_v13_pack.py zoneBox)
var RRPG_ZONE_BOX = [null,
  [-553, -240, 199, 523],    // 1 초원: 남서 반도 + 서쪽 곶
  [-274, 297, -31, 543],     // 2 숲: 중앙~남쪽 + 남쪽 반도
  [-548, 59, -489, 72],      // 3 어두운 숲: 북서 고지 + 서북·북쪽 고원
  [-44, 564, -379, 233]      // 4 늪지: 동쪽 4단 계단
]
function rrpgZoneSample(zone) {
  var b = RRPG_ZONE_BOX[zone] || [-640, 640, -640, 640]
  return [
    b[0] + Math.floor(rrpgRnd() * (b[1] - b[0] + 1)),
    b[2] + Math.floor(rrpgRnd() * (b[3] - b[2] + 1))
  ]
}
// 기존 섬 보강 자리 확인 — 실제 블록을 보고 기존 나무·구조물·도로와 겹치면 건너뛴다
var RRPG_REPLACEABLE_PLANTS = {
  'minecraft:air': 1, 'minecraft:cave_air': 1, 'minecraft:short_grass': 1, 'minecraft:fern': 1,
  'minecraft:poppy': 1, 'minecraft:dandelion': 1, 'minecraft:azure_bluet': 1, 'minecraft:oxeye_daisy': 1,
  'minecraft:cornflower': 1, 'minecraft:allium': 1, 'minecraft:lily_of_the_valley': 1,
  'minecraft:brown_mushroom': 1, 'minecraft:red_mushroom': 1, 'minecraft:pink_petals': 1,
  'minecraft:moss_carpet': 1, 'minecraft:dead_bush': 1, 'minecraft:snow': 1
}
function rrpgDecorSpotClear(level, x, z) {
  var h = rrpgHeightAt(x, z)
  if (h < 64) return false
  var surf = rrpgBlockIdAt(level, x, h, z)
  if (surf !== 'minecraft:grass_block' && surf !== 'minecraft:moss_block' &&
      surf !== 'minecraft:podzol' && surf !== 'minecraft:mycelium') return false
  var dx, dz, y, id
  // 중심 기둥 위쪽이 비어 있어야 한다 (기존 나무·구조물 안에는 심지 않음 · 거목 높이만큼 확인)
  for (y = h + 1; y <= h + 14; y++) {
    id = rrpgBlockIdAt(level, x, y, z)
    if (y === h + 1 && RRPG_REPLACEABLE_PLANTS[id]) continue
    if (id && id !== 'minecraft:air' && id !== 'minecraft:cave_air') return false
  }
  // 주변 수관 높이대에 기존 잎·원목이 있으면 너무 붙은 자리라 건너뛴다
  for (dx = -2; dx <= 2; dx++) {
    for (dz = -2; dz <= 2; dz++) {
      if (dx === 0 && dz === 0) continue
      for (y = h + 3; y <= h + 12; y++) {
        id = rrpgBlockIdAt(level, x + dx, y, z + dz)
        if (id && (id.indexOf('_leaves') >= 0 || id.indexOf('_log') >= 0 || id.indexOf('mushroom_block') >= 0)) return false
      }
    }
  }
  return true
}

// ── 2구역 숲 전용 배치 — 지터드 삼각 격자 + 랜덤 채움 (2026-12-27) ──
//   · 후보: 삼각 격자(행 간격 L·0.866 · 홀수 행 L/2 엇갈림) + 지터, 순서 섮기
//   · 구분: big(2×2 거목, 중심 (x+1,z+1)) / small(1×1, 중심 (x+0.5,z+0.5)) / o(비나무 장식)
//   · 거리 검사: 세로좌표 해시(16블록 칸)로 이웃 9칸만 본다 — O(1)
function rrpgZ2GridAdd(g, cx, cz, kind) {
  var key = Math.floor(cx / 16) + ',' + Math.floor(cz / 16)
  if (!g[key]) g[key] = []
  g[key].push([cx, cz, kind])
}
function rrpgZ2PairOk(grid, cx, cz, kind) {
  var gx = Math.floor(cx / 16), gz = Math.floor(cz / 16)
  var dSS = RRPG_Z2_GAP + 1.0, dSB = RRPG_Z2_GAP + 1.5, dBB = RRPG_Z2_GAP + 2.0
  for (var ix = gx - 1; ix <= gx + 1; ix++) {
    for (var iz = gz - 1; iz <= gz + 1; iz++) {
      var arr = grid[ix + ',' + iz]
      if (!arr) continue
      for (var k = 0; k < arr.length; k++) {
        var oc = arr[k][2]
        var req
        if (kind === 'o' || oc === 'o') req = 4.0
        else if (kind === 'big' && oc === 'big') req = dBB
        else if (kind === 'big' || oc === 'big') req = dSB
        else req = dSS
        var dx = cx - arr[k][0], dz = cz - arr[k][1]
        if (dx * dx + dz * dz < req * req) return false
      }
    }
  }
  return true
}
function rrpgZ2Lattice(box, L, jitter, phase) {
  var cand = []
  var rowH = L * 0.8660254
  var offx = phase * 1.37, offz = phase * 0.91
  var r = 0
  for (var zc = box[2] - 10 + offz; zc <= box[3] + 10; zc += rowH, r++) {
    var off = ((r + phase) % 2) * L * 0.5
    for (var xc = box[0] - 10 + offx + off; xc <= box[1] + 10; xc += L) {
      cand.push([Math.round(xc + (rrpgRnd() - 0.5) * 2 * jitter), Math.round(zc + (rrpgRnd() - 0.5) * 2 * jitter)])
    }
  }
  for (var i = cand.length - 1; i > 0; i--) {
    var j = Math.floor(rrpgRnd() * (i + 1))
    var t = cand[i]; cand[i] = cand[j]; cand[j] = t
  }
  return cand
}
function rrpgJobScatterForest(job, deadline, startPlaced) {
  var w = RRPG_W
  var level = job.level
  var box = RRPG_ZONE_BOX[2] || [-320, 180, -80, 470]
  var z2 = job.z2s
  if (!z2) {
    z2 = job.z2s = {
      stage: 'big', phase: 0, ci: 0, cand: null, trees: 0, bigs: 0, smalls: 0, others: 0,
      fills: 0, otherTries: 0, grid: {}, latTrees: 0
    }
    // 고정 랜드마크 나무(구역 작업이 미리 심은 나무)도 간격 검사 그리드에 올라간다 — 산개 나무가 붙여 심지 않게
    for (var ri = 0; ri < RRPG_RESERVED.length; ri++) {
      var re = RRPG_RESERVED[ri]
      if (re.k === 'small') rrpgZ2GridAdd(z2.grid, re.x + 0.5, re.z + 0.5, 'small')
      else if (re.k === 'big') rrpgZ2GridAdd(z2.grid, re.x + 1, re.z + 1, 'big')
    }
    console.info('[RRPG] 숲(2구역) 전용 나무 배치 시작 — 나무 목표 ' + RRPG_Z2_TREE_TARGET + '그루(거목 ' + RRPG_Z2_BIG_TARGET + ') · 기둥 순수 간격 ≥ ' + RRPG_Z2_GAP + '칸')
  }
  var checks = 0
  var bigL = RRPG_Z2_GAP + 2.0, smallL = RRPG_Z2_GAP + 1.0
  while (true) {
    if (checks >= RRPG_Z2_CHECKS_PER_TICK) return false
    if (Date.now() >= deadline || (RRPG_PLACED_COUNT - startPlaced) >= RRPG_MAX_OPS_PER_TICK) return false
    if (z2.stage === 'big') {
      if (z2.bigs >= RRPG_Z2_BIG_TARGET || z2.phase >= RRPG_Z2_BIG_PHASES) { z2.stage = 'small'; z2.phase = 0; z2.cand = null; z2.ci = 0; continue }
      if (!z2.cand) { z2.cand = rrpgZ2Lattice(box, bigL, 0.4, z2.phase); z2.ci = 0 }
      if (z2.ci >= z2.cand.length) { z2.phase++; z2.cand = null; continue }
      var bp = z2.cand[z2.ci++]; checks++
      var bx = bp[0], bz = bp[1]
      if (w.starterZoneOf(bx, bz) !== 2) continue
      if (!rrpgScatterSiteOk(bx, bz, 2)) continue
      if (!rrpgZ2PairOk(z2.grid, bx + 1, bz + 1, 'big')) continue
      var bbn = w.starterBiomeAt ? w.starterBiomeAt(bx, bz) : 0
      // 자작나무 숲 포인트(biome 1)는 자작나무 거목이 흔하고, 일반 숲은 참나무 거목이 흔하다
      var bBirchP = (bbn === 1) ? 0.64 : 0.31
      var bKind = (rrpgRnd() < bBirchP) ? 'birch' : 'oak'
      var bTrunk = 5 + Math.floor(rrpgRnd() * 2)
      if (!rrpgTryBigTreeKind(level, bx, bz, bKind, bTrunk, true)) continue
      rrpgZ2GridAdd(z2.grid, bx + 1, bz + 1, 'big')
      z2.trees++; z2.bigs++; job.scatter.placed++
      continue
    }
    if (z2.stage === 'small') {
      if (z2.trees >= RRPG_Z2_TREE_TARGET || z2.phase >= RRPG_Z2_SMALL_PHASES) { z2.latTrees = z2.trees; z2.stage = 'fill'; z2.cand = null; z2.phase = 0; z2.ci = 0; continue }
      if (!z2.cand) { z2.cand = rrpgZ2Lattice(box, smallL, 0.3, z2.phase); z2.ci = 0 }
      if (z2.ci >= z2.cand.length) { z2.phase++; z2.cand = null; continue }
      var sp = z2.cand[z2.ci++]; checks++
      var sx = sp[0], sz = sp[1]
      if (w.starterZoneOf(sx, sz) !== 2) continue
      if (!rrpgScatterSiteOk(sx, sz, 2)) continue
      if (!rrpgZ2PairOk(z2.grid, sx + 0.5, sz + 0.5, 'small')) continue
      var sbn = w.starterBiomeAt ? w.starterBiomeAt(sx, sz) : 0
      var sBirchP = (sbn === 1) ? 0.68 : 0.32
      var sTrunk = 4 + Math.floor(rrpgRnd() * 2)
      var sh = rrpgHeightAt(sx, sz)
      if (rrpgRnd() < sBirchP) rrpgTreeBirch(level, sx, sz, sh, sTrunk, true)
      else rrpgTreeSmallOak(level, sx, sz, sh, sTrunk, true)
      rrpgZ2GridAdd(z2.grid, sx + 0.5, sz + 0.5, 'small')
      z2.trees++; z2.smalls++; job.scatter.placed++
      continue
    }
    if (z2.stage === 'fill') {
      if (z2.trees >= RRPG_Z2_TREE_TARGET || z2.fills >= RRPG_Z2_FILL_MAX) { z2.stage = 'other'; z2.otherTries = 0; continue }
      var fpt = rrpgZoneSample(2)
      var fx = fpt[0], fz = fpt[1]; z2.fills++; checks++
      if (w.starterZoneOf(fx, fz) !== 2) continue
      if (!rrpgScatterSiteOk(fx, fz, 2)) continue
      if (!rrpgZ2PairOk(z2.grid, fx + 0.5, fz + 0.5, 'small')) continue
      var fbn = w.starterBiomeAt ? w.starterBiomeAt(fx, fz) : 0
      var fBirchP = (fbn === 1) ? 0.68 : 0.32
      var fTrunk = 4 + Math.floor(rrpgRnd() * 2)
      var fh = rrpgHeightAt(fx, fz)
      if (rrpgRnd() < fBirchP) rrpgTreeBirch(level, fx, fz, fh, fTrunk, true)
      else rrpgTreeSmallOak(level, fx, fz, fh, fTrunk, true)
      rrpgZ2GridAdd(z2.grid, fx + 0.5, fz + 0.5, 'small')
      z2.trees++; z2.smalls++; job.scatter.placed++
      continue
    }
    if (z2.stage === 'other') {
      if (z2.others >= RRPG_Z2_OTHER_TARGET || z2.otherTries >= RRPG_Z2_OTHER_MAX) {
        console.info('[RRPG] 숲(2구역) 전용 배치 완료 — 나무 ' + z2.trees + '그루 (2×2 거목 ' + z2.bigs + ' · 일반 ' + z2.smalls + ' · 격자 ' + z2.latTrees + ' + 채움 ' + (z2.trees - z2.latTrees) + ') · 비나무 장식 ' + z2.others + ' · 채움 시도 ' + z2.fills)
        return true
      }
      var opt = rrpgZoneSample(2)
      var ox = opt[0], oz = opt[1]; z2.otherTries++; checks++
      if (w.starterZoneOf(ox, oz) !== 2) continue
      if (!rrpgScatterSiteOk(ox, oz, 2)) continue
      if (!rrpgZ2PairOk(z2.grid, ox + 0.5, oz + 0.5, 'o')) continue
      var obn = w.starterBiomeAt ? w.starterBiomeAt(ox, oz) : 0
      // 기존 2구역 분포의 비나무 구간(진달래·바위·낙목·버섯)에서 뽑아 그대로 배치
      var oroll = (obn === 1) ? (0.82 + rrpgRnd() * 0.149) : (0.80 + rrpgRnd() * 0.179)
      try { rrpgPlaceScatterFeature(level, ox, oz, 2, oroll) } catch (eO) { console.error('[RRPG] 숲 장식 오류: ' + eO) }
      rrpgZ2GridAdd(z2.grid, ox + 0.5, oz + 0.5, 'o')
      z2.others++; job.scatter.placed++
      continue
    }
    return true
  }
}

function rrpgJobScatter(job, deadline, startPlaced) {
  if (!job.scatter) {
    job.scatter = { zone: 1, placed: 0, attempts: 0, spots: [], targets: RRPG_SCATTER_TARGETS }
  }
  var sc = job.scatter
  var w = RRPG_W
  var starter = rrpgStarterIsland()
  while (sc.zone <= 4) {
    // 2구역 숲 — 신규 건설은 전용 지터드 격자 배치 (기존 섬 보강 decorTopUp 은 예전 무작위 방식 유지)
    if (sc.zone === 2 && !job.decorTopUp) {
      if (!rrpgJobScatterForest(job, deadline, startPlaced)) return false
      sc.zone++
      sc.placed = 0
      sc.attempts = 0
      sc.spots = []
      continue
    }
    var target = sc.targets[sc.zone]
    if (sc.placed >= target || sc.attempts >= target * 45) {
      sc.zone++
      sc.placed = 0
      sc.attempts = 0
      sc.spots = []
      continue
    }
    if (Date.now() >= deadline || (RRPG_PLACED_COUNT - startPlaced) >= RRPG_MAX_OPS_PER_TICK) return false
    sc.attempts++
    var pt = rrpgZoneSample(sc.zone)
    var x = pt[0], z = pt[1]
    if (!w.insideIsland(starter, x, z)) continue
    if (w.starterZoneOf(x, z) !== sc.zone) continue
    if (!rrpgScatterSpotFree(x, z, sc.spots, sc.zone)) continue
    // 기존 섬 보강이면 실제 블록 확인 — 2×2 거목 자리까지 비어 있어야 한다
    if (job.decorTopUp && !(rrpgDecorSpotClear(job.level, x, z) && rrpgDecorSpotClear(job.level, x + 1, z) &&
        rrpgDecorSpotClear(job.level, x, z + 1) && rrpgDecorSpotClear(job.level, x + 1, z + 1))) continue
    try { rrpgPlaceScatterFeature(job.level, x, z, sc.zone) } catch (eS) { console.error('[RRPG] 산개 장식 오류: ' + eS) }
    sc.spots.push([x, z])
    sc.placed++
  }
  job.stage = 'plants'
  return true
}

// ── 풀·꽃·버섯·고사리 산개 (구역별 바닥 테마) ─────────────────────
function rrpgJobPlants(job, deadline, startPlaced) {
  if (!job.plant) job.plant = { zone: 1, placed: 0, attempts: 0, targets: RRPG_PLANT_TARGETS }
  var pl = job.plant
  var w = RRPG_W
  var starter = rrpgStarterIsland()
  var ids, i, x, z
  while (pl.zone <= 4) {
    var target = pl.targets[pl.zone]
    if (pl.placed >= target || pl.attempts >= target * 30) {
      pl.zone++
      pl.placed = 0
      pl.attempts = 0
      continue
    }
    if (Date.now() >= deadline || (RRPG_PLACED_COUNT - startPlaced) >= RRPG_MAX_OPS_PER_TICK) return false
    for (i = 0; i < 120; i++) {
      pl.attempts++
      var ppt = rrpgZoneSample(pl.zone)
      x = ppt[0]; z = ppt[1]
      if (!w.insideIsland(starter, x, z)) continue
      if (w.starterZoneOf(x, z) !== pl.zone) continue
      if (!rrpgPlantableCell(x, z)) continue
      // 구역 경계 여백 — 꽃·풀·버섯이 경계를 넘어 다른 구역 바닥에 섞이지 않게 (v10)
      if (w.starterZoneMarginOk && !w.starterZoneMarginOk(x, z, pl.zone, RRPG_PLANT_ZONE_MARGIN)) continue
      // 나무 캐노피·구조물이 지표를 덮은 칸은 건너뛴다 (잎 위에 꽃이 뜨는 것 방지)
      var ph = rrpgHeightAt(x, z)
      var pbase = rrpgBlockIdAt(job.level, x, ph, z)
      if (pbase !== 'minecraft:grass_block' && pbase !== 'minecraft:podzol' && pbase !== 'minecraft:moss_block' && pbase !== 'minecraft:mycelium') continue
      var pabove = rrpgBlockIdAt(job.level, x, ph + 1, z)
      if (pabove && pabove !== 'minecraft:air' && pabove !== 'minecraft:cave_air') continue
      var pbn = w.starterBiomeAt ? w.starterBiomeAt(x, z) : 0
      if (pl.zone === 1) {
        // 초원 — 꽃밭: 들꽃 + 키 큰 꽃(해바라기·라일락·모란·장미) + 긴 풀
        if (pbn === 1) ids = ['minecraft:short_grass', 'minecraft:short_grass', 'minecraft:fern', 'minecraft:pink_petals', 'minecraft:pink_petals', 'minecraft:azure_bluet', 'minecraft:lily_of_the_valley', 'minecraft:peony', 'minecraft:lilac']
        else ids = ['minecraft:short_grass', 'minecraft:short_grass', 'minecraft:tall_grass', 'minecraft:fern', 'minecraft:poppy', 'minecraft:dandelion', 'minecraft:azure_bluet', 'minecraft:oxeye_daisy', 'minecraft:cornflower', 'minecraft:allium', 'minecraft:sunflower', 'minecraft:lilac', 'minecraft:peony', 'minecraft:rose_bush']
      }
      else if (pl.zone === 2) ids = ['minecraft:short_grass', 'minecraft:short_grass', 'minecraft:fern', 'minecraft:fern', 'minecraft:large_fern', 'minecraft:moss_carpet', 'minecraft:moss_carpet', 'minecraft:azalea', 'minecraft:flowering_azalea', 'minecraft:lily_of_the_valley', 'minecraft:oxeye_daisy', 'minecraft:brown_mushroom', 'minecraft:sweet_berry_bush[age=2]']
      else if (pl.zone === 3) ids = ['minecraft:fern', 'minecraft:fern', 'minecraft:large_fern', 'minecraft:large_fern', 'minecraft:short_grass', 'minecraft:brown_mushroom', 'minecraft:brown_mushroom', 'minecraft:red_mushroom', 'minecraft:moss_carpet', 'minecraft:dead_bush', 'minecraft:sweet_berry_bush[age=2]']
      else ids = ['minecraft:brown_mushroom', 'minecraft:brown_mushroom', 'minecraft:red_mushroom', 'minecraft:red_mushroom', 'minecraft:fern', 'minecraft:large_fern', 'minecraft:short_grass', 'minecraft:moss_carpet']
      rrpgPlacePlant(job.level, x, rrpgHeightAt(x, z) + 1, z, ids[Math.floor(rrpgRnd() * ids.length)])
      pl.placed++
      if (pl.placed >= target) break
      if ((RRPG_PLACED_COUNT - startPlaced) >= RRPG_MAX_OPS_PER_TICK) break
    }
    if (Date.now() >= deadline || (RRPG_PLACED_COUNT - startPlaced) >= RRPG_MAX_OPS_PER_TICK) return false
  }
  job.stage = 'finish'
  return true
}

// ── 생성 확인 목록 (v13) — 2026-12-29 분리: safeOnly=안전구역 섬만 · false=1섬 본섬만 ──
function rrpgBuildChecks(safeOnly) {
  var checks = []
  function add(x, y, z, id) { checks.push({ x: x, y: y, z: z, id: id }) }
  function addAny(x, y, z, ids) { checks.push({ x: x, y: y, z: z, any: ids, id: ids[0] }) }
  function addRoad(x, z) { var hh = rrpgHeightAt(x, z); add(x, hh, z, rrpgSurfaceId(x, z, hh)) }
  var vx = RRPG_VILLAGE_X, vz = RRPG_VILLAGE_Z
  var w = RRPG_W
  var i, k
  if (safeOnly) {
  // ── 안전구역 섬(모험가 마을) — 표지판 0기 (v13) ──────────────
  add(vx, 64, vz, 'minecraft:polished_andesite')
  add(vx, 65, vz, 'minecraft:air')
  add(vx, 66, vz, 'minecraft:air')
  add(vx + 4, 65, vz, 'minecraft:air')
  add(vx + 5, 65, vz, 'minecraft:air')
  add(vx, 65, vz + 5, 'minecraft:air')
  // 랜턴 기둥 · 벤치
  add(vx + 5, 68, vz + 5, 'minecraft:lantern')
  add(vx + 5, 67, vz + 5, 'minecraft:chiseled_stone_bricks')
  add(vx + 3, 65, vz + 8, 'minecraft:spruce_stairs')
  // 집 4채 — 대장간(북서) · 잡화 상점(북동) · 여관(남동) · 약초 상점(남서)
  add(vx - 16, 64, vz - 16, 'minecraft:cobblestone')
  add(vx - 19, 68, vz - 19, 'minecraft:stripped_oak_log')
  add(vx - 16, 72, vz - 16, 'minecraft:deepslate_tiles')
  add(vx - 17, 65, vz - 17, 'minecraft:anvil')
  add(vx - 15, 65, vz - 17, 'minecraft:smithing_table')
  add(vx - 13, 65, vz - 16, 'minecraft:air')
  add(vx - 12, 65, vz - 16, 'minecraft:lantern')
  add(vx + 16, 64, vz - 16, 'minecraft:oak_planks')
  add(vx + 19, 68, vz - 19, 'minecraft:stripped_spruce_log')
  add(vx + 19, 66, vz - 16, 'minecraft:glass_pane')
  add(vx + 16, 72, vz - 16, 'minecraft:spruce_planks')
  add(vx + 15, 65, vz - 17, 'minecraft:barrel')
  add(vx + 12, 65, vz - 16, 'minecraft:lantern')
  add(vx + 16, 64, vz + 16, 'minecraft:spruce_planks')
  add(vx + 19, 66, vz + 16, 'minecraft:glass_pane')
  add(vx + 16, 72, vz + 16, 'minecraft:dark_oak_planks')
  add(vx + 17, 65, vz + 15, 'minecraft:hay_block')
  add(vx + 12, 65, vz + 16, 'minecraft:lantern')
  add(vx - 16, 64, vz + 16, 'minecraft:stone_bricks')
  add(vx - 19, 66, vz + 16, 'minecraft:glass_pane')
  add(vx - 16, 72, vz + 16, 'minecraft:mossy_stone_bricks')
  add(vx - 17, 65, vz + 15, 'minecraft:brewing_stand')
  add(vx - 15, 65, vz + 15, 'minecraft:cauldron')
  add(vx - 12, 65, vz + 16, 'minecraft:lantern')
  // 남쪽 외곽 우물·분수대
  add(vx + 1, 65, vz + 25, 'minecraft:water')
  add(vx, 66, vz + 25, 'minecraft:chiseled_stone_bricks')
  add(vx, 67, vz + 25, 'minecraft:sea_lantern')
  add(vx + 3, 65, vz + 25, 'minecraft:stone_bricks')
  // 동쪽 모험 대륙 출발 포탈 아치 · 서쪽 생활 월드 귀환 포탈 아치
  add(vx + 28, 65, vz + 2, 'minecraft:chiseled_stone_bricks')
  add(vx + 28, 69, vz, 'minecraft:stone_bricks')
  add(vx + 28, 69, vz + 3, 'minecraft:mossy_stone_bricks')
  add(vx + 28, 68, vz, 'minecraft:lantern')
  add(vx - 28, 65, vz + 2, 'minecraft:chiseled_stone_bricks')
  add(vx - 28, 66, vz + 2, 'minecraft:mossy_stone_bricks')
  add(vx - 28, 69, vz, 'minecraft:stone_bricks')
  add(vx - 28, 68, vz, 'minecraft:lantern')
  // 북쪽 훈련 허수아비 구역
  add(vx - 6, 65, vz - 22, 'minecraft:oak_fence')
  add(vx + 6, 65, vz - 22, 'minecraft:oak_fence')
  add(vx, 65, vz - 27, 'minecraft:oak_fence')
  add(vx, 65, vz - 18, 'minecraft:air')
  add(vx - 4, 66, vz - 25, 'minecraft:hay_block')
  add(vx, 64, vz - 22, 'minecraft:coarse_dirt')
  add(vx, 65, vz - 22, 'minecraft:air')
  // 마을 나무 · 해안 모래톱
  add(vx + 9, 64, vz + 9, 'minecraft:rooted_dirt')
  add(vx + 9, 65, vz + 9, 'minecraft:cherry_log')
  add(vx + 27, 65, vz + 11, 'minecraft:oak_log')
  add(vx + 13, 65, vz + 31, 'minecraft:cherry_log')
  add(vx - 32, 65, vz + 35, 'minecraft:cobblestone')
  add(vx - 32, 66, vz + 35, 'minecraft:mossy_cobblestone')
  add(vx, 63, vz + 52, 'minecraft:sand')
  add(vx, 64, vz + 52, 'minecraft:air')
  add(vx, 53, vz, 'minecraft:bedrock')
  return checks
  }
  // ── 1섬 본섬(모험 대륙 ±640) — 생성 확인 ─────────────────────
  var lm = w.STARTER.landmarks || {}
  // 모험 대륙 도착 관문 (v14 시작 지점 -497,68,269) — 표지판 없음 · 아치 반폭 동적
  var ag = RRPG_SAFE_ISLAND.gate
  if (ag) {
    var agBase = rrpgGateBaseY(ag.x, ag.z, false)
    var agSpan = rrpgAdventureGateSpan(ag.x, ag.z)
    add(ag.x, rrpgHeightAt(ag.x, ag.z), ag.z, 'minecraft:stone_bricks')
    add(ag.x + 2, rrpgHeightAt(ag.x + 2, ag.z + 2), ag.z + 2, 'minecraft:polished_andesite')
    add(ag.x, agBase + 1, ag.z + agSpan, 'minecraft:chiseled_stone_bricks')
    add(ag.x, agBase + 1, ag.z - agSpan, 'minecraft:chiseled_stone_bricks')
    add(ag.x, agBase + 5, ag.z, 'minecraft:stone_bricks')
    add(ag.x, agBase + 4, ag.z, 'minecraft:lantern')
  }
  // ── v13 구역 대표 지면 (은은한 색 변주 포함) — 도로·포켓·물·협곡·절벽 아닌 자리를 찾아 대표 1곳씩 ──
  var zTypes = [null,
    ['minecraft:grass_block', 'minecraft:moss_block', 'minecraft:coarse_dirt'],
    ['minecraft:moss_block', 'minecraft:rooted_dirt', 'minecraft:grass_block'],
    ['minecraft:podzol', 'minecraft:coarse_dirt', 'minecraft:rooted_dirt'],
    ['minecraft:mycelium', 'minecraft:podzol', 'minecraft:mud', 'minecraft:soul_soil']]
  for (i = 1; i <= 4; i++) {
    var bx = RRPG_ZONE_BOX[i] || [-600, 600, -600, 600]
    var found = false
    for (var sx2 = bx[0]; sx2 <= bx[1] && !found; sx2 += 13) {
      for (var sz2 = bx[2]; sz2 <= bx[3] && !found; sz2 += 13) {
        if (w.starterZoneOf(sx2, sz2) !== i) continue
        if (rrpgWaterYAt(sx2, sz2) >= 0) continue
        if (w.starterRoadDistance(sx2, sz2) <= 3) continue
        if (w.starterInPocket && w.starterInPocket(sx2, sz2, 2)) continue
        if (w.starterFeatureAt(sx2, sz2) !== 0) continue
        if (w.starterCoastDist(sx2, sz2) < 10) continue
        if (w.starterSlopeAt(sx2, sz2) > 0.4) continue
        if (!rrpgReservedFree(sx2, sz2, -2)) continue
        addAny(sx2, rrpgHeightAt(sx2, sz2), sz2, zTypes[i])
        found = true
      }
    }
  }
  // ── 도로 13구간(s01~s14) — 노선마다 가운데 표본 2곳 + 양끝 표본 1곳 (교량 구간 제외) ──
  var rnames = ['s01', 's02', 's03', 's04', 's06', 's07', 's08', 's09', 's10', 's11', 's12', 's13', 's14']
  for (i = 0; i < rnames.length; i++) {
    var rd = w.STARTER.roads[rnames[i]]
    if (!rd || !rd.pts || rd.pts.length < 4) continue
    var pts = rd.pts
    var idxs = [Math.floor(pts.length * 0.25), Math.floor(pts.length * 0.5), Math.floor(pts.length * 0.75)]
    for (k = 0; k < idxs.length; k++) {
      var pp = pts[idxs[k]]
      var prx = Math.round(pp[0]), prz = Math.round(pp[1])
      var ftp = (w.starterFeatureAt ? w.starterFeatureAt(prx, prz) : 0)
      if (ftp === 6 || ftp === 7) continue
      if (rrpgWaterYAt(prx, prz) >= 0) continue
      if (w.starterInPocket && w.starterInPocket(prx, prz, 0)) continue
      addRoad(prx, prz)
    }
  }
  // ── 사냥터 공터 H1~H14 14곳 — 중심 지면 ──────────────────────────────
  for (i = 0; i < w.STARTER.pockets.length; i++) {
    var pk = w.STARTER.pockets[i]
    addAny(Math.round(pk.x), rrpgHeightAt(Math.round(pk.x), Math.round(pk.z)), Math.round(pk.z),
      ['minecraft:grass_block', 'minecraft:moss_block', 'minecraft:podzol', 'minecraft:mycelium', 'minecraft:coarse_dirt', 'minecraft:rooted_dirt', 'minecraft:mud', 'minecraft:soul_soil', 'minecraft:stone_bricks', 'minecraft:deepslate_tiles'])
  }
  // ── 협곡 다리 3곳 — 상판 중앙 ────────────────────────────────
  var bs = w.STARTER.bridges || []
  for (i = 0; i < bs.length; i++) {
    var br = bs[i]
    var deckY = Math.round(br.y)
    var dId = (br.style === 'wood') ? 'minecraft:spruce_planks' : 'minecraft:stone_bricks'
    add(Math.round(br.x), deckY, Math.round(br.z), dId)
  }
  // ── 구간 관문 아치 4곳 (표지판 없음) ──────────────────────────
  var gs = w.STARTER.gates
  for (i = 0; i < gs.length; i++) {
    var g = gs[i]
    var style = RRPG_GATE_STYLES[i] || RRPG_GATE_STYLES[0]
    var bY = rrpgGateBaseY(g.x, g.z, g.alongZ)
    var gateSpan = rrpgGateSpan(g)
    var gp1x = g.alongZ ? g.x - gateSpan : g.x, gp1z = g.alongZ ? g.z : g.z - gateSpan
    var gp2x = g.alongZ ? g.x + gateSpan : g.x, gp2z = g.alongZ ? g.z : g.z + gateSpan
    var ge2x = g.alongZ ? g.x + gateSpan + 1 : g.x, ge2z = g.alongZ ? g.z : g.z + gateSpan + 1
    add(gp1x, bY + 1, gp1z, style.pillar[0])
    add(gp2x, bY + 1, gp2z, style.pillar[0])
    add(ge2x, bY + 5, ge2z, style.beamEdge)
    add(g.x, bY + 5, g.z, style.beam)
    add(g.x, bY + 4, g.z, 'minecraft:lantern')
  }
  // ── v13 랜드마크 ──────────────────────────────────────────────
  // 초원 정자 · 풍차
  var gzc = lm.gazebo || { x: -438, z: 366 }
  var gzb = rrpgFootprintBaseY(gzc.x, gzc.z, 2)
  add(gzc.x, gzb + 8, gzc.z, 'minecraft:lantern')
  add(gzc.x - 3, gzb + 3, gzc.z, 'minecraft:lantern')
  var wmc = lm.windmill || { x: -272, z: 282 }
  var wmb = rrpgFootprintBaseY(wmc.x, wmc.z, 2)
  add(wmc.x, wmb + 15, wmc.z, 'minecraft:lantern')
  add(wmc.x, wmb + 1, wmc.z + 2, 'minecraft:cobblestone')
  // 숲 보초탑 · 거울호수 선착장
  var wkc = lm.watchtower || { x: -124, z: 148 }
  var wkb = rrpgFootprintBaseY(wkc.x, wkc.z, 3)
  add(wkc.x, wkb + 15, wkc.z, 'minecraft:soul_lantern')
  add(wkc.x, wkb + 6, wkc.z + 2, 'minecraft:chiseled_deepslate')
  var dkc = lm.dock || { x: -130, z: 120 }
  var wlDk = rrpgWaterYAt(dkc.x, dkc.z - 4)
  if (wlDk < 0) wlDk = 71
  add(dkc.x - 2, wlDk + 3, dkc.z - 10, 'minecraft:lantern')
  add(dkc.x - 2, wlDk + 2, dkc.z - 10, 'minecraft:oak_fence')
  add(dkc.x, wlDk + 1, dkc.z - 5, 'minecraft:spruce_planks')
  // 어두운 숲 이끼 제단 · 고대 석조 유적
  var dac = lm.darkAltar || { x: -298, z: -162 }
  var dab = rrpgFootprintBaseY(dac.x, dac.z, 3)
  add(dac.x, dab + 6, dac.z, 'minecraft:soul_lantern')
  add(dac.x, dab + 4, dac.z, 'minecraft:obsidian')
  add(dac.x - 3, dab + 6, dac.z - 3, 'minecraft:soul_lantern')
  var drc = lm.darkRuin || { x: -8, z: -302 }
  var drb = rrpgFootprintBaseY(drc.x, drc.z, 1)
  add(drc.x, drb + 8, drc.z, 'minecraft:lantern')
  add(drc.x, drb + 7, drc.z, 'minecraft:chiseled_stone_bricks')
  // 늪지 고대 폐허 탑 2곳
  var rsc = lm.ruins || [{ x: 362, z: 78 }, { x: 396, z: 78 }]
  for (i = 0; i < rsc.length; i++) {
    var rb = rrpgFootprintBaseY(rsc[i].x, rsc[i].z, 2)
    add(rsc[i].x, rb + 9 + (i % 2), rsc[i].z, 'minecraft:soul_lantern')
  }
  // 늪지 버드나무 3그루 — 기둥(2×2 다크오크) 확인
  var wls = lm.swampWillows || []
  for (i = 0; i < wls.length; i++) {
    if (!rrpgTreeSpotOk(wls[i].x, wls[i].z, 3)) continue
    add(wls[i].x, rrpgHeightAt(wls[i].x, wls[i].z) + 1, wls[i].z, 'minecraft:dark_oak_log')
  }
  // 2026-12-29 형락님 — 옛 균사체 포자 군주 보스 제단(500,38)은 비활성화(rrpgTaskBossPad)라 생성 확인 항목 9곳을 제거.
  //   (실제 공허의 꽃 제단 (443,-285 · v16 보스 입구)은 RpgBossVoid_Server_v1.js 담당 — 여기서 검증하지 않는다)
  // 동쪽 고대 폐허 부두 (v16 — shore(544,148) → pier(554,158) 대각 잔교 · rrpgTaskEastDock 과 같은 식)
  var edc = w.STARTER.eastDock || { shore: [544, 148], pier: [554, 158] }
  var edSx = edc.shore[0], edSz = edc.shore[1], edPx = edc.pier[0], edPz = edc.pier[1]
  var edVx = edPx - edSx, edVz = edPz - edSz
  var edLen = Math.sqrt(edVx * edVx + edVz * edVz); if (edLen < 0.001) edLen = 1
  var edUx = edVx / edLen, edUz = edVz / edLen, edNx = -edUz, edNz = edUx
  var edDeck = rrpgHeightAt(edSx, edSz)
  if (rrpgWaterYAt(edSx, edSz) >= 0) edDeck = rrpgWaterYAt(edSx, edSz) + 1
  var edEndT = Math.ceil((edLen + 2) / 0.5) * 0.5
  var edEndX = Math.round(edSx + edUx * edEndT), edEndZ = Math.round(edSz + edUz * edEndT)
  addAny(edEndX, edDeck, edEndZ, ['minecraft:dark_oak_planks', 'minecraft:spruce_planks'])
  add(Math.round(edSx + edUx * edEndT - edNx), edDeck + 3, Math.round(edSz + edUz * edEndT - edNz), 'minecraft:soul_lantern')
  // 물 — 연못 중 육지에 있는 곳(수면 floor(wl)) · 강물 · 개울
  var ps2 = w.STARTER.ponds
  for (i = 0; i < ps2.length; i++) {
    var ppx = Math.round(ps2[i].x), ppz = Math.round(ps2[i].z)
    var pwl = rrpgWaterYAt(ppx, ppz)
    if (pwl < 0) continue
    add(ppx, pwl, ppz, 'minecraft:water')
  }
  add(86, 68, 96, 'minecraft:water')
  var stc = w.STARTER.stream
  var sp2 = stc[Math.floor(stc.length / 2)]
  add(Math.round(sp2[0]), rrpgWaterYAt(Math.round(sp2[0]), Math.round(sp2[1])), Math.round(sp2[1]), 'minecraft:water')
  return checks
}

function rrpgVerifyBuild(level, safeOnly) {
  var checks = rrpgBuildChecks(!!safeOnly)
  var failCount = 0
  for (var i = 0; i < checks.length; i++) {
    var c = checks[i]
    var id = rrpgBlockIdAt(level, c.x, c.y, c.z)
    var ok = c.any ? (c.any.indexOf(id) >= 0) : (id === c.id)
    if (!ok) {
      failCount++
      if (failCount <= 8) console.error('[RRPG] 생성 확인 실패: (' + c.x + ',' + c.y + ',' + c.z + ') 기대=' + (c.any ? c.any.join('|') : c.id) + ' 실제=' + id)
    }
  }
  if (failCount > 8) console.error('[RRPG] 생성 확인 실패가 더 있음 — 총 ' + failCount + '곳 / ' + checks.length + '곳')
  return failCount === 0
}

function rrpgJobFinish(job) {
  var ok = false
  try { ok = rrpgVerifyBuild(job.level, job.safeOnly) } catch (eV) { ok = false }
  if (job.forceloadOn) {
    if (job.safeOnly) rrpgForceloadSafeOnly(job.server, false)
    else rrpgForceloadAll(job.server, false)
  }
  job.forceloadOn = false
  var ms = Date.now() - job.startedAt
  var good = ok && RRPG_BUILD_ERRORS === 0
  if (good) {
    if (job.safeOnly) {
      // 안전구역 재생성 완료 — 본섬 완료 표식(RRPG_BUILT_KEY·복구/장식/거목 표식)은 1섬 재생성만 세운다 (완전 분리)
      try { job.server.persistentData.putString(RRPG_SAFE_BUILT_KEY, '1') } catch (eS0) {}
      // v8 → v9: 옛 자리(-520,420)에 남은 허수아비·라벨 엔티티를 정리한다 (공중에 뜬 잔여물 방지)
      try { job.server.runCommandSilent('execute in ' + RRPG_DIM + ' run kill @e[tag=rrpg_dummy]') } catch (eK0) {}
      try { job.server.runCommandSilent('execute in ' + RRPG_DIM + ' run kill @e[tag=rrpg_dummy_label]') } catch (eK1) {}
    } else {
      try { job.server.persistentData.putString(RRPG_BUILT_KEY, '1') } catch (eS) {}
      // 새로 지은 섬은 모래·자갈 지지층이 보장되므로 복구 스캔이 필요 없다.
      try { job.server.persistentData.putString(RRPG_GRAVITY_REPAIR_KEY, '1') } catch (eR) {}
      // 새로 지은 섬은 새 밀도·테마 장식으로 지어졌으므로 보강이 필요 없다.
      try { job.server.persistentData.putString(RRPG_DECOR_KEY, '1') } catch (eD) {}
      // 새로 지은 섬은 처음부터 거목이라 개조가 필요 없다.
      try { job.server.persistentData.putString(RRPG_TREE_KEY, '1') } catch (eT) {}
    }
    var doneScope = job.safeOnly
      ? ('안전구역 섬 모험가 마을 ' + RRPG_VILLAGE_X + ',' + RRPG_VILLAGE_Z + ' 만 재생성 — 본섬 ±640 미포함 · v13 계단식 4단계 고도 · 표지판 0기')
      : ('1섬(본섬 ±640)만 재생성 — 안전구역 섬 미포함 · v16 새 동선 13구간 S01~S14 · 사냥터 공터 H1~H14 14곳 · 표지판 0기 · 반경 ' + RRPG_RADIUS)
    console.info('[RRPG] 시작 섬 생성 완료 — ' + ms + 'ms · 배치 ' + RRPG_PLACED_COUNT + ' · 명령 ' + RRPG_CMD_COUNT + ' · 배치 오류 ' + RRPG_BUILD_ERRORS + ' (' + doneScope + ')')
  } else {
    console.error('[RRPG] ' + (job.safeOnly ? '안전구역 생성 확인 실패' : '1섬(본섬 ±640) 생성 확인 실패 — 안전구역 섬 미포함') + ' — 검증=' + ok + ' · 배치 오류 ' + RRPG_BUILD_ERRORS + ' · 다음 요청 때 다시 시도')
  }
  if (job.waiting) {
    rrpgMoveWaitPlayersToVillage(job)
    try { rrpgClearWaitingPlatform(job.level, job) } catch (eWP) {}
  }
  if (good) rrpgJobTickProgress(job)
  job.stage = 'done'
  RRPG_JOB = null
  try {
    var lkF = (RRPG_W && RRPG_W.buildLock) ? RRPG_W.buildLock : null
    if (lkF) lkF.release(job.safeOnly ? 'safe' : 'island1', good ? 'done' : 'verify_fail')
  } catch (eLkF) {}
}

function rrpgEnsureBuilt(server, force) {
  try {
    if (String(server.persistentData.getString(RRPG_BUILT_KEY) || '') === '1') return true
  } catch (eFlag) {}
  // 2026-12-29 형락님: 자동 생성 OFF — 시작 섬은 OP 수동 명령(/rrpg 1섬 재생성)으로만 시작한다.
  return false
}

// 대륙·포탈 스크립트에서 부르는 시작 섬 준비 확인 — 완료면 true, 아니면 false (자동 시작 안 함 · 수동 명령 전용)
function rrpgEnsureStarterReady(server) {
  if (!server) return false
  try {
    if (String(server.persistentData.getString(RRPG_BUILT_KEY) || '') === '1') return true
  } catch (e0) {}
  return false
}

// ══════════════════════════════════════════════════════════════
// 7) 플레이어 상태 · 시선각 · 복귀 좌표
// ══════════════════════════════════════════════════════════════
function rrpgPlayerKey(p) {
  if (!p) return 'player'
  try { if (p.uuid) return String(p.uuid) } catch (e0) {}
  try { if (typeof p.getStringUUID === 'function') return String(p.getStringUUID()) } catch (e1) {}
  try { if (p.username) return String(p.username) } catch (e2) {}
  return 'player'
}

function rrpgPlayerName(p) {
  try { var n = String(p.username); if (n && n !== 'undefined') return n } catch (e0) {}
  try { var n2 = String(p.getUsername()); if (n2 && n2 !== 'undefined') return n2 } catch (e1) {}
  try { var n3 = String(p.name); if (n3 && n3 !== 'undefined') return n3 } catch (e2) {}
  return '@p'
}

// 1.21.1 Entity: getYRot()/getXRot() 정식 · KubeJS 프로퍼티 yRot/xRot · 구코드 yaw/pitch
function rrpgYawOf(e) {
  try { if (typeof e.getYRot === 'function') { var v = Number(e.getYRot()); if (isFinite(v)) return v } } catch (e0) {}
  try { var v2 = Number(e.yRot); if (isFinite(v2)) return v2 } catch (e1) {}
  try { var v3 = Number(e.yaw); if (isFinite(v3)) return v3 } catch (e2) {}
  return 0
}

function rrpgPitchOf(e) {
  try { if (typeof e.getXRot === 'function') { var v = Number(e.getXRot()); if (isFinite(v)) return v } } catch (e0) {}
  try { var v2 = Number(e.xRot); if (isFinite(v2)) return v2 } catch (e1) {}
  try { var v3 = Number(e.pitch); if (isFinite(v3)) return v3 } catch (e2) {}
  return 0
}

function rrpgFormatCoord(v) {
  var n = Number(v)
  if (!isFinite(n)) return '0'
  var r = Math.round(n * 1000) / 1000
  if (r === 0) return '0'
  return String(r)
}

function rrpgReadReturn(p) {
  try {
    var raw = String(p.persistentData.getString(RRPG_RETURN_KEY) || '')
    if (!raw) return null
    var parts = raw.split('|')
    if (parts.length !== 6) return null
    if (!/^[a-z0-9_.-]+:[a-z0-9_.\/-]+$/.test(parts[0])) return null
    if (parts[0] === RRPG_DIM) return null
    var nums = []
    for (var i = 1; i < 6; i++) {
      var str = String(parts[i]).trim()
      if (!str || str === 'NaN' || str === 'undefined' || str === 'null') return null
      var n = Number(str)
      if (!isFinite(n)) return null
      nums.push(n)
    }
    if (nums[0] < -30000000 || nums[0] > 30000000) return null
    if (nums[1] < -64 || nums[1] > 320) return null
    if (nums[2] < -30000000 || nums[2] > 30000000) return null
    var yaw = nums[3] % 360
    if (yaw > 180) yaw -= 360
    if (yaw < -180) yaw += 360
    var pitch = rrpgClamp(nums[4], -90, 90)
    return { dim: parts[0], x: nums[0], y: nums[1], z: nums[2], yaw: yaw, pitch: pitch }
  } catch (e) {
    return null
  }
}

function rrpgGoRrpg(ctx) {
  var p = null
  try { p = ctx.source.player } catch (e) { p = null }
  if (!p) return 0
  var ready = rrpgEnsureBuilt(p.server, false)
  if (!ready) {
    var job = RRPG_JOB
    var pct = job ? (job.progress | 0) : 0
    if (job && job.villageReady && !job.fullClear) {
      var vn = rrpgPlayerName(p)
      try {
        p.server.runCommandSilent('execute in ' + RRPG_DIM + ' run tp ' + vn + ' ' +
          rrpgFormatCoord(RRPG_VILLAGE_X + 0.5) + ' ' + (RRPG_TOP_Y + 1) + ' ' + rrpgFormatCoord(RRPG_VILLAGE_Z + 0.5) + ' 0 0')
      } catch (eTp0) {}
      delete RRPG_ZONE_CACHE[rrpgPlayerKey(p)]
      p.tell('§eRRPG 시작 섬을 새로 만드는 중이에요 (진행률 ' + pct + '%). 안전구역 마을 중앙 광장에서 잠시 기다려 주세요.')
      return 1
    }
    if (job) p.tell('§cRRPG 시작 섬을 만드는 중이에요. 잠시 뒤 다시 시도해 주세요. (진행률 ' + pct + '%)')
    else p.tell('§cRRPG 시작 섬이 아직 생성되지 않았어요. OP 가 §e/rrpg 1섬 재생성 §c을 먼저 실행해야 합니다.')
    return 0
  }
  var inRrpg = isRrpgDimension(p)
  if (!inRrpg) {
    try {
      var px = Number(p.x), py = Number(p.y), pz = Number(p.z)
      if (!isFinite(px)) px = 0
      if (!isFinite(py)) py = 64
      if (!isFinite(pz)) pz = 0
      var yaw = rrpgYawOf(p)
      var pitch = rrpgPitchOf(p)
      var dimId = rrpgDimString(p)
      if (!dimId) dimId = 'minecraft:overworld'
      p.persistentData.putString(RRPG_RETURN_KEY,
        dimId + '|' + rrpgFormatCoord(px) + '|' + rrpgFormatCoord(py) + '|' + rrpgFormatCoord(pz) + '|' + rrpgFormatCoord(yaw) + '|' + rrpgFormatCoord(pitch))
    } catch (eSave) {}
  }
  var name = rrpgPlayerName(p)
  p.server.runCommandSilent('execute in ' + RRPG_DIM + ' run tp ' + name + ' ' +
    rrpgFormatCoord(RRPG_VILLAGE_X + 0.5) + ' ' + (RRPG_TOP_Y + 1) + ' ' + rrpgFormatCoord(RRPG_VILLAGE_Z + 0.5) + ' 0 0')
  delete RRPG_ZONE_CACHE[rrpgPlayerKey(p)]
  if (inRrpg) p.tell('§a이미 RRPG 사냥터에 있어요. 안전구역 마을 중앙 광장으로 이동했어요.')
  else p.tell('§aRRPG 사냥터로 이동했어요. 돌아갈 땐 §e/생활월드')
  return 1
}

function rrpgGoHome(ctx) {
  var p = null
  try { p = ctx.source.player } catch (e) { p = null }
  if (!p) return 0
  if (!isRrpgDimension(p)) {
    p.tell('§e이미 생활 월드에 있어요. RRPG 사냥터로 가려면 §a/rrpg §e(또는 §a/모험차원§e)를 입력해주세요.')
    return 1
  }
  var dest = rrpgReadReturn(p)
  var name = rrpgPlayerName(p)
  if (dest) {
    p.server.runCommandSilent('execute in ' + dest.dim + ' run tp ' + name + ' ' +
      rrpgFormatCoord(dest.x) + ' ' + rrpgFormatCoord(dest.y) + ' ' + rrpgFormatCoord(dest.z) + ' ' +
      rrpgFormatCoord(dest.yaw) + ' ' + rrpgFormatCoord(dest.pitch))
    p.tell('§a생활 월드로 돌아왔어요.')
  } else {
    p.server.runCommandSilent('execute in minecraft:overworld run spreadplayers 0 0 0 16 false ' + name)
    p.tell('§a생활 월드(오버월드)로 돌아왔어요.')
  }
  delete RRPG_ZONE_CACHE[rrpgPlayerKey(p)]
  return 1
}

function rrpgRegenerate(ctx) {
  var srv = null
  try { srv = ctx.source.server } catch (e0) { srv = null }
  var p = null
  try { p = ctx.source.player } catch (e1) { p = null }
  if (!srv) return 0
  if (RRPG_JOB) {
    try { if (p) p.tell('§e이미 시작 섬을 만드는 중이에요. (진행률 ' + (RRPG_JOB.progress | 0) + '%)') } catch (e2) {}
    return 0
  }
  var started = rrpgStartBuild(srv, true)
  try {
    if (p) {
      if (started) p.tell('§aRRPG 시작 섬 재생성을 시작했어요. 완성될 때까지 안내에 따라 잠시 기다려 주세요.')
      else p.tell('§c재생성을 시작하지 못했어요. 서버 로그를 확인해주세요.')
    }
  } catch (e3) {}
  return started ? 1 : 0
}

function rrpgMoveRrpgPlayersToPlaza(server) {
  rrpgMoveRrpgPlayersToVillage(server)
}

// ══════════════════════════════════════════════════════════════
// 8) 엔티티 판정 · 구간 안내 · 공허 구제
// ══════════════════════════════════════════════════════════════
function rrpgNormalizeId(raw) {
  var s = String(raw || '').toLowerCase()
  if (s.indexOf('entity.minecraft.') === 0) return 'minecraft:' + s.substring(17)
  if (s.indexOf('block.minecraft.') === 0) return 'minecraft:' + s.substring(16)
  if (s.indexOf('entity.') === 0) return s.substring(7)
  var m = /[a-z0-9_.-]+:[a-z0-9_.\/-]+/.exec(s)
  if (m) return m[0]
  return ''
}

function rrpgEntityId(ent) {
  var raw = ''
  try { raw = String(ent.type) } catch (e0) {}
  if (!raw || raw.indexOf(':') < 0) {
    try { raw = String(ent.getType().kjs$getId()) } catch (e1) {}
  }
  if (!raw || raw.indexOf(':') < 0) {
    try { raw = String(ent.getType().location()) } catch (e2) {}
  }
  return rrpgNormalizeId(raw)
}

function rrpgIsPlayerEntity(ent) {
  if (!ent) return false
  try { if (typeof ent.isPlayer === 'function' && ent.isPlayer()) return true } catch (e0) {}
  if (RRPG_PLAYER_CLASS === null) {
    try { RRPG_PLAYER_CLASS = Java.loadClass('net.minecraft.world.entity.player.Player') } catch (e1) { RRPG_PLAYER_CLASS = undefined }
  }
  if (RRPG_PLAYER_CLASS) {
    try { if (ent instanceof RRPG_PLAYER_CLASS) return true } catch (e2) {}
  }
  return rrpgEntityId(ent) === 'minecraft:player'
}

function rrpgIsHostile(ent, id) {
  if (RRPG_BOSS_IDS[id]) return false
  if (RRPG_HOSTILE_IDS[id]) return true
  if (RRPG_MONSTER_CLASS === null) {
    try { RRPG_MONSTER_CLASS = Java.loadClass('net.minecraft.world.entity.monster.Monster') } catch (e0) { RRPG_MONSTER_CLASS = undefined }
  }
  if (RRPG_MONSTER_CLASS) {
    try { if (ent instanceof RRPG_MONSTER_CLASS) return true } catch (e1) {}
  }
  return false
}

function rrpgDiscard(ent) {
  if (!ent) return false
  try { if (typeof ent.discard === 'function') { ent.discard(); return true } } catch (e0) {}
  try { if (typeof ent.kill === 'function') { ent.kill(); return true } } catch (e1) {}
  return false
}

function rrpgShouldBlockSpawn(event) {
  var ent = null
  try { ent = event.getEntity() } catch (e0) { ent = null }
  if (!ent) { try { ent = event.entity } catch (e1) { ent = null } }
  if (!ent) return false
  if (rrpgIsPlayerEntity(ent)) return false
  var inRrpg = false
  try { var lv = event.level; if (lv) inRrpg = isRrpgDimension(lv) } catch (e2) {}
  if (!inRrpg) inRrpg = isRrpgDimension(ent)
  if (!inRrpg) return false
  var id = rrpgEntityId(ent)
  if (!rrpgIsHostile(ent, id)) return false
  var bx = NaN, bz = NaN
  try { bx = Number(event.x); bz = Number(event.z) } catch (e3) {}
  if (!isFinite(bx) || !isFinite(bz)) {
    bx = Number(ent.x)
    bz = Number(ent.z)
  }
  if (!isFinite(bx) || !isFinite(bz)) return false
  return rrpgInSafeZone(bx, bz)
}

function rrpgCollectInto(src, out) {
  if (!src) return
  // iterator 우선: getAllEntities 등 Iterable 래퍼는 get(i)가 Guava Iterables.get 라
  // 인덱스 루프가 O(n^2) 가 된다 (spark: Iterators.get/advance 54%).
  try {
    var it = src.iterator()
    while (it.hasNext()) out.push(it.next())
    return
  } catch (e2) {}
  try {
    if (typeof src.size === 'function' && typeof src.get === 'function') {
      var n = Number(src.size())
      for (var i = 0; i < n; i++) out.push(src.get(i))
      return
    }
  } catch (e1) {}
  try {
    if (src.length !== undefined) {
      for (var j = 0; j < src.length; j++) out.push(src[j])
    }
  } catch (e3) {}
}

function rrpgCollectEntities(level) {
  var out = []
  if (!level) return out
  try {
    var all = level.getAllEntities()
    if (all) { rrpgCollectInto(all, out); if (out.length > 0) return out }
  } catch (e1) {}
  try {
    var getter = level.getEntities()
    if (getter) {
      var all2 = null
      try { all2 = typeof getter.getAll === 'function' ? getter.getAll() : getter } catch (e2) { all2 = null }
      if (all2) rrpgCollectInto(all2, out)
    }
  } catch (e3) {}
  try { if (level.entities) rrpgCollectInto(level.entities, out) } catch (e4) {}
  return out
}

// 훈련 허수아비(RRPG_Dummy_Server_v1.js)가 붙이는 태그 — 적대 몹 정리·스폰 차단에서 뺀다
// (2026-12-24: 허수아비 본체가 raks_mobs:training_dummy — PathfinderMob 이라 Monster 판정도 아니지만,
//  광장 안에 세워 두는 표적이므로 태그로 한 번 더 제외한다.)
function rrpgIsDummyTagged(ent) {
  if (!ent) return false
  try {
    var tags = ent.getTags()
    if (!tags) return false
    var it = tags.iterator()
    var n = 0
    while (it.hasNext() && n < 64) {
      n++
      var t = String(it.next())
      if (t === 'rrpg_dummy' || t === 'rrpg_dummy_label') return true
    }
  } catch (e0) {}
  return false
}

function rrpgSweepPlaza(server) {
  var level = null
  try { level = server.getLevel(RRPG_DIM) } catch (e0) { level = null }
  if (!level) return 0
  var all = rrpgCollectEntities(level)
  var removed = 0
  var limit = (RRPG_SAFE_RADIUS + 6) * (RRPG_SAFE_RADIUS + 6)
  var hasLandCheck = (typeof rrpgOnSafeIslandLand === 'function')
  for (var i = 0; i < all.length; i++) {
    var ent = all[i]
    if (!ent) continue
    // 2027-01-01: 좌표 선판정 — 안전구역 밖 개체는 타입 문자열 변환(ent.type)·태그 순회 전에 거른다.
    //   (예전에는 섬 전체 개체의 타입을 모두 읽은 뒤에야 좌표로 걸렀다) 버리는 개체 집합은 같다.
    var ex = Number(ent.x), ez = Number(ent.z)
    if (!isFinite(ex) || !isFinite(ez)) continue
    var dx = ex - RRPG_VILLAGE_X, dz = ez - RRPG_VILLAGE_Z
    // 안전구역 섬 전체(자연형 비대칭 해안 포함) + 최소 보장 원
    if (!(dx * dx + dz * dz <= limit) && !(hasLandCheck && rrpgOnSafeIslandLand(ex, ez, 4))) continue
    if (rrpgIsPlayerEntity(ent)) continue
    var id = rrpgEntityId(ent)
    if (!rrpgIsHostile(ent, id)) continue
    if (rrpgIsDummyTagged(ent)) continue
    rrpgDiscard(ent)
    removed++
  }
  return removed
}

function rrpgActionBar(p, text) {
  try {
    var comp = text
    try { if (typeof Text !== 'undefined' && Text && Text.of) comp = Text.of(String(text)) } catch (e0) {}
    if (typeof p.displayClientMessage === 'function') p.displayClientMessage(comp, true)
    else if (typeof p.tell === 'function') p.tell(comp)
  } catch (e1) {}
}

function rrpgRescueFromVoid(p) {
  try { if (typeof p.resetFallDistance === 'function') p.resetFallDistance() } catch (e0) {}
  try { p.fallDistance = 0 } catch (e1) {}
  try { rrpgSetVelocity(p, 0, 0, 0) } catch (e2) {}
  var tx = RRPG_VILLAGE_X + 0.5, ty = RRPG_TOP_Y + 1, tz = RRPG_VILLAGE_Z + 0.5
  var placeName = '안전구역 마을'
  var hr = rrpgContinentHook('rescueTarget')
  if (hr) {
    try {
      var dest = hr(p)
      if (dest && isFinite(Number(dest.x)) && isFinite(Number(dest.y)) && isFinite(Number(dest.z))) {
        tx = Number(dest.x); ty = Number(dest.y); tz = Number(dest.z)
        if (dest.name) placeName = String(dest.name)
      }
    } catch (eH) {}
  }
  if (RRPG_JOB && RRPG_JOB.waiting) {
    tx = ((typeof RRPG_JOB.waitX === 'number') ? RRPG_JOB.waitX : RRPG_VILLAGE_X) + 0.5; ty = RRPG_JOB.waitY + 1; tz = ((typeof RRPG_JOB.waitZ === 'number') ? RRPG_JOB.waitZ : RRPG_VILLAGE_Z) + 0.5
    placeName = '대기 발판'
  }
  var name = rrpgPlayerName(p)
  try { p.server.runCommandSilent('execute in ' + RRPG_DIM + ' run tp ' + name + ' ' + tx + ' ' + ty + ' ' + tz + ' 0 0') } catch (e3) {}
  try { p.tell('§b[RRPG] 공허로 떨어져 「' + placeName + '」으로 안전하게 귀환했어요.') } catch (e4) {}
  delete RRPG_ZONE_CACHE[rrpgPlayerKey(p)]
  RRPG_RESCUE_COUNT++
}

function rrpgOnPlayerTick(event) {
  var p = null
  try { p = event.player } catch (e0) { p = null }
  if (!p) { try { p = event.getEntity() } catch (e1) { p = null } }
  if (!p) return
  try { if (typeof p.isFake === 'function' && p.isFake()) return } catch (e2) {}
  var key = rrpgPlayerKey(p)
  if (!isRrpgDimension(p)) {
    if (RRPG_ZONE_CACHE[key] !== undefined) delete RRPG_ZONE_CACHE[key]
    return
  }
  var py = Number(p.y)
  if (isFinite(py) && py < 20) {
    rrpgRescueFromVoid(p)
    return
  }
  var age = Number(p.age)
  if (!isFinite(age)) {
    RRPG_TICK_FALLBACK = (RRPG_TICK_FALLBACK + 1) % 10000
    age = RRPG_TICK_FALLBACK
  }
  if (age % 10 !== 0) return
  var px = Number(p.x), pz = Number(p.z)
  if (!isFinite(px) || !isFinite(pz)) return
  if (!rrpgOnStarterIsland(px, pz)) {
    if (RRPG_ZONE_CACHE[key] !== undefined) delete RRPG_ZONE_CACHE[key]
    return
  }
  var zone = rrpgZoneOf(px, pz)
  if (RRPG_ZONE_CACHE[key] !== zone) {
    RRPG_ZONE_CACHE[key] = zone
    rrpgActionBar(p, rrpgZoneMessage(zone))
  }
  if (age % 20 === 0) {
    var srv = null
    try { srv = p.server } catch (e3) { srv = null }
    if (srv) rrpgSweepPlaza(srv)
  }
}

// ══════════════════════════════════════════════════════════════
// 9) 보호 로직 — 블록 · 폭발 · PvP · 차원 이동 훅
// ══════════════════════════════════════════════════════════════
function rrpgIsOp(p) {
  if (!p) return false
  try { if (typeof p.hasPermissions === 'function' && p.hasPermissions(2)) return true } catch (e0) {}
  try { if (typeof p.hasPermission === 'function' && p.hasPermission(2)) return true } catch (e1) {}
  try {
    var lv = p.permissionLevel
    if (lv !== undefined && lv !== null && Number(lv) >= 2) return true
  } catch (e2) {}
  return false
}

function rrpgIsCreative(p) {
  if (!p) return false
  try { if (typeof p.isCreative === 'function' && p.isCreative()) return true } catch (e0) {}
  try { if (p.gameMode === 'creative') return true } catch (e1) {}
  return false
}

function rrpgIsPrivileged(p) {
  return rrpgIsOp(p) || rrpgIsCreative(p)
}

function rrpgNotifyProtected(p) {
  if (!p) return
  var key = rrpgPlayerKey(p)
  var now = Date.now()
  if (RRPG_PROTECT_MSG_AT[key] && now - RRPG_PROTECT_MSG_AT[key] < 2000) return
  RRPG_PROTECT_MSG_AT[key] = now
  try { p.tell('§c[RRPG] 모험 월드에서는 크리에이티브일 때만 블록을 설치·파괴할 수 있어요.') } catch (e0) {}
}

function rrpgShouldProtectBlockEvent(event, mode) {
  var p = null
  try { p = event.player } catch (e0) { p = null }
  if (!p) { try { p = event.getPlayer() } catch (e1) { p = null } }
  var level = null
  try { level = event.level } catch (e2) { level = null }
  if (!level) { try { level = event.getLevel() } catch (e3) { level = null } }
  var inRrpg = false
  if (level) inRrpg = isRrpgDimension(level)
  if (!inRrpg && p) inRrpg = isRrpgDimension(p)
  if (!inRrpg) {
    try {
      var b = event.block
      if (b && b.level) inRrpg = isRrpgDimension(b)
    } catch (e4) {}
  }
  if (!inRrpg) return false
  // kubejs:rrpg 모험 월드 — 블록 설치·파괴는 OP 여부와 무관하게 오직 크리에이티브일 때만 허용
  // (포탈·버튼·문 등 우클릭 상호작용은 BlockEvents.placed/broken 대상이 아니라 그대로 유지된다)
  if (p) {
    var creative = false
    try { if (typeof p.isCreative === 'function' && p.isCreative()) creative = true } catch (eCr) {}
    if (!creative) { rrpgNotifyProtected(p); return true }
    return false
  }
  return true
}

function rrpgIsCreativePlayerEntity(e) {
  if (!e) return false
  if (!rrpgIsPlayerEntity(e)) return false
  try { return typeof e.isCreative === 'function' && !!e.isCreative() } catch (e0) {}
  return false
}

function rrpgIsPrivilegedPlayerEntity(e) {
  if (!e) return false
  if (!rrpgIsPlayerEntity(e)) return false
  return rrpgIsPrivileged(e)
}

function rrpgOnExplosionDetonate(event) {
  var level = null
  try { level = event.getLevel() } catch (e0) { level = null }
  if (!isRrpgDimension(level)) return false
  var explosion = null
  try { explosion = event.getExplosion() } catch (e1) { explosion = null }
  var src1 = null, src2 = null
  if (explosion) {
    try { src1 = explosion.getDirectSourceEntity() } catch (e2) {}
    try { src2 = explosion.getIndirectSourceEntity() } catch (e3) {}
  }
  // 폭발도 크리에이티브 플레이어가 일으킨 것만 허용 (몹·화염·TNT 등 블록 훼손 차단)
  if (rrpgIsCreativePlayerEntity(src1) || rrpgIsCreativePlayerEntity(src2)) return false
  var cleared = false
  try {
    var list = event.getAffectedBlocks()
    if (list && typeof list.clear === 'function') { list.clear(); cleared = true }
  } catch (e4) {}
  if (!cleared) {
    try {
      var list2 = event.getAffectedBlocks()
      for (var i = list2.size() - 1; i >= 0; i--) list2.remove(i)
    } catch (e5) {}
  }
  return true
}

// 2026-12-25 형락님 — 모험 월드(kubejs:rrpg · kubejs:rrpg_boss) 유저 간 PvP 완전 차단.
//   · 평타(AttackEntityEvent) · 화살/투사체 · 스킬/광역(LivingIncomingDamageEvent) 모두 취소.
//   · 생활 월드(오버월드·네더·엔더)는 isRrpgDimension 게이트에서 즉시 반환 — 절대 건드리지 않는다.
var RRPG_PVP_NOTICE = {}
function rrpgPvpNotice(attacker) {
  try {
    if (!attacker || typeof attacker.tell !== 'function') return
    var now = Date.now()
    var key = ''
    try { key = String(attacker.uuid || attacker.getUUID ? attacker.getUUID() : 'p') } catch (e0) { key = 'p' }
    if (RRPG_PVP_NOTICE[key] && now - RRPG_PVP_NOTICE[key] < 2000) return
    RRPG_PVP_NOTICE[key] = now
    attacker.tell('§c[RRPG] 모험 월드에서는 유저 간 PvP가 금지되어 있어요.')
  } catch (e1) {}
}
function rrpgShouldCancelPvp(attacker, target) {
  if (!attacker || !target) return false
  if (attacker === target) return false
  if (!rrpgIsPlayerEntity(attacker) || !rrpgIsPlayerEntity(target)) return false
  if (!isRrpgDimension(attacker) || !isRrpgDimension(target)) return false
  // 안전지대 여부와 무관하게 모험 월드 전체에서 PvP 금지
  rrpgPvpNotice(attacker)
  return true
}

function rrpgOnIncomingDamage(event) {
  var victim = null
  try { victim = event.getEntity() } catch (e0) { victim = null }
  if (!victim || !rrpgIsPlayerEntity(victim)) return false
  if (!isRrpgDimension(victim)) return false
  var src = null
  try { src = event.getSource() } catch (e1) { src = null }
  if (!src) return false
  var attacker = null
  try { attacker = src.getEntity() } catch (e2) { attacker = null }
  if (!attacker) { try { attacker = src.getDirectEntity() } catch (e3) { attacker = null } }
  if (!attacker || attacker === victim) return false
  if (!rrpgIsPlayerEntity(attacker)) return false
  // 안전지대 여부와 무관 — 모험 월드에서 플레이어 → 플레이어 피해(근접·투사체·스킬·광역) 전면 취소
  rrpgPvpNotice(attacker)
  return true
}

// 향후 RPG 스탯(공격력·체력·방어력 보너스) 연동 지점 — 차원 진입/이탈 때마다 호출된다.
function rrpgOnRpgDimensionState(player, inRrpg) {
  if (!player) return
  try { player.persistentData.putBoolean('rrpg_in_dimension', !!inRrpg) } catch (e0) {}
}

function rrpgOnPlayerChangedDimension(event) {
  var p = null
  try { p = event.getEntity() } catch (e0) { p = null }
  if (!p) { try { p = event.player } catch (e1) { p = null } }
  if (!p) return false
  var fromId = ''
  var toId = ''
  try { fromId = rrpgResourceKeyId(event.getFrom()) } catch (e2) {}
  try { toId = rrpgResourceKeyId(event.getTo()) } catch (e3) {}
  if (!toId) toId = rrpgDimString(p)
  var inRrpg = toId === RRPG_DIM
  delete RRPG_ZONE_CACHE[rrpgPlayerKey(p)]
  try { p.persistentData.putString(RRPG_LAST_DIM_KEY, inRrpg ? 'rrpg' : 'life') } catch (e4) {}
  rrpgOnRpgDimensionState(p, inRrpg, fromId, toId)
  return inRrpg
}

function rrpgRegisterNative(className, label, fn) {
  try {
    if (typeof NativeEvents === 'undefined' || !NativeEvents || typeof NativeEvents.onEvent !== 'function') {
      console.warn('[RRPG] NativeEvents 가 없어 ' + label + ' 훅을 등록하지 못했어요.')
      return false
    }
    NativeEvents.onEvent(className, function (event) { fn(event) })
    return true
  } catch (e) {
    console.error('[RRPG] ' + label + ' 등록 실패: ' + e)
    return false
  }
}

// ══════════════════════════════════════════════════════════════
// 10) 이벤트 등록
// ══════════════════════════════════════════════════════════════
ServerEvents.loaded(function (event) {
  try {
    // 2026-12-29 형락님: 서버 부팅 시 자동 섬 생성·복구·재건축 OFF — 모든 섬은 OP 수동 명령(/rrpg ...)으로만 시작한다.
    var built = String(event.server.persistentData.getString(RRPG_BUILT_KEY) || '') === '1'
    if (built) console.info('[RRPG] 시작 섬 이미 생성됨 — 자동 생성/복구 안 함 (수동: /rrpg 1섬 재생성 · /rrpg 상태)')
    else console.info('[RRPG] 시작 섬 미생성 — 자동 생성 안 함 (수동: /rrpg 1섬 재생성)')
  } catch (e) {
    console.error('[RRPG] 초기화 오류: ' + e)
  }
})

// 분할 생성 진행 — 매 서버 틱마다 예산만큼만 짓는다 (워치독 방지)
ServerEvents.tick(function (event) {
  try {
    var srv = null
    try { srv = event.server } catch (e0) { srv = null }
    // 일시정지: 진행률·큐 상태 그대로 두고 틱 부하 0으로 대기
    try { if (RRPG_W && RRPG_W.buildLock && RRPG_W.buildLock.isPaused(srv)) return } catch (ePz) {}
    if (RRPG_JOB) rrpgBuildTick(srv || RRPG_JOB.server)
    else if (RRPG_REPAIR) rrpgRepairTick(srv || RRPG_REPAIR.server)
    else if (RRPG_DECOR) rrpgDecorTick(srv || RRPG_DECOR.server)
    else if (RRPG_TREE_RETRO) rrpgTreeRetrofitTick(srv || RRPG_TREE_RETRO.server)
  } catch (e) {
    rrpgWarnOnce('server_tick', e)
  }
})

// ══════════════════════════════════════════════════════════════
// 11) /rrpg 수동 섬 빌드 명령 (OP 2 · 2026-12-29 형락님)
//   /rrpg 안전구역 재생성 · 1섬 재생성 · 2섬 재생성 · 3섬 재생성 · 구섬정리
//   · 2026-12-29 분리: 안전구역 재생성 = 안전구역 섬(-1000,540)만 · 1섬 재생성 = 1섬 본섬(±640)만(안전구역 섬 미포함)
//   /rrpg 일시정지 · 재개 · 상태 · 취소
// ══════════════════════════════════════════════════════════════
function rrpgCmdServerOf(ctx) {
  var server = null
  try { server = ctx.source.server } catch (e0) { server = null }
  return server
}
function rrpgCmdReply(ctx, msg) {
  try { ctx.source.sendSuccess(Text.of(msg), false); return } catch (e0) {}
  try { var p = ctx.source.player; if (p && typeof p.tell === 'function') p.tell(msg) } catch (e1) {}
}
function rrpgBuildLockRef() {
  try { return (RRPG_W && RRPG_W.buildLock) ? RRPG_W.buildLock : null } catch (e0) { return null }
}
function rrpgBuildActiveInfo() {
  var LK = rrpgBuildLockRef()
  if (!LK || !LK.busy()) return null
  var owner = LK.owner
  var pct = 0, stage = ''
  try {
    if (owner === 'cleanup') {
      var c = RRPG_W.srv && RRPG_W.srv.oldIslandCleanup
      if (c && typeof c.progress === 'function') { var cp = c.progress(); pct = cp.pct | 0; stage = cp.region || '정리' }
    } else if (owner === 'island2') {
      var i2 = RRPG_W.srv && RRPG_W.srv.island2Progress
      if (typeof i2 === 'function') { var p2 = i2(); pct = p2.pct | 0; stage = p2.stage || '' }
    } else if (owner === 'island3') {
      var i3 = RRPG_W.srv && RRPG_W.srv.island3Progress
      if (typeof i3 === 'function') { var p3 = i3(); pct = p3.pct | 0; stage = p3.stage || '' }
    } else if (RRPG_JOB) {
      pct = RRPG_JOB.progress | 0; stage = RRPG_JOB.stage || ''
    }
  } catch (e1) {}
  return { owner: owner, label: LK.label, pct: pct, stage: stage }
}
function rrpgCmdStartBuild(ctx, kind) {
  var server = rrpgCmdServerOf(ctx)
  if (!server) return 0
  var LK = rrpgBuildLockRef()
  if (LK) {
    if (LK.busy()) {
      var info = rrpgBuildActiveInfo()
      var pctT = info ? (' (' + info.pct + '%)') : ''
      rrpgCmdReply(ctx, '§c현재 ' + (LK.label || LK.owner) + ' 작업이 실행 중입니다' + pctT + '. 완료 또는 §e/rrpg 취소 §c후 실행하세요.')
      return 0
    }
    if (LK.cooldownLeft() > 0) {
      rrpgCmdReply(ctx, '§e앞선 작업이 막 끝났습니다. ' + Math.ceil(LK.cooldownLeft() / 1000) + '초 뒤에 다시 입력해 주세요.')
      return 0
    }
    if (LK.isPaused(server)) {
      rrpgCmdReply(ctx, '§e일시정지 상태입니다. 먼저 §f/rrpg 재개 §e를 입력해 주세요.')
      return 0
    }
  }
  var started = false
  var failMsg = ''
  try {
    if (kind === 'cleanup') {
      var c = RRPG_W.srv && RRPG_W.srv.oldIslandCleanup
      if (!c || typeof c.start !== 'function') { failMsg = '구섬정리 기능을 찾지 못했습니다.' }
      else if (c.isDone(server)) { failMsg = '구 섬 정리는 이미 완료되었습니다.' }
      else if (!c.needsCleanup(server)) { failMsg = '정리할 옛 좌표 잔존물이 없습니다.' }
      else started = !!c.start(server, true)
      if (!started && !failMsg) failMsg = '구섬정리를 시작하지 못했습니다.'
    } else if (kind === 'safe') {
      started = rrpgStartBuild(server, false, true)
      if (!started) failMsg = '안전구역 재생성을 시작하지 못했습니다.'
    } else if (kind === 'island1') {
      started = rrpgStartBuild(server, true, false)
      if (!started) failMsg = '1섬 재생성을 시작하지 못했습니다.'
    } else if (kind === 'island2') {
      var i2s = RRPG_W.srv && RRPG_W.srv.island2Start
      if (typeof i2s !== 'function') failMsg = '2섬 생성기를 찾지 못했습니다.'
      else started = !!i2s(server, true)
      if (!started) failMsg = '2섬 재생성을 시작하지 못했습니다 — 구 섬 정리가 필요하면 §f/rrpg 구섬정리 §c를 먼저 실행하세요.'
    } else if (kind === 'island3') {
      var i3s = RRPG_W.srv && RRPG_W.srv.island3Start
      if (typeof i3s !== 'function') failMsg = '3섬 생성기를 찾지 못했습니다.'
      else started = !!i3s(server, true)
      if (!started) failMsg = '3섬 재생성을 시작하지 못했습니다 — 구 섬 정리가 필요하면 §f/rrpg 구섬정리 §c를 먼저 실행하세요.'
    }
  } catch (eS) { failMsg = '오류: ' + eS }
  if (started) {
    var names = { cleanup: '구섬정리', safe: '안전구역(모험가 마을)만 재생성 — 본섬 ±640 미포함', island1: '1섬(본섬 ±640)만 재생성 — 안전구역 섬 미포함', island2: '2섬(잿빛 왕관) 재생성', island3: '3섬(침몰한 산호 도시) 재생성' }
    rrpgCmdReply(ctx, '§a' + (names[kind] || kind) + ' 작업을 시작했습니다. §7(한 번에 1개씩 순차 실행 · 진행률은 /rrpg 상태)')
    return 1
  }
  rrpgCmdReply(ctx, '§c' + (failMsg || '시작하지 못했습니다.'))
  return 0
}
function rrpgCmdPause(ctx) {
  var server = rrpgCmdServerOf(ctx)
  if (!server) return 0
  var LK = rrpgBuildLockRef()
  if (!LK) return 0
  if (!LK.busy()) {
    LK.setPaused(server, true)
    rrpgCmdReply(ctx, '§e일시정지 상태로 설정했습니다. 진행 중인 작업은 없습니다. (§f/rrpg 재개§e 로 해제)')
    return 1
  }
  LK.setPaused(server, true)
  var info = rrpgBuildActiveInfo()
  rrpgCmdReply(ctx, '§e일시정지했습니다 — ' + (info ? info.label + ' (' + info.pct + '% · ' + info.stage + ')' : LK.label) + '. §f/rrpg 재개§e 로 멈춘 지점부터 이어서 실행합니다.')
  return 1
}
function rrpgCmdResume(ctx) {
  var server = rrpgCmdServerOf(ctx)
  if (!server) return 0
  var LK = rrpgBuildLockRef()
  if (!LK) return 0
  LK.setPaused(server, false)
  if (LK.busy()) {
    var info = rrpgBuildActiveInfo()
    rrpgCmdReply(ctx, '§a재개했습니다 — ' + (info ? info.label + ' (' + info.pct + '% · ' + info.stage + ')' : LK.label) + ' 이어서 진행합니다.')
  } else {
    rrpgCmdReply(ctx, '§a재개했습니다. 실행 중인 작업이 없습니다 — /rrpg 상태 로 확인하세요.')
  }
  return 1
}
function rrpgCancelBuild() {
  if (RRPG_JOB) {
    var job = RRPG_JOB
    try { if (job.forceloadOn) { if (job.safeOnly) rrpgForceloadSafeOnly(job.server, false); else rrpgForceloadAll(job.server, false) } } catch (eF0) {}
    job.forceloadOn = false
    RRPG_JOB = null
    try {
      var lk = rrpgBuildLockRef()
      if (lk) lk.release(job.safeOnly ? 'safe' : 'island1', 'cancelled')
    } catch (eLk) {}
    try { console.info('[RRPG] 사용자 취소 — ' + job.stage + ' ' + job.progress + '% 에서 중단 · forceload 해제') } catch (eL) {}
    return true
  }
  if (RRPG_REPAIR || RRPG_DECOR || RRPG_TREE_RETRO) { RRPG_REPAIR = null; RRPG_DECOR = null; RRPG_TREE_RETRO = null; return true }
  return false
}
function rrpgCmdCancel(ctx) {
  var server = rrpgCmdServerOf(ctx)
  if (!server) return 0
  var LK = rrpgBuildLockRef()
  if (!LK || !LK.busy()) { rrpgCmdReply(ctx, '§e취소할 진행 중인 작업이 없습니다.'); return 0 }
  var owner = LK.owner
  var label = LK.label
  var done = false
  try {
    if (owner === 'cleanup') {
      var c = RRPG_W.srv && RRPG_W.srv.oldIslandCleanup
      if (c && typeof c.cancel === 'function') done = !!c.cancel()
    } else if (owner === 'island2') {
      if (typeof RRPG_W.srv.island2Cancel === 'function') done = !!RRPG_W.srv.island2Cancel()
    } else if (owner === 'island3') {
      if (typeof RRPG_W.srv.island3Cancel === 'function') done = !!RRPG_W.srv.island3Cancel()
    } else {
      done = rrpgCancelBuild()
    }
  } catch (eC) {}
  if (done) rrpgCmdReply(ctx, '§a취소했습니다 — ' + label + '. forceload 해제 완료. 다시 하려면 해당 §f/rrpg ... 재생성§a 명령을 입력하세요.')
  else rrpgCmdReply(ctx, '§c취소하지 못했습니다 — ' + label)
  return done ? 1 : 0
}
function rrpgCmdStatus(ctx) {
  var server = rrpgCmdServerOf(ctx)
  if (!server) return 0
  var LK = rrpgBuildLockRef()
  var paused = LK ? LK.isPaused(server) : false
  var parts = []
  if (LK && LK.busy()) {
    var info = rrpgBuildActiveInfo()
    parts.push((paused ? '§e일시정지§r' : '§a실행 중§r') + ' — ' + (info ? info.label + ' ' + info.pct + '% (' + info.stage + ')' : LK.label))
  } else {
    parts.push((paused ? '§e일시정지 (진행 중 작업 없음)' : '§7대기 중 (실행 중인 작업 없음)'))
    if (LK && LK.cooldownLeft() > 0) parts.push('쿨다운 ' + Math.ceil(LK.cooldownLeft() / 1000) + '초')
  }
  parts.push('일시정지: ' + (paused ? 'ON' : 'OFF'))
  // 완료 여부
  var st1 = '', st2 = '', st3 = '', stC = ''
  try { st1 = String(server.persistentData.getString(RRPG_BUILT_KEY) || '') === '1' ? '완료' : '미완료' } catch (e1) { st1 = '?' }
  try { st2 = String(server.persistentData.getString(RRPG_W.STARTER_BUILT_KEY2 || 'rrpg_built_i2_v3') || '') === '1' ? '완료' : '미완료' } catch (e2) { st2 = '?' }
  try { st3 = String(server.persistentData.getString(RRPG_W.STARTER_BUILT_KEY3 || 'rrpg_built_i3_v3') || '') === '1' ? '완료' : '미완료' } catch (e3) { st3 = '?' }
  try {
    var c = RRPG_W.srv && RRPG_W.srv.oldIslandCleanup
    stC = c ? (c.isDone(server) ? '완료' : (c.needsCleanup(server) ? '필요' : '불필요')) : '?'
  } catch (e4) { stC = '?' }
  parts.push('구섬정리:' + stC + ' · 1섬(본섬 ±640):' + st1 + ' · 2섬:' + st2 + ' · 3섬:' + st3)
  // 대기(다음에 할 수 있는 것) 안내 — 자동 시작 없음, 수동 1개씩
  var todo = []
  if (stC === '필요') todo.push('/rrpg 구섬정리')
  if (st1 !== '완료') todo.push('/rrpg 1섬 재생성')
  if (st2 !== '완료') todo.push('/rrpg 2섬 재생성')
  if (st3 !== '완료') todo.push('/rrpg 3섬 재생성')
  if (todo.length > 0) parts.push('남은 작업: ' + todo.join(' · '))
  rrpgCmdReply(ctx, '§7[섬 빌드] §r' + parts.join(' §8| §r'))
  return 1
}

ServerEvents.commandRegistry(function (event) {
  var C = event.commands
  event.register(C.literal('RRPG').executes(function (ctx) { return rrpgGoRrpg(ctx) }))
  var rrpgRoot = C.literal('rrpg').executes(function (ctx) { return rrpgGoRrpg(ctx) })
  var op2 = function (source) { return source.hasPermission(2) }
  // 2026-12-29 형락님: 수동 섬 빌드 명령 — Brigadier 는 공백에서 인자를 나누므로 두 단어 명령은 중첩 리터럴로 등록
  rrpgRoot.then(C.literal('안전구역').then(C.literal('재생성').requires(op2).executes(function (ctx) { return rrpgCmdStartBuild(ctx, 'safe') })))
  rrpgRoot.then(C.literal('1섬').then(C.literal('재생성').requires(op2).executes(function (ctx) { return rrpgCmdStartBuild(ctx, 'island1') })))
  rrpgRoot.then(C.literal('2섬').then(C.literal('재생성').requires(op2).executes(function (ctx) { return rrpgCmdStartBuild(ctx, 'island2') })))
  rrpgRoot.then(C.literal('3섬').then(C.literal('재생성').requires(op2).executes(function (ctx) { return rrpgCmdStartBuild(ctx, 'island3') })))
  rrpgRoot.then(C.literal('구섬정리').requires(op2).executes(function (ctx) { return rrpgCmdStartBuild(ctx, 'cleanup') }))
  rrpgRoot.then(C.literal('일시정지').requires(op2).executes(function (ctx) { return rrpgCmdPause(ctx) }))
  rrpgRoot.then(C.literal('재개').requires(op2).executes(function (ctx) { return rrpgCmdResume(ctx) }))
  rrpgRoot.then(C.literal('상태').requires(op2).executes(function (ctx) { return rrpgCmdStatus(ctx) }))
  rrpgRoot.then(C.literal('취소').requires(op2).executes(function (ctx) { return rrpgCmdCancel(ctx) }))
  event.register(rrpgRoot)
  event.register(C.literal('모험차원').executes(function (ctx) { return rrpgGoRrpg(ctx) }))
  event.register(C.literal('생활월드').executes(function (ctx) { return rrpgGoHome(ctx) }))
  event.register(C.literal('RRPG재생성')
    .requires(function (source) { return source.hasPermission(2) })
    .executes(function (ctx) { return rrpgRegenerate(ctx) }))
  event.register(C.literal('rrpg재생성')
    .requires(function (source) { return source.hasPermission(2) })
    .executes(function (ctx) { return rrpgRegenerate(ctx) }))
})

EntityEvents.checkSpawn(function (event) {
  var block = false
  try { block = rrpgShouldBlockSpawn(event) } catch (e) { rrpgWarnOnce('checkSpawn', e) }
  if (block) event.cancel()
})

PlayerEvents.tick(function (event) {
  try { rrpgOnPlayerTick(event) } catch (e) { rrpgWarnOnce('tick', e) }
})

BlockEvents.broken(function (event) {
  var block = false
  try { block = rrpgShouldProtectBlockEvent(event, 'break') } catch (e) { rrpgWarnOnce('protect_break', e) }
  if (block) event.cancel()
})

BlockEvents.placed(function (event) {
  var block = false
  try { block = rrpgShouldProtectBlockEvent(event, 'place') } catch (e) { rrpgWarnOnce('protect_place', e) }
  if (block) event.cancel()
})

rrpgRegisterNative('net.neoforged.neoforge.event.entity.player.PlayerEvent$PlayerChangedDimensionEvent', 'dim_change', function (event) {
  rrpgOnPlayerChangedDimension(event)
})

rrpgRegisterNative('net.neoforged.neoforge.event.entity.player.AttackEntityEvent', 'pvp_attack', function (event) {
  var cancel = false
  try { cancel = rrpgShouldCancelPvp(event.getEntity(), event.getTarget()) } catch (e) { rrpgWarnOnce('pvp_attack', e) }
  if (cancel) event.setCanceled(true)
})

rrpgRegisterNative('net.neoforged.neoforge.event.entity.living.LivingIncomingDamageEvent', 'pvp_damage', function (event) {
  var cancel = false
  try { cancel = rrpgOnIncomingDamage(event) } catch (e) { rrpgWarnOnce('pvp_damage', e) }
  if (cancel) event.setCanceled(true)
})

rrpgRegisterNative('net.neoforged.neoforge.event.level.ExplosionEvent$Detonate', 'explosion_detonate', function (event) {
  try { rrpgOnExplosionDetonate(event) } catch (e) { rrpgWarnOnce('explosion', e) }
})

// 단일 섬 다리 · 포탈 스크립트에 '기존 보호·공허 구제가 이미 켜져 있음'과 시작 섬 준비 확인 다리를 알린다
try {
  if (typeof global !== 'undefined' && global && global.RRPGWorld && global.RRPGWorld.srv) {
    global.RRPGWorld.srv.legacyProtect = true
    global.RRPGWorld.srv.legacyVoidRescue = true
    global.RRPGWorld.srv.ensureStarter = function (server) { return rrpgEnsureStarterReady(server) }
    global.RRPGWorld.srv.isStarterBuilt = function (server) {
      try { return String(server.persistentData.getString(RRPG_BUILT_KEY) || '') === '1' } catch (e0) { return false }
    }
    global.RRPGWorld.srv.starterProgress = function () { return RRPG_JOB ? RRPG_JOB.progress : 0 }
  }
} catch (eLegacyFlag) {}

// ══════════════════════════════════════════════════════════════
// 12) 섬 빌드/정리 잠금 중 모래·자갈 낙하 연쇄 0 — EntityEvents.spawned 초고속 가드 (2026-12-29 형락님)
//   · kubejs:rrpg 차원에서 전역 빌드 잠금(global.RRPG_BUILD_LOCK = RRPG_W.buildLock)이 활성인 동안
//     스폰되는 minecraft:falling_block 은 즉시 취소한다 — 생성·재건축·구섬정리 중 모래·자갈이 아래로 떨어지는 연쇄 0.
//   · 잠금이 꺼져 있으면(일반 플레이) 첫 줄에서 바로 return — 생활 월드(오버월드)는 물론 RRPG 차원 일반 플레이에도 영향 0.
//   · setBlock 플래그 2|16(rrpgPlace)과 함께 이중으로 막는다(정리 fill 명령처럼 플래그를 못 주는 경우까지 커버).
// ══════════════════════════════════════════════════════════════
var RRPG_FALL_GUARD_COUNT = 0
try {
  EntityEvents.spawned(function (event) {
    try {
      var lk = (RRPG_W && RRPG_W.buildLock) ? RRPG_W.buildLock : null
      if (!lk || !lk.busy()) return
      var ent = null
      try { ent = event.entity } catch (e0) { ent = null }
      if (ent == null) { try { ent = event.getEntity() } catch (e1) { ent = null } }
      if (!ent) return
      var tt = ''
      try { var ty = ent.type; if (ty != null) tt = String(ty) } catch (e2) {}
      if (tt.indexOf('falling_block') < 0) return
      var lv = null
      try { lv = event.level } catch (e3) { lv = null }
      if (!lv) { try { lv = ent.level } catch (e4) { lv = null } }
      var dim = lv ? rrpgDimString(lv) : ''
      if (dim && dim !== RRPG_DIM) return
      event.cancel()
      RRPG_FALL_GUARD_COUNT++
      try { if (typeof ent.discard === 'function') ent.discard() } catch (e5) {}
    } catch (eG) { rrpgWarnOnce('fall_guard', eG) }
  })
} catch (eRegFall) { console.error('[RRPG] EntityEvents.spawned(낙하 블록 가드) 등록 실패: ' + eRegFall) }
console.info('[RRPG] 로드 완료 — /RRPG · /rrpg · /모험차원 · /생활월드 · /RRPG재생성 (시작 섬 v7 · 반경 ' + RRPG_RADIUS + ' · 단일 섬 4구역 초원/숲/어두운 숲/늪지 · 보스 텔포진 1곳 · 4배속 분할 생성 · 섬 보호 · 몹 레벨은 자체 RPG 레벨 시스템)')
