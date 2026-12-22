// kubejs/startup_scripts/RpgMageCast_Shared_v1.js
// 🔮 RRPG 법사 원소 캐스팅 마법탄 — 공용 정의 (v1 · 2026-12-22)
//
//   사용자 요청: "법사는 평타 못하게하고 캐스팅 하는형식으로해서 캐스팅하고
//                스킬로 적때리고 데미지는 스킬뎀이랑 지팡이 뎀 해서 딜넣게"
//
// ── 무엇 ────────────────────────────────────────────────────────
//   · RRPG 차원(kubejs:rrpg)에서 법사(mage)가 쓰는 모든 수치의 단일 출처다.
//     평타 차단 · 캐스팅 시간 · 마나 · 마법탄 피해식 · 지팡이 11종(기본 mage_staff + 커스텀 법사 무기 10종)의
//     원소/색/공격력 판정을 여기서만 정의하고, 서버(RpgMageCast_Server_v1.js)와
//     클라(RpgMageCast_Client_v1.js)가 함께 읽는다.
//   · 생활 월드(및 RRPG 밖 차원)·다른 직업은 이 시스템의 영향을 받지 않는다(서버가 차원·직업을 먼저 검사).
//   · 기존 RpgSkill_Server_v1.js 의 법사 스킬 5종(fireball · lightning · frost_lance · meteor_fall ·
//     thunder_storm) 피해식에는 지팡이 공격력(무기 atk + 법사 직업 지팡이 보정 + 레벨 곡선)이
//     순수 가산 항으로 한 번 더 합산된다(MC.srv.staffSkillBonus → RpgSkill_Server.powerOf).
//
// ── 캐스팅 규칙 ──────────────────────────────────────────────────
//   · 2026-12-22 (v2) 법사 스킬 "미리 선택 → 우클릭 캐스팅 발동" — 로스트아크 소서리스식 캐스팅:
//       스킬 탭 단축키로 스킬을 고르면(PRIMED) 바로 발동하지 않고 "선택됨" 상태가 된다.
//       그 뒤 우클릭을 유지하면 선택한 스킬이 SKILL_CAST_MS 시간만큼 캐스팅되고, 완료 시 발동한다.
//       선택이 없으면 기존처럼 기본 원소 마법탄(CAST_MS 650ms · 마나 MANA_COST 2)을 캐스팅한다.
//       법사는 RpgSkill_Server 의 자동 우클릭(화염구)·공중 공격(번개) 선발동을 쓰지 않는다 — 우클릭은 항상 캐스팅.
//   · 스킬별 캐스팅 시간(기본값): 화염구 600 · 번개 700 · 빙결 창 750 · 유성 낙하 1000 · 천벌의 뇌우 1200ms.
//     무기 등급(common 0 · uncommon -25 · rare -70 · epic -100ms)과 민첩(1당 3ms, 최대 -120ms)으로 단축하며
//     항상 SKILL_CAST_MS_MIN(400) ~ SKILL_CAST_MS_MAX(1400) 안. (기본 마법탄은 CAST_MS_MIN 450 ~ CAST_MS_MAX 800)
//   · 캐스팅 중에는 선택한 스킬의 원소색으로 발밑 마법진·응축 파티클·차징 사운드가 빛난다(큰 캐스팅은 마법진이 커지고 빨라짐).
//   · 마나: 기본 마법탄 MANA_COST(2), 스킬은 각 스킬의 manaCost. 완료 시에만 차감되며 취소 시 미소모.
//   · 선택 해제: 같은 스킬 키 다시 · 무기 교체 · GUI 열림 · 차원 이동 · 사망 · 발동 완료.
//   · 이전 규칙: 우클릭 시작 → CAST_MS(650ms = 13틱) 캐스팅 → 완료 시 자동 발사(22블록 라인트레이스 마법탄).
//     무기 등급(common 0 · uncommon -25 · rare -70 · epic -100ms)과 민첩(1당 3ms, 최대 -120ms)으로
//     살짝 빨라진다 — 항상 CAST_MS_MIN(450) ~ CAST_MS_MAX(800) 안.
//   · 마나 소모 2 (2026-12-22 밸런스: 8 → 2). 시작 시 부족하면 시작 거부 + 액션바 안내 + 쿨타임 FAIL_CD_MS(350ms).
//     캐스팅이 취소되면 마나는 소모하지 않는다(완료 시점에만 차감).
//   · 우클릭을 완료 전에 떼거나(GUI 열림·무기 교체·사망·차원 이동·거리 급변) 캐스팅이 깨지면 안전 취소.
//
// ── 피해 공식 ────────────────────────────────────────────────────
//   지팡이 공격력(staffAttackOf) = 지팡이 무기 공격력(커스텀 지팡이 atk / 기본 mage_staff 1.0)
//                                 + 법사 직업 지팡이 보정(4) + 레벨 곡선(RpgLevel.weaponCurveBonus)
//   캐스팅 마법탄 = (CAST_BASE_COEF 0.6 + 지팡이 공격력 × 1.5) × (법사 직업 계수 63/70)
//                   × (1 + (실효 민첩 × 0.3 + 실효 행운 × 0.6) / 100)
//     ※ 이 서버엔 지능 스탯이 없다 — RpgSkill.JOB_COEF.mage 의 스탯 계수(agi 0.3 · luk 0.6)를
//       읽어 "지능/스탯 보정" 몫으로 쓴다(스탯 0이면 ×1.0).
//     ※ 2026-12-22 밸런스 조정: MANA_COST 8→2 · CAST_BASE_COEF 1.2→0.6 · CAST_STAFF_MULT 1.15→1.5 ·
//       AGI_MS_PER_POINT 2→3 · 희귀/전설 등급 캐스팅 단축 50/75→70/100ms · 법사 스탯 계수 0.15/0.35→0.3/0.6.
//       조정 전에는 마나 소모 8(650ms마다 12.3/초)로 회복 2/초 대비 지속 마나가 크게 부족해 60초 지속 DPS 가 20% 수준이었다.
//       자세한 전후 수치는 docs/rpg-balance.md.
//   법사 스킬 5종    = 기존 RpgSkill.skillPower(...) + 지팡이 공격력 ÷ 연타 수(strikes)
//                      → fireball · lightning · frost_lance · meteor_fall · thunder_storm 모두 지팡이 공격력이 확실히 붙는다.
//
// ── 채널 (양방향) ────────────────────────────────────────────────
//   'rrpg:magecast'
//     서버 → 클라  { act:'start', ms, total, el, elEn, c1, c2, item, skill, skillName, isSkill, mana }
//                  { act:'end', result:'fire'|'cancel', reason, hit, dmg, skill }
//                  { act:'fail', reason:'mana'|'cooldown'|'locked'|'blocked'|'target'|'busy', ms, skill, name, text }
//                  { act:'prime', skill, name, el, elEn, c1, c2, ms }   스킬이 선택됨(프라이밍)
//                  { act:'unprime', reason }                             선택 해제(같은 키·무기·사망·차원·GUI·발동)
//     클라 → 서버  { act:'release' }  우클릭을 뗐다(캐스팅 중이면 취소)
//                  { act:'gui' }      GUI/화면이 열렸다(캐스팅 중이면 취소 · 선택 상태도 해제)
//
//   ※ startup 파일이라 바꾸면 게임을 "재시작"해야 적용됩니다.
//   Rhino 규칙: var 만 · 화살표 함수/템플릿 금지 · 블록 안 var 금지.
global.RpgMageCast = (function () {
  var VERSION = 1
  var DIM = 'kubejs:rrpg'
  var CH = 'rrpg:magecast'

  // ── 캐스팅 기본값 ────────────────────────────────────────────────
  var CAST_MS = 650
  var CAST_TICKS = 13
  var CAST_MS_MIN = 450
  var CAST_MS_MAX = 800
  // ── 스킬별 캐스팅 시간 (ms, 기본값) — 2026-12-22 스킬 선택 → 우클릭 캐스팅 ──
  var SKILL_CAST_MS = { fireball: 600, lightning: 700, frost_lance: 750, meteor_fall: 1000, thunder_storm: 1200 }
  var SKILL_CAST_MS_MIN = 400
  var SKILL_CAST_MS_MAX = 1400
  var MAGE_SKILL_IDS = ['fireball', 'lightning', 'frost_lance', 'meteor_fall', 'thunder_storm']
  // 마도서 트리 id 접미사 — RpgMageStyle_Shared_v1.js 와 같은 값(fireball_tome · … · thunder_storm_tome)
  var TOME_SUFFIX = '_tome'
  // 선택한 스킬이 캐스팅할 때 빚나는 원소 — 스킬 고유 원소(없으면 지팡이 원소를 그대로 쓴다)
  var SKILL_ELEMENT = {
    fireball: 'fire', lightning: 'thunder', frost_lance: 'ice', meteor_fall: 'fire', thunder_storm: 'thunder',
    fireball_tome: 'fire', lightning_tome: 'thunder', frost_lance_tome: 'ice', meteor_fall_tome: 'arcane', thunder_storm_tome: 'arcane'
  }
  // 큰 캐스팅(유성 낙하 · 천벌의 뇌우) — 발밑 마법진이 진행률에 따라 커지고 빨라진다
  var BIG_CAST_IDS = { meteor_fall: 1, thunder_storm: 1 }
  var BIG_CAST_IDS_LIST = ['meteor_fall', 'thunder_storm']
  var MANA_COST = 2
  var FAIL_CD_MS = 350
  var MSG_NO_MELEE = '§b법사는 평타 대신 마법을 시전해요.'
  var MELEE_MSG_MS = 1500
  var RANGE = 22
  var HIT_RADIUS = 0.9
  var MAX_CAST_MOVE = 6.0
  var MAX_TICK_MOVE = 1.5
  var VFX_RADIUS = 24
  var RARITY_CAST_REDUCTION = { common: 0, uncommon: 25, rare: 70, epic: 100 }
  var AGI_MS_PER_POINT = 3
  var AGI_MS_MAX = 120

  // ── 피해 계수 ────────────────────────────────────────────────────
  var CAST_BASE_COEF = 0.6
  var CAST_STAFF_MULT = 1.5
  var SKILL_STAFF_MULT = 1.0
  var BASE_P = 70
  var MAGE_P_FALLBACK = 63
  var MAGE_WEAPON_BONUS_FALLBACK = 4
  var STAFF_ATK_FALLBACK = 1.0
  var STAT_COEF_FALLBACK = { agi: 0.3, luk: 0.6 }

  // ── 원소 11종 — rgb(0~1) 은 DustParticleOptions 색, hex 는 클라 캐스팅 바 색(0xRRGGBB) ──
  //   fallback: Dust 로딩 실패 시 쓰는 바닐라 ParticleTypes 이름 / hitSound: 발사 착탄음
  var ELEMENTS = {
    arcane: { id: 'arcane', name: '마력', en: 'Arcane', rgb: [0.62, 0.42, 1.0], rgb2: [0.89, 0.80, 1.0], hex: 0x9E6BFF, hex2: 0xE3CCFF, fallback: 'ENCHANTED_HIT', hitSound: 'ENTITY_ILLUSIONER_CAST_SPELL' },
    wind: { id: 'wind', name: '바람', en: 'Anemo', rgb: [0.31, 0.89, 0.69], rgb2: [0.80, 1.0, 0.94], hex: 0x4FE3B0, hex2: 0xCCFFF0, fallback: 'CLOUD', hitSound: 'ITEM_TRIDENT_RIPTIDE_2' },
    fire: { id: 'fire', name: '불', en: 'Pyro', rgb: [1.0, 0.48, 0.24], rgb2: [1.0, 0.88, 0.54], hex: 0xFF7A3C, hex2: 0xFFE08A, fallback: 'FLAME', hitSound: 'ENTITY_BLAZE_SHOOT' },
    ice: { id: 'ice', name: '얼음', en: 'Cryo', rgb: [0.56, 0.85, 1.0], rgb2: [0.94, 0.99, 1.0], hex: 0x8FD8FF, hex2: 0xF0FCFF, fallback: 'SNOWFLAKE', hitSound: 'BLOCK_GLASS_BREAK' },
    water: { id: 'water', name: '물', en: 'Hydro', rgb: [0.24, 0.55, 1.0], rgb2: [0.72, 0.89, 1.0], hex: 0x3C8CFF, hex2: 0xB8E4FF, fallback: 'GLOW', hitSound: 'ITEM_TRIDENT_RIPTIDE_1' },
    grass: { id: 'grass', name: '풀', en: 'Dendro', rgb: [0.49, 0.91, 0.35], rgb2: [0.92, 1.0, 0.84], hex: 0x7CE85A, hex2: 0xEAFFD6, fallback: 'HAPPY_VILLAGER', hitSound: 'BLOCK_GRASS_BREAK' },
    thunder: { id: 'thunder', name: '번개', en: 'Electro', rgb: [0.69, 0.47, 1.0], rgb2: [0.94, 0.89, 1.0], hex: 0xB078FF, hex2: 0xF0E2FF, fallback: 'ELECTRIC_SPARK', hitSound: 'ENTITY_LIGHTNING_BOLT_THUNDER' },
    rock: { id: 'rock', name: '바위', en: 'Geo', rgb: [0.95, 0.76, 0.31], rgb2: [1.0, 0.95, 0.75], hex: 0xF2C14E, hex2: 0xFFF1C0, fallback: 'CRIT', hitSound: 'BLOCK_STONE_BREAK' },
    abyss: { id: 'abyss', name: '심연', en: 'Abyss', rgb: [0.48, 0.24, 0.78], rgb2: [1.0, 0.36, 0.78], hex: 0x7A3EC8, hex2: 0xFF5CC8, fallback: 'PORTAL', hitSound: 'ENTITY_ENDERMAN_TELEPORT' },
    sky: { id: 'sky', name: '천공', en: 'Celestial', rgb: [1.0, 0.84, 0.42], rgb2: [0.62, 0.85, 1.0], hex: 0xFFD76A, hex2: 0x9FD8FF, fallback: 'END_ROD', hitSound: 'BLOCK_BEACON_ACTIVATE' },
    sakura: { id: 'sakura', name: '벚꽃', en: 'Sakura', rgb: [1.0, 0.56, 0.72], rgb2: [1.0, 0.89, 0.94], hex: 0xFF8FB8, hex2: 0xFFE4F0, fallback: 'CHERRY_LEAVES', hitSound: 'BLOCK_NOTE_BLOCK_CHIME' }
  }
  var DEFAULT_ELEMENT = 'arcane'

  // ── 법사 지팡이 11종 — 기본 지팡이(kubejs:mage_staff) + 커스텀 RPG 법사 무기 10종 ──
  //   atk 는 RpgCustomWeapons 가 있으면 그 표의 atk 를 읽는다(단일 출처) — 아래 atk 는 폴백.
  //   rarity 는 캐스팅 시간 단축용 등급 표(기본 지팡이는 common = 기본 650ms).
  var STAFFS = {
    'kubejs:mage_staff': { name: '법사 지팡이', el: 'arcane', rarity: 'common', atk: 1.0 },
    'kubejs:breeze_staff': { name: '서풍의 지팡이', el: 'wind', rarity: 'common', atk: 2.2 },
    'kubejs:ember_staff': { name: '불씨의 완드', el: 'fire', rarity: 'common', atk: 2.5 },
    'kubejs:frost_staff': { name: '서리 결정 지팡이', el: 'ice', rarity: 'uncommon', atk: 3.2 },
    'kubejs:tide_staff': { name: '파도울림 지팡이', el: 'water', rarity: 'uncommon', atk: 3.4 },
    'kubejs:bloom_staff': { name: '풀잎의 지팡이', el: 'grass', rarity: 'uncommon', atk: 3.3 },
    'kubejs:thunder_staff': { name: '뇌전의 지팡이', el: 'thunder', rarity: 'rare', atk: 4.2 },
    'kubejs:geo_staff': { name: '반암의 지팡이', el: 'rock', rarity: 'rare', atk: 4.5 },
    'kubejs:abyss_staff': { name: '심연의 지팡이', el: 'abyss', rarity: 'rare', atk: 4.6 },
    'kubejs:skyward_atlas': { name: '천공의 두루마리', el: 'sky', rarity: 'epic', atk: 5.2 },
    'kubejs:kagura_staff': { name: '카구라의 진의', el: 'sakura', rarity: 'epic', atk: 5.5 }
  }
  var STAFF_IDS = ['kubejs:mage_staff', 'kubejs:breeze_staff', 'kubejs:ember_staff',
    'kubejs:frost_staff', 'kubejs:tide_staff', 'kubejs:bloom_staff', 'kubejs:thunder_staff',
    'kubejs:geo_staff', 'kubejs:abyss_staff', 'kubejs:skyward_atlas', 'kubejs:kagura_staff']

  function round2(v) { return Math.round(Number(v) * 100) / 100 }
  function round4(v) { return Math.round(Number(v) * 10000) / 10000 }
  function normId(itemId) {
    if (itemId === undefined || itemId === null) return ''
    return String(itemId).trim()
  }
  function globalOf() { return (typeof global !== 'undefined' && global) ? global : null }
  function customWeaponOf(id) {
    try {
      var G = globalOf()
      var C = G ? G.RpgCustomWeapons : null
      if (C && typeof C.weaponOf === 'function') return C.weaponOf(id)
    } catch (e) {}
    return null
  }

  // ── 지팡이 판정 ─────────────────────────────────────────────────
  //   아이템ID → { itemId, name, el, element, atk, rarity, known } | null
  //   표의 11종이 아니어도 RpgWeapon 분류가 법사(mage) 전용인 모드 지팡이는 마력(arcane) 지팡이로 허용한다.
  function staffOf(itemId) {
    var id = normId(itemId)
    if (!id) return null
    var entry = STAFFS[id]
    if (entry) {
      var el = ELEMENTS[entry.el] || ELEMENTS[DEFAULT_ELEMENT]
      return {
        itemId: id, name: entry.name, el: el.id, element: el,
        atk: weaponAtkOf(id), rarity: rarityOf(id), known: true
      }
    }
    try {
      var G = globalOf()
      var W = G ? G.RpgWeapon : null
      if (W && typeof W.jobOfItem === 'function' && W.jobOfItem(id) === 'mage') {
        var arcane = ELEMENTS[DEFAULT_ELEMENT]
        return {
          itemId: id, name: String(id), el: arcane.id, element: arcane,
          atk: weaponAtkOf(id), rarity: 'common', known: false
        }
      }
    } catch (e2) {}
    return null
  }
  function isMageStaff(itemId) { return !!staffOf(itemId) }
  function elementOf(itemId) {
    var s = staffOf(itemId)
    return s ? s.element : null
  }
  function elementById(elId) {
    return ELEMENTS[String(elId || '')] || null
  }

  // 지팡이 무기 공격력(무기 몫) — 커스텀 지팡이 atk · 기본 mage_staff 1.0 · 모드 지팡이는 RRPG 장비 공식
  function weaponAtkOf(itemId) {
    var id = normId(itemId)
    if (!id) return STAFF_ATK_FALLBACK
    var cw = customWeaponOf(id)
    if (cw) {
      var ca = Number(cw.atk)
      if (isFinite(ca) && ca > 0) return ca
    }
    var entry = STAFFS[id]
    if (entry) {
      var ea = Number(entry.atk)
      if (isFinite(ea) && ea > 0) return ea
    }
    try {
      var G = globalOf()
      var GS = G ? G.RpgGearStats : null
      if (GS && typeof GS.weaponAttack === 'function') {
        var v = Number(GS.weaponAttack(id, null))
        if (isFinite(v) && v > 0) return v
      }
    } catch (e1) {}
    return STAFF_ATK_FALLBACK
  }
  function rarityOf(itemId) {
    var id = normId(itemId)
    var cw = customWeaponOf(id)
    if (cw && cw.rarity) return String(cw.rarity)
    var entry = STAFFS[id]
    if (entry && entry.rarity) return String(entry.rarity)
    return 'common'
  }

  // ── 지팡이 공격력 — 캐스팅 마법탄·법사 스킬 5종이 함께 쓰는 단일 값 ──────────
  //   = 무기 공격력(weaponAtkOf) + 법사 직업 지팡이 보정(RpgJob mage.weaponBonus 4)
  //     + 레벨 곡선(RpgLevel.weaponCurveBonus)
  function staffAttackOf(itemId, level) {
    var w = weaponAtkOf(itemId)
    var bonus = MAGE_WEAPON_BONUS_FALLBACK
    try {
      var G = globalOf()
      var J = G ? G.RpgJob : null
      if (J && typeof J.jobById === 'function') {
        var job = J.jobById('mage')
        if (job && isFinite(Number(job.weaponBonus))) bonus = Number(job.weaponBonus)
      }
    } catch (e0) {}
    var curve = 0
    try {
      var G2 = globalOf()
      var R = G2 ? G2.RpgLevel : null
      if (R && typeof R.weaponCurveBonus === 'function') {
        var cv = Number(R.weaponCurveBonus(level, bonus))
        if (isFinite(cv)) curve = cv
      }
    } catch (e1) {}
    return round2(w + bonus + curve)
  }

  // ── 캐스팅 시간 (ms) — 등급·민첩으로 살짝 빨라짐 · 항상 450~800ms ──────
  function castMsFor(itemId, level, agiRaw) {
    var rarity = rarityOf(itemId)
    var red = RARITY_CAST_REDUCTION[rarity]
    if (red === undefined) red = 0
    var agi = Number(agiRaw) || 0
    try {
      var G = globalOf()
      var R = G ? G.RpgLevel : null
      if (R && typeof R.effectiveStat === 'function') {
        var e = Number(R.effectiveStat(agi, level))
        if (isFinite(e)) agi = e
      }
    } catch (e0) {}
    var agiRed = Math.min(AGI_MS_MAX, Math.max(0, agi * AGI_MS_PER_POINT))
    var ms = CAST_MS - red - agiRed
    if (ms < CAST_MS_MIN) ms = CAST_MS_MIN
    if (ms > CAST_MS_MAX) ms = CAST_MS_MAX
    return Math.round(ms)
  }
  function castTicksFor(ms) {
    var t = Math.round(Number(ms) / 50)
    if (!(t >= 1)) t = 1
    return t
  }

  // ── 스킬별 캐스팅 시간 (ms) — 기본값 + 등급·민첩 단축 · 항상 400~1400ms ──
  //   skillId 가 없거나 법사 스킬이 아니면 기본 마법탄(CAST_MS 650) 기준으로 계산한다.
  //   2026-12-22 지팡이/마도서 분리: RpgMageStyle_Shared_v1.js 가 있으면 그 표(지팡이 750~1250ms · 마도서 450~750ms)를
  //   먼저 읽고, 없으면(옛 QA 컨텍스트) 기존 SKILL_CAST_MS 기본값을 그대로 쓴다.
  function baseSkillIdOf(skillId) {
    var s = String(skillId || '')
    if (s.length > TOME_SUFFIX.length && s.substring(s.length - TOME_SUFFIX.length) === TOME_SUFFIX) {
      return s.substring(0, s.length - TOME_SUFFIX.length)
    }
    return s
  }
  function skillCastBaseMs(skillId, itemId) {
    var sid = String(skillId || '')
    if (sid) {
      try {
        var G = globalOf()
        var MS = G ? G.RpgMageStyle : null
        if (MS && typeof MS.castBaseMsOf === 'function') {
          var v = Number(MS.castBaseMsOf(sid, itemId))
          if (isFinite(v) && v > 0) return v
        }
      } catch (eMS) {}
    }
    var ms = SKILL_CAST_MS[baseSkillIdOf(sid)]
    if (ms === undefined) ms = CAST_MS
    return ms
  }
  function skillCastMsFor(skillId, itemId, level, agiRaw) {
    var base = skillCastBaseMs(skillId, itemId)
    var rarity = rarityOf(itemId)
    var red = RARITY_CAST_REDUCTION[rarity]
    if (red === undefined) red = 0
    var agi = Number(agiRaw) || 0
    try {
      var G = globalOf()
      var R = G ? G.RpgLevel : null
      if (R && typeof R.effectiveStat === 'function') {
        var e = Number(R.effectiveStat(agi, level))
        if (isFinite(e)) agi = e
      }
    } catch (e0) {}
    var agiRed = Math.min(AGI_MS_MAX, Math.max(0, agi * AGI_MS_PER_POINT))
    var ms = base - red - agiRed
    if (ms < SKILL_CAST_MS_MIN) ms = SKILL_CAST_MS_MIN
    if (ms > SKILL_CAST_MS_MAX) ms = SKILL_CAST_MS_MAX
    return Math.round(ms)
  }
  function isMageSkillId(skillId) {
    var id = String(skillId || '')
    var b = baseSkillIdOf(id)
    for (var i = 0; i < MAGE_SKILL_IDS.length; i++) {
      if (MAGE_SKILL_IDS[i] === b && (b === id || id.substring(id.length - TOME_SUFFIX.length) === TOME_SUFFIX)) return true
    }
    return false
  }
  function skillElementIdOf(skillId) {
    var id = SKILL_ELEMENT[String(skillId || '')]
    if (id) return String(id)
    return ''
  }
  //   선택한 스킬의 캐스팅 원소 — 스킬 고유 원소, 없으면 지팡이 원소(또는 기본 원소)
  function skillElementOf(skillId, staffItemId) {
    var id = skillElementIdOf(skillId)
    if (id && ELEMENTS[id]) return ELEMENTS[id]
    var st = staffOf(staffItemId)
    if (st && st.element) return st.element
    return ELEMENTS[DEFAULT_ELEMENT]
  }
  function isBigCast(skillId) { return !!BIG_CAST_IDS[String(skillId || '')] }

  // ── 스탯 보정 ────────────────────────────────────────────────────
  //   법사 직업 계수 p/70 (RpgSkill.JOB_COEF.mage.p = 63 → 0.9)
  function mageP() {
    try {
      var G = globalOf()
      var S = G ? G.RpgSkill : null
      if (S && S.JOB_COEF && S.JOB_COEF.mage && S.JOB_COEF.mage.p) {
        var p = Number(S.JOB_COEF.mage.p)
        if (isFinite(p) && p > 0) return p
      }
    } catch (e0) {}
    return MAGE_P_FALLBACK
  }
  function mageBaseP() {
    try {
      var G = globalOf()
      var S = G ? G.RpgSkill : null
      if (S && S.BASE_P) {
        var b = Number(S.BASE_P)
        if (isFinite(b) && b > 0) return b
      }
    } catch (e0) {}
    return BASE_P
  }
  function mageStatMult() { return mageP() / mageBaseP() }
  //   "지능/스탯 보정" — 이 서버엔 지능 스탯이 없어 법사 주스탯(민첩 agi 0.15 · 행운 luk 0.35)의
  //   RpgSkill.JOB_COEF.mage 계수를 그대로 쓴다: 1 + (실효 agi×0.15 + 실효 luk×0.35) / 100
  function statBonusMult(level, agiRaw, lukRaw) {
    var agi = Number(agiRaw) || 0
    var luk = Number(lukRaw) || 0
    var cAgi = STAT_COEF_FALLBACK.agi
    var cLuk = STAT_COEF_FALLBACK.luk
    try {
      var G = globalOf()
      var R = G ? G.RpgLevel : null
      if (R && typeof R.effectiveStat === 'function') {
        var ea = Number(R.effectiveStat(agi, level))
        var el = Number(R.effectiveStat(luk, level))
        if (isFinite(ea)) agi = ea
        if (isFinite(el)) luk = el
      }
    } catch (e0) {}
    try {
      var G2 = globalOf()
      var S = G2 ? G2.RpgSkill : null
      if (S && S.JOB_COEF && S.JOB_COEF.mage) {
        if (S.JOB_COEF.mage.agi !== undefined) cAgi = Number(S.JOB_COEF.mage.agi) || 0
        if (S.JOB_COEF.mage.luk !== undefined) cLuk = Number(S.JOB_COEF.mage.luk) || 0
      }
    } catch (e1) {}
    var m = 1 + (agi * cAgi + luk * cLuk) / 100
    if (!(m > 0.1)) m = 0.1
    return round4(m)
  }

  // ── 캐스팅 마법탄 피해 ────────────────────────────────────────────
  //   (CAST_BASE_COEF + 지팡이 공격력 × 1.15) × 법사 직업 계수(63/70) × 스탯 보정
  function boltDamageOf(itemId, level, agiRaw, lukRaw) {
    var staffAtk = staffAttackOf(itemId, level)
    var base = CAST_BASE_COEF + staffAtk * CAST_STAFF_MULT
    var statMult = statBonusMult(level, agiRaw, lukRaw)
    return round2(base * mageStatMult() * statMult)
  }

  // ── 법사 스킬 5종에 더하는 지팡이 공격력 ─────────────────────────────
  //   1회 시전 총합 = 지팡이 공격력 × SKILL_STAFF_MULT(1.0).
  //   다연타(thunder_storm strikes 5)는 strikes 로 나눠 매 타격에 같은 비율로 붙인다.
  function skillStaffBonusOf(itemId, level, skill) {
    if (!staffOf(itemId)) return 0
    var staffAtk = staffAttackOf(itemId, level)
    var strikes = Math.floor(Number(skill && skill.strikes) || 1)
    if (!(strikes >= 1)) strikes = 1
    return round2(staffAtk * SKILL_STAFF_MULT / strikes)
  }

  // 클라 → 서버 / 서버 → 클라 다리 그릇 — 각 스크립트가 채운다(새 global 키를 만들지 않는다)
  var srv = {}
  var cli = {}

  return {
    VERSION: VERSION,
    DIM: DIM,
    CH: CH,
    CAST_MS: CAST_MS,
    CAST_TICKS: CAST_TICKS,
    CAST_MS_MIN: CAST_MS_MIN,
    CAST_MS_MAX: CAST_MS_MAX,
    SKILL_CAST_MS: SKILL_CAST_MS,
    SKILL_CAST_MS_MIN: SKILL_CAST_MS_MIN,
    SKILL_CAST_MS_MAX: SKILL_CAST_MS_MAX,
    MAGE_SKILL_IDS: MAGE_SKILL_IDS,
    SKILL_ELEMENT: SKILL_ELEMENT,
    BIG_CAST_IDS: BIG_CAST_IDS,
    BIG_CAST_IDS_LIST: BIG_CAST_IDS_LIST,
    MANA_COST: MANA_COST,
    FAIL_CD_MS: FAIL_CD_MS,
    MSG_NO_MELEE: MSG_NO_MELEE,
    MELEE_MSG_MS: MELEE_MSG_MS,
    RANGE: RANGE,
    HIT_RADIUS: HIT_RADIUS,
    MAX_CAST_MOVE: MAX_CAST_MOVE,
    MAX_TICK_MOVE: MAX_TICK_MOVE,
    VFX_RADIUS: VFX_RADIUS,
    RARITY_CAST_REDUCTION: RARITY_CAST_REDUCTION,
    AGI_MS_PER_POINT: AGI_MS_PER_POINT,
    AGI_MS_MAX: AGI_MS_MAX,
    CAST_BASE_COEF: CAST_BASE_COEF,
    CAST_STAFF_MULT: CAST_STAFF_MULT,
    SKILL_STAFF_MULT: SKILL_STAFF_MULT,
    BASE_P: BASE_P,
    MAGE_P_FALLBACK: MAGE_P_FALLBACK,
    MAGE_WEAPON_BONUS_FALLBACK: MAGE_WEAPON_BONUS_FALLBACK,
    DEFAULT_ELEMENT: DEFAULT_ELEMENT,
    ELEMENTS: ELEMENTS,
    STAFFS: STAFFS,
    STAFF_IDS: STAFF_IDS,
    staffOf: staffOf,
    isMageStaff: isMageStaff,
    elementOf: elementOf,
    elementById: elementById,
    weaponAtkOf: weaponAtkOf,
    rarityOf: rarityOf,
    staffAttackOf: staffAttackOf,
    castMsFor: castMsFor,
    castTicksFor: castTicksFor,
    skillCastBaseMs: skillCastBaseMs,
    skillCastMsFor: skillCastMsFor,
    isMageSkillId: isMageSkillId,
    skillElementIdOf: skillElementIdOf,
    skillElementOf: skillElementOf,
    isBigCast: isBigCast,
    mageP: mageP,
    mageBaseP: mageBaseP,
    mageStatMult: mageStatMult,
    statBonusMult: statBonusMult,
    boltDamageOf: boltDamageOf,
    skillStaffBonusOf: skillStaffBonusOf,
    srv: srv,
    cli: cli
  }
})()
