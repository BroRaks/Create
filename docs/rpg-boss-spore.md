# 🍄 RRPG 4구역 늪지 보스 — 「균사체 포자 군주」 (1.5.36)

NeoForge 1.21.1 / KubeJS 2101.7.2 · EMF 3.3.16 / ETF 7.2.9 기준.

## 파일

| 파일 | 역할 |
|---|---|
| `kubejs/startup_scripts/RpgBossSpore_Shared_v1.js` | 보스 스펙 · 패턴 상수 · 보상 표 · 보상 아이템 4종 등록 |
| `kubejs/server_scripts/RpgBossSpore_Server_v1.js` | 아레나 자동 생성 · 텔포진 입장 · 보스 소환 · 6패턴 · 보상 · 리셋 · OP 명령 |
| `kubejs/client_scripts/RpgBossSpore_Client_v1.js` | 페이즈/경고/승리·전멸 배너 · 가장자리 비네트 · 카메라 흔들림 |
| `kubejs/assets/minecraft/emf/cem/iron_golem2.jem` | 보스 전용 3D 모델 (박스 140개 · 수식 애니메이션 16개) |
| `kubejs/assets/minecraft/emf/cem/iron_golem.properties` | `models.1=2` · `name.1=균사체 포자 군주` 이름 규칙 |
| `kubejs/assets/kubejs/textures/entity/rrpg/spore_lord.png` | 512×512 모델 텍스처 |
| `kubejs/assets/kubejs/{models,textures}/item/…` | `spore_core` · `mycelia_halberd` · `ring_spore_lord` · `necklace_mycelia` |

## EMF 이름 규칙 모델

- `iron_golem.jem`(변형 1)은 두지 않는다 → 일반 iron_golem 은 바닐라 모델 그대로.
- `iron_golem.properties` 의 `models.1=2` + `name.1=균사체 포자 군주` 가 맞는 iron_golem 에서만 `iron_golem2.jem` 선택.
- 보스 `CustomName` 은 접두사 없는 정확히 `균사체 포자 군주` (Lv.20 접두사는 RpgLevel 클라 이름표가 따로 그린다).
- `.jem` 루트 `animations` — 호흡(`body.ty`/`head.ty`), 촉수 살랑거림(`head.rz`/`ry`·팔 `rz`),
  걷기 스윙(`*_leg.rx`·팔 `rx`), 공격 휘두르기(`right_arm.rx` · `swing_progress`), 피격 흔들림(`hurt_time`).

## 아레나 · 입장

- 늪지 보스 텔포진 `(500, 38)` 반경 4.5 안에 **0.5초(10틱) 서 있거나 우클릭** → 파티원(16블록 안 · RRPG)과
  외해 아레나 **「균사체 심장부」 `(1600, 40)` y=64 · 반경 24(지름 49)** 로 입장(처음 입장 시 자동 생성 · forceload r28).
- 바닥 mycelium · 중앙 균사 심장(shroomlight) · 외곽 테두리(반경 19~22)에 거대 버섯 8그루 · 남쪽 퇴장 포탈 `(0, +20)`(밟거나 우클릭 → 텔포진 복귀).
- **낙사 방지 벽**: 원주 360° 빈틈 없이 아랫단 `AY+1` 에 `mud_bricks`/`deepslate_tiles` 석재 테두리(+바깥 2칸 커브),
  윗단 `AY+2 ~ AY+6` 에 `minecraft:barrier` 투명 벽. 하늘·바다 시야는 트인 채로 넉백·회피로도 밖으로 떨어지지 않는다.
- 아레나 버전 키 `rrpg_boss_spore_arena_v2` — 구 v1(반경 14) 아레나가 있으면 다음 입장·재시작(`ServerEvents.loaded`) 때 자동 재생성·확장.

## 보스 스펙

- `minecraft:iron_golem` · 태그 `rrpg_boss` · `rrpg_boss_spore`
- persistentData `raks_rpg_mob_level=20` · `raks_rpg_mob_zone=4` · `raks_rpg_mob_kind='boss'`
- **가상 체력 풀**: 바닐라 `generic.max_health` 속성 상한이 1024.0 이라 실제 엔티티 최대 체력은 **1024**(`realHp`)로 두고,
  진짜 체력 **16,000** 은 `persistentData` 의 `raks_boss_hp` / `raks_boss_max_hp` 로 관리한다.
  피해는 `EntityEvents.afterHurt` 최종 피해량만큼 `bossHp` 에서 차감하고 실제 HP 는 비율(`bossHp/bossMaxHp × 1024`)로 동기화.
  실제 HP 는 먼저 0 이 되지 않으며(매 타격 전 최대치 보충·1024 이상 한 방은 초과분 환산), `bossHp <= 0` 이면 다음 틱 확정 처치.
  상단 보스바·이름표(`rpg:mobs` 의 `id:level:hp:max`)·상태 명령·RpgBossMeter 모두 `bossHp/bossMaxHp` 우선(16,000/16,000).
  2페이즈 진입은 가상 `bossHp <= 8,000` 에서만.
- CustomName `'균사체 포자 군주'` 유지(EMF `name.1` 매칭) + **`CustomNameVisible:0b` / `setCustomNameVisible(false)`** 로 바닐라 흰 이름표 중복 제거.
  RpgLevel 이 RRPG 몹 전체에 `setCustomNameVisible(false)` 를 주기적으로 보장한다(CustomName 은 지우지 않음).
- 방어 4 · 넉백 저항 0.8 · 철 주괴 회복(상호작용) 차단 · 블록 파괴 0
- RpgLevel: `rrpg_boss` 는 레벨 대상(이름표·처치 경험치)이되 체력 배수를 덧붙이지 않는다(고유 HP 유지).
  처치 경험치 = 보스 ×20 → Lv.20 기준 2,640 (파티 50% 공유). RpgBossMeter 딜 미터 자동 연동.

## 패턴

- **모든 패턴 기준점 = 보스 실시간 위치(`boss.x/z/y`)·바라보는 방향(yaw)** — 아레나 중앙 고정 아님.
- **1페이즈(100→50%)** — 포자 내려찍기(예고 1.2초 · 대상 위치 원형 r4.0 · 9 피해 · 쿨 7초) ·
  균사 뿌리 휩쓸기(예고 1.0초 · 보스 위치 전방 120° r7.0 · 7 피해 + 둔화 I 2초 · 쿨 9초) ·
  독포자 탄막(예고 0.8초 · 보스 가슴 높이 `boss.y+1.8` 에서 12발 × 3파 15° 회전 · 탄당 4 + 독 I 3초 · 쿨 11초)
- **2페이즈(50%→ 광폭화)** — 2초 무적 포효 + 진홍/네온 마젠타 파티클 전환 · 쿨 20% 단축(포자 소환 제외)
  · 포자 소환(보스 주변 ±3~4B · `minecraft:husk` 붉은 포자쟁이 ×2 + `minecraft:zombie` 늪지 좀비 ×1 · 동시 상한 3 · 쿨 760틱 38초 · 진입 후 첫 소환 200틱 유예)
  · 균사 지진(보스 위치 중심 도넛 3중 3.4~6.4 → 8.8~11.8 → 14.2~17.2 · 파당 8 + 둔화 I · 14초 · r24 밖 좌표는 클램프)
  · 광역 포자 폭발(예고 2.5초 · 전장 r24 · 청록 안전 구역 3곳 r3.0 · 링 13.5 · 14 + 독 II 5초 · 30초)
- **바닥 예고 장판 가시성** — 위험: 바닥 y+0.18~0.35 에 `DustParticleOptions(size 2.2~3.0)` + `flame`/`soul_fire_flame`/`dragon_breath`/`crit` 고밀도 링·내부 채움·외곽 수직 기둥(2~3틱마다).
  안전 구역: `end_rod` + `glow` + 밝은 청록 Dust 테두리와 대형 수직 기둥으로 멀리서도 구분.

## 보상 (참가자 각자)

- 확정: `kubejs:spore_core` 1~2 · `kubejs:enhance_stone` 8~12 · 보스 경험치 2,640(RpgLevel)
- 확률: `magic_crystal` 50%(1~2) · `luck_gem` 30% · `protect_stone` 10% ·
  `mycelia_halberd` 15% · `ring_spore_lord` 12% · `necklace_mycelia` 20%
- 첫 처치 확정(파티 전원): `mycelia_halberd` 1 + `spore_core` 2 (서버 persistentData `rrpg_boss_spore_first_kill`)
- 보상 아이템: 균사왕의 도끼창(전사 전용 전설 · 공 9.2 · 속 1.5 · Lv.15) ·
  포자군주의 인장(전설 반지 · 공 4 · 치명 4% · 쿨감 4%) · 균사핵 목걸이(희귀 목걸이 · 최대체력 24 · 마나재생 2/초)

## 종료 · 리셋

- 처치 → 4초 뒤 텔포진 복귀 · 전멸(전원 사망) → 모험가 마을 부활 · 8분 초과 → 텔포진 복귀 · 전원 이탈 → 보스 재정비
- 어느 경우든 **60초 리셋**(재정비 중 텔포진 입장 차단 + 남은 시간 안내)

## OP 명령어

- `/RRPG보스 소환` — 아레나 생성 + 균사체 포자 군주 소환
- `/RRPG보스 입장` — 「균사체 심장부」로 이동(재사용 대기 무시)
- `/RRPG보스 정리` — 보스·소환수·보스바 제거 · 재사용 대기 초기화
- `/RRPG보스 상태` — 페이즈 · HP · 경과 시간 · 참가자 · 소환수 · 아레나 상태

## 관리자 레벨 조정 (`RpgLevel_Server_v1.js`)

- `/RRPG레벨 설정 [플레이어] <레벨>` — 1~100 클램프 · 경험치 0 · 포인트 총량 초과 스탯 초기화 · 즉시 동기화
- `/RRPG레벨 추가 [플레이어] <증감>` — 음수 허용 · 1~100 클램프 · 만렙/초과 경험치 정리
- `/RRPG레벨 확인 [플레이어]` — 레벨 · 경험치 · 남은 스탯 포인트 · 직업
- 대상 플레이어(닉네임)를 생략하면 자기 자신이 대상이다. OP(권한 레벨 2) 전용.

---

## 2026-12-24 — 보스 전용 차원 `kubejs:rrpg_boss` · r=38 아레나 · 「보스 던전」 입장 UI · 독자 3D 포탈/장판

### 차원 · 아레나
- `data/kubejs/dimension/rrpg_boss.json` · `dimension_type/rrpg_boss.json` · `worldgen/biome/rrpg_boss_swamp.json` 신설.
  보이드 평지(`flat`, `layers: []`) · 전용 바이옴(보라 안개 `#2A1440` · 고정 하늘 18000 · 강수 없음 · 자연 스폰 0 · 피처 없음) · `natural:false` · 침대/리스폰 앵커 무효.
- 아레나 위치를 `kubejs:rrpg` (1600,64,40) → **`kubejs:rrpg_boss` (0,64,0)** 으로 이동, 반경 **r=38 (지름 77)**.
  외곽 deepslate_tiles(~r39.8) · r26 표식 링 · r12 진홍 링 · r38 360° mud_bricks 아랫단 + `barrier` y+2~y+7.
  거대 버섯 10그루(r 35.5~36.4) · 장식 기둥 6개(r≥35.4) — 전부 최외곽 r≥35. 스폰 (0,64,9) · 입장 (0,64,24) · 퇴장 포탈 (0,64,31, r2.4).
  아레나 키 `rrpg_boss_spore_arena_v3`.
- `RRPG_MobSpawner_Server_v1.js`: 보스 차원도 자연 스폰 전면 차단 · 날씨 맑음 고정(`[DIM, BOSS_DIM]`).
- `RpgModSpawnBlock_Server_v1.js` · `RRPG_Server_v1.js`(`isRrpgDimension`) : 보스 차원도 RRPG 차원과 같은 보호(비크리에이티브 블록 설치/파괴 차단 · 폭발 보호).
- `Rpg*_Server_v1.js` 18개 파일의 `entityDimId()` 가 `kubejs:rrpg_boss` → `kubejs:rrpg` 로 정규화 → 기존 RPG 시스템(레벨·전투·스킬·인벤세이브 `RRPG_DeathKeep`·경험치 등)이 보스 차원에서도 그대로 동작.
  `RpgLevel_Server_v1.js` 이름표 동기화(`syncMobs`)는 두 차원을 함께 읽는다. `RpgFastBow_Client_v1.js` 는 `d.indexOf(DIM) >= 0`.

### 「보스 던전」 입장 UI (`client_scripts/BossDungeon_Client_v1.js`)
- 베이지 & 올리브 톤 440×250. 왼쪽 히어로(`hero_dreadknight.png` 762×504) + `균사체 공포 기사왕` / `입장 레벨 : 20` / `균사체 심장부` + 최소/권장 전투력 칩 · 내 전투력 · 난이도 탭 `보통`/`어려움`.
- 오른쪽 보상 패널(난이도별 8종 아이콘 · 확률 · 일일 사용/남은 횟수 · 인원) · 하단 바 `닫기` · `파티 찾기` · `소지금 | 입장료` · `입장하기`(`진행 중`/`합류하기`/`입장료 부족`/`레벨 부족`/`횟수 소진`/`재정비 중`).
  - 2026-12-24 글씨 대비: 하단 바 배경을 불투명한 따뜻한 베이지 `0xFFE2D8C0` 로, `소지금 · 입장료` 글씨는 더 진한 먹색 `inkStrong`(0xFF1A1610 · 대비 12.7:1), 입장료 부족은 진한 적색 `redDeep`(0xFF8A2A22 · 5.7:1)으로 조정.
- 늪지 보스 입구 포탈(500,38) 밟기 0.5초 · 우클릭 · `/RRPG보스` → UI 열림 → `입장하기` → 검증 → 입장료 차감 → `kubejs:rrpg_boss` 입장.
- 채널: 서버→클라 `rpg:boss_dungeon` · 클라→서버 `rpg:boss_dungeon_act` (`enter` / `refresh` / `close`).

### 난이도 · 입장료 · 락 · 타이머
- `보통` — HP 16,000 · 피해 ×1.0 · 입장료 31,000원 · 최소/권장 전투력 5,000/6,500.
- `어려움` — HP 28,000(×1.75) · 피해 ×1.35 · 입장료 45,000원 · 전투력 7,500/9,000 · 보상 수량 상향.
- 전투력 = 공격력×280 + 방어력×90 + 레벨×60 + 스탯 보너스 (`RpgGearStats` 스냅샷 · 없으면 레벨만).
  2026-12-24 2차(직업별 스탯): 스탯 보너스 = `RpgBossSpore.statPower(job, {str,vit,agi,luk}, level)` = 체력×5 + 공속×1000 + 치명×1000 + 치명 피해×500 + 쿨감×1000 + 캐스팅×500 + 최대 마나×1 + 마나 회복×10.
  스탯 공격 몫·방어 몫은 이미 공격력(모디파이어)·방어력(`RpgGearStats` 스냅샷에 스탯 방어 합산)에 들어 있다. `atkStat`/`defStat` 은 능력치 창의 '스탯 몫' 계산용.
  `powerOf(atk, def, level, statBonus)` 의 4번째 인자는 선택 — 능력치 창(`Menu_Client combatPowerOf`)도 같은 함수를 써서 두 화면 숫자가 항상 같다.
- 입장료는 입장하는 파티원 각자 `RaksWallet` 에서 차감. 일일 2회(KST 날짜 `rrpg_boss_daily_v1`).
- **1파티 독점 락** (`ROOM_LOCK`): 같은 보스는 한 파티(또는 솔로)만. 다른 파티 UI 는 `진행 중 (입장 불가) · 남은 시간 mm:ss` · 입장 버튼 비활성 · 차감 0. 같은 파티는 `lockMine=1` → `합류하기` 가능.
  해제: 승리 · 전멸 · 시간 초과 · 보스방 인원 0명 · 서버 재시작(loaded) · OP `/RRPG보스 정리`.
- 전투 중 상단 보스바 아래에 남은 시간 `mm:ss` (`clock` 패킷 · 60초 이하 적색 강조). 처치 · 퇴장 포탈 · 시간 종료 · `/RRPG보스 나가기` → 입장했던 바로 그 자리(우선순위 dim·x·y·z·yaw·pitch)로 복귀.

### 독자 포탈 · 3D 레이드 장판 (`mods-src/raks_mobs` · `RaksFx` / `RaksFxRenderer`)
- 텍스처 `assets/raks_mobs/textures/fx/`: `portal_vortex.png`(512) · `telegraph_circle.png`(512) · `telegraph_cone.png`(512) · `telegraph_ring.png`(256×64) · `telegraph_line.png`(256×64) · `impact_shockwave.png`(512). 바닐라 보라 포탈 미사용.
- 서버 `tele`/`impact` 패킷 → 클라 `RaksFx.teleCircle/teleRing/teleCone/teleLine/teleSafe/impactCircle/impactCone/impactRing` → `RenderLevelStageEvent.AFTER_PARTICLES` + `entityTranslucentEmissive` 로 렌더(바깥→안쪽으로 차오름 · 텍스트 예고 0글자).
- 포탈: 늪지 `boss_pad` (500.5,65,38.5) · 보스 차원 `boss_exit` (0.5,65,31.5) — 바닥 회전 마법진 + 수직 빌보드 코어.
- 패턴 배율(r38): 내려찍기 r5.0 · 휩쓸기 r10.5 120° · 탄막 14발×3파 · 지진 도넛 5.4~10.1 / 13.9~18.7 / 22.5~27.2 · 광역 폭발 안전 구역 3곳 r3.8 (링 21.4).

### 검증
- `boss_spore_qa/run_qa.py` (test.js · test_dungeon.js · client_test.js · client_test2.js) ALL PASS · `audit_qa/run_all.py` 9/9 PASS · 의존성 138 jar 필수 누락 0.
- 병렬 작업 보호 파일(`Tooltip_Client_v1.js` · `RpgGearStats*` · `DimensionInvSplit_Server_v1.js` · `MoneyCommand_Server_v1.js`) 미수정.
  `DimensionInvSplit_Server_v1.js` 는 `kubejs:rrpg_boss` 를 RRPG 프로필 차원으로 인식하도록(`isRrrpgProfileDim` 등) main 에서 합류 필요.
  `RpgGearStats*` 도 `entityDimId === 'kubejs:rrpg'` 판정에 `kubejs:rrpg_boss` 를 포함해야 한다.
