# 🏰 RRPG 보스 — L_Enders Cataclysm 3.33 8종 전용 대형 아레나 + `/rrpg보스 입장` 연동 (2026-12-30)

`L_Enders_Cataclysm 3.33` 의 주요 보스 **8종**을 RRPG 보스 차원(`kubejs:rrpg_boss`)의 전용 대형 아레나(r=60~72)로 옮기고,
기존 `/rrpg보스` · `/RRPG보스` 명령 트리에 입장 분기를 연결했다. (릴리즈 태그·`PATCH_NOTES.txt` 변경 없음)

형락님 요청: *"L_Enders_cataclysm 에 있는 다른보스들도 다 보스 패턴화 시켜서 메인에만 넣어둬"* · *"/rrpg보스 입장 말레딕투스 난잉도"* ·
*"전용아레나 그거 활용해서 좀더 크게 ㄱㄱ"* · *"장판기나 그런건 다 우리꺼 패턴화"* · *"전부다 메인처리"* · *"릴리즈는 하지말고"*

## 구성 파일

| 파일 | 역할 |
|---|---|
| `server_scripts/RpgBossCataclysm_Server_v1.js` | 8종 보스 정의 · 전용 아레나 틱 분할 건설 · 소환·속성(난이도) · 전투·보스바(`rrpg_cataclysm:boss`) · 패턴 감지 → FX 패킷 · 승리 보상·복귀·정리 · `global.RpgBossSpore.cataclysm` 브리지 |
| `client_scripts/RpgBossCataclysm_Client_v1.js` | 원작 Cataclysm 보스바 8종 숨김(`CustomizeGuiOverlayEvent$BossEventProgress`) + `rrpg:boss_cataclysm_fx` 수신 · 다음 단계 `RaksFx` 1:1 타일 훅(`tele/impact/shake/phase`) |
| `server_scripts/RpgBossSpore_Server_v1.js` | `/rrpg보스` · `/RRPG보스` 명령 트리의 `입장` 아래 카타클리즘 8종 노드(+별칭 `몬스트로시티`)와 `나가기` 분기만 최소 수정 (`cataclysmBridge` · `catNode`) — 기존 `균사체기사`/`기사`/`드래곤`/`식물` 100% 보존 |
| `config/cataclysm-common.toml` | 8종 `ignore_mobgriefing = false`(블록 파괴 보호) · 원작 피해 상한(`damage_cap`·`dps_cap`·`range_cap`) 완화 · `nature_heal = 0` |
| `docs/rrpg-boss-cataclysm.md` | 이 문서 |

> 새 루트 명령(`/말레딕투스` 등)은 만들지 않는다. 오직 `/rrpg보스`(대소문자 무관 `/RRPG보스`) 트리의
> `/rrpg보스 입장 <말레딕투스|이그니스|스킬라|엔더가디언|하빈저|네더라이트몬스트로시티(=몬스트로시티)|고대유물|레비아탄> [쉬움|보통|어려움]`(인자 없으면 쉬움)과 `/rrpg보스 나가기` 만 쓴다.

## 8종 보스 · 아레나 · 난이도 스펙

`kubejs:rrpg_boss` · 바닥 `AY=64` · 8개 아레나 중심 간격 1,600블록 (기존 균사체 `(-800|0|800,0)` · 드래곤 `(0,80,1600)` · 공허의 꽃 `(0,64,-800)` · 강철 기사 `(0,64,3200)` 과 모두 1,500블록 이상 이격) · `forceload` 반경 `clearR`

| # | 명령 이름 | 보스 (mob id) | 좌표 | 전투 r | 외곽 r | 배리어 | 수조 | 공식 테마 (`.nbt` 모티브) |
|---|---|---|---|---|---|---|---|---|
| 1 | `말레딕투스` | 말레딕투스 `cataclysm:maledictus` | `(0, 64, 4800)` | 60 (지름 120) | 67 | AY+4~+34 | – | `frosted_prison` 서리 감옥 — 얼음(`packed_ice`·`blue_ice`)·심층암 벽돌·영혼 랜턴·영혼 모닥불 4기 |
| 2 | `이그니스` | 이그니스 `cataclysm:ignis` | `(0, 64, 6400)` | 60 | 67 | AY+4~+34 | – | `burning_arena` 불타는 투기장 — 흑요석·네더 벽돌·용암 해자+철 격자·용암 화로 기둥·마그마 문양 |
| 3 | `스킬라` | 스킬라 `cataclysm:scylla` | `(0, 64, 8000)` | 60 | 67 | AY+4~+34 | – | `acropolis` 아크로폴리스 — 석영 기둥 16기·프리즈마린·바다 랜턴·구리 장식·피뢰침 |
| 4 | `엔더가디언` | 엔더가디언 `cataclysm:ender_guardian` | `(0, 64, 9600)` | 60 | 67 | AY+4~+34 | – | `ruined_citadel` 무너진 성채 — 퍼퍼·엔드스톤 벽돌·흑요석 기둥·자수정 군집·엔드 막대 |
| 5 | `하빈저` | 하빈저 `cataclysm:the_harbinger` | `(0, 64, 11200)` | 64 (지름 128) | 71 | AY+5~+36 | – | `ancient_factory` 고대 공장 — 심층암 타일·철/구리 블록·점등 레드스톤 램프·기계 기둥·화로 |
| 6 | `네더라이트몬스트로시티` (별칭 `몬스트로시티`) | `cataclysm:netherite_monstrosity` | `(0, 64, 12800)` | 70 (지름 140) | 77 | AY+5~+36 | – | `soul_black_smith` 영혼의 대장간 — 현무암·블랙스톤·네더 벽돌·네더라이트 문장·용암 도랑·거대 모루 기둥 12기 |
| 7 | `고대유물` | 고대유물 `cataclysm:ancient_remnant` | `(0, 64, 14400)` | 72 (지름 144) | 79 | AY+4~+36 | – | `cursed_pyramid` 저주받은 피라미드 — 사암·금 장식·오벨리스크 4기·등불 기둥 (모래 계열은 전부 `sandstone` — FallingBlock 0) |
| 8 | `레비아탄` | 레비아탄 `cataclysm:the_leviathan` | `(0, 64, 16000)` | 72 | 79 | AY+9~+36 | **AY+1~+7 물 7칸** | `sunken_city` 침몰한 도시 — 프리즈마린·산호 블록·바다 랜턴·수중 아치 (물 밖 불멸 기믹 대응: 수조 + 입장 시 수중 호흡·야간 투시·돌고래의 우아함) |

### 난이도 밸런스 (`/rrpg보스 입장 <이름> [쉬움|보통|어려움]`, 기본 = 쉬움)

| 보스 | 쉬움 HP / ATK / 방어 / 골드 | 보통 HP / ATK / 방어 / 골드 | 어려움 HP / ATK / 방어 / 골드 |
|---|---|---|---|
| 말레딕투스 | 8,500 / 14 / 8 / 6,000원 | 14,500 / 21 / 11 / 11,000원 | 22,000 / 30 / 14 / 18,000원 |
| 이그니스 | 9,500 / 15 / 9 / 6,500원 | 16,000 / 22 / 12 / 12,000원 | 24,000 / 32 / 15 / 20,000원 |
| 스킬라 | 9,000 / 15 / 8 / 6,000원 | 15,500 / 22 / 11 / 11,500원 | 23,000 / 31 / 14 / 19,000원 |
| 엔더가디언 | 10,000 / 16 / 9 / 7,000원 | 17,000 / 23 / 12 / 12,500원 | 25,500 / 33 / 15 / 20,000원 |
| 하빈저 | 11,000 / 17 / 9 / 7,500원 | 18,500 / 24 / 12 / 13,000원 | 27,500 / 34 / 15 / 22,000원 |
| 네더라이트몬스트로시티 | 12,000 / 18 / 11 / 8,000원 | 20,000 / 26 / 14 / 14,000원 | 30,000 / 37 / 17 / 23,000원 |
| 고대유물 | 13,000 / 19 / 11 / 8,500원 | 22,000 / 27 / 14 / 15,000원 | 32,500 / 38 / 18 / 25,000원 |
| 레비아탄 | 14,000 / 20 / 12 / 9,000원 | 23,500 / 28 / 15 / 16,000원 | 35,000 / 40 / 18 / 26,000원 |

- **방어(2027-01-01 RRPG 개편)**: 난이도별 `armor` 를 `ARMOR_TOUGHNESS` 에 저장 + 바닐라 `ARMOR` 0 — 구 수치 ×1.5 반올림(5→8 · 6→9 · 7→11 · 8→12 · 9→14 · 10→15 · 11→17 · 12→18 — `def/(def+50)` 13.8~26.5% 경감).
- 기존 강철 기사(`7,000 / 12,000 / 19,000` · 골드 `5,000 / 9,000 / 15,000`) 이상급. tier 1~8(말레딕투스→레비아탄)로 갈수록 조금씩 상승.
- **보상** (파티 전원 각자, 난이도별 — `rew(tier, level)`): 강화석(100%, 쉬움 `5+t~8+2t` / 보통 `8+t~12+2t` / 어려움 `12+2t~16+3t`) · 마력 결정(확률 `26+4t`%~`60+5t`%) · 성공률 보석(확률 `12+3t`%~`36+4t`%) · 파괴 방지석(확률 `2+t`%~`12+2t`%) + 골드.
- **첫 처치 확정 보상** (`firstKillOf(tier)`): 강화석 `4+t`개 + 마력 결정 2개( tier≥5 는 3개) · 서버 키 `rrpg_boss_cataclysm_<key>_first_kill`.
- 승리자 전원에게 기존 Lv.20 보스(강철 기사)와 같은 `RpgJob` 보스 처치 플래그(`raks_boss_cleared_spore_lord` · 전직 8종 해금)를 기록한다.
- **인원수 스케일링**: `RpgBossPartyScale_Server_v1.js` 가 `rrpg_boss` 태그 + `kubejs:rrpg_boss` 차원을 자동 감지(어댑터 없음 = 속성 모드) — 2인 ×1.65 HP · ×1.12 ATK · +2 방어 … 8인 ×5.55 · ×1.84 · +14 (`ARMOR_TOUGHNESS` · 2027-01-01). 보스바 max·value 는 이 스크립트가 실제 최대 체력 기준으로 매 10틱 동기화.
- **실패 정리**: 제한 시간 10분 초과 → 안내 후 입장 전 위치 복귀 · 보스·소환물 정리 / 전멸(아레나 안 플레이어 사망 후 전원 이탈) → `wipe` 정리 / 전원 이탈 2초(40틱) → `leave` 정리 / 승리 → 80틱(4초) 뒤 입장했던 자리로 복귀 · 60초 재정비 쿨다운.
- 아레나 안 `minecraft:experience_orb` 생성 차단(`EntityEvents.spawned`) · 아이템 드롭은 기존 `RRPG_NoVanillaLoot` · `CataclysmDropBlock` 이 이미 전 차원 차단.

### 아레나 건설 안전 (`RpgBossKnight_Server_v1.js` 「강철 성채」 패턴 그대로)

- 최초 입장 때만 **틱당 예산 분할 건설**: 행(`fill`) 틱당 8행 + 장식(`setBlock`/`setblock`) 틱당 240블록. 전역 `global.RRPGWorld.buildLock` 을 `acquire('rrpg_boss_cataclysm')` 로 잡고(`isPaused`/`busy`면 대기) 완료·실패 시 `release`.
- 완료 표식 `rrpg_cl_arena_<key>_v1` + `isArenaBuilt(level, def)` 검사(중앙 바닥 · 물/공기 · 바닥 밴드 2점(7° 표본) · 외벽 · 배리어 아래/위 · 원 밖 모서리 공기). 표식이 없거나 아레나가 깨졌으면 다시 짓는다.
- `forceload add` 반경 `clearR`(75~87). 외곽은 낮은 석조 성벽 + 투명 `barrier` 링(위쪽 천장 없음, 34~36칸 높이).
- **FallingBlock 유발 블록 0** — 모래·자갈·콘크리트 가루·`falling_block` 미사용(고대유물은 `sandstone` 계열만).
- 레비아탄 아레나만 수조: 바닥 `AY=64` 위 `AY+1~AY+7` 물, 외벽 `AY+1~AY+8`, `barrier` `AY+9~+36`. 보스 출현 `AY+3`, 입장 지점 `AY+3`.
- QA 실측 빌드 비용(QuickJS `fill` 계수): 말레딕투스 21틱/최대 246 fill·틱⁻¹ · 이그니스 21/294 · 스킬라 21/262 · 엔더가디언 21/246 · 하빈저 22/256 · 네더라이트몬스트로시티 25/278 · 고대유물 24/242 · 레비아탄 24/256 (약 1.1~1.3초).

## 입장 · 퇴장

- `/rrpg보스 입장 <보스이름> [쉬움|보통|어려움]` (대소문자 무관 `/RRPG보스`, 인자 없으면 쉬움) — 아레나가 없으면 생성 후 남쪽 입장 지점 `(x+0.5, AY+1 [레비아탄은 AY+3], z+entry.dz+0.5)` yaw 180 으로 이동, 아레나 정중앙에 보스 1마리 소환(이미 있으면 중복 소환 금지 · 다른 난이도로 바꾸려면 아무도 없는 상태에서 다시 입장). 입장 전 위치(`dim·x·y·z·yaw·pitch`) 저장.
- 레비아탄 입장 시 `수중 호흡 · 야간 투시 · 돌고래의 우아함` 720초 부여(전투 중 5초마다 갱신).
- `/rrpg보스 나가기` — 카타클리즘 아레나 안이면 입장했던 자리로 즉시 복귀 (`S.cataclysm.leaveFromCommand`). 나가기 분기 순서: 드래곤 → 공허의 꽃 → 강철 기사 → **카타클리즘** → 기존 균사체.
- 다른 카타클리즘 보스와 전투 중(그 아레나에 플레이어가 남아 있음)이거나 다른 카타클리즘 아레나 안에 있으면 입장을 거절하고 안내한다.

## 소환 · 원작 기믹 활성

- 소환은 반드시 COMMAND: `/summon cataclysm:<id> x y z {Tags:["rrpg_boss","rrpg_boss_cataclysm","rrpg_boss_<key>"],PersistenceRequired:1b,CustomNameVisible:0b[,<활성 NBT>]}` — `rrpg_boss` 자연 스폰 차단을 통과하고, RpgBossPartyScale 이 자동 적용된다.
- 원작 활성 플래그(도면 소환 시 잠든 상태 방지): `하빈저 Is_Act:1b`(+`setIsAct(true)`) · `네더라이트몬스트로시티 is_Awaken:1b`(+`setIsAwaken(true)`) · `스킬라 Act:1b`(+`setAct(true)`) · `고대유물 has_necklace:1b`(+`setNecklace(true)`). `applyBossData` 가 메서드가 있는 보스에 한해 한 번 더 확인한다.
- 태그: `rrpg_boss` · `rrpg_boss_cataclysm` · `rrpg_boss_<key>` · `persistentData`: `raks_rpg_mob_level=20`, `raks_rpg_mob_zone=0`, `raks_rpg_mob_kind='boss'`, `rrpg_cl_diff=<난이도>`, `rrpg_cl_boss=<key>` · 이름표 숨김(한글 이름은 `setCustomName`, 표시는 RpgLevel `Lv.20 <이름>`).
- 원작 무적/페이즈/각 패턴 판정은 건드리지 않고 **속성 base 값**만 덮어쓴다: `MAX_HEALTH`, `ATTACK_DAMAGE`, `ARMOR` 0 고정 · `ARMOR_TOUGHNESS` = 난이도별 RRPG 방어, `KNOCKBACK_RESISTANCE` 1.0, `FOLLOW_RANGE` 64~80.
- 보스바: `rrpg_cataclysm:boss` 하나로 통합(`<이름>  Lv.20` · 보스별 색 — 말레딕투스 blue · 이그니스 red · 스킬라 aqua · 엔더가디언 purple · 하빈저 yellow · 몬스트로시티 red · 고대유물 yellow · 레비아탄 blue · `notched_10`). 원작 Cataclysm 보스바는 클라 스크립트가 이름 정확 일치로 숨긴다.
- 효과음: 합성음 없음 — 각 보스의 Cataclysm 원본 사운드 이벤트만 `playsound` 로 재생(등장·페이즈).

| 보스 | 등장/페이즈 사운드 |
|---|---|
| 말레딕투스 | `cataclysm:maledictus_battle_cry` |
| 이그니스 | `cataclysm:ignis_ambient` |
| 스킬라 | `cataclysm:scylla_roar` |
| 엔더가디언 | `cataclysm:enderguardianattack` |
| 하빈저 | `cataclysm:harbinger_prepare` |
| 네더라이트몬스트로시티 | `cataclysm:monstrosityawaken` |
| 고대유물 | `cataclysm:remnant_roar` |
| 레비아탄 | `cataclysm:leviathan_roar` |

## `config/cataclysm-common.toml` — 블록 파괴 보호 + 피해 상한 완화

Cataclysm 3.33 의 `CommonConfig`(ModConfig.Type.COMMON → `config/cataclysm-common.toml`) 중 8종 보스 섹션만 지정했다(모드가 나머지 키를 기본값으로 자동 보정). 섹션 이름은 모드 ConfigSpec 과 동일: `maledictus · ignis · scylla · ender_guardian · harbinger · netherite_monstrosity · ancient_remnant · leviathan`.

| 항목 | 원작 기본 | 우리 값 | 이유 |
|---|---|---|---|
| `<boss>.ignore_mobgriefing_config.ignore_mobgriefing` | `true` | **`false`** | 원작 `true` = mobGriefing 게임룰을 무시하고 아레나 블록을 파괴(말레딕투스 `destroyBlock`·이그니스 `IGNIS_CAN_DESTROY_CRACKED_BLOCK`·레비아탄 `blockbreak`·몬스트로시티 등). `false` 면 `EventHooks.canEntityGrief` 를 묻는다 → 서버 스크립트의 `EntityMobGriefingEvent` 훅이 우리 아레나(`kubejs:rrpg_boss`, 반경 r+16 안)의 `rrpg_boss_cataclysm` 개체에만 `setCanGrief(false)` → **2중 차단**. 하빈저의 `destoryblock2`/`destroyBlock`·엔더가디언 `BlockBreaking` 도 같은 경로로 막힌다. 폭발은 `RRPG_Server_v1.js` 의 폭발 보호(`ExplosionEvent$Detonate` affected blocks clear)가 이미 막는다. |
| `<boss>.cap_config.damage_cap` | 20~25 | 1000.0 | 원작은 한 방 피해를 20~25 로 제한(원작 체력 420 기준). 우리 체력 8,500~35,000 에 맞게 완화. |
| `<boss>.cap_config.dps_cap` | 13~20 | 800.0 | 원작은 `damageBucket` 이 초당 `dps_cap` 만큼만 누적·소모되어 지속 DPS 를 13~20 으로 제한 → 우리 체력에서는 제한 시간 안에 잡을 수 없다. 완화. |
| `<boss>.cap_config.range_cap` | 12~38 | 100.0 | 원작은 이 거리를 넘으면 피해 0(1.5배까지 감쇠). r=60~72 대형 아레나에서 원거리 딜이 막히지 않게 100. |
| `<boss>.nature_heal_config.nature_heal` | 25.0 | 0.0 | 대상이 없을 때 초당 회복 → 전투 중 이탈 회복 방지. |

`build_pack.py` 확인: `DEFAULT_PRESERVE` 는 `config/*-client.toml` 만 보존하므로 `config/cataclysm-common.toml` 은 보존 패턴에 걸리지 않고 **패치에 그대로 배포**된다(기존 `config/waystones-common.toml`·`config/irons_spellbooks-server.toml` 과 같은 취급). `PRESERVE_EXCEPTIONS` 수정 불필요.

## 서버측 장판 패턴 → FX 패킷 `rrpg_boss_cataclysm_fx` (다음 `RaksFx` 1:1 타일 렌더러용)

### 감지 방식
- **state 모드** (말레딕투스 · 스킬라 · 네더라이트몬스트로시티 · 고대유물): 매 틱 `boss.getAttackState()` 를 읽어 상태가 바뀌면 `stateTick=0` 부터 자체 카운트(원작 `attackTicks` 와 같은 기준, ±1틱 오차 가능).
- **anim 모드** (이그니스 · 엔더가디언 · 하빈저 · 레비아탄): 매 틱 `boss.getAnimations()` 배열에서 `boss.getAnimation()` 과 같은 인스턴스의 인덱스(라이온피시 `AnimationHandler` 가 동기화하는 그 인덱스)를 찾아 `stateTick=0` 부터 카운트.

### 패킷
- 채널: `rrpg:boss_cataclysm_fx` (`player.sendData` → 클라 `NetworkEvents.dataReceived('rrpg:boss_cataclysm_fx')`)
- payload `pkt`: **`rrpg_boss_cataclysm_fx`**

| 필드 | 의미 |
|---|---|
| `pkt` | `'rrpg_boss_cataclysm_fx'` |
| `act` | `'tele'` 예고 장판 / `'impact'` 폭발 장판 / `'shake'` 화면 흔들림(`power` 0~1.2, `ms`) / `'phase'` 페이즈 배너(`title`,`sub`,`color`,`color2`) / `'enter'` · `'victory'` · `'wipe'` · `'timeout'` · `'leave'` 배너 |
| `boss` | 보스 key (`maledictus` … `leviathan`) |
| `shape` | `circle` · `ring`(inner~r) · `cone`(r, halfDeg, dirRad) · `line`(len, w, dirRad) · `square` · `beam` |
| `x,y,z` | 장판 중심(월드 좌표, y = 아레나 바닥 위 1칸) |
| `r` / `inner` | 반지름 / 링 안쪽 반지름 (블록) |
| `len` / `w` | 직선(length) 길이 / 반폭 |
| `halfDeg` | 부채꼴 반각(도) |
| `dirRad` | 보스가 바라보는 방향(라디안, `atan2(dz, dx)`; 마인크래프트 yaw 0=+Z 기준 `dx=-sin(yaw), dz=cos(yaw)`) |
| `durMs` | tele = 예고 시작 → 임팩트까지 남은 시간(틱×50ms), impact = 폭발 표시 시간 |
| `delayMs` | 0 (예고는 상태 진입 즉시 전송) |
| `color` / `color2` | 보스 팔레트 주색/보조색 |
| `warnTicks` | tele 예고에 남은 틱 |

- `tele` 는 **상태 진입 시점에 한 번**(상태가 유지되는 동안 중복 없음) 모든 이벤트에 대해 보낸다. `impact` 는 `stateTick == tick` 이 되는 순간 보낸다(같은 이벤트 중 `noTele` 는 연속 펄스용으로 예고 없이 임팩트만). `shake` 는 `ev.shake>0` 인 임팩트에서 함께, `phase` 는 `ev.phase` 인 임팩트에서 함께 보낸다.
- 대상 지정 `at`: `self`(보스 발밑) · `front`(보스 정면 `fwd` 블록) · `line`/`cone`(보스 기준 방향) · `players`(아레나 플레이어 현재 위치마다 원형 예고 — 예고 당시 좌표를 저장해 임팩트도 그 자리에 터진다).

### 보스별 실측 패턴표 (원작 소스 `getAttackState()` / `getAnimations()` 인덱스 실측)

- **말레딕투스** (state): `1` 내려찍기 충격파 tick 25 r6.2 · `7` 전투 함성 폭발 tick 34 r7.4 (phase) · `9` 착지 강타 tick 4 r3.6 + 충격파 링 r12 · `25` 유령 창 착지 tick 4 r3.4 + 링 r11 · `26` 유령 미늘창 소나기 tick 15 r4.8, tick 44 링 inner2~r16.5 · `29` 대점프 강타 예고 tick 17 r7.6
- **이그니스** (anim index): `13` MAGIC_ATTACK tick 5 부채꼴 r26(half 30°) · `14` PHASE_3 tick 58 r11 (phase) · `16` PHASE_2 tick 29 r9 (phase) · `27` STRIKE tick 31 정면 r5.6 + tick 36 지진 링 r14 · `28` SMASH_IN_AIR tick 23 정면 r6.2 · `29` BREAK_THE_SHIELD tick 55 r8.5 · `32` EARTH_SHUDDERS(대지울림) tick 32 · tick 73 링 r16 · `36`/`38` REINFORCED_SMASH tick 5 정면 r5.2 · `41` ULTIMATE_ATTACK tick 74 직선 len36 + r6.6
- **스킬라** (state): `5`/`27` 방패 강타+낙뢰 tick 17/11 정면 3.25 r5.4/5.0 · `8` 발구르기 폭발 tick 35 r5.0 · `10`/`11` 창 투척 tick 27 부채꼴 r24 · `12` 번개 폭풍 tick 67 링 r22 · `18` 뇌전 고리 tick 25·53 링 r14 · `20`/`25` 대지 강타 tick 21 정면 6 r7.0 · `24` 폭풍 tick 11 링 r18
- **엔더가디언** (anim): `3` BURST tick 27 r7.8 · `5` STOMP tick 32 보이드 룬 고리 inner1.2~r17 · `8` MASS_DESTRUCTION tick 39 r12 (phase) · `9` RAGE_STOMP tick 32·53·74 링 r17 · `10` RAGE_UPPERCUT tick 84 r6 · `12` HUG_ME tick 38 r6.4 · `13`/`14` AIR_STRIKE tick 20/3 정면 r5.4 · `17` BLACKHOLE tick 26 링 r10 · `18` ROCKETPUNCH tick 28 정면 5 r7.2
- **하빈저** (anim): `1` DEATHLASER tick 33 직선 len56 w5 · `2` CHARGE tick 24 직선 len44 w5.5 · `4` LAUNCH tick 20 플레이어 위치 r5 · `5` MISSILE_FIRE tick 24 플레이어 위치 r4.2 · `6` STUN tick 15 r6 · `7` MISSILE_FIRE_FAST tick 24 플레이어 위치 r4.2
- **네더라이트몬스트로시티** (state): `3` 각성 충격파 tick 19 링 r12 · `5` 착지 tick 26 r8.4 · `6` 용암 폭탄 tick 19 플레이어 위치 r4.6 · `8` 돌진 tick 22 직선 len34 w5.5 · `9` 화염 분출 고리 tick 9 inner1.5~r15 · `10` 화염 방사 tick 35 부채꼴 r22(half 24°)
- **고대유물** (state): `4` 앞발 tick 31 부채꼴 r7.6(half 35°) · `6` 모래 폭풍 tick 55 r18 · `7`/`17` 포효 링 r16/r15 · `8`/`9`/`13`/`14` 발구르기 tick 28 링 r14 · `10` 돌진 tick 66 직선 len44 w6 · `15` 꼬리 내려찍기 tick 26 r10.6 · `16` 꼬리 휘두르기 tick 25 부채꼴 r9(half 60°)
- **레비아탄** (anim): `0` PHASE2 tick 90 링 r24 (phase) · `2` BREAK_DIMENSION tick 62 링 r22 · `4` TAIL_WHIPS tick 24·62 링 r13 · `5` ABYSS_BLAST_PORTAL tick 56 링 r20 · `7` ABYSS_BLAST tick 84 링 r26 · `8` RUSH tick 54 직선 len40 w6 · `9`~`12` 촉수 강타 tick 2 r9.4 · `15` TENTACLE_HOLD tick 32 r7.4 · `16` HOLD_BLAST tick 20 링 r18 · `17` ABYSS_BLAST_FIRE tick 84·129·174 직선 len54 w5.5 · `18` MINE tick 28 플레이어 위치 r3.6

### 클라 훅 (`RpgBossCataclysm_Client_v1.js`) — RaksFx 범용 1:1 정확한 피격 칸 타일 렌더러 (2026-12-30 연결 완료)

- 수신한 `tele`/`impact` 를 `raks_mobs` 의 **범용 1:1 정확한 피격 칸 타일** `RaksFx.exactTele` / `RaksFx.exactImpact`(`SHAPE_EXACT_TELE 26` · `SHAPE_EXACT_IMPACT 27`)로 보낸다.
- `shape` → 영역 코드(`ExactTileGrid`): `circle 0`(r) · `ring 1`(inner~r) · `cone 2`(r · halfDeg · dirRad) · `line 3`(len=r · w 반폭 · dirRad) · `square 4`(r) · (`beam` 은 8종 패턴표에 없어 오면 기존 `beamStrike/impactCircle` 폴백).
- **정확한 칸 규칙**: 블록 1셀 = 1블록. 각 셀 중심 `(ix+0.5, iz+0.5)` 이 서버 패킷의 판정식(dist ≤ r · inner ≤ dist ≤ r · |angleDiff| ≤ halfDeg · 0 ≤ proj ≤ len & |perp| ≤ w)에 드는 칸만 칠한다 — 바깥 장식 테두리·안 맞는 칸 0.
- **그리기**: 셀 채움(1블록 정확) + 옅은 1×1 셀 격자 + 지역 경계에 맞닿은 변에만 얇은 경계선(0.05블록). 예고 = 충전 램프(색→보조색→백열 · 임박 맥박), 착탄 = 같은 칸 흰빛 섬광 → 페이드(`ev.dur` ms).
- **보스별 테마 틴트**(패킷 `color`/`color2` = `def.palette`): 말레딕투스 서리 시안 `0x6FD3FF/0xB8ECFF` · 이그니스 용암 주황 `0xFF5A1F/0xFFC24A` · 스킬라 뇌전 하늘 `0x8FE8FF/0xFFF27A` · 엔더가디언 공허 보라 `0xB46BFF/0xFF5CE1` · 하빈저 네온 레드 `0xFFD24A/0xFF4A3A` · 몬스트로시티 지옥 화염 `0xFF7A1F/0xFFE07A` · 고대유물 황금 사암 `0xF2C85B/0xFFF0A8` · 레비아탄 심연 청록 `0x3AE0FF/0x8C6BFF`.
- 일반 근접 베기 모션은 서버가 발송하지 않으므로 장판 0 (패턴표 자체가 장판·광역기만).
- `global.RpgBossSpore.cataclysmCli` (`onPacketData` · `applyFx` · `fxLog` · `pendingCount` · `bannerInfo` · `shakeInfo` · `HIDDEN_NAMES` · `hideCataclysmBossBar`) 를 QA·후속 렌더러가 읽는다.
- 원작 보스바 숨김 이름: 한글 8종 + `Maledictus` · `Ignis` · `Scylla` · `Ender Guardian` · `The Harbinger` · `Harbinger` · `Netherite Monstrosity` · `Ancient Remnant` · `Ancient Ancient Remnant` · `The Leviathan` · `Leviathan` (정확 일치만 취소 — `…  Lv.20` 통합 보스바는 통과).

## QA

- `python3 audit_qa/run_all.py` → **ALL PASS 9/9** (251파일 파스 · 재선언 0 · 블록 스코프 0 · 채널 불일치 0 · 로드 스모크 136+162파일).
- `cataclysm_add_work/qa/verify.py` → **ALL PASS** (정적 + QuickJS 서버 통합 — 명령 트리 8종+별칭+기존 4종 보존, 8개 아레나 빌드·좌표 이격·FallingBlock 0·물 수조, 8종 소환 NBT·활성 플래그·속성·보스바, 난이도 3단계, 인원수 스케일, 승리 보상·첫 처치·복귀, 타임아웃/전멸/이탈, experience_orb 차단, EntityMobGriefingEvent 훅, state/anim FX 패킷 좌표·반경·시점·players 예고·무중복, 레비아탄 버프).

## 남은 확인 (실서버)

- 인게임에서 8종 소환·원작 AI/패턴 동작(특히 소환 직후 활성 상태 — 하빈저 `Is_Act` · 몬스트로시티 `is_Awaken` · 스킬라 `Act` · 고대유물 `has_necklace`) 확인은 아직 없다.
- `config/cataclysm-common.toml` 부분 파일을 NeoForge 가 시작 시 나머지 키로 자동 보정하며 `ignore_mobgriefing=false`·상한값을 유지하는지, 아레나에서 원작 블록 파괴가 실제로 막히는지 실서버 확인 필요.
- `rrpg_boss_cataclysm_fx` 패킷을 실제로 그리는 `RaksFx` 1:1 타일 렌더러는 연결 완료(2026-12-30 · `exactTele/exactImpact` · `SHAPE_EXACT_TELE 26` · `SHAPE_EXACT_IMPACT 27`). 인게임에서 8종 장판이 어두운 아레나 바닥 위에서 읽히는지·피격 타이밍과 1틱 이내로 맞는지는 실서버 확인 필요.
- 레비아탄 아레나 수조에서 보스가 물 밖으로 나가지 않고 `ImmuneOutofWater` 가 해제되는지, 수중 호흡 버프가 실전에서 유지되는지 확인 필요.
- 원작 Cataclysm 보스바 이름이 클라 숨김 목록과 정확히 일치하는지(한글/영문 언어 설정) 확인 필요.

## 보스 패턴 바닥 장판 3규칙 — 주황(주의 경고) → 빨강(곧 공격) (2027-01-02)

형락님 확정: "주황색은 주의경고 단계 · 빨강은 곧 공격 · 색이 점차 바뀌어야 한다 · 차징형은 안쪽부터 차오르면서 차있는 양에 따라 주황·빨강 · 바로 때리는 건 바로 빨강".
- `RaksFxRenderer` 공용 램프 `rampWarn(t)`: 0.0 `#FF9A2E`(주황) → 1.0 `#FF2420`(빨강) 연속 보간(중간 점프 0). `warnColor(f, t)` = 예고 ≤300ms(즉시 공격)면 `IMMEDIATE_RED #FF2A22` 고정.
- ① 즉시 공격(예고 0 또는 ≤300ms): 처음부터 빨강 — Cataclysm tick 2~5(100~250ms) · BL-B 꽃잎 칼날 260ms 비행.
- ② 즉발형: 전체 판정 영역이 한 번에 깔리고 시간 진행도에 따라 주황 → 빨강 — Cataclysm 8종 `exactTele`, 공허 원작 가시/파도 군집(`vbMergedTele`), 강철 기사 내려찍기·발구르기 예고(`V_SLAM_TELE`·`V_STOMP_TELE`).
- ③ 차징형: 전체 판정 테두리 먼저 + 안쪽→바깥 차오름 + 차오른 양(진행도)에 따라 주황 → 빨강 — 공허의 개화 `vbWipe`(6초) · VB-2 3×5 `vbRect` · VB-3 3×3 `vbRect` · 포자탄 15×15 `vbSpore` · BL-B `vbLine` · KN-1 돌진 `V_RUSH_TELE` · KN-2 도약 `V_LEAP_TELE` · 사각 타일 `SHAPE_SQUARE`(드래곤·포자) · 원형/링/부채꼴/직선 레거시. `drawSquareTile` 의 조여드는 게이지(S→0.1S)는 안쪽→바깥 차오름으로 교체.
- 보존: 착탄 섬광(impact) 색 · 안전 구역(청록) · 약점 표시(에메랄드/시안) · 통짜 1장 묶음(`f50734a`) · KN-3/KN-4·원작 360° 바닥 장판 제거(`58c524a`) · 판정·수치·모션·타이밍 100% 무변경(렌더 색/채움만).
- 파일: `mods-src/raks_mobs/.../client/fx/RaksFxRenderer.java` · `pack/mods/raks_mobs-1.0.0.jar` 재빌드(변경 클래스 1개). KubeJS 서버/클라 스크립트 무변경.
- 검증: `boss_telegraph_3rules_qa/verify.py` → ALL PASS (JVM 실측 70/70 · 기존 MergedProbe 36/36 회귀 · `audit_qa/run_all.py` 9/9) · 프리뷰 `downloads/boss_telegraph_3rules_preview.png`.
