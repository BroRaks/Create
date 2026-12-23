// kubejs/startup_scripts/RpgMageStyle_Shared_v1.js
// 🔮 RRPG 법사 전직 자세(원소술사 지팡이 / 성직자 마도서) 판별 — 단일 출처 (v2 · 2026-12-24)
//
//   2026-12-24 4직업·8전직 개편: 법사 전직 2종 = 원소술사(지팡이 · 광역/딜) / 성직자(마도서 · 힐/서포터).
//   · 성직자(tome) 스킬 5종 = 옛 도사 부적 트리(회복진 heal_field · 결계 barrier · 정화의 부적 pure_talisman ·
//     신수 등불 spirit_totem · 선인의 천궁 immortal_palace). id 는 FX 연동을 그대로 살려 접미사 없이 쓴다.
//   · 원소술사(staff) 스킬 5종 = 대화염구 fireball · 낙뢰 폭풍 lightning · 빙하 파열 frost_lance ·
//     거대 유성 낙하 meteor_fall · 천벌의 뇌우 thunder_storm.
//   · 예전 마도서 단일 폭딜 스킬(fireball_tome 등)은 없어졌다.
//   · 전직(raks_advancement)을 고르면 그 전직의 자세로 고정되고, 고르기 전에는 기본 원소술사(지팡이) 자세다.
//   · 옛 도사 무기(부적검·주술봉·방울·염주·신장대 등)는 법사 전용으로 통합되어 성직자(마도서) 자세,
//     부채 4종은 원소술사(지팡이) 자세로 판별된다.
//
//   필요(런타임 조회): startup_scripts/RpgSkill_Shared_v1.js (global.RpgSkill)
//                      startup_scripts/RpgWeapon_Shared_v1.js (global.RpgWeapon)
//                      startup_scripts/RpgCustomWeapons_Shared_v1.js (global.RpgCustomWeapons)
//                      startup_scripts/RpgMageCast_Shared_v1.js (global.RpgMageCast)
//   쓰는 곳: server_scripts/RpgSkill_Server_v1.js · RpgSkillTier_Server_v1.js · RpgCombatHud_Server_v1.js
//            server_scripts/RpgMageCast_Server_v1.js · RpgSkillFx_Server_v1.js · RpgSkillTierFx_Server_v1.js
//            client_scripts/RpgHud_Client_v1.js · SkillTab_Client_v1.js · Codex_Client_v1.js
//            startup_scripts/SkillTab_Shared_v1.js · RpgMageCast_Shared_v1.js
//
// ── 자세 판별 규칙 ────────────────────────────────────────────────
//   · 지팡이(staff) : 주손에 일반/전투 지팡이 — kubejs:mage_staff + 커스텀 지팡이 8종
//                     (서풍·서리·파도·풀잎·뇌전·반암·심연의 지팡이 · 카구라의 진의) + 그 밖의 법사 지팡이 전체.
//   · 마도서(tome)  : 주손에 마도서/두루마리/완드 계열 —
//                     kubejs:skyward_atlas(천공의 두루마리 · RpgCustomWeapons kind=tome),
//                     kubejs:ember_staff(불씨의 완드 · 완드/wand),
//                     또는 id·이름에 tome / book / scroll / atlas / wand / 마도서 / 두루마리 / 완드 키워드가 있는 법사 무기.
//   · 무기를 바꾸면 별도 저장·재접속 없이 이 판별 결과가 즉시 바뀐다.
//
// ── 스킬 id ───────────────────────────────────────────────────────
//   · 법사 스킬 5슬롯(fireball · lightning · frost_lance · meteor_fall · thunder_storm)은
//     지팡이 트리 id 를 기존 id 그대로 쓰고, 마도서 트리 id 는 뒤에 '_tome' 을 붙인다.
//       지팡이: fireball / lightning / frost_lance / meteor_fall / thunder_storm
//       마도서: fireball_tome / lightning_tome / frost_lance_tome / meteor_fall_tome / thunder_storm_tome
//     예전 저장 파일(raks_skill_keys.json)의 접미사 없는 id 도 그대로 살아 있고, 현재 자세에 맞는 변형으로 자동 해석된다.
//   · 다른 직업(전사·도적·궁수·도사)에는 자세 개념이 없다 — 항상 그대로다.
//
// ── 스킬 탭 트리 ──────────────────────────────────────────────────
//   · 트리 id: mage_staff(지팡이 트리) · mage_tome(마도서 트리)
//   · SkillTab 단축키 저장은 트리별(mage_staff / mage_tome)로 분리한다 — 지팡이 트리 단축키와 마도서 트리 단축키가 서로 겹치지 않는다.
//
// ── 캐스팅 시간(스킬별 기본값, ms) ─────────────────────────────────
//   · 지팡이(광역·대폭발, 묵직한 캐스팅): 화염구 750 · 번개 800 · 빙결 창 850 · 유성 낙하 1100 · 천벌의 뇌우 1250
//   · 마도서(짧은 캐스팅·단일 폭딜)      : 화염구 450 · 번개 500 · 빙결 창 500 · 유성 낙하 750 · 천벌의 뇌우 650
//     무기 등급(common 0 · uncommon -25 · rare -70 · epic -100ms)과 민첩(1당 3ms, 최대 -120ms)으로 단축하며
//     항상 RpgMageCast.SKILL_CAST_MS_MIN(400) ~ SKILL_CAST_MS_MAX(1400) 안.
//
//   ※ startup 파일이라 바꾸면 게임을 "재시작"해야 적용됩니다.
//   Rhino 규칙: var 만 · 화살표 함수/템플릿 금지 · 블록 안 function 선언 금지.
global.RpgMageStyle = (function () {
  var VERSION = 1
  var STYLE_STAFF = 'staff'
  var STYLE_TOME = 'tome'
  var STYLES = [STYLE_STAFF, STYLE_TOME]
  var LABELS = { staff: '지팡이', tome: '마도서' }
  var TREE_LABELS = { staff: '원소술사 트리', tome: '성직자 트리' }
  // 전직 이름 — 원소술사(지팡이) / 성직자(마도서)
  var ADV_LABELS = { staff: '원소술사', tome: '성직자' }
  var TREE_IDS = { staff: 'mage_staff', tome: 'mage_tome' }
  var BASE_IDS = ['fireball', 'lightning', 'frost_lance', 'meteor_fall', 'thunder_storm']
  // 성직자(마도서) 스킬 id 5종 — 옛 도사 부적 트리 그대로 (접미사 없음)
  var PRIEST_IDS = ['heal_field', 'barrier', 'pure_talisman', 'spirit_totem', 'immortal_palace']
  var PRIEST_MAP = {}
  for (var pi = 0; pi < PRIEST_IDS.length; pi++) PRIEST_MAP[PRIEST_IDS[pi]] = 1
  var TOME_SUFFIX = '_tome'

  // 폴백 마도서 목록 — RpgCustomWeapons 이 로드되기 전이거나 테스트 환경일 때만 쓴다.
  //   kubejs:skyward_atlas = 천공의 두루마리(RpgCustomWeapons kind: 'tome')
  //   kubejs:ember_staff   = 불씨의 완드(Ember Wand · 완드/wand 계열)
  var TOME_WEAPONS = ['kubejs:skyward_atlas', 'kubejs:ember_staff',
    // 옛 도사 부적 계열 16종 → 법사 성직자(마도서) 자세
    'kubejs:shaman_talisman', 'kubejs:cheongpung_talisman', 'kubejs:jinyeon_talisman', 'kubejs:moon_bell',
    'kubejs:eumyang_talisman', 'kubejs:hwayeom_talisman', 'kubejs:suho_beads', 'kubejs:cheongryong_rod',
    'kubejs:baekho_talisman', 'kubejs:juhak_rod', 'kubejs:hyeonmu_talisman', 'kubejs:taegeuk_sword',
    'kubejs:cheonji_talisman', 'kubejs:cheonpung_gohei', 'kubejs:yeouiju_staff', 'kubejs:banya_beads']
  var TOME_MAP = {}
  for (var ti = 0; ti < TOME_WEAPONS.length; ti++) TOME_MAP[TOME_WEAPONS[ti]] = 1
  // 지팡이 폴백 — kubejs:mage_staff + 커스텀 지팡이 8종
  var STAFF_WEAPONS = [
    'kubejs:mage_staff',
    'kubejs:breeze_staff', 'kubejs:frost_staff', 'kubejs:tide_staff', 'kubejs:bloom_staff',
    'kubejs:thunder_staff', 'kubejs:geo_staff', 'kubejs:abyss_staff', 'kubejs:kagura_staff',
    // 옛 도사 부채 4종 → 법사 원소술사(지팡이) 자세
    'kubejs:reed_fan', 'kubejs:pungnyeong_fan', 'kubejs:byeokryeok_fan', 'kubejs:seonnyeo_fan'
  ]
  var STAFF_MAP = {}
  for (var si = 0; si < STAFF_WEAPONS.length; si++) STAFF_MAP[STAFF_WEAPONS[si]] = 1

  // 마도서/완드 계열 판별 키워드 — 아이템 id·base·영문/한글 이름에 들어 있으면 마도서 트리로 본다
  var TOME_KEYWORDS = ['tome', 'book', 'scroll', 'atlas', 'wand', 'grimoire', 'talisman', 'charm', 'bell', 'beads', 'gohei', 'rod',
    '마도서', '두루마리', '완드', '마법서', '부적', '방울', '염주', '신장대', '주술봉']
  // 옛 도사 무기 가운데 마도서(성직자) 계열 종류 — RpgCustomWeapons.kind
  var TOME_KINDS = { tome: 1, talisman: 1, charm: 1, bell: 1, beads: 1, gohei: 1, rod: 1 }

  // 스킬별 기본 캐스팅 시간(ms) — 지팡이 트리(묵직·광역) vs 마도서 트리(짧고 빠름)
  var CAST_MS = {
    staff: { fireball: 750, lightning: 800, frost_lance: 850, meteor_fall: 1100, thunder_storm: 1250 },
    tome: { fireball: 450, lightning: 500, frost_lance: 500, meteor_fall: 750, thunder_storm: 650 }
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
  function customWeaponOf(id) {
    try {
      var G = (typeof global !== 'undefined' && global) ? global : null
      var C = G ? G.RpgCustomWeapons : null
      if (C && typeof C.weaponOf === 'function') return C.weaponOf(id)
    } catch (e0) {}
    return null
  }
  function mageCastOf(id) {
    try {
      var G = (typeof global !== 'undefined' && global) ? global : null
      var M = G ? G.RpgMageCast : null
      if (M && typeof M.staffOf === 'function') return M.staffOf(id)
    } catch (e0) {}
    return null
  }
  // 법사가 쓰는 무기인가 — RpgMageCast 지팡이 표 11종 · RpgWeapon 법사 무기 · 폴백 표
  function isMageWeapon(itemId) {
    var id = normItemId(itemId)
    if (!id) return false
    if (TOME_MAP[id] || STAFF_MAP[id]) return true
    if (mageCastOf(id)) return true
    try {
      var G = (typeof global !== 'undefined' && global) ? global : null
      var W = G ? G.RpgWeapon : null
      if (W && typeof W.jobOfItem === 'function' && W.jobOfItem(id) === 'mage') return true
    } catch (e1) {}
    return false
  }
  // 마도서/두루마리/완드 계열인가 — 커스텀 무기 kind=tome · 폴백 목록 · id/이름 키워드
  function isTome(itemId) {
    var id = normItemId(itemId)
    if (!id) return false
    if (!isMageWeapon(id)) return false
    if (TOME_MAP[id]) return true
    var cw = customWeaponOf(id)
    if (cw) {
      if (TOME_KINDS[String(cw.kind || '')]) return true
    }
    var hay = (id + ' ' + (cw ? String(cw.base || '') + ' ' + String(cw.name || '') + ' ' + String(cw.en || '') : '')).toLowerCase()
    for (var i = 0; i < TOME_KEYWORDS.length; i++) {
      if (hay.indexOf(String(TOME_KEYWORDS[i]).toLowerCase()) >= 0) return true
    }
    return false
  }
  function isStaff(itemId) {
    var id = normItemId(itemId)
    if (!id) return false
    if (!isMageWeapon(id)) return false
    return !isTome(id)
  }
  // 아이템 id → 'tome' | 'staff'  (법사 무기가 아니면 '' 을 돌려준다)
  function styleOfItem(itemId) {
    var id = normItemId(itemId)
    if (!id || !isMageWeapon(id)) return ''
    return isTome(id) ? STYLE_TOME : STYLE_STAFF
  }
  function mainHandIdOfPlayer(p) {
    var main = ''
    if (!p) return ''
    try { main = stackIdOf(p.mainHandItem) } catch (e0) { main = '' }
    if (!main) {
      try { if (typeof p.getMainHandItem === 'function') main = stackIdOf(p.getMainHandItem()) } catch (e1) { main = '' }
    }
    return main
  }
  function handIdsOfPlayer(p) {
    var main = mainHandIdOfPlayer(p)
    var off = ''
    if (!p) return { main: '', off: '' }
    try { off = stackIdOf(p.offHandItem) } catch (e2) { off = '' }
    if (!off) {
      try { if (typeof p.getOffhandItem === 'function') off = stackIdOf(p.getOffhandItem()) } catch (e3) { off = '' }
      if (!off) {
        try { if (typeof p.getOffHandItem === 'function') off = stackIdOf(p.getOffHandItem()) } catch (e4) { off = '' }
      }
    }
    return { main: main, off: off }
  }
  // 고른 전직(원소술사 staff / 성직자 tome)이 있으면 그 전직의 자세를 쓴다 (전직 8종 · 2026-12-24)
  function advStyleOf(p) {
    var J = (typeof global !== 'undefined' && global) ? global.RpgJob : null
    if (J && typeof J.chosenStyleOf === 'function') {
      try {
        var s = String(J.chosenStyleOf(p, 'mage') || '')
        if (s === STYLE_STAFF || s === STYLE_TOME) return s
      } catch (e0) {}
    }
    return ''
  }
  // 플레이어의 현재 자세 — 고른 전직이 있으면 그 전직, 없으면 기본 원소술사(지팡이)
  //   (예전 마도서 단일 폭딜 트리는 없어졌고, 마도서(tree tome)는 성직자 전직 전용이다)
  function styleOfPlayer(p) {
    var adv = advStyleOf(p)
    if (adv) return adv
    return STYLE_STAFF
  }
  function isTomePlayer(p) { return styleOfPlayer(p) === STYLE_TOME }

  function baseIdOf(id) {
    var s = String(id === undefined || id === null ? '' : id)
    if (!s) return ''
    if (s.length > TOME_SUFFIX.length && s.substring(s.length - TOME_SUFFIX.length) === TOME_SUFFIX) {
      return s.substring(0, s.length - TOME_SUFFIX.length)
    }
    return s
  }
  function isPriestSkillId(id) {
    var s = String(id === undefined || id === null ? '' : id)
    return !!PRIEST_MAP[s]
  }
  function styleOfId(id) {
    var s = String(id === undefined || id === null ? '' : id)
    if (isPriestSkillId(s)) return STYLE_TOME
    if (s.length > TOME_SUFFIX.length && s.substring(s.length - TOME_SUFFIX.length) === TOME_SUFFIX) return STYLE_TOME
    return STYLE_STAFF
  }
  function isMageStyleSkillId(id) {
    if (isPriestSkillId(id)) return true
    var b = baseIdOf(id)
    if (!b) return false
    for (var i = 0; i < BASE_IDS.length; i++) {
      if (BASE_IDS[i] === b) return true
    }
    return false
  }
  function idFor(baseId, style) {
    if (isPriestSkillId(baseId)) return String(baseId)
    var b = baseIdOf(baseId)
    if (!b) return ''
    return (String(style || '') === STYLE_TOME) ? (b + TOME_SUFFIX) : b
  }
  function labelOf(style) {
    var s = String(style || STYLE_STAFF)
    return LABELS[s] || LABELS[STYLE_STAFF]
  }
  function treeLabelOf(style) {
    var s = String(style || STYLE_STAFF)
    return TREE_LABELS[s] || TREE_LABELS[STYLE_STAFF]
  }
  function treeIdOfStyle(style) {
    return (String(style || '') === STYLE_TOME) ? TREE_IDS.tome : TREE_IDS.staff
  }
  function styleOfTreeId(treeId) {
    var t = String(treeId === undefined || treeId === null ? '' : treeId)
    if (t === TREE_IDS.tome) return STYLE_TOME
    return STYLE_STAFF
  }
  function treeIdOfJob(jobId, style) {
    var j = String(jobId === undefined || jobId === null ? '' : jobId)
    return (j === 'mage') ? treeIdOfStyle(style) : 'default'
  }
  function isMageTreeId(treeId) {
    var t = String(treeId === undefined || treeId === null ? '' : treeId)
    return t === TREE_IDS.staff || t === TREE_IDS.tome
  }

  // 스킬별 기본 캐스팅 시간(ms) — skillId(접미사 유무 모두) + 무기 id(또는 style 직접) 기준
  function castBaseMsOf(skillId, itemOrStyle) {
    var b = baseIdOf(skillId)
    var st = String(itemOrStyle || '')
    var style = ''
    if (st === STYLE_TOME || st === STYLE_STAFF) style = st
    else style = styleOfItem(st) || STYLE_STAFF
    var row = CAST_MS[style] || CAST_MS[STYLE_STAFF]
    var v = row[b]
    if (v === undefined) return 0
    return Number(v)
  }

  // 현재 자세에 맞는 법사 스킬 정의를 돌려준다 — 다른 직업 스킬이면 그대로.
  function resolveSkillForPlayer(p, skillOrId) {
    var S = (typeof global !== 'undefined' && global) ? global.RpgSkill : null
    if (!S || typeof S.byId !== 'function') return null
    var skill = null
    if (skillOrId && typeof skillOrId === 'object') skill = skillOrId
    else skill = S.byId(String(skillOrId === undefined || skillOrId === null ? '' : skillOrId))
    if (!skill) return null
    if (String(skill.job || '') !== 'mage') return skill
    var style = styleOfPlayer(p)
    // 성직자 스킬 — 성직자(마도서) 자세일 때만 쓸 수 있다
    if (isPriestSkillId(skill.id)) return (style === STYLE_TOME) ? skill : null
    if (!isMageStyleSkillId(skill.id)) return skill
    // 원소술사 스킬 — 원소술사(지팡이) 자세일 때만. (예전 _tome 변형은 없어졌다)
    if (style === STYLE_TOME) return null
    var b = skill.baseId ? String(skill.baseId) : baseIdOf(skill.id)
    var target = S.byId(b)
    return target || null
  }
  function resolveSkillIdForPlayer(p, skillId) {
    var sk = resolveSkillForPlayer(p, skillId)
    return sk ? String(sk.id) : String(skillId === undefined || skillId === null ? '' : skillId)
  }
  function skillsOfStyle(style) {
    var S = (typeof global !== 'undefined' && global) ? global.RpgSkill : null
    if (!S) return []
    if (typeof S.forJobStyle === 'function') {
      try { return S.forJobStyle('mage', style || STYLE_STAFF) || [] } catch (e0) {}
    }
    if (typeof S.forJob === 'function') {
      try { return S.forJob('mage', style || STYLE_STAFF) || [] } catch (e1) {}
    }
    return []
  }
  function note() {
    return '원소술사(지팡이 · 광역/딜) / 성직자(마도서 · 힐/서포터)'
  }

  return {
    VERSION: VERSION,
    STYLE_STAFF: STYLE_STAFF,
    STYLE_TOME: STYLE_TOME,
    STYLES: STYLES,
    LABELS: LABELS,
    TREE_LABELS: TREE_LABELS,
    TREE_IDS: TREE_IDS,
    BASE_IDS: BASE_IDS,
    TOME_SUFFIX: TOME_SUFFIX,
    TOME_WEAPONS: TOME_WEAPONS,
    STAFF_WEAPONS: STAFF_WEAPONS,
    TOME_KEYWORDS: TOME_KEYWORDS,
    PRIEST_IDS: PRIEST_IDS,
    ADV_LABELS: ADV_LABELS,
    isPriestSkillId: isPriestSkillId,
    advStyleOf: advStyleOf,
    advLabelOf: function (style) { var s = String(style || STYLE_STAFF); return ADV_LABELS[s] || ADV_LABELS[STYLE_STAFF] },
    CAST_MS: CAST_MS,
    normItemId: normItemId,
    stackIdOf: stackIdOf,
    isMageWeapon: isMageWeapon,
    isTome: isTome,
    isStaff: isStaff,
    styleOfItem: styleOfItem,
    mainHandIdOfPlayer: mainHandIdOfPlayer,
    handIdsOfPlayer: handIdsOfPlayer,
    styleOfPlayer: styleOfPlayer,
    isTomePlayer: isTomePlayer,
    baseIdOf: baseIdOf,
    styleOfId: styleOfId,
    isMageStyleSkillId: isMageStyleSkillId,
    idFor: idFor,
    labelOf: labelOf,
    treeLabelOf: treeLabelOf,
    treeIdOfStyle: treeIdOfStyle,
    styleOfTreeId: styleOfTreeId,
    treeIdOfJob: treeIdOfJob,
    isMageTreeId: isMageTreeId,
    castBaseMsOf: castBaseMsOf,
    resolveSkillForPlayer: resolveSkillForPlayer,
    resolveSkillIdForPlayer: resolveSkillIdForPlayer,
    skillsOfStyle: skillsOfStyle,
    note: note
  }
})()
