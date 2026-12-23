// kubejs/startup_scripts/RpgRogueStyle_Shared_v1.js
// 🗡️ RRPG 도적 무기 자세(단도 / 쌍도) 자동 판별 — 단일 출처 (v1 · 2026-12-22)
//
//   필요(런타임 조회): startup_scripts/RpgSkill_Shared_v1.js (global.RpgSkill)
//                      startup_scripts/RpgWeapon_Shared_v1.js (global.RpgWeapon)
//   쓰는 곳: server_scripts/RpgSkill_Server_v1.js · RpgSkillTier_Server_v1.js · RpgCombatHud_Server_v1.js
//            client_scripts/RpgHud_Client_v1.js · SkillTab_Client_v1.js · Codex_Client_v1.js
//            startup_scripts/SkillTab_Shared_v1.js
//
// ── 자세 판별 규칙 ────────────────────────────────────────────────
//   · 쌍도(dual)   : 주손 '그리고' 왼손에 모두 도적 단검을 들었을 때.
//                    (kubejs:rogue_dagger · 커스텀 단검 12종 · RpgWeapon 도적 무기 목록 전체)
//   · 단도(single) : 주손에만 도적 단검을 들었을 때 (왼손은 비어 있거나 다른 아이템·방패·검 등).
//   · 무기를 바꾸면 별도 저장·재접속 없이 이 판별 결과가 즉시 바뀐다.
//
// ── 스킬 id ───────────────────────────────────────────────────────
//   · 도적 스킬 5슬롯(backstab · shadow_step · venom_flurry · smoke_veil · abyss_exec)은
//     단도 트리 id 를 기존 id 그대로 쓰고, 쌍도 트리 id 는 뒤에 '_dual' 을 붙인다.
//       단도: backstab / shadow_step / venom_flurry / smoke_veil / abyss_exec
//       쌍도: backstab_dual / shadow_step_dual / venom_flurry_dual / smoke_veil_dual / abyss_exec_dual
//     예전 저장 파일(raks_skill_keys.json v1)의 접미사 없는 id 도 그대로 살아 있고,
//     현재 자세에 맞는 변형으로 자동 해석된다.
//   · 다른 직업(전사·궁수·법사·도사)에는 자세 개념이 없다 — 항상 그대로다.
//
//   ※ startup 파일이라 바꾸면 게임을 "재시작"해야 적용됩니다.
//   Rhino 규칙: var 만 · 화살표 함수/템플릿 금지 · 블록 안 function 선언 금지.
global.RpgRogueStyle = (function () {
  var VERSION = 1
  var STYLE_SINGLE = 'single'
  var STYLE_DUAL = 'dual'
  var STYLES = [STYLE_SINGLE, STYLE_DUAL]
  var LABELS = { single: '단도', dual: '쌍도' }
  // 전직 이름 — 암살자(단도) / 쌍검사(쌍도)
  var ADV_LABELS = { single: '암살자', dual: '쌍검사' }
  var TREE_IDS = { single: 'rogue_single', dual: 'rogue_dual' }
  var BASE_IDS = ['backstab', 'shadow_step', 'venom_flurry', 'smoke_veil', 'abyss_exec']
  var DUAL_SUFFIX = '_dual'

  // 폴백 단검 목록 — RpgWeapon 이 로드되기 전이거나 테스트 환경일 때만 쓴다.
  // (실제 판별은 RpgWeapon.jobOfItem(id) === 'rogue' 로 모드 단검까지 모두 포함한다)
  var CUSTOM_DAGGERS = [
    'kubejs:rogue_dagger',
    'kubejs:breeze_dagger', 'kubejs:dawn_dagger', 'kubejs:frost_dagger',
    'kubejs:gale_twin_dagger', 'kubejs:ember_dagger', 'kubejs:tide_dagger',
    'kubejs:bloom_dagger', 'kubejs:thunder_dagger', 'kubejs:moonlit_dagger',
    'kubejs:abyss_dagger', 'kubejs:kagura_dagger', 'kubejs:celestial_dagger'
  ]
  var DAGGER_MAP = {}
  for (var di = 0; di < CUSTOM_DAGGERS.length; di++) DAGGER_MAP[CUSTOM_DAGGERS[di]] = 1

  function normItemId(v) {
    if (v === undefined || v === null) return ''
    var s = String(v).trim()
    if (s === 'minecraft:air' || s === 'air') return ''
    return s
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
  function isDagger(itemId) {
    var id = normItemId(itemId)
    if (!id) return false
    var W = (typeof global !== 'undefined' && global) ? global.RpgWeapon : null
    if (W && typeof W.jobOfItem === 'function') {
      try { if (W.jobOfItem(id) === 'rogue') return true } catch (e0) {}
    }
    return !!DAGGER_MAP[id]
  }
  function isDualWeapon(mainId, offId) {
    return isDagger(mainId) && isDagger(offId)
  }
  // 주손·왼손 아이템 id → 'dual' | 'single'
  //   단도: 주손만 도적 단검(왼손이 비었거나 다른 아이템이어도 단도)
  function styleOfHands(mainId, offId) {
    return isDualWeapon(mainId, offId) ? STYLE_DUAL : STYLE_SINGLE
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
  // 고른 전직(암살자 single / 쌍검사 dual)이 있으면 무기와 무관하게 그 전직의 자세를 쓴다 (전직 8종 · 2026-12-24)
  function advStyleOf(p) {
    var J = (typeof global !== 'undefined' && global) ? global.RpgJob : null
    if (J && typeof J.chosenStyleOf === 'function') {
      try {
        var s = String(J.chosenStyleOf(p, 'rogue') || '')
        if (s === STYLE_SINGLE || s === STYLE_DUAL) return s
      } catch (e0) {}
    }
    return ''
  }
  function styleOfPlayer(p) {
    var adv = advStyleOf(p)
    if (adv) return adv
    var ids = handIdsOfPlayer(p)
    return styleOfHands(ids.main, ids.off)
  }
  function isDualPlayer(p) { return styleOfPlayer(p) === STYLE_DUAL }

  function baseIdOf(id) {
    var s = String(id === undefined || id === null ? '' : id)
    if (!s) return ''
    if (s.length > DUAL_SUFFIX.length && s.substring(s.length - DUAL_SUFFIX.length) === DUAL_SUFFIX) {
      return s.substring(0, s.length - DUAL_SUFFIX.length)
    }
    return s
  }
  function styleOfId(id) {
    var s = String(id === undefined || id === null ? '' : id)
    if (s.length > DUAL_SUFFIX.length && s.substring(s.length - DUAL_SUFFIX.length) === DUAL_SUFFIX) return STYLE_DUAL
    return STYLE_SINGLE
  }
  function isRogueSkillId(id) {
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
    return (String(style || '') === STYLE_DUAL) ? (b + DUAL_SUFFIX) : b
  }
  function labelOf(style) {
    var s = String(style || STYLE_SINGLE)
    return LABELS[s] || LABELS[STYLE_SINGLE]
  }
  function treeIdOfStyle(style) {
    return (String(style || '') === STYLE_DUAL) ? TREE_IDS.dual : TREE_IDS.single
  }
  function styleOfTreeId(treeId) {
    var t = String(treeId === undefined || treeId === null ? '' : treeId)
    if (t === TREE_IDS.dual) return STYLE_DUAL
    return STYLE_SINGLE
  }
  function treeIdOfJob(jobId, style) {
    var j = String(jobId === undefined || jobId === null ? '' : jobId)
    return (j === 'rogue') ? treeIdOfStyle(style) : 'default'
  }
  function isRogueTreeId(treeId) {
    var t = String(treeId === undefined || treeId === null ? '' : treeId)
    return t === TREE_IDS.single || t === TREE_IDS.dual
  }

  // 현재 자세에 맞는 도적 스킬 정의를 돌려준다 — 다른 직업 스킬이면 그대로.
  function resolveSkillForPlayer(p, skillOrId) {
    var S = (typeof global !== 'undefined' && global) ? global.RpgSkill : null
    if (!S || typeof S.byId !== 'function') return null
    var skill = null
    if (skillOrId && typeof skillOrId === 'object') skill = skillOrId
    else skill = S.byId(String(skillOrId === undefined || skillOrId === null ? '' : skillOrId))
    if (!skill) return null
    if (String(skill.job || '') !== 'rogue' || !isRogueSkillId(skill.id)) return skill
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
      try { return S.forJobStyle('rogue', style || STYLE_SINGLE) || [] } catch (e0) {}
    }
    if (typeof S.forJob === 'function') {
      try { return S.forJob('rogue', style || STYLE_SINGLE) || [] } catch (e1) {}
    }
    return []
  }
  function note() {
    return '단도(한손 암살) / 쌍도(양손 연타·교차)'
  }

  return {
    VERSION: VERSION,
    STYLE_SINGLE: STYLE_SINGLE,
    STYLE_DUAL: STYLE_DUAL,
    STYLES: STYLES,
    LABELS: LABELS,
    ADV_LABELS: ADV_LABELS,
    advStyleOf: advStyleOf,
    advLabelOf: function (style) { var s = String(style || STYLE_SINGLE); return ADV_LABELS[s] || ADV_LABELS[STYLE_SINGLE] },
    TREE_IDS: TREE_IDS,
    BASE_IDS: BASE_IDS,
    DUAL_SUFFIX: DUAL_SUFFIX,
    CUSTOM_DAGGERS: CUSTOM_DAGGERS,
    normItemId: normItemId,
    stackIdOf: stackIdOf,
    isDagger: isDagger,
    isDualWeapon: isDualWeapon,
    styleOfHands: styleOfHands,
    handIdsOfPlayer: handIdsOfPlayer,
    styleOfPlayer: styleOfPlayer,
    isDualPlayer: isDualPlayer,
    baseIdOf: baseIdOf,
    styleOfId: styleOfId,
    isRogueSkillId: isRogueSkillId,
    idFor: idFor,
    labelOf: labelOf,
    treeIdOfStyle: treeIdOfStyle,
    styleOfTreeId: styleOfTreeId,
    treeIdOfJob: treeIdOfJob,
    isRogueTreeId: isRogueTreeId,
    resolveSkillForPlayer: resolveSkillForPlayer,
    resolveSkillIdForPlayer: resolveSkillIdForPlayer,
    skillsOfStyle: skillsOfStyle,
    note: note
  }
})()
