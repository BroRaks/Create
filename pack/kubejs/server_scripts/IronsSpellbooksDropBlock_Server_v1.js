// kubejs/server_scripts/IronsSpellbooksDropBlock_Server_v1.js
// 🚫 Iron's Spells 'n Spellbooks(irons_spellbooks 1.21.1-3.16.5) 아이템 드롭 전면 차단 — 전 차원 · 전 경로
//
// ── 왜 필요한가 ─────────────────────────────────────────────────
//   형락님 지시(2026-12-28): "Iron's Spells 'n Spellbooks 넣고 Mowzie's Mobs 넣고 / 생활월드에 영향없이 다막아"
//   · Iron's Spells 3.16.5 는 몹·보스(necromancer · cryomancer · pyromancer · apothecarist · priest · archevoker ·
//     cultist · citadel_keeper · catacombs_zombie · magehunter_vindicator · ice_spider · dead_king · fire_boss(Tyros) 등)가
//     죽을 때 irons_spellbooks:* 아이템(주문서·잉크·주문 재료·장비·반지 등)과 바닐라 아이템을 떨어뜨린다.
//     블록 19종(alchemist_cauldron · arcane_anvil · inscription_table · scroll_forge · pedestal · portal_frame ·
//     mithril_ore · deepslate_mithril_ore · wisewood_bookshelf 등)도 캐면 자기 자신·재료를 떨어뜨린다.
//     상자 루팅(구조물 · 마을 priest_house · trial chamber · 바닐라 상자 loot modifier 19개)에도 irons_spellbooks:* 아이템이 섞인다.
//   · 게다가 루트 테이블과 별개로 코드가 직접 아이템 엔티티를 띄우는 경로가 있다:
//       BossLootHandler — 보스(dead_king · fire_boss) 사망 시 _per_player 루트 테이블 결과를 ItemEntity 로 직접 addFreshEntity.
//       IceSpiderEntity.onPreyKilled — 아이스 스파이더가 동물을 잡으면 드롭 목록을 조작.
//     그래서 ① LivingDropsEvent 필터와 ② ItemEntity 진입 차단을 둘 다 둔다.
//
// ── 무엇을 막나 (이중 방어) ─────────────────────────────────────
//   ① LivingDropsEvent(전 차원) — 목록에서 대상만 뺀다(이벤트를 취소하지 않는다 · 다른 드롭 유지).
//        · 아이템 ID 가 irons_spellbooks:* 인 드롭은 어느 몹이든 모두 뺀다.
//        · 죽은 몹 자체가 irons_spellbooks:* 개체면 그 몹의 드롭을 **전부** 뺀다(바닐라 아이템 포함).
//        · 플레이어 사망 드롭·바닐라·다른 모드 아이템은 그대로 — fail-open.
//   ② EntityEvents.spawned(EntityJoinLevelEvent · 전 차원) —
//        · 새로 들어오는 ItemEntity 의 아이템 ID 가 irons_spellbooks:* 이면 취소 + discard.
//        · BossLootHandler · AlchemistCauldron · PedestalBlock · EnergizedCoreItem · TeleportationAmuletItem 같은
//          **코드 직접 드롭**까지 막는다.
//        · OP /give · KubeJS 보상 스크립트(inventory.add / give)는 ItemEntity 를 거치지 않으므로 무간섭(아이템 자체는 남아 있다).
//   ③ 그 밖의 같은 차단 층(데이터 덮어쓰기 — pack/kubejs/data/irons_spellbooks/):
//        · loot_table/ 120개 pools [] (blocks 19 · chests 57 · entities 22 · magic_items 12 · spawners 3 · test 7)
//        · loot_modifiers/ 19개 conditions 를 random_chance 0.0 으로 — 바닐라 상자(엔드 시티·고대 도시·근거지·던전·
//          요새·황무지 사원·마을·폐광·난파선·보루 등)·trial chamber·바닐라 몹(stray · hoglin · evoker · blaze · ender dragon)에
//          아이템을 더하거나(trial pot 교체 replace_loot 포함) 끼워 넣는 경로를 전부 막는다.
//   · 조합법: IronsSpellbooksRecipeBlock_Server_v1.js · JEI 숨김: IronsSpellbooksJeiHide_Client_v1.js ·
//     자연 스폰·구조물·월드젠: RpgModSpawnBlock_Server_v1.js · InControl · data/irons_spellbooks 덮어쓰기 · IronsSpellbooksLifeBlock.
//
// ── Rhino 규칙 ─────────────────────────────────────────────────
//   · var 만 · 화살표 함수/템플릿 문자열 금지 · cancel 은 쓰지 않는다(LivingDropsEvent) · EntityEvents.spawned 의 cancel 은 try 밖 마지막.
//
// ── 로그 ────────────────────────────────────────────────────────
//   logs/kubejs/server.log → [IronsSpellbooksDrop] 로 시작하는 줄
(function () {
  'use strict'
  var TAG = '[IronsSpellbooksDrop]'
  var BLOCK_NS = 'irons_spellbooks:'
  var ENTITY_NS = 'irons_spellbooks'
  var STATS = { removed: 0, clearedMobDrops: 0, events: 0, itemEntities: 0, errors: 0 }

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

  // 엔티티 종류 문자열 — 'irons_spellbooks:necromancer' · 'EntityType[irons_spellbooks:necromancer]' 둘 다 대비
  function rawTypeOf(ent) {
    var raw = ''
    try { var t = ent.type; if (t != null) raw = String(t) } catch (e1) {}
    if (!raw || raw === 'undefined' || raw === 'null' || raw.indexOf(':') < 0) {
      try { var t2 = ent.getType(); if (t2 != null) raw = String(t2) } catch (e2) {}
    }
    if (!raw || raw.indexOf(':') < 0) {
      try { raw = String(ent.getType().kjs$getId()) } catch (e3) {}
    }
    return raw || ''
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
  // 'ns:path' 의 ns 만 뽑는다
  function namespaceOf(raw) {
    // 정규식 제거 — parseTypeLower 캐시 사용
    var id = parseTypeLower(raw == null ? '' : String(raw))
    if (!id) return ''
    return id.substring(0, id.indexOf(':'))
  }

  function entityNamespace(ent) {
    var raw = rawTypeOf(ent)
    if (!raw) return ''
    return namespaceOf(raw)
  }

  // 'ns:path' 의 소문자 전체 — ItemEntity 판별(minecraft:item)용
  function entityIdLower(ent) {
    var raw = rawTypeOf(ent)
    if (!raw) return ''
    return parseTypeLower(raw)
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

  function isModItem(st) {
    var id = stackIdOf(st)
    if (!id) return false
    var low = id.toLowerCase()
    // 'irons_spellbooks:scroll' 형태와 'Item[... irons_spellbooks:scroll ...]' 폴백 표기 모두 대비
    if (low.indexOf(BLOCK_NS) === 0) return true
    return hasNsToken(low, 'irons_spellbooks:')
  }

  function stackOfItemEntity(ie) {
    if (!ie) return null
    var st = null
    try { if (typeof ie.getItem === 'function') st = ie.getItem() } catch (e0) {}
    if (!st) { try { st = ie.item } catch (e1) {} }
    return st || null
  }

  function discardEnt(ent) {
    if (!ent) return false
    try { if (typeof ent.discard === 'function') { ent.discard(); return true } } catch (e0) {}
    try { if (typeof ent.kill === 'function') { ent.kill(); return true } } catch (e1) {}
    return false
  }

  // ── ① 몹 사망 드롭 — 전 차원(생활 3종 · 모험 · 보스 · 기타 모든 차원) ─────────────────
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
        // 죽은 몹이 irons_spellbooks 개체면 드롭을 전부 뺀다(바닐라 아이템 포함)
        var modEntity = entityNamespace(ent) === ENTITY_NS
        var removedHere = 0
        // 뒤에서부터 — 목록에서 빼도 앞쪽 인덱스가 밀리지 않게
        for (var i = n - 1; i >= 0; i--) {
          var ie = null
          try { ie = list.get(i) } catch (eG) { ie = null }
          if (!ie) continue
          var st = stackOfItemEntity(ie)
          if (!modEntity && !isModItem(st)) continue
          var dropped = false
          try { dropped = !!list.remove(ie) } catch (eR1) { dropped = false }
          if (!dropped) { try { list.remove(i); dropped = true } catch (eR2) { dropped = false } }
          if (dropped) { STATS.removed++; removedHere++ }
          else warnOnce('remove', '드롭 목록에서 irons_spellbooks 드롭을 빼지 못했습니다.')
        }
        if (modEntity && removedHere > 0) STATS.clearedMobDrops++
      } catch (eMain) {
        warnOnce('drops', eMain)
      }
    })
  } catch (eReg) {
    console.error(TAG + ' LivingDropsEvent 등록 실패: ' + eReg)
  }

  // ── ② 코드가 직접 띄운 Iron's 아이템(ItemEntity) 진입 차단 — 전 차원 ────────────────
  //    BossLootHandler(_per_player 루트) · PedestalBlock · AlchemistCauldronTile · EnergizedCoreItem 등이 ItemEntity 를 직접 만든다.
  try {
    EntityEvents.spawned(function (event) {
      var cancel = false
      var ent = null
      try {
        if (!event) return
        try { ent = event.entity } catch (e0) {}
        if (ent == null) { try { ent = event.getEntity() } catch (e1) {} }
        if (!ent) return
        // 초고속 가드: ItemEntity 가 아니면(낙하 블록·경험치 구슬·화살 등) 문자열 변환·파싱 없이 즉시 종료
        try { if (typeof ent.getItem !== 'function') return } catch (eFast) { return }
        if (entityIdLower(ent) !== 'minecraft:item') return
        var st = stackOfItemEntity(ent)
        if (!isModItem(st)) return
        cancel = true
      } catch (eS) { warnOnce('spawned', eS); cancel = false }
      if (cancel) {
        STATS.itemEntities++
        try { discardEnt(ent) } catch (eD) {}
        // cancel 은 try/catch 밖에서 마지막으로 — KubeJS 이벤트 종료 예외를 삼키지 않게
        event.cancel()
      }
    })
  } catch (eRegSp) {
    console.error(TAG + ' EntityEvents.spawned 등록 실패: ' + eRegSp)
  }

  console.info(TAG + ' 로드 완료 — 전 차원 Iron\'s Spells 아이템 드롭 전면 차단 (LivingDropsEvent: irons_spellbooks 개체 드롭 전부 + irons_spellbooks 아이템 제거 · ItemEntity 진입 차단)')
})()
