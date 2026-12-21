// kubejs/server_scripts/RpgDropBalance_Server_v1.js
// ⚖️ 순수 드랍 전용 모드 장비 — RRPG 피해 보정 가드 (추가 10 · 2026-12-22)
//   필요: startup_scripts/RpgWeapon_Shared_v1.js 는 쓰지 않음 (독립).
//
// ── 무엇을 하나 ──────────────────────────────────────────────────
//   · NoDropGear_Client_v1.js 와 같은 98종 목록(제작 레시피가 없는 RPG 모드 장비)을 둔다.
//   · RRPG 차원(kubejs:rrpg)에서 플레이어가 그 목록의 장비를 들고 적에게 피해를 줄 때,
//     최종 피해가 RPG 레벨에 맞는 상한을 넘으면 상한으로 자른다.
//         상한 = 9 + RPG레벨 × 1.0   (Lv.1 10.0 · Lv.5 14.0 · Lv.10 19.0 · Lv.15 24.0 · Lv.20 29.0 · Lv.100 100)
//       — 평타·치명타·스킬 직접 피해 모두 LivingDamageEvent$Pre(최종 피해, LOW 우선순위)에서 계산된
//         뒤라, 모드 장비의 높은 기본 피해와 배율 효과가 우리 RRPG 스케일(초원 몹 체력 24 안팎)을
//         한 방에 무너뜨리지 않는다.
//     기준: 일반 직업 무기·커스텀 RPG 무기(Lv.1~20)의 공격력·스킬(150~230%)은 이 상한 아래에 있어
//           평소 전투에는 걸리지 않는다. 생활 월드에서는 작동하지 않는다.
//   · 상한이 걸리면 2초에 한 번만 액션바로 안내: §7[균형] 순수 드랍 장비의 공격이 RRPG 기준(최대 N)에 맞게 보정됐어요.
//   · 목록은 NoDropGear_Client_v1.js 와 같은 내용·같은 순서(98종) — 고칠 때 두 파일을 함께 고친다.
//
//   Rhino 규칙: var 만 · 화살표 함수/템플릿 금지.
(function () {
  var TAG = '[균형보정]'
  var DIM = 'kubejs:rrpg'
  var K_LEVEL = 'raks_rpg_level'
  var CAP_BASE = 9
  var CAP_PER_LEVEL = 1.0
  var MSG_CD_MS = 2000

  // NoDropGear_Client_v1.js 와 같은 목록(98종).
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
  var DROP_SET = {}
  var mod
  for (mod in DROP_GEAR) {
    if (!DROP_GEAR.hasOwnProperty(mod)) continue
    var names = DROP_GEAR[mod]
    var q
    for (q = 0; q < names.length; q++) DROP_SET[mod + ':' + names[q]] = true
  }

  var WARNED = {}
  function warnOnce(key, err) {
    if (WARNED[key]) return
    WARNED[key] = true
    try { console.error(TAG + ' ' + key + ' 오류: ' + err) } catch (e) {}
  }
  function safe(label, fn) {
    try { return fn() } catch (e) { warnOnce(label, e); return null }
  }
  function loadClass(name) {
    try { return Java.loadClass(name) } catch (e) { return null }
  }
  var R = (typeof global !== 'undefined' && global) ? global.RpgLevel : null

  function levelDimId(level) {
    if (!level) return ''
    try {
      var d = level.dimension
      if (d) return String(typeof d === 'function' ? d().location() : d)
    } catch (e1) {}
    try { return String(level.dimension().location()) } catch (e2) {}
    return ''
  }
  function entityDimId(ent) {
    if (!ent) return ''
    var d = ''
    try { d = levelDimId(ent.level) } catch (e1) {}
    if (d) return d
    try { d = levelDimId(ent.getLevel()) } catch (e2) {}
    return d
  }
  function isPlayerLike(x) {
    if (!x || typeof x === 'boolean') return false
    try { if (x.player === true) return true } catch (e) {}
    try { if (x.inventory) return true } catch (e2) {}
    return false
  }
  function uuidStr(p) {
    if (!p) return ''
    var u = null
    try { u = p.getUUID() } catch (e1) { u = null }
    if (!u) { try { u = p.uuid } catch (e2) { u = null } }
    if (!u) return ''
    try {
      var t = String(u)
      return (t && t !== '[object Object]') ? t : ''
    } catch (e3) { return '' }
  }
  function stackId(st) {
    if (!st) return ''
    try { if (typeof st.isEmpty === 'function' && st.isEmpty()) return '' } catch (e0) {}
    try { return String(st.id) } catch (e1) {}
    try { return String(st.getId()) } catch (e2) {}
    return ''
  }
  function levelOf(p) {
    var lv = 1
    try { lv = Math.floor(Number(p.persistentData.getInt(K_LEVEL))) } catch (e0) {}
    if (!(lv >= 1)) lv = 1
    var maxLv = (R && R.MAX_LEVEL) ? R.MAX_LEVEL : 100
    if (lv > maxLv) lv = maxLv
    return lv
  }
  function capFor(lv) {
    var level = Math.max(1, Math.floor(Number(lv) || 1))
    var cap = CAP_BASE + CAP_PER_LEVEL * level
    if (cap > 100) cap = 100
    return Math.round(cap * 10) / 10
  }
  function heldDropGear(p) {
    var id = stackId(p.mainHandItem)
    if (id && DROP_SET[id]) return id
    return ''
  }
  function sourceAttacker(source) {
    if (!source) return null
    var a = null
    try { a = source.getEntity() } catch (e0) {}
    if (a && isPlayerLike(a)) return a
    try { a = source.getDirectEntity() } catch (e1) {}
    if (a && isPlayerLike(a)) return a
    try { a = source.player } catch (e2) {}
    if (a && isPlayerLike(a)) return a
    return null
  }
  function damageOfPre(event) {
    var v = NaN
    try { v = Number(event.getNewDamage()) } catch (e0) { v = NaN }
    if (isNaN(v)) { try { v = Number(event.getDamage()) } catch (e1) { v = NaN } }
    return isNaN(v) ? 0 : v
  }
  function setDamagePre(event, value) {
    try { if (typeof event.setNewDamage === 'function') { event.setNewDamage(Number(value)); return true } } catch (e0) {}
    try { if (typeof event.setDamage === 'function') { event.setDamage(Number(value)); return true } } catch (e1) {}
    try { event.damage = Number(value); return true } catch (e2) {}
    return false
  }

  var LAST_MSG = {}
  function notice(p, cap) {
    var uid = uuidStr(p) || 'p'
    var now = Date.now()
    if (LAST_MSG[uid] && now - LAST_MSG[uid] < MSG_CD_MS) return
    LAST_MSG[uid] = now
    try { p.displayClientMessage(Text.of('§7[균형] 순수 드랍 장비의 공격이 RRPG 기준(최대 ' + cap + ')에 맞게 보정됐어요.'), true) } catch (e) {}
  }

  function onDamagePre(event) {
    var target = null
    try { target = event.getEntity() } catch (e0) {}
    if (!target) return
    if (entityDimId(target) !== DIM) return
    var dmg = damageOfPre(event)
    if (!(dmg > 0)) return
    var source = null
    try { source = event.getSource() } catch (e1) {}
    var attacker = sourceAttacker(source)
    if (!attacker || attacker === target) return
    if (entityDimId(attacker) !== DIM) return
    var weaponId = heldDropGear(attacker)
    if (!weaponId) return
    var lv = levelOf(attacker)
    var cap = capFor(lv)
    if (dmg > cap) {
      setDamagePre(event, cap)
      notice(attacker, cap)
    }
  }

  try {
    if (typeof NativeEvents !== 'undefined' && NativeEvents && typeof NativeEvents.onEvent === 'function') {
      NativeEvents.onEvent('LOWEST', 'net.neoforged.neoforge.event.entity.living.LivingDamageEvent$Pre', function (event) {
        safe('pre', function () { onDamagePre(event) })
      })
    }
  } catch (eReg) { console.error(TAG + ' LivingDamageEvent$Pre 등록 실패: ' + eReg) }

  console.info(TAG + ' 로드 완료 — 순수 드랍 장비 ' + Object.keys(DROP_SET).length + '종 · RRPG 피해 상한 ' + CAP_BASE + '+Lv×' + CAP_PER_LEVEL + ' (Lv.1 ' + capFor(1) + ' ~ Lv.20 ' + capFor(20) + ')')
})()
