// kubejs/server_scripts/RpgPotion_Server_v1.js
// 🧪 RRPG 전투 물약 서버 — 우클릭 즉시 회복 · 쿨타임 · 소리/파티클 (추가 7 · 2026-12-22)
//   필요: startup_scripts/RpgPotion_Shared_v1.js (물약 표 · 쿨타임 · 툴팁)
//         startup_scripts/RpgJob_Shared_v1.js · RpgLevel_Shared_v1.js (마나 최대치 · 마나 저장 키)
//
// ── 동작 ─────────────────────────────────────────────────────────
//   · RRPG 차원(kubejs:rrpg) 안에서만 사용할 수 있다 (생활 월드에서는 안내만, 미소모).
//   · 우클릭(주손) → 효과 적용 → 1개 소모 → 같은 종류의 쿨타임 시작.
//       체력 물약: 체력 +8 / +16 / +28 즉시 회복 · 12 / 15 / 20초 (같은 체력 물약끼리 공유)
//       마나 물약: 마나 +25 / +45 / +80 즉시 회복 · 12 / 15 / 20초 (법사·도사만, 최대치에서 멈춤)
//       전투 비약: 60초간 공격력 +3(전투의 비약) / 방어력 +4(수호의 비약) · 25초 공유
//   · 이미 가득 찬 체력/마나, 마나를 쓰지 않는 직업의 마나 물약은 소모하지 않고 안내만 한다.
//   · 쿨타임은 persistentData long `raks_potion_cd_<heal|mana|tonic>`(종료 ms).
//     비약 효과 종료 시각은 `raks_potion_atk_until` · `raks_potion_armor_until`.
//     속성 모디파이어 id: raks:potion_atk(ATTACK_DAMAGE +3) · raks:potion_armor(ARMOR +4).
//   · 비약 효과는 RRPG 차원을 벗어나거나 시간이 끝나면 즉시 뗀다.
//
//   Rhino 규칙: var 만 · 화살표 함수/템플릿 금지.
(function () {
  var P = (typeof global !== 'undefined' && global) ? global.RpgPotion : null
  if (!P) {
    console.error('[RPG물약] startup_scripts/RpgPotion_Shared_v1.js 가 없습니다. 파일을 넣고 게임을 "재시작"하세요.')
    return
  }
  var J = (typeof global !== 'undefined' && global) ? global.RpgJob : null
  var R = (typeof global !== 'undefined' && global) ? global.RpgLevel : null
  var TAG = '[RPG물약]'
  var DIM = P.DIM
  var K_JOB = 'raks_job'
  var K_MANA = 'raks_job_mana'
  var K_LEVEL = 'raks_rpg_level'
  var K_UNTIL_ATK = 'raks_potion_atk_until'
  var K_UNTIL_ARMOR = 'raks_potion_armor_until'
  var ATTR_ATK = 'ATTACK_DAMAGE'
  var ATTR_ARMOR = 'ARMOR'
  var ID_ATK = 'raks:potion_atk'
  var ID_ARMOR = 'raks:potion_armor'

  var WARNED = {}
  function warnOnce(key, err) {
    if (WARNED[key]) return
    WARNED[key] = true
    try { console.error(TAG + ' ' + key + ' 오류: ' + err) } catch (e) {}
  }
  function safe(label, fn) {
    try { return fn() } catch (e) { warnOnce(label, e); return null }
  }
  function loadClass(name) {
    try { return Java.loadClass(name) } catch (e) { return null }
  }
  var AttributesCls = loadClass('net.minecraft.world.entity.ai.attributes.Attributes')
  var OperationCls = loadClass('net.minecraft.world.entity.ai.attributes.AttributeModifier$Operation')
  var ResourceLocationCls = loadClass('net.minecraft.resources.ResourceLocation')
  var ParticleTypes = loadClass('net.minecraft.core.particles.ParticleTypes')
  var SoundEvents = loadClass('net.minecraft.sounds.SoundEvents')
  var SoundSource = loadClass('net.minecraft.sounds.SoundSource')
  var OP_ADD = OperationCls ? OperationCls.ADD_VALUE : null

  function rl(path) {
    if (!ResourceLocationCls) return null
    try { return ResourceLocationCls.parse(path) } catch (e) {}
    try {
      var cut = path.indexOf(':')
      return ResourceLocationCls.fromNamespaceAndPath(path.substring(0, cut), path.substring(cut + 1))
    } catch (e2) {}
    return null
  }

  // ── 공통 도우미 ──────────────────────────────────────────────────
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
    if (d) return d
    try { d = levelDimId(ent.getLevel()) } catch (e2) {}
    return d
  }
  function isPlayerLike(x) {
    if (!x || typeof x === 'boolean') return false
    try { if (x.player === true) return true } catch (e) {}
    try { if (x.inventory) return true } catch (e2) {}
    return false
  }
  function collectInto(src, out) {
    if (!src) return
    try {
      if (typeof src.size === 'function' && typeof src.get === 'function') {
        var n = Number(src.size())
        var a
        for (a = 0; a < n; a++) out.push(src.get(a))
        return
      }
    } catch (e1) {}
    try {
      var it = src.iterator()
      while (it.hasNext()) out.push(it.next())
      return
    } catch (e2) {}
    try {
      if (src.length !== undefined) {
        var b
        for (b = 0; b < src.length; b++) out.push(src[b])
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
  function actionBar(p, text) { try { p.displayClientMessage(Text.of(String(text)), true) } catch (e) {} }
  function stackId(st) {
    if (!st) return ''
    try { if (typeof st.isEmpty === 'function' && st.isEmpty()) return '' } catch (e0) {}
    try { return String(st.id) } catch (e1) {}
    try { return String(st.getId()) } catch (e2) {}
    return ''
  }
  function stackCount(st) {
    var n = NaN
    try { n = Number(st.count) } catch (e0) {}
    if (!isFinite(n)) { try { n = Number(st.getCount()) } catch (e1) { n = NaN } }
    if (!isFinite(n)) return 0
    return Math.max(0, Math.floor(n))
  }
  function pdStr(p, key) {
    try { return String(p.persistentData.getString(key) || '') } catch (e0) { return '' }
  }
  function pdInt(p, key, defVal) {
    try {
      var v = Number(p.persistentData.getInt(key))
      if (isFinite(v)) return Math.floor(v)
    } catch (e) {}
    return defVal
  }
  function pdDouble(p, key, defVal) {
    try {
      var v = Number(p.persistentData.getDouble(key))
      if (isFinite(v)) return v
    } catch (e) {}
    return defVal
  }
  function pdLong(p, key) {
    try { return Number(p.persistentData.getLong(key)) || 0 } catch (e1) {
      try { return Number(p.persistentData.getDouble(key)) || 0 } catch (e2) {}
    }
    return 0
  }
  function levelOf(p) {
    var lv = pdInt(p, K_LEVEL, 1)
    if (!(lv >= 1)) lv = 1
    if (R && lv > R.MAX_LEVEL) lv = R.MAX_LEVEL
    return lv
  }

  // ── 효과음 · 파티클 ──────────────────────────────────────────────
  function soundOf(name) {
    if (!SoundEvents) return null
    try {
      var ev = SoundEvents[name]
      if (ev === undefined || ev === null) return null
      try { if (typeof ev.value === 'function') ev = ev.value() } catch (e1) {}
      return ev
    } catch (e2) { return null }
  }
  function fxSound(p, name, volume, pitch) {
    try {
      var ev = soundOf(name)
      if (!ev) return
      var src = SoundSource ? SoundSource.PLAYERS : null
      var lv = null
      try { lv = p.level } catch (e0) {}
      if (lv && typeof lv.playSound === 'function') {
        lv.playSound(null, Number(p.x), Number(p.y) + 1, Number(p.z), ev, src, Number(volume) || 1, Number(pitch) || 1)
        return
      }
      if (typeof p.playNotifySound === 'function') p.playNotifySound(ev, src, Number(volume) || 1, Number(pitch) || 1)
    } catch (e) {}
  }
  function fxParticle(p, name, count, spread) {
    try {
      if (!ParticleTypes) return
      var pt = ParticleTypes[name]
      if (pt === undefined || pt === null) return
      var lv = null
      try { lv = p.level } catch (e0) {}
      if (!lv || typeof lv.sendParticles !== 'function') return
      lv.sendParticles(pt, Number(p.x), Number(p.y) + 1.0, Number(p.z), Math.max(1, Math.floor(count)), spread, spread * 0.6, spread, 0.02)
    } catch (e1) {}
  }

  // ── 속성 모디파이어 (비약) ────────────────────────────────────────
  function attrHolder(attrName) {
    if (!AttributesCls) return null
    try { return AttributesCls[attrName] || null } catch (e) { return null }
  }
  function setModifier(ent, attrName, idPath, amount, op) {
    var holder = attrHolder(attrName)
    var id = rl(idPath)
    if (!holder || !id || !op) return false
    try { ent.removeAttribute(holder, id) } catch (e0) {
      try {
        var inst0 = ent.getAttribute(holder)
        if (inst0) inst0.removeModifier(id)
      } catch (e0b) {}
    }
    if (!amount) return true
    try {
      ent.modifyAttribute(holder, id, Number(amount), op)
      return true
    } catch (e1) {}
    try {
      var AM = loadClass('net.minecraft.world.entity.ai.attributes.AttributeModifier')
      var inst = ent.getAttribute(holder)
      if (AM && inst) {
        inst.addTransientModifier(new AM(id, Number(amount), op))
        return true
      }
    } catch (e2) { warnOnce('modifier_' + idPath, e2) }
    return false
  }
  function removeModifier(ent, attrName, idPath) {
    return setModifier(ent, attrName, idPath, 0, OP_ADD)
  }

  // ── 마나 (법사·도사) ─────────────────────────────────────────────
  function isManaWeapon(p, jobId) {
    var id = stackId(p.mainHandItem)
    if (!id) return false
    if (J && typeof J.gearOf === 'function') {
      try {
        var info = J.gearOf(id)
        if (info && info.slot === 0 && info.job && info.job.id === jobId) return true
      } catch (e0) {}
    }
    var C = (typeof global !== 'undefined' && global) ? global.RpgCustomWeapons : null
    if (C && typeof C.weaponOf === 'function') {
      try {
        var w = C.weaponOf(id)
        if (w && w.job === jobId) return true
      } catch (e1) {}
    }
    return false
  }
  function manaMaxOf(p, jobId) {
    if (!J) return 0
    var base = J.manaMax(levelOf(p))
    if (jobId === 'mage' && isManaWeapon(p, 'mage')) base += 20
    return base
  }

  // ── 물약 1개 소모 ────────────────────────────────────────────────
  // 우클릭 이벤트의 스택(event.item)을 먼저 줄이고, 안 줄었으면 주손 스택(p.mainHandItem)을
  // 한 번 더 줄여 본다(이벤트 스택이 사본이어도 실제 손 물약이 사라지게).
  function consumeOne(p, st) {
    if (!st) return false
    var id = stackId(st)
    var before = stackCount(st)
    if (before < 1) return false
    try {
      if (typeof st.shrink === 'function') st.shrink(1)
      else if (typeof st.setCount === 'function') st.setCount(Math.max(0, before - 1))
    } catch (e0) {}
    if (stackCount(st) >= before) {
      try { if (typeof st.setCount === 'function') st.setCount(Math.max(0, before - 1)) } catch (e1) {}
    }
    var afterSt = stackCount(st)
    if (afterSt >= before) {
      try {
        var mh = p.mainHandItem
        if (mh && stackId(mh) === id) {
          var mhCount = stackCount(mh)
          if (mhCount >= 1) {
            if (typeof mh.shrink === 'function') mh.shrink(1)
            if (stackCount(mh) >= mhCount && typeof mh.setCount === 'function') mh.setCount(Math.max(0, mhCount - 1))
            if (mh === st) afterSt = stackCount(mh)
          }
        }
      } catch (e2) {}
    }
    try { if (p.inventory && typeof p.inventory.setChanged === 'function') p.inventory.setChanged() } catch (e3) {}
    try { if (p.containerMenu && typeof p.containerMenu.broadcastChanges === 'function') p.containerMenu.broadcastChanges() } catch (e4) {}
    try { if (p.inventoryMenu && typeof p.inventoryMenu.broadcastChanges === 'function') p.inventoryMenu.broadcastChanges() } catch (e5) {}
    return stackCount(st) < before
  }
  function setCooldown(p, potion) {
    var key = P.cooldownKey(potion)
    try { p.persistentData.putLong(key, Date.now() + potion.cooldownMs) } catch (e0) {}
  }
  function secText(ms) {
    var s = Math.ceil((Number(ms) || 0) / 100) / 10
    return s.toFixed(1)
  }

  // ── 우클릭 처리 ──────────────────────────────────────────────────
  function onRightClick(event) {
    var p = null
    try { p = event.player } catch (e0) {}
    if (!p || !isPlayerLike(p)) return
    var hand = ''
    try { hand = String(event.hand) } catch (e1) { hand = '' }
    if (hand.indexOf('OFF') >= 0) return
    var st = null
    try { st = event.item } catch (e2) { st = null }
    if (!st) { try { st = p.mainHandItem } catch (e3) { st = null } }
    var potion = P.itemOf(stackId(st))
    if (!potion) return
    if (entityDimId(p) !== DIM) {
      actionBar(p, '§c[물약] RRPG 차원에서만 사용할 수 있어요.')
      return
    }
    var now = Date.now()
    var cdEnd = pdLong(p, P.cooldownKey(potion))
    if (cdEnd > now) {
      actionBar(p, '§e[물약] ' + P.catLabel(potion.cat) + ' 쿨타임 ' + secText(cdEnd - now) + '초 남았어요.')
      return
    }
    var ok = false
    if (potion.effect === 'hp') {
      var maxHp = Number(p.getMaxHealth())
      var hp = Number(p.getHealth())
      if (!(maxHp > 0)) return
      if (hp >= maxHp - 0.01) {
        actionBar(p, '§e[물약] 이미 체력이 가득 차 있어요.')
        return
      }
      var nextHp = Math.min(maxHp, hp + potion.value)
      p.setHealth(nextHp)
      var healed = Math.round((nextHp - hp) * 10) / 10
      ok = true
      fxSound(p, 'BLOCK_BREWING_STAND_BREW', 0.9, 1.15)
      fxParticle(p, 'HEART', 6, 0.45)
      actionBar(p, '§a[물약] ' + potion.name + ' — 체력 +' + healed + ' §7(' + Math.round(nextHp) + ' / ' + Math.round(maxHp) + ')')
    } else if (potion.effect === 'mp') {
      if (!J) return
      var jobId = pdStr(p, K_JOB)
      if (!J.jobById(jobId) || !J.usesMana(jobId)) {
        actionBar(p, '§c[물약] 마나 물약은 마나를 쓰는 직업(법사·도사)만 사용할 수 있어요.')
        return
      }
      var maxMana = manaMaxOf(p, jobId)
      var cur = pdDouble(p, K_MANA, 0)
      if (maxMana <= 0) return
      if (cur >= maxMana - 0.01) {
        actionBar(p, '§e[물약] 이미 마나가 가득 차 있어요.')
        return
      }
      var next = Math.min(maxMana, cur + potion.value)
      try { p.persistentData.putDouble(K_MANA, next) } catch (e0) {}
      var gained = Math.round((next - cur) * 10) / 10
      ok = true
      fxSound(p, 'BLOCK_ENCHANTMENT_TABLE_USE', 0.6, 1.4)
      fxParticle(p, 'ENCHANT', 14, 0.6)
      actionBar(p, '§b[물약] ' + potion.name + ' — 마나 +' + gained + ' §7(' + Math.floor(next) + ' / ' + Math.floor(maxMana) + ')')
    } else if (potion.effect === 'atk') {
      var untilAtk = now + P.TONIC_DURATION_MS
      setModifier(p, ATTR_ATK, ID_ATK, potion.value, OP_ADD)
      try { p.persistentData.putLong(K_UNTIL_ATK, untilAtk) } catch (e1) {}
      ok = true
      fxSound(p, 'BLOCK_BEACON_ACTIVATE', 0.5, 1.5)
      fxParticle(p, 'ENCHANT', 16, 0.6)
      actionBar(p, '§6[물약] ' + potion.name + ' — 60초간 공격력 +' + potion.value)
    } else if (potion.effect === 'armor') {
      var untilArmor = now + P.TONIC_DURATION_MS
      setModifier(p, ATTR_ARMOR, ID_ARMOR, potion.value, OP_ADD)
      try { p.persistentData.putLong(K_UNTIL_ARMOR, untilArmor) } catch (e2) {}
      ok = true
      fxSound(p, 'BLOCK_BEACON_ACTIVATE', 0.5, 1.1)
      fxParticle(p, 'ENCHANT', 16, 0.6)
      actionBar(p, '§b[물약] ' + potion.name + ' — 60초간 방어력 +' + potion.value)
    }
    if (!ok) return
    if (!consumeOne(p, st)) {
      // 소모하지 못했으면 효과를 되돌리지 않는다 — 대신 재고 확인 안내만 (정상 흐름에서는 일어나지 않음)
      warnOnce('consume', '물약 소모 확인 실패: ' + potion.id)
    }
    setCooldown(p, potion)
  }

  // ── 비약 종료 점검 (1초마다) ──────────────────────────────────────
  function sweepTonic(p, now, inRrpg) {
    var untilAtk = pdLong(p, K_UNTIL_ATK)
    if (untilAtk > 0) {
      if (!inRrpg || now >= untilAtk) {
        removeModifier(p, ATTR_ATK, ID_ATK)
        try { p.persistentData.putLong(K_UNTIL_ATK, 0) } catch (e0) {}
        if (inRrpg) actionBar(p, '§7[물약] 전투의 비약 효과가 끝났어요.')
      }
    }
    var untilArmor = pdLong(p, K_UNTIL_ARMOR)
    if (untilArmor > 0) {
      if (!inRrpg || now >= untilArmor) {
        removeModifier(p, ATTR_ARMOR, ID_ARMOR)
        try { p.persistentData.putLong(K_UNTIL_ARMOR, 0) } catch (e1) {}
        if (inRrpg) actionBar(p, '§7[물약] 수호의 비약 효과가 끝났어요.')
      }
    }
  }
  function onTick(server) {
    var players = playersOf(server)
    var now = Date.now()
    var i
    for (i = 0; i < players.length; i++) {
      var p = players[i]
      if (!p || !isPlayerLike(p)) continue
      sweepTonic(p, now, entityDimId(p) === DIM)
    }
  }

  // ── 이벤트 등록 ──────────────────────────────────────────────────
  try {
    ItemEvents.rightClicked(function (event) {
      safe('right_click', function () { onRightClick(event) })
    })
  } catch (eReg1) { console.error(TAG + ' ItemEvents.rightClicked 등록 실패: ' + eReg1) }

  try {
    PlayerEvents.loggedIn(function (event) {
      safe('login', function () {
        if (event && event.player) sweepTonic(event.player, Date.now(), entityDimId(event.player) === DIM)
      })
    })
  } catch (eReg2) { console.error(TAG + ' PlayerEvents.loggedIn 등록 실패: ' + eReg2) }

  try {
    PlayerEvents.respawned(function (event) {
      safe('respawn', function () {
        if (event && event.player) sweepTonic(event.player, Date.now(), entityDimId(event.player) === DIM)
      })
    })
  } catch (eReg3) { console.error(TAG + ' PlayerEvents.respawned 등록 실패: ' + eReg3) }

  var tickCount = 0
  try {
    ServerEvents.tick(function (event) {
      tickCount++
      if (tickCount % 20 !== 0) return
      safe('tick', function () {
        var server = null
        try { server = event.server } catch (e0) {}
        if (server) onTick(server)
      })
    })
  } catch (eReg4) { console.error(TAG + ' ServerEvents.tick 등록 실패: ' + eReg4) }

  console.info(TAG + ' 로드 완료 — 물약 ' + P.POTIONS.length + '종(체력3·마나3·비약2) · RRPG 우클릭 사용 · 쿨타임 공유')
})()
