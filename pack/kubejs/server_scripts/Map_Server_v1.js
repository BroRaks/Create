// kubejs/server_scripts/Map_Server_v1.js
// 인벤토리 사이드바형 전용 지도 — 서버 쪽.
// 필요: kubejs/startup_scripts/Map_Shared_v1.js + 클라이언트의 Map_Client_v1.js
//
//   · /지도               → 지도 창 열기 요청 (maptab:state · open=1)
//   · maptab:req 수신     → act:'open' | 'view' · cx,cz(요청 중심 청크)
//   · maptab:state 응답   → 실제 월드 표면 지형색(64x64칸 · 1칸=4블록 = 16x16청크)
//                            + 차원 · 내 좌표/방향 · 같은 차원의 다른 플레이어(파티 여부)
//                            + 웨이포인트(월드 스폰/사망 지점/침대)
//
// 서버 부하 대책
//   · 청크 단위 4x4칸 타일을 60초 캐시 (미로드는 10초 캐시) → 팬·재열기 때 스캔 재사용
//   · 로드되지 않은 청크는 건드리지 않는다 (lv.hasChunk) — 동기 청크 로드 금지. 그 칸은 'zzz'(미탐사).
//   · 캐시 상한 1024청크(FIFO 제거)
// 지형색: Chunk_Server_v1 의 MapColor·getHeight(WORLD_SURFACE) 스캔 방식 + 높이 밝기/미세 잡음.
(() => {
  var M = global.MapCore
  if (!M) {
    console.error('[지도] kubejs/startup_scripts/Map_Shared_v1.js 가 없습니다. 파일을 넣고 게임을 "재시작"하세요.')
    return
  }
  var logTag = '[지도] '
  var G = M.GRID
  var REQ_CH = 'maptab:req'
  var STATE_CH = 'maptab:state'

  // ── 바닐라/모드 클래스 (없어도 동작) ─────────────────────────
  var BlockPosCls = null
  var HeightmapCls = null
  var HM_SURFACE = null
  var ApiCls = null
  var fallbackHeightBudget = 0
  try { BlockPosCls = Java.loadClass('net.minecraft.core.BlockPos') } catch (e0) { BlockPosCls = null }
  try { HeightmapCls = Java.loadClass('net.minecraft.world.level.levelgen.Heightmap$Types') } catch (e1) { HeightmapCls = null }
  if (HeightmapCls) {
    try { HM_SURFACE = HeightmapCls.WORLD_SURFACE } catch (e2) { HM_SURFACE = null }
    if (!HM_SURFACE) { try { HM_SURFACE = HeightmapCls.WORLD_SURFACE_WG } catch (e2b) { HM_SURFACE = null } }
    if (!HM_SURFACE) { try { HM_SURFACE = HeightmapCls.MOTION_BLOCKING } catch (e2c) { HM_SURFACE = null } }
  }
  try { ApiCls = Java.loadClass('dev.ftb.mods.ftbchunks.api.FTBChunksAPI') } catch (e3) { ApiCls = null }
  if (!BlockPosCls) { try { console.warn(logTag + 'BlockPos 클래스를 찾지 못했습니다 — 기본 지형색으로 표시합니다.') } catch (eW0) { } }
  if (!HM_SURFACE) { try { console.warn(logTag + 'Heightmap WORLD_SURFACE 를 찾지 못했습니다 — 대체 높이 읽기를 씁니다.') } catch (eW1) { } }

  // ── 타일 캐시 ────────────────────────────────────────────────
  var TILE_TTL = 60000        // 로드된 청크 타일: 60초
  var TILE_UNLOADED_TTL = 10000
  var TILE_MAX = 1024
  var tiles = {}
  var tileOrder = []

  function nowMs() {
    var t = 0
    try { t = Number(Date.now()) || 0 } catch (e) { t = 0 }
    return t
  }

  function safe(label, fn) {
    try { return fn() } catch (e) {
      console.error(logTag + label + ': ' + e)
      return undefined
    }
  }

  // ── 플레이어 · 월드 도우미 ───────────────────────────────────
  function levelOf(player) {
    var lv = null
    try { lv = player.level } catch (e0) { lv = null }
    if (!lv) { try { lv = player.getLevel() } catch (e1) { lv = null } }
    return lv
  }

  function dimOfLevel(lv) {
    var d = null
    var out = ''
    if (!lv) return ''
    try {
      d = lv.dimension
      if (d) out = M.normalizeDim(typeof d === 'function' ? d().location() : d)
    } catch (e0) { out = '' }
    if (!out) {
      try { out = M.normalizeDim(lv.dimension().location()) } catch (e1) { out = '' }
    }
    return out
  }

  function dimOf(player) {
    return dimOfLevel(levelOf(player))
  }

  function uuidOf(p) {
    var id = null
    try { id = p.uuid } catch (e0) { id = null }
    if (!id) { try { id = p.getUUID() } catch (e1) { id = null } }
    return id === null || id === undefined ? '' : String(id)
  }

  function nameOf(p) {
    var n = ''
    try { n = String(p.username) } catch (e0) { n = '' }
    if (!n) { try { n = String(p.getName().getString()) } catch (e1) { n = '' } }
    if (!n) { try { n = String(p.getName()) } catch (e2) { n = '' } }
    return n || '?'
  }

  // 관전 모드이거나 투명 상태인 플레이어는 지도·목록에서 숨긴다 (본인 아이콘 판정에도 쓴다)
  function isHiddenPlayer(p) {
    var hidden = false
    if (!p) return false
    try { if (typeof p.isSpectator === 'function' && p.isSpectator()) hidden = true } catch (e0) { }
    try { if (!hidden && typeof p.isInvisible === 'function' && p.isInvisible()) hidden = true } catch (e1) { }
    return hidden
  }

  function onlinePlayers(player, serverHint) {
    var out = []
    var server = serverHint || null
    var list = null
    var pl = null
    var n = 0
    var i = 0
    var p = null
    var it = null
    if (!server) { try { server = player.server } catch (e0) { server = null } }
    if (!server) { try { server = player.getServer() } catch (e0b) { server = null } }
    if (!server) return out
    try { list = server.players } catch (e1) { list = null }
    if (!list) { try { list = server.getPlayers() } catch (e2) { list = null } }
    if (!list) {
      try {
        pl = server.getPlayerList()
        if (pl) {
          if (typeof pl.getPlayers === 'function') list = pl.getPlayers()
          else if (pl.players) list = pl.players
        }
      } catch (e3) { list = null }
    }
    if (!list) return out
    try {
      if (typeof list.size === 'function' && typeof list.get === 'function') {
        n = Number(list.size())
        for (i = 0; i < n; i++) {
          p = list.get(i)
          if (p) out.push(p)
        }
      } else if (list.length !== undefined) {
        n = Number(list.length)
        for (i = 0; i < n; i++) {
          p = list[i]
          if (p) out.push(p)
        }
      } else if (typeof list.iterator === 'function') {
        it = list.iterator()
        while (it.hasNext()) {
          p = it.next()
          if (p) out.push(p)
        }
      }
    } catch (e4) {
      try {
        pl = server.getPlayerList()
        if (pl && typeof pl.getPlayers === 'function') {
          it = pl.getPlayers().iterator()
          while (it.hasNext()) {
            p = it.next()
            if (p) out.push(p)
          }
        }
      } catch (e5) { }
    }
    return out
  }

  // ── FTB 팀(파티) 여부 — 실패해도 지도는 그대로 ────────────────
  function partyWith(player, other) {
    var ok = 0
    var a = null
    var m = null
    var td = null
    var id = ''
    if (!ApiCls) return 0
    try {
      a = ApiCls.api()
      if (!a || !a.isManagerLoaded()) return 0
      m = a.getManager()
      if (!m) return 0
      td = m.getOrCreateData(player)
      id = uuidOf(other)
      if (id && td && td.isTeamMember(id)) ok = 1
    } catch (e) { ok = 0 }
    return ok
  }

  // ── 높이 읽기 — Heightmap 이 없거나 실패해도 예외 없이 대체 ──
  function heightAt(lv, bx, bz) {
    var y = NaN
    var top = 320
    var bp = null
    var st = null
    var air = false
    if (HM_SURFACE) {
      try { y = Number(lv.getHeight(HM_SURFACE, bx, bz)) } catch (eh) { y = NaN }
    }
    if (isFinite(y) && y > -128 && y < 512) return y
    // 대체 경로 — 위에서 아래로 가장 높은 비-공기 블록 (호출 횟수 제한)
    if (!BlockPosCls || fallbackHeightBudget <= 0) return 64
    fallbackHeightBudget--
    try { top = Number(lv.getMaxBuildHeight()) - 1 } catch (e0) { top = 320 }
    if (!isFinite(top) || top < 0 || top > 511) top = 320
    try {
      for (y = top; y > -65; y--) {
        bp = new BlockPosCls(bx, y, bz)
        st = lv.getBlockState(bp)
        if (!st) continue
        air = false
        try { air = !!st.isAir() } catch (e1) { air = false }
        if (!air) return y + 1
      }
    } catch (e2) { }
    return 64
  }

  // ── 지형 타일 (청크 하나 = 4x4칸 = 12글자 x 4줄) ─────────────
  //   칸 중심 블록 (cx*16 + i*4 + 2, cz*16 + j*4 + 2) 의 표면 블록 지도색
  //   · 높이 밝기: (y - 40) / 90 → 0.84 ~ 1.14 배
  //   · 자리별 미세 잡음: ±3.5% (지도다운 결)
  function buildTile(lv, ccx, ccz) {
    var rows = []
    var j = 0
    var i = 0
    var bx = 0
    var bz = 0
    var y = 64
    var col = 0x7FB238
    var by = 0
    var bp = null
    var st = null
    var mc = null
    var cv = null
    var r = 0
    var g = 0
    var b = 0
    var hn = 0
    var k = 1
    var hsh = 0
    var row = null
    for (j = 0; j < G.PER_CHUNK; j++) {
      row = []
      for (i = 0; i < G.PER_CHUNK; i++) {
        bx = ccx * 16 + i * 4 + 2
        bz = ccz * 16 + j * 4 + 2
        y = heightAt(lv, bx, bz)
        if (!isFinite(y)) y = 64
        col = 0x7FB238
        try {
          by = Math.floor(y) - 1
          if (by < -64) by = -64
          if (by > 511) by = 511
          if (BlockPosCls) {
            bp = new BlockPosCls(bx, by, bz)
            st = lv.getBlockState(bp)
            if (st) {
              try { mc = st.getMapColor(lv, bp) } catch (eM) { mc = null }
              if (mc !== null && mc !== undefined) {
                cv = null
                try { cv = mc.col } catch (eC) { cv = null }
                if (cv !== null && cv !== undefined && isFinite(Number(cv))) col = Number(cv) | 0
              }
            }
          }
        } catch (ec) { col = 0x7FB238 }
        r = (col >> 16) & 0xFF
        g = (col >> 8) & 0xFF
        b = col & 0xFF
        hn = (y - 40) / 90
        if (hn < 0) hn = 0
        if (hn > 1) hn = 1
        k = 0.84 + 0.30 * hn
        hsh = ((bx * 73856093) ^ (bz * 19349663)) & 255
        k = k * (0.965 + (hsh / 255) * 0.07)
        row.push(M.enc555(Math.round(r * k), Math.round(g * k), Math.round(b * k)))
      }
      rows.push(row.join(''))
    }
    return { loaded: 1, rows: rows, at: nowMs() }
  }

  function chunkLoaded(lv, ccx, ccz) {
    var ok = false
    var cs = null
    try { ok = !!lv.hasChunk(ccx, ccz) } catch (e0) {
      ok = false
      try {
        cs = lv.getChunkSource()
        if (cs) {
          if (typeof cs.getChunkNow === 'function') ok = !!cs.getChunkNow(ccx, ccz)
          else if (typeof cs.hasChunk === 'function') ok = !!cs.hasChunk(ccx, ccz)
        }
      } catch (e1) { ok = false }
    }
    return ok
  }

  function getTile(lv, dim, ccx, ccz, now) {
    var key = dim + '|' + ccx + ',' + ccz
    var t = tiles[key]
    var ttl = 0
    var drop = null
    if (t) {
      ttl = t.loaded ? TILE_TTL : TILE_UNLOADED_TTL
      if ((now - t.at) < ttl) return t
    }
    if (chunkLoaded(lv, ccx, ccz)) {
      try { t = buildTile(lv, ccx, ccz) } catch (eB) {
        console.error(logTag + '타일 스캔 실패 ' + ccx + ',' + ccz + ': ' + eB)
        t = { loaded: 0, rows: null, at: now }
      }
    } else {
      t = { loaded: 0, rows: null, at: now }
    }
    tiles[key] = t
    tileOrder.push(key)
    if (tileOrder.length > TILE_MAX) {
      drop = tileOrder.shift()
      if (drop) { try { delete tiles[drop] } catch (eD) { } }
    }
    return t
  }

  // ── 64x64 격자 문자열 (한 줄 = 64칸 x 3글자 = 192글자 · 64줄) ──
  //   j: 위(북, -Z) → 아래(남, +Z) · i: 왼(서, -X) → 오른(동, +X)
  function buildGrid(lv, dim, cx, cz) {
    var n = G.N
    var per = G.PER_CHUNK
    var ccx0 = cx - G.HALF
    var ccz0 = cz - G.HALF
    var now = nowMs()
    var rows = []
    var unkRow = []
    var q = 0
    var j = 0
    var i = 0
    var cq = 0
    var sub = 0
    var t = null
    var parts = null
    fallbackHeightBudget = 512
    for (q = 0; q < per; q++) unkRow.push(M.UNKNOWN)
    var unkLine = unkRow.join('')
    for (j = 0; j < n; j++) {
      parts = []
      cq = Math.floor(j / per)
      sub = j % per
      for (i = 0; i < G.CHUNKS; i++) {
        t = getTile(lv, dim, ccx0 + i, ccz0 + cq, now)
        if (t && t.loaded && t.rows) parts.push(t.rows[sub])
        else parts.push(unkLine)
      }
      rows.push(parts.join(''))
    }
    return rows.join('')
  }

  // ── 마커: 월드 스폰 · 사망 지점 · 침대 ─────────────────────────
  //   줄 형식: kind|name|x|y|z|dim
  function markerList(player, lv, dim) {
    var out = []
    var sp = null
    var sx = 0
    var sy = 64
    var sz = 0
    var od = null
    var present = false
    var gp = null
    var dd = ''
    var dp = null
    var rp = null
    var rd = ''
    // 월드 스폰 — 오버월드에만 있다
    if (dim === 'minecraft:overworld') {
      try { sp = lv.getSharedSpawnPos() } catch (e0) { sp = null }
      if (!sp) { try { sp = lv.getLevelData().getSpawnPos() } catch (e1) { sp = null } }
      if (sp) {
        try { sx = Number(sp.getX()) } catch (e2) { sx = 0 }
        try { sy = Number(sp.getY()) } catch (e3) { sy = 64 }
        try { sz = Number(sp.getZ()) } catch (e4) { sz = 0 }
        out.push('spawn|월드 스폰|' + sx + '|' + sy + '|' + sz + '|' + dim)
      }
    }
    // 마지막 사망 위치
    try {
      try { od = player.getLastDeathLocation() } catch (e5) { od = null }
      if (od) {
        present = true
        try { if (typeof od.isPresent === 'function') present = !!od.isPresent() } catch (e6) { present = false }
        if (present) {
          try { gp = od.get() } catch (e7) { gp = od }
          dd = ''
          try { dd = M.normalizeDim(gp.dimension().location()) } catch (e8) {
            try { dd = M.normalizeDim(gp.dimension()) } catch (e9) { dd = '' }
          }
          if (dd === dim) {
            try { dp = gp.pos() } catch (e10) { dp = null }
            if (dp) {
              out.push('death|사망 지점|' + Number(dp.getX()) + '|' + Number(dp.getY()) + '|' + Number(dp.getZ()) + '|' + dim)
            }
          }
        }
      }
    } catch (eD) { }
    // 침대(리스폰) 위치
    try {
      try { rp = player.getRespawnPosition() } catch (e11) { rp = null }
      if (rp) {
        rd = dim
        try { rd = M.normalizeDim(player.getRespawnDimension().location()) } catch (e12) {
          try { rd = M.normalizeDim(player.getRespawnDimension()) } catch (e13) { rd = dim }
        }
        if (rd === dim) {
          out.push('bed|침대|' + Number(rp.getX()) + '|' + Number(rp.getY()) + '|' + Number(rp.getZ()) + '|' + dim)
        }
      }
    } catch (eB) { }
    return out.join('\n')
  }

  // ── 같은 차원의 다른 플레이어 ────────────────────────────────
  //   줄 형식: name|x|y|z|party(0/1)
  function buildPlayers(player, dim) {
    var out = []
    var others = onlinePlayers(player)
    var me = uuidOf(player)
    var i = 0
    var p = null
    var px = 0
    var py = 0
    var pz = 0
    for (i = 0; i < others.length; i++) {
      p = others[i]
      if (!p) continue
      if (uuidOf(p) === me) continue
      if (isHiddenPlayer(p)) continue
      if (dimOf(p) !== dim) continue
      px = 0
      py = 0
      pz = 0
      try { px = Math.round(Number(p.getX())) } catch (e0) { px = 0 }
      try { py = Math.round(Number(p.getY())) } catch (e1) { py = 0 }
      try { pz = Math.round(Number(p.getZ())) } catch (e2) { pz = 0 }
      out.push(M.cleanName(nameOf(p)) + '|' + px + '|' + py + '|' + pz + '|' + partyWith(player, p))
    }
    return out.join('\n')
  }

  // ── 요청 중심 청크 — 플레이어 청크에서 64청크 이상은 잘라 낸다 ──
  function clampCenter(player, cx, cz) {
    var pcx = 0
    var pcz = 0
    var LIM = 64
    try { pcx = Math.floor(Number(player.getX()) / 16) } catch (e0) { pcx = 0 }
    try { pcz = Math.floor(Number(player.getZ()) / 16) } catch (e1) { pcz = 0 }
    if (!isFinite(pcx)) pcx = 0
    if (!isFinite(pcz)) pcz = 0
    if (cx === null || cx === undefined || !isFinite(Number(cx))) cx = pcx
    if (cz === null || cz === undefined || !isFinite(Number(cz))) cz = pcz
    cx = Math.round(Number(cx))
    cz = Math.round(Number(cz))
    if (cx < pcx - LIM) cx = pcx - LIM
    if (cx > pcx + LIM) cx = pcx + LIM
    if (cz < pcz - LIM) cz = pcz - LIM
    if (cz > pcz + LIM) cz = pcz + LIM
    return { cx: cx, cz: cz }
  }

  // ── 상태 전송 ────────────────────────────────────────────────
  //   어떤 단계에서 예외가 나도 최소한 빈 상태(ready=0 · 안내 문구)라도 돌려보낸다.
  function sendFallbackState(player, openFlag, msg) {
    var base = {
      ver: M.VERSION,
      open: openFlag ? 1 : 0,
      ready: 0,
      msg: msg || '지도 데이터를 불러오지 못했습니다.',
      dim: 'minecraft:overworld',
      cx: 0, cz: 0, n: G.N, cell: G.CELL,
      px: 0, py: 64, pz: 0, yaw: 0,
      hideSelf: isHiddenPlayer(player) ? 1 : 0,
      cols: '', players: '', markers: '',
      ts: nowMs()
    }
    try { player.sendData(STATE_CH, base) } catch (eF) {
      console.error(logTag + '대체 상태 전송 실패: ' + eF)
    }
    return base
  }

  function sendState(player, opts) {
    var o = opts || {}
    var lv = null
    var dim = ''
    var cc = { cx: 0, cz: 0 }
    var data = null
    try {
      lv = levelOf(player)
      dim = dimOf(player)
      cc = clampCenter(player, o.cx, o.cz)
      data = {
        ver: M.VERSION,
        open: o.open ? 1 : 0,
        ready: 0,
        msg: '',
        dim: dim || 'minecraft:overworld',
        cx: cc.cx, cz: cc.cz, n: G.N, cell: G.CELL,
        px: 0, py: 64, pz: 0, yaw: 0,
        hideSelf: 0,
        cols: '', players: '', markers: '',
        ts: nowMs()
      }
    } catch (eInit) {
      console.error(logTag + '지도 상태 준비 실패: ' + eInit)
      return sendFallbackState(player, o.open, '지도 상태를 준비하지 못했습니다.')
    }
    try { data.px = Math.round(Number(player.getX()) * 10) / 10 } catch (e0) { data.px = cc.cx * 16 }
    try { data.py = Math.round(Number(player.getY()) * 10) / 10 } catch (e1) { data.py = 64 }
    try { data.pz = Math.round(Number(player.getZ()) * 10) / 10 } catch (e2) { data.pz = cc.cz * 16 }
    try { data.yaw = Math.round(Number(player.getYRot()) * 10) / 10 } catch (e3) { data.yaw = 0 }
    try { data.hideSelf = isHiddenPlayer(player) ? 1 : 0 } catch (eH) { data.hideSelf = 0 }
    if (!lv) {
      data.msg = '월드 정보를 읽지 못했습니다.'
      try { player.sendData(STATE_CH, data) } catch (e4) { console.error(logTag + '월드 없음 상태 전송 실패: ' + e4) }
      return data
    }
    data.ready = 1
    try {
      data.cols = buildGrid(lv, dim, cc.cx, cc.cz)
    } catch (eG) {
      console.error(logTag + '지형 격자 생성 실패: ' + eG)
      data.cols = ''
    }
    if (!data.cols) {
      data.ready = 0
      data.msg = '지형 데이터를 만들지 못했습니다.'
    }
    try { data.players = buildPlayers(player, dim) } catch (eP) {
      console.error(logTag + '플레이어 목록 실패: ' + eP)
      data.players = ''
    }
    try { data.markers = markerList(player, lv, dim) } catch (eM) {
      console.error(logTag + '마커 목록 실패: ' + eM)
      data.markers = ''
    }
    try {
      player.sendData(STATE_CH, data)
    } catch (eS) {
      console.error(logTag + '상태 전송 실패: ' + eS)
      // 큰 지형 문자열이 문제면 빈 지도라도 보내 화면이 멈추지 않게
      if (data.cols) {
        data.cols = ''
        data.ready = 0
        data.msg = '지도 데이터를 전송하지 못했습니다.'
        try { player.sendData(STATE_CH, data) } catch (eS2) { console.error(logTag + '빈 지도 전송도 실패: ' + eS2) }
      }
    }
    return data
  }

  // ── NBT 읽기 도우미 ──────────────────────────────────────────
  function hasKey(d, key) {
    var ok = false
    if (!d) return false
    try { ok = !!d.contains(key) } catch (e0) { ok = false }
    if (!ok) { try { ok = d.get(key) !== null } catch (e1) { ok = false } }
    return ok
  }

  function numOrNull(d, key) {
    var v = null
    var out = null
    if (!hasKey(d, key)) return null
    try { v = Number(d.getInt(key)) } catch (e0) {
      try { v = Number(d.getDouble(key)) } catch (e1) { v = null }
    }
    if (v === null || !isFinite(v)) return null
    out = Math.round(v)
    return out
  }

  function strOf(d, key, dflt) {
    var v = dflt
    try { v = String(d.getString(key)) } catch (e0) { v = dflt }
    if (v === 'null' || v === 'undefined') v = dflt
    return v
  }

  // ── 클라이언트 요청 ──────────────────────────────────────────
  var reqGuard = {}
  NetworkEvents.dataReceived(REQ_CH, event => safe('req', () => {
    var player = null
    var d = null
    var act = ''
    var cx = null
    var cz = null
    var now = 0
    var id = ''
    var g = null
    try { player = event.player } catch (e0) { player = null }
    if (!player) return
    try { d = event.data } catch (eD) { d = null }
    now = nowMs()
    id = uuidOf(player)
    // 같은 요청 연타 방지 (0.15초)
    g = reqGuard[id]
    if (g && (now - g.at) < 150) return
    reqGuard[id] = { at: now }
    act = strOf(d, 'act', '')
    cx = numOrNull(d, 'cx')
    cz = numOrNull(d, 'cz')
    try {
      sendState(player, { open: act === 'open' ? 1 : 0, cx: cx, cz: cz })
    } catch (eSend) {
      console.error(logTag + '요청 처리 실패: ' + eSend)
      sendFallbackState(player, act === 'open', '지도 데이터를 불러오지 못했습니다.')
    }
  }))

  // ── 명령어 /지도 ─────────────────────────────────────────────
  ServerEvents.commandRegistry(event => {
    var C = event.commands
    var root = null
    try {
      root = C.literal('지도')
      root.executes(ctx => {
        var p = null
        try { p = ctx.source.player } catch (e0) { p = null }
        if (!p) return 0
        // 지도는 이제 RRPG 대륙지도 하나로 통일 (2026-12-20 형락님 — "지도는 키면 대륙지도로 아예 바꿔버리고")
        //   RRPG_Portal_Server_v1 이 놓은 W.srv.openMap(p) 이 있으면 그쪽으로 연다.
        try {
          var rw = (typeof global !== 'undefined' && global) ? global.RRPGWorld : null
          var srv = rw ? rw.srv : null
          if (srv && typeof srv.openMap === 'function' && srv.openMap(p)) return 1
        } catch (eRW) {}
        try {
          sendState(p, { open: 1 })
        } catch (e1) {
          console.error(logTag + '/지도 상태 생성 실패: ' + e1)
          sendFallbackState(p, true, '지도 데이터를 불러오지 못했습니다.')
        }
        return 1
      })
      event.register(root)
    } catch (eR) {
      console.error(logTag + '/지도 등록 실패: ' + eR)
    }
  })

  console.info(logTag + '서버 v1 준비 완료 (' + G.N + 'x' + G.N + '칸 · 1칸=' + G.CELL + '블록 · ' + G.CHUNKS + 'x' + G.CHUNKS + '청크 · /지도)')
})()
