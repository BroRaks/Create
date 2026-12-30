// kubejs/startup_scripts/RpgShop_Shared_v1.js
// 🏪 RRPG 전용 상인 상점 (무기 · 갑옷 · 잡화) — 공용 정의 (v1 · 2026-12-24)
//   필요: server_scripts/RpgShop_Server_v1.js · client_scripts/RpgShop_Client_v1.js
//
// ── 무엇을 하나 ────────────────────────────────────────────────────
//   모험가 마을 상인 NPC 3명(무기상인 · 갑옷상인 · 잡화상인)이 여는 **RRPG 전용 상점**.
//   생활 월드 상점(Shop_Server_v12 · Shop_Client_v21 · Shop_Shared_v2)과는 완전히 분리되어 있고,
//   '원' 지갑(global.RaksWallet)만 그대로 공유한다.
//
//   · 무기상인(weapon)  : RRPG 직업 전용 무기만 — 직업 탭(전체/전사/도적/궁수/법사) · 필요 레벨 오름차순
//                         직업 기본 무기 4종 + 도적 Lv.10 3D 무기 1종(초승달 쌍단검) = 5종
//                         ※ 2026-12-24 구형 2D 무기 완전 삭제: RpgCustomWeapons 49종 · 옛 도사 부적검 ·
//                           균사왕의 도끼창 판매 항목 제거. 남는 커스텀 무기는 3D 무기 5종(초보자의 나무검은 지급 전용).
//                         ※ 2026-12-25 형락님 지시 "무기 상점에 철퇴 석궁 마크기본활 삼지창은 다지워":
//                           바닐라 직업 무기 4종(minecraft:mace 철퇴 · minecraft:trident 삼지창 ·
//                           minecraft:bow 마크 기본 활 · minecraft:crossbow 석궁) 판매 항목 삭제.
//                           (RpgWeapon 직업 전용 무기표·전투 수치에는 그대로 남아 있다 — 상점에서만 뺐다)
//   · 갑옷상인(armor)   : RRPG 방어구 68종 — Lv.1 공용 4 + 직업별 Lv.5·10·15·20 각 16(2026-12-30 5단계) — 직업 탭 + 부위 필터(투구/갑옷/바지/신발)
//   · 잡화상인(general) : RRPG 포션 8종 + 초기화권 4종 — 기존 가격 그대로 (수량 1/5/10 구매)
//
//   생활 건축·농사·음식 잡템은 0개다.
//
// ── 가격표 (원 · 임시 가격) ─────────────────────────────────────────
//   무기: 필요 레벨 기준  Lv.1 10,000 · Lv.5 45,000 · Lv.10 150,000 · Lv.12 220,000 · Lv.15 500,000
//   갑옷: 부위 방어력 기준  1 → 18,000 · 2 → 30,000 · 3 → 48,000 (Lv.5 기본 세트)
//         Lv.1 공용: 1 → 6,000
//         Lv.10: 1 → 55,000 · 2 → 85,000 · 3 → 120,000 · 4 → 170,000
//         Lv.15: 1 → 90,000 · 2 → 130,000 · 3 → 180,000 · 4 → 240,000
//         Lv.20 세트: 2 → 120,000 · 3 → 180,000 · 4 → 240,000 · 5 → 320,000
//   포션: 기존 상점 가격 그대로  120 / 320 / 800 / 650
//   초기화권: 기존 가격 그대로  120,000 / 50,000 / 50,000 / 80,000
//   ※ 가격을 바꾸려면 아래 WEAPON_PRICE_BY_LEVEL · ARMOR_PRICE_BY_DEF · POTION_PRICE · TICKET_PRICE 숫자만 고친다.
//
// ── 채널 ───────────────────────────────────────────────────────────
//   서버 → 클라  rpgshop:open  { shop, balance, msg }   상점 열기 / 새로 열기
//   서버 → 클라  rpgshop:sync  { shop, balance, msg, ok }  구매 결과 · 잔액 갱신
//   클라 → 서버  rpgshop:buy   { id, qty }              구매 요청 (서버가 거리·차원·지갑·수량 검증)
//
//   ※ startup 파일이라 바꾸면 게임을 "재시작"해야 적용됩니다.
//   Rhino 규칙: var 만 · 화살표 함수/템플릿 금지.
global.RpgShop = (function () {
  var VERSION = 1
  var DIM = 'kubejs:rrpg'
  var CH = { OPEN: 'rpgshop:open', SYNC: 'rpgshop:sync', BUY: 'rpgshop:buy' }
  var RANGE = 12.0        // NPC 주변 12칸 안에서만 거래
  var MAX_QTY = 10        // 잡화 최대 구매 수량 (포션·초기화권 최대 스택 16)
  var QTY_STEPS = [1, 5, 10]

  var JOB_ORDER = ['warrior', 'rogue', 'archer', 'mage']
  var JOB_LABEL = { warrior: '전사', rogue: '도적', archer: '궁수', mage: '법사' }
  var SLOT_LABELS = ['투구', '갑옷', '바지', '신발']
  var RARITY_LABEL = { common: '일반', uncommon: '고급', rare: '희귀', epic: '전설' }
  var RARITY_STARS = { common: '★★★', uncommon: '★★★★', rare: '★★★★★', epic: '★★★★★' }
  var RARITY_LEVEL = { common: 1, uncommon: 5, rare: 10, epic: 15 }
  var POTION_BADGE = { heal: '체력', mana: '마나', tonic: '비약' }

  // ── 상점 3종 ─────────────────────────────────────────────────────
  var JOB_TABS = [
    { id: 'all', label: '전체' }, { id: 'warrior', label: '전사' }, { id: 'rogue', label: '도적' },
    { id: 'archer', label: '궁수' }, { id: 'mage', label: '법사' }
  ]
  var PART_TABS = [
    { id: 'all', label: '전체' }, { id: '1', label: '투구' }, { id: '2', label: '갑옷' },
    { id: '3', label: '바지' }, { id: '4', label: '신발' }
  ]
  var GENERAL_TABS = [
    { id: 'all', label: '전체' }, { id: 'potion', label: '포션' }, { id: 'ticket', label: '초기화권' }
  ]
  // 2026-12-25: 헤더 우측 문구(sub)에서 'RRPG 전용 · ' 접두를 뺐다 (형락님 지시 — 상점 화면에 표시하지 않는다)
  var SHOPS = [
    { key: 'weapon', npcRole: 'weapon', title: '무기 상인', sub: '직업 무기', icon: 'kubejs:warrior_sword',
      tabs: JOB_TABS, filters: [], hasQty: false },
    { key: 'armor', npcRole: 'armor', title: '갑옷 상인', sub: '직업 방어구', icon: 'kubejs:warrior_chestplate',
      tabs: JOB_TABS, filters: PART_TABS, hasQty: false },
    { key: 'general', npcRole: 'general', title: '잡화 상인', sub: '포션 · 초기화권', icon: 'kubejs:potion_hp_minor',
      tabs: GENERAL_TABS, filters: [], hasQty: true }
  ]

  // ── 가격표 (임시 가격 · 원) ───────────────────────────────────────
  var WEAPON_PRICE_BY_LEVEL = { '1': 10000, '5': 45000, '10': 150000, '12': 220000, '15': 500000 }
  // 아이템별 별도 가격 예외 표 — 2026-12-24 구형 2D 무기 삭제로 현재 비어 있다(필요 레벨 기준 가격을 쓴다).
  var WEAPON_PRICE = {
  }
  // 갑옷 가격 — 부위 방어력 기준 임시 가격표(티어별). 테이블 숫자만 고치면 가격이 바뀐다.
  var ARMOR_PRICE_BY_DEF = { '1': 18000, '2': 30000, '3': 48000 }                              // Lv.5 기본 세트
  var ARMOR_PRICE_LV1_BY_DEF = { '1': 6000 }                                                    // Lv.1 공용 「초보 모험가」(2026-12-30)
  var ARMOR_PRICE_LV10_BY_DEF = { '1': 55000, '2': 85000, '3': 120000, '4': 170000 }           // Lv.10 직업 세트(2026-12-30)
  var ARMOR_PRICE_LV15_BY_DEF = { '1': 90000, '2': 130000, '3': 180000, '4': 240000 }          // Lv.15 직업 세트(2026-12-30)
  // Lv.20 직업 방어구(2026-12-25) — 부위 방어력 기준 임시 가격. 기본 세트보다 높은 가격대(4부위 합계 52~80만원).
  var ARMOR_PRICE_LV20_BY_DEF = { '2': 120000, '3': 180000, '4': 240000, '5': 320000 }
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

  function jobRank(j) {
    for (var i = 0; i < JOB_ORDER.length; i++) if (JOB_ORDER[i] === j) return i
    return 9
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
    var i, job, id, lv, price
    // 1) 직업 기본 무기 (RpgJob) — 2026-12-24 4직업 3D 기본 무기 4종(값은 기존 그대로 둔다)
    if (J && J.JOBS) {
      for (i = 0; i < J.JOBS.length; i++) {
        job = J.JOBS[i]
        id = String(job.gear[0] || '')
        if (!id) continue
        var kind0 = 'sword'
        if (job.id === 'rogue') kind0 = 'dagger'
        else if (job.id === 'archer') kind0 = 'bow'
        else if (job.id === 'mage') kind0 = 'staff'
        addWeapon({
          shop: 'weapon', id: id, name: String(job.gearNames[0] || id), job: job.id, jobLabel: JOB_LABEL[job.id] || job.id,
          rarity: 'common', reqLevel: 1, atk: 1, spd: 0, kind: kind0, ranged: (kind0 === 'bow'),
          price: WEAPON_PRICE[id] || WEAPON_PRICE_BY_LEVEL['1'], qtyMax: 1, badge: 'Lv.1',
          flavor: '직업 선택 때 한 번 받는 기본 무기. 잃어버리면 상점에서 다시 살 수 있습니다.'
        })
      }
    }
    // 2) 커스텀 RPG 무기 표 (RpgCustomWeapons) — 2026-12-24 구형 2D 무기 49종 삭제로 현재 비어 있다.
    //    (나중에 새 커스텀 무기가 표에 추가되면 등급을 필요 레벨로 자동 판매한다.)
    if (CW && CW.WEAPONS) {
      for (i = 0; i < CW.WEAPONS.length; i++) {
        var w = CW.WEAPONS[i]
        if (!w || !w.id) continue
        lv = RARITY_LEVEL[w.rarity]
        if (lv === undefined) lv = 1
        price = WEAPON_PRICE[w.id] || WEAPON_PRICE_BY_LEVEL[String(lv)] || 10000
        addWeapon({
          shop: 'weapon', id: String(w.id), name: String(w.name || w.id), job: String(w.job || ''),
          jobLabel: JOB_LABEL[w.job] || String(w.job || ''), rarity: String(w.rarity || 'common'),
          reqLevel: lv, atk: Number(w.atk) || 1, spd: Number(w.spd) || 0, kind: String(w.kind || ''),
          ranged: (String(w.kind || '') === 'bow'), price: price, qtyMax: 1, badge: weaponBadge(lv),
          flavor: flavorOfTip(w.tip)
        })
      }
    }
    // 3) (삭제됨) 균사왕의 도끼창 — 2026-12-24 구형 2D 무기 완전 삭제로 보스 보상·판매 항목 제거.
    // 4) (삭제됨) 바닐라 직업 무기 4종 — 2026-12-25 형락님 지시로 무기 상점 판매 목록에서 뺐다.
    //    minecraft:mace(철퇴) · minecraft:trident(삼지창) · minecraft:bow(마크 기본 활) · minecraft:crossbow(석궁)
    //    필요 레벨 오름차순 → 직업 순 → 이름 순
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

  // ── 갑옷 목록 — 2026-12-30 5단계 68종: Lv.1 공용 4 + Lv.5 기본 16 + Lv.10 16 + Lv.15 16 + Lv.20 16 ──
  var ARMORS = []
  ;(function buildArmors() {
    var J = (typeof global !== 'undefined' && global) ? global.RpgJob : null
    if (!J || !J.JOBS) return
    var i, slot, job, id, def, price, jl, nm, setBonusTxt, flavor, setTotal, armorArr
    // 1) Lv.1 공용 세트 「초보 모험가」 — 전 직업·무직 공용 · job 'common'(전체 탭에만 보인다) · 필요 레벨 Lv.1
    var C1 = J.LV1_COMMON
    if (C1 && C1.gear) {
      var totalC = 0
      for (i = 0; i < 4; i++) totalC += Number(C1.armor[i]) || 0
      for (slot = 1; slot <= 4; slot++) {
        def = Number(C1.armor[slot - 1]) || 1
        ARMORS.push({
          shop: 'armor', id: String(C1.gear[slot - 1] || ''), name: String(C1.gearNames[slot - 1] || ''),
          job: 'common', jobLabel: '공용', slot: String(slot), slotLabel: SLOT_LABELS[slot - 1],
          def: def, setDef: totalC, rarity: 'common',
          price: ARMOR_PRICE_LV1_BY_DEF[String(def)] || 6000, qtyMax: 1,
          badge: 'Lv.1', tier: 'lv1', reqLevel: 1,
          flavor: 'Lv.1 전 직업 공용 갑옷 — RRPG에서 누구나 입을 때 방어력 +' + def + ' (4부위 세트 합계 ' + totalC + '). 직업을 고르기 전 입문 세트입니다.'
        })
      }
    }
    // 2) 직업 세트 — Lv.5(기본) → Lv.10 → Lv.15 → Lv.20 순으로 티어·직업·부위 순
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
          if (tierKey === 'lv5') {
            // 기본 세트는 예전 등급·가격 규칙 그대로(부위 방어력 기준)
            var rarity5 = def >= 3 ? 'rare' : (def >= 2 ? 'uncommon' : 'common')
            price = ARMOR_PRICE_BY_DEF[String(def)] || 18000
            ARMORS.push({
              shop: 'armor', id: id, name: nm, job: String(job.id), jobLabel: jl,
              slot: String(slot), slotLabel: SLOT_LABELS[slot - 1], def: def, setDef: setTotal,
              rarity: rarity5, price: price, qtyMax: 1, badge: tierLabel, tier: tierKey, reqLevel: Number(td.level) || 5,
              flavor: jl + '가 RRPG에서 입을 때만 방어력 +' + def + ' (4부위 세트 합계 ' + setTotal + ').'
            })
            continue
          }
          var rarityT = (tierKey === 'lv20') ? 'epic' : 'rare'
          if (tierKey === 'lv10') price = ARMOR_PRICE_LV10_BY_DEF[String(def)] || 55000
          else if (tierKey === 'lv15') price = ARMOR_PRICE_LV15_BY_DEF[String(def)] || 90000
          else price = ARMOR_PRICE_LV20_BY_DEF[String(def)] || 120000
          flavor = tierLabel + ' ' + jl + ' 전용 갑옷 — RRPG에서 ' + jl + '가 입을 때만 방어력 +' + def +
            ' (4부위 세트 합계 ' + setTotal + (setBonusTxt ? (' · 4부위 세트 보너스: ' + setBonusTxt) : ' · 4부위 풀세트 시 세트 보너스') + ').'
          ARMORS.push({
            shop: 'armor', id: id, name: nm, job: String(job.id), jobLabel: jl,
            slot: String(slot), slotLabel: SLOT_LABELS[slot - 1], def: def, setDef: setTotal,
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

  var CATALOG = { weapon: WEAPONS, armor: ARMORS, general: GENERAL }
  var BY_ID = { weapon: {}, armor: {}, general: {} }
  ;(function indexCatalog() {
    var keys = ['weapon', 'armor', 'general']
    for (var ki = 0; ki < keys.length; ki++) {
      var k = keys[ki]
      var list = CATALOG[k]
      for (var i = 0; i < list.length; i++) BY_ID[k][list[i].id] = list[i]
    }
  })()

  // ── 조회 · 정렬 · 가격 ───────────────────────────────────────────
  function shopOf(key) {
    var k = String(key || '')
    for (var i = 0; i < SHOPS.length; i++) if (SHOPS[i].key === k) return SHOPS[i]
    return null
  }
  function catalogOf(shopKey) { return CATALOG[String(shopKey || '')] || [] }
  function findItem(shopKey, itemId) {
    var m = BY_ID[String(shopKey || '')]
    if (!m) return null
    return m[String(itemId || '')] || null
  }
  // 필터 — tab: 직업(또는 잡화 분류) · part: 갑옷 부위(1~4)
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

  function reqLevelOf(e) {
    try {
      var W = (typeof global !== 'undefined' && global) ? global.RpgWeapon : null
      if (W && typeof W.reqLevelOf === 'function') {
        var n = Number(W.reqLevelOf(e.id))
        if (n > 0) return Math.floor(n)
      }
    } catch (err) {}
    return Number(e.reqLevel) || 1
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

  var srv = {}   // RpgShop_Server_v1.js 가 채운다
  var cli = {}   // RpgShop_Client_v1.js 가 채운다

  return {
    VERSION: VERSION,
    DIM: DIM,
    CH: CH,
    RANGE: RANGE,
    MAX_QTY: MAX_QTY,
    QTY_STEPS: QTY_STEPS,
    SHOPS: SHOPS,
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
    POTION_PRICE: POTION_PRICE,
    TICKET_PRICE: TICKET_PRICE,
    CATALOG: CATALOG,
    shopOf: shopOf,
    catalogOf: catalogOf,
    findItem: findItem,
    filterEntries: filterEntries,
    reqLevelOf: reqLevelOf,
    atkInfo: atkInfo,
    speedOf: speedOf,
    detail: detail,
    format: format,
    won: won,
    srv: srv,
    cli: cli
  }
})()
