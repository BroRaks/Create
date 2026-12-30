// kubejs/server_scripts/PartyMiniHud_Server_v1.js
// 👥 파티원 미니 HP/MP 바 HUD — 서버 (v1 · 2026-12-30)
//
// ── 무엇을 하나 ──────────────────────────────────────────────────
//   · 기존 파티(FTB Teams 파티 팀 · Party_Server_v2.js 와 같은 규칙)에 속한 플레이어에게
//     'party:hud' 채널로 자기 외 파티원(접속 중)의 미니 상태 줄을 보낸다.
//       한 줄 : uuid|name|직업라벨|직업색(6hex)|RPG레벨|hp|maxHp|mp|maxMp|x|z|차원|flags
//       flags : 1 = 접속 중 · 2 = 숨김(관전·투명 → 위치/차원 비움) · 4 = 사망
//   · Party_Server_v2.js 의 'party:state'(화면 연 사람에게만)와 별개 채널이라
//     기존 파티 화면에는 전혀 손대지 않는다. Party_Server_v2.js · Party_Shared_v2.js 는 수정 없음.
//   · MP(마나) 는 기존에 파티 상태에 없어서 여기서 가볍게 읽어 붙인다 —
//     RpgJob_Server_v1.js 의 onTick 마나 식 그대로:
//       최대 = RpgJob.manaMax(RPG level) + (법사 지팡이 +20) + RpgLevel.statEffectsOfPlayer(p).manaMax
//       현재 = persistentData.raks_job_mana  (RRPG 차원 kubejs:rrpg · kubejs:rrpg_boss 에서만 · 직업 있을 때만)
//     생활 월드에서는 0/0 으로 보내 클라이언트가 MP 바를 접는다.
//   · 0.5초(PUSH_TICKS)마다 온라인 파티원을 훑어 값이 바뀐 뷰어에게만 보낸다.
//     값이 그대로면 2초(HEARTBEAT_TICKS)마다 한 번은 보내 클라이언트가 살아 있음을 알게 한다.
//     파티가 없거나 다른 접속 파티원이 없으면 has=0 을 한 번만 보내 클라이언트가 HUD 를 지운다.
//   · 표시 인원은 자신을 뺀 최대 MAX_ROWS(4) 명 — 초과분은 extra 로 개수만 보낸다.
//     정렬은 파티 화면과 같은 순서(파티장 → 부파티장 → 멤버, 같으면 이름순).
//
// ── Rhino 규칙 ──────────────────────────────────────────────────
//   var 만 · 화살표 함수/템플릿 금지 · 블록 안 function 선언 금지 · global 새 키 대입 금지.
(function () {
  'use strict'

  var TAG = '[파티미니HUD] '
  var CH_HUD = 'party:hud'          // 서버 → 클라 (PartyMiniHud_Client_v1.js)

  var PUSH_TICKS = 10               // 0.5초마다 상태 계산·전송
  var HEARTBEAT_TICKS = 40          // 값이 그대로여도 2초마다 한 번은 보낸다
  var MAX_ROWS = 4                  // 자신을 뺀 최대 표시 인원
  var NAME_MAX = 24                 // 닉네임 최대 글자 수

  var DIM_RRPG = 'kubejs:rrpg'
  var DIM_RRPG_BOSS = 'kubejs:rrpg_boss'

  var K_JOB = 'raks_job'
  var K_ADV = 'raks_advancement'
  var K_MANA = 'raks_job_mana'
  var K_LEVEL = 'raks_rpg_level'
  var K_NICK = 'profile_nick'

  var FTBTeamsAPI = null
  try { FTBTeamsAPI = Java.loadClass('dev.ftb.mods.ftbteams.api.FTBTeamsAPI') } catch (e0) { FTBTeamsAPI = null }
  var McTeamRank = null
  try { McTeamRank = Java.loadClass('dev.ftb.mods.ftbteams.api.TeamRank') } catch (e1) { McTeamRank = null }
  var McUUID = null
  try { McUUID = Java.loadClass('java.util.UUID') } catch (e2) { McUUID = null }

  if (!FTBTeamsAPI) {
    try { console.error(TAG + 'FTB Teams 를 읽지 못했습니다 — 파티원 미니 HUD 를 끕니다.') } catch (e3) {}
    return
  }

  var G = (typeof global !== 'undefined' && global) ? global : null
  var J = G ? G.RpgJob : null
  var RL = G ? G.RpgLevel : null

  // ── 공통 도우미 ──────────────────────────────────────────────────
  function cleanText(text) {
    var s = String(text === undefined || text === null ? '' : text)
    s = s.replace(/§[0-9a-fk-orx]/gi, '')
    s = s.replace(/§/g, '')
    s = s.replace(/[\u0000-\u001f\u007f]/g, ' ')
    return s
  }
  function esc(text) {
    var s = cleanText(text)
    s = s.replace(/%/g, '%25')
    s = s.replace(/\|/g, '%7C')
    s = s.replace(/~/g, '%7E')
    return s
  }
  function hex6(colorNum) {
    var v = (Number(colorNum) || 0) & 0xFFFFFF
    var s = v.toString(16).toUpperCase()
    while (s.length < 6) s = '0' + s
    return s
  }
  function uuidOf(p) {
    if (!p) return ''
    try { var u = String(p.uuid); if (u && u !== 'undefined' && u !== '[object Object]') return u } catch (e0) {}
    try { return String(p.getUUID()) } catch (e1) {}
    return ''
  }
  function uuidObj(text) {
    if (!McUUID) return null
    try { return McUUID.fromString(String(text || '')) } catch (e) {}
    return null
  }
  function playersOf(server) {
    var out = []
    if (!server) return out
    try {
      var arr = server.players
      if (arr) {
        for (var i = 0; i < arr.length; i++) out.push(arr[i])
        if (out.length > 0) return out
      }
    } catch (e1) {}
    try {
      var it = server.getPlayerList().getPlayers().iterator()
      while (it.hasNext()) out.push(it.next())
    } catch (e2) {}
    return out
  }
  function dimOf(p) {
    if (!p) return ''
    try { return String(p.level().dimension().location()) } catch (e1) {}
    try { return String(p.level().dimension) } catch (e2) {}
    return ''
  }

  // ── FTB Teams 파티 접근 (Party_Server_v2.js 와 같은 API) ──────────
  function partyOf(p) {
    try {
      var api = FTBTeamsAPI.api()
      if (!api || !api.isManagerLoaded()) return null
      var mgr = api.getManager()
      if (!mgr) return null
      var opt = mgr.getTeamForPlayer(p)
      if (!opt || !opt.isPresent()) return null
      var team = opt.get()
      if (!team) return null
      var isParty = false
      try { isParty = !!team.isPartyTeam() } catch (e1) { isParty = false }
      return isParty ? team : null
    } catch (e) { return null }
  }

  // 파티장 → 부파티장 → 멤버 순서(각 등급 안은 나중에 이름순으로 다시 정렬)
  function memberUuids(team) {
    var out = []
    try {
      if (McTeamRank) {
        var ranks = [McTeamRank.OWNER, McTeamRank.OFFICER, McTeamRank.MEMBER]
        for (var i = 0; i < ranks.length; i++) {
          var map = team.getPlayersByRank(ranks[i])
          if (!map) continue
          var it = map.keySet().iterator()
          while (it.hasNext()) {
            var u = String(it.next())
            if (out.indexOf(u) < 0) out.push(u)
          }
        }
      }
      if (out.length === 0) {
        var set = team.getMembers()
        var it2 = set.iterator()
        while (it2.hasNext()) {
          var u2 = String(it2.next())
          if (out.indexOf(u2) < 0) out.push(u2)
        }
      }
    } catch (e) {}
    return out
  }

  function rankOf(team, uuidText) {
    try {
      var r = team.getRankForPlayer(uuidObj(uuidText))
      if (!r) return ''
      return String(r.getSerializedName())
    } catch (e) { return '' }
  }

  // ── 파티원 상태 읽기 ─────────────────────────────────────────────
  function nickOf(p) {
    var n = ''
    try { n = String(p.persistentData.getString(K_NICK) || '') } catch (e0) {}
    n = cleanText(n).replace(/\s+/g, ' ').trim()
    if (!n) {
      try { n = String(p.username) } catch (e1) {}
      if (!n) { try { n = String(p.getName().getString()) } catch (e2) {} }
    }
    if (!n) n = '?'
    if (n.length > NAME_MAX) n = n.substring(0, NAME_MAX - 1) + '…'
    return n
  }

  // 직업 배지 — 전직을 골랐으면 전직 라벨(수호기사·원소술사 …), 아니면 기본 직업 라벨(전사·법사 …)
  function jobInfoOf(p) {
    var out = { id: '', label: '', hex: '8A94A6' }
    if (!J) return out
    var jobId = ''
    try { jobId = String(p.persistentData.getString(K_JOB) || '') } catch (e0) {}
    if (jobId === 'shaman') jobId = 'mage'
    var job = null
    try { if (typeof J.jobById === 'function') job = J.jobById(jobId) } catch (e1) { job = null }
    if (!job) return out
    out.id = String(job.id || jobId)
    out.label = String(job.label || '')
    out.hex = hex6(job.color)
    try {
      var advId = String(p.persistentData.getString(J.K_ADV || K_ADV) || '')
      var adv = (advId && typeof J.advById === 'function') ? J.advById(advId) : null
      if (adv && adv.job === out.id) {
        if (adv.label) out.label = String(adv.label)
        out.hex = hex6(adv.color)
      }
    } catch (e2) {}
    return out
  }

  function rpgLevelOf(p) {
    var lv = 0
    try { lv = Math.floor(Number(p.persistentData.getInt(K_LEVEL)) || 0) } catch (e) {}
    if (!(lv > 0)) lv = 0
    return lv
  }

  // 마나 — RpgJob_Server_v1.js onTick 식 그대로 (RRPG 차원 + 직업 있을 때만)
  function manaOf(p, dimRaw, jobId, lv) {
    var out = { mp: 0, maxMp: 0 }
    if (!J || !jobId || !dimRaw) return out
    if (dimRaw !== DIM_RRPG && dimRaw !== DIM_RRPG_BOSS) return out
    var uses = false
    try { uses = (typeof J.usesMana === 'function') ? !!J.usesMana(jobId) : false } catch (e0) { uses = false }
    if (!uses) return out
    var maxMp = 0
    try { maxMp = Math.floor(Number(J.manaMax(lv)) || 0) } catch (e1) { maxMp = 0 }
    // 법사 지팡이 착용 시 최대 마나 +20 (job.weapon 과 같은 아이디)
    if (jobId === 'mage') {
      try {
        var w = p.mainHandItem
        var wid = ''
        try { wid = String(w.id) } catch (ew1) { wid = '' }
        if (wid === 'kubejs:mage_staff') maxMp += 20
      } catch (ew2) {}
    }
    // 스탯(지능 등) → 최대 마나 보너스
    try {
      if (RL && typeof RL.statEffectsOfPlayer === 'function') {
        var ef = RL.statEffectsOfPlayer(p)
        if (ef) maxMp += Math.round(Number(ef.manaMax) || 0)
      }
    } catch (e2) {}
    if (!(maxMp > 0)) return out
    var mp = 0
    try { mp = Math.floor(Number(p.persistentData.getDouble(K_MANA)) || 0) } catch (e3) { mp = 0 }
    if (!(mp >= 0)) mp = 0
    if (mp > maxMp) mp = maxMp
    out.mp = mp
    out.maxMp = maxMp
    return out
  }

  // 관전 · 투명 상태 — 파티 화면과 같이 위치·차원을 숨긴다
  function isHidden(p) {
    var hidden = false
    if (!p) return false
    try { if (typeof p.isSpectator === 'function' && p.isSpectator()) hidden = true } catch (e0) {}
    try { if (!hidden && typeof p.isInvisible === 'function' && p.isInvisible()) hidden = true } catch (e1) {}
    return hidden
  }
  function isDead(p) {
    if (!p) return false
    try { if (typeof p.isDeadOrDying === 'function' && p.isDeadOrDying()) return true } catch (e0) {}
    try { if (typeof p.isAlive === 'function' && !p.isAlive()) return true } catch (e1) {}
    try { if (!(Number(p.getHealth()) > 0)) return true } catch (e2) {}
    return false
  }

  function rowOf(p) {
    var u = uuidOf(p)
    var name = nickOf(p)
    var ji = jobInfoOf(p)
    var lv = rpgLevelOf(p)
    var hp = 0
    var maxHp = 0
    try { hp = Math.ceil(Number(p.getHealth()) || 0) } catch (e1) { hp = 0 }
    try { maxHp = Math.ceil(Number(p.getMaxHealth()) || 0) } catch (e2) { maxHp = 0 }
    if (!(maxHp > 0)) maxHp = 1
    if (!(hp > 0)) hp = 0
    if (hp > maxHp) hp = maxHp
    var hidden = isHidden(p)
    var dim = hidden ? '' : dimOf(p)
    var ma = manaOf(p, dim, ji.id, lv)
    var x = 0
    var z = 0
    if (!hidden) {
      try { x = Math.floor(Number(p.getX()) || 0) } catch (e3) { x = 0 }
      try { z = Math.floor(Number(p.getZ()) || 0) } catch (e4) { z = 0 }
    }
    var flags = 1
    if (hidden) flags |= 2
    if (isDead(p)) flags |= 4
    return [esc(u), esc(name), esc(ji.label), ji.hex, lv, hp, maxHp, ma.mp, ma.maxMp,
      x, z, esc(dim), flags].join('|')
  }

  // 뷰어 한 명 몫 — 자신을 뺀 접속 중 파티원만
  function snapshotFor(p, byUuid) {
    var pay = { has: 0, rows: '', extra: 0 }
    var team = partyOf(p)
    if (!team) return pay
    pay.has = 1
    var me = uuidOf(p).toLowerCase()
    var uuids = memberUuids(team)
    var others = []
    for (var i = 0; i < uuids.length; i++) {
      var u = String(uuids[i] || '')
      if (!u) continue
      var key = u.toLowerCase()
      if (key === me) continue
      var q = byUuid[key]
      if (!q) continue   // 오프라인 파티원은 바가 없으므로 표시하지 않는다
      others.push({ uuid: u, rank: rankOf(team, u), name: nickOf(q), p: q })
    }
    others.sort(function (a, b) {
      var pa = a.rank === 'owner' ? 0 : (a.rank === 'officer' ? 1 : 2)
      var pb = b.rank === 'owner' ? 0 : (b.rank === 'officer' ? 1 : 2)
      if (pa !== pb) return pa - pb
      return a.name < b.name ? -1 : (a.name > b.name ? 1 : 0)
    })
    var total = others.length
    var shown = total > MAX_ROWS ? MAX_ROWS : total
    var lines = []
    for (var k = 0; k < shown; k++) {
      try { lines.push(rowOf(others[k].p)) } catch (eR) {}
    }
    pay.rows = lines.join('\n')
    pay.extra = total - lines.length
    if (pay.extra < 0) pay.extra = 0
    return pay
  }

  // ── 주기 전송 ────────────────────────────────────────────────────
  var lastSig = {}
  var tickN = 0

  function sendPay(p, pay) {
    try {
      p.sendData(CH_HUD, {
        has: pay.has, rows: pay.rows, extra: pay.extra, tick: Date.now()
      })
    } catch (e) {
      // 한 명 전송 실패가 다른 사람에게 번지지 않게
    }
  }

  try {
    ServerEvents.tick(function (event) {
      var server = null
      try { server = event.server } catch (e0) { server = null }
      if (!server) return
      tickN++
      if (tickN % PUSH_TICKS !== 0) return
      var beat = (tickN % HEARTBEAT_TICKS === 0)
      try {
        var players = playersOf(server)
        if (!players || players.length === 0) return
        var byUuid = {}
        var i
        for (i = 0; i < players.length; i++) {
          var q = players[i]
          var qu = uuidOf(q)
          if (qu) byUuid[qu.toLowerCase()] = q
        }
        for (i = 0; i < players.length; i++) {
          var p = players[i]
          var uid = uuidOf(p)
          if (!uid) continue
          var key = uid.toLowerCase()
          var pay = snapshotFor(p, byUuid)
          var clear = (pay.has !== 0) && (pay.rows !== '')
          if (!clear) {
            // 파티 없음 · 다른 접속 파티원 없음 → 이미 지웠으면 다시 보내지 않는다
            if (lastSig[key] !== 'clear') {
              sendPay(p, { has: 0, rows: '', extra: 0 })
              lastSig[key] = 'clear'
            }
            continue
          }
          var sig = 'H|' + pay.extra + '|' + pay.rows
          if (!beat && lastSig[key] === sig) continue
          sendPay(p, pay)
          lastSig[key] = sig
        }
      } catch (e1) {
        try { console.error(TAG + ' tick: ' + e1) } catch (e2) {}
      }
    })
  } catch (eReg) {
    try { console.error(TAG + ' ServerEvents.tick 등록 실패: ' + eReg) } catch (e3) {}
  }

  try {
    PlayerEvents.loggedOut(function (event) {
      try {
        var u = uuidOf(event.player).toLowerCase()
        if (u) delete lastSig[u]
      } catch (e) {}
    })
  } catch (eL) {}

  try {
    console.info(TAG + '서버 v1 준비 완료 — 파티원 미니 HP/MP 바 (party:hud · 0.5초 · 최대 ' + MAX_ROWS + '명 · MP = RpgJob 마나)')
  } catch (e5) {}
})()
