# ⚔️ RRPG 직업별·레벨별 무기 제한 (RpgWeapon v3)

NeoForge 1.21.1 / KubeJS 2101.7.2 기준. 2026-12-21 형락님 요청
**"무기도 직업별로 착용제한 걸어버려 / 생활월드에서는 다이아검 철검 금검 나무검 이런기본검은 아무나 쓸수있게"**
**"아니면 저거는 공용으로 만들어버리던가"** → 2차: **"고티어 무기 레벨 제한 걸고"**

## 파일 세트

| 파일 | 역할 |
|---|---|
| `kubejs/startup_scripts/RpgWeapon_Shared_v1.js` | **무기 분류표 + 필요 레벨표**(`global.RpgWeapon`, v3) — 공용 기본 검 6종 · 직업별 전용 무기 166종 · `REQ_LEVEL`(무기별 최소 RPG 레벨) · 판정/문구 함수(`check` · `restrictionOfPlayer` · `reqLevelOf` · `levelOfPlayer`) |
| `kubejs/server_scripts/RpgWeapon_Server_v1.js` | RRPG 차원에서 타 직업 무기·**레벨 부족 무기** 공격·우클릭·블록 우클릭·피해 차단 + 액션바 안내 + 손에 들었을 때 1회 안내 |
| `kubejs/server_scripts/RpgSkill_Server_v1.js` | `tryCast` 맨 앞 가드가 `RpgWeapon.restrictionOfPlayer` 를 그대로 부른다 — 직업 불일치·레벨 부족이면 액티브 스킬도 발동하지 않음(쿨타임·마나·효과 없음) |
| `kubejs/client_scripts/RpgWeapon_Client_v1.js` | 아이템 툴팁에 `[직업 제한]` · `[필요 레벨]` · `[공용 무기]` 줄 표시 (`ItemTooltipEvent`, 우선순위 `high` — `Tooltip_Client_v1.js` 카드보다 먼저 줄을 붙인다) |
| `kubejs/startup_scripts/RpgCustomWeapons_Shared_v1.js` | 커스텀 RPG 무기 49종 표 — 등급(`common`/`uncommon`/`rare`/`epic`)이 필요 레벨 기준이 된다 |
| `docs/rpg-job-weapon.md` | 이 문서 |

`RpgJob_Shared_v1.js` · `RpgJob_Server_v1.js` · `RpgLevel_*` · `Menu_Client_v1.js` 는 건드리지 않는다.
`PATCH_NOTES.txt` · `AppVersion(1.5.5)` · `pack/options.txt` · `pack/mods` 변경 없음. 릴리즈 태그 없음.
`kubejs:iron_greatsword` 흔적 없음.

## 규칙

1. **직업별·레벨별 무기 제한은 RRPG 차원(`kubejs:rrpg`) 안에서만** 작동한다.
   생활 월드(`minecraft:overworld`)와 RRPG 밖 차원에서는 직업·레벨과 무관하게 모든 무기를 자유롭게 쓴다.
2. **기본 바닐라 검 6종은 공용 무기** — 나무검 · 돌검 · 철검 · 금검 · 다이아몬드검 · 네더라이트검.
   생활 월드뿐 아니라 **RRPG 안에서도** 직업·레벨과 무관하게(무직 포함) 누구나 착용·공격·우클릭할 수 있다. **레벨 제한 없음(Lv.1+)**.
3. **직업 전용 무기 166종은 RRPG 안에서 그 직업만** 쓸 수 있다.
   - 다른 직업이 들고 공격·우클릭·스킬을 쓰면 막고 액션바: `이 무기는 [직업명] 전용입니다`
   - 직업이 없으면 막고 액션바: `직업을 먼저 선택해 주세요`
   - 전사 패시브·스킬은 전사일 때만 발동한다. 타 직업이 공용 기본 검으로 일반 공격만 하는 것은 허용.
4. **고티어 무기는 최소 RPG 레벨(reqLevel)이 있어야 쓴다.** 직업이 맞아도 플레이어 RPG 레벨
   (`persistentData.raks_rpg_level`, 없거나 0이면 Lv.1 · 상한 Lv.100)이 무기의 `reqLevel` 미만이면
   액션바: **`이 무기는 Lv.XX 이상 사용 가능해요 (현재 Lv.YY)`** (색은 `§c`, 예: `§c이 무기는 Lv.15 이상 사용 가능해요 (현재 Lv.5)`)
   - 판정 순서: 직업 없음(`nojob`) → 다른 직업(`wrongjob`) → **레벨 부족(`lowlevel`)**.
     레벨이 부족해도 직업이 다르면 직업 안내가 먼저 뜬다.
   - 차단해도 아이템을 강제로 버리지 않는다(손에 그대로). 처음 들었을 때 1회 안내(10틱 확인),
     레벨이 오르면 같은 무기라도 현재 레벨이 바뀌어 한 번 더 안내한다. 반복 남용은 1.2초 쿨타임.
5. **비무기·도구·음식·포션·방패는 막지 않는다** — 곡괭이·도끼·삽·괭이·음식·포션·방패·화살·활용 도구와
   분류표에 없는 아이템(공용, 레벨 제한 없음). Create 완드(`create:wand_of_symmetry`), 농사용 칼(`farmersdelight:*_knife`) 등도 공용.
6. **레벨 제한 기준** — 성장 동선: 초원 Lv.1~4 → 숲 Lv.5~9 → 어두운 숲 Lv.10~14 → 늪지 Lv.15~20.
   - 커스텀 RPG 무기 49종은 **등급별**: `common` Lv.1 · `uncommon` Lv.5 · `rare` Lv.10 · `epic` Lv.15
   - 초반 기본 RPG 무기(`warrior_sword` · `rogue_dagger` · `mage_staff` · `shaman_talisman`) · 바닐라 `minecraft:bow` · `minecraft:crossbow` · 1티어(common) 커스텀: **Lv.1 (제한 없음)**
   - 모드 무기는 강함·보스 비중별: 잡급 Lv.5 · 중급 Lv.10 · 상급 Lv.15 · 보스 Lv.20 · 최상위 보스 Lv.25~30
     (Cataclysm · Legendary Monsters · Born in Chaos · Aquamirae · Deeper and Darker · Mowzie's Mobs · Bosses of Mass Destruction · Royal Variations · BOMD 등)

## 차단 동작 (RRPG 안에서만)

| 시도 | 이벤트 | 처리 |
|---|---|---|
| 공격(근접) | `AttackEntityEvent` | `setCanceled(true)` + 액션바 안내 (직업 / 레벨) |
| 우클릭(허공·활 시위·지팡이·부적·무기 능력) | `PlayerInteractEvent$RightClickItem` | `setCanceled(true)` + 액션바 안내 |
| 블록 우클릭 | `PlayerInteractEvent$RightClickBlock` | 일반 블록이면 `setCanceled(true)` + 안내. **문·상자·포탈(`chiseled_stone_bricks`) 등 상호작용 블록은 통과** |
| 스킬 직접 피해·화살 피해 | `LivingIncomingDamageEvent` | `setCanceled(true)` + 액션바 안내 (최종 방어) |
| 액티브 스킬 10종 | `RpgSkill_Server_v1.js#tryCast` 가드 | `RpgWeapon.restrictionOfPlayer` 가 막으면 `'blocked'` — 쿨타임·마나·효과·파티클 없음 |
| 손에 든 상태 | `PlayerEvents.tick` (10틱) | 처음 들었을 때·레벨이 바뀌었을 때 1회 액션바 안내 |
| 아이템 툴팁 | `ItemTooltipEvent` (`RpgWeapon_Client_v1.js`, `high`) | 직업 전용: `[직업 제한] 전사 전용` + `[필요 레벨] Lv.15 이상 (RRPG 차원)` / 공용 검 6종: `[공용 무기] 아무 직업이나 사용 가능 · 레벨 제한 없음` |

- **주손 → 왼손** 순서로 검사한다. 주손이 공용 검·비무기여도 왼손에 타 직업·레벨 부족 무기가 있으면 막고 그 무기의 안내가 뜬다.
- 안내는 같은 사람·같은 무기·같은 사유에 1.2초 쿨타임(스팸 방지). 레벨 부족은 필요 레벨·현재 레벨까지 같은 경우에만 묶는다.
- 레벨 부족 안내는 차단과 함께 나온다 — 다음 레벨에 자동으로 풀린다(별도 해제 동작 없음).
- 궁수 활(`minecraft:bow` + `custom_data raks_job=archer`)은 아이템 ID 가 `minecraft:bow` 라 **모든 활·석궁이 궁수 전용**으로 함께 잡힌다(궁수 커스텀 활 8종은 각자 ID, 진짜 `BowItem`).
- 툴팁 카드(`Tooltip_Client_v1.js`)가 뜨는 등급 무기는 이 줄들이 카드의 `그 밖의 정보` 줄로 옮겨져 보인다. 카드가 없는(비등급) 무기는 바닐라 툴팁 아래에 그대로 보인다.

## 레벨 제한 분포 (직업 전용 166종)

| 직업 | Lv.1 | Lv.5 | Lv.10 | Lv.15 | Lv.20 | Lv.25 | Lv.30 | 합계 |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| 전사 | 1 | 10 | 18 | 27 | 15 | 12 | 3 | 86 |
| 도적 | 4 | 5 | 7 | 4 | 0 | 0 | 0 | 20 |
| 궁수 | 4 | 3 | 5 | 4 | 1 | 1 | 2 | 20 |
| 법사 | 3 | 4 | 8 | 4 | 1 | 0 | 0 | 20 |
| 도사 | 5 | 5 | 5 | 5 | 0 | 0 | 0 | 20 |
| **전체** | **17** | **27** | **43** | **44** | **17** | **13** | **5** | **166** |

- **공용 기본 검 6종**(나무·돌·철·금·다이아·네더라이트 검)은 직업 전용 166종 밖 — 레벨 제한 없음(Lv.1+).
- 비무기(곡괭이·도끼·삽·괭이·음식·포션·방패·활용 도구 등)도 레벨 제한 없음.

### Lv.1 무기 17종 (제한 없음)

- **전사 (1)**: `kubejs:warrior_sword`
- **도적 (4)**: `kubejs:rogue_dagger`, `kubejs:breeze_dagger`, `kubejs:dawn_dagger`, `kubejs:frost_dagger`
- **궁수 (4)**: `minecraft:bow`, `minecraft:crossbow`, `kubejs:breeze_bow`, `kubejs:forest_bow`
- **법사 (3)**: `kubejs:mage_staff`, `kubejs:breeze_staff`, `kubejs:ember_staff`
- **도사 (5)**: `kubejs:shaman_talisman`, `kubejs:cheongpung_talisman`, `kubejs:jinyeon_talisman`, `kubejs:moon_bell`, `kubejs:reed_fan`

## 무기별 reqLevel 기준표

### 커스텀 RPG 무기 49종 — 등급 기준

| 등급 | 필요 레벨 | 무기 |
|---|---|---|
| 일반 (`common`) | Lv.1 | kubejs:breeze_dagger(서풍의 단검), kubejs:dawn_dagger(새벽의 단검), kubejs:frost_dagger(서리 이슬 단검), kubejs:breeze_bow(서풍의 활), kubejs:forest_bow(수풀 사냥꾼의 활), kubejs:breeze_staff(서풍의 지팡이), kubejs:ember_staff(불씨의 완드), kubejs:cheongpung_talisman(청풍 부적검), kubejs:jinyeon_talisman(진언의 부적), kubejs:moon_bell(초승달 방울), kubejs:reed_fan(억새바람 부채) |
| 고급 (`uncommon`) | Lv.5 | kubejs:gale_twin_dagger(질풍의 쌍단검), kubejs:ember_dagger(불씨의 비수), kubejs:tide_dagger(파도 가르개), kubejs:bloom_dagger(풀잎 가시검), kubejs:tide_bow(파도울림 활), kubejs:ember_bow(불꽃깃 활), kubejs:thunder_bow(뇌전의 활), kubejs:frost_staff(서리 결정 지팡이), kubejs:tide_staff(파도울림 지팡이), kubejs:bloom_staff(풀잎의 지팡이), kubejs:eumyang_talisman(음양의 부적검), kubejs:hwayeom_talisman(화염의 부적), kubejs:pungnyeong_fan(풍령의 부채), kubejs:suho_beads(수호의 염주), kubejs:cheongryong_rod(청룡 주술봉) |
| 희귀 (`rare`) | Lv.10 | kubejs:thunder_dagger(뇌명의 칼날), kubejs:moonlit_dagger(월하의 은단검), kubejs:abyss_dagger(심연의 이빨), kubejs:frost_bow(서리 결정궁), kubejs:windcaller_bow(천공의 바람궁), kubejs:thunder_staff(뇌전의 지팡이), kubejs:geo_staff(반암의 지팡이), kubejs:abyss_staff(심연의 지팡이), kubejs:baekho_talisman(백호의 부적검), kubejs:juhak_rod(주작의 주술봉), kubejs:hyeonmu_talisman(현무의 결계부), kubejs:taegeuk_sword(태극의 부적검), kubejs:byeokryeok_fan(벽락의 부채) |
| 전설 (`epic`) | Lv.15 | kubejs:kagura_dagger(제사의 춤검), kubejs:celestial_dagger(천공의 서광), kubejs:amos_bow(아모스의 황혼궁), kubejs:skyward_atlas(천공의 두루마리), kubejs:kagura_staff(카구라의 진의), kubejs:cheonji_talisman(천지 부적검), kubejs:cheonpung_gohei(천풍의 신장대), kubejs:yeouiju_staff(여의주 주술봉), kubejs:banya_beads(반야의 염주), kubejs:seonnyeo_fan(선녀의 깃부채) |

### 전사 전용 — 86종

| 필요 레벨 | 수 | 무기 (namespace:name) |
|---|---:|---|
| Lv.1 | 1 | `kubejs:warrior_sword` |
| Lv.5 | 10 | `born_in_chaos_v1:carrot_sword`, `born_in_chaos_v1:nut_hammer`, `born_in_chaos_v1:shell_mace`, `born_in_chaos_v1:spider_bite_sword`, `born_in_chaos_v1:sweet_axe`, `born_in_chaos_v1:sweet_sword`, `born_in_chaos_v1:trident_hayfork`, `born_in_chaos_v1:wood_splitter_axe`, `cataclysm:khopesh`, `luminous_halloween:pumpkin_sword` |
| Lv.10 | 18 | `minecraft:mace`, `minecraft:trident`, `aquamirae:remnant_saber`, `block_factorys_bosses:knight_sword`, `block_factorys_bosses:large_sword`, `block_factorys_bosses:warrior_sword`, `block_factorys_bosses:pirate_saber`, `born_in_chaos_v1:frostbitten_blade`, `born_in_chaos_v1:sharpened_dark_metal_sword`, `born_in_chaos_v1:stop_hammer`, `cataclysm:black_steel_axe`, `cataclysm:black_steel_sword`, `cataclysm:coral_bardiche`, `cataclysm:coral_spear`, `cataclysm:meat_shredder`, `cnb:cinder_sword`, `cnb:cactem_spear`, `royalvariations:spectral_gauntlet` |
| Lv.15 | 27 | `aquamirae:shatterblade`, `aquamirae:terrible_blade`, `aquamirae:terrible_cleaver`, `aquamirae:terrible_chakram`, `block_factorys_bosses:anchor`, `block_factorys_bosses:kraken_trident`, `born_in_chaos_v1:darkwarblade`, `born_in_chaos_v1:great_reaper_axe`, `born_in_chaos_v1:nightmare_scythe`, `born_in_chaos_v1:skullbreaker_hammer`, `born_in_chaos_v1:soul_cutlass`, `born_in_chaos_v1:spiritual_sword`, `cataclysm:ancient_spear`, `cataclysm:gauntlet_of_guard`, `cataclysm:tidal_claws`, `deeperdarker:resonarium_sword`, `deeperdarker:resonarium_axe`, `legendary_monsters:bronzite_sword`, `legendary_monsters:bronzite_axe`, `legendary_monsters:knights_sword`, `legendary_monsters:sharp_battle_axe`, `legendary_monsters:dinosaur_bone_club`, `legendary_monsters:golden_halbert`, `legendary_monsters:mossy_hammer`, `legendary_monsters:spiky_spear`, `mowziesmobs:spear`, `mowziesmobs:wrought_axe` |
| Lv.20 | 15 | `aquamirae:tempest_trident`, `cataclysm:gauntlet_of_bulwark`, `cataclysm:soul_render`, `cataclysm:the_annihilator`, `cataclysm:the_immolator`, `cataclysm:the_incinerator`, `cataclysm:wrath_of_the_desert`, `cataclysm:zweiender`, `deeperdarker:warden_sword`, `deeperdarker:warden_axe`, `legendary_monsters:enderitium_sword`, `legendary_monsters:enderitium_axe`, `legendary_monsters:chorus_blade`, `legendary_monsters:monstrous_anchor`, `netherman:azazel_spear` |
| Lv.25 | 12 | `bosses_of_mass_destruction:earthdive_spear`, `cataclysm:brontes`, `cataclysm:ceraunus`, `cataclysm:gauntlet_of_maelstrom`, `legendary_monsters:void_sword`, `legendary_monsters:soul_great_sword`, `legendary_monsters:shattered_greatsword`, `legendary_monsters:somber_key_blade`, `legendary_monsters:axe_of_lightning`, `legendary_monsters:reinforced_monstrous_anchor`, `legendary_monsters:ender_hammer`, `netherman:azazel_scythe` |
| Lv.30 | 3 | `cataclysm:astrape`, `cataclysm:final_fractal`, `legendary_monsters:withered_scythe` |

### 도적 전용 — 20종

| 필요 레벨 | 수 | 무기 (namespace:name) |
|---|---:|---|
| Lv.1 | 4 | `kubejs:rogue_dagger`, `kubejs:breeze_dagger`, `kubejs:dawn_dagger`, `kubejs:frost_dagger` |
| Lv.5 | 5 | `kubejs:gale_twin_dagger`, `kubejs:ember_dagger`, `kubejs:tide_dagger`, `kubejs:bloom_dagger`, `born_in_chaos_v1:intoxicating_dagger` |
| Lv.10 | 7 | `kubejs:thunder_dagger`, `kubejs:moonlit_dagger`, `kubejs:abyss_dagger`, `aquamirae:dagger_of_greed`, `block_factorys_bosses:dagger`, `born_in_chaos_v1:dark_ritual_dagger`, `mowziesmobs:naga_fang_dagger` |
| Lv.15 | 4 | `kubejs:kagura_dagger`, `kubejs:celestial_dagger`, `aquamirae:terrible_fang`, `cataclysm:athame` |

### 궁수 전용 — 20종

| 필요 레벨 | 수 | 무기 (namespace:name) |
|---|---:|---|
| Lv.1 | 4 | `minecraft:bow`, `minecraft:crossbow`, `kubejs:breeze_bow`, `kubejs:forest_bow` |
| Lv.5 | 3 | `kubejs:tide_bow`, `kubejs:ember_bow`, `kubejs:thunder_bow` |
| Lv.10 | 5 | `royalvariations:royal_bow`, `mowziesmobs:blowgun`, `born_in_chaos_v1:pumpkinhandgun`, `kubejs:frost_bow`, `kubejs:windcaller_bow` |
| Lv.15 | 4 | `cataclysm:cursed_bow`, `legendary_monsters:sand_cannon`, `block_factorys_bosses:kraken_cannon_item`, `kubejs:amos_bow` |
| Lv.20 | 1 | `legendary_monsters:chorus_cannon` |
| Lv.25 | 1 | `cataclysm:laser_gatling` |
| Lv.30 | 2 | `cataclysm:void_assault_shoulder_weapon`, `cataclysm:wither_assault_shoulder_weapon` |

### 법사 전용 — 20종

| 필요 레벨 | 수 | 무기 (namespace:name) |
|---|---:|---|
| Lv.1 | 3 | `kubejs:mage_staff`, `kubejs:breeze_staff`, `kubejs:ember_staff` |
| Lv.5 | 4 | `born_in_chaos_v1:pumpkinstaffa`, `kubejs:frost_staff`, `kubejs:tide_staff`, `kubejs:bloom_staff` |
| Lv.10 | 8 | `born_in_chaos_v1:bonescaller_staff`, `born_in_chaos_v1:staff_of_magic_arrows`, `born_in_chaos_v1:staffof_blindness`, `mowziesmobs:sculptor_staff`, `royalvariations:royal_staff`, `kubejs:thunder_staff`, `kubejs:geo_staff`, `kubejs:abyss_staff` |
| Lv.15 | 4 | `deeperdarker:sonorous_staff`, `mowziesmobs:sunblock_staff`, `kubejs:skyward_atlas`, `kubejs:kagura_staff` |
| Lv.20 | 1 | `legendary_monsters:wand_of_clouds` |

### 도사 전용 — 20종

| 필요 레벨 | 수 | 무기 (namespace:name) |
|---|---:|---|
| Lv.1 | 5 | `kubejs:shaman_talisman`, `kubejs:cheongpung_talisman`, `kubejs:jinyeon_talisman`, `kubejs:moon_bell`, `kubejs:reed_fan` |
| Lv.5 | 5 | `kubejs:eumyang_talisman`, `kubejs:hwayeom_talisman`, `kubejs:pungnyeong_fan`, `kubejs:suho_beads`, `kubejs:cheongryong_rod` |
| Lv.10 | 5 | `kubejs:baekho_talisman`, `kubejs:juhak_rod`, `kubejs:hyeonmu_talisman`, `kubejs:taegeuk_sword`, `kubejs:byeokryeok_fan` |
| Lv.15 | 5 | `kubejs:cheonji_talisman`, `kubejs:cheonpung_gohei`, `kubejs:yeouiju_staff`, `kubejs:banya_beads`, `kubejs:seonnyeo_fan` |

### 일부러 넣지 않은 것

- 도구·재료·장식·사용 아이템: 곡괭이·도끼·삽·괭이(모드 채집 도끼 `resonarium_axe`·`warden_axe` 제외 — 위 전사 목록), `farmersdelight:*_knife`,
  `create:wand_of_symmetry`, `create:cardboard_sword`, `create_confectionery:candy_cane_sword`, `framedblocks:framed_axe`, `easy_npc:easy_npc_wand`,
  갑옷·방패(`*_shield`, `azure_sea_shield` 등), 반지·목걸이·부적 장신구, 화살·탄약·폭탄,
  `born_in_chaos_v1:dark_rod` / `legendary_monsters:cloud_rod`(마법 무기인지 확인되지 않은 막대), `mowziesmobs:earth_talisman`·`bluff_rod`.

## 검증 (2026-12-21)

- **`rpgjobweapon_qa/run_qa.py`** (QuickJS, `KJS_REPO=work/Create_lvlimit`) — 검사 6034개 ALL PASS
  - 시나리오: `table | attack | rightclick | damage | skillguard | life | hold | allweapons | customweapons | custompassive | leveltable | levelblock | levellife | levelhold | levelskill | leveltooltip`
  - **레벨 기준표(`leveltable`)**: 공용 기본 검 6종·도구 14종·기본 RPG 무기 6종(`warrior_sword`·`rogue_dagger`·`mage_staff`·`shaman_talisman`·`bow`·`crossbow`)·common 커스텀 = `reqLevelOf` 1 및 Lv.1 허용 / 직업 전용 166종 전부 허용 구간 `{1,5,10,15,20,25,30}` 안, 필요 레벨 도달 허용·`req-1` 에서 `lowlevel` 차단·문구 `§c이 무기는 Lv.XX 이상 사용 가능해요 (현재 Lv.YY)` 일치 / 직업 불일치(`wrongjob`)·무직(`nojob`)이 레벨 부족보다 먼저 / 커스텀 49종 등급→레벨 일치 / 분포 17·27·43·44·17·13·5 / `REQ_LEVEL` 166항목 전부 직업 무기 / 신규(레벨 미설정)·0·음수 → Lv.1, 150 → Lv.100 상한.
  - **레벨 부족 차단(`levelblock`)**: Lv.5 전사가 `cataclysm:black_steel_sword`(Lv.10)로 공격·우클릭·블록 우클릭·피해 전부 차단 + 액션바 `(현재 Lv.5)`, 상자 우클릭은 통과, 아이템 미버림 / Lv.9 차단·Lv.10 허용(안내 0회) / Lv.20 전사 `cataclysm:final_fractal`(Lv.30) 차단·Lv.30 허용 / 레벨 150(상한 100) Lv.30 무기 허용 / Lv.1 법사가 전사 검 → 직업 안내 먼저 / Lv.100 무직 → 직업 안내 먼저 / 왼손 Lv.10 검 차단 / 신규(Lv.1) 도적 `thunder_dagger`(Lv.10) 차단 / epic 단검 Lv.14 차단·Lv.15 허용, rare 단검 Lv.9 차단·Lv.10 허용, common 단검 Lv.1 허용 / 레벨 9→10 즉시 허용 / 1.2초 안 반복 공격 안내 1회.
  - **생활 월드(`levellife`)**: Lv.1 6직업(무직 포함) × 최상위 14종 × 공격·우클릭·블록 우클릭·피해 전부 허용·안내 0회·미버림. 같은 Lv.1 도적이 RRPG 에 들어가면 epic 단검 차단.
  - **손 안내(`levelhold`)**: Lv.5 가 Lv.10 검 들면 1회 안내 → 유지 중 반복 없음 → Lv.10 되면 해제 → Lv.30 무기로 바꾸면 `(현재 Lv.10)` 1회 → Lv.20 되면 `(현재 Lv.20)` 갱신 1회 → 생활 월드 Lv.1 최상위 무기 안내 없음.
  - **스킬 가드(`levelskill`)**: Lv.5 법사 epic 지팡이 → 화염구 차단(쿨타임 0·마나 100 유지·`[스킬]` 없음), Lv.15 → 화염구 발동·마나 25 차감 / Lv.5 rare 지팡이 공중 공격 → 번개 차단 / Lv.9 rare 활 → 관통 사격 차단·Lv.10 발동 / Lv.14 epic 부적 → 회복진 차단·Lv.15 발동 / Lv.14 epic 단검 → 뒤치기 차단·Lv.15 발동 / Lv.20 Lv.30 낫 → 회전 베기 차단·Lv.30 발동 / 레벨 0(→Lv.1) 법사 rare 지팡이 차단·`(현재 Lv.1)` 안내 / 생활 월드는 공격 허용.
  - **툴팁(`leveltooltip`, `RpgWeapon_Client_v1.js` 로드)**: epic 단검 `[직업 제한] 도적 전용` + `[필요 레벨] Lv.15 이상` / 기본 RPG 무기 `전사 전용` + `제한 없음 (Lv.1+)` / 모드 검 `전사 전용` + `Lv.10 이상` / 바닐라 활 `궁수 전용` + `제한 없음 (Lv.1+)` / 공용 검 `[공용 무기] … 레벨 제한 없음` 1줄 / 곡괭이·음식 0줄.
  - 기존 시나리오: 분류표(공용 검 6종·직업 전용 166종) · 공격·우클릭·피해 차단 · 스킬 가드 · 생활 월드 · 손 안내 · 전체 166종 대조 · 커스텀 49종 등록/모델/판정/패시브/스킬 전부 유지.
- **`audit_qa/run_all.py`** (`KJ_PACK=work/Create_lvlimit/pack/kubejs`) — 9/9 PASS (Rhino 파스 · 재선언 0 · 블록 스코프 var 0 · 린트 fatal 0 · 이벤트 0 unknown · ID 0 missing · 채널 0 · 로드 스모크 client 70파일 / server 66파일 PASS).
- **`rpgjob_qa/run_qa.py`** (`KJS_REPO=work/Create_lvlimit`) — ALL PASS (직업 1회 선택 · 초기화권 · Lv.100 회귀 없음).
- **`rpgskill_qa/run_qa.py`** (`KJS_REPO=work/Create_lvlimit`) — ALL PASS (스킬 10종 · 해금 · 마나 회귀 없음 — 테스트는 Lv.1 기본 무기만 사용).
- 미검증: 실제 NeoForge 서버 기동에서의 인게임 확인(툴팁 카드 안 줄 배치 포함).

## 2027-01-01 갱신 — Lv.10~30 신규 무기 19종 · `reqLevel` 우선 (`RpgWeapon` v5)

- 직업별 Lv.10/15/20/25/30 무기 19종(전사 5 · 도적 4(Lv.10 초승달 유지) · 궁수 5 · 법사 5)이 `RpgCustomWeapons.WEAPONS` 표에서 자동 합류해 직업 무기는 **24종**이 되었다.
- 각 항목의 `reqLevel`(10/15/20/25/30)이 등급표보다 우선해 `REQ_LEVEL` 에 들어간다(초승달 쌍단검 10 · 기본 무기 5 유지) — `RpgWeapon.jobOfItem`·`reqLevelOf`·`restrictionOfStack` 이 그대로 판정한다.
- 목록·EF 카테고리·수치는 `docs/rpg-lv25-30-gear.md`.
