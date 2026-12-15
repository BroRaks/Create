// GraveWaypoint_Client_v1.js
// 서버가 무덤 파괴를 알려주면 Xaero Minimap 사망 웨이포인트 중
// 그 무덤에 해당하는 것만 지운다. 본인 클라이언트에서만 실행된다.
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

;(() => {
  var CHANNEL = 'gravewaypoint:remove'
  var NEAR_LIMIT_SQ = 16 * 16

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
    var nearest = null
    var nearestSq = NEAR_LIMIT_SQ
    candidates.forEach(c => {
      if (c.x === data.deathX && c.y === data.deathY && c.z === data.deathZ) exact = c
      var dSq = (c.x - data.graveX) * (c.x - data.graveX)
        + (c.y - data.graveY) * (c.y - data.graveY)
        + (c.z - data.graveZ) * (c.z - data.graveZ)
      if (dSq < nearestSq) { nearestSq = dSq; nearest = c }
    })
    return exact || nearest
  }

  function removeXaeroDeathpoint(data) {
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
        if (data.dim) {
          var dimId = ''
          try { dimId = normalizeDim(String(world.getDimId())) } catch (e2) {}
          if (dimId && dimId !== data.dim) return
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
      } catch (e4) { warn('Xaero 삭제 실패: ' + e4) }
    })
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

  var tickCount = 0
  ClientEvents.tick(event => {
    tickCount++
    if (tickCount % 100 !== 0) return
    try {
      var HudMod = Java.loadClass('xaero.common.HudMod')
      var Options = Java.loadClass(
        'xaero.hud.minimap.common.config.option.MinimapProfiledConfigOptions')
      var manager = HudMod.INSTANCE.getHudConfigs().getClientConfigManager()
      var current = manager.getEffective(Options.DELETE_REACHED_DEATHPOINTS)
      if (current && String(current) === 'true') {
        var Bool = Java.loadClass('java.lang.Boolean')
        manager.getCurrentProfile().set(
          Options.DELETE_REACHED_DEATHPOINTS, Bool.valueOf(false))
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
      try { removeXaeroDeathpoint(data) } catch (e0) { warn('Xaero 처리 실패: ' + e0) }
      removeFtbDeathpoint(data)
    } catch (e) { warn('처리 실패: ' + e) }
  })
})()
