> ⚠️ **2026-12-23 정리 (최신)** — 이 문서의 몬스터·NPC·탈것 모드 **22개 jar 와 안 쓰는 라이브러리 5개 jar 를 전부 제거**했다. 아래 목록은 2026-12-20 당시 기록이다. 제거 후 RRPG 구역 스폰·자체 버섯 몹 2종·숲 곰·숲 멧돼지는 [rrpg-custom-mobs.md](rrpg-custom-mobs.md) 참고.
> 2026-12-24 형락님 결정("아니야 다음에 저거만드는걸로하고 모드 빼버리자")으로 **L'Ender's Cataclysm 3.33(`split-mods` 조각) · `lionfishapi-3.1.jar` 를 완전히 제거**했으나(§17), 같은 날 형락님 지시("L'Ender's Cataclysm 3.33+lionfishapi 이모드 다시 넣어야할꺼같아" · "넣고 무기랑장비 못얻게하고")로 **`3ce6c54^` 원본 그대로 복원**했다 — **§17 상단 「🔁 복원됨」**. §16 의 구조물·스폰·조합법 차단에 더해 사망 드롭·루팅 테이블까지 차단해 다시 켜 둔 상태다.

# 📦 RPG 모드 21종 + 선행 5종 추가 · 자연 스폰·구조물 차단 (1차 19종 유지 + 2차 잔존 RpgMounts · Remnants: RPG Mobs)

NeoForge 1.21.1 / NeoForge 21.1.268 / KubeJS 2101.7.2 기준. 형락님 확정(2026-12-20)
**"1번 빼고, 2번 바이옴 안건드는걸로"** · **"기본 world에는 스폰하지 않게 하고
RRPG 월드에도 자연스폰 안하고 따로 몹으로 만들꺼야"** · **"응 우리꺼 빼고"**(RRPG 자체 몹 레벨링 제거,
Remnants: RPG Mobs 로 대체) · **"기본월드는 레벨안걸리게 가능하지?"** · **"Cataclysm: Spellbooks (+ M Iron's Spells 이건빼"**
· **"Cataclysm's Rise Mowzie's Cataclysm 이거도 빼"**

- 1차(25개 jar): RPG 모드 19항목(24개 jar) + 선행 라이브러리 5종 + Easy NPC Config UI 1개 — **현재 유지**
- 2차(8개 jar, 2026-12-20 00:22 `cataclysm_rise, cataclysm_spellbooks, mowzies_cataclysm, rpg-mobs, rpg-mounts` 요청):
  Cataclysm's Rise · Cataclysm: Spellbooks(+선행 AzureLib · Ace's Spell Utils · Iron's Spells 'n Spellbooks · Iron's Lib)
  · Mowzie's Cataclysm · RpgMounts. Remnants | RPG Mobs(`rpg-mobs`)는 이때 제외했다가(근거는 6-2)
  형락님이 우리 자체 레벨링을 빼고 넣기로 정해 **3차로 추가**(7장)
- 3차(1개 jar, 2026-12-20): **Remnants: RPG Mobs 3.3.0** — RRPG_Server_v1.js 자체 몹 레벨링(Lv.1~10) 제거 후 단독 레벨링 담당
- **2차분 중 7개 jar 제거(2026-12-20 "Cataclysm: Spellbooks (+ M Iron's Spells 이건빼" · "Cataclysm's Rise Mowzie's Cataclysm 이거도 빼")**:
  Cataclysm: Spellbooks · Iron's Spells 'n Spellbooks · Cataclysm's Rise · Mowzie's Cataclysm 과 선행 AzureLib ·
  Ace's Spell Utils · Iron's Lib 를 빼고, **2차분은 `remnant_mobs`(Remnants: RPG Mobs) · `rpgmounts`(RpgMounts) 2개만 남았다**(8장).
  그 결과 RPG 모드 **19(1차) + 1(RpgMounts) + 1(Remnants) = 21종**, 자연 스폰 차단 네임스페이스 **19개**(1차 그대로),
  구조물 차단 덮어쓰기 **92개**(1차 그대로), 선행 라이브러리도 **1차 5종(+Easy NPC Config UI) 그대로**
- 4차(1개 jar, 2026-12-20): **Creatures and Beasts: Continued 1.7.20** (`CNB-1.21.1-neoforge-1.7.20.jar`, modId `cnb`,
  CurseForge 프로젝트 1197295 · 파일 9839778, 선행 geckolib [4.8.3,) — 팩 4.9.6 충족) — 초원 갈색 포자쟁이
  (`cnb:sporeling` + `SporelingType:"cnb:brown_overworld"`) 전용. 기본 월드 자연 스폰 차단 네임스페이스에 `cnb` 추가(19→20개),
  ko_kr 98항목은 `pack/kubejs/assets/cnb/lang/ko_kr.json` 으로 자체 번역(모드에 ko_kr 없음)
- 제외: Saint's Dragons(1.20.1 전용), Alex's Caves(+Citadel/CodxLib),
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
- 1차 25개 파일 모두 Modrinth 공식 파일명·sha1 과 일치 확인.
- **Cataclysm jar 만 조각으로 분할** — `L_Ender's Cataclysm 1.21.1-3.33.jar`(73,375,667바이트)는
  GitHub 푸시 요청 크기 제한(약 50~64MB) 때문에 Git 에 통째로 올릴 수 없어
  `pack-builder/split-mods/cataclysm-3.33.jar.part1~3`(25MB + 25MB + 23.4MB)으로 나눠 두었다.
  `pack-builder/build_pack.py` 가 저장소의 `pack` 폴더를 빌드할 때 jar 가 없으면 세 조각을
  이어 붙여(sha256 `371956d0c2e3b56729ee93b955e936875d210e372fe734cdb74326d89ef79875`,
  sha1 `f0310277167c82fd16a5c2bab220b5c5c262f133` 검증) **pack.zip 안에는 원래 jar 파일 하나**
  (`mods/L_Ender's Cataclysm 1.21.1-3.33.jar`)로 넣는다. 릴리즈 워크플로(release.yml)는 그대로
  `build_pack.py pack ...` 을 실행하므로 추가 설정 없이 동작한다. 다른 인스턴스 폴더를 빌드할 때는
  조각을 끼워 넣지 않는다.

### 1-2. 2차·3차 추가 jar (`pack/mods/`, 현재 2개 — 2차분 잔존)

| 모드 | 파일 | modId | 비고 |
|---|---|---|---|
| RpgMounts for servers | `rpgmounts-0.9.5.jar` | `epicka` | SirDrake2. **엔티티·월드젠 없음** — 탈것 유틸리티(아이템 5종 · `/rpgmounts` 명령 · 키바인드 3종). modId ≠ 이름 |
| Remnants: RPG Mobs (3차) | `remnant_mobs-neoforge-1.21.1-3.3.0.jar` | `remnant_mobs` | NightBeam Studio. **엔티티·구조물·바이옴 없음** — 모든 적대 몹에 레벨·등급·특성·이름표 부여. CurseForge 공식 파일(sha1 `f320894acfbfa34037076fa96c17daec179e52a7`). 기본 월드는 `pack/config/remnant_mobs/levels.json` 밴드 0..0 으로 제외(7장) |

- **제거된 2차 jar 7개(8장)**: `cataclysm_spellbooks-1.1.15-1.21.jar`(Cataclysm: Spellbooks) ·
  `irons_spellbooks-1.21.1-3.16.5.jar`(Iron's Spells 'n Spellbooks) · `irons_lib-1.21.1-2.5.0.jar`(Iron's Lib) ·
  `aces_spell_utils-1.2.7.5-1.21.1.jar`(Ace's Spell Utils) · `azurelib-neo-1.21.1-3.2.12.jar`(AzureLib) ·
  `cataclysm_rise-1.1.3.jar`(Cataclysm's Rise) · `mowzies_cataclysm-1.2.2.jar`(Mowzie's Cataclysm).
  세 라이브러리(`azurelib`·`aces_spell_utils`·`irons_lib`)를 쓰는 다른 모드도, 제거한 두 연결 모드를 쓰는 다른 모드도
  팩에 없다(전체 jar 의존성·클래스 참조 교차 검증).
- 1차 19종 + 선행 5종(+Easy NPC Config UI)은 그대로다. 남은 2차분 2개(RpgMounts·Remnants)는 Modrinth/CurseForge 공식 파일과 sha1 일치, 25MB 미만이라 조각 분할 없음. L'Ender's Cataclysm 은 1차의 `pack-builder/split-mods/cataclysm-3.33.jar.part1~3` 그대로.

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

- 2차로 넣었다가 8장에서 제거한 `cataclysm_spellbooks`(엔티티 키 33개) · `irons_spellbooks`(엔티티 키 95개)는
  목록에서도 빠졌다 → **19개 네임스페이스**(1차 그대로).
- `epicka`(RpgMounts) · `remnant_mobs`(Remnants)는 엔티티 타입을 등록하지 않아 `spawn.json`·`BLOCK_NS` 에 넣지 않는다.
  (2차분이던 `cataclysm_rise` · `mowzies_cataclysm` 도 엔티티가 없었고 8장에서 jar 자체가 제거됐다.)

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

규칙 1·2 (19개 RPG 모드 — 1차 19종 그대로, 2차 추가분 2개는 8장에서 제거):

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
그대로** 둔 덮어쓰기 파일 **92개** (1차 92개, 기본 월드 오버월드·네더·엔드에 생성되는 구조물).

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

- **2차 Iron's Spells 덮어쓰기 9개는 제거됨(8장)**: `pack/kubejs/data/irons_spellbooks/worldgen/structure_set/`
  (`ancient_battleground` · `catacombs` · `citadel` · `evoker_fort` · `ice_spider_den` · `impaled_icebreaker` ·
  `mangrove_hut` · `mountain_tower` · `pyromancer_tower`) 디렉터리째 삭제 — 모드 jar 를 뺐으므로 차단할 구조물도 없다.
- **2차 잔존분은 structure_set 없음**: `epicka`(RpgMounts) · `remnant_mobs`(Remnants) 모두 구조물·월드젠 데이터가 없다.
  (2차분이던 Cataclysm's Rise · Mowzie's Cataclysm 은 구조물을 추가하지 않고 기존 Bosses'Rise·Mowzie·Cataclysm 구조물을
  가리키는 '구조물 위치 눈' 아이템만 더하는 모드였는데, 8장에서 jar 자체를 제거했다.)
- (2차 추가 당시 기록) Iron's Spells 는 `neoforge:add_features` 미스릴 광석·자체 차원
  `irons_spellbooks:pocket_dimension` 도 더했으나, 모드 jar 와 함께 모두 사라졌다.

- `kubejs/data` 는 KubeJS 데이터팩으로 같은 경로의 모드 데이터를 덮는다(이미 `kubejs:rrpg`
  차원·바닐라 루트 테이블 덮어쓰기가 이 방식으로 동작 중).
- **Deeper and Darker 는 비우지 않았다**: `ancient_temples` 는 자체 차원 `otherside` 의
  `deeperdarker:deeplands` 바이옴 전용이라 기본 월드에는 생성되지 않는다. `otherside` 의
  구조물은 다른 차원이므로 그대로 둔다.
- `kubejs:rrpg` 차원은 `data/kubejs/dimension/rrpg.json` 의 `structure_overrides: []`(flat)
  이라 구조물 자체가 생성되지 않는다.
- **이미 생성된 청크에는 남는다** → 새 월드 또는 아직 탐험하지 않은 청크부터 적용된다.

## 4. 검증

- *(2차 추가 당시 기록 — 이후 8장 제거로 21→19 ns·101→92 structure_set·177→172 jar 로 바뀜. 현재 수치는 8-4)*
- `KJ_PACK=work/Create_rpgmods/pack/kubejs python3 audit_qa/run_all.py` → **ALL PASS (9/9)**
  (2차 추가 후 재실행 — rhino parse / redecl / block-scope / lint / events / ids / channels /
  load smoke client 54파일·server 53파일 0 fail)
- `REPO=work/Create_rpgmods python3 rpgmods5_qa/run_qa.py` → **ALL PASS**
  - InControl `spawn.json`: 규칙 4개(21개 모드 규칙 2개 + RRPG 전체 규칙 2개) · spawntype 17종 enum 대조 ·
    차원 4종 · 21개 네임스페이스 검증
  - `RpgModSpawnBlock_Server_v1.js` QuickJS 단위 테스트 **37/37 통과** — 오버월드·네더·엔드의
    `irons_spellbooks`·`cataclysm_spellbooks` NATURAL/STRUCTURE/PATROL → 차단, COMMAND·SPAWN_EGG·
    MOB_SUMMONED → 허용, 바닐라·관계없는 모드 → 허용, RRPG 차원 전체 → 차단,
    `irons_spellbooks:pocket_dimension`·`otherside` 등 다른 차원 → 허용
  - Iron's Spells `structure_set` 덮어쓰기 9개: 원본 jar JSON 과 파싱 비교해 `structures=[]` 외
    `placement`·키 변경 없음, 파일 목록 일치, 다른 새 jar 에 `structure_set` 없음
  - 팩 전체 jar **177개**(가상 Cataclysm 포함) · 상위 modId **256개** 의존성 교차 검증 →
    **필수 누락 0건 · modId 중복 0건**. 2차 새 8개 jar 필수 의존성 모두 버전 범위 충족:
    neoforge 21.1.268 · azurelib 3.2.12 · aces_spell_utils 1.2.7.5-1.21.1 · cataclysm 3.33 ·
    mowziesmobs 1.8.2 · geckolib 4.9.6 · playeranimator 2.0.4+1.21.1 · curios 9.6.1+1.21.1 ·
    irons_lib 1.21.1-2.5.0. WARN 1건: `irons_lib` 의 geckolib 표기 `4.9.3` 은 브래킷 없는 soft 요구
    (설치 4.9.6, 로드 차단 아님 — 팩 기존 모드 Legendary Monsters 의 neoforge `1.20.1,1.21.1` 과 같은 형식)
  - 새 jar 8개 sha1 이 Modrinth 공식 파일과 일치, 엔티티 키 `irons_spellbooks` 95개 ·
    `cataclysm_spellbooks` 33개 확인
- 1차 검증 기록은 이전 커밋(`7618387`·`1bfe6ea`)의 `rrpg_nobase_qa/run_qa.py` 결과(34/34)와 동일하며,
  2차 추가 후 위 두 스크립트로 재확인했다.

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

## 6. 2차 추가 (2026-12-20 00:22 요청 5종) — *추가 당시 기록*

> ⚠️ 후속 요청 **"Cataclysm: Spellbooks (+ M Iron's Spells 이건빼"** · **"Cataclysm's Rise Mowzie's Cataclysm 이거도 빼"** 로
> 아래 2차분 중 Cataclysm: Spellbooks · Iron's Spells 'n Spellbooks · Cataclysm's Rise · Mowzie's Cataclysm 과
> 선행 3종(AzureLib · Ace's Spell Utils · Iron's Lib) = 7개 jar 는 **8장에서 제거**했다(남은 2차분: RpgMounts · Remnants).
> 이 장은 2차 추가 당시의 조사·검증 기록으로 남긴다(현재 구성은 1장·2~3장·8장 기준).

| 요청 이름 | 정식 이름 · 버전 · 배포처 | 1.21.1 NeoForge | modId | 결과 |
|---|---|---|---|---|
| `cataclysm_rise` | Cataclysm's Rise 1.1.3 · CyberRat2 (Modrinth `cataclysms-rise`, CurseForge 1553375) | ✅ | `cataclysm_rise` | **추가** |
| `cataclysm_spellbooks` | Cataclysm: Spellbooks 1.1.15-1.21 · StarOcean / Ace The Eldritch King (Modrinth `cataclysm-spellbooks`) | ✅ | `cataclysm_spellbooks` | **추가** + 선행 4종 |
| `mowzies_cataclysm` | Mowzie's Cataclysm 1.2.2 · CyberRat2 (Modrinth `mowzies-cataclysm`) | ✅ | `mowzies_cataclysm` | **추가** |
| `rpg-mobs` | Remnants: RPG Mobs 3.3.0 · NightBeam Studio (CurseForge `remnants-rpg-mobs`, 프로젝트 1088344 · 파일 10351387) | ✅ (jar 확인) | `remnant_mobs` | **제외** (6-2) |
| `rpg-mounts` | RpgMounts for servers 0.9.5 · SirDrake2 (Modrinth `epicka-rpgmounts-for-servers`, CurseForge `epicka-rpgmounts-for-servers`) | ✅ | `epicka` (이름 ≠ modId) | **추가** |

### 6-1. 추가한 4종 + 선행 4종 = 8개 jar

- **Cataclysm's Rise · Mowzie's Cataclysm** — 엔티티·구조물·바이옴을 추가하지 않는 소형 연결 모드.
  구조물 위치 아이템 5종/4종 + 레시피 + `worldgen/structure` 태그(Bosses'Rise 5종: `dragon_tower` ·
  `underworld_arena` · `kraken_ship` · `sandworm_nest` · `yeti_hideout` / Mowzie 4종: `wrought_chamber` ·
  `frostmaw_spawn` · `monastery` · `umvuthana_grove`)뿐이다. 대상 구조물은 이미 1차에서 차단돼
  새 월드에서는 아이템이 찾아갈 구조물이 없다(3장 메모). 스폰 차단 목록에 추가할 네임스페이스 없음.
- **Cataclysm: Spellbooks** — Cataclysm × Iron's Spells 통합 모드(방어구 세트·주문서·주문·소환수).
  Modrinth 필수 의존성 4개를 모두 충족하도록 선행을 함께 넣었다: `azurelib-neo-1.21.1-3.2.12.jar`,
  `aces_spell_utils-1.2.7.5-1.21.1.jar`, `irons_spellbooks-1.21.1-3.16.5.jar`, `irons_lib-1.21.1-2.5.0.jar`.
  Cataclysm 3.33 은 1차의 `pack-builder/split-mods/cataclysm-3.33.jar.part1~3` 로 이미 팩에 있다.
  엔티티 네임스페이스 `cataclysm_spellbooks` 를 기본 월드 차단 목록에 추가했다(자연 스폰 데이터는 없음).
- **Iron's Spells 'n Spellbooks 3.16.5** — 마법 모드(엔티티 95키, 네임스페이스 `irons_spellbooks`).
  자연 스폰은 `necromancer`(`neoforge:add_spawns`, 오버월드)뿐이고 나머지는 구조물·스포너·소환수 →
  네임스페이스 차단으로 전부 거르고, 구조물 9개는 `structure_set` 덮어쓰기로 막았다. geckolib 4.9.6 ·
  playeranimator 2.0.4+1.21.1 · curios 9.6.1+1.21.1 이미 팩에 있음. Iron's Lib 2.5.0 은 geckolib `4.9.3`
  soft 표기(4.9.6 설치, 로드 차단 아님).
- **Ace's Spell Utils · AzureLib · Iron's Lib** — 라이브러리(엔티티 타입 등록 없음).
- **RpgMounts for servers 0.9.5 (`epicka`)** — 서버용 탈것 유틸리티. 엔티티 타입을 등록하지 않으므로
  스폰 차단 목록 추가 없음, 월드젠 없음. 기존 엔티티를 탈것으로 쓰게 해 주는 아이템 5종
  (`epicka:namer_item` · `mounter_item` · `mount_boost_item` · `mount_super_boost_item` 등) + `/rpgmounts ...`
  OP 명령 + 키바인드 3종(Open Menu · Quick Mount · Dismount). 클라이언트·서버 모두 설치 필요, 플레이어
  탈것 데이터는 `config/epicka/` 에 저장. 키바인드가 팩 단축키(`G`/`P`/`J`/`H`/`` ` ``/`T`)와 겹치면
  각 플레이어가 조작 설정에서 바꿀 수 있다.

### 6-2. 2차 때 제외 → 3차에 추가 — Remnants | RPG Mobs (`rpg-mobs`) 3.3.0

호환 자체는 됐다: CurseForge 공식 파일 `remnant_mobs-neoforge-1.21.1-3.3.0.jar`(577,374B, sha1
`f320894acfbfa34037076fa96c17daec179e52a7`, 파일 10351387), modId `remnant_mobs`, 필수 `neoforge [21.1.268,)`
(설치 21.1.268) · `minecraft [1.21.1,1.21.2)`. 필수 선행 없음(`rpg_attribute_system [4.0,)` 선택,
구버전 `rpgmoblevelingsystem` 과 incompatible). 새 엔티티 타입·구조물·월드젠도 없다.

제외한 근거 — 이 모드는 새 몹을 추가하는 모드가 아니라 **모든 적대 몹에 레벨(1~60)·등급
(Veteran/Elite/Champion/Remnant)·특성 16종·추가 드랍을 부여하는 전역 레벨링 모드**다.

1. **RRPG 차원 이중 스케일링**: `MobMixin` 이 `Mob.finalizeSpawn` 에서 스탯을 배수로 올리고,
   `kubejs:rrpg` 는 `levels.json` 기본 밴드(1~60)에 들어가 적용된다. 팩의 `RRPG_Server_v1.js` 도
   같은 차원에서 `EntityEvents.spawned`(EntityJoinLevelEvent)로 거리 기반 Lv.1~10 스탯을 다시 곱하고
   커스텀 이름(`[Lv.N]`)을 씌우므로 이중 스케일링·이름/플레이트 겹침이 생긴다.
2. **기본 월드(생활 월드) 변경**: 바닐라 좀비·스켈레톤 등이 거리·시간·깊이에 따라 레벨 1~60·등급·
   특성(예: 죽으면 폭발하는 Volatile, 블링크 등)·추가 드랍을 얻는다. 팩은
   “생활 월드(오버월드 등)에서는 스탯 보너스·몹 레벨 보정을 전부 끄고”(`RRPG_Server_v1.js` 27행)
   기본 월드 바닐라 몹을 유지하는 설계라 맞지 않는다.
3. **차원 한정 설정 불가**: `levels.json` 은 전역 on/off 와 `mobs.exclude`(엔티티 id·태그·네임스페이스
   단위)만 있어 “`kubejs:rrpg` 에서만 켜기” 같은 차원 제한이 없다(`difficulty.json` 의
   `exclude_dimensions` 는 3.1 난이도 엔진 전용). 이벤트 밤(Grim Vigil — 사냥꾼 웨이브 소환)도 신규
   설치 기본값이 켜짐이고 기본 차원이 오버월드다.
4. Modrinth 에서는 검색 비노출(moderator withheld) 상태라 CurseForge 에서만 받을 수 있었다.

그래서 이때는 제외했다. 같은 날 형락님이 **"응 우리꺼 빼고"** 로 (b) 방향을 정하고, 이어서 **"기본월드는 레벨안걸리게 가능하지?"** 를 물어 **7장처럼 3차 추가**했다(자체 레벨링 제거 + 기본 월드 밴드 0..0 + 잔여 데이터 정리).

## 7. 3차 추가 — Remnants: RPG Mobs 3.3.0 (`rpg-mobs`) + RRPG 자체 몹 레벨링 제거 (2026-12-20)

형락님 확정: **"응 우리꺼 빼고"**(RRPG 자체 레벨링 제거, Remnants 추가) · **"기본월드는 레벨안걸리게 가능하지?"**

### 7-1. 추가한 jar (1개)

- **Remnants: RPG Mobs 3.3.0** — `pack/mods/remnant_mobs-neoforge-1.21.1-3.3.0.jar` (577,374B, sha1
  `f320894acfbfa34037076fa96c17daec179e52a7` = CurseForge 공식 파일 10351387 과 일치). modId `remnant_mobs`.
  필수 `neoforge [21.1.268,)` · `minecraft [1.21.1, 1.21.2)`, 선택 `rpg_attribute_system [4.0,)`(미설치 — 없어도 동작),
  구버전 `rpgmoblevelingsystem` incompatible. **엔티티 타입·구조물·월드젠 데이터 없음** → `spawn.json`·
  `RpgModSpawnBlock_Server_v1.js`·`structure_set` 차단 목록은 그대로(변경 없음). 25MB 미만이라 조각 분할 없음.

### 7-2. `RRPG_Server_v1.js` 자체 몹 레벨링 제거

거리 기반 몹 레벨(Lv.1~10) 부여·체력/공격력 스탯 배수 스케일링·커스텀 이름 `[Lv.N]`·`EntityEvents.spawned` 훅만
깔끔히 제거했다. 나머지(지형 생성·명령어·복귀 좌표·구간 액션바 안내·시작 섬/안전지대 보호·공허 구제·PvP 차단·
섬 파괴/폭발 차단·`RRPG_Continent_Server_v1.js` 연계)는 그대로다.

- **제거**: `rrpgMobLevelAt` · `rrpgHealthScale` · `rrpgAttackScale` · `rrpgLevelColor` · `rrpgPrettyId` ·
  `rrpgMobBaseName` · `rrpgColoredLevelName` · `rrpgIsAlreadyLeveled` · `rrpgGetAttrBase` · `rrpgSetAttrBase` ·
  `rrpgApplyMobLevel` · `rrpgAttrClass`/`rrpgAttrHolder` · `rrpgOnEntitySpawned` 와 `EntityEvents.spawned` 등록,
  `RRPG_LEVEL_KEY`/`RRPG_LEVELED_KEY`/`RRPG_MOB_NAMES`/`RRPG_ATTRIBUTES_CLASS` 상수.
- **유지**: 광장 적대 몹 스폰 차단(`EntityEvents.checkSpawn` → `rrpgShouldBlockSpawn`, `rrpgInSafeZone` 이
  대륙 스크립트의 테마 섬 마을 안전지대까지 포함) · 20틱마다 광장 정리(`rrpgSweepPlaza`) · 구간 안내 문구/표지판의
  '권장 Lv.1~3 / 4~7 / 8~10'(고정 안내 문구로만 유지) · `RRPG_HOSTILE_IDS`/`RRPG_BOSS_IDS`/`rrpgIsHostile`(스폰 차단·정리 판정용).
- `global.RRPGWorld.srv` 연계(`isInSafeZone`·`rescueTarget`)는 그대로, `srv.mobLevelAt` 다리는 대륙 스크립트에 남아 있지만
  이 스크립트가 더 이상 부르지 않는다(대륙 스크립트 파일은 건드리지 않음).
- 머리 주석·`docs/rrpg.md`·`docs/rrpg-continent.md` 를 **"몹 레벨링은 Remnants: RPG Mobs 담당"** 으로 정리.

### 7-3. `pack/config/remnant_mobs/` — 기본 월드 레벨 제외 (`levels.json` 밴드 0..0)

jar 바이트코드(`LevelsConfig`·`Threat`·`MobLeveler`·`Stats`·`RanksConfig`·`DifficultyConfig`·`EventsConfig`·
`HuntersMoon`·`RemnantsConfig`)를 직접 확인해 정했다.

| 파일 | 내용 | 이유 |
|---|---|---|
| `levels.json` | 모드 기본값 그대로 + `dimensions` 에서 `minecraft:overworld`·`minecraft:the_nether`·`minecraft:the_end` 를 `{"min":0,"max":0,"distance_scale":0.0}`, `kubejs:rrpg` 를 `{"min":1,"max":60,"distance_scale":1.0}`, `remnant_bosses:eclipsed_realm` 30..100 유지 | `LevelsConfig` 에 차원 on/off 스위치는 없고 **차원별 밴드(min~max)** 만 있다. `Threat.at` 은 `band(dim)` 으로 레벨을 `Mth.clamp(level, min, max)` 하므로 밴드 0..0 이면 **항상 Lv.0** → 등급 `rollRank` 은 모든 등급 `min_level`(Veteran 1 / Elite 8 / Champion 15 / Remnant 30) 미만이라 항상 Common → 특성 롤 없음 → `Stats.amount(rule, 0)` 이 additive/percent/multiplicative 모두 0 → **속성 모디파이어 없음**, 커스텀 이름 없음, 경험치 배율 1.0, 추가 롤 0, `Remnant Shards` 0개, Hunter's Moon +5 도 0..0 클램프 |
| `difficulty.json` | `enabled:false` + `exclude_dimensions` 에 기본 월드 3종 포함(기본 `#remnant_mobs:no_difficulty` 유지) | 3.1 난이도 엔진(gear/played/depth/distance) 은 `exclude_dimensions` 로 차원 제외가 가능하지만, RRPG 는 3.0 공식(기본 밴드 1~60 · 거리/시간/깊이)을 그대로 쓰도록 전체 off. 나중에 RRPG 만 켜려면 `enabled:true` 로 바꾸면 된다(기본 월드 3종은 exclude 목록에 이미 있음) |
| `events.json` | `enabled:false`, `grim_vigil.enabled:false`, `grim_vigil.dimensions:[]` | Grim Vigil 기본값은 켜짐 + `dimensions:["minecraft:overworld"]` → 생활 월드에 10일마다(7일차부터, 50%) 사냥꾼 웨이브 3×3 이 오므로 껐다. RRPG 에서 열려면 `events.enabled:true`, `grim_vigil.enabled:true`, `dimensions:["kubejs:rrpg"]` |

- `RemnantsConfig.load` 의 `isFreshInstall`: `config/remnant_mobs/levels.json` 이 이미 있으면 `fresh=false` → 3.1 신규 시스템
  (`difficulty`·`events`·`progression`·`elites`·`loot`) 은 모드 자체 규칙으로 꺼진 상태로 생성된다(우리가 명시한 3개 파일과 같은 결과).
  `progression`(Vital Ember·추가 하트)·`elites`(등급 오라·보스바)·`loot`(Mob LootBags·빔) 은 쓰지 않는다.
- `client.json` 은 넣지 않았다(기본값 `nameplates.common_distance:12` 유지). RRPG 차원 Common 몹 이름표를 그대로 쓰기 위해서다.
- **남는 것 · 안 남는 것**: 기본 월드 몹은 Lv.0 Common — 스탯/등급/특성/이름/드랍/경험치 변화 **없음**. 다만 Remnants 는
  Lv.0 몹에도 `MobData`(태그 `remnant_mobs:data|…`)를 붙이고 12칸 안에서 `0 좀비` 이름표를 그리므로, 그 잔여 데이터만
  `RemnantMobs_DefaultWorldCleanup_Server_v1.js` 가 지운다(7-4).
- **Hunter's Moon**: `levels.json hunters_moon.enabled` 는 전역(기본 true). 기본 월드에서는 레벨 +5 가 0..0 으로 클램프돼
  효과가 없지만, 보름달 밤 타이틀/채팅/소리 안내는 전역으로 뜬다. 완전히 끄려면 `levels.json` 의 `hunters_moon.enabled` 를 `false` 로
  (그러면 RRPG 의 Hunter's Moon 도 함께 꺼진다).

### 7-4. `RemnantMobs_DefaultWorldCleanup_Server_v1.js` — 기본 월드 잔여 데이터 제거

- 저장 방식: `MobMixin` 이 Mob 에 붙인 전용 필드 `remnants$state`(MobState) + 엔티티 태그
  (`remnant_mobs:data|…`, `remnant_mobs.<rank>`, `remnant_mobs.trait.<trait>`) + 속성 모디파이어 id
  `remnant_mobs:level`/`remnant_mobs:rank`/`remnant_mobs.<trait>`. **persistentData·Attachment 가 아니다.**
- 적용 시점: `LivingEntityMixin.tick` → 몹 첫 틱에 `MobLeveler.firstTick` (MobState.checked=false 일 때).
  `EntityEvents.spawned`(EntityJoinLevelEvent)는 그보다 먼저라 그 자리에서 되돌릴 수 없다.
- 그래서 `EntityEvents.spawned`(디스크 로드 몹에도 발생 — `loadedFromDisk` 플래그 확인)에서 기본 월드 3종의 Mob 을
  대기열에 넣고, `ServerEvents.tick` 마다 태그가 붙었는지 확인한 뒤 `MobLeveler.reset(Mob)` 을 부른다.
  `reset` 은 공개 정적 메서드로 태그 제거 · `Stats.clear` · `MobState.data=null` · `RemnantBars.remove` ·
  `Network.syncMob(빈 payload)` 를 하고 `checked` 는 유지하므로 같은 몹에 다시 적용되지 않는다.
- 호출이 실패해도(모드 업데이트 등) 밴드 0 이 이미 스탯·등급을 막고 있어 피해는 "0 이름표 잔존" 뿐이다. 모든 호출은 try/catch.
- 범위: 기본 월드 3종의 Mob 만. RRPG 차원·기타 차원은 건드리지 않는다.

### 7-5. 검증

- `KJ_PACK=work/Create_rrpg_remnants/pack/kubejs python3 audit_qa/run_all.py` → **ALL PASS (9/9)**
- `KJS_REPO=work/Create_rrpg_remnants/pack/kubejs python3 rrpg_qa/run_qa.py` → **ALL PASS**
  (자체 레벨링 제거 반영: `rrpgMobLevelAt`·스케일 함수·`EntityEvents.spawned` 훅이 없음을 정적 검사로 고정,
  광장 스폰 차단·정리·구간 안내·보호·복귀 좌표·월드 생성은 그대로 통과)
- `KJS_REPO=work/Create_rrpg_remnants/pack/kubejs python3 rrpg_continent_qa/run_qa.py` → **ALL PASS**
- `python3 remnants_qa/run_qa.py` → **ALL PASS**
  - jar sha1 · 팩 전체 jar **178개**(176 `pack/mods` + 가상 Cataclysm + Remnants) 의존성 교차 검증(필수 누락 0 · modId 중복 0)
  - `levels.json` 등 설정: 모드 기본 구조 키 전부 포함 · 기본 월드 3종 밴드 0..0 · `kubejs:rrpg` 1..60 · `difficulty`/`events` off
  - Remnants 바이트코드 상수 대조(기본 밴드·등급 `min_level`·`percent`/`additive` 속성 규칙·`percent` 모드 0 레벨 시 0)
  - `RemnantMobs_DefaultWorldCleanup_Server_v1.js` QuickJS 단위 테스트 — 기본 월드 몹 대기열 등록, 첫 틱 후 `MobLeveler.reset` 호출,
    RRPG 차원·비-Mob·플레이어·죽은 몹 제외, 클래스 로드 실패 시 무해 통과, 대기열 상한·수명
- 미검증: 이 환경에서 실제 NeoForge 서버를 기동해 Remnants 런타임(클라이언트 이름표 포함)을 눈으로 확인하지는 못했다.
- (7-5 의 178개 jar·의존성 수치도 3차 시점 기록 — 8장 제거 후 173개. 현재 수치는 8-4)

## 8. 2차분 7개 jar 제거 — Cataclysm: Spellbooks · Iron's Spells 'n Spellbooks · Cataclysm's Rise · Mowzie's Cataclysm (+선행 3종) (2026-12-20)

형락님 요청: **"Cataclysm: Spellbooks (+ M Iron's Spells 이건빼"** · **"Cataclysm's Rise Mowzie's Cataclysm 이거도 빼"**

### 8-1. 제거한 jar 7개 (`pack/mods/`)

| 제거 파일 | modId | 원래 역할 |
|---|---|---|
| `cataclysm_spellbooks-1.1.15-1.21.jar` | `cataclysm_spellbooks` | Cataclysm: Spellbooks (Cataclysm × Iron's Spells 통합) |
| `irons_spellbooks-1.21.1-3.16.5.jar` | `irons_spellbooks` | Iron's Spells 'n Spellbooks |
| `irons_lib-1.21.1-2.5.0.jar` | `irons_lib` | Iron's Spells 필수 라이브러리 |
| `aces_spell_utils-1.2.7.5-1.21.1.jar` | `aces_spell_utils` | Iron's Spells 애드온 API |
| `azurelib-neo-1.21.1-3.2.12.jar` | `azurelib` | Cataclysm: Spellbooks 선행 애니메이션 라이브러리 |
| `cataclysm_rise-1.1.3.jar` | `cataclysm_rise` | Cataclysm's Rise (구조물 위치 아이템 5종 + 레시피) |
| `mowzies_cataclysm-1.2.2.jar` | `mowzies_cataclysm` | Mowzie's Cataclysm (구조물 위치 아이템 4종 + 레시피) |

- **다른 모드가 쓰지 않는 것 확인**: 팩 전체 jar 의 `neoforge.mods.toml`(모든 의존성 type) 을 스캔한 결과
  `azurelib`·`aces_spell_utils` 를 요구하는 모드는 `cataclysm_spellbooks`(같이 제거), `irons_lib` 를 요구하는
  모드는 `irons_spellbooks`(같이 제거) 뿐이었다. `cataclysm_rise`·`mowzies_cataclysm` 을 요구하는 모드는 없었고(둘은
  각각 L'Ender's Cataclysm 3.33 · Mowzie's Mobs 1.8.2 를 참조하는 소형 연결 모드였으며, 원본 모드들은 1차 그대로 유지),
  두 jar 명칭·클래스 참조도 남은 jar 어디에도 없다.
- 나머지 모드 중 클래스 상수풀에 제거된 5개 모드 패키지(`mod/azure/azurelib`, `io/redspace/ironslib`,
  `io/redspace/ironsspellbooks`, `net/acetheeldritchking/aces_spell_utils`, `net/acetheeldritchking/cataclysm_spellbooks`)
  이름이 나오는 것은 **Iceberg 1.3.3**(`azurelib`·`azurelibarmor` 호환 mixin 8개)와 **ImmediatelyFast 1.6.15**
  (`irons_spellbooks` 호환 mixin 1개) 둘뿐인데, 둘 다 `mixin plugin`(`MixinConfig`·`ImmediatelyFastMixinPlugin`)이
  모드 존재 여부를 보고 선택 등록하는 **옵션 호환용**이라 toml 의존성도 없고 해당 모드가 없으면 로드되지 않는다
  (이 두 jar 는 azurelib·irons_spellbooks 추가 전부터 팩에 있었다).
- **남은 2차분**: `rpgmounts-0.9.5.jar`(`epicka`) · `remnant_mobs-neoforge-1.21.1-3.3.0.jar`(`remnant_mobs`).
  1차 RPG 모드 19종 + 선행 5종(+Easy NPC Config UI)은 그대로다.

### 8-2. 함께 지운 데이터·목록

- `pack/kubejs/data/irons_spellbooks/` (구조물 차단 `worldgen/structure_set/*.json` 9개) 디렉터리째 삭제 → 구조물 차단 덮어쓰기 **101 → 92개**(1차 그대로).
- `pack/config/incontrol/spawn.json` 규칙 1·2(기본 월드 3종) `mod` 목록에서 `cataclysm_spellbooks` · `irons_spellbooks` 제거 → **21 → 19개**(`cataclysm_rise`·`mowzies_cataclysm` 은 원래 엔티티가 없어 목록에 없었음).
- `pack/kubejs/server_scripts/RpgModSpawnBlock_Server_v1.js` `BLOCK_NS` 에서 같은 2개 제거 → **19개**. 주석도 19개·제거 내역으로 정리.
- `Remnants`·`RRPG_Server_v1.js`·`pack/config/remnant_mobs/*` 는 그대로(7장).

### 8-3. 제거 후 구성

- 팩 jar: `pack/mods/` **170개** + `split-mods/` 가상 Cataclysm(`L_Ender's Cataclysm 1.21.1-3.33.jar`) 1 = **171개**.
- RPG 모드 **21종** = 1차 19 + RpgMounts + Remnants: RPG Mobs. 선행 라이브러리는 1차 5종(+Easy NPC Config UI)만 남음.
- 기본 월드 자연 스폰 차단 **19개 네임스페이스** · RRPG 차원 전체 몹 차단 · 구조물 덮어쓰기 **92개**.

### 8-4. 검증

- `KJ_PACK=work/Create_rrpg_remnants/pack/kubejs python3 audit_qa/run_all.py` → **ALL PASS (9/9)** (load smoke server 54파일 0 fail)
- `REPO=work/Create_rrpg_remnants python3 rpgmods_drop_qa/run_qa.py` → **ALL PASS**
  - 제거 jar 7개 없음 · `pack/kubejs/data/irons_spellbooks` 없음 · 남은 2차분은 `rpgmounts-0.9.5.jar`·`remnant_mobs-neoforge-1.21.1-3.3.0.jar` 뿐
  - `spawn.json` 규칙 4개 · 기본 월드 규칙 `mod` **19개**(제거 2개 없음) · RRPG 전체 규칙 유지
  - `RpgModSpawnBlock_Server_v1.js` `BLOCK_NS` 19개 + QuickJS 단위 테스트(19개 모드 차단 유지 · 제거된 2개 네임스페이스는 기본 월드에서 허용 · RRPG 전체 차단 유지 · COMMAND/SPAWN_EGG/SPAWNER/MOB_SUMMONED 허용 · 다른 차원 허용)
  - 팩 전체 jar **171개** 의존성 교차 검증 → **필수 누락 0 · modId 중복 0**. 남은 jar 가 제거된 7개 모드에 toml 의존 없음 · 바이트코드 참조는 Iceberg·ImmediatelyFast 옵션 mixin-plugin 2건뿐
  - `pack/kubejs`·`pack/config` 에 제거된 7개 모드의 네임스페이스/파일 참조 0(`spawn.json`·`BLOCK_NS`·데이터팩)
- `KJS_REPO=work/Create_rrpg_remnants/pack/kubejs python3 rrpg_qa/run_qa.py` → **ALL PASS**
- `KJS_REPO=work/Create_rrpg_remnants/pack/kubejs python3 rrpg_continent_qa/run_qa.py` → **ALL PASS (340/340)**
- `REPO=work/Create_rrpg_remnants python3 remnants_qa/run_qa.py` → **ALL PASS** (jar 수 171 로 갱신)
- 미검증: 실제 NeoForge 서버 기동.

## 9. Remnants 이름표 "Lv.N" 패치 + 포자쟁이 레벨 고정 (2026-12-21)

- 이름표 레벨 표시는 `Plate.class` 에 `String.valueOf(level)` 로 고정돼 있어 설정으로
  못 바꾼다. jar 의 그 한 호출만 `"Lv." + String.valueOf(level)` 로 패치했다
  (이름표가 `Lv.1 갈색 포자쟁이` 형식). 나머지 228개 항목은 원본과 바이트 동일.
  **Remnants 업데이트 시 패치를 다시 적용해야 한다** (스크립트:
  `~/workspace/red-sporeling-fix/patch_plate.py`, 원본 jar 를 인자로 받는다).
- 초원 포자쟁이(갈색·붉은 모두 `cnb:sporeling`)는 `levels.json` 의
  `mobs.level_locks` 로 **Lv.1 고정**이다. 차원 밴드 계산(거리 약 +4 · 월드 일수
  상한 +15 · 기본 1 · 오차 ±2)으로는 초원(Lv.1~4 구역)에서도 Lv.21 · 체력 55가
  됐기 때문이다. 다른 RRPG 몹은 같은 공식을 그대로 쓰므로 구역 표기보다 높게
  나올 수 있다.

## 10. 자체 RPG 레벨 시스템으로 교체 (2026-12-21, §9 대체)

- 사용자 승인 설계로 Remnants 레벨링을 끄고 자체 시스템으로 교체했다:
  `RpgLevel_Shared/Server/Client_v1.js` — 구역 레벨(초원 Lv.1~4 · 숲 5~9 ·
  어두운 숲 10~14 · 늪지 15~20, 붉은 포자쟁이 Lv.2~4), `Lv.1 갈색 포자쟁이`
  이름표+체력바(클라 HUD, `rpg:mobs` 패킷), 마크 경험치와 분리된 RPG 경험치
  (RRPG 차원 사냥만), 능력치 탭 스탯 분배(힘/체력/민첩/행운, 효과는 RRPG에서만).
- `levels.json` 의 `kubejs:rrpg` 밴드는 0/0, `level_locks` 는 비웠다.
  §9의 Plate 패치 jar 는 그대로 두지만 Remnants 이름표는 더 이상 뜨지 않는다
  (잔여 데이터는 RemnantCleanup 이 RRPG 차원까지 지운다).

## 11. 직업 5종 1단계 (2026-12-21, main만 · 미릴리즈)

- KubejsRPG 직업·장비·경험치 시스템은 서버 스크립트가 배포본에 없어 그대로
  가져올 수 없었다(클라이언트 GUI·장비 등록·수치표만 존재). 구성만 참고해
  우리 수치로 새로 만들었다. 파일 복사 없음, 새 모드 추가 없음
  (KubeJS + Better Combat + Curios + Combat Roll만 사용, Iron's Spells 재추가 안 함).
- `RpgJob_Shared_v1.js`(startup: 직업 정의 + Lv.1 장비 29종 아이템 등록) ·
  `RpgJob_Server_v1.js`(전직·패시브·장비 보정·착용 제한) ·
  능력치 탭(Menu_Client)에 직업 선택 버튼 5개(두 번 눌러 전직 확인).
- 전사·도적·궁수·법사·도사. 전직은 RRPG 안전지대에서만, Lv.1부터 가능.
  변경 시 스탯 무료 초기화 + 재변경 쿨타임 1시간. Lv.1 기본 장비 중
  **무기 1종만** 직업마다 처음 전직할 때 한 번만 지급(2026-12-23 형락님 요청 —
  투구·갑옷·바지·신발·장신구는 지급하지 않음).
  궁수 활은 바닐라 활 + custom_data 표식(`raks_job=archer`).
- 직업 효과·패시브·장비 보정은 RRPG 차원에서만 적용. 다른 직업 방어구는
  RRPG 안에서 기본 방어력까지 상쇄해 외형만 남는다.
- 패시브: 전사 체력 +4·방패 피해 -15% / 도적 치명타 10%·스텝/구르기 재충전 +20%(왼쪽 Alt 회피) /
  궁수 거리 비례 투사체 피해(최대 +30%) / 법사 지팡이 최대 마나 +20 /
  도사 파티 회복 오라. 액티브 스킬·마나 소모는 2단계.
  (2026-12-24: Combat Roll 제거로 도적의 `combat_roll:recharge` 모디파이어를 없애고, 새 회피기
  `RpgCombatMotion_Server_v1.js` 의 스텝/구르기 공유 쿨타임에 ÷1.2 로 반영 — 스텝 833ms · 구르기 1167ms.
  `J.srv.dodgeRechargeBonus(p)` 가 RRPG 도적에게만 0.20 을 돌려준다.)
- 전용 장비도 강화·각인 대상이다(Forge_Shared에 staff·wand·talisman·charm 분류 추가).

## 12. 직업 2단계 — 액티브 스킬 10종 + KubejsRPG 요소 이식 (2026-12-21, main만 · 미릴리즈)

- 새 파일: `startup_scripts/RpgSkill_Shared_v1.js`(스킬 정의·계수) ·
  `server_scripts/RpgSkill_Server_v1.js`(발동·쿨타임·마나·효과) ·
  `client_scripts/RpgSkill_Client_v1.js`(구르기 신호). ※ 마나 HUD 는 2026-12-22 `RpgHud_Client_v1.js` 의 RRPG 통합 HUD 로 이동.
  수정: `RpgLevel_Shared_v1.js`(KubejsRPG 곡선) · `RpgLevel_Server_v1.js`(몹 스케일·마나 RRPG 한정) ·
  `RpgJob_Server_v1.js`(무기 레벨 곡선) · `Menu_Client_v1.js`(능력치 탭 오른쪽 = 능력치 2열 3행 + 직업 스킬 2종 — 2026-12-24 리뉴얼로 스킬 설명 제거 · 전투력 카드 · 아이콘 교체) ·
  `RpgJob_Shared_v1.js`(법사 패시브 문구).
- 새 단축키 없음. 새 모드 없음. `PATCH_NOTES.txt`·런처 `AppVersion`·`pack/options.txt` 미변경. 릴리즈 태그 없음.

### 스킬 10종 (RRPG 차원 전용 · Lv.1 첫 스킬 · Lv.5 둘째 스킬)

> ⚠️ **2026-12-24 변경** — 아래 표의 "발동 조건"(방패 막기 뒤 공격 · 웅크리기 · 적 등 뒤 공격 · 구르기 뒤 우클릭 · 공중 우클릭)은 모두 폐지됐다. 지금은 모든 스킬이 스킬 탭에서 지정한 슬롯 단축키(`skilltab:cast` → `castByKey`)로만 발동하며, 평타(좌클릭)·우클릭에서 스킬이 자동으로 나가지 않는다(법사만 스킬 키 선택 → 우클릭 캐스팅). 최신 트리·수치는 [skill-tab.md](skill-tab.md) · `RpgSkill_Shared_v1.js` 참고.

| 직업 | 스킬 | 해금 | 발동 조건 (구 · 2026-12-24 폐지) | 피해/효과 | 쿨타임 | 마나 | 범위 |
|---|---|---|---|---|---|---|---|
| 전사 | 방패 돌진 | Lv.1 | 방패로 막은 뒤 2.5초 안에 공격 | 180% + 넉백 1.15 · 전방 돌진 | 7초 | 10 | 전방 5.5칸 · 좌우 2.2칸 |
| 전사 | 회전 베기 | Lv.5 | 웅크리고 공격 | 150% (둘레 전부) | 6초 | 15 | 반경 4.5칸 |
| 도적 | 뒤치기 | Lv.1 | 적의 등 뒤(시야 110° 밖)에서 공격 | 일반 공격에 추가 피해 170% | 4초 | 8 | 근접 |
| 도적 | 그림자 이동 | Lv.5 | 구르기(Combat Roll) 직후 2.5초 안에 우클릭 | 시선 방향 순간이동(벽 앞 정지 · 1칸도 못 가면 미발동) | 5초 | 12 | 7칸 |
| 궁수 | 관통 사격 | Lv.1 | 웅크리고 활 우클릭 | 200% 직선 관통(길 위 전부) | 5초 | 12 | 24칸 · 폭 반경 1.0 |
| 궁수 | 다중 사격 | Lv.5 | 공중에서 활 우클릭 | 부채꼴 3발 · 각 115% (한 적은 한 갈래만) | 7초 | 15 | 14칸 · 좌우 14° |
| 법사 | 화염구 | Lv.1 | 지팡이 우클릭(허공) | 200% + 마나×0.25 · 범위 폭발 | 5초 | 25 | 16칸 · 반경 3.2칸 |
| 법사 | 번개 | Lv.5 | 공중에서 공격 | 230% + 마나×0.25 · 단일 낙뢰 | 8초 | 35 | 9칸(발동 6칸 확인) |
| 도사 | 회복진 | Lv.1 | 웅크리고 우클릭 | 8초간 1초마다 회복(총 260% + 마나×0.15, 나+파티) | 12초 | 30 | 반경 5칸 |
| 도사 | 결계 | Lv.5 | 공중에서 우클릭 | 나+8칸 파티원 받는 피해 -25%, 8초 | 18초 | 40 | 반경 8칸 |

- 피해/회복식: `(공격력 × p/70 + 스탯 보정) × 스킬 계수 + 소모 마나 × 마나 몫`.
  p는 KubejsRPG `config/skill_res_coef.json` 그대로 — 전사 72 · 도적 76 · 궁수 60 · 법사 63 · 도사(priest) 70, base 70.
- 스탯 보정: 전사 힘×0.5+체력×0.15 / 도적 민첩×0.3+행운×0.15 / 궁수 민첩×0.45+힘×0.15 /
  법사 행운×0.35+민첩×0.15 / 도사 체력×0.35+행운×0.2. 스킬 기본 위력 보정: 활 +5 · 지팡이 +3 · 부적 +2.
- 쿨타임은 persistentData `raks_skill_cd_<스킬ID>`(long ms). 마나는 기존 `raks_job_mana` 를 쓰고
  전 직업(전사·도적·궁수·법사·도사)이 소모한다(2026-12-22 "모든직업이 마나는 조금이라도 써야지" — 소모량은 위 표).
  마나 비례 추가 피해(마나 몫)는 법사·도사만 받고 물리 직업은 `manaPower 0`. 부족하면 발동하지 않고 액션바·채팅에 `필요 마나 N / 현재 마나 M` 을 보여 준다.
  마나 표시(`rpg:state` mana/manaMax)와 회복은 RRPG 차원 안에서만 — 생활 월드에서는 0/0 이고 회복도 없다.
- 발동 이벤트 (2026-12-21 당시): `AttackEntityEvent`, `PlayerInteractEvent$RightClickItem`/`RightClickBlock`,
  `LivingShieldBlockEvent` (NativeEvents) + `EntityEvents.beforeHurt`(뒤치기 추가 피해·결계 감소).
  **2026-12-24**: 공격·우클릭·방패 막기·구르기 자동 발동 이벤트를 전부 제거 — 남은 것은 `EntityEvents.beforeHurt`(그림자 잠행 암습·결계 감소)와 회복진 틱뿐이다.
  구르기 신호(rpg:skill act:'rolled')와 Combat Roll `ServerSideRollEvents` 훅도 함께 제거됐다 — 2026-12-24
  독자 회피기(왼쪽 Alt · 스텝/구르기, `RpgCombatMotion_Server/Client_v1.js`)로 대체.
- 능력치 탭 오른쪽 카드: (2026-12-21 당시) 능력치 6종을 2열 3행으로 압축하고 그 아래 현재 직업 스킬 2종
  (이름 · Lv.1/Lv.5 · 발동 조건 · 쿨타임 · 마나 · 한 줄 효과)을 보여 줬다. 잠긴 스킬은 흐리게, 해금 레벨은 붉게.
  **2026-12-24 리뉴얼**: 스킬 설명은 전부 제거하고 오른쪽을 전투력 엠블럼 카드 + 능력치 6종(마나 직업은 마나 행)으로 정리, 아이콘은 `stat_icons/*.png` 커스텀 세트. [menu.md](menu.md) 참고.

### KubejsRPG에서 가져온 데이터 · 요소

| KubejsRPG 출처 | 가져온 값/요소 | 우리 팩 적용 |
|---|---|---|
| `config/skill_res_coef.json` | 직업 p% · base 70 · 자원 스킬 마나 몫 개념 | 스킬 피해식 `(공격력×p/70+스탯)×계수 + 마나×몫` |
| `client_scripts/rpg_skill_desc.js` | 돌진·반경 5·직선 관통·부채꼴·단일 낙뢰·회복 장판·보호 결계 구성 | 10종 스킬 구성·설명 문구·미리보기 문장 |
| `config/gear_curve.json` | `mobCurve`(25.0001 · 5레벨 구간 배수) / `mobAttack`(5.6 · 레벨 배수) / `armorTotal`(20+0.5L) / `weapon`(40+6L) | Lv.1 정규화해 몹 체력 `1+0.35(norm−1)` · 공격 `1+0.5(√norm−1)` · 방어 +0.05/레벨 · 무기 보너스 `×0.4×extra` |
| `config/mob_attrs.generated.json` | 좀비 HP 20·공격 3, 스켈레톤 20·2, `cnb:sporeling` 16·3 등 | 초원 몹 20~24 · 공격 2~3 기준 확인 |
| `config/mob_hp_floor.json` | 좀비(20)보다 약한 잡몹 30종 비율 1.0 | `cnb:sporeling` 등 기본 16 체력을 20(=좀비)으로 올림 |
| `config/class_std_spec.json` | Lv.1~5 직업별 공격·체력·마나 비율 | 저레벨 성장 비율 참고(마나 최대치는 기존 100+레벨×2 유지) |
| `client_scripts/rpg_core.js` | 좌측 아래 120×10 마나 게이지 · 가운데 `현재 / 최대` · 위광 톤 | `RpgHud_Client_v1.js` 마나바 (RRPG·전 직업 · 2026-12-22 통합) |

### 우리가 새로 만든 서버 로직 (KubejsRPG 배포본에 server_scripts 없음)

- 발동 판정(지정 키 즉시 발동 · 법사는 키 선택 → 우클릭 캐스팅), 쿨타임 저장·차단, 마나 차감·부족 안내,
  돌진 속도, 그림자 이동 tp·벽 판정, 관통·부채꼴 3갈래 ray 판정, 화염구 궤적·폭발 반경, 낙뢰 피해,
  회복진 8회 틱·파티 판정, 결계 25% 감소(8초), 상태 메시지 스팸 방지, 파티클·사운드.

### 몹 체력·공격 변경 전 → 후 (초기 레벨 곡선)

| 몹 기준 | 변경 전(구역 최저 대비 단계 보정) | 변경 후(KubejsRPG 곡선 정규화) |
|---|---|---|
| 초원 Lv.1 (zombie 20/3) | 체력 20 · 공격 3 · 방어 0 | 체력 20.0 · 공격 3.0 · 방어 0 |
| 초원 Lv.4 | 체력 24.8 · 공격 3.6 · 방어 +0.45 | 체력 20.7 · 공격 3.3 · 방어 +0.15 |
| 초원 Lv.1 `sporeling` 16/3 | 체력 16 · 공격 3 | 체력 20.0(바닥 20) · 공격 3.0 |
| 숲 Lv.10 | 체력 24.0(구역 리셋) · 공격 3.6 | 체력 26.0 · 공격 5.3 · 방어 +0.45 |
| 어두운 숲 Lv.15 | 체력 20.0 · 공격 3.0 | 체력 34.6 · 공격 7.1 · 방어 +0.70 |
| 늪지 Lv.20 | 체력 28.0 · 공격 4.2 · 방어 +0.60 | 체력 46.6 · 공격 9.0 · 방어 +0.95 |
| 전사 검 Lv.1 → Lv.10 → Lv.20 | +3 고정 | +3 → +4.4 → +6.0 (곡선 +1.4/+3.0) |

## 13. 직업 1회 선택 제한 · 직업 초기화권 · Lv.100 확장 (2026-12-21, main만 · 미릴리즈)

### 직업 1회 선택 + 직업 초기화권

- 사용자 지시: "직업은 하나만 처음 능력치창열면 고를수있게하고 바꾸는거는 직업초기화권 아이템 하나 만들어서 그거 우클릭으로 열면 거기서 다시 선택할수있는창뜨게해서 바꾸게하자"
- **최초 1회 선택** — `RpgJob_Server_v1.js` 가 `act:'job'` 요청을 받을 때 `raks_job` 이 이미 있으면 거부한다
  ("이미 ○○이에요. 직업 변경은 직업 초기화권을 우클릭해 열리는 창에서만 할 수 있어요."). 최초 선택은 기존처럼
  RRPG 안전지대(모험가 광장)에서 능력치 탭의 5개 직업 버튼을 두 번 눌러(선택? 확인) 확정한다.
- **능력치 탭(`Menu_Client_v1.js`)** — 직업이 없으면 5개 버튼이 활성(두 번째 클릭 시 `선택?`)이다.
  직업이 있으면 5개 직업 버튼 줄을 **아예 그리지 않는다** — 현재 직업명·역할·패시브(`패시브: …`)와
  `직업 변경은 직업 초기화권 필요` · `직업 초기화권 우클릭` 안내만 깔끔하게 남긴다. 옛 '변경 쿨타임 N분' 표시는 없다.
- **직업 초기화권 아이템 `kubejs:job_reset_ticket`** (`RpgJob_Shared_v1.js` startup 등록)
  - 표시 이름 `직업 초기화권` · 최대 스택 16 · 등급 epic · 16×16 아이콘(`assets/kubejs/textures/item/job_reset_ticket.png`,
    `models/item/job_reset_ticket.json`, `lang/ko_kr.json`·`en_us.json`).
  - 툴팁: 우클릭으로 직업 선택 창을 염 · 새 직업을 확정하면 1개 소모 · 창을 닫거나 취소하면 소모되지 않음.
- **우클릭 → 재선택 창** (`ItemEvents.rightClicked` · 채널 `rpg:jobreset`, 서버 → 클라)
  - 주손에 초기화권을 들고 우클릭하면: 직업이 있으면 서버가 5분 세션 토큰을 만들어 `rpg:jobreset {act:'open', token}` 을
    보내고 클라이언트가 재선택 창을 연다. 아직 직업이 없으면 "아직 직업이 없어요. 능력치 탭에서 바로 직업을 선택할 수
    있어요." 안내만 하고 창을 열지 않으며 초기화권도 소모하지 않는다.
  - 창 UI(설계 608×316, 7탭 독 없음) — 밝은 베이지/회색 톤 `#A99B84` · `#453D33`(`JC` 팔레트).
    본문 제목 "직업 다시 선택" · 현재 직업 칩 · 5개 직업 카드(역할 · 주요 스탯 · 패시브 · Lv.1/Lv.5 스킬 이름·효과 요약 · Lv.1 장비)를
    한 줄에 나란히 비교. 카드를 누르면 선택(초록 테두리), 현재 직업 카드는 "현재 · 역할" 표시 + 확정 비활성.
    아래에 안내줄과 [취소] [이 직업 확정] 버튼, "창을 닫거나 취소하면 초기화권은 소모되지 않아요".
  - **취소 · X · ESC** → 클라이언트가 화면만 닫는다. 서버로 아무 요청도 보내지 않으므로 초기화권은 소모되지 않는다.
  - **확정** → 클라가 `rpg:request {act:'job_reset', stat:직업ID, token}`. 서버가 세션 토큰(5분) · 직업 존재 ·
    현재와 다른 직업 · 인벤토리(0~35·왼손 40) 초기화권 보유를 재확인하고 **1개 차감(차감 전후 개수 재확인)** 한 뒤
    `setJob(p, jobId, {ticket:true})` 로 변경한다. 변경 실패 시 차감한 초기화권을 돌려준다.
  - 같은 직업 확정 · 토큰 만료/재사용 · 초기화권 없음 → 거부 + `rpg:jobreset {act:'result', ok:0, msg}` (초기화권 미소모).
    성공 시 `ok:1` 결과 패킷 → 창 닫힘 + `rpg:state` 즉시 동기화 · 채팅 "직업 초기화권을 사용해 ○○(으)로 변경했어요."
- **변경 시 재적용** — 기존처럼 스탯 4종 0 초기화 · 전직 스킬 쿨타임 `raks_skill_cd_*` 0 · 전직하면 마나 최대치 충전 ·
  `applyJob(force)` 로 HP/무기/방어/구르기 모디파이어 재계산 · `RpgLevel_Server` 의 `R.srv.reapply(p)` 로 스탯 모디파이어 제거·`rpg:state` 즉시 전송 ·
  첫 전직인 직업의 Lv.1 기본 무기 지급(방어구·장신구 미지급). 초기화권 변경은 티켓이 비용이므로 RRPG 안전지대·1시간 쿨타임 없이
  생활 월드/RRPG 어디서든 할 수 있다(기존 최초 선택의 안전지대 조건은 유지).
- **상점** (`Shop_Server_v12.js` 카탈로그 v22) — `kubejs:job_reset_ticket` 를 기타 탭에 120,000원(buyPrice 120000, sellPrice 0, epic)으로
  추가. 기존 쇼핑 카탈로그 이관처럼 없는 품목만 보충한다(이미 관리자가 고친 값은 보존).
- **마법사·도사 우클릭 스킬 가드** (`RpgSkill_Server_v1.js`) — 주손이 `kubejs:job_reset_ticket` 이면 우클릭 스킬(화염구·회복진·결계)을
  발동하지 않아 초기화권 우클릭이 끼어들지 않는다. (/give @s kubejs:job_reset_ticket 지급 · 우클릭 사용)

### Lv.100 확장 (사용자: "레벨은 100렙까지")

- `RpgLevel_Shared_v1.js` — `MAX_LEVEL = 100` 유지·확인. `expNeed(99)=41,436`, `expNeed(100)=0`(만렙). `grantExp` 루프는 Lv.100 에서 멈추고
  남은 경험치를 0 으로 둔다. `stateOf` 도 만렙이면 exp=0·레벨 100 clamp.
- **스탯** — `totalPoints(100)=297`(99×3). **스탯당 상한은 없다(statCap 제거, 2026-12-21)** —
  남은 포인트가 있으면 한 스탯에 전부(올힘·올민첩 등) 투자할 수 있다. `Menu_Client_v1.js` 스탯 줄은 상한 분모 없이
  투자 수치만 표시하고 `+` 버튼은 남은 포인트가 있을 때만 활성이다. `Lv.100 MAX` 칩 · 경험치 바 `MAX` ·
  `최대 레벨 (Lv.100)` 는 그대로 표시한다.
- **마나** — `100 + 레벨×2` → Lv.100 전 직업 300(지팡이 +20 → 법사 320 상한). 기존 `state mana > manaMax+20` clamp 유지.
- **무기 레벨 곡선** — `weaponCurveBonus` 클램프를 200 → `MAX_LEVEL(100)` 으로 맞춤. Lv.100: 전사 검(+3) +15.5 · 법사 지팡이(+4) +20.7 ·
  궁수 활(+2) +10.3 (선형 40+6L 정규화, 공격 속성 23.5 — 폭주 없음).
- **몹 곡선** — KubejsRPG `gear_curve.json` tail 이 Lv.25 까지라 `CURVE_MAX_LEVEL=25` 로 평탄 고정(명시적 clamp).
  Lv.100: hp×3.12 안팎 · atk×3.66 안팎 · 방어 +4.95 — NaN/폭주 없음. 실제 구역 몹은 최고 Lv.20(늪지, hp×2.331 · atk×3.001 · 방어 +0.95) 유지.
- `RpgLevel_Server_v1.js` 가 `R.srv = { state, sync, reapply, grantExp }` 다리를 제공한다(RpgJob_Server 변경 직후 재적용·QA 용).
- `RpgLevel_Client_v1.js` 요청 페이로드에 `token`(세 번째 인자)을 함께 보낸다(기존 sync/alloc/reset 은 빈 문자열).

### 검증 (2026-12-21)

- `audit_qa/run_all.py` (RhinoParse 101파일 · 재선언 · 블록스코프 · 린트 · 이벤트 · ID · 채널 · 로드 스모크) — ALL PASS 9/9
- `rpgskill_qa/run_qa.py` — 309검사 ALL PASS (기존 276 + Lv.100 검사 `level_100` 추가)
- `rpgjob_qa/run_qa.py` — 139검사 ALL PASS (직업 초기화권 등록 · 최초 선택/재선택 거부 · 우클릭 open/미소모 · 토큰·미소모 거부 · 확정 변경/재적용 · 생활↔RRPG · 스킬 가드 · Lv.100)
- `rpgjob_qa/run_client_qa.py` — 91검사 ALL PASS (능력치 탭 미선택/잠금/Lv.100 MAX · 재선택 창 열기/선택/확정/취소/X/ESC/결과)
- 미리보기(PNG, `/workspace/downloads/`): `직업_초기화권_선택창_미리보기.png` · `직업_초기화권_선택창_초기_미리보기.png` ·
  `직업_1회선택_능력치탭_미선택_미리보기.png` · `직업_1회선택_능력치탭_잠금_미리보기.png` · `직업_Lv100_만렙_능력치탭_미리보기.png` · `직업_초기화권_아이콘_미리보기.png`
- 새 단축키 없음 · 새 모드 없음 · `PATCH_NOTES.txt`·`pack/options.txt`·`pack/mods`·런처 `AppVersion(1.5.5)` 미변경 · 릴리즈/태그 없음.

## 14. 직업 버튼 정리 · 스탯 상한 제거 · 스탯 초기화권 (2026-12-21, main만 · 미릴리즈)

### 사용자 지시

- "능력치에 이제 아래쪽에 직업 종류적힌거 빼도되지않아?" → 직업이 이미 선택된 능력치 탭에서 5개 직업 버튼 줄 제거(미선택 상태에서는 유지).
- "스탯은 올힘 찍는사람도 있을수있고 올민첩찍는사람이있을수도있는건데 상한걸면안되는거지" → 스탯당 상한(`statCap`) 제거.
- "스탯 초기화권도 따로 아이템으로 만들어보자" → `kubejs:stat_reset_ticket` 추가 · 무료 스탯 초기화 제거.

### 변경 내용

- **능력치 탭 직업 영역(`Menu_Client_v1.js`)** — `curJob` 이 있으면 5개 버튼을 그리지 않고
  `직업 · 이름 (역할)` · `패시브: …` · 자물쇠 + `직업 변경은 직업 초기화권 필요` · `직업 초기화권 우클릭` 만 남긴다.
  직업이 없을 때는 기존 5개 버튼(두 번 클릭 `선택?`) 그대로.
- **스탯 상한 제거(`RpgLevel_Shared_v1.js` · `RpgLevel_Server_v1.js` · `Menu_Client_v1.js`)** —
  `statCap(level)` 삭제 · `stateOf` 의 상한 clamp 삭제 · `alloc` 요청은 `남은 포인트 ≥ 1` 만 확인한다.
  능력치 탭 스탯 줄은 `4 / 15` 같은 분모 없이 투자 수치만 표시하고 `+` 버튼은 남은 포인트 기준으로만 켜진다.
- **스탯 초기화권 `kubejs:stat_reset_ticket`** (`RpgLevel_Shared_v1.js` startup 등록)
  - 표시 이름 `스탯 초기화권` · 최대 스택 16 · 등급 rare · 16×16 아이콘(`assets/kubejs/textures/item/stat_reset_ticket.png` —
    직업 초기화권과 같은 티켓 모양에 파랑/청록 봉인·리본) · `models/item/stat_reset_ticket.json` · `lang/ko_kr.json`·`en_us.json`.
  - 툴팁: 우클릭으로 투자한 스탯을 모두 초기화하고 스탯 포인트를 돌려받음 · 투자한 스탯이 없으면 소모되지 않음.
  - 상점(`Shop_Server_v12.js` 카탈로그 v23) 기타 탭 50,000원(판매 전용 아님, 직업 초기화권 120,000원보다 낮음) · `/give @s kubejs:stat_reset_ticket` 지급 가능.
- **우클릭 초기화(`RpgLevel_Server_v1.js` `ItemEvents.rightClicked`, 주손만)** —
  투자한 스탯 합(`str+vit+agi+luk`)이 0이면 `초기화할 스탯이 없어요` 안내만 하고 소모하지 않는다.
  `> 0`이면 스탯 초기화권 1개 차감(차감 전후 개수 재확인) → 스탯 4종 0 → `applyStats(force)` 재적용 → `rpg:state` 즉시 동기화 →
  효과음(`ENCHANTMENT_TABLE_USE`) · 채팅 안내(남은 초기화권 개수). 차원 제한 없음.
- **무료 초기화 차단** — `act:'reset'` 요청은 `스탯 초기화권을 사용해야 초기화할 수 있어요` 안내만 하고 거부한다.
  능력치 탭의 `[스탯 초기화]` 버튼은 제거하고 `초기화: 스탯 초기화권 우클릭` 안내로 바꿨다.
- **스킬 가드(`RpgSkill_Server_v1.js`)** — 주손이 `kubejs:stat_reset_ticket` 이면 법사·도사 우클릭 스킬이 끼어들지 않는다(직업 초기화권과 같은 가드).

### 검증 (2026-12-21, 이번 수정 반영분)

- `audit_qa/run_all.py` — ALL PASS 9/9 (RhinoParse · 재선언 · 블록스코프 · 린트 · 이벤트 · 아이디 · 채널 · 로드 스모크)
- `rpgskill_qa/run_qa.py` — 310검사 ALL PASS (스탯 상한 제거 · Lv.100 올힘/올민첩 · Lv.100 곡선)
- `rpgjob_qa/run_qa.py` — 186검사 ALL PASS (스탯 초기화권 등록 · 우클릭 초기화/스탯 0 미소모 · 왼손 무시 · 무료 초기화 거부 · 마법사 스킬 가드 · 스탯 상한 없음/올인 alloc · Lv.100)
- `rpgjob_qa/run_client_qa.py` — 120검사 ALL PASS (미선택 5버튼 유지 · 선택 후 버튼 줄 제거 · 상한 분모 없음 · 스탯 초기화 버튼 제거 · Lv.100 올힘)
- 미리보기(PNG, `/workspace/downloads/`): `능력치탭_직업버튼제거_미리보기.png` · `능력치탭_만렙_올힘_미리보기.png` ·
  `스탯_초기화권_아이콘_미리보기.png` · `초기화권_2종_아이콘_미리보기.png` (기존 능력치 탭·초기화권 미리보기도 새 코드로 다시 생성)
- `PATCH_NOTES.txt`·`pack/options.txt`·`pack/mods`·런처 `AppVersion(1.5.5)` 미변경 · 릴리즈/태그 없음.

## 15. 전 직업 스킬 마나 소모 통일 (2026-12-22, main만 · 미릴리즈)

사용자: "모든직업이 마나는 조금이라도 써야지"

### 스킬 마나 소모 (이전 → 이후)

| 직업 | 스킬 | 이전 | 이후 |
|---|---|---|---|
| 전사 | 방패 돌진 | 0 | 10 |
| 전사 | 회전 베기 | 0 | 15 |
| 도적 | 뒤치기 | 0 | 8 |
| 도적 | 그림자 이동 | 0 | 12 |
| 궁수 | 관통 사격 | 0 | 12 |
| 궁수 | 다중 사격 | 0 | 15 |
| 법사 | 화염구 | 25 | 25 (유지) |
| 법사 | 번개 | 35 | 35 (유지) |
| 도사 | 회복진 | 30 | 30 (유지) |
| 도사 | 결계 | 40 | 40 (유지) |

- `startup_scripts/RpgSkill_Shared_v1.js` — 위 물리 6종 `manaCost` 변경. `manaPower`(소모 마나 1당 추가 피해)는 물리 직업 0 유지, 법사·도사 기존 값 유지.
- `startup_scripts/RpgJob_Shared_v1.js` — `usesMana(jobId)` 가 직업이 있으면 true(5개 직업 모두). 마나 최대치 `100 + 레벨×2`·자연 회복·`rpg:state` 표시·HUD 마나바가 전 직업에 적용된다. 법사 패시브 문구 `마나 최대치·회복 보정 · 스킬은 마나 소모` → `지팡이 착용 시 최대 마나 +20`.
- `server_scripts/RpgJob_Server_v1.js` — 전 직업 자연 회복(초당 2 · 부적 +50% · 법사 지팡이 +20 최대치). 전직 시 마나 최대치 충전. 예전에 마나 키가 없던 물리 직업은 첫 1초 점검 때 최대치로 충전.
- `server_scripts/RpgPotion_Server_v1.js` — 마나 물약을 전 직업 사용 가능(직업이 없을 때만 미소모 안내). `RpgAccessory_Server_v1.js` 마나 재생/초도 전 직업 적용.
- `client_scripts/Codex_Client_v1.js` — 직업 상세의 `마나 없음` → `마나 사용 (최대 100 + 레벨×2)` (전 직업). `RpgHud_Client_v1.js`·`RpgSkill_Client_v1.js` 주석 갱신.
- `RpgSkill_Server_v1.js`(마나 검사·차감)·`Menu_Client_v1.js`(능력치 탭)·`SkillTab_Client_v1.js`·`RpgCombatHud_Server_v1.js`·`RpgLevel_Server_v1.js` 는 확인 결과 이미 직업 무관 마나 로직(`manaCost > 0`, `manaMax > 0`)이라 코드 변경 없음.

### 검증 (2026-12-22)

- `audit_qa/run_all.py` — ALL PASS 9/9
- `rpgskill_qa/run_qa.py` (전 직업 마나 소모·부족 차단 검증 추가) — 400검사 · 새 실패 0 · 기존 실패 2 (`level_100` 힘/민첩 스케일 — 본 작업 무관, 작업 전과 동일)
- `rpghud_qa/run_qa.py` — ALL PASS (client 121 · server 55)
- `codex_qa/run_qa.py` — ALL PASS (429/429)
- `skilltab_qa/run_qa.py` — 기능 122/122 PASS · 실패 2는 구 SkillTab 전용 파일 범위 가드(다른 작업 파일 포함 — 본 작업 무관)
- `accessory_qa/run_qa.py` — 신규 실패 0 (기존 '스캔 규칙 밖 목록 9종' 1건 유지)
- `PATCH_NOTES.txt`·`pack/options.txt`·런처 `AppVersion(1.5.5)` 미변경 · 릴리즈/태그 없음.

## 16. Cataclysm 구조물·자연 스폰·조합법 차단 복원 (2026-12-24, main만 · 미릴리즈)

형락님 선택 카드 확정: **"구조물 + 생활 월드 대격변 스폰 다시 차단 (무기·장비는 유지)"** + 추가 지시 **"무기도 만들거나 못얻게"**.

### 16-1. 왜 다시 막았나

- `L'Ender's Cataclysm 1.21.1-3.33.jar` 는 `pack/mods/` 가 아니라 `pack-builder/split-mods/cataclysm-3.33.jar.part1~3` 조각으로 보관돼
  빌드 때 합쳐진다(1.5.39 핫픽스). 그래서 `34003c2`(모드 22종 제거)가 `pack/mods/`만 정리할 때 cataclysm 구조물 overwrite 11개와
  기본 월드 스폰 차단 규칙·`BLOCK_NS` 의 `cataclysm` 도 함께 지워졌고, jar 는 남아 구조물이 생활 월드에 그대로 생성되고 있었다.
- **jar 자체는 삭제하지 않았다** — 형락님이 RRPG 보스/드롭용으로 남길지 73MB 를 아예 뺄지 결정 대기 중. 그래서 아이템 "획득"은
  구조물·자연 스폰·조합법을 막고, OP `/give`·RRPG 보상 드롭과는 분리해 둔다.

### 16-2. cataclysm-3.33.jar 직접 확인 결과 (구조물·스폰·레시피)

- `data/cataclysm/worldgen/structure_set/` **11개** (구조물 15개를 전부 담고 있음):
  `abandoned_structures`(abandoned_spire·abandoned_temple·abandoned_village) · `acropolis` · `amethyst_nest` ·
  `ancient_factory` · `burning_arena` · `cursed_pyramid` · `desert_structures`(desert_temple·desert_site·desert_occupied_village) ·
  `frosted_prison` · `ruined_citadel` · `soul_black_smith` · `sunken_city`.
- `data/cataclysm/worldgen/structure/` **15개**: 위 15개 구조물 전부. 그중 14개는 `#cataclysm:has_structure/<name>_biomes` 태그를 쓰고,
  **`amethyst_nest` 만 바이옴을 직접 `"minecraft:lush_caves"` 로 지정**한다.
- `data/cataclysm/tags/worldgen/biome/has_structure/` **8개**: `acropolis_biomes` · `ancient_factory_biomes` · `burning_arena_biomes` ·
  `cursed_pyramid_biomes` · `frosted_prison_biomes` · `ruined_citadel_biomes` · `soul_black_smith_biomes` · `sunken_city_biomes`.
- `data/cataclysm/neoforge/biome_modifier/` **1개**: `cataclysm_mob_spawns.json` (`type: cataclysm:cataclysm_mob_spawns`).
- `data/cataclysm/recipe/` **210개**: `minecraft:crafting_shaped` 104 · `minecraft:stonecutting` 72 · `minecraft:crafting_shapeless` 12 ·
  `minecraft:smithing_transform` 9 · `cataclysm:weapon_fusion` 8 · `minecraft:smelting` 2 · `minecraft:blasting` 2 ·
  `cataclysm:amethyst_bless` 1. 결과가 `cataclysm:*` 인 것 209개, `minecraft:bone_meal` 1개. 전부 레시피 ID 가 `cataclysm:` 네임스페이스.

### 16-3. 구조물 차단 — `pack/kubejs/data/cataclysm/` (2~3중)

| 경로 | 파일 수 | 내용 |
|---|---|---|
| `worldgen/structure_set/*.json` (전 11개) | 11 | 원본에서 `structures` 만 `[]` 로 비우고 `placement`·나머지 키 그대로 |
| `tags/worldgen/biome/has_structure/*.json` (전 8개) | 8 | `{"replace": true, "values": []}` — 바이옴 태그 비움 |
| `worldgen/structure/amethyst_nest.json` | 1 | 원본 그대로, `biomes` 만 `"minecraft:lush_caves"` → `[]` |

- **크래시 안전성**: ① `structure_set` 11개는 1.21.1 `StructureSet.CODEC` 의 `structures` 필드(`StructureSelectionEntry.CODEC.listOf()`)에
  빈 리스트 `[]` 를 넣은 것 — 빈 리스트는 정상 디코드이며, 이 팩과 동일한 방식(원본에서 `structures` 만 `[]`)의 **cataclysm 덮어쓰기 11개가
  `c524274`(2026-12-20)부터 `34003c2`(2026-12-23)까지 main·배포본 1.5.19~1.5.39 에서 실기로 돌아가며 크래시 0건**이었다(같은 기법의
  92개 구조물 덮어쓰기 전체 포함). ② `has_structure` 태그는 `"replace": true, "values": []` 로 1.21.1 바이옴 태그 스키마 그대로라
  크래시 요인이 없고, `structure_set` 을 그대로 유지하므로 `/locate`·다른 데이터의 structure_set 참조도 깨지지 않는다.
  ③ `amethyst_nest` 구조물 JSON 은 `biomes` 필드(`RegistryCodecs.homogeneousList(Registries.BIOME)`)에 빈 목록 `[]` — 직접 바이옴 목록을
  쓰는 유일한 구조물이라 태그 비우기만으로는 막히지 않아 함께 덮어썼다.
- `pack/kubejs/data/` 는 KubeJS 데이터팩으로 같은 경로의 모드 데이터를 덮는다(기존 `kubejs:rrpg` 차원·바닐라 루트 테이블 덮어쓰기와 동일 경로 규칙).
- 이미 생성된 청크의 구조물은 남는다 — 새 월드·미탐험 청크부터 적용.

### 16-4. 자연 스폰 차단 복원

- `pack/config/incontrol/spawn.json` — 기존 `kubejs:rrpg` 전체 차단 규칙 2개(POSITION·finalize, spawntype 5종)는 그대로 두고,
  기본 월드 3종(`minecraft:overworld` · `minecraft:the_nether` · `minecraft:the_end`) 대상 `"mod": ["cataclysm"]` ·
  `NATURAL`·`CHUNK_GENERATION`·`STRUCTURE`·`PATROL` · `"result": "deny"` 규칙 2개(POSITION + `finalize`)를 뒤에 추가 → 규칙 4개.
- `pack/kubejs/server_scripts/RpgModSpawnBlock_Server_v1.js` — `BLOCK_NS = { 'cataclysm': true }` 복원, 상단·인라인 주석 갱신.
  기본 월드 3종에서는 `cataclysm:*` 엔티티의 4개 사유만 취소(바닐라·다른 모드는 정상), RRPG 차원·보스 차원(`kubejs:rrpg_boss`)은 모드 무관 전체 차단 유지.
  `COMMAND`·`SPAWN_EGG`·`SPAWNER`·`MOB_SUMMONED` 등은 그대로 허용(향후 RRPG 보스/던전 소환 가능).

### 16-5. 조합법 전면 제거 — `pack/kubejs/server_scripts/CataclysmRecipeBlock_Server_v1.js` (신규)

- `ServerEvents.recipes` 에서 ① `event.remove({ mod: 'cataclysm' })` — 레시피 ID 네임스페이스 기준이라 바닐라 레시피 타입은 물론
  `cataclysm:weapon_fusion`·`cataclysm:amethyst_bless` 커스텀 타입까지 210/210 제거. ② `event.remove({ output: /cataclysm:/ })` — 다른 네임스페이스
  레시피가 `cataclysm:*` 아이템을 결과로 내는 경우까지 안전망(현재 팩 다른 모드 jar 레시피 중 cataclysm 참조 0건).
- 모드 jar·아이템 자체는 유지(레시피만 제거). `Shop_Server_v12.js` 카탈로그에 cataclysm 항목은 없다(0건).

### 16-6. 검증

- `KJ_PACK=work/Create_catfix/pack/kubejs python3 audit_qa/run_all.py` → **ALL PASS (9/9)**
- `python3 cataclysm_block_qa/run_qa.py` → **ALL PASS** (아래 항목 전부)
  - jar 11 structure_set · 15 structure · 8 has_structure 태그 · 1 biome_modifier 전수 대조 — 구조물 15/15 커버리지 100%,
    structure_set 덮어쓰기 11/11 `structures=[]` 외 원본과 동일, 태그 8/8 `replace:true, values:[]`, `amethyst_nest` `biomes=[]` 외 원본과 동일
  - `spawn.json` 규칙 4개·`mod` cataclysm·차원 3종·spawntype 4종·enum 17종 대조·RRPG 규칙 5종 유지
  - `RpgModSpawnBlock_Server_v1.js` QuickJS 단위 테스트 — 기본 월드 3종 cataclysm NATURAL/CHUNK_GENERATION/STRUCTURE/PATROL 차단,
    COMMAND/SPAWN_EGG/SPAWNER/MOB_SUMMONED/BREEDING 허용, 바닐라·타 모드 허용, RRPG·rrpg_boss 전체 차단, 다른 차원 허용
  - `CataclysmRecipeBlock_Server_v1.js` QuickJS·정적 검증 — 레시피 210개 100% 커버리지(mod 필터 210/210, output 필터 209개 일치 + 커스텀 9개 포함),
    `event.remove` 두 필터가 try/catch 안에서 호출되는지
- 미검증: 이 환경에서 실제 NeoForge 서버를 기동해 새 월드 구조물 미생성·조합법 제거를 눈으로 확인하지는 못했다.
- `PATCH_NOTES.txt`·태그·`pack/mods`·`pack-builder/split-mods`(cataclysm 조각 포함) 무변경 · 릴리즈 없음.

## 17. L'Ender's Cataclysm 3.33 · lionfishapi 완전 제거 (2026-12-24, main만 · 미릴리즈) — 🔁 같은 날 복원됨

> 🔁 **복원됨 (2026-12-24)** — 형락님: **"L'Ender's Cataclysm 3.33+lionfishapi 이모드 다시 넣어야할꺼같아"** · **"넣고 무기랑장비 못얻게하고"**.
> 아래 §17-1~§17-5 는 제거 당시 기록이고, 현재 main 상태는 복원됨이다.
> - **복원 (원본 그대로)**: `pack-builder/split-mods/cataclysm-3.33.jar.part1~3` (73,375,667 B) · `pack/mods/lionfishapi-3.1.jar` (91,596 B) 을 `3ce6c54^` 에서 checkout. 재조립 sha1 `f0310277167c82fd16a5c2bab220b5c5c262f133` · sha256 `371956d0…79875` 일치.
> - **`pack-builder/build_pack.py`**: `SPLIT_MODS_DIR`·`SPLIT_MODS`·`sha256_chunks()`·`split_virtual_files()`·`write_reproducible_zip()` 의 `virtual` 분기·`main()` 병합 호출을 `3ce6c54^` 원문 그대로 복원(그 사이 이 파일 다른 변경 없음). 드라이런 결과 `mods/L_Ender's Cataclysm 1.21.1-3.33.jar` (조각 병합) + `mods/lionfishapi-3.1.jar` 포함 · **1,263파일 · 397.5 MB(비압축) · mods 128개(실제 127 + 조각 1)** · 실빌드(임시 out) `pack.zip` **352.8 MB(369,919,228 B)** · zip 검증 통과(cataclysm 조각 병합본 sha256 `371956d0…79875` 일치) · server-pack 70개.
> - **§16 차단 재가동**: `pack/kubejs/data/cataclysm/worldgen`·`tags` 20파일(구조물 15/15) · `CataclysmRecipeBlock_Server_v1.js`(조합법 210/210) · `pack/config/incontrol/spawn.json` — 기존 `kubejs:rrpg` 2 + `kubejs:rrpg_boss` 2 규칙 뒤에 `mod: ["cataclysm"]` 기본 월드 3종 규칙 2개 추가(총 6규칙) · `RpgModSpawnBlock_Server_v1.js` — `BLOCK_NS = { 'cataclysm': true }` 복원(이후 추가된 RRPG 차원 전면 차단 로직은 유지).
> - **무기·장비 획득 차단 추가(3중)** — ① `CataclysmDropBlock_Server_v1.js`(신규): `LivingDropsEvent` 에서 플레이어가 아닌 몹 사망 드롭의 `cataclysm:*` 아이템을 목록에서 제거(바닐라·타 모드 드롭·플레이어 드롭은 무간섭, OP `/give`·RRPG 보상은 유지). ② 루팅 테이블 덮어쓰기 `pack/kubejs/data/cataclysm/loot_table/` **42파일** — jar 의 `blocks/` 120개는 블록 자기 드롭이라 제외하고, 상자 6 · 고고학 2 · 엔티티 34 테이블에서 `cataclysm:*` 항목 **79개** 제거(남는 바닐라 항목은 유지, 풀이 비면 풀째 제거). ③ 조합법 제거(위 기존). 상점 `Shop_Server_v12.js` · `TownNpc_Server_v1.js` · `Trade_Server_v1.js` 에 cataclysm 항목 0건.
> - **검증**: `REPO=work/Create_catrestore python3 cataclysm_block_qa/run_qa.py` → **ALL PASS (541검사)** · `KJ_PACK=work/Create_catrestore/pack/kubejs python3 audit_qa/run_all.py` → **9/9 ALL PASS** · 의존성 전수 감사(128 jar · 224 `mods.toml` · JarJar 중첩 147): 필수 의존성 536건 **누락 0건**, `cataclysm → lionfishapi` 필수 의존 충족.

형락님 결정(제거 당시 기록): **"아니야 다음에 저거만드는걸로하고 모드 빼버리자"** — Cataclysm 은 나중에 자체 보스로 다시 만들고, 지금은 모드 자체를 뺀다.

### 17-1. 제거한 것

| 경로 | 크기 | 비고 |
|---|---|---|
| `pack-builder/split-mods/cataclysm-3.33.jar.part1~3` | 25,000,000 + 25,000,000 + 23,375,667 = **73,375,667 B (70.0 MiB)** | `mods/L_Ender's Cataclysm 1.21.1-3.33.jar` 조각. `split-mods` 폴더째 삭제 |
| `pack/mods/lionfishapi-3.1.jar` | **91,596 B (89.4 KiB)** | cataclysm 의 선행 라이브러리 |
| 합계 | **73,467,263 B (70.1 MiB / 73.5 MB)** | 팩 배포 jar 127 → **126개** |

### 17-2. 삭제 전 의존성 전수 감사 (127 jar · 223 `mods.toml` · JarJar 중첩 147개)

- `lionfishapi` 를 요구하는 다른 모드 **0건** — `lionfishapi` 문자열은 `lionfishapi-3.1.jar` 자신의 `neoforge.mods.toml` 에만 있었다.
- 나머지 126 jar 전체 엔트리(클래스 바이트코드 포함)에서 `lionfish` / `lionfishapi` 문자열 **0건**.
- `cataclysm` 을 modId·의존성으로 참조하는 jar **0건** (`cataclysm` 은 `pack/mods/` 가 아니라 split-mods 에 있어 애초에 jar 목록에 없었다).
- 삭제 후 재검사: **126 jar · modId/provides 239개 · 필수 의존성 530건 · 선택 144건 → 필수 누락 0건**.

### 17-3. `pack-builder/build_pack.py`

- `SPLIT_MODS_DIR`·`SPLIT_MODS` 상수, `split_virtual_files()`, `sha256_chunks()`, `write_reproducible_zip()` 의 `virtual` 분기, `main()` 의 조각 병합 호출을 전부 제거했다. 이제 `pack/` 폴더의 실제 파일만으로 빌드한다(`split-mods` 디렉터리 없이 동작).
- 드라이런: `python3 pack-builder/build_pack.py pack --version 1.5.40-qa --minecraft 1.21.1 --loader neoforge --loader-version 21.1.268 --dry-run` → 종료 0 · **1,158개 파일(324.2 MB) 중 mods 126개** · server_scripts 66개 · cataclysm/lionfish 0건.
- 실제 빌드 시험(임시 `--out`, 검증 포함): `pack.zip` 280.3 MB(293,904,545 B) · manifest 1,158파일(mods 126) · `server-pack.zip` 66개 — zip·manifest·server-manifest 어디에도 cataclysm/lionfish 항목 0건.

### 17-4. `ec0e9c6` 임시 차단 정리

- `pack/kubejs/data/cataclysm/` **20파일 삭제** (structure_set 11 · has_structure 태그 8 · structure/amethyst_nest 1) — 폴더째 제거.
- `pack/kubejs/server_scripts/CataclysmRecipeBlock_Server_v1.js` 삭제.
- `pack/config/incontrol/spawn.json` — 기본 월드 cataclysm 규칙 2개 제거, `kubejs:rrpg` 전체 차단 규칙 2개(POSITION·finalize, spawntype 5종)만 유지(4 → 2규칙).
- `pack/kubejs/server_scripts/RpgModSpawnBlock_Server_v1.js` — `BLOCK_NS = {}` 로 복귀(기본 월드 차단 네임스페이스 없음), RRPG 차원(`kubejs:rrpg`)·보스 차원(`kubejs:rrpg_boss`) 전체 차단만 유지. 상단·인라인 주석 정리.

### 17-5. 검증

- `KJ_PACK=work/Create_catremove/pack/kubejs python3 audit_qa/run_all.py` → **ALL PASS (9/9)** — rhino parse 166파일 0 err · redecl 0 · block-scope var 0 · lint fatal 0 · events 0 · item/block/tag ids 0 missing · channels 0 real · load smoke client 100·server 106 0 fail.
- `PATCH_NOTES.txt`·태그·런처 `AppVersion` 무변경 · 릴리즈 없음.
- 잔여: `docs/rpg-mods.md` 의 옛 §1~§16 본문에는 cataclysm 이 들어 있던 시절 표가 그대로 남아 있다(역사 기록). 게임 실기 확인은 다음 릴리즈 뒤.


## 18. 초기화권 4종 고퀄 64×64 도트 · 우클릭 사용 제거 · 능력치/스킬 창 버튼 통합 (2026-12-24)

### 18-1. 아이템 4종 (모두 64×64 RGBA · 48색+1px 외곽선 팔레트 · `assets/kubejs/textures/item/*.png` · `models/item/*.json` · `lang/ko_kr.json`·`en_us.json`)
| 아이템 ID | 표시 이름 | 디자인 | 비고 |
|---|---|---|---|
| `kubejs:job_reset_ticket` | 직업 초기화권 | 왕관 + 은빛 방패 인장 · 파랑/은빛 두루마리 | 기존 16×16 → 64×64 교체 |
| `kubejs:stat_reset_ticket` | 스탯 초기화권 | 오각성 + 천칭 눈금 · 초록/금빛 두루마리 | 기존 16×16 → 64×64 교체 |
| `kubejs:adv_change_ticket` | 전직 초기화권 | 보라 봉인 + 리본 · 보라/금빛 두루마리 | 기존 `전직 변경권` id 유지·통합·표시 이름 변경 |
| `kubejs:skill_reset_ticket` | 스킬 초기화권 | 마법서 + 검 룬 · 붉은/금빛 두루마리 | **신규** (`SkillTab_Shared_v1.js` 등록) |

- 도트 생성기: `work/reset_ticket_art/build_tickets.py` · 미리보기: `downloads/초기화권_4종_및_창통합_미리보기.png`.
- **우클릭 사용 완전 제거** — `RpgLevel_Server_v1.js`(스탯)·`RpgJob_Server_v1.js`(직업)의 `ItemEvents.rightClicked` 초기화권 핸들러와 함수(`onStatTicketRightClick`·`onTicketRightClick`) 삭제. 스킬·전직 초기화권은 우클릭 핸들러가 없다. 소모 경로는 창 안의 버튼뿐.

### 18-2. 능력치 창 (능력치 탭 · `Menu_Client_v1.js`)
- 오른쪽 아래에 **초기화권 카드**(`RX 364 · CY 264 · 230×40`) 추가 — `[스탯 초기화]` · `[직업 초기화]` · `[전직 초기화]` 버튼(각 `보유 N장` 표시). 전투력 카드 76px · 능력치 카드 134px(22px 행)로 압축해 자리 확보.
- 각 버튼 → **2단계 확인 모달**(`drawResetModal`): 설명 · 소모 초기화권 · 경고(미보유/대상 없음이면 확인 비활성) · `[취소]`/`[초기화]`. 모달이 열리면 뒤쪽 클릭 차단 · ESC로 닫기.
- 확인 시 `rpg:request` 로 `stat_reset` · `job_reset` · `adv_reset` 전송 → 서버 `rpg:resetresult {kind, ok, msg, clearBindings}` 회신 → 카드 상단에 5초 결과 안내 + `rpg:state` 동기화.
  - **스탯 초기화** (`act:'stat_reset'`, `RpgLevel_Server.performStatReset`): 스탯 초기화권 1장 소모 → 투자 스탯 4종 0 · 포인트 전액 환급. 투자 스탯 0/미보유는 미소모.
  - **직업 초기화** (`act:'job_reset'`, `RpgJob_Server.performJobReset`): 직업 초기화권 1장 소모 → 직업 `''` · 스탯 0 · 전직 `''` · 스킬 쿨타임/SP 초기화 · 클라 스킬 단축키 비우기(`clearBindings=1`) · **레벨 유지**. 능력치 탭에서 직업을 다시 고른다.
  - **전직 초기화** (`act:'adv_reset'`, `RpgJob_Server.performAdvReset`): 전직 초기화권 1장 소모 → 전직만 `''`. 기본 직업·레벨·스탯 유지. 전직 전/미보유는 미소모.
- `rpg:state` 에 `statTickets` · `jobTickets` · `advTickets` · `skillTickets` · `spInvested` 추가(`RpgLevel_Server.stateOf`·`syncState`, `RpgLevel_Client` 파싱). 전직 창의 전직 변경 소모도 같은 `전직 초기화권` 1장.

### 18-3. 스킬 탭 (스킬 창 · `SkillTab_Client_v1.js` · `SkillTab_Server_v1.js`)
- 오른쪽 슬롯 5칸 아래(**y 249 · 226×20**)에 **`[스킬 초기화]`** 버튼(보유 수량 `스킬 초기화권 N장`) 추가. 슬롯 카드 높이 38→35로 압축.
- 확인 모달(`drawSkillResetModal`): 투자 SP · 장착 슬롯 수 표시 · 소모 안내 · 미보유/대상 없음 시 확인 비활성.
- **발동 채널과 분리** — `SkillTabCore.CH.RESET = 'skilltab:reset'`(클라→서버 `{act:'request', bound}`) / `RESET_RESULT = 'skilltab:resetresult'`(서버→클라).
  - `SkillTab_Server.onResetRequest`: 스킬 초기화권 보유/차감(전후 개수 재확인) · 투자 SP(`RpgSkill.srv.investedSpOf`) 또는 장착 슬롯(bound)이 있어야 소모 · `RpgSkill.srv.resetSkills(p)` 로 스킬별 투자 레벨(`raks_skill_lv_<id>`)·SP 표식(`raks_skill_sp`)·스킬 쿨타임 0 · `rpg:state` 동기화.
  - 클라 `skilltab:resetresult ok=1` → `clearAllBindings()` 로 9개 트리 슬롯·단축키를 모두 비우고 `raks_skill_keys.json` 저장 → 하단 안내 줄에 결과 6초 표시.
- **SP 기반 12트리 스킬 개편 호환** — 저장 키 규약(`ST.K_SKILL_LV_PREFIX = 'raks_skill_lv_'`, `ST.K_SP_TOTAL = 'raks_skill_sp'`)을 `SkillTab_Shared_v1.js` 에 상수로 박아 두어 개편 때 같은 핸들러·패킷·초기화권을 그대로 쓴다.

### 18-4. QA
- `KJ_PACK=work/Create_tickets/pack/kubejs python3 audit_qa/run_all.py` → **9/9 ALL PASS** (`audit_qa/registry.json` 에 `kubejs:adv_change_ticket`·`kubejs:skill_reset_ticket` 추가).
- `KJ_PACK=work/Create_tickets/pack/kubejs python3 statui_qa/run_qa.py` → **786검사 ALL PASS** (초기화권 4종 도트/팔레트/외곽선 · 우클릭 제거 · 버튼 3종/모달/요청 · 미보유·대상 없음 차단 · 서버 `stat_reset`/`job_reset`/`adv_reset` 성공/차단/미소모).
- `KJ_PACK=work/Create_tickets/pack/kubejs python3 skilltab_qa/run_qa.py` → **148검사 ALL PASS** (스킬 초기화 버튼/모달 · 미보유/대상 없음 차단 · `skilltab:reset` 페이로드 · ok 시 모든 트리 단축키 비움/저장 · 실패 시 유지 · 서버 SP/쿨타임 초기화).

## 19. Naturalist 생활 월드 잔여 개체 정리 — 곰·고래 등 `naturalist:*` 완전 차단 (2026-12-26, 1.5.58 실기 제보)

- 제보: 형락님 2026-12-26 14:48 `"생활월드에 곰이랑 고래이런거 다나온다"`.
- **원인**
  - naturalist 2.0.7 은 1.5.57(12:21 · `8e65964`)에 들어왔고, 1.5.58(`9d482fb`, 13:09) 전까지 서버 생활 월드에 차단이 없어 `naturalist:add_animals` 바이옴 모디파이어가 넣은 50종 동물(곰 `naturalist:bear`/`black_bear` · 고래 `naturalist:whale` · 사슴·새·물고기·상어 등)이 자연 스폰됐다. 바닐라 동물과 같은 영속 개체라 청크에 저장된 채 남는다. ("고래"는 `naturalist:whale` — 팩 140 jar 중 고래 엔티티는 naturalist 뿐)
  - 1.5.58 의 차단 3종(InControl `config/incontrol/spawn.json` · `RpgModSpawnBlock` `checkSpawn` · `kubejs/data/naturalist/neoforge/biome_modifier/` 5개 no-op)은 모두 **새로 스폰되는 것만** 막고, 이미 저장된 개체를 지우는 코드가 없었다.
  - **서버 PC 에 내려가는 `server-pack.zip` 은 `kubejs/server_scripts/`(78개)만 담는다.** → InControl naturalist 규칙과 biome_modifier 덮어쓰기, `ant_hill` loot_table 덮어쓰기는 서버 PC 에 도달하지 않는다. (KubeJS 데이터팩은 모드 데이터팩 뒤에 들어가 덮어쓰기가 유효하지만 — `ServerScriptManager.createPackResources` 의 `findAfterModsIndex` — 파일 자체가 클라·싱글에만 있으면 서버 월드에는 적용되지 않는다.) 그래서 서버에서 확실히 도는 차단은 `server_scripts` 뿐이다.
- **수정 — 신규 `pack/kubejs/server_scripts/NaturalistLifeBlock_Server_v1.js`** (server-pack 포함 대상)
  - `EntityEvents.spawned`(EntityJoinLevelEvent): 생활 월드 3종(`minecraft:overworld` · `the_nether` · `the_end`)에 `naturalist:*` 가 들어오면(자연 스폰 잔여 · 청크 로드 복원 · /summon · 스폰 알 · 사육 · 양동이 · 개미언덕 `addFreshEntity` · 알 부화 …) 취소 + `discard()`. 청크에 저장돼 있던 개체는 그 청크를 처음 불러올 때 사라진다.
  - `ServerEvents.loaded` 1회 + `ServerEvents.tick` 50틱(2.5초)마다 생활 월드 3종의 로드된 `naturalist:*` 를 조용히 `discard()`(죽음 소리·드롭 없음).
  - 모험 차원(`kubejs:rrpg` · `kubejs:rrpg_boss`)과 그 밖의 차원은 대상이 아니다 — RRPG 2구역 숲 `naturalist:bear`/`boar`(`rrpg_zone_spawn` · `RRPG_MobSpawner` `/summon`) 100% 유지.
  - 기존 `RpgModSpawnBlock_Server_v1.js`(자연 스폰 4사유 취소) · `NaturalistDropBlock_Server_v1.js` · `NaturalistRecipeBlock_Server_v1.js` 는 그대로.
- **검증**
  - `naturalist_block_work/qa/naturalist_life_block_qa.py` → **ALL PASS (111 checks)** — jar 사실(50종 · whale) · 고래 정체 · 1.5.58 기존 차단 유지 · 정적 검사 · QuickJS `EntityEvents.spawned` 21/21 · sweep(loaded 1회 · tick 50주기 · iterator/size-get/array) · RRPG 무간섭 · server-pack 경로.
  - `newmob_isolation_work/qa/newmob_isolation_qa.py` (REPO=naturalist_block_work/repo) → **ALL PASS (212 checks)**.
  - `KJ_PACK=naturalist_block_work/repo/pack/kubejs python3 audit_qa/run_all.py` → **9/9 ALL PASS** (rhino parse 196파일 0 err · redecl 0 · block-scope 0 · lint fatal 0 · events 0 · ids 0 · channels 0 · load smoke client 116·server 123 0 fail).
  - → 같은 날 오후 형락님 변경으로 생활 월드 자연 스폰은 **20번**에서 다시 허용됐다(아이템 차단·모험 차원은 유지).

## 20. Naturalist 생활 월드 자연 스폰 재허용 — 아이템 차단은 유지 (2026-12-26, 형락님 변경)

- 형락님 변경: `"고래하고 곰하고 생활월드에 나오게 그냥하고 대신 드롭템 안주게해"` — 19번의 생활 월드 격리 가운데 **자연 스폰만** 해제하고, `naturalist:*` 아이템 차단(드롭·조합법·JEI·개미언덕)과 모험 차원 숲 곰·멧돼지는 그대로 둔다. (릴리즈 태그 없음 · `PATCH_NOTES.txt` 무변경)
- **해제 (자연 스폰 허용)**
  - `pack/kubejs/server_scripts/NaturalistLifeBlock_Server_v1.js` **삭제** — 생활 월드 `EntityEvents.spawned` 취소 + loaded/2.5초 sweep 해제 → 곰(`naturalist:bear`/`black_bear`)·고래(`naturalist:whale`) 등 naturalist 동물이 생활 월드에 정상적으로 스폰·잔존한다.
  - `RpgModSpawnBlock_Server_v1.js` `BLOCK_NS` 에서 `'naturalist': true` **제거** → 남은 차단은 `cataclysm` · `wom` 뿐.
  - `pack/config/incontrol/spawn.json` naturalist 규칙 2개 **제거** → 8개 규칙(RRPG 4 · cataclysm 2 · wom 2)은 9d482fb 이전과 100% 동일.
  - `pack/kubejs/data/naturalist/neoforge/biome_modifier/` no-op 덮어쓰기 **5개 삭제** → jar 원본 `naturalist:add_animals` 등 모디파이어가 그대로 동작한다.
- **유지 (아이템 차단 — 무변경)**
  - `NaturalistDropBlock_Server_v1.js` — 생활 월드 3종 몹 사망 드롭에서 `naturalist:*` 전부 제거 (여우 입 `music_disc_wild_ones` 포함). 곰·고래 등을 잡아도 `naturalist:*` 아이템은 떨어지지 않는다. 모험·보스 차원(`kubejs:rrpg` · `kubejs:rrpg_boss`)·플레이어·바닐라 드롭은 그대로.
  - `NaturalistRecipeBlock_Server_v1.js` (조합법 102개 제거) · `NaturalistJeiHide_Client_v1.js` (JEI 숨김) · `pack/kubejs/data/naturalist/loot_table/blocks/ant_hill.json` (`pools: []`).
  - 모험 차원(`kubejs:rrpg`) 2구역 숲 `naturalist:bear`/`naturalist:boar` `/summon` 스폰 · 선공 · 멧돼지 반피 반격(50% 즉시 항전 / 50% 1.0~4.5초 유턴 돌진 · `rrpg_boar_enraged`) — 변경 없음.
- **참고**: `pack/kubejs/data/kubejs/tags/worldgen/biome/isolation_empty.json` (빈 바이옴 태그)은 이제 참조하는 파일이 없다 — 무해해서 남겨 두었다.
- **검증**
  - `naturalist_spawn_allow_work/qa/naturalist_spawn_allow_qa.py` → **ALL PASS (134 checks)** — 삭제 4종 · InControl 8규칙/naturalist 0 · QuickJS `RpgModSpawnBlock` 43/43 (생활 월드 3종 naturalist:* 4사유 통과 · cataclysm/wom 차단 유지 · RRPG 규칙 무변경) · `NaturalistDropBlock` 15/15 (생활 월드 naturalist:* 0개) · 조합법 2필터 · JEI 2필터 · ant_hill `pools []` · RRPG 숲 곰·멧돼지/반피 반격 보존.
  - `KJ_PACK=naturalist_block_work/repo/pack/kubejs python3 audit_qa/run_all.py` → **9/9 ALL PASS** (rhino parse 195파일 0 err · redecl 0 · block-scope 0 · lint fatal 0 · events 0 · ids 0 · channels 0 · load smoke client 116·server 122 0 fail).

## 21. Hybrid Aquatic 1.7.5 추가 — 자연 스폰·월드젠·드롭·조합법·거래·JEI 전면 차단, 3D 모델만 사용 (2026-12-26, main만 · 미릴리즈)

- 형락님 지시: `"Hybrid Aquatic 이거 넣고 자연스폰 막고 아이템드롭도막고 모델링만 가져와서 쓰자"` — jar 는 넣되 **월드에는 아무것도 내보내지 않고** 3D 모델(225개)만 뽑아 쓰기 위한 준비. (릴리즈 태그 없음 · `PATCH_NOTES.txt` 무변경)
- **추가 jar 3종** (`pack/mods/`, 모드 140 → 143개). 전부 Modrinth 공식 파일, sha1·sha256·sha512 대조 완료.
  - `hybrid_aquatic-neoforge-1.21.1-1.7.5.jar` (7,388,926 B · modId `hybrid_aquatic` · sha1 `30dadd74…` · sha256 `3e1ce220…`)
  - `hapi-neoforge-1.21.1-1.2.1.jar` (725,135 B · modId `hapi` · Hybrid API — 필수 의존성 · sha1 `5a0feb24…`)
  - `lithostitched-1.8.1-neoforge-21.1.jar` (1,023,751 B · modId `lithostitched` — 필수 의존성 · sha1 `88cdded5…`). 안에 `META-INF/jarjar/apollib-1.2.0-neoforge-21.1.jar`(필수 의존성 apollib)가 동봉돼 별도 jar 는 넣지 않았다.
  - 기존 보유 충족: geckolib 4.9.6(`[4.8.3,)`) · kotlinforforge 5.13.0(`[4,)`) · curios 9.6.1(선택) · NeoForge 21.1.268(`[21.1.150,)`). modId 중복 없음.
- **pack/config/hybrid_aquatic.json (신규)** — `data_version: 9`(jar 기본값과 동일, 낮으면 리셋되므로 정확히 9) · `enable_wandering_trader_trades` · `enable_villager_trades` · `add_fishing_loot` 모두 false · `biomes.enableBiomes` + 14개 generate* 전부 false · `worldgen_features` 8개 전부 false · `spawn_configuration: []`.
  - `enableBiomes=false` 는 소스에서 확인: lithostitched `biome_injector` 22개·`worldgen_modifier` 표면규칙 15개가 모두 `hybrid_aquatic:biome_enabled` 프레디킷이라 전부 비활성(바이옴 15종 미생성).
  - **주의: NeoForge 1.7.5 는 config 의 거래/낚시 플래그를 무시한다** — `HACustomTrades`·`HAGlobalLootModifier` 는 Fabric 경로에만 검사가 있고 NeoForge 에선 무조건 동작 → 아래 데이터·스크립트 차단으로 막았다.
- **자연 스폰 차단**
  - `RpgModSpawnBlock_Server_v1.js` `BLOCK_NS` 에 `'hybrid_aquatic': true` 추가 (기본 월드 3종 · NATURAL/CHUNK_GENERATION/STRUCTURE/PATROL 만 차단 · COMMAND/SPAWN_EGG/SPAWNER/BREEDING/BUCKET 허용 · RRPG 정책 무변경).
  - `pack/config/incontrol/spawn.json` hybrid_aquatic 기본 월드 규칙 2개(POSITION + `when: finalize`) 추가 → 총 10규칙(RRPG 4 · cataclysm 2 · wom 2 · hybrid_aquatic 2).
- **월드젠 차단 — `pack/kubejs/data/hybrid_aquatic/` 덮어쓰기 445파일 (+ `data/minecraft/loot_table/blocks/` 2 · `data/kubejs/tags/worldgen/structure/` 1)**
  - `neoforge/biome_modifier/*.json` **415개 전부** no-op — `{"type":"neoforge:remove_spawns","biomes":"#kubejs:isolation_empty","entity_types":["minecraft:pig"]}` (jar 원본: `neoforge:add_spawns` 377 — 자연 스폰 · `hybrid_aquatic:config_gated_features` 36 — 해초/산호/조개/열수분출구 등 기능 · `neoforge:remove_features` 2 — 바닐라 깊은 바다 해초·켈프·따뜻한 바다 식생 제거. no-op 으로 바이옴 추가를 전부 없애고 바닐라 식생 제거 부작용도 되돌림). `neoforge:none` 은 2개 이상 쓰면 크래시(#3323)라 미사용.
  - `lithostitched/worldgen_modifier/surface_rule/*.json` 15개 → `{"type":"lithostitched:no_op"}`.
  - `hybrid_aquatic/density_function_wrapper/*.json` 2개 → **항등** `{"type":"minecraft:mul","argument1":{"type":"hybrid_aquatic:wrapped_marker"},"argument2":1.0}` (원본은 해구·바다 깊이용 overworld/offset 덮어쓰기 — `DensityFunctionWrappers.apply` 는 config 무관하게 서버 loadLevel 마다 실행. 맨몸 marker 는 HolderHolder 가 아니라 isMarker 가 false 라 0.0 이 되므로 반드시 HOLDER_HELPER_CODEC 를 쓰는 mul 안에 넣어야 함).
  - `worldgen/density_function/trench/*.json` 3개(carver·cleanup_carver·biome_depth) → `{"type":"minecraft:constant","argument":1000000.0}` — `TrenchCarver.apply`(MinecraftServerMixin, config 무관)가 `min(밀도, carver)` 로 해구를 파는 것을 무력화(min(x, 1000000.0)=x). ※ 1.5.59는 `1.0e30`으로 넣었다가 `DensityFunctions.NOISE_VALUE_CODEC = Codec.doubleRange(-1000000.0, 1000000.0)` 범위 밖이라 `Failed to parse either … Second: Value 1.0E30 outside of range [-1000000.0:1000000.0]`로 서버 부팅이 막혔고, 1.5.60에서 상한값 1000000.0으로 수정.
  - `neoforge/structure_modifier/{shipwreck,shipwreck_beached}.json` 2개 → `neoforge:remove_spawns` + `#kubejs:isolation_empty_structures` no-op (원본은 바닐라 난파선에 백상아리·코코넛게 스폰 추가).
  - `worldgen/structure_set/whale_falls.json` → `structures: []` · `worldgen/structure/whale_fall.json` → `biomes: []` (고래사체 구조물 — whale_fall_1~3.nbt).
  - `loot_modifiers/fishing_{fish,treasure}.json` 2개 → `chance: 2.0`(nextFloat()>=2.0 절대 거짓) + `loot_table/gameplay/fishing/ha_{small,medium,large}_fish · ha_crates` 4개 → `pools: []` (바닐라 낚시에 하이브리드 물고기·상자 50%/25% 치환하던 것을 이중 차단).
  - `minecraft/loot_table/blocks/{fire_coral_fan,dead_fire_coral_fan}.json` → 바닐라 원본 복원 (모드가 silk touch 시 `hybrid_aquatic:leaf_coral_fan` / `bleached_brain_coral_fan` 을 주도록 바꿔 둔 것을 되돌림).
  - 비워 둔 것: `lithostitched/biome_injector` 22개(위 config 프레디킷이 끔) · `worldgen/biome` 15개 · `configured/placed_feature` 37/38개(전부 위 415 no-op 으로 참조되지 않음).
- **신규 server_scripts 3개**
  - `HybridAquaticRecipeBlock_Server_v1.js` — `event.remove({mod:'hybrid_aquatic'})`(288/288; 그중 7개는 결과가 바닐라: bone_meal · dried_kelp 3종 · gunpowder · sponge · trident) + `{output:/hybrid_aquatic:/}` + `{mod:'hapi'}`(creature_net 1개).
  - `HybridAquaticBlock_Server_v1.js` — `LivingDropsEvent` **전 차원**: (①) 아이템 ID `hybrid_aquatic:*` 제거 · (②) 죽은 몹이 `hybrid_aquatic:*` 개체면 바닐라 아이템(ink_sac·leather·nautilus_shell 등) 포함 **드롭 전부 제거** · 플레이어·다른 모드 드롭 무간섭.
  - `HybridAquaticTradeBlock_Server_v1.js` — `VillagerTradesEvent` · `WandererTradesEvent` 를 **LOWEST** 우선순위로 구독: 각 `ItemListing.getOffer(null, RandomSource)` 결과가 `hybrid_aquatic:*`/`hapi:*` 인 항목만 목록에서 제거(어부 주민 거래 16종 · 떠돌이 상인 상어 인형 8종). NeoForge 가 config 플래그를 무시하기 때문.
- **신규 client_scripts 1개** — `HybridAquaticJeiHide_Client_v1.js` (`@hybrid_aquatic` · `/^hybrid_aquatic:/` · `@hapi` · `/^hapi:/`).
- **단축키 0** — jar 에 `key.*` lang/KeyMapping 없음 → `options.txt` 무변경.
- **3D 모델 전수 목록** — `hybrid_aquatic_work/3d_models_report.md` (geo 225개 · fish 110 · shark 14 · cephalopod 11 · jellyfish 16 · crustacean 21 · critter 9 · mammal 10 · miniboss 7 · armor 14 · block 5 · misc 3 · root 5; 애니 170 · 텍스처 1,133(엔티티 459)). 우리 32종 중 **15종 1:1**(고등어·잉어·송어·농어·우럭·참치·복어·심해아귀·상어·전갱이·문어·개복치·실러캔스·산갈치·범고래) · 대체 추천 6 · 없음 11. 라이선스는 ARR(All Rights Reserved).
- **참고(서버 배포)**: `Create-Server` 1.0.15(`main.py`)는 `pack.zip`(mods · config · kubejs · defaultconfigs) + `server-pack.zip`(`kubejs/server_scripts`)을 합쳐 동기화하고 config 는 파일 단위 덮어쓰기다 → 이번 `pack/config/hybrid_aquatic.json` · `data/` 덮어쓰기 · `server_scripts` 모두 서버 PC 에 반영된다. (§19 의 "server-pack 만 서버로 간다" 메모는 부정확 — server-pack 은 server_scripts 추가분이고 본체는 pack.zip 이다.)
- **검증** — `hybrid_aquatic_work/qa/hybrid_aquatic_qa.py` **ALL PASS (186 checks)** · `KJ_PACK=hybrid_aquatic_work/repo/pack/kubejs python3 audit_qa/run_all.py` **9/9 ALL PASS**. 인게임 미검증(서버·클라 재시작 후 확인 항목): 바이옴/해구 미생성 · 서버 크래시 없음 · 어부 거래 목록 · 낚시 결과 · JEI 숨김.

## 22. Bosses of Mass Destruction 1.3.3 추가 — 자연 스폰·구조물 생성·드롭·조합법·JEI 전면 차단 (2026-12-27, main만 · 미릴리즈)

- 형락님 지시: `"그거넣고 자연스폰 막고 구조물 생성 막고"` + `"jei막고 아이템드롭도막고"` — `kubejsrpg에 식물 보스 모드이름뭐야` → BOMD(void_blossom). 사용자 메모: `"20렙 초반 보스 그거 쓸꺼야"` (Void Blossom 을 별도 보스 연결 작업에서 사용 예정 — RRPG_* · 보스 스크립트는 이번 작업에서 무변경). (릴리즈 태그 없음 · `PATCH_NOTES.txt` 무변경)
- **추가 jar 2종** (`pack/mods/`, 모드 143 → 145개). 전부 Modrinth 공식 파일, sha1·sha256·sha512 대조 완료.
  - `BOMD-NeoForge-1.21-1.3.3.jar` (1,952,017 B · modId `bosses_of_mass_destruction` · NeoForge 1.21/1.21.1 · sha1 `446ff63a…` · sha256 `93da8753…`). jarjar `mixinextras-neoforge-0.4.1.jar` 동봉.
  - `CerbonsAPI-NeoForge-1.21-1.3.0.jar` (250,545 B · modId `cerbons_api` — 필수 의존성 · sha1 `3f0d3eed…` · sha256 `5c750762…`). 아이템·블록·에셋 없는 순수 API.
  - 기존 보유 충족: geckolib 4.9.6(`[4.5.8,)`) · cloth-config 15.0.140(`[15.0.140,)`) · architectury 13.0.12 · NeoForge 21.1.268(`[21.0,)`). modId 중복 없음.
- **jar 사실** — 엔티티 10(보스 4: `lich` · `obsidilith` · `gauntlet` · `void_blossom` + 발사체 6: `blue_fireball` · `comet` · `soul_star` · `charged_ender_pearl` · `spore_ball` · `petal_blade`) · 아이템 21(비블록 9 + 블록아이템 12) · 블록 12 · 레시피 7 · loot_table 9(entities 2 · chests 3 · blocks 4) · structure 4(`jigsaw` 3 + `bosses_of_mass_destruction:void_blossom` 1) · structure_set 4 · template_pool 4 · biome `has_structure` 태그 5 · advancement 11 · biome_modifier 0 · placed/configured feature 0 · `key.*` 0(options.txt 무변경).
- **자연 스폰 차단**
  - `RpgModSpawnBlock_Server_v1.js` `BLOCK_NS` 에 `'bosses_of_mass_destruction': true` 추가 + `EXTRA_MOB_SUMMONED_NS` — BOMD 보스는 구조물 스포너 블록(`SimpleMobSpawner`)이 `MOB_SUMMONED` 로 띄우므로 BOMD 에 한해 생활 월드 3종에서 `MOB_SUMMONED` 도 차단(다른 모드·바닐라의 `MOB_SUMMONED` 는 그대로 · `/summon` COMMAND·`SPAWN_EGG` 허용 유지 · RRPG 정책 무변경).
  - `pack/config/incontrol/spawn.json` BOMD 기본 월드 규칙 2개(POSITION + `when: finalize` · spawntype 5: NATURAL · CHUNK_GENERATION · STRUCTURE · PATROL · MOB_SUMMONED) 추가 → 총 12규칙(RRPG 4 · cataclysm 2 · wom 2 · hybrid_aquatic 2 · BOMD 2).
- **구조물 생성 차단 — `pack/kubejs/data/bosses_of_mass_destruction/` 덮어쓰기 22파일**
  - `worldgen/structure_set/{gauntlet_arena,lich_tower,obsidilith_arena,void_blossom}.json` 4/4 → `structures: []` (placement 원본과 동일).
  - `worldgen/structure/{gauntlet_arena,lich_tower,obsidilith_arena,void_blossom}.json` 4/4 → `biomes: []` (다른 키·type·spawn_overrides·start_pool 원본 유지).
  - `tags/worldgen/biome/has_structure/{gauntlet_arena,lich_tower,obsidilith_arena,void_blossom,none}.json` 5/5 → `{"replace": true, "values": []}`.
- **드롭 차단 (전 차원 · 아이템 0건)**
  - `BomdDropBlock_Server_v1.js` — ① `LivingDropsEvent`: 아이템 ID `bosses_of_mass_destruction:*` 제거 + 죽은 몹이 BOMD 개체(보스 4종)면 바닐라(bone·diamond·book 등) 포함 **드롭 전부 제거**(플레이어·다른 모드 무간섭). ② `EntityEvents.spawned`: BOMD 아이템 `ItemEntity` 는 진입 취소+discard — `LichKillCounter`(NeoEvents.onLivingDeath)가 플레이어의 언데드 처치 누적 50의 배수마다 `spawnAtLocation(soul_star)` 로 **LivingDropsEvent 를 건너뛰고 직접 띄우는 경로**까지 막는다(생활 월드 포함 전 차원).
  - `data/bosses_of_mass_destruction/loot_table/` 9/9 → `pools: []` — entities 2(`lich` · `void_blossom`) · chests 3(`gauntlet` · `lich_tower` · `obsidilith`) · blocks 4(`levitation_block` · `mob_ward` · `monolith_block` · `void_lily`).
- **조합법 차단** — `BomdRecipeBlock_Server_v1.js`: `event.remove({mod:'bosses_of_mass_destruction'})`(7/7) + `{output:/bosses_of_mass_destruction:/}`.
- **JEI 숨김** — `BomdJeiHide_Client_v1.js`: `RecipeViewerEvents.removeEntries("item", ...)` 필터 `@bosses_of_mass_destruction` · `/^bosses_of_mass_destruction:/`.
- **RRPG 차원 `/summon` 주의 (변경 없음 · 보고 사항)** — `RRPG_MobSpawner_Server_v1.js` `isAllowedRrpgEntity()` 는 `raks_mobs:*` · `rrpg_zone_spawn` 태그 `naturalist:bear/boar` · `rrpg_dummy` · `KEEP_BOSS_TAGS`(`rrpg_boss` · `rrpg_boss_spore` · `rrpg_boss_add` · `rrpg_boss_minion`)만 허용한다. `RpgModSpawnBlock` 은 RRPG 차원 `COMMAND` 를 허용하지만, 곧바로 `EntityEvents.spawned`(EntityJoinLevelEvent)가 허용 목록 밖 Mob 을 취소 + 5초 sweep 이 discard 한다 → **태그 없는 `/summon bosses_of_mass_destruction:void_blossom` 은 RRPG 차원(`kubejs:rrpg` · `kubejs:rrpg_boss`)에서 취소된다**. 별도 보스 연결 작업 때 필요한 것: (a) summon NBT 에 `{Tags:["rrpg_boss"]}` 를 붙이거나(즉시 통과 · `RpgLevel` 은 `rrpg_boss` 태그 개체의 스케일을 건드리지 않음 · `RpgBossMeter` 가 보스 표시), (b) `RRPG_MobSpawner` `isAllowedRrpgEntity()` 에 `bosses_of_mass_destruction:void_blossom` 같은 허용 ID 를 추가/전용 태그 허용. **생활 월드 `/summon` 은 태그 없이도 그대로 허용**(RpgModSpawnBlock COMMAND 허용 · RRPG_MobSpawner 대상 차원 아님).
- **검증** — `bomd_work/qa/bomd_qa.py` **ALL PASS (354 checks)** · `KJ_PACK=bomd_work/repo/pack/kubejs python3 audit_qa/run_all.py` **9/9 ALL PASS** (rhino parse 202 · load smoke client 118 · server 127). 인게임 미검증(서버·클라 재시작 후 확인 항목): 서버 크래시 없음(모드 로드 · mixinextras 0.4.1 중복 여부) · BOMD 구조물/바이옴 미생성 · JEI 숨김 · 처치 드롭 0건.

## 23. Iron's Spells 'n Spellbooks 1.21.1-3.16.5 + Mowzie's Mobs 1.8.2 추가 — 생활 월드 영향 0 전면 차단 (2026-12-28, main만 · 미릴리즈)

- 형락님 지시: `"Iron's Spells 'n Spellbooks 넣고 Mowzie's Mobs 넣고 / 생활월드에 영향없이 다막아"` (릴리즈 태그 없음 · `PATCH_NOTES.txt` 무변경 · RRPG_*·보스 스크립트 무변경)
- 두 모드 모두 예전에 팩에 있던 것을 되돌려 넣은 것이다 — Mowzie's Mobs 는 2026-12-23 모드 정리(`34003c2`) 때, Iron's Spells 는 2026-12-20 2차분 제거(`8c830b3`) 때 빠졌다. 당시 차단은 Mowzie `structure_set` 4개 · Iron's `structure_set` 9개 덮어쓰기와 `spawn.json`·`BLOCK_NS` 뿐이었고, 드롭·루팅·거래·월드젠 feature·마을 `priest_house`·떠돌이 상인 거래는 막지 않았다. 이번에는 **BOMD(§22) 표준**으로 생활 월드(오버월드·네더·엔드)에 아무것도 남지 않게 전부 막았다.
- **추가 jar 4종** (`pack/mods/`, 모드 **145 → 149개**). 전부 Modrinth 공식 파일 sha1·sha256·sha512 대조 완료(이전 커밋의 같은 jar blob 과 바이트 동일 — `git hash-object` 일치).

| 모드 | 파일 | 크기 | modId | 비고 |
|---|---|---|---|---|
| Iron's Spells 'n Spellbooks | `irons_spellbooks-1.21.1-3.16.5.jar` | 14,079,219 B | `irons_spellbooks` | sha1 `c64909cf…` · sha256 `d2b30462…` · release 2026-12-19 |
| Mowzie's Mobs | `mowziesmobs-1.21.1-1.8.2.jar` | 36,042,925 B | `mowziesmobs` | sha1 `d64475cd…` · sha256 `b8e7e39f…` · release 2026-03-15 |
| Iron's Lib | `irons_lib-1.21.1-2.5.0.jar` | 515,870 B | `irons_lib` | Iron's Spells 필수 라이브러리 · sha1 `bff0d76b…` |
| Player Animator | `player-animation-lib-forge-2.0.4+1.21.1.jar` | 203,149 B | `playeranimator` | Iron's Spells 필수 (애니메이션 라이브러리) · sha1 `05be8ddc…` |

- **의존성 (mods.toml 직접 확인 · 전부 충족)**
  - `irons_spellbooks` 필수: neoforge `[21.0.0-beta,)`(설치 21.1.268) · minecraft `[1.21.1,1.21.2)` · geckolib `[4.7.5.1,)`(설치 4.9.6) · playeranimator `[2.0.1+1.21.1,)`(2.0.4+1.21.1 신규) · curios `[9.0.5+1.21.0,)`(설치 9.6.1) · irons_lib `[1.21.1-2,1.21.1-3)`(2.5.0 신규).
  - `irons_lib` 필수: neoforge `[21.1.221,)` · minecraft `[1.21.1]` · geckolib `"4.9.3"`(브래킷 없는 soft 요구 — 설치 4.9.6, 로드 차단 아님) · `irons_patreon_lib` incompatible(미설치).
  - `mowziesmobs` 필수: neoforge `[21.1.1,21.2)` · minecraft `[1.21, 1.21.2)` · geckolib `[4.8.3,)`(BEFORE).
  - `playeranimator`: minecraft `[1.21,1.21.2)`.
  - 기존 pack/mods 145 jar 전수 `mods.toml` 교차 검증: 새 modId 4개와 중복 0 · 새 라이브러리를 요구하는 기존 모드 0. `caelus`·`apothic_attributes` 는 이 버전 의존성에 없다(3.16.5 deps = playeranimator·geckolib·curios·irons_lib 4개뿐).
- **jar 사실 (직접 확인)**
  - Iron's Spells: 엔티티 키 95(`necromancer` · `ice_spider` · `catacombs_zombie` · `cryomancer` · `pyromancer` · `priest` · `dead_king` · `fire_boss`(Tyros) 등 + 주문 발사체·소환수) · 아이템 키 297 · 블록 키 27 · 레시피 **261**(data/irons_spellbooks/recipe) + `data/minecraft/recipe/alchemist_cauldron/soak_crying_obsidian.json` 1 · loot_table **120**(blocks 19 · chests 57 · entities 22 · magic_items 12 · spawners 3 · test 7) · structure **9** · structure_set **9** · template_pool 54 · processor_list 11 · **biome_modifier 2**(`add_mithril_ore` = `neoforge:add_features` 미스릴 광석 · `necromancer_spawns` = `neoforge:add_spawns`) · placed_feature 1(`ore_mithril_placement`) · configured_feature 1(`ore_mithril_feature`) · **loot_modifiers 19**(global 목록 `data/neoforge/loot_modifiers/global_loot_modifiers.json` — 바닐라 상자 8 · 바닐라 몹 5 · trial chamber 6) · has_structure 바이옴 태그 7 · 차원 `irons_spellbooks:pocket_dimension` 1 · `rs_pool_additions` 11 / `rs_pieces_spawn_counts` 13(대상 `repurposed_structures` — 미설치라 무동작) · advancement 179 · 단축키 `key.irons_spellbooks.*` 21개(기본 할당 UNKNOWN — `options.txt` 무변경) · jarjar 없음.
  - Iron's 코드 경로: `IceSpiderPatrolSpawner`(config `iceSpiderPatrols`, 눈·얼음 바이옴 비 올 때 `ice_spider` 를 **PATROL** 로 소환) · `VillageAddition`(ServerAboutToStartEvent — `priestHouseWeight` 가 0 이하면 return, >0 이면 바닐라 `minecraft:village/plains·taiga/houses` 풀에 `irons_spellbooks:priest_house` 추가) · `AdditionalWanderingTrades`(떠돌이 상인 거래 등록 이벤트 LOWEST — config `additionalWanderingTraderTrades`) · `BossLootHandler`(보스 사망 시 `_per_player` 루트 결과를 ItemEntity 로 직접 addFreshEntity) · `IceSpiderEntity.onPreyKilled`(LivingDropsEvent 에서 동물 드롭 조작). **주민(마을 주민) 거래 추가 없음**.
  - Mowzie's Mobs: 엔티티 키 30(실제 몹: `foliaath` · `baby_foliaath` · `naga` · `umvuthana_*`(raptor·crane·follower) · `umvuthi` · `ferrous_wroughtnaut` · `frostmaw` · `sculptor` · `elokosa_howler` · `elokosa_follower_howler` · `grottol` · `bluff` · `lantern` 등) · 아이템 키 116 · 블록 키 8 · 레시피 **12** · loot_table **26**(blocks 7 · chests 2 · entities 17) · structure **4**(`wrought_chamber` · `frostmaw_spawn` · `monastery` · `umvuthana_grove`) · structure_set **4** · template_pool 44 · processor_list 1 · **biome_modifier 1**(커스텀 타입 `mowziesmobs:mowzie_mob_spawns` — `SpawnHandler.addBiomeSpawns` + `StructureTypeHandler.addBiomeSpawns`) · feature 0 · loot_modifier 0 · 차원 0 · has_structure 바이옴 태그 1(`has_mowzie_structure` = `#c:is_overworld`) · 단축키 0 · 거래 등록 없음(Sculptor/Umvuthi 거래는 전용 GUI).
- **자연 스폰 차단**
  - `RpgModSpawnBlock_Server_v1.js`: `BLOCK_NS` 에 `'irons_spellbooks': true` · `'mowziesmobs': true` 추가(4 → **6개**), `EXTRA_MOB_SUMMONED_NS` 에도 둘 추가(BOMD 1 → **3개** — 생활 월드 3종에서 이 두 모드의 MOB_SUMMONED 도 차단, 다른 모드·바닐라의 MOB_SUMMONED 는 그대로 허용).
  - `pack/config/incontrol/spawn.json`: 두 모드 기본 월드 규칙을 각각 2개(POSITION + `when: finalize` · 생활 월드 3종 · spawntype 5 `NATURAL` · `CHUNK_GENERATION` · `STRUCTURE` · `PATROL` · `MOB_SUMMONED`) 추가 → **16규칙**(RRPG 4 · cataclysm 2 · wom 2 · hybrid_aquatic 2 · BOMD 2 · irons_spellbooks 2 · mowziesmobs 2). 기존 12규칙 무변경.
  - `pack/kubejs/data/irons_spellbooks/neoforge/biome_modifier/necromancer_spawns.json` → `neoforge:remove_spawns` + `#kubejs:isolation_empty` + `minecraft:pig` no-op(hybrid_aquatic 415개와 같은 형식 · `neoforge:none` 미사용).
  - `pack/kubejs/data/mowziesmobs/neoforge/biome_modifier/mowzie_mob_spawns.json` → 같은 no-op. (커스텀 타입 모디파이어가 바이옴 스폰 목록에 넣던 foliaath·umvuthana_raptor·grottol·lantern·naga·bluff·elokosa_howler 와 구조물 바이옴 등록이 모두 멈춘다.)
- **생활 월드 개체 전면 차단 — `IronsSpellbooksLifeBlock_Server_v1.js` · `MowzieLifeBlock_Server_v1.js` (신규 server_scripts 2개)**
  - `EntityEvents.spawned`(EntityJoinLevelEvent): 생활 월드 3종에서 `irons_spellbooks:*` / `mowziesmobs:*` 엔티티가 들어오면 **취소 + `discard()`** — 자연 스폰 잔여 · 청크 로드 복원 · `/summon` · 스폰 알 · 스포너 · 구조물 소환 · 소환수 · 코드 addFreshEntity · 투사체까지 사유를 가리지 않는다.
  - **명시 태그 예외**: `rrpg_boss` · `rrpg_boss_spore` · `rrpg_boss_add` · `rrpg_boss_minion` · `rrpg_boss_void` · `rrpg_dragon_boss` · `rrpg_dummy` · `rrpg_zone_spawn` · `rrpg_mob` 이 붙은 개체는 통과. (앞 5개는 `RRPG_MobSpawner_Server_v1.js` `KEEP_BOSS_TAGS` 와 같은 집합, `rrpg_mob` 은 나중에 일반 몹으로 꺼내 쓸 때 쓰는 예약 태그.)
  - `ServerEvents.loaded` 1회 + `ServerEvents.tick` 50틱(2.5초)마다 생활 월드 3종에 로드된 대상 네임스페이스 개체를 조용히 `discard()`(태그 개체·플레이어·다른 모드·바닐라·이미 죽은 개체는 제외). NaturalistLifeBlock(§19) 과 같은 방식.
  - 모험·보스 차원(`kubejs:rrpg` · `kubejs:rrpg_boss`)과 그 밖의 차원(`irons_spellbooks:pocket_dimension` · `deeperdarker:otherside` 등)은 대상 아님 — `RRPG_MobSpawner_Server_v1.js` 무변경.
- **구조물·월드젠·광물·마을 차단 — `pack/kubejs/data/irons_spellbooks/` 167파일 · `pack/kubejs/data/mowziesmobs/` 36파일 (합 203파일)**
  - Iron's `worldgen/structure_set/*.json` 9/9 → `structures: []`(placement 원본 유지) · `worldgen/structure/*.json` 9/9 → `biomes: []`(다른 키 원본 유지) · `tags/worldgen/biome/has_structure/*.json` 7/7 → `{"replace": true, "values": []}`.
  - Iron's `worldgen/placed_feature/ore_mithril_placement.json` → `placement: []` · `neoforge/biome_modifier/add_mithril_ore.json` → `neoforge:add_features` 를 `#kubejs:isolation_empty` 바이옴 태그로(빈 태그 → 어떤 바이옴에도 안 붙는다). **미스릴 광석(ore_mithril/deepslate_mithril_ore) 생활 월드 생성 0.**
  - Mowzie `worldgen/structure_set/*.json` 4/4 → `structures: []` · `worldgen/structure/*.json` 4/4 → `biomes: []` · `tags/worldgen/biome/has_structure/has_mowzie_structure.json` → `{"replace": true, "values": []}`.
  - `pack/config/irons_spellbooks-server.toml` (신규): `[Misc] additionalWanderingTraderTrades = false` · `[Worldgen] priestHouseWeight = 0`(VillageAddition 이 `weight <= 0` 이면 return → 바닐라 마을에 `priest_house` 미추가) · `iceSpiderPatrols = false`(눈·얼음 바이옴 아이스 스파이더 순찰 소환 off). 나머지 키는 모드 기본값 자동 채움.
    - NeoForge 의 SERVER 타입 config 는 `world/serverconfig/<파일>`(월드별 사본)이 있으면 그것을 먼저 읽고, 없으면 `config/<파일>` 을 읽는다(ServerLifecycleHooks · ConfigTracker). 이 모드는 아직 릴리즈에 들어간 적이 없어 기존 월드에 `world/serverconfig/irons_spellbooks-server.toml` 이 없으므로 `config/` 값이 그대로 적용된다. 만약 그 사본이 이미 있는 월드라면 그 파일의 세 값도 `false`/`0` 으로 맞춰야 한다(그래도 거래 오퍼 필터·LifeBlock·드롭·구조물 덮어쓰기 등 스크립트·데이터 차단은 그대로 동작한다 — config 가 무시돼 남는 것은 마을 `priest_house` 추가와 바닐라 `minecraft:potion` 결과 포션 거래뿐).
  - Iron's `pocket_dimension` 차원은 그대로 남는다(빈 평면 물 세계 · 차원 자체는 월드에 아무것도 생성하지 않음 · 들어가려면 포탈 프레임 블록·주문이 필요한데 조합법·드롭·JEI 로 얻을 수 없음). `rs_pool_additions`·`rs_pieces_spawn_counts` 는 `repurposed_structures`(미설치) 대상이라 무동작.
- **드롭·루팅 전면 차단 (전 차원)**
  - `IronsSpellbooksDropBlock_Server_v1.js` · `MowzieDropBlock_Server_v1.js`(신규) — ① `LivingDropsEvent`: 아이템 ID 가 해당 네임스페이스면 제거 + 죽은 몹 자체가 해당 네임스페이스 개체면 바닐라 아이템 포함 드롭 **전부** 제거(플레이어·다른 모드·바닐라 무간섭). ② `EntityEvents.spawned`: 그 네임스페이스 아이템 `ItemEntity` 진입 취소 + discard — Iron's `BossLootHandler` 직접 spawn, Mowzie `spawnAtLocation`(Grottol·Umvuthana 가면·Sculptor 보상) 같은 **코드 직접 드롭**까지 막는다.
  - `data/irons_spellbooks/loot_table/` 120/120 → `pools: []`(type·random_sequence 원본 유지) · `data/mowziesmobs/loot_table/` 26/26 → `pools: []`.
  - `data/irons_spellbooks/loot_modifiers/` 19/19 → `conditions` 를 `[{"condition":"minecraft:random_chance","chance":0.0}]` 로 교체(다른 키 유지) — 바닐라 상자(엔드 시티·고대 도시·근거지·던전·요새·황무지 사원·마을·폐광·난파선·보루·시련의 전당)·바닐라 몹(stray·hoglin·evoker·blaze·ender dragon)에 아이템을 더하거나(trial pot 교체 replace_loot 포함) 끼워 넣는 경로 차단. `global_loot_modifiers.json` 은 덮어쓰지 않았다(다른 모드 7개 목록 보존).
- **조합법 차단**
  - `IronsSpellbooksRecipeBlock_Server_v1.js`: `event.remove({mod:'irons_spellbooks'})`(261/261) + `{output:/irons_spellbooks:/}` + `{id:'minecraft:alchemist_cauldron/soak_crying_obsidian'}`(minecraft 네임스페이스 brew 레시피 1개 — mod 필터에도 output 필터에도 안 걸려서 정확히 따로 제거).
  - `MowzieRecipeBlock_Server_v1.js`: `event.remove({mod:'mowziesmobs'})`(12/12) + `{output:/mowziesmobs:/}`.
- **떠돌이 상인 거래 차단 — `IronsSpellbooksTradeBlock_Server_v1.js` (신규)**
  - 1차는 config `additionalWanderingTraderTrades=false`(거래 추가 자체를 안 함).
  - 2차로 `MerchantOffers` 안전 필터: `ItemEvents.entityInteracted`(떠돌이 상인 우클릭 → 거래 창 열기 전) + `EntityEvents.spawned`(스폰·청크 로드)에서 `getOffers()` 의 오퍼 중 결과·재료 1·재료 2 가 `irons_spellbooks:*` 인 거래를 `remove(index)` 한다. **`VillagerTradesEvent` · `WandererTradesEvent` · 리플렉션(`getMethod`) · fastutil 맵(`Int2ObjectMap`) 0건**(1.5.62 방식과 동일). 주민(마을 주민)은 Iron's·Mowzie 모두 거래를 추가하지 않아 건드리지 않는다.
  - 주의: `PotionSellTrade` 가 만드는 바닐라 `minecraft:potion` 결과(모드 포션이 든 포션)는 아이템 ID 가 `minecraft` 라 오퍼 필터에 안 걸린다 → config false 가 1차 방어(추가 자체가 없음).
- **JEI 숨김** — `IronsSpellbooksJeiHide_Client_v1.js`(`@irons_spellbooks` · `/^irons_spellbooks:/`) · `MowzieJeiHide_Client_v1.js`(`@mowziesmobs` · `/^mowziesmobs:/`). 라이브러리 `irons_lib` · `playeranimator` 는 아이템 없음.
- **RRPG 차원 `/summon` 주의 (변경 없음 · 보고 사항)**
  - `RRPG_MobSpawner_Server_v1.js` `isAllowedRrpgEntity()` 는 `raks_mobs:*` · `rrpg_zone_spawn` 태그 `naturalist:bear/boar` · `rrpg_dummy` · `KEEP_BOSS_TAGS`(`rrpg_boss` · `rrpg_boss_spore` · `rrpg_boss_add` · `rrpg_boss_minion` · `rrpg_boss_void`)만 허용한다(무변경). 따라서 **태그 없는 `/summon irons_spellbooks:necromancer` · `/summon mowziesmobs:ferrous_wroughtnaut` 은 모험 차원(`kubejs:rrpg`)·보스 차원(`kubejs:rrpg_boss`)에서 `RRPG_MobSpawner` 의 `EntityEvents.spawned` 가 취소한다.**
  - 나중에 RRPG 보스/몹으로 꺼내 쓸 때: (a) 명령에 `{Tags:["rrpg_boss"]}`(또는 `rrpg_boss_minion` 등 `KEEP_BOSS_TAGS`) 를 붙이면 RRPG 두 차원 모두 통과하고 `RpgBossMeter` 가 보스로 표시한다. `RpgLevel` 은 `rrpg_boss` 태그 개체 스케일을 건드리지 않는다. 또는 (b) `RRPG_MobSpawner` `isAllowedRrpgEntity()` / `KEEP_BOSS_TAGS` 에 원하는 엔티티 ID·태그 허용을 추가한다(이번 작업에서는 무변경).
  - `RpgModSpawnBlock` 은 RRPG 차원 `COMMAND` 를 허용하지만 곧바로 `RRPG_MobSpawner` 의 `spawned` 가 허용 목록 밖 Mob 을 취소하고 5초 `sweep` 이 discard 한다.
  - **생활 월드**에서는 `IronsSpellbooksLifeBlock` · `MowzieLifeBlock` 이 같은 태그 목록(`rrpg_boss*` · `rrpg_dragon_boss` · `rrpg_dummy` · `rrpg_zone_spawn` · `rrpg_mob`)이 붙은 소환만 통과시킨다 — 태그 없는 생활 월드 `/summon`·스폰 알·아이템 엔티티도 막힌다(생활 월드 영향 0).
- **남는 것 · 미검증**
  - Iron's 단축키 21개(`key.irons_spellbooks.*`)가 조작 설정에 추가된다(기본 할당 없음 · `options.txt` 무변경).
  - Mowzie `ServerEventHandler` 는 바닐라 좀비·좀비 피글린·스켈레톤·동물·주민·약탈자 등에 Mowzie 엔티티 대상 AI 목표를 덧붙인다(대상 몹이 없으니 동작 없음). Iron's mixin 들(바닐라 상자·몹 등 호환 mixin)은 남아 있다.
  - 인게임 미검증(서버·클라 재시작 후 확인 항목): 서버 크래시 없음(라이브러리 2종 로드 · config 생성) · 생활 월드 미스릴 광석/구조물/priest_house/necromancer/ice_spider/foliaath 미생성 · 떠돌이 상인 거래 목록 · JEI 숨김 · 처치 드롭 0건 · 재접속 후 잔여 개체 정리.
- **검증**
  - `KJ_PACK=ironsmowzie_work/repo/pack/kubejs python3 audit_qa/run_all.py` → **9/9 ALL PASS** (rhino parse 218파일 · redecl 0 · block-scope 0 · lint fatal 0 · events 0 · ids 0 · channels 0 · load smoke client 124 · server 140).
  - `python3 ironsmowzie_work/qa/ironsmowzie_qa.py` → **ALL PASS** (jar 4종 해시·의존성·modId 중복 0 · jar 사실 · 덮어쓰기 203파일 전수 · config toml · InControl 16규칙 · RpgModSpawnBlock/LifeBlock/DropBlock/RecipeBlock/TradeBlock/JEI QuickJS · RRPG 무간섭 · 금지 토큰 0).

## 24. 보스 모드 5종 한 세트 추가 — Legendary Monsters · Block Factory's Bosses(Bosses'Rise) · Luminous Beasts · Qliphoth Awakening · Aquamirae — 생활 월드 영향 0 전면 차단 (2026-12-28, main만 · 미릴리즈)

- 형락님 지시(같은 날 2차): `"Legendary Monsters / Block Factory's Bosses / Luminous Beasts / 이거도 넣고 차단잘해"` → 이어서 `"Qliphoth Awakening / Aquamirae 넣고 잘막아줘"` — **보스 모드 5종을 한 세트로** 추가. (릴리즈 태그 없음 · `PATCH_NOTES.txt` 무변경 · `RRPG_*`·3개 섬·보스 스크립트 무변경)
- 차단 표준은 §22(BOMD)·§23(Iron's Spells + Mowzie's Mobs)과 100% 동일 — **생활 월드(오버월드·네더·엔드)에 아무것도 남지 않는다**(자연 스폰 · 구조물 · 월드젠 · 광물/식생 · 개체 진입 · 드롭/루팅 · 조합법 · JEI · config). 거래 추가 모드는 5종 모두 없다(주민·떠돌이 상인 거래 0 → TradeBlock 스크립트 없음).
- **추가 jar 6종** (`pack/mods/`, 모드 **149 → 155개**). 전부 Modrinth 공식 파일 sha1·sha256·sha512 대조 완료.

| 모드 | 파일 | 크기 | modId | 비고 |
|---|---|---|---|---|
| Legendary Monsters 2.2.4 | `legendary_monsters-2.2.4 MC 1.21.1.jar` | 44,757,511 B | `legendary_monsters` | Modrinth `9d9Bkqva` · sha1 `85778d7f…` · sha256 `5a659453…` · release 2026-10-23 |
| Block Factory's Bosses (Bosses'Rise) 2.1.2 | `block_factorys_bosses-2.1.2-neo-1.21.1.jar` | 23,943,105 B | `block_factorys_bosses` | Modrinth `q2bV1Tm1` (Bosses'Rise = Block Factory's Bosses 개명판 · 구 CF 이름) · sha1 `249a5f2b…` · sha256 `9e230bd5…` · release 2026-05-21 |
| Luminous Beasts 1.2.8 | `Luminous Beasts V1.2.8 - NeoForge 1.21.1.jar` | 33,003,810 B | `luminous_beasts` | Modrinth `fGCP5k6m` · sha1 `f21037dd…` · sha256 `ccd42e9b…` · release 2026-10-18 |
| Qliphoth Awakening 3.2 | `fdbosses-3.2-1.21.1.jar` | 25,979,434 B | `fdbosses` | Modrinth `7fqQYwaC` · sha1 `e42079e5…` · sha256 `b388d0e1…` · release 2026-10-11 |
| Aquamirae 7.2.13 | `aquamirae-neoforge-1.21.1-7.2.13.jar` | 26,105,694 B | `aquamirae` | Modrinth `k23mNPhZ` · sha1 `9ecfe49f…` · sha256 `665927e1…` · release 2026-10-17 |
| Fragmentum 5.6.0 | `fragmentum-5.6.0+1.21.1-neoforge.jar` | 8,066,262 B | `fragmentum` | Modrinth `49C5QgTK` · Aquamirae 필수 라이브러리 · sha1 `f45259ce…` · sha256 `080d495f…` · release 2026-12-06 |

- **의존성 (mods.toml 직접 확인 · 전부 충족)**
  - `fdbosses` 필수: neoforge `[21.1,)`(설치 21.1.268) · minecraft `[1.21.1,1.22)` · fdlib `[1.0.8,2.0.0)` → **FDLib 1.0.9 은 이미 `pack/mods/fdlib-1.0.9-1.21.1.jar` 에 있었다**(커밋 `d9ce1b0` Epic Fight 21.18.0 추가분 — sha1 `03a171d1…` 동일 · 새로 넣지 않음).
  - `fdlib` 1.0.9 필수: neoforge `[21.1.0,)` · minecraft `[1.21.1,1.22)`.
  - `block_factorys_bosses` 필수: neoforge `[21.1.209,)` · minecraft `[1.21.1]` · geckolib `[4.8.2,5)`(설치 4.9.6).
  - `luminous_beasts` 필수: neoforge `[21.1.65,)` · minecraft `[1.21.1]` · geckolib `[0,)`(optional).
  - `aquamirae` 필수: minecraft `[1.21.1, 1.22)` · neoforge `[21.1.150,)` · fragmentum `[5.3.0,)`(신규 5.6.0) · geckolib `[4.8.0,)`(설치 4.9.6). **Obscure API 는 7.2.13 의존성에 없다**(Fragmentum 이 대체 라이브러리).
  - `fragmentum` 필수: minecraft `1.21.1` · neoforge `[1,)`. jarjar 동봉: `kotlinforforge-neoforge-5.3.0-all.jar`(안에 kotlin-stdlib 2.0.0·reflect 2.0.0·coroutines 1.8.1·serialization 1.7.0 등 8개) + `yet-another-config-lib-3.6.6+1.21.1-neoforge.jar`(안에 common-image 3.12.0 등).
  - 기존 pack/mods 149 jar 전수 교차 검증: 새 modId 6개와 중복 0 · 새 라이브러리를 요구하는 기존 모드 0. kotlinforforge 5.13.0-all(kotlin-stdlib 2.4.21)이 이미 있어 Fragmentum 의 jarjar kotlin(2.0.0)과 공존 — JarJar 버전 범위 선택으로 더 높은 2.4.21 이 뽑힐 것으로 보나 **인게임 미검증**.
  - **Legendary Monsters jar 특이점**: 공식 배포 파일의 `neoforge.mods.toml` 이 템플릿 플레이스홀더를 치환하지 않은 채 배포된다(`loaderVersion="${loader_version_range}"` · `version="1.21.1"` · minecraft `versionRange="${minecraft_version_range}"` · neoforge `"1.20.1,1.21.1"`). NeoForge 는 브래킷 없는 범위를 권장 버전(soft)으로 파싱해 로드를 막지 않는다 — 다른 팩(NeoForge 21.1.234)에서 `legendary_monsters-2.1.18` 이 같은 표기로 로드된 사례 확인. `options.txt` 무변경.
- **jar 사실 (직접 확인)**
  - Legendary Monsters 2.2.4: 엔티티 키 37 · 아이템 키 251 · 블록 키 52 · 레시피 **157**(data/legendary_monsters/recipe — 0바이트 `atmospheric_boots` 1개는 미사용) · loot_table **76**(blocks 39 · chests 8 · entities 29) · advancement 43 · damage_type 8 · jukebox_song 3 · structure **13 JSON + altar_platform(확장자 없음 → `.json` 사본으로 덮어쓰기)** · structure_set **13 JSON + 4종(확장자 없음 → `.json` 사본으로 덮어쓰기 — MC 는 .json 만 읽으므로 방어용)** · template_pool 63(일부 .txt) · has_structure 바이옴 태그 13 · structure 태그 13(eye_located) · **biome_modifier 4**(`bomber` = `neoforge:add_spawns` desert · `chorusling` = `neoforge:add_spawns` end_highlands·end_midlands·small_end_islands · `add_enderitium_ore`·`add_enderstone_deposit` = `neoforge:add_features` `#minecraft:is_end`) · placed/configured feature 2/2(엔드 광석) · processor_list 1 · weapon_attributes 14 · 단축키 `key.legendary_monsters.*` 5(기본 할당 없음 · `key.categories.legendary_monsters` 1 포함 6 키) · 커스텀 구조 타입 `legendary_monsters:lm_jigsaw`·`collapsed_kingdom` · 코드 경로: `ForgeEvents.onCheckSpawn`(SpawnPlacementCheck) · `ModBiomeModifiers` · `worldgen/Structure/Custom/*`(LMJigsawPlacement) · 거래 추가 없음(Stratling 의 MerchantOffers 는 몹 자체 상점 GUI) · 차원 0 · loot_modifier 0.
  - Block Factory's Bosses / Bosses'Rise 2.1.2: 엔티티 키 41 · 아이템 키 64 · 블록 키 49 · 레시피 **39**(제작 17 · lighting 7 · plank 7 · sawmill 8) · loot_table **64**(blocks 42 · chests 8 · entities 14 — root `kraken.json`·spawners 2 포함) · structure **5**(`dragon_tower` · `kraken_ship` · `sandworm_nest` · `underworld_arena` · `yeti_hideout` — 커스텀 타입 `block_factorys_bosses:dragon_tower`·`kraken_ship` + 바닐라 jigsaw) · structure_set **5** · template_pool 19 · structure nbt 45 · tags/worldgen/biome 5(구조물 바이옴 태그 — `has_structure/*` 형식이 아니라 `block_factorys_bosses:dragon_tower` 등) · advancement 44 · damage_type 2 · weapon_attributes 5 · data map furnace_fuels 1(BFB 블록 연료) · **biome_modifier 0 · feature 0 · loot_modifier 0 · 차원 0 · 거래 0** · config(block_factorys_bosses-server/client.toml — 보스 체력·방어력·데미지·구르기 설정만, 월드젠/스폰 토글 없음 → config 파일 작성 안 함). 보스는 구조물 전용(스포너 블록·BossSpawnerBlockEntity 가 MOB_SUMMONED).
  - Luminous Beasts 1.2.8: 엔티티 키 39 · 아이템 키 145 · 블록 키 74 · 레시피 **20** · loot_table **66**(blocks 38 · entities 28) · advancement 28 · damage_type 11 · jukebox_song 14 · painting_variant 10 · **biome_modifier 26**(`neoforge:add_spawns` 20 — 일부 `{"type":"neoforge:any"}` 전체 바이옴 · `neoforge:add_features` 6) · placed/configured feature **6/6**(`moth_feature` · `rare_moth_feature` · `phoenix_nest_normal` · `phoenix_nest_rare` · `sea_viper_feature` · `rare_sea_viper_feature` — 커스텀 feature 가 structure nbt 6종을 배치) · structure nbt 6 · worldgen structure/structure_set 없음 · `minecraft/tags/worldgen/biome/is_overworld.json` 은 `{"replace": false, "values": []}`(무변화) · `minecraft/tags/painting_variant/placeable.json` 은 그림 10종을 **추가**(replace false · 바닐라 그림은 유지) · config `Luminous_Beasts_Configuration.toml`(SERVER · `LuminousBeastsModConfigs` — 자연 스폰 bool 20종·생성물 rarity double 4종·Beast Pit 3종·Modded Biomes Support·griefing 3종) · 거래 0 · 차원 0 · loot_modifier 0 · 단축키 0.
  - Qliphoth Awakening(fdbosses) 3.2: 엔티티 키 13 · 아이템 키 13 · 블록 키 15 · 레시피 **15** · loot_table **22**(blocks 14 · chest 3 · entities 5 — `loot_table/chest/...`) · structure **3**(`chesed_arena` 바닐라 jigsaw · `geburah_arena`·`malkuth_arena` 커스텀 타입) · structure_set **3** · template_pool 4 · structure nbt 64 · advancement 4 · damage_type 24 · tags/worldgen/structure 3(LocatorEye 용) · **biome_modifier 0 · feature 0 · loot_modifier 0 · 차원 0 · 거래 0** · config 는 FDLib ReflectiveJsonConfig(JSON · 보스 능력치·아레나 파괴 허용 블록 정규식만, 월드젠/스폰 토글 없음 → config 파일 작성 안 함). 보스는 구조물 전용(BossSpawnerEntity·`BossSpawnerBlockEntity`).
  - Aquamirae 7.2.13: 엔티티 키 14 · 아이템 키 80 · 블록 키 12 · 레시피 **38** · loot_table **25**(blocks 6 · chests 5 · entities 12 · stashes 2) · advancement 29 · damage_type 2 · jukebox_song 3 · weapon_attributes 11 · **biome_modifier 1**(커스텀 `aquamirae:ice_maze` · phase AFTER_EVERYTHING) · **placed/configured feature 5/5**(`oxyhelium` · `surface_camp` · `surface_cracked_ice` · `surface_ice_walls` · `surface_wisteria_niveis`) · **configured_carver 1**(`canyon` — probability 0.03 · `aquamirae:carver_replaceables`) · processor_list 3 · structure **6**(`pirate_outpost` · `pirate_shelter` · `pirate_ship` · `shipwreck`(바닐라 shipwreck 타입) · `surface/arch` · `surface/spiral`) · structure_set **5**(3개는 커스텀 placement `aquamirae:configurable_random_spread` — `@…_PLACEMENT_SPACING/SEPARATION` config 변수) · template_pool 7 · structure nbt 7 · tags/worldgen/biome **4**(`ice_maze` · `has_blizzard` · `spawns_shipbreaker` · `without_water_freezing`) · 커스텀 데이터 `aquamirae/noise` 2 · `aquamirae/path` 1 · **전용 바이옴을 새로 등록하지 않는다 — 바닐라 `deep_frozen_ocean`·`deep_cold_ocean`(config `ice_maze_biomes` 기본값)을 `#aquamirae:ice_maze` 태그로 잡아 `IceMazeBiomePatcher` 가 제너레이션(색·안개·소리·스폰·feature·carver)을 덮어쓴다** · 코드 경로: `IceMazeBiomeModifier`(커스텀 BiomeModifier) · `Fragmentum TagPostProcessor` 가 `#aquamirae:ice_maze` ← config `ice_maze_biomes` · `#aquamirae:has_blizzard` ← config `blizzard_biomes` 를 태그 로드 후 채움 · `ShipbreakerSpawner`(CustomSpawner · MixinMinecraftServer `createLevels` 로 오버월드에 등록 · config `enable_shipbreaker_spawning`) · `MixinBiome.shouldFreeze`(without_water_freezing 태그 바이옴 물 얼지 않게) · config `obscuria/aquamirae-common.toml`(CommonConfig) · 거래 0 · 차원 0 · loot_modifier 0 · 단축키 0.
  - Fragmentum 5.6.0: 데이터 0(assets 아이콘 1 + lang 17) · 순수 라이브러리(Fragmentum config(YACL) · TagPostProcessors · 네트워크 · 레지스트리) · MixinTagLoader(TagLoader.build HEAD) · MixinServerLifecycleHooks · jarjar 2개.
- **자연 스폰 차단**
  - `RpgModSpawnBlock_Server_v1.js`: `BLOCK_NS` 에 `'legendary_monsters'` · `'block_factorys_bosses'` · `'luminous_beasts'` · `'fdbosses'` · `'aquamirae'` 추가(6 → **11개**), `EXTRA_MOB_SUMMONED_NS` 에도 5종 추가(3 → **8개** — 생활 월드 3종에서 이 5종의 MOB_SUMMONED 도 차단 · 다른 모드·바닐라의 MOB_SUMMONED 는 그대로 · `/summon` COMMAND·`SPAWN_EGG` 허용 유지 · RRPG 정책 무변경).
  - `pack/config/incontrol/spawn.json`: 5종 기본 월드 규칙을 각각 2개(POSITION + `when: finalize` · 생활 월드 3종 · spawntype 5 `NATURAL` · `CHUNK_GENERATION` · `STRUCTURE` · `PATROL` · `MOB_SUMMONED`) 추가 → **26규칙**(RRPG 4 · cataclysm 2 · wom 2 · hybrid_aquatic 2 · BOMD 2 · irons_spellbooks 2 · mowziesmobs 2 · 신규 5종 10). 기존 16규칙 무변경.
  - `pack/kubejs/data/<ns>/neoforge/biome_modifier/` 덮어쓰기 — Legendary 4(no-op 2 `bomber`·`chorusling` · `add_features` 빈 바이옴 2 `add_enderitium_ore`·`add_enderstone_deposit`) · Luminous 26(add_spawns 20 no-op · add_features 6 빈 바이옴) · Aquamirae 1(`ice_maze` 커스텀 모디파이어 → no-op). BFB·fdbosses 는 biome_modifier 0.
- **생활 월드 개체 전면 차단 — 신규 server_scripts 5개** (`LegendaryMonstersLifeBlock_Server_v1.js` · `BlockFactoryBossesLifeBlock_Server_v1.js` · `LuminousBeastsLifeBlock_Server_v1.js` · `QliphothAwakeningLifeBlock_Server_v1.js` · `AquamiraeLifeBlock_Server_v1.js`)
  - §23 과 같은 본문(네임스페이스만 교체): `EntityEvents.spawned`(EntityJoinLevelEvent) 생활 월드 3종에서 해당 네임스페이스 엔티티 진입 **취소 + `discard()`**(사유 무관 — 자연 스폰 잔여 · 청크 로드 복원 · `/summon` · 스폰 알 · 스포너 · 구조물 소환 · 코드 addFreshEntity · 투사체 · 아이템 엔티티) + 명시 태그 9종(`rrpg_boss` · `rrpg_boss_spore` · `rrpg_boss_add` · `rrpg_boss_minion` · `rrpg_boss_void` · `rrpg_dragon_boss` · `rrpg_dummy` · `rrpg_zone_spawn` · `rrpg_mob`) 예외 + `ServerEvents.loaded` 1회 · `ServerEvents.tick` 50틱(2.5초) sweep. 모험·보스 차원(`kubejs:rrpg` · `kubejs:rrpg_boss`)과 그 밖의 차원 무간섭.
- **구조물·월드젠·광물·스폰 차단 — `pack/kubejs/data/` 덮어쓰기 379파일**
  - `legendary_monsters/` **127**: `worldgen/structure_set/` 17(JSON 13 + 확장자 없이 배포된 `altar_platform` · `frostbittentempleoriginal` · `mossytempleoriginal` · `soulfortressoriginal` 4종의 `.json` 사본 — MC 로더는 확장자 없는 파일을 읽지 않으므로 방어용) → `structures: []`(placement 원본 유지) · `worldgen/structure/` 14(JSON 13 + `altar_platform.json` 사본) → `biomes: []`(다른 키 원본 유지) · `worldgen/template_pool/altar_platform/start_pool.json` 1 → `{"fallback": "minecraft:empty", "elements": []}` (1.5.65 핫픽스: jar 의 확장자 없는 `start_pool` 을 `.json` 사본 구조 `altar_platform` 이 참조해 1.5.64 부팅에서 `Unbound values in registry ... template_pool: [legendary_monsters:altar_platform/start_pool]` 로 차단됐음 — 바닐라 `minecraft:empty` 와 같은 빈 풀로 바인딩) · `tags/worldgen/biome/has_structure/*.json` 13 → `{"replace": true, "values": []}` · `neoforge/biome_modifier/` 4 · `worldgen/placed_feature/` 2 → `placement: []` · `loot_table/` 76 → `pools: []`.
  - `block_factorys_bosses/` **79**: `worldgen/structure_set/` 5 → `structures: []` · `worldgen/structure/` 5 → `biomes: []` · `tags/worldgen/biome/` 5 → `{"replace": true, "values": []}` · `loot_table/` 64 → `pools: []`.
  - `luminous_beasts/` **98**: `neoforge/biome_modifier/` 26(20 no-op · 6 빈 바이옴 `#kubejs:isolation_empty` — 원본 features·step 유지) · `worldgen/placed_feature/` 6 → `placement: []` · `loot_table/` 66 → `pools: []`. (configured_feature 6·structure nbt 6·template 없음 — 위 두 층으로 0건.)
  - `fdbosses/` **28**: `worldgen/structure_set/` 3 → `structures: []` · `worldgen/structure/` 3 → `biomes: []`(바닐라 태그 `#minecraft:is_overworld`·`#minecraft:has_structure/end_city`·`#minecraft:is_deep_ocean` 를 인라인 참조 — 바닐라 태그는 건드리지 않음) · `loot_table/` 22 → `pools: []`.
  - `aquamirae/` **47**: `neoforge/biome_modifier/ice_maze.json` → no-op(`neoforge:remove_spawns` + `#kubejs:isolation_empty`) · `worldgen/structure_set/` 5 → `structures: []` · `worldgen/structure/` 6 → `biomes: []` · `tags/worldgen/biome/` 4 → `{"replace": true, "values": []}` · `worldgen/placed_feature/` 5 → `placement: []` · `worldgen/configured_carver/canyon.json` → `config.probability = 0.0`(나머지 원본 유지 — 바닐라 canyon 코덱 범위 0.0~1.0 안) · `loot_table/` 25 → `pools: []`.
  - `neoforge:none` 미사용(전 모디파이어 no-op 는 hybrid_aquatic 형식 `neoforge:remove_spawns` + `#kubejs:isolation_empty` + `minecraft:pig`).
- **config 2종 (신규)**
  - `pack/config/Luminous_Beasts_Configuration.toml` — `["Beasts Configuration"]`: 자연 스폰 10종(`Tree Ent Spawning` · `Hermit King Spawning` · `Mummy Spawning` · `Yeti Spawning` · `Vile Gator Spawning` · `Bone Stalker Spawning` · `Piglin Executioner Spawning` · `Mushlin King Spawning` · `Furnace Spawning` · `Horseless Headsman Spawning`) false · `Witch Doctor Spawning` false · 생성물 rarity 3종(`Phoenix Egg Rarity` · `Sea Viper Egg Rarity` · `Luminous Moth Cocoon Rarity`) 0.0. `["Rare Beasts Configuration"]`: 희귀 스폰 10종(`Rare Tree Ent Spawning` … `Rare Furnace Spawning` · `Scarecrow Spawning` · `Rare Witchdoctor Rarity`) false · rarity 4종 0.0. `["Beast Pit Configuration"]`: `Allowed Beast Pit Number` · `Beast Pit Lit Timer` · `Beast Pit Spawning Radius` 0.0. `["Other"]`: `Modded Biomes Support` false · `Disable_Treeent_Griefing` true(잎 파괴 안 함) · `Phoenix_Griefing` · `Wind_Phoenix_Griefing` false. (jar 코드는 rarity 값을 `==1.0 / ==2.0 / ==3.0` 동등 비교로만 쓰므로 0.0 은 생성 조건 거짓 — 0으로 나누기 없음. 나머지 `["Beast Items Configuration"]` 아이템 수치는 모드 기본값 자동 채움 · SERVER 타입 · config 사본은 `world/serverconfig/Luminous_Beasts_Configuration.toml` 우선.)
  - `pack/config/obscuria/aquamirae-common.toml` — `ice_maze_biomes = []` · `blizzard_biomes = []` · `shipbreaker_griefing = false` · `enable_shipbreaker_spawning = false` · `biome_spawner_mode = "NONE"` · `enable_maw_spawning` · `enable_anglerfish_spawning` · `enable_scuttler_spawning` · `enable_spinefish_spawning` · `enable_abyssal_scyphoid_spawning` · `enable_maze_mother_spawning` false. (Fragmentum `ConfigBuilder.defineList` 는 `defineListAllowEmpty` + alwaysTrue 이므로 빈 목록 허용. `ice_maze_biomes=[]` 로 `#aquamirae:ice_maze` 태그가 빈 채 남아 **바다/설원 바이옴 패치 0 · 구조물 바이옴 0 · Shipbreaker 0** — config 가 무시돼도 `ice_maze` biome_modifier no-op · structure_set/structure/태그 덮어쓰기 · LifeBlock 이 막는다. COMMON 타입 · `world/serverconfig` 사본 없음.)
  - 나머지 3종은 월드젠·스폰·구조물·거래 토글이 없어 config 파일을 만들지 않았다: `legendary_monsters-common.toml`(스턴·체력/데미지 배수·보스 설정만) · `block_factorys_bosses-server.toml`(보스 체력·방어력·데미지·구르기) · fdbosses JSON config(보스 능력치·아레나 파괴 허용 블록 정규식).
- **드롭·루팅 전면 차단 (전 차원) — 신규 server_scripts 5개** (`…DropBlock_Server_v1.js`)
  - §23 과 같은 본문: ① `LivingDropsEvent` — 해당 네임스페이스 아이템 제거 + 죽은 몹 자체가 해당 네임스페이스면 바닐라 포함 드롭 전부 제거(플레이어·다른 모드·바닐라 무간섭). ② `EntityEvents.spawned` — 그 네임스페이스 아이템 `ItemEntity` 진입 취소 + discard(코드 직접 드롭까지). ③ `loot_table` 76+64+66+22+25 = **253파일** `pools: []`(type·random_sequence 원본 유지).
  - loot_modifier 없음(5종 모두 0) — `global_loot_modifiers.json` 무변경.
- **조합법 차단 — 신규 server_scripts 5개** (`…RecipeBlock_Server_v1.js`): `event.remove({mod:'<ns>'})`(157 · 39 · 20 · 15 · 38) + `{output:/<ns>:/}`. 5종 모두 다른 네임스페이스 레시피 0 → 예외 ID 없음.
- **JEI 숨김 — 신규 client_scripts 5개** (`…JeiHide_Client_v1.js`): `@legendary_monsters` / `@block_factorys_bosses` / `@luminous_beasts` / `@fdbosses` / `@aquamirae` + 각 `/^<ns>:/`. 라이브러리 FDLib·Fragmentum 은 아이템 없음.
- **거래 차단 없음** — 5종 모두 주민·떠돌이 상인 거래 등록 클래스 없음(jar 바이트코드 전수 확인). `MerchantOffers` 필터·TradeBlock 스크립트를 만들지 않았다.
- **바닐라·다른 모드 태그에 남는 것 (생활 월드 영향 0 확인)**
  - Aquamirae `minecraft/tags/block/mineable/*`·`needs_iron_tool`·`damage_type/bypasses_armor`·`entity_type/*`·`item/*` 은 **추가형(replace 없음)** — 자기 아이템·블록을 바닐라 태그에 덧붙일 뿐 바닐라 값은 유지(아이템·블록은 조합법·드롭·JEI 로 얻을 수 없음).
  - BFB `minecraft/tags/block/planks` 에 `#block_factorys_bosses:ship_planks` 추가 · `replaceable` 에 `boss_spawner` 추가 — 추가형 · BFB 블록은 생활 월드에서 얻을 수 없음(조합법·드롭 차단). `neoforge/data_maps/item/furnace_fuels.json` 도 BFB 블록 전용.
  - Luminous `minecraft/tags/painting_variant/placeable` 에 그림 10종 추가(추가형 — 바닐라 그림 유지). `minecraft/tags/worldgen/biome/is_overworld` 는 빈 `replace:false`. `luminous_beasts:defaultbiomes` 태그(바닐라 바이옴 이름 목록)는 모드 자체 태그.
  - Legendary `c:bosses`·`minecraft:undead` 등 추가형 태그 — 엔티티 자체가 생활 월드에 못 들어온다. `structure/*_eye_located` 태그는 구조물이 없어 locate 결과 0.
  - Legendary 의 `assets/legendary_monsters/loot_tables/mob/…` 1파일은 1.21 미사용(구 경로) — 무시.
- **충돌 점검 (기존 모드 — Hybrid Aquatic · Cataclysm · Epic Fight 포함)**
  - modId 충돌 0 · 의존성 라이브러리 3종(geckolib 4.9.6 · fdlib 1.0.9 · kotlinforforge 5.13.0) 모두 기존 보유.
  - Mixin 설정 5종 jar 모두 평범(전부 자기 패키지) — 같은 바닐라 클래스를 노리는 기존 mixin 은 있으나 전부 다른 패키지·다른 목표(예: Aquamirae `MixinBiome.shouldFreeze` ↔ sable `BiomeMixin` — 둘 다 HEAD 취소형이라 공존, `MixinMinecraftServer`(createLevels customSpawners) 은 기존 모드와 겹치는 대상 0 · lithostitched `JigsawStructureMixin` ↔ fdbosses `JigsawPlacementMixin`/BFB `PlacementBypassMixin` — 대상 메서드가 달라 공존 · Fragmentum `MixinTagLoader` ↔ kubejs/supermartijn642corelib `TagLoaderMixin` — 같은 `TagLoader.build` 를 노리는 다른 모드 있음). **인게임 로드·실전투 미검증.**
  - 알려진 호환 이슈: Legendary Monsters GitHub issue #8 — **Sable(sable-neoforge-2.0.6 은 우리 팩에 있음)과 Ticking entity crash**(`this.sable$collisionInfo is null`, AnnihilationPursuer 등 `IAnimatedMonster.tick`). 생활 월드에서는 Legendary 엔티티가 하나도 스폰되지 않아 발생 조건이 없지만, 나중에 RRPG 보스로 꺼내 쓸 때 Sable 과 충돌 가능성 확인 필요(2.2.4 변경점은 Small Annihilation bomb crash 수정 등 — #8 은 open). issue #18(SmallAnnihilationBomb ↔ EnderDragonPart ClassCastException, 2.2.3)은 2.2.4 에서 수정됐다고 changelog 에 적혀 있으나 미검증.
- **RRPG 차원 `/summon` 주의 (변경 없음 · 보고 사항)**
  - §23 과 동일 — `RRPG_MobSpawner_Server_v1.js` `isAllowedRrpgEntity()` 는 `raks_mobs:*` · `rrpg_zone_spawn` 태그 `naturalist:bear/boar` · `rrpg_dummy` · `KEEP_BOSS_TAGS`(`rrpg_boss` · `rrpg_boss_spore` · `rrpg_boss_add` · `rrpg_boss_minion` · `rrpg_boss_void`)만 허용한다(무변경). 태그 없는 `/summon legendary_monsters:…` 등은 모험·보스 차원에서 `RRPG_MobSpawner` 가 취소한다 → 나중에 보스로 꺼낼 때 `{Tags:["rrpg_boss"]}` 를 붙이거나 `RRPG_MobSpawner` 허용 목록을 추가한다.
  - **생활 월드**에서는 각 LifeBlock 이 같은 태그 목록(`rrpg_boss*` · `rrpg_dragon_boss` · `rrpg_dummy` · `rrpg_zone_spawn` · `rrpg_mob`)이 붙은 소환만 통과시킨다 — 태그 없는 생활 월드 `/summon`·스폰 알도 막힌다(생활 월드 영향 0).
- **남는 것 · 미검증**
  - Legendary 단축키 5개 · BFB 단축키 1개가 조작 설정에 추가된다(기본 할당 없음 · `options.txt` 무변경).
  - Fragmentum jarjar kotlin-stdlib 2.0.0 ↔ 기존 kotlinforforge 5.13.0(kotlin-stdlib 2.4.21) 공존(JarJar 버전 선택) · Aquamirae `MixinTagLoader` · `MixinBiome.shouldFreeze` 공존 · Legendary placeholder mods.toml 로드 — **인게임 미검증**.
  - 인게임 미검증(서버·클라 재시작 후 확인 항목): 서버 크래시 없음(모드 6종 로드 · config 2종 생성 · JarJar kotlin 해석 · mixin 적용) · 생활 월드 보스/몹/구조물/광물/바이옴 패치 0 · 떠돌이/주민 거래 목록 무변경 · JEI 숨김 · 처치 드롭 0건 · Aquamirae 얼음 미로(biome patch·canyon carver·shipbreaker) 0.
- **검증**
  - `KJ_PACK=boss3_work/repo/pack/kubejs python3 audit_qa/run_all.py` → **9/9 ALL PASS** (rhino parse 240파일 · load smoke client 130 · server 157 — f555732 RpgBossPartyScale 포함 · rebase 후).
  - `python3 boss3_work/qa/boss3_qa.py` → **ALL PASS** (보스3 QA — jar 6종 해시·의존성·modId 중복 0 · jar 사실 · 덮어쓰기 378파일 전수 · config 2종 · InControl 26규칙 · RpgModSpawnBlock/LifeBlock×5/DropBlock×5/RecipeBlock×5/JEI×5 QuickJS · RRPG 무간섭 · 금지 토큰 0).
  - `python3 hotfix_1565_work/qa/datapack_ref_qa.py` → **ALL PASS** (1.5.65 — 8개 차단 ns 604파일 · 레지스트리 병합 뷰 structure 45·structure_set 47·template_pool 192·processor_list 16·placed_feature 14·configured_feature 14·biome_modifier 34 · structure.start_pool 39 · structure_set.structures 47 · template_pool fallback/processors 746 · placed_feature.feature 14 · biome_modifier 43 · 태그 1073건 전수 + 바닐라 1.21.1 데이터 대조 → Unbound 0건 · 차단 불변식 전부 유지).
