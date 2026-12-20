# ⚔️ RRPG 차원 — 모험가 사냥터 섬 (`/rrpg`)

NeoForge 1.21.1 / KubeJS 2101.7.2 기준. 공허 차원 `kubejs:rrpg` 에 자동 생성되는
반경 96(지름 192) 입체 사냥터 섬과 구간 안내 · 섬 보호 · 공허 추락 구제를 담당합니다.
몹 레벨링은 **`Remnants: RPG Mobs` 3.3.0(`remnant_mobs`) 담당**입니다(2026-12-20 자체 거리 기반 레벨링 제거 — 아래 참고).

> 🗺️ 다중 대륙 · 포탈 해금 · 대륙 지도 UI 는 [rrpg-continent.md](rrpg-continent.md) 참고.

## 파일

| 파일 | 역할 |
|---|---|
| `kubejs/server_scripts/RRPG_Server_v1.js` | 지형 생성(네이티브 `Level.setBlock`) · 광장/캠프/관문/구간별 테마 · 명령어 · 구간 안내 · 보호 로직 (몹 레벨 코드 없음 — Remnants 담당) |
| `kubejs/data/kubejs/dimension/rrpg.json` | `kubejs:rrpg` 차원 — 빈 평원 flat(공허), 바이옴 `minecraft:plains` |
| `kubejs/data/kubejs/dimension_type/rrpg.json` | 차원 타입 — 하늘빛 있음 · 몬스터 스폰 광도 `0..15`(낮에도 일부 스폰) · 블록 광원 한도 `0`(랜턴 밑은 스폰 차단) |

- 서버 전용 파일만 있습니다. 접속자가 따로 받을 클라이언트/startup 파일은 없습니다.
- 구버전 파일은 없고(`RRPG_Server_v1.js` 하나), 생성 완료 표식 키는 `rrpg_built_v3` 입니다.
  (v2 시절 `rrpg_built_v2` 가 저장된 서버도 재시작 시 새 섬으로 자동 재생성됩니다.)

## 명령어 (대소문자 · 별칭 모두 등록)

| 명령 | 하는 일 |
|---|---|
| `/RRPG` · `/rrpg` · `/모험차원` | RRPG 사냥터 광장 `(0.5, 65, 0.5)` 로 이동. 떠나기 전 위치·시선각을 기억 (이미 RRPG 안이면 덮어쓰지 않음) |
| `/생활월드` | 기억한 위치로 복귀. 기록이 없거나 깨져 있으면 오버월드 `spreadplayers` 폴백. **이미 생활 월드(RRPG 밖)면 안내만 하고 이동하지 않음** |
| `/RRPG재생성` · `/rrpg재생성` | OP(권한 2) 전용. 섬을 처음 상태로 다시 생성하고 RRPG 안 플레이어를 광장으로 옮김 |

### 복귀 좌표(NaN 버그 수정)

- 저장 형식: `차원|X|Y|Z|Yaw|Pitch`
- 시선각은 1.21.1 정식인 `getYRot()` / `getXRot()` → `yRot` / `xRot` → 구 `yaw` / `pitch` 순으로 `isFinite` 를 확인해 읽습니다.
  (예전 코드는 `p.yaw` 가 `undefined` 라 `NaN|NaN` 이 저장됐고, 그래서 `/생활월드` 가 매번 `spreadplayers 0 0` 으로 떨어졌습니다.)
- 읽을 때 `NaN` · `undefined` · 범위 밖 좌표 · RRPG 차원 · 형식 오류는 모두 폴백으로 처리합니다. Yaw 는 `-180~180` 으로 감고 Pitch 는 `-90~90` 으로 자릅니다.

## 구간 안내 (액션바 — 바뀔 때만)

| 반경 | 구간 | 문구 |
|---|---|---|
| 0~14 | 안전지대 | `🛡 [안전지대] 모험가 광장` (적대 몹 스폰 · 침입 차단) |
| 14~32 | 1구간 평원 초원 | `⚔ [1구간] 평원 초원 (권장 Lv.1~3)` |
| 32~64 | 2구간 숲과 바위 지대 | `⚔ [2구간] 숲과 바위 지대 (권장 Lv.4~7)` |
| 64~96 | 3구간 고대 유적 고지대 | `☠ [3구간] 고대 유적 고지대 (권장 Lv.8~10)` |

- 문구·출구 표지판의 `권장 Lv.x~y` 는 고정 안내 문구입니다(예전 자체 레벨링 공식을 지칭하지 않음 — 실제 몹 레벨은 Remnants).

- `PlayerEvents.tick` 에서 10틱(0.5초)마다 현재 위치를 판정하고, 구간이 바뀐 그 순간에만 `displayClientMessage(..., true)` 로 액션바를 띄웁니다.
- 차원 이동(`PlayerChangedDimensionEvent`) · RRPG 진입 · 공허 구제 때 캐시를 지워 같은 자리로 돌아와도 다시 안내합니다.

## 몹 레벨링 — `Remnants: RPG Mobs` 3.3.0 담당 (자체 레벨링 제거)

2026-12-20 형락님 확정("응 우리꺼 빼고" · "기본월드는 레벨안걸리게 가능하지?")으로 `RRPG_Server_v1.js` 의
거리 기반 몹 레벨(Lv.1~10) · 체력/공격력 스탯 배수 스케일링 · 커스텀 이름 `[Lv.N]` · 레벨링용
`EntityEvents.spawned` 훅(`rrpgOnEntitySpawned` · `rrpgMobLevelAt` · `rrpgApplyMobLevel` 등)을 **전부 제거**했습니다.

- **몹 레벨링은 `pack/mods/remnant_mobs-neoforge-1.21.1-3.3.0.jar` 가 맡습니다.**
  몹의 첫 틱에 레벨·등급(Veteran/Elite/Champion/Remnant)·특성·이름표(Plate)를 붙입니다.
  레벨·특성·이름표 동작과 설정은 [rpg-mods.md](rpg-mods.md) 7장 참고.
- **RRPG 차원(`kubejs:rrpg`)**: `pack/config/remnant_mobs/levels.json` 의 `kubejs:rrpg` 밴드 **1~60** ·
  `distance_scale 1.0` · `blocks_per_level 128`(섬 중심 (0,0)에서의 거리, 좌표 배율 1) · `time` 4일당 +1(최대 +15) ·
  `depth` y=32 아래 12칸당 +1(최대 +8, 섬 지표 y=64·하늘광 있음이라 보통 0) · `spread ±2`.
  난이도 엔진(`difficulty.json`)·이벤트 밤(`events.json`)·진행도/엘리트/루트(3.1 신규 시스템)는 꺼 둠 — 3.0 공식 그대로.
- **기본 월드 3종(오버월드·네더·엔드)**: 같은 `levels.json` 에서 밴드를 `min 0 / max 0` 으로 막아 두었습니다.
  Lv.0 Common — 스탯 변화 없음(속성 모디파이어 0) · 등급 없음(모든 등급 `min_level` 미만) · 특성 없음 · 커스텀 이름 없음 ·
  추가 드랍/경험치 배수 없음. `RemnantMobs_DefaultWorldCleanup_Server_v1.js` 가 Remnants 가 Lv.0 몹에도 붙이는
  잔여 `MobData`(클라이언트 `0` 이름표용)를 첫 틱 뒤 `MobLeveler.reset` 으로 지웁니다.
- **여전히 `RRPG_Server_v1.js` 가 맡는 보호**: 광장 적대 몹 스폰 차단(`EntityEvents.checkSpawn` → `rrpgShouldBlockSpawn`) ·
  20틱마다 광장 적대 몹 정리(`rrpgSweepPlaza`) · 공허 구제 · PvP·블록·폭발 보호 · 구간 안내.

### 낮 스폰 점검 (`dimension_type/rrpg.json`)

- `monster_spawn_light_level`: 기존 `0..7` → **`0..15` uniform**. 낮에는 하늘이 밝아 대부분 막히지만 일부(≈1/16) 시도가 통과해 사냥이 끊기지 않습니다.
- `monster_spawn_block_light_limit`: `0` 유지 — 광장 랜턴·길가 랜턴·분수 등대의 블록 광원이 바로 주변 스폰을 막습니다.
- 광장은 랜턴 기둥 4개 + 분수 등대 + 출구 아치 매단 랜턴으로 밝게 유지합니다.

## 보호 · 안전장치

| # | 규칙 | 동작 |
|---|---|---|
| 1 | **공허 추락 구제** | RRPG 차원에서 `y < 20` 이면 매 틱 확인해 낙하 거리·속도 초기화 후 `(0.5, 65, 0.5)` 광장으로 즉시 이동 + 안내 |
| 2 | **섬 보호 — 캐기/설치** | `BlockEvents.broken` · `BlockEvents.placed`: RRPG 차원의 비-OP · 비-크리에이티브 플레이어(또는 플레이어가 아닌 설치)를 차단. OP/크리에이티브는 편집 가능. 2초에 한 번만 안내 |
| 3 | **섬 보호 — 폭발** | `ExplosionEvent$Detonate` 에서 `getAffectedBlocks().clear()` — RRPG 의 크리퍼·TNT 등은 블록을 부수지 못함(엔티티 피해는 그대로). OP/크리에이티브 플레이어가 원인인 폭발은 허용 |
| 4 | **상호작용 허용** | 상자·배럴·모루·작업대 등 우클릭 상호작용은 막지 않습니다(rightClicked 훅 없음) |
| 5 | **광장 적대 몹 스폰 차단** | `EntityEvents.checkSpawn`: RRPG · 적대 몹 · 광장 중심에서 `r ≤ 14.5` 이면 스폰 취소 |
| 6 | **광장 침입 차단/제거** | 20틱마다 RRPG 레벨 엔티티를 훑어 `r ≤ 14.5` 의 적대 몹을 `discard()`. 플레이어·비적대 동물은 그대로. `spawned` 시점에도 광장 안이면 즉시 제거 |
| 7 | **광장 PvP 차단** | `AttackEntityEvent` · `LivingIncomingDamageEvent`: RRPG 광장(공격자 또는 대상이 `r ≤ 14`)에서 플레이어끼리의 근접·투사체 PvP를 취소 |

- 모든 차원 판정은 `isRrpgDimension(entity)` 하나로 합니다(`level.dimension` → `getLevel().dimension` → `dimension` 순 폴백).
- 차원 이동 훅: `PlayerEvent$PlayerChangedDimensionEvent` → 구간 캐시 초기화, `persistentData.rrpg_last_dim`(`rrpg`/`life`) · `rrpg_in_dimension` 기록, **향후 RPG 스탯 연동 지점 `rrpgOnRpgDimensionState(player, inRrpg)`** 호출.
  생활 월드에서는 스탯 보너스를 전부 빼는 규칙이며, 지금은 상태 표시만 합니다.

## 월드(섬) 설계

### 지형 함수 `rrpgHeightAt(x, z)`

- 반경 14 이내 광장과 캠프 영역(`x,z ∈ [-17,-5]`)은 **y=64 평지**.
- 연못 4곳: 중심 타원 거리 `e < 0.55` → **62**(물, y=63 물 블록), `0.55 ≤ e < 1.0` → **63**(모래·자갈·점토 호안), 가장자리 1.0~1.6 은 64 로 완만하게 이어짐.
- 그 외: 사인/코사인 결정적 함수로 완만한 언덕 **64~68**, 외곽(r 76~92)은 전망 구릉으로 조금 더 높음. 광장에서 14~21 구간은 64 로 부드럽게 시작.
- 부유섬 밑동: 두께 `3 + 8.5·(1-r/96)^1.2 + 사인 굴곡 + 종유석 돌기(spike)` — 매끈한 원뿔이 아닌 바위 덩어리/종유석 형태. 아래쪽은 심층암/안산암/섬록암/응회암이 섞임.

### 구간별 테마

| 구역 | 내용 |
|---|---|
| **광장 (r ≤ 14)** | 돌벽돌 · 이끼 낀 돌벽돌 · 안산암 · 조약돌 패턴 바닥(링 무늬) · 중앙 5×5 **워프 제단/분수**(물 3×3 + 기둥 + 바다 등대) · 네 모서리 랜턴 기둥 · 4방향 출구 **돌기둥 아치 + 매단 랜턴 + 안내 표지판** (북 `북쪽 · 숲길` / 남 `남쪽 · 초원 연못` / 동 `동쪽 · 바위 지대` / 서 `서쪽 · 유적 고지대`) |
| **모험가 캠프 (`-10,-10` 부근)** | 자갈진 흙 바닥 · 양털 천막 지붕(주황 테두리+흰색, 원목 기둥 4) · 모닥불 · 통나무 의자 3 · 모루 · 작업대 · 배럴 2 · 매단/바닥 랜턴 |
| **1구간 (14~32) 평원 초원** | 밝은 초원(가끔 흙 패치) · 작은 참나무/자작나무 · 길가 원목 받침 랜턴 + 덤불 · 꽃밭 클러스터(양귀비·민들레·할미꽃 계열 등 7종) · 들풀/고사리 · 작은 연못(22,-15)과 **나무 다리**(참나무/가문비 판자 + 울타리 난간 + 물속 원목 받침) · r=32 네 방향 돌기둥 아치 관문 |
| **2구간 (32~64) 숲과 바위 지대** | 굵은 2×2 원목 큰 참나무(불규칙 둥근 잎 왕관) · 자작나무 · 작은 참나무 · 쓰러진 통나무(이끼 블록) · 이끼 낀 조약돌 바위 군락 · 무너진 석조 아치/기둥/담장 유적 5곳 · 연못 2곳(수련잎·사탕수수) · 길가 돌벽돌 받침 랜턴 · r=64 이끼 낀 석조 관문 |
| **3구간 (64~96) 고대 유적 고지대** | 어두운 가문비나무 8 · 고목(가지 원목 + 드문 잎) 6 · **심층암 유적 제단 4곳**(5×5 심층암 타일·벽돌·금 간 벽돌·연마된 심층암 + 중앙 제단 흑요석 + 모서리 기둥 소울 랜턴) · **보초탑**(66,34 — 5×5, 모서리 기둥, 낮은 담, 남쪽 입구, 중앙 소울 랜턴) · **과녁 2개**(건초 대신 원목 기둥 + target) · 무너진 기둥 8 · 잔해 더미 18 · 연못 1곳 · 외곽 r≈95 **심층암 벽돌 돌담(2칸 높이) + 30°마다 기둥(4칸)과 랜턴** |

- 모든 나무·바위·풀·꽃·길·연못·기둥은 해당 좌표의 `rrpgHeightAt(x, z)` 에 맞춰 배치합니다. 여러 칸을 차지하는 유적/관문은 발자국 최고 높이를 기준으로 아래를 같은 재질로 채워(기초) 뜨거나 파묻히지 않게 했습니다.
- 흙길은 광장 출구에서 r=93 까지 3칸 너비 십자 길이며, 동쪽 길에서 1구간 연못 다리로 1칸 오솔길이 이어집니다.
- 나무 잎은 원목까지 맨해튼 거리 6 이내에만 둡니다(LeavesBlock 소멸 방지). 큰 참나무는 2×2 원목과의 거리로 계산합니다.

## 생성 방식 — 틱 멈춤 방지

- 대량 배치는 `level.setBlock(BlockPos, BlockState, 3)` **네이티브 호출**을 씁니다.
  (kubejs-neoforge-2101.7.2-build.381.jar 바이트코드에서 `Level.setBlock(BlockPos, BlockState, int):boolean` 시그니처 확인.)
- 기본 상태 `BlockState` 는 `Java.loadClass('net.minecraft.world.level.block.Blocks')` 의 `Blocks.X.defaultBlockState()` 로 한 번 만들어 캐시합니다.
  `axis`·`hanging` 같은 속성이 필요한 소수 블록(통나무 의자·쓰러진 통나무·가지·매단 랜턴·표지판)만 상태 문자열을 그대로 넘깁니다(KubeJS BlockState 타입 변환).
- 명령어는 **총 55개**만 씁니다:
  - `forceload add/remove -96 -96 96 96` 2개
  - 기존 섬 비우기 `fill ... minecraft:air` 49개 (y 48~86, z 4행씩 = 한 명령 30,108블록 ≤ 바닐라 한도 32,768)
  - 안내 표지판 `setblock ... oak_sign[rotation=N]{front_text:{messages:[...]}}` 4개 (표지판 글자는 NBT 가 필요해 명령으로)
- 캠프파이어·랜턴·작업대·모루·배럴 등은 NBT 없이 네이티브 배치가 됩니다.
- 배치 횟수는 약 **17만 회**(실측 169,986회 — 지형 약 16만 + 장식 약 1만). 실제 KubeJS Rhino 포크에서 `Level.setBlock` 목으로 돌린 벤치마크가 약 2.0초였습니다(60초 워치독과 무관).
- 생성 후 `rrpgBuildChecks()` 가 `heightAt`/기초 높이로 계산한 기대 블록 30여 곳을 `level.getBlock` 으로 대조하고, 하나라도 다르면 실패 로그를 남깁니다.
- 서버 시작(`ServerEvents.loaded`) 때 `rrpg_built_v3` 가 없으면 1회 생성합니다. 실패하면 키를 저장하지 않아 `/rrpg` 호출 시 다시 시도합니다.

## QA

- `audit_qa/run_all.py` (Rhino 파스 · 재선언 · 규칙 린트 · 이벤트/ID/채널 · 로드 스모크) — 전부 PASS.
- `rrpg_qa/run_qa.py` — `RRPG_Server_v1.js` 전용 QuickJS 테스트 (항목 수는 실행 출력 참고):
  지형/구간 · 월드 생성(생성 확인 전수 대조 · 물/길/광장/관문/외곽 담 · 식물 지지 · 원목/잎 거리 · 결정성) · 명령어 별칭 ·
  복귀 좌표(yRot/xRot · NaN 폴백 · 생활 월드 안내) · **자체 몹 레벨링 제거 확인**(레벨 함수·`EntityEvents.spawned` 훅·
  레벨/스케일 상수 부재, 몹을 건드리지 않음) · 스폰 차단 · 구간 액션바 · 공허 구제 · 광장 정리 · 블록/폭발/PvP 보호 ·
  차원 이동 훅 · loaded 건너뜀 · 블록 ID 레지스트리 대조.
- `remnants_qa/run_qa.py` — Remnants 설정·jar 의존성·`RemnantMobs_DefaultWorldCleanup_Server_v1.js` 단위 테스트 (rpg-mods.md 7-5).
- `rrpg_qa/rhino/RrpgBench.java` — 실제 KubeJS Rhino 포크에서 `rrpgBuild` 실행(호환성/속도 확인).
