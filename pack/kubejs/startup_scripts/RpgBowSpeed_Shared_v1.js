// kubejs/startup_scripts/RpgBowSpeed_Shared_v1.js
// 🏹 RRPG 활 공격속도(즉시 연사 간격) 공용 표 — 서버(발사 쿨타임) · 클라(툴팁·차징 차단) 단일 기준 (2026-12-22 · 2026-12-24 차원 2곳·차징 차단 보강 · 2027-01-01 Lv.10~30 활 5종 추가)
//
// ── 무엇 ────────────────────────────────────────────────────────
//   · RRPG 차원(kubejs:rrpg · 보스 전용 kubejs:rrpg_boss)에서 활은 차징 없이 바로 발사되고,
//     활마다 고유한 연사 간격(공격속도)을 가진다.
//     이 파일이 그 "기본 간격" 표와 간격 계산식·RRPG 차원 판정의 단일 출처다.
//       · startup_scripts 에 두면 서버 스크립트(RpgFastBow_Server_v1.js)와
//         클라이언트 스크립트(RpgFastBow_Client_v1.js)가 같은 표·차원 판정을 읽는다(값이 어긋날 수 없다).
//       · startup 파일이라 바꾸면 게임을 "재시작"해야 적용됩니다.
//   · 생활 월드(오버월드·네더·엔더)에서는 이 표를 쓰지 않는다(바닐라 차징 활 그대로 · 툴팁 줄 없음).
//
// ── RRPG 차원 판정 (2026-12-24) ──────────────────────────────────
//   RRPG_DIMS = ['kubejs:rrpg', 'kubejs:rrpg_boss'] — 본 차원과 보스 전용 차원 둘 다 RRPG 로 본다.
//   normalizeDim 은 'ResourceKey[minecraft:dimension / kubejs:rrpg]' 같은 문자열에서도 'namespace:path' 만 뽑는다.
//   서버(entityDimId · onRightClickItem · onPlayerTick · LivingEntityUseItemEvent$Start)와
//   클라이언트(툴팁 · 누름 신호 · RightClickItem/UseItemStart 차단)가 전부 이 두 함수로 판정한다.
//
// ── 활별 기본 간격 (플레이어 공격속도 보정 전) ────────────────────
//   계열            초당 발수        기본 간격       활
//   경쾌·속사       2.2 ~ 2.5발      400 ~ 450ms     서풍의 활(400) · 뇌전의 활(440) · 불꽃깃 활(450)
//   표준·균형       1.9 ~ 2.0발      500 ~ 530ms     바닐라 활(500) · 파도울림 활(510) · 수풀 사냥꾼의 활(520)
//   장궁·중궁       1.5 ~ 1.7발      580 ~ 660ms     서리 결정궁(590) · 천공의 바람궁(620) · 아모스의 황혼궁(660)
//   표에 없는 활(BowItem 을 상속한 다른 모드 활)은 표준 500ms(초당 2.00발)로 발사한다.
//
// ── 플레이어 민첩·공격속도(ATTACK_SPEED) 보정 ─────────────────────
//   · 비율 = 플레이어 ATTACK_SPEED 속성 총합 ÷ (4.0 + 손에 든 활 고유 공격속도 몫(spd − 4))
//       바닐라 활·궁수 기본 활(archer_bow)은 ÷ 4.0 (2026-12-24 구형 2D 커스텀 활 8종 삭제).
//       (4 + spd − 4) × 민첩배율 = spd × 민첩배율 이므로, 활 고유 몫을 나누면 민첩(raks:rpg_agi_atk, OP_MULT_BASE)만 남는다.
//   · 비율은 0.60 ~ 1.80 으로 제한(둔화로 아무리 느려도, 가속으로 아무리 빨라도).
//   · 간격 = round(기본 간격 ÷ 비율) → 260 ~ 750ms 로 다시 제한.
//       (최소 260ms 하한 · 최대 750ms 상한 — 가장 빠른 서풍의 활도 민첩이 아무리 높아도 260ms 보다 짧지 않다)
//
//   Rhino 규칙: var 만 · 화살표 함수/템플릿 금지.
global.RpgBowSpeed = (function () {
  var VERSION = 3
  var DIM = 'kubejs:rrpg'
  var RRPG_DIMS = ['kubejs:rrpg', 'kubejs:rrpg_boss']
  var DEFAULT_BASE_MS = 500
  var MIN_INTERVAL_MS = 260
  var MAX_INTERVAL_MS = 750
  var MIN_RATIO = 0.6
  var MAX_RATIO = 1.8
  var BASE_ATTACK_SPEED = 4.0
  var TICK_MS = 50

  // 활 ID · 이름 · 계열 · 등급 · 공격력(atk · RpgCustomWeapons 와 같은 값) · 아이템 공격속도(spd) · 기본 간격(ms)
  //   바닐라 활은 atk/spd 가 없으므로 0 (원거리 기본치는 RpgGearStats_Shared 가 따로 계산).
  var BOWS = [
    { id: 'minecraft:bow', name: '활', tier: '표준', tierLabel: '표준 활', rarity: '', atk: 0, spd: 0, baseMs: 500,
      note: '바닐라 활 — 균형 잡힌 표준 연사' },
    { id: 'kubejs:archer_bow', name: '궁수 활', tier: '표준', tierLabel: '표준 활', rarity: 'uncommon', atk: 0, spd: 0, baseMs: 500,
      note: '궁수 기본 활(3D 모델) — 바닐라 활과 같은 표준 연사' },
    // 2027-01-01 궁수 Lv.10/15/20/25/30 신규 활 5종 — RpgCustomWeapons.WEAPONS 와 같은 atk · 연사 간격(baseMs)
    //   단궁(Lv.10·Lv.20)은 빠른 연사(480·470ms), 장궁(Lv.15·Lv.25·Lv.30)은 묵직한 한 발(500·490·460ms).
    //   itemDeltaOf 는 spd 0(활 고유 공속 모디파이어 없음 · ÷ 4.0) — 민첩 비율만 반영한다.
    { id: 'kubejs:lv10_archer_bow', name: '숲의 사냥꾼 단궁', tier: '단궁', tierLabel: '단궁', rarity: 'rare', atk: 4.4, spd: 0, baseMs: 480,
      note: 'Lv.10 궁수 전용 단궁 — 빠른 연사' },
    { id: 'kubejs:lv15_archer_bow', name: '폭풍 명사수 장궁', tier: '장궁', tierLabel: '장궁', rarity: 'epic', atk: 5.8, spd: 0, baseMs: 500,
      note: 'Lv.15 궁수 전용 장궁 — 표준 연사' },
    { id: 'kubejs:lv20_archer_bow', name: '마녀사냥꾼 단궁', tier: '단궁', tierLabel: '단궁', rarity: 'epic', atk: 7.4, spd: 0, baseMs: 470,
      note: 'Lv.20 궁수 전용 단궁 — 속사 연사' },
    { id: 'kubejs:lv25_archer_bow', name: '천공 명사수 장궁', tier: '장궁', tierLabel: '장궁', rarity: 'epic', atk: 9.2, spd: 0, baseMs: 490,
      note: 'Lv.25 궁수 전용 장궁 — 묵직한 연사' },
    { id: 'kubejs:lv30_archer_bow', name: '성운 사수 장궁', tier: '장궁', tierLabel: '장궁', rarity: 'epic', atk: 11.2, spd: 0, baseMs: 460,
      note: 'Lv.30 궁수 전용 장궁 — 최상위 연사' }
  ]
  // BowItem 을 상속한 다른 모드 활(표 밖 · 기본 500ms). instanceof 가 안 되는 환경의 폴백용 ID 목록.
  var EXTRA_BOW_IDS = []

  var BY_ID = {}
  var EXTRA = {}
  var i
  for (i = 0; i < BOWS.length; i++) BY_ID[BOWS[i].id] = BOWS[i]
  for (i = 0; i < EXTRA_BOW_IDS.length; i++) EXTRA[EXTRA_BOW_IDS[i]] = 1

  // 차원 ID 문자열에서 'namespace:path' 만 남긴다 — ResourceLocation.toString() · ResourceKey 표기 모두 처리.
  function normalizeDim(raw) {
    var s = String(raw === undefined || raw === null ? '' : raw)
    if (!s) return ''
    var m = s.match(/[a-z0-9_.-]+:[a-z0-9_\/.-]+/g)
    if (!m || m.length === 0) return ''
    return m[m.length - 1]
  }
  // RRPG 차원(본 차원 kubejs:rrpg + 보스 전용 차원 kubejs:rrpg_boss)인가 — 생활 월드(오버월드·네더·엔더)는 false.
  function isRrpgDim(raw) {
    var id = normalizeDim(raw)
    if (!id) return false
    for (var n = 0; n < RRPG_DIMS.length; n++) {
      if (id === RRPG_DIMS[n]) return true
    }
    return false
  }
  function normId(itemId) {
    if (itemId === undefined || itemId === null) return ''
    return String(itemId).trim()
  }
  function entryOf(itemId) {
    var id = normId(itemId)
    if (!id) return null
    return BY_ID[id] || null
  }
  function isListedBow(itemId) {
    return !!entryOf(itemId)
  }
  function isKnownBowId(itemId) {
    var id = normId(itemId)
    if (!id) return false
    return !!(BY_ID[id] || EXTRA[id])
  }
  function allIds() {
    var out = []
    for (var k = 0; k < BOWS.length; k++) out.push(BOWS[k].id)
    return out
  }
  // 활 기본 간격(ms) — 표에 없으면 표준 500ms
  function baseMsOf(itemId) {
    var e = entryOf(itemId)
    if (e && e.baseMs > 0) return e.baseMs
    return DEFAULT_BASE_MS
  }
  // 커스텀 활 고유 공격속도 모디파이어(spd − 4) — 바닐라 활·표 밖 활은 0
  function itemDeltaOf(itemId) {
    var e = entryOf(itemId)
    if (e && e.spd > 0 && e.spd < BASE_ATTACK_SPEED) return Math.round((e.spd - BASE_ATTACK_SPEED) * 1000) / 1000
    return 0
  }
  function clampNum(v, lo, hi) {
    var n = Number(v)
    if (!isFinite(n)) n = lo
    if (n < lo) n = lo
    if (n > hi) n = hi
    return n
  }
  // ATTACK_SPEED 속성 총합(활 포함) ÷ (기본 공격속도 + 활 고유 몫) → 플레이어 공격속도 비율 (0.6 ~ 1.8)
  //   · 바닐라 활(고유 몫 0): 총합 ÷ 4.0 — 민첩 OP_MULT_BASE(+eAgi×0.008) 만큼 그대로 비율이 된다.
  //   · 커스텀 활(고유 몫 spd−4): 총합 ÷ spd — (4 + spd−4) × 민첩배율 = spd × 민첩배율 이므로
  //     활 고유 공격속도(0.25~0.30)를 나누면 민첩배율만 남는다.
  function ratioFromAttackSpeed(total, itemDelta) {
    var t = Number(total)
    if (!(t > 0) || !isFinite(t)) return 1
    var d = Number(itemDelta)
    if (!isFinite(d)) d = 0
    var baseWithItem = BASE_ATTACK_SPEED + d
    if (!(baseWithItem > 0.05)) baseWithItem = BASE_ATTACK_SPEED
    var r = t / baseWithItem
    if (!isFinite(r) || !(r > 0)) r = 1
    return clampNum(r, MIN_RATIO, MAX_RATIO)
  }
  // 기본 간격(ms) ÷ 공격속도 비율 → 실제 발사 간격 (260 ~ 750ms)
  function intervalFor(baseMs, ratio) {
    var b = Number(baseMs)
    if (!(b > 0) || !isFinite(b)) b = DEFAULT_BASE_MS
    var r = Number(ratio)
    if (!isFinite(r) || !(r > 0)) r = 1
    r = clampNum(r, MIN_RATIO, MAX_RATIO)
    var ms = Math.round(b / r)
    if (ms < MIN_INTERVAL_MS) ms = MIN_INTERVAL_MS
    if (ms > MAX_INTERVAL_MS) ms = MAX_INTERVAL_MS
    return ms
  }
  // 활 ID + 플레이어 ATTACK_SPEED 총합 → 실제 발사 간격(ms)
  function effectiveIntervalMs(itemId, attackSpeedTotal) {
    var base = baseMsOf(itemId)
    if (!(Number(attackSpeedTotal) > 0)) return intervalFor(base, 1)
    return intervalFor(base, ratioFromAttackSpeed(attackSpeedTotal, itemDeltaOf(itemId)))
  }
  // 바닐라 쿨타임(틱) — addCooldown 에 넘길 값
  function ticksOf(ms) {
    var n = Number(ms)
    if (!(n > 0) || !isFinite(n)) n = DEFAULT_BASE_MS
    var t = Math.ceil(n / TICK_MS)
    return t < 1 ? 1 : t
  }
  // 초당 발수 (소수 둘째 자리 반올림)
  function shotsPerSec(baseMs) {
    var b = Number(baseMs)
    if (!(b > 0) || !isFinite(b)) b = DEFAULT_BASE_MS
    return Math.round(100000 / b) / 100
  }
  // 초 단위 간격 (소수 셋째 자리 반올림 → 0.40초 는 0.4)
  function secondsOf(baseMs) {
    var b = Number(baseMs)
    if (!(b > 0) || !isFinite(b)) b = DEFAULT_BASE_MS
    return Math.round(b / 1000 * 1000) / 1000
  }
  // 소수 둘째 자리까지 고정 표기 ('2.50' · '0.40')
  function fmt2(v) {
    var n = Number(v)
    if (!isFinite(n)) n = 0
    var r = Math.round(n * 100) / 100
    var s = String(r)
    var dot = s.indexOf('.')
    if (dot < 0) return s + '.00'
    var dec = s.length - dot - 1
    if (dec === 1) return s + '0'
    if (dec === 0) return s + '00'
    return s
  }
  // 툴팁 한 줄 — "공격 속도: 초당 2.50발 (0.40초)"
  function speedTextOf(itemId) {
    var b = baseMsOf(itemId)
    return '초당 ' + fmt2(shotsPerSec(b)) + '발 (' + fmt2(secondsOf(b)) + '초)'
  }
  function tooltipLine(itemId) {
    return '§e공격 속도: §f' + speedTextOf(itemId)
  }

  return {
    VERSION: VERSION,
    DIM: DIM,
    RRPG_DIMS: RRPG_DIMS,
    normalizeDim: normalizeDim,
    isRrpgDim: isRrpgDim,
    DEFAULT_BASE_MS: DEFAULT_BASE_MS,
    MIN_INTERVAL_MS: MIN_INTERVAL_MS,
    MAX_INTERVAL_MS: MAX_INTERVAL_MS,
    MIN_RATIO: MIN_RATIO,
    MAX_RATIO: MAX_RATIO,
    BASE_ATTACK_SPEED: BASE_ATTACK_SPEED,
    TICK_MS: TICK_MS,
    BOWS: BOWS,
    EXTRA_BOW_IDS: EXTRA_BOW_IDS,
    entryOf: entryOf,
    isListedBow: isListedBow,
    isKnownBowId: isKnownBowId,
    allIds: allIds,
    baseMsOf: baseMsOf,
    itemDeltaOf: itemDeltaOf,
    ratioFromAttackSpeed: ratioFromAttackSpeed,
    intervalFor: intervalFor,
    effectiveIntervalMs: effectiveIntervalMs,
    ticksOf: ticksOf,
    shotsPerSec: shotsPerSec,
    secondsOf: secondsOf,
    fmt2: fmt2,
    speedTextOf: speedTextOf,
    tooltipLine: tooltipLine
  }
})()
