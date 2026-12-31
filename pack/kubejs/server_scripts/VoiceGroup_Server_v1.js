// kubejs/server_scripts/VoiceGroup_Server_v1.js
// 필요: kubejs/startup_scripts/VoiceGroup_Shared_v1.js (없으면 조용히 아무것도 하지 않습니다)
//
// ` 키 그룹 보이스 화면의 서버 쪽 — Plasmo Voice 의 pv-addon-groups(2.0.0-beta.2) 를 실제로 쓴다.
//   확인한 바이트코드 (javap — pv-addon-groups-2.0.0-beta.2+1.21.1-neoforge.jar)
//     · su.plo.voice.groups.api.GroupsApiProvider.INSTANCE.getInstance() / require() → GroupsApi
//     · GroupsApi.getGroups() · getGroup(UUID) · getPlayerGroup(UUID) · getPlayerInvites(UUID)
//     · GroupsApi.createGroup() → GroupCreateBuilder.owner(VoicePlayer).name(String).password(String)
//       .permissions(Set).persistent(boolean).create() → CreateResult$Success(getGroup) / NameLengthInvalid
//     · GroupsApi.join(VoicePlayer, Group, String password) → JoinResult$Success / AlreadyInGroup /
//       Banned / NoPermission / PasswordRequired / WrongPassword
//     · GroupsApi.leave(UUID) → LeaveResult$Success / NotInGroup
//     · GroupsApi.deleteGroup(Group) → DeleteResult$Success
//     · GroupsApi.declineInvite(GroupInvite) → DeclineInviteResult
//     · Group.getId/getName/getPassword/getPersistent/getOwner/getPlayers/getPlayerCount/
//       getOnlinePlayers/getInvites/isDeleted
//     · Group.invite(inviter, target) → InviteResult$Success / AlreadyInGroup / Banned / Self
//     · Group.cancelInvite(UUID) · Group.kick(UUID) · Group.transferOwnership(UUID)
//     · Group.setName(String) · Group.setPassword(String) · Group.setPersistent(boolean)
//     · GroupInvite.getId/getGroupId/getInviter/getTarget (McGameProfile: getId/getName)
//     · su.plo.voice.server.ModVoiceServer.INSTANCE.getPlayerManager().getPlayerById(UUID) → VoicePlayer
//     · VoicePlayer.hasVoiceChat() / isMicrophoneMuted() / getInstance()
//   애드온은 서버 GroupsApi 로 바꾼 그룹 상태를 GroupsStateListener 로 클라이언트에 밀어 주고
//   그룹 음성 라우팅(전용 소스 라인 · groups 활성화)도 스스로 한다 — 그래서 여기서는 API 만 부르면
//   실제 Plasmo Voice 그룹 보이스(거리·차원 무관, 그룹원 전용)가 그대로 동작한다.
//
// 이 스크립트가 더하는 것 (애드온에 없는 것)
//   · 공개 / 비공개(가입 신청 후 수락) 구분 — 그룹별 metadata(vg_group_meta_v1)
//   · 가입 신청 큐(vg_join_requests_v1) · 그룹원 수락/거절 · 채팅 [수락]/[거절] 단추
//   · 한국어 초대 알림 · /그룹 명령어 · 그룹 보이스 화면 상태(vg:state) 푸시
//
// 화면 상태는 'vg:state' 한 채널로 보낸다. 화면을 연 사람에게만 1초마다 밀어 준다.
(() => {
  var S = global.VoiceGroupShared
  if (!S) {
    console.error('[VoiceGroup] kubejs/startup_scripts/VoiceGroup_Shared_v1.js 가 없습니다. 파일을 넣고 게임을 "재시작"하세요.')
    return
  }
  var ACT = S.ACT
  var logTag = '[VoiceGroup] '

  var CONFIG = {
    PUSH_TICKS: 20,          // 화면을 연 사람에게 상태를 다시 보내는 주기
    SWEEP_TICKS: 20,         // 초대 알림·이름 캐시·신청 정리 주기
    ACTION_COOLDOWN_MS: 150, // 같은 사람이 연타해도 한 번만
    NAME_CACHE_KEY: 'vg_names_v1',
    NAME_CACHE_MAX: 400,
    OPEN_TIMEOUT_MS: 60000   // 이 시간 동안 신호가 없으면 화면 닫힌 것으로 본다
  }

  // ── 자바 클래스 ────────────────────────────────────────────────
  function load(name) {
    try { return Java.loadClass(name) } catch (e) { return null }
  }
  function pvLoad(name) {
    try { return Java.loadClass(name) } catch (e) { return null }
  }
  var McArrayList = load('java.util.ArrayList')
  var McHashSet = load('java.util.HashSet')
  var McUUID = load('java.util.UUID')
  var McGameProfile = load('com.mojang.authlib.GameProfile')
  var McComponent = load('net.minecraft.network.chat.Component')
  var McStyle = load('net.minecraft.network.chat.Style')
  var McClickEvent = load('net.minecraft.network.chat.ClickEvent')
  var McChatFormatting = load('net.minecraft.ChatFormatting')

  // Plasmo Voice 서버 + pv-addon-groups
  var McModVoiceServer = pvLoad('su.plo.voice.server.ModVoiceServer')
  var McGroupsApiProvider = pvLoad('su.plo.voice.groups.api.GroupsApiProvider')

  function safe(label, fn) {
    try { return fn() } catch (e) {
      console.error(logTag + label + ': ' + e)
      return undefined
    }
  }

  function nowMs() { return Date.now() }

  function uuidOf(p) {
    try { return String(p.uuid) } catch (e) {}
    try { return String(p.getUUID()) } catch (e2) {}
    return ''
  }

  function nameOf(p) {
    try { return String(p.username) } catch (e) {}
    try { return String(p.gameProfile.getName()) } catch (e2) {}
    return '?'
  }

  function uuidObj(text) {
    var s = String(text || '')
    try { return McUUID.fromString(s) } catch (e) {}
    try { return McUUID.fromString('00000000-0000-0000-0000-000000000000') } catch (e2) {}
    return null
  }

  function tell(p, text) {
    try { p.tell(Text.of(String(text))) } catch (e) {
      try { p.sendSystemMessage(McComponent.literal(String(text))) } catch (e2) {}
    }
  }

  // ── 🔔 19번 파티 알림음(디스코드풍) 통일 — 그룹 보이스 ─────────────
  //   클라(VoiceGroup_Client_v1)로 알림음 키를 보낸다 — 채널 'vg:sfx' { key }
  //     invite · accept · decline · leave · voice_join · voice_leave
  //   클라는 kubejs:party.<key> (파티와 같은 6종 음원) 를 「알림 / 시스템」(notify) 볼륨 배율로 재생하고
  //   같은 키는 쿨다운으로 한 번만 울린다.
  function sendSfx(p, key) {
    if (!p || !key) return false
    try { p.sendData('vg:sfx', { key: String(key) }); return true } catch (e) { return false }
  }

  // 같은 그룹의 다른 접속자에게 알림음 (보이스 입장/퇴장 — 본인 제외)
  //   exceptUuid2 — 한 사람을 더 빼고 싶을 때 (예: 수락·추방한 본인은 상태 sfx 로 따로 울리므로 패킷 제외 → 이중 재생 0)
  function sendGroupSfx(server, group, exceptUuid, key, exceptUuid2) {
    if (!group || !key) return 0
    var sent = 0
    try {
      var list = listOf(group.getPlayers())
      for (var i = 0; i < list.length; i++) {
        var u = profileUuid(list[i])
        if (!u || String(u) === String(exceptUuid)) continue
        if (exceptUuid2 && String(u) === String(exceptUuid2)) continue
        var op = onlinePlayer(server, u)
        if (!op) continue
        if (sendSfx(op, key)) sent++
      }
    } catch (e) {}
    return sent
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

  function isEmptyObj(o) {
    for (var k in o) { if (Object.prototype.hasOwnProperty.call(o, k)) return false }
    return true
  }

  function normId(text) {
    return String(text === undefined || text === null ? '' : text).replace(/-/g, '').toLowerCase()
  }

  // ── Plasmo Voice 그룹 API ─────────────────────────────────────
  var VG = {
    api: null,          // GroupsApi (한 번 찾으면 들고 있는다)
    tried: 0,
    off: {},            // uuid → true (그룹 보이스 끔)
    loaded: false,      // voice off 불러옴
    actInit: null,      // uuid → true (groups 활성화 입력 모드 자동 설정 완료)
    actLoaded: false,
    errLogged: false
  }

  function groupsApi() {
    if (VG.api) return VG.api
    if (!McGroupsApiProvider) return null
    try {
      var prov = McGroupsApiProvider.INSTANCE
      if (!prov) return null
      var a = null
      try { a = prov.getInstance() } catch (e0) { a = null }
      if (!a) {
        try { a = prov.require() } catch (e1) { a = null }
      }
      if (a) VG.api = a
      return a
    } catch (e) { return null }
  }

  // PV 쪽 플레이어 (접속 중인 마인크래프트 플레이어면 음성 채팅 연결 전에도 VoicePlayer 가 있다)
  function pvServer() {
    if (!McModVoiceServer) return null
    try { return McModVoiceServer.INSTANCE } catch (e) { return null }
  }

  function pvPlayer(uuidText) {
    var vs = pvServer()
    if (!vs) return null
    var pm = null
    try { pm = vs.getPlayerManager() } catch (e) { pm = null }
    if (!pm) return null
    try {
      var o = pm.getPlayerById(uuidObj(uuidText))
      if (o && o.isPresent && o.isPresent()) return o.get()
    } catch (e2) {}
    return null
  }

  function listOf(col) {
    var out = []
    if (!col) return out
    try {
      var it = col.iterator()
      while (it.hasNext()) out.push(it.next())
    } catch (e) {}
    return out
  }

  // 결과 객체(Kotlin sealed class) 이름 — Success / AlreadyInGroup / NameLengthInvalid ...
  function resKind(r) {
    if (!r) return ''
    try {
      var c = r.getClass()
      var sn = ''
      try { sn = String(c.getSimpleName()) } catch (e1) { sn = '' }
      if (!sn) sn = String(c.getName())
      return sn
    } catch (e) {
      return String(r)
    }
  }

  function gidOf(g) {
    try { return String(g.getId()) } catch (e) { return '' }
  }
  function gshort(g) { return S.shortId(gidOf(g)) }
  function gnorm(g) { return normId(gidOf(g)) }
  function groupName(g) {
    try { return S.cleanText(String(g.getName() || '')) } catch (e) { return '그룹' }
  }
  function groupOwnerProfile(g) {
    try { return g.getOwner() } catch (e) { return null }
  }
  function groupOwnerId(g) {
    var ow = groupOwnerProfile(g)
    if (!ow) return ''
    try { return String(ow.getId()) } catch (e) { return '' }
  }
  function groupOwnerName(g) {
    var ow = groupOwnerProfile(g)
    if (!ow) return ''
    try { return String(ow.getName()) } catch (e) { return '' }
  }
  function profileUuid(pr) {
    if (!pr) return ''
    try { return String(pr.getId()) } catch (e) { return '' }
  }
  function profileName(pr) {
    if (!pr) return ''
    try { return String(pr.getName()) } catch (e) { return '' }
  }

  function myGroup(p) {
    var api = groupsApi()
    if (!api) return null
    try { return api.getPlayerGroup(uuidObj(uuidOf(p))) || null } catch (e) { return null }
  }

  function groupOfUuid(api, uuidText) {
    if (!api) return null
    try { return api.getPlayerGroup(uuidObj(uuidText)) || null } catch (e) { return null }
  }

  function groupByShort(shortText) {
    var api = groupsApi()
    if (!api) return null
    var want = normId(shortText)
    if (!want) return null
    var list = []
    try { list = listOf(api.getGroups()) } catch (e) { return null }
    for (var i = 0; i < list.length; i++) {
      var g = list[i]
      if (!g) continue
      var id = normId(gidOf(g))
      if (!id) continue
      if (id === want || id.indexOf(want) === 0) return g
    }
    return null
  }

  function isMember(group, uuidText) {
    if (!group) return false
    var u = String(uuidText || '')
    try {
      var list = listOf(group.getPlayers())
      for (var i = 0; i < list.length; i++) {
        if (profileUuid(list[i]) === u) return true
      }
    } catch (e) {}
    return false
  }

  function isOwner(group, uuidText) {
    return !!group && String(uuidText || '') !== '' && groupOwnerId(group) === String(uuidText)
  }

  // ── 공개/비공개 metadata · 가입 신청 큐 · 보이스 끔 · 입력모드 기록 ──
  var META_KEY = 'vg_group_meta_v1'
  var META = { loaded: false, map: {} }        // normGid → { private: 1 }

  function loadMeta(server) {
    if (META.loaded || !server) return
    META.loaded = true
    try {
      var text = nbtStr(server.persistentData, META_KEY)
      if (!text) return
      var lines = text.split('\n')
      for (var i = 0; i < lines.length; i++) {
        if (!lines[i]) continue
        var a = String(lines[i]).split('|')
        if (a.length < 2) continue
        if (String(a[1]) === '1') META.map[String(a[0])] = { private: 1 }
      }
    } catch (e) { console.error(logTag + '그룹 설정 읽기 실패: ' + e) }
  }

  function saveMeta(server) {
    if (!server) return
    try {
      var out = []
      for (var id in META.map) out.push(id + '|' + (META.map[id].private ? 1 : 0))
      server.persistentData.putString(META_KEY, out.join('\n'))
    } catch (e) { console.error(logTag + '그룹 설정 저장 실패: ' + e) }
  }

  function isPrivateGroup(server, g) {
    loadMeta(server)
    var m = META.map[gnorm(g)]
    return !!(m && m.private)
  }

  function setPrivateGroup(server, g, on) {
    loadMeta(server)
    var id = gnorm(g)
    if (!id) return
    if (on) META.map[id] = { private: 1 }
    else delete META.map[id]
    saveMeta(server)
  }

  // 가입 신청 — team(normGid) → { uuid: { name, at } }
  var REQ_KEY = 'vg_join_requests_v1'
  var JR = { loaded: false, teams: {} }

  function loadReqs(server) {
    if (JR.loaded || !server) return
    JR.loaded = true
    try {
      var text = nbtStr(server.persistentData, REQ_KEY)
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

  function saveReqs(server) {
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
      server.persistentData.putString(REQ_KEY, out.join('\n'))
    } catch (e) { console.error(logTag + '가입 신청 저장 실패: ' + e) }
  }

  function reqOf(group, uuid) {
    var map = JR.teams[gnorm(group)]
    return (map && uuid) ? map[String(uuid)] || null : null
  }

  function removeReqOnGroup(server, group, uuid) {
    if (!group || !uuid) return false
    var tid = gnorm(group)
    var map = JR.teams[tid]
    if (!map || !map[String(uuid)]) return false
    delete map[String(uuid)]
    if (isEmptyObj(map)) delete JR.teams[tid]
    saveReqs(server)
    return true
  }

  // 이 사람이 여러 그룹에 넣어 둔 신청을 지운다 (그룹에 들어갔을 때)
  function clearReqsOfUser(server, uuid, exceptTid) {
    var changed = false
    for (var tid in JR.teams) {
      if (exceptTid && tid === exceptTid) continue
      var map = JR.teams[tid]
      if (map && map[String(uuid)]) {
        delete map[String(uuid)]
        changed = true
      }
      if (map && isEmptyObj(map)) { delete JR.teams[tid]; changed = true }
    }
    if (changed) saveReqs(server)
  }

  // 내 그룹 보이스 송신 끔 — 내 설정만 (파티 보이스와 별개)
  var VOICE_KEY = 'vg_voice_off_v1'

  function readVoiceOff(server) {
    if (VG.loaded || !server) return
    VG.loaded = true
    try {
      var text = nbtStr(server.persistentData, VOICE_KEY)
      if (!text) return
      var parts = text.split('\n')
      for (var i = 0; i < parts.length; i++) {
        var u = String(parts[i]).trim()
        if (u) VG.off[u] = true
      }
    } catch (e) { console.error(logTag + '그룹 보이스 설정 읽기 실패: ' + e) }
  }

  function saveVoiceOff(server) {
    if (!server) return
    try {
      var out = []
      for (var u in VG.off) if (VG.off[u]) out.push(u)
      server.persistentData.putString(VOICE_KEY, out.join('\n'))
    } catch (e) { console.error(logTag + '그룹 보이스 설정 저장 실패: ' + e) }
  }

  function voiceEnabled(uuid) { return !VG.off[String(uuid)] }

  // groups 활성화 입력 모드 1회 자동 설정 완료 기록 — 유저가 고른 값을 덮어쓰지 않기 위해
  var ACT_KEY = 'vg_act_init_v1'

  function readActInit(server) {
    if (VG.actLoaded || !server) return
    VG.actLoaded = true
    if (!VG.actInit) VG.actInit = {}
    try {
      var text = nbtStr(server.persistentData, ACT_KEY)
      if (!text) return
      var parts = text.split('\n')
      for (var i = 0; i < parts.length; i++) {
        var u = String(parts[i]).trim()
        if (u) VG.actInit[u] = true
      }
    } catch (e) {}
  }

  function actInited(server, uuid) {
    readActInit(server)
    return !!(VG.actInit && VG.actInit[String(uuid)])
  }

  function markActInit(server, uuid) {
    readActInit(server)
    if (!VG.actInit) VG.actInit = {}
    if (VG.actInit[String(uuid)]) return
    VG.actInit[String(uuid)] = true
    try {
      var out = []
      for (var u in VG.actInit) if (VG.actInit[u]) out.push(u)
      server.persistentData.putString(ACT_KEY, out.join('\n'))
    } catch (e) {}
  }

  // ── 이름·스킨 캐시 (오프라인 그룹원 표시용) ─────────────────────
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

  // 접속 중 GameProfile 의 textures 값/서명 (파티 서버와 같은 방법)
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

  var serverRef = null

  // ── 상태 만들기 ───────────────────────────────────────────────
  function memberLine(server, prof, ownerId) {
    var uuid = profileUuid(prof)
    var name = profileName(prof)
    var p = onlinePlayer(server, uuid)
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
      if (!name) name = nameOf(p)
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
      if (c) {
        if (!name) name = c.name || ''
        lv = c.lv || 0
        skinv = c.skinv || ''
        skinsig = c.skinsig || ''
      }
    }
    var vc = 0
    var mic = 0
    var vp = pvPlayer(uuid)
    if (vp) {
      try { vc = vp.hasVoiceChat() ? 1 : 0 } catch (e6) { vc = 0 }
      try { mic = vp.isMicrophoneMuted() ? 1 : 0 } catch (e7) { mic = 0 }
    }
    if (!name) name = uuid.replace(/-/g, '').substring(0, 8)
    return S.encMember({
      uuid: uuid, name: name, lv: lv, hp: hp, maxHp: maxHp, online: online,
      voiceConn: vc, mic: mic, owner: uuid === ownerId, x: x, z: z, dim: dim,
      skinv: skinv, skinsig: skinsig
    })
  }

  // 이 사람에게 온 그룹 초대 (pv-addon-groups GroupInvite 컬렉션)
  function myInvites(api, uuidText) {
    if (!api) return []
    try { return listOf(api.getPlayerInvites(uuidObj(uuidText))) } catch (e) { return [] }
  }

  function inviteShort(inv) {
    try { return S.shortId(String(inv.getId())) } catch (e) { return '' }
  }

  function inviteGroupShort(inv) {
    try { return S.shortId(String(inv.getGroupId())) } catch (e) { return '' }
  }

  function findInvite(api, uuidText, key) {
    var invs = myInvites(api, uuidText)
    var k = normId(key)
    for (var i = 0; i < invs.length; i++) {
      var sh = inviteShort(invs[i])
      var gs = inviteGroupShort(invs[i])
      if (!k) return invs[i]
      if (sh && sh.indexOf(k) === 0) return invs[i]
      if (gs && gs.indexOf(k) === 0) return invs[i]
    }
    return null
  }

  function findInviteOfGroup(api, uuidText, groupShort) {
    var invs = myInvites(api, uuidText)
    var k = normId(groupShort)
    for (var i = 0; i < invs.length; i++) {
      var gs = inviteGroupShort(invs[i])
      if (gs && (gs === k || gs.indexOf(k) === 0)) return invs[i]
    }
    return null
  }

  function buildState(p, msg, msgKind, sfxKey) {
    var server = p.server
    serverRef = server
    var cache = readNameCache(server)
    readVoiceOff(server)
    var api = groupsApi()
    var me = uuidOf(p)
    var vpMe = pvPlayer(me)
    var mic = 0
    var voiceConn = 0
    if (vpMe) {
      try { voiceConn = vpMe.hasVoiceChat() ? 1 : 0 } catch (e1) { voiceConn = 0 }
      try { mic = vpMe.isMicrophoneMuted() ? 1 : 0 } catch (e2) { mic = 0 }
    }
    var group = api ? myGroup(p) : null
    var data = {
      act: 'state', tick: nowMs(), me: me,
      addonReady: api ? 1 : 0, pvVoiceReady: vpMe ? 1 : 0,
      hasGroup: group ? 1 : 0,
      gId: '', gName: '', gOwner: '', gOwnerName: '', gPrivate: 0,
      gCount: 0, gOnline: 0, gVoice: 0, gIsOwner: 0,
      members: '', invites: '', sent: '', groupList: '', requests: '', online: '',
      voiceOn: voiceEnabled(me) ? 1 : 0, mic: mic, voiceConn: voiceConn,
      actInit: actInited(server, me) ? 1 : 0,
      msg: String(msg || ''), msgKind: String(msgKind || ''), sfx: String(sfxKey || '')
    }

    // 받은 초대 — 그룹이 없을 때도 항상 계산한다
    var invitedShorts = {}
    var invLines = []
    if (api) {
      var invs = myInvites(api, me)
      var invRows = []
      for (var i = 0; i < invs.length; i++) {
        var inv = invs[i]
        var g = null
        try { g = api.getGroup(inv.getGroupId()) } catch (eG) { g = null }
        if (!g) continue
        var sh = inviteShort(inv)
        var gs = gshort(g)
        invitedShorts[gs] = true
        var inviterName = ''
        try { inviterName = profileName(inv.getInviter()) } catch (eI) { inviterName = '' }
        if (!inviterName) inviterName = groupOwnerName(g)
        var cnt = 0
        try { cnt = Number(g.getPlayerCount()) || 0 } catch (eC) {}
        var onl = 0
        try { onl = Number(g.getOnlinePlayerCount()) || 0 } catch (eO) {}
        invRows.push({
          id: sh, short: gs, name: groupName(g), inviter: inviterName,
          count: cnt, online: onl, priv: isPrivateGroup(server, g), sort: groupName(g)
        })
      }
      invRows.sort(function (a, b) { return a.sort < b.sort ? -1 : (a.sort > b.sort ? 1 : 0) })
      for (var ii = 0; ii < invRows.length; ii++) {
        var r0 = invRows[ii]
        invLines.push([S.esc(r0.id), S.esc(r0.short), S.esc(r0.name), S.esc(r0.inviter),
          r0.count, r0.online, r0.priv ? 1 : 0].join('|'))
      }
    }
    data.invites = invLines.join('\n')

    if (group) {
      data.gId = gshort(group)
      data.gName = groupName(group)
      data.gOwner = groupOwnerId(group)
      data.gOwnerName = nameOfUuid(data.gOwner)
      data.gPrivate = isPrivateGroup(server, group) ? 1 : 0
      data.gIsOwner = (data.gOwner === me) ? 1 : 0
      var ownerId = data.gOwner

      var players = []
      try { players = listOf(group.getPlayers()) } catch (eP) { players = [] }
      var rows = []
      var onCount = 0
      var vCount = 0
      for (var m = 0; m < players.length; m++) {
        var line = memberLine(server, players[m], ownerId)
        var dec = S.decMember(line)
        if (dec) {
          if (dec.online) onCount++
          if (dec.voiceConn) vCount++
        }
        rows.push({ owner: profileUuid(players[m]) === ownerId, name: profileName(players[m]) || nameOfUuid(profileUuid(players[m])), line: line })
      }
      rows.sort(function (a, b) {
        if (a.owner !== b.owner) return a.owner ? -1 : 1
        return a.name < b.name ? -1 : (a.name > b.name ? 1 : 0)
      })
      var memLines = []
      for (var r = 0; r < rows.length; r++) memLines.push(rows[r].line)
      data.members = memLines.join('\n')
      data.gCount = players.length
      data.gOnline = onCount
      data.gVoice = vCount

      // 보낸 초대 — group.getInvites() 의 target
      var sent = []
      try { sent = listOf(group.getInvites()) } catch (eS) { sent = [] }
      var sentLines = []
      for (var si = 0; si < sent.length; si++) {
        var tgt = null
        try { tgt = sent[si].getTarget() } catch (eT) { tgt = null }
        if (!tgt) continue
        sentLines.push(S.esc(profileUuid(tgt)) + '|' + S.esc(profileName(tgt)))
      }
      data.sent = sentLines.join('\n')

      // 내 그룹에 들어온 가입 신청
      loadReqs(server)
      var rmap = JR.teams[gnorm(group)]
      var reqLines = []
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
      data.requests = reqLines.join('\n')
    }

    // 그룹 목록 — 서버의 모든 그룹 (내 상태 member / invited / requested / none)
    loadReqs(server)
    var listRows = []
    if (api) {
      var all = []
      try { all = listOf(api.getGroups()) } catch (eL) { all = [] }
      var myId = group ? gnorm(group) : ''
      for (var li = 0; li < all.length; li++) {
        var lt = all[li]
        if (!lt) continue
        var deleted = false
        try { deleted = !!lt.isDeleted() } catch (eDel) {}
        if (deleted) continue
        var lid = gnorm(lt)
        if (!lid) continue
        var lshort = gshort(lt)
        var lmem = []
        try { lmem = listOf(lt.getPlayers()) } catch (eLm) { lmem = [] }
        if (!lmem.length) continue
        var lonline = 0
        for (var lj = 0; lj < lmem.length; lj++) {
          if (onlinePlayer(server, profileUuid(lmem[lj]))) lonline++
        }
        var lstatus = 'none'
        if (myId && lid === myId) lstatus = 'member'
        else if (invitedShorts[lshort]) lstatus = 'invited'
        else if (reqOf(lt, me)) lstatus = 'requested'
        var lrow = {
          short: lshort, name: groupName(lt), owner: nameOfUuid(groupOwnerId(lt)), ownerUuid: groupOwnerId(lt),
          count: lmem.length, online: lonline, priv: isPrivateGroup(server, lt), status: lstatus,
          sortMember: lstatus === 'member' ? 0 : 1, sortName: groupName(lt)
        }
        listRows.push(lrow)
      }
    }
    listRows.sort(function (a, b) {
      if (a.sortMember !== b.sortMember) return a.sortMember - b.sortMember
      if (b.count !== a.count) return b.count - a.count
      return a.sortName < b.sortName ? -1 : (a.sortName > b.sortName ? 1 : 0)
    })
    var listLines = []
    for (var lk = 0; lk < listRows.length; lk++) {
      var lr = listRows[lk]
      listLines.push([S.esc(lr.short), S.esc(lr.name), S.esc(lr.owner), S.esc(lr.ownerUuid),
        lr.count, lr.online, lr.priv ? 1 : 0, S.esc(lr.status)].join('|'))
    }
    data.groupList = listLines.join('\n')

    // 초대 후보 — 접속자 중 내 그룹에 없는 사람 (이미 초대한 사람 · 다른 그룹에 있는 사람 표시)
    var inGroup = {}
    if (group) {
      try {
        var gpl = listOf(group.getPlayers())
        for (var gi = 0; gi < gpl.length; gi++) inGroup[profileUuid(gpl[gi])] = true
      } catch (eGp) {}
      try {
        var ginv = listOf(group.getInvites())
        for (var gj = 0; gj < ginv.length; gj++) {
          var gt = ginv[gj].getTarget()
          if (gt) inGroup[profileUuid(gt)] = true
        }
      } catch (eGi) {}
    }
    var onlineLines = []
    var plist = onlinePlayers(server)
    for (var oi = 0; oi < plist.length; oi++) {
      var q = plist[oi]
      var qu = uuidOf(q)
      if (qu === me) continue
      if (inGroup[qu]) continue
      var qlv = lifeLevelOf(q)
      var qtex = texturesOf(q)
      putNameCache(qu, nameOf(q), qlv, qtex ? qtex.v : '', qtex ? qtex.s : '')
      var other = api ? groupOfUuid(api, qu) : null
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

  function pushState(p, msg, msgKind, force, sfxKey) {
    if (!p) return
    var data = null
    try {
      data = buildState(p, msg, msgKind, sfxKey)
      if (force) data.force = 1
    } catch (e) {
      console.error(logTag + '상태 만들기 실패: ' + e)
      // 상태를 통째로 만들지 못해도 버튼을 누른 이유는 반드시 보여 준다.
      // keepState=1 이면 클라는 지금 화면 상태를 그대로 두고 토스트만 바꾼다.
      var keepMsg = String(msg || '')
      var keepKind = String(msgKind || '')
      if (!keepMsg && force) { keepMsg = '화면 상태를 불러오지 못했습니다. 잠시 뒤 다시 시도해 주세요.'; keepKind = 'err' }
      data = { act: 'state', tick: nowMs(), keepState: 1, msg: keepMsg, msgKind: keepKind, sfx: String(sfxKey || '') }
    }
    try {
      p.sendData(S.PACKET_STATE, data)
    } catch (e2) {
      console.error(logTag + '상태 전송 실패: ' + e2)
      if (!data.keepState && String(msg || '')) {
        try {
          p.sendData(S.PACKET_STATE, {
            act: 'state', tick: nowMs(), keepState: 1,
            msg: String(msg), msgKind: String(msgKind || 'err'), sfx: String(sfxKey || '')
          })
        } catch (e3) { console.error(logTag + '오류 안내 전송 실패: ' + e3)
        }
      }
    }
  }

  // 화면을 열어 둔 사람에게만 알림 상태를 보낸다 (안 연 사람 화면을 갑자기 열지 않는다)
  function pushIfOpen(server, uuidText, msg, msgKind, sfxKey) {
    var rec = openScreens[String(uuidText)]
    if (!rec) return
    var p = onlinePlayer(server, uuidText)
    if (!p) return
    pushState(p, msg, msgKind, false, sfxKey)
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

  // ── 채팅 알림 (클릭 단추) ─────────────────────────────────────
  var notified = {}     // uuid -> { inviteShort: 1 }

  //  Style.withColor 은 오버로드가 겹쳐 Rhino 가 모호하다며 InternalError 를 낸다 —
  //  ChatFormatting 시그니처를 명시해 고르고, 안 되면 TextColor 로 폴백한다 (파티 서버와 같은 처리).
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

  function clickStyle(fmt, cmd) {
    var stl = styleWithColor(fmt)
    if (!stl || !cmd || !McClickEvent) return stl
    try { return stl.withClickEvent(new McClickEvent(McClickEvent.Action.RUN_COMMAND, cmd)) } catch (e) {}
    return stl
  }

  // 초대 알림 — [수락] (/그룹 수락 <inviteShort>) · [거절] (/그룹 거절 <inviteShort>) · [그룹 열기] (/그룹)
  function inviteNotice(p, group, short, inviterName) {
    var me = uuidOf(p)
    if (!notified[me]) notified[me] = {}
    if (notified[me][short]) return
    notified[me][short] = 1
    sendSfx(p, 'invite')   // 🔔 19번 — 그룹 보이스 초대 도착 알림음 (초대 하나당 한 번)
    var tname = groupName(group)
    var who = S.cleanText(inviterName || groupOwnerName(group) || '그룹원')
    try {
      if (McComponent && McStyle && McClickEvent) {
        var root = McComponent.literal('')
        root.append(McComponent.literal('[그룹] ').withStyle(styleWithColor(McChatFormatting ? McChatFormatting.GREEN : null)))
        root.append(McComponent.literal(who + '님이 「' + tname + '」 그룹 보이스에 초대했습니다. '))
        root.append(McComponent.literal('[수락]').withStyle(clickStyle(McChatFormatting ? McChatFormatting.GREEN : null, '/그룹 수락 ' + short)))
        root.append(McComponent.literal('  '))
        root.append(McComponent.literal('[거절]').withStyle(clickStyle(McChatFormatting ? McChatFormatting.RED : null, '/그룹 거절 ' + short)))
        root.append(McComponent.literal('  '))
        root.append(McComponent.literal('[그룹 열기]').withStyle(clickStyle(McChatFormatting ? McChatFormatting.GRAY : null, '/그룹')))
        p.sendSystemMessage(root)
        return
      }
    } catch (e) { console.error(logTag + '초대 알림(컴포넌트) 실패: ' + e) }
    tell(p, '[그룹] ' + who + '님이 「' + tname + '」 그룹 보이스에 초대했습니다. /그룹 수락 ' + short + ' 또는 ` 키 그룹 보이스 창에서 수락하세요.')
  }

  // 가입 신청 알림 — 온라인 그룹원 전원에게, [수락] / [거절] 단추 포함
  function notifyJoinRequest(server, group, requester) {
    var rname = S.cleanText(nameOf(requester))
    var tname = groupName(group)
    var list = []
    try { list = listOf(group.getPlayers()) } catch (e) { list = [] }
    for (var i = 0; i < list.length; i++) {
      var u = profileUuid(list[i])
      var op = onlinePlayer(server, u)
      if (!op) continue
      sendSfx(op, 'invite')   // 🔔 19번 — 그룹 가입 신청 도착 알림음
      try {
        if (McComponent && McStyle && McClickEvent) {
          var root = McComponent.literal('')
          root.append(McComponent.literal('[그룹] ').withStyle(styleWithColor(McChatFormatting ? McChatFormatting.GREEN : null)))
          root.append(McComponent.literal(rname + '님이 「' + tname + '」 그룹에 가입을 신청했습니다. '))
          root.append(McComponent.literal('[수락]').withStyle(clickStyle(McChatFormatting ? McChatFormatting.GREEN : null, '/그룹 신청수락 ' + rname)))
          root.append(McComponent.literal(' '))
          root.append(McComponent.literal('[거절]').withStyle(clickStyle(McChatFormatting ? McChatFormatting.RED : null, '/그룹 신청거절 ' + rname)))
          root.append(McComponent.literal(' '))
          root.append(McComponent.literal('[그룹 열기]').withStyle(clickStyle(McChatFormatting ? McChatFormatting.GRAY : null, '/그룹')))
          op.sendSystemMessage(root)
          continue
        }
      } catch (e2) { console.error(logTag + '가입 신청 알림: ' + e2) }
      tell(op, '[그룹] ' + rname + '님이 「' + tname + '」 그룹에 가입을 신청했습니다. ` 키 그룹 보이스 창에서 수락하세요.')
    }
  }

  function sweep(server) {
    readNameCache(server)
    var list = onlinePlayers(server)
    for (var i = 0; i < list.length; i++) {
      var p = list[i]
      var tex = texturesOf(p)
      putNameCache(uuidOf(p), nameOf(p), lifeLevelOf(p), tex ? tex.v : '', tex ? tex.s : '')
    }
    saveNameCache(server)

    var api = groupsApi()
    if (!api) return

    // 초대 알림 — 접속자마다 받은 초대를 본다
    var seen = {}
    for (var j = 0; j < list.length; j++) {
      var q = list[j]
      var qn = uuidOf(q)
      var invs = myInvites(api, qn)
      for (var k = 0; k < invs.length; k++) {
        var inv = invs[k]
        var sh = inviteShort(inv)
        if (!sh) continue
        if (!seen[qn]) seen[qn] = {}
        seen[qn][sh] = 1
        var g = null
        try { g = api.getGroup(inv.getGroupId()) } catch (eG) { g = null }
        if (!g) continue
        var inviterName = ''
        try { inviterName = profileName(inv.getInviter()) } catch (eI) { inviterName = '' }
        inviteNotice(q, g, sh, inviterName)
      }
    }
    // 사라진 초대는 기억에서 지운다
    for (var uu in notified) {
      for (var sk in notified[uu]) {
        if (!seen[uu] || !seen[uu][sk]) delete notified[uu][sk]
      }
    }

    // 가입 신청 정리 — 사라진 그룹 · 이미 그룹에 든 사람
    loadReqs(server)
    var valid = {}
    var groupsNow = []
    try { groupsNow = listOf(api.getGroups()) } catch (eL) { groupsNow = [] }
    for (var gi = 0; gi < groupsNow.length; gi++) {
      var gg = groupsNow[gi]
      if (!gg) continue
      var del = false
      try { del = !!gg.isDeleted() } catch (eD) {}
      if (!del) valid[gnorm(gg)] = gg
    }
    var changed = false
    for (var tid in JR.teams) {
      var rteam = valid[tid]
      if (!rteam) { delete JR.teams[tid]; changed = true; continue }
      var map = JR.teams[tid]
      for (var ru in map) {
        if (groupOfUuid(api, ru)) { delete map[ru]; changed = true }
      }
      if (isEmptyObj(map)) { delete JR.teams[tid]; changed = true }
    }
    if (changed) saveReqs(server)

    // 사라진 그룹의 metadata 정리
    loadMeta(server)
    var mchanged = false
    for (var mid in META.map) {
      if (!valid[mid]) { delete META.map[mid]; mchanged = true }
    }
    if (mchanged) saveMeta(server)
  }

  // ── 동작 ──────────────────────────────────────────────────────
  function fail(p, text) { pushState(p, text, 'err', false, 'decline') }
  // ok(p, text, sfxKey) — sfxKey 를 안 주면 기본 'accept' 음 (상태 sfx 칸으로 클라에 전달)
  function ok(p, text, sfxKey) { pushState(p, text, 'ok', false, sfxKey || 'accept') }

  var MSG_NO_ADDON = '그룹 보이스 애드온(pv-addon-groups)을 찾지 못했습니다. 모드가 설치돼 있는지 확인하세요.'
  var MSG_NO_VOICE = '보이스 서버가 아직 준비되지 않았습니다. 잠시 뒤 다시 시도해 주세요.'

  function doCreate(p, msg) {
    var api = groupsApi()
    if (!api) return fail(p, MSG_NO_ADDON)
    if (myGroup(p)) return fail(p, '이미 그룹에 속해 있습니다.')
    var name = S.cleanGroupName(ns(msg, 'name'))
    if (!S.validGroupName(name)) return fail(p, '그룹 이름은 ' + S.NAME_MIN + '~' + S.NAME_MAX + '자로 지어 주세요.')
    var priv = nn(msg, 'private', 0) === 1
    var vp = pvPlayer(uuidOf(p))
    if (!vp) return fail(p, MSG_NO_VOICE)
    var res = null
    try {
      var b = api.createGroup()
      b.owner(vp)
      b.name(name)
      b.permissions(McHashSet ? new McHashSet() : null)
      b.persistent(true)
      res = b.create()
    } catch (e) {
      console.error(logTag + '그룹 만들기: ' + e)
      return fail(p, '그룹을 만들지 못했습니다 — ' + String(e))
    }
    var k = resKind(res)
    if (k === 'Success') {
      var g = null
      try { g = res.getGroup() } catch (e1) { g = null }
      if (g) setPrivateGroup(p.server, g, priv)
      loadReqs(p.server)
      clearReqsOfUser(p.server, uuidOf(p), '')
      return ok(p, '「' + name + '」 그룹을 만들었습니다.' + (priv ? ' 비공개 — 가입 신청을 받아 수락합니다.' : ' 공개 — 누구나 바로 가입할 수 있습니다.'))
    }
    if (k === 'NameLengthInvalid') return fail(p, '그룹 이름은 ' + S.NAME_MIN + '~' + S.NAME_MAX + '자로 지어 주세요.')
    return fail(p, '그룹을 만들지 못했습니다.' + (k ? ' (' + k + ')' : ''))
  }

  function doInvite(p, msg) {
    var api = groupsApi()
    if (!api) return fail(p, MSG_NO_ADDON)
    var group = myGroup(p)
    if (!group) return fail(p, '그룹에 속해 있지 않습니다.')
    var want = String(ns(msg, 'name') || '').trim()
    if (!want) return fail(p, '초대할 플레이어 이름이 없습니다.')
    var target = playerByName(p.server, want)
    if (!target) return fail(p, '「' + want + '」 님은 지금 접속 중이 아닙니다.')
    var tu = uuidOf(target)
    var me = uuidOf(p)
    if (tu === me) return fail(p, '자기 자신은 초대할 수 없습니다.')
    if (isMember(group, tu)) return fail(p, nameOf(target) + ' 님은 이미 이 그룹의 그룹원입니다.')
    if (groupOfUuid(api, tu)) return fail(p, nameOf(target) + ' 님은 이미 다른 그룹에 속해 있습니다.')
    if (findInviteOfGroup(api, tu, gshort(group))) return ok(p, nameOf(target) + ' 님에게 이미 초대를 보냈습니다.')
    var vpMe = pvPlayer(me)
    var vpT = pvPlayer(tu)
    if (!vpMe || !vpT) return fail(p, MSG_NO_VOICE)
    var res = null
    try { res = group.invite(vpMe, vpT) } catch (e) {
      console.error(logTag + '초대: ' + e)
      return fail(p, '초대하지 못했습니다 — ' + String(e))
    }
    var k = resKind(res)
    if (k === 'Success') {
      var inv = findInviteOfGroup(api, tu, gshort(group))
      var invShort = inv ? inviteShort(inv) : gshort(group)
      if (!notified[tu]) notified[tu] = {}
      delete notified[tu][invShort]
      inviteNotice(target, group, invShort, nameOf(p))
      loadReqs(p.server)
      removeReqOnGroup(p.server, group, tu)
      return ok(p, nameOf(target) + ' 님을 초대했습니다.')
    }
    if (k === 'AlreadyInGroup') return fail(p, nameOf(target) + ' 님은 이미 그룹에 속해 있습니다.')
    if (k === 'Banned') return fail(p, nameOf(target) + ' 님은 이 그룹에서 차단된 상태입니다.')
    if (k === 'Self') return fail(p, '자기 자신은 초대할 수 없습니다.')
    return fail(p, '초대하지 못했습니다.' + (k ? ' (' + k + ')' : ''))
  }

  function doCancelInvite(p, msg) {
    var api = groupsApi()
    if (!api) return fail(p, MSG_NO_ADDON)
    var group = myGroup(p)
    if (!group) return fail(p, '그룹에 속해 있지 않습니다.')
    var tu = String(ns(msg, 'uuid') || '')
    if (!tu) {
      var want = String(ns(msg, 'name') || '').trim()
      var sent = []
      try { sent = listOf(group.getInvites()) } catch (e) { sent = [] }
      for (var i = 0; i < sent.length; i++) {
        var tgt = null
        try { tgt = sent[i].getTarget() } catch (e2) { tgt = null }
        if (tgt && profileName(tgt).toLowerCase() === want.toLowerCase()) tu = profileUuid(tgt)
      }
    }
    if (!tu) return fail(p, '보낸 초대를 찾지 못했습니다.')
    var res = null
    try { res = group.cancelInvite(uuidObj(tu)) } catch (e3) {
      console.error(logTag + '초대 취소: ' + e3)
      return fail(p, '초대를 취소하지 못했습니다 — ' + String(e3))
    }
    if (resKind(res) === 'Success') {
      var inv = findInviteOfGroup(api, tu, gshort(group))
      try {
        if (inv && notified[tu]) delete notified[tu][inviteShort(inv)]
      } catch (e4) {}
      return ok(p, nameOfUuid(tu) + ' 님에게 보낸 초대를 취소했습니다.')
    }
    return fail(p, '보낸 초대를 찾지 못했습니다.')
  }

  function joinGroupFor(p, group, via) {
    var api = groupsApi()
    if (!api) return fail(p, MSG_NO_ADDON)
    var me = uuidOf(p)
    var vp = pvPlayer(me)
    if (!vp) return fail(p, MSG_NO_VOICE)
    var res = null
    try { res = api.join(vp, group, null) } catch (e) {
      console.error(logTag + '그룹 가입: ' + e)
      return fail(p, '가입하지 못했습니다 — ' + String(e))
    }
    var k = resKind(res)
    if (k === 'Success') {
      loadReqs(p.server)
      clearReqsOfUser(p.server, me, '')
      var inv = findInviteOfGroup(api, me, gshort(group))
      try { if (inv && notified[me]) delete notified[me][inviteShort(inv)] } catch (e2) {}
      // 🔔 19번 — 그룹 보이스 입장: 같은 그룹의 다른 접속자에게 'voice_join' (본인은 상태 sfx)
      sendGroupSfx(p.server, group, me, 'voice_join')
      return ok(p, '「' + groupName(group) + '」 그룹에 가입했습니다.' + (via === 'invite' ? '' : ' ` 키 그룹 보이스 창에서 그룹 보이스를 관리할 수 있습니다.'), 'voice_join')
    }
    if (k === 'AlreadyInGroup') return fail(p, '이미 그룹에 속해 있습니다.')
    if (k === 'Banned') return fail(p, '이 그룹에서 차단되어 가입할 수 없습니다.')
    if (k === 'NoPermission') return fail(p, '이 그룹에 가입할 권한이 없습니다.')
    if (k === 'PasswordRequired' || k === 'WrongPassword') return fail(p, '이 그룹은 비밀번호가 필요합니다. PV 그룹 탭에서 가입해 주세요.')
    return fail(p, '가입하지 못했습니다.' + (k ? ' (' + k + ')' : ''))
  }

  function doAccept(p, msg) {
    var api = groupsApi()
    if (!api) return fail(p, MSG_NO_ADDON)
    var me = uuidOf(p)
    if (myGroup(p)) return fail(p, '이미 그룹에 속해 있습니다. 먼저 나간 뒤 다시 시도해 주세요.')
    var key = ns(msg, 'id')
    if (!key) key = ns(msg, 'short')
    var inv = findInvite(api, me, key)
    if (!inv) return fail(p, '받은 초대를 찾지 못했습니다.')
    var group = null
    try { group = api.getGroup(inv.getGroupId()) } catch (eG) { group = null }
    if (!group) return fail(p, '그룹을 찾지 못했습니다.')
    return joinGroupFor(p, group, 'invite')
  }

  function doDecline(p, msg) {
    var api = groupsApi()
    if (!api) return fail(p, MSG_NO_ADDON)
    var me = uuidOf(p)
    var key = ns(msg, 'id')
    if (!key) key = ns(msg, 'short')
    var inv = findInvite(api, me, key)
    if (!inv) return fail(p, '받은 초대를 찾지 못했습니다.')
    var sh = inviteShort(inv)
    try {
      var res = api.declineInvite(inv)
      var k = resKind(res)
      if (k === 'NotFound') return fail(p, '받은 초대를 찾지 못했습니다.')
    } catch (e) {
      console.error(logTag + '초대 거절: ' + e)
      return fail(p, '초대를 거절하지 못했습니다 — ' + String(e))
    }
    try { if (notified[me]) delete notified[me][sh] } catch (e2) {}
    return ok(p, '초대를 거절했습니다.', 'decline')
  }

  function doJoin(p, msg) {
    var api = groupsApi()
    if (!api) return fail(p, MSG_NO_ADDON)
    if (myGroup(p)) return fail(p, '이미 그룹에 속해 있습니다.')
    var group = groupByShort(ns(msg, 'id') || ns(msg, 'short'))
    if (!group) return fail(p, '그룹을 찾지 못했습니다.')
    var me = uuidOf(p)
    // 초대받은 그룹이면 초대 수락으로 보낸다
    if (findInviteOfGroup(api, me, gshort(group))) return joinGroupFor(p, group, 'invite')
    if (isPrivateGroup(p.server, group)) return fail(p, '비공개 그룹입니다. 가입 신청을 보내 주세요.')
    return joinGroupFor(p, group, 'join')
  }

  function doJoinRequest(p, msg) {
    var api = groupsApi()
    if (!api) return fail(p, MSG_NO_ADDON)
    if (myGroup(p)) return fail(p, '이미 그룹에 속해 있습니다.')
    var group = groupByShort(ns(msg, 'id') || ns(msg, 'short'))
    if (!group) return fail(p, '그룹을 찾지 못했습니다.')
    var me = uuidOf(p)
    var tname = groupName(group)
    if (findInviteOfGroup(api, me, gshort(group))) return joinGroupFor(p, group, 'invite')
    if (!isPrivateGroup(p.server, group)) return joinGroupFor(p, group, 'join')
    loadReqs(p.server)
    var tid = gnorm(group)
    if (!JR.teams[tid]) JR.teams[tid] = {}
    if (JR.teams[tid][me]) return ok(p, '이미 가입을 신청했습니다. 그룹원의 수락을 기다리는 중입니다.')
    JR.teams[tid][me] = { name: nameOf(p), at: nowMs() }
    saveReqs(p.server)
    notifyJoinRequest(p.server, group, p)
    return ok(p, '「' + tname + '」 그룹에 가입을 신청했습니다. 그룹원이 수락하면 가입됩니다.')
  }

  function findRequest(group, msg) {
    var map = JR.teams[gnorm(group)] || {}
    var tu = String(ns(msg, 'uuid') || '')
    var byName = String(ns(msg, 'name') || '').trim()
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
    var api = groupsApi()
    if (!api) return fail(p, MSG_NO_ADDON)
    loadReqs(p.server)
    var group = myGroup(p)
    if (!group) return fail(p, '그룹에 속해 있지 않습니다.')
    var tgt = findRequest(group, msg)
    if (!tgt) return fail(p, '가입 신청을 찾지 못했습니다.')
    var tu = tgt.uuid
    var rname = S.cleanText(tgt.name)
    if (isMember(group, tu)) {
      removeReqOnGroup(p.server, group, tu)
      return fail(p, rname + ' 님은 이미 이 그룹의 그룹원입니다.')
    }
    var target = onlinePlayer(p.server, tu)
    if (!target) return fail(p, rname + ' 님이 접속 중이 아닙니다. 접속하면 다시 수락해 주세요.')
    if (groupOfUuid(api, tu)) {
      removeReqOnGroup(p.server, group, tu)
      return fail(p, rname + ' 님은 이미 다른 그룹에 속해 있습니다.')
    }
    var vp = pvPlayer(tu)
    if (!vp) return fail(p, MSG_NO_VOICE)
    var res = null
    try { res = api.join(vp, group, null) } catch (e) {
      console.error(logTag + '가입 신청 수락: ' + e)
      return fail(p, '가입을 수락하지 못했습니다 — ' + String(e))
    }
    var k = resKind(res)
    if (k !== 'Success') return fail(p, '가입을 수락하지 못했습니다.' + (k ? ' (' + k + ')' : ''))
    clearReqsOfUser(p.server, tu, '')
    var tname = groupName(group)
    try { tell(target, '[그룹] 「' + tname + '」 그룹 가입이 수락되었습니다.') } catch (eT) {}
    // 상태 토스트의 소리는 'none' (아래 패킷 'voice_join' 과 이중 재생 방지 — 화면이 닫혀 있으면 pushIfOpen 은 아무것도 안 보낸다)
    try { pushIfOpen(p.server, tu, '「' + tname + '」 그룹 가입이 수락되었습니다.', 'ok', 'none') } catch (eP) {}
    // 🔔 19번 — 수락된 사람은 그룹 보이스에 입장 → 본인 + 다른 그룹원에게 'voice_join'
    sendSfx(target, 'voice_join')
    sendGroupSfx(p.server, group, tu, 'voice_join', uuidOf(p))
    return ok(p, rname + ' 님의 가입을 수락했습니다.', 'accept')
  }

  function doReqDecline(p, msg) {
    loadReqs(p.server)
    var group = myGroup(p)
    if (!group) return fail(p, '그룹에 속해 있지 않습니다.')
    var tgt = findRequest(group, msg)
    if (!tgt) return fail(p, '가입 신청을 찾지 못했습니다.')
    var tu = tgt.uuid
    var rname = S.cleanText(tgt.name)
    removeReqOnGroup(p.server, group, tu)
    var tname = groupName(group)
    var target = onlinePlayer(p.server, tu)
    if (target) {
      try { tell(target, '[그룹] 「' + tname + '」 그룹 가입 신청이 거절되었습니다.') } catch (eT) {}
      try { pushIfOpen(p.server, tu, '「' + tname + '」 그룹 가입 신청이 거절되었습니다.', '', 'none') } catch (eP) {}
      sendSfx(target, 'decline')   // 🔔 19번 — 거절된 사람에게 'decline' (화면이 열려 있어도 상태 쪽은 'none' 이라 한 번만)
    }
    return ok(p, rname + ' 님의 가입 신청을 거절했습니다.', 'decline')
  }

  function doTransfer(p, msg) {
    var api = groupsApi()
    if (!api) return fail(p, MSG_NO_ADDON)
    var group = myGroup(p)
    if (!group) return fail(p, '그룹에 속해 있지 않습니다.')
    if (!isOwner(group, uuidOf(p))) return fail(p, '그룹장만 위임할 수 있습니다.')
    var tu = String(ns(msg, 'uuid') || '')
    var want = String(ns(msg, 'name') || '').trim()
    if (!tu && want) {
      var list = []
      try { list = listOf(group.getPlayers()) } catch (e) { list = [] }
      for (var i = 0; i < list.length; i++) {
        if (profileName(list[i]).toLowerCase() === want.toLowerCase()) tu = profileUuid(list[i])
      }
      if (!tu) {
        var op = playerByName(p.server, want)
        if (op) tu = uuidOf(op)
      }
    }
    if (!tu) return fail(p, '그 그룹원을 찾지 못했습니다.')
    if (tu === uuidOf(p)) return fail(p, '자기 자신에게 위임할 수 없습니다.')
    var rname = nameOfUuid(tu)
    var res = null
    try { res = group.transferOwnership(uuidObj(tu)) } catch (e2) {
      console.error(logTag + '위임: ' + e2)
      return fail(p, '위임하지 못했습니다 — ' + String(e2))
    }
    var k = resKind(res)
    if (k === 'Success') return ok(p, rname + ' 님에게 그룹장을 넘겼습니다.')
    if (k === 'AlreadyOwner') return fail(p, rname + ' 님은 이미 그룹장입니다.')
    if (k === 'NotInGroup') return fail(p, rname + ' 님은 이 그룹의 그룹원이 아닙니다.')
    return fail(p, '위임하지 못했습니다.' + (k ? ' (' + k + ')' : ''))
  }

  function doKick(p, msg) {
    var api = groupsApi()
    if (!api) return fail(p, MSG_NO_ADDON)
    var group = myGroup(p)
    if (!group) return fail(p, '그룹에 속해 있지 않습니다.')
    if (!isOwner(group, uuidOf(p))) return fail(p, '그룹장만 내보낼 수 있습니다.')
    var tu = String(ns(msg, 'uuid') || '')
    var want = String(ns(msg, 'name') || '').trim()
    if (!tu && want) {
      var list = []
      try { list = listOf(group.getPlayers()) } catch (e) { list = [] }
      for (var i = 0; i < list.length; i++) {
        if (profileName(list[i]).toLowerCase() === want.toLowerCase()) tu = profileUuid(list[i])
      }
    }
    if (!tu) return fail(p, '그 그룹원을 찾지 못했습니다.')
    if (tu === uuidOf(p)) return fail(p, '자기 자신은 내보낼 수 없습니다.')
    if (tu === groupOwnerId(group)) return fail(p, '그룹장은 내보낼 수 없습니다.')
    var rname = nameOfUuid(tu)
    var res = null
    try { res = group.kick(uuidObj(tu)) } catch (e2) {
      console.error(logTag + '추방: ' + e2)
      return fail(p, '내보내지 못했습니다 — ' + String(e2))
    }
    var k = resKind(res)
    if (k === 'Success') {
      // 🔔 19번 — 내보내진 사람(그룹 보이스 퇴장) + 남은 그룹원에게 'voice_leave'
      try {
        var kicked = onlinePlayer(p.server, tu)
        if (kicked) tell(kicked, '[그룹] 「' + groupName(group) + '」 그룹 보이스에서 내보내졌습니다.')
        sendSfx(kicked, 'voice_leave')
      } catch (eKT) {}
      sendGroupSfx(p.server, group, tu, 'voice_leave', uuidOf(p))
      return ok(p, rname + ' 님을 내보냈습니다.', 'voice_leave')
    }
    if (k === 'NotInGroup') return fail(p, rname + ' 님은 이 그룹의 그룹원이 아닙니다.')
    return fail(p, '내보내지 못했습니다.' + (k ? ' (' + k + ')' : ''))
  }

  function doLeave(p) {
    var api = groupsApi()
    if (!api) return fail(p, MSG_NO_ADDON)
    var group = myGroup(p)
    if (!group) return fail(p, '그룹에 속해 있지 않습니다.')
    if (isOwner(group, uuidOf(p))) return fail(p, '그룹장은 그룹을 해산하거나 다른 그룹원에게 위임한 뒤 나갈 수 있습니다.')
    var res = null
    try { res = api.leave(uuidObj(uuidOf(p))) } catch (e) {
      console.error(logTag + '그룹 나가기: ' + e)
      return fail(p, '나가지 못했습니다 — ' + String(e))
    }
    var k = resKind(res)
    if (k === 'Success') {
      // 🔔 19번 — 그룹 보이스 퇴장: 남은 그룹원에게 'voice_leave' (본인은 상태 sfx)
      sendGroupSfx(p.server, group, uuidOf(p), 'voice_leave')
      return ok(p, '그룹에서 나왔습니다.', 'voice_leave')
    }
    if (k === 'NotInGroup') return fail(p, '그룹에 속해 있지 않습니다.')
    return fail(p, '나가지 못했습니다.' + (k ? ' (' + k + ')' : ''))
  }

  function doDisband(p) {
    var api = groupsApi()
    if (!api) return fail(p, MSG_NO_ADDON)
    var group = myGroup(p)
    if (!group) return fail(p, '그룹에 속해 있지 않습니다.')
    if (!isOwner(group, uuidOf(p))) return fail(p, '그룹장만 그룹을 해산할 수 있습니다.')
    var gm = groupName(group)
    var gid = gnorm(group)
    var disbandOthers = []
    try {
      var glist = listOf(group.getPlayers())
      for (var gi2 = 0; gi2 < glist.length; gi2++) {
        var gu = profileUuid(glist[gi2])
        if (gu && String(gu) !== uuidOf(p)) disbandOthers.push(String(gu))
      }
    } catch (eGL) { disbandOthers = [] }
    try {
      var res = api.deleteGroup(group)
      var k = resKind(res)
      if (k && k !== 'Success') return fail(p, '그룹을 해산하지 못했습니다. (' + k + ')')
    } catch (e) {
      console.error(logTag + '그룹 해산: ' + e)
      return fail(p, '그룹을 해산하지 못했습니다 — ' + String(e))
    }
    loadMeta(p.server)
    if (META.map[gid]) { delete META.map[gid]; saveMeta(p.server) }
    loadReqs(p.server)
    if (JR.teams[gid]) { delete JR.teams[gid]; saveReqs(p.server) }
    // 🔔 19번 — 해산 = 남은 그룹원 모두 그룹 보이스 퇴장
    for (var oi = 0; oi < disbandOthers.length; oi++) sendSfx(onlinePlayer(p.server, disbandOthers[oi]), 'voice_leave')
    return ok(p, '「' + gm + '」 그룹을 해산했습니다.', 'voice_leave')
  }

  function doSettings(p, msg) {
    var api = groupsApi()
    if (!api) return fail(p, MSG_NO_ADDON)
    var group = myGroup(p)
    if (!group) return fail(p, '그룹에 속해 있지 않습니다.')
    if (!isOwner(group, uuidOf(p))) return fail(p, '그룹장만 설정을 바꿀 수 있습니다.')
    var hasName = false
    var nm = S.cleanGroupName(ns(msg, 'name'))
    if (nm) {
      if (!S.validGroupName(nm)) return fail(p, '그룹 이름은 ' + S.NAME_MIN + '~' + S.NAME_MAX + '자로 지어 주세요.')
      hasName = true
    }
    var privRaw = ns(msg, 'private')
    var hasPriv = (privRaw === '1' || privRaw === '0')
    if (hasName && nm !== groupName(group)) {
      try {
        var res = group.setName(nm)
        var k = resKind(res)
        if (k === 'NameLengthInvalid') return fail(p, '그룹 이름은 ' + S.NAME_MIN + '~' + S.NAME_MAX + '자로 지어 주세요.')
        if (k !== 'Success' && k !== 'IdenticalValue') return fail(p, '이름을 바꾸지 못했습니다.' + (k ? ' (' + k + ')' : ''))
      } catch (e) {
        console.error(logTag + '그룹 이름 바꾸기: ' + e)
        return fail(p, '이름을 바꾸지 못했습니다 — ' + String(e))
      }
    }
    if (hasPriv) setPrivateGroup(p.server, group, privRaw === '1')
    return ok(p, '그룹 설정을 저장했습니다.')
  }

  // 그룹 보이스 켜기/끄기 — 내 설정만 바꾼다 (그룹 전체 설정 아님)
  function doVoice(p, msg) {
    var me = uuidOf(p)
    var want = null
    try {
      var v = ns(msg, 'on')
      if (v === '1' || v === '0') want = (v === '1')
    } catch (e) { want = null }
    var next = (want === null) ? !voiceEnabled(me) : want
    if (next) delete VG.off[me]
    else VG.off[me] = true
    saveVoiceOff(p.server)
    return pushState(p, next ? '그룹 보이스를 켰습니다 — 그룹원에게 거리·차원과 상관없이 들립니다.'
      : '그룹 보이스를 껐습니다 — 그룹 소리는 계속 듣고 내 목소리만 보내지 않습니다.', 'ok')
  }

  function doActInit(p) {
    markActInit(p.server, uuidOf(p))
    return pushState(p, '', '')
  }

  // 화면 유지용 PING · 열기/닫기 · 입력모드 1회 기록은 사용자가 누른 동작이 아니므로 쿨다운에서 뺀다.
  // (예전에는 1초마다 오는 PING 이 lastActAt 을 갱신해, 그 150ms 안에 누른 [초대] 가 아무 안내 없이 사라졌다.)
  // 초대 · 수락 · 거절처럼 여러 번 눌러도 결과가 같은 동작도 쿨다운으로 버리지 않는다.
  // 정말로 연타를 막아야 하는 동작만 막고, 막을 때도 이유를 화면에 보낸다.
  var COOLDOWN_ACTS = {
    create: true, leave: true, disband: true, kick: true, transfer: true, settings: true, join_request: true
  }

  function handleAct(p, msg) {
    var me = uuidOf(p)
    var now = nowMs()
    var act = ns(msg, 'act')

    if (act === ACT.OPEN) {
      openScreens[me] = { at: now }
      return pushState(p, '', '', true)
    }
    if (act === ACT.CLOSE) { delete openScreens[me]; return }
    if (act === ACT.PING) {
      openScreens[me] = { at: now }
      return
    }
    if (act === ACT.ACT_INIT) return doActInit(p)

    if (COOLDOWN_ACTS[act]) {
      var last = lastActAt[me] || 0
      if (now - last < CONFIG.ACTION_COOLDOWN_MS) {
        return fail(p, '요청이 너무 빠릅니다. 잠시 뒤 다시 눌러 주세요.')
      }
      lastActAt[me] = now
    }

    if (act === ACT.CREATE) return doCreate(p, msg)
    if (act === ACT.INVITE) return doInvite(p, msg)
    if (act === ACT.CANCEL_INVITE) return doCancelInvite(p, msg)
    if (act === ACT.ACCEPT) return doAccept(p, msg)
    if (act === ACT.DECLINE) return doDecline(p, msg)
    if (act === ACT.JOIN) return doJoin(p, msg)
    if (act === ACT.JOIN_REQUEST) return doJoinRequest(p, msg)
    if (act === ACT.REQ_ACCEPT) return doReqAccept(p, msg)
    if (act === ACT.REQ_DECLINE) return doReqDecline(p, msg)
    if (act === ACT.LEAVE) return doLeave(p)
    if (act === ACT.DISBAND) return doDisband(p)
    if (act === ACT.KICK) return doKick(p, msg)
    if (act === ACT.TRANSFER) return doTransfer(p, msg)
    if (act === ACT.SETTINGS) return doSettings(p, msg)
    if (act === ACT.VOICE) return doVoice(p, msg)
    console.warn(logTag + '알 수 없는 동작: ' + act)
    return fail(p, '알 수 없는 요청입니다.' + (act ? ' (' + act + ')' : ''))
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
    readActInit(server)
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

    var root = Commands.literal('그룹')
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
      root = root.then(Commands.literal('수락').then(Commands.argument('초대', argWord).executes(ctx => {
        var p = ctx.source.player
        if (!p) return 0
        try { doAccept(p, { id: StringArgumentType.getString(ctx, '초대') }) } catch (e) { console.error(logTag + e) }
        return 1
      })))
      root = root.then(Commands.literal('거절').then(Commands.argument('초대', argWord).executes(ctx => {
        var p = ctx.source.player
        if (!p) return 0
        try { doDecline(p, { id: StringArgumentType.getString(ctx, '초대') }) } catch (e) { console.error(logTag + e) }
        return 1
      })))
      root = root.then(Commands.literal('초대').then(Commands.argument('닉네임', argWord).executes(ctx => {
        var p = ctx.source.player
        if (!p) return 0
        try { doInvite(p, { name: StringArgumentType.getString(ctx, '닉네임') }) } catch (e) { console.error(logTag + e) }
        return 1
      })))
      root = root.then(Commands.literal('초대취소').then(Commands.argument('닉네임', argWord).executes(ctx => {
        var p = ctx.source.player
        if (!p) return 0
        try { doCancelInvite(p, { name: StringArgumentType.getString(ctx, '닉네임') }) } catch (e) { console.error(logTag + e) }
        return 1
      })))
      root = root.then(Commands.literal('가입').then(Commands.argument('그룹', argWord).executes(ctx => {
        var p = ctx.source.player
        if (!p) return 0
        try { doJoin(p, { id: StringArgumentType.getString(ctx, '그룹') }) } catch (e) { console.error(logTag + e) }
        return 1
      })))
      root = root.then(Commands.literal('신청수락').then(Commands.argument('닉네임', argWord).executes(ctx => {
        var p = ctx.source.player
        if (!p) return 0
        try { doReqAccept(p, { name: StringArgumentType.getString(ctx, '닉네임') }) } catch (e) { console.error(logTag + e) }
        return 1
      })))
      root = root.then(Commands.literal('신청거절').then(Commands.argument('닉네임', argWord).executes(ctx => {
        var p = ctx.source.player
        if (!p) return 0
        try { doReqDecline(p, { name: StringArgumentType.getString(ctx, '닉네임') }) } catch (e) { console.error(logTag + e) }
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
    root = root.then(Commands.literal('나가기').executes(ctx => {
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
      var group = myGroup(p)
      if (!group) { tell(p, '[그룹] 아직 그룹이 없습니다. ` 키 그룹 보이스 창에서 그룹을 만들 수 있습니다.'); return 1 }
      var mem = []
      try { mem = listOf(group.getPlayers()) } catch (e) {}
      tell(p, '[그룹] 「' + groupName(group) + '」 ' + mem.length + '명 · 그룹장 ' + groupOwnerName(group) +
        (isPrivateGroup(p.server, group) ? ' · 비공개(가입 신청)' : ' · 공개(바로 가입)'))
      return 1
    }))

    event.register(root)
  })

  console.info(logTag + '서버 준비 완료 ( /그룹 · pv-addon-groups GroupsApi 연동 )')
})()
