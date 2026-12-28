// kubejs/startup_scripts/Life_Shared_v4.js
// 생활 숙련 — 서버(Life_Server_v6.js)와 클라이언트(Life_Client_v19.js)가 함께 쓰는 표와 공용 함수.
// 이 파일을 넣거나 고치면 게임을 한 번 "재시작"해야 적용됩니다.
//
// v4 — 생활 10종으로 확장 (형락님 요청 순서)
//   · 순서: 채광 → 벌목 → 농사 → 축산 → 요리 → 낚시 → 건축 → 사냥 → 탐험 → 대장장이
//   · 벌목(logging)  : 원목을 캘 때 숙련치. Lv.20 해금 특전 '찹트리' — 도끼로 원목을 캐면
//                      연결된 같은 계열 원목을 한꺼번에 (웅크리면 1칸만)
//   · 건축(building) : 건축 블록을 설치할 때 숙련치. 패시브 '건축 자재 +1'
//   · 탐험(exploration): 16블록 이동할 때마다 숙련치. 레벨마다 이동 속도 +0.5% (최대 +25%)
//   · 대장장이(blacksmith): 강화·각인을 마치면 숙련치. 레벨마다 수리비 -0.5% 할인 (최대 -25%)
//   · 저장 포맷은 v1 그대로 "스킬:단계:숙련치\n..." — 예전 저장값에 없는 새 스킬 줄은
//     parseSkills 가 level 1 · xp 0 으로 채운다 (기존 플레이어 데이터 100% 호환)
//   · 단계 합 최고 = 10 × 50 = 500
//
// v3.1 — 제련(smelting) 제거 (7종 → 6종)
//   · 형락님 요청 "생활에 재련은 빼줘" — 화로·용광로로 오르던 `제련`을 표에서 뺐다
//   · 생활은 6종(채광·농사·축산·낚시·요리·사냥), 단계 합 최대 6 × 50 = 300
//   · 저장 문자열에 남아 있는 `smelting:레벨:숙련치` 줄은 parseSkills 가 조용히 건너뛴다
//     (skillById 가 null 이라 무시 — 기존 플레이어 데이터는 그대로 살아 있고, 다음 저장 때 빠진다)
//
// v3 — 사냥 추가(6종 → 7종) · 요리/사냥 해금 특전
//   · 7번째 생활 `hunting`(사냥) — 적대 몬스터 처치로 숙련치, 가축은 축산 그대로
//   · 요리 10단계마다 먹을 때 허기 +1 · 포화도 +1 (Lv.10 +1 … Lv.50 +5)
//   · 사냥 10단계마다 최대 체력 +2 (Lv.10 +2 … Lv.50 +10)
//   · 특전 표에 퍼센트(%)가 아닌 수치형 특전을 담을 수 있게 stepAmt · maxAmt 를 두고
//     stepPct(퍼센트)와 같은 tierAmtOf/perkBadge/perkText 경로로 계산한다
//   · 저장 포맷은 v1 그대로 "스킬:단계:숙련치\n..." — hunting 줄이 없는 예전 저장값은
//     parseSkills 가 자동으로 hunting:1:0 을 채운다 (기존 플레이어 데이터 100% 호환)
//
// v2.1 — 채광 해금 특전 (10단계마다 채굴 속도 +5%, 최대 +25%)
//   · 채광 단계 10단위 티어(tier = level / 10)마다 채굴 속도 +5% — Lv.10 +5% … Lv.50 +25%
//   · 성급함 포션 버프가 아니라 BLOCK_BREAK_SPEED 속성 모디파이어라 HUD 아이콘이 뜨지 않고,
//     클라이언트 예측과 서버 판정이 함께 빨라진다 (적용은 Life_Server_v5.js 가 한다)
//   · 해금 특전 줄이 여러 단계로 나뉘는 특전도 표시할 수 있게 PERKS 에 step · stepPct · maxPct 를 두고,
//     perkBadge(짧은 오른쪽 표기) · perkText(툴팁 한 줄) 가 그 값을 계산해 보여 준다
//
// v2 — 장기 성장 구조 (10단계 → 50단계)
//   · 최고 50단계, 6종 합계 최대 300
//   · 5단계씩 10등급: 왕초보 · 초보 · 견습 · 숙련 · 능숙 · 전문 · 달인 · 명인 · 대가 · 절대장인
//   · 1~10단계는 기존 곡선 그대로(접근성), 11~50단계는 매 단계 +1.5% 씩 무거워지는 장기 곡선
//   · 10 / 20 / 30 / 40단계는 "승급 심사" — 숙련치를 다 채우면 그 자리에서 멈추고(xp = need 고정),
//     재료를 납품해야 다음 등급으로 올라간다. 재료는 전부 바닐라 아이템(모드 비의존).
//   · 판매 보너스 90% → 105% (1단계 90%, 50단계 105%, 단계마다 완만하게)
//   · 생활 패시브는 아주 소소하게: 10/20/30/40/50단계에서 2/4/6/8/10% 확률로 1개 더
//     (전투·이동속도·체력 같은 스탯 버프는 없다)
//   · 저장 포맷은 v1 그대로 "스킬:단계:숙련치\n..." — 기존 플레이어 데이터 100% 호환
//
// 담긴 것
//   · 생활 6종(채광·농사·축산·낚시·요리·사냥)의 이름·아이콘·단계별 필요 숙련치·칭호·안내 문구
//   · 승급 심사 재료표 · 숙련치 계산 · 인벤토리 재료 계산(순수 함수) · 저장 문자열 변환
(() => {
  var MAX_LEVEL = 50
  var TIER_STEP = 5            // 등급 하나 = 5단계
  var GATES = [10, 20, 30, 40] // 승급 심사 단계
  var TIER_COUNT = MAX_LEVEL / TIER_STEP   // 10등급

  // 5단계씩 10등급 (0번은 쓰지 않는다)
  var TIER_NAMES = ['', '왕초보', '초보', '견습', '숙련', '능숙', '전문', '달인', '명인', '대가', '절대장인']

  // NEED[현재 단계] = 다음 단계까지 필요한 숙련치. 50단계는 더 오르지 않으므로 0.
  //   2026-12-29 형락님 — "생활 컨텐츠 레벨 올릴려니까 잘 안올라간다" → 3배 완화(시원하게):
  //   기존 곡선(1~9단계 182..3,240 · 10~49단계 3,400..6,060)을 그대로 1/3 로 줄이고 10 단위로 반올림
  //   (1→2 60 · 5→6 260 · 9→10 1,080 · 10→11 1,130 · 49→50 2,020 · 최소 10).
  //   50    : 0
  var NEED = [
    0,
    60, 90, 130, 180, 260, 370, 530, 760, 1080,
    1130, 1150, 1170, 1180, 1200, 1220, 1230, 1250, 1270, 1290,
    1310, 1330, 1350, 1370, 1390, 1410, 1430, 1450, 1480, 1500,
    1520, 1550, 1570, 1590, 1620, 1640, 1660, 1690, 1710, 1740,
    1770, 1790, 1820, 1850, 1870, 1900, 1930, 1960, 1990, 2020,
    0
  ]

  // 승급 심사 납품 재료 — 스킬 × 4구간(10/20/30/40). 전부 바닐라 아이템.
  //   [아이템 id, 개수, 화면에 보일 이름]
  var PROMO = {
    mining: {
      10: [['minecraft:iron_ingot', 32, '철 주괴']],
      20: [['minecraft:gold_ingot', 32, '금 주괴']],
      30: [['minecraft:diamond', 8, '다이아몬드']],
      40: [['minecraft:netherite_ingot', 1, '네더라이트 주괴']]
    },
    farming: {
      10: [['minecraft:wheat', 64, '밀']],
      20: [['minecraft:pumpkin', 32, '호박']],
      30: [['minecraft:golden_carrot', 16, '황금 당근']],
      40: [['minecraft:cake', 8, '케이크']]
    },
    husbandry: {
      10: [['minecraft:leather', 32, '가죽']],
      20: [['minecraft:white_wool', 64, '흰 양털']],
      30: [['minecraft:honey_block', 16, '꿀 블록']],
      40: [['minecraft:rabbit_foot', 4, '토끼 발']]
    },
    fishing: {
      10: [['minecraft:cod', 32, '대구']],
      20: [['minecraft:salmon', 32, '연어']],
      30: [['minecraft:tropical_fish', 4, '열대어']],
      40: [['minecraft:nautilus_shell', 4, '앵무조개 껍데기']]
    },
    cooking: {
      10: [['minecraft:bread', 32, '빵']],
      20: [['minecraft:cookie', 32, '쿠키']],
      30: [['minecraft:cake', 8, '케이크']],
      40: [['minecraft:golden_apple', 4, '황금 사과']]
    },
    // 사냥 — 적대 몬스터의 바닐라 전리품만 (좀비·스켈레톤·크리퍼·엔더맨·블레이즈)
    hunting: {
      10: [['minecraft:rotten_flesh', 32, '썩은 살점']],
      20: [['minecraft:bone', 32, '뼈']],
      30: [['minecraft:gunpowder', 16, '화약']],
      40: [['minecraft:blaze_rod', 8, '블레이즈 막대']]
    },
    logging: {
      10: [['minecraft:oak_log', 64, '참나무 원목']],
      20: [['minecraft:oak_planks', 64, '참나무 판자']],
      30: [['minecraft:charcoal', 32, '숯']],
      40: [['minecraft:campfire', 8, '모닥불']]
    },
    building: {
      10: [['minecraft:stone_bricks', 64, '석재 벽돌']],
      20: [['minecraft:glass', 64, '유리']],
      30: [['minecraft:bricks', 64, '벽돌']],
      40: [['minecraft:quartz_block', 16, '석영 블록']]
    },
    exploration: {
      10: [['minecraft:compass', 4, '나침반']],
      20: [['minecraft:spyglass', 4, '망원경']],
      30: [['minecraft:map', 16, '빈 지도']],
      40: [['minecraft:ender_pearl', 16, '엔더 진주']]
    },
    blacksmith: {
      10: [['minecraft:iron_ingot', 32, '철 주괴']],
      20: [['minecraft:iron_block', 8, '철 블록']],
      30: [['minecraft:diamond', 8, '다이아몬드']],
      40: [['minecraft:anvil', 2, '모루']]
    }
  }

  // needPct: 스킬별 난이도(100 = 기준). per: "지금 할 일" 한 번에 오르는 숙련치.
  // passive: 10/20/30/40/50단계에서 터지는 소소한 보너스 이름
  var SKILLS = [
    {
      id: 'mining', name: '채광', icon: 'minecraft:iron_pickaxe',
      color: 0xFF3F6FA8, needPct: 115, per: 3,
      passive: '광석 추가 드롭 +1',
      todo: '돌에 박힌 광물을 캐세요.',
      accept: '인정: 석탄·구리·철·금·레드스톤·청금석·다이아몬드·에메랄드 광석, 네더 석영, 고대 잔해. 돌·흙·나무를 캐는 것은 인정되지 않습니다.',
      titles: [
        [2, '초보 광부'], [4, '숙련 광부'], [6, '노련한 광부'], [8, '명장 광부'], [10, '절대장인 광부'],
        [15, '은빛 곡괭이'], [20, '광맥의 눈'], [30, '지하의 지배자'], [40, '지맥의 주인'], [50, '전설의 광부']
      ]
    },
    {
      id: 'logging', name: '벌목', icon: 'minecraft:iron_axe',
      color: 0xFF6B7A3A, needPct: 100, per: 2,
      passive: '원목 +1',
      todo: '도끼로 원목을 캐세요.',
      accept: '인정: 원목을 캘 때. Lv.20부터 도끼로 캐면 찹트리(웅크리면 1칸만).',
      titles: [
        [2, '초보 나무꾼'], [4, '숙련 나무꾼'], [6, '노련한 나무꾼'], [8, '명장 나무꾼'], [10, '절대장인 나무꾼'],
        [15, '숲지기'], [20, '벌목의 달인'], [30, '숲의 지배자'], [40, '대지의 벌목꾼'], [50, '전설의 나무꾼']
      ]
    },
    {
      id: 'farming', name: '농사', icon: 'minecraft:carrot',
      color: 0xFF4E8A3C, needPct: 100, per: 1,
      passive: '수확 +1',
      todo: '다 익은 작물을 거두세요.',
      accept: '인정: 밀·당근·감자·비트·네더 사마귀·코코아가 다 자란 상태에서 거둘 때, 수박·호박. 덜 자란 작물은 인정되지 않습니다.',
      titles: [
        [2, '초보 농부'], [4, '숙련 농부'], [6, '노련한 농부'], [8, '명장 농부'], [10, '절대장인 농부'],
        [15, '새벽 밭지기'], [20, '풍년의 손'], [30, '대지의 정원사'], [40, '황금 들판의 주인'], [50, '풍요의 대가']
      ]
    },
    {
      id: 'husbandry', name: '축산', icon: 'minecraft:leather',
      color: 0xFF8A5A2B, needPct: 105, per: 2,
      passive: '부산물 +1',
      todo: '가축을 잡거나 털을 깎으세요.',
      accept: '인정: 소·돼지·양·닭·토끼·염소 등을 잡을 때, 양털 깎기, 우유 짜기, 번식 성공. 새끼는 인정되지 않습니다.',
      titles: [
        [2, '초보 목동'], [4, '숙련 목동'], [6, '노련한 목동'], [8, '명장 목동'], [10, '절대장인 목동'],
        [15, '목장지기'], [20, '가축의 벗'], [30, '목축의 명인'], [40, '초원의 지배자'], [50, '만물의 목자']
      ]
    },
    {
      id: 'cooking', name: '요리', icon: 'minecraft:cooked_beef',
      color: 0xFFB0662A, needPct: 110, per: 1,
      passive: '요리 1개 더',
      todo: '음식을 만들어 보세요.',
      accept: '인정: 제작대에서 음식 아이템을 만들 때.',
      titles: [
        [2, '초보 요리사'], [4, '숙련 요리사'], [6, '노련한 요리사'], [8, '명장 요리사'], [10, '절대장인 요리사'],
        [15, '솜씨 좋은 요리사'], [20, '궁중 요리사'], [30, '미식의 대가'], [40, '전설의 셰프'], [50, '미각의 신']
      ]
    },
    {
      id: 'fishing', name: '낚시', icon: 'minecraft:fishing_rod',
      color: 0xFF2E7F92, needPct: 90, per: 3,
      passive: '추가 숙련 +2',
      todo: '낚싯대로 물고기를 건져 올리세요.',
      accept: '인정: 낚싯대로 물고기를 건져 올릴 때. 쓰레기와 보물도 인정됩니다.',
      titles: [
        [2, '초보 낚시꾼'], [4, '숙련 낚시꾼'], [6, '노련한 낚시꾼'], [8, '명장 낚시꾼'], [10, '절대장인 낚시꾼'],
        [15, '물결의 눈'], [20, '강태공'], [30, '바다의 사냥꾼'], [40, '심해의 지배자'], [50, '전설의 어부']
      ]
    },
    {
      id: 'building', name: '건축', icon: 'minecraft:stone_bricks',
      color: 0xFF7A6A50, needPct: 100, per: 1,
      passive: '건축 자재 +1',
      todo: '건축 블록을 설치하세요.',
      accept: '인정: 판자·계단·문·유리·벽돌 같은 건축 블록 설치. 같은 자리 반복은 빠집니다.',
      titles: [
        [2, '초보 건축가'], [4, '숙련 건축가'], [6, '노련한 건축가'], [8, '명장 건축가'], [10, '절대장인 건축가'],
        [15, '집짓기 장인'], [20, '석공의 눈'], [30, '성벽의 설계자'], [40, '도시의 건축가'], [50, '전설의 건축가']
      ]
    },
    {
      id: 'hunting', name: '사냥', icon: 'minecraft:iron_sword',
      color: 0xFF8E3B4E, needPct: 105, per: 5,
      passive: '전리품 +1',
      todo: '적대 몬스터를 처치하세요.',
      accept: '인정: 좀비·스켈레톤·크리퍼·거미·엔더맨·블레이즈 같은 적대 몬스터와 보스(위더·엔더 드래곤). 소·돼지·양처럼 가축은 축산으로 갑니다.',
      titles: [
        [2, '초보 사냥꾼'], [4, '숙련 사냥꾼'], [6, '노련한 사냥꾼'], [8, '명장 사냥꾼'], [10, '절대장인 사냥꾼'],
        [15, '추적자'], [20, '몬스터 헌터'], [30, '밤의 사냥꾼'], [40, '재앙의 사냥꾼'], [50, '전설의 헌터']
      ]
    },
    {
      id: 'exploration', name: '탐험', icon: 'minecraft:compass',
      color: 0xFF3F7A6E, needPct: 95, per: 1,
      passive: '추가 숙련 +2',
      todo: '걸어 다니며 세상을 둘러보세요.',
      accept: '인정: 16블록 이동할 때마다 +1. 레벨마다 이동 속도 +0.5% (최대 +25%).',
      titles: [
        [2, '초보 모험가'], [4, '숙련 모험가'], [6, '노련한 모험가'], [8, '명장 모험가'], [10, '절대장인 모험가'],
        [15, '길잡이'], [20, '지도 제작자'], [30, '세상의 발자취'], [40, '차원의 여행자'], [50, '전설의 탐험가']
      ]
    },
    {
      id: 'blacksmith', name: '대장장이', icon: 'minecraft:anvil',
      color: 0xFF6E5A4A, needPct: 100, per: 2,
      passive: '추가 숙련 +2',
      todo: '장비를 강화하거나 각인하세요.',
      accept: '인정: 모루에서 강화하거나 마법부여대에서 각인을 마칠 때. 레벨마다 수리비 -0.5% (최대 -25%).',
      titles: [
        [2, '초보 대장장이'], [4, '숙련 대장장이'], [6, '노련한 대장장이'], [8, '명장 대장장이'], [10, '절대장인 대장장이'],
        [15, '불꽃의 장인'], [20, '강철의 손'], [30, '제련장의 주인'], [40, '명검의 대장장이'], [50, '전설의 대장장이']
      ]
    }
  ]

  // ── 기본 표 ──────────────────────────────────────────────
  function skillById(id) {
    var key = String(id === undefined || id === null ? '' : id)
    for (var i = 0; i < SKILLS.length; i++) {
      if (SKILLS[i].id === key) return SKILLS[i]
    }
    return null
  }

  function clampLevel(raw) {
    var v = Math.floor(Number(raw) || 1)
    if (v < 1) v = 1
    if (v > MAX_LEVEL) v = MAX_LEVEL
    return v
  }

  // 등급 번호 (1~10) — 1~5단계가 1등급
  function tierOf(raw) {
    var v = clampLevel(raw)
    var t = Math.ceil(v / TIER_STEP)
    if (t < 1) t = 1
    if (t > TIER_COUNT) t = TIER_COUNT
    return t
  }

  function tierName(raw) {
    return TIER_NAMES[tierOf(raw)] || ''
  }

  // 단계 이름 — 이제 "등급" 이름이다 (예: 28단계 = 능숙)
  function levelName(raw) {
    return tierName(raw)
  }

  // 등급의 첫 단계 / 마지막 단계 (예: 3등급 → 11 ~ 15)
  function tierRange(tier) {
    var t = Math.floor(Number(tier) || 1)
    if (t < 1) t = 1
    if (t > TIER_COUNT) t = TIER_COUNT
    return { from: (t - 1) * TIER_STEP + 1, to: t * TIER_STEP }
  }

  function needRaw(raw) {
    var v = clampLevel(raw)
    return NEED[v] || 0
  }

  // 스킬별 난이도를 반영한 "다음 단계까지 필요한 숙련치"
  function needFor(id, raw) {
    var sk = skillById(id)
    var pct = sk ? sk.needPct : 100
    var base = needRaw(raw)
    if (base <= 0) return 0
    return Math.max(1, Math.round(base * pct / 100))
  }

  // ── 승급 심사 ────────────────────────────────────────────
  function isMax(raw) {
    return clampLevel(raw) >= MAX_LEVEL
  }

  function isGate(raw) {
    var v = clampLevel(raw)
    for (var i = 0; i < GATES.length; i++) {
      if (GATES[i] === v) return true
    }
    return false
  }

  // 그 단계의 승급 심사 재료 [{ id, count, name }] — 심사 단계가 아니면 빈 배열
  function promoMats(id, raw) {
    var key = String(id === undefined || id === null ? '' : id)
    var lv = clampLevel(raw)
    var out = []
    if (!isGate(lv)) return out
    var row = PROMO[key]
    if (!row) return out
    var list = row[lv]
    if (!list) return out
    for (var i = 0; i < list.length; i++) {
      out.push({ id: String(list[i][0]), count: Math.floor(Number(list[i][1]) || 0), name: String(list[i][2]) })
    }
    return out
  }

  // 심사 단계에서 숙련치를 다 채웠는가 (대기 상태)
  function isPending(id, raw, xp) {
    var lv = clampLevel(raw)
    if (!isGate(lv)) return false
    var need = needFor(id, lv)
    if (need <= 0) return false
    return (Number(xp) || 0) >= need
  }

  // 심사를 통과했을 때 오르는 단계
  function promoTo(raw) {
    return Math.min(MAX_LEVEL, clampLevel(raw) + 1)
  }

  // ── 판매 보너스 · 패시브 ─────────────────────────────────
  // [구] 스킬 하나의 단계로 보던 값 (%) — 1단계 90%, 50단계 105%.
  //   실제 상점 판매 보너스(Shop_Server.lifeSellPct)는 예전부터 **전체 평균 레벨** 기준이었다.
  //   화면 표기를 실제 계산과 맞추기 위해 지금은 sellBonusPct(skills) 를 쓴다 (아래).
  function bonusPct(raw) {
    var v = clampLevel(raw)
    if (v >= MAX_LEVEL) return 105
    return 90 + Math.round((v - 1) * 15 / (MAX_LEVEL - 1))
  }

  function nextBonusPct(raw) {
    var v = clampLevel(raw)
    if (v >= MAX_LEVEL) return 105
    return bonusPct(v + 1)
  }

  // v4.1 — 상점 판매 보너스(%) — 전체 생활 **총합 레벨 10당 +1%** (형락님 확정: "전체 총합 10렙당 1퍼")은
  //   예) 총합 Lv.50 → +5% · Lv.120 → +12% · 최대 총합 Lv.500 → +50%
  //   Shop_Server.lifeSellPct 는 이 값을 100 에 더해 판매 배율(100 + 보너스)%로 쓴다.
  //   skills: parseSkills 결과 객체 — 없거나 빈 값이면 전부 1단계로 보고 총합 10 → +1%
  function sellBonusPct(skills) {
    var sum = 0
    for (var i = 0; i < SKILLS.length; i++) {
      var cur = skills ? skills[SKILLS[i].id] : null
      sum += clampLevel(cur ? cur.level : 1)
    }
    return Math.floor(sum / 10)
  }

  // 총합 단계로 바로 계산하는 판매 보너스(%) — sellBonusPct 와 같은 식
  function sellBonusAt(totalSum) {
    var total = Math.floor(Number(totalSum) || 0)
    if (total < 0) total = 0
    return Math.floor(total / 10)
  }

  // 다음에 판매 보너스가 오르는 총합 단계 — { total, pct } (최대 총합 500 이면 total 0)
  function nextSellBonus(totalSum) {
    var cur = sellBonusAt(totalSum)
    var maxTotal = SKILLS.length * MAX_LEVEL
    var t = (cur + 1) * 10
    if (t > maxTotal) return { total: 0, pct: cur }
    return { total: t, pct: cur + 1 }
  }

  // 소소한 생활 패시브 확률(%) — 10단계 2% 에서 50단계 10%
  function passiveChance(raw) {
    var v = clampLevel(raw)
    if (v < GATES[0]) return 0
    var steps = Math.floor(v / 10)      // 10~19 → 1, 20~29 → 2 … 50 → 5
    if (steps > 5) steps = 5
    return steps * 2
  }

  // 다음에 확률이 오르는 단계 (없으면 0)
  function nextPassiveAt(raw) {
    var v = clampLevel(raw)
    if (v < 10) return 10
    if (v < 20) return 20
    if (v < 30) return 30
    if (v < 40) return 40
    if (v < 50) return 50
    return 0
  }

  // 화면에 한 줄로 보여 줄 패시브 안내
  function passiveText(id, raw) {
    var sk = skillById(id)
    var name = sk ? sk.passive : '생활 보너스 +1'
    var pct = passiveChance(raw)
    if (pct <= 0) return name + ' 0% (10단계부터)'
    var next = nextPassiveAt(raw)
    if (next <= 0) return name + ' ' + pct + '% (최고)'
    return name + ' ' + pct + '% (다음 ' + next + '단계 ' + passiveChance(next) + '%)'
  }

  // 화면에서 두 줄로 나눠 그릴 때 쓰는 조각
  //   passiveNow  → '수확 +1 4%'
  //   passiveNext → '10단계부터' · '최고' · '다음 30단계 6%'  (없으면 '')
  function passiveNow(id, raw) {
    var sk = skillById(id)
    var name = sk ? sk.passive : '생활 보너스 +1'
    return name + ' ' + passiveChance(raw) + '%'
  }

  function passiveNext(id, raw) {
    var pct = passiveChance(raw)
    if (pct <= 0) return '10단계부터'
    var next = nextPassiveAt(raw)
    if (next <= 0) return '최고'
    return '다음 ' + next + '단계 ' + passiveChance(next) + '%'
  }

  // ── 해금 특전 ───────────────────────────────────────
  // 레벨을 넘기면 열리는 '생활 특전'.
  //   farming : Lv.10 하나로 끝나는 특전 (level · label · short)
  //   mining  : 10단계마다 조금씩 세지는 특전 (level · step · stepPct · maxPct)
  //             step 단위 티어마다 stepPct% 씩, maxPct% 에서 멈춘다 — Lv.10 +5% … Lv.50 +25%
  var PERKS = {
    farming: {
      level: 10,
      label: '다 자란 작물 우클릭 수확·자동 재식재',
      short: '우클릭 수확·재식재'
    },
    mining: {
      level: 10,
      step: 10,
      stepPct: 5,
      maxPct: 25,
      label: '10단계마다 채굴 속도 +5% (최대 +25%)',
      short: '채굴 속도'
    },
    // 수치형 특전 — stepAmt 만큼씩 세지고 maxAmt 에서 멈춘다 (퍼센트가 아니다)
    cooking: {
      level: 10,
      step: 10,
      stepAmt: 1,
      maxAmt: 5,
      label: '10단계마다 먹을 때 허기 +1 · 포화도 +1 (최대 +5)',
      short: '포만감'
    },
    hunting: {
      level: 10,
      step: 10,
      stepAmt: 2,
      maxAmt: 10,
      label: '10단계마다 최대 체력 +2 (최대 +10)',
      short: '최대 체력'
    },
    // v4 — 벌목 Lv.20 찹트리 (한 단계로 열리는 특전)
    logging: {
      level: 20,
      label: '찹트리 — 도끼로 원목을 캐면 연결된 같은 계열 원목을 한꺼번에 (웅크리면 1칸만)',
      short: '찹트리'
    },
    // v4 — 탐험: 레벨마다 이동 속도 +0.5% (Lv.1 +0.5% … Lv.50 +25%)
    exploration: {
      level: 1,
      step: 1,
      stepPct: 0.5,
      maxPct: 25,
      label: '레벨마다 이동 속도 +0.5% (최대 +25%)',
      short: '이동 속도'
    },
    // v4 — 대장장이: 레벨마다 수리비 -0.5% 할인 (Lv.1 -0.5% … Lv.50 -25%)
    blacksmith: {
      level: 1,
      step: 1,
      stepPct: 0.5,
      maxPct: 25,
      neg: true,
      label: '레벨마다 수리비 -0.5% 할인 (최대 -25%)',
      short: '수리비 할인'
    }
  }

  function perkOf(id) {
    var key = String(id === undefined || id === null ? '' : id)
    return PERKS[key] || null
  }

  // 특전이 열리는 단계 (특전이 없으면 0)
  function perkLevel(id) {
    var p = perkOf(id)
    return p ? p.level : 0
  }

  // 단계별로 세지는 특전의 지금 보너스(%) — 특전이 없거나 아직 잠겼으면 0
  function tierPctOf(p, raw) {
    if (!p) return 0
    var step = Math.floor(Number(p.step) || 0)
    var stepPct = Number(p.stepPct) || 0
    var maxPct = Number(p.maxPct) || 0
    if (step < 1 || stepPct <= 0) return 0
    var tier = Math.floor(clampLevel(raw) / step)
    var maxTier = Math.floor(maxPct / stepPct)
    if (tier < 0) tier = 0
    if (maxTier < 0) maxTier = 0
    if (tier > maxTier) tier = maxTier
    return tier * stepPct
  }

  // 수치형 특전(stepAmt)의 지금 보너스 — 특전이 없거나 아직 잠겼으면 0
  //   예) 요리 Lv.28 → 2 (허기 +2) · 사냥 Lv.50 → 10 (최대 체력 +10)
  function tierAmtOf(p, raw) {
    if (!p) return 0
    var step = Math.floor(Number(p.step) || 0)
    var stepAmt = Number(p.stepAmt) || 0
    var maxAmt = Number(p.maxAmt) || 0
    if (step < 1 || stepAmt <= 0) return 0
    var tier = Math.floor(clampLevel(raw) / step)
    var maxTier = Math.floor(maxAmt / stepAmt)
    if (tier < 0) tier = 0
    if (maxTier < 0) maxTier = 0
    if (tier > maxTier) tier = maxTier
    return tier * stepAmt
  }

  // 수치형 특전이 다음에 오르는 단계 (더 오를 곳이 없으면 0)
  function tierNextAmtAt(p, raw) {
    if (!p || !(Number(p.step) > 0)) return 0
    var v = clampLevel(raw)
    if (tierAmtOf(p, v) >= (Number(p.maxAmt) || 0)) return 0
    var next = (Math.floor(v / p.step) + 1) * p.step
    if (next > MAX_LEVEL || next <= v) return 0
    return next
  }

  // 다음에 보너스가 오르는 단계 (더 오를 곳이 없으면 0)
  function tierNextAt(p, raw) {
    if (!p || !(Number(p.step) > 0)) return 0
    var v = clampLevel(raw)
    if (tierPctOf(p, v) >= (Number(p.maxPct) || 0)) return 0
    var next = (Math.floor(v / p.step) + 1) * p.step
    if (next > MAX_LEVEL || next <= v) return 0
    return next
  }

  // 채광 채굴 속도 보너스(%) — Lv.1~9 0, Lv.10~19 5, Lv.20~29 10, Lv.30~39 15, Lv.40~49 20, Lv.50 25
  function miningSpeedPct(raw) {
    return tierPctOf(PERKS.mining, raw)
  }

  // 채광 보너스가 다음에 오르는 단계 (Lv.50 이면 0)
  function miningSpeedNextAt(raw) {
    return tierNextAt(PERKS.mining, raw)
  }

  // 요리 포만감 특전 — 먹을 때 더 오르는 허기(·포화도) 양. Lv.10 +1 … Lv.50 +5
  function cookingSatiety(raw) {
    return tierAmtOf(PERKS.cooking, raw)
  }

  // 사냥 최대 체력 특전 — 더 붙는 최대 체력. Lv.10 +2 … Lv.50 +10
  function huntingHealth(raw) {
    return tierAmtOf(PERKS.hunting, raw)
  }

  // v4 — 소수 퍼센트 표기 (0.5 단위) — 12.5% / 10%
  function pctNum(v) {
    var n = Math.round((Number(v) || 0) * 10) / 10
    return n
  }

  // 탐험 이동 속도 보너스(%) — Lv.1 +0.5% … Lv.50 +25%
  function explorationSpeedPct(raw) {
    return pctNum(tierPctOf(PERKS.exploration, raw))
  }

  // 탐험 이동 속도가 다음에 오르는 단계 (Lv.50 이면 0)
  function explorationSpeedNextAt(raw) {
    return tierNextAt(PERKS.exploration, raw)
  }

  // 대장장이 수리비 할인(%) — Lv.1 -0.5% … Lv.50 -25%
  function blacksmithDiscountPct(raw) {
    return pctNum(tierPctOf(PERKS.blacksmith, raw))
  }

  // 대장장이 할인이 다음에 오르는 단계 (Lv.50 이면 0)
  function blacksmithDiscountNextAt(raw) {
    return tierNextAt(PERKS.blacksmith, raw)
  }

  // 벌목 찹트리 해금 단계
  function loggingChopLevel() {
    return PERKS.logging ? PERKS.logging.level : 20
  }

  // 좁은 칸에 한 줄로 넣을 짧은 이름 — 단계별 특전은 지금 적용 중인 수치까지 붙인다
  //   예) 채광 Lv.28 → '채굴 속도 +10%' · 채광 Lv.7 → '채굴 속도'
  function perkShort(id, raw) {
    var p = perkOf(id)
    if (!p) return ''
    if (p.stepAmt) {
      var amt = tierAmtOf(p, raw)
      return p.short + (amt > 0 ? (' +' + amt) : '')
    }
    if (p.step) {
      var pct = pctNum(tierPctOf(p, raw))
      if (pct > 0) return p.short + (p.neg ? ' -' : ' +') + pct + '%'
      return p.short
    }
    return p.short
  }

  // '해금 특전' 줄 오른쪽에 붙일 표기 — { text, on } (on = 지금 효과가 켜져 있는가)
  //   농사 Lv.22 → 'Lv.10 우클릭 수확·재식재' / 채광 Lv.28 → 'Lv.10+ 채굴 속도 +10%'
  //   잠겼으면 둘 다 'Lv.10 해금'
  function perkBadge(id, raw) {
    var p = perkOf(id)
    if (!p) return null
    var lv = clampLevel(raw)
    if (lv < p.level) return { text: (p.level > 1 ? ('Lv.' + p.level + ' ') : '') + '해금', on: false }
    if (p.level <= 1 && (p.stepAmt || p.step)) return { text: perkShort(id, lv), on: true }
    if (p.stepAmt || p.step) return { text: 'Lv.' + p.level + '+ ' + perkShort(id, lv), on: true }
    return { text: 'Lv.' + p.level + ' ' + p.short, on: true }
  }

  // 툴팁 한 줄 — 잠겼는지, 지금 얼마인지, 다음에 언제 오르는지까지
  function perkText(id, raw) {
    var p = perkOf(id)
    if (!p) return ''
    var lv = clampLevel(raw)
    var head = lv >= p.level ? ('Lv.' + p.level + ' 해금') : ('Lv.' + p.level + ' 해금 예정')
    if (p.level <= 1) head = '기본 적용'
    if (p.stepAmt) {
      var t = head + ' · ' + p.label
      if (lv >= p.level) {
        t += ' · 지금 +' + tierAmtOf(p, lv)
        var an = tierNextAmtAt(p, lv)
        if (an > 0) t += ' (다음 ' + an + '단계 +' + tierAmtOf(p, an) + ')'
      }
      return t
    }
    if (!p.step) return head + ' · ' + p.label
    var text = head + ' · ' + p.label
    if (lv >= p.level) {
      text += ' · 지금 ' + (p.neg ? '-' : '+') + pctNum(tierPctOf(p, lv)) + '%'
      var next = tierNextAt(p, lv)
      if (next > 0) text += ' (다음 ' + next + '단계 ' + (p.neg ? '-' : '+') + pctNum(tierPctOf(p, next)) + '%)'
    }
    return text
  }

  // ── 퍼센트 / 남은 숙련치 ─────────────────────────────────
  function percentOf(id, raw, xp) {
    var v = clampLevel(raw)
    if (v >= MAX_LEVEL) return 100
    var need = needFor(id, v)
    if (need <= 0) return 100
    var p = Math.floor((Number(xp) || 0) * 100 / need)
    if (p < 0) p = 0
    if (p > 100) p = 100
    return p
  }

  function leftXp(id, raw, xp) {
    var v = clampLevel(raw)
    if (v >= MAX_LEVEL) return 0
    var left = needFor(id, v) - (Number(xp) || 0)
    return left > 0 ? left : 0
  }

  // ── 칭호 ────────────────────────────────────────────────
  function titleAt(id, raw) {
    var sk = skillById(id)
    if (!sk) return ''
    var lv = clampLevel(raw)
    for (var i = 0; i < sk.titles.length; i++) {
      if (sk.titles[i][0] === lv) return sk.titles[i][1]
    }
    return ''
  }

  function titlesOf(id) {
    var sk = skillById(id)
    return sk ? sk.titles : []
  }

  // ── 저장 (v1 포맷 그대로) ────────────────────────────────
  function emptySkills() {
    var out = {}
    for (var i = 0; i < SKILLS.length; i++) out[SKILLS[i].id] = { level: 1, xp: 0 }
    return out
  }

  // "mining:3:45\nfarming:1:0" <-> { mining: { level: 3, xp: 45 }, ... }
  // NBT StringTag 로 읽으면 앞뒤에 " 가 붙을 수 있어 한 번 벗겨 낸다.
  function parseSkills(text) {
    var out = emptySkills()
    var s = String(text === undefined || text === null ? '' : text)
    if (s.length >= 2 && s.charAt(0) === '"' && s.charAt(s.length - 1) === '"') {
      s = s.substring(1, s.length - 1)
    }
    var lines = s.split('\n')
    for (var i = 0; i < lines.length; i++) {
      var line = String(lines[i]).trim()
      if (!line) continue
      var parts = line.split(':')
      var id = String(parts[0] || '').trim()
      // 없어진 스킬(예: 제련 `smelting`) 줄은 skillById 가 null 이라 조용히 건너뛴다 —
      // 옛 저장값을 읽다 터지지 않고, 다음 저장(skillsToText) 때 자연히 빠진다.
      if (!skillById(id) || !out[id]) continue
      var lv = clampLevel(parseInt(parts[1], 10))
      var xp = Math.max(0, parseInt(parts[2], 10) || 0)
      if (lv >= MAX_LEVEL) xp = 0
      out[id] = { level: lv, xp: xp }
    }
    return out
  }

  function skillsToText(skills) {
    var lines = []
    for (var i = 0; i < SKILLS.length; i++) {
      var id = SKILLS[i].id
      var cur = (skills && skills[id]) ? skills[id] : { level: 1, xp: 0 }
      lines.push(id + ':' + clampLevel(cur.level) + ':' + Math.max(0, Math.floor(Number(cur.xp) || 0)))
    }
    return lines.join('\n')
  }

  // ── 숙련치 적립 (서버·검사가 같은 함수를 쓴다) ─────────────
  // skills 를 직접 고친다. 돌려주는 값:
  //   { levels, level, xp, pending, titles[], gained }
  //   levels  : 이번에 오른 단계 수 (심사 대기는 오르지 않는다)
  //   pending : 지금 승급 심사 대기 상태인가
  function applyXp(skills, id, amount) {
    var out = { levels: 0, level: 1, xp: 0, pending: false, titles: [], gained: 0 }
    var sk = skillById(id)
    if (!skills || !sk) return out

    var cur = skills[sk.id] || { level: 1, xp: 0 }
    var level = clampLevel(cur.level)
    var xp = Math.max(0, Math.floor(Number(cur.xp) || 0))
    var amt = Math.floor(Number(amount) || 0)

    // 이미 심사 대기 중이면 숙련치는 더 쌓이지 않는다
    if (isPending(sk.id, level, xp)) {
      var need0 = needFor(sk.id, level)
      if (need0 > 0) xp = need0
      out.level = level
      out.xp = xp
      out.pending = true
      skills[sk.id] = { level: level, xp: xp }
      return out
    }

    if (level >= MAX_LEVEL) {
      out.level = level
      out.xp = 0
      out.pending = false
      skills[sk.id] = { level: level, xp: 0 }
      return out
    }

    // 2026-12-29 NEED 3배 완화 — 예전 곡선에서 쌓인 숙련치가 새 NEED 보다 클 수 있다.
    //   amount 가 0 이어도 아래 while 이 넘친 숙련치를 다음 단계로 정산한다(승급 게이트면 pending 에서 멈춤).
    if (amt > 0) { xp = xp + amt; out.gained = amt }

    while (level < MAX_LEVEL) {
      var need = needFor(sk.id, level)
      if (need <= 0) break
      // 승급 심사 단계 — 다음 단계로 넘어가지 않고 need 에서 멈춘다
      if (isGate(level)) {
        if (xp > need) xp = need
        out.pending = (xp >= need)
        break
      }
      if (xp < need) break
      xp = xp - need
      level = level + 1
      out.levels = out.levels + 1
      var t = titleAt(sk.id, level)
      if (t) out.titles.push(t)
    }

    if (level >= MAX_LEVEL) {
      level = MAX_LEVEL
      xp = 0
      out.pending = false
    }

    skills[sk.id] = { level: level, xp: xp }
    out.level = level
    out.xp = xp
    return out
  }

  // ── 인벤토리 재료 계산 (순수 함수 — 서버·클라이언트·검사 공용) ──
  // snap: [{ slot, id, count }]  (슬롯 번호는 부르는 쪽이 채운다)
  function countOf(snap, itemId) {
    var key = String(itemId)
    var total = 0
    if (!snap) return 0
    for (var i = 0; i < snap.length; i++) {
      if (String(snap[i].id) === key) total += Math.max(0, Math.floor(Number(snap[i].count) || 0))
    }
    return total
  }

  // 재료별 보유/필요 상태 [{ id, name, need, have, ok }] + allOk
  function matStatus(snap, mats) {
    var rows = []
    var allOk = true
    for (var i = 0; i < (mats ? mats.length : 0); i++) {
      var m = mats[i]
      var have = countOf(snap, m.id)
      var ok = have >= m.count
      if (!ok) allOk = false
      rows.push({ id: String(m.id), name: String(m.name || m.id), need: m.count, have: have, ok: ok })
    }
    return { rows: rows, ok: allOk }
  }

  // 재료를 어느 슬롯에서 몇 개 뺄지 정한다. 부족하면 ok=false (아무것도 빼지 않는다)
  //   take: [{ slot, id, count }]
  function planTake(snap, mats) {
    var out = { ok: false, missing: [], take: [] }
    var status = matStatus(snap, mats)
    if (!status.ok) {
      for (var m = 0; m < status.rows.length; m++) {
        if (!status.rows[m].ok) out.missing.push(status.rows[m])
      }
      return out
    }
    for (var i = 0; i < mats.length; i++) {
      var need = Math.floor(Number(mats[i].count) || 0)
      var id = String(mats[i].id)
      if (need <= 0) continue
      for (var s = 0; s < snap.length && need > 0; s++) {
        if (String(snap[s].id) !== id) continue
        var have = Math.max(0, Math.floor(Number(snap[s].count) || 0))
        if (have <= 0) continue
        var k = have < need ? have : need
        out.take.push({ slot: snap[s].slot, id: id, count: k })
        need = need - k
      }
    }
    out.ok = true
    return out
  }

  // 단계 합 (우측 상단 "단계 합 6 / 300")
  function stageSum(skills) {
    var sum = 0
    for (var i = 0; i < SKILLS.length; i++) {
      var cur = (skills && skills[SKILLS[i].id]) ? skills[SKILLS[i].id] : null
      sum += cur ? clampLevel(cur.level) : 1
    }
    return sum
  }

  // 1234567 -> 1,234,567
  function fmt(n) {
    var v = Math.floor(Number(n) || 0)
    var s = String(v < 0 ? -v : v)
    var out = ''
    var cnt = 0
    for (var i = s.length - 1; i >= 0; i--) {
      out = s.charAt(i) + out
      cnt++
      if (cnt % 3 === 0 && i > 0) out = ',' + out
    }
    return (v < 0 ? '-' : '') + out
  }

  global.LifeShared = {
    MAX_LEVEL: MAX_LEVEL,
    TIER_STEP: TIER_STEP,
    TIER_COUNT: TIER_COUNT,
    TIER_NAMES: TIER_NAMES,
    LEVEL_NAMES: TIER_NAMES,
    GATES: GATES,
    NEED: NEED,
    PROMO: PROMO,
    SKILLS: SKILLS,
    PACKET_OPEN: 'life:open',
    PACKET_REQUEST: 'life:request_open',
    PACKET_BAR: 'life:bar',
    PACKET_BAR_INFO: 'life:bar_info',
    PACKET_PROMOTE: 'life:promote',
    skillById: skillById,
    clampLevel: clampLevel,
    tierOf: tierOf,
    tierName: tierName,
    tierRange: tierRange,
    levelName: levelName,
    needRaw: needRaw,
    needFor: needFor,
    isMax: isMax,
    isGate: isGate,
    isPending: isPending,
    promoMats: promoMats,
    promoTo: promoTo,
    bonusPct: bonusPct,
    nextBonusPct: nextBonusPct,
    sellBonusPct: sellBonusPct,
    sellBonusAt: sellBonusAt,
    nextSellBonus: nextSellBonus,
    passiveChance: passiveChance,
    nextPassiveAt: nextPassiveAt,
    passiveText: passiveText,
    passiveNow: passiveNow,
    passiveNext: passiveNext,
    perkOf: perkOf,
    perkLevel: perkLevel,
    perkShort: perkShort,
    perkBadge: perkBadge,
    perkText: perkText,
    tierAmtOf: tierAmtOf,
    tierNextAmtAt: tierNextAmtAt,
    cookingSatiety: cookingSatiety,
    huntingHealth: huntingHealth,
    miningSpeedPct: miningSpeedPct,
    miningSpeedNextAt: miningSpeedNextAt,
    explorationSpeedPct: explorationSpeedPct,
    explorationSpeedNextAt: explorationSpeedNextAt,
    blacksmithDiscountPct: blacksmithDiscountPct,
    blacksmithDiscountNextAt: blacksmithDiscountNextAt,
    loggingChopLevel: loggingChopLevel,
    pctNum: pctNum,
    percentOf: percentOf,
    leftXp: leftXp,
    titleAt: titleAt,
    titlesOf: titlesOf,
    emptySkills: emptySkills,
    parseSkills: parseSkills,
    skillsToText: skillsToText,
    applyXp: applyXp,
    countOf: countOf,
    matStatus: matStatus,
    planTake: planTake,
    stageSum: stageSum,
    fmt: fmt,
    // v6 — 서버(Life_Server_v6)가 로드될 때 실제 함수로 채우는 브리지 자리 (여기서는 null)
    //   Forge_Server · Engrave_Server 가 typeof === 'function' 을 확인하고 부른다
    addLifeXp: null,
    blacksmithInfo: null
  }
})()
