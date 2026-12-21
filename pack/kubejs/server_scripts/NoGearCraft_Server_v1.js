// kubejs/server_scripts/NoGearCraft_Server_v1.js
// ⛔ 2026-12-20 추가 RPG 모드(19종+CNB)의 무기·갑옷·도구·장비 업그레이드 제작 차단
//
// 대상: 2026-12-20 추가분 중 제작 레시피가 있는 무기·갑옷·전투 장비(모드 12종 · 아이템 211종)
//   · 모드 jar(data/<ns>/recipe/**)를 전수 스캔해 결과물이 무기·도구·방어구·방패·화살/탄약·글러브·
//     스미싱 템플릿·장비 전용 재료(또는 장비 업그레이드)인 레시피만 추렸다.
//   · 몬스터·구조물·음식·장식 블록·일반 재료(다른 블록/아이템과 공유하는 주괴 등)·소환 아이템·
//     악세서리(반지·벨트·렌즈·나침반 등)·도구 아님 아이템은 건드리지 않는다.
//   · Create·바닐라·기존 건축/편의/음식/가구/보관 모드 레시피는 대상이 아니다.
//   · 스미싱 템플릿·전용 재료를 함께 막으므로, 남아 있는 장비 승계 레시피(예: enderitium → 네더라이트)도
//     재료가 되는 장비를 만들 수 없어 실질적으로 사용할 수 없다.
//
// 동작
//   · ServerEvents.recipes 에서 결과물(output) 기준으로 event.remove({ output: id }) — 레시피 종류를 가리지 않는다
//     (제작대·스미싱·채굴/융합(cataclysm:weapon_fusion) 등 포함).
//   · 지운 뒤 event.forEachRecipe({ output: id }) 로 남은 레시피를 다시 확인한다(누락 시 id 로 한 번 더 제거).
//   · 무엇이 걸렸는지 서버 로그(kubejs server.log)에 [NoGearCraft] 로 남긴다.
//   · JEI(레시피 뷰어) 숨김은 client_scripts/NoGearCraft_Client_v1.js 의 같은 목록이 담당한다.
(() => {
  // Rhino 주의: 최상위 이름 없음(IIFE) · ServerEvents 콜백·Java 콜백 안은 var 만.
  var TAG = '[NoGearCraft] '

  // 모드별 차단 아이템 — 각 값은 네임스페이스를 뺀 아이템 경로다.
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

  // 전체 목록을 "ns:path" 로 펼치고 모드별 개수를 센다
  var ITEMS = []
  var NS = []
  var COUNTS = []
  for (var mod in BLOCKED) {
    var list = BLOCKED[mod]
    NS.push(mod)
    COUNTS.push(list.length)
    for (var i = 0; i < list.length; i++) ITEMS.push(mod + ':' + list[i])
  }

  function recipeIdOf(r) {
    var id = ''
    try { id = String(r.getId()) } catch (e) { id = '' }
    if (!id) {
      try { id = String(r.id) } catch (e2) { id = '' }
    }
    return id || '(id없음)'
  }

  ServerEvents.recipes(event => {
    var failed = []
    var asked = 0

    // 1) 결과물 기준 제거 — 모든 레시피 종류에 적용된다
    for (var i = 0; i < ITEMS.length; i++) {
      try {
        event.remove({ output: ITEMS[i] })
        asked++
      } catch (e) {
        failed.push(ITEMS[i] + ': ' + e)
      }
    }

    // 2) 남은 레시피 재확인 (fail-open 방지) — 걸린 레시피 id 를 모은다
    function collectRemaining() {
      var out = []
      for (var k = 0; k < ITEMS.length; k++) {
        var target = ITEMS[k]
        try {
          event.forEachRecipe({ output: target }, function (r) {
            out.push(recipeIdOf(r) + ' → ' + target)
          })
        } catch (eScan) {
          console.warn(TAG + '레시피 목록을 읽지 못했습니다 (' + target + '): ' + eScan)
        }
      }
      return out
    }
    var remaining = collectRemaining()
    if (remaining.length > 0) {
      for (var m = 0; m < remaining.length; m++) {
        var rid = remaining[m].split(' → ')[0]
        if (!rid || rid === '(id없음)') continue
        try { event.remove({ id: rid }) } catch (eId) { failed.push(rid + ': ' + eId) }
      }
      var still = collectRemaining()
      if (still.length > 0) {
        console.error(TAG + '장비 제작 레시피가 아직 남아 있습니다 (차단 실패): ' + still.join(' | '))
      } else {
        console.info(TAG + '남아 있던 장비 레시피를 id 로 마저 막았습니다: ' + remaining.join(' | '))
      }
      remaining = still
    }

    // 3) 요약 로그 — 모드별 아이템 수 · 차단 확인 수
    var summary = []
    for (var n = 0; n < NS.length; n++) summary.push(NS[n] + ' ' + COUNTS[n])
    var blockedRuleCount = ITEMS.length - failed.length
    console.info(TAG + '장비 제작 차단 규칙 ' + blockedRuleCount + '/' + ITEMS.length + '종 준비 (' +
      summary.join(', ') + ')' +
      (failed.length > 0 ? ' / 제거 실패 ' + failed.length + '건: ' + failed.join(' | ') : '') +
      (remaining.length > 0 ? ' / 아직 남음 ' + remaining.length + '건' : ' / 남은 레시피 0건'))
  })
})()
