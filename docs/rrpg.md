# ⚔️ RRPG 차원 — 시작의 섬 (`/rrpg`)

NeoForge 1.21.1 / KubeJS 2101.7.2 기준. 공허 차원 `kubejs:rrpg` 에 자동 생성되는 **자연형 단일 시작 섬(v6)** 입니다.
(2026-12-20 v6 개편: 동심원 거리 구역과 보스 구역을 없애고, 시드 보로노이 + 도메인 워핑으로 들쭉날쭉한 4구역 · 깊은 만과 뾰족한 곶이 있는 구불구불한 해안선 · 내륙 호수 4곳과 강줄기 · 구불구불한 도로망으로 다시 설계했습니다.)

> 🗺️ 포탈 · 방문 기록 · 워프 · 인벤 통합 고퀄 지도 UI 는 [rrpg-continent.md](rrpg-continent.md) 참고.

## 파일

| 파일 | 역할 |
|---|---|
| `kubejs/startup_scripts/RRPG_World_Shared_v1.js` | **시작의 섬 모양·높이·구역·바이옴 코드·도로·연못·강줄기·협곡·POI·지도 투영 단일 정의**(`STARTER`, `ZONES`, `MAP`) — 서버 생성기·포탈·지도 UI·QA·지도 텍스처 생성기가 함께 씀 |
| `kubejs/server_scripts/RRPG_Server_v1.js` | **분할 생성기(`ServerEvents.tick`)** · 광장/캠프/관문 3곳/다리 2/랜드마크/구역별 산개 장식 · 명령어 · 구역 안내 · 보호 로직 (몹 레벨 코드 없음 — Remnants 담당) |
| `kubejs/server_scripts/RRPG_Continent_Server_v1.js` | 단일 섬 다리(`global.RRPGWorld.srv`) — `isIslandBuilt` · `ensureIsland` · `isInSafeZone` · `buildIsland` 등 |
| `kubejs/server_scripts/RRPG_Portal_Server_v1.js` | 지도 상태(`rrpg:map_state`) · 방문 기록 · 워프 · 길 안내 · 모험가 포탈 귀환 · `/대륙지도` · `/RRPG포탈 초기화` |
| `kubejs/client_scripts/RRPG_Map_Client_v1.js` | 인벤 통합 512×302 + 왼쪽 7탭 독 안의 고퀄 지도 UI(마커·팝업·줌·드래그) |
| `kubejs/client_scripts/RRPG_NavPing_Client_v1.js` | 길 안내 3D 위치 핑 HUD (`W.cli.state().nav` 사용) |
| `kubejs/client_scripts/RpgHud_Client_v1.js` | **RRPG 전용 RPG HUD** — 바닐라 레이어 5종 숨김(`RenderGuiLayerEvent$Pre`) · 체력(흡수·피격) · 마나(법사·도사) · 방어·허기/포만감 · RPG 경험치 바(Lv·EXP·MAX) · 스킬 2종 슬롯(잠김/준비/쿨타임/마나 부족). 생활 월드에서는 취소 0건 = 기본 마크 UI |
| `kubejs/server_scripts/RpgCombatHud_Server_v1.js` | 스킬 2종 쿨타임(`raks_skill_cd_*`) · 직업·레벨·마나를 `rpg:hud_cd` 로 동기화 (변경 시에만 · RpgSkill_Server 미수정) |
| `kubejs/server_scripts/RpgDamagePop_Server_v1.js` | 적 타격 최종 피해(`EntityEvents.afterHurt`) 를 일반/치명타/스킬로 분류해 `rpg:dmg_pop` 전송 (공격자 + 32블록 RRPG 플레이어) |
| `kubejs/client_scripts/RpgDamagePop_Client_v1.js` | 데미지 숫자 팝업 — 3D→2D 투영 · 0.85~0.9초 상승·페이드 · 일반(아이보리)/치명타(금)/스킬(하늘) · 다중 타격 겹침 오프셋 |
| `kubejs/assets/kubejs/textures/gui/rrpg_map/` | `starter_map.png` (1024×1024 · 실제 섬 1:1 · `.mcmeta` blur) · `marker_{village,hunt,portal,player,flag}.png` (16×16, 보스 마커 없음) |
| `kubejs/data/kubejs/dimension/rrpg.json` | `kubejs:rrpg` 차원 — 빈 평원 flat(공허), 바이옴 `minecraft:plains` |
| `kubejs/data/kubejs/dimension_type/rrpg.json` | 차원 타입 — 하늘빛 있음 · 몬스터 스폰 광도 `0..15`(낮에도 일부 스폰) · 블록 광원 한도 `0`(랜턴 밑은 스폰 차단) |

- 생성 완료 표식 키는 **`rrpg_built_v6`** 입니다(`W.STARTER_BUILT_KEY`).
  구버전 표식(`rrpg_built_v5` · `rrpg_built_v4` · `rrpg_built_v3`)만 있는 서버는 첫 부팅 때 옛 섬을 비우고 새 v6 섬을 지으며, 완료 전까지 플레이어는 대기 발판(y=120) → 준비되면 광장으로 이동됩니다.
  - v5(반경 580 동심원·보스 투기장)·v4(반경 300 + 부속 섬): `rrpgFullClearCmds()` 3,416개 `fill air`(±640 · y 38..100)로 비운 뒤 재생성.
  - v3(반경 96): 옛 핵심 영역 101개 `fill air`.
- 모든 `*_leaves` 블록은 `rrpgState()` 가 **`[persistent=true]`** 를 붙여 배치합니다 — 시간이 지나도 사라지지 않습니다.

## 명령어

| 명령 | 동작 |
|---|---|
| `/RRPG` · `/rrpg` · `/모험차원` | RRPG 시작의 섬 **모험가 광장 `(-381.5, 65, 330.5)`** 로 이동. 떠나기 전 위치·시선각을 기억(이미 RRPG 안이면 덮어쓰지 않음). 생성 중에는 진행률을 안내하고, 마을 바닥이 준비되면 광장에서 기다리게 함 |
| `/생활월드` | 기억한 위치로 복귀. 기록이 없거나 깨져 있으면 오버월드 `spreadplayers` 폴백. **이미 생활 월드(RRPG 밖)면 안내만 하고 이동하지 않음** |
| `/RRPG재생성` · `/rrpg재생성` | OP(권한 2) 전용. **분할 생성 작업을 시작**해 섬을 처음부터 다시 만듭니다(대기 발판 대피 → 전체 영역 `±640` y 38..100 `fill air` → 재생성) |
| `/대륙지도` · `/RRPG지도` · `/rrpg지도` | 인벤 통합 지도 UI 열기 ([rrpg-continent.md](rrpg-continent.md)) |
| `/RRPG포탈 초기화` | OP(권한 2) 전용. 방문 기록·길 안내 초기화 |

- `/생활월드` 복귀 좌표는 `rrpg_return_pos` 에 `dim|x|y|z|yRot|xRot` 로 저장하며, `getYRot()`/`getXRot()` 안전 읽기 헬퍼를 씁니다(`p.yaw`/`p.pitch` 직접 접근 금지).
- 읽을 때 `NaN` · `undefined` · 범위 밖 좌표 · RRPG 차원 · 형식 오류는 모두 폴백 처리합니다. Yaw 는 `-180~180`, Pitch 는 `-90~90` 으로 자릅니다.

## 구역 — 자연형 4구역 (보스 없음)

구역은 섬 중심이나 거리 원호가 아니라 **다중 시드 가중 보로노이(Voronoi) + fBm 도메인 워핑**으로 정해집니다(`STARTER.zoneSeeds` — 41개 시드, 각 `[x, z, zone, weight]`).
도메인 워핑이 경계를 ±75블록 물결처럼 흔들어 구역이 들쭉날쭉하게 맞물리고, **같은 구역은 하나의 대표 바이옴 색과 바닥 블록**으로 통일됩니다.

| 구역 | 권장 레벨 | 위치 | 대표 테마 · 월드 바닥 블록 | 안내 문구 |
|---|---|---|---|---|
| 안전지대 (0) | — | 남서 끝 **벚꽃 해안 모험가 광장** `(-382,330)` 반경 30 (+캠프) | 돌 광장 · 벚꽃 스타트 | `🛡 [안전지대] 모험가 광장` |
| 1구역 | Lv.1~4 | 남서 돌출 반도 (광장에서 앞으로 나가는 길목) | **연두 초원** · `minecraft:grass_block` (벚꽃 포인트는 광장 주변·벚꽃 해안만) | `⚔ [1구역] 해안 초원 · 벚꽃 숲길 (권장 Lv.1~4)` |
| 2구역 | Lv.5~9 | 중앙 ~ 남쪽 본섬 | **선명한 숲 초록** · `minecraft:moss_block` (자작나무 숲길은 밝은 초록 나무 포인트) | `⚔ [2구역] 자작·참나무 숲 · 개울 다리 (권장 Lv.5~9)` |
| 3구역 | Lv.10~14 | 북서 덩어리 | **짙은 이끼 청록** · `minecraft:sculk` (호박 늪지대는 호박 포인트) | `☠ [3구역] 어두운 이끼 숲 · 호박 늪지대 (권장 Lv.10~14)` |
| 4구역 | Lv.15~20 | 동쪽 전체 | **잿빛 바위 고원** · `minecraft:tuff` (고대 폐허 터는 폐허 포인트) | `☠ [4구역] 잿빛 바위 고원 · 고대 폐허 (권장 Lv.15~20)` |

- **바닥 통일**: 같은 구역 안에서 지표 블록은 위 대표 블록 하나로 균일하게 깔립니다(이질 색 패치·얼룩 없음). 해안 모래·절벽 암반(`stone`/`deepslate`)·물·도로·광장·랜드마크만 자연스럽게 얹힙니다.
- 보스 구역·보스 POI·투기장은 **없습니다**(`ZONES` 5개 = 안전지대 + 1~4구역, POI 10개 = 마을1·포탈1·사냥터8).
- 구역이 바뀌면 20틱 확인 주기로 플레이어 액션바에 위 띠가 표시됩니다(같은 구역에서는 반복 안내 없음).
- 차원 이동(`PlayerChangedDimensionEvent`) · RRPG 진입 · 공허 구제 때 캐시를 지워 같은 자리로 돌아와도 다시 안내합니다.

## 몹 레벨링 — Remnants: RPG Mobs 담당

2026-12-20 형락님 확정으로 `RRPG_Server_v1.js` 의 거리 기반 몹 레벨 · 스탯 배수 · 커스텀 이름 `[Lv.N]` · `EntityEvents.spawned` 훅을 **전부 제거**했습니다.
- **RRPG 차원(`kubejs:rrpg`)**: `pack/config/remnant_mobs/levels.json` 밴드 **1~60** · `distance_scale 1.0` · `blocks_per_level 128`(차원 원점 기준) · `time` 4일당 +1(최대 +15) · `depth` y=32 아래 12칸당 +1(최대 +8) · `spread ±2`. 섬 설계 구간 `Lv.1~20` 은 지도·표지판의 권장 표기입니다.
- **여전히 `RRPG_Server_v1.js` 가 맡는 보호**: 광장 적대 몹 스폰 차단(`EntityEvents.checkSpawn`) · 20틱마다 광장 적대 몹 정리(`rrpgSweepPlaza`) · 공허 구제 · PvP·블록·폭발 보호 · 구역 안내.

## 섬 설계 — 시작의 섬 (자연형 · 반경 ~580)

핵심 좌표: 중심 `(0,0)` · 기본 반경 580 · 스타트 **모험가 광장 `(-382,330)`** · 포탈 `(-352,330)` · 캠프 `x -405..-394 · z 338..349`.
섬은 실제 검증 기준 x `-564..604` · z `-512..472` (약 75만 블록²)이며 **단일 연결 성분 · 부속 섬/암초 섬 0개**입니다.

### 해안선 (`starterShapeRadius`)
- 방향 로브(가우시안): 남서 돌출 반도(139°) · 북서 덩어리(-134°) · 동쪽 덩어리(14°) · 북동/남동 어깨.
- 깊은 만: 남쪽 만(105°, 최소 반경 ~367) · 서쪽 만(165°, 반도 목) · 북쪽 만(-92°) · 남동 협만(42°) · 서북 만(-170°) · 북동 협만(-56°) · 남동/북서 작은 만.
- 뾰족한 곶: 남서 반도 끝(133°) · 동쪽(-8°) · 북서(-150°).
- 단위원 위 fBm 워블 2종 + 위치 기반 큰 굴곡(0.0042) · 요철(0.011) · 크렌(0.019)로 반경을 367~609 사이에서 들쭉날쭉하게 만듭니다(±640 텍스처 밖으로 나가지 않도록 최대 f 1.10 상한).
- 해안 절벽 성향(`starterCliffAt`)은 서쪽 곶(183°) · 북서 곶(-130°) · 북동 곶(-32°)에서 높고, 해안 11블록 안에서 cliff>0.35 면 암반 절벽, 4.5블록 안은 모래 해변입니다.

### 높이 (`rrpgHeightAt` = `starterHeightAt`)
- 바다(섬 밖) `TOP_Y=64` · 연못/강 바닥 62(물 63) · 호안 63 · 육지 64~92(실측 최대 80).
- 구역별 기준 고도가 점진 상승합니다: 1구역 ~66.7 → 2구역 ~68.8 → 3구역 ~71.2 → 4구역 ~73.7.
- 능선(ridge fBm, 3·4구역에서 높게) · 협곡/고개(`STARTER.gorgeCtrl`, 2→4구역 사이 능선을 가로지르는 통로, 깊이 8.5) · 해안 절벽 단 · 안전지대 평탄(반경 30 + 22블록 블렌드)이 들어갑니다.
- 연못 4곳(`STARTER.ponds`): 연못1 `(-217,203)` (나무 다리) · 거울호수 `(-126,87)` (강줄기 발원) · 이끼 연못 `(-46,-298)` (3구역) · 고원 호수 `(236,-112)` (4구역). fBm 으로 흔든 타원 분지.
- 강줄기(`STARTER.streamCtrl` → `STARTER.stream`, 폭 3블록 half=3 · 호안 5.4 · 블렌드 8.6): 거울호수에서 남쪽 바다로 구불구불 흐르며 z 120~150 구간을 개울 나무 다리가 가로지릅니다.

### 스타트 · POI 10개 (일방향 동선)

**남서 끝 벚꽃 해안의 모험가 광장(안전지대 R30)에서 출발해, 광장 뒤쪽(해안 끝)에는 사냥터를 두지 않았고, 광장에서 동북쪽 본섬 방향 도로를 따라 나가야 1구역 몬스터 사냥터가 나옵니다. 이어 2 → 3 → 4구역으로 쭉 전진합니다.**

| id | 이름 | 좌표 | 구역 | 권장 레벨 |
|---|---|---|---|---|
| `starter:village` | 모험가 광장 | (-382, 330) | 안전지대 (0) | — |
| `starter:portal` | 모험가 포탈 | (-352, 330) | 안전지대 (0) | — |
| `starter:hunt1` | 해안 초원 | (-316, 270) | 1구역 | Lv.1~4 |
| `starter:hunt2` | 벚꽃 해안 | (-344, 304) | 1구역 | Lv.1~4 |
| `starter:hunt3` | 자작나무 숲길 | (-112, 168) | 2구역 | Lv.5~9 |
| `starter:hunt4` | 참나무 숲과 바위 지대 | (-8, 300) | 2구역 | Lv.5~9 |
| `starter:hunt5` | 어두운 이끼 숲 | (-205, -190) | 3구역 | Lv.10~14 |
| `starter:hunt6` | 호박 늪지대 | (-82, -308) | 3구역 | Lv.10~14 |
| `starter:hunt7` | 잿빛 바위 고원 | (292, -168) | 4구역 | Lv.15~20 |
| `starter:hunt8` | 고대 폐허 | (322, 108) | 4구역 | Lv.15~20 |

- **모험가 광장** `(-382,330)`: 스타트 광장. 벚꽃나무가 둘러싼 반경 30 원형 돌 광장(바닥 고리 8/15/22 · 테두리 27.6/29.3 · 중앙 7×7 분수(바다 등대) · 랜턴 기둥 8개 · 4방향 출구 아치와 표지판 4개 · 상점 터 4곳(잡화·대장간·여관·연금) · 광장 벚꽃나무 4그루) + 남서 **모험가 캠프**(12×12 양털 천막·모닥불·모루·작업대·배럴·통나무 의자·매단 랜턴). 동쪽 출구 아치 = **모험가 포탈** `(-352,330)` (`chiseled_stone_bricks` 우클릭 귀환).
- **관문 3곳**(`STARTER.gates` · 메인 도로 위): 2구역 입구 `(-253,240)` · 3구역 입구 `(-99,-65)` · 4구역 입구 `(157,-184)`. 각각 이끼 낀 석재 / 심층암 / 심층암 타일 스타일 + 표지판.
- **랜드마크**(`STARTER.landmarks`): 보초탑 `(280,-180)` (hunt7) · 고대 폐허 제단 2곳 `(306,116)`,`(314,86)` (hunt8) · 잭오랜턴 `(-98,-300)`,`(-72,-292)`,`(-92,-322)`,`(-66,-316)` (hunt6).
- **도로망**(`STARTER.roads` — 카트멀-롬 스플라인, 약 6블록 간격 표본):
  - `main` (폭 4.3블록): 광장 → 포탈 → 동북쪽으로 1구역을 가로질러 → 연못1 나무 다리 → hunt3 → 개울 다리 → hunt5 → hunt6 → 고대 폐허 방향 → hunt7 → hunt8.
  - `hunt1`(폭 3.7) · `hunt2`(폭 3.7) · `hunt4`(폭 3.8) 분기 도로, `pond3`·`pond4` 호안 샛길.
  - 모든 8개 사냥터 · 광장 · 관문 3곳이 도로로 연결됩니다(검증: 8개 사냥터 roadDistance ≤ 0, 관문 ≤ 0, 도로 칸 8,600+).
  - 도로면은 **흙길(`dirt_path`) 중심 + 가장자리 자갈(`gravel`)·조약돌(`cobblestone`) 혼합, 중앙 드문 자갈·거친 흙** 입니다.
  - 물을 건너는 곳은 **나무 다리 2곳**: 연못1 다리(x -240..-194 · z 201..205 · 폭 5 판자+난간)와 개울 다리(z 120..150 · 물/호안 칸 전부 판자+난간). 도로 칸 중 물이면서 다리 밖인 칸은 0개입니다.
- **길가 랜턴**: 메인 길 36블록·분기 22~26블록 간격, 구역별 기둥(참나무 → 석재 → 가문비 → 심층암 타일)과 등(랜턴 → 소울 랜턴).
- **사냥터 랜드마크**(`rrpgTaskHunt`): hunt1 꽃밭+참나무·자작나무·벚꽃 한 그루 / hunt2 벚꽃 군락 7그루+분홍 꽃잎+돌 랜턴 / hunt3 자작나무 군락 / hunt4 굵은 참나무 2+이끼 바위+무너진 아치 유적+쓰러진 통나무 / hunt5 어두운 참나무 2+가문비+부러진 기둥 / hunt6 어두운 참나무 2+가문비 2+호박밭 5곳+잭오랜턴+버섯 / hunt7 보초탑+바위+부러진 기둥+고목 / hunt8 심층암 제단 2곳+부러진 기둥+고목.

### 분할 생성기 (`ServerEvents.tick` · `rrpgBuildTick`)

약 272만 블록을 한 틱에 배치하면 서버 워치독이 죽이므로 `ServerEvents.loaded` 는 작업만 예약하고(`rrpgStartBuild` → `RRPG_JOB`), 매 서버 틱이 **5ms 시간 예산 + 800블록 상한** 안에서 조금씩 짓습니다(QuickJS 목 기준 약 3,400틱 · 실제 게임 약 3분, 진행률 10%마다 콘솔 로그·RRPG 플레이어 액션바 안내).

1. **init** — 전체 재생성(force + v6 표식)·v5/v4 마이그레이션이면 광장 위 y=120 에 7×7 대기 발판 + 랜턴을 만들고 RRPG 플레이어를 대피. v5/v4 마이그레이션은 `rrpgFullClearCmds` 3,416개, v3 은 101개 fill 목록 준비.
2. **terrain** — 청크 밴드(30밴드)별로 forceload add → 표면 높이까지 채우기(흙·심층암 기반) · 지표 블록(`rrpgSurfaceId`: 구역 대표 블록 통일) · 물 · 해안 · 도로.
3. **clear** — 옛 섬 fill air 목록 실행(마이그레이션/재생성).
4. **village** — 광장 바닥·분수·기둥·아치·표지판·상점 터·벚꽃나무·캠프.
5. **tasks** — 구조물 작업: 연못/개울 수초 → 다리 2 → **구간 관문 3곳(표지판 3개)** → 길가 랜턴 → 사냥터 1~8 랜드마크(보스 투기장 없음).
6. **scatter / plants** — 구역별 산개 장식(나무·바위·부러진 기둥·잔해·호박)과 들풀·꽃(1·2구역의 잔디·이끼 위). 구역별 통일 테마: 1 연두 초원(+벚꽃 포인트), 2 숲 초록, 3 이끼 청록(+호박), 4 잿빛 고원.
7. **finish** — `rrpgBuildChecks()` **57곳**을 `rrpgBlockIdAt` 으로 대조(`rrpgVerifyBuild`), 성공 시 `rrpg_built_v6='1'` 저장 · `forceload remove` 30밴드 · 대기 중이던 플레이어를 광장으로 복귀 · 완료 로그.
- 표지판은 `rrpgPlaceSign` 이 **블록(oak_sign[rotation=N])을 네이티브 setBlock 으로 먼저 세운 뒤** `setblock ... {front_text:…}` 명령으로 문구를 덧입힙니다(코드 내 setblock 명령 사용처는 이 1곳뿐).

### 낮 스폰 점검 (`dimension_type/rrpg.json`)
`monster_spawn_light_level = 0..15`, `monster_spawn_block_light_limit = 0` — 낮에도 일부 적대 몹이 스폰되며, 블록 광원(랜턴·모닥불) 바로 아래는 스폰되지 않습니다. 광장 안은 `EntityEvents.checkSpawn` 으로 적대 몹 스폰 자체를 막습니다.

## 보호 · 구제 · 안내 요약

| # | 기능 | 동작 |
|---|---|---|
| 1 | **공허 추락 구제** | RRPG 차원에서 `y < 20` 이면 매 틱 낙하 거리·속도 초기화 후 모험가 광장 `(-381.5, 65, 330.5)` (재생성 중이면 대기 발판)으로 즉시 이동 + 안내 |
| 2 | **섬 보호 — 캐기/설치** | `BlockEvents.broken` · `BlockEvents.placed`: RRPG 차원 비-OP · 비-크리에이티브(또는 플레이어가 아닌 설치)를 차단. OP/크리에이티브는 편집 가능. 2초에 한 번만 안내 |
| 3 | **섬 보호 — 폭발** | `ExplosionEvent$Detonate` 에서 `getAffectedBlocks().clear()` — RRPG 의 크리퍼·TNT 등은 블록을 부수지 못함. OP/크리에이티브가 원인인 폭발은 허용 |
| 4 | **광장 적대 몹 스폰 차단** | `EntityEvents.checkSpawn`: RRPG · 적대 몹 · 모험가 광장에서 `r ≤ 30.5`(캠프 포함) 이면 스폰 취소(위더 등 보스급 제외) |
| 5 | **광장 침입 차단/제거** | 20틱마다 RRPG 레벨 엔티티를 훑어 광장 `r ≤ 30.5` 의 적대 몹을 `discard()`. 플레이어·비적대 동물은 그대로 |
| 6 | **광장 PvP 차단** | `AttackEntityEvent` · `LivingIncomingDamageEvent`: RRPG 광장(공격자 또는 대상이 `r ≤ 30`)에서 플레이어끼리의 근접·투사체 PvP 취소 |

- 차원 이동 훅: `PlayerEvent$PlayerChangedDimensionEvent` → 구역 캐시 초기화, `persistentData.rrpg_last_dim`(`rrpg`/`life`) · `rrpg_in_dimension` 기록, 향후 RPG 스탯 연동 지점 `rrpgOnRpgDimensionState(player, inRrpg)` 호출.

## 🎮 RRPG 전용 RPG HUD · 전투 HUD (2026-12-22)

RRPG 차원(`kubejs:rrpg`)에 들어가면 바닐라 하트 · 방어구 · 허기 · 경험치 바가 **RPG HUD** 로 바뀌고, 생활 월드로 나가면 **100% 기본 마인크래프트 UI** 로 돌아갑니다.

| 파일 | 역할 |
|---|---|
| `client_scripts/RpgHud_Client_v1.js` | `RenderGuiLayerEvent$Pre`(취소 가능 · LOWEST)에서 RRPG 차원일 때만 `minecraft:player_health` · `armor_level` · `food_level` · `experience_bar` · `experience_level` 5종을 취소. 핫바 · 크로스헤어 · 채팅 · 보스바 · 액션바 · 공기 · 탈것 체력은 유지. `RenderGuiEvent$Post`(LOW)에 RPG HUD 를 그린다 |
| `server_scripts/RpgCombatHud_Server_v1.js` | 매 틱 플레이어의 `raks_job` · `raks_rpg_level` · `raks_job_mana` · `raks_skill_cd_<id>` 를 읽어 서명이 바뀐 플레이어에게만 `rpg:hud_cd` 전송 (`job · level · mana · manaMax · inRrpg · s0/s0rem/s0cd · s1/s1rem/s1cd`). 로그인 · 부활 · 로그아웃 · `PlayerChangedDimensionEvent` 에서 서명을 비워 즉시 재전송. `RpgSkill_Server_v1.js` 는 건드리지 않음 |
| `server_scripts/RpgDamagePop_Server_v1.js` | `EntityEvents.afterHurt`(=`LivingDamageEvent$Post` · 최종 피해)로 피해를 모아 다음 틱에 분류·전송. 스킬은 같은 틱에 새로 시작된 쿨타임으로 판별, 치명타는 ① 바닐라 낙하 치명타 조건 ② 도적 패시브 ×1.5(`LivingDamageEvent$Pre` HIGHEST↔LOWEST 전후 비율). `rpg:dmg_pop` (`x · y · z · d · k · s · e`) 를 공격자와 32블록 안 RRPG 플레이어에게만 |
| `client_scripts/RpgDamagePop_Client_v1.js` | `RRPG_NavPing_Client_v1.js` 와 같은 카메라 기저·FOV 로 3D→2D 투영. 일반 = 아이보리 `-12`, 치명타 = 금/주황 `치명 -48`(1.12배), 스킬 = 하늘 `-31`. 0.85초(치명타 0.9초) 위로 34px 상승, 끝 40% 구간 페이드. 같은 대상 0.42초 내 다중 타격은 좌우/위 오프셋 순환, 동시 최대 48개, 가짜 bold 없음(글자 한 번) |

- **HUD 구성**: 좌측 아래 — RPG 체력바(`HP 현재 / 최대` · 흡수 금색 분량 + `+N` · 피격 시 흰 섬광·테두리·1px 흔들림 · 30% 이하 붉은 맥박), 마나바(법사·도사 `manaMax > 0` 일 때만 · 사용 직후 파란 번쩍임 · 20% 이하 보라), 방어력·허기/포만감 소형 칩(허기 칩 아래 금색 선 = 포만감/20). 핫바 바로 위 — RPG 경험치 바(182px · `Lv.X` · `EXP 현재 / 필요` · 만렙 `MAX` · 25% 눈금 3개). 우측 아래 — 현재 직업 스킬 2종 슬롯(준비 = 밝은 테두리 + 에메랄드 점 / 쿨타임 = 어두운 덮개 + `3.2` 카운트다운 + 하단 게이지 / 잠김 = `Lv.5` / 마나 부족 = 파란 `마나 부족` / 발동 직후 금빛 테두리 번쩍임 · 키캡에는 스킬 탭(SkillTabCore.bindingOfSkill)에서 유저가 지정한 단축키 라벨 `R`·`M4` 등을 짧게 표시, 미지정이면 빈 키캡 프레임).
- **마나 HUD 통합**: 기존 `RpgSkill_Client_v1.js` 의 좌측 아래 마나 바(120×10)는 `RpgHud_Client_v1.js` 로 합쳤다. `RpgSkill_Client_v1.js` 는 구르기 신호만 남긴다(중복 표시 없음).
- **표시 규칙**: `Screen` 열림 · F1(`hideGui`) · RRPG 밖에서는 HUD·팝업을 그리지 않는다. 스킬 슬롯은 직업이 있을 때만. 체력·방어·허기는 클라 플레이어에서 바로, 레벨·경험치·직업·마나는 `rpg:state`, 쿨타임은 `rpg:hud_cd` 에서 읽는다.
- **새 단축키 없음**. `RpgSkill_Server_v1.js` · `RpgLevel_Server_v1.js` · `Menu_Client_v1.js` · `RpgWeapon_*` 무수정.

## 생성 확인 (QA)

- `rrpg_qa/run_qa.py` — RRPG_Server_v1.js QuickJS 테스트 629개: 등록·지형·구역·도로망·표면 통일 · 실제 분할 생성 3,412틱/2,721,099블록 전수 대조 · 건물/랜드마크/다리/관문/표지판 · 업그레이드/재생성 · 명령어/복귀 좌표 · 몹 레벨링 제거 · 구역 안내 · 보호.
- `rrpg_continent_qa/run_qa.py` — 지도 데이터·포탈·방문 기록·워프·길 안내·인벤 지도 UI 171개 (+ 미리보기 PNG 렌더).
- `rrpg_navping_qa/run_qa.py` — 3D 위치 핑 HUD 78개.
- `rpghud_qa/run_qa.py` — RPG HUD · 경험치바 · 스킬 쿨타임 · 데미지 숫자 176개 (클라 121 · 서버 55): 바닐라 레이어 5종 취소/생활 월드 미취소 · 체력·마나·경험치·칩·스킬 슬롯 상태 계산/표시 · 스킬 탭 단축키 키캡 라벨(SkillTabCore 연동) · 3D 투영/상승/페이드/겹침 오프셋 · `rpg:hud_cd` 변경 시에만 전송 · `rpg:dmg_pop` 분류/수신자. 미리보기: `downloads/RRPG_전투HUD_및_경험치바_미리보기.png` · `downloads/생활월드_기본마크_HUD_참고.png`.
- `menu7_qa/run_qa.py` — 7탭 독·메뉴 통합 503개.
- `audit_qa/run_all.py` — 레지스트리·린트·채널·로드 스모크 9/9.
