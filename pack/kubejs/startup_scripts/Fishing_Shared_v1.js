// kubejs/startup_scripts/Fishing_Shared_v1.js
// 🎣 커스텀 낚시 — 물고기 22종 · 5등급 · 랜덤 크기/무게 · 타이밍 텐션 미니게임 공용 표 (v1 · 2026-12-25 22종·새 확률)
//
// ── 무엇 ─────────────────────────────────────────────────────────
//   · 낚시로 잡히는 커스텀 물고기 22종(일반 5 · 고급 6 · 희귀 5 · 전설 4 · 신화 2)의 단일 표다.
//     v5에서 황새치(fish_swordfish · 전설 · 바다)와 상어(fish_shark · 신화 · 바다)가 정식 등급으로 편입됐다.
//   · 등급 확률: 일반 70% · 고급 25% · 희귀 3.5% · 전설 1.3% · 신화 0.2% (weight 합 100.0)
//     (행운의 바다 인챈트 Luck of the Sea 레벨만큼 고등급 확률을 조금 올린다)
//   · 어종마다 고유 크기(cm)·무게(kg) 범위와 기본 판매가·서식 힌트(민물/바다/전역/밤/비)가 있다.
//   · 크기/무게는 거듭제곱 치우침(SKEW 1.6)이라 대부분 작게, 가끔 아주 크게 나온다.
//   · 대어/월척 판정: sizeRatio·weightRatio 중 큰 값이 TIER_BIG(0.878) 이상 = 대어(상위 15%),
//     TIER_WHALE(0.976) 이상 = 월척(상위 3%) — 값은 20만 회 시뮬레이션으로 맞췄다.
//   · 판매가 = 기본가 × 등급계수 × (0.62 + 0.38 × 크기·무게 평균 비율)
//     → 일반 150~400 · 고급 500~1,200 · 희귀 1,800~4,500 · 전설 10,000~25,000 · 신화 60,000~120,000원 안.
//   · 타이밍 미니게임: 서버·클라가 같은 markerPos(round, elapsedMs) 식으로 마커 위치를 계산한다.
//     서버는 패킷 도착 시각(서버 시계)으로만 판정하고, 클라이언트가 보낸 결과 문자열은 믿지 않는다.
//   · 아이템 등록: kubejs:fish_<base> 22종 (maxStackSize 1) · 텍스처/모델은 assets/kubejs/.../fish_*.png
//   · 3D 표시(raks_mobs): 손에 들면 fish_size(cm) 실제 크기 비례 3D 모델, 우클릭 자랑은 양손 번쩍 6초.
//
//   ※ startup 파일이라 바꾸면 게임을 "재시작"해야 적용됩니다.
//   Rhino 규칙: var 만 · 화살표 함수/템플릿 금지.
global.FishingCore = (function () {
  var VERSION = 1
  var SKEW = 1.6
  var TIER_BIG = 0.878
  var TIER_WHALE = 0.976

  var TIER_LABEL = { normal: '일반', big: '대어', whale: '월척' }
  var TIER_COLOR = { normal: '§7', big: '§a', whale: '§6§l' }
  var TIER_PCT = { normal: '', big: '상위 15%', whale: '상위 3%' }
  var HABITAT_LABEL = { fresh: '민물', sea: '바다', any: '전역', night: '밤 · 민물', rain: '비 · 전역' }
  var GRADE_TAG = { common: '§f', uncommon: '§a', rare: '§b', legendary: '§6', mythic: '§d§l' }

  // ── 5등급 ───────────────────────────────────────────────────────
  //   diff: 타이밍 미니게임 난이도
  //     rounds      맞춰 눌러야 하는 횟수
  //     period      마커가 좌→우→좌 한 바퀴 도는 시간(ms) — 작을수록 빠름
  //     zoneHalf    성공 구간(초록) 반폭 (0~1, 막대 전체 기준)
  //     perfectHalf 완벽 구간(금빛) 반폭
  //     timeLimit   한 라운드 제한 시간(ms) — 넘기면 도망
  //     wobble      변칙 흔들림 진폭 (전설·신화는 궤도가 흔들림)
  //     wobbleFreq  변칙 흔들림 주기
  var GRADES = [
    {
      id: 'common', name: '일반', weight: 70, mult: 1.0, rarity: 'common', color: '§f', hex: (0xFFF4F1EA | 0),
      priceMin: 150, priceMax: 400,
      hint: '평범한 입질이다. 차분히 맞춰 보자.',
      diff: { rounds: 3, period: 1500, zoneHalf: 0.16, perfectHalf: 0.085, timeLimit: 2600, wobble: 0, wobbleFreq: 0 }
    },
    {
      id: 'uncommon', name: '고급', weight: 25, mult: 1.15, rarity: 'uncommon', color: '§a', hex: (0xFF8CE99A | 0),
      priceMin: 500, priceMax: 1200,
      hint: '제법 묵직한 한 마리! 타이밍을 노려라.',
      diff: { rounds: 3, period: 1350, zoneHalf: 0.14, perfectHalf: 0.072, timeLimit: 2300, wobble: 0.02, wobbleFreq: 2 }
    },
    {
      id: 'rare', name: '희귀', weight: 3.5, mult: 1.35, rarity: 'rare', color: '§b', hex: (0xFF74D6F2 | 0),
      priceMin: 1800, priceMax: 4500,
      hint: '희귀한 기운이 느껴진다! 놓치지 마라.',
      diff: { rounds: 4, period: 1150, zoneHalf: 0.115, perfectHalf: 0.058, timeLimit: 2000, wobble: 0.05, wobbleFreq: 2 }
    },
    {
      id: 'legendary', name: '전설', weight: 1.3, mult: 1.7, rarity: 'epic', color: '§6', hex: (0xFFFFD257 | 0),
      priceMin: 10000, priceMax: 25000,
      hint: '전설급 입질!! 손끝에 힘을 빼고 집중!',
      diff: { rounds: 4, period: 980, zoneHalf: 0.095, perfectHalf: 0.048, timeLimit: 1750, wobble: 0.10, wobbleFreq: 3 }
    },
    {
      id: 'mythic', name: '신화', weight: 0.2, mult: 2.2, rarity: 'epic', color: '§d', hex: (0xFFF2A6FF | 0),
      priceMin: 60000, priceMax: 120000,
      hint: '신화급 입질!! 용왕의 기운이 물 위로 번진다!',
      diff: { rounds: 5, period: 820, zoneHalf: 0.075, perfectHalf: 0.038, timeLimit: 1500, wobble: 0.14, wobbleFreq: 4 }
    }
  ]
  var GRADE_BY_ID = {}
  var gi
  for (gi = 0; gi < GRADES.length; gi++) GRADE_BY_ID[GRADES[gi].id] = GRADES[gi]

  // ── 물고기 22종 ─────────────────────────────────────────────────
  //   basePrice × 등급.mult 이 그 어종의 최대 판매가(크기·무게 100%일 때)가 되도록 맞췄다.
  var FISH = [
    // 일반 (70%)
    { base: 'fish_crucian', id: 'kubejs:fish_crucian', name: '붕어', en: 'Crucian Carp', grade: 'common', habitat: 'fresh', sizeMin: 8.0, sizeMax: 45.0, weightMin: 0.05, weightMax: 2.2, basePrice: 350, desc: '민물 어디에나 있는 익숙한 붕어.' },
    { base: 'fish_minnow', id: 'kubejs:fish_minnow', name: '피라미', en: 'Minnow', grade: 'common', habitat: 'fresh', sizeMin: 3.5, sizeMax: 16.0, weightMin: 0.01, weightMax: 0.12, basePrice: 250, desc: '맑은 냇물을 재빠르게 오가는 작은 물고기.' },
    { base: 'fish_anchovy', id: 'kubejs:fish_anchovy', name: '멸치', en: 'Anchovy', grade: 'common', habitat: 'sea', sizeMin: 4.0, sizeMax: 18.0, weightMin: 0.01, weightMax: 0.10, basePrice: 270, desc: '바다 떼를 이루어 헤엄치는 은빛 멸치.' },
    { base: 'fish_mackerel', id: 'kubejs:fish_mackerel', name: '고등어', en: 'Mackerel', grade: 'common', habitat: 'sea', sizeMin: 15.0, sizeMax: 45.0, weightMin: 0.15, weightMax: 1.8, basePrice: 400, desc: '등줄무늬가 선명한 바다의 대표 생선.' },
    { base: 'fish_goby', id: 'kubejs:fish_goby', name: '망둥어', en: 'Goby', grade: 'common', habitat: 'fresh', sizeMin: 5.0, sizeMax: 22.0, weightMin: 0.02, weightMax: 0.35, basePrice: 310, desc: '갯가·강어귀 바닥을 기어다니는 망둥어.' },
    // 고급 (25%)
    { base: 'fish_carp', id: 'kubejs:fish_carp', name: '잉어', en: 'Carp', grade: 'uncommon', habitat: 'fresh', sizeMin: 20.0, sizeMax: 90.0, weightMin: 0.5, weightMax: 14.0, basePrice: 1000, desc: '힘 좋은 민물의 왕. 수염이 두 쌍이다.' },
    { base: 'fish_trout', id: 'kubejs:fish_trout', name: '송어', en: 'Trout', grade: 'uncommon', habitat: 'fresh', sizeMin: 18.0, sizeMax: 75.0, weightMin: 0.3, weightMax: 7.5, basePrice: 870, desc: '차가운 물살을 좋아하는 무지개 송어.' },
    { base: 'fish_bream', id: 'kubejs:fish_bream', name: '도미', en: 'Sea Bream', grade: 'uncommon', habitat: 'sea', sizeMin: 18.0, sizeMax: 70.0, weightMin: 0.4, weightMax: 6.0, basePrice: 1043, desc: '붉은빛 몸통이 고급스러운 바다 도미.' },
    { base: 'fish_seabass', id: 'kubejs:fish_seabass', name: '농어', en: 'Sea Bass', grade: 'uncommon', habitat: 'fresh', sizeMin: 20.0, sizeMax: 85.0, weightMin: 0.5, weightMax: 9.0, basePrice: 939, desc: '강어귀와 바다를 오가는 은빛 농어.' },
    { base: 'fish_rockfish', id: 'kubejs:fish_rockfish', name: '우럭', en: 'Rockfish', grade: 'uncommon', habitat: 'sea', sizeMin: 12.0, sizeMax: 55.0, weightMin: 0.2, weightMax: 3.5, basePrice: 748, desc: '바위틈에 숨는 씩씩한 바다 우럭.' },
    { base: 'fish_squid', id: 'kubejs:fish_squid', name: '오징어', en: 'Squid', grade: 'uncommon', habitat: 'sea', sizeMin: 15.0, sizeMax: 60.0, weightMin: 0.2, weightMax: 4.0, basePrice: 826, desc: '먹물을 뿜고 도망치는 야행성 오징어.' },
    // 희귀 (3.5%)
    { base: 'fish_king_salmon', id: 'kubejs:fish_king_salmon', name: '연어킹', en: 'King Salmon', grade: 'rare', habitat: 'fresh', sizeMin: 50.0, sizeMax: 140.0, weightMin: 2.0, weightMax: 35.0, basePrice: 2444, desc: '폭포를 거슬러 오르는 거대한 강의 제왕.' },
    { base: 'fish_tuna', id: 'kubejs:fish_tuna', name: '참치', en: 'Tuna', grade: 'rare', habitat: 'sea', sizeMin: 60.0, sizeMax: 250.0, weightMin: 5.0, weightMax: 180.0, basePrice: 3333, desc: '먼바다를 가르는 육중한 대형 어종.' },
    { base: 'fish_pufferfish', id: 'kubejs:fish_pufferfish', name: '복어', en: 'Pufferfish', grade: 'rare', habitat: 'sea', sizeMin: 12.0, sizeMax: 55.0, weightMin: 0.3, weightMax: 4.5, basePrice: 2185, desc: '놀라면 빵빵하게 부풀어 오르는 복어.' },
    { base: 'fish_eel', id: 'kubejs:fish_eel', name: '장어', en: 'Eel', grade: 'rare', habitat: 'night', sizeMin: 30.0, sizeMax: 130.0, weightMin: 0.4, weightMax: 8.5, basePrice: 2815, desc: '밤이 되면 민물 바닥에서 꿈틀대는 장어.' },
    { base: 'fish_flatfish', id: 'kubejs:fish_flatfish', name: '광어', en: 'Flatfish', grade: 'rare', habitat: 'sea', sizeMin: 25.0, sizeMax: 100.0, weightMin: 0.8, weightMax: 12.0, basePrice: 2593, desc: '모래 바닥에 납작 엎드리는 바다 광어.' },
    // 전설 (1.3%)
    { base: 'fish_golden_carp', id: 'kubejs:fish_golden_carp', name: '황금 잉어', en: 'Golden Carp', grade: 'legendary', habitat: 'rain', sizeMin: 40.0, sizeMax: 110.0, weightMin: 2.0, weightMax: 18.0, basePrice: 10000, desc: '비 오는 날에만 모습을 드러내는 황금빛 잉어.' },
    { base: 'fish_marlin', id: 'kubejs:fish_marlin', name: '청새치', en: 'Blue Marlin', grade: 'legendary', habitat: 'sea', sizeMin: 120.0, sizeMax: 320.0, weightMin: 30.0, weightMax: 260.0, basePrice: 14706, desc: '긴 창처럼 뻗은 주둥이의 대양 사냥꾼.' },
    { base: 'fish_anglerfish', id: 'kubejs:fish_anglerfish', name: '심해 아귀', en: 'Anglerfish', grade: 'legendary', habitat: 'sea', sizeMin: 35.0, sizeMax: 120.0, weightMin: 3.0, weightMax: 25.0, basePrice: 12353, desc: '어둠 속에서 미끼를 반짝이는 심해의 괴어.' },
    { base: 'fish_swordfish', id: 'kubejs:fish_swordfish', name: '황새치', en: 'Swordfish', grade: 'legendary', habitat: 'sea', sizeMin: 120.0, sizeMax: 350.0, weightMin: 30.0, weightMax: 300.0, basePrice: 14706, desc: '긴 창처럼 길게 뻗은 주둥이로 먹이를 베는 대양의 검객. 최대 4.5m·500kg 넘게 자란다.' },
    // 신화 (0.2%)
    { base: 'fish_dragon_carp', id: 'kubejs:fish_dragon_carp', name: '용왕의 비단잉어', en: 'Dragon King Silk Carp', grade: 'mythic', habitat: 'any', sizeMin: 80.0, sizeMax: 245.8, weightMin: 12.0, weightMax: 180.5, basePrice: 50000, desc: '용왕이 수놓은 비늘을 입었다는 전설의 신화 어종.' },
    { base: 'fish_shark', id: 'kubejs:fish_shark', name: '상어', en: 'Shark', grade: 'mythic', habitat: 'sea', sizeMin: 150.0, sizeMax: 450.0, weightMin: 50.0, weightMax: 900.0, basePrice: 54545, desc: '등지느러미를 세우고 바다를 지배하는 최상위 포식자. 성체는 4m·900kg을 훌쩍 넘긴다.' }
  ]
  var FISH_BY_ID = {}
  var FISH_BY_BASE = {}
  var fi
  for (fi = 0; fi < FISH.length; fi++) {
    FISH_BY_ID[FISH[fi].id] = FISH[fi]
    FISH_BY_BASE[FISH[fi].base] = FISH[fi]
  }

  var MINIGAME = {
    introMs: 240,          // 라운드 시작 전 준비 시간(클라·서버 공통)
    latencyTolMs: 75,      // 서버 판정 지연 보정(도착 시각 ±75ms 표본)
    maxStrikes: 3,         // 헛탭 3번이면 실패
    tapCooldownMs: 220,    // 탭 연타 방지(클라·서버 공통)
    timeoutGraceMs: 300    // 서버 틱 타임아웃 여유
  }

  function clamp(v, lo, hi) {
    var n = Number(v)
    if (isNaN(n)) n = lo
    if (n < lo) return lo
    if (n > hi) return hi
    return n
  }
  function clamp01(v) { return clamp(v, 0, 1) }
  function round1(v) { return Math.round(Number(v) * 10) / 10 }
  function round2(v) { return Math.round(Number(v) * 100) / 100 }
  function round3(v) { return Math.round(Number(v) * 1000) / 1000 }
  // 표시용 소수점 고정 (예: 243.0 cm · 177.00 kg)
  function fmt1(v) { var n = Number(v); return isFinite(n) ? n.toFixed(1) : '0.0' }
  function fmt2(v) { var n = Number(v); return isFinite(n) ? n.toFixed(2) : '0.00' }

  function normId(itemId) {
    if (itemId === undefined || itemId === null) return ''
    var s = String(itemId).trim()
    if (!s) return ''
    if (s.indexOf(':') < 0) s = 'kubejs:' + s
    return s
  }
  function gradeOf(id) { return GRADE_BY_ID[String(id || '')] || null }
  function fishOf(itemId) { return FISH_BY_ID[normId(itemId)] || null }
  function fishByBase(base) {
    var b = String(base || '')
    if (b.indexOf('kubejs:') === 0) b = b.substring(7)
    return FISH_BY_BASE[b] || null
  }
  function allIds() {
    var out = []
    for (var i = 0; i < FISH.length; i++) out.push(FISH[i].id)
    return out
  }
  function fishListForGrade(gradeId) {
    var out = []
    for (var i = 0; i < FISH.length; i++) if (FISH[i].grade === gradeId) out.push(FISH[i])
    return out
  }

  // ── 등급 추첨 ───────────────────────────────────────────────────
  //   luck = 행운의 바다 인챈트 레벨(0~3). 고등급 쪽 가중치를 조금 올린다.
  //   v5부터 weight가 소수(희귀 3.5 · 전설 1.3 · 신화 0.2)라 하한을 1로 두면 신화가 0.2→1(약 1%)로
  //   뻥튀기된다 → 하한은 0보다 큰 아주 작은 값(0.0001)으로만 막는다. luck=0 이면 표의 weight 합이 정확히 100.0.
  function gradeWeights(luck) {
    var L = clamp(Math.floor(Number(luck) || 0), 0, 3)
    var out = []
    for (var i = 0; i < GRADES.length; i++) {
      var g = GRADES[i]
      var w = Number(g.weight)
      if (!isFinite(w) || w < 0) w = 0
      if (g.id === 'common') w = w - 4 * L
      else if (g.id === 'uncommon') w = w - 1 * L
      else if (g.id === 'rare') w = w + 1.5 * L
      else if (g.id === 'legendary') w = w + 0.7 * L
      else if (g.id === 'mythic') w = w + 0.15 * L
      if (!(w > 0)) w = 0.0001
      out.push({ id: g.id, weight: w })
    }
    return out
  }
  //   roll: 0 이상 1 미만
  function pickGrade(roll, luck) {
    var ws = gradeWeights(luck)
    var total = 0
    var i
    for (i = 0; i < ws.length; i++) total += ws[i].weight
    var r = clamp01(roll) * total
    var acc = 0
    for (i = 0; i < ws.length; i++) {
      acc += ws[i].weight
      if (r < acc) return gradeOf(ws[i].id)
    }
    return gradeOf(ws[ws.length - 1].id)
  }

  // ── 어종 추첨 (서식 가중치) ─────────────────────────────────────
  //   ctx = { habitat: 'fresh' | 'sea', night: true/false, rain: true/false }
  function habitatWeight(habitat, ctx) {
    var where = (ctx && String(ctx.habitat) === 'sea') ? 'sea' : 'fresh'
    var night = !!(ctx && ctx.night)
    var rain = !!(ctx && ctx.rain)
    if (habitat === 'fresh') return where === 'fresh' ? 1.5 : 0.35
    if (habitat === 'sea') return where === 'sea' ? 1.5 : 0.35
    if (habitat === 'night') return night ? 2.0 : 0.25
    if (habitat === 'rain') return rain ? 2.0 : 0.25
    return 1
  }
  //   roll: 0 이상 1 미만
  function pickFish(gradeId, ctx, roll) {
    var list = fishListForGrade(gradeId)
    if (!list.length) return null
    var total = 0
    var i
    var ws = []
    for (i = 0; i < list.length; i++) {
      var w = habitatWeight(list[i].habitat, ctx)
      ws.push(w)
      total += w
    }
    var r = clamp01(roll) * total
    var acc = 0
    for (i = 0; i < list.length; i++) {
      acc += ws[i]
      if (r < acc) return list[i]
    }
    return list[list.length - 1]
  }

  // ── 크기·무게 비율 · 판정 · 가격 ─────────────────────────────────
  function sizeRatioOf(fish, cm) {
    var lo = Number(fish.sizeMin), hi = Number(fish.sizeMax)
    if (!(hi > lo)) return 0
    return clamp01((Number(cm) - lo) / (hi - lo))
  }
  function weightRatioOf(fish, kg) {
    var lo = Number(fish.weightMin), hi = Number(fish.weightMax)
    if (!(hi > lo)) return 0
    return clamp01((Number(kg) - lo) / (hi - lo))
  }
  function tierOfRatios(sr, wr) {
    var score = Math.max(clamp01(sr), clamp01(wr))
    if (score >= TIER_WHALE) return 'whale'
    if (score >= TIER_BIG) return 'big'
    return 'normal'
  }
  function priceOf(fish, cm, kg) {
    var g = gradeOf(fish.grade)
    var sr = sizeRatioOf(fish, cm)
    var wr = weightRatioOf(fish, kg)
    var mod = 0.62 + 0.38 * (0.5 * sr + 0.5 * wr)
    var p = Math.round(Number(fish.basePrice) * g.mult * mod)
    if (p < g.priceMin) p = g.priceMin
    if (p > g.priceMax) p = g.priceMax
    return p
  }
  //   uSize, uWeight: 0 이상 1 미만 난수. perfect=true 면 크기·무게 +15%(어종 최대에서 잘림)
  function rollCatch(fish, uSize, uWeight, perfect) {
    var sr = Math.pow(clamp01(uSize), SKEW)
    var wr = Math.pow(clamp01(uWeight), SKEW)
    var sizeCm = round1(Number(fish.sizeMin) + (Number(fish.sizeMax) - Number(fish.sizeMin)) * sr)
    var weightKg = round2(Number(fish.weightMin) + (Number(fish.weightMax) - Number(fish.weightMin)) * wr)
    if (perfect) {
      sizeCm = round1(Math.min(Number(fish.sizeMax), sizeCm * 1.15))
      weightKg = round2(Math.min(Number(fish.weightMax), weightKg * 1.15))
    }
    if (sizeCm < Number(fish.sizeMin)) sizeCm = Number(fish.sizeMin)
    if (sizeCm > Number(fish.sizeMax)) sizeCm = Number(fish.sizeMax)
    if (weightKg < Number(fish.weightMin)) weightKg = Number(fish.weightMin)
    if (weightKg > Number(fish.weightMax)) weightKg = Number(fish.weightMax)
    var fr = sizeRatioOf(fish, sizeCm)
    var fw = weightRatioOf(fish, weightKg)
    return {
      sizeCm: sizeCm,
      weightKg: weightKg,
      sizeRatio: fr,
      weightRatio: fw,
      tier: tierOfRatios(fr, fw),
      price: priceOf(fish, sizeCm, weightKg),
      perfect: !!perfect
    }
  }
  //   판매/툴팁용 — 저장된 값을 그대로 믿지 않고 어종 범위로 잘라 다시 계산한다
  function sellValueOf(fish, sizeCm, weightKg) {
    if (!fish) return 0
    var cm = Number(sizeCm)
    var kg = Number(weightKg)
    if (!isFinite(cm) || !isFinite(kg)) return 0
    cm = clamp(cm, Number(fish.sizeMin), Number(fish.sizeMax))
    kg = clamp(kg, Number(fish.weightMin), Number(fish.weightMax))
    return priceOf(fish, cm, kg)
  }

  // ── 표시 문자열 ─────────────────────────────────────────────────
  function comma(n) {
    var num = Math.floor(Number(n) || 0)
    var s = String(Math.abs(num))
    var out = ''
    var cnt = 0
    for (var i = s.length - 1; i >= 0; i--) {
      out = s.charAt(i) + out
      cnt++
      if (cnt % 3 === 0 && i > 0) out = ',' + out
    }
    return (num < 0 ? '-' : '') + out
  }
  function itemName(fish, tierId) {
    if (!fish) return ''
    var g = gradeOf(fish.grade)
    var s = (GRADE_TAG[fish.grade] || '§f') + fish.name
    if (tierId === 'big') s += ' §a[대어]'
    else if (tierId === 'whale') s += ' §6§l[월척]'
    return s
  }
  function tierText(tierId) {
    var t = String(tierId || 'normal')
    if (!TIER_LABEL[t]) t = 'normal'
    var pct = TIER_PCT[t]
    return TIER_COLOR[t] + '[' + TIER_LABEL[t] + ']' + (pct ? ' §7(' + pct + ')' : '')
  }
  //   data = { sizeCm, weightKg, tier, price, perfect, record }
  function tooltipLines(fish, data) {
    var out = []
    if (!fish) return out
    var g = gradeOf(fish.grade)
    var d = data || {}
    var cm = Number(d.sizeCm)
    var kg = Number(d.weightKg)
    var hasData = isFinite(cm) && isFinite(kg) && cm > 0 && kg > 0
    var tier = d.tier ? String(d.tier) : (hasData ? tierOfRatios(sizeRatioOf(fish, cm), weightRatioOf(fish, kg)) : 'normal')
    out.push('§7등급: ' + g.color + g.name + ' §8· 서식 ' + (HABITAT_LABEL[fish.habitat] || '전역'))
    if (hasData) {
      out.push('§7크기: §f' + fmt1(cm) + ' cm §8/ 무게: §f' + fmt2(kg) + ' kg')
      out.push('§7판정: ' + tierText(tier))
      var price = isFinite(Number(d.price)) && Number(d.price) > 0 ? Math.floor(Number(d.price)) : priceOf(fish, cm, kg)
      out.push('§7예상 판매가: §e' + comma(price) + '원')
      if (d.perfect) out.push('§d★ 완벽 포획 보너스 (+15%) 적용')
      if (d.record) out.push('§6★ 개인 최고 기록 배지!')
    } else {
      out.push('§8낚시로 잡으면 크기·무게·판매가가 무작위로 정해져요.')
    }
    out.push('§8' + fish.desc)
    out.push('§8/물고기판매 · /물고기판매 전체 · /물고기도감')
    return out
  }

  // ── 타이밍 미니게임 공식 (서버·클라 공용) ─────────────────────────
  function difficultyOf(gradeId) {
    var g = gradeOf(gradeId)
    return g ? g.diff : GRADES[0].diff
  }
  //   rng: 0 이상 1 미만 난수를 주는 함수
  function makeRound(gradeId, rng, index) {
    var d = difficultyOf(gradeId)
    var r1 = Number(rng()) || 0
    var r2 = Number(rng()) || 0
    var r3 = Number(rng()) || 0
    var half = Number(d.zoneHalf)
    var margin = half + 0.04
    var center = margin + clamp01(r1) * (1 - margin * 2)
    var period = Math.round(Number(d.period) * (0.92 + clamp01(r2) * 0.16))
    var phase = round3(clamp01(r3) * 6.2831853)
    return {
      center: round3(center),
      half: half,
      perfectHalf: Number(d.perfectHalf),
      period: period,
      wobble: Number(d.wobble),
      wobbleFreq: Number(d.wobbleFreq),
      phase: phase,
      timeLimit: Number(d.timeLimit)
    }
  }
  //   마커 위치 0~1. elapsedMs 는 라운드 시작(intro 뒤)부터 흐른 시간.
  function markerPos(round, elapsedMs) {
    if (!round) return 0
    var t = Number(elapsedMs)
    if (!isFinite(t) || t < 0) return 0
    var T = Number(round.period)
    if (!(T > 0)) return 0
    var u = (t % T) / T
    var tri = u < 0.5 ? u * 2 : 2 - u * 2
    var wob = Number(round.wobble) || 0
    if (wob > 0) {
      var freq = Number(round.wobbleFreq) || 1
      tri = tri + wob * Math.sin(u * 6.2831853 * freq + (Number(round.phase) || 0))
      if (tri < 0) tri = 0
      if (tri > 1) tri = 1
    }
    return tri
  }
  //   서버 판정: elapsedMs 는 서버가 잰 시간. 네트워크 지연 보정으로 ±tolMs 표본 중 가장 좋은 결과를 쓴다.
  function judgeTap(round, elapsedMs, tolMs) {
    if (!round) return 'miss'
    var t = Number(elapsedMs)
    if (!isFinite(t) || t < 0) return 'miss'
    var tol = Number(tolMs)
    if (!isFinite(tol) || tol < 0) tol = 0
    var offs = [0, -tol, tol, -tol * 0.5, tol * 0.5]
    var best = 'miss'
    var i
    for (i = 0; i < offs.length; i++) {
      var tt = t + offs[i]
      if (tt < 0) tt = 0
      var pos = markerPos(round, tt)
      var diff = Math.abs(pos - Number(round.center))
      if (diff <= Number(round.perfectHalf) + 0.004) return 'perfect'
      if (diff <= Number(round.half) + 0.002) best = 'good'
    }
    return best
  }
  function maxWindowOf(gradeId) {
    var d = difficultyOf(gradeId)
    return MINIGAME.introMs + Math.round(Number(d.rounds) * (Number(d.timeLimit) + 600)) + 1500
  }

  // ── 아이템 등록 ─────────────────────────────────────────────────
  var REGISTERED = []
  if (typeof StartupEvents !== 'undefined' && StartupEvents && typeof StartupEvents.registry === 'function') {
    try {
      StartupEvents.registry('item', function (event) {
        var ok = 0
        var fails = []
        for (var i = 0; i < FISH.length; i++) {
          var f = FISH[i]
          var g = gradeOf(f.grade)
          try {
            var b = event.create(f.base)
            try { b.displayName(Text.of(f.name)) } catch (eN1) { try { b.displayName(f.name) } catch (eN2) {} }
            try { b.maxStackSize(1) } catch (eS) {}
            try { b.rarity(g.rarity) } catch (eR) {}
            REGISTERED.push(f.base)
            ok++
          } catch (e1) { fails.push(f.base + ': ' + e1) }
        }
        try {
          console.info('[낚시] 커스텀 물고기 ' + ok + '/' + FISH.length + '종 등록' +
            (fails.length ? ' / 실패 ' + fails.length + '건: ' + fails.join(' | ') : ''))
        } catch (eL) {}
      })
    } catch (eReg) {
      try { console.error('[낚시] 아이템 등록 이벤트 실패: ' + eReg) } catch (eC) {}
    }
  }

  return {
    VERSION: VERSION,
    SKEW: SKEW,
    TIER_BIG: TIER_BIG,
    TIER_WHALE: TIER_WHALE,
    TIER_LABEL: TIER_LABEL,
    TIER_COLOR: TIER_COLOR,
    TIER_PCT: TIER_PCT,
    HABITAT_LABEL: HABITAT_LABEL,
    GRADES: GRADES,
    GRADE_BY_ID: GRADE_BY_ID,
    FISH: FISH,
    FISH_BY_ID: FISH_BY_ID,
    FISH_BY_BASE: FISH_BY_BASE,
    MINIGAME: MINIGAME,
    REGISTERED: REGISTERED,
    clamp: clamp,
    clamp01: clamp01,
    round1: round1,
    round2: round2,
    fmt1: fmt1,
    fmt2: fmt2,
    normId: normId,
    gradeOf: gradeOf,
    fishOf: fishOf,
    fishByBase: fishByBase,
    allIds: allIds,
    fishListForGrade: fishListForGrade,
    gradeWeights: gradeWeights,
    pickGrade: pickGrade,
    habitatWeight: habitatWeight,
    pickFish: pickFish,
    sizeRatioOf: sizeRatioOf,
    weightRatioOf: weightRatioOf,
    tierOfRatios: tierOfRatios,
    priceOf: priceOf,
    rollCatch: rollCatch,
    sellValueOf: sellValueOf,
    comma: comma,
    itemName: itemName,
    tierText: tierText,
    tooltipLines: tooltipLines,
    difficultyOf: difficultyOf,
    makeRound: makeRound,
    markerPos: markerPos,
    judgeTap: judgeTap,
    maxWindowOf: maxWindowOf,
    // client_scripts 가 채우는 다리 그릇 (global 새 키 대입 없이 기존 속성만 쓴다)
    //   cli.openSell()  → 물고기 판매 화면 열기 (Menu_Client 의 '물고기 판매' 카드가 부른다)
    cli: {}
  }
})()
