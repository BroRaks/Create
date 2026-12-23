// kubejs/server_scripts/RRPG_DeathRespawn_Server_v1.js
// ☠️ RRPG 사망 · 부활 동선 (v1 · 2026-12-22)
//
// ── 무엇을 하나 ──────────────────────────────────────────────────
//   RRPG 차원(kubejs:rrpg)에서 플레이어가 죽으면, 침대나 기본 월드(오버월드)로 튕기지 않고
//   RRPG 시작 안전지대 「모험가 마을」(-1000, 65, 540 · RRPG_World_Shared STARTER.village — 서남쪽 외해 안전구역 섬 중앙 광장)으로
//   즉시 복귀·부활한다.
//     1) LivingDeathEvent — RRPG 차원에서 죽은 플레이어를 기억한다
//        (메모리 PENDING + persistentData rrpg_death_pending/pos).
//     2) PlayerRespawnPositionEvent — 바닐라가 부활 좌표를 계산한 뒤 새 플레이어를 만들기 전에
//        DimensionTransition 을 RRPG 광장(같은 차원 kubejs:rrpg · y=65 · yaw 0)으로 바꿔 끼운다.
//        → 침대/리스폰 정박기/기본 월드 스폰을 거치지 않고 바로 RRPG 광장에서 부활한다.
//        (원래 오버월드 침대 리스폰 지점은 그대로 보존되어, 생활 월드에서 죽을 때는 침대로 돌아간다.)
//     3) PlayerEvents.respawned — 안전망. 이벤트가 어떤 이유로든 기본 월드로 부활시켰다면
//        RRPG 광장으로 텔레포트하고 "모험가 광장에서 부활했어요." 안내를 띄운다.
//     4) PlayerEvents.loggedIn — 죽은 화면에서 접속을 끊었다가 다시 들어온 경우에도
//        남아 있는 사망 표식을 정리하고 RRPG 광장으로 돌려보낸다.
//
// ── 기존 규칙 유지 ───────────────────────────────────────────────
//   · 인벤토리·장비 드롭/무덤(Gravestone)·강화·각인·스탯 등 다른 스크립트의 사망 동작은
//     건드리지 않는다 — 부활 위치·차원만 바꾼다.
//   · RRPG_Server_v1.js 의 공허 구제(y<20 → 광장)와 별개로 동작하며 충돌하지 않는다.
//     (사망한 플레이어는 광장 좌표로 돌아오므로 공허 구제 대상이 아니다.)
//   · 생활 월드·다른 차원에서의 사망은 전혀 건드리지 않는다.
//
// ── Rhino 규칙 ──────────────────────────────────────────────────
//   var 만 · 화살표 함수/템플릿 금지 · 이벤트 핸들러 오류는 warnOnce 로 1회만 기록.
(function () {
  'use strict'

  var TAG = '[RRPG부활] '
  var DIM = 'kubejs:rrpg'
  var K_PENDING = 'rrpg_death_pending'
  var K_POS = 'rrpg_death_pos'
  var PENDING = {}     // uuid → { at, x, y, z }
  var WARNED = {}
  var MESSAGED = {}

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

  // 중앙 광장(스폰) 좌표 — RRPG_Server_v1.js 의 /rrpg 텔레포트와 같은 값 (village.x + 0.5, TOP_Y + 1, village.z + 0.5)
  //   안전구역 섬(모험가 마을) 중앙 광장 = 분수·기둥 없는 평지 (스폰 반경 5블록 완전 개방)
  function plazaSpot() {
    var x = -999.5, y = 65, z = 540.5
    var W = world()
    try {
      if (W && W.STARTER && W.STARTER.village) {
        x = Number(W.STARTER.village.x) + 0.5
        z = Number(W.STARTER.village.z) + 0.5
      }
      if (W && W.TOP_Y !== undefined && isFinite(Number(W.TOP_Y))) y = Number(W.TOP_Y) + 1
    } catch (e) {}
    return { x: x, y: y, z: z }
  }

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
  function playerName(p) {
    try { if (p && typeof p.getName === 'function') return String(p.getName().getString()) } catch (e0) {}
    try { if (p && p.username) return String(p.username) } catch (e1) {}
    try { if (p && p.name) return String(p.name) } catch (e2) {}
    return ''
  }
  function entityOf(event) {
    var e = null
    try { e = event.getEntity() } catch (e0) { e = null }
    if (!e) { try { e = event.entity } catch (e1) { e = null } }
    if (!e) { try { e = event.player } catch (e2) { e = null } }
    return e
  }
  function savePending(p, uid, x, y, z) {
    PENDING[uid] = { at: Date.now(), x: x, y: y, z: z }
    try { p.persistentData.putString(K_PENDING, '1') } catch (e0) {}
    try {
      if (isFinite(x) && isFinite(y) && isFinite(z)) {
        p.persistentData.putString(K_POS, String(Math.round(x * 100) / 100) + '|' + String(Math.round(y * 100) / 100) + '|' + String(Math.round(z * 100) / 100))
      }
    } catch (e1) {}
  }
  function hasPending(p, uid) {
    if (uid && PENDING[uid]) return true
    try { if (String(p.persistentData.getString(K_PENDING) || '') === '1') return true } catch (e0) {}
    return false
  }
  function clearPending(p, uid) {
    if (uid) delete PENDING[uid]
    if (!p) return
    try { p.persistentData.putString(K_PENDING, '') } catch (e0) {}
    try { p.persistentData.putString(K_POS, '') } catch (e1) {}
  }

  // ── 차원 · 전환 객체 ────────────────────────────────────────────
  function loadClass(name) {
    try { return Java.loadClass(name) } catch (e) { return null }
  }
  var DimensionTransitionCl = loadClass('net.minecraft.world.level.portal.DimensionTransition')
  var Vec3Cl = loadClass('net.minecraft.world.phys.Vec3')

  function findRrpgLevel(server, hint) {
    if (!server) return null
    try {
      if (hint && entityDimId(hint) === DIM && hint.level) return hint.level
    } catch (e0) {}
    try {
      if (Array.isArray(server.levels)) {
        for (var a = 0; a < server.levels.length; a++) {
          if (levelDimId(server.levels[a]) === DIM) return server.levels[a]
        }
      }
    } catch (e1) {}
    try {
      if (typeof server.getAllLevels === 'function') {
        var it = server.getAllLevels().iterator()
        var guard = 0
        while (it.hasNext() && guard < 16) {
          guard++
          var lv = it.next()
          if (levelDimId(lv) === DIM) return lv
        }
      }
    } catch (e2) {}
    try {
      var got = server.getLevel(DIM)
      if (got) return got
    } catch (e3) {}
    return null
  }

  // DimensionTransition(ServerLevel, Vec3 pos, Vec3 speed, yRot, xRot, missingRespawnBlock, post)
  function buildPlazaTransition(original, level, player) {
    if (!DimensionTransitionCl || !Vec3Cl || !level) return null
    var spot = plazaSpot()
    var post = null
    try { if (original && typeof original.postDimensionTransition === 'function') post = original.postDimensionTransition() } catch (e0) { post = null }
    if (!post) { try { post = DimensionTransitionCl.DO_NOTHING } catch (e1) { post = null } }
    var pos = null, zero = null
    try { pos = new Vec3Cl(spot.x, spot.y, spot.z) } catch (e2) { pos = null }
    if (!pos) return null
    try { zero = new Vec3Cl(0, 0, 0) } catch (e3) { zero = null }
    if (!zero) { try { zero = Vec3Cl.ZERO } catch (e4) { zero = pos } }
    try {
      return new DimensionTransitionCl(level, pos, zero, 0.0, 0.0, false, post)
    } catch (e5) {}
    try {
      // 6인자 생성자도 missingRespawnBlock=false 로 위임한다 (1.21.1)
      return new DimensionTransitionCl(level, pos, zero, 0.0, 0.0, post)
    } catch (e6) {}
    return null
  }

  // ── 1) 사망 기록 (RRPG 차원만) ───────────────────────────────────
  function onLivingDeath(event) {
    var ent = entityOf(event)
    if (!ent || !isPlayerLike(ent)) return
    if (entityDimId(ent) !== DIM) return
    var uid = uuidStr(ent)
    var x = NaN, y = NaN, z = NaN
    try { x = Number(ent.x); y = Number(ent.y); z = Number(ent.z) } catch (e0) {}
    savePending(ent, uid, x, y, z)
    try { MESSAGED[uid] = 0 } catch (e1) {}
  }

  // ── 2) 부활 좌표 교체 — 침대/기본 월드 대신 RRPG 광장 ─────────────
  function onRespawnPosition(event) {
    var old = null
    try { old = event.getEntity() } catch (e0) { old = null }
    if (!old) { try { old = event.entity } catch (e1) { old = null } }
    if (!old) return
    var uid = uuidStr(old)
    var diedInRrpg = hasPending(old, uid) || entityDimId(old) === DIM
    if (!diedInRrpg) return
    var server = null
    try { server = old.server } catch (e2) { server = null }
    var level = findRrpgLevel(server, old)
    if (!level) { warnOnce('level', 'RRPG 차원 ServerLevel 을 찾지 못했습니다'); return }
    var dt = null
    try { dt = event.getDimensionTransition() } catch (e3) { dt = null }
    var replacement = buildPlazaTransition(dt, level, old)
    if (!replacement) { warnOnce('transition', 'DimensionTransition 생성 실패'); return }
    try { event.setDimensionTransition(replacement) } catch (e4) { warnOnce('setTransition', e4); return }
    try { if (typeof event.setRespawnLevel === 'function') event.setRespawnLevel(level.dimension()) } catch (e5) {}
  }

  // ── 3) 부활 후 안전망 — RRPG 광장이 아니면 즉시 이동 ───────────────
  function moveToPlaza(p) {
    if (!p) return false
    var spot = plazaSpot()
    var name = playerName(p)
    var ok = false
    var server = null
    try { server = p.server } catch (e0) { server = null }
    if (server && name && typeof server.runCommandSilent === 'function') {
      try {
        server.runCommandSilent('execute in ' + DIM + ' run tp ' + name + ' ' +
          (Math.round(spot.x * 100) / 100) + ' ' + (Math.round(spot.y * 1000) / 1000) + ' ' +
          (Math.round(spot.z * 100) / 100) + ' 0 0')
        ok = true
      } catch (e1) { warnOnce('tp', e1) }
    }
    if (!ok) {
      try {
        var level = findRrpgLevel(server, p)
        if (level && typeof p.teleportTo === 'function') {
          p.teleportTo(level, spot.x, spot.y, spot.z, 0, 0)
          ok = true
        }
      } catch (e2) { warnOnce('tp2', e2) }
    }
    return ok
  }

  function notifyOnce(p, uid) {
    var now = Date.now()
    if (MESSAGED[uid] && now - MESSAGED[uid] < 1500) return
    MESSAGED[uid] = now
    try { if (p && typeof p.tell === 'function') p.tell('§b[RRPG] 안전구역 마을 중앙 광장에서 부활했어요.') } catch (e) {}
  }

  function onRespawned(event) {
    var p = entityOf(event)
    if (!p || !isPlayerLike(p)) return
    var uid = uuidStr(p)
    if (!hasPending(p, uid)) return
    clearPending(p, uid)
    if (entityDimId(p) !== DIM) {
      if (!moveToPlaza(p)) warnOnce('respawn_tp', '부활 후 광장 이동 실패')
    }
    notifyOnce(p, uid)
  }

  // ── 4) 죽은 화면에서 끊고 재접속한 경우 ─────────────────────────────
  function onLoggedIn(event) {
    var p = entityOf(event)
    if (!p || !isPlayerLike(p)) return
    var uid = uuidStr(p)
    if (!hasPending(p, uid)) return
    clearPending(p, uid)
    if (entityDimId(p) !== DIM) moveToPlaza(p)
    notifyOnce(p, uid)
  }

  // ── 이벤트 등록 ──────────────────────────────────────────────────
  function registerNative(className, label, fn) {
    try {
      if (typeof NativeEvents === 'undefined' || !NativeEvents || typeof NativeEvents.onEvent !== 'function') {
        warnOnce('native_' + label, 'NativeEvents 없음')
        return false
      }
      NativeEvents.onEvent(className, function (event) {
        try { fn(event) } catch (e) { warnOnce(label, e) }
      })
      return true
    } catch (eReg) {
      warnOnce('reg_' + label, eReg)
      return false
    }
  }
  registerNative('net.neoforged.neoforge.event.entity.living.LivingDeathEvent', 'death', onLivingDeath)
  registerNative('net.neoforged.neoforge.event.entity.player.PlayerRespawnPositionEvent', 'respawn_pos', onRespawnPosition)

  try {
    if (PlayerEvents && typeof PlayerEvents.respawned === 'function') {
      PlayerEvents.respawned(function (event) {
        try { onRespawned(event) } catch (e) { warnOnce('respawned', e) }
      })
    }
  } catch (eReg1) { warnOnce('reg_respawned', eReg1) }
  try {
    if (PlayerEvents && typeof PlayerEvents.loggedIn === 'function') {
      PlayerEvents.loggedIn(function (event) {
        try { onLoggedIn(event) } catch (e) { warnOnce('loggedIn', e) }
      })
    }
  } catch (eReg2) { warnOnce('reg_loggedIn', eReg2) }

  // QA·다른 스크립트가 읽을 수 있는 참조 (기존 global 객체의 속성만 채운다)
  try {
    if (typeof global !== 'undefined' && global && global.RRPGWorld && global.RRPGWorld.srv) {
      global.RRPGWorld.srv.deathRespawn = {
        plazaSpot: plazaSpot,
        hasPending: hasPending,
        clearPending: clearPending,
        pendingOf: function (uid) { return PENDING[String(uid || '')] || null }
      }
    }
  } catch (eBridge) {}

  console.info(TAG + '로드 완료 — RRPG 차원 사망 → 안전구역 마을 중앙 광장 즉시 부활 (침대·기본 월드 스폰 경유 없음)')
})()
