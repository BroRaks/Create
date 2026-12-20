// kubejs/server_scripts/Chunk_Server_v1.js
// 필요: kubejs/startup_scripts/Chunk_Shared_v1.js + 클라이언트의 Chunk_Client_v1.js
//        모드: ftb-chunks-neoforge-2101.1.25 · ftb-teams-neoforge-2101.1.12 · ftb-library 2101.1.41
//
// FTB Chunks 영토(청크) 보호 — 서버 쪽 실제 처리
//   · T 키 → FTB Chunks 기본 청크 점유 화면(ChunkScreen) — 클라이언트 Chunk_Client_v1.js · FtbMapKeyFix_Client_v1.js
//   · /청크            → 커스텀 영토 보호 화면 열기 (보조 수단 · 지도·쿼터·권한 데이터 전송)
//   · /청크 점령|해제|로드|로드해제|정보 → 채팅 명령만으로도 같은 일 (화면이 안 열려도 동작)
//   · 클라 요청('chunk:act') : claim / unclaim / forceload / unforceload / batch / perm / guest
//                              / unclaim_all / unload_all / refresh
//
// 실제 호출 (javap 로 확인한 시그니처만 쓴다)
//   FTBChunksAPI.api() → API   : isManagerLoaded() / getManager()
//   ClaimedChunkManager        : getOrCreateData(ServerPlayer) / getChunk(ChunkDimPos) / getAllClaimedChunks()
//   ChunkTeamData              : getClaimedChunks / getForceLoadedChunks / getMaxClaimChunks / getMaxForceLoadChunks
//                                claim(source,pos,checkOnly) / unclaim(source,pos,checkOnly)
//                                forceLoad / unForceLoad / isTeamMember(UUID) / isAlly(UUID) / getTeam()
//   ClaimedChunk               : getPos() / isForceLoaded()
//   ClaimResult                : isSuccess() / getMessage()
//   FTBChunksProperties        : BLOCK_EDIT_MODE · BLOCK_INTERACT_MODE · ENTITY_INTERACT_MODE
//                                NONLIVING_ENTITY_ATTACK_MODE · BLOCK_EDIT_AND_INTERACT_MODE (PrivacyProperty)
//   Team                       : getProperty(prop) / setProperty(prop, value)  (FTB Teams)
(() => {
  var S = global.ChunkCore
  if (!S) {
    console.error('[청크] kubejs/startup_scripts/Chunk_Shared_v1.js 가 없습니다. 파일을 넣고 게임을 "재시작"하세요.')
    return
  }
  var logTag = '[청크] '
  var CH = S.CH

  // ══════════════════════════════════════════════════════════════
  // FTB 클래스
  // ══════════════════════════════════════════════════════════════
  var ApiCls = null
  var ChunkDimPosCls = null
  var PropsCls = null
  var PrivacyCls = null
  var BlockPosCls = null
  var HeightmapCls = null
  var HM_TYPES = null
  try { ApiCls = Java.loadClass('dev.ftb.mods.ftbchunks.api.FTBChunksAPI') } catch (e0) { ApiCls = null }
  try { ChunkDimPosCls = Java.loadClass('dev.ftb.mods.ftblibrary.math.ChunkDimPos') } catch (e1) { ChunkDimPosCls = null }
  try { PropsCls = Java.loadClass('dev.ftb.mods.ftbchunks.api.FTBChunksProperties') } catch (e2) { PropsCls = null }
  try { PrivacyCls = Java.loadClass('dev.ftb.mods.ftbteams.api.property.PrivacyMode') } catch (e3) { PrivacyCls = null }
  try { BlockPosCls = Java.loadClass('net.minecraft.core.BlockPos') } catch (e4) { BlockPosCls = null }
  try { HeightmapCls = Java.loadClass('net.minecraft.world.level.levelgen.Heightmap$Types') } catch (e5) { HeightmapCls = null }
  if (HeightmapCls) {
    try { HM_TYPES = HeightmapCls.WORLD_SURFACE } catch (e6) { HM_TYPES = null }
  }

  // ══════════════════════════════════════════════════════════════
  // 서버 청크 한도 자동 적용 — 점령 18 / 청크로드 6
  //   서버가 기존 world/serverconfig/ftbchunks-world.snbt 를 쓰고 있어도
  //   서버를 재시작하면 ServerEvents.loaded 에서 바로 맞춘다.
  //   FTBChunksWorldConfig.MAX_CLAIMED_CHUNKS / MAX_FORCE_LOADED_CHUNKS : IntValue
  //     · IntValue.set(java.lang.Integer) — Object 브리지와 겹치므로 시그니처를 명시한다
  //     · ConfigManager.getInstance().save('ftbchunks.config.server') — 실제 로드된 파일로 저장
  //     · FTBChunksWorldConfig.onConfigChanged(true) — 캐시 비우고 모든 팀 한도 updateLimits()
  // ══════════════════════════════════════════════════════════════
  var FTB_CLAIM_TARGET = 18
  var FTB_FORCE_TARGET = 6
  var FTB_CFG_NAME = 'ftbchunks.config.server'
  var FtbcWorldCfgCls = null
  var FtbcConfigMgrCls = null
  var FtbcIntCls = null
  try { FtbcWorldCfgCls = Java.loadClass('dev.ftb.mods.ftbchunks.FTBChunksWorldConfig') } catch (e7) { FtbcWorldCfgCls = null }
  try { FtbcConfigMgrCls = Java.loadClass('dev.ftb.mods.ftblibrary.config.manager.ConfigManager') } catch (e8) { FtbcConfigMgrCls = null }
  try { FtbcIntCls = Java.loadClass('java.lang.Integer') } catch (e9) { FtbcIntCls = null }

  function ftbIntNow(holder) {
    if (!holder) return -1
    var v = null
    try { v = holder.get() } catch (e0) { return -1 }
    var n = Number(String(v))
    if (!isFinite(n)) return -1
    return Math.floor(n)
  }

  function ftbSetInt(holder, n) {
    if (!holder) return false
    var boxed = null
    if (FtbcIntCls) {
      try { boxed = FtbcIntCls.valueOf(n) } catch (e0) { boxed = null }
    }
    var arg = boxed !== null ? boxed : n
    try { holder['set(java.lang.Integer)'](arg); return true } catch (e1) {}
    try { holder.set(arg); return true } catch (e2) {}
    console.error(logTag + 'FTB 설정값 저장 실패 (' + n + '): ' + e2)
    return false
  }

  function applyFtbChunkLimits(reason) {
    if (!FtbcWorldCfgCls) {
      console.error(logTag + 'FTBChunksWorldConfig 없음 — 청크 한도(' + FTB_CLAIM_TARGET + '/' + FTB_FORCE_TARGET + ')를 적용하지 못했습니다')
      return
    }
    try {
      var beforeClaim = ftbIntNow(FtbcWorldCfgCls.MAX_CLAIMED_CHUNKS)
      var beforeForce = ftbIntNow(FtbcWorldCfgCls.MAX_FORCE_LOADED_CHUNKS)
      var changed = false
      if (beforeClaim !== FTB_CLAIM_TARGET) {
        if (ftbSetInt(FtbcWorldCfgCls.MAX_CLAIMED_CHUNKS, FTB_CLAIM_TARGET)) changed = true
      }
      if (beforeForce !== FTB_FORCE_TARGET) {
        if (ftbSetInt(FtbcWorldCfgCls.MAX_FORCE_LOADED_CHUNKS, FTB_FORCE_TARGET)) changed = true
      }
      if (changed) {
        if (FtbcConfigMgrCls) {
          try { FtbcConfigMgrCls.getInstance().save(FTB_CFG_NAME) } catch (eSave) {
            console.error(logTag + 'FTB 설정 파일 저장 실패: ' + eSave)
          }
        } else {
          console.error(logTag + 'ConfigManager 없음 — FTB 설정 파일에 저장하지 못했습니다')
        }
      }
      var teamRefreshOk = true
      try { FtbcWorldCfgCls.onConfigChanged(true) } catch (eChg) {
        teamRefreshOk = false
        console.error(logTag + 'FTB 팀 한도 갱신 실패: ' + eChg)
      }
      var afterClaim = ftbIntNow(FtbcWorldCfgCls.MAX_CLAIMED_CHUNKS)
      var afterForce = ftbIntNow(FtbcWorldCfgCls.MAX_FORCE_LOADED_CHUNKS)
      console.info(logTag + 'FTB 청크 한도 적용' + (reason ? ' [' + reason + ']' : '') + ': 점령 ' + beforeClaim + '→' + afterClaim +
        ' · 청크로드 ' + beforeForce + '→' + afterForce +
        (changed ? ' (설정 파일 저장)' : ' (변경 없음)') +
        ' · 팀 한도 갱신 ' + (teamRefreshOk ? 'OK' : '실패'))
    } catch (eAll) {
      console.error(logTag + 'FTB 청크 한도 적용 오류: ' + eAll)
    }
  }

  function api() {
    try { return ApiCls.api() } catch (e) { return null }
  }

  function manager() {
    try {
      var a = api()
      if (!a) return null
      if (!a.isManagerLoaded()) return null
      return a.getManager()
    } catch (e) { return null }
  }

  function ftbReady() {
    return !!manager()
  }

  // ── 플레이어 · 월드 ───────────────────────────────────────────
  function levelOf(player) {
    var lv = null
    try { lv = player.level } catch (e0) { lv = null }
    if (!lv) { try { lv = player.getLevel() } catch (e1) { lv = null } }
    return lv
  }

  function dimOf(player) {
    var lv = levelOf(player)
    if (!lv) return null
    try { return lv.dimension() } catch (e) { return null }
  }

  function dimKeyOf(player) {
    var d = dimOf(player)
    if (!d) return ''
    try { return String(d.location()) } catch (e0) {}
    try { return String(d) } catch (e1) {}
    return ''
  }

  function uuidOf(player) {
    try { return player.uuid } catch (e0) {}
    try { return player.getUUID() } catch (e1) {}
    return null
  }

  function nameOf(player) {
    try { return String(player.username) } catch (e0) {}
    try { return String(player.getName().getString()) } catch (e1) {}
    return '?'
  }

  function sourceOf(player) {
    try { return player.createCommandSourceStack() } catch (e) { return null }
  }

  function teamData(player) {
    var m = manager()
    if (!m || !player) return null
    try { return m.getOrCreateData(player) } catch (e) { return null }
  }

  function dimPos(player, x, z) {
    var d = dimOf(player)
    if (!d || !ChunkDimPosCls) return null
    try { return new ChunkDimPosCls(d, Math.floor(x), Math.floor(z)) } catch (e) { return null }
  }

  // 플레이어의 현재 청크 좌표
  //   ⚠ 1.21.1 Entity 에는 chunkX/chunkZ 프로퍼티가 없다(ChunkPos chunkPosition() 뿐 — client.txt 확인).
  //     예전 코드의 player.chunkX 는 undefined → Number(undefined)=NaN → 0 으로 떨어져
  //     /청크·/청크 점령 이 항상 (0,0) 을 대상으로 삼았다.
  function chunkOf(player, axis) {
    var v = NaN
    if (axis === 'x') {
      try { v = Number(player.chunkPosition().x) } catch (e0) { v = NaN }
      if (!isFinite(v)) { try { v = Math.floor(Number(player.getX()) / 16) } catch (e1) { v = NaN } }
    } else {
      try { v = Number(player.chunkPosition().z) } catch (e2) { v = NaN }
      if (!isFinite(v)) { try { v = Math.floor(Number(player.getZ()) / 16) } catch (e3) { v = NaN } }
    }
    if (!isFinite(v)) v = 0
    return Math.floor(v)
  }

  function safe(label, fn) {
    try { return fn() } catch (e) {
      console.error(logTag + label + ': ' + e)
      return undefined
    }
  }

  function tell(player, msg) {
    if (!player) return
    try { player.tell(Text.gold('[영토] ' + msg)) } catch (e) {
      try { player.tell('[영토] ' + msg) } catch (e2) {}
    }
  }

  function resultText(res) {
    if (!res) return ''
    try { return String(res.getMessage().getString()) } catch (e0) {}
    try { return String(res.getMessage()) } catch (e1) {}
    return ''
  }

  function resultOk(res) {
    if (!res) return false
    try { return !!res.isSuccess() } catch (e) { return false }
  }

  // ══════════════════════════════════════════════════════════════
  // 권한 (PrivacyProperty) — 값 0 파티원만 · 1 동맹까지 · 2 전체 공개
  // ══════════════════════════════════════════════════════════════
  function privacyField(name) {
    if (!PropsCls) return null
    try {
      var f = PropsCls[name]
      return f ? f : null
    } catch (e) { return null }
  }

  function privacyIndex(mode) {
    if (!mode) return -1
    var s = ''
    try { s = String(mode.getSerializedName()) } catch (e0) {
      try { s = String(mode.name()) } catch (e1) { s = String(mode) }
    }
    s = s.toLowerCase()
    if (s.indexOf('public') >= 0) return 2
    if (s.indexOf('allies') >= 0) return 1
    if (s.indexOf('private') >= 0) return 0
    return -1
  }

  function privacyMode(idx) {
    if (!PrivacyCls) return null
    try {
      if (idx <= 0) return PrivacyCls.PRIVATE
      if (idx === 1) return PrivacyCls.ALLIES
      return PrivacyCls.PUBLIC
    } catch (e) { return null }
  }

  function teamOf(player) {
    var td = teamData(player)
    if (!td) return null
    try { return td.getTeam() } catch (e) { return null }
  }

  function readPerm(player, propName) {
    if (propName === 'GUEST') {
      // 네 가지가 모두 PUBLIC 이면 '타인 출입 허용' 체크
      var ids = ['BLOCK_EDIT_MODE', 'BLOCK_INTERACT_MODE', 'ENTITY_INTERACT_MODE', 'NONLIVING_ENTITY_ATTACK_MODE']
      var all = 2
      for (var i = 0; i < ids.length; i++) {
        var v = readPerm(player, ids[i])
        if (v < all) all = v
      }
      return all
    }
    var team = teamOf(player)
    var f = privacyField(propName)
    if (!team || !f) return -1
    var mode = null
    try { mode = team.getProperty(f) } catch (e) { mode = null }
    return privacyIndex(mode)
  }

  function writePermRaw(player, propName, idx) {
    var team = teamOf(player)
    var f = privacyField(propName)
    var mode = privacyMode(idx)
    if (!team || !f || !mode) return false
    try {
      team.setProperty(f, mode)
    } catch (e) {
      console.error(logTag + '권한 저장 실패 ' + propName + ': ' + e)
      return false
    }
    // setProperty 는 서버 팀 데이터만 바꾸고 클라이언트 동기화 패킷을 보내지 않는다
    //   → 접속 중인 파티원·본인 화면에 바로 반영되도록 syncOnePropertyToTeam(prop, mode) 를 보낸다
    try {
      team.syncOnePropertyToTeam(f, mode)
    } catch (eSync1) {
      try {
        team['syncOnePropertyToTeam(dev.ftb.mods.ftbteams.api.property.TeamProperty,java.lang.Object)'](f, mode)
      } catch (eSync2) {
        console.error(logTag + '권한 동기화 실패 ' + propName + ': ' + eSync2)
      }
    }
    return true
  }

  // 네 가지 권한 + 묶음 프로퍼티(BLOCK_EDIT_AND_INTERACT_MODE)를 함께 맞춘다
  function applyPerms(player, edit, interact, entity, device) {
    var ok = true
    if (!writePermRaw(player, 'BLOCK_EDIT_MODE', edit)) ok = false
    if (!writePermRaw(player, 'BLOCK_INTERACT_MODE', interact)) ok = false
    if (!writePermRaw(player, 'ENTITY_INTERACT_MODE', entity)) ok = false
    if (!writePermRaw(player, 'NONLIVING_ENTITY_ATTACK_MODE', device)) ok = false
    // 블록 편집+상호작용 묶음은 둘 중 더 엄격한 쪽을 따른다
    var both = edit < interact ? edit : interact
    writePermRaw(player, 'BLOCK_EDIT_AND_INTERACT_MODE', both)
    return ok
  }

  // ══════════════════════════════════════════════════════════════
  // 지형색 — 청크 표면 블록의 지도색 (2x2 표본 · 높이 밝기)
  // ══════════════════════════════════════════════════════════════
  function colorHex(shade) {
    var r = shade[0]
    var g = shade[1]
    var b = shade[2]
    if (r < 0) r = 0
    if (g < 0) g = 0
    if (b < 0) b = 0
    if (r > 255) r = 255
    if (g > 255) g = 255
    if (b > 255) b = 255
    var c = ((r << 16) | (g << 8) | b) & 0xFFFFFF
    var s = c.toString(16)
    while (s.length < 6) s = '0' + s
    return s
  }

  function surfaceAt(lv, bx, bz) {
    var y = 64
    if (HM_TYPES) {
      try { y = Number(lv.getHeight(HM_TYPES, bx, bz)) } catch (e0) { y = 64 }
    }
    var col = 0x7FB238
    try {
      var by = y - 1
      if (by < -64) by = -64
      var bp = new BlockPosCls(bx, by, bz)
      var st = lv.getBlockState(bp)
      var mc = st.getMapColor(lv, bp)
      if (mc !== null && mc !== undefined) {
        var v = mc.col
        if (v !== null && v !== undefined) col = Number(v) | 0
      }
    } catch (e1) { col = 0x7FB238 }
    return { col: col | 0, y: y }
  }

  function buildColors(lv, cx, cz, span, n) {
    var out = []
    for (var j = 0; j < n; j++) {
      var ccz = S.chunkOfCell(j, cz, span, n)
      for (var i = 0; i < n; i++) {
        var ccx = S.chunkOfCell(i, cx, span, n)
        for (var q = 0; q < 4; q++) {
          var ox = (q % 2 === 0) ? 4 : 12
          var oz = (q < 2) ? 4 : 12
          var bx = ccx * 16 + ox
          var bz = ccz * 16 + oz
          var smp = surfaceAt(lv, bx, bz)
          var c = smp.col
          var r = (c >> 16) & 0xFF
          var g = (c >> 8) & 0xFF
          var b = c & 0xFF
          // 높이 밝기 + 자리별 미세 잡음 (지도다운 결)
          var hn = (smp.y - 40) / 90
          if (hn < 0) hn = 0
          if (hn > 1) hn = 1
          var k = 0.84 + 0.32 * hn
          var hsh = ((bx * 73856093) ^ (bz * 19349663)) & 255
          k = k * (0.96 + (hsh / 255) * 0.09)
          out.push(colorHex([Math.round(r * k), Math.round(g * k), Math.round(b * k)]))
        }
      }
    }
    return out.join('')
  }

  // ══════════════════════════════════════════════════════════════
  // 영토 표 — 화면에 보이는 영역의 점령/포스로드/팀
  // ══════════════════════════════════════════════════════════════
  var B36 = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ'

  function buildClaimStrings(player, cx, cz, span, n) {
    var res = { claims: '', force: '', names: [], rels: [], n: n }
    var claims = []
    var force = []
    var i
    for (i = 0; i < n * n; i++) { claims.push('0'); force.push('0') }
    var m = manager()
    if (!m) {
      return { claims: claims.join(''), force: force.join(''), names: [], rels: [] }
    }
    var myDim = dimKeyOf(player)
    var myId = uuidOf(player)
    var index = {}      // teamId → index (1부터)
    var order = []
    var coll = null
    try { coll = m.getAllClaimedChunks() } catch (e0) { coll = null }
    if (coll) {
      try {
        var it = coll.iterator()
        while (it.hasNext()) {
          var cc = it.next()
          if (!cc) continue
          var p = null
          try { p = cc.getPos() } catch (e1) { p = null }
          if (!p) continue
          var dd = ''
          try { dd = String(p.dimension().location()) } catch (e2) {
            try { dd = String(p.dimension()) } catch (e3) { dd = '' }
          }
          if (dd !== myDim) continue
          var px = 0
          var pz = 0
          try { px = Number(p.x()) } catch (e4) { continue }
          try { pz = Number(p.z()) } catch (e5) { continue }
          var ci = S.cellOfChunk(px, cx, span, n)
          var cj = S.cellOfChunk(pz, cz, span, n)
          // 화면 밖 청크는 버린다 (중앙에서 step*0.5 이상 벗어나면 칸이 겹친다)
          var step = span / n
          var ddx = Math.abs(px - S.chunkOfCell(ci, cx, span, n))
          var ddz = Math.abs(pz - S.chunkOfCell(cj, cz, span, n))
          if (ddx > step / 2 + 0.001 || ddz > step / 2 + 0.001) continue
          var rel = 3
          var teamId = ''
          var teamName = ''
          var td = null
          try { td = cc.getTeamData() } catch (e6) { td = null }
          if (td) {
            try {
              if (myId && td.isTeamMember(myId)) rel = 1
              else if (myId && td.isAlly(myId)) rel = 2
            } catch (e7) {}
            var team = null
            try { team = td.getTeam() } catch (e8) { team = null }
            if (team) {
              try { teamId = String(team.getId()) } catch (e9) { teamId = '' }
              try { teamName = String(team.getShortName()) } catch (e10) { teamName = '' }
              if (!teamName) {
                try { teamName = String(team.getName().getString()) } catch (e11) { teamName = '' }
              }
            }
          }
          if (rel === 1) teamId = 'mine'
          else if (rel === 2) teamId = 'ally:' + teamId
          if (!index[teamId]) {
            index[teamId] = order.length + 1
            order.push({ name: S.cleanName(teamName || (rel === 1 ? '내 영토' : '팀')), rel: rel })
          }
          var idx = index[teamId]
          // 같은 칸에 여러 청크가 들어오면(축소 단계) 우선순위: 내 영토 > 동맹 > 타인
          var at = cj * n + ci
          var put = true
          if (claims[at] !== '0' && claims[at] !== undefined) {
            var prevIdx = B36.indexOf(claims[at])
            var prevRel = (prevIdx > 0 && order[prevIdx - 1]) ? order[prevIdx - 1].rel : 3
            if (prevRel <= rel) put = false
          }
          if (put) claims[at] = B36.charAt(idx % 36)
          var fl = false
          try { fl = !!cc.isForceLoaded() } catch (e12) { fl = false }
          if (fl && put) force[at] = '1'
        }
      } catch (eAll) {
        console.error(logTag + '점령 목록 읽기 실패: ' + eAll)
      }
    }
    var names = []
    var rels = []
    for (i = 0; i < order.length; i++) {
      names.push(order[i].name)
      rels.push(String(order[i].rel))
    }
    res.claims = claims.join('')
    res.force = force.join('')
    res.names = names
    res.rels = rels
    return res
  }

  // ══════════════════════════════════════════════════════════════
  // 상태 전송
  // ══════════════════════════════════════════════════════════════
  function quotaOf(player) {
    var td = teamData(player)
    var out = { claimed: 0, maxClaim: 0, force: 0, maxForce: 0, bypass: 0, party: '' }
    if (!td) return out
    try { out.claimed = Number(td.getClaimedChunks().size()) } catch (e0) {}
    try { out.force = Number(td.getForceLoadedChunks().size()) } catch (e1) {}
    try { out.maxClaim = Number(td.getMaxClaimChunks()) } catch (e2) {}
    try { out.maxForce = Number(td.getMaxForceLoadChunks()) } catch (e3) {}
    if (!isFinite(out.claimed)) out.claimed = 0
    if (!isFinite(out.force)) out.force = 0
    if (!isFinite(out.maxClaim)) out.maxClaim = 0
    if (!isFinite(out.maxForce)) out.maxForce = 0
    try {
      var m = manager()
      var id = uuidOf(player)
      if (m && id) out.bypass = m.getBypassProtection(id) ? 1 : 0
    } catch (e4) { out.bypass = 0 }
    try {
      var team = td.getTeam()
      if (team) {
        var pn = String(team.getShortName())
        if (!pn) pn = String(team.getName().getString())
        out.party = S.cleanName(pn)
      }
    } catch (e5) {}
    return out
  }

  function permString(player) {
    var ids = ['BLOCK_EDIT_MODE', 'BLOCK_INTERACT_MODE', 'ENTITY_INTERACT_MODE', 'NONLIVING_ENTITY_ATTACK_MODE']
    var out = []
    for (var i = 0; i < ids.length; i++) {
      var v = readPerm(player, ids[i])
      out.push(String(v < 0 ? 0 : v))
    }
    out.push(String(readPerm(player, 'GUEST') < 0 ? 0 : readPerm(player, 'GUEST')))
    return out.join(',')
  }

  // extra: { open:0|1, msg:'', msgOk:1, cx, cz, span }
  function sendState(player, extra) {
    if (!player) return
    var ex = extra || {}
    var n = S.LAYOUT.GRID.n
    var cx = ex.cx
    var cz = ex.cz
    var span = ex.span
    if (cx === undefined || cx === null) cx = chunkOf(player, 'x')
    if (cz === undefined || cz === null) cz = chunkOf(player, 'z')
    if (!span) span = S.spanOf(S.SPAN_DEFAULT)
    cx = S.clampInt(cx, -1875000, 1875000)
    cz = S.clampInt(cz, -1875000, 1875000)
    span = S.spanOf(S.spanIndex(span))

    var data = {
      ver: S.VERSION,
      open: ex.open ? 1 : 0,
      msg: String(ex.msg === undefined || ex.msg === null ? '' : ex.msg),
      msgOk: ex.msgOk === false ? 0 : 1,
      cx: cx, cz: cz, span: span, n: n,
      cols: '', claims: '', force: '', teams: '', rels: '',
      claimed: 0, maxClaim: 0, forceCount: 0, maxForce: 0, bypass: 0,
      party: '', perms: '0,0,0,0,0', ready: 0,
      px: 0, pz: 0
    }
    try {
      data.px = Number(player.getX())
      data.pz = Number(player.getZ())
    } catch (eP) {
      data.px = cx * 16
      data.pz = cz * 16
    }
    if (!ftbReady()) {
      data.msg = data.msg || 'FTB Chunks 모드를 찾지 못했습니다.'
      data.msgOk = 0
      try { player.sendData(CH.OPEN, data) } catch (eN) {}
      return
    }
    data.ready = 1
    var q = quotaOf(player)
    data.claimed = q.claimed
    data.maxClaim = q.maxClaim
    data.forceCount = q.force
    data.maxForce = q.maxForce
    data.bypass = q.bypass
    data.party = q.party
    try { data.perms = permString(player) } catch (ePm) {
      console.error(logTag + '권한 읽기 실패: ' + ePm)
      data.perms = '0,0,0,0,0'
    }
    var lv = levelOf(player)
    if (lv) {
      try { data.cols = buildColors(lv, cx, cz, span, n) } catch (eC) {
        console.error(logTag + '지형색 생성 실패: ' + eC)
        data.cols = ''
      }
    }
    var cs = { claims: '', force: '', names: [], rels: [] }
    try { cs = buildClaimStrings(player, cx, cz, span, n) } catch (eCs) {
      console.error(logTag + '영토 표 읽기 실패: ' + eCs)
    }
    data.claims = cs.claims
    data.force = cs.force
    data.teams = cs.names.join('|')
    data.rels = cs.rels.join('|')
    try {
      player.sendData(CH.OPEN, data)
    } catch (eSend) {
      console.error(logTag + '상태 전송 실패: ' + eSend)
    }
  }

  // ══════════════════════════════════════════════════════════════
  // 점령 · 해제 · 포스 로드
  // ══════════════════════════════════════════════════════════════
  function claimOne(player, x, z, checkOnly) {
    var td = teamData(player)
    var pos = dimPos(player, x, z)
    var src = sourceOf(player)
    if (!td || !pos || !src) return null
    if (checkOnly) {
      try { return td.claim(src, pos, true) } catch (e0) { return null }
    }
    try { return td.claim(src, pos, false) } catch (e1) {
      console.error(logTag + '점령 실패: ' + e1)
      return null
    }
  }

  function unclaimOne(player, x, z) {
    var td = teamData(player)
    var pos = dimPos(player, x, z)
    var src = sourceOf(player)
    if (!td || !pos || !src) return null
    try { return td.unclaim(src, pos, false) } catch (e0) {
      console.error(logTag + '해제 실패: ' + e0)
      return null
    }
  }

  function forceOne(player, x, z) {
    var td = teamData(player)
    var pos = dimPos(player, x, z)
    var src = sourceOf(player)
    if (!td || !pos || !src) return null
    try { return td.forceLoad(src, pos, false) } catch (e0) {
      console.error(logTag + '포스 로드 실패: ' + e0)
      return null
    }
  }

  function unforceOne(player, x, z) {
    var td = teamData(player)
    var pos = dimPos(player, x, z)
    var src = sourceOf(player)
    if (!td || !pos || !src) return null
    try { return td.unForceLoad(src, pos, false) } catch (e0) {
      console.error(logTag + '포스 로드 해제 실패: ' + e0)
      return null
    }
  }

  function unclaimAll(player) {
    var td = teamData(player)
    var src = sourceOf(player)
    if (!td || !src) return { ok: false, count: 0, msg: '영토 정보를 읽지 못했습니다.' }
    var list = []
    try {
      var coll = td.getClaimedChunks()
      var it = coll.iterator()
      while (it.hasNext()) list.push(it.next())
    } catch (e0) { return { ok: false, count: 0, msg: '점령 목록을 읽지 못했습니다.' } }
    var done = 0
    for (var i = 0; i < list.length; i++) {
      var pos = null
      try { pos = list[i].getPos() } catch (e1) { pos = null }
      if (!pos) continue
      try {
        var r = td.unclaim(src, pos, false)
        if (resultOk(r)) done++
      } catch (e2) {}
    }
    return { ok: true, count: done, msg: '점령한 청크 ' + done + '개를 해제했습니다.' }
  }

  function unloadAll(player) {
    var td = teamData(player)
    var src = sourceOf(player)
    if (!td || !src) return { ok: false, count: 0, msg: '영토 정보를 읽지 못했습니다.' }
    var list = []
    try {
      var coll = td.getForceLoadedChunks()
      var it = coll.iterator()
      while (it.hasNext()) list.push(it.next())
    } catch (e0) { return { ok: false, count: 0, msg: '포스 로드 목록을 읽지 못했습니다.' } }
    var done = 0
    for (var i = 0; i < list.length; i++) {
      var pos = null
      try { pos = list[i].getPos() } catch (e1) { pos = null }
      if (!pos) continue
      try {
        var r = td.unForceLoad(src, pos, false)
        if (resultOk(r)) done++
      } catch (e2) {}
    }
    return { ok: true, count: done, msg: '포스 로드 ' + done + '개를 해제했습니다.' }
  }

  // ══════════════════════════════════════════════════════════════
  // 클라 요청 처리
  // ══════════════════════════════════════════════════════════════
  function has(d, key) {
    try { return !!d.contains(key) } catch (e0) {}
    try { return d.get(key) !== null } catch (e1) {}
    return false
  }

  // 없으면 null — 있으면 정수
  function numOrNull(d, key) {
    if (!has(d, key)) return null
    var v = null
    try { v = Number(d.getInt(key)) } catch (e0) {
      try { v = Number(d.getDouble(key)) } catch (e1) { v = null }
    }
    if (v === null || !isFinite(v)) return null
    return Math.floor(v)
  }

  function num(d, key, dflt) {
    var v = numOrNull(d, key)
    return v === null ? dflt : v
  }

  function str(d, key, dflt) {
    var v = dflt
    try { v = String(d.getString(key)) } catch (e0) { v = dflt }
    if (v === 'null' || v === 'undefined') v = dflt
    return v
  }

  function view(d) {
    return {
      cx: numOrNull(d, 'cx'),
      cz: numOrNull(d, 'cz'),
      span: num(d, 'span', 0)
    }
  }

  function handleAct(player, d) {
    var act = str(d, 'act', '')
    var v = view(d)
    var msg = ''
    var msgOk = true
    if (!ftbReady()) {
      sendState(player, { cx: v.cx, cz: v.cz, span: v.span, msg: 'FTB Chunks 모드를 찾지 못했습니다.', msgOk: false })
      return
    }
    if (act === 'refresh') {
      sendState(player, { cx: v.cx, cz: v.cz, span: v.span })
      return
    }
    if (act === 'claim' || act === 'unclaim' || act === 'forceload' || act === 'unforceload') {
      var x = num(d, 'x', 0)
      var z = num(d, 'z', 0)
      var r = null
      if (act === 'claim') r = claimOne(player, x, z, false)
      else if (act === 'unclaim') r = unclaimOne(player, x, z)
      else if (act === 'forceload') r = forceOne(player, x, z)
      else r = unforceOne(player, x, z)
      msgOk = resultOk(r)
      msg = resultText(r)
      if (!msg) msg = msgOk ? '완료했습니다.' : '할 수 없습니다.'
      sendState(player, { cx: v.cx, cz: v.cz, span: v.span, msg: msg, msgOk: msgOk })
      return
    }
    if (act === 'batch') {
      var cells = str(d, 'cells', '')
      var mode = str(d, 'mode', 'claim')
      var parts = cells.split(';')
      var okCount = 0
      var failCount = 0
      for (var i = 0; i < parts.length && i < 256; i++) {
        var p = parts[i]
        if (!p) continue
        var xy = p.split(',')
        if (xy.length !== 2) continue
        var bx = Math.floor(Number(xy[0]))
        var bz = Math.floor(Number(xy[1]))
        if (!isFinite(bx) || !isFinite(bz)) continue
        var rr = (mode === 'claim') ? claimOne(player, bx, bz, false) : unclaimOne(player, bx, bz)
        if (resultOk(rr)) okCount++
        else failCount++
      }
      msg = (mode === 'claim' ? '점령' : '해제') + ' ' + okCount + '개 완료'
      if (failCount > 0) msg += ' · ' + failCount + '개 실패'
      sendState(player, { cx: v.cx, cz: v.cz, span: v.span, msg: msg, msgOk: okCount > 0 })
      return
    }
    if (act === 'perm') {
      var id = str(d, 'id', '')
      var on = num(d, 'on', 0) ? 1 : 0
      var cur = permString(player).split(',')
      var idx = -1
      var propIds = ['edit', 'interact', 'entity', 'device']
      for (var k = 0; k < propIds.length; k++) if (propIds[k] === id) idx = k
      if (idx < 0) {
        sendState(player, { cx: v.cx, cz: v.cz, span: v.span, msg: '알 수 없는 권한입니다.', msgOk: false })
        return
      }
      var e = Number(cur[0])
      var it2 = Number(cur[1])
      var en = Number(cur[2])
      var de = Number(cur[3])
      var val = on ? 1 : 0
      if (idx === 0) e = val
      else if (idx === 1) it2 = val
      else if (idx === 2) en = val
      else de = val
      msgOk = applyPerms(player, e, it2, en, de)
      msg = msgOk ? '파티 권한을 저장했습니다.' : '권한을 저장하지 못했습니다.'
      sendState(player, { cx: v.cx, cz: v.cz, span: v.span, msg: msg, msgOk: msgOk })
      return
    }
    if (act === 'guest') {
      var g = num(d, 'on', 0) ? 2 : 1
      msgOk = applyPerms(player, g, g, g, g)
      msg = msgOk ? ('타인 출입을 ' + (g === 2 ? '허용' : '동맹까지만') + '으로 바꿨습니다.') : '권한을 저장하지 못했습니다.'
      sendState(player, { cx: v.cx, cz: v.cz, span: v.span, msg: msg, msgOk: msgOk })
      return
    }
    if (act === 'unclaim_all') {
      var ua = unclaimAll(player)
      sendState(player, { cx: v.cx, cz: v.cz, span: v.span, msg: ua.msg, msgOk: ua.ok })
      return
    }
    if (act === 'unload_all') {
      var ul = unloadAll(player)
      sendState(player, { cx: v.cx, cz: v.cz, span: v.span, msg: ul.msg, msgOk: ul.ok })
      return
    }
    sendState(player, { cx: v.cx, cz: v.cz, span: v.span })
  }

  NetworkEvents.dataReceived(CH.ACT, event => {
    var player = null
    try { player = event.player } catch (e0) { player = null }
    if (!player) return
    var d = null
    try { d = event.data } catch (eD) { return }
    var vSafe = { cx: null, cz: null, span: 0 }
    try { vSafe = view(d) } catch (ePre) { vSafe = { cx: null, cz: null, span: 0 } }
    try {
      handleAct(player, d)
    } catch (eAct) {
      // 예기치 못한 오류가 나도 반드시 상태를 보낸다 — 클라이언트가 '무반응'으로 보지 않게
      console.error(logTag + '동작 처리 오류: ' + eAct)
      try {
        sendState(player, { cx: vSafe.cx, cz: vSafe.cz, span: vSafe.span, msg: '서버 처리 오류: ' + eAct, msgOk: false })
      } catch (eRep) {}
    }
  })

  // ══════════════════════════════════════════════════════════════
  // 명령어 — /청크
  // ══════════════════════════════════════════════════════════════
  ServerEvents.commandRegistry(event => {
    var C = event.commands

    function asPlayer(ctx) {
      var p = null
      try { p = ctx.source.player } catch (e) { p = null }
      return p
    }

    function runOne(ctx, label, fn) {
      var p = asPlayer(ctx)
      if (!p) return 0
      if (!ftbReady()) {
        tell(p, 'FTB Chunks 모드를 찾지 못했습니다.')
        return 1
      }
      var x = chunkOf(p, 'x')
      var z = chunkOf(p, 'z')
      var r = fn(p, x, z)
      if (r === null || r === undefined) {
        tell(p, label + ' 실패 — 서버 로그를 확인해 주세요.')
        return 1
      }
      var ok = resultOk(r)
      var m = resultText(r)
      tell(p, (ok ? '' : '[' + label + ' 실패] ') + (m || (ok ? label + ' 완료' : label + ' 할 수 없습니다.')))
      sendState(p, { msg: m, msgOk: ok })
      return 1
    }

    var root = C.literal('청크')
    root.executes(ctx => {
      var p = asPlayer(ctx)
      if (!p) return 0
      sendState(p, { open: 1 })
      return 1
    })

    root.then(C.literal('점령').executes(ctx => runOne(ctx, '점령', claimOne)))
    root.then(C.literal('해제').executes(ctx => runOne(ctx, '해제', unclaimOne)))
    root.then(C.literal('로드').executes(ctx => runOne(ctx, '청크 로드', forceOne)))
    root.then(C.literal('로드해제').executes(ctx => runOne(ctx, '청크 로드 해제', unforceOne)))

    root.then(C.literal('정보').executes(ctx => {
      var p = asPlayer(ctx)
      if (!p) return 0
      var q = quotaOf(p)
      var lines = []
      lines.push('점령한 청크: ' + q.claimed + ' / ' + q.maxClaim)
      lines.push('포스 로드: ' + q.force + ' / ' + q.maxForce)
      lines.push('파티: ' + (q.party || '없음 (개인 팀)'))
      lines.push('권한(빌드·상자·엔티티·장치·타인): ' + permString(p))
      lines.push('현재 청크: ' + chunkOf(p, 'x') + ', ' + chunkOf(p, 'z') + ' (' + dimKeyOf(p) + ')')
      for (var i = 0; i < lines.length; i++) tell(p, lines[i])
      return 1
    }))

    root.then(C.literal('모두해제').executes(ctx => {
      var p = asPlayer(ctx)
      if (!p) return 0
      var r = unclaimAll(p)
      tell(p, r.msg)
      sendState(p, { msg: r.msg, msgOk: r.ok })
      return 1
    }))
  })

  // 서버 시작(월드 로드) 때 FTB Chunks 한도를 18/6 으로 맞춘다
  try {
    ServerEvents.loaded(function (event) {
      applyFtbChunkLimits('서버 시작')
    })
  } catch (eReg) {
    console.error(logTag + 'ServerEvents.loaded 등록 실패: ' + eReg)
  }

  // 플레이어 접속 시에도 18/6 한도를 다시 맞춘다
  //   · 서버 시작 시점에 FTB 설정/팀 데이터가 아직 준비되지 않았거나, 월드 serverconfig 가
  //     예전 값으로 남아 있어도 접속한 플레이어의 팀에는 즉시 18/6 이 적용된다
  //   · onConfigChanged(true) 가 기존 팀 전체를 갱신하고, 새로 만든 접속자 팀은 updateLimits() 로 직접 갱신
  try {
    PlayerEvents.loggedIn(function (event) {
      try {
        applyFtbChunkLimits('플레이어 접속')
        var lp = null
        try { lp = event.player } catch (ePl) { lp = null }
        if (lp) {
          var ltd = teamData(lp)
          if (ltd) {
            try { ltd.updateLimits() } catch (eU) {
              console.error(logTag + '접속 팀 한도 갱신 실패: ' + eU)
            }
          }
        }
      } catch (eLogin) {
        console.error(logTag + '접속 한도 적용 오류: ' + eLogin)
      }
    })
  } catch (eRegLogin) {
    console.error(logTag + 'PlayerEvents.loggedIn 등록 실패: ' + eRegLogin)
  }

  console.info(logTag + '서버 v1 준비 완료 (FTB Chunks ' + (ftbReady() ? '연동됨' : '없음') + ' · /청크)')
})()
