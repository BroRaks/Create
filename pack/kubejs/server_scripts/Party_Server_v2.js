// kubejs/server_scripts/Party_Server_v2.js
// 필요: kubejs/startup_scripts/Party_Shared_v2.js (없으면 조용히 아무것도 하지 않습니다)
//
// v2 (2026-12-17): 파티 전용 보이스(Plasmo Voice 2.2.1) — 근거리 음성과 병행, /파티 화면에서 ON/OFF
// v2.1 (2026-12-19): 서버 파티 목록(partyList) · 가입 신청 큐(요청수락/요청거절) · 공개 파티(바로 가입)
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
    console.error('[Party] kubejs/startup_scripts/Party_Shared_v2.js 가 없습니다. 파일을 넣고 게임을 "재시작"하세요.')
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

  // ── 🔔 19번 파티 알림음(디스코드풍) 통일 ──────────────────────────
  //   클라(Party_Client_v2)로 알림음 키를 보낸다 — 채널 'party:sfx' { key }
  //     invite · accept · decline · leave · voice_join · voice_leave
  //   클라는 kubejs:party.<key> 를 「알림 / 시스템」(notify) 볼륨 배율로 재생하고 같은 키는 쿨다운으로 한 번만 울린다.
  //   · 본인 동작의 결과는 상태(msg)의 sfx 칸으로 보낸다 → 같은 이벤트를 패킷으로 또 보내면 이중 재생이므로 금지
  //   · 남의 동작으로 생기는 알림(초대 도착·가입 신청·강퇴된 사람 등)만 이 패킷을 쓴다
  function sendSfx(p, key) {
    if (!p || !key) return false
    try { p.sendData('party:sfx', { key: String(key) }); return true } catch (e) { return false }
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

  // ── 공개 파티 · 가입 신청 큐 ─────────────────────────────────
  //  FTB Teams 의 team.join(p) 은 초대 여부를 따지지 않고 바로 가입시킨다(초대·공개 여부는 명령 쪽 규칙).
  //  그래서 비공개 파티의 '가입 신청'은 이 서버 스크립트의 큐에 쌓아 두고,
  //  파티장·부파티장이 수락하면 초대(invited) → join 으로 FTB 에 반영한다.
  var JOIN_REQ_KEY = 'party_join_requests_v1'
  var JR = { loaded: false, teams: {} }   // teamId(전체 uuid) → { uuid: { name, at } }

  function teamKey(team) {
    try { return String(team.getId()) } catch (e) { return '' }
  }

  function sameTeamId(a, b) {
    var x = String(a || '').replace(/-/g, '').toLowerCase()
    var y = String(b || '').replace(/-/g, '').toLowerCase()
    return !!x && x === y
  }

  function isEmptyObj(o) {
    for (var k in o) { if (Object.prototype.hasOwnProperty.call(o, k)) return false }
    return true
  }

  // java.lang.Boolean 객체는 Rhino 에서 truthy 로 읽힐 수 있어 값으로 판정한다
  function boolProp(v) {
    if (v === true) return true
    if (v === false || v === null || v === undefined) return false
    try { if (typeof v.booleanValue === 'function') return !!v.booleanValue() } catch (e) {}
    return String(v) === 'true'
  }

  function freeJoinOf(team) {
    try { return boolProp(team.getProperty(McTeamProperties.FREE_TO_JOIN)) } catch (e) { return false }
  }

  function loadJoinReqs(server) {
    if (JR.loaded || !server) return
    JR.loaded = true
    try {
      var text = nbtStr(server.persistentData, JOIN_REQ_KEY)
      if (!text) return
      var lines = text.split('\n')
      for (var i = 0; i < lines.length; i++) {
        if (!lines[i]) continue
        var a = String(lines[i]).split('|')
        if (a.length < 4) continue
        var tid = String(a[0])
        if (!JR.teams[tid]) JR.teams[tid] = {}
        JR.teams[tid][String(a[1])] = { name: S.unesc(a[2]), at: parseInt(a[3], 10) || 0 }
      }
    } catch (e) { console.error(logTag + '가입 신청 읽기 실패: ' + e) }
  }

  function saveJoinReqs(server) {
    if (!server) return
    try {
      var out = []
      for (var tid in JR.teams) {
        var map = JR.teams[tid]
        for (var u in map) {
          var r = map[u]
          out.push([tid, u, S.esc(r && r.name ? r.name : ''), Math.floor((r && r.at) || 0)].join('|'))
        }
      }
      server.persistentData.putString(JOIN_REQ_KEY, out.join('\n'))
    } catch (e) { console.error(logTag + '가입 신청 저장 실패: ' + e) }
  }

  function reqOf(team, uuid) {
    var tid = teamKey(team)
    var map = JR.teams[tid]
    return (map && uuid) ? map[String(uuid)] || null : null
  }

  function removeReqOnTeam(server, team, uuid) {
    if (!team || !uuid) return false
    var tid = teamKey(team)
    var map = JR.teams[tid]
    if (!map || !map[String(uuid)]) return false
    delete map[String(uuid)]
    if (isEmptyObj(map)) delete JR.teams[tid]
    saveJoinReqs(server)
    return true
  }

  // 이 사람이 다른 파티들에 넣어 둔 신청을 모두 지운다 (파티에 들어갔을 때)
  function clearReqsOfUser(server, uuid, exceptTeamId) {
    var changed = false
    for (var tid in JR.teams) {
      if (exceptTeamId && sameTeamId(tid, exceptTeamId)) continue
      var map = JR.teams[tid]
      if (map && map[String(uuid)]) {
        delete map[String(uuid)]
        changed = true
      }
      if (map && isEmptyObj(map)) { delete JR.teams[tid]; changed = true }
    }
    if (changed) saveJoinReqs(server)
  }

  function isPartyFull(team) {
    var max = maxPartySize()
    if (max <= 0) return false
    return memberUuids(team).length >= max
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

  // ══════════════════════════════════════════════════════════════
  //  파티 보이스 (Plasmo Voice 2.2.1)
  // ══════════════════════════════════════════════════════════════
  //  무엇을 하나
  //   · PV 서버에 'party_voice' 활성화를 하나 등록한다. 근거리('proximity')와 별개다.
  //   · 파티원이 이 활성화로 말하면(클라는 INHERIT 로 근거리와 동시에 보낸다) 서버가 받아서
  //     **파티원에게만** broadcast 소스로 다시 보낸다 — 거리·차원과 무관하게 들린다.
  //   · 근거리 음성은 건드리지 않는다(다른 활성화·다른 소스라 그대로 들린다).
  //   · 파티 보이스를 끈 사람은 보내지도 받지도 않는다(명단에서 뺀다).
  //
  //  확인한 바이트코드 (plasmovoice-neoforge-1.21.1-2.2.1, javap)
  //   · ModVoiceServer.INSTANCE → PlasmoVoiceServer
  //   · getActivationManager().createBuilder(addon, id, name, icon, translation, weight)
  //   · ServerActivation.onPlayerActivation({ onActivation }) · onPlayerActivationEnd({ onActivationEnd })
  //   · 결과는 ServerActivation$Result.HANDLED / IGNORED
  //   · getSourceLineManager().getLineByName('proximity') → line.createBroadcastSource(bool, CodecInfo, Consumer)
  //   · ServerBroadcastSource.setPlayers(Collection) · setSender(VoicePlayer) · setCameraRelative(bool)
  //   · new SourceAudioPacket(seq, (byte) source.getState(), data, source.getId(), distance)
  //     ※ Rhino 포크(2101.2.7)는 자바 byte[] (NativeJavaArray)를 byte[] 매개변수에 그대로 넘기면
  //       ArrayTypeInfo 변환에서 배열 하나를 원소 타입(byte)으로 바꾸려다 실패한다
  //       (InternalError: Cannot convert dev.latvian.mods.rhino.NativeJavaArray@… to byte, #686).
  //       JS 숫자 배열로 풀어 넘기면 Rhino가 byte[]로 정확히 변환한다 — pvByteArray 참고.
  //   · source.sendAudioPacket(packet, PlayerActivationInfo) · source.sendAudioEnd(seq)
  //   · VoicePlayer.isMicrophoneMuted() · getInstance().getUuid()/getName()
  //  ※ 소스 라인은 새로 만들지 않고 'proximity' 를 쓴다 — 클라이언트가 모르는 라인 id 면 소리를 못 만든다.
  function pvLoad(name) {
    try { return Java.loadClass(name) } catch (e) { return null }
  }
  var McModVoiceServer = pvLoad('su.plo.voice.server.ModVoiceServer')
  var McActResult = pvLoad('su.plo.voice.api.server.audio.capture.ServerActivation$Result')
  var McPermDefault = pvLoad('su.plo.slib.api.permission.PermissionDefault')
  var McSourceAudioPacket = pvLoad('su.plo.voice.proto.packets.udp.clientbound.SourceAudioPacket')
  var McActivationInfo = pvLoad('su.plo.voice.api.server.audio.capture.PlayerActivationInfo')
  // (java.util.ArrayList 는 위에서 이미 McArrayList 로 불러 두었다 — 새로 선언하지 않는다)

  var SPEAK_MS = 800          // 마지막 음성에서 이 시간 안이면 '말하는 중'
  var VOICE_KEY = 'party_voice_off_v1'
  var VOICE = {
    ready: false, error: '', fails: 0,
    server: null, activation: null, line: null,
    sources: {},    // uuid → broadcast 소스
    off: {},        // uuid → true (파티 보이스 끔)
    speakAt: {},    // uuid → 마지막 파티 음성 시각
    loaded: false
  }

  //  자바 byte[] (NativeJavaArray) → JS 숫자 배열.
  //  Rhino 포크는 NativeJavaArray 를 byte[] 매개변수에 그대로 넘기면 변환에 실패한다
  //  (Cannot convert NativeJavaArray@… to byte). JS 배열(NativeArray)은 원소마다 byte 로 바꿔 준다.
  //  원소 값은 자바 byte 와 같은 부호 있는 수(-128~127)라 그대로 넣어야 한다(& 255 로 바꾸면 범위 초과).
  function pvByteArray(data) {
    var out = []
    if (!data) return out
    var n = 0
    try { n = Number(data.length) || 0 } catch (eN) { n = 0 }
    for (var i = 0; i < n; i++) out.push(Number(data[i]))
    return out
  }

  //  자바 (byte) 캐스팅과 같은 부호 있는 8비트 — Rhino 는 128 이상 숫자를 byte 로 바꾸지 못한다
  function pvToByte(v) {
    var n = Math.floor(Number(v) || 0) & 255
    return n > 127 ? n - 256 : n
  }

  function voiceEnabled(uuid) { return !VOICE.off[String(uuid)] }

  function readVoiceOff(server) {
    if (VOICE.loaded || !server) return
    VOICE.loaded = true
    try {
      var text = nbtStr(server.persistentData, VOICE_KEY)
      if (!text) return
      var parts = text.split('\n')
      for (var i = 0; i < parts.length; i++) {
        var u = String(parts[i]).trim()
        if (u) VOICE.off[u] = true
      }
    } catch (e) { console.error(logTag + '파티 보이스 설정 읽기 실패: ' + e) }
  }

  function saveVoiceOff(server) {
    if (!server) return
    try {
      var out = []
      for (var u in VOICE.off) if (VOICE.off[u]) out.push(u)
      server.persistentData.putString(VOICE_KEY, out.join('\n'))
    } catch (e) { console.error(logTag + '파티 보이스 설정 저장 실패: ' + e) }
  }

  // 이 uuid 의 접속 중 파티 (FTB Teams)
  function partyOfUuid(uuidText) {
    try {
      var m = manager()
      if (!m) return null
      var o = m.getTeamForPlayerID(uuidObj(String(uuidText)))
      if (!o || !o.isPresent()) return null
      var t = o.get()
      if (!t) return null
      var isParty = false
      try { isParty = t.isPartyTeam() } catch (eP) { isParty = false }
      return isParty ? t : null
    } catch (e) { return null }
  }

  // PV 쪽 플레이어 (음성 채팅에 접속하지 않았으면 null)
  function pvVoicePlayer(uuidText) {
    var vs = VOICE.server
    if (!vs) return null
    var pm = null
    try { pm = vs.getPlayerManager() } catch (e) { pm = null }
    if (!pm) return null
    try {
      var o = pm.getPlayerById(uuidObj(String(uuidText)))
      if (o && o.isPresent()) return o.get()
    } catch (e2) {}
    return null
  }

  function pvUuidOf(player) {
    try {
      var inst = player.getInstance()
      if (inst) return String(inst.getUuid())
    } catch (e) {}
    try {
      var info = player.createPlayerInfo()
      if (info) return String(info.getPlayerId())
    } catch (e2) {}
    return ''
  }

  // 서버 시작 뒤 한 번 — 활성화 등록 + 리스너 연결
  function pvSetup(server) {
    if (VOICE.ready) return true
    if (!McModVoiceServer || !McActResult || !McSourceAudioPacket) return false
    var vs = null
    try { vs = McModVoiceServer.INSTANCE } catch (e) { vs = null }
    if (!vs) return false
    VOICE.server = vs

    var am = null
    try { am = vs.getActivationManager() } catch (e2) { am = null }
    if (!am) return false

    var act = null
    try {
      var found = am.getActivationByName(S.PV.ACTIVATION)
      if (found && found.isPresent()) act = found.get()
    } catch (e3) { act = null }

    if (!act) {
      try {
        // 내장 근거리 활성화와 같은 방법 — addon 자리에 서버 자신을 넣는다
        var builder = am.createBuilder(vs, S.PV.ACTIVATION, S.PV.LABEL, S.PV.ICON, S.PV.LABEL, 2)
        builder.setProximity(false)
        builder.setTransitive(false)
        builder.setStereoSupported(false)
        try { if (McPermDefault) builder.setPermissionDefault(McPermDefault.TRUE) } catch (eP) {}
        act = builder.build()
        console.info(logTag + 'Plasmo Voice 활성화 "' + S.PV.ACTIVATION + '" 등록')
      } catch (eB) {
        VOICE.error = 'activation'
        VOICE.fails++
        if (VOICE.fails <= 3) console.error(logTag + '파티 보이스 활성화를 등록하지 못했습니다: ' + eB)
        return false
      }
    }
    VOICE.activation = act

    var line = null
    try {
      var lo = vs.getSourceLineManager().getLineByName('proximity')
      if (lo && lo.isPresent()) line = lo.get()
    } catch (eL) { line = null }
    if (!line) {
      VOICE.error = 'line'
      console.error(logTag + '근거리 소스 라인을 찾지 못해 파티 보이스를 켜지 못했습니다')
      return false
    }
    VOICE.line = line

    try {
      act.onPlayerActivation({
        onActivation: function (player, packet) { return pvOnAudio(player, packet) }
      })
      act.onPlayerActivationEnd({
        onActivationEnd: function (player, packet) { return pvOnAudioEnd(player, packet) }
      })
    } catch (eR) {
      VOICE.error = 'listener'
      VOICE.fails++
      if (VOICE.fails <= 3) console.error(logTag + '파티 보이스 리스너를 연결하지 못했습니다: ' + eR)
      return false
    }

    VOICE.ready = true
    VOICE.error = ''
    console.info(logTag + '파티 보이스 준비 완료 (거리·차원 무관·파티원 전용)')
    return true
  }

  // 말하는 사람 한 명의 broadcast 소스 (없으면 만든다)
  function pvSource(uuid, player) {
    var cur = VOICE.sources[uuid]
    if (cur) return cur
    if (!VOICE.line) return null
    var holder = { v: null }
    var src = null
    try {
      VOICE.line.createBroadcastSource(false, null, { accept: function (s) { holder.v = s } })
      src = holder.v
    } catch (e) { src = null }
    if (!src) return null
    try { src.setSender(player) } catch (eS) {}
    try { src.setCameraRelative(true) } catch (eC) {}
    try { src.setName(nameOfUuid(uuid)) } catch (eN) {}
    try { src.setIconVisible(true) } catch (eI) {}
    VOICE.sources[uuid] = src
    return src
  }

  function pvDropSource(uuid) {
    var src = VOICE.sources[uuid]
    delete VOICE.sources[uuid]
    if (!src) return
    try { if (VOICE.line) VOICE.line.removeSource(src) } catch (e) {
      try { src.remove() } catch (e2) {}
    }
  }

  // 들을 사람 — 같은 파티 + 보이스 켜 둠 + 음성 채팅 접속 중 (말하는 본인 제외)
  function pvRecipients(team, speakerUuid) {
    var list = null
    try { list = McArrayList ? new McArrayList() : [] } catch (e0) { list = [] }
    if (!team) return list
    var uuids = memberUuids(team)
    for (var i = 0; i < uuids.length; i++) {
      var u = String(uuids[i])
      if (u === speakerUuid) continue
      if (!voiceEnabled(u)) continue
      var vp = pvVoicePlayer(u)
      if (!vp) continue
      var ok = true
      try { ok = vp.hasVoiceChat() } catch (eH) { ok = true }
      if (!ok) continue
      try { list.add(vp) } catch (eA) { if (list.push) list.push(vp) }
    }
    return list
  }

  function pvOnAudio(player, packet) {
    try {
      var uuid = pvUuidOf(player)
      if (!uuid) return McActResult.IGNORED
      if (!voiceEnabled(uuid)) return McActResult.IGNORED
      var team = partyOfUuid(uuid)
      if (!team) return McActResult.IGNORED
      VOICE.speakAt[uuid] = nowMs()
      var rec = pvRecipients(team, uuid)
      var empty = true
      try { empty = !rec || rec.isEmpty() } catch (eE) { empty = true }
      if (empty) return McActResult.HANDLED
      var src = pvSource(uuid, player)
      if (!src) return McActResult.IGNORED
      try { src.setPlayers(rec) } catch (eP) {}
      var pkt = new McSourceAudioPacket(packet.getSequenceNumber(), pvToByte(src.getState()),
        pvByteArray(packet.getData()), src.getId(), packet.getDistance())
      var info = null
      try { if (McActivationInfo) info = new McActivationInfo(player, packet) } catch (eI) { info = null }
      src.sendAudioPacket(pkt, info)
      return McActResult.HANDLED
    } catch (e) {
      if (VOICE.error !== 'audio') {
        VOICE.error = 'audio'
        console.error(logTag + '파티 보이스 전달 실패: ' + e)
      }
      return McActResult.IGNORED
    }
  }

  function pvOnAudioEnd(player, packet) {
    try {
      var uuid = pvUuidOf(player)
      if (!uuid) return McActResult.IGNORED
      delete VOICE.speakAt[uuid]
      var src = VOICE.sources[uuid]
      if (!src) return McActResult.HANDLED
      try { src.sendAudioEnd(packet.getSequenceNumber()) } catch (e) {}
      return McActResult.HANDLED
    } catch (e2) {
      return McActResult.IGNORED
    }
  }

  // 멤버 한 줄에 넣을 보이스 값
  function voiceFlags(server, uuid) {
    var vp = pvVoicePlayer(uuid)
    var mic = 0
    if (vp) {
      try { mic = vp.isMicrophoneMuted() ? 1 : 0 } catch (e) { mic = 0 }
    }
    var speaking = 0
    var at = VOICE.speakAt[uuid]
    if (at && (nowMs() - at) < SPEAK_MS) speaking = 1
    return { voice: voiceEnabled(uuid) ? 1 : 0, mic: mic, speaking: speaking }
  }

  // 관전 모드·투명 상태인 플레이어는 파티 화면에서도 위치·거리를 숨긴다 (2026-12-29)
  function isHiddenMember(p) {
    var hidden = false
    if (!p) return false
    try { if (typeof p.isSpectator === 'function' && p.isSpectator()) hidden = true } catch (e0) { }
    try { if (!hidden && typeof p.isInvisible === 'function' && p.isInvisible()) hidden = true } catch (e1) { }
    return hidden
  }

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
    var hidden = isHiddenMember(p)
    if (p) {
      lv = lifeLevelOf(p)
      try { hp = Math.ceil(Number(p.getHealth())) } catch (e1) {}
      try { maxHp = Math.ceil(Number(p.getMaxHealth())) } catch (e2) {}
      if (!hidden) {
        try { x = Math.floor(Number(p.getX())) } catch (e3) {}
        try { z = Math.floor(Number(p.getZ())) } catch (e4) {}
        try { dim = String(p.level().dimension().location()) } catch (e5) {}
      }
      var tex = texturesOf(p)
      if (tex) { skinv = tex.v; skinsig = tex.s }
      putNameCache(uuid, name, lv, skinv, skinsig)
    } else {
      var c = nameCache ? nameCache[uuid] : null
      if (c) { lv = c.lv || 0; skinv = c.skinv || ''; skinsig = c.skinsig || '' }
    }
    var vf = voiceFlags(server, String(uuid))
    return S.encMember({
      uuid: uuid, name: name, lv: lv, hp: hp, maxHp: maxHp, online: online,
      x: x, z: z, dim: dim, rank: rankOf(team, uuid), skinv: skinv, skinsig: skinsig,
      voice: vf.voice, mic: vf.mic, speaking: vf.speaking, hidden: hidden ? 1 : 0
    })
  }

  function buildState(p, msg, msgKind, sfxKey) {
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
      voiceOn: 1, voiceReady: 0, voiceCount: 0,
      members: '', invites: '', sent: '', online: '', allies: '',
      partyList: '', requests: '',
      msg: String(msg || ''), msgKind: String(msgKind || ''), sfx: String(sfxKey || '')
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
      data.voiceReady = (VOICE.ready && McSourceAudioPacket) ? 1 : 0
      data.voiceOn = voiceEnabled(me) ? 1 : 0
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
      data.freeJoin = freeJoinOf(team) ? 1 : 0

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
      var vCount = 0
      for (var i3 = 0; i3 < rows.length; i3++) {
        lines.push(rows[i3].line)
        var dec = S.decMember(rows[i3].line)
        if (dec && dec.voice) vCount++
      }
      data.members = lines.join('\n')
      data.count = uuids.length
      data.voiceCount = vCount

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

    // ── 서버 파티 목록 ──────────────────────────────────────────
    //  FTB Teams 의 모든 파티 팀(멤버 1명 이상)을 훑어 내 상태(member/invited/requested/none)를 붙인다.
    loadJoinReqs(server)
    var listRows = []
    try {
      var lm = manager()
      if (lm) {
        var ownId = team ? teamKey(team) : ''
        var lit = lm.getTeams().iterator()
        while (lit.hasNext()) {
          var lt = lit.next()
          var lIsParty = false
          try { lIsParty = lt.isPartyTeam() } catch (eLP) { lIsParty = false }
          if (!lIsParty) continue
          var lMembers = memberUuids(lt)
          if (!lMembers || lMembers.length < 1) continue
          var lId = ''
          try { lId = String(lt.getId()) } catch (eLI) {}
          if (!lId) continue
          var lShort = S.shortId(lId)
          var lOwner = ''
          try { lOwner = String(lt.getOwner()) } catch (eLO) {}
          var lOn = 0
          for (var lj = 0; lj < lMembers.length; lj++) {
            if (onlinePlayer(server, lMembers[lj])) lOn++
          }
          var lStatus = 'none'
          if (ownId && sameTeamId(lId, ownId)) lStatus = 'member'
          else if (myInvited[lShort]) lStatus = 'invited'
          else if (reqOf(lt, me)) lStatus = 'requested'
          listRows.push({
            short: lShort, name: S.cleanText(teamName(lt)), owner: nameOfUuid(lOwner),
            count: lMembers.length, online: lOn, color: teamColorHex(lt),
            free: freeJoinOf(lt), status: lStatus, sortName: teamName(lt)
          })
        }
      }
    } catch (eList) { console.error(logTag + '파티 목록: ' + eList) }
    listRows.sort(function (a, b) {
      if (b.count !== a.count) return b.count - a.count
      return a.sortName < b.sortName ? -1 : (a.sortName > b.sortName ? 1 : 0)
    })
    var listLines = []
    for (var lk = 0; lk < listRows.length; lk++) {
      var lr2 = listRows[lk]
      listLines.push([S.esc(lr2.short), S.esc(lr2.name), S.esc(lr2.owner), lr2.count, lr2.online,
        S.esc(lr2.color), lr2.free ? 1 : 0, S.esc(lr2.status)].join('|'))
    }
    data.partyList = listLines.join('\n')

    // ── 내 파티에 들어온 가입 신청 ──────────────────────────────
    var reqLines = []
    if (team) {
      var rmap = JR.teams[teamKey(team)]
      if (rmap) {
        var rkeys = []
        for (var rk in rmap) rkeys.push(rk)
        rkeys.sort(function (a, b) {
          var ra = rmap[a]
          var rb = rmap[b]
          return ((ra && ra.at) || 0) - ((rb && rb.at) || 0)
        })
        for (var ri = 0; ri < rkeys.length; ri++) {
          var ru = rkeys[ri]
          var rrec = rmap[ru]
          var rName = nameOfUuid(ru)
          if (rrec && rrec.name) rName = rrec.name
          var ron = onlinePlayer(server, ru)
          var rLv = ron ? lifeLevelOf(ron) : 0
          if (!ron) {
            var rcache = nameCache ? nameCache[ru] : null
            if (rcache) rLv = rcache.lv || 0
          }
          reqLines.push([S.esc(ru), S.esc(rName), rLv].join('|'))
        }
      }
    }
    data.requests = reqLines.join('\n')

    saveNameCache(server)
    return data
  }

  // ── 화면 열린 사람 관리 ───────────────────────────────────────
  var openScreens = {}
  var lastActAt = {}

  function pushState(p, msg, msgKind, force, sfxKey) {
    if (!p) return
    try {
      var data = buildState(p, msg, msgKind, sfxKey)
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

  //  Style.withColor 은 withColor(TextColor) · withColor(ChatFormatting) 오버로드가 겹쳐
  //  Rhino 가 ChatFormatting 인자를 "모호하다"며 InternalError 를 낸다(2026-12-17 20:53 서버 로그).
  //  ChatFormatting 시그니처를 명시해 고르고, 안 되면 TextColor(fmt.getColor()) 로 폴백한다.
  var STYLE_COLOR_FMT_SIG = 'withColor(net.minecraft.ChatFormatting)'
  function styleWithColor(fmt) {
    if (!McStyle) return null
    var none = McStyle.EMPTY
    if (!fmt) return none
    try { return none[STYLE_COLOR_FMT_SIG](fmt) } catch (e1) {}
    try { return none.withColor(fmt) } catch (e2) {}
    try { return none.withColor(fmt.getColor()) } catch (e3) {}
    return none
  }

  function inviteNotice(p, team, short) {
    var me = uuidOf(p)
    if (!notified[me]) notified[me] = {}
    if (notified[me][short]) return
    notified[me][short] = 1
    sendSfx(p, 'invite')   // 🔔 19번 — 초대 도착 알림음 (초대 하나당 한 번 — notified 가 중복을 막는다)
    var tname = teamName(team)
    var owner = ''
    try { owner = nameOfUuid(String(team.getOwner())) } catch (eO) {}
    try {
      if (McComponent && McStyle && McClickEvent) {
        var root = McComponent.literal('')
        var grey = McChatFormatting ? McChatFormatting.GRAY : null
        var mint = McChatFormatting ? McChatFormatting.GREEN : null
        var head = McComponent.literal('[파티] ').withStyle(styleWithColor(mint))
        root.append(head)
        root.append(McComponent.literal(owner + '님의 파티 「' + tname + '」에 초대받았습니다. '))
        var stA = styleWithColor(mint)
        try { stA = stA.withClickEvent(new McClickEvent(McClickEvent.Action.RUN_COMMAND, '/파티 수락 ' + short)) } catch (e1) {}
        root.append(McComponent.literal('[수락]').withStyle(stA))
        root.append(McComponent.literal('  '))
        var stR = styleWithColor(McChatFormatting ? McChatFormatting.RED : null)
        try { stR = stR.withClickEvent(new McClickEvent(McClickEvent.Action.RUN_COMMAND, '/파티 거절 ' + short)) } catch (e3) {}
        root.append(McComponent.literal('[거절]').withStyle(stR))
        root.append(McComponent.literal('  '))
        var stO = styleWithColor(grey)
        try { stO = stO.withClickEvent(new McClickEvent(McClickEvent.Action.RUN_COMMAND, '/파티')) } catch (e4) {}
        root.append(McComponent.literal('[파티 열기]').withStyle(stO))
        p.sendSystemMessage(root)
        return
      }
    } catch (e) { console.error(logTag + '초대 알림(컴포넌트) 실패: ' + e) }
    // 폴백 — 클릭 없이 문장만
    tell(p, '[파티] ' + owner + '님의 파티 「' + tname + '」에 초대받았습니다. /파티 를 열어 수락하세요.')
  }

  // 가입 신청 알림 — 온라인 파티원에게 알리고, 파티장·부파티장에게는 [수락]/[거절] 단추를 붙인다
  function notifyJoinRequest(server, team, requester) {
    var rname = S.cleanText(nameOf(requester))
    var tname = S.cleanText(teamName(team))
    var members = memberUuids(team)
    for (var i = 0; i < members.length; i++) {
      var u = members[i]
      var op = onlinePlayer(server, u)
      if (!op) continue
      var can = isManager(team, u)
      sendSfx(op, 'invite')   // 🔔 19번 — 가입 신청 도착 알림음
      try {
        if (McComponent && McStyle && McClickEvent) {
          var root = McComponent.literal('')
          root.append(McComponent.literal('[파티] ').withStyle(styleWithColor(McChatFormatting ? McChatFormatting.GREEN : null)))
          root.append(McComponent.literal(rname + '님이 「' + tname + '」 파티에 가입을 신청했습니다. '))
          if (can) {
            var stA = styleWithColor(McChatFormatting ? McChatFormatting.GREEN : null)
            try { stA = stA.withClickEvent(new McClickEvent(McClickEvent.Action.RUN_COMMAND, '/파티 요청수락 ' + rname)) } catch (e1) {}
            root.append(McComponent.literal('[수락]').withStyle(stA))
            root.append(McComponent.literal(' '))
            var stR = styleWithColor(McChatFormatting ? McChatFormatting.RED : null)
            try { stR = stR.withClickEvent(new McClickEvent(McClickEvent.Action.RUN_COMMAND, '/파티 요청거절 ' + rname)) } catch (e3) {}
            root.append(McComponent.literal('[거절]').withStyle(stR))
            root.append(McComponent.literal(' '))
          }
          var stO = styleWithColor(McChatFormatting ? McChatFormatting.GRAY : null)
          try { stO = stO.withClickEvent(new McClickEvent(McClickEvent.Action.RUN_COMMAND, '/파티')) } catch (e4) {}
          root.append(McComponent.literal('[파티 열기]').withStyle(stO))
          op.sendSystemMessage(root)
          continue
        }
      } catch (e) { console.error(logTag + '가입 신청 알림: ' + e) }
      tell(op, '[파티] ' + rname + '님이 「' + tname + '」 파티에 가입을 신청했습니다. /파티 를 열어 확인하세요.')
    }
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
    var validParties = {}
    try {
      var it = m.getTeams().iterator()
      while (it.hasNext()) {
        var t = it.next()
        var isParty = false
        try { isParty = t.isPartyTeam() } catch (eP) { isParty = false }
        if (!isParty) continue
        var id = ''
        try { id = String(t.getId()) } catch (eI) {}
        if (id) validParties[id] = t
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

    // 사라진 파티·이미 파티원이 된 사람의 가입 신청을 정리한다
    loadJoinReqs(server)
    var rqChanged = false
    for (var rtid in JR.teams) {
      var rteam = validParties[rtid]
      if (!rteam) { delete JR.teams[rtid]; rqChanged = true; continue }
      var rqMap = JR.teams[rtid]
      for (var rqu in rqMap) {
        var rqRank = rankOf(rteam, rqu)
        if (rqRank === 'owner' || rqRank === 'officer' || rqRank === 'member') {
          delete rqMap[rqu]
          rqChanged = true
        }
      }
      if (isEmptyObj(rqMap)) { delete JR.teams[rtid]; rqChanged = true }
    }
    if (rqChanged) saveJoinReqs(server)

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

  function fail(p, text) { pushState(p, text, 'err', false, 'decline') }
  // ok(p, text, sfxKey) — sfxKey 를 안 주면 기본 'accept' 음 (상태 sfx 칸으로 클라에 전달)
  function ok(p, text, sfxKey) { pushState(p, text, 'ok', false, sfxKey || 'accept') }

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
    loadJoinReqs(p.server)
    clearReqsOfUser(p.server, uuidOf(p), '')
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
      loadJoinReqs(p.server)
      removeReqOnTeam(p.server, team, tu2)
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
    loadJoinReqs(p.server)
    clearReqsOfUser(p.server, uuidOf(p), '')
    ok(p, '「' + teamName(team) + '」 파티에 가입했습니다.', 'accept')
  }

  function doDecline(p, msg) {
    var team = teamById(ns(msg, 'short'))
    if (!team) return fail(p, '초대를 찾지 못했습니다.')
    try {
      team.declineInvitation(p.createCommandSourceStack())
      try { delete notified[uuidOf(p)][S.shortId(String(team.getId()))] } catch (eD) {}
      ok(p, '초청을 거절했습니다.', 'decline')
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
      ok(p, nameOfUuid(tu) + ' 님을 내보냈습니다.', 'leave')
      // 🔔 19번 — 내보내진 사람에게도 알림 (채팅 한 줄 + 'leave' 톤) — 지금까지는 본인만 알았고 대상은 아무 안내가 없었다
      try {
        var kicked = onlinePlayer(p.server, tu)
        if (kicked) {
          tell(kicked, '[파티] 「' + teamName(team) + '」 파티에서 내보내졌습니다.')
          sendSfx(kicked, 'leave')
        }
      } catch (eKick) {}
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
      ok(p, '파티에서 나왔습니다.', 'leave')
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
      ok(p, '「' + name + '」 파티를 해산했습니다.', 'leave')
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

  // ── 서버 파티 목록 가입 신청 ──────────────────────────────────
  function doJoinRequest(p, msg) {
    loadJoinReqs(p.server)
    if (partyOf(p)) return fail(p, '이미 파티에 속해 있습니다.')
    var short = ns(msg, 'short').toLowerCase()
    var team = teamById(short)
    if (!team) return fail(p, '그 파티를 찾지 못했습니다.')
    var isParty = false
    try { isParty = team.isPartyTeam() } catch (eIP) { isParty = false }
    if (!isParty) return fail(p, '그 파티를 찾지 못했습니다.')
    var members = memberUuids(team)
    if (!members || members.length < 1) return fail(p, '그 파티를 찾지 못했습니다.')
    var me = uuidOf(p)
    var tname = teamName(team)
    if (isPartyFull(team)) return fail(p, '파티가 가득 찼습니다.')
    // 이미 초대받은 파티면 곧바로 가입
    if (rankOf(team, me) === 'invited') {
      try { team.join(p) } catch (eJi) {
        console.error(logTag + '초대 수락: ' + eJi)
        return fail(p, '가입하지 못했습니다 — ' + msgOf(eJi))
      }
      try { delete notified[me][S.shortId(String(team.getId()))] } catch (eJn) {}
      clearReqsOfUser(p.server, me, '')
      return ok(p, '「' + tname + '」 파티에 가입했습니다.', 'accept')
    }
    // 공개 파티 — 바로 가입 (FTB Teams team.join 은 초대 없이도 가입시킨다)
    if (freeJoinOf(team)) {
      try { team.join(p) } catch (eJf) {
        console.error(logTag + '공개 파티 가입: ' + eJf)
        return fail(p, '가입하지 못했습니다 — ' + msgOf(eJf))
      }
      clearReqsOfUser(p.server, me, '')
      return ok(p, '「' + tname + '」 파티에 가입했습니다.', 'accept')
    }
    var tid = teamKey(team)
    if (!JR.teams[tid]) JR.teams[tid] = {}
    if (JR.teams[tid][me]) return ok(p, '이미 가입을 신청했습니다. 파티장의 수락을 기다리는 중입니다.')
    JR.teams[tid][me] = { name: nameOf(p), at: nowMs() }
    saveJoinReqs(p.server)
    notifyJoinRequest(p.server, team, p)
    ok(p, '「' + tname + '」 파티에 가입을 신청했습니다. 파티장이 수락하면 가입됩니다.')
  }

  // 가입 신청 하나 찾기 — uuid 로 먼저, 없으면 이름(닉네임)으로
  function findRequestTarget(team, msg) {
    var tid = teamKey(team)
    var map = JR.teams[tid] || {}
    var tu = ns(msg, 'uuid')
    var byName = ns(msg, 'name')
    if (!tu && byName) {
      for (var u in map) {
        var nm = (map[u] && map[u].name) ? map[u].name : nameOfUuid(u)
        if (String(nm).toLowerCase() === byName.toLowerCase()) { tu = u; break }
      }
    }
    if (!tu || !map[tu]) return null
    return { uuid: tu, rec: map[tu], name: (map[tu].name || nameOfUuid(tu)) }
  }

  function doReqAccept(p, msg) {
    loadJoinReqs(p.server)
    var team = partyOf(p)
    if (!team) return fail(p, '파티에 속해 있지 않습니다.')
    if (!isManager(team, uuidOf(p))) return fail(p, '파티장·부파티장만 가입 신청을 처리할 수 있습니다.')
    var tgt = findRequestTarget(team, msg)
    if (!tgt) return fail(p, '가입 신청을 찾지 못했습니다.')
    var tu = tgt.uuid
    var rname = S.cleanText(tgt.name)
    var rk = rankOf(team, tu)
    if (rk === 'owner' || rk === 'officer' || rk === 'member') {
      removeReqOnTeam(p.server, team, tu)
      return fail(p, rname + ' 님은 이미 파티원입니다.')
    }
    if (isPartyFull(team)) return fail(p, '파티가 가득 찼습니다.')
    var target = onlinePlayer(p.server, tu)
    if (!target) return fail(p, rname + ' 님이 접속 중이 아닙니다. 접속하면 다시 수락해 주세요.')
    if (partyOf(target)) {
      removeReqOnTeam(p.server, team, tu)
      return fail(p, rname + ' 님은 이미 다른 파티에 속해 있습니다.')
    }
    try {
      if (rk !== 'invited') team.invite(p, profilesOf([target]))
      team.join(target)
    } catch (e) {
      console.error(logTag + '가입 신청 수락: ' + e)
      return fail(p, '가입을 수락하지 못했습니다 — ' + msgOf(e))
    }
    clearReqsOfUser(p.server, tu, '')
    try { delete notified[tu][S.shortId(String(team.getId()))] } catch (eN) {}
    var tname = teamName(team)
    ok(p, rname + ' 님의 가입을 수락했습니다.', 'accept')
    try { tell(target, '[파티] 「' + tname + '」 파티 가입이 수락되었습니다.') } catch (eT) {}
    try { pushState(target, '「' + tname + '」 파티 가입이 수락되었습니다.', 'ok', false, 'accept') } catch (eP) {}
  }

  function doReqDecline(p, msg) {
    loadJoinReqs(p.server)
    var team = partyOf(p)
    if (!team) return fail(p, '파티에 속해 있지 않습니다.')
    if (!isManager(team, uuidOf(p))) return fail(p, '파티장·부파티장만 가입 신청을 처리할 수 있습니다.')
    var tgt = findRequestTarget(team, msg)
    if (!tgt) return fail(p, '가입 신청을 찾지 못했습니다.')
    var tu = tgt.uuid
    var rname = S.cleanText(tgt.name)
    removeReqOnTeam(p.server, team, tu)
    var tname = teamName(team)
    ok(p, rname + ' 님의 가입 신청을 거절했습니다.', 'decline')
    var target = onlinePlayer(p.server, tu)
    if (target) {
      try { tell(target, '[파티] 「' + tname + '」 파티 가입 신청이 거절되었습니다.') } catch (eT) {}
      try { pushState(target, '「' + tname + '」 파티 가입 신청이 거절되었습니다.', '', false, 'decline') } catch (eP) {}
    }
  }

  // 공개 파티 — 누구나 바로 가입 (FTB Teams FREE_TO_JOIN)
  function doFreeJoin(p, msg) {
    var team = partyOf(p)
    if (!team) return fail(p, '파티에 속해 있지 않습니다.')
    if (!isManager(team, uuidOf(p))) return fail(p, '파티장·부파티장만 바꿀 수 있습니다.')
    var on = nn(msg, 'on', 0) === 1
    try {
      team.setProperty(McTeamProperties.FREE_TO_JOIN, on)
      try { team.syncOnePropertyToAll(p.server, McTeamProperties.FREE_TO_JOIN, on) } catch (e1) {}
      ok(p, on ? '공개 파티로 바꿨습니다 — 누구나 바로 가입할 수 있습니다.' : '공개 파티를 껐습니다 — 가입 신청을 받아 수락합니다.')
    } catch (e) {
      console.error(logTag + '공개 파티 설정: ' + e)
      fail(p, '바꾸지 못했습니다 — ' + msgOf(e))
    }
  }

  // 파티 보이스 켜기/끄기 — 내 설정만 바꾼다 (파티 전체 설정 아님)
  //   켜고 끼는 '내 설정'이라 Plasmo Voice 준비 여부와 상관없이 저장해 둔다.
  //   (화면의 토글은 voiceReady=0 이면 눌리지 않는다)
  function doVoice(p, msg) {
    var team = partyOf(p)
    if (!team) return fail(p, '파티에 가입해야 파티 보이스를 쓸 수 있습니다.')
    var me = uuidOf(p)
    var want = null
    try {
      var v = ns(msg, 'on')
      if (v === '1' || v === '0') want = (v === '1')
    } catch (e) { want = null }
    var next = (want === null) ? !voiceEnabled(me) : want
    if (next) delete VOICE.off[me]
    else VOICE.off[me] = true
    if (!next) delete VOICE.speakAt[me]
    saveVoiceOff(p.server)
    // 🔔 19번 — 파티 보이스 켜기/끄기 = 파티 보이스 입장/퇴장 → 본인은 상태 sfx, 다른 온라인 파티원은 패킷
    var vKey = next ? 'voice_join' : 'voice_leave'
    try {
      var vMembers = memberUuids(team)
      for (var vi = 0; vi < vMembers.length; vi++) {
        if (String(vMembers[vi]) === me) continue
        sendSfx(onlinePlayer(p.server, String(vMembers[vi])), vKey)
      }
    } catch (eV) {}
    return pushState(p, next ? '파티 보이스를 켰습니다 — 파티원에게 거리와 상관없이 들립니다.'
      : '파티 보이스를 껏습니다 — 근거리 음성은 그대로입니다.', 'ok', true, vKey)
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
    if (act === ACT.JOIN_REQUEST) return doJoinRequest(p, msg)
    if (act === ACT.REQ_ACCEPT) return doReqAccept(p, msg)
    if (act === ACT.REQ_DECLINE) return doReqDecline(p, msg)
    if (act === ACT.FREE_JOIN) return doFreeJoin(p, msg)
    if (act === ACT.VOICE) return doVoice(p, msg)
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
    readVoiceOff(server)
    tickCount++
    // Plasmo Voice 가 올라오기를 기다렸다가 한 번만 등록한다
    if (!VOICE.ready && tickCount % 40 === 1) {
      try { pvSetup(server) } catch (ePV) { console.error(logTag + '파티 보이스 초기화: ' + ePV) }
    }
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
      delete VOICE.speakAt[u]
      pvDropSource(u)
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
      root = root.then(Commands.literal('요청수락').then(Commands.argument('닉네임', argWord).executes(ctx => {
        var p = ctx.source.player
        if (!p) return 0
        try { doReqAccept(p, { name: StringArgumentType.getString(ctx, '닉네임') }) } catch (e) { console.error(logTag + e) }
        return 1
      })))
      root = root.then(Commands.literal('요청거절').then(Commands.argument('닉네임', argWord).executes(ctx => {
        var p = ctx.source.player
        if (!p) return 0
        try { doReqDecline(p, { name: StringArgumentType.getString(ctx, '닉네임') }) } catch (e) { console.error(logTag + e) }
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
