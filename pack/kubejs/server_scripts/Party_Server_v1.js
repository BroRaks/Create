// kubejs/server_scripts/Party_Server_v1.js
// 필요: kubejs/startup_scripts/Party_Shared_v1.js (없으면 조용히 아무것도 하지 않습니다)
//
// 파티 화면의 서버 쪽 — FTB Teams(1.21.1 / ftb-teams-neoforge-2101.1.12)의 **실제 API만** 쓴다.
//   확인한 바이트코드(javap)
//     · FTBTeamsAPI.api() → API · API.getManager() → TeamManager · isManagerLoaded()
//     · TeamManager.getTeamForPlayer(ServerPlayer) → Optional<Team>
//     · TeamManager.createPartyTeam(ServerPlayer, String name, String description, Color4I)
//     · TeamManager.getTeams() · getTeamByID(UUID) · getPlayerTeamForPlayerID(UUID)
//     · Team.isPartyTeam/getMembers/getOwner/getRankForPlayer/getProperty/getDisplayName/getDescription/getColor
//     · Team.getPlayersByRank(TeamRank) · Team.setProperty · Team.syncOnePropertyToAll(MinecraftServer, prop, val)
//     · PartyTeam.invite(ServerPlayer, Collection<GameProfile>) · join(ServerPlayer) · kick(CommandSourceStack, Collection<GameProfile>)
//     · PartyTeam.transferOwnership(CommandSourceStack, GameProfile) · leave(UUID) · forceDisband(CommandSourceStack)
//     · PartyTeam.addAlly/removeAlly(CommandSourceStack, Collection<GameProfile>)
//     · AbstractTeam.declineInvitation(CommandSourceStack)
//     · TeamProperties.DISPLAY_NAME · DESCRIPTION · COLOR · FREE_TO_JOIN
//     · FTBChunksProperties.BLOCK_EDIT_AND_INTERACT_MODE (PrivacyMode.ALLIES / PRIVATE)
//     · ServerConfig.MAX_TEAM_SIZE.get() (0 = 무제한)
//   FTB Chunks 의 땅 보호는 팀 기준이라, 파티를 만들면 파티원끼리 땅이 자동 공유된다.
//   '청크 공유' 토글은 그 위에 **동맹 파티에게도 우리 땅 편집/상호작용을 여는** 값이다
//   (ALLIES ↔ PRIVATE) — FTB Chunks 설정 화면의 Block Edit/Interact Mode 와 같은 값.
//
// 화면 상태는 'party:state' 한 채널로 보낸다. 화면을 연 사람에게만 1초마다 밀어 준다(HP·좌표 갱신).
(() => {
  var S = global.PartyShared
  if (!S) {
    console.error('[Party] kubejs/startup_scripts/Party_Shared_v1.js 가 없습니다. 파일을 넣고 게임을 "재시작"하세요.')
    return
  }
  var ACT = S.ACT
  var logTag = '[Party] '

  var CONFIG = {
    PUSH_TICKS: 20,          // 화면을 연 사람에게 상태를 다시 보내는 주기
    SWEEP_TICKS: 20,         // 초대 알림·이름 캐시 갱신 주기
    ACTION_COOLDOWN_MS: 150, // 같은 사람이 연타해도 한 번만
    NAME_CACHE_KEY: 'party_names_v1',
    NAME_CACHE_MAX: 400,
    OPEN_TIMEOUT_MS: 60000   // 이 시간 동안 신호가 없으면 화면 닫힌 것으로 본다
  }

  // ── 자바 클래스 ────────────────────────────────────────────────
  function load(name) {
    try { return Java.loadClass(name) } catch (e) {
      console.error(logTag + '클래스 없음: ' + name + ' — ' + e)
      return null
    }
  }
  var FTBTeamsAPI = load('dev.ftb.mods.ftbteams.api.FTBTeamsAPI')
  var McTeamProperties = load('dev.ftb.mods.ftbteams.api.property.TeamProperties')
  var McTeamRank = load('dev.ftb.mods.ftbteams.api.TeamRank')
  var McColor4I = load('dev.ftb.mods.ftblibrary.icon.Color4I')
  var McServerConfig = load('dev.ftb.mods.ftbteams.config.ServerConfig')
  var McChunkProps = null
  try { McChunkProps = Java.loadClass('dev.ftb.mods.ftbchunks.api.FTBChunksProperties') } catch (eCP) { McChunkProps = null }
  var McPrivacyMode = null
  try { McPrivacyMode = Java.loadClass('dev.ftb.mods.ftbteams.api.property.PrivacyMode') } catch (ePM) { McPrivacyMode = null }
  var McGameProfile = null
  try { McGameProfile = Java.loadClass('com.mojang.authlib.GameProfile') } catch (eGP) { McGameProfile = null }
  var McArrayList = null
  try { McArrayList = Java.loadClass('java.util.ArrayList') } catch (eAL) { McArrayList = null }
  var McUUID = null
  try { McUUID = Java.loadClass('java.util.UUID') } catch (eU) { McUUID = null }
  var McComponent = null
  try { McComponent = Java.loadClass('net.minecraft.network.chat.Component') } catch (eC) { McComponent = null }
  var McStyle = null
  try { McStyle = Java.loadClass('net.minecraft.network.chat.Style') } catch (eSt) { McStyle = null }
  var McClickEvent = null
  try { McClickEvent = Java.loadClass('net.minecraft.network.chat.ClickEvent') } catch (eCE) { McClickEvent = null }
  var McChatFormatting = null
  try { McChatFormatting = Java.loadClass('net.minecraft.ChatFormatting') } catch (eCF) { McChatFormatting = null }

  if (!FTBTeamsAPI || !McTeamProperties) {
    console.error(logTag + 'FTB Teams 를 읽지 못했습니다 — 파티 화면을 켤 수 없습니다. 모드가 설치돼 있는지 확인하세요.')
    return
  }

  function safe(label, fn) {
    try { return fn() } catch (e) {
      console.error(logTag + label + ': ' + e)
      return undefined
    }
  }

  function msgOf(e) {
    var s = ''
    try { s = String(e && e.message ? e.message : e) } catch (e2) { s = '' }
    if (!s) s = String(e)
    // 'ftbteams.party_full' 같은 키가 오면 사람이 읽을 수 있게 바꾼다
    if (s.indexOf('ftbteams.') >= 0) {
      if (s.indexOf('party_full') >= 0) return '파티가 가득 찼습니다.'
      if (s.indexOf('already_in_party') >= 0) return '이미 파티에 속해 있습니다.'
      if (s.indexOf('not_invited') >= 0) return '초대되지 않았습니다.'
      if (s.indexOf('not_in_party') >= 0) return '파티에 속해 있지 않습니다.'
      if (s.indexOf('owner_cant_leave') >= 0) return '파티장은 위임한 뒤에 나갈 수 있습니다.'
      if (s.indexOf('cant_kick_owner') >= 0) return '파티장은 내보낼 수 없습니다.'
      if (s.indexOf('no_permission') >= 0) return '권한이 없습니다.'
      return 'FTB Teams: ' + s
    }
    return s
  }

  function nowMs() { return Date.now() }

  function uuidOf(p) {
    try { return String(p.uuid) } catch (e) {}
    try { return p.getUUID().toString() } catch (e2) {}
    return ''
  }

  function nameOf(p) {
    try { return String(p.username) } catch (e) {}
    try { return String(p.gameProfile.getName()) } catch (e2) {}
    return '?'
  }

  function tell(p, text) {
    try { p.tell(Text.of(String(text))) } catch (e) {
      try { p.sendSystemMessage(McComponent.literal(String(text))) } catch (e2) {}
    }
  }

  function nbtStr(data, key) {
    if (!data) return ''
    try {
      if (typeof data.getString === 'function') return String(data.getString(key) || '')
    } catch (e) {}
    var s = ''
    try { var v = data[key]; if (v !== undefined && v !== null) s = String(v) } catch (e2) { s = '' }
    if (s.length >= 2 && s.charAt(0) === '"' && s.charAt(s.length - 1) === '"') s = s.substring(1, s.length - 1)
    return s
  }

  function nbtNum(data, key, defVal) {
    if (!data) return defVal
    try {
      if (typeof data.getDouble === 'function') {
        if (typeof data.contains !== 'function' || data.contains(key)) {
          var n = Number(data.getDouble(key))
          if (isFinite(n)) return n
        }
      }
    } catch (e) {}
    try {
      var v = Number(data[key])
      if (isFinite(v)) return v
    } catch (e2) {}
    return defVal
  }

  // 패킷 읽기 — KubeJS 의 event.data 는 CompoundTag 라 data.key 로는 Tag 가 나온다
  function ns(msg, key) { return nbtStr(msg, key) }
  function nn(msg, key, defVal) { return nbtNum(msg, key, defVal) }

  // ── FTB Teams 접근 ────────────────────────────────────────────
  function api() {
    try { return FTBTeamsAPI.api() } catch (e) { return null }
  }

  function manager() {
    var a = api()
    if (!a) return null
    try { if (!a.isManagerLoaded()) return null } catch (e) {}
    try { return a.getManager() } catch (e2) { return null }
  }

  // 플레이어의 지금 팀(개인 팀 포함) — 없으면 null
  function teamOf(p) {
    var m = manager()
    if (!m) return null
    try {
      var opt = m.getTeamForPlayer(p)
      if (opt && opt.isPresent()) return opt.get()
    } catch (e) {}
    return null
  }

  function partyOf(p) {
    var t = teamOf(p)
    if (!t) return null
    try { return t.isPartyTeam() ? t : null } catch (e) { return null }
  }

  function teamById(idText) {
    var m = manager()
    if (!m) return null
    var clean = String(idText || '').replace(/-/g, '').toLowerCase()
    if (!clean) return null
    try {
      var teams = m.getTeams()
      var it = teams.iterator()
      while (it.hasNext()) {
        var t = it.next()
        var id = ''
        try { id = String(t.getId()) } catch (e) {}
        if (!id) continue
        if (id.replace(/-/g, '').toLowerCase() === clean ||
            id.replace(/-/g, '').toLowerCase().indexOf(clean) === 0) return t
      }
    } catch (e2) {}
    return null
  }

  function rankOf(team, uuid) {
    try {
      var r = team.getRankForPlayer(uuidObj(uuid))
      if (!r) return ''
      return String(r.getSerializedName())
    } catch (e) { return '' }
  }

  function uuidObj(text) {
    var s = String(text || '')
    try { return McUUID.fromString(s) } catch (e) {}
    try { return McUUID.fromString('00000000-0000-0000-0000-000000000000') } catch (e2) {}
    return null
  }

  function isManager(team, uuid) {
    var r = rankOf(team, uuid)
    return r === 'owner' || r === 'officer'
  }

  function teamName(team) {
    try { return String(team.getDisplayName()) } catch (e) {}
    try { return String(team.getName().getString()) } catch (e2) {}
    return '파티'
  }

  function teamColorHex(team) {
    try { return S.hexOf(team.getColor()) } catch (e) {}
    return '#34D399'
  }

  function maxPartySize() {
    try {
      var v = McServerConfig.MAX_TEAM_SIZE.get()
      var n = Math.floor(Number(v) || 0)
      return n > 0 ? n : 0
    } catch (e) { return 0 }
  }

  // 팀에 실제로 속한 사람(초대·동맹 제외)
  function memberUuids(team) {
    var out = []
    try {
      var arr = [McTeamRank.OWNER, McTeamRank.OFFICER, McTeamRank.MEMBER]
      for (var i = 0; i < arr.length; i++) {
        var map = team.getPlayersByRank(arr[i])
        if (!map) continue
        var it = map.keySet().iterator()
        while (it.hasNext()) {
          var u = String(it.next())
          var dup = false
          for (var j = 0; j < out.length; j++) if (out[j] === u) dup = true
          if (!dup) out.push(u)
        }
      }
    } catch (e) {
      try {
        var set = team.getMembers()
        var it2 = set.iterator()
        while (it2.hasNext()) out.push(String(it2.next()))
      } catch (e2) {}
    }
    return out
  }

  function invitedUuids(team) {
    var out = []
    try {
      var map = team.getPlayersByRank(McTeamRank.INVITED)
      if (!map) return out
      var it = map.keySet().iterator()
      while (it.hasNext()) out.push(String(it.next()))
    } catch (e) {}
    return out
  }

  function allyUuids(team) {
    var out = []
    try {
      var map = team.getPlayersByRank(McTeamRank.ALLY)
      if (!map) return out
      var it = map.keySet().iterator()
      while (it.hasNext()) out.push(String(it.next()))
    } catch (e) {}
    return out
  }

  // ── 이름·스킨 캐시 (오프라인 파티원 표시용) ─────────────────────
  //   저장 한 줄: uuid|name|lv|skinv|skinsig
  var nameCache = null
  var nameCacheAt = 0

  function readNameCache(server) {
    if (nameCache && (nowMs() - nameCacheAt) < 3000) return nameCache
    nameCache = {}
    nameCacheAt = nowMs()
    try {
      var text = nbtStr(server.persistentData, CONFIG.NAME_CACHE_KEY)
      if (!text) return nameCache
      var lines = text.split('\n')
      for (var i = 0; i < lines.length; i++) {
        if (!lines[i]) continue
        var a = String(lines[i]).split('|')
        if (a.length < 2) continue
        var u = String(a[0])
        nameCache[u] = {
          name: S.unesc(a[1]), lv: parseInt(a[2], 10) || 0,
          skinv: a.length > 3 ? S.unesc(a[3]) : '',
          skinsig: a.length > 4 ? S.unesc(a[4]) : ''
        }
      }
    } catch (e) {}
    return nameCache
  }

  var cacheDirty = false

  function putNameCache(uuid, name, lv, skinv, skinsig) {
    if (!nameCache) nameCache = {}
    var cur = nameCache[uuid] || { name: '', lv: 0, skinv: '', skinsig: '' }
    nameCache[uuid] = {
      name: name || cur.name, lv: lv || cur.lv,
      skinv: skinv || cur.skinv, skinsig: skinsig || cur.skinsig
    }
    cacheDirty = true
  }

  function saveNameCache(server) {
    if (!cacheDirty) return
    cacheDirty = false
    try {
      var out = []
      for (var u in nameCache) {
        var r = nameCache[u]
        out.push([u, S.esc(r.name), Math.floor(r.lv || 0), S.esc(r.skinv || ''), S.esc(r.skinsig || '')].join('|'))
      }
      if (out.length > CONFIG.NAME_CACHE_MAX) out = out.slice(out.length - CONFIG.NAME_CACHE_MAX)
      server.persistentData.putString(CONFIG.NAME_CACHE_KEY, out.join('\n'))
    } catch (e) { console.error(logTag + '이름 캐시 저장 실패: ' + e) }
  }

  // 접속 중 GameProfile 의 textures 값/서명 (랭킹 서버와 같은 방법)
  function texturesOf(p) {
    try {
      var prof = null
      try { prof = p.getGameProfile() } catch (e1) { prof = null }
      if (!prof) return null
      var props = null
      try { props = prof.getProperties() } catch (e2) { props = null }
      if (!props) return null
      var col = null
      try { col = props.get('textures') } catch (e3) { col = null }
      if (!col) return null
      var it = null
      try { it = col.iterator() } catch (e4) { it = null }
      if (!it || !it.hasNext()) return null
      var pr = it.next()
      if (!pr) return null
      var v = ''
      try { v = String(pr.value() || '') } catch (e5) { v = '' }
      if (!v) return null
      var sig = ''
      try { var sg = pr.signature(); if (sg !== null && sg !== undefined) sig = String(sg) } catch (e6) { sig = '' }
      return { v: v, s: sig }
    } catch (e) {}
    return null
  }

  function profileOf(uuid) {
    try { return new McGameProfile(uuidObj(uuid), nameOfUuid(uuid)) } catch (e) { return null }
  }

  function nameOfUuid(uuidText) {
    var u = String(uuidText || '')
    var server = null
    try { server = serverRef } catch (e) {}
    if (server) {
      try {
        var pl = server.getPlayerList().getPlayer(uuidObj(u))
        if (pl) return nameOf(pl)
      } catch (e1) {}
    }
    var c = nameCache ? nameCache[u] : null
    if (c && c.name) return c.name
    return u.replace(/-/g, '').substring(0, 8)
  }

  function onlinePlayer(server, uuidText) {
    try { return server.getPlayerList().getPlayer(uuidObj(uuidText)) } catch (e) { return null }
  }

  function onlinePlayers(server) {
    var out = []
    try {
      var arr = server.getPlayers()
      for (var i = 0; i < arr.length; i++) out.push(arr[i])
    } catch (e) {
      try {
        var it = server.getPlayerList().getPlayers().iterator()
        while (it.hasNext()) out.push(it.next())
      } catch (e2) {}
    }
    return out
  }

  function lifeLevelOf(p) {
    try {
      var text = ''
      try { text = p.persistentData.getString('life_skills') || '' } catch (e1) {}
      if (!text) return 0
      var LS = global.LifeShared
      if (!LS) return 0
      var skills = LS.parseSkills(text)
      return LS.stageSum(skills)
    } catch (e) { return 0 }
  }

  function playerByUuid(server, uuidText) {
    return onlinePlayer(server, uuidText)
  }

  function playerByName(server, name) {
    var n = String(name || '').trim()
    if (!n) return null
    try {
      var p = server.getPlayer(n)
      if (p) return p
    } catch (e) {}
    var list = onlinePlayers(server)
    for (var i = 0; i < list.length; i++) {
      if (nameOf(list[i]).toLowerCase() === n.toLowerCase()) return list[i]
    }
    return null
  }

  // ── 상태 만들기 ───────────────────────────────────────────────
  var serverRef = null

  function memberLine(server, team, uuid, viewer) {
    var p = onlinePlayer(server, uuid)
    var name = p ? nameOf(p) : nameOfUuid(uuid)
    var online = !!p
    var lv = 0
    var hp = 0
    var maxHp = 0
    var x = 0
    var z = 0
    var dim = ''
    var skinv = ''
    var skinsig = ''
    if (p) {
      lv = lifeLevelOf(p)
      try { hp = Math.ceil(Number(p.getHealth())) } catch (e1) {}
      try { maxHp = Math.ceil(Number(p.getMaxHealth())) } catch (e2) {}
      try { x = Math.floor(Number(p.getX())) } catch (e3) {}
      try { z = Math.floor(Number(p.getZ())) } catch (e4) {}
      try { dim = String(p.level().dimension().location()) } catch (e5) {}
      var tex = texturesOf(p)
      if (tex) { skinv = tex.v; skinsig = tex.s }
      putNameCache(uuid, name, lv, skinv, skinsig)
    } else {
      var c = nameCache ? nameCache[uuid] : null
      if (c) { lv = c.lv || 0; skinv = c.skinv || ''; skinsig = c.skinsig || '' }
    }
    return S.encMember({
      uuid: uuid, name: name, lv: lv, hp: hp, maxHp: maxHp, online: online,
      x: x, z: z, dim: dim, rank: rankOf(team, uuid), skinv: skinv, skinsig: skinsig
    })
  }

  function buildState(p, msg, msgKind) {
    var server = p.server
    serverRef = server
    var cache = readNameCache(server)
    var team = partyOf(p)
    var me = uuidOf(p)
    var data = {
      act: 'state', tick: nowMs(), me: me,
      hasParty: team ? 1 : 0,
      name: '', desc: '', color: '#34D399', owner: '', ownerName: '', short: '',
      count: 0, maxSize: maxPartySize(), invited: 0,
      isOwner: 0, canManage: 0,
      chunkShare: 0, chunkReady: McChunkProps ? 1 : 0, freeJoin: 0,
      members: '', invites: '', sent: '', online: '', allies: '',
      msg: String(msg || ''), msgKind: String(msgKind || '')
    }
    // 받은 초대 — 파티가 없을 때도 항상 계산한다 (미가입 화면의 초대 목록)
    var invitesOut = []
    var myInvited = {}
    try {
      var m = manager()
      if (m) {
        var it = m.getTeams().iterator()
        while (it.hasNext()) {
          var t = it.next()
          var isParty = false
          try { isParty = t.isPartyTeam() } catch (eP) { isParty = false }
          if (!isParty) continue
          var inv = invitedUuids(t)
          var mine = false
          for (var i = 0; i < inv.length; i++) if (inv[i] === me) mine = true
          if (!mine) continue
          var id = ''
          try { id = String(t.getId()) } catch (eI) {}
          var sh = S.shortId(id)
          myInvited[sh] = true
          var owner = ''
          try { owner = String(t.getOwner()) } catch (eO) {}
          invitesOut.push([S.esc(sh), S.esc(teamName(t)), S.esc(nameOfUuid(owner)),
            memberUuids(t).length, S.esc(teamColorHex(t))].join('|'))
        }
      }
    } catch (e) { console.error(logTag + '초대 목록: ' + e) }
    data.invites = invitesOut.join('\n')

    if (team) {
      data.name = S.cleanText(teamName(team))
      try { data.desc = S.cleanText(String(team.getDescription() || '')) } catch (eD) {}
      data.color = teamColorHex(team)
      var owner = ''
      try { owner = String(team.getOwner()) } catch (eOw) {}
      data.owner = owner
      data.ownerName = nameOfUuid(owner)
      var id2 = ''
      try { id2 = String(team.getId()) } catch (eId) {}
      data.short = S.shortId(id2)
      data.isOwner = (owner === me) ? 1 : 0
      data.canManage = isManager(team, me) ? 1 : 0
      try { data.freeJoin = team.getProperty(McTeamProperties.FREE_TO_JOIN) ? 1 : 0 } catch (eFj) {}

      // 청크 공유 (동맹에게 땅 개방)
      if (McChunkProps && McPrivacyMode) {
        try {
          var mode = team.getProperty(McChunkProps.BLOCK_EDIT_AND_INTERACT_MODE)
          var sn = mode ? String(mode.getSerializedName()) : ''
          data.chunkShare = (sn === 'allies' || sn === 'public') ? 1 : 0
        } catch (eCh) { data.chunkShare = 0 }
      }

      // 멤버 — 파티장 먼저, 그 다음 이름 순
      var uuids = memberUuids(team)
      var rows = []
      for (var i2 = 0; i2 < uuids.length; i2++) {
        var r = rankOf(team, uuids[i2])
        var line = memberLine(server, team, uuids[i2], me)
        rows.push({ rank: r, line: line, name: nameOfUuid(uuids[i2]) })
      }
      rows.sort(function (a, b) {
        var pa = a.rank === 'owner' ? 0 : (a.rank === 'officer' ? 1 : 2)
        var pb = b.rank === 'owner' ? 0 : (b.rank === 'officer' ? 1 : 2)
        if (pa !== pb) return pa - pb
        return a.name < b.name ? -1 : (a.name > b.name ? 1 : 0)
      })
      var lines = []
      for (var i3 = 0; i3 < rows.length; i3++) lines.push(rows[i3].line)
      data.members = lines.join('\n')
      data.count = uuids.length

      // 보낸 초대
      var sentUuids = invitedUuids(team)
      data.invited = sentUuids.length
      var sentLines = []
      for (var i4 = 0; i4 < sentUuids.length; i4++) {
        sentLines.push(S.esc(nameOfUuid(sentUuids[i4])) + '|' + data.short)
        myInvited[S.shortId(String(team.getId()))] = false
      }
      data.sent = sentLines.join('\n')

      // 동맹
      var allyLines = []
      var au = allyUuids(team)
      var m2 = manager()
      for (var i5 = 0; i5 < au.length; i5++) {
        var aname = nameOfUuid(au[i5])
        var ateamName = ''
        try {
          var opt = m2.getTeamForPlayerID(uuidObj(au[i5]))
          if (opt && opt.isPresent()) ateamName = teamName(opt.get())
        } catch (eAt) {}
        allyLines.push([S.esc(au[i5]), S.esc(aname), S.esc(ateamName)].join('|'))
      }
      data.allies = allyLines.join('\n')
    }

    // 초대 후보 — 접속자 중 이 파티에 없는 사람
    var onlineLines = []
    var list = onlinePlayers(server)
    var inTeam = {}
    if (team) {
      var all = memberUuids(team)
      for (var i6 = 0; i6 < all.length; i6++) inTeam[all[i6]] = true
      var iv = invitedUuids(team)
      for (var i7 = 0; i7 < iv.length; i7++) inTeam[iv[i7]] = true
    }
    for (var i8 = 0; i8 < list.length; i8++) {
      var q = list[i8]
      var qu = uuidOf(q)
      if (qu === me) continue
      if (inTeam[qu]) continue
      var qlv = lifeLevelOf(q)
      var qtex = texturesOf(q)
      putNameCache(qu, nameOf(q), qlv, qtex ? qtex.v : '', qtex ? qtex.s : '')
      var other = partyOf(q)
      onlineLines.push([S.esc(qu), S.esc(nameOf(q)), qlv, other ? 0 : 1,
        S.esc(qtex ? qtex.v : ''), S.esc(qtex ? qtex.s : '')].join('|'))
    }
    data.online = onlineLines.join('\n')
    saveNameCache(server)
    return data
  }

  // ── 화면 열린 사람 관리 ───────────────────────────────────────
  var openScreens = {}
  var lastActAt = {}

  function pushState(p, msg, msgKind, force) {
    if (!p) return
    try {
      var data = buildState(p, msg, msgKind)
      if (force) data.force = 1
      p.sendData(S.PACKET_STATE, data)
    } catch (e) { console.error(logTag + '상태 전송 실패: ' + e) }
  }

  function pushOpenScreens(server) {
    var keys = []
    for (var k in openScreens) keys.push(k)
    for (var i = 0; i < keys.length; i++) {
      var u = keys[i]
      var rec = openScreens[u]
      if (nowMs() - rec.at > CONFIG.OPEN_TIMEOUT_MS) { delete openScreens[u]; continue }
      var p = onlinePlayer(server, u)
      if (!p) { delete openScreens[u]; continue }
      pushState(p, '', '')
    }
  }

  // ── 초대 알림 (채팅 클릭 단추) ────────────────────────────────
  var notified = {}     // uuid -> { short: 1 }

  function inviteNotice(p, team, short) {
    var me = uuidOf(p)
    if (!notified[me]) notified[me] = {}
    if (notified[me][short]) return
    notified[me][short] = 1
    var tname = teamName(team)
    var owner = ''
    try { owner = nameOfUuid(String(team.getOwner())) } catch (eO) {}
    try {
      if (McComponent && McStyle && McClickEvent) {
        var root = McComponent.literal('')
        var grey = McChatFormatting ? McChatFormatting.GRAY : null
        var mint = McChatFormatting ? McChatFormatting.GREEN : null
        var head = McComponent.literal('[파티] ').withStyle(McStyle.EMPTY.withColor(mint))
        root.append(head)
        root.append(McComponent.literal(owner + '님의 파티 「' + tname + '」에 초대받았습니다. '))
        var stA = McStyle.EMPTY.withColor(mint)
        try { stA = stA.withClickEvent(new McClickEvent(McClickEvent.Action.RUN_COMMAND, '/파티 수락 ' + short)) } catch (e1) {}
        root.append(McComponent.literal('[수락]').withStyle(stA))
        root.append(McComponent.literal('  '))
        var stR = McStyle.EMPTY.withColor(McChatFormatting ? McChatFormatting.RED : null)
        try { stR = stR.withClickEvent(new McClickEvent(McClickEvent.Action.RUN_COMMAND, '/파티 거절 ' + short)) } catch (e3) {}
        root.append(McComponent.literal('[거절]').withStyle(stR))
        root.append(McComponent.literal('  '))
        var stO = McStyle.EMPTY.withColor(grey)
        try { stO = stO.withClickEvent(new McClickEvent(McClickEvent.Action.RUN_COMMAND, '/파티')) } catch (e4) {}
        root.append(McComponent.literal('[파티 열기]').withStyle(stO))
        p.sendSystemMessage(root)
        return
      }
    } catch (e) { console.error(logTag + '초대 알림(컴포넌트) 실패: ' + e) }
    // 폴백 — 클릭 없이 문장만
    tell(p, '[파티] ' + owner + '님의 파티 「' + tname + '」에 초대받았습니다. /파티 를 열어 수락하세요.')
  }

  function sweep(server) {
    var cache = readNameCache(server)
    // 접속자 이름·스킨·생활 레벨 갱신
    var list = onlinePlayers(server)
    for (var i = 0; i < list.length; i++) {
      var p = list[i]
      var tex = texturesOf(p)
      putNameCache(uuidOf(p), nameOf(p), lifeLevelOf(p), tex ? tex.v : '', tex ? tex.s : '')
    }
    saveNameCache(server)

    // 초대 알림 — 팀 목록을 한 번만 훑는다
    var m = manager()
    if (!m) return
    var seen = {}
    try {
      var it = m.getTeams().iterator()
      while (it.hasNext()) {
        var t = it.next()
        var isParty = false
        try { isParty = t.isPartyTeam() } catch (eP) { isParty = false }
        if (!isParty) continue
        var id = ''
        try { id = String(t.getId()) } catch (eI) {}
        var sh = S.shortId(id)
        var inv = invitedUuids(t)
        for (var j = 0; j < inv.length; j++) {
          var u = inv[j]
          if (!seen[u]) seen[u] = {}
          seen[u][sh] = 1
          var online = onlinePlayer(server, u)
          if (!online) continue
          inviteNotice(online, t, sh)
        }
      }
    } catch (e) { console.error(logTag + '초대 알림: ' + e) }

    // 사라진 초대는 기억에서 지운다 (다시 초대받으면 또 알린다)
    for (var uu in notified) {
      for (var sh2 in notified[uu]) {
        if (!seen[uu] || !seen[uu][sh2]) delete notified[uu][sh2]
      }
    }
  }

  // ── 동작 ──────────────────────────────────────────────────────
  function profilesOf(players) {
    var list = new McArrayList()
    for (var i = 0; i < players.length; i++) {
      var pr = null
      try { pr = players[i].getGameProfile() } catch (e) { pr = null }
      if (pr) list.add(pr)
    }
    return list
  }

  function fail(p, text) { pushState(p, text, 'err') }
  function ok(p, text) { pushState(p, text, 'ok') }

  function doCreate(p, msg) {
    if (partyOf(p)) return fail(p, '이미 파티에 속해 있습니다.')
    var name = S.cleanPartyName(ns(msg, 'name'))
    if (!S.validPartyName(name)) return fail(p, '파티 이름은 ' + S.NAME_MIN + '~' + S.NAME_MAX + '자로 지어 주세요.')
    var desc = S.cleanText(ns(msg, 'desc')).trim()
    var rgb = S.parseHex(ns(msg, 'color') || '#34D399')
    var m = manager()
    if (!m) return fail(p, 'FTB Teams 가 아직 준비되지 않았습니다. 잠시 뒤 다시 시도해 주세요.')
    try {
      var color = McColor4I ? McColor4I.rgb(rgb.r, rgb.g, rgb.b) : null
      m.createPartyTeam(p, name, desc, color)
    } catch (e) {
      console.error(logTag + '파티 만들기: ' + e)
      return fail(p, '파티를 만들지 못했습니다 — ' + msgOf(e))
    }
    ok(p, '「' + name + '」 파티를 만들었습니다.')
  }

  function doInvite(p, msg) {
    var team = partyOf(p)
    if (!team) return fail(p, '파티에 속해 있지 않습니다.')
    if (!isManager(team, uuidOf(p))) return fail(p, '파티장·부파티장만 초대할 수 있습니다.')
    var want = ns(msg, 'name')
    var target = playerByName(p.server, want)
    if (!target) return fail(p, '「' + want + '」 님은 지금 접속 중이 아닙니다.')
    if (uuidOf(target) === uuidOf(p)) return fail(p, '자기 자신은 초대할 수 없습니다.')
    if (partyOf(target)) return fail(p, nameOf(target) + ' 님은 이미 다른 파티에 속해 있습니다.')
    try {
      team.invite(p, profilesOf([target]))
      var tu2 = uuidOf(target)
      if (!notified[tu2]) notified[tu2] = {}
      delete notified[tu2][S.shortId(String(team.getId()))]
      inviteNotice(target, team, S.shortId(String(team.getId())))
      ok(p, nameOf(target) + ' 님을 초대했습니다.')
    } catch (e) {
      console.error(logTag + '초대: ' + e)
      fail(p, '초대하지 못했습니다 — ' + msgOf(e))
    }
  }

  function doAccept(p, msg) {
    if (partyOf(p)) return fail(p, '이미 파티에 속해 있습니다.')
    var team = null
    var short = ns(msg, 'short').toLowerCase()
    if (short) team = teamById(short)
    if (!team) {
      // 초대가 하나뿐이면 팀을 안 골라도 된다
      var m = manager()
      var found = []
      try {
        var it = m.getTeams().iterator()
        while (it.hasNext()) {
          var t = it.next()
          if (!t.isPartyTeam()) continue
          if (rankOf(t, uuidOf(p)) === 'invited') found.push(t)
        }
      } catch (e) {}
      if (found.length === 1) team = found[0]
      else if (found.length === 0) return fail(p, '받은 초대가 없습니다.')
      else return fail(p, '어느 파티에 가입할지 골라 주세요.')
    }
    if (!team || !team.isPartyTeam()) return fail(p, '그 파티를 찾지 못했습니다.')
    try {
      team.join(p)
    } catch (e) {
      console.error(logTag + '수락: ' + e)
      return fail(p, '가입하지 못했습니다 — ' + msgOf(e))
    }
    try { delete notified[uuidOf(p)][S.shortId(String(team.getId()))] } catch (eN) {}
    ok(p, '「' + teamName(team) + '」 파티에 가입했습니다.')
  }

  function doDecline(p, msg) {
    var team = teamById(ns(msg, 'short'))
    if (!team) return fail(p, '초대를 찾지 못했습니다.')
    try {
      team.declineInvitation(p.createCommandSourceStack())
      try { delete notified[uuidOf(p)][S.shortId(String(team.getId()))] } catch (eD) {}
      ok(p, '초청을 거절했습니다.')
    } catch (e) {
      console.error(logTag + '거절: ' + e)
      fail(p, '거절하지 못했습니다 — ' + msgOf(e))
    }
  }

  function doKick(p, msg) {
    var team = partyOf(p)
    if (!team) return fail(p, '파티에 속해 있지 않습니다.')
    if (!isManager(team, uuidOf(p))) return fail(p, '파티장·부파티장만 내보낼 수 있습니다.')
    var want = ns(msg, 'name')
    var target = playerByName(p.server, want)
    var tu = target ? uuidOf(target) : ''
    if (!tu) {
      // 오프라인 파티원 — 이름으로 uuid 찾기
      var members = memberUuids(team)
      for (var i = 0; i < members.length; i++) {
        if (nameOfUuid(members[i]).toLowerCase() === want.toLowerCase()) tu = members[i]
      }
    }
    if (!tu) return fail(p, '그 파티원을 찾지 못했습니다.')
    if (tu === uuidOf(p)) return fail(p, '자기 자신은 내보낼 수 없습니다.')
    if (rankOf(team, tu) === 'owner') return fail(p, '파티장은 내보낼 수 없습니다.')
    var pr = null
    try { pr = new McGameProfile(uuidObj(tu), nameOfUuid(tu)) } catch (eP) { pr = null }
    if (!pr) return fail(p, '대상 정보를 만들지 못했습니다.')
    var list = new McArrayList()
    list.add(pr)
    try {
      team.kick(p.createCommandSourceStack(), list)
      ok(p, nameOfUuid(tu) + ' 님을 내보냈습니다.')
    } catch (e) {
      console.error(logTag + '추방: ' + e)
      fail(p, '내보내지 못했습니다 — ' + msgOf(e))
    }
  }

  function doTransfer(p, msg) {
    var team = partyOf(p)
    if (!team) return fail(p, '파티에 속해 있지 않습니다.')
    if (uuidOf(p) !== String(team.getOwner())) return fail(p, '파티장만 위임할 수 있습니다.')
    var want = ns(msg, 'name')
    var tu = ''
    var members = memberUuids(team)
    for (var i = 0; i < members.length; i++) {
      if (nameOfUuid(members[i]).toLowerCase() === want.toLowerCase()) tu = members[i]
    }
    if (!tu) {
      var target = playerByName(p.server, want)
      if (target) tu = uuidOf(target)
    }
    if (!tu) return fail(p, '그 파티원을 찾지 못했습니다.')
    if (tu === uuidOf(p)) return fail(p, '자기 자신에게 위임할 수 없습니다.')
    var pr = null
    try { pr = new McGameProfile(uuidObj(tu), nameOfUuid(tu)) } catch (eP) { pr = null }
    if (!pr) return fail(p, '대상 정보를 만들지 못했습니다.')
    try {
      team.transferOwnership(p.createCommandSourceStack(), pr)
      ok(p, nameOfUuid(tu) + ' 님에게 파티장을 넘겼습니다.')
    } catch (e) {
      console.error(logTag + '위임: ' + e)
      fail(p, '위임하지 못했습니다 — ' + msgOf(e))
    }
  }

  function doLeave(p) {
    var team = partyOf(p)
    if (!team) return fail(p, '파티에 속해 있지 않습니다.')
    try {
      team.leave(uuidObj(uuidOf(p)))
      ok(p, '파티에서 나왔습니다.')
    } catch (e) {
      console.error(logTag + '탈퇴: ' + e)
      fail(p, '나가지 못했습니다 — ' + msgOf(e))
    }
  }

  function doDisband(p) {
    var team = partyOf(p)
    if (!team) return fail(p, '파티에 속해 있지 않습니다.')
    if (uuidOf(p) !== String(team.getOwner())) return fail(p, '파티장만 해산할 수 있습니다.')
    try {
      var name = teamName(team)
      team.forceDisband(p.createCommandSourceStack())
      ok(p, '「' + name + '」 파티를 해산했습니다.')
    } catch (e) {
      console.error(logTag + '해산: ' + e)
      fail(p, '해산하지 못했습니다 — ' + msgOf(e))
    }
  }

  function doSettings(p, msg) {
    var team = partyOf(p)
    if (!team) return fail(p, '파티에 속해 있지 않습니다.')
    if (!isManager(team, uuidOf(p))) return fail(p, '파티장·부파티장만 설정을 바꿀 수 있습니다.')
    var name = S.cleanPartyName(ns(msg, 'name'))
    if (!S.validPartyName(name)) return fail(p, '파티 이름은 ' + S.NAME_MIN + '~' + S.NAME_MAX + '자로 지어 주세요.')
    var desc = S.cleanText(ns(msg, 'desc')).trim()
    if (desc.length > S.DESC_MAX) return fail(p, '설명은 ' + S.DESC_MAX + '자까지 쓸 수 있습니다.')
    var rgb = S.parseHex(ns(msg, 'color') || teamColorHex(team))
    try {
      team.setProperty(McTeamProperties.DISPLAY_NAME, name)
      team.setProperty(McTeamProperties.DESCRIPTION, desc)
    } catch (e) {
      console.error(logTag + '설정: ' + e)
      return fail(p, '설정을 바꾸지 못했습니다 — ' + msgOf(e))
    }
    try {
      if (McColor4I) {
        var color = McColor4I.rgb(rgb.r, rgb.g, rgb.b)
        team.setProperty(McTeamProperties.COLOR, color)
        try { team.syncOnePropertyToAll(p.server, McTeamProperties.COLOR, color) } catch (e2) {}
      }
    } catch (e3) {}
    try { team.syncOnePropertyToAll(p.server, McTeamProperties.DISPLAY_NAME, name) } catch (e4) {}
    try { team.syncOnePropertyToAll(p.server, McTeamProperties.DESCRIPTION, desc) } catch (e5) {}
    ok(p, '파티 설정을 저장했습니다.')
  }

  function doChunk(p, msg) {
    if (!McChunkProps || !McPrivacyMode) return fail(p, 'FTB Chunks 가 없어 청크 공유를 바꿀 수 없습니다.')
    var team = partyOf(p)
    if (!team) return fail(p, '파티에 속해 있지 않습니다.')
    if (!isManager(team, uuidOf(p))) return fail(p, '파티장·부파티장만 바꿀 수 있습니다.')
    var on = nn(msg, 'on', 0) === 1
    var mode = on ? McPrivacyMode.ALLIES : McPrivacyMode.PRIVATE
    try {
      team.setProperty(McChunkProps.BLOCK_EDIT_AND_INTERACT_MODE, mode)
      try { team.syncOnePropertyToAll(p.server, McChunkProps.BLOCK_EDIT_AND_INTERACT_MODE, mode) } catch (e1) {}
      ok(p, on ? '동맹 파티도 우리 땅을 쓸 수 있게 했습니다.' : '땅은 파티원만 쓸 수 있습니다.')
    } catch (e) {
      console.error(logTag + '청크 공유: ' + e)
      fail(p, '바꾸지 못했습니다 — ' + msgOf(e))
    }
  }

  function doAllyAdd(p, msg) {
    var team = partyOf(p)
    if (!team) return fail(p, '파티에 속해 있지 않습니다.')
    if (!isManager(team, uuidOf(p))) return fail(p, '파티장·부파티장만 동맹을 맺을 수 있습니다.')
    var want = ns(msg, 'name')
    var target = playerByName(p.server, want)
    if (!target) return fail(p, '「' + want + '」 님은 지금 접속 중이 아닙니다.')
    if (!partyOf(target)) return fail(p, nameOf(target) + ' 님은 파티에 속해 있지 않습니다.')
    try {
      team.addAlly(p.createCommandSourceStack(), profilesOf([target]))
      ok(p, nameOf(target) + ' 님의 파티와 동맹을 맺었습니다.')
    } catch (e) {
      console.error(logTag + '동맹: ' + e)
      fail(p, '동맹을 맺지 못했습니다 — ' + msgOf(e))
    }
  }

  function doAllyRemove(p, msg) {
    var team = partyOf(p)
    if (!team) return fail(p, '파티에 속해 있지 않습니다.')
    if (!isManager(team, uuidOf(p))) return fail(p, '파티장·부파티장만 동맹을 풀 수 있습니다.')
    var tu = ns(msg, 'uuid')
    if (!tu) return fail(p, '동맹을 찾지 못했습니다.')
    var pr = null
    try { pr = new McGameProfile(uuidObj(tu), nameOfUuid(tu)) } catch (eP) { pr = null }
    if (!pr) return fail(p, '대상 정보를 만들지 못했습니다.')
    var list = new McArrayList()
    list.add(pr)
    try {
      team.removeAlly(p.createCommandSourceStack(), list)
      ok(p, '동맹을 풀었습니다.')
    } catch (e) {
      console.error(logTag + '동맹 해제: ' + e)
      fail(p, '동맹을 풀지 못했습니다 — ' + msgOf(e))
    }
  }

  function handleAct(p, msg) {
    var me = uuidOf(p)
    var now = nowMs()
    var last = lastActAt[me] || 0
    if (now - last < CONFIG.ACTION_COOLDOWN_MS) return
    lastActAt[me] = now

    var act = ns(msg, 'act')
    if (act === ACT.OPEN) {
      openScreens[me] = { at: now }
      return pushState(p, '', '', true)
    }
    if (act === ACT.CLOSE) { delete openScreens[me]; return }
    if (act === ACT.PING) {
      // 화면이 열려 있다는 신호 — 등록이 끊겼으면 다시 잡는다
      openScreens[me] = { at: now }
      return
    }
    if (act === ACT.CREATE) return doCreate(p, msg)
    if (act === ACT.INVITE) return doInvite(p, msg)
    if (act === ACT.ACCEPT) return doAccept(p, msg)
    if (act === ACT.DECLINE) return doDecline(p, msg)
    if (act === ACT.KICK) return doKick(p, msg)
    if (act === ACT.TRANSFER) return doTransfer(p, msg)
    if (act === ACT.LEAVE) return doLeave(p)
    if (act === ACT.DISBAND) return doDisband(p)
    if (act === ACT.SETTINGS) return doSettings(p, msg)
    if (act === ACT.CHUNK) return doChunk(p, msg)
    if (act === ACT.ALLY_ADD) return doAllyAdd(p, msg)
    if (act === ACT.ALLY_REMOVE) return doAllyRemove(p, msg)
  }

  // ── 패킷 ──────────────────────────────────────────────────────
  NetworkEvents.dataReceived(S.PACKET_ACT, event => {
    var p = null
    try { p = event.player } catch (e) { p = null }
    if (!p) return
    try {
      handleAct(p, event.data)
    } catch (e) {
      console.error(logTag + '동작 처리 실패: ' + e)
      fail(p, '처리하지 못했습니다.')
    }
  })

  // ── 주기 작업 ─────────────────────────────────────────────────
  var tickCount = 0
  ServerEvents.tick(event => {
    var server = null
    try { server = event.server } catch (e) { server = null }
    if (!server) return
    serverRef = server
    tickCount++
    if (tickCount % CONFIG.SWEEP_TICKS === 0) {
      try { sweep(server) } catch (e) { console.error(logTag + 'sweep: ' + e) }
    }
    if (tickCount % CONFIG.PUSH_TICKS === 0) {
      try { pushOpenScreens(server) } catch (e2) { console.error(logTag + 'push: ' + e2) }
    }
  })

  PlayerEvents.loggedOut(event => {
    try {
      var u = uuidOf(event.player)
      delete openScreens[u]
      delete lastActAt[u]
    } catch (e) {}
  })

  // ── 명령어 ────────────────────────────────────────────────────
  function openFor(p) {
    openScreens[uuidOf(p)] = { at: nowMs() }
    pushState(p, '', '', true)
  }

  ServerEvents.commandRegistry(event => {
    var Commands = event.commands
    var StringArgumentType = null
    try { StringArgumentType = Java.loadClass('com.mojang.brigadier.arguments.StringArgumentType') } catch (eS) { StringArgumentType = null }
    var argWord = StringArgumentType ? StringArgumentType.word() : null
    var argStr = StringArgumentType ? StringArgumentType.string() : null

    var root = Commands.literal('파티')
      .executes(ctx => {
        var p = ctx.source.player
        if (!p) return 0
        openFor(p)
        return 1
      })

    if (argWord) {
      root = root.then(Commands.literal('열기').executes(ctx => {
        var p = ctx.source.player
        if (!p) return 0
        openFor(p)
        return 1
      }))
      root = root.then(Commands.literal('수락').then(Commands.argument('팀', argWord).executes(ctx => {
        var p = ctx.source.player
        if (!p) return 0
        try { doAccept(p, { short: StringArgumentType.getString(ctx, '팀') }) } catch (e) { console.error(logTag + e) }
        return 1
      })))
      root = root.then(Commands.literal('거절').then(Commands.argument('팀', argWord).executes(ctx => {
        var p = ctx.source.player
        if (!p) return 0
        try { doDecline(p, { short: StringArgumentType.getString(ctx, '팀') }) } catch (e) { console.error(logTag + e) }
        return 1
      })))
      root = root.then(Commands.literal('초대').then(Commands.argument('닉네임', argWord).executes(ctx => {
        var p = ctx.source.player
        if (!p) return 0
        try { doInvite(p, { name: StringArgumentType.getString(ctx, '닉네임') }) } catch (e) { console.error(logTag + e) }
        return 1
      })))
      root = root.then(Commands.literal('추방').then(Commands.argument('닉네임', argWord).executes(ctx => {
        var p = ctx.source.player
        if (!p) return 0
        try { doKick(p, { name: StringArgumentType.getString(ctx, '닉네임') }) } catch (e) { console.error(logTag + e) }
        return 1
      })))
      root = root.then(Commands.literal('위임').then(Commands.argument('닉네임', argWord).executes(ctx => {
        var p = ctx.source.player
        if (!p) return 0
        try { doTransfer(p, { name: StringArgumentType.getString(ctx, '닉네임') }) } catch (e) { console.error(logTag + e) }
        return 1
      })))
    }
    root = root.then(Commands.literal('탈퇴').executes(ctx => {
      var p = ctx.source.player
      if (!p) return 0
      doLeave(p)
      return 1
    }))
    root = root.then(Commands.literal('해산').executes(ctx => {
      var p = ctx.source.player
      if (!p) return 0
      doDisband(p)
      return 1
    }))
    root = root.then(Commands.literal('정보').executes(ctx => {
      var p = ctx.source.player
      if (!p) return 0
      var team = partyOf(p)
      if (!team) { tell(p, '[파티] 아직 파티가 없습니다. /파티 로 만들 수 있습니다.'); return 1 }
      var members = memberUuids(team)
      tell(p, '[파티] 「' + teamName(team) + '」 ' + members.length + '명 · 파티장 ' + nameOfUuid(String(team.getOwner())))
      return 1
    }))

    event.register(root)
  })

  console.info(logTag + '서버 준비 완료 ( /파티 · FTB Teams 연동 )')
})()
