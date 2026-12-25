// kubejs/server_scripts/TownNpc_Server_v1.js
// 🧙 모험가 마을 자체 NPC 3인방 + 허수아비 동쪽 작업대 — 서버
//   필요: startup_scripts/TownNpc_Shared_v1.js · mods-src/raks_mobs (raks_mobs:town_npc)
//
//   1) 상인 3명(무기·갑옷·잡화)만 자동 배치·중복 정리한다.
//      대장장이·감정사·전직관의 기존 개체는 역할 목록에서 빠져 마을 청크 로드 시 정리된다.
//   2) 허수아비 동쪽 모루(-996,65,516)=강화, 마법부여대(-996,65,518)=각인,
//      숫돌(-996,65,520)=감정을 설치·유지한다. 이 정확한 3개만 커스텀 창을 열고,
//      다른 모루·마법부여대·숫돌은 바닐라 화면을 유지한다.
//   3) 직업 선택은 능력치 탭 Lv.5, 전직 8종은 능력치 탭 아래 전직 창(Lv.20+첫 보스)에서 한다.
//   4) OP 명령어 /RRPG마을NPC [목록|재생성|정리] (권한 2)
//
//   Rhino 규칙: var 만 · 화살표/템플릿 금지 · cancel 은 try/catch 밖에서 · global 새 키 대입 없음.
(function () {
  'use strict'

  var CORE = (typeof global !== 'undefined' && global) ? global.TownNpcCore : null
  if (!CORE) {
    console.error('[마을NPC] kubejs/startup_scripts/TownNpc_Shared_v1.js 가 없습니다. 파일을 넣고 게임을 "재시작"하세요.')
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
  var INTERACT_RANGE = Number(CORE.INTERACT_RANGE) || 9.0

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
  function nbtStr(data, key) {
    if (!data) return ''
    try {
      if (typeof data.getString === 'function') return String(data.getString(key) || '')
    } catch (e1) {}
    var s = ''
    try { var v = data[key]; if (v !== undefined && v !== null) s = String(v) } catch (e2) { s = '' }
    if (s.length >= 2 && s.charAt(0) === '"' && s.charAt(s.length - 1) === '"') s = s.substring(1, s.length - 1)
    return s
  }

  // ── 공통 읽기 헬퍼 (RRPG_MobSpawner 와 같은 방식) ─────────────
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

  // ── 역할 판정 ─────────────────────────────────────────────────
  //   TownNpc.getRole() (1순위) → 태그 town_npc_<key> (2순위). 모르면 ''.
  function roleOf(ent) {
    if (!ent) return ''
    try {
      var r = ent.getRole()
      if (r !== undefined && r !== null) {
        var s = String(r)
        if (CORE.roleByKey(s)) return s
      }
    } catch (e1) {}
    try {
      var tags = ent.getTags()
      if (tags) {
        var it = tags.iterator()
        var n = 0
        while (it.hasNext() && n < 64) {
          n++
          var t = String(it.next())
          if (t.indexOf('town_npc_') === 0) {
            var k = t.substring(10)
            if (CORE.roleByKey(k)) return k
          }
        }
      }
    } catch (e2) {}
    return ''
  }

  function collectNpcs(level) {
    var out = []
    if (!level) return out
    var all = []
    try { collectInto(level.getAllEntities(), all) } catch (e1) {
      try { collectInto(level.entities, all) } catch (e2) {}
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

  // 마을 청크(마을 중심 + 상인 자리)가 실제로 로드돼 있는가.
  //   · 플레이어가 마을 근처에 없으면 언로드 상태 — 이때는 아무것도 하지 않는다(억지 로드·소환 금지).
  //   · 청크 API 를 알 수 없는 환경(목 등)은 판단 불가로 보고 허용(true).
  function villageLoaded(level) {
    if (!level) return false
    try {
      if (typeof level.hasChunk === 'function') {
        if (!level.hasChunk(Math.floor(VX / 16), Math.floor(VZ / 16))) return false
        for (var i = 0; i < ROLES.length; i++) {
          var rx = Math.floor((VX + Number(ROLES[i].dx)) / 16)
          var rz = Math.floor((VZ + Number(ROLES[i].dz)) / 16)
          if (!level.hasChunk(rx, rz)) return false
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

  // 같은 자리(±1.8블록)에 이미 선 town_npc 가 있는지 — 중복 소환 방지
  function npcNearSpot(list, x, z) {
    if (!list) return null
    for (var i = 0; i < list.length; i++) {
      var e = list[i]
      if (!e) continue
      try { if (typeof e.isRemoved === 'function' && e.isRemoved()) continue } catch (e0) {}
      var dx = Number(e.x) - x, dz = Number(e.z) - z
      if (dx * dx + dz * dz <= 1.8 * 1.8) return e
    }
    return null
  }

  // 마을 주변 청크를 확실히 올린다 (소환·조회가 언로드 청크에서 실패하지 않게)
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

  function spawnRole(server, role) {
    if (!server || !role) return false
    var x = VX + Number(role.dx)
    var z = VZ + Number(role.dz)
    var yaw = Number(role.yaw)
    if (!isFinite(yaw)) yaw = 0
    // CustomName 은 JSON 텍스트 컴포넌트 — TownNpc.readAdditionalSaveData 의 Role 로도 같은 이름이 붙는다.
    var cmd = 'execute in ' + DIM + ' run summon ' + ENTITY_ID + ' ' +
      x.toFixed(1) + ' ' + FY + ' ' + z.toFixed(1) + ' ' +
      '{Tags:["town_npc","town_npc_' + role.key + '"],Role:"' + role.key + '",' +
      'CustomName:\'{"text":"' + role.name + '"}\',CustomNameVisible:1b,' +
      'Invulnerable:1b,PersistenceRequired:1b,Silent:1b,Rotation:[' + yaw.toFixed(1) + 'f,0f]}'
    try {
      var n = server.runCommandSilent(cmd)
      // runCommandSilent 반환값: 성공 명령 수. 0 이면 소환 실패.
      if (typeof n === 'number' && isFinite(n)) return n > 0
      return true
    } catch (e1) {
      warnOnce('summon', e1)
      return false
    }
  }

  function dist2ToRole(ent, role) {
    var dx = Number(ent.x) - (VX + Number(role.dx))
    var dz = Number(ent.z) - (VZ + Number(role.dz))
    return dx * dx + dz * dz
  }

  // 소환 실패·연속 미유지 백오프 — 60초에 1번만 재시도(5초 틱마다 도배·중복 소환 방지)
  var SPAWN_BACKOFF_MS = 60000
  var lastSpawnPassAt = 0
  var lastFailLogAt = 0
  var roleAttemptAt = {}   // 역할별 마지막 소환 시도 시각(성공·실패 모두)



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

  // 허수아비 동쪽 작업대 3개를 설치·유지한다. 이미 맞는 블록이면 건드리지 않는다.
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

  // 상인 3명 보장 + 중복·불량 정리. opts: { force:boolean } (force=island built 표식 무시 · 청크 언로드/백오프 무시)
  function ensureNpcs(server, opts) {
    var o = opts || {}
    var res = { ok: false, spawned: 0, removed: 0, kept: 0, total: 0, failed: 0, backoff: 0, byRole: {} }
    var level = getRrpgLevel(server)
    if (!level) { res.reason = 'no_dim'; return res }
    if (!o.force) {
      var built = false
      try { built = String(server.persistentData.getString(BUILT_KEY) || '') === '1' } catch (e0) {}
      if (!built) { res.reason = 'not_built'; return res }
    }
    // ① 마을 청크가 로드돼 있을 때만 (force 명령만 예외) — 언로드 청크 억지 로드/소환 금지
    if (!o.force && !villageLoaded(level)) { res.reason = 'chunk_unloaded'; return res }
    ensureChunks(level)
    res.workstations = ensureWorkstations(server)
    var npcs = collectNpcs(level)
    var byKey = {}
    var i, k
    for (i = 0; i < npcs.length; i++) {
      var ent = npcs[i]
      var key = roleOf(ent)
      if (!key) {
        if (discardEnt(ent)) res.removed++
        continue
      }
      if (!byKey[key]) byKey[key] = []
      byKey[key].push(ent)
    }
    var nowMs = Date.now()
    var spawnedThisPass = 0
    for (k = 0; k < ROLES.length; k++) {
      var role = ROLES[k]
      var list = byKey[role.key] || []
      if (list.length === 0) {
        // ③ 같은 자리에 이미 town_npc 가 서 있으면 중복 소환 금지
        var spotX = VX + Number(role.dx), spotZ = VZ + Number(role.dz)
        var blocker = npcNearSpot(npcs, spotX, spotZ)
        if (blocker) {
          res.kept++
          res.byRole[role.key] = 'kept_near'
          continue
        }
        // ② 직전 소환 시도(성공·실패) 후 60초 안에는 다시 소환하지 않는다 — 실패/직시 언로드 시 도배 방지
        var lastAt = Number(roleAttemptAt[role.key] || 0)
        if (!o.force && lastAt > 0 && nowMs - lastAt < SPAWN_BACKOFF_MS) {
          res.backoff++
          res.byRole[role.key] = 'backoff'
          continue
        }
        roleAttemptAt[role.key] = nowMs
        if (spawnRole(server, role)) { res.spawned++; spawnedThisPass++; res.byRole[role.key] = 'spawned' }
        else { res.failed++; res.byRole[role.key] = 'failed' }
        continue
      }
      // 가장 가까운 1명만 남기고 나머지 중복 정리
      var bestIdx = 0
      var bestD = dist2ToRole(list[0], role)
      for (i = 1; i < list.length; i++) {
        var d = dist2ToRole(list[i], role)
        if (d < bestD) { bestD = d; bestIdx = i }
      }
      for (i = 0; i < list.length; i++) {
        if (i === bestIdx) continue
        if (discardEnt(list[i])) res.removed++
      }
      res.kept++
      res.byRole[role.key] = 'kept'
    }
    res.total = res.spawned + res.kept
    res.ok = true
    if (res.spawned > 0) lastSpawnPassAt = nowMs
    return res
  }

  function clearAllNpcs(server) {
    var level = getRrpgLevel(server)
    if (!level) return 0
    ensureChunks(level)
    var npcs = collectNpcs(level)
    var n = 0
    for (var i = 0; i < npcs.length; i++) {
      if (discardEnt(npcs[i])) n++
    }
    return n
  }

  function listNpcs(server) {
    var level = getRrpgLevel(server)
    var out = []
    if (!level) return out
    var npcs = collectNpcs(level)
    for (var i = 0; i < npcs.length; i++) {
      var e = npcs[i]
      out.push({
        role: roleOf(e), uuid: uuidOf(e),
        x: Number(e.x), y: Number(e.y), z: Number(e.z),
        name: (function () { try { return String(e.getName().getString()) } catch (er) { return '' } })()
      })
    }
    return out
  }

  function nearRole(player, roleKey, range) {
    if (!player) return false
    var role = CORE.roleByKey(roleKey)
    if (!role) return false
    if (entityDimId(player) !== DIM) return false
    var dx = Number(player.x) - (VX + Number(role.dx))
    var dz = Number(player.z) - (VZ + Number(role.dz))
    var r = Number(range) || INTERACT_RANGE
    return dx * dx + dz * dz <= r * r
  }

  // ── 우클릭 → 역할별 UI ─────────────────────────────────────────
  var lastTouch = {}
  // 2026-12-24: 모험가 마을 상인 3명은 생활 상점(Shop_*)이 아니라 RRPG 전용 상점(RpgShop_*)을 연다.
  function openShop(player, shopKey) {
    var RS = null
    try { RS = global.RpgShop } catch (e0) { RS = null }
    if (RS && RS.srv && typeof RS.srv.openShop === 'function') {
      try { RS.srv.openShop(player, shopKey); return true } catch (e1) { warnOnce('openShop', e1) }
    }
    tell(player, '§e[상점] RRPG 상점 모듈을 찾지 못했어요. 잠시 후 다시 시도해 주세요.')
    return false
  }
  function openForgeCore(method, player) {
    var fc = null
    try { fc = global.ForgeCore } catch (e0) { fc = null }
    if (fc && typeof fc[method] === 'function') {
      try { fc[method](player); return true } catch (e1) { warnOnce(method, e1) }
    }
    return false
  }
  function openForRole(player, roleKey) {
    if (!player) return false
    if (roleKey === 'weapon' || roleKey === 'armor' || roleKey === 'general') {
      return openShop(player, roleKey)
    }
    return false
  }

  // ItemEvents.entityInteracted(= PlayerInteractEvent.EntityInteract) — 우클릭한 대상이 town_npc 일 때만 처리.
  function handleEntityInteract(event) {
    var isNpc = false
    try {
      if (!event) return
      var target = null
      try { target = event.target } catch (e0) { target = null }
      if (target == null) { try { target = event.getTarget() } catch (e1) {} }
      if (target == null) return
      if (entityIdOf(target) !== ENTITY_ID) return
      isNpc = true
      var player = null
      try { player = event.entity } catch (e2) { player = null }
      if (player == null) { try { player = event.getEntity() } catch (e3) {} }
      if (!player) return
      var roleKey = roleOf(target)
      if (!roleKey) return
      // 양손·중복 패킷 방지 — 같은 플레이어 250ms 1회
      var now = Date.now()
      var uid = uuidOf(player)
      if (now - Number(lastTouch[uid] || 0) < 250) return
      lastTouch[uid] = now
      openForRole(player, roleKey)
    } catch (err) {
      warnOnce('interact', err)
    }
    // cancel 은 try/catch 밖에서 — KubeJS 1.21 은 EventExit 예외로 취소한다
    if (isNpc) event.cancel()
  }

  try {
    ItemEvents.entityInteracted(function (event) { handleEntityInteract(event) })
  } catch (eRegI) { console.error(TAG + ' ItemEvents.entityInteracted 등록 실패: ' + eRegI) }

  // 허수아비 동쪽 작업대 3개만 커스텀 창. 좌표·차원·블록이 모두 맞을 때만 가로챈다.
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

  // ── 주기 보장 ─────────────────────────────────────────────────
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
          // 마을 청크가 실제로 로드돼 있을 때만 — 언로드 상태에서 억지 소환(5초 도배) 금지
          if (!villageLoaded(lvTick)) return
          if (!bootChecked) bootChecked = true
          var r = ensureNpcs(server, {})
          // ② 실제 변경(새로 소환·정리)이 있을 때만 1줄 출력. 새로 0 · 정리 0 이면 로그 없음.
          if (r && r.ok && (r.spawned > 0 || r.removed > 0 || (r.workstations && r.workstations.placed > 0))) {
            console.info(TAG + ' 마을 NPC 보장 — 새로 ' + r.spawned + '명 · 정리 ' + r.removed + '명 · 유지 ' + r.kept + '명 · 작업대 설치 ' + (r.workstations ? r.workstations.placed : 0) + '개')
          } else if (r && r.failed > 0) {
            // 소환 실패 — 60초에 1번만 경고(60초 백오프와 같은 주기)
            var nowMsTick = Date.now()
            if (nowMsTick - lastFailLogAt >= SPAWN_BACKOFF_MS) {
              lastFailLogAt = nowMsTick
              console.info(TAG + ' 마을 NPC 소환 실패 ' + r.failed + '명 — 60초 뒤 재시도')
            }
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
        ensureNpcs(server, {})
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
    lines.push('§6[마을NPC] §f현재 ' + list.length + '명 (모험가 마을 ' + VX + ', ' + VZ + ')')
    for (var i = 0; i < ROLES.length; i++) {
      var r = ROLES[i]
      var found = null
      for (var j = 0; j < list.length; j++) {
        if (list[j].role === r.key) { found = list[j]; break }
      }
      if (found) {
        lines.push('§a  · ' + r.name + ' (' + r.key + ') §7' + found.x.toFixed(1) + ', ' + found.y.toFixed(1) + ', ' + found.z.toFixed(1) + ' §8' + found.uuid)
      } else {
        lines.push('§c  · ' + r.name + ' (' + r.key + ') — 없음')
      }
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
    var removed = clearAllNpcs(server)
    var r = ensureNpcs(server, { force: true })
    var msg = '§6[마을NPC] §f재생성 완료 — 기존 ' + removed + '명 정리 · 새로 ' + r.spawned + '명 소환 (총 ' + r.total + '명)'
    if (p) tell(p, msg)
    console.info(TAG + ' /RRPG마을NPC 재생성 — removed=' + removed + ' spawned=' + r.spawned + ' total=' + r.total)
    return 1
  }
  function cmdClean(ctx) {
    var server = null
    try { server = ctx.source.server } catch (e0) {}
    var p = null
    try { p = ctx.source.player } catch (e1) {}
    if (!server) return 0
    var r = ensureNpcs(server, { force: true })
    var msg = '§6[마을NPC] §f정리 완료 — 중복·불량 ' + r.removed + '명 정리 · 새로 ' + r.spawned + '명 소환 · 유지 ' + r.kept + '명 (총 ' + r.total + '명)'
    if (p) tell(p, msg)
    console.info(TAG + ' /RRPG마을NPC 정리 — removed=' + r.removed + ' spawned=' + r.spawned + ' kept=' + r.kept + ' total=' + r.total)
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
    ensureNpcs: ensureNpcs,
    ensureWorkstations: ensureWorkstations,
    openWorkstation: openWorkstation,
    clearAllNpcs: clearAllNpcs,
    listNpcs: listNpcs,
    spawnRole: spawnRole,
    roleOf: roleOf,
    entityIdOf: entityIdOf,
    nearRole: nearRole,
    openForRole: openForRole,
    handleEntityInteract: handleEntityInteract,
    listRoles: function () { return ROLES },
    villageLoaded: villageLoaded,
    SPAWN_BACKOFF_MS: SPAWN_BACKOFF_MS,
    resetBackoff: function () { lastSpawnPassAt = 0; lastFailLogAt = 0; roleAttemptAt = {} }
  }

  console.info(TAG + '로드 완료 — 모험가 마을 상인 3인방 + 허수아비 동쪽 작업대 3개 (강화·각인·감정) · /RRPG마을NPC 재생성|목록|정리')
})()
