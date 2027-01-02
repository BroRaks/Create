# ⚔️ RRPG Lv.20 보스 「강철 기사 (Ferrous Wroughtnaut)」 — RRPG 보스 차원 연결 · 「강철 성채」 아레나

`Mowzie's Mobs 1.8.2` 의 `mowziesmobs:ferrous_wroughtnaut` 를 RRPG 보스 차원(`kubejs:rrpg_boss`)의 **Lv.20 보스**로 연결한다. (2026-12-30 신규 · `RpgBossKnight_Server_v1.js`)

형락님 요청: *"전에만들어둔 균사체 기사는 /rrpg보스 입장 균사체기사 로 명령어바꾸고 저 강철기사를 기사로해줘"*

## 구성 파일

| 파일 | 역할 |
|---|---|
| `server_scripts/RpgBossKnight_Server_v1.js` | 강철 성채 아레나 틱 분할 건설, 보스 소환·속성(난이도), 전투 상태·보스바, 승리 보상·복귀, 실패 정리, `global.RpgBossSpore.knight` 브리지 (`enterFromCommand` · `inArena` · `leaveFromCommand` · `cleanupAll`) |
| `server_scripts/RpgBossSpore_Server_v1.js` | `/rrpg보스` · `/RRPG보스` 명령 트리 — `입장 균사체기사`(기존 균사체 포자 군주로 리네임) · `입장 기사`(강철 기사 신규) · `나가기` 가 강철 기사 아레나일 때 `S.knight.leaveFromCommand` 로 복귀 |
| `client_scripts/RpgBossKnight_Client_v1.js` | 원작 Mowzie 보스바(이름 `강철 기사` / `강철의 기사` / `Ferrous Wroughtnaut`)를 `CustomizeGuiOverlayEvent$BossEventProgress` 에서 숨김 → 우리 보스바 `rrpg_knight:boss`(`강철 기사  Lv.20` · white · notched_10)만 표시 |
| `RpgBossPartyScale_Server_v1.js` | 수정 없이 그대로 — `rrpg_boss` 태그 보스(어댑터 없음 = 속성 모드)로 인원수 스케일 자동 적용 |
| `RpgBossSpore_Server_v1.js` · `RpgDragonBoss_Server_v1.js` 안내 문구 | `기사` → `균사체기사` 표기 정리 |

> 새 루트 명령어(`/강철기사` 등)는 만들지 않는다. 오직 `/rrpg보스` · `/RRPG보스` 트리의 `기사` / `균사체기사` 만 사용한다.

## 아레나 「강철 성채」 — `kubejs:rrpg_boss` (0, 64, 3200) · 전투 r=52 · 외곽 r=59.5

- 기존 아레나와 이격: 균사체 easy/normal/hard `(-800|0|+800, 64, 0)` r38 · 드래곤 `(0, 80, 1600)` r72 · 공허의 꽃 `(0, 64, -800)` r≈38.5. 강철 성채는 `(0, 64, 3200)` — 드래곤과 1,600 · 균사체와 3,200블록 이상 떨어져 절대 겹치지 않는다. forceload 반경 66.
- **바닥 (AY=64)** — 동심원 밴드: 중앙 문장 `chiseled_deepslate`(r<3) → `iron_block` 띠 → `deepslate_bricks` · `cobbled_deepslate` 교차 → `polished_deepslate` 링 → 철 블록 띠 → 외곽 `deepslate_bricks`(r 44.2~52) → 성벽 바닥 `cobbled_deepslate`(52~53.4). 방사형 `polished_deepslate` 문양 8줄(22.5°+45° 간격).
- **외곽** — 성벽 바깥 회랑(`cobbled_deepslate`, AY-1) → **용암 해자**(`lava`, AY-1 · r 54.6~57.6) + **철 격자**(`iron_bars`, AY) → 외곽 석조 테두리(`deepslate_bricks`/`cobbled_deepslate`). 중앙 위 공간(AY+1~AY+26)은 비워 두어 시야·전투 동선을 열었다.
- **성벽·배리어** — 낮은 석조 성벽 `deepslate_bricks`(AY+1~AY+2 · r 52.0~53.4) + 투명 `barrier` 링(AY+3~AY+26 · 360°). 낙사·이탈 차단, 지붕 없음.
- **장식(틱 예산 분배)** — 안쪽 기둥 12기(철 격자 4칸 + 랜턴), 외벽 기둥 12기(해자에서 솟는 철제 기둥 + 꼭대기 **용암 화로** `lava_cauldron`), 랜턴 기둥 12기, 성벽 장식 돌 24개, **화로** `blast_furnace` 4곳(각 3칸), 남쪽 입구 철제 아치(철 블록 빔 + **사슬** `chain` 2칸 + 걸이 **랜턴** `lantern[hanging=true]` 3기).
- **건설 안전** — 최초 입장 때만 `fill` 행 분할(틱당 8행 ≤ 약 200 fill/틱) + 장식 틱당 220 `setBlock` 예산 → 약 1초. 전역 `global.RRPGWorld.buildLock` 을 `acquire('rrpg_boss_knight')` 로 잡고(다른 섬 빌드와 동시 실행 방지 · `isPaused` 면 대기), 완료/해제 시 `release`. 완료 표식 `rrpg_knight_arena_v1` + `isArenaBuilt` 검사. FallingBlock을 만드는 블록(모래·자갈·콘크리트 가루 등) **0**.

## 입장 · 퇴장

- `/rrpg보스 입장 기사 [쉬움|보통|어려움]` (대소문자 무관 `/RRPG보스` · 인자 없으면 **쉬움**) — 아레나가 없으면 생성 후 남쪽 입장 지점 `(0.5, 65, 3240.5)` yaw 180 으로 이동, 아레나 정중앙 `(0.5, 65, 3200.5)` 에 강철 기사 1마리 소환(이미 있으면 중복 소환 금지). 입장 전 위치(`dim·x·y·z·yaw·pitch`) 저장.
- `/rrpg보스 입장 균사체기사 [쉬움|보통|어려움]` — 기존 균사체 포자 군주(`raks_mobs:spore_lord`) 아레나. 기존 `기사` 명령에서 이름만 바뀌었고 아레나·전투·드롭·나가기 로직은 그대로다.
- `/rrpg보스 나가기` — 강철 성채 안이면 입장했던 자리로 즉시 복귀(`S.knight.leaveFromCommand`) · 드래곤 → 공허의 꽃 → 강철 기사 → 균사체 순으로 분기. 강철 성채 안에 아무도 없으면 2초(40틱) 뒤 전투 자동 정리(`leave`) — 보스 discard · 보스바 제거.
- **「보스 던전」 입장 UI 편입 (2027-01-02 · 추가 4번)**: 「보스 던전」 UI(`BossDungeon_Client_v1.js` · 모노 다크 글래스)의 보스 선택 탭 **`강철 기사(knight)`** 으로 편입 — `rpg:boss_dungeon_act { act:'refresh', boss:'knight', diff }` → `RpgBossSpore_Server_v1.js` 가 `S.knight.buildUiState(server, p, diff)` 로 실제 서버 상태를 `rpg:boss_dungeon` 에 싣는다 (`boss:'knight'` · `bossName:'강철 기사'` · `bossSub:'강철 성채'` · `levelReq:20` · `fee:0` · `dailyLimit:0` · `stat1Label:'제한 시간'`/`10:00` · `footLeftLabel:'처치 골드'`/난이도별 `gold` · `rewards` = `DIFFS[diff].rewards` · `cooldownTotalMs:60000` · `limitSec:600`).
  - `{ act:'enter', boss:'knight', diff }` → **`S.knight.enterFromUi(server, p, diff)`** — OP 명령과 달리 **쿨타임을 0으로 되돌리지 않고** Lv.20 · 전투 락(다른 파티 전투 중이면 거부 · 같은 파티 합류 가능) · 재정비 쿨타임(`cooldownRemainMsNow`) · 차원(모험 차원 `kubejs:rrpg` 또는 강철 성채 내부)을 검사한 뒤 기존 `enterArrive`/`queuePendingEnter` 경로를 재사용한다. 성공 시 서버가 `{act:'close'}` 패킷 + UI_WATCH 해제. 새 보스·명령어·게임 규칙은 만들지 않았다.
  - 클라 UI: `hero_knight.png` · `입장 레벨 : 20`(부족 시 빨강) · 난이도 3탭 · 칩 `제한 시간 10:00`/`파티 인원 N인` · 아래 `내 레벨 Lv.N` · 보상 4종(호버 툴팁) · `상시 개방` · `처치 골드 N원` · `입장료 무료` · ⏳ 재정비 시 버튼 안 `재정비 중 · 42초` + 하단 2px 진행 바(기존 76e1534 그대로). `[파티 모집]`(1d5fe70)·`[기록]`(561f8c7)도 `knight` 키로 연동.
  - API 노출: `S.knight.enterFromUi` · `buildUiState` · `uiReasonOf` · `myLevelOf` · `isParticipant` · `cooldownRemainMsNow`.

## 보스 — `mowziesmobs:ferrous_wroughtnaut`

- 태그 `rrpg_boss` · `rrpg_boss_knight` · `persistentData`: `raks_rpg_mob_level=20`, `raks_rpg_mob_zone=0`, `raks_rpg_mob_kind='boss'`, `rrpg_knight_diff=<난이도>` · 이름 `강철 기사`(바닐라 이름표 숨김 · RpgLevel 이름표 `Lv.20 강철 기사` · 처치 시 RpgLevel 경험치 2,640 자동 지급).
- **원작 기믹 유지 (모드 소스 무변경)**:
  - 거대 도끼 내려찍기(전방 40° · 공격력 ×1.5 · 105틱 모션) — 도끼가 박힌 27~84틱 동안 `vulnerable` 이 열리고, 그때 **정면 220° 를 뺀 등 뒤 140° 에서만** 피해가 들어간다(원작 `hurt()` 판정 그대로).
  - 3연속 회전 베기(36~50틱 모션) · 발구르기(근접 6블록 · 200틱 쿨) · 활성화 후 추격.
  - 소환 NBT `active:1b, alwaysActive:1b` (+ 코드에서 `setActive`/`setAlwaysActive` 재확인) → 항상 활성이라 원작의 '비활성 시 체력 회복(0.3/tick)'이 발생하지 않는다(`LivingHealEvent` 차단 불필요).
  - 원작 무적/각도 판정은 건드리지 않고 **속성 base 값**만 덮어쓴다: `MAX_HEALTH`, `ATTACK_DAMAGE`, `ARMOR` 0 고정 · `ARMOR_TOUGHNESS` = RRPG 방어(난이도별 8/12/18 · 2027-01-01), `KNOCKBACK_RESISTANCE` 1.0, `FOLLOW_RANGE` 64.
- **효과음**: 합성음 없음 — Mowzie's Mobs 원본 사운드 이벤트(`mowziesmobs:wroughtnaut.shout1` 등)와 원작 모드의 자동 사운드만 사용.
- 아레나 내 `minecraft:experience_orb` 생성 차단(`EntityEvents.spawned`) · 아이템 드롭은 `RRPG_NoVanillaLoot` · `MowzieDropBlock` 이 이미 전 차원 차단.

| 난이도 | 보스바 | HP | ATK | 방어 | 골드 | 보상 (확률) |
|---|---|---|---|---|---|---|
| 쉬움 (기본) | `rrpg_knight:boss` (`강철 기사  Lv.20` · white) | 7,000 | 12 (내려찍기 18) | 8 (13.8%) | 5,000원 | 강화석 5~8 (100%) · 마력 결정 1 (35%) · 성공률 보석 20% · 파괴 방지석 5% |
| 보통 | 〃 | 12,000 | 18 (27) | 12 (19.4%) | 9,000원 | 강화석 8~12 (100%) · 마력 결정 1~2 (50%) · 성공률 보석 30% · 파괴 방지석 10% |
| 어려움 | 〃 | 19,000 | 26 (39) | 18 (26.5%) | 15,000원 | 강화석 12~16 (100%) · 마력 결정 2~3 (80%) · 성공률 보석 50% · 파괴 방지석 18% |

- **첫 처치 확정 보상**: 강화석 5 · 마력 결정 2 (서버 키 `rrpg_boss_knight_first_kill`). 승리자 전원에게 `RpgJob` 브리지로 보스 처치 플래그(`raks_boss_cleared_spore_lord` · 전직 8종 해금)를 기록한다.
- **인원수 스케일링**: `RpgBossPartyScale_Server_v1.js` 가 `rrpg_boss` 태그 + `kubejs:rrpg_boss` 를 자동 감지(어댑터 없음 = **속성 모드** — `MAX_HEALTH`/`ATTACK_DAMAGE` 에 `ADD_MULTIPLIED_BASE`, `ARMOR_TOUGHNESS` 에 `ADD_VALUE` · 2027-01-01). 1인 ×1.00 / 2인 ×1.65 HP·×1.12 ATK·+2 방어 / 3인 ×2.30·×1.24·+4 … 8인 ×5.55·×1.84·+14. 보스바 max·value 는 이 스크립트가 실제 최대 체력(`getMaxHealth`) 기준으로 매 10틱 동기화한다.
- **실패 정리**: 제한 시간 10분(초과 시 안내 후 입장 전 위치 복귀 · 보스 discard) · 전멸 · 전원 이탈 시 보스·보스바 정리, 종료 후 60초 재정비 쿨다운(OP 명령 입장은 쿨다운 무시). 승리 시 80틱(4초) 뒤 입장했던 자리로 복귀.

## ⚔️ C안(백금 황금 기사단) 1:1 정확한 피격 칸 바닥 장판 — `WroughtnautFxHook` (2026-12-30)

형락님 지시: *"강철기사 저거도 c안느낌으로해서 / 바로 메인"* · *"쓸모없는 테두리가 많아서 어디까지 때리는지 구분이안된다 / 보스가 때리는 정확한 칸만 바닥 장판 깔려야하는데"* · *"횡베기 같은건 장판이 아니지않아? / 그런 모션은 장판빼고"*

| 파일 | 역할 |
|---|---|
| `mods-src/raks_mobs/.../client/fx/WroughtnautFxHook.java` | 클라 훅 — 원작 애니메이션 상태만 읽어 `WroughtnautPatterns` → `RaksFx.knightFx` (태그 `rrpg_boss_knight` 개체만 · 생활 월드 자연 개체 0%) |
| `.../client/fx/WroughtnautPatterns.java` | 실측 패턴표 (순수 Java · JVM 단위 테스트) |
| `.../client/fx/ExactTileGrid.java` | 1블록=1셀 정확한 피격 칸 격자 (원·링·부채꼴·직선·사각·등 뒤 약점·발구르기 고리) — Cataclysm 8종 공용 |
| `.../mixin/WroughtnautFxHookMixin.java` | `@Mixin(targets = EntityWroughtnaut, remap = false)` · `tick()V` TAIL · `defaultRequire 0` (Mowzie 미설치 안전) |
| `RaksFx` (`SHAPE_KNIGHT_FX = 28`) · `RaksFxRenderer.drawKnightFx` | C안 팔레트 렌더 · 키잉 `wn:*` (TTL 240ms · 훅이 멈추면 자동 소멸) |
| `server_scripts/RpgBossKnight_Server_v1.js` | 커스텀 360° 차징 회전 패턴 (`SPIN` · `fireChargedSpin`) |

### 패턴 (원작 `mowziesmobs 1.8.2` 실측 그대로 · 바깥 장식 테두리 0 · 1블록=1셀)

| 패턴 | 원작 판정 | 바닥 장판 (C안) |
|---|---|---|
| 도끼 횡베기 1타 `ATTACK_ANIMATION` 50틱 | tick 27 · r 5.0 · arc 100° | **없음** (횡베기는 장판 아님 — 도끼 모션만) |
| 2연타 `ATTACK_TWICE_ANIMATION` 36틱 | tick 12 · r 4.7 · arc 100° | **없음** |
| 수직 내려찍기 `VERTICAL_ATTACK_ANIMATION` 105틱 | tick 27 · 전방 arc 40°(±20°) · r 5.0 · dmg×1.5 | tick 0~26 전방 부채꼴 피격 칸 예고(백금→황금→앰버 램프 · 10칸) · tick 27~32 같은 칸 착탄 섬광 · tick 27~84 **등 뒤 140°(`|rel| ≥ 110°`) · r 5.0 약점 칸**(31칸 · 에메랄드/시안) |
| 발 구르기 `STOMP_ATTACK_ANIMATION` 40틱 | tick 10/12/14/16 → `d = tick/2 − 2` = 3,4,5,6 고리 · 원 위 표본점 ±1.5 상자 | tick 0~9 고리 3·4·5·6 전체 위험대 예고(188칸) · tick 10 d=3(72칸) → 12 d=4(96) → 14 d=5(120) → 16 d=6(144) 실제 확산 고리만 · 각 고리 3틱 페이드 |
| 360° 회전 베기 `ATTACK_THRICE_ANIMATION` 59틱 (원작 콤보 3타 + 커스텀 차징 패턴 공용) | tick 24 · r 5.2 · 각도 검사 없음 = 360° | **없음** (2026-12-31 제거 — 바닥 원형 장판 대신 도끼 궤적 리본만 · tick 21~33) |

- **정확한 칸 규칙**: 블록 1셀 = 1블록. 각 셀 **중심 `(ix+0.5, iz+0.5)`** 이 원작 판정 공식(dist ≤ r · |angleDiff| ≤ 반각 · 등 뒤 |rel| ≥ 110° · 직선 proj/perp)에 들어가는 칸만 칠한다. 부채꼴 꼭짓점(보스가 선 중심 칸)은 거리 0 이라 포함, 안 맞는 칸은 완전 투명.
- **발 구르기 고리**: 원작이 원 위 표본점 ±1.5 AABB 로 판정하므로, 셀 중심 ±1.5 상자와 반지름 d 원의 교차(ExactTileGrid.ringHitsBox)로 정확히 계산한다.
- **C안 팔레트**: 예고 백금 `#FFF3D0`→황금 `#FFF8E8`→골드 `#FFE07A`→앰버 `#FFB14A`→잔불 `#FF7A2E` · 경계 백금/화이트 · 약점 에메랄드 `#4DFFB4` → 시안 `#7DF3FF` → 하이라이트 `#CFFBFF`.
- **그리기 (2026-12-31 같은 패턴 통짜 묶음)**: 1×1 셀 격자선/체커보드 제거 — `ExactTileGrid.mergeRects` 로 셀 합집합을 병합 사각형(겹침 0)으로 채우고 `boundaryRuns` 로 합집합 외곽 0.05블록 경계선만 그린다. 전용 모션 4종은 통짜 1장 전용 렌더:
  - **KN-1 강철 돌진 예고** 1×12 → `drawKnightRushTele` 통짜 회랑 1장(백금 프레임 + 시작→끝 차징 스윕 · 9 quads) · 착탄 1×1 → `drawKnightRectImpact` 6 quads.
  - **KN-2 도약 3×3** → `drawKnightRectTele` 통짜 사각 1장(중심→바깥 차징 · 18 quads) · 착탄 `drawKnightRectImpact` 9 quads.
  - **KN-3 2연속 회전 r5.2 · 원작 `ATTACK_THRICE`** → **바닥 원형 장판 0** (2026-12-31 형락님 선택: *"KN-3 + 원작 360° 회전 모두 바닥 장판 제거 (도끼 리본만)"*). `WroughtnautPatterns.evaluate(59)` · `evaluateMotion(96)` 이 원형 예고/착탄 Spec(`V_SPIN_*` · `V_CYCLONE_*`)을 더 이상 내보내지 않는다(변형 상수·`drawKnightCircle` 코드는 미사용으로 잔존). KN-3 는 약점 창(66~89틱)만 표시하고, 회전 궤적은 `WroughtnautTrail` 도끼 궤적 리본(`axeBladeRight/Left` · KN-3 tick 18~30 style 0 / 46~58 style 1 · 원작 `ATTACK_THRICE` tick 21~33 style 0)만 보여 준다.
  - 정면 부채꼴 · 등 뒤 약점(31칸) · 발구르기 고리 = 셀 합집합 병합 채움 + 외곽 경계선만. **KN-4 횡베기 = 바닥 장판 0 유지**(약점만).
  - 판정·틱·치수(`WroughtnautPatterns` · `ExactTileGrid.collect`)는 무변경 — QA `E1~E15` 12칸 · 9칸 실측 그대로 (원형 89칸은 `ExactTileGrid` 능력치로만 측정, KN-3 방출 Spec 은 0).
- **`rrpg_boss_knight` 태그 개체만**: RRPG 보스 차원 강철 성채 소환수에만 표시, 생활 월드 자연 Wroughtnaut·Mowzie 구조물은 원작 100% 그대로.

### 커스텀 패턴 — 차징 후 360° 회전 베기 (`SPIN` · `fireChargedSpin`)

- 원작 `ATTACK_THRICE_ANIMATION`(59틱 · **tick 24 판정 · r 5.2 · 360°**)을 `AnimationHandler.INSTANCE.sendAnimationMessage(boss, EntityWroughtnaut.ATTACK_THRICE_ANIMATION)` 로 단독 발동한다(원作 `-2π` 회전 모션·사운드 프로시저 재사용 — 합성음 0).
- 차징은 원작 모션의 **0~23틱 예비(24틱 = 1.2초)** 그대로다 — 원작 판정이 24틱에 들어오므로 계획서의 30틱은 실측 판정 틱 24 에 맞춰 24틱으로 확정했다. 모션 1·20·24틱의 원작 whoosh/grunt 사운드만 난다.
- **발동 조건**: 전투 중 · 전투 시작 4초(80틱) 유예 후 · 보스 유휴(`getAnimation() == NO_ANIMATION` — 원작 AI 와 같은 가드) · 대상 8블록 이내.
- **쿨타임**: 기본 12초(240틱) · 보스 체력 50% 이하 8초(160틱). (쉬움 기준 — 보통 ×0.85 · 어려움 ×0.72, 아래 「난이도별 패턴 발동 시간」 표)
- 원작 AI 의 콤보 3타(체력 60% 이하)로 같은 모션이 나와도 바닥 장판 없이 같은 도끼 궤적 리본(tick 21~33)만 뜬다(모션 기준 훅). 판정은 원작 그대로다.

## ⏱️ 난이도별 패턴 발동 시간 단축 (2026-12-31)

형락님 지시: *"보통이랑 어려움은 패턴 발동시간 조금씩 더빠르게해"* — `RpgBossKnight_Server_v1.js` 의 `PATTERN_TIME_SCALE` 로 **커스텀 패턴(SPIN · KN-1~4)의 쿨타임 · 전투 시작 유예 · 첫 발동 대기 · 유휴 틱당 발동 확률**만 난이도별로 단축한다.

- **쉬움 = ×1.00 (100% 현행 유지)** · **보통 = ×0.85 (−15%)** · **어려움 = ×0.72 (−28%)** · 최소 하한 `PATTERN_MIN_TICKS = 60틱`(3.0초)
- **무변경(1:1 싱크 보존)**: KN-1~4 모션 duration(72/84/96/58틱) · 판정 틱 · 키프레임/리본/장판(`WroughtnautPatterns` · `WroughtnautTrail` · `WroughtnautKeyframes`), SPIN 원작 `ATTACK_THRICE` 모션 24틱(1.2초) 판정.
- **원작 Mowzie's Mobs AI 자체 공격 틱은 무변경**(모드 소스 `raks_mobs`·`pack/mods` 미수정) — 단축 대상은 우리 커스텀 패턴의 발동 간격·전투 템포뿐이다.

| 항목 | 쉬움 (현행 유지) | 보통 Before → After | 어려움 Before → After |
|---|---|---|---|
| SPIN 쿨타임 (일반) | 240틱 (12.0초) | 240 → **204틱** (10.2초) | 240 → **173틱** (8.65초) |
| SPIN 쿨타임 (체력 50% 이하) | 160틱 (8.0초) | 160 → **136틱** (6.8초) | 160 → **115틱** (5.75초) |
| 전투 시작 유예 (SPIN·KN-1~4 · 첫 SPIN 대기) | 80틱 (4.0초) | 80 → **68틱** (3.4초) | 80 → **60틱** (3.0초 · 57.6 → 하한 클램프) |
| KN-1 강철 돌진 쿨 (일반 / 분노) | 미발동 | 200→**170** (8.5초) / 160→**136** (6.8초) | 160→**115** (5.75초) / 120→**86** (4.3초) |
| KN-2 도약 내려찍기 쿨 (일반 / 분노) | 미발동 | 미발동 | 280→**202** (10.1초) / 220→**158** (7.9초) |
| KN-3 2연속 회전 쿨 (일반 / 분노) | 미발동 | 미발동 | 320→**230** (11.5초) / 240→**173** (8.65초) |
| KN-4 2연 횡베기 쿨 (일반 / 분노) | 미발동 | 160→**136** (6.8초) / 160→**136** (6.8초) | 160→**115** (5.75초) / 160→**115** (5.75초) |
| 유휴 틱당 전용 모션 확률 | – (쉬움 0%) | 0.22 → **0.26** (평균 대기 4.5 → 3.8틱) | 0.22 → **0.30** (4.5 → 3.3틱) |
| KN-1~4 모션 duration · 판정 틱 | 무변경 | 무변경 (72/84/96/58틱) | 무변경 (72/84/96/58틱) |
| 원작 Mowzie AI 공격 틱 | 무변경 | 무변경 | 무변경 |

- 구현: `PATTERN_TIME_SCALE = { easy: 1.0, normal: 0.85, hard: 0.72 }` · `scalePatternTicks(diff, ticks)` 가 `Math.round(틱 × 배율)` 후 하한 60틱으로 클램프. 적용 지점 = `spinCooldownFor` · `fireChargedSpin` 유예 · `startFight.spinReady` · `motionCooldownOf` · `tryStartMotion` 유예 · `motionChanceOf`
- 검증: `boss_tempo_qa/verify.py` → **22/22 ALL PASS** (QuickJS 실행 — 위 Before→After 전 수치 + 쉬움 100% 보존 단정)

## 🎯 KN-2 도약 내려찍기 — 다인전 낙하 앵커 고정 (2027-01-01)

형락님 지시: **`18번` 강철 기사 `KN-2` 다인전 낙하 위치 고정 보강** — `KN-2`(도약 내려찍기 · `3×3=9칸` · 어려움 전용)가 다인전에서 타깃/앵커가 중간에 바뀌거나 어긋날 수 있던 미검증 한계를 없앤다.

- **단일 불변 앵커 잠금 (`RpgBossKnight_Server_v1.js`)**: `startKnightMotion('leap')` 발동 시작 순간 대상 플레이어 좌표를 `leapAnchorCell(tx, tz)` 로 1×1 셀 중심에 스냅하고 아레나 경계(`r − KN_LEAP_EDGE(1.0)` = 51)로 클램프해 `anchorX · anchorY · anchorZ`(셀 인덱스 `ix·iz` 포함)로 고정한다. `anchorY` 는 발동 순간 보스가 선 바닥 높이(= 도약 착지 높이).
- **3요소 모두 같은 잠금 앵커만 참조**:
  1. **예고 장판(통짜 3×3)** — 서버가 발동 순간 `WroughtnautBridge.anchor(boss, ax, ay, az)` → S2C 패킷 `raks_mobs:wroughtnaut_anchor` 로 아레나 전역(반경 128블록) 플레이어에게 앵커를 보내고, 클라 `WroughtnautFxHook` 이 그 앵커로 `V_LEAP_TELE` / `V_LEAP_IMPACT` 3×3 을 그린다(기존 '가장 가까운 플레이어' 추측 폐기 · 패킷 미수신 시에만 종전 추측 폴백).
  2. **보스 도약 목표** — 비행 보간(`t 22~37`) · 착지(`t 42`) 좌표가 전부 `anchorX/anchorY/anchorZ`.
  3. **착탄 판정(3×3)** — `t 42` 피격 칸 검사가 잠금 앵커에서 파생한 `ix±1 · iz±1` 셀과 넉백 기준점 `anchorX/anchorZ`.
- **불변성**: 시작 이후 `getTarget()` 을 다시 읽지 않는다. 도약 중 대상이 죽거나 로그아웃·이탈하거나 다른 플레이어가 어그로를 끌어도 장판·착탄 위치는 그대로이며, 착탄 시점에 그 3×3 안에 있는 모든 아레나 플레이어가 맞는다.
- **높이 고정 보강**: 종전에는 도약 중 보스가 하늘로 뜨면 예고 장판 높이가 보스 y 를 따라 올라갔으나, 이제 예고/착탄 장판은 잠금 앵커 높이(`anchorY`)만 사용한다.
- **무변경**: `KN-1`/`KN-3`/`KN-4`·원작 모션/판정·`481a66d` 난이도 시간 배율(`1.00/0.85/0.72`)·`58c524a` 360° 바닥 장판 제거·`f50734a` 통짜 병합은 100% 그대로. 모션 duration(84틱)·판정 틱(42)·3×3 9칸·사운드도 무변경.
- **파일**: `server_scripts/RpgBossKnight_Server_v1.js` · `mods-src/raks_mobs/.../network/WroughtnautAnchorPayload.java`(신규) · `compat/WroughtnautBridge.java`(`anchor` 추가) · `RaksMobs.java`(payload 등록) · `client/fx/WroughtnautFxHook.java`(앵커 수신·LEAP 앵커/높이 고정) · `pack/mods/raks_mobs-1.0.0.jar` 재빌드.

## QA

- `steel_cataclysm_apply_work/qa/run_qa.py` → **ALL PASS** — ExactTileUnitTest 93건(Java 실제 컴파일 클래스) · Java↔Python 독립 원작 공식 교차 검증 15케이스(셀 집합 완전 일치) · QuickJS 강철 기사 SPIN + 기존 191건 회귀 · ASM 믹신 검증 · jar 엔트리 누락 0.
- `python3 audit_qa/run_all.py` → **9/9 ALL PASS** (251파일 파스 · 재선언 0 · 블록 스코프 0 · 이벤트/ID/채널 · 로드 스모크 136+162파일).
- `knight_boss_work/qa/verify.py` QuickJS 파트 → **191 assert 실패 0** (명령 트리·아레나·스펙·보상·복귀 회귀).

## 남은 확인 (실서버)

- 인게임에서 `mowziesmobs:ferrous_wroughtnaut` 소환·속성 덮어쓰기(`active:1b, alwaysActive:1b`)와 원작 등 뒤 약점 판정, 원작 Mowzie 보스바 숨김(클라 스크립트 배포 후) 실전 확인은 아직 없다.
- `WroughtnautFxHookMixin` 이 실제 클라에서 적용되는지(클라 animationTick 과 서버 판정 틱의 1틱 차이·핑 지연 포함), C안 팔레트가 어두운 심층암 바닥 위에서 읽히는지 인게임 확인 필요.
- 커스텀 360° 패턴이 실전에서 원작 AI 공격과 자연스럽게 섞이는지(쿨 12초·8초 체감) 확인 필요.

## 보스 패턴 바닥 장판 3규칙 — 주황(주의 경고) → 빨강(곧 공격) (2027-01-02)

형락님 확정: "주황색은 주의경고 단계 · 빨강은 곧 공격 · 색이 점차 바뀌어야 한다 · 차징형은 안쪽부터 차오르면서 차있는 양에 따라 주황·빨강 · 바로 때리는 건 바로 빨강".
- `RaksFxRenderer` 공용 램프 `rampWarn(t)`: 0.0 `#FF9A2E`(주황) → 1.0 `#FF2420`(빨강) 연속 보간(중간 점프 0). `warnColor(f, t)` = 예고 ≤300ms(즉시 공격)면 `IMMEDIATE_RED #FF2A22` 고정.
- ① 즉시 공격(예고 0 또는 ≤300ms): 처음부터 빨강 — Cataclysm tick 2~5(100~250ms) · BL-B 꽃잎 칼날 260ms 비행.
- ② 즉발형: 전체 판정 영역이 한 번에 깔리고 시간 진행도에 따라 주황 → 빨강 — Cataclysm 8종 `exactTele`, 공허 원작 가시/파도 군집(`vbMergedTele`), 강철 기사 내려찍기·발구르기 예고(`V_SLAM_TELE`·`V_STOMP_TELE`).
- ③ 차징형: 전체 판정 테두리 먼저 + 안쪽→바깥 차오름 + 차오른 양(진행도)에 따라 주황 → 빨강 — 공허의 개화 `vbWipe`(6초) · VB-2 3×5 `vbRect` · VB-3 3×3 `vbRect` · 포자탄 15×15 `vbSpore` · BL-B `vbLine` · KN-1 돌진 `V_RUSH_TELE` · KN-2 도약 `V_LEAP_TELE` · 사각 타일 `SHAPE_SQUARE`(드래곤·포자) · 원형/링/부채꼴/직선 레거시. `drawSquareTile` 의 조여드는 게이지(S→0.1S)는 안쪽→바깥 차오름으로 교체.
- 보존: 착탄 섬광(impact) 색 · 안전 구역(청록) · 약점 표시(에메랄드/시안) · 통짜 1장 묶음(`f50734a`) · KN-3/KN-4·원작 360° 바닥 장판 제거(`58c524a`) · 판정·수치·모션·타이밍 100% 무변경(렌더 색/채움만).
- 파일: `mods-src/raks_mobs/.../client/fx/RaksFxRenderer.java` · `pack/mods/raks_mobs-1.0.0.jar` 재빌드(변경 클래스 1개). KubeJS 서버/클라 스크립트 무변경.
- 검증: `boss_telegraph_3rules_qa/verify.py` → ALL PASS (JVM 실측 70/70 · 기존 MergedProbe 36/36 회귀 · `audit_qa/run_all.py` 9/9) · 프리뷰 `downloads/boss_telegraph_3rules_preview.png`.
