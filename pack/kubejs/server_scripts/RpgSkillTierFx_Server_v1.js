// kubejs/server_scripts/RpgSkillTierFx_Server_v1.js
// ✨ RRPG 상위 스킬 15종 연출 — 서버 (v1 · 2026-12-22 원신풍 다층 원소 이펙트)
//
//   RpgSkillFx_Server_v1.js 가 만든 S.fxSrv.emit 을 감싸서, 상위 스킬 15종 id 가 들어오면
//   이 파일이 직업별 시그니처 컬러의 DustParticleOptions 그라데이션과 바닐라 파티클을 조합해
//   다층 원소 연출을 그린다(기존 10종은 그대로 원래 emit 으로 넘긴다).
//
//     · 전사 — 대지 분쇄(황금-호박 지진 균열 + 승천 먼지) · 철벽 포효(황금 확산 파동 + 육각 결계)
//              용암 일섬(백열 코어 + 화염-황금-진홍 3겹 거대 참격파 · 궁극기)
//     · 도적 — 독날 난무(진홍-마젠타 3겹 초승달 연속 베기 + 독안개) · 연막 은신(흑연 연막 폭발 + 자주 나선)
//              심연의 처형(진홍-보라 거대 X자 처형 참격 + 순간이동 잔상 · 궁극기)
//     · 궁수 — 질풍 화살비(청록-에메랄드 화살 폭우 + 바람 소용돌이) · 속박 덩굴(에메랄드 덩굴 폭발 + 육각 별)
//              성운 유성시(별빛-청록 관통 에너지파 + 끝점 확산 충격파 · 궁극기)
//     · 법사 — 빙결 창(백청 냉기 창 관통 + 결정 나선) · 유성 낙하(하늘→지면 화염 궤적 + 3단 불꽃 폭발)
//              천벌의 뇌우(거대 전격 육각 문양 + 5갈래 연속 낙뢰 · 궁극기)
//     · 도사 — 정화의 부적(비취-금 부적 3연사 + 정화 파동) · 신수 등불(옥색 등불 장판 + 1초 치유 펄스)
//              선인의 천궁(금-비취 6각 천궁 마법진 + 빛기둥 + 승천 꽃잎 · 궁극기)
//
// ── 안전 · 성능 가드 (RpgSkillFx_Server_v1.js 와 같은 규칙) ──────────
//   · RRPG 차원(kubejs:rrpg)에서만 동작 — 생활 월드(!isRrpg)에서는 파티클·소리·패킷 없음.
//   · DustParticleOptions + org.joml.Vector3f 로딩 실패 시 바닐라 파티클 폴백.
//   · 1회 스킬당 파티클 예산: 일반 260 이하 · 궁극기(Lv.30) 320 이하 — spend() 예산으로 강제.
//   · 파티클은 RRPG 플레이어 중 24블록 안에만 전송(실패 시 level.sendParticles 폴백).
//   · 비네트 플래시 alpha ≤ 0.16 · ms 100~260 · FOV 줌 킥 ≤ 2.5° · 모두 kind:'ult' 로 전송.
//   · sin/cos 안전 가드(sinSafe/cosSafe)로 NaN 좌표 차단.
//
//   Rhino 규칙: var 만 · 화살표 함수/템플릿 금지 · 블록 안 function 선언 금지 · global 새 키 대입 없음.
(function () {
  'use strict'

  var TAG = '[RPG상위스킬FX]'
  var S = (typeof global !== 'undefined' && global) ? global.RpgSkill : null
  if (!S) {
    try { console.error(TAG + ' RpgSkill_Shared_v1.js 가 없습니다.') } catch (e0) {}
    return
  }
  var FX = S.fxSrv || null
  if (!FX || typeof FX.emit !== 'function') {
    try { console.error(TAG + ' RpgSkillFx_Server_v1.js 의 S.fxSrv.emit 이 없습니다.') } catch (e1) {}
    return
  }
  var DIM = S.DIM || 'kubejs:rrpg'
  var CH_FX = 'rpg:skillfx'
  var CH_VFX = 'rpg:vfx'
  var VFX_RADIUS = 24
  var MAX_TIER_PARTICLES = 260
  var MAX_ULT_PARTICLES = 320
  var MAX_VIGNETTE_ALPHA = 0.16
  var CRIT_VIGNETTE_ALPHA = 0.12
  var MAX_FOV_KICK_DEG = 2.5
  var SEED = 2000
  var RNG = 987654321
  var WARNED = {}

  var CAP = MAX_TIER_PARTICLES
  var USED = 0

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

  // ── 원소 팔레트 (0~1 RGB) ───────────────────────────────────────
  var PAL = {
    white: [0.98, 1.0, 1.0], whiteHot: [1.0, 0.97, 0.83], platinum: [1.0, 0.95, 0.80],
    paleGold: [1.0, 0.93, 0.69], gold: [1.0, 0.78, 0.30], amber: [1.0, 0.55, 0.15],
    ember: [0.86, 0.26, 0.08], pyroGold: [1.0, 0.84, 0.40], pyroOrange: [1.0, 0.54, 0.13],
    pyroRed: [1.0, 0.21, 0.10], crimson: [0.91, 0.13, 0.24], magenta: [1.0, 0.24, 0.78],
    violet: [0.64, 0.38, 1.0], violetDeep: [0.43, 0.24, 0.80], graphite: [0.16, 0.13, 0.24],
    emerald: [0.18, 0.90, 0.66], teal: [0.10, 0.78, 0.82], mint: [0.72, 1.0, 0.88],
    electroCyan: [0.50, 0.91, 1.0], electroViolet: [0.57, 0.43, 1.0], electroWhite: [0.93, 0.98, 1.0],
    leaf: [0.49, 1.0, 0.42], jade: [0.40, 0.90, 0.78], cyan: [0.50, 0.94, 1.0],
    ice: [0.72, 0.92, 1.0], iceDeep: [0.30, 0.62, 0.95], petal: [1.0, 0.76, 0.84],
    abyss: [0.32, 0.08, 0.42], blood: [0.72, 0.06, 0.14], venom: [0.62, 0.95, 0.34]
  }

  function clampNum(v, lo, hi) {
    var n = Number(v)
    if (!isFinite(n)) return lo
    if (n < lo) return lo
    if (n > hi) return hi
    return n
  }
  function clamp01(v) { return clampNum(v, 0, 1) }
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
  function num(v, defVal) {
    var n = Number(v)
    return isFinite(n) ? n : defVal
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
  function eyeYOf(p, pos) {
    var ey = pos.y + 1.62
    try { if (typeof p.getEyeY === 'function') { var v = Number(p.getEyeY()); if (isFinite(v)) ey = v } } catch (e0) {}
    return ey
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
  function hLook(e) {
    var yaw = yawDegOf(e)
    var ry = yaw * Math.PI / 180
    return { x: -sinSafe(ry), z: cosSafe(ry) }
  }

  // ── 파티클 예산 ──────────────────────────────────────────────────
  function beginFx(ult) {
    CAP = ult ? MAX_ULT_PARTICLES : MAX_TIER_PARTICLES
    USED = 0
  }
  function spend(count) {
    var want = Math.floor(num(count, 1))
    if (!(want > 0)) return 0
    var left = CAP - USED
    if (left <= 0) return 0
    if (want > left) want = left
    USED += want
    return want
  }
  function usedParticles() { return USED }
  function capParticles() { return CAP }

  // ── 파티클 · 사운드 ──────────────────────────────────────────────
  function particleOf(name) {
    if (!ParticleTypes) return null
    try {
      var pt = ParticleTypes[name]
      if (pt === undefined || pt === null) return null
      return pt
    } catch (e) { return null }
  }
  var PER_PLAYER_OK = true
  function levelPlayers(level) {
    var out = []
    if (!level) return out
    try {
      var src = level.players
      if (typeof src === 'function') collectInto(src.call(level), out)
      else if (src !== undefined && src !== null) collectInto(src, out)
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
      if (PER_PLAYER_OK) {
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
              PER_PLAYER_OK = false
              break
            }
          }
          if (PER_PLAYER_OK) return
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

  // ── 패킷 (카메라 흔들림 · 비네트 플래시 · FOV 줌 킥) ───────────────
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
    var players = playersOf(server)
    var i, q, qp, dx, dz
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
  function fxFlash(p, center, c1, c2, alpha, ms, zoom, kind, radius) {
    if (!p || !center) return 0
    var a = num(alpha, 0.1)
    if (a < 0) a = 0
    var cap = (kind === 'crit') ? CRIT_VIGNETTE_ALPHA : MAX_VIGNETTE_ALPHA
    if (a > cap) a = cap
    if (!(a > 0)) return 0
    var dur = num(ms, 200)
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

  // ── 기하학 궤적 도우미 (전부 예산 spend 사용) ─────────────────────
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
  // 시선 방향(dir)을 중심으로 한 전방 부채꼴 호 — 부채 바람 참격 연출용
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
  function starDust(p, cx, cy, cz, radius, points, rgb, scale, fallback, phase) {
    var n = Math.max(4, Math.floor(num(points, 6)))
    if (n % 2 !== 0) n = n + 1
    var step = Math.floor(n / 2)
    var r = num(radius, 1)
    var ph = num(phase, 0)
    var k, i, a0, a1, x0, z0, x1, z1, f
    var seg = 4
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
  function polyDust(p, cx, cy, cz, radius, sides, rgb, scale, fallback, phase) {
    var n = Math.max(3, Math.floor(num(sides, 4)))
    var r = num(radius, 1)
    var ph = num(phase, 0)
    var k, i, a0, a1, x0, z0, x1, z1, f
    var seg = 4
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

  // ── 2026-12-22 차별화 전용 기하 도우미 (상위 스킬) ─────────────────
  // 바닥을 가르는 지그재그 균열선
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
  // 반구 돔 껍질 — 경선 + 위도 고리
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
  // 부유 방패 문양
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
    for (i = -1; i <= 1; i++) dPoint(p, rgbAccent, fx, cy + s * 0.35 + s * 0.22 * i, fz, scaleAccent, fallback)
    for (i = -1; i <= 1; i++) dPoint(p, rgbAccent, fx + rx * s * 0.34 * i, cy + s * 0.35, fz + rz * s * 0.34 * i, scaleAccent, fallback)
  }
  // 직사각 부적 카드 외곽선 (8점)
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
  // 마름모 외곽 4점
  function diamondDust(p, cx, cy, cz, ax, ay, az, bx, by, bz, halfA, halfB, rgb, scale, fallback) {
    dPoint(p, rgb, cx + ax * halfA, cy + ay * halfA, cz + az * halfA, scale, fallback)
    dPoint(p, rgb, cx - ax * halfA, cy - ay * halfA, cz - az * halfA, scale, fallback)
    dPoint(p, rgb, cx + bx * halfB, cy + by * halfB, cz + bz * halfB, scale, fallback)
    dPoint(p, rgb, cx - bx * halfB, cy - by * halfB, cz - bz * halfB, scale, fallback)
  }
  // 육각형 외곽선 (12점)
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

  // ══════════════════════════════════════════════════════════════
  // 전사
  //   검방(shield) — 방패 강타 · 철벽 포효 · 불굴의 성벽
  //   대검(greatsword) — 대지 분쇄 · 광전사의 포효 · 용암 일섬
  // ══════════════════════════════════════════════════════════════
  // Lv.10 검방 · 방패 강타 — 전방으로 퍼지는 황금 원뿔 충격파 4겹 + 날개 레일 + 방패 문장
  function fxShieldBash(p, phase, info) {
    var pp = posOf(p)
    if (!pp) return
    var dir = (info && info.dir) ? info.dir : hLook(p)
    var dx = num(dir.x, 0), dz = num(dir.z, 1)
    var dl = sqrtSafe(dx * dx + dz * dz)
    if (dl < 0.001) { dx = 0; dz = 1; dl = 1 }
    dx = dx / dl; dz = dz / dl
    var rx = -dz, rz = dx
    var range = info ? num(info.range, 5.0) : 5.0
    if (!(range > 1.5)) range = 5.0
    var hits = info ? num(info.hits, 0) : 0
    var ang = Math.atan2(dz, dx)
    var cy = pp.y + 1.0
    var i, f, d, side, span, qx, qz, t, dist, w
    castEmblem(p, pp.x, pp.y + 0.05, pp.z, 1.8, PAL.gold, PAL.platinum, 'diamond')
    // 전방 원뿔 충격파 4겹 — 발밑에서 멀어질수록 넓어지는 황금 호
    for (i = 0; i < 4; i++) {
      d = range * (0.22 + i * 0.24)
      span = 0.42 + i * 0.30
      arcDust(p, pp.x, cy - 0.35 + i * 0.06, pp.z, d, ang - span, ang + span, 9 + i * 2, (i % 2 === 0) ? PAL.gold : PAL.amber, 2.0, 'CRIT', 0.05, 0)
    }
    // 원뿔 날개 레일 — 좌우 가장자리 선 + 백열 심
    for (i = 0; i < 2; i++) {
      side = (i === 0) ? 1 : -1
      for (f = 1; f <= 4; f++) {
        t = f / 4
        dist = range * t
        w = 0.5 + 1.9 * t
        qx = pp.x + dx * dist + rx * w * side
        qz = pp.z + dz * dist + rz * w * side
        dPoint(p, PAL.paleGold, qx, cy - 0.15, qz, 1.8, 'END_ROD')
        dPoint(p, PAL.gold, pp.x + dx * dist + rx * w * 0.5 * side, cy - 0.1, pp.z + dz * dist + rz * w * 0.5 * side, 1.4, 'CRIT')
      }
    }
    // 전방 방패 문장 + 충격 코어
    shieldCrestDust(p, pp.x, pp.y + 0.65, pp.z, { x: dx, z: dz }, range * 0.45, 1.2, PAL.gold, PAL.platinum, 1.9, 1.2, 'CRIT')
    ringDust(p, pp.x, pp.y + 0.1, pp.z, 1.3, 10, PAL.amber, 1.8, 'CRIT', 0.03, 0)
    burstDust(p, pp.x + dx * range * 0.55, cy - 0.25, pp.z + dz * range * 0.55, 12, 0.15, 1.3, PAL.gold, PAL.whiteHot, 2.0, 1.1, 'CRIT')
    fxParticle(p, 'CRIT', pp.x + dx * 2.0, cy, pp.z + dz * 2.0, 8, 0.8, 0.35, 0.8, 0.12)
    fxParticle(p, 'ENCHANT', pp.x + dx * 1.6, cy, pp.z + dz * 1.6, 5, 0.6, 0.4, 0.6, 0.1)
    fxParticle(p, 'CLOUD', pp.x + dx * 2.2, pp.y + 0.25, pp.z + dz * 2.2, 5, 0.9, 0.12, 0.9, 0.03)
    if (hits > 0) fxParticle(p, 'DAMAGE_INDICATOR', pp.x + dx * 2.4, cy + 0.2, pp.z + dz * 2.4, 4, 0.5, 0.35, 0.5, 0.15)
    fxSound(p, 'ITEM_SHIELD_BLOCK', 1.25, 0.8)
    fxSound(p, 'BLOCK_ANVIL_LAND', 0.95, 0.7)
    fxSound(p, 'ENTITY_PLAYER_ATTACK_KNOCKBACK', 0.95, 0.9)
    fxSound(p, 'BLOCK_AMETHYST_BLOCK_CHIME', 0.8, 0.9)
    fxSound(p, 'ENTITY_PLAYER_ATTACK_SWEEP', 1.1, 0.8)
    fxFlash(p, pp, PAL.gold, PAL.paleGold, 0.09, 170, 1.3, 'hit', VFX_RADIUS)
    shakeNear(p, hits > 0 ? 0.9 : 0.6, 210, 0)
  }

  // Lv.20 대검 · 광전사의 포효 — 붉은-호박 화염 폭발 링 3겹 + 불기둥 8개 + 불티 소용돌이
  function fxBerserkerRoar(p, phase, info) {
    var pp = posOf(p)
    if (!pp) return
    var r = info ? num(info.radius, 5) : 5
    if (!(r > 1.5)) r = 5
    var hits = info ? num(info.hits, 0) : 0
    var i, a, rad, px, pz, hh
    castEmblem(p, pp.x, pp.y + 0.05, pp.z, 2.0, PAL.pyroOrange, PAL.pyroRed, 'tri')
    // 붉은-호박 화염 폭발 링 3겹 (발밑 → 바깥으로 퍼짐)
    ringDust(p, pp.x, pp.y + 0.22, pp.z, r * 0.38, 14, PAL.pyroRed, 2.1, 'FLAME', 0.08, 0)
    ringDust(p, pp.x, pp.y + 0.5, pp.z, r * 0.68, 18, PAL.pyroOrange, 2.2, 'FLAME', 0.12, 0.35)
    ringDust(p, pp.x, pp.y + 0.8, pp.z, r * 0.96, 22, PAL.amber, 2.0, 'FLAME', 0.16, 0.7)
    ringDust(p, pp.x, pp.y + 0.12, pp.z, r * 0.5, 10, PAL.pyroGold, 1.4, 'CRIT', 0.04, 0.2)
    // 주변 불기둥 8개 — 삼각 화염 기둥
    for (i = 0; i < 8; i++) {
      a = i * Math.PI * 2 / 8 + 0.25
      rad = r * 0.82
      px = pp.x + cosSafe(a) * rad
      pz = pp.z + sinSafe(a) * rad
      for (hh = 0; hh < 3; hh++) {
        dPoint(p, (hh === 0) ? PAL.pyroRed : ((hh === 1) ? PAL.pyroOrange : PAL.pyroGold), px + (rnd() * 2 - 1) * 0.1, pp.y + 0.35 + hh * 0.6, pz + (rnd() * 2 - 1) * 0.1, 1.9 - hh * 0.2, 'FLAME')
      }
      dPoint(p, PAL.whiteHot, px, pp.y + 2.15, pz, 1.2, 'END_ROD')
      fxParticle(p, 'FLAME', px, pp.y + 0.5, pz, 2, 0.18, 0.35, 0.18, 0.05)
    }
    // 시전자 불꽃 오라 소용돌이 + 불티
    spiralDust(p, pp.x, pp.y + 0.3, pp.z, 1.7, 0.45, 1.6, 14, 2.4, PAL.pyroOrange, 1.8, 'FLAME', 0)
    spiralDust(p, pp.x, pp.y + 0.3, pp.z, 1.3, 0.35, 1.4, 10, 2.2, PAL.pyroGold, 1.4, 'CRIT', Math.PI)
    burstDust(p, pp.x, pp.y + 1.0, pp.z, 14, 0.15, 1.4, PAL.pyroOrange, PAL.whiteHot, 2.0, 1.1, 'FLAME')
    lineDust(p, pp.x, pp.y + 0.4, pp.z, pp.x, pp.y + 2.6, pp.z, 8, PAL.pyroGold, 2.0, 'FLAME')
    fxParticle(p, 'FLAME', pp.x, pp.y + 1.2, pp.z, 10, 0.9, 0.7, 0.9, 0.08)
    fxParticle(p, 'LAVA', pp.x, pp.y + 0.4, pp.z, 4, r * 0.4, 0.1, r * 0.4, 0.01)
    fxParticle(p, 'SMOKE', pp.x, pp.y + 1.6, pp.z, 5, 0.7, 0.5, 0.7, 0.03)
    fxParticle(p, 'CRIT', pp.x, pp.y + 1.2, pp.z, 6, r * 0.4, 0.4, r * 0.4, 0.12)
    if (hits > 0) fxParticle(p, 'DAMAGE_INDICATOR', pp.x, pp.y + 1.5, pp.z, 4, 0.6, 0.4, 0.6, 0.15)
    fxSound(p, 'ENTITY_BLAZE_SHOOT', 1.25, 0.75)
    fxSound(p, 'ITEM_FIRECHARGE_USE', 1.1, 0.8)
    fxSound(p, 'ENTITY_GENERIC_EXPLODE', 0.9, 0.7)
    fxSound(p, 'ITEM_TRIDENT_RIPTIDE_2', 0.85, 0.7)
    fxSound(p, 'ENTITY_PLAYER_ATTACK_STRONG', 0.95, 0.75)
    fxFlash(p, pp, PAL.pyroOrange, PAL.pyroRed, 0.11, 200, 1.8, 'hit', VFX_RADIUS)
    shakeNear(p, 0.85, 220, 0)
  }

  // Lv.30 검방 · 불굴의 성벽 (궁극기) — 주변 8칸 거대 황금 육각 성벽 돔 + 성채 기둥 + 충격파
  function fxUnbreakableWall(p, phase, info) {
    var pp = posOf(p)
    if (!pp) return
    var r = info ? num(info.radius, 8) : 8
    if (!(r > 2.5)) r = 8
    var hits = info ? num(info.hits, 0) : 0
    var affected = info ? num(info.affected, 1) : 1
    var k, i, f, a0, a1, x0, z0, x1, z1, px, py, pz, h, sgn
    castEmblem(p, pp.x, pp.y + 0.05, pp.z, 2.4, PAL.gold, PAL.platinum, 'hex')
    // 발밑 육각 결계진 2겹
    hexDust(p, pp.x, pp.y + 0.08, pp.z, r * 0.96, PAL.amber, 2.0, 'CRIT', 0)
    hexDust(p, pp.x, pp.y + 0.12, pp.z, r * 0.62, PAL.gold, 1.6, 'CRIT', 0.3)
    // 거대 황금 육각 성벽 — 6개 면마다 성채 기둥 4개 (외곽 호박 · 안쪽 황금 · 꼭대기 백금)
    var wallH = 2.6
    for (k = 0; k < 6; k++) {
      a0 = k * Math.PI / 3
      a1 = (k + 1) * Math.PI / 3
      x0 = pp.x + cosSafe(a0) * r * 0.92; z0 = pp.z + sinSafe(a0) * r * 0.92
      x1 = pp.x + cosSafe(a1) * r * 0.92; z1 = pp.z + sinSafe(a1) * r * 0.92
      // 성벽 면 위 기둥 4개
      for (i = 0; i < 4; i++) {
        f = (i + 0.5) / 4
        px = x0 + (x1 - x0) * f; pz = z0 + (z1 - z0) * f
        for (h = 0; h < 4; h++) {
          py = pp.y + 0.2 + wallH * (h / 3)
          dPoint(p, (h < 2) ? PAL.amber : PAL.gold, px, py, pz, 2.1, 'CRIT')
          if (h === 3) dPoint(p, PAL.platinum, px, py + 0.15, pz, 1.4, 'END_ROD')
        }
      }
      // 성벽 상단 횡목 (면을 잇는 선)
      for (i = 0; i < 4; i++) {
        f = i / 3
        dPoint(p, PAL.paleGold, x0 + (x1 - x0) * f, pp.y + 0.2 + wallH, z0 + (z1 - z0) * f, 1.8, 'END_ROD')
      }
      // 모서리 성채 망루 — 양옆으로 기둥
      for (sgn = -1; sgn <= 1; sgn += 2) {
        dPoint(p, PAL.whiteHot, x0 + sgn * 0.12, pp.y + wallH + 0.35, z0, 1.5, 'END_ROD')
      }
    }
    // 성벽 안쪽 등 돔 껍질
    domeDust(p, pp.x, pp.y + 0.25, pp.z, r * 0.86, 6, 2, PAL.gold, PAL.amber, 1.6, 1.2, 'CRIT', 0.3)
    // 중앙 승천 황금 기둥 + 방패 문장
    lineDust(p, pp.x, pp.y + 0.3, pp.z, pp.x, pp.y + 3.2, pp.z, 9, PAL.gold, 2.2, 'END_ROD')
    shieldCrestDust(p, pp.x, pp.y + 1.0, pp.z, hLook(p), 1.8, 1.6, PAL.gold, PAL.paleGold, 2.2, 1.4, 'CRIT')
    burstDust(p, pp.x, pp.y + 1.3, pp.z, 14, 0.2, 2.0, PAL.gold, PAL.whiteHot, 2.1, 1.2, 'CRIT')
    fxParticle(p, 'TOTEM_OF_UNDYING', pp.x, pp.y + 1.4, pp.z, 5, 0.6, 0.7, 0.6, 0.05)
    fxParticle(p, 'ENCHANT', pp.x, pp.y + 1.2, pp.z, 8, 2.2, 1.0, 2.2, 0.25)
    fxParticle(p, 'END_ROD', pp.x, pp.y + 0.6, pp.z, 6, r * 0.5, 0.1, r * 0.5, 0.02)
    fxParticle(p, 'CRIT', pp.x, pp.y + 1.2, pp.z, 6, r * 0.4, 0.5, r * 0.4, 0.12)
    if (affected > 1) fxParticle(p, 'HEART', pp.x, pp.y + 1.8, pp.z, 2, 0.4, 0.3, 0.4, 0.02)
    if (hits > 0) fxParticle(p, 'DAMAGE_INDICATOR', pp.x, pp.y + 1.6, pp.z, 4, 1.2, 0.4, 1.2, 0.15)
    fxSound(p, 'BLOCK_BEACON_ACTIVATE', 1.35, 0.8)
    fxSound(p, 'ITEM_SHIELD_BLOCK', 1.3, 0.65)
    fxSound(p, 'BLOCK_ANVIL_LAND', 1.0, 0.6)
    fxSound(p, 'ITEM_TRIDENT_RIPTIDE_3', 0.9, 0.65)
    fxSound(p, 'BLOCK_AMETHYST_BLOCK_CHIME', 1.1, 1.0)
    fxSound(p, 'ENTITY_GENERIC_EXPLODE', 0.95, 0.7)
    fxFlash(p, pp, PAL.gold, PAL.paleGold, 0.15, 260, 2.5, 'ult', VFX_RADIUS)
    shakeNear(p, 1.1, 320, 24)
  }

  // Lv.10 대검 · 대지 분쇄 — 바닥 방사형 지그재그 균열선 9갈래 + 솟아오르는 흙·금빛 기둥 5개
  function fxEarthShatter(p, phase, info) {
    if (info && String(info.style || '') === 'shield') { fxShieldBash(p, phase, info); return }
    var pp = posOf(p)
    if (!pp) return
    var x = info ? num(info.x, pp.x + 3) : pp.x + 3
    var y = info ? num(info.y, pp.y) : pp.y
    var z = info ? num(info.z, pp.z) : pp.z
    var r = info ? num(info.radius, 3.5) : 3.5
    if (!(r > 0.5)) r = 3.5
    var hits = info ? num(info.hits, 0) : 0
    var dir = (info && info.dir) ? info.dir : hLook(p)
    var i, k, a, rad, px, pz, hh
    castEmblem(p, pp.x, pp.y + 0.05, pp.z, 1.7, PAL.gold, PAL.platinum, 'diamond')
    // 중심 파열 — 작은 충격 고리 하나 + 백열 코어
    ringDust(p, x, y + 0.06, z, r * 0.26, 10, PAL.amber, 2.0, 'CRIT', 0.03, 0)
    burstDust(p, x, y + 0.35, z, 14, 0.1, r * 0.5, PAL.gold, PAL.whiteHot, 2.0, 1.2, 'CRIT')
    // 바닥을 가르는 방사형 균열선 9갈래 (지그재그)
    for (k = 0; k < 9; k++) {
      a = k * Math.PI * 2 / 9 + 0.18
      if (k % 2 === 0) crackLineDust(p, x, y + 0.09, z, a, r * 0.18, r * 1.05, 5, 0.24, PAL.gold, 2.0, 'CRIT')
      else crackLineDust(p, x, y + 0.09, z, a + 0.12, r * 0.18, r * 0.95, 5, 0.20, PAL.amber, 1.8, 'CRIT')
    }
    // 안쪽 밝은 균열 심 5갈래
    for (k = 0; k < 5; k++) {
      a = k * Math.PI * 2 / 5 + 0.55
      crackLineDust(p, x, y + 0.12, z, a, r * 0.06, r * 0.62, 4, 0.13, PAL.paleGold, 1.2, 'END_ROD')
    }
    // 솟아오르는 흙·금빛 기둥 5개 (에어본)
    for (k = 0; k < 5; k++) {
      a = k * Math.PI * 2 / 5 + 0.35
      rad = r * 0.62
      px = x + cosSafe(a) * rad
      pz = z + sinSafe(a) * rad
      for (i = 0; i < 4; i++) {
        hh = 0.30 + i * 0.70
        dPoint(p, (i % 2 === 0) ? PAL.gold : PAL.amber, px + (rnd() * 2 - 1) * 0.12, y + hh, pz + (rnd() * 2 - 1) * 0.12, 1.8, 'CRIT')
      }
      dPoint(p, PAL.paleGold, px, y + 3.10, pz, 1.4, 'END_ROD')
      fxParticle(p, 'CLOUD', px, y + 0.25, pz, 2, 0.22, 0.12, 0.22, 0.03)
    }
    fxParticle(p, 'SMOKE', x, y + 0.4, z, 3, r * 0.35, 0.25, r * 0.35, 0.04)
    fxParticle(p, 'CRIT', x, y + 0.9, z, 6, r * 0.35, 0.3, r * 0.35, 0.14)
    if (hits > 0) fxParticle(p, 'DAMAGE_INDICATOR', x, y + 1.3, z, 4, 0.5, 0.4, 0.5, 0.15)
    fxSoundAt(p, 'BLOCK_STONE_BREAK', 1.25, 0.85, x, y, z)
    fxSoundAt(p, 'BLOCK_STONE_BREAK', 0.95, 1.15, x, y, z)
    fxSoundAt(p, 'BLOCK_ANVIL_LAND', 1.15, 0.6, x, y, z)
    fxSoundAt(p, 'ENTITY_GENERIC_EXPLODE', 0.9, 0.65, x, y, z)
    fxSound(p, 'ENTITY_PLAYER_ATTACK_KNOCKBACK', 0.8, 0.7)
    fxFlash(p, { x: x, y: y, z: z }, PAL.gold, PAL.amber, 0.09, 170, 1.3, 'hit', VFX_RADIUS)
    shakeNear(p, hits > 0 ? 1.0 : 0.85, 230, 0)
  }

  // Lv.20 검방 · 철벽 포효 — 방패 위 황금 방패 문양 + 두 겹 돔 껍질 확장 (경선·위도 고리) + 흡수 보호막
  function fxIronRoar(p, phase, info) {
    if (info && String(info.style || '') === 'greatsword') { fxBerserkerRoar(p, phase, info); return }
    var pp = posOf(p)
    if (!pp) return
    var r = info ? num(info.radius, 7) : 7
    if (!(r > 1.5)) r = 7
    var affected = info ? num(info.affected, 1) : 1
    var dir = (info && info.dir) ? info.dir : hLook(p)
    castEmblem(p, pp.x, pp.y + 0.05, pp.z, 2.1, PAL.gold, PAL.platinum, 'hex')
    // 전방에 떠오르는 황금 방패 문양
    shieldCrestDust(p, pp.x, pp.y + 0.75, pp.z, dir, 1.7, 1.45, PAL.gold, PAL.paleGold, 2.2, 1.4, 'CRIT')
    // 확장하는 방패 돔 — 안쪽 백금 돔 + 바깥 황금 돔 (경선·위도 고리 껍질)
    domeDust(p, pp.x, pp.y + 0.25, pp.z, r * 0.50, 6, 2, PAL.platinum, PAL.paleGold, 1.3, 1.2, 'END_ROD', 0.3)
    domeDust(p, pp.x, pp.y + 0.25, pp.z, r * 0.92, 8, 3, PAL.amber, PAL.gold, 1.9, 1.4, 'CRIT', 0.1)
    // 발밑 방패진 고리 (한 겹)
    ringDust(p, pp.x, pp.y + 0.1, pp.z, r * 0.42, 12, PAL.gold, 1.9, 'CRIT', 0.04, 0)
    burstDust(p, pp.x, pp.y + 1.2, pp.z, 12, 0.15, 1.2, PAL.gold, PAL.platinum, 2.0, 1.1, 'CRIT')
    fxParticle(p, 'ENCHANT', pp.x, pp.y + 1.2, pp.z, 8, 1.1, 0.8, 1.1, 0.25)
    fxParticle(p, 'TOTEM_OF_UNDYING', pp.x, pp.y + 1.3, pp.z, 3, 0.5, 0.6, 0.5, 0.05)
    fxParticle(p, 'END_ROD', pp.x, pp.y + 0.6, pp.z, 5, r * 0.4, 0.1, r * 0.4, 0.02)
    fxParticle(p, 'CRIT', pp.x, pp.y + 1.0, pp.z, 5, r * 0.3, 0.4, r * 0.3, 0.1)
    fxSound(p, 'BLOCK_BEACON_ACTIVATE', 1.3, 0.9)
    fxSound(p, 'ITEM_SHIELD_BLOCK', 1.2, 0.7)
    fxSound(p, 'BLOCK_ANVIL_USE', 0.7, 0.8)
    fxSound(p, 'BLOCK_ENCHANTMENT_TABLE_USE', 0.9, 1.0)
    fxSound(p, 'BLOCK_NOTE_BLOCK_CHIME', 0.85, 0.8)
    fxSound(p, 'ENTITY_PLAYER_ATTACK_STRONG', 0.8, 0.8)
    fxFlash(p, pp, PAL.gold, PAL.paleGold, 0.09, 190, 1.5, 'soft', VFX_RADIUS)
    if (affected > 1) fxParticle(p, 'HEART', pp.x, pp.y + 1.6, pp.z, 2, 0.4, 0.3, 0.4, 0.02)
    shakeNear(p, 0.7, 200, 0)
  }

  // Lv.30 대검 · 용암 일섬 (궁극기) — 전방 14칸 지면을 가르는 두꺼운 직선 화염 검기 (지면 화염 균열 + 불기둥 벽)
  function fxLavaCleave(p, phase, info) {
    if (info && String(info.style || '') === 'shield') { fxUnbreakableWall(p, phase, info); return }
    var pp = posOf(p)
    if (!pp) return
    var eyeY = eyeYOf(p, pp)
    var dx = info ? num(info.dx, 0) : 0
    var dy = info ? num(info.dy, 0) : 0
    var dz = info ? num(info.dz, 1) : 1
    var dl = sqrtSafe(dx * dx + dy * dy + dz * dz)
    if (dl < 0.01) { dx = 0; dy = 0; dz = 1; dl = 1 }
    dx = dx / dl; dy = dy / dl; dz = dz / dl
    var len = info ? num(info.len, 14) : 14
    if (!(len > 1)) len = 14
    if (len > 20) len = 20
    var hits = info ? num(info.hits, 0) : 0
    var ux = -dz, uz = dx
    var ul = sqrtSafe(ux * ux + uz * uz)
    if (ul < 0.001) { ux = 1; uz = 0; ul = 1 }
    ux = ux / ul; uz = uz / ul
    var ex = pp.x + dx * len, ey = eyeY + dy * len, ez = pp.z + dz * len
    var bx = pp.x + dx * 0.8, by = eyeY + dy * 0.8, bz = pp.z + dz * 0.8
    var gy = pp.y + 0.12
    var gx0 = pp.x + dx * 0.9, gz0 = pp.z + dz * 0.9
    var gx1 = pp.x + dx * len, gz1 = pp.z + dz * len
    var k, f, t, a
    castEmblem(p, pp.x, pp.y + 0.05, pp.z, 1.9, PAL.pyroGold, PAL.amber, 'diamond')
    // 지면을 가르는 두꺼운 화염 검기 — 지면 중심 백열 + 좌우 화염·진홍 날 + 외곽 잔불
    lineDust(p, gx0, gy, gz0, gx1, gy, gz1, 18, PAL.whiteHot, 1.6, 'END_ROD')
    lineDust(p, gx0 + ux * 0.42, gy + 0.02, gz0 + uz * 0.42, gx1 + ux * 0.42, gy + 0.02, gz1 + uz * 0.42, 16, PAL.pyroOrange, 2.3, 'FLAME')
    lineDust(p, gx0 - ux * 0.42, gy + 0.02, gz0 - uz * 0.42, gx1 - ux * 0.42, gy + 0.02, gz1 - uz * 0.42, 16, PAL.pyroOrange, 2.3, 'FLAME')
    lineDust(p, gx0 + ux * 0.90, gy + 0.03, gz0 + uz * 0.90, gx1 + ux * 0.90, gy + 0.03, gz1 + uz * 0.90, 14, PAL.crimson, 2.0, 'SOUL_FIRE_FLAME')
    lineDust(p, gx0 - ux * 0.90, gy + 0.03, gz0 - uz * 0.90, gx1 - ux * 0.90, gy + 0.03, gz1 - uz * 0.90, 14, PAL.crimson, 2.0, 'SOUL_FIRE_FLAME')
    // 검기 위로 솟는 불기둥 벽 8곳
    for (k = 0; k < 8; k++) {
      f = (k + 0.5) / 8
      t = 1.0 + (len - 1.0) * f
      a = pp.x + dx * t
      var fz2 = pp.z + dz * t
      dPoint(p, PAL.pyroOrange, a, pp.y + 0.35, fz2, 1.9, 'FLAME')
      dPoint(p, PAL.pyroGold, a, pp.y + 0.85, fz2, 1.5, 'FLAME')
      dPoint(p, PAL.whiteHot, a, pp.y + 1.35, fz2, 1.2, 'END_ROD')
      if (k % 2 === 0) fxParticle(p, 'FLAME', a, pp.y + 0.7, fz2, 1, 0.25, 0.3, 0.25, 0.04)
    }
    // 시전 휘두름 초승달
    var ang = Math.atan2(dz, dx)
    arcDust(p, pp.x, eyeY - 0.2, pp.z, 2.5, ang - 1.15, ang + 1.15, 13, PAL.pyroOrange, 2.4, 'FLAME', 0.1)
    arcDust(p, pp.x, eyeY - 0.2, pp.z, 2.0, ang - 0.95, ang + 0.95, 10, PAL.whiteHot, 1.3, 'END_ROD', 0.07)
    arcDust(p, pp.x, eyeY - 0.2, pp.z, 3.1, ang - 1.05, ang + 1.05, 11, PAL.pyroGold, 2.2, 'FLAME', 0.12)
    // 끝점 폭발
    spiralDust(p, ex, ey - 0.6, ez, 1.6, 0.3, 1.4, 12, 2.6, PAL.pyroGold, 1.8, 'FLAME', 0)
    burstDust(p, ex, ey - 0.3, ez, 14, 0.2, 1.8, PAL.pyroOrange, PAL.whiteHot, 2.2, 1.2, 'FLAME')
    fxParticle(p, 'SOUL_FIRE_FLAME', ex, ey - 0.2, ez, 4, 0.8, 0.6, 0.8, 0.05)
    fxParticle(p, 'LAVA', ex, ey - 0.8, ez, 4, 0.6, 0.4, 0.6, 0.0)
    fxParticle(p, 'EXPLOSION', ex, ey - 0.3, ez, 1, 0, 0, 0, 0)
    fxParticle(p, 'CRIT', pp.x + dx * 6, pp.y + 1.2, pp.z + dz * 6, 5, 0.6, 0.4, 0.6, 0.12)
    fxParticle(p, 'LARGE_SMOKE', ex, ey - 0.4, ez, 4, 0.8, 0.4, 0.8, 0.03)
    fxParticle(p, 'FIREWORK', ex, ey, ez, 4, 0.7, 0.5, 0.7, 0.06)
    if (hits > 0) fxParticle(p, 'DAMAGE_INDICATOR', ex, ey, ez, 4, 0.6, 0.5, 0.6, 0.15)
    fxSound(p, 'ENTITY_GENERIC_EXPLODE', 1.85, 0.8)
    fxSoundAt(p, 'ENTITY_GENERIC_EXPLODE', 1.0, 0.6, ex, ey, ez)
    fxSound(p, 'ENTITY_BLAZE_SHOOT', 1.3, 0.8)
    fxSound(p, 'ITEM_TRIDENT_RIPTIDE_3', 1.0, 0.7)
    fxSound(p, 'BLOCK_ANVIL_LAND', 0.6, 0.9)
    fxSound(p, 'ENTITY_PLAYER_ATTACK_SWEEP', 1.5, 0.6)
    fxSound(p, 'ITEM_FIRECHARGE_USE', 0.9, 0.65)
    fxFlash(p, { x: ex, y: ey - 1, z: ez }, PAL.pyroOrange, PAL.crimson, 0.15, 240, 2.5, 'ult', VFX_RADIUS)
    shakeNear(p, 1.25, 320, 24)
  }

  // ══════════════════════════════════════════════════════════════
  // 도적
  // ══════════════════════════════════════════════════════════════
  // Lv.10 독날 난무 — 3개 각도가 다른 연타 사선(\) (/) (—) + 독빛 비산
  function fxVenomFlurry(p, phase, info) {
    var vStyle = (info && info.style) ? String(info.style) : ''
    if (vStyle === 'single') {
      // 단도 · 맹독 찌르기 — 대상까지 좁혀지는 녹보라 송곳 나선 + 독침 버스트
      var vPp = posOf(p)
      if (!vPp) return
      var vTx = info ? num(info.x, vPp.x) : vPp.x
      var vTy = info ? num(info.y, vPp.y + 1.05) : vPp.y + 1.05
      var vTz = info ? num(info.z, vPp.z) : vPp.z
      var vSx = vPp.x, vSy = vPp.y + 1.15, vSz = vPp.z
      var vAx = vTx - vSx, vAy = vTy - vSy, vAz = vTz - vSz
      var vDist = sqrtSafe(vAx * vAx + vAy * vAy + vAz * vAz)
      if (vDist < 0.001) { vAx = 0; vAy = 0; vAz = 1; vDist = 1 }
      var vUx = vAx / vDist, vUy = vAy / vDist, vUz = vAz / vDist
      var vHx = -vUz, vHz = vUx
      var vHl = sqrtSafe(vHx * vHx + vHz * vHz)
      if (vHl < 0.001) { vHx = 1; vHz = 0; vHl = 1 }
      vHx = vHx / vHl; vHz = vHz / vHl
      var vVx = vUy * vHz, vVy = vUz * vHx - vUx * vHz, vVz = -vUy * vHx
      castEmblem(p, vPp.x, vPp.y + 0.05, vPp.z, 1.25, PAL.venom, PAL.violet, 'tri')
      lineDust(p, vSx, vSy, vSz, vTx, vTy, vTz, 12, PAL.venom, 2.2, 'SPORE_BLOSSOM_AIR')
      lineDust(p, vSx, vSy, vSz, vTx, vTy, vTz, 10, PAL.violet, 1.6, 'CRIT')
      var vI, vF, vR, vAng, vCx, vCy, vCz, vOffH, vOffV
      for (vI = 0; vI < 18; vI++) {
        vF = vI / 17
        vAng = vF * Math.PI * 2 * 2.6
        vR = 0.72 * (1 - vF) + 0.04
        vCx = vSx + vUx * vDist * vF
        vCy = vSy + vUy * vDist * vF
        vCz = vSz + vUz * vDist * vF
        vOffH = cosSafe(vAng) * vR
        vOffV = sinSafe(vAng) * vR
        dPoint(p, (vI % 2 === 0) ? PAL.venom : PAL.violet,
          vCx + vHx * vOffH + vVx * vOffV, vCy + vVy * vOffV, vCz + vHz * vOffH + vVz * vOffV,
          2.0, (vI % 2 === 0) ? 'SPORE_BLOSSOM_AIR' : 'CRIT')
      }
      ringDust(p, vTx, vTy, vTz, 0.24, 7, PAL.venom, 1.4, 'SPORE_BLOSSOM_AIR', 0.02, 0.3)
      burstDust(p, vTx, vTy, vTz, 12, 0.05, 0.55, PAL.venom, PAL.violet, 1.9, 1.0, 'SPORE_BLOSSOM_AIR')
      fxParticle(p, 'SPORE_BLOSSOM_AIR', vTx, vTy, vTz, 8, 0.35, 0.35, 0.35, 0.02)
      fxParticle(p, 'CRIT', vTx, vTy, vTz, 8, 0.28, 0.3, 0.28, 0.16)
      fxParticle(p, 'PORTAL', vTx, vTy, vTz, 4, 0.25, 0.25, 0.25, 0.08)
      if (info && num(info.hits, 0) > 0) fxParticle(p, 'DAMAGE_INDICATOR', vTx, vTy + 0.1, vTz, 4, 0.25, 0.25, 0.25, 0.08)
      fxSound(p, 'ITEM_TRIDENT_RIPTIDE_2', 0.95, 1.25)
      fxSound(p, 'ENTITY_PLAYER_ATTACK_CRIT', 1.1, 1.05)
      fxSound(p, 'BLOCK_BREWING_STAND_BREW', 0.9, 1.45)
      fxFlash(p, vPp, PAL.venom, PAL.violet, 0.06, 140, 0.8, 'hit', VFX_RADIUS)
      shakeNear(p, 0.4, 150, 0)
      return
    }
    if (vStyle === 'dual') {
      // 쌍도 · 독날 난무 — 4갈래 사선 난무 + 독빛 비산
      var dPp = posOf(p)
      if (!dPp) return
      var dDir = (info && info.dir) ? info.dir : hLook(p)
      var dFx = num(dDir.x, 0), dFz = num(dDir.z, 1)
      var dFl = sqrtSafe(dFx * dFx + dFz * dFz)
      if (dFl < 0.001) { dFx = 0; dFz = 1; dFl = 1 }
      dFx = dFx / dFl; dFz = dFz / dFl
      var dRx = -dFz, dRz = dFx
      var dRange = info ? num(info.range, 4.5) : 4.5
      if (!(dRange > 1)) dRange = 4.5
      var dCy = dPp.y + 1.05
      var dCx = dPp.x + dFx * dRange * 0.62
      var dCz = dPp.z + dFz * dRange * 0.62
      castEmblem(p, dPp.x, dPp.y + 0.05, dPp.z, 1.6, PAL.crimson, PAL.magenta, 'diamond')
      var dI, dF, dSgn, dCol, dCore, dLy, dStep, dOffX, dOffZ
      for (dI = 0; dI < 4; dI++) {
        dSgn = (dI % 2 === 0) ? 1 : -1
        dCol = (dI === 0) ? PAL.crimson : (dI === 1 ? PAL.magenta : (dI === 2 ? PAL.violet : PAL.venom))
        dCore = (dI === 1 || dI === 3) ? PAL.electroWhite : PAL.whiteHot
        for (dStep = 0; dStep <= 10; dStep++) {
          dF = dStep / 10
          dLy = dCy + (0.62 - 1.32 * dF) * dSgn * 0.62 + (dI - 1.5) * 0.10
          dOffX = dRx * (1.55 - 3.0 * dF) * dSgn * 0.72 + dFx * (dF - 0.5) * 0.8
          dOffZ = dRz * (1.55 - 3.0 * dF) * dSgn * 0.72 + dFz * (dF - 0.5) * 0.8
          dPoint(p, dCol, dCx + dOffX, dLy, dCz + dOffZ, 2.0, 'CRIT')
          if (dStep === 2 || dStep === 6) dPoint(p, dCore, dCx + dOffX, dLy, dCz + dOffZ, 1.0, 'END_ROD')
        }
        dLy = dCy + dSgn * 0.28 * (dI - 1.5)
        dPoint(p, dCol, dPp.x + dFx * 0.7 + dRx * dSgn * 0.55, dLy, dPp.z + dFz * 0.7 + dRz * dSgn * 0.55, 1.6, 'CRIT')
        dPoint(p, dCol, dPp.x + dFx * (dRange * 0.92) + dRx * dSgn * 0.95, dLy, dPp.z + dFz * (dRange * 0.92) + dRz * dSgn * 0.95, 1.5, 'CRIT')
      }
      burstDust(p, dCx, dCy, dCz, 12, 0.15, 1.35, PAL.magenta, PAL.venom, 2.0, 1.3, 'CRIT')
      spiralDust(p, dCx, dPp.y + 0.2, dCz, 1.1, 0.25, 1.0, 10, 1.5, PAL.venom, 1.4, 'SPORE_BLOSSOM_AIR', 0)
      fxParticle(p, 'SPORE_BLOSSOM_AIR', dCx, dCy, dCz, 8, 0.9, 0.5, 0.9, 0.02)
      fxParticle(p, 'CRIT', dCx, dCy, dCz, 6, 0.7, 0.4, 0.7, 0.16)
      if (info && num(info.hits, 0) > 0) fxParticle(p, 'DAMAGE_INDICATOR', dCx, dCy + 0.2, dCz, 4, 0.4, 0.4, 0.4, 0.1)
      fxSound(p, 'ENTITY_PLAYER_ATTACK_SWEEP', 1.5, 1.0)
      fxSound(p, 'ENTITY_PLAYER_ATTACK_SWEEP', 1.25, 1.25)
      fxSound(p, 'ITEM_TRIDENT_RIPTIDE_3', 0.85, 1.1)
      fxSound(p, 'BLOCK_BREWING_STAND_BREW', 0.9, 1.3)
      fxFlash(p, dPp, PAL.magenta, PAL.venom, 0.06, 140, 0.9, 'hit', VFX_RADIUS)
      shakeNear(p, 0.45, 150, 0)
      return
    }
    var pp = posOf(p)
    if (!pp) return
    var dir = (info && info.dir) ? info.dir : hLook(p)
    var fx0 = num(dir.x, 0), fz0 = num(dir.z, 1)
    var fl = sqrtSafe(fx0 * fx0 + fz0 * fz0)
    if (fl < 0.001) { fx0 = 0; fz0 = 1; fl = 1 }
    fx0 = fx0 / fl; fz0 = fz0 / fl
    var rx = -fz0, rz = fx0
    var range = info ? num(info.range, 4.5) : 4.5
    if (!(range > 1)) range = 4.5
    var hits = info ? num(info.hits, 0) : 0
    var cy = pp.y + 1.05
    var cx = pp.x + fx0 * range * 0.62
    var cz = pp.z + fz0 * range * 0.62
    var i, f, lx, ly, lz
    castEmblem(p, pp.x, pp.y + 0.05, pp.z, 1.6, PAL.crimson, PAL.magenta, 'diamond')
    // 사선 A — 오른쪽 위 → 왼쪽 아래 (\) · 진홍 + 백열 코어
    for (i = 0; i < 11; i++) {
      f = i / 10
      lx = cx + rx * (1.35 - 2.60 * f) + fx0 * (-0.25 + 1.0 * f)
      ly = cy + 0.78 - 1.38 * f
      lz = cz + rz * (1.35 - 2.60 * f) + fz0 * (-0.25 + 1.0 * f)
      dPoint(p, PAL.crimson, lx, ly, lz, 2.2, 'CRIT')
      if (i % 3 === 1) dPoint(p, PAL.whiteHot, lx, ly, lz, 1.1, 'END_ROD')
    }
    // 사선 B — 왼쪽 위 → 오른쪽 아래 (/) · 마젠타 + 백자 코어
    for (i = 0; i < 11; i++) {
      f = i / 10
      lx = cx - rx * (1.35 - 2.60 * f) + fx0 * (-0.25 + 1.0 * f)
      ly = cy + 0.78 - 1.38 * f
      lz = cz - rz * (1.35 - 2.60 * f) + fz0 * (-0.25 + 1.0 * f)
      dPoint(p, PAL.magenta, lx, ly, lz, 2.1, 'CRIT')
      if (i % 3 === 1) dPoint(p, PAL.electroWhite, lx, ly, lz, 1.1, 'END_ROD')
    }
    // 사선 C — 수평 쓸기 (—) · 보라 + 독빛 코어
    for (i = 0; i < 11; i++) {
      f = i / 10
      lx = cx + rx * (1.55 - 3.10 * f) + fx0 * 0.35
      lz = cz + rz * (1.55 - 3.10 * f) + fz0 * 0.35
      dPoint(p, PAL.violet, lx, cy - 0.06 + 0.12 * f, lz, 2.0, 'CRIT')
      if (i % 3 === 1) dPoint(p, PAL.venom, lx, cy - 0.06 + 0.12 * f, lz, 1.2, 'SPORE_BLOSSOM_AIR')
    }
    // 독빛 비산 + 독 연기
    burstDust(p, cx, cy, cz, 12, 0.15, 1.3, PAL.magenta, PAL.venom, 2.0, 1.3, 'CRIT')
    spiralDust(p, cx, pp.y + 0.2, cz, 1.2, 0.3, 1.0, 12, 1.7, PAL.venom, 1.5, 'SPORE_BLOSSOM_AIR', 0)
    ringDust(p, cx, pp.y + 0.12, cz, 0.9, 10, PAL.venom, 1.6, 'SPORE_BLOSSOM_AIR', 0.03, 0)
    fxParticle(p, 'SPORE_BLOSSOM_AIR', cx, cy, cz, 8, 0.9, 0.5, 0.9, 0.02)
    fxParticle(p, 'CRIT', cx, cy, cz, 6, 0.7, 0.4, 0.7, 0.16)
    fxParticle(p, 'PORTAL', cx, cy, cz, 4, 0.6, 0.4, 0.6, 0.1)
    if (hits > 0) fxParticle(p, 'DAMAGE_INDICATOR', cx, cy + 0.2, cz, 4, 0.4, 0.4, 0.4, 0.1)
    fxSound(p, 'ENTITY_PLAYER_ATTACK_SWEEP', 1.4, 0.95)
    fxSound(p, 'ENTITY_PLAYER_ATTACK_SWEEP', 1.25, 1.15)
    fxSound(p, 'ENTITY_PLAYER_ATTACK_SWEEP', 1.1, 1.35)
    fxSound(p, 'ENTITY_PLAYER_ATTACK_CRIT', 1.0, 1.1)
    fxSound(p, 'BLOCK_BREWING_STAND_BREW', 0.85, 1.35)
    fxFlash(p, pp, PAL.magenta, PAL.crimson, 0.06, 140, 0.9, 'hit', VFX_RADIUS)
    shakeNear(p, 0.45, 150, 0)
  }

  // Lv.20 연막 은신 — 낮게 깔리는 구름 팽창 3단 + 자주빛 잔상 3개
  function fxSmokeVeil(p, phase, info) {
    var smStyle = (info && info.style) ? String(info.style) : ''
    if (smStyle === 'single') {
      // 단도 · 암막 은신 — 짙은 흑연/심연 연기 팽창 (생존·이동 집중)
      var smPp = posOf(p)
      if (!smPp) return
      var smR = info ? num(info.radius, 4) : 4
      if (!(smR > 1)) smR = 4
      castEmblem(p, smPp.x, smPp.y + 0.05, smPp.z, 1.5, PAL.graphite, PAL.abyss, 'diamond')
      ringDust(p, smPp.x, smPp.y + 0.30, smPp.z, smR * 0.35, 12, PAL.graphite, 2.6, 'LARGE_SMOKE', 0.03, 0)
      ringDust(p, smPp.x, smPp.y + 0.65, smPp.z, smR * 0.62, 14, PAL.abyss, 2.4, 'SMOKE', 0.05, 0.3)
      ringDust(p, smPp.x, smPp.y + 1.00, smPp.z, smR * 0.88, 16, PAL.violetDeep, 2.1, 'LARGE_SMOKE', 0.06, 0.6)
      ringDust(p, smPp.x, smPp.y + 0.12, smPp.z, smR * 0.50, 10, PAL.violetDeep, 1.6, 'PORTAL', 0.02, 0.2)
      spiralDust(p, smPp.x, smPp.y + 0.15, smPp.z, smR * 0.55, smR * 0.15, 1.2, 12, 1.2, PAL.graphite, 2.5, 'SMOKE', 0)
      fxParticle(p, 'LARGE_SMOKE', smPp.x, smPp.y + 0.7, smPp.z, 14, smR * 0.45, 0.35, smR * 0.45, 0.04)
      fxParticle(p, 'SMOKE', smPp.x, smPp.y + 0.35, smPp.z, 16, smR * 0.5, 0.18, smR * 0.5, 0.05)
      fxParticle(p, 'PORTAL', smPp.x, smPp.y + 0.9, smPp.z, 5, 0.45, 0.3, 0.45, 0.12)
      fxSound(p, 'BLOCK_FIRE_EXTINGUISH', 1.25, 0.65)
      fxSound(p, 'ENTITY_ILLUSIONER_MIRROR_MOVE', 0.95, 0.8)
      fxSound(p, 'ENTITY_ENDERMAN_TELEPORT', 0.6, 1.0)
      fxFlash(p, smPp, PAL.abyss, PAL.violetDeep, 0.07, 170, 1.0, 'soft', VFX_RADIUS)
      shakeNear(p, 0.45, 160, 0)
      return
    }
    if (smStyle === 'dual') {
      // 쌍도 · 질풍 광기 — 얇은 자주빛 연무 + 쌍날 스파크 오라 (공속·연타 집중)
      var dSmPp = posOf(p)
      if (!dSmPp) return
      var dSmR = info ? num(info.radius, 4) : 4
      if (!(dSmR > 1)) dSmR = 4
      var dSmCy = dSmPp.y + 1.0
      castEmblem(p, dSmPp.x, dSmPp.y + 0.05, dSmPp.z, 1.35, PAL.magenta, PAL.electroViolet, 'hex')
      ringDust(p, dSmPp.x, dSmPp.y + 0.35, dSmPp.z, dSmR * 0.55, 14, PAL.magenta, 1.8, 'PORTAL', 0.02, 0)
      ringDust(p, dSmPp.x, dSmPp.y + 0.75, dSmPp.z, dSmR * 0.78, 16, PAL.violet, 1.6, 'CLOUD', 0.03, 0.4)
      arcDust(p, dSmPp.x, dSmCy, dSmPp.z, 1.25, -0.9, 0.9, 12, PAL.electroViolet, 2.0, 'ELECTRIC_SPARK', 0.18, 0)
      arcDust(p, dSmPp.x, dSmCy, dSmPp.z, 1.25, Math.PI - 0.9, Math.PI + 0.9, 12, PAL.magenta, 2.0, 'ELECTRIC_SPARK', -0.18, 0)
      arcDust(p, dSmPp.x, dSmCy + 0.25, dSmPp.z, 0.95, 0.4, 2.2, 8, PAL.electroWhite, 1.2, 'END_ROD', 0.1, 0)
      arcDust(p, dSmPp.x, dSmCy - 0.25, dSmPp.z, 0.95, Math.PI + 0.4, Math.PI + 2.2, 8, PAL.electroWhite, 1.2, 'END_ROD', -0.1, 0)
      burstDust(p, dSmPp.x, dSmCy, dSmPp.z, 10, 0.08, 0.65, PAL.magenta, PAL.electroWhite, 1.7, 0.9, 'ELECTRIC_SPARK')
      fxParticle(p, 'ELECTRIC_SPARK', dSmPp.x, dSmCy, dSmPp.z, 12, 0.6, 0.5, 0.6, 0.12)
      fxParticle(p, 'SWEEP_ATTACK', dSmPp.x, dSmCy, dSmPp.z, 2, 0.7, 0.15, 0.7, 0.02)
      fxSound(p, 'ENTITY_PLAYER_ATTACK_SWEEP', 1.25, 1.35)
      fxSound(p, 'ITEM_TRIDENT_RIPTIDE_2', 0.75, 1.35)
      fxSound(p, 'BLOCK_AMETHYST_BLOCK_CHIME', 0.8, 1.5)
      fxFlash(p, dSmPp, PAL.magenta, PAL.electroViolet, 0.06, 160, 0.9, 'soft', VFX_RADIUS)
      shakeNear(p, 0.4, 150, 0)
      return
    }
    var pp = posOf(p)
    if (!pp) return
    var r = info ? num(info.radius, 4) : 4
    if (!(r > 1)) r = 4
    var i, a, gx, gz
    castEmblem(p, pp.x, pp.y + 0.05, pp.z, 1.7, PAL.graphite, PAL.violet, 'diamond')
    // 낮게 깔리는 구름 팽창 — 높이 0.25/0.5/0.75의 평평한 세 겹
    ringDust(p, pp.x, pp.y + 0.25, pp.z, r * 0.35, 12, PAL.graphite, 2.4, 'LARGE_SMOKE', 0.03, 0)
    ringDust(p, pp.x, pp.y + 0.50, pp.z, r * 0.68, 14, PAL.graphite, 2.3, 'SMOKE', 0.04, 0.3)
    ringDust(p, pp.x, pp.y + 0.75, pp.z, r * 0.95, 16, PAL.violetDeep, 2.0, 'CLOUD', 0.05, 0.6)
    // 바닥 연무 (거의 수평)
    fxParticle(p, 'LARGE_SMOKE', pp.x, pp.y + 0.35, pp.z, 10, r * 0.5, 0.06, r * 0.5, 0.04)
    fxParticle(p, 'SMOKE', pp.x, pp.y + 0.45, pp.z, 12, r * 0.55, 0.08, r * 0.55, 0.05)
    fxParticle(p, 'CLOUD', pp.x, pp.y + 0.55, pp.z, 6, r * 0.5, 0.05, r * 0.5, 0.03)
    // 잔상 — 사방에 남는 자주빛 사람 형상 3개
    for (i = 0; i < 3; i++) {
      a = i * Math.PI * 2 / 3 + 0.5
      gx = pp.x + cosSafe(a) * r * 0.55
      gz = pp.z + sinSafe(a) * r * 0.55
      dPoint(p, PAL.violet, gx, pp.y + 0.25, gz, 1.9, 'PORTAL')
      dPoint(p, PAL.violet, gx, pp.y + 0.75, gz, 1.9, 'PORTAL')
      dPoint(p, PAL.violet, gx, pp.y + 1.2, gz, 1.9, 'PORTAL')
      dPoint(p, PAL.graphite, gx, pp.y + 1.62, gz, 2.0, 'SMOKE')
      dPoint(p, PAL.magenta, gx - 0.28, pp.y + 1.15, gz, 1.4, 'PORTAL')
      dPoint(p, PAL.magenta, gx + 0.28, pp.y + 1.15, gz, 1.4, 'PORTAL')
      dPoint(p, PAL.violetDeep, gx, pp.y + 1.9, gz, 1.3, 'END_ROD')
    }
    burstDust(p, pp.x, pp.y + 0.55, pp.z, 10, 0.15, r * 0.55, PAL.graphite, PAL.violet, 2.3, 1.3, 'SMOKE')
    fxParticle(p, 'PORTAL', pp.x, pp.y + 0.8, pp.z, 5, 0.6, 0.4, 0.6, 0.18)
    fxParticle(p, 'REVERSE_PORTAL', pp.x, pp.y + 0.8, pp.z, 3, 0.5, 0.3, 0.5, 0.04)
    fxParticle(p, 'END_ROD', pp.x, pp.y + 1.1, pp.z, 4, 0.4, 0.3, 0.4, 0.02)
    fxSound(p, 'ENTITY_ILLUSIONER_MIRROR_MOVE', 1.0, 0.85)
    fxSound(p, 'BLOCK_FIRE_EXTINGUISH', 1.2, 0.7)
    fxSound(p, 'ENTITY_PLAYER_ATTACK_SWEEP', 0.8, 1.15)
    fxSound(p, 'BLOCK_AMETHYST_BLOCK_CHIME', 0.7, 1.25)
    fxSound(p, 'ENTITY_ENDERMAN_TELEPORT', 0.55, 1.15)
    fxFlash(p, pp, PAL.violet, PAL.graphite, 0.07, 170, 1.0, 'soft', VFX_RADIUS)
    shakeNear(p, 0.5, 160, 0)
  }

  // Lv.30 심연의 처형 (궁극기) — 거대 역X자 + 바닥 심연 균열 6갈래 + 짧은 암전 비네트
  function fxAbyssExec(p, phase, info) {
    var abStyle = (info && info.style) ? String(info.style) : ''
    if (abStyle === 'single' || abStyle === 'dual') {
      var abPp = posOf(p)
      if (!abPp) return
      var abX = info ? num(info.x, abPp.x) : abPp.x
      var abY = info ? num(info.y, abPp.y) : abPp.y
      var abZ = info ? num(info.z, abPp.z) : abPp.z
      var abCy = abY + 1.05
      var abHits = info ? num(info.hits, 0) : 0
      var abMoved = info ? num(info.moved, 0) : 0
      var abI, abK, abAng, abLen, abOx, abOz
      if (abStyle === 'single') {
        // 단도 · 심연의 단죄 — 세로 균열 + 역삼각 섬광 (단일 처형)
        castEmblem(p, abX, abY + 0.05, abZ, 1.05, PAL.crimson, PAL.violet, 'tri')
        // 세로 균열 — 심연 외곽 + 진홍/백열 코어 + 지그재그 잔금
        lineDust(p, abX, abY - 0.45, abZ, abX, abY + 3.55, abZ, 20, PAL.abyss, 2.9, 'PORTAL')
        lineDust(p, abX, abY + 0.05, abZ, abX, abY + 3.15, abZ, 16, PAL.crimson, 2.3, 'CRIT')
        lineDust(p, abX, abY + 0.55, abZ, abX, abY + 2.65, abZ, 12, PAL.whiteHot, 1.2, 'END_ROD')
        for (abI = 0; abI < 6; abI++) {
          abOx = (abI % 2 === 0) ? 0.18 : -0.14
          abOz = (abI % 3 === 0) ? 0.12 : -0.10
          dPoint(p, PAL.violet, abX + abOx, abY + 0.35 + abI * 0.52, abZ + abOz, 2.0, 'PORTAL')
        }
        // 역삼각 섬광 — 위쪽 수평선 + 아래 꼭짓점
        lineDust(p, abX - 1.15, abCy + 0.88, abZ, abX + 1.15, abCy + 0.88, abZ, 12, PAL.crimson, 2.4, 'CRIT')
        lineDust(p, abX - 1.15, abCy + 0.88, abZ, abX, abCy - 1.15, abZ, 11, PAL.violet, 2.2, 'CRIT')
        lineDust(p, abX + 1.15, abCy + 0.88, abZ, abX, abCy - 1.15, abZ, 11, PAL.magenta, 2.2, 'CRIT')
        lineDust(p, abX - 0.78, abCy + 0.64, abZ, abX + 0.78, abCy + 0.64, abZ, 8, PAL.electroWhite, 1.1, 'END_ROD')
        lineDust(p, abX - 0.78, abCy + 0.64, abZ, abX, abCy - 0.72, abZ, 8, PAL.whiteHot, 1.15, 'END_ROD')
        lineDust(p, abX + 0.78, abCy + 0.64, abZ, abX, abCy - 0.72, abZ, 8, PAL.electroWhite, 1.15, 'END_ROD')
        ringDust(p, abX, abCy, abZ, 0.62, 10, PAL.crimson, 1.7, 'CRIT', 0.03, 0.2)
        ringDust(p, abX, abY + 0.10, abZ, 1.15, 12, PAL.abyss, 1.9, 'PORTAL', 0.04, 0.6)
        if (abMoved) {
          var abFx0 = info ? num(info.fromX, abX) : abX
          var abFz0 = info ? num(info.fromZ, abZ) : abZ
          lineDust(p, abFx0, abCy, abFz0, abX, abCy, abZ, 8, PAL.violetDeep, 2.0, 'PORTAL')
        }
        burstDust(p, abX, abCy, abZ, 12, 0.08, 0.72, PAL.crimson, PAL.whiteHot, 2.2, 1.1, 'CRIT')
        fxParticle(p, 'CRIT', abX, abCy, abZ, 9, 0.35, 0.8, 0.35, 0.2)
        fxParticle(p, 'ENCHANTED_HIT', abX, abCy, abZ, 5, 0.28, 0.5, 0.28, 0.14)
        fxParticle(p, 'PORTAL', abX, abCy, abZ, 6, 0.35, 0.6, 0.35, 0.12)
        fxParticle(p, 'REVERSE_PORTAL', abX, abCy, abZ, 4, 0.3, 0.45, 0.3, 0.05)
        fxParticle(p, 'FLASH', abX, abCy + 0.4, abZ, 1, 0, 0, 0, 0)
        fxSoundAt(p, 'ENTITY_PLAYER_ATTACK_STRONG', 1.35, 0.82, abX, abCy, abZ)
        fxSoundAt(p, 'ENTITY_PLAYER_ATTACK_CRIT', 1.45, 0.82, abX, abCy, abZ)
        fxSoundAt(p, 'BLOCK_ANVIL_LAND', 0.65, 1.05, abX, abCy, abZ)
        fxSoundAt(p, 'ENTITY_ILLUSIONER_MIRROR_MOVE', 0.95, 1.05, abX, abCy, abZ)
        fxSoundAt(p, 'ENTITY_ENDERMAN_TELEPORT', 0.75, 1.2, abX, abCy, abZ)
        fxFlash(p, { x: abX, y: abCy - 1, z: abZ }, PAL.abyss, PAL.crimson, 0.16, 260, 2.5, 'ult', VFX_RADIUS)
        shakeNear(p, 1.25, 300, 24)
        if (abHits > 0) fxParticle(p, 'DAMAGE_INDICATOR', abX, abCy + 0.35, abZ, 4, 0.3, 0.4, 0.3, 0.1)
        return
      }
      // 쌍도 · 심연의 쌍처형 — 3중 거대 X자 교차 폭격 + 비네트
      var abR = info ? num(info.radius, 2.3) : 2.3
      if (!(abR > 0.5)) abR = 2.3
      castEmblem(p, abX, abY + 0.05, abZ, abR * 0.95, PAL.magenta, PAL.violet, 'diamond')
      for (abK = 0; abK < 3; abK++) {
        abAng = 0.68 + (abK - 1) * 0.22
        abLen = 2.15 + abK * 0.32
        var abDx = cosSafe(abAng), abDz = sinSafe(abAng)
        var abLayY = abCy + (abK - 1) * 0.34
        lineDust(p, abX - abDx * abLen, abLayY - abDz * abLen * 0.72, abZ - abDz * abLen, abX + abDx * abLen, abLayY + abDz * abLen * 0.72, abZ + abDz * abLen, 13, (abK === 0) ? PAL.crimson : (abK === 1 ? PAL.magenta : PAL.violet), 2.6, 'CRIT')
        lineDust(p, abX - abDx * abLen, abLayY + abDz * abLen * 0.72, abZ - abDz * abLen, abX + abDx * abLen, abLayY - abDz * abLen * 0.72, abZ + abDz * abLen, 13, (abK === 0) ? PAL.magenta : (abK === 1 ? PAL.violet : PAL.crimson), 2.5, 'CRIT')
        lineDust(p, abX - abDx * abLen * 0.86, abLayY - abDz * abLen * 0.62, abZ - abDz * abLen * 0.86, abX + abDx * abLen * 0.86, abLayY + abDz * abLen * 0.62, abZ + abDz * abLen * 0.86, 9, (abK === 1) ? PAL.electroWhite : PAL.whiteHot, 1.15, 'END_ROD')
        lineDust(p, abX - abDx * abLen * 0.86, abLayY + abDz * abLen * 0.62, abZ - abDz * abLen * 0.86, abX + abDx * abLen * 0.86, abLayY - abDz * abLen * 0.62, abZ + abDz * abLen * 0.86, 9, (abK === 1) ? PAL.electroWhite : PAL.whiteHot, 1.15, 'END_ROD')
      }
      // 바닥 X자 폭격선 + 3겹 충격 링
      lineDust(p, abX - abR * 1.35, abY + 0.10, abZ - abR * 1.35, abX + abR * 1.35, abY + 0.10, abZ + abR * 1.35, 12, PAL.crimson, 2.2, 'CRIT')
      lineDust(p, abX - abR * 1.35, abY + 0.10, abZ + abR * 1.35, abX + abR * 1.35, abY + 0.10, abZ - abR * 1.35, 12, PAL.violet, 2.2, 'CRIT')
      ringDust(p, abX, abCy, abZ, abR * 0.60, 10, PAL.magenta, 1.9, 'PORTAL', 0.04, 0.2)
      ringDust(p, abX, abCy, abZ, abR * 0.95, 14, PAL.crimson, 2.1, 'CRIT', 0.05, 0.5)
      ringDust(p, abX, abY + 0.10, abZ, abR * 1.20, 16, PAL.violet, 1.8, 'REVERSE_PORTAL', 0.04, 0.8)
      if (abMoved) {
        var abFx1 = info ? num(info.fromX, abX) : abX
        var abFz1 = info ? num(info.fromZ, abZ) : abZ
        lineDust(p, abFx1, abCy, abFz1, abX, abCy, abZ, 8, PAL.violetDeep, 2.0, 'PORTAL')
      }
      burstDust(p, abX, abCy, abZ, 16, 0.12, abR * 0.85, PAL.magenta, PAL.electroWhite, 2.3, 1.2, 'CRIT')
      rayBurst(p, abX, abCy, abZ, 8, abR * 0.3, abR * 1.15, PAL.violet, 1.8, 'CRIT', 0.39)
      fxParticle(p, 'CRIT', abX, abCy, abZ, 10, 0.65, 0.65, 0.65, 0.2)
      fxParticle(p, 'ENCHANTED_HIT', abX, abCy, abZ, 6, 0.5, 0.55, 0.5, 0.14)
      fxParticle(p, 'PORTAL', abX, abCy, abZ, 7, 0.5, 0.6, 0.5, 0.14)
      fxParticle(p, 'REVERSE_PORTAL', abX, abCy, abZ, 4, 0.45, 0.5, 0.45, 0.05)
      fxParticle(p, 'FLASH', abX, abCy + 0.4, abZ, 1, 0, 0, 0, 0)
      fxSoundAt(p, 'ENTITY_PLAYER_ATTACK_STRONG', 1.35, 0.9, abX, abCy, abZ)
      fxSoundAt(p, 'ENTITY_PLAYER_ATTACK_CRIT', 1.4, 0.85, abX, abCy, abZ)
      fxSoundAt(p, 'ENTITY_PLAYER_ATTACK_CRIT', 1.15, 1.15, abX, abCy, abZ)
      fxSoundAt(p, 'ENTITY_GENERIC_EXPLODE', 1.15, 0.8, abX, abCy, abZ)
      fxSoundAt(p, 'ENTITY_ILLUSIONER_CAST_SPELL', 0.9, 0.95, abX, abCy, abZ)
      fxSoundAt(p, 'ENTITY_ENDERMAN_TELEPORT', 0.75, 1.25, abX, abCy, abZ)
      fxFlash(p, { x: abX, y: abCy - 1, z: abZ }, PAL.magenta, PAL.crimson, 0.16, 260, 2.5, 'ult', VFX_RADIUS)
      shakeNear(p, 1.3, 320, 24)
      if (abHits > 0) fxParticle(p, 'SWEEP_ATTACK', abX, abCy, abZ, 2, 1.2, 0.3, 1.2, 0.02)
      return
    }
    var pp = posOf(p)
    if (!pp) return
    var x = info ? num(info.x, pp.x) : pp.x
    var y = info ? num(info.y, pp.y) : pp.y
    var z = info ? num(info.z, pp.z) : pp.z
    var r = info ? num(info.radius, 2.3) : 2.3
    if (!(r > 0.5)) r = 2.3
    var hits = info ? num(info.hits, 0) : 0
    var moved = info ? num(info.moved, 0) : 0
    var cy = y + 1.05
    var len = 2.6
    var rx = 0.64, rz = 0.77
    var i, k, a, fx0, fz0
    castEmblem(p, x, y + 0.05, z, r * 0.9, PAL.crimson, PAL.violet, 'diamond')
    // 거대 X자 처형 참격 — 1도: 진홍 + 백열 코어
    lineDust(p, x - rx * len, cy - len * 0.72, z - rz * len, x + rx * len, cy + len * 0.72, z + rz * len, 14, PAL.crimson, 2.6, 'CRIT')
    lineDust(p, x - rx * len * 0.86, cy - len * 0.6, z - rz * len * 0.86, x + rx * len * 0.86, cy + len * 0.6, z + rz * len * 0.86, 10, PAL.whiteHot, 1.25, 'END_ROD')
    // 2도: 자주 + 백자 코어
    lineDust(p, x - rx * len, cy + len * 0.72, z - rz * len, x + rx * len, cy - len * 0.72, z + rz * len, 14, PAL.magenta, 2.5, 'CRIT')
    lineDust(p, x - rx * len * 0.86, cy + len * 0.6, z - rz * len * 0.86, x + rx * len * 0.86, cy - len * 0.6, z + rz * len * 0.86, 10, PAL.electroWhite, 1.25, 'END_ROD')
    // 역X자 — 반대 기울기로 겹쳐 그리는 짧은 보라 X (앞쪽으로 살짝 띄움)
    lineDust(p, x - rx * len * 0.7 + 0.45, cy - len * 0.55 + 0.35, z - rz * len * 0.7, x + rx * len * 0.7 + 0.45, cy + len * 0.55 + 0.35, z + rz * len * 0.7, 10, PAL.violet, 2.0, 'PORTAL')
    lineDust(p, x - rx * len * 0.7 + 0.45, cy + len * 0.55 - 0.35, z - rz * len * 0.7, x + rx * len * 0.7 + 0.45, cy - len * 0.55 - 0.35, z + rz * len * 0.7, 10, PAL.abyss, 2.0, 'PORTAL')
    // 심연 가로 베기 — 진홍 보라 수평선
    lineDust(p, x - len * 1.15, cy, z, x + len * 1.15, cy, z, 12, PAL.violet, 2.2, 'CRIT')
    lineDust(p, x - len * 0.9, cy, z, x + len * 0.9, cy, z, 8, PAL.abyss, 1.5, 'PORTAL')
    // 바닥 심연 균열 6갈래 (지그재그)
    for (k = 0; k < 6; k++) {
      a = k * Math.PI * 2 / 6 + 0.28
      crackLineDust(p, x, y + 0.09, z, a, r * 0.25, r * 1.35, 4, 0.28, (k % 2 === 0) ? PAL.abyss : PAL.violetDeep, 2.1, 'PORTAL')
    }
    for (k = 0; k < 3; k++) {
      a = k * Math.PI * 2 / 3 + 0.8
      crackLineDust(p, x, y + 0.12, z, a, r * 0.12, r * 0.8, 4, 0.15, PAL.magenta, 1.3, 'REVERSE_PORTAL')
    }
    // 심연 기둥 + 잔상
    spiralDust(p, x, y + 0.2, z, r * 0.55, 0.2, 1.2, 10, 2.4, PAL.violetDeep, 2.0, 'PORTAL', 0)
    if (moved) {
      fx0 = info ? num(info.fromX, x) : x
      fz0 = info ? num(info.fromZ, z) : z
      lineDust(p, fx0, cy, fz0, x, cy, z, 8, PAL.violetDeep, 2.0, 'PORTAL')
    }
    burstDust(p, x, cy, z, 14, 0.12, r * 0.75, PAL.magenta, PAL.whiteHot, 2.3, 1.2, 'CRIT')
    rayBurst(p, x, cy, z, 6, r * 0.3, r * 1.15, PAL.crimson, 1.8, 'CRIT', 0.3)
    fxParticle(p, 'CRIT', x, cy, z, 9, 0.7, 0.7, 0.7, 0.22)
    fxParticle(p, 'ENCHANTED_HIT', x, cy, z, 6, 0.5, 0.6, 0.5, 0.15)
    fxParticle(p, 'PORTAL', x, cy, z, 7, 0.5, 0.6, 0.5, 0.15)
    fxParticle(p, 'REVERSE_PORTAL', x, cy, z, 4, 0.45, 0.5, 0.45, 0.05)
    fxParticle(p, 'DAMAGE_INDICATOR', x, cy + 0.3, z, 4, 0.4, 0.5, 0.4, 0.12)
    fxParticle(p, 'FLASH', x, cy + 0.4, z, 1, 0, 0, 0, 0)
    fxSoundAt(p, 'ENTITY_PLAYER_ATTACK_STRONG', 1.3, 0.9, x, cy, z)
    fxSoundAt(p, 'ENTITY_PLAYER_ATTACK_CRIT', 1.4, 0.8, x, cy, z)
    fxSoundAt(p, 'ENTITY_ILLUSIONER_MIRROR_MOVE', 0.95, 1.1, x, cy, z)
    fxSoundAt(p, 'ENTITY_ILLUSIONER_CAST_SPELL', 0.9, 0.9, x, cy, z)
    fxSoundAt(p, 'ENTITY_GENERIC_EXPLODE', 1.1, 0.75, x, cy, z)
    fxSoundAt(p, 'BLOCK_ANVIL_LAND', 0.6, 1.05, x, cy, z)
    fxSoundAt(p, 'ENTITY_ENDERMAN_TELEPORT', 0.75, 1.2, x, cy, z)
    // 암전 느낌 비네트 — 짙은 자색 (알파 상한 0.16 유지) + 260ms + 최대 줌 2.5
    fxFlash(p, { x: x, y: cy - 1, z: z }, PAL.abyss, PAL.violetDeep, 0.16, 260, 2.5, 'ult', VFX_RADIUS)
    shakeNear(p, 1.2, 300, 24)
    if (hits > 0) fxParticle(p, 'SWEEP_ATTACK', x, cy, z, 2, 1.2, 0.3, 1.2, 0.02)
  }

  // ══════════════════════════════════════════════════════════════
  // 궁수
  // ══════════════════════════════════════════════════════════════
  // Lv.10 단궁 · 돌풍 화살비 / 장궁 · 유성 강하
  //   · 단궁(shortbow): 넓은 범위에 3파도로 쏟아지는 민트 화살 줄기 + 바람 소용돌이
  //   · 장궁(longbow): 단일 지점에 수직으로 내리꽂히는 별빛 관통 포격
  //   · style 없음(예전 호출): 기존 질풍 화살비 그대로
  function fxGaleRain(p, phase, info) {
    var pp = posOf(p)
    if (!pp) return
    var x = info ? num(info.x, pp.x) : pp.x
    var y = info ? num(info.y, pp.y) : pp.y
    var z = info ? num(info.z, pp.z) : pp.z
    var r = info ? num(info.radius, 4) : 4
    if (!(r > 1)) r = 4
    var hits = info ? num(info.hits, 0) : 0
    var grStyle = (info && info.style) ? String(info.style) : ''
    var i, k, a, rad, ax, az, hh, col
    if (grStyle === 'shortbow') {
      castEmblem(p, x, y + 0.05, z, r * 0.8, PAL.mint, PAL.emerald, 'diamond')
      var gw = Math.max(2, Math.floor(info ? num(info.waves, 3) : 3))
      var wi, wk, wj, wa, wrad, wax, waz, wh, wcol
      for (wi = 0; wi < gw; wi++) {
        for (wk = 0; wk < 9; wk++) {
          wa = wk * 2.399 + wi * 0.7 + 0.3
          wrad = r * 0.82 * sqrtSafe((wk + 0.5 + wi * 0.4) / 10)
          wax = x + cosSafe(wa) * wrad
          waz = z + sinSafe(wa) * wrad
          for (wj = 0; wj < 3; wj++) {
            wh = 7.0 - wi * 1.4 - wj * 1.6
            wcol = (wj === 0) ? PAL.mint : ((wj === 1) ? PAL.emerald : PAL.teal)
            dPoint(p, wcol, wax, y + wh, waz, (wj === 2 ? 1.7 : 1.4), (wj === 2 ? 'CRIT' : 'END_ROD'))
          }
          if (wk % 3 === 0) dPoint(p, PAL.gold, wax, y + 0.35, waz, 1.5, 'FIREWORK')
        }
      }
      spiralDust(p, x, y + 0.15, z, r * 0.95, r * 0.18, 1.6, 20, 3.0, PAL.mint, 2.0, 'CLOUD', 0)
      spiralDust(p, x, y + 0.2, z, r * 0.7, r * 0.12, 1.2, 14, 2.4, PAL.teal, 1.6, 'END_ROD', 1.6)
      ringDust(p, x, y + 0.08, z, r * 0.35, 8, PAL.mint, 1.7, 'CLOUD', 0.02, 0)
      ringDust(p, x, y + 0.10, z, r * 0.68, 12, PAL.emerald, 1.9, 'CRIT', 0.03, 0.3)
      ringDust(p, x, y + 0.12, z, r * 0.98, 16, PAL.mint, 2.0, 'END_ROD', 0.04, 0.6)
      burstDust(p, x, y + 0.5, z, 10, 0.15, r * 0.6, PAL.emerald, PAL.mint, 1.9, 1.1, 'CRIT')
      fxParticle(p, 'CLOUD', x, y + 0.35, z, 6, r * 0.5, 0.1, r * 0.5, 0.04)
      fxParticle(p, 'CRIT', x, y + 1.0, z, 6, r * 0.4, 0.5, r * 0.4, 0.12)
      if (hits > 0) fxParticle(p, 'SWEEP_ATTACK', x, y + 0.9, z, 2, r * 0.35, 0.2, r * 0.35, 0.02)
      fxSoundAt(p, 'ENTITY_ARROW_SHOOT', 1.35, 1.4, x, y + 1, z)
      fxSoundAt(p, 'ENTITY_ARROW_SHOOT', 1.15, 1.6, x, y + 1, z)
      fxSoundAt(p, 'ENTITY_ARROW_SHOOT', 0.95, 1.2, x, y + 1, z)
      fxSoundAt(p, 'ITEM_TRIDENT_RIPTIDE_1', 0.75, 1.3, x, y + 1, z)
      fxSoundAt(p, 'BLOCK_AMETHYST_BLOCK_CHIME', 0.65, 1.6, x, y + 1, z)
      fxSoundAt(p, 'FIREWORK_ROCKET_TWINKLE', 0.6, 1.35, x, y + 1, z)
      fxFlash(p, { x: x, y: y, z: z }, PAL.mint, PAL.emerald, 0.06, 150, 1.0, 'hit', VFX_RADIUS)
      shakeNear(p, 0.5, 170, 0)
      return
    }
    if (grStyle === 'longbow') {
      castEmblem(p, x, y + 0.05, z, r * 0.8, PAL.gold, PAL.teal, 'diamond')
      var gi, gj, gf, gy, ga, grad
      for (gi = 0; gi < 14; gi++) {
        gf = gi / 13
        gy = y + 12.0 - gf * 12.0
        dPoint(p, (gi % 3 === 0 ? PAL.white : (gi % 3 === 1 ? PAL.gold : PAL.teal)), x, gy, z, (gi > 9 ? 2.3 : 1.6), 'END_ROD')
      }
      for (gj = 0; gj < 6; gj++) {
        ga = gj * Math.PI * 2 / 6 + 0.2
        grad = 0.35 + (gj % 2) * 0.25
        dPoint(p, PAL.mint, x + cosSafe(ga) * grad, y + 2.6 + gj * 1.4, z + sinSafe(ga) * grad, 1.3, 'END_ROD')
      }
      starDust(p, x, y + 0.15, z, r * 0.72, 6, PAL.gold, 1.7, 'FIREWORK', 0.2)
      starDust(p, x, y + 0.2, z, r * 0.42, 4, PAL.white, 1.3, 'END_ROD', 0.05)
      ringDust(p, x, y + 0.10, z, r * 0.4, 10, PAL.white, 1.6, 'END_ROD', 0.02, 0)
      ringDust(p, x, y + 0.12, z, r * 0.75, 12, PAL.gold, 2.0, 'CRIT', 0.04, 0.3)
      ringDust(p, x, y + 0.15, z, r * 1.0, 14, PAL.teal, 2.0, 'CRIT', 0.05, 0.6)
      burstDust(p, x, y + 0.4, z, 12, 0.1, r * 0.75, PAL.teal, PAL.whiteHot, 2.2, 1.2, 'CRIT')
      fxParticle(p, 'END_ROD', x, y + 1.0, z, 8, 0.35, 0.5, 0.35, 0.04)
      fxParticle(p, 'FIREWORK', x, y + 0.8, z, 7, 0.4, 0.4, 0.4, 0.05)
      fxParticle(p, 'CRIT', x, y + 0.8, z, 6, 0.35, 0.35, 0.35, 0.12)
      if (hits > 0) fxParticle(p, 'SWEEP_ATTACK', x, y + 0.5, z, 2, r * 0.35, 0.15, r * 0.35, 0.02)
      fxSoundAt(p, 'ITEM_TRIDENT_RIPTIDE_2', 0.95, 1.15, x, y + 1, z)
      fxSoundAt(p, 'ENTITY_GENERIC_EXPLODE', 0.95, 1.35, x, y, z)
      fxSoundAt(p, 'BLOCK_ANVIL_LAND', 0.7, 1.3, x, y, z)
      fxSoundAt(p, 'BLOCK_AMETHYST_BLOCK_CHIME', 0.6, 1.25, x, y, z)
      fxFlash(p, { x: x, y: y, z: z }, PAL.gold, PAL.teal, 0.06, 150, 1.0, 'hit', VFX_RADIUS)
      shakeNear(p, 0.7, 200, 0)
      return
    }
    castEmblem(p, x, y + 0.05, z, r * 0.78, PAL.teal, PAL.mint, 'diamond')
    // 하늘 → 지면 수직 빗줄기 14줄 (위 청록 → 아래 금빛 촉)
    for (i = 0; i < 14; i++) {
      a = i * 2.399 + 0.4
      rad = r * 0.78 * sqrtSafe((i + 0.5) / 14)
      ax = x + cosSafe(a) * rad
      az = z + sinSafe(a) * rad
      for (k = 0; k < 5; k++) {
        hh = 6.6 - k * 1.5
        col = (k === 0) ? PAL.teal : (k < 3 ? PAL.emerald : (k === 3 ? PAL.mint : PAL.gold))
        dPoint(p, col, ax, y + hh, az, (k === 4 ? 1.6 : 1.9), (k === 4 ? 'FIREWORK' : 'CRIT'))
      }
    }
    // 지면 파문 — 동심 파문 4겹
    ringDust(p, x, y + 0.08, z, r * 0.25, 8, PAL.teal, 1.7, 'CLOUD', 0.02, 0)
    ringDust(p, x, y + 0.10, z, r * 0.50, 10, PAL.emerald, 1.9, 'CRIT', 0.03, 0.3)
    ringDust(p, x, y + 0.12, z, r * 0.75, 12, PAL.mint, 1.7, 'END_ROD', 0.03, 0.6)
    ringDust(p, x, y + 0.15, z, r * 0.95, 16, PAL.emerald, 2.0, 'CRIT', 0.04, 0.9)
    burstDust(p, x, y + 0.5, z, 10, 0.15, r * 0.55, PAL.emerald, PAL.mint, 1.9, 1.1, 'CRIT')
    fxParticle(p, 'CLOUD', x, y + 0.35, z, 6, r * 0.5, 0.1, r * 0.5, 0.04)
    fxParticle(p, 'CRIT', x, y + 1.0, z, 6, r * 0.4, 0.5, r * 0.4, 0.12)
    fxParticle(p, 'END_ROD', x, y + 0.6, z, 5, r * 0.35, 0.25, r * 0.35, 0.02)
    if (hits > 0) fxParticle(p, 'SWEEP_ATTACK', x, y + 0.9, z, 2, r * 0.35, 0.2, r * 0.35, 0.02)
    fxSoundAt(p, 'ENTITY_ARROW_SHOOT', 1.35, 1.25, x, y + 1, z)
    fxSoundAt(p, 'ENTITY_ARROW_SHOOT', 1.15, 1.05, x, y + 1, z)
    fxSoundAt(p, 'ITEM_TRIDENT_RIPTIDE_1', 0.75, 1.3, x, y + 1, z)
    fxSoundAt(p, 'BLOCK_AMETHYST_BLOCK_CHIME', 0.65, 1.6, x, y + 1, z)
    fxSoundAt(p, 'FIREWORK_ROCKET_TWINKLE', 0.6, 1.35, x, y + 1, z)
    fxFlash(p, { x: x, y: y, z: z }, PAL.teal, PAL.emerald, 0.06, 150, 1.0, 'hit', VFX_RADIUS)
    shakeNear(p, 0.5, 170, 0)
  }

  // Lv.20 단궁 · 회피 덤블링 / 장궁 · 속박 덩굴
  //   · 단궁(shortbow): 출발 자리 금빛 둔화 덫 + 뒤로 빠지는 민트 도약 궤적
  //   · 장궁(longbow)/style 없음: 기존 에메랄드 덩굴 나선 5줄
  function fxVineSnare(p, phase, info) {
    var pp = posOf(p)
    if (!pp) return
    var x = info ? num(info.x, pp.x) : pp.x
    var y = info ? num(info.y, pp.y) : pp.y
    var z = info ? num(info.z, pp.z) : pp.z
    var r = info ? num(info.radius, 4.5) : 4.5
    if (!(r > 1)) r = 4.5
    var hits = info ? num(info.hits, 0) : 0
    var vnStyle = (info && info.style) ? String(info.style) : ''
    var k, a, tx, tz
    if (vnStyle === 'shortbow') {
      var vtX = info ? num(info.toX, x) : x
      var vtY = info ? num(info.toY, y) : y
      var vtZ = info ? num(info.toZ, z) : z
      var vdx = vtX - x, vdz = vtZ - z
      var vlen = sqrtSafe(vdx * vdx + vdz * vdz)
      var vux = vlen > 0.001 ? vdx / vlen : 0
      var vuz = vlen > 0.001 ? vdz / vlen : -1
      var vpx = -vuz, vpz = vux
      // 출발 자리 둔화 덫 — 금빛 속박 원 + 민트 가시 고리
      castEmblem(p, x, y + 0.05, z, r * 0.85, PAL.gold, PAL.mint, 'hex')
      ringDust(p, x, y + 0.10, z, r * 0.95, 16, PAL.gold, 2.0, 'CRIT', 0.04, 0.15)
      ringDust(p, x, y + 0.14, z, r * 0.55, 10, PAL.mint, 1.5, 'END_ROD', 0.03, 0.45)
      var vi, vf, va, vf2, chx, chz
      for (vi = 0; vi < 6; vi++) {
        va = vi * Math.PI * 2 / 6 + 0.3
        dPoint(p, PAL.emerald, x + cosSafe(va) * r * 0.72, y + 0.3, z + sinSafe(va) * r * 0.72, 1.5, 'CRIT')
      }
      if (info && num(info.moved, 0) > 0) {
        // 도약 궤적 — 뒤로 빼는 민트 잔상 + 속도 화살표
        for (vi = 1; vi <= 10; vi++) {
          vf = vi / 10
          dPoint(p, (vi % 2 === 0 ? PAL.mint : PAL.emerald), x + vdx * vf, y + 0.95 + sinSafe(vf * Math.PI) * 0.35, z + vdz * vf, 1.6, 'END_ROD')
        }
        lineDust(p, x, y + 0.95, z, vtX, vtY + 0.95, vtZ, 8, PAL.white, 1.0, 'CRIT')
        for (vi = 0; vi < 3; vi++) {
          vf2 = 0.25 + vi * 0.22
          chx = x + vdx * vf2
          chz = z + vdz * vf2
          lineDust(p, chx - vpx * 0.28, y + 1.1, chz - vpz * 0.28, chx + vux * 0.32, y + 1.1, chz + vuz * 0.32, 2, PAL.mint, 1.3, 'END_ROD')
          lineDust(p, chx + vpx * 0.28, y + 1.1, chz + vpz * 0.28, chx + vux * 0.32, y + 1.1, chz + vuz * 0.32, 2, PAL.mint, 1.3, 'END_ROD')
        }
        ringDust(p, vtX, vtY + 0.12, vtZ, 0.62, 10, PAL.mint, 1.5, 'CLOUD', 0.02, 0)
        burstDust(p, vtX, vtY + 0.4, vtZ, 8, 0.05, 0.45, PAL.emerald, PAL.mint, 1.6, 0.9, 'CLOUD')
        fxParticle(p, 'CLOUD', vtX, vtY + 0.3, vtZ, 5, 0.3, 0.12, 0.3, 0.03)
        fxSoundAt(p, 'ITEM_TRIDENT_RIPTIDE_1', 0.9, 1.45, vtX, vtY, vtZ)
      }
      burstDust(p, x, y + 0.35, z, 10, 0.1, r * 0.55, PAL.gold, PAL.mint, 1.9, 1.1, 'CRIT')
      fxParticle(p, 'CRIT', x, y + 0.7, z, 6, r * 0.3, 0.3, r * 0.3, 0.1)
      fxParticle(p, 'END_ROD', x, y + 0.5, z, 5, r * 0.3, 0.2, r * 0.3, 0.02)
      fxSoundAt(p, 'ENTITY_PLAYER_ATTACK_SWEEP', 1.0, 1.35, x, y, z)
      fxSoundAt(p, 'BLOCK_SNOW_BREAK', 0.9, 1.2, x, y, z)
      fxSoundAt(p, 'BLOCK_NOTE_BLOCK_CHIME', 0.65, 1.5, x, y, z)
      fxSoundAt(p, 'ENTITY_EXPERIENCE_ORB_PICKUP', 0.55, 1.6, x, y, z)
      fxFlash(p, { x: x, y: y, z: z }, PAL.gold, PAL.mint, 0.06, 140, 0.8, 'hit', VFX_RADIUS)
      shakeNear(p, 0.35, 140, 0)
      return
    }
    castEmblem(p, x, y + 0.05, z, r * 0.72, PAL.emerald, PAL.jade, 'hex')
    // 위로 감겨 올라오는 덩굴 나선 5줄 — 바닥 바깥 반지름에서 위로 좁혀지며 1.35바퀴
    for (k = 0; k < 5; k++) {
      a = k * Math.PI * 2 / 5 + 0.2
      spiralDust(p, x, y + 0.12, z, r * 0.82, r * 0.22, 1.35, 11, 2.35, (k % 2 === 0) ? PAL.emerald : PAL.jade, 2.0, 'CRIT', a)
      tx = x + cosSafe(a + 1.35 * Math.PI * 2) * r * 0.22
      tz = z + sinSafe(a + 1.35 * Math.PI * 2) * r * 0.22
      dPoint(p, PAL.leaf, tx, y + 2.55, tz, 1.6, 'VILLAGER_HAPPY')
      dPoint(p, PAL.mint, tx + 0.12, y + 2.35, tz - 0.1, 1.2, 'END_ROD')
    }
    // 바닥 속박 고리 2겹 + 새싹 몇 점
    ringDust(p, x, y + 0.10, z, r * 0.95, 16, PAL.jade, 2.1, 'CRIT', 0.04, 0.15)
    ringDust(p, x, y + 0.13, z, r * 0.50, 10, PAL.mint, 1.5, 'END_ROD', 0.03, 0.45)
    for (k = 0; k < 5; k++) {
      a = k * Math.PI * 2 / 5 + 0.7
      dPoint(p, PAL.leaf, x + cosSafe(a) * r * 0.35, y + 0.35 + rnd() * 0.5, z + sinSafe(a) * r * 0.35, 1.3, 'SPORE_BLOSSOM_AIR')
    }
    burstDust(p, x, y + 0.6, z, 10, 0.12, r * 0.5, PAL.emerald, PAL.jade, 1.9, 1.1, 'CRIT')
    fxParticle(p, 'SPORE_BLOSSOM_AIR', x, y + 0.8, z, 8, r * 0.35, 0.4, r * 0.35, 0.02)
    fxParticle(p, 'COMPOSTER', x, y + 0.5, z, 5, r * 0.3, 0.3, r * 0.3, 0.02)
    fxParticle(p, 'HAPPY_VILLAGER', x, y + 0.9, z, 5, r * 0.3, 0.3, r * 0.3, 0.02)
    if (hits > 0) fxParticle(p, 'CRIT', x, y + 0.9, z, 5, r * 0.3, 0.35, r * 0.3, 0.1)
    fxSoundAt(p, 'BLOCK_GRASS_BREAK', 1.3, 0.9, x, y, z)
    fxSoundAt(p, 'BLOCK_GRASS_BREAK', 0.95, 1.25, x, y, z)
    fxSoundAt(p, 'ENTITY_PLAYER_ATTACK_SWEEP', 1.0, 1.05, x, y, z)
    fxSoundAt(p, 'BLOCK_NOTE_BLOCK_CHIME', 0.65, 1.1, x, y, z)
    fxSoundAt(p, 'ENTITY_EXPERIENCE_ORB_PICKUP', 0.6, 1.35, x, y, z)
    fxFlash(p, { x: x, y: y, z: z }, PAL.emerald, PAL.jade, 0.06, 150, 0.9, 'hit', VFX_RADIUS)
    shakeNear(p, 0.45, 160, 0)
  }

  // Lv.30 단궁 · 바람의 환무 (궁극기) / 장궁 · 성운 천공시 (궁극기)
  //   · 단궁(shortbow): 주변 360° 12방향 고속 민트 화살 폭풍 + 바람 회오리 이중 나선
  //   · 장궁(longbow)/style 없음: 거대 별빛 코어 + 궤적 나선 꼬리 + 확산 링 3겹
  function fxStarMeteor(p, phase, info) {
    var pp = posOf(p)
    if (!pp) return
    var smStyle = (info && info.style) ? String(info.style) : ''
    if (smStyle === 'shortbow') {
      var pcx = info ? num(info.x, pp.x) : pp.x
      var pcy = info ? num(info.y, pp.y + 1.0) : pp.y + 1.0
      var pcz = info ? num(info.z, pp.z) : pp.z
      var pr = info ? num(info.radius, 5.5) : 5.5
      var pgy = pcy - 1.0
      var phits = info ? num(info.hits, 0) : 0
      castEmblem(p, pcx, pgy + 0.05, pcz, 1.8, PAL.mint, PAL.emerald, 'diamond')
      var qi, qk, qa, qf, qx0, qz0, qx1, qz1
      for (qi = 0; qi < 12; qi++) {
        qa = qi * Math.PI * 2 / 12 + 0.13
        qx0 = pcx + cosSafe(qa) * 1.15
        qz0 = pcz + sinSafe(qa) * 1.15
        qx1 = pcx + cosSafe(qa) * (pr * 0.92)
        qz1 = pcz + sinSafe(qa) * (pr * 0.92)
        for (qk = 0; qk < 3; qk++) {
          qf = (qk + 1) / 3
          dPoint(p, (qi % 3 === 0 ? PAL.mint : (qi % 3 === 1 ? PAL.emerald : PAL.teal)), qx0 + (qx1 - qx0) * qf, pcy + 0.25 - qf * 0.25, qz0 + (qz1 - qz0) * qf, (qk === 2 ? 2.0 : 1.5), (qk === 2 ? 'END_ROD' : 'CRIT'))
        }
      }
      spiralDust(p, pcx, pgy + 0.12, pcz, pr * 0.95, pr * 0.2, 1.35, 18, 2.6, PAL.mint, 1.9, 'CLOUD', 0)
      spiralDust(p, pcx, pgy + 0.18, pcz, pr * 0.7, pr * 0.15, 1.1, 12, 2.2, PAL.teal, 1.5, 'END_ROD', Math.PI)
      ringDust(p, pcx, pgy + 0.10, pcz, pr * 0.32, 8, PAL.mint, 1.7, 'END_ROD', 0.03, 0)
      ringDust(p, pcx, pgy + 0.12, pcz, pr * 0.64, 12, PAL.emerald, 2.1, 'CRIT', 0.05, 0.3)
      ringDust(p, pcx, pgy + 0.15, pcz, pr * 0.98, 18, PAL.mint, 2.0, 'CRIT', 0.06, 0.6)
      starDust(p, pcx, pcy, pcz, 0.9, 6, PAL.gold, 1.6, 'FIREWORK', 0.2)
      starDust(p, pcx, pcy, pcz, 0.55, 4, PAL.white, 1.3, 'END_ROD', 0.05)
      burstDust(p, pcx, pcy, pcz, 14, 0.12, 1.1, PAL.emerald, PAL.whiteHot, 2.2, 1.2, 'CRIT')
      fxParticle(p, 'CLOUD', pcx, pgy + 0.35, pcz, 6, pr * 0.5, 0.12, pr * 0.5, 0.04)
      fxParticle(p, 'CRIT', pcx, pcy, pcz, 7, pr * 0.35, 0.5, pr * 0.35, 0.14)
      fxParticle(p, 'END_ROD', pcx, pcy, pcz, 6, pr * 0.3, 0.4, pr * 0.3, 0.03)
      fxParticle(p, 'FIREWORK', pcx, pcy, pcz, 5, 0.5, 0.4, 0.5, 0.06)
      fxParticle(p, 'FLASH', pcx, pcy, pcz, 1, 0, 0, 0, 0)
      if (phits > 0) fxParticle(p, 'SWEEP_ATTACK', pcx, pgy + 0.5, pcz, 2, pr * 0.3, 0.15, pr * 0.3, 0.02)
      fxSound(p, 'ENTITY_ARROW_SHOOT', 1.45, 1.5)
      fxSound(p, 'ENTITY_ARROW_SHOOT', 1.35, 1.75)
      fxSound(p, 'FIREWORK_ROCKET_TWINKLE', 0.75, 1.7)
      fxSound(p, 'BLOCK_AMETHYST_BLOCK_CHIME', 0.85, 1.75)
      fxSound(p, 'BLOCK_BEACON_ACTIVATE', 0.5, 1.6)
      fxFlash(p, { x: pcx, y: pgy, z: pcz }, PAL.mint, PAL.emerald, 0.15, 260, 2.2, 'ult', VFX_RADIUS)
      shakeNear(p, 0.55, 260, 26)
      return
    }
    var sx = info ? num(info.sx, pp.x) : pp.x
    var sy = info ? num(info.sy, pp.y + 1.5) : pp.y + 1.5
    var sz = info ? num(info.sz, pp.z) : pp.z
    var dx = info ? num(info.dx, 0) : 0
    var dy = info ? num(info.dy, 0) : 0
    var dz = info ? num(info.dz, 1) : 1
    var dl = sqrtSafe(dx * dx + dy * dy + dz * dz)
    if (dl < 0.01) { dx = 0; dy = 0; dz = 1; dl = 1 }
    dx = dx / dl; dy = dy / dl; dz = dz / dl
    var len = info ? num(info.len, 20) : 20
    if (!(len > 1)) len = 20
    if (len > 26) len = 26
    var ex = sx + dx * len, ey = sy + dy * len, ez = sz + dz * len
    var splashR = info ? num(info.splashRadius, 3.5) : 3.5
    var hits = info ? num(info.hits, 0) : 0
    var ux = -dz, uy = 0, uz = dx
    var ul = sqrtSafe(ux * ux + uz * uz)
    if (ul < 0.001) { ux = 1; uz = 0; ul = 1 }
    ux = ux / ul; uz = uz / ul
    var vx = dy * uz - dz * uy, vy = dz * ux - dx * uz, vz = dx * uy - dy * ux
    var k, f, t, ang, rad, ox, oy, oz
    castEmblem(p, pp.x, pp.y + 0.05, pp.z, 1.7, PAL.teal, PAL.gold, 'diamond')
    // 거대 별빛 코어 — 끝점에 6각 금별 + 8각 백별 + 코어 버스트 (직선 빔 없음)
    starDust(p, ex, ey, ez, 1.0, 6, PAL.gold, 1.6, 'FIREWORK', 0.25)
    starDust(p, ex, ey, ez, 0.72, 8, PAL.white, 1.4, 'END_ROD', 0.1)
    burstDust(p, ex, ey, ez, 12, 0.15, 0.9, PAL.teal, PAL.whiteHot, 2.2, 1.2, 'CRIT')
    rayBurst(p, ex, ey, ez, 8, 0.3, splashR * 0.85, PAL.emerald, 1.8, 'CRIT', 0.2)
    // 궤적 나선 꼬리 — 코어 뒤로 갈수록 넓게 풀리는 두 가닥 별가루
    for (k = 0; k < 22; k++) {
      f = k / 21
      t = len * f
      ang = f * Math.PI * 2 * 2.3
      rad = 0.72 * (1 - f) + 0.20
      ox = (ux * cosSafe(ang) + vx * sinSafe(ang)) * rad
      oy = (vy * sinSafe(ang)) * rad
      oz = (uz * cosSafe(ang) + vz * sinSafe(ang)) * rad
      dPoint(p, (k % 2 === 0) ? PAL.mint : PAL.gold, sx + dx * t + ox, sy + dy * t + oy, sz + dz * t + oz, 1.5, 'END_ROD')
      if (k % 3 === 0) {
        ox = (ux * cosSafe(ang + Math.PI) + vx * sinSafe(ang + Math.PI)) * rad * 0.8
        oz = (uz * cosSafe(ang + Math.PI) + vz * sinSafe(ang + Math.PI)) * rad * 0.8
        dPoint(p, PAL.teal, sx + dx * t + ox, sy + dy * t + oy, sz + dz * t + oz, 1.2, 'END_ROD')
      }
    }
    // 확산 링 3겹
    ringDust(p, ex, ey, ez, 1.5, 14, PAL.teal, 2.1, 'CRIT', 0.08, 0)
    ringDust(p, ex, ey, ez, 3.0, 18, PAL.emerald, 2.2, 'CRIT', 0.12, 0.3)
    ringDust(p, ex, ey, ez, splashR, 16, PAL.mint, 1.7, 'END_ROD', 0.10, 0.6)
    fxParticle(p, 'END_ROD', ex, ey, ez, 9, 0.6, 0.6, 0.6, 0.05)
    fxParticle(p, 'FIREWORK', ex, ey, ez, 8, 0.7, 0.6, 0.7, 0.06)
    fxParticle(p, 'CRIT', ex, ey, ez, 7, 0.6, 0.6, 0.6, 0.15)
    fxParticle(p, 'ELECTRIC_SPARK', ex, ey, ez, 5, 0.5, 0.5, 0.5, 0.2)
    fxParticle(p, 'FLASH', ex, ey, ez, 1, 0, 0, 0, 0)
    fxParticle(p, 'SWEEP_ATTACK', sx + dx * 2, sy + dy * 2, sz + dz * 2, 2, 0.3, 0.2, 0.3, 0.02)
    if (hits > 0) fxParticle(p, 'DAMAGE_INDICATOR', ex, ey, ez, 4, 0.5, 0.5, 0.5, 0.15)
    fxSound(p, 'ENTITY_ARROW_SHOOT', 1.5, 0.9)
    fxSound(p, 'ITEM_TRIDENT_RIPTIDE_3', 1.0, 0.9)
    fxSoundAt(p, 'ENTITY_GENERIC_EXPLODE', 1.25, 1.1, ex, ey, ez)
    fxSoundAt(p, 'FIREWORK_ROCKET_LARGE_BLAST', 1.0, 1.1, ex, ey, ez)
    fxSoundAt(p, 'BLOCK_AMETHYST_BLOCK_CHIME', 1.1, 1.5, ex, ey, ez)
    fxSound(p, 'BLOCK_BEACON_ACTIVATE', 0.8, 1.5)
    fxFlash(p, { x: ex, y: ey - 1, z: ez }, PAL.teal, PAL.emerald, 0.15, 240, 2.3, 'ult', VFX_RADIUS)
    // 28칸 사거리 끝점이 시전자로부터 24칸 밖이면 끝점 플래시가 닿지 않는다 — 시전자 중심으로도 한 번 보낸다(궁극기 비네트 보장)
    fxFlash(p, { x: pp.x, y: pp.y, z: pp.z }, PAL.teal, PAL.emerald, 0.15, 240, 2.3, 'ult', VFX_RADIUS)
    shakeNear(p, 1.1, 280, 24)
  }

  // ══════════════════════════════════════════════════════════════
  // 법사
  // ══════════════════════════════════════════════════════════════
  // Lv.10 빙결 창 — 날카로운 직선 얼음 결정 창(마름모 단면 3개 + 쐐기 창끝) + 육각 서리 파편
  //   2026-12-22 지팡이/마도서 분리 — 지팡이 · 빙하 파열(전방 넓은 얼음 가시 파동 + 둔화) /
  //                              마도서 · 절대영도 창(초장거리 관통 빙결 창 + 강한 둔화/빙결)
  function fxFrostLance(p, phase, info) {
    var pp = posOf(p)
    if (!pp) return
    var sx = info ? num(info.x, pp.x) : pp.x
    var sy = info ? num(info.y, pp.y + 1.5) : pp.y + 1.5
    var sz = info ? num(info.z, pp.z) : pp.z
    var dx = info ? num(info.dx, 0) : 0
    var dy = info ? num(info.dy, 0) : 0
    var dz = info ? num(info.dz, 1) : 1
    var dl = sqrtSafe(dx * dx + dy * dy + dz * dz)
    if (dl < 0.01) { dx = 0; dy = 0; dz = 1; dl = 1 }
    dx = dx / dl; dy = dy / dl; dz = dz / dl
    var len = info ? num(info.len, 18) : 18
    if (!(len > 1)) len = 18
    if (len > 26) len = 26
    var hits = info ? num(info.hits, 0) : 0
    var frStyle = (info && info.style) ? String(info.style) : ''
    var ux0 = -dz, uz0 = dx
    var ul0 = sqrtSafe(ux0 * ux0 + uz0 * uz0)
    if (ul0 < 0.001) { ux0 = 1; uz0 = 0; ul0 = 1 }
    ux0 = ux0 / ul0; uz0 = uz0 / ul0
    if (frStyle === 'staff') {
      // 지팡이 · 빙하 파열 — 전방 부채꼴로 솟구치는 넓은 얼음 가시 파동 (5갈래 창기둥 + 지면 서리 충격파)
      var gx = sx, gz = sz, gy = sy - 1.1
      if (!(gy > pp.y - 2.5) && !(gy < pp.y + 2.5)) gy = pp.y
      var frH = info ? num(info.radius, 4.5) : 4.5
      if (!(frH > 1)) frH = 4.5
      var fI, fK, fA, fR, fFx, fFz, fHt, fBase
      castEmblem(p, gx, pp.y + 0.05, gz, 1.7, PAL.iceDeep, PAL.ice, 'diamond')
      // 지면 서리 파동 — 부채꼴 3겹 호
      arcDust(p, gx, pp.y + 0.08, gz, len * 0.95, 0, 0, 1, PAL.ice, 2.0, 'SNOWFLAKE', 0, 0)
      // 5갈래 얼음 가시 창기둥 — 중앙이 가장 길고 양쪽으로 갈수록 짧아진다
      for (fK = -2; fK <= 2; fK++) {
        fA = Math.atan2(dz, dx) + fK * 0.32
        fFx = cosSafe(fA); fFz = sinSafe(fA)
        for (fI = 0; fI < 4; fI++) {
          fR = len * (0.28 + fI * 0.23) * (1.0 - Math.abs(fK) * 0.08)
          fHt = (1.25 - Math.abs(fK) * 0.22) * (0.7 + fI * 0.18)
          var txp = gx + fFx * fR, tzp = gz + fFz * fR
          fBase = pp.y + 0.05
          lineDust(p, txp, fBase, tzp, txp, fBase + fHt, tzp, 5, (fI % 2 === 0) ? PAL.ice : PAL.iceDeep, 1.7, 'SNOWFLAKE')
          lineDust(p, txp, fBase + fHt * 0.35, tzp, txp, fBase + fHt, tzp, 3, PAL.white, 1.1, 'END_ROD')
          dPoint(p, PAL.white, txp, fBase + fHt, tzp, 1.4, 'SNOWFLAKE')
        }
      }
      lineDust(p, gx, pp.y + 0.2, gz, gx + dx * len * 0.9, pp.y + 0.2, gz + dz * len * 0.9, 12, PAL.cyan, 2.2, 'SNOWFLAKE')
      burstDust(p, gx + dx * len * 0.6, pp.y + 0.7, gz + dz * len * 0.6, 14, 0.15, frH * 0.55, PAL.iceDeep, PAL.white, 2.0, 1.1, 'SNOWFLAKE')
      polyDust(p, gx + dx * len * 0.66, pp.y + 0.2, gz + dz * len * 0.66, frH * 0.8, 6, PAL.ice, 1.7, 'SNOWFLAKE', 0.2)
      fxParticle(p, 'SNOWFLAKE', gx + dx * len * 0.7, pp.y + 0.6, gz + dz * len * 0.7, 14, frH * 0.35, 0.4, frH * 0.35, 0.08)
      fxParticle(p, 'END_ROD', gx + dx * len * 0.6, pp.y + 0.8, gz + dz * len * 0.6, 6, frH * 0.25, 0.5, frH * 0.25, 0.03)
      fxParticle(p, 'CRIT', gx + dx * len * 0.7, pp.y + 0.5, gz + dz * len * 0.7, 5, frH * 0.3, 0.3, frH * 0.3, 0.1)
      if (hits > 0) fxParticle(p, 'DAMAGE_INDICATOR', gx + dx * len * 0.7, pp.y + 1.0, gz + dz * len * 0.7, 4, frH * 0.25, 0.3, frH * 0.25, 0.1)
      fxSound(p, 'BLOCK_GLASS_BREAK', 1.15, 0.85)
      fxSound(p, 'BLOCK_SNOW_BREAK', 1.3, 0.9)
      fxSound(p, 'ITEM_TRIDENT_RIPTIDE_1', 0.9, 0.9)
      fxSoundAt(p, 'BLOCK_AMETHYST_BLOCK_CHIME', 0.95, 1.25, gx + dx * len * 0.6, pp.y + 1, gz + dz * len * 0.6)
      fxFlash(p, { x: gx + dx * len * 0.6, y: pp.y, z: gz + dz * len * 0.6 }, PAL.ice, PAL.iceDeep, 0.07, 150, 1.0, 'hit', VFX_RADIUS)
      shakeNear(p, 0.5, 170, 0)
      return
    }
    if (frStyle === 'tome') {
      // 마도서 · 절대영도 창 — 24칸을 꿰뚫는 가늘고 긴 절대영도 결정 창 + 강한 빙결
      var zI, zF, zT, zPx, zPy, zPz, zUx, zUz, zVx, zVy, zVz
      castEmblem(p, pp.x, pp.y + 0.05, pp.z, 1.8, PAL.iceDeep, PAL.white, 'diamond')
      var ex0 = sx + dx * len, ey0 = sy + dy * len, ez0 = sz + dz * len
      lineDust(p, sx, sy, sz, ex0, ey0, ez0, 28, PAL.white, 1.6, 'SNOWFLAKE')
      lineDust(p, sx, sy, sz, ex0, ey0, ez0, 22, PAL.ice, 2.6, 'END_ROD')
      lineDust(p, sx, sy, sz, ex0, ey0, ez0, 18, PAL.iceDeep, 3.2, 'SNOWFLAKE')
      for (zI = 0; zI <= 12; zI++) {
        zF = zI / 12
        zT = len * zF
        zPx = sx + dx * zT; zPy = sy + dy * zT; zPz = sz + dz * zT
        zUx = ux0 * 0.42; zUz = uz0 * 0.42
        if (zI % 3 === 0) {
          diamondDust(p, zPx, zPy, zPz, zUx, 0, zUz, 0, 1, 0, 0.46, 1.25, PAL.cyan, 1.6, 'SNOWFLAKE')
        } else if (zI % 2 === 0) {
          dPoint(p, PAL.white, zPx, zPy, zPz, 1.5, 'END_ROD')
        }
      }
      ringDust(p, ex0, ey0, ez0, 1.4, 14, PAL.ice, 1.9, 'SNOWFLAKE', 0.15, 0.2)
      ringDust(p, ex0, ey0, ez0, 0.85, 10, PAL.white, 1.5, 'END_ROD', 0.1, 0.5)
      hexDust(p, ex0, ey0, ez0, 1.15, PAL.cyan, 1.7, 'SNOWFLAKE', 0.2)
      starDust(p, ex0, ey0, ez0, 0.7, 6, PAL.white, 1.3, 'END_ROD', 0.3)
      burstDust(p, ex0, ey0, ez0, 14, 0.1, 1.05, PAL.iceDeep, PAL.white, 2.1, 1.2, 'SNOWFLAKE')
      fxParticle(p, 'SNOWFLAKE', ex0, ey0, ez0, 16, 0.7, 0.7, 0.7, 0.1)
      fxParticle(p, 'END_ROD', ex0, ey0, ez0, 8, 0.45, 0.45, 0.45, 0.05)
      fxParticle(p, 'CRIT', ex0, ey0, ez0, 6, 0.45, 0.45, 0.45, 0.15)
      fxParticle(p, 'SNOWFLAKE', sx + dx * 2, sy + dy * 2, sz + dz * 2, 6, 0.3, 0.3, 0.3, 0.03)
      if (hits > 0) fxParticle(p, 'DAMAGE_INDICATOR', ex0, ey0, ez0, 4, 0.4, 0.4, 0.4, 0.12)
      fxSound(p, 'BLOCK_GLASS_BREAK', 1.25, 1.7)
      fxSound(p, 'BLOCK_SNOW_BREAK', 1.25, 1.45)
      fxSoundAt(p, 'BLOCK_AMETHYST_BLOCK_CHIME', 1.05, 1.95, ex0, ey0, ez0)
      fxSound(p, 'ITEM_TRIDENT_RIPTIDE_2', 0.85, 1.7)
      fxFlash(p, { x: ex0, y: ey0 - 1, z: ez0 }, PAL.ice, PAL.white, 0.08, 160, 1.1, 'hit', VFX_RADIUS)
      shakeNear(p, 0.45, 170, 0)
      return
    }
    var ex = sx + dx * len, ey = sy + dy * len, ez = sz + dz * len
    var ux = -dz, uz = dx
    var ul = sqrtSafe(ux * ux + uz * uz)
    if (ul < 0.001) { ux = 1; uz = 0; ul = 1 }
    ux = ux / ul; uz = uz / ul
    var vx = dy * uz - dz * 0, vy = dz * ux - dx * uz, vz = dx * 0 - dy * ux
    var k, f, t, px, py, pz, tx, ty, tz
    castEmblem(p, pp.x, pp.y + 0.05, pp.z, 1.6, PAL.iceDeep, PAL.ice, 'diamond')
    // 얼음 결정 창 몸통 — 백색 날 + 하늘빛 외곽
    lineDust(p, sx, sy, sz, ex, ey, ez, 22, PAL.white, 1.3, 'SNOWFLAKE')
    lineDust(p, sx, sy, sz, ex, ey, ez, 18, PAL.ice, 2.1, 'END_ROD')
    // 창날 능선 2줄 (좌우 평행)
    for (k = 0; k < 8; k++) {
      f = k / 7
      t = len * f
      dPoint(p, PAL.iceDeep, sx + dx * t + ux * 0.16, sy + dy * t, sz + dz * t + uz * 0.16, 1.5, 'SNOWFLAKE')
      dPoint(p, PAL.iceDeep, sx + dx * t - ux * 0.16, sy + dy * t, sz + dz * t - uz * 0.16, 1.5, 'SNOWFLAKE')
    }
    // 마름모 결정 단면 3개 — 22% · 50% · 78% 지점
    for (k = 0; k < 3; k++) {
      f = (k === 0) ? 0.22 : (k === 1 ? 0.50 : 0.78)
      t = len * f
      px = sx + dx * t; py = sy + dy * t; pz = sz + dz * t
      diamondDust(p, px, py, pz, ux, 0, uz, vx, vy, vz, 0.34, 0.22, PAL.cyan, 1.5, 'SNOWFLAKE')
    }
    // 쐐기 창끝 — 끝점에서 앞으로 뻗는 세 날
    tx = ex + dx * 0.75; ty = ey + dy * 0.75; tz = ez + dz * 0.75
    lineDust(p, ex, ey, ez, tx, ty, tz, 4, PAL.white, 1.4, 'END_ROD')
    lineDust(p, ex + ux * 0.42, ey, ez + uz * 0.42, tx, ty, tz, 4, PAL.ice, 1.3, 'SNOWFLAKE')
    lineDust(p, ex - ux * 0.42, ey, ez - uz * 0.42, tx, ty, tz, 4, PAL.ice, 1.3, 'SNOWFLAKE')
    // 육각 서리 파편 2개 + 끝점 육각 별
    hexDust(p, ex, ey, ez, 1.05, PAL.cyan, 1.6, 'SNOWFLAKE', 0.2)
    hexDust(p, sx + dx * len * 0.55, sy + dy * len * 0.55, sz + dz * len * 0.55, 0.55, PAL.ice, 1.4, 'SNOWFLAKE', 0.85)
    starDust(p, ex, ey, ez, 0.62, 6, PAL.white, 1.2, 'END_ROD', 0.3)
    burstDust(p, ex, ey, ez, 12, 0.1, 0.95, PAL.iceDeep, PAL.white, 2.0, 1.1, 'SNOWFLAKE')
    fxParticle(p, 'SNOWFLAKE', ex, ey, ez, 12, 0.6, 0.6, 0.6, 0.08)
    fxParticle(p, 'SNOWFLAKE', sx + dx * 2, sy + dy * 2, sz + dz * 2, 5, 0.3, 0.3, 0.3, 0.03)
    fxParticle(p, 'END_ROD', ex, ey, ez, 5, 0.4, 0.4, 0.4, 0.03)
    fxParticle(p, 'CRIT', ex, ey, ez, 5, 0.4, 0.4, 0.4, 0.12)
    if (hits > 0) fxParticle(p, 'DAMAGE_INDICATOR', ex, ey, ez, 4, 0.4, 0.4, 0.4, 0.12)
    fxSound(p, 'BLOCK_GLASS_BREAK', 1.1, 1.5)
    fxSound(p, 'BLOCK_SNOW_BREAK', 1.2, 1.2)
    fxSoundAt(p, 'BLOCK_AMETHYST_BLOCK_CHIME', 0.95, 1.7, ex, ey, ez)
    fxSound(p, 'ENTITY_PLAYER_ATTACK_SWEEP', 0.85, 1.5)
    fxSound(p, 'ITEM_TRIDENT_RIPTIDE_1', 0.7, 1.5)
    fxFlash(p, { x: ex, y: ey - 1, z: ez }, PAL.ice, PAL.iceDeep, 0.07, 150, 1.0, 'hit', VFX_RADIUS)
    shakeNear(p, 0.4, 160, 0)
  }

  // Lv.20 유성 낙하 — 사선으로 떨어지는 거대 화염 메테오 궤적 + 충돌 크레이터 파동 (갈라진 크레이터 테두리 + 분출 스트리크)
  //   2026-12-22 지팡이/마도서 분리 — 지팡이 · 거대 유성 낙하(초광역 화염 폭발) / 마도서 · 아르카나 집중포(단일 극폭딜 마력 붕괴)
  function fxMeteorFall(p, phase, info) {
    var pp = posOf(p)
    if (!pp) return
    var x = info ? num(info.x, pp.x) : pp.x
    var y = info ? num(info.y, pp.y) : pp.y
    var z = info ? num(info.z, pp.z) : pp.z
    var r = info ? num(info.radius, 4.5) : 4.5
    if (!(r > 1)) r = 4.5
    var hits = info ? num(info.hits, 0) : 0
    var mtStyle = (info && info.style) ? String(info.style) : ''
    if (mtStyle === 'tome') {
      // 마도서 · 아르카나 집중포 — 대상 1명에게 수렴하는 자줏빛 마력 고리 + 별빛 붕괴 폭발
      var aI, aAng, aR, aY, aPx, aPy, aPz
      castEmblem(p, x, pp.y + 0.05, z, 1.5, PAL.violet, PAL.magenta, 'hex')
      // 수렴하는 3겹 아르카나 고리 (바깥 → 안으로 압축)
      ringDust(p, x, y, z, r * 2.3, 16, PAL.violetDeep, 1.9, 'ENCHANT', 0.06, 0.1)
      ringDust(p, x, y, z, r * 1.65, 14, PAL.violet, 2.1, 'PORTAL', 0.05, 0.4)
      ringDust(p, x, y, z, r * 1.05, 12, PAL.magenta, 2.3, 'END_ROD', 0.04, 0.7)
      // 십자 회전 아르카나 균열 — 4방향 마력 에너지 줄기
      for (aI = 0; aI < 4; aI++) {
        aAng = aI * Math.PI / 2 + 0.4
        aR = r * 2.0
        lineDust(p, x + cosSafe(aAng) * aR, y + 0.2, z + sinSafe(aAng) * aR, x, y, z, 8, (aI % 2 === 0) ? PAL.magenta : PAL.violet, 1.9, 'PORTAL')
        lineDust(p, x + cosSafe(aAng + 0.6) * aR * 0.7, y, z + sinSafe(aAng + 0.6) * aR * 0.7, x, y, z, 6, PAL.white, 1.1, 'END_ROD')
      }
      // 상승하는 별가루 소용돌이 + 붕괴 코어
      spiralDust(p, x, y, z, r * 0.9, r * 0.12, 1.7, 20, 2.6, PAL.violet, 1.9, 'ENCHANT', 0)
      spiralDust(p, x, y, z, r * 0.55, r * 0.06, 1.3, 14, 2.2, PAL.white, 1.4, 'END_ROD', Math.PI)
      starDust(p, x, y, z, r * 1.1, 8, PAL.white, 1.7, 'END_ROD', 0.3)
      burstDust(p, x, y, z, 18, 0.08, r * 1.05, PAL.violet, PAL.white, 2.4, 1.3, 'ENCHANT')
      lineDust(p, x, y, z, x, y + 3.2, z, 10, PAL.magenta, 2.0, 'END_ROD')
      fxParticle(p, 'FLASH', x, y, z, 1, 0, 0, 0, 0)
      fxParticle(p, 'ENCHANT', x, y, z, 14, r * 0.6, r * 0.6, r * 0.6, 0.12)
      fxParticle(p, 'END_ROD', x, y, z, 8, r * 0.4, 0.9, r * 0.4, 0.06)
      fxParticle(p, 'PORTAL', x, y, z, 8, r * 0.4, 0.6, r * 0.4, 0.15)
      fxParticle(p, 'FIREWORK', x, y + 0.4, z, 6, r * 0.5, 0.6, r * 0.5, 0.08)
      fxParticle(p, 'CRIT', x, y, z, 6, r * 0.35, 0.4, r * 0.35, 0.15)
      if (hits > 0) fxParticle(p, 'DAMAGE_INDICATOR', x, y + 0.8, z, 4, 0.4, 0.4, 0.4, 0.12)
      fxSoundAt(p, 'BLOCK_BEACON_POWER_SELECT', 1.05, 1.5, x, y, z)
      fxSoundAt(p, 'ENTITY_ILLUSIONER_CAST_SPELL', 1.15, 1.25, x, y, z)
      fxSoundAt(p, 'BLOCK_AMETHYST_BLOCK_CHIME', 1.25, 1.45, x, y, z)
      fxSoundAt(p, 'ENTITY_GENERIC_EXPLODE', 1.15, 1.35, x, y, z)
      fxSoundAt(p, 'FIREWORK_ROCKET_TWINKLE', 0.85, 1.3, x, y, z)
      fxFlash(p, { x: x, y: y, z: z }, PAL.violet, PAL.magenta, 0.09, 190, 1.8, 'hit', VFX_RADIUS)
      shakeNear(p, 0.9, 240, 24)
      return
    }
    var topX = x + 4.4, topY = y + 11.0, topZ = z - 4.4
    var i, k, f, a, x0, z0, x1, z1, ang, px, py, pz
    castEmblem(p, x, y + 0.06, z, r * 0.8, PAL.pyroGold, PAL.pyroOrange, 'tri')
    // 사선 메테오 궤적 — 오른쪽 위 → 왼쪽 아래로 떨어지는 화염 대각선 + 백열 심
    for (k = 0; k < 16; k++) {
      f = k / 15
      px = topX + (x - topX) * f
      py = topY + (y + 0.5 - topY) * f
      pz = topZ + (z - topZ) * f
      dPoint(p, (k % 2 === 0) ? PAL.pyroOrange : PAL.pyroRed, px, py, pz, 2.4, 'FLAME')
      if (k % 3 === 0) dPoint(p, PAL.whiteHot, px, py, pz, 1.4, 'FLAME')
      if (k >= 4 && k % 4 === 0) dPoint(p, PAL.ember, px + 0.5, py - 0.2, pz + 0.3, 2.0, 'SMOKE')
    }
    fxParticle(p, 'FLAME', topX + (x - topX) * 0.45, topY + (y - topY) * 0.45, topZ + (z - topZ) * 0.45, 8, 0.5, 0.4, 0.5, 0.06)
    fxParticle(p, 'LARGE_SMOKE', topX + (x - topX) * 0.35, topY + (y - topY) * 0.35, topZ + (z - topZ) * 0.35, 5, 0.5, 0.4, 0.5, 0.04)
    // 충돌 크레이터 — 갈라진 테두리 3조각 (원이 아닌 부채꼴 3개)
    for (k = 0; k < 3; k++) {
      ang = k * Math.PI * 2 / 3 + 0.3
      arcDust(p, x, y + 0.12, z, r * 0.95, ang, ang + Math.PI * 0.62, 8, PAL.ember, 2.3, 'CRIT', 0.04, 0)
    }
    // 크레이터 분화구 + 분출 스트리크 6+4
    ringDust(p, x, y + 0.10, z, r * 0.32, 8, PAL.ember, 1.6, 'CRIT', 0.02, 0)
    for (k = 0; k < 6; k++) {
      a = k * Math.PI * 2 / 6 + 0.2
      x0 = x + cosSafe(a) * r * 0.45; z0 = z + sinSafe(a) * r * 0.45
      x1 = x + cosSafe(a) * r * 1.18; z1 = z + sinSafe(a) * r * 1.18
      lineDust(p, x0, y + 0.14, z0, x1, y + 0.30, z1, 4, PAL.pyroOrange, 1.9, 'FLAME')
      if (k < 4) {
        a += 0.5
        x0 = x + cosSafe(a) * r * 0.30; z0 = z + sinSafe(a) * r * 0.30
        x1 = x + cosSafe(a) * r * 0.92; z1 = z + sinSafe(a) * r * 0.92
        lineDust(p, x0, y + 0.16, z0, x1, y + 0.26, z1, 4, PAL.pyroGold, 1.3, 'FLAME')
      }
    }
    // 상승 화염 기둥 + 코어 폭발
    spiralDust(p, x, y + 0.2, z, r * 0.5, r * 0.15, 1.3, 12, r * 1.1, PAL.pyroGold, 1.8, 'FLAME', 0)
    burstDust(p, x, y + 0.8, z, 14, 0.12, r * 0.6, PAL.pyroOrange, PAL.whiteHot, 2.3, 1.2, 'FLAME')
    lineDust(p, x, y + 0.2, z, x, y + 2.0, z, 6, PAL.amber, 1.8, 'SMOKE')
    fxParticle(p, 'EXPLOSION', x, y + 0.5, z, 1, 0, 0, 0, 0)
    fxParticle(p, 'FLAME', x, y + 0.6, z, 10, r * 0.4, 0.4, r * 0.4, 0.06)
    fxParticle(p, 'SOUL_FIRE_FLAME', x, y + 0.5, z, 5, r * 0.35, 0.3, r * 0.35, 0.04)
    fxParticle(p, 'LAVA', x, y + 0.4, z, 4, r * 0.3, 0.25, r * 0.3, 0.0)
    fxParticle(p, 'LARGE_SMOKE', x, y + 1.0, z, 5, r * 0.35, 0.4, r * 0.35, 0.03)
    fxParticle(p, 'SMOKE', x, y + 1.6, z, 5, r * 0.4, 0.5, r * 0.4, 0.04)
    fxParticle(p, 'CRIT', x, y + 0.7, z, 5, r * 0.35, 0.3, r * 0.35, 0.12)
    if (hits > 0) fxParticle(p, 'DAMAGE_INDICATOR', x, y + 1.2, z, 4, 0.6, 0.4, 0.6, 0.15)
    fxSoundAt(p, 'ENTITY_GENERIC_EXPLODE', 1.9, 0.85, x, y + 0.5, z)
    fxSoundAt(p, 'ENTITY_GENERIC_EXPLODE', 1.0, 0.65, x, y + 0.5, z)
    fxSoundAt(p, 'ENTITY_BLAZE_SHOOT', 1.2, 0.8, x, y + 1, z)
    fxSoundAt(p, 'BLOCK_ANVIL_LAND', 0.5, 1.2, x, y, z)
    fxSoundAt(p, 'FIREWORK_ROCKET_LARGE_BLAST', 0.8, 1.2, x, y, z)
    fxFlash(p, { x: x, y: y, z: z }, PAL.pyroOrange, PAL.pyroRed, 0.14, 220, 2.4, 'ult', VFX_RADIUS)
    shakeNear(p, 1.15, 300, 24)
  }

  // Lv.30 천벌의 뇌우 (궁극기) — 범위 안 5지점 시차 다중 낙뢰 + 지면 전격 육각진(이중 육각+별)
  //   2026-12-22 지팡이/마도서 분리 — 지팡이 · 천벌의 뇌우(5갈래 다중 낙뢰) /
  //                              마도서 · 종말의 마도서(3연속 비전 집중 빔 + 별빛 대폭발 비네트)
  function fxThunderStorm(p, phase, info) {
    var pp = posOf(p)
    if (!pp) return
    var x = info ? num(info.x, pp.x) : pp.x
    var y = info ? num(info.y, pp.y) : pp.y
    var z = info ? num(info.z, pp.z) : pp.z
    var R = info ? num(info.radius, 7) : 7
    if (!(R > 1)) R = 7
    var strikes = (info && info.strikes && info.strikes.length) ? info.strikes : []
    var hits = info ? num(info.hits, 0) : 0
    var tsStyle = (info && info.style) ? String(info.style) : ''
    if (tsStyle === 'tome') {
      // 마도서 · 종말의 마도서 — 시전자 → 대상 3연속 비전 집중 빔 + 별빛 대폭발 (궁극기)
      var tb, tF, tS, tSx, tSy, tSz, tPx, tPy, tPz, tOff, tUx, tUz
      var eyeY = pp.y + 1.45
      var sdx = x - pp.x, sdy = y - eyeY, sdz = z - pp.z
      var sdl = sqrtSafe(sdx * sdx + sdy * sdy + sdz * sdz)
      if (sdl < 0.01) { sdx = 0; sdy = 0; sdz = 1; sdl = 1 }
      tUx = -sdz / sdl; tUz = sdx / sdl
      var tUl = sqrtSafe(tUx * tUx + tUz * tUz)
      if (tUl < 0.001) { tUx = 1; tUz = 0; tUl = 1 }
      tUx = tUx / tUl; tUz = tUz / tUl
      var beams = info ? Math.max(1, Math.min(5, Math.floor(num(info.beams, 3)))) : 3
      castEmblem(p, pp.x, pp.y + 0.05, pp.z, 2.0, PAL.violetDeep, PAL.magenta, 'hex')
      castEmblem(p, x, y - 0.9, z, Math.max(1.4, R * 1.5), PAL.violet, PAL.white, 'hex')
      for (tb = 0; tb < beams; tb++) {
        tOff = (tb - (beams - 1) / 2) * 0.55
        tSx = pp.x + tUx * tOff; tSy = eyeY + 0.1 * tb; tSz = pp.z + tUz * tOff
        for (tS = 0; tS <= 10; tS++) {
          tF = tS / 10
          tPx = tSx + (x + tUx * tOff * 0.3 - tSx) * tF
          tPy = tSy + (y - tSy) * tF
          tPz = tSz + (z + tUz * tOff * 0.3 - tSz) * tF
          dPoint(p, (tS % 2 === 0) ? PAL.magenta : PAL.violet, tPx, tPy, tPz, 2.3 - tb * 0.15, 'ENCHANT')
          dPoint(p, PAL.white, tPx, tPy, tPz, 1.2, 'END_ROD')
        }
      }
      // 별빛 대폭발 — 대상 주위 이중 고리 + 8각 별 + 상승 별가루
      ringDust(p, x, y, z, R * 1.75, 20, PAL.violet, 2.2, 'ENCHANT', 0.12, 0)
      ringDust(p, x, y, z, R * 1.15, 16, PAL.magenta, 2.3, 'PORTAL', 0.1, 0.4)
      ringDust(p, x, y, z, R * 0.55, 12, PAL.white, 1.8, 'END_ROD', 0.08, 0.8)
      starDust(p, x, y, z, R * 1.25, 8, PAL.white, 1.9, 'END_ROD', 0.3)
      polyDust(p, x, y - 0.5, z, R * 1.5, 6, PAL.magenta, 1.8, 'PORTAL', 0.2)
      spiralDust(p, x, y - 0.5, z, R * 1.3, R * 0.15, 2.0, 22, 4.2, PAL.violet, 2.0, 'ENCHANT', 0)
      spiralDust(p, x, y - 0.3, z, R * 0.8, R * 0.08, 1.5, 14, 3.4, PAL.white, 1.5, 'END_ROD', Math.PI)
      burstDust(p, x, y, z, 24, 0.1, R * 1.45, PAL.magenta, PAL.white, 2.6, 1.4, 'ENCHANT')
      lineDust(p, x, y, z, x, y + 5.0, z, 12, PAL.white, 2.2, 'END_ROD')
      fxParticle(p, 'FLASH', x, y, z, 1, 0, 0, 0, 0)
      fxParticle(p, 'LIGHT', x, y, z, 1, 0, 0, 0, 0)
      fxParticle(p, 'ENCHANT', x, y, z, 18, R * 0.7, R * 0.7, R * 0.7, 0.16)
      fxParticle(p, 'END_ROD', x, y + 0.4, z, 10, R * 0.45, 1.4, R * 0.45, 0.08)
      fxParticle(p, 'FIREWORK', x, y + 0.6, z, 10, R * 0.6, 0.8, R * 0.6, 0.1)
      fxParticle(p, 'PORTAL', x, y, z, 8, R * 0.45, 0.8, R * 0.45, 0.2)
      fxParticle(p, 'CRIT', x, y, z, 8, R * 0.4, 0.5, R * 0.4, 0.18)
      if (hits > 0) fxParticle(p, 'DAMAGE_INDICATOR', x, y + 1.0, z, 4, R * 0.35, 0.5, R * 0.35, 0.15)
      fxSoundAt(p, 'ENTITY_ILLUSIONER_CAST_SPELL', 1.35, 1.35, x, y + 1, z)
      fxSoundAt(p, 'BLOCK_BEACON_ACTIVATE', 1.2, 1.55, x, y, z)
      fxSoundAt(p, 'BLOCK_AMETHYST_BLOCK_CHIME', 1.25, 1.6, x, y, z)
      fxSoundAt(p, 'ENTITY_GENERIC_EXPLODE', 1.5, 1.25, x, y, z)
      fxSoundAt(p, 'FIREWORK_ROCKET_LARGE_BLAST', 0.9, 1.35, x, y, z)
      fxFlash(p, { x: x, y: y, z: z }, PAL.magenta, PAL.violet, 0.16, 260, 2.5, 'ult', VFX_RADIUS)
      shakeNear(p, 1.3, 340, 24)
      return
    }
    var k, i, sx, sz, a, rr
    // 지면 전격 육각진 — 바깥 고리 + 바깥 육각 + 안쪽 육각 + 6각 별
    ringDust(p, x, y + 0.08, z, R * 0.92, 20, PAL.electroCyan, 2.2, 'ELECTRIC_SPARK', 0.05, 0)
    polyDust(p, x, y + 0.14, z, R * 0.78, 6, PAL.electroCyan, 1.9, 'ELECTRIC_SPARK', 0.2)
    hexDust(p, x, y + 0.18, z, R * 0.46, PAL.electroViolet, 1.7, 'END_ROD', 0.5)
    starDust(p, x, y + 0.22, z, R * 0.62, 6, PAL.electroWhite, 1.4, 'END_ROD', 0.3)
    // 5갈래 시차 낙뢰 — 지점마다 크기·높이를 달리한 지그재그 줄기 + 파문 링
    for (i = 0; i < strikes.length && i < 7; i++) {
      sx = num(strikes[i].x, x)
      sz = num(strikes[i].z, z)
      boltDust(p, sx, sz, y + 0.2, 9.0 - i * 0.35, 0.95, 7, PAL.electroViolet, PAL.electroWhite, 2.2, 1.1, 'ELECTRIC_SPARK')
      ringDust(p, sx, y + 0.25, sz, 2.0 - i * 0.15, 8, PAL.electroCyan, 1.9, 'ELECTRIC_SPARK', 0.04, i * 0.4)
      dPoint(p, PAL.electroWhite, sx, y + 0.4, sz, 2.4, 'END_ROD')
    }
    // 중앙 방사 스파크 + 코어 버스트
    rayBurst(p, x, y + 0.3, z, 8, 0.3, R * 0.4, PAL.electroViolet, 1.8, 'ELECTRIC_SPARK', 0.2)
    burstDust(p, x, y + 1.0, z, 16, 0.15, 2.2, PAL.electroViolet, PAL.electroWhite, 2.2, 1.2, 'ELECTRIC_SPARK')
    for (k = 0; k < 4; k++) {
      a = k * Math.PI / 2 + 0.4
      dPoint(p, PAL.electroCyan, x + cosSafe(a) * R * 0.8, y + 2.2 + k * 0.4, z + sinSafe(a) * R * 0.8, 1.8, 'END_ROD')
    }
    fxParticle(p, 'ELECTRIC_SPARK', x, y + 1.2, z, 14, R * 0.4, 1.4, R * 0.4, 0.25)
    fxParticle(p, 'END_ROD', x, y + 1.6, z, 7, R * 0.35, 1.6, R * 0.35, 0.06)
    fxParticle(p, 'CRIT', x, y + 1.0, z, 7, R * 0.4, 0.8, R * 0.4, 0.25)
    fxParticle(p, 'FLASH', x, y + 1.0, z, 1, 0, 0, 0, 0)
    fxParticle(p, 'CLOUD', x, y + 0.3, z, 5, R * 0.4, 0.15, R * 0.4, 0.04)
    fxSoundAt(p, 'ENTITY_LIGHTNING_BOLT_THUNDER', 2.0, 1.0, x, y + 1, z)
    fxSoundAt(p, 'ENTITY_LIGHTNING_BOLT_IMPACT', 1.6, 1.1, x, y + 1, z)
    fxSoundAt(p, 'ENTITY_LIGHTNING_BOLT_IMPACT', 1.1, 0.85, x, y + 1, z)
    fxSoundAt(p, 'BLOCK_ANVIL_LAND', 0.5, 1.4, x, y, z)
    fxSoundAt(p, 'BLOCK_BEACON_ACTIVATE', 0.9, 1.6, x, y, z)
    fxFlash(p, { x: x, y: y, z: z }, PAL.electroCyan, PAL.electroViolet, 0.16, 260, 2.5, 'ult', VFX_RADIUS)
    shakeNear(p, 1.3, 340, 24)
    if (hits > 0) fxParticle(p, 'DAMAGE_INDICATOR', x, y + 1.4, z, 4, R * 0.3, 0.5, R * 0.3, 0.15)
  }

  // ══════════════════════════════════════════════════════════════
  // 도사
  // ══════════════════════════════════════════════════════════════
  // Lv.10 정화의 부적 — 부유하며 회전 비행하는 직사각 부적 3장 궤적 (카드 외곽+금빛 글리프) + 금빛 정화 파동
  // ══════════════════════════════════════════════════════════════
  // 도사 부채 트리 (바람 · 비취-에메랄드-금)
  // ══════════════════════════════════════════════════════════════
  // Lv.10 태풍 깃부채(부채) — 부채 깃처럼 펼쳐지는 4겹 넓은 바람 참격 호 + 에어본 상승 기류
  function fxPureTalismanFan(p, phase, info) {
    var pp = posOf(p)
    if (!pp) return
    var h = info && info.dir ? info.dir : hLook(p)
    var range = info ? num(info.range, 8) : 8
    if (!(range > 1)) range = 8
    var coneDeg = info ? num(info.coneDeg, 110) : 110
    var half = coneDeg * Math.PI / 360
    var hits = info ? num(info.hits, 0) : 0
    var cx = pp.x, cy = pp.y, cz = pp.z
    var i, r, span, a, bx, bz
    castEmblem(p, cx, cy + 0.05, cz, 1.7, PAL.jade, PAL.paleGold, 'diamond')
    // 부채 깃처럼 펼쳐지는 4겹 넓은 바람 참격 호 — 비취 ↔ 에메랄드 + 백열 호
    for (i = 0; i < 4; i++) {
      r = range * (0.32 + i * 0.21)
      span = half * (0.72 + i * 0.09)
      frontArc(p, cx, cy + 0.86 + i * 0.15, cz, h, r, span, 13 + i * 2, (i % 2 === 0) ? PAL.emerald : PAL.jade, 2.2, 'SWEEP_ATTACK', 0.08)
      frontArc(p, cx, cy + 1.06 + i * 0.12, cz, h, r * 0.95, span * 0.84, 7, PAL.whiteHot, 1.1, 'END_ROD', 0.04)
    }
    // 깃춤 결 — 바깥 호에서 부채살처럼 뻗는 5줄기
    for (i = -2; i <= 2; i++) {
      a = Math.atan2(h.z, h.x) + i * half * 0.42
      lineDust(p, cx + cosSafe(a) * 0.8, cy + 0.95, cz + sinSafe(a) * 0.8,
        cx + cosSafe(a) * range * 0.95, cy + 1.05, cz + sinSafe(a) * range * 0.95,
        7, (i === 0) ? PAL.whiteHot : PAL.mint, 1.4, 'END_ROD')
    }
    // 에어본 상승 기류 — 바닥에서 위로 쓸어 올리는 나선 3줄기
    for (i = 0; i < 3; i++) {
      a = Math.atan2(h.z, h.x) + (i - 1) * 0.5
      bx = cx + cosSafe(a) * range * 0.45; bz = cz + sinSafe(a) * range * 0.45
      spiralDust(p, bx, cy + 0.25, bz, 0.7, 0.2, 1.1, 8, 2.6, (i === 1) ? PAL.emerald : PAL.jade, 1.6, 'SPORE_BLOSSOM_AIR', i * 1.5)
    }
    burstDust(p, cx + h.x * 2.2, cy + 1.2, cz + h.z * 2.2, 10, 0.15, 1.2, PAL.emerald, PAL.jade, 2.0, 1.1, 'SWEEP_ATTACK')
    fxParticle(p, 'SWEEP_ATTACK', cx + h.x * 2.4, cy + 1.1, cz + h.z * 2.4, 7, 1.2, 0.35, 1.2, 0.03)
    fxParticle(p, 'CLOUD', cx + h.x * 2.0, cy + 0.5, cz + h.z * 2.0, 8, 1.2, 0.25, 1.2, 0.05)
    fxParticle(p, 'CHERRY_LEAVES', cx + h.x * 1.4, cy + 1.2, cz + h.z * 1.4, 5, 1.0, 0.4, 1.0, 0.02)
    if (hits > 0) fxParticle(p, 'CRIT', cx + h.x * 2.2, cy + 1.2, cz + h.z * 2.2, 5, 0.6, 0.5, 0.6, 0.15)
    fxSound(p, 'ENTITY_PLAYER_ATTACK_SWEEP', 1.4, 0.95)
    fxSound(p, 'ITEM_TRIDENT_RIPTIDE_2', 1.0, 1.2)
    fxSound(p, 'BLOCK_AMETHYST_BLOCK_CHIME', 0.85, 1.35)
    fxSound(p, 'ENTITY_PLAYER_ATTACK_STRONG', 0.8, 1.15)
    fxFlash(p, pp, PAL.emerald, PAL.jade, 0.06, 150, 0.9, 'hit', VFX_RADIUS)
    shakeNear(p, 0.4, 160, 0)
  }

  // Lv.20 돌풍 소용돌이(부채) — 솟아오르는 회오리 기둥 + 1초 틱마다 안쪽으로 빨려 드는 나선 링
  function fxSpiritTotemFan(p, phase, info) {
    var pp = posOf(p)
    if (!pp) return
    var x = info ? num(info.x, pp.x) : pp.x
    var y = info ? num(info.y, pp.y) : pp.y
    var z = info ? num(info.z, pp.z) : pp.z
    var r = info ? num(info.radius, 4.5) : 4.5
    if (!(r > 1)) r = 4.5
    var k
    if (phase === 'tick') {
      // 1초마다 — 안쪽으로 빨려 드는 나선 2겹 + 확산 충격 고리(끌기·둔화 CC)
      ringDust(p, x, y + 0.10, z, r * 0.88, 10, PAL.emerald, 1.6, 'SWEEP_ATTACK', 0.03, 0.2)
      ringDust(p, x, y + 0.14, z, r * 0.5, 7, PAL.jade, 1.3, 'END_ROD', 0.02, 0.5)
      for (k = 0; k < 2; k++) {
        spiralDust(p, x, y + 0.25, z, r * 0.78, r * 0.14, 1.1, 9, 2.4, (k === 0) ? PAL.emerald : PAL.mint, 1.5, 'SWEEP_ATTACK', k * 3.14)
      }
      burstDust(p, x, y + 1.2, z, 4, 0.05, 0.5, PAL.emerald, PAL.jade, 1.5, 1.0, 'CLOUD')
      fxParticle(p, 'CLOUD', x, y + 0.8, z, 3, r * 0.4, 0.3, r * 0.4, 0.02)
      fxParticle(p, 'SPORE_BLOSSOM_AIR', x, y + 1.2, z, 3, 0.3, 0.4, 0.3, 0.02)
      fxSoundAt(p, 'BLOCK_AMETHYST_BLOCK_CHIME', 0.4, 1.5, x, y + 1, z)
      return
    }
    castEmblem(p, x, y + 0.05, z, r * 0.72, PAL.jade, PAL.paleGold, 'hex')
    // 거대 회오리 기둥 — 바닥 반경에서 꼭대기로 좁아지며 도는 나선 4겹
    for (k = 0; k < 4; k++) {
      spiralDust(p, x, y + 0.15, z, r * (0.95 - k * 0.06), r * 0.12, 1.6, 15, 3.2 + k * 0.3, (k % 2 === 0) ? PAL.emerald : PAL.jade, 1.9, 'SWEEP_ATTACK', k * 1.57)
      spiralDust(p, x, y + 0.2, z, r * (0.6 - k * 0.04), 0.1, 1.3, 8, 2.8 + k * 0.25, PAL.mint, 1.3, 'END_ROD', k * 1.57 + 0.8)
    }
    // 바닥 소용돌이 고리 3겹 + 안쪽 끌림 결
    ringDust(p, x, y + 0.1, z, r * 0.95, 16, PAL.emerald, 1.9, 'SWEEP_ATTACK', 0.04, 0)
    ringDust(p, x, y + 0.14, z, r * 0.66, 12, PAL.jade, 1.7, 'SWEEP_ATTACK', 0.03, 0.4)
    ringDust(p, x, y + 0.18, z, r * 0.34, 8, PAL.paleGold, 1.4, 'END_ROD', 0.02, 0.8)
    // 중앙 눈 — 솟아오르는 회오리 코어
    lineDust(p, x, y + 0.3, z, x, y + 3.6, z, 9, PAL.emerald, 2.0, 'CLOUD')
    dPoint(p, PAL.whiteHot, x, y + 3.3, z, 2.2, 'END_ROD')
    burstDust(p, x, y + 1.4, z, 10, 0.1, 0.9, PAL.emerald, PAL.mint, 2.0, 1.1, 'CLOUD')
    fxParticle(p, 'CLOUD', x, y + 1.4, z, 8, r * 0.35, 0.6, r * 0.35, 0.03)
    fxParticle(p, 'SWEEP_ATTACK', x, y + 1.0, z, 5, r * 0.4, 0.3, r * 0.4, 0.03)
    fxParticle(p, 'SPORE_BLOSSOM_AIR', x, y + 1.4, z, 5, r * 0.3, 0.5, r * 0.3, 0.02)
    fxParticle(p, 'END_ROD', x, y + 0.3, z, 4, r * 0.3, 0.05, r * 0.3, 0.0)
    fxSound(p, 'BLOCK_BEACON_ACTIVATE', 1.1, 1.3)
    fxSound(p, 'BLOCK_BREWING_STAND_BREW', 1.0, 1.25)
    fxSound(p, 'ITEM_TRIDENT_RIPTIDE_1', 0.8, 1.1)
    fxFlash(p, { x: x, y: y, z: z }, PAL.emerald, PAL.jade, 0.07, 170, 1.0, 'soft', VFX_RADIUS)
  }

  // Lv.30 천풍 대선풍(부채 · 궁극기) — 거대 비취-황금 회오리 폭풍 기둥 + 여섯 방향 바람 칼날 + 비네트
  function fxImmortalPalaceFan(p, phase, info) {
    var pp = posOf(p)
    if (!pp) return
    var x = info ? num(info.x, pp.x) : pp.x
    var y = info ? num(info.y, pp.y) : pp.y
    var z = info ? num(info.z, pp.z) : pp.z
    var R = info ? num(info.radius, 8) : 8
    if (!(R > 1.5)) R = 8
    var hits = info ? num(info.hits, 0) : 0
    var k, hh, a, px, pz, sc
    castEmblem(p, x, y + 0.05, z, R * 0.22, PAL.jade, PAL.paleGold, 'hex')
    // 바닥 거대 비취-황금 회오리 문양 3층 — 바깥 비취 · 중간 에메랄드 · 안쪽 금
    ringDust(p, x, y + 0.1, z, R * 0.96, 18, PAL.jade, 2.2, 'SWEEP_ATTACK', 0.05, 0)
    ringDust(p, x, y + 0.14, z, R * 0.7, 14, PAL.emerald, 2.0, 'SWEEP_ATTACK', 0.04, 0.35)
    ringDust(p, x, y + 0.18, z, R * 0.42, 10, PAL.paleGold, 1.8, 'END_ROD', 0.03, 0.7)
    hexDust(p, x, y + 0.22, z, R * 0.55, PAL.gold, 1.5, 'END_ROD', 0.2)
    // 거대 회오리 폭풍 기둥 — 5겹 나선이 하늘로 치솟는다 (비취-에메랄드-금-백열)
    for (k = 0; k < 5; k++) {
      sc = 1 - k * 0.11
      spiralDust(p, x, y + 0.2, z, R * 0.9 * sc, R * 0.1, 1.8, 13, 4.4 + k * 0.45, (k % 2 === 0) ? PAL.emerald : PAL.jade, 2.1, 'SWEEP_ATTACK', k * 1.26)
      if (k < 3) spiralDust(p, x, y + 0.24, z, R * 0.62 * sc, R * 0.06, 1.4, 8, 4.0 + k * 0.4, (k % 2 === 0) ? PAL.paleGold : PAL.whiteHot, 1.4, 'END_ROD', k * 1.26 + 0.8)
    }
    // 위로 치솟는 폭풍 눈 — 중앙 백열 기둥 + 정수리 별빛
    lineDust(p, x, y + 0.3, z, x, y + 6.2, z, 11, PAL.jade, 2.1, 'END_ROD')
    lineDust(p, x, y + 0.6, z, x, y + 5.4, z, 7, PAL.paleGold, 1.5, 'GLOW')
    dPoint(p, PAL.whiteHot, x, y + 6.4, z, 2.6, 'END_ROD')
    starDust(p, x, y + 6.35, z, 1.1, 6, PAL.paleGold, 1.6, 'GLOW', 0.25)
    // 여섯 방향 폭풍 깃터 참격 — 회오리에서 사방으로 뻗는 비취-금 바람 칼날
    for (k = 0; k < 6; k++) {
      a = k * Math.PI / 3 + 0.26
      px = x + cosSafe(a) * R * 0.92
      pz = z + sinSafe(a) * R * 0.92
      lineDust(p, x + cosSafe(a) * 0.8, y + 1.3, z + sinSafe(a) * 0.8, px, y + 1.6, pz, 7, (k % 2 === 0) ? PAL.mint : PAL.emerald, 1.8, 'SWEEP_ATTACK')
      for (hh = 0; hh < 2; hh++) dPoint(p, PAL.jade, px, y + 0.7 + hh * 1.3, pz, 1.9, 'GLOW')
      dPoint(p, PAL.paleGold, px, y + 3.6, pz, 1.7, 'END_ROD')
    }
    // 승천하는 회오리 잔상 3겹 — 위로 말려 올라가는 바람 잔상·꽃잎
    spiralDust(p, x, y + 0.3, z, R * 0.7, R * 0.1, 1.3, 10, 4.8, PAL.mint, 1.7, 'CLOUD', 0)
    spiralDust(p, x, y + 0.35, z, R * 0.5, R * 0.06, 1.2, 8, 5.0, PAL.leaf, 1.5, 'SPORE_BLOSSOM_AIR', 2.1)
    spiralDust(p, x, y + 0.4, z, R * 0.36, 0.05, 1.1, 7, 5.2, PAL.petal, 1.4, 'CHERRY_LEAVES', 4.2)
    burstDust(p, x, y + 1.6, z, 12, 0.2, 1.6, PAL.emerald, PAL.whiteHot, 2.3, 1.3, 'SWEEP_ATTACK')
    // 바람 소용돌이 파티클
    fxParticle(p, 'SWEEP_ATTACK', x, y + 1.2, z, 8, R * 0.55, 0.5, R * 0.55, 0.04)
    fxParticle(p, 'CLOUD', x, y + 1.4, z, 8, R * 0.45, 0.8, R * 0.45, 0.04)
    fxParticle(p, 'SPORE_BLOSSOM_AIR', x, y + 1.8, z, 6, R * 0.4, 0.7, R * 0.4, 0.02)
    fxParticle(p, 'CHERRY_LEAVES', x, y + 2.4, z, 5, R * 0.35, 0.6, R * 0.35, 0.02)
    fxParticle(p, 'ENCHANT', x, y + 1.6, z, 5, 0.8, 1.0, 0.8, 0.15)
    fxParticle(p, 'END_ROD', x, y + 0.4, z, 5, R * 0.35, 0.1, R * 0.35, 0.0)
    fxParticle(p, 'GLOW', x, y + 1.4, z, 5, R * 0.3, 0.7, R * 0.3, 0.0)
    if (hits > 0) fxParticle(p, 'CRIT', x, y + 1.4, z, 4, R * 0.3, 0.6, R * 0.3, 0.12)
    fxSound(p, 'BLOCK_BEACON_ACTIVATE', 1.5, 1.15)
    fxSound(p, 'BLOCK_BEACON_POWER_SELECT', 1.1, 1.4)
    fxSound(p, 'ENTITY_PLAYER_ATTACK_SWEEP', 1.3, 0.85)
    fxSound(p, 'BLOCK_AMETHYST_BLOCK_CHIME', 1.2, 1.25)
    fxSound(p, 'ITEM_TRIDENT_RIPTIDE_3', 1.0, 1.0)
    fxSound(p, 'BLOCK_NOTE_BLOCK_CHIME', 0.95, 1.4)
    fxFlash(p, { x: x, y: y, z: z }, PAL.emerald, PAL.paleGold, 0.15, 250, 2.2, 'ult', VFX_RADIUS)
    shakeNear(p, 0.7, 260, 24)
  }

  function fxPureTalisman(p, phase, info) {
    if (info && String(info.style) === 'fan') { fxPureTalismanFan(p, phase, info); return }
    var pp = posOf(p)
    if (!pp) return
    var eyeY = eyeYOf(p, pp)
    var sx = pp.x, sy = eyeY, sz = pp.z
    var yaw = info ? num(info.yaw, 0) : 0
    var pitch = info ? num(info.pitch, 0) : 0
    var rays = info ? Math.max(1, Math.min(5, Math.floor(num(info.rays, 3)))) : 3
    var spread = info ? num(info.spread, 16) : 16
    var range = info ? num(info.range, 14) : 14
    if (!(range > 2)) range = 14
    if (range > 16) range = 16
    var hits = info ? num(info.hits, 0) : 0
    var cleansed = info ? num(info.cleansed, 0) : 0
    var cp = cosSafe(pitch * Math.PI / 180), sp = sinSafe(pitch * Math.PI / 180)
    var r, off, yw, dx, dy, dz, j, t, f, rot
    var ux, uy, uz, vx, vy, vz, ul
    var lux, luy, luz, sux, suy, suz, px, py, pz
    castEmblem(p, pp.x, pp.y + 0.05, pp.z, 1.6, PAL.jade, PAL.paleGold, 'diamond')
    // 부적 3장 궤적 — 갈래마다 부유·회전하는 직사각 카드 3장 (직사각 외곽 8점 + 금빛 중심 글리프)
    for (r = 0; r < rays; r++) {
      off = (r - (rays - 1) / 2) * spread * Math.PI / 180
      yw = yaw * Math.PI / 180 + off
      dx = -sinSafe(yw) * cp; dy = -sp; dz = cosSafe(yw) * cp
      ux = -dz; uy = 0; uz = dx
      ul = sqrtSafe(ux * ux + uz * uz)
      if (ul < 0.001) { ux = 1; uy = 0; uz = 0; ul = 1 }
      ux = ux / ul; uz = uz / ul
      vx = dy * uz - dz * uy; vy = dz * ux - dx * uz; vz = dx * uy - dy * ux
      for (j = 0; j < 3; j++) {
        f = 0.32 + j * 0.27
        t = range * f
        px = sx + dx * t; py = sy + dy * t + 0.05; pz = sz + dz * t
        rot = r * 1.1 + j * 0.95 + 0.3
        // 카드의 긴 축·짧은 축을 비행 축 둘레로 회전시켜 '부유하며 회전 비행' 표현
        lux = ux * cosSafe(rot) + vx * sinSafe(rot)
        luy = uy * cosSafe(rot) + vy * sinSafe(rot)
        luz = uz * cosSafe(rot) + vz * sinSafe(rot)
        sux = -ux * sinSafe(rot) + vx * cosSafe(rot)
        suy = -uy * sinSafe(rot) + vy * cosSafe(rot)
        suz = -uz * sinSafe(rot) + vz * cosSafe(rot)
        cardDust(p, px, py, pz, lux, luy, luz, sux, suy, suz, 0.34, 0.19, PAL.jade, 1.8, 'ENCHANT')
        dPoint(p, PAL.paleGold, px, py, pz, 1.5, 'END_ROD')
      }
    }
    // 금빛 정화 파동 — 시전자 주위로 퍼지는 두 겹 + 떠오르는 잎
    ringDust(p, pp.x, pp.y + 0.1, pp.z, 1.8, 14, PAL.jade, 1.8, 'ENCHANT', 0.04, 0)
    ringDust(p, pp.x, pp.y + 0.14, pp.z, 3.0, 16, PAL.paleGold, 1.6, 'END_ROD', 0.05, 0.3)
    spiralDust(p, pp.x, pp.y + 0.2, pp.z, 1.6, 0.3, 1.2, 12, 2.0, PAL.leaf, 1.5, 'VILLAGER_HAPPY', 0)
    burstDust(p, pp.x, pp.y + 1.1, pp.z, 10, 0.1, 0.9, PAL.jade, PAL.paleGold, 1.8, 1.1, 'ENCHANT')
    fxParticle(p, 'ENCHANT', pp.x, pp.y + 1.1, pp.z, 10, 1.2, 0.7, 1.2, 0.25)
    fxParticle(p, 'HAPPY_VILLAGER', pp.x, pp.y + 0.9, pp.z, 6, 1.1, 0.4, 1.1, 0.02)
    fxParticle(p, 'END_ROD', sx, sy, sz, 5, 0.3, 0.3, 0.3, 0.03)
    if (hits > 0) fxParticle(p, 'CRIT', sx, sy, sz, 4, 0.3, 0.3, 0.3, 0.12)
    if (cleansed > 0) fxParticle(p, 'TOTEM_OF_UNDYING', pp.x, pp.y + 1.3, pp.z, 3, 0.4, 0.5, 0.4, 0.04)
    fxSound(p, 'BLOCK_ENCHANTMENT_TABLE_USE', 1.2, 1.2)
    fxSound(p, 'BLOCK_NOTE_BLOCK_CHIME', 0.8, 1.6)
    fxSound(p, 'BLOCK_AMETHYST_BLOCK_CHIME', 0.9, 1.4)
    fxSound(p, 'ENTITY_PLAYER_ATTACK_SWEEP', 0.7, 1.4)
    fxFlash(p, pp, PAL.jade, PAL.paleGold, 0.06, 150, 0.9, 'hit', VFX_RADIUS)
    shakeNear(p, 0.35, 140, 0)
  }

  // Lv.20 신수 등불 — 중앙에 떠오르는 등불 코어 기둥 + 주기적 확산 파동 링 (발동 + 1초 틱)
  function fxSpiritTotem(p, phase, info) {
    if (info && String(info.style) === 'fan') { fxSpiritTotemFan(p, phase, info); return }
    var pp = posOf(p)
    if (!pp) return
    var x = info ? num(info.x, pp.x) : pp.x
    var y = info ? num(info.y, pp.y) : pp.y
    var z = info ? num(info.z, pp.z) : pp.z
    var r = info ? num(info.radius, 4.5) : 4.5
    if (!(r > 1)) r = 4.5
    if (phase === 'tick') {
      // 1초마다 — 확산 파동 링 2겹 + 등불 코어 숨쉬기
      ringDust(p, x, y + 0.10, z, r * 0.86, 10, PAL.jade, 1.6, 'GLOW', 0.03, 0.2)
      ringDust(p, x, y + 0.14, z, r * 0.45, 6, PAL.paleGold, 1.2, 'END_ROD', 0.02, 0.5)
      spiralDust(p, x, y + 0.2, z, 0.7, 0.2, 0.9, 8, 1.8, PAL.leaf, 1.4, 'SPORE_BLOSSOM_AIR', 0)
      burstDust(p, x, y + 1.1, z, 4, 0.05, 0.4, PAL.jade, PAL.paleGold, 1.5, 1.0, 'GLOW')
      fxParticle(p, 'GLOW', x, y + 1.2, z, 3, 0.3, 0.4, 0.3, 0.0)
      fxParticle(p, 'SOUL', x, y + 1.0, z, 2, 0.25, 0.4, 0.25, 0.02)
      fxParticle(p, 'END_ROD', x, y + 0.4, z, 3, 0.3, 0.05, 0.3, 0.0)
      fxSoundAt(p, 'BLOCK_AMETHYST_BLOCK_CHIME', 0.4, 1.5, x, y + 1, z)
      return
    }
    var k, a, hh
    castEmblem(p, x, y + 0.05, z, r * 0.72, PAL.jade, PAL.paleGold, 'hex')
    // 중앙에 떠오르는 등불 코어 기둥 — 지면에서 y+3.0까지 솟는 옥빛 심지 + 금빛 내곽
    lineDust(p, x, y + 0.25, z, x, y + 3.0, z, 9, PAL.jade, 2.0, 'GLOW')
    lineDust(p, x, y + 0.55, z, x, y + 2.75, z, 7, PAL.paleGold, 1.3, 'END_ROD')
    // 등불 코어 — y+2.45에 떠 있는 별빛 심지 + 코어 버스트
    dPoint(p, PAL.whiteHot, x, y + 2.45, z, 2.4, 'END_ROD')
    starDust(p, x, y + 2.45, z, 0.44, 6, PAL.paleGold, 1.5, 'GLOW', 0.2)
    burstDust(p, x, y + 2.45, z, 12, 0.08, 0.62, PAL.jade, PAL.paleGold, 1.8, 1.1, 'GLOW')
    // 주기적 확산 파동 링 — 3겹 (안쪽 → 바깥)
    ringDust(p, x, y + 0.10, z, r * 0.35, 10, PAL.leaf, 1.7, 'GLOW', 0.03, 0)
    ringDust(p, x, y + 0.14, z, r * 0.65, 14, PAL.jade, 1.9, 'GLOW', 0.04, 0.3)
    ringDust(p, x, y + 0.18, z, r * 0.92, 18, PAL.paleGold, 1.9, 'END_ROD', 0.05, 0.6)
    // 떠오르는 꽃잎·영혼불
    spiralDust(p, x, y + 0.3, z, 0.9, 0.25, 1.5, 14, 2.4, PAL.leaf, 1.6, 'SPORE_BLOSSOM_AIR', 0)
    spiralDust(p, x, y + 0.3, z, 0.6, 0.15, 1.2, 10, 2.6, PAL.petal, 1.4, 'CHERRY_LEAVES', Math.PI)
    burstDust(p, x, y + 1.3, z, 10, 0.1, 0.8, PAL.jade, PAL.paleGold, 1.9, 1.1, 'GLOW')
    fxParticle(p, 'GLOW', x, y + 2.3, z, 8, 0.4, 0.5, 0.4, 0.0)
    fxParticle(p, 'SOUL', x, y + 2.0, z, 6, 0.3, 0.45, 0.3, 0.02)
    fxParticle(p, 'SPORE_BLOSSOM_AIR', x, y + 0.9, z, 6, r * 0.35, 0.3, r * 0.35, 0.01)
    fxParticle(p, 'END_ROD', x, y + 0.3, z, 5, r * 0.3, 0.05, r * 0.3, 0.0)
    fxParticle(p, 'CHERRY_LEAVES', x, y + 1.6, z, 5, r * 0.35, 0.3, r * 0.35, 0.02)
    fxSound(p, 'BLOCK_BEACON_ACTIVATE', 1.15, 1.35)
    fxSound(p, 'BLOCK_BREWING_STAND_BREW', 1.15, 1.15)
    fxSound(p, 'FIREWORK_ROCKET_TWINKLE', 0.65, 1.55)
    fxSound(p, 'ENTITY_PLAYER_LEVELUP', 0.7, 1.5)
    fxFlash(p, { x: x, y: y, z: z }, PAL.jade, PAL.paleGold, 0.07, 180, 1.1, 'soft', VFX_RADIUS)
    // 신수 등불은 카메라를 흔들지 않는다
  }

  // Lv.30 선인의 천궁 (궁극기) — 하늘로 열리는 3층 동심 육각 천궁 문양 + 상승 빛기둥 + 승천 꽃잎
  function fxImmortalPalace(p, phase, info) {
    if (info && String(info.style) === 'fan') { fxImmortalPalaceFan(p, phase, info); return }
    var pp = posOf(p)
    if (!pp) return
    var x = info ? num(info.x, pp.x) : pp.x
    var y = info ? num(info.y, pp.y) : pp.y
    var z = info ? num(info.z, pp.z) : pp.z
    var R = info ? num(info.radius, 9) : 9
    if (!(R > 1.5)) R = 9
    var affected = info ? num(info.affected, 1) : 1
    var k, a, px, pz, hh
    castEmblem(p, x, y + 0.05, z, R * 0.22, PAL.jade, PAL.paleGold, 'hex')
    // 3층 동심 육각 천궁 문양 — 바깥(비취) · 중간(금빛) · 안쪽(백열) 회전 위상 차
    hexDust(p, x, y + 0.12, z, R * 0.96, PAL.jade, 2.2, 'GLOW', 0)
    hexDust(p, x, y + 0.17, z, R * 0.62, PAL.paleGold, 1.9, 'END_ROD', 0.35)
    hexDust(p, x, y + 0.22, z, R * 0.30, PAL.whiteHot, 1.5, 'END_ROD', 0.70)
    starDust(p, x, y + 0.26, z, R * 0.78, 6, PAL.gold, 1.5, 'GLOW', 0.15)
    ringDust(p, x, y + 0.28, z, R * 0.16, 8, PAL.whiteHot, 1.4, 'END_ROD', 0.02, 0.6)
    // 상승 빛기둥 — 중앙 거대 기둥 + 여섯 기둥
    lineDust(p, x, y + 0.3, z, x, y + 5.2, z, 12, PAL.paleGold, 2.0, 'END_ROD')
    lineDust(p, x, y + 0.5, z, x, y + 4.6, z, 8, PAL.jade, 1.6, 'GLOW')
    dPoint(p, PAL.whiteHot, x, y + 5.35, z, 2.2, 'END_ROD')
    for (k = 0; k < 6; k++) {
      a = k * Math.PI / 3 + 0.26
      px = x + cosSafe(a) * R * 0.72
      pz = z + sinSafe(a) * R * 0.72
      for (hh = 0; hh < 3; hh++) dPoint(p, PAL.jade, px, y + 0.55 + hh * 0.95, pz, 1.8, 'GLOW')
      dPoint(p, PAL.paleGold, px, y + 3.35, pz, 1.5, 'END_ROD')
      dPoint(p, PAL.whiteHot, px, y + 3.55, pz, 1.9, 'END_ROD')
    }
    // 승천 꽃잎·빛 알갱이 소용돌이 3겹
    spiralDust(p, x, y + 0.2, z, R * 0.62, R * 0.18, 1.15, 14, 3.2, PAL.leaf, 1.8, 'SPORE_BLOSSOM_AIR', 0)
    spiralDust(p, x, y + 0.25, z, R * 0.46, 0.15, 0.95, 10, 3.4, PAL.paleGold, 1.5, 'END_ROD', 2.1)
    spiralDust(p, x, y + 0.3, z, R * 0.34, 0.1, 0.85, 10, 3.6, PAL.petal, 1.5, 'CHERRY_LEAVES', 4.2)
    burstDust(p, x, y + 1.4, z, 14, 0.15, 1.4, PAL.jade, PAL.whiteHot, 2.1, 1.2, 'GLOW')
    fxParticle(p, 'TOTEM_OF_UNDYING', x, y + 1.6, z, 8, 0.8, 0.8, 0.8, 0.05)
    fxParticle(p, 'HEART', x, y + 1.5, z, 8, R * 0.35, 0.6, R * 0.35, 0.02)
    fxParticle(p, 'ENCHANT', x, y + 1.4, z, 8, 0.8, 1.0, 0.8, 0.15)
    fxParticle(p, 'END_ROD', x, y + 0.4, z, 7, R * 0.35, 0.1, R * 0.35, 0.0)
    fxParticle(p, 'GLOW', x, y + 1.2, z, 7, R * 0.3, 0.6, R * 0.3, 0.0)
    fxParticle(p, 'FIREWORK', x, y + 1.2, z, 6, R * 0.3, 0.7, R * 0.3, 0.05)
    fxParticle(p, 'CHERRY_LEAVES', x, y + 2.0, z, 5, R * 0.3, 0.6, R * 0.3, 0.02)
    if (affected > 1) fxParticle(p, 'HEART', x, y + 2.2, z, 2, 0.5, 0.4, 0.5, 0.02)
    fxSound(p, 'BLOCK_BEACON_ACTIVATE', 1.5, 1.2)
    fxSound(p, 'BLOCK_BEACON_POWER_SELECT', 1.1, 1.5)
    fxSound(p, 'BLOCK_ENCHANTMENT_TABLE_USE', 1.1, 1.05)
    fxSound(p, 'BLOCK_AMETHYST_BLOCK_CHIME', 1.2, 1.25)
    fxSound(p, 'BLOCK_NOTE_BLOCK_CHIME', 0.95, 1.4)
    fxSound(p, 'ENTITY_EXPERIENCE_ORB_PICKUP', 0.85, 1.2)
    fxFlash(p, { x: x, y: y, z: z }, PAL.jade, PAL.paleGold, 0.15, 260, 2.2, 'ult', VFX_RADIUS)
    shakeNear(p, 0.45, 220, 24)
  }

  // ── RRPG 4직업 Lv.5 스킬 전용 고퀄 3D 이펙트 (2026-12-25) ────────────
  //   RpgSkillLv5Fx_Client_v1.js → raks_mobs RaksFx.lv5(kind, ...) (가산 3D 리본·기둥·충격파 링·결정 빌보드).
  //   · RpgSkill_Server_v1.tryCast 가 실행 동안 FX.castSid 에 원형 스킬 id 를 심고 바로 지운다(동기 1회).
  //   · castSid 가 Lv.5 16종이면 기존 tierEmit/base emit 대신 이 전용 3D 연출 + 사운드만 낸다(스킬 효과·수치는 무변경).
  //   · RRPG 차원(kubejs:rrpg · rrpg_boss) 전용 — 생활 월드 100% OFF · 32블록 안 RRPG 플레이어에게만 전송.
  //   · 함수 이름이 fx* 가 아니어야 tier_qa 의 25스킬 사운드 세트 수집(수=25)과 섞이지 않는다.
  var CH_LV5 = 'rpg:lv5fx'
  var LV5_RADIUS = 32
  var LV5_IDS = {
    w_sweep: 1, w_quake: 1, w_guard: 1, w_roar: 1,
    r_stab: 1, r_dash: 1, r_shadow: 1, r_veil: 1,
    a_volley: 1, a_pierce: 1, a_rain: 1, a_trap: 1,
    m_fire5: 1, m_ice: 1, m_talisman: 1, m_ward5: 1
  }
  // RaksFx.LV5_* 상수와 1:1 (mods-src/raks_mobs RaksFx.java · RaksFxRenderer.drawLv5)
  //   2026-12-25 도적 1차 리워크: r_stab 16(연속 찌르기) · r_dash 17(그림자 이동) · r_shadow 18(암습) · r_veil 19(연막)
  //   기존 kind 4~7(독 칼날·옛 그림자 이동·난도질·전투 집중)의 Java 렌더러는 보존되지만 이제 쓰이지 않는다.
  var LV5_KIND = {
    w_sweep: 0, w_quake: 1, w_guard: 2, w_roar: 3,
    r_stab: 16, r_dash: 17, r_shadow: 18, r_veil: 19,
    a_volley: 8, a_pierce: 9, a_rain: 10, a_trap: 11,
    m_fire5: 12, m_ice: 13, m_talisman: 14, m_ward5: 15
  }
  var LV5_COL = {
    teal: 0x2FD8D0, gold: 0xFFC83A, crimson: 0xE03A32, amber: 0xFFA43A,
    violet: 0x9B5CFF, violetDeep: 0x5B21B6, steel: 0xBFE6FF, poison: 0x8CFF4A,
    emerald: 0x2BE08A, leaf: 0x8CFF6A, cyan: 0x5FE8FF, ice: 0x6FD8FF, iceWhite: 0xEAF9FF,
    flame: 0xFF7A2A, fireGold: 0xFFE08A, jade: 0x7FF0D0, talismanGold: 0xFFE38A,
    white: 0xFFFBE8
  }
  var LV5_ENV = { sent: 0, last: null }

  function lv5Send(p, cx, cy, cz, payload) {
    if (!p) return 0
    var server = null
    try { server = p.server } catch (e0) { server = null }
    var players = playersOf(server)
    var r = LV5_RADIUS
    var sent = 0
    var i, q, qp, dx, dz
    for (i = 0; i < players.length; i++) {
      q = players[i]
      if (!q) continue
      if (entityDimId(q) !== DIM) continue
      qp = posOf(q)
      if (!qp) continue
      dx = qp.x - cx; dz = qp.z - cz
      if (dx * dx + dz * dz > r * r) continue
      if (typeof q.sendData !== 'function') continue
      try { q.sendData(CH_LV5, payload); sent++ } catch (e1) { warnOnce('lv5Send', e1) }
    }
    return sent
  }
  function lv5Fx(p, sid, kind, x, y, z, yawDeg, radius, durMs, delayMs, color, color2, aux) {
    if (!p) return 0
    if (entityDimId(p) !== DIM) return 0
    var payload = {
      sid: String(sid || ''),
      kind: Math.max(0, Math.min(19, Math.floor(num(kind, 0)))),
      x: Math.round(num(x, 0) * 100) / 100,
      y: Math.round(num(y, 64) * 1000) / 1000,
      z: Math.round(num(z, 0) * 100) / 100,
      yaw: Math.round(num(yawDeg, 0) * 10) / 10,
      radius: Math.round(num(radius, 3) * 100) / 100,
      durMs: Math.max(160, Math.min(5000, Math.round(num(durMs, 640)))),
      delayMs: Math.max(0, Math.min(3000, Math.round(num(delayMs, 0)))),
      color: Math.floor(num(color, 0xFFFFFF)) & 0xFFFFFF,
      color2: Math.floor(num(color2, 0xFFFFFF)) & 0xFFFFFF,
      aux: Math.round(num(aux, 0) * 100) / 100,
      v: 1
    }
    var n = lv5Send(p, num(x, 0), num(y, 64), num(z, 0), payload)
    LV5_ENV.sent += n
    LV5_ENV.last = payload
    return n
  }

  // 스킬 1회의 3D 이펙트 + 사운드. 처리했으면 true.
  function lv5Emit(p, sid, baseId, phase, info) {
    if (!p) return false
    if (!LV5_IDS[sid]) return false
    if (entityDimId(p) !== DIM) return false
    if (phase === 'tick') return false
    var a = info || {}
    var pos = posOf(p)
    if (!pos) return false
    var yaw = yawDegOf(p)
    var pitch = pitchDegOf(p)
    var eyeY = eyeYOf(p, pos)
    var kind = LV5_KIND[sid]
    var C = LV5_COL
    var r = 0
    var sx = pos.x, sy = pos.y, sz = pos.z
    if (sid === 'w_sweep') {
      r = num(a.radius, 4.6); if (!(r > 0.5)) r = 4.6
      lv5Fx(p, sid, kind, pos.x, pos.y, pos.z, yaw, r * 1.08, 580, 0, C.gold, C.teal, 0)
      fxSound(p, 'ENTITY_PLAYER_ATTACK_SWEEP', 1.5, 0.6)
      fxSound(p, 'ITEM_TRIDENT_RIPTIDE_2', 0.9, 0.75)
      fxSound(p, 'ENTITY_PLAYER_ATTACK_STRONG', 1.0, 0.85)
      fxFlash(p, { x: pos.x, y: pos.y + 1.0, z: pos.z }, C.teal, C.gold, 0.09, 150, 1.2, 'ult', 20)
      shakeNear(p, 0.38, 150, 20)
    } else if (sid === 'w_quake') {
      r = num(a.radius, 3.0); if (!(r > 0.5)) r = 3.0
      sx = num(a.x, pos.x); sy = num(a.y, pos.y); sz = num(a.z, pos.z)
      lv5Fx(p, sid, kind, sx, sy, sz, yaw, r, 980, 0, C.gold, C.crimson, 0)
      fxSound(p, 'BLOCK_STONE_BREAK', 1.25, 0.7)
      fxSound(p, 'BLOCK_STONE_BREAK', 1.05, 0.95)
      fxSound(p, 'BLOCK_ANVIL_LAND', 1.15, 0.65)
      fxSound(p, 'ENTITY_GENERIC_EXPLODE', 0.8, 0.7)
      fxSound(p, 'ENTITY_PLAYER_ATTACK_KNOCKBACK', 1.0, 0.8)
      fxFlash(p, { x: sx, y: sy + 1.0, z: sz }, C.gold, C.amber, 0.11, 190, 1.8, 'ult', 22)
      shakeNear(p, 0.60, 240, 22)
    } else if (sid === 'w_guard') {
      r = num(a.radius, 5.0); if (!(r > 1.0)) r = 5.0
      lv5Fx(p, sid, kind, pos.x, pos.y, pos.z, yaw, r, 2300, 0, C.gold, C.teal, 0)
      fxSound(p, 'ITEM_SHIELD_BLOCK', 1.05, 0.9)
      fxSound(p, 'BLOCK_BEACON_ACTIVATE', 0.95, 1.3)
      fxSound(p, 'BLOCK_AMETHYST_BLOCK_CHIME', 0.9, 1.2)
      fxSound(p, 'BLOCK_NOTE_BLOCK_CHIME', 0.75, 1.4)
      fxSound(p, 'ITEM_TRIDENT_RIPTIDE_2', 0.7, 0.8)
      fxFlash(p, { x: pos.x, y: pos.y + 1.1, z: pos.z }, C.gold, C.teal, 0.07, 200, 1.0, 'ult', 22)
    } else if (sid === 'w_roar') {
      r = num(a.radius, 4.0); if (!(r > 1.0)) r = 4.0
      lv5Fx(p, sid, kind, pos.x, pos.y, pos.z, yaw, r, 860, 0, C.crimson, C.gold, 0)
      fxSound(p, 'ENTITY_PLAYER_ATTACK_STRONG', 1.15, 0.8)
      fxSound(p, 'ENTITY_PLAYER_ATTACK_KNOCKBACK', 0.95, 1.0)
      fxSound(p, 'FIREWORK_ROCKET_TWINKLE', 0.9, 1.2)
      fxSound(p, 'ITEM_FIRECHARGE_USE', 0.75, 1.15)
      fxSound(p, 'ENTITY_BLAZE_SHOOT', 0.7, 1.2)
      fxFlash(p, { x: pos.x, y: pos.y + 1.1, z: pos.z }, C.crimson, C.gold, 0.09, 180, 1.5, 'ult', 22)
      shakeNear(p, 0.45, 200, 20)
    } else if (sid === 'r_stab') {
      // 도적 · 연속 찌르기 (1렙) — 전방 2연속 보라/청백 교차 찌르기 (kind 16)
      var hl1 = hLook(p)
      r = num(a.range, 4.0); if (!(r > 1.0)) r = 4.0
      lv5Fx(p, sid, kind, pos.x, pos.y, pos.z, yaw, r, 560, 0, C.violet, C.steel, 0)
      lv5Fx(p, sid, kind, pos.x + hl1.x * 0.3, pos.y, pos.z + hl1.z * 0.3, yaw, r, 420, 130, C.steel, C.violet, 1)
      // 2026-12-25 형락님 — 연속 찌르기 타격감 레이어 보강 (칼 바람 sweep + 찌르기 whoosh + 크리티컬 임팩트 + 금속 챙)
      fxSound(p, 'ENTITY_PLAYER_ATTACK_SWEEP', 1.15, 1.45)
      fxSound(p, 'ENTITY_PLAYER_ATTACK_CRIT', 1.0, 1.35)
      fxSound(p, 'ITEM_TRIDENT_RIPTIDE_1', 0.85, 1.5)
      fxSound(p, 'ENTITY_PLAYER_ATTACK_STRONG', 0.85, 1.28)
      fxSound(p, 'BLOCK_AMETHYST_BLOCK_CHIME', 0.55, 1.85)
      fxFlash(p, { x: pos.x + hl1.x * r * 0.5, y: pos.y + 1.1, z: pos.z + hl1.z * r * 0.5 }, C.violet, C.steel, 0.05, 110, 0.7, 'ult', 18)
    } else if (sid === 'r_dash') {
      // 도적 · 그림자 이동 (1렙) — 출발 잔상 수축 + 5칸 암자색 그림자 리본 + 도착 베기 호 (kind 17)
      var fromD = a.from || pos
      var toD = a.to || pos
      var dxD = num(toD.x, pos.x) - num(fromD.x, pos.x)
      var dzD = num(toD.z, pos.z) - num(fromD.z, pos.z)
      var lenD = Math.sqrt(dxD * dxD + dzD * dzD)
      if (!(lenD > 0.6)) lenD = r < 1.0 ? 5.0 : r
      if (lenD > 12) lenD = 12
      var dyawD = Math.atan2(-dxD, dzD) * 180 / Math.PI
      if (lenD <= 0.6) dyawD = yaw
      lv5Fx(p, sid, kind, num(fromD.x, pos.x), num(fromD.y, pos.y), num(fromD.z, pos.z), dyawD, lenD, 620, 0, C.violetDeep, C.violet, 0)
      // 2026-12-25 형락님 — 그림자 이동: 출발 whoosh + 순간이동 + 도착 착지감 쾅
      fxSound(p, 'ENTITY_PLAYER_ATTACK_SWEEP', 1.3, 1.25)
      fxSound(p, 'ITEM_TRIDENT_RIPTIDE_1', 0.9, 1.15)
      fxSound(p, 'ENTITY_ENDERMAN_TELEPORT', 0.8, 1.5)
      fxSound(p, 'ENTITY_ILLUSIONER_MIRROR_MOVE', 0.7, 1.35)
      fxSound(p, 'ENTITY_PLAYER_ATTACK_CRIT', 0.95, 1.3)
      fxSound(p, 'ENTITY_PLAYER_ATTACK_STRONG', 0.8, 1.05)
      fxFlash(p, { x: num(toD.x, pos.x), y: num(toD.y, pos.y) + 1.05, z: num(toD.z, pos.z) }, C.violet, C.steel, 0.07, 140, 0.9, 'ult', 18)
    } else if (sid === 'r_shadow') {
      // 도적 · 암습 (5렙) — 출발지 그림자 링 + 적 등 뒤 순간이동 기둥 + 붉은/보라 표식 (kind 18, aux 0 출발 · 1 등 뒤 도착)
      var fromA = a.from || pos
      var toA = a.to || pos
      lv5Fx(p, sid, kind, num(fromA.x, pos.x), num(fromA.y, pos.y), num(fromA.z, pos.z), yaw, 1.2, 560, 0, C.violetDeep, C.violet, 0)
      lv5Fx(p, sid, kind, num(toA.x, pos.x), num(toA.y, pos.y), num(toA.z, pos.z), yaw, 1.4, 860, 40, C.violet, C.steel, 1)
      // 2026-12-25 형락님 — 암습: 순간이동 whoosh + 등 뒤 도착 타격 쾅 + 크리티컬
      fxSound(p, 'ENTITY_ENDERMAN_TELEPORT', 1.05, 1.15)
      fxSound(p, 'ENTITY_ENDERPEARL_THROW', 0.85, 1.3)
      fxSound(p, 'ENTITY_ILLUSIONER_MIRROR_MOVE', 0.8, 1.1)
      fxSound(p, 'ENTITY_PLAYER_ATTACK_STRONG', 1.05, 0.95)
      fxSound(p, 'ENTITY_GENERIC_EXPLODE', 0.55, 1.4)
      fxSound(p, 'BLOCK_AMETHYST_BLOCK_CHIME', 0.85, 1.25)
      fxSound(p, 'ENTITY_PLAYER_ATTACK_CRIT', 0.9, 0.9)
      fxFlash(p, { x: num(toA.x, pos.x), y: num(toA.y, pos.y) + 1.1, z: num(toA.z, pos.z) }, 0xFF2D4E, C.violet, 0.09, 170, 1.1, 'ult', 20)
    } else if (sid === 'r_veil') {
      // 도적 · 연막 (5렙) — 3D 볼륨 연막 구름 확산 + 은신 오라 (kind 19, aux 0 연막 · 1 은신 타격 연기 폭발)
      r = num(a.radius, 4.0); if (!(r > 1.0)) r = 4.0
      if (phase === 'burst' || a.burst) {
        var bx0 = num(a.x, pos.x), by0 = num(a.y, pos.y + 1.05), bz0 = num(a.z, pos.z)
        lv5Fx(p, sid, kind, bx0, by0 - 1.05, bz0, yaw, 2.2, 520, 0, C.violet, C.steel, 1)
        // 2026-12-25 형락님 — 은신 일격: 펑 터지는 연막 + 둔탁한 타격감
        fxSound(p, 'ENTITY_PLAYER_ATTACK_CRIT', 1.05, 1.1)
        fxSound(p, 'ENTITY_PLAYER_ATTACK_STRONG', 0.9, 1.05)
        fxSound(p, 'BLOCK_POWDER_SNOW_BREAK', 0.95, 1.2)
        fxSound(p, 'ENTITY_GENERIC_EXPLODE', 0.45, 1.55)
        fxFlash(p, { x: bx0, y: by0, z: bz0 }, C.violet, C.steel, 0.05, 100, 0.6, 'ult', 16)
      } else {
        lv5Fx(p, sid, kind, pos.x, pos.y, pos.z, yaw, r, 1600, 0, C.violet, C.steel, 0)
        // 2026-12-25 형락님 — 연막: 펑(둔탁) + 쉭익(파우더 스노우 whoosh) + 은신 진입 챙
        fxSound(p, 'ENTITY_ILLUSIONER_PREPARE_MIRROR', 0.95, 1.1)
        fxSound(p, 'BLOCK_POWDER_SNOW_BREAK', 0.95, 0.85)
        fxSound(p, 'ITEM_TRIDENT_RIPTIDE_1', 0.6, 1.3)
        fxSound(p, 'ENTITY_GENERIC_EXPLODE', 0.5, 1.5)
        fxSound(p, 'BLOCK_AMETHYST_BLOCK_CHIME', 0.75, 0.9)
        fxFlash(p, { x: pos.x, y: pos.y + 1.0, z: pos.z }, C.violet, 0x8E86A8, 0.05, 150, 0.8, 'ult', 16)
      }
    } else if (sid === 'a_volley') {
      var eyeV = { x: pos.x, y: eyeY, z: pos.z }
      var endX = num(a.x, NaN), endY = num(a.y, NaN), endZ = num(a.z, NaN)
      var lenV = NaN
      if (isFinite(endX) && isFinite(endY) && isFinite(endZ)) {
        var ex = endX - eyeV.x, ey = endY - eyeV.y, ez = endZ - eyeV.z
        lenV = Math.sqrt(ex * ex + ey * ey + ez * ez)
      }
      if (!(lenV > 1.0)) lenV = num(a.wallT, 18)
      if (!(lenV > 1.0)) lenV = 18
      if (lenV > 24) lenV = 24
      lv5Fx(p, sid, kind, eyeV.x, eyeV.y, eyeV.z, yaw, lenV, 640, 0, C.emerald, C.gold, pitch)
      fxSound(p, 'ENTITY_ARROW_SHOOT', 0.95, 1.5)
      fxSound(p, 'ENTITY_ARROW_SHOOT', 0.85, 1.3)
      fxSound(p, 'ENTITY_ARROW_SHOOT', 0.8, 1.15)
      fxSound(p, 'ENTITY_ARROW_HIT', 0.85, 1.3)
      fxFlash(p, { x: pos.x, y: eyeY, z: pos.z }, C.emerald, C.gold, 0.05, 130, 0.6, 'ult', 18)
    } else if (sid === 'a_pierce') {
      var eyeV2 = { x: pos.x, y: eyeY, z: pos.z }
      var lenV2 = num(a.wallT, 26)
      if (!(lenV2 > 1.0)) lenV2 = 26
      if (lenV2 > 32) lenV2 = 32
      lv5Fx(p, sid, kind, eyeV2.x, eyeV2.y, eyeV2.z, yaw, lenV2, 780, 0, C.emerald, C.gold, pitch)
      fxSound(p, 'ENTITY_ARROW_SHOOT', 1.5, 1.25)
      fxSound(p, 'ITEM_TRIDENT_THROW', 0.85, 1.3)
      fxSound(p, 'ITEM_TRIDENT_RIPTIDE_3', 0.9, 1.2)
      fxSound(p, 'ENTITY_ARROW_HIT', 1.1, 1.2)
      fxSound(p, 'BLOCK_AMETHYST_BLOCK_CHIME', 0.8, 1.4)
      fxFlash(p, { x: pos.x, y: eyeY, z: pos.z }, C.emerald, C.cyan, 0.06, 150, 1.0, 'ult', 18)
      shakeNear(p, 0.28, 130, 18)
    } else if (sid === 'a_rain') {
      r = num(a.radius, 4.0); if (!(r > 0.5)) r = 4.0
      var waves = num(a.waves, 2); if (!(waves >= 1)) waves = 2
      sx = num(a.x, pos.x + hLook(p).x * 6.0); sy = num(a.y, pos.y); sz = num(a.z, pos.z + hLook(p).z * 6.0)
      lv5Fx(p, sid, kind, sx, sy, sz, yaw, r, 1350, 0, C.emerald, C.gold, waves)
      fxSound(p, 'ENTITY_ARROW_SHOOT', 1.3, 1.1)
      fxSound(p, 'ENTITY_ARROW_SHOOT', 1.25, 1.3)
      fxSound(p, 'ITEM_TRIDENT_RIPTIDE_1', 0.95, 1.2)
      fxSound(p, 'ENTITY_ARROW_HIT', 1.0, 1.1)
      fxSound(p, 'BLOCK_NOTE_BLOCK_CHIME', 0.8, 1.3)
      fxSound(p, 'FIREWORK_ROCKET_TWINKLE', 0.7, 1.3)
      fxFlash(p, { x: sx, y: sy + 1.0, z: sz }, C.emerald, C.gold, 0.09, 180, 1.4, 'ult', 26)
      shakeNear(p, 0.5, 220, 28)
    } else if (sid === 'a_trap') {
      r = num(a.radius, 3.4); if (!(r > 0.8)) r = 3.4
      sx = num(a.x, pos.x + hLook(p).x * 6.0); sy = num(a.y, pos.y); sz = num(a.z, pos.z + hLook(p).z * 6.0)
      lv5Fx(p, sid, kind, sx, sy, sz, yaw, r, 1150, 0, C.emerald, C.leaf, 0)
      fxSound(p, 'BLOCK_GRASS_BREAK', 1.3, 0.72)
      fxSound(p, 'BLOCK_GRASS_BREAK', 1.1, 1.0)
      fxSound(p, 'ENTITY_PLAYER_ATTACK_SWEEP', 1.0, 1.1)
      fxSound(p, 'BLOCK_NOTE_BLOCK_CHIME', 0.85, 1.3)
      fxSound(p, 'ENTITY_EXPERIENCE_ORB_PICKUP', 0.7, 1.4)
      fxFlash(p, { x: sx, y: sy + 1.0, z: sz }, C.emerald, C.leaf, 0.08, 150, 0.9, 'ult', 22)
    } else if (sid === 'm_fire5') {
      r = num(a.radius, 3.4); if (!(r > 0.8)) r = 3.4
      sx = num(a.x, pos.x); sy = num(a.y, pos.y + 1.0); sz = num(a.z, pos.z)
      lv5Fx(p, sid, kind, sx, sy, sz, yaw, r, 880, 0, C.flame, C.crimson, 0)
      fxSound(p, 'ENTITY_GENERIC_EXPLODE', 1.35, 1.1)
      fxSound(p, 'ENTITY_BLAZE_SHOOT', 1.0, 1.0)
      fxSound(p, 'ITEM_FIRECHARGE_USE', 0.85, 1.2)
      fxSound(p, 'BLOCK_FIRE_EXTINGUISH', 0.85, 1.4)
      fxSound(p, 'FIREWORK_ROCKET_LARGE_BLAST', 0.8, 1.2)
      fxFlash(p, { x: sx, y: sy, z: sz }, C.flame, C.crimson, 0.11, 180, 1.6, 'ult', 24)
      shakeNear(p, 0.48, 200, 24)
    } else if (sid === 'm_ice') {
      r = num(a.len, 8.0); if (!(r > 2.0)) r = 8.0
      if (r > 16) r = 16
      lv5Fx(p, sid, kind, pos.x, pos.y, pos.z, yaw, r, 1150, 0, C.ice, C.steel, 70)
      fxSound(p, 'BLOCK_GLASS_BREAK', 1.3, 1.2)
      fxSound(p, 'BLOCK_SNOW_BREAK', 1.25, 1.0)
      fxSound(p, 'BLOCK_AMETHYST_BLOCK_CHIME', 1.0, 1.5)
      fxSound(p, 'ENTITY_PLAYER_ATTACK_SWEEP', 0.9, 1.4)
      fxSound(p, 'ITEM_TRIDENT_RIPTIDE_1', 0.8, 1.35)
      fxSound(p, 'BLOCK_NOTE_BLOCK_CHIME', 0.7, 1.6)
      fxFlash(p, { x: pos.x, y: pos.y + 1.1, z: pos.z }, C.ice, C.steel, 0.08, 170, 1.1, 'ult', 22)
    } else if (sid === 'm_talisman') {
      r = num(a.range, 12.0); if (!(r > 2.0)) r = 12.0
      var ex3 = num(a.x, pos.x), ey3 = num(a.y, eyeY), ez3 = num(a.z, pos.z)
      var py3 = num(a.pitch, pitch)
      var yw3 = num(a.yaw, yaw)
      lv5Fx(p, sid, kind, ex3, ey3, ez3, yw3, r, 800, 0, C.talismanGold, C.jade, py3)
      fxSound(p, 'BLOCK_ENCHANTMENT_TABLE_USE', 1.0, 1.2)
      fxSound(p, 'BLOCK_NOTE_BLOCK_CHIME', 0.9, 1.4)
      fxSound(p, 'BLOCK_AMETHYST_BLOCK_CHIME', 0.9, 1.3)
      fxSound(p, 'ENTITY_PLAYER_ATTACK_SWEEP', 0.8, 1.3)
      fxFlash(p, { x: ex3, y: ey3, z: ez3 }, C.talismanGold, C.jade, 0.07, 160, 0.9, 'ult', 20)
    } else if (sid === 'm_ward5') {
      r = num(a.radius, 7.0); if (!(r > 2.0)) r = 7.0
      lv5Fx(p, sid, kind, pos.x, pos.y, pos.z, yaw, r, 2400, 0, C.cyan, C.violet, 0)
      fxSound(p, 'BLOCK_BEACON_POWER_SELECT', 0.95, 1.3)
      fxSound(p, 'BLOCK_ENCHANTMENT_TABLE_USE', 1.0, 1.1)
      fxSound(p, 'BLOCK_AMETHYST_BLOCK_CHIME', 1.0, 1.3)
      fxSound(p, 'BLOCK_NOTE_BLOCK_CHIME', 0.8, 1.35)
      fxSound(p, 'ITEM_TRIDENT_RIPTIDE_2', 0.7, 0.85)
      fxFlash(p, { x: pos.x, y: pos.y + 1.1, z: pos.z }, C.cyan, C.violet, 0.07, 200, 1.0, 'ult', 24)
    } else {
      return false
    }
    return true
  }

  // ── 상위 스킬 라우팅 ─────────────────────────────────────────────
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
  var ULT_IDS = {
    lava_cleave: 1, lava_cleave_greatsword: 1, abyss_exec: 1, abyss_exec_dual: 1,
    star_meteor: 1, thunder_storm: 1, thunder_storm_tome: 1, immortal_palace: 1,
    immortal_palace_fan: 1
  }
  function hasTier(id) { return !!TIER_IDS[String(id || '')] }

  function tierEmit(p, skillId, phase, info) {
    if (!p) return
    // RRPG 차원 전용 — 생활 월드(!isRrpg)에서는 아무 연출도 하지 않는다
    if (entityDimId(p) !== DIM) return
    var id = String(skillId || '')
    if (!hasTier(id)) return
    var args = info || {}
    // 쌍도 id(_dual) 로 직접 들어와도 같은 fx 함수에 style:'dual' 로 연결한다
    if (id.length > 5 && id.substring(id.length - 5) === '_dual') {
      id = id.substring(0, id.length - 5)
      if (!args.style) args.style = 'dual'
    }
    // 대검 id(_greatsword) 로 직접 들어와도 같은 fx 함수에 style:'greatsword' 로 연결한다
    if (id.length > 11 && id.substring(id.length - 11) === '_greatsword') {
      id = id.substring(0, id.length - 11)
      if (!args.style) args.style = 'greatsword'
    }
    // 장궁 id(_longbow) 로 직접 들어와도 같은 fx 함수에 style:'longbow' 로 연결한다
    if (id.length > 8 && id.substring(id.length - 8) === '_longbow') {
      id = id.substring(0, id.length - 8)
      if (!args.style) args.style = 'longbow'
    }
    // 부채 id(_fan) 로 직접 들어와도 같은 fx 함수에 style:'fan' 으로 연결한다
    if (id.length > 4 && id.substring(id.length - 4) === '_fan') {
      id = id.substring(0, id.length - 4)
      if (!args.style) args.style = 'fan'
    }
    SEED = nextSeed()
    RNG = SEED
    beginFx(!!ULT_IDS[id] || (args.style === 'dual' && id === 'abyss_exec') || (args.style === 'greatsword' && id === 'lava_cleave') || (args.style === 'fan' && id === 'immortal_palace'))
    if (id === 'earth_shatter') { fxEarthShatter(p, phase, args); return }
    if (id === 'iron_roar') { fxIronRoar(p, phase, args); return }
    if (id === 'lava_cleave') { fxLavaCleave(p, phase, args); return }
    if (id === 'venom_flurry') { fxVenomFlurry(p, phase, args); return }
    if (id === 'smoke_veil') { fxSmokeVeil(p, phase, args); return }
    if (id === 'abyss_exec') { fxAbyssExec(p, phase, args); return }
    if (id === 'gale_rain') { fxGaleRain(p, phase, args); return }
    if (id === 'vine_snare') { fxVineSnare(p, phase, args); return }
    if (id === 'star_meteor') { fxStarMeteor(p, phase, args); return }
    if (id === 'frost_lance') { fxFrostLance(p, phase, args); return }
    if (id === 'frost_lance_tome') { fxFrostLance(p, phase, args); return }
    if (id === 'meteor_fall') { fxMeteorFall(p, phase, args); return }
    if (id === 'meteor_fall_tome') { fxMeteorFall(p, phase, args); return }
    if (id === 'thunder_storm') { fxThunderStorm(p, phase, args); return }
    if (id === 'thunder_storm_tome') { fxThunderStorm(p, phase, args); return }
    if (id === 'pure_talisman') { fxPureTalisman(p, phase, args); return }
    if (id === 'spirit_totem') { fxSpiritTotem(p, phase, args); return }
    if (id === 'immortal_palace') { fxImmortalPalace(p, phase, args); return }
  }

  // ── 기존 emit 감싸기 — 상위 스킬 id 면 tierEmit, 아니면 원래 emit 그대로 ──
  var baseEmit = FX.emit
  FX.emit = function (p, skillId, phase, info) {
    var id = String(skillId || '')
    // 2026-12-25 — 4직업 Lv.5 16종은 전용 3D 이펙트(RaksFx.lv5)로만 그린다(기존 tier/base 파티클 연출 대체)
    var sid = ''
    try { sid = String(FX.castSid || '') } catch (eSid) { sid = '' }
    if (sid && LV5_IDS[sid]) {
      if (lv5Emit(p, sid, id, phase, info)) return
    }
    if (hasTier(id)) { tierEmit(p, id, phase, info); return }
    baseEmit.call(FX, p, skillId, phase, info)
  }
  try {
    FX.tier = {
      has: hasTier, emit: tierEmit, ULT_IDS: ULT_IDS, TIER_IDS: TIER_IDS,
      USED: usedParticles, CAP: capParticles,
      LV5_IDS: LV5_IDS, LV5_KIND: LV5_KIND, LV5_COL: LV5_COL, CH_LV5: CH_LV5,
      lv5Emit: lv5Emit, lv5Fx: lv5Fx, LV5_ENV: LV5_ENV, LV5_RADIUS: LV5_RADIUS
    }
  } catch (eAtt) { warnOnce('attach', eAtt) }

  console.info(TAG + ' 로드 완료 — 상위 스킬 15종 원신풍 연출(일반≤' + MAX_TIER_PARTICLES + ' · 궁극기≤' + MAX_ULT_PARTICLES + ' · Dust 폴백 · 24블록 · 비네트≤0.16 · FOV≤2.5°)')
})()
