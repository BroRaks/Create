// GraveWaypoint_Server_v1.js
// 무덤(gravestone:gravestone)을 부수면 무덤 소유자 클라이언트의
// FTB Chunks 사망 웨이포인트(지도 아이콘)를 그 자리 것만 지운다.
//
// - 사망 아이콘 생성: FTB Chunks death_waypoints (config/ftbchunks-client.snbt)
// - 빛기둥 제거: in_world_waypoints: false (월드 내 아이콘+빛기둥 동시 off, 지도 아이콘 유지)
// - 소유자가 오프라인이면 server.persistentData에 쌓아뒀다가 로그인 때 보낸다.
// - 웅크리기 회수(sneak_pickup)는 기본 off라 파괴 경로만 감지한다.
//   폭발 등으로 무덤이 사라지는 경우는 감지하지 않는다.

;(() => {
  var CHANNEL = 'gravewaypoint:remove'
  var PENDING_KEY = 'gravewaypoint_pending'
  var GRAVE_ID = 'gravestone:gravestone'

  function warn(msg) {
    try { console.warn('[GraveWaypoint] ' + msg) } catch (e) {}
  }

  // 무덤 블록 엔티티에서 소유자 UUID와 사망 좌표를 읽는다.
  // GraveStoneTileEntity.getDeath() -> Death.getPlayerUUID() / getBlockPos() / getDimension()
  function readGrave(event) {
    var be = null
    try { be = event.block.entity } catch (e0) { be = null }
    if (!be) {
      try {
        var BlockPos = Java.loadClass('net.minecraft.core.BlockPos')
        var pos = new BlockPos(event.block.x, event.block.y, event.block.z)
        be = event.level.getBlockEntity(pos)
      } catch (e1) { be = null }
    }
    if (!be || typeof be.getDeath !== 'function') return null
    var death = be.getDeath()
    if (!death) return null
    var owner = ''
    try { owner = String(death.getPlayerUUID()) } catch (e2) { owner = '' }
    if (!owner || owner === '00000000-0000-0000-0000-000000000000') return null

    var dx = event.block.x, dy = event.block.y, dz = event.block.z
    try {
      var dp = death.getBlockPos()
      dx = dp.getX(); dy = dp.getY(); dz = dp.getZ()
    } catch (e3) {}
    var dim = ''
    try { dim = String(event.level.dimension().location()) } catch (e4) { dim = '' }
    if (!dim) {
      try { dim = String(death.getDimension()) } catch (e5) { dim = '' }
    }
    return {
      owner: owner,
      dim: dim,
      graveX: event.block.x, graveY: event.block.y, graveZ: event.block.z,
      deathX: dx, deathY: dy, deathZ: dz
    }
  }

  function payloadOf(g) {
    return {
      dim: g.dim,
      graveX: g.graveX, graveY: g.graveY, graveZ: g.graveZ,
      deathX: g.deathX, deathY: g.deathY, deathZ: g.deathZ
    }
  }

  // 오프라인 소유자용 대기열: "uuid|dim|gx,gy,gz|dx,dy,dz" 줄 단위
  function queuePending(server, g) {
    try {
      var root = server.persistentData
      var cur = ''
      try { cur = String(root.getString(PENDING_KEY) || '') } catch (e0) { cur = '' }
      var line = [g.owner, g.dim,
        g.graveX + ',' + g.graveY + ',' + g.graveZ,
        g.deathX + ',' + g.deathY + ',' + g.deathZ].join('|')
      var lines = cur ? cur.split('\n') : []
      if (lines.indexOf(line) === -1) lines.push(line)
      if (lines.length > 200) lines = lines.slice(lines.length - 200)
      root.putString(PENDING_KEY, lines.join('\n'))
    } catch (e1) { warn('대기열 저장 실패: ' + e1) }
  }

  function flushPending(player) {
    try {
      var server = player.server
      var root = server.persistentData
      var cur = String(root.getString(PENDING_KEY) || '')
      if (!cur) return
      var uuid = String(player.uuid)
      var keep = []
      cur.split('\n').forEach(line => {
        if (!line) return
        var parts = line.split('|')
        if (parts.length !== 4 || parts[0] !== uuid) { keep.push(line); return }
        var gv = parts[2].split(',').map(Number)
        var dv = parts[3].split(',').map(Number)
        try {
          player.sendData(CHANNEL, {
            dim: parts[1],
            graveX: gv[0], graveY: gv[1], graveZ: gv[2],
            deathX: dv[0], deathY: dv[1], deathZ: dv[2]
          })
        } catch (e0) { keep.push(line) }
      })
      root.putString(PENDING_KEY, keep.join('\n'))
    } catch (e1) { warn('대기열 전송 실패: ' + e1) }
  }

  BlockEvents.broken(event => {
    try {
      if (!event.block || String(event.block.id) !== GRAVE_ID) return
      var g = readGrave(event)
      if (!g) return
      var server = event.server
      var ownerPlayer = null
      try {
        var src = null
        try { src = server.players } catch (e00) { src = null }
        if (!src) {
          try { src = server.playerList.players } catch (e01) { src = null }
        }
        if (src && typeof src.size === 'function') {
          for (var i = 0; i < Number(src.size()); i++) {
            var p = src.get(i)
            if (p && String(p.uuid) === g.owner) ownerPlayer = p
          }
        } else if (src && src.length !== undefined) {
          for (var j = 0; j < src.length; j++) {
            if (src[j] && String(src[j].uuid) === g.owner) ownerPlayer = src[j]
          }
        }
      } catch (e0) {}
      if (ownerPlayer) {
        try { ownerPlayer.sendData(CHANNEL, payloadOf(g)) }
        catch (e1) { queuePending(server, g) }
      } else {
        queuePending(server, g)
      }
    } catch (e2) { warn('무덤 파괴 처리 실패: ' + e2) }
  })

  PlayerEvents.loggedIn(event => {
    try { flushPending(event.player) } catch (e) { warn('로그인 처리 실패: ' + e) }
  })
})()
