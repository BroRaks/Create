// kubejs/server_scripts/LuminousBeastsLifeBlock_Server_v1.js
// 🚫 Luminous Beasts(luminous_beasts 1.2.8) 생활 월드 개체 완전 차단 · 잔여 개체 정리 (v1 · 2026-12-28)
//
// ── 왜 필요한가 ──────────────────────────────────────────────
  //   형락님 지시(2026-12-28): "Legendary Monsters / Block Factory's Bosses / Luminous Beasts / 이거도 넣고 차단잘해" +
  //     "Qliphoth Awakening / Aquamirae 넣고 잘막아줘" — 보스 모드 5종 한 세트 · 생활 월드 영향 0.
//   · "생활 월드에 영향 0" 기준 — **생활 월드 3종(minecraft:overworld · the_nether · the_end)에서
//     luminous_beasts:* 엔티티가 어떤 경로로든 들어오는 것을 전부 막고, 이미 로드된 잔여 개체도 지운다.**
//     (EntityJoinLevelEvent 라서 자연 스폰 · 청크 로드 복원 · /summon · 스폰 알 · 스포너 · 구조물 소환 ·
//      MOB_SUMMONED 소환수 · 코드 addFreshEntity · 투사체 · 아이템 엔티티까지 사유를 가리지 않는다.)
//   · 명시 태그(rrpg_boss · rrpg_boss_spore · rrpg_boss_add · rrpg_boss_minion · rrpg_boss_void · rrpg_dragon_boss ·
//     rrpg_dummy · rrpg_zone_spawn · rrpg_mob)가 붙은 소환만 예외로 통과시킨다 — 나중에 RRPG 보스/몹으로 꺼내 쓸 때
//     `/summon luminous_beasts:<id> ~ ~ ~ {Tags:["rrpg_boss"]}` 처럼 태그를 붙이면 된다.
//   · 모험·보스 차원(kubejs:rrpg · kubejs:rrpg_boss)과 그 밖의 차원은 이 파일의 대상이 아니다 —
//     모험 차원은 RRPG_MobSpawner_Server_v1.js 가 그대로 관리한다(무변경).
//   · 개체: tree_ent · cherry_tree_ent · hermit_king · golden_hermit_king · mummy · red_mummy · yeti · arid_yeti · vile_gator · frigid_gator · bone_stalker · bogged_bone_stalker · piglin_executioner · basalt_executioner · mushlin_king · the_furnace · soul_furnace · horseless_headsman · witch_doctor · woodland_witch_doctor · luminous_moth · phoenix · sea_viper · scarecrow 등
//
// ── 같은 차단의 다른 층 ─────────────────────────────────────────
//   · 자연 스폰: RpgModSpawnBlock_Server_v1.js BLOCK_NS('luminous_beasts' · EXTRA_MOB_SUMMONED_NS) +
//     pack/config/incontrol/spawn.json 기본 월드 규칙 2개 · biome_modifier 26(add_spawns 20 → no-op · add_features 6 → #kubejs:isolation_empty) · placed_feature 6 placement [] · pack/config/Luminous_Beasts_Configuration.toml(자연 스폰 20종 false · 생성물 rarity 0.0 · Beast Pit 0.0 · Modded Biomes Support false).
//   · 구조물: data/luminous_beasts/ 구조물 structure_set/structure 없음 — 세계 생성물 6종(normal/rare cocoon · phoenixnest · rarephoenixnest · viperegg · rareviperegg.nbt)은 placed_feature 6 + biome_modifier 6 으로만 생성(빈 바이옴 + placement [] 로 0건).
//   · 드롭: LuminousBeastsDropBlock_Server_v1.js (전 차원 LivingDropsEvent + ItemEntity) · loot_table 66(blocks 38 · entities 28) pools [].
//   · 조합법: LuminousBeastsRecipeBlock_Server_v1.js · JEI: LuminousBeastsJeiHide_Client_v1.js.
//
// ── Rhino 규칙 ─────────────────────────────────────────────
//   · var 만 · 화살표 함수/템플릿 문자열/let/const 금지.
//   · event.cancel() 은 try/catch 밖에서 마지막에 1회 (EventExit 예외를 삼키지 않게).
//
// ── 로그 ───────────────────────────────────────────────────
//   logs/kubejs/server.log → [LuminousBeastsLife] 로 시작하는 줄
(function () {
  'use strict'
  var TAG = '[LuminousBeastsLife]'
  var BLOCK_NS = 'luminous_beasts'
  var DIM_OVERWORLD = 'minecraft:overworld'
  var DIM_NETHER = 'minecraft:the_nether'
  var DIM_END = 'minecraft:the_end'
  // 생활 월드 3종만 — 모험·보스 차원(kubejs:rrpg · kubejs:rrpg_boss)과 다른 차원은 절대 대상 아님
  var LIFE_DIMS = [DIM_OVERWORLD, DIM_NETHER, DIM_END]
  // 명시 태그가 붙은 소환만 예외 허용 (RRPG 보스·소환수·허수아비·구역 스폰 태그 + 향후 일반 몹용 rrpg_mob)
  var ALLOW_TAGS = {
    'rrpg_boss': true, 'rrpg_boss_spore': true, 'rrpg_boss_add': true, 'rrpg_boss_minion': true,
    'rrpg_boss_void': true, 'rrpg_dragon_boss': true, 'rrpg_dummy': true, 'rrpg_zone_spawn': true,
    'rrpg_mob': true
  }
  var SWEEP_INTERVAL_TICKS = 50   // 2.5초마다 잔여 개체 정리 (RRPG_MobSpawner · NaturalistLifeBlock 과 같은 주기)
  var STATS = { joinBlocked: 0, tagAllowed: 0, swept: 0, sweeps: 0, logged: 0, errors: 0 }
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

  // 엔티티 종류 문자열 — 'luminous_beasts:ferrous_wroughtnaut' · 'EntityType[luminous_beasts:ferrous_wroughtnaut]' 둘 다 대비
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

  function namespaceOf(raw) {
    // 정규식 제거 — parseTypeLower 캐시 사용
    var id = parseTypeLower(raw == null ? '' : String(raw))
    if (!id) return ''
    return id.substring(0, id.indexOf(':'))
  }

  function isBlockedEntity(ent) {
    if (!ent) return false
    var raw = rawTypeOf(ent)
    if (!raw) return false
    return namespaceOf(raw) === BLOCK_NS
  }

  // RRPG_MobSpawner hasTag 와 같은 방식 — ent.getTags() iterator
  function hasTag(ent, tag) {
    try {
      if (typeof ent.getTags !== 'function') return false
      var tags = ent.getTags()
      if (!tags) return false
      var it = tags.iterator()
      var n = 0
      while (it.hasNext() && n < 64) {
        n++
        if (String(it.next()) === tag) return true
      }
    } catch (e) {}
    return false
  }

  function hasAllowedTag(ent) {
    var k
    for (k in ALLOW_TAGS) {
      if (ALLOW_TAGS.hasOwnProperty(k) && hasTag(ent, k)) return true
    }
    return false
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

  // 한 생활 월드 차원에 로드된 luminous_beasts:* 개체를 조용히 discard() (허용 태그 개체는 유지)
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
      if (!isBlockedEntity(ent)) continue
      if (hasAllowedTag(ent)) continue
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
        try { console.info(TAG + ' 생활 월드 잔여 luminous_beasts 개체 ' + total + '개 정리 (누적 sweep 제거 ' + STATS.swept + ' · join 차단 ' + STATS.joinBlocked + ')') } catch (eL) {}
      }
    }
    return total
  }

  // ② 새로 들어오는 luminous_beasts:* — 생활 월드 3종에서만 취소 + discard (허용 태그 소환은 통과)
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
        // 초고속 가드: 바닐라(minecraft:) 개체는 어떤 차단 namespace 에도 속하지 않는다 (낙하 블록·아이템·경험치 구슬 등 즉시 종료)
        var fastId = ''
        try { var ft0 = ent.type; if (ft0 != null) fastId = parseTypeLower(String(ft0)) } catch (eFast0) {}
        if (fastId.indexOf('minecraft:') === 0) return
        if (isPlayerLike(ent)) return
        if (!isBlockedEntity(ent)) return
        if (hasAllowedTag(ent)) { STATS.tagAllowed++; return }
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

  console.info(TAG + ' 로드 완료 — 생활 월드 3종 luminous_beasts:* 진입 차단(명시 태그 소환만 허용) + 잔여 개체 정리(2.5초) · 모험 차원(kubejs:rrpg·rrpg_boss) 무간섭')
})()
