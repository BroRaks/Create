// kubejs/client_scripts/NoGearCraft_Client_v1.js
// JEI(레시피 뷰어)에서 차단된 무기·갑옷 아이템을 숨긴다 — NoGearCraft_Server_v1.js 와 같은 목록(211종)
//
//  · KubeJS 2101.7.2 의 RecipeViewerEvents.removeEntries('item', ...) 사용
//    (dev.latvian.mods.kubejs.plugin.builtin.event.RecipeViewerEvents · RecipeViewerEntryType.fromString("item") 확인).
//  · JEI 런타임이 준비되면 KubeJS JEI 플러그인이 이 이벤트를 CLIENT 스크립트로 보내고,
//    JEIRemoveEntriesKubeEvent.remove(...) 가 해당 아이템을 재료 목록(검색창 포함)에서 지운다.
//  · 레시피 자체는 서버 스크립트가 이미 지웠으므로 JEI 조합법에도 남지 않는다.
//  · RecipeViewerEvents 가 없는 환경(로드 스모크 목 등)에서는 조용히 건너뛴다.
(() => {
  var TAG = '[NoGearCraft/JEI] '
  if (typeof RecipeViewerEvents === 'undefined') {
    console.info(TAG + 'RecipeViewerEvents 없음 — 건너뜀')
    return
  }

  // 서버 스크립트와 같은 목록(같은 순서·같은 개수). 목록을 고칠 때는 두 파일을 함께 고친다.
  var BLOCKED = {
    // L'Ender's Cataclysm (cataclysm) — 43종
    'cataclysm': [
      'ancient_spear', 'astrape', 'black_steel_axe', 'black_steel_hoe',
      'black_steel_pickaxe', 'black_steel_shovel', 'black_steel_sword', 'brontes',
      'ceraunus', 'cursed_bow', 'gauntlet_of_bulwark', 'gauntlet_of_maelstrom',
      'laser_gatling', 'meat_shredder', 'soul_render', 'the_annihilator',
      'the_immolator', 'the_incinerator', 'void_assault_shoulder_weapon', 'void_forge',
      'wither_assault_shoulder_weapon', 'wrath_of_the_desert', 'azure_sea_shield', 'black_steel_targe',
      'blazing_grips', 'bloom_stone_pauldrons', 'bone_reptile_chestplate', 'bone_reptile_helmet',
      'bulwark_of_the_flame', 'cursium_boots', 'cursium_chestplate', 'cursium_helmet',
      'cursium_leggings', 'ignitium_boots', 'ignitium_chestplate', 'ignitium_helmet',
      'ignitium_leggings', 'ignitium_elytra_chestplate', 'monstrous_helm', 'sticky_gloves',
      'void_scatter_arrow', 'cursium_upgrade_smithing_template', 'ignitium_upgrade_smithing_template'
    ],
    // Aquamirae (aquamirae) — 23종
    'aquamirae': [
      'abyssal_boots', 'abyssal_brigandine', 'abyssal_heaume', 'abyssal_leggings',
      'abyssal_tiara', 'abyssal_upgrade_smithing_template', 'terrible_boots', 'terrible_chestplate',
      'terrible_helmet', 'terrible_leggings', 'terrible_upgrade_smithing_template', 'dreadwake',
      'maze_rose', 'remnant_saber', 'shatterblade', 'shatterspike',
      'terrible_blade', 'terrible_chakram', 'terrible_cleaver', 'terrible_fang',
      'salvager_boots', 'salvager_suit', 'salvager_waders'
    ],
    // Bosses of Mass Destruction (bosses_of_mass_destruction) — 1종
    'bosses_of_mass_destruction': [
      'earthdive_spear'
    ],
    // Born in Chaos (born_in_chaos_v1) — 39종
    'born_in_chaos_v1': [
      'bonescaller_staff', 'carrot_sword', 'dark_ritual_dagger', 'darkwarblade',
      'frostbitten_blade', 'great_reaper_axe', 'icy_sweetness', 'intoxicating_dagger',
      'nightmare_scythe', 'nut_hammer', 'sharpened_dark_metal_sword', 'shell_mace',
      'skullbreaker_hammer', 'soul_cutlass', 'spider_bite_sword', 'spiritual_sword',
      'staff_of_magic_arrows', 'sweet_axe', 'sweet_sword', 'stormcallers_horn',
      'dark_metal_armor_boots', 'dark_metal_armor_chestplate', 'dark_metal_armor_helmet', 'dark_metal_armor_leggings',
      'nightmare_mantleofthe_night_boots', 'nightmare_mantleofthe_night_chestplate', 'nightmare_mantleofthe_night_helmet', 'nightmare_mantleofthe_night_leggings',
      'spiny_shell_armor_chestplate', 'spiny_shell_armor_helmet', 'dark_charge', 'pumpkin_bullet',
      'intoxicatind_bomb', 'phantom_bomb', 'stimulating_bomb', 'armor_plate_from_dark_metal',
      'bone_handle', 'dark_upgrade', 'transformative_flower'
    ],
    // Legendary Monsters (legendary_monsters) — 42종
    'legendary_monsters': [
      'atom_splitter', 'axe_of_lightning', 'chorus_blade', 'chorus_cannon',
      'dinosaur_bone_club', 'enderitium_axe', 'enderitium_hoe', 'enderitium_pickaxe',
      'enderitium_shovel', 'enderitium_sword', 'fiery_jaw', 'golden_halbert',
      'knights_sword', 'monstrous_anchor', 'mossy_hammer', 'resurrected_javelin',
      'sand_cannon', 'shattered_greatsword', 'the_great_frost', 'the_tesseract',
      'void_sword', 'wand_of_clouds', 'withered_scythe', 'annihilator_boots',
      'annihilator_chestplate', 'annihilator_helmet', 'annihilator_leggings', 'atmospheric_boots',
      'blastproof_helmet', 'buckler_of_annihilation', 'chorus_mask', 'dinosaur_bone_shield',
      'fiery_boots', 'frostbitten_shield', 'mossy_chestplate', 'shulker_helmet',
      'shulker_shield', 'spiky_shield', 'withered_ribcage', 'annihilator_upgrade_smithing_template',
      'enderitium_upgrade_smithing_template', 'molten_metal_ingot'
    ],
    // Deeper and Darker (deeperdarker) — 24종
    'deeperdarker': [
      'resonarium_axe', 'resonarium_boots', 'resonarium_chestplate', 'resonarium_helmet',
      'resonarium_hoe', 'resonarium_leggings', 'resonarium_pickaxe', 'resonarium_shovel',
      'resonarium_sword', 'resonarium_upgrade_smithing_template', 'resonarium_plate', 'reinforced_echo_shard',
      'warden_axe', 'warden_boots', 'warden_chestplate', 'warden_helmet',
      'warden_hoe', 'warden_leggings', 'warden_pickaxe', 'warden_shovel',
      'warden_sword', 'warden_upgrade_smithing_template', 'sonorous_staff', 'soul_elytra'
    ],
    // Mowzie's Mobs (mowziesmobs) — 4종
    'mowziesmobs': [
      'blowgun', 'dart', 'naga_fang_dagger', 'spear'
    ],
    // Royal Variations (royalvariations) — 10종
    'royalvariations': [
      'royal_arrow', 'royal_bow', 'royal_bomb', 'royal_knight_boots',
      'royal_knight_cuirass', 'royal_knight_helmet', 'royal_knight_leggings', 'royal_upgrade_smithing_template',
      'spectral_gauntlet', 'spiritual_crown'
    ],
    // Bosses'Rise (Block Factory's Bosses) (block_factorys_bosses) — 5종
    'block_factorys_bosses': [
      'dragon_bones_boots', 'dragon_bones_chestplate', 'dragon_bones_leggings', 'kraken_trident',
      'undying_tentacle'
    ],
    // Luminous: Beasts (luminous_beasts) — 15종
    'luminous_beasts': [
      'antitoxin_smithing_augment', 'avalanche_smithing_augment', 'eternal_smithing_augment', 'flash_smithing_augment',
      'hex_smithing_augment', 'infect_smithing_augment', 'molten_smithing_augment', 'rampage_smithing_augment',
      'recovery_smithing_augment', 'rooted_smithing_augment', 'sneaky_smithing_augment', 'spectral_smithing_augment',
      'torrent_smithing_augment', 'toxic_smithing_augment', 'legendary_scrap'
    ],
    // Luminous: Halloween (luminous_halloween) — 2종
    'luminous_halloween': [
      'pumpkin_helmet_helmet', 'pumpkin_sword'
    ],
    // Creatures and Beasts: Continued (cnb) — 3종
    'cnb': [
      'cinder_sword', 'flower_crown', 'glowing_flower_crown'
    ]
  }

  var ITEMS = []
  for (var mod in BLOCKED) {
    var list = BLOCKED[mod]
    for (var i = 0; i < list.length; i++) ITEMS.push(mod + ':' + list[i])
  }

  try {
    RecipeViewerEvents.removeEntries('item', event => {
      var ok = 0
      var fail = []
      for (var i = 0; i < ITEMS.length; i++) {
        try {
          event.remove(ITEMS[i])
          ok++
        } catch (e) {
          fail.push(ITEMS[i] + ': ' + e)
        }
      }
      console.info(TAG + 'JEI 숨김 요청 ' + ok + '/' + ITEMS.length + '종' +
        (fail.length > 0 ? ' / 실패 ' + fail.length + '건: ' + fail.join(' | ') : ''))
    })
  } catch (eReg) {
    console.error(TAG + 'RecipeViewerEvents.removeEntries 등록 실패: ' + eReg)
  }
})()
