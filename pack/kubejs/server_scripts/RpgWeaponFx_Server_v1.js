// kubejs/server_scripts/RpgWeaponFx_Server_v1.js
// ⚔️ RRPG 무기 평타 이펙트 — 서버 (v1 · 2026-12-22)
//
// ── 무엇을 하나 ──────────────────────────────────────────────────
//   RRPG 차원(kubejs:rrpg)에서 플레이어가 무기를 휘두를 때(좌클릭 스윙)와 활을 쏠 때,
//   원신풍 DustParticleOptions 그라데이션 + 바닐라 ParticleTypes 로 무기·직업·원소별
//   평타 스윙/적중 이펙트를 띄운다. 생활 월드(minecraft:overworld)에서는 아무것도 띄우지 않는다.
//
//   ※ 2026-12-24 독자 전투 전환 — Better Combat / Combat Roll / Player Animation Lib 3종 제거.
//     평타 스윙은 바닐라 좌클릭(ServerboundSwingPacket → Player.swinging)으로 감지한다:
//       ① (주) 클라 RpgWeaponFx_Client_v1.js → rpg:weapon_fx { act:'swing' } → onSwingPacket → fireSwing
//       ② (폴백) 서버 틱에서 Player.swinging/swingTime 변화 → tickPlayer → fireSwing
//     둘 다 같은 fireSwing() 을 타고 180ms 쿨타임(SWING_CD_MS)으로 중복 발동을 막는다.
//   ※ 2026-12-24 독자 3D 참격 전환 — 스윙·적중에 바닐라 Dust 파티클을 뿌리지 않고,
//     rpg:combat_motion { act:'swing' | 'hit' } 패킷을 주변 48블록 플레이어에게 브로드캐스트한다.
//     클라(RpgCombatMotion_Client_v1.js)는 RaksFx 고해상도 3D 참격 이미지(참격 아크·히트 플래시·충격파 링·
//     크리티컬 스파크)와 raks_mobs 독자 무기 모션(CombatMotionClient)을 띄운다. (활 발사·화살 궤적은 기존 유지)
//
//   · 스윙(1→2→3타 콤보): 전방 호형 초승달 참격 + 백색 코어 + 짧은 바람/별빛 잔상 + 경쾌한 스윙음
//       1타 = 왼쪽 위→오른쪽 아래 사선 / 2타 = 오른쪽 위→왼쪽 아래 역사선
//       3타 피니시 = 회전 참격(2π) 또는 X자 교차 참격 (직업·무기 형태에 따라)
//     - 도적  : 마젠타-진홍-보라 빠른 사선/X자 참격 (3타 X자)
//     - 법사  : 무기 원소(불/얼음/번개/물/풀/바람/바위/심연/벚꽃/천공) 색 원소 구체 파동 + 별빛 스윙
//     - 도사  : 비취-옥색-금빛 부채꼴/꽃잎·부적 잔상 (부적검은 X자, 부채·주술봉·신장대는 회전)
//     - 전사  : 황금-호박 묵직한 넓은 호형 참격 (기존 kubejs:warrior_sword 포함)
//     - 궁수  : 활은 근접 스윙 없음 — 발사 순간 에메랄드-청록 발사구 섬광 + 비행 화살 깃털/바람 궤적
//   · 적중 순간(AttackEntityEvent): 대상 위치에 직업/원소 시그니처 스파크 링(확산 링 + 백색 코어
//     + 4방향 스파크). RpgSkillFx_Server_v1.js 의 일반 타격 참격 스파크(피해 확정 시 110ms 쿨타임)와
//     역할을 나눠 — 이 파일은 "직접 공격 순간"에만 220ms 쿨타임으로 가볍게 링만 얹는다(중복 폭주 방지).
//
// ── 안전 · 성능 가드 ─────────────────────────────────────────────
//   · RRPG 차원(kubejs:rrpg)에서만 동작 — 생활 월드에서는 파티클·소리 없음.
//   · 1회 스윙당 파티클 상한 MAX_PARTICLES_PER_SWING(36) · 적중 링 24 · 활 발사 28 · 화살 궤적은
//     틱당 36 / 화살당 4 / 추적 최대 32자루 — spend() 예산으로 강제한다.
//   · 스윙 쿨타임 180ms · 콤보 유지 1100ms(초과 시 1타부터).
//   · DustParticleOptions / org.joml.Vector3f 로딩 실패 시 try/catch 로 바닐라 파티클 폴백.
//   · 반경 24블록 안 RRPG 플레이어에게만 파티클 전송(ServerLevel.players() 가 없으면 기존 sendParticles 폴백).
//   · sin/cos 안전 가드(sinSafe/cosSafe)로 NaN 좌표 차단.
//   · Rhino 규칙: var 만 · 화살표 함수/템플릿 금지 · 블록 안 var 금지 · global 새 키 대입 없음 ·
//     event.cancel() 없음.
(function () {
  'use strict'

  var TAG = '[RPG무기FX]'
  var VERSION = 1
  var DIM = 'kubejs:rrpg'

  // ── 성능 가드 상수 ───────────────────────────────────────────────
  var MAX_PARTICLES_PER_SWING = 36
  var MAX_PARTICLES_PER_HIT = 24
  var MAX_PARTICLES_PER_SHOT = 28
  var MAX_ARROW_TICK_PARTICLES = 36
  var MAX_ARROW_PER_TICK = 4
  var MAX_ARROWS_TRACKED = 32
  var SWING_CD_MS = 180
  var HIT_CD_MS = 220
  var COMBO_RESET_MS = 1100
  // 2026-12-24 공속 쿨다운 — 툴팁 공격 속도(RpgGearStats.attackSpeedOf)와 1:1 · 1000/attackSpeed ms(50ms 틱 정렬)
  var DEFAULT_ATTACK_INTERVAL_MS = 650
  var ATTACK_TICK_MS = 50
  var VFX_RADIUS = 24
  // 시선 상하각(pitch) 반영 — 전방 거리(fwd)에 비례해 아크/찌르기 높이를 기울이는 배율
  var PITCH_TILT = 0.85
  var CUR_VY = 0
  var CUR_FLOOR = -64
  var ARROW_TRAIL_EVERY = 2
  var ARROW_MAX_AGE_TICKS = 100
  var SWEEP_TICKS = 600

  var PARTICLE_CAP = MAX_PARTICLES_PER_SWING
  var PARTICLE_USED = 0
  var SEED = 4242
  var RNG = 987654321
  var WARNED = {}

  // ── 공속 쿨다운 · 공격 속성 보정 (2026-12-24) ───────────────────
  //   · 쿨다운(ms) = 1000 / attackSpeed(툴팁 표기 값) — RpgGearStats.attackIntervalMs 와 같은 식(50ms 틱 정렬).
  //   · 광클/홀드해도 이 간격이 차기 전에는 다음 스윙(참격 FX·콤보)·타격(피해)이 절대 발동하지 않는다.
  //     클라(RpgWeaponFx_Client_v1.js)가 InteractionKeyMappingTriggered 취소로 1차 차단하고,
  //     서버(RpgWeaponFx_Server_v1.js)가 패킷 폴백 경로(fireSwing)와 AttackEntityEvent 취소로 2차 차단한다.
  //   · 간격이 차면 그 순간 풀 스윙(참격 FX + 1인칭 모션)과 100% 풀 피해가 함께 들어간다.
  //   · 바닐라 ATTACK_SPEED 속성이 표 값보다 느린 무기(철퇴 0.6→1.0 · 삼지창 1.1→1.25)는
  //     raks:rpg_aspd 모디파이어로 속성을 툴팁 값까지 올려, 바닐라 공격 충전(20/attackSpeed 틱)이
  //     쿨다운과 같은 시점에 차서 피해가 깎이지 않게 한다(빠른 경우엔 내리지 않는다).
  function gsShared() {
    try { if (typeof global !== 'undefined' && global && global.RpgGearStats) return global.RpgGearStats } catch (e0) {}
    return null
  }
  function attackSpeedOfItem(itemId) {
    if (!itemId) return 0
    var G = gsShared()
    try {
      if (G && typeof G.attackSpeedOf === 'function') {
        var v = Number(G.attackSpeedOf(itemId, null)) || 0
        if (v > 0) return v
      }
    } catch (e1) {}
    return 0
  }
  function attackIntervalOfItem(itemId) {
    if (!itemId) return 0
    var G = gsShared()
    try {
      if (G && typeof G.attackIntervalMs === 'function') {
        var v = Number(G.attackIntervalMs(itemId, null)) || 0
        if (v > 0) return v
      }
    } catch (e1) {}
    var sp = attackSpeedOfItem(itemId)
    if (sp > 0) return Math.ceil((1000 / sp) / ATTACK_TICK_MS) * ATTACK_TICK_MS
    return 0
  }
  /** 근접 평타 쿨다운 대상 — 활·석궁(원거리)·비무기(도구 등)는 제외. */
  function meleeCooldownStyle(p) {
    var st = 0
    try { st = cmStyleOf(p) } catch (e0) { st = 0 }
    if (st === 0 || st === 12) return 0
    return st
  }
  function meleeIntervalMs(p, itemId) {
    if (!meleeCooldownStyle(p)) return SWING_CD_MS
    var iv = attackIntervalOfItem(itemId)
    if (iv > 0) return iv
    return DEFAULT_ATTACK_INTERVAL_MS
  }
  var AttributesCls = loadClass('net.minecraft.world.entity.ai.attributes.Attributes')
  var OperationCls = loadClass('net.minecraft.world.entity.ai.attributes.AttributeModifier$Operation')
  var ResourceLocationCls = loadClass('net.minecraft.resources.ResourceLocation')
  var OP_ADD = OperationCls ? OperationCls.ADD_VALUE : null
  var SPD_MOD_RL = null
  try {
    if (ResourceLocationCls) SPD_MOD_RL = ResourceLocationCls.parse('raks:rpg_aspd')
  } catch (eRl1) {
    try { if (ResourceLocationCls) SPD_MOD_RL = ResourceLocationCls.fromNamespaceAndPath('raks', 'rpg_aspd') } catch (eRl2) {}
  }
  var SPD_MOD_STATE = {}

  function clearAttackSpeedMod(p) {
    var uid = ''
    try { uid = uuidStr(p) } catch (e0) {}
    if (!uid || !SPD_MOD_STATE[uid]) return
    delete SPD_MOD_STATE[uid]
    try {
      if (!AttributesCls || !SPD_MOD_RL) return
      var inst = p.getAttribute(AttributesCls.ATTACK_SPEED)
      if (inst) inst.removeModifier(SPD_MOD_RL)
    } catch (e1) {}
  }

  function enforceAttackSpeed(p, itemId) {
    try {
      if (!AttributesCls || !OP_ADD || !SPD_MOD_RL) return
      var uid = uuidStr(p)
      if (!uid) return
      var holder = AttributesCls.ATTACK_SPEED
      if (!holder) return
      var inst = null
      try { inst = p.getAttribute(holder) } catch (e0) { inst = null }
      if (!inst) return
      var cur = Number(inst.getValue())
      if (!isFinite(cur)) return
      var prev = SPD_MOD_STATE[uid]
      var prevAmt = prev ? Number(prev.amount) || 0 : 0
      var base = cur - prevAmt
      var target = meleeCooldownStyle(p) ? attackSpeedOfItem(itemId) : 0
      var sig = (itemId || '') + '|' + (Math.round(base * 1000) / 1000) + '|' + target
      if (prev && prev.sig === sig) return
      var need = 0
      if (target > 0 && base < target - 0.001) need = Math.round((target - base) * 1000) / 1000
      try { inst.removeModifier(SPD_MOD_RL) } catch (eRem) {}
      if (need > 0) {
        var added = false
        try {
          var AM = loadClass('net.minecraft.world.entity.ai.attributes.AttributeModifier')
          if (AM) { inst.addTransientModifier(new AM(SPD_MOD_RL, need, OP_ADD)); added = true }
        } catch (e1) {}
        if (!added) {
          try { p.modifyAttribute(holder, SPD_MOD_RL, need, OP_ADD); added = true } catch (e2) {}
        }
        if (!added) need = 0
      }
      SPD_MOD_STATE[uid] = { sig: sig, amount: need }
    } catch (e) { warnOnce('enforceAspd', e) }
  }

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
  var PER_PLAYER_PARTICLE_OK = true

  // ── 색 팔레트 (0~1 RGB · RpgSkillFx_Server_v1.js 와 같은 원신풍 톤) ──
  var PAL = {
    white: [0.98, 1.0, 1.0],
    whiteHot: [1.0, 0.97, 0.83],
    gold: [1.0, 0.78, 0.30],
    amber: [1.0, 0.55, 0.15],
    paleGold: [1.0, 0.93, 0.69],
    starGold: [1.0, 0.90, 0.55],
    crimson: [0.91, 0.13, 0.24],
    magenta: [1.0, 0.24, 0.78],
    violet: [0.64, 0.38, 1.0],
    violetDeep: [0.43, 0.24, 0.80],
    abyss: [0.42, 0.10, 0.62],
    shadow: [0.30, 0.22, 0.50],
    emerald: [0.18, 0.90, 0.66],
    teal: [0.10, 0.78, 0.82],
    mint: [0.72, 1.0, 0.88],
    jade: [0.40, 0.90, 0.78],
    cyan: [0.50, 0.94, 1.0],
    leaf: [0.49, 1.0, 0.42],
    petal: [1.0, 0.76, 0.84],
    sakura: [1.0, 0.62, 0.78],
    pyroRed: [1.0, 0.21, 0.10],
    pyroOrange: [1.0, 0.54, 0.13],
    pyroGold: [1.0, 0.84, 0.40],
    electroCyan: [0.50, 0.91, 1.0],
    electroViolet: [0.57, 0.43, 1.0],
    electroWhite: [0.93, 0.98, 1.0],
    frostBlue: [0.55, 0.85, 1.0],
    iceWhite: [0.88, 0.97, 1.0],
    azure: [0.22, 0.62, 1.0],
    waterBlue: [0.15, 0.70, 0.95],
    silver: [0.86, 0.90, 1.0],
    moon: [0.80, 0.88, 1.0],
    celestial: [0.72, 0.90, 1.0],
    geo: [0.95, 0.72, 0.25],
    stone: [0.72, 0.55, 0.32],
    vermilion: [1.0, 0.30, 0.16],
    azureDragon: [0.16, 0.62, 0.95],
    whiteTiger: [0.95, 0.96, 1.0],
    tortoise: [0.18, 0.45, 0.52]
  }

  var JOB_PAL = {
    warrior: { main: PAL.gold, outer: PAL.amber, inner: PAL.whiteHot, accent: PAL.paleGold, fallback: 'CRIT' },
    rogue: { main: PAL.magenta, outer: PAL.violetDeep, inner: PAL.electroWhite, accent: PAL.crimson, fallback: 'CRIT' },
    archer: { main: PAL.emerald, outer: PAL.teal, inner: PAL.mint, accent: PAL.paleGold, fallback: 'ENCHANTED_HIT' },
    mage: { main: PAL.pyroOrange, outer: PAL.pyroRed, inner: PAL.whiteHot, accent: PAL.cyan, fallback: 'ENCHANTED_HIT' },
    shaman: { main: PAL.leaf, outer: PAL.jade, inner: PAL.paleGold, accent: PAL.petal, fallback: 'ENCHANTED_HIT' }
  }

  // 커스텀 무기 원소(RpgCustomWeapons_Shared_v1.js element)별 색
  var ELEMENT_PAL = {
    '바람': { main: PAL.mint, outer: PAL.teal, inner: PAL.white },
    '불': { main: PAL.pyroOrange, outer: PAL.pyroRed, inner: PAL.pyroGold },
    '얼음': { main: PAL.frostBlue, outer: PAL.cyan, inner: PAL.iceWhite },
    '물': { main: PAL.waterBlue, outer: PAL.azure, inner: PAL.cyan },
    '풀': { main: PAL.leaf, outer: PAL.emerald, inner: PAL.mint },
    '번개': { main: PAL.electroViolet, outer: PAL.electroCyan, inner: PAL.electroWhite },
    '달': { main: PAL.moon, outer: PAL.silver, inner: PAL.white },
    '심연': { main: PAL.violetDeep, outer: PAL.abyss, inner: PAL.magenta },
    '벚꽃': { main: PAL.sakura, outer: PAL.petal, inner: PAL.white },
    '천공': { main: PAL.celestial, outer: PAL.starGold, inner: PAL.white },
    '바위': { main: PAL.geo, outer: PAL.stone, inner: PAL.paleGold },
    '진언': { main: PAL.vermilion, outer: PAL.crimson, inner: PAL.paleGold },
    '음양': { main: PAL.white, outer: PAL.shadow, inner: PAL.paleGold },
    '수호': { main: PAL.jade, outer: PAL.teal, inner: PAL.paleGold },
    '청룡': { main: PAL.azureDragon, outer: PAL.teal, inner: PAL.cyan },
    '백호': { main: PAL.whiteTiger, outer: PAL.silver, inner: PAL.paleGold },
    '주작': { main: PAL.vermilion, outer: PAL.pyroOrange, inner: PAL.pyroGold },
    '현무': { main: PAL.tortoise, outer: PAL.shadow, inner: PAL.jade },
    '태극': { main: PAL.crimson, outer: PAL.azureDragon, inner: PAL.paleGold },
    '천지': { main: PAL.starGold, outer: PAL.jade, inner: PAL.white },
    '용': { main: PAL.starGold, outer: PAL.azureDragon, inner: PAL.cyan }
  }

  // 원소 정보를 못 읽었을 때 아이템 id 로 추정하는 키워드 표
  var ELEMENT_KEYWORDS = [
    ['breeze', '바람'], ['windcaller', '바람'], ['cheongpung', '바람'], ['pungnyeong', '바람'], ['reed_fan', '바람'],
    ['dawn', '불'], ['ember', '불'], ['hwayeom', '불'], ['juhak', '불'],
    ['frost', '얼음'], ['tide', '물'], ['bloom', '풀'], ['forest', '풀'],
    ['thunder', '번개'], ['moonlit', '달'], ['moon_bell', '달'], ['abyss', '심연'], ['banya', '심연'],
    ['kagura', '벚꽃'], ['celestial', '천공'], ['skyward', '천공'], ['amos', '천공'], ['cheonpung', '천공'], ['seonnyeo', '천공'],
    ['geo', '바위'], ['byeokryeok', '바위'], ['jinyeon', '진언'], ['eumyang', '음양'], ['taegeuk', '태극'],
    ['suho', '수호'], ['cheongryong', '청룡'], ['baekho', '백호'], ['hyeonmu', '현무'], ['cheonji', '천지'], ['yeouiju', '용']
  ]

  // ── 수학 · 안전 도우미 ───────────────────────────────────────────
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
    try {
      var v = Math.sin(x)
      return isFinite(v) ? v : 0
    } catch (e) { return 0 }
  }
  function cosSafe(a) {
    var x = Number(a)
    if (!isFinite(x)) return 0
    try {
      var v = Math.cos(x)
      return isFinite(v) ? v : 0
    } catch (e) { return 0 }
  }
  function sqrtSafe(v) {
    var x = Number(v)
    if (!isFinite(x) || x <= 0) return 0
    var r = Math.sqrt(x)
    return isFinite(r) ? r : 0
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
  function blendRgb(a, b, t) {
    if (!a) return b
    if (!b) return a
    var f = clamp01(t)
    return [
      clamp01(a[0] + (b[0] - a[0]) * f),
      clamp01(a[1] + (b[1] - a[1]) * f),
      clamp01(a[2] + (b[2] - a[2]) * f)
    ]
  }

  // ── 엔티티 · 좌표 도우미 ─────────────────────────────────────────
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
    if (!d) { try { d = levelDimId(ent.getLevel()) } catch (e2) {} }
    // 2026-12-24 보스 전용 차원(kubejs:rrpg_boss)도 RRPG 차원으로 취급한다
    if (d === 'kubejs:rrpg_boss') d = 'kubejs:rrpg'
    return d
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
    try {
      var t = String(u)
      return (t && t !== '[object Object]') ? t : ''
    } catch (e3) { return '' }
  }
  function entityIdNum(e) {
    try { return Number(e.getId()) } catch (e0) {}
    try { return Number(e.id) } catch (e1) {}
    return -1
  }
  function jobIdOf(p) {
    var s = ''
    try { s = String(p.persistentData.getString('raks_job') || '') } catch (e) {}
    if (s === 'shaman') s = 'mage'
    return (s === 'warrior' || s === 'rogue' || s === 'archer' || s === 'mage') ? s : ''
  }
  function collectInto(src, out) {
    if (!src) return
    // iterator 우선: getAllEntities 등 Iterable 래퍼는 get(i)가 Guava Iterables.get 라
    // 인덱스 루프가 O(n^2) 가 된다 (spark: Iterators.get/advance 54%).
    try {
      var it = src.iterator()
      while (it.hasNext()) out.push(it.next())
      return
    } catch (e2) {}
    try {
      if (typeof src.size === 'function' && typeof src.get === 'function') {
        var n = Number(src.size())
        for (var i = 0; i < n; i++) out.push(src.get(i))
        return
      }
    } catch (e1) {}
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
  // ── 시선(yaw/pitch) 읽기 ─────────────────────────────────────────
  //   KubeJS 2101.7.2 Rhino 는 Entity 의 getYRot()/getXRot() 에 @RemapForJS 를 붙여
  //   스크립트에는 getYaw()/getPitch() (프로퍼티 yaw/pitch) 로만 노출한다(kubejs jar EntityMixin).
  //   → 예전처럼 e.getYRot() 만 읽으면 undefined 라 yaw=0 → 전방 (0,+1)=남쪽으로 고정됐다.
  //   KubeJS 이름을 먼저 읽고, Mojang/예전 이름(yRot/xRot 필드 포함)은 폴백으로만 읽는다.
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
  function pitchOf(e) { return clampNum(angleOf(e, 'getPitch', 'pitch', 'getXRot', 'xRot', 0), -90, 90) }
  // 수평 시선 단위벡터: forward(fx,fz) = (-sin yaw, cos yaw) · right(rx,rz) = (-fz, fx)
  // 3D 시선(vx,vy,vz): Minecraft pitch 는 + 가 아래쪽 → vy = -sin(pitch)
  function hLook(e) {
    var yaw = yawOf(e)
    var pitch = pitchOf(e)
    var ry = yaw * Math.PI / 180
    var rp = pitch * Math.PI / 180
    var fx = -sinSafe(ry)
    var fz = cosSafe(ry)
    var l = sqrtSafe(fx * fx + fz * fz)
    if (l > 0.001) { fx = fx / l; fz = fz / l }
    else { fx = 0; fz = 1 }
    var cp = cosSafe(rp)
    var vy = -sinSafe(rp)
    return { fx: fx, fz: fz, rx: -fz, rz: fx, yaw: yaw, pitch: pitch, vx: fx * cp, vy: vy, vz: fz * cp }
  }
  // 시선 상하각만큼 전방 거리 dist 지점의 높이를 기울이고 바닥 아래로는 내리지 않는다
  function aimY(cy, vy, dist) {
    var y = cy + vy * dist * PITCH_TILT
    if (y < CUR_FLOOR) y = CUR_FLOOR
    return y
  }
  function eyeY(e, pos) {
    var y = NaN
    try { y = Number(e.getEyeY()) } catch (e0) { y = NaN }
    if (!isFinite(y)) y = pos.y + 1.55
    return y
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
  function isDaggerId(itemId) {
    if (!itemId) return false
    return kindOf(itemId, customWeaponOf(itemId)) === 'dagger'
  }
  // 도적 쌍수(같은 dagger category 두 자루) — Better Combat DUAL_WIELDING_SAME_CATEGORY 와 같은 조건
  function isRogueDualWield(p, itemId, theme) {
    if (!theme) return false
    if (theme.job !== 'rogue' || theme.kind !== 'dagger') return false
    var offId = offHeldId(p)
    if (!offId) return false
    return isDaggerId(offId)
  }

  // ── 무기 정보 · 테마 ─────────────────────────────────────────────
  function customWeaponOf(itemId) {
    try {
      var C = (typeof global !== 'undefined' && global) ? global.RpgCustomWeapons : null
      if (C && typeof C.weaponOf === 'function') return C.weaponOf(itemId)
    } catch (e0) {}
    return null
  }
  function jobOfItem(itemId) {
    try {
      var W = (typeof global !== 'undefined' && global) ? global.RpgWeapon : null
      if (W && typeof W.jobOfItem === 'function') {
        var j = String(W.jobOfItem(itemId) || '')
        if (j) return j
      }
    } catch (e0) {}
    return ''
  }
  function elementById(itemId) {
    var id = String(itemId || '').toLowerCase()
    if (!id) return ''
    try {
      var C = (typeof global !== 'undefined' && global) ? global.RpgCustomWeapons : null
      if (C && typeof C.weaponOf === 'function') {
        var w = C.weaponOf(itemId)
        if (w && w.element) return String(w.element)
      }
    } catch (e0) {}
    var i
    for (i = 0; i < ELEMENT_KEYWORDS.length; i++) {
      if (id.indexOf(ELEMENT_KEYWORDS[i][0]) >= 0) return ELEMENT_KEYWORDS[i][1]
    }
    return ''
  }
  function isBowId(itemId) {
    var id = String(itemId || '').toLowerCase()
    if (!id) return false
    try {
      var C = (typeof global !== 'undefined' && global) ? global.RpgCustomWeapons : null
      if (C && typeof C.weaponOf === 'function') {
        var w = C.weaponOf(itemId)
        if (w && w.kind === 'bow') return true
      }
    } catch (e0) {}
    if (id.indexOf('crossbow') >= 0) return true
    var path = id.indexOf(':') >= 0 ? id.substring(id.indexOf(':') + 1) : id
    return path.indexOf('bow') >= 0
  }
  function kindOf(itemId, cw) {
    if (cw && cw.kind) return String(cw.kind)
    var id = String(itemId || '').toLowerCase()
    if (id.indexOf('staff') >= 0) return 'staff'
    if (id.indexOf('rod') >= 0) return 'rod'
    if (id.indexOf('fan') >= 0) return 'fan'
    if (id.indexOf('talisman') >= 0) return 'talisman'
    if (id.indexOf('dagger') >= 0) return 'dagger'
    if (id.indexOf('beads') >= 0) return 'beads'
    if (id.indexOf('bell') >= 0) return 'bell'
    if (id.indexOf('gohei') >= 0) return 'gohei'
    return ''
  }
  // stage 2 피니시 형태 — 도적·부적검은 X자 교차, 법사·전사·도사(부채/주술봉/신장대)는 회전
  function finishStyle(job, kind) {
    if (job === 'rogue') return 'cross'
    if (job === 'shaman' && kind === 'talisman') return 'cross'
    if (job === 'warrior') return 'spin'
    if (job === 'mage') return 'spin'
    if (job === 'shaman') return 'spin'
    return 'spin'
  }
  function themeOf(p, itemId, jobHint) {
    var id = String(itemId || '')
    var cw = customWeaponOf(id)
    var job = jobHint || (cw && cw.job ? String(cw.job) : '') || jobOfItem(id) || (p ? jobIdOf(p) : '') || 'warrior'
    var element = cw && cw.element ? String(cw.element) : elementById(id)
    var base = JOB_PAL[job] || JOB_PAL.warrior
    var ep = element ? ELEMENT_PAL[element] : null
    var main = base.main
    var outer = base.outer
    var inner = base.inner
    var accent = base.accent
    var mixT = 0.34
    if (job === 'warrior') mixT = 0.22
    else if (job === 'rogue') mixT = 0.34
    else if (job === 'shaman') mixT = 0.36
    else if (job === 'archer') mixT = 0.30
    if (ep) {
      if (job === 'mage') {
        main = ep.main
        outer = ep.outer
        inner = ep.inner
      } else {
        main = blendRgb(base.main, ep.main, mixT)
        outer = blendRgb(base.outer, ep.outer, mixT)
        inner = blendRgb(base.inner, ep.inner, 0.25)
      }
      accent = ep.main
    }
    var kind = kindOf(id, cw)
    return {
      id: id,
      job: job,
      kind: kind,
      element: element,
      main: main,
      outer: outer,
      inner: inner,
      accent: accent,
      fallback: base.fallback || 'ENCHANTED_HIT',
      finish: finishStyle(job, kind),
      bow: isBowId(id)
    }
  }

  // ── 파티클 예산 ──────────────────────────────────────────────────
  function beginFx(cap) {
    PARTICLE_CAP = (cap > 0) ? Math.floor(cap) : MAX_PARTICLES_PER_SWING
    if (PARTICLE_CAP > MAX_PARTICLES_PER_SWING) PARTICLE_CAP = MAX_PARTICLES_PER_SWING
    PARTICLE_USED = 0
  }
  function spend(count) {
    var want = Math.floor(num(count, 1))
    if (!(want > 0)) return 0
    var left = PARTICLE_CAP - PARTICLE_USED
    if (left <= 0) return 0
    if (want > left) want = left
    PARTICLE_USED += want
    return want
  }

  // ── 파티클 · 사운드 (RpgSkillFx 와 같은 반경 24 RRPG 전파 패턴) ──
  function particleOf(name) {
    if (!ParticleTypes) return null
    try {
      var pt = ParticleTypes[name]
      if (pt === undefined || pt === null) return null
      return pt
    } catch (e) { return null }
  }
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
      if (PER_PLAYER_PARTICLE_OK) {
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
              PER_PLAYER_PARTICLE_OK = false
              break
            }
          }
          if (PER_PLAYER_PARTICLE_OK) return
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
  var __sndEvCls = null
  try { __sndEvCls = Java.loadClass('net.minecraft.sounds.SoundEvent') } catch (eSndEv) { __sndEvCls = null }
  // 2026-12-25 — 사운드 이름 해석 보강: 1.21.1 SoundEvents 상수는 접두사가 없다(ENTITY_PLAYER_ATTACK_SWEEP → PLAYER_ATTACK_SWEEP).
  //   기존에는 ENTITY_/ITEM_/BLOCK_ 접두사 이름이 전부 null 이 되어 스킬·평타 사운드가 조용히 사라졌다.
  //   → ① 정확한 상수명 ② 접두사 제거 변형 ③ 레지스트리 id 직접 생성(minecraft:entity.player.attack.sweep) 순으로 찾는다.
  function soundOf(name) {
    var SE = SoundEvents
    if (!SE) return null
    try {
      var key = String(name || '')
      if (!key) return null
      var ev = null
      try { ev = SE[key] } catch (e0) { ev = null }
      if (ev === undefined || ev === null) {
        var alt = key.replace(/^(ENTITY_|ITEM_|BLOCK_|EVENT_)+/, '')
        if (alt && alt !== key) { try { ev = SE[alt] } catch (e1) { ev = null } }
      }
      if ((ev === undefined || ev === null) && __sndEvCls) {
        try {
          var RLc = Java.loadClass('net.minecraft.resources.ResourceLocation')
          var idStr = key.toLowerCase().replace(/_/g, '.')
          var rl = null
          try { rl = RLc.parse('minecraft:' + idStr) } catch (eRL1) { rl = RLc.fromNamespaceAndPath('minecraft', idStr) }
          ev = __sndEvCls.createVariableRangeEvent(rl)
        } catch (e2) { ev = null }
      }
      if (ev === undefined || ev === null) return null
      try { if (typeof ev.value === 'function') ev = ev.value() } catch (e3) {}
      return ev
    } catch (e) { return null }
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

  // ── 기하학적 궤적 도우미 ─────────────────────────────────────────
  // 전방 호: 각도 ang(0=정면, -왼쪽/+오른쪽) · t 0→1 로 y0→y1 사선 + 가운데가 살짝 휘는 초승달
  function arcPoints(p, cx, cy, cz, fx, fz, rx, rz, radius, a0, a1, y0, y1, curve, count, rgb, scale, fallback) {
    var n = Math.max(2, Math.floor(num(count, 8)))
    var r = num(radius, 2)
    if (!(r > 0)) return
    var i, t, ang, fwd, side, yy, wx, wz
    for (i = 0; i < n; i++) {
      t = (n === 1) ? 0 : i / (n - 1)
      ang = a0 + (a1 - a0) * t
      fwd = cosSafe(ang) * r
      side = sinSafe(ang) * r
      yy = cy + y0 + (y1 - y0) * t + curve * sinSafe(Math.PI * t) + CUR_VY * fwd * PITCH_TILT
      if (yy < CUR_FLOOR) yy = CUR_FLOOR
      wx = cx + fx * fwd + rx * side
      wz = cz + fz * fwd + rz * side
      dPoint(p, rgb, wx, yy, wz, scale, fallback)
    }
  }
  // 전방 회전 참격 고리 (2π 한 바퀴 · 살짝 물결)
  function spinPoints(p, cx, cy, cz, radius, count, rgb, scale, fallback, phase, wave) {
    var n = Math.max(4, Math.floor(num(count, 12)))
    var r = num(radius, 2)
    if (!(r > 0)) return
    var ph = num(phase, 0)
    var wv = num(wave, 0.12)
    var i, ang, fwd, side, yy, wx, wz
    for (i = 0; i < n; i++) {
      ang = ph + i * Math.PI * 2 / n
      fwd = cosSafe(ang) * r
      side = sinSafe(ang) * r
      yy = cy + sinSafe(ang * 2) * wv + CUR_VY * fwd * PITCH_TILT
      if (yy < CUR_FLOOR) yy = CUR_FLOOR
      wx = cx + fwd
      wz = cz + side
      dPoint(p, rgb, wx, yy, wz, scale, fallback)
    }
  }
  // 수평 고리 (적중 지점 · 발사구 링)
  function ringPoints(p, cx, cy, cz, radius, count, rgb, scale, fallback, phase) {
    var n = Math.max(3, Math.floor(num(count, 8)))
    var r = num(radius, 0.7)
    if (!(r > 0)) return
    var ph = num(phase, 0)
    var i, ang, wx, wz
    for (i = 0; i < n; i++) {
      ang = ph + i * Math.PI * 2 / n
      wx = cx + cosSafe(ang) * r
      wz = cz + sinSafe(ang) * r
      dPoint(p, rgb, wx, cy, wz, scale, fallback)
    }
  }
  // 바깥/안쪽 2겹 짧은 확산 버스트
  function burstPoints(p, cx, cy, cz, count, r0, r1, rgbOuter, rgbInner, scaleOuter, scaleInner, fallback) {
    var n = Math.max(2, Math.floor(num(count, 6)))
    var a = num(r0, 0.1), b = num(r1, 0.5)
    var i, th, rr, rgb, sc, wy
    for (i = 0; i < n; i++) {
      th = rnd() * Math.PI * 2
      rr = a + (b - a) * rnd()
      if (i % 2 === 0) { rgb = rgbOuter; sc = scaleOuter } else { rgb = rgbInner; sc = scaleInner }
      wy = cy + (rnd() * 2 - 1) * 0.25
      dPoint(p, rgb, cx + cosSafe(th) * rr, wy, cz + sinSafe(th) * rr, sc, fallback)
    }
  }

  // ── 무기별 스윙 연출 ─────────────────────────────────────────────
  // 직업별 호 크기·두께·색 강조
  var JOB_STYLE = {
    warrior: { radius: 2.15, span: 1.90, yTilt: 0.52, curve: 0.28, sOut: 2.05, sIn: 1.15, nOut: 10, nIn: 5, baseY: 1.12 },
    rogue: { radius: 1.85, span: 1.55, yTilt: 0.48, curve: 0.22, sOut: 1.45, sIn: 0.85, nOut: 9, nIn: 4, baseY: 1.10 },
    mage: { radius: 2.35, span: 2.00, yTilt: 0.42, curve: 0.30, sOut: 1.60, sIn: 1.00, nOut: 10, nIn: 5, baseY: 1.18 },
    shaman: { radius: 2.00, span: 1.90, yTilt: 0.46, curve: 0.26, sOut: 1.55, sIn: 0.95, nOut: 10, nIn: 5, baseY: 1.10 },
    archer: { radius: 1.95, span: 1.65, yTilt: 0.45, curve: 0.24, sOut: 1.45, sIn: 0.90, nOut: 9, nIn: 4, baseY: 1.12 }
  }

  // ── 독자 3D 참격 브로드캐스트 (2026-12-24 · Better Combat 제거 후) ──
  function rgbInt(rgb) {
    var r = Number((rgb && rgb[0]) || 1), g = Number((rgb && rgb[1]) || 1), b = Number((rgb && rgb[2]) || 1)
    if (!isFinite(r)) r = 1
    if (!isFinite(g)) g = 1
    if (!isFinite(b)) b = 1
    r = clampNum(r, 0, 1); g = clampNum(g, 0, 1); b = clampNum(b, 0, 1)
    return (Math.floor(r * 255) << 16) | (Math.floor(g * 255) << 8) | Math.floor(b * 255)
  }
  // 클라 RpgCombatMotion_Client_v1.js 의 스타일 판정과 같은 표 (raks_mobs CombatStyle.java 와 동일)
  //   2026-12-24 구형 2D 무기 49종 · shaman_talisman · mycelia_halberd 삭제 — 남는 3D 무기 5종만 둔다.
  //   (archer_bow 12 는 cmStyleOfTheme 의 job=archer 에서 판별)
  var CM_CUSTOM_STYLE = {
    'kubejs:warrior_sword': 1, 'kubejs:rogue_dagger': 3, 'kubejs:mage_staff': 5,
    'kubejs:novice_wooden_sword': 1, 'kubejs:crescent_twin_daggers': 3,
    'minecraft:wooden_sword': 1, 'minecraft:stone_sword': 1, 'minecraft:iron_sword': 1,
    'minecraft:golden_sword': 1, 'minecraft:diamond_sword': 1, 'minecraft:netherite_sword': 1,
    'minecraft:trident': 13, 'minecraft:mace': 13, 'minecraft:bow': 12, 'minecraft:crossbow': 12
  }
  function cmIsShield(id) {
    var s = String(id || '').toLowerCase()
    return s === 'minecraft:shield' || (s.length > 7 && s.substring(s.length - 7) === '_shield')
  }
  function cmBaseStyle(idRaw) {
    var id = String(idRaw || '').trim().toLowerCase()
    if (!id || id === 'minecraft:air' || id === 'air') return 0
    if (cmIsShield(id)) return 4
    if (CM_CUSTOM_STYLE[id] !== undefined) return CM_CUSTOM_STYLE[id]
    return 0
  }
  function cmStyleOf(p) {
    var mainId = heldId(p)
    var offId = offHeldId(p)
    var main = cmBaseStyle(mainId)
    var shieldOff = cmIsShield(offId)
    if (main === 4) return 4
    if (shieldOff && (main === 1 || main === 13 || main === 3 || main === 7 || main === 5)) return 4
    if (main === 3 && cmBaseStyle(offId) === 3) return 2
    if (main === 0 && shieldOff) return 4
    return main
  }
  // ── 2026-12-25 한손검 / 양손검 구분 (raks_mobs CombatStyle.isTwoHandedSword · comboLenOf 와 동일) ──
  //   양손검(2H): warrior_sword 와 이름이 대검 계열(greatsword·claymore·zweiender·katana·odachi)인 검
  //      → 2타 X자 대각 콤보 · 가슴 앞 양손 수직 가드 대기 · 묵직한 대검 타격감(wk 1)
  //   한손검(1H): novice_wooden_sword · 바닐라 검 6종 · 검방 → 3타(오→왼 · 왼→오 · 위→아래) · wko 0
  //   단검·쌍도(역수) → 2타 (3타 없음)
  function cmIsTwoHandSword(itemId) {
    var s = String(itemId || '').toLowerCase()
    if (!s) return false
    var i = s.indexOf(':')
    var path = i >= 0 ? s.substring(i + 1) : s
    if (path === 'warrior_sword') return true
    return path.indexOf('greatsword') >= 0 || path.indexOf('great_sword') >= 0 || path.indexOf('claymore') >= 0
        || path.indexOf('zweiender') >= 0 || path.indexOf('zweihander') >= 0 || path.indexOf('katana') >= 0
        || path.indexOf('odachi') >= 0 || path.indexOf('dai_katana') >= 0
  }
  function cmComboLen(style, itemId, dual) {
    if (dual) return 2
    if (style === 2 || style === 3) return 2
    if (style === 1) return cmIsTwoHandSword(itemId) ? 2 : 3
    return 3
  }
  // 무기군(wk) — 참격 아크 모양·색상 · 1인칭 스윙 모션 (raks_mobs RaksFx.WC_* · FirstPersonSwingRenderer.weaponClass 와 동일)
  //   0 한손검 · 1 대검 · 2 단검/쌍도 · 3 창/도끼창 · 4 둔기/망치 · 5 지팡이
  function cmWeaponClass(style, itemId) {
    if (style === 1) return cmIsTwoHandSword(itemId) ? 1 : 0
    if (style === 2 || style === 3) return 2
    if (style === 13) {
      var p = String(itemId || '').toLowerCase()
      if (p.indexOf('mace') >= 0 || p.indexOf('hammer') >= 0) return 4
      return 3
    }
    if (style === 5 || style === 6 || style === 8 || style === 9 || style === 10 || style === 11) return 5
    return 0
  }
  function cmStyleOfTheme(theme) {
    if (!theme) return 1
    var k = String(theme.kind || '')
    var job = String(theme.job || '')
    if (k === 'dagger') return 3
    if (k === 'staff' || k === 'rod' || k === 'gohei') return 5
    if (k === 'tome') return 6
    if (k === 'talisman') return 7
    if (k === 'charm') return 8
    if (k === 'fan') return 9
    if (k === 'beads') return 10
    if (k === 'bell') return 11
    if (theme.bow) return 12
    if (job === 'warrior') return 1
    if (job === 'archer') return 12
    if (job === 'mage') return 5
    if (job === 'shaman') return 7
    if (job === 'rogue') return 3
    return 1
  }
  function cmStyleDur(style, itemId) {
    if (style === 1) return cmIsTwoHandSword(itemId) ? 340 : 270   // 양손검 340 · 한손검 270
    if (style === 13) return 380
    if (style === 2) return 240   // 2026-12-25 쌍도 2타 — 큰 상체 회전이 보이게
    if (style === 3) return 200   // 단검 2타 — 대각 내려꽂기
    if (style === 4) return 230
    if (style === 5) return 360
    if (style === 6) return 240
    if (style === 7) return 200
    if (style === 9) return 260
    if (style === 12) return 220
    return 210
  }
  // 스타일·콤보단계별 3D 참격 아크 파라미터 { radius, sweep, tilt, dir }
  //   wk 로 창(3)/둔기(4) 를 가른다 — 같은 style 13 이어도 찌르기·휩쓸기 / 내리치기·충격파가 달라진다
  function cmSlashParams(style, stg, dual, wk, itemId) {
    var s3 = dual ? 3 : 2
    var k = stg > s3 ? s3 : stg
    if (style === 1) {
      if (cmIsTwoHandSword(itemId)) {
        // 2026-12-25 양손검 2타 X자 대각 — 1타 왼쪽 대각 상단→오른쪽 하단 · 2타 오른쪽 대각 상단→왼쪽 하단
        if (k === 0) return { radius: 2.35, sweep: 138, tilt: 46, dir: 1 }
        return { radius: 2.35, sweep: 138, tilt: -46, dir: 1 }
      }
      // 2026-12-25 한손검 3타 — 1타 오른→왼 가로 · 2타 왼→오 가로 · 3타 위→아래 내려치기
      if (k === 0) return { radius: 2.15, sweep: 132, tilt: 12, dir: 1 }
      if (k === 1) return { radius: 2.15, sweep: 132, tilt: 12, dir: -1 }
      return { radius: 2.30, sweep: 112, tilt: 74, dir: 1 }
    }
    if (style === 13) {
      if (wk === 4) {
        // 둔기·망치 — 크게 치켜들고 내리치는 묵직한 호
        if (k === 0) return { radius: 2.35, sweep: 132, tilt: 18, dir: 1 }
        if (k === 1) return { radius: 2.30, sweep: 118, tilt: -66, dir: 1 }
        return { radius: 2.45, sweep: 126, tilt: 62, dir: -1 }
      }
      // 창·도끼창 — 1·3타 직선 찌르기 스파이크(sweep<40) · 2타 회전 휩쓸기
      if (k === 0) return { radius: 2.55, sweep: 24, tilt: 0, dir: 1 }
      if (k === 1) return { radius: 2.60, sweep: 168, tilt: 16, dir: 1 }
      return { radius: 2.85, sweep: 22, tilt: 0, dir: 1 }
    }
    if (style === 2) {
      // 2026-12-25 쌍도 2타 — ① 깊게 상체 비틀어 사선 가로 베기 ② 낮은 자세 반대 대각(양팔 뒤로 확)
      if (stg === 0) return { radius: 2.10, sweep: 154, tilt: 26, dir: 1 }
      return { radius: 2.10, sweep: 154, tilt: -26, dir: -1 }
    }
    if (style === 4 || style === 7) {
      // 2026-12-25 한손검(검방·부적검) 3타 — 1타 오른→왼 가로 · 2타 왼→오른 가로 · 3타 위→아래 내려치기
      if (k === 0) return { radius: 2.05, sweep: 128, tilt: 12, dir: 1 }
      if (k === 1) return { radius: 2.05, sweep: 128, tilt: 12, dir: -1 }
      return { radius: 2.15, sweep: 110, tilt: 72, dir: 1 }
    }
    if (style === 5) {
      if (k === 0) return { radius: 2.45, sweep: 160, tilt: 14, dir: 1 }
      if (k === 1) return { radius: 2.35, sweep: 112, tilt: -72, dir: 1 }
      return { radius: 2.55, sweep: 42, tilt: 0, dir: 1 }
    }
    if (style === 6) {
      if (k === 0) return { radius: 1.70, sweep: 84, tilt: 16, dir: 1 }
      if (k === 1) return { radius: 1.70, sweep: 84, tilt: -16, dir: -1 }
      return { radius: 1.95, sweep: 26, tilt: 0, dir: 1 }
    }
    if (style === 9) {
      if (k === 0) return { radius: 2.15, sweep: 152, tilt: 16, dir: 1 }
      if (k === 1) return { radius: 2.05, sweep: 120, tilt: -40, dir: -1 }
      return { radius: 2.20, sweep: 30, tilt: 0, dir: 1 }
    }
    if (style === 12) {
      if (k === 0) return { radius: 1.90, sweep: 100, tilt: 22, dir: 1 }
      if (k === 1) return { radius: 1.90, sweep: 96, tilt: -22, dir: -1 }
      return { radius: 2.05, sweep: 30, tilt: 0, dir: 1 }
    }
    if (style === 8 || style === 10 || style === 11) {
      if (k === 0) return { radius: 1.65, sweep: 90, tilt: 20, dir: 1 }
      if (k === 1) return { radius: 1.65, sweep: 90, tilt: -20, dir: -1 }
      return { radius: 1.90, sweep: 28, tilt: 0, dir: 1 }
    }
    // 기본(단검 등) 2타 — 1타 왼쪽 대각 상단→대각 아래 · 2타 오른쪽 대각 상단→대각 아래
    if (k === 0) return { radius: 1.70, sweep: 86, tilt: 58, dir: 1 }
    if (k === 1) return { radius: 1.70, sweep: 86, tilt: -58, dir: 1 }
    return { radius: 1.85, sweep: 70, tilt: 52, dir: 1 }
  }
  function cmSendTo(q, payload) {
    if (!q) return false
    try { if (typeof q.sendData !== 'function') return false; q.sendData('rpg:combat_motion', payload); return true } catch (e) { return false }
  }
  function broadcastCombatMotion(source, payload) {
    if (!source) return 0
    var pos = posOf(source) || { x: 0, y: 0, z: 0 }
    var dim = entityDimId(source)
    var lv = levelOf(source)
    var list = []
    try { if (lv && typeof lv.players === 'function') collectInto(lv.players(), list) } catch (e0) {}
    if (list.length === 0) { try { collectInto(playersOf(source.server), list) } catch (e1) {} }
    var count = 0
    var sentSelf = false
    var i, q, qp, dx, dy, dz
    for (i = 0; i < list.length; i++) {
      q = list[i]
      if (!q) continue
      if (q === source) { if (cmSendTo(q, payload)) { count++; sentSelf = true } continue }
      if (entityDimId(q) !== dim) continue
      qp = posOf(q)
      if (!qp) continue
      dx = qp.x - pos.x; dy = qp.y - pos.y; dz = qp.z - pos.z
      if (dx * dx + dy * dy + dz * dz <= 2304) { if (cmSendTo(q, payload)) count++ }
    }
    if (!sentSelf) { if (cmSendTo(source, payload)) count++ }
    return count
  }

  // ── 평타 스윙 1회 연출 (2026-12-24 독자 3D 참격 이미지로 전환 — Dust 파티클 아크 제거) ──
  function emitSwing(p, itemId, stage, now, dualFlag) {
    var pos = posOf(p)
    if (!pos) return
    var theme = themeOf(p, itemId, '')
    var look = hLook(p)
    var st = JOB_STYLE[theme.job] || JOB_STYLE.warrior
    var dual = !!dualFlag && theme.job === 'rogue' && theme.kind === 'dagger'
    var handTag = 'both'
    var style = 0
    try { style = cmStyleOf(p) } catch (eSt) { style = 0 }
    if (style <= 0) style = cmStyleOfTheme(theme)
    // 2026-12-25 — 무기별 콤보 타수: 단검·쌍도·양손검 2타(3타 없음) · 한손검·검방 3타
    var comboLen = cmComboLen(style, itemId, dual)
    var stg = ((Math.floor(stage) % comboLen) + comboLen) % comboLen
    var cx = pos.x
    var cy = pos.y + st.baseY
    var cz = pos.z
    // 참격 아크 기준 높이 = 플레이어 눈높이(eyeY). 클라 RaksFx 가 이 y 를 그대로 눈높이로 써서
    // 3D 참격 호가 조준점(눈높이 · 시선 정중앙)을 정확히 통과한다(앉기·수영 높이도 자동 반영).
    var ey = eyeY(p, pos)
    if (!isFinite(ey)) ey = pos.y + 1.62
    var wk = cmWeaponClass(style, itemId)
    var sp = cmSlashParams(style, stg, dual, wk, itemId)
    var hand = 0
    if (dual) hand = 2   // 2026-12-25 쌍도 — 모든 콤보가 양손(양검) 스윙
    try {
      broadcastCombatMotion(p, {
        act: 'swing', eid: entityIdNum(p), style: style, stage: stg, hand: hand, dual: dual ? 1 : 0,
        dur: cmStyleDur(style, itemId), x: cx, y: ey, z: cz, yaw: look.yaw, pitch: look.pitch,
        tilt: sp.tilt, radius: sp.radius, sweep: sp.sweep, dir: sp.dir, color: rgbInt(theme.main), wk: wk
      })
    } catch (eBc) { warnOnce('motionSwing', eBc) }

    // 스윙 사운드 — 직업·콤보 단계별 피치 (기존 유지)
    var vol = 0.75, pitch = 1.0
    if (theme.job === 'rogue') {
      vol = 0.72
      if (dual) pitch = (stg === 0 ? 1.28 : (stg === 1 ? 1.40 : (stg === 2 ? 1.52 : (stg === 3 ? 1.30 : (stg === 4 ? 1.18 : 1.44)))))
      else pitch = (stg === 0 ? 1.34 : (stg === 1 ? 1.42 : 1.24))
    }
    else if (theme.job === 'mage') { vol = 0.62; pitch = (stg === 2 ? 1.08 : 1.16) }
    else if (theme.job === 'shaman') { vol = 0.64; pitch = (stg === 2 ? 1.10 : 1.24) }
    else if (theme.job === 'warrior') { vol = 0.82; pitch = (stg === 2 ? 0.82 : 0.90) }
    else { vol = 0.68; pitch = 1.12 }
    soundAt(p, 'ENTITY_PLAYER_ATTACK_SWEEP', vol, pitch, cx, cy, cz)
    if (dual && stg === 2) soundAt(p, 'ITEM_TRIDENT_RIPTIDE_1', 0.40, 1.55, cx, cy, cz)
    if (dual && stg === 0) soundAt(p, 'ENTITY_PLAYER_ATTACK_STRONG', 0.44, 1.08, cx, cy, cz)
    if ((dual && stg === 5) || (!dual && stg === 2)) {
      if (theme.job === 'warrior') soundAt(p, 'ENTITY_PLAYER_ATTACK_STRONG', 0.55, 0.88, cx, cy, cz)
      else if (theme.job === 'rogue') soundAt(p, 'BLOCK_AMETHYST_BLOCK_CHIME', 0.30, 1.95, cx, cy, cz)
      else soundAt(p, 'BLOCK_AMETHYST_BLOCK_CHIME', 0.34, 1.70, cx, cy, cz)
    }
    if (!dual) handTag = (theme.job === 'rogue') ? (stg === 0 ? 'R' : (stg === 1 ? 'L' : 'cross')) : 'both'
    LAST_SWING_META[uuidStr(p)] = {
      stage: stg, job: theme.job, element: theme.element, finish: dual ? 'cross' : theme.finish, id: itemId,
      dual: dual, hand: handTag, comboLen: comboLen, style: style
    }
  }

  // 법사 — 무기 끝 원소 구체(5점 작은 고리) 파동
  function emitMageOrb(p, cx, cy, cz, look, theme, stg) {
    var ox = cx + look.fx * 1.25
    var oy = aimY(cy + 0.12, look.vy, 1.25)
    var oz = cz + look.fz * 1.25
    var r = stg === 2 ? 0.42 : 0.32
    var i, ang, wx, wz
    for (i = 0; i < 5; i++) {
      ang = i * Math.PI * 2 / 5 + (stg * 0.4)
      wx = ox + cosSafe(ang) * r
      wz = oz + sinSafe(ang) * r
      dPoint(p, i === 0 ? theme.inner : theme.accent, wx, oy + sinSafe(ang * 2) * 0.08, wz, stg === 2 ? 1.25 : 1.0, 'END_ROD')
    }
  }
  // 도사 — 부채꼴 꽃잎·부적 잔상 (CHERRY_LEAVES · SPORE_BLOSSOM_AIR · END_ROD)
  function emitShamanPetals(p, cx, cy, cz, look, theme, stg) {
    var fx = cx + look.fx * 1.5
    var fz = cz + look.fz * 1.5
    fxParticle(p, 'CHERRY_LEAVES', fx, aimY(cy + 0.25, look.vy, 1.5), fz, 1, 0.55, 0.25, 0.55, 0.02)
    fxParticle(p, 'SPORE_BLOSSOM_AIR', cx + look.fx * 1.1, aimY(cy + 0.1, look.vy, 1.1), cz + look.fz * 1.1, 1, 0.40, 0.30, 0.40, 0.01)
    if (stg === 2) fxParticle(p, 'CHERRY_LEAVES', cx + look.fx * 1.8, aimY(cy + 0.15, look.vy, 1.8), cz + look.fz * 1.8, 2, 0.70, 0.30, 0.70, 0.02)
  }

  // ── 궁수 — 활 발사 섬광 + 화살 궤적 ──────────────────────────────
  function emitBowShot(p, itemId, now) {
    var pos = posOf(p)
    if (!pos) return
    var theme = themeOf(p, itemId, 'archer')
    var look = hLook(p)
    CUR_VY = look.vy
    CUR_FLOOR = pos.y + 0.06
    // 발사구 = 눈높이에서 시선 3D 방향(위·아래 pitch 포함) 0.85블록 앞
    var mx = pos.x + look.vx * 0.85
    var my = eyeY(p, pos) - 0.12 + look.vy * 0.85 * PITCH_TILT
    var mz = pos.z + look.vz * 0.85
    beginFx(MAX_PARTICLES_PER_SHOT)
    RNG = (SEED * 16807 + 53) % 2147483647
    if (RNG <= 0) RNG = 12345
    // 발사구 초승달 링 (에메랄드-청록) + 백색 코어 + 전방 별빛 줄기
    ringPoints(p, mx, my, mz, 0.36, 8, theme.main, 1.45, theme.fallback, 0)
    ringPoints(p, mx + look.fx * 0.12, my, mz + look.fz * 0.12, 0.18, 4, theme.inner, 0.95, 'END_ROD', 0.4)
    arcPoints(p, mx, my, mz, look.fx, look.fz, look.rx, look.rz, 0.55, -0.55, 0.55, 0.05, 0.05, 0.06, 4, theme.accent, 1.0, 'END_ROD')
    fxParticle(p, 'END_ROD', mx + look.fx * 0.45, my + look.vy * 0.45 * PITCH_TILT, mz + look.fz * 0.45, 2, 0.10, 0.10, 0.10, 0.02)
    fxParticle(p, 'FIREWORK', mx + look.fx * 0.25, my + look.vy * 0.25 * PITCH_TILT, mz + look.fz * 0.25, 1, 0.18, 0.18, 0.18, 0.03)
    CUR_VY = 0
    CUR_FLOOR = -64
    soundAt(p, 'BLOCK_AMETHYST_BLOCK_CHIME', 0.34, 1.72, mx, my, mz)
    soundAt(p, 'FIREWORK_ROCKET_TWINKLE', 0.35, 1.45, mx, my, mz)
  }

  function isArrowEntity(e) {
    if (!e) return false
    var t = ''
    try { if (e.type !== undefined && e.type !== null) t = String(e.type) } catch (e0) {}
    if (!t) { try { t = String(e.getType()) } catch (e1) {} }
    t = t.toLowerCase()
    if (!t) return false
    if (t.indexOf('arrow') >= 0) return true
    return false
  }
  function arrowOwner(e) {
    try { var o = e.owner; if (o) return o } catch (e0) {}
    try { var o2 = e.getOwner(); if (o2) return o2 } catch (e1) {}
    return null
  }

  // 화살 궤적 — 틱당 전역 36개 / 화살당 4개 상한 · 2틱마다 2점 · RRPG 레벨의 화살만
  function tickArrows(server, now) {
    var lv = null
    try { lv = server.getLevel(DIM) } catch (e0) { lv = null }
    if (!lv) return
    var ents = []
    try { collectInto(lv.getAllEntities(), ents) } catch (e1) { return }
    var emitTick = (tickN % ARROW_TRAIL_EVERY === 0)
    if (emitTick) beginFx(MAX_ARROW_TICK_PARTICLES)
    var seen = {}
    var i, e, id, k, st, ep, owner, uid, theme, arrowUsed, qx, qy, qz, f, n
    for (i = 0; i < ents.length; i++) {
      e = ents[i]
      if (!isArrowEntity(e)) continue
      id = entityIdNum(e)
      if (id < 0) continue
      owner = arrowOwner(e)
      if (!owner || !isPlayerLike(owner)) continue
      if (entityDimId(owner) !== DIM) continue
      ep = posOf(e)
      if (!ep) continue
      k = 'a' + id
      seen[k] = 1
      st = ARROW_STATE[k]
      if (!st) {
        if (ARROW_COUNT >= MAX_ARROWS_TRACKED) continue
        theme = themeOf(owner, heldId(owner), 'archer')
        st = {
          x: ep.x, y: ep.y, z: ep.z, age: 0,
          main: theme.main, outer: theme.outer, inner: theme.inner, fallback: theme.fallback
        }
        ARROW_STATE[k] = st
        ARROW_COUNT++
      }
      st.age++
      if (!emitTick) continue
      arrowUsed = 0
      // 이전 틱 위치 → 현재 위치 사이 2점 (외곽 → 주 색)
      n = 2
      for (f = 0; f < n; f++) {
        if (arrowUsed >= MAX_ARROW_PER_TICK) break
        if (spend(1) <= 0) break
        qx = st.x + (ep.x - st.x) * ((f + 1) / n)
        qy = st.y + (ep.y - st.y) * ((f + 1) / n)
        qz = st.z + (ep.z - st.z) * ((f + 1) / n)
        emitTrailDust(owner, f === 0 ? st.outer : st.main, qx, qy, qz, f === 0 ? 1.15 : 0.95, st.fallback)
        arrowUsed++
      }
      if (arrowUsed < MAX_ARROW_PER_TICK && (tickN % 6 === 0)) {
        if (spend(1) > 0) {
          emitRawTrail(owner, 'END_ROD', ep.x, ep.y, ep.z, 1, 0.04, 0.04, 0.04, 0.01)
          arrowUsed++
        }
      }
      st.x = ep.x; st.y = ep.y; st.z = ep.z
    }
    // 오래됐거나 사라진 화살 상태 정리
    for (k in ARROW_STATE) {
      if (!ARROW_STATE.hasOwnProperty(k)) continue
      if (!seen[k] || ARROW_STATE[k].age > ARROW_MAX_AGE_TICKS) {
        delete ARROW_STATE[k]
        ARROW_COUNT--
      }
    }
    if (ARROW_COUNT < 0) ARROW_COUNT = 0
  }
  // spend 로 이미 예산을 차감한 1점을 소모해 실제 파티클을 보낸다
  function emitTrailDust(p, rgb, x, y, z, scale, fallback) {
    var d = makeDust(rgb, scale)
    if (d) { rawParticle(p, d, x, y, z, 1, 0, 0, 0, 0); return }
    var pt = particleOf(fallback || 'ENCHANTED_HIT')
    if (pt) rawParticle(p, pt, x, y, z, 1, 0, 0, 0, 0)
  }
  function emitRawTrail(p, name, x, y, z, count, dx, dy, dz, speed) {
    var pt = particleOf(name)
    if (pt) rawParticle(p, pt, x, y, z, count, dx, dy, dz, speed)
  }

  // ── 적중 순간 — 직업/원소 시그니처 스파크 링 ─────────────────────
  function emitHitRing(p, theme, target, stageHint, now) {
    var tp = posOf(target)
    if (!tp) return
    var h = 1.8
    try { var bh = Number(target.getBbHeight()); if (isFinite(bh) && bh > 0) h = bh } catch (e0) {}
    var hh = h * 0.55
    if (hh > 1.15) hh = 1.15
    var cx = tp.x
    var cy = tp.y + hh
    var cz = tp.z
    var style = 0
    try { style = cmStyleOf(p) } catch (eSt) { style = 0 }
    if (style <= 0) style = cmStyleOfTheme(theme)
    // 2026-12-25 — 무기별 피니셔: 한손검 3타는 3타(stage 2) · 양손검·단검·쌍도 2타는 2타(stage 1)가 큰 타격
    var heldIdH = ''
    try { heldIdH = heldId(p) } catch (eH0) { heldIdH = '' }
    var cLenHit = cmComboLen(style, heldIdH, false)
    var big = (stageHint >= cLenHit - 1)
    var wkHit = 0
    try { wkHit = cmWeaponClass(style, heldIdH) } catch (eWkH) { wkHit = 0 }
    // 2026-12-25 형락님 — 버섯 2종(붉은·갈색 포자쟁이)은 적중 시 히트 플래시/충격파 링(파티클처럼 보이던 연출)을 띄우지 않는다.
    try {
      var tidH = ''
      try { tidH = String(target.getType()) } catch (eT0) { tidH = '' }
      if (tidH.indexOf('red_sporeling') >= 0 || tidH.indexOf('brown_sporeling') >= 0) return
    } catch (eT) {}
    // 2026-12-24: Dust 파티클 링 제거 → 클라 RaksFx 고해상도 3D 히트 플래시·충격파 링·크리티컬 스파크
    try {
      broadcastCombatMotion(p, {
        act: 'hit', eid: entityIdNum(p), x: cx, y: cy, z: cz, style: style, stage: stageHint,
        crit: big ? 1 : 0, size: big ? 1.35 : 1.0, color: rgbInt(theme.main), inner: rgbInt(theme.inner),
        wk: wkHit, item: heldIdH
      })
    } catch (eHc) { warnOnce('motionHit', eHc) }
    if (big) soundAt(p, 'BLOCK_AMETHYST_BLOCK_CHIME', 0.32, 1.85, cx, cy, cz)
  }

  // ── 상태 · 이벤트 ────────────────────────────────────────────────
  var P_STATE = {}
  var ARROW_STATE = {}
  var ARROW_COUNT = 0
  var LAST_SWING_META = {}
  var SKILL_LOCK = {}   // 2026-12-25 스킬 스윙 모션 진행 중 평타 스윙 차단(uuid → 잠금 만료 epoch ms)
  var tickN = 0

  function stateOf(uid) {
    var s = P_STATE[uid]
    if (!s) {
      s = {
        swinging: false, prevSwingTime: 0,
        combo: 0, lastSwingAt: 0, lastWeaponId: '', lastStage: 0, lastHitAt: 0, lastAttackAt: 0, lastDual: false,
        wasUsingBow: false, bowUseId: '', lastShotAt: 0
      }
      P_STATE[uid] = s
    }
    return s
  }

  function trackBowUse(p, st, itemId, now) {
    var using = false
    var useId = ''
    try { using = !!p.isUsingItem() } catch (e0) { using = false }
    if (using) {
      try {
        var u = p.getUseItem()
        useId = stackIdOf(u)
      } catch (e1) { useId = '' }
      if (!useId) useId = itemId
    }
    if (using) {
      st.wasUsingBow = !!(useId && isBowId(useId)) || !!(itemId && isBowId(itemId))
      st.bowUseId = useId || itemId
      return
    }
    if (st.wasUsingBow) {
      var firedId = st.bowUseId || itemId
      st.wasUsingBow = false
      st.bowUseId = ''
      if (firedId && isBowId(firedId) && now - (st.lastShotAt || 0) >= SWING_CD_MS) {
        st.lastShotAt = now
        try { emitBowShot(p, firedId, now) } catch (eB) { warnOnce('bowShot', eB) }
      }
    }
  }

  function tickPlayer(p, now) {
    var uid = uuidStr(p)
    if (!uid) return
    if (entityDimId(p) !== DIM) {
      var so = P_STATE[uid]
      if (so) { so.swinging = false; so.prevSwingTime = 0; so.wasUsingBow = false; so.bowUseId = ''; so.lastAttackAt = 0 }
      clearAttackSpeedMod(p)
      return
    }
    var st = stateOf(uid)
    var sw = false
    var stime = 0
    try { sw = !!p.swinging } catch (e0) { sw = false }
    try { stime = Number(p.swingTime) } catch (e1) { stime = 0 }
    if (!isFinite(stime)) stime = 0
    var fresh = false
    if (sw) {
      if (!st.swinging) fresh = true
      else if (stime < st.prevSwingTime) fresh = true
    }
    st.swinging = sw
    st.prevSwingTime = sw ? stime : 0

    var itemId = heldId(p)
    trackBowUse(p, st, itemId, now)
    enforceAttackSpeed(p, itemId)

    if (!fresh || !itemId) return
    fireSwing(p, st, itemId, now)
  }

  // ── 스윙 1회 발동(콤보 단계 계산 + emitSwing) ─────────────────────
  //   두 경로가 같이 쓴다: ① 바닐라 swing 패킷(swinging/swingTime 변화 — 폴백)
  //                        ② Better Combat 공격 시작 신호(클라 rpg:weapon_fx 패킷 — 주 경로)
  //   Better Combat 2.4.0 은 바닐라 startAttack 을 취소하고 자체 upswing 만 돌려
  //   ServerboundSwingPacket 을 보내지 않으므로(서버 Player.swinging 이 절대 true 가 되지 않는다)
  //   커스텀 무기의 평타 참격은 ②로만 감지된다. 180ms 쿨타임(SWING_CD_MS)이 중복 발동을 막는다.
  function fireSwing(p, st, itemId, now) {
    if (!itemId) return
    if (isBowId(itemId)) return
    // 2026-12-25 — 스킬 「가로 베기」 모션 중에는 평타 스윙을 시작하지 않는다(스킬 모션을 덮어쓰지 않게)
    try {
      var lk = SKILL_LOCK[uuidStr(p)]
      if (lk && now < lk) return
    } catch (eLk0) {}
    // 2026-12-24 공속 쿨다운 엄수 — 무기 공격 속도(1000/attackSpeed ms)가 차기 전에는 스윙·참격 FX·콤보 진행 모두 무시.
    //   활·도구 등 비근접(meleeCooldownStyle=0)은 옛 180ms 가드(SWING_CD_MS)만 둔다.
    var interval = meleeIntervalMs(p, itemId)
    if (st.lastSwingAt && now - st.lastSwingAt < interval) return
    var theme0 = themeOf(p, itemId, '')
    var dual = isRogueDualWield(p, itemId, theme0)
    var style0 = 0
    try { style0 = cmStyleOf(p) } catch (eSw0) { style0 = 0 }
    if (style0 <= 0) style0 = cmStyleOfTheme(theme0)
    // 2026-12-25 — 무기별 콤보 타수: 단검·쌍도·양손검 2타(3타 없음) · 한손검·검방 3타
    var comboLen = cmComboLen(style0, itemId, dual)
    var stage = 0
    // 콤보 유지 창 — 무기 공속이 느린 대검(1150ms)도 콤보가 끊기지 않게 max(1100, 간격+450)
    var comboWindow = Math.max(COMBO_RESET_MS, interval + 450)
    if (st.lastSwingAt && now - st.lastSwingAt <= comboWindow && st.lastWeaponId === itemId && !!st.lastDual === !!dual) {
      stage = (st.combo + 1) % comboLen
    }
    st.combo = stage
    st.lastSwingAt = now
    st.lastWeaponId = itemId
    st.lastStage = stage
    st.lastDual = !!dual
    try { emitSwing(p, itemId, stage, now, dual) } catch (eS) { warnOnce('swing', eS) }
  }

  // ── 2026-12-25 스킬 전용 스윙 모션 (전사 「가로 베기」 계열: whirl_slash — 검 휘두르기 · 넓게 베기 · 수호 회전베기 · 거인 횡베기 · 화염 거인 베기) ──
  //   서버 스킬 시전 순간에 rpg:combat_motion {act:'skill_swing'} 를 주변에 브로드캐스트한다.
  //   클라 CombatMotion.onSkillSwing → 1인칭(FirstPersonSwingRenderer.skillKeys) · 3인칭(CombatRenderHelper.buildSkillKeys)
  //   모두 수평 가로 베기 스윙 모션이 재생된다.
  function skillSwing(p, styleHint, heavy) {
    if (!p) return 0
    var pos = posOf(p)
    if (!pos) return 0
    var itemId = ''
    try { itemId = heldId(p) } catch (e0) { itemId = '' }
    var st = 0
    try { st = cmStyleOf(p) } catch (e1) { st = 0 }
    if (st <= 0) st = 2
    var twoH = (st === 1) && cmIsTwoHandSword(itemId)
    if (heavy && cmIsTwoHandSword(itemId)) twoH = true
    var dur = twoH ? 560 : 470
    var cy = eyeY(p, pos)
    if (!isFinite(cy)) cy = pos.y + 1.62
    var look = hLook(p)
    // 스킬 모션 중에는 p.swing() 이 만든 바닐라 스윙 패킷(weapon_fx swing)이 평타 스윙으로 덮어쓰지 못하게 잠근다
    try { SKILL_LOCK[uuidStr(p)] = Date.now() + dur + 140 } catch (eLk) {}
    try {
      return broadcastCombatMotion(p, {
        act: 'skill_swing', eid: entityIdNum(p), style: st, kind: 0, heavy: twoH ? 1 : 0, dur: dur,
        x: pos.x, y: cy, z: pos.z, yaw: look.yaw, pitch: look.pitch, wk: cmWeaponClass(st, itemId)
      })
    } catch (eSk) { warnOnce('skillSwing', eSk); return 0 }
  }

  // ── Better Combat 공격 시작 패킷 (client_scripts/RpgWeaponFx_Client_v1.js → rpg:weapon_fx) ──
  function onSwingPacket(event) {
    var p = null
    try { p = event.player } catch (e0) {}
    if (!p || !isPlayerLike(p)) return
    if (entityDimId(p) !== DIM) return
    var uid = uuidStr(p)
    if (!uid) return
    var now = Date.now()
    var st = stateOf(uid)
    var itemId = heldId(p)
    if (!itemId) return
    fireSwing(p, st, itemId, now)
  }

  function onServerTick(event) {
    var server = null
    try { server = event.server } catch (e0) {}
    if (!server) return
    var now = Date.now()
    tickN++
    var players = playersOf(server)
    var i, p
    for (i = 0; i < players.length; i++) {
      p = players[i]
      if (!p) continue
      try { tickPlayer(p, now) } catch (eP) { warnOnce('tickP', eP) }
    }
    // 화살 궤적은 2틱마다 한 번만 레벨 엔티티를 훑는다 (틱 부하 절반 · 궤적은 직전 틱 위치→현재 위치 2점)
    if (tickN % ARROW_TRAIL_EVERY === 0) {
      try { tickArrows(server, now) } catch (eA) { warnOnce('arrows', eA) }
    }
    if (tickN % SWEEP_TICKS === 0) {
      try { sweep(now) } catch (eSw) { warnOnce('sweep', eSw) }
    }
  }

  function onAttackEvent(event) {
    var p = null
    try { p = event.entity } catch (e0) {}
    if (!p || !isPlayerLike(p)) { try { p = event.getEntity() } catch (e1) {} }
    if (!p || !isPlayerLike(p)) return
    if (entityDimId(p) !== DIM) return
    var target = null
    try { target = event.getTarget() } catch (e2) {}
    if (!target) return
    var uid = uuidStr(p)
    if (!uid) return
    var now = Date.now()
    var st = stateOf(uid)
    var itemId = heldId(p)
    // 2026-12-24 공속 쿨다운 엄수 — 간격이 차기 전의 광클 타격은 이벤트를 취소해 피해·적중 FX 모두 0
    if (meleeCooldownStyle(p)) {
      var interval = meleeIntervalMs(p, itemId)
      if (st.lastAttackAt && now - st.lastAttackAt < interval) {
        try { if (typeof event.setCanceled === 'function') event.setCanceled(true) } catch (eCancel) {}
        return
      }
      st.lastAttackAt = now
    } else if (st.lastHitAt && now - st.lastHitAt < HIT_CD_MS) {
      return
    }
    st.lastHitAt = now
    var theme = themeOf(p, itemId, '')
    var stageHint = (st.lastSwingAt && now - st.lastSwingAt < 450) ? st.lastStage : 0
    try { emitHitRing(p, theme, target, stageHint, now) } catch (eH) { warnOnce('hit', eH) }
  }

  function sweep(now) {
    var k
    for (k in P_STATE) {
      if (!P_STATE.hasOwnProperty(k)) continue
      if (now - (P_STATE[k].lastSwingAt || 0) > 60000 && now - (P_STATE[k].lastHitAt || 0) > 60000 && now - (P_STATE[k].lastShotAt || 0) > 60000) {
        delete P_STATE[k]
      }
    }
    for (k in ARROW_STATE) {
      if (!ARROW_STATE.hasOwnProperty(k)) continue
      if (ARROW_STATE[k].age > ARROW_MAX_AGE_TICKS) {
        delete ARROW_STATE[k]
        ARROW_COUNT--
      }
    }
    if (ARROW_COUNT < 0) ARROW_COUNT = 0
    for (k in LAST_SWING_META) {
      if (!LAST_SWING_META.hasOwnProperty(k)) continue
      if (!P_STATE[k]) delete LAST_SWING_META[k]
    }
  }

  try {
    if (typeof ServerEvents !== 'undefined' && ServerEvents && typeof ServerEvents.tick === 'function') {
      ServerEvents.tick(function (event) {
        try { onServerTick(event) } catch (eTick) { warnOnce('tick', eTick) }
      })
    }
  } catch (eRegTick) { warnOnce('tickReg', eRegTick) }

  try {
    if (typeof NativeEvents !== 'undefined' && NativeEvents && typeof NativeEvents.onEvent === 'function') {
      NativeEvents.onEvent('net.neoforged.neoforge.event.entity.player.AttackEntityEvent', function (event) {
        try { onAttackEvent(event) } catch (eAtk) { warnOnce('attack', eAtk) }
      })
    }
  } catch (eRegAtk) { warnOnce('attackReg', eRegAtk) }

  // Better Combat 공격 시작 신호 (클라 RpgWeaponFx_Client_v1.js → rpg:weapon_fx { act:'swing' }).
  // Better Combat 은 바닐라 swing 패킷을 보내지 않으므로 이 패킷이 평타 스윙 이펙트의 주 경로다.
  try {
    if (typeof NetworkEvents !== 'undefined' && NetworkEvents && typeof NetworkEvents.dataReceived === 'function') {
      NetworkEvents.dataReceived('rpg:weapon_fx', function (event) {
        try {
          var act = ''
          try { act = String(event.data.getString('act')) } catch (eD0) { act = '' }
          if (act === 'swing' || act === '') onSwingPacket(event)
        } catch (ePkt) { warnOnce('swingPkt', ePkt) }
      })
    }
  } catch (eRegPkt) { warnOnce('swingPktReg', eRegPkt) }

  var API = {
    VERSION: VERSION,
    MAX_PARTICLES_PER_SWING: MAX_PARTICLES_PER_SWING,
    MAX_PARTICLES_PER_HIT: MAX_PARTICLES_PER_HIT,
    MAX_PARTICLES_PER_SHOT: MAX_PARTICLES_PER_SHOT,
    MAX_ARROW_TICK_PARTICLES: MAX_ARROW_TICK_PARTICLES,
    MAX_ARROW_PER_TICK: MAX_ARROW_PER_TICK,
    MAX_ARROWS_TRACKED: MAX_ARROWS_TRACKED,
    SWING_CD_MS: SWING_CD_MS,
    HIT_CD_MS: HIT_CD_MS,
    COMBO_RESET_MS: COMBO_RESET_MS,
    DEFAULT_ATTACK_INTERVAL_MS: DEFAULT_ATTACK_INTERVAL_MS,
    ATTACK_TICK_MS: ATTACK_TICK_MS,
    attackSpeedOf: attackSpeedOfItem,
    attackIntervalOf: attackIntervalOfItem,
    meleeIntervalMs: meleeIntervalMs,
    VFX_RADIUS: VFX_RADIUS,
    CH_PACKET: 'rpg:weapon_fx',
    swingFromPacket: function (p) { return onSwingPacket({ player: p }) },
    dustAvailable: function () { return DUST_OK },
    themeOf: function (p, itemId, jobHint) { return themeOf(p, itemId || '', jobHint || '') },
    lastSwingMeta: function (p) { return LAST_SWING_META[uuidStr(p)] || null },
    skillSwing: skillSwing,
    isTwoHandSword: cmIsTwoHandSword,
    comboLenOf: cmComboLen,
    resetState: function () {
      P_STATE = {}; ARROW_STATE = {}; ARROW_COUNT = 0; LAST_SWING_META = {}; SKILL_LOCK = {}; tickN = 0
    },
    palette: PAL,
    elementPalette: ELEMENT_PAL
  }
  try {
    var SK = (typeof global !== 'undefined' && global) ? global.RpgSkill : null
    if (SK) SK.weaponFx = API
  } catch (eAttach) { warnOnce('attach', eAttach) }

  console.info(TAG + ' 로드 완료 v1 — RRPG 무기 평타 스윙(3타 콤보)·적중 스파크 링·활 발사/화살 궤적 · Dust 폴백 · 스윙 36/적중 24/화살 틱 36 상한 · 180ms 쿨타임')
})()
