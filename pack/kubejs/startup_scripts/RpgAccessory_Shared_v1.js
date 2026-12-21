// kubejs/startup_scripts/RpgAccessory_Shared_v1.js
// 💍 RRPG 장신구(반지·목걸이·휘장) 12종 — 공용 정의 + 아이템 등록 (추가 6 · 2026-12-22)
//
//   · Curios(9.6.1) 가 팩에 있어서 장착은 Curios 칸을 그대로 쓴다.
//       반지   → curios:ring     (4종)
//       목걸이 → curios:necklace (4종)
//       휘장   → curios:curio    (4종 — 직업 부적이 쓰는 charm 칸과 겹치지 않게 curio 칸)
//     태그는 data/curios/tags/item/{ring,necklace,curio}.json.
//     인벤토리 오른쪽 장신구(Curios) 패널(Life_Server_v6)에 그대로 뜨고 눌러서 장착/해제한다.
//   · 스탯 6종 — 공격력 · 최대 체력 · 마나 재생/초 · 스킬 쿨타임 감소 · 치명타 확률 · 이동 속도.
//     실제 적용은 server_scripts/RpgAccessory_Server_v1.js 가 RRPG 차원(kubejs:rrpg) 안에서만 한다.
//   · 등급: common(일반) → uncommon(고급) → rare(희귀) → epic(전설). 원신 성유물·장신구 감성을 참고.
//   · 제작 레시피·새 단축키는 없다.
//
//   ※ startup 파일이라 바꾸면 게임을 "재시작"해야 적용됩니다.
//   Rhino 규칙: var 만 · 화살표 함수/템플릿 금지.
global.RpgAccessory = (function () {
  var VERSION = 1
  var DIM = 'kubejs:rrpg'
  var TIER_LABEL = { common: '일반', uncommon: '고급', rare: '희귀', epic: '전설' }
  var TIER_COLOR = { common: '§7', uncommon: '§a', rare: '§b', epic: '§6' }
  var TIER_STARS = { common: '★★★', uncommon: '★★★★', rare: '★★★★★', epic: '★★★★★' }
  var SLOT_LABEL = { ring: '반지', necklace: '목걸이', curio: '휘장' }
  var SLOT_CURIO = { ring: 'ring', necklace: 'necklace', curio: 'curio' }
  // 합산 상한 — 여러 칸에 겹쳐도 폭주하지 않게
  var CAP = { atk: 40, hp: 200, manaRegen: 20, cdr: 0.30, crit: 0.50, speed: 0.30 }
  var STAT_KEYS = ['atk', 'hp', 'manaRegen', 'cdr', 'crit', 'speed']

  // id · base · slot · tier · 한국어/영어 이름 · stats · flavor
  var ITEMS = [
    { id: 'kubejs:ring_coast_copper', base: 'ring_coast_copper', slot: 'ring', tier: 'common',
      name: '구릿빛 해안 반지', en: 'Copper Coast Ring',
      stats: { atk: 1 }, flavor: '구리빛 띠에 푸른 조개빛 보석을 박은 반지.' },
    { id: 'kubejs:ring_ember_band', base: 'ring_ember_band', slot: 'ring', tier: 'uncommon',
      name: '불씨의 반지', en: 'Ember Band Ring',
      stats: { atk: 2, crit: 0.03 }, flavor: '꺼지지 않는 불씨가 홈을 따라 도는 금반지.' },
    { id: 'kubejs:ring_storm_band', base: 'ring_storm_band', slot: 'ring', tier: 'rare',
      name: '폭풍의 반지', en: 'Storm Ring',
      stats: { atk: 3, speed: 0.04 }, flavor: '번개가 칼날처럼 박힌 은빛 반지. 바람이 발을 밀어 준다.' },
    { id: 'kubejs:ring_star_oath', base: 'ring_star_oath', slot: 'ring', tier: 'epic',
      name: '별빛의 서약 반지', en: 'Starlight Oath Ring',
      stats: { atk: 5, crit: 0.06 }, flavor: '별의 서약을 새긴 황금 반지. 별똥별이 손끝에서 반짝인다.' },
    { id: 'kubejs:necklace_green_leaf', base: 'necklace_green_leaf', slot: 'necklace', tier: 'common',
      name: '청엽의 목걸이', en: 'Greenleaf Necklace',
      stats: { hp: 8 }, flavor: '이슬 머금은 잎사귀 펜던트가 달린 가죽 목걸이.' },
    { id: 'kubejs:necklace_dawn', base: 'necklace_dawn', slot: 'necklace', tier: 'uncommon',
      name: '여명의 목걸이', en: 'Dawn Necklace',
      stats: { hp: 16, manaRegen: 1 }, flavor: '동트는 태양을 닮은 호박빛 펜던트.' },
    { id: 'kubejs:necklace_sage', base: 'necklace_sage', slot: 'necklace', tier: 'rare',
      name: '현자의 성유물', en: "Sage's Relic",
      stats: { manaRegen: 2, cdr: 0.05 }, flavor: '푸른 수정에 지혜가 깃든 유물 목걸이.' },
    { id: 'kubejs:necklace_sky', base: 'necklace_sky', slot: 'necklace', tier: 'epic',
      name: '천공의 성유물', en: 'Skyward Relic',
      stats: { hp: 30, manaRegen: 3, cdr: 0.08 }, flavor: '하늘의 날개와 별빛 수정이 어우러진 전설의 유물.' },
    { id: 'kubejs:emblem_coast_guard', base: 'emblem_coast_guard', slot: 'curio', tier: 'common',
      name: '해안 수호 휘장', en: 'Coastguard Emblem',
      stats: { hp: 6 }, flavor: '파도 문양을 새긴 구릿빛 수호 휘장.' },
    { id: 'kubejs:emblem_flame', base: 'emblem_flame', slot: 'curio', tier: 'uncommon',
      name: '화염의 휘장', en: 'Flame Emblem',
      stats: { atk: 1, hp: 8 }, flavor: '불꽃 문양이 타오르는 붉은 휘장.' },
    { id: 'kubejs:emblem_storm', base: 'emblem_storm', slot: 'curio', tier: 'rare',
      name: '폭풍의 휘장', en: 'Storm Emblem',
      stats: { crit: 0.04, cdr: 0.04 }, flavor: '번개와 바람이 교차하는 푸른 휘장.' },
    { id: 'kubejs:emblem_celestial', base: 'emblem_celestial', slot: 'curio', tier: 'epic',
      name: '천공의 휘장', en: 'Celestial Emblem',
      stats: { atk: 3, hp: 15, cdr: 0.06 }, flavor: '별과 날개가 빛나는 황금빛 천공 휘장.' }
  ]

  var BY_ID = {}
  var BY_BASE = {}
  var i
  for (i = 0; i < ITEMS.length; i++) {
    BY_ID[ITEMS[i].id] = ITEMS[i]
    BY_BASE[ITEMS[i].base] = ITEMS[i]
  }

  function normId(itemId) {
    if (itemId === undefined || itemId === null) return ''
    var s = String(itemId).trim()
    if (s.indexOf(':') < 0 && BY_BASE[s]) return 'kubejs:' + s
    return s
  }
  function itemOf(itemId) {
    var id = normId(itemId)
    return BY_ID[id] || null
  }
  function isAccessory(itemId) { return !!itemOf(itemId) }
  function allIds() {
    var out = []
    var k
    for (k = 0; k < ITEMS.length; k++) out.push(ITEMS[k].id)
    return out
  }
  function listForSlot(slot) {
    var out = []
    var k
    for (k = 0; k < ITEMS.length; k++) if (ITEMS[k].slot === String(slot || '')) out.push(ITEMS[k])
    return out
  }
  function tierLabel(t) { return TIER_LABEL[String(t || '')] || '' }
  function tierColor(t) { return TIER_COLOR[String(t || '')] || '§f' }
  function tierStars(t) { return TIER_STARS[String(t || '')] || '' }
  function slotLabel(s) { return SLOT_LABEL[String(s || '')] || String(s || '') }

  // 스탯 한 줄 문구 — 예) '공격력 +2', '치명타 확률 +3%', '스킬 쿨타임 -5%'
  function statText(key, val) {
    var v = Number(val) || 0
    if (v === 0) return ''
    if (key === 'atk') return '공격력 +' + r1(v)
    if (key === 'hp') return '최대 체력 +' + r1(v)
    if (key === 'manaRegen') return '마나 재생 +' + r1(v) + '/초'
    if (key === 'cdr') return '스킬 쿨타임 -' + r1(v * 100) + '%'
    if (key === 'crit') return '치명타 확률 +' + r1(v * 100) + '%'
    if (key === 'speed') return '이동 속도 +' + r1(v * 100) + '%'
    return ''
  }
  function r1(n) {
    var v = Math.round(Number(n) * 10) / 10
    return String(v)
  }
  // 아이템 한 줄 요약 — '공격력 +2 · 치명타 확률 +3%'
  function statsLine(item) {
    if (!item) return ''
    var out = []
    var k
    for (k = 0; k < STAT_KEYS.length; k++) {
      var key = STAT_KEYS[k]
      if (item.stats && item.stats[key]) {
        var t = statText(key, item.stats[key])
        if (t) out.push(t)
      }
    }
    return out.join(' · ')
  }
  // 툴팁 줄 목록
  function tooltipLines(itemId) {
    var it = itemOf(itemId)
    if (!it) return []
    var out = []
    out.push(tierColor(it.tier) + '[' + slotLabel(it.slot) + ' · ' + tierLabel(it.tier) + ' ' + tierStars(it.tier) + ']§r')
    var k
    for (k = 0; k < STAT_KEYS.length; k++) {
      var key = STAT_KEYS[k]
      if (it.stats && it.stats[key]) {
        var t = statText(key, it.stats[key])
        if (t) out.push('§f' + t)
      }
    }
    out.push('§7' + it.flavor)
    out.push('§8' + slotLabel(it.slot) + ' 칸에 장착 (인벤토리 오른쪽 장신구 패널) · RRPG 차원에서만 적용')
    return out
  }
  function tooltipText(itemId) {
    return tooltipLines(itemId).join('\n')
  }

  // 장착 목록(아이템 id 배열) → 합산 스탯 + 장착 목록
  function totalsFrom(equippedIds) {
    var t = { atk: 0, hp: 0, manaRegen: 0, cdr: 0, crit: 0, speed: 0, count: 0, items: [] }
    if (!equippedIds || !equippedIds.length) return t
    var k, j
    for (k = 0; k < equippedIds.length; k++) {
      var it = itemOf(equippedIds[k])
      if (!it) continue
      t.count++
      t.items.push(it)
      for (j = 0; j < STAT_KEYS.length; j++) {
        var key = STAT_KEYS[j]
        var v = it.stats && it.stats[key] ? Number(it.stats[key]) : 0
        if (v) t[key] = (t[key] || 0) + v
      }
    }
    for (j = 0; j < STAT_KEYS.length; j++) {
      var key2 = STAT_KEYS[j]
      if (CAP[key2] !== undefined && t[key2] > CAP[key2]) t[key2] = CAP[key2]
    }
    t.atk = Math.round(t.atk * 100) / 100
    t.hp = Math.round(t.hp * 100) / 100
    t.manaRegen = Math.round(t.manaRegen * 100) / 100
    t.cdr = Math.round(t.cdr * 1000) / 1000
    t.crit = Math.round(t.crit * 1000) / 1000
    t.speed = Math.round(t.speed * 1000) / 1000
    return t
  }
  // 합산 스탯 → 한 줄 문구 목록
  function totalsLines(t) {
    var out = []
    if (!t || !t.count) return out
    var k
    for (k = 0; k < STAT_KEYS.length; k++) {
      var key = STAT_KEYS[k]
      if (t[key]) {
        var s = statText(key, t[key])
        if (s) out.push(s)
      }
    }
    return out
  }

  return {
    VERSION: VERSION,
    DIM: DIM,
    TIER_LABEL: TIER_LABEL,
    SLOT_LABEL: SLOT_LABEL,
    SLOT_CURIO: SLOT_CURIO,
    CAP: CAP,
    STAT_KEYS: STAT_KEYS,
    ITEMS: ITEMS,
    BY_ID: BY_ID,
    BY_BASE: BY_BASE,
    itemOf: itemOf,
    isAccessory: isAccessory,
    allIds: allIds,
    listForSlot: listForSlot,
    tierLabel: tierLabel,
    tierColor: tierColor,
    tierStars: tierStars,
    slotLabel: slotLabel,
    statText: statText,
    statsLine: statsLine,
    tooltipLines: tooltipLines,
    tooltipText: tooltipText,
    totalsFrom: totalsFrom,
    totalsLines: totalsLines
  }
})()

// ── 장신구 아이템 12종 등록 ───────────────────────────────────────
;(function () {
  var A = (typeof global !== 'undefined' && global) ? global.RpgAccessory : null
  if (!A) return
  if (typeof StartupEvents === 'undefined' || !StartupEvents || typeof StartupEvents.registry !== 'function') return
  var TAG = '[RPG장신구] '
  try {
    StartupEvents.registry('item', function (event) {
      var ok = 0
      var fails = []
      var i
      for (i = 0; i < A.ITEMS.length; i++) {
        var it = A.ITEMS[i]
        try {
          var b = event.create(it.base)
          try { b.displayName(Text.of(it.name)) } catch (eN1) { try { b.displayName(it.name) } catch (eN2) {} }
          try { b.maxStackSize(1) } catch (eS) {}
          try { b.rarity(it.tier) } catch (eR) {}
          var tip = A.tooltipText(it.id)
          try { b.tooltip(Text.of(tip)) } catch (eT1) { try { b.tooltip(tip) } catch (eT2) {} }
          ok++
        } catch (e1) {
          fails.push(it.base + ': ' + e1)
        }
      }
      console.info(TAG + '장신구 ' + ok + '/' + A.ITEMS.length + '종 등록' +
        (fails.length ? ' / 실패 ' + fails.length + '건: ' + fails.join(' | ') : ''))
    })
  } catch (eReg) {
    console.error(TAG + '아이템 등록 이벤트 실패: ' + eReg)
  }
})()
