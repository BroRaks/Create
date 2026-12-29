// kubejs/server_scripts/RRPG_Portal_Server_v1.js
// 🔮 RRPG 시작 섬 — 지도 상태 · 빠른 이동(워프) · 길 안내 · 방문 기록 · 모험가 포탈 (v1 · 2026-12-20 v7 4구역: 초원·숲·어두운 숲·늪지 + 늪지 보스 텔포진)
//
// ── 하는 일 ───────────────────────────────────────────────────
//   1) 단일 섬(시작의 섬 · 자연형 4구역) — 다른 대륙 섬 · 포탈 사슬은 제거했다. 'starter' 는 항상 해금.
//   2) 방문 기록 : RRPG 차원에서 20틱마다 확인 — 7개 POI(마을·포탈·구역 사냥터 4 · 늪지 보스 텔포진 1) 반경 14블록 안이면
//      player persistentData 'rrpg_visited_pois' (CSV) 에 기록한다. 지도 팝업의 [이동] 은
//      마을(모험가 광장) 또는 한 번 방문한 장소에서만 열린다.
//   3) 지도 동작 (클라 → 서버 rrpg:map_act):
//        open / refresh
//        warp(poi) — 마을 또는 방문한 장소로 워프 (미방문 사냥터는 거부 + 안내)
//        nav(poi) — 길 안내 시작 / nav_stop — 중지
//   4) 길 안내 : 목표까지 반경 6블록 도착 판정(20틱마다) → 도착 시 완료 알림만 보낸다.
//      · 방향·거리 표시는 클라 HUD 3D 위치 핑(RRPG_NavPing_Client_v1.js)이 담당.
//      · 다른 차원으로 나가면 저장된 길 안내를 자동 해제하고 상태를 다시 보낸다.
//   5) 모험가 포탈 : 광장 동쪽 출구(모험가 포탈 좌표)의 뾰족 돌벽돌 우클릭 → 광장 중앙으로 귀환.
//   6) 명령어 : /대륙지도 · /RRPG지도 · /rrpg지도 — 시작 섬 지도 UI 열기
//               /RRPG포탈 초기화 — OP(권한 2) 전용 · 방문 기록 초기화
//
//   섬 생성은 RRPG_Server_v1.js 가 한다. 이 파일은 global.RRPGWorld.srv.ensureStarter 로 확인한다.
(function () {
  var W = (typeof global !== 'undefined' && global && global.RRPGWorld) ? global.RRPGWorld : null
  if (!W) {
    console.error('[RRPG포탈] kubejs/startup_scripts/RRPG_World_Shared_v1.js 가 없습니다. 파일을 넣고 게임을 "재시작"하세요.')
    return
  }
  var TAG = '[RRPG포탈] '
  var DIM = W.DIM
  var SRV = W.srv
  var UNLOCK_KEY = W.UNLOCK_KEY
  var VISITED_KEY = W.VISITED_KEY
  var NAV_KEY = W.NAV_KEY
  var NAV_DONE_R = W.NAV_DONE_R
  var RET_KEY = 'rrpg_return_pos'
  var VISIT_R = 14

  var WARNED = {}
  var NAV_TICK_FALLBACK = 0

  function warnOnce(key, err) {
    if (WARNED[key]) return
    WARNED[key] = true
    try { console.error(TAG + key + ' 오류: ' + err) } catch (e) {}
  }

  // ══════════════════════════════════════════════════════════════
  // 1) 기본 도우미
  // ══════════════════════════════════════════════════════════════
  function dimString(obj) {
    if (obj == null) return ''
    try {
      var dl = obj.level
      if (dl) {
        var d0 = dl.dimension
        if (d0 !== undefined && d0 !== null) { var s0 = String(d0); if (s0 && s0 !== 'undefined') return s0 }
      }
    } catch (e0) {}
    try { var d1 = obj.dimension; if (d1 !== undefined && d1 !== null) { var s1 = String(d1); if (s1 && s1 !== 'undefined') return s1 } } catch (e1) {}
    try { var lv = obj.getLevel(); if (lv) { var d2 = lv.dimension; if (d2 !== undefined && d2 !== null) { var s2 = String(d2); if (s2 && s2 !== 'undefined') return s2 } } } catch (e2) {}
    return ''
  }
  function playerName(p) {
    try { var n = String(p.username); if (n && n !== 'undefined') return n } catch (e0) {}
    try { var n2 = String(p.getUsername()); if (n2 && n2 !== 'undefined') return n2 } catch (e1) {}
    return '@p'
  }
  function tell(p, text) { try { if (p) p.tell(text) } catch (e) {} }
  function actionBar(p, text) {
    try {
      var comp = text
      try { if (typeof Text !== 'undefined' && Text && Text.of) comp = Text.of(String(text)) } catch (e0) {}
      if (typeof p.displayClientMessage === 'function') p.displayClientMessage(comp, true)
      else if (typeof p.tell === 'function') p.tell(comp)
    } catch (e1) {}
  }
  function yawOf(e) {
    try { if (typeof e.getYRot === 'function') { var v = Number(e.getYRot()); if (isFinite(v)) return v } } catch (e0) {}
    try { var v2 = Number(e.yRot); if (isFinite(v2)) return v2 } catch (e1) {}
    return 0
  }
  function pitchOf(e) {
    try { if (typeof e.getXRot === 'function') { var v = Number(e.getXRot()); if (isFinite(v)) return v } } catch (e0) {}
    try { var v2 = Number(e.xRot); if (isFinite(v2)) return v2 } catch (e1) {}
    return 0
  }
  function fmt(v) {
    var n = Number(v)
    if (!isFinite(n)) return '0'
    var r = Math.round(n * 1000) / 1000
    return r === 0 ? '0' : String(r)
  }
  // 2026-12-29 형락님 승인 수정([5곳도 같이 수정]):
  //   서버의 Player.playSound(...)는 내부적으로 level.playSound(except=this, ...)라 본인에게는 안 들리고
  //   주변 사람에게만 들린다 → 본인 전용 playNotifySound로만 재생한다(다른 사람에게는 들리지 않음).
  var PORTAL_SND_EV_CLS = null, PORTAL_SND_SRC_CLS = null, PORTAL_SND_RL_CLS = null
  function portalSoundEventOf(id) {
    try {
      if (!PORTAL_SND_EV_CLS) PORTAL_SND_EV_CLS = Java.loadClass('net.minecraft.sounds.SoundEvent')
      if (!PORTAL_SND_RL_CLS) PORTAL_SND_RL_CLS = Java.loadClass('net.minecraft.resources.ResourceLocation')
      return PORTAL_SND_EV_CLS.createVariableRangeEvent(PORTAL_SND_RL_CLS.parse(String(id)))
    } catch (e0) { return null }
  }
  function playSound(p, id, vol, pitch) {
    if (!p) return false
    try {
      if (!PORTAL_SND_SRC_CLS) PORTAL_SND_SRC_CLS = Java.loadClass('net.minecraft.sounds.SoundSource')
      var ev = portalSoundEventOf(id)
      if (ev !== null && typeof p.playNotifySound === 'function') {
        p.playNotifySound(ev, PORTAL_SND_SRC_CLS.PLAYERS, Number(vol), Number(pitch))
        return true
      }
    } catch (e1) {}
    return false
  }

  // ══════════════════════════════════════════════════════════════
  // 2) 방문 기록 · 길 안내 저장
  // ══════════════════════════════════════════════════════════════
  function visitedOf(p) {
    var csv = ''
    try { csv = String(p.persistentData.getString(VISITED_KEY) || '') } catch (e) { csv = '' }
    return W.parseVisited(csv)
  }
  function saveVisited(p, map) {
    try { p.persistentData.putString(VISITED_KEY, W.visitedCsv(map)) } catch (e) {}
  }
  function readNav(p) {
    var raw = ''
    try { raw = String(p.persistentData.getString(NAV_KEY) || '') } catch (e) { return null }
    if (!raw) return null
    var parts = raw.split('|')
    if (parts.length < 4) return null
    var id = parts[0]
    var x = Number(parts[1]), z = Number(parts[2])
    var name = parts.slice(3).join('|')
    if (!isFinite(x) || !isFinite(z)) return null
    return { poi: id, x: x, z: z, name: name || '목표' }
  }
  function writeNav(p, nav) {
    try {
      if (!nav) { p.persistentData.putString(NAV_KEY, ''); return }
      p.persistentData.putString(NAV_KEY, String(nav.poi) + '|' + fmt(nav.x) + '|' + fmt(nav.z) + '|' + String(nav.name))
    } catch (e) {}
  }

  // ══════════════════════════════════════════════════════════════
  // 3) 상태 패킷 (서버 → 클라 rrpg:map_state)
  // ══════════════════════════════════════════════════════════════
  function starterBuilt(server) {
    try {
      if (typeof SRV.isIslandBuilt === 'function') return !!SRV.isIslandBuilt(server, W.STARTER_ID)
    } catch (e0) {}
    try { return String(server.persistentData.getString(W.STARTER_BUILT_KEY) || '') === '1' } catch (e1) { return false }
  }
  function islandBuilt(server, id) {
    if (!server) return false
    var sid = String(id || '')
    if (sid === W.STARTER_ID) return starterBuilt(server)
    try {
      if (typeof SRV.isIslandBuilt === 'function') return !!SRV.isIslandBuilt(server, id)
    } catch (e0) {}
    try {
      if (sid === 'island3') return String(server.persistentData.getString(W.STARTER_BUILT_KEY3 || 'rrpg_built_i3_v3') || '') === '1'
      return String(server.persistentData.getString(W.STARTER_BUILT_KEY2 || 'rrpg_built_i2_v3') || '') === '1'
    } catch (e1) { return false }
  }
  function ensureIslandBuilt(server, id) {
    if (!server) return false
    if (islandBuilt(server, id)) return true
    if (String(id || '') === W.STARTER_ID) return ensureStarterBuilt(server)
    try {
      if (typeof SRV.ensureIsland === 'function') return !!SRV.ensureIsland(server, id)
    } catch (e0) {}
    return false
  }
  function sendState(p, extra) {
    if (!p) return
    var ex = extra || {}
    var visited = visitedOf(p)
    var vc = W.visitedCsv(visited)
    var builtCsv = ''
    try {
      var bl = []
      for (var bi = 0; bi < W.ISLANDS.length; bi++) {
        if (islandBuilt(p.server, W.ISLANDS[bi].id)) bl.push(W.ISLANDS[bi].id)
      }
      builtCsv = bl.join(',')
    } catch (eB) {}
    var px = 0, py = 0, pz = 0, yaw = 0
    try { px = Number(p.x); py = Number(p.y); pz = Number(p.z); yaw = yawOf(p) } catch (eP) {}
    var cur = ''
    try {
      var curIsl = W.islandAt(px, pz, 1)
      if (curIsl) cur = curIsl.id
    } catch (eC) {}
    var zone = 0
    try { zone = W.starterZoneOf(px, pz) } catch (eZ) {}
    var nav = readNav(p)
    var data = {
      ver: W.VERSION,
      open: ex.open ? 1 : 0,
      msg: String(ex.msg === undefined || ex.msg === null ? '' : ex.msg),
      msgOk: ex.msgOk === false ? 0 : 1,
      dim: dimString(p),
      unlocked: W.unlockedCsv(W.parseUnlocked(W.STARTER_ID)),
      built: builtCsv,
      visited: vc,
      zone: zone,
      px: px, py: py, pz: pz, yaw: yaw,
      cur: cur,
      nav: nav ? nav.poi : '',
      navX: nav ? nav.x : 0,
      navZ: nav ? nav.z : 0,
      navName: nav ? nav.name : ''
    }
    try { p.sendData('rrpg:map_state', data) } catch (eS) { console.error(TAG + '상태 전송 실패: ' + eS) }
  }

  // ══════════════════════════════════════════════════════════════
  // 4) 빠른 이동(워프) · 모험가 포탈
  // ══════════════════════════════════════════════════════════════
  function saveReturnIfNeeded(p) {
    if (dimString(p) === DIM) return
    try {
      var px = Number(p.x), py = Number(p.y), pz = Number(p.z)
      if (!isFinite(px)) px = 0
      if (!isFinite(py)) py = 64
      if (!isFinite(pz)) pz = 0
      var dimId = dimString(p) || 'minecraft:overworld'
      p.persistentData.putString(RET_KEY, dimId + '|' + fmt(px) + '|' + fmt(py) + '|' + fmt(pz) + '|' + fmt(yawOf(p)) + '|' + fmt(pitchOf(p)))
    } catch (e) {}
  }
  function ensureStarterBuilt(server) {
    if (!server) return false
    if (starterBuilt(server)) return true
    try {
      if (typeof SRV.ensureStarter === 'function') return !!SRV.ensureStarter(server)
    } catch (e0) {}
    return false
  }
  function poiArgId(arg) {
    var a = String(arg || '').replace(/^\s+|\s+$/g, '')
    if (!a) return ''
    if (W.poiById(a)) return a
    if (W.poiById(W.STARTER_ID + ':' + a)) return W.STARTER_ID + ':' + a
    for (var ii = 0; ii < W.ISLANDS.length; ii++) {
      var pid2 = W.ISLANDS[ii].id + ':' + a
      if (W.poiById(pid2)) return pid2
    }
    return a
  }
  function canWarpTo(poi, visited) {
    if (!poi) return false
    if (poi.type === 'village' || poi.type === 'portal') return true
    return !!visited[poi.id]
  }
  function teleportTo(p, x, y, z, yaw) {
    var server = null
    try { server = p.server } catch (e0) { server = null }
    if (!server) return false
    try {
      server.runCommandSilent('execute in ' + DIM + ' run tp ' + playerName(p) + ' ' + fmt(x) + ' ' + fmt(y) + ' ' + fmt(z) + ' ' + fmt(yaw || 0) + ' 0')
      return true
    } catch (e1) {
      console.error(TAG + '텔레포트 실패: ' + e1)
      return false
    }
  }
  function teleportToVillage(p) {
    var v = W.STARTER.village
    return teleportTo(p, v.x + 0.5, W.TOP_Y + 1, v.z + 0.5, 0)
  }
  function poiDestY(poi) {
    // 마을(안전구역 섬 중앙 광장)은 y=65, 나머지는 그 섬 지형 높이 + 1
    if (poi.type === 'village') return W.TOP_Y + 1
    try {
      if (typeof W.islandHeightAt === 'function') return W.islandHeightAt(poi.island || W.STARTER_ID, poi.x, poi.z) + 1
      return W.starterHeightAt(poi.x, poi.z) + 1
    } catch (e1) {}
    return W.TOP_Y + 1
  }

  function handleWarp(p, poiArg) {
    var id = poiArgId(poiArg)
    var poi = W.poiById(id)
    if (!poi) { sendState(p, { open: 0, msg: '알 수 없는 장소예요: ' + poiArg, msgOk: false }); return false }
    var server = null
    try { server = p.server } catch (e0) { server = null }
    if (!server) return false
    if (!ensureIslandBuilt(server, poi.island || W.STARTER_ID)) {
      var islNm = (poi.island === 'island3') ? '침몰한 산호 도시' : ((poi.island === 'island2') ? '잿빛 왕관 섬' : '시작 섬')
      sendState(p, { open: 0, msg: islNm + '을 새로 만드는 중이에요. 잠시 뒤 다시 시도해 주세요.', msgOk: false })
      return false
    }
    var visited = visitedOf(p)
    if (!canWarpTo(poi, visited)) {
      sendState(p, { open: 0, msg: '한 번 가 본 뒤부터 이동할 수 있습니다 — [길 안내]로 먼저 찾아가 보세요.', msgOk: false })
      return false
    }
    saveReturnIfNeeded(p)
    writeNav(p, null)
    var destX = poi.type === 'village' ? W.STARTER.village.x + 0.5 : poi.x + 0.5
    var destZ = poi.type === 'village' ? W.STARTER.village.z + 0.5 : poi.z + 0.5
    var ok = teleportTo(p, destX, poiDestY(poi), destZ, 0)
    if (!ok) { sendState(p, { open: 0, msg: '이동에 실패했어요.', msgOk: false }); return false }
    playSound(p, 'minecraft:entity.enderman.teleport', 0.9, 1.1)
    sendState(p, { open: 0, msg: '💫 「' + poi.name + '」으로 이동했어요.', msgOk: true })
    return true
  }

  // 안전구역 섬(모험가 마을) 세 포탈 — 돌벽돌(chiseled_stone_bricks) 우클릭
  //   · 동쪽 출발 포탈: 안전구역 섬 (+28,0) → 모험 대륙 시작 지점(-497,269 · y 68)으로 이동 (v14)
  //   · 모험 대륙 관문: 시작의 섬 (-497,269) → 안전구역 마을 중앙 광장(스폰)으로 귀환
  //   · 서쪽 생활 월드 귀환 포탈: 안전구역 섬 (-28,0) → 생활 월드(떠나기 전 위치)로 복귀
  function useDeparturePortal(p) {
    if (!p) return false
    var SI = W.STARTER.safeIsland || {}
    var g = SI.gate || { x: -497, z: 269 }
    var gy = W.TOP_Y + 1
    try { gy = W.starterHeightAt(g.x, g.z) + 1 } catch (e0) {}
    saveReturnIfNeeded(p)
    writeNav(p, null)
    var ok = teleportTo(p, g.x + 0.5, gy, g.z + 0.5, -90)
    if (!ok) return false
    tell(p, '🌀 모험 대륙 출발 포탈을 타고 「모험 대륙 관문」으로 이동했어요.')
    playSound(p, 'minecraft:entity.enderman.teleport', 0.9, 1.2)
    sendState(p, { open: 0, msg: '🌀 모험 대륙 관문으로 이동했어요.', msgOk: true })
    return true
  }

  function useGatePortal(p) {
    if (!p) return false
    saveReturnIfNeeded(p)
    writeNav(p, null)
    teleportToVillage(p)
    tell(p, '🌀 모험 대륙 관문의 귀환 포탈을 타고 「모험가 마을」 중앙 광장으로 돌아왔어요.')
    playSound(p, 'minecraft:entity.enderman.teleport', 0.9, 1.2)
    sendState(p, { open: 0, msg: '🌀 모험가 마을로 돌아왔어요.', msgOk: true })
    return true
  }

  function useHomePortal(p) {
    if (!p) return false
    var name = playerName(p)
    var raw = ''
    try { raw = String(p.persistentData.getString(RET_KEY) || '') } catch (e0) { raw = '' }
    var dest = null
    if (raw) {
      var parts = raw.split('|')
      if (parts.length === 6 && /^[a-z0-9_.-]+:[a-z0-9_.\/-]+$/.test(parts[0]) && parts[0] !== DIM) {
        var nums = []
        var ok = true
        for (var i = 1; i < 6; i++) {
          var n = Number(parts[i])
          if (!isFinite(n)) { ok = false; break }
          nums.push(n)
        }
        if (ok) dest = { dim: parts[0], x: nums[0], y: nums[1], z: nums[2], yaw: nums[3], pitch: nums[4] }
      }
    }
    var srv = null
    try { srv = p.server } catch (e1) { srv = null }
    if (!srv) return false
    if (dest) {
      try {
        srv.runCommandSilent('execute in ' + dest.dim + ' run tp ' + name + ' ' + fmt(dest.x) + ' ' + fmt(dest.y) + ' ' + fmt(dest.z) + ' ' + fmt(dest.yaw) + ' ' + fmt(dest.pitch))
      } catch (e2) { return false }
      tell(p, '🏠 생활 월드 귀환 포탈을 타고 생활 월드로 돌아왔어요.')
    } else {
      try {
        srv.runCommandSilent('execute in minecraft:overworld run spreadplayers 0 0 0 16 false ' + name)
      } catch (e3) { return false }
      tell(p, '🏠 생활 월드 귀환 포탈을 타고 생활 월드(오버월드)로 돌아왔어요.')
    }
    playSound(p, 'minecraft:entity.enderman.teleport', 0.9, 1.1)
    sendState(p, { open: 0, msg: '🏠 생활 월드로 돌아왔어요.', msgOk: true })
    return true
  }

  // ══════════════════════════════════════════════════════════════
  // 5) 길 안내
  // ══════════════════════════════════════════════════════════════
  function navDistance(nav, px, pz) {
    var dx = nav.x - px, dz = nav.z - pz
    return Math.sqrt(dx * dx + dz * dz)
  }
  function startNav(p, poiArg) {
    var id = poiArgId(poiArg)
    var poi = W.poiById(id)
    if (!poi) { sendState(p, { open: 0, msg: '알 수 없는 목표예요: ' + poiArg, msgOk: false }); return false }
    var server = null
    try { server = p.server } catch (e0) { server = null }
    if (server && !ensureIslandBuilt(server, poi.island || W.STARTER_ID)) {
      sendState(p, { open: 0, msg: '섬을 새로 만드는 중이에요.', msgOk: false })
      return false
    }
    var nav = { poi: poi.id, x: poi.x, z: poi.z, name: poi.name }
    writeNav(p, nav)
    sendState(p, { open: 0, msg: '🧭 [' + poi.name + '] 길 안내를 시작했어요. 화면의 위치 핑을 따라가세요.', msgOk: true })
    return true
  }
  function stopNav(p, msg) {
    writeNav(p, null)
    sendState(p, { open: 0, msg: msg || '길 안내를 멈췄어요.', msgOk: true })
  }
  function completeNav(p, nav) {
    writeNav(p, null)
    playSound(p, 'minecraft:ui.toast.challenge_complete', 1.0, 1.0)
    tell(p, '🧭 [' + nav.name + '] 목표 지점에 도착했어요!')
    actionBar(p, '🧭 [' + nav.name + '] 도착!')
    sendState(p, { open: 0, msg: '🧭 [' + nav.name + '] 도착!', msgOk: true })
  }

  // ══════════════════════════════════════════════════════════════
  // 6) tick — 방문 기록 + 길 안내 (20틱마다)
  // ══════════════════════════════════════════════════════════════
  function onPlayerTick(event) {
    var p = null
    try { p = event.player } catch (e0) { p = null }
    if (!p) { try { p = event.getEntity() } catch (e1) { p = null } }
    if (!p) return
    try { if (typeof p.isFake === 'function' && p.isFake()) return } catch (e2) {}
    var age = Number(p.age)
    if (!isFinite(age)) {
      NAV_TICK_FALLBACK = (NAV_TICK_FALLBACK + 1) % 10000
      age = NAV_TICK_FALLBACK
    }
    if (age % 20 !== 0) return
    if (dimString(p) !== DIM) {
      // 다른 차원으로 나갔으면 길 안내 해제 — 클라 HUD 핑·지도 표시를 깔끔히 지운다(메시지 없음)
      if (readNav(p)) {
        writeNav(p, null)
        sendState(p, { open: 0 })
      }
      return
    }
    var px = Number(p.x), pz = Number(p.z)
    if (!isFinite(px) || !isFinite(pz)) return

    // 1) 방문 기록 — 7개 POI 반경 14블록
    var visited = visitedOf(p)
    var changed = false
    var lim = VISIT_R * VISIT_R
    for (var i = 0; i < W.POIS.length; i++) {
      var poi = W.POIS[i]
      if (visited[poi.id]) continue
      var dx = px - poi.x, dz = pz - poi.z
      if (dx * dx + dz * dz <= lim) {
        visited[poi.id] = true
        changed = true
      }
    }
    if (changed) {
      saveVisited(p, visited)
      sendState(p, { open: 0 })
    }

    // 2) 길 안내 — 20틱마다 도착 판정만 (방향·거리 표시는 클라 HUD 3D 위치 핑이 실시간으로 그린다)
    var nav = readNav(p)
    if (nav) {
      if (navDistance(nav, px, pz) <= NAV_DONE_R) completeNav(p, nav)
    }
  }

  // ══════════════════════════════════════════════════════════════
  // 7) 우클릭 — 모험가 포탈 (광장 동쪽 출구 뾰족 돌벽돌)
  // ══════════════════════════════════════════════════════════════
  function checkPortalClick(event) {
    var p = null
    try { p = event.player } catch (e0) { p = null }
    if (!p) return null
    if (dimString(p) !== DIM) return null
    var block = null
    try { block = event.block } catch (e1) { block = null }
    if (!block) return null
    var bid = ''
    try { bid = String(block.id) } catch (e2) { bid = '' }
    if (bid !== 'minecraft:chiseled_stone_bricks') return null
    var bx = NaN, bz = NaN
    try { bx = Number(block.x) } catch (e3) {}
    try { bz = Number(block.z) } catch (e4) {}
    if (!isFinite(bx)) { try { bx = Number(event.blockPos.x) } catch (e5) {} }
    if (!isFinite(bz)) { try { bz = Number(event.blockPos.z) } catch (e6) {} }
    if (!isFinite(bx) || !isFinite(bz)) return null
    var SI = W.STARTER.safeIsland || {}
    var vx = W.STARTER.village.x, vz = W.STARTER.village.z
    var dp = SI.portal || { dx: 28, dz: 0 }
    var hp = SI.homePortal || { dx: -28, dz: 0 }
    var g = SI.gate || { x: -497, z: 269 }
    var spots = [
      { act: 'departure', x: vx + dp.dx, z: vz + dp.dz },
      { act: 'gate', x: g.x, z: g.z },
      { act: 'home', x: vx + hp.dx, z: vz + hp.dz }
    ]
    for (var i = 0; i < spots.length; i++) {
      var dx = bx - spots[i].x, dz = bz - spots[i].z
      if (dx * dx + dz * dz <= 5.5 * 5.5) return { player: p, act: spots[i].act }
    }
    return null
  }

  // ══════════════════════════════════════════════════════════════
  // 8) 명령어
  // ══════════════════════════════════════════════════════════════
  function openMapCmd(ctx) {
    var p = null
    try { p = ctx.source.player } catch (e0) { p = null }
    if (!p) return 0
    sendState(p, { open: 1 })
    return 1
  }
  // 다른 서버 스크립트(/지도 — Map_Server_v1 · 메뉴)가 지도를 열 수 있게 다리를 놓는다 (2026-12-20)
  try {
    SRV.openMap = function (p) {
      if (!p) return false
      sendState(p, { open: 1 })
      return true
    }
  } catch (eOpenBridge) {}
  function portalCmd(ctx, sub) {
    var p = null
    try { p = ctx.source.player } catch (e0) { p = null }
    if (!p) return 0
    if (sub === '초기화') {
      saveVisited(p, {})
      writeNav(p, null)
      tell(p, '§a[RRPG포탈] 방문 기록 · 길 안내를 초기화했어요. (시작의 섬 단일)')
      sendState(p, { open: 0, msg: '방문 기록을 초기화했어요.', msgOk: true })
      return 1
    }
    tell(p, '§e사용법: /RRPG포탈 초기화  §7(v6 자연형 4구역 — 모든 장소는 방문 기록으로 이동이 열립니다)')
    return 1
  }

  ServerEvents.commandRegistry(function (event) {
    var C = event.commands
    var i
    var mapNames = ['대륙지도', 'RRPG지도', 'rrpg지도']
    for (i = 0; i < mapNames.length; i++) {
      event.register(C.literal(mapNames[i]).executes(function (ctx) { return openMapCmd(ctx) }))
    }
    var portalRoots = ['RRPG포탈', 'rrpg포탈']
    for (i = 0; i < portalRoots.length; i++) {
      var root = C.literal(portalRoots[i])
        .requires(function (source) { return source.hasPermission(2) })
        .executes(function (ctx) { return portalCmd(ctx, '') })
      root = root.then(C.literal('초기화').requires(function (source) { return source.hasPermission(2) }).executes(function (ctx) { return portalCmd(ctx, '초기화') }))
      event.register(root)
    }
  })

  // ── 이벤트 등록 ───────────────────────────────────────────────
  NetworkEvents.dataReceived('rrpg:map_act', function (event) {
    var p = null
    try { p = event.player } catch (e0) { p = null }
    if (!p) return
    var d = null
    try { d = event.data } catch (eD) { return }
    var act = ''
    var poiId = ''
    try {
      act = String(d.getString('act') || '')
      poiId = String(d.getString('poi') || '')
    } catch (eF) {}
    try {
      if (act === 'open') { sendState(p, { open: 1 }) }
      else if (act === 'refresh') { sendState(p, { open: 0 }) }
      else if (act === 'warp') { handleWarp(p, poiId) }
      else if (act === 'nav') { startNav(p, poiId) }
      else if (act === 'nav_stop') { stopNav(p) }
      else sendState(p, { open: 0, msg: '알 수 없는 요청: ' + act, msgOk: false })
    } catch (eAct) {
      console.error(TAG + '요청 처리 오류(' + act + '): ' + eAct)
      try { sendState(p, { open: 0, msg: '서버 처리 오류: ' + eAct, msgOk: false }) } catch (eRep) {}
    }
  })

  PlayerEvents.tick(function (event) {
    try { onPlayerTick(event) } catch (e) { warnOnce('tick', e) }
  })

  // 세 포탈 우클릭 — 안전구역 마을 출발 포탈 · 모험 대륙 관문 · 생활 월드 귀환 포탈의 뾰족 돌벽돌
  BlockEvents.rightClicked('minecraft:chiseled_stone_bricks', function (event) {
    var hit = null
    try { hit = checkPortalClick(event) } catch (eC) { warnOnce('portal_click', eC); hit = null }
    if (!hit) return
    var handled = false
    try {
      if (hit.act === 'departure') handled = useDeparturePortal(hit.player)
      else if (hit.act === 'gate') handled = useGatePortal(hit.player)
      else handled = useHomePortal(hit.player)
    } catch (eU) { warnOnce('portal_use', eU) }
    if (handled) event.cancel()
  })

  console.info(TAG + '로드 완료 — 단일 시작 섬(v6 자연형 4구역) 지도 상태 · 방문 기록 · 워프 · 길 안내 · /대륙지도 · /RRPG포탈 초기화')
})()
