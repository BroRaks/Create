// kubejs/client_scripts/RpgSkillLv5Fx_Client_v1.js
// ✨ RRPG 4직업 Lv.5 스킬 전용 고퀄 3D 이펙트 — 클라이언트 브리지 (v1 · 2026-12-25)
//
//   서버(RpgSkillTierFx_Server_v1.js)가 Lv.5 스킬 16종 발동 시 'rpg:lv5fx' 패킷으로 보내면
//   raks_mobs 모드의 가산(emissive translucent) 3D 렌더러 RaksFx.lv5(kind, ...) 를 부른다.
//
//     · kind 0..15 = 스킬별 3D 복합 렌더러 (mods-src/raks_mobs RaksFxRenderer.drawLv5)
//         0 w_sweep 넓게 베기      1 w_quake 대지 가르기    2 w_guard 방패 태세      3 w_roar 전투의 함성
//         4 r_poison 독 칼날       5 r_shadow 그림자 이동     6 r_dance 난도질         7 r_focus 전투 집중
//         8 a_volley 연속 사격     9 a_pierce 관통 사격     10 a_rain 화살비          11 a_trap 덩굴 덫
//        12 m_fire5 화염 폭발    13 m_ice 얼음 창          14 m_talisman 빛의 부적   15 m_ward5 강화 결계
//     · RaksFx.lv5 는 현재 차원(currentDim)에만 효과를 등록하고 durMs(≤5000) 뒤 자동 만료한다.
//     · kubejs:rrpg · kubejs:rrpg_boss 전용 — 생활 월드에서는 패킷을 받아도 100% 무시한다.
//     · raks_mobs 모드가 없는 환경에서는 조용히 무시(오류/로그 없음 · 스킬 동작 영향 0).
//     · RpgSkillFx_Client_v1.js(카메라 흔들림·비네트·FOV) 와 독립된 파일 · 새 단축키·상태 변경 없음.
//
//   Rhino 규칙: var 만 · 화살표 함수/템플릿 금지 · 블록 안 var 금지 · global 새 키 대입 없음.
(function () {
  'use strict'

  var TAG = '[RPG Lv5 3D FX] '
  var CH = 'rpg:lv5fx'
  var DIM = 'kubejs:rrpg'
  var MAX_KIND = 15
  var MAX_RADIUS = 40
  var MIN_DUR = 160
  var MAX_DUR = 5000
  var MAX_DELAY = 3000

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
  function clampNum(v, lo, hi, defVal) {
    var n = Number(v)
    if (!isFinite(n)) return defVal
    if (n < lo) return lo
    if (n > hi) return hi
    return n
  }

  // ── 패킷 읽기 (기존 스킬 FX 클라 스크립트와 같은 규약) ──────────────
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

  // ── 최근 요청 기록 (QA·진단용) ───────────────────────────────────
  var last = null
  var count = 0
  var applied = 0

  function applyLv5(d) {
    if (!d) return false
    if (!isRrpgClient()) return false
    var kindRaw = dNum(d, 'kind', -1)
    if (!(kindRaw >= 0)) return false
    var kind = Math.floor(Math.min(MAX_KIND, kindRaw))
    var x = clampNum(dNum(d, 'x', 0), -3.0e7, 3.0e7, 0)
    var y = clampNum(dNum(d, 'y', 64), -2048, 4096, 64)
    var z = clampNum(dNum(d, 'z', 0), -3.0e7, 3.0e7, 0)
    var yaw = clampNum(dNum(d, 'yaw', 0), -720, 720, 0)
    var radius = clampNum(dNum(d, 'radius', 3), 0.5, MAX_RADIUS, 3)
    var dur = clampNum(dNum(d, 'durMs', 640), MIN_DUR, MAX_DUR, 640)
    var delay = clampNum(dNum(d, 'delayMs', 0), 0, MAX_DELAY, 0)
    var color = Math.floor(dNum(d, 'color', 0xFFFFFF)) & 0xFFFFFF
    var color2 = Math.floor(dNum(d, 'color2', 0xFFFFFF)) & 0xFFFFFF
    var aux = clampNum(dNum(d, 'aux', 0), -360, 360, 0)
    var rec = {
      sid: dStr(d, 'sid', ''), kind: kind, x: x, y: y, z: z, yaw: yaw,
      radius: radius, durMs: dur, delayMs: delay, color: color, color2: color2, aux: aux
    }
    count++
    last = rec
    if (!RaksFx || typeof RaksFx.lv5 !== 'function') return false
    try {
      var dim = clientDimId()
      if (dim) { try { RaksFx.setDim(dim) } catch (eSd) {} }
      RaksFx.lv5(kind, x, y, z, yaw, radius, dur, delay, color, color2, aux)
      applied++
      return true
    } catch (eFx) { warnOnce('raksfx', eFx); return false }
  }

  function onPacket(event) {
    var d = null
    try { d = event ? event.data : null } catch (eD) { d = null }
    if (!d) return false
    return applyLv5(d)
  }

  try {
    NetworkEvents.dataReceived(CH, function (event) {
      try { onPacket(event) } catch (e) { warnOnce('packet', e) }
    })
  } catch (eNet) {
    console.error(TAG + CH + ' 수신기 등록 실패: ' + eNet)
  }

  // QA·진단용 참조 (기존 global.RpgSkill 객체의 속성만 채운다 — 새 global 키 아님)
  try {
    if (typeof global !== 'undefined' && global && global.RpgSkill) {
      global.RpgSkill.lv5Cli = {
        CH: CH, DIM: DIM,
        onPacket: function (d) { return applyLv5(d) },
        state: function () { return { count: count, applied: applied, last: last, hasFx: !!RaksFx } },
        clear: function () { last = null; count = 0; applied = 0 },
        isRrpgClient: isRrpgClient,
        MAX_KIND: MAX_KIND, MAX_RADIUS: MAX_RADIUS, MAX_DUR: MAX_DUR, MAX_DELAY: MAX_DELAY
      }
    }
  } catch (eBridge) {}

  console.info(TAG + '클라 v1 준비 완료 — raks_mobs RaksFx.lv5 16종 3D 이펙트' + (RaksFx ? '' : ' (RaksFx 없음 — 무시 모드)'))
})()
