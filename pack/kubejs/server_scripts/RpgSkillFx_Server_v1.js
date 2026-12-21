// kubejs/server_scripts/RpgSkillFx_Server_v1.js
// ✨ RRPG 스킬 타격감 · 이펙트 · 사운드 · 카메라 흔들림 — 서버 (v1 · 2026-12-22)
//
// ── 무엇을 하나 ──────────────────────────────────────────────────
//   RpgSkill_Server_v1.js 가 스킬 발동/적중 시 fxEmit(p, skillId, phase, info) 을 부르면
//   이 파일이 1.21.1 바닐라 파티클 · 사운드를 더 풍성하게 깔고, 강타/돌진/낙뢰 순간에는
//   'rpg:skillfx' 패킷으로 클라이언트(RpgSkillFx_Client_v1.js)에 짧은 카메라 흔들림을 보낸다.
//     · 전사 — 방패 돌진(먼지·충격파·묵직한 방패 소리) · 회전 베기(이중 원형 참격)
//     · 도적 — 뒤치기(등 뒤 암습 섬광) · 그림자 이동(검은 연기+보랏빛 잔상)
//     · 궁수 — 관통 사격(긴 궤적) · 다중 사격(세 갈래 깃털 궤적)
//     · 법사 — 화염구(불/용암/연기 폭발) · 번개(굵은 전격+천둥)
//     · 도사 — 회복진(하트+꽃가루 장판) · 결계(수정빛 보호막 고리)
//   · 새 단축키·새 아이템·플레이어 상태 변경은 없다. 연출만 더한다.
//   · RpgSkill_Server_v1.js 는 global.RpgSkill.fxSrv 가 있으면 부르고, 없으면 조용히 건너뛴다.
//     (이 파일이 빠져도 기존 스킬 동작·기존 프로브는 그대로 동작)
//
// ── 카메라 흔들림 패킷 ─────────────────────────────────────────────
//   채널: 'rpg:skillfx'  (서버 → 클라)
//   payload: { act: 'shake', power: 0.0~1.3, ms: 150~320, seed: 정수 }
//   · 처치자 본인 + (번개·화염구 폭발은) 반경 14블록 안 RRPG 플레이어에게만 보낸다.
//   · 클라이언트가 power 를 ±각도로 환산하되 최대 1.8° 를 넘기지 않게 제한한다(과하지 않게).
//
// ── Rhino 규칙 ──────────────────────────────────────────────────
//   var 만 · 화살표 함수/템플릿 금지 · global 새 키 대입 없음 (기존 global.RpgSkill 객체에 속성만 추가).
(function () {
  'use strict'

  var TAG = '[RPG스킬FX]'
  var S = (typeof global !== 'undefined' && global) ? global.RpgSkill : null
  if (!S) {
    try { console.error(TAG + ' RpgSkill_Shared_v1.js 가 없습니다.') } catch (e0) {}
    return
  }
  var CH_FX = 'rpg:skillfx'
  var DIM = S.DIM || 'kubejs:rrpg'
  var SEED = 1000
  var WARNED = {}

  function warnOnce(key, err) {
    if (WARNED[key]) return
    WARNED[key] = true
    try { console.error(TAG + ' ' + key + ' 오류: ' + err) } catch (e) {}
  }
  function loadClass(name) {
    try { return Java.loadClass(name) } catch (e) { return null }
  }
  var ParticleTypes = loadClass('net.minecraft.core.particles.ParticleTypes')
  var SoundEvents = loadClass('net.minecraft.sounds.SoundEvents')
  var SoundSource = loadClass('net.minecraft.sounds.SoundSource')

  // ── 공통 도우미 ──────────────────────────────────────────────────
  function levelOf(p) {
    var lv = null
    try { lv = p.level } catch (e0) { lv = null }
    if (!lv) { try { lv = p.getLevel() } catch (e1) { lv = null } }
    return lv
  }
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
  function collectInto(src, out) {
    if (!src) return
    try {
      if (typeof src.size === 'function' && typeof src.get === 'function') {
        var n = Number(src.size())
        for (var i = 0; i < n; i++) out.push(src.get(i))
        return
      }
    } catch (e1) {}
    try {
      var it = src.iterator()
      while (it.hasNext()) out.push(it.next())
      return
    } catch (e2) {}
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
  function num(v, defVal) {
    var n = Number(v)
    return isFinite(n) ? n : defVal
  }
  function posOf(e) {
    if (!e) return null
    var x = NaN, y = NaN, z = NaN
    try { x = Number(e.x); y = Number(e.y); z = Number(e.z) } catch (e0) {}
    if (!isFinite(x) || !isFinite(y) || !isFinite(z)) return null
    return { x: x, y: y, z: z }
  }
  function lookVec(e) {
    var yaw = 0, pitch = 0
    try { if (typeof e.getYRot === 'function') yaw = Number(e.getYRot()) || 0 } catch (e0) {}
    try { if (typeof e.getXRot === 'function') pitch = Number(e.getXRot()) || 0 } catch (e1) {}
    var ry = yaw * Math.PI / 180, rp = pitch * Math.PI / 180
    var cp = Math.cos(rp)
    return { x: -Math.sin(ry) * cp, y: -Math.sin(rp), z: Math.cos(ry) * cp }
  }
  function hLook(e) {
    var yaw = 0
    try { if (typeof e.getYRot === 'function') yaw = Number(e.getYRot()) || 0 } catch (e0) {}
    var ry = yaw * Math.PI / 180
    return { x: -Math.sin(ry), z: Math.cos(ry) }
  }

  // ── 파티클 · 사운드 ──────────────────────────────────────────────
  function particleOf(name) {
    if (!ParticleTypes) return null
    try {
      var pt = ParticleTypes[name]
      if (pt === undefined || pt === null) return null
      return pt
    } catch (e) { return null }
  }
  function fxParticle(p, name, x, y, z, count, dx, dy, dz, speed) {
    try {
      var pt = particleOf(name)
      var lv = levelOf(p)
      if (!pt || !lv || typeof lv.sendParticles !== 'function') return
      lv.sendParticles(pt, num(x, 0), num(y, 64), num(z, 0), Math.max(0, Math.floor(num(count, 1))),
        num(dx, 0), num(dy, 0), num(dz, 0), num(speed, 0))
    } catch (e) {}
  }
  function soundOf(name) {
    if (!SoundEvents) return null
    try {
      var ev = SoundEvents[name]
      if (ev === undefined || ev === null) return null
      try { if (typeof ev.value === 'function') ev = ev.value() } catch (e1) {}
      return ev
    } catch (e2) { return null }
  }
  function fxSoundAt(p, name, vol, pitch, x, y, z) {
    try {
      var ev = soundOf(name)
      if (!ev) return
      var src = SoundSource ? SoundSource.PLAYERS : null
      var lv = levelOf(p)
      if (lv && typeof lv.playSound === 'function') {
        lv.playSound(null, num(x, 0), num(y, 64), num(z, 0), ev, src, num(vol, 1), num(pitch, 1))
        return
      }
      if (p && typeof p.playNotifySound === 'function') p.playNotifySound(ev, src, num(vol, 1), num(pitch, 1))
    } catch (e) {}
  }
  function fxSound(p, name, vol, pitch) {
    var pos = posOf(p)
    if (!pos) return
    fxSoundAt(p, name, vol, pitch, pos.x, pos.y + 1, pos.z)
  }

  // ── 카메라 흔들림 패킷 ───────────────────────────────────────────
  function shakeOne(target, power, ms) {
    if (!target || typeof target.sendData !== 'function') return
    SEED = (SEED * 1103515245 + 12345) & 0x7fffffff
    try {
      target.sendData(CH_FX, {
        act: 'shake',
        power: Math.max(0, Math.min(1.3, num(power, 0.5))),
        ms: Math.max(100, Math.min(400, Math.round(num(ms, 200)))),
        seed: SEED % 997
      })
    } catch (e) { warnOnce('shake', e) }
  }
  // 본인 + (radius>0 이면) 근처 RRPG 플레이어에게 흔들림 전송
  function shakeNear(p, power, ms, radius) {
    if (!p) return
    var center = posOf(p)
    if (!center) return
    var r = num(radius, 0)
    if (!(r > 0)) { shakeOne(p, power, ms); return }
    var server = null
    try { server = p.server } catch (e0) { server = null }
    var sent = 0
    var players = playersOf(server)
    for (var i = 0; i < players.length; i++) {
      var q = players[i]
      if (!q) continue
      if (entityDimId(q) !== DIM) continue
      var qp = posOf(q)
      if (!qp) continue
      var dx = qp.x - center.x, dz = qp.z - center.z
      if (dx * dx + dz * dz > r * r) continue
      shakeOne(q, power, ms)
      sent++
    }
    if (sent === 0 || players.length === 0) shakeOne(p, power, ms)
  }

  // ── 스킬별 연출 ──────────────────────────────────────────────────
  function fxShieldRush(p, phase, info) {
    var pos = posOf(p)
    if (!pos) return
    var h = (info && info.dir) ? info.dir : hLook(p)
    var hits = info ? num(info.hits, 0) : 0
    var i, d
    // 돌진 궤적 — 앞쪽 1.5 · 3 · 4.5 칸에 충격파와 먼지
    for (i = 1; i <= 3; i++) {
      d = i * 1.5
      fxParticle(p, 'SWEEP_ATTACK', pos.x + h.x * d, pos.y + 1.0, pos.z + h.z * d, 3, 0.5, 0.25, 0.5, 0.0)
      fxParticle(p, 'CLOUD', pos.x + h.x * d, pos.y + 0.3, pos.z + h.z * d, 6, 0.5, 0.15, 0.5, 0.04)
      fxParticle(p, 'CRIT', pos.x + h.x * d, pos.y + 1.1, pos.z + h.z * d, 4, 0.4, 0.3, 0.4, 0.15)
      fxParticle(p, 'ENCHANTED_HIT', pos.x + h.x * d, pos.y + 1.2, pos.z + h.z * d, 2, 0.3, 0.3, 0.3, 0.1)
    }
    // 발밑 먼지 고리
    fxParticle(p, 'CLOUD', pos.x, pos.y + 0.15, pos.z, 14, 0.9, 0.05, 0.9, 0.05)
    fxParticle(p, 'SMOKE', pos.x, pos.y + 0.4, pos.z, 8, 0.6, 0.15, 0.6, 0.03)
    fxSound(p, 'ITEM_SHIELD_BLOCK', 1.2, 0.85)
    fxSound(p, 'ITEM_TRIDENT_RIPTIDE_2', 0.9, 0.75)
    fxSound(p, 'ENTITY_PLAYER_ATTACK_SWEEP', 1.4, 0.7)
    fxSound(p, 'ENTITY_PLAYER_ATTACK_KNOCKBACK', 0.8, 0.9)
    if (hits > 0) {
      fxSound(p, 'ENTITY_PLAYER_ATTACK_STRONG', 1.1, 0.8)
      fxSound(p, 'BLOCK_ANVIL_LAND', 0.35, 1.4)
      fxParticle(p, 'SMASH', pos.x + h.x * 2.0, pos.y + 1.0, pos.z + h.z * 2.0, 4, 0.5, 0.2, 0.5, 0.0)
      fxParticle(p, 'DAMAGE_INDICATOR', pos.x + h.x * 2.0, pos.y + 1.2, pos.z + h.z * 2.0, 6, 0.5, 0.4, 0.5, 0.2)
    }
    shakeNear(p, hits > 0 ? 1.0 : 0.8, 240, 0)
  }

  function fxWhirlSlash(p, phase, info) {
    var pos = posOf(p)
    if (!pos) return
    var r = info ? num(info.radius, 4.5) : 4.5
    var hits = info ? num(info.hits, 0) : 0
    var k, ang, rr
    // 두 겹의 원형 참격 — 바깥/안쪽 고리
    for (k = 0; k < 2; k++) {
      rr = (k === 0 ? r * 0.72 : r * 0.42)
      for (ang = 0; ang < Math.PI * 2; ang += Math.PI / 8) {
        fxParticle(p, 'SWEEP_ATTACK', pos.x + Math.cos(ang) * rr, pos.y + 1.0 + k * 0.15, pos.z + Math.sin(ang) * rr, 1, 0.08, 0.05, 0.08, 0.0)
      }
    }
    fxParticle(p, 'SWEEP_ATTACK', pos.x, pos.y + 1.0, pos.z, 18, r * 0.55, 0.2, r * 0.55, 0.05)
    fxParticle(p, 'CRIT', pos.x, pos.y + 0.9, pos.z, 20, r * 0.55, 0.4, r * 0.55, 0.15)
    fxParticle(p, 'ENCHANTED_HIT', pos.x, pos.y + 1.1, pos.z, 10, r * 0.5, 0.3, r * 0.5, 0.1)
    fxParticle(p, 'CLOUD', pos.x, pos.y + 0.2, pos.z, 16, r * 0.45, 0.05, r * 0.45, 0.04)
    fxSound(p, 'ENTITY_PLAYER_ATTACK_SWEEP', 1.6, 0.65)
    fxSound(p, 'ENTITY_PLAYER_ATTACK_SWEEP', 1.1, 0.95)
    fxSound(p, 'ENTITY_PLAYER_ATTACK_STRONG', 0.9, 1.0)
    fxSound(p, 'ITEM_TRIDENT_RIPTIDE_1', 0.7, 1.15)
    if (hits > 0) {
      fxParticle(p, 'SWEEP_ATTACK', pos.x, pos.y + 1.0, pos.z, 8, r * 0.7, 0.3, r * 0.7, 0.08)
      fxSound(p, 'ENTITY_PLAYER_ATTACK_CRIT', 0.8, 0.9)
    }
    shakeNear(p, hits > 0 ? 0.85 : 0.45, 220, 0)
  }

  function fxBackstab(p, phase, info) {
    var x = info ? num(info.x, p ? num(p.x, 0) : 0) : 0
    var y = info ? num(info.y, p ? num(p.y, 64) + 1 : 65) : 65
    var z = info ? num(info.z, p ? num(p.z, 0) : 0) : 0
    // 등 뒤 암습 — 순간적인 검은 연기 + 보랏빛/붉은 섬광
    fxParticle(p, 'CRIT', x, y, z, 22, 0.5, 0.6, 0.5, 0.28)
    fxParticle(p, 'ENCHANTED_HIT', x, y, z, 12, 0.4, 0.5, 0.4, 0.18)
    fxParticle(p, 'DAMAGE_INDICATOR', x, y + 0.2, z, 6, 0.35, 0.4, 0.35, 0.12)
    fxParticle(p, 'SMOKE', x, y, z, 14, 0.45, 0.5, 0.45, 0.03)
    fxParticle(p, 'LARGE_SMOKE', x, y, z, 4, 0.35, 0.35, 0.35, 0.02)
    fxSoundAt(p, 'ENTITY_PLAYER_ATTACK_CRIT', 1.3, 0.85, x, y, z)
    fxSoundAt(p, 'ENTITY_PLAYER_ATTACK_STRONG', 1.0, 1.1, x, y, z)
    fxSoundAt(p, 'ENTITY_ILLUSIONER_MIRROR_MOVE', 0.7, 1.2, x, y, z)
    shakeNear(p, 0.7, 200, 0)
  }

  function fxShadowStep(p, phase, info) {
    var from = (info && info.from) ? info.from : null
    var to = (info && info.to) ? info.to : posOf(p)
    if (!from || !to) return
    // 출발 — 검은 연기와 보랏빛 잔상
    fxParticle(p, 'LARGE_SMOKE', from.x, from.y + 1.0, from.z, 16, 0.35, 0.55, 0.35, 0.02)
    fxParticle(p, 'SMOKE', from.x, from.y + 0.8, from.z, 20, 0.4, 0.5, 0.4, 0.02)
    fxParticle(p, 'PORTAL', from.x, from.y + 1.0, from.z, 14, 0.35, 0.45, 0.35, 0.25)
    fxParticle(p, 'REVERSE_PORTAL', from.x, from.y + 1.0, from.z, 6, 0.3, 0.4, 0.3, 0.1)
    // 이동 경로 잔상
    var dx = to.x - from.x, dy = to.y - from.y, dz = to.z - from.z
    var dist = Math.sqrt(dx * dx + dy * dy + dz * dz)
    var steps = Math.max(1, Math.min(12, Math.floor(dist / 0.8)))
    var k
    for (k = 1; k <= steps; k++) {
      var f = k / (steps + 1)
      fxParticle(p, 'SMOKE', from.x + dx * f, from.y + dy * f + 0.9, from.z + dz * f, 3, 0.15, 0.2, 0.15, 0.01)
      fxParticle(p, 'PORTAL', from.x + dx * f, from.y + dy * f + 1.0, from.z + dz * f, 2, 0.1, 0.15, 0.1, 0.05)
    }
    // 도착 — 잿빛 연기 + 보라 섬광
    fxParticle(p, 'LARGE_SMOKE', to.x, to.y + 1.0, to.z, 12, 0.35, 0.55, 0.35, 0.02)
    fxParticle(p, 'PORTAL', to.x, to.y + 1.0, to.z, 20, 0.4, 0.45, 0.4, 0.3)
    fxParticle(p, 'END_ROD', to.x, to.y + 1.1, to.z, 8, 0.25, 0.4, 0.25, 0.02)
    fxParticle(p, 'GLOW', to.x, to.y + 1.1, to.z, 4, 0.25, 0.35, 0.25, 0.0)
    fxSound(p, 'ENTITY_ENDERMAN_TELEPORT', 1.1, 1.25)
    fxSound(p, 'ENTITY_ENDERMAN_TELEPORT', 0.7, 0.8)
    fxSound(p, 'ENTITY_ENDERPEARL_THROW', 0.8, 1.1)
    shakeNear(p, 0.35, 150, 0)
  }

  function fxPierceShot(p, phase, info) {
    var pos = posOf(p)
    if (!pos) return
    var d = lookVec(p)
    var eyeY = pos.y + 1.5
    try { if (typeof p.getEyeY === 'function') eyeY = num(p.getEyeY(), pos.y + 1.5) } catch (e0) {}
    var len = info ? num(info.wallT, 24) : 24
    if (!(len > 0)) len = 24
    var steps = 18
    var k, t, f
    for (k = 1; k <= steps; k++) {
      t = len * k / steps
      f = t / len
      fxParticle(p, 'END_ROD', pos.x + d.x * t, eyeY + d.y * t, pos.z + d.z * t, 1, 0, 0, 0, 0)
      if (k % 2 === 0) fxParticle(p, 'ENCHANTED_HIT', pos.x + d.x * t, eyeY + d.y * t, pos.z + d.z * t, 1, 0.03, 0.03, 0.03, 0.01)
      if (k % 3 === 0) fxParticle(p, 'CRIT', pos.x + d.x * t, eyeY + d.y * t, pos.z + d.z * t, 1, 0.05, 0.05, 0.05, 0.0)
    }
    // 시위 터지는 먼지
    fxParticle(p, 'CLOUD', pos.x + d.x * 0.6, eyeY - 0.2, pos.z + d.z * 0.6, 6, 0.15, 0.15, 0.15, 0.02)
    fxParticle(p, 'SWEEP_ATTACK', pos.x + d.x * 0.7, eyeY, pos.z + d.z * 0.7, 2, 0.1, 0.05, 0.1, 0.0)
    fxSound(p, 'ENTITY_ARROW_SHOOT', 1.5, 1.3)
    fxSound(p, 'ENTITY_ARROW_SHOOT', 1.0, 0.9)
    fxSound(p, 'ITEM_TRIDENT_THROW', 0.85, 1.35)
    if (info && num(info.hits, 0) > 0) {
      var hx = pos.x + d.x * len, hy = eyeY + d.y * len, hz = pos.z + d.z * len
      fxParticle(p, 'ENCHANTED_HIT', hx, hy, hz, 10, 0.3, 0.35, 0.3, 0.18)
      fxParticle(p, 'CRIT', hx, hy, hz, 12, 0.3, 0.35, 0.3, 0.2)
      fxSoundAt(p, 'ENTITY_ARROW_HIT', 1.1, 1.1, hx, hy, hz)
    }
    shakeNear(p, 0.55, 170, 0)
  }

  function fxMultiShot(p, phase, info) {
    var pos = posOf(p)
    if (!pos) return
    var eyeY = pos.y + 1.5
    try { if (typeof p.getEyeY === 'function') eyeY = num(p.getEyeY(), pos.y + 1.5) } catch (e0) {}
    var yaw0 = 0, pitch = 0
    try { if (typeof p.getYRot === 'function') yaw0 = Number(p.getYRot()) || 0 } catch (e1) {}
    try { if (typeof p.getXRot === 'function') pitch = Number(p.getXRot()) || 0 } catch (e2) {}
    var rays = info ? Math.max(1, Math.floor(num(info.rays, 3))) : 3
    var spread = 14
    var cp = Math.cos(pitch * Math.PI / 180)
    var r, k, s
    for (r = 0; r < rays; r++) {
      var off = (r - (rays - 1) / 2) * spread * Math.PI / 180
      var yaw = yaw0 * Math.PI / 180 + off
      var dx = -Math.sin(yaw) * cp, dy = -Math.sin(pitch * Math.PI / 180), dz = Math.cos(yaw) * cp
      var len = 14
      for (k = 1; k <= 14; k++) {
        s = len * k / 14
        fxParticle(p, 'CRIT', pos.x + dx * s, eyeY + dy * s, pos.z + dz * s, 1, 0.02, 0.02, 0.02, 0.0)
        if (k % 3 === 0) fxParticle(p, 'ENCHANTED_HIT', pos.x + dx * s, eyeY + dy * s, pos.z + dz * s, 1, 0.03, 0.03, 0.03, 0.01)
      }
    }
    fxParticle(p, 'SWEEP_ATTACK', pos.x, eyeY - 0.2, pos.z, 4, 0.35, 0.1, 0.35, 0.0)
    fxParticle(p, 'CLOUD', pos.x, eyeY - 0.4, pos.z, 8, 0.3, 0.1, 0.3, 0.02)
    fxSound(p, 'ENTITY_ARROW_SHOOT', 1.35, 0.95)
    fxSound(p, 'ENTITY_ARROW_SHOOT', 1.15, 1.15)
    fxSound(p, 'ENTITY_ARROW_SHOOT', 1.0, 1.35)
    if (info && num(info.hits, 0) > 0) fxSound(p, 'ENTITY_ARROW_HIT', 0.9, 1.1)
    shakeNear(p, 0.4, 160, 0)
  }

  function fxFireball(p, phase, info) {
    var hits = info ? num(info.hits, 0) : 0
    if (phase === 'hit') {
      var x = info ? num(info.x, 0) : 0
      var y = info ? num(info.y, 65) : 65
      var z = info ? num(info.z, 0) : 0
      var r = info ? num(info.radius, 3.2) : 3.2
      fxParticle(p, 'EXPLOSION', x, y, z, 1, 0, 0, 0, 0)
      fxParticle(p, 'FLAME', x, y, z, 40, r * 0.45, r * 0.4, r * 0.45, 0.08)
      fxParticle(p, 'SOUL_FIRE_FLAME', x, y, z, 18, r * 0.35, r * 0.3, r * 0.35, 0.05)
      fxParticle(p, 'LAVA', x, y, z, 14, r * 0.35, r * 0.3, r * 0.35, 0.0)
      fxParticle(p, 'LARGE_SMOKE', x, y, z, 18, r * 0.4, r * 0.35, r * 0.4, 0.03)
      fxParticle(p, 'SMOKE', x, y + 0.3, z, 24, r * 0.5, r * 0.3, r * 0.5, 0.05)
      fxSoundAt(p, 'ENTITY_GENERIC_EXPLODE', 1.8, 1.05, x, y, z)
      fxSoundAt(p, 'ENTITY_GENERIC_EXPLODE', 0.9, 0.75, x, y, z)
      fxSoundAt(p, 'ENTITY_BLAZE_SHOOT', 1.1, 0.9, x, y, z)
      fxSoundAt(p, 'BLOCK_FIRE_EXTINGUISH', 1.0, 0.8, x, y, z)
      shakeNear(p, 0.95, 260, 14)
      return
    }
    // 발사 순간 — 손앞 불씨 + 매캐한 소리
    var pp = posOf(p)
    if (!pp) return
    var d = lookVec(p)
    fxParticle(p, 'FLAME', pp.x + d.x * 0.8, pp.y + 1.4, pp.z + d.z * 0.8, 10, 0.15, 0.15, 0.15, 0.03)
    fxParticle(p, 'SOUL_FIRE_FLAME', pp.x + d.x * 1.0, pp.y + 1.4, pp.z + d.z * 1.0, 5, 0.1, 0.1, 0.1, 0.02)
    fxParticle(p, 'SMOKE', pp.x + d.x * 0.8, pp.y + 1.4, pp.z + d.z * 0.8, 6, 0.15, 0.15, 0.15, 0.02)
    fxSound(p, 'ENTITY_BLAZE_SHOOT', 1.1, 0.95)
    fxSound(p, 'ITEM_FIRECHARGE_USE', 0.9, 1.1)
    shakeNear(p, 0.45, 160, 0)
  }

  function fxLightning(p, phase, info) {
    var x = info ? num(info.x, p ? num(p.x, 0) : 0) : 0
    var y = info ? num(info.y, 65) : 65
    var z = info ? num(info.z, p ? num(p.z, 0) : 0) : 0
    fxParticle(p, 'ELECTRIC_SPARK', x, y, z, 48, 0.55, 1.4, 0.55, 0.3)
    fxParticle(p, 'END_ROD', x, y, z, 18, 0.3, 1.8, 0.3, 0.05)
    fxParticle(p, 'LIGHT', x, y + 1.2, z, 2, 0.1, 0.1, 0.1, 0.0)
    fxParticle(p, 'FLASH', x, y + 1.0, z, 1, 0, 0, 0, 0)
    fxParticle(p, 'CLOUD', x, y - 0.3, z, 14, 0.6, 0.1, 0.6, 0.05)
    fxParticle(p, 'SMOKE', x, y, z, 16, 0.45, 0.3, 0.45, 0.04)
    fxParticle(p, 'CRIT', x, y + 0.4, z, 16, 0.5, 0.8, 0.5, 0.3)
    fxSoundAt(p, 'ENTITY_LIGHTNING_BOLT_THUNDER', 1.9, 1.1, x, y, z)
    fxSoundAt(p, 'ENTITY_LIGHTNING_BOLT_IMPACT', 1.5, 1.15, x, y, z)
    fxSoundAt(p, 'ENTITY_LIGHTNING_BOLT_IMPACT', 0.9, 0.8, x, y, z)
    fxSoundAt(p, 'BLOCK_ANVIL_LAND', 0.4, 1.5, x, y, z)
    shakeNear(p, 1.25, 320, 14)
  }

  function fxHealField(p, phase, info) {
    var pos = posOf(p)
    if (!pos) return
    var r = info ? num(info.radius, 5) : 5
    fxParticle(p, 'HEART', pos.x, pos.y + 1.2, pos.z, 22, r * 0.45, 0.5, r * 0.45, 0.03)
    fxParticle(p, 'VILLAGER_HAPPY', pos.x, pos.y + 0.7, pos.z, 28, r * 0.55, 0.35, r * 0.55, 0.03)
    fxParticle(p, 'ENCHANT', pos.x, pos.y + 1.0, pos.z, 20, r * 0.4, 0.5, r * 0.4, 0.15)
    fxParticle(p, 'CHERRY_LEAVES', pos.x, pos.y + 1.4, pos.z, 14, r * 0.45, 0.3, r * 0.45, 0.02)
    fxParticle(p, 'SPORE_BLOSSOM_AIR', pos.x, pos.y + 0.8, pos.z, 16, r * 0.45, 0.25, r * 0.45, 0.01)
    var k, ang, rr
    for (k = 0; k < 16; k++) {
      ang = k * Math.PI * 2 / 16
      rr = r * 0.85
      fxParticle(p, 'END_ROD', pos.x + Math.cos(ang) * rr, pos.y + 0.25, pos.z + Math.sin(ang) * rr, 1, 0, 0.02, 0, 0.0)
    }
    fxSound(p, 'BLOCK_BREWING_STAND_BREW', 1.3, 1.1)
    fxSound(p, 'BLOCK_AMETHYST_BLOCK_CHIME', 1.1, 1.3)
    fxSound(p, 'BLOCK_AMETHYST_BLOCK_CHIME', 0.8, 1.6)
  }

  function fxBarrier(p, phase, info) {
    var pos = posOf(p)
    if (!pos) return
    var r = info ? num(info.radius, 8) : 8
    var k, ang, rr
    // 수정빛 보호막 — 바깥 고리 + 안쪽 고리
    for (k = 0; k < 20; k++) {
      ang = k * Math.PI * 2 / 20
      rr = r * 0.55
      fxParticle(p, 'ENCHANT', pos.x + Math.cos(ang) * rr, pos.y + 1.0, pos.z + Math.sin(ang) * rr, 1, 0.05, 0.4, 0.05, 0.25)
      fxParticle(p, 'END_ROD', pos.x + Math.cos(ang) * rr, pos.y + 1.0, pos.z + Math.sin(ang) * rr, 1, 0, 0.02, 0, 0.0)
    }
    for (k = 0; k < 12; k++) {
      ang = k * Math.PI * 2 / 12
      rr = r * 0.85
      fxParticle(p, 'GLOW', pos.x + Math.cos(ang) * rr, pos.y + 1.2, pos.z + Math.sin(ang) * rr, 1, 0.05, 0.3, 0.05, 0.0)
    }
    fxParticle(p, 'ENCHANT', pos.x, pos.y + 1.2, pos.z, 30, 0.6, 1.1, 0.6, 0.4)
    fxParticle(p, 'TOTEM_OF_UNDYING', pos.x, pos.y + 1.2, pos.z, 8, 0.35, 0.5, 0.35, 0.05)
    fxSound(p, 'BLOCK_BEACON_ACTIVATE', 1.4, 1.4)
    fxSound(p, 'BLOCK_ENCHANTMENT_TABLE_USE', 1.1, 1.15)
    fxSound(p, 'BLOCK_AMETHYST_BLOCK_CHIME', 1.0, 1.2)
  }

  function emit(p, skillId, phase, info) {
    if (!p) return
    var id = String(skillId || '')
    var args = info || {}
    if (id === 'shield_rush') { fxShieldRush(p, phase, args); return }
    if (id === 'whirl_slash') { fxWhirlSlash(p, phase, args); return }
    if (id === 'backstab') { fxBackstab(p, phase, args); return }
    if (id === 'shadow_step') { fxShadowStep(p, phase, args); return }
    if (id === 'pierce_shot') { fxPierceShot(p, phase, args); return }
    if (id === 'multi_shot') { fxMultiShot(p, phase, args); return }
    if (id === 'fireball') { fxFireball(p, phase, args); return }
    if (id === 'lightning') { fxLightning(p, phase, args); return }
    if (id === 'heal_field') { fxHealField(p, phase, args); return }
    if (id === 'barrier') { fxBarrier(p, phase, args); return }
  }

  var API = {
    CH: CH_FX,
    emit: emit,
    shakeOne: shakeOne,
    shakeNear: shakeNear
  }
  try { S.fxSrv = API } catch (eSet) { warnOnce('attach', eSet) }

  console.info(TAG + ' 로드 완료 — 10종 스킬 파티클·사운드 보강 + 카메라 흔들림 rpg:skillfx')
})()
