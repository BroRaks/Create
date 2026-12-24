// kubejs/server_scripts/CataclysmDropBlock_Server_v1.js
// 🚫 L'Ender's Cataclysm(cataclysm) 아이템 드롭 차단 — 보스·몹 사망 드롭에서 cataclysm:* 아이템 전부 제거
//
// ── 왜 필요한가 ─────────────────────────────────────────────────
//   형락님 추가 지시(2026-12-24): "넣고 무기랑장비 못얻게하고"
//   · Cataclysm 3.33 + lionfishapi 를 다시 넣으면서 구조물(pack/kubejs/data/cataclysm/worldgen) · 자연 스폰
//     (spawn.json · RpgModSpawnBlock) · 조합법(CataclysmRecipeBlock_Server_v1.js)을 막았다.
//   · 하지만 cataclysm 몹·보스를 /summon·스폰 알 등으로 소환해 잡거나, 구조물 상자·고고학 발굴을 하면
//     cataclysm:* 무기·방어구·장비가 드롭/루팅될 수 있다. 그래서 서버에서 3중으로 막는다:
//       ① LivingDropsEvent (이 파일) — 모드·종류와 무관하게 모든 몹 사망 드롭에서 cataclysm:* 아이템 제거
//       ② 루팅 테이블 덮어쓰기 (pack/kubejs/data/cataclysm/loot_table/ 42개) — 상자·고고학·엔티티 테이블에서
//          cataclysm:* 항목 제거(생활 월드 상자·고고학·몹 테이블이 애초에 cataclysm:* 를 내지 않음)
//       ③ 조합법 제거 (CataclysmRecipeBlock_Server_v1.js) — 작업대·제련·대장간·석재절단기·weapon_fusion·amethyst_bless
//
// ── 무엇을 지우나 ───────────────────────────────────────────────
//   · LivingDropsEvent.getDrops() 의 ItemEntity 중 아이템 ID 가 cataclysm: 네임스페이스인 것만 목록에서 뺀다.
//   · 다른 아이템(바닐라·다른 모드)은 그대로 남는다 — 생활 월드 드롭 정상.
//   · 대상은 플레이어가 아닌 LivingEntity 의 사망 드롭만. 플레이어 사망 드롭은 건드리지 않는다
//     (RRPG 무덤/인벤세이브 시스템과 분리).
//   · OP /give · RRPG 보상 스크립트가 직접 주는 아이템(inventory.add / give)은 이 이벤트와 무관 — 그대로 유지.
//   · 블록 자체 드롭(blocks/*)은 장비가 아니라 블록이므로 루팅 테이블 덮어쓰기 대상에서 제외했다.
//
// ── Rhino 규칙 ─────────────────────────────────────────────────
//   · var 만 · 화살표 함수/템플릿 문자열 금지 · cancel/setCanceled 는 try/catch 밖에서.
//   · LivingDropsEvent 는 취소 가능 이벤트지만 여기서는 이벤트를 취소하지 않고 목록에서 cataclysm:* 만 뺀다
//     (바닐라 드롭은 살리기 위해). 목록을 못 읽으면 아무것도 하지 않는다(다른 드롭도 막지 않게 fail-open).
//
// ── 로그 ────────────────────────────────────────────────────────
//   logs/kubejs/server.log → [CataclysmDropBlock] 으로 시작하는 줄
(function () {
  'use strict'
  var TAG = '[CataclysmDropBlock]'
  var BLOCK_NS = 'cataclysm:'
  var STATS = { removed: 0, events: 0, errors: 0 }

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

  // ItemStack 의 아이템 ID — KubeJS .id → getId() → getItem() 문자열 순서
  function stackIdOf(st) {
    if (!st) return ''
    try { if (typeof st.isEmpty === 'function' && st.isEmpty()) return '' } catch (e0) {}
    try { var a = st.id; if (a) return String(a) } catch (e1) {}
    try { var b = st.getId(); if (b) return String(b) } catch (e2) {}
    try { return String(st.getItem()) } catch (e3) {}
    return ''
  }

  function isCataclysmItem(st) {
    var id = stackIdOf(st)
    if (!id) return false
    // 'cataclysm:ignis' 형태와 'Item[... cataclysm:ignis ...]' 폴백 표기 모두 대비
    if (id.indexOf(BLOCK_NS) === 0) return true
    return /(^|[^a-z0-9_.:\/])cataclysm:/.test(id)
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
        // 뒤에서부터 — 목록에서 빼도 앞쪽 인덱스가 밀리지 않게
        for (var i = n - 1; i >= 0; i--) {
          var ie = null
          try { ie = list.get(i) } catch (eG) { ie = null }
          if (!ie) continue
          var st = stackOfItemEntity(ie)
          if (!isCataclysmItem(st)) continue
          var dropped = false
          try { dropped = !!list.remove(ie) } catch (eR1) { dropped = false }
          if (!dropped) { try { list.remove(i); dropped = true } catch (eR2) { dropped = false } }
          if (dropped) STATS.removed++
          else warnOnce('remove', '드롭 목록에서 cataclysm 아이템을 빼지 못했습니다.')
        }
      } catch (eMain) {
        warnOnce('drops', eMain)
      }
    })
  } catch (eReg) {
    console.error(TAG + ' LivingDropsEvent 등록 실패: ' + eReg)
  }

  console.info(TAG + ' 로드 완료 — 몹 사망 드롭에서 cataclysm:* 아이템 제거 (다른 아이템·플레이어 드롭 무간섭)')
})()
