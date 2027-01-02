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
- 방어 **8 / 12 / 18** (RRPG `def/(def+50)` → 13.8% / 19.4% / 26.5% · `ARMOR_TOUGHNESS` 저장 · 바닐라 `ARMOR` 0 · 2027-01-01) + 레이드 **+2/인** · 넉백 저항 0.8 · 철 주괴 회복(상호작용) 차단 · 블록 파괴 0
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
- **2027-01-02 추가 4번 — 모노 다크 글래스 + 보스 3종 편입** (440×250 · `SCALE_COMPACT 0.78` · 기존 좌표·클릭 영역 그대로):
  - 디자인 = `RS-A` / `PF-C` / `AT-B v2` / `exchange_glass` **모노 다크 글래스** — 반투명 옵시디언 유리 9-slice(`win9 · card · inset · slot/slotHov · tabOn/tabOff/tabHov · bossOn/bossOff/bossHov · btnOn/btnOnHov/btnOff/btnGhost/btnGhostHov · chipGold/chipGoldHov · tipBg`) · 1px 하이라이트 보더 · 에메랄드(선택·입장) · 골드(재정비·기록·보상) · `rgb<4` 0픽셀 · 모든 blit 은 `rawBlit` 블렌드 가드 하나(enableBlend/defaultBlendFunc/setShaderColor → blit → finally 복원) · 텍스처 `assets/kubejs/textures/gui/boss_glass/` 25장(없으면 fill 폴백).
  - 헤더 **보스 선택 탭 3개**: `균사체 포자 군주(spore)` · `강철 기사(knight)` · `삼두 흑요석 드래곤(dragon)` (`B_TAB` x86 y5 w112 h16 gap4 · 활성 `bossOn` 에메랄드 + 짙은 잉크 `emeraldInk`). 탭 클릭 → `rpg:boss_dungeon_act { act:'refresh', boss, diff }` → 서버가 그 보스의 실제 상태를 `rpg:boss_dungeon` 으로 보낸다. 최초 기본 = `spore`. **공허의 꽃은 자체 입장 UI(`RpgBossVoidEntryUI_Client_v1.js`)만 글래스로 통일하고 이 탭에는 넣지 않는다.**
  - 보스별 히어로: `hero_spore.png`(균사체 포자 군주 = 구 `hero_dreadknight.png` 복사) · `hero_knight.png`(강철 기사) · `hero_dragon.png`(삼두 흑요석 드래곤) — 모두 762×504. 왼쪽 히어로 + 보스 이름 · 입장 레벨(`levelReq 0` 이면 `입장 레벨 : 제한 없음`) · 장소 + 난이도 탭(세로 3개 `쉬움/보통/어려움` · x208 y30 w56 h18 gap3).
  - 칩(`inset`): spore 는 기존 `최소/권장 전투력` + `내 전투력`, knight/dragon 은 서버가 보낸 `stat1Label/stat1Value/stat1Tone`(knight `제한 시간 10:00` · dragon `제한 시간 없음`) + `파티 인원 N인`, 아래 띠에 `내 레벨 Lv.N`(부족 시 빨강).
  - 오른쪽 보상 패널(`card`): 난이도 표찰(`chipGold`) + `일일 used/limit`(`dailyLimit>0`) 또는 `상시 개방` · 보상 아이콘 그리드(`slot`/`slotHov` · 호버 툴팁 `tipBg` z400) · 보상이 없는 dragon 은 실제 스탯 4줄(`info` `label~value|...` — 보스 체력·공격력·RRPG 방어·3두 포격) + `처치 보상 없음` · 아래줄 spore `남은 횟수 x/y` / 그 외 `footLeftLabel · footLeftValue`(knight `처치 골드 9,000원`) + `N인`.
  - `[파티 모집]`(B_BOARD x146 y174 w56 h14) · `[기록]`(B_REC x206 y174 w56 h14) — `chipGold/chipGoldHov` + `users`/`trophy` 아이콘. **3보스 모두 표시**하고 `st.boss` 를 그대로 `S.partyBoard.open(boss, diff)` · `S.record.open(boss, diff)` 에 넘긴다(`spore`/`knight`/`dragon` 키 모두 각 서버 `BOSSES` 에 존재).
  - 하단 바(`inset` 12,196,416,36): `닫기` · `파티 찾기`(ghost) · `소지금 N원 | 입장료 X원`(무료는 에메랄드 · 부족은 빨강) · `입장하기`(`btnOn`/`btnOnHov` 에메랄드 + `emeraldInk`, 비활성 `btnOff`) · 꼬리말(`FOOT.y 237` · 폭 넘치면 자동 축소).
- 늪지 보스 입구 포탈(500,38) 밟기 0.5초 · 우클릭 · `/RRPG보스` → UI 열림 → `입장하기` → 검증 → 입장료 차감 → `kubejs:rrpg_boss` 입장.
- 채널: 서버→클라 `rpg:boss_dungeon` · 클라→서버 `rpg:boss_dungeon_act` (`enter` / `refresh` / `close` — 모두 선택적 `boss` 키 동반).
- **서버 라우팅 (`RpgBossSpore_Server_v1.js` = UI 채널 호스트)**: `normBoss(boss)`(모르는 키·빈 값 → `spore`) · `buildUiState(server, p, diffId, bossKey)` 가 spore 는 기존 `buildUiStateIn` 그대로(`boss:'spore'`·`footer` 추가), `knight`/`dragon` 은 각 서버의 `buildUiState` 로 위임하고 `partySize`·`gold` 를 주입. `watchUi/requestOpenUi/tickUiWatch/broadcastUi` 가 본 보스(`boss`)를 기억해 1초 푸시·다시 열기에도 같은 보스 상태를 보낸다. `rpg:boss_dungeon_act` 의 `refresh` 는 `boss` 의 상태를, `enter` 는 `knight`/`dragon` 이면 해당 서버 `enterFromUi`(성공 시 close 패킷 + watch 해제) · `spore` 는 기존 `enterArena` 로 보낸다.
- ⏳ **재도전 쿨타임 버튼 내 카운트다운 (2027-01-01 · 추가 22번 → 버튼 안 통합)**: 서버 상태 `rpg:boss_dungeon` 에 난이도 슬롯별 남은 쿨타임 `cooldown`(초, 올림) · `cooldownMs`(남은 틱×50ms) · `cooldownTotalMs`(60,000) 를 싣는다.
  클라(`BossDungeon_Client_v1.js`)는 받은 시각에 `cooldownMs` 를 앵커해, 쿨타임 동안 비활성 입장 버튼(`[재정비 중]` · `B_ENTER` x330 y200 w96 h32) **안 자체**에 모래시계 아이콘 + `재정비 중 · 42초` / `재정비 중 · 1분 05초` 카운트다운(버튼 폭에 맞춰 자동 축소·중앙 정렬) + 하단 안쪽 2px 남은 비율 막대를 그린다. 버튼 위에 따로 떼어 놓은 배너 박스는 없다.
  쿨타임 동안은 입장 버튼을 비활성(회색)으로 잠그고, 히어로 아래 띠에도 `재정비 중 · 42초 뒤 다시 도전할 수 있습니다` 를 실시간 갱신. 0초가 되면 `refresh` 1회로 서버와 해제 시각을 맞춘다.
  서버는 보는 동안 1초마다 다시 보내 재앵커하고(재접속·창 닫고 다시 열기에는 서버 틱 기준 실제 남은 ms 가 그대로 간다), 로컬 카운트다운이 0초에 닿으면 클라가 `refresh` 1회를 보내 해제 시각을 서버와 맞춘다.
  같은 배너·문구가 공허의 꽃 입장 UI(`RpgBossVoidEntryUI_Client_v1.js` · `rpg:boss_void_ui`)에도 똑같이 적용된다. ⏳ 모래시계 아이콘은 밝은 골드 하이라이트(`goldHi #FFE4A5`) 8조각, 문구·하단 진행 바는 골드(`#F0C878`) · 트랙 `0x40FFFFFF`.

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

## 2026-12-24 (2차) — 보스 AI(가만히 서 있음) 근본 수정 · 정중앙 스폰 · 타격감/사운드 강화 · 난이도별 독립 슬롯 · 포탈 락

### ① 보스 AI — "보스가 가만히 서 있고 때리지도 않던" 원인과 수정 (`SporeLord.java`)
- **원인 (코드로 확인된 결함)**
  1. 바닐라 `MeleeAttackGoal` 의 1.21.1 공격 판정은 `Mob.isWithinMeleeAttackRange()` = **보스 히트박스 AABB 교차**다.
     보스 히트박스 3.5×5.8(반폭 1.75) → 플레이어가 보스 중심 약 **2.05블록 안**에 들어와야만 "범위 안" → 3~6블록 거리에서 싸우면 **평타가 영원히 발동하지 않는다**.
  2. `MeleeAttackGoal.canUse() = navigation.createPath(target, 0) != null || isWithinMeleeAttackRange(target)` → 경로 탐색이 막히면 Goal 자체가 시작되지 않아 제자리.
  3. 바닐라 `TargetGoal` 은 `mustSee`(LOS) · `TargetingConditions.forCombat()`(평화 난이도 · 무적 ability · 동맹)에 막히면 타겟을 비운다 → 제자리에 서 있는 동안 타겟이 계속 풀림.
- **수정**
  - `MeleeGoal extends Goal` 자체 구현: 타겟이 살아 있는 Player 면 무조건 추격. 추격은 **`MoveControl.setWantedPosition`** 직진(슬라임 방식 — 경로 탐색 없음 · 막히지 않음), 정지 거리 3.4 · 평타 사거리 **5.0**(실제 거리).
  - 평타 리듬: 사거리 진입 → **0.6초(12틱) 대검 전조**(`boss.swing` 사운드 + `attack` 모션, 제자리 방향 고정) → 타격 판정(사거리 5.0+1.8 여유 — 전조 중 거리를 벌리면 빗나감) → 후딜 24틱.
  - `ensureAggro()` — 5틱마다 타겟이 없거나 무효면 같은 차원의 생존·비관전·비크리에이티브·비무적 플레이어 중 최근접을 직접 `setTarget` (FOLLOW_RANGE 64). `canAttack(LivingEntity)` 오버라이드로 평화 난이도·무적 ability 의존 제거. 타겟은 Player 전용(소환수·다른 몹 절대 타겟 안 함).
  - `isWithinMeleeAttackRange(LivingEntity)` 를 실제 거리 판정으로 오버라이드, `MOVEMENT_SPEED` 0.26 · `ATTACK_DAMAGE` 30 · `STEP_HEIGHT` 1.5.
  - 평타 적중 시 `ModSounds.COMBAT_HIT_CRIT`(낮은 피치) 타격음 + `attack` 모션. 소환 NBT 에 `NoAI:0b` 명시.

### ② 아레나 v4 — 중앙 마그마/균사 심장 제거 · 보스 정중앙 스폰 · 난이도별 독립 아레나
- `ensureArena`: 중앙 3×3 mycelium 둔덕 + `shroomlight` 심핵 + `crimson_hyphae` 생성 코드 **삭제** → 정중앙까지 평평한 `crimson_nylium` 바닥. `isArenaBuilt` 는 중앙 AY+1/AY+2 및 인접 칸이 **air** 인지 검사.
- 아레나 키 `rrpg_boss_spore_arena_v3` → **`rrpg_boss_spore_arena_v4`** (어려움은 `..._v4_hard`). 구 v3 아레나는 `isArenaBuilt=false` → 서버 시작/입장 시 자동 재생성(구 심장 블록은 공기 정리 루프가 삭제).
- `ARENA.spawn = { dx: 0, dz: 0 }` → 보스는 정확히 **`(centerX + 0.5, AY + 1, centerZ + 0.5)`** 에 소환.
- **난이도별 독립 슬롯** — `보통` 아레나 `(0,64,0)` · `어려움` 아레나 `(+800,64,0)` (같은 `kubejs:rrpg_boss` 차원, 시야 32청크 안 겹침).
  서버는 `SLOTS.normal / SLOTS.hard` 를 두고 `bindSlot(key)` / `saveSlot()` / `withSlot(key, fn)` 로 전역 상태(`FIGHT`·`ROOM_LOCK`·`COOLDOWN_UNTIL`·`PENDING_SPAWN_AT`·`PENDING_FINISH`·`EXIT_VIS_LOCKED`·`AX/AZ/AY`·`BOSSBAR_ID`)를 슬롯 값으로 갈아 끼운다.
  두 난이도가 **각자 1파티씩 동시에 입장·전투·클리어·보상** — 락·쿨다운·보스바(`rrpg_spore:lord` / `rrpg_spore:lord_hard`)·보스 정리(`discardTaggedNear`)·add 정리 모두 슬롯 범위. 메인 틱은 두 슬롯을 차례로 틱하고 늪지 입구 포탈(`tickPad`)은 틱당 1번.
  클라 퇴장 포탈은 두 아레나에 각각 `boss_exit` / `boss_exit_hard` 로 등록.
- `choosePattern`·`startCast`·`progressCast` 는 `patOf(type)` 사용 → `S.PAT_HARD` 가 있으면 `hard` 전투에서 먼저 본다(현재 `null` = 보통과 동일, 추후 어려움 전용 패턴 자리).
- OP 명령: `/RRPG보스 소환 [어려움]` · `/RRPG보스 입장 [어려움]` · `/RRPG보스 상태`(슬롯별 요약) · `/RRPG보스 정리`(두 슬롯 전부).

### ③ UI 깜빡임 · 입구 포탈 무한 재오픈 수정
- `requestOpenUi` 가 UI_WATCH 에 남아 있는 **탭(난이도)을 유지**(예전: 항상 `normal` 로 덮어씀 → `어려움` 클릭 후 보통으로 되돌아가는 깜빡임).
- **입구 포탈 재진입 락** `PORTAL_LOCK[uuid]`: 창을 열어 준 순간/`close` 수신 시 잠금 → 포탈 반경+0.9 밖으로 완전히 이탈하고 **최소 1.5초** 유예가 지나야 해제 → 다시 밟으면 정상 오픈. 닫기/ESC 후 제자리에서 재오픈 0회.

### ④ 타격감 · 사운드 (`mods-src/raks_mobs` · `tools/generate_combat_sounds.py`)
- 사운드 9종 다층 레이어 재합성: 40~90Hz 서브베이스 펀치 + 중역 임팩트 + 비화성 금속 셋팅 클랭 + 노이즈 크런치 + 저역 럼블 테일 + `tanh` 소프트 클립 컴프레서. (mean −9.4 ~ −16.2 dB · 피크 −2~0 dB)
  `combat_parry` · `combat_guard` · `combat_unsheathe` · `combat_step` · `combat_dodge` 재합성 + **신규** `combat_hit` · `combat_hit_crit` · `boss_slam` · `boss_swing` (`sounds.json` 34종 · `ModSounds`: `COMBAT_HIT` · `COMBAT_HIT_CRIT` · `BOSS_SLAM` · `BOSS_SWING`).
- `RaksCombatSfx`: `hit` · `hitCrit` · `bossSlam` · `bossSwing` 추가.
- `RaksFx`: 미세 카메라 셰이크(`shake(powerDeg, ms)` · `bossImpact`) + `RaksFxRenderer` `ViewportEvent.ComputeCameraAngles` 에서 지수 감쇠 사인 오프셋(최대 1.2초 · 절대 마감 시각).
  `hitFlash(size ≥ 0.9)` = 실제 적중 → 히트스톱 30ms(크리 58ms) + 셰이크 0.24°(크리 0.45°) + 거리 감쇠 적중음(일반 `combat.hit` / 크리 `combat.hit_crit`).
- 보스 스크립트: 패턴 시작 `CAST_SOUND` → `boss.swing`(내려찍기·휩쓸기·지진) · 충격 순간 `boss.slam` + 셰이크 강화(slam 0.95/300ms · 지진 0.95/280ms · nova 1.25/360ms) · 보스 평타 적중(`bossHitFeedbackOnPlayer`) → 셰이크 0.65/230ms + `combat.hit_crit` 0.7피치 + 충격파 링.

## 2026-12-24 (3차) — 고대비 채워지는 바닥 예고 장판 + 2페이즈 「연속 포자 포격 (Volley Barrage)」

### ① 고대비 채워지는 바닥 장판 (`RaksFxRenderer.java`)
- 원형 · 도넛 · 부채꼴 · 직선 타일 전부를 **어두운 대비 밴드 + 고채도·고휘도 외곽 테두리 + 안쪽에서 바깥으로 차오르는 타이머 게이지 + 진행 선단의 밝은 링**으로 다시 그린다.
  - `drawCircleTile(...)`: 바탕(`y+0.10`) → 어두운 대비 밴드 `0x120812`(`y+0.12`) → 외곽 테두리(`y+0.14`, `accent`, t=0부터 항상 꽉 차게) → 차오르는 원판(`y+0.16`/`0.17`, 반경 `R × t`) → 선단 링 `0xFFF6E8`(`y+0.18`).
  - 도넛: 안팎 경계 테두리 + 안쪽 경계 → 바깥쪽 경계로 차오르는 밴드. 부채꼴: 외곽 호 테두리 + 두 변 라인 + 진행 반경만큼 커지는 부채꼴. 직선: 테두리 차선 + 시전자→끝으로 차오르는 구간.
  - **Y 오프셋 0.05~0.06 → 0.10~0.20** 으로 올려 바닥 블록과의 z-fighting 을 막는다. 충격파(`impact`)도 `y+0.10`.
  - 안전 구역(`SHAPE_SAFE`)도 청록 테두리 링 + 어두운 대비 밴드를 더해 멀리서도 구분되게 유지.
- 패턴별 색 구분 (`RpgBossSpore_Shared_v1.js` `TELE` · 서버 `teleStyle(type)`):
  - 일반/근접(내려찍기 · 휩쓸기 · 균사 지진 · 포자 소환 · 독포자 탄막) = **선명한 주황/빨강 `0xFF5A1E`** (강조 `0xFFC24A`)
  - 조준 포격 = **밝은 진홍 `0xF22D4E` + 황금 링 `0xFFE07A`** (렌더러가 이중 황금 링을 겹치고, 고정 순간 맥박)
  - 광역 포자 장판(광역 포자 폭발 · 연속 포격 광역) = **네온 보라/마젠타 `0xCC44FF`** (강조 `0xFF8AF0`)
  - 안전 구역 = 청록 `0x35F2E6` 유지
- 예고 없는 글씨 0% — 액션바 · 채팅 · `warn` 패킷 일절 없음 (장판 · 궤적 · 사운드만).

### ② 2페이즈 신규 패턴 「연속 포자 포격」 (`PAT.volley` · `PAT_HARD.volley`)
- `PRIORITY_P2 = ['nova', 'volley', 'quake', 'summon', 'slam', 'sweep', 'barrage']` — 광역 폭발 다음 우선순위. 광폭화 진입 직후 첫 선보임(`cd.volley = t + 95`).
- 샷 1발 = `launchTick`(등장) → `impactTick`(착탄). 착탄은 **그 샷의 바닥 타일 중심·반경(`shot.r`) 그대로** 피해 판정 — 타일 밖은 절대 안 맞는다.

| 항목 | 보통 (normal) | 어려움 (hard) |
|---|---|---|
| 총 발사 | **12발** (조준 5 + 광역 7) | **16발** (조준 7 + 광역 9) |
| 조준 예고 | **32틱 = 1.6초** (`aimTelegraph`) | **28틱 = 1.4초** |
| 광역 예고 | **30~38틱 = 1.5~1.9초** (`areaTelegraphMin~Max`) | **24~32틱 = 1.2~1.6초** |
| 착탄 전 위치 고정 | **14틱 = 0.7초 전** (`aimLockTicks`, 양 난이도 동일) | 동일 |
| 조준 발사 시차 | 4틱 (`aimDelayStep`) | 3틱 |
| 광역 발사 시차 | 3틱 (`areaDelayStep`) | 3틱 |
| 타일 반경 | 조준 3.2 · 광역 3.6 | 동일 |
| 피해 | 조준 12 · 광역 10 (+독 I 2초) | 동일 수치 × 어려움 1.35 배율 = 조준 16.2 · 광역 13.5 |
| 재사용 대기 | 440틱 × 0.9 = 396틱 | 380틱 × 0.9 = 342틱 |

- **조준 포격**: 발사 후 `lockTick`(= `impactTick - 14`)까지 대상 플레이어를 추적(타일 위치가 따라 움직임 · 2틱 간격 갱신 · 아레나 밖으로 타일이 넘치지 않게 클램프) → `lockTick` 에 마지막 위치로 고정 + `locked=1` 패킷(황금 링 맥박) + `BLOCK_NOTE_BLOCK_PLING`.
- **광역 포자 장판**: `areaDelayStep` 마다 시차 발사, 아레나 곳곳(r ≤ 38 − 반경 − 2) 랜덤 + 샷마다 `areaTelegraphMin~Max` 사이 착탄 시점이 다르다.
- **하늘 궤적**: 모든 샷에 `skyH 16` · 사선 가로 오프셋 `tilt 2.2~4.2` · 방향 `dirRad` — 렌더러(`SHAPE_VOLLEY_AIM=8` · `SHAPE_VOLLEY_AREA=9`)가 **하늘에서 타일 중심으로 떨어지는 점선 궤적(전체는 처음부터 희미하게, 구체가 지나간 구간은 밝게) + 낙하하는 발광 구체(코어 화이트 + 후광)** 를 바닥 장판과 함께 그린다.
- 클라 키잉: `RaksFx.teleVolleyAimKeyed(key,...)` — 같은 key 로 다시 부르면 위치만 갱신(진행도 유지), `RaksFx.lockVolley(key)` → 황금 링 맥박, `RaksFx.teleVolleyArea(...)`, `RaksFx.clearFx(key)`.
- 서버 파티클 폴백도 고대비 유지: 3틱마다 타일 테두리 Dust(size 2.6) 링 + flame/soul/crit + 진행도에 맞춘 하늘 낙하 구체(Dust + SOUL/CRIT).

### ③ 기존 패턴 장판 · 회피 타이밍 정리 (장판 밖은 절대 안 맞게)
- **휩쓸기**: 1.2블록 안이면 각도 무시하고 맞던 예외 제거 — 거리(`range`)·각도(`halfAngleDeg`)만으로 판정 = 부채꼴 타일과 정확히 일치.
- **균사 지진**: 도넛 경계 `±0.15` 여유 제거 → `d >= qinner && d <= qouter` 정확 판정.
- **광역 포자 폭발**: 타일 반경 `A.r - 1.0(37)` → **`A.r(38)`** — 아레나(반경 38) 전체가 타일 안. 안전 구역 밖 벽옆도 타일 안이면 피격.
- 내려찍기(반경 5.0) · 연속 포격(3.2/3.6) 은 처음부터 타일 = 히트박스.
- 보존: 보스 넉백 면역(SporeLord) · 정중앙 스폰 · 난이도별 독립 슬롯(0,0 / +800,0) · 파티원 스케일링 · 퇴장 포탈 클리어 후 개방 · 전직 해금 플래그(`raks_boss_cleared_spore_lord`).

### ④ 검증
- `boss_spore_qa`: `test_volley.js`(보통 12발·어려움 16발·예고 1.5~1.9s/1.2~1.6s·0.7초 전 고정·추적·타일 경계 ±0.05 정확 일치·하늘 궤적 패킷·색 구분·기존 패턴 경계 정확 일치) + `client_test_volley.js`(RaksFx 라우팅) 추가 — **ALL PASS (2060 checks)**.
- `audit_qa`: **9/9 ALL PASS** · `raks_mobs-1.0.0.jar` 리빌드 · 의존성 필수 누락 0건.

## 2026-12-24 (4차) — 3단계 난이도 「쉬움(easy) · 보통(normal) · 어려움(hard)」 (기본값 쉬움)

### 수치표 — 균사체 포자 군주 (명령: `/rrpg보스 입장 균사체기사`)

| 항목 | 쉬움 (easy) | 보통 (normal) | 어려움 (hard) |
|---|---|---|---|
| 아레나 슬롯 | **(-800, 64, 0)** | (0, 64, 0) | (+800, 64, 0) |
| 아레나 키 | `rrpg_boss_spore_arena_v4_easy` | `rrpg_boss_spore_arena_v4` | `rrpg_boss_spore_arena_v4_hard` |
| 보스바 ID | `rrpg_spore:lord_easy` | `rrpg_spore:lord` | `rrpg_spore:lord_hard` |
| 입장 레벨 | **Lv.15** | Lv.20 | Lv.20 |
| 입장료 | **0원 (무료)** | 31,000원 | 45,000원 |
| 가상 HP (1인) | **8,800 (×0.55)** | 16,000 (×1.00) | 28,000 (×1.75) |
| 피해 배율 | **×0.60** | ×1.00 | ×1.35 |
| 최소/권장 전투력 | **3,500 / 4,500** | 5,000 / 6,500 | 7,500 / 9,000 |
| 예고 장판 시간 | **×1.30 여유** — 내려찍기·휩쓸기·탄막·소환·지진 30→39틱 · 지진 파동 간격 30→39틱 · 광역 폭발 50→65틱 | 그대로 | 그대로 |
| 연속 포자 포격 | **7발(조준 3 + 광역 4)** · 조준 예고 42틱 · 광역 예고 39~49틱 · 쿨 460틱 | 12발(5 + 7) · 32틱 · 30~38틱 · 440틱 | 16발(7 + 9) · 28틱 · 24~32틱 · 380틱 |
| 보상 | 포자 코어 1 · 강화석 5~8 · 확률 하향 | 기존 | 수량 상향 |
| 경험치 | 1,980 | 2,640 | 3,960 |

- 2페이즈 진입 = **이번 전투의 최대 HP(난이도 × 파티 스케일)의 50%** — 쉬움 4,400 · 보통 8,000 · 어려움 14,000.
  (구 코드는 `B.hp × 0.5 = 8,000` 고정이라 쉬움 8,800 에서는 91%에 광폭화가 걸렸다 → `FIGHT.hpMax × B.phase2Ratio` 로 수정.)
- 쉬움 패턴 훅: `RpgBossSpore_Shared_v1.js` `PAT_EASY`(volley 7발) + `EASY_TELEGRAPH_MULT = 1.3`.
  서버 `patOf(type)` = hard → `PAT_HARD` · easy → `easyPat(type)`(PAT_EASY 또는 PAT 복사본의 telegraph·waveGap ×1.3) · 그 외 `PAT`.
- 파티 스케일링은 난이도와 그대로 곱해진다 (쉬움 2인 = 8,800 × 1.45 = 12,760 · 피해 10 × 0.60 × 1.10 = 6.6).
- 입장료 0원: 지갑 검사·차감을 건너뛴다 (`def.fee > 0` 가드) — "무료 입장" 안내.

### 입장 UI · 명령어
- 「보스 던전」 UI(`BossDungeon_Client_v1.js`) 난이도 탭이 **쉬움 · 보통 · 어려움 3버튼** (세로 3개: y 30 / 51 / 72 · w 56 · h 18 · gap 3 — 겹침 없음). 최초 탭 기본값 = **쉬움**.
- `diffList` 문자열: `easy~쉬움~0|normal~보통~31000|hard~어려움~45000`.
- `/rrpg보스 입장 균사체기사 [쉬움|보통|어려움]` — **인자 없으면 쉬움** (2026-12-30 리네임 — 구 `입장 기사`). `/rrpg보스 입장 [쉬움|보통|어려움]`(인자 없으면 쉬움) · `/rrpg보스 입장 기사 [쉬움|보통|어려움]`(강철 기사 `mowziesmobs:ferrous_wroughtnaut` · `docs/rrpg-boss-knight.md`) · `/rrpg보스 입장 드래곤 [쉬움|보통|어려움]`(인자 없으면 쉬움 · 드래곤 스크립트로 위임) · `/rrpg보스 입장 식물 [쉬움|보통|어려움]`(인자 없으면 쉬움 · 공허의 꽃 `RpgBossVoid` 스크립트로 위임 · `/보이드 입장` 과 같은 OP 입장 경로).
- `/rrpg보스 소환 [쉬움|어려움]` — 인자 없으면 보통(기존 유지).
- 슬롯 3개가 각자 1파티씩 동시에 입장·전투·클리어·보상 (easy/normal/hard 독립 락·쿨·보스바·아레나·퇴장 포탈 `boss_exit_easy` / `boss_exit` / `boss_exit_hard`).
- 검증: `boss_spore_qa` 서버 1304 · 클라 231 assert 통과 · `dragon_boss_qa` 384 checks ALL PASS · `audit_qa` 9/9 PASS.

## 보스 패턴 바닥 장판 3규칙 — 주황(주의 경고) → 빨강(곧 공격) (2027-01-02)

형락님 확정: "주황색은 주의경고 단계 · 빨강은 곧 공격 · 색이 점차 바뀌어야 한다 · 차징형은 안쪽부터 차오르면서 차있는 양에 따라 주황·빨강 · 바로 때리는 건 바로 빨강".
- `RaksFxRenderer` 공용 램프 `rampWarn(t)`: 0.0 `#FF9A2E`(주황) → 1.0 `#FF2420`(빨강) 연속 보간(중간 점프 0). `warnColor(f, t)` = 예고 ≤300ms(즉시 공격)면 `IMMEDIATE_RED #FF2A22` 고정.
- ① 즉시 공격(예고 0 또는 ≤300ms): 처음부터 빨강 — Cataclysm tick 2~5(100~250ms) · BL-B 꽃잎 칼날 260ms 비행.
- ② 즉발형: 전체 판정 영역이 한 번에 깔리고 시간 진행도에 따라 주황 → 빨강 — Cataclysm 8종 `exactTele`, 공허 원작 가시/파도 군집(`vbMergedTele`), 강철 기사 내려찍기·발구르기 예고(`V_SLAM_TELE`·`V_STOMP_TELE`).
- ③ 차징형: 전체 판정 테두리 먼저 + 안쪽→바깥 차오름 + 차오른 양(진행도)에 따라 주황 → 빨강 — 공허의 개화 `vbWipe`(6초) · VB-2 3×5 `vbRect` · VB-3 3×3 `vbRect` · 포자탄 15×15 `vbSpore` · BL-B `vbLine` · KN-1 돌진 `V_RUSH_TELE` · KN-2 도약 `V_LEAP_TELE` · 사각 타일 `SHAPE_SQUARE`(드래곤·포자) · 원형/링/부채꼴/직선 레거시. `drawSquareTile` 의 조여드는 게이지(S→0.1S)는 안쪽→바깥 차오름으로 교체.
- 보존: 착탄 섬광(impact) 색 · 안전 구역(청록) · 약점 표시(에메랄드/시안) · 통짜 1장 묶음(`f50734a`) · KN-3/KN-4·원작 360° 바닥 장판 제거(`58c524a`) · 판정·수치·모션·타이밍 100% 무변경(렌더 색/채움만).
- 파일: `mods-src/raks_mobs/.../client/fx/RaksFxRenderer.java` · `pack/mods/raks_mobs-1.0.0.jar` 재빌드(변경 클래스 1개). KubeJS 서버/클라 스크립트 무변경.
- 검증: `boss_telegraph_3rules_qa/verify.py` → ALL PASS (JVM 실측 70/70 · 기존 MergedProbe 36/36 회귀 · `audit_qa/run_all.py` 9/9) · 프리뷰 `downloads/boss_telegraph_3rules_preview.png`.
