# 🗺️ RRPG 다중 대륙 · 포탈 해금 · 대륙 지도 UI

NeoForge 1.21.1 / KubeJS 2101.7.2 기준. 기존 `kubejs:rrpg` 공허 차원의 **시작 섬은 v4 대개편(반경 300 · 불규칙 섬 · 남서 광장 `(-180,150)`)**(2026-12-20,
`docs/rrpg.md`)을 두고, 그 바깥에 **4대륙 8개 테마 섬**(총 9개 구역 · **68개 POI**)을 두어 포탈 제단으로 해금하며 다니는 시스템입니다.
**테마 섬 8개**는 서버 부팅 때 만들지 않고 **플레이어가 포탈/지도 워프로 갈 때 또는 OP가 명령을 칠 때만** 생성합니다.
(시작 섬 1곳만 `RRPG_Server_v1.js` 의 분할 생성기(`ServerEvents.tick`)가 비동기로 만듭니다.)

## 파일

| 파일 | 역할 |
|---|---|
| `kubejs/startup_scripts/RRPG_World_Shared_v1.js` | 채널(`rrpg:map_state`·`rrpg:map_act`) · 액션 · **4대륙 9섬 68 POI 데이터 표** · 맵 위 표시 좌표(`mx,my`) · 픽셀 실루엣 톤 · 지형 함수(`shapeRadius`/`terrainHeight`) · **시작 섬 v4 `STARTER` 설정**(반경 300 · 불규칙 해안선 · 부속 섬 8 · 연못 4 · 개울 · 도로 5 · 구간 관문 3 · 마을 `(-180,150)`) · 해금 CSV 도우미 · `global.RRPGWorld`(`srv`·`cli`) |
| `kubejs/server_scripts/RRPG_Continent_Server_v1.js` | **온디맨드 테마 섬 생성기**(네이티브 `Level.setBlock` + `fillbiome`) · 마을/포탈 제단/보스 투기장/시련의 탑·정예 거처·사신 출몰지/사냥터 랜드마크/외곽 담장 · 보호 · 테마 섬 안전지대·몹 레벨·구역 안내 · 공허 구제 대상 계산 · `/RRPG대륙생성` |
| `kubejs/server_scripts/RRPG_Portal_Server_v1.js` | 플레이어별 **포탈 해금** · 자동 해금(마을 중심·포탈 제단 반경 4) · 포탈 우클릭 이동 · **지도 워프** · **길 안내(네비게이션 — 20틱마다 도착 판정만, 다른 차원 이탈 시 자동 해제)** · `/대륙지도`·`/RRPG지도` · `/RRPG포탈 해금|초기화` |
| `kubejs/client_scripts/RRPG_Map_Client_v1.js` | **대륙 지도 UI**(`/대륙지도`·`/RRPG지도` 명령어 전용) — 파스텔 블루 바다, 9섬 픽셀 실루엣, 마커 12종, 툴팁, 선택 패널, 길 안내 탭, 대륙 필터, 줌, 드래그 · `rrpg:map_state` 수신(`st.nav`) |
| `kubejs/client_scripts/RRPG_NavPing_Client_v1.js` | **길 안내 3D 위치 핑 HUD**(`RenderGuiEvent$Post`) — 시야 안 골드 핀+이름·실시간 거리 배지+펄스 링 / 시야 밖 가장자리 클램프+방향 화살표+배지 / 지도 화면·F1·다른 차원·중지/도착 시 숨김 |
| `kubejs/server_scripts/RRPG_Server_v1.js` | 시작 섬 스크립트 — **v4 분할 생성기** + 대륙/포탈 연계 훅(`ensureStarter` 등, 아래 표) |

> ※ startup 파일을 바꿨으므로 게임 **재시작**이 필요합니다. 접속하는 모든 클라이언트도
> `RRPG_World_Shared_v1.js`·`RRPG_Map_Client_v1.js`·`RRPG_NavPing_Client_v1.js` 를 각자 받아야 지도 UI·3D 위치 핑이 보입니다.

### `RRPG_Server_v1.js` 연계(최소 수정)

| 위치 | 추가한 것 |
|---|---|
| `rrpgOnStarterIsland(x,z)` · `rrpgContinentHook(name)` | 시작 섬 영역(반경 300 + 여유 8, 부속 섬 포함) 밖은 대륙 스크립트 담당 — `global.RRPGWorld.srv` 의 함수를 안전하게 부름 |
| `rrpgInSafeZone(x,z)` | 시작 광장 외에 테마 섬 마을 안전지대(`srv.isInSafeZone`)도 true — PvP·스폰 차단에 그대로 반영 |
| `rrpgShouldBlockSpawn` | 거리 계산 대신 `rrpgInSafeZone(bx,bz)` 사용 |
| ~~`rrpgOnEntitySpawned`~~ (2026-12-20 제거) | 자체 몹 레벨링 제거(Remnants: RPG Mobs 담당). `srv.mobLevelAt(x,z)` 다리는 대륙 스크립트에 남아 있지만 `RRPG_Server_v1.js` 가 더 이상 부르지 않음 |
| `rrpgRescueFromVoid` | `srv.rescueTarget(p)` 가 돌려준 가장 가까운 해금 섬 마을(없으면 시작 광장 `(-180,150)`)로 복귀 + 마을 이름 안내. 시작 섬 생성 중 대기(재생성)면 대기 발판으로 |
| `rrpgOnPlayerTick` | 테마 섬에서는 시작 섬 구간(1~4구간) 안내/광장 정리를 건너뜀(대륙 스크립트가 구역 안내·마을 정리) |
| 로드 끝 | `srv.legacyProtect = true` · `srv.legacyVoidRescue = true` · `srv.ensureStarter(server)` · `srv.starterProgress()` — 중복 방지 + 시작 섬 준비 확인 훅 |

## 4대륙 · 9개 구역

| 대륙 | 섬 id | 이름 | 중심 (x,z) | 반경 | Lv | 바이옴(`fillbiome`) |
|---|---|---|---|---|---|---|
| 시작 | `starter` | 시작의 섬 (모험가 광장 `(-180,150)`) | (0, 0) | **300** | 1~21 | `minecraft:plains` **(v4 분할 생성 · 기본 해금)** |
| 제1대륙 초원·숲 군도 | `sakura_mushroom` | 벚꽃 숲 & 버섯골 | (420, -120) | 80 | 11~20 | `minecraft:cherry_grove` |
| 제1대륙 초원·숲 군도 | `dark_pumpkin` | 어두운 이끼 숲 & 호박숲 | (440, 260) | 80 | 21~30 | `minecraft:dark_forest` |
| 제2대륙 사막·설원 고원 | `rock_savanna` | 바위 고원 & 사바나 | (920, 40) | 85 | 31~42 | `minecraft:savanna` |
| 제2대륙 사막·설원 고원 | `desert_pyramid` | 태양 사막 & 피라미드 | (1240, 220) | 90 | 43~55 | `minecraft:desert` |
| 제2대륙 사막·설원 고원 | `frozen_peaks` | 혹한의 설원 | (1060, -300) | 85 | 56~65 | `minecraft:snowy_plains` |
| 제3대륙 저주받은 땅 | `cursed_grave` | 무덤 언덕 & 저주받은 땅 | (1680, -80) | 90 | 66~80 | `minecraft:soul_sand_valley` |
| 제4대륙 고대 왕국 & 용의 밀림 | `ruined_factory` | 무너진 왕국 & 고대 공장 | (2160, -240) | 85 | 81~90 | `minecraft:stony_peaks` |
| 제4대륙 고대 왕국 & 용의 밀림 | `dragon_jungle` | 용의 밀림 & 심해 해역 | (2220, 180) | 95 | 91~100 | `minecraft:jungle` |

### POI (총 68개)

- 테마 섬마다 **마을 1**(중심) · **포탈 1**(중심 동쪽 +10) · **사냥터 2~3** · **보스 1** · **특수 1~2**(시련의 탑/정예 거처/사신 출몰지).
- **시작 섬은 10개**: 마을 `(-180,150)`(남서 해안) · 초원 포탈 `(-166,150)`(동쪽 관문) · 사냥터 7곳(평원 초원·벚꽃 해안 → 자작나무 숲길·참나무 숲과 바위 지대 → 어두운 이끼 언덕·잿빛 바위 고지대 → 고대 유적 고지대, 권장 Lv.1~20) · 보스 `유적의 수호자 (195,-165)` Lv.21.
- POI 마다 `id` · `tag` · `type` · `name` · 월드 좌표 `(x,z)` · `dx,dz`(섬 중심 기준) · `lvMin/lvMax/lvText` · `desc` · **맵 위 표시 좌표 `(mx,my)`** 가 들어 있습니다.
- 맵 표시 좌표: 테마 섬은 섬 중심 둘레 방사형 고리(마을 = 섬 중심, 반지름 13~14px).
  **시작 섬은 실제 월드 좌표를 지도에 그대로 투영(`projectWorld`)** 해 구석 마을과 점점 멀어지는 사냥터·보스가 그대로 보이고, 겹치지 않게 결정적 미세 조정(최소 간격 10.6px)을 겁니다. 지도 기준 배율은 반경 300 섬이 들어오도록 `BASE_SCALE 0.17 · MID (980,-17)` 로 조정했습니다.
- 특수 POI 배치: `sakura`·`desert`·`frozen`·`ruined` — **시련의 탑**(7×7×20 석탑 · 옥탑 등대),
  `dark_pumpkin`·`rock_savanna` — **정예 거처**(11×11 팔각 제단 + 담 + 코어), `cursed_grave` — **사신 출몰지 + 정예 거처**,
  `dragon_jungle` — **사신 출몰지 + 정예 거처**.
- 포탈 사슬: `starter → sakura_mushroom → dark_pumpkin → rock_savanna → desert_pyramid → frozen_peaks → cursed_grave → ruined_factory → dragon_jungle` (마지막 섬은 `portalNext = ''`).

## 포탈 해금 규칙

- 저장: 플레이어 `persistentData` 의 `rrpg_unlocked_islands` (CSV, 예 `starter,sakura_mushroom`). `starter` 는 항상 기본 해금.
- **자동 해금** (`PlayerEvents.tick`, 20틱마다):
  - 서 있는 섬의 **마을 중심 반경 4블록** → 그 섬이 잠겨 있으면 해금 (OP가 데려다 놓은 경우 등). (`isl.village` 기준 — 시작 섬은 `(-180,150)`)
  - 어느 섬의 **포탈 제단(또는 시작 섬 동쪽 관문) 반경 4블록** → 포탈이 이어지는 **다음 섬** 해금 (해당 섬도 잠겨 있으면 함께 해금).
  - 시작 광장 스폰 `(-179.5,65,150.5)` 는 어느 포탈과도 4블록 밖(초원 포탈은 `(-166,150)`)이라 접속만으로 해금되지 않습니다.
- **우클릭으로 포탈 타기**:
  - 테마 섬 포탈 제단의 **로드스톤**(`minecraft:lodestone`, 중심+10)을 우클릭 → 다음 섬 해금 + 미생성 섬이면 생성 후 그 마을로 이동.
  - 시작 섬 **동쪽 관문의 뾰족 돌벽돌**(`minecraft:chiseled_stone_bricks`, `(-166,150)` 반경 5.5 안)을 우클릭 → 제1대륙 `sakura_mushroom` 해금 + 이동.
  - 그 밖의 같은 블록은 건드리지 않습니다(이벤트 취소는 포탈일 때만).
- 해금 순간: 타이틀 `✨ [지역명] 포탈이 해금되었습니다!` + 부제목 + `entity.player.levelup` 사운드 + 채팅 안내 + `rrpg:map_state` 동기화.

## 명령어

| 명령 | 권한 | 하는 일 |
|---|---|---|
| `/대륙지도` · `/RRPG지도` · `/rrpg지도` | 누구나 | 대륙 지도 UI 열기(상태 `open=1` 전송) |
| `/RRPG대륙생성 <섬id\|전체>` · `/rrpg대륙생성 …` | OP(2) | 해당 테마 섬(들)을 강제로 다시 생성(영역 공기 비우기 → 바이옴 → 지형·구조물 → 검증). `starter` 는 기존 스크립트 담당 |
| `/RRPG포탈 해금 <섬id\|전체>` · `/rrpg포탈 …` | OP(2) | 대상 플레이어의 해금 목록에 추가(전체는 9섬 모두) |
| `/RRPG포탈 초기화` · `/rrpg포탈 초기화` | OP(2) | 해금 목록을 `starter` 만 남김·길 안내 해제 |

## 온디맨드 섬 생성

1. **트리거**: 지도 워프(`act: warp`) · 포탈 우클릭(`usePortal`) · 길 안내 시작(`act: nav`) · `/RRPG대륙생성`.
   `RRPG_Continent_Server_v1` 이 `global.RRPGWorld.srv.ensureIsland(server, id)` 로 노출합니다.
2. **절차** (`buildIslandNow`):
   - `forceload add` 섬 영역(청크 정렬, 여유 24) → `level.getBlock` 으로 청크 선로딩.
   - (이미 생성됐거나 강제 재생성일 때만) z 2줄씩 `fill … air` 로 기존 영역 비우기.
   - **`fillbiome`** — 섬 bbox(±R) × y 40..110 을 z 2줄 스트립으로 칠합니다(명령당 ≤ 32,768블록: R=95 도 27,122).
   - **지형**: `Level.setBlock(BlockPos, BlockState, 3)` 네이티브 호출. 해안선 모양 `shapeRadius`(각도별 0.805~1.035×R),
     높이 `terrainHeight`(마을 r≤14 는 y=64 평지, 바깥은 언덕 + 외곽 구릉, 테마별 진폭/계단/상한), 테마 지표·흙·심층부(부유섬 밑동·종유석).
   - **길**: 마을 → 모든 POI 로 2칸 너비 `dirt_path`(마을 광장 안 r≤11.5 제외).
   - **마을**: r≤11 테마 포장(고리 무늬) · 네 방향 랜턴 기둥(±5, 0)(0, ±5) · 4채 집(대각선 ±8, ±8, 문은 중앙 쪽) · 서쪽 시장 천막 · 중앙 `(0,0)` 은 워프 지점이라 비움.
   - **포탈 제단**: `(중심+10, 중심)` 5×5 단상 + **로드스톤(y=65)** + 모서리 기둥 4개 + 등대.
   - **보스 투기장**(반경 9): 테마 바닥 · 고리 무늬 · 중앙 3×3 단상 + 코어 · 대각선 기둥 4개 + 등대 · 입구 표석.
   - **시련의 탑**: 7×7×20 석탑(4층 · 창 · 남쪽 입구 · 옥탑 등대 `sea_lantern`).
   - **정예 거처**: 11×11 팔각 기단 + 낮은 담 + 모서리 기둥 4개 + 중앙 단상 코어(`crying_obsidian`).
   - **사신 출몰지**: 원형 흑석 제단 + 기둥 4개(높이 6, 영혼랜턴) + 코어 + 십자 `soul_fire` + 뼈 블록 아치.
   - **사냥터 랜드마크**(테마별): 벚꽃나무·거대 버섯·수정 연못 / 이끼 큰 나무·호박밭·가시덤불 / 바위 고원·아카시아·적토 협곡 /
     선인장·**계단식 피라미드(15×15×7 + 금 블록)**·뼈 아치 / 설원 가문비·얼음 첨탑·얼어붙은 호수 / 묘비·영혼불·현무암 첨탑 /
     무너진 기둥·**고대 공장(굴뚝 2 + 화로·모루)**·폐광 입구 / 거대 정글 나무(2×2 원목 + 덩굴)·**심해 해역**(물 2칸 · 프리즈마린 · 등대)·거대 정글 군락.
   - **산개 장식**: 예약 원(마을·POI·앞서 심은 나무)과 길(선분 거리)을 피해 테마 나무·바위·꽃·호박 등을 결정적 난수로 ~70곳.
   - **외곽 추락 방지 담장**: 해안선 안쪽 96.8~99.8% 고리 2칸 높이 + 15°마다 기둥(4칸 + 등대).
   - **검증** (`verifyIsland`): 생성 중 기록한 체크포인트(포탈 로드스톤·마을 중심·보스 바닥·탑 꼭대기·정예/사신 코어·공장 굴뚝·심해 등대·외곽 담장·나무 줄기 등)를 `level.getBlock` 으로 다시 읽어 하나라도 다르면 실패.
   - 성공 시 `server.persistentData` 의 **`rrpg_island_built_<id> = '1'`** 저장. 실패하면 저장하지 않아 다음 요청에 다시 시도.
3. **비용**: 섬당 배치 약 11.2만~16.0만 블록 · 명령 167~197개(forceload 2 · fillbiome 79~95 · 공기 비우기 0 또는 90여 · setblock 표지 없음).
   QuickJS 목 기준 섬당 **0.30~0.43초**(실제 KubeJS Rhino 는 기존 시작 섬 17만 블록이 약 2초로 측정됨 → 섬당 1~2초대).
4. **부팅**: 대륙 스크립트의 `ServerEvents.loaded` 는 테마 섬을 짓지 않습니다. 시작 섬만 `RRPG_Server_v1.js` 의 분할 생성기(`ServerEvents.tick`, 5ms/800블록 예산)가 v4 완료 표식 `rrpg_built_v4` 를 향해 비동기로 만들고,
   생성 중에는 `srv.ensureIsland/ensureStarter` 가 `false` 를 돌려줘 포탈·지도 워프·길 안내가 완성 전 반쪽 섬으로 이동시키지 않습니다.
   구버전 `rrpg_built_v3`(반경 96)만 있던 서버는 첫 부팅 뒤 자동으로 v4 섬으로 바뀝니다.

## 보호 · 안전 · 구제

- **블록 보호**: `RRPG_Continent_Server_v1` 도 `BlockEvents.broken/placed` 와 `ExplosionEvent$Detonate` 를 등록해 RRPG 차원 전체에서 비-OP·비-크리에이티브의 파괴·설치·폭발을 막습니다.
  `RRPG_Server_v1` 도 같은 보호를 하므로 **이중 안전장치**이며, `srv.legacyProtect` 가 켜져 있으면 대륙 스크립트는 중복 안내를 띄우지 않습니다.
- **테마 섬 마을 안전지대**(반경 14): `srv.isInSafeZone` → 기존 PvP 차단·스폰 차단에 연결, 20틱마다 마을 안의 적대 몹을 제거(`sweepIslandVillage`).
- **몹 레벨**: `srv.mobLevelAt(x,z)` — 마을 안 0, 바깥은 섬 중심 거리 비례(안전지대 14.5 → 섬 반경 88%)로 `minLv..maxLv`.
  **2026-12-20 부터 `RRPG_Server_v1.js` 의 자체 레벨링(`EntityEvents.spawned` 훅)이 제거되어 이 다리는 사용되지 않습니다.**
  실제 몹 레벨링은 `Remnants: RPG Mobs` 담당 — `kubejs:rrpg` 밴드 1~60, 거리는 섬 중심 (0,0)에서의 거리(`blocks_per_level 128`)라
  바깥 대륙 섬일수록 거리 보정이 커집니다(`docs/rpg-mods.md` 7장 · `docs/rrpg.md`). 마을 안전지대 스폰 차단(`isInSafeZone`)은 그대로 동작합니다.
- 대륙 지도·마커 툴팁의 `Lv.11~20` 같은 **권장 레벨 표기는 섬 설계 구간 값**으로 남아 있습니다(Remnants 레벨과 별개).
- **공허 추락**(`y < 20`): `srv.rescueTarget(p)` 이 **해금된 섬 중 가장 가까운 마을**(없으면 시작 광장)을 돌려주고, `RRPG_Server_v1.rrpgRescueFromVoid` 가 그곳으로 이동시키며 `「마을 이름」으로 안전하게 귀환` 안내.
  `RRPG_Server_v1` 이 없는 환경에서는 대륙 스크립트 tick 이 직접 같은 구제를 합니다(`srv.legacyVoidRescue` 로 구분).
- **구역 안내**(10틱마다, 바뀔 때만): 테마 섬 안전지대 `🛡 [안전지대] 벚꽃 마을 · 벚꽃 숲 & 버섯골 (Lv.11~20)`, 바깥 `⚔ [벚꽃 숲 & 버섯골] (권장 Lv.11~20)`. 시작 섬은 광장 `(-180,150)` 기준 5종(안전지대 + 1~4구간, `docs/rrpg.md`).

## 통신 프로토콜

| 채널 | 방향 | 필드 |
|---|---|---|
| `rrpg:map_state` | 서버 → 클라 | `ver, open(0/1), msg, msgOk, dim, unlocked(CSV), built(CSV), px, py, pz, yaw, cur, nav(poiId), navX, navZ, navName` |
| `rrpg:map_act` | 클라 → 서버 | `act`: `open` · `refresh` · `warp`(+`island`) · `nav`(+`poi`) · `nav_stop` |

- **워프**: 해금된 마을만 허용. 미생성 섬이면 `ensureIsland` 후 `execute in kubejs:rrpg run tp <name> <village.x+0.5> 65 <village.z+0.5> 0 0` (테마 섬은 중심, 시작 섬은 `(-180,150) -> -179.5 65 150.5`).
  RRPG 밖에서 워프하면 기존 `/생활월드` 와 같은 `rrpg_return_pos` 에 복귀 좌표를 저장합니다.
- **길 안내**: 목표는 해금된 섬의 POI. `player.persistentData.rrpg_nav_target` = `poiId|x|z|이름`.
  - 시작: 상태 메시지 `🧭 [벚꽃 숲] 길 안내를 시작했어요. 화면의 위치 핑을 따라가세요.` + `rrpg:map_state`(`nav`, `navX`, `navZ`, `navName`).
  - 서버는 20틱마다 **도착 판정만** 합니다 — 반경 6블록(`NAV_DONE_R`) 안이면 자동 완료(도착 액션바 `🧭 [벚꽃 숲] 도착!` · 채팅 · 사운드 · 상태).
    (2026-12-20 형락님 요청 "지금처럼 서쪽 몇미터말고 핑찍히고 핑과 나의 거리 계산해서 몇미터" 로 **20틱 액션바 방향·거리 문구 제거** — 방향·거리는 클라 HUD 3D 위치 핑이 실시간으로 표시)
  - 워프·포탈 이동·해금 초기화 때 자동 해제되며, **다른 차원으로 나가면**(20틱 tick 에서 감지) 저장된 길 안내를 해제하고 상태(`nav` 빈 값)를 다시 보냅니다.
- **길 안내 3D 위치 핑 HUD** (`RRPG_NavPing_Client_v1.js` · `RenderGuiEvent$Post` · `mc.screen == null` 일 때만):
  - 조건: `st.nav.on` · `state.dim` 과 클라 실제 차원이 모두 `kubejs:rrpg` · `hideGui` 아님 · 도착 반경 6블록 밖.
  - 목적지 핑 좌표: `(navX, 68, navZ)` (지면 y=64·발 y=65 위 적정 높이 `PING_Y=68`).
  - 카메라: `mc.gameRenderer.getMainCamera()` 의 `getPosition()`(Vec3 `x()/y()/z()`) · `getYRot()` · `getXRot()`(3인칭 포함), 실패 시 `player.getEyePosition()`·`getYRot()`·`getXRot()` 대체.
    FOV 는 `mc.options.fov().get()`(OptionInstance<Integer> · 기본 70 · 20~130 밖이면 70).
  - **3D→2D 투영**: yaw 0=+Z(남)·90=-X(서), pitch 양수=아래 인 마인크래프트 카메라 기저(`forward/right/up`)를 만들어
    `ndcX = (right·d / forward·d) / (tan(fov/2)·aspect)`, `ndcY = (up·d / forward·d) / tan(fov/2)` → 화면 `(w/2 + ndcX·w/2, h/2 − ndcY·h/2)`.
  - **시야 안**(투영점이 안전 여백 `[좌우 28px · 상하 36px]` 안): 골드 다이아몬드 핀(어두운 외곽 + 금색 몸통 + 에메랄드 코어) + 금색 펄스 링(1400ms 주기) + 핀 위쪽 **반투명 다크 배지**(올리브 테두리 · 목적지 이름 · 에메랄드색 실시간 거리 `37m`).
  - **시야 밖**(화면 밖 또는 카메라 뒤): 중심→목표 방향(뒤쪽은 상대 방위 yaw 차이의 좌우 + 상대 고도)으로 가장자리 안전 여백에 **클램프**하고, 바깥을 향하는 **금색 화살표 포인터**(에메랄드 점) + 안쪽 배지(이름 · 실시간 거리).
  - **거리**: 매 프레임 플레이어 `(px, pz)` 와 핑 `(tx, tz)` 의 수평 거리 `sqrt(dx²+dz²)` → `Math.round` + `m` (예 `142m`).
  - **사라짐**: 길 안내 중지/도착 상태 수신(`nav` 빈 값) · 도착 반경 6블록 안(패킷 전에도 즉시 숨김) · 다른 차원 · 지도 등 Screen 열림 · F1(`hideGui`).

## 대륙 지도 UI (`RRPG_Map_Client_v1.js`)

- **열기**: `/대륙지도` · `/RRPG지도` 명령어로만 엽니다(키 단축키 없음).
  열려 있을 때 `ESC`·`✕` 로 닫습니다. `M`·`N`(PlasmoVoice 음소거)·인벤토리 지도 탭과 충돌하지 않습니다.
- **화면**(480×270 설계 좌표, 창 크기에 맞춰 비율 스케일): 바다 그라데이션 + 잔물결 →
  9섬 픽셀 실루엣(2px 셀 · 기본/어두움/밝음/해안/얕은 바다 테두리 5톤 · 같은 톤 가로 런 병합으로 fill 호출 절약;
  시작 섬은 반경 300 불규칙 해안선 + 부속 섬 8곳 = 2,355셀에 구간별 명암 — 1구간 밝음 → 4구간 어두움) →
  섬 이름 라벨 → 길 안내 점선 → 마커(사냥터·특수 → 포탈 → 마을 순) → 내 위치 핀 → 상단 바/탭/필터/줌/닫기 → 길 안내 패널 → 선택 패널 → 범례 → 툴팁 → 토스트.
- **상단**: `지도` / `길 안내` 탭 · `▼ 대륙 필터` 버튼(전체 대륙 → 시작의 섬 → 초원·숲 군도 → 사막·설원 고원 → 저주받은 땅 → 고대 왕국·밀림 순환, 고르면 해당 대륙에 맞춰 자동 확대·중심 이동) ·
  제목 `RRPG 대륙 지도` · `전체` / `-` / `+` / `✕`.
- **마커 아이콘**(9×9 픽셀 아이콘):

  | 종류 | 모양 |
  |---|---|
  | 잠긴 마을 | 어두운 집 + 금색 자물쇠 |
  | 해금된 마을 | 빛나는 집(금색 지붕 · 크림 벽) + 노란 후광 |
  | 사냥터 | 초록 십자 |
  | 보스 | 빨간 해골 |
  | 시련의 탑 | 보라 탑 |
  | 정예 거처 | 파랑 결정 |
  | 사신 출몰지 | 회색 낫 |
  | 포탈 | 보라 포탈 |
  | 내 위치 | 흰색 핀(`나`) |
  | 길 안내 목표 | 금색 깃발 + 점선 |

- **인게임 HUD**(지도 화면 밖): 위의 `RRPG_NavPing_Client_v1.js` 3D 위치 핑이 지도 UI 의 길 안내와 같은 `st.nav` 상태를 공유해 표시됩니다.

- **마커 조작**: 호버 → 툴팁(이름 · 종류 · 권장 레벨 · 해금 여부 · 설명 2줄) /
  클릭 → 선택 패널(이름 · 종류 · 레벨 + `[이동하기]`(마을 · 해금 시 활성) · `[길 안내]` · `[닫기]`) /
  **해금 마을 더블클릭(450ms 이내)** → 즉시 워프 후 화면 닫힘 / 잠긴 마을·지역은 버튼 비활성 + 토스트 안내.
- **길 안내 탭**: 진행 중이면 `목표: … · 방향 거리 · [중지]`, 아래에 해금된 지역의 POI 목록(11줄 · 휠 스크롤 · 클릭하면 바로 길 안내 시작).
- **줌/이동**: `+`/`-` 버튼 · 휠(0.17 → 1.05 px/block 8단계) · 빈 바다 드래그로 이동 · `전체` 로 초기화.
- 시작 섬은 섬 이름 라벨이 남쪽 부속 섬 아래(`labelY`)에 놓이고, 대륙 필터(시작의 섬)는 부속 섬까지 포함한 `mapBounds` 로 맞춥니다.
- **하단 범례 바**: `잠긴 마을 · 사냥터 · 보스 · 시련의 탑 · 정예 거처 · 사신 출몰지 · 포탈` + `휠: 확대/축소 · 드래그: 지도 이동 · 클릭: 선택 · 더블클릭: 마을 이동`.
- 화면이 열려 있는 동안 2.5초 이상 상태가 오래되면 `refresh` 를 자동 요청합니다.

## QA · 미리보기

- `python3 audit_qa/run_all.py` (KJ_PACK=work/Create_rrpg_continent/pack/kubejs) — **ALL PASS**
  (Rhino 파스 86파일 · 재선언 0 · 블록 스코프 0 · 규칙 린트 fatal 0 · 이벤트 0 unknown · 채널 0 불일치 · 로드 스모크 통과).
- `KJS_REPO=work/Create_navping/pack/kubejs python3 rrpg_continent_qa/run_qa.py` — 전용 QuickJS 하네스 **347항목 ALL PASS**:
  - 구문·재선언·스코프·린트 · 배치 블록 ID 레지스트리 대조
  - 공용 데이터(9섬·68 POI·마커 간격·실루엣 5톤·지형 함수·해금 CSV · 시작 섬 v4 반경 300/구석 마을/구간별 실루엣·투영)
  - 부팅 시 시작 섬(v4) 분할 생성(틱 예산 · 나뭇잎 persistent=true 전수) · 지도 워프 온디맨드 생성 · 8개 섬 전수 생성(지형/`fillbiome`/마을/포탈 제단/보스 투기장/시련 탑·정예 거처·사신 출몰지/사냥터 랜드마크/흙길/외곽 담장/공허 분리/재생성 결정성)
  - 보호(파괴·설치·폭발 · OP 허용) · 테마 섬 안전지대 · 몹 레벨 · 공허 구제(해금 섬 기준) · 구역 안내
  - 포탈 자동 해금(마을 중심·포탈 반경 4 · 6.5블록 밖 미해금) · 로드스톤/관문 우클릭 포탈 · OP 명령 · 지도 명령
  - 길 안내 시작 상태 메시지(위치 핑 안내) · 20틱 액션바 방향·거리 문구 없음 · 반경 6 도착 완료 · 다른 차원 이탈 자동 해제 · 중지 · 거부
  - 클라이언트: 렌더 · 탭 · 대륙 필터 6단계 · 줌 버튼/휠 · 드래그 · 호버 툴팁(해금/잠김) · 클릭 선택 · 더블클릭 워프 · 잠긴 마을 거부 · `[이동하기]` · `[길 안내]` · 길 안내 탭 목록/중지 · ESC/✕ 닫기 · 명령어 열기 · N 단축키 제거(핸들러 미등록·N 열기/닫기 불가) · heartbeat · 토스트 4초 만료
- `python3 rrpg_navping_qa/run_qa.py` — 3D 위치 핑 전용 QuickJS 하네스 **78항목 ALL PASS**:
  - 정적(esprima·재선언·블록 스코프·린트 fatal · 1.21.1 공식 API 이름 `javap` 검증 목록)
  - 거리/각도/카메라 기저 · 3D→2D 투영(정면·좌우·위·pitch·FOV 70/110·뒤쪽·도착 반경 6·기본 높이 68)
  - 가장자리 클램프(좌우 28 · 상하 36 · 대각·영벡터·작은 화면) · HUD 렌더(핀·펄스·배지·화살표·숨김 조건·3인칭·카메라 실패 대체) · 서버 연계
  - 미리보기 ops → `rrpg_navping_qa/preview_ping.py`
- `KJS_REPO=work/Create_navping/pack/kubejs python3 rrpg_qa/run_qa.py` — RRPG 606항목 **ALL PASS** (시작 섬 v4 분할 생성 · 나뭇잎 persistent · 연계 수정 후 회귀 없음).
- **미리보기 PNG**(실제 `RRPG_Map_Client_v1.js` 를 quickjs 목에서 렌더한 `GuiGraphics.fill/drawString` 기록을 1280×720 으로 다시 칠함):
  - `downloads/RRPG_대륙지도_미리보기.png` — 기본 화면(전체 대륙 · 시작/벚꽃 숲/호박숲 해금 · 시작 광장→벚꽃 숲 길 안내)
  - `downloads/RRPG_대륙지도_미리보기_호버.png` · `…_선택.png` · `…_길안내.png` · `…_대륙필터.png`
  - `downloads/RRPG_시작섬_예시_미리보기.png` — 시작 섬 v4 지형 탑뷰(구간 명암·도로·연못/개울·POI 표시) + 대륙 지도 표시 모습 합성(`work/rrpg_ref/make_preview.py`).
  - 생성기: `rrpg_continent_qa/preview.py` (run_qa.py 가 `last_ops.json` 을 남기면 언제든 다시 렌더 가능)
- **길 안내 3D 핑 미리보기**: `downloads/RRPG_길안내_핑_미리보기.png` — 실제 `RRPG_NavPing_Client_v1.js` 의 `RenderGuiEvent$Post` 렌더 기록을 인게임 스크린샷 스타일 장면 위에 합성(왼쪽: 시야 안 골드 핀·이름·`37m` 배지, 오른쪽: 시야 밖 가장자리 금색 화살표·배지). 생성기 `rrpg_navping_qa/preview_ping.py`.
