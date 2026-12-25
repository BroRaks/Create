// GraveWaypoint_Client_v1.js
// 서버가 무덤 파괴를 알려주면 Xaero Minimap 사망 웨이포인트 중
// 그 무덤에 해당하는 것만 지운다. 본인 클라이언트에서만 실행된다.
//
// 2026-12-22 Xaero's Minimap 모드 제거: 미니맵 API(xaero.hud.minimap …)가 없는 게 기본이다.
//   · hasMinimap() 이 한 번만 확인해 없으면 Xaero 처리·죽은 설정 보정을 건너뛴다.
//   · 지울 Xaero 사망 아이콘이 없으므로 무덤 파괴 알림은 '처리 완료(ACK)'로 응답해
//     서버 persistentData 대기열이 영원히 남거나 30초마다 재전송되지 않게 한다.
//
// 사망 아이콘은 Xaero deathpoint가 담당한다 (월드에서 아이콘만 보이고
// 빛기둥이 없다). FTB Chunks 사망 웨이포인트는 config에서 꺼져 있다.
// 기존에 쌓인 FTB 사망 아이콘도 같은 좌표면 같이 지운다.
//
// Xaero API (xaerominimap 26.6.0 jar 확인):
//   BuiltInHudModules.MINIMAP.getCurrentSession() -> MinimapSession
//   session.getWorldManager().getAutoWorld()/getCurrentWorld() -> MinimapWorld
//   world.getIterableWaypointSets() -> WaypointSet.getWaypoints()
//   Waypoint.getPurpose().isDeath() / getX() getY() getZ()
//   session.getWaypointSession().getDeleter()
//     .begin() / .add(Waypoint) / .deleteCollected(session, world, allSets)
//
// Xaero 기본값 delete_reached_deathpoints=true면 사망 지점 4블록 안에
// 들어가는 순간 아이콘이 자동 삭제된다. 무덤을 부술 때만 지우기로 했으므로
// 이 옵션만 강제로 끈다 (다른 Xaero 개인 설정은 건드리지 않음).
//
// 2026-12-26 모험 차원 사망 위치 안 찍히게 (형락님: "모험월드에서는 사망위치 안찍히게해줘"):
//   · 모험 차원(kubejs:rrpg · kubejs:rrpg_boss)에서는 DEATHPOINTS/OLD_DEATHPOINTS를
//     강제로 끄고, 생활 월드 등 그 외 차원에서는 기존대로 켠다.
//     (DeathpointHandler.createDeathpoint가 DEATHPOINTS 값으로 새 사망 웨이포인트의
//      비활성 여부를 정하는 것을 xaerominimap 26.6.0 jar에서 확인했다.)
//   · 옵션만으로는 비활성 상태로 데이터가 남을 수 있어, 모험 차원에 있는 동안
//     그 차원 월드에 남은 사망/이전 사망 웨이포인트를 주기적으로 지운다.
//     이미 찍혀 있던 모험 차원 사망 위치도 다음 입장 후 정리된다.
//     생활 월드 사망 웨이포인트는 건드리지 않는다.

;(() => {
  var CHANNEL = 'gravewaypoint:remove'
  var ACK_CHANNEL = 'gravewaypoint:ack'
  // 사망 좌표와 정확히 일치하는 아이콘이 없을 때만 쓰는 근접 허용 범위.
  // 예전 16블록 최근접은 근처 다른 사망 아이콘을 지울 수 있어 4블록으로 좁히고,
  // 후보가 여럿이면(어느 것인지 확정 불가) 지우지 않는다.
  var NEAR_LIMIT_SQ = 4 * 4
  var DIM_RRPG = 'kubejs:rrpg'
  var DIM_BOSS = 'kubejs:rrpg_boss'

  var mc = null
  try { mc = Java.loadClass('net.minecraft.client.Minecraft').getInstance() } catch (eMc) { mc = null }

  var __dimCache = null
  function clientDimId() {
    var __now = Date.now()
    if (__dimCache && (__now - __dimCache.at) < 250) return __dimCache.id
    var out = ''
    try {
      var lv = mc ? mc.level : null
      if (lv) {
        try { out = String(lv.dimension().location()) } catch (e0) { out = '' }
        if (!out || out === 'undefined') {
          try { var d0 = lv.dimension; if (d0 !== undefined && d0 !== null) out = String(d0) } catch (e1) {}
        }
      }
    } catch (e2) {}
    if (out === 'undefined' || out === 'null') out = ''
    __dimCache = { id: out, at: __now }
    return out
  }

  function isAdventureDim(dim) {
    return dim === DIM_RRPG || dim === DIM_BOSS
  }

  function warn(msg) {
    try { console.warn('[GraveWaypoint] ' + msg) } catch (e) {}
  }

  function normalizeDim(raw) {
    var s = String(raw || '')
    var matches = s.match(/[a-z0-9_.-]+:[a-z0-9_\/.-]+/g)
    if (!matches || matches.length === 0) return ''
    return matches[matches.length - 1]
  }

  function toList(iterable) {
    var list = []
    if (!iterable) return list
    try {
      var it = iterable.iterator()
      while (it.hasNext()) list.push(it.next())
    } catch (e0) {
      try { iterable.forEach(v => list.push(v)) } catch (e1) {}
    }
    return list
  }

  function pickTarget(candidates, data) {
    var exact = null
    var near = []
    candidates.forEach(c => {
      if (!exact && c.x === data.deathX && c.y === data.deathY && c.z === data.deathZ) exact = c
      var dSq = (c.x - data.graveX) * (c.x - data.graveX)
        + (c.y - data.graveY) * (c.y - data.graveY)
        + (c.z - data.graveZ) * (c.z - data.graveZ)
      if (dSq <= NEAR_LIMIT_SQ) near.push(c)
    })
    if (exact) return exact
    // 근접 후보가 정확히 하나일 때만 지운다 — 여럿이면 남의 아이콘을 지울 수 있다
    return near.length === 1 ? near[0] : null
  }

  // Xaero's Minimap 이 설치돼 있을 때만 미니맵 전용 API(xaero.hud.minimap …)를 쓴다.
  // (모드 목록은 게임 실행 중 바뀌지 않으므로 결과를 한 번만 확인해 기억한다.)
  var minimapChecked = false
  var minimapPresent = false
  function hasMinimap() {
    if (minimapChecked) return minimapPresent
    minimapChecked = true
    minimapPresent = false
    try {
      Java.loadClass('xaero.hud.minimap.BuiltInHudModules')
      minimapPresent = true
    } catch (e0) {
      minimapPresent = false
    }
    return minimapPresent
  }

  // 반환: true = 처리 완료(지웠거나 그 차원에 아이콘 없음 → ACK 가능)
  //       false = 아직 못 지움(차원 다름·세션 없음 → ACK 안 함, 서버가 다시 보낸다)
  function removeXaeroDeathpoint(data) {
    // 미니맵 모드가 없으면 지울 Xaero 사망 아이콘도 없다 → 처리 완료로 본다(ACK 전송).
    if (!hasMinimap()) return true
    var BuiltInHudModules = Java.loadClass('xaero.hud.minimap.BuiltInHudModules')
    var session = BuiltInHudModules.MINIMAP.getCurrentSession()
    if (!session) return false
    var wm = session.getWorldManager()
    var worlds = []
    try { var aw = wm.getAutoWorld(); if (aw) worlds.push(aw) } catch (e0) {}
    try {
      var cw = wm.getCurrentWorld()
      if (cw && worlds.indexOf(cw) === -1) worlds.push(cw)
    } catch (e1) {}

    var sawDim = false
    var failed = false
    worlds.forEach(world => {
      try {
        if (data.dim) {
          var dimId = ''
          try { dimId = normalizeDim(String(world.getDimId())) } catch (e2) {}
          if (dimId && dimId !== data.dim) return
          if (dimId === data.dim) sawDim = true
        } else {
          sawDim = true
        }
        var candidates = []
        toList(world.getIterableWaypointSets()).forEach(set => {
          toList(set.getWaypoints()).forEach(w => {
            try {
              if (!w.getPurpose() || !w.getPurpose().isDeath()) return
              candidates.push({ w: w, x: w.getX(), y: w.getY(), z: w.getZ() })
            } catch (e3) {}
          })
        })
        var target = pickTarget(candidates, data)
        if (!target) return
        var deleter = session.getWaypointSession().getDeleter()
        deleter.begin()
        deleter.add(target.w)
        deleter.deleteCollected(session, world, true)
      } catch (e4) { failed = true; warn('Xaero 삭제 실패: ' + e4) }
    })
    // 해당 차원의 월드를 실제로 확인했을 때만 완료로 본다.
    // 다른 차원에 있으면 sawDim=false → ACK를 보내지 않아 대기열에 남는다.
    return sawDim && !failed
  }

  // 기존 FTB 사망 아이콘 정리 (새로 생기지는 않음)
  function removeFtbDeathpoint(data) {
    try {
      var FTBChunksAPI = Java.loadClass('dev.ftb.mods.ftbchunks.api.FTBChunksAPI')
      var api = FTBChunksAPI.clientApi()
      if (!api) return
      var opt = null
      if (data.dim) {
        try {
          var ResourceKey = Java.loadClass('net.minecraft.resources.ResourceKey')
          var ResourceLocation = Java.loadClass('net.minecraft.resources.ResourceLocation')
          var Registries = Java.loadClass('net.minecraft.core.registries.Registries')
          opt = api.getWaypointManager(
            ResourceKey.create(Registries.DIMENSION, ResourceLocation.parse(data.dim)))
        } catch (e0) { opt = null }
      }
      if (!opt || (typeof opt.isPresent === 'function' && !opt.isPresent())) {
        try { opt = api.getWaypointManager() } catch (e1) { opt = null }
      }
      if (!opt) return
      var manager = (typeof opt.isPresent === 'function')
        ? (opt.isPresent() ? opt.get() : null) : opt
      if (!manager) return
      var candidates = []
      toList(manager.getAllWaypoints()).forEach(w => {
        try {
          if (!w.isDeathpoint()) return
          var p = w.getPos()
          candidates.push({ w: w, x: p.getX(), y: p.getY(), z: p.getZ() })
        } catch (e2) {}
      })
      var target = pickTarget(candidates, data)
      if (target) manager.removeWaypoint(target.w)
    } catch (e3) {}
  }

  function nbtStr(data, key) {
    if (!data) return ''
    try {
      if (typeof data.getString === 'function') return String(data.getString(key) || '')
    } catch (e) {}
    return String(data[key] || '')
  }

  function nbtNum(data, key) {
    if (!data) return 0
    try {
      if (typeof data.getDouble === 'function'
        && (typeof data.contains !== 'function' || data.contains(key))) {
        return Number(data.getDouble(key))
      }
    } catch (e) {}
    var n = Number(data[key])
    return isNaN(n) ? 0 : n
  }

  // 모험 차원 월드에 남은 사망/이전 사망 웨이포인트를 전부 지운다.
  // 차원 ID가 모험 차원으로 확인되는 월드만 건드려 생활 월드 사망 위치는 지우지 않는다.
  function cleanupAdventureDeathpoints() {
    if (!hasMinimap()) return
    var BuiltInHudModules = Java.loadClass('xaero.hud.minimap.BuiltInHudModules')
    var session = BuiltInHudModules.MINIMAP.getCurrentSession()
    if (!session) return
    var wm = session.getWorldManager()
    var worlds = []
    try { var aw = wm.getAutoWorld(); if (aw) worlds.push(aw) } catch (e0) {}
    try {
      var cw = wm.getCurrentWorld()
      if (cw && worlds.indexOf(cw) === -1) worlds.push(cw)
    } catch (e1) {}

    worlds.forEach(world => {
      try {
        var dimId = ''
        try { dimId = normalizeDim(String(world.getDimId())) } catch (e2) {}
        if (!isAdventureDim(dimId)) return
        var targets = []
        toList(world.getIterableWaypointSets()).forEach(set => {
          toList(set.getWaypoints()).forEach(w => {
            try {
              if (w.getPurpose() && w.getPurpose().isDeath()) targets.push(w)
            } catch (e3) {}
          })
        })
        if (targets.length === 0) return
        var deleter = session.getWaypointSession().getDeleter()
        deleter.begin()
        targets.forEach(w => deleter.add(w))
        deleter.deleteCollected(session, world, true)
      } catch (e4) { warn('모험 차원 사망 웨이포인트 정리 실패: ' + e4) }
    })
  }

  var tickCount = 0
  var lastDim = null
  ClientEvents.tick(event => {
    tickCount++
    var dim = clientDimId()
    var adventure = isAdventureDim(dim)
    var dimChanged = dim !== lastDim
    if (dimChanged) lastDim = dim

    // 모험 차원에 있는 동안 남은 사망 웨이포인트 정리 (입장 직후 + 1초마다).
    // 사망 직후 부활 전에도 돌아 비활성 데이터까지 남지 않게 한다.
    if (adventure && (dimChanged || tickCount % 20 === 0)) {
      try { cleanupAdventureDeathpoints() } catch (eC) {}
    }

    // 설정 강제: 차원이 바뀐 즉시 + 5초마다 재확인.
    // 모험 차원에서는 사망 지점을 끄고, 그 외(생활 월드 등)에서는 기존대로 켠다.
    if (!dimChanged && tickCount % 100 !== 0) return
    try {
      if (!hasMinimap()) return
      var HudMod = Java.loadClass('xaero.common.HudMod')
      var Options = Java.loadClass(
        'xaero.hud.minimap.common.config.option.MinimapProfiledConfigOptions')
      var manager = HudMod.INSTANCE.getHudConfigs().getClientConfigManager()
      var Bool = Java.loadClass('java.lang.Boolean')
      var current = manager.getEffective(Options.DELETE_REACHED_DEATHPOINTS)
      if (current && String(current) === 'true') {
        manager.getCurrentProfile().set(
          Options.DELETE_REACHED_DEATHPOINTS, Bool.valueOf(false))
      }
      // 사망지점 표시/유지: 생활 월드에서는 최신+이전 사망지점 전부 표시(기존 동작),
      // 모험 차원에서는 둘 다 꺼서 사망 위치가 찍히지 않게 한다.
      var wantDeathpoints = !adventure
      var dp = manager.getEffective(Options.DEATHPOINTS)
      if (!dp || String(dp) !== String(wantDeathpoints)) {
        manager.getCurrentProfile().set(Options.DEATHPOINTS, Bool.valueOf(wantDeathpoints))
      }
      var oldDp = manager.getEffective(Options.OLD_DEATHPOINTS)
      if (!oldDp || String(oldDp) !== String(wantDeathpoints)) {
        manager.getCurrentProfile().set(Options.OLD_DEATHPOINTS, Bool.valueOf(wantDeathpoints))
      }
    } catch (e) {}
  })

  NetworkEvents.dataReceived(CHANNEL, event => {
    try {
      var d = event.data
      var data = {
        dim: normalizeDim(nbtStr(d, 'dim')),
        graveX: nbtNum(d, 'graveX'), graveY: nbtNum(d, 'graveY'), graveZ: nbtNum(d, 'graveZ'),
        deathX: nbtNum(d, 'deathX'), deathY: nbtNum(d, 'deathY'), deathZ: nbtNum(d, 'deathZ')
      }
      var done = false
      try { done = removeXaeroDeathpoint(data) } catch (e0) { warn('Xaero 처리 실패: ' + e0) }
      removeFtbDeathpoint(data)
      if (done) {
        try {
          var Mc = Java.loadClass('net.minecraft.client.Minecraft')
          var mc = Mc.getInstance()
          if (mc && mc.player) mc.player.sendData(ACK_CHANNEL, data)
        } catch (e1) {}
      }
    } catch (e) { warn('처리 실패: ' + e) }
  })
})()
