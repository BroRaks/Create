// kubejs/server_scripts/RpgBossDpsMeter_Server_v1.js
// ⚔️ RRPG 보스전 실시간 딜 미터기 HUD — 서버 (추가 7 · 2026-12-30)
//
// 형락님 지시(추가 10종 중 7번): "보스전 딜 미터기 (클리어 시 파티 DPS · 기여도 순위 요약)"
//   → 보스전(rrpg_boss 차원) 중 화면 우측에 실시간 딜 미터기 HUD(누적 피해 · % · DPS 순위)
//     + 처치 시 8초간 최종 딜량 요약. 클라이언트: client_scripts/RpgBossDpsMeter_Client_v1.js
//
// ── 무엇을 하나 ──────────────────────────────────────────────────
//   ① kubejs:rrpg_boss 차원에서 보스(rrpg_boss 태그 계열 — 균사체 포자 군주 · 공허의 꽃 · 강철 기사 ·
//      Cataclysm 8종 · 삼두 흑요석 드래곤)가 플레이어에게 받은 '최종 피해'를
//      EntityEvents.afterHurt(= LivingDamageEvent$Post · 방어력/저항 감소 후 getDamage)로 읽어
//      공격자(플레이어 UUID)별로 O(1) 해시 집계한다. (문자열 누적 없음 — 숫자 덧셈만)
//   ② 공격자 귀속: source.getEntity() → (플레이어가 아니면) getOwner() 사슬(투사체 · 길들인 펫 · 소환수)
//      → source.getDirectEntity() → source.player/causingEntity 순.
//   ③ 0.5초(10틱)마다 전투 중인 보스의 스냅샷을 전투 참여자 + 보스 근처(NEAR_R) 플레이어에게만
//      'raks:boss_dps' 로 보낸다:
//        { t:'live', id, name, total, sec, n, rows:'닉네임|누적피해|DPS\n...' }   (누적 피해 내림차순 · 최대 8줄)
//   ④ 보스 처치(EntityEvents.death) → { t:'end', ... } 최종 스냅샷 1회 → 클라가 8초간 결과 요약 표시.
//      채팅 요약은 보내지 않는다 — 기존 RpgBossMeter_Server_v1.js 의 채팅 요약과 겹쳐 스팸이 되지 않게.
//   ⑤ 보스가 60초 넘게 피해를 주지 않거나(전멸·시간 초과·이탈) 엔티티가 사라지면 { t:'clear', id } 후 기록 삭제.
//   ⑥ 기록은 서버 메모리만 사용(재시작 시 초기화). 저장 파일 · 명령어 · 단축키 없음.
//      다른 스크립트를 고치지 않는 독립 서버 스크립트다(startup 변경 없음 · /reload 적용).
//
// ── 보스 판정 ────────────────────────────────────────────────────
//   · 차원: kubejs:rrpg_boss 전용
//   · 태그: rrpg_boss · rrpg_boss_spore · rrpg_boss_void · rrpg_dragon_boss · rrpg_boss_knight · rrpg_boss_cataclysm 중 하나
//   · 제외: rrpg_boss_add(쫄) · rrpg_boss_minion(소환수) · rrpg_dummy(허수아비) · rrpg_zone_spawn · 플레이어
//   · 균사체 포자 군주 확정 처치용 마지막 1피해(persistentData raks_boss_finishing=1)는 집계에서 뺀다.
//
//   Rhino 규칙: var 만 · 화살표 함수/템플릿 금지 · 블록 안 var 금지 · global 새 키 대입 금지.
(function () {
  'use strict'

  var TAG = '[보스딜미터]'
  var DIM = 'kubejs:rrpg_boss'
  var CH = 'raks:boss_dps'
  var BOSS_TAGS = ['rrpg_boss', 'rrpg_boss_spore', 'rrpg_boss_void', 'rrpg_dragon_boss', 'rrpg_boss_knight', 'rrpg_boss_cataclysm']
  var EXCLUDE_TAGS = ['rrpg_boss_add', 'rrpg_boss_minion', 'rrpg_dummy', 'rrpg_zone_spawn']
  // 한국어 보스 이름 — 엔티티 타입 id 기준 (코드의 보스 정의와 같은 이름)
  var BOSS_NAMES = {
    'raks_mobs:spore_lord': '균사체 포자 군주',
    'raks_mobs:tri_obsidian_dragon': '삼두 흑요석 드래곤',
    'bosses_of_mass_destruction:void_blossom': '공허의 꽃',
    'mowziesmobs:ferrous_wroughtnaut': '강철 기사',
    'cataclysm:maledictus': '말레딕투스',
    'cataclysm:ignis': '이그니스',
    'cataclysm:scylla': '스킬라',
    'cataclysm:ender_guardian': '엔더가디언',
    'cataclysm:the_harbinger': '하빈저',
    'cataclysm:netherite_monstrosity': '네더라이트몬스트로시티',
    'cataclysm:ancient_remnant': '고대유물',
    'cataclysm:the_leviathan': '레비아탄'
  }
  var SEND_TICKS = 10          // 0.5초마다 스냅샷 전송
  var NEAR_R = 128             // 보스 근처 참여 판정 반경(블록) — 모든 보스 아레나(r≤72)를 덮는다
  var STALE_MS = 60000         // 60초 넘게 피해가 없으면 기록 정리(전멸·시간 초과·이탈)
  var MAX_ROWS = 8             // 최대 8인(스케일링 상한) — 넘으면 상위 8명만
  var DPS_MIN_SEC = 1.0        // DPS 분모 최소 1초(첫 타격 직후 폭주 방지)

  var WARNED = {}
  function warnOnce(key, err) {
    if (WARNED[key]) return
    WARNED[key] = true
    try { console.error(TAG + ' ' + key + ' 오류: ' + err) } catch (e) {}
  }
  function safe(label, fn) {
    try { return fn() } catch (e) { warnOnce(label, e); return null }
  }

  // ── 공통 도우미 ─────────────────────────────────────────────────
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
    return d
  }
  function isPlayerLike(x) {
    if (!x || typeof x === 'boolean') return false
    try { if (x.player === true) return true } catch (e) {}
    try { if (x.inventory) return true } catch (e2) {}
    return false
  }
  function collectInto(src, out) {
    if (!src) return
    try {
      var it = src.iterator()
      while (it.hasNext()) out.push(it.next())
      return
    } catch (e2) {}
    try {
      if (typeof src.size === 'function' && typeof src.get === 'function') {
        var n = Number(src.size())
        var i
        for (i = 0; i < n; i++) out.push(src.get(i))
        return
      }
    } catch (e1) {}
    try {
      if (src.length !== undefined) {
        var j
        for (j = 0; j < src.length; j++) out.push(src[j])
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
  function entityIdNum(e) {
    if (!e) return -1
    try { return Number(e.getId()) } catch (e0) {}
    try { return Number(e.id) } catch (e1) {}
    return -1
  }
  function posOf(e) {
    var x = NaN, y = NaN, z = NaN
    if (!e) return null
    try { x = Number(e.x); y = Number(e.y); z = Number(e.z) } catch (e0) {}
    if (!isFinite(x) || !isFinite(y) || !isFinite(z)) {
      try { x = Number(e.getX()); y = Number(e.getY()); z = Number(e.getZ()) } catch (e1) {}
    }
    if (!isFinite(x) || !isFinite(y) || !isFinite(z)) return null
    return { x: x, y: y, z: z }
  }
  function playerName(p) {
    try { if (p && typeof p.getName === 'function') return String(p.getName().getString()) } catch (e0) {}
    try { if (p && p.name) return String(p.name) } catch (e1) {}
    try { if (p && p.scoreboardName) return String(p.scoreboardName) } catch (e2) {}
    return '플레이어'
  }
  function hasTag(ent, tag) {
    try {
      var tags = ent.getTags()
      if (!tags) return false
      var it = tags.iterator()
      var n = 0
      while (it.hasNext() && n < 64) {
        n++
        if (String(it.next()) === tag) return true
      }
    } catch (e) {}
    return false
  }
  function typeIdOf(ent) {
    var raw = ''
    try { raw = String(ent.type) } catch (e0) {}
    if (!raw || raw.indexOf(':') < 0) { try { raw = String(ent.getType().kjs$getId()) } catch (e1) {} }
    if (!raw || raw.indexOf(':') < 0) { try { raw = String(ent.getType().location()) } catch (e2) {} }
    return raw
  }
  function stripLv(name) {
    var s = String(name === undefined || name === null ? '' : name)
    var m = s.match(/^Lv\.\d+\s+/)
    if (m) return s.substring(m[0].length)
    return s
  }
  function bossNameOf(ent) {
    var cur = ''
    try {
      var cn = ent.getCustomName()
      if (cn) cur = stripLv(String(cn.getString()))
    } catch (e0) {}
    if (cur) return cur
    var tid = typeIdOf(ent)
    if (tid && BOSS_NAMES[tid]) return BOSS_NAMES[tid]
    try {
      var nm = stripLv(String(ent.getName().getString()))
      if (nm) return nm
    } catch (e1) {}
    return '보스'
  }
  function isBossEntity(ent) {
    if (!ent || isPlayerLike(ent)) return false
    // 2027-01-01: 매 타격마다 돌던 태그 판정 — getTags()·iterator 를 태그 후보 수(최대 10번)만큼
    //   새로 만들지 않고 한 번만 순회한다. 판정 결과(제외 태그 있으면 false · 보스 태그 있으면 true)는 같다.
    var excluded = false
    var boss = false
    try {
      var set = ent.getTags()
      if (!set) return false
      var it = set.iterator()
      var n = 0
      var t = ''
      while (it.hasNext() && n < 64) {
        n++
        t = String(it.next())
        if (!excluded && EXCLUDE_TAGS.indexOf(t) >= 0) excluded = true
        if (!boss && BOSS_TAGS.indexOf(t) >= 0) boss = true
        if (excluded && boss) break
      }
    } catch (e) { return false }
    return boss && !excluded
  }
  // ── 공격자 귀속 — 플레이어 · 투사체 · 펫/소환수(getOwner 사슬) ────
  function playerFromEntity(e, depth) {
    if (!e || typeof e === 'boolean') return null
    if (isPlayerLike(e)) return e
    if (depth > 3) return null
    var o = null
    try { if (typeof e.getOwner === 'function') o = e.getOwner() } catch (eO) { o = null }
    if (o && o !== e) return playerFromEntity(o, depth + 1)
    return null
  }
  function resolveAttacker(source) {
    if (!source) return null
    var c = null
    var r = null
    try { c = source.player; if (isPlayerLike(c)) return c } catch (e0) {}
    try {
      c = source.getEntity()
      if (c) { r = playerFromEntity(c, 0); if (r) return r }
    } catch (e1) {}
    try {
      var d = source.getDirectEntity()
      if (d && d !== c) { r = playerFromEntity(d, 0); if (r) return r }
    } catch (e2) {}
    try {
      c = source.causingEntity
      if (c) { r = playerFromEntity(c, 0); if (r) return r }
    } catch (e3) {}
    return null
  }
  function isGoneEnt(ent) {
    if (!ent) return true
    try { if (typeof ent.isRemoved === 'function' && ent.isRemoved()) return true } catch (e0) {}
    try { if (typeof ent.isAlive === 'function' && !ent.isAlive()) return true } catch (e1) {}
    try {
      if (typeof ent.getHealth === 'function') {
        var h = Number(ent.getHealth())
        if (isFinite(h) && h <= 0) return true
      }
    } catch (e2) {}
    return false
  }
  function cleanField(s) {
    var t = String(s === undefined || s === null ? '' : s)
    t = t.replace(/[|\n\r]/g, ' ')
    return t
  }
  function serverOfPlayer(p) {
    if (!p) return null
    try { var s = p.server; if (s) return s } catch (e0) {}
    try { var g = p.getServer(); if (g) return g } catch (e1) {}
    return null
  }
  function serverOfEnt(ent) {
    if (!ent) return null
    try { var s = ent.server; if (s) return s } catch (e0) {}
    try { var lv = ent.level; if (lv && lv.server) return lv.server } catch (e1) {}
    return null
  }

  // ── 기록 ─────────────────────────────────────────────────────────
  // FIGHTS['e'+entityId] = { id, key, eid, ent, name, startAt, lastAt, total, by:{ uuid:{name,dmg} }, x, y, z, server }
  var FIGHTS = {}
  var NEXT_FIGHT_ID = 1
  var TICK = 0

  function onAfterHurt(event) {
    var target = null
    try { target = event.getEntity() } catch (e0) {}
    if (!target) { try { target = event.entity } catch (e0b) {} }
    if (!target || isPlayerLike(target)) return
    if (entityDimId(target) !== DIM) return
    if (!isBossEntity(target)) return
    // 균사체 포자 군주 확정 처치용 마지막 1피해는 집계 제외
    try { if (Number(target.persistentData.getInt('raks_boss_finishing')) === 1) return } catch (eF) {}
    var dmg = 0
    try { dmg = Number(event.getDamage()) } catch (e1) { dmg = 0 }
    if (!isFinite(dmg) || !(dmg > 0)) return
    var source = null
    try { source = event.getSource() } catch (e2) {}
    if (!source) { try { source = event.source } catch (e2b) {} }
    var attacker = resolveAttacker(source)
    if (!attacker || attacker === target) return
    var uid = uuidStr(attacker)
    if (!uid) return
    var eid = entityIdNum(target)
    if (!(eid >= 0)) return
    var key = 'e' + eid
    var now = Date.now()
    var rec = FIGHTS[key]
    if (!rec) {
      rec = {
        id: NEXT_FIGHT_ID, key: key, eid: eid, ent: target, name: bossNameOf(target),
        startAt: now, lastAt: now, total: 0, by: {}, x: 0, y: 0, z: 0,
        server: serverOfPlayer(attacker) || serverOfEnt(target)
      }
      NEXT_FIGHT_ID++
      var p0 = posOf(target)
      if (p0) { rec.x = p0.x; rec.y = p0.y; rec.z = p0.z }
      FIGHTS[key] = rec
    }
    var pos = posOf(target)
    if (pos) { rec.x = pos.x; rec.y = pos.y; rec.z = pos.z }
    rec.lastAt = now
    rec.total += dmg
    var row = rec.by[uid]
    if (!row) { row = { name: '', dmg: 0 }; rec.by[uid] = row }
    row.name = playerName(attacker)
    row.dmg += dmg
  }

  // 누적 피해 내림차순 → '닉네임|피해|DPS' 줄들
  function buildRows(rec, now) {
    var list = []
    var u
    for (u in rec.by) {
      if (!Object.prototype.hasOwnProperty.call(rec.by, u)) continue
      var r = rec.by[u]
      if (r && r.dmg > 0) list.push({ name: r.name, dmg: r.dmg })
    }
    list.sort(function (a, b) { return b.dmg - a.dmg })
    var elapsed = (now - rec.startAt) / 1000
    if (!(elapsed > 0.1)) elapsed = 0.1
    var denom = elapsed > DPS_MIN_SEC ? elapsed : DPS_MIN_SEC
    var out = []
    var lim = list.length < MAX_ROWS ? list.length : MAX_ROWS
    var i
    for (i = 0; i < lim; i++) {
      var it = list[i]
      out.push(cleanField(it.name) + '|' + Math.round(it.dmg) + '|' + Math.round(it.dmg / denom))
    }
    return { rows: out.join('\n'), n: list.length, sec: elapsed }
  }

  function hasParticipant(rec, uid) {
    if (!uid) return false
    return Object.prototype.hasOwnProperty.call(rec.by, uid)
  }
  function nearRec(rec, p) {
    var pos = posOf(p)
    if (!pos) return false
    var dx = pos.x - rec.x
    var dz = pos.z - rec.z
    return (dx * dx + dz * dz) <= (NEAR_R * NEAR_R)
  }
  function sendPacket(p, payload) {
    try { p.sendData(CH, payload); return true } catch (eS) { warnOnce('send', eS); return false }
  }
  // kind 'live'/'clear': 보스 차원 + (참여자 또는 보스 근처) · 'end': 참여자(차원 무관) + 보스 차원 근처
  function sendSnapshot(players, rec, payload, kind) {
    var i
    for (i = 0; i < players.length; i++) {
      var p = players[i]
      if (!p || !isPlayerLike(p)) continue
      var uid = uuidStr(p)
      var part = hasParticipant(rec, uid)
      var inDim = entityDimId(p) === DIM
      var ok = false
      if (kind === 'end') ok = part || (inDim && nearRec(rec, p))
      else ok = inDim && (part || nearRec(rec, p))
      if (!ok) continue
      sendPacket(p, payload)
    }
  }

  function broadcast(server) {
    var now = Date.now()
    var keys = []
    var k
    for (k in FIGHTS) { if (Object.prototype.hasOwnProperty.call(FIGHTS, k)) keys.push(k) }
    if (keys.length === 0) return
    var players = playersOf(server)
    if (players.length === 0) return
    var fi
    for (fi = 0; fi < keys.length; fi++) {
      var key = keys[fi]
      var rec = FIGHTS[key]
      if (!rec) continue
      if (now - rec.lastAt > STALE_MS || isGoneEnt(rec.ent)) {
        sendSnapshot(players, rec, { t: 'clear', id: rec.id }, 'clear')
        delete FIGHTS[key]
        continue
      }
      var pos = posOf(rec.ent)
      if (pos) { rec.x = pos.x; rec.y = pos.y; rec.z = pos.z }
      var info = buildRows(rec, now)
      if (!(info.n > 0)) continue
      var payload = {
        t: 'live', id: rec.id, name: rec.name,
        total: Math.round(rec.total),
        sec: Math.round(info.sec * 10) / 10,
        n: info.n,
        rows: info.rows
      }
      sendSnapshot(players, rec, payload, 'live')
    }
  }

  function onDeath(event) {
    var ent = null
    try { ent = event.entity } catch (e0) {}
    if (!ent) { try { ent = event.getEntity() } catch (e1) {} }
    if (!ent || isPlayerLike(ent)) return
    if (entityDimId(ent) !== DIM) return
    var eid = entityIdNum(ent)
    if (!(eid >= 0)) return
    var key = 'e' + eid
    var rec = FIGHTS[key]
    if (!rec) return
    delete FIGHTS[key]
    if (!(rec.total > 0)) return
    var now = Date.now()
    var info = buildRows(rec, now)
    if (!(info.n > 0)) return
    var server = serverOfEnt(ent) || rec.server
    if (!server) return
    var payload = {
      t: 'end', id: rec.id, name: rec.name,
      total: Math.round(rec.total),
      sec: Math.round(info.sec * 10) / 10,
      n: info.n,
      rows: info.rows
    }
    sendSnapshot(playersOf(server), rec, payload, 'end')

    // 🏆 5번 보스 처치 기록판(2027-01-01) — 딜 미터기의 처치 요약(누적 피해·경과·참가자·보스 엔티티)을 그대로
    //   RpgBossRecord_Server_v1.js 에 넘겨 최단 시간 · 최고 DPS · 최근 5건 기록을 자동 갱신한다.
    //   (기록 서버가 없거나 오류가 나도 딜 미터기 동작에는 영향 없음 — safe() 가 삼킨다)
    safe('record', function () {
      var host = (typeof global !== 'undefined' && global) ? global.RpgBossSpore : null
      var RR = (host && host.recordSrv) ? host.recordSrv : null
      var list = []
      var u = ''
      var rr = null
      if (!RR || typeof RR.onBossCleared !== 'function') return
      for (u in rec.by) {
        if (!Object.prototype.hasOwnProperty.call(rec.by, u)) continue
        rr = rec.by[u]
        if (!rr || !(rr.dmg > 0)) continue
        list.push({ uid: u, name: rr.name, dmg: rr.dmg })
      }
      RR.onBossCleared({
        server: server, ent: ent, typeId: typeIdOf(ent), name: rec.name,
        x: rec.x, y: rec.y, z: rec.z,
        sec: info.sec, total: rec.total, n: info.n,
        participants: list, players: playersOf(server), now: now
      })
    })
  }

  // ── 이벤트 등록 ──────────────────────────────────────────────────
  try {
    EntityEvents.afterHurt(function (event) {
      safe('afterHurt', function () { onAfterHurt(event) })
    })
  } catch (eReg1) { console.error(TAG + ' EntityEvents.afterHurt 등록 실패: ' + eReg1) }

  try {
    EntityEvents.death(function (event) {
      safe('death', function () { onDeath(event) })
    })
  } catch (eReg2) { console.error(TAG + ' EntityEvents.death 등록 실패: ' + eReg2) }

  try {
    ServerEvents.tick(function (event) {
      TICK++
      if (TICK % SEND_TICKS !== 0) return
      var server = null
      try { server = event.server } catch (e0) {}
      safe('tick', function () { broadcast(server) })
    })
  } catch (eReg3) { console.error(TAG + ' ServerEvents.tick 등록 실패: ' + eReg3) }

  console.info(TAG + ' 로드 완료 — rrpg_boss 차원 보스(rrpg_boss 태그 계열) 실시간 딜 누적 · 0.5초마다 raks:boss_dps 스냅샷 · 처치 시 최종 요약 · 60초 정리')
})()
