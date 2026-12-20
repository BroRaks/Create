// kubejs/server_scripts/RRPG_Portal_Server_v1.js
// 🔮 RRPG 포탈 해금 · 빠른 이동(워프) · 길 안내(네비게이션) · 대륙지도 명령 (v1 · 2026-12-20)
//
// ── 하는 일 ───────────────────────────────────────────────────
//   1) 해금 목록 : 플레이어 persistentData 'rrpg_unlocked_islands' (CSV) — 'starter' 는 항상 기본 해금.
//   2) 자동 해금 : RRPG 차원에서 20틱마다 확인 —
//        · 테마 섬 마을 중심(반경 4블록)에 서 있으면 그 섬 해금
//        · 어느 섬의 포탈 제단(반경 4블록)에 가까이 가면 포탈이 이어지는 '다음 섬' 해금
//        · 포탈 제단(로드스톤 / 시작 섬 동쪽 관문)을 우클릭하면 다음 섬 해금 + 그 섬 마을로 포탈 이동
//      해금 순간: 타이틀 '✨ [지역명] 포탈이 해금되었습니다!' + 사운드 + 상태 동기화(rrpg:map_state).
//   3) 지도 동작 (클라 → 서버 rrpg:map_act):
//        open / refresh / warp(해금된 마을로 워프 — 미생성 섬이면 자동 생성 후 안전 좌표로)
//        / nav(목표 POI 길 안내 시작) / nav_stop
//   4) 길 안내 : 목표까지 반경 6블록 도착 판정(20틱마다) → 도착 시 완료 알림만 보낸다.
//      · 방향·거리 표시는 2026-12-20 부터 클라 HUD 3D 위치 핑(RRPG_NavPing_Client_v1.js)이 담당.
//      · 다른 차원으로 나가면 저장된 길 안내를 자동 해제하고 상태를 다시 보낸다.
//   5) 명령어 : /대륙지도 · /RRPG지도 (+ /rrpg지도) — 지도 UI 열기
//               /RRPG포탈 해금 <섬id|전체> · /RRPG포탈 초기화 (+ /rrpg포탈) — OP(권한 2) 전용
//
//   섬 생성은 RRPG_Continent_Server_v1.js 가 global.RRPGWorld.srv 로 넘겨준 buildIsland/ensureIsland 를 부른다.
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
  var NAV_KEY = W.NAV_KEY
  var NAV_DONE_R = W.NAV_DONE_R
  var PORTAL_R = W.PORTAL_R
  var RET_KEY = 'rrpg_return_pos'

  var WARNED = {}
  var NAV_TICK_FALLBACK = 0
  var PACKET_LOG = { titles: 0, sounds: 0 }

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
  function playSound(p, id, vol, pitch) {
    try { if (p && typeof p.playSound === 'function') { p.playSound(String(id), Number(vol), Number(pitch)); return true } } catch (e0) {}
    try {
      var SE = Java.loadClass('net.minecraft.sounds.SoundEvents')
      var ev = null
      if (String(id).indexOf('levelup') >= 0) ev = SE.PLAYER_LEVELUP
      else if (String(id).indexOf('challenge_complete') >= 0) ev = SE.UI_TOAST_CHALLENGE_COMPLETE
      else if (String(id).indexOf('enderman') >= 0) ev = SE.ENDERMAN_TELEPORT
      if (ev && typeof p.playNotifySound === 'function') { p.playNotifySound(ev, 1.0, 1.0); return true }
    } catch (e1) {}
    return false
  }
  // 타이틀 — 1.21.1 네트워크 패킷(ClientboundSetTitleTextPacket). 실패하면 채팅 안내만 남는다.
  function sendTitle(p, title, subtitle) {
    var ok = false
    try {
      var conn = null
      try { conn = p.connection } catch (eC) { conn = null }
      if (conn && typeof conn.send === 'function') {
        var PTitle = Java.loadClass('net.minecraft.network.protocol.game.ClientboundSetTitleTextPacket')
        var PSub = Java.loadClass('net.minecraft.network.protocol.game.ClientboundSetSubtitleTextPacket')
        var PTimes = Java.loadClass('net.minecraft.network.protocol.game.ClientboundSetTitlesAnimationPacket')
        var comp = Text.of(String(title))
        var sub = subtitle ? Text.of(String(subtitle)) : null
        if (PTimes) { try { conn.send(new PTimes(5, 60, 12)) } catch (eT) {} }
        if (PSub && sub) { try { conn.send(new PSub(sub)) } catch (eS) {} }
        conn.send(new PTitle(comp))
        ok = true
        PACKET_LOG.titles++
      }
    } catch (e) { ok = false }
    if (!ok) { try { if (p && typeof p.sendSystemMessage === 'function') p.sendSystemMessage(Text.of('§d' + title)) } catch (e2) {} }
    return ok
  }

  // ══════════════════════════════════════════════════════════════
  // 2) 해금 목록 · 길 안내 저장
  // ══════════════════════════════════════════════════════════════
  function unlockedOf(p) {
    var csv = ''
    try { csv = String(p.persistentData.getString(UNLOCK_KEY) || '') } catch (e) { csv = '' }
    return W.parseUnlocked(csv)
  }
  function saveUnlocked(p, map) {
    var csv = W.unlockedCsv(map)
    try { p.persistentData.putString(UNLOCK_KEY, csv) } catch (e) {}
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
  function sendState(p, extra) {
    if (!p) return
    var ex = extra || {}
    var unlocked = unlockedOf(p)
    var uc = W.unlockedCsv(unlocked)
    var built = []
    for (var i = 0; i < W.ISLANDS.length; i++) {
      var isl = W.ISLANDS[i]
      var ok = false
      try {
        if (typeof SRV.isIslandBuilt === 'function') ok = SRV.isIslandBuilt(p.server, isl.id)
        else if (isl.builtBy === 'legacy') ok = String(p.server.persistentData.getString(W.STARTER_BUILT_KEY || 'rrpg_built_v4') || '') === '1'
        else ok = String(p.server.persistentData.getString(W.builtFlagKey(isl.id)) || '') === '1'
      } catch (eB) { ok = false }
      if (ok) built.push(isl.id)
    }
    var px = 0, py = 0, pz = 0, yaw = 0
    try { px = Number(p.x); py = Number(p.y); pz = Number(p.z); yaw = yawOf(p) } catch (eP) {}
    var cur = ''
    try {
      var inR = W.islandAt(px, pz, 1)
      if (inR) cur = inR.id
    } catch (eC) {}
    var nav = readNav(p)
    var data = {
      ver: W.VERSION,
      open: ex.open ? 1 : 0,
      msg: String(ex.msg === undefined || ex.msg === null ? '' : ex.msg),
      msgOk: ex.msgOk === false ? 0 : 1,
      dim: dimString(p),
      unlocked: uc,
      built: built.join(','),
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
  // 4) 해금 · 포탈 이동 · 워프
  // ══════════════════════════════════════════════════════════════
  function announceUnlock(p, isl) {
    var title = '✨ [' + isl.name + '] 포탈이 해금되었습니다!'
    sendTitle(p, title, '대륙 지도(N)에서 바로 이동할 수 있어요')
    tell(p, '§d' + title + ' §7— 대륙 지도(N)에서 마을을 더블클릭하면 바로 이동해요.')
    playSound(p, 'minecraft:entity.player.levelup', 1.0, 1.15)
    PACKET_LOG.sounds++
  }
  function unlockIsland(p, id, silent) {
    if (!p || !id) return false
    var isl = W.islandById(id)
    if (!isl) return false
    var map = unlockedOf(p)
    if (map[id]) return false
    map[id] = true
    saveUnlocked(p, map)
    announceUnlock(p, isl)
    if (!silent) sendState(p, { open: 0, msg: '✨ [' + isl.name + '] 포탈이 해금되었습니다!', msgOk: true })
    return true
  }
  // RRPG 밖에서 워프할 때 복귀 위치를 RRPG_Server_v1 과 같은 형식으로 저장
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
  function ensureIslandBuilt(server, isl) {
    if (!isl) return false
    if (isl.builtBy === 'legacy') {
      if (typeof SRV.isIslandBuilt === 'function') {
        try { if (SRV.isIslandBuilt(server, isl.id)) return true } catch (e0) {}
      }
      if (typeof SRV.ensureStarter === 'function') {
        try { return !!SRV.ensureStarter(server) } catch (e1) { return false }
      }
      return false
    }
    if (typeof SRV.ensureIsland === 'function') return !!SRV.ensureIsland(server, isl.id)
    try { return String(server.persistentData.getString(W.builtFlagKey(isl.id)) || '') === '1' } catch (e) { return false }
  }
  function teleportToIslandVillage(p, isl) {
    var server = null
    try { server = p.server } catch (e0) { server = null }
    if (!server) return false
    var x = isl.village.x + 0.5
    var y = W.TOP_Y + 1
    var z = isl.village.z + 0.5
    try {
      server.runCommandSilent('execute in ' + DIM + ' run tp ' + playerName(p) + ' ' + fmt(x) + ' ' + fmt(y) + ' ' + fmt(z) + ' 0 0')
      return true
    } catch (e1) {
      console.error(TAG + '텔레포트 실패: ' + e1)
      return false
    }
  }

  function handleWarp(p, islandId) {
    var isl = W.islandById(islandId)
    if (!isl) { sendState(p, { open: 0, msg: '알 수 없는 지역이에요: ' + islandId, msgOk: false }); return false }
    var unlocked = unlockedOf(p)
    if (!unlocked[isl.id]) {
      sendState(p, { open: 0, msg: '아직 잠긴 마을이에요. 포탈을 해금하면 바로 이동할 수 있어요.', msgOk: false })
      return false
    }
    var server = null
    try { server = p.server } catch (e0) { server = null }
    if (!server) return false
    if (!ensureIslandBuilt(server, isl)) {
      var waitMsg = isl.builtBy === 'legacy' ? '시작 섬을 새로 만드는 중이에요. 잠시 뒤 다시 시도해 주세요.' : ('[' + isl.name + '] 섬을 생성하지 못했어요. 잠시 뒤 다시 시도해 주세요.')
      sendState(p, { open: 0, msg: waitMsg, msgOk: false })
      return false
    }
    saveReturnIfNeeded(p)
    writeNav(p, null)
    var ok = teleportToIslandVillage(p, isl)
    if (!ok) { sendState(p, { open: 0, msg: '이동에 실패했어요.', msgOk: false }); return false }
    playSound(p, 'minecraft:entity.enderman.teleport', 0.9, 1.1)
    sendState(p, { open: 0, msg: '💫 「' + isl.villageName + '」으로 이동했어요.', msgOk: true })
    return true
  }

  // 포탈 사용(우클릭) — 다음 섬 해금 + 포탈 타고 이동
  function usePortal(p, fromIsland) {
    if (!p || !fromIsland) return false
    var nextId = fromIsland.portalNext
    if (!nextId) {
      tell(p, '§e[' + fromIsland.name + '] 포탈은 최종 포탈이에요. 대륙 지도(N)에서 다른 마을로 이동할 수 있어요.')
      return true
    }
    var target = W.islandById(nextId)
    if (!target) return false
    unlockIsland(p, target.id, true)
    var server = null
    try { server = p.server } catch (e0) { server = null }
    if (!server) return false
    if (!ensureIslandBuilt(server, target)) {
      tell(p, target.builtBy === 'legacy' ? '§e시작 섬을 새로 만드는 중이에요. 잠시 뒤 다시 시도해 주세요.' : ('§c[' + target.name + '] 섬을 생성하지 못했어요. 잠시 뒤 다시 시도해 주세요.'))
      return true
    }
    saveReturnIfNeeded(p)
    writeNav(p, null)
    teleportToIslandVillage(p, target)
    tell(p, '🌀 [' + target.name + '] 포탈을 타고 「' + target.villageName + '」에 도착했어요.')
    playSound(p, 'minecraft:entity.enderman.teleport', 0.9, 1.2)
    sendState(p, { open: 0, msg: '🌀 [' + target.name + '] 포탈로 이동했어요.', msgOk: true })
    return true
  }

  // ══════════════════════════════════════════════════════════════
  // 5) 길 안내
  // ══════════════════════════════════════════════════════════════
  // 수평 거리(m) — 방향·거리 문구는 클라 HUD 위치 핑이 그린다(서버는 도착 판정만 한다).
  function navDistance(nav, px, pz) {
    var dx = nav.x - px, dz = nav.z - pz
    return Math.sqrt(dx * dx + dz * dz)
  }
  function startNav(p, poiId) {
    var poi = W.poiById(poiId)
    if (!poi) { sendState(p, { open: 0, msg: '알 수 없는 목표예요: ' + poiId, msgOk: false }); return false }
    var unlocked = unlockedOf(p)
    if (!unlocked[poi.island]) {
      sendState(p, { open: 0, msg: '아직 잠긴 지역이에요. 포탈을 해금하면 길 안내를 받을 수 있어요.', msgOk: false })
      return false
    }
    var isl = W.islandById(poi.island)
    var server = null
    try { server = p.server } catch (e0) { server = null }
    if (server && isl && !ensureIslandBuilt(server, isl)) {
      sendState(p, { open: 0, msg: isl.builtBy === 'legacy' ? '시작 섬을 새로 만드는 중이에요.' : ('[' + isl.name + '] 섬을 생성하지 못했어요.'), msgOk: false })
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
  // 6) tick — 자동 해금 + 길 안내 (20틱마다)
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

    // 1) 자동 해금 — 마을 중심 / 포탈 제단 반경 4블록
    var isl = W.islandAt(px, pz, 1)
    if (isl) {
      var unlocked = unlockedOf(p)
      var vdx = px - isl.village.x, vdz = pz - isl.village.z
      var nearVillage = (vdx * vdx + vdz * vdz) <= (PORTAL_R * PORTAL_R)
      if (nearVillage && isl.builtBy !== 'legacy' && !unlocked[isl.id]) unlockIsland(p, isl.id, false)
      var portal = W.portalPoiOf(isl.id)
      if (portal) {
        var pdx = px - portal.x, pdz = pz - portal.z
        if ((pdx * pdx + pdz * pdz) <= (PORTAL_R * PORTAL_R)) {
          // 포탈 제단 앞 — 섬 자체가 잠겨 있으면 먼저 해금하고, 포탈이 이어지는 다음 섬도 해금
          if (isl.builtBy !== 'legacy' && !unlocked[isl.id]) unlockIsland(p, isl.id, false)
          if (portal.next) {
            var u2 = unlockedOf(p)
            if (!u2[portal.next]) unlockIsland(p, portal.next, false)
          }
        }
      }
    }

    // 2) 길 안내 — 20틱마다 도착 판정만 (방향·거리 표시는 클라 HUD 3D 위치 핑이 실시간으로 그린다)
    var nav = readNav(p)
    if (nav) {
      if (navDistance(nav, px, pz) <= NAV_DONE_R) completeNav(p, nav)
    }
  }

  // ══════════════════════════════════════════════════════════════
  // 7) 우클릭 — 포탈 제단 (로드스톤 + 시작 섬 동쪽 관문)
  // ══════════════════════════════════════════════════════════════
  function portalIslandNear(bx, bz, blockId, maxD) {
    var i, j
    var lim = (maxD || 5.5) * (maxD || 5.5)
    for (i = 0; i < W.ISLANDS.length; i++) {
      var isl = W.ISLANDS[i]
      var portal = W.portalPoiOf(isl.id)
      if (!portal) continue
      var dx = bx - portal.x, dz = bz - portal.z
      if (dx * dx + dz * dz > lim) continue
      if (blockId === 'minecraft:lodestone' && isl.builtBy !== 'legacy') return isl
      if (blockId === 'minecraft:chiseled_stone_bricks' && isl.builtBy === 'legacy') return isl
    }
    return null
  }
  // 반환: [{ island, ok }] / 처리할 대상 없으면 null — cancel 판정은 밖에서 한다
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
    if (bid !== 'minecraft:lodestone' && bid !== 'minecraft:chiseled_stone_bricks') return null
    var bx = NaN, bz = NaN
    try { bx = Number(block.x) } catch (e3) {}
    try { bz = Number(block.z) } catch (e4) {}
    if (!isFinite(bx)) { try { bx = Number(event.blockPos.x) } catch (e5) {} }
    if (!isFinite(bz)) { try { bz = Number(event.blockPos.z) } catch (e6) {} }
    if (!isFinite(bx) || !isFinite(bz)) return null
    var isl = portalIslandNear(bx, bz, bid, 5.5)
    if (!isl) return null
    return { island: isl, player: p }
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
  // 다른 서버 스크립트(/지도 — Map_Server_v1 · 메뉴)가 대륙지도를 열 수 있게 다리를 놓는다 (2026-12-20)
  try {
    SRV.openMap = function (p) {
      if (!p) return false
      sendState(p, { open: 1 })
      return true
    }
  } catch (eOpenBridge) {}
  function portalCmd(ctx, sub, arg) {
    var p = null
    try { p = ctx.source.player } catch (e0) { p = null }
    if (!p) return 0
    if (!sub) {
      tell(p, '§e사용법: /RRPG포탈 해금 <섬id|전체> · /RRPG포탈 초기화  §7섬: ' + W.unlockedCsv(allMap()).replace('starter,', '').replace('starter', ''))
      return 1
    }
    if (sub === '초기화') {
      var m = {}
      m[W.STARTER_ID] = true
      saveUnlocked(p, m)
      writeNav(p, null)
      tell(p, '§a[RRPG포탈] 해금 목록을 초기화했어요. (시작의 섬만 해금)')
      sendState(p, { open: 0, msg: '해금 목록을 초기화했어요. (시작의 섬만 해금)', msgOk: true })
      return 1
    }
    if (sub === '해금') {
      var a = String(arg || '').replace(/^\s+|\s+$/g, '')
      if (!a) { tell(p, '§e사용법: /RRPG포탈 해금 <섬id|전체>'); return 1 }
      if (a === '전체' || a.toLowerCase() === 'all') {
        var map = unlockedOf(p)
        var added = []
        for (var i = 0; i < W.ISLANDS.length; i++) {
          var id = W.ISLANDS[i].id
          if (!map[id]) { map[id] = true; added.push(id) }
        }
        saveUnlocked(p, map)
        tell(p, '§a[RRPG포탈] 전체 해금 완료 — 새로 해금: ' + (added.length ? added.join(', ') : '없음'))
        sendState(p, { open: 0, msg: '모든 대륙 포탈을 해금했어요.', msgOk: true })
        return 1
      }
      var isl = W.islandById(a)
      if (!isl) { tell(p, '§c알 수 없는 섬: ' + a + '  §7섬: ' + allIds().join(', ')); return 0 }
      var done = unlockIsland(p, isl.id, false)
      if (!done) tell(p, '§e이미 해금된 섬이에요: ' + isl.id)
      return 1
    }
    tell(p, '§e사용법: /RRPG포탈 해금 <섬id|전체> · /RRPG포탈 초기화')
    return 1
  }
  function allMap() {
    var m = {}
    for (var i = 0; i < W.ISLANDS.length; i++) m[W.ISLANDS[i].id] = true
    return m
  }
  function allIds() {
    var out = []
    for (var i = 0; i < W.ISLANDS.length; i++) out.push(W.ISLANDS[i].id)
    return out
  }

  ServerEvents.commandRegistry(function (event) {
    var C = event.commands
    var StringArgumentType = null
    try { StringArgumentType = Java.loadClass('net.minecraft.commands.arguments.StringArgumentType') } catch (e0) { StringArgumentType = null }
    var i
    // /대륙지도 · /RRPG지도 · /rrpg지도 — 지도 UI 열기
    var mapNames = ['대륙지도', 'RRPG지도', 'rrpg지도']
    for (i = 0; i < mapNames.length; i++) {
      event.register(C.literal(mapNames[i]).executes(function (ctx) { return openMapCmd(ctx) }))
    }
    // /RRPG포탈 해금 <섬id|전체> · /RRPG포탈 초기화 — OP 전용
    var portalRoots = ['RRPG포탈', 'rrpg포탈']
    for (i = 0; i < portalRoots.length; i++) {
      var root = C.literal(portalRoots[i])
        .requires(function (source) { return source.hasPermission(2) })
        .executes(function (ctx) { return portalCmd(ctx, '', '') })
      root = root.then(C.literal('초기화').requires(function (source) { return source.hasPermission(2) }).executes(function (ctx) { return portalCmd(ctx, '초기화', '') }))
      if (StringArgumentType) {
        var unlockNode = C.literal('해금').requires(function (source) { return source.hasPermission(2) })
        unlockNode = unlockNode.then(C.argument('섬', StringArgumentType.word()).executes(function (ctx) {
          var a = ''
          try { a = String(StringArgumentType.getString(ctx, '섬')) } catch (eG) {}
          return portalCmd(ctx, '해금', a)
        }))
        root = root.then(unlockNode)
      }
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
    var islandId = ''
    var poiId = ''
    try {
      act = String(d.getString('act') || '')
      islandId = String(d.getString('island') || '')
      poiId = String(d.getString('poi') || '')
    } catch (eF) {}
    try {
      if (act === 'open') { sendState(p, { open: 1 }) }
      else if (act === 'refresh') { sendState(p, { open: 0 }) }
      else if (act === 'warp') { handleWarp(p, islandId) }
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

  // 포탈 제단 우클릭 — 로드스톤 / 시작 섬 동쪽 관문의 뾰족 돌벽돌
  var CLICK_IDS = ['minecraft:lodestone', 'minecraft:chiseled_stone_bricks']
  for (var ci = 0; ci < CLICK_IDS.length; ci++) {
    BlockEvents.rightClicked(CLICK_IDS[ci], function (event) {
      var hit = null
      try { hit = checkPortalClick(event) } catch (eC) { warnOnce('portal_click', eC); hit = null }
      if (!hit) return
      var handled = false
      try { handled = usePortal(hit.player, hit.island) } catch (eU) { warnOnce('portal_use', eU) }
      if (handled) event.cancel()
    })
  }

  console.info(TAG + '로드 완료 — 포탈 해금 · 마을 워프 · 길 안내 · /대륙지도 · /RRPG포탈 해금|초기화')
})()
