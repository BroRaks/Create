// kubejs/server_scripts/RpgModSpawnBlock_Server_v1.js
// 🚫 RPG 모드 19종 자연 스폰 차단 (v1) — 기본 월드(오버월드·네더·엔드) + RRPG 차원
//
// 형락님 조건(2026-12-20): "기본 world에는 스폰하지 않게 하고 RRPG 월드에도 자연스폰 안하고
// 따로 몹으로 만들꺼야"
//
// ── 막는 것 / 안 막는 것 ──────────────────────────────────────
//   막음 : 아래 19개 모드의 몹이 NATURAL(자연 스폰) · CHUNK_GENERATION(청크 생성) ·
//          STRUCTURE(구조물) · PATROL(순찰) 사유로 스폰되는 것.
//          대상 차원 = minecraft:overworld · minecraft:the_nether · minecraft:the_end ·
//          kubejs:rrpg 뿐이다. (Deeper and Darker 의 otherside 등 다른 차원은 건드리지 않음)
//   허용 : /summon(COMMAND) · 스폰 알(SPAWN_EGG) · KubeJS/명령으로 직접 소환 ·
//          사육(BREEDING) · 양동이 · 보스가 부르는 소환수(MOB_SUMMONED) 등.
//          → "따로 몹으로 만들기" 스폰 알·소환을 막지 않는다.
//
// ── 왜 EntityEvents.spawned 가 아니라 checkSpawn 인가 ─────────
//   EntityEvents.spawned 는 EntityJoinLevelEvent 라서 /summon · 스폰 알 · 직접 소환까지
//   구분 없이 취소된다. checkSpawn 은 FinalizeSpawnEvent 라서 event.type(MobSpawnType)이
//   남아 있고, 자연 스폰 사유만 골라 취소할 수 있다.
//
// ── 이중 방어 ─────────────────────────────────────────────────
//   1차: pack/config/incontrol/spawn.json — InControl POSITION + FINALIZE 두 단계에서 deny
//        (자연 스폰 배치 단계에서 먼저 거르고, 마무리 단계에서 한 번 더 거른다)
//   2차: 이 스크립트 — KubeJS EntityEvents.checkSpawn(FinalizeSpawnEvent)에서도 같은 조건으로 취소
//   (InControl 규칙 파일이 빠지거나 읽히지 않아도 이 스크립트가 막고, 이 스크립트가 실패해도
//    InControl 이 막는다. 둘 다 같은 19개 네임스페이스·같은 사유·같은 차원만 대상으로 한다.)
//
// ── 확인한 사실 (jar 바이트코드·데이터 직접 확인) ─────────────
//   · 19개 모드의 실제 엔티티 네임스페이스 — 각 jar 의 assets/<ns>/lang/en_us.json 의
//     entity.<ns>.* 키와 biome_modifier 의 spawners.type 으로 확인.
//     modId 와 다른 것: Born in Chaos = born_in_chaos_v1, Cult of Azazel = netherman,
//     Bosses'Rise = block_factorys_bosses, It Takes a Pillage = takesapillage.
//   · MobSpawnType(1.21.1): NATURAL, CHUNK_GENERATION, SPAWNER, STRUCTURE, BREEDING,
//     MOB_SUMMONED, JOCKEY, EVENT, CONVERSION, REINFORCEMENT, TRIGGERED, BUCKET,
//     SPAWN_EGG, COMMAND, DISPENSER, PATROL, TRIAL_SPAWNER.
//   · KubeJS 2101.7.2 EntityEvents.checkSpawn = FinalizeSpawnEvent.
//     CheckLivingEntitySpawnKubeEvent: getEntity()/getLevel()/getType()/x,y,z,spawner.
//     event.cancel() 은 EventExit 예외를 던지므로 try/catch 안에서 부르지 않는다
//     (Forge_Server_v9.js v9-e 주석과 같은 이유 — 취소가 통째로 먹힌다).
//   · 이 KubeJS 빌드에서 level.dimension 은 'minecraft:overworld' 문자열 프로퍼티다
//     (Life_Server_v6.js · GraveWaypoint_Server_v1.js levelDimId 와 같은 방식으로 읽는다).
//
// ── 로그 ──────────────────────────────────────────────────────
//   logs/kubejs/server.log → [RpgModSpawnBlock] 으로 시작하는 줄
(() => {
  var TAG = '[RpgModSpawnBlock]'

  // 19개 모드의 실제 엔티티 네임스페이스
  var BLOCK_NS = {
    'aquamirae': true,
    'block_factorys_bosses': true,
    'born_in_chaos_v1': true,
    'bosses_of_mass_destruction': true,
    'cataclysm': true,
    'deeperdarker': true,
    'easy_npc': true,
    'golemoverhaul': true,
    'illagerinvasion': true,
    'legendary_monsters': true,
    'luminous_beasts': true,
    'luminous_butterflies': true,
    'luminous_halloween': true,
    'luminous_monsters': true,
    'mowziesmobs': true,
    'naturalist': true,
    'netherman': true,
    'royalvariations': true,
    'takesapillage': true
  }

  // 자연 스폰 사유만 막는다 — COMMAND(/summon) · SPAWN_EGG(스폰 알) · MOB_SUMMONED(소환수) ·
  // BREEDING · BUCKET · DISPENSER 등은 여기에 없다.
  var BLOCK_SPAWN_TYPES = {
    'NATURAL': true,
    'CHUNK_GENERATION': true,
    'STRUCTURE': true,
    'PATROL': true
  }

  // 기본 월드(오버월드·네더·엔드) + RRPG 차원
  var BLOCK_DIMS = {
    'minecraft:overworld': true,
    'minecraft:the_nether': true,
    'minecraft:the_end': true,
    'kubejs:rrpg': true
  }

  // 문자열에서 'ns:path' 의 ns 만 뽑는다 ('entity.minecraft.zombie' 같은 표기도 대비)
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

  // Life_Server_v6.js levelDimId 와 같은 방식
  function levelDimId(level) {
    if (!level) return ''
    try {
      var d = level.dimension
      if (d) return String(typeof d === 'function' ? d().location() : d)
    } catch (e1) {}
    try { return String(level.dimension().location()) } catch (e2) {}
    return ''
  }

  function spawnTypeOf(event) {
    var t = null
    try { t = event.type } catch (e1) {}
    if (t == null) { try { t = event.getType() } catch (e2) {} }
    if (t == null) return ''
    return String(t).toUpperCase()
  }

  try {
    EntityEvents.checkSpawn(function (event) {
      var block = false
      try {
        if (!event) return
        var ent = event.entity
        if (ent == null) return
        var ns = entityNamespace(ent)
        if (ns === '' || BLOCK_NS[ns] !== true) return
        var dim = levelDimId(event.level)
        if (BLOCK_DIMS[dim] !== true) return
        var st = spawnTypeOf(event)
        if (BLOCK_SPAWN_TYPES[st] !== true) return
        block = true
      } catch (err) {
        console.error(TAG + ' 스폰 검사 실패: ' + err)
        block = false
      }
      // cancel 은 try/catch 밖에서 마지막으로 — EventExit 예외를 삼키지 않게
      if (block) event.cancel()
    })
  } catch (eReg) {
    console.error(TAG + ' EntityEvents.checkSpawn 등록 실패: ' + eReg)
  }
})()
