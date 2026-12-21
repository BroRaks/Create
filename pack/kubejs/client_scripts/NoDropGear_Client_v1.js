// kubejs/client_scripts/NoDropGear_Client_v1.js
// 🚫 순수 드랍 전용 모드 무기·방어구·장신구 JEI 숨김 (추가 10 · 2026-12-22)
//
//   · NoGearCraft(제작 레시피가 있는 모드 장비 211종을 차단·숨김)와 별개로,
//     pack/mods 173개 jar + 분할 Cataclysm 3조각(합 174개 jar)을 전수 스캔해 **제작 레시피(output)가 없는**
//     RPG 모드 장비(무기·방어구·방패·장신구) 98종을 추린 목록이다.
//   · 대상: 추가 RPG 모드 11개 네임스페이스 (aquamirae · block_factorys_bosses · born_in_chaos_v1 ·
//     cataclysm · cnb · illagerinvasion · legendary_monsters · luminous_beasts · mowziesmobs ·
//     netherman · royalvariations).
//   · 제외: kubejs 커스텀 무기 · 공용 기본 검 · 도구(곡괭이/삽/괭이/도끼 등) · 재료/주괴/열매 ·
//     스폰 알 · 음악 디스크 · 내부 모델 변형(_2d·_3d·_blocking·_throwing·_pulling 등) ·
//     보스 소환/전리품 유틸(열쇠·제단·소환 아이템) · 모드 밖 일반 모드(Create 등).
//   · RpgDropBalance_Server_v1.js 와 같은 목록(같은 순서·같은 개수 98종) — 목록을 고칠 때 두 파일을 함께 고친다.
//   · KubeJS 2101.7.2 의 RecipeViewerEvents.removeEntries('item', ...) — NoGearCraft_Client_v1.js 와 같은 방식.
//   · RecipeViewerEvents 가 없는 환경(로드 스모크 목 등)에서는 조용히 건너뛴다.
(function () {
  var TAG = '[NoDropGear/JEI] '
  if (typeof RecipeViewerEvents === 'undefined') {
    console.info(TAG + 'RecipeViewerEvents 없음 — 건너뜀')
    return
  }

  // RpgDropBalance_Server_v1.js 와 같은 목록(98종).
  var DROP_GEAR = {
    // Aquamirae — 5종 (무기 4 · 방어구 1)
    'aquamirae': [
      'dagger_of_greed', 'jawbreaker', 'salvager_helmet', 'tempest_trident',
      'tidepiercer'
    ],
    // Bosses'Rise — 15종 (무기/건틀릿 7 · 방패 2 · 기사 방어구 4 · 대포 1 · …)
    'block_factorys_bosses': [
      'anchor', 'dagger', 'dragon_guard_shield', 'enhanced_shield',
      'ice_gauntlet', 'knight_boots', 'knight_chestplate', 'knight_helmet',
      'knight_leggings', 'knight_sword', 'kraken_cannon_item', 'large_sword',
      'pirate_saber', 'sandworm_gauntlet', 'warrior_sword'
    ],
    // Born in Chaos — 20종 (무기 10 · 모자 투구 5 · 부적 5)
    'born_in_chaos_v1': [
      'birch_branches', 'damned_demomans_hat_helmet', 'killer_rabbit_ears_helmet', 'lord_pumpkinheads_hat_helmet',
      'missionary_hat_helmet', 'spiritual_guide_sombrero_helmet', 'monster_flesh', 'pumpkinhandgun',
      'pumpkinstaffa', 'soulbane', 'staffof_blindness', 'stop_hammer',
      'supreme_measure', 'trident_hayfork', 'wood_splitter_axe', 'charmof_endurance',
      'charmof_fury', 'charmof_power', 'charmof_resistance', 'charmof_stealth'
    ],
    // L'Ender's Cataclysm — 19종 (무기 9 · 장신구 7 · 머리 장식 3)
    'cataclysm': [
      'athame', 'coral_bardiche', 'coral_spear', 'final_fractal',
      'gauntlet_of_guard', 'infernal_forge', 'khopesh', 'tidal_claws',
      'zweiender', 'aptrgangr_head', 'berserker_soul_amulet', 'chitin_claw',
      'draugr_head', 'kobolediator_skull', 'necklace_of_the_desert', 'ring_of_grudged',
      'sturdy_boots', 'unbreakable_skull', 'vitality_ankh'
    ],
    // Creatures and Beasts
    'cnb': [
      'cactem_spear'
    ],
    // Illager Invasion
    'illagerinvasion': [
      'platinum_infused_hatchet'
    ],
    // Legendary Monsters — 9종 (무기)
    'legendary_monsters': [
      'ender_hammer', 'enderitium_sickle', 'reinforced_monstrous_anchor', 'sharp_battle_axe',
      'sharp_sai', 'sickle_of_harvest', 'somber_key_blade', 'soul_great_sword',
      'spiky_spear'
    ],
    // Luminous: Beasts — 4종 (전설 투구)
    'luminous_beasts': [
      'executioner_cowl_helmet', 'mummy_wraps_helmet', 'pumpkin_helmet_helmet', 'shellmet_helmet'
    ],
    // Mowzie's Mobs — 15종 (무기 3 · 갑옷/가면 12)
    'mowziesmobs': [
      'earthrend_gauntlet', 'geomancer_beads', 'geomancer_belt', 'geomancer_robe',
      'geomancer_sandals', 'sculptor_staff', 'sol_visage', 'umvuthana_mask_bliss',
      'umvuthana_mask_faith', 'umvuthana_mask_fear', 'umvuthana_mask_fury', 'umvuthana_mask_misery',
      'umvuthana_mask_rage', 'wrought_axe', 'wrought_helmet'
    ],
    // Cult of Azazel — 8종 (무기/방패 3 · 사제 갑옷 4 · 부적 1)
    'netherman': [
      'azazel_boots', 'azazel_chestplate', 'azazel_helmet', 'azazel_leggings',
      'azazel_scythe', 'azazel_shield', 'azazel_spear', 'chance_totem'
    ],
    // Royal Variations — 1종 (지팡이)
    'royalvariations': [
      'royal_staff'
    ],
  }

  var ITEMS = []
  var mod
  for (mod in DROP_GEAR) {
    if (!DROP_GEAR.hasOwnProperty(mod)) continue
    var list = DROP_GEAR[mod]
    var k
    for (k = 0; k < list.length; k++) ITEMS.push(mod + ':' + list[k])
  }

  try {
    RecipeViewerEvents.removeEntries('item', function (event) {
      var ok = 0
      var fail = []
      var i
      for (i = 0; i < ITEMS.length; i++) {
        try {
          event.remove(ITEMS[i])
          ok++
        } catch (e) {
          fail.push(ITEMS[i] + ': ' + e)
        }
      }
      console.info(TAG + 'JEI 숨김 요청 ' + ok + '/' + ITEMS.length + '종 (순수 드랍 전용 모드 장비)' +
        (fail.length > 0 ? ' / 실패 ' + fail.length + '건: ' + fail.join(' | ') : ''))
    })
  } catch (eReg) {
    console.error(TAG + 'RecipeViewerEvents.removeEntries 등록 실패: ' + eReg)
  }
})()
