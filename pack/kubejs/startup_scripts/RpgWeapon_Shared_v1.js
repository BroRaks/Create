// kubejs/startup_scripts/RpgWeapon_Shared_v1.js
// ⚔️ RRPG 직업별 무기 제한 — 공용 무기 · 직업 전용 무기 분류표 (2026-12-21)
//
// ── 규칙 ─────────────────────────────────────────────────────────
//   · 직업별 무기 제한은 RRPG 차원(kubejs:rrpg) 안에서만 작동한다.
//     생활 월드(minecraft:overworld)와 그 밖의 차원에서는 누구나 모든 무기를 쓴다.
//   · 기본 바닐라 검 6종(나무·돌·철·금·다이아·네더라이트)은 공용 무기다.
//     생활 월드뿐 아니라 RRPG 안에서도 직업과 무관하게 누구나 착용·공격할 수 있다.
//   · 직업 전용 무기는 RRPG 안에서 그 직업만 쓸 수 있다. 다른 직업이 들고 공격·우클릭·
//     스킬을 쓰면 막고 "이 무기는 [직업] 전용입니다", 직업이 없으면
//     "직업을 먼저 선택해 주세요" 를 액션바로 보여 준다(차단은 RpgWeapon_Server_v1.js).
//   · 무기가 아닌 것(곡괭이·도끼·삽·괭이·음식·포션·방패·활용 도구 등)과 목록에 없는
//     아이템은 막지 않는다(공용). 아이템을 강제로 버리게 하지 않는다.
//   · 고티어 무기는 RRPG 안에서 최소 RPG 레벨(reqLevel)이 있어야 쓸 수 있다.
//     직업이 맞아도 플레이어 레벨(raks_rpg_level)이 reqLevel 미만이면 막고 액션바로
//     "이 무기는 Lv.XX 이상 사용 가능해요 (현재 Lv.YY)" 를 보여 준다.
//     기본 RPG 무기(Lv.1) · 비무기는 레벨 제한이 없다.
//     생활 월드와 RRPG 밖 차원에서는 레벨 제한도 적용하지 않는다.
//   · 바닐라 장비 레벨 제한(2026-12-22 추가): 기본 바닐라 검 6종·활·석궁·삼지창·철퇴·바닐라 방어구는
//     RpgGearStats_Shared_v1.js 의 VANILLA_WEAPON_REQ_LEVEL / VANILLA_ARMOR_REQ_LEVEL 이 단일 표다.
//     이 파일의 reqLevelOf 도 그 표(RpgGearStats.vanillaWeaponReqLevelOf)를 먼저 읽는다.
//     공용 기본 검(직업 무기가 아님)은 RpgGearStats_Server 가 막고, 직업 전용 바닐라 무기
//     (활·석궁·삼지창·철퇴)는 이 파일의 check 가 같은 표 값으로 막는다.
//     아래 MOD_REQ_LEVEL 의 바닐라 항목은 그 표와 같은 값(활 1·석궁 5·삼지창 12·철퇴 10)을
//     RpgGearStats 없이 도는 단위 검사용으로 맞춰 둔 것이다.
//
// ── 직업 전용 무기 (RRPG 전용 제한) ──────────────────────────────
//   전사  검·대검·전투 도끼·창·둔기·건틀릿 같은 근접 전투 무기 (+ kubejs:warrior_sword)
//   도적  단검류 (+ kubejs:rogue_dagger · 커스텀 RPG 단검 12종 = 도적 무기 20종)
//   궁수  활·석궁·발사류 (+ 바닐라 활·석궁·궁수 표식 활 · 커스텀 RPG 활 8종 = 궁수 무기 20종)
//   법사  지팡이·완드류 (+ kubejs:mage_staff · 커스텀 RPG 지팡이·마도서 10종 = 법사 무기 20종)
//   도사  부적류 (+ kubejs:shaman_talisman · 커스텀 RPG 부적검·주술봉·부채 19종 = 도사 무기 20종)
//
//   ※ startup 파일이라 바꾸면 게임을 "재시작"해야 적용됩니다.
//   Rhino 규칙: var 만 · 화살표 함수/템플릿 금지.
global.RpgWeapon = (function () {
  var VERSION = 3
  var DIM = 'kubejs:rrpg'
  var MSG_NO_JOB = '§e직업을 먼저 선택해 주세요'
  var MSG_WRONG_PREFIX = '§c이 무기는 '
  var MSG_WRONG_SUFFIX = ' 전용입니다'
  var MSG_LEVEL_PREFIX = '§c이 무기는 Lv.'
  var MSG_LEVEL_MID = ' 이상 사용 가능해요 (현재 Lv.'
  var MSG_LEVEL_SUFFIX = ')'
  var MAX_RPG_LEVEL = 100
  var K_LEVEL = 'raks_rpg_level'

  // ── 공용 무기 — 기본 바닐라 검 6종 (전 차원·전 직업 공용) ──────────
  var SHARED_SWORDS = [
    'minecraft:wooden_sword',
    'minecraft:stone_sword',
    'minecraft:iron_sword',
    'minecraft:golden_sword',
    'minecraft:diamond_sword',
    'minecraft:netherite_sword'
  ]
  var SHARED = {}
  for (var si = 0; si < SHARED_SWORDS.length; si++) SHARED[SHARED_SWORDS[si]] = 1

  // ── 직업별 전용 무기 ─────────────────────────────────────────────
  var JOB_WEAPONS = {
    warrior: [
      // 우리 팩 커스텀
      'kubejs:warrior_sword',
      // 균사체 포자 군주 보상 — 전설 도끼창 (RpgBossSpore_Shared_v1.js)
      'kubejs:mycelia_halberd',
      // 바닐라 — 기본 검 6종을 뺀 전투 무기
      'minecraft:mace', 'minecraft:trident',
      // Aquamirae
      'aquamirae:remnant_saber', 'aquamirae:shatterblade', 'aquamirae:terrible_blade',
      'aquamirae:terrible_cleaver', 'aquamirae:terrible_chakram', 'aquamirae:tempest_trident',
      // Bosses'Rise (block_factorys_bosses)
      'block_factorys_bosses:knight_sword', 'block_factorys_bosses:large_sword',
      'block_factorys_bosses:warrior_sword', 'block_factorys_bosses:pirate_saber',
      'block_factorys_bosses:anchor', 'block_factorys_bosses:kraken_trident',
      // Born in Chaos
      'born_in_chaos_v1:carrot_sword', 'born_in_chaos_v1:darkwarblade', 'born_in_chaos_v1:frostbitten_blade',
      'born_in_chaos_v1:great_reaper_axe', 'born_in_chaos_v1:nightmare_scythe', 'born_in_chaos_v1:nut_hammer',
      'born_in_chaos_v1:sharpened_dark_metal_sword', 'born_in_chaos_v1:shell_mace',
      'born_in_chaos_v1:skullbreaker_hammer', 'born_in_chaos_v1:soul_cutlass', 'born_in_chaos_v1:spider_bite_sword',
      'born_in_chaos_v1:spiritual_sword', 'born_in_chaos_v1:sweet_axe', 'born_in_chaos_v1:sweet_sword',
      'born_in_chaos_v1:trident_hayfork', 'born_in_chaos_v1:wood_splitter_axe', 'born_in_chaos_v1:stop_hammer',
      // Bosses of Mass Destruction
      'bosses_of_mass_destruction:earthdive_spear',
      // L'Ender's Cataclysm
      'cataclysm:ancient_spear', 'cataclysm:astrape', 'cataclysm:black_steel_axe', 'cataclysm:black_steel_sword',
      'cataclysm:brontes', 'cataclysm:ceraunus', 'cataclysm:coral_bardiche', 'cataclysm:coral_spear',
      'cataclysm:final_fractal', 'cataclysm:gauntlet_of_bulwark', 'cataclysm:gauntlet_of_guard',
      'cataclysm:gauntlet_of_maelstrom', 'cataclysm:khopesh', 'cataclysm:meat_shredder', 'cataclysm:soul_render',
      'cataclysm:the_annihilator', 'cataclysm:the_immolator', 'cataclysm:the_incinerator',
      'cataclysm:wrath_of_the_desert', 'cataclysm:zweiender', 'cataclysm:tidal_claws',
      // Creatures and Beasts: Continued
      'cnb:cinder_sword', 'cnb:cactem_spear',
      // Deeper and Darker
      'deeperdarker:resonarium_sword', 'deeperdarker:warden_sword', 'deeperdarker:resonarium_axe', 'deeperdarker:warden_axe',
      // Legendary Monsters
      'legendary_monsters:bronzite_sword', 'legendary_monsters:bronzite_axe', 'legendary_monsters:enderitium_sword',
      'legendary_monsters:enderitium_axe', 'legendary_monsters:knights_sword', 'legendary_monsters:void_sword',
      'legendary_monsters:soul_great_sword', 'legendary_monsters:shattered_greatsword', 'legendary_monsters:chorus_blade',
      'legendary_monsters:somber_key_blade', 'legendary_monsters:axe_of_lightning', 'legendary_monsters:sharp_battle_axe',
      'legendary_monsters:monstrous_anchor', 'legendary_monsters:reinforced_monstrous_anchor',
      'legendary_monsters:dinosaur_bone_club', 'legendary_monsters:golden_halbert', 'legendary_monsters:mossy_hammer',
      'legendary_monsters:ender_hammer', 'legendary_monsters:spiky_spear', 'legendary_monsters:withered_scythe',
      // Luminous: Halloween
      'luminous_halloween:pumpkin_sword',
      // Mowzie's Mobs
      'mowziesmobs:spear', 'mowziesmobs:wrought_axe',
      // Cult of Azazel (netherman)
      'netherman:azazel_scythe', 'netherman:azazel_spear',
      // Royal Variations
      'royalvariations:spectral_gauntlet'
    ],
    rogue: [
      'kubejs:rogue_dagger',
      // 커스텀 RPG 무기 — RpgCustomWeapons_Shared_v1.js (도적 신규 12종)
      'kubejs:breeze_dagger', 'kubejs:dawn_dagger', 'kubejs:frost_dagger',
      'kubejs:gale_twin_dagger', 'kubejs:ember_dagger', 'kubejs:tide_dagger',
      'kubejs:bloom_dagger', 'kubejs:thunder_dagger', 'kubejs:moonlit_dagger',
      'kubejs:abyss_dagger', 'kubejs:kagura_dagger', 'kubejs:celestial_dagger',
      'aquamirae:dagger_of_greed', 'aquamirae:terrible_fang',
      'block_factorys_bosses:dagger',
      'born_in_chaos_v1:dark_ritual_dagger', 'born_in_chaos_v1:intoxicating_dagger',
      'cataclysm:athame',
      'mowziesmobs:naga_fang_dagger'
    ],
    archer: [
      // 궁수 전용 활(raks_job=archer 표식)도 바닐라 활이라 이 ID로 함께 잡힌다
      'minecraft:bow', 'minecraft:crossbow',
      'cataclysm:cursed_bow', 'cataclysm:laser_gatling',
      'cataclysm:void_assault_shoulder_weapon', 'cataclysm:wither_assault_shoulder_weapon',
      'royalvariations:royal_bow',
      'mowziesmobs:blowgun',
      'legendary_monsters:chorus_cannon', 'legendary_monsters:sand_cannon',
      'block_factorys_bosses:kraken_cannon_item',
      'born_in_chaos_v1:pumpkinhandgun',
      // 커스텀 RPG 무기 — RpgCustomWeapons_Shared_v1.js (궁수 신규 8종)
      'kubejs:breeze_bow', 'kubejs:forest_bow', 'kubejs:tide_bow',
      'kubejs:ember_bow', 'kubejs:thunder_bow', 'kubejs:frost_bow',
      'kubejs:windcaller_bow', 'kubejs:amos_bow'
    ],
    mage: [
      'kubejs:mage_staff',
      'born_in_chaos_v1:bonescaller_staff', 'born_in_chaos_v1:pumpkinstaffa',
      'born_in_chaos_v1:staff_of_magic_arrows', 'born_in_chaos_v1:staffof_blindness',
      'deeperdarker:sonorous_staff',
      'legendary_monsters:wand_of_clouds',
      'mowziesmobs:sculptor_staff', 'mowziesmobs:sunblock_staff',
      'royalvariations:royal_staff',
      // 커스텀 RPG 무기 — RpgCustomWeapons_Shared_v1.js (법사 신규 10종)
      'kubejs:breeze_staff', 'kubejs:ember_staff', 'kubejs:frost_staff',
      'kubejs:tide_staff', 'kubejs:bloom_staff', 'kubejs:thunder_staff',
      'kubejs:geo_staff', 'kubejs:abyss_staff', 'kubejs:skyward_atlas',
      'kubejs:kagura_staff'
    ],
    shaman: [
      'kubejs:shaman_talisman',
      // 커스텀 RPG 무기 — RpgCustomWeapons_Shared_v1.js (도사 신규 19종)
      'kubejs:cheongpung_talisman', 'kubejs:jinyeon_talisman', 'kubejs:moon_bell',
      'kubejs:reed_fan', 'kubejs:eumyang_talisman', 'kubejs:hwayeom_talisman',
      'kubejs:pungnyeong_fan', 'kubejs:suho_beads', 'kubejs:cheongryong_rod',
      'kubejs:baekho_talisman', 'kubejs:juhak_rod', 'kubejs:hyeonmu_talisman',
      'kubejs:taegeuk_sword', 'kubejs:byeokryeok_fan', 'kubejs:cheonji_talisman',
      'kubejs:cheonpung_gohei', 'kubejs:yeouiju_staff', 'kubejs:banya_beads',
      'kubejs:seonnyeo_fan'
    ]
  }

  // RpgCustomWeapons_Shared_v1.js 가 정의한 커스텀 RPG 무기 전부를 각 직업 목록에 반영한다
  // (목록과 표가 어긋나도 startup 로드 순서상 이 파일이 나중이라 여기서 빠짐없이 채워진다)
  var CW = (typeof global !== 'undefined' && global) ? global.RpgCustomWeapons : null
  if (CW && CW.WEAPONS) {
    for (var cwi = 0; cwi < CW.WEAPONS.length; cwi++) {
      var cww = CW.WEAPONS[cwi]
      var cwl = JOB_WEAPONS[cww.job]
      if (cwl && cwl.indexOf(cww.id) < 0) cwl.push(cww.id)
    }
  }

  var JOB_LABEL = { warrior: '전사', rogue: '도적', archer: '궁수', mage: '법사', shaman: '도사' }

  // ── RPG 레벨 제한 (고티어 무기) — 최소 사용 레벨 reqLevel (2026-12-21) ──
  //   · RRPG 차원(kubejs:rrpg) 안에서만 적용된다. 생활 월드에서는 레벨과 무관하게 자유.
  //   · 이 표에 없는 무기(기본 RPG 무기 Lv.1 · 비무기)는 제한 없음(Lv.1+).
  //     공용 기본 검 6종은 직업 판정이 없어 check() 가 통과시키고, 레벨 제한은
  //     RpgGearStats_Server_v1.js 가 같은 값을 보고 막는다.
  //   · 성장 동선: 초원 Lv.1~4 → 숲 Lv.5~9 → 어두운 숲 Lv.10~14 → 늪지 Lv.15~20.
  //   · 커스텀 RPG 무기 49종은 등급별: 일반(common) Lv.1 · 고급(uncommon) Lv.5 ·
  //     희귀(rare) Lv.10 · 전설(epic) Lv.15  (RpgCustomWeapons_Shared_v1.js 의 rarity).
  //   · 모드 무기는 강함·보스 비중별: 잡급 Lv.5 · 중급 Lv.10 · 상급 Lv.15 ·
  //     보스 Lv.20 · 최상위 보스 Lv.25~30.
  var RARITY_LEVEL = { common: 1, uncommon: 5, rare: 10, epic: 15 }
  var MOD_REQ_LEVEL = {
    // ── 균사체 포자 군주 보상 (전설 등급 = Lv.15) ──
    'kubejs:mycelia_halberd': 15,
    // ── 바닐라 (공용 기본 검 6종 제외) — RpgGearStats_Shared 의 VANILLA_WEAPON_REQ_LEVEL 과 같은 값 ──
    'minecraft:mace': 10, 'minecraft:trident': 12, 'minecraft:crossbow': 5,
    // ── Aquamirae ──
    'aquamirae:dagger_of_greed': 10, 'aquamirae:remnant_saber': 10,
    'aquamirae:shatterblade': 15, 'aquamirae:terrible_blade': 15, 'aquamirae:terrible_cleaver': 15,
    'aquamirae:terrible_chakram': 15, 'aquamirae:terrible_fang': 15,
    'aquamirae:tempest_trident': 20,
    // ── Bosses'Rise (block_factorys_bosses) ──
    'block_factorys_bosses:dagger': 10, 'block_factorys_bosses:knight_sword': 10,
    'block_factorys_bosses:large_sword': 10, 'block_factorys_bosses:pirate_saber': 10,
    'block_factorys_bosses:warrior_sword': 10,
    'block_factorys_bosses:anchor': 15, 'block_factorys_bosses:kraken_trident': 15,
    'block_factorys_bosses:kraken_cannon_item': 15,
    // ── Born in Chaos — 잡급 Lv.5 ──
    'born_in_chaos_v1:carrot_sword': 5, 'born_in_chaos_v1:intoxicating_dagger': 5,
    'born_in_chaos_v1:nut_hammer': 5, 'born_in_chaos_v1:pumpkinstaffa': 5,
    'born_in_chaos_v1:shell_mace': 5, 'born_in_chaos_v1:spider_bite_sword': 5,
    'born_in_chaos_v1:sweet_axe': 5, 'born_in_chaos_v1:sweet_sword': 5,
    'born_in_chaos_v1:trident_hayfork': 5, 'born_in_chaos_v1:wood_splitter_axe': 5,
    // ── Born in Chaos — 중급 Lv.10 ──
    'born_in_chaos_v1:bonescaller_staff': 10, 'born_in_chaos_v1:dark_ritual_dagger': 10,
    'born_in_chaos_v1:frostbitten_blade': 10, 'born_in_chaos_v1:pumpkinhandgun': 10,
    'born_in_chaos_v1:sharpened_dark_metal_sword': 10,
    'born_in_chaos_v1:staff_of_magic_arrows': 10, 'born_in_chaos_v1:staffof_blindness': 10,
    'born_in_chaos_v1:stop_hammer': 10,
    // ── Born in Chaos — 상급 Lv.15 ──
    'born_in_chaos_v1:darkwarblade': 15, 'born_in_chaos_v1:great_reaper_axe': 15,
    'born_in_chaos_v1:nightmare_scythe': 15, 'born_in_chaos_v1:skullbreaker_hammer': 15,
    'born_in_chaos_v1:soul_cutlass': 15, 'born_in_chaos_v1:spiritual_sword': 15,
    // ── Bosses of Mass Destruction ──
    'bosses_of_mass_destruction:earthdive_spear': 25,
    // ── L'Ender's Cataclysm ──
    'cataclysm:khopesh': 5,
    'cataclysm:black_steel_axe': 10, 'cataclysm:black_steel_sword': 10,
    'cataclysm:coral_bardiche': 10, 'cataclysm:coral_spear': 10, 'cataclysm:meat_shredder': 10,
    'cataclysm:ancient_spear': 15, 'cataclysm:athame': 15, 'cataclysm:cursed_bow': 15,
    'cataclysm:gauntlet_of_guard': 15, 'cataclysm:tidal_claws': 15,
    'cataclysm:gauntlet_of_bulwark': 20, 'cataclysm:soul_render': 20,
    'cataclysm:the_annihilator': 20, 'cataclysm:the_immolator': 20, 'cataclysm:the_incinerator': 20,
    'cataclysm:wrath_of_the_desert': 20, 'cataclysm:zweiender': 20,
    'cataclysm:brontes': 25, 'cataclysm:ceraunus': 25, 'cataclysm:gauntlet_of_maelstrom': 25,
    'cataclysm:laser_gatling': 25,
    'cataclysm:astrape': 30, 'cataclysm:final_fractal': 30,
    'cataclysm:void_assault_shoulder_weapon': 30, 'cataclysm:wither_assault_shoulder_weapon': 30,
    // ── Creatures and Beasts: Continued ──
    'cnb:cactem_spear': 10, 'cnb:cinder_sword': 10,
    // ── Deeper and Darker ──
    'deeperdarker:resonarium_axe': 15, 'deeperdarker:resonarium_sword': 15,
    'deeperdarker:sonorous_staff': 15,
    'deeperdarker:warden_axe': 20, 'deeperdarker:warden_sword': 20,
    // ── Legendary Monsters — 상급 Lv.15 ──
    'legendary_monsters:bronzite_axe': 15, 'legendary_monsters:bronzite_sword': 15,
    'legendary_monsters:dinosaur_bone_club': 15, 'legendary_monsters:golden_halbert': 15,
    'legendary_monsters:knights_sword': 15, 'legendary_monsters:mossy_hammer': 15,
    'legendary_monsters:sand_cannon': 15, 'legendary_monsters:sharp_battle_axe': 15,
    'legendary_monsters:spiky_spear': 15,
    // ── Legendary Monsters — 보스 Lv.20 ──
    'legendary_monsters:chorus_blade': 20, 'legendary_monsters:chorus_cannon': 20,
    'legendary_monsters:enderitium_axe': 20, 'legendary_monsters:enderitium_sword': 20,
    'legendary_monsters:monstrous_anchor': 20, 'legendary_monsters:wand_of_clouds': 20,
    // ── Legendary Monsters — 최상위 Lv.25~30 ──
    'legendary_monsters:axe_of_lightning': 25, 'legendary_monsters:ender_hammer': 25,
    'legendary_monsters:reinforced_monstrous_anchor': 25, 'legendary_monsters:shattered_greatsword': 25,
    'legendary_monsters:somber_key_blade': 25, 'legendary_monsters:soul_great_sword': 25,
    'legendary_monsters:void_sword': 25,
    'legendary_monsters:withered_scythe': 30,
    // ── Luminous: Halloween ──
    'luminous_halloween:pumpkin_sword': 5,
    // ── Mowzie's Mobs ──
    'mowziesmobs:blowgun': 10, 'mowziesmobs:naga_fang_dagger': 10, 'mowziesmobs:sculptor_staff': 10,
    'mowziesmobs:spear': 15, 'mowziesmobs:sunblock_staff': 15, 'mowziesmobs:wrought_axe': 15,
    // ── Cult of Azazel (netherman) ──
    'netherman:azazel_spear': 20, 'netherman:azazel_scythe': 25,
    // ── Royal Variations ──
    'royalvariations:royal_bow': 10, 'royalvariations:royal_staff': 10,
    'royalvariations:spectral_gauntlet': 10
  }
  // 아이템ID → 필요 레벨 (모드 무기 표 + 커스텀 RPG 무기 등급표)
  var REQ_LEVEL = {}
  var rqKey
  for (rqKey in MOD_REQ_LEVEL) {
    if (MOD_REQ_LEVEL.hasOwnProperty(rqKey)) REQ_LEVEL[rqKey] = MOD_REQ_LEVEL[rqKey]
  }
  var rqCW = (typeof global !== 'undefined' && global) ? global.RpgCustomWeapons : null
  if (rqCW && rqCW.WEAPONS) {
    for (var rqCi = 0; rqCi < rqCW.WEAPONS.length; rqCi++) {
      var rqW = rqCW.WEAPONS[rqCi]
      if (!rqW || !rqW.id) continue
      if (REQ_LEVEL[rqW.id] !== undefined) continue
      var rqRarLv = RARITY_LEVEL[rqW.rarity]
      REQ_LEVEL[rqW.id] = (rqRarLv === undefined) ? 1 : rqRarLv
    }
  }

  // 아이템ID → 직업ID 색인 (공용 기본 검은 여기 넣지 않는다)
  var INDEX = {}
  var JOB_IDS = ['warrior', 'rogue', 'archer', 'mage', 'shaman']
  var ji, wi
  for (ji = 0; ji < JOB_IDS.length; ji++) {
    var jid = JOB_IDS[ji]
    var list = JOB_WEAPONS[jid]
    for (wi = 0; wi < list.length; wi++) INDEX[list[wi]] = jid
  }

  function normId(itemId) {
    if (itemId === undefined || itemId === null) return ''
    return String(itemId).trim()
  }
  function jobOfItem(itemId) {
    var id = normId(itemId)
    if (!id) return ''
    return INDEX[id] || ''
  }
  function isSharedSword(itemId) {
    return !!SHARED[normId(itemId)]
  }
  function isJobWeapon(itemId) {
    return !!jobOfItem(itemId)
  }
  function labelOf(jobId) {
    var s = String(jobId || '')
    var J = (typeof global !== 'undefined' && global) ? global.RpgJob : null
    if (J && typeof J.jobById === 'function') {
      try {
        var job = J.jobById(s)
        if (job && job.label) return String(job.label)
      } catch (e1) {}
    }
    return JOB_LABEL[s] || ''
  }
  function messageFor(needJobId) {
    if (!needJobId) return MSG_NO_JOB
    return MSG_WRONG_PREFIX + labelOf(needJobId) + MSG_WRONG_SUFFIX
  }
  function levelMessage(reqLevel, level) {
    return MSG_LEVEL_PREFIX + String(reqLevel) + MSG_LEVEL_MID + String(level) + MSG_LEVEL_SUFFIX
  }
  function normLevel(lv) {
    var n = Number(lv)
    if (!isFinite(n) || n < 1) n = 1
    if (n > MAX_RPG_LEVEL) n = MAX_RPG_LEVEL
    return Math.floor(n)
  }
  // 플레이어 RPG 레벨 (raks_rpg_level · 없거나 0이면 Lv.1) — RpgLevel_Server_v1.js 와 같은 키
  function levelOfPlayer(p) {
    if (!p) return 1
    var lv = 1
    try { lv = Number(p.persistentData.getInt(K_LEVEL)) } catch (e0) { lv = 1 }
    return normLevel(lv)
  }
  // 무기 필요 레벨 — 바닐라 장비는 RpgGearStats 공용 표를 먼저 읽는다(단일 표).
  // 표에 없으면 1(제한 없음). 공용 기본 검 6종도 이 파일 범위(직업 전용 무기)에서는 1.
  function reqLevelOf(itemId) {
    var id = normId(itemId)
    if (!id) return 1
    try {
      var G = (typeof global !== 'undefined' && global) ? global.RpgGearStats : null
      if (G && typeof G.vanillaWeaponReqLevelOf === 'function') {
        var gv = Number(G.vanillaWeaponReqLevelOf(id))
        if (gv > 0) return normLevel(gv)
      }
    } catch (eG) {}
    var n = REQ_LEVEL[id]
    if (n === undefined) return 1
    return normLevel(n)
  }
  // 직업 + 아이템 + 레벨 → 허용이면 null, 막아야 하면 { allowed:false, reason, itemId, need, needLabel, message }
  //   level 을 주지 않으면 Lv.1 로 본다(가장 엄격). 서버는 플레이어 레벨을 넘긴다.
  function check(jobId, itemId, level) {
    var id = normId(itemId)
    var need = jobOfItem(id)
    if (!need) return null                      // 공용 기본 검 · 비무기 · 분류 밖 아이템
    var j = String(jobId || '')
    if (!j) {
      return { allowed: false, reason: 'nojob', itemId: id, need: need, needLabel: labelOf(need), message: MSG_NO_JOB }
    }
    if (j !== need) {
      return { allowed: false, reason: 'wrongjob', itemId: id, need: need, needLabel: labelOf(need), message: messageFor(need) }
    }
    var req = reqLevelOf(id)
    if (req > 1) {
      var lv = normLevel(level)
      if (lv < req) {
        return {
          allowed: false, reason: 'lowlevel', itemId: id, need: need, needLabel: labelOf(need),
          reqLevel: req, level: lv, message: levelMessage(req, lv)
        }
      }
    }
    return null
  }

  // ── 서버 편의 — 플레이어 손(주손 → 왼손) 판정 ────────────────────
  function stackId(st) {
    if (!st) return ''
    try { if (typeof st.isEmpty === 'function' && st.isEmpty()) return '' } catch (e0) {}
    var id = ''
    try { id = String(st.id === undefined || st.id === null ? '' : st.id) } catch (e1) { id = '' }
    if (!id) { try { id = String(st.getId()) } catch (e2) { id = '' } }
    if (id === 'minecraft:air' || id === 'air') return ''
    return id
  }
  function jobOfPlayer(p) {
    if (!p) return ''
    var s = ''
    try { s = String(p.persistentData.getString('raks_job') || '') } catch (e0) {}
    if (!s) return ''
    var J = (typeof global !== 'undefined' && global) ? global.RpgJob : null
    if (J && typeof J.jobById === 'function') {
      try { return J.jobById(s) ? s : '' } catch (e1) {}
    }
    return JOB_LABEL[s] ? s : ''
  }
  // 플레이어가 손에 든 무기 중 막아야 하는 것 — 주손 먼저, 없으면 왼손. 없으면 null.
  // (차원 판정은 하지 않는다 — 호출하는 서버 스크립트가 kubejs:rrpg 일 때만 부른다)
  // 직업 불일치(nojob/wrongjob) → 레벨 부족(lowlevel) 순서로 막는다.
  // 손 단위 판정 — 실제로 쓴 손만 검사한다(왼손 제한 무기가 주손 공격·음식을 막지 않게).
  function restrictionOfStack(p, st, hand) {
    if (!p) return null
    var id = stackId(st)
    if (!id) return null
    var r = check(jobOfPlayer(p), id, levelOfPlayer(p))
    if (r) r.hand = hand || 'main'
    return r
  }
  function restrictionOfHand(p, hand) {
    if (!p) return null
    var st = null
    try { st = hand === 'off' ? p.offHandItem : p.mainHandItem } catch (e0) {}
    return restrictionOfStack(p, st, hand === 'off' ? 'off' : 'main')
  }
  // 일반 도구(직업 무기 표에 없는 곡괭이·도끼·삽·괭이) — RRPG 전투 피해 제한용.
  function isToolId(itemId) {
    var id = normId(itemId).toLowerCase()
    if (!id || jobOfItem(id)) return false
    var path = id.indexOf(':') >= 0 ? id.substring(id.indexOf(':') + 1) : id
    return path.indexOf('pickaxe') >= 0 || path.indexOf('shovel') >= 0 ||
      path.indexOf('hoe') >= 0 || path === 'axe' || path.substring(path.length - 4) === '_axe'
  }
  function restrictionOfPlayer(p) {
    if (!p) return null
    var job = jobOfPlayer(p)
    var lv = levelOfPlayer(p)
    var hands = []
    try { hands.push(p.mainHandItem) } catch (e0) {}
    try { hands.push(p.offHandItem) } catch (e1) {}
    for (var i = 0; i < hands.length; i++) {
      var id = stackId(hands[i])
      if (!id) continue
      var r = check(job, id, lv)
      if (r) {
        r.hand = i === 0 ? 'main' : 'off'
        return r
      }
    }
    return null
  }

  function counts() {
    var out = {}
    for (var i = 0; i < JOB_IDS.length; i++) out[JOB_IDS[i]] = JOB_WEAPONS[JOB_IDS[i]].length
    out.shared = SHARED_SWORDS.length
    return out
  }
  function allJobWeaponIds() {
    var out = []
    for (var i = 0; i < JOB_IDS.length; i++) {
      var l = JOB_WEAPONS[JOB_IDS[i]]
      for (var k = 0; k < l.length; k++) out.push(l[k])
    }
    return out
  }

  return {
    VERSION: VERSION,
    DIM: DIM,
    MSG_NO_JOB: MSG_NO_JOB,
    SHARED_SWORDS: SHARED_SWORDS,
    JOB_IDS: JOB_IDS,
    JOB_WEAPONS: JOB_WEAPONS,
    JOB_LABEL: JOB_LABEL,
    RARITY_LEVEL: RARITY_LEVEL,
    REQ_LEVEL: REQ_LEVEL,
    MAX_RPG_LEVEL: MAX_RPG_LEVEL,
    jobOfItem: jobOfItem,
    isSharedSword: isSharedSword,
    isJobWeapon: isJobWeapon,
    labelOf: labelOf,
    messageFor: messageFor,
    levelMessage: levelMessage,
    reqLevelOf: reqLevelOf,
    levelOfPlayer: levelOfPlayer,
    check: check,
    stackId: stackId,
    jobOfPlayer: jobOfPlayer,
    restrictionOfPlayer: restrictionOfPlayer,
    restrictionOfStack: restrictionOfStack,
    restrictionOfHand: restrictionOfHand,
    isToolId: isToolId,
    counts: counts,
    allJobWeaponIds: allJobWeaponIds
  }
})()
