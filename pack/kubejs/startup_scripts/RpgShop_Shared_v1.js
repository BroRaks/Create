// kubejs/startup_scripts/RpgShop_Shared_v1.js
// 🏪 모험 상점 RS-A (모노 다크 글래스) — 통합 모험 상점 공용 정의 (v3 · 2027-01-01)
//   필요: server_scripts/RpgShop_Server_v1.js · client_scripts/RpgShop_Client_v1.js
//
// ── 무엇을 하나 ────────────────────────────────────────────────────
//   모험가 마을 상인 3인(무기·갑옷·잡화)을 하나로 합친 **통합 모험 상점**의 카탈로그·탭·필터·가격표.
//   2027-01-01 형락님 확정 시안 RS-A (모노 다크 글래스) — 상인 NPC 3명은 제거하고
//   모험/보스 월드 인벤토리 사이드 독의 「모험상점」 탭(RpgShop_Client_v1.js 요청)으로 연다.
//   생활 월드 상점(Shop_Server_v12 · Shop_Client_v21 · Shop_Shared_v2)과는 완전히 분리되어 있고,
//   '원' 지갑(global.RaksWallet)만 그대로 공유한다.
//
//   · 상단 직업별 메인 탭 5개 : 전사 · 도적 · 궁수 · 법사 · 잡화 (건수 표시)
//       전사 34 · 도적 34 · 궁수 34 · 법사 34 · 잡화 12 = 총 136종 (공용 4 는 네 직업 탭에 거듭 노출)
//       (무기 24 = 직업 기본 4 + 도적 Lv.10 초승달 쌍단검 1 + Lv.10/15/20/25/30 신규 19
//        방어구 100 = Lv.1 공용 4 + 직업별 Lv.5/10/15/20/25/30 각 16 (6티어 × 4직업 × 4부위 = 96)
//        잡화 12 = 포션 8 + 초기화권 4)
//   · 2027-01-01 Lv.25/30 방어구 32종 + Lv.10~30 신규 무기 19종 추가:
//       무기는 필요 레벨(Lv.10/15/20/25/30)로 가격·badge 를 정하고, 직업 탭 무기 줄은 4종씩 여러 줄로 나눠 그린다(weaponRowsOf).
//       방어구 Lv.25/30 은 가격표를 새 방어 수치(def) 기준으로 읽는다(ARMOR_PRICE_LV25_BY_DEF · ARMOR_PRICE_LV30_BY_DEF).
//       Lv.5~20 가격·등급은 기존 그대로(ARMOR_LEGACY_DEF 기준).
//   · 직업 탭 서브 필터 : 전체 / 무기 / 방어구 + 부위(전체 / 투구 / 갑옷 / 바지 / 신발)
//       Lv.1 공용 4종(초보 모험가)은 모든 직업 탭의 방어구 맨 위에 노출된다.
//   · 잡화 탭 서브 필터 : 전체 / 포션 / 초기화권 + 수량 ×1 / ×5 / ×10 (최대 10개)
//   · 2027-01-02 개선 38번 — 잡화 효과 설명 카드(generalEffectCard) · 초기화권 4종 카드 문구(TICKET_CARDS).
//       포션 회복량·지속·쿨타임은 RpgPotion_Shared_v1.js 의 실제 정의(effect/value/cooldownSec/TONIC_DURATION_MS)에서 읽고,
//       초기화권 사용처·효과·환급·조건은 RpgJob_Server · RpgLevel_Server · SkillTab_Server 의 실제 처리와 대조해 적었다.
//   · 2027-01-01 시안 점검 오기 2건 수정
//       ① 무기 카드 badge 가 가격 티어(Lv.1)로 찍히던 것 → 실제 필요 레벨(Lv.5 / Lv.10)과 일치
//       ② 방어구 flavor 가 투구·바지·신발에도 '전용 갑옷'으로 찍히던 것 → 실제 부위(slotLabel) 문구
//
// ── 가격표 (원 · 기존 그대로) ────────────────────────────────────────
//   무기: 직업 기본 무기 10,000 · Lv.10 150,000 · Lv.15 500,000 · Lv.20 750,000 · Lv.25 1,100,000 · Lv.30 1,600,000
//   갑옷: Lv.1 공용 6,000 / Lv.5 18,000·30,000·48,000 / Lv.10 55,000~170,000 /
//         Lv.15 90,000~240,000 / Lv.20 120,000~320,000 / Lv.25 150,000~420,000 / Lv.30 270,000~720,000
//   포션 120/320/800/650 · 초기화권 120,000/50,000/50,000/80,000
//   ※ 2027-01-01 방어 공식 def/(def+50) 개편으로 방어 수치가 바뀌었지만 상점 가격·등급은
//      기존 그대로 유지한다 — 가격표·등급은 아래 ARMOR_LEGACY_DEF(개편 전 방어 수치) 기준으로 읽는다.
//
// ── 채널 ───────────────────────────────────────────────────────────
//   클라 → 서버  rpgshop:req  {}                         상점 열기 요청 (탭 클릭)
//   서버 → 클라  rpgshop:open { shop, balance, msg }     상점 열기 / 새로 열기
//   서버 → 클라  rpgshop:sync { shop, balance, msg, ok } 구매 결과 · 잔액 갱신
//   클라 → 서버  rpgshop:buy  { id, qty }                구매 요청 (서버가 차원·지갑·수량 검증)
//
//   ※ startup 파일이라 바꾸면 게임을 \"재시작\"해야 적용됩니다.
//   Rhino 규칙: var 만 · 화살표 함수/템플릿 금지.
global.RpgShop = (function () {
  var VERSION = 3
  var DIM = 'kubejs:rrpg'
  var DIMS = ['kubejs:rrpg', 'kubejs:rrpg_boss']
  var SHOP_KEY = 'adventure'
  var CH = { OPEN: 'rpgshop:open', SYNC: 'rpgshop:sync', BUY: 'rpgshop:buy', REQ: 'rpgshop:req' }
  var MAX_QTY = 10        // 잡화 최대 구매 수량 (포션·초기화권 최대 스택 16)
  var QTY_STEPS = [1, 5, 10]

  var JOB_ORDER = ['warrior', 'rogue', 'archer', 'mage']
  var JOB_LABEL = { warrior: '전사', rogue: '도적', archer: '궁수', mage: '법사' }
  var SLOT_LABELS = ['투구', '갑옷', '바지', '신발']
  var RARITY_LABEL = { common: '일반', uncommon: '고급', rare: '희귀', epic: '전설' }
  var RARITY_STARS = { common: '★★★', uncommon: '★★★★', rare: '★★★★★', epic: '★★★★★' }
  var RARITY_LEVEL = { common: 1, uncommon: 5, rare: 10, epic: 15 }
  var POTION_BADGE = { heal: '체력', mana: '마나', tonic: '비약' }

  // ── 상단 직업별 메인 탭 5개 ──────────────────────────────────────
  var TABS = [
    { id: 'warrior', label: '전사' }, { id: 'rogue', label: '도적' }, { id: 'archer', label: '궁수' },
    { id: 'mage', label: '법사' }, { id: 'general', label: '잡화' }
  ]
  var JOB_SUBS = [
    { id: 'all', label: '전체' }, { id: 'weapon', label: '무기' }, { id: 'armor', label: '방어구' }
  ]
  var PART_FILTERS = [
    { id: 'all', label: '전체' }, { id: '1', label: '투구' }, { id: '2', label: '갑옷' },
    { id: '3', label: '바지' }, { id: '4', label: '신발' }
  ]
  var GENERAL_SUBS = [
    { id: 'all', label: '전체' }, { id: 'potion', label: '포션' }, { id: 'ticket', label: '초기화권' }
  ]
  // 통합 상점 1개 — Shop_* (생활 월드 상점)과 무관
  var SHOPS = [
    { key: SHOP_KEY, title: '모험 상점', sub: '모험가 마을 상인 3인 통합 · 무기 24 · 방어구 100 · 잡화 12 (총 136종)',
      icon: 'kubejs:warrior_sword', tabs: TABS, filters: JOB_SUBS, hasQty: true }
  ]

  // ── 가격표 (임시 가격 · 원) ───────────────────────────────────────
  // 무기 가격 계단(필요 레벨): 기본 10,000 → Lv.10 150,000 → Lv.15 500,000 → Lv.20 750,000 → Lv.25 1,100,000 → Lv.30 1,600,000
  var WEAPON_PRICE_BY_LEVEL = { '1': 10000, '5': 45000, '10': 150000, '12': 220000, '15': 500000, '20': 750000, '25': 1100000, '30': 1600000 }
  // 아이템별 별도 가격 예외 표 — 현재 비어 있다(필요 레벨 기준 가격을 쓴다).
  var WEAPON_PRICE = {
  }
  var ARMOR_PRICE_BY_DEF = { '1': 18000, '2': 30000, '3': 48000 }                              // Lv.5 기본 세트
  var ARMOR_PRICE_LV1_BY_DEF = { '1': 6000 }                                                    // Lv.1 공용 「초보 모험가」
  var ARMOR_PRICE_LV10_BY_DEF = { '1': 55000, '2': 85000, '3': 120000, '4': 170000 }           // Lv.10 직업 세트
  var ARMOR_PRICE_LV15_BY_DEF = { '1': 90000, '2': 130000, '3': 180000, '4': 240000 }          // Lv.15 직업 세트
  var ARMOR_PRICE_LV20_BY_DEF = { '2': 120000, '3': 180000, '4': 240000, '5': 320000 }         // Lv.20 직업 세트
  // 2027-01-01 Lv.25/30 세트 — 개편 후 방어 수치(def) 기준 가격표 (Lv.20 대비 자연스럽게 상승)
  //   Lv.25: 대략 방어 1당 22,000원 · Lv.30: 방어 1당 30,000원 (1만 원 단위 반올림)
  var ARMOR_PRICE_LV25_BY_DEF = {
    '7': 150000, '8': 180000, '9': 200000, '10': 220000, '11': 240000,
    '13': 290000, '14': 310000, '16': 350000, '19': 420000
  }
  var ARMOR_PRICE_LV30_BY_DEF = {
    '9': 270000, '10': 300000, '11': 330000, '12': 360000, '13': 390000, '14': 420000,
    '16': 480000, '18': 540000, '20': 600000, '24': 720000
  }
  // 2027-01-01 K=50 개편 이전의 방어 수치(부위별 [투구, 갑옷, 바지, 신발]) — 가격·Lv.5 등급 산정 전용.
  //   실제 아이템의 방어력(def)은 RpgJob.JOBS[].armor* 의 새 수치를 쓰고, 여기 표는 가격표 키(1~5)를 찾을 때만 쓴다.
  var ARMOR_LEGACY_DEF = {
    lv1: [1, 1, 1, 1],
    lv5: { warrior: [2, 3, 2, 1], rogue: [1, 2, 1, 1], archer: [1, 3, 1, 1], mage: [1, 2, 1, 1] },
    lv10: { warrior: [2, 4, 2, 2], rogue: [2, 2, 2, 1], archer: [2, 3, 2, 1], mage: [1, 2, 2, 1] },
    lv15: { warrior: [3, 4, 3, 2], rogue: [2, 3, 2, 1], archer: [2, 4, 2, 1], mage: [2, 2, 2, 1] },
    lv20: { warrior: [3, 5, 3, 2], rogue: [2, 3, 2, 2], archer: [2, 4, 2, 2], mage: [2, 2, 2, 2] }
  }
  function legacyArmorDef(tierKey, jobId, slot) {
    var t = ARMOR_LEGACY_DEF[String(tierKey)]
    if (!t) return 0
    var arr = (String(tierKey) === 'lv1') ? t : t[String(jobId)]
    var v = arr ? Number(arr[Number(slot) - 1]) : 0
    return isFinite(v) ? v : 0
  }
  var POTION_PRICE = {
    'kubejs:potion_hp_minor': 120, 'kubejs:potion_hp_mid': 320, 'kubejs:potion_hp_major': 800,
    'kubejs:potion_mp_minor': 120, 'kubejs:potion_mp_mid': 320, 'kubejs:potion_mp_major': 800,
    'kubejs:potion_tonic_power': 650, 'kubejs:potion_tonic_guard': 650
  }
  var TICKET_PRICE = {
    'kubejs:job_reset_ticket': 120000, 'kubejs:stat_reset_ticket': 50000,
    'kubejs:skill_reset_ticket': 50000, 'kubejs:adv_change_ticket': 80000
  }
  var TICKET_INFO = [
    { id: 'kubejs:job_reset_ticket', name: '직업 초기화권', rarity: 'rare',
      flavor: '능력치 창의 [직업 초기화] 버튼으로 직업을 초기화합니다. 스탯 포인트는 무료로 돌려받습니다.' },
    { id: 'kubejs:stat_reset_ticket', name: '스탯 초기화권', rarity: 'uncommon',
      flavor: '투자한 스탯을 모두 초기화하고 스탯 포인트를 돌려받습니다. (능력치 창의 [스탯 초기화])' },
    { id: 'kubejs:skill_reset_ticket', name: '스킬 초기화권', rarity: 'uncommon',
      flavor: '투자한 스킬과 스킬 포인트(SP)를 모두 되돌려 줍니다. (스킬 창의 [스킬 초기화])' },
    { id: 'kubejs:adv_change_ticket', name: '전직 초기화권', rarity: 'rare',
      flavor: '전직을 초기화하거나 다른 전직으로 바꿀 때 1장 사용합니다. 첫 전직은 무료입니다.' }
  ]

  // ── 잡화 효과 설명 카드 (2027-01-02 · 개선 38번) ─────────────────────
  //   초기화권 4종의 효과 카드 문구. 실제 서버 코드 기준:
  //     · 직업 초기화권(RpgJob_Server_v1.js performJobReset) — 능력치 창 [직업 초기화] 버튼,
  //       직업 '' · 스탯 4종 0 · 전직 '' · 스킬 쿨타임/SP 초기화 · 레벨 유지 · 스탯/SP 전액 환급 · 단축키 비움 · 직업 없으면 미소모.
  //     · 스탯 초기화권(RpgLevel_Server_v1.js performStatReset) — 능력치 창 [스탯 초기화] 버튼,
  //       힘·체력·민첩·행운 4종 0 · 포인트 전액 환급 · 투자한 스탯 없으면 미소모.
  //     · 스킬 초기화권(SkillTab_Server_v1.js onResetRequest / RpgSkill resetSkills) — 스킬 창 [스킬 초기화] 버튼,
  //       투자 스킬 레벨·SP 전액 환급·쿨타임 0 · 단축키 슬롯 5칸 비움 · 투자/장착 스킬 없으면 미소모.
  //     · 전직 초기화권(RpgJob_Server_v1.js performAdvReset · setAdvancement) — 능력치 창 [전직 초기화] 버튼·전직 창 변경,
  //       전직만 초기화(기본 직업·레벨·스탯 유지) · 변경도 1장 · 첫 전직 무료 · 전직 스킬 투자/쿨타임 초기화(SP 복구).
  //   공통: 4종 모두 우클릭 사용 없음 (아이템 등록 tooltip · 서버 우클릭 처리 없음).
  var TICKET_CARDS = {
    'kubejs:job_reset_ticket': {
      accent: 'ticket',
      headline: '직업·스탯·전직·스킬 초기화',
      subline: '초기화권 1장 소모 · 레벨 유지',
      short: '직업·스탯·전직·스킬 초기화',
      hint: '능력치 창 [직업 초기화] · 1장',
      rows: [
        { label: '사용처', value: '능력치 창의 [직업 초기화] 버튼 (우클릭 없음)' },
        { label: '정리', value: '직업 해제 · 스탯 4종 0 · 전직 해제 · 스킬 초기화' },
        { label: '환급', value: '스탯 포인트·스킬 SP 전액 환급 · 단축키 비움' },
        { label: '조건', value: '직업이 없으면 소모되지 않음' }
      ]
    },
    'kubejs:stat_reset_ticket': {
      accent: 'ticket',
      headline: '스탯 4종 초기화 · 포인트 환급',
      subline: '초기화권 1장 소모 · 우클릭 사용 없음',
      short: '스탯 4종 초기화 · 포인트 환급',
      hint: '능력치 창 [스탯 초기화] · 1장',
      rows: [
        { label: '사용처', value: '능력치 창의 [스탯 초기화] 버튼' },
        { label: '효과', value: '힘·체력·민첩·행운 4종 → 0 초기화' },
        { label: '환급', value: '투자한 스탯 포인트 전액 환급' },
        { label: '조건', value: '투자한 스탯이 없으면 소모되지 않음' }
      ]
    },
    'kubejs:skill_reset_ticket': {
      accent: 'ticket',
      headline: '스킬·SP 전액 환급 · 단축키 비움',
      subline: '초기화권 1장 소모 · 우클릭 사용 없음',
      short: '스킬·SP 환급 · 단축키 비움',
      hint: '스킬 창 [스킬 초기화] · 1장',
      rows: [
        { label: '사용처', value: '스킬 창의 [스킬 초기화] 버튼' },
        { label: '효과', value: '투자한 스킬 레벨·스킬 포인트(SP) 초기화' },
        { label: '정리', value: '스킬 쿨타임 초기화 · 단축키 슬롯 5칸 비움' },
        { label: '조건', value: '투자·장착 스킬이 없으면 소모되지 않음' }
      ]
    },
    'kubejs:adv_change_ticket': {
      accent: 'ticket',
      headline: '전직 초기화 · 다른 전직으로 변경',
      subline: '1회 1장 소모 · 첫 전직은 무료 · 우클릭 사용 없음',
      short: '전직 초기화 · 다른 전직 변경',
      hint: '첫 전직 무료 · 변경 1장',
      rows: [
        { label: '사용처', value: '능력치 창의 [전직 초기화] 버튼 · 전직 창에서 변경' },
        { label: '효과', value: '전직만 초기화 · 기본 직업·레벨·스탯 유지' },
        { label: '조건', value: '이미 전직한 뒤 다른 전직으로 바꿀 때 1장' },
        { label: '정리', value: '전직 스킬 투자·쿨타임 초기화 (SP 복구)' }
      ]
    }
  }

  function jobRank(j) {
    for (var i = 0; i < JOB_ORDER.length; i++) if (JOB_ORDER[i] === j) return i
    return 9
  }

  // 무기 필요 레벨 — RpgWeapon.reqLevelOf 우선, 없으면 기본 직업 무기 표(Lv.5) · 초승달 쌍단검(Lv.10)
  function weaponReqLevelOf(id) {
    try {
      var W = (typeof global !== 'undefined' && global) ? global.RpgWeapon : null
      if (W && typeof W.reqLevelOf === 'function') {
        var n = Number(W.reqLevelOf(String(id)))
        if (n > 0) return Math.floor(n)
      }
    } catch (e0) {}
    if (String(id) === 'kubejs:crescent_twin_daggers') return 10
    if (String(id) === 'kubejs:warrior_sword' || String(id) === 'kubejs:rogue_dagger' ||
        String(id) === 'kubejs:archer_bow' || String(id) === 'kubejs:mage_staff') return 5
    return 0
  }

  // ── 무기 목록 ────────────────────────────────────────────────────
  var WEAPONS = []
  var SEEN_W = {}
  function addWeapon(e) {
    if (!e || !e.id) return
    if (SEEN_W[e.id]) return
    SEEN_W[e.id] = true
    WEAPONS.push(e)
  }
  function flavorOfTip(tip) {
    var parts = String(tip || '').split('\n')
    var out = []
    for (var i = 0; i < parts.length; i++) {
      var line = String(parts[i])
      if (line.indexOf('전용') >= 0 && line.indexOf('★') >= 0) continue
      if (line.replace(/\s/g, '').length === 0) continue
      out.push(line)
    }
    return out.join(' ')
  }
  function weaponBadge(reqLevel) { return 'Lv.' + String(reqLevel) }

  ;(function buildWeapons() {
    var J = (typeof global !== 'undefined' && global) ? global.RpgJob : null
    var CW = (typeof global !== 'undefined' && global) ? global.RpgCustomWeapons : null
    var i, job, id, lv, price, reqLv
    // 1) 직업 기본 무기 (RpgJob) — 4직업 3D 기본 무기 4종 · 가격은 기존 그대로(10,000)
    //    2027-01-01 수정 ①: badge 를 가격 티어 Lv.1 이 아니라 실제 필요 레벨(Lv.5)로 찍는다.
    if (J && J.JOBS) {
      for (i = 0; i < J.JOBS.length; i++) {
        job = J.JOBS[i]
        id = String(job.gear[0] || '')
        if (!id) continue
        var kind0 = 'sword'
        if (job.id === 'rogue') kind0 = 'dagger'
        else if (job.id === 'archer') kind0 = 'bow'
        else if (job.id === 'mage') kind0 = 'staff'
        reqLv = weaponReqLevelOf(id)
        if (!(reqLv > 0)) reqLv = 5
        addWeapon({
          shop: 'weapon', id: id, name: String(job.gearNames[0] || id), job: job.id, jobLabel: JOB_LABEL[job.id] || job.id,
          rarity: 'common', reqLevel: reqLv, atk: 1, spd: 0, kind: kind0, ranged: (kind0 === 'bow'),
          price: WEAPON_PRICE[id] || WEAPON_PRICE_BY_LEVEL['1'], qtyMax: 1, badge: weaponBadge(reqLv),
          flavor: '직업 선택 때 한 번 받는 기본 무기. 잃어버리면 상점에서 다시 살 수 있습니다.'
        })
      }
    }
    // 2) 커스텀 RPG 무기 표 (RpgCustomWeapons) — 20종: 초승달 쌍단검(도적 · Lv.10) + 2027-01-01 신규 19종(Lv.10/15/20/25/30)
    if (CW && CW.WEAPONS) {
      for (i = 0; i < CW.WEAPONS.length; i++) {
        var w = CW.WEAPONS[i]
        if (!w || !w.id) continue
        lv = RARITY_LEVEL[w.rarity]
        if (lv === undefined) lv = 1
        // 2027-01-01 신규 무기 19종 — 항목의 reqLevel(Lv.10/15/20/25/30)이 우선이다.
        //   (RpgShop 은 RpgWeapon 보다 먼저 로드되므로 여기서 RpgWeapon.reqLevelOf 를 기대지 않는다)
        reqLv = Number(w.reqLevel) || 0
        if (!(reqLv > 0)) reqLv = weaponReqLevelOf(w.id)
        if (!(reqLv > 0)) reqLv = lv
        price = WEAPON_PRICE[w.id] || WEAPON_PRICE_BY_LEVEL[String(reqLv)] || WEAPON_PRICE_BY_LEVEL[String(lv)] || 10000
        addWeapon({
          shop: 'weapon', id: String(w.id), name: String(w.name || w.id), job: String(w.job || ''),
          jobLabel: JOB_LABEL[w.job] || String(w.job || ''), rarity: String(w.rarity || 'common'),
          reqLevel: reqLv, atk: Number(w.atk) || 1, spd: Number(w.spd) || 0, kind: String(w.kind || ''),
          ranged: (String(w.kind || '') === 'bow'), price: price, qtyMax: 1, badge: weaponBadge(reqLv),
          flavor: flavorOfTip(w.tip)
        })
      }
    }
    // 필요 레벨 오름차순 → 직업 순 → 이름 순
    for (var a = 1; a < WEAPONS.length; a++) {
      var cur = WEAPONS[a]
      var b = a - 1
      while (b >= 0 && weaponBefore(cur, WEAPONS[b])) {
        WEAPONS[b + 1] = WEAPONS[b]
        b--
      }
      WEAPONS[b + 1] = cur
    }
  })()
  function weaponBefore(x, y) {
    if (x.reqLevel !== y.reqLevel) return x.reqLevel < y.reqLevel
    var jx = jobRank(x.job), jy = jobRank(y.job)
    if (jx !== jy) return jx < jy
    return String(x.name) < String(y.name)
  }

  // ── 갑옷 목록 — 7단계 100종: Lv.1 공용 4 + Lv.5 기본 16 + Lv.10 16 + Lv.15 16 + Lv.20 16 + Lv.25 16 + Lv.30 16 ──
  var ARMORS = []
  ;(function buildArmors() {
    var J = (typeof global !== 'undefined' && global) ? global.RpgJob : null
    if (!J || !J.JOBS) return
    var i, slot, job, id, def, price, jl, nm, setBonusTxt, setBonus2, setBonus4, setLines, flavor, setTotal, armorArr, slLabel
    // 1) Lv.1 공용 세트 「초보 모험가」 — 전 직업·무직 공용 · job 'common' · 필요 레벨 Lv.1
    var C1 = J.LV1_COMMON
    if (C1 && C1.gear) {
      var totalC = 0
      for (i = 0; i < 4; i++) totalC += Number(C1.armor[i]) || 0
      for (slot = 1; slot <= 4; slot++) {
        def = Number(C1.armor[slot - 1]) || 1
        var legacyDef1 = legacyArmorDef('lv1', 'common', slot)
        slLabel = SLOT_LABELS[slot - 1]
        ARMORS.push({
          shop: 'armor', id: String(C1.gear[slot - 1] || ''), name: String(C1.gearNames[slot - 1] || ''),
          job: 'common', jobLabel: '공용', slot: String(slot), slotLabel: slLabel,
          def: def, setDef: totalC, rarity: 'common', setBonus: '', setBonus2: '', setBonus4: '',
          price: ARMOR_PRICE_LV1_BY_DEF[String(legacyDef1)] || 6000, qtyMax: 1,
          badge: 'Lv.1', tier: 'lv1', reqLevel: 1,
          flavor: 'Lv.1 전 직업 공용 ' + slLabel + ' 「초보 모험가」 — RRPG에서 누구나 착용할 때 방어력 +' + def +
            ' (4부위 세트 합계 ' + totalC + '). 직업을 고르기 전 입문 세트입니다.'
        })
      }
    }
    // 2) 직업 세트 — Lv.5(기본) → Lv.10 → Lv.15 → Lv.20 → Lv.25 → Lv.30 순으로 티어·직업·부위 순
    for (var td0 = 0; td0 < J.TIER_DEFS.length; td0++) {
      var td = J.TIER_DEFS[td0]
      var tierKey = String(td.tier || 'lv5')
      var tierLabel = 'Lv.' + String(td.level || 1)
      for (i = 0; i < J.JOBS.length; i++) {
        job = J.JOBS[i]
        armorArr = job[td.armorKey] || job.armor || []
        jl = JOB_LABEL[job.id] || String(job.label || job.id)
        setTotal = 0
        for (var s0 = 0; s0 < 4; s0++) setTotal += Number(armorArr[s0]) || 0
        setBonusTxt = ''
        setBonus2 = ''
        setBonus4 = ''
        setLines = null
        try { setLines = J.setBonusLinesOf(job.id, tierKey) } catch (eSB) { setLines = null }
        if (setLines) {
          setBonus2 = String(setLines.p2 || '')
          setBonus4 = String(setLines.p4 || '')
        }
        try { setBonusTxt = String(J.setBonusTextOf(job.id, tierKey) || '') } catch (eSB) { setBonusTxt = '' }
        for (slot = 1; slot <= 4; slot++) {
          // Lv.5 기본 세트는 gear[1..4] · gearNames[1..4], 나머지 티어는 gear10/15/20[0..3] · gear10Names/... [0..3]
          if (td.base) {
            id = String((job.gear || [])[slot] || '')
            nm = String((job.gearNames || [])[slot] || id)
          } else {
            id = String((job[td.gearKey] || [])[slot - 1] || '')
            nm = String((job[td.namesKey] || [])[slot - 1] || id)
          }
          if (!id) continue
          def = Number(armorArr[slot - 1]) || 1
          var legacyDef = legacyArmorDef(tierKey, job.id, slot)
          slLabel = SLOT_LABELS[slot - 1]
          // 2027-01-01 수정 ②: 부위와 무관하게 '전용 갑옷'으로 찍히던 flavor 를 실제 부위(slotLabel) 문구로.
          if (tierKey === 'lv5') {
            // 등급·가격은 개편 전 방어 수치(legacyDef) 기준 그대로 — 새 수치(def)로 바뀌어도 상점 등급/가격 불변
            var rarity5 = legacyDef >= 3 ? 'rare' : (legacyDef >= 2 ? 'uncommon' : 'common')
            price = ARMOR_PRICE_BY_DEF[String(legacyDef)] || 18000
            flavor = tierLabel + ' ' + jl + ' 전용 ' + slLabel + ' — RRPG에서 ' + jl + '가 착용할 때만 방어력 +' + def +
              ' (4부위 세트 합계 ' + setTotal + ').'
            ARMORS.push({
              shop: 'armor', id: id, name: nm, job: String(job.id), jobLabel: jl,
              slot: String(slot), slotLabel: slLabel, def: def, setDef: setTotal, setBonus: setBonusTxt,
              setBonus2: setBonus2, setBonus4: setBonus4,
              rarity: rarity5, price: price, qtyMax: 1, badge: tierLabel, tier: tierKey, reqLevel: Number(td.level) || 5,
              flavor: flavor
            })
            continue
          }
          var rarityT = (tierKey === 'lv20' || tierKey === 'lv25' || tierKey === 'lv30') ? 'epic' : 'rare'
          if (tierKey === 'lv10') price = ARMOR_PRICE_LV10_BY_DEF[String(legacyDef)] || 55000
          else if (tierKey === 'lv15') price = ARMOR_PRICE_LV15_BY_DEF[String(legacyDef)] || 90000
          else if (tierKey === 'lv25') price = ARMOR_PRICE_LV25_BY_DEF[String(def)] || 150000
          else if (tierKey === 'lv30') price = ARMOR_PRICE_LV30_BY_DEF[String(def)] || 270000
          else price = ARMOR_PRICE_LV20_BY_DEF[String(legacyDef)] || 120000
          flavor = tierLabel + ' ' + jl + ' 전용 ' + slLabel + ' — RRPG에서 ' + jl + '가 착용할 때만 방어력 +' + def +
            ' (4부위 세트 합계 ' + setTotal + ').'
          ARMORS.push({
            shop: 'armor', id: id, name: nm, job: String(job.id), jobLabel: jl,
            slot: String(slot), slotLabel: slLabel, def: def, setDef: setTotal, setBonus: setBonusTxt,
            setBonus2: setBonus2, setBonus4: setBonus4,
            rarity: rarityT, price: price, qtyMax: 1, badge: tierLabel, tier: tierKey, reqLevel: Number(td.level) || 1,
            flavor: flavor
          })
        }
      }
    }
  })()

  // ── 잡화 목록 (포션 8종 + 초기화권 4종) ───────────────────────────
  var GENERAL = []
  ;(function buildGeneral() {
    var P = (typeof global !== 'undefined' && global) ? global.RpgPotion : null
    var i
    if (P && P.POTIONS) {
      for (i = 0; i < P.POTIONS.length; i++) {
        var p = P.POTIONS[i]
        if (!p || !p.id) continue
        var price = POTION_PRICE[p.id]
        if (price === undefined) price = 120
        GENERAL.push({
          shop: 'general', id: String(p.id), name: String(p.name || p.id), cat: 'potion',
          catLabel: '포션', subLabel: (typeof P.catLabel === 'function') ? String(P.catLabel(p.cat) || '') : '',
          rarity: String(p.tier || 'common'), price: price, qtyMax: MAX_QTY,
          badge: POTION_BADGE[p.cat] || '포션',
          effectText: (typeof P.effectText === 'function') ? String(P.effectText(p) || '') : '',
          cooldownSec: Number(p.cooldownSec) || 0,
          flavor: String(p.desc || '') + ' RRPG 차원에서만 사용할 수 있습니다.'
        })
      }
    }
    for (i = 0; i < TICKET_INFO.length; i++) {
      var t = TICKET_INFO[i]
      GENERAL.push({
        shop: 'general', id: t.id, name: t.name, cat: 'ticket', catLabel: '초기화권', subLabel: '초기화권',
        rarity: t.rarity, price: TICKET_PRICE[t.id] || 0, qtyMax: MAX_QTY, badge: '초기화',
        flavor: t.flavor
      })
    }
  })()

  // 통합 카탈로그 — 'adventure' = 무기 24 + 방어구 100 + 잡화 12 (136종). 기존 키(weapon/armor/general)도 유지.
  var ALL_ITEMS = WEAPONS.concat(ARMORS).concat(GENERAL)
  var CATALOG = { weapon: WEAPONS, armor: ARMORS, general: GENERAL, adventure: ALL_ITEMS }
  var BY_ID = { weapon: {}, armor: {}, general: {}, adventure: {} }
  ;(function indexCatalog() {
    var keys = ['weapon', 'armor', 'general', 'adventure']
    for (var ki = 0; ki < keys.length; ki++) {
      var k = keys[ki]
      var list = CATALOG[k]
      for (var i = 0; i < list.length; i++) BY_ID[k][list[i].id] = list[i]
    }
  })()

  // ── 조회 · 정렬 · 가격 ───────────────────────────────────────────
  function shopOf(key) {
    var k = String(key || '')
    if (k === SHOP_KEY || k === 'weapon' || k === 'armor' || k === 'general') return SHOPS[0]
    return null
  }
  function catalogOf(shopKey) { return CATALOG[String(shopKey || '')] || [] }
  function findItem(shopKey, itemId) {
    var k = String(shopKey || '')
    var id = String(itemId || '')
    var m = BY_ID[k]
    if (m && m[id]) return m[id]
    if (BY_ID.adventure[id]) return BY_ID.adventure[id]
    return null
  }
  // 기존 필터(호환) — tab: 직업(또는 잡화 분류) · part: 갑옷 부위(1~4)
  function filterEntries(shopKey, tab, part) {
    var list = catalogOf(shopKey)
    var out = []
    var t = String(tab || 'all')
    var p = String(part || 'all')
    for (var i = 0; i < list.length; i++) {
      var e = list[i]
      if (t !== 'all') {
        if (shopKey === 'general') { if (e.cat !== t) continue }
        else if (e.job !== t) continue
      }
      if (shopKey === 'armor' && p !== 'all' && e.slot !== p) continue
      out.push(e)
    }
    return out
  }

  // ── 통합 상점 탭 · 필터 ─────────────────────────────────────────
  function jobWeaponsOf(job) {
    var out = []
    for (var i = 0; i < WEAPONS.length; i++) if (WEAPONS[i].job === String(job)) out.push(WEAPONS[i])
    return out
  }
  function commonArmors() {
    var out = []
    for (var i = 0; i < ARMORS.length; i++) if (ARMORS[i].job === 'common') out.push(ARMORS[i])
    return out
  }
  var TIER_KEYS = ['lv5', 'lv10', 'lv15', 'lv20', 'lv25', 'lv30']
  var TIER_LABELS = { lv1: 'Lv.1', lv5: 'Lv.5', lv10: 'Lv.10', lv15: 'Lv.15', lv20: 'Lv.20', lv25: 'Lv.25', lv30: 'Lv.30' }
  // 직업 탭 무기 줄 한 줄에 넣는 최대 카드 수 — 4 (그 이상은 다음 줄로 나눠 그린다 · 클라이언트 4열 그리드와 같은 폭)
  var WEAPON_ROW_MAX = 4
  function jobTierArmors(job, tierKey, part) {
    var out = []
    var p = String(part || 'all')
    for (var i = 0; i < ARMORS.length; i++) {
      var e = ARMORS[i]
      if (e.job !== String(job) || e.tier !== String(tierKey)) continue
      if (p !== 'all' && e.slot !== p) continue
      out.push(e)
    }
    return out
  }
  function filterPart(list, part) {
    var p = String(part || 'all')
    if (p === 'all') return list
    var out = []
    for (var i = 0; i < list.length; i++) if (list[i].slot === p) out.push(list[i])
    return out
  }
  // 직업 탭 그리드 줄 — [{ key, label, kind:'weapon'|'armor', items:[...] }]
  //   무기 줄(전체·무기 · 4종씩 여러 줄) → 방어구 줄: Lv.1 공용(모든 직업 탭 맨 위) → Lv.5 → Lv.10 → Lv.15 → Lv.20 → Lv.25 → Lv.30
  // 무기 줄 — 직업 무기가 4종을 넘으면 4종씩 여러 줄로 나눈다 (2027-01-01 신규 19종 · 직업당 6종 → 2줄)
  function weaponRowsOf(job) {
    var ws = jobWeaponsOf(job)
    var out = []
    for (var i = 0; i < ws.length; i += WEAPON_ROW_MAX) {
      out.push({ key: 'weapon', label: '무기', kind: 'weapon', items: ws.slice(i, i + WEAPON_ROW_MAX) })
    }
    return out
  }
  function jobRows(job, sub, part) {
    var j = String(job || 'warrior')
    var s = String(sub || 'all')
    var p = String(part || 'all')
    var rows = []
    var wr = []
    if (s === 'all' || s === 'weapon') {
      wr = weaponRowsOf(j)
      for (var wri = 0; wri < wr.length; wri++) rows.push(wr[wri])
    }
    if (s === 'all' || s === 'armor') {
      var c1 = filterPart(commonArmors(), p)
      if (c1.length > 0) rows.push({ key: 'lv1', label: 'Lv.1', kind: 'armor', items: c1 })
      for (var t = 0; t < TIER_KEYS.length; t++) {
        var tk = TIER_KEYS[t]
        var its = jobTierArmors(j, tk, p)
        if (its.length > 0) rows.push({ key: tk, label: TIER_LABELS[tk], kind: 'armor', items: its })
      }
    }
    return rows
  }
  function generalEntries(sub) {
    var s = String(sub || 'all')
    var out = []
    for (var i = 0; i < GENERAL.length; i++) {
      if (s !== 'all' && GENERAL[i].cat !== s) continue
      out.push(GENERAL[i])
    }
    return out
  }
  // 잡화 탭 섹션 — 포션 / 초기화권
  function generalSections(sub) {
    var s = String(sub || 'all')
    var pot = generalEntries('potion')
    var tk = generalEntries('ticket')
    var out = []
    if (s === 'all' || s === 'potion') {
      out.push({ cat: 'potion', title: '포션', info: pot.length + '종 · 체력 · 마나 · 비약', items: pot })
    }
    if (s === 'all' || s === 'ticket') {
      out.push({ cat: 'ticket', title: '초기화권', info: tk.length + '종 · 사용 시 직업 · 스탯 · 스킬 · 전직 초기화', items: tk })
    }
    return out
  }
  // 탭 하나의 전체 품목(필터 없이) — 건수·QA 용
  function entriesFor(tab, sub, part) {
    var t = String(tab || 'warrior')
    if (t === 'general') return generalEntries(sub)
    var rows = jobRows(t, sub, part)
    var out = []
    for (var r = 0; r < rows.length; r++) {
      for (var i = 0; i < rows[r].items.length; i++) out.push(rows[r].items[i])
    }
    return out
  }
  function tabCount(tab) { return entriesFor(String(tab || 'warrior'), 'all', 'all').length }
  function tabCounts() {
    var out = {}
    for (var i = 0; i < TABS.length; i++) out[TABS[i].id] = tabCount(TABS[i].id)
    return out
  }
  function summary() {
    return '모험가 마을 상인 3인 통합 · 무기 ' + WEAPONS.length + ' · 방어구 ' + ARMORS.length +
      ' · 잡화 ' + GENERAL.length + ' (총 ' + (WEAPONS.length + ARMORS.length + GENERAL.length) + '종)'
  }

  function reqLevelOf(e) {
    try {
      if (e && e.shop === 'weapon') {
        var W = (typeof global !== 'undefined' && global) ? global.RpgWeapon : null
        if (W && typeof W.reqLevelOf === 'function') {
          var n = Number(W.reqLevelOf(e.id))
          if (n > 0) return Math.floor(n)
        }
      }
    } catch (err) {}
    return Number(e && e.reqLevel) || 1
  }
  function atkInfo(e) {
    try {
      var G = (typeof global !== 'undefined' && global) ? global.RpgGearStats : null
      if (G) {
        if (e.ranged && typeof G.rangedBaseOf === 'function') {
          var rv = Number(G.rangedBaseOf(e.id))
          if (rv > 0) return { ranged: true, value: rv }
        }
        if (typeof G.weaponAttack === 'function') {
          var av = Number(G.weaponAttack(e.id))
          if (av > 1 || !(Number(e.atk) > 1)) return { ranged: false, value: av > 0 ? av : 1 }
        }
      }
    } catch (err2) {}
    return { ranged: !!e.ranged, value: Number(e.atk) || 1 }
  }
  function speedOf(e) {
    try {
      var G2 = (typeof global !== 'undefined' && global) ? global.RpgGearStats : null
      if (G2 && typeof G2.attackSpeedOf === 'function') {
        var v = Number(G2.attackSpeedOf(e.id))
        if (v > 0) return v
      }
    } catch (err3) {}
    return Number(e.spd) || 0
  }
  function numText(v) {
    var n = Number(v)
    if (!isFinite(n)) return '0'
    if (n === Math.floor(n)) return String(n)
    return String(Math.round(n * 100) / 100)
  }
  // 무기 수치 — 정수도 소수점 한 자리로 ('5.0' · '1.0회/초')
  function statText(v) {
    var n = Math.round(Number(v) * 100) / 100
    if (!isFinite(n)) return '0.0'
    var s = String(n)
    if (s.indexOf('.') < 0) s += '.0'
    return s
  }

  // 툴팁용 상세 — 이름 · 한 줄 태그 · 능력치 줄들 · 설명 · 가격
  function detail(e) {
    var out = { name: '', rarity: 'common', rarityLabel: '일반', tag: '', stats: [], desc: '', price: 0, maxQty: 1 }
    if (!e) return out
    out.name = String(e.name || '')
    out.rarity = e.rarity || 'common'
    out.rarityLabel = RARITY_LABEL[e.rarity] || '일반'
    out.desc = String(e.flavor || '')
    out.price = Number(e.price) || 0
    out.maxQty = Number(e.qtyMax) || 1
    if (e.shop === 'weapon') {
      var lv = reqLevelOf(e)
      out.tag = (JOB_LABEL[e.job] || e.jobLabel || '') + ' 전용 · Lv.' + lv + (lv > 1 ? ' 이상' : '')
      var a = atkInfo(e)
      out.stats.push((a.ranged ? '원거리 공격력 ' : '공격력 ') + statText(a.value))
      if (!a.ranged) {
        var sp = speedOf(e)
        if (sp > 0) out.stats.push('공격 속도 ' + statText(sp) + '회/초')
      }
      out.stats.push(out.rarityLabel + ' ' + (RARITY_STARS[e.rarity] || ''))
    } else if (e.shop === 'armor') {
      var aLv = Number(e.reqLevel) || 1
      var isCommonA = (e.job === 'common')
      var jlA = isCommonA ? '공용' : (JOB_LABEL[e.job] || e.jobLabel || '')
      out.tag = jlA + (isCommonA ? '' : ' 전용') + ' · ' + e.slotLabel + ' · Lv.' + aLv + ' 이상'
      out.stats.push('방어력 +' + numText(e.def))
      out.stats.push(out.rarityLabel + ' · ' + jlA + ' 세트 합계 ' + numText(e.setDef))
    } else if (e.cat === 'potion') {
      out.tag = (e.subLabel || '포션') + ' · ' + out.rarityLabel
      if (e.effectText) out.stats.push(e.effectText)
      if (e.cooldownSec > 0) out.stats.push('쿨타임 ' + numText(e.cooldownSec) + '초 (' + (e.subLabel || '포션') + ' 공용)')
    } else {
      out.tag = '초기화권 · ' + out.rarityLabel
    }
    return out
  }

  // 잡화 효과 설명 카드 (개선 38번) — 포션 8종 · 초기화권 4종 전수.
  //   포션 수치는 RpgPotion_Shared_v1.js 의 실제 정의(effect · value · cooldownSec · TONIC_DURATION_MS)에서
  //   그대로 읽는다 — 문구에 숫자를 따로 박아 두지 않아 서버 밸런스 변경과 어긋나지 않는다.
  //   반환: { accent:'heal'|'mana'|'tonic'|'ticket', headline, subline, rows:[{label,value}], short, hint }
  //     header = 상세 패널 효과 카드의 제목 줄 · subline = 쿨타임/소모 줄 · rows = 라벨+값 줄
  //     short/hint = 왼쪽 잡화 그리드 카드의 2·3번째 줄
  function generalEffectCard(e) {
    var out = { accent: 'ticket', headline: '', subline: '', rows: [], short: '', hint: '' }
    if (!e) return out
    if (e.cat === 'potion') {
      var P = (typeof global !== 'undefined' && global) ? global.RpgPotion : null
      var p = (P && typeof P.itemOf === 'function') ? P.itemOf(e.id) : null
      var cat = p ? String(p.cat || '') : ''
      var val = p ? (Number(p.value) || 0) : 0
      var cd = p ? (Number(p.cooldownSec) || 0) : (Number(e.cooldownSec) || 0)
      var catName = (p && P && typeof P.catLabel === 'function') ? String(P.catLabel(cat) || '') : String(e.subLabel || '')
      if (!catName) catName = '포션'
      var effect = (p && P && typeof P.effectText === 'function') ? String(P.effectText(p) || '') : String(e.effectText || '')
      var desc = p ? String(p.desc || '') : ''
      out.accent = (cat === 'heal' || cat === 'mana' || cat === 'tonic') ? cat : 'heal'
      out.headline = effect
      out.subline = '쿨타임 ' + numText(cd) + '초 (' + catName + ' 공용)'
      out.short = effect
      out.hint = '쿨타임 ' + numText(cd) + '초 · ' + catName + ' 공용'
      if (cat === 'heal') {
        // RpgPotion_Server_v1.js 우클릭(주손) · 퀵슬롯 1(HP) · RRPG 차원 전용 · 가득 차면 미소모 · 최대 체력에서 정지
        out.rows = [
          { label: '사용', value: '우클릭(주손) · 퀵슬롯 [1] HP' },
          { label: '조건', value: 'RRPG 차원 전용 · 가득 차면 미사용' },
          { label: '회복', value: '체력 +' + numText(val) + ' · 최대 체력에서 멈춤 · 1개 소모' },
          { label: '설명', value: desc }
        ]
      } else if (cat === 'mana') {
        // 마나 물약 — 직업 선택 후 사용(usesMana) · 퀵슬롯 2(MP) · 최대 마나에서 정지 · 가득 차면 미소모
        out.rows = [
          { label: '사용', value: '우클릭(주손) · 퀵슬롯 [2] MP' },
          { label: '조건', value: 'RRPG 전용 · 직업 선택 후 · 가득 차면 미사용' },
          { label: '회복', value: '마나 +' + numText(val) + ' · 최대 마나에서 멈춤 · 1개 소모' },
          { label: '설명', value: desc }
        ]
      } else if (cat === 'tonic') {
        // 전투 비약 — 60초(TONIC_DURATION_MS) 지속 · 우클릭만(퀵슬롯 없음) · RRPG 차원 이탈 시 즉시 해제
        var sec = 60
        try { if (P && Number(P.TONIC_DURATION_MS) > 0) sec = Math.round(Number(P.TONIC_DURATION_MS) / 1000) } catch (eTd) {}
        out.rows = [
          { label: '사용', value: '우클릭(주손) · 퀵슬롯 없음' },
          { label: '지속', value: numText(sec) + '초 · RRPG 차원을 벗어나면 즉시 해제' },
          { label: '조건', value: 'RRPG 차원 전용 · 1개 소모' },
          { label: '설명', value: desc }
        ]
      }
      return out
    }
    var t = TICKET_CARDS[String(e.id || '')]
    if (!t) return out
    out.accent = String(t.accent || 'ticket')
    out.headline = String(t.headline || '')
    out.subline = String(t.subline || '')
    out.rows = t.rows || []
    out.short = String(t.short || t.headline || '')
    out.hint = String(t.hint || '')
    return out
  }

  // ── 금액 표기 ────────────────────────────────────────────────────
  function format(n) {
    var W = (typeof global !== 'undefined' && global) ? global.RaksWallet : null
    if (W && typeof W.format === 'function') { try { return String(W.format(n)) } catch (e) {} }
    var v = Math.floor(Number(n) || 0)
    var s = String(v)
    var out = ''
    var cnt = 0
    for (var i = s.length - 1; i >= 0; i--) {
      out = s.charAt(i) + out
      cnt++
      if (cnt % 3 === 0 && i > 0) out = ',' + out
    }
    return out
  }
  function won(n) { return format(n) + '원' }
  function isAdventureDim(dim) {
    var d = String(dim || '')
    for (var i = 0; i < DIMS.length; i++) if (d === DIMS[i]) return true
    return d.indexOf(DIMS[0]) >= 0 || d.indexOf(DIMS[1]) >= 0
  }

  var srv = {}   // RpgShop_Server_v1.js 가 채운다
  var cli = {}   // RpgShop_Client_v1.js 가 채운다

  return {
    VERSION: VERSION,
    DIM: DIM,
    DIMS: DIMS,
    SHOP_KEY: SHOP_KEY,
    CH: CH,
    MAX_QTY: MAX_QTY,
    QTY_STEPS: QTY_STEPS,
    SHOPS: SHOPS,
    TABS: TABS,
    JOB_SUBS: JOB_SUBS,
    PART_FILTERS: PART_FILTERS,
    GENERAL_SUBS: GENERAL_SUBS,
    JOB_ORDER: JOB_ORDER,
    JOB_LABEL: JOB_LABEL,
    SLOT_LABELS: SLOT_LABELS,
    RARITY_LABEL: RARITY_LABEL,
    RARITY_STARS: RARITY_STARS,
    WEAPON_PRICE_BY_LEVEL: WEAPON_PRICE_BY_LEVEL,
    ARMOR_PRICE_BY_DEF: ARMOR_PRICE_BY_DEF,
    ARMOR_PRICE_LV1_BY_DEF: ARMOR_PRICE_LV1_BY_DEF,
    ARMOR_PRICE_LV10_BY_DEF: ARMOR_PRICE_LV10_BY_DEF,
    ARMOR_PRICE_LV15_BY_DEF: ARMOR_PRICE_LV15_BY_DEF,
    ARMOR_PRICE_LV20_BY_DEF: ARMOR_PRICE_LV20_BY_DEF,
    ARMOR_PRICE_LV25_BY_DEF: ARMOR_PRICE_LV25_BY_DEF,
    ARMOR_PRICE_LV30_BY_DEF: ARMOR_PRICE_LV30_BY_DEF,
    ARMOR_LEGACY_DEF: ARMOR_LEGACY_DEF,
    legacyArmorDef: legacyArmorDef,
    POTION_PRICE: POTION_PRICE,
    TICKET_PRICE: TICKET_PRICE,
    CATALOG: CATALOG,
    shopOf: shopOf,
    catalogOf: catalogOf,
    findItem: findItem,
    filterEntries: filterEntries,
    jobWeaponsOf: jobWeaponsOf,
    weaponRowsOf: weaponRowsOf,
    WEAPON_ROW_MAX: WEAPON_ROW_MAX,
    commonArmors: commonArmors,
    jobTierArmors: jobTierArmors,
    jobRows: jobRows,
    generalEntries: generalEntries,
    generalSections: generalSections,
    entriesFor: entriesFor,
    tabCount: tabCount,
    tabCounts: tabCounts,
    summary: summary,
    reqLevelOf: reqLevelOf,
    atkInfo: atkInfo,
    speedOf: speedOf,
    numText: numText,
    statText: statText,
    detail: detail,
    generalEffectCard: generalEffectCard,
    format: format,
    won: won,
    isAdventureDim: isAdventureDim,
    srv: srv,
    cli: cli
  }
})()
