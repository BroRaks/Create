// kubejs/server_scripts/RpgBossMeter_Server_v1.js
// 🧮 RRPG 파티 보스 딜 미터 · 기여도 (추가 8 · 2026-12-22)
//   필요: 없음 (RRPG 차원 문자열만 사용)
//
// ── 무엇을 하나 ──────────────────────────────────────────────────
//   · RRPG 차원(kubejs:rrpg)에서 보스/정예급 몬스터에게 플레이어가 넣은 최종 피해를
//     타격마다 플레이어별로 누적한다. (EntityEvents.afterHurt = LivingDamageEvent$Post 의 최종 피해)
//   · 보스/정예 판정:
//       최대 체력 150 이상  OR
//       엔티티 태그에 boss · rrpg_boss · elite · rrpg_elite · named 중 하나  OR
//       persistentData raks_rpg_mob_kind == 'boss'  OR
//       이름표(커스텀 이름에서 'Lv.N ' 접두사 제거)에 보스 칭호 키워드
//         (보스 · 군주 · 왕 · 여왕 · 대왕 · 제왕 · 수호자 · 지배자 · 거신 · 용왕 · 마왕 · 폭군)
//     ※ 훈련 허수아비(tag rrpg_dummy)는 절대 집계하지 않는다.
//   · 보스가 죽으면(EntityEvents.death) 그 보스에게 피해를 넣은 플레이어 전원에게
//     딜량 순위 · 입힌 총 피해 · 기여도(%)를 한국어 채팅 요약으로 보낸다.
//       ══════ 보스 딜 미터 ══════
//       §f{보스} §7· 총 피해 §c12,345 §7· 3명 · 48.2초
//       1위 플레이어A — 6,000 피해 (48.6%)
//       2위 플레이어B — 4,000 피해 (32.4%)
//       3위 플레이어C — 2,345 피해 (19.0%)
//   · 보스가 죽지 않고 도망·언로드 등으로 기록이 2분 이상 갱신되지 않으면 정리한다.
//   · 저장·명령어·단축키 없음. 메모리 기록만 한다(서버 재시작 시 초기화).
//
//   Rhino 규칙: var 만 · 화살표 함수/템플릿 금지.
(function () {
  var TAG = '[보스미터]'
  var DIM = 'kubejs:rrpg'
  var BOSS_HP_MIN = 150
  var STALE_MS = 2 * 60 * 1000
  var BOSS_TAGS = ['boss', 'rrpg_boss', 'elite', 'rrpg_elite', 'named']
  var BOSS_WORDS = ['보스', '군주', '여왕', '대왕', '제왕', '수호자', '지배자', '거신', '용왕', '마왕', '폭군', '왕']

  var WARNED = {}
  function warnOnce(key, err) {
    if (WARNED[key]) return
    WARNED[key] = true
    try { console.error(TAG + ' ' + key + ' 오류: ' + err) } catch (e) {}
  }
  function safe(label, fn) {
    try { return fn() } catch (e) { warnOnce(label, e); return null }
  }
  function loadClass(name) {
    try { return Java.loadClass(name) } catch (e) { return null }
  }
  var MobCls = loadClass('net.minecraft.world.entity.Mob')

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
    try { if (x.player === true) return true } catch (e) {}
    try { if (x.inventory) return true } catch (e2) {}
    return false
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
        var a
        for (a = 0; a < n; a++) out.push(src.get(a))
        return
      }
    } catch (e1) {}
    try {
      if (src.length !== undefined) {
        var b
        for (b = 0; b < src.length; b++) out.push(src[b])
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
  function entityKey(ent) {
    if (!ent) return ''
    try {
      var id = Number(ent.getId())
      if (isFinite(id)) return 'e' + Math.floor(id)
    } catch (e0) {}
    try {
      var u = ent.getUUID()
      if (u) return 'u' + String(u)
    } catch (e1) {}
    return ''
  }
  function playerName(p) {
    try { if (p && typeof p.getName === 'function') return String(p.getName().getString()) } catch (e0) {}
    try { if (p && p.name) return String(p.name) } catch (e1) {}
    try { if (p && p.scoreboardName) return String(p.scoreboardName) } catch (e2) {}
    return '플레이어'
  }
  function tell(p, text) { try { p.tell(String(text)) } catch (e) {} }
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
  function stripLv(name) {
    var s = String(name || '')
    var m = s.match(/^Lv\.\d+\s+/)
    if (m) return s.substring(m[0].length)
    return s
  }
  function bossNameOf(ent) {
    var cur = ''
    try {
      var cn = ent.getCustomName()
      if (cn) cur = String(cn.getString())
    } catch (e0) {}
    cur = stripLv(cur)
    if (cur) return cur
    try { return String(ent.getName().getString()) } catch (e1) {}
    return '보스'
  }
  // 가상 체력 풀(보스) — 바닐라 max_health 상한 1024 때문에 실제 16,000 은 persistentData 에 있다.
  //   raks_boss_max_hp / raks_boss_hp 가 있으면 그 값을 우선한다.
  function virtualMaxHpOf(ent) {
    if (!ent) return 0
    var m = 0
    try { m = Number(ent.persistentData.getDouble('raks_boss_max_hp')) } catch (e0) { m = 0 }
    if (!(m > 0)) { try { m = Number(ent.persistentData.getInt('raks_boss_max_hp')) } catch (e1) { m = 0 } }
    if (m > 0) return m
    try { return Number(ent.getMaxHealth()) } catch (e2) {}
    return 0
  }
  function isBoss(ent) {
    if (!ent || isPlayerLike(ent)) return false
    if (hasTag(ent, 'rrpg_dummy')) return false
    var i
    for (i = 0; i < BOSS_TAGS.length; i++) if (hasTag(ent, BOSS_TAGS[i])) return true
    var kind = ''
    try { kind = String(ent.persistentData.getString('raks_rpg_mob_kind') || '') } catch (e0) {}
    if (kind === 'boss') return true
    var maxHp = virtualMaxHpOf(ent)
    if (maxHp >= BOSS_HP_MIN) return true
    var nm = ''
    try {
      var cn = ent.getCustomName()
      if (cn) nm = stripLv(String(cn.getString()))
    } catch (e2) {}
    if (nm) {
      for (i = 0; i < BOSS_WORDS.length; i++) {
        if (nm.indexOf(BOSS_WORDS[i]) >= 0) return true
      }
    }
    return false
  }
  function attackerOf(source) {
    if (!source) return null
    var a = null
    try { a = source.getEntity() } catch (e0) {}
    if (a && isPlayerLike(a)) return a
    try { a = source.getDirectEntity() } catch (e1) {}
    if (a && isPlayerLike(a)) return a
    try { a = source.player } catch (e2) {}
    if (a && isPlayerLike(a)) return a
    return null
  }
  function fmtInt(n) {
    var v = Math.round(Number(n) || 0)
    var s = String(Math.abs(v))
    var out = ''
    var i
    for (i = 0; i < s.length; i++) {
      if (i > 0 && (s.length - i) % 3 === 0) out += ','
      out += s.charAt(i)
    }
    return (v < 0 ? '-' : '') + out
  }
  function fmtPct(v) { return String(Math.round(Number(v) * 10) / 10) }

  // ── 기록 ─────────────────────────────────────────────────────────
  // RECORDS[entityKey] = { name, maxHp, total, by: { uuid: { name, dmg } }, startAt, lastAt }
  var RECORDS = {}

  function recordByKey(key) {
    if (!key) return null
    return RECORDS[key] || null
  }

  function onAfterHurt(event) {
    var target = null
    try { target = event.getEntity() } catch (e0) {}
    if (!target) return
    if (entityDimId(target) !== DIM) return
    // 보스 확정 처치용 마지막 1피해(raks_boss_finishing=1)는 딜 집계에서 제외
    try { if (Number(target.persistentData.getInt('raks_boss_finishing')) === 1) return } catch (eF) {}
    if (!isBoss(target)) return
    var dmg = 0
    try { dmg = Number(event.getDamage()) } catch (e1) { dmg = 0 }
    if (!(dmg > 0)) return
    var source = null
    try { source = event.getSource() } catch (e2) {}
    var attacker = attackerOf(source)
    if (!attacker || attacker === target) return
    if (entityDimId(attacker) !== DIM) return
    var uid = uuidStr(attacker)
    if (!uid) return
    var key = entityKey(target)
    if (!key) return
    var now = Date.now()
    var rec = RECORDS[key]
    if (!rec) {
      var srvA = null
      try { srvA = attacker.server } catch (e3a) {}
      if (!srvA) { try { srvA = attacker.getServer() } catch (e3b) {} }
      rec = { name: bossNameOf(target), maxHp: 0, total: 0, by: {}, startAt: now, lastAt: now, server: srvA }
      rec.maxHp = virtualMaxHpOf(target)
      RECORDS[key] = rec
    }
    rec.lastAt = now
    rec.total += dmg
    var row = rec.by[uid]
    if (!row) {
      row = { name: playerName(attacker), dmg: 0 }
      rec.by[uid] = row
    }
    row.name = playerName(attacker)
    row.dmg += dmg
  }

  function onDeath(event) {
    var ent = null
    try { ent = event.entity } catch (e0) {}
    if (!ent) { try { ent = event.getEntity() } catch (e1) {} }
    if (!ent || isPlayerLike(ent)) return
    if (entityDimId(ent) !== DIM) return
    var key = entityKey(ent)
    if (!key) return
    var rec = RECORDS[key]
    if (!rec) return
    delete RECORDS[key]
    if (!(rec.total > 0)) return
    // 순위 정렬
    var list = []
    var u
    for (u in rec.by) {
      if (!rec.by.hasOwnProperty(u)) continue
      var row = rec.by[u]
      if (row && row.dmg > 0) list.push({ uuid: u, name: row.name, dmg: row.dmg })
    }
    if (!list.length) return
    list.sort(function (a, b) { return b.dmg - a.dmg })
    // 참여자에게만 발송 — 온라인 플레이어 중 uuid 가 기록에 있는 사람
    var server = null
    try { server = ent.server } catch (e2) {}
    if (!server) {
      try { var lv = ent.level; if (lv && lv.server) server = lv.server } catch (e3) {}
    }
    if (!server) { try { if (rec.server) server = rec.server } catch (e4) {} }
    if (!server) return
    var online = playersOf(server)
    var durationSec = Math.max(0.1, (rec.lastAt - rec.startAt) / 1000)
    var total = rec.total
    var i, j
    for (i = 0; i < online.length; i++) {
      var p = online[i]
      if (!p || !isPlayerLike(p)) continue
      var puid = uuidStr(p)
      if (!puid || !rec.by[puid]) continue
      tell(p, '§6§l══════ 보스 딜 미터 ══════')
      tell(p, '§f' + rec.name + ' §7· 총 피해 §c' + fmtInt(total) + ' §7· ' + list.length + '명 · ' + (Math.round(durationSec * 10) / 10) + '초')
      for (j = 0; j < list.length; j++) {
        var item = list[j]
        var pct = total > 0 ? (item.dmg / total) * 100 : 0
        var rankCol = j === 0 ? '§e' : (j === 1 ? '§b' : '§7')
        tell(p, rankCol + (j + 1) + '위 §f' + item.name + ' §7— §c' + fmtInt(item.dmg) + ' 피해 §7(' + fmtPct(pct) + '%)')
      }
    }
  }

  // 오래된 기록 정리
  var tickCount = 0
  function sweep() {
    var now = Date.now()
    var k
    for (k in RECORDS) {
      if (!RECORDS.hasOwnProperty(k)) continue
      var r = RECORDS[k]
      if (!r || now - r.lastAt > STALE_MS) delete RECORDS[k]
    }
  }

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
      tickCount++
      if (tickCount % 200 !== 0) return
      safe('tick', function () { sweep() })
    })
  } catch (eReg3) { console.error(TAG + ' ServerEvents.tick 등록 실패: ' + eReg3) }

  console.info(TAG + ' 로드 완료 — RRPG 보스/정예(체력 ' + BOSS_HP_MIN + '+·보스 태그·네임드) 딜 누적 · 처치 시 순위/기여도 채팅 요약')
})()
