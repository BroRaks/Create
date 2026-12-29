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

## 보스 — `mowziesmobs:ferrous_wroughtnaut`

- 태그 `rrpg_boss` · `rrpg_boss_knight` · `persistentData`: `raks_rpg_mob_level=20`, `raks_rpg_mob_zone=0`, `raks_rpg_mob_kind='boss'`, `rrpg_knight_diff=<난이도>` · 이름 `강철 기사`(바닐라 이름표 숨김 · RpgLevel 이름표 `Lv.20 강철 기사` · 처치 시 RpgLevel 경험치 2,640 자동 지급).
- **원작 기믹 유지 (모드 소스 무변경)**:
  - 거대 도끼 내려찍기(전방 40° · 공격력 ×1.5 · 105틱 모션) — 도끼가 박힌 27~84틱 동안 `vulnerable` 이 열리고, 그때 **정면 220° 를 뺀 등 뒤 140° 에서만** 피해가 들어간다(원작 `hurt()` 판정 그대로).
  - 3연속 회전 베기(36~50틱 모션) · 발구르기(근접 6블록 · 200틱 쿨) · 활성화 후 추격.
  - 소환 NBT `active:1b, alwaysActive:1b` (+ 코드에서 `setActive`/`setAlwaysActive` 재확인) → 항상 활성이라 원작의 '비활성 시 체력 회복(0.3/tick)'이 발생하지 않는다(`LivingHealEvent` 차단 불필요).
  - 원작 무적/각도 판정은 건드리지 않고 **속성 base 값**만 덮어쓴다: `MAX_HEALTH`, `ATTACK_DAMAGE`, `ARMOR`, `KNOCKBACK_RESISTANCE` 1.0, `FOLLOW_RANGE` 64.
- **효과음**: 합성음 없음 — Mowzie's Mobs 원본 사운드 이벤트(`mowziesmobs:wroughtnaut.shout1` 등)와 원작 모드의 자동 사운드만 사용.
- 아레나 내 `minecraft:experience_orb` 생성 차단(`EntityEvents.spawned`) · 아이템 드롭은 `RRPG_NoVanillaLoot` · `MowzieDropBlock` 이 이미 전 차원 차단.

| 난이도 | 보스바 | HP | ATK | 방어 | 골드 | 보상 (확률) |
|---|---|---|---|---|---|---|
| 쉬움 (기본) | `rrpg_knight:boss` (`강철 기사  Lv.20` · white) | 7,000 | 12 (내려찍기 18) | 4 | 5,000원 | 강화석 5~8 (100%) · 마력 결정 1 (35%) · 성공률 보석 20% · 파괴 방지석 5% |
| 보통 | 〃 | 12,000 | 18 (27) | 6 | 9,000원 | 강화석 8~12 (100%) · 마력 결정 1~2 (50%) · 성공률 보석 30% · 파괴 방지석 10% |
| 어려움 | 〃 | 19,000 | 26 (39) | 8 | 15,000원 | 강화석 12~16 (100%) · 마력 결정 2~3 (80%) · 성공률 보석 50% · 파괴 방지석 18% |

- **첫 처치 확정 보상**: 강화석 5 · 마력 결정 2 (서버 키 `rrpg_boss_knight_first_kill`). 승리자 전원에게 `RpgJob` 브리지로 보스 처치 플래그(`raks_boss_cleared_spore_lord` · 전직 8종 해금)를 기록한다.
- **인원수 스케일링**: `RpgBossPartyScale_Server_v1.js` 가 `rrpg_boss` 태그 + `kubejs:rrpg_boss` 를 자동 감지(어댑터 없음 = **속성 모드** — `MAX_HEALTH`/`ATTACK_DAMAGE` 에 `ADD_MULTIPLIED_BASE`, `ARMOR` 에 `ADD_VALUE`). 1인 ×1.00 / 2인 ×1.65 HP·×1.12 ATK·+1.5 방어 / 3인 ×2.30·×1.24·+3.0 … 8인 ×5.55·×1.84·+10.5. 보스바 max·value 는 이 스크립트가 실제 최대 체력(`getMaxHealth`) 기준으로 매 10틱 동기화한다.
- **실패 정리**: 제한 시간 10분(초과 시 안내 후 입장 전 위치 복귀 · 보스 discard) · 전멸 · 전원 이탈 시 보스·보스바 정리, 종료 후 60초 재정비 쿨다운(OP 명령 입장은 쿨다운 무시). 승리 시 80틱(4초) 뒤 입장했던 자리로 복귀.

## QA

- `python3 audit_qa/run_all.py` → **9/9 ALL PASS** (249파일 파스 · 재선언 0 · 블록 스코프 0 · 이벤트/ID/채널 · 로드 스모크 135+161파일).
- `knight_boss_work/qa/verify.py` → **ALL PASS (251 checks)** — 정적 + QuickJS(명령 트리 `균사체기사`/`기사`/`드래곤`/`식물`/`나가기`, `raks_mobs:spore_lord` ↔ `mowziesmobs:ferrous_wroughtnaut` 라우팅, 아레나 틱 분할·블록 구성·FallingBlock 0, 3단계 스펙, 인원수 스케일, 승리 보상·복귀, 이탈 정리, experience_orb 차단).

## 남은 확인 (실서버)

- 인게임에서 `mowziesmobs:ferrous_wroughtnaut` 소환·속성 덮어쓰기(`active:1b, alwaysActive:1b`)와 원작 등 뒤 약점 판정, 원작 Mowzie 보스바 숨김(클라 스크립트 배포 후) 실전 확인은 아직 없다.
