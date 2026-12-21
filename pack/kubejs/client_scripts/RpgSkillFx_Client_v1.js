// kubejs/client_scripts/RpgSkillFx_Client_v1.js
// 🎥 RRPG 스킬 카메라 흔들림 — 클라이언트 (v1 · 2026-12-22)
//
// 서버(RpgSkillFx_Server_v1.js)가 'rpg:skillfx' 패킷 { act:'shake', power, ms, seed } 를 보내면
// ViewportEvent$ComputeCameraAngles 에서 아주 짧게(0.15~0.32초) 카메라 각도를 흔든다.
//   · power 0.35 ~ 1.25 → 최대 각도 편차를 ±1.8°(yaw/pitch) · ±0.8°(roll) 안으로 제한한다.
//     (과하지 않게 — 화면이 어지럽지 않을 정도의 짧은 충격)
//   · 시간이 지날수록 (1-t)² 로 빠르게 잦아든다.
//   · 패킷이 없거나 화면이 없으면 아무 일도 하지 않는다. 새 단축키·아이템·상태 변경 없음.
//
//   Rhino 규칙: var 만 · 화살표 함수/템플릿 금지 · draw/상태 변경 없음.
(function () {
  'use strict'

  var TAG = '[RPG스킬FXUI] '
  var CH = 'rpg:skillfx'
  var MAX_POWER = 1.3
  var MIN_MS = 60
  var MAX_MS = 400
  var MAX_YAW_PITCH_DEG = 1.8
  var MAX_ROLL_DEG = 0.8

  var WARNED = {}
  function warnOnce(key, err) {
    if (WARNED[key]) return
    WARNED[key] = true
    try { console.error(TAG + key + ' 오류: ' + err) } catch (e) {}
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

  // ── 흔들림 상태 ────────────────────────────────────────────────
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

  // ── 이벤트 등록 ────────────────────────────────────────────────
  try {
    NetworkEvents.dataReceived(CH, function (event) {
      try { onPacket(event) } catch (e) { warnOnce('packet', e) }
    })
  } catch (eNet) {
    console.error(TAG + ' rpg:skillfx 수신기 등록 실패: ' + eNet)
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

  // QA가 읽을 참조 (기존 global 객체의 속성만 채운다 — 새 global 키 아님)
  try {
    if (typeof global !== 'undefined' && global && global.RpgSkill) {
      global.RpgSkill.fxCli = {
        state: function () { return shake },
        clear: function () { shake = null },
        applyShake: applyShake
      }
    }
  } catch (eBridge) {}

  console.info(TAG + '클라 v1 준비 완료 (카메라 흔들림 ≤ ±1.8° · 0.15~0.32초)')
})()
