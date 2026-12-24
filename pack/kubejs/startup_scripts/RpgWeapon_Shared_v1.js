// kubejs/startup_scripts/RpgWeapon_Shared_v1.js
// ⚔️ RRPG 직업별 무기 제한 — 공용 무기 · 직업 전용 무기 분류표 (2026-12-21)
//
// ── 규칙 ─────────────────────────────────────────────────────────
//   · 직업별 무기 제한은 RRPG 차원(kubejs:rrpg) 안에서만 작동한다.
//     생활 월드(minecraft:overworld)와 그 밖의 차원에서는 누구나 모든 무기를 쓴다.
//   · 기본 바닐라 검 6종(나무·돌·철·금·다이아·네더라이트)은 공용 무기다.
//     생활 월드뿐 아니라 RRPG 안에서도 직업과 무관하게 누구나 착용·공격할 수 있다.
//   · 초보자 공용 나무검(kubejs:novice_wooden_sword 「초보자의 나무검」, 2026-12-24)도 공용 무기다 —
//     RRPG 첫 입장 1회 지급 · 전 직업·무직(초보자) 모두 사용 · 필요 레벨 Lv.0 (제한 없음).
//   · 직업 Lv.1 기본 무기 4종(kubejs:warrior_sword · rogue_dagger · archer_bow · mage_staff)은
//     2026-12-24 형락님 지시("기존 하나씩 만든 무기들은 5렙으로 렙제바꾸고")로 필요 레벨 Lv.5 다.
//     Lv.1~4 는 공용 초보자 나무검(Lv.0)으로 사냥하고, Lv.5 달성 → 직업 선택 해금 → 직업 기본 무기 착용 흐름.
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
//   법사  지팡이·완드·마도서·부적류 (+ kubejs:mage_staff · kubejs:shaman_talisman ·
//           커스텀 RPG 법사 10종 + 옛 도사 19종(부적검·주술봉·방울·염주·부채) = 법사 무기 40종)
//   (2026-12-24: 도사 직업 제거 → 도사 무기 20종은 모두 법사 전용으로 통합. 부적류 16종은 성직자 마도서 계열,
//    부채 4종은 원소술사 지팡이 계열 자세로 판별된다 — RpgMageStyle_Shared_v1.js)
//
//   ※ startup 파일이라 바꾸면 게임을 "재시작"해야 적용됩니다.
//   Rhino 규칙: var 만 · 화살표 함수/템플릿 금지.
global.RpgWeapon = (function () {
  var VERSION = 4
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

  // ── 초보자 공용 무기 (2026-12-24) ────────────────────────────────
  //   · kubejs:novice_wooden_sword 「초보자의 나무검」 — RRPG 첫 입장 1회 지급 · 전 직업·무직 사용 · 필요 레벨 Lv.0
  //   · SHARED_SWORDS(바닐라 검 6종)에는 넣지 않는다(기존 '공용 기본 검 6종' 수 유지) — isCommonWeapon 으로 함께 판정한다.
  var COMMON_WEAPONS = [
    'kubejs:novice_wooden_sword'
  ]
  var COMMON = {}
  for (var coi = 0; coi < COMMON_WEAPONS.length; coi++) COMMON[COMMON_WEAPONS[coi]] = 1

  // ── 직업별 전용 무기 ─────────────────────────────────────────────
  var JOB_WEAPONS = {
    warrior: [
      // 우리 팩 커스텀
      'kubejs:warrior_sword',
      // 균사체 포자 군주 보상 — 전설 도끼창 (RpgBossSpore_Shared_v1.js)
      'kubejs:mycelia_halberd',
      // 바닐라 — 기본 검 6종을 뺀 전투 무기
      'minecraft:mace', 'minecraft:trident',
    ],
    rogue: [
      'kubejs:rogue_dagger',
      // 커스텀 RPG 무기 — RpgCustomWeapons_Shared_v1.js (도적 신규 12종)
      'kubejs:breeze_dagger', 'kubejs:dawn_dagger', 'kubejs:frost_dagger',
      'kubejs:gale_twin_dagger', 'kubejs:ember_dagger', 'kubejs:tide_dagger',
      'kubejs:bloom_dagger', 'kubejs:thunder_dagger', 'kubejs:moonlit_dagger',
      'kubejs:abyss_dagger', 'kubejs:kagura_dagger', 'kubejs:celestial_dagger',
    ],
    archer: [
      // 궁수 기본 활 — 2026-12-24 고퀄 64×64 도트 전용 커스텀 활(kubejs:archer_bow)
      'kubejs:archer_bow',
      // 옛 궁수 전용 활(raks_job=archer 표식)도 바닐라 활이라 이 ID로 함께 잡힌다(하위 호환)
      'minecraft:bow', 'minecraft:crossbow',
      // 커스텀 RPG 무기 — RpgCustomWeapons_Shared_v1.js (궁수 신규 8종)
      'kubejs:breeze_bow', 'kubejs:forest_bow', 'kubejs:tide_bow',
      'kubejs:ember_bow', 'kubejs:thunder_bow', 'kubejs:frost_bow',
      'kubejs:windcaller_bow', 'kubejs:amos_bow'
    ],
    mage: [
      'kubejs:mage_staff',
      // 커스텀 RPG 무기 — RpgCustomWeapons_Shared_v1.js (법사 신규 10종)
      'kubejs:breeze_staff', 'kubejs:ember_staff', 'kubejs:frost_staff',
      'kubejs:tide_staff', 'kubejs:bloom_staff', 'kubejs:thunder_staff',
      'kubejs:geo_staff', 'kubejs:abyss_staff', 'kubejs:skyward_atlas',
      'kubejs:kagura_staff',
      // 옛 도사 무기 20종 → 법사 전용 통합 (부적류 16종 = 성직자, 부채 4종 = 원소술사)
      'kubejs:shaman_talisman',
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

  var JOB_LABEL = { warrior: '전사', rogue: '도적', archer: '궁수', mage: '법사' }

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
    // ── 직업 Lv.1 기본 무기 4종 → 2026-12-24 형락님 지시로 필요 레벨 Lv.5 ──
    //   Lv.5 달성 → 직업 선택 해금 → 고른 직업의 기본 무기(Lv.5) 즉시 착용
    'kubejs:warrior_sword': 5, 'kubejs:rogue_dagger': 5, 'kubejs:archer_bow': 5, 'kubejs:mage_staff': 5,
    // ── 초보자 공용 나무검 — 공용 · 필요 레벨 Lv.0 (제한 없음) ──
    'kubejs:novice_wooden_sword': 0,
    // ── 균사체 포자 군주 보상 (전설 등급 = Lv.15) ──
    'kubejs:mycelia_halberd': 15,
    // ── 바닐라 (공용 기본 검 6종 제외) — RpgGearStats_Shared 의 VANILLA_WEAPON_REQ_LEVEL 과 같은 값 ──
    'minecraft:mace': 10, 'minecraft:trident': 12, 'minecraft:crossbow': 5,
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
  var JOB_IDS = ['warrior', 'rogue', 'archer', 'mage']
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
  // 초보자 공용 무기(나무검) — 바닐라 공용 검 6종과 함께 '직업 무관 공용'으로 판정한다
  function isCommonWeapon(itemId) {
    return !!COMMON[normId(itemId)]
  }
  function isAnyCommonWeapon(itemId) {
    var id = normId(itemId)
    return !!SHARED[id] || !!COMMON[id]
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
  // 무기 필요 레벨 값 — Lv.0(제한 없음 · 초보자 공용 나무검)을 1 로 올리지 않고 그대로 둔다
  function normReq(v) {
    var n = Number(v)
    if (!isFinite(n) || n < 0) n = 0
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
    return normReq(n)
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
    if (s === 'shaman') s = 'mage'   // 옛 도사 저장값 → 법사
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
    COMMON_WEAPONS: COMMON_WEAPONS,
    JOB_IDS: JOB_IDS,
    JOB_WEAPONS: JOB_WEAPONS,
    JOB_LABEL: JOB_LABEL,
    RARITY_LEVEL: RARITY_LEVEL,
    REQ_LEVEL: REQ_LEVEL,
    MAX_RPG_LEVEL: MAX_RPG_LEVEL,
    jobOfItem: jobOfItem,
    isSharedSword: isSharedSword,
    isCommonWeapon: isCommonWeapon,
    isAnyCommonWeapon: isAnyCommonWeapon,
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
