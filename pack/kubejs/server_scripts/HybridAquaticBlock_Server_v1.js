// kubejs/server_scripts/HybridAquaticBlock_Server_v1.js
// 🚫 Hybrid Aquatic(hybrid_aquatic 1.7.5) 아이템 드롭 전면 차단 — 전 차원 몹 사망 드롭에서 hybrid_aquatic:* 아이템을 뺀다
//
// ── 왜 필요한가 ─────────────────────────────────────────────────
//   형락님 지시(2026-12-26): "Hybrid Aquatic 이거 넣고 자연스폰 막고 아이템드롭도막고 모델링만 가져와서 쓰자"
//   · Hybrid Aquatic 1.7.5 의 136종 엔티티는 대부분 hybrid_aquatic:* 아이템을 떨어뜨린다
//     (물고기·조개·게·상어 부위 · 물고기 고기 · 진주 · 산호 등). 일부는 바닐라 아이템도 떨어뜨린다
//     (ink_sac · glow_ink_sac · leather · iron_nugget · slime_ball · nautilus_shell).
//   · 자연 스폰은 RpgModSpawnBlock_Server_v1.js · pack/config/incontrol/spawn.json · biome_modifier 415개 no-op 으로 이미 막지만,
//     스폰 알·/summon·기존 생성 개체처럼 생활 월드에서 Hybrid Aquatic 개체가 죽으면 아이템이 바닥에 떨어질 수 있다.
//   · 기존 CataclysmDropBlock_Server_v1.js · NaturalistDropBlock_Server_v1.js 와 같은 방식(LivingDropsEvent 의 드롭 목록만 거른다)이되,
//     **전 차원**에서 뺀다(모험·보스 차원 포함 — "모델링만 가져와서 쓰자").
//
// ── 무엇을 지우나 ───────────────────────────────────────────────
//   ① 아이템 ID 가 hybrid_aquatic:* 인 드롭 — 어느 몹이든(바닐라·타 모드 포함) 모두 목록에서 뺀다.
//   ② 죽은 몹 자체가 hybrid_aquatic:* 엔티티이면 그 몹의 드롭을 **전부** 뺀다(바닐라 아이템 ink_sac·leather 등 포함).
//      → 하이브리드 개체는 아무것도 떨어뜨리지 않는다.
//   ③ 다른 아이템(바닐라·다른 모드)·플레이어 사망 드롭은 그대로 — fail-open.
//   ④ OP /give · RRPG 보상 스크립트(inventory.add / give)는 이 이벤트와 무관 — 그대로 유지.
//   ⑤ LivingDropsEvent 는 이벤트를 취소하지 않고 목록에서 대상만 뺀다(다른 드롭 유지).
//
// ── 같은 차단의 다른 층 ─────────────────────────────────────────
//   · 조합법: HybridAquaticRecipeBlock_Server_v1.js
//   · 주민·떠돌이 상인 거래: HybridAquaticTradeBlock_Server_v1.js
//   · 낚시 전리품(global loot modifier 2개 · 전용 낚시 테이블 4개): pack/kubejs/data/hybrid_aquatic/loot_modifiers/ ·
//     pack/kubejs/data/hybrid_aquatic/loot_table/gameplay/fishing/ 덮어쓰기
//   · 바닐라 불 산호 팬(silk touch) 루트가 하이브리드 산호를 주던 것: pack/kubejs/data/minecraft/loot_table/blocks/ 복원
//   · JEI 숨김: HybridAquaticJeiHide_Client_v1.js
//
// ── Rhino 규칙 ─────────────────────────────────────────────────
//   · var 만 · 화살표 함수/템플릿 문자열 금지 · cancel 은 쓰지 않는다.
//
// ── 로그 ────────────────────────────────────────────────────────
//   logs/kubejs/server.log → [HybridAquaticBlock] 으로 시작하는 줄
(function () {
  'use strict'
  var TAG = '[HybridAquaticBlock]'
  var BLOCK_NS = 'hybrid_aquatic:'
  var ENTITY_NS = 'hybrid_aquatic'
  var STATS = { removed: 0, clearedMobDrops: 0, events: 0, errors: 0 }

  function warnOnce(key, err) {
    STATS.errors++
    try { console.error(TAG + ' ' + key + ' 오류: ' + err) } catch (e) {}
  }

  function isPlayerLike(x) {
    if (!x || typeof x === 'boolean') return false
    try { if (x.player === true) return true } catch (e0) {}
    try { if (typeof x.isPlayer === 'function' && x.isPlayer()) return true } catch (e1) {}
    try { if (String(x.type) === 'minecraft:player') return true } catch (e2) {}
    try { if (typeof x.getType === 'function' && String(x.getType()) === 'minecraft:player') return true } catch (e3) {}
    return false
  }

  function entityOf(event) {
    var ent = null
    try { ent = event.getEntity() } catch (e0) {}
    if (!ent) { try { ent = event.entity } catch (e1) {} }
    return ent
  }

  // 'ns:path' 의 ns 만 뽑는다
  function namespaceOf(raw) {
    var s = String(raw == null ? '' : raw)
    var m = s.match(/([a-z0-9_.-]+):([a-z0-9_\/.-]+)/i)
    if (m) return m[1].toLowerCase()
    return ''
  }

  function entityNamespace(ent) {
    var raw = ''
    try { var t = ent.type; if (t != null) raw = String(t) } catch (e1) {}
    if (!raw) { try { var t2 = ent.getType(); if (t2 != null) raw = String(t2) } catch (e2) {} }
    if (!raw) return ''
    return namespaceOf(raw)
  }

  // ItemStack 의 아이템 ID — KubeJS .id → getId() → getItem() 문자열 순서
  function stackIdOf(st) {
    if (!st) return ''
    try { if (typeof st.isEmpty === 'function' && st.isEmpty()) return '' } catch (e0) {}
    try { var a = st.id; if (a) return String(a) } catch (e1) {}
    try { var b = st.getId(); if (b) return String(b) } catch (e2) {}
    try { return String(st.getItem()) } catch (e3) {}
    return ''
  }

  function isHybridItem(st) {
    var id = stackIdOf(st)
    if (!id) return false
    var low = id.toLowerCase()
    // 'hybrid_aquatic:carp' 형태와 'Item[... hybrid_aquatic:carp ...]' 폴백 표기 모두 대비
    if (low.indexOf(BLOCK_NS) === 0) return true
    return /(^|[^a-z0-9_.:\/])hybrid_aquatic:/.test(low)
  }

  function stackOfItemEntity(ie) {
    if (!ie) return null
    var st = null
    try { if (typeof ie.getItem === 'function') st = ie.getItem() } catch (e0) {}
    if (!st) { try { st = ie.item } catch (e1) {} }
    return st || null
  }

  try {
    NativeEvents.onEvent('net.neoforged.neoforge.event.entity.living.LivingDropsEvent', function (event) {
      try {
        STATS.events++
        var ent = entityOf(event)
        if (!ent) return
        if (isPlayerLike(ent)) return
        var list = null
        try { list = event.getDrops() } catch (eL) { list = null }
        if (!list) return
        var n = 0
        try { n = list.size() } catch (eS) { return }
        if (!(n > 0)) return
        // 죽은 몹이 hybrid_aquatic 개체면 드롭을 전부 뺀다(바닐라 아이템 포함)
        var modEntity = entityNamespace(ent) === ENTITY_NS
        var removedHere = 0
        // 뒤에서부터 — 목록에서 빼도 앞쪽 인덱스가 밀리지 않게
        for (var i = n - 1; i >= 0; i--) {
          var ie = null
          try { ie = list.get(i) } catch (eG) { ie = null }
          if (!ie) continue
          var st = stackOfItemEntity(ie)
          if (!modEntity && !isHybridItem(st)) continue
          var dropped = false
          try { dropped = !!list.remove(ie) } catch (eR1) { dropped = false }
          if (!dropped) { try { list.remove(i); dropped = true } catch (eR2) { dropped = false } }
          if (dropped) { STATS.removed++; removedHere++ }
          else warnOnce('remove', '드롭 목록에서 hybrid_aquatic 드롭을 빼지 못했습니다.')
        }
        if (modEntity && removedHere > 0) STATS.clearedMobDrops++
      } catch (eMain) {
        warnOnce('drops', eMain)
      }
    })
  } catch (eReg) {
    console.error(TAG + ' LivingDropsEvent 등록 실패: ' + eReg)
  }

  console.info(TAG + ' 로드 완료 — 전 차원 몹 사망 드롭에서 hybrid_aquatic:* 아이템 제거 + hybrid_aquatic 개체 드롭 전부 제거 (다른 아이템·플레이어 드롭 무간섭)')
})()
