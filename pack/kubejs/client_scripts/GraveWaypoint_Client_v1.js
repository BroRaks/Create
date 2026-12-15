// GraveWaypoint_Client_v1.js
// 서버가 무덤 파괴를 알려주면 FTB Chunks 사망 웨이포인트 중
// 그 무덤에 해당하는 것만 지운다. 본인 클라이언트에서만 실행된다.
//
// FTB API (ftb-chunks 2101.1.25 jar 확인):
//   FTBChunksAPI.clientApi().getWaypointManager(ResourceKey<Level>)
//     -> Optional<WaypointManager>
//   WaypointManager.getAllWaypoints() / removeWaypoint(Waypoint)
//   Waypoint.isDeathpoint() / getPos()

;(() => {
  var CHANNEL = 'gravewaypoint:remove'
  // 무덤이 사망 지점에서 밀려 놓일 수 있어, 정확히 일치하는 게 없으면
  // 무덤 좌표에서 이 거리 안의 가장 가까운 사망 아이콘 하나만 지운다.
  var NEAR_LIMIT_SQ = 16 * 16

  function warn(msg) {
    try { console.warn('[GraveWaypoint] ' + msg) } catch (e) {}
  }

  function normalizeDim(raw) {
    var s = String(raw || '')
    var matches = s.match(/[a-z0-9_.-]+:[a-z0-9_\/.-]+/g)
    if (!matches || matches.length === 0) return ''
    // "ResourceKey[minecraft:dimension / minecraft:overworld]" 형태면 마지막 것
    return matches[matches.length - 1]
  }

  function waypointManager(dimId) {
    var FTBChunksAPI = Java.loadClass('dev.ftb.mods.ftbchunks.api.FTBChunksAPI')
    var api = FTBChunksAPI.clientApi()
    if (!api) return null
    var opt = null
    if (dimId) {
      try {
        var ResourceKey = Java.loadClass('net.minecraft.resources.ResourceKey')
        var ResourceLocation = Java.loadClass('net.minecraft.resources.ResourceLocation')
        var Registries = Java.loadClass('net.minecraft.core.registries.Registries')
        var key = ResourceKey.create(Registries.DIMENSION, ResourceLocation.parse(dimId))
        opt = api.getWaypointManager(key)
      } catch (e0) { opt = null }
    }
    if (!opt || (typeof opt.isPresent === 'function' && !opt.isPresent())) {
      // 차원 지정이 실패하면 현재 차원 매니저로 폴백
      try { opt = api.getWaypointManager() } catch (e1) { opt = null }
    }
    if (!opt) return null
    if (typeof opt.isPresent === 'function') return opt.isPresent() ? opt.get() : null
    return opt
  }

  function removeDeathpoint(data) {
    var dimId = normalizeDim(data.dim)
    var manager = waypointManager(dimId)
    if (!manager) return

    var all = manager.getAllWaypoints()
    var list = []
    try {
      var it = all.iterator()
      while (it.hasNext()) list.push(it.next())
    } catch (e0) {
      try { all.forEach(w => list.push(w)) } catch (e1) {}
    }

    var exact = null
    var nearest = null
    var nearestSq = NEAR_LIMIT_SQ
    list.forEach(w => {
      try {
        if (!w.isDeathpoint()) return
        var p = w.getPos()
        var x = p.getX(), y = p.getY(), z = p.getZ()
        if (x === data.deathX && y === data.deathY && z === data.deathZ) exact = w
        var dSq = (x - data.graveX) * (x - data.graveX)
          + (y - data.graveY) * (y - data.graveY)
          + (z - data.graveZ) * (z - data.graveZ)
        if (dSq < nearestSq) { nearestSq = dSq; nearest = w }
      } catch (e2) {}
    })

    var target = exact || nearest
    if (target) {
      try { manager.removeWaypoint(target) } catch (e3) { warn('삭제 실패: ' + e3) }
    }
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

  NetworkEvents.dataReceived(CHANNEL, event => {
    try {
      var d = event.data
      removeDeathpoint({
        dim: nbtStr(d, 'dim'),
        graveX: nbtNum(d, 'graveX'), graveY: nbtNum(d, 'graveY'), graveZ: nbtNum(d, 'graveZ'),
        deathX: nbtNum(d, 'deathX'), deathY: nbtNum(d, 'deathY'), deathZ: nbtNum(d, 'deathZ')
      })
    } catch (e) { warn('처리 실패: ' + e) }
  })
})()
