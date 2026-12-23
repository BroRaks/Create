// kubejs/server_scripts/RpgCombatMotion_Server_v1.js
// ⚔️ RRPG 독자 전투 — 우클릭 가드 · 저스트 패링 · 전투모션 브로드캐스트 (서버 v1 · 2026-12-24)
//
// ── 무엇을 하나 ──────────────────────────────────────────────────
//   Better Combat / Combat Roll / Player Animation Lib 3종을 제거하고, raks_mobs 모드의 독자 전투 렌더러
//   (CombatRenderHelper · CombatMotionClient · RaksFx 3D 참격 · combat 사운드 3종)와 짝을 이루는 서버 로직.
//
//   ① 우클릭 가드 (방패 · 대검 · 쌍도 — STYLES 1/2/4/13)
//      · 클라 RpgCombatMotion_Client_v1.js 가 RRPG 차원에서 우클릭 홀드를 감지해 `rpg:combat_input`
//        { act:'guard', on:1|0, style } 를 보낸다 (500ms 하트비트 — 패킷 유실로 가드가 고착되지 않게).
//      · 서버는 차원(kubejs:rrpg · kubejs:rrpg_boss) · 장비 · 재입력 간격(GUARD_REPRESS_MS=350ms)을 다시 검증.
//      · 가드 시작/종료를 주변 48블록 플레이어에게 `rpg:combat_motion` { act:'guard' } 로 브로드캐스트 →
//        모두의 3인칭 자세가 가드 자세로 바뀐다.
//   ② 저스트 패링 (LivingIncomingDamageEvent · RRPG 차원 전용)
//      · 가드 시작 후 PARRY_WINDOW_MS(220ms ≈ 4~5틱) 안에 피격 → 피해 완전 무효화(setCanceled)
//        + 금속 패링 사운드(raks_mobs:combat.parry) + 금빛 패링 섬광(act:'parry' → RaksFx.parryFlash)
//        + 짧은 히트스톱(클라 80ms) + 공격자 경직·밀려남(RaksCombatSfx.stagger)
//        + 액션바 "✦ 저스트 패링!" + 패링 쿨타임(PARRY_CD_MS=900ms).
//      · 타이밍을 놓치면 일반 가드: 피해 65% 경감(GUARD_REDUCE=0.65 → 35%만 받음) + 가드 타격음/스파크
//        + 액션바 "가드 — 피해 65% 경감". (방패는 이어지는 바닐라 방패 막기가 남은 피해를 완전히 막는다.)
//      · 낙하·화염·익사처럼 공격자(엔티티)가 없는 피해는 가드 대상이 아니다(바닐라 그대로).
//   ③ 생활 월드(오버월드·네더·엔더)에서는 패킷·가드·패링·브로드캐스트 모두 100% OFF.
//
//   ※ 스윙(평타) 모션·참격 브로드캐스트는 RpgWeaponFx_Server_v1.js 가 같은 `rpg:combat_motion` 채널로 보낸다.
//   Rhino 규칙: var 만 · 화살표 함수/템플릿 금지 · 블록 스코프 var 누수 0 · global 새 키 없음(기존 RpgSkill 에만 부착).
(function () {
  'use strict'

  var TAG = '[RPG전투모션]'
  var VERSION = 1
  var DIM = 'kubejs:rrpg'
  var DIM_BOSS = 'kubejs:rrpg_boss'
  var CH_IN = 'rpg:combat_input'     // 클라 → 서버 (우클릭 가드 on/off)
  var CH_OUT = 'rpg:combat_motion'   // 서버 → 클라 (모션·참격·패링·가드 브로드캐스트)

  // ── 밸런스 상수 (raks_mobs CombatStyle.java 와 동일 값 — QA 대조) ──
  var PARRY_WINDOW_MS = 220          // 저스트 패링 윈도우 (약 4~5틱)
  var GUARD_REPRESS_MS = 350         // 가드 재입력 최소 간격 (연타로 패링 윈도우 갱신 어뷰징 방지)
  var PARRY_CD_MS = 900              // 패링 성공 후 쿨타임
  var GUARD_REDUCE = 0.65            // 일반 가드 피해 경감 (35%만 받음)
  var GUARD_HIT_CD_MS = 180          // 일반 가드 타격 연출 최소 간격
  var GUARD_TIMEOUT_MS = 1200        // 하트비트가 끊기면 가드 자동 해제
  var BROADCAST_RADIUS = 48
  var BROADCAST_RADIUS_SQ = 2304
  var STAGGER_STRENGTH = 0.9
  var STAGGER_TICKS = 20
  var STATE_CLEANUP_TICKS = 1200
  var SHEATHE_DELAY_MS = 6500

  // 스타일 ID (CombatStyle.java 와 동일)
  var STYLES = {
    NONE: 0, GREATSWORD: 1, DUAL: 2, DAGGER: 3, SHIELD: 4, STAFF: 5, TOME: 6,
    TALISMAN: 7, CHARM: 8, FAN: 9, BEADS: 10, BELL: 11, BOW: 12, HALBERD: 13
  }

  // 커스텀 RPG 무기 49종 + 직업 기본 5종 (RpgCustomWeapons_Shared_v1.js kind 표와 1:1 — QA 대조)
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
    'kubejs:suho_beads': 10, 'kubejs:banya_beads': 10,
    'kubejs:moon_bell': 11,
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

  var WARNED = {}
  function warnOnce(key, err) {
    if (WARNED[key]) return
    WARNED[key] = true
    try { console.error(TAG + ' ' + key + ' 오류: ' + err) } catch (e) {}
  }
  function loadClass(name) {
    try { return Java.loadClass(name) } catch (e) { return null }
  }
  var SoundEvents = loadClass('net.minecraft.sounds.SoundEvents')
  var SoundSource = loadClass('net.minecraft.sounds.SoundSource')
  var SFX_CLS = loadClass('com.raks.mobs.combat.RaksCombatSfx')

  // ── 값 도우미 ───────────────────────────────────────────────────
  function num(v, d) { var n = Number(v); return isFinite(n) ? n : d }
  function clampNum(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v) }
  function str(v, d) { try { if (v === undefined || v === null) return d; var s = String(v); return (s === 'undefined' || s === 'null') ? d : s } catch (e) { return d } }

  function collectInto(src, out) {
    if (!src) return
    try { var it = src.iterator(); while (it.hasNext()) out.push(it.next()); return } catch (e2) {}
    try { if (typeof src.size === 'function' && typeof src.get === 'function') { var n = Number(src.size()); for (var i = 0; i < n; i++) out.push(src.get(i)); return } } catch (e1) {}
    try { if (src.length !== undefined) { for (var j = 0; j < src.length; j++) out.push(src[j]) } } catch (e3) {}
  }
  function playersOf(server) {
    var out = []
    if (!server) return out
    try { collectInto(server.players, out) } catch (e1) {}
    if (out.length === 0) { try { collectInto(server.getPlayers(), out) } catch (e2) {} }
    if (out.length === 0) { try { collectInto(server.getPlayerList().getPlayers(), out) } catch (e3) {} }
    return out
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
    try { var t = String(u); return (t && t !== '[object Object]') ? t : '' } catch (e3) { return '' }
  }
  function entityIdNum(e) {
    try { return Number(e.getId()) } catch (e0) {}
    try { return Number(e.id) } catch (e1) {}
    return -1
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
  function angleOf(e, kjsName, kjsProp, mojName, mojProp, defVal) {
    var v = NaN
    var pv = null
    try { if (typeof e[kjsName] === 'function') v = Number(e[kjsName]()) } catch (e0) {}
    if (!isFinite(v)) { try { pv = e[kjsProp]; if (pv !== undefined && pv !== null && typeof pv !== 'function') v = Number(pv) } catch (e1) {} }
    if (!isFinite(v)) { try { if (typeof e[mojName] === 'function') v = Number(e[mojName]()) } catch (e2) {} }
    if (!isFinite(v)) { try { pv = e[mojProp]; if (pv !== undefined && pv !== null && typeof pv !== 'function') v = Number(pv) } catch (e3) {} }
    return isFinite(v) ? v : defVal
  }
  function yawOf(e) { return angleOf(e, 'getYaw', 'yaw', 'getYRot', 'yRot', 0) }

  function levelOf(e) { var lv = null; try { lv = e.level } catch (e0) { lv = null } if (!lv) { try { lv = e.getLevel() } catch (e1) { lv = null } } return lv }
  function levelDimId(level) {
    if (!level) return ''
    try { var d = level.dimension; if (d) return String(typeof d === 'function' ? d().location() : d) } catch (e1) {}
    try { return String(level.dimension().location()) } catch (e2) {}
    return ''
  }
  function rawDimOf(e) {
    if (!e) return ''
    var d = ''
    try { d = levelDimId(e.level) } catch (e1) {}
    if (!d) { try { d = levelDimId(e.getLevel()) } catch (e2) {} }
    return d
  }
  function isRrpg(e) {
    var d = rawDimOf(e)
    return d === DIM || d === DIM_BOSS
  }

  function stackIdOf(st) {
    if (!st) return ''
    try { if (typeof st.isEmpty === 'function' && st.isEmpty()) return '' } catch (e0) {}
    var id = ''
    try { id = String(st.id === undefined || st.id === null ? '' : st.id) } catch (e1) { id = '' }
    if (id === 'minecraft:air' || id === 'air') return ''
    return id
  }
  function heldId(p) {
    var id = ''
    try { if (p.mainHandItem) id = stackIdOf(p.mainHandItem) } catch (e0) {}
    if (!id) { try { id = stackIdOf(p.getMainHandItem()) } catch (e1) {} }
    return id
  }
  function offHeldId(p) {
    var id = ''
    try { if (p.offHandItem) id = stackIdOf(p.offHandItem) } catch (e0) {}
    if (!id) { try { id = stackIdOf(p.getOffhandItem()) } catch (e1) {} }
    return id
  }

  // ── 무기 스타일 분류 (CombatStyle.java 와 동일 규칙) ──────────────
  function pathOf(id) {
    var s = String(id || '').trim().toLowerCase()
    if (!s) return ''
    var i = s.indexOf(':')
    return i >= 0 ? s.substring(i + 1) : s
  }
  function isShieldId(id) {
    var s = String(id || '').trim().toLowerCase()
    if (!s || s === 'minecraft:air') return false
    var path = pathOf(s)
    return s === 'minecraft:shield' || path === 'shield' || path.length > 7 && path.substring(path.length - 7) === '_shield'
  }
  function baseStyle(idRaw) {
    var id = String(idRaw || '').trim().toLowerCase()
    if (!id || id === 'minecraft:air' || id === 'air') return STYLES.NONE
    if (isShieldId(id)) return STYLES.SHIELD
    if (CUSTOM_STYLE[id] !== undefined) return CUSTOM_STYLE[id]
    if (VANILLA_STYLE[id] !== undefined) return VANILLA_STYLE[id]
    var path = pathOf(id)
    if (path.indexOf('dagger') >= 0) return STYLES.DAGGER
    if (path.length > 5 && path.substring(path.length - 5) === '_sword') return STYLES.GREATSWORD
    if (path.indexOf('staff') >= 0 || path.indexOf('_rod') >= 0 || path.indexOf('gohei') >= 0) return STYLES.STAFF
    if (path.indexOf('tome') >= 0) return STYLES.TOME
    if (path.indexOf('bow') >= 0) return STYLES.BOW
    return STYLES.NONE
  }
  function styleOfPlayer(p) {
    var main = baseStyle(heldId(p))
    var shieldOff = isShieldId(offHeldId(p))
    if (main === STYLES.SHIELD) return STYLES.SHIELD
    if (shieldOff && (main === STYLES.GREATSWORD || main === STYLES.HALBERD || main === STYLES.DAGGER || main === STYLES.TALISMAN || main === STYLES.STAFF)) return STYLES.SHIELD
    if (main === STYLES.DAGGER && baseStyle(offHeldId(p)) === STYLES.DAGGER) return STYLES.DUAL
    if (main === STYLES.NONE && shieldOff) return STYLES.SHIELD
    return main
  }
  function isGuardCapable(style) {
    return style === STYLES.SHIELD || style === STYLES.GREATSWORD || style === STYLES.HALBERD || style === STYLES.DUAL
  }

  // ── 사운드 · 액션바 ──────────────────────────────────────────────
  function soundOf(name) {
    if (!SoundEvents) return null
    try {
      var ev = SoundEvents[name]
      if (ev === undefined || ev === null) return null
      try { if (typeof ev.value === 'function') ev = ev.value() } catch (e1) {}
      return ev
    } catch (e2) { return null }
  }
  function soundAt(p, name, vol, pitch, x, y, z) {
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
  function playCombatSound(p, kind, x, y, z) {
    if (SFX_CLS) {
      try {
        var lv = p && typeof p.level === 'function' ? p.level() : null
        if (lv) {
          if (kind === 'parry') { if (typeof SFX_CLS.parry === 'function') { SFX_CLS.parry(lv, x, y, z); return } }
          else if (kind === 'guard') { if (typeof SFX_CLS.guardBlock === 'function') { SFX_CLS.guardBlock(lv, x, y, z); return } }
          else { if (typeof SFX_CLS.unsheathe === 'function') { SFX_CLS.unsheathe(lv, x, y, z); return } }
        }
      } catch (e0) {}
    }
    if (kind === 'parry') {
      soundAt(p, 'SHIELD_BLOCK', 1.0, 1.35, x, y, z)
      soundAt(p, 'BLOCK_AMETHYST_BLOCK_CHIME', 0.8, 1.9, x, y, z)
    } else if (kind === 'guard') {
      soundAt(p, 'SHIELD_BLOCK', 0.8, 0.9, x, y, z)
    } else {
      soundAt(p, 'ITEM_TRIDENT_RIPTIDE_1', 0.4, 1.8, x, y, z)
    }
  }
  function actionBar(p, text) { try { p.displayClientMessage(Text.of(String(text)), true) } catch (e) {} }

  // ── 브로드캐스트 ────────────────────────────────────────────────
  function sendTo(q, payload) {
    if (!q) return false
    try {
      if (typeof q.sendData !== 'function') return false
      q.sendData(CH_OUT, payload)
      return true
    } catch (e) { return false }
  }
  function broadcastMotion(source, payload) {
    if (!source) return 0
    var pos = posOf(source) || { x: 0, y: 0, z: 0 }
    var dim = rawDimOf(source)
    var lv = levelOf(source)
    var list = []
    try { if (lv && typeof lv.players === 'function') collectInto(lv.players(), list) } catch (e0) {}
    if (list.length === 0) { try { collectInto(playersOf(source.server), list) } catch (e1) {} }
    var count = 0
    var sentSelf = false
    var i, q, qd, qp, dx, dy, dz
    for (i = 0; i < list.length; i++) {
      q = list[i]
      if (!q) continue
      if (q === source) {
        if (sendTo(q, payload)) { count++; sentSelf = true }
        continue
      }
      qd = rawDimOf(q)
      if (qd !== dim) continue
      qp = posOf(q)
      if (!qp) continue
      dx = qp.x - pos.x; dy = qp.y - pos.y; dz = qp.z - pos.z
      if (dx * dx + dy * dy + dz * dz <= BROADCAST_RADIUS_SQ) {
        if (sendTo(q, payload)) count++
      }
    }
    if (!sentSelf) { if (sendTo(source, payload)) count++ }
    return count
  }

  // ── 상태 ────────────────────────────────────────────────────────
  var G_STATE = {}
  var TICK_N = 0

  function stateOf(uid) {
    var s = G_STATE[uid]
    if (!s) {
      s = {
        guardOn: false, guardStyle: 0, guardStartAt: 0, lastGuardAt: 0, lastGuardSeenAt: 0,
        parryReadyAt: 0, lastParryAt: 0, lastGuardHitAt: 0,
        parryCount: 0, guardHitCount: 0,
        shieldBlocking: false, shieldStartAt: 0,
        lastCombatAt: 0, lastSeenTick: 0
      }
      G_STATE[uid] = s
    }
    return s
  }

  function guardStart(p, now) {
    if (!p) return false
    if (!isRrpg(p)) return false
    var uid = uuidStr(p)
    if (!uid) return false
    var style = styleOfPlayer(p)
    if (!isGuardCapable(style)) return false
    var st = stateOf(uid)
    st.lastGuardSeenAt = now
    if (st.guardOn) {
      if (st.guardStyle === style) return true // 하트비트
      // 무기를 바꿨으면 기존 가드 해제 후 새 가드 시작 (재입력 간격은 새로 잡는다)
      st.guardOn = false
      st.lastGuardAt = 0
      broadcastMotion(p, { act: 'guard', eid: entityIdNum(p), on: 0, style: 0 })
    }
    if (st.lastGuardAt && now - st.lastGuardAt < GUARD_REPRESS_MS) return false
    var wasSheathed = !st.lastCombatAt || (now - st.lastCombatAt) > SHEATHE_DELAY_MS
    st.guardOn = true
    st.guardStyle = style
    st.guardStartAt = now
    st.lastGuardAt = now
    st.lastCombatAt = now
    st.lastGuardSeenAt = now
    broadcastMotion(p, { act: 'guard', eid: entityIdNum(p), on: 1, style: style })
    if (wasSheathed) {
      var pos = posOf(p) || { x: 0, y: 0, z: 0 }
      playCombatSound(p, 'unsheathe', pos.x, pos.y + 1.0, pos.z)
    }
    return true
  }

  function guardStop(p, now) {
    if (!p) return false
    var uid = uuidStr(p)
    if (!uid) return false
    var st = G_STATE[uid]
    if (!st || !st.guardOn) return false
    st.guardOn = false
    st.guardStyle = 0
    st.lastCombatAt = now || Date.now()
    broadcastMotion(p, { act: 'guard', eid: entityIdNum(p), on: 0, style: 0 })
    return true
  }

  function onInput(event) {
    var p = null
    try { p = event.player } catch (e0) {}
    if (!p || !isPlayerLike(p)) return
    if (!isRrpg(p)) return
    var act = ''
    var on = 0
    try {
      var d = event.data
      if (d) {
        try { act = String(d.getString('act') || '') } catch (e1) { act = str(d.act, '') }
        try { on = Number(d.getInt('on')) } catch (e2) { on = Number(d.on) }
      }
    } catch (e3) {}
    if (act !== 'guard') return
    var now = Date.now()
    if (on > 0) {
      try { guardStart(p, now) } catch (eG) { warnOnce('guardStart', eG) }
    } else {
      try { guardStop(p, now) } catch (eS) { warnOnce('guardStop', eS) }
    }
  }

  // ── 피해 처리: 저스트 패링 / 일반 가드 ──────────────────────────
  function stagger(attacker, victim, pos) {
    if (!attacker || attacker === victim) return
    var ax = 0, az = 1
    try {
      var ap = posOf(attacker)
      if (ap && pos) {
        ax = Number(ap.x) - Number(pos.x)
        az = Number(ap.z) - Number(pos.z)
      }
    } catch (e0) {}
    if (SFX_CLS && typeof SFX_CLS.stagger === 'function') {
      try {
        SFX_CLS.stagger(attacker, ax, az, STAGGER_STRENGTH, STAGGER_TICKS)
        return
      } catch (e1) {}
    }
    try {
      if (typeof attacker.knockback === 'function') attacker.knockback(STAGGER_STRENGTH, ax, az)
    } catch (e2) {}
  }

  function onIncomingDamage(event) {
    var victim = null
    try { victim = event.getEntity() } catch (e0) {}
    if (!victim) { try { victim = event.entity } catch (e1) {} }
    if (!victim) return
    if (!isPlayerLike(victim)) return
    if (!isRrpg(victim)) return   // 생활 월드 100% OFF (바닐라 피해 처리 그대로)

    var now = Date.now()
    var uid = uuidStr(victim)
    if (!uid) return
    var st = stateOf(uid)
    var style = styleOfPlayer(victim)

    // 방패 자동 감지 (클라 패킷이 없어도 바닐라 isBlocking 이면 가드로 인정)
    var blocking = false
    try { blocking = !!victim.isBlocking() } catch (eB) {}
    if (blocking && style === STYLES.SHIELD) {
      if (!st.shieldBlocking) {
        st.shieldBlocking = true
        st.shieldStartAt = now
        st.lastCombatAt = now
      }
    } else if (!blocking) {
      st.shieldBlocking = false
      st.shieldStartAt = 0
    }

    var guardActive = false
    var guardStartAt = 0
    if (st.guardOn && isGuardCapable(st.guardStyle)) {
      guardActive = true
      guardStartAt = st.guardStartAt
    }
    if (blocking && style === STYLES.SHIELD) {
      if (!guardActive) { guardActive = true; guardStartAt = st.shieldStartAt }
      else if (st.shieldStartAt > 0 && st.shieldStartAt < guardStartAt) guardStartAt = st.shieldStartAt
    }
    if (!guardActive) return

    // 공격자(엔티티) 없는 피해(낙하·화염·익사·가시 등)는 가드/패링 대상이 아니다
    var src = null
    try { src = event.getSource() } catch (eS0) {}
    if (!src) return
    var attacker = null
    try { attacker = src.getEntity() } catch (eS1) { attacker = null }
    if (!attacker) { try { attacker = src.getDirectEntity() } catch (eS2) { attacker = null } }
    if (!attacker || attacker === victim) return

    var elapsed = now - guardStartAt

    // ── ① 저스트 패링: 가드 시작 220ms 이내 + 패링 쿨타임 경과 ──
    if (elapsed >= 0 && elapsed <= PARRY_WINDOW_MS && now >= (st.parryReadyAt || 0)) {
      try { event.setCanceled(true) } catch (eC) { try { event.setAmount(0) } catch (eA) {} }
      st.parryCount++
      st.lastParryAt = now
      st.parryReadyAt = now + PARRY_CD_MS
      st.lastCombatAt = now
      st.lastGuardHitAt = now
      var pos = posOf(victim) || { x: 0, y: 0, z: 0 }
      var ex = Number(pos.x), ey = Number(pos.y) + 1.15, ez = Number(pos.z)
      var useStyle = st.guardStyle > 0 ? st.guardStyle : style
      broadcastMotion(victim, {
        act: 'parry', eid: entityIdNum(victim), x: ex, y: ey, z: ez,
        yaw: yawOf(victim), style: useStyle, size: 1.9, color: 16765018
      })
      playCombatSound(victim, 'parry', ex, ey, ez)
      stagger(attacker, victim, pos)
      actionBar(victim, '§6✦ 저스트 패링! §7— 완벽하게 막아냈다')
      return
    }

    // ── ② 일반 가드: 피해 65% 경감 (35%만 받음) ──
    var orig = 0
    try { orig = Number(event.getAmount()) } catch (eG) {}
    if (!(orig > 0)) return
    try { event.setAmount(orig * (1 - GUARD_REDUCE)) } catch (eSet) {}
    if (!st.lastGuardHitAt || now - st.lastGuardHitAt >= GUARD_HIT_CD_MS) {
      st.lastGuardHitAt = now
      st.guardHitCount++
      st.lastCombatAt = now
      var pos2 = posOf(victim) || { x: 0, y: 0, z: 0 }
      var gx = Number(pos2.x), gy = Number(pos2.y) + 1.15, gz = Number(pos2.z)
      var useStyle2 = st.guardStyle > 0 ? st.guardStyle : style
      broadcastMotion(victim, {
        act: 'guard_hit', eid: entityIdNum(victim), x: gx, y: gy, z: gz,
        yaw: yawOf(victim), style: useStyle2, color: 9475225
      })
      playCombatSound(victim, 'guard', gx, gy, gz)
      actionBar(victim, '§b가드 §7— 피해 65% 경감')
    }
  }

  // ── 서버 틱: 가드 유효성 · 하트비트 타임아웃 · 상태 정리 ─────────
  function onServerTick(event) {
    var server = null
    try { server = event.server } catch (e0) {}
    if (!server) return
    var now = Date.now()
    TICK_N++
    var players = playersOf(server)
    var i, p, uid, st
    for (i = 0; i < players.length; i++) {
      p = players[i]
      if (!p) continue
      uid = uuidStr(p)
      if (!uid) continue
      st = G_STATE[uid]
      if (!st) continue
      st.lastSeenTick = TICK_N
      if (st.guardOn) {
        var curStyle = styleOfPlayer(p)
        if (!isRrpg(p)) {
          guardStop(p, now)
        } else if (!isGuardCapable(curStyle) || curStyle !== st.guardStyle) {
          guardStop(p, now)
        } else if (now - st.lastGuardSeenAt > GUARD_TIMEOUT_MS) {
          guardStop(p, now)
        }
      }
    }
    if (TICK_N % STATE_CLEANUP_TICKS === 0) {
      var k
      for (k in G_STATE) {
        if (!G_STATE.hasOwnProperty(k)) continue
        if (TICK_N - (G_STATE[k].lastSeenTick || 0) > STATE_CLEANUP_TICKS) {
          try { delete G_STATE[k] } catch (eD) {}
        }
      }
    }
  }

  // ── 등록 ────────────────────────────────────────────────────────
  try {
    if (typeof NetworkEvents !== 'undefined' && NetworkEvents && typeof NetworkEvents.dataReceived === 'function') {
      NetworkEvents.dataReceived(CH_IN, function (event) {
        try { onInput(event) } catch (eIn) { warnOnce('input', eIn) }
      })
    }
  } catch (eRegIn) { warnOnce('regIn', eRegIn) }

  try {
    if (typeof NativeEvents !== 'undefined' && NativeEvents && typeof NativeEvents.onEvent === 'function') {
      NativeEvents.onEvent('net.neoforged.neoforge.event.entity.living.LivingIncomingDamageEvent', function (event) {
        try { onIncomingDamage(event) } catch (eDmg) { warnOnce('damage', eDmg) }
      })
    }
  } catch (eRegDmg) { warnOnce('regDmg', eRegDmg) }

  try {
    if (typeof ServerEvents !== 'undefined' && ServerEvents && typeof ServerEvents.tick === 'function') {
      ServerEvents.tick(function (event) {
        try { onServerTick(event) } catch (eTick) { warnOnce('tick', eTick) }
      })
    }
  } catch (eRegTick) { warnOnce('regTick', eRegTick) }

  var API = {
    VERSION: VERSION,
    CH_IN: CH_IN,
    CH_OUT: CH_OUT,
    PARRY_WINDOW_MS: PARRY_WINDOW_MS,
    GUARD_REPRESS_MS: GUARD_REPRESS_MS,
    PARRY_CD_MS: PARRY_CD_MS,
    GUARD_REDUCE: GUARD_REDUCE,
    GUARD_HIT_CD_MS: GUARD_HIT_CD_MS,
    GUARD_TIMEOUT_MS: GUARD_TIMEOUT_MS,
    BROADCAST_RADIUS: BROADCAST_RADIUS,
    STYLES: STYLES,
    baseStyle: function (id) { return baseStyle(id) },
    styleOfPlayer: function (p) { return styleOfPlayer(p) },
    isGuardCapable: function (style) { return isGuardCapable(style) },
    guardStart: function (p) { return guardStart(p, Date.now()) },
    guardStop: function (p) { return guardStop(p, Date.now()) },
    handleInput: function (event) { onInput(event) },
    handleDamage: function (event) { onIncomingDamage(event) },
    tick: function (event) { onServerTick(event) },
    stateOf: function (p) { return G_STATE[uuidStr(p)] || null },
    resetState: function () { G_STATE = {}; TICK_N = 0; WARNED = {} }
  }
  try {
    var SK = (typeof global !== 'undefined' && global) ? global.RpgSkill : null
    if (SK) SK.combatMotion = API
  } catch (eAttach) { warnOnce('attach', eAttach) }

  console.info(TAG + ' 로드 완료 v1 — 우클릭 가드·저스트 패링(' + PARRY_WINDOW_MS + 'ms) · 일반 가드 ' + Math.round(GUARD_REDUCE * 100) + '% 경감 · RRPG/보스 차원 전용')
})()
