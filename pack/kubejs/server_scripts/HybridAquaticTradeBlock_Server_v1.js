// kubejs/server_scripts/HybridAquaticTradeBlock_Server_v1.js
// 🚫 Hybrid Aquatic(hybrid_aquatic 1.7.5) 주민·떠돌이 상인 거래 차단 — hybrid_aquatic:* 아이템을 파는 거래를 거래 목록에서 뺀다
//
// ── 왜 필요한가 ─────────────────────────────────────────────────
//   형락님 지시(2026-12-26): "Hybrid Aquatic 이거 넣고 자연스폰 막고 아이템드롭도막고 모델링만 가져와서 쓰자"
//   · hybrid_aquatic 1.7.5 는 NeoForge 에서도 어부(FISHERMAN) 주민 거래에 하이브리드 아이템 16종을 추가한다
//     (coconut_crab_claw · dungeness_crab_claw · flower_crab_claw · fiddler_crab_claw · ghost_crab_claw · lightfoot_crab_claw ·
//      yeti_crab_claw · vampire_crab_claw · spider_crab_claw · raw_fish_meat · raw_fish_steak · barbed_hook · glowing_hook ·
//      magnetic_hook · pearl · black_pearl)과 떠돌이 상인 희귀 거래에 상어 인형(plushie) 블록 8종을 추가한다.
//   · 모드 config 의 `enable_villager_trades` · `enable_wandering_trader_trades` 는 **Fabric 경로에서만** 검사된다
//     (NeoForge 1.7.5 HACustomTrades.class 는 HAConfigHolder 를 전혀 참조하지 않고 FORGE_BUS 리스너로 무조건 등록).
//     → pack/config/hybrid_aquatic.json 을 false 로 둬도 NeoForge 에서는 거래가 그대로 생긴다.
//   · 그래서 NeoForge 거래 이벤트(VillagerTradesEvent · WandererTradesEvent)에서 하이브리드 아이템을 파는 항목을 직접 뺀다.
//     두 이벤트는 NeoForge#EVENT_BUS 에서 NeoForge 의 VillagerTradingManager 가 발행한다(TagsUpdatedEvent SERVER_DATA_LOAD 때마다).
//   · handler 는 LOWEST 우선순위로 등록해 모드리스너(NORMAL)가 거래를 추가한 뒤에 실행되게 한다.
//
// ── 무엇을 지우나 ───────────────────────────────────────────────
//   · 거래 목록의 각 ItemListing 에 getOffer(null, RandomSource) 를 호출해 결과 아이템(getResult)이 hybrid_aquatic:* 또는
//     hapi:* 인 항목만 목록에서 뺀다. 다른 아이템을 파는 바닐라·타 모드는 그대로.
//   · getOffer 가 null 을 entity 로 받고 실패하는(예외) 목록 항목은 건드리지 않는다(fail-open).
//
// ── 로그 ────────────────────────────────────────────────────────
//   logs/kubejs/server.log → [HybridAquaticTrade] 로 시작하는 줄
(function () {
  'use strict'
  var TAG = '[HybridAquaticTrade]'
  var BLOCK_NS = 'hybrid_aquatic:'
  var API_NS = 'hapi:'
  var EV_VILLAGER = 'net.neoforged.neoforge.event.village.VillagerTradesEvent'
  var EV_WANDERER = 'net.neoforged.neoforge.event.village.WandererTradesEvent'
  var STATS = { removed: 0, errors: 0 }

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
    if (/(^|[^a-z0-9_.:\/])hybrid_aquatic:/.test(low)) return true
    return /(^|[^a-z0-9_.:\/])hapi:/.test(low)
  }

  // 이 거래 항목이 하이브리드 아이템을 파는지 — getOffer 로 결과 아이템만 확인한다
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

  function filterList(list) {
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

  try {
    NativeEvents.onEvent('LOWEST', EV_VILLAGER, function (event) {
      try {
        var trades = null
        try { trades = event.getTrades() } catch (eT) { trades = null }
        if (!trades) return
        var it = null
        try { it = trades.int2ObjectEntrySet().iterator() } catch (eIt) { it = null }
        if (!it) return
        var total = 0
        while (it.hasNext()) {
          var entry = it.next()
          if (!entry) continue
          var list = null
          try { list = entry.getValue() } catch (eV) { list = null }
          total += filterList(list)
        }
        if (total > 0) console.info(TAG + ' 주민 거래에서 hybrid_aquatic 거래 ' + total + '개 제거')
      } catch (e1) {
        STATS.errors++
        console.error(TAG + ' VillagerTradesEvent 처리 실패: ' + e1)
      }
    })
    NativeEvents.onEvent('LOWEST', EV_WANDERER, function (event) {
      try {
        var removed = 0
        try { removed += filterList(event.getGenericTrades()) } catch (eG) { console.error(TAG + ' generic: ' + eG) }
        try { removed += filterList(event.getRareTrades()) } catch (eR) { console.error(TAG + ' rare: ' + eR) }
        if (removed > 0) console.info(TAG + ' 떠돌이 상인 거래에서 hybrid_aquatic 거래 ' + removed + '개 제거')
      } catch (e2) {
        STATS.errors++
        console.error(TAG + ' WandererTradesEvent 처리 실패: ' + e2)
      }
    })
    console.info(TAG + ' 로드 완료 — 주민·떠돌이 상인 거래에서 hybrid_aquatic:* / hapi:* 아이템 판매 항목 제거')
  } catch (eReg) {
    console.error(TAG + ' 거래 이벤트 등록 실패: ' + eReg)
  }
})()
