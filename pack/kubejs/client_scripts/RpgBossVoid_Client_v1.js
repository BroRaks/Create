// kubejs/client_scripts/RpgBossVoid_Client_v1.js
// 🌸 RRPG Lv.20 초반 보스 「공허의 꽃 (Void Blossom)」 클라이언트 (2026-12-28)
//
// 서버(RpgBossVoid_Server_v1.js)가 'rpg:boss_void' 패킷으로 알려 주면:
//   · tele/impact (vb_circle · vb_rect · vb_line · vb_beam · vb_impact · vb_rect_impact) → raks_mobs RaksFx 3D 렌더
//        - vb_circle : S2-C 코어 플라즈마 버스트 사각 바닥 장판 (황금 크리스탈 프레임 + 가운데→바깥 위험도 게이지 노랑→주황→빨강)
//        - vb_rect   : 같은 패턴 통짜 사각 장판 (r=반폭 X · w=반폭 Z — VB-2 3×5 · VB-3 3×3 · 1×1 타일 15/36장 → 통짜 1/4장 · 2026-12-31)
//        - vb_rect_impact : 통짜 사각 착탄 충격파 (같은 경계 · 2026-12-31)
//        - vb_line   : 꽃잎 칼날 직선 사각 밴드 (telegraph_line v3)
//        - vb_beam   : 하늘→바닥 굵은 수직 빛기둥 (보라 광휘 + 황금 + 백열 코어)
//        - vb_impact : 착탄 사각 충격파 (impact_square_wave v3 + ring 0.97 + 코어 plate)
//   · phase/victory/wipe/timeout/leave → 배너 + 가장자리 비네트(α≤0.20) + 화면 흔들림(≤±1.6°)
//   · pad            → 입구 제단 포탈 높이(서버 지표 y) 동기화
//   · 포탈 스킨 — 공허의 꽃 입구/퇴장 포탈 P2「아케인 볼텍스」 · 마을↔1섬 관문 포탈 T2「사이언 하이퍼드라이브」
//   · BOMD 원본 초록 보스바(공허의 꽃)는 숨기고, 우리 보스바(rrpg_void:blossom)만 보이게 한다.
//   · 2026-12-29 커스텀 연속 포격(하단 HUD · 추적 타일 lock) 삭제.
//
//   Rhino 규칙: var 만 · 화살표 함수/템플릿 금지 · 블록 안 var 금지 · 8자리 색은 |0.
(function () {
  'use strict'

  var TAG = '[공허의꽃UI] '
  var CH = 'rpg:boss_void'
  var DIM = 'kubejs:rrpg_boss'
  var PAD_DIM = 'kubejs:rrpg'
  var S = (typeof global !== 'undefined' && global) ? global.RpgBossVoid : null
  var MAX_VIGNETTE_ALPHA = 0.20
  var VIGNETTE_BANDS = 8
  var VIGNETTE_DEPTH = 0.24
  var MAX_SHAKE_DEG = 1.6
  var MAX_BANNER_MS = 5000
  // HUD 편집(2026-12-30) — 없으면 100% 기존 동작
  var HudEditApi = (typeof global !== 'undefined' && global && global.HudEdit) ? global.HudEdit : null

  var mc = null
  try { mc = Java.loadClass('net.minecraft.client.Minecraft').getInstance() } catch (eMc) { mc = null }
  var RaksFx = null
  try { RaksFx = Java.loadClass('com.raks.mobs.client.fx.RaksFx') } catch (eFxCls) { RaksFx = null }

  var WARNED = {}
  function warnOnce(key, err) {
    if (WARNED[key]) return
    WARNED[key] = true
    try { console.error(TAG + key + ' 오류: ' + err) } catch (e) {}
  }
  function clampNum(v, lo, hi) {
    var n = Number(v)
    if (!isFinite(n)) return lo
    if (n < lo) return lo
    if (n > hi) return hi
    return n
  }
  function dStr(d, key, defVal) {
    if (!d) return defVal === undefined ? '' : defVal
    try {
      if (typeof d.getString === 'function') {
        var v = String(d.getString(key) || '')
        if (v) return v
      }
    } catch (e1) {}
    var raw = ''
    try { var t = d[key]; if (t !== undefined && t !== null) raw = String(t) } catch (e2) { raw = '' }
    if (raw.length >= 2 && raw.charAt(0) === '"' && raw.charAt(raw.length - 1) === '"') raw = raw.substring(1, raw.length - 1)
    if (!raw && defVal !== undefined) return defVal
    return raw
  }
  function dNum(d, key, defVal) {
    if (!d) return defVal
    try {
      if (typeof d.getDouble === 'function') {
        if (typeof d.contains !== 'function' || d.contains(key)) {
          var n = Number(d.getDouble(key))
          if (isFinite(n)) return n
        }
      }
    } catch (e1) {}
    if (typeof d.getInt === 'function') {
      try {
        if (typeof d.contains !== 'function' || d.contains(key)) {
          var n2 = Number(d.getInt(key))
          if (isFinite(n2)) return n2
        }
      } catch (e2) {}
    }
    try {
      var v = Number(d[key])
      if (isFinite(v)) return v
    } catch (e3) {}
    return defVal
  }

  // ── 상태 ────────────────────────────────────────────────────────
  var banner = null
  var flash = null
  var shake = null
  var padFx = null        // { x, y, z }
  var fxLog = []
  var FX_LOG_MAX = 240
  var portalDim = ''
  var lastBossBarCancel = 0
  var wipeHud = null      // 2페 즉사기 「공허의 개화」 — { startAt, durMs, blastMs, blastAt, phase:'cast'|'blast', half, safeX/Y/Z, safeHalf, dx, dz }

  function pushFxLog(o) {
    fxLog.push(o)
    if (fxLog.length > FX_LOG_MAX) fxLog.shift()
  }
  function applyVbFx(d, kind) {
    var shape = dStr(d, 'shape', 'vb_circle')
    var x = dNum(d, 'x', 0), y = dNum(d, 'y', 64), z = dNum(d, 'z', 0)
    var r = dNum(d, 'r', 1), inner = dNum(d, 'inner', 0)
    var w = dNum(d, 'w', r)
    var dur = dNum(d, 'durMs', 1500), delay = dNum(d, 'delayMs', 0)
    var dirRad = dNum(d, 'dirRad', 0)
    var known = (kind === 'impact')
      ? (shape === 'vb_impact' || shape === 'vb_wipe_blast' || shape === 'vb_rect_impact')
      : (shape === 'vb_circle' || shape === 'vb_line' || shape === 'vb_beam' || shape === 'vb_wipe' || shape === 'vb_safe' || shape === 'vb_rect')
    if (!known) return false
    pushFxLog({ kind: kind, shape: shape, x: x, y: y, z: z, r: r, w: w, inner: inner, durMs: dur, delayMs: delay, dirRad: dirRad })
    if (!RaksFx) return false
    try {
      if (kind === 'impact') {
        if (shape === 'vb_impact' && typeof RaksFx.vbImpact === 'function') { RaksFx.vbImpact(x, y, z, r, dur, delay); return true }
        // 2026-12-31 통짜 사각 착탄 충격파 — VB-2 3×5 · VB-3 3×3 (1×1 타일 15/36장 → 통짜 1/4장)
        if (shape === 'vb_rect_impact' && typeof RaksFx.vbRectImpact === 'function') { RaksFx.vbRectImpact(x, y, z, r, w, dur, delay); return true }
        // 「공허의 개화」 폭발 — 아레나 중심(x,z) 기준 성소 오프셋(dx,dz) · 반폭(safeHalf) 바깥만 사각 쿼드로 그린다
        if (shape === 'vb_wipe_blast' && typeof RaksFx.vbWipeBlast === 'function') {
          RaksFx.vbWipeBlast(x, y, z, r, dNum(d, 'dx', 0), dNum(d, 'dz', 0), dNum(d, 'safeHalf', 3), dur, delay)
          return true
        }
        return false
      }
      if (shape === 'vb_circle') {
        if (typeof RaksFx.vbCircle === 'function') { RaksFx.vbCircle(x, y, z, r, dur, delay); return true }
        return false
      }
      // 2026-12-31 통짜 사각 장판 — VB-2 3×5 (반폭 X r · Z w) · VB-3 3×3 (r=w=1.5)
      if (shape === 'vb_rect') {
        if (typeof RaksFx.vbRect === 'function') { RaksFx.vbRect(x, y, z, r, w, dur, delay); return true }
        return false
      }
      if (shape === 'vb_line') {
        if (typeof RaksFx.vbLine === 'function') { RaksFx.vbLine(x, y, z, r, inner, dirRad, dur, delay); return true }
        return false
      }
      if (shape === 'vb_beam') {
        if (typeof RaksFx.vbBeam === 'function') { RaksFx.vbBeam(x, y, z, r, inner, dur, delay); return true }
        return false
      }
      // 「공허의 개화」 사각 격자 예고 (6초 · r=32 판정 원 안 사각 확장)
      if (shape === 'vb_wipe') {
        if (typeof RaksFx.vbWipe === 'function') { RaksFx.vbWipe(x, y, z, r, dur, delay); return true }
        return false
      }
      // 에메랄드 성소 6×6 사각 (바닥 룬 + 4모서리 오벨리스크 + 사각 보호벽)
      if (shape === 'vb_safe') {
        if (typeof RaksFx.vbSafe === 'function') { RaksFx.vbSafe(x, y, z, r, dur, delay); return true }
        return false
      }
    } catch (eFx) { warnOnce('vb_fx', eFx); return false }
    return false
  }

  function showBanner(title, sub, color, holdMs, big, low) {
    var t = String(title || '')
    if (!t) return false
    var h = Number(holdMs) || 2000
    if (h > MAX_BANNER_MS) h = MAX_BANNER_MS
    banner = {
      startAt: Date.now(), holdMs: h,
      title: t, sub: String(sub || ''),
      color: (Math.floor(Number(color) || 0xC77DFF) & 0xFFFFFF) | 0,
      big: !!big, low: !!low
    }
    return true
  }
  function startFlash(color, color2, alpha, ms) {
    var a = clampNum(alpha, 0, MAX_VIGNETTE_ALPHA)
    var m = clampNum(ms, 120, 900)
    flash = {
      start: Date.now(), ms: m, alpha: a,
      color: (Math.floor(Number(color) || 0xC77DFF) & 0xFFFFFF),
      color2: (Math.floor(Number(color2) || 0xFF4D6D) & 0xFFFFFF)
    }
    return true
  }
  function startShake(power, ms, seed) {
    shake = { start: Date.now(), ms: clampNum(ms, 100, 600), power: clampNum(power, 0, 1.2), seed: Number(seed) || 0 }
    return true
  }

  // ── 패킷 처리 ──────────────────────────────────────────────────
  function onPacketData(d) {
    if (!d) return false
    var act = dStr(d, 'act', '')
    if (!act) return false
    if (act === 'tele') return applyVbFx(d, 'tele')
    if (act === 'impact') return applyVbFx(d, 'impact')
    if (act === 'phase') {
      var ph = dNum(d, 'phase', 1)
      var col = dNum(d, 'color', ph === 2 ? 0xFF4D6D : 0xC77DFF)
      showBanner(dStr(d, 'title', '공허의 꽃'), dStr(d, 'sub', ''), col, ph === 2 ? 3200 : 2400, true, true)
      if (ph === 2) startFlash(0xFF4D6D, 0xFFB36B, 0.20, 760)
      else startFlash(0x7B3FD1, 0xC77DFF, 0.13, 560)
      startShake(ph === 2 ? 0.85 : 0.40, ph === 2 ? 460 : 260, Date.now() % 997)
      return true
    }
    if (act === 'shake') {
      startShake(dNum(d, 'power', 0.5), dNum(d, 'ms', 220), Date.now() % 997)
      return true
    }
    if (act === 'pad') {
      padFx = { x: dNum(d, 'x', 500), y: dNum(d, 'y', 65), z: dNum(d, 'z', 51) }
      return true
    }
    if (act === 'victory') {
      showBanner(dStr(d, 'title', '공허의 꽃 처치'), dStr(d, 'sub', ''), dNum(d, 'color', 0xFFE08A), 4200, true)
      startFlash(0xFFE08A, 0xFFF6D0, 0.16, 760)
      return true
    }
    if (act === 'wipe' || act === 'timeout' || act === 'leave') {
      showBanner(dStr(d, 'title', ''), dStr(d, 'sub', ''), dNum(d, 'color', 0xFF4D6D), 2800, true)
      if (act === 'wipe') startFlash(0xFF4D6D, 0x5A1030, 0.18, 700)
      return true
    }
    // ── 2페 즉사기 「공허의 개화」 — 6초 시전 바 · 무적 배지 · 사각 격자/성소/폭발 연출 ──
    if (act === 'wipe_start') {
      var wHalf = dNum(d, 'half', 33)
      var wx = dNum(d, 'x', 0), wy = dNum(d, 'y', 65), wz = dNum(d, 'z', -800)
      var sx = dNum(d, 'safeX', wx), sy = dNum(d, 'safeY', wy), sz = dNum(d, 'safeZ', wz)
      var sh = dNum(d, 'safeHalf', 3)
      var wDur = dNum(d, 'durMs', 6000), wBlast = dNum(d, 'blastMs', 900)
      wipeHud = {
        startAt: Date.now(), durMs: wDur, blastMs: wBlast, blastAt: 0, phase: 'cast',
        x: wx, y: wy, z: wz, half: wHalf, safeX: sx, safeY: sy, safeZ: sz, safeHalf: sh,
        dx: dNum(d, 'dx', 0), dz: dNum(d, 'dz', 0)
      }
      applyVbFx({ shape: 'vb_wipe', x: wx, y: wy, z: wz, r: wHalf, durMs: wDur, delayMs: 0 }, 'tele')
      applyVbFx({ shape: 'vb_safe', x: sx, y: sy, z: sz, r: sh, durMs: wDur + wBlast, delayMs: 0 }, 'tele')
      return true
    }
    if (act === 'wipe_blast') {
      var bDur = dNum(d, 'durMs', 900)
      var bx = dNum(d, 'x', 0), by = dNum(d, 'y', 65), bz = dNum(d, 'z', -800)
      var bHalf = dNum(d, 'half', 33)
      if (!wipeHud) {
        wipeHud = {
          startAt: Date.now() - 6000, durMs: 6000, blastMs: bDur, blastAt: Date.now(), phase: 'cast',
          x: bx, y: by, z: bz, half: bHalf, safeX: dNum(d, 'safeX', bx), safeY: by, safeZ: dNum(d, 'safeZ', bz),
          safeHalf: dNum(d, 'safeHalf', 3), dx: dNum(d, 'dx', 0), dz: dNum(d, 'dz', 0)
        }
      }
      wipeHud.phase = 'blast'
      wipeHud.blastAt = Date.now()
      wipeHud.blastMs = bDur
      applyVbFx({
        shape: 'vb_wipe_blast', x: bx, y: by, z: bz, r: bHalf, dx: dNum(d, 'dx', 0), dz: dNum(d, 'dz', 0),
        safeHalf: dNum(d, 'safeHalf', 3), durMs: bDur, delayMs: 0
      }, 'impact')
      startFlash(0xFF4FD8, 0xFF2E5A, 0.20, 760)
      startShake(1.2, 600, Date.now() % 997)
      return true
    }
    if (act === 'wipe_end') {
      wipeHud = null
      try { if (RaksFx && typeof RaksFx.clearVbWipe === 'function') RaksFx.clearVbWipe() } catch (eVbEnd) {}
      return true
    }
    return false
  }
  function onPacket(event) {
    var d = null
    try { d = event ? event.data : null } catch (eD) { d = null }
    if (!d) return false
    return onPacketData(d)
  }

  // ── 화면 상태 계산 ─────────────────────────────────────────────
  function bannerInfo(now) {
    if (!banner) return null
    var t0 = (now === undefined) ? Date.now() : now
    var elapsed = t0 - banner.startAt
    if (elapsed < 0) elapsed = 0
    if (elapsed >= banner.holdMs) { banner = null; return null }
    var left = banner.holdMs - elapsed
    var a = 1
    if (left < 320) a = left / 320
    if (elapsed < 150) a = Math.min(a, elapsed / 150)
    if (a < 0) a = 0
    if (a > 1) a = 1
    return { title: banner.title, sub: banner.sub, color: banner.color, big: banner.big, low: banner.low, alpha: a, t: elapsed / banner.holdMs }
  }
  function flashInfo(now) {
    if (!flash) return null
    var t0 = (now === undefined) ? Date.now() : now
    var elapsed = t0 - flash.start
    if (elapsed < 0) elapsed = 0
    if (elapsed >= flash.ms) { flash = null; return null }
    var t = elapsed / flash.ms
    var env = Math.pow(1 - t, 1.6)
    var a = flash.alpha * env
    if (a > MAX_VIGNETTE_ALPHA) a = MAX_VIGNETTE_ALPHA
    if (a < 0) a = 0
    return { alpha: a, color: flash.color, color2: flash.color2, t: t }
  }
  function shakeAngles(now) {
    if (!shake) return null
    var t0 = (now === undefined) ? Date.now() : now
    var elapsed = t0 - shake.start
    if (elapsed < 0) elapsed = 0
    if (elapsed >= shake.ms) { shake = null; return null }
    var t = elapsed / shake.ms
    var falloff = (1 - t) * (1 - t)
    var ph = elapsed * 0.06
    var sd = shake.seed || 0
    var dyaw = clampNum(Math.sin(ph + sd * 0.13) * shake.power * 1.0 * falloff, -MAX_SHAKE_DEG, MAX_SHAKE_DEG)
    var dpitch = clampNum(Math.cos(ph * 1.37 + sd * 0.29) * shake.power * 0.8 * falloff, -MAX_SHAKE_DEG, MAX_SHAKE_DEG)
    return { yaw: dyaw, pitch: dpitch }
  }
  function applyShake(event) {
    if (!event) return
    var ang = shakeAngles(Date.now())
    if (!ang) return
    if (Math.abs(ang.yaw) < 0.0005 && Math.abs(ang.pitch) < 0.0005) return
    try {
      if (typeof event.getYaw === 'function' && typeof event.setYaw === 'function') event.setYaw(Number(event.getYaw()) + ang.yaw)
      else { event.yaw = Number(event.yaw || 0) + ang.yaw }
    } catch (e0) {}
    try {
      if (typeof event.getPitch === 'function' && typeof event.setPitch === 'function') event.setPitch(Number(event.getPitch()) + ang.pitch)
      else { event.pitch = Number(event.pitch || 0) + ang.pitch }
    } catch (e1) {}
  }
  // ── 그리기 ─────────────────────────────────────────────────────
  var __dimCache = null // 파일별 차원 캐시 (global 대입은 클라 스크립트에서 크래시) — 250ms TTL
  function clientDimId() {
    var __now = Date.now()
    var __c = __dimCache
    if (__c && (__now - __c.at) < 250) return __c.id
    var out = ''
    if (mc) {
      var lv = null
      try { lv = mc.level } catch (e0) { lv = null }
      if (lv) {
        try { var d = lv.dimension(); if (d) out = String(d.location()) } catch (e1) {}
        if (!out) {
          try {
            var d2 = lv.dimension
            if (d2) {
              if (typeof d2 === 'function') out = String(d2().location())
              else out = String(d2)
            }
          } catch (e2) {}
        }
      }
    }
    __dimCache = { id: out, at: __now }
    return out
  }
  function isRrpgClient() {
    var d = clientDimId()
    return !!d && d.indexOf(DIM) >= 0
  }
  function evGui(e) {
    try { if (e && typeof e.getGuiGraphics === 'function') return e.getGuiGraphics() } catch (x) {}
    try { if (e && e.guiGraphics) return e.guiGraphics } catch (x2) {}
    return null
  }
  function screenSize(g) {
    var sw = 0, sh = 0
    try {
      if (g && typeof g.guiWidth === 'function') { sw = Number(g.guiWidth()); sh = Number(g.guiHeight()) }
    } catch (e0) {}
    if (!(sw > 0) || !(sh > 0)) {
      try {
        var win = mc && mc.getWindow ? mc.getWindow() : null
        if (win) { sw = Number(win.getGuiScaledWidth()); sh = Number(win.getGuiScaledHeight()) }
      } catch (e1) {}
    }
    if (!(sw > 0)) sw = 480
    if (!(sh > 0)) sh = 270
    return { w: sw, h: sh }
  }
  function mixColor(c1, c2, f) {
    var ff = clampNum(f, 0, 1)
    var r1 = (c1 >> 16) & 0xFF, g1 = (c1 >> 8) & 0xFF, b1 = c1 & 0xFF
    var r2 = (c2 >> 16) & 0xFF, g2 = (c2 >> 8) & 0xFF, b2 = c2 & 0xFF
    return (Math.round(r1 + (r2 - r1) * ff) << 16) | (Math.round(g1 + (g2 - g1) * ff) << 8) | Math.round(b1 + (b2 - b1) * ff)
  }
  function argb(alpha01, rgb) {
    var a = Math.floor(clampNum(alpha01, 0, MAX_VIGNETTE_ALPHA) * 255)
    return (((a << 24) | (rgb & 0xFFFFFF)) | 0)
  }
  function fillSafe(g, x1, y1, x2, y2, col) {
    try { g.fill(Math.round(x1), Math.round(y1), Math.round(x2), Math.round(y2), col | 0); return true } catch (e) { return false }
  }
  var DRAW_STR_SIG = 'drawString(net.minecraft.client.gui.Font,java.lang.String,int,int,int,boolean)'
  function drawTxt(g, font, s, x, y, col) {
    var str = String(s === undefined || s === null ? '' : s)
    if (!str) return
    var x0 = Math.round(x), y0 = Math.round(y), c = col | 0
    try {
      if (typeof g[DRAW_STR_SIG] === 'function') { g[DRAW_STR_SIG](font, str, x0, y0, c, false); return }
    } catch (e1) {}
    try { g.drawString(font, str, x0, y0, c, false) } catch (e2) {}
  }
  function tw(font, s) {
    var str = String(s === undefined || s === null ? '' : s)
    if (!str) return 0
    try {
      var w = Number(font.width(str))
      if (isFinite(w) && w > 0) return w
    } catch (e2) {}
    return str.length * 6
  }
  function scaleAlpha(c, a) {
    if (a >= 1) return c | 0
    if (a <= 0) return 0
    var al = Math.floor(((c >>> 24) & 0xFF) * a + 0.5)
    if (al < 0) al = 0
    if (al > 255) al = 255
    return (((al << 24) | (c & 0x00FFFFFF)) | 0)
  }
  function drawScaledText(g, font, s, x, y, sc, col) {
    var str = String(s === undefined || s === null ? '' : s)
    if (!str) return
    var pose = null
    var pushed = false
    try {
      pose = g.pose()
      pose.pushPose()
      pushed = true
      pose.translate(x, y, 0)
      pose.scale(sc, sc, 1)
      drawTxt(g, font, str, 0, 0, col)
    } catch (ePose) {
      if (pushed) { try { pose.popPose() } catch (eP2) {}; pushed = false }
      drawTxt(g, font, str, Math.round(x), Math.round(y), col)
    } finally {
      if (pushed) { try { pose.popPose() } catch (eP3) {} }
    }
  }

  function drawVignette(g, now) {
    if (!g) return 0
    if (!isRrpgClient()) return 0
    if (mc) {
      try { if (!mc.player) return 0 } catch (eP) { return 0 }
      try { if (mc.options && mc.options.hideGui) return 0 } catch (eH) {}
      try { if (mc.screen != null) return 0 } catch (eS) {}
    }
    var info = flashInfo(now)
    if (!info || !(info.alpha > 0)) return 0
    var size = screenSize(g)
    var sw = size.w, sh = size.h
    if (!(sw > 0) || !(sh > 0)) return 0
    var minD = sw < sh ? sw : sh
    var depth = Math.floor(minD * VIGNETTE_DEPTH)
    if (depth < VIGNETTE_BANDS) depth = VIGNETTE_BANDS
    var step = Math.floor(depth / VIGNETTE_BANDS)
    if (step < 1) step = 1
    var drawn = 0
    var i, inset, thick, x0, y0, x1, y1, f, rgb, a, col, rem
    for (i = 0; i < VIGNETTE_BANDS; i++) {
      inset = i * step
      thick = step
      x0 = inset; y0 = inset; x1 = sw - inset; y1 = sh - inset
      if (x1 - x0 <= 2 * thick || y1 - y0 <= 2 * thick) break
      f = VIGNETTE_BANDS > 1 ? i / (VIGNETTE_BANDS - 1) : 0
      rgb = mixColor(info.color, info.color2, f)
      rem = 1 - i / VIGNETTE_BANDS
      a = info.alpha * rem * rem
      if (a > MAX_VIGNETTE_ALPHA) a = MAX_VIGNETTE_ALPHA
      if (a <= 0.001) continue
      col = argb(a, rgb)
      if (fillSafe(g, x0, y0, x1, y0 + thick, col)) drawn++
      if (fillSafe(g, x0, y1 - thick, x1, y1, col)) drawn++
      if (fillSafe(g, x0, y0 + thick, x0 + thick, y1 - thick, col)) drawn++
      if (fillSafe(g, x1 - thick, y0 + thick, x1, y1 - thick, col)) drawn++
    }
    return drawn
  }

  function hudLift(sw) {
    // RpgHud(하단 정중앙 2단 · 설계 560×132 · 배율 s) 맨 윗줄 위로 띄우는 높이 (균사체 클라와 같은 식)
    var hs = (sw / 480) * 0.44
    return 1 + Math.round(132 * hs) - Math.round(16.5 * hs)
  }

  // ── HUD 편집(2026-12-30) — 보스 배너 · 「공허의 개화」 카운트다운 경고 ──
  function heEditing() {
    return !!(HudEditApi && typeof HudEditApi.isEditing === 'function' && HudEditApi.isEditing())
  }
  // 반환 — -1: 숨김 · 1: pose 켜짐 · 0: pose 없음(기본 자리)
  function hePoseBegin(g, id, sw, sh, box) {
    if (!(HudEditApi && typeof HudEditApi.getOffset === 'function')) return 0
    var off = null
    try { off = HudEditApi.getOffset(id, sw, sh) } catch (eO) { off = null }
    if (off && off.hidden) return -1
    if (off && off.active && typeof HudEditApi.beginPose === 'function') {
      return HudEditApi.beginPose(g, id, box.x, box.y, box.w, box.h) ? 1 : 0
    }
    return 0
  }
  function hePoseEnd(g, flag) {
    if (flag === 1 && HudEditApi && typeof HudEditApi.endPose === 'function') { try { HudEditApi.endPose(g) } catch (eP) {} }
  }
  // HUD 편집 중 실사용 배너·경고가 없을 때 보이는 데모 미리보기
  function demoBannerInfo() {
    return { title: '공허의 꽃 · 2페이즈', sub: '공허의 개화가 다가옵니다', color: 0xFF4D6D, big: true, low: false, alpha: 1, t: 0.5 }
  }
  function demoWipeState() {
    return { phase: 'cast', elapsed: 3300, durMs: 6000, frac: 0.55, alpha: 1, blastT: 0 }
  }

  function drawBanner(g, now) {
    if (!g) return 0
    var ed = heEditing()
    if (mc) {
      try { if (!mc.player) return 0 } catch (eP) { return 0 }
      try { if (mc.options && mc.options.hideGui) return 0 } catch (eH) {}
      try { if (mc.screen != null && !ed) return 0 } catch (eS) {}
    }
    var info = bannerInfo(now)
    if (!info || !(info.alpha > 0)) {
      if (!ed) return 0
      info = demoBannerInfo()
    }
    var size = screenSize(g)
    var sw = size.w, sh = size.h
    var font = null
    try { font = mc.font } catch (eF) { font = null }
    if (!font) return 0
    var titleScale = info.big ? 1.5 : 1.0
    var subScale = info.big ? 0.9 : 0.78
    var titleW = tw(font, info.title) * titleScale
    var subW = info.sub ? tw(font, info.sub) * subScale : 0
    var contentW = Math.max(titleW, subW)
    var padX = 16
    var bw = Math.min(sw - 12, Math.ceil(contentW + padX * 2))
    var bh = info.big ? 50 : 36
    var bx = Math.floor((sw - bw) / 2)
    var by
    if (info.low) {
      var lift = hudLift(sw)
      by = Math.floor(sh - lift - bh - 8)
      if (by < Math.floor(sh * 0.40)) by = Math.floor(sh * 0.40)
      if (by > sh - bh - 2) by = sh - bh - 2
      if (by < 2) by = 2
    } else {
      by = Math.floor(sh * (info.big ? 0.24 : 0.16))
    }
    // HUD 편집(2026-12-30) — 숨김·오프셋·배율. 기본값이면 pose 없음(0px 동일)
    var hePoseB = hePoseBegin(g, 'boss_void_banner', sw, sh, { x: bx, y: by, w: bw, h: bh })
    if (hePoseB < 0) return 0
    try {
      var bg = scaleAlpha((0xB4100A1C | 0), info.alpha)
      fillSafe(g, bx, by, bx + bw, by + bh, bg)
      var accent = scaleAlpha(((0xFF000000 | (info.color & 0xFFFFFF)) | 0), info.alpha)
      fillSafe(g, bx, by, bx + 3, by + bh, accent)
      fillSafe(g, bx, by, bx + bw, by + 1, accent)
      fillSafe(g, bx, by + bh - 1, bx + bw, by + bh, accent)
      var titleCol = scaleAlpha(((0xFF000000 | (info.color & 0xFFFFFF)) | 0), info.alpha)
      var subCol = scaleAlpha((0xFFF2E6D8 | 0), info.alpha)
      var titleY = by + (info.big ? 8 : 6)
      var w0 = tw(font, info.title)
      drawScaledText(g, font, info.title, sw / 2 - (w0 * titleScale) / 2, titleY, titleScale, titleCol)
      if (info.sub) {
        var subY = by + (info.big ? 33 : 21)
        var w1 = tw(font, info.sub) * subScale
        drawScaledText(g, font, info.sub, sw / 2 - w1 / 2, subY, subScale, subCol)
      }
      return 1
    } finally {
      hePoseEnd(g, hePoseB)
    }
  }

  // ── 「공허의 개화」 HUD — 상단 중앙 6초 카운트다운 바 + [무적] 시전 중 배지 + 안전 성소 안내 ──
  function wipeStateAt(now) {
    if (!wipeHud) return null
    var t0 = (now === undefined) ? Date.now() : now
    var elapsed = t0 - wipeHud.startAt
    if (elapsed < 0) elapsed = 0
    if (wipeHud.phase !== 'blast') {
      var frac = wipeHud.durMs > 0 ? (elapsed / wipeHud.durMs) : 1
      if (frac > 1) frac = 1
      return { phase: 'cast', elapsed: elapsed > wipeHud.durMs ? wipeHud.durMs : elapsed, durMs: wipeHud.durMs, frac: frac, alpha: 1, blastT: 0 }
    }
    var be = t0 - wipeHud.blastAt
    if (be < 0) be = 0
    var total = wipeHud.blastMs + 500
    if (be >= total) { wipeHud = null; return null }
    var ba = 1
    if (be > wipeHud.blastMs) ba = 1 - (be - wipeHud.blastMs) / 500
    if (ba < 0) ba = 0
    return { phase: 'blast', elapsed: wipeHud.durMs, durMs: wipeHud.durMs, frac: 1, alpha: ba, blastT: be / Math.max(1, wipeHud.blastMs) }
  }
  function drawWipeHud(g, now) {
    if (!g) return 0
    var ed = heEditing()
    if (mc) {
      try { if (!mc.player) return 0 } catch (eP) { return 0 }
      try { if (mc.options && mc.options.hideGui) return 0 } catch (eH) {}
      try { if (mc.screen != null && !ed) return 0 } catch (eS) {}
    }
    var st = wipeStateAt(now)
    if (!st || !(st.alpha > 0.01)) {
      if (!ed) return 0
      st = demoWipeState()
    }
    var size = screenSize(g)
    var sw = size.w
    var font = null
    try { font = mc.font } catch (eF) { font = null }
    if (!font) return 0
    var a = st.alpha
    var pw = Math.min(sw - 12, 300)
    var ph = 38
    var x0 = Math.floor((sw - pw) / 2)
    var y0 = 8
    // HUD 편집(2026-12-30) — 숨김·오프셋·배율. 기본값이면 pose 없음(0px 동일)
    var hePoseW = hePoseBegin(g, 'boss_void_wipe', sw, size.h, { x: x0, y: y0, w: pw, h: 78 })
    if (hePoseW < 0) return 0
    try {
      drawWipeHudBody(g, font, sw, x0, y0, pw, ph, st, a)
      return 1
    } finally {
      hePoseEnd(g, hePoseW)
    }
  }
  function drawWipeHudBody(g, font, sw, x0, y0, pw, ph, st, a) {
    // 패널 + 테두리
    fillSafe(g, x0, y0, x0 + pw, y0 + ph, scaleAlpha(0xF2100A1C | 0, a))
    var accent = (st.phase === 'blast') ? (0xFFFFF0E0 | 0) : (0xFFFFE9A0 | 0)
    fillSafe(g, x0, y0, x0 + pw, y0 + 2, scaleAlpha(accent, a))
    fillSafe(g, x0, y0 + ph - 2, x0 + pw, y0 + ph, scaleAlpha(accent, a))
    fillSafe(g, x0, y0, x0 + 2, y0 + ph, scaleAlpha(accent, a))
    fillSafe(g, x0 + pw - 2, y0, x0 + pw, y0 + ph, scaleAlpha(accent, a))
    // 제목 + 남은 시간
    drawTxt(g, font, '◆ 공허의 개화', x0 + 8, y0 + 6, scaleAlpha(0xFFFFFAEB | 0, a))
    var sec = st.elapsed / 1000
    var tTxt = ''
    var tCol = 0xFFFFE9A0 | 0
    if (st.phase === 'blast') { tTxt = '6.0초 · 발동!'; tCol = 0xFFFFFFFF | 0 }
    else if (sec >= 5.0) { tTxt = sec.toFixed(1) + ' / 6.0초 · 임박'; tCol = 0xFFFFC8BE | 0 }
    else { tTxt = sec.toFixed(1) + ' / 6.0초'; tCol = 0xFFFFE9A0 | 0 }
    drawTxt(g, font, tTxt, x0 + pw - 8 - tw(font, tTxt), y0 + 6, scaleAlpha(tCol, a))
    // 게이지 바 (0.45→주황 · 0.8→진홍 · 발동=백색) + 90% 눈금
    var bx0 = x0 + 8, bx1 = x0 + pw - 8
    var by0 = y0 + 22, by1 = y0 + 31
    fillSafe(g, bx0, by0, bx1, by1, scaleAlpha(0xFF281E38 | 0, a))
    var frac = clampNum(st.frac, 0, 1)
    if (frac > 0.005) {
      var fc = 0xFFFFE9A0 | 0
      if (st.phase === 'blast') fc = 0xFFFFFFFF | 0
      else if (frac >= 0.8) fc = 0xFFFF4650 | 0
      else if (frac >= 0.45) fc = 0xFFFF965A | 0
      fillSafe(g, bx0, by0, bx0 + Math.max(2, Math.round((bx1 - bx0) * frac)), by1, scaleAlpha(fc, a))
    }
    var mkx = Math.round(bx0 + (bx1 - bx0) * 0.9)
    fillSafe(g, mkx, by0 - 2, mkx + 1, by1 + 2, scaleAlpha(0xCCFFFFFF | 0, a))
    // [무적] 시전 중 배지 (시전 구간)
    var by = y0 + ph + 4
    if (st.phase !== 'blast') {
      var btxt = '[무적] 공허의 개화 시전 중 — 보스 피해·상태이상·넉백 무시'
      var btW = tw(font, btxt)
      var bw = Math.min(sw - 8, btW + 12)
      var bxx = Math.floor((sw - bw) / 2)
      fillSafe(g, bxx, by, bxx + bw, by + 16, scaleAlpha(0xE62C1242 | 0, a))
      fillSafe(g, bxx, by, bxx + bw, by + 1, scaleAlpha(0xFFD48CFF | 0, a))
      fillSafe(g, bxx, by + 15, bxx + bw, by + 16, scaleAlpha(0xFFD48CFF | 0, a))
      drawTxt(g, font, btxt, Math.max(2, Math.floor((sw - btW) / 2)), by + 4, scaleAlpha(0xFFECD2FF | 0, a))
      by += 20
    }
    // 안전 성소 안내
    var hint = '안전 구역 = 에메랄드 성소 6×6블록 안쪽!'
    if (st.phase === 'blast') hint = '성소(6×6) 안쪽만 무피해 · 바깥 전멸!'
    else if (st.frac >= 0.8) hint = '임박! 0.7초 뒤 「공허의 개화」 발동 — 성소 안으로!'
    var hnW = tw(font, hint)
    var hw = Math.min(sw - 8, hnW + 12)
    var hxx = Math.floor((sw - hw) / 2)
    fillSafe(g, hxx, by, hxx + hw, by + 16, scaleAlpha(0xE6082820 | 0, a))
    fillSafe(g, hxx, by, hxx + hw, by + 1, scaleAlpha(0xFF46F0AA | 0, a))
    fillSafe(g, hxx, by + 15, hxx + hw, by + 16, scaleAlpha(0xFF46F0AA | 0, a))
    drawTxt(g, font, hint, Math.max(2, Math.floor((sw - hnW) / 2)), by + 4, scaleAlpha(0xFFC8FFE6 | 0, a))
  }

  function onHud(event) {
    // 2026-12-31 프레임 최적화 — 그릴 상태(비네트·배너·개화 경고)가 없고 HUD 편집 중도 아니면
    //   자바 객체를 건드리지 않고 바로 빠진다(세 draw 함수 모두 상태가 없으면 아무것도 안 그린다).
    if (!flash && !banner && !wipeHud && !heEditing()) return
    var g = evGui(event)
    if (!g) return
    var now = Date.now()
    drawVignette(g, now)
    drawBanner(g, now)
    drawWipeHud(g, now)
  }

  // ── 포탈 동기화 (입구 제단 P2 · 퇴장 포탈 P2 · 마을↔1섬 관문 포탈 T2) ──
  //   2026-12-29 — RaksFx.setPortal 8번째 인자 style: 'p2' 보스 포탈(아케인 볼텍스) · 't2' 관문 포탈(사이언 하이퍼드라이브)
  function syncRrpgGatePortals(d) {
    var W = (typeof global !== 'undefined' && global) ? global.RRPGWorld : null
    if (!W || !W.STARTER) return
    try {
      var si = W.STARTER.safeIsland || {}
      var v = W.STARTER.village || { x: -1000, z: 540 }
      var dp = si.portal || { dx: 28, dz: 0 }
      var vx = Number(v.x) + Number(dp.dx) + 0.5
      var vz = Number(v.z) + Number(dp.dz) + 0.5
      var vy = Number(W.TOP_Y) + 1
      // 마을 동쪽 출발 포탈 (아치 반폭 2 · 안쪽 3×4칸) — 미리보기 시안 r1.9 · h3.6
      RaksFx.setPortal('rrpg_village_portal', d, vx, vy, vz, 1.9, 3.6, 't2')
      var g = si.gate || { x: -497, z: 269 }
      var gx = Number(g.x), gz = Number(g.z)
      var gy = 67
      try { gy = Number(W.starterHeightAt(gx, gz)) + 1 } catch (eGy) {}
      // 서버 rrpgAdventureGateSpan 과 같은 식 — 기둥이 도로 밖에 서는 가장 짧은 반폭(6~11)
      var span = 6
      try {
        for (var s = 6; s <= 11; s++) {
          if (W.starterRoadDistance(gx, gz - s) >= 1.0 && W.starterRoadDistance(gx, gz + s) >= 1.0 &&
              W.starterHeightAt(gx, gz - s) >= 64 && W.starterHeightAt(gx, gz + s) >= 64) { span = s; break }
        }
      } catch (eSp) { span = 6 }
      var gr = span <= 2 ? 1.9 : Math.round(((Number(span) - 0.9) / 0.88) * 100) / 100
      RaksFx.setPortal('rrpg_island_gate', d, gx + 0.5, gy, gz + 0.5, gr, 3.6, 't2')
    } catch (eGate) { warnOnce('gate_portal', eGate) }
  }
  function syncWorld() {
    var d = clientDimId()
    if (!RaksFx) return false
    try { RaksFx.setDim(d) } catch (eD) {}
    portalDim = d
    if (d !== DIM && wipeHud) wipeHud = null
    try {
      if (d === PAD_DIM && S) {
        var ps = (typeof S.padSpot === 'function') ? S.padSpot() : S.PAD
        var pp = padFx || { x: Number(ps.x), y: 65, z: Number(ps.z) }
        RaksFx.setPortal('vb_pad', d, Number(pp.x) + 0.5, Number(pp.y) + 1.0, Number(pp.z) + 0.5, 2.4, 4.2, 'p2')
        syncRrpgGatePortals(d)
      } else {
        RaksFx.clearPortal('vb_pad')
        RaksFx.clearPortal('rrpg_village_portal')
        RaksFx.clearPortal('rrpg_island_gate')
      }
      if (d === DIM && S && S.ARENA) {
        var a = S.ARENA
        RaksFx.setPortal('vb_exit', d, Number(a.x) + Number(a.exit.dx) + 0.5, Number(a.y) + 1, Number(a.z) + Number(a.exit.dz) + 0.5, 2.2, 3.8, 'p2')
      } else {
        RaksFx.clearPortal('vb_exit')
      }
    } catch (eS) { warnOnce('portal', eS) }
    return true
  }

  // ── BOMD 원본 초록 보스바 숨김 (우리 보스바 rrpg_void:blossom 만 표시) ──
  function hideBomdBossBar(event) {
    try {
      if (!event) return
      var be = null
      try { be = event.getBossEvent() } catch (e0) { be = null }
      if (!be) return
      var nm = ''
      try { nm = String(be.getName().getString()) } catch (e1) { try { nm = String(be.getName()) } catch (e2) { nm = '' } }
      if (!nm) return
      var hit = (nm === '공허의 꽃' || nm.indexOf('Void Blossom') >= 0)
      if (!hit) return
      // 우리 보스바는 '공허의 꽃  Lv.20' — 정확히 같은 이름만 숨긴다
      event.setCanceled(true)
    } catch (eC) { warnOnce('bossbar', eC) }
  }

  // ── 이벤트 등록 ────────────────────────────────────────────────
  try {
    NetworkEvents.dataReceived(CH, function (event) {
      try { onPacket(event) } catch (e) { warnOnce('packet', e) }
    })
  } catch (eNet) { console.error(TAG + ' rpg:boss_void 수신기 등록 실패: ' + eNet) }

  var EVT_CAM = 'net.neoforged.neoforge.client.event.ViewportEvent$ComputeCameraAngles'
  var EVT_HUD = 'net.neoforged.neoforge.client.event.RenderGuiEvent$Post'
  var EVT_BOSSBAR = 'net.neoforged.neoforge.client.event.CustomizeGuiOverlayEvent$BossEventProgress'
  var camHandler = function (event) {
    try { applyShake(event) } catch (e) { warnOnce('camera', e) }
  }
  var hudHandler = function (event) {
    try { onHud(event) } catch (e) { warnOnce('hud', e) }
  }
  try {
    if (typeof NativeEvents !== 'undefined' && NativeEvents && typeof NativeEvents.onEvent === 'function') {
      try { NativeEvents.onEvent('LOWEST', EVT_CAM, camHandler) } catch (e1) { NativeEvents.onEvent(EVT_CAM, camHandler) }
      try { NativeEvents.onEvent('LOWEST', EVT_HUD, hudHandler) } catch (e2) { NativeEvents.onEvent(EVT_HUD, hudHandler) }
      try { NativeEvents.onEvent(EVT_BOSSBAR, hideBomdBossBar) } catch (e3) { warnOnce('bossbar_reg', e3) }
    }
  } catch (eReg) { console.error(TAG + ' HUD/카메라 이벤트 등록 실패: ' + eReg) }

  try {
    if (typeof ClientEvents !== 'undefined' && ClientEvents && typeof ClientEvents.tick === 'function') {
      ClientEvents.tick(function (event) {
        try { syncWorld() } catch (eW) { warnOnce('tick', eW) }
      })
    }
  } catch (eRegTick) {}

  // QA 참조 — 기존 global 객체의 속성만 채운다
  try {
    if (typeof global !== 'undefined' && global && global.RpgBossVoid) {
      global.RpgBossVoid.cli = {
        onPacketData: onPacketData,
        bannerInfo: bannerInfo,
        flashInfo: flashInfo,
        drawVignette: function (g, now) { return drawVignette(g, now) },
        drawBanner: function (g, now) { return drawBanner(g, now) },
        applyVbFx: applyVbFx,
        fxLog: function () { return fxLog.slice() },
        syncWorld: syncWorld,
        shakeAngles: shakeAngles,
        applyShake: applyShake,
        hideBomdBossBar: hideBomdBossBar,
        padFx: function () { return padFx },
        wipeInfo: function (now) { return wipeStateAt(now) },
        wipeHud: function () { return wipeHud },
        drawWipeHud: function (g, now) { return drawWipeHud(g, now) },
        clear: function () { banner = null; flash = null; shake = null; fxLog = []; wipeHud = null },
        MAX_VIGNETTE_ALPHA: MAX_VIGNETTE_ALPHA,
        MAX_SHAKE_DEG: MAX_SHAKE_DEG
      }
    }
  } catch (eBridge) {}

  // HUD 편집 등록(2026-12-30) — 보스 배너(제목+부제) · 「공허의 개화」 카운트다운 경고
  try {
    if (HudEditApi && typeof HudEditApi.register === 'function') {
      HudEditApi.register('boss_void_banner', {
        label: '공허의 꽃 배너',
        bounds: function (sw, sh) {
          var big = true, low = false, tTitle = '공허의 꽃 · 2페이즈', tSub = '공허의 개화가 다가옵니다'
          try {
            if (banner) {
              big = !!banner.big
              low = !!banner.low
              tTitle = banner.title
              tSub = banner.sub
            }
          } catch (eB) {}
          var titleScale = big ? 1.5 : 1.0
          var subScale = big ? 0.9 : 0.78
          var titleW = 120, subW = 0
          try {
            if (mc && mc.font) {
              titleW = tw(mc.font, tTitle) * titleScale
              subW = tSub ? tw(mc.font, tSub) * subScale : 0
            }
          } catch (eT) {}
          var w = Math.min(sw - 12, Math.ceil(Math.max(titleW, subW) + 32))
          var bh = big ? 50 : 36
          var bx = Math.floor((sw - w) / 2)
          var by
          if (low) {
            var lift = hudLift(sw)
            by = Math.floor(sh - lift - bh - 8)
            if (by < Math.floor(sh * 0.40)) by = Math.floor(sh * 0.40)
            if (by > sh - bh - 2) by = sh - bh - 2
            if (by < 2) by = 2
          } else {
            by = Math.floor(sh * (big ? 0.24 : 0.16))
          }
          return { x: bx, y: by, w: w, h: bh }
        }
      })
      HudEditApi.register('boss_void_wipe', {
        label: '공허의 개화 경고',
        bounds: function (sw, sh) {
          var pw = Math.min(sw - 12, 300)
          return { x: Math.floor((sw - pw) / 2), y: 8, w: pw, h: 78 }
        }
      })
    }
  } catch (eHeReg) {}

  console.info(TAG + '클라 v1 준비 완료 (공허의 꽃 — S2-C 코어 플라즈마 사각 장판 · 굵은 수직 빔 · P2/T2 포탈)')
})()
