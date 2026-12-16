// GraveWaypoint_Server_v1.js
// 무덤(gravestone:gravestone)을 부수면 무덤 소유자 클라이언트의
// Xaero Minimap 사망 웨이포인트를 그 자리 것만 지운다.
//
// - 사망 아이콘 생성: Xaero deathpoint (기본값 on, 월드에서 아이콘만 보이고 빛기둥 없음)
// - FTB Chunks 사망 웨이포인트는 config/ftbchunks-client.snbt에서 꺼져 있다.
// - 소유자가 오프라인이면 server.persistentData에 쌓아뒀다가 로그인 때 보낸다.
// - 삭제 ACK(gravewaypoint:ack)를 받을 때까지 대기열에 남긴다. 소유자가 다른 차원에
//   있어 클라이언트가 지우지 못하면 ACK가 오지 않으므로, 로그인 때와 30초마다 다시 보낸다.
//   (예전에는 보내자마자 지워서 차원이 다르면 아이콘이 영구히 남았다)
// - 웅크리기 회수(sneak_pickup)는 기본 off라 파괴 경로만 감지한다.
//   폭발 등으로 무덤이 사라지는 경우는 감지하지 않는다.

;(() => {
  var CHANNEL = 'gravewaypoint:remove'
  var ACK_CHANNEL = 'gravewaypoint:ack'
  var PENDING_KEY = 'gravewaypoint_pending'
  var GRAVE_ID = 'gravestone:gravestone'

  function warn(msg) {
    try { console.warn('[GraveWaypoint] ' + msg) } catch (e) {}
  }

  // 차원 표기는 클라이언트(GraveWaypoint_Client_v1 normalizeDim)와 똑같이
  // 'minecraft:overworld' 형태로 맞춘다. 대기열 줄·전송 payload·클라이언트 ACK가
  // 전부 이 형태여야 ACK로 대기열 줄을 지울 수 있다.
  // (ResourceKey[...] 같은 원본 표기가 섞이면 ACK dim과 달라져 줄이 영원히 남는다)
  function normalizeDim(raw) {
    var s = String(raw || '')
    var matches = s.match(/[a-z0-9_.-]+:[a-z0-9_\/.-]+/g)
    if (!matches || matches.length === 0) return ''
    return matches[matches.length - 1]
  }

  // 이 KubeJS 빌드에서 level.dimension 은 함수가 아니라 'minecraft:overworld'
  // 문자열로 읽히는 프로퍼티다 (dimension().location() 은 항상 예외).
  // Life_Server_v5 levelDimId 와 같은 방식.
  function levelDimId(level) {
    if (!level) return ''
    try {
      var d = level.dimension
      if (d) return normalizeDim(typeof d === 'function' ? d().location() : d)
    } catch (e1) {}
    try { return normalizeDim(level.dimension().location()) } catch (e2) {}
    return ''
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
    var dim = levelDimId(event.level)
    if (!dim) {
      try { dim = normalizeDim(death.getDimension()) } catch (e5) { dim = '' }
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

  // 대기열은 ACK가 올 때까지 지우지 않는다 — 여기서는 보내기만 한다
  function flushPending(player) {
    try {
      var server = player.server
      var root = server.persistentData
      var cur = String(root.getString(PENDING_KEY) || '')
      if (!cur) return
      var uuid = String(player.uuid)
      cur.split('\n').forEach(line => {
        if (!line) return
        var parts = line.split('|')
        if (parts.length !== 4 || parts[0] !== uuid) return
        var gv = parts[2].split(',').map(Number)
        var dv = parts[3].split(',').map(Number)
        try {
          player.sendData(CHANNEL, {
            dim: normalizeDim(parts[1]),
            graveX: gv[0], graveY: gv[1], graveZ: gv[2],
            deathX: dv[0], deathY: dv[1], deathZ: dv[2]
          })
        } catch (e0) {}
      })
    } catch (e1) { warn('대기열 전송 실패: ' + e1) }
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

  // 클라이언트가 "지웠거나, 그 차원에 아이콘이 없다"고 확인하면 대기열에서 뺀다.
  // 보낸 사람 본인의 줄만 지울 수 있다 (남의 대기열을 지우는 패킷 방지).
  NetworkEvents.dataReceived(ACK_CHANNEL, event => {
    try {
      var player = event.player
      if (!player) return
      var d = event.data
      var ackUuid = String(player.uuid)
      var ackDim = normalizeDim(nbtStr(d, 'dim'))
      var ackGrave = nbtNum(d, 'graveX') + ',' + nbtNum(d, 'graveY') + ',' + nbtNum(d, 'graveZ')
      var ackDeath = nbtNum(d, 'deathX') + ',' + nbtNum(d, 'deathY') + ',' + nbtNum(d, 'deathZ')
      var root = player.server.persistentData
      var cur = String(root.getString(PENDING_KEY) || '')
      if (!cur) return
      var keep = cur.split('\n').filter(l => {
        if (!l) return false
        var parts = l.split('|')
        if (parts.length !== 4) return true
        // dim은 정규화해서 비교 — 예전에 원본 표기(ResourceKey[...])로 쌓인 줄도 지워진다
        return !(parts[0] === ackUuid && normalizeDim(parts[1]) === ackDim
          && parts[2] === ackGrave && parts[3] === ackDeath)
      })
      if (keep.length !== cur.split('\n').filter(l => l).length) {
        root.putString(PENDING_KEY, keep.join('\n'))
      }
    } catch (e) { warn('ACK 처리 실패: ' + e) }
  })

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
      // 온라인이어도 먼저 대기열에 넣고 보낸다 — ACK가 와야 대기열에서 빠진다
      queuePending(server, g)
      if (ownerPlayer) {
        try { ownerPlayer.sendData(CHANNEL, payloadOf(g)) } catch (e1) {}
      }
    } catch (e2) { warn('무덤 파괴 처리 실패: ' + e2) }
  })

  PlayerEvents.loggedIn(event => {
    try { flushPending(event.player) } catch (e) { warn('로그인 처리 실패: ' + e) }
  })

  // 차원을 옮긴 뒤에도 지워지도록 30초마다 대기열을 다시 보낸다 (ACK 오면 그만)
  var tickCount = 0
  ServerEvents.tick(event => {
    tickCount++
    if (tickCount % 600 !== 0) return
    try {
      var cur = String(event.server.persistentData.getString(PENDING_KEY) || '')
      if (!cur) return
      event.server.players.forEach(p => flushPending(p))
    } catch (e) { warn('주기 전송 실패: ' + e) }
  })
})()
