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
//   ④ 회피기 — 스텝: W/A/S/D 방향키 더블탭 · 구르기: 왼쪽 Alt 한 번 (2026-12-24 개편)
//      · 스텝(kind:'step'): 같은 방향키를 STEP_DOUBLE_TAP_MS(270ms) 안에 두 번 톡 → 그 방향으로 즉시 스텝.
//      · 구르기(kind:'roll'): 왼쪽 Alt(GLFW 342) 한 번 누르면 딜레이 없이 즉시 구르기. 방향은 그 순간 누른 방향키 쪽, 무입력이면 앞.
//      · 4방향(0 앞·1 뒤·2 좌·3 우)은 바라보는 yaw 로 벡터를 만든다.
//      · 서버로 `rpg:combat_input` { act:'dodge', kind, dir, dx, dz, dur } 전송 + 로컬 예측 CombatMotionClient.onDodge.
//      · 로컬 추진도 p.setDeltaMovement(new Vec3(...)) — KubeJS 2101 이 3-double 오버로드를 setMotion 으로 개명해 JS 에선 Vec3 인자만 통한다.
//      · `rpg:combat_motion` 의 act:'dodge' / 'dodge_end' 수신 → 모션 재생 + RaksFx.shockRing(스텝 먼지 링 · 구르기 착지 링).
//      · GUI 열림·사망·관전·탑승·생활 월드에서는 발동하지 않는다.
//      · 클라 쿨타임 미러는 도적 패시브('스텝/구르기 재충전 +20%', RpgLevel.cli.state().job==='rogue')를 반영해
//        스텝 833ms · 구르기 1167ms 로 줄인다(서버 RpgCombatMotion_Server · RpgJob.srv.dodgeRechargeBonus 와 동일 값).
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

  // ── 회피기 상수 (서버 RpgCombatMotion_Server_v1.js · Java CombatStyle.java 와 동일 값 — QA 대조) ──
  var ALT_KEY = 342                  // GLFW_KEY_LEFT_ALT (왼쪽 Alt)
  var KEY_W = 87, KEY_A = 65, KEY_S = 83, KEY_D = 68
  var STEP_DURATION_MS = 260
  var STEP_SPEED = 0.82
  var STEP_IFRAME_MS = 260
  var STEP_COOLDOWN_MS = 1000
  var ROLL_DURATION_MS = 420
  var ROLL_SPEED = 1.03
  var ROLL_IFRAME_MS = 350
  var ROLL_COOLDOWN_MS = 1400
  var ROGUE_DODGE_RECHARGE = 0.20    // 도적 패시브 — 스텝/구르기 재충전 +20% (공유 쿨 ÷ 1.2)
  var STEP_DOUBLE_TAP_MS = 270       // WASD 같은 방향키 더블탭 인정 시간 (약 250~280ms)
  var STEP_KEYS = ['up', 'down', 'left', 'right']   // 인덱스 = dir(0 앞·1 뒤·2 좌·3 우)
  var DODGE_UPGRADE_WINDOW_MS = 320  // 스텝 직후 구르기 입력은 공유 쿨타임을 무시하고 승격(서버 onDodge 와 동일)
  var DODGE_STEP_COLOR = 13163752    // 0xC8DCE8 연한 하늘빛 먼지
  var DODGE_ROLL_COLOR = 14207920    // 0xD8CBB0 따뜻한 먼지
  // 서버 setDeltaMovement 만으로는 1.21.1 클라이언트 로컬 이동이 갱신되지 않아(실기 이동 0블록),
  // 클라이언트가 같은 (1-진행도)^2 곡선으로 직접 추진한다. 지상 마찰(0.546)을 매 틱 덮어쓰므로
  // 기본 속도에 1.15배를 곱해 실제 체감 거리 스텝 ~2.1블록 · 구르기 ~3.9블록을 만든다.
  var LOCAL_MOVE_SCALE = 1.15
  var InputConstantsCls = null
  try { InputConstantsCls = Java.loadClass('com.mojang.blaze3d.platform.InputConstants') } catch (eIc) { InputConstantsCls = null }
  var Vec3Cls = null
  try { Vec3Cls = Java.loadClass('net.minecraft.world.phys.Vec3') } catch (eV3) { Vec3Cls = null }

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
    'kubejs:novice_wooden_sword': 1,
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
  // 무기군(wk) — 서버 RpgWeaponFx_Server_v1.js 의 cmWeaponClass 와 같은 기본값(패킷에 wk 가 없을 때 폴백)
  //   0 한손검 · 1 대검 · 2 단검/쌍도 · 3 창/도끼창 · 4 둔기/망치 · 5 지팡이
  function defaultWkForStyle(style) {
    if (style === 1) return 1
    if (style === 2 || style === 3) return 2
    if (style === 13) return 3
    if (style === 5 || style === 6 || style === 8 || style === 9 || style === 10 || style === 11) return 5
    return 0
  }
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
  // 회피기 입력 상태 — 왼쪽 Alt(구르기 즉발) · WASD 더블탭(스텝)
  var dodgeAltPrevDown = false
  var stepPrevDown = { up: false, down: false, left: false, right: false }
  var stepLastTapMs = { up: -999999, down: -999999, left: -999999, right: -999999 }
  var dodgeSentAt = 0
  var dodgeSentKind = ''
  var dodgeSentCd = 0            // 그 회피를 쓰기 시작한 시점의 공유 쿨타임(ms) — 도적 패시브 반영 값으로 고정(서버 st.dodgeCooldownMs 와 같음)
  // 클라이언트 로컬 회피 추진 상태 (ms 시계 · LocalPlayer 전용)
  var localMoveActive = false
  var localMoveStartMs = 0
  var localMoveDurMs = 0
  var localMoveSpeed = 0
  var localMoveDx = 0
  var localMoveDz = 0
  var localMoveKind = ''
  var localMoveTicks = 0
  // 로컬 예측 모션과 서버 브로드캐스트 에코 중복 방지 (지연이 90ms 넘어도 모션이 처음부터 다시 시작되지 않게)
  var localPredAt = 0
  var localPredKind = -1
  var localPredDir = -1

  function resetLocalDodgeMove() {
    localMoveActive = false
    localMoveStartMs = 0
    localMoveDurMs = 0
    localMoveSpeed = 0
    localMoveDx = 0
    localMoveDz = 0
    localMoveKind = ''
  }

  function resetDodgeInput() {
    dodgeAltPrevDown = false
    stepPrevDown.up = false; stepPrevDown.down = false; stepPrevDown.left = false; stepPrevDown.right = false
    stepLastTapMs.up = -999999; stepLastTapMs.down = -999999; stepLastTapMs.left = -999999; stepLastTapMs.right = -999999
    dodgeSentAt = 0
    dodgeSentKind = ''
    dodgeSentCd = 0
    localPredAt = 0
    localPredKind = -1
    localPredDir = -1
    resetLocalDodgeMove()
  }
  /** GUI·사망·관전·탑승·생활 월드 — 지금 눌려 있는 키를 '이미 처리됨'으로 삼켜, 풀리거나 돌아왔을 때 뒤늦게 발동하지 않게 한다. */
  function swallowDodgeInput() {
    dodgeAltPrevDown = true
    stepPrevDown.up = true; stepPrevDown.down = true; stepPrevDown.left = true; stepPrevDown.right = true
    stepLastTapMs.up = -999999; stepLastTapMs.down = -999999; stepLastTapMs.left = -999999; stepLastTapMs.right = -999999
  }

  function clearAll() {
    guardSent = false
    guardStyleSent = 0
    guardSentAt = 0
    resetDodgeInput()
    try { if (CombatMotion && typeof CombatMotion.clear === 'function') CombatMotion.clear() } catch (e0) {}
  }

  // ── 회피기 입력 — 왼쪽 Alt · WASD ───────────────────────────────
  function glfwKeyDown(code) {
    if (!InputConstantsCls) return false
    try {
      var h = mc.getWindow().getWindow()
      return !!InputConstantsCls.isKeyDown(h, code)
    } catch (e) { return false }
  }
  function optionKeyDown(name, glfwCode) {
    try {
      var k = mc.options ? mc.options[name] : null
      if (k && typeof k.isDown === 'function') return !!k.isDown()
    } catch (e0) {}
    return glfwKeyDown(glfwCode)
  }
  function readMoveKeys() {
    return {
      up: optionKeyDown('keyUp', KEY_W),
      down: optionKeyDown('keyDown', KEY_S),
      left: optionKeyDown('keyLeft', KEY_A),
      right: optionKeyDown('keyRight', KEY_D)
    }
  }
  function yawOfPlayer(pl) {
    var yaw = NaN
    try { if (pl && typeof pl.getYRot === 'function') yaw = Number(pl.getYRot()) } catch (e0) {}
    if (!isFinite(yaw)) { try { if (pl && pl.yRot !== undefined && pl.yRot !== null && typeof pl.yRot !== 'function') yaw = Number(pl.yRot) } catch (e1) {} }
    if (!isFinite(yaw)) { try { if (pl && typeof pl.getYaw === 'function') yaw = Number(pl.getYaw()) } catch (e2) {} }
    return isFinite(yaw) ? yaw : 0
  }
  /** WASD 입력 → 4방향 코드(0 앞·1 뒤·2 좌·3 우). 무입력은 앞. */
  function resolveDodgeDirCode(up, down, left, right) {
    var f = (up ? 1 : 0) - (down ? 1 : 0)
    var s = (right ? 1 : 0) - (left ? 1 : 0)
    if (f === 0 && s === 0) return 0
    if (Math.abs(f) >= Math.abs(s)) return f > 0 ? 0 : 1
    return s > 0 ? 3 : 2
  }
  /** dir 코드 + yaw → 단위 방향 벡터(dx, dz). */
  function dirVecFor(dirRaw, yawDeg) {
    var dir = ((Math.floor(Number(dirRaw)) % 4) + 4) % 4
    var rad = Number(yawDeg || 0) * Math.PI / 180
    var fx = -Math.sin(rad)
    var fz = Math.cos(rad)
    var dx = fx, dz = fz
    if (dir === 1) { dx = -fx; dz = -fz }
    else if (dir === 2) { dx = fz; dz = -fx }
    else if (dir === 3) { dx = -fz; dz = fx }
    return { dir: dir, dx: dx, dz: dz }
  }
  /** WASD 입력 + yaw → 4방향(dir 0 앞·1 뒤·2 좌·3 우)과 단위 방향 벡터(dx, dz). 무입력은 앞. */
  function resolveDodgeDir(up, down, left, right, yawDeg) {
    return dirVecFor(resolveDodgeDirCode(up, down, left, right), yawDeg)
  }
  /** 읽기 전용 — 지금 공유 회피 쿨타임 상태(스텝·구르기 공용). HUD 아이콘(RpgHud_Client_v1)이 그대로 읽는다.
   *  · active   : 공유 쿨타임 진행 중(둘 다 잠김 — 단, 스텝 직후 320ms 승격 창에는 rollReady=true)
   *  · kind     : 그 쿨타임을 시작한 회피('step'|'roll') · startedAt / cdMs / remainMs / progress(0→1 경과 비율)
   *  · stepCdMs / rollCdMs : 도적 패시브(+20%) 반영한 각 회피의 총 쿨타임 */
  function getDodgeCooldown(nowRaw) {
    var now = (nowRaw === undefined || nowRaw === null) ? Date.now() : Number(nowRaw)
    if (!isFinite(now)) now = Date.now()
    var bonus = dodgeRechargeBonus()
    var stepCd = dodgeCooldownOf('step', bonus)
    var rollCd = dodgeCooldownOf('roll', bonus)
    var kind = dodgeSentKind
    var total = 0
    var elapsed = 0
    var remain = 0
    var active = false
    var progress = 1
    var upgrade = false
    if (dodgeSentAt > 0 && kind) {
      total = dodgeSentCd > 0 ? dodgeSentCd : dodgeCooldownOf(kind, bonus)
      elapsed = now - dodgeSentAt
      if (elapsed < 0) elapsed = 0
      remain = total - elapsed
      if (remain < 0) remain = 0
      active = remain > 0
      progress = total > 0 ? elapsed / total : 1
      if (progress < 0) progress = 0
      if (progress > 1) progress = 1
      upgrade = active && kind === 'step' && elapsed <= DODGE_UPGRADE_WINDOW_MS
    }
    return {
      active: active,
      kind: active ? kind : '',
      startedAt: dodgeSentAt,
      cdMs: total,
      remainMs: remain,
      remainSec: remain / 1000,
      elapsedMs: active ? elapsed : 0,
      progress: progress,
      stepCdMs: stepCd,
      rollCdMs: rollCd,
      rogueBonus: bonus,
      upgradeOpen: upgrade,
      stepReady: !active,
      rollReady: !active || upgrade
    }
  }
  /** 도적 패시브 — 클라의 마지막 rpg:state 직업(RpgLevel.cli.state().job)이 rogue 면 +0.20. */
  function selfJobId() {
    try {
      var RL = (typeof global !== 'undefined' && global) ? global.RpgLevel : null
      if (RL && RL.cli && typeof RL.cli.state === 'function') {
        var st = RL.cli.state()
        if (st && st.job) return String(st.job)
      }
    } catch (e0) {}
    return ''
  }
  function dodgeRechargeBonus() {
    return selfJobId() === 'rogue' ? ROGUE_DODGE_RECHARGE : 0
  }
  function dodgeCooldownOf(kind, bonusRaw) {
    var base = String(kind) === 'roll' ? ROLL_COOLDOWN_MS : STEP_COOLDOWN_MS
    var b = (bonusRaw === undefined || bonusRaw === null) ? dodgeRechargeBonus() : Number(bonusRaw)
    if (!isFinite(b) || b <= 0) return base
    return Math.round(base / (1 + b))
  }
  function canSendDodge(kind, now) {
    if (!dodgeSentAt) return true
    var el = now - dodgeSentAt
    if (kind === 'roll' && dodgeSentKind === 'step' && el >= 0 && el <= DODGE_UPGRADE_WINDOW_MS) return true
    var cd = dodgeCooldownOf(dodgeSentKind)
    return el >= cd
  }
  function startLocalDodgeMove(kind, dirObj, dur, now) {
    localMoveActive = true
    localMoveStartMs = now
    localMoveDurMs = dur
    localMoveSpeed = (kind === 'roll' ? ROLL_SPEED : STEP_SPEED) * LOCAL_MOVE_SCALE
    localMoveDx = Number(dirObj.dx) || 0
    localMoveDz = Number(dirObj.dz) || 0
    localMoveKind = kind === 'roll' ? 'roll' : 'step'
    localMoveTicks = 0
  }
  /** 매 클라 틱: 스텝 260ms · 구르기 420ms 동안 (1-진행도)^2 곡선으로 LocalPlayer 를 직접 민다.
   *  y 속도는 보존해 바닥에 붙어 미끄러지고 점프 중이면 공중에서도 그대로 이동한다. */
  function tickLocalDodgeMove(pl, now, blocked) {
    if (!localMoveActive) return
    if (!pl || blocked) { resetLocalDodgeMove(); return }
    var el = now - localMoveStartMs
    if (el < 0) el = 0
    if (el >= localMoveDurMs) { resetLocalDodgeMove(); return }
    var pr = el / localMoveDurMs
    var env = (1 - pr) * (1 - pr)
    var curY = 0
    try {
      var v = pl.getDeltaMovement()
      if (v) {
        var y = NaN
        try { y = Number(v.y) } catch (eY0) { y = NaN }
        if (!isFinite(y)) { try { if (typeof v.y === 'function') y = Number(v.y()) } catch (eY1) {} }
        if (isFinite(y)) curY = y
      }
    } catch (eY) { curY = 0 }
    try {
      var vx = localMoveDx * localMoveSpeed * env
      var vz = localMoveDz * localMoveSpeed * env
      if (Vec3Cls && typeof pl.setDeltaMovement === 'function') {
        // KubeJS 2101: 3-double setDeltaMovement 은 setMotion 으로 개명돼 JS 에 안 보인다 → Vec3 인자로 호출
        pl.setDeltaMovement(new Vec3Cls(vx, curY, vz))
        try { pl.hasImpulse = true } catch (eI) {}
        localMoveTicks++
      } else if (typeof pl.setMotion === 'function') {
        pl.setMotion(vx, curY, vz)
        try { pl.hasImpulse = true } catch (eI) {}
        localMoveTicks++
      } else {
        resetLocalDodgeMove()
      }
    } catch (eMove) {
      logOnce('localDodgeMove', eMove)
      resetLocalDodgeMove()
    }
  }
  function sendDodge(pl, kind, now, forcedDir) {
    if (!canSendDodge(kind, now)) return false
    var yaw = yawOfPlayer(pl)
    var dirCode
    if (forcedDir !== undefined && forcedDir !== null) {
      dirCode = Math.floor(Number(forcedDir))
    } else {
      var mv = readMoveKeys()
      dirCode = resolveDodgeDirCode(mv.up, mv.down, mv.left, mv.right)
    }
    var r = dirVecFor(dirCode, yaw)
    var dur = kind === 'roll' ? ROLL_DURATION_MS : STEP_DURATION_MS
    var kindNum = kind === 'roll' ? 1 : 0
    var sent = false
    try {
      if (pl && typeof pl.sendData === 'function') {
        pl.sendData(CH_IN, { act: 'dodge', kind: kind, dir: r.dir, dx: r.dx, dz: r.dz, dur: dur })
        sent = true
      }
    } catch (e) { logOnce('sendDodge', e) }
    if (!sent) return false
    dodgeSentAt = now
    dodgeSentKind = kind
    dodgeSentCd = dodgeCooldownOf(kind)
    localPredAt = now
    localPredKind = kindNum
    localPredDir = r.dir
    startLocalDodgeMove(kind, r, dur, now)
    try { if (CombatMotion && typeof CombatMotion.onDodge === 'function') CombatMotion.onDodge(selfId(), kindNum, r.dir, dur) } catch (e0) {}
    return true
  }
  function tickDodgeInput(pl, screenOpen, deadOrSpec) {
    var now = Date.now()
    // GUI·사망·관전·탑승 중에는 누름 상태를 삼켜서, 닫은 뒤 계속 눌려 있던 키가 뒤늦게 발동하지 않게 한다
    if (screenOpen || deadOrSpec) { swallowDodgeInput(); return }
    // ① 왼쪽 Alt 한 번 → 딜레이 없이 즉시 구르기 (누른 그 틱 바로 · 그 순간 누른 방향키 쪽, 무입력이면 앞)
    var altDown = glfwKeyDown(ALT_KEY)
    if (altDown && !dodgeAltPrevDown) {
      dodgeAltPrevDown = true
      var mvR = readMoveKeys()
      var rollDir = resolveDodgeDirCode(mvR.up, mvR.down, mvR.left, mvR.right)
      sendDodge(pl, 'roll', now, rollDir)
    } else if (!altDown && dodgeAltPrevDown) {
      dodgeAltPrevDown = false
    }
    // ② W/A/S/D 같은 방향키를 STEP_DOUBLE_TAP_MS 안에 두 번 톡 → 그 방향으로 스텝 (키마다 dir 0~3)
    var mv = readMoveKeys()
    var i, key, kd
    for (i = 0; i < STEP_KEYS.length; i++) {
      key = STEP_KEYS[i]
      kd = !!mv[key]
      if (kd && !stepPrevDown[key]) {
        if ((now - stepLastTapMs[key]) <= STEP_DOUBLE_TAP_MS) {
          stepLastTapMs[key] = -999999
          sendDodge(pl, 'step', now, i)
        } else {
          stepLastTapMs[key] = now
        }
      }
      stepPrevDown[key] = kd
    }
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
        swallowDodgeInput()
        resetLocalDodgeMove()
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
      try { if (!deadOrSpec && typeof pl.isPassenger === 'function') deadOrSpec = !!pl.isPassenger() } catch (ePa) {}
      // 회피기 입력 — 왼쪽 Alt (가드 가능 장비와 무관하게 누구나)
      try { tickDodgeInput(pl, screenOpen, deadOrSpec) } catch (eDg) { logOnce('dodgeTick', eDg) }
      // 로컬 회피 추진 — 서버 응답과 무관하게 시작 틱부터 직접 민다
      try { tickLocalDodgeMove(pl, Date.now(), screenOpen || deadOrSpec) } catch (eLm) { logOnce('localMoveTick', eLm) }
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

  function fStr(d, key, def) {
    try { var v = d.getString(key); if (v !== undefined && v !== null) { var s = String(v); if (s && s !== 'undefined' && s !== 'null') return s } } catch (e0) {}
    try { var w = d[key]; if (w !== undefined && w !== null) return String(w) } catch (e1) {}
    return def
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

      if (act === 'dodge') {
        var dkind = fStr(d, 'kind', 'step')
        var ddir = fNum(d, 'dir', 0)
        var ddur = fNum(d, 'dur', STEP_DURATION_MS)
        var kindNum = dkind === 'roll' ? 1 : 0
        // 내 캐릭터면 방금 로컬 예측으로 이미 같은 모션을 시작했다 — 서버 에코로 처음부터 다시 시작하지 않는다.
        var echoDup = false
        try {
          echoDup = eid === selfId() && localPredAt > 0 && (Date.now() - localPredAt) <= 500 && localPredKind === kindNum && localPredDir === ddir
        } catch (eEcho) { echoDup = false }
        if (!echoDup) {
          try { if (CombatMotion && typeof CombatMotion.onDodge === 'function') CombatMotion.onDodge(eid, kindNum, ddir, ddur) } catch (eDg0) {}
        }
        if (RaksFx) {
          var dqx = fNum(d, 'x', 0), dqy = fNum(d, 'y', 0) + 0.05, dqz = fNum(d, 'z', 0)
          try {
            if (typeof RaksFx.shockRing === 'function') {
              if (kindNum === 1) {
                // 구르기 시작 — 낮은 출발 먼지 링 (착지 링은 dodge_end 에서)
                RaksFx.shockRing(dqx, dqy, dqz, 0.60, 180, 0, DODGE_ROLL_COLOR)
              } else {
                // 스텝 — 미세한 발밑 먼지 링 2겹(잔상 느낌)
                RaksFx.shockRing(dqx, dqy, dqz, 0.45, 200, 0, DODGE_STEP_COLOR)
                RaksFx.shockRing(dqx, dqy, dqz, 0.78, 240, 55, DODGE_STEP_COLOR)
              }
            }
            fxCount++
          } catch (eDgFx) { logOnce('dodgeFx', eDgFx) }
        }
        return
      }

      if (act === 'dodge_end') {
        var ekind = fStr(d, 'kind', 'roll')
        if (RaksFx && ekind === 'roll') {
          var dtx = fNum(d, 'x', 0), dty = fNum(d, 'y', 0) + 0.05, dtz = fNum(d, 'z', 0)
          try {
            if (typeof RaksFx.shockRing === 'function') {
              // 구르기 착지 충격파 링
              RaksFx.shockRing(dtx, dty, dtz, 1.25, 300, 0, DODGE_ROLL_COLOR)
              fxCount++
            }
          } catch (eDeFx) { logOnce('dodgeEndFx', eDeFx) }
        }
        return
      }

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
          var wk = fNum(d, 'wk', defaultWkForStyle(style))
          try {
            if (typeof RaksFx.slashArc === 'function') {
              // wk(무기군)까지 넘기는 13인자 오버로드 — 무기군별 아크 모양·색상·부가 요소가 달라진다
              RaksFx.slashArc(sx, sy, sz, yaw, pitch, tilt, radius, sweep, dir, dur, 0, color, wk)
              if (style === 2 && stage === 3 && typeof RaksFx.slashArc === 'function') {
                // 쌍수 X자 피니시 — 반대 대각 두 번째 참격
                RaksFx.slashArc(sx, sy, sz, yaw, pitch, -tilt, radius, sweep, -dir, dur, 18, WHITE_GOLD, wk)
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
    DODGE_KEY: ALT_KEY,
    STEP_DURATION_MS: STEP_DURATION_MS,
    STEP_SPEED: STEP_SPEED,
    STEP_IFRAME_MS: STEP_IFRAME_MS,
    STEP_COOLDOWN_MS: STEP_COOLDOWN_MS,
    ROLL_DURATION_MS: ROLL_DURATION_MS,
    ROLL_SPEED: ROLL_SPEED,
    ROLL_IFRAME_MS: ROLL_IFRAME_MS,
    ROLL_COOLDOWN_MS: ROLL_COOLDOWN_MS,
    ROGUE_DODGE_RECHARGE: ROGUE_DODGE_RECHARGE,
    STEP_DOUBLE_TAP_MS: STEP_DOUBLE_TAP_MS,
    DODGE_UPGRADE_WINDOW_MS: DODGE_UPGRADE_WINDOW_MS,
    LOCAL_MOVE_SCALE: LOCAL_MOVE_SCALE,
    selfJobId: function () { return selfJobId() },
    dodgeCooldownOf: function (kind, bonus) { return dodgeCooldownOf(kind, bonus) },
    resolveDodgeDir: function (up, down, left, right, yaw) { return resolveDodgeDir(up, down, left, right, yaw) },
    dodgeSent: function () { return { at: dodgeSentAt, kind: dodgeSentKind, cd: dodgeSentCd } },
    getDodgeCooldown: function (now) { return getDodgeCooldown(now) },
    localMove: function () { return { active: localMoveActive, kind: localMoveKind, startAt: localMoveStartMs, durMs: localMoveDurMs, speed: localMoveSpeed, dx: localMoveDx, dz: localMoveDz, ticks: localMoveTicks } },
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

  console.info(TAG + '로드 완료 v1 — rpg:combat_motion 수신 → 3D 참격·패링·가드·회피 모션 · 우클릭 가드 입력 · 회피(WASD 더블탭 스텝 · 왼쪽 Alt 즉발 구르기)(' + CH_IN + ')')
})()
