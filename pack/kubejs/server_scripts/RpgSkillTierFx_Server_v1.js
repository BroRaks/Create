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
  function hLook(e) {
    var yaw = 0
    try { if (typeof e.getYRot === 'function') yaw = Number(e.getYRot()) || 0 } catch (e0) {}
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

  // ══════════════════════════════════════════════════════════════
  // 전사
  // ══════════════════════════════════════════════════════════════
  // Lv.10 대지 분쇄 — 황금-호박 지진 균열 충격파 + 승천 먼지
  function fxEarthShatter(p, phase, info) {
    var pp = posOf(p)
    if (!pp) return
    var x = info ? num(info.x, pp.x + 3) : pp.x + 3
    var y = info ? num(info.y, pp.y) : pp.y
    var z = info ? num(info.z, pp.z) : pp.z
    var r = info ? num(info.radius, 3.5) : 3.5
    if (!(r > 0.5)) r = 3.5
    var hits = info ? num(info.hits, 0) : 0
    var dir = (info && info.dir) ? info.dir : hLook(p)
    var i, f, a, rad
    castEmblem(p, pp.x, pp.y + 0.05, pp.z, 1.7, PAL.gold, PAL.platinum, 'diamond')
    // 충격 지점 지면 균열 — 3겹 동심원
    ringDust(p, x, y + 0.06, z, r, 18, PAL.amber, 2.2, 'CRIT', 0.04, 0)
    ringDust(p, x, y + 0.1, z, r * 0.68, 14, PAL.gold, 1.9, 'CRIT', 0.03, 0.35)
    ringDust(p, x, y + 0.14, z, r * 0.36, 10, PAL.whiteHot, 1.4, 'END_ROD', 0.02, 0.7)
    // 방사형 균열 — 8갈래 지진 틈
    rayBurst(p, x, y + 0.12, z, 8, r * 0.2, r * 1.05, PAL.gold, 1.9, 'CRIT', 0.2)
    rayBurst(p, x, y + 0.16, z, 6, r * 0.1, r * 0.7, PAL.platinum, 1.2, 'END_ROD', 0.6)
    // 시전자 → 충격 지점 연결 부채꼴 파동
    var dx = x - pp.x, dz = z - pp.z
    var dl = sqrtSafe(dx * dx + dz * dz)
    var ux = dl > 0.01 ? dx / dl : dir.x
    var uz = dl > 0.01 ? dz / dl : dir.z
    var ang = Math.atan2(uz, ux)
    arcDust(p, pp.x, pp.y + 0.5, pp.z, dl * 0.9, ang - 0.55, ang + 0.55, 12, PAL.amber, 2.0, 'CRIT', 0.06)
    arcDust(p, pp.x, pp.y + 0.75, pp.z, dl * 0.9, ang - 0.42, ang + 0.42, 9, PAL.platinum, 1.1, 'END_ROD', 0.04)
    // 승천 먼지 기둥 (에어본 표현)
    for (i = 0; i < 4; i++) {
      f = rnd() * 2 - 1
      a = rnd() * Math.PI * 2
      rad = r * 0.55 * rnd()
      dPoint(p, PAL.paleGold, x + cosSafe(a) * rad, y + 0.4 + i * 0.55, z + sinSafe(a) * rad, 1.6, 'END_ROD')
      dPoint(p, PAL.amber, x + cosSafe(a + 1.2) * rad * f, y + 0.2, z + sinSafe(a + 1.2) * rad * f, 1.8, 'CRIT')
    }
    burstDust(p, x, y + 0.5, z, 14, 0.15, r * 0.8, PAL.gold, PAL.platinum, 2.0, 1.2, 'CRIT')
    fxParticle(p, 'CLOUD', x, y + 0.3, z, 10, r * 0.5, 0.2, r * 0.5, 0.05)
    fxParticle(p, 'SMOKE', x, y + 0.5, z, 6, r * 0.4, 0.3, r * 0.4, 0.04)
    fxParticle(p, 'CRIT', x, y + 0.8, z, 8, r * 0.4, 0.3, r * 0.4, 0.14)
    if (hits > 0) fxParticle(p, 'DAMAGE_INDICATOR', x, y + 1.2, z, 5, 0.5, 0.4, 0.5, 0.15)
    fxSoundAt(p, 'BLOCK_ANVIL_LAND', 1.15, 0.6, x, y, z)
    fxSoundAt(p, 'ENTITY_GENERIC_EXPLODE', 0.9, 0.65, x, y, z)
    fxSoundAt(p, 'BLOCK_STONE_BREAK', 1.25, 0.85, x, y, z)
    fxSound(p, 'ENTITY_PLAYER_ATTACK_SWEEP', 1.25, 0.75)
    fxSound(p, 'ITEM_SHIELD_BLOCK', 0.8, 0.8)
    fxFlash(p, { x: x, y: y, z: z }, PAL.gold, PAL.amber, 0.09, 170, 1.3, 'hit', VFX_RADIUS)
    shakeNear(p, hits > 0 ? 1.0 : 0.85, 230, 0)
  }

  // Lv.20 철벽 포효 — 주변 황금 확산 파동 + 육각 결계
  function fxIronRoar(p, phase, info) {
    var pp = posOf(p)
    if (!pp) return
    var r = info ? num(info.radius, 7) : 7
    if (!(r > 1.5)) r = 7
    var affected = info ? num(info.affected, 1) : 1
    var i
    castEmblem(p, pp.x, pp.y + 0.05, pp.z, 2.1, PAL.gold, PAL.platinum, 'hex')
    // 바깥으로 퍼지는 황금 파동 3겹
    ringDust(p, pp.x, pp.y + 0.25, pp.z, r * 0.42, 14, PAL.amber, 2.0, 'CRIT', 0.05, 0)
    ringDust(p, pp.x, pp.y + 0.55, pp.z, r * 0.68, 18, PAL.gold, 2.2, 'CRIT', 0.07, 0.3)
    ringDust(p, pp.x, pp.y + 0.85, pp.z, r * 0.95, 22, PAL.paleGold, 2.0, 'END_ROD', 0.09, 0.6)
    ringDust(p, pp.x, pp.y + 1.1, pp.z, r * 0.8, 14, PAL.platinum, 1.3, 'END_ROD', 0.05, 0.2)
    // 육각 별 + 황금 기둥
    starDust(p, pp.x, pp.y + 0.16, pp.z, r * 0.6, 6, PAL.paleGold, 1.5, 'END_ROD', 0.35)
    lineDust(p, pp.x, pp.y + 0.3, pp.z, pp.x, pp.y + 2.5, pp.z, 8, PAL.gold, 2.0, 'END_ROD')
    spiralDust(p, pp.x, pp.y + 0.3, pp.z, 1.9, 0.5, 1.5, 14, 2.4, PAL.paleGold, 1.5, 'END_ROD', 0)
    burstDust(p, pp.x, pp.y + 1.2, pp.z, 14, 0.15, 1.3, PAL.gold, PAL.platinum, 2.0, 1.1, 'CRIT')
    fxParticle(p, 'ENCHANT', pp.x, pp.y + 1.2, pp.z, 10, 1.1, 0.8, 1.1, 0.25)
    fxParticle(p, 'TOTEM_OF_UNDYING', pp.x, pp.y + 1.3, pp.z, 4, 0.5, 0.6, 0.5, 0.05)
    fxParticle(p, 'END_ROD', pp.x, pp.y + 0.6, pp.z, 6, r * 0.4, 0.1, r * 0.4, 0.02)
    fxParticle(p, 'CRIT', pp.x, pp.y + 1.0, pp.z, 6, r * 0.3, 0.4, r * 0.3, 0.1)
    fxSound(p, 'BLOCK_BEACON_ACTIVATE', 1.3, 0.9)
    fxSound(p, 'ITEM_SHIELD_BLOCK', 1.2, 0.7)
    fxSound(p, 'BLOCK_ANVIL_LAND', 0.55, 0.85)
    fxSound(p, 'BLOCK_AMETHYST_BLOCK_CHIME', 0.85, 1.2)
    fxSound(p, 'ENTITY_PLAYER_ATTACK_STRONG', 0.8, 0.8)
    fxFlash(p, pp, PAL.gold, PAL.paleGold, 0.09, 190, 1.5, 'soft', VFX_RADIUS)
    if (affected > 1) fxParticle(p, 'HEART', pp.x, pp.y + 1.6, pp.z, 2, 0.4, 0.3, 0.4, 0.02)
    shakeNear(p, 0.7, 200, 0)
  }

  // Lv.30 용암 일섬 (궁극기) — 백열 코어 + 화염·황금·진홍 3겹 거대 참격파
  function fxLavaCleave(p, phase, info) {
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
    // 빔에 수직인 옆 방향(수평)
    var ux = -dz, uz = dx
    var ul = sqrtSafe(ux * ux + uz * uz)
    if (ul < 0.001) { ux = 1; uz = 0; ul = 1 }
    ux = ux / ul; uz = uz / ul
    var ex = pp.x + dx * len, ey = eyeY + dy * len, ez = pp.z + dz * len
    var bx = pp.x + dx * 0.8, by = eyeY + dy * 0.8, bz = pp.z + dz * 0.8
    var k, f, t, wx, wy, wz, a
    castEmblem(p, pp.x, pp.y + 0.05, pp.z, 1.9, PAL.pyroGold, PAL.amber, 'diamond')
    // 3겹 참격파 — 외곽 진홍 / 중간 화염주황 / 코어 백열
    lineDust(p, bx + ux * 1.7, by, bz + uz * 1.7, ex + ux * 1.7, ey, ez + uz * 1.7, 14, PAL.crimson, 2.1, 'SOUL_FIRE_FLAME')
    lineDust(p, bx - ux * 1.7, by, bz - uz * 1.7, ex - ux * 1.7, ey, ez - uz * 1.7, 14, PAL.crimson, 2.1, 'SOUL_FIRE_FLAME')
    lineDust(p, bx + ux * 0.85, by + 0.05, bz + uz * 0.85, ex + ux * 0.85, ey + 0.05, ez + uz * 0.85, 18, PAL.pyroOrange, 2.4, 'FLAME')
    lineDust(p, bx - ux * 0.85, by + 0.05, bz - uz * 0.85, ex - ux * 0.85, ey + 0.05, ez - uz * 0.85, 18, PAL.pyroOrange, 2.4, 'FLAME')
    lineDust(p, bx, by, bz, ex, ey, ez, 22, PAL.whiteHot, 1.5, 'END_ROD')
    lineDust(p, bx, by + 0.02, bz, ex, ey + 0.02, ez, 16, PAL.gold, 1.6, 'FLAME')
    // 지면 불길 자국
    lineDust(p, pp.x + dx * 1.2, pp.y + 0.12, pp.z + dz * 1.2, ex, ey - 1.2 > pp.y ? ey - 1.2 : pp.y + 0.12, ez, 16, PAL.ember, 2.0, 'FLAME')
    // 시전 Crescent — 휘두른 호
    var ang = Math.atan2(dz, dx)
    arcDust(p, pp.x, eyeY - 0.2, pp.z, 2.5, ang - 1.15, ang + 1.15, 16, PAL.pyroOrange, 2.4, 'FLAME', 0.1)
    arcDust(p, pp.x, eyeY - 0.2, pp.z, 2.0, ang - 0.95, ang + 0.95, 12, PAL.whiteHot, 1.3, 'END_ROD', 0.07)
    arcDust(p, pp.x, eyeY - 0.2, pp.z, 3.1, ang - 1.05, ang + 1.05, 14, PAL.pyroGold, 2.2, 'FLAME', 0.12)
    // 불티 소용돌이 + 끝점 폭발
    spiralDust(p, ex, ey - 0.6, ez, 1.6, 0.3, 1.4, 12, 2.6, PAL.pyroGold, 1.8, 'FLAME', 0)
    burstDust(p, ex, ey - 0.3, ez, 14, 0.2, 1.8, PAL.pyroOrange, PAL.whiteHot, 2.2, 1.2, 'FLAME')
    burstDust(p, bx, by, bz, 10, 0.1, 1.2, PAL.gold, PAL.whiteHot, 2.0, 1.1, 'CRIT')
    fxParticle(p, 'FLAME', pp.x + dx * 4, pp.y + 1.2, pp.z + dz * 4, 8, 0.6, 0.4, 0.6, 0.06)
    fxParticle(p, 'SOUL_FIRE_FLAME', ex, ey - 0.2, ez, 6, 0.8, 0.6, 0.8, 0.05)
    fxParticle(p, 'LAVA', ex, ey - 0.8, ez, 5, 0.6, 0.4, 0.6, 0.0)
    fxParticle(p, 'EXPLOSION', ex, ey - 0.3, ez, 1, 0, 0, 0, 0)
    fxParticle(p, 'CRIT', pp.x + dx * 6, pp.y + 1.2, pp.z + dz * 6, 8, 0.6, 0.4, 0.6, 0.12)
    fxParticle(p, 'LARGE_SMOKE', ex, ey - 0.4, ez, 6, 0.8, 0.4, 0.8, 0.03)
    fxParticle(p, 'FIREWORK', ex, ey, ez, 5, 0.7, 0.5, 0.7, 0.06)
    if (hits > 0) fxParticle(p, 'DAMAGE_INDICATOR', ex, ey, ez, 5, 0.6, 0.5, 0.6, 0.15)
    fxSound(p, 'ENTITY_GENERIC_EXPLODE', 1.85, 0.8)
    fxSoundAt(p, 'ENTITY_GENERIC_EXPLODE', 1.0, 0.6, ex, ey, ez)
    fxSound(p, 'ENTITY_BLAZE_SHOOT', 1.3, 0.8)
    fxSound(p, 'ITEM_TRIDENT_RIPTIDE_3', 1.0, 0.7)
    fxSound(p, 'BLOCK_ANVIL_LAND', 0.6, 0.9)
    fxSound(p, 'ENTITY_PLAYER_ATTACK_SWEEP', 1.5, 0.6)
    fxSound(p, 'FIREWORK_ROCKET_TWINKLE', 0.7, 1.1)
    fxFlash(p, { x: ex, y: ey - 1, z: ez }, PAL.pyroOrange, PAL.crimson, 0.15, 240, 2.5, 'ult', VFX_RADIUS)
    shakeNear(p, 1.25, 320, 24)
  }

  // ══════════════════════════════════════════════════════════════
  // 도적
  // ══════════════════════════════════════════════════════════════
  // Lv.10 독날 난무 — 진홍-마젠타 3겹 초승달 연속 베기 + 독안개
  function fxVenomFlurry(p, phase, info) {
    var pp = posOf(p)
    if (!pp) return
    var dir = (info && info.dir) ? info.dir : hLook(p)
    var ang = Math.atan2(num(dir.z, 1), num(dir.x, 0))
    if (!isFinite(ang)) ang = Math.PI / 2
    var range = info ? num(info.range, 4.5) : 4.5
    if (!(range > 1)) range = 4.5
    var hits = info ? num(info.hits, 0) : 0
    var cy = pp.y + 1.05
    var k, a, r, col, core
    castEmblem(p, pp.x, pp.y + 0.05, pp.z, 1.6, PAL.crimson, PAL.magenta, 'diamond')
    // 3연속 초승달 베기 — 거리·높이·색을 달리해 고속 연타를 표현
    for (k = 0; k < 3; k++) {
      r = range * (0.5 + k * 0.25)
      a = ang + (k - 1) * 0.12
      col = (k === 0) ? PAL.crimson : (k === 1 ? PAL.magenta : PAL.violet)
      core = (k === 1) ? PAL.whiteHot : PAL.electroWhite
      arcDust(p, pp.x, cy + (k - 1) * 0.16, pp.z, r, a - 0.62, a + 0.62, 14, col, 2.3, 'CRIT', 0.06)
      arcDust(p, pp.x, cy + (k - 1) * 0.16, pp.z, r * 0.9, a - 0.5, a + 0.5, 10, core, 1.2, 'END_ROD', 0.04)
    }
    // 전방 독안개 + 베인 자리 스파크
    var fx0 = pp.x + num(dir.x, 0) * range * 0.65
    var fz0 = pp.z + num(dir.z, 1) * range * 0.65
    burstDust(p, fx0, cy, fz0, 14, 0.15, 1.4, PAL.magenta, PAL.venom, 2.0, 1.3, 'CRIT')
    ringDust(p, pp.x, pp.y + 0.12, pp.z, 1.3, 12, PAL.crimson, 1.8, 'CRIT', 0.04, 0)
    spiralDust(p, fx0, pp.y + 0.2, fz0, 1.2, 0.3, 1.0, 10, 1.6, PAL.venom, 1.5, 'SPORE_BLOSSOM_AIR', 0)
    fxParticle(p, 'SPORE_BLOSSOM_AIR', fx0, cy, fz0, 8, 0.9, 0.5, 0.9, 0.02)
    fxParticle(p, 'CRIT', fx0, cy, fz0, 8, 0.7, 0.4, 0.7, 0.16)
    fxParticle(p, 'PORTAL', fx0, cy, fz0, 5, 0.6, 0.4, 0.6, 0.1)
    if (hits > 0) fxParticle(p, 'DAMAGE_INDICATOR', fx0, cy + 0.2, fz0, 4, 0.4, 0.4, 0.4, 0.1)
    fxSound(p, 'ENTITY_PLAYER_ATTACK_SWEEP', 1.4, 0.95)
    fxSound(p, 'ENTITY_PLAYER_ATTACK_SWEEP', 1.25, 1.15)
    fxSound(p, 'ENTITY_PLAYER_ATTACK_SWEEP', 1.1, 1.35)
    fxSound(p, 'ENTITY_PLAYER_ATTACK_CRIT', 1.0, 1.1)
    fxSound(p, 'BLOCK_AMETHYST_BLOCK_CHIME', 0.7, 1.5)
    fxFlash(p, pp, PAL.magenta, PAL.crimson, 0.06, 140, 0.9, 'hit', VFX_RADIUS)
    shakeNear(p, 0.45, 150, 0)
  }

  // Lv.20 연막 은신 — 흑연 연막 폭발 + 자주 나선
  function fxSmokeVeil(p, phase, info) {
    var pp = posOf(p)
    if (!pp) return
    var r = info ? num(info.radius, 4) : 4
    if (!(r > 1)) r = 4
    var i, a
    castEmblem(p, pp.x, pp.y + 0.05, pp.z, 1.7, PAL.graphite, PAL.violet, 'diamond')
    // 퍼지는 흑연 연막 3겹
    ringDust(p, pp.x, pp.y + 0.5, pp.z, r * 0.3, 12, PAL.graphite, 2.4, 'SMOKE', 0.06, 0)
    ringDust(p, pp.x, pp.y + 0.8, pp.z, r * 0.62, 16, PAL.graphite, 2.3, 'LARGE_SMOKE', 0.1, 0.3)
    ringDust(p, pp.x, pp.y + 1.1, pp.z, r * 0.92, 18, PAL.violetDeep, 2.0, 'PORTAL', 0.14, 0.6)
    spiralDust(p, pp.x, pp.y + 0.25, pp.z, r * 0.7, 0.4, 1.3, 14, 2.2, PAL.violet, 1.7, 'REVERSE_PORTAL', 0)
    burstDust(p, pp.x, pp.y + 1.0, pp.z, 14, 0.15, r * 0.55, PAL.graphite, PAL.violet, 2.4, 1.3, 'SMOKE')
    for (i = 0; i < 5; i++) {
      a = rnd() * Math.PI * 2
      dPoint(p, PAL.magenta, pp.x + cosSafe(a) * r * 0.6 * rnd(), pp.y + 0.6 + rnd() * 1.4, pp.z + sinSafe(a) * r * 0.6 * rnd(), 1.4, 'PORTAL')
    }
    fxParticle(p, 'LARGE_SMOKE', pp.x, pp.y + 1.1, pp.z, 12, r * 0.45, 0.5, r * 0.45, 0.04)
    fxParticle(p, 'SMOKE', pp.x, pp.y + 0.6, pp.z, 14, r * 0.55, 0.3, r * 0.55, 0.05)
    fxParticle(p, 'PORTAL', pp.x, pp.y + 1.0, pp.z, 8, 0.6, 0.6, 0.6, 0.2)
    fxParticle(p, 'REVERSE_PORTAL', pp.x, pp.y + 1.0, pp.z, 5, 0.5, 0.5, 0.5, 0.05)
    fxParticle(p, 'END_ROD', pp.x, pp.y + 1.3, pp.z, 5, 0.4, 0.5, 0.4, 0.02)
    fxSound(p, 'ENTITY_ILLUSIONER_MIRROR_MOVE', 1.0, 0.85)
    fxSound(p, 'BLOCK_FIRE_EXTINGUISH', 1.2, 0.7)
    fxSound(p, 'ENTITY_PLAYER_ATTACK_SWEEP', 0.8, 1.15)
    fxSound(p, 'BLOCK_AMETHYST_BLOCK_CHIME', 0.7, 1.25)
    fxSound(p, 'ENTITY_ENDERMAN_TELEPORT', 0.55, 1.15)
    fxFlash(p, pp, PAL.violet, PAL.graphite, 0.07, 170, 1.0, 'soft', VFX_RADIUS)
    shakeNear(p, 0.5, 160, 0)
  }

  // Lv.30 심연의 처형 (궁극기) — 진홍-보라 거대 X자 처형 참격
  function fxAbyssExec(p, phase, info) {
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
    var rx = 0.64, rz = 0.77   // X자 대각선 방향 (정면과 무관하게 처형 구도)
    var i, a
    castEmblem(p, x, y + 0.05, z, r * 0.9, PAL.crimson, PAL.violet, 'diamond')
    // 거대 X자 처형 참격 — 1도: 진홍 + 백열 코어
    lineDust(p, x - rx * len, cy - len * 0.72, z - rz * len, x + rx * len, cy + len * 0.72, z + rz * len, 16, PAL.crimson, 2.6, 'CRIT')
    lineDust(p, x - rx * len * 0.86, cy - len * 0.6, z - rz * len * 0.86, x + rx * len * 0.86, cy + len * 0.6, z + rz * len * 0.86, 12, PAL.whiteHot, 1.25, 'END_ROD')
    // 2도: 자주 + 백자 코어
    lineDust(p, x - rx * len, cy + len * 0.72, z - rz * len, x + rx * len, cy - len * 0.72, z + rz * len, 16, PAL.magenta, 2.5, 'CRIT')
    lineDust(p, x - rx * len * 0.86, cy + len * 0.6, z - rz * len * 0.86, x + rx * len * 0.86, cy - len * 0.6, z + rz * len * 0.86, 12, PAL.electroWhite, 1.25, 'END_ROD')
    // 심연 가로 베기 — 진홍 보라 수평선
    lineDust(p, x - len * 1.15, cy, z, x + len * 1.15, cy, z, 14, PAL.violet, 2.2, 'CRIT')
    lineDust(p, x - len * 0.9, cy, z, x + len * 0.9, cy, z, 10, PAL.abyss, 1.5, 'PORTAL')
    // 순간 링 3겹
    ringDust(p, x, cy, z, r * 0.55, 10, PAL.violet, 1.9, 'PORTAL', 0.05, 0.2)
    ringDust(p, x, cy, z, r * 0.95, 14, PAL.crimson, 2.1, 'CRIT', 0.07, 0.5)
    ringDust(p, x, y + 0.1, z, r * 1.2, 16, PAL.magenta, 1.8, 'REVERSE_PORTAL', 0.04, 0.8)
    // 순간이동 잔상 (출발 → 도착)
    if (moved) {
      var fx0 = info ? num(info.fromX, x) : x
      var fz0 = info ? num(info.fromZ, z) : z
      lineDust(p, fx0, cy, fz0, x, cy, z, 8, PAL.violetDeep, 2.0, 'PORTAL')
    }
    burstDust(p, x, cy, z, 16, 0.12, r * 0.75, PAL.magenta, PAL.whiteHot, 2.3, 1.2, 'CRIT')
    rayBurst(p, x, cy, z, 6, r * 0.3, r * 1.15, PAL.crimson, 1.8, 'CRIT', 0.3)
    fxParticle(p, 'CRIT', x, cy, z, 10, 0.7, 0.7, 0.7, 0.22)
    fxParticle(p, 'ENCHANTED_HIT', x, cy, z, 7, 0.5, 0.6, 0.5, 0.15)
    fxParticle(p, 'PORTAL', x, cy, z, 8, 0.5, 0.6, 0.5, 0.15)
    fxParticle(p, 'REVERSE_PORTAL', x, cy, z, 5, 0.45, 0.5, 0.45, 0.05)
    fxParticle(p, 'DAMAGE_INDICATOR', x, cy + 0.3, z, 5, 0.4, 0.5, 0.4, 0.12)
    fxParticle(p, 'FLASH', x, cy + 0.4, z, 1, 0, 0, 0, 0)
    fxSoundAt(p, 'ENTITY_PLAYER_ATTACK_CRIT', 1.6, 0.8, x, cy, z)
    fxSoundAt(p, 'ENTITY_PLAYER_ATTACK_STRONG', 1.3, 0.9, x, cy, z)
    fxSoundAt(p, 'ENTITY_ILLUSIONER_MIRROR_MOVE', 0.95, 1.1, x, cy, z)
    fxSoundAt(p, 'ENTITY_ILLUSIONER_CAST_SPELL', 0.9, 0.9, x, cy, z)
    fxSoundAt(p, 'ENTITY_GENERIC_EXPLODE', 1.1, 0.75, x, cy, z)
    fxSoundAt(p, 'BLOCK_AMETHYST_BLOCK_CHIME', 1.0, 1.35, x, cy, z)
    fxSoundAt(p, 'BLOCK_ANVIL_LAND', 0.6, 1.05, x, cy, z)
    fxSoundAt(p, 'ENTITY_ENDERMAN_TELEPORT', 0.75, 1.2, x, cy, z)
    fxFlash(p, { x: x, y: cy - 1, z: z }, PAL.crimson, PAL.violet, 0.16, 260, 2.5, 'ult', VFX_RADIUS)
    shakeNear(p, 1.2, 300, 24)
    if (hits > 0) fxParticle(p, 'SWEEP_ATTACK', x, cy, z, 2, 1.2, 0.3, 1.2, 0.02)
  }

  // ══════════════════════════════════════════════════════════════
  // 궁수
  // ══════════════════════════════════════════════════════════════
  // Lv.10 질풍 화살비 — 청록-에메랄드 화살 폭우 + 바람 소용돌이
  function fxGaleRain(p, phase, info) {
    var pp = posOf(p)
    if (!pp) return
    var x = info ? num(info.x, pp.x) : pp.x
    var y = info ? num(info.y, pp.y) : pp.y
    var z = info ? num(info.z, pp.z) : pp.z
    var r = info ? num(info.radius, 4) : 4
    if (!(r > 1)) r = 4
    var hits = info ? num(info.hits, 0) : 0
    var i, a, rad, ax, az, k, f
    castEmblem(p, x, y + 0.05, z, r * 0.78, PAL.teal, PAL.mint, 'diamond')
    // 하늘에서 떨어지는 화살 14발 — 위쪽 청록 깃 → 아래로 내려오는 궤적 + 금빛 촉
    for (i = 0; i < 14; i++) {
      a = rnd() * Math.PI * 2
      rad = r * 0.75 * sqrtSafe(rnd())
      ax = x + cosSafe(a) * rad
      az = z + sinSafe(a) * rad
      for (k = 0; k < 3; k++) {
        f = k / 2
        dPoint(p, (k === 0 ? PAL.teal : PAL.emerald), ax + f * 0.08, y + 1.2 + f * 5.5, az + f * 0.05, 1.9, 'CRIT')
      }
      dPoint(p, PAL.gold, ax, y + 1.0, az, 1.5, 'FIREWORK')
      if (i % 3 === 0) dPoint(p, PAL.mint, ax + 0.1, y + 2.2, az - 0.1, 1.1, 'END_ROD')
    }
    // 청록 바람 소용돌이 2겹
    spiralDust(p, x, y + 0.2, z, r * 0.92, r * 0.2, 1.4, 18, 2.8, PAL.teal, 2.0, 'CLOUD', 0)
    spiralDust(p, x, y + 0.25, z, r * 0.66, r * 0.15, 1.1, 12, 2.4, PAL.mint, 1.5, 'END_ROD', Math.PI)
    // 지면 바람 링
    ringDust(p, x, y + 0.08, z, r * 0.95, 16, PAL.emerald, 2.0, 'CRIT', 0.05, 0)
    ringDust(p, x, y + 0.12, z, r * 0.45, 12, PAL.mint, 1.4, 'END_ROD', 0.03, 0.4)
    burstDust(p, x, y + 0.7, z, 12, 0.15, r * 0.6, PAL.emerald, PAL.mint, 2.0, 1.1, 'CRIT')
    fxParticle(p, 'CLOUD', x, y + 0.4, z, 8, r * 0.5, 0.15, r * 0.5, 0.05)
    fxParticle(p, 'CRIT', x, y + 1.0, z, 8, r * 0.45, 0.5, r * 0.45, 0.12)
    fxParticle(p, 'END_ROD', x, y + 0.6, z, 6, r * 0.4, 0.25, r * 0.4, 0.02)
    if (hits > 0) fxParticle(p, 'SWEEP_ATTACK', x, y + 0.9, z, 2, r * 0.35, 0.2, r * 0.35, 0.02)
    fxSoundAt(p, 'ENTITY_ARROW_SHOOT', 1.35, 1.25, x, y + 1, z)
    fxSoundAt(p, 'ENTITY_ARROW_SHOOT', 1.15, 1.4, x, y + 1, z)
    fxSoundAt(p, 'ENTITY_ARROW_SHOOT', 0.95, 1.05, x, y + 1, z)
    fxSoundAt(p, 'ITEM_TRIDENT_RIPTIDE_1', 0.75, 1.3, x, y + 1, z)
    fxSoundAt(p, 'BLOCK_AMETHYST_BLOCK_CHIME', 0.65, 1.6, x, y + 1, z)
    fxFlash(p, { x: x, y: y, z: z }, PAL.teal, PAL.emerald, 0.06, 150, 1.0, 'hit', VFX_RADIUS)
    shakeNear(p, 0.5, 170, 0)
  }

  // Lv.20 속박 덩굴 — 에메랄드 덩굴 폭발 + 육각 별
  function fxVineSnare(p, phase, info) {
    var pp = posOf(p)
    if (!pp) return
    var x = info ? num(info.x, pp.x) : pp.x
    var y = info ? num(info.y, pp.y) : pp.y
    var z = info ? num(info.z, pp.z) : pp.z
    var r = info ? num(info.radius, 4.5) : 4.5
    if (!(r > 1)) r = 4.5
    var hits = info ? num(info.hits, 0) : 0
    var k, s, a, rr, j, wave
    castEmblem(p, x, y + 0.05, z, r * 0.72, PAL.emerald, PAL.jade, 'hex')
    // 뻗어 나가는 덩굴 8갈래 — 물결치며 자라남
    for (k = 0; k < 8; k++) {
      a = k * Math.PI * 2 / 8 + 0.2
      for (s = 0; s < 4; s++) {
        rr = r * (0.12 + 0.88 * s / 3)
        wave = sinSafe(s * 1.7 + k) * 0.16
        dPoint(p, PAL.emerald, x + cosSafe(a) * rr, y + 0.15 + wave + s * 0.14, z + sinSafe(a) * rr, 2.1, 'CRIT')
        if (s === 3) dPoint(p, PAL.leaf, x + cosSafe(a + 0.22) * rr, y + 0.55 + wave, z + sinSafe(a + 0.22) * rr, 1.5, 'VILLAGER_HAPPY')
      }
    }
    // 속박 고리 + 육각 별
    ringDust(p, x, y + 0.1, z, r * 0.95, 18, PAL.jade, 2.1, 'CRIT', 0.05, 0.15)
    ringDust(p, x, y + 0.14, z, r * 0.5, 12, PAL.mint, 1.5, 'END_ROD', 0.03, 0.45)
    starDust(p, x, y + 0.18, z, r * 0.68, 6, PAL.leaf, 1.5, 'VILLAGER_HAPPY', 0.3)
    for (j = 0; j < 6; j++) {
      a = rnd() * Math.PI * 2
      dPoint(p, PAL.leaf, x + cosSafe(a) * r * 0.7 * rnd(), y + 0.6 + rnd() * 1.4, z + sinSafe(a) * r * 0.7 * rnd(), 1.4, 'SPORE_BLOSSOM_AIR')
    }
    burstDust(p, x, y + 0.6, z, 12, 0.12, r * 0.55, PAL.emerald, PAL.jade, 2.0, 1.1, 'CRIT')
    fxParticle(p, 'SPORE_BLOSSOM_AIR', x, y + 0.8, z, 8, r * 0.4, 0.4, r * 0.4, 0.02)
    fxParticle(p, 'COMPOSTER', x, y + 0.5, z, 6, r * 0.35, 0.3, r * 0.35, 0.02)
    fxParticle(p, 'HAPPY_VILLAGER', x, y + 0.9, z, 5, r * 0.35, 0.3, r * 0.35, 0.02)
    if (hits > 0) fxParticle(p, 'CRIT', x, y + 0.9, z, 6, r * 0.35, 0.35, r * 0.35, 0.1)
    fxSoundAt(p, 'BLOCK_GRASS_BREAK', 1.3, 0.9, x, y, z)
    fxSoundAt(p, 'ENTITY_PLAYER_ATTACK_SWEEP', 1.0, 1.05, x, y, z)
    fxSoundAt(p, 'BLOCK_AMETHYST_BLOCK_CHIME', 0.75, 1.2, x, y, z)
    fxSoundAt(p, 'BLOCK_NOTE_BLOCK_CHIME', 0.65, 1.1, x, y, z)
    fxSoundAt(p, 'BLOCK_ENCHANTMENT_TABLE_USE', 0.65, 1.3, x, y, z)
    fxFlash(p, { x: x, y: y, z: z }, PAL.emerald, PAL.jade, 0.06, 150, 0.9, 'hit', VFX_RADIUS)
    shakeNear(p, 0.45, 160, 0)
  }

  // Lv.30 성운 유성시 (궁극기) — 별빛-청록 관통 에너지파 + 끝점 확산 충격파
  function fxStarMeteor(p, phase, info) {
    var pp = posOf(p)
    if (!pp) return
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
    // 빔 수직 두 축 (나선 별가루용)
    var ux = -dz, uy = 0, uz = dx
    var ul = sqrtSafe(ux * ux + uz * uz)
    if (ul < 0.001) { ux = 1; uz = 0; ul = 1 }
    ux = ux / ul; uz = uz / ul
    var vx = dy * uz - dz * uy, vy = dz * ux - dx * uz, vz = dx * uy - dy * ux
    var k, f, t, ang, oy, ox, oz
    castEmblem(p, pp.x, pp.y + 0.05, pp.z, 1.7, PAL.teal, PAL.gold, 'diamond')
    // 관통 에너지파 코어 — 백색 + 청록 + 민트 3겹
    lineDust(p, sx, sy, sz, ex, ey, ez, 22, PAL.white, 1.5, 'END_ROD')
    lineDust(p, sx, sy, sz, ex, ey, ez, 18, PAL.teal, 2.6, 'END_ROD')
    lineDust(p, sx, sy, sz, ex, ey, ez, 14, PAL.emerald, 3.4, 'CRIT')
    // 나선 별가루
    for (k = 0; k < 22; k++) {
      f = k / 21
      t = len * f
      ang = f * Math.PI * 2 * 2.0
      oy = vy * sinSafe(ang) * 0.55
      ox = (ux * cosSafe(ang) + vx * sinSafe(ang)) * 0.55
      oz = (uz * cosSafe(ang) + vz * sinSafe(ang)) * 0.55
      dPoint(p, (k % 2 === 0) ? PAL.mint : PAL.gold, sx + dx * t + ox, sy + dy * t + oy, sz + dz * t + oz, 1.5, 'END_ROD')
    }
    // 끝점 확산 충격파
    ringDust(p, ex, ey, ez, 1.5, 14, PAL.teal, 2.1, 'CRIT', 0.08, 0)
    ringDust(p, ex, ey, ez, 3.0, 18, PAL.emerald, 2.2, 'CRIT', 0.12, 0.3)
    ringDust(p, ex, ey, ez, splashR, 16, PAL.mint, 1.7, 'END_ROD', 0.1, 0.6)
    starDust(p, ex, ey, ez, splashR * 0.65, 6, PAL.gold, 1.5, 'FIREWORK', 0.25)
    rayBurst(p, ex, ey, ez, 8, 0.3, splashR * 0.85, PAL.emerald, 1.8, 'CRIT', 0.2)
    burstDust(p, ex, ey, ez, 14, 0.15, splashR * 0.6, PAL.teal, PAL.whiteHot, 2.2, 1.2, 'CRIT')
    fxParticle(p, 'END_ROD', ex, ey, ez, 10, 0.6, 0.6, 0.6, 0.05)
    fxParticle(p, 'FIREWORK', ex, ey, ez, 8, 0.7, 0.6, 0.7, 0.06)
    fxParticle(p, 'CRIT', ex, ey, ez, 8, 0.6, 0.6, 0.6, 0.15)
    fxParticle(p, 'ELECTRIC_SPARK', ex, ey, ez, 6, 0.5, 0.5, 0.5, 0.2)
    fxParticle(p, 'FLASH', ex, ey, ez, 1, 0, 0, 0, 0)
    fxParticle(p, 'SWEEP_ATTACK', sx + dx * 2, sy + dy * 2, sz + dz * 2, 2, 0.3, 0.2, 0.3, 0.02)
    if (hits > 0) fxParticle(p, 'DAMAGE_INDICATOR', ex, ey, ez, 5, 0.5, 0.5, 0.5, 0.15)
    fxSound(p, 'ENTITY_ARROW_SHOOT', 1.5, 0.9)
    fxSound(p, 'ITEM_TRIDENT_RIPTIDE_3', 1.0, 0.9)
    fxSoundAt(p, 'ENTITY_GENERIC_EXPLODE', 1.25, 1.1, ex, ey, ez)
    fxSoundAt(p, 'FIREWORK_ROCKET_LARGE_BLAST', 1.0, 1.1, ex, ey, ez)
    fxSoundAt(p, 'BLOCK_AMETHYST_BLOCK_CHIME', 1.1, 1.5, ex, ey, ez)
    fxSound(p, 'BLOCK_BEACON_ACTIVATE', 0.8, 1.5)
    fxFlash(p, { x: ex, y: ey - 1, z: ez }, PAL.teal, PAL.emerald, 0.15, 240, 2.3, 'ult', VFX_RADIUS)
    shakeNear(p, 1.1, 280, 24)
  }

  // ══════════════════════════════════════════════════════════════
  // 법사
  // ══════════════════════════════════════════════════════════════
  // Lv.10 빙결 창 — 백청 냉기 창 관통 + 결정 나선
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
    if (len > 22) len = 22
    var hits = info ? num(info.hits, 0) : 0
    var ex = sx + dx * len, ey = sy + dy * len, ez = sz + dz * len
    var ux = -dz, uz = dx
    var ul = sqrtSafe(ux * ux + uz * uz)
    if (ul < 0.001) { ux = 1; uz = 0; ul = 1 }
    ux = ux / ul; uz = uz / ul
    var k, f, t, ang, ox, oy, oz
    castEmblem(p, pp.x, pp.y + 0.05, pp.z, 1.6, PAL.iceDeep, PAL.ice, 'diamond')
    // 냉기 창 코어 — 백청 + 얼음 + 심청 3겹
    lineDust(p, sx, sy, sz, ex, ey, ez, 18, PAL.white, 1.4, 'SNOWFLAKE')
    lineDust(p, sx, sy, sz, ex, ey, ez, 16, PAL.ice, 2.2, 'END_ROD')
    lineDust(p, sx, sy, sz, ex, ey, ez, 12, PAL.iceDeep, 2.8, 'SNOWFLAKE')
    // 결정 나선 2겹
    for (k = 0; k < 16; k++) {
      f = k / 15
      t = len * f
      ang = f * Math.PI * 2 * 1.8
      ox = (ux * cosSafe(ang)) * 0.42
      oz = (uz * cosSafe(ang)) * 0.42
      oy = sinSafe(ang) * 0.42
      dPoint(p, (k % 2 === 0) ? PAL.ice : PAL.cyan, sx + dx * t + ox, sy + dy * t + oy, sz + dz * t + oz, 1.4, 'SNOWFLAKE')
    }
    // 창끝 냉기 폭발 + 육각 눈결정
    ringDust(p, ex, ey, ez, 1.1, 12, PAL.ice, 1.9, 'SNOWFLAKE', 0.06, 0)
    ringDust(p, ex, ey, ez, 0.55, 8, PAL.white, 1.2, 'END_ROD', 0.03, 0.4)
    starDust(p, ex, ey, ez, 1.25, 6, PAL.cyan, 1.4, 'SNOWFLAKE', 0.2)
    burstDust(p, ex, ey, ez, 12, 0.1, 0.95, PAL.iceDeep, PAL.white, 2.0, 1.1, 'SNOWFLAKE')
    fxParticle(p, 'SNOWFLAKE', ex, ey, ez, 14, 0.6, 0.6, 0.6, 0.08)
    fxParticle(p, 'SNOWFLAKE', sx + dx * 2, sy + dy * 2, sz + dz * 2, 6, 0.3, 0.3, 0.3, 0.03)
    fxParticle(p, 'END_ROD', ex, ey, ez, 6, 0.4, 0.4, 0.4, 0.03)
    fxParticle(p, 'CRIT', ex, ey, ez, 6, 0.4, 0.4, 0.4, 0.12)
    if (hits > 0) fxParticle(p, 'DAMAGE_INDICATOR', ex, ey, ez, 4, 0.4, 0.4, 0.4, 0.12)
    fxSound(p, 'BLOCK_GLASS_BREAK', 1.1, 1.5)
    fxSound(p, 'BLOCK_SNOW_BREAK', 1.2, 1.2)
    fxSoundAt(p, 'BLOCK_AMETHYST_BLOCK_CHIME', 0.95, 1.7, ex, ey, ez)
    fxSound(p, 'ENTITY_PLAYER_ATTACK_SWEEP', 0.85, 1.5)
    fxSound(p, 'ITEM_TRIDENT_RIPTIDE_1', 0.7, 1.5)
    fxFlash(p, { x: ex, y: ey - 1, z: ez }, PAL.ice, PAL.iceDeep, 0.07, 150, 1.0, 'hit', VFX_RADIUS)
    shakeNear(p, 0.4, 160, 0)
  }

  // Lv.20 유성 낙하 — 하늘→지면 화염 궤적 + 3단 불꽃 대폭발 (지형 파괴 없음)
  function fxMeteorFall(p, phase, info) {
    var pp = posOf(p)
    if (!pp) return
    var x = info ? num(info.x, pp.x) : pp.x
    var y = info ? num(info.y, pp.y) : pp.y
    var z = info ? num(info.z, pp.z) : pp.z
    var r = info ? num(info.radius, 4.5) : 4.5
    if (!(r > 1)) r = 4.5
    var hits = info ? num(info.hits, 0) : 0
    var k, f, a, rad, hx, hz
    // 지면 파이로 원소 문양
    castEmblem(p, x, y + 0.06, z, r * 0.8, PAL.pyroGold, PAL.pyroOrange, 'tri')
    // 하늘에서 떨어지는 메테오 궤적 — 위쪽에서 지면까지 나선 잔불
    for (k = 0; k < 14; k++) {
      f = k / 13
      hx = x + cosSafe(f * 5.2) * 0.35 * (1 - f)
      hz = z + sinSafe(f * 5.2) * 0.35 * (1 - f)
      dPoint(p, PAL.pyroOrange, hx, y + 1.0 + f * 11.0, hz, 2.6, 'FLAME')
      if (k % 2 === 0) dPoint(p, PAL.whiteHot, hx, y + 0.9 + f * 11.0, hz, 1.5, 'FLAME')
      if (k % 3 === 0) dPoint(p, PAL.pyroRed, hx + 0.3, y + 0.6 + f * 11.0, hz - 0.2, 2.2, 'SOUL_FIRE_FLAME')
    }
    // 3단 동심원 폭발 — 백열 / 화염 / 잔불
    ringDust(p, x, y + 0.1, z, r * 0.36, 12, PAL.whiteHot, 1.8, 'FLAME', 0.1, 0)
    ringDust(p, x, y + 0.14, z, r * 0.66, 14, PAL.pyroOrange, 2.3, 'FLAME', 0.14, 0.3)
    ringDust(p, x, y + 0.18, z, r * 0.96, 16, PAL.pyroRed, 2.5, 'SOUL_FIRE_FLAME', 0.18, 0.6)
    ringDust(p, x, y + 0.22, z, r * 0.82, 12, PAL.ember, 1.9, 'SMOKE', 0.04, 0.1)
    rayBurst(p, x, y + 0.6, z, 6, r * 0.22, r * 0.9, PAL.pyroOrange, 2.1, 'FLAME', 0.15)
    rayBurst(p, x, y + 0.7, z, 6, r * 0.12, r * 0.6, PAL.whiteHot, 1.3, 'FLAME', 0.6)
    spiralDust(p, x, y + 0.2, z, r * 0.55, r * 0.18, 1.3, 12, r * 0.9, PAL.pyroGold, 1.8, 'FLAME', 0)
    burstDust(p, x, y + 0.8, z, 16, 0.12, r * 0.6, PAL.pyroOrange, PAL.whiteHot, 2.3, 1.2, 'FLAME')
    fxParticle(p, 'EXPLOSION', x, y + 0.5, z, 1, 0, 0, 0, 0)
    fxParticle(p, 'FLAME', x, y + 0.6, z, 16, r * 0.4, 0.4, r * 0.4, 0.06)
    fxParticle(p, 'SOUL_FIRE_FLAME', x, y + 0.5, z, 6, r * 0.35, 0.3, r * 0.35, 0.04)
    fxParticle(p, 'LAVA', x, y + 0.4, z, 5, r * 0.3, 0.25, r * 0.3, 0.0)
    fxParticle(p, 'LARGE_SMOKE', x, y + 1.0, z, 6, r * 0.35, 0.4, r * 0.35, 0.03)
    fxParticle(p, 'SMOKE', x, y + 1.6, z, 6, r * 0.4, 0.5, r * 0.4, 0.04)
    fxParticle(p, 'FIREWORK', x, y + 0.8, z, 6, r * 0.4, 0.45, r * 0.4, 0.06)
    fxParticle(p, 'CRIT', x, y + 0.7, z, 6, r * 0.35, 0.3, r * 0.35, 0.12)
    if (hits > 0) fxParticle(p, 'DAMAGE_INDICATOR', x, y + 1.2, z, 5, 0.6, 0.4, 0.6, 0.15)
    fxSoundAt(p, 'ENTITY_GENERIC_EXPLODE', 1.9, 0.85, x, y + 0.5, z)
    fxSoundAt(p, 'ENTITY_GENERIC_EXPLODE', 1.0, 0.65, x, y + 0.5, z)
    fxSoundAt(p, 'ENTITY_BLAZE_SHOOT', 1.2, 0.8, x, y + 1, z)
    fxSoundAt(p, 'BLOCK_FIRE_EXTINGUISH', 1.0, 0.8, x, y, z)
    fxSoundAt(p, 'BLOCK_ANVIL_LAND', 0.5, 1.2, x, y, z)
    fxSoundAt(p, 'FIREWORK_ROCKET_LARGE_BLAST', 0.8, 1.2, x, y, z)
    fxFlash(p, { x: x, y: y, z: z }, PAL.pyroOrange, PAL.pyroRed, 0.14, 220, 2.4, 'ult', VFX_RADIUS)
    shakeNear(p, 1.15, 300, 24)
  }

  // Lv.30 천벌의 뇌우 (궁극기) — 거대 전격 육각 문양 + 5갈래 연속 낙뢰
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
    var k, i, sx, sz, a
    // 거대 전격 원소 문양 — 3겹 링 + 육각 별 + 내곽 육각형
    ringDust(p, x, y + 0.08, z, R * 0.92, 22, PAL.electroCyan, 2.2, 'ELECTRIC_SPARK', 0.06, 0)
    ringDust(p, x, y + 0.12, z, R * 0.6, 14, PAL.electroViolet, 1.9, 'END_ROD', 0.04, 0.3)
    ringDust(p, x, y + 0.16, z, R * 0.32, 10, PAL.electroWhite, 1.4, 'ELECTRIC_SPARK', 0.03, 0.6)
    starDust(p, x, y + 0.2, z, R * 0.68, 6, PAL.electroCyan, 1.7, 'END_ROD', 0.25)
    polyDust(p, x, y + 0.22, z, R * 0.46, 6, PAL.electroViolet, 1.6, 'ELECTRIC_SPARK', 0.5)
    // 5갈래 연속 낙뢰 — 각 낙뢰마다 하늘→지면 지그재그 줄기 + 지면 파문
    for (i = 0; i < strikes.length && i < 7; i++) {
      sx = num(strikes[i].x, x)
      sz = num(strikes[i].z, z)
      boltDust(p, sx, sz, y + 0.2, 9.0, 0.95, 7, PAL.electroViolet, PAL.electroWhite, 2.2, 1.1, 'ELECTRIC_SPARK')
      ringDust(p, sx, y + 0.25, sz, 2.0, 8, PAL.electroCyan, 1.9, 'ELECTRIC_SPARK', 0.04, i * 0.4)
      dPoint(p, PAL.electroWhite, sx, y + 0.4, sz, 2.4, 'END_ROD')
    }
    // 중앙 방사 스파크 + 코어 버스트
    rayBurst(p, x, y + 0.3, z, 8, 0.3, R * 0.4, PAL.electroViolet, 1.8, 'ELECTRIC_SPARK', 0.2)
    burstDust(p, x, y + 1.0, z, 16, 0.15, 2.2, PAL.electroViolet, PAL.electroWhite, 2.2, 1.2, 'ELECTRIC_SPARK')
    for (k = 0; k < 4; k++) {
      a = k * Math.PI / 2 + 0.4
      dPoint(p, PAL.electroCyan, x + cosSafe(a) * R * 0.8, y + 2.2 + k * 0.4, z + sinSafe(a) * R * 0.8, 1.8, 'END_ROD')
    }
    fxParticle(p, 'ELECTRIC_SPARK', x, y + 1.2, z, 16, R * 0.4, 1.4, R * 0.4, 0.25)
    fxParticle(p, 'END_ROD', x, y + 1.6, z, 8, R * 0.35, 1.6, R * 0.35, 0.06)
    fxParticle(p, 'CRIT', x, y + 1.0, z, 8, R * 0.4, 0.8, R * 0.4, 0.25)
    fxParticle(p, 'FLASH', x, y + 1.0, z, 1, 0, 0, 0, 0)
    fxParticle(p, 'CLOUD', x, y + 0.3, z, 6, R * 0.4, 0.15, R * 0.4, 0.04)
    fxSoundAt(p, 'ENTITY_LIGHTNING_BOLT_THUNDER', 2.0, 1.0, x, y + 1, z)
    fxSoundAt(p, 'ENTITY_LIGHTNING_BOLT_IMPACT', 1.6, 1.1, x, y + 1, z)
    fxSoundAt(p, 'ENTITY_LIGHTNING_BOLT_IMPACT', 1.1, 0.85, x, y + 1, z)
    fxSoundAt(p, 'BLOCK_ANVIL_LAND', 0.5, 1.4, x, y, z)
    fxSoundAt(p, 'BLOCK_AMETHYST_BLOCK_CHIME', 0.9, 1.5, x, y, z)
    fxFlash(p, { x: x, y: y, z: z }, PAL.electroCyan, PAL.electroViolet, 0.16, 260, 2.5, 'ult', VFX_RADIUS)
    shakeNear(p, 1.3, 340, 24)
    if (hits > 0) fxParticle(p, 'DAMAGE_INDICATOR', x, y + 1.4, z, 4, R * 0.3, 0.5, R * 0.3, 0.15)
  }

  // ══════════════════════════════════════════════════════════════
  // 도사
  // ══════════════════════════════════════════════════════════════
  // Lv.10 정화의 부적 — 비취-금 부적 3연사 + 정화 파동
  function fxPureTalisman(p, phase, info) {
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
    var r, off, yw, dx, dy, dz, k, t, f
    castEmblem(p, pp.x, pp.y + 0.05, pp.z, 1.6, PAL.jade, PAL.paleGold, 'diamond')
    // 부적 3연사 — 비취 궤적 + 금빛 봉인 문양
    for (r = 0; r < rays; r++) {
      off = (r - (rays - 1) / 2) * spread * Math.PI / 180
      yw = yaw * Math.PI / 180 + off
      dx = -sinSafe(yw) * cp; dy = -sp; dz = cosSafe(yw) * cp
      for (k = 1; k <= 8; k++) {
        f = k / 8
        t = range * f
        dPoint(p, PAL.jade, sx + dx * t, sy + dy * t, sz + dz * t, 1.9, 'ENCHANT')
      }
      for (k = 1; k <= 4; k++) {
        f = k / 4
        t = range * f
        dPoint(p, PAL.paleGold, sx + dx * t, sy + dy * t + 0.12, sz + dz * t, 1.4, 'END_ROD')
      }
      // 부적 봉인 문양 — 길 중간·끝의 작은 사각 문양
      polyDust(p, sx + dx * range * 0.55, sy + dy * range * 0.55, sz + dz * range * 0.55, 0.34, 4, PAL.paleGold, 1.5, 'END_ROD', r * 0.4)
      burstDust(p, sx + dx * range * 0.9, sy + dy * range * 0.9, sz + dz * range * 0.9, 6, 0.05, 0.45, PAL.jade, PAL.paleGold, 1.8, 1.1, 'ENCHANT')
    }
    // 정화 파동 — 나와 주변 아군에게 퍼지는 옥빛 링
    ringDust(p, pp.x, pp.y + 0.1, pp.z, 1.8, 14, PAL.jade, 1.8, 'ENCHANT', 0.04, 0)
    ringDust(p, pp.x, pp.y + 0.14, pp.z, 3.0, 16, PAL.paleGold, 1.5, 'END_ROD', 0.05, 0.3)
    spiralDust(p, pp.x, pp.y + 0.2, pp.z, 1.6, 0.3, 1.2, 12, 2.0, PAL.leaf, 1.5, 'VILLAGER_HAPPY', 0)
    burstDust(p, pp.x, pp.y + 1.1, pp.z, 10, 0.1, 0.9, PAL.jade, PAL.paleGold, 1.8, 1.1, 'ENCHANT')
    fxParticle(p, 'ENCHANT', pp.x, pp.y + 1.1, pp.z, 10, 1.2, 0.7, 1.2, 0.25)
    fxParticle(p, 'VILLAGER_HAPPY', pp.x, pp.y + 0.9, pp.z, 6, 1.1, 0.4, 1.1, 0.02)
    fxParticle(p, 'END_ROD', sx, sy, sz, 5, 0.3, 0.3, 0.3, 0.03)
    if (hits > 0) fxParticle(p, 'CRIT', sx, sy, sz, 5, 0.3, 0.3, 0.3, 0.12)
    if (cleansed > 0) fxParticle(p, 'TOTEM_OF_UNDYING', pp.x, pp.y + 1.3, pp.z, 3, 0.4, 0.5, 0.4, 0.04)
    fxSound(p, 'BLOCK_ENCHANTMENT_TABLE_USE', 1.2, 1.2)
    fxSound(p, 'BLOCK_AMETHYST_BLOCK_CHIME', 0.9, 1.4)
    fxSound(p, 'BLOCK_NOTE_BLOCK_CHIME', 0.8, 1.6)
    fxSound(p, 'ENTITY_PLAYER_ATTACK_SWEEP', 0.7, 1.4)
    fxFlash(p, pp, PAL.jade, PAL.paleGold, 0.06, 150, 0.9, 'hit', VFX_RADIUS)
    shakeNear(p, 0.35, 140, 0)
  }

  // Lv.20 신수 등불 — 옥색 영혼 등불 장판 (발동 + 1초마다 치유·피해 펄스)
  function fxSpiritTotem(p, phase, info) {
    var pp = posOf(p)
    if (!pp) return
    var x = info ? num(info.x, pp.x) : pp.x
    var y = info ? num(info.y, pp.y) : pp.y
    var z = info ? num(info.z, pp.z) : pp.z
    var r = info ? num(info.radius, 4.5) : 4.5
    if (!(r > 1)) r = 4.5
    if (phase === 'tick') {
      // 1초마다 가볍게 — 옥빛 등불이 숨 쉬는 펄스
      ringDust(p, x, y + 0.1, z, r * 0.86, 10, PAL.jade, 1.6, 'GLOW', 0.03, 0.2)
      ringDust(p, x, y + 0.14, z, r * 0.45, 6, PAL.paleGold, 1.2, 'END_ROD', 0.02, 0.5)
      spiralDust(p, x, y + 0.2, z, 0.7, 0.2, 0.9, 8, 1.8, PAL.leaf, 1.4, 'SPORE_BLOSSOM_AIR', 0)
      burstDust(p, x, y + 1.1, z, 4, 0.05, 0.4, PAL.jade, PAL.paleGold, 1.5, 1.0, 'GLOW')
      fxParticle(p, 'GLOW', x, y + 1.2, z, 3, 0.3, 0.4, 0.3, 0.0)
      fxParticle(p, 'SOUL', x, y + 1.0, z, 2, 0.25, 0.4, 0.25, 0.02)
      fxParticle(p, 'END_ROD', x, y + 0.4, z, 3, 0.3, 0.05, 0.3, 0.0)
      fxSoundAt(p, 'BLOCK_AMETHYST_BLOCK_CHIME', 0.4, 1.5, x, y + 1, z)
      return
    }
    var k, a
    castEmblem(p, x, y + 0.05, z, r * 0.72, PAL.jade, PAL.paleGold, 'hex')
    // 등불 장판 — 3겹 원 + 바닥 육각 별
    ringDust(p, x, y + 0.1, z, r * 0.92, 18, PAL.jade, 2.0, 'GLOW', 0.04, 0)
    ringDust(p, x, y + 0.14, z, r * 0.62, 12, PAL.paleGold, 1.5, 'END_ROD', 0.03, 0.35)
    ringDust(p, x, y + 0.18, z, r * 0.34, 8, PAL.leaf, 1.4, 'VILLAGER_HAPPY', 0.02, 0.6)
    starDust(p, x, y + 0.2, z, r * 0.5, 6, PAL.paleGold, 1.4, 'END_ROD', 0.2)
    // 등불 기둥 — 옥색 영혼 불꽃 + 금빛 심지
    lineDust(p, x, y + 0.3, z, x, y + 2.6, z, 8, PAL.jade, 2.0, 'GLOW')
    lineDust(p, x, y + 0.6, z, x, y + 2.3, z, 6, PAL.paleGold, 1.3, 'END_ROD')
    spiralDust(p, x, y + 0.3, z, 0.9, 0.25, 1.5, 14, 2.4, PAL.leaf, 1.6, 'SPORE_BLOSSOM_AIR', 0)
    spiralDust(p, x, y + 0.3, z, 0.6, 0.15, 1.2, 10, 2.6, PAL.petal, 1.4, 'CHERRY_LEAVES', Math.PI)
    burstDust(p, x, y + 1.3, z, 12, 0.1, 0.8, PAL.jade, PAL.paleGold, 1.9, 1.1, 'GLOW')
    for (k = 0; k < 6; k++) {
      a = k * Math.PI / 3 + 0.3
      dPoint(p, PAL.jade, x + cosSafe(a) * r * 0.8, y + 0.5, z + sinSafe(a) * r * 0.8, 1.7, 'GLOW')
    }
    fxParticle(p, 'GLOW', x, y + 1.4, z, 8, 0.5, 0.6, 0.5, 0.0)
    fxParticle(p, 'SOUL', x, y + 1.2, z, 6, 0.35, 0.5, 0.35, 0.02)
    fxParticle(p, 'SPORE_BLOSSOM_AIR', x, y + 0.9, z, 6, r * 0.35, 0.3, r * 0.35, 0.01)
    fxParticle(p, 'END_ROD', x, y + 0.3, z, 5, r * 0.3, 0.05, r * 0.3, 0.0)
    fxParticle(p, 'CHERRY_LEAVES', x, y + 1.6, z, 5, r * 0.35, 0.3, r * 0.35, 0.02)
    fxSound(p, 'BLOCK_BEACON_ACTIVATE', 1.15, 1.35)
    fxSound(p, 'BLOCK_BREWING_STAND_BREW', 1.15, 1.15)
    fxSound(p, 'BLOCK_AMETHYST_BLOCK_CHIME', 1.0, 1.3)
    fxSound(p, 'BLOCK_NOTE_BLOCK_CHIME', 0.75, 1.5)
    fxFlash(p, { x: x, y: y, z: z }, PAL.jade, PAL.paleGold, 0.07, 180, 1.1, 'soft', VFX_RADIUS)
    // 신수 등불은 카메라를 흔들지 않는다
  }

  // Lv.30 선인의 천궁 (궁극기) — 거대 금-비취 6각 천궁 마법진 + 빛기둥 + 승천 꽃잎
  function fxImmortalPalace(p, phase, info) {
    var pp = posOf(p)
    if (!pp) return
    var x = info ? num(info.x, pp.x) : pp.x
    var y = info ? num(info.y, pp.y) : pp.y
    var z = info ? num(info.z, pp.z) : pp.z
    var R = info ? num(info.radius, 9) : 9
    if (!(R > 1.5)) R = 9
    var affected = info ? num(info.affected, 1) : 1
    var k, a, px, pz
    // 거대 6각 천궁 마법진 — 바깥 비취 원 / 6각 별 / 금빛 육각형 / 백열 중심
    ringDust(p, x, y + 0.08, z, R * 0.96, 24, PAL.jade, 2.2, 'GLOW', 0.04, 0)
    ringDust(p, x, y + 0.1, z, R * 0.84, 20, PAL.paleGold, 1.7, 'END_ROD', 0.03, 0.3)
    starDust(p, x, y + 0.14, z, R * 0.78, 6, PAL.paleGold, 1.6, 'END_ROD', 0.15)
    polyDust(p, x, y + 0.18, z, R * 0.55, 6, PAL.gold, 1.7, 'GLOW', 0.4)
    polyDust(p, x, y + 0.22, z, R * 0.34, 6, PAL.jade, 1.5, 'END_ROD', 0.1)
    ringDust(p, x, y + 0.26, z, R * 0.2, 10, PAL.whiteHot, 1.6, 'END_ROD', 0.02, 0.6)
    // 여섯 빛기둥 — 천궁의 기둥
    for (k = 0; k < 6; k++) {
      a = k * Math.PI / 3 + 0.26
      px = x + cosSafe(a) * R * 0.72
      pz = z + sinSafe(a) * R * 0.72
      lineDust(p, px, y + 0.3, pz, px, y + 3.2, pz, 6, PAL.jade, 1.9, 'GLOW')
      lineDust(p, px, y + 0.6, pz, px, y + 2.8, pz, 4, PAL.paleGold, 1.2, 'END_ROD')
      dPoint(p, PAL.whiteHot, px, y + 3.3, pz, 2.0, 'END_ROD')
    }
    // 승천하는 꽃잎·빛 알갱이 소용돌이
    spiralDust(p, x, y + 0.2, z, R * 0.7, R * 0.2, 1.15, 18, 3.0, PAL.leaf, 1.8, 'SPORE_BLOSSOM_AIR', 0)
    spiralDust(p, x, y + 0.25, z, R * 0.5, 0.15, 0.95, 14, 3.3, PAL.paleGold, 1.5, 'END_ROD', 2.1)
    spiralDust(p, x, y + 0.3, z, R * 0.38, 0.1, 0.85, 12, 3.5, PAL.petal, 1.5, 'CHERRY_LEAVES', 4.2)
    burstDust(p, x, y + 1.4, z, 16, 0.15, 1.5, PAL.jade, PAL.whiteHot, 2.1, 1.2, 'GLOW')
    lineDust(p, x, y + 0.3, z, x, y + 4.2, z, 10, PAL.paleGold, 2.0, 'END_ROD')
    fxParticle(p, 'TOTEM_OF_UNDYING', x, y + 1.6, z, 8, 0.8, 0.8, 0.8, 0.05)
    fxParticle(p, 'HEART', x, y + 1.5, z, 10, R * 0.35, 0.6, R * 0.35, 0.02)
    fxParticle(p, 'ENCHANT', x, y + 1.4, z, 10, 0.8, 1.0, 0.8, 0.15)
    fxParticle(p, 'END_ROD', x, y + 0.4, z, 8, R * 0.35, 0.1, R * 0.35, 0.0)
    fxParticle(p, 'GLOW', x, y + 1.2, z, 8, R * 0.3, 0.6, R * 0.3, 0.0)
    fxParticle(p, 'FIREWORK', x, y + 1.2, z, 6, R * 0.3, 0.7, R * 0.3, 0.05)
    fxParticle(p, 'CHERRY_LEAVES', x, y + 2.0, z, 5, R * 0.3, 0.6, R * 0.3, 0.02)
    if (affected > 1) fxParticle(p, 'HEART', x, y + 2.2, z, 2, 0.5, 0.4, 0.5, 0.02)
    fxSound(p, 'BLOCK_BEACON_ACTIVATE', 1.5, 1.2)
    fxSound(p, 'BLOCK_BEACON_POWER_SELECT', 1.1, 1.5)
    fxSound(p, 'BLOCK_AMETHYST_BLOCK_CHIME', 1.2, 1.25)
    fxSound(p, 'BLOCK_NOTE_BLOCK_CHIME', 0.95, 1.4)
    fxSound(p, 'ENTITY_PLAYER_LEVELUP', 0.9, 1.1)
    fxSound(p, 'BLOCK_BREWING_STAND_BREW', 1.1, 1.05)
    fxFlash(p, { x: x, y: y, z: z }, PAL.jade, PAL.paleGold, 0.15, 260, 2.2, 'ult', VFX_RADIUS)
    shakeNear(p, 0.45, 220, 24)
  }

  // ── 상위 스킬 라우팅 ─────────────────────────────────────────────
  var TIER_IDS = {
    earth_shatter: 1, iron_roar: 1, lava_cleave: 1,
    venom_flurry: 1, smoke_veil: 1, abyss_exec: 1,
    gale_rain: 1, vine_snare: 1, star_meteor: 1,
    frost_lance: 1, meteor_fall: 1, thunder_storm: 1,
    pure_talisman: 1, spirit_totem: 1, immortal_palace: 1
  }
  var ULT_IDS = {
    lava_cleave: 1, abyss_exec: 1, star_meteor: 1, thunder_storm: 1, immortal_palace: 1
  }
  function hasTier(id) { return !!TIER_IDS[String(id || '')] }

  function tierEmit(p, skillId, phase, info) {
    if (!p) return
    // RRPG 차원 전용 — 생활 월드(!isRrpg)에서는 아무 연출도 하지 않는다
    if (entityDimId(p) !== DIM) return
    var id = String(skillId || '')
    if (!hasTier(id)) return
    var args = info || {}
    SEED = nextSeed()
    RNG = SEED
    beginFx(!!ULT_IDS[id])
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
    if (id === 'meteor_fall') { fxMeteorFall(p, phase, args); return }
    if (id === 'thunder_storm') { fxThunderStorm(p, phase, args); return }
    if (id === 'pure_talisman') { fxPureTalisman(p, phase, args); return }
    if (id === 'spirit_totem') { fxSpiritTotem(p, phase, args); return }
    if (id === 'immortal_palace') { fxImmortalPalace(p, phase, args); return }
  }

  // ── 기존 emit 감싸기 — 상위 스킬 id 면 tierEmit, 아니면 원래 emit 그대로 ──
  var baseEmit = FX.emit
  FX.emit = function (p, skillId, phase, info) {
    var id = String(skillId || '')
    if (hasTier(id)) { tierEmit(p, id, phase, info); return }
    baseEmit.call(FX, p, skillId, phase, info)
  }
  try {
    FX.tier = {
      has: hasTier, emit: tierEmit, ULT_IDS: ULT_IDS, TIER_IDS: TIER_IDS,
      USED: usedParticles, CAP: capParticles
    }
  } catch (eAtt) { warnOnce('attach', eAtt) }

  console.info(TAG + ' 로드 완료 — 상위 스킬 15종 원신풍 연출(일반≤' + MAX_TIER_PARTICLES + ' · 궁극기≤' + MAX_ULT_PARTICLES + ' · Dust 폴백 · 24블록 · 비네트≤0.16 · FOV≤2.5°)')
})()
