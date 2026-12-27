// kubejs/client_scripts/RpgBossVoid_Client_v1.js
// 🌸 RRPG Lv.20 초반 보스 「공허의 꽃 (Void Blossom)」 클라이언트 (2026-12-28)
//
// 서버(RpgBossVoid_Server_v1.js)가 'rpg:boss_void' 패킷으로 알려 주면:
//   · tele/impact (vb_square · vb_circle · vb_line · vb_beam · vb_impact) → raks_mobs RaksFx 3D 렌더
//        - vb_square/vb_circle : 이중 황금 테두리 + 가운데→바깥으로 차오르는 위험도 게이지(노랑→주황→빨강)
//        - vb_line             : 직선 밴드 (꽃잎 칼날)
//        - vb_beam             : 하늘→바닥 굵은 수직 빛기둥 (보라 광휘 + 황금 + 백열 코어)
//   · lock(key)      → 추적 타일 고정(맥박)
//   · barrage        → 하단 왼쪽 「연속 포격」 진행 HUD (2페이즈 연속 포격 발사 n/14 조준 n/5 광역 n/9)
//   · phase/victory/wipe/timeout/leave → 배너 + 가장자리 비네트(α≤0.20) + 화면 흔들림(≤±1.6°)
//   · pad            → 입구 제단 포탈 높이(서버 지표 y) 동기화
//   · BOMD 원본 초록 보스바(공허의 꽃)는 숨기고, 우리 보스바(rrpg_void:blossom)만 보이게 한다.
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
  var barrage = null      // { phase, title, fired, total, aimed, aimedTotal, area, areaTotal, at, active, endedAt }
  var padFx = null        // { x, y, z }
  var fxLog = []
  var FX_LOG_MAX = 240
  var portalDim = ''
  var lastBossBarCancel = 0

  function pushFxLog(o) {
    fxLog.push(o)
    if (fxLog.length > FX_LOG_MAX) fxLog.shift()
  }
  function applyVbFx(d, kind) {
    var shape = dStr(d, 'shape', 'vb_circle')
    var x = dNum(d, 'x', 0), y = dNum(d, 'y', 64), z = dNum(d, 'z', 0)
    var r = dNum(d, 'r', 1), inner = dNum(d, 'inner', 0)
    var dur = dNum(d, 'durMs', 1500), delay = dNum(d, 'delayMs', 0)
    var dirRad = dNum(d, 'dirRad', 0)
    var key = dStr(d, 'key', '')
    var mode = Math.floor(dNum(d, 'mode', 0))
    pushFxLog({ kind: kind, shape: shape, x: x, y: y, z: z, r: r, inner: inner, durMs: dur, delayMs: delay, dirRad: dirRad, key: key, mode: mode })
    if (!RaksFx) return false
    try {
      if (kind === 'impact') {
        if (shape === 'vb_impact' && typeof RaksFx.vbImpact === 'function') { RaksFx.vbImpact(x, y, z, r, dur, delay, mode); return true }
        return false
      }
      if (shape === 'vb_square') {
        if (key && typeof RaksFx.vbSquareKeyed === 'function') { RaksFx.vbSquareKeyed(key, x, y, z, r, dur, delay, mode); return true }
        if (typeof RaksFx.vbSquare === 'function') { RaksFx.vbSquare(x, y, z, r, dur, delay, mode); return true }
        return false
      }
      if (shape === 'vb_circle') {
        if (typeof RaksFx.vbCircle === 'function') { RaksFx.vbCircle(x, y, z, r, dur, delay, mode); return true }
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
    if (act === 'lock') {
      var k = dStr(d, 'key', '')
      if (k && RaksFx && typeof RaksFx.lockVb === 'function') {
        try { RaksFx.lockVb(k) } catch (e0) { warnOnce('lock', e0) }
      }
      return true
    }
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
    if (act === 'barrage') {
      var active = dNum(d, 'active', 0) > 0.5
      barrage = {
        phase: dNum(d, 'phase', 1),
        title: dStr(d, 'title', ''),
        fired: dNum(d, 'fired', 0), total: dNum(d, 'total', 0),
        aimed: dNum(d, 'aimed', 0), aimedTotal: dNum(d, 'aimedTotal', 0),
        area: dNum(d, 'area', 0), areaTotal: dNum(d, 'areaTotal', 0),
        at: Date.now(), active: active, endedAt: active ? 0 : Date.now()
      }
      return true
    }
    if (act === 'pad') {
      padFx = { x: dNum(d, 'x', 500), y: dNum(d, 'y', 65), z: dNum(d, 'z', 51) }
      return true
    }
    if (act === 'victory') {
      showBanner(dStr(d, 'title', '공허의 꽃 처치'), dStr(d, 'sub', ''), dNum(d, 'color', 0xFFE08A), 4200, true)
      startFlash(0xFFE08A, 0xFFF6D0, 0.16, 760)
      if (barrage) { barrage.active = false; barrage.endedAt = Date.now() }
      return true
    }
    if (act === 'wipe' || act === 'timeout' || act === 'leave') {
      showBanner(dStr(d, 'title', ''), dStr(d, 'sub', ''), dNum(d, 'color', 0xFF4D6D), 2800, true)
      if (act === 'wipe') startFlash(0xFF4D6D, 0x5A1030, 0.18, 700)
      if (barrage) { barrage.active = false; barrage.endedAt = Date.now() }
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
  function barrageInfo(now) {
    if (!barrage) return null
    var t0 = (now === undefined) ? Date.now() : now
    if (!barrage.active) {
      if (barrage.endedAt && t0 - barrage.endedAt > 1400) { barrage = null; return null }
    } else if (barrage.at && t0 - barrage.at > 60000) {
      // 60초 넘게 갱신이 없으면 스테일 상태로 보고 숨긴다
      barrage = null
      return null
    }
    return {
      phase: barrage.phase,
      title: barrage.title || '공허 연속 포격',
      fired: barrage.fired, total: barrage.total,
      aimed: barrage.aimed, aimedTotal: barrage.aimedTotal,
      area: barrage.area, areaTotal: barrage.areaTotal,
      active: barrage.active
    }
  }

  // ── 그리기 ─────────────────────────────────────────────────────
  function clientDimId() {
    if (!mc) return ''
    var lv = null
    try { lv = mc.level } catch (e0) { lv = null }
    if (!lv) return ''
    try { var d = lv.dimension(); if (d) return String(d.location()) } catch (e1) {}
    try {
      var d2 = lv.dimension
      if (d2) {
        if (typeof d2 === 'function') return String(d2().location())
        return String(d2)
      }
    } catch (e2) {}
    return ''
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

  function drawBanner(g, now) {
    if (!g) return 0
    if (mc) {
      try { if (!mc.player) return 0 } catch (eP) { return 0 }
      try { if (mc.options && mc.options.hideGui) return 0 } catch (eH) {}
      try { if (mc.screen != null) return 0 } catch (eS) {}
    }
    var info = bannerInfo(now)
    if (!info || !(info.alpha > 0)) return 0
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
  }

  // ── 하단 왼쪽 「연속 포격」 진행 HUD (레퍼런스: 2페이즈 연속 포격 발사 4/14 조준 0/7 광역 0/14) ──
  function drawBarrage(g, now) {
    if (!g) return 0
    if (!isRrpgClient()) return 0
    if (mc) {
      try { if (!mc.player) return 0 } catch (eP) { return 0 }
      try { if (mc.options && mc.options.hideGui) return 0 } catch (eH) {}
      try { if (mc.screen != null) return 0 } catch (eS) {}
    }
    var bi = barrageInfo(now)
    if (!bi) return 0
    var size = screenSize(g)
    var sw = size.w, sh = size.h
    var font = null
    try { font = mc.font } catch (eF) { font = null }
    if (!font) return 0
    var sc = 0.86
    var phaseTxt = bi.phase === 2 ? '2페이즈' : '1페이즈'
    var title = String(bi.title || '공허 연속 포격')
    if (title.indexOf('2페이즈') === 0) title = title.substring(title.indexOf('·') >= 0 ? title.indexOf('·') + 1 : 4).replace(/^\s+/, '')
    var main = phaseTxt + '  ' + title + '  발사 ' + bi.fired + '/' + bi.total + '  조준 ' + bi.aimed + '/' + bi.aimedTotal + '  광역 ' + bi.area + '/' + bi.areaTotal
    var wMain = tw(font, main) * sc
    var padX = 8
    var pw = Math.ceil(wMain + padX * 2 + 4)
    var ph = 15
    var px = 5
    var py = Math.floor(sh - hudLift(sw) - ph - 6)
    if (py < 4) py = 4
    var alpha = 1
    if (!bi.active && barrage && barrage.endedAt) {
      var el = now - barrage.endedAt
      alpha = clampNum(1 - el / 1200, 0, 1)
    }
    var bg = scaleAlpha((0xC80A0714 | 0), alpha)
    fillSafe(g, px, py, px + pw, py + ph, bg)
    var edge = scaleAlpha((0xFF000000 | 0xFFE9A0) | 0, alpha)
    fillSafe(g, px, py, px + pw, py + 1, edge)
    fillSafe(g, px, py + ph - 1, px + pw, py + ph, edge)
    fillSafe(g, px, py, px + 2, py + ph, edge)
    var txtCol = scaleAlpha((0xFFF8E4 | 0), alpha)
    drawScaledText(g, font, main, px + padX, py + 3.5, sc, txtCol)
    // 진행 바 (발사/전체)
    if (bi.total > 0) {
      var frac = clampNum(bi.fired / bi.total, 0, 1)
      var barCol = scaleAlpha((0xFF000000 | 0xFFD45A) | 0, alpha * 0.9)
      fillSafe(g, px + 2, py + ph, px + 2 + Math.max(1, Math.round((pw - 2) * frac)), py + ph + 1, barCol)
    }
    return 1
  }

  function onHud(event) {
    var g = evGui(event)
    if (!g) return
    var now = Date.now()
    drawVignette(g, now)
    drawBanner(g, now)
    drawBarrage(g, now)
  }

  // ── 포탈 동기화 (입구 제단 · 퇴장 포탈) ──────────────────────────
  function syncWorld() {
    var d = clientDimId()
    if (!RaksFx) return false
    try { RaksFx.setDim(d) } catch (eD) {}
    if (d === portalDim) {
      // 같은 차원 — 포탈 위치만 갱신
    }
    portalDim = d
    try {
      if (d === PAD_DIM && S) {
        var ps = (typeof S.padSpot === 'function') ? S.padSpot() : S.PAD
        var pp = padFx || { x: Number(ps.x), y: 65, z: Number(ps.z) }
        RaksFx.setPortal('vb_pad', d, Number(pp.x) + 0.5, Number(pp.y) + 1.0, Number(pp.z) + 0.5, 2.4, 4.2)
      } else {
        RaksFx.clearPortal('vb_pad')
      }
      if (d === DIM && S && S.ARENA) {
        var a = S.ARENA
        RaksFx.setPortal('vb_exit', d, Number(a.x) + Number(a.exit.dx) + 0.5, Number(a.y) + 1, Number(a.z) + Number(a.exit.dz) + 0.5, 2.2, 3.8)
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
        barrageInfo: barrageInfo,
        drawVignette: function (g, now) { return drawVignette(g, now) },
        drawBanner: function (g, now) { return drawBanner(g, now) },
        drawBarrage: function (g, now) { return drawBarrage(g, now) },
        applyVbFx: applyVbFx,
        fxLog: function () { return fxLog.slice() },
        syncWorld: syncWorld,
        shakeAngles: shakeAngles,
        applyShake: applyShake,
        hideBomdBossBar: hideBomdBossBar,
        padFx: function () { return padFx },
        clear: function () { banner = null; flash = null; shake = null; barrage = null; fxLog = [] },
        MAX_VIGNETTE_ALPHA: MAX_VIGNETTE_ALPHA,
        MAX_SHAKE_DEG: MAX_SHAKE_DEG
      }
    }
  } catch (eBridge) {}

  console.info(TAG + '클라 v1 준비 완료 (공허의 꽃 — 황금 2중 테두리 + 노랑→주황→빨강 게이지 · 굵은 수직 빔 · 연속 포격 HUD)')
})()
