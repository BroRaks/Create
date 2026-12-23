// kubejs/client_scripts/RpgCombatMotion_Client_v1.js
// ⚔️ RRPG 독자 전투 — 클라이언트 (v1 · 2026-12-24)
//
// ── 무엇을 하나 ──────────────────────────────────────────────────
//   ① 서버 브로드캐스트 수신 (`rpg:combat_motion`) → raks_mobs Java 렌더러 + RaksFx 3D 참격 이미지
//      · act:'swing'     → CombatMotionClient.onSwing(eid, style, stage, hand, dur)  (3인칭 무기 스윙 모션)
//                          + RaksFx.slashArc(...)  휘어지는 고해상도 참격 아크 리본
//      · act:'hit'       → RaksFx.hitFlash · shockRing (+ 크리티컬 critSpark)  — 적중 스타 플래시·충격파 링
//      · act:'guard'     → CombatMotionClient.onGuard(eid, on, style)  (가드 자세 — 옆에서 보는 모두에게)
//      · act:'guard_hit' → CombatMotionClient.onGuardHit + RaksFx.hitFlash/shockRing (피해 경감 스파크)
//      · act:'parry'     → CombatMotionClient.onParry(eid, style) + RaksFx.parryFlash (금빛 패링 섬광)
//                          내 캐릭터면 Java 가 80ms 히트스톱(CombatHitstop)을 건다.
//   ② 우클릭 가드 입력 (`rpg:combat_input` 클라 → 서버)
//      · RRPG 차원(kubejs:rrpg · kubejs:rrpg_boss)에서 우클릭(keyUse) 홀드 + 가드 가능 장비(방패·대검·쌍도)면
//        { act:'guard', on:1, style } 전송, 놓으면 on:0. 500ms 하트비트로 패킷 유실 대비.
//      · 생활 월드에서는 패킷·FX·모션 모두 100% OFF (RaksFx 도 현재 차원으로 setDim).
//   ③ 납도·발도는 서버 시간이 아니라 클라 시계로 자동 계산 (CombatMotionClient: 마지막 전투 6.5초 뒤 납도).
//
//   Rhino 규칙: var 만 · 화살표 함수/템플릿 금지 · global 새 키 없음.
(function () {
  'use strict'

  var TAG = '[RPG전투모션-클라] '
  var DIM = 'kubejs:rrpg'
  var DIM_BOSS = 'kubejs:rrpg_boss'
  var CH_OUT = 'rpg:combat_motion'   // 서버 → 클라 수신
  var CH_IN = 'rpg:combat_input'     // 클라 → 서버 송신
  var GUARD_HEARTBEAT_MS = 500
  var GOLD = 16765018                // 0xFFD35A
  var WHITE_GOLD = 16774608          // 0xFFF6D0

  var mc = null
  try { mc = Java.loadClass('net.minecraft.client.Minecraft').getInstance() } catch (eMc) { mc = null }
  if (!mc) { console.error(TAG + 'Minecraft 인스턴스를 얻지 못했습니다.'); return }

  var RaksFx = null
  try { RaksFx = Java.loadClass('com.raks.mobs.client.fx.RaksFx') } catch (eFx) { RaksFx = null }
  var CombatMotion = null
  try { CombatMotion = Java.loadClass('com.raks.mobs.client.combat.CombatMotionClient') } catch (eCm) { CombatMotion = null }

  var errOnce = {}
  function logOnce(key, err) {
    if (errOnce[key]) return
    errOnce[key] = true
    try { console.error(TAG + key + ' 오류: ' + err) } catch (e) {}
  }
  function num(v, d) { var n = Number(v); return isFinite(n) ? n : d }

  function clientDimId() {
    var out = ''
    try {
      var lv = mc.level
      if (lv) {
        try { out = String(lv.dimension().location()) } catch (e0) { out = '' }
        if (!out || out === 'undefined') {
          try { var d0 = lv.dimension; if (d0 !== undefined && d0 !== null) out = String(d0) } catch (e1) {}
        }
      }
    } catch (e2) {}
    if (out === 'undefined' || out === 'null') out = ''
    return out
  }
  function isRrpgDim(d) { return d === DIM || d === DIM_BOSS }

  // ── 무기 스타일 분류 (서버 · raks_mobs CombatStyle.java 와 동일 표) ──
  var CUSTOM_STYLE = {
    'kubejs:breeze_dagger': 3, 'kubejs:dawn_dagger': 3, 'kubejs:frost_dagger': 3, 'kubejs:gale_twin_dagger': 3,
    'kubejs:ember_dagger': 3, 'kubejs:tide_dagger': 3, 'kubejs:bloom_dagger': 3, 'kubejs:thunder_dagger': 3,
    'kubejs:moonlit_dagger': 3, 'kubejs:abyss_dagger': 3, 'kubejs:kagura_dagger': 3, 'kubejs:celestial_dagger': 3,
    'kubejs:breeze_bow': 12, 'kubejs:forest_bow': 12, 'kubejs:tide_bow': 12, 'kubejs:ember_bow': 12,
    'kubejs:thunder_bow': 12, 'kubejs:frost_bow': 12, 'kubejs:windcaller_bow': 12, 'kubejs:amos_bow': 12,
    'kubejs:breeze_staff': 5, 'kubejs:ember_staff': 5, 'kubejs:frost_staff': 5, 'kubejs:tide_staff': 5,
    'kubejs:bloom_staff': 5, 'kubejs:thunder_staff': 5, 'kubejs:geo_staff': 5, 'kubejs:abyss_staff': 5,
    'kubejs:kagura_staff': 5, 'kubejs:skyward_atlas': 6,
    'kubejs:cheongpung_talisman': 7, 'kubejs:eumyang_talisman': 7, 'kubejs:baekho_talisman': 7,
    'kubejs:taegeuk_sword': 7, 'kubejs:cheonji_talisman': 7,
    'kubejs:jinyeon_talisman': 8, 'kubejs:hwayeom_talisman': 8, 'kubejs:hyeonmu_talisman': 8,
    'kubejs:reed_fan': 9, 'kubejs:pungnyeong_fan': 9, 'kubejs:byeokryeok_fan': 9, 'kubejs:seonnyeo_fan': 9,
    'kubejs:suho_beads': 10, 'kubejs:banya_beads': 10, 'kubejs:moon_bell': 11,
    'kubejs:cheongryong_rod': 5, 'kubejs:juhak_rod': 5, 'kubejs:cheonpung_gohei': 5, 'kubejs:yeouiju_staff': 5,
    'kubejs:warrior_sword': 1, 'kubejs:rogue_dagger': 3, 'kubejs:mage_staff': 5,
    'kubejs:shaman_talisman': 7, 'kubejs:mycelia_halberd': 13
  }
  var VANILLA_STYLE = {
    'minecraft:wooden_sword': 1, 'minecraft:stone_sword': 1, 'minecraft:iron_sword': 1,
    'minecraft:golden_sword': 1, 'minecraft:diamond_sword': 1, 'minecraft:netherite_sword': 1,
    'minecraft:trident': 13, 'minecraft:mace': 13,
    'minecraft:bow': 12, 'minecraft:crossbow': 12,
    'minecraft:shield': 4
  }
  function isShieldId(id) {
    var s = String(id || '').trim().toLowerCase()
    if (!s || s === 'minecraft:air') return false
    var i = s.indexOf(':')
    var path = i >= 0 ? s.substring(i + 1) : s
    return s === 'minecraft:shield' || path === 'shield' || (path.length > 7 && path.substring(path.length - 7) === '_shield')
  }
  function baseStyle(idRaw) {
    var id = String(idRaw || '').trim().toLowerCase()
    if (!id || id === 'minecraft:air' || id === 'air') return 0
    if (isShieldId(id)) return 4
    if (CUSTOM_STYLE[id] !== undefined) return CUSTOM_STYLE[id]
    if (VANILLA_STYLE[id] !== undefined) return VANILLA_STYLE[id]
    var i = id.indexOf(':')
    var path = i >= 0 ? id.substring(i + 1) : id
    if (path.indexOf('dagger') >= 0) return 3
    if (path.length > 5 && path.substring(path.length - 5) === '_sword') return 1
    if (path.indexOf('staff') >= 0 || path.indexOf('_rod') >= 0 || path.indexOf('gohei') >= 0) return 5
    if (path.indexOf('tome') >= 0) return 6
    if (path.indexOf('bow') >= 0) return 12
    return 0
  }
  function idOfStack(st) {
    if (!st) return ''
    try { if (typeof st.isEmpty === 'function' && st.isEmpty()) return '' } catch (e0) {}
    try { var id = String(st.id === undefined || st.id === null ? '' : st.id); return (id === 'undefined' || id === 'null') ? '' : id } catch (e1) {}
    return ''
  }
  function styleOfPlayer(pl) {
    if (!pl) return 0
    var mainId = ''
    var offId = ''
    try { mainId = idOfStack(pl.mainHandItem) } catch (e0) {}
    if (!mainId) { try { mainId = idOfStack(pl.getMainHandItem()) } catch (e1) {} }
    try { offId = idOfStack(pl.offHandItem) } catch (e2) {}
    if (!offId) { try { offId = idOfStack(pl.getOffhandItem()) } catch (e3) {} }
    var main = baseStyle(mainId)
    var shieldOff = isShieldId(offId)
    if (main === 4) return 4
    if (shieldOff && (main === 1 || main === 13 || main === 3 || main === 7 || main === 5)) return 4
    if (main === 3 && baseStyle(offId) === 3) return 2
    if (main === 0 && shieldOff) return 4
    return main
  }
  function isGuardCapable(style) { return style === 4 || style === 1 || style === 13 || style === 2 }
  function selfId() {
    try { if (mc.player && typeof mc.player.getId === 'function') return Number(mc.player.getId()) } catch (e0) {}
    try { if (mc.player && mc.player.id !== undefined) return Number(mc.player.id) } catch (e1) {}
    return -1
  }

  // ── 상태 ────────────────────────────────────────────────────────
  var lastDim = ''
  var guardSent = false
  var guardStyleSent = 0
  var guardSentAt = 0
  var recvCount = 0
  var fxCount = 0

  function clearAll() {
    guardSent = false
    guardStyleSent = 0
    guardSentAt = 0
    try { if (CombatMotion && typeof CombatMotion.clear === 'function') CombatMotion.clear() } catch (e0) {}
  }

  function sendInput(pl, on, style) {
    try {
      if (pl && typeof pl.sendData === 'function') {
        pl.sendData(CH_IN, { act: 'guard', on: on, style: style })
        return true
      }
    } catch (e) { logOnce('sendInput', e) }
    return false
  }

  // ── 클라 틱: 차원 동기 + 우클릭 가드 입력 ───────────────────────
  function onClientTick() {
    try {
      var dim = clientDimId()
      if (RaksFx) { try { if (typeof RaksFx.setDim === 'function') RaksFx.setDim(dim) } catch (eDim) { logOnce('setDim', eDim) } }
      if (dim !== lastDim) {
        var prevDim = lastDim
        lastDim = dim
        // 차원을 옮기면 기존 가드가 활성화돼 있던 경우 서버에 해제를 알린 뒤 로컬 상태를 비운다
        if (guardSent && mc.player) {
          try { sendInput(mc.player, 0, guardStyleSent) } catch (eDimOff) {}
        }
        clearAll()
      }
      var pl = mc.player
      if (!pl) { guardSent = false; guardStyleSent = 0; guardSentAt = 0; return }
      var inRpg = isRrpgDim(dim)
      if (!inRpg) {
        if (guardSent) { sendInput(pl, 0, guardStyleSent); guardSent = false; guardStyleSent = 0; guardSentAt = 0 }
        return
      }
      var style = styleOfPlayer(pl)
      var canGuard = isGuardCapable(style)
      var useDown = false
      try { useDown = !!(mc.options && mc.options.keyUse && mc.options.keyUse.isDown()) } catch (eUse) { useDown = false }
      var screenOpen = false
      try { screenOpen = !(mc.screen === undefined || mc.screen === null) } catch (eScr) { screenOpen = false }
      var deadOrSpec = false
      try { if (typeof pl.isDeadOrDying === 'function') deadOrSpec = !!pl.isDeadOrDying() } catch (eDd) {}
      try { if (!deadOrSpec && typeof pl.isSpectator === 'function') deadOrSpec = !!pl.isSpectator() } catch (eSp) {}
      var want = canGuard && useDown && !screenOpen && !deadOrSpec
      var now = Date.now()

      if (want && !guardSent) {
        if (sendInput(pl, 1, style)) {
          guardSent = true
          guardStyleSent = style
          guardSentAt = now
          try { if (CombatMotion && typeof CombatMotion.onGuard === 'function') CombatMotion.onGuard(selfId(), 1, style) } catch (eP1) {}
        }
      } else if (want && guardSent && style !== guardStyleSent) {
        // 무기를 바꿨다 — 기존 가드 내리고 새 가드 시작
        sendInput(pl, 0, guardStyleSent)
        if (sendInput(pl, 1, style)) {
          guardStyleSent = style
          guardSentAt = now
          try { if (CombatMotion && typeof CombatMotion.onGuard === 'function') CombatMotion.onGuard(selfId(), 1, style) } catch (eP2) {}
        }
      } else if (want && guardSent && now - guardSentAt >= GUARD_HEARTBEAT_MS) {
        sendInput(pl, 1, guardStyleSent)
        guardSentAt = now
      } else if (!want && guardSent) {
        sendInput(pl, 0, guardStyleSent)
        guardSent = false
        guardStyleSent = 0
        guardSentAt = 0
        try { if (CombatMotion && typeof CombatMotion.onGuard === 'function') CombatMotion.onGuard(selfId(), 0, 0) } catch (eP0) {}
      }
    } catch (e) { logOnce('tick', e) }
  }

  // ── 서버 → 클라 패킷 필드 읽기 (CompoundTag) ─────────────────────
  function fNum(d, key, def) {
    var v = NaN
    try { if (d && typeof d.getDouble === 'function') v = Number(d.getDouble(key)) } catch (e0) {}
    if (!isFinite(v)) { try { if (d && typeof d.getInt === 'function') v = Number(d.getInt(key)) } catch (e1) {} }
    if (!isFinite(v)) { try { if (d && d[key] !== undefined && d[key] !== null && typeof d[key] !== 'function') v = Number(d[key]) } catch (e2) {} }
    return isFinite(v) ? v : def
  }

  function onMotionPacket(event) {
    try {
      var d = null
      try { d = event.data } catch (e0) { d = null }
      if (!d) return
      var act = ''
      try { act = String(d.getString('act') || '') } catch (e1) { try { act = String(d.act || '') } catch (e2) { act = '' } }
      if (!act) return
      recvCount++
      var eid = fNum(d, 'eid', -1)
      var style = fNum(d, 'style', 0)

      if (act === 'swing') {
        var stage = fNum(d, 'stage', 0)
        var hand = fNum(d, 'hand', 0)
        var dur = fNum(d, 'dur', 220)
        try { if (CombatMotion && typeof CombatMotion.onSwing === 'function') CombatMotion.onSwing(eid, style, stage, hand, dur) } catch (eAs) {}
        if (RaksFx) {
          var sx = fNum(d, 'x', 0), sy = fNum(d, 'y', 0), sz = fNum(d, 'z', 0)
          var yaw = fNum(d, 'yaw', 0), pitch = fNum(d, 'pitch', 0)
          var tilt = fNum(d, 'tilt', 20), radius = fNum(d, 'radius', 2.0)
          var sweep = fNum(d, 'sweep', 110), dir = fNum(d, 'dir', 1), color = fNum(d, 'color', GOLD)
          try {
            if (typeof RaksFx.slashArc === 'function') {
              RaksFx.slashArc(sx, sy, sz, yaw, pitch, tilt, radius, sweep, dir, dur, 0, color)
              if (style === 2 && stage === 3 && typeof RaksFx.slashArc === 'function') {
                // 쌍수 X자 피니시 — 반대 대각 두 번째 참격
                RaksFx.slashArc(sx, sy, sz, yaw, pitch, -tilt, radius, sweep, -dir, dur, 18, WHITE_GOLD)
              }
              if (style === 2 && stage === 2 && typeof RaksFx.hitFlash === 'function') {
                // 쌍수 양손 찌르기 — 전방 섬광
                var fwdX = -Math.sin(yaw * Math.PI / 180), fwdZ = Math.cos(yaw * Math.PI / 180)
                RaksFx.hitFlash(sx + fwdX * radius, sy, sz + fwdZ * radius, 0.65, 170, 0, color)
              }
            }
            fxCount++
          } catch (eFx) { logOnce('slashFx', eFx) }
        }
        return
      }

      if (act === 'hit') {
        if (RaksFx) {
          var hx = fNum(d, 'x', 0), hy = fNum(d, 'y', 0), hz = fNum(d, 'z', 0)
          var size = fNum(d, 'size', 1.0), color2 = fNum(d, 'color', GOLD), inner2 = fNum(d, 'inner', WHITE_GOLD)
          var crit = fNum(d, 'crit', 0) > 0.5
          try {
            if (typeof RaksFx.hitFlash === 'function') RaksFx.hitFlash(hx, hy, hz, 0.98 * size, 220, 0, color2)
            if (typeof RaksFx.shockRing === 'function') RaksFx.shockRing(hx, hy, hz, 1.15 * size, 280, 25, color2)
            if (typeof RaksFx.critSpark === 'function') RaksFx.critSpark(hx, hy, hz, 0.92 * size, 260, 10, crit ? GOLD : inner2)
            if (crit && typeof RaksFx.shockRing === 'function') RaksFx.shockRing(hx, hy, hz, 1.55 * size, 330, 45, WHITE_GOLD)
            fxCount++
          } catch (eHit) { logOnce('hitFx', eHit) }
          return
        }
        return
      }

      if (act === 'guard') {
        var on = fNum(d, 'on', 0)
        try { if (CombatMotion && typeof CombatMotion.onGuard === 'function') CombatMotion.onGuard(eid, on, style) } catch (eGd) {}
        return
      }

      if (act === 'guard_hit') {
        try { if (CombatMotion && typeof CombatMotion.onGuardHit === 'function') CombatMotion.onGuardHit(eid, style) } catch (eGh) {}
        if (RaksFx) {
          var gx = fNum(d, 'x', 0), gy = fNum(d, 'y', 0), gz = fNum(d, 'z', 0), gc = fNum(d, 'color', 9475225)
          try {
            if (typeof RaksFx.hitFlash === 'function') RaksFx.hitFlash(gx, gy, gz, 0.55, 180, 0, gc)
            if (typeof RaksFx.shockRing === 'function') RaksFx.shockRing(gx, gy, gz, 0.80, 230, 0, gc)
            fxCount++
          } catch (eGhFx) { logOnce('guardHitFx', eGhFx) }
        }
        return
      }

      if (act === 'parry') {
        try { if (CombatMotion && typeof CombatMotion.onParry === 'function') CombatMotion.onParry(eid, style) } catch (ePp) {}
        if (RaksFx) {
          var px = fNum(d, 'x', 0), py = fNum(d, 'y', 0), pz = fNum(d, 'z', 0)
          var pyaw = fNum(d, 'yaw', 0), psize = fNum(d, 'size', 1.9), pcol = fNum(d, 'color', GOLD)
          try {
            if (typeof RaksFx.parryFlash === 'function') RaksFx.parryFlash(px, py, pz, pyaw, psize, 340, 0, pcol)
            if (typeof RaksFx.hitFlash === 'function') RaksFx.hitFlash(px, py, pz, 0.72, 200, 0, WHITE_GOLD)
            if (typeof RaksFx.critSpark === 'function') RaksFx.critSpark(px, py, pz, 1.15, 280, 15, WHITE_GOLD)
            fxCount++
          } catch (ePpFx) { logOnce('parryFx', ePpFx) }
        }
        return
      }
    } catch (e) { logOnce('packet', e) }
  }

  // ── 등록 ────────────────────────────────────────────────────────
  try {
    if (typeof ClientEvents !== 'undefined' && ClientEvents && ClientEvents.tick) {
      ClientEvents.tick(function () { onClientTick() })
    }
  } catch (eTick) { console.error(TAG + ' ClientEvents.tick 등록 실패: ' + eTick) }
  try {
    if (typeof ClientEvents !== 'undefined' && ClientEvents && ClientEvents.loggedIn) {
      ClientEvents.loggedIn(function () { lastDim = ''; clearAll() })
    }
  } catch (eLogin) {}
  try {
    if (typeof NetworkEvents !== 'undefined' && NetworkEvents && typeof NetworkEvents.dataReceived === 'function') {
      NetworkEvents.dataReceived(CH_OUT, function (event) { onMotionPacket(event) })
    }
  } catch (eReg) { console.error(TAG + ' ' + CH_OUT + ' 수신기 등록 실패: ' + eReg) }

  var API = {
    CH_OUT: CH_OUT,
    CH_IN: CH_IN,
    GUARD_HEARTBEAT_MS: GUARD_HEARTBEAT_MS,
    poll: function () { onClientTick() },
    recv: function (event) { onMotionPacket(event) },
    reset: function () { lastDim = ''; clearAll(); recvCount = 0; fxCount = 0; errOnce = {} },
    isGuardSent: function () { return guardSent },
    guardStyle: function () { return guardStyleSent },
    recvCount: function () { return recvCount },
    fxCount: function () { return fxCount },
    styleOfPlayer: function (pl) { return styleOfPlayer(pl) },
    isGuardCapable: function (s) { return isGuardCapable(s) },
    dimOf: function () { return clientDimId() }
  }
  try {
    var SK = (typeof global !== 'undefined' && global) ? global.RpgSkill : null
    if (SK) SK.combatMotionClient = API
  } catch (eAttach) {}

  console.info(TAG + '로드 완료 v1 — rpg:combat_motion 수신 → 3D 참격·패링·가드 모션 · 우클릭 가드 입력(' + CH_IN + ')')
})()
