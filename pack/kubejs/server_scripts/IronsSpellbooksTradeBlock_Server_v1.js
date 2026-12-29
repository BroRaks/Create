// kubejs/server_scripts/IronsSpellbooksTradeBlock_Server_v1.js
// 🚫 Iron's Spells 'n Spellbooks(irons_spellbooks 1.21.1-3.16.5) 떠돌이 상인 거래 차단 — 거래 목록에서 irons_spellbooks:* 아이템이 결과·재료에 든 거래를 뺀다
//
// ── 왜 필요한가 ─────────────────────────────────────────────────
//   형락님 지시(2026-12-28): "Iron's Spells 'n Spellbooks 넣고 Mowzie's Mobs 넣고 / 생활월드에 영향없이 다막아"
//   · Iron's Spells 3.16.5 의 AdditionalWanderingTrades 는 떠돌이 상인 거래 등록 이벤트(LOWEST)로 떠돌이 상인 거래를 추가한다:
//       일반 거래 — RandomScrollTrade x3(무작위 주문서) · InkBuyTrade x5(잉크 구매 → 에메랄드) · InkSellTrade x5(잉크 판매) ·
//                   RandomCurioTrade(반지·부적 등 큐리오) · PotionSellTrade/Exilir* (포션·엘릭서)
//       희귀 거래 — SimpleTrade(에메랄드+에코 셰드 → lost_knowledge_fragment · 에메랄드 → hither_thither_wand) ·
//                   RandomCurioTrade x3 · ScrollPouchTrade x2(주문서 주머니)
//   · 모드 config `additionalWanderingTraderTrades` 가 true(기본)면 이 거래들이 붙는다 — 그래서
//       pack/config/irons_spellbooks-server.toml [Misc] additionalWanderingTraderTrades = false 로 거래 추가 자체를 꺼 두었고,
//       이 스크립트가 같은 내용을 **거래 목록(MerchantOffers) 단위로 한 번 더** 막는다(설정이 무시되거나 빠져도 동작).
//   · 1.5.60~1.5.62 Hybrid Aquatic 사고 이후 규칙: 주민 거래 등록 이벤트 · 리플렉션 API · fastutil 맵을 전혀 쓰지 않는다.
//     거래 등록 이벤트(떠돌이 상인 거래 이벤트 포함)도 구독하지 않는다 — KubeJS 공개 메서드(getOffers() → MerchantOffers = java.util.ArrayList)만 쓴다.
//   · Iron's 는 **주민(마을 주민) 거래는 추가하지 않는다**(떠돌이 상인 거래 등록 이벤트만 구독 — jar 바이트코드 전수 확인).
//     마법사 몹(cryomancer · pyromancer · apothecarist · priest)의 자체 상점은 Mob 이라 생활 월드에 못 들어온다(IronsSpellbooksLifeBlock).
//   · Mowzie's Mobs 는 떠돌이 상인·주민 거래를 추가하지 않는다 — Sculptor/Umvuthi 의 거래는 전용 GUI(ContainerSculptorTrade 등)다.
//
// ── 무엇을 지우나 ───────────────────────────────────────────────
//   · 떠돌이 상인(minecraft:wandering_trader) 의 MerchantOffer 중 결과(getResult) · 재료 1(getCostA) · 재료 2(getCostB)
//     어느 하나라도 irons_spellbooks:* 아이템이면 목록에서 뺀다.
//     → 스크롤(irons_spellbooks:scroll) · 잉크 5종 · 큐리오 16종(반지·부적·목걸이) · scroll_pouch ·
//       lost_knowledge_fragment · hither_thither_wand · 엘릭서·포션(irons_spellbooks:* 아이템) 거래가 지워진다.
//     → 바닐라 떠돌이 상인 거래(대나무·사탕수수·선인장·모래·꽃·엘더·마인카트·양탄자·눈사람 등)는 그대로.
//   · 주의: PotionSellTrade 가 만드는 바닐라 `minecraft:potion` 결과(모드 포션이 든 포션)는 아이템 ID 가 minecraft 라
//     이 필터에 안 걸린다 → config additionalWanderingTraderTrades=false 로 거래 자체가 추가되지 않는 쪽이 1차 방어다.
//   · 언제 지우나 (1.5.62 HybridAquaticTradeBlock 과 같은 시점):
//       ① ItemEvents.entityInteracted — 플레이어가 떠돌이 상인을 우클릭할 때 거래 창이 열리기 전에 정리.
//       ② EntityEvents.spawned — 떠돌이 상인이 월드에 들어올 때(스폰 · 청크 로드) 한 번 더 정리.
//       · getOffers() 첫 호출 → updateTrades() 로 목록이 만들어지고, 거래 창에 보내는 목록이 그 getOffers() 다.
//
// ── Rhino 규칙 ─────────────────────────────────────────────────
//   · var 만 · 화살표 함수/템플릿 문자열/let/const 금지 · 리플렉션 API·fastutil 맵·주민 거래 등록 이벤트 이름 금지.
//
// ── 로그 ────────────────────────────────────────────────────────
//   logs/kubejs/server.log → [IronsSpellbooksTrade] 로 시작하는 줄
(function () {
  'use strict'
  var TAG = '[IronsSpellbooksTrade]'
  var BLOCK_NS = 'irons_spellbooks:'
  var TRADER_TYPE = 'minecraft:wandering_trader'
  var STATS = { removed: 0, traders: 0, errors: 0 }

  function stackIdOf(st) {
    if (!st) return ''
    try { if (typeof st.isEmpty === 'function' && st.isEmpty()) return '' } catch (e0) {}
    try { var a = st.id; if (a) return String(a) } catch (e1) {}
    try { var b = st.getId(); if (b) return String(b) } catch (e2) {}
    try { return String(st.getItem()) } catch (e3) {}
    return ''
  }

  function isBlockedStack(st) {
    var id = stackIdOf(st)
    if (!id) return false
    var low = id.toLowerCase()
    if (low.indexOf(BLOCK_NS) === 0) return true
    return hasNsToken(low, 'irons_spellbooks:')
  }
  // ── 성능: 엔티티 타입 문자열 'ns:path' 파싱 — 정규식 제거 · 결과 캐시 ──
  //   2026-12-29 서버 60초 워치독 수정: falling_block 대량 스폰 때 EntityEvents.spawned 마다
  //   Rhino 정규식(match)이 돌면서 틱이 멈췄다. 문자열 인덱스 스캔 + 캐시로 대체한다.
  var TYPE_ID_CACHE = {}
  function parseTypeLower(raw) {
    if (!raw) return ''
    var key = String(raw)
    var hit = TYPE_ID_CACHE[key]
    if (hit !== undefined) return hit
    var s = key
    var n = s.length
    var out = ''
    var colon = s.indexOf(':')
    while (colon >= 0) {
      var ls = colon
      while (ls > 0) {
        var lc = s.charCodeAt(ls - 1)
        if ((lc >= 97 && lc <= 122) || (lc >= 65 && lc <= 90) || (lc >= 48 && lc <= 57) || lc === 95 || lc === 46 || lc === 45) ls--
        else break
      }
      var re = colon + 1
      while (re < n) {
        var rc = s.charCodeAt(re)
        if ((rc >= 97 && rc <= 122) || (rc >= 65 && rc <= 90) || (rc >= 48 && rc <= 57) || rc === 95 || rc === 47 || rc === 46 || rc === 45) re++
        else break
      }
      if (ls < colon && re > colon + 1) {
        out = (s.substring(ls, colon) + ':' + s.substring(colon + 1, re)).toLowerCase()
        break
      }
      colon = s.indexOf(':', colon + 1)
    }
    if (n <= 96) TYPE_ID_CACHE[key] = out
    return out
  }
  function hasNsToken(low, ns) {
    var i = low.indexOf(ns)
    while (i >= 0) {
      if (i === 0) return true
      var c = low.charCodeAt(i - 1)
      if (!((c >= 97 && c <= 122) || (c >= 48 && c <= 57) || c === 95 || c === 46 || c === 58 || c === 47)) return true
      i = low.indexOf(ns, i + 1)
    }
    return false
  }

  function entityIdOf(ent) {
    if (!ent) return ''
    var raw = ''
    try { var t = ent.type; if (t != null) raw = String(t) } catch (e1) {}
    if (!raw || raw === 'undefined' || raw === 'null') { try { var t2 = ent.getType(); if (t2 != null) raw = String(t2) } catch (e2) {} }
    if (!raw || raw === 'undefined' || raw === 'null') return ''
    // 정규식 제거 — parseTypeLower 캐시 사용
    return parseTypeLower(raw)
  }

  // MerchantOffer 하나 — 결과·재료 1·재료 2 중 하나라도 irons_spellbooks:* 이면 차단
  function isBlockedOffer(offer) {
    if (!offer) return false
    var result = null
    try { result = offer.getResult() } catch (eR) { result = null }
    if (isBlockedStack(result)) return true
    var costA = null
    try { costA = offer.getCostA() } catch (eA) { costA = null }
    if (isBlockedStack(costA)) return true
    var costB = null
    try { costB = offer.getCostB() } catch (eB) { costB = null }
    if (isBlockedStack(costB)) return true
    return false
  }

  // MerchantOffers extends ArrayList — 뒤에서부터 Iron's 오퍼만 remove(index)
  function filterOffers(offers) {
    if (!offers) return 0
    var removed = 0
    var n = 0
    try { n = offers.size() } catch (eS) { return 0 }
    for (var i = n - 1; i >= 0; i--) {
      var offer = null
      try { offer = offers.get(i) } catch (eG) { offer = null }
      if (!isBlockedOffer(offer)) continue
      var ok = false
      try { offers.remove(i); ok = true } catch (eRm) { ok = false }
      if (ok) {
        removed++
        STATS.removed++
      } else {
        STATS.errors++
        try { console.error(TAG + ' 떠돌이 상인 거래 오퍼를 지우지 못했습니다.') } catch (eLog) {}
      }
    }
    return removed
  }

  function filterTrader(trader) {
    if (!trader) return 0
    if (entityIdOf(trader) !== TRADER_TYPE) return 0
    var offers = null
    // 클라이언트 등 getOffers() 가 예외를 내는 자리에서는 조용히 넘어간다 (서버 스크립트는 서버 쪽에서만 돈다)
    try { offers = trader.getOffers() } catch (eO) { offers = null }
    if (!offers) return 0
    STATS.traders++
    return filterOffers(offers)
  }

  // ── 떠돌이 상인 거래: 거래 창이 열리기 전 (PlayerInteractEvent.EntityInteract) ──
  try {
    ItemEvents.entityInteracted(function (event) {
      try {
        if (!event) return
        var target = null
        try { target = event.target } catch (e0) { target = null }
        if (target == null) { try { target = event.getTarget() } catch (e1) { target = null } }
        if (target == null) return
        if (entityIdOf(target) !== TRADER_TYPE) return
        var removed = filterTrader(target)
        if (removed > 0) console.info(TAG + ' 떠돌이 상인 거래에서 Iron\'s Spells 거래 ' + removed + '개 제거 (거래 창 열기 전)')
      } catch (e2) {
        STATS.errors++
        console.error(TAG + ' 떠돌이 상인 거래(우클릭) 처리 실패: ' + e2)
      }
    })
  } catch (eRegI) {
    console.error(TAG + ' ItemEvents.entityInteracted 등록 실패: ' + eRegI)
  }

  // ── 떠돌이 상인 거래: 상인이 월드에 들어올 때 (스폰 · 청크 로드) ──
  try {
    EntityEvents.spawned(function (event) {
      try {
        if (!event) return
        var ent = null
        try { ent = event.entity } catch (e0) { ent = null }
        if (ent == null) { try { ent = event.getEntity() } catch (e1) { ent = null } }
        if (ent == null) return
        // 초고속 가드: 거래(offers)를 가진 개체(주민·떠돌이 상인)가 아니면 문자열 변환·파싱 없이 즉시 종료
        try { if (typeof ent.getOffers !== 'function') return } catch (eFast) { return }
        if (entityIdOf(ent) !== TRADER_TYPE) return
        var removed = filterTrader(ent)
        if (removed > 0) console.info(TAG + ' 떠돌이 상인 거래에서 Iron\'s Spells 거래 ' + removed + '개 제거 (스폰/로드)')
      } catch (e2) {
        STATS.errors++
        console.error(TAG + ' 떠돌이 상인 거래(스폰/로드) 처리 실패: ' + e2)
      }
    })
  } catch (eRegS) {
    console.error(TAG + ' EntityEvents.spawned 등록 실패: ' + eRegS)
  }

  console.info(TAG + ' 로드 완료 — 떠돌이 상인 거래에서 irons_spellbooks:* 아이템 거래 제거 (config additionalWanderingTraderTrades=false 와 이중 방어)')
})()
