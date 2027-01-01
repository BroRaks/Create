// kubejs/startup_scripts/RpgPotion_Shared_v1.js
// 🧪 RRPG 전투용 체력·마나 물약 8종 — 공용 정의 + 아이템 등록 (추가 7 · 2026-12-22)
//
//   · 하급/중급/상급 체력 물약 3종 · 하급/중급/상급 마나 물약 3종 · 전투 비약 2종(전투·수호).
//   · 우클릭 사용(RpgPotion_Server_v1.js) — RRPG 차원에서만. 즉시 회복 + 짧은 쿨타임 + 소리/파티클.
//   · 쿨타임은 같은 종류끼리 공유한다:
//       체력 물약 12 / 15 / 20초  ·  마나 물약 12 / 15 / 20초  ·  전투 비약 25초
//     (한 종류를 쓰면 그 종류의 쿨타임이 돌아간다 — 저장 키 raks_potion_cd_<heal|mana|tonic>)
//   · 전투 비약: 60초간 공격력 +5(전투의 비약 · 2027-01-01 방어 개편 밸런스로 +3→+5) / 방어력 +8(수호의 비약 · +4→+8).
//   · 16×16 픽셀아트 아이콘 + 모델 + 한국어 툴팁. 제작 레시피 없음.
//
//   ※ startup 파일이라 바꾸면 게임을 "재시작"해야 적용됩니다.
//   Rhino 규칙: var 만 · 화살표 함수/템플릿 금지.
global.RpgPotion = (function () {
  var VERSION = 1
  var DIM = 'kubejs:rrpg'
  var CD_KEY_PREFIX = 'raks_potion_cd_'
  var TONIC_DURATION_MS = 60000
  var TONIC_TICKS = 1200
  var CAT_LABEL = { heal: '체력 물약', mana: '마나 물약', tonic: '전투 비약' }
  var TIER_LABEL = { common: '일반', uncommon: '고급', rare: '희귀', epic: '전설' }
  var TIER_COLOR = { common: '§7', uncommon: '§a', rare: '§b', epic: '§6' }

  // ── RRPG 전용 퀵슬롯 (키 1 = HP 포션 · 키 2 = MP 포션 · 2026-12-22) ──
  //   · 생활 월드에서는 키 1·2 는 핫바 슬롯 전환 그대로 — RRPG 차원(kubejs:rrpg)에서만 동작.
  //   · 클라 → 서버 'rpg:potion_quick' { slot: 1|2 } · 서버 → 클라 'rpg:potion_hud' (쿨타임 동기화)
  //   · 새 단축키를 options.txt · KeyMapping 에 등록하지 않는다(GLFW 키 코드를 직접 감사).
  var CH_QUICK = 'rpg:potion_quick'
  var CH_HUD = 'rpg:potion_hud'
  var QUICK_SLOTS = [
    { slot: 1, cat: 'heal', keyCode: 49, keyLabel: '1', title: 'HP 포션' },
    { slot: 2, cat: 'mana', keyCode: 50, keyLabel: '2', title: 'MP 포션' }
  ]

  // id · base · cat · effect · value · cooldownMs · tier · 이름
  //   effect: hp(체력 회복) · mp(마나 회복) · atk(공격력 +) · armor(방어력 +)
  var POTIONS = [
    { id: 'kubejs:potion_hp_minor', base: 'potion_hp_minor', cat: 'heal', effect: 'hp', value: 8,
      cooldownMs: 12000, cooldownSec: 12, tier: 'common', name: '하급 체력 물약', en: 'Minor Health Potion',
      desc: '붉은 물약이 든 작은 유리병. 상처를 빠르게 덮어 준다.' },
    { id: 'kubejs:potion_hp_mid', base: 'potion_hp_mid', cat: 'heal', effect: 'hp', value: 16,
      cooldownMs: 15000, cooldownSec: 15, tier: 'uncommon', name: '중급 체력 물약', en: 'Health Potion',
      desc: '넉넉한 둥근 병에 담긴 진한 붉은 물약.' },
    { id: 'kubejs:potion_hp_major', base: 'potion_hp_major', cat: 'heal', effect: 'hp', value: 28,
      cooldownMs: 20000, cooldownSec: 20, tier: 'rare', name: '상급 체력 물약', en: 'Major Health Potion',
      desc: '금빛 마개를 두른 제법 고급진 물약. 큰 상처도 메워 준다.' },
    { id: 'kubejs:potion_mp_minor', base: 'potion_mp_minor', cat: 'mana', effect: 'mp', value: 25,
      cooldownMs: 12000, cooldownSec: 12, tier: 'common', name: '하급 마나 물약', en: 'Minor Mana Potion',
      desc: '푸른 물약이 든 작은 유리병. 마나가 잔잔히 차오른다.' },
    { id: 'kubejs:potion_mp_mid', base: 'potion_mp_mid', cat: 'mana', effect: 'mp', value: 45,
      cooldownMs: 15000, cooldownSec: 15, tier: 'uncommon', name: '중급 마나 물약', en: 'Mana Potion',
      desc: '넉넉한 둥근 병에 담긴 짙은 푸른 물약.' },
    { id: 'kubejs:potion_mp_major', base: 'potion_mp_major', cat: 'mana', effect: 'mp', value: 80,
      cooldownMs: 20000, cooldownSec: 20, tier: 'rare', name: '상급 마나 물약', en: 'Major Mana Potion',
      desc: '금빛 마개를 두른 고급 물약. 마나가 크게 차오른다.' },
    { id: 'kubejs:potion_tonic_power', base: 'potion_tonic_power', cat: 'tonic', effect: 'atk', value: 5,
      cooldownMs: 25000, cooldownSec: 25, tier: 'rare', name: '전투의 비약', en: 'Tonic of Battle',
      desc: '60초간 공격력이 +5 오른다. 주황빛이 불꽃처럼 일렁인다.' },
    { id: 'kubejs:potion_tonic_guard', base: 'potion_tonic_guard', cat: 'tonic', effect: 'armor', value: 8,
      cooldownMs: 25000, cooldownSec: 25, tier: 'rare', name: '수호의 비약', en: 'Tonic of Warding',
      desc: '60초간 방어력이 +8 오른다. 옥빛이 방패처럼 번들거린다.' }
  ]

  var BY_ID = {}
  var BY_BASE = {}
  var i
  for (i = 0; i < POTIONS.length; i++) {
    BY_ID[POTIONS[i].id] = POTIONS[i]
    BY_BASE[POTIONS[i].base] = POTIONS[i]
  }
  function normId(itemId) {
    if (itemId === undefined || itemId === null) return ''
    var s = String(itemId).trim()
    if (s.indexOf(':') < 0 && BY_BASE[s]) return 'kubejs:' + s
    return s
  }
  function itemOf(itemId) { return BY_ID[normId(itemId)] || null }
  function isPotion(itemId) { return !!itemOf(itemId) }
  function allIds() {
    var out = []
    var k
    for (k = 0; k < POTIONS.length; k++) out.push(POTIONS[k].id)
    return out
  }
  // 종류별 물약 id — 낮은 등급부터 (하급 → 중급 → 상급). 퀵슬롯 자동 탐색 순서.
  function idsOfCat(cat) {
    var out = []
    var k
    var want = String(cat || '')
    for (k = 0; k < POTIONS.length; k++) {
      if (POTIONS[k].cat === want) out.push(POTIONS[k].id)
    }
    return out
  }
  function quickSlotOfKey(keyCode) {
    var code = Math.floor(Number(keyCode) || 0)
    for (var i = 0; i < QUICK_SLOTS.length; i++) {
      if (QUICK_SLOTS[i].keyCode === code) return QUICK_SLOTS[i]
    }
    return null
  }
  function quickSlot(slot) {
    var n = Math.floor(Number(slot) || 0)
    for (var i = 0; i < QUICK_SLOTS.length; i++) {
      if (QUICK_SLOTS[i].slot === n) return QUICK_SLOTS[i]
    }
    return null
  }
  function catLabel(c) { return CAT_LABEL[String(c || '')] || '' }
  function tierLabel(t) { return TIER_LABEL[String(t || '')] || '' }
  function tierColor(t) { return TIER_COLOR[String(t || '')] || '§f' }
  function cooldownKey(potion) { return CD_KEY_PREFIX + potion.cat }

  // 효과 한 줄 — '체력 8 즉시 회복' / '마나 25 즉시 회복' / '60초간 공격력 +5' / '60초간 방어력 +8'
  function effectText(potion) {
    if (!potion) return ''
    if (potion.effect === 'hp') return '체력 +' + potion.value + ' 즉시 회복'
    if (potion.effect === 'mp') return '마나 +' + potion.value + ' 즉시 회복'
    if (potion.effect === 'atk') return '60초간 공격력 +' + potion.value
    if (potion.effect === 'armor') return '60초간 방어력 +' + potion.value
    return ''
  }
  function tooltipLines(itemId) {
    var p = itemOf(itemId)
    if (!p) return []
    var out = []
    out.push(tierColor(p.tier) + '[' + catLabel(p.cat) + ' · ' + tierLabel(p.tier) + ']§r')
    out.push('§f우클릭: ' + effectText(p))
    out.push('§7쿨타임 ' + p.cooldownSec + '초 §8(' + catLabel(p.cat) + ' 공용 쿨타임)')
    out.push('§8' + p.desc)
    out.push('§8RRPG 차원에서만 사용할 수 있습니다.')
    return out
  }
  function tooltipText(itemId) { return tooltipLines(itemId).join('\n') }

  return {
    VERSION: VERSION,
    DIM: DIM,
    CD_KEY_PREFIX: CD_KEY_PREFIX,
    TONIC_DURATION_MS: TONIC_DURATION_MS,
    TONIC_TICKS: TONIC_TICKS,
    CAT_LABEL: CAT_LABEL,
    TIER_LABEL: TIER_LABEL,
    CH_QUICK: CH_QUICK,
    CH_HUD: CH_HUD,
    QUICK_SLOTS: QUICK_SLOTS,
    POTIONS: POTIONS,
    BY_ID: BY_ID,
    BY_BASE: BY_BASE,
    itemOf: itemOf,
    isPotion: isPotion,
    allIds: allIds,
    idsOfCat: idsOfCat,
    quickSlotOfKey: quickSlotOfKey,
    quickSlot: quickSlot,
    catLabel: catLabel,
    tierLabel: tierLabel,
    tierColor: tierColor,
    cooldownKey: cooldownKey,
    effectText: effectText,
    tooltipLines: tooltipLines,
    tooltipText: tooltipText,
    // 서버(RpgPotion_Server_v1.js)가 quickUse 를, 클라(RpgPotionQuick_Client_v1.js)가 state/counts 를 채운다
    srv: {},
    cli: {}
  }
})()

// ── 물약 아이템 8종 등록 ──────────────────────────────────────────
;(function () {
  var P = (typeof global !== 'undefined' && global) ? global.RpgPotion : null
  if (!P) return
  if (typeof StartupEvents === 'undefined' || !StartupEvents || typeof StartupEvents.registry !== 'function') return
  var TAG = '[RPG물약] '
  try {
    StartupEvents.registry('item', function (event) {
      var ok = 0
      var fails = []
      var i
      for (i = 0; i < P.POTIONS.length; i++) {
        var it = P.POTIONS[i]
        try {
          var b = event.create(it.base)
          try { b.displayName(Text.of(it.name)) } catch (eN1) { try { b.displayName(it.name) } catch (eN2) {} }
          try { b.maxStackSize(16) } catch (eS) {}
          try { b.rarity(it.tier) } catch (eR) {}
          var tip = P.tooltipText(it.id)
          try { b.tooltip(Text.of(tip)) } catch (eT1) { try { b.tooltip(tip) } catch (eT2) {} }
          ok++
        } catch (e1) {
          fails.push(it.base + ': ' + e1)
        }
      }
      console.info(TAG + '전투 물약 ' + ok + '/' + P.POTIONS.length + '종 등록' +
        (fails.length ? ' / 실패 ' + fails.length + '건: ' + fails.join(' | ') : ''))
    })
  } catch (eReg) {
    console.error(TAG + '아이템 등록 이벤트 실패: ' + eReg)
  }
})()
