// kubejs/startup_scripts/RpgArcherStyle_Shared_v1.js
// 🏹 RRPG 궁수 활 자세(단궁 / 장궁) 자동 판별 — 단일 출처 (v1 · 2026-12-22)
//
//   필요(런타임 조회): startup_scripts/RpgSkill_Shared_v1.js (global.RpgSkill)
//                      startup_scripts/RpgBowSpeed_Shared_v1.js (global.RpgBowSpeed · 공속 표)
//                      startup_scripts/RpgWeapon_Shared_v1.js (global.RpgWeapon)
//   쓰는 곳: server_scripts/RpgSkill_Server_v1.js · RpgSkillTier_Server_v1.js · RpgCombatHud_Server_v1.js
//            client_scripts/RpgHud_Client_v1.js · SkillTab_Client_v1.js · Codex_Client_v1.js
//            startup_scripts/SkillTab_Shared_v1.js
//
// ── 자세 판별 규칙 (주손에 든 활의 ID 하나로 결정 · 무기 교체 즉시 전환) ──
//   · 단궁(shortbow) : 속사 단궁 계열 — kubejs:lv10_archer_bow(숲의 사냥꾼 단궁) · kubejs:lv20_archer_bow(마녀사냥꾼 단궁)
//                      (2026-12-24 구형 2D 단궁 4종 삭제 → 2027-01-01 Lv.10·20 신규 단궁 2종으로 복구)
//                      전직 레인저(shortbow)는 chosenStyleOf 로 이 자세를 쓴다.
//   · 장궁(longbow)  : 장궁·표준 계열 — kubejs:archer_bow(궁수 기본 활) · minecraft:bow ·
//                      kubejs:lv15_archer_bow · kubejs:lv25_archer_bow · kubejs:lv30_archer_bow
//                      및 표 밖의 다른 모든 활(BowItem 을 상속한 모드 활 포함, 기본값 = 장궁)
//   · 공속 표(RpgBowSpeed_Shared_v1.js)와 같은 ID 를 쓴다 — 스킬 탭·HUD 표시는 이 파일의 판별을 따른다.
//
// ── 스킬 id ───────────────────────────────────────────────────────
//   · 궁수 스킬 5슬롯(pierce_shot · multi_shot · gale_rain · vine_snare · star_meteor)은
//     단궁 트리 id 를 기존 id 그대로 쓰고, 장궁 트리 id 는 뒤에 '_longbow' 를 붙인다.
//       단궁: pierce_shot / multi_shot / gale_rain / vine_snare / star_meteor
//       장궁: pierce_shot_longbow / multi_shot_longbow / gale_rain_longbow / vine_snare_longbow / star_meteor_longbow
//     예전 저장 파일(raks_skill_keys.json v1)의 접미사 없는 id 도 그대로 살아 있고,
//     현재 자세에 맞는 변형으로 자동 해석된다.
//   · 다른 직업(전사·도적·법사·도사)에는 궁수 자세 개념이 없다 — 항상 그대로다.
//
//   ※ startup 파일이라 바꾸면 게임을 "재시작"해야 적용됩니다.
//   Rhino 규칙: var 만 · 화살표 함수/템플릿 금지 · 블록 안 function 선언 금지.
global.RpgArcherStyle = (function () {
  var VERSION = 1
  var STYLE_SHORT = 'shortbow'
  var STYLE_LONG = 'longbow'
  var STYLES = [STYLE_SHORT, STYLE_LONG]
  var LABELS = { shortbow: '단궁', longbow: '장궁' }
  // 전직 이름 — 레인저(단궁) / 저격수(장궁)
  var ADV_LABELS = { shortbow: '레인저', longbow: '저격수' }
  var TREE_IDS = { shortbow: 'archer_shortbow', longbow: 'archer_longbow' }
  var BASE_IDS = ['pierce_shot', 'multi_shot', 'gale_rain', 'vine_snare', 'star_meteor']
  var LONG_SUFFIX = '_longbow'

  // 속사 단궁 — 2027-01-01 Lv.10·Lv.20 신규 단궁 2종 (RpgBowSpeed 표의 단궁과 같은 ID)
  var SHORTBOW_IDS = {
    'kubejs:lv10_archer_bow': 1,
    'kubejs:lv20_archer_bow': 1
  }
  // 장궁·표준 계열 — 나머지 활(표 밖 모드 활 포함)도 기본 장궁이다.
  var LONGBOW_IDS = {
    // 2026-12-24 궁수 기본 활 — 3D 궁수 활 · 표준 500ms
    'kubejs:archer_bow': 1,
    'minecraft:bow': 1,
    // 2027-01-01 Lv.15·Lv.25·Lv.30 신규 장궁 3종
    'kubejs:lv15_archer_bow': 1,
    'kubejs:lv25_archer_bow': 1,
    'kubejs:lv30_archer_bow': 1
  }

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
  // 활 ID → 'shortbow' | 'longbow' (표 밖 활·빈 손은 기본 장궁)
  function styleOfItemId(itemId) {
    var id = normItemId(itemId)
    if (SHORTBOW_IDS[id]) return STYLE_SHORT
    return STYLE_LONG
  }
  function isShortbowId(itemId) { return !!SHORTBOW_IDS[normItemId(itemId)] }
  function isLongbowId(itemId) { return !!LONGBOW_IDS[normItemId(itemId)] }
  function isListedBow(itemId) {
    var id = normItemId(itemId)
    return !!(SHORTBOW_IDS[id] || LONGBOW_IDS[id])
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
    }
    return { main: main, off: off }
  }
  // 고른 전직(레인저 shortbow / 저격수 longbow)이 있으면 활과 무관하게 그 전직의 자세를 쓴다 (전직 8종 · 2026-12-24)
  function advStyleOf(p) {
    var J = (typeof global !== 'undefined' && global) ? global.RpgJob : null
    if (J && typeof J.chosenStyleOf === 'function') {
      try {
        var s = String(J.chosenStyleOf(p, 'archer') || '')
        if (s === STYLE_SHORT || s === STYLE_LONG) return s
      } catch (e0) {}
    }
    return ''
  }
  function styleOfPlayer(p) {
    var adv = advStyleOf(p)
    if (adv) return adv
    var ids = handIdsOfPlayer(p)
    return styleOfItemId(ids.main)
  }
  function isShortbowPlayer(p) { return styleOfPlayer(p) === STYLE_SHORT }
  function isLongbowPlayer(p) { return styleOfPlayer(p) === STYLE_LONG }

  // 공속 표(RpgBowSpeed_Shared_v1.js) 연동 — 스킬 탭·HUD 에서 활 종류와 함께 보여 준다.
  function bowEntryOf(itemId) {
    var BS = (typeof global !== 'undefined' && global) ? global.RpgBowSpeed : null
    if (!BS || typeof BS.entryOf !== 'function') return null
    try { return BS.entryOf(normItemId(itemId)) } catch (e0) {}
    return null
  }
  function baseMsOf(itemId) {
    var BS = (typeof global !== 'undefined' && global) ? global.RpgBowSpeed : null
    if (!BS || typeof BS.baseMsOf !== 'function') return 500
    try { var v = Number(BS.baseMsOf(normItemId(itemId))); if (v > 0) return v } catch (e1) {}
    return 500
  }
  function speedTextOf(itemId) {
    var BS = (typeof global !== 'undefined' && global) ? global.RpgBowSpeed : null
    if (!BS || typeof BS.speedTextOf !== 'function') return ''
    try { return String(BS.speedTextOf(normItemId(itemId)) || '') } catch (e2) {}
    return ''
  }
  // 활 종류 한 줄 — \"서풍의 활 · 단궁 · 초당 2.50발\" (모르면 빈 문자열)
  function weaponSummaryOf(itemId) {
    var e = bowEntryOf(itemId)
    if (!e) return ''
    var t = String(e.name || '')
    if (!t) return ''
    var sp = speedTextOf(itemId)
    return sp ? (t + ' · ' + (isShortbowId(itemId) ? '단궁' : '장궁') + ' · ' + sp) : t
  }

  function baseIdOf(id) {
    var s = String(id === undefined || id === null ? '' : id)
    if (!s) return ''
    if (s.length > LONG_SUFFIX.length && s.substring(s.length - LONG_SUFFIX.length) === LONG_SUFFIX) {
      return s.substring(0, s.length - LONG_SUFFIX.length)
    }
    return s
  }
  function styleOfId(id) {
    var s = String(id === undefined || id === null ? '' : id)
    if (s.length > LONG_SUFFIX.length && s.substring(s.length - LONG_SUFFIX.length) === LONG_SUFFIX) return STYLE_LONG
    return STYLE_SHORT
  }
  function isArcherSkillId(id) {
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
    return (String(style || '') === STYLE_LONG) ? (b + LONG_SUFFIX) : b
  }
  function labelOf(style) {
    var s = String(style || STYLE_SHORT)
    return LABELS[s] || LABELS[STYLE_SHORT]
  }
  function treeIdOfStyle(style) {
    return (String(style || '') === STYLE_LONG) ? TREE_IDS.longbow : TREE_IDS.shortbow
  }
  function styleOfTreeId(treeId) {
    var t = String(treeId === undefined || treeId === null ? '' : treeId)
    return (t === TREE_IDS.longbow) ? STYLE_LONG : STYLE_SHORT
  }
  function treeIdOfJob(jobId, style) {
    var j = String(jobId === undefined || jobId === null ? '' : jobId)
    return (j === 'archer') ? treeIdOfStyle(style) : 'default'
  }
  function isArcherTreeId(treeId) {
    var t = String(treeId === undefined || treeId === null ? '' : treeId)
    return t === TREE_IDS.shortbow || t === TREE_IDS.longbow
  }

  // 현재 자세에 맞는 궁수 스킬 정의를 돌려준다 — 다른 직업 스킬이면 그대로.
  function resolveSkillForPlayer(p, skillOrId) {
    var S = (typeof global !== 'undefined' && global) ? global.RpgSkill : null
    if (!S || typeof S.byId !== 'function') return null
    var skill = null
    if (skillOrId && typeof skillOrId === 'object') skill = skillOrId
    else skill = S.byId(String(skillOrId === undefined || skillOrId === null ? '' : skillOrId))
    if (!skill) return null
    if (String(skill.job || '') !== 'archer' || !isArcherSkillId(skill.id)) return skill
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
      try { return S.forJobStyle('archer', style || STYLE_SHORT) || [] } catch (e0) {}
    }
    if (typeof S.forJob === 'function') {
      try { return S.forJob('archer', style || STYLE_SHORT) || [] } catch (e1) {}
    }
    return []
  }
  function note() {
    return '단궁(속사·기동·연타) / 장궁(저격·관통·포격)'
  }

  return {
    VERSION: VERSION,
    STYLE_SHORT: STYLE_SHORT,
    STYLE_LONG: STYLE_LONG,
    STYLES: STYLES,
    LABELS: LABELS,
    ADV_LABELS: ADV_LABELS,
    advStyleOf: advStyleOf,
    advLabelOf: function (style) { var s = String(style || STYLE_SHORT); return ADV_LABELS[s] || ADV_LABELS[STYLE_SHORT] },
    TREE_IDS: TREE_IDS,
    BASE_IDS: BASE_IDS,
    LONG_SUFFIX: LONG_SUFFIX,
    SHORTBOW_IDS: SHORTBOW_IDS,
    LONGBOW_IDS: LONGBOW_IDS,
    normItemId: normItemId,
    stackIdOf: stackIdOf,
    styleOfItemId: styleOfItemId,
    isShortbowId: isShortbowId,
    isLongbowId: isLongbowId,
    isListedBow: isListedBow,
    handIdsOfPlayer: handIdsOfPlayer,
    styleOfPlayer: styleOfPlayer,
    isShortbowPlayer: isShortbowPlayer,
    isLongbowPlayer: isLongbowPlayer,
    bowEntryOf: bowEntryOf,
    baseMsOf: baseMsOf,
    speedTextOf: speedTextOf,
    weaponSummaryOf: weaponSummaryOf,
    baseIdOf: baseIdOf,
    styleOfId: styleOfId,
    isArcherSkillId: isArcherSkillId,
    idFor: idFor,
    labelOf: labelOf,
    treeIdOfStyle: treeIdOfStyle,
    styleOfTreeId: styleOfTreeId,
    treeIdOfJob: treeIdOfJob,
    isArcherTreeId: isArcherTreeId,
    resolveSkillForPlayer: resolveSkillForPlayer,
    resolveSkillIdForPlayer: resolveSkillIdForPlayer,
    skillsOfStyle: skillsOfStyle,
    note: note
  }
})()
