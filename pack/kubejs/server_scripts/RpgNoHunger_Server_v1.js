// kubejs/server_scripts/RpgNoHunger_Server_v1.js
// 🍽️🚫 RRPG 모험·보스 차원 배고픔 기능 완전 제거 — 서버 (v1 · 2026-12-24)
//
//   형락님: "배고픔아이콘 나오는거도 지우고 / 모험월드는 배고픔이라는 기능이 없어 회복은 무조건 회복약이나 힐러"
//
// ── 무엇을 하나 (kubejs:rrpg · kubejs:rrpg_boss 전용 · 생활 월드 100% 무간섭) ──
//   1) 매 서버 틱 — 그 차원의 플레이어 FoodData 를 제자리 고정:
//        foodLevel = 20 · saturation = 0 · exhaustion = 0
//        → 허기 소모 0 · 포만감(황금 아이콘) 소스 0 · AppleSkin 오버레이에 넘길 포만감/소모 값 0.
//        (값이 이미 같으면 setter 를 부르지 않는다 — 불필요한 팻킷/저장 없음)
//   2) 배고픔 자연 체력 회복 완전 차단 — LivingHealEvent (NeoForge 1.21.1, 취소 가능)
//        · 바닐라 FoodData.tick 은 naturalRegeneration 게임룰이 켜져 있으면
//            saturation > 0 && foodLevel >= 20 → 10틱마다 heal(min(sat,6)/6)
//            foodLevel >= 18                → 80틱마다 heal(1.0)   ← 우리 값(sat 0 · food 20)에서는 이 경로만 남는다
//        · 그래서 「heal(1.0) 이고 · foodLevel >= 18 · saturation ≈ 0 · 재생(Regeneration) 효과 없음」
//          인 LivingHealEvent 만 정확히 취소한다. 이건 배고픔 자연 회복의 유일한 서명이다.
//        · naturalRegeneration 게임룰은 건드리지 않는다 — 1.21.1 의 비-오버월드 차원은 오버월드 GameRules 를
//          공유(DerivedLevelData.getGameRules → overworld)라 글로벌로 끄면 생활 월드 자연 회복까지 꺼진다.
//   3) 100% 정상 통과 (하나도 건드리지 않음):
//        · RRPG 체력 물약(RpgPotion_Server) → setHealth 직접 (heal 이벤트 아님)
//        · 회복진/성직자 힐(RpgSkill_Server heal_field) → setHealth 직접
//        · 즉시 치유 포션(바닐라 Potion of Healing, heal 4/8/16) → heal(1.0) 이 아님
//        · 재생(Regeneration) 효과·황금 사과 → hasEffect(REGENERATION) 이면 통과
//        · 음식의 상태효과(흡수·재생·저항 등) → 음식 효과는 그대로
//   ※ 파일 규칙: 새 기능은 독립 파일. 병렬 작업 파일(RpgShop*/Shop_*/RpgHud_Client/RpgMageCast_Client 등)은 건드리지 않는다.
//   ※ Rhino 규칙: var 만 · 화살표 함수/템플릿 금지 · setCanceled 는 try/catch 밖.
(function () {
  'use strict'
  var TAG = '[RRPG배고픔제거]'
  // 모험(kubejs:rrpg) · 보스(kubejs:rrpg_boss) 차원만. 생활 월드(overworld·nether·end)는 절대 건드리지 않는다.
  var DIMS = { 'kubejs:rrpg': 1, 'kubejs:rrpg_boss': 1 }
  var FOOD_MAX = 20
  var SAT_ZERO = 0.0
  var STATS = { playersFixed: 0, healsBlocked: 0, healsAllowed: 0, ticks: 0 }
  var WARNED = {}

  function warnOnce(key, err) {
    if (WARNED[key]) return
    WARNED[key] = true
    try { console.error(TAG + ' ' + key + ' 오류: ' + err) } catch (e) {}
  }
  function loadClass(name) {
    try { return Java.loadClass(name) } catch (e) { return null }
  }
  var MobEffects = loadClass('net.minecraft.world.effect.MobEffects')

  // ── 차원 판정 (다른 RRPG 서버 스크립트와 같은 방식) ────────────────
  function levelDimId(level) {
    if (!level) return ''
    try {
      var d = level.dimension
      if (d) return String(typeof d === 'function' ? d().location() : d)
    } catch (e1) {}
    try { return String(level.dimension().location()) } catch (e2) {}
    return ''
  }
  function entityDimId(ent) {
    if (!ent) return ''
    var d = ''
    try { d = levelDimId(ent.level) } catch (e0) {}
    if (!d) { try { d = levelDimId(ent.getLevel()) } catch (e1) {} }
    return d
  }
  function isNoHungerDim(id) {
    return DIMS[String(id || '')] === 1
  }
  function isPlayerInNoHungerDim(p) {
    if (!p) return false
    return isNoHungerDim(entityDimId(p))
  }

  // ── FoodData ─────────────────────────────────────────────────────
  function foodDataOf(p) {
    if (!p) return null
    var fd = null
    try { fd = p.getFoodData() } catch (e0) { fd = null }
    if (!fd) { try { fd = p.foodData } catch (e1) { fd = null } }
    return fd || null
  }
  function readNum(fd, method, prop) {
    var v = NaN
    try { v = Number(fd[method]()) } catch (e0) { v = NaN }
    if (isNaN(v)) { try { v = Number(fd[prop]) } catch (e1) { v = NaN } }
    return isNaN(v) ? null : v
  }
  // 1) 허기 고정 — foodLevel 20 · saturation 0 · exhaustion 0 (바뀐 값만 set)
  function fixFood(p) {
    var fd = foodDataOf(p)
    if (!fd) return false
    var changed = false
    var lvl = readNum(fd, 'getFoodLevel', 'foodLevel')
    if (lvl !== null && lvl !== FOOD_MAX) {
      try { fd.setFoodLevel(FOOD_MAX); changed = true } catch (e1) { warnOnce('setFoodLevel', e1) }
    }
    var sat = readNum(fd, 'getSaturationLevel', 'saturationLevel')
    if (sat !== null && sat > 0.0001) {
      try { fd.setSaturation(SAT_ZERO); changed = true } catch (e2) { warnOnce('setSaturation', e2) }
    }
    var exh = readNum(fd, 'getExhaustionLevel', 'exhaustionLevel')
    if (exh !== null && exh > 0.0001) {
      try { fd.setExhaustion(SAT_ZERO); changed = true } catch (e3) { warnOnce('setExhaustion', e3) }
    }
    return changed
  }

  // ── 2) 배고픔 자연 회복만 정확히 차단 ────────────────────────────────
  //    재생(Regeneration) 효과 중이면 회복 경로가 효과/포션이므로 통과시킨다.
  function hasRegenEffect(p) {
    var holder = null
    try { holder = MobEffects ? MobEffects.REGENERATION : null } catch (e0) { holder = null }
    if (holder) {
      try { if (p.hasEffect(holder)) return true } catch (e1) {}
    }
    // 폴백: 활성 효과 인스턴스의 효과 이름에 regeneration 이 있는지
    try {
      var effs = p.getActiveEffects()
      if (effs) {
        var it = effs.iterator()
        while (it.hasNext()) {
          var inst = it.next()
          if (!inst) continue
          var h = null
          try { h = inst.getEffect() } catch (e2) { h = null }
          if (h && holder) {
            try { if (h === holder) return true } catch (e3) {}
            try { if (String(h) === String(holder)) return true } catch (e4) {}
          }
          try { if (String(inst).indexOf('regeneration') >= 0) return true } catch (e5) {}
        }
      }
    } catch (e6) {}
    return false
  }
  // 배고픔 자연 회복 서명: heal(1.0) · foodLevel >= 18 · saturation ≈ 0 · 재생 효과 없음
  function isHungerNaturalHeal(p, amount) {
    var a = Number(amount)
    if (!(a > 0)) return false
    if (Math.abs(a - 1.0) > 0.001) return false
    var fd = foodDataOf(p)
    if (!fd) return false
    var lvl = readNum(fd, 'getFoodLevel', 'foodLevel')
    if (lvl === null) return false
    var sat = readNum(fd, 'getSaturationLevel', 'saturationLevel')
    if (sat === null) sat = 0
    if (lvl < 18) return false
    if (sat > 0.001) return false
    if (hasRegenEffect(p)) return false
    return true
  }
  function onLivingHeal(event) {
    var block = false
    try {
      var ent = null
      try { ent = event.getEntity() } catch (e0) { ent = null }
      if (!ent) { try { ent = event.entity } catch (e1) { ent = null } }
      if (!ent) return false
      if (!isPlayerInNoHungerDim(ent)) return false
      var amt = 0
      try { amt = Number(event.getAmount()) } catch (e2) { amt = 0 }
      if (isHungerNaturalHeal(ent, amt)) {
        block = true
        STATS.healsBlocked++
      } else {
        STATS.healsAllowed++
      }
    } catch (eH) { warnOnce('heal', eH) }
    if (block) event.setCanceled(true)   // setCanceled 는 try/catch 밖에서
    return block
  }

  // ── 서버 틱 — 그 차원의 플레이어만 FoodData 고정 ─────────────────────
  function collectInto(src, out) {
    if (!src) return
    try {
      var it = src.iterator()
      while (it.hasNext()) out.push(it.next())
      return
    } catch (e2) {}
    try {
      if (typeof src.size === 'function' && typeof src.get === 'function') {
        var n = Number(src.size())
        for (var i = 0; i < n; i++) out.push(src.get(i))
        return
      }
    } catch (e1) {}
    try {
      if (src.length !== undefined) {
        for (var j = 0; j < src.length; j++) out.push(src[j])
      }
    } catch (e3) {}
  }
  function playersOf(server) {
    var out = []
    if (!server) return out
    try { collectInto(server.players, out) } catch (e1) {}
    if (out.length === 0) { try { collectInto(server.getPlayers(), out) } catch (e2) {} }
    if (out.length === 0) { try { collectInto(server.getPlayerList().getPlayers(), out) } catch (e3) {} }
    return out
  }
  function tickServer(server) {
    STATS.ticks++
    var players = playersOf(server)
    for (var i = 0; i < players.length; i++) {
      var p = players[i]
      if (!p) continue
      if (!isPlayerInNoHungerDim(p)) continue
      if (fixFood(p)) STATS.playersFixed++
    }
  }

  // ── 이벤트 등록 ──────────────────────────────────────────────────
  try {
    ServerEvents.tick(function (event) {
      var srv = null
      try { srv = event.server } catch (e0) { srv = null }
      try { tickServer(srv) } catch (e1) { warnOnce('tick', e1) }
    })
  } catch (eReg1) { console.error(TAG + ' ServerEvents.tick 등록 실패: ' + eReg1) }

  try {
    if (typeof NativeEvents !== 'undefined' && NativeEvents && typeof NativeEvents.onEvent === 'function') {
      NativeEvents.onEvent('net.neoforged.neoforge.event.entity.living.LivingHealEvent', function (event) {
        onLivingHeal(event)
      })
    }
  } catch (eReg2) { console.error(TAG + ' LivingHealEvent 등록 실패: ' + eReg2) }

  // ── QA·다른 스크립트용 다리 (기존 global 객체의 속성만 채운다) ─────────
  try {
    if (typeof global !== 'undefined' && global && global.RRPGWorld && global.RRPGWorld.srv) {
      global.RRPGWorld.srv.noHunger = {
        DIMS: DIMS,
        FOOD_MAX: FOOD_MAX,
        STATS: STATS,
        isNoHungerDim: isNoHungerDim,
        isPlayerInNoHungerDim: isPlayerInNoHungerDim,
        entityDimId: entityDimId,
        foodDataOf: foodDataOf,
        fixFood: fixFood,
        hasRegenEffect: hasRegenEffect,
        isHungerNaturalHeal: isHungerNaturalHeal,
        onLivingHeal: onLivingHeal,
        tickServer: tickServer,
        playersOf: playersOf
      }
    }
  } catch (eBridge) {}

  console.info(TAG + ' 로드 완료 — kubejs:rrpg · kubejs:rrpg_boss 허기 20 · 포만감 0 · 소모 0 고정 + 배고픔 자연 회복 차단 (물약·힐러·회복진·재생 효과 그대로 · 생활 월드 무간섭)')
})()
