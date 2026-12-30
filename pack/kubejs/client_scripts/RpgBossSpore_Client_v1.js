// kubejs/client_scripts/RpgBossSpore_Client_v1.js
// 🍄 RRPG 4구역 늪지 보스 「균사체 포자 군주」 — 클라이언트 연출 (v1 · 1.5.36)
//
// 서버(RpgBossSpore_Server_v1.js)가 'rpg:boss_spore' 패킷으로 알려 주면:
//   · phase   — 페이즈 전환 배너(제목+부제) + 보라/진홍 비네트 플래시
//   · warn    — 패턴 예고 배너(1.6초) + 짧은 비네트 틴트
//   · burst   — 광역 포자 폭발 순간 비네트 플래시(α ≤ 0.20)
//   · shake   — 짧은 화면 흔들림(카메라 각도 ±1.6° 이내)
//   · victory / wipe / timeout / leave / enter — 결과·입퇴장 배너
//
//   · HUD 는 RenderGuiEvent$Post 에서 직접 그린다(배너 + 가장자리 컬러 비네트 8단).
//   · 2026-12-24: 입장·페이즈 배너는 하단 밴드(HUD 바로 위)로 이동 + 입장 1.5초·페이즈1 2.4→2.6초 —
//     보스 머리 위 'Lv.20 균사체 포자 군주' 이름표와 겹치지 않게 정리.
//   · 중앙 시야는 가리지 않으며 비네트 알파 상한은 0.20 이다. F1·화면 열림 상태에서는 그리지 않는다.
//   · 보스 체력바는 바닐라 bossbar 명령(rrpg_spore:lord)이 그린다.
//
//   Rhino 규칙: var 만 · 화살표 함수/템플릿 금지 · 블록 안 var 금지 · 8자리 색은 |0 · global 새 키 대입 없음.
(function () {
  'use strict'

  var TAG = '[균사체보스UI] '
  var CH = 'rpg:boss_spore'
  var DIM = 'kubejs:rrpg'
  var DIM_BOSS = 'kubejs:rrpg_boss'
  var S = (typeof global !== 'undefined' && global) ? global.RpgBossSpore : null
  var MAX_VIGNETTE_ALPHA = 0.20
  var VIGNETTE_BANDS = 8
  var VIGNETTE_DEPTH = 0.24
  var MAX_SHAKE_DEG = 1.6
  var MAX_BANNER_MS = 5000
  // HUD 편집(2026-12-30) — 없으면 100% 기존 동작
  var HudEditApi = (typeof global !== 'undefined' && global && global.HudEdit) ? global.HudEdit : null

  var mc = null
  try { mc = Java.loadClass('net.minecraft.client.Minecraft').getInstance() } catch (eMc) { mc = null }
  // 독자 3D 포탈/장판 렌더러 (raks_mobs 모드 · 클라 전용) — 없으면 파티클 폴백만 돌아간다
  var RaksFx = null
  try { RaksFx = Java.loadClass((S && S.FX && S.FX.MOD_CLASS) ? S.FX.MOD_CLASS : 'com.raks.mobs.client.fx.RaksFx') } catch (eFxCls) { RaksFx = null }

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
  var banner = null    // { startAt, holdMs, title, sub, color, big }
  var flash = null     // { start, ms, alpha, color, color2 }
  var shake = null     // { start, ms, power, seed }
  var clock = null     // { leftSec, limitSec, at, diff } — 보스전 남은 시간(mm:ss)
  var fxLog = []       // 최근 요청한 3D 장판/충격파 (QA·진단용)
  var FX_LOG_MAX = 200
  var portalDim = ''

  function fmtTime(sec) {
    var s = Math.max(0, Math.floor(Number(sec) || 0))
    var m = Math.floor(s / 60)
    var r = s % 60
    return (m < 10 ? '0' : '') + m + ':' + (r < 10 ? '0' : '') + r
  }
  function clockInfo(now) {
    if (!clock) return null
    var t0 = (now === undefined) ? Date.now() : now
    var el = Math.max(0, t0 - clock.at)
    var left = Math.max(0, clock.leftSec - Math.floor(el / 1000))
    var limit = Math.max(1, clock.limitSec || 480)
    return { left: left, limit: limit, text: fmtTime(left), urgent: left <= 60, frac: left / limit, diff: clock.diff }
  }
  function pushFxLog(o) {
    fxLog.push(o)
    if (fxLog.length > FX_LOG_MAX) fxLog.shift()
  }
  // 'tele' / 'impact' 패킷 → raks_mobs 모드 RaksFx (고대비 3D 장판·충격파 · 연속 포격 궤적)
  //   2026-12-24 — 연속 포자 포격: shape 'volley_aim'/'volley_area' + key(조준 타일 추적 갱신) +
  //   skyH(하늘 높이) · tilt(사선 가로 오프셋) · dirRad(하늘 방향) · locked(착탄 0.7초 전 고정 링)
  function applyFx(d, kind) {
    var shape = dStr(d, 'shape', 'circle')
    var x = dNum(d, 'x', 0), y = dNum(d, 'y', 64), z = dNum(d, 'z', 0)
    var r = dNum(d, 'r', 1), inner = dNum(d, 'inner', 0), w = dNum(d, 'w', 1)
    var dur = dNum(d, 'durMs', 1500), delay = dNum(d, 'delayMs', 0)
    var color = Math.floor(dNum(d, 'color', 0x9E5CFF)) & 0xFFFFFF
    var color2 = Math.floor(dNum(d, 'color2', 0xFFC24A)) & 0xFFFFFF
    var mode = Math.floor(dNum(d, 'mode', 0))
    var halfDeg = dNum(d, 'halfDeg', 60), dirRad = dNum(d, 'dirRad', 0)
    var key = dStr(d, 'key', '')
    var skyH = dNum(d, 'skyH', 16), tilt = dNum(d, 'tilt', 3), locked = dNum(d, 'locked', 0)
    pushFxLog({ kind: kind, shape: shape, x: x, y: y, z: z, r: r, inner: inner, w: w, durMs: dur, delayMs: delay, color: color, color2: color2, mode: mode, halfDeg: halfDeg, dirRad: dirRad, key: key, skyH: skyH, tilt: tilt, locked: locked })
    if (!RaksFx) return false
    try {
      // 2026-12-25 사각형 격자 예고 타일 · 수직 빛기둥 (두 보스 공통 — 원형 장판 대체)
      if (shape === 'square') {
        if (kind === 'impact') {
          if (typeof RaksFx.impactSquare === 'function') { RaksFx.impactSquare(x, y, z, r, dur, delay, color, color2); return true }
          RaksFx.impactCircle(x, y, z, r * 1.2, dur, delay, color)
          return true
        }
        if (typeof RaksFx.teleSquare === 'function') {
          RaksFx.teleSquare(x, y, z, r, dur, delay, color, color2, mode)
          return true
        }
        RaksFx.teleCircle(x, y, z, r, dur, delay, color)
        return true
      }
      if (shape === 'beam' && kind !== 'impact') {
        if (typeof RaksFx.beamStrike === 'function') {
          RaksFx.beamStrike(x, y, z, r, inner, dur, delay, color, color2)
          return true
        }
        return false
      }
      // 2026-12-25 보스 2종 내려찍기 3D 이펙트 — 궤적 곡선 리본 / 착탄 사각 충격파·블록 파편
      //   slam_trail: r=반폭 · inner=낙하 높이 · dirRad=보스 yaw · mode=스타일(0 포자 군주·1 드래곤)
      //   slam_impact: r=반폭 · mode=스타일 — 발광 사각 테두리 확산 + 계단 바위 + 솟구치는 3D 블록 파편(시각 전용)
      if (shape === 'slam_trail') {
        if (typeof RaksFx.slamTrail === 'function') {
          RaksFx.slamTrail(x, y, z, r, inner, dirRad, dur, delay, color, color2, mode)
          return true
        }
        return false
      }
      if (shape === 'slam_impact') {
        if (typeof RaksFx.slamImpact === 'function') {
          RaksFx.slamImpact(x, y, z, r, dur, delay, color, color2, mode)
          return true
        }
        return false
      }
      if (kind === 'impact') {
        if (shape === 'cone') RaksFx.impactCone(x, y, z, r, halfDeg, dirRad, dur, delay, color)
        else if (shape === 'ring') RaksFx.impactRing(x, y, z, inner, r, dur, delay, color)
        else RaksFx.impactCircle(x, y, z, r, dur, delay, color)
        return true
      }
      if (shape === 'volley_aim') {
        if (typeof RaksFx.teleVolleyAimKeyed === 'function') {
          RaksFx.teleVolleyAimKeyed(key, x, y, z, r, skyH, tilt, dirRad, dur, delay, color)
          if (locked > 0.5 && key && typeof RaksFx.lockVolley === 'function') RaksFx.lockVolley(key)
          return true
        }
        // 구버전 모드 폴백 — 일반 원형 장판
        RaksFx.teleCircle(x, y, z, r, dur, delay, color)
        return true
      }
      if (shape === 'volley_area') {
        if (typeof RaksFx.teleVolleyArea === 'function') {
          RaksFx.teleVolleyArea(x, y, z, r, skyH, tilt, dirRad, dur, delay, color)
          return true
        }
        RaksFx.teleCircle(x, y, z, r, dur, delay, color)
        return true
      }
      if (shape === 'cone') RaksFx.teleCone(x, y, z, r, halfDeg, dirRad, dur, delay, color)
      else if (shape === 'ring') RaksFx.teleRing(x, y, z, inner, r, dur, delay, color)
      else if (shape === 'line') RaksFx.teleLine(x, y, z, r, w, dirRad, dur, delay, color)
      else if (shape === 'safe') RaksFx.teleSafe(x, y, z, r, dur, delay, color)
      else RaksFx.teleCircle(x, y, z, r, dur, delay, color)
      return true
    } catch (eFx) { warnOnce('raksfx', eFx); return false }
  }

  function showBanner(title, sub, color, holdMs, big, low) {
    var t = String(title || '')
    if (!t) return false
    var h = Number(holdMs) || 2000
    if (h > MAX_BANNER_MS) h = MAX_BANNER_MS
    banner = {
      startAt: Date.now(), holdMs: h,
      title: t, sub: String(sub || ''),
      color: (Math.floor(Number(color) || 0xB07CFF) & 0xFFFFFF) | 0,
      big: !!big,
      low: !!low    // true — 보스 머리 위 Lv. 이름표와 겹치지 않는 하단 밴드(HUD 바로 위)에 그린다
    }
    return true
  }
  function startFlash(color, color2, alpha, ms) {
    var a = clampNum(alpha, 0, MAX_VIGNETTE_ALPHA)
    var m = clampNum(ms, 120, 900)
    flash = {
      start: Date.now(), ms: m, alpha: a,
      color: (Math.floor(Number(color) || 0xB07CFF) & 0xFFFFFF),
      color2: (Math.floor(Number(color2) || 0xFF3D8E) & 0xFFFFFF)
    }
    return true
  }
  function startShake(power, ms, seed) {
    shake = {
      start: Date.now(), ms: clampNum(ms, 100, 600),
      power: clampNum(power, 0, 1.2), seed: Number(seed) || 0
    }
    return true
  }

  // ── 패킷 처리 ──────────────────────────────────────────────────
  function onPacketData(d) {
    if (!d) return false
    var act = dStr(d, 'act', '')
    if (!act) return false
    var color = dNum(d, 'color', 0xB07CFF)
    if (act === 'phase') {
      var ph = dNum(d, 'phase', 1)
      // 2026-12-24: 입장 직후 페이즈1 배너가 보스 머리 위 'Lv.20 균사체 포자 군주' 이름표와 겹치지 않게
      //   하단 밴드(low)로 내리고 지속시간을 줄였다(2페이즈 광폭화 배너는 3.4초 유지).
      showBanner(dStr(d, 'title', '균사체 포자 군주'), dStr(d, 'sub', ''), color, ph === 2 ? 3400 : 2600, true, true)
      if (ph === 2) startFlash(0xFF3D8E, 0xFF6BD6, 0.20, 800)
      else startFlash(0x7B3FD1, 0xB07CFF, 0.14, 600)
      startShake(ph === 2 ? 0.9 : 0.4, ph === 2 ? 520 : 260, Date.now() % 997)
      return true
    }
    if (act === 'warn') {
      showBanner(dStr(d, 'title', '경고'), dStr(d, 'sub', ''), color, 1600, false)
      startFlash(color, 0xFF3D8E, 0.07, 260)
      return true
    }
    if (act === 'burst') {
      startFlash(color || 0xFF3D8E, 0xFF9AD6, 0.20, 520)
      return true
    }
    if (act === 'shake') {
      startShake(dNum(d, 'power', 0.6), dNum(d, 'ms', 240), Date.now() % 997)
      return true
    }
    if (act === 'clock') {
      var left = dNum(d, 'leftSec', dNum(d, 'left', -1))
      if (left < 0) return false
      clock = { leftSec: left, limitSec: dNum(d, 'limitSec', 480), at: Date.now(), diff: dStr(d, 'diff', 'normal') }
      return true
    }
    if (act === 'tele') return applyFx(d, 'tele')
    if (act === 'impact') return applyFx(d, 'impact')
    if (act === 'victory') {
      showBanner(dStr(d, 'title', '균사체 포자 군주 처치'), dStr(d, 'sub', ''), dNum(d, 'color', 0xFFD36A), 4200, true)
      startFlash(0xFFD36A, 0xFFF2B0, 0.16, 700)
      return true
    }
    if (act === 'wipe' || act === 'timeout' || act === 'leave' || act === 'enter') {
      var hold = act === 'enter' ? 1500 : 2800
      showBanner(dStr(d, 'title', ''), dStr(d, 'sub', ''), color, hold, act !== 'enter', act === 'enter')
      if (act === 'wipe') startFlash(0xFF3D8E, 0x5A1030, 0.18, 700)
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

  // 가장자리 컬러 비네트 — 중앙은 비워 두고 테두리만 8단으로 물든다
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

  // ── HUD 편집(2026-12-30) — 보스 배너 · 상단 남은 시간 타이머 ────────────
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
  // HUD 편집 중 실사용 배너·타이머가 없을 때 보이는 데모 미리보기
  function demoBannerInfo() {
    return { title: '페이즈 2 · 광폭화', sub: '균사체가 폭주합니다', color: 0xFF3D8E, big: true, low: true, alpha: 1, t: 0.5 }
  }
  function demoClockInfo() {
    return { left: 480, limit: 480, text: '08:00', urgent: false, frac: 1, diff: 'normal' }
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
      // 하단 밴드 — RpgHud(하단 정중앙 2단, 설계 560×132 · 배율 s)의 맨 윗줄 바로 위에 배치.
      //   보스 머리 위 이름표(화면 중앙~상단)와 겹치지 않는다.
      var hs = (sw / 480) * 0.44
      var hudLift = 1 + Math.round(132 * hs) - Math.round(16.5 * hs)
      by = Math.floor(sh - hudLift - bh - 8)
      if (by < Math.floor(sh * 0.40)) by = Math.floor(sh * 0.40)
      if (by > sh - bh - 2) by = sh - bh - 2
      if (by < 2) by = 2
    } else {
      by = Math.floor(sh * (info.big ? 0.24 : 0.16))
    }
    // HUD 편집(2026-12-30) — 숨김·오프셋·배율. 기본값이면 pose 없음(0px 동일)
    var hePose = hePoseBegin(g, 'boss_spore_banner', sw, sh, { x: bx, y: by, w: bw, h: bh })
    if (hePose < 0) return 0
    try {
      var bg = scaleAlpha((0xB4100A1C | 0), info.alpha)
      fillSafe(g, bx, by, bx + bw, by + bh, bg)
      // 대표색 띠 (왼쪽 3px + 테두리 위아래 1px)
      var accent = scaleAlpha(((0xFF000000 | (info.color & 0xFFFFFF)) | 0), info.alpha)
      fillSafe(g, bx, by, bx + 3, by + bh, accent)
      fillSafe(g, bx, by, bx + bw, by + 1, accent)
      fillSafe(g, bx, by + bh - 1, bx + bw, by + bh, accent)
      var titleCol = scaleAlpha(((0xFF000000 | (info.color & 0xFFFFFF)) | 0), info.alpha)
      var whiteCol = scaleAlpha((0xFFF6F0FF | 0), info.alpha)
      var subCol = scaleAlpha((0xFFE4D8FA | 0), info.alpha)
      // 제목 (확대)
      var titleY = by + (info.big ? 8 : 6)
      var w0 = tw(font, info.title)
      var pose = null
      var pushed = false
      try {
        pose = g.pose()
        pose.pushPose()
        pushed = true
        pose.translate(sw / 2, titleY, 0)
        pose.scale(titleScale, titleScale, 1)
        drawTxt(g, font, info.title, -w0 / 2, 0, titleCol)
      } catch (ePose) {
        if (pushed) { try { pose.popPose() } catch (eP2) {}; pushed = false }
        drawTxt(g, font, info.title, Math.round((sw - w0) / 2), titleY, titleCol)
      } finally {
        if (pushed) { try { pose.popPose() } catch (eP3) {} }
      }
      // 부제
      if (info.sub) {
        var subY = by + (info.big ? 33 : 21)
        var w1 = tw(font, info.sub)
        drawTxt(g, font, info.sub, Math.round((sw - w1) / 2), subY, subCol)
      }
      return 1
    } finally {
      hePoseEnd(g, hePose)
    }
  }

  function onHud(event) {
    // 2026-12-31 프레임 최적화 — 그릴 상태(비네트·배너·타이머)가 없고 HUD 편집 중도 아니면
    //   자바 객체를 건드리지 않고 바로 빠진다(세 draw 함수 모두 상태가 없으면 아무것도 안 그린다).
    if (!flash && !banner && !clock && !heEditing()) return
    var g = evGui(event)
    if (!g) return
    var now = Date.now()
    drawVignette(g, now)
    drawBanner(g, now)
    drawClock(g, now)
  }

  // ── 상단 보스 체력바 근처 남은 시간(mm:ss) ────────────────────────
  //   kubejs:rrpg_boss 전투 중에만. 60초 이하면 강조색(진홍)+맥박.
  function isBossDimClient() {
    var d = clientDimId()
    return !!d && d.indexOf(DIM_BOSS) >= 0
  }
  function drawClock(g, now) {
    if (!g) return 0
    var ed = heEditing()
    if (!ed && !isBossDimClient()) return 0
    if (mc) {
      try { if (!mc.player) return 0 } catch (eP) { return 0 }
      try { if (mc.options && mc.options.hideGui) return 0 } catch (eH) {}
      try { if (mc.screen != null && !ed) return 0 } catch (eS) {}
    }
    var ci = clockInfo(now)
    if (!ci) {
      if (!ed) return 0
      ci = demoClockInfo()
    }
    var size = screenSize(g)
    var sw = size.w
    var font = null
    try { font = mc.font } catch (eF) { font = null }
    if (!font) return 0
    var text = ci.text
    var w0 = tw(font, text)
    var pw = Math.max(46, Math.round(w0) + 18)
    var ph = 14
    var px = Math.floor((sw - pw) / 2)
    var py = 22
    // HUD 편집(2026-12-30) — 숨김·오프셋·배율. 기본값이면 pose 없음(0px 동일)
    var hePose = hePoseBegin(g, 'boss_spore_clock', sw, size.h, { x: px, y: py, w: pw, h: ph })
    if (hePose < 0) return 0
    try {
      var pulse = ci.urgent ? (0.75 + 0.25 * Math.sin((now % 1000) / 1000 * Math.PI * 2)) : 1
      var bgCol = ci.urgent ? (0xE61A0A12 | 0) : (0xB4100A1C | 0)
      fillSafe(g, px, py, px + pw, py + ph, bgCol)
      var accent = ci.urgent ? ((0xFF000000 | 0xFF4D5E) | 0) : ((0xFF000000 | 0xE8C77A) | 0)
      fillSafe(g, px, py, px + pw, py + 1, accent)
      fillSafe(g, px, py + ph - 1, px + pw, py + ph, accent)
      var txtCol = ci.urgent ? ((0xFF000000 | Math.round(0xFF6B6B)) | 0) : ((0xFF000000 | 0xFFF2D8) | 0)
      var tx = Math.round(px + (pw - w0) / 2)
      if (ci.urgent) {
        var rr = 0xFF
        var gg = Math.round(0x6B * pulse)
        var bb = Math.round(0x6B * pulse)
        txtCol = ((0xFF000000 | (rr << 16) | (gg << 8) | bb) | 0)
      }
      drawTxt(g, font, text, tx, py + 3, txtCol)
      return 1
    } finally {
      hePoseEnd(g, hePose)
    }
  }

  // ── 독자 3D 포탈 등록 — 현재 차원에 맞는 포탈만 유지 ──────────────
  function syncWorld() {
    var d = clientDimId()
    if (d === portalDim && !RaksFx) return false
    portalDim = d
    if (!RaksFx) return false
    try { RaksFx.setDim(d) } catch (eD) {}
    try {
      if (d === 'kubejs:rrpg' && S) {
        // 2026-12-29 형락님 "군주 지우고" — 늪지 군주 입구 포탈(500,38) 시각효과 제거 (예전에 남은 포탈 렌더가 있으면 지운다)
        try { RaksFx.clearPortal('boss_pad') } catch (eCp) {}
      } else if (d === DIM_BOSS && S && S.ARENA) {
        var a = S.ARENA
        var fx2 = S.FX || {}
        var ep = fx2.exitPortal || { r: 2.2, h: 3.8 }
        // 난이도별 독립 아레나(normal 0,0 · hard +800,0) — 각 아레나의 퇴장 포탈을 따로 그린다
        var pkeys = (S.DUNGEON && S.DUNGEON.diffOrder) ? S.DUNGEON.diffOrder : ['normal']
        for (var pk = 0; pk < pkeys.length; pk++) {
          var ck = String(pkeys[pk])
          var ac = (typeof S.arenaCenter === 'function') ? S.arenaCenter(ck) : { x: Number(a.x), y: Number(a.y), z: Number(a.z) }
          var pid = (ck === 'normal') ? 'boss_exit' : ('boss_exit_' + ck)
          // 보스 포탈 스킨 P2「아케인 볼텍스」(2026-12-29 — 공허의 꽃 보스 포탈과 같은 보스 포탈 세트)
          RaksFx.setPortal(pid, d, Number(ac.x) + Number(a.exit.dx) + 0.5, Number(ac.y) + 1, Number(ac.z) + Number(a.exit.dz) + 0.5, ep.r, ep.h, 'p2')
        }
      } else {
        RaksFx.clearPortals()
      }
    } catch (eS) { warnOnce('portal', eS) }
    return true
  }

  // ── 이벤트 등록 ────────────────────────────────────────────────
  try {
    NetworkEvents.dataReceived(CH, function (event) {
      try { onPacket(event) } catch (e) { warnOnce('packet', e) }
    })
  } catch (eNet) { console.error(TAG + ' rpg:boss_spore 수신기 등록 실패: ' + eNet) }

  var EVT_CAM = 'net.neoforged.neoforge.client.event.ViewportEvent$ComputeCameraAngles'
  var EVT_HUD = 'net.neoforged.neoforge.client.event.RenderGuiEvent$Post'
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
    }
  } catch (eReg) { console.error(TAG + ' HUD/카메라 이벤트 등록 실패: ' + eReg) }

  try {
    if (typeof ClientEvents !== 'undefined' && ClientEvents && typeof ClientEvents.tick === 'function') {
      ClientEvents.tick(function (event) {
        try { syncWorld() } catch (eW) { warnOnce('tick', eW) }
      })
    }
  } catch (eRegTick) {}

  // QA가 읽을 참조 — 기존 global 객체의 속성만 채운다
  try {
    if (typeof global !== 'undefined' && global && global.RpgBossSpore) {
      global.RpgBossSpore.cli = {
        onPacketData: onPacketData,
        bannerInfo: bannerInfo,
        flashInfo: flashInfo,
        drawVignette: function (g, now) { return drawVignette(g, now) },
        drawBanner: function (g, now) { return drawBanner(g, now) },
        drawClock: function (g, now) { return drawClock(g, now) },
        clockInfo: clockInfo,
        applyFx: applyFx,
        fxLog: function () { return fxLog.slice() },
        syncWorld: syncWorld,
        shakeAngles: shakeAngles,
        applyShake: applyShake,
        clear: function () { banner = null; flash = null; shake = null; clock = null; fxLog = [] },
        clearClock: function () { clock = null },
        MAX_VIGNETTE_ALPHA: MAX_VIGNETTE_ALPHA,
        MAX_SHAKE_DEG: MAX_SHAKE_DEG
      }
    }
  } catch (eBridge) {}

  // HUD 편집 등록(2026-12-30) — 보스 배너(제목+부제 · 없으면 260×36 자리) · 상단 남은 시간 타이머
  try {
    if (HudEditApi && typeof HudEditApi.register === 'function') {
      HudEditApi.register('boss_spore_banner', {
        label: '균사체 보스 배너',
        bounds: function (sw, sh) {
          var big = true, low = true, tTitle = '페이즈 2 · 광폭화', tSub = '균사체가 폭주합니다'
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
            var hs = (sw / 480) * 0.44
            var hudLift = 1 + Math.round(132 * hs) - Math.round(16.5 * hs)
            by = Math.floor(sh - hudLift - bh - 8)
            if (by < Math.floor(sh * 0.40)) by = Math.floor(sh * 0.40)
            if (by > sh - bh - 2) by = sh - bh - 2
            if (by < 2) by = 2
          } else {
            by = Math.floor(sh * (big ? 0.24 : 0.16))
          }
          return { x: bx, y: by, w: w, h: bh }
        }
      })
      HudEditApi.register('boss_spore_clock', {
        label: '보스 남은 시간',
        bounds: function (sw, sh) {
          var w0 = 34
          try { w0 = tw(mc.font, '08:00') } catch (eC) { w0 = 34 }
          var pw = Math.max(46, Math.round(w0) + 18)
          return { x: Math.floor((sw - pw) / 2), y: 22, w: pw, h: 14 }
        }
      })
    }
  } catch (eHeReg) {}

  console.info(TAG + '클라 v1 준비 완료 (배너 · 가장자리 비네트 α≤0.20 · 카메라 흔들림 ≤ ±1.6°)')
})()
