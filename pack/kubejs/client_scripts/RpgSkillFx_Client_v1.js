// kubejs/client_scripts/RpgSkillFx_Client_v1.js
// 🎥 RRPG 전투 화면 연출 — 클라이언트 (v1.2 · 2026-12-22)
//
// 서버가 보내는 두 채널을 받는다.
//   ① 'rpg:skillfx' { act:'shake', power, ms, seed }
//        ViewportEvent$ComputeCameraAngles 에서 아주 짧게(0.10~0.40초) 카메라 각도를 흔든다.
//        power 0.35~1.25 → 최대 ±1.8°(yaw/pitch) · ±0.8°(roll) 제한 유지.
//   ② 'rpg:vfx' { act:'flash', color, color2, alpha, ms, zoom, kind, seed }
//        · 부드러운 가장자리 컬러 비네트 플래시 — 화면 바깥 테두리만 8단 그라데이션으로 물든다.
//          중앙 시야는 가리지 않으며 알파 상한은 0.16(치명타 kind='crit' 은 0.14) 이하.
//          0.10~0.26초 동안 (1-t)^1.6 로 부드럽게 잦아든다.
//        · 짧은 FOV 줌 킥 — ViewportEvent$ComputeFov 에서 최대 2.5° 안으로 살짝 당겼다가 복귀.
//          이벤트나 setter 가 없으면 조용히 무시한다.
//   · RRPG 차원(kubejs:rrpg)에서만 그린다. 생활 월드·F1·화면 열림 상태에서는 비네트/FOV 없음.
//   · 새 단축키·아이템·상태 변경 없음.
//
//   Rhino 규칙: var 만 · 화살표 함수/템플릿 금지 · 블록 안 var 금지 · global 새 키 대입 없음.
(function () {
  'use strict'

  var TAG = '[RPG스킬FXUI] '
  var CH = 'rpg:skillfx'
  var CH_VFX = 'rpg:vfx'
  var DIM = 'kubejs:rrpg'
  var MAX_POWER = 1.3
  var MIN_MS = 60
  var MAX_MS = 400
  var MAX_YAW_PITCH_DEG = 1.8
  var MAX_ROLL_DEG = 0.8
  var MAX_VIGNETTE_ALPHA = 0.16
  var CRIT_VIGNETTE_ALPHA = 0.14
  var MAX_FOV_KICK_DEG = 2.5
  var MIN_FLASH_MS = 100
  var MAX_FLASH_MS = 260
  var VIGNETTE_BANDS = 8
  var VIGNETTE_DEPTH = 0.22

  var mc = null
  try { mc = Java.loadClass('net.minecraft.client.Minecraft').getInstance() } catch (eMc) { mc = null }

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

  // ── 패킷 읽기 ──────────────────────────────────────────────────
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

  // ── 흔들림 상태 (기존 계약 유지) ────────────────────────────────
  var shake = null   // { start, ms, power, seed }

  function onPacket(event) {
    var d = null
    try { d = event ? event.data : null } catch (eD) { d = null }
    if (!d) return
    if (dStr(d, 'act', '') !== 'shake') return
    var power = dNum(d, 'power', 0.5)
    if (!(power > 0)) return
    if (power > MAX_POWER) power = MAX_POWER
    var ms = dNum(d, 'ms', 200)
    if (!(ms > 0)) ms = 200
    if (ms < MIN_MS) ms = MIN_MS
    if (ms > MAX_MS) ms = MAX_MS
    var seed = dNum(d, 'seed', 0)
    shake = { start: Date.now(), ms: ms, power: power, seed: seed }
  }

  function clamp(v, lo, hi) {
    if (v < lo) return lo
    if (v > hi) return hi
    return v
  }

  function applyShake(event) {
    if (!shake) return
    var now = Date.now()
    var elapsed = now - shake.start
    if (elapsed < 0) elapsed = 0
    if (elapsed >= shake.ms) { shake = null; return }
    var t = elapsed / shake.ms
    var falloff = (1 - t) * (1 - t)
    var ph = elapsed * 0.06
    var sd = shake.seed || 0
    var dyaw = Math.sin(ph + sd * 0.13) * shake.power * 1.0 * falloff
    var dpitch = Math.cos(ph * 1.37 + sd * 0.29) * shake.power * 0.8 * falloff
    var droll = Math.sin(ph * 1.9 + sd * 0.41) * shake.power * 0.35 * falloff
    dyaw = clamp(dyaw, -MAX_YAW_PITCH_DEG, MAX_YAW_PITCH_DEG)
    dpitch = clamp(dpitch, -MAX_YAW_PITCH_DEG, MAX_YAW_PITCH_DEG)
    droll = clamp(droll, -MAX_ROLL_DEG, MAX_ROLL_DEG)
    if (Math.abs(dyaw) < 0.0005 && Math.abs(dpitch) < 0.0005 && Math.abs(droll) < 0.0005) return
    var ok = false
    try {
      if (typeof event.getYaw === 'function' && typeof event.setYaw === 'function') {
        event.setYaw(Number(event.getYaw()) + dyaw); ok = true
      }
    } catch (e0) {}
    try {
      if (typeof event.getPitch === 'function' && typeof event.setPitch === 'function') {
        event.setPitch(Number(event.getPitch()) + dpitch); ok = true
      }
    } catch (e1) {}
    try {
      if (typeof event.getRoll === 'function' && typeof event.setRoll === 'function') {
        event.setRoll(Number(event.getRoll()) + droll); ok = true
      }
    } catch (e2) {}
    if (!ok) {
      try { event.yaw = Number(event.yaw || 0) + dyaw } catch (e3) {}
      try { event.pitch = Number(event.pitch || 0) + dpitch } catch (e4) {}
      try { event.roll = Number(event.roll || 0) + droll } catch (e5) {}
    }
  }

  // ── 화면 연출 상태 (비네트 플래시 · FOV 줌 킥) ───────────────────
  var flash = null    // { start, ms, alpha, color, color2, kind, seed }
  var fovkick = null  // { start, ms, deg }

  function onVfxPacket(event) {
    var d = null
    try { d = event ? event.data : null } catch (eD) { d = null }
    if (!d) return false
    if (dStr(d, 'act', '') !== 'flash') return false
    var now = Date.now()
    var kind = dStr(d, 'kind', 'ult')
    var color = Math.floor(dNum(d, 'color', 0xFFFFFF)) & 0xFFFFFF
    var color2 = Math.floor(dNum(d, 'color2', color)) & 0xFFFFFF
    var cap = (kind === 'crit') ? CRIT_VIGNETTE_ALPHA : MAX_VIGNETTE_ALPHA
    var alpha = dNum(d, 'alpha', 0.08)
    if (!(alpha > 0)) return false
    if (alpha > cap) alpha = cap
    var ms = dNum(d, 'ms', 170)
    if (!(ms >= MIN_FLASH_MS)) ms = MIN_FLASH_MS
    if (ms > MAX_FLASH_MS) ms = MAX_FLASH_MS
    var zoom = dNum(d, 'zoom', 0)
    if (!(zoom > 0)) zoom = 0
    if (zoom > MAX_FOV_KICK_DEG) zoom = MAX_FOV_KICK_DEG
    flash = {
      start: now, ms: ms, alpha: alpha, color: color, color2: color2,
      kind: kind, seed: dNum(d, 'seed', 0)
    }
    if (zoom > 0) fovkick = { start: now, ms: ms, deg: zoom }
    return true
  }

  // 현재 비네트 알파 — 시간이 지나면 (1-t)^1.6 으로 잦아든다
  function flashInfo(now) {
    if (!flash) return null
    var t0 = (now === undefined) ? Date.now() : now
    var elapsed = t0 - flash.start
    if (elapsed < 0) elapsed = 0
    if (elapsed >= flash.ms) { flash = null; return null }
    var t = elapsed / flash.ms
    var env = Math.pow(1 - t, 1.6)
    if (!(env > 0)) env = 0
    var cap = (flash.kind === 'crit') ? CRIT_VIGNETTE_ALPHA : MAX_VIGNETTE_ALPHA
    var a = flash.alpha * env
    if (a > cap) a = cap
    if (a < 0) a = 0
    return { alpha: a, color: flash.color, color2: flash.color2, kind: flash.kind, t: t }
  }

  // FOV 변화량(도) — 음수 = 살짝 당김(줌 인). 최대 ±2.5° 제한
  function fovDeltaAt(now) {
    if (!fovkick) return 0
    var t0 = (now === undefined) ? Date.now() : now
    var elapsed = t0 - fovkick.start
    if (elapsed < 0) elapsed = 0
    if (elapsed >= fovkick.ms) { fovkick = null; return 0 }
    var t = elapsed / fovkick.ms
    var env = (1 - t) * (1 - t)
    var d = -fovkick.deg * env
    if (d < -MAX_FOV_KICK_DEG) d = -MAX_FOV_KICK_DEG
    if (d > MAX_FOV_KICK_DEG) d = MAX_FOV_KICK_DEG
    return d
  }

  function applyFov(event) {
    if (!event) return false
    if (!isRrpgClient()) return false
    var delta = fovDeltaAt(Date.now())
    if (Math.abs(delta) < 0.0005) return false
    var base = NaN
    try { if (typeof event.getFOV === 'function') base = Number(event.getFOV()) } catch (e0) {}
    if (!isFinite(base)) { try { if (typeof event.getFov === 'function') base = Number(event.getFov()) } catch (e1) {} }
    if (!isFinite(base)) return false
    var next = base + delta
    try { if (typeof event.setFOV === 'function') { event.setFOV(next); return true } } catch (e2) {}
    try { if (typeof event.setFov === 'function') { event.setFov(next); return true } } catch (e3) {}
    return false
  }

  // ── 화면 크기 · RRPG 판정 · 그리기 ───────────────────────────────
  function clientDimId() {
    var __now = Date.now()
    var __c = (typeof global !== 'undefined' && global) ? global.__rrpgDimCache : null
    if (__c && (__now - __c.at) < 250) return __c.id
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
    var r = Math.round(r1 + (r2 - r1) * ff)
    var g = Math.round(g1 + (g2 - g1) * ff)
    var b = Math.round(b1 + (b2 - b1) * ff)
    return (r << 16) | (g << 8) | b
  }
  function argb(alpha01, rgb) {
    // 바닥(Math.floor)로 잘라 0.16 → 40/255(0.157) 처럼 상한을 절대 넘지 않게 한다
    var a = Math.floor(clampNum(alpha01, 0, MAX_VIGNETTE_ALPHA) * 255)
    return (((a << 24) | (rgb & 0xFFFFFF)) | 0)
  }
  function fillSafe(g, x1, y1, x2, y2, col) {
    try {
      g.fill(Math.round(x1), Math.round(y1), Math.round(x2), Math.round(y2), col | 0)
      return true
    } catch (e) { return false }
  }

  // 부드러운 가장자리 컬러 비네트 — 중앙은 비워 두고 테두리만 8단으로 물들인다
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

  function evGui(e) {
    try { if (e && typeof e.getGuiGraphics === 'function') return e.getGuiGraphics() } catch (x) {}
    try { if (e && e.guiGraphics) return e.guiGraphics } catch (x2) {}
    return null
  }
  function onHud(event) {
    var g = evGui(event)
    if (!g) return
    drawVignette(g, Date.now())
  }

  // ── 이벤트 등록 ────────────────────────────────────────────────
  try {
    NetworkEvents.dataReceived(CH, function (event) {
      try { onPacket(event) } catch (e) { warnOnce('packet', e) }
    })
  } catch (eNet) {
    console.error(TAG + ' rpg:skillfx 수신기 등록 실패: ' + eNet)
  }
  try {
    NetworkEvents.dataReceived(CH_VFX, function (event) {
      try { onVfxPacket(event) } catch (e) { warnOnce('vfxPacket', e) }
    })
  } catch (eNet2) {
    console.error(TAG + ' rpg:vfx 수신기 등록 실패: ' + eNet2)
  }

  var EVT_CAM = 'net.neoforged.neoforge.client.event.ViewportEvent$ComputeCameraAngles'
  var camHandler = function (event) {
    try { applyShake(event) } catch (e) { warnOnce('camera', e) }
  }
  try {
    NativeEvents.onEvent('LOWEST', EVT_CAM, camHandler)
  } catch (e1) {
    try {
      NativeEvents.onEvent(EVT_CAM, camHandler)
    } catch (e2) {
      console.error(TAG + ' ComputeCameraAngles 등록 실패: ' + e2)
    }
  }

  var EVT_FOV = 'net.neoforged.neoforge.client.event.ViewportEvent$ComputeFov'
  var EVT_HUD = 'net.neoforged.neoforge.client.event.RenderGuiEvent$Post'
  var fovHandler = function (event) {
    try { applyFov(event) } catch (e) { warnOnce('fov', e) }
  }
  var hudHandler = function (event) {
    try { onHud(event) } catch (e) { warnOnce('hud', e) }
  }
  try {
    NativeEvents.onEvent('LOWEST', EVT_FOV, fovHandler)
  } catch (e3) {
    try { NativeEvents.onEvent(EVT_FOV, fovHandler) } catch (e4) { /* FOV 미지원 환경 — 조용히 무시 */ }
  }
  try {
    NativeEvents.onEvent('LOWEST', EVT_HUD, hudHandler)
  } catch (e5) {
    try { NativeEvents.onEvent(EVT_HUD, hudHandler) } catch (e6) { /* HUD 이벤트 미지원 — 조용히 무시 */ }
  }

  // QA가 읽을 참조 (기존 global 객체의 속성만 채운다 — 새 global 키 아님)
  try {
    if (typeof global !== 'undefined' && global && global.RpgSkill) {
      global.RpgSkill.fxCli = {
        state: function () { return shake },
        clear: function () { shake = null; flash = null; fovkick = null },
        applyShake: applyShake,
        flashState: function () { return flash },
        fovState: function () { return fovkick },
        flashInfo: flashInfo,
        fovDeltaAt: fovDeltaAt,
        applyFov: applyFov,
        drawVignette: function (g, now) { return drawVignette(g, now) },
        onVfxPacket: function (d) { return onVfxPacket({ data: d }) },
        MAX_VIGNETTE_ALPHA: MAX_VIGNETTE_ALPHA,
        CRIT_VIGNETTE_ALPHA: CRIT_VIGNETTE_ALPHA,
        MAX_FOV_KICK_DEG: MAX_FOV_KICK_DEG
      }
    }
  } catch (eBridge) {}

  console.info(TAG + '클라 v1.2 준비 완료 (카메라 흔들림 ≤ ±1.8° · 가장자리 비네트 α≤0.16 · FOV 킥 ≤ 2.5°)')
})()
