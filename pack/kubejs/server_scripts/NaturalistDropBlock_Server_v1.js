// kubejs/server_scripts/NaturalistDropBlock_Server_v1.js
// 🚫 Naturalist(naturalist) 아이템 생활 월드 드롭 차단 — 생활 월드 몹 사망 드롭에서 naturalist:* 아이템을 뺀다
//
// ── 왜 필요한가 ─────────────────────────────────────────────────
//   형락님 지시(2026-12-26): "새로 추가된 몹모드하고에서 구조물이나 엔티티들이나 템들 생활월드에 나오는지 확인하고 나오면 안나오게막고"
//   · Naturalist 2.0.7 의 50종 동물은 대부분 naturalist:* 아이템을 떨어뜨린다
//     (곰 fur · 멧돼지 fat/hide · 사슴 antler/venison · 물고기류 · dragonfly froglass · firefly glow_goop · ant_hill queen_ant 등).
//   · 자연 스폰은 RpgModSpawnBlock_Server_v1.js · pack/config/incontrol/spawn.json · biome_modifier no-op 으로 이미 막지만,
//     스폰 알·/summon·기존 생성 개체·바닐라 여우 입에 든 naturalist:music_disc_wild_ones(FoxMixin)처럼
//     생활 월드에서 Naturalist 개체가 죽으면 naturalist:* 아이템이 바닥에 떨어질 수 있다.
//   · 기존 CataclysmDropBlock_Server_v1.js · CombatAddonDropBlock_Server_v1.js 와 같은 방식(LivingDropsEvent 의 드롭 목록만 거른다)이되,
//     **생활 월드 3종(overworld · the_nether · the_end)에서만** 뺀다.
//     → 모험 차원(kubejs:rrpg)의 숲 곰(naturalist:bear) · 숲 멧돼지(naturalist:boar) 드롭 규칙은 건드리지 않는다
//       (그쪽은 RRPG_NoVanillaLoot_Server_v1.js 가 따로 관리).
//   · 다른 아이템(바닐라·다른 모드)과 플레이어 사망 드롭은 그대로 — fail-open.
//   · OP /give · RRPG 보상 스크립트(inventory.add / give)는 이 이벤트와 무관 — 그대로 유지.
//   · LivingDropsEvent 는 이벤트를 취소하지 않고 목록에서 대상 아이템만 뺀다(바닐라 드롭 유지).
//   · 블록 드롭 보강: pack/kubejs/data/naturalist/loot_table/blocks/ant_hill.json → pools [] 덮어쓰기
//     (차단 전 이미 생성된 생활 월드 개미언덕을 캐도 naturalist:ant_hill · queen_ant 가 떨어지지 않게).
//
// ── Rhino 규칙 ─────────────────────────────────────────────────
//   · var 만 · 화살표 함수/템플릿 문자열 금지.
//
// ── 로그 ────────────────────────────────────────────────────────
//   logs/kubejs/server.log → [NaturalistDropBlock] 으로 시작하는 줄
(function () {
  'use strict'
  var TAG = '[NaturalistDropBlock]'
  var BLOCK_NS = 'naturalist:'
  // 생활 월드 3종만 — 모험·보스 차원(kubejs:rrpg · kubejs:rrpg_boss)은 대상 아님
  var LIFE_DIMS = { 'minecraft:overworld': 1, 'minecraft:the_nether': 1, 'minecraft:the_end': 1 }
  var STATS = { removed: 0, events: 0, errors: 0 }

  function warnOnce(key, err) {
    STATS.errors++
    try { console.error(TAG + ' ' + key + ' 오류: ' + err) } catch (e) {}
  }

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

  // ItemStack 의 아이템 ID — KubeJS .id → getId() → getItem() 문자열 순서
  function stackIdOf(st) {
    if (!st) return ''
    try { if (typeof st.isEmpty === 'function' && st.isEmpty()) return '' } catch (e0) {}
    try { var a = st.id; if (a) return String(a) } catch (e1) {}
    try { var b = st.getId(); if (b) return String(b) } catch (e2) {}
    try { return String(st.getItem()) } catch (e3) {}
    return ''
  }

  function isNaturalistItem(st) {
    var id = stackIdOf(st)
    if (!id) return false
    var low = id.toLowerCase()
    // 'naturalist:fur' 형태와 'Item[... naturalist:fur ...]' 폴백 표기 모두 대비
    if (low.indexOf(BLOCK_NS) === 0) return true
    return /(^|[^a-z0-9_.:\/])naturalist:/.test(low)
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
        if (LIFE_DIMS[entityDimId(ent)] !== 1) return
        var list = null
        try { list = event.getDrops() } catch (eL) { list = null }
        if (!list) return
        var n = 0
        try { n = list.size() } catch (eS) { return }
        if (!(n > 0)) return
        // 뒤에서부터 — 목록에서 빼도 앞쪽 인덱스가 밀리지 않게
        for (var i = n - 1; i >= 0; i--) {
          var ie = null
          try { ie = list.get(i) } catch (eG) { ie = null }
          if (!ie) continue
          var st = stackOfItemEntity(ie)
          if (!isNaturalistItem(st)) continue
          var dropped = false
          try { dropped = !!list.remove(ie) } catch (eR1) { dropped = false }
          if (!dropped) { try { list.remove(i); dropped = true } catch (eR2) { dropped = false } }
          if (dropped) STATS.removed++
          else warnOnce('remove', '드롭 목록에서 naturalist 아이템을 빼지 못했습니다.')
        }
      } catch (eMain) {
        warnOnce('drops', eMain)
      }
    })
  } catch (eReg) {
    console.error(TAG + ' LivingDropsEvent 등록 실패: ' + eReg)
  }

  console.info(TAG + ' 로드 완료 — 생활 월드 몹 사망 드롭에서 naturalist:* 아이템 제거 (모험·보스 차원·다른 아이템·플레이어 드롭 무간섭)')
})()
