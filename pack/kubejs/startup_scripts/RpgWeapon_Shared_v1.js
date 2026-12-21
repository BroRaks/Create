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
  var VERSION = 2
  var DIM = 'kubejs:rrpg'
  var MSG_NO_JOB = '§e직업을 먼저 선택해 주세요'
  var MSG_WRONG_PREFIX = '§c이 무기는 '
  var MSG_WRONG_SUFFIX = ' 전용입니다'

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
  // 직업 + 아이템 → 허용이면 null, 막아야 하면 { allowed:false, reason, itemId, need, needLabel, message }
  function check(jobId, itemId) {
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
  function restrictionOfPlayer(p) {
    if (!p) return null
    var job = jobOfPlayer(p)
    var hands = []
    try { hands.push(p.mainHandItem) } catch (e0) {}
    try { hands.push(p.offHandItem) } catch (e1) {}
    for (var i = 0; i < hands.length; i++) {
      var id = stackId(hands[i])
      if (!id) continue
      var r = check(job, id)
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
    jobOfItem: jobOfItem,
    isSharedSword: isSharedSword,
    isJobWeapon: isJobWeapon,
    labelOf: labelOf,
    messageFor: messageFor,
    check: check,
    stackId: stackId,
    jobOfPlayer: jobOfPlayer,
    restrictionOfPlayer: restrictionOfPlayer,
    counts: counts,
    allJobWeaponIds: allJobWeaponIds
  }
})()
