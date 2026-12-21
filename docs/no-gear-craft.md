# 🚫 추가 RPG 모드 무기·갑옷 제작 차단 + JEI 숨김 (NoGearCraft v1)

NeoForge 1.21.1 / KubeJS 2101.7.2 기준. 형락님 요청(2026-12-21)
**"지금 추가된 무기 갑옷모드들 다 제작못하게 막아버리고 레시피뜨는 모드에도 안보이게 처리해줘"**

2026-12-20 에 추가한 RPG 모드(1차 19종 + 2차 잔존 RpgMounts·Remnants + 3차 Remnants + 4차 Creatures and Beasts)
가운데 **제작 레시피로 만들 수 있는 무기·갑옷·도구·장비 업그레이드**를 전부 막고,
그 아이템들을 **JEI 재료 목록/검색에서 숨긴다**.

## 파일 세트

| 파일 | 역할 |
|---|---|
| `kubejs/server_scripts/NoGearCraft_Server_v1.js` | `ServerEvents.recipes` 에서 결과물(output) 기준으로 레시피 제거 + 남은 레시피 재검증 + `[NoGearCraft]` 로그 |
| `kubejs/client_scripts/NoGearCraft_Client_v1.js` | `RecipeViewerEvents.removeEntries('item', …)` 로 JEI 에서 같은 목록 숨김 |
| `docs/no-gear-craft.md` | 이 문서 |

두 스크립트의 `BLOCKED` 목록은 **모드별·같은 순서·같은 개수(211종)** 로 같다. 목록을 고칠 때는 두 파일을 함께 고친다.
다른 작업 중인 `RpgJob_*` · `RpgLevel_*` · `RpgSkill_*` · `Menu_Client_v1.js` 등은 건드리지 않는다.

## 대상 모드와 아이템 (12개 모드 · 211종 · 레시피 215개)

jar 의 `data/<ns>/recipe/**` 를 전수 열어 **결과물이 다음 중 하나인 레시피**만 추렸다.

- 무기: 검·도끼·망치·창·단검·활·석궁/캐논·지팡이·삼지창·채찍/촉수·건틀릿 등 (제작대·스미싱·`cataclysm:weapon_fusion`)
- 도구: 곡괭이·삽·괭이·도끼 (같은 장비 세트)
- 방어구·방패·장갑(글러브)·겉옷(엘리트라·로브·망토 포함)
- 화살·탄약·폭탄(모드 무기 체계의 소모품)
- 스미싱 템플릿과 **그 장비에만 쓰이는 전용 제작 재료**(예: `armor_plate_from_dark_metal`, `bone_handle`, `resonarium_plate`, `reinforced_echo_shard`, `molten_metal_ingot`, `legendary_scrap`, smithing augment 14종)

| 모드 (modId) | 아이템 | 레시피 | 대표 아이템 |
|---|---:|---:|---|
| L'Ender's Cataclysm (`cataclysm`) | 43 | 43 | Ancient Spear, Black Steel 검·도구·방패, Cursium/Ignitium 방어구·템플릿, Gauntlet of Bulwark/Maelstrom, The Incinerator, Weapon Fusion 무기 8종 |
| Legendary Monsters (`legendary_monsters`) | 42 | 42 | Enderitium/Annihilator 장비·템플릿, Knight's Sword, Void Sword, Chorus Blade/Cannon, Withered Ribcage, The Tesseract 외 |
| Born in Chaos (`born_in_chaos_v1`) | 39 | 39 | Dark Metal/Nightmare/Spiny Shell 방어구, Dark Warblade, Frostbitten Blade, Icy Sweetness, Sweet Sword/Axe, Stormcaller's Horn, 폭탄·탄약, Bone Handle, Dark Upgrade, Transformative Flower |
| Deeper and Darker (`deeperdarker`) | 24 | 24 | Resonarium/Warden 도구·방어구·템플릿, Resonarium Plate, Reinforced Echo Shard, Sonorous Staff, Soul Elytra |
| Aquamirae (`aquamirae`) | 23 | 23 | Abyssal/Terrible 방어구·템플릿, Terrible Blade/Chakram/Cleaver/Fang, Dreadwake, Maze Rose, Remnant Saber, Shatterblade/Shatterspike, Salvager 방어구 |
| Luminous: Beasts (`luminous_beasts`) | 15 | 17 | Smithing Augment 14종, Legendary Scrap(3레시피) |
| Royal Variations (`royalvariations`) | 10 | 12 | Royal Bow/Arrow/Bomb, Royal Knight 방어구·템플릿, Spectral Gauntlet, Spiritual Crown |
| Bosses'Rise (`block_factorys_bosses`) | 5 | 5 | Dragon Bones 방어구, Kraken Trident, Undying Tentacle |
| Mowzie's Mobs (`mowziesmobs`) | 4 | 4 | Spear, Naga Fang Dagger, Blowgun, Dart |
| Creatures and Beasts: Continued (`cnb`) | 3 | 3 | Cinder Sword, Flower Crown, Glowing Flower Crown |
| Luminous: Halloween (`luminous_halloween`) | 2 | 2 | Pumpkin Helmet, Pumpkin Sword |
| Bosses of Mass Destruction (`bosses_of_mass_destruction`) | 1 | 1 | Earthdive Spear |

레시피 종류별: `crafting_shaped` 146 · `smithing_transform` 54 · `weapon_fusion` 8 · `crafting_shapeless` 6 · `smelting` 1 = **215개**.

### 일부러 건드리지 않은 것

- **몬스터·보스·구조물·음식·장식 블록·음악 디스크·소환/제단 아이템**: 예) Cataclysm 의 Eye of … 6종, Burning Ashes, 임시 도구 재료 주괴(`black_steel_ingot`·`cursium_ingot`·`ignitium_ingot`·`witherite_ingot`·`enderitium_ingot` 등은 블록/다른 아이템과 공유), Born in Chaos 의 Scorched/Argillite 블록·사탕·빵, Deeper and Darker 의 문·보트·벽, Legendary Monsters 의 Eye of …·Guard/Knight Summoner·Ender Anchor(설치 블록)·Entity Warper(텔레포트 도구), Naturalist 음식·벽돌, Cult of Azazel / It Takes a Pillage / Golem Overhaul 레시피 등
- **악세서리**: Belt of Beginner(Cataclysm, 벨트), Remnants 의 Hunter's Lens·Brand of Challenge, 각 모드 반지·목걸이·아뮬렛
- **바닐라 장비**: Legendary Monsters 의 enderitium → `minecraft:netherite_*` 승계 레시피는 결과물이 바닐라라 지우지 않는다. 재료인 enderitium 장비가 제작 불가라 실질적으로 쓸 수 없다. Naturalist 의 `minecraft:spectral_arrow` 대체 레시피도 바닐라라 그대로 둔다.
- **기존 모드(Create·FarmersDelight·BiomesOPlenty·Yuushya 등)·바닐라**: 대상이 아니다.
- **레시피가 없는 드랍 장비**: 예) Cataclysm 의 Khopesh·Athame·Coral Bardiche·Tidal Claws, Aquamirae 의 Dagger of Greed·Tempest Trident·Tidepiercer, Legendary Monsters 의 Spiky Spear 등은 제작 레시피가 없어 차단·JEI 숨김 대상이 아니다(드랍으로 얻는 기존 보상).
- `bosses_of_mass_destruction:mob_ward`(Staff of Suppression)는 이름과 달리 **설치하는 블록**(주변 64블록 몹 스폰 차단)이라 제외.
- `cnb:flower_crown` · `glowing_flower_crown` 은 `FlowerCrownItem extends ArmorItem`(방어구)라 포함.

## 동작

### 서버 — `NoGearCraft_Server_v1.js`

- `ServerEvents.recipes` 에서 아이템마다 `event.remove({ output: 'ns:path' })`.
  KubeJS 의 output 필터는 제작대·스미싱·`cataclysm:weapon_fusion` 같은 모드 레시피 종류까지 결과물로 잡는다.
- 지운 뒤 `event.forEachRecipe({ output: id }, …)` 로 **남은 레시피를 다시 확인**한다(과거 `NoCoinCraft` 와 같은 fail-open 방지 패턴).
  남아 있으면 레시피 id 로 한 번 더 `event.remove({ id })`, 그래도 남으면 `console.error`.
- 시작 시 `kubejs server.log` 에 한 줄 요약:
  `[NoGearCraft] 장비 제작 차단 규칙 211/211종 준비 (cataclysm 43, aquamirae 23, …) / 남은 레시피 0건`

### 클라이언트 — `NoGearCraft_Client_v1.js` (JEI 숨김)

- KubeJS 2101.7.2 의 통합 레시피 뷰어 이벤트 `RecipeViewerEvents.removeEntries('item', event => { … })` 를 쓴다.
  - jar 바이트코드로 확인한 사실: `RecipeViewerEvents.REMOVE_ENTRIES` 는 `RecipeViewerEntryType` 대상이고
    `RecipeViewerEntryType.fromString("item")` 으로 `item` 타입을 고른다(`RecipeViewerEntryType` 상수 id `item`).
  - JEI 연동은 `KubeJSJEIPlugin.onRuntimeAvailable` 에서 **CLIENT 스크립트**로 이벤트를 보내고
    `JEIRemoveEntriesKubeEvent.remove(...)` 가 `IIngredientManager.getAllIngredients(ITEM_STACK)` 결과 중 조건에 맞는 것을
    `removeIngredientsAtRuntime` 으로 지운다. → JEI 재료 목록·검색에서 사라진다.
  - 레시피 자체는 서버 스크립트가 이미 지웠으므로 JEI 조합법에서도 빠진다.
- `RecipeViewerEvents` 가 없는 환경(정적 로드 스모크 목 등)에서는 `typeof` 가드로 조용히 건너뛴다.
- JEI 가 숨김을 적용하면 `[NoGearCraft/JEI] JEI 숨김 요청 211/211종` 로그를 남긴다.

## 검증 (2026-12-21)

- **jar 전수 스캔 프로브**: `pack/mods` 174개 jar + 조각으로 나뉜 Cataclysm(`pack-builder/split-mods/cataclysm-3.33.jar.part1~3`, sha1 `f0310277167c82fd16a5c2bab220b5c5c262f133`)을 이어 붙여 175개 jar의 `data/*/recipe/**` 전부를 열어 대조.
  - 대상 12개 모드에서 추린 211종이 가리키는 레시피 **215개** 전부가 목록과 일치(누락 0).
  - 서버·클라이언트 목록 동일(211 = 211).
  - 목록에 든 211종 모두 jar 에 아이템 모델이 있고 블록(`blockstate`)은 없음(`cursium_upgrade_smithing_template` 은 모델만 있고 lang 키가 `item.cataclysm.cursium_upgrade…` 로 다른 이름).
  - 선택하지 않은 후보 점검: 대상 모드의 `smithing_transform` 출력 중 목록 밖은 0건(바닐라 `minecraft:netherite_*` 승계 5건 제외), handheld 모델 중 목록 밖은 전부 비무기(사탕·말린 고기·그물·텔레포트 도구·열쇠), 장비 키워드 출력 중 목록 밖은 압력판 4건뿐.
- **`audit_qa/run_all.py`** (`KJ_PACK=work/Create_weaponblock/pack/kubejs`): 9/9 PASS
  (Rhino 파스 103파일 0오류 · 재선언 0 · 블록 스코프 var 0 · 규칙 린트 fatal 0 · 이벤트 이름 0 unknown · 아이템/블록/태그 0 missing · 채널 0 · 로드 스모크 client/server PASS).
