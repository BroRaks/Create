# ⚖️ 순수 드랍 전용 모드 장비 JEI 숨김 + 밸런스 가드 — 추가 10 (2026-12-22)

NeoForge 1.21.1 / KubeJS 2101.7.2 기준. 형락님 요청 **"10번도 추가하고" · "js파일 나눠서 잘만들어"**

`NoGearCraft`(제작 레시피가 있는 모드 장비 211종 차단·숨김, `docs/no-gear-craft.md`)와 짝을 이루는 작업.
**pack 의 jar 전체를 전수 스캔해 제작 레시피(output)가 없는 RPG 모드 장비 98종**을 찾아
JEI 에서 숨기고, 그 장비들이 RRPG 스케일을 한 방에 부수지 않도록 피해 상한 가드를 둔다.

## 파일 세트

| 파일 | 역할 |
|---|---|
| `kubejs/client_scripts/NoDropGear_Client_v1.js` | `RecipeViewerEvents.removeEntries('item', …)` 로 98종 JEI 숨김 |
| `kubejs/server_scripts/RpgDropBalance_Server_v1.js` | 같은 98종 목록 · RRPG 차원에서 순수 드랍 장비 최종 피해 상한 가드 |
| `docs/no-drop-gear.md` | 이 문서 |

두 스크립트의 `DROP_GEAR` 목록은 **모드별·같은 순서·같은 개수(98종)** 로 같다. 목록을 고칠 때는 두 파일을 함께 고친다.
`NoGearCraft_Client_v1.js` · `RpgWeapon_Server_v1.js` · `RpgCustomWeapons_*` 는 건드리지 않는다.

## 스캔 기준

- 대상 jar: `pack/mods` 173개 jar + 분할된 Cataclysm 3조각(합 174개 jar) 전수 열람.
- 대상 모드 11개 네임스페이스: `aquamirae` · `block_factorys_bosses` · `born_in_chaos_v1` · `cataclysm` ·
  `cnb` · `illagerinvasion` · `legendary_monsters` · `luminous_beasts` · `mowziesmobs` · `netherman` · `royalvariations`.
- 조건: 이름(lang)과 모델이 있는 실제 아이템이며 `data/<ns>/recipe(s)/**` 결과물 어디에도 없는 장비.
- 장비 증거: 태그(`minecraft:swords/axes/head_armor/chest_armor/leg_armor/foot_armor`, `enchantable/*`,
  `c:tools/sword|trident|shield|ranged_weapon`, `mowziesmobs:hand_weapons`, `curios:*`), RpgWeapon 목록,
  Better Combat `weapon_attributes`, handheld/builtin 모델 + 무기 이름, 또는 성유물/부적류 예외 목록.
- **제외**: kubejs 커스텀 무기·공용 기본 검, 도구(곡괭이/삽/괭이 등), 재료·주괴·열매·스폰 알·음악 디스크·열쇠·제단,
  내부 모델 변형(`_in_hand` · `_inventory` · `_throwing` · `_charged` · `cinder_sword_1..4` 등),
  용해/제작 재료(`anchor_handle` · `angler_fang` · `naga_fang` · `somber_key_ring` · `cloud_rod` · `void_jaw` · `dark_rod` · `sandstorm_in_a_bottle` 등).
- `NoGearCraft` 차단 목록(211종)과 겹침 0.

## 목록 98종 (모드별)

| 모드 (`modId`) | 수 | 아이템 |
|---|---:|---|
| `aquamirae` | 5 | dagger_of_greed · jawbreaker · salvager_helmet · tempest_trident · tidepiercer |
| `block_factorys_bosses` | 15 | anchor · dagger · dragon_guard_shield · enhanced_shield · ice_gauntlet · knight_boots · knight_chestplate · knight_helmet · knight_leggings · knight_sword · kraken_cannon_item · large_sword · pirate_saber · sandworm_gauntlet · warrior_sword |
| `born_in_chaos_v1` | 20 | birch_branches · monster_flesh · pumpkinhandgun · pumpkinstaffa · soulbane · staffof_blindness · stop_hammer · supreme_measure · trident_hayfork · wood_splitter_axe · damned_demomans_hat_helmet · killer_rabbit_ears_helmet · lord_pumpkinheads_hat_helmet · missionary_hat_helmet · spiritual_guide_sombrero_helmet · charmof_endurance · charmof_fury · charmof_power · charmof_resistance · charmof_stealth |
| `cataclysm` | 19 | athame · coral_bardiche · coral_spear · final_fractal · gauntlet_of_guard · infernal_forge · khopesh · tidal_claws · zweiender · aptrgangr_head · berserker_soul_amulet · chitin_claw · draugr_head · kobolediator_skull · necklace_of_the_desert · ring_of_grudged · sturdy_boots · unbreakable_skull · vitality_ankh |
| `cnb` | 1 | cactem_spear |
| `illagerinvasion` | 1 | platinum_infused_hatchet |
| `legendary_monsters` | 9 | ender_hammer · enderitium_sickle · reinforced_monstrous_anchor · sharp_battle_axe · sharp_sai · sickle_of_harvest · somber_key_blade · soul_great_sword · spiky_spear |
| `luminous_beasts` | 4 | executioner_cowl_helmet · mummy_wraps_helmet · pumpkin_helmet_helmet · shellmet_helmet |
| `mowziesmobs` | 15 | earthrend_gauntlet · geomancer_beads · geomancer_belt · geomancer_robe · geomancer_sandals · sculptor_staff · sol_visage · umvuthana_mask_bliss · umvuthana_mask_faith · umvuthana_mask_fear · umvuthana_mask_fury · umvuthana_mask_misery · umvuthana_mask_rage · wrought_axe · wrought_helmet |
| `netherman` | 8 | azazel_boots · azazel_chestplate · azazel_helmet · azazel_leggings · azazel_scythe · azazel_shield · azazel_spear · chance_totem |
| `royalvariations` | 1 | royal_staff |

## 밸런스 가드 (RpgDropBalance_Server_v1.js)

- RRPG 차원(`kubejs:rrpg`)에서 플레이어 주손이 위 98종 중 하나일 때, 적에게 들어가는 **최종 피해**가
  RPG 레벨 기준 상한을 넘으면 상한으로 자른다.

  **상한 = min(100, 9 + RPG레벨 × 1.0)** — Lv.1 10 · Lv.5 14 · Lv.10 19 · Lv.15 24 · Lv.20 29 · Lv.100 100

- `LivingDamageEvent$Pre` **LOWEST** 우선순위 — RpgJob·RpgSkill·장신구 치명타가 모두 계산된 뒤에 적용되므로
  평타·치명타·스킬 직접 피해에 두루 걸린다.
- 일반 직업 무기·커스텀 RPG 무기(Lv.1~20)는 이 상한 아래라 평소 전투에는 걸리지 않는다.
- 생활 월드에서는 작동하지 않는다. 상한이 걸리면 2초에 한 번 액션바 안내:
  `[균형] 순수 드랍 장비의 공격이 RRPG 기준(최대 N)에 맞게 보정됐어요.`

## 주의

- `cataclysm:aptrgangr_head` · `draugr_head` · `kobolediator_skull` 은 jar 의 `en_us.json` 에 item 이름 키가 없는
  `curios:head` 장식 머리라 이름/모델 확인 대신 curios 태그로 넣었다(모델·태그 존재, 레시피 없음).
- 검증: `python3 accessory_qa/run_qa.py` (스캔 누락 0 · 목록 일치 · 레시피 없음 · 가드 프로브) + `audit_qa/run_all.py`.
