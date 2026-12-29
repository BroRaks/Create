// kubejs/server_scripts/HybridAquaticTradeBlock_Server_v1.js
// 🚫 Hybrid Aquatic(hybrid_aquatic 1.7.5) 거래 차단 — 떠돌이 상인 + 주민이 hybrid_aquatic:* / hapi:* 아이템을 팔거나 사는 거래를 거래 목록에서 뺀다
//
// ── 왜 필요한가 ─────────────────────────────────────────────────
//   형락님 지시(2026-12-26): "Hybrid Aquatic 이거 넣고 자연스폰 막고 아이템드롭도막고 모델링만 가져와서 쓰자"
//   · hybrid_aquatic 1.7.5 는 NeoForge 에서도 모드 config 를 무시하고 거래를 추가한다.
//       ① 떠돌이 상인 희귀 거래에 상어 인형(plushie) 블록 8종
//       ② 어부(FISHERMAN) 주민에게 hybrid_aquatic 거래 16종(HACustomTrades)
//     (enable_wandering_trader_trades · enable_villager_trades 는 Fabric 경로에서만 검사된다 → pack/config/hybrid_aquatic.json false 만으로는 못 막는다)
//   · 1.5.60~1.5.62: 주민 거래 등록 이벤트의 거래 맵(fastutil)을 KubeJS Rhino 샌드박스에서 읽으려다
//     점(.) 접근 ClassCastException · 리플렉션 access denied 로 서버 부팅이 중단됐다.
//     → 부팅을 살리려고 1.5.62 에서는 주민 쪽 핸들러를 빼고 떠돌이 상인 거래만 막았다.
//   · 1.5.62 이후(2026-12-28): 거래 등록 이벤트·fastutil 맵·리플렉션을 전혀 쓰지 않는다.
//     대신 주민 개체의 실제 상인 제안 목록(getOffers() → MerchantOffers extends java.util.ArrayList)에서
//     hybrid_aquatic:* / hapi:* 아이템이 결과·재료에 든 거래만 지운다. (KubeJS 공개 메서드 호출만 사용)
//
// ── 무엇을 지우나 ───────────────────────────────────────────────
//   · 떠돌이 상인 — WandererTradesEvent(LOWEST): 각 ItemListing.getOffer(null, RandomSource) 의 결과 아이템이
//     hybrid_aquatic:* / hapi:* 인 항목만 목록에서 뺀다. getOffer 가 null 이거나 예외인 항목은 그대로 둔다(fail-open).
//   · 주민 — MerchantOffer 의 결과(getResult) · 재료 1(getCostA) · 재료 2(getCostB) 중 하나라도 hybrid_aquatic:* / hapi:* 이면 뺀다.
//     hybrid_aquatic 1.7.5 어부 거래 16종(모드 jar HACustomTrades 바이트코드 확인):
//       1레벨 판매 11종 · 1 에메랄드 → 게 집게발 9종(coconut/dungeness/flower/fiddler/ghost/lightfoot/yeti/vampire/spider)
//                                         · raw_fish_meat 4개 · raw_fish_steak 2개
//       2레벨 판매 3종  · 3 에메랄드 → barbed_hook · glowing_hook · magnetic_hook
//       3레벨 구매 2종  · pearl 1개 → 에메랄드 2 · black_pearl 1개 → 에메랄드 5   (재료 쪽이 hybrid_aquatic)
//     → 바닐라 어부 거래(대구·조리된 대구·깃털·문어 먹물 등)와 다른 모드 거래는 그대로.
//
// ── 언제 지우나 (1.21.1 Villager 바이트코드 확인) ────────────────
//   · 주민 거래 목록이 새로 만들어지는 때는 두 곳뿐이다.
//       ① getOffers() 첫 호출 → updateTrades()  (처음 거래 창을 열 때)
//       ② 레벨업 → increaseMerchantCareer() → updateTrades()  (거래 중이 아닐 때만 진행)
//     재충전(restock)은 사용 횟수·가격만 되돌리고 새 거래를 만들지 않는다.
//   · 거래 창은 PlayerInteractEvent.EntityInteract(= ItemEvents.entityInteracted) 뒤에 열리고, 창으로 보내는 목록이 주민의 getOffers() 다.
//       ① ItemEvents.entityInteracted — 플레이어가 주민(minecraft:villager)을 우클릭할 때 창이 열리기 전에 정리.
//          (처음 여는 주민 · 예전에 하이브리드 거래가 섞인 주민 · 레벨업 뒤 다시 연 주민 모두 이 시점에 정리)
//       ② EntityEvents.spawned — 주민이 월드에 들어올 때(스폰 · 청크 로드) 한 번 더 정리.
//
// ── Rhino 규칙 ─────────────────────────────────────────────────
//   · var 만 · 화살표 함수/템플릿 문자열/let/const 금지 · 리플렉션 API·fastutil 맵·주민 거래 등록 이벤트 이름 금지.
//
// ── 로그 ────────────────────────────────────────────────────────
//   logs/kubejs/server.log → [HybridAquaticTrade] 로 시작하는 줄
(function () {
  'use strict'
  var TAG = '[HybridAquaticTrade]'
  var BLOCK_NS = 'hybrid_aquatic:'
  var API_NS = 'hapi:'
  var EV_WANDERER = 'net.neoforged.neoforge.event.village.WandererTradesEvent'
  var VILLAGER_TYPE = 'minecraft:villager'
  var STATS = { removed: 0, villagers: 0, errors: 0 }

  var RandomSource = null
  try {
    RandomSource = Java.loadClass('net.minecraft.util.RandomSource')
  } catch (eLoad) {
    RandomSource = null
  }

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
    if (low.indexOf(BLOCK_NS) === 0 || low.indexOf(API_NS) === 0) return true
    if (hasNsToken(low, 'hybrid_aquatic:')) return true
    return hasNsToken(low, 'hapi:')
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

  // 떠돌이 상인 ItemListing 하나가 하이브리드 아이템을 파는지 — getOffer 로 결과 아이템만 확인한다
  function isBlockedListing(listing) {
    if (!listing) return false
    if (!RandomSource) return false
    try {
      var rnd = RandomSource.create()
      var offer = listing.getOffer(null, rnd)
      if (!offer) return false
      var result = null
      try { result = offer.getResult() } catch (eR) { result = null }
      return isBlockedStack(result)
    } catch (eGet) {
      return false
    }
  }

  function filterListingList(list) {
    if (!list) return 0
    var removed = 0
    var n = 0
    try { n = list.size() } catch (eS) { return 0 }
    for (var i = n - 1; i >= 0; i--) {
      var l = null
      try { l = list.get(i) } catch (eG) { l = null }
      if (!isBlockedListing(l)) continue
      var ok = false
      try { list.remove(i); ok = true } catch (eRm) { ok = false }
      if (ok) { removed++; STATS.removed++ }
    }
    return removed
  }

  // 주민 MerchantOffer 하나 — 결과·재료 1·재료 2 중 하나라도 hybrid_aquatic:* / hapi:* 이면 차단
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

  // MerchantOffers extends ArrayList — 뒤에서부터 하이브리드 오퍼만 remove(index)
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
        try { console.error(TAG + ' 주민 거래 오퍼를 지우지 못했습니다.') } catch (eLog) {}
      }
    }
    return removed
  }

  function filterVillager(villager) {
    if (!villager) return 0
    if (entityIdOf(villager) !== VILLAGER_TYPE) return 0
    var offers = null
    // 클라이언트 등 getOffers() 가 예외를 내는 자리에서는 조용히 넘어간다 (서버 스크립트는 서버 쪽에서만 돈다)
    try { offers = villager.getOffers() } catch (eO) { offers = null }
    if (!offers) return 0
    STATS.villagers++
    return filterOffers(offers)
  }

  // ── 떠돌이 상인 거래 — LOWEST 우선순위(모드 리스너(NORMAL)가 거래를 추가한 뒤 실행) ──
  try {
    NativeEvents.onEvent('LOWEST', EV_WANDERER, function (event) {
      try {
        var removed = 0
        try { removed += filterListingList(event.getGenericTrades()) } catch (eG) { console.error(TAG + ' generic: ' + eG) }
        try { removed += filterListingList(event.getRareTrades()) } catch (eR) { console.error(TAG + ' rare: ' + eR) }
        if (removed > 0) console.info(TAG + ' 떠돌이 상인 거래에서 hybrid_aquatic 거래 ' + removed + '개 제거')
      } catch (e2) {
        STATS.errors++
        console.error(TAG + ' 떠돌이 상인 거래 처리 실패: ' + e2)
      }
    })
  } catch (eRegW) {
    console.error(TAG + ' 떠돌이 상인 거래 이벤트 등록 실패: ' + eRegW)
  }

  // ── 주민 거래: 거래 창이 열리기 전 (PlayerInteractEvent.EntityInteract) ──
  try {
    ItemEvents.entityInteracted(function (event) {
      try {
        if (!event) return
        var target = null
        try { target = event.target } catch (e0) { target = null }
        if (target == null) { try { target = event.getTarget() } catch (e1) { target = null } }
        if (target == null) return
        if (entityIdOf(target) !== VILLAGER_TYPE) return
        var removed = filterVillager(target)
        if (removed > 0) console.info(TAG + ' 주민 거래에서 hybrid_aquatic 거래 ' + removed + '개 제거 (거래 창 열기 전)')
      } catch (e2) {
        STATS.errors++
        console.error(TAG + ' 주민 거래(우클릭) 처리 실패: ' + e2)
      }
    })
  } catch (eRegI) {
    console.error(TAG + ' ItemEvents.entityInteracted 등록 실패: ' + eRegI)
  }

  // ── 주민 거래: 주민이 월드에 들어올 때 (스폰 · 청크 로드) ──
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
        if (entityIdOf(ent) !== VILLAGER_TYPE) return
        var removed = filterVillager(ent)
        if (removed > 0) console.info(TAG + ' 주민 거래에서 hybrid_aquatic 거래 ' + removed + '개 제거 (스폰/로드)')
      } catch (e2) {
        STATS.errors++
        console.error(TAG + ' 주민 거래(스폰/로드) 처리 실패: ' + e2)
      }
    })
  } catch (eRegS) {
    console.error(TAG + ' EntityEvents.spawned 등록 실패: ' + eRegS)
  }

  console.info(TAG + ' 로드 완료 — 떠돌이 상인·주민 거래에서 hybrid_aquatic:* / hapi:* 아이템 거래 제거')
})()
