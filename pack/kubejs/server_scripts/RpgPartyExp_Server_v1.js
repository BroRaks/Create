// kubejs/server_scripts/RpgPartyExp_Server_v1.js
// 🤝 RRPG 파티 사냥 경험치 근거리 분배 (v1 · 2026-12-22)
//
// ── 무엇을 하나 ──────────────────────────────────────────────────
//   RRPG 차원(kubejs:rrpg)에서 몬스터를 잡았을 때, 막타를 친 사람만 경험치를 다 먹지 않고
//   FTB Teams 파티원 중 처치 지점 반경 48블록 안(같은 RRPG 차원)에 있는 사람에게도
//   RPG 경험치를 함께 나눠 준다.
//     · 처치자 본인 — 100%
//     · 근처 파티원 — 각 50% (파티원 각자의 레벨로 레벨차 보정을 다시 계산)
//     · 1인 솔로(파티가 없거나 혼자) — 처치자 100% 그대로 (기존과 동일)
//     · 거리 48블록 밖 · 다른 차원 · 파티가 아닌 사람 · 죽은 사람 — 받지 않음
//   · 실제 경험치 지급(레벨업·스탯 포인트·동기화)은 RpgLevel_Server_v1.js 의 grantExp 가 맡는다.
//     이 파일은 "누가 얼마의 몫을 받는가"만 계산해 global.RpgLevel.partyExp 로 넘긴다.
//
// ── 연결 ─────────────────────────────────────────────────────────
//   RpgLevel_Server_v1.js onMobDeath →
//     R.partyExp.recipientsFor(killer, mobX, mobZ, server)  (이 파일)
//     → [{ p: player, share: 1.0 | 0.5 }, ...]
//     → 각자 R.mobExp(자기 레벨, 몹 레벨, 종류) × share → grantExp
//   · 이 파일이 없거나 로드되지 않은 환경(예전 프로브)에서도 RpgLevel_Server_v1.js 안에
//     같은 규칙의 폴백이 있어 동작이 끊기지 않는다.
//
// ── Rhino 규칙 ──────────────────────────────────────────────────
//   var 만 · 화살표 함수/템플릿 금지 · global 새 키 대입 없음 (기존 global.RpgLevel 객체에 속성만 추가).
(function () {
  'use strict'

  var R = (typeof global !== 'undefined' && global) ? global.RpgLevel : null
  if (!R) {
    try { console.error('[RPG파티경험치] kubejs/startup_scripts/RpgLevel_Shared_v1.js 가 없습니다.') } catch (e0) {}
    return
  }
  var TAG = '[RPG파티경험치]'
  var DIM = R.DIM || 'kubejs:rrpg'

  // ── 설정 ────────────────────────────────────────────────────────
  var CFG = {
    radius: 48,      // 처치 지점에서 이 거리(블록) 안의 파티원에게 분배
    share: 0.5,      // 파티원 몫 (처치자 100% 는 그대로)
    minGain: 1       // 나눈 뒤 반올림이 0 이 되지 않게 최소 1
  }

  var WARNED = {}
  function warnOnce(key, err) {
    if (WARNED[key]) return
    WARNED[key] = true
    try { console.error(TAG + ' ' + key + ' 오류: ' + err) } catch (e) {}
  }
  function loadClass(name) {
    try { return Java.loadClass(name) } catch (e) { return null }
  }
  var FTBTeamsAPI = loadClass('dev.ftb.mods.ftbteams.api.FTBTeamsAPI')
  var McTeamRank = loadClass('dev.ftb.mods.ftbteams.api.TeamRank')

  // ── 공통 도우미 ──────────────────────────────────────────────────
  function levelDimId(level) {
    if (!level) return ''
    try {
      var d = level.dimension
      if (d) return String(typeof d === 'function' ? d().location() : d)
    } catch (e1) {}
    try { return String(level.dimension().location()) } catch (e2) {}
    return ''
  }
  function entityDimId(ent) {
    if (!ent) return ''
    var d = ''
    try { d = levelDimId(ent.level) } catch (e1) {}
    if (!d) { try { d = levelDimId(ent.getLevel()) } catch (e2) {} }
    // 2026-12-24 보스 전용 차원(kubejs:rrpg_boss)도 RRPG 차원으로 취급한다
    if (d === 'kubejs:rrpg_boss') d = 'kubejs:rrpg'
    return d
  }
  function isPlayerLike(x) {
    if (!x || typeof x === 'boolean') return false
    try { if (x.player === true) return true } catch (e1) {}
    try { if (x.inventory) return true } catch (e2) {}
    return false
  }
  function uuidStr(p) {
    if (!p) return ''
    var u = null
    try { u = p.getUUID() } catch (e1) { u = null }
    if (!u) { try { u = p.uuid } catch (e2) { u = null } }
    if (!u) return ''
    try {
      var t = String(u)
      return (t && t !== '[object Object]') ? t : ''
    } catch (e3) { return '' }
  }
  function collectInto(src, out) {
    if (!src) return
    // iterator 우선: getAllEntities 등 Iterable 래퍼는 get(i)가 Guava Iterables.get 라
    // 인덱스 루프가 O(n^2) 가 된다 (spark: Iterators.get/advance 54%).
    try {
      var it = src.iterator()
      while (it.hasNext()) out.push(it.next())
      return
    } catch (e2) {}
    try {
      if (typeof src.size === 'function' && typeof src.get === 'function') {
        var n = Number(src.size())
        for (var i = 0; i < n; i++) out.push(src.get(i))
        return
      }
    } catch (e1) {}
    try {
      if (src.length !== undefined) {
        for (var j = 0; j < src.length; j++) out.push(src[j])
      }
    } catch (e3) {}
  }
  function playersOf(server, killer) {
    var out = []
    if (server) {
      try { collectInto(server.players, out) } catch (e1) {}
      if (out.length === 0) { try { collectInto(server.getPlayers(), out) } catch (e2) {} }
      if (out.length === 0) { try { collectInto(server.getPlayerList().getPlayers(), out) } catch (e3) {} }
    }
    if (out.length === 0 && killer) {
      var srv = null
      try { srv = killer.server } catch (e4) { srv = null }
      if (srv && srv !== server) {
        try { collectInto(srv.players, out) } catch (e5) {}
        if (out.length === 0) { try { collectInto(srv.getPlayers(), out) } catch (e6) {} }
      }
    }
    return out
  }

  // ── FTB Teams 파티원 UUID 목록 ───────────────────────────────────
  function partyMemberUuids(p) {
    var out = []
    if (!FTBTeamsAPI) return out
    try {
      var api = FTBTeamsAPI.api()
      if (!api || !api.isManagerLoaded()) return out
      var mgr = api.getManager()
      if (!mgr) return out
      var opt = mgr.getTeamForPlayer(p)
      if (!opt || !opt.isPresent()) return out
      var team = opt.get()
      if (!team || !team.isPartyTeam()) return out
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
        while (it2.hasNext()) out.push(String(it2.next()))
      }
    } catch (e) { warnOnce('party', e) }
    return out
  }

  // ── 분배 대상 계산 ───────────────────────────────────────────────
  //   반환: [{ p: player, share: 1.0 | 0.5 }, ...] — 처치자가 항상 첫 번째(100%)
  function recipientsFor(killer, mobX, mobZ, server) {
    var out = []
    if (!killer) return out
    out.push({ p: killer, share: 1.0 })
    var memberUuids = partyMemberUuids(killer)
    if (memberUuids.length <= 1) return out   // 파티 없음/혼자 — 솔로 100% 그대로
    var mx = Number(mobX), mz = Number(mobZ)
    if (!isFinite(mx) || !isFinite(mz)) {
      try { mx = Number(killer.x); mz = Number(killer.z) } catch (e0) { return out }
    }
    if (!isFinite(mx) || !isFinite(mz)) return out
    var radius = Number(CFG.radius) || 48
    var share = Number(CFG.share)
    if (!(share > 0) || share > 1) share = 0.5
    var killerUuid = uuidStr(killer)
    var players = playersOf(server, killer)
    var r2 = radius * radius
    for (var i = 0; i < players.length; i++) {
      var q = players[i]
      if (!q || q === killer || !isPlayerLike(q)) continue
      try { if (typeof q.isFake === 'function' && q.isFake()) continue } catch (e1) {}
      var qu = uuidStr(q)
      if (!qu || qu === killerUuid) continue
      if (memberUuids.indexOf(qu) < 0) continue
      if (entityDimId(q) !== DIM) continue
      try { if (typeof q.isAlive === 'function' && !q.isAlive()) continue } catch (e2) {}
      try { if (typeof q.getHealth === 'function' && !(Number(q.getHealth()) > 0)) continue } catch (e3) {}
      var dx = Number(q.x) - mx, dz = Number(q.z) - mz
      if (!isFinite(dx) || !isFinite(dz)) continue
      if (dx * dx + dz * dz > r2) continue
      out.push({ p: q, share: share })
    }
    return out
  }

  // 몫을 적용한 경험치 (최소 1)
  function applyShare(baseExp, share) {
    var base = Number(baseExp) || 0
    var s = Number(share)
    if (!(s > 0)) s = 1
    var v = Math.round(base * s)
    return Math.max(Number(CFG.minGain) || 1, v)
  }

  var API = {
    CFG: CFG,
    RADIUS: CFG.radius,
    PARTY_SHARE: CFG.share,
    DIM: DIM,
    partyMemberUuids: partyMemberUuids,
    recipientsFor: recipientsFor,
    applyShare: applyShare
  }
  try { R.partyExp = API } catch (eSet) {}
  try {
    if (R.srv && typeof R.srv === 'object') R.srv.partyExpRecipients = recipientsFor
  } catch (eSrv) {}

  console.info(TAG + ' 로드 완료 — RRPG 파티 경험치 근거리 분배 (반경 ' + CFG.radius + '블록 · 처치자 100% + 파티원 ' + Math.round(CFG.share * 100) + '%)')
})()
