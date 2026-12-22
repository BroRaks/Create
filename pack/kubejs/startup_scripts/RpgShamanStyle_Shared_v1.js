// kubejs/startup_scripts/RpgShamanStyle_Shared_v1.js
// 🪭 RRPG 도사 무기 자세(부적 / 부채) 자동 판별 — 단일 출처 (v1 · 2026-12-22)
//
//   필요(런타임 조회): startup_scripts/RpgSkill_Shared_v1.js (global.RpgSkill)
//                      startup_scripts/RpgWeapon_Shared_v1.js (global.RpgWeapon)
//   쓰는 곳: server_scripts/RpgSkill_Server_v1.js · RpgSkillTier_Server_v1.js · RpgCombatHud_Server_v1.js
//            client_scripts/RpgHud_Client_v1.js · SkillTab_Client_v1.js · Codex_Client_v1.js
//            startup_scripts/SkillTab_Shared_v1.js
//
// ── 자세 판별 규칙 (주손에 든 도사 무기 ID 하나로 결정 · 무기 교체 즉시 전환) ──
//   · 부채(fan)     : 부채 계열 도사 무기 — kubejs:reed_fan(갈대 부채) · kubejs:pungnyeong_fan(풍령 부채)
//                     kubejs:byeokryeok_fan(벽력 부채) · kubejs:seonnyeo_fan(선녀 부채)
//                     및 아이템 경로에 'fan' 이 들어간 도사 무기 전체(RpgWeapon 도사 무기 목록 기준).
//   · 부적(talisman): 나머지 도사 무기 전체 — kubejs:shaman_talisman 부적검 · 부적 · 방울 · 염주 ·
//                     주술봉 · 신장대(taegeuk_sword · cheonpung_gohei · yeouiju_staff 등) · 표 밖 빈 손 기본값.
//   · 무기를 바꾸면 별도 저장·재접속 없이 이 판별 결과가 즉시 바뀐다.
//
// ── 스킬 id ───────────────────────────────────────────────────────
//   · 도사 스킬 5슬롯(heal_field · barrier · pure_talisman · spirit_totem · immortal_palace)은
//     부적 트리 id 를 기존 id 그대로 쓰고, 부채 트리 id 는 뒤에 '_fan' 을 붙인다.
//       부적: heal_field / barrier / pure_talisman / spirit_totem / immortal_palace
//       부채: heal_field_fan / barrier_fan / pure_talisman_fan / spirit_totem_fan / immortal_palace_fan
//     예전 저장 파일(raks_skill_keys.json v1)의 접미사 없는 id 도 그대로 살아 있고,
//     현재 자세에 맞는 변형으로 자동 해석된다.
//   · 다른 직업(전사·도적·궁수·법사)에는 자세 개념이 없다 — 항상 그대로다.
//
//   ※ startup 파일이라 바꾸면 게임을 "재시작"해야 적용됩니다.
//   Rhino 규칙: var 만 · 화살표 함수/템플릿 금지 · 블록 안 function 선언 금지.
global.RpgShamanStyle = (function () {
  var VERSION = 1
  var STYLE_TALISMAN = 'talisman'
  var STYLE_FAN = 'fan'
  var STYLES = [STYLE_TALISMAN, STYLE_FAN]
  var LABELS = { talisman: '부적', fan: '부채' }
  var TREE_IDS = { talisman: 'shaman_talisman', fan: 'shaman_fan' }
  var BASE_IDS = ['heal_field', 'barrier', 'pure_talisman', 'spirit_totem', 'immortal_palace']
  var FAN_SUFFIX = '_fan'

  // 폴백 부채 목록 — RpgWeapon 이 로드되기 전이거나 테스트 환경일 때도 판별한다.
  // (실제 판별은 RpgWeapon.jobOfItem(id) === 'shaman' + 경로 'fan' 키워드로 모드 무기까지 본다)
  var FAN_IDS = {
    'kubejs:reed_fan': 1,
    'kubejs:pungnyeong_fan': 1,
    'kubejs:byeokryeok_fan': 1,
    'kubejs:seonnyeo_fan': 1
  }
  // 부적 계열 도사 무기(부채를 뺀 나머지) — RpgWeapon 이 없어도 도사 무기임을 알기 위한 폴백 표
  var TALISMAN_IDS = {
    'kubejs:shaman_talisman': 1,
    'kubejs:cheongpung_talisman': 1, 'kubejs:jinyeon_talisman': 1, 'kubejs:moon_bell': 1,
    'kubejs:eumyang_talisman': 1, 'kubejs:hwayeom_talisman': 1, 'kubejs:suho_beads': 1,
    'kubejs:cheongryong_rod': 1, 'kubejs:baekho_talisman': 1, 'kubejs:juhak_rod': 1,
    'kubejs:hyeonmu_talisman': 1, 'kubejs:taegeuk_sword': 1, 'kubejs:cheonji_talisman': 1,
    'kubejs:cheonpung_gohei': 1, 'kubejs:yeouiju_staff': 1, 'kubejs:banya_beads': 1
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
  function pathOf(id) {
    var s = normItemId(id).toLowerCase()
    var i = s.indexOf(':')
    return i >= 0 ? s.substring(i + 1) : s
  }
  function isShamanItem(itemId) {
    var id = normItemId(itemId)
    if (!id) return false
    if (FAN_IDS[id] || TALISMAN_IDS[id]) return true
    var W = (typeof global !== 'undefined' && global) ? global.RpgWeapon : null
    if (W && typeof W.jobOfItem === 'function') {
      try { if (W.jobOfItem(id) === 'shaman') return true } catch (e0) {}
    }
    return false
  }
  // 부채 판별 — 부채 표에 있거나, 도사 무기이면서 아이템 경로에 'fan' 키워드가 들어 있으면 부채.
  function isFanId(itemId) {
    var id = normItemId(itemId)
    if (!id) return false
    if (FAN_IDS[id]) return true
    var p = pathOf(id)
    if (p.indexOf('fan') >= 0 && (isShamanItem(id) || p === 'fan' || p.substring(p.length - 4) === '_fan')) return true
    return false
  }
  function isTalismanId(itemId) {
    var id = normItemId(itemId)
    if (!id) return false
    if (isFanId(id)) return false
    return isShamanItem(id)
  }
  // 아이템 id → 'fan' | 'talisman' (빈 손·표 밖 아이템은 기본 부적)
  function styleOfItemId(itemId) {
    return isFanId(itemId) ? STYLE_FAN : STYLE_TALISMAN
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
  // 주손 도사 무기 기준 — 주손이 도사 무기가 아니면 왼손 도사 무기를 본다(없으면 기본 부적).
  function styleOfPlayer(p) {
    var ids = handIdsOfPlayer(p)
    if (isFanId(ids.main)) return STYLE_FAN
    if (isShamanItem(ids.main)) return STYLE_TALISMAN
    if (isFanId(ids.off)) return STYLE_FAN
    if (isShamanItem(ids.off)) return STYLE_TALISMAN
    return styleOfItemId(ids.main)
  }
  function isFanPlayer(p) { return styleOfPlayer(p) === STYLE_FAN }
  function isTalismanPlayer(p) { return styleOfPlayer(p) === STYLE_TALISMAN }

  function baseIdOf(id) {
    var s = String(id === undefined || id === null ? '' : id)
    if (!s) return ''
    if (s.length > FAN_SUFFIX.length && s.substring(s.length - FAN_SUFFIX.length) === FAN_SUFFIX.toLowerCase()) {
      return s.substring(0, s.length - FAN_SUFFIX.length)
    }
    return s
  }
  function styleOfId(id) {
    var s = String(id === undefined || id === null ? '' : id)
    if (s.length > FAN_SUFFIX.length && s.substring(s.length - FAN_SUFFIX.length) === FAN_SUFFIX.toLowerCase()) return STYLE_FAN
    return STYLE_TALISMAN
  }
  function isShamanSkillId(id) {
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
    return (String(style || '') === STYLE_FAN) ? (b + FAN_SUFFIX) : b
  }
  function labelOf(style) {
    var s = String(style || STYLE_TALISMAN)
    return LABELS[s] || LABELS[STYLE_TALISMAN]
  }
  function treeIdOfStyle(style) {
    return (String(style || '') === STYLE_FAN) ? TREE_IDS.fan : TREE_IDS.talisman
  }
  function styleOfTreeId(treeId) {
    var t = String(treeId === undefined || treeId === null ? '' : treeId)
    if (t === TREE_IDS.fan) return STYLE_FAN
    return STYLE_TALISMAN
  }
  function treeIdOfJob(jobId, style) {
    var j = String(jobId === undefined || jobId === null ? '' : jobId)
    return (j === 'shaman') ? treeIdOfStyle(style) : 'default'
  }
  function isShamanTreeId(treeId) {
    var t = String(treeId === undefined || treeId === null ? '' : treeId)
    return t === TREE_IDS.talisman || t === TREE_IDS.fan
  }

  // 현재 자세에 맞는 도사 스킬 정의를 돌려준다 — 다른 직업 스킬이면 그대로.
  function resolveSkillForPlayer(p, skillOrId) {
    var S = (typeof global !== 'undefined' && global) ? global.RpgSkill : null
    if (!S || typeof S.byId !== 'function') return null
    var skill = null
    if (skillOrId && typeof skillOrId === 'object') skill = skillOrId
    else skill = S.byId(String(skillOrId === undefined || skillOrId === null ? '' : skillOrId))
    if (!skill) return null
    if (String(skill.job || '') !== 'shaman' || !isShamanSkillId(skill.id)) return skill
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
      try { return S.forJobStyle('shaman', style || STYLE_TALISMAN) || [] } catch (e0) {}
    }
    if (typeof S.forJob === 'function') {
      try { return S.forJob('shaman', style || STYLE_TALISMAN) || [] } catch (e1) {}
    }
    return []
  }
  function note() {
    return '부적(힐·결계·정화) / 부채(바람 딜·CC·밀어내기)'
  }

  return {
    VERSION: VERSION,
    STYLE_TALISMAN: STYLE_TALISMAN,
    STYLE_FAN: STYLE_FAN,
    STYLES: STYLES,
    LABELS: LABELS,
    TREE_IDS: TREE_IDS,
    BASE_IDS: BASE_IDS,
    FAN_SUFFIX: FAN_SUFFIX,
    FAN_IDS: FAN_IDS,
    TALISMAN_IDS: TALISMAN_IDS,
    normItemId: normItemId,
    stackIdOf: stackIdOf,
    isShamanItem: isShamanItem,
    isFanId: isFanId,
    isTalismanId: isTalismanId,
    styleOfItemId: styleOfItemId,
    handIdsOfPlayer: handIdsOfPlayer,
    styleOfPlayer: styleOfPlayer,
    isFanPlayer: isFanPlayer,
    isTalismanPlayer: isTalismanPlayer,
    baseIdOf: baseIdOf,
    styleOfId: styleOfId,
    isShamanSkillId: isShamanSkillId,
    idFor: idFor,
    labelOf: labelOf,
    treeIdOfStyle: treeIdOfStyle,
    styleOfTreeId: styleOfTreeId,
    treeIdOfJob: treeIdOfJob,
    isShamanTreeId: isShamanTreeId,
    resolveSkillForPlayer: resolveSkillForPlayer,
    resolveSkillIdForPlayer: resolveSkillIdForPlayer,
    skillsOfStyle: skillsOfStyle,
    note: note
  }
})()
