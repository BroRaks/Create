// kubejs/server_scripts/NaturalistLifeBlock_Server_v1.js
// 🚫 Naturalist(naturalist) 생활 월드 개체 완전 차단 · 잔여 개체 정리 (v1 · 2026-12-26)
//
// ── 왜 필요한가 ──────────────────────────────────────────────
//   형락님 제보(2026-12-26 14:48, 1.5.58 실기): "생활월드에 곰이랑 고래이런거 다나온다"
//   · "곰" = naturalist:bear(그리즐리 곰) · naturalist:black_bear(검은 곰),
//     "고래" = naturalist:whale — naturalist-2.0.7 jar 에 whale_spawn_egg · entity.naturalist.whale 이 있고
//     다른 모드(팩 140 jar 전수)에는 고래 엔티티가 없다. 즉 전부 naturalist:* 다.
//   · naturalist 2.0.7 은 1.5.57(12:21 배포 · 8e65964)부터 팩에 들어갔는데, 그때는 생활 월드 차단이 없었다.
//     `naturalist:add_animals` 바이옴 모디파이어가 50종 동물을 생활 월드 바이옴 스폰 목록에 직접 넣고,
//     1.5.58 서버스크립트가 서버에 반영되기 전까지(12:25~13:10 이후) 생활 월드 전역에 자연 스폰됐다.
//     (곰·사슴·새·물고기·고래·상어 등은 바닐라 동물과 같은 영속 개체라 자연 소멸하지 않고 청크에 저장된다.)
//   · 1.5.58(9d482fb)의 차단 3종 — InControl spawn.json · RpgModSpawnBlock.checkSpawn · biome_modifier 덮어쓰기 —
//     은 모두 "새로 스폰되는 것"만 막고, 이미 저장된 개체를 지우는 코드가 없었다.
//   · 게다가 서버 PC 에 내려가는 `server-pack.zip` 은 `kubejs/server_scripts/` 만 담는다(서버 매니페스트 78개).
//     → `config/incontrol/spawn.json` 의 naturalist 규칙과 `kubejs/data/naturalist/neoforge/biome_modifier/`
//       덮어쓰기, `kubejs/data/naturalist/loot_table/blocks/ant_hill.json` 은 서버 PC 에 도달하지 않는다.
//       (KubeJS 데이터팩은 모드 데이터팩 "뒤"에 들어가 덮어쓰기가 유효하지만 — ServerScriptManager.createPackResources
//        의 findAfterModsIndex — 덮어쓰기 파일 자체가 클라·싱글에만 있으면 서버 월드에는 적용되지 않는다.)
//     → 서버에서 확실히 도는 차단은 server_scripts 뿐이다. 이 파일이 서버·싱글 모두에서 최종 방어선을 맡는다.
//
// ── 무엇을 하는가 (생활 월드 3종에서만 — 모험 차원 100% 무간섭) ─────────
//   ① 자연 스폰 차단은 기존 RpgModSpawnBlock_Server_v1.js 의 EntityEvents.checkSpawn(FinalizeSpawnEvent)이
//      생활 월드 3종의 naturalist:* 4사유(NATURAL · CHUNK_GENERATION · STRUCTURE · PATROL)를 계속 막는다.
//   ② EntityEvents.spawned(EntityJoinLevelEvent) — 생활 월드 3종(minecraft:overworld · the_nether · the_end)에
//      `naturalist:*` 엔티티가 들어오면 전부 취소(setCanceled) + discard().
//      · 자연 스폰 잔여분 · 청크 로드로 저장 개체가 복원될 때 · /summon · 스폰 알 · 사육(BREEDING) · 양동이 ·
//        개미언덕 AntHillBlock.randomTick 의 addFreshEntity · 알 부화·변태(ChrysalisBlock) … 스폰 사유를 가리지 않는다.
//      · 청크에 저장돼 있던 개체는 그 청크를 불러올 때 EntityJoinLevelEvent 로 들어오므로, 처음 로드되는 순간 사라진다.
//   ③ ServerEvents.loaded 1회 + ServerEvents.tick 50틱(2.5초)마다 — 생활 월드 3종에 이미 로드된 `naturalist:*`
//      엔티티 전부를 조용히 discard() (죽음 소리·드롭 없음 · NaturalistDropBlock_Server_v1.js 와 무관).
//      · ②를 빠져나간 개체(스크립트 리로드 전부터 있던 개체 등)까지 쓸어 담는다.
//   ④ 모험 차원(kubejs:rrpg · kubejs:rrpg_boss)과 그 밖의 모든 차원(deeperdarker:otherside 등)은 대상이 아니다.
//      → kubejs:rrpg 2구역 숲의 naturalist:bear / naturalist:boar(rrpg_zone_spawn · RRPG_MobSpawner /summon)는
//        100% 그대로 유지된다. RRPG_MobSpawner_Server_v1.js 와는 차원 집합이 서로 겹치지 않는다.
//
// ── Rhino 규칙 ─────────────────────────────────────────────
//   · var 만 · 화살표 함수/템플릿 문자열/let/const 금지.
//   · event.cancel() 은 try/catch 밖에서 마지막에 1회 (EventExit 예외를 삼키지 않게).
//
// ── 로그 ───────────────────────────────────────────────────
//   logs/kubejs/server.log → [NaturalistLifeBlock] 으로 시작하는 줄
(function () {
  'use strict'
  var TAG = '[NaturalistLifeBlock]'
  var BLOCK_NS = 'naturalist'
  var DIM_OVERWORLD = 'minecraft:overworld'
  var DIM_NETHER = 'minecraft:the_nether'
  var DIM_END = 'minecraft:the_end'
  // 생활 월드 3종만 — 모험·보스 차원(kubejs:rrpg · kubejs:rrpg_boss)은 절대 대상 아님
  var LIFE_DIMS = [DIM_OVERWORLD, DIM_NETHER, DIM_END]
  var SWEEP_INTERVAL_TICKS = 50   // 2.5초마다 잔여 개체 정리 (RRPG_MobSpawner 잔존 정리와 같은 주기)
  var STATS = { joinBlocked: 0, swept: 0, sweeps: 0, logged: 0, errors: 0 }
  var WARNED = {}
  var tickCount = 0

  function warnOnce(key, err) {
    if (WARNED[key]) return
    WARNED[key] = true
    STATS.errors++
    try { console.error(TAG + ' ' + key + ' 오류: ' + err) } catch (e) {}
  }

  // Life_Server_v6.js · RRPG_MobSpawner_Server_v1.js levelDimId 와 같은 방식
  function levelDimId(level) {
    if (!level) return ''
    try {
      var d = level.dimension
      if (d) return String(typeof d === 'function' ? d().location() : d)
    } catch (e1) {}
    try { return String(level.dimension().location()) } catch (e2) {}
    return ''
  }

  function isLifeDim(dim) {
    return dim === DIM_OVERWORLD || dim === DIM_NETHER || dim === DIM_END
  }

  function isPlayerLike(x) {
    if (!x || typeof x === 'boolean') return false
    try { if (x.player === true) return true } catch (e0) {}
    try { if (typeof x.isPlayer === 'function' && x.isPlayer()) return true } catch (e1) {}
    try { if (String(x.type) === 'minecraft:player') return true } catch (e2) {}
    try { if (typeof x.getType === 'function' && String(x.getType()) === 'minecraft:player') return true } catch (e3) {}
    return false
  }

  // 엔티티 종류 문자열 — 'naturalist:bear' · 'EntityType[naturalist:bear]' 둘 다 대비
  function rawTypeOf(ent) {
    var raw = ''
    try { var t = ent.type; if (t != null) raw = String(t) } catch (e1) {}
    if (!raw || raw === 'undefined' || raw === 'null') {
      try { var t2 = ent.getType(); if (t2 != null) raw = String(t2) } catch (e2) {}
    }
    if (!raw || raw.indexOf(':') < 0) {
      try { raw = String(ent.getType().kjs$getId()) } catch (e3) {}
    }
    return raw || ''
  }

  function namespaceOf(raw) {
    var s = String(raw == null ? '' : raw)
    var m = s.match(/([a-z0-9_.-]+):([a-z0-9_\/.-]+)/i)
    if (m) return m[1].toLowerCase()
    return ''
  }

  function isNaturalistEntity(ent) {
    if (!ent) return false
    var raw = rawTypeOf(ent)
    if (!raw) return false
    return namespaceOf(raw) === BLOCK_NS
  }

  function isAlive(ent) {
    if (!ent) return false
    try { if (typeof ent.isAlive === 'function' && !ent.isAlive()) return false } catch (e1) {}
    try { if (typeof ent.isRemoved === 'function' && ent.isRemoved()) return false } catch (e2) {}
    return true
  }

  function discardEnt(ent) {
    if (!ent) return false
    try { if (typeof ent.discard === 'function') { ent.discard(); return true } } catch (e0) {}
    try { if (typeof ent.kill === 'function') { ent.kill(); return true } } catch (e1) {}
    return false
  }

  // iterator 우선: getAllEntities 등 Iterable 래퍼는 get(i) 가 O(n^2) 이 될 수 있다 (RRPG_MobSpawner 와 같은 방식)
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

  // 한 생활 월드 차원에 로드된 naturalist:* 개체를 조용히 discard()
  function purgeLevel(level) {
    if (!level) return 0
    var all = []
    try { collectInto(level.getAllEntities(), all) } catch (e0) { warnOnce('getAllEntities', e0); return 0 }
    var n = 0
    var i, ent
    for (i = 0; i < all.length; i++) {
      ent = all[i]
      if (!ent) continue
      if (!isAlive(ent)) continue
      if (isPlayerLike(ent)) continue
      if (!isNaturalistEntity(ent)) continue
      if (discardEnt(ent)) n++
    }
    return n
  }

  // 생활 월드 3종 전체 정리 — 모험·보스 차원은 getLevel 대상에 없다
  function purgeLifeWorlds(server) {
    if (!server) return 0
    var total = 0
    var i, lv
    for (i = 0; i < LIFE_DIMS.length; i++) {
      lv = null
      try { lv = server.getLevel(LIFE_DIMS[i]) } catch (e0) { lv = null }
      if (!lv) continue
      try { total += purgeLevel(lv) } catch (eP) { warnOnce('purge', eP) }
    }
    STATS.sweeps++
    if (total > 0) {
      STATS.swept += total
      // 로그 홍수 방지 — 첫 정리와 50개마다만 남긴다
      if (STATS.logged === 0 || STATS.swept - STATS.logged >= 50) {
        STATS.logged = STATS.swept
        try { console.info(TAG + ' 생활 월드 잔여 naturalist 개체 ' + total + '개 정리 (누적 sweep 제거 ' + STATS.swept + ' · join 차단 ' + STATS.joinBlocked + ')') } catch (eL) {}
      }
    }
    return total
  }

  // ② 새로 들어오는 naturalist:* — 생활 월드 3종에서만 취소 + discard
  try {
    EntityEvents.spawned(function (event) {
      var cancel = false
      var ent = null
      try {
        if (!event) return
        try { ent = event.entity } catch (e0) {}
        if (ent == null) { try { ent = event.getEntity() } catch (e1) {} }
        if (!ent) return
        var lv = null
        try { lv = event.level } catch (e2) {}
        if (!lv) { try { lv = ent.level } catch (e3) {} }
        var dim = levelDimId(lv)
        if (!isLifeDim(dim)) return
        if (isPlayerLike(ent)) return
        if (!isNaturalistEntity(ent)) return
        cancel = true
      } catch (eS) { warnOnce('spawned', eS); cancel = false }
      if (cancel) {
        STATS.joinBlocked++
        try { discardEnt(ent) } catch (eD) {}
      }
      // cancel 은 try/catch 밖에서 마지막으로 — KubeJS 이벤트 종료 예외를 삼키지 않게
      if (cancel) event.cancel()
    })
  } catch (eRegSp) {
    console.error(TAG + ' EntityEvents.spawned 등록 실패: ' + eRegSp)
  }

  // ③ 서버 시작 직후 1회 정리
  try {
    ServerEvents.loaded(function (event) {
      try {
        var server = null
        try { server = event.server } catch (e0) {}
        if (!server) return
        purgeLifeWorlds(server)
      } catch (eL) { warnOnce('loaded', eL) }
    })
  } catch (eRegLd) {
    console.error(TAG + ' ServerEvents.loaded 등록 실패: ' + eRegLd)
  }

  // ③ 2.5초마다 잔여 개체 sweep
  try {
    ServerEvents.tick(function (event) {
      tickCount++
      try {
        if (tickCount % SWEEP_INTERVAL_TICKS !== 0) return
        var server = null
        try { server = event.server } catch (e0) {}
        if (!server) return
        purgeLifeWorlds(server)
      } catch (eT) { warnOnce('tick', eT) }
    })
  } catch (eRegTk) {
    console.error(TAG + ' ServerEvents.tick 등록 실패: ' + eRegTk)
  }

  console.info(TAG + ' 로드 완료 — 생활 월드 3종 naturalist:* 진입 차단 + 잔여 개체 정리(2.5초) · 모험 차원(kubejs:rrpg·rrpg_boss) 무간섭')
})()
