// kubejs/startup_scripts/Fishing_Shared_v1.js
// 🎣 커스텀 낚시 — 물고기 100종 · 5등급 · 랜덤 크기/무게 · 원신식 좌우 장력 밀당 미니게임 · 미끼 5종 · 낚싯대 Lv.1~10(돈 강화) · 4파츠 20종 공용 표
//    (v5 · 2026-12-28 낚시 전면 개편 — 미끼 5종 · 낚싯대 강화 Lv.1~10(성공/유지 · 원만) · 찌·릴·낚싯줄·바늘 파츠 20종 · 줄 끊김 방지 1회)
//
// ── 무엇 ─────────────────────────────────────────────────────────
//   · 낚시로 잡히는 커스텀 물고기 100종(일반 20 · 고급 25 · 희귀 23 · 전설 20 · 신화 12)의 단일 표다.
//     · 전부 kubejs:fish_<base> 아이템(3D 모델은 raks_mobs · Hybrid Aquatic 1.7.5 공식 모델 35종 포함).
//   · 등급 확률: 일반 70% · 고급 25% · 희귀 3.5% · 전설 1.3% · 신화 0.2% (weight 합 100.0)
//     · 행운의 바다(luck_of_the_sea) 레벨만큼 고등급 확률을 조금 올린다.
//     · 비/천둥이 올 때는 희귀~신화 가중치가 살짝 오른다(RAIN_GRADE_MULT).
//     · 미끼(지렁이·새우·황금 떡밥)마다 등급 가중치·입질 시간·장력 보정이 다르다.
//   · 서식(3축): 수역(강 river / 바다 sea / any=강·바다) × 시간(낮 day / 밤 night / 무관) × 날씨(비 rain / 맑음 clear / 무관).
//     habitat 코드 = [시간_][날씨_]<수역>  예: 'river'(강) · 'day_sea'(낮 · 바다) · 'night_river'(밤 · 강) · 'rain_sea'(비 · 바다) · 'day_clear_sea'(낮 · 맑음 · 바다).
//     반대 수역 서식은 0(안 나옴), 시간·날씨는 맞으면 ×2.0 · 아니면 ×0.30(시간)/×0.25(날씨) — 어느 조합에서도 0이 되지 않는다.
//     바다도 강도 아니면 서버가 물고기를 아예 잡히지 않게 막는다(waterKindOf).
//   · 원신식 좌우 장력 밀당 미니게임:
//     가로 막대에서 클릭(또는 Space)을 꾹 누르면 커서가 오른쪽으로, 떼면 왼쪽으로 움직인다.
//     물고기가 좌우로 휘젓는 초록 유효 박스 안에 커서를 유지하면 진행도가 차고, 벗어나면 빠르게 줄어든다.
//     박스 폭(%)은 등급이 오를수록 좁아진다: 일반 26 · 고급 20 · 희귀 15 · 전설 10 · 신화 6.8.
//     서버·클라이언트가 같은 zoneAt/stepTension 식으로 계산하고, 서버는 클라이언트가 보낸 '누름/뗌(hold)'만 받아
//     서버 틱에서 직접 시뮬레이션한다(진행도·성공을 클라이언트가 보내지 않는다).
//   · 낚싯대 10종·Lv.1~10(나무→대나무→청동→심해→용왕→성운→진홍 용린→만년설→일식→천상의 신성): 유효 박스 폭 완화 · 진행도 충전 상승 · 입질 대기 단축.
//   · 아이템 등록: kubejs:fish_<base> 100종(maxStack 1) · kubejs:bait_* 5종
//     낚싯대 kubejs:rod_* 10종은 raks_mobs 의 RaksFishingRodItem(진짜 FishingRodItem · 실제 찌)이 등록한다 — 여기서 등록하지 않는다.
//     텍스처/모델은 assets/kubejs/.../{fish,bait,rod}_*.png · .json (낚싯대는 3D 모델 rod_<base> + _cast · textures/item/rods3d/)
//   · 3D 표시(raks_mobs): 손에 들면 fish_size(cm) 실제 크기 비례 3D 모델, 우클릭 자랑은 양손 번쩍 6초.
//
//   ※ startup 파일이라 바꾸면 게임을 "재시작"해야 적용됩니다.
//   Rhino 규칙: var 만 · 화살표 함수/템플릿 금지.
global.FishingCore = (function () {
  var VERSION = 3
  var SKEW = 1.6
  var TIER_BIG = 0.878
  var TIER_WHALE = 0.976

  var TIER_LABEL = { normal: '일반', big: '대어', whale: '월척' }
  var TIER_COLOR = { normal: '§7', big: '§a', whale: '§6§l' }
  // 실제 확률 시뮬레이션(SKEW 1.6 · 표본 100만): 대어 약 4.3% · 월척 약 1.8% → 반올림한 실제값
  var TIER_PCT = { normal: '', big: '상위 약 4%', whale: '상위 약 2%' }
  // ── 3축 서식 (수역 · 시간 · 날씨) ────────────────────────────────
  //   형락님 확정 "강 바다 낮 밤 비 맑음" (2026-12-26).
  //   수역 water   : 'river'(강) · 'sea'(바다) · 'any'(강 · 바다 — 수역 무관)
  //   시간 time    : 'day'(낮) · 'night'(밤) · ''(무관)
  //   날씨 weather : 'rain'(비) · 'clear'(맑음) · ''(무관)
  //   코드 = [시간_][날씨_]<수역>  ·  라벨 = [낮/밤 ·] [비/맑음 ·] 강/바다  (예: 'day_clear_sea' → '낮 · 맑음 · 바다')
  var HABITAT_SPEC = {
    river: { water: 'river', time: '', weather: '' },
    sea: { water: 'sea', time: '', weather: '' },
    any: { water: 'any', time: '', weather: '' },
    day_river: { water: 'river', time: 'day', weather: '' },
    night_river: { water: 'river', time: 'night', weather: '' },
    rain_river: { water: 'river', time: '', weather: 'rain' },
    clear_river: { water: 'river', time: '', weather: 'clear' },
    day_sea: { water: 'sea', time: 'day', weather: '' },
    night_sea: { water: 'sea', time: 'night', weather: '' },
    rain_sea: { water: 'sea', time: '', weather: 'rain' },
    clear_sea: { water: 'sea', time: '', weather: 'clear' },
    day_rain_river: { water: 'river', time: 'day', weather: 'rain' },
    day_clear_river: { water: 'river', time: 'day', weather: 'clear' },
    night_rain_river: { water: 'river', time: 'night', weather: 'rain' },
    night_clear_river: { water: 'river', time: 'night', weather: 'clear' },
    day_rain_sea: { water: 'sea', time: 'day', weather: 'rain' },
    day_clear_sea: { water: 'sea', time: 'day', weather: 'clear' },
    night_rain_sea: { water: 'sea', time: 'night', weather: 'rain' },
    night_clear_sea: { water: 'sea', time: 'night', weather: 'clear' }
  }
  var HABITAT_WORD = { river: '강', sea: '바다', any: '강 · 바다', day: '낮', night: '밤', rain: '비', clear: '맑음' }
  var HABITAT_LABEL = {}
  var hk
  for (hk in HABITAT_SPEC) {
    if (!Object.prototype.hasOwnProperty.call(HABITAT_SPEC, hk)) continue
    var hs = HABITAT_SPEC[hk]
    var hp = []
    if (hs.time) hp.push(HABITAT_WORD[hs.time])
    if (hs.weather) hp.push(HABITAT_WORD[hs.weather])
    hp.push(HABITAT_WORD[hs.water])
    HABITAT_LABEL[hk] = hp.join(' · ')
  }
  //   수역 기본 가중치 · 시간/날씨 배율 (habitatWeight 에서 사용)
  //   2026-12-29 형락님 "밤 바다 인데 왜 낮에 바다에서 잡히는거야" → "어" — 시간(낮/밤)·날씨(비/맑음) 불일치 완전 차단
  //   · timeMiss 0.30 → 0 · weatherMiss 0.25 → 0 : 시간/날씨가 다르면 그 어종은 후보에서 빠진다(가중치 0).
  //   · 수역(강/바다) 불일치도 원래 0. → 후보는 '지금 수역·시간·날씨'에 모두 맞는 어종만 남는다.
  var HABITAT_WEIGHT = {
    water: { river: 1.5, sea: 1.5, any: 0.6 },
    timeMatch: 2.0, timeMiss: 0,
    weatherMatch: 2.0, weatherMiss: 0
  }
  var GRADE_TAG = { common: '§f', uncommon: '§a', rare: '§b', legendary: '§6', mythic: '§d§l' }

  // ── 상수 ────────────────────────────────────────────────────────
  var FISHING = {
    castWaitMinMs: 5200,        // 커스텀 낚싯대 기본 입질 대기 최소(ms) — 2026-12-29 형락님 "물고기 입질시간 다시 원래대로 돌려" → 1.5.66(6f8bf56) 수준 복구 (평균 8.2초)
    castWaitMaxMs: 11200,       // 최대(ms) — 평균 8.2초 (Lv.1 무장비 약 4.3~9.3초 · 하한 1.8초)
    castWaitFloorMs: 1800,      // 보정이 아무리 좋아도 이보다 빠르진 않음 — Lv.10+카본찌+용왕 떡밥도 최소 약 3.4초 (1.5.66 값)
    chargeCurve: 0.5,           // 미니게임 충전 배율 완화 곡선 — 유효 충전 = 1 + (chargeMult − 1) × 0.5 (2~3초 컷 방지)
    rainBiteMult: 0.88,         // 비/천둥: 입질 대기 12% 단축
    rainGradeMult: { common: 1.0, uncommon: 1.06, rare: 1.45, legendary: 1.40, mythic: 1.35 },
    moveLimitCast: 24,          // 캐스팅 위치에서 이만큼 멀어지면 취소(블록) — 서버 MOVE_LIMIT 도 이 값을 쓴다
    lineSaveProgress: 0.10,     // 줄 끊김 방지 1회 — 진행도 0 직전 라운드당 1회 0.10 로 구제(플루오로카본줄·티타늄 코팅줄)
    maxRodLevel: 10,            // 낚싯대 강화 최고 단계(Lv.10 ★각성)
    firstBonus: { common: 300, uncommon: 800, rare: 3000, legendary: 15000, mythic: 50000 },
    completeMoney: 100000,      // 100종 전종 완성 보너스
    completeGoldenBait: 5,      // 100종 전종 완성 시 황금 떡밥
    completeTitle: '낚시왕',    // 100종 전종 완성 칭호
    contestMs: 1800000,         // 낚시대회 30분
    contestRankPrize: [
      { money: 100000, golden: 5, label: '1위' },
      { money: 50000, golden: 3, label: '2위' },
      { money: 25000, golden: 1, label: '3위' }
    ],
    // 2026-12-26 — /낚시대회 4모드: 무게 · 크기 · 등급(최고 등급→크기→무게→마리수) · 점수(등급별 합산)
    contestModes: { weight: '총합 무게', size: '단일 최대 크기', grade: '최고 등급', score: '등급 점수' },
    contestGradeRank: { common: 0, uncommon: 1, rare: 2, legendary: 3, mythic: 4 },
    contestScore: { common: 1, uncommon: 3, rare: 10, legendary: 30, mythic: 100 }
  }

  // ── 5등급 ───────────────────────────────────────────────────────
  //   tension: 원신식 좌우 장력 밀당 파라미터
  //     half        Lv.1(나무 낚싯대·기본) 기준 유효 박스 반폭(0~1) → 박스 폭 = half*2
  //                 (Lv.1 일반 22.0% · 고급 15.0% · 희귀 10.5% · 전설 6.5% · 신화 3.7%)
  //                 낚싯대 Lv.4(심해)에서 26.2 / 20.0 / 15.0 / 10.0 / 6.8% · Lv.5(용왕)에서 27.9 / 22.1 / 17.0 / 11.5 / 8.0%
  //     rodK        낚싯대 박스 보정 곡선 계수 — 유효 박스 = half × (1 + (rodBoxMult - 1) × rodK)
  //                 등급이 높을수록 업그레이드 체감이 커진다(일반 0.27 → 신화 1.15).
  //     zoneRate    박스가 막대를 한 방향으로 훑는 기본 속도(주기/초)
  //     swingAmp    속도 흔들림 진폭(g 안에서 sin 항) — 클수록 가속·감속이 심하다
  //     swingFreq   흔들림 각주파수(rad/s)
  //     burstAmp    급가속·역주행 페이크 진폭 (g 안 두 번째 sin 항 — 도함수가 음수면 잠깐 반대로 간다)
  //     burstFreq   급가속 각주파수(rad/s)
  //     cursorV     커서 최고 속도(막대 비율/초) — 2026-12-28 형락님 "신화 한번 클릭에 너무 많이 움직여서 따라가기 힘들다" → 0.50/0.52/0.52/0.48/0.42
  //     cursorAccel 커서 가속(1/초) — 10.0/10.0/10.0/10.0/10.0 (2026-12-29 형락님 "커서감속 10" → 전 등급 10.0 통일 · cursorV 최고 속도는 유지)
  //     zoneRate   2026-12-28 형락님 "물고기 최대 이동속도를 플레이어가 꾹 누른 속도(cursorV)의 92% 로" → 실제 최대 순간 속도가 희귀 0.478·전설 0.442·신화 0.386 가 되도록 조정 (일반 0.12→약 0.34 · 고급 0.125→약 0.43)
  //                (현재 zoneAt 은 3중 사인 합 식이라 swingAmp·burstAmp·burstFreq 는 구 공식 잔재로 속도에 쓰이지 않는다 — 수신·호환용으로 필드만 유지)
  //     chargeRate  박스 안일 때 진행도 증가(/초)
  //     decayRate   박스 밖일 때 진행도 감소(/초)
  //     timeLimit   제한 시간(ms)
  var GRADES = [
    {
      id: 'common', name: '일반', weight: 70, mult: 1.0, rarity: 'common', color: '§f', hex: (0xFFF4F1EA | 0),
      priceMin: 150, priceMax: 400,
      hint: '평범한 입질이다. 차분히 포획 범위 안에 커서를 두자.',
      tension: { half: 0.110, rodK: 0.27, zoneRate: 0.12, swingAmp: 0.030, swingFreq: 1.80, burstAmp: 0, burstFreq: 0, cursorV: 0.50, cursorAccel: 10.0, chargeRate: 0.34, decayRate: 0.38, timeLimit: 32000 }
    },
    {
      id: 'uncommon', name: '고급', weight: 25, mult: 1.15, rarity: 'uncommon', color: '§a', hex: (0xFF8CE99A | 0),
      priceMin: 500, priceMax: 1200,
      hint: '제법 묵직한 한 마리! 포획 범위가 조금 빠르게 흔들린다.',
      tension: { half: 0.075, rodK: 0.475, zoneRate: 0.125, swingAmp: 0.040, swingFreq: 2.20, burstAmp: 0, burstFreq: 0, cursorV: 0.52, cursorAccel: 10.0, chargeRate: 0.32, decayRate: 0.48, timeLimit: 30000 }
    },
    {
      id: 'rare', name: '희귀', weight: 3.5, mult: 1.35, rarity: 'rare', color: '§b', hex: (0xFF74D6F2 | 0),
      priceMin: 1800, priceMax: 4500,
      hint: '희귀한 기운이 느껴진다! 포획 범위가 가속하며 방향을 바꾼다.',
      tension: { half: 0.0525, rodK: 0.615, zoneRate: 0.124, swingAmp: 0.050, swingFreq: 2.40, burstAmp: 0.014, burstFreq: 4.2, cursorV: 0.52, cursorAccel: 10.0, chargeRate: 0.30, decayRate: 0.62, timeLimit: 28000 }
    },
    {
      id: 'legendary', name: '전설', weight: 1.3, mult: 1.7, rarity: 'epic', color: '§6', hex: (0xFFFFD257 | 0),
      priceMin: 10000, priceMax: 25000,
      hint: '전설급 입질!! 급발진과 짧은 역주행 페이크를 조심하라!',
      tension: { half: 0.0325, rodK: 0.769, zoneRate: 0.095, swingAmp: 0.040, swingFreq: 2.60, burstAmp: 0.018, burstFreq: 5.2, cursorV: 0.48, cursorAccel: 10.0, chargeRate: 0.28, decayRate: 0.78, timeLimit: 26000 }
    },
    {
      id: 'mythic', name: '신화', weight: 0.2, mult: 2.2, rarity: 'epic', color: '§d', hex: (0xFFF2A6FF | 0),
      priceMin: 60000, priceMax: 120000,
      hint: '신화급 입질!! 바늘구멍 같은 포획 범위 — 빠른 꺾기와 급가속을 버텨라!',
      tension: { half: 0.0187, rodK: 1.15, zoneRate: 0.037, swingAmp: 0.035, swingFreq: 3.20, burstAmp: 0.015, burstFreq: 6.2, cursorV: 0.42, cursorAccel: 10.0, chargeRate: 0.27, decayRate: 0.86, timeLimit: 24000 }
    }
  ]
  var GRADE_BY_ID = {}
  var gi
  for (gi = 0; gi < GRADES.length; gi++) GRADE_BY_ID[GRADES[gi].id] = GRADES[gi]

  // ── 미끼 5종 ────────────────────────────────────────────────────
  //   effects:
  //     biteMult   입질 대기 시간 배율(작을수록 빠름)
  //     boxMult    유효 박스 폭 배율(클수록 넓음)
  //     chargeMult 진행도 충전 배율
  //     decayMult  박스 밖일 때 진행도 감소 배율(작을수록 천천히 줄어듦)
  //     gradeMult  등급 가중치 배율
  //     sizeBias   크기·무게 치우침(SKEW) 배율(작을수록 크게 나옴 → 대어·월척 확률↑)
  //   2026-12-28 형락님 확정 수치 — 일반·고급 상향 0!
  //   summary = 툴팁·[미끼] 서브탭용 한 줄 요약(실제 effects 와 정확히 일치).
  //   shopLines = 상점 미끼 행 전용 2줄 요약([1개]/[10개] 버튼 왼쪽 좌표 안에 절대 겹치지 않게 실제 폭을 실측해 나눈 문구).
  var BAITS = [
    {
      base: 'bait_worm', id: 'kubejs:bait_worm', name: '지렁이 미끼', tier: 1, price: 500, stack: 64, color: '§a',
      desc: '꿈틀거리는 지렁이. 입질이 빨라지고 포획 범위·충전이 조금 좋아진다.',
      summary: '입질 -18% · 포획 범위 +6% · 충전 +12% · 희귀 1.8×',
      shopLines: ['입질 -18% · 포획 범위 +6%', '충전 +12% · 희귀 1.8×'],
      effects: { biteMult: 0.82, boxMult: 1.06, chargeMult: 1.12, decayMult: 1.00, gradeMult: { common: 0.65, uncommon: 1.10, rare: 1.80, legendary: 1.30, mythic: 1.00 }, sizeBias: 1.00 }
    },
    {
      base: 'bait_meal', id: 'kubejs:bait_meal', name: '대어 어분 떡밥', tier: 2, price: 800, stack: 64, color: '§e',
      desc: '고운 어분으로 뭉친 떡밥. 크기 치우침이 크게 낮아져 대어·월척이 자주 나온다.',
      summary: '입질 -8% · 포획 범위 +10% · 감쇠 -10% · 희귀 2.6× · 대어·월척↑↑',
      shopLines: ['입질 -8% · 포획 범위 +10% · 감쇠 -10%', '희귀 2.6× · 대어↑↑'],
      effects: { biteMult: 0.92, boxMult: 1.10, chargeMult: 1.08, decayMult: 0.90, gradeMult: { common: 0.45, uncommon: 0.90, rare: 2.60, legendary: 2.20, mythic: 1.20 }, sizeBias: 0.42 }
    },
    {
      base: 'bait_shrimp', id: 'kubejs:bait_shrimp', name: '새우 미끼', tier: 3, price: 1000, stack: 64, color: '§b',
      desc: '탱탱한 새우. 희귀 어종이 크게 잘 물리고 포획 범위가 넓어진다.',
      summary: '입질 -14% · 포획 범위 +14% · 충전 +8% · 희귀 6.0× · 전설 2.0×',
      shopLines: ['입질 -14% · 포획 범위 +14%', '충전 +8% · 희귀 6.0×'],
      effects: { biteMult: 0.86, boxMult: 1.14, chargeMult: 1.08, decayMult: 1.00, gradeMult: { common: 0.30, uncommon: 0.70, rare: 6.00, legendary: 2.00, mythic: 1.20 }, sizeBias: 1.00 }
    },
    {
      base: 'bait_golden', id: 'kubejs:bait_golden', name: '황금 떡밥', tier: 4, price: 2600, stack: 32, color: '§6',
      desc: '용왕의 가루를 섞은 떡밥. 전설이 크게 잘 물리고 대어·월척 확률도 오른다.',
      summary: '입질 -20% · 포획 범위 +18% · 감쇠 -14% · 희귀 2.5× · 전설 3.2× · 신화 2.0×',
      shopLines: ['입질 -20% · 포획 범위 +18% · 감쇠 -14%', '전설 3.2× · 신화 2.0×'],
      effects: { biteMult: 0.80, boxMult: 1.18, chargeMult: 1.10, decayMult: 0.86, gradeMult: { common: 0.06, uncommon: 0.55, rare: 2.50, legendary: 3.20, mythic: 2.00 }, sizeBias: 0.38 }
    },
    {
      base: 'bait_dragon', id: 'kubejs:bait_dragon', name: '용왕의 떡밥', tier: 5, price: 7000, stack: 16, color: '§d§l',
      desc: '용왕의 비늘을 갈아 넣은 최고급 떡밥. 신화 어종 확률이 크게 오른다.',
      summary: '입질 -22% · 포획 범위 +35% · 감쇠 -20% · 희귀 2.0× · 전설 3.0× · 신화 10.5×',
      shopLines: ['입질 -22% · 포획 범위 +35% · 감쇠 -20%', '전설 3.0× · 신화 10.5×'],
      effects: { biteMult: 0.78, boxMult: 1.35, chargeMult: 1.15, decayMult: 0.80, gradeMult: { common: 0.06, uncommon: 0.55, rare: 2.00, legendary: 3.00, mythic: 10.50 }, sizeBias: 0.22 }
    }
  ]
  var BAIT_BY_BASE = {}
  var BAIT_BY_ID = {}
  var bi
  for (bi = 0; bi < BAITS.length; bi++) {
    BAIT_BY_BASE[BAITS[bi].base] = BAITS[bi]
    BAIT_BY_ID[BAITS[bi].id] = BAITS[bi]
  }

  // ── 커스텀 낚싯대 10종 1:1 매핑 Lv.1~10 (아이템 10종 = 레벨 10단계 · 기존 5종 Lv.1~5 그대로 + 신규 5종 Lv.6~10) ──
  //   boxMult(등급별 곡선)·chargeMult·decayMult·biteMult 보정이 실제 장력 미니게임·입질 대기에 그대로 들어간다.
  //   Lv.1 rod_wood 나무 · 2 rod_bamboo 대나무 · 3 rod_bronze 청동 · 4 rod_deepsea 심해 · 5 rod_dragon 용왕(기존 5종 모델 그대로)
  //   Lv.6 rod_astral 성운 · 7 rod_crimson 진홍 용린 · 8 rod_glacial 만년설 · 9 rod_eclipse 일식 · 10 rod_celestial 천상의 신성 ★각성(신규 5종).
  //   기존 세이브 승계: custom_data.fish_rod_lv(1~10)가 있으면 그 레벨의 아이템으로 변환, 없으면 아이템 자체의 레벨(wood=1 … celestial=10).
  //   Lv.1나무 낚싯대만 상점에서 5,000원에 직접 구매할 수 있고, Lv.2~10 은 [낚싯대 커스텀 › 강화]에서
  //   원(돈)만 내고 승급한다 — 결과는 '성공' 또는 '유지'(실패 시 레벨 그대로) 둘뿐, 하락·파괴 없음.
  //   내구도: 10종 전부 무제한 (raks_mobs RaksRodItems 에 durability 없음 · RaksFishingRodItem 이 내구도를 소모하지 않는다)
  var RODS = [
    { level: 1, base: 'rod_wood', id: 'kubejs:rod_wood', name: '나무 낚싯대', price: 5000, boxMult: 1.00, chargeMult: 1.00, decayMult: 1.03, biteMult: 1.00, color: '§f', desc: '초보 어부의 첫 낚싯대. 기준 성능(포획 범위 지수 ×1.00 · 충전 ×1.00 · 감쇠 ×1.03 · 입질 ×1.00).' },
    { level: 2, base: 'rod_bamboo', id: 'kubejs:rod_bamboo', name: '대나무 낚싯대', price: 0, boxMult: 1.12, chargeMult: 1.01, decayMult: 1.025, biteMult: 0.965, color: '§a', desc: '가볍고 탄탄한 대나무 낚싯대. 포획 범위 지수 ×1.12 · 충전 ×1.01 · 감쇠 ×1.025 · 입질 ×0.965.' },
    { level: 3, base: 'rod_bronze', id: 'kubejs:rod_bronze', name: '청동 낚싯대', price: 0, boxMult: 1.30, chargeMult: 1.02, decayMult: 1.02, biteMult: 0.93, color: '§b', desc: '청동 릴이 달린 낚싯대. 포획 범위 지수 ×1.30 · 충전 ×1.02 · 감쇠 ×1.02 · 입질 ×0.93.' },
    { level: 4, base: 'rod_deepsea', id: 'kubejs:rod_deepsea', name: '심해 낚싯대', price: 0, boxMult: 1.40, chargeMult: 1.03, decayMult: 1.015, biteMult: 0.895, color: '§5', desc: '심해의 압력을 버티는 낚싯대. 포획 범위 지수 ×1.40 · 충전 ×1.03 · 감쇠 ×1.015 · 입질 ×0.895.' },
    { level: 5, base: 'rod_dragon', id: 'kubejs:rod_dragon', name: '용왕 낚싯대', price: 0, boxMult: 1.50, chargeMult: 1.04, decayMult: 1.01, biteMult: 0.86, color: '§6', desc: '용왕의 비늘을 벼린 낚싯대. 포획 범위 지수 ×1.50 · 충전 ×1.04 · 감쇠 ×1.01 · 입질 ×0.86.' },
    { level: 6, base: 'rod_astral', id: 'kubejs:rod_astral', name: '성운의 낚싯대', price: 0, boxMult: 1.60, chargeMult: 1.05, decayMult: 1.005, biteMult: 0.825, color: '§d', desc: '남보라 성운과 은하 룬을 새긴 낚싯대. 포획 범위 지수 ×1.60 · 충전 ×1.05 · 감쇠 ×1.005 · 입질 ×0.825.' },
    { level: 7, base: 'rod_crimson', id: 'kubejs:rod_crimson', name: '진홍 용린 낚싯대', price: 0, boxMult: 1.70, chargeMult: 1.06, decayMult: 1.00, biteMult: 0.79, color: '§c', desc: '진홍 용린과 흑요석·금장을 두른 낚싯대. 포획 범위 지수 ×1.70 · 충전 ×1.06 · 감쇠 ×1.00 · 입질 ×0.79.' },
    { level: 8, base: 'rod_glacial', id: 'kubejs:rod_glacial', name: '만년설의 낚싯대', price: 0, boxMult: 1.85, chargeMult: 1.10, decayMult: 0.95, biteMult: 0.755, color: '§b', desc: '빙정과 백은을 세운 만년설의 낚싯대. 포획 범위 지수 ×1.85 · 충전 ×1.10 · 감쇠 ×0.95 · 입질 ×0.755.' },
    { level: 9, base: 'rod_eclipse', id: 'kubejs:rod_eclipse', name: '일식의 낚싯대', price: 0, boxMult: 2.00, chargeMult: 1.14, decayMult: 0.90, biteMult: 0.72, color: '§5', desc: '흑금과 자주빛 태양 고리를 두른 일식의 낚싯대. 포획 범위 지수 ×2.00 · 충전 ×1.14 · 감쇠 ×0.90 · 입질 ×0.72.' },
    { level: 10, base: 'rod_celestial', id: 'kubejs:rod_celestial', name: '천상의 신성 낚싯대 ★각성', price: 0, boxMult: 2.30, chargeMult: 1.20, decayMult: 0.84, biteMult: 0.66, color: '§e§l', desc: '백금·청옥과 신성한 고리·날개를 갖춘 최고 단계. 포획 범위 지수 ×2.30 · 충전 ×1.20 · 감쇠 ×0.84 · 입질 ×0.66.' }
  ]
  var ROD_BY_BASE = {}
  var ROD_BY_ID = {}
  var ROD_BY_LEVEL = {}
  // 아이템 base 자체의 레벨(태그가 없는 낚싯대의 승계 = 1:1 매핑). 예전 1.5.66 의 fish_rod_lv 6~10 은 태그 우선으로 그 레벨 아이템에 승계된다.
  var ROD_LEGACY_LEVEL = { rod_wood: 1, rod_bamboo: 2, rod_bronze: 3, rod_deepsea: 4, rod_dragon: 5, rod_astral: 6, rod_crimson: 7, rod_glacial: 8, rod_eclipse: 9, rod_celestial: 10 }
  var ri
  for (ri = 0; ri < RODS.length; ri++) {
    ROD_BY_BASE[RODS[ri].base] = RODS[ri]
    ROD_BY_ID[RODS[ri].id] = RODS[ri]
    ROD_BY_LEVEL[RODS[ri].level] = RODS[ri]
  }
  var DEFAULT_ROD = { level: 0, base: 'fishing_rod', id: 'minecraft:fishing_rod', name: '기본 낚싯대', price: 0, boxMult: 1.0, chargeMult: 1.0, decayMult: 1.0, biteMult: 1.0, color: '§7', desc: '바닐라 낚싯대.' }

  // ── 낚싯대 강화 표 (Lv.1 → Lv.10 · 원(돈)만 · 결과는 성공 / 유지 둘뿐) ──
  //   cost = 1회 강화 비용(원). 기존 원 + 강화석 환산가(2,500원)를 500원 단위로 정리했다.
  //   succ = 성공 확률(%), stay = 유지 확률(%) = 100 − succ. 하락 0% · 파괴 0% · 보조 재화(강화석·촉매) 없음.
  //   2026-12-28 형락님 "낚싯대 강화확률 너무 쉬워" — 성공률 하향(80/70/60/50/35/25/18/12/8%), 비용은 그대로.
  //   기대 누적 비용(매 시도 cost, 성공까지 기대 시도 1/p): Lv.5 약 16.1만 · Lv.7 약 61.3만 · Lv.9 약 216.6만 · Lv.10 약 416.6만 (+ Lv.1 구매 5,000원) — docs/fishing.md 참고
  var ENHANCE = {
    1: { from: 1, to: 2, cost: 8000, succ: 80, stay: 20 },
    2: { from: 2, to: 3, cost: 15000, succ: 70, stay: 30 },
    3: { from: 3, to: 4, cost: 27000, succ: 60, stay: 40 },
    4: { from: 4, to: 5, cost: 40000, succ: 50, stay: 50 },
    5: { from: 5, to: 6, cost: 56000, succ: 35, stay: 65 },
    6: { from: 6, to: 7, cost: 73000, succ: 25, stay: 75 },
    7: { from: 7, to: 8, cost: 95000, succ: 18, stay: 82 },
    8: { from: 8, to: 9, cost: 123000, succ: 12, stay: 88 },
    9: { from: 9, to: 10, cost: 160000, succ: 8, stay: 92 }
  }

  // ── 현실적 4파츠 20종 (수집형 · persistentData fishing_parts_v2 {owned, equip} · 기본 파츠 무료) ──
  //   2026-12-28 형락님 "찌 릴 낚싯줄 바늘 비용좀 더올려" — T1(0원) 유지, T2~T5 가격 상향(찌 10/25/50/100만 · 릴 12/30/60/120만 · 낚싯줄 8/20/45/90만 · 바늘 10/24/52/110만).
  //   2026-12-28 밤 형락님 "풀파츠비용 좀 줄이고 이미 구매한사람있으면 차액 환불해줘" → "너무 내렸다 300만원정도로하자":
  //     T2~T5 최종 가격 = 찌 7/18/36/70만 · 릴 9/22/44/85만 · 낚싯줄 6/15/32/65만 · 바늘 8/18/38/80만 (T5 풀세트 3,000,000원).
  //     기존 v2 구매자는 차액을 1회 환불(fishing_parts_v3_refunded) — 옛 v2 가격표는 PART_OLD_PRICE_V2.
  //   기존 1.5.66 의 fishing_parts_v1 은 1회만 옛 가격으로 환불 후 초기화(서버 마이그레이션) — 저장 키를 fishing_parts_v2 로 올렸다.
  //   effects(모두 곱연산): boxMult · chargeMult · decayMult · biteMult · sizeBias · gradeMult(희귀 이상) · lineSave(줄 끊김 방지 횟수)
  //   합산: 박스 = 낚싯대 × 릴 × 미끼 · 충전 = 낚싯대 × 릴 × 미끼 · 감쇠 = 낚싯대 × 찌 × 릴 × 줄 × 미끼
  //         입질 = 낚싯대 × 찌 × 미끼 · 대어·월척 = 바늘 × 미끼 · 희귀~신화 가중 = 바늘 × 미끼
  //   2026-12-29 형락님 4파츠 개성 강화안 확정("어") — 가격(300만원) 그대로, 효과만 특화:
  //     찌 = 입질 대기 특화(0.90/0.82/0.74/0.65) · 릴 = 충전+박스 특화(충전 1.05→1.60 · 박스 1.04→1.18) · 낚싯줄 = 감쇠+줄끊김 특화(0.88→0.58 · lineSave 1/2/3) · 바늘 = 등급+대어 특화(신화 1.50/1.85 · sizeBias 0.85→0.60).
  //   effects(모두 곱연산): boxMult · chargeMult · decayMult · biteMult · sizeBias · gradeMult(희귀 이상) · lineSave(줄 끊김 방지 횟수)
  //   합산(현재 효과 배분): 박스 = 낚싯대 × 릴 × 미끼 · 충전 = 낚싯대 × 릴 × 미끼 · 감쇠 = 낚싯대 × 줄 × 미끼
  //         입질 = 낚싯대 × 찌 × 미끼 · 대어·월척 = 바늘 × 미끼 · 희귀~신화 가중 = 바늘 × 미끼
  var PART_KINDS = ['bobber', 'reel', 'line', 'hook']
  var KIND_LABEL = { bobber: '찌', reel: '릴', line: '낚싯줄', hook: '바늘' }
  var PART_TITLE = { bobber: '찌 커스텀', reel: '릴 커스텀', line: '낚싯줄 커스텀', hook: '바늘 커스텀' }
  var PARTS = {
    bobber: [
      { base: 'bobber_basic', kind: 'bobber', tier: 1, name: '기본 빨간 찌', price: 0, summary: '효과 없음 · 기본 빨간·흰 원형 찌', effects: {} },
      { base: 'bobber_hole', kind: 'bobber', tier: 2, name: '구멍찌', price: 70000, summary: '입질 대기 ×0.90 · 주황·검정 구멍찌', effects: { biteMult: 0.90 } },
      { base: 'bobber_bar', kind: 'bobber', tier: 3, name: '막대찌', price: 180000, summary: '입질 대기 ×0.82 · 입질 시인성↑', effects: { biteMult: 0.82 } },
      { base: 'bobber_led', kind: 'bobber', tier: 4, name: '형광 전자찌', price: 360000, summary: '입질 대기 ×0.74 · 야간 LED', effects: { biteMult: 0.74 } },
      { base: 'bobber_carbon', kind: 'bobber', tier: 5, name: '카본 토너먼트찌', price: 700000, summary: '입질 대기 ×0.65', effects: { biteMult: 0.65 } }
    ],
    reel: [
      { base: 'reel_wood', kind: 'reel', tier: 1, name: '나무 감개 릴', price: 0, summary: '충전 ×1.05 · 기본 감개 릴', effects: { chargeMult: 1.05 } },
      { base: 'reel_aluminum', kind: 'reel', tier: 2, name: '알루미늄 릴', price: 90000, summary: '충전 ×1.16 · 포획 범위 ×1.04', effects: { chargeMult: 1.16, boxMult: 1.04 } },
      { base: 'reel_spinning', kind: 'reel', tier: 3, name: '고속 스피닝 릴', price: 220000, summary: '충전 ×1.28 · 포획 범위 ×1.08 · 감기 속도 특화', effects: { chargeMult: 1.28, boxMult: 1.08 } },
      { base: 'reel_baitcast', kind: 'reel', tier: 4, name: '베이트캐스팅 릴', price: 440000, summary: '충전 ×1.42 · 포획 범위 ×1.12', effects: { chargeMult: 1.42, boxMult: 1.12 } },
      { base: 'reel_titanium', kind: 'reel', tier: 5, name: '티타늄 토너먼트 릴', price: 850000, summary: '충전 ×1.60 · 포획 범위 ×1.18', effects: { chargeMult: 1.60, boxMult: 1.18 } }
    ],
    line: [
      { base: 'line_nylon', kind: 'line', tier: 1, name: '기본 나일론줄', price: 0, summary: '효과 없음 · 투명 백색 나일론줄', effects: {} },
      { base: 'line_mono', kind: 'line', tier: 2, name: '형광 모노줄', price: 60000, summary: '감쇠 ×0.88 · 형광 노랑 줄', effects: { decayMult: 0.88 } },
      { base: 'line_pe', kind: 'line', tier: 3, name: '합사 PE라인', price: 150000, summary: '감쇠 ×0.78 · 줄 끊김 방지 1회 · 4합사 브레이드', effects: { decayMult: 0.78, lineSave: 1 } },
      { base: 'line_fluoro', kind: 'line', tier: 4, name: '플루오로카본줄', price: 320000, summary: '감쇠 ×0.68 · 줄 끊김 방지 2회', effects: { decayMult: 0.68, lineSave: 2 } },
      { base: 'line_titanium', kind: 'line', tier: 5, name: '티타늄 코팅줄', price: 650000, summary: '감쇠 ×0.58 · 줄 끊김 방지 3회', effects: { decayMult: 0.58, lineSave: 3 } }
    ],
    hook: [
      { base: 'hook_iron', kind: 'hook', tier: 1, name: '기본 철 바늘', price: 0, summary: '효과 없음 · 기본 단바늘', effects: {} },
      { base: 'hook_barbed', kind: 'hook', tier: 2, name: '미늘 바늘', price: 80000, summary: '희귀 ×1.10 · 전설 ×1.06 · 치우침 ×0.88', effects: { gradeMult: { rare: 1.10, legendary: 1.06 }, sizeBias: 0.88 } },
      { base: 'hook_double', kind: 'hook', tier: 3, name: '쌍바늘', price: 180000, summary: '희귀 ×1.18 · 전설 ×1.14 · 치우침 ×0.80 (대어↑)', effects: { gradeMult: { rare: 1.18, legendary: 1.14 }, sizeBias: 0.80 } },
      { base: 'hook_carbon', kind: 'hook', tier: 4, name: '탄소강 대어 훅', price: 380000, summary: '희귀 ×1.26 · 전설 ×1.24 · 신화 ×1.25 · 치우침 ×0.73', effects: { gradeMult: { rare: 1.26, legendary: 1.24, mythic: 1.25 }, sizeBias: 0.73 } },
      { base: 'hook_titanium', kind: 'hook', tier: 5, name: '티타늄 마스터 훅', price: 800000, summary: '희귀 ×1.35 · 전설 ×1.35 · 신화 ×1.60 · 치우침 ×0.68', effects: { gradeMult: { rare: 1.35, legendary: 1.35, mythic: 1.60 }, sizeBias: 0.68 } }
    ]
  }
  // 1.5.66 이전 파츠 가격표 — fishing_parts_v1 → v2 초기화 시 1회 환불액 계산용(서버). T1·미지 ID 는 0원.
  var PART_OLD_PRICE_V1 = {
    bobber_hole: 40000, bobber_bar: 90000, bobber_led: 160000, bobber_carbon: 300000,
    reel_aluminum: 50000, reel_spinning: 120000, reel_baitcast: 200000, reel_titanium: 380000,
    line_mono: 25000, line_pe: 70000, line_fluoro: 140000, line_titanium: 280000,
    hook_barbed: 35000, hook_double: 80000, hook_carbon: 170000, hook_titanium: 320000
  }
  // 1.5.67(v2) 파츠 가격표 — v3 가격 인하 차액 1회 환불액 계산용(서버). T1·미지 ID 는 0원.
  var PART_OLD_PRICE_V2 = {
    bobber_hole: 100000, bobber_bar: 250000, bobber_led: 500000, bobber_carbon: 1000000,
    reel_aluminum: 120000, reel_spinning: 300000, reel_baitcast: 600000, reel_titanium: 1200000,
    line_mono: 80000, line_pe: 200000, line_fluoro: 450000, line_titanium: 900000,
    hook_barbed: 100000, hook_double: 240000, hook_carbon: 520000, hook_titanium: 1100000
  }
  var PART_BY_BASE = {}
  var PARTS_ALL = []
  var pk
  for (pk = 0; pk < PART_KINDS.length; pk++) {
    var pkind = PART_KINDS[pk]
    for (var pj = 0; pj < PARTS[pkind].length; pj++) {
      PART_BY_BASE[PARTS[pkind][pj].base] = PARTS[pkind][pj]
      PARTS_ALL.push(PARTS[pkind][pj])
    }
  }
  var DEFAULT_PART_EQUIP = { bobber: 'bobber_basic', reel: 'reel_wood', line: 'line_nylon', hook: 'hook_iron' }

  // ── 물고기 100종 (기존 53종 + 2026-12-30 신규 47종) ───────────────
  //   basePrice × 등급.mult 이 그 어종의 최대 판매가(크기·무게 100%일 때)가 되도록 맞췄다.
  //   cond = 종별 체형계수(길이-무게 관계 W(kg)=cond×L(cm)^3/1000). 통통한 종(복어·잉어)은 크고 길쭉한 종(장어·새치)은 작다.
  //   weightMin/Max 는 cond 로 계산한 최소·최대 길이 무게(최대는 살찐 개체 +12% 포함) — 무게는 크기와 따로 뽑지 않는다.
  var FISH = [
    // 일반 (70%)
    { base: 'fish_crucian', id: 'kubejs:fish_crucian', name: '붕어', en: 'Crucian Carp', grade: 'common', habitat: 'river', sizeMin: 8.0, sizeMax: 45.0, cond: 0.018, weightMin: 0.009, weightMax: 1.84, basePrice: 350, desc: '민물 어디에나 있는 익숙한 붕어.' },
    { base: 'fish_minnow', id: 'kubejs:fish_minnow', name: '피라미', en: 'Minnow', grade: 'common', habitat: 'river', sizeMin: 3.5, sizeMax: 16.0, cond: 0.009, weightMin: 0.01, weightMax: 0.04, basePrice: 250, desc: '맑은 냇물을 재빠르게 오가는 작은 물고기.' },
    { base: 'fish_anchovy', id: 'kubejs:fish_anchovy', name: '멸치', en: 'Anchovy', grade: 'common', habitat: 'sea', sizeMin: 4.0, sizeMax: 18.0, cond: 0.006, weightMin: 0.01, weightMax: 0.04, basePrice: 270, desc: '바다 떼를 이루어 헤엄치는 은빛 멸치.' },
    { base: 'fish_mackerel', id: 'kubejs:fish_mackerel', name: '고등어', en: 'Mackerel', grade: 'common', habitat: 'sea', sizeMin: 15.0, sizeMax: 45.0, cond: 0.0095, weightMin: 0.032, weightMax: 0.97, basePrice: 400, desc: '등줄무늬가 선명한 바다의 대표 생선.' },
    { base: 'fish_goby', id: 'kubejs:fish_goby', name: '망둥어', en: 'Goby', grade: 'common', habitat: 'river', sizeMin: 5.0, sizeMax: 22.0, cond: 0.013, weightMin: 0.01, weightMax: 0.16, basePrice: 310, desc: '갯가·강어귀 바닥을 기어다니는 망둥어.' },
    { base: 'fish_horse_mackerel', id: 'kubejs:fish_horse_mackerel', name: '전갱이', en: 'Japanese Horse Mackerel', grade: 'common', habitat: 'sea', sizeMin: 12.0, sizeMax: 40.0, cond: 0.0085, weightMin: 0.01, weightMax: 0.61, basePrice: 380, desc: '옆줄을 따라 딱딱한 인판이 늘어선 은빛 바다 물고기. 꼬리지느러미가 노랗다.' },
    { base: 'fish_clownfish', id: 'kubejs:fish_clownfish', name: '흰동가리', en: 'Clownfish', grade: 'common', habitat: 'day_sea', sizeMin: 6.0, sizeMax: 11.0, cond: 0.022, weightMin: 0.01, weightMax: 0.033, basePrice: 320, desc: '산호초 말미잘 사이를 오가는 주황색 줄무늬 물고기. 낮 바다에서 잘 물린다.' },
    { base: 'fish_goldfish', id: 'kubejs:fish_goldfish', name: '금붕어', en: 'Goldfish', grade: 'common', habitat: 'river', sizeMin: 10.0, sizeMax: 30.0, cond: 0.022, weightMin: 0.019, weightMax: 0.665, basePrice: 300, desc: '비단처럼 반짝이는 주황빛 몸통의 금붕어. 강에서 잡힌다.' },
    { base: 'fish_betta', id: 'kubejs:fish_betta', name: '베타', en: 'Betta', grade: 'common', habitat: 'day_river', sizeMin: 4.0, sizeMax: 8.0, cond: 0.022, weightMin: 0.01, weightMax: 0.013, basePrice: 360, desc: '보랏빛 지느러미를 부채처럼 펼치는 베타. 낮 강에서 잘 물린다.' },
    { base: 'fish_piranha', id: 'kubejs:fish_piranha', name: '피라냐', en: 'Piranha', grade: 'common', habitat: 'river', sizeMin: 18.0, sizeMax: 33.0, cond: 0.028, weightMin: 0.144, weightMax: 1.13, basePrice: 400, desc: '날카로운 이빨로 무리 지어 사냥하는 강의 포식자.' },
    { base: 'fish_clam', id: 'kubejs:fish_clam', name: '대합', en: 'Clam', grade: 'common', habitat: 'sea', sizeMin: 5.0, sizeMax: 12.0, cond: 0.03, weightMin: 0.01, weightMax: 0.06, basePrice: 344, desc: '모래 속에 숨어 사는 두 짝 껍데기의 조개. 살이 통통하다.' },
    { base: 'fish_damselfish', id: 'kubejs:fish_damselfish', name: '자리돔', en: 'Damselfish', grade: 'common', habitat: 'day_sea', sizeMin: 5.0, sizeMax: 12.0, cond: 0.02, weightMin: 0.01, weightMax: 0.04, basePrice: 354, desc: '산호초 사이를 부지런히 오가는 작은 물고기. 낮 바다에서 잘 물린다.' },
    { base: 'fish_danio', id: 'kubejs:fish_danio', name: '다니오', en: 'Danio', grade: 'common', habitat: 'river', sizeMin: 4.0, sizeMax: 10.0, cond: 0.022, weightMin: 0.01, weightMax: 0.02, basePrice: 318, desc: '은빛 줄무늬가 선명한 잔챙이. 맑은 냇물에서 무리 지어 헤엄친다.' },
    { base: 'fish_mussel', id: 'kubejs:fish_mussel', name: '홍합', en: 'Mussel', grade: 'common', habitat: 'sea', sizeMin: 5.0, sizeMax: 11.0, cond: 0.026, weightMin: 0.01, weightMax: 0.04, basePrice: 334, desc: '바위에 빽빽이 붙어사는 검은 껍데기의 홍합.' },
    { base: 'fish_oyster', id: 'kubejs:fish_oyster', name: '굴', en: 'Oyster', grade: 'common', habitat: 'sea', sizeMin: 6.0, sizeMax: 14.0, cond: 0.024, weightMin: 0.01, weightMax: 0.07, basePrice: 344, desc: '울퉁불퉁한 껍데기 속에 바다 향이 가득한 굴.' },
    { base: 'fish_starfish', id: 'kubejs:fish_starfish', name: '불가사리', en: 'Starfish', grade: 'common', habitat: 'sea', sizeMin: 10.0, sizeMax: 25.0, cond: 0.01, weightMin: 0.01, weightMax: 0.18, basePrice: 324, desc: '다섯 팔을 뻗은 바다의 별. 바닥을 느리게 기어 다닌다.' },
    { base: 'fish_pleco', id: 'kubejs:fish_pleco', name: '플레코', en: 'Pleco', grade: 'common', habitat: 'river', sizeMin: 15.0, sizeMax: 45.0, cond: 0.012, weightMin: 0.036, weightMax: 1.22, basePrice: 348, desc: '입이 빨판처럼 생긴 바닥 청소부 물고기. 강바닥 돌에 달라붙어 산다.' },
    { base: 'fish_crab_red', id: 'kubejs:fish_crab_red', name: '붉은 게', en: 'Red Crab', grade: 'common', habitat: 'sea', sizeMin: 5.0, sizeMax: 12.0, cond: 0.032, weightMin: 0.01, weightMax: 0.06, basePrice: 344, desc: '붉은 껍질의 작은 게. 모래 위를 옆으로 빠르게 달린다.' },
    { base: 'fish_crab_blue', id: 'kubejs:fish_crab_blue', name: '푸른 게', en: 'Blue Crab', grade: 'common', habitat: 'sea', sizeMin: 5.0, sizeMax: 12.0, cond: 0.032, weightMin: 0.01, weightMax: 0.06, basePrice: 344, desc: '푸른 빛 껍질을 가진 작은 게. 모래 구멍에 숨어 산다.' },
    { base: 'fish_crab_orange', id: 'kubejs:fish_crab_orange', name: '주황 게', en: 'Orange Crab', grade: 'common', habitat: 'sea', sizeMin: 5.0, sizeMax: 12.0, cond: 0.032, weightMin: 0.01, weightMax: 0.06, basePrice: 344, desc: '주황빛 껍데기의 작은 게. 밝은 색이 눈에 띈다.' },
    // 고급 (25%)
    { base: 'fish_carp', id: 'kubejs:fish_carp', name: '잉어', en: 'Carp', grade: 'uncommon', habitat: 'river', sizeMin: 20.0, sizeMax: 90.0, cond: 0.02, weightMin: 0.16, weightMax: 16.33, basePrice: 1000, desc: '힘 좋은 민물의 왕. 수염이 두 쌍이다.' },
    { base: 'fish_trout', id: 'kubejs:fish_trout', name: '송어', en: 'Trout', grade: 'uncommon', habitat: 'river', sizeMin: 18.0, sizeMax: 75.0, cond: 0.012, weightMin: 0.07, weightMax: 5.67, basePrice: 870, desc: '차가운 물살을 좋아하는 무지개 송어.' },
    { base: 'fish_bream', id: 'kubejs:fish_bream', name: '도미', en: 'Sea Bream', grade: 'uncommon', habitat: 'sea', sizeMin: 18.0, sizeMax: 70.0, cond: 0.018, weightMin: 0.105, weightMax: 6.91, basePrice: 1043, desc: '붉은빛 몸통이 고급스러운 바다 도미.' },
    { base: 'fish_seabass', id: 'kubejs:fish_seabass', name: '농어', en: 'Sea Bass', grade: 'uncommon', habitat: 'river', sizeMin: 20.0, sizeMax: 85.0, cond: 0.012, weightMin: 0.096, weightMax: 8.25, basePrice: 939, desc: '강어귀와 바다를 오가는 은빛 농어.' },
    { base: 'fish_rockfish', id: 'kubejs:fish_rockfish', name: '우럭', en: 'Rockfish', grade: 'uncommon', habitat: 'sea', sizeMin: 12.0, sizeMax: 55.0, cond: 0.016, weightMin: 0.028, weightMax: 2.98, basePrice: 748, desc: '바위틈에 숨는 씩씩한 바다 우럭.' },
    { base: 'fish_squid', id: 'kubejs:fish_squid', name: '오징어', en: 'Squid', grade: 'uncommon', habitat: 'night_sea', sizeMin: 15.0, sizeMax: 60.0, cond: 0.009, weightMin: 0.03, weightMax: 2.18, basePrice: 826, desc: '먹물을 뿜고 도망치는 야행성 오징어. 밤 바다에서 잘 물린다.' },
    { base: 'fish_mandarin', id: 'kubejs:fish_mandarin', name: '쏘가리', en: 'Mandarin Fish', grade: 'uncommon', habitat: 'river', sizeMin: 15.0, sizeMax: 50.0, cond: 0.014, weightMin: 0.04, weightMax: 1.96, basePrice: 1010, desc: '금빛 몸에 검은 반점이 박힌 강·계곡의 포식자. 가시 등지느러미가 날카롭다.' },
    { base: 'fish_amberjack', id: 'kubejs:fish_amberjack', name: '방어', en: 'Yellowtail', grade: 'uncommon', habitat: 'sea', sizeMin: 50.0, sizeMax: 120.0, cond: 0.011, weightMin: 1.21, weightMax: 21.29, basePrice: 1040, desc: '눈에서 꼬리까지 노란 줄무늬가 흐르는 겨울 바다의 힘꾼.' },
    { base: 'fish_flying_fish', id: 'kubejs:fish_flying_fish', name: '날치', en: 'Flying Fish', grade: 'uncommon', habitat: 'day_clear_sea', sizeMin: 20.0, sizeMax: 30.0, cond: 0.011, weightMin: 0.077, weightMax: 0.333, basePrice: 900, desc: '커다란 가슴지느러미로 수면 위를 날아오르는 은빛 물고기. 맑은 낮 바다에서 잘 물린다.' },
    { base: 'fish_seahorse', id: 'kubejs:fish_seahorse', name: '해마', en: 'Seahorse', grade: 'uncommon', habitat: 'clear_sea', sizeMin: 8.0, sizeMax: 25.0, cond: 0.003, weightMin: 0.01, weightMax: 0.053, basePrice: 1020, desc: '말 머리처럼 생긴 몸으로 해초에 꼬리를 감는 해마. 맑은 바다에서 잘 물린다.' },
    { base: 'fish_moray_eel', id: 'kubejs:fish_moray_eel', name: '곰치', en: 'Moray Eel', grade: 'uncommon', habitat: 'night_sea', sizeMin: 60.0, sizeMax: 150.0, cond: 0.0035, weightMin: 0.665, weightMax: 13.23, basePrice: 1030, desc: '바위 틈에 숨어 있다가 밤이 되면 모습을 드러내는 곰치. 밤 바다에서 잘 물린다.' },
    { base: 'fish_barracuda', id: 'kubejs:fish_barracuda', name: '바라쿠다', en: 'Barracuda', grade: 'uncommon', habitat: 'day_sea', sizeMin: 50.0, sizeMax: 150.0, cond: 0.006, weightMin: 0.66, weightMax: 22.68, basePrice: 1000, desc: '은빛 몸에 날카로운 이빨을 드러내고 빠르게 돌진하는 바라쿠다. 낮 바다에서 잘 물린다.' },
    { base: 'fish_mahi', id: 'kubejs:fish_mahi', name: '마히마히', en: 'Mahi-Mahi', grade: 'uncommon', habitat: 'clear_sea', sizeMin: 60.0, sizeMax: 150.0, cond: 0.007, weightMin: 1.33, weightMax: 26.46, basePrice: 1040, desc: '황금빛과 형광 청록빛으로 빛나는 바다의 사냥꾼. 맑은 바다에서 잘 물린다.' },
    { base: 'fish_crayfish', id: 'kubejs:fish_crayfish', name: '가재', en: 'Crayfish', grade: 'uncommon', habitat: 'night_river', sizeMin: 6.0, sizeMax: 15.0, cond: 0.016, weightMin: 0.01, weightMax: 0.06, basePrice: 975, desc: '긴 집게를 들고 밤 강바닥을 기어다니는 민물 가재. 밤 강에서 잘 물린다.' },
    { base: 'fish_herring', id: 'kubejs:fish_herring', name: '청어', en: 'Herring', grade: 'uncommon', habitat: 'sea', sizeMin: 20.0, sizeMax: 35.0, cond: 0.0085, weightMin: 0.06, weightMax: 0.41, basePrice: 1000, desc: '은빛 비늘로 떼를 이루는 차가운 바다의 청어.' },
    { base: 'fish_shrimp', id: 'kubejs:fish_shrimp', name: '보리새우', en: 'Shrimp', grade: 'uncommon', habitat: 'night_sea', sizeMin: 8.0, sizeMax: 18.0, cond: 0.01, weightMin: 0.01, weightMax: 0.07, basePrice: 990, desc: '긴 더듬이로 어둠을 더듬는 새우. 밤 바다에서 잘 물린다.' },
    { base: 'fish_tiger_barb', id: 'kubejs:fish_tiger_barb', name: '호랑이바브', en: 'Tiger Barb', grade: 'uncommon', habitat: 'river', sizeMin: 4.0, sizeMax: 10.0, cond: 0.02, weightMin: 0.01, weightMax: 0.02, basePrice: 975, desc: '검은 줄무늬가 호랑이를 닮은 활발한 민물고기.' },
    { base: 'fish_cichlid', id: 'kubejs:fish_cichlid', name: '시클리드', en: 'Cichlid', grade: 'uncommon', habitat: 'river', sizeMin: 10.0, sizeMax: 30.0, cond: 0.02, weightMin: 0.018, weightMax: 0.6, basePrice: 985, desc: '영역을 지키며 색색으로 빛나는 민물떼. 영리하고 힘이 세다.' },
    { base: 'fish_tetra', id: 'kubejs:fish_tetra', name: '테트라', en: 'Tetra', grade: 'uncommon', habitat: 'river', sizeMin: 4.0, sizeMax: 9.0, cond: 0.035, weightMin: 0.01, weightMax: 0.03, basePrice: 975, desc: '네온빛 파란 줄이 번쩍이는 작은 관상어.' },
    { base: 'fish_african_butterflyfish', id: 'kubejs:fish_african_butterflyfish', name: '아프리카나비고기', en: 'African Butterflyfish', grade: 'uncommon', habitat: 'day_river', sizeMin: 8.0, sizeMax: 15.0, cond: 0.015, weightMin: 0.01, weightMax: 0.06, basePrice: 975, desc: '나비 날개 같은 가슴지느러미를 펼친 민물 물고기. 낮 강에서 잘 물린다.' },
    { base: 'fish_blowfish', id: 'kubejs:fish_blowfish', name: '가시복', en: 'Blowfish', grade: 'uncommon', habitat: 'sea', sizeMin: 10.0, sizeMax: 30.0, cond: 0.03, weightMin: 0.026, weightMax: 0.91, basePrice: 990, desc: '위협을 느끼면 물을 머금고 가시를 세우는 복어.' },
    { base: 'fish_boxfish', id: 'kubejs:fish_boxfish', name: '상자복', en: 'Boxfish', grade: 'uncommon', habitat: 'clear_sea', sizeMin: 8.0, sizeMax: 25.0, cond: 0.028, weightMin: 0.013, weightMax: 0.49, basePrice: 990, desc: '딱딱한 상자 모양 몸통에 점박이 무늬가 있는 열대 바다 물고기. 맑은 바다에서 잘 물린다.' },
    { base: 'fish_gourami', id: 'kubejs:fish_gourami', name: '구라미', en: 'Gourami', grade: 'uncommon', habitat: 'river', sizeMin: 10.0, sizeMax: 25.0, cond: 0.02, weightMin: 0.018, weightMax: 0.35, basePrice: 975, desc: '실처럼 긴 배지느러미를 가진 온순한 민물고기.' },
    { base: 'fish_needlefish', id: 'kubejs:fish_needlefish', name: '학꽁치', en: 'Needlefish', grade: 'uncommon', habitat: 'day_sea', sizeMin: 20.0, sizeMax: 60.0, cond: 0.0025, weightMin: 0.018, weightMax: 0.6, basePrice: 990, desc: '부리처럼 길고 날카로운 주둥이로 수면을 스치는 물고기. 낮 바다에서 잘 물린다.' },
    { base: 'fish_surgeonfish', id: 'kubejs:fish_surgeonfish', name: '양쥐돔', en: 'Surgeonfish', grade: 'uncommon', habitat: 'clear_sea', sizeMin: 12.0, sizeMax: 30.0, cond: 0.022, weightMin: 0.033, weightMax: 0.67, basePrice: 990, desc: '꼬리자루의 칼 같은 가시가 특징인 파란 열대어. 맑은 바다에서 잘 물린다.' },
    // 희귀 (3.5%)
    { base: 'fish_king_salmon', id: 'kubejs:fish_king_salmon', name: '연어킹', en: 'King Salmon', grade: 'rare', habitat: 'river', sizeMin: 50.0, sizeMax: 140.0, cond: 0.012, weightMin: 1.5, weightMax: 36.88, basePrice: 2444, desc: '폭포를 거슬러 오르는 거대한 강의 제왕.' },
    { base: 'fish_tuna', id: 'kubejs:fish_tuna', name: '참치', en: 'Tuna', grade: 'rare', habitat: 'sea', sizeMin: 60.0, sizeMax: 250.0, cond: 0.013, weightMin: 2.808, weightMax: 227.5, basePrice: 3333, desc: '먼바다를 가르는 육중한 대형 어종.' },
    { base: 'fish_pufferfish', id: 'kubejs:fish_pufferfish', name: '복어', en: 'Pufferfish', grade: 'rare', habitat: 'sea', sizeMin: 12.0, sizeMax: 55.0, cond: 0.024, weightMin: 0.041, weightMax: 4.47, basePrice: 2185, desc: '놀라면 빵빵하게 부풀어 오르는 복어.' },
    { base: 'fish_eel', id: 'kubejs:fish_eel', name: '장어', en: 'Eel', grade: 'rare', habitat: 'night_river', sizeMin: 30.0, sizeMax: 130.0, cond: 0.0028, weightMin: 0.076, weightMax: 6.89, basePrice: 2815, desc: '밤이 되면 민물 바닥에서 꿈틀대는 장어.' },
    { base: 'fish_flatfish', id: 'kubejs:fish_flatfish', name: '광어', en: 'Flatfish', grade: 'rare', habitat: 'sea', sizeMin: 25.0, sizeMax: 100.0, cond: 0.011, weightMin: 0.172, weightMax: 12.32, basePrice: 2593, desc: '모래 바닥에 납작 엎드리는 바다 광어.' },
    { base: 'fish_catfish', id: 'kubejs:fish_catfish', name: '메기', en: 'Catfish', grade: 'rare', habitat: 'night_river', sizeMin: 60.0, sizeMax: 150.0, cond: 0.0065, weightMin: 1.24, weightMax: 24.57, basePrice: 3230, desc: '긴 수염으로 어둠을 더듬는 밤 강바닥의 포식자.' },
    { base: 'fish_octopus', id: 'kubejs:fish_octopus', name: '문어', en: 'Octopus', grade: 'rare', habitat: 'night_sea', sizeMin: 30.0, sizeMax: 120.0, cond: 0.006, weightMin: 0.14, weightMax: 11.61, basePrice: 3170, desc: '여덟 팔을 어둠 속으로 뻗는 밤 바다의 지능파.' },
    { base: 'fish_lionfish', id: 'kubejs:fish_lionfish', name: '쏠배감펭', en: 'Lionfish', grade: 'rare', habitat: 'sea', sizeMin: 20.0, sizeMax: 38.0, cond: 0.018, weightMin: 0.127, weightMax: 1.11, basePrice: 2300, desc: '독가시를 부채처럼 펼친 화려한 사자고기. 바다에서 잡히지만 가시를 조심하자.' },
    { base: 'fish_cuttlefish', id: 'kubejs:fish_cuttlefish', name: '갑오징어', en: 'Cuttlefish', grade: 'rare', habitat: 'sea', sizeMin: 20.0, sizeMax: 45.0, cond: 0.016, weightMin: 0.113, weightMax: 1.63, basePrice: 2600, desc: '몸통 가장자리 지느러미를 물결처럼 흔들며 먹물을 뿜는 갑오징어. 바다에서 잡힌다.' },
    { base: 'fish_golden_dorado', id: 'kubejs:fish_golden_dorado', name: '황금도라도', en: 'Golden Dorado', grade: 'rare', habitat: 'clear_river', sizeMin: 60.0, sizeMax: 100.0, cond: 0.012, weightMin: 2.28, weightMax: 13.44, basePrice: 3300, desc: '금빛 비늘과 강철 같은 턱을 가진 강의 사냥꾼. 맑은 강에서 잘 물린다.' },
    { base: 'fish_flower_crab', id: 'kubejs:fish_flower_crab', name: '꽃게', en: 'Flower Crab', grade: 'rare', habitat: 'sea', sizeMin: 10.0, sizeMax: 20.0, cond: 0.044, weightMin: 0.039, weightMax: 0.394, basePrice: 2200, desc: '등에 꽃무늬를 새긴 듯한 푸른 갑각류. 다리 끝이 납작해 헤엄을 친다.' },
    { base: 'fish_lobster', id: 'kubejs:fish_lobster', name: '바닷가재', en: 'Lobster', grade: 'rare', habitat: 'night_sea', sizeMin: 25.0, sizeMax: 60.0, cond: 0.016, weightMin: 0.22, weightMax: 3.87, basePrice: 3100, desc: '커다란 집게를 든 붉은 갑각류. 밤이 되면 바다 바닥을 거닌다.' },
    { base: 'fish_argonaut', id: 'kubejs:fish_argonaut', name: '조개낙지', en: 'Argonaut', grade: 'rare', habitat: 'sea', sizeMin: 10.0, sizeMax: 25.0, cond: 0.012, weightMin: 0.011, weightMax: 0.21, basePrice: 2580, desc: '종이처럼 얇은 흰 껍데기를 지고 표류하는 심해 문어의 친척.' },
    { base: 'fish_barreleye', id: 'kubejs:fish_barreleye', name: '통안어', en: 'Barreleye', grade: 'rare', habitat: 'night_sea', sizeMin: 10.0, sizeMax: 20.0, cond: 0.012, weightMin: 0.011, weightMax: 0.11, basePrice: 2850, desc: '투명한 머릿속에 통 모양 눈을 가진 심해 물고기. 밤 바다에서 잘 물린다.' },
    { base: 'fish_blobfish', id: 'kubejs:fish_blobfish', name: '블롭피쉬', en: 'Blobfish', grade: 'rare', habitat: 'night_sea', sizeMin: 20.0, sizeMax: 50.0, cond: 0.026, weightMin: 0.183, weightMax: 3.64, basePrice: 2750, desc: '물 밖으로 나오면 축 늘어지는 젤리 같은 심해 물고기. 밤 바다에서 잘 물린다.' },
    { base: 'fish_discus', id: 'kubejs:fish_discus', name: '디스커스', en: 'Discus', grade: 'rare', habitat: 'rain_river', sizeMin: 12.0, sizeMax: 25.0, cond: 0.03, weightMin: 0.046, weightMax: 0.53, basePrice: 2440, desc: '비 오는 날 강에 모습을 드러내는 원반처럼 납작한 화려한 관상어.' },
    { base: 'fish_flashlight_fish', id: 'kubejs:fish_flashlight_fish', name: '발광어', en: 'Flashlight Fish', grade: 'rare', habitat: 'night_sea', sizeMin: 8.0, sizeMax: 20.0, cond: 0.014, weightMin: 0.01, weightMax: 0.13, basePrice: 2850, desc: '눈 아래 발광기로 푸른 빛을 반짝이는 물고기. 밤 바다에서 잘 물린다.' },
    { base: 'fish_john_dory', id: 'kubejs:fish_john_dory', name: '달고기', en: 'John Dory', grade: 'rare', habitat: 'sea', sizeMin: 30.0, sizeMax: 70.0, cond: 0.016, weightMin: 0.38, weightMax: 6.15, basePrice: 2580, desc: '옆구리에 달 모양 검은 점이 있는 납작한 바다 물고기.' },
    { base: 'fish_stonefish', id: 'kubejs:fish_stonefish', name: '스톤피쉬', en: 'Stonefish', grade: 'rare', habitat: 'sea', sizeMin: 20.0, sizeMax: 40.0, cond: 0.032, weightMin: 0.225, weightMax: 2.29, basePrice: 2580, desc: '바위처럼 위장한 등에 독가시가 있는 바다 물고기. 함부로 만지지 말자.' },
    { base: 'fish_pearlfish', id: 'kubejs:fish_pearlfish', name: '첨치', en: 'Pearlfish', grade: 'rare', habitat: 'night_sea', sizeMin: 15.0, sizeMax: 40.0, cond: 0.003, weightMin: 0.01, weightMax: 0.22, basePrice: 2850, desc: '조개나 해삼 속에 숨어 사는 장어처럼 긴 물고기. 밤 바다에서 잘 물린다.' },
    { base: 'fish_spinefish', id: 'kubejs:fish_spinefish', name: '가시고기', en: 'Spinefish', grade: 'rare', habitat: 'night_river', sizeMin: 8.0, sizeMax: 18.0, cond: 0.012, weightMin: 0.01, weightMax: 0.08, basePrice: 2880, desc: '등줄을 따라 날카로운 가시가 돋은 가시고기. 밤 강에서 잘 물린다.' },
    { base: 'fish_squirrelfish', id: 'kubejs:fish_squirrelfish', name: '얼게돔', en: 'Squirrelfish', grade: 'rare', habitat: 'night_sea', sizeMin: 20.0, sizeMax: 40.0, cond: 0.018, weightMin: 0.127, weightMax: 1.29, basePrice: 2850, desc: '큰눈의 붉은빛 어종. 밤이 되면 바위틈에서 모습을 드러낸다.' },
    { base: 'fish_triggerfish', id: 'kubejs:fish_triggerfish', name: '쥐치', en: 'Triggerfish', grade: 'rare', habitat: 'sea', sizeMin: 20.0, sizeMax: 45.0, cond: 0.018, weightMin: 0.127, weightMax: 1.84, basePrice: 2580, desc: '제1등지느러미가 방아쇠처럼 서는 단단한 바다 물고기.' },
    // 전설 (1.3%)
    { base: 'fish_golden_carp', id: 'kubejs:fish_golden_carp', name: '황금 잉어', en: 'Golden Carp', grade: 'legendary', habitat: 'rain_river', sizeMin: 40.0, sizeMax: 110.0, cond: 0.017, weightMin: 1.088, weightMax: 25.34, basePrice: 10000, desc: '비 오는 날 강에서만 모습을 드러내는 황금빛 잉어.' },
    { base: 'fish_marlin', id: 'kubejs:fish_marlin', name: '청새치', en: 'Blue Marlin', grade: 'legendary', habitat: 'sea', sizeMin: 120.0, sizeMax: 320.0, cond: 0.008, weightMin: 13.824, weightMax: 293.6, basePrice: 14706, desc: '긴 창처럼 뻗은 주둥이의 대양 사냥꾼.' },
    { base: 'fish_anglerfish', id: 'kubejs:fish_anglerfish', name: '심해 아귀', en: 'Anglerfish', grade: 'legendary', habitat: 'night_sea', sizeMin: 35.0, sizeMax: 120.0, cond: 0.016, weightMin: 0.686, weightMax: 30.97, basePrice: 12353, desc: '어둠 속에서 미끼를 반짝이는 심해의 괴어. 밤 바다에서 잘 물린다.' },
    { base: 'fish_swordfish', id: 'kubejs:fish_swordfish', name: '황새치', en: 'Swordfish', grade: 'legendary', habitat: 'sea', sizeMin: 120.0, sizeMax: 350.0, cond: 0.0075, weightMin: 12.96, weightMax: 360.15, basePrice: 14706, desc: '긴 창처럼 길게 뻗은 주둥이로 먹이를 베는 대양의 검객. 최대 4.5m·500kg 넘게 자란다.' },
    { base: 'fish_sunfish', id: 'kubejs:fish_sunfish', name: '개복치', en: 'Ocean Sunfish', grade: 'legendary', habitat: 'sea', sizeMin: 150.0, sizeMax: 300.0, cond: 0.011, weightMin: 32.67, weightMax: 332.64, basePrice: 14700, desc: '높은 등·뒷지느러미만 남고 꼬리는 잘린 듯한 거대한 원반. 먼바다를 떠다닌다.' },
    { base: 'fish_coelacanth', id: 'kubejs:fish_coelacanth', name: '실러캔스', en: 'Coelacanth', grade: 'legendary', habitat: 'rain_sea', sizeMin: 120.0, sizeMax: 200.0, cond: 0.0115, weightMin: 17.49, weightMax: 103.04, basePrice: 14700, desc: '자루처럼 뻗은 엽지느러미를 가진 살아있는 화석. 비 오는 바다에 나타난다.' },
    { base: 'fish_hammerhead', id: 'kubejs:fish_hammerhead', name: '귀상어', en: 'Hammerhead Shark', grade: 'legendary', habitat: 'sea', sizeMin: 300.0, sizeMax: 500.0, cond: 0.0042, weightMin: 99.79, weightMax: 588.0, basePrice: 13500, desc: '망치 모양 머리 양끝의 눈으로 사방을 살피는 대형 상어. 바다에서 잡힌다.' },
    { base: 'fish_manta_ray', id: 'kubejs:fish_manta_ray', name: '쥐가오리', en: 'Giant Manta Ray', grade: 'legendary', habitat: 'clear_sea', sizeMin: 300.0, sizeMax: 700.0, cond: 0.005, weightMin: 118.8, weightMax: 1920.8, basePrice: 14200, desc: '날개처럼 넓은 가슴지느러미로 바다를 나는 거대한 쥐가오리. 맑은 바다에서 잘 물린다.' },
    { base: 'fish_seadragon', id: 'kubejs:fish_seadragon', name: '나뭇잎 해룡', en: 'Leafy Seadragon', grade: 'legendary', habitat: 'rain_sea', sizeMin: 20.0, sizeMax: 45.0, cond: 0.0012, weightMin: 0.01, weightMax: 0.123, basePrice: 11500, desc: '나뭇잎처럼 생긴 돌기를 달고 해초 사이를 떠도는 전설의 해룡. 비 오는 바다에 나타난다.' },
    { base: 'fish_giant_squid', id: 'kubejs:fish_giant_squid', name: '대왕오징어', en: 'Giant Squid', grade: 'legendary', habitat: 'night_sea', sizeMin: 600.0, sizeMax: 1200.0, cond: 0.00022, weightMin: 41.82, weightMax: 425.8, basePrice: 14600, desc: '심해의 어둠을 가르는 붉은 거대 두족류. 촉완으로 배를 휘감는 밤 바다의 공포.' },
    { base: 'fish_opah', id: 'kubejs:fish_opah', name: '붉평치', en: 'Opah', grade: 'legendary', habitat: 'sea', sizeMin: 100.0, sizeMax: 200.0, cond: 0.012, weightMin: 10.56, weightMax: 107.52, basePrice: 14100, desc: '달빛처럼 붉은 지느러미와 은빛 점무늬를 지닌 심해의 대형 어종. 온몸으로 헤엄친다.' },
    { base: 'fish_halibut', id: 'kubejs:fish_halibut', name: '넙치', en: 'Halibut', grade: 'legendary', habitat: 'sea', sizeMin: 80.0, sizeMax: 220.0, cond: 0.008, weightMin: 3.604, weightMax: 95.41, basePrice: 14100, desc: '눈이 한쪽에 모인 대형 넙치. 심해 바닥에 납작 엎드려 산다.' },
    { base: 'fish_trevally', id: 'kubejs:fish_trevally', name: '잿방어', en: 'Trevally', grade: 'legendary', habitat: 'sea', sizeMin: 60.0, sizeMax: 160.0, cond: 0.012, weightMin: 2.281, weightMax: 55.05, basePrice: 14100, desc: '무리 지어 먼바다를 누비는 대형 전갱이과의 사냥꾼.' },
    { base: 'fish_parrotfish', id: 'kubejs:fish_parrotfish', name: '비늘돔', en: 'Parrotfish', grade: 'legendary', habitat: 'clear_sea', sizeMin: 40.0, sizeMax: 100.0, cond: 0.014, weightMin: 0.788, weightMax: 15.68, basePrice: 14100, desc: '부리처럼 단단한 이빨로 산호를 갉아 먹는 화려한 물고기. 맑은 바다에서 잘 물린다.' },
    { base: 'fish_koi', id: 'kubejs:fish_koi', name: '무늬잉어', en: 'Koi', grade: 'legendary', habitat: 'rain_river', sizeMin: 40.0, sizeMax: 110.0, cond: 0.017, weightMin: 0.957, weightMax: 25.34, basePrice: 10000, desc: '비 오는 날 강에 모습을 드러내는 붉고 흰 무늬의 잉어. 행운을 부른다.' },
    { base: 'fish_ratfish', id: 'kubejs:fish_ratfish', name: '은상어', en: 'Ratfish', grade: 'legendary', habitat: 'night_sea', sizeMin: 40.0, sizeMax: 100.0, cond: 0.008, weightMin: 0.451, weightMax: 8.96, basePrice: 13950, desc: '큰눈과 뾰족한 꼬리를 가진 심해의 살아있는 화석. 밤 바다에서 잘 물린다.' },
    { base: 'fish_snailfish', id: 'kubejs:fish_snailfish', name: '꼼치', en: 'Snailfish', grade: 'legendary', habitat: 'night_sea', sizeMin: 30.0, sizeMax: 80.0, cond: 0.006, weightMin: 0.143, weightMax: 3.44, basePrice: 13950, desc: '젤리처럼 물컹한 몸으로 심해 바닥을 누비는 꼼치. 밤 바다에서 잘 물린다.' },
    { base: 'fish_stingray', id: 'kubejs:fish_stingray', name: '가오리', en: 'Stingray', grade: 'legendary', habitat: 'sea', sizeMin: 80.0, sizeMax: 250.0, cond: 0.006, weightMin: 2.703, weightMax: 105.0, basePrice: 14100, desc: '넓은 날개를 펼쳐 바다를 나는 대형 가오리. 꼬리에 독침이 있다.' },
    { base: 'fish_hagfish', id: 'kubejs:fish_hagfish', name: '먹장어', en: 'Hagfish', grade: 'legendary', habitat: 'night_sea', sizeMin: 40.0, sizeMax: 120.0, cond: 0.0025, weightMin: 0.141, weightMax: 4.84, basePrice: 13950, desc: '끈끈한 점액을 뿜어 심해의 사체를 파먹는 턱 없는 장어. 밤 바다에서 잘 물린다.' },
    { base: 'fish_sheepshead_wrasse', id: 'kubejs:fish_sheepshead_wrasse', name: '양놀래기', en: 'Sheepshead Wrasse', grade: 'legendary', habitat: 'sea', sizeMin: 30.0, sizeMax: 90.0, cond: 0.015, weightMin: 0.356, weightMax: 12.25, basePrice: 14100, desc: '양 이빨처럼 납작한 이빨로 갑각류를 부숴 먹는 대형 놀래기.' },
    // 신화 (0.2%)
    { base: 'fish_dragon_carp', id: 'kubejs:fish_dragon_carp', name: '용왕의 비단잉어', en: 'Dragon King Silk Carp', grade: 'mythic', habitat: 'any', sizeMin: 80.0, sizeMax: 245.8, cond: 0.012, weightMin: 6.144, weightMax: 199.59, basePrice: 50000, desc: '용왕이 수놓은 비늘을 입었다는 전설의 신화 어종. 바다와 강 모두에 출현한다.' },
    { base: 'fish_shark', id: 'kubejs:fish_shark', name: '상어', en: 'Shark', grade: 'mythic', habitat: 'sea', sizeMin: 150.0, sizeMax: 450.0, cond: 0.01, weightMin: 33.75, weightMax: 1020.6, basePrice: 54545, desc: '등지느러미를 세우고 바다를 지배하는 최상위 포식자. 성체는 4m·900kg을 훌쩍 넘긴다.' },
    { base: 'fish_oarfish', id: 'kubejs:fish_oarfish', name: '산갈치', en: 'Giant Oarfish', grade: 'mythic', habitat: 'sea', sizeMin: 500.0, sizeMax: 800.0, cond: 0.0005, weightMin: 55.0, weightMax: 286.72, basePrice: 55500, desc: '은빛 리본 같은 몸에 붉은 머리깃이 달린 심해의 전설. 노처럼 긴 배지느러미가 있다.' },
    { base: 'fish_orca', id: 'kubejs:fish_orca', name: '범고래', en: 'Orca', grade: 'mythic', habitat: 'sea', sizeMin: 500.0, sizeMax: 900.0, cond: 0.009, weightMin: 990.0, weightMax: 7348.32, basePrice: 55500, desc: '흑백 무늬와 높은 등지느러미를 가진 바다의 최상위 사냥꾼. 무리 지어 다닌다.' },
    { base: 'fish_whale', id: 'kubejs:fish_whale', name: '고래', en: 'Whale', grade: 'mythic', habitat: 'sea', sizeMin: 1000.0, sizeMax: 1600.0, cond: 0.0105, weightMin: 15000.0, weightMax: 40000.0, basePrice: 55500, desc: '바다를 통째로 삼킨 듯한 거대한 혹등고래. 몸길이 10~16m, 무게 15~40t에 이른다.' },
    { base: 'fish_great_white_shark', id: 'kubejs:fish_great_white_shark', name: '백상아리', en: 'Great White Shark', grade: 'mythic', habitat: 'sea', sizeMin: 350.0, sizeMax: 600.0, cond: 0.0105, weightMin: 500.0, weightMax: 2000.0, basePrice: 55500, desc: '삼각형 이빨과 회백색 몸통의 바다 포식자. 6m·2t에 이르는 최상위 어종이다.' },
    { base: 'fish_whale_shark', id: 'kubejs:fish_whale_shark', name: '고래상어', en: 'Whale Shark', grade: 'mythic', habitat: 'sea', sizeMin: 800.0, sizeMax: 1400.0, cond: 0.0085, weightMin: 4000.0, weightMax: 20000.0, basePrice: 55500, desc: '점박이 등에 14m까지 자라는 바다의 온순한 거인. 거대한 입을 벌려 플랑크톤을 쓸어 담는다.' },
    { base: 'fish_basking_shark', id: 'kubejs:fish_basking_shark', name: '돌묵상어', en: 'Basking Shark', grade: 'mythic', habitat: 'sea', sizeMin: 600.0, sizeMax: 1000.0, cond: 0.005, weightMin: 950.4, weightMax: 5600.0, basePrice: 55000, desc: '거대한 입을 활짝 벌려 플랑크톤을 걸러 먹는 온순한 거인. 등지느러미가 유난히 높다.' },
    { base: 'fish_void_squid', id: 'kubejs:fish_void_squid', name: '공허 오징어', en: 'Void Squid', grade: 'mythic', habitat: 'night_sea', sizeMin: 100.0, sizeMax: 250.0, cond: 0.0045, weightMin: 3.96, weightMax: 78.75, basePrice: 55300, desc: '공허의 어둠에서 헤엄쳐 나온 거대 오징어. 심연의 빛을 내뿜는다.' },
    { base: 'fish_vampire_squid', id: 'kubejs:fish_vampire_squid', name: '흡혈오징어', en: 'Vampire Squid', grade: 'mythic', habitat: 'night_sea', sizeMin: 50.0, sizeMax: 120.0, cond: 0.006, weightMin: 0.66, weightMax: 11.61, basePrice: 55300, desc: '망토처럼 이어진 팔막을 펼쳐 어둠을 유영하는 심해의 흡혈오징어.' },
    { base: 'fish_dragonfish', id: 'kubejs:fish_dragonfish', name: '용고기', en: 'Dragonfish', grade: 'mythic', habitat: 'night_sea', sizeMin: 30.0, sizeMax: 80.0, cond: 0.006, weightMin: 0.143, weightMax: 3.44, basePrice: 55300, desc: '용의 수염 같은 긴 턱수염과 창날 같은 이빨을 가진 심해의 포식자. 밤 바다에서 잘 물린다.' },
    { base: 'fish_frilled_shark', id: 'kubejs:fish_frilled_shark', name: '주름상어', en: 'Frilled Shark', grade: 'mythic', habitat: 'sea', sizeMin: 100.0, sizeMax: 300.0, cond: 0.006, weightMin: 5.28, weightMax: 181.44, basePrice: 55300, desc: '아가미가 주름처럼 늘어선 고대 상어. 뱀장어처럼 몸을 굽혀 사냥한다.' },
  ]
  var FISH_BY_ID = {}
  var FISH_BY_BASE = {}
  var fi
  for (fi = 0; fi < FISH.length; fi++) {
    FISH_BY_ID[FISH[fi].id] = FISH[fi]
    FISH_BY_BASE[FISH[fi].base] = FISH[fi]
  }

  // ── 장력 밀당 미니게임 상수 ──────────────────────────────────────
  var TENSION = {
    introMs: 600,           // 라운드 시작 전 준비 시간(클라·서버 공통, 1000→600)
    startProgress: 0.30,   // 시작 진행도(0~1) — 잠깐 벗어나도 바로 끝나지 않는 완충
    winAt: 1.0,
    loseAt: 0.0,
    substepMs: 25,         // 서버·클라 공통 물리 적분 간격
    stateIntervalMs: 100,  // 서버가 권위 상태를 내려 주는 주기
    cursorStart: 0,          // 2026-12-28 형락님 "낚시 제일 왼쪽에서부터 시작" — 커서 시작 x = 0
    zoneMargin: 0.035      // 박스가 막대 끝에 닿지 않게 두는 여백
  }

  function clamp(v, lo, hi) {
    var n = Number(v)
    if (isNaN(n)) n = lo
    if (n < lo) return lo
    if (n > hi) return hi
    return n
  }
  function clamp01(v) { return clamp(v, 0, 1) }
  function frac01(v) { var n = Number(v); if (!isFinite(n)) return 0; return n - Math.floor(n) }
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
  function baitOf(itemId) { return BAIT_BY_ID[normId(itemId)] || null }
  function baitByBase(base) {
    var b = String(base || '')
    if (b.indexOf('kubejs:') === 0) b = b.substring(7)
    return BAIT_BY_BASE[b] || null
  }
  function rodOf(itemId) {
    var id = normId(itemId)
    if (ROD_BY_ID[id]) return ROD_BY_ID[id]
    if (id === 'minecraft:fishing_rod') return DEFAULT_ROD
    return null
  }
  function rodByLevel(lv) {
    var n = Math.floor(Number(lv) || 0)
    if (n <= 0) return DEFAULT_ROD
    return ROD_BY_LEVEL[n] || null
  }
  //   낚싯대 스택의 fish_rod_lv(custom_data) 를 읽어 레벨(1~10)을 돌려준다. 데이터가 없으면 아이템 base 로 승계.
  function rodLevelOfTag(tag, itemId) {
    if (tag) {
      var n = NaN
      try { if (typeof tag.getInt === 'function') n = Number(tag.getInt('fish_rod_lv')) } catch (e1) {}
      try { if (!(n > 0) && typeof tag.getDouble === 'function') n = Number(tag.getDouble('fish_rod_lv')) } catch (e2) {}
      try { if (!(n > 0) && tag['fish_rod_lv'] !== undefined && tag['fish_rod_lv'] !== null) n = Number(tag['fish_rod_lv']) } catch (e3) {}
      if (isFinite(n) && n >= 1) {
        if (n > 10) n = 10
        return Math.floor(n)
      }
    }
    var id = normId(itemId)
    var b = id.indexOf('kubejs:') === 0 ? id.substring(7) : id
    return ROD_LEGACY_LEVEL[b] || 0
  }
  //   스택의 custom_data 태그를 꺼낸다(서버 tagOfStack 과 같은 방식 · 실패 시 null)
  function stackCustomTag(stack) {
    if (!stack) return null
    try {
      var dc = Java.loadClass('net.minecraft.core.component.DataComponents')
      if (dc && dc.CUSTOM_DATA) {
        var cd = stack.get(dc.CUSTOM_DATA)
        if (cd) {
          if (typeof cd.copyTag === 'function') return cd.copyTag()
          if (cd.tag) return cd.tag
        }
      }
    } catch (e1) {}
    try { var t = stack.nbt; if (t) return (typeof t.copy === 'function') ? t.copy() : t } catch (e2) {}
    return null
  }
  //   낚싯대 스택 → 레벨 정의(1~10). 낚싯대가 아니면 null.
  //   tagArg 를 주면 그 custom_data 태그를 그대로 읽는다(클라 툴팁은 fishTagOf 결과를 넘긴다).
  function rodDefOfStack(stack, tagArg) {
    if (!stack) return null
    var id = ''
    try { id = String(stack.id) } catch (e0) { return null }
    if (!ROD_BY_ID[id]) return null
    var tag = null
    if (tagArg !== undefined) tag = tagArg
    else { try { tag = stackCustomTag(stack) } catch (e1) { tag = null } }
    var lv = rodLevelOfTag(tag, id)
    if (!(lv >= 1)) return null
    return ROD_BY_LEVEL[lv] || null
  }
  // ── 낚싯대 강화 확률/판정 ───────────────────────────────────────
  //   lv: 현재 레벨(1~9). 없거나 10이면 null.
  function enhanceOdds(lv) {
    return ENHANCE[Math.floor(Number(lv) || 0)] || null
  }
  //   Forge 와 같은 100 정수 롤: roll(0~99) < succ → 'success', 그 밖은 'stay'. (하락·파괴 없음)
  function enhanceRoll(lv, roll100) {
    var o = enhanceOdds(lv)
    if (!o) return 'max'
    var r = Math.floor(Number(roll100) || 0)
    if (r < 0) r = 0
    if (r > 99) r = 99
    return r < Number(o.succ) ? 'success' : 'stay'
  }
  // ── 파츠 도우미 ────────────────────────────────────────────────
  function partOf(base) { return PART_BY_BASE[String(base || '')] || null }
  function defaultPartEquip() {
    return { bobber: DEFAULT_PART_EQUIP.bobber, reel: DEFAULT_PART_EQUIP.reel, line: DEFAULT_PART_EQUIP.line, hook: DEFAULT_PART_EQUIP.hook }
  }
  //   equipMap = { bobber:'bobber_bar', reel:'reel_baitcast', line:'line_fluoro', hook:'hook_double' } → 종류별 파츠 정의 4개
  function resolveParts(equipMap) {
    var out = {}
    for (var i = 0; i < PART_KINDS.length; i++) {
      var k = PART_KINDS[i]
      var want = equipMap ? String(equipMap[k] || '') : ''
      var def = want ? PART_BY_BASE[want] : null
      if (!def || def.kind !== k) def = PART_BY_BASE[DEFAULT_PART_EQUIP[k]]
      out[k] = def
    }
    return out
  }
  //   파츠 4종 효과를 곱연산 묶음으로 — 없으면 전부 기본(중립)
  function partsMods(parts) {
    var p = parts || resolveParts(null)
    var e = function (kind) { return (p && p[kind] && p[kind].effects) ? p[kind].effects : {} }
    var bE = e('bobber'), rE = e('reel'), lE = e('line'), hE = e('hook')
    return {
      boxMult: Number(rE.boxMult || 1),
      chargeMult: Number(rE.chargeMult || 1),
      decayMult: Number(bE.decayMult || 1) * Number(rE.decayMult || 1) * Number(lE.decayMult || 1),
      biteMult: Number(bE.biteMult || 1),
      sizeBias: Number(hE.sizeBias || 1),
      lineSave: Number(lE.lineSave || 0),
      gradeMult: hE.gradeMult || null
    }
  }
  //   미끼 gradeMult × 바늘 gradeMult 결합(둘 다 없으면 null)
  function combineGradeMult(baitMult, hookMult) {
    if (!baitMult && !hookMult) return null
    var out = {}
    var ids = ['common', 'uncommon', 'rare', 'legendary', 'mythic']
    for (var i = 0; i < ids.length; i++) {
      var id = ids[i]
      var a = (baitMult && baitMult[id] !== undefined) ? Number(baitMult[id]) : 1
      var b = (hookMult && hookMult[id] !== undefined) ? Number(hookMult[id]) : 1
      out[id] = a * b
    }
    return out
  }
  function allIds() {
    // 바닐라 아이템(복어)은 우리가 등록한 kubejs:fish_* 가 아니므로 뺀다 — F.fishOf('minecraft:pufferfish') 로는 잡힌다.
    var out = []
    for (var i = 0; i < FISH.length; i++) if (!FISH[i].vanilla) out.push(FISH[i].id)
    return out
  }
  function fishListForGrade(gradeId) {
    var out = []
    for (var i = 0; i < FISH.length; i++) if (FISH[i].grade === gradeId) out.push(FISH[i])
    return out
  }

  // ── 바이옴 → 물 종류 ────────────────────────────────────────────
  //   'sea' = ocean 계열(ocean·deep_ocean·warm/lukewarm/cold/frozen_ocean 등)
  //   'river' = river 계열(river·frozen_river)
  //   그 외(연못·호수·늪·해변·평원…)는 '' → 물고기를 잡을 수 없다.
  function waterKindOf(biomeId) {
    var s = String(biomeId || '').toLowerCase()
    if (!s) return ''
    if (s.indexOf('ocean') >= 0) return 'sea'
    if (s.indexOf('river') >= 0) return 'river'
    return ''
  }

  // ── 등급 추첨 ───────────────────────────────────────────────────
  //   luck = 행운의 바다 인챗트 레벨(0~3)
  //   rain = 비/천둥이면 true → 희귀~신화 가중치 살짝 상승
  //   baitGradeMult = 미끼의 등급 가중치 배율(없으면 1)
  //   weight 하한은 0보다 큰 아주 작은 값(0.0001)으로만 막는다. luck=0·비 아님·미끼 없음이면 표 weight 합이 정확히 100.0.
  function gradeWeights(luck, rain, baitGradeMult) {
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
      if (rain && FISHING.rainGradeMult[g.id]) w = w * FISHING.rainGradeMult[g.id]
      if (baitGradeMult && baitGradeMult[g.id] !== undefined) w = w * Number(baitGradeMult[g.id])
      if (!(w > 0)) w = 0.0001
      out.push({ id: g.id, weight: w })
    }
    return out
  }
  //   roll: 0 이상 1 미만
  function pickGrade(roll, luck, rain, baitGradeMult) {
    var ws = gradeWeights(luck, rain, baitGradeMult)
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

  // ── 어종 추첨 — 3축 서식 (수역 · 시간 · 날씨) ─────────────────────────────
  //   ctx = { water: 'sea' | 'river', night: true/false, rain: true/false }   (구형 ctx.habitat: 'sea' | 'fresh' 도 인식)
  //   수역 : 반대 수역 서식은 0, 같은 수역은 기본 1.5('any' 용왕의 비단잉어는 0.6 — 강·바다 모두)
  //   시간 : 'night'(밤) → 밤 ×2.0 / 낮 ×0 · 'day'(낮) → 낮 ×2.0 / 밤 ×0 · 무관 ×1   (2026-12-29 완전 차단)
  //   날씨 : 'rain'(비) → 비 ×2.0 / 맑음 ×0 · 'clear'(맑음) → 맑음 ×2.0 / 비 ×0 · 무관 ×1 (2026-12-29 완전 차단)
  //   → 시간·날씨가 다르면 후보 0. 그래서 어떤 등급은 특정 조합에서 통째로 빌 수 있다 —
  //     호출부(Fishing_Server_v1.js rollFishFor)가 pickFish null 이면 다른 등급으로 최대 8번 다시 뽑고, 그래도 없으면 F.FISH[0] 폴백.
  function habitatSpecOf(habitat) {
    return HABITAT_SPEC[String(habitat || '')] || null
  }
  function habitatWeight(habitat, ctx) {
    var spec = habitatSpecOf(habitat)
    if (!spec) return 0
    var water = ''
    if (ctx) {
      var cw = String(ctx.water || '')
      if (cw === 'sea' || cw === 'river') water = cw
      else if (String(ctx.habitat) === 'sea') water = 'sea'
      else if (String(ctx.habitat) === 'fresh' || String(ctx.habitat) === 'river') water = 'river'
    }
    if (water !== 'sea' && water !== 'river') water = 'river'
    if (spec.water !== 'any' && spec.water !== water) return 0
    var w = Number(HABITAT_WEIGHT.water[spec.water])
    if (!(w > 0)) w = 1.5
    var night = !!(ctx && ctx.night)
    var rain = !!(ctx && ctx.rain)
    if (spec.time === 'night') w = w * (night ? HABITAT_WEIGHT.timeMatch : HABITAT_WEIGHT.timeMiss)
    else if (spec.time === 'day') w = w * (night ? HABITAT_WEIGHT.timeMiss : HABITAT_WEIGHT.timeMatch)
    if (spec.weather === 'rain') w = w * (rain ? HABITAT_WEIGHT.weatherMatch : HABITAT_WEIGHT.weatherMiss)
    else if (spec.weather === 'clear') w = w * (rain ? HABITAT_WEIGHT.weatherMiss : HABITAT_WEIGHT.weatherMatch)
    return w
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
    if (!(total > 0)) {
      // 이 물 종류에 나올 어종이 없는 등급(예: 바다의 전설 황금 잉어 자리) → 못 뽑음
      return null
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
  //   uSize: 크기 난수(0 이상 1 미만). uWeight: 살집 난수 — 같은 길이라도 마른 개체 0.88배 ~ 살찐 개체 1.12배.
  //   무게는 크기와 따로 뽑지 않고 길이-무게 관계 W(kg) = cond × L(cm)^3 / 1000 × 살집 으로 계산한다.
  //   (예전엔 크기·무게를 독립으로 뽑아 44cm에 0.7kg, 21cm에 0.06kg 같은 조합이 나왔다.)
  //   perfect=true 면 크기 +15%(어종 최대에서 잘림), 무게는 커진 길이로 다시 계산한다.
  //   sizeBias: 치우침 배율(기본 1). 황금 떡밥은 0.62 → 거듭제곱 지수가 낮아져 큰 개체가 자주 나온다.
  function weightOfSize(fish, cm, uWeight) {
    var cond = Number(fish.cond)
    if (!(cond > 0)) cond = 0.012
    var flesh = 0.88 + 0.24 * clamp01(uWeight)
    return round2(cond * Math.pow(Number(cm), 3) / 1000 * flesh)
  }
  function rollCatch(fish, uSize, uWeight, perfect, sizeBias) {
    var bias = Number(sizeBias)
    if (!(bias > 0)) bias = 1
    var exp = SKEW * bias
    var sr = Math.pow(clamp01(uSize), exp)
    var sizeCm = round1(Number(fish.sizeMin) + (Number(fish.sizeMax) - Number(fish.sizeMin)) * sr)
    if (perfect) {
      sizeCm = round1(Math.min(Number(fish.sizeMax), sizeCm * 1.15))
    }
    var weightKg = weightOfSize(fish, sizeCm, uWeight)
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
  function fmtTime(ms) {
    var t = Math.max(0, Math.floor(Number(ms) / 1000))
    var m = Math.floor(t / 60)
    var s = t % 60
    return String(m) + ':' + (s < 10 ? '0' : '') + String(s)
  }
  function itemName(fish, tierId) {
    if (!fish) return ''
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
  //   data = { sizeCm, weightKg, tier, price, perfect, record, first, serverRecord }
  function tooltipLines(fish, data) {
    var out = []
    if (!fish) return out
    var g = gradeOf(fish.grade)
    var d = data || {}
    var cm = Number(d.sizeCm)
    var kg = Number(d.weightKg)
    var hasData = isFinite(cm) && isFinite(kg) && cm > 0 && kg > 0
    var tier = d.tier ? String(d.tier) : (hasData ? tierOfRatios(sizeRatioOf(fish, cm), weightRatioOf(fish, kg)) : 'normal')
    out.push('§7등급: ' + g.color + g.name + ' §8· 서식 ' + (HABITAT_LABEL[fish.habitat] || '강 · 바다'))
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
    out.push('§8/물고기판매 · /물고기도감 · /낚시상점')
    return out
  }
  function baitTooltipLines(bait, count) {
    var out = []
    if (!bait) return out
    var e = bait.effects || {}
    out.push('§7효과: §f' + bait.summary)
    out.push('§7입질 대기 §f×' + fmt2(e.biteMult) + ' §8· §7포획 범위 §f×' + fmt2(e.boxMult) + ' §8· §7충전 §f×' + fmt2(e.chargeMult) + ' §8· §7이탈 감소 §f×' + fmt2(e.decayMult !== undefined ? e.decayMult : 1))
    if (Number(e.sizeBias || 1) < 1) out.push('§7대어·월척 확률 §6↑')
    out.push('§8낚싯대 커스텀 [미끼] 탭에서 장착하거나 보조손에 들면 미니게임 시작 순간 1개가 소모됩니다.')
    if (count !== undefined && count !== null && isFinite(Number(count))) out.push('§8보유: §f' + Math.floor(Number(count)) + '개')
    out.push('§8' + bait.desc)
    return out
  }
  //   낚싯대 툴팁은 딱 2줄: 아이템 이름(바닐라 표시) / 'Lv.X <이름>'. 다른 수치·확률·장력·진행도 문구 없음.
  function rodTooltipLines(rod) {
    var out = []
    if (!rod) return out
    if (rod.level > 0) out.push('§7Lv.' + rod.level + ' §f' + rod.name)
    return out
  }

  // ── 원신식 좌우 장력 밀당 물리 (서버·클라 공용) ────────────────────
  function tensionOf(gradeId) {
    var g = gradeOf(gradeId)
    return g ? g.tension : GRADES[0].tension
  }
  function tensionBoxPct(gradeId, rodLevel) {
    var d = tensionOf(gradeId)
    var factor = 1
    if (rodLevel !== undefined && rodLevel !== null) {
      var rod = rodByLevel(rodLevel)
      factor = 1 + (Number(rod.boxMult || 1) - 1) * Number(d.rodK !== undefined ? d.rodK : 1)
    }
    return round1(d.half * 2 * factor * 100)
  }
  // ── 2026-12-29 장력 이동 패턴 엔진 v2 ───────────────────────────────
  //   형락님 "패턴을 다양하게 어렵게해보자" · "최고속도 95퍼까지 바꾸고" · "아니 왼쪽 벽 시작하고"
  //           · "왼쪽끝이나 오른쪽끝에 애가 안멈춰있게 잘해봐".
  //   기존 사인 3중 합 대신, 라운드 시드(patSeed)로 결정론적 '이동 스케줄'(구간 목록)을 만든다.
  //   · 서버·클라가 같은 round(patSeed·patLevel·cursorV·timeLimit·wallHalf)로 같은 스케줄을 계산 → 오차 0.
  //   · 모든 이동은 등가속 램프 사다리꼴 속도 프로파일이라 순간 속도의 최대값 = 구간 최고 속도(v) 이고,
  //     v 는 방향별 하드 캡을 넘지 않는다 — 오른쪽(v>0) ≤ 0.85 × cursorV · 왼쪽(v<0) ≤ 0.82 × cursorV.
  //     (2026-12-29 형락님 "올림 85 내림 82퍼" — 100% 초과 금지, 꾹 누른 커서로 100% 따라잡기 가능.)
  //   · t=0 은 왼쪽 벽에 딱 붙은 박스 중심(u=wallHalf)에서 시작 — clampZone 에 가려 멈춰 보이는 구간 없이
  //     0초부터 바로 오른쪽으로 출발한다(2026-12-29 형락님 "그래 바로 출발" — startHold 0 · startRamp 0.05).
  //   · 벽 정체 금지: 출발 이후 모든 목표 위치를 실제 포획 범위 반폭 wallHalf 안쪽 여백 [wallHalf+pad, 1−wallHalf−pad]
  //     안에서만 움직인다 → 게임 도중 clampZone 이 끝벽에 붙는 일 자체가 없다(벽 정체 0초).
  //   · 등급(patLevel 0 일반 → 4 신화)이 오를수록 램프·정지가 짧아지고 어려운 패턴 가중치가 커진다.
  var PATTERN_VERSION = 3
  var PATTERN_CAP_UP = 0.85     // 오른쪽(증가·올림) 방향 순간 속도 상한 × cursorV (2026-12-29 형락님 "올림 85")
  var PATTERN_CAP_DOWN = 0.82   // 왼쪽(하강·내림) 방향 순간 속도 상한 × cursorV (2026-12-29 형락님 "내림 82퍼")
  var PATTERN_WALL_PAD = 0.03
  var PATTERN_NAMES = ['glide', 'dash', 'fakeout', 'jitter', 'stopGo', 'stair', 'breath', 'wave', 'wallTap', 'dashStopReturn', 'feintDash', 'shuttle']
  //   패턴 12종(기본 유영 glide 포함 · 특수 패턴 11종):
  //     glide          기본 유영 — 느긋하게 반대편으로
  //     dash           전력 질주 — 먼 쪽 끝까지 상한(올림 0.85 · 내림 0.82 cursorV)까지 쫙
  //     fakeout        페이크 반전 — 한쪽으로 달리다 뚝 멈추고 반대로
  //     jitter         잔파도 떨림 — 짧고 빠른 왕복 흔들기
  //     stopGo         급정지 후 재가속 — 숨 고르기 뒤 갑자기 팍
  //     stair          계단식 톡톡 이동 — 짧은 버스트 + 정지를 계단처럼 3~5번
  //     breath         느린 숨 고르기 후 기습 — 천천히 밀리다 상한(올림 0.85 · 내림 0.82 cursorV)으로 급습
  //     wave           진폭 커지는 지그재그 파동 — 좌우 진폭이 점점 커진다
  //     wallTap        끝벽 2연속 페이크 — 오른쪽 끝에 톡 → 살짝 뒤로 → 다시 끝에 톡
  //     dashStopReturn ① 우측 질주 → 급정지 → 왼쪽 복귀
  //     feintDash      ② 중간 급정지 → 왼쪽 페이크 → 우측 급발진
  //     shuttle        ③ 좌우 연속 급발진 셔틀(2~3회 왕복)
  //   램프(dashRamp·stopRamp) — 2026-12-29 형락님 선택 "③ 둘 다 적당히 (커서 반응 살짝↑ + 물고기 반전 살짝 부드럽게)":
  //     기존 대비 약 1.8~2.0배 완화 → 방향 반전 직후 물고기가 갑자기 확 도망가는 체감 완화. startRamp 0.05 는 유지(왼쪽 벽 즉시 출발).
  //   속도 계층 (1.5.78 — 2026-12-29 형락님 "좌쭉 우쭉 하는게 지금많아서" + "셋다" + "그리고 천천히가는거도해" + "지금 다 풀악셀이야"):
  //     · 느림 0.30~0.48 × cursorV : glide(유영) · breath 천천히 밀리기 · stair 계단 한 칸
  //     · 중간 0.48~0.68 × cursorV : wave 지그재그 · stopGo 재가속 · fakeout 페이크 · wallTap 벽톡 · feintDash 첫 질주 · dashStopReturn 복귀
  //     · 빠름 최대 0.85/0.82 × cursorV : dash · shuttle · feintDash 급발진 · dashStopReturn 질주 · breath 기습 — 한방 가속일 때만 잠깐
  //     · 일반·고급의 weights·holdScale·restMin/Max 는 유지하고, 희귀·전설·신화 가중치만 재배분.
  var PAT_TUNE = [
    { // 0 일반 — 기본 유영 70% 위주, 빡센 무빙(페이크·떨림·벽톡·복귀·셔틀) 제외 + 정지 여유 넉넉 (2026-12-29 형락님 "일반 고급 무빙이 넘많아") · 1.5.78 유영 0.30~0.46 느림
      startHoldMin: 0, startHoldMax: 0, startRamp: 0.05, startMin: 0.40, startMax: 0.55,
      glideMin: 0.30, glideMax: 0.46, glideRamp: 0.18,
      dashRamp: 0.23, stopRamp: 0.12, holdScale: 1.30,
      restMin: 0.30, restMax: 0.64,
      jitterFMin: 2.4, jitterFMax: 3.8,
      weights: { glide: 70, stair: 10, stopGo: 6, dash: 5, breath: 4, wave: 5 },
      forced: []
    },
    { // 1 고급 — 기본 유영 50% 중심, 페이크·벽톡·셔틀·복귀 제외 · 필수 패턴 없음 (2026-12-29 완화) · 1.5.78 유영 0.30~0.48 느림
      startHoldMin: 0, startHoldMax: 0, startRamp: 0.05, startMin: 0.42, startMax: 0.58,
      glideMin: 0.30, glideMax: 0.48, glideRamp: 0.14,
      dashRamp: 0.19, stopRamp: 0.10, holdScale: 1.02,
      restMin: 0.25, restMax: 0.52,
      jitterFMin: 2.8, jitterFMax: 4.4,
      weights: { glide: 50, stair: 12, stopGo: 10, dash: 8, breath: 5, wave: 8, jitter: 7 },
      forced: []
    },
    { // 2 희귀 — 1.5.78 풀악셀 완화: dash 14→7 · shuttle 5→3 · feintDash 5→4 · dashStopReturn 6→4 · wallTap 12→7 · 느림/중간(glide 12→16 · stair 4→8 · stopGo 6→10 · breath 6→10 · wave 12→15 · jitter 6→4) · forced 4종→2종
      startHoldMin: 0, startHoldMax: 0, startRamp: 0.05, startMin: 0.45, startMax: 0.62,
      glideMin: 0.30, glideMax: 0.44, glideRamp: 0.10,
      dashRamp: 0.15, stopRamp: 0.075, holdScale: 0.79,
      restMin: 0.13, restMax: 0.30,
      jitterFMin: 3.1, jitterFMax: 4.8,
      weights: { glide: 16, dash: 7, stopGo: 10, jitter: 4, stair: 8, fakeout: 12, breath: 10, wave: 15, wallTap: 7, dashStopReturn: 4, feintDash: 4, shuttle: 3 },
      forced: ['fakeout', 'breath']
    },
    { // 3 전설 — 1.5.78 풀악셀 완화: dash 18→7 · shuttle 6→3 · feintDash 9→6 · dashStopReturn 6→4 · wallTap 10→6 · fakeout 14→10 · 느림/중간(glide 6→16 · stair 6→10 · stopGo 6→10 · breath 8→12 · wave 8→13) · forced 2종(급발진 시그니처 1 + 느림 1)
      //   1.5.77 유지 항목: holdScale 0.68 · rest 0.115~0.30 · jitter 3 · dashRamp 0.11 · stopRamp 0.06
      startHoldMin: 0, startHoldMax: 0, startRamp: 0.05, startMin: 0.46, startMax: 0.64,
      glideMin: 0.30, glideMax: 0.44, glideRamp: 0.075,
      dashRamp: 0.11, stopRamp: 0.06, holdScale: 0.68,
      restMin: 0.115, restMax: 0.30,
      jitterFMin: 3.4, jitterFMax: 5.4,
      weights: { glide: 16, dash: 7, stopGo: 10, jitter: 3, stair: 10, fakeout: 10, breath: 12, wave: 13, wallTap: 6, dashStopReturn: 4, feintDash: 6, shuttle: 3 },
      forced: ['feintDash', 'breath']
    },
    { // 4 신화 — 1.5.78 풀악셀 완화: dash 18→7 · shuttle 8→3 · feintDash 10→6 · dashStopReturn 7→4 · wallTap 10→6 · fakeout 14→10 · 느림/중간(glide 4→14 · stair 5→10 · stopGo 6→10 · breath 7→12 · wave 8→15) · forced 2종(급발진 시그니처 1 + 중간 1)
      //   1.5.77 유지 항목: holdScale 0.51 · rest 0.065~0.182 · jitter 3 · dashRamp 0.08 · stopRamp 0.05
      startHoldMin: 0, startHoldMax: 0, startRamp: 0.05, startMin: 0.48, startMax: 0.66,
      glideMin: 0.30, glideMax: 0.46, glideRamp: 0.055,
      dashRamp: 0.08, stopRamp: 0.05, holdScale: 0.51,
      restMin: 0.065, restMax: 0.182,
      jitterFMin: 3.8, jitterFMax: 6.2,
      weights: { glide: 14, dash: 7, stopGo: 10, jitter: 3, stair: 10, fakeout: 10, breath: 12, wave: 15, wallTap: 6, dashStopReturn: 4, feintDash: 6, shuttle: 3 },
      forced: ['feintDash', 'stopGo']
    }
  ]
  //   Park–Miller 난수(48271) — 2^53 안에서 정확한 정수 연산이라 Rhino·QuickJS·V8 모두 같은 값을 낸다.
  function patSeedNext(st) {
    var s = Math.floor(Number(st.s) || 0)
    if (!(s > 0)) s = 1
    if (s >= 2147483647) s = 2147483646
    s = (s * 48271) % 2147483647
    st.s = s
    return (s - 1) / 2147483646
  }
  function patSeedRange(st, lo, hi) { return lo + (hi - lo) * patSeedNext(st) }
  //   사용 가능한 이동 구간 [lo, hi] = [wallHalf + pad, 1 − wallHalf − pad] — 끝벽 정체 방지 여백.
  function patClampU(b, u) {
    var x = Number(u)
    if (!isFinite(x)) x = (b.lo + b.hi) * 0.5
    if (x < b.lo) return b.lo
    if (x > b.hi) return b.hi
    return x
  }
  //   구간 [lo, hi] 를 0~1 로 본 비율 f 위치
  function patAt(b, f) { return b.lo + (b.hi - b.lo) * f }
  function patW(b) { return b.hi - b.lo }
  function patAtRange(b, f0, f1) { return patAt(b, patSeedRange(b.st, f0, f1)) }
  //   정지 구간(속도 0) — 위치 b.u 그대로
  function patPushHold(b, dur) {
    var d = Number(dur)
    if (!(d > 0.001)) return
    b.segs.push({ kind: 'hold', name: b.tag, t0: b.t, dur: d, u: b.u })
    b.t = b.t + d
  }
  //   이동 구간 — 가속 램프 ra → 정속 v → 감속 램프 rd 의 사다리꼴 속도 곡선.
  //   거리가 짧아 v 까지 못 올라가면 삼각형(피크 = 2D/(ra+rd) < v)으로 자동 축소 → 절대 v 를 넘지 않는다.
  function patPushMove(b, target, frac, ra, rd, allowStart) {
    var u0 = b.u
    var tg = allowStart ? Number(target) : patClampU(b, target)
    var du = tg - u0
    var D = Math.abs(du)
    if (D < 0.0008) return
    //   방향별 하드 캡 — 오른쪽(du>0) 0.85 × cursorV · 왼쪽(du<0) 0.82 × cursorV
    var capV = b.cv * (du < 0 ? PATTERN_CAP_DOWN : PATTERN_CAP_UP)
    var vWant = frac * b.cv
    if (vWant > capV) vWant = capV
    if (!(vWant > 0)) return
    var ta = Number(ra)
    var td = Number(rd)
    if (!(ta > 0.02)) ta = 0.02
    if (!(td > 0.02)) td = 0.02
    var need = 0.5 * vWant * (ta + td)
    var v = vWant
    var dur
    if (D < need) {
      v = 2 * D / (ta + td)
      dur = ta + td
    } else {
      dur = ta + (D - need) / vWant + td
    }
    b.segs.push({ kind: 'move', name: b.tag, t0: b.t, dur: dur, u0: u0, du: du, v: v, ta: ta, td: td })
    b.t = b.t + dur
    b.u = tg
  }
  function patPushJitter(b, dur, amp, omega, rin) {
    b.segs.push({ kind: 'jitter', name: b.tag, t0: b.t, dur: dur, c: b.u, amp: amp, w: omega, rin: rin, rout: rin })
    b.t = b.t + dur
  }
  //   구간 안 위치(0~1). 구간 경계에서 위치는 항상 연속이고 속도는 0으로 시작·종료한다.
  function patSegPos(seg, t) {
    var lt = t - seg.t0
    if (lt < 0) lt = 0
    if (lt > seg.dur) lt = seg.dur
    if (seg.kind === 'hold') return seg.u
    if (seg.kind === 'jitter') {
      var e = 1
      var a
      var bq
      if (lt < seg.rin) { a = lt / seg.rin; e = a * a * (3 - 2 * a) }
      if (seg.dur - lt < seg.rout) { bq = (seg.dur - lt) / seg.rout; var eb = bq * bq * (3 - 2 * bq); if (eb < e) e = eb }
      return seg.c + seg.amp * e * Math.sin(seg.w * lt)
    }
    var D = Math.abs(seg.du)
    var v = seg.v
    var ta = seg.ta
    var td = seg.td
    var dist
    if (lt < ta) {
      dist = 0.5 * (v / ta) * lt * lt
    } else if (lt > seg.dur - td) {
      var x = seg.dur - lt
      dist = D - 0.5 * (v / td) * x * x
    } else {
      dist = 0.5 * v * ta + v * (lt - ta)
    }
    if (dist < 0) dist = 0
    if (dist > D) dist = D
    return seg.u0 + (seg.du >= 0 ? dist : -dist)
  }
  //   다른 패턴 앞의 '자리 잡기' 이동 — 패턴 블록에 섞이지 않게 태그를 rest 로 바꿔 내보낸다.
  function patPrepMove(b, target, frac, ra, rd) {
    var keep = b.tag
    b.tag = 'rest'
    patPushMove(b, target, frac, ra, rd)
    b.tag = keep
  }
  function patPrepHold(b, dur) {
    var keep = b.tag
    b.tag = 'rest'
    patPushHold(b, dur)
    b.tag = keep
  }
  //   ── 패턴 원형들 (b = { t, u, segs, st, cv, tune, level, limit, tag, lo, hi }) ────────────
  function patGlide(b) {
    var tune = b.tune
    var mid = (b.lo + b.hi) * 0.5
    var dir = b.u < mid ? 1 : -1
    var target = dir > 0 ? patAtRange(b, 0.52, 0.90) : patAtRange(b, 0.10, 0.48)
    if (Math.abs(target - b.u) < 0.18 * patW(b)) target = patClampU(b, b.u + dir * 0.26 * patW(b))
    patPushMove(b, target, patSeedRange(b.st, tune.glideMin, tune.glideMax), tune.glideRamp, tune.glideRamp)
  }
  function patDash(b) {
    var tune = b.tune
    var mid = (b.lo + b.hi) * 0.5
    var dir = b.u <= mid ? 1 : -1
    var target = dir > 0 ? patAtRange(b, 0.88, 1.00) : patAtRange(b, 0.00, 0.12)
    if (Math.abs(target - b.u) < 0.35 * patW(b)) {
      dir = -dir
      target = dir > 0 ? patAtRange(b, 0.88, 1.00) : patAtRange(b, 0.00, 0.12)
    }
    patPushMove(b, target, patSeedRange(b.st, 0.90, 0.95), tune.dashRamp, tune.stopRamp)
    patPushHold(b, patSeedRange(b.st, 0.02, 0.08) * tune.holdScale)
  }
  function patFakeout(b) {
    var tune = b.tune
    var mid = (b.lo + b.hi) * 0.5
    var dir = b.u <= mid ? 1 : -1
    var room1 = dir > 0 ? b.hi - b.u : b.u - b.lo
    var d1 = patSeedRange(b.st, 0.16, 0.34) * patW(b)
    if (d1 > room1) d1 = room1 > 0.08 * patW(b) ? room1 : 0.08 * patW(b)
    var mid1 = patClampU(b, b.u + dir * d1)
    //   1.5.78 속도 계층: fakeout 이동 구간은 중간(0.54~0.68 × cv) — 방향 반전 페이크는 그대로, 풀악셀만 내림
    patPushMove(b, mid1, patSeedRange(b.st, 0.58, 0.68), tune.dashRamp, tune.stopRamp)
    patPushHold(b, patSeedRange(b.st, 0.06, 0.14) * tune.holdScale)
    var room2 = dir > 0 ? mid1 - b.lo : b.hi - mid1
    var d2 = patSeedRange(b.st, 0.22, 0.42) * patW(b)
    if (d2 > room2) d2 = room2 > 0.10 * patW(b) ? room2 : 0.10 * patW(b)
    patPushMove(b, patClampU(b, mid1 - dir * d2), patSeedRange(b.st, 0.54, 0.66), tune.dashRamp, tune.stopRamp)
  }
  function patJitter(b) {
    var tune = b.tune
    var T = patSeedRange(b.st, 0.40, 0.90)
    var f = patSeedRange(b.st, tune.jitterFMin, tune.jitterFMax)
    var w = 6.2831853 * f
    var rin = T * 0.25
    if (rin > 0.14) rin = 0.14
    if (rin < 0.05) rin = 0.05
    //   최대 속도 ≤ targetPeak: |d/dt [amp·env·sin(wt)]| ≤ amp·(w + 1.5/rin)
    var targetPeak = patSeedRange(b.st, 0.55, 0.85) * b.cv
    var amp = targetPeak / (w + 1.5 / rin)
    var space = b.u - b.lo
    if (b.hi - b.u < space) space = b.hi - b.u
    if (amp > space) amp = space
    if (!(amp > 0.004)) amp = 0.004
    patPushJitter(b, T, amp, w, rin)
  }
  function patStopGo(b) {
    var tune = b.tune
    patPushHold(b, patSeedRange(b.st, 0.16, 0.42) * tune.holdScale)
    var mid = (b.lo + b.hi) * 0.5
    var dir = b.u <= mid ? 1 : -1
    var room = dir > 0 ? b.hi - b.u : b.u - b.lo
    var dist = patSeedRange(b.st, 0.32, 0.62) * patW(b)
    if (dist > room) {
      dir = -dir
      room = dir > 0 ? b.hi - b.u : b.u - b.lo
      if (dist > room) dist = room
    }
    if (dist < 0.12 * patW(b)) dist = 0.12 * patW(b)
    //   1.5.78 속도 계층: stopGo 재가속은 중간(0.54~0.68 × cv) — 급정지 후 '팍'은 상대적으로 살리되 풀악셀은 아님
    patPushMove(b, b.u + dir * dist, patSeedRange(b.st, 0.54, 0.68), tune.dashRamp * 0.85, tune.stopRamp)
  }
  function patStair(b) {
    var tune = b.tune
    var mid = (b.lo + b.hi) * 0.5
    var dir = b.u <= mid ? 1 : -1
    var n = 3 + Math.floor(patSeedNext(b.st) * 3)
    var i
    for (i = 0; i < n; i++) {
      var room = dir > 0 ? b.hi - b.u : b.u - b.lo
      var step = patSeedRange(b.st, 0.05, 0.10) * patW(b)
      if (step > room) break
      //   1.5.78 속도 계층: 계단 한 칸은 느림(0.32~0.44 × cv)
      patPushMove(b, b.u + dir * step, patSeedRange(b.st, 0.32, 0.44), 0.035, 0.045)
      patPushHold(b, patSeedRange(b.st, 0.05, 0.13) * tune.holdScale)
    }
  }
  function patBreath(b) {
    var tune = b.tune
    //   느린 숨 고르기 — 아주 천천히 살짝 밀려난다(0.4~1.1초)
    var mid = (b.lo + b.hi) * 0.5
    var dirSlow = patSeedNext(b.st) < 0.5 ? 1 : -1
    var roomSlow = dirSlow > 0 ? b.hi - b.u : b.u - b.lo
    if (roomSlow < 0.03 * patW(b)) {
      dirSlow = -dirSlow
      roomSlow = dirSlow > 0 ? b.hi - b.u : b.u - b.lo
    }
    var dSlow = patSeedRange(b.st, 0.02, 0.06) * patW(b)
    if (dSlow > roomSlow) dSlow = roomSlow
    if (!(dSlow > 0.003)) dSlow = 0.003
    var Tslow = patSeedRange(b.st, 0.45, 1.05)
    var fracSlow = dSlow / (Tslow * b.cv)
    if (fracSlow < 0.04) fracSlow = 0.04
    if (fracSlow > 0.18) fracSlow = 0.18
    patPushMove(b, b.u + dirSlow * dSlow, fracSlow, 0.16, 0.14)
    patPushHold(b, patSeedRange(b.st, 0.08, 0.20) * tune.holdScale)
    //   기습 — 상한(올림 0.85 · 내림 0.82 cursorV)까지 먼 쪽 끝까지 팍
    var dir = b.u <= mid ? 1 : -1
    var target = dir > 0 ? patAtRange(b, 0.86, 1.00) : patAtRange(b, 0.00, 0.14)
    if (Math.abs(target - b.u) < 0.40 * patW(b)) {
      dir = -dir
      target = dir > 0 ? patAtRange(b, 0.86, 1.00) : patAtRange(b, 0.00, 0.14)
    }
    patPushMove(b, target, patSeedRange(b.st, 0.93, 0.95), tune.dashRamp * 0.70, tune.stopRamp)
  }
  function patToCenter(b) {
    if (b.u >= patAt(b, 0.36) && b.u <= patAt(b, 0.64)) return
    var tune = b.tune
    var ramp = tune.glideRamp + 0.03
    patPrepMove(b, patAtRange(b, 0.42, 0.58), patSeedRange(b.st, 0.50, 0.68), ramp, ramp)
    patPrepHold(b, patSeedRange(b.st, 0.04, 0.08) * tune.holdScale)
  }
  function patWave(b) {
    patToCenter(b)
    var center = b.u
    var W = patW(b)
    var growth = patSeedRange(b.st, 1.35, 1.65)
    var legs = 4 + Math.floor(patSeedNext(b.st) * 3)
    var space = center - b.lo
    if (b.hi - center < space) space = b.hi - center
    var amp = patSeedRange(b.st, 0.030, 0.050) * W
    var i
    for (i = 0; i < legs; i++) {
      if (amp > space) amp = space
      var target = i % 2 === 0 ? center + amp : center - amp
      //   1.5.78 속도 계층: 파동 지그재그는 중간(0.48~0.68 × cv) — 진폭은 점점 커지되 속도는 풀악셀을 밟지 않는다
      var frac = 0.48 + 0.035 * i
      if (frac > 0.68) frac = 0.68
      patPushMove(b, target, frac, 0.05, 0.06)
      patPushHold(b, patSeedRange(b.st, 0.02, 0.05) * b.tune.holdScale)
      amp = amp * growth
    }
  }
  function patWallTap(b) {
    var tune = b.tune
    if (b.u > patAt(b, 0.55)) {
      patPrepMove(b, patAtRange(b, 0.12, 0.32), patSeedRange(b.st, 0.52, 0.68), 0.10, 0.10)
      patPrepHold(b, patSeedRange(b.st, 0.04, 0.09) * tune.holdScale)
    }
    //   1.5.78 속도 계층: 벽톡은 중간 상단(0.60~0.70 · 복귀 0.52~0.64 × cv) — 톡 치는 리듬은 유지, 풀악셀은 아님
    patPushMove(b, patAtRange(b, 0.92, 1.00), patSeedRange(b.st, 0.60, 0.70), tune.dashRamp, tune.stopRamp)
    patPushHold(b, patSeedRange(b.st, 0.08, 0.16) * tune.holdScale)
    var back = patSeedRange(b.st, 0.14, 0.24) * patW(b)
    patPushMove(b, b.u - back, patSeedRange(b.st, 0.52, 0.64), tune.dashRamp * 0.80, tune.stopRamp)
    patPushHold(b, patSeedRange(b.st, 0.04, 0.10) * tune.holdScale)
    patPushMove(b, patAtRange(b, 0.92, 1.00), patSeedRange(b.st, 0.60, 0.70), tune.dashRamp * 0.80, tune.stopRamp)
    patPushHold(b, patSeedRange(b.st, 0.06, 0.14) * tune.holdScale)
  }
  function patDashStopReturn(b) {
    var tune = b.tune
    if (b.u > patAt(b, 0.45)) {
      patPrepMove(b, patAtRange(b, 0.08, 0.30), patSeedRange(b.st, 0.52, 0.68), 0.12, 0.10)
      patPrepHold(b, patSeedRange(b.st, 0.04, 0.10) * tune.holdScale)
    }
    patPushMove(b, patAtRange(b, 0.86, 1.00), patSeedRange(b.st, 0.90, 0.95), tune.dashRamp, tune.stopRamp)
    patPushHold(b, patSeedRange(b.st, 0.12, 0.26) * tune.holdScale)
    //   1.5.78 속도 계층: 질주는 풀악셀 유지 · 왼쪽 복귀는 중간(0.54~0.68 × cv)
    var retFrac = b.level >= 4 ? patSeedRange(b.st, 0.60, 0.68) : patSeedRange(b.st, 0.54, 0.66)
    patPushMove(b, patAtRange(b, 0.00, 0.30), retFrac, tune.dashRamp * 1.10, tune.stopRamp)
    patPushHold(b, patSeedRange(b.st, 0.05, 0.12) * tune.holdScale)
  }
  function patFeintDash(b) {
    var tune = b.tune
    if (b.u > patAt(b, 0.42)) {
      patPrepMove(b, patAtRange(b, 0.08, 0.28), patSeedRange(b.st, 0.52, 0.66), 0.12, 0.10)
      patPrepHold(b, patSeedRange(b.st, 0.04, 0.08) * tune.holdScale)
    }
    var W = patW(b)
    var mid = patAtRange(b, 0.42, 0.58)
    if (mid - b.u < 0.15 * W) mid = b.u + 0.22 * W
    if (mid > patAt(b, 0.62)) mid = patAt(b, 0.62)
    //   1.5.78 속도 계층: 중앙까지는 중간(0.56~0.68) · 왼쪽 페이크 후 마지막 우측 급발진만 풀악셀
    patPushMove(b, mid, patSeedRange(b.st, 0.56, 0.68), tune.dashRamp, tune.stopRamp)
    patPushHold(b, patSeedRange(b.st, 0.06, 0.14) * tune.holdScale)
    var retreat = patSeedRange(b.st, 0.06, 0.13) * W
    patPushMove(b, b.u - retreat, patSeedRange(b.st, 0.42, 0.62), 0.06, tune.stopRamp)
    patPushHold(b, patSeedRange(b.st, 0.03, 0.08) * tune.holdScale)
    patPushMove(b, patAtRange(b, 0.88, 1.00), patSeedRange(b.st, 0.92, 0.95), tune.dashRamp * 0.80, tune.stopRamp)
    patPushHold(b, patSeedRange(b.st, 0.06, 0.12) * tune.holdScale)
  }
  function patShuttle(b) {
    var tune = b.tune
    if (b.u > patAt(b, 0.30)) {
      patPrepMove(b, patAtRange(b, 0.04, 0.18), patSeedRange(b.st, 0.52, 0.68), 0.12, 0.10)
      patPrepHold(b, patSeedRange(b.st, 0.03, 0.08) * tune.holdScale)
    }
    var n = 2
    if (b.level >= 4 && patSeedNext(b.st) < 0.55) n = 3
    var i
    for (i = 0; i < n; i++) {
      var toRight = i % 2 === 0
      var target = toRight ? patAtRange(b, 0.88, 1.00) : patAtRange(b, 0.00, 0.12)
      patPushMove(b, target, patSeedRange(b.st, 0.90, 0.95), tune.dashRamp * 0.80, tune.stopRamp * 0.80)
      patPushHold(b, patSeedRange(b.st, 0.02, 0.07) * tune.holdScale)
    }
  }
  function patEmit(b, name) {
    b.tag = name
    if (name === 'glide') patGlide(b)
    else if (name === 'dash') patDash(b)
    else if (name === 'fakeout') patFakeout(b)
    else if (name === 'jitter') patJitter(b)
    else if (name === 'stopGo') patStopGo(b)
    else if (name === 'stair') patStair(b)
    else if (name === 'breath') patBreath(b)
    else if (name === 'wave') patWave(b)
    else if (name === 'wallTap') patWallTap(b)
    else if (name === 'dashStopReturn') patDashStopReturn(b)
    else if (name === 'feintDash') patFeintDash(b)
    else if (name === 'shuttle') patShuttle(b)
  }
  function patPickWeighted(b, w) {
    var total = 0
    var k
    for (k in w) {
      if (Object.prototype.hasOwnProperty.call(w, k)) total += Number(w[k]) || 0
    }
    if (!(total > 0)) return ''
    var r = patSeedNext(b.st) * total
    var acc = 0
    for (k in w) {
      if (Object.prototype.hasOwnProperty.call(w, k)) {
        acc += Number(w[k]) || 0
        if (r < acc) return k
      }
    }
    return ''
  }
  function patBuild(b) {
    var tune = b.tune
    var st = b.st
    var i
    var rot
    var item
    var guard
    //   1) 왼쪽 벽에서 즉시 출발 — startHold 0초(스킵) · startRamp 0.05초.
    //      t=0 박스 중심은 왼쪽 벽(u=wallHalf), 첫 이동은 즉시 오른쪽 [lo, hi] 안의 목표로 간다.
    //      (patSeedRange 호출은 startHold 가 0 이어도 유지 — 시드 스트림 순서를 바꾸지 않는다.)
    b.tag = 'startHold'
    patPushHold(b, patSeedRange(st, tune.startHoldMin, tune.startHoldMax))
    b.tag = 'startGlide'
    patPushMove(b, patAtRange(b, 0.30, 0.60), patSeedRange(st, tune.startMin, tune.startMax), tune.startRamp, tune.startRamp * 0.90, true)
    b.tag = 'rest'
    patPushHold(b, patSeedRange(st, tune.restMin, tune.restMax) * 0.60)
    //   2) 등급별 필수 패턴(시드로 순서를 돌린다 — 매 라운드 같은 순서로 시작하지 않게)
    var forced = tune.forced
    var lastPat = ''
    if (forced && forced.length) {
      rot = Math.floor(patSeedNext(st) * forced.length)
      for (i = 0; i < forced.length; i++) {
        if (b.t > b.limit + 1.2) break
        item = forced[(i + rot) % forced.length]
        patEmit(b, item)
        lastPat = item
        b.tag = 'rest'
        patPushHold(b, patSeedRange(st, tune.restMin, tune.restMax))
      }
    }
    //   3) 라운드가 끝날 때까지 가중치 풀에서 패턴을 계속 뽑는다
    //      전설·신화(level≥3) 한정 1줄 가드: 같은 패턴이 연속으로 붙지 않게 한 번 다시 뽑는다.
    //      (일반·고급·희귀는 b.level >= 3 이 거짓이라 시드 소비·스케줄이 1바이트도 바뀌지 않는다.)
    guard = 0
    while (b.t < b.limit + 3.5 && guard < 160) {
      guard++
      var picked = patPickWeighted(b, tune.weights)
      if (!picked) break
      if (b.level >= 3 && picked === lastPat) picked = patPickWeighted(b, tune.weights)
      if (!picked) break
      lastPat = picked
      patEmit(b, picked)
      b.tag = 'rest'
      patPushHold(b, patSeedRange(st, tune.restMin, tune.restMax))
    }
  }
  //   라운드 → 이동 스케줄(캐시). 서버 round 객체와 클라 params 객체 각각에 한 번 만들어 둔다.
  function patSchedule(round) {
    if (round._pat && round._pat.v === PATTERN_VERSION) return round._pat
    var level = Math.floor(Number(round.patLevel) || 0)
    if (level < 0) level = 0
    if (level > PAT_TUNE.length - 1) level = PAT_TUNE.length - 1
    var tune = PAT_TUNE[level]
    var cv = Number(round.cursorV) || 0.5
    var limit = (Number(round.timeLimit) || 30000) / 1000
    var seed = Math.floor(Number(round.patSeed) || 0)
    if (!(seed > 0)) seed = 1
    if (seed >= 2147483647) seed = 2147483646
    var he = Number(round.wallHalf)
    if (!(he >= 0)) he = Number(round.half) || 0.05
    if (he > 0.45) he = 0.45
    var lo = he + PATTERN_WALL_PAD
    var hi = 1 - he - PATTERN_WALL_PAD
    if (hi - lo < 0.06) {
      var midp = (lo + hi) * 0.5
      lo = midp - 0.03
      hi = midp + 0.03
    }
    //   t=0 박스 중심 = 왼쪽 벽에 딱 붙은 위치(he = wallHalf). raw 0 에서 출발하면 clampZone 에 가려
    //   실제 박스가 절반 폭만큼 움직일 때까지(일반 등급 약 0.5초) 왼쪽 벽에 멈춰 보이므로, 보이는 박스
    //   중심(he)에서 출발해 t=0 부터 바로 오른쪽으로 움직인다(커서 x0=0 은 그대로, 박스 [0, 2·he]).
    var b = { t: 0, u: he, segs: [], st: { s: seed }, cv: cv, tune: tune, level: level, limit: limit, tag: '', lo: lo, hi: hi }
    patBuild(b)
    b.tag = 'tail'
    patPushHold(b, 6)
    var sch = { v: PATTERN_VERSION, level: level, segs: b.segs, end: b.t - 6, cv: cv, lo: lo, hi: hi, he: he }
    try { round._pat = sch } catch (ePat) {}
    return sch
  }
  function patZone(round, t) {
    var sch = patSchedule(round)
    var segs = sch.segs
    if (!segs.length) return 0
    var n = segs.length
    if (t >= segs[n - 1].t0 + segs[n - 1].dur) return segs[n - 1].kind === 'hold' ? segs[n - 1].u : patSegPos(segs[n - 1], t)
    var lo = 0
    var hi = n - 1
    var mid
    while (lo < hi) {
      mid = (lo + hi + 1) >> 1
      if (segs[mid].t0 <= t) lo = mid
      else hi = mid - 1
    }
    return patSegPos(segs[lo], t)
  }
  //   rng: 0 이상 1 미만 난수를 주는 함수. mods(선택): 이번 라운드의 낚싯대·미끼·파츠 보정 — 실제 포획 범위 반폭을 재서 wallHalf 로 저장한다.
  function makeTensionRound(gradeId, rng, mods) {
    var d = tensionOf(gradeId)
    var lvl = 0
    var li
    for (li = 0; li < GRADES.length; li++) if (GRADES[li].id === gradeId) lvl = li
    var r1 = Number(rng()) || 0
    var r2 = Number(rng()) || 0
    var r3v = Number(rng()) || 0
    var r4 = Number(rng()) || 0
    var half = Number(d.half)
    var pseed = 1 + Math.floor(clamp01(r4) * 2000000000)
    if (pseed > 2000000000) pseed = 2000000000
    if (pseed < 1) pseed = 1
    // 2026-12-29 — 패턴 엔진 v2: 시드(patSeed)·등급 난이도(patLevel)·실제 벽 반폭(wallHalf)을 round 에 실어 보낸다.
    //   · lo=0 · span=1 · t0=0 · gain=1 유지 — zoneAt 이 [0,1] 의 박스 중심을 주고 clampZone(halfEff) 가 [halfEff, 1-halfEff] 로 자른다.
    //   · t=0 은 왼쪽 벽(zoneAt=wallHalf → 중심 halfEff, 박스 [0, 2·halfEff], 커서 x0=0 이 안에 있음).
    var rnd = {
      half: half,
      boxWidth: round3(half * 2),
      rodK: round3(Number(d.rodK !== undefined ? d.rodK : 1)),
      zoneRate: round3(Number(d.zoneRate) * (0.94 + clamp01(r1) * 0.12)),
      swingAmp: round3(d.swingAmp),
      swingFreq: round3(d.swingFreq),
      burstAmp: round3(d.burstAmp),
      burstFreq: round3(d.burstFreq),
      phase1: round3(clamp01(r2) * 6.2831853),
      phase2: round3(clamp01(r3v) * 6.2831853),
      cursorV: Number(d.cursorV),
      cursorAccel: Number(d.cursorAccel),
      chargeRate: Number(d.chargeRate),
      decayRate: Number(d.decayRate),
      timeLimit: Number(d.timeLimit),
      lo: 0,
      span: 1,
      t0: 0,
      gain: 1,
      patLevel: lvl,
      patSeed: pseed
    }
    var hw = tensionHalf(rnd, mods || null)
    if (!(hw > 0)) hw = half
    if (hw > 0.45) hw = 0.45
    rnd.wallHalf = round3(hw)
    return rnd
  }
  //   [레거시] 사인 3중 합 식 — 패턴 엔진 v2 이전 round(patSeed 없음)용 폴백으로만 남긴다.
  function sRawAt(round, tSec) {
    if (!round) return 0
    var t = Number(tSec)
    if (!isFinite(t) || t < 0) t = 0
    var p1 = Number(round.phase1) || 0
    var p2 = Number(round.phase2) || 0
    var swf = Number(round.swingFreq) || 2
    var zr = Number(round.zoneRate) || 0.13
    var act = clamp01((swf - 1.6) / 1.6)
    var f1 = zr * (0.45 + 0.35 * act)
    var f2 = f1 * (1.9 + 0.35 * frac01(p1 * 0.15915494))
    var f3 = 0.15 + 0.10 * swf
    var a1 = 0.72
    var a2 = 0.24
    var a3 = 0.04 + 0.12 * act
    var th1 = 6.2831853 * f1 * t + p1
    var th2 = 6.2831853 * f2 * t + p2 * 1.7 + p1 * 0.6
    var th3 = 6.2831853 * f3 * t + p1 * 2.3 + p2 * 1.1
    return (a1 * Math.sin(th1) + a2 * Math.sin(th2) + a3 * Math.sin(th3)) / (a1 + a2 + a3) * 1.25
  }
  //   [레거시] t=0 이 왼쪽 벽에서 출발하도록 시간축을 옮기는 t0/gain 탐색 — 패턴 엔진 v2 는 t0=0·gain=1 고정.
  function startShiftFor(round) {
    var step = 0.01
    var prev = sRawAt(round, 0)
    var minS = prev, minI = 0
    for (var i = 1; i <= 24000; i++) {
      var cur = sRawAt(round, i * step)
      if (prev <= -1 && cur > -1) return { t0: (i - 1) * step, gain: 1 }
      if (cur < minS) { minS = cur; minI = i }
      prev = cur
    }
    var g = 1
    if (minS < -1e-4) g = Math.min(1.5, 1 / (-minS))
    return { t0: minI * step, gain: g }
  }
  //   t: 라운드 시작(준비 시간 뒤)부터 흐른 시간(초). 박스 중심 0~1.
  //   2026-12-29 패턴 엔진 v2 — patSeed 로 만든 스케줄(patSchedule) 위에서 박스 위치를 돌려준다.
  //   t=0 은 왼쪽 벽(0) → clampZone 이 halfEff 로 붙여 박스가 [0, 2·halfEff] 에서 커서 x=0 을 안고 시작한다.
  function zoneAt(round, tSec) {
    if (!round) return 0.5
    var t = Number(tSec)
    if (!isFinite(t) || t < 0) t = 0
    if (round.patSeed > 0 && round.patLevel !== undefined) return patZone(round, t)
    //   레거시 폴백 — patSeed 가 없는 옛 round
    var t0 = Number(round.t0)
    if (!isFinite(t0)) t0 = 0
    var g = Number(round.gain)
    if (!isFinite(g) || g <= 0) g = 1
    var s = sRawAt(round, t + t0) * g
    if (s > 1) s = 1
    if (s < -1) s = -1
    var lo = Number(round.lo)
    var span = Number(round.span)
    if (!isFinite(lo)) lo = 0
    if (!isFinite(span)) span = 1
    return lo + span * (0.5 + 0.5 * s)
  }
  //   mods = { boxMult / rodBoxMult·baitBoxMult: 장력 박스 폭 배율, chargeMult: 진행도 충전 배율 }
  //   낚싯대 보정은 등급별 곡선(round.rodK)을 따른다: 유효 폭 = half × (1 + (rodBoxMult - 1) × rodK) × baitBoxMult
  function tensionHalf(round, mods) {
    var rbm = 1
    if (mods && mods.rodBoxMult !== undefined) rbm = Number(mods.rodBoxMult)
    else if (mods && mods.boxMult) rbm = Number(mods.boxMult)
    if (!(rbm > 0)) rbm = 1
    var bbm = mods && mods.baitBoxMult !== undefined ? Number(mods.baitBoxMult) : 1
    if (!(bbm > 0)) bbm = 1
    var k = 1
    if (round && round.rodK !== undefined && isFinite(Number(round.rodK))) k = Number(round.rodK)
    var curve = 1 + (rbm - 1) * k
    if (curve < 0.2) curve = 0.2
    var h = Number(round.half) * curve * bbm
    if (h > 0.45) h = 0.45
    return h
  }
  //   포획 범위(초록 막대) 중심을 [half, 1 − half] 로 클램프 — 고급 낚싯대·미끼로 halfEff 가 커지면 중심이 끝에 닿는 순간
  //   막대가 트랙 밖으로 삐져나가던 문제(2026-12-28 형락님 "초록박스가 한번씩 벗어난다") 수정. 항상 [0, 1] 안에 머문다.
  function clampZone(zone, half) {
    var he = Number(half)
    if (!(he > 0)) he = 0.001
    if (he > 0.5) he = 0.5
    var z = Number(zone)
    if (!isFinite(z)) z = 0.5
    if (z < he) z = he
    if (z > 1 - he) z = 1 - he
    return z
  }
  //   커서·박스 모두 제일 왼쪽에서 시작한다 (2026-12-28 형락님 "낚시 제일 왼쪽에서부터 시작").
  //   커서 x=0 · 박스 중심은 clampZone 이 leftmost=h e 로 붙여 [0, 2·halfEff] → 시작부터 박스 안(inside=true).
  function newTensionState(round, mods) {
    var he = tensionHalf(round, mods)
    var z = clampZone(zoneAt(round, 0), he)
    var x0 = 0
    var ins = Math.abs(x0 - z) <= he
    return { t: 0, x: x0, v: 0, zone: z, progress: TENSION.startProgress, inside: ins, halfEff: he }
  }
  //   st 를 제자리에서 갱신하고 inside 여부를 돌려준다. dt 초.
  function stepTension(round, st, hold, dtSec, mods) {
    var dt = Number(dtSec)
    if (!(dt > 0)) return st.inside
    if (dt > 0.25) dt = 0.25
    var vTarget = (hold ? 1 : -1) * Number(round.cursorV)
    var k = Number(round.cursorAccel) * dt
    if (k > 1) k = 1
    st.v = st.v + (vTarget - st.v) * k
    st.x = st.x + st.v * dt
    if (st.x <= 0) { st.x = 0; st.v = 0 }
    else if (st.x >= 1) { st.x = 1; st.v = 0 }
    st.t = st.t + dt
    st.halfEff = tensionHalf(round, mods)
    // 포획 범위 막대가 트랙 [0,1] 밖으로 나가지 않게 중심을 클램프 (테스트용 mods.__noZoneClamp 로만 해제)
    var heC = st.halfEff
    if (heC > 0.5) heC = 0.5
    st.zone = (mods && mods.__noZoneClamp) ? zoneAt(round, st.t) : clampZone(zoneAt(round, st.t), heC)
    st.inside = Math.abs(st.x - st.zone) <= st.halfEff
    var cm = (mods && mods.chargeMult) ? Number(mods.chargeMult) : 1
    if (!(cm > 0)) cm = 1
    // 2026-12-28 — 충전 배율 완화 곡선: 상위 장비 곱연산(최대 ≈1.55×)이 2~3초 컷을 만들지 않게 1 + (cm − 1) × chargeCurve
    var cc = Number(FISHING.chargeCurve)
    if (!(cc >= 0)) cc = 0.5
    cm = 1 + (cm - 1) * cc
    if (cm < 0.5) cm = 0.5
    if (st.inside) {
      st.progress = st.progress + Number(round.chargeRate) * cm * dt
      if (st.progress > 1) st.progress = 1
    } else {
      var dm = (mods && mods.decayMult) ? Number(mods.decayMult) : 1
      if (!(dm > 0)) dm = 1
      st.progress = st.progress - Number(round.decayRate) * dm * dt
      if (st.progress < 0) st.progress = 0
    }
    return st.inside
  }

  // ── 보정 합산 (낚싯대 × 미끼 × 파츠) ─────────────────────────────
  //   박스 = 낚싯대 × 릴 (×미끼) · 충전 = 낚싯대 × 릴 (×미끼) · 감쇠 = 낚싯대 × 찌 × 릴 × 줄 (×미끼)
  //   입질 = 낚싯대 × 찌 (×미끼) · 대어·월척 = 바늘 (×미끼) · 등급 가중 = 바늘 (×미끼)
  function modsOf(rod, bait, parts) {
    var r = rod || DEFAULT_ROD
    var b = bait || null
    var e = b ? (b.effects || {}) : null
    var pm = partsMods(parts)
    var rb = Number(r.boxMult || 1) * pm.boxMult
    var bb = e ? Number(e.boxMult || 1) : 1
    return {
      boxMult: rb * bb,
      rodBoxMult: rb,
      baitBoxMult: bb,
      chargeMult: Number(r.chargeMult || 1) * pm.chargeMult * (e ? Number(e.chargeMult || 1) : 1),
      decayMult: Number(r.decayMult || 1) * pm.decayMult * (e ? Number(e.decayMult !== undefined ? e.decayMult : 1) : 1),
      biteMult: Number(r.biteMult || 1) * pm.biteMult * (e ? Number(e.biteMult || 1) : 1),
      sizeBias: (e ? Number(e.sizeBias !== undefined ? e.sizeBias : 1) : 1) * pm.sizeBias,
      lineSave: pm.lineSave,
      gradeMult: combineGradeMult(e ? e.gradeMult : null, pm.gradeMult)
    }
  }
  //   입질 대기(ms) = 기본(최소~최대) × 낚싯대 × 미끼 × (비면 0.88)
  function castWaitMs(rod, bait, rain, roll01) {
    var base = FISHING.castWaitMinMs + clamp01(roll01) * (FISHING.castWaitMaxMs - FISHING.castWaitMinMs)
    var m = modsOf(rod, bait)
    var w = base * m.biteMult * (rain ? FISHING.rainBiteMult : 1)
    if (w < FISHING.castWaitFloorMs) w = FISHING.castWaitFloorMs
    return Math.round(w)
  }

  // ── 아이템 등록 ─────────────────────────────────────────────────
  var REGISTERED = []
  if (typeof StartupEvents !== 'undefined' && StartupEvents && typeof StartupEvents.registry === 'function') {
    try {
      StartupEvents.registry('item', function (event) {
        var ok = 0
        var fails = []
        function regItem(base, name, stack, rarity) {
          try {
            var b = event.create(base)
            try { b.displayName(Text.of(String(name))) } catch (eN1) { try { b.displayName(String(name)) } catch (eN2) {} }
            try { b.maxStackSize(stack) } catch (eS) {}
            try { b.rarity(rarity) } catch (eR) {}
            REGISTERED.push(base)
            ok++
          } catch (e1) { fails.push(base + ': ' + e1) }
        }
        var i
        var fishReg = 0
        for (i = 0; i < FISH.length; i++) {
          if (FISH[i].vanilla) continue   // 바닐라 아이템(vanilla:true)은 등록하지 않는다 — 지금 100종은 전부 kubejs:fish_*
          regItem(FISH[i].base, FISH[i].name, 1, gradeOf(FISH[i].grade).rarity)
          fishReg++
        }
        for (i = 0; i < BAITS.length; i++) {
          var brar = BAITS[i].tier >= 5 ? 'epic' : (BAITS[i].tier >= 4 ? 'rare' : (BAITS[i].tier >= 3 ? 'uncommon' : 'common'))
          regItem(BAITS[i].base, BAITS[i].name, BAITS[i].stack, brar)
        }
        // 낚싯대 10종(kubejs:rod_*)은 raks_mobs 의 RaksFishingRodItem(진짜 FishingRodItem)이 등록한다.
        //   · 여기서 event.create 로 또 등록하면 같은 ID 중복 등록 크래시.
        //   · 이름은 assets/kubejs/lang 의 item.kubejs.rod_<base>, 모델은 models/item/rod_<base>(3D) + _cast.
        //   · REGISTERED 목록에는 남겨 둔다(아이콘·상점 표가 이 목록을 참조).
        for (var rbi in ROD_BY_BASE) { if (Object.prototype.hasOwnProperty.call(ROD_BY_BASE, rbi)) REGISTERED.push(rbi) }
        try {
          console.info('[낚시] 커스텀 아이템 ' + ok + '/' + (fishReg + BAITS.length) + '종 등록 (물고기 ' +
            fishReg + '/' + FISH.length + ' · 미끼 ' + BAITS.length + ') · 낚싯대 ' + RODS.length + '종(1:1 레벨)은 raks_mobs(FishingRodItem) 등록' +
            (fails.length ? ' / 실패 ' + fails.length + '건: ' + fails.join(' | ') : ''))
        } catch (eL) {}
      })
    } catch (eReg) {
      try { console.error('[낚시] 아이템 등록 이벤트 실패: ' + eReg) } catch (eC) {}
    }
  }

  // ── 커스텀 낚싯대 10종 cast 모델 판정 등록 (클라 startup) ─────────
  //   바닐라 ItemProperties 는 cast 를 minecraft:fishing_rod 에만 등록한다. 우리 10종은 raks_mobs 의
  //   RaksFishingRodItem(FishingRodItem) 이라 찌를 던진 순간부터 회수까지 player.fishing != null 이다.
  //   held(주손/보조손) + fishing != null → 1 → 모델 overrides cast:1 → rod_<key>_cast.json.
  //   (registerAll 은 generic 판정이라 쓰지 않는다 — 다른 아이템에도 cast 가 생긴다.)
  function isAnyRodId(id) {
    if (!id) return false
    if (id === 'minecraft:fishing_rod') return true
    for (var qi = 0; qi < RODS.length; qi++) if (RODS[qi].id === id) return true
    return false
  }
  try {
    if (typeof ItemEvents !== 'undefined' && ItemEvents && typeof ItemEvents.modelProperties === 'function') {
      ItemEvents.modelProperties(function (event) {
        for (var rbi in ROD_BY_BASE) {
          if (!Object.prototype.hasOwnProperty.call(ROD_BY_BASE, rbi)) continue
          var rodId = ROD_BY_BASE[rbi].id
          try {
            event.register(rodId, 'minecraft:cast', function (stack, level, entity, seed) {
              try {
                if (!entity) return 0
                var fishing = null
                try { fishing = entity.fishing } catch (eF) { fishing = null }
                if (!fishing) return 0
                var sid = ''
                var mid = ''
                var oid = ''
                try { sid = String(stack.id) } catch (eS) { sid = '' }
                if (!sid) return 0
                try { mid = String(entity.mainHandItem.id) } catch (eM) { mid = '' }
                try { oid = String(entity.offhandItem.id) } catch (eO) { oid = '' }
                // 바닐라 lambda$static$18 과 같은 규칙: 주손이 이 낚싯대, 또는 보조손이 이 낚싯대이고 주손은 낚싯대가 아님
                if (mid === sid) return 1
                if (oid === sid && !isAnyRodId(mid)) return 1
                return 0
              } catch (eP) { return 0 }
            })
          } catch (eR) {
            try { console.error('[낚시] cast model property 등록 실패 ' + rodId + ': ' + eR) } catch (eL) {}
          }
        }
      })
    }
  } catch (eMP) {}

  return {
    VERSION: VERSION,
    SKEW: SKEW,
    TIER_BIG: TIER_BIG,
    TIER_WHALE: TIER_WHALE,
    TIER_LABEL: TIER_LABEL,
    TIER_COLOR: TIER_COLOR,
    TIER_PCT: TIER_PCT,
    HABITAT_SPEC: HABITAT_SPEC,
    HABITAT_WORD: HABITAT_WORD,
    HABITAT_WEIGHT: HABITAT_WEIGHT,
    HABITAT_LABEL: HABITAT_LABEL,
    FISHING: FISHING,
    GRADES: GRADES,
    GRADE_BY_ID: GRADE_BY_ID,
    BAITS: BAITS,
    BAIT_BY_BASE: BAIT_BY_BASE,
    BAIT_BY_ID: BAIT_BY_ID,
    RODS: RODS,
    ROD_BY_BASE: ROD_BY_BASE,
    ROD_BY_ID: ROD_BY_ID,
    ROD_BY_LEVEL: ROD_BY_LEVEL,
    ROD_LEGACY_LEVEL: ROD_LEGACY_LEVEL,
    ENHANCE: ENHANCE,
    PART_KINDS: PART_KINDS,
    KIND_LABEL: KIND_LABEL,
    PART_TITLE: PART_TITLE,
    PARTS: PARTS,
    PARTS_ALL: PARTS_ALL,
    PART_BY_BASE: PART_BY_BASE,
    PART_OLD_PRICE_V1: PART_OLD_PRICE_V1,
    PART_OLD_PRICE_V2: PART_OLD_PRICE_V2,
    DEFAULT_PART_EQUIP: DEFAULT_PART_EQUIP,
    DEFAULT_ROD: DEFAULT_ROD,
    FISH: FISH,
    FISH_BY_ID: FISH_BY_ID,
    FISH_BY_BASE: FISH_BY_BASE,
    TENSION: TENSION,
    REGISTERED: REGISTERED,
    clamp: clamp,
    clamp01: clamp01,
    round1: round1,
    round2: round2,
    round3: round3,
    fmt1: fmt1,
    fmt2: fmt2,
    fmtTime: fmtTime,
    normId: normId,
    gradeOf: gradeOf,
    fishOf: fishOf,
    fishByBase: fishByBase,
    baitOf: baitOf,
    baitByBase: baitByBase,
    rodOf: rodOf,
    rodByLevel: rodByLevel,
    rodLevelOfTag: rodLevelOfTag,
    rodDefOfStack: rodDefOfStack,
    enhanceOdds: enhanceOdds,
    enhanceRoll: enhanceRoll,
    partOf: partOf,
    defaultPartEquip: defaultPartEquip,
    resolveParts: resolveParts,
    partsMods: partsMods,
    combineGradeMult: combineGradeMult,
    allIds: allIds,
    fishListForGrade: fishListForGrade,
    waterKindOf: waterKindOf,
    gradeWeights: gradeWeights,
    pickGrade: pickGrade,
    habitatSpecOf: habitatSpecOf,
    habitatWeight: habitatWeight,
    pickFish: pickFish,
    sizeRatioOf: sizeRatioOf,
    weightRatioOf: weightRatioOf,
    weightOfSize: weightOfSize,
    tierOfRatios: tierOfRatios,
    priceOf: priceOf,
    rollCatch: rollCatch,
    sellValueOf: sellValueOf,
    comma: comma,
    itemName: itemName,
    tierText: tierText,
    tooltipLines: tooltipLines,
    baitTooltipLines: baitTooltipLines,
    rodTooltipLines: rodTooltipLines,
    tensionOf: tensionOf,
    tensionBoxPct: tensionBoxPct,
    makeTensionRound: makeTensionRound,
    PATTERN_VERSION: PATTERN_VERSION,
    PATTERN_NAMES: PATTERN_NAMES,
    PAT_TUNE: PAT_TUNE,
    PATTERN_WALL_PAD: PATTERN_WALL_PAD,
    patSchedule: patSchedule,
    zoneAt: zoneAt,
    sRawAt: sRawAt,
    startShiftFor: startShiftFor,
    tensionHalf: tensionHalf,
    newTensionState: newTensionState,
    clampZone: clampZone,
    stepTension: stepTension,
    modsOf: modsOf,
    castWaitMs: castWaitMs,
    // client_scripts 가 채우는 다리 그릇 (global 새 키 대입 없이 기존 속성만 쓴다)
    //   cli.openSell()  → 물고기 판매 화면 열기 (Menu_Client 의 '물고기 판매' 카드가 부른다)
    cli: {}
  }
})()
