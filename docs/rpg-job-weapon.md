# ⚔️ RRPG 직업별 무기 제한 (RpgWeapon v1)

NeoForge 1.21.1 / KubeJS 2101.7.2 기준. 2026-12-21 형락님 요청
**"무기도 직업별로 착용제한 걸어버려 / 생활월드에서는 다이아검 철검 금검 나무검 이런기본검은 아무나 쓸수있게"**
**"아니면 저거는 공용으로 만들어버리던가"**

## 파일 세트

| 파일 | 역할 |
|---|---|
| `kubejs/startup_scripts/RpgWeapon_Shared_v1.js` | **무기 분류표**(`global.RpgWeapon`) — 공용 기본 검 6종 · 직업별 전용 무기 목록 · 판정/문구 함수 |
| `kubejs/server_scripts/RpgWeapon_Server_v1.js` | RRPG 차원에서 타 직업 무기 **공격·우클릭·블록 우클릭·피해 차단** + 액션바 안내 + 손에 들었을 때 1회 안내 |
| `kubejs/server_scripts/RpgSkill_Server_v1.js` | `tryCast` 맨 앞에 가드 4줄 추가 — 타 직업 무기를 들었으면 액티브 스킬도 발동하지 않음(쿨타임·마나·효과 없음) |
| `docs/rpg-job-weapon.md` | 이 문서 |

`RpgJob_Shared_v1.js` · `RpgJob_Server_v1.js` · `RpgLevel_*` · `Menu_Client_v1.js` 는 건드리지 않는다.
`PATCH_NOTES.txt` · `AppVersion(1.5.5)` · `pack/options.txt` · `pack/mods` 변경 없음. 릴리즈 태그 없음.
`kubejs:iron_greatsword` 흔적 없음.

## 규칙

1. **직업별 무기 제한은 RRPG 차원(`kubejs:rrpg`) 안에서만** 작동한다.
   생활 월드(`minecraft:overworld`)와 RRPG 밖 차원에서는 직업과 무관하게 모든 무기를 자유롭게 쓴다.
2. **기본 바닐라 검 6종은 공용 무기** — 나무검 · 돌검 · 철검 · 금검 · 다이아몬드검 · 네더라이트검.
   생활 월드뿐 아니라 **RRPG 안에서도** 직업과 무관하게(무직 포함) 누구나 착용·공격·우클릭할 수 있다.
3. **직업 전용 무기는 RRPG 안에서 그 직업만** 쓸 수 있다.
   - 다른 직업이 들고 공격·우클릭·스킬을 쓰면 막고 액션바: `이 무기는 [직업명] 전용입니다`
   - 직업이 없으면 막고 액션바: `직업을 먼저 선택해 주세요`
   - 전사 패시브·전사 스킬(방패 돌진·회전 베기)은 전사일 때만 발동한다. 타 직업이 공용 기본 검으로 일반 공격만 하는 것은 허용.
4. **아이템을 강제로 버리게 하지 않는다.** 차단해도 손에 그대로 남는다. 손에 든 채로 있기만 하면 막지 않고,
   처음 들었을 때 같은 안내를 액션바로 1회만 띄운다(10틱 확인 · 같은 무기 유지 중 반복 없음).
5. **비무기·도구·음식·포션·방패는 막지 않는다** — 곡괭이·도끼·삽·괭이·음식·포션·방패·화살·활용 도구와
   분류표에 없는 아이템(공용). Create 완드(`create:wand_of_symmetry`), 농사용 칼(`farmersdelight:*_knife`) 등도 공용.

## 차단 동작 (RRPG 안에서만)

| 시도 | 이벤트 | 처리 |
|---|---|---|
| 공격(근접) | `AttackEntityEvent` | `setCanceled(true)` + 액션바 안내 |
| 우클릭(허공·활 시위·지팡이·부적·무기 능력) | `PlayerInteractEvent$RightClickItem` | `setCanceled(true)` + 액션바 안내 |
| 블록 우클릭 | `PlayerInteractEvent$RightClickBlock` | 일반 블록이면 `setCanceled(true)` + 안내. **문·상자·포탈(`chiseled_stone_bricks`) 등 상호작용 블록은 통과** |
| 스킬 직접 피해·화살 피해 | `LivingIncomingDamageEvent` | `setCanceled(true)` + 액션바 안내 (최종 방어) |
| 액티브 스킬 10종 | `RpgSkill_Server_v1.js#tryCast` 가드 | 타 직업 무기면 `'blocked'` 반환 — 쿨타임·마나·효과·파티클 없음 |
| 손에 든 상태 | `PlayerEvents.tick` (10틱) | 처음 들었을 때 1회 액션바 안내 |

- **주손 → 왼손** 순서로 검사한다. 주손이 공용 검·비무기여도 왼손에 타 직업 전용 무기가 있으면 막고 그 무기 이름의 안내가 뜬다.
- 안내는 같은 사람·같은 무기·같은 사유에 1.2초 쿨타임(스팸 방지).
- 궁수 활(바닐라 활 + `custom_data raks_job=archer`)은 아이템 ID 가 `minecraft:bow` 라 **모든 활·석궁이 궁수 전용**으로 함께 잡힌다.
  (기존 `RpgJob_Server` 의 "궁수가 아닌 사람이 쏜 궁수 활 피해 1 제한"은 2차 방어로 그대로 남아 있다.)

## 무기 분류표

### 공용 (전 차원 · 전 직업 · 무직)

| 종류 | 아이템 |
|---|---|
| 기본 바닐라 검 6종 | `minecraft:wooden_sword` · `minecraft:stone_sword` · `minecraft:iron_sword` · `minecraft:golden_sword` · `minecraft:diamond_sword` · `minecraft:netherite_sword` |
| 비무기 전부 | 곡괭이·도끼·삽·괭이·음식·포션·방패·화살·활용 도구 등(분류표 밖 = 공용) |

### 전사 전용 — 86종 (검·대검·전투 도끼·창·둔기·건틀릿)

- **우리 팩**: `kubejs:warrior_sword`
- **바닐라(기본 검 제외)**: `minecraft:mace` · `minecraft:trident`
- **Aquamirae**: `aquamirae:remnant_saber` · `shatterblade` · `terrible_blade` · `terrible_cleaver` · `terrible_chakram` · `tempest_trident`
- **Bosses'Rise (`block_factorys_bosses`)**: `knight_sword` · `large_sword` · `warrior_sword` · `pirate_saber` · `anchor` · `kraken_trident`
- **Born in Chaos**: `carrot_sword` · `darkwarblade` · `frostbitten_blade` · `great_reaper_axe` · `nightmare_scythe` · `nut_hammer` · `sharpened_dark_metal_sword` · `shell_mace` · `skullbreaker_hammer` · `soul_cutlass` · `spider_bite_sword` · `spiritual_sword` · `sweet_axe` · `sweet_sword` · `trident_hayfork` · `wood_splitter_axe` · `stop_hammer`
- **Bosses of Mass Destruction**: `bosses_of_mass_destruction:earthdive_spear`
- **L'Ender's Cataclysm**: `ancient_spear` · `astrape` · `black_steel_axe` · `black_steel_sword` · `brontes` · `ceraunus` · `coral_bardiche` · `coral_spear` · `final_fractal` · `gauntlet_of_bulwark` · `gauntlet_of_guard` · `gauntlet_of_maelstrom` · `khopesh` · `meat_shredder` · `soul_render` · `the_annihilator` · `the_immolator` · `the_incinerator` · `wrath_of_the_desert` · `zweiender` · `tidal_claws`
- **Creatures and Beasts (`cnb`)**: `cinder_sword` · `cactem_spear`
- **Deeper and Darker**: `resonarium_sword` · `warden_sword` · `resonarium_axe` · `warden_axe`
- **Legendary Monsters**: `bronzite_sword` · `bronzite_axe` · `enderitium_sword` · `enderitium_axe` · `knights_sword` · `void_sword` · `soul_great_sword` · `shattered_greatsword` · `chorus_blade` · `somber_key_blade` · `axe_of_lightning` · `sharp_battle_axe` · `monstrous_anchor` · `reinforced_monstrous_anchor` · `dinosaur_bone_club` · `golden_halbert` · `mossy_hammer` · `ender_hammer` · `spiky_spear` · `withered_scythe`
- **Luminous: Halloween**: `luminous_halloween:pumpkin_sword`
- **Mowzie's Mobs**: `mowziesmobs:spear` · `wrought_axe`
- **Cult of Azazel (`netherman`)**: `azazel_scythe` · `azazel_spear`
- **Royal Variations**: `royalvariations:spectral_gauntlet`

### 도적 전용 — 8종 (단검류)

- **우리 팩**: `kubejs:rogue_dagger`
- **Aquamirae**: `aquamirae:dagger_of_greed` · `terrible_fang`
- **Bosses'Rise**: `block_factorys_bosses:dagger`
- **Born in Chaos**: `born_in_chaos_v1:dark_ritual_dagger` · `intoxicating_dagger`
- **L'Ender's Cataclysm**: `cataclysm:athame`
- **Mowzie's Mobs**: `mowziesmobs:naga_fang_dagger`

### 궁수 전용 — 12종 (활·석궁·발사류)

- **바닐라**: `minecraft:bow`(궁수 표식 활 포함) · `minecraft:crossbow`
- **L'Ender's Cataclysm**: `cataclysm:cursed_bow` · `laser_gatling` · `void_assault_shoulder_weapon` · `wither_assault_shoulder_weapon`
- **Royal Variations**: `royalvariations:royal_bow`
- **Mowzie's Mobs**: `mowziesmobs:blowgun`
- **Legendary Monsters**: `legendary_monsters:chorus_cannon` · `sand_cannon`
- **Bosses'Rise**: `block_factorys_bosses:kraken_cannon_item`
- **Born in Chaos**: `born_in_chaos_v1:pumpkinhandgun`

### 법사 전용 — 10종 (지팡이·완드류)

- **우리 팩**: `kubejs:mage_staff`
- **Born in Chaos**: `born_in_chaos_v1:bonescaller_staff` · `pumpkinstaffa` · `staff_of_magic_arrows` · `staffof_blindness`
- **Deeper and Darker**: `deeperdarker:sonorous_staff`
- **Legendary Monsters**: `legendary_monsters:wand_of_clouds`
- **Mowzie's Mobs**: `mowziesmobs:sculptor_staff` · `sunblock_staff`
- **Royal Variations**: `royalvariations:royal_staff`

### 도사 전용 — 1종 (부적류)

- **우리 팩**: `kubejs:shaman_talisman`
- 모드에서 부적류 전투 무기로 확인된 아이템은 없다. `mowziesmobs:earth_talisman` 은 사용 도구라 공용으로 둔다.

### 일부러 넣지 않은 것

- 도구·재료·장식·사용 아이템: 곡괭이·도끼·삽·괭이(모드 채집 도끼 `resonarium_axe`·`warden_axe` 제외 — 위 전사 목록), `farmersdelight:*_knife`,
  `create:wand_of_symmetry`, `create:cardboard_sword`, `create_confectionery:candy_cane_sword`, `framedblocks:framed_axe`, `easy_npc:easy_npc_wand`,
  갑옷·방패(`*_shield`, `azure_sea_shield` 등), 반지·목걸이·부적 장신구, 화살·탄약·폭탄,
  `born_in_chaos_v1:dark_rod` / `legendary_monsters:cloud_rod`(마법 무기인지 확인되지 않은 막대), `mowziesmobs:earth_talisman`·`bluff_rod`.

## 검증 (2026-12-21)

- **`rpgjobweapon_qa/run_qa.py`** (QuickJS) — 검사 1687개 ALL PASS
  - 분류표: 공용 기본 검 6종 전 직업·무직 허용 / 직업 전용 117종 자기 직업 허용·타 직업 차단·무직 차단 / 도구·음식·포션·방패 14종 허용 / ID 전부 `audit_qa/registry.json` 에 존재.
  - RRPG 이벤트: 5직업 자기 무기 공격 허용, 타 직업 무기 공격·우클릭·블록 우클릭·근접 피해·화살 피해 차단 + 문구 확인, 무직 차단,
    왼손 타 직업 무기 차단(주손 공용 검), 방패·공용 검 왼손 허용, 포탈(`chiseled_stone_bricks`)·상자·문 블록 우클릭 통과, 차단 중 아이템 미버림.
  - 스킬 가드: 법사 타 직업 검 공중 공격 → 번개 쿨타임 0·마나 100 유지·`[스킬]` 안내 없음 / 자기 지팡이 → 번개 발동·마나 35 차감 /
    공용 검 + 자기 직업 → 번개·화염구·회복진·회전 베기 정상 발동 / 타 무기 → 궁수 관통 사격·전사 회전 베기 차단.
  - 생활 월드: 6직업(무직 포함) × 15무기 × 공격·우클릭·블록 우클릭·피해 전부 허용, 안내 0회.
  - 손에 든 상태: 10틱 뒤 1회 안내, 유지 중 반복 없음, 공용 검으로 바꿨다가 다시 들면 1회 더, 생활 월드 안내 없음.
  - 전체 117종: 자기 직업 허용·나머지 4직업 + 무직 차단, 5직업 대표 모드 무기 표본 공격·우클릭·피해 차단.
- **`audit_qa/run_all.py`** (`KJ_PACK=work/Create_jobweapon/pack/kubejs`) — 9/9 PASS (Rhino 파스 64파일 0오류 · 재선언 0 · 블록 스코프 var 0 · 린트 fatal 0 · 이벤트 0 unknown · ID 0 missing · 채널 0 · 로드 스모크 client/server PASS).
- **`rpgjob_qa/run_qa.py`** (`KJS_REPO=work/Create_jobweapon`) — 139개 ALL PASS (직업 1회 선택 · 초기화권 · Lv.100 회귀 없음).
- 미검증: 실제 NeoForge 서버 기동에서의 인게임 확인. `rpgskill_qa` 는 다른 작업(스탯 상한 Lv.100)의 테스트 갱신 중이라 이 작업과 무관한 6건이 실패한다(같은 커밋의 다른 체크아웃에서도 동일).
