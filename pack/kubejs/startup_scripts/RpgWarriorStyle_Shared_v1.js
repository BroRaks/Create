// kubejs/startup_scripts/RpgWarriorStyle_Shared_v1.js
// 🛡️ RRPG 전사 무기 자세(검방 / 대검) 자동 판별 — 단일 출처 (v1 · 2026-12-22)
//
//   필요(런타임 조회): startup_scripts/RpgSkill_Shared_v1.js (global.RpgSkill)
//                      startup_scripts/RpgWeapon_Shared_v1.js (global.RpgWeapon)
//   쓰는 곳: server_scripts/RpgSkill_Server_v1.js · RpgSkillTier_Server_v1.js · RpgCombatHud_Server_v1.js
//            client_scripts/RpgHud_Client_v1.js · SkillTab_Client_v1.js · Codex_Client_v1.js
//            startup_scripts/SkillTab_Shared_v1.js
//
// ── 자세 판별 규칙 ────────────────────────────────────────────────
//   · 대검(greatsword) : 주손에 양손 대검·대형 무기를 들었을 때.
//                        (greatsword · claymore · katana · halberd · glaive · warhammer ·
//                         battleaxe · scythe · spear · zweiender · anchor 등 대형/양손 무기 ID,
//                         또는 Better Combat weapon_attributes 의 two_handed: true 무기)
//   · 검방(shield)     : 그 밖의 전사 무기(한손 검·도검류 + 왼손 방패, 기본 바닐라 검 6종 포함).
//                        주손이 대검이 아니면 기본 검방이다 — 방패를 안 들어도 검방 트리로 동작한다.
//   · 무기를 바꾸면 별도 저장·재접속 없이 이 판별 결과가 즉시 바뀐다.
//
// ── 스킬 id ───────────────────────────────────────────────────────
//   · 전사 스킬 5슬롯(shield_rush · whirl_slash · earth_shatter · iron_roar · lava_cleave)은
//     검방 트리 id 를 기존 id 그대로 쓰고, 대검 트리 id 는 뒤에 '_greatsword' 를 붙인다.
//       검방: shield_rush / whirl_slash / earth_shatter / iron_roar / lava_cleave
//       대검: shield_rush_greatsword / whirl_slash_greatsword / earth_shatter_greatsword /
//             iron_roar_greatsword / lava_cleave_greatsword
//     예전 저장 파일(raks_skill_keys.json v1)의 접미사 없는 id 도 그대로 살아 있고,
//     현재 자세에 맞는 변형으로 자동 해석된다.
//   · 다른 직업(도적·궁수·법사·도사)에는 전사 자세 개념이 없다 — 항상 그대로다.
//
//   ※ startup 파일이라 바꾸면 게임을 "재시작"해야 적용됩니다.
//   Rhino 규칙: var 만 · 화살표 함수/템플릿 금지 · 블록 안 function 선언 금지.
global.RpgWarriorStyle = (function () {
  var VERSION = 1
  var STYLE_SHIELD = 'shield'
  var STYLE_GREATSWORD = 'greatsword'
  var STYLES = [STYLE_SHIELD, STYLE_GREATSWORD]
  var LABELS = { shield: '검방', greatsword: '대검' }
  var TREE_IDS = { shield: 'warrior_shield', greatsword: 'warrior_greatsword' }
  var BASE_IDS = ['shield_rush', 'whirl_slash', 'earth_shatter', 'iron_roar', 'lava_cleave']
  var GREATSWORD_SUFFIX = '_greatsword'

  // 폴백 방패 목록 — 아이템 id 경로에 'shield' 가 들어가면 방패로 본다(minecraft:shield + 모드 방패).
  //   실제 판별은 스택 id 만으로 충분하다(서버·클라 공통, 클래스 로딩 실패에 안전).
  var SHIELD_IDS = [
    'minecraft:shield',
    'block_factorys_bosses:enhanced_shield', 'block_factorys_bosses:dragon_guard_shield',
    'legendary_monsters:dinosaur_bone_shield', 'legendary_monsters:frostbitten_shield',
    'legendary_monsters:shulker_shield', 'legendary_monsters:spiky_shield',
    'netherman:azazel_shield'
  ]
  var SHIELD_MAP = {}
  for (var shi = 0; shi < SHIELD_IDS.length; shi++) SHIELD_MAP[SHIELD_IDS[shi]] = 1

  // 대검(양손 대형 무기) — Better Combat weapon_attributes 의 two_handed: true 확인 + 대형/양손 무기 ID.
  //   (RpgWeapon.JOB_WEAPONS.warrior 중 대형·양손 계열. 바닐라 기본 검 6종·kubejs:warrior_sword 는 한손 검방)
  var GREATSWORD_IDS = [
    // Better Combat weapon_attributes two_handed: true
    'aquamirae:terrible_blade', 'aquamirae:terrible_cleaver',
    'block_factorys_bosses:knight_sword', 'block_factorys_bosses:large_sword',
    'born_in_chaos_v1:darkwarblade', 'born_in_chaos_v1:nightmare_scythe',
    'legendary_monsters:soul_great_sword', 'legendary_monsters:monstrous_anchor',
    'legendary_monsters:golden_halbert', 'legendary_monsters:mossy_hammer',
    'legendary_monsters:withered_scythe',
    // 대형/양손 무기 ID (weapon_attributes 파일이 없는 모드 무기는 이름·계열로 확정)
    'block_factorys_bosses:anchor',
    'born_in_chaos_v1:great_reaper_axe',
    'bosses_of_mass_destruction:earthdive_spear',
    'legendary_monsters:shattered_greatsword', 'legendary_monsters:reinforced_monstrous_anchor',
    'legendary_monsters:sharp_battle_axe', 'legendary_monsters:ender_hammer',
    'legendary_monsters:spiky_spear',
    'mowziesmobs:spear', 'mowziesmobs:wrought_axe',
    'netherman:azazel_scythe', 'netherman:azazel_spear',
    'cnb:cactem_spear',
    'cataclysm:ancient_spear', 'cataclysm:astrape', 'cataclysm:brontes', 'cataclysm:ceraunus',
    'cataclysm:coral_bardiche', 'cataclysm:coral_spear', 'cataclysm:final_fractal',
    'cataclysm:meat_shredder', 'cataclysm:soul_render',
    'cataclysm:the_annihilator', 'cataclysm:the_immolator', 'cataclysm:the_incinerator',
    'cataclysm:wrath_of_the_desert', 'cataclysm:zweiender'
  ]
  var GREATSWORD_MAP = {}
  for (var gsi = 0; gsi < GREATSWORD_IDS.length; gsi++) GREATSWORD_MAP[GREATSWORD_IDS[gsi]] = 1

  // 아이템 id 경로에 들어가면 대검으로 보는 낱말 — 모드가 새 무기를 추가해도 계열로 판별한다.
  //   (hammer·axe·trident·mace 단독은 한손 무기가 많아 넣지 않는다 — 위 목록에서만 대검으로 본다)
  var GREATSWORD_KEYWORDS = [
    'greatsword', 'great_sword', 'claymore', 'katana', 'zweiender', 'halberd', 'halbert',
    'glaive', 'warhammer', 'battleaxe', 'battle_axe', 'double_axe', 'heavy_axe', 'greataxe',
    'great_axe', 'scythe', 'spear', 'bardiche', 'anchor'
  ]

  function normItemId(v) {
    if (v === undefined || v === null) return ''
    var s = String(v).trim()
    if (s === 'minecraft:air' || s === 'air') return ''
    return s
  }
  function pathOf(itemId) {
    var id = normItemId(itemId).toLowerCase()
    var c = id.indexOf(':')
    return c >= 0 ? id.substring(c + 1) : id
  }
  function stackIdOf(st) {
    if (!st) return ''
    var W = (typeof global !== 'undefined' && global) ? global.RpgWeapon : null
    if (W && typeof W.stackId === 'function') {
      try {
        var id = String(W.stackId(st) || '')
        if (id) return normItemId(id)
      } catch (e0) {}
    }
    try { if (typeof st.isEmpty === 'function' && st.isEmpty()) return '' } catch (e1) {}
    var raw = ''
    try { if (st.id !== undefined && st.id !== null) raw = String(st.id) } catch (e2) { raw = '' }
    if (!raw) {
      try { if (typeof st.getId === 'function') raw = String(st.getId()) } catch (e3) { raw = '' }
    }
    if (!raw) {
      try { if (typeof st.getItem === 'function') raw = String(st.getItem()) } catch (e4) { raw = '' }
    }
    return normItemId(raw)
  }
  function isShieldItem(itemId) {
    var id = normItemId(itemId)
    if (!id) return false
    if (SHIELD_MAP[id]) return true
    return pathOf(id).indexOf('shield') >= 0
  }
  function isGreatswordItem(itemId) {
    var id = normItemId(itemId)
    if (!id) return false
    if (GREATSWORD_MAP[id]) return true
    var p = pathOf(id)
    if (!p) return false
    for (var i = 0; i < GREATSWORD_KEYWORDS.length; i++) {
      if (p.indexOf(GREATSWORD_KEYWORDS[i]) >= 0) return true
    }
    return false
  }
  // 주손·왼손 아이템 id → 'greatsword' | 'shield'
  //   대검: 주손에 양손 대형 무기(방패를 못 들어도 대검 트리)
  //   검방: 그 밖의 전사 무기 + 한손 검 + 방패 (방패 없이 기본 검만 들어도 검방 기본)
  function styleOfHands(mainId, offId) {
    if (isGreatswordItem(mainId)) return STYLE_GREATSWORD
    return STYLE_SHIELD
  }
  function handIdsOfPlayer(p) {
    var main = ''
    var off = ''
    if (!p) return { main: '', off: '' }
    try { main = stackIdOf(p.mainHandItem) } catch (e0) { main = '' }
    if (!main) {
      try { if (typeof p.getMainHandItem === 'function') main = stackIdOf(p.getMainHandItem()) } catch (e1) { main = '' }
    }
    try { off = stackIdOf(p.offHandItem) } catch (e2) { off = '' }
    if (!off) {
      try { if (typeof p.getOffhandItem === 'function') off = stackIdOf(p.getOffhandItem()) } catch (e3) { off = '' }
      if (!off) {
        try { if (typeof p.getOffHandItem === 'function') off = stackIdOf(p.getOffHandItem()) } catch (e4) { off = '' }
      }
    }
    return { main: main, off: off }
  }
  function styleOfPlayer(p) {
    var ids = handIdsOfPlayer(p)
    return styleOfHands(ids.main, ids.off)
  }
  function isGreatswordPlayer(p) { return styleOfPlayer(p) === STYLE_GREATSWORD }
  function hasShieldPlayer(p) {
    var ids = handIdsOfPlayer(p)
    return isShieldItem(ids.off) || isShieldItem(ids.main)
  }

  function baseIdOf(id) {
    var s = String(id === undefined || id === null ? '' : id)
    if (!s) return ''
    if (s.length > GREATSWORD_SUFFIX.length && s.substring(s.length - GREATSWORD_SUFFIX.length) === GREATSWORD_SUFFIX) {
      return s.substring(0, s.length - GREATSWORD_SUFFIX.length)
    }
    return s
  }
  function styleOfId(id) {
    var s = String(id === undefined || id === null ? '' : id)
    if (s.length > GREATSWORD_SUFFIX.length && s.substring(s.length - GREATSWORD_SUFFIX.length) === GREATSWORD_SUFFIX) return STYLE_GREATSWORD
    return STYLE_SHIELD
  }
  function isWarriorSkillId(id) {
    var b = baseIdOf(id)
    if (!b) return false
    for (var i = 0; i < BASE_IDS.length; i++) {
      if (BASE_IDS[i] === b) return true
    }
    return false
  }
  function idFor(baseId, style) {
    var b = baseIdOf(baseId)
    if (!b) return ''
    return (String(style || '') === STYLE_GREATSWORD) ? (b + GREATSWORD_SUFFIX) : b
  }
  function labelOf(style) {
    var s = String(style || STYLE_SHIELD)
    return LABELS[s] || LABELS[STYLE_SHIELD]
  }
  function treeIdOfStyle(style) {
    return (String(style || '') === STYLE_GREATSWORD) ? TREE_IDS.greatsword : TREE_IDS.shield
  }
  function styleOfTreeId(treeId) {
    var t = String(treeId === undefined || treeId === null ? '' : treeId)
    if (t === TREE_IDS.greatsword) return STYLE_GREATSWORD
    return STYLE_SHIELD
  }
  function treeIdOfJob(jobId, style) {
    var j = String(jobId === undefined || jobId === null ? '' : jobId)
    return (j === 'warrior') ? treeIdOfStyle(style) : 'default'
  }
  function isWarriorTreeId(treeId) {
    var t = String(treeId === undefined || treeId === null ? '' : treeId)
    return t === TREE_IDS.shield || t === TREE_IDS.greatsword
  }

  // 현재 자세에 맞는 전사 스킬 정의를 돌려준다 — 다른 직업 스킬이면 그대로.
  function resolveSkillForPlayer(p, skillOrId) {
    var S = (typeof global !== 'undefined' && global) ? global.RpgSkill : null
    if (!S || typeof S.byId !== 'function') return null
    var skill = null
    if (skillOrId && typeof skillOrId === 'object') skill = skillOrId
    else skill = S.byId(String(skillOrId === undefined || skillOrId === null ? '' : skillOrId))
    if (!skill) return null
    if (String(skill.job || '') !== 'warrior' || !isWarriorSkillId(skill.id)) return skill
    var style = styleOfPlayer(p)
    var b = skill.baseId ? String(skill.baseId) : baseIdOf(skill.id)
    var wantId = idFor(b, style)
    var target = S.byId(wantId)
    return target || skill
  }
  function resolveSkillIdForPlayer(p, skillId) {
    var sk = resolveSkillForPlayer(p, skillId)
    return sk ? String(sk.id) : String(skillId === undefined || skillId === null ? '' : skillId)
  }
  function skillsOfStyle(style) {
    var S = (typeof global !== 'undefined' && global) ? global.RpgSkill : null
    if (!S) return []
    if (typeof S.forJobStyle === 'function') {
      try { return S.forJobStyle('warrior', style || STYLE_SHIELD) || [] } catch (e0) {}
    }
    if (typeof S.forJob === 'function') {
      try { return S.forJob('warrior', style || STYLE_SHIELD) || [] } catch (e1) {}
    }
    return []
  }
  function note() {
    return '검방(한손 검+방패 탱킹·보호) / 대검(양손 대검 파쇄·광전사)'
  }

  return {
    VERSION: VERSION,
    STYLE_SHIELD: STYLE_SHIELD,
    STYLE_GREATSWORD: STYLE_GREATSWORD,
    STYLES: STYLES,
    LABELS: LABELS,
    TREE_IDS: TREE_IDS,
    BASE_IDS: BASE_IDS,
    GREATSWORD_SUFFIX: GREATSWORD_SUFFIX,
    SHIELD_IDS: SHIELD_IDS,
    GREATSWORD_IDS: GREATSWORD_IDS,
    GREATSWORD_KEYWORDS: GREATSWORD_KEYWORDS,
    normItemId: normItemId,
    stackIdOf: stackIdOf,
    isShieldItem: isShieldItem,
    isGreatswordItem: isGreatswordItem,
    styleOfHands: styleOfHands,
    handIdsOfPlayer: handIdsOfPlayer,
    styleOfPlayer: styleOfPlayer,
    isGreatswordPlayer: isGreatswordPlayer,
    hasShieldPlayer: hasShieldPlayer,
    baseIdOf: baseIdOf,
    styleOfId: styleOfId,
    isWarriorSkillId: isWarriorSkillId,
    idFor: idFor,
    labelOf: labelOf,
    treeIdOfStyle: treeIdOfStyle,
    styleOfTreeId: styleOfTreeId,
    treeIdOfJob: treeIdOfJob,
    isWarriorTreeId: isWarriorTreeId,
    resolveSkillForPlayer: resolveSkillForPlayer,
    resolveSkillIdForPlayer: resolveSkillIdForPlayer,
    skillsOfStyle: skillsOfStyle,
    note: note
  }
})()
