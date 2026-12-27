// kubejs/server_scripts/RRPG_ZoneBanner_Server_v1.js
// 🏷️ RRPG 구역 이동 알림 배너 — 서버 (v1 · 2026-12-22)
//
// ── 무엇을 하나 ──────────────────────────────────────────────────
//   RRPG 차원(kubejs:rrpg) 시작 섬에서 플레이어가 구역을 넘어갈 때마다
//   클라이언트의 화면 상단 중앙 배너(RRPG_ZoneBanner_Client_v1.js)에
//   구역 이름 + 권장 레벨을 띄우도록 'rrpg:zone_banner' 패킷을 보낸다.
//     · 0 안전지대(안전구역 섬 모험가 마을) · 1 초원 Lv.1~4 · 2 숲 Lv.5~9
//       · 3 어두운 숲 Lv.10~14 · 4 늪지 Lv.15~20
//   · 구역 판정은 startup RRPG_World_Shared_v1.js 의 starterZoneOf(x,z) 와
//     insideStarter(x,z,8) 를 그대로 쓴다 (RRPG_Server_v1.js 의 구간 안내와 같은 기준).
//   · 기존 RRPG_Server_v1.js 의 구간 액션바 안내는 그대로 두고, 이 파일은 배너 패킷만 따로 보낸다.
//
// ── 경계 왕복 스팸 방지 ──────────────────────────────────────────
//   · 새 구역에 DWELL_MS(0.8초) 이상 머물러야 그 구역으로 확정한다.
//     경계선을 넘나들며 잠깐 들어갔다 나오면 pending 이 리셋되어 배너가 뜨지 않는다.
//   · 한 플레이어에게 배너를 보낸 뒤 COOLDOWN_MS(3초) 안에는 다시 보내지 않는다.
//   · RRPG 차원에 처음 들어온 순간(텔레포트·접속)에는 현재 구역을 조용히 기억만 하고
//     배너를 띄우지 않는다 — 실제로 '구역을 넘어갈 때'만 알린다.
//   · 차원을 벗어나거나 시작 섬 밖이면 상태를 지운다.
//
// ── 패킷 (서버 → 클라) ──────────────────────────────────────────
//   채널: 'rrpg:zone_banner'
//   payload: { zone, title, sub, color, holdMs }
//     zone   0~4
//     title  예) '1구역 · 초원' · '안전지대 · 모험가 광장'
//     sub    예) '권장 Lv.1~4' · 'PvP 금지 · 몬스터 침입 차단'
//     color  ARGB 구역 대표색 (RRPG_World_Shared ZONES[id].color)
//     holdMs 배너를 보여 줄 시간(ms)
//
//   Rhino 규칙: var 만 · 화살표 함수/템플릿 금지 · cancel 없음.
(function () {
  'use strict'

  var TAG = '[RRPG배너] '
  var DIM = 'kubejs:rrpg'
  var CH = 'rrpg:zone_banner'
  var TICK_STEP = 5          // 5틱(0.25초)마다 구역 판정
  var DWELL_MS = 800         // 새 구역에 이만큼 머물러야 확정 (경계 왕복 스팸 방지)
  var COOLDOWN_MS = 3000     // 같은 플레이어에게 다시 보내는 최소 간격
  var HOLD_MS = 2600         // 클라이언트 배너 표시 시간

  var STATE = {}             // uuid → { zone, pending, pendingSince, lastSentAt }
  var WARNED = {}
  var tickCount = 0

  function warnOnce(key, err) {
    if (WARNED[key]) return
    WARNED[key] = true
    try { console.error(TAG + key + ' 오류: ' + err) } catch (e) {}
  }

  function world() {
    try {
      if (typeof global !== 'undefined' && global && global.RRPGWorld) return global.RRPGWorld
    } catch (e) {}
    return null
  }

  // RRPG_World_Shared_v1.js · RRPG_MeadowMushroomSpawn 과 같은 방식 (이 빌드 level.dimension 은 문자열)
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
    if (d) return d
    try { d = levelDimId(ent.getLevel()) } catch (e2) {}
    return d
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
  function playersOf(server) {
    var out = []
    if (!server) return out
    try { collectInto(server.players, out) } catch (e1) {}
    if (out.length === 0) { try { collectInto(server.getPlayers(), out) } catch (e2) {} }
    if (out.length === 0) { try { collectInto(server.getPlayerList().getPlayers(), out) } catch (e3) {} }
    return out
  }
  function isPlayerLike(x) {
    if (!x || typeof x === 'boolean') return false
    try { if (x.player === true) return true } catch (e1) {}
    try { if (x.inventory) return true } catch (e2) {}
    return false
  }

  // 현재 좌표의 구역 — 시작의 섬(1~4) · 잿빛 왕관(5~8) · 침몰한 산호 도시(9~12) 밖이면 -1
  function zoneAt(x, z) {
    var W = world()
    if (!W) return -1
    try {
      var inS = (typeof W.insideStarter === 'function') ? !!W.insideStarter(x, z, 8) : true
      var in2 = (typeof W.insideIsland2 === 'function') ? !!W.insideIsland2(x, z, 8) : false
      var in3 = (typeof W.insideIsland3 === 'function') ? !!W.insideIsland3(x, z, 8) : false
      if (!inS && !in2 && !in3) return -1
      if (typeof W.starterZoneOf === 'function') {
        var zid = Math.floor(Number(W.starterZoneOf(x, z)))
        if (isFinite(zid) && zid >= 0 && zid <= 12) return zid
      }
    } catch (e) {}
    return -1
  }

  // 구역 문구 — RRPG_World_Shared ZONES 값 + 안전지대 전용 안내
  function bannerInfo(zoneId) {
    var W = world()
    var z = null
    try {
      if (W && typeof W.zoneById === 'function') z = W.zoneById(zoneId)
    } catch (e0) { z = null }
    var zid = Number(zoneId) || 0
    var fallback = [
      { shell: '안전지대', name: '모험가 마을', lvText: '안전지대', color: (0xFFE8D9A8 | 0) },
      { shell: '1구역', name: '초원', lvText: 'Lv.1~4', color: (0xFF9BD46A | 0) },
      { shell: '2구역', name: '숲', lvText: 'Lv.5~9', color: (0xFF3E8E52 | 0) },
      { shell: '3구역', name: '어두운 숲', lvText: 'Lv.10~14', color: (0xFF7A5F3C | 0) },
      { shell: '4구역', name: '늪지', lvText: 'Lv.15~20', color: (0xFF8C7AA8 | 0) },
      { shell: '5구역', name: '붉은 사막', lvText: 'Lv.21~25', color: (0xFFE08A52 | 0) },
      { shell: '6구역', name: '얼어붙은 협곡', lvText: 'Lv.26~30', color: (0xFFBFE4F5 | 0) },
      { shell: '7구역', name: '잿빛 협곡', lvText: 'Lv.31~35', color: (0xFF7A6668 | 0) },
      { shell: '8구역', name: '심연의 성채', lvText: 'Lv.36~40', color: (0xFF8A6CE0 | 0) },
      { shell: '9구역', name: '에메랄드 산호초', lvText: 'Lv.41~45', color: (0xFF3FCF9A | 0) },
      { shell: '10구역', name: '진주만 폐허', lvText: 'Lv.46~50', color: (0xFFC6DCF2 | 0) },
      { shell: '11구역', name: '해구 균열', lvText: 'Lv.51~55', color: (0xFF515CC0 | 0) },
      { shell: '12구역', name: '아틀란티스 신전', lvText: 'Lv.56~60', color: (0xFFE0C060 | 0) }
    ]
    if (zid < 0 || zid > 12) zid = 0
    var f = fallback[zid]
    var shell = (z && z.shell) ? String(z.shell) : f.shell
    var name = (z && z.name) ? String(z.name) : f.name
    var lvText = (z && z.lvText) ? String(z.lvText) : f.lvText
    var color = (z && z.color !== undefined && z.color !== null) ? (Number(z.color) | 0) : f.color
    if (zid === 0) {
      return { zone: 0, title: shell + ' · ' + name, sub: 'PvP 금지 · 몬스터 침입 차단', color: color, holdMs: HOLD_MS }
    }
    return { zone: zid, title: shell + ' · ' + name, sub: '권장 ' + lvText, color: color, holdMs: HOLD_MS }
  }

  function sendBanner(p, zoneId) {
    var info = bannerInfo(zoneId)
    try {
      if (p && typeof p.sendData === 'function') p.sendData(CH, info)
    } catch (e) { warnOnce('send', e) }
  }

  // 한 플레이어 상태 갱신 — now(ms) 기준
  function stepPlayer(p, now) {
    if (!p || !isPlayerLike(p)) return
    try { if (typeof p.isFake === 'function' && p.isFake()) return } catch (e0) {}
    var uid = uuidStr(p)
    if (!uid) uid = String(p.name || 'player')
    var inR = entityDimId(p) === DIM
    if (!inR) {
      if (STATE[uid]) delete STATE[uid]
      return
    }
    var px = Number(p.x), pz = Number(p.z)
    if (!isFinite(px) || !isFinite(pz)) return
    var z = zoneAt(px, pz)
    if (z < 0) {
      if (STATE[uid]) delete STATE[uid]
      return
    }
    var st = STATE[uid]
    if (!st) {
      // RRPG 차원에 처음 들어온 순간 — 현재 구역을 조용히 기억하고 배너는 띄우지 않는다
      STATE[uid] = { zone: z, pending: z, pendingSince: now, lastSentAt: 0 }
      return
    }
    if (z === st.zone) {
      st.pending = z
      st.pendingSince = now
      return
    }
    if (z !== st.pending) {
      st.pending = z
      st.pendingSince = now
      return
    }
    if (now - st.pendingSince < DWELL_MS) return
    if (now - st.lastSentAt < COOLDOWN_MS) return
    st.zone = z
    st.pending = z
    st.pendingSince = now
    st.lastSentAt = now
    sendBanner(p, z)
  }

  function onTick(server) {
    tickCount++
    if (tickCount % TICK_STEP !== 0) return
    var now = Date.now()
    var players = playersOf(server)
    for (var i = 0; i < players.length; i++) {
      try { stepPlayer(players[i], now) } catch (eP) { warnOnce('player', eP) }
    }
  }

  try {
    ServerEvents.tick(function (event) {
      var server = null
      try { server = event.server } catch (e0) { server = null }
      if (!server) return
      try { onTick(server) } catch (e) { warnOnce('tick', e) }
    })
  } catch (eReg) {
    console.error(TAG + ' ServerEvents.tick 등록 실패: ' + eReg)
  }

  // QA·다른 스크립트가 읽을 수 있는 참조 (기존 global 객체의 속성만 채운다 — 새 global 키 아님)
  try {
    if (typeof global !== 'undefined' && global && global.RRPGWorld && global.RRPGWorld.srv) {
      global.RRPGWorld.srv.zoneBanner = {
        CHANNEL: CH,
        DWELL_MS: DWELL_MS,
        COOLDOWN_MS: COOLDOWN_MS,
        HOLD_MS: HOLD_MS,
        zoneAt: zoneAt,
        bannerInfo: bannerInfo,
        stepPlayer: stepPlayer,
        stateOf: function (uid) { return STATE[String(uid || '')] || null }
      }
    }
  } catch (eBridge) {}

  console.info(TAG + '로드 완료 — 구역 이동 배너 패킷 rrpg:zone_banner (경계 확정 ' + DWELL_MS + 'ms · 재전송 간격 ' + COOLDOWN_MS + 'ms)')
})()
