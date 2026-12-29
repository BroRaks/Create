# 🍄 RRPG 자체 몹 — EMF 커스텀 모델 4종 + 바닐라 베이스 스폰 (2026-12-23)

NeoForge 1.21.1 / EMF 3.3.16 / ETF 7.2.9. 몬스터·NPC·탈것 모드 22종(+안 쓰는 라이브러리 5종) 제거로 사라진
몹(갈색/붉은 포자쟁이 · 숲 곰 · 숲 멧돼지)을 **바닐라 엔티티 + EMF 이름 규칙 모델**로 직접 만든 자체 몹으로 교체했다.
방식은 「균사체 포자 군주」(`iron_golem.properties` + `iron_golem2.jem` + `spore_lord.png`, 1.5.36 인게임 확인)와 같다.

## 이름 규칙 (EMF CEM)

| 자체 몹 | 베이스 엔티티 | CustomName (CustomNameVisible=false) | cem 규칙 파일 | 모델 | 텍스처 (128×128) |
|---|---|---|---|---|---|
| 갈색 포자쟁이 | `minecraft:zombified_piglin` | `갈색 포자쟁이` | `emf/cem/zombified_piglin.properties` (`models.1=2`, `name.1=갈색 포자쟁이`) | `zombified_piglin2.jem` | `textures/entity/rrpg/sporeling_brown.png` |
| 붉은 포자쟁이 | `minecraft:husk` | `붉은 포자쟁이` | `emf/cem/husk.properties` (`models.1=2`, `name.1=붉은 포자쟁이`) | `husk2.jem` | `textures/entity/rrpg/sporeling_red.png` |
| 숲 곰 | `minecraft:polar_bear` | `숲 곰` | `emf/cem/polar_bear.properties` (`models.1=2`, `name.1=숲 곰`) | `polar_bear2.jem` | `textures/entity/rrpg/forest_bear.png` |
| 숲 멧돼지 | `minecraft:hoglin` (+ `IsImmuneToZombification:1b`) | `숲 멧돼지` | `emf/cem/hoglin.properties` (`models.1=2`, `name.1=숲 멧돼지`) | `hoglin2.jem` | `textures/entity/rrpg/forest_boar.png` |

- 변형 1(`<entity>.jem`)은 두지 않는다 → **일반 좀비 피글린 · 허스크 · 북극곰 · 호글린은 바닐라 모델 그대로**(이름이 정확히 일치할 때만 변형 2).
- 갈색 포자쟁이는 중립 AI(먼저 공격하지 않음)·햇빛/불 면역인 `zombified_piglin`, 붉은 포자쟁이는 선공 근접·
  햇빛에 타지 않는 `husk` 를 골랐다(일반 `zombie` 는 RRPG 하늘빛에서 낮에 불타 죽음).
- 숲 멧돼지는 오버월드 변이를 막기 위해 소환 NBT 에 `IsImmuneToZombification:1b` 를 준다.
- `CustomNameVisible:0b` 라 바닐라 이름표는 숨고, 자체 `RpgLevel_Client_v1.js` 이름표만 그려진다.

### 이름표 표시 조건 (2026-12-24)

형락님 지시 *"멀리서는 이름표 안뜨고 에임 가져다두면 뜨고 가까이가면 자동으로 뜨게"* + *"에임올렸을때는 체력이랑 이름만"*.

| 조건 | 표시 |
|---|---|
| 근접 `≤ 7블록` (에임 없어도 자동) | 풀 정보 — **이름(큰 글씨) · `Lv.N` · `방어 N (N%)` · 체력바 + `현재 / 최대` 수치** |
| 에임(크로스헤어) `≤ 20블록` (7블록 밖) | **이름 + 얇은 체력바만** — Lv · 방어력 · 수치 없음 |
| 피격 직후 `5초` | 에임 없이도 **이름 + 체력바** 유지 (`체력 감소` 또는 `hurtTime` 감지) |
| 그 외 (멀리 & 비조준) | **완전 숨김** (그리지 않음) |
| 보스(가상 체력 풀·최대 체력 250+) | 기존처럼 `24블록` 안에서 항상 풀 정보 |
| 마을 NPC · 훈련 허수아비 | 기존 표시 유지 (NPC 바닐라 이름표 · 허수아비 빌보드 라벨, HUD 이름표 제외) |

- 에임 판정: 카메라 정면선과 몹 바운딩 박스의 ray-AABB 교차(거리 비례 여유 `0.22 + 0.018×거리`). 벽 뒤는 기존 가림 검사로 숨긴다.
- 방어력: 몹 `Attributes.ARMOR` 속성(클라 동기화)을 읽고, 비어 있으면 레벨 보정값 `R.mobArmorAdd(level)` 을 사용. 피해 감소율은 바닐라 방어 공식 `방어×4%`(최대 80%).


## 모델 · 애니메이션 (`.jem`)

- 루트 `part: root` · `attach: true` · 바닥 = LivingEntity 모델 공간 y=24 (`translate = 24 - 파트 pivot y`).
- 면별 UV 6종(`uvNorth/South/East/West/Up/Down`) — 각 면의 UV 사각형 크기 = 그 면의 픽셀 크기(가로×세로).
- 애니메이션은 루트 `models[0].animations` 수식 13개 내외 — 호흡(`body.ty`·`body.sx/sz`), 갓/머리 흔들림(`head.ry/rz/rx`),
  걷기 스윙(`*_leg.rx`, `left/right_arm.rx`), 공격(`swing_progress`), 피격(`hurt_time`), 꼬리(`tail.rz/rx`).
  사용 변수는 보스 모델에서 인게임 확인된 것만 쓴다(`time`, `limb_swing`, `limb_speed`, `swing_progress`, `hurt_time`, `pi`, `sin`).

## 스폰 (`pack/kubejs/server_scripts/`)

- `RRPG_MeadowMushroomSpawn_Server_v1.js` — 1구역 초원: 갈색 `zombified_piglin`(5초마다 1마리 · 전체 24 · 주변 6) ·
  붉은 `husk`(30초마다 1마리 · 전체 3 · 주변 1 · Lv.2~4). 태그 `rrpg_meadow_mushroom` · `rrpg_meadow_red_sporeling` 유지.
- `RRPG_MobSpawner_Server_v1.js` — 2~4구역을 전부 바닐라 엔티티 + 한글 CustomName + `rrpg_zone_spawn` 태그로 교체:

| 구역 | 바닥 | 몹 (모두 바닐라) |
|---|---|---|
| 2구역 숲 (Lv.5~9) | `moss_block` | 숲 좀비 · 숲 해골 · 숲 거미 · 숲 독거미 · 숲 늑대 · 숲 여우 · **숲 곰**(polar_bear) · **숲 멧돼지**(hoglin) |
| 3구역 어두운 숲 (Lv.10~14) | `podzol` | 어둠 좀비 · 어둠 해골 · 이끼 해골(bogged) · 어둠 거미 · 맹독 거미 · 어둠 마녀 |
| 4구역 늪지 (Lv.15~20) | `mycelium` | 늪지 좀비 · 늪지 해골(bogged) · 늪지 익사자 · 늪지 마녀 · 늪지 거미 · 늪지 독거미 · 늪지 슬라임 |

- 레벨 · 이름표 · 체력/공격 스케일 · 경험치는 `RpgLevel_Server_v1.js` 가 구역 기준으로 붙인다.

## 검증 (`/workspace/mobcleanup_work/`)

- `build_models.py` — 4종 `.jem` · 텍스처 · `.properties` 생성. `render_preview.py` — 미리보기
  `/workspace/downloads/RRPG_자체_버섯몹_미리보기.png` (4종 한 판).
- `validate_assets.py` — UV 범위·면 크기 일치·파트 id·수식 식별자·텍스처·properties 이름 매칭 검사.
- `verify_cleanup.py` — 남은 146 jar 의존성 끊김 0 · 스폰 엔티티 ID 전부 바닐라 실존 확인.

---

## 2026-12-24 — raks_mobs 독자 모델 · BlockverseStudio 변환 자산

- 버섯 2종(`raks_mobs:red_sporeling` · `brown_sporeling`)과 훈련용 나무 허수아비(`raks_mobs:training_dummy`)의
  모델·텍스처·애니메이션은 **BlockverseStudio** 무료 배포 *Mush Warrior (FREE)* · *Wooden Dummy* 를
  GeckoLib 4.9.6 형식으로 변환한 자산이다.
- **Credit: BlockverseStudio (Free release, non-commercial modification allowed)** — 크레딧 표기 필수 · 비상업 개조 허용 ·
  개조물 판매·제3자 재배포 금지. 개인 서버(`BroRaks/Create` · `raks_mobs`)용.
- 상세: `mods-src/raks_mobs/README.md` · `docs/rrpg-dummy.md`

---

## 2026-12-24 — 삼두 흑요석 드래곤 (`raks_mobs:tri_obsidian_dragon`) · OP 명령어 전용

- 형락님이 `진짜드래곤_3두흑요석_v3_미리보기.png`(55본 · 225큐브 · 1024px 아틀라스 + glowmask 5,149px · idle/walk/fly/attack/hurt/death 6애니)를 승인하고 **"보스방들어가는 포탈은 추가하지말고 명령어로만 추가하자"**로 확정했다. **보스방 포탈 · 월드 구조물 · 보상 없음.**
- `TriObsidianDragon.java` — MAX_HEALTH 30,000(RangedAttribute 상한 확장 이용) · ARMOR 10 · ATTACK_DAMAGE 45 · 넉백 완전 면역(`KNOCKBACK_RESISTANCE 1.0` + `knockback()` no-op) · 원거리 소멸 없음 · 바닐라 드롭 0(`dropAllDeathLoot` no-op · `xpReward 0`) · Player 전용 타겟. 히트박스 6.0×5.8 · `clientTrackingRange 24`.
  - 1페이즈 = 근접(14블록 전방 콘 물기 · 0.8초 전조 → 타격 → 후딜) + 포격(3두가 각각 바닐라 `DragonFireball` 3발 · 6~48블록 · 5초 쿨 · 지형 파괴 없음).
  - `attack`/`hurt`/`death`를 GeckoLib triggered 로 등록, 상태 함수는 triggered 재생 중 `PlayState.CONTINUE`.
- 클라 `TriObsidianDragonRenderer` — `applyRotations` 뒤 로컬 Z −5.5블록 이동해 몸통 중앙을 엔티티 좌표에 맞춘다(머리 10.8블록 앞 ~ 꼬리 끝 10.8블록 뒤). `AutoGlowingGeoLayer`로 `tri_obsidian_dragon_glowmask.png` 발광.
- `pack/config/jade/hide-entities.json`에 `raks_mobs:tri_obsidian_dragon` 추가. `sounds.json`은 34종 계약을 유지하려 기존 보스 `swing`/`slam` · `spore_lord.*` · `combat.hit_crit`를 재사용한다.
- OP 명령어 `pack/kubejs/server_scripts/RpgDragonBoss_Server_v1.js` (권한 2, 현재 차원 어디서나):
  - `/드래곤 소환 [거리 4~48]` (기본 14 · 바라보는 방향) · `/드래곤 제거 [전체]` · `/드래곤 정보` · `/드래곤 포격` · `/드래곤소환 [거리]`
  - 소환 태그 `rrpg_dragon_boss`, NBT `PersistenceRequired:1b`.
- 간섭 방지: `RpgLevel_Server_v1.js` `isLevelTarget`에서 이 드래곤을 제외해 구역 레벨 스케일 · 이름표 · 처치 경험치가 30,000 HP를 덮어쓰지 않게 했고, `RpgBossSpore_Server_v1.js` `isBossProtected`에 `rrpg_dragon_boss`를 넣어 포자 군주전 시작 정리에 지워지지 않게 했다. `RRPG_MobSpawner`는 `raks_mobs:*` 자동 허용으로 그대로 통과한다.
- 검증: `/workspace/dragon_boss_qa/run_qa.py` 126/126 · `boss_spore_qa` 2,060 · `combat_motion_qa` 14/14 · `town_npc_qa` 689 · `audit_qa` 9/9 PASS. 인게임 실기 확인은 남아 있다.

### 2026-12-24 (2) — 전용 흑요석 아레나 「흑요석 투기장」 · `/rrpg보스 입장` 통일

- 형락님: *"그래도 공간은 있어야지"* · *"드래곤은 덩치가 크니까 좀 많이 넓은 보스룸에서 싸워야해"* · *"원래있는 기사도 저런식으로"* → **포탈은 여전히 0개**, OP 명령어 전용.
- 아레나 「흑요석 투기장」 — `kubejs:rrpg_boss` 차원 `(0, 80, 1600)` · 반지름 **r=72 (직경 144블록 · 드래곤 전장 21.6의 약 6.7배 · 날개폭 14.75의 약 9.8배)** · 외곽 커브 포함 outerR 75.
  - 바닥 동심원 밴드: 중심 `crying_obsidian`(r<2.5) → `deepslate_tiles` → `obsidian` → `crying_obsidian` 균열 링(16~17) → `deepslate_tiles`(17~26) → `amethyst_block` 자수정 링 1(26~27.2) → `obsidian`(27.2~46) → `crying_obsidian` 균열 링(46~47) → `deepslate_tiles`(47~56) → `amethyst_block` 자수정 링 2(56~57.2) → `obsidian`(57.2~72) → 난간 바닥 `polished_blackstone`(72~73.6) → 외곽 커브 `deepslate_tiles`(73.6~75). 방사선 균열 8줄(22.5°+45°·17.5~69)은 `crying_obsidian`.
  - 외곽: 낮은 석조 난간 2칸(`polished_blackstone` AY+1~2, 둘레 12칸마다 `chiseled_deepslate` 총안) + 투명 `barrier` AY+3~22(낙사 방지) · **지붕 없음(탁 트인 밤하늘 · 고정 시각 18000)**. 외곽 기둥 10개(12각도 15°+i·30° 중 남쪽 입장로 90°±18° 2개 제외 · r=68.5): `obsidian` 몸통 + `crying_obsidian` + `amethyst_block` + `sea_lantern` + `purple_stained_glass` 보라빛 랜턴 + `amethyst_block` 꼭대기(AY+1~13).
  - 지지층 AY-2~AY-1 `deepslate`. 최초 생성은 **틱 분할 빌드**: z 행 151개를 14행/틱으로 나눠 행 단위 `execute in kubejs:rrpg_boss run fill`(한 명령 ≤ 약 3,600블록), 마무리 틱에 장식(setBlock 약 1,100회) → 약 12틱(0.6초). 완료 판정 `isArenaBuilt`(중심 시길·타일·자수정 링·흑요석·난간·배리어 AY+3/22·원 밖 모서리 공백) + persistentData `rrpg_dragon_arena_v1`.
  - **비충돌**: 스포어 normal `(0,64,0)` r38 clearR 44 · hard `(800,64,0)` → 거리 1,600 / 1,789블록 (반경 합 119) · 높이도 y=80 vs y=64로 분리.
- 명령어 (`RpgDragonBoss_Server_v1.js` · OP 2):
  - `/드래곤 입장` — 아레나 자동 생성(최초 1회) → 남쪽 입장 지점 `(0.5, 81, 1658.5)` yaw 180 → **아레나 정중앙 `(0.5, 81, 1600.5)`에 드래곤 1마리 자동 소환(이미 있으면 중복 소환 금지)** · 입장 전 위치 기억(`ENTRY_POS`).
  - `/드래곤 퇴장` · `/드래곤 나가기` — 기억해 둔 입장 전 위치·방향으로 복귀.
  - `/드래곤 재생성` — 기존 드래곤 제거 + 아레나 강제 리빌드(air 정리 포함) + 드래곤 1마리 재소환(아레나 안 사용자는 남쪽 입장 지점으로).
  - 기존 `/드래곤 소환 [거리]` · `/드래곤 제거 [전체]` · `/드래곤 정보` · `/드래곤 포격` · `/드래곤소환 [거리]` 유지.
- `/RRPG보스` 명령 통일 (`RpgBossSpore_Server_v1.js` · 대소문자 무관 `/RRPG보스` + `/rrpg보스` 두 별칭 등록):
  - `/rrpg보스 입장 균사체기사 [쉬움|보통|어려움]` (= 균사체 포자 군주 · 기본값 쉬움 — 3단계 난이도는 `docs/rpg-boss-spore.md` 4차 · 2026-12-30 구 `입장 기사` 에서 리네임) · `/rrpg보스 입장 [쉬움|보통|어려움]` · 무인자 `/rrpg보스` = 「보스 던전」 UI.
  - `/rrpg보스 입장 기사 [쉬움|보통|어려움]` — 강철 기사 `mowziesmobs:ferrous_wroughtnaut` · 전용 「강철 성채」 아레나 (`RpgBossKnight_Server_v1.js` → `global.RpgBossSpore.knight` · `docs/rrpg-boss-knight.md`).
  - `/rrpg보스 입장 드래곤` — `RpgDragonBoss_Server_v1.js` 가 `global.RpgBossSpore.dragon` 에 노출한 `enterFromCommand` 으로 드래곤 아레나 입장.
  - `/rrpg보스 나가기` — 드래곤 아레나(`dg.inArena`)에 있으면 `dg.leave` · 공허의 꽃 아레나(`vb.inArena`)면 `vb.leaveFromCommand` · 강철 성채(`kn.inArena`)면 `kn.leaveFromCommand` 로 입장 전 위치 복귀, 스포어 아레나면 기존 `tpToPad` 복귀.
- 검증: `dragon_boss_qa/run_qa.py` **268 checks ALL PASS** (그리드 시뮬레이션 포함) · `audit_qa` **9/9 ALL PASS** · `boss_spore_qa` 서버 1,166/클라 204 assert 실패 0(이름표 정적 2건은 기존 미포함 사항).

## 2026-12-24 (3) — 삼두 흑요석 드래곤 3단계 난이도 (쉬움 · 보통 · 어려움 · 기본값 쉬움)

모드 소스(`mods-src/raks_mobs`)는 건드리지 않고 `RpgDragonBoss_Server_v1.js` 만으로 적용한다.

| 항목 | 쉬움 (easy) | 보통 (normal) | 어려움 (hard) |
|---|---|---|---|
| 최대 HP | **18,000 (×0.60)** | 30,000 (×1.00) | 52,000 (×1.733) |
| 근접 ATTACK_DAMAGE | **27 (×0.60)** | 45 (×1.00) | 60.75 (×1.35) |
| 피해 배율(화염구 포함) | **×0.60** | ×1.00 | ×1.35 |
| 포격 쿨 (`barrageCd`) | **160틱 (8.0초 · +60% 여유)** | 100틱 (5.0초 · Java 기본) | 60틱 (3.0초 · -40% 단축) |

- 기본값: `/드래곤 입장` · `/rrpg보스 입장 드래곤` 은 인자 없으면 **쉬움**. `/드래곤 소환` 인자 없음은 보통(기존 유지).
- HP · 근접 공격력: summon NBT `attributes:[{id:"minecraft:generic.max_health",base:18000d},{id:"minecraft:generic.attack_damage",base:27d}]` + `applyDragonDiff`(`AttributeInstance.setBaseValue` + `setHealth`) · 개체 `persistentData raks_dragon_diff` 에 난이도 표식(표식 없는 기존 드래곤 = 보통).
- 화염구(DragonFireball → AreaEffectCloud) 피해: `EntityEvents.beforeHurt` 에서 `source.getDirectEntity()` 타입(`minecraft:dragon_fireball` / `minecraft:area_effect_cloud`) 또는 `getMsgId()`(`indirectMagic` · `fireball`)로 판별해 ×0.60 / ×1.35 보정. 근접(물기)은 ATTACK_DAMAGE 속성이 이미 처리하므로 건너뛴다.
- 포격 쿨: Java 필드 `barrageCd` 를 리플렉션(`getDeclaredField("barrageCd")` → `setAccessible(true)` → `setInt`)으로 조정. 서버 틱(`tickDragonDiff`)이 드래곤별 쿨 상승(발사 → 100)을 감지해 쉬움 160 / 어려움 60 으로 덮어쓴다. 보통은 손대지 않는다. 리플렉션이 막히면 1회만 경고하고 Java 기본 쿨로 동작한다.
- 명령어: `/드래곤 입장 [쉬움|보통|어려움]` · `/드래곤 재생성 [쉬움|보통|어려움]`(인자 없으면 직전 난이도) · `/드래곤 소환 [쉬움|보통|어려움] [거리]`(인자 없으면 보통) · `/드래곤 정보` 에 난이도 · 피해 배율 · 포격 쿨 표시 · `/rrpg보스 입장 드래곤 [쉬움|보통|어려움]`.
- 아레나가 비어 있고 기존 드래곤과 다른 난이도로 `/드래곤 입장 <난이도>` 하면 기존 드래곤을 제거하고 요청 난이도로 교체 소환한다. 안에 플레이어가 있으면 교체하지 않고 `/드래곤 재생성 <난이도>` 를 안내한다.
- 아레나 좌표 `(0, 80, 1600)` r=72 · 포탈 0 유지. 포자 군주 쉬움 슬롯 `(-800, 64, 0)` 과 1600블록 이상 분리.
- 검증: `dragon_boss_qa` 384 checks ALL PASS (기존 268 + 3단계 116).
