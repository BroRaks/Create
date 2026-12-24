// kubejs/server_scripts/RpgSkillTier_Server_v1.js
// 🔥 RRPG 상위 스킬 15종 실행 — 직업 5종 × Lv.10 · Lv.20 · Lv.30 (v1 · 2026-12-22)
//
//   필요: startup_scripts/RpgSkill_Shared_v1.js (상위 스킬 15종 메타데이터)
//         server_scripts/RpgSkill_Server_v1.js (S.srv.util · tryCast · 쿨타임 · 마나 · 무기 제한)
//         server_scripts/RpgSkillTierFx_Server_v1.js (연출)
//   부르는 곳: RpgSkill_Server_v1.js tryCast → executeSkill 기본 분기 → S.srv.tier.cast
//
// ── 스킬 15종 ────────────────────────────────────────────────────
//   전사  Lv.10 대지 분쇄(earth_shatter) · Lv.20 철벽 포효(iron_roar) · Lv.30 용암 일섬(lava_cleave)
//   도적  Lv.10 독날 난무(venom_flurry) · Lv.20 연막 은신(smoke_veil) · Lv.30 심연의 처형(abyss_exec)
//   궁수  Lv.10 질풍 화살비(gale_rain) · Lv.20 속박 덩굴(vine_snare) · Lv.30 성운 유성시(star_meteor)
//   법사  Lv.10 빙결 창(frost_lance) · Lv.20 유성 낙하(meteor_fall) · Lv.30 천벌의 뇌우(thunder_storm)
//   도사  Lv.10 정화의 부적(pure_talisman) · Lv.20 신수 등불(spirit_totem) · Lv.30 선인의 천궁(immortal_palace)
//         · 2026-12-22 밸런스: 정화의 부적 적중 둔화(Slowness I 2초) · 신수 등불 장판 틱 둔화(Slowness I 2초) 추가
//
// ── 규칙 ─────────────────────────────────────────────────────────
//   · tryCast 가 먼저 검사하는 직업 · RRPG 차원 · 해금 레벨 · 쿨타임 · 마나 · 직업/레벨 무기 제한을
//     그대로 통과한 뒤에만 여기가 불린다(쿨타임 저장·마나 차감·발동 안내도 tryCast 가 한다).
//   · 피해/회복 수치는 RpgSkill_Server 의 powerOf → RpgSkill.skillPower 를 그대로 쓴다.
//     물리 직업(전사·도적·궁수)은 manaPower 0 — 마나 비례 추가 피해는 법사·도사만 받는다.
//   · 지형 파괴 없음 — 피해·파티클·사운드·버프만. 블록을 부수거나 Explosion 엔티티를 만들지 않는다.
//   · 상태이상은 바닐라 MobEffectInstance(Resistance·Speed·Strength·Slowness·Poison·Absorption)를 붙인다.
//     클래스를 못 읽으면 조용히 건너뛰고 피해·연출은 그대로 나간다.
//   · 신수 등불 장판은 서버 틱(1초)으로 처리한다.
//
//   Rhino 규칙: var 만 · 화살표 함수/템플릿 금지 · 블록 안 function 선언 금지 · global 새 키 대입 없음.
(function () {
  'use strict'

  var S = (typeof global !== 'undefined' && global) ? global.RpgSkill : null
  if (!S) {
    try { console.error('[RPG상위스킬] startup_scripts/RpgSkill_Shared_v1.js 가 없습니다.') } catch (e0) {}
    return
  }
  var TAG = '[RPG상위스킬]'
  var DIM = S.DIM || 'kubejs:rrpg'

  var WARNED = {}
  function warnOnce(key, err) {
    if (WARNED[key]) return
    WARNED[key] = true
    try { console.error(TAG + ' ' + key + ' 오류: ' + err) } catch (e) {}
  }
  function loadClass(name) {
    try { return Java.loadClass(name) } catch (e) { return null }
  }
  var MobEffects = loadClass('net.minecraft.world.effect.MobEffects')
  var MobEffectInstance = loadClass('net.minecraft.world.effect.MobEffectInstance')
  var MobEffectCategory = loadClass('net.minecraft.world.effect.MobEffectCategory')
  var EffectOk = !!(MobEffects && MobEffectInstance)
  var AttributesCls = loadClass('net.minecraft.world.entity.ai.attributes.Attributes')
  var AttributeModifierCls = loadClass('net.minecraft.world.entity.ai.attributes.AttributeModifier')
  var AttrOpCls = loadClass('net.minecraft.world.entity.ai.attributes.AttributeModifier$Operation')
  var ResourceLocationCls = loadClass('net.minecraft.resources.ResourceLocation')
  var Vec3Cls = loadClass('net.minecraft.world.phys.Vec3')
  var FRENZY = {}   // uuid → { until, amount, op } — 질풍 광기 공격속도 버프 만료용

  // 속도 설정 — KubeJS 2101 은 3-double setDeltaMovement 에 @RemapForJS("setMotion") 이 붙어 JS 에 안 보인다.
  //   실기 "Can't find method ... 3-double 오버로드" 오류를 재현 → Vec3 인자로만 호출한다.
  function setVelocity(e, vx, vy, vz) {
    if (!e) return false
    var x = num(vx, 0), y = num(vy, 0), z = num(vz, 0)
    if (Vec3Cls) {
      try {
        if (typeof e.setDeltaMovement === 'function') { e.setDeltaMovement(new Vec3Cls(x, y, z)); return true }
      } catch (e0) {}
    }
    try { if (typeof e.setMotion === 'function') { e.setMotion(x, y, z); return true } } catch (e1) {}
    return false
  }

  // RpgSkill_Server_v1.js 가 연 공용 도우미 (런타임에 읽는다 — 로드 순서 무관)
  function U() {
    try {
      if (S && S.srv && S.srv.util) return S.srv.util
    } catch (e0) {}
    return null
  }

  // ── 상위 스킬 id 목록 ────────────────────────────────────────────
  var TIER_IDS = {
    earth_shatter: 1, iron_roar: 1, lava_cleave: 1,
    earth_shatter_greatsword: 1, iron_roar_greatsword: 1, lava_cleave_greatsword: 1,
    venom_flurry: 1, smoke_veil: 1, abyss_exec: 1,
    venom_flurry_dual: 1, smoke_veil_dual: 1, abyss_exec_dual: 1,
    gale_rain: 1, vine_snare: 1, star_meteor: 1,
    gale_rain_longbow: 1, vine_snare_longbow: 1, star_meteor_longbow: 1,
    frost_lance: 1, meteor_fall: 1, thunder_storm: 1,
    frost_lance_tome: 1, meteor_fall_tome: 1, thunder_storm_tome: 1,
    pure_talisman: 1, spirit_totem: 1, immortal_palace: 1,
    pure_talisman_fan: 1, spirit_totem_fan: 1, immortal_palace_fan: 1
  }
  function isTierSkill(id) {
    return !!TIER_IDS[String(id || '')]
  }

  // ── 수치 도우미 ──────────────────────────────────────────────────
  function num(v, defVal) {
    var n = Number(v)
    return isFinite(n) ? n : defVal
  }
  function clamp(v, lo, hi) {
    var n = num(v, lo)
    if (n < lo) return lo
    if (n > hi) return hi
    return n
  }
  function sinSafe(a) {
    var x = Number(a)
    if (!isFinite(x)) return 0
    try { var v = Math.sin(x); return isFinite(v) ? v : 0 } catch (e) { return 0 }
  }
  function cosSafe(a) {
    var x = Number(a)
    if (!isFinite(x)) return 0
    try { var v = Math.cos(x); return isFinite(v) ? v : 0 } catch (e) { return 0 }
  }
  function round2(v) { return Math.round(num(v, 0) * 100) / 100 }

  // ── 상태이상 (바닐라 MobEffect) ──────────────────────────────────
  // 1.21.1 필드 이름은 Mojang 매핑 기준. 버전에 따라 다른 이름도 함께 시도한다.
  function effectHolder(names) {
    if (!MobEffects) return null
    var i, nm, ev
    for (i = 0; i < names.length; i++) {
      nm = names[i]
      try {
        ev = MobEffects[nm]
        if (ev !== undefined && ev !== null) return ev
      } catch (e) {}
    }
    return null
  }
  function addEffect(target, names, ticks, amp) {
    if (!target || !EffectOk) return false
    var holder = effectHolder(names)
    if (!holder) return false
    var t = Math.max(1, Math.floor(num(ticks, 100)))
    var a = Math.max(0, Math.floor(num(amp, 0)))
    var inst = null
    try {
      inst = new MobEffectInstance(holder, t, a)
    } catch (e1) {
      try {
        var raw = holder
        try { if (typeof holder.value === 'function') raw = holder.value() } catch (eH) {}
        inst = new MobEffectInstance(raw, t, a)
      } catch (e2) { warnOnce('effect', e2) }
    }
    if (!inst) return false
    try { target.addEffect(inst); return true } catch (e3) { warnOnce('addEffect', e3) }
    return false
  }
  var HARMFUL_NAMES = [
    ['POISON'], ['WITHER'], ['MOVEMENT_SLOWDOWN', 'SLOWNESS'], ['WEAKNESS'], ['BLINDNESS'],
    ['CONFUSION', 'NAUSEA'], ['HUNGER'], ['DIG_SLOWDOWN', 'MINING_FATIGUE'], ['LEVITATION'],
    ['DARKNESS'], ['UNLUCK'], ['BAD_OMEN'], ['OOZING'], ['WEAVING'], ['WIND_CHARGED'],
    ['INFESTED'], ['TRIAL_OMEN'], ['RAID_OMEN']
  ]
  function cleanseHarmful(target) {
    if (!target || !MobEffects) return 0
    var n = 0
    var i, holder
    for (i = 0; i < HARMFUL_NAMES.length; i++) {
      holder = effectHolder(HARMFUL_NAMES[i])
      if (!holder) continue
      try {
        if (typeof target.removeEffect === 'function') { target.removeEffect(holder); n++ }
      } catch (e1) {
        try {
          var raw = holder
          if (typeof holder.value === 'function') raw = holder.value()
          if (typeof target.removeEffect === 'function') { target.removeEffect(raw); n++ }
        } catch (e2) {}
      }
    }
    return n
  }
  function liftTarget(e, up) {
    if (!e) return
    var v = num(up, 0.5)
    if (!(v > 0)) return
    try {
      setVelocity(e, 0, v, 0)
      try { e.hasImpulse = true } catch (eI) {}
      try { e.hurtMarked = true } catch (eH) {}
    } catch (e1) {
      try { setVelocity(e, 0, v, 0) } catch (e2) {}
    }
  }

  // ── 속성 모디파이어(질풍 광기 공격속도) ─────────────────────────
  function attrHolderOf(name) {
    if (!AttributesCls) return null
    try { return AttributesCls[name] || null } catch (e0) { return null }
  }
  function rlOf(path) {
    if (!ResourceLocationCls) return path
    try {
      if (typeof ResourceLocationCls.parse === 'function') return ResourceLocationCls.parse(String(path))
      if (typeof ResourceLocationCls.fromNamespaceAndPath === 'function') {
        var s = String(path)
        var c = s.indexOf(':')
        if (c > 0) return ResourceLocationCls.fromNamespaceAndPath(s.substring(0, c), s.substring(c + 1))
      }
    } catch (e0) {}
    return path
  }
  function setAttrModifier(p, attrName, idPath, amount, op) {
    var holder = attrHolderOf(attrName)
    var id = rlOf(idPath)
    if (!p || !holder || !op) return false
    try {
      if (typeof p.removeAttribute === 'function') p.removeAttribute(holder, id)
    } catch (e0) {
      try {
        var inst0 = (typeof p.getAttribute === 'function') ? p.getAttribute(holder) : null
        if (inst0 && typeof inst0.removeModifier === 'function') inst0.removeModifier(id)
      } catch (e0b) {}
    }
    if (!amount) return true
    try {
      if (typeof p.modifyAttribute === 'function') {
        p.modifyAttribute(holder, id, Number(amount), op)
        return true
      }
    } catch (e1) {}
    try {
      var inst = (typeof p.getAttribute === 'function') ? p.getAttribute(holder) : null
      if (AttributeModifierCls && inst) {
        var mod = null
        try { mod = new AttributeModifierCls(id, Number(amount), op) } catch (e2) { mod = null }
        if (mod) {
          if (typeof inst.addTransientModifier === 'function') inst.addTransientModifier(mod)
          else if (typeof inst.addModifier === 'function') inst.addModifier(mod)
          return true
        }
      }
    } catch (e3) { warnOnce('attr_mod', e3) }
    return false
  }
  function applyFrenzy(p, ticks, addAmount) {
    var amount = num(addAmount, 0.6)
    if (!(amount > 0)) return false
    var op = AttrOpCls ? (AttrOpCls.ADD_VALUE || 'add') : 'add'
    var ok = setAttrModifier(p, 'ATTACK_SPEED', 'raks:skill_frenzy', amount, op)
    var u = U()
    var uid = (u && typeof u.uuidStr === 'function') ? u.uuidStr(p) : ''
    if (uid) {
      FRENZY[uid] = {
        until: Date.now() + Math.max(1, Math.floor(num(ticks, 120))) * 50,
        amount: amount, op: op
      }
    }
    return ok
  }
  function frenzyTick(server) {
    var now = Date.now()
    var u = U()
    var list = (u && typeof u.playersOf === 'function') ? u.playersOf(server) : []
    var i, p, uid, fk
    for (i = 0; i < list.length; i++) {
      p = list[i]
      if (!p) continue
      uid = (u && typeof u.uuidStr === 'function') ? u.uuidStr(p) : ''
      if (!uid || !FRENZY[uid]) continue
      if (FRENZY[uid].until <= now) {
        setAttrModifier(p, 'ATTACK_SPEED', 'raks:skill_frenzy', 0, FRENZY[uid].op)
        delete FRENZY[uid]
      }
    }
    for (fk in FRENZY) {
      if (FRENZY.hasOwnProperty(fk) && FRENZY[fk].until < now - 60000) delete FRENZY[fk]
    }
  }

  // ── 플레이어 · 파티 · 적 찾기 ────────────────────────────────────
  function partyAffected(p, radius) {
    var u = U()
    var out = []
    if (!u || !p) return out
    if (out.indexOf(p) < 0) out.push(p)
    var pos = u.posOf(p)
    if (!pos) return out
    var server = null
    try { server = p.server } catch (e0) { server = null }
    var list = u.playersOf(server)
    var members = []
    try { members = u.partyMemberUuids(p) } catch (eP) { members = [] }
    var uid = u.uuidStr(p)
    var i, q, qu, qp, dx, dz, dy
    for (i = 0; i < list.length; i++) {
      q = list[i]
      if (!q || !u.isPlayerLike(q) || q === p) continue
      if (u.entityDimId(q) !== DIM) continue
      qu = u.uuidStr(q)
      if (qu !== uid && members.indexOf(qu) < 0) continue
      qp = u.posOf(q)
      if (!qp) continue
      dx = qp.x - pos.x; dz = qp.z - pos.z; dy = qp.y - pos.y
      if (dx * dx + dz * dz > radius * radius) continue
      if (Math.abs(dy) > 4.0) continue
      out.push(q)
    }
    return out
  }
  function mobsInRadius(p, cx, cy, cz, radius, dyLimit) {
    var u = U()
    var out = []
    if (!u || !p) return out
    var list = u.entitiesAround(p)
    var i, e, ep, dx, dz
    var r2 = radius * radius
    for (i = 0; i < list.length; i++) {
      e = list[i]
      if (!u.isAttackableMob(p, e)) continue
      ep = u.posOf(e)
      if (!ep) continue
      dx = ep.x - cx; dz = ep.z - cz
      if (dx * dx + dz * dz > r2) continue
      if (Math.abs(ep.y - cy) > dyLimit) continue
      out.push(e)
    }
    return out
  }
  function faceMobsInCone(p, range, minDot) {
    var u = U()
    var out = []
    if (!u || !p) return out
    var pos = u.posOf(p)
    if (!pos) return out
    var h = u.hLookVec(p)
    var list = u.entitiesAround(p)
    var i, e, ep, dx, dz, d, dot
    for (i = 0; i < list.length; i++) {
      e = list[i]
      if (!u.isAttackableMob(p, e)) continue
      ep = u.posOf(e)
      if (!ep) continue
      dx = ep.x - pos.x; dz = ep.z - pos.z
      if (Math.abs(ep.y - pos.y) > 3.0) continue
      d = Math.sqrt(dx * dx + dz * dz)
      if (d > range) continue
      dot = d > 0.001 ? (dx * h.x + dz * h.z) / d : 1
      if (dot < minDot) continue
      out.push(e)
    }
    return out
  }
  // 바라보는 방향의 지면 지점 — 시선이 블록에 닿으면 그 앞, 아니면 그 끝에서 아래로 내려가 바닥을 찾는다
  function groundAim(p, maxRange) {
    var u = U()
    if (!u || !p) return null
    var eye = u.eyePos(p)
    if (!eye) return null
    var d = u.lookVec(p)
    var lv = u.viewLevel(p)
    var range = Math.max(1, num(maxRange, 12))
    var last = { x: eye.x + d.x * range, y: eye.y + d.y * range, z: eye.z + d.z * range }
    var step = 0.5
    var t, nx, ny, nz
    for (t = 0.5; t <= range + 0.001; t += step) {
      nx = eye.x + d.x * t; ny = eye.y + d.y * t; nz = eye.z + d.z * t
      if (u.isSolidBlock(lv, nx, ny, nz)) break
      last = { x: nx, y: ny, z: nz }
    }
    // 시선이 블록에 막혔으면 last 가 이미 벽 앞 — 그 y 를 기준으로 아래 바닥을 찾는다
    var gx = last.x, gy = last.y, gz = last.z
    var k, found = false
    for (k = 0; k < 80; k++) {
      if (u.isSolidBlock(lv, gx, gy - 0.25, gz)) { found = true; break }
      gy -= 0.25
    }
    if (!found) gy = last.y
    return { x: gx, y: gy, z: gz }
  }
  function lineHits(p, range, radius) {
    var u = U()
    var out = { hits: [], wallT: 0, dir: null, eye: null, len: range }
    if (!u || !p) return out
    var eye = u.eyePos(p)
    if (!eye) return out
    var d = u.lookVec(p)
    var lv = u.viewLevel(p)
    var wallT = u.rayBlockDistance(lv, eye, d, range)
    var list = u.entitiesAround(p)
    var all = u.rayLineHit(p, d, range, radius, list)
    var hits = []
    var i
    for (i = 0; i < all.length; i++) {
      if (all[i].t <= wallT + 0.05) hits.push(all[i])
    }
    out.hits = hits
    out.wallT = wallT
    out.dir = d
    out.eye = eye
    out.len = wallT < range ? wallT : range
    return out
  }
  function hitTargets(p, ids, dmg, knock) {
    var u = U()
    var n = 0
    var i
    for (i = 0; i < ids.length; i++) {
      if (u.hurtTarget(p, ids[i], dmg, knock)) n++
    }
    return n
  }
  function playerPosOf(p) {
    var u = U()
    return u ? u.posOf(p) : null
  }
  function tpPlayer(p, x, y, z, yaw, pitch) {
    var u = U()
    var name = u ? u.playerName(p) : ''
    var ok = false
    try {
      var server = p.server
      if (server && typeof server.runCommandSilent === 'function' && name) {
        server.runCommandSilent('execute in ' + DIM + ' run tp ' + name + ' ' +
          round2(x) + ' ' + (Math.round(num(y, 64) * 1000) / 1000) + ' ' + round2(z) + ' ' +
          (Math.round(num(yaw, 0) * 10) / 10) + ' ' + (Math.round(num(pitch, 0) * 10) / 10))
        ok = true
      }
    } catch (eTp) { warnOnce('tp', eTp) }
    if (!ok) {
      try {
        if (typeof p.teleportTo === 'function') { p.teleportTo(x, y, z); ok = true }
      } catch (eTp2) { warnOnce('tp2', eTp2) }
    }
    return ok
  }

  // ══════════════════════════════════════════════════════════════
  // 전사 (바위/화염 · 황금-호박-백금)
  //   검방(shield) — 방패 강타 · 철벽 포효 · 불굴의 성벽 (탱킹·보호)
  //   대검(greatsword) — 대지 분쇄 · 광전사의 포효 · 용암 일섬 (파쇄·광전사)
  // ══════════════════════════════════════════════════════════════
  // Lv.10 검방 · 방패 강타 — 전방 원뿔 충격파 + 둔화(Slowness) CC + 본인 방패 방어 상승(저항)
  function castShieldBash(p, jobId, skill) {
    var u = U()
    var pos = playerPosOf(p)
    if (!u || !pos) return false
    var h = u.hLookVec(p)
    var range = num(skill.range, 5.0)
    var targets = faceMobsInCone(p, range, 0.5)
    var dmg = u.powerOf(p, jobId, skill)
    var hits = 0
    var i, e
    for (i = 0; i < targets.length; i++) {
      e = targets[i]
      if (u.hurtTarget(p, e, dmg, num(skill.knockback, 0.4))) hits++
      addEffect(e, ['MOVEMENT_SLOWDOWN', 'SLOWNESS'], num(skill.slowTicks, 60), num(skill.slowAmp, 1))
    }
    var rTicks = num(skill.resistTicks, 80)
    if (rTicks > 0) addEffect(p, ['DAMAGE_RESISTANCE', 'RESISTANCE'], rTicks, num(skill.resistAmp, 0))
    u.fxEmit(p, 'earth_shatter', hits > 0 ? 'hit' : 'cast', {
      style: 'shield', x: pos.x, y: pos.y, z: pos.z, range: range, radius: num(skill.radius, 3.2),
      hits: hits, dir: { x: h.x, z: h.z }
    })
    try { if (typeof p.swing === 'function') p.swing() } catch (eSw) {}
    return true
  }
  // Lv.10 대검 · 대지 분쇄 — 전방 원형 지진 충격파(방사형 균열) + 강한 에어본
  function castEarthShatter(p, jobId, skill) {
    if (String(skill.style || 'shield') === 'shield') return castShieldBash(p, jobId, skill)
    var u = U()
    var pos = playerPosOf(p)
    if (!u || !pos) return false
    var h = u.hLookVec(p)
    var reach = Math.min(4.5, num(skill.range, 5.5) - num(skill.radius, 3.5) * 0.45)
    if (!(reach > 1.0)) reach = 3.0
    var cx = pos.x + h.x * reach
    var cz = pos.z + h.z * reach
    var cyl = pos.y
    var dmg = u.powerOf(p, jobId, skill)
    var targets = mobsInRadius(p, cx, cyl, cz, num(skill.radius, 3.5), 3.5)
    var hits = 0
    var i, e, ep, dx, dz, len
    for (i = 0; i < targets.length; i++) {
      e = targets[i]
      if (u.hurtTarget(p, e, dmg, num(skill.knockback, 0.3))) {
        hits++
        ep = u.posOf(e)
        if (ep) {
          dx = ep.x - cx; dz = ep.z - cz
          len = Math.sqrt(dx * dx + dz * dz)
          if (len > 0.01) {
            try {
              setVelocity(e, dx / len * 0.18, num(skill.airLift, 0.85), dz / len * 0.18)
              try { e.hasImpulse = true } catch (eI) {}
            } catch (eMv) { liftTarget(e, num(skill.airLift, 0.85)) }
          } else {
            liftTarget(e, num(skill.airLift, 0.85))
          }
        }
      }
    }
    u.fxEmit(p, 'earth_shatter', hits > 0 ? 'hit' : 'cast', {
      style: 'greatsword', x: cx, y: cyl, z: cz, radius: num(skill.radius, 3.5), hits: hits,
      dir: { x: h.x, z: h.z }
    })
    return true
  }

  // Lv.20 대검 · 광전사의 포효 — 화염 폭발 링 피해 + 본인 힘 버프 + 화염 오라
  function castBerserkerRoar(p, jobId, skill) {
    var u = U()
    var pos = playerPosOf(p)
    if (!u || !pos) return false
    var r = num(skill.radius, 5)
    var ticks = num(skill.durationTicks, 200)
    var dmg = u.powerOf(p, jobId, skill)
    var targets = mobsInRadius(p, pos.x, pos.y, pos.z, r, 4.0)
    var hits = 0
    var i, e
    for (i = 0; i < targets.length; i++) {
      e = targets[i]
      if (u.hurtTarget(p, e, dmg, 0.25)) hits++
    }
    var strong = addEffect(p, ['DAMAGE_BOOST', 'STRENGTH'], ticks, num(skill.strengthAmp, 0))
    u.fxEmit(p, 'iron_roar', 'cast', {
      style: 'greatsword', x: pos.x, y: pos.y, z: pos.z, radius: r,
      hits: hits, affected: 1, buffed: strong ? 1 : 0, dir: u.hLookVec(p)
    })
    try { p.displayClientMessage(Text.of('§6[스킬] 광전사의 포효 — 10초간 힘 I (+3) · 화염 오라'), true) } catch (eMsg) {}
    return true
  }
  // Lv.20 검방 · 철벽 포효 — 주변 황금 방패 돔 + 파티 저항(Resistance) + 흡수(Absorption)
  function castIronRoar(p, jobId, skill) {
    if (String(skill.style || 'shield') === 'greatsword') return castBerserkerRoar(p, jobId, skill)
    var u = U()
    var pos = playerPosOf(p)
    if (!u || !pos) return false
    var r = num(skill.radius, 7)
    var ticks = num(skill.durationTicks, 200)
    var amp = num(skill.resistAmp, 0)
    var aAmp = num(skill.absorbAmp, 1)
    var affected = partyAffected(p, r)
    var buffed = 0
    var absorbed = 0
    var i, q
    for (i = 0; i < affected.length; i++) {
      q = affected[i]
      if (addEffect(q, ['DAMAGE_RESISTANCE', 'RESISTANCE'], ticks, amp)) buffed++
      if (addEffect(q, ['ABSORPTION'], ticks, aAmp)) absorbed++
      try { q.displayClientMessage(Text.of('§6[스킬] 철벽 포효 — 10초간 저항 I(받는 피해 -20%) · 흡수 I'), true) } catch (eMsg) {}
    }
    u.fxEmit(p, 'iron_roar', 'cast', {
      style: 'shield', x: pos.x, y: pos.y, z: pos.z, radius: r, affected: affected.length,
      buffed: buffed, absorbed: absorbed, dir: u.hLookVec(p)
    })
    return true
  }

  // Lv.30 검방 · 불굴의 성벽 (궁극기) — 주변 거대 황금 성벽 결계 + 적 넉백·피해 + 파티 강한 저항·흡수
  function castUnbreakableWall(p, jobId, skill) {
    var u = U()
    var pos = playerPosOf(p)
    if (!u || !pos) return false
    var r = num(skill.radius, 8)
    var ticks = num(skill.durationTicks, 160)
    var dmg = u.powerOf(p, jobId, skill)
    var targets = mobsInRadius(p, pos.x, pos.y, pos.z, r, 4.5)
    var hits = 0
    var i, e, ep, dx, dz, len
    for (i = 0; i < targets.length; i++) {
      e = targets[i]
      if (u.hurtTarget(p, e, dmg, num(skill.knockback, 1.2))) {
        hits++
        ep = u.posOf(e)
        if (ep) {
          dx = ep.x - pos.x; dz = ep.z - pos.z
          len = Math.sqrt(dx * dx + dz * dz)
          if (len > 0.01) {
            try {
              setVelocity(e, dx / len * 0.7, 0.28, dz / len * 0.7)
              try { e.hasImpulse = true } catch (eI2) {}
            } catch (eMv2) {}
          }
        }
      }
    }
    var party = partyAffected(p, r)
    var buffed = 0
    var shielded = 0
    var q
    for (i = 0; i < party.length; i++) {
      q = party[i]
      if (addEffect(q, ['DAMAGE_RESISTANCE', 'RESISTANCE'], ticks, num(skill.resistAmp, 1))) buffed++
      if (addEffect(q, ['ABSORPTION'], ticks, num(skill.absorbAmp, 1))) shielded++
      try { q.displayClientMessage(Text.of('§6[스킬] 불굴의 성벽 — 8초 저항 II(받는 피해 -40%) · 흡수 II'), true) } catch (eMsg2) {}
    }
    u.fxEmit(p, 'lava_cleave', hits > 0 ? 'hit' : 'cast', {
      style: 'shield', x: pos.x, y: pos.y, z: pos.z, radius: r, hits: hits,
      affected: party.length, buffed: buffed, shielded: shielded, ult: 1, dir: u.hLookVec(p)
    })
    try { if (typeof p.swing === 'function') p.swing() } catch (eSw) {}
    return true
  }
  // Lv.30 대검 · 용암 일섬 (궁극기) — 전방 직선 거대 화염-황금 참격파
  function castLavaCleave(p, jobId, skill) {
    if (String(skill.style || 'shield') === 'shield') return castUnbreakableWall(p, jobId, skill)
    var u = U()
    var pos = playerPosOf(p)
    if (!u || !pos) return false
    var info = lineHits(p, num(skill.range, 14), num(skill.radius, 2.4))
    var dmg = u.powerOf(p, jobId, skill)
    var hits = 0
    var i
    for (i = 0; i < info.hits.length; i++) {
      if (u.hurtTarget(p, info.hits[i].ent, dmg, num(skill.knockback, 0.6))) hits++
    }
    var d = info.dir
    u.fxEmit(p, 'lava_cleave', hits > 0 ? 'hit' : 'cast', {
      style: 'greatsword', x: pos.x, y: pos.y, z: pos.z, len: info.len, wallT: info.wallT,
      dx: d ? d.x : 0, dy: d ? d.y : 0, dz: d ? d.z : 0,
      radius: num(skill.radius, 2.4), hits: hits, ult: 1
    })
    try { if (typeof p.swing === 'function') p.swing() } catch (eSw) {}
    return true
  }

  // ══════════════════════════════════════════════════════════════
  // 도적 (번개/심연 · 마젠타-자주-진홍)
  // ══════════════════════════════════════════════════════════════
  // Lv.10 단도 · 맹독 찌르기 — 단일 깊은 찌르기 + 강한 중독(독 II 5초) + 녹보라 송곳 이펙트
  function castVenomStrike(p, jobId, skill, ctx) {
    var u = U()
    var pos = playerPosOf(p)
    if (!u || !pos) return false
    var target = null
    try { target = ctx ? ctx.target : null } catch (e0) {}
    if (!target || !u.isAttackableMob(p, target)) {
      try { if (S.srv && typeof S.srv.keyTargetOf === 'function') target = S.srv.keyTargetOf(p, skill) } catch (e1) {}
    }
    if (!target || !u.isAttackableMob(p, target)) {
      u.sayThrottle(p, 'need_target_' + skill.id, '§7[스킬] ' + String(skill.name || '맹독 찌르기') + ' — 사거리 안에 대상이 없어요.', 900)
      return false
    }
    var tp = u.posOf(target)
    if (!tp) return false
    var dmg = u.powerOf(p, jobId, skill)
    var hits = 0
    if (u.hurtTarget(p, target, dmg, num(skill.knockback, 0))) hits++
    addEffect(target, ['POISON'], num(skill.poisonTicks, 100), num(skill.poisonAmp, 1))
    u.fxEmit(p, 'venom_flurry', hits > 0 ? 'hit' : 'cast', {
      style: 'single', x: tp.x, y: tp.y + 1.05, z: tp.z,
      range: num(skill.range, 4.5), radius: 0.8, hits: hits, target: target, dir: u.hLookVec(p),
      fromX: pos.x, fromY: pos.y + 1.05, fromZ: pos.z
    })
    try { if (typeof p.swing === 'function') p.swing() } catch (eSw) {}
    return true
  }
  // Lv.10 쌍도 · 독날 난무 — 전방 4연속 좌/우 교대 난무 + 중독 + 4갈래 사선 이펙트
  function castVenomFlurry(p, jobId, skill, ctx) {
    if (String(skill.style || 'single') !== 'dual') return castVenomStrike(p, jobId, skill, ctx)
    var u = U()
    var pos = playerPosOf(p)
    if (!u || !pos) return false
    var targets = faceMobsInCone(p, num(skill.range, 4.5), num(skill.coneDot, 0.35))
    var dmg = u.powerOf(p, jobId, skill)
    var times = Math.max(1, Math.floor(num(skill.hits, 4)))
    var hits = 0
    var i, e, k
    for (i = 0; i < targets.length; i++) {
      e = targets[i]
      for (k = 0; k < times; k++) {
        if (u.hurtTarget(p, e, dmg, 0)) hits++
      }
      addEffect(e, ['POISON'], num(skill.poisonTicks, 60), num(skill.poisonAmp, 0))
    }
    u.fxEmit(p, 'venom_flurry', hits > 0 ? 'hit' : 'cast', {
      style: 'dual', x: pos.x, y: pos.y, z: pos.z, range: num(skill.range, 4.5), radius: num(skill.radius, 2.8),
      hits: hits, dir: u.hLookVec(p)
    })
    try { if (typeof p.swing === 'function') p.swing() } catch (eSw) {}
    return true
  }

  // Lv.20 단도 · 암막 은신 — 짙은 연막 + 이동속도 II · 저항 I (생존/이동 집중)
  //       쌍도 · 질풍 광기 — 얇은 자주빛 연무 + 이동속도 I · 공격속도 +0.6 (연타 집중)
  function castSmokeVeil(p, jobId, skill) {
    var u = U()
    var pos = playerPosOf(p)
    if (!u || !pos) return false
    var ticks = num(skill.durationTicks, 120)
    if (String(skill.style || 'single') === 'dual') {
      var spedD = addEffect(p, ['MOVEMENT_SPEED', 'SPEED'], ticks, num(skill.speedAmp, 0))
      var addVal = num(skill.attackSpeedAdd, 0.6)
      var asOk = applyFrenzy(p, ticks, addVal)
      u.fxEmit(p, 'smoke_veil', 'cast', {
        style: 'dual', x: pos.x, y: pos.y, z: pos.z, radius: num(skill.radius, 4),
        sped: spedD ? 1 : 0, attackSpeed: asOk ? 1 : 0, add: addVal
      })
      return true
    }
    var sped = addEffect(p, ['MOVEMENT_SPEED', 'SPEED'], ticks, num(skill.speedAmp, 1))
    var resist = addEffect(p, ['DAMAGE_RESISTANCE', 'RESISTANCE'], ticks, num(skill.resistAmp, 0))
    u.fxEmit(p, 'smoke_veil', 'cast', {
      style: 'single', x: pos.x, y: pos.y, z: pos.z, radius: num(skill.radius, 4),
      sped: sped ? 1 : 0, resist: resist ? 1 : 0
    })
    return true
  }

  // Lv.30 단도 · 심연의 단죄 (궁극기) — 대상 등 뒤 순간이동 → 단일 초고배율 거대 일격 (1000%)
  //       쌍도 · 심연의 쌍처형 (궁극기) — 대상 앞 순간이동 → 범위 3연속 쌍수 X자 회전 처형 (300%×3)
  function castAbyssExec(p, jobId, skill, ctx) {
    var u = U()
    var pos = playerPosOf(p)
    if (!u || !pos) return false
    var target = null
    try { target = ctx ? ctx.target : null } catch (e0) {}
    if (!target || !u.isAttackableMob(p, target)) {
      try { if (typeof S.srv.keyTargetOf === 'function') target = S.srv.keyTargetOf(p, skill) } catch (eT) {}
    }
    if (!target || !u.isAttackableMob(p, target)) {
      u.sayThrottle(p, 'need_target_' + skill.id, '§7[스킬] ' + String(skill.name || '심연의 단죄') + ' — 사거리 안에 대상이 없어요.', 900)
      return false
    }
    var tp = u.posOf(target)
    if (!tp) return false
    var lv = u.viewLevel(p)
    var moved = false
    var k, cx, cz, cy, yawTo, fracs
    var hits = 0
    var i
    var dmg = u.powerOf(p, jobId, skill)
    if (String(skill.style || 'single') === 'dual') {
      // 쌍도 — 대상 앞(플레이어 쪽) 1.6칸 자리 중 빈 곳으로 순간이동
      var dx = pos.x - tp.x, dz = pos.z - tp.z
      var len = Math.sqrt(dx * dx + dz * dz)
      var ux = len > 0.01 ? dx / len : u.hLookVec(p).x
      var uz = len > 0.01 ? dz / len : u.hLookVec(p).z
      fracs = [1.6, 1.2, 2.0, 0.9]
      for (k = 0; k < fracs.length; k++) {
        cx = tp.x + ux * fracs[k]
        cz = tp.z + uz * fracs[k]
        cy = tp.y
        if (!u.isSolidBlock(lv, cx, cy, cz) && !u.isSolidBlock(lv, cx, cy + 1.0, cz)) {
          yawTo = Math.atan2(-(tp.x - cx), (tp.z - cz)) * 180 / Math.PI
          moved = tpPlayer(p, cx, cy, cz, yawTo, 0)
          if (moved) break
        }
      }
      // 범위 3연속 쌍수 X자 회전 처형
      var times = Math.max(1, Math.floor(num(skill.hits, 3)))
      var targets = mobsInRadius(p, tp.x, tp.y, tp.z, num(skill.radius, 2.3), 3.5)
      if (targets.indexOf(target) < 0) targets.push(target)
      for (i = 0; i < targets.length; i++) {
        for (k = 0; k < times; k++) {
          if (u.hurtTarget(p, targets[i], dmg, num(skill.knockback, 0.5))) hits++
        }
      }
      u.fxEmit(p, 'abyss_exec', 'hit', {
        style: 'dual', x: tp.x, y: tp.y, z: tp.z, radius: num(skill.radius, 2.3),
        hits: hits, moved: moved ? 1 : 0, ult: 1,
        fromX: pos.x, fromY: pos.y, fromZ: pos.z, dir: u.hLookVec(p)
      })
      try { if (typeof p.swing === 'function') p.swing() } catch (eSw) {}
      return true
    }
    // 단도 — 대상의 등 뒤(대상이 바라보는 반대쪽) 1.6칸 자리로 순간이동
    var yawT = u.yawOf(target) * Math.PI / 180
    var bx = Math.sin(yawT), bz = -Math.cos(yawT)   // 대상 정면의 반대 = 등 뒤
    fracs = [1.6, 1.2, 2.0, 0.9, 2.4]
    for (k = 0; k < fracs.length; k++) {
      cx = tp.x + bx * fracs[k]
      cz = tp.z + bz * fracs[k]
      cy = tp.y
      if (!u.isSolidBlock(lv, cx, cy, cz) && !u.isSolidBlock(lv, cx, cy + 1.0, cz)) {
        yawTo = Math.atan2(-(tp.x - cx), (tp.z - cz)) * 180 / Math.PI
        moved = tpPlayer(p, cx, cy, cz, yawTo, 0)
        if (moved) break
      }
    }
    if (!moved) {
      // 등 뒤가 막혀 있으면 플레이어 쪽 빈 자리로 폴백
      var fdx = pos.x - tp.x, fdz = pos.z - tp.z
      var fl = Math.sqrt(fdx * fdx + fdz * fdz)
      var fux = fl > 0.01 ? fdx / fl : u.hLookVec(p).x
      var fuz = fl > 0.01 ? fdz / fl : u.hLookVec(p).z
      var fb = [1.2, 1.6, 2.0, 0.9]
      for (k = 0; k < fb.length; k++) {
        cx = tp.x + fux * fb[k]
        cz = tp.z + fuz * fb[k]
        cy = tp.y
        if (!u.isSolidBlock(lv, cx, cy, cz) && !u.isSolidBlock(lv, cx, cy + 1.0, cz)) {
          yawTo = Math.atan2(-(tp.x - cx), (tp.z - cz)) * 180 / Math.PI
          moved = tpPlayer(p, cx, cy, cz, yawTo, 0)
          if (moved) break
        }
      }
    }
    // 단일 초고배율 거대 일격 — 대상 1명만
    if (u.hurtTarget(p, target, dmg, num(skill.knockback, 0.5))) hits++
    u.fxEmit(p, 'abyss_exec', 'hit', {
      style: 'single', x: tp.x, y: tp.y, z: tp.z, radius: 0,
      hits: hits, moved: moved ? 1 : 0, ult: 1,
      fromX: pos.x, fromY: pos.y, fromZ: pos.z, dir: u.hLookVec(p)
    })
    try { if (typeof p.swing === 'function') p.swing() } catch (eSw) {}
    return true
  }

  // ══════════════════════════════════════════════════════════════
  // 궁수 (바람/풀 · 에메랄드-청록-민트-금)
  // ══════════════════════════════════════════════════════════════
  // Lv.10 단궁 · 돌풍 화살비 — 빠른 3파도 다중 화살 낙하 (넓은 범위)
  //      장궁 · 유성 강하 — 단일 지점 묵직한 수직 관통 포격
  function castGaleRain(p, jobId, skill) {
    var u = U()
    if (!u) return false
    var style = String(skill.style || 'shortbow')
    var aim = groundAim(p, num(skill.range, 14))
    if (!aim) return false
    var dmg = u.powerOf(p, jobId, skill)
    var r = num(skill.radius, 4.0)
    var targets = mobsInRadius(p, aim.x, aim.y, aim.z, r, 4.5)
    var times = (style === 'longbow') ? 1 : Math.max(1, Math.floor(num(skill.hits, 3)))
    var hits = 0
    var i, k
    for (k = 0; k < times; k++) {
      for (i = 0; i < targets.length; i++) {
        if (u.hurtTarget(p, targets[i], dmg, 0)) hits++
      }
    }
    u.fxEmit(p, 'gale_rain', hits > 0 ? 'hit' : 'cast', {
      style: style, x: aim.x, y: aim.y, z: aim.z, radius: r, hits: hits, waves: times
    })
    try { if (typeof p.swing === 'function') p.swing() } catch (eSw) {}
    return true
  }

  // Lv.20 단궁 · 회피 덤블링 — 뒤로 도약 + 짧은 이속 증가 + 출발 자리 둔화 덫
  //      장궁 · 속박 덩굴 — 원거리 지정 범위 강한 둔화 속박
  function castVineSnare(p, jobId, skill) {
    var u = U()
    if (!u) return false
    var style = String(skill.style || 'shortbow')
    var pos = playerPosOf(p)
    if (!pos) return false
    if (style === 'shortbow') {
      var lv = u.viewLevel(p)
      var h = u.hLookVec(p)
      var maxR = num(skill.dodgeBack, 4.5)
      var safeX = pos.x, safeY = pos.y, safeZ = pos.z
      var moved = 0
      var step = 0.5
      for (var t = step; t <= maxR + 0.001; t += step) {
        var nx = pos.x - h.x * t
        var ny = pos.y
        var nz = pos.z - h.z * t
        if (!u.isOpenCell(lv, nx, ny, nz) || !u.isOpenCell(lv, nx, ny + 1.0, nz)) break
        safeX = nx; safeY = ny; safeZ = nz
        moved = t
      }
      var ticks = num(skill.durationTicks, 60)
      var sped = addEffect(p, ['MOVEMENT_SPEED', 'SPEED'], ticks, num(skill.speedAmp, 1))
      // 출발 자리 둔화 덫 — 반경 3칸 적 피해 + 둔화 II
      var r = num(skill.radius, 3.0)
      var targets = mobsInRadius(p, pos.x, pos.y, pos.z, r, 3.0)
      var dmg = u.powerOf(p, jobId, skill)
      var hits = hitTargets(p, targets, dmg, 0)
      var i
      for (i = 0; i < targets.length; i++) {
        addEffect(targets[i], ['MOVEMENT_SLOWDOWN', 'SLOWNESS'], ticks, num(skill.slowAmp, 1))
      }
      var movedOk = false
      if (moved >= 1.0) {
        movedOk = tpPlayer(p, safeX, safeY, safeZ, u.yawOf(p), u.pitchOf(p))
      }
      u.fxEmit(p, 'vine_snare', hits > 0 ? 'hit' : 'cast', {
        style: 'shortbow', x: pos.x, y: pos.y, z: pos.z, radius: r, hits: hits,
        toX: movedOk ? safeX : pos.x, toY: movedOk ? safeY : pos.y, toZ: movedOk ? safeZ : pos.z,
        moved: movedOk ? 1 : 0, sped: sped ? 1 : 0, dir: h
      })
      try { if (typeof p.swing === 'function') p.swing() } catch (eSwS) {}
      return true
    }
    var aim = groundAim(p, num(skill.range, 12))
    if (!aim) return false
    var dmg2 = u.powerOf(p, jobId, skill)
    var r2 = num(skill.radius, 4.2)
    var targets2 = mobsInRadius(p, aim.x, aim.y, aim.z, r2, 4.5)
    var hits2 = hitTargets(p, targets2, dmg2, 0)
    var j
    for (j = 0; j < targets2.length; j++) {
      addEffect(targets2[j], ['MOVEMENT_SLOWDOWN', 'SLOWNESS'], num(skill.durationTicks, 80), num(skill.slowAmp, 2))
    }
    u.fxEmit(p, 'vine_snare', hits2 > 0 ? 'hit' : 'cast', {
      style: 'longbow', x: aim.x, y: aim.y, z: aim.z, radius: r2, hits: hits2
    })
    return true
  }

  // Lv.30 단궁 · 바람의 환무 (궁극기) — 주변 360° 고속 에메랄드 화살 폭풍
  //      장궁 · 성운 천공시 (궁극기) — 초장거리 별빛 거대 관통포 + 끝점 확산 대폭발
  function castStarMeteor(p, jobId, skill) {
    var u = U()
    if (!u) return false
    var style = String(skill.style || 'shortbow')
    if (style === 'shortbow') {
      var pos = playerPosOf(p)
      if (!pos) return false
      var dmgS = u.powerOf(p, jobId, skill)
      var rS = num(skill.radius, 5.5)
      var targetsS = mobsInRadius(p, pos.x, pos.y, pos.z, rS, 4.5)
      var times = Math.max(1, Math.floor(num(skill.hits, 2)))
      var hitsS = 0
      var i, k
      for (k = 0; k < times; k++) {
        for (i = 0; i < targetsS.length; i++) {
          if (u.hurtTarget(p, targetsS[i], dmgS, num(skill.knockback, 0))) hitsS++
        }
      }
      u.fxEmit(p, 'star_meteor', hitsS > 0 ? 'hit' : 'cast', {
        style: 'shortbow', x: pos.x, y: pos.y + 1.0, z: pos.z, radius: rS,
        hits: hitsS, waves: times, ult: 1
      })
      try { if (typeof p.swing === 'function') p.swing() } catch (eSwS2) {}
      return true
    }
    var info = lineHits(p, num(skill.range, 28), num(skill.radius, 1.9))
    var dmg = u.powerOf(p, jobId, skill)
    var hitSet = []
    var hits = 0
    var i2, e
    for (i2 = 0; i2 < info.hits.length; i2++) {
      e = info.hits[i2].ent
      if (hitSet.indexOf(e) >= 0) continue
      hitSet.push(e)
      if (u.hurtTarget(p, e, dmg, num(skill.knockback, 0.4))) hits++
    }
    // 확산 대폭발 — 관통선 끝점 반경 4칸 (이미 관통한 적은 제외)
    var dir = info.dir
    var ex = info.eye.x + dir.x * info.len
    var ey = info.eye.y + dir.y * info.len
    var ez = info.eye.z + dir.z * info.len
    var splashR = num(skill.splashRadius, 4.0)
    var splashDmg = dmg * (num(skill.splashCoef, 1.3) / Math.max(0.01, num(skill.coef, 2.1)))
    var area = mobsInRadius(p, ex, ey, ez, splashR, 4.5)
    var splashHits = 0
    for (i2 = 0; i2 < area.length; i2++) {
      e = area[i2]
      if (hitSet.indexOf(e) >= 0) continue
      if (u.hurtTarget(p, e, splashDmg, num(skill.knockback, 0.4))) { hits++; splashHits++ }
    }
    u.fxEmit(p, 'star_meteor', hits > 0 ? 'hit' : 'cast', {
      style: 'longbow',
      sx: info.eye.x, sy: info.eye.y, sz: info.eye.z,
      ex: ex, ey: ey, ez: ez, len: info.len, wallT: info.wallT,
      dx: dir.x, dy: dir.y, dz: dir.z, splashRadius: splashR,
      hits: hits, splashHits: splashHits, ult: 1
    })
    try { if (typeof p.swing === 'function') p.swing() } catch (eSw) {}
    return true
  }

  // ══════════════════════════════════════════════════════════════
  // 법사 (불/번개/빙결/비전 · 지팡이 = 광역·대폭발 / 마도서 = 단일 폭딜)
  // ══════════════════════════════════════════════════════════════
  // Lv.10 지팡이 · 빙하 파열 — 전방 넓은 얼음 가시 파동(부채꼴) + 둔화
  function castGlacialBurst(p, jobId, skill) {
    var u = U()
    var pos = u ? u.posOf(p) : null
    if (!u || !pos) return false
    var range = num(skill.range, 10)
    var half = num(skill.coneDeg, 85) * Math.PI / 360
    var minDot = cosSafe(half)
    if (!(minDot > -0.9)) minDot = 0.7
    var targets = faceMobsInCone(p, range, minDot)
    var dmg = u.powerOf(p, jobId, skill)
    var hits = 0
    var i, e
    for (i = 0; i < targets.length; i++) {
      e = targets[i]
      if (u.hurtTarget(p, e, dmg, 0.15)) hits++
      addEffect(e, ['MOVEMENT_SLOWDOWN', 'SLOWNESS'], num(skill.durationTicks, 60), num(skill.slowAmp, 1))
      try { if (typeof e.setTicksFrozen === 'function') e.setTicksFrozen(Math.max(0, Math.floor(num(skill.freezeTicks, 40)))) } catch (eF0) {}
    }
    var h = u.hLookVec(p)
    u.fxEmit(p, 'frost_lance', hits > 0 ? 'hit' : 'cast', {
      style: 'staff', x: pos.x, y: pos.y + 1.1, z: pos.z,
      dx: h.x, dy: 0, dz: h.z, len: range, radius: num(skill.radius, 4.5), hits: hits
    })
    try { if (typeof p.swing === 'function') p.swing() } catch (eSwG) {}
    return true
  }
  // Lv.10 마도서 · 절대영도 창 — 초장거리 관통 빙결 창 + 강한 둔화/빙결
  function castFrostLance(p, jobId, skill) {
    var u = U()
    if (!u) return false
    var info = lineHits(p, num(skill.range, 24), num(skill.radius, 1.0))
    var dmg = u.powerOf(p, jobId, skill)
    var seen = []
    var hits = 0
    var i, e
    for (i = 0; i < info.hits.length; i++) {
      e = info.hits[i].ent
      if (seen.indexOf(e) >= 0) continue
      seen.push(e)
      if (u.hurtTarget(p, e, dmg, 0.15)) hits++
      addEffect(e, ['MOVEMENT_SLOWDOWN', 'SLOWNESS'], num(skill.durationTicks, 60), num(skill.slowAmp, 1))
      try { if (typeof e.setTicksFrozen === 'function') e.setTicksFrozen(Math.max(0, Math.floor(num(skill.freezeTicks, 100)))) } catch (eF) {}
    }
    var d = info.dir
    u.fxEmit(p, 'frost_lance', hits > 0 ? 'hit' : 'cast', {
      style: 'tome',
      x: info.eye.x, y: info.eye.y, z: info.eye.z,
      dx: d ? d.x : 0, dy: d ? d.y : 0, dz: d ? d.z : 0,
      len: info.len, hits: hits, radius: num(skill.radius, 1.0)
    })
    try { if (typeof p.swing === 'function') p.swing() } catch (eSw) {}
    return true
  }

  // Lv.20 지팡이 · 거대 유성 낙하 — 하늘에서 거대 화염 메테오 낙하 + 초광역 대폭발 (지형 파괴 없음)
  function castMeteorFall(p, jobId, skill) {
    var u = U()
    if (!u) return false
    var aim = groundAim(p, num(skill.range, 16))
    if (!aim) return false
    var dmg = u.powerOf(p, jobId, skill)
    var r = num(skill.radius, 5.5)
    var targets = mobsInRadius(p, aim.x, aim.y, aim.z, r, 5.0)
    var hits = hitTargets(p, targets, dmg, num(skill.knockback, 0.5))
    u.fxEmit(p, 'meteor_fall', 'hit', {
      style: 'staff', x: aim.x, y: aim.y, z: aim.z, radius: r, hits: hits
    })
    try { if (typeof p.swing === 'function') p.swing() } catch (eSw) {}
    return true
  }
  // Lv.20 마도서 · 아르카나 집중포 — 대상 1명에게 마력 붕괴 극폭딜
  function castMeteorFallTome(p, jobId, skill, ctx) {
    var u = U()
    if (!u) return false
    var target = null
    try { target = ctx ? ctx.target : null } catch (e0) {}
    if (!target || !u.isAttackableMob(p, target)) return false
    var tp = u.posOf(target)
    if (!tp) return false
    var dmg = u.powerOf(p, jobId, skill)
    var hit = u.hurtTarget(p, target, dmg, num(skill.knockback, 0.4))
    var tc = u.bodyCenter(target) || { x: tp.x, y: tp.y + 0.9, z: tp.z }
    u.fxEmit(p, 'meteor_fall', hit ? 'hit' : 'cast', {
      style: 'tome', x: tc.x, y: tc.y, z: tc.z, radius: num(skill.radius, 1.6), hits: hit ? 1 : 0
    })
    try { if (typeof p.swing === 'function') p.swing() } catch (eSwT) {}
    return true
  }

  // Lv.30 지팡이 · 천벌의 뇌우 (궁극기) — 범위 안 다중 연속 낙뢰 폭격 + 거대 전격 육각진
  function castThunderStorm(p, jobId, skill) {
    var u = U()
    if (!u) return false
    var aim = groundAim(p, num(skill.range, 14))
    if (!aim) return false
    var dmg = u.powerOf(p, jobId, skill)
    var R = num(skill.radius, 7.0)
    var n = Math.max(1, Math.min(9, Math.floor(num(skill.strikes, 5))))
    var sr = num(skill.strikeRadius, 2.2)
    var strikeR = R * 0.72
    var strikes = []
    var hitCount = {}
    var totalHits = 0
    var i, k, ang, sx, sz, targets, e, key, id
    for (i = 0; i < n; i++) {
      ang = (i * Math.PI * 2 / n) + 0.35
      sx = aim.x + cosSafe(ang) * strikeR
      sz = aim.z + sinSafe(ang) * strikeR
      strikes.push({ x: sx, y: aim.y, z: sz })
      targets = mobsInRadius(p, sx, aim.y, sz, sr, 4.5)
      for (k = 0; k < targets.length; k++) {
        e = targets[k]
        id = u.entityIdNum(e)
        key = String(id)
        hitCount[key] = (hitCount[key] || 0) + 1
        if (hitCount[key] > 3) continue   // 한 낙뢰 폭격에서 같은 적은 최대 3번까지만
        if (u.hurtTarget(p, e, dmg, 0.25)) { totalHits++ }
      }
    }
    u.fxEmit(p, 'thunder_storm', totalHits > 0 ? 'hit' : 'cast', {
      style: 'staff', x: aim.x, y: aim.y, z: aim.z, radius: R, strikeRadius: sr,
      strikes: strikes, hits: totalHits, ult: 1
    })
    try { if (typeof p.swing === 'function') p.swing() } catch (eSw) {}
    return true
  }
  // Lv.30 마도서 · 종말의 마도서 (궁극기) — 단일/소수 대상 3연속 비전 집중 빔 + 별빛 대폭발
  function castThunderStormTome(p, jobId, skill, ctx) {
    var u = U()
    if (!u) return false
    var target = null
    try { target = ctx ? ctx.target : null } catch (e0) {}
    if (!target || !u.isAttackableMob(p, target)) return false
    var tp = u.posOf(target)
    if (!tp) return false
    var tc = u.bodyCenter(target) || { x: tp.x, y: tp.y + 0.9, z: tp.z }
    var dmg = u.powerOf(p, jobId, skill)
    var beams = Math.max(1, Math.min(5, Math.floor(num(skill.hits, 3))))
    var sr = num(skill.radius, 1.6)
    var targets = mobsInRadius(p, tc.x, tc.y, tc.z, sr, 3.0)
    var hitCount = {}
    var totalHits = 0
    var b, k, e, key, id
    if (targets.indexOf(target) < 0) targets.push(target)
    for (b = 0; b < beams; b++) {
      for (k = 0; k < targets.length; k++) {
        e = targets[k]
        id = u.entityIdNum(e)
        key = String(id)
        hitCount[key] = (hitCount[key] || 0) + 1
        if (hitCount[key] > beams) continue
        if (u.hurtTarget(p, e, dmg, 0.15)) { totalHits++ }
      }
    }
    u.fxEmit(p, 'thunder_storm', totalHits > 0 ? 'hit' : 'cast', {
      style: 'tome', x: tc.x, y: tc.y, z: tc.z, radius: sr, target: target,
      beams: beams, hits: totalHits, ult: 1
    })
    try { if (typeof p.swing === 'function') p.swing() } catch (eSwTT) {}
    return true
  }

  // ══════════════════════════════════════════════════════════════
  // 도사 (풀/물/선인 · 비취-옥색-금)
  // ══════════════════════════════════════════════════════════════
  // Lv.10 정화의 부적 — 전방 비취 부적 3연사 피해 + 아군 디버프 해제
  function castPureTalisman(p, jobId, skill) {
    var u = U()
    if (!u) return false
    var eye = u.eyePos(p)
    if (!eye) return false
    var yaw0 = u.yawOf(p) * Math.PI / 180
    var pitch = u.pitchOf(p) * Math.PI / 180
    var cp = cosSafe(pitch), sp = sinSafe(pitch)
    var rays = Math.max(1, Math.min(5, Math.floor(num(skill.rays, 3))))
    var spread = num(skill.spreadDeg, 16)
    var range = num(skill.range, 14)
    var list = u.entitiesAround(p)
    var lv = u.viewLevel(p)
    var dmg = u.powerOf(p, jobId, skill)
    var hitSet = []
    var hits = 0
    var r, off, yaw, dx, dy, dz, wallT, rh, h, e
    for (r = 0; r < rays; r++) {
      off = (r - (rays - 1) / 2) * spread * Math.PI / 180
      yaw = yaw0 + off
      dx = -sinSafe(yaw) * cp; dy = -sp; dz = cosSafe(yaw) * cp
      wallT = u.rayBlockDistance(lv, eye, { x: dx, y: dy, z: dz }, range)
      rh = u.rayLineHit(p, { x: dx, y: dy, z: dz }, range, num(skill.radius, 0.7), list)
      for (h = 0; h < rh.length; h++) {
        if (rh[h].t > wallT) continue
        e = rh[h].ent
        if (hitSet.indexOf(e) >= 0) continue
        hitSet.push(e)
        if (u.hurtTarget(p, e, dmg, 0)) hits++
        // 2026-12-22 밸런스: 정화의 부적 — 맞은 적을 약하게 둔화(Slowness I · 2초)해 서포터 CC 를 보탠다
        addEffect(e, ['MOVEMENT_SLOWDOWN', 'SLOWNESS'], num(skill.slowTicks, 40), num(skill.slowAmp, 0))
      }
    }
    // 아군 디버프 해제 — 나와 8칸 안 파티원
    var party = partyAffected(p, 8)
    var cleansed = 0
    var i
    for (i = 0; i < party.length; i++) {
      var before = 0
      var rem = cleanseHarmful(party[i])
      cleansed += rem
      if (rem > 0) {
        try { party[i].displayClientMessage(Text.of('§a[스킬] 정화의 부적 — 디버프 해제'), true) } catch (eMsg) {}
      }
    }
    u.fxEmit(p, 'pure_talisman', hits > 0 ? 'hit' : 'cast', {
      x: eye.x, y: eye.y, z: eye.z, yaw: u.yawOf(p), pitch: u.pitchOf(p),
      rays: rays, spread: spread, range: range, hits: hits, cleansed: cleansed
    })
    try { if (typeof p.swing === 'function') p.swing() } catch (eSw) {}
    return true
  }

  // Lv.20 신수 등불 — 일정 시간 옥색 영혼 등불 장판 (적 지속 피해 + 아군 소량 회복)
  var ZONES = []   // { owner, ownerName, x, y, z, radius, until, nextTick, dmgPerTick, healPerTick }
  function castSpiritTotem(p, jobId, skill) {
    var u = U()
    var pos = playerPosOf(p)
    if (!u || !pos) return false
    var uid = u.uuidStr(p)
    var i
    for (i = ZONES.length - 1; i >= 0; i--) {
      if (ZONES[i].owner === uid) ZONES.splice(i, 1)
    }
    var durTicks = Math.max(20, Math.floor(num(skill.durationTicks, 160)))
    var interval = Math.max(10, Math.floor(num(skill.tickIntervalTicks, 20)))
    var ticks = Math.max(1, Math.floor(durTicks / interval))
    var total = u.powerOf(p, jobId, skill)
    var perTick = total / ticks
    ZONES.push({
      owner: uid, ownerName: u.playerName(p),
      x: pos.x, y: pos.y, z: pos.z, radius: num(skill.radius, 4.5),
      until: Date.now() + durTicks * 50, nextTick: Date.now() + interval * 50,
      dmgPerTick: perTick, healPerTick: num(skill.healPerTick, 1.5),
      slowTicks: num(skill.slowTicks, 40), slowAmp: num(skill.slowAmp, 0),
      ownerJob: jobId
    })
    u.fxEmit(p, 'spirit_totem', 'cast', {
      x: pos.x, y: pos.y, z: pos.z, radius: num(skill.radius, 4.5), durationTicks: durTicks
    })
    return true
  }
  function totemTick(server) {
    var u = U()
    if (!u) return
    var now = Date.now()
    var players = u.playersOf(server)
    var z, i, j, zone, owner, members, pl, pu, pos, dx, dy, dz, hp, maxHp, healed, hurt, targets, e
    for (z = ZONES.length - 1; z >= 0; z--) {
      zone = ZONES[z]
      if (zone.until < now) { ZONES.splice(z, 1); continue }
      if (zone.nextTick > now) continue
      zone.nextTick = now + 1000
      owner = null
      for (i = 0; i < players.length; i++) {
        if (u.uuidStr(players[i]) === zone.owner) { owner = players[i]; break }
      }
      if (!owner || !u.inRrpg(owner)) { ZONES.splice(z, 1); continue }
      members = []
      try { members = u.partyMemberUuids(owner) } catch (eP) { members = [] }
      if (zone.kind === 'fan') {
        // 부채 · 돌풍 소용돌이 — 적 지속 피해 + 중앙 끌기 + 둔화 CC (아군 회복 없음)
        hurt = 0
        targets = mobsInRadius(owner, zone.x, zone.y, zone.z, zone.radius, 3.5)
        for (i = 0; i < targets.length; i++) {
          e = targets[i]
          if (u.hurtTarget(owner, e, zone.dmgPerTick, 0)) hurt++
          addEffect(e, ['MOVEMENT_SLOWDOWN', 'SLOWNESS'], num(zone.slowTicks, 40), num(zone.slowAmp, 0))
          pullToward(zone.x, zone.z, e, num(zone.pull, 0.35))
        }
        u.fxEmit(owner, 'spirit_totem', 'tick', {
          style: 'fan', x: zone.x, y: zone.y, z: zone.z, radius: zone.radius, hurt: hurt, healed: 0
        })
        continue
      }
      // 적 지속 피해
      hurt = 0
      targets = mobsInRadius(owner, zone.x, zone.y, zone.z, zone.radius, 3.5)
      for (i = 0; i < targets.length; i++) {
        e = targets[i]
        if (u.hurtTarget(owner, e, zone.dmgPerTick, 0)) hurt++
        // 2026-12-22 밸런스: 신수 등불 장판 — 범위 안 적을 1초마다 둔화(Slowness I · 2초)로 붙잡는다
        addEffect(e, ['MOVEMENT_SLOWDOWN', 'SLOWNESS'], num(zone.slowTicks, 40), num(zone.slowAmp, 0))
      }
      // 아군 회복 — 나 + 파티원
      healed = 0
      for (j = 0; j < players.length; j++) {
        pl = players[j]
        if (!pl || !u.isPlayerLike(pl)) continue
        if (!u.inRrpg(pl)) continue
        pu = u.uuidStr(pl)
        if (pu !== zone.owner && members.indexOf(pu) < 0) continue
        pos = u.posOf(pl)
        if (!pos) continue
        dx = pos.x - zone.x; dy = pos.y - zone.y; dz = pos.z - zone.z
        if (dx * dx + dz * dz > zone.radius * zone.radius) continue
        if (Math.abs(dy) > 4.0) continue
        try {
          hp = Number(pl.getHealth())
          maxHp = Number(pl.getMaxHealth())
          if (hp > 0 && hp < maxHp) {
            pl.setHealth(Math.min(maxHp, hp + zone.healPerTick))
            healed++
          }
        } catch (eHeal) {}
      }
      u.fxEmit(owner, 'spirit_totem', 'tick', {
        x: zone.x, y: zone.y, z: zone.z, radius: zone.radius, hurt: hurt, healed: healed
      })
    }
  }

  // Lv.30 선인의 천궁 (궁극기) — 거대 금-비취 6각 천궁 마법진 + 대량 회복+보호막+힘 버프
  function castImmortalPalace(p, jobId, skill) {
    var u = U()
    var pos = playerPosOf(p)
    if (!u || !pos) return false
    var r = num(skill.radius, 9)
    var ticks = num(skill.durationTicks, 200)
    var totalHeal = u.powerOf(p, jobId, skill)
    var party = partyAffected(p, r)
    var healedN = 0
    var shieldN = 0
    var strongN = 0
    var i, q, hp, maxHp, before, after
    for (i = 0; i < party.length; i++) {
      q = party[i]
      try {
        hp = Number(q.getHealth())
        maxHp = Number(q.getMaxHealth())
        if (hp > 0 && maxHp > 0) {
          before = hp
          after = Math.min(maxHp, hp + totalHeal)
          if (after > before + 0.01) { q.setHealth(after); healedN++ }
        }
      } catch (eHeal) {}
      if (addEffect(q, ['ABSORPTION'], ticks, num(skill.shieldAmp, 2))) shieldN++
      if (addEffect(q, ['DAMAGE_BOOST', 'STRENGTH'], ticks, num(skill.strengthAmp, 1))) strongN++
      u.fxParticle(q, 'HEART', Number(q.x), Number(q.y) + 1.2, Number(q.z), 4, 0.3, 0.3, 0.3, 0.02)
      try { q.displayClientMessage(Text.of('§6[스킬] 선인의 천궁 — 대량 회복 + 보호막 + 힘 II (10초)'), true) } catch (eMsg) {}
    }
    u.fxEmit(p, 'immortal_palace', 'cast', {
      x: pos.x, y: pos.y, z: pos.z, radius: r, affected: party.length,
      healed: healedN, shielded: shieldN, strong: strongN, healAmount: totalHeal, ult: 1
    })
    return true
  }

  // ── 도사 부채 트리 상위 3종 (2026-12-22) — 바람 딜 · CC · 밀어내기 ──
  // 적을 (cx, cz) 쪽으로 끌어당긴다 — knockback 의 x/z 비율은 진행 반대 방향이라 (적-중심) 을 준다
  function pullToward(cx, cz, e, strength) {
    if (!e) return
    var u = U()
    if (!u) return
    var ep = u.posOf(e)
    if (!ep) return
    var dx = ep.x - cx, dz = ep.z - cz
    var len = Math.sqrt(dx * dx + dz * dz)
    if (len < 0.35) return
    try {
      e.knockback(num(strength, 0.3), dx / len, dz / len)
      try { e.hurtMarked = true } catch (eH) {}
    } catch (eK) { warnOnce('pull', eK) }
  }
  // Lv.10 태풍 깃부채 — 넓은 전방 강한 바람 참격 + 적 에어본
  function castPureTalismanFan(p, jobId, skill) {
    var u = U()
    if (!u) return false
    var pos = playerPosOf(p)
    if (!pos) return false
    var h = u.hLookVec(p)
    var range = num(skill.range, 8)
    var coneDeg = num(skill.coneDeg, 110)
    var minDot = cosSafe(coneDeg * Math.PI / 360)
    var targets = faceMobsInCone(p, range, minDot)
    var dmg = u.powerOf(p, jobId, skill)
    var lift = num(skill.airLift, 0.85)
    var hits = 0
    var i, e, ep, dx, dz, len
    for (i = 0; i < targets.length; i++) {
      e = targets[i]
      if (u.hurtTarget(p, e, dmg, num(skill.knockback, 0.2))) hits++
      ep = u.posOf(e)
      if (ep) {
        dx = ep.x - pos.x; dz = ep.z - pos.z
        len = Math.sqrt(dx * dx + dz * dz)
        if (len > 0.01) {
          try {
            setVelocity(e, dx / len * 0.15, lift, dz / len * 0.15)
            try { e.hasImpulse = true } catch (eI) {}
            try { e.hurtMarked = true } catch (eH) {}
          } catch (eMv) { liftTarget(e, lift) }
        } else liftTarget(e, lift)
      }
    }
    u.fxEmit(p, 'pure_talisman', hits > 0 ? 'hit' : 'cast', {
      style: 'fan', x: pos.x, y: pos.y, z: pos.z, dir: h, range: range, coneDeg: coneDeg, hits: hits
    })
    try { if (typeof p.swing === 'function') p.swing() } catch (eSw) {}
    return true
  }
  // Lv.20 돌풍 소용돌이 — 회전 회오리 장판(적 지속 피해 + 중앙 끌기 + 둔화 CC)
  function castSpiritTotemFan(p, jobId, skill) {
    var u = U()
    var pos = playerPosOf(p)
    if (!u || !pos) return false
    var uid = u.uuidStr(p)
    var i
    for (i = ZONES.length - 1; i >= 0; i--) {
      if (ZONES[i].owner === uid) ZONES.splice(i, 1)
    }
    var durTicks = Math.max(20, Math.floor(num(skill.durationTicks, 160)))
    var interval = Math.max(10, Math.floor(num(skill.tickIntervalTicks, 20)))
    var ticks = Math.max(1, Math.floor(durTicks / interval))
    var total = u.powerOf(p, jobId, skill)
    var perTick = total / ticks
    ZONES.push({
      kind: 'fan', owner: uid, ownerName: u.playerName(p),
      x: pos.x, y: pos.y, z: pos.z, radius: num(skill.radius, 4.5),
      until: Date.now() + durTicks * 50, nextTick: Date.now() + interval * 50,
      dmgPerTick: perTick, healPerTick: 0,
      slowTicks: num(skill.slowTicks, 40), slowAmp: num(skill.slowAmp, 0),
      pull: num(skill.pull, 0.35), ownerJob: jobId
    })
    u.fxEmit(p, 'spirit_totem', 'cast', {
      style: 'fan', x: pos.x, y: pos.y, z: pos.z, radius: num(skill.radius, 4.5), durationTicks: durTicks
    })
    return true
  }
  // Lv.30 천풍 대선풍 (궁극기) — 거대 비취-황금 회오리 폭풍 다단 피해 + 강한 넉백/둔화
  function castImmortalPalaceFan(p, jobId, skill) {
    var u = U()
    var pos = playerPosOf(p)
    if (!u || !pos) return false
    var r = num(skill.radius, 8)
    var dmg = u.powerOf(p, jobId, skill)
    var times = Math.max(1, Math.min(6, Math.floor(num(skill.hits, 4))))
    var targets = mobsInRadius(p, pos.x, pos.y, pos.z, r, 4.5)
    var hits = 0
    var i, k, e
    for (i = 0; i < targets.length; i++) {
      e = targets[i]
      for (k = 0; k < times; k++) {
        if (u.hurtTarget(p, e, dmg, 0)) hits++
      }
      u.knockAway(p, e, num(skill.knockback, 1.3))
      addEffect(e, ['MOVEMENT_SLOWDOWN', 'SLOWNESS'], num(skill.slowTicks, 80), num(skill.slowAmp, 1))
    }
    u.fxEmit(p, 'immortal_palace', hits > 0 ? 'hit' : 'cast', {
      style: 'fan', x: pos.x, y: pos.y, z: pos.z, radius: r, hits: hits, targets: targets.length, ult: 1
    })
    try { if (typeof p.swing === 'function') p.swing() } catch (eSw) {}
    return true
  }

  // ── 진입점: tryCast → executeSkill 기본 분기에서 불린다 ──────────
  //   2026-12-24 SP 12트리 개편: 새 스킬 id 들은 baseId 로 기존 핸들러 원형을 가리킨다.
  //   skill.id 가 TIER_IDS 에 없으면 skill.baseId 로 라우팅한다(핸들러가 skill.style 로 분기).
  function cast(p, jobId, skill, ctx, now) {
    if (!p || !skill) return false
    var id = String(skill.id || '')
    if (!TIER_IDS[id]) {
      var bid = String(skill.baseId || '')
      if (bid && TIER_IDS[bid]) id = bid
    }
    if (!TIER_IDS[id]) return false
    if (!U()) { warnOnce('util', 'RpgSkill_Server_v1.js 의 S.srv.util 이 없습니다 (서버 재시작 필요)'); return false }
    switch (id) {
      case 'earth_shatter': return castEarthShatter(p, jobId, skill)
      case 'iron_roar': return castIronRoar(p, jobId, skill)
      case 'lava_cleave': return castLavaCleave(p, jobId, skill)
      case 'earth_shatter_greatsword': return castEarthShatter(p, jobId, skill)
      case 'iron_roar_greatsword': return castIronRoar(p, jobId, skill)
      case 'lava_cleave_greatsword': return castLavaCleave(p, jobId, skill)
      case 'venom_flurry': return castVenomFlurry(p, jobId, skill, ctx)
      case 'smoke_veil': return castSmokeVeil(p, jobId, skill)
      case 'abyss_exec': return castAbyssExec(p, jobId, skill, ctx)
      case 'venom_flurry_dual': return castVenomFlurry(p, jobId, skill, ctx)
      case 'smoke_veil_dual': return castSmokeVeil(p, jobId, skill)
      case 'abyss_exec_dual': return castAbyssExec(p, jobId, skill, ctx)
      case 'gale_rain': return castGaleRain(p, jobId, skill)
      case 'vine_snare': return castVineSnare(p, jobId, skill)
      case 'star_meteor': return castStarMeteor(p, jobId, skill)
      case 'gale_rain_longbow': return castGaleRain(p, jobId, skill)
      case 'vine_snare_longbow': return castVineSnare(p, jobId, skill)
      case 'star_meteor_longbow': return castStarMeteor(p, jobId, skill)
      case 'frost_lance': return castGlacialBurst(p, jobId, skill)
      case 'frost_lance_tome': return castFrostLance(p, jobId, skill)
      case 'meteor_fall': return castMeteorFall(p, jobId, skill)
      case 'meteor_fall_tome': return castMeteorFallTome(p, jobId, skill, ctx)
      case 'thunder_storm': return castThunderStorm(p, jobId, skill)
      case 'thunder_storm_tome': return castThunderStormTome(p, jobId, skill, ctx)
      case 'pure_talisman': return castPureTalisman(p, jobId, skill)
      case 'spirit_totem': return castSpiritTotem(p, jobId, skill)
      case 'immortal_palace': return castImmortalPalace(p, jobId, skill)
      case 'pure_talisman_fan': return castPureTalismanFan(p, jobId, skill)
      case 'spirit_totem_fan': return castSpiritTotemFan(p, jobId, skill)
      case 'immortal_palace_fan': return castImmortalPalaceFan(p, jobId, skill)
    }
    return false
  }

  // ── 1초 틱: 신수 등불 장판 ───────────────────────────────────────
  var tickN = 0
  try {
    if (typeof ServerEvents !== 'undefined' && ServerEvents && typeof ServerEvents.tick === 'function') {
      ServerEvents.tick(function (event) {
        tickN++
        if (tickN % 10 !== 0) return
        try {
          var server = null
          try { server = event.server } catch (e0) { server = null }
          if (server) { totemTick(server); frenzyTick(server) }
          if (tickN % 600 === 0) {
            var now2 = Date.now()
            for (var z = ZONES.length - 1; z >= 0; z--) {
              if (ZONES[z].until < now2 - 60000) ZONES.splice(z, 1)
            }
          }
        } catch (eTick) { warnOnce('tick', eTick) }
      })
    }
  } catch (eReg) { warnOnce('tickReg', eReg) }

  // 다리 — RpgSkill_Server_v1.js 의 executeSkill 기본 분기가 부른다
  try {
    if (S.srv) {
      S.srv.tier = {
        cast: cast,
        zones: ZONES,
        isTierSkill: isTierSkill,
        TIER_IDS: TIER_IDS,
        totemTick: totemTick,
        frenzyTick: frenzyTick,
        FRENZY: FRENZY,
        addEffect: addEffect,
        cleanseHarmful: cleanseHarmful,
        effectOk: function () { return EffectOk }
      }
    }
  } catch (eSrv) { warnOnce('srv', eSrv) }

  if (typeof console !== 'undefined') console.info(TAG + ' 로드 완료 — 상위 스킬(Lv.10·20·30 · 8전직 트리 · 트리별 궁극기) · 지형 파괴 없음 · MobEffect ' + (EffectOk ? 'OK' : '미로딩(폴백)'))
})()
