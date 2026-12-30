// kubejs/server_scripts/RpgSkillFx_Server_v1.js
// ✨ RRPG 전투 이펙트 — 서버 (v1.2 · 2026-12-22 원신풍 다층 원소 연출)
//
// ── 무엇을 하나 ──────────────────────────────────────────────────
//   RpgSkill_Server_v1.js 가 스킬 발동/적중 시 fxEmit(p, skillId, phase, info) 을 부르면
//   이 파일이 직업별 시그니처 컬러의 DustParticleOptions(색·크기 지정 가능한 파티클)와
//   바닐라 ParticleTypes 를 조합해 다층 원소 연출을 보낸다.
//     · 전사 — 방패 돌진(황금-백금 결정화 충격파 반원 + 돌진 잔상) · 회전 베기(이중 초승달 360° 참격)
//     · 도적 — 뒤치기(진홍-자주 X자 교차 참격 + 순간 링) · 그림자 이동(자수정-흑연 이중 나선 워프 기둥)
//     · 궁수 — 관통 사격(청록-백색 빔 코어 + 나선 바람 고리) · 다중 사격(에메랄드-금빛 세 갈래 깃털 별빛)
//     · 법사 — 화염구(백열/화염/잔불 3단 동심원 충격파 + 상승 불티) · 번개(하늘→지면 다중 지그재그 낙뢰 + 지면 원소 문양)
//     · 도사 — 회복진(회전 이중 마법진 + 육각 별 + 떠오르는 꽃잎) · 결계(옥색-금빛 육각 실드 구체 + 공명 파동)
//   · 모든 스킬: 시전 순간 발밑 원소 문양 링(12~16포인트) + 짧은 발광 코어 버스트
//   · 2026-12-26 형락님 "파티클 나오는거 지워" — 일반 타격(근접)·치명타 타격 파티클(fxHitSpark/fxCrit) 전면 OFF.
//     HIT_FX_ENABLED = false → combat() 는 즉시 반환한다(더스트 네모 픽셀·CRIT/ENCHANTED_HIT/FIREWORK/END_ROD·
//     치명타 비네트·치명타 사운드 모두 타격 프레임에서 나오지 않는다). 스킬 연출(emit)·처치 피니셔(fxKill)는 그대로.
//     데미지 숫자(RpgDamageNum)와 숫자 뒤 핑크 스타버스트는 이 파일이 아니라 별도라 영향 없음.
//
// ── 패킷 (서버 → 클라) ────────────────────────────────────────────
//   · 'rpg:skillfx' — 기존 카메라 흔들림 { act:'shake', power, ms, seed } (계약 유지)
//   · 'rpg:vfx'     — 화면 연출 { act:'flash', color, color2, alpha, ms, zoom, kind, seed }
//       alpha ≤ 0.16(치명타 ≤ 0.14) · ms 100~260 · zoom ≤ 2.5° · RRPG 플레이어 24블록 안에만 전송
//
// ── 안전 · 성능 가드 ─────────────────────────────────────────────
//   · RRPG 차원(kubejs:rrpg)에서만 동작한다. 생활 월드(!isRrpg)에서는 파티클·소리·패킷 없음.
//   · 1회 스킬당 파티클 수량 상한 MAX_PARTICLES_PER_SKILL(260) — spend() 예산으로 강제.
//   · DustParticleOptions / org.joml.Vector3f 로딩 실패 시 try/catch 로 바닐라 파티클 폴백.
//   · sin/cos 안전 가드(sinSafe/cosSafe)로 NaN 좌표 차단.
//   · Rhino 규칙: var 만 · 화살표 함수/템플릿 금지 · 블록 안 var 금지 · global 새 키 대입 없음.
(function () {
  'use strict'

  var TAG = '[RPG스킬FX]'
  var S = (typeof global !== 'undefined' && global) ? global.RpgSkill : null
  if (!S) {
    try { console.error(TAG + ' RpgSkill_Shared_v1.js 가 없습니다.') } catch (e0) {}
    return
  }
  var CH_FX = 'rpg:skillfx'
  var CH_VFX = 'rpg:vfx'
  var DIM = S.DIM || 'kubejs:rrpg'
  var SEED = 1000
  var RNG = 123456789
  var WARNED = {}

  // 2026-12-26 형락님 "파티클 나오는거 지워" — 평타·치명타 타격 연출(더스트 사각 픽셀·흰 별/십자·치명타 버스트) OFF
  var HIT_FX_ENABLED = false
  var MAX_PARTICLES_PER_SKILL = 260
  var MAX_PARTICLES_COMBAT = 170
  var MAX_PARTICLES_KILL = 140
  var PARTICLE_CAP = MAX_PARTICLES_PER_SKILL
  var PARTICLE_USED = 0
  var MAX_VIGNETTE_ALPHA = 0.16
  var CRIT_VIGNETTE_ALPHA = 0.12
  var MAX_FOV_KICK_DEG = 2.5
  var VFX_RADIUS = 24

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
  var DustCls = loadClass('net.minecraft.core.particles.DustParticleOptions')
  var Vec3fCls = loadClass('org.joml.Vector3f')
  var DUST_OK = !!(DustCls && Vec3fCls)
  var DUST_CACHE = {}

  // ── 직업·원소 팔레트 (0~1 RGB) ───────────────────────────────────
  var PAL = {
    white: [0.98, 1.0, 1.0],
    whiteHot: [1.0, 0.97, 0.83],
    platinum: [1.0, 0.95, 0.80],
    paleGold: [1.0, 0.93, 0.69],
    gold: [1.0, 0.78, 0.30],
    amber: [1.0, 0.55, 0.15],
    ember: [0.86, 0.26, 0.08],
    pyroGold: [1.0, 0.84, 0.40],
    pyroOrange: [1.0, 0.54, 0.13],
    pyroRed: [1.0, 0.21, 0.10],
    crimson: [0.91, 0.13, 0.24],
    magenta: [1.0, 0.24, 0.78],
    violet: [0.64, 0.38, 1.0],
    violetDeep: [0.43, 0.24, 0.80],
    graphite: [0.16, 0.13, 0.24],
    emerald: [0.18, 0.90, 0.66],
    teal: [0.10, 0.78, 0.82],
    mint: [0.72, 1.0, 0.88],
    electroCyan: [0.50, 0.91, 1.0],
    electroViolet: [0.57, 0.43, 1.0],
    electroWhite: [0.93, 0.98, 1.0],
    leaf: [0.49, 1.0, 0.42],
    jade: [0.40, 0.90, 0.78],
    cyan: [0.50, 0.94, 1.0],
    petal: [1.0, 0.76, 0.84]
  }
  var JOB_PAL = {
    warrior: { main: PAL.gold, outer: PAL.amber, inner: PAL.platinum },
    rogue: { main: PAL.magenta, outer: PAL.violetDeep, inner: PAL.electroWhite },
    archer: { main: PAL.emerald, outer: PAL.teal, inner: PAL.mint },
    mage: { main: PAL.pyroOrange, outer: PAL.pyroRed, inner: PAL.whiteHot },
    shaman: { main: PAL.leaf, outer: PAL.jade, inner: PAL.paleGold }
  }

  function clampNum(v, lo, hi) {
    var n = Number(v)
    if (!isFinite(n)) return lo
    if (n < lo) return lo
    if (n > hi) return hi
    return n
  }
  function clamp01(v) { return clampNum(v, 0, 1) }
  // Math.sin / Math.cos 안전 가드 — NaN·무한대 각도가 들어와도 0 으로 접는다
  function sinSafe(a) {
    var x = Number(a)
    if (!isFinite(x)) return 0
    try {
      var v = Math.sin(x)
      return isFinite(v) ? v : 0
    } catch (e) { return 0 }
  }
  function cosSafe(a) {
    var x = Number(a)
    if (!isFinite(x)) return 0
    try {
      var v = Math.cos(x)
      return isFinite(v) ? v : 0
    } catch (e) { return 0 }
  }
  function sqrtSafe(v) {
    var x = Number(v)
    if (!isFinite(x) || x <= 0) return 0
    var r = Math.sqrt(x)
    return isFinite(r) ? r : 0
  }
  function nextSeed() {
    SEED = (SEED * 16807) % 2147483647
    if (SEED <= 0) SEED = 12345
    return SEED
  }
  function rnd() {
    RNG = (RNG * 16807) % 2147483647
    if (RNG <= 0) RNG = 12345
    return RNG / 2147483647
  }

  // ── 공통 도우미 ──────────────────────────────────────────────────
  function levelOf(e) {
    var lv = null
    try { lv = e.level } catch (e0) { lv = null }
    if (!lv) { try { lv = e.getLevel() } catch (e1) { lv = null } }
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
    if (!d) { try { d = levelDimId(ent.getLevel()) } catch (e2) {} }
    // 2026-12-24 보스 전용 차원(kubejs:rrpg_boss)도 RRPG 차원으로 취급한다
    if (d === 'kubejs:rrpg_boss') d = 'kubejs:rrpg'
    return d
  }
  function isPlayerLike(x) {
    if (!x || typeof x === 'boolean') return false
    try { if (x.player === true) return true } catch (e0) {}
    try { if (x.inventory) return true } catch (e1) {}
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
  function entityIdNum(e) {
    try { return Number(e.getId()) } catch (e0) {}
    try { return Number(e.id) } catch (e1) {}
    return -1
  }
  function jobIdOf(p) {
    var s = ''
    try { s = String(p.persistentData.getString('raks_job') || '') } catch (e) {}
    if (s === 'shaman') s = 'mage'
    return s === 'warrior' || s === 'rogue' || s === 'archer' || s === 'mage' ? s : ''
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
  function num(v, defVal) {
    var n = Number(v)
    return isFinite(n) ? n : defVal
  }
  function posOf(e) {
    if (!e) return null
    var x = NaN, y = NaN, z = NaN
    try { x = Number(e.x); y = Number(e.y); z = Number(e.z) } catch (e0) {}
    if (!isFinite(x) || !isFinite(y) || !isFinite(z)) {
      try { x = Number(e.getX()); y = Number(e.getY()); z = Number(e.getZ()) } catch (e1) {}
    }
    if (!isFinite(x) || !isFinite(y) || !isFinite(z)) return null
    return { x: x, y: y, z: z }
  }
  // KubeJS 2101.7.2 는 Entity.getYRot()/getXRot() 를 @RemapForJS 로 getYaw()/getPitch() 로 노출한다.
  //   (kubejs jar EntityMixin) → Mojang 이름만 읽으면 yaw/pitch 가 0 으로 떨어져 이펙트가 남쪽 고정.
  function yawDegOf(e) {
    var v = NaN
    var pv = null
    try { if (typeof e.getYaw === 'function') v = Number(e.getYaw()) } catch (e0) {}
    if (!isFinite(v)) { try { pv = e.yaw; if (pv !== undefined && pv !== null && typeof pv !== 'function') v = Number(pv) } catch (e1) {} }
    if (!isFinite(v)) { try { if (typeof e.getYRot === 'function') v = Number(e.getYRot()) } catch (e2) {} }
    if (!isFinite(v)) { try { pv = e.yRot; if (pv !== undefined && pv !== null && typeof pv !== 'function') v = Number(pv) } catch (e3) {} }
    return isFinite(v) ? v : 0
  }
  function pitchDegOf(e) {
    var v = NaN
    var pv = null
    try { if (typeof e.getPitch === 'function') v = Number(e.getPitch()) } catch (e0) {}
    if (!isFinite(v)) { try { pv = e.pitch; if (pv !== undefined && pv !== null && typeof pv !== 'function') v = Number(pv) } catch (e1) {} }
    if (!isFinite(v)) { try { if (typeof e.getXRot === 'function') v = Number(e.getXRot()) } catch (e2) {} }
    if (!isFinite(v)) { try { pv = e.xRot; if (pv !== undefined && pv !== null && typeof pv !== 'function') v = Number(pv) } catch (e3) {} }
    return isFinite(v) ? v : 0
  }
  function lookVec(e) {
    var yaw = yawDegOf(e), pitch = pitchDegOf(e)
    var ry = yaw * Math.PI / 180, rp = pitch * Math.PI / 180
    var cp = cosSafe(rp)
    return { x: -sinSafe(ry) * cp, y: -sinSafe(rp), z: cosSafe(ry) * cp }
  }
  function hLook(e) {
    var yaw = yawDegOf(e)
    var ry = yaw * Math.PI / 180
    return { x: -sinSafe(ry), z: cosSafe(ry) }
  }

  // ── 파티클 예산 ──────────────────────────────────────────────────
  function beginFx(cap) {
    PARTICLE_CAP = (cap > 0) ? Math.floor(cap) : MAX_PARTICLES_PER_SKILL
    if (PARTICLE_CAP > MAX_PARTICLES_PER_SKILL) PARTICLE_CAP = MAX_PARTICLES_PER_SKILL
    PARTICLE_USED = 0
  }
  function spend(count) {
    var want = Math.floor(num(count, 1))
    if (!(want > 0)) return 0
    var left = PARTICLE_CAP - PARTICLE_USED
    if (left <= 0) return 0
    if (want > left) want = left
    PARTICLE_USED += want
    return want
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
  // ServerLevel.players() 가 있는 실제 서버에서는 반경 24블록 RRPG 플레이어에게만 직접 보낸다.
  // (메서드·오버로드가 없거나 호출이 실패하면 기존 level.sendParticles 로 안전하게 폴백)
  var PER_PLAYER_PARTICLE_OK = true
  function levelPlayers(level) {
    var out = []
    if (!level) return out
    try {
      var src = level.players
      if (typeof src === 'function') {
        collectInto(src.call(level), out)
      } else if (src !== undefined && src !== null) {
        collectInto(src, out)
      }
    } catch (e1) {}
    return out
  }
  function rawParticle(p, pt, x, y, z, count, dx, dy, dz, speed) {
    var lv, n, lx, ly, lz, ox, oy, oz, sp, list, r2, i, q, qp, ddx, ddy, ddz
    try {
      lv = levelOf(p)
      if (!pt || !lv || typeof lv.sendParticles !== 'function') return
      if (!isFinite(x) || !isFinite(y) || !isFinite(z)) return
      n = Math.max(1, Math.floor(num(count, 1)))
      lx = num(x, 0); ly = num(y, 64); lz = num(z, 0)
      ox = num(dx, 0); oy = num(dy, 0); oz = num(dz, 0); sp = num(speed, 0)
      if (PER_PLAYER_PARTICLE_OK) {
        list = levelPlayers(lv)
        if (list.length > 0) {
          r2 = VFX_RADIUS * VFX_RADIUS
          for (i = 0; i < list.length; i++) {
            q = list[i]
            if (!q) continue
            if (entityDimId(q) !== DIM) continue
            qp = posOf(q)
            if (!qp) continue
            ddx = qp.x - lx; ddy = qp.y - ly; ddz = qp.z - lz
            if (ddx * ddx + ddy * ddy + ddz * ddz > r2) continue
            try {
              lv.sendParticles(q, pt, true, lx, ly, lz, n, ox, oy, oz, sp)
            } catch (eOne) {
              PER_PLAYER_PARTICLE_OK = false
              break
            }
          }
          if (PER_PLAYER_PARTICLE_OK) return
        }
      }
      lv.sendParticles(pt, lx, ly, lz, n, ox, oy, oz, sp)
    } catch (e) {}
  }
  function fxParticle(p, name, x, y, z, count, dx, dy, dz, speed) {
    var n = spend(count)
    if (n <= 0) return
    var pt = particleOf(name)
    if (!pt) return
    rawParticle(p, pt, x, y, z, n, dx, dy, dz, speed)
  }
  function makeDust(rgb, scale) {
    if (!DUST_OK) return null
    if (!rgb || rgb.length < 3) return null
    var r = clamp01(rgb[0]), g = clamp01(rgb[1]), b = clamp01(rgb[2])
    var sc = clampNum(scale, 0.1, 4.0)
    var key = Math.round(r * 50) + '_' + Math.round(g * 50) + '_' + Math.round(b * 50) + '_' + Math.round(sc * 10)
    var cached = DUST_CACHE[key]
    if (cached) return cached
    try {
      var v = new Vec3fCls(r, g, b)
      var d = new DustCls(v, sc)
      DUST_CACHE[key] = d
      return d
    } catch (e) {
      DUST_OK = false
      warnOnce('dust', e)
      return null
    }
  }
  function fxDust(p, rgb, x, y, z, count, dx, dy, dz, speed, scale, fallback) {
    var n = spend(count)
    if (n <= 0) return
    if (!isFinite(x) || !isFinite(y) || !isFinite(z)) return
    var d = makeDust(rgb, scale)
    if (d) { rawParticle(p, d, x, y, z, n, dx, dy, dz, speed); return }
    var pt = particleOf(fallback || 'ENCHANTED_HIT')
    if (pt) rawParticle(p, pt, x, y, z, n, dx, dy, dz, speed)
  }
  function dPoint(p, rgb, x, y, z, scale, fallback) {
    fxDust(p, rgb, x, y, z, 1, 0, 0, 0, 0, scale, fallback)
  }
  var __sndEvCls = null
  try { __sndEvCls = Java.loadClass('net.minecraft.sounds.SoundEvent') } catch (eSndEv) { __sndEvCls = null }
  // 2026-12-25 — 사운드 이름 해석 보강: 1.21.1 SoundEvents 상수는 접두사가 없다(ENTITY_PLAYER_ATTACK_SWEEP → PLAYER_ATTACK_SWEEP).
  //   기존에는 ENTITY_/ITEM_/BLOCK_ 접두사 이름이 전부 null 이 되어 스킬·평타 사운드가 조용히 사라졌다.
  //   → ① 정확한 상수명 ② 접두사 제거 변형 ③ 레지스트리 id 직접 생성(minecraft:entity.player.attack.sweep) 순으로 찾는다.
  function soundOf(name) {
    var SE = SoundEvents
    if (!SE) return null
    try {
      var key = String(name || '')
      if (!key) return null
      var ev = null
      try { ev = SE[key] } catch (e0) { ev = null }
      if (ev === undefined || ev === null) {
        var alt = key.replace(/^(ENTITY_|ITEM_|BLOCK_|EVENT_)+/, '')
        if (alt && alt !== key) { try { ev = SE[alt] } catch (e1) { ev = null } }
      }
      if ((ev === undefined || ev === null) && __sndEvCls) {
        try {
          var RLc = Java.loadClass('net.minecraft.resources.ResourceLocation')
          var idStr = key.toLowerCase().replace(/_/g, '.')
          var rl = null
          try { rl = RLc.parse('minecraft:' + idStr) } catch (eRL1) { rl = RLc.fromNamespaceAndPath('minecraft', idStr) }
          ev = __sndEvCls.createVariableRangeEvent(rl)
        } catch (e2) { ev = null }
      }
      if (ev === undefined || ev === null) return null
      try { if (typeof ev.value === 'function') ev = ev.value() } catch (e3) {}
      return ev
    } catch (e) { return null }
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

  // ── 패킷 전송 (RRPG · 반경 24블록) ────────────────────────────────
  function shakeOne(target, power, ms) {
    if (!target || typeof target.sendData !== 'function') return
    SEED = nextSeed()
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
    if (entityDimId(p) !== DIM) return
    var center = posOf(p)
    if (!center) return
    var r = num(radius, 0)
    if (!(r > 0)) { shakeOne(p, power, ms); return }
    var server = null
    try { server = p.server } catch (e0) { server = null }
    var sent = 0
    var i, q, qp, dx, dz
    var players = playersOf(server)
    for (i = 0; i < players.length; i++) {
      q = players[i]
      if (!q) continue
      if (entityDimId(q) !== DIM) continue
      qp = posOf(q)
      if (!qp) continue
      dx = qp.x - center.x; dz = qp.z - center.z
      if (dx * dx + dz * dz > r * r) continue
      shakeOne(q, power, ms)
      sent++
    }
    if (sent === 0 || players.length === 0) shakeOne(p, power, ms)
  }
  function packColor(rgb) {
    if (!rgb || rgb.length < 3) rgb = PAL.white
    var r = Math.round(clamp01(rgb[0]) * 255)
    var g = Math.round(clamp01(rgb[1]) * 255)
    var b = Math.round(clamp01(rgb[2]) * 255)
    return (r << 16) | (g << 8) | b
  }
  function sendVfxNear(p, cx, cy, cz, radius, payload) {
    var r = num(radius, VFX_RADIUS)
    if (!(r > 0)) r = VFX_RADIUS
    var server = null
    try { server = p.server } catch (e0) { server = null }
    var players = playersOf(server)
    var sent = 0
    var i, q, qp, dx, dy, dz
    for (i = 0; i < players.length; i++) {
      q = players[i]
      if (!q) continue
      if (entityDimId(q) !== DIM) continue
      qp = posOf(q)
      if (!qp) continue
      dx = qp.x - cx; dy = qp.y - cy; dz = qp.z - cz
      if (dx * dx + dy * dy + dz * dz > r * r) continue
      if (typeof q.sendData !== 'function') continue
      try { q.sendData(CH_VFX, payload); sent++ } catch (e1) { warnOnce('vfxSend', e1) }
    }
    return sent
  }
  // 가장자리 비네트 플래시 + 미세 FOV 줌 킥 패킷
  function fxFlash(p, center, c1, c2, alpha, ms, zoom, kind, radius) {
    if (!p || !center) return 0
    var a = num(alpha, 0.08)
    if (a < 0) a = 0
    var cap = (kind === 'crit') ? CRIT_VIGNETTE_ALPHA : MAX_VIGNETTE_ALPHA
    if (a > cap) a = cap
    if (!(a > 0)) return 0
    var dur = num(ms, 170)
    if (dur < 100) dur = 100
    if (dur > 260) dur = 260
    var z = num(zoom, 1.2)
    if (z < 0) z = 0
    if (z > MAX_FOV_KICK_DEG) z = MAX_FOV_KICK_DEG
    SEED = nextSeed()
    var payload = {
      act: 'flash',
      color: packColor(c1 || PAL.white),
      color2: packColor(c2 || c1 || PAL.white),
      alpha: Math.round(a * 1000) / 1000,
      ms: Math.round(dur),
      zoom: Math.round(z * 100) / 100,
      kind: String(kind || 'ult'),
      seed: SEED % 997
    }
    return sendVfxNear(p, num(center.x, 0), num(center.y, 64) + 1.0, num(center.z, 0), num(radius, VFX_RADIUS), payload)
  }

  // ── 기하학적 궤적 도우미 (모두 sinSafe/cosSafe + 예산 spend 사용) ──
  function ringDust(p, cx, cy, cz, radius, count, rgb, scale, fallback, yWave, phase) {
    var n = Math.max(3, Math.floor(num(count, 12)))
    var r = num(radius, 1)
    if (!(r > 0)) return
    var ph = num(phase, 0)
    var wv = num(yWave, 0)
    var i, a, y
    for (i = 0; i < n; i++) {
      a = ph + i * Math.PI * 2 / n
      y = cy + (wv ? sinSafe(a * 2) * wv : 0)
      dPoint(p, rgb, cx + cosSafe(a) * r, y, cz + sinSafe(a) * r, scale, fallback)
    }
  }
  function arcDust(p, cx, cy, cz, radius, a0, a1, count, rgb, scale, fallback, yWave, phase) {
    var n = Math.max(2, Math.floor(num(count, 10)))
    var r = num(radius, 1)
    if (!(r > 0)) return
    var start = num(a0, 0) + num(phase, 0)
    var end = num(a1, Math.PI)
    var wv = num(yWave, 0)
    var i, f, a, y
    for (i = 0; i < n; i++) {
      f = n === 1 ? 0 : i / (n - 1)
      a = start + (end - start) * f
      y = cy + (wv ? sinSafe(a * 3) * wv : 0)
      dPoint(p, rgb, cx + cosSafe(a) * r, y, cz + sinSafe(a) * r, scale, fallback)
    }
  }
  // 시선 방향(dir)을 중심으로 한 전방 부채꼴 호
  function frontArc(p, cx, cy, cz, dir, radius, spanRad, count, rgb, scale, fallback, yWave) {
    if (!dir) return
    var base = Math.atan2(num(dir.z, 0), num(dir.x, 0))
    if (!isFinite(base)) return
    arcDust(p, cx, cy, cz, radius, base - spanRad / 2, base + spanRad / 2, count, rgb, scale, fallback, yWave)
  }
  function lineDust(p, x0, y0, z0, x1, y1, z1, count, rgb, scale, fallback) {
    var n = Math.max(2, Math.floor(num(count, 8)))
    var i, f
    for (i = 0; i < n; i++) {
      f = i / (n - 1)
      dPoint(p, rgb, x0 + (x1 - x0) * f, y0 + (y1 - y0) * f, z0 + (z1 - z0) * f, scale, fallback)
    }
  }
  // n각 별(짝수 n: k → k+n/2 현) — 6각 별 = 두 삼각형
  function starDust(p, cx, cy, cz, radius, points, rgb, scale, fallback, phase) {
    var n = Math.max(4, Math.floor(num(points, 6)))
    if (n % 2 !== 0) n = n + 1
    var step = Math.floor(n / 2)
    var r = num(radius, 1)
    var ph = num(phase, 0)
    var k, i, a0, a1, x0, z0, x1, z1, f, seg
    seg = 4
    for (k = 0; k < step; k++) {
      a0 = ph + k * Math.PI * 2 / n
      a1 = ph + (k + step) * Math.PI * 2 / n
      x0 = cx + cosSafe(a0) * r; z0 = cz + sinSafe(a0) * r
      x1 = cx + cosSafe(a1) * r; z1 = cz + sinSafe(a1) * r
      for (i = 0; i < seg; i++) {
        f = i / seg
        dPoint(p, rgb, x0 + (x1 - x0) * f, cy, z0 + (z1 - z0) * f, scale, fallback)
      }
    }
  }
  // n각 다각형 외곽선 (3각형·4각형·육각형)
  function polyDust(p, cx, cy, cz, radius, sides, rgb, scale, fallback, phase) {
    var n = Math.max(3, Math.floor(num(sides, 4)))
    var r = num(radius, 1)
    var ph = num(phase, 0)
    var k, i, a0, a1, x0, z0, x1, z1, f, seg
    seg = 4
    for (k = 0; k < n; k++) {
      a0 = ph + k * Math.PI * 2 / n
      a1 = ph + (k + 1) * Math.PI * 2 / n
      x0 = cx + cosSafe(a0) * r; z0 = cz + sinSafe(a0) * r
      x1 = cx + cosSafe(a1) * r; z1 = cz + sinSafe(a1) * r
      for (i = 0; i < seg; i++) {
        f = i / seg
        dPoint(p, rgb, x0 + (x1 - x0) * f, cy, z0 + (z1 - z0) * f, scale, fallback)
      }
    }
  }
  function spiralDust(p, cx, cy, cz, r0, r1, turns, count, height, rgb, scale, fallback, phase) {
    var n = Math.max(4, Math.floor(num(count, 20)))
    var rr0 = num(r0, 1), rr1 = num(r1, 0.2), h = num(height, 2), tn = num(turns, 1), ph = num(phase, 0)
    var i, f, a, r
    for (i = 0; i < n; i++) {
      f = i / (n - 1)
      a = ph + f * tn * Math.PI * 2
      r = rr0 + (rr1 - rr0) * f
      dPoint(p, rgb, cx + cosSafe(a) * r, cy + h * f, cz + sinSafe(a) * r, scale, fallback)
    }
  }
  function burstDust(p, cx, cy, cz, count, rMin, rMax, rgbOuter, rgbInner, scaleOuter, scaleInner, fallback) {
    var n = Math.max(2, Math.floor(num(count, 16)))
    var r0 = num(rMin, 0.1), r1 = num(rMax, 1)
    if (r1 < r0) r1 = r0
    var i, inner, th, u, s, rr, rgb, sc
    for (i = 0; i < n; i++) {
      inner = (i % 5 < 2)
      th = rnd() * Math.PI * 2
      u = rnd() * 2 - 1
      s = sqrtSafe(1 - u * u)
      rr = inner ? (r0 + (r1 - r0) * 0.35 * rnd()) : (r0 + (r1 - r0) * (0.55 + 0.45 * rnd()))
      rgb = inner ? rgbInner : rgbOuter
      sc = inner ? scaleInner : scaleOuter
      dPoint(p, rgb, cx + s * cosSafe(th) * rr, cy + u * rr * 0.75, cz + s * sinSafe(th) * rr, sc, fallback)
    }
  }
  function rayBurst(p, cx, cy, cz, rays, r0, r1, rgb, scale, fallback, phase) {
    var n = Math.max(2, Math.floor(num(rays, 8)))
    var a0 = num(r0, 0.2), a1 = num(r1, 1.2), ph = num(phase, 0)
    var k, s, a, rr
    for (k = 0; k < n; k++) {
      a = ph + k * Math.PI * 2 / n
      for (s = 0; s < 3; s++) {
        rr = a0 + (a1 - a0) * (s / 2)
        dPoint(p, rgb, cx + cosSafe(a) * rr, cy, cz + sinSafe(a) * rr, scale, fallback)
      }
    }
  }
  // 하늘 → 지면 지그재그 낙뢰 줄기 (외곽 어두운 색 + 내곽 백열 코어)
  function boltDust(p, cx, cz, yBottom, height, wobble, segs, rgbOuter, rgbInner, scaleOuter, scaleInner, fallback) {
    var n = Math.max(4, Math.floor(num(segs, 10)))
    var h = num(height, 8)
    var wb = num(wobble, 1)
    var i, f, y, ox, oz, env
    ox = 0; oz = 0
    for (i = 0; i <= n; i++) {
      f = i / n
      y = yBottom + h * (1 - f)
      if (i === 0 || i === n) { ox = 0; oz = 0 }
      else {
        env = 0.35 + 0.65 * (1 - Math.abs(f - 0.5) * 1.2)
        if (env < 0.2) env = 0.2
        ox = (rnd() * 2 - 1) * wb * env
        oz = (rnd() * 2 - 1) * wb * env
      }
      dPoint(p, rgbOuter, cx + ox, y, cz + oz, scaleOuter, fallback)
      dPoint(p, rgbInner, cx + ox * 0.82, y, cz + oz * 0.82, scaleInner, fallback)
    }
  }
  // 발밑 원소 문양 링(12~16포인트) + 짧은 발광 코어 버스트 — 모든 스킬 공통
  function castEmblem(p, cx, cy, cz, radius, rgbMain, rgbAccent, style) {
    var r = num(radius, 1.6)
    if (!(r > 0)) r = 1.6
    ringDust(p, cx, cy, cz, r, 14, rgbMain, 1.7, 'ENCHANTED_HIT', 0.02, 0)
    ringDust(p, cx, cy, cz, r * 0.62, 8, rgbAccent, 1.1, 'END_ROD', 0.01, 0.4)
    if (style === 'hex') starDust(p, cx, cy, cz, r * 0.78, 6, rgbAccent, 1.3, 'END_ROD', 0.3)
    else if (style === 'diamond') polyDust(p, cx, cy, cz, r * 0.72, 4, rgbAccent, 1.3, 'END_ROD', 0.4)
    else if (style === 'tri') polyDust(p, cx, cy, cz, r * 0.72, 3, rgbAccent, 1.3, 'END_ROD', 0.2)
    burstDust(p, cx, cy + 0.18, cz, 6, 0.05, 0.35, rgbMain, rgbAccent, 1.5, 0.9, 'ENCHANTED_HIT')
  }

  // ── 2026-12-22 차별화 전용 기하 도우미 ─────────────────────────────
  // 수직 방패벽 한 장 — 기울어진 dir 평면에 세운 창살(좌우 기둥 + 위/아래 횡목 + 중앙 문장)
  function shieldWallDust(p, cx, cy, cz, dir, dist, halfW, height, rows, rgbFrame, rgbBoss, scaleFrame, scaleBoss, fallback, bulge) {
    var dx = num(dir.x, 0), dz = num(dir.z, 1)
    var dl = sqrtSafe(dx * dx + dz * dz)
    if (dl < 0.001) { dx = 0; dz = 1; dl = 1 }
    dx = dx / dl; dz = dz / dl
    var rx = -dz, rz = dx
    var bw = num(bulge, 0.30)
    var i, h, px, py, pz, d, sgn
    for (i = 0; i < rows; i++) {
      h = (rows <= 1) ? 0 : height * i / (rows - 1)
      for (sgn = -1; sgn <= 1; sgn += 2) {
        d = dist + bw * 0.25
        px = cx + dx * d + rx * halfW * sgn
        pz = cz + dz * d + rz * halfW * sgn
        dPoint(p, rgbFrame, px, cy + h, pz, scaleFrame, fallback)
      }
    }
    // 위·아래 횡목 (가운데가 앞으로 볼록)
    for (i = -1; i <= 1; i++) {
      d = dist + bw * (1 - i * i)
      px = cx + dx * d + rx * halfW * i
      pz = cz + dz * d + rz * halfW * i
      dPoint(p, rgbFrame, px, cy, pz, scaleFrame, fallback)
      dPoint(p, rgbFrame, px, cy + height, pz, scaleFrame, fallback)
    }
    // 중앙 방패 문장 — 세로 중심선 + 마름모 보스
    for (i = 0; i < 3; i++) {
      d = dist + bw
      dPoint(p, rgbBoss, cx + dx * d, cy + height * (0.15 + 0.35 * i), cz + dz * d, scaleBoss, fallback)
    }
    d = dist + bw + 0.06
    dPoint(p, rgbBoss, cx + dx * d, cy + height * 0.58, cz + dz * d, scaleBoss, fallback)
    dPoint(p, rgbBoss, cx + dx * d + rx * 0.26, cy + height * 0.5, cz + dz * d + rz * 0.26, scaleBoss, fallback)
    dPoint(p, rgbBoss, cx + dx * d - rx * 0.26, cy + height * 0.5, cz + dz * d - rz * 0.26, scaleBoss, fallback)
    dPoint(p, rgbBoss, cx + dx * d, cy + height * 0.42, cz + dz * d, scaleBoss, fallback)
  }

  // 부유하는 방패 문양 — 위 횡목 + 좌우 기둥 + 아래 뾰족한 꼬리 + 중앙 보스
  function shieldCrestDust(p, cx, cy, cz, dir, dist, size, rgbMain, rgbAccent, scaleMain, scaleAccent, fallback) {
    var dx = num(dir.x, 0), dz = num(dir.z, 1)
    var dl = sqrtSafe(dx * dx + dz * dz)
    if (dl < 0.001) { dx = 0; dz = 1; dl = 1 }
    dx = dx / dl; dz = dz / dl
    var rx = -dz, rz = dx
    var fx = cx + dx * dist, fz = cz + dz * dist
    var s = num(size, 1)
    var i, t
    for (i = -1; i <= 1; i++) dPoint(p, rgbMain, fx + rx * s * 0.8 * i, cy + s * 0.95, fz + rz * s * 0.8 * i, scaleMain, fallback)
    for (i = 1; i <= 2; i++) {
      t = i / 2
      dPoint(p, rgbMain, fx + rx * s * 0.8, cy + s * (0.95 - 0.7 * t), fz + rz * s * 0.8, scaleMain, fallback)
      dPoint(p, rgbMain, fx - rx * s * 0.8, cy + s * (0.95 - 0.7 * t), fz - rz * s * 0.8, scaleMain, fallback)
    }
    for (i = 1; i <= 2; i++) {
      t = i / 2
      dPoint(p, rgbMain, fx + rx * s * 0.8 * (1 - t), cy + s * (0.25 - 0.85 * t), fz + rz * s * 0.8 * (1 - t), scaleMain, fallback)
      dPoint(p, rgbMain, fx - rx * s * 0.8 * (1 - t), cy + s * (0.25 - 0.85 * t), fz - rz * s * 0.8 * (1 - t), scaleMain, fallback)
    }
    // 중앙 십자 + 보스
    for (i = -1; i <= 1; i++) dPoint(p, rgbAccent, fx, cy + s * 0.35 + s * 0.22 * i, fz, scaleAccent, fallback)
    for (i = -1; i <= 1; i++) dPoint(p, rgbAccent, fx + rx * s * 0.34 * i, cy + s * 0.35, fz + rz * s * 0.34 * i, scaleAccent, fallback)
  }

  // 바닥을 가르는 지그재그 균열선 (각도 ang · r0→r1)
  function crackLineDust(p, cx, cy, cz, ang, r0, r1, segs, jitter, rgb, scale, fallback) {
    var n = Math.max(3, Math.floor(num(segs, 5)))
    var ca = cosSafe(ang), sa = sinSafe(ang)
    var px = -sa, pz = ca
    var a0 = num(r0, 0.2), a1 = num(r1, 2.5), jt = num(jitter, 0.22)
    var i, f, rr, w
    for (i = 0; i <= n; i++) {
      f = i / n
      rr = a0 + (a1 - a0) * f
      w = (i === 0 || i === n) ? 0 : (rnd() * 2 - 1) * jt
      dPoint(p, rgb, cx + ca * rr + px * w, cy, cz + sa * rr + pz * w, scale, fallback)
    }
  }

  // 반구 돔 껍질 — 경선(meridians) + 위도 고리(rings)로 황금 돔 확장 표현
  function domeDust(p, cx, cy, cz, radius, meridians, rings, rgbOuter, rgbInner, scaleO, scaleI, fallback, phase) {
    var m = Math.max(2, Math.floor(num(meridians, 6)))
    var nr = Math.max(2, Math.floor(num(rings, 3)))
    var rr0 = num(radius, 3)
    var ph = num(phase, 0)
    var k, j, az, el, hr, yy
    for (k = 0; k < m; k++) {
      az = ph + k * Math.PI * 2 / m
      for (j = 1; j <= nr; j++) {
        el = (j / (nr + 1)) * Math.PI * 0.5
        hr = rr0 * cosSafe(el)
        yy = rr0 * sinSafe(el)
        dPoint(p, rgbInner, cx + cosSafe(az) * hr, cy + yy, cz + sinSafe(az) * hr, scaleI, fallback)
      }
    }
    for (j = 1; j <= nr; j++) {
      el = (j / nr) * Math.PI * 0.5
      hr = rr0 * cosSafe(el)
      yy = rr0 * sinSafe(el)
      if (j === nr) { dPoint(p, rgbInner, cx, cy + rr0, cz, scaleI, fallback); break }
      for (k = 0; k < m; k++) {
        az = ph + k * Math.PI * 2 / m
        dPoint(p, rgbOuter, cx + cosSafe(az) * hr, cy + yy, cz + sinSafe(az) * hr, scaleO, fallback)
      }
    }
  }

  // 직사각 부적 카드 외곽선 — 중심 c, 축 u(길이 halfA) · 축 v(너비 halfB)
  function cardDust(p, cx, cy, cz, ux, uy, uz, vx, vy, vz, halfA, halfB, rgb, scale, fallback) {
    dPoint(p, rgb, cx + ux * halfA + vx * halfB, cy + uy * halfA + vy * halfB, cz + uz * halfA + vz * halfB, scale, fallback)
    dPoint(p, rgb, cx + ux * halfA - vx * halfB, cy + uy * halfA - vy * halfB, cz + uz * halfA - vz * halfB, scale, fallback)
    dPoint(p, rgb, cx - ux * halfA + vx * halfB, cy - uy * halfA + vy * halfB, cz - uz * halfA + vz * halfB, scale, fallback)
    dPoint(p, rgb, cx - ux * halfA - vx * halfB, cy - uy * halfA - vy * halfB, cz - uz * halfA - vz * halfB, scale, fallback)
    dPoint(p, rgb, cx + ux * halfA, cy + uy * halfA, cz + uz * halfA, scale, fallback)
    dPoint(p, rgb, cx - ux * halfA, cy - uy * halfA, cz - uz * halfA, scale, fallback)
    dPoint(p, rgb, cx + vx * halfB, cy + vy * halfB, cz + vz * halfB, scale, fallback)
    dPoint(p, rgb, cx - vx * halfB, cy - vy * halfB, cz - vz * halfB, scale, fallback)
  }

  // 두 축이 만드는 평면의 마름모(다이아몬드) 외곽 4점 + 중심
  function diamondDust(p, cx, cy, cz, ax, ay, az, bx, by, bz, halfA, halfB, rgb, scale, fallback) {
    dPoint(p, rgb, cx + ax * halfA, cy + ay * halfA, cz + az * halfA, scale, fallback)
    dPoint(p, rgb, cx - ax * halfA, cy - ay * halfA, cz - az * halfA, scale, fallback)
    dPoint(p, rgb, cx + bx * halfB, cy + by * halfB, cz + bz * halfB, scale, fallback)
    dPoint(p, rgb, cx - bx * halfB, cy - by * halfB, cz - bz * halfB, scale, fallback)
  }

  // 육각형 외곽선 (변마다 2점 — 12점)
  function hexDust(p, cx, cy, cz, radius, rgb, scale, fallback, phase) {
    var r = num(radius, 1)
    var ph = num(phase, 0)
    var k, a0, a1, x0, z0, x1, z1, f
    for (k = 0; k < 6; k++) {
      a0 = ph + k * Math.PI / 3
      a1 = ph + (k + 1) * Math.PI / 3
      x0 = cx + cosSafe(a0) * r; z0 = cz + sinSafe(a0) * r
      x1 = cx + cosSafe(a1) * r; z1 = cz + sinSafe(a1) * r
      for (f = 0; f < 2; f++) {
        dPoint(p, rgb, x0 + (x1 - x0) * (f * 0.5), cy, z0 + (z1 - z0) * (f * 0.5), scale, fallback)
      }
    }
  }

  // ── 스킬별 연출 ──────────────────────────────────────────────────
  // 전사 · 대검 Lv.1 파쇄 도약 — 전방 짧은 도약 궤적 + 착지 방사형 바닥 균열 + 호박 스파크 (검방 방패벽과 완전 구분)
  function fxGreatswordLeap(p, phase, info) {
    var pp = posOf(p)
    if (!pp) return
    var h = (info && info.dir) ? info.dir : hLook(p)
    if (!h || !isFinite(h.x) || !isFinite(h.z) || (h.x === 0 && h.z === 0)) h = hLook(p)
    var hl = sqrtSafe(h.x * h.x + h.z * h.z)
    if (hl < 0.001) { h = { x: 0, z: 1 }; hl = 1 }
    var hx = h.x / hl, hz = h.z / hl
    var r = info ? num(info.radius, 3.0) : 3.0
    if (!(r > 1)) r = 3.0
    var hits = info ? num(info.hits, 0) : 0
    var cx = (info && info.x !== undefined) ? num(info.x, pp.x + hx * 4.5) : pp.x + hx * 4.5
    var cz = (info && info.z !== undefined) ? num(info.z, pp.z + hz * 4.5) : pp.z + hz * 4.5
    var cy = pp.y
    var i, f, t, ang, a2, rad, qx, qy, qz
    // 도약 궤적 — 발밑 → 착지점 포물선 잔상
    for (i = 1; i <= 7; i++) {
      t = i / 8
      qx = pp.x + (cx - pp.x) * t
      qz = pp.z + (cz - pp.z) * t
      qy = cy + 0.35 + sinSafe(t * Math.PI) * 1.5
      dPoint(p, PAL.amber, qx, qy, qz, 1.6, 'CRIT')
      dPoint(p, PAL.gold, qx, qy - 0.12, qz, 1.1, 'END_ROD')
    }
    // 착지 충격 — 방사형 바닥 균열 8갈래 (호박 외곽 + 백열 코어)
    rayBurst(p, cx, cy + 0.08, cz, 8, r * 0.15, r * 1.05, PAL.amber, 2.0, 'CRIT', 0.2)
    rayBurst(p, cx, cy + 0.12, cz, 6, r * 0.1, r * 0.65, PAL.pyroGold, 1.3, 'END_ROD', 0.55)
    // 꺾인 균열 가지 6갈래
    for (i = 0; i < 6; i++) {
      ang = i * Math.PI / 3 + 0.3
      a2 = ang + 0.38
      lineDust(p, cx + cosSafe(ang) * r * 0.35, cy + 0.1, cz + sinSafe(ang) * r * 0.35,
        cx + cosSafe(a2) * r * 0.85, cy + 0.1, cz + sinSafe(a2) * r * 0.85, 3, PAL.ember, 1.7, 'CRIT')
    }
    // 착지 먼지 고리 + 호박 스파크 승천
    ringDust(p, cx, cy + 0.16, cz, r * 0.92, 14, PAL.amber, 1.9, 'CRIT', 0.05, 0)
    ringDust(p, cx, cy + 0.22, cz, r * 0.55, 10, PAL.whiteHot, 1.2, 'END_ROD', 0.03, 0.4)
    for (i = 0; i < 6; i++) {
      f = rnd() * Math.PI * 2
      rad = r * 0.5 * rnd()
      dPoint(p, PAL.pyroOrange, cx + cosSafe(f) * rad, cy + 0.5 + rnd() * 0.9, cz + sinSafe(f) * rad, 1.7, 'FLAME')
      dPoint(p, PAL.amber, cx + cosSafe(f + 1.7) * rad, cy + 0.25, cz + sinSafe(f + 1.7) * rad, 1.5, 'CRIT')
    }
    burstDust(p, cx, cy + 0.4, cz, 12, 0.12, r * 0.75, PAL.gold, PAL.whiteHot, 2.0, 1.2, 'CRIT')
    fxParticle(p, 'CLOUD', cx, cy + 0.25, cz, 8, r * 0.45, 0.16, r * 0.45, 0.05)
    fxParticle(p, 'FLAME', cx, cy + 0.5, cz, 6, r * 0.35, 0.25, r * 0.35, 0.03)
    fxParticle(p, 'CRIT', cx, cy + 0.7, cz, 8, r * 0.4, 0.25, r * 0.4, 0.16)
    if (hits > 0) fxParticle(p, 'DAMAGE_INDICATOR', cx, cy + 1.1, cz, 4, 0.4, 0.35, 0.4, 0.15)
    fxSoundAt(p, 'BLOCK_ANVIL_LAND', 1.15, 0.62, cx, cy, cz)
    fxSoundAt(p, 'ENTITY_GENERIC_EXPLODE', 0.8, 0.65, cx, cy, cz)
    fxSoundAt(p, 'BLOCK_STONE_BREAK', 1.2, 0.85, cx, cy, cz)
    fxSound(p, 'ENTITY_PLAYER_ATTACK_STRONG', 1.05, 0.85)
    fxSound(p, 'ITEM_TRIDENT_RIPTIDE_2', 0.8, 0.7)
    fxFlash(p, { x: cx, y: cy, z: cz }, PAL.amber, PAL.pyroGold, 0.08, 160, 1.2, hits > 0 ? 'hit' : 'cast', VFX_RADIUS)
    shakeNear(p, hits > 0 ? 1.0 : 0.8, 230, 0)
  }

  // 전사 · 대검 Lv.5 거인 횡베기 — 전방 150° 넓은 부채꼴을 가르는 두꺼운 화염-호박 초승달 1타
  function fxGiantCleave(p, phase, info) {
    var pos = posOf(p)
    if (!pos) return
    var h = (info && info.dir) ? info.dir : hLook(p)
    if (!h || !isFinite(h.x) || !isFinite(h.z) || (h.x === 0 && h.z === 0)) h = hLook(p)
    var range = info ? num(info.range, info.radius || 5.5) : 5.5
    if (!(range > 1.5)) range = 5.5
    if (range > 8) range = 8
    var coneDeg = info ? num(info.coneDeg, 150) : 150
    var span = coneDeg * Math.PI / 180
    if (!(span > 0.5)) span = Math.PI * 150 / 180
    var hits = info ? num(info.hits, 0) : 0
    var cy = pos.y + 1.05
    // 부채꼴 3겹 초승달 — 외곽 진홍 · 중간 화염주황 · 안쪽 호박 · 코어 백열
    frontArc(p, pos.x, cy + 0.18, pos.z, h, range * 0.97, span, 22, PAL.crimson, 2.3, 'SOUL_FIRE_FLAME', 0.16)
    frontArc(p, pos.x, cy + 0.12, pos.z, h, range * 0.90, span * 0.98, 20, PAL.pyroOrange, 2.4, 'FLAME', 0.12)
    frontArc(p, pos.x, cy + 0.04, pos.z, h, range * 0.82, span * 0.94, 20, PAL.amber, 2.1, 'FLAME', 0.10)
    frontArc(p, pos.x, cy + 0.18, pos.z, h, range * 0.93, span * 0.92, 16, PAL.whiteHot, 1.4, 'END_ROD', 0.08)
    // 위쪽 불꽃 띠 + 지면 스코치 호
    frontArc(p, pos.x, cy + 0.62, pos.z, h, range * 0.95, span * 0.88, 13, PAL.pyroGold, 1.8, 'FLAME', 0.18)
    frontArc(p, pos.x, pos.y + 0.1, pos.z, h, range * 0.78, span * 0.9, 14, PAL.ember, 1.8, 'FLAME', 0.05)
    // 시전 시원부 — 발밑에서 뻗는 짧은 휘둘림 호
    frontArc(p, pos.x, cy - 0.1, pos.z, h, 1.9, span * 0.7, 9, PAL.pyroOrange, 2.0, 'FLAME', 0.1)
    burstDust(p, pos.x + num(h.x, 0) * range * 0.6, cy, pos.z + num(h.z, 0) * range * 0.6, 12, 0.2, range * 0.45, PAL.amber, PAL.whiteHot, 2.0, 1.2, 'FLAME')
    fxParticle(p, 'SWEEP_ATTACK', pos.x + num(h.x, 0) * 2.2, cy + 0.1, pos.z + num(h.z, 0) * 2.2, 6, 1.0, 0.2, 1.0, 0.05)
    fxParticle(p, 'FLAME', pos.x + num(h.x, 0) * 2.4, cy, pos.z + num(h.z, 0) * 2.4, 10, 1.1, 0.3, 1.1, 0.04)
    fxParticle(p, 'CRIT', pos.x + num(h.x, 0) * 2.4, cy + 0.1, pos.z + num(h.z, 0) * 2.4, 8, 1.1, 0.35, 1.1, 0.15)
    fxParticle(p, 'ENCHANTED_HIT', pos.x + num(h.x, 0) * 2.0, cy + 0.2, pos.z + num(h.z, 0) * 2.0, 5, 0.9, 0.3, 0.9, 0.1)
    fxParticle(p, 'LAVA', pos.x + num(h.x, 0) * 3.0, pos.y + 0.3, pos.z + num(h.z, 0) * 3.0, 4, 0.9, 0.1, 0.9, 0.02)
    fxSound(p, 'ENTITY_PLAYER_ATTACK_SWEEP', 1.65, 0.55)
    fxSound(p, 'ENTITY_PLAYER_ATTACK_STRONG', 1.05, 0.8)
    fxSound(p, 'ENTITY_BLAZE_SHOOT', 0.9, 0.7)
    fxSound(p, 'ITEM_TRIDENT_RIPTIDE_3', 0.85, 0.65)
    fxSound(p, 'BLOCK_ANVIL_LAND', 0.5, 0.9)
    if (hits > 0) {
      fxParticle(p, 'DAMAGE_INDICATOR', pos.x + num(h.x, 0) * 2.6, cy + 0.3, pos.z + num(h.z, 0) * 2.6, 4, 0.7, 0.35, 0.7, 0.15)
      fxSound(p, 'ENTITY_PLAYER_ATTACK_CRIT', 0.95, 0.85)
    }
    fxFlash(p, pos, PAL.pyroOrange, PAL.amber, 0.10, 180, 1.8, 'hit', VFX_RADIUS)
    shakeNear(p, hits > 0 ? 1.0 : 0.55, 230, 0)
  }

  // 전사 · 검방 Lv.1 방패 돌진 — 수직 방패벽 파동: 전방으로 밀려가는 3장의 세로 방패벽(황금 틀 · 백금 문장) + 좌우 궤도 레일
  function fxShieldRush(p, phase, info) {
    if (info && String(info.style || '') === 'greatsword') { fxGreatswordLeap(p, phase, info); return }
    var pos = posOf(p)
    if (!pos) return
    var h = (info && info.dir) ? info.dir : hLook(p)
    if (!h || !isFinite(h.x) || !isFinite(h.z) || (h.x === 0 && h.z === 0)) h = hLook(p)
    var hl = sqrtSafe(h.x * h.x + h.z * h.z)
    if (hl < 0.001) { h = { x: 0, z: 1 }; hl = 1 }
    var hx = h.x / hl, hz = h.z / hl
    var hits = info ? num(info.hits, 0) : 0
    var rx = -hz, rz = hx
    var i, d, side
    castEmblem(p, pos.x, pos.y + 0.05, pos.z, 1.7, PAL.gold, PAL.platinum, 'diamond')
    // 세로 방패벽 3장 — 1.5 · 2.9 · 4.3칸 앞으로 차례로 솟는 수직 벽
    shieldWallDust(p, pos.x, pos.y + 0.15, pos.z, { x: hx, z: hz }, 1.5, 1.25, 2.15, 4, PAL.gold, PAL.platinum, 2.0, 1.3, 'CRIT', 0.32)
    shieldWallDust(p, pos.x, pos.y + 0.15, pos.z, { x: hx, z: hz }, 2.9, 1.45, 2.35, 4, PAL.amber, PAL.platinum, 1.9, 1.2, 'CRIT', 0.40)
    shieldWallDust(p, pos.x, pos.y + 0.15, pos.z, { x: hx, z: hz }, 4.3, 1.65, 2.55, 4, PAL.gold, PAL.whiteHot, 2.1, 1.3, 'CRIT', 0.48)
    // 돌진 궤도 레일 — 좌우 두 줄기 + 중앙 백열선
    for (i = 1; i <= 5; i++) {
      d = 0.55 + i * 0.95
      side = 0.55 + i * 0.12
      dPoint(p, PAL.amber, pos.x + hx * d + rx * side, pos.y + 0.28, pos.z + hz * d + rz * side, 1.7, 'CRIT')
      dPoint(p, PAL.amber, pos.x + hx * d - rx * side, pos.y + 0.28, pos.z + hz * d - rz * side, 1.7, 'CRIT')
      if (i % 2 === 1) dPoint(p, PAL.platinum, pos.x + hx * d, pos.y + 0.55, pos.z + hz * d, 1.2, 'END_ROD')
    }
    fxParticle(p, 'CLOUD', pos.x + hx * 1.2, pos.y + 0.25, pos.z + hz * 1.2, 2, 0.30, 0.1, 0.30, 0.02)
    fxParticle(p, 'CLOUD', pos.x + hx * 2.6, pos.y + 0.25, pos.z + hz * 2.6, 2, 0.30, 0.1, 0.30, 0.02)
    fxParticle(p, 'CRIT', pos.x + hx * 0.9, pos.y + 1.2, pos.z + hz * 0.9, 3, 0.3, 0.4, 0.3, 0.08)
    // 사운드 — 묵직한 방패 + 파동
    fxSound(p, 'ITEM_SHIELD_BLOCK', 1.25, 0.85)
    fxSound(p, 'ITEM_TRIDENT_RIPTIDE_2', 0.9, 0.75)
    fxSound(p, 'ENTITY_PLAYER_ATTACK_KNOCKBACK', 0.85, 0.9)
    fxSound(p, 'BLOCK_ANVIL_USE', 0.55, 1.25)
    if (hits > 0) {
      var fx0 = pos.x + hx * 2.2
      var fz0 = pos.z + hz * 2.2
      // 적중 — 방패벽이 부딪히는 수직 충격 + 방사 스파크
      shieldCrestDust(p, fx0, pos.y + 0.65, fz0, { x: hx, z: hz }, 0.2, 0.55, PAL.gold, PAL.platinum, 1.7, 1.2, 'CRIT')
      burstDust(p, fx0, pos.y + 1.0, fz0, 12, 0.15, 1.0, PAL.gold, PAL.platinum, 1.9, 1.1, 'CRIT')
      rayBurst(p, fx0, pos.y + 0.95, fz0, 5, 0.25, 1.25, PAL.amber, 1.6, 'CRIT', 0.2)
      fxParticle(p, 'SMASH', fx0, pos.y + 1.0, fz0, 3, 0.35, 0.2, 0.35, 0.0)
      fxParticle(p, 'DAMAGE_INDICATOR', fx0, pos.y + 1.2, fz0, 4, 0.4, 0.35, 0.4, 0.15)
      fxParticle(p, 'CRIT', fx0, pos.y + 1.1, fz0, 4, 0.4, 0.4, 0.4, 0.15)
      fxSound(p, 'ENTITY_PLAYER_ATTACK_STRONG', 1.05, 0.8)
      fxFlash(p, { x: fx0, y: pos.y, z: fz0 }, PAL.gold, PAL.platinum, 0.07, 150, 1.0, 'hit', VFX_RADIUS)
    } else {
      fxFlash(p, pos, PAL.gold, PAL.platinum, 0.05, 140, 0.6, 'cast', VFX_RADIUS)
    }
    shakeNear(p, hits > 0 ? 1.0 : 0.8, 240, 0)
  }

  // 전사 · 검방 Lv.5 수호 회전베기 — 360° 컴팩트 이중 수평 초승달 + 백금-황금 링 + 주변 적 넉백
  function fxWhirlSlash(p, phase, info) {
    if (info && String(info.style || '') === 'greatsword') { fxGiantCleave(p, phase, info); return }
    var pos = posOf(p)
    if (!pos) return
    var r = info ? num(info.radius, 4.5) : 4.5
    if (!(r > 0.5)) r = 4.5
    var hits = info ? num(info.hits, 0) : 0
    var cy = pos.y + 1.05
    var TAU = Math.PI * 2
    castEmblem(p, pos.x, pos.y + 0.05, pos.z, 1.9, PAL.gold, PAL.platinum, 'hex')
    // 초승달 참격 A — 360° 한 바퀴(호박 외곽 + 백금 칼날)
    arcDust(p, pos.x, cy + 0.16, pos.z, r * 0.99, 0, TAU, 26, PAL.amber, 2.3, 'CRIT', 0.12)
    arcDust(p, pos.x, cy + 0.16, pos.z, r * 0.90, 0.12, TAU + 0.12, 22, PAL.platinum, 1.25, 'END_ROD', 0.08)
    // 초승달 참격 B — 반대 높이·반대 위상의 두 번째 360°(황금 외곽 + 백열 칼날)
    arcDust(p, pos.x, cy - 0.14, pos.z, r * 0.95, Math.PI * 0.5, Math.PI * 2.5, 26, PAL.gold, 2.1, 'CRIT', 0.10)
    arcDust(p, pos.x, cy - 0.14, pos.z, r * 0.86, Math.PI * 0.62, Math.PI * 2.62, 22, PAL.whiteHot, 1.2, 'END_ROD', 0.07)
    // 화염 불티 링
    ringDust(p, pos.x, pos.y + 0.25, pos.z, r * 0.74, 16, PAL.ember, 1.8, 'FLAME', 0.06, 0)
    ringDust(p, pos.x, pos.y + 0.35, pos.z, r * 0.52, 10, PAL.pyroGold, 1.4, 'FLAME', 0.05, 0)
    fxParticle(p, 'SWEEP_ATTACK', pos.x, cy, pos.z, 5, r * 0.55, 0.2, r * 0.55, 0.04)
    fxParticle(p, 'FLAME', pos.x, pos.y + 0.7, pos.z, 8, r * 0.45, 0.3, r * 0.45, 0.04)
    fxParticle(p, 'CRIT', pos.x, pos.y + 0.95, pos.z, 8, r * 0.5, 0.35, r * 0.5, 0.14)
    fxParticle(p, 'ENCHANTED_HIT', pos.x, pos.y + 1.1, pos.z, 5, r * 0.45, 0.3, r * 0.45, 0.1)
    fxParticle(p, 'CLOUD', pos.x, pos.y + 0.2, pos.z, 6, r * 0.42, 0.05, r * 0.42, 0.04)
    burstDust(p, pos.x, cy, pos.z, 12, 0.2, r * 0.45, PAL.gold, PAL.platinum, 2.0, 1.1, 'CRIT')
    fxSound(p, 'ENTITY_PLAYER_ATTACK_SWEEP', 1.65, 0.65)
    fxSound(p, 'ENTITY_PLAYER_ATTACK_SWEEP', 1.15, 0.95)
    fxSound(p, 'ENTITY_PLAYER_ATTACK_STRONG', 0.95, 1.0)
    fxSound(p, 'ITEM_TRIDENT_RIPTIDE_1', 0.75, 1.15)
    fxSound(p, 'FIREWORK_ROCKET_TWINKLE', 0.6, 1.25)
    fxSound(p, 'ENTITY_BLAZE_SHOOT', 0.55, 1.35)
    if (hits > 0) {
      ringDust(p, pos.x, cy, pos.z, r * 0.62, 12, PAL.pyroGold, 1.8, 'CRIT', 0.05, 0.2)
      fxParticle(p, 'SWEEP_ATTACK', pos.x, cy, pos.z, 4, r * 0.65, 0.25, r * 0.65, 0.06)
      fxSound(p, 'ENTITY_PLAYER_ATTACK_CRIT', 0.9, 0.95)
    }
    fxFlash(p, pos, PAL.pyroGold, PAL.amber, 0.10, 180, 1.8, 'ult', VFX_RADIUS)
    shakeNear(p, hits > 0 ? 0.85 : 0.45, 220, 0)
  }

  // 도적 · 뒤치기 — 예리한 X자 참격: 얇은 진홍/마젠타 X 두 도(刀) + 백열 칼날선 + 4방향 바늘 스파이크
  function fxBackstab(p, phase, info) {
    var pp = posOf(p)
    var x = info ? num(info.x, pp ? pp.x : 0) : (pp ? pp.x : 0)
    var y = info ? num(info.y, pp ? pp.y + 1 : 65) : (pp ? pp.y + 1 : 65)
    var z = info ? num(info.z, pp ? pp.z : 0) : (pp ? pp.z : 0)
    var h = hLook(p)
    if (pp) {
      var dx = x - pp.x, dz = z - pp.z
      var dl = sqrtSafe(dx * dx + dz * dz)
      if (dl > 0.01) { h = { x: dx / dl, z: dz / dl } }
    }
    var bStyle = (info && info.style) ? String(info.style) : ''
    if (bStyle === 'single') {
      // 단도 · 암살 일격 — 굵은 단일 진홍 관통 섬광 (X자·4방향 스파이크 없음)
      var bDirX = num(h.x, 0), bDirZ = num(h.z, 1)
      var bLen = 1.85
      var bX0 = x - bDirX * bLen, bZ0 = z - bDirZ * bLen
      var bX1 = x + bDirX * bLen, bZ1 = z + bDirZ * bLen
      castEmblem(p, x, y - 0.95, z, 1.0, PAL.crimson, PAL.violetDeep, 'diamond')
      lineDust(p, bX0, y + 0.05, bZ0, bX1, y + 0.05, bZ1, 18, PAL.crimson, 3.4, 'CRIT')
      lineDust(p, bX0 + bDirX * 0.3, y + 0.05, bZ0 + bDirZ * 0.3, bX1 - bDirX * 0.3, y + 0.05, bZ1 - bDirZ * 0.3, 14, PAL.whiteHot, 1.5, 'END_ROD')
      lineDust(p, x - bDirX * 0.95, y + 0.24, z - bDirZ * 0.95, x + bDirX * 0.95, y + 0.24, z + bDirZ * 0.95, 8, PAL.violet, 1.5, 'CRIT')
      ringDust(p, x, y, z, 0.42, 8, PAL.crimson, 1.3, 'CRIT', 0.02, 0.3)
      burstDust(p, x, y + 0.05, z, 14, 0.06, 0.55, PAL.crimson, PAL.whiteHot, 2.0, 1.0, 'CRIT')
      fxParticle(p, 'CRIT', x, y + 0.05, z, 18, 0.28, 0.35, 0.28, 0.2)
      fxParticle(p, 'ENCHANTED_HIT', x, y, z, 8, 0.2, 0.25, 0.2, 0.12)
      fxParticle(p, 'PORTAL', x, y, z, 6, 0.25, 0.3, 0.25, 0.1)
      fxParticle(p, 'DAMAGE_INDICATOR', x, y + 0.3, z, 5, 0.25, 0.3, 0.25, 0.1)
      fxSoundAt(p, 'ENTITY_PLAYER_ATTACK_CRIT', 1.45, 0.82, x, y, z)
      fxSoundAt(p, 'ITEM_TRIDENT_RIPTIDE_2', 0.85, 1.35, x, y, z)
      fxSoundAt(p, 'BLOCK_AMETHYST_BLOCK_CHIME', 1.0, 1.35, x, y, z)
      fxFlash(p, { x: x, y: y - 1.0, z: z }, PAL.crimson, PAL.violetDeep, 0.10, 170, 1.5, 'ult', VFX_RADIUS)
      shakeNear(p, 0.65, 200, 0)
      return
    }
    if (bStyle === 'dual') {
      // 쌍도 · 쌍인 교차 — 전방 좌/우 2연속 교차 베기 + 쌍수 X자 번개 섬광
      var bPx = pp ? pp.x : x
      var bPz = pp ? pp.z : z
      var bCy = y - 0.05
      frontArc(p, bPx, bCy + 0.12, bPz, h, 1.35, 1.25, 11, PAL.crimson, 2.4, 'CRIT', 0.22)
      frontArc(p, bPx, bCy + 0.22, bPz, h, 1.75, 1.15, 12, PAL.magenta, 2.2, 'CRIT', -0.18)
      var bXr = 0.95, bXz = 0.68
      lineDust(p, x - bXr, y - 0.75, z - bXz, x + bXr, y + 0.75, z + bXz, 12, PAL.electroWhite, 1.6, 'ELECTRIC_SPARK')
      lineDust(p, x - bXr, y + 0.75, z - bXz, x + bXr, y - 0.75, z + bXz, 12, PAL.electroViolet, 1.6, 'ELECTRIC_SPARK')
      lineDust(p, x - bXr * 0.8, y - 0.6, z - bXz * 0.8, x + bXr * 0.8, y + 0.6, z + bXz * 0.8, 9, PAL.whiteHot, 1.0, 'END_ROD')
      lineDust(p, x - bXr * 0.8, y + 0.6, z - bXz * 0.8, x + bXr * 0.8, y - 0.6, z + bXz * 0.8, 9, PAL.electroWhite, 1.0, 'END_ROD')
      burstDust(p, x, y, z, 12, 0.08, 0.75, PAL.magenta, PAL.magenta, 2.0, 1.0, 'ELECTRIC_SPARK')
      ringDust(p, x, y, z, 0.7, 10, PAL.crimson, 1.5, 'CRIT', 0.03, 0.4)
      fxParticle(p, 'CRIT', x, y, z, 9, 0.4, 0.45, 0.4, 0.22)
      fxParticle(p, 'ENCHANTED_HIT', x, y, z, 5, 0.3, 0.35, 0.3, 0.12)
      fxParticle(p, 'DAMAGE_INDICATOR', x, y + 0.25, z, 4, 0.3, 0.32, 0.3, 0.1)
      fxSoundAt(p, 'ENTITY_PLAYER_ATTACK_SWEEP', 1.35, 1.15, x, y, z)
      fxSoundAt(p, 'ENTITY_PLAYER_ATTACK_SWEEP', 1.1, 1.35, x, y, z)
      fxSoundAt(p, 'ENTITY_PLAYER_ATTACK_CRIT', 1.15, 1.05, x, y, z)
      fxSoundAt(p, 'ITEM_TRIDENT_RIPTIDE_3', 0.75, 1.2, x, y, z)
      fxSoundAt(p, 'BLOCK_NOTE_BLOCK_CHIME', 0.8, 1.9, x, y, z)
      fxFlash(p, { x: x, y: y - 1.0, z: z }, PAL.magenta, PAL.electroViolet, 0.09, 150, 1.2, 'hit', VFX_RADIUS)
      shakeNear(p, 0.5, 170, 0)
      return
    }
    var rx = -num(h.z, 0), rz = num(h.x, 0)
    var len = 1.22
    castEmblem(p, x, y - 0.95, z, 1.35, PAL.magenta, PAL.violet, 'diamond')
    // X자 1도 — 진홍 외곽 + 백열 칼날
    lineDust(p, x - rx * len, y - len * 0.82, z - rz * len, x + rx * len, y + len * 0.82, z + rz * len, 12, PAL.crimson, 2.2, 'CRIT')
    lineDust(p, x - rx * len * 0.92, y - len * 0.74, z - rz * len * 0.92, x + rx * len * 0.92, y + len * 0.74, z + rz * len * 0.92, 9, PAL.whiteHot, 1.0, 'END_ROD')
    // X자 2도 — 마젠타 외곽 + 전기 백색 칼날
    lineDust(p, x - rx * len, y + len * 0.82, z - rz * len, x + rx * len, y - len * 0.82, z + rz * len, 12, PAL.magenta, 2.0, 'CRIT')
    lineDust(p, x - rx * len * 0.92, y + len * 0.74, z - rz * len * 0.92, x + rx * len * 0.92, y - len * 0.74, z + rz * len * 0.92, 9, PAL.electroWhite, 1.0, 'END_ROD')
    // 예리한 날끝 에코 — X 테두리 바깥 짧은 평행 칼날선 (4줄)
    lineDust(p, x - rx * len * 0.55 - 0.07, y - len * 0.40, z - rz * len * 0.55 - 0.07, x + rx * len * 0.55 - 0.07, y + len * 0.40, z + rz * len * 0.55 - 0.07, 4, PAL.crimson, 1.2, 'CRIT')
    lineDust(p, x - rx * len * 0.55 + 0.07, y + len * 0.40, z - rz * len * 0.55 + 0.07, x + rx * len * 0.55 + 0.07, y - len * 0.40, z + rz * len * 0.55 + 0.07, 4, PAL.magenta, 1.2, 'CRIT')
    // 중심 교차점 — 4방향 바늘 스파이크
    var k, a, r0 = 0.12, r1 = 0.95
    for (k = 0; k < 4; k++) {
      a = k * Math.PI * 0.5 + Math.PI * 0.25
      dPoint(p, PAL.violet, x + cosSafe(a) * r0, y + sinSafe(a) * r0, z, 1.4, 'CRIT')
      dPoint(p, PAL.whiteHot, x + cosSafe(a) * r1, y + sinSafe(a) * r1, z, 1.1, 'END_ROD')
    }
    burstDust(p, x, y, z, 12, 0.08, 0.72, PAL.magenta, PAL.whiteHot, 1.9, 1.0, 'CRIT')
    fxParticle(p, 'CRIT', x, y, z, 8, 0.42, 0.5, 0.42, 0.24)
    fxParticle(p, 'ENCHANTED_HIT', x, y, z, 5, 0.32, 0.42, 0.32, 0.14)
    fxParticle(p, 'PORTAL', x, y, z, 5, 0.3, 0.4, 0.3, 0.12)
    fxParticle(p, 'REVERSE_PORTAL', x, y, z, 3, 0.22, 0.3, 0.22, 0.04)
    fxParticle(p, 'DAMAGE_INDICATOR', x, y + 0.22, z, 3, 0.28, 0.32, 0.28, 0.1)
    fxSoundAt(p, 'ENTITY_PLAYER_ATTACK_CRIT', 1.35, 0.9, x, y, z)
    fxSoundAt(p, 'ENTITY_PLAYER_ATTACK_SWEEP', 1.1, 1.25, x, y, z)
    fxSoundAt(p, 'ITEM_TRIDENT_RIPTIDE_1', 0.65, 1.4, x, y, z)
    fxSoundAt(p, 'BLOCK_NOTE_BLOCK_CHIME', 0.85, 1.75, x, y, z)
    fxSoundAt(p, 'BLOCK_AMETHYST_BLOCK_CHIME', 0.75, 1.55, x, y, z)
    fxFlash(p, { x: x, y: y - 1.0, z: z }, PAL.magenta, PAL.violet, 0.11, 170, 1.6, 'ult', VFX_RADIUS)
    shakeNear(p, 0.7, 200, 0)
  }

  function shadowPillar(p, x, y, z, power) {
    var pw = num(power, 1)
    // 즉시 원형 마법 링
    ringDust(p, x, y + 0.08, z, 1.1, 12, PAL.violet, 1.8, 'PORTAL', 0.03, 0)
    ringDust(p, x, y + 0.12, z, 0.65, 8, PAL.magenta, 1.2, 'REVERSE_PORTAL', 0.02, 0.4)
    // 자수정-흑연 이중 나선 워프 기둥 — 수직으로 곧게 솟는 두 나선
    spiralDust(p, x, y + 0.15, z, 0.5 * pw, 0.28 * pw, 1.5, 14, 2.2, PAL.violetDeep, 2.0, 'PORTAL', 0)
    spiralDust(p, x, y + 0.15, z, 0.5 * pw, 0.28 * pw, 1.5, 12, 2.2, PAL.magenta, 1.7, 'REVERSE_PORTAL', Math.PI)
    lineDust(p, x, y + 0.2, z, x, y + 2.1, z, 8, PAL.graphite, 2.2, 'SMOKE')
    burstDust(p, x, y + 1.0, z, 8, 0.1, 0.55, PAL.violet, PAL.magenta, 1.8, 1.0, 'PORTAL')
    fxParticle(p, 'LARGE_SMOKE', x, y + 1.0, z, 6, 0.3, 0.45, 0.3, 0.02)
    fxParticle(p, 'SMOKE', x, y + 0.8, z, 8, 0.35, 0.45, 0.35, 0.02)
    fxParticle(p, 'PORTAL', x, y + 1.0, z, 6, 0.3, 0.4, 0.3, 0.2)
    fxParticle(p, 'END_ROD', x, y + 1.2, z, 4, 0.2, 0.4, 0.2, 0.02)
    fxParticle(p, 'REVERSE_PORTAL', x, y + 1.0, z, 4, 0.25, 0.35, 0.25, 0.05)
  }
  // 도적 · 그림자 이동 — 출발/도착 수직 나선 워프 기둥 + 자수정 번개 잔광
  function fxShadowStep(p, phase, info) {
    var sStyle = (info && info.style) ? String(info.style) : ''
    if (phase === 'ambush') {
      // 그림자 잠행 — 다음 일격 암습 강화 순간의 진홍-보라 집중 섬광
      var aX = info ? num(info.x, 0) : 0
      var aY = info ? num(info.y, 65) : 65
      var aZ = info ? num(info.z, 0) : 0
      lineDust(p, aX - 0.65, aY, aZ, aX + 0.65, aY, aZ, 8, PAL.crimson, 2.0, 'CRIT')
      lineDust(p, aX, aY - 0.65, aZ, aX, aY + 0.65, aZ, 8, PAL.violetDeep, 1.8, 'PORTAL')
      burstDust(p, aX, aY, aZ, 10, 0.06, 0.55, PAL.crimson, PAL.violet, 1.7, 0.9, 'CRIT')
      fxParticle(p, 'CRIT', aX, aY, aZ, 8, 0.3, 0.35, 0.3, 0.2)
      fxSoundAt(p, 'ENTITY_PLAYER_ATTACK_CRIT', 1.2, 1.05, aX, aY, aZ)
      fxSoundAt(p, 'BLOCK_AMETHYST_BLOCK_CHIME', 0.7, 1.45, aX, aY, aZ)
      return
    }
    var from = (info && info.from) ? info.from : null
    var to = (info && info.to) ? info.to : posOf(p)
    if (!from || !to) return
    if (sStyle === 'single') {
      // 단도 · 그림자 잠행 — 어두운 잔상 (출발·도착 흑연 연기 + 경로 실루엣)
      var sFx = num(from.x, 0), sFy = num(from.y, 64), sFz = num(from.z, 0)
      var sTx = num(to.x, 0), sTy = num(to.y, 64), sTz = num(to.z, 0)
      var sDx = sTx - sFx, sDy = sTy - sFy, sDz = sTz - sFz
      lineDust(p, sFx, sFy + 0.2, sFz, sFx, sFy + 2.0, sFz, 7, PAL.graphite, 2.3, 'SMOKE')
      lineDust(p, sTx, sTy + 0.2, sTz, sTx, sTy + 2.0, sTz, 7, PAL.graphite, 2.3, 'SMOKE')
      ringDust(p, sFx, sFy + 0.08, sFz, 0.7, 9, PAL.violetDeep, 1.5, 'PORTAL', 0.02, 0)
      ringDust(p, sTx, sTy + 0.08, sTz, 0.8, 10, PAL.violetDeep, 1.6, 'PORTAL', 0.02, 0.4)
      var sI, sF, sPx, sPy, sPz
      for (sI = 1; sI <= 4; sI++) {
        sF = sI / 5
        sPx = sFx + sDx * sF; sPy = sFy + sDy * sF + 1.0; sPz = sFz + sDz * sF
        lineDust(p, sPx, sPy - 0.55, sPz, sPx, sPy + 0.55, sPz, 4, PAL.graphite, 1.9, 'SMOKE')
        if (sI % 2 === 0) dPoint(p, PAL.violetDeep, sPx, sPy + 0.2, sPz, 1.4, 'PORTAL')
      }
      fxParticle(p, 'LARGE_SMOKE', sFx, sFy + 0.9, sFz, 6, 0.3, 0.4, 0.3, 0.02)
      fxParticle(p, 'SMOKE', sFx, sFy + 0.7, sFz, 8, 0.35, 0.4, 0.35, 0.02)
      fxParticle(p, 'LARGE_SMOKE', sTx, sTy + 0.9, sTz, 6, 0.3, 0.4, 0.3, 0.02)
      fxParticle(p, 'SMOKE', sTx, sTy + 0.7, sTz, 8, 0.35, 0.4, 0.35, 0.02)
      fxParticle(p, 'PORTAL', sTx, sTy + 1.0, sTz, 6, 0.3, 0.4, 0.3, 0.15)
      fxFlash(p, { x: sTx, y: sTy, z: sTz }, PAL.violetDeep, PAL.graphite, 0.05, 140, 0.8, 'soft', VFX_RADIUS)
      fxSound(p, 'ENTITY_ENDERMAN_TELEPORT', 1.05, 1.1)
      fxSound(p, 'ENTITY_ILLUSIONER_MIRROR_MOVE', 0.8, 0.9)
      fxSound(p, 'BLOCK_AMETHYST_BLOCK_CHIME', 0.6, 1.15)
      shakeNear(p, 0.3, 140, 0)
      return
    }
    if (sStyle === 'dual') {
      // 쌍도 · 그림자 선풍 — 경로를 감는 나선 보라 잔상 + 바람 가르기
      var dFx = num(from.x, 0), dFy = num(from.y, 64), dFz = num(from.z, 0)
      var dTx = num(to.x, 0), dTy = num(to.y, 64), dTz = num(to.z, 0)
      var dDx = dTx - dFx, dDy = dTy - dFy, dDz = dTz - dFz
      var dLen = sqrtSafe(dDx * dDx + dDz * dDz)
      var dUx = dLen > 0.001 ? dDx / dLen : 0, dUz = dLen > 0.001 ? dDz / dLen : 1
      var dPx = -dUz, dPz = dUx
      var dN = 18
      var dI, dF, dAng, dR, dY
      for (dI = 0; dI < dN; dI++) {
        dF = dI / (dN - 1)
        dAng = dF * Math.PI * 2 * 2.4
        dR = 0.62 * (0.35 + 0.65 * sinSafe(dF * Math.PI))
        dY = dFy + dDy * dF + 0.95 + 0.42 * sinSafe(dAng + Math.PI * 0.5)
        dPoint(p, (dI % 2 === 0) ? PAL.magenta : PAL.violet,
          dFx + dDx * dF + dPx * cosSafe(dAng) * dR, dY,
          dFz + dDz * dF + dPz * cosSafe(dAng) * dR,
          1.7, (dI % 3 === 0) ? 'REVERSE_PORTAL' : 'PORTAL')
      }
      lineDust(p, dFx, dFy + 1.0, dFz, dTx, dTy + 1.0, dTz, 10, PAL.violetDeep, 2.2, 'CRIT')
      lineDust(p, dFx, dFy + 1.12, dFz, dTx, dTy + 1.12, dTz, 8, PAL.electroWhite, 1.0, 'END_ROD')
      ringDust(p, dTx, dTy + 0.55, dTz, 0.72, 10, PAL.magenta, 1.6, 'SWEEP_ATTACK', 0.04, 0.3)
      ringDust(p, dFx, dFy + 0.12, dFz, 0.62, 8, PAL.violetDeep, 1.5, 'PORTAL', 0.02, 0)
      burstDust(p, dTx, dTy + 0.95, dTz, 10, 0.08, 0.6, PAL.magenta, PAL.violet, 1.8, 1.0, 'CRIT')
      fxParticle(p, 'SWEEP_ATTACK', dTx, dTy + 1.0, dTz, 3, 0.25, 0.1, 0.25, 0.02)
      fxParticle(p, 'END_ROD', dTx, dTy + 1.1, dTz, 4, 0.2, 0.3, 0.2, 0.02)
      fxFlash(p, { x: dTx, y: dTy, z: dTz }, PAL.violet, PAL.magenta, 0.06, 150, 0.9, 'soft', VFX_RADIUS)
      fxSound(p, 'ENTITY_PLAYER_ATTACK_SWEEP', 1.15, 1.3)
      fxSound(p, 'ITEM_TRIDENT_RIPTIDE_1', 0.75, 1.3)
      fxSound(p, 'BLOCK_AMETHYST_BLOCK_CHIME', 0.7, 1.45)
      shakeNear(p, 0.35, 150, 0)
      return
    }
    shadowPillar(p, num(from.x, 0), num(from.y, 64), num(from.z, 0), 1.0)
    shadowPillar(p, num(to.x, 0), num(to.y, 64), num(to.z, 0), 1.15)
    var dx = num(to.x, 0) - num(from.x, 0)
    var dy = num(to.y, 64) - num(from.y, 64)
    var dz = num(to.z, 0) - num(from.z, 0)
    var dist = sqrtSafe(dx * dx + dy * dy + dz * dz)
    var steps = Math.max(1, Math.min(10, Math.floor(dist / 0.8)))
    var k, f
    for (k = 1; k <= steps; k++) {
      f = k / (steps + 1)
      fxDust(p, PAL.violetDeep, num(from.x, 0) + dx * f, num(from.y, 64) + dy * f + 0.9, num(from.z, 0) + dz * f, 1, 0.08, 0.12, 0.08, 0.01, 1.6, 'PORTAL')
      if (k % 2 === 0) fxDust(p, PAL.magenta, num(from.x, 0) + dx * f, num(from.y, 64) + dy * f + 1.1, num(from.z, 0) + dz * f, 1, 0.06, 0.1, 0.06, 0.01, 1.0, 'END_ROD')
    }
    fxFlash(p, { x: num(to.x, 0), y: num(to.y, 64), z: num(to.z, 0) }, PAL.violet, PAL.magenta, 0.06, 150, 0.9, 'soft', VFX_RADIUS)
    fxSound(p, 'ENTITY_ENDERMAN_TELEPORT', 1.15, 1.25)
    fxSound(p, 'ENTITY_ENDERMAN_TELEPORT', 0.75, 0.8)
    fxSound(p, 'ENTITY_ENDERPEARL_THROW', 0.8, 1.1)
    fxSound(p, 'BLOCK_AMETHYST_BLOCK_CHIME', 0.75, 1.35)
    shakeNear(p, 0.35, 150, 0)
  }

  // 궁수 · 관통 사격 — 직선 고속 바람 빔: 백색-청록 코어 + 좌우 평행 돌풍 레일 + 나선 바람 리본 + 화살촉 쐐기
  function fxPierceShot(p, phase, info) {
    var pos = posOf(p)
    if (!pos) return
    var d = lookVec(p)
    var eyeY = pos.y + 1.5
    try { if (typeof p.getEyeY === 'function') eyeY = num(p.getEyeY(), pos.y + 1.5) } catch (e0) {}
    var len = info ? num(info.wallT, 24) : 24
    if (!(len > 0.5)) len = 24
    if (len > 28) len = 28
    var pStyle = (info && info.style) ? String(info.style) : ''
    if (pStyle === 'shortbow') {
      // 단궁 · 속사 연발 — 빠른 2연속 화살: 위·아래 두 줄의 가는 민트 화살 궤적 + 경쾌한 바람 스파크
      var sPos = pos
      var sEye = eyeY
      var sDx = d.x, sDy = d.y, sDz = d.z
      var sLen = len
      if (sLen > 20) sLen = 20
      var sAng = Math.atan2(sDz, sDx)
      castEmblem(p, sPos.x, sPos.y + 0.05, sPos.z, 1.3, PAL.mint, PAL.emerald, 'diamond')
      var ssK, ssI, offY, tt, arrowCol
      for (ssK = 0; ssK < 2; ssK++) {
        offY = (ssK === 0) ? 0.10 : -0.10
        arrowCol = (ssK === 0) ? PAL.mint : PAL.emerald
        for (ssI = 1; ssI <= 11; ssI++) {
          tt = sLen * ssI / 11
          dPoint(p, arrowCol, sPos.x + sDx * tt, sEye + sDy * tt + offY, sPos.z + sDz * tt, 1.25, 'END_ROD')
          if (ssI % 2 === 0) dPoint(p, PAL.white, sPos.x + sDx * tt, sEye + sDy * tt + offY, sPos.z + sDz * tt, 0.9, 'CRIT')
        }
        dPoint(p, PAL.gold, sPos.x + sDx * sLen, sEye + sDy * sLen + offY, sPos.z + sDz * sLen, 1.5, 'FIREWORK')
      }
      arcDust(p, sPos.x, sEye, sPos.z, 0.72, sAng - 0.55, sAng + 0.55, 8, PAL.mint, 1.5, 'END_ROD', 0.05, 0)
      for (ssI = 1; ssI <= 5; ssI++) {
        tt = sLen * ssI / 5
        dPoint(p, PAL.teal, sPos.x + sDx * tt + 0.16, sEye + sDy * tt + 0.26, sPos.z + sDz * tt, 1.1, 'END_ROD')
        dPoint(p, PAL.mint, sPos.x + sDx * tt - 0.16, sEye + sDy * tt - 0.24, sPos.z + sDz * tt, 1.1, 'END_ROD')
      }
      burstDust(p, sPos.x + sDx * 0.8, sEye + sDy * 0.8, sPos.z + sDz * 0.8, 8, 0.05, 0.35, PAL.emerald, PAL.mint, 1.5, 0.9, 'CRIT')
      fxParticle(p, 'SWEEP_ATTACK', sPos.x + sDx * 0.7, sEye, sPos.z + sDz * 0.7, 2, 0.08, 0.04, 0.08, 0.0)
      fxParticle(p, 'CRIT', sPos.x + sDx * 0.8, sEye, sPos.z + sDz * 0.8, 3, 0.08, 0.08, 0.08, 0.02)
      fxSound(p, 'ENTITY_ARROW_SHOOT', 1.3, 1.6)
      fxSound(p, 'ENTITY_ARROW_SHOOT', 1.2, 1.35)
      fxSound(p, 'BLOCK_NOTE_BLOCK_CHIME', 0.45, 1.9)
      if (info && num(info.hits, 0) > 0) {
        var shx = num(info.x, sPos.x + sDx * sLen)
        var shy = num(info.y, sEye + sDy * sLen)
        var shz = num(info.z, sPos.z + sDz * sLen)
        ringDust(p, shx, shy, shz, 0.55, 8, PAL.mint, 1.4, 'END_ROD', 0.03, 0)
        ringDust(p, shx, shy, shz, 0.95, 10, PAL.emerald, 1.5, 'CRIT', 0.05, 0.4)
        burstDust(p, shx, shy, shz, 8, 0.05, 0.5, PAL.emerald, PAL.mint, 1.5, 0.9, 'CRIT')
        fxParticle(p, 'ENCHANTED_HIT', shx, shy, shz, 4, 0.25, 0.3, 0.25, 0.16)
        fxSoundAt(p, 'ENTITY_ARROW_HIT', 1.05, 1.35, shx, shy, shz)
        fxFlash(p, { x: shx, y: shy - 1.0, z: shz }, PAL.mint, PAL.emerald, 0.05, 120, 0.7, 'hit', VFX_RADIUS)
      }
      shakeNear(p, 0.28, 120, 0)
      return
    }
    var k, t, f, ang, rad, ox, oz
    var ux, uy, uz, ul, vx, vy, vz
    castEmblem(p, pos.x, pos.y + 0.05, pos.z, 1.6, PAL.teal, PAL.mint, 'diamond')
    // 바람 빔 코어 — 백색 심 + 청록 외곽 (직선 고속)
    lineDust(p, pos.x + d.x * 0.4, eyeY + d.y * 0.4, pos.z + d.z * 0.4, pos.x + d.x * len, eyeY + d.y * len, pos.z + d.z * len, 18, PAL.white, 1.0, 'END_ROD')
    lineDust(p, pos.x + d.x * 0.4, eyeY + d.y * 0.4, pos.z + d.z * 0.4, pos.x + d.x * len, eyeY + d.y * len, pos.z + d.z * len, 16, PAL.teal, 1.9, 'ELECTRIC_SPARK')
    // 빔 수직 두 축
    ux = -d.z; uy = 0; uz = d.x
    ul = sqrtSafe(ux * ux + uz * uz)
    if (ul < 0.001) { ux = 1; uy = 0; uz = 0; ul = 1 }
    ux = ux / ul; uz = uz / ul
    vx = d.y * uz - d.z * uy
    vy = d.z * ux - d.x * uz
    vz = d.x * uy - d.y * ux
    // 좌우 평행 돌풍 레일 — 빔에 나란한 두 줄기
    for (k = 0; k < 9; k++) {
      f = 0.12 + 0.85 * k / 8
      t = len * f
      dPoint(p, PAL.mint, pos.x + d.x * t + ux * 0.30, eyeY + d.y * t + 0.04, pos.z + d.z * t + uz * 0.30, 1.3, 'END_ROD')
      dPoint(p, PAL.emerald, pos.x + d.x * t - ux * 0.30, eyeY + d.y * t - 0.04, pos.z + d.z * t - uz * 0.30, 1.3, 'END_ROD')
    }
    // 나선 바람 리본 — 빔을 감는 가는 고리
    for (k = 0; k < 20; k++) {
      f = k / 19
      t = len * f
      ang = f * Math.PI * 2 * 2.2
      rad = 0.34
      ox = (ux * cosSafe(ang) + vx * sinSafe(ang)) * rad
      oz = (uz * cosSafe(ang) + vz * sinSafe(ang)) * rad
      dPoint(p, (k % 2 === 0) ? PAL.mint : PAL.emerald, pos.x + d.x * t + ox, eyeY + d.y * t + vy * sinSafe(ang) * rad, pos.z + d.z * t + oz, 1.4, 'END_ROD')
    }
    // 화살촉 쐐기 — 빔 끝의 바람 삼각형
    dPoint(p, PAL.white, pos.x + d.x * len + ux * 0.42, eyeY + d.y * len, pos.z + d.z * len + uz * 0.42, 1.5, 'END_ROD')
    dPoint(p, PAL.white, pos.x + d.x * len - ux * 0.42, eyeY + d.y * len, pos.z + d.z * len - uz * 0.42, 1.5, 'END_ROD')
    dPoint(p, PAL.teal, pos.x + d.x * (len + 0.45), eyeY + d.y * (len + 0.45), pos.z + d.z * (len + 0.45), 1.9, 'ELECTRIC_SPARK')
    // 시위 발사 버스트
    burstDust(p, pos.x + d.x * 0.9, eyeY - 0.1 + d.y * 0.9, pos.z + d.z * 0.9, 8, 0.05, 0.4, PAL.emerald, PAL.mint, 1.6, 1.0, 'CRIT')
    fxParticle(p, 'CLOUD', pos.x + d.x * 0.6, eyeY - 0.2, pos.z + d.z * 0.6, 4, 0.12, 0.12, 0.12, 0.02)
    fxParticle(p, 'SWEEP_ATTACK', pos.x + d.x * 0.7, eyeY, pos.z + d.z * 0.7, 2, 0.08, 0.04, 0.08, 0.0)
    fxParticle(p, 'CRIT', pos.x + d.x * 0.8, eyeY, pos.z + d.z * 0.8, 3, 0.08, 0.08, 0.08, 0.02)
    fxSound(p, 'ENTITY_ARROW_SHOOT', 1.5, 1.3)
    fxSound(p, 'ENTITY_ARROW_SHOOT', 1.0, 0.9)
    fxSound(p, 'ITEM_TRIDENT_THROW', 0.85, 1.35)
    fxSound(p, 'BLOCK_AMETHYST_BLOCK_CHIME', 0.55, 1.7)
    if (info && num(info.hits, 0) > 0) {
      var hx = info ? num(info.x, pos.x + d.x * len) : pos.x + d.x * len
      var hy = info ? num(info.y, eyeY + d.y * len) : eyeY + d.y * len
      var hz = info ? num(info.z, pos.z + d.z * len) : pos.z + d.z * len
      // 적중 — 관통 충격파 링 + 방사 별빛
      ringDust(p, hx, hy, hz, 1.15, 14, PAL.teal, 1.9, 'CRIT', 0.05, 0)
      ringDust(p, hx, hy, hz, 0.62, 8, PAL.white, 1.2, 'END_ROD', 0.03, 0.4)
      ringDust(p, hx, hy, hz, 1.7, 12, PAL.mint, 1.6, 'END_ROD', 0.08, 0.2)
      rayBurst(p, hx, hy, hz, 6, 0.2, 1.2, PAL.emerald, 1.5, 'CRIT', 0.3)
      burstDust(p, hx, hy, hz, 12, 0.08, 0.8, PAL.emerald, PAL.mint, 1.8, 1.0, 'CRIT')
      fxParticle(p, 'ENCHANTED_HIT', hx, hy, hz, 5, 0.3, 0.35, 0.3, 0.18)
      fxParticle(p, 'CRIT', hx, hy, hz, 5, 0.3, 0.35, 0.3, 0.18)
      fxParticle(p, 'END_ROD', hx, hy, hz, 4, 0.15, 0.15, 0.15, 0.02)
      fxSoundAt(p, 'ENTITY_ARROW_HIT', 1.15, 1.15, hx, hy, hz)
      fxFlash(p, { x: hx, y: hy - 1.0, z: hz }, PAL.teal, PAL.mint, 0.06, 140, 0.8, 'hit', VFX_RADIUS)
    }
    shakeNear(p, 0.55, 170, 0)
  }

  // 궁수 · 다중 사격 — 부채꼴 3갈래 화살: 갈래마다 화살대+촉 꺾쇠+깃털을 갖춘 부챗살
  function fxMultiShot(p, phase, info) {
    var pos = posOf(p)
    if (!pos) return
    var eyeY = pos.y + 1.5
    try { if (typeof p.getEyeY === 'function') eyeY = num(p.getEyeY(), pos.y + 1.5) } catch (e0) {}
    var yaw0 = yawDegOf(p), pitch = pitchDegOf(p)
    var rays = info ? Math.max(1, Math.floor(num(info.rays, 3))) : 3
    if (rays > 5) rays = 5
    var spread = info ? num(info.spreadDeg, 14) : 14
    var cp = cosSafe(pitch * Math.PI / 180)
    var sp = sinSafe(pitch * Math.PI / 180)
    var r, k, s, off, yaw, dx, dy, dz, bx, by, bz, tipx, tipz
    var dx0 = -sinSafe(yaw0 * Math.PI / 180) * cp
    var dz0 = cosSafe(yaw0 * Math.PI / 180) * cp
    var baseAng = Math.atan2(dz0, dx0)
    if (!isFinite(baseAng)) baseAng = Math.PI / 2
    var fanSpan = (spread * rays + 12) * Math.PI / 180
    var mStyle = (info && info.style) ? String(info.style) : ''
    if (mStyle === 'shortbow') {
      // 단궁 · 부채꼴 난사 — 넓은 5갈래 부채꼴 연사: 갈래마다 짧은 민트 화살 + 큰 부채꼴 섬광
      castEmblem(p, pos.x, pos.y + 0.05, pos.z, 1.5, PAL.mint, PAL.emerald, 'diamond')
      var fR, fK, fS, fOff, fYaw, fdx, fdy, fdz
      for (fR = 0; fR < rays; fR++) {
        fOff = (fR - (rays - 1) / 2) * spread * Math.PI / 180
        fYaw = yaw0 * Math.PI / 180 + fOff
        fdx = -sinSafe(fYaw) * cp; fdy = -sp; fdz = cosSafe(fYaw) * cp
        for (fK = 1; fK <= 9; fK++) {
          fS = 11.0 * fK / 9
          dPoint(p, (fK % 2 === 0) ? PAL.mint : PAL.emerald, pos.x + fdx * fS, eyeY + fdy * fS, pos.z + fdz * fS, 1.5, 'CRIT')
        }
        dPoint(p, PAL.gold, pos.x + fdx * 11.6, eyeY + fdy * 11.6, pos.z + fdz * 11.6, 1.5, 'FIREWORK')
        dPoint(p, PAL.mint, pos.x + fdx * 1.2 + 0.07, eyeY + fdy * 1.2 + 0.15, pos.z + fdz * 1.2, 1.1, 'END_ROD')
        dPoint(p, PAL.emerald, pos.x + fdx * 1.2 - 0.07, eyeY + fdy * 1.2 - 0.1, pos.z + fdz * 1.2, 1.1, 'END_ROD')
      }
      arcDust(p, pos.x, eyeY - 0.15, pos.z, 1.0, baseAng - fanSpan / 2, baseAng + fanSpan / 2, 14, PAL.mint, 1.9, 'CRIT')
      arcDust(p, pos.x, eyeY - 0.15, pos.z, 0.62, baseAng - fanSpan / 2, baseAng + fanSpan / 2, 10, PAL.gold, 1.3, 'END_ROD')
      fxParticle(p, 'SWEEP_ATTACK', pos.x, eyeY - 0.2, pos.z, 3, 0.3, 0.1, 0.3, 0.0)
      fxParticle(p, 'CLOUD', pos.x, eyeY - 0.4, pos.z, 4, 0.25, 0.1, 0.25, 0.02)
      fxSound(p, 'ENTITY_ARROW_SHOOT', 1.3, 1.2)
      fxSound(p, 'ENTITY_ARROW_SHOOT', 1.15, 1.45)
      fxSound(p, 'FIREWORK_ROCKET_TWINKLE', 0.5, 1.7)
      if (info && num(info.hits, 0) > 0) {
        fxSound(p, 'ENTITY_ARROW_HIT', 0.9, 1.25)
        fxFlash(p, pos, PAL.mint, PAL.emerald, 0.05, 120, 0.55, 'hit', VFX_RADIUS)
      }
      shakeNear(p, 0.32, 140, 0)
      return
    }
    if (mStyle === 'longbow') {
      // 장궁 · 폭풍 쌍시 — 좁은 각도 2발 집중 저격: 굵은 청록 쌍시선 + 별 고리
      castEmblem(p, pos.x, pos.y + 0.05, pos.z, 1.4, PAL.teal, PAL.white, 'diamond')
      var lR, lK, lS, lOff, lYaw, ldx, ldy, ldz, loffY
      for (lR = 0; lR < rays; lR++) {
        lOff = (lR - (rays - 1) / 2) * spread * Math.PI / 180
        lYaw = yaw0 * Math.PI / 180 + lOff
        ldx = -sinSafe(lYaw) * cp; ldy = -sp; ldz = cosSafe(lYaw) * cp
        for (lK = 1; lK <= 13; lK++) {
          lS = 18.0 * lK / 13
          loffY = (lR === 0) ? 0.08 : -0.08
          dPoint(p, (lK % 2 === 0) ? PAL.teal : PAL.white, pos.x + ldx * lS, eyeY + ldy * lS + loffY, pos.z + ldz * lS, 1.8, 'END_ROD')
          if (lK % 3 === 0) dPoint(p, PAL.mint, pos.x + ldx * lS + 0.1, eyeY + ldy * lS - loffY, pos.z + ldz * lS - 0.1, 1.2, 'CRIT')
        }
        dPoint(p, PAL.gold, pos.x + ldx * 19.0, eyeY + ldy * 19.0, pos.z + ldz * 19.0, 1.8, 'FIREWORK')
      }
      ringDust(p, pos.x + dx0 * 2.0, eyeY, pos.z + dz0 * 2.0, 0.55, 10, PAL.teal, 1.5, 'END_ROD', 0.02, 0)
      starDust(p, pos.x + dx0 * 2.2, eyeY, pos.z + dz0 * 2.2, 0.35, 4, PAL.white, 1.2, 'END_ROD', 0.3)
      burstDust(p, pos.x + dx0 * 0.6, eyeY, pos.z + dz0 * 0.6, 10, 0.05, 0.4, PAL.teal, PAL.white, 1.6, 0.9, 'CRIT')
      fxParticle(p, 'SWEEP_ATTACK', pos.x, eyeY - 0.2, pos.z, 2, 0.18, 0.08, 0.18, 0.0)
      fxParticle(p, 'ENCHANTED_HIT', pos.x, eyeY, pos.z, 4, 0.2, 0.15, 0.2, 0.05)
      fxSound(p, 'ENTITY_ARROW_SHOOT', 1.45, 0.95)
      fxSound(p, 'ITEM_TRIDENT_THROW', 0.75, 1.25)
      fxSound(p, 'FIREWORK_ROCKET_TWINKLE', 0.55, 1.35)
      if (info && num(info.hits, 0) > 0) {
        fxSound(p, 'ENTITY_ARROW_HIT', 1.0, 0.95)
        fxFlash(p, pos, PAL.teal, PAL.white, 0.05, 130, 0.65, 'hit', VFX_RADIUS)
      }
      shakeNear(p, 0.45, 170, 0)
      return
    }
    castEmblem(p, pos.x, pos.y + 0.05, pos.z, 1.55, PAL.emerald, PAL.gold, 'diamond')
    for (r = 0; r < rays; r++) {
      off = (r - (rays - 1) / 2) * spread * Math.PI / 180
      yaw = yaw0 * Math.PI / 180 + off
      dx = -sinSafe(yaw) * cp; dy = -sp; dz = cosSafe(yaw) * cp
      // 화살대 — 11점(에메랄드) + 짝수 민트 + 3점마다 화살촉 금빛
      for (k = 1; k <= 11; k++) {
        s = 12.5 * k / 11
        dPoint(p, PAL.emerald, pos.x + dx * s, eyeY + dy * s, pos.z + dz * s, 1.7, 'CRIT')
        if (k % 2 === 0) dPoint(p, PAL.mint, pos.x + dx * s + 0.05, eyeY + dy * s + 0.05, pos.z + dz * s, 1.1, 'END_ROD')
      }
      // 화살촉 — 끝 세 갈래 쐐기
      tipx = pos.x + dx * 13.5; tipz = pos.z + dz * 13.5
      dPoint(p, PAL.gold, tipx, eyeY + dy * 13.5, tipz, 1.8, 'FIREWORK')
      dPoint(p, PAL.gold, tipx - dz * 0.22, eyeY + dy * 12.9, tipz + dx * 0.22, 1.3, 'FIREWORK')
      dPoint(p, PAL.gold, tipx + dz * 0.22, eyeY + dy * 12.9, tipz - dx * 0.22, 1.3, 'FIREWORK')
      // 깃털 — 발사구 앞 짧은 깃 두 갈래
      bx = pos.x + dx * 1.2; by = eyeY + dy * 1.2; bz = pos.z + dz * 1.2
      dPoint(p, PAL.mint, bx + 0.06, by + 0.16, bz - 0.05, 1.3, 'END_ROD')
      dPoint(p, PAL.emerald, bx - 0.06, by - 0.1, bz + 0.05, 1.1, 'END_ROD')
    }
    // 발사구 부채꼴 섬광 (짧은 호 두 겹)
    arcDust(p, pos.x, eyeY - 0.15, pos.z, 0.95, baseAng - fanSpan / 2, baseAng + fanSpan / 2, 10, PAL.emerald, 1.8, 'CRIT')
    arcDust(p, pos.x, eyeY - 0.15, pos.z, 0.62, baseAng - fanSpan / 2, baseAng + fanSpan / 2, 8, PAL.gold, 1.3, 'FIREWORK')
    fxParticle(p, 'SWEEP_ATTACK', pos.x, eyeY - 0.2, pos.z, 3, 0.28, 0.1, 0.28, 0.0)
    fxParticle(p, 'CLOUD', pos.x, eyeY - 0.4, pos.z, 4, 0.25, 0.1, 0.25, 0.02)
    fxParticle(p, 'ENCHANTED_HIT', pos.x, eyeY, pos.z, 3, 0.28, 0.2, 0.28, 0.05)
    fxSound(p, 'ENTITY_ARROW_SHOOT', 1.35, 0.95)
    fxSound(p, 'ENTITY_ARROW_SHOOT', 1.15, 1.15)
    fxSound(p, 'ENTITY_ARROW_SHOOT', 1.0, 1.35)
    fxSound(p, 'FIREWORK_ROCKET_TWINKLE', 0.55, 1.6)
    if (info && num(info.hits, 0) > 0) {
      fxSound(p, 'ENTITY_ARROW_HIT', 0.95, 1.1)
      fxFlash(p, pos, PAL.emerald, PAL.gold, 0.05, 130, 0.6, 'hit', VFX_RADIUS)
    }
    shakeNear(p, 0.4, 160, 0)
  }

  // 법사 · 화염구 — 3단 동심원 폭발: 백열 → 화염 → 잔불 3겹 고리 + 방사 불꽃 + 상승 불티 소용돌이
  //   2026-12-22 지팡이/마도서 분리 — 지팡이 · 대화염구(넓은 폭발+불장판) / 마도서 · 화염 탄환(빠른 단일 직선 화염탄)
  function fxFireball(p, phase, info) {
    var hits = info ? num(info.hits, 0) : 0
    var pp = posOf(p)
    var fStyle = (info && info.style) ? String(info.style) : ''
    if (fStyle === 'tome') {
      // 마도서 · 화염 탄환 — 좁고 빠른 단일 화염탄: 직선 궤적(방향 dir) + 작은 응축 착탄
      if (phase === 'hit') {
        var tx = info ? num(info.x, pp ? pp.x : 0) : (pp ? pp.x : 0)
        var ty = info ? num(info.y, pp ? pp.y + 1 : 65) : (pp ? pp.y + 1 : 65)
        var tz = info ? num(info.z, pp ? pp.z : 0) : (pp ? pp.z : 0)
        var td = (info && info.dir) ? info.dir : null
        var tdx = td ? num(td.x, 0) : 0, tdy = td ? num(td.y, 0) : 0, tdz = td ? num(td.z, 1) : 1
        var tdl = sqrtSafe(tdx * tdx + tdy * tdy + tdz * tdz)
        if (tdl < 0.01) { tdx = 0; tdy = 0; tdz = 1; tdl = 1 }
        tdx = tdx / tdl; tdy = tdy / tdl; tdz = tdz / tdl
        var tI, tF, tpx, tpy, tpz
        for (tI = 1; tI <= 6; tI++) {
          tF = tI / 6
          tpx = tx - tdx * tF * 2.4; tpy = ty - tdy * tF * 2.4; tpz = tz - tdz * tF * 2.4
          dPoint(p, (tI % 2 === 0) ? PAL.pyroOrange : PAL.whiteHot, tpx, tpy, tpz, 1.6 - tF * 0.6, 'FLAME')
          if (tI % 3 === 0) dPoint(p, PAL.ember, tpx, tpy, tpz, 1.4, 'SMOKE')
        }
        ringDust(p, tx, ty, tz, 0.62, 10, PAL.pyroOrange, 1.6, 'FLAME', 0.08, 0.2)
        ringDust(p, tx, ty, tz, 0.34, 8, PAL.whiteHot, 1.3, 'FLAME', 0.05, 0.5)
        burstDust(p, tx, ty, tz, 10, 0.05, 0.6, PAL.pyroOrange, PAL.whiteHot, 1.8, 1.0, 'FLAME')
        fxParticle(p, 'FLAME', tx, ty, tz, 8, 0.24, 0.24, 0.24, 0.05)
        fxParticle(p, 'SOUL_FIRE_FLAME', tx, ty, tz, 4, 0.18, 0.18, 0.18, 0.03)
        fxParticle(p, 'CRIT', tx, ty, tz, 5, 0.22, 0.22, 0.22, 0.12)
        fxParticle(p, 'FLASH', tx, ty, tz, 1, 0, 0, 0, 0)
        fxSoundAt(p, 'ENTITY_BLAZE_SHOOT', 1.25, 1.35, tx, ty, tz)
        fxSoundAt(p, 'ITEM_FIRECHARGE_USE', 0.85, 1.35, tx, ty, tz)
        fxSoundAt(p, 'ENTITY_PLAYER_ATTACK_CRIT', 0.8, 1.25, tx, ty, tz)
        fxFlash(p, { x: tx, y: ty, z: tz }, PAL.pyroOrange, PAL.pyroGold, 0.05, 130, 0.9, 'cast', VFX_RADIUS)
        shakeNear(p, 0.35, 140, 0)
        return
      }
      if (!pp) return
      var fdd = lookVec(p)
      burstDust(p, pp.x + fdd.x * 0.9, pp.y + 1.35, pp.z + fdd.z * 0.9, 8, 0.04, 0.35, PAL.pyroOrange, PAL.whiteHot, 1.4, 0.9, 'FLAME')
      fxParticle(p, 'FLAME', pp.x + fdd.x * 0.9, pp.y + 1.35, pp.z + fdd.z * 0.9, 4, 0.08, 0.08, 0.08, 0.03)
      fxSound(p, 'ENTITY_BLAZE_SHOOT', 0.95, 1.3)
      fxFlash(p, pp, PAL.pyroOrange, PAL.pyroGold, 0.035, 110, 0.5, 'cast', VFX_RADIUS)
      shakeNear(p, 0.25, 120, 0)
      return
    }
    if (phase === 'hit') {
      var x = info ? num(info.x, pp ? pp.x : 0) : (pp ? pp.x : 0)
      var y = info ? num(info.y, pp ? pp.y + 1 : 65) : (pp ? pp.y + 1 : 65)
      var z = info ? num(info.z, pp ? pp.z : 0) : (pp ? pp.z : 0)
      var r = info ? num(info.radius, 3.2) : 3.2
      if (!(r > 0.5)) r = 3.2
      var gy = y - Math.min(1.2, r * 0.25)
      // 지면 파이로 원소 문양
      castEmblem(p, x, gy, z, r * 0.78, PAL.pyroGold, PAL.pyroOrange, 'tri')
      // 3단 동심원 충격파 — 내곽 백열 / 중간 화염 / 외곽 잔불
      ringDust(p, x, y, z, r * 0.38, 12, PAL.whiteHot, 1.6, 'FLAME', 0.12, 0)
      ringDust(p, x, y + 0.02, z, r * 0.68, 15, PAL.pyroOrange, 2.2, 'FLAME', 0.18, 0.3)
      ringDust(p, x, y + 0.04, z, r * 0.98, 18, PAL.pyroRed, 2.4, 'SOUL_FIRE_FLAME', 0.22, 0.6)
      ringDust(p, x, gy + 0.08, z, r * 0.9, 14, PAL.ember, 1.8, 'SMOKE', 0.05, 0.1)
      // 불장판 감성 — 지면을 감싸는 잔불 고리 (지팡이 · 대화염구)
      ringDust(p, x, gy + 0.14, z, r * 0.74, 16, PAL.pyroGold, 1.5, 'FLAME', 0.09, 0.4)
      ringDust(p, x, gy + 0.18, z, r * 0.46, 12, PAL.pyroOrange, 1.7, 'SOUL_FIRE_FLAME', 0.12, 0.8)
      // 폭발 방사형 불꽃 광선
      rayBurst(p, x, y, z, 8, r * 0.25, r * 0.95, PAL.pyroOrange, 2.0, 'FLAME', 0.1)
      rayBurst(p, x, y, z, 6, r * 0.15, r * 0.65, PAL.whiteHot, 1.3, 'FLAME', 0.55)
      // 상승 불티 소용돌이
      spiralDust(p, x, y, z, r * 0.55, r * 0.18, 1.4, 16, r * 0.95, PAL.pyroGold, 1.8, 'FLAME', 0)
      spiralDust(p, x, y, z, r * 0.35, r * 0.08, 1.1, 10, r * 0.8, PAL.pyroOrange, 1.5, 'SOUL_FIRE_FLAME', Math.PI)
      // 핵심 백열 버스트
      burstDust(p, x, y, z, 12, 0.1, r * 0.6, PAL.pyroOrange, PAL.whiteHot, 2.2, 1.2, 'FLAME')
      fxParticle(p, 'EXPLOSION', x, y, z, 1, 0, 0, 0, 0)
      fxParticle(p, 'FLAME', x, y, z, 10, r * 0.4, r * 0.35, r * 0.4, 0.06)
      fxParticle(p, 'SOUL_FIRE_FLAME', x, y, z, 5, r * 0.3, r * 0.3, r * 0.3, 0.04)
      fxParticle(p, 'LAVA', x, y, z, 4, r * 0.3, r * 0.25, r * 0.3, 0.0)
      fxParticle(p, 'LARGE_SMOKE', x, y, z, 6, r * 0.35, r * 0.3, r * 0.35, 0.03)
      fxParticle(p, 'SMOKE', x, y + 0.3, z, 5, r * 0.45, r * 0.3, r * 0.45, 0.04)
      fxParticle(p, 'CRIT', x, y, z, 5, r * 0.35, r * 0.3, r * 0.35, 0.12)
      fxParticle(p, 'FIREWORK', x, y + 0.4, z, 5, r * 0.4, r * 0.45, r * 0.4, 0.06)
      fxSoundAt(p, 'ENTITY_GENERIC_EXPLODE', 1.85, 1.05, x, y, z)
      fxSoundAt(p, 'ENTITY_GENERIC_EXPLODE', 0.95, 0.75, x, y, z)
      fxSoundAt(p, 'ENTITY_BLAZE_SHOOT', 1.15, 0.9, x, y, z)
      fxSoundAt(p, 'BLOCK_FIRE_EXTINGUISH', 1.0, 0.8, x, y, z)
      fxSoundAt(p, 'FIREWORK_ROCKET_TWINKLE', 0.7, 1.1, x, y, z)
      fxFlash(p, { x: x, y: gy, z: z }, PAL.pyroOrange, PAL.pyroRed, 0.14, 220, 2.4, 'ult', VFX_RADIUS)
      shakeNear(p, 0.95, 260, 24)
      return
    }
    // 발사 순간 — 손앞 파이로 코어 + 발밑 마법진
    if (!pp) return
    var d = lookVec(p)
    castEmblem(p, pp.x, pp.y + 0.05, pp.z, 1.6, PAL.pyroGold, PAL.pyroOrange, 'tri')
    burstDust(p, pp.x + d.x * 0.8, pp.y + 1.4, pp.z + d.z * 0.8, 14, 0.05, 0.5, PAL.pyroOrange, PAL.whiteHot, 1.8, 1.0, 'FLAME')
    fxParticle(p, 'FLAME', pp.x + d.x * 0.8, pp.y + 1.4, pp.z + d.z * 0.8, 8, 0.12, 0.12, 0.12, 0.03)
    fxParticle(p, 'SOUL_FIRE_FLAME', pp.x + d.x * 1.0, pp.y + 1.4, pp.z + d.z * 1.0, 4, 0.08, 0.08, 0.08, 0.02)
    fxParticle(p, 'SMOKE', pp.x + d.x * 0.8, pp.y + 1.4, pp.z + d.z * 0.8, 4, 0.12, 0.12, 0.12, 0.02)
    fxSound(p, 'ENTITY_BLAZE_SHOOT', 1.15, 0.95)
    fxSound(p, 'ITEM_FIRECHARGE_USE', 0.95, 1.1)
    fxFlash(p, pp, PAL.pyroOrange, PAL.pyroGold, 0.05, 140, 0.7, 'cast', VFX_RADIUS)
    shakeNear(p, 0.45, 160, 0)
  }

  // 법사 · 번개 — 지그재그 단일 낙뢰: 본줄기 하나 + 짧은 곁가지 하나 + 지면 전격 별
  //   2026-12-22 지팡이/마도서 분리 — 지팡이 · 낙뢰 폭풍(범위 다중 낙뢰) / 마도서 · 연쇄 섬전(단일 집중 초고압 일격)
  function fxLightning(p, phase, info) {
    var x = info ? num(info.x, p ? num(p.x, 0) : 0) : 0
    var y = info ? num(info.y, 65) : 65
    var z = info ? num(info.z, p ? num(p.z, 0) : 0) : 0
    var lStyle = (info && info.style) ? String(info.style) : ''
    if (lStyle === 'staff') {
      // 지팡이 · 낙뢰 폭풍 — 넓은 지면 전격 파동 + 대상마다 내리꽂히는 다중 낙뢰
      var lR = info ? num(info.radius, 4.0) : 4.0
      if (!(lR > 1)) lR = 4.0
      var lT = (info && info.targets && info.targets.length) ? info.targets : []
      var lGy = y + 0.08
      castEmblem(p, x, lGy, z, lR * 0.76, PAL.electroViolet, PAL.electroCyan, 'hex')
      ringDust(p, x, lGy + 0.04, z, lR * 0.95, 18, PAL.electroCyan, 2.0, 'ELECTRIC_SPARK', 0.05, 0)
      ringDust(p, x, lGy + 0.08, z, lR * 0.58, 13, PAL.electroViolet, 1.8, 'END_ROD', 0.04, 0.35)
      rayBurst(p, x, lGy + 0.18, z, 10, 0.3, lR * 0.9, PAL.electroViolet, 1.8, 'ELECTRIC_SPARK', 0.2)
      var li, lt, ltx, lty, ltz, lh
      for (li = 0; li < lT.length && li < 8; li++) {
        lt = lT[li]
        ltx = num(lt.x, x); lty = num(lt.y, y + 0.5); ltz = num(lt.z, z)
        lh = 8.6 - li * 0.35
        boltDust(p, ltx, ltz, lty, lh, 0.72, 7, PAL.electroViolet, PAL.electroWhite, 2.0, 1.0, 'ELECTRIC_SPARK')
        ringDust(p, ltx, lty, ltz, 1.15, 8, PAL.electroCyan, 1.7, 'ELECTRIC_SPARK', 0.04, li * 0.35)
        dPoint(p, PAL.electroWhite, ltx, lty + 0.2, ltz, 2.3, 'END_ROD')
      }
      boltDust(p, x, z, lGy, 9.0, 0.95, 10, PAL.electroViolet, PAL.electroWhite, 2.2, 1.1, 'ELECTRIC_SPARK')
      burstDust(p, x, y + 0.6, z, 14, 0.15, lR * 0.55, PAL.electroViolet, PAL.electroWhite, 2.1, 1.1, 'ELECTRIC_SPARK')
      fxParticle(p, 'FLASH', x, y + 1.0, z, 1, 0, 0, 0, 0)
      fxParticle(p, 'END_ROD', x, y + 0.8, z, 8, lR * 0.3, 1.6, lR * 0.3, 0.06)
      fxParticle(p, 'ELECTRIC_SPARK', x, y + 0.8, z, 20, lR * 0.4, 1.1, lR * 0.4, 0.25)
      fxParticle(p, 'CRIT', x, y + 0.5, z, 8, lR * 0.35, 0.8, lR * 0.35, 0.25)
      fxParticle(p, 'CLOUD', x, y + 0.2, z, 8, lR * 0.5, 0.12, lR * 0.5, 0.04)
      fxSoundAt(p, 'ENTITY_LIGHTNING_BOLT_THUNDER', 2.0, 1.0, x, y + 1, z)
      fxSoundAt(p, 'ENTITY_LIGHTNING_BOLT_IMPACT', 1.5, 1.1, x, y, z)
      fxSoundAt(p, 'ENTITY_LIGHTNING_BOLT_IMPACT', 0.95, 0.8, x, y, z)
      fxSoundAt(p, 'BLOCK_AMETHYST_BLOCK_CHIME', 0.85, 1.5, x, y, z)
      fxFlash(p, { x: x, y: y, z: z }, PAL.electroCyan, PAL.electroViolet, 0.13, 180, 2.2, 'ult', VFX_RADIUS)
      shakeNear(p, 1.15, 300, 24)
      return
    }
    if (lStyle === 'tome') {
      // 마도서 · 연쇄 섬전 — 단일 집중 초고압 번개 일격: 굵고 촘촘한 3겹 낙뢰 + 응축 전격 코어
      var tGy = y - 1.0
      castEmblem(p, x, tGy + 0.05, z, 1.25, PAL.electroCyan, PAL.electroWhite, 'hex')
      ringDust(p, x, tGy + 0.08, z, 1.35, 12, PAL.electroCyan, 2.0, 'ELECTRIC_SPARK', 0.05, 0)
      ringDust(p, x, tGy + 0.12, z, 0.85, 10, PAL.electroWhite, 1.8, 'END_ROD', 0.04, 0.4)
      boltDust(p, x, z, tGy, 12.5, 0.48, 16, PAL.electroViolet, PAL.electroWhite, 2.7, 1.4, 'ELECTRIC_SPARK')
      boltDust(p, x, z, tGy, 9.6, 0.34, 12, PAL.electroCyan, PAL.electroWhite, 1.9, 1.2, 'END_ROD')
      boltDust(p, x + 0.9, z - 0.5, tGy, 4.4, 0.6, 5, PAL.electroCyan, PAL.electroWhite, 1.6, 1.0, 'ELECTRIC_SPARK')
      burstDust(p, x, y, z, 18, 0.12, 1.1, PAL.electroCyan, PAL.electroWhite, 2.3, 1.2, 'ELECTRIC_SPARK')
      fxParticle(p, 'FLASH', x, y + 1.0, z, 1, 0, 0, 0, 0)
      fxParticle(p, 'LIGHT', x, y + 1.0, z, 1, 0, 0, 0, 0)
      fxParticle(p, 'END_ROD', x, y + 0.8, z, 8, 0.25, 2.0, 0.25, 0.06)
      fxParticle(p, 'ELECTRIC_SPARK', x, y, z, 16, 0.35, 1.3, 0.35, 0.3)
      fxParticle(p, 'CRIT', x, y + 0.4, z, 7, 0.4, 0.9, 0.4, 0.25)
      fxSoundAt(p, 'ENTITY_LIGHTNING_BOLT_THUNDER', 2.0, 1.35, x, y, z)
      fxSoundAt(p, 'ENTITY_LIGHTNING_BOLT_IMPACT', 1.7, 1.4, x, y, z)
      fxSoundAt(p, 'BLOCK_AMETHYST_BLOCK_CHIME', 0.9, 1.8, x, y, z)
      fxSoundAt(p, 'BLOCK_NOTE_BLOCK_CHIME', 0.7, 1.9, x, y, z)
      fxFlash(p, { x: x, y: tGy, z: z }, PAL.electroCyan, PAL.electroWhite, 0.11, 160, 1.9, 'ult', VFX_RADIUS)
      shakeNear(p, 1.0, 280, 24)
      return
    }
    var gy = y - 1.0
    castEmblem(p, x, gy + 0.05, z, 1.7, PAL.electroViolet, PAL.electroCyan, 'hex')
    // 지면 전격 고리 + 4방향 바늘
    ringDust(p, x, gy + 0.08, z, 2.6, 16, PAL.electroCyan, 1.9, 'ELECTRIC_SPARK', 0.05, 0)
    ringDust(p, x, gy + 0.12, z, 1.85, 12, PAL.electroViolet, 1.7, 'END_ROD', 0.04, 0.3)
    rayBurst(p, x, gy + 0.18, z, 8, 0.3, 1.9, PAL.electroViolet, 1.8, 'ELECTRIC_SPARK', 0.2)
    // 하늘 → 지면 지그재그 본줄기(외곽 보라 + 백열 코어) + 짧은 곁가지 하나
    boltDust(p, x, z, gy, 9.5, 1.30, 12, PAL.electroViolet, PAL.electroWhite, 2.3, 1.1, 'ELECTRIC_SPARK')
    boltDust(p, x + 1.5, z - 0.8, gy, 4.8, 0.85, 6, PAL.electroCyan, PAL.electroWhite, 1.8, 1.0, 'END_ROD')
    burstDust(p, x, y, z, 16, 0.15, 1.4, PAL.electroViolet, PAL.electroWhite, 2.0, 1.1, 'ELECTRIC_SPARK')
    fxParticle(p, 'FLASH', x, y + 1.0, z, 1, 0, 0, 0, 0)
    fxParticle(p, 'END_ROD', x, y + 0.8, z, 6, 0.35, 1.6, 0.35, 0.06)
    fxParticle(p, 'ELECTRIC_SPARK', x, y, z, 12, 0.55, 1.2, 0.55, 0.25)
    fxParticle(p, 'CRIT', x, y + 0.4, z, 6, 0.5, 0.8, 0.5, 0.25)
    fxParticle(p, 'CLOUD', x, gy + 0.2, z, 6, 0.6, 0.1, 0.6, 0.04)
    fxParticle(p, 'SMOKE', x, y, z, 6, 0.4, 0.3, 0.4, 0.04)
    fxSoundAt(p, 'ENTITY_LIGHTNING_BOLT_THUNDER', 1.95, 1.1, x, y, z)
    fxSoundAt(p, 'ENTITY_LIGHTNING_BOLT_IMPACT', 1.55, 1.15, x, y, z)
    fxSoundAt(p, 'ENTITY_LIGHTNING_BOLT_IMPACT', 0.95, 0.8, x, y, z)
    fxSoundAt(p, 'BLOCK_AMETHYST_BLOCK_CHIME', 0.85, 1.6, x, y, z)
    fxSoundAt(p, 'FIREWORK_ROCKET_TWINKLE', 0.7, 1.5, x, y, z)
    fxFlash(p, { x: x, y: gy, z: z }, PAL.electroCyan, PAL.electroViolet, 0.13, 170, 2.2, 'ult', VFX_RADIUS)
    shakeNear(p, 1.25, 320, 24)
  }

  // 도사 부채 · 선풍진 — 전방 에메랄드 돌풍 부채꼴 (3겹 바람 호 + 가장자리 잔상 + 회오리 나선)
  function fxGaleStrike(p, phase, info) {
    var pp = posOf(p)
    if (!pp) return
    var h = hLook(p)
    var range = info ? num(info.range, 6) : 6
    if (!(range > 1)) range = 6
    var coneDeg = info ? num(info.coneDeg, 80) : 80
    var half = coneDeg * Math.PI / 360
    var hits = info ? num(info.hits, 0) : 0
    var cx = pp.x, cy = pp.y, cz = pp.z
    var i, r, span, a, px, pz
    castEmblem(p, cx, cy + 0.05, cz, 1.4, PAL.emerald, PAL.paleGold, 'tri')
    // 3겹 부채꼴 돌풍 호 — 안쪽(에메랄드) → 중간(민트) → 바깥(에메랄드) + 백열 코어 호
    for (i = 0; i < 3; i++) {
      r = range * (0.34 + i * 0.26)
      span = half * (0.7 + i * 0.16)
      frontArc(p, cx, cy + 0.75 + i * 0.18, cz, h, r, span, 11 + i * 3, (i === 1) ? PAL.mint : PAL.emerald, 2.0, 'SWEEP_ATTACK', 0.05)
      frontArc(p, cx, cy + 0.95 + i * 0.16, cz, h, r * 0.94, span * 0.8, 7, PAL.whiteHot, 1.0, 'END_ROD', 0.02)
    }
    // 바람 잔상 — 부채꼴 가장자리를 따라 뻗는 2줄기
    for (i = -1; i <= 1; i += 2) {
      a = Math.atan2(h.z, h.x) + i * half * 0.86
      px = cx + cosSafe(a) * range * 0.9; pz = cz + sinSafe(a) * range * 0.9
      lineDust(p, cx + cosSafe(a) * 0.6, cy + 0.7, cz + sinSafe(a) * 0.6, px, cy + 0.9, pz, 7, PAL.mint, 1.3, 'CLOUD')
    }
    // 회오리 나선 2겹 — 바닥에서 돌며 퍼지는 돌풍
    spiralDust(p, cx, cy + 0.2, cz, range * 0.5, range * 0.18, 1.2, 14, 2.0, PAL.leaf, 1.6, 'CLOUD', 0)
    spiralDust(p, cx, cy + 0.3, cz, range * 0.36, 0.2, 1.0, 10, 2.2, PAL.emerald, 1.4, 'SWEEP_ATTACK', 2.2)
    burstDust(p, cx + h.x * 1.4, cy + 1.0, cz + h.z * 1.4, 8, 0.1, 0.8, PAL.emerald, PAL.mint, 1.7, 1.0, 'SWEEP_ATTACK')
    fxParticle(p, 'SWEEP_ATTACK', cx + h.x * 2.0, cy + 1.0, cz + h.z * 2.0, 6, 0.8, 0.3, 0.8, 0.02)
    fxParticle(p, 'CLOUD', cx + h.x * 1.6, cy + 0.4, cz + h.z * 1.6, 10, 1.0, 0.2, 1.0, 0.05)
    fxParticle(p, 'SPORE_BLOSSOM_AIR', cx + h.x * 1.2, cy + 0.8, cz + h.z * 1.2, 6, 0.8, 0.4, 0.8, 0.02)
    if (hits > 0) fxParticle(p, 'CRIT', cx + h.x * 1.8, cy + 1.1, cz + h.z * 1.8, 4, 0.5, 0.4, 0.5, 0.12)
    fxSound(p, 'ENTITY_PLAYER_ATTACK_SWEEP', 1.35, 1.15)
    fxSound(p, 'ITEM_TRIDENT_RIPTIDE_1', 0.95, 1.35)
    fxSound(p, 'BLOCK_AMETHYST_BLOCK_CHIME', 0.7, 1.5)
    fxFlash(p, pp, PAL.emerald, PAL.mint, 0.05, 130, 0.8, 'soft', VFX_RADIUS)
    shakeNear(p, 0.35, 140, 0)
  }

  // 도사 부채 · 바람 장막 — 주변으로 퍼지는 3겹 바람 고리 + 상승 기류 나선 + 밀려나는 잔상
  function fxWindVeil(p, phase, info) {
    var pp = posOf(p)
    if (!pp) return
    var r = info ? num(info.radius, 6.5) : 6.5
    if (!(r > 1)) r = 6.5
    var affected = info ? num(info.affected, 0) : 0
    var cx = pp.x, cy = pp.y, cz = pp.z
    // 바닥에서 확산되는 3겹 바람 고리 (에메랄드 → 민트 → 금빛)
    ringDust(p, cx, cy + 0.08, cz, r * 0.4, 12, PAL.emerald, 1.8, 'SWEEP_ATTACK', 0.04, 0)
    ringDust(p, cx, cy + 0.12, cz, r * 0.72, 16, PAL.mint, 1.9, 'SWEEP_ATTACK', 0.06, 0.3)
    ringDust(p, cx, cy + 0.16, cz, r * 0.97, 20, PAL.paleGold, 1.9, 'END_ROD', 0.08, 0.6)
    // 본인 주위를 감는 상승 바람 나선 2겹 (이속 상승)
    spiralDust(p, cx, cy + 0.15, cz, 1.2, 0.4, 1.4, 14, 2.2, PAL.mint, 1.7, 'SWEEP_ATTACK', 0)
    spiralDust(p, cx, cy + 0.2, cz, 0.9, 0.3, 1.3, 12, 2.4, PAL.emerald, 1.5, 'CLOUD', 2.4)
    // 가벼운 기류 기둥 — 위로 솟는 바람
    lineDust(p, cx, cy + 0.3, cz, cx, cy + 2.4, cz, 8, PAL.emerald, 1.5, 'CLOUD')
    lineDust(p, cx + 0.55, cy + 0.4, cz + 0.2, cx + 0.55, cy + 2.0, cz + 0.2, 5, PAL.mint, 1.2, 'END_ROD')
    lineDust(p, cx - 0.55, cy + 0.4, cz - 0.2, cx - 0.55, cy + 2.0, cz - 0.2, 5, PAL.mint, 1.2, 'END_ROD')
    burstDust(p, cx, cy + 1.1, cz, 10, 0.15, 1.0, PAL.emerald, PAL.mint, 1.9, 1.1, 'SWEEP_ATTACK')
    fxParticle(p, 'CLOUD', cx, cy + 0.5, cz, 12, r * 0.55, 0.2, r * 0.55, 0.05)
    fxParticle(p, 'SWEEP_ATTACK', cx, cy + 1.0, cz, 8, r * 0.6, 0.25, r * 0.6, 0.04)
    fxParticle(p, 'SPORE_BLOSSOM_AIR', cx, cy + 0.9, cz, 8, r * 0.45, 0.4, r * 0.45, 0.02)
    fxParticle(p, 'END_ROD', cx, cy + 0.3, cz, 5, r * 0.4, 0.05, r * 0.4, 0.0)
    if (affected > 0) fxParticle(p, 'CRIT', cx, cy + 1.0, cz, 4, r * 0.5, 0.3, r * 0.5, 0.1)
    fxSound(p, 'ENTITY_PLAYER_ATTACK_SWEEP', 1.2, 1.05)
    fxSound(p, 'BLOCK_BREWING_STAND_BREW', 0.95, 1.35)
    fxSound(p, 'BLOCK_AMETHYST_BLOCK_CHIME', 0.9, 1.3)
    fxSound(p, 'ITEM_TRIDENT_RIPTIDE_2', 0.6, 1.4)
    fxFlash(p, pp, PAL.emerald, PAL.mint, 0.06, 160, 1.0, 'soft', VFX_RADIUS)
    shakeNear(p, 0.3, 140, 0)
  }

  // 도사 · 회복진 — 회전 이중 마법진(육각 별 + 원) + 떠오르는 꽃잎·빛 알갱이 + 치유 펄스
  function fxHealField(p, phase, info) {
    if (info && String(info.style) === 'fan') { fxGaleStrike(p, phase, info); return }
    var pos = posOf(p)
    if (!pos) return
    var r = info ? num(info.radius, 5) : 5
    if (!(r > 0.5)) r = 5
    // 회전 이중 마법진 — 연두·금빛 육각 별 + 원형
    ringDust(p, pos.x, pos.y + 0.08, pos.z, r * 0.86, 16, PAL.leaf, 1.9, 'VILLAGER_HAPPY', 0.03, 0)
    ringDust(p, pos.x, pos.y + 0.1, pos.z, r * 0.8, 10, PAL.paleGold, 1.4, 'END_ROD', 0.02, 0.35)
    ringDust(p, pos.x, pos.y + 0.12, pos.z, r * 0.56, 14, PAL.jade, 1.5, 'ENCHANT', 0.02, 0.2)
    starDust(p, pos.x, pos.y + 0.14, pos.z, r * 0.64, 6, PAL.paleGold, 1.4, 'END_ROD', 0.15)
    ringDust(p, pos.x, pos.y + 0.16, pos.z, r * 0.3, 8, PAL.leaf, 1.3, 'VILLAGER_HAPPY', 0.01, 0.6)
    // 바닥에서 천천히 떠오르는 꽃잎·빛 알갱이
    spiralDust(p, pos.x, pos.y + 0.15, pos.z, r * 0.72, r * 0.25, 1.15, 18, 2.3, PAL.leaf, 1.7, 'SPORE_BLOSSOM_AIR', 0)
    spiralDust(p, pos.x, pos.y + 0.2, pos.z, r * 0.5, r * 0.15, 0.9, 12, 2.6, PAL.petal, 1.5, 'CHERRY_LEAVES', 2.1)
    spiralDust(p, pos.x, pos.y + 0.25, pos.z, r * 0.35, r * 0.08, 0.7, 10, 2.8, PAL.paleGold, 1.4, 'END_ROD', 4.2)
    // 치유 펄스 — 중앙 빛기둥 + 코어 버스트
    lineDust(p, pos.x, pos.y + 0.2, pos.z, pos.x, pos.y + 2.3, pos.z, 9, PAL.paleGold, 1.6, 'END_ROD')
    ringDust(p, pos.x, pos.y + 1.0, pos.z, r * 0.32, 10, PAL.gold, 1.5, 'HEART', 0.04, 0.9)
    burstDust(p, pos.x, pos.y + 1.1, pos.z, 8, 0.1, 0.65, PAL.leaf, PAL.paleGold, 1.7, 1.0, 'VILLAGER_HAPPY')
    fxParticle(p, 'HEART', pos.x, pos.y + 1.3, pos.z, 8, r * 0.35, 0.45, r * 0.35, 0.02)
    fxParticle(p, 'VILLAGER_HAPPY', pos.x, pos.y + 0.8, pos.z, 10, r * 0.45, 0.3, r * 0.45, 0.02)
    fxParticle(p, 'ENCHANT', pos.x, pos.y + 1.0, pos.z, 8, r * 0.35, 0.5, r * 0.35, 0.12)
    fxParticle(p, 'CHERRY_LEAVES', pos.x, pos.y + 1.5, pos.z, 6, r * 0.4, 0.3, r * 0.4, 0.02)
    fxParticle(p, 'SPORE_BLOSSOM_AIR', pos.x, pos.y + 0.8, pos.z, 6, r * 0.4, 0.25, r * 0.4, 0.01)
    fxParticle(p, 'END_ROD', pos.x, pos.y + 0.25, pos.z, 6, r * 0.3, 0.02, r * 0.3, 0.0)
    fxSound(p, 'BLOCK_BREWING_STAND_BREW', 1.35, 1.1)
    fxSound(p, 'BLOCK_AMETHYST_BLOCK_CHIME', 1.15, 1.3)
    fxSound(p, 'BLOCK_AMETHYST_BLOCK_CHIME', 0.85, 1.6)
    fxSound(p, 'BLOCK_NOTE_BLOCK_CHIME', 0.75, 1.4)
    fxSound(p, 'ENTITY_EXPERIENCE_ORB_PICKUP', 0.7, 1.3)
    // 회복진은 카메라를 흔들지 않는다 (기존 규칙 유지)
  }

  // 도사 · 결계 — 옥색 육각 실드 구체: 4단 수평 고리 + 6개 세로 능선(육각 입체) + 공명 파동 링
  function fxBarrier(p, phase, info) {
    if (info && String(info.style) === 'fan') { fxWindVeil(p, phase, info); return }
    var pos = posOf(p)
    if (!pos) return
    var r = info ? num(info.radius, 8) : 8
    if (!(r > 1)) r = 8
    var heights = [0.35, 0.95, 1.55, 2.15]
    var radii = [1.25, 2.15, 2.15, 1.25]
    var i, k, a, px, pz, hh, rr
    // 반투명 옥색-금빛 회전 육각 실드 구체 (수평 4링)
    for (i = 0; i < 4; i++) {
      ringDust(p, pos.x, pos.y + heights[i], pos.z, radii[i], 12, (i % 2 === 0) ? PAL.jade : PAL.paleGold, 1.8, 'ENCHANT', 0.03, i * 0.26)
    }
    // 내곽 발광 구체 링
    ringDust(p, pos.x, pos.y + 1.15, pos.z, 1.55, 12, PAL.cyan, 1.3, 'END_ROD', 0.04, 0.5)
    // 육각 실드 세로 능선 6개 — 구체를 감싸는 기둥선
    for (k = 0; k < 6; k++) {
      a = k * Math.PI / 3 + 0.26
      px = pos.x + cosSafe(a) * 1.9
      pz = pos.z + sinSafe(a) * 1.9
      dPoint(p, PAL.jade, px, pos.y + 0.5, pz, 1.6, 'ENCHANT')
      dPoint(p, PAL.cyan, px, pos.y + 1.05, pz, 1.5, 'END_ROD')
      dPoint(p, PAL.jade, px, pos.y + 1.6, pz, 1.6, 'ENCHANT')
      dPoint(p, PAL.paleGold, pos.x + cosSafe(a) * 1.3, pos.y + 2.22, pos.z + sinSafe(a) * 1.3, 1.2, 'END_ROD')
    }
    // 지면 결계 문양 + 육각 별
    ringDust(p, pos.x, pos.y + 0.08, pos.z, 2.55, 16, PAL.jade, 1.9, 'ENCHANT', 0.03, 0)
    ringDust(p, pos.x, pos.y + 0.1, pos.z, 1.75, 8, PAL.paleGold, 1.4, 'END_ROD', 0.02, 0.4)
    starDust(p, pos.x, pos.y + 0.12, pos.z, 1.9, 6, PAL.jade, 1.4, 'ENCHANT', 0.15)
    // 공명 파동 링 (파티 범위)
    ringDust(p, pos.x, pos.y + 0.4, pos.z, r * 0.82, 18, PAL.jade, 1.8, 'END_ROD', 0.1, 0)
    ringDust(p, pos.x, pos.y + 0.45, pos.z, r * 0.6, 12, PAL.paleGold, 1.3, 'ENCHANT', 0.06, 0.3)
    // 부유 수정 스파크
    spiralDust(p, pos.x, pos.y + 0.5, pos.z, 1.9, 1.1, 1.4, 12, 2.2, PAL.cyan, 1.5, 'GLOW', 0)
    burstDust(p, pos.x, pos.y + 1.2, pos.z, 10, 0.2, 1.1, PAL.jade, PAL.cyan, 1.8, 1.0, 'ENCHANT')
    fxParticle(p, 'ENCHANT', pos.x, pos.y + 1.2, pos.z, 8, 0.55, 1.0, 0.55, 0.3)
    fxParticle(p, 'TOTEM_OF_UNDYING', pos.x, pos.y + 1.2, pos.z, 3, 0.3, 0.45, 0.3, 0.04)
    fxParticle(p, 'END_ROD', pos.x, pos.y + 1.0, pos.z, 4, 0.4, 0.6, 0.4, 0.02)
    fxParticle(p, 'GLOW', pos.x, pos.y + 1.3, pos.z, 3, 0.35, 0.5, 0.35, 0.0)
    fxSound(p, 'BLOCK_BEACON_ACTIVATE', 1.4, 1.4)
    fxSound(p, 'BLOCK_ENCHANTMENT_TABLE_USE', 1.1, 1.15)
    fxSound(p, 'BLOCK_AMETHYST_BLOCK_CHIME', 1.0, 1.2)
    fxSound(p, 'ITEM_TRIDENT_RIPTIDE_2', 0.65, 1.3)
    fxFlash(p, pos, PAL.jade, PAL.paleGold, 0.08, 200, 1.2, 'soft', VFX_RADIUS)
    // 결계는 카메라를 흔들지 않는다 (기존 규칙 유지)
  }

  // ── 일반 타격 · 치명타 · 처치 피니셔 ─────────────────────────────
  //   ※ 2026-12-26 HIT_FX_ENABLED=false 로 일반 타격(fxHitSpark)·치명타(fxCrit)는 combat() 에서 호출되지 않는다.
  //     (함수 본문은 되돌리기 쉽도록 보존 — 다시 쓰려면 HIT_FX_ENABLED = true. 처치 피니셔 fxKill 은 유지.)
  var HIT_CD = {}
  var CRIT_CD = {}
  var KILL_DONE = {}
  var LAST_SKILL = {}

  // 근접 적중 — 직업 시그니처 색의 짧은 사선 참격 스파크
  function fxHitSpark(player, x, y, z) {
    var job = jobIdOf(player) || 'warrior'
    var pal = JOB_PAL[job] || JOB_PAL.warrior
    var pp = posOf(player)
    var rx = 0.82, rz = 0.57
    if (pp) {
      var dx = x - pp.x, dz = z - pp.z
      var dl = sqrtSafe(dx * dx + dz * dz)
      if (dl > 0.01) { rx = -dz / dl; rz = dx / dl }
    }
    var len = 0.62, up = 0.46
    // 가로사선 참격 — 외곽 직업색 + 내곽 백색 코어
    lineDust(player, x - rx * len, y - up, z - rz * len, x + rx * len, y + up, z + rz * len, 7, pal.outer, 1.9, 'CRIT')
    lineDust(player, x - rx * len * 0.8, y - up * 0.8, z - rz * len * 0.8, x + rx * len * 0.8, y + up * 0.8, z + rz * len * 0.8, 5, pal.inner, 1.0, 'END_ROD')
    // 교차 사선 짧은 스파크
    lineDust(player, x - rx * len * 0.55, y + up * 0.55, z - rz * len * 0.55, x + rx * len * 0.55, y - up * 0.55, z + rz * len * 0.55, 4, pal.main, 1.5, 'CRIT')
    burstDust(player, x, y, z, 6, 0.05, 0.45, pal.main, pal.inner, 1.5, 0.9, 'CRIT')
    fxParticle(player, 'CRIT', x, y, z, 3, 0.22, 0.22, 0.22, 0.1)
    fxParticle(player, 'ENCHANTED_HIT', x, y, z, 2, 0.18, 0.18, 0.18, 0.06)
  }

  // 치명타 — 황금-진홍 십자 섬광 + crit 버스트 + 짧은 화면 가장자리 비네트(알파 ≤ 0.12)
  function fxCrit(player, x, y, z) {
    // 십자 섬광 — 세로 + 가로, 외곽 황금 / 내곽 진홍
    lineDust(player, x, y - 1.0, z, x, y + 1.0, z, 9, PAL.gold, 2.2, 'CRIT')
    lineDust(player, x, y - 0.7, z, x, y + 0.7, z, 7, PAL.crimson, 1.25, 'CRIT')
    lineDust(player, x - 1.05, y, z, x + 1.05, y, z, 9, PAL.gold, 2.2, 'CRIT')
    lineDust(player, x - 0.72, y, z, x + 0.72, y, z, 7, PAL.crimson, 1.25, 'CRIT')
    ringDust(player, x, y, z, 0.95, 12, PAL.gold, 1.8, 'CRIT', 0.04, 0)
    ringDust(player, x, y, z, 0.55, 8, PAL.crimson, 1.3, 'CRIT', 0.02, 0.4)
    burstDust(player, x, y, z, 18, 0.08, 1.0, PAL.gold, PAL.whiteHot, 2.0, 1.1, 'CRIT')
    rayBurst(player, x, y, z, 7, 0.25, 1.35, PAL.gold, 1.5, 'CRIT', 0.22)
    fxParticle(player, 'CRIT', x, y, z, 8, 0.42, 0.42, 0.42, 0.2)
    fxParticle(player, 'ENCHANTED_HIT', x, y, z, 6, 0.35, 0.35, 0.35, 0.15)
    fxParticle(player, 'FIREWORK', x, y, z, 5, 0.4, 0.45, 0.4, 0.06)
    fxParticle(player, 'END_ROD', x, y, z, 4, 0.25, 0.3, 0.25, 0.02)
    fxSoundAt(player, 'ENTITY_PLAYER_ATTACK_CRIT', 1.25, 1.05, x, y, z)
    fxSoundAt(player, 'BLOCK_AMETHYST_BLOCK_CHIME', 0.8, 1.65, x, y, z)
    fxFlash(player, { x: x, y: y - 1.0, z: z }, PAL.gold, PAL.crimson, 0.12, 140, 1.2, 'crit', VFX_RADIUS)
  }

  // RpgDamageNum_Server_v1.js 가 일반/치명타 피해를 분류한 뒤 부른다 (스킬 피해는 부르지 않음)
  // 2026-12-26 형락님 "파티클 나오는거 지워" — HIT_FX_ENABLED=false 면 일반/치명타 타격 연출을 전혀 내지 않는다.
  //   (영상의 주황/보라 네모 픽셀 = DustParticleOptions, 흰 십자/별 = CRIT·ENCHANTED_HIT·FIREWORK·END_ROD)
  function combat(player, info) {
    if (!HIT_FX_ENABLED) return
    if (!player || !info) return
    if (entityDimId(player) !== DIM) return
    var uid = uuidStr(player)
    if (!uid) return
    var x = num(info.x, NaN), y = num(info.y, NaN), z = num(info.z, NaN)
    if (!isFinite(x) || !isFinite(y) || !isFinite(z)) return
    var now = Date.now()
    var isCrit = !!info.crit
    var melee = info.melee !== false
    if (!melee && !isCrit) return
    SEED = nextSeed()
    RNG = SEED
    if (isCrit) {
      var lc = CRIT_CD[uid]
      if (lc && now - lc < 260) return
      CRIT_CD[uid] = now
      beginFx(MAX_PARTICLES_COMBAT)
      fxCrit(player, x, y, z)
      return
    }
    var lsk = LAST_SKILL[uid]
    if (lsk && now - lsk < 220) return
    var lh = HIT_CD[uid]
    if (lh && now - lh < 110) return
    HIT_CD[uid] = now
    beginFx(MAX_PARTICLES_COMBAT)
    fxHitSpark(player, x, y, z)
  }

  // 처치 피니셔 — 부드러운 별빛·영혼 상승 소용돌이 + 작은 지면 소멸 링
  function fxKill(killer, target) {
    if (!killer || !target) return
    if (entityDimId(killer) !== DIM) return
    var pos = posOf(target)
    if (!pos) return
    var now = Date.now()
    var tid = entityIdNum(target)
    if (tid >= 0) {
      var done = KILL_DONE[tid]
      if (done && now - done < 1200) return
      KILL_DONE[tid] = now
      var nKeys = 0, kk
      for (kk in KILL_DONE) { if (KILL_DONE.hasOwnProperty(kk)) nKeys++ }
      if (nKeys > 300) {
        for (kk in KILL_DONE) {
          if (KILL_DONE.hasOwnProperty(kk) && now - KILL_DONE[kk] > 1200) delete KILL_DONE[kk]
        }
      }
    }
    SEED = nextSeed()
    RNG = SEED
    beginFx(MAX_PARTICLES_KILL)
    var h = 1.8
    try { var bh = Number(target.getBbHeight()); if (isFinite(bh) && bh > 0) h = bh } catch (e0) {}
    var cx = pos.x, cy = pos.y, cz = pos.z
    var cyMid = cy + h * 0.55
    // 작은 지면 소멸 링
    ringDust(killer, cx, cy + 0.06, cz, 0.55, 12, PAL.paleGold, 1.7, 'FIREWORK', 0.02, 0)
    ringDust(killer, cx, cy + 0.1, cz, 0.88, 10, PAL.electroViolet, 1.4, 'END_ROD', 0.03, 0.4)
    // 별빛·영혼 상승 소용돌이
    spiralDust(killer, cx, cyMid, cz, 0.65, 0.12, 1.3, 16, h + 1.5, PAL.paleGold, 1.6, 'END_ROD', 0)
    spiralDust(killer, cx, cyMid, cz, 0.48, 0.08, 1.0, 12, h + 1.8, PAL.electroViolet, 1.4, 'GLOW', Math.PI)
    spiralDust(killer, cx, cyMid, cz, 0.32, 0.05, 0.8, 10, h + 2.0, PAL.cyan, 1.3, 'ENCHANT', 2.2)
    burstDust(killer, cx, cyMid, cz, 12, 0.1, 0.7, PAL.paleGold, PAL.white, 1.7, 1.0, 'FIREWORK')
    fxParticle(killer, 'SOUL', cx, cyMid, cz, 4, 0.25, 0.45, 0.25, 0.02)
    fxParticle(killer, 'END_ROD', cx, cyMid + 0.4, cz, 4, 0.2, 0.5, 0.2, 0.02)
    fxParticle(killer, 'GLOW', cx, cyMid + 0.3, cz, 3, 0.2, 0.4, 0.2, 0.0)
    fxParticle(killer, 'FIREWORK', cx, cyMid + 0.5, cz, 4, 0.3, 0.5, 0.3, 0.05)
    fxParticle(killer, 'ENCHANT', cx, cyMid, cz, 4, 0.3, 0.5, 0.3, 0.08)
    fxSoundAt(killer, 'BLOCK_AMETHYST_BLOCK_CHIME', 0.9, 1.55, cx, cyMid, cz)
    fxSoundAt(killer, 'BLOCK_NOTE_BLOCK_CHIME', 0.65, 1.75, cx, cyMid, cz)
    fxSoundAt(killer, 'ENTITY_EXPERIENCE_ORB_PICKUP', 0.55, 1.35, cx, cyMid, cz)
  }

  // ── 스킬 진입점 ──────────────────────────────────────────────────
  // ── 2026-12-30 Lv.1 회피(구르기·스텝) — 출발·도착 먼지 고리 + 경로 잔상 ─────────
  //   구르기: 몸통 높이를 감는 굵은 나선 잔상 + 옅은 비네트 / 스텝: 낮게 스치는 가는 직선 잔상 · 짧고 홀쭉한 소리
  function fxEvade(p, phase, info) {
    var kind = String((info && info.kind) || 'evade_step')
    var isRoll = kind === 'evade_roll'
    var from = (info && info.from) ? info.from : posOf(p)
    var to = (info && info.to) ? info.to : posOf(p)
    if (!from || !to) return
    var fx0 = num(from.x, 0), fy0 = num(from.y, 64), fz0 = num(from.z, 0)
    var tx0 = num(to.x, 0), ty0 = num(to.y, 64), tz0 = num(to.z, 0)
    var dx = tx0 - fx0, dz = tz0 - fz0
    var dist = sqrtSafe(dx * dx + dz * dz)
    var ux = dist > 0.001 ? dx / dist : 0, uz = dist > 0.001 ? dz / dist : 1
    var main = isRoll ? PAL.paleGold : PAL.cyan
    var accent = isRoll ? PAL.amber : PAL.electroWhite
    var fallback = isRoll ? 'CRIT' : 'SWEEP_ATTACK'
    ringDust(p, fx0, fy0 + 0.08, fz0, isRoll ? 0.7 : 0.5, isRoll ? 10 : 7, main, 1.6, fallback, 0.02, 0)
    ringDust(p, tx0, ty0 + 0.08, tz0, isRoll ? 0.85 : 0.6, isRoll ? 12 : 8, accent, 1.5, fallback, 0.02, 0.4)
    var steps = Math.max(2, Math.min(12, Math.floor(dist / (isRoll ? 0.45 : 0.35))))
    var i, f, px, pz, py, ph, cx, cz
    for (i = 1; i <= steps; i++) {
      f = i / (steps + 1)
      px = fx0 + dx * f
      pz = fz0 + dz * f
      if (isRoll) {
        ph = f * Math.PI * 2 * 1.5
        py = fy0 + 0.75 + sinSafe(ph) * 0.32
        cx = px - uz * cosSafe(ph) * 0.3
        cz = pz + ux * cosSafe(ph) * 0.3
        dPoint(p, (i % 2 === 0) ? main : accent, cx, py, cz, 1.8, fallback)
        if (i % 3 === 0) dPoint(p, PAL.whiteHot, px, fy0 + 0.5, pz, 1.3, 'END_ROD')
      } else {
        dPoint(p, (i % 2 === 0) ? main : accent, px, fy0 + 0.35, pz, 1.5, fallback)
        if (i % 2 === 0) dPoint(p, PAL.whiteHot, px, fy0 + 0.95, pz, 1.2, 'END_ROD')
      }
    }
    fxParticle(p, 'CLOUD', fx0, fy0 + 0.25, fz0, isRoll ? 6 : 3, 0.3, 0.1, 0.3, 0.03)
    fxParticle(p, 'CLOUD', tx0, ty0 + 0.25, tz0, isRoll ? 8 : 4, 0.35, 0.12, 0.35, 0.03)
    if (isRoll) {
      fxParticle(p, 'SMOKE', tx0, ty0 + 0.5, tz0, 6, 0.3, 0.25, 0.3, 0.02)
      fxFlash(p, { x: tx0, y: ty0, z: tz0 }, main, accent, 0.04, 120, 0.6, 'soft', 16)
      fxSound(p, 'ITEM_TRIDENT_RIPTIDE_2', 0.85, 1.25)
      fxSound(p, 'ENTITY_PLAYER_ATTACK_SWEEP', 0.65, 1.45)
    } else {
      fxSound(p, 'ITEM_TRIDENT_RIPTIDE_1', 0.7, 1.6)
      fxSound(p, 'ENTITY_PLAYER_ATTACK_SWEEP', 0.55, 1.7)
    }
  }

  function emit(p, skillId, phase, info) {
    if (!p) return
    // RRPG 차원 전용 — 생활 월드(!isRrpg)에서는 아무 연출도 하지 않는다
    if (entityDimId(p) !== DIM) return
    var id = String(skillId || '')
    var args = info || {}
    // 도사 부채 id(_fan) 로 직접 들어와도 같은 fx 함수에 style:'fan' 으로 연결한다
    if (id.length > 4 && id.substring(id.length - 4) === '_fan') {
      id = id.substring(0, id.length - 4)
      if (!args.style) args.style = 'fan'
    }
    SEED = nextSeed()
    RNG = SEED
    LAST_SKILL[uuidStr(p)] = Date.now()
    beginFx(MAX_PARTICLES_PER_SKILL)
    if (id === 'evade_roll' || id === 'evade_step') { fxEvade(p, phase, args); return }
    if (id === 'shield_rush') { fxShieldRush(p, phase, args); return }
    if (id === 'whirl_slash') {
      // 2026-12-25 — 전사 「가로 베기」 계열(검 휘두르기 · 넓게 베기 · 수호 회전베기 · 거인 횡베기 · 화염 거인 베기) 시전 순간
      //   수평 가로 베기 스윙 모션을 1인칭·3인칭 모두에 브로드캐스트한다(RpgWeaponFx_Server.skillSwing → rpg:combat_motion skill_swing).
      try {
        var WFsk = (typeof global !== 'undefined' && global && global.RpgSkill) ? global.RpgSkill.weaponFx : null
        if (WFsk && typeof WFsk.skillSwing === 'function') {
          WFsk.skillSwing(p, (args && String(args.style || '') === 'greatsword') ? 1 : 4, (args && String(args.style || '') === 'greatsword'))
        }
      } catch (eSks) {}
      fxWhirlSlash(p, phase, args); return
    }
    if (id === 'backstab') { fxBackstab(p, phase, args); return }
    if (id === 'shadow_step') { fxShadowStep(p, phase, args); return }
    if (id === 'pierce_shot') { fxPierceShot(p, phase, args); return }
    if (id === 'multi_shot') { fxMultiShot(p, phase, args); return }
    if (id === 'fireball') { fxFireball(p, phase, args); return }
    if (id === 'lightning') { fxLightning(p, phase, args); return }
    if (id === 'heal_field') { fxHealField(p, phase, args); return }
    if (id === 'barrier') { fxBarrier(p, phase, args); return }
  }

  // ── 처치 이벤트 (처치 피니셔) ────────────────────────────────────
  function onDeath(event) {
    var ent = null
    try { ent = event.entity } catch (e0) {}
    if (!ent) { try { ent = event.getEntity() } catch (e1) {} }
    if (!ent || isPlayerLike(ent)) return
    if (entityDimId(ent) !== DIM) return
    var src = null
    try { src = event.source } catch (e2) {}
    if (!src) { try { src = event.getSource() } catch (e3) {} }
    if (!src) return
    var killer = null
    try { var k0 = src.getEntity(); if (k0 && isPlayerLike(k0)) killer = k0 } catch (e4) {}
    if (!killer) { try { var k1 = src.player; if (k1 && isPlayerLike(k1)) killer = k1 } catch (e5) {} }
    if (!killer) { try { var k2 = src.getDirectEntity(); if (k2 && isPlayerLike(k2)) killer = k2 } catch (e6) {} }
    if (!killer || killer === ent) return
    if (entityDimId(killer) !== DIM) return
    fxKill(killer, ent)
  }
  try {
    if (typeof EntityEvents !== 'undefined' && EntityEvents && typeof EntityEvents.death === 'function') {
      EntityEvents.death(function (event) {
        try { onDeath(event) } catch (eD) { warnOnce('death', eD) }
      })
    }
  } catch (eRegDeath) { warnOnce('deathReg', eRegDeath) }

  // 오래된 쿨타임·처치 기록 정리 (30초마다)
  var tickN = 0
  function sweep() {
    var now = Date.now()
    var k
    for (k in HIT_CD) { if (HIT_CD.hasOwnProperty(k) && now - HIT_CD[k] > 10000) delete HIT_CD[k] }
    for (k in CRIT_CD) { if (CRIT_CD.hasOwnProperty(k) && now - CRIT_CD[k] > 10000) delete CRIT_CD[k] }
    for (k in LAST_SKILL) { if (LAST_SKILL.hasOwnProperty(k) && now - LAST_SKILL[k] > 10000) delete LAST_SKILL[k] }
    for (k in KILL_DONE) { if (KILL_DONE.hasOwnProperty(k) && now - KILL_DONE[k] > 1200) delete KILL_DONE[k] }
  }
  try {
    if (typeof ServerEvents !== 'undefined' && ServerEvents && typeof ServerEvents.tick === 'function') {
      ServerEvents.tick(function () {
        tickN++
        if (tickN % 600 !== 0) return
        try { sweep() } catch (eSw) { warnOnce('sweep', eSw) }
      })
    }
  } catch (eRegTick) { warnOnce('tickReg', eRegTick) }

  var API = {
    CH: CH_FX,
    CH_VFX: CH_VFX,
    emit: emit,
    castSid: '',   // 2026-12-25 — tryCast 실행 동안 심기는 스킬 원형 id (RpgSkillTierFx·Lv5 3D 라우팅용)
    shakeOne: shakeOne,
    shakeNear: shakeNear,
    combat: combat,
    killFinisher: fxKill,
    MAX_PARTICLES_PER_SKILL: MAX_PARTICLES_PER_SKILL,
    MAX_VIGNETTE_ALPHA: MAX_VIGNETTE_ALPHA,
    CRIT_VIGNETTE_ALPHA: CRIT_VIGNETTE_ALPHA,
    MAX_FOV_KICK_DEG: MAX_FOV_KICK_DEG,
    VFX_RADIUS: VFX_RADIUS,
    dustAvailable: function () { return DUST_OK },
    palette: PAL
  }
  try { S.fxSrv = API } catch (eSet) { warnOnce('attach', eSet) }

  console.info(TAG + ' 로드 완료 v1.2 — 원신풍 10종 다층 원소 이펙트(Dust 그라데이션·원소 문양) · 평타/치명타 타격 파티클 OFF(HIT_FX_ENABLED=false) · 처치·비네트 rpg:vfx · 카메라 흔들림 rpg:skillfx')
})()
