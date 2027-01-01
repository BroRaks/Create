// kubejs/server_scripts/TownNpc_Server_v1.js
// 🧙 모험가 마을 — 작업대 3개 유지 + 남은 상인 NPC 자동 정리 (v2 · 2027-01-01)
//   필요: startup_scripts/TownNpc_Shared_v1.js
//
//   1) 상인 NPC 3명(무기·갑옷·잡화)은 2027-01-01 제거됐다 — 자동 소환하지 않는다.
//      기존 월드에 이미 소환돼 있는 raks_mobs:town_npc 엔티티는 마을 청크가 로드될 때 안전하게 discard 한다.
//      (마을 청크가 언로드면 아무것도 하지 않는다 — 억지 로드·소환 금지)
//      허수아비·다른 몹은 건드리지 않는다(raks_mobs:town_npc 만).
//   2) 허수아비 동쪽 모루(-996,65,516)=강화, 마법부여대(-996,65,518)=각인,
//      숫돌(-996,65,520)=감정을 설치·유지한다. 이 정확한 3개만 커스텀 창을 열고,
//      다른 모루·마법부여대·숫돌은 바닐라 화면을 유지한다.
//   3) 우클릭 상점 상호작용(ItemEvents.entityInteracted)은 제거했다.
//      모험 상점은 모험/보스 월드 인벤토리 사이드 독 「모험상점」 탭(RpgShop_Client_v1.js)으로 연다.
//   4) OP 명령어 /RRPG마을NPC [목록|재생성|정리] (권한 2) — 남은 상인 NPC 정리 · 작업대 점검
//
//   Rhino 규칙: var 만 · 화살표/템플릿 금지 · cancel 은 try/catch 밖에서 · global 새 키 대입 없음.
(function () {
  'use strict'

  var CORE = (typeof global !== 'undefined' && global) ? global.TownNpcCore : null
  if (!CORE) {
    console.error('[마을NPC] kubejs/startup_scripts/TownNpc_Shared_v1.js 가 없습니다. 파일을 넣고 게임을 \"재시작\"하세요.')
    return
  }
  var TAG = '[마을NPC] '
  var DIM = String(CORE.DIM)
  var VX = Number(CORE.VILLAGE_X)
  var VZ = Number(CORE.VILLAGE_Z)
  var FY = Number(CORE.FEET_Y)
  var ENTITY_ID = String(CORE.ENTITY_ID)
  var BUILT_KEY = String(CORE.BUILT_KEY || 'rrpg_built_v10')
  var ROLES = CORE.ROLES || []
  var WORKSTATIONS = CORE.WORKSTATIONS || []

  var WARNED = {}
  function warnOnce(key, err) {
    if (WARNED[key]) return
    WARNED[key] = true
    try { console.error(TAG + key + ' 오류: ' + err) } catch (e) {}
  }
  function tell(p, msg) {
    if (!p) return
    try { p.tell(Text.of(String(msg))) } catch (e1) {
      try { p.tell(String(msg)) } catch (e2) {}
    }
  }

  // ── 공통 읽기 헬퍼 ─────────────────────────────────────────────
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
    try { d = levelDimId(ent.level) } catch (e1) {}
    if (d) return d
    try { d = levelDimId(ent.getLevel()) } catch (e2) {}
    return d
  }
  function entityIdOf(ent) {
    if (!ent) return ''
    var raw = ''
    try { var t = ent.type; if (t != null) raw = String(t) } catch (e1) {}
    if (!raw || raw === 'undefined' || raw === 'null') { try { var t2 = ent.getType(); if (t2 != null) raw = String(t2) } catch (e2) {} }
    if (!raw || raw === 'undefined' || raw === 'null') return ''
    var m = raw.match(/([a-z0-9_.-]+):([a-z0-9_\/.-]+)/i)
    return m ? (m[1].toLowerCase() + ':' + m[2].toLowerCase()) : ''
  }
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
  function uuidOf(ent) {
    try { return String(ent.uuid) } catch (e1) {}
    try { return String(ent.getUUID()) } catch (e2) {}
    return ''
  }
  function discardEnt(ent) {
    if (!ent) return false
    try { if (typeof ent.discard === 'function') { ent.discard(); return true } } catch (e1) {}
    try { if (typeof ent.kill === 'function') { ent.kill(); return true } } catch (e2) {}
    return false
  }
  function getRrpgLevel(server) {
    if (!server) return null
    try { return server.getLevel(DIM) } catch (e1) {}
    return null
  }

  // ── 남은 town_npc 수집 ───────────────────────────────────────────
  function collectNpcs(level) {
    var out = []
    if (!level) return out
    var all = []
    var raw = null
    try { raw = level.getAllEntities() } catch (e1) { raw = null }
    if (raw) collectInto(raw, all)
    if (all.length === 0) {
      try { raw = level.entities } catch (e2) { raw = null }
      if (raw) collectInto(raw, all)
    }
    for (var i = 0; i < all.length; i++) {
      var ent = all[i]
      if (!ent) continue
      if (entityIdOf(ent) !== ENTITY_ID) continue
      try { if (typeof ent.isRemoved === 'function' && ent.isRemoved()) continue } catch (e3) {}
      out.push(ent)
    }
    return out
  }

  // 마을 청크(마을 중심 + 작업대 자리)가 실제로 로드돼 있는가.
  //   · 플레이어가 마을 근처에 없으면 언로드 상태 — 이때는 아무것도 하지 않는다(억지 로드 금지).
  //   · 청크 API 를 알 수 없는 환경(목 등)은 판단 불가로 보고 허용(true).
  function villageLoaded(level) {
    if (!level) return false
    try {
      if (typeof level.hasChunk === 'function') {
        if (!level.hasChunk(Math.floor(VX / 16), Math.floor(VZ / 16))) return false
        for (var i = 0; i < WORKSTATIONS.length; i++) {
          var wx = Math.floor(Number(WORKSTATIONS[i].x) / 16)
          var wz = Math.floor(Number(WORKSTATIONS[i].z) / 16)
          if (!level.hasChunk(wx, wz)) return false
        }
        return true
      }
      if (typeof level.hasChunkAt === 'function') {
        var BP = null
        try { BP = Java.loadClass('net.minecraft.core.BlockPos') } catch (eBp) { BP = null }
        if (BP) return !!level.hasChunkAt(new BP(VX, FY, VZ))
      }
    } catch (eChunk) {}
    return true
  }

  // 마을 주변 청크를 확실히 올린다 (작업대 설치·엔티티 조회가 언로드 청크에서 실패하지 않게)
  function ensureChunks(level) {
    if (!level) return
    var cx0 = Math.floor((VX - 40) / 16), cx1 = Math.floor((VX + 40) / 16)
    var cz0 = Math.floor((VZ - 40) / 16), cz1 = Math.floor((VZ + 40) / 16)
    for (var cx = cx0; cx <= cx1; cx++) {
      for (var cz = cz0; cz <= cz1; cz++) {
        try { level.getChunk(cx, cz) } catch (e1) {}
      }
    }
  }

  function blockIdAt(level, x, y, z) {
    if (!level) return ''
    try {
      var b = level.getBlock(x, y, z)
      if (b) {
        try { var a = String(b.id); if (a.indexOf(':') > 0) return a } catch (e1) {}
        try { var a2 = String(b.kjs$getId()); if (a2.indexOf(':') > 0) return a2 } catch (e2) {}
      }
    } catch (e3) {}
    try {
      var BP = Java.loadClass('net.minecraft.core.BlockPos')
      var st = level.getBlockState(new BP(x, y, z))
      var id = String(st.getBlock().kjs$getKey().location())
      if (id.indexOf(':') > 0) return id
    } catch (e4) {}
    return ''
  }

  // 허수아비 동쪽 작업대 3개를 설치·유지한다. 이미 맞는 블록이면 건드리지 않는다. (그대로 보존)
  function ensureWorkstations(server) {
    var level = getRrpgLevel(server)
    var res = { placed: 0, kept: 0, failed: 0 }
    if (!level) return res
    for (var i = 0; i < WORKSTATIONS.length; i++) {
      var w = WORKSTATIONS[i]
      var cur = blockIdAt(level, w.x, w.y, w.z)
      if (cur === w.block) { res.kept++; continue }
      var ok = false
      try {
        var n = server.runCommandSilent('execute in ' + DIM + ' run setblock ' + w.x + ' ' + w.y + ' ' + w.z + ' ' + w.block + ' replace')
        ok = typeof n !== 'number' || n > 0
      } catch (e1) { warnOnce('workstation_' + w.key, e1) }
      if (ok && blockIdAt(level, w.x, w.y, w.z) === w.block) res.placed++
      else if (ok && !cur) res.placed++
      else res.failed++
    }
    return res
  }

  // 남은 town_npc 상인 엔티티를 모두 안전하게 정리한다 (다른 몹·허수아비·작업대는 그대로).
  function purgeNpcs(level) {
    var npcs = collectNpcs(level)
    var removed = 0
    for (var i = 0; i < npcs.length; i++) {
      if (discardEnt(npcs[i])) removed++
    }
    return removed
  }

  // 마을 보장 — 작업대 3개 유지 + 남은 상인 NPC 정리. 소환은 하지 않는다.
  //   opts: { force:boolean } (force = island built 표식 · 청크 언로드 무시)
  function ensureVillage(server, opts) {
    var o = opts || {}
    var res = { ok: false, spawned: 0, removed: 0, kept: 0, total: 0, failed: 0, backoff: 0, byRole: {} }
    var level = getRrpgLevel(server)
    if (!level) { res.reason = 'no_dim'; return res }
    if (!o.force) {
      var built = false
      try { built = String(server.persistentData.getString(BUILT_KEY) || '') === '1' } catch (e0) {}
      if (!built) { res.reason = 'not_built'; return res }
    }
    // ① 마을 청크가 로드돼 있을 때만 (force 명령만 예외) — 언로드 청크 억지 로드 금지
    if (!o.force && !villageLoaded(level)) { res.reason = 'chunk_unloaded'; return res }
    ensureChunks(level)
    res.workstations = ensureWorkstations(server)
    res.removed = purgeNpcs(level)
    res.ok = true
    return res
  }

  // 호환 이름 — 예전 ensureNpcs(소환 보장) 자리. 이제는 정리·작업대 유지만 한다(소환 0).
  function ensureNpcs(server, opts) { return ensureVillage(server, opts) }

  function clearAllNpcs(server) {
    var level = getRrpgLevel(server)
    if (!level) return 0
    ensureChunks(level)
    return purgeNpcs(level)
  }

  function listNpcs(server) {
    var level = getRrpgLevel(server)
    var out = []
    if (!level) return out
    var npcs = collectNpcs(level)
    for (var i = 0; i < npcs.length; i++) {
      var e = npcs[i]
      out.push({
        role: '', uuid: uuidOf(e),
        x: Number(e.x), y: Number(e.y), z: Number(e.z),
        name: (function () { try { return String(e.getName().getString()) } catch (er) { return '' } })()
      })
    }
    return out
  }

  // ── 허수아비 동쪽 작업대 3개만 커스텀 창 ─────────────────────────
  function workstationAt(block) {
    if (!block) return null
    var id = ''
    var x = NaN, y = NaN, z = NaN
    try { id = String(block.id) } catch (e0) {}
    try { x = Number(block.x); y = Number(block.y); z = Number(block.z) } catch (e1) {}
    if (!isFinite(x)) {
      try { var pos = block.pos; x = Number(pos.getX()); y = Number(pos.getY()); z = Number(pos.getZ()) } catch (e2) {}
    }
    for (var i = 0; i < WORKSTATIONS.length; i++) {
      var w = WORKSTATIONS[i]
      if (id === w.block && x === w.x && y === w.y && z === w.z) return w
    }
    return null
  }
  function openWorkstation(player, w) {
    var fc = null
    try { fc = global.ForgeCore } catch (e0) { fc = null }
    if (!fc || !player || !w) return false
    try {
      if (w.key === 'forge' && typeof fc.openForgeWorkstation === 'function') {
        fc.openForgeWorkstation(player, w.x, w.y, w.z); return true
      }
      if (w.key === 'engrave' && typeof fc.openEngrave === 'function') {
        fc.openEngrave(player, 'table', { x: w.x, y: w.y, z: w.z, dim: DIM }); return true
      }
      if (w.key === 'appraise' && typeof fc.openAppraise === 'function') {
        if (typeof fc.rememberBlock === 'function') fc.rememberBlock(player, { x: w.x, y: w.y, z: w.z }, 'appraise')
        fc.openAppraise(player, { mode: 'grindstone', x: w.x, y: w.y, z: w.z }); return true
      }
    } catch (e1) { warnOnce('workstation_open_' + w.key, e1) }
    tell(player, '§c[' + w.name + '] 모듈을 찾지 못했어요. 잠시 후 다시 시도해 주세요.')
    return false
  }
  try {
    BlockEvents.rightClicked(function (event) {
      var hit = null
      try {
        var p = null
        try { p = event.player } catch (e0) { p = null }
        if (!p || entityDimId(p) !== DIM) return
        var hand = ''
        try { hand = String(event.hand) } catch (e1) {}
        if (hand.indexOf('OFF') >= 0) return
        var block = null
        try { block = event.block } catch (e2) { block = null }
        hit = workstationAt(block)
        if (!hit) return
        openWorkstation(p, hit)
      } catch (e3) { warnOnce('workstation_click', e3) }
      if (hit) event.cancel()
    })
  } catch (eRegW) { console.error(TAG + ' BlockEvents.rightClicked 등록 실패: ' + eRegW) }

  // ── 주기 보장 (작업대 유지 + 남은 상인 NPC 정리) ─────────────────
  var tickCount = 0
  var bootChecked = false
  function anyRrpgPlayer(server) {
    var ps = playersOf(server)
    for (var i = 0; i < ps.length; i++) {
      if (entityDimId(ps[i]) === DIM) return true
    }
    return false
  }
  try {
    ServerEvents.tick(function (event) {
      try {
        var server = null
        try { server = event.server } catch (e0) { server = null }
        if (!server) return
        tickCount++
        if (tickCount % 100 !== 0) return
        if (anyRrpgPlayer(server) || !bootChecked) {
          var lvTick = getRrpgLevel(server)
          if (!lvTick) return
          // 마을 청크가 실제로 로드돼 있을 때만 — 언로드 상태에서 억지 로드/작업 금지
          if (!villageLoaded(lvTick)) return
          if (!bootChecked) bootChecked = true
          var r = ensureVillage(server, {})
          // 실제 변경(정리·작업대 설치)이 있을 때만 1줄 출력
          if (r && r.ok && (r.removed > 0 || (r.workstations && r.workstations.placed > 0))) {
            console.info(TAG + ' 마을 정리 — 남은 상인 NPC ' + r.removed + '명 제거 · 작업대 설치 ' +
              (r.workstations ? r.workstations.placed : 0) + '개 · 유지 ' + (r.workstations ? r.workstations.kept : 0) + '개')
          }
        }
      } catch (eTick) { warnOnce('tick', eTick) }
    })
  } catch (eRegT) { console.error(TAG + ' ServerEvents.tick 등록 실패: ' + eRegT) }

  try {
    PlayerEvents.loggedIn(function (event) {
      try {
        var p = null
        try { p = event.player } catch (e0) { p = null }
        if (!p) return
        var server = null
        try { server = p.server } catch (e1) { server = null }
        if (!server) return
        if (entityDimId(p) !== DIM) return
        ensureVillage(server, {})
      } catch (e2) { warnOnce('login', e2) }
    })
  } catch (eRegL) { console.error(TAG + ' PlayerEvents.loggedIn 등록 실패: ' + eRegL) }

  // ── OP 명령어 /RRPG마을NPC [목록|재생성|정리] ────────────────
  function cmdList(ctx) {
    var server = null
    try { server = ctx.source.server } catch (e0) {}
    var p = null
    try { p = ctx.source.player } catch (e1) {}
    var list = listNpcs(server)
    var lines = []
    lines.push('§6[마을NPC] §f남은 상인 NPC ' + list.length + '명 (모험가 마을 ' + VX + ', ' + VZ + ') — 상인 NPC 3명은 제거됐습니다')
    for (var i = 0; i < list.length; i++) {
      var e = list[i]
      lines.push('§c  · ' + (e.name || '상인') + ' §7' + e.x.toFixed(1) + ', ' + e.y.toFixed(1) + ', ' + e.z.toFixed(1) + ' §8' + e.uuid)
    }
    for (var j = 0; j < WORKSTATIONS.length; j++) {
      var w = WORKSTATIONS[j]
      lines.push('§a  · 작업대 ' + w.name + ' §7' + w.x + ', ' + w.y + ', ' + w.z + ' §8' + w.block)
    }
    var out = p ? p : null
    for (var k = 0; k < lines.length; k++) {
      if (out) tell(out, lines[k])
      else console.info(TAG + lines[k])
    }
    return 1
  }
  function cmdRegen(ctx) {
    var server = null
    try { server = ctx.source.server } catch (e0) {}
    var p = null
    try { p = ctx.source.player } catch (e1) {}
    if (!server) return 0
    var r = ensureVillage(server, { force: true })
    var msg = '§6[마을NPC] §f정리 완료 — 남은 상인 NPC ' + r.removed + '명 제거 · 작업대 ' +
      (r.workstations ? (r.workstations.placed + '개 설치 · ' + r.workstations.kept + '개 유지') : '없음') + ' (상인 NPC 는 소환하지 않습니다)'
    if (p) tell(p, msg)
    console.info(TAG + ' /RRPG마을NPC 재생성 — removed=' + r.removed + ' workstationPlaced=' + (r.workstations ? r.workstations.placed : 0))
    return 1
  }
  function cmdClean(ctx) {
    var server = null
    try { server = ctx.source.server } catch (e0) {}
    var p = null
    try { p = ctx.source.player } catch (e1) {}
    if (!server) return 0
    var r = ensureVillage(server, { force: true })
    var msg = '§6[마을NPC] §f정리 완료 — 남은 상인 NPC ' + r.removed + '명 제거 · 작업대 ' +
      (r.workstations ? (r.workstations.placed + '개 설치 · ' + r.workstations.kept + '개 유지') : '없음')
    if (p) tell(p, msg)
    console.info(TAG + ' /RRPG마을NPC 정리 — removed=' + r.removed + ' workstationPlaced=' + (r.workstations ? r.workstations.placed : 0))
    return 1
  }
  try {
    ServerEvents.commandRegistry(function (event) {
      try {
        var C = event.commands
        var root = C.literal('RRPG마을NPC')
        root.requires(function (source) { return source.hasPermission(2) })
        root.executes(function (ctx) { return cmdList(ctx) })
        root.then(C.literal('목록').executes(function (ctx) { return cmdList(ctx) }))
        root.then(C.literal('재생성').executes(function (ctx) { return cmdRegen(ctx) }))
        root.then(C.literal('정리').executes(function (ctx) { return cmdClean(ctx) }))
        event.register(root)
      } catch (eR) { console.error(TAG + ' /RRPG마을NPC 등록 실패: ' + eR) }
    })
  } catch (eRegC) { console.error(TAG + ' commandRegistry 등록 실패: ' + eRegC) }

  // ── QA · 다른 스크립트용 참조 (startup 이 만든 CORE 의 속성만 채운다) ──
  CORE.srv = {
    ensureVillage: ensureVillage,
    ensureNpcs: ensureNpcs,
    ensureWorkstations: ensureWorkstations,
    purgeNpcs: purgeNpcs,
    openWorkstation: openWorkstation,
    clearAllNpcs: clearAllNpcs,
    listNpcs: listNpcs,
    roleOf: function () { return '' },
    entityIdOf: entityIdOf,
    handleEntityInteract: null,
    listRoles: function () { return ROLES },
    villageLoaded: villageLoaded
  }

  console.info(TAG + '로드 완료 — 상인 NPC 3명 제거(남은 town_npc 자동 정리) · 허수아비 동쪽 작업대 3개(강화·각인·감정) 유지 · /RRPG마을NPC 목록|재생성|정리')
})()
