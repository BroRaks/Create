// kubejs/server_scripts/CombatAddonDropBlock_Server_v1.js
// 🚫 새 전투 애드온 아이템 사망 드롭 차단 — 모든 몹 사망 드롭에서 epicfight:/wom:/womplus:/sword_soaring:/invincible:/cinematiccataclysm:/fdlib: 아이템 제거
//
// ── 왜 필요한가 ─────────────────────────────────────────────────
//   형락님 지시(2026-12-25): "생활에서 구조물추가나 자연으로 무기 얻거나 조합으로 만들거나 할수없게막고 JEI도 막고"
//   · 기존 Cataclysm 차단(CataclysmDropBlock_Server_v1.js)과 같은 방식 — LivingDropsEvent 에서 아이템 목록만 거른다.
//   · Epic Fight 스킬북(epicfight:skillbook)은 글로벌 루트 모디파이어(skillbook_modifier)로 몹 드롭에 붙는다
//     → gamerule epicDrop=false + config loot.skill_book_mob_drop_chance_modifier=-100 으로 1차 차단,
//       이 스크립트가 2차 안전망으로 epicfight:* 드롭을 전부 뺀다.
//   · WoM 몹(evil_skeleton·hollow·lycanth·lupus_rex·saulomonk)은 코드로 무기를 들고 나와 떨어뜨린다
//     → 어떤 몹이든 wom:* 드롭은 목록에서 뺀다. (자연 스폰 자체도 RpgModSpawnBlock + InControl 이 막는다)
//   · 다른 아이템(바닐라·다른 모드)과 플레이어 사망 드롭은 그대로 — fail-open.
//   · OP /give · RRPG 보상 스크립트(inventory.add / give)는 이 이벤트와 무관 — 그대로 유지.
//
// ── Rhino 규칙 ─────────────────────────────────────────────────
//   · var 만 · 화살표 함수/템플릿 문자열 금지.
//   · LivingDropsEvent 는 이벤트를 취소하지 않고 목록에서 대상 아이템만 뺀다(바닐라 드롭 유지).
//
// ── 로그 ────────────────────────────────────────────────────────
//   logs/kubejs/server.log → [CombatAddonDropBlock] 으로 시작하는 줄
(function () {
  'use strict'
  var TAG = '[CombatAddonDropBlock]'
  var BLOCK_NS = {
    'epicfight:': true,
    'wom:': true,
    'womplus:': true,
    'sword_soaring:': true,
    'invincible:': true,
    'cinematiccataclysm:': true,
    'fdlib:': true
  }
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

  function isBlockedItem(st) {
    var id = stackIdOf(st)
    if (!id) return false
    var low = id.toLowerCase()
    var ns = low.indexOf(':')
    var head = ns >= 0 ? low.substring(0, ns + 1) : ''
    // 'wom:iron_greatsword' 직접 표기
    if (head && BLOCK_NS[head] === true) return true
    // 'Item[... wom:iron_greatsword ...]' 폴백 표기 대비
    var k = ''
    for (k in BLOCK_NS) {
      if (low.indexOf(k) >= 0) return true
    }
    return false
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
          if (!isBlockedItem(st)) continue
          var dropped = false
          try { dropped = !!list.remove(ie) } catch (eR1) { dropped = false }
          if (!dropped) { try { list.remove(i); dropped = true } catch (eR2) { dropped = false } }
          if (dropped) STATS.removed++
          else warnOnce('remove', '드롭 목록에서 전투 애드온 아이템을 빼지 못했습니다.')
        }
      } catch (eMain) {
        warnOnce('drops', eMain)
      }
    })
  } catch (eReg) {
    console.error(TAG + ' LivingDropsEvent 등록 실패: ' + eReg)
  }

  console.info(TAG + ' 로드 완료 — 몹 사망 드롭에서 epicfight/wom/womplus/sword_soaring/invincible/cinematiccataclysm/fdlib 아이템 제거 (다른 아이템·플레이어 드롭 무간섭)')
})()
