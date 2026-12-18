// kubejs/server_scripts/Greatsword_Server_v1.js
// 몬스터헌터식 모아베기 → 강 모아베기 → 참 모아베기 (좌클릭 홀드 차징)
//
// 사용법:
//   좌클릭 꾹 누르기 : 차징 시작 (0.5초/1.0초/1.5초 단계, 1.5초가 풀차징)
//   좌클릭 떼기      : 모아베기 내려찍기 발동 — 전방 3.5블록 부채꼴 광역 타격
//   내려찍은 뒤 1초 안에 다시 꾹 누르기 : 다음 단계(강 → 참)로 연결. 놓치면 1단계 리셋.
//   짧게 클릭(0.3초 미만) : 공격 없음 (모아베기도, 일반 타격 데미지도 나가지 않는다).
//
// 차징 중 일반 타격은 막지 않는다. 다만 짧은 클릭에 공격이 나가지 않도록,
// 누른 뒤 0.3초가 지나기 전의 일반 타격만 무효로 한다 (아래 beforeHurt 참고).
//
// 양손 무기라 방패 착용 불가: 대검을 들면 보조손 방패가 인벤토리로 강제 해제된다.
// 우클릭 꾹 누르기 = 검신 가드 (몬헌식): 정면에서 오는 피해 80% 감소,
// 막을 때마다 대검 내구도 1 소모. 뒤에서 맞는 피해·낙하 등은 못 막는다.
// 차징 시간은 서버가 패킷 도착 시각으로 재므로 클라이언트 위조로 늘릴 수 없다.
//
// 단계 배율: 모아베기 x1.6 / 강 모아베기 x2.2 / 참 모아베기 x3.2
// 차징 배율: 0.3초 x1.0 / 0.5초 x1.4 / 1.0초 x1.9 / 1.5초 이상 x2.5 (최대)
// 예) 참 모아베기 풀차징 = 공격력 x3.2 x2.5 = x8.0 (공격력 12 기준 약 96)
// 참 모아베기는 몬헌처럼 2타로 나뉜다: 약한 1타(25%) 뒤 0.35초 뒤 본타(75%).
// 기본 공격력은 플레이어 공격력 속성 총값(강화 보너스 포함)을 읽는다.
(() => {
  var ITEM = 'kubejs:iron_greatsword'
  var STAGES = [
    { name: '모아베기', mult: 1.6 },
    { name: '강 모아베기', mult: 2.2 },
    { name: '참 모아베기', mult: 3.2 }
  ]
  var MIN_HOLD_MS = 300     // 이보다 짧으면 짧은 클릭 (공격 없음)
  var CHAIN_MS = 1000       // 다음 단계 연결 창 (내려찍은 뒤 1초)
  var SLAM_RANGE = 3.5
  var SLAM_COS = 0.5        // 전방 ±60도 (cos 60°)
  var state = {} // uuid -> {charging, stage, start, nextStage, chainUntil, slammingUntil}

  var McParticleTypes = null
  try { McParticleTypes = Java.loadClass('net.minecraft.core.particles.ParticleTypes') } catch (ePt) { McParticleTypes = null }
  var McSoundEvents = null
  try { McSoundEvents = Java.loadClass('net.minecraft.sounds.SoundEvents') } catch (eSe) { McSoundEvents = null }
  var McSoundSource = null
  try { McSoundSource = Java.loadClass('net.minecraft.sounds.SoundSource') } catch (eSrc) { McSoundSource = null }
  var McAttributes = null
  try { McAttributes = Java.loadClass('net.minecraft.world.entity.ai.attributes.Attributes') } catch (eAt) { McAttributes = null }

  function safe(label, fn) {
    try { return fn() } catch (e) { console.error('[Greatsword] ' + label + ': ' + e) }
  }
  function now() { return Date.now() }
  function keyOf(player) {
    try { return String(player.uuid) } catch (e) { return String(player.username) }
  }
  function stOf(player) {
    var k = keyOf(player)
    if (!state[k]) state[k] = { charging: false, stage: 0, start: 0, nextStage: 0, chainUntil: 0, slammingUntil: 0, guarding: false }
    return state[k]
  }
  function holding(player) {
    try { return String(player.mainHandItem.id) === ITEM } catch (e) { return false }
  }
  function chargeMult(ms) {
    if (ms >= 1500) return 2.5
    if (ms >= 1000) return 1.9
    if (ms >= 500) return 1.4
    return 1.0
  }
  function tell(player, msg) {
    try { player.tell(Text.gold('[대검] ' + msg)) } catch (e) {}
  }
  function attackPower(player) {
    // 강화 보너스가 붙은 공격력 속성 총값. 못 읽으면 대검 기본값 12.
    try {
      if (McAttributes && McAttributes.ATTACK_DAMAGE) {
        var v = Number(player.getAttributeTotalValue(McAttributes.ATTACK_DAMAGE))
        if (isFinite(v) && v > 0) return v
      }
    } catch (e) {}
    return 12
  }
  function fx(player, stage) {
    try {
      var lv = player.level
      var x = player.x, y = player.y, z = player.z
      var yaw = Number(player.yaw) * Math.PI / 180
      var fx2 = x - Math.sin(yaw) * 2.0
      var fz2 = z + Math.cos(yaw) * 2.0
      if (lv && McParticleTypes && typeof lv.sendParticles === 'function') {
        try { lv.sendParticles(McParticleTypes.SWEEP_ATTACK, fx2, y + 1.0, fz2, 3 + stage * 2, 0.6, 0.3, 0.6, 0) } catch (e1) {}
        try { lv.sendParticles(McParticleTypes.CRIT, fx2, y + 0.8, fz2, 10 + stage * 8, 0.7, 0.4, 0.7, 0.2) } catch (e2) {}
      }
      if (lv && McSoundEvents && McSoundSource && typeof lv.playSound === 'function') {
        var ev = McSoundEvents.PLAYER_ATTACK_SWEEP
        try { if (ev && typeof ev.value === 'function') ev = ev.value() } catch (e3) {}
        if (ev) lv.playSound(null, x, y + 1.0, z, ev, McSoundSource.PLAYERS, 1.2, 0.7 - stage * 0.1)
      }
    } catch (e) {}
  }
  function entitiesNear(player) {
    var out = []
    try {
      var all = player.level.getAllEntities()
      if (!all) return out
      var n = 0
      try { n = all.size() } catch (e) { n = all.length || 0 }
      for (var i = 0; i < n; i++) {
        var e = null
        try { e = all.get(i) } catch (e2) { e = all[i] }
        if (e) out.push(e)
      }
    } catch (e3) {}
    return out
  }
  function hurtTarget(player, target, dmg) {
    try { target.invulnerableTime = 0 } catch (e0) {}
    try {
      var src = player.damageSources().playerAttack(player)
      if (target.hurt(src, dmg)) return true
    } catch (e1) {}
    try { if (target.hurt(dmg)) return true } catch (e2) {}
    try { target.attack(dmg); return true } catch (e3) {}
    return false
  }
  var pendingHits = [] // 참 모아베기 본타 예약 {player, stageIdx, dmg, due}
  function applyHit(player, stageIdx, dmg) {
    fx(player, stageIdx)
    var yaw = Number(player.yaw) * Math.PI / 180
    var lookX = -Math.sin(yaw), lookZ = Math.cos(yaw)
    var hits = 0
    var list = entitiesNear(player)
    for (var i = 0; i < list.length; i++) {
      var e = list[i]
      try {
        if (e === player) continue
        var alive = true
        try { alive = e.isAlive() } catch (eA) {}
        if (!alive) continue
        var isLiving = false
        try { isLiving = typeof e.getHealth === 'function' } catch (eL) {}
        if (!isLiving) continue
        var dx = Number(e.x) - Number(player.x)
        var dy = Number(e.y) - Number(player.y)
        var dz = Number(e.z) - Number(player.z)
        var dist2 = dx * dx + dz * dz
        if (dist2 > SLAM_RANGE * SLAM_RANGE || dy < -2 || dy > 3) continue
        var dist = Math.sqrt(dist2)
        if (dist > 0.5 && (dx * lookX + dz * lookZ) / dist < SLAM_COS) continue
        if (hurtTarget(player, e, dmg)) {
          hits++
          try { e.knockback(0.6 + stageIdx * 0.3, -lookX, -lookZ) } catch (eK) {}
        }
      } catch (eE) {}
    }
    return hits
  }
  function slam(player, st, ms) {
    var stage = STAGES[st.stage]
    var mult = stage.mult * chargeMult(ms)
    var dmg = attackPower(player) * mult
    var isTrue = st.stage >= 2
    st.slammingUntil = now() + (isTrue ? 900 : 500)
    // 참 모아베기: 약한 1타 먼저, 본타는 0.35초 뒤 (몬헌 모션)
    var hits = applyHit(player, st.stage, isTrue ? dmg * 0.25 : dmg)
    if (isTrue) pendingHits.push({ player: player, stageIdx: st.stage, dmg: dmg * 0.75, due: now() + 350 })
    // 내구도 소모 2 (광역 무기값)
    try {
      var it = player.mainHandItem
      if (it && typeof it.damage === 'number') it.damage = it.damage + 2
    } catch (eD) {}
    tell(player, stage.name + ' 내려찍기! x' + mult.toFixed(1) +
      (hits > 0 ? ' — ' + hits + '마리 적중' : ' — 빗나감') +
      (st.nextStage > 0 ? ' · 1초 안에 다시 꾹 누르면 ' + STAGES[st.nextStage].name : ''))
    st.chainUntil = now() + CHAIN_MS
  }

  function guardFx(player) {
    try {
      var lv = player.level
      if (lv && McSoundEvents && McSoundSource && typeof lv.playSound === 'function') {
        var ev = McSoundEvents.SHIELD_BLOCK
        try { if (ev && typeof ev.value === 'function') ev = ev.value() } catch (e3) {}
        if (ev) lv.playSound(null, player.x, player.y + 1.0, player.z, ev, McSoundSource.PLAYERS, 1.0, 0.9)
      }
      if (lv && McParticleTypes && typeof lv.sendParticles === 'function') {
        var yaw = Number(player.yaw) * Math.PI / 180
        lv.sendParticles(McParticleTypes.CRIT, player.x - Math.sin(yaw) * 0.8, player.y + 1.2, player.z + Math.cos(yaw) * 0.8, 6, 0.3, 0.3, 0.3, 0.1)
      }
    } catch (e) {}
  }
  // 양손 무기: 대검을 들면 보조손 방패를 인벤토리로 강제 해제 (자리 없으면 드롭)
  function unequipShield(player) {
    try {
      if (!holding(player)) return
      var off = player.offHandItem
      if (!off) return
      var id = String(off.id || '')
      var path = id.indexOf(':') >= 0 ? id.substring(id.indexOf(':') + 1) : id
      if (path !== 'shield' && path.indexOf('_shield') < 0 && path.indexOf('shield_') !== 0) return
      var inv = null
      try { inv = player.inventory } catch (eI) {}
      var moved = false
      if (inv) {
        var copy = null
        try { copy = off.copy() } catch (eC) {}
        if (copy) {
          try { inv.add(copy) } catch (eA) {}
          try { moved = copy.isEmpty() || Number(copy.count) <= 0 } catch (eM) {}
        }
      }
      if (!moved) {
        try { player.drop(off.copy(), false); moved = true } catch (eD) {}
      }
      if (!moved) return
      var cleared = false
      try { inv.offhand.set(0, Item.of('minecraft:air')); cleared = true } catch (eS) {}
      if (!cleared) {
        try {
          var ES = Java.loadClass('net.minecraft.world.entity.EquipmentSlot')
          player.setItemSlot(ES.OFFHAND, Item.of('minecraft:air'))
        } catch (eS2) {}
      }
      tell(player, '양손 무기라 방패를 해제했습니다. 우클릭으로 검신 가드가 됩니다.')
    } catch (e) {}
  }

  NetworkEvents.dataReceived('greatsword:charge_start', event => safe('charge_start', () => {
    var player = event.player
    if (!player || !holding(player)) return
    var st = stOf(player)
    if (st.charging || st.guarding) return
    var t = now()
    st.stage = (t <= st.chainUntil) ? st.nextStage : 0
    st.charging = true
    st.start = t
    tell(player, STAGES[st.stage].name + ' 차징 중… 떼면 내려찍기')
  }))

  NetworkEvents.dataReceived('greatsword:charge_release', event => safe('charge_release', () => {
    var player = event.player
    if (!player) return
    var st = stOf(player)
    if (!st.charging) return
    st.charging = false
    var ms = now() - st.start
    if (ms < MIN_HOLD_MS || !holding(player)) return // 짧은 클릭 = 공격 없음
    st.nextStage = st.stage >= 2 ? 0 : st.stage + 1
    slam(player, st, ms)
  }))

  NetworkEvents.dataReceived('greatsword:charge_cancel', event => safe('charge_cancel', () => {
    var player = event.player
    if (!player) return
    var st = stOf(player)
    st.charging = false
    st.chainUntil = 0
    st.nextStage = 0
  }))

  NetworkEvents.dataReceived('greatsword:guard_start', event => safe('guard_start', () => {
    var player = event.player
    if (!player || !holding(player)) return
    var st = stOf(player)
    st.charging = false // 가드가 차징보다 우선
    st.guarding = true
  }))

  NetworkEvents.dataReceived('greatsword:guard_end', event => safe('guard_end', () => {
    var player = event.player
    if (!player) return
    stOf(player).guarding = false
  }))

  // 짧은 클릭 공격 없음: 누른 뒤 0.3초가 지나기 전의 일반 타격만 무효.
  // 차징이 0.3초를 넘긴 뒤의 일반 타격은 막지 않고 그대로 통과시킨다.
  // 차징 시작 패킷보다 공격 패킷이 먼저 도착할 수 있어, 차징 중이 아닐 때의
  // 일반 타격도 무효로 한다 (내려찍기 자체 데미지는 slammingUntil 로 통과).
  EntityEvents.beforeHurt(event => safe('beforeHurt', () => {
    var source = null
    try { source = event.source } catch (e) { try { source = event.getSource() } catch (e2) {} }
    if (!source) return
    var attacker = null
    try { attacker = source.getEntity() } catch (e3) {}
    // ── 검신 가드: 맞는 쪽이 대검 가드 중이고 정면에서 오면 피해 80% 감소 ──
    try {
      var victim = null
      try { victim = event.entity } catch (eV) {}
      if (!victim) { try { victim = event.getEntity() } catch (eV2) {} }
      var vIsPlayer = false
      try { vIsPlayer = victim && victim.isPlayer() } catch (eV3) {}
      if (vIsPlayer && attacker && attacker !== victim && holding(victim)) {
        var vst = state[keyOf(victim)]
        if (vst && vst.guarding) {
          var dx = Number(attacker.x) - Number(victim.x)
          var dz = Number(attacker.z) - Number(victim.z)
          var dist = Math.sqrt(dx * dx + dz * dz)
          var vyaw = Number(victim.yaw) * Math.PI / 180
          var front = dist < 0.5 || (dx * -Math.sin(vyaw) + dz * Math.cos(vyaw)) / dist > 0
          if (front) {
            var dmg = NaN
            try { dmg = Number(event.getDamage()) } catch (eD1) {}
            if (isNaN(dmg)) { try { dmg = Number(event.damage) } catch (eD2) {} }
            if (isFinite(dmg) && dmg > 0) {
              try { event.setDamage(dmg * 0.2) } catch (eD3) {
                try { event.damage = dmg * 0.2 } catch (eD4) {}
              }
              try {
                var git = victim.mainHandItem
                if (git && typeof git.damage === 'number') git.damage = git.damage + 1
              } catch (eD5) {}
              guardFx(victim)
              var gdirect = null
              try { gdirect = source.getDirectEntity() } catch (eD6) {}
              if (gdirect === attacker && dist > 0.5) {
                try { attacker.knockback(0.35, -dx / dist, -dz / dist) } catch (eD7) {}
              }
              return
            }
          }
        }
      }
    } catch (eG) {}
    if (!attacker) return
    var isPlayer = false
    try { isPlayer = attacker.isPlayer() } catch (e4) {}
    if (!isPlayer || !holding(attacker)) return
    var direct = null
    try { direct = source.getDirectEntity() } catch (e5) {}
    if (direct && direct !== attacker) return // 투사체 제외
    var st = state[keyOf(attacker)]
    var t = now()
    if (st && t <= st.slammingUntil) return // 내려찍기 자체 데미지
    if (st && st.charging && t - st.start >= MIN_HOLD_MS) return // 차징 중 일반 타격 허용
    try { event.cancel() } catch (e6) {
      try { event.setDamage(0) } catch (e7) {}
    }
  }))

  PlayerEvents.tick(event => safe('tick', () => {
    var player = event.player
    if (!player) return
    // 참 모아베기 본타 예약 처리
    for (var i = pendingHits.length - 1; i >= 0; i--) {
      if (pendingHits[i].player === player && now() >= pendingHits[i].due) {
        var ph = pendingHits.splice(i, 1)[0]
        if (holding(player)) applyHit(player, ph.stageIdx, ph.dmg)
      }
    }
    if (player.age % 10 !== 0) return
    unequipShield(player)
    var st = state[keyOf(player)]
    if (st && st.guarding && !holding(player)) st.guarding = false
    if (!st || !st.charging) return
    if (!holding(player) || now() - st.start > 10000) {
      st.charging = false
      st.chainUntil = 0
      st.nextStage = 0
    }
  }))
})()
