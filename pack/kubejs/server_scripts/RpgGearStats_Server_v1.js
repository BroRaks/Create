// kubejs/server_scripts/RpgGearStats_Server_v1.js
// ⚔️ RRPG 장비 공격력·방어력 분리 계산 — 서버 (v1 · 2026-12-22)
//   필요: kubejs/startup_scripts/RpgGearStats_Shared_v1.js (공식 · global.RpgGearStats)
//         kubejs/startup_scripts/RpgJob_Shared_v1.js · RpgLevel_Shared_v1.js
//         kubejs/startup_scripts/RpgWeapon_Shared_v1.js · RpgCustomWeapons_Shared_v1.js
//
// ── 무엇을 하나 (RRPG 차원 kubejs:rrpg 안에서만) ─────────────────
//   1) 무기 공격력: 주손 아이템이 바닐라로 더하던 ATTACK_DAMAGE 몫을 취소하고
//      RRPG 공식 값(RpgGearStats.weaponAttack)으로 바꾼다.
//      모디파이어 id `raks:gear_atk` = RRPG 공격력 − 바닐라 총 공격력.
//      힘·직업 무기 보너스·장신구·물약·강화 등 기존 RRPG 보정은 그대로 위에 더해진다.
//   2) 방어력: 현재 ARMOR 속성 합(RRPG 직업 보정·물약·강화 포함) + ARMOR_TOUGHNESS × 0.5를
//      RRPG 방어력으로 읽고, ARMOR · ARMOR_TOUGHNESS 속성은 0으로 막는다
//      (바닐라 경감 공식이 두 번 걸리지 않게). KNOCKBACK_RESISTANCE 는 RRPG 값으로 대체.
//      받는 피해는 LivingDamageEvent$Pre(LOWEST)에서 RRPG 방어력 경감식을 적용한다.
//   3) 원거리: RRPG에서 플레이어가 쏜 투사체(활·석궁·삼지창·궁수 무기) 피해를
//      RRPG 원거리 기본치 + 비무기 보정으로 다시 계산한다 (beforeHurt — RpgJob 궁수 패시브보다 먼저).
//   4) 생활 월드(및 RRPG 밖 차원): 우리 모디파이어를 전부 제거하고, 피해·투사체에도
//      손대지 않는다 → 바닐라 공격력·방어력·방어강도·넉백 저항 그대로.
//   5) 차원 이동·접속·리스폰·틱(변경 감지) 때 다시 맞추고, 수치가 바뀌면 클라에 rpg:gear 로 보낸다.
//
//   Rhino 규칙: var 만 · 화살표 함수/템플릿 금지 · cancel 은 try/catch 밖에서.
(function () {
  var GS = (typeof global !== 'undefined' && global) ? global.RpgGearStats : null
  if (!GS) {
    console.error('[RRPG장비] kubejs/startup_scripts/RpgGearStats_Shared_v1.js 가 없습니다. 게임을 "재시작"하세요.')
    return
  }
  var TAG = '[RRPG장비]'
  var DIM = GS.DIM
  var ID_ATK = 'raks:gear_atk'
  var ID_ARMOR = 'raks:gear_armor'
  var ID_TOUGH = 'raks:gear_tough'
  var ID_KB = 'raks:gear_kb'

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
  var EquipmentSlotCls = loadClass('net.minecraft.world.entity.EquipmentSlot')
  var DamageTypeTagsCls = loadClass('net.minecraft.tags.DamageTypeTags')
  var OP_ADD = OperationCls ? OperationCls.ADD_VALUE : null

  function rl(path) {
    if (ResourceLocationCls) {
      try { return ResourceLocationCls.parse(path) } catch (e) {}
      try {
        var cut = path.indexOf(':')
        if (cut > 0) return ResourceLocationCls.fromNamespaceAndPath(path.substring(0, cut), path.substring(cut + 1))
      } catch (e2) {}
    }
    return null
  }
  function attrHolder(attrName) {
    if (!AttributesCls) return null
    try { return AttributesCls[attrName] || null } catch (e) { return null }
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
  function playerName(p) {
    try { if (p && typeof p.getName === 'function') return String(p.getName().getString()) } catch (e0) {}
    try { if (p && p.name) return String(p.name) } catch (e1) {}
    return ''
  }
  function stackId(st) {
    if (!st) return ''
    try { if (typeof st.isEmpty === 'function' && st.isEmpty()) return '' } catch (e0) {}
    var id = ''
    try { id = String(st.id === undefined || st.id === null ? '' : st.id) } catch (e1) { id = '' }
    if (!id) { try { id = String(st.getId()) } catch (e2) { id = '' } }
    if (id === 'minecraft:air' || id === 'air') return ''
    return id
  }

  // ── 속성 읽기 / 모디파이어 ──────────────────────────────────────
  function getAttrValue(p, attrName) {
    var holder = attrHolder(attrName)
    if (!holder) return 0
    try {
      var v = Number(p.getAttributeValue(holder))
      if (isFinite(v)) return v
    } catch (e1) {}
    try {
      var v2 = Number(p.getAttributeTotalValue(holder))
      if (isFinite(v2)) return v2
    } catch (e2) {}
    return 0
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
    var amt = Number(amount) || 0
    if (Math.abs(amt) < 0.0001) return true
    try {
      ent.modifyAttribute(holder, id, amt, op)
      return true
    } catch (e1) {}
    try {
      var AM = loadClass('net.minecraft.world.entity.ai.attributes.AttributeModifier')
      var inst = ent.getAttribute(holder)
      if (AM && inst) {
        inst.addTransientModifier(new AM(id, amt, op))
        return true
      }
    } catch (e2) { warnOnce('modifier_' + idPath, e2) }
    return false
  }
  function modifierIdStr(m) {
    if (!m) return ''
    try { if (typeof m.id === 'function') return String(m.id()) } catch (e1) {}
    try { if (m.id !== undefined && m.id !== null) return String(m.id) } catch (e2) {}
    return ''
  }
  function modifierAmount(m) {
    if (!m) return 0
    try { if (typeof m.amount === 'function') return Number(m.amount()) || 0 } catch (e1) {}
    try { if (m.amount !== undefined && m.amount !== null) return Number(m.amount) || 0 } catch (e2) {}
    return 0
  }
  // 속성 인스턴스에 붙은 우리 모디파이어 실제 값. 읽기 실패(환경 미지원)면 null → 호출부가 추적값 사용.
  function ourModAmount(p, attrName, idPath) {
    var holder = attrHolder(attrName)
    if (!holder) return null
    var inst = null
    try { inst = p.getAttribute(holder) } catch (e0) { inst = null }
    if (!inst) return null
    var set = null
    try { set = inst.getModifiers() } catch (e1) { set = null }
    if (!set) return null
    var found = 0
    try {
      if (typeof set.iterator === 'function') {
        var it = set.iterator()
        while (it.hasNext()) {
          var m = it.next()
          if (modifierIdStr(m) === idPath) found += modifierAmount(m)
        }
        return found
      }
    } catch (e2) { return null }
    try {
      if (set.length !== undefined) {
        var k
        for (k = 0; k < set.length; k++) {
          if (modifierIdStr(set[k]) === idPath) found += modifierAmount(set[k])
        }
        return found
      }
    } catch (e3) { return null }
    return null
  }
  function applyIfChanged(p, attrName, idPath, amount, current, force) {
    var want = Number(amount) || 0
    var cur = Number(current)
    if (!isFinite(cur)) cur = 0
    if (!force && Math.abs(want - cur) < 0.0001) return false
    return setModifier(p, attrName, idPath, want, OP_ADD)
  }

  // ── 아이템 속성 읽기 (바닐라 무기 공격력 합) ─────────────────────
  function sameAttr(holder, target, attrName) {
    if (!holder || !target) return false
    try { if (holder === target) return true } catch (e0) {}
    try { if (holder.equals && holder.equals(target)) return true } catch (e1) {}
    try {
      if (typeof holder.value === 'function' && typeof target.value === 'function') {
        if (holder.value() === target.value()) return true
      }
    } catch (e2) {}
    try {
      var s1 = String(holder)
      var s2 = String(target)
      if (s1 && s1 === s2 && s1 !== '[object Object]') return true
      var low = s1 ? s1.toLowerCase() : ''
      var an = String(attrName || '').toLowerCase()
      if (low && an && low.indexOf(an) >= 0) return true
    } catch (e3) {}
    return false
  }
  // 스택의 forEachModifier(slot) 로 해당 속성 몫 합을 읽는다. 못 읽으면 null.
  function sumStackAttr(stack, slotName, attrName) {
    if (!stack) return null
    var target = attrHolder(attrName)
    if (!target) return null
    var slotEnum = null
    try { if (EquipmentSlotCls) slotEnum = EquipmentSlotCls[slotName] } catch (e0) { slotEnum = null }
    if (!slotEnum) return null
    var total = 0
    var seen = false
    try {
      if (typeof stack.forEachModifier !== 'function') return null
      stack.forEachModifier(slotEnum, function (holder, modifier) {
        if (!sameAttr(holder, target, attrName)) return
        total += modifierAmount(modifier)
        seen = true
      })
    } catch (e1) { return null }
    if (!seen) return null
    return total
  }

  // ── 주손 무기 RRPG 공격력 정보 ──────────────────────────────────
  function weaponInfoOf(p) {
    var stack = null
    try { stack = p.mainHandItem } catch (e0) { stack = null }
    var id = stackId(stack)
    var measuredTotal = null
    if (id) {
      var sum = sumStackAttr(stack, 'MAINHAND', 'ATTACK_DAMAGE')
      if (sum !== null) measuredTotal = 1 + sum
    }
    var vanillaTotal = measuredTotal
    if (vanillaTotal === null && id) vanillaTotal = GS.vanillaWeaponTotalOf(id)
    if (vanillaTotal === null || !isFinite(vanillaTotal)) vanillaTotal = 1
    var atk = GS.weaponAttack(id, measuredTotal === null ? null : vanillaTotal)
    var ranged = GS.isRangedId(id) ? GS.rangedBaseOf(id, vanillaTotal) : 0
    return { id: id, vanillaTotal: vanillaTotal, measured: measuredTotal !== null, atk: atk, ranged: ranged }
  }

  // ── 플레이어 상태 ───────────────────────────────────────────────
  // uuid → { inRrpg, sig, snap:{...}, mods:{atk,armor,tough,kb} }
  var STATE = {}
  var APPLIED = {}
  var STATE_SEQ = 0

  function sendSync(p, snap) {
    if (!p || !snap) return
    try {
      p.sendData('rpg:gear', {
        inRrpg: snap.inRrpg ? 1 : 0,
        atk: Number(snap.atk) || 0,
        weaponAtk: Number(snap.weaponAtk) || 0,
        vanillaAtk: Number(snap.vanillaAtk) || 0,
        ranged: Number(snap.ranged) || 0,
        def: Number(snap.def) || 0,
        dr: Number(snap.dr) || 0,
        kb: Number(snap.kb) || 0,
        item: String(snap.item || '')
      })
    } catch (e) { warnOnce('sync', e) }
  }

  function refreshPlayer(p, force) {
    if (!p || !isPlayerLike(p)) return null
    var uid = uuidStr(p)
    if (!uid) return null
    var inRrpg = entityDimId(p) === DIM
    var prev = STATE[uid] || null
    var prevMods = prev && prev.mods ? prev.mods : { atk: 0, armor: 0, tough: 0, kb: 0 }

    // ── 생활 월드 / RRPG 밖 차원: 우리 보정 전부 제거 ──
    if (!inRrpg) {
      var lifeSig = 'life'
      if (force || APPLIED[uid] !== lifeSig || (prev && prev.inRrpg)) {
        setModifier(p, 'ATTACK_DAMAGE', ID_ATK, 0, OP_ADD)
        setModifier(p, 'ARMOR', ID_ARMOR, 0, OP_ADD)
        setModifier(p, 'ARMOR_TOUGHNESS', ID_TOUGH, 0, OP_ADD)
        setModifier(p, 'KNOCKBACK_RESISTANCE', ID_KB, 0, OP_ADD)
        var lifeSnap = { inRrpg: 0, atk: 0, weaponAtk: 0, vanillaAtk: 0, ranged: 0, def: 0, dr: 0, kb: 0, item: '' }
        APPLIED[uid] = lifeSig
        STATE[uid] = { inRrpg: false, sig: lifeSig, snap: lifeSnap, mods: { atk: 0, armor: 0, tough: 0, kb: 0 } }
        sendSync(p, lifeSnap)
      }
      return STATE[uid]
    }

    // ── RRPG 차원 ──
    var wi = weaponInfoOf(p)
    var atkDelta = GS.round2(wi.atk - wi.vanillaTotal)

    // 현재 우리 모디파이어 값(읽지 못하면 지난 추적값으로 대체)
    var curAtkMod = ourModAmount(p, 'ATTACK_DAMAGE', ID_ATK)
    if (curAtkMod === null) curAtkMod = Number(prevMods.atk) || 0
    applyIfChanged(p, 'ATTACK_DAMAGE', ID_ATK, atkDelta, curAtkMod, force)
    var appliedAtk = atkDelta

    // 방어력: 우리 ARMOR/TGH/KB 모디파이어를 뺀 '다른 출처' 합을 기준으로 계산
    var curArmorMod = ourModAmount(p, 'ARMOR', ID_ARMOR)
    if (curArmorMod === null) curArmorMod = Number(prevMods.armor) || 0
    var curToughMod = ourModAmount(p, 'ARMOR_TOUGHNESS', ID_TOUGH)
    if (curToughMod === null) curToughMod = Number(prevMods.tough) || 0
    var curKbMod = ourModAmount(p, 'KNOCKBACK_RESISTANCE', ID_KB)
    if (curKbMod === null) curKbMod = Number(prevMods.kb) || 0

    var armorTotal = getAttrValue(p, 'ARMOR')
    var toughTotal = getAttrValue(p, 'ARMOR_TOUGHNESS')
    var kbTotal = getAttrValue(p, 'KNOCKBACK_RESISTANCE')
    var baseArmor = GS.round2(armorTotal - curArmorMod)
    var baseTough = GS.round2(toughTotal - curToughMod)
    var baseKb = GS.round2(kbTotal - curKbMod)
    if (baseArmor < 0) baseArmor = 0
    if (baseKb < 0) baseKb = 0
    var def = GS.round2(baseArmor * GS.ARMOR_TO_DEF + Math.max(0, baseTough) * GS.TOUGHNESS_TO_DEF)
    if (!(def > 0)) def = 0
    var kb = GS.knockbackOf(def)
    var armorMod = GS.round2(-baseArmor)
    var toughMod = GS.round2(-baseTough)
    var kbMod = GS.round2(kb - baseKb)

    applyIfChanged(p, 'ARMOR', ID_ARMOR, armorMod, curArmorMod, force)
    applyIfChanged(p, 'ARMOR_TOUGHNESS', ID_TOUGH, toughMod, curToughMod, force)
    applyIfChanged(p, 'KNOCKBACK_RESISTANCE', ID_KB, kbMod, curKbMod, force)

    var dr = GS.round2(GS.damageReduction(def))
    var totalAtk = GS.round2(getAttrValue(p, 'ATTACK_DAMAGE'))
    var snap = {
      inRrpg: 1, atk: totalAtk, weaponAtk: GS.round1(wi.atk), vanillaAtk: GS.round1(wi.vanillaTotal),
      ranged: wi.ranged > 0 ? GS.round1(wi.ranged) : 0, def: def, dr: dr, kb: kb, item: wi.id
    }
    var sig = 'rrpg|' + wi.id + '|' + wi.vanillaTotal + '|' + wi.atk + '|' + atkDelta + '|' +
      baseArmor + '|' + baseTough + '|' + def + '|' + kb + '|' + totalAtk + '|' + wi.ranged
    var changed = force || APPLIED[uid] !== sig || !prev || prev.inRrpg !== true
    STATE[uid] = {
      inRrpg: true, sig: sig, snap: snap,
      mods: { atk: appliedAtk, armor: armorMod, tough: toughMod, kb: kbMod }
    }
    if (changed) {
      APPLIED[uid] = sig
      STATE_SEQ++
      sendSync(p, snap)
    }
    return STATE[uid]
  }

  // ── 원거리 투사체 RRPG 피해 (beforeHurt — 궁수 패시브보다 먼저) ───
  function stampWeaponOf(direct) {
    if (!direct) return ''
    try {
      var pd = direct.persistentData
      if (!pd) return ''
      if (pd.getInt('raks_weapon_stamp') !== 1) return ''
      return String(pd.getString('raks_weapon_item') || '')
    } catch (e) { return '' }
  }
  function eventAttacker(source) {
    if (!source) return null
    var a = null
    try { a = source.getEntity() } catch (e1) { a = null }
    if (!a) { try { a = source.getDirectEntity() } catch (e2) { a = null } }
    if (!a) { try { a = source.player } catch (e3) { a = null } }
    return a || null
  }
  function eventDirect(source) {
    if (!source) return null
    try { return source.getDirectEntity() || null } catch (e1) { return null }
  }
  function damageOfHurt(event) {
    var v = NaN
    try { v = Number(event.getDamage()) } catch (e1) { v = NaN }
    if (isNaN(v)) { try { v = Number(event.damage) } catch (e2) { v = NaN } }
    return isNaN(v) ? 0 : v
  }
  function setDamageHurt(event, value) {
    var v = Number(value)
    try { if (typeof event.setDamage === 'function') { event.setDamage(v); return true } } catch (e1) {}
    try { event.damage = v; return true } catch (e2) {}
    return false
  }
  function onBeforeHurt(event) {
    var target = null
    try { target = event.entity } catch (e0) {}
    if (!target) { try { target = event.getEntity() } catch (e1) {} }
    if (!target) return
    if (entityDimId(target) !== DIM) return
    var source = null
    try { source = event.source } catch (e2) {}
    if (!source) { try { source = event.getSource() } catch (e3) {} }
    if (!source) return
    var attacker = eventAttacker(source)
    var direct = eventDirect(source)
    if (!attacker || !isPlayerLike(attacker) || attacker === target) return
    if (entityDimId(attacker) !== DIM) return
    if (!direct || direct === attacker) return   // 근접은 ATTACK_DAMAGE 속성이 처리

    var weaponId = stampWeaponOf(direct)
    if (!weaponId) {
      try { weaponId = stackId(attacker.mainHandItem) } catch (e4) { weaponId = '' }
    }
    if (!weaponId || !GS.isRangedId(weaponId)) return

    var wi = weaponInfoOf(attacker)
    var vanTotal = null
    var wepAtk = 1
    var rangedBase = 4.0
    if (weaponId === wi.id) {
      vanTotal = wi.vanillaTotal
      wepAtk = wi.atk
      rangedBase = wi.ranged > 0 ? wi.ranged : GS.rangedBaseOf(weaponId, vanTotal)
    } else {
      vanTotal = GS.vanillaWeaponTotalOf(weaponId)
      wepAtk = GS.weaponAttack(weaponId, vanTotal)
      rangedBase = GS.rangedBaseOf(weaponId, vanTotal)
    }
    var totalAtk = getAttrValue(attacker, 'ATTACK_DAMAGE')
    // 현재 RRPG 공격력에서 무기 몫을 빼고, 그 자리에 RRPG 원거리 기본치를 넣는다.
    var dmg = totalAtk - wi.atk + rangedBase
    if (!(dmg > 0)) dmg = rangedBase
    setDamageHurt(event, GS.round2(dmg))
  }

  // ── 받는 피해 RRPG 방어력 경감 (LivingDamageEvent$Pre LOWEST) ────
  function damageOfPre(event) {
    var v = NaN
    try { v = Number(event.getNewDamage()) } catch (e0) { v = NaN }
    if (isNaN(v)) { try { v = Number(event.getDamage()) } catch (e1) { v = NaN } }
    if (isNaN(v)) { try { v = Number(event.damage) } catch (e2) { v = NaN } }
    return isNaN(v) ? 0 : v
  }
  function setDamagePre(event, value) {
    try { if (typeof event.setNewDamage === 'function') { event.setNewDamage(Number(value)); return true } } catch (e0) {}
    try { if (typeof event.setDamage === 'function') { event.setDamage(Number(value)); return true } } catch (e1) {}
    try { event.damage = Number(value); return true } catch (e2) {}
    return false
  }
  function bypassesArmor(source) {
    if (!source || !DamageTypeTagsCls) return false
    try {
      if (DamageTypeTagsCls.BYPASSES_ARMOR && typeof source.is === 'function') {
        return !!source.is(DamageTypeTagsCls.BYPASSES_ARMOR)
      }
    } catch (e) {}
    return false
  }
  function onDamagePreLowest(event) {
    var target = null
    try { target = event.getEntity() } catch (e0) {}
    if (!target) { try { target = event.entity } catch (e1) {} }
    if (!target || !isPlayerLike(target)) return
    if (entityDimId(target) !== DIM) return
    var source = null
    try { source = event.getSource() } catch (e2) {}
    if (!source) { try { source = event.source } catch (e3) {} }
    if (bypassesArmor(source)) return
    var dmg = damageOfPre(event)
    if (!(dmg > 0)) return
    // 때마다 최신 장비 기준으로 방어력 갱신 (장비 교체 직후도 바로 반영)
    var st = refreshPlayer(target, false)
    var def = (st && st.snap) ? Number(st.snap.def) || 0 : 0
    if (def <= 0) return
    var out = GS.applyDefense(dmg, def)
    if (out > 0 && Math.abs(out - dmg) > 0.0001) setDamagePre(event, out)
  }

  // ── 이벤트 등록 ──────────────────────────────────────────────────
  try {
    PlayerEvents.loggedIn(function (event) {
      safe('login', function () {
        var p = event.player
        if (!p) return
        var uid = uuidStr(p)
        if (uid) { delete STATE[uid]; delete APPLIED[uid] }
        refreshPlayer(p, true)
      })
    })
  } catch (eReg1) { console.error(TAG + ' PlayerEvents.loggedIn 등록 실패: ' + eReg1) }

  try {
    PlayerEvents.respawned(function (event) {
      safe('respawn', function () {
        var p = event.player
        if (!p) return
        var uid = uuidStr(p)
        if (uid) { delete STATE[uid]; delete APPLIED[uid] }
        refreshPlayer(p, true)
      })
    })
  } catch (eReg2) { console.error(TAG + ' PlayerEvents.respawned 등록 실패: ' + eReg2) }

  try {
    PlayerEvents.loggedOut(function (event) {
      safe('logout', function () {
        var p = event.player
        var uid = uuidStr(p)
        if (uid) { delete STATE[uid]; delete APPLIED[uid] }
      })
    })
  } catch (eReg3) {}

  try {
    NativeEvents.onEvent('net.neoforged.neoforge.event.entity.player.PlayerEvent$PlayerChangedDimensionEvent', function (event) {
      safe('dim_change', function () {
        var p = null
        try { p = event.getEntity() } catch (e0) {}
        if (!p) { try { p = event.entity } catch (e1) {} }
        if (!p) { try { p = event.player } catch (e2) {} }
        if (!p) return
        refreshPlayer(p, true)
      })
    })
  } catch (eReg4) { console.error(TAG + ' PlayerChangedDimensionEvent 등록 실패: ' + eReg4) }

  var tickCount = 0
  try {
    PlayerEvents.tick(function (event) {
      tickCount++
      if (tickCount % 5 !== 0) return
      safe('tick', function () {
        var p = null
        try { p = event.player } catch (e0) {}
        if (p && isPlayerLike(p)) refreshPlayer(p, false)
      })
    })
  } catch (eReg5) { console.error(TAG + ' PlayerEvents.tick 등록 실패: ' + eReg5) }

  try {
    EntityEvents.beforeHurt(function (event) {
      safe('projectile_hurt', function () { onBeforeHurt(event) })
    })
  } catch (eReg6) { console.error(TAG + ' EntityEvents.beforeHurt 등록 실패: ' + eReg6) }

  try {
    NativeEvents.onEvent('LOWEST', 'net.neoforged.neoforge.event.entity.living.LivingDamageEvent$Pre', function (event) {
      safe('defense_pre', function () { onDamagePreLowest(event) })
    })
  } catch (eReg7) { console.error(TAG + ' LivingDamageEvent$Pre 등록 실패: ' + eReg7) }

  // ── 다른 스크립트·QA 가 쓰는 다리 ────────────────────────────────
  GS.srv.refresh = refreshPlayer
  GS.srv.snapshot = function (p) {
    if (!p) return null
    var uid = uuidStr(p)
    if (!uid) return null
    var st = STATE[uid]
    return st && st.snap ? st.snap : null
  }
  GS.srv.defenseOf = function (p) {
    var s = GS.srv.snapshot(p)
    return s ? Number(s.def) || 0 : 0
  }
  GS.srv.weaponInfo = weaponInfoOf

  console.info(TAG + ' 로드 완료 — RRPG 차원에서만 장비 공격력(바닐라×' + GS.ATK_SCALE + ' 환산·커스텀 표 유지) · 방어력(방어+강도×' + GS.TOUGHNESS_TO_DEF + ' → def/(def+' + GS.DR_K + ') 최대 ' + Math.round(GS.DR_MAX * 100) + '%) 별도 계산 · 생활 월드는 바닐라 유지')
})()
