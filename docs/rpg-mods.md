# 📦 RPG 모드 19종 + 선행 5종 추가 · 자연 스폰·구조물 차단

NeoForge 1.21.1 / NeoForge 21.1.268 / KubeJS 2101.7.2 기준. 형락님 확정(2026-12-20)
**"1번 빼고, 2번 바이옴 안건드는걸로"** · **"기본 world에는 스폰하지 않게 하고
RRPG 월드에도 자연스폰 안하고 따로 몹으로 만들꺼야"**.

- 추가: RPG 모드 19항목(24개 jar) + 선행 라이브러리 5종 + Easy NPC Config UI 1개 = **25개 jar**
- 제외: Saint's Dragons(1.20.1 전용), Alex's Caves(+Citadel/CodxLib), Creatures and Beasts Continued,
  Luminous Overworld / Nether / Tag
- 릴리즈 태그와 `PATCH_NOTES.txt` 는 건드리지 않음

## 1. 추가한 jar (`pack/mods/`)

| 모드 | 파일 | modId | 비고 |
|---|---|---|---|
| Bosses of Mass Destruction | `BOMD-NeoForge-1.21-1.3.3.jar` | `bosses_of_mass_destruction` | 선행 `CerbonsAPI-NeoForge-1.21-1.3.0.jar` (`cerbons_api`), cloth_config·geckolib |
| L'Ender's Cataclysm | `L_Ender's Cataclysm 1.21.1-3.33.jar` | `cataclysm` | 선행 `lionfishapi-3.1.jar` (`lionfishapi`), curios |
| Mowzie's Mobs | `mowziesmobs-1.21.1-1.8.2.jar` | `mowziesmobs` | geckolib [4.8.3,) BEFORE |
| Born in Chaos | `born_in_chaos_[Neoforge]_1.21.1_1.7.6.jar` | `born_in_chaos_v1` | geckolib·jei 선택 |
| Legendary Monsters | `legendary_monsters-2.2.4 MC 1.21.1.jar` | `legendary_monsters` | — |
| Bosses'Rise (Block Factory's Bosses) | `block_factorys_bosses-2.1.2-neo-1.21.1.jar` | `block_factorys_bosses` | geckolib [4.8.2,5) |
| Cult of Azazel | `cultofazazelneoforge-1.1.4.12.jar` | `netherman` | modId ≠ 이름 |
| Aquamirae | `aquamirae-neoforge-1.21.1-7.2.13.jar` | `aquamirae` | 선행 `fragmentum-5.6.0+1.21.1-neoforge.jar` (`fragmentum`), geckolib |
| Deeper and Darker | `deeperdarker-neoforge-1.21.1-1.4.1.jar` | `deeperdarker` | 자체 차원 `otherside` |
| Illager Invasion | `IllagerInvasion-v21.1.6-1.21.1-NeoForge.jar` | `illagerinvasion` | puzzleslib, extensibleenums(내장) |
| It Takes a Pillage | `takesapillage-1.1.0-1.21.1-neoforge.jar` | `takesapillage` | 공식 1.1.0 (Continuation 아님) |
| Golem Overhaul | `golemoverhaul-neoforge-1.21.1-1.1.1.jar` | `golemoverhaul` | 선행 `resourcefullib-neoforge-1.21-3.0.12.jar` (`resourcefullib`), `resourcefulconfig-neoforge-1.21-3.0.11.jar` (`resourcefulconfig`), architectury·geckolib |
| Naturalist | `naturalist-2.0.7-neoforge-1.21.1.jar` | `naturalist` | lambdynlights_api 선택(없음) |
| Easy NPC | `easy_npc-neoforge-1.21.1-7.23.0.jar` | `easy_npc` | + `easy_npc_config_ui-neoforge-1.21.1-7.23.0.jar` (`easy_npc_config_ui`, 서로 required) |
| Royal Variations | `royal-variations-[NeoForge]_1.21.1_2.0.6.jar` | `royalvariations` | curios |
| Luminous: Monsters | `Luminous Monsters V1.3.1 - NeoForge 1.21.1.jar` | `luminous_monsters` | — |
| Luminous: Beasts | `Luminous Beasts V1.2.8 - NeoForge 1.21.1.jar` | `luminous_beasts` | geckolib 선택 |
| Luminous: Halloween | `Luminous Halloween V1.2 - NeoForge 1.21.1.jar` | `luminous_halloween` | geckolib 선택 |
| Luminous: Butterflies | `Luminous Butterflies V1.2.1 - NeoForge 1.21.1.jar` | `luminous_butterflies` | geckolib 선택 |

- 선행 라이브러리 5종 = CERBON's API · Lionfish-API · Fragmentum · Resourceful Lib · Resourceful Config.
  이미 팩에 있던 geckolib · architectury · cloth-config · curios · puzzleslib · jei · bettercombat 는 그대로 둠.
- Fragmentum 은 jar 안에 kotlinforforge 5.3.0 · YACL 3.6.6 을 JarJar 로 품고 있다.
  팩에 kotlinforforge 5.13.0-all 이 이미 있으므로 NeoForge JarSelector 가 바깥 5.13.0 을 쓰고
  중복 경고(WARN)만 남긴다(실제 서버 로그 사례 확인). YACL 은 Fragmentum 내장본이 쓰인다.
- Illager Invasion 의 extensibleenums 21.1.1 은 jar 안 `META-INF/jars/` 번들.
- Easy NPC 의 `version = "${file.jarVersion}"` 은 MANIFEST 의 Implementation-Version(7.23.0)으로 채워진다.
- 25개 파일 모두 Modrinth 공식 파일명·sha1 과 일치 확인.
- **Cataclysm jar 만 조각으로 분할** — `L_Ender's Cataclysm 1.21.1-3.33.jar`(73,375,667바이트)는
  GitHub 푸시 요청 크기 제한(약 50~64MB) 때문에 Git 에 통째로 올릴 수 없어
  `pack-builder/split-mods/cataclysm-3.33.jar.part1~3`(25MB + 25MB + 23.4MB)으로 나눠 두었다.
  `pack-builder/build_pack.py` 가 저장소의 `pack` 폴더를 빌드할 때 jar 가 없으면 세 조각을
  이어 붙여(sha256 `371956d0c2e3b56729ee93b955e936875d210e372fe734cdb74326d89ef79875`,
  sha1 `f0310277167c82fd16a5c2bab220b5c5c262f133` 검증) **pack.zip 안에는 원래 jar 파일 하나**
  (`mods/L_Ender's Cataclysm 1.21.1-3.33.jar`)로 넣는다. 릴리즈 워크플로(release.yml)는 그대로
  `build_pack.py pack ...` 을 실행하므로 추가 설정 없이 동작한다. 다른 인스턴스 폴더를 빌드할 때는
  조각을 끼워 넣지 않는다.

## 2. 자연 스폰 차단 (기본 월드 = RPG 모드 19종 · RRPG = 모든 몹)

- **기본 월드 3종**(`minecraft:overworld` · `minecraft:the_nether` · `minecraft:the_end`) — 아래 19개
  RPG 모드의 몹만 자연 스폰을 막는다. 바닐라 좀비·동물 등은 정상 스폰된다.
- **RRPG 차원**(`kubejs:rrpg`) — 모드 여부와 상관없이 **모든 몹(바닐라 기본 몹·동물·기존 모드 몹 전부)** 의
  자연 스폰을 막는다(2026-12-20 갱신: "RRPG 월드에도 자연스폰 안하고 따로 몹으로 만들꺼야").
  직접 소환(`/summon` · 스폰 알 · 스포너 · KubeJS 소환수)은 그대로 허용한다.

### 2-1. 19개 모드의 실제 엔티티 네임스페이스 (jar 에서 직접 확인)

각 jar 의 `assets/<ns>/lang/en_us.json` 의 `entity.<ns>.*` 키, `neoforge:add_spawns` 의
`spawners.type`, `data/<ns>/` 로 확인했다. modId 와 다른 것에 주의.

| 모드 | modId | 엔티티 네임스페이스 |
|---|---|---|
| Bosses of Mass Destruction | `bosses_of_mass_destruction` | `bosses_of_mass_destruction` |
| L'Ender's Cataclysm | `cataclysm` | `cataclysm` |
| Mowzie's Mobs | `mowziesmobs` | `mowziesmobs` |
| Born in Chaos | `born_in_chaos_v1` | `born_in_chaos_v1` |
| Legendary Monsters | `legendary_monsters` | `legendary_monsters` |
| Bosses'Rise | `block_factorys_bosses` | `block_factorys_bosses` |
| Cult of Azazel | `netherman` | `netherman` |
| Aquamirae | `aquamirae` | `aquamirae` |
| Deeper and Darker | `deeperdarker` | `deeperdarker` |
| Illager Invasion | `illagerinvasion` | `illagerinvasion` |
| It Takes a Pillage | `takesapillage` | `takesapillage` |
| Golem Overhaul | `golemoverhaul` | `golemoverhaul` |
| Naturalist | `naturalist` | `naturalist` |
| Easy NPC | `easy_npc` | `easy_npc` |
| Royal Variations | `royalvariations` | `royalvariations` |
| Luminous: Monsters | `luminous_monsters` | `luminous_monsters` |
| Luminous: Beasts | `luminous_beasts` | `luminous_beasts` |
| Luminous: Halloween | `luminous_halloween` | `luminous_halloween` |
| Luminous: Butterflies | `luminous_butterflies` | `luminous_butterflies` |

### 2-2. 1차 — InControl `pack/config/incontrol/spawn.json`

`incontrol-1.21-10.3.1.jar` 바이트코드(`SpawnRule` · `GenericRuleEvaluator` · `RulesManager` ·
`GenericAttributeMapFactory` · `JSonTools.asArrayOrSingle`)로 확인한 스키마 그대로 **네 규칙**을 둔다
(규칙 파일은 `config/incontrol/` 에서 읽는다).

| 규칙 | `when` | 대상 | 조건 |
|---|---|---|---|
| 1 | 생략 = `POSITION` | `MobSpawnEvent.PositionCheck` → 결과 `FAIL` | 19개 모드 · 4개 차원 · 4개 사유 |
| 2 | `finalize` | `FinalizeSpawnEvent` → `setCanceled(true)` + `setSpawnCancelled(true)` | 19개 모드 · 4개 차원 · 4개 사유 |
| 3 | 생략 = `POSITION` | `MobSpawnEvent.PositionCheck` → 결과 `FAIL` | **`kubejs:rrpg` 차원 전체(모든 몹)** · 5개 사유 |
| 4 | `finalize` | `FinalizeSpawnEvent` → `setCanceled(true)` + `setSpawnCancelled(true)` | **`kubejs:rrpg` 차원 전체(모든 몹)** · 5개 사유 |

규칙 1·2 (기존 그대로 유지 — 19개 RPG 모드):

- `"mod"`: 위 19개 네임스페이스 (InControl `mod` 검사는 엔티티 타입의 레지스트리 네임스페이스와 비교)
- `"dimension"`: `minecraft:overworld`, `minecraft:the_nether`, `minecraft:the_end`, `kubejs:rrpg`
- `"spawntype"`: `NATURAL`, `CHUNK_GENERATION`, `STRUCTURE`, `PATROL`
- `"result"`: `"deny"`

규칙 3·4 (2026-12-20 추가 — RRPG 차원 모든 몹):

- `"mod"` 조건 없음 → InControl 은 조건이 없는 항목을 거르지 않으므로 **모든 엔티티**에 적용된다
- `"dimension"`: `"kubejs:rrpg"` (단일 문자열. `GenericAttributeMapFactory` 가 `JSonTools.asArrayOrSingle` 로
  읽어 배열·단일 문자열 둘 다 받는다)
- `"spawntype"`: `NATURAL`, `CHUNK_GENERATION`, `STRUCTURE`, `PATROL`, **`REINFORCEMENT`**(증원)
- `"result"`: `"deny"`

`spawntype` 에 넣지 않은 사유는 통과한다 — **`COMMAND`(/summon) · `SPAWN_EGG`(스폰 알) ·
`SPAWNER`(몹 스포너) · `MOB_SUMMONED`(보스 소환수) · `BREEDING` · `BUCKET` · `DISPENSER` ·
`EVENT` · `CONVERSION` · `JOCKEY` · `TRIGGERED` · `TRIAL_SPAWNER`** 등.
그래서 *"따로 몹으로 만들기"* 는 그대로 가능하다. InControl 의 `spawntype` 은
`MobSpawnType.valueOf(대문자)` 로 읽으므로 1.21.1 에 실제로 있는 이름만 쓴다
(NATURAL, CHUNK_GENERATION, SPAWNER, STRUCTURE, BREEDING, MOB_SUMMONED, JOCKEY, EVENT,
CONVERSION, REINFORCEMENT, TRIGGERED, BUCKET, SPAWN_EGG, COMMAND, DISPENSER, PATROL, TRIAL_SPAWNER — 17종.
`REINFORCEMENT` 존재 확인, 1.21.1 에 `CUSTOM` 이라는 enum 값은 없다).

### 2-3. 2차 — KubeJS `pack/kubejs/server_scripts/RpgModSpawnBlock_Server_v1.js`

`EntityEvents.checkSpawn`(= NeoForge `FinalizeSpawnEvent`)에서 차원별로 나눠 취소한다.

- **`kubejs:rrpg` 차원** — 엔티티의 모드·종류와 무관하게 **모든 엔티티**가
  `NATURAL`·`CHUNK_GENERATION`·`STRUCTURE`·`PATROL`·`REINFORCEMENT` 사유이면 `event.cancel()`.
- **기본 월드 3종** — 기존과 같이 19개 네임스페이스 + `NATURAL`·`CHUNK_GENERATION`·`STRUCTURE`·`PATROL`
  일 때만 `event.cancel()` (바닐라 좀비·동물은 정상 스폰).
- 그 밖의 차원(`otherside` 등)은 건드리지 않는다.

- `EntityEvents.spawned`(= `EntityJoinLevelEvent`)는 쓰지 않는다. 그 이벤트는 스폰 사유가 없어
  `/summon` · 스폰 알 · 직접 소환까지 같이 취소되기 때문이다.
- `event.cancel()` 은 KubeJS `EventExit` 예외를 던지므로 try/catch 밖 마지막 문장에서 부른다
  (`Forge_Server_v9.js` v9-e 와 같은 이유).
- `level.dimension` 은 이 KubeJS 빌드에서 `'minecraft:overworld'` 문자열 프로퍼티로 읽는다
  (`Life_Server_v6.js` · `GraveWaypoint_Server_v1.js` 의 `levelDimId` 방식).

`RRPG_Server_v1.js` 는 다른 작업과 겹치지 않게 건드리지 않았다.

### 2-4. 왜 biome_modifier 데이터팩 비우기는 안 했나

`neoforge:add_spawns` 107개를 비우는 방식은 Cataclysm(`cataclysm:cataclysm_mob_spawns`) ·
Mowzie(`mowziesmobs:mowzie_mob_spawns`) · Aquamirae(`aquamirae:ice_maze`) · Naturalist
(`naturalist:add_animals`) · Royal Variations(`royalvariations:mob_spawns`) 같은 **커스텀 모디파이어**
때문에 JSON 만으로는 완전하지 않고, Golem Overhaul(바이옴 태그) 같은 코드 기반도 남는다.
InControl(POSITION+FINALIZE) + KubeJS checkSpawn 이 커스텀 모디파이어·코드 스폰까지 한 번에
거르고, 데이터팩 107개 파일을 새로 덮어쓸 필요가 없어 이 구성이 가장 깔끔하다.

## 3. 구조물 차단 — `pack/kubejs/data/<ns>/worldgen/structure_set/*.json`

원본 jar 의 `structure_set` JSON 에서 **`structures` 만 `[]` 로 비우고 `placement` 와 나머지 키는
그대로** 둔 덮어쓰기 파일 **92개** (기본 월드 오버월드·네더·엔드에 생성되는 구조물).

| 모드 | 비운 structure_set 수 |
|---|---|
| Born in Chaos | 31 |
| Legendary Monsters | 13 |
| L'Ender's Cataclysm | 11 |
| Cult of Azazel (`netherman`) | 9 |
| Aquamirae | 5 |
| Bosses'Rise (`block_factorys_bosses`) | 5 |
| Illager Invasion | 5 |
| It Takes a Pillage | 5 |
| Bosses of Mass Destruction | 4 |
| Mowzie's Mobs | 4 |

- `kubejs/data` 는 KubeJS 데이터팩으로 같은 경로의 모드 데이터를 덮는다(이미 `kubejs:rrpg`
  차원·바닐라 루트 테이블 덮어쓰기가 이 방식으로 동작 중).
- **Deeper and Darker 는 비우지 않았다**: `ancient_temples` 는 자체 차원 `otherside` 의
  `deeperdarker:deeplands` 바이옴 전용이라 기본 월드에는 생성되지 않는다. `otherside` 의
  구조물은 다른 차원이므로 그대로 둔다.
- `kubejs:rrpg` 차원은 `data/kubejs/dimension/rrpg.json` 의 `structure_overrides: []`(flat)
  이라 구조물 자체가 생성되지 않는다.
- **이미 생성된 청크에는 남는다** → 새 월드 또는 아직 탐험하지 않은 청크부터 적용된다.

## 4. 검증

- `KJ_PACK=work/Create_rrpg_nobase/pack/kubejs python3 audit_qa/run_all.py` → **ALL PASS (9/9)**
  (2026-12-20 RRPG 전체 몹 차단 갱신 후 재실행)
- `python3 rrpg_nobase_qa/run_qa.py` → **ALL PASS** — `spawn.json` 스키마·enum 검증
  (규칙 4개: 19개 모드 2개 + RRPG 전체 2개, spawntype 17종 enum 대조, REINFORCEMENT 포함,
  COMMAND·SPAWN_EGG·SPAWNER·MOB_SUMMONED 등 허용 사유 미포함) +
  `RpgModSpawnBlock_Server_v1.js` QuickJS 단위 테스트 34/34
  (RRPG 바닐라 좀비·소·RPG몹 NATURAL/CHUNK_GENERATION/STRUCTURE/PATROL/REINFORCEMENT → 차단,
   RRPG COMMAND/SPAWN_EGG/SPAWNER/MOB_SUMMONED/EVENT/BREEDING/BUCKET/TRIAL_SPAWNER → 허용,
   오버월드 바닐라 좀비·소 NATURAL·REINFORCEMENT → 허용, 오버월드 RPG몹 NATURAL·STRUCTURE → 차단,
   네더·엔드 RPG몹 차단/바닐라 허용, otherside 등 다른 차원 → 허용).
- 팩 전체 jar 169개(상위 모드 166 + JarJar 내장 107)의 `neoforge.mods.toml` 의존성 교차 검증
  → **필수 누락 0건**. 새 25개 jar 의 필수 의존성 모두 버전 범위 충족
  (geckolib 4.9.6 · curios 9.6.1+1.21.1 · cloth_config 15.0.140 · architectury 13.0.12 ·
  puzzleslib 21.1.66 · Resourceful Lib 3.0.12 · Resourceful Config 3.0.11 · Fragmentum 5.6.0 ·
  CERBON's API 1.3.0 · Lionfish 3.1 · extensibleenums 21.1.1(내장) · kotlinforforge 5.13.0).
  선택 의존성 누락은 easy_model_entities · lambdynlights_api · rei (모두 선택 항목).
- InControl `spawn.json` JSON 문법 + 스키마(허용 키 · spawntype 17종 대조 · 차원 4종 · 19개
  네임스페이스) 검증 통과. 구조물 덮어쓰기 92개는 원본과 바이트 단위 JSON 비교해 `structures`
  외 변경 없음 확인.

## 5. 유지보수 메모

새 RPG 모드를 추가할 때는 ① `pack/config/incontrol/spawn.json` 의 19개 모드 규칙 두 개(규칙 1·2)의 `mod` 목록
② `RpgModSpawnBlock_Server_v1.js` 의 `BLOCK_NS` ③ 구조물이 있으면 `worldgen/structure_set`
덮어쓰기(원본에서 `structures` 만 `[]`)를 함께 넣는다. 네임스페이스는 반드시 그 jar 의
`neoforge.mods.toml` 과 `assets/<ns>/lang` 으로 확인한다(modId 와 다른 경우가 있다).

- `spawn.json` 규칙 3·4 (`dimension: "kubejs:rrpg"`, `mod` 없음) 와 `RpgModSpawnBlock_Server_v1.js` 의
  RRPG 분기는 모드 목록과 무관하게 모든 엔티티를 막으므로 새 RPG 모드를 추가해도 고칠 필요가 없다.
- RRPG 에서도 소환수(`MOB_SUMMONED`)·이벤트(`EVENT`)·명령(`COMMAND`)·스폰 알(`SPAWN_EGG`)·스포너(`SPAWNER`)는
  통과하므로 “따로 몹으로 만들기”는 그대로 가능하다. `REINFORCEMENT` 는 RRPG 에서만 막는다
  (기본 월드 3종의 19개 모드 규칙은 기존 4종 사유 그대로 유지).
