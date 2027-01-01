// kubejs/server_scripts/RpgGearStats_Server_v1.js
// ⚔️ RRPG 장비 공격력·방어력 분리 계산 — 서버 (v2 · 2026-12-22)
//   필요: kubejs/startup_scripts/RpgGearStats_Shared_v1.js (공식 · global.RpgGearStats)
//         kubejs/startup_scripts/RpgJob_Shared_v1.js · RpgLevel_Shared_v1.js
//         kubejs/startup_scripts/RpgWeapon_Shared_v1.js · RpgCustomWeapons_Shared_v1.js
//
// ── 무엇을 하나 (RRPG 차원 kubejs:rrpg 안에서만 · 2026-12-24 보스 전용 차원 kubejs:rrpg_boss 포함) ──
//   1) 무기 공격력: 주손 아이템이 바닐라로 더하던 ATTACK_DAMAGE 몫을 취소하고
//      RRPG 공식 값(RpgGearStats.weaponAttack)으로 바꾼다.
//      모디파이어 id `raks:gear_atk` = RRPG 공격력 − 바닐라 총 공격력.
//      힘·직업 무기 보너스·장신구·물약·강화 등 기존 RRPG 보정은 그대로 위에 더해진다.
//   2) 방어력: 직업 갑옷 + 바닐라 철·다이아·네더라이트 방어구 + Lv.1 공용 방어구가 RRPG 방어력을 준다 (2026-12-23 · 2026-12-30 · 2027-01-01).
//      - 직업 갑옷(RpgJob): 해당 직업이 그 티어 필요 레벨(Lv.5/10/15/20/25/30) 이상으로 입을 때만 직업별 목표 방어력 (2027-01-01 새 표)
//      - 바닐라 철·다이아·네더라이트 방어구: 부위당 철 2 · 다이아 4 · 네더라이트 6 (K=50 비례 2배)
//      - Lv.1 공용 방어구(kubejs:lv1_common_*, 2026-12-30): 전 직업·무직 공용 · 필요 레벨 Lv.1 · [1,2,1,1] (합계 5)
//        (4부위 합계 8/16/24 · 공용 5, 레벨 미달 부위는 0 — RpgGearStats_Shared.hasRrpgTableArmor/rrpgTableArmorDefenseOf)
//      - 그 외 일반·모드 방어구(가죽·사슬·금·거북 등딱지 등)는 입은 부위의 ARMOR·
//        ARMOR_TOUGHNESS 기여를 전부 빼서 외형만으로 만든다 (강화분 포함).
//      남은 ARMOR 합(직업 보정·물약·장신구) + ARMOR_TOUGHNESS × 0.5 + 바닐라 표 방어력 합을
//      RRPG 방어력으로 읽고, ARMOR · ARMOR_TOUGHNESS 속성은 0으로 막는다
//      (바닐라 경감 공식이 두 번 걸리지 않게). KNOCKBACK_RESISTANCE 는 RRPG 값으로 대체.
//      받는 피해는 LivingDamageEvent$Pre(LOWEST)에서 RRPG 방어력 경감식(def/(def+50))을 적용한다.
//      · RRPG 몹·보스(2027-01-01): 몹·보스의 RRPG 방어력은 ARMOR_TOUGHNESS 속성에 저장되고(바닐라 ARMOR 는 0 —
//        바닐라 공식은 큰 타격에서 효율이 떨어진다), 같은 LivingDamageEvent$Pre(LOWEST) 훅이 같은 def/(def+50)
//        곡선으로 경감한다. RRPG 차원(kubejs:rrpg · 보스 차원 kubejs:rrpg_boss)에서만 — 생활 월드 몹은 건드리지 않는다.
//   3) 원거리: RRPG에서 플레이어가 쏜 투사체(활·석궁·삼지창·궁수 무기) 피해를
//      RRPG 원거리 기본치 + 비무기 보정으로 다시 계산한다 (beforeHurt — RpgJob 궁수 패시브보다 먼저).
//   4) 바닐라 장비 레벨 제한(2026-12-22 추가 — RRPG 차원에서만):
//      · 바닐라 무기(RpgGearStats_Shared.VANILLA_WEAPON_REQ_LEVEL): 레벨 미달이면
//        AttackEntityEvent · RightClickItem/Block · LivingIncomingDamageEvent 에서 차단하고
//        액션바로 "이 무기는 Lv.N 이상 사용 가능해요 (현재 Lv.X)" 를 띄운다.
//        단, 직업 전용 바닐라 무기(활·석궁·삼지창·철퇴)는 RpgWeapon_Server 가 같은 표 값으로 막는다.
//      · 바닐라 방어구(RpgGearStats_Shared.VANILLA_ARMOR_REQ_LEVEL): 레벨 미달 부위는
//        방어력·방어강도 기여를 0으로 빼고 계산한다(방어 0·넉백 저항 0). 아이템은 삭제·강제 드랍하지 않는다.
//        레벨이 모자란 채 입고 있으면 액션바로 한 번 안내한다(10틱마다 확인, 문구 바뀔 때만).
//   5) 생활 월드(및 RRPG 밖 차원): 우리 모디파이어를 전부 제거하고, 피해·투사체·레벨 제한에도
//      손대지 않는다 → 바닐라 공격력·방어력·방어강도·넉백 저항 그대로, 레벨 제한 없음.
//   6) 차원 이동·접속·리스폰·틱(변경 감지) 때 다시 맞추고, 수치가 바뀌면 클라에 rpg:gear 로 보낸다.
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
  var K_LEVEL = 'raks_rpg_level'
  var MAX_RPG_LEVEL = 100
  var InteractionResultCls = loadClass('net.minecraft.world.InteractionResult')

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
    if (!d) { try { d = levelDimId(ent.getLevel()) } catch (e2) {} }
    // 2026-12-24 보스 전용 차원(kubejs:rrpg_boss)도 RRPG 차원으로 취급 — 장비 스탯·전투력 반영
    if (d === 'kubejs:rrpg_boss') d = DIM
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

  // ── 바닐라 장비 RRPG 레벨 제한 ─────────────────────────────────
  //   플레이어 RPG 레벨 (raks_rpg_level · 없거나 0이면 Lv.0 — 2026-12-25 Lv.0 시작) — RpgWeapon_Shared.levelOfPlayer 와 같은 키
  function playerLevelOf(p) {
    if (!p) return 0
    var lv = 0
    try { lv = Number(p.persistentData.getInt(K_LEVEL)) } catch (e0) { lv = 0 }
    if (!isFinite(lv) || lv < 0) lv = 0
    if (lv > MAX_RPG_LEVEL) lv = MAX_RPG_LEVEL
    return Math.floor(lv)
  }
  // 직업 전용 바닐라 무기(활·석궁·삼지창·철퇴)는 RpgWeapon_Server 가 같은 값으로 막는다
  // → 여기서 또 막으면 안내 문구가 두 번 뜨므로 넘긴다.
  function weaponCoveredByRpgWeapon(id) {
    var W = (typeof global !== 'undefined' && global) ? global.RpgWeapon : null
    if (!W || typeof W.isJobWeapon !== 'function' || typeof W.reqLevelOf !== 'function') return false
    var req = GS.vanillaWeaponReqLevelOf(id)
    if (!(req > 0)) return false
    try { return !!W.isJobWeapon(id) && Number(W.reqLevelOf(id)) >= req } catch (e) { return false }
  }
  function vanillaWeaponRestrictionById(p, id) {
    if (!p || !isPlayerLike(p) || !id) return null
    if (entityDimId(p) !== DIM) return null
    var req = GS.vanillaWeaponReqLevelOf(id)
    if (!(req > 1)) return null
    if (weaponCoveredByRpgWeapon(id)) return null
    var lv = playerLevelOf(p)
    if (lv >= req) return null
    return {
      allowed: false, reason: 'lowlevel', itemId: id, reqLevel: req, level: lv,
      message: GS.weaponLevelMessage(req, lv)
    }
  }
  function handStackOf(p, hand) {
    var st = null
    try { st = hand === 'off' ? p.offHandItem : p.mainHandItem } catch (e0) { st = null }
    return st
  }
  function vanillaWeaponRestriction(p, hand) {
    var h = hand === 'off' ? 'off' : 'main'
    var r = vanillaWeaponRestrictionById(p, stackId(handStackOf(p, h)))
    if (r) r.hand = h
    return r
  }
  function eventHand(event) {
    var h = ''
    try { h = String(event.getHand()) } catch (e0) {}
    if (!h) { try { h = String(event.hand) } catch (e1) {} }
    return h.toUpperCase().indexOf('OFF') >= 0 ? 'off' : 'main'
  }
  function eventPlayer(event) {
    var p = null
    try { p = event.getEntity() } catch (e0) {}
    if (!p) { try { p = event.entity } catch (e1) {} }
    if (!p) { try { p = event.player } catch (e2) {} }
    return p || null
  }
  var MSG_AT = {}
  function announce(p, r, key, ms) {
    if (!r || !r.message) return
    var uid = uuidStr(p) || playerName(p)
    var k = uid + '|' + String(key || 'use') + '|' + String(r.itemId || '') + '|' + String(r.reason || '') +
      '|' + String(r.reqLevel || '') + '|' + String(r.level || '')
    var now = Date.now()
    if (MSG_AT[k] && now - MSG_AT[k] < ms) return
    MSG_AT[k] = now
    try { p.displayClientMessage(Text.of(String(r.message)), true) } catch (e) {}
  }

  // ── 일반·모드 방어구 — RRPG에서는 외형만 (기여 0) + 철·다이아·네더라이트 부위당 2/4/6 ──
  var ARMOR_PROP = ['', 'headArmorItem', 'chestArmorItem', 'legsArmorItem', 'feetArmorItem']
  var ARMOR_SLOT_NAMES = ['', 'HEAD', 'CHEST', 'LEGS', 'FEET']
  function wornArmorStack(p, slot) {
    if (!p) return null
    var key = ARMOR_PROP[slot]
    try {
      var st = p[key]
      if (st) return st
    } catch (e0) {}
    try {
      var inv = p.inventory
      if (inv && typeof inv.getItem === 'function') return inv.getItem(40 - slot)   // 머리 39 · 가슴 38 · 다리 37 · 발 36
    } catch (e1) {}
    return null
  }
  function jobGearOfId(id) {
    try {
      var J = (typeof global !== 'undefined' && global) ? global.RpgJob : null
      if (J && typeof J.gearOf === 'function') return J.gearOf(id)
    } catch (e) {}
    return null
  }
  // 직업 방어구 필요 레벨 — Lv.20 세트 20 · 기본 세트 0 (2026-12-25)
  function jobArmorReqOf(id) {
    var gi = jobGearOfId(id)
    if (!gi || !(gi.slot >= 1 && gi.slot <= 4)) return 0
    var n = Number(gi.reqLevel)
    return (isFinite(n) && n > 0) ? Math.floor(n) : 0
  }
  // { armor, tough, rrpgDef, list:[{id, slot, req, def}] } — 아이템은 건드리지 않고 계산에서만 뺀다.
  // 직업 전용 방어구는 빼지 않는다: RpgJob_Server 가 직업 일치 시 목표 방어력,
  // 타 직업·무직이면 기본 방어력 상쇄까지 이미 ARMOR 모디파이어로 맞춰 둔다.
  // (여기서 또 빼면 타 직업 갑옷이 음수가 된다)
  // 부위가 어긋나게 입은 직업 갑옷(예: 투구를 가슴 칸에)은 일반 갑옷으로 본다.
  // 바닐라 철·다이아·네더라이트 부위는 RRPG 방어력(부위당 2/4/6)을 rrpgDef 에 더한다.
  // 레벨 미달 부위는 vanillaArmorDefenseOf 가 0을 돌려 그 부위만 0으로 계산된다.
  function nonJobArmorOf(p, level) {
    var out = { armor: 0, tough: 0, rrpgDef: 0, list: [] }
    var lv = level
    if (lv === undefined || lv === null) lv = playerLevelOf(p)
    var s
    for (s = 1; s <= 4; s++) {
      var st = wornArmorStack(p, s)
      var id = stackId(st)
      if (!id) continue
      var gi = jobGearOfId(id)
      if (gi && gi.slot === s) continue
      var a = sumStackAttr(st, ARMOR_SLOT_NAMES[s], 'ARMOR')
      var t = sumStackAttr(st, ARMOR_SLOT_NAMES[s], 'ARMOR_TOUGHNESS')
      var va = GS.vanillaArmorOf(id)
      if (a === null) a = va.a
      if (t === null) t = va.t
      a = Number(a) || 0
      t = Number(t) || 0
      var req = GS.rrpgTableArmorReqLevelOf(id)
      var pd = GS.rrpgTableArmorDefenseOf(id, lv)
      if (!(a > 0) && !(t > 0) && !(pd > 0)) continue
      out.armor += a
      out.tough += t
      out.rrpgDef += pd
      out.list.push({ id: id, slot: s, req: req, def: pd })
    }
    out.armor = GS.round2(out.armor)
    out.tough = GS.round2(out.tough)
    out.rrpgDef = GS.round2(out.rrpgDef)
    return out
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
    var lv = playerLevelOf(p)
    var blocked = nonJobArmorOf(p, lv)
    // 바닐라 ARMOR/방어강도 속성은 전부 0으로 막는다(바닐라 경감 차단).
    // RRPG 방어력 계산에서는 일반·모드 방어구 기여를 빼고 직업 갑옷 몫만 남기며,
    // 바닐라 철·다이아·네더라이트 방어구는 부위당 2/4/6(blocked.rrpgDef)을 더한다.
    var rawArmor = GS.round2(armorTotal - curArmorMod)
    var rawTough = GS.round2(toughTotal - curToughMod)
    var baseKb = GS.round2(kbTotal - curKbMod)
    if (rawArmor < 0) rawArmor = 0
    if (rawTough < 0) rawTough = 0
    if (baseKb < 0) baseKb = 0
    var baseArmor = GS.round2(rawArmor - blocked.armor)
    var baseTough = GS.round2(rawTough - blocked.tough)
    if (baseArmor < 0) baseArmor = 0
    if (baseTough < 0) baseTough = 0
    // 2026-12-24 2차: 직업별 스탯 방어력(예: 전사 체력 +0.12/점)을 RRPG 방어력에 합산 — 피해 경감·HUD·능력치 창·보스 전투력이 같은 값을 쓴다
    var statDef = 0
    try {
      var RLdef = (typeof global !== 'undefined' && global) ? global.RpgLevel : null
      if (RLdef && typeof RLdef.statEffectsOfPlayer === 'function') {
        var efDef = RLdef.statEffectsOfPlayer(p)
        if (efDef && isFinite(Number(efDef.def))) statDef = Number(efDef.def) || 0
      }
    } catch (eStatDef) {}
    var def = GS.round2(baseArmor * GS.ARMOR_TO_DEF + baseTough * GS.TOUGHNESS_TO_DEF + blocked.rrpgDef + statDef)
    if (!(def > 0)) def = 0
    var kb = GS.knockbackOf(def)
    var armorMod = GS.round2(-rawArmor)
    var toughMod = GS.round2(-rawTough)
    var kbMod = GS.round2(kb - baseKb)

    applyIfChanged(p, 'ARMOR', ID_ARMOR, armorMod, curArmorMod, force)
    applyIfChanged(p, 'ARMOR_TOUGHNESS', ID_TOUGH, toughMod, curToughMod, force)
    applyIfChanged(p, 'KNOCKBACK_RESISTANCE', ID_KB, kbMod, curKbMod, force)

    var dr = GS.round2(GS.damageReduction(def))
    var totalAtk = GS.round2(getAttrValue(p, 'ATTACK_DAMAGE'))
    var snap = {
      inRrpg: 1, atk: totalAtk, weaponAtk: GS.round1(wi.atk), vanillaAtk: GS.round1(wi.vanillaTotal),
      ranged: wi.ranged > 0 ? GS.round1(wi.ranged) : 0, def: def, dr: dr, kb: kb, item: wi.id,
      level: lv, blocked: blocked.list.length
    }
    var sig = 'rrpg|' + wi.id + '|' + wi.vanillaTotal + '|' + wi.atk + '|' + atkDelta + '|' +
      baseArmor + '|' + baseTough + '|' + def + '|' + kb + '|' + totalAtk + '|' + wi.ranged + '|' +
      lv + '|' + blocked.armor + '|' + blocked.tough + '|' + blocked.rrpgDef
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

  // ── 레벨 미달 바닐라 무기 — 차단 이벤트 ────────────────────────
  // 블록 우클릭에서 막지 않을 '블록 상호작용' (RpgWeapon_Server 와 같은 기준)
  var PASS_BLOCK_PARTS = [
    'chest', 'barrel', 'shulker_box', 'door', 'trapdoor', 'fence_gate', 'gate', 'button', 'lever',
    'crafting_table', 'table', 'furnace', 'smelter', 'anvil', 'grindstone', 'smithing', 'enchant',
    'stonecutter', 'loom', 'cartography', 'lectern', 'sign', 'bed', 'campfire', 'bell', 'jukebox',
    'note_block', 'cake', 'candle', 'composter', 'beehive', 'bee_nest', 'cauldron', 'respawn_anchor',
    'chiseled_stone_bricks', 'portal'
  ]
  function isPassBlock(blockId) {
    var id = String(blockId || '').toLowerCase()
    if (!id) return false
    var path = id.indexOf(':') >= 0 ? id.substring(id.indexOf(':') + 1) : id
    for (var i = 0; i < PASS_BLOCK_PARTS.length; i++) {
      if (path.indexOf(PASS_BLOCK_PARTS[i]) >= 0) return true
    }
    return false
  }
  function blockIdAt(event) {
    try {
      var lv = event.getLevel()
      var pos = event.getPos()
      var lb = lv.kjs$getBlock(pos)
      if (lb) {
        var a = ''
        try { a = String(typeof lb.kjs$getId === 'function' ? lb.kjs$getId() : lb.id) } catch (eA) { a = '' }
        if (a && a.indexOf(':') > 0) return a
        var b = String(lb.id || '')
        if (b && b.indexOf(':') > 0) return b
      }
    } catch (e0) {}
    try {
      var lv2 = event.getLevel()
      var st = lv2.getBlockState(event.getPos())
      var bl = st.getBlock()
      var k = String(bl.kjs$getKey().location())
      if (k && k.indexOf(':') > 0) return k
    } catch (e1) {}
    return ''
  }
  function stampItemOf(direct) {
    if (!direct) return ''
    try {
      var pd = direct.persistentData
      if (!pd || pd.getInt('raks_weapon_stamp') !== 1) return ''
      return String(pd.getString('raks_weapon_item') || '')
    } catch (e) { return '' }
  }
  function onLevelIncoming(event) {
    var victim = null
    try { victim = event.getEntity() } catch (e0) {}
    if (!victim) return false
    var src = null
    try { src = event.getSource() } catch (e1) {}
    if (!src) return false
    var attacker = null
    var direct = null
    try { attacker = src.getEntity() } catch (e2) {}
    try { direct = src.getDirectEntity() } catch (e3) {}
    if (!attacker && !direct) return false
    if (attacker === victim) return false
    if (direct && direct !== attacker) {
      // 투사체 — 꼬리표(발사 시점 무기) 우선, 없으면 주인 주손
      var owner = isPlayerLike(attacker) ? attacker : null
      if (!owner) { try { var o = direct.getOwner(); if (o && isPlayerLike(o)) owner = o } catch (e4) {} }
      if (!owner) return false
      if (entityDimId(owner) !== DIM) return false
      var wid = stampItemOf(direct)
      if (!wid) wid = stackId(handStackOf(owner, 'main'))
      var rp = vanillaWeaponRestrictionById(owner, wid)
      if (!rp) return false
      announce(owner, rp, 'hurt', 1200)
      return true
    }
    if (!isPlayerLike(attacker)) return false
    if (entityDimId(attacker) !== DIM) return false
    var r = vanillaWeaponRestriction(attacker, 'main')
    if (!r) return false
    announce(attacker, r, 'hurt', 1200)
    return true
  }
  // 10틱마다 확인 — 처음 상태가 됐을 때 1회만 안내 (스팸 방지)
  var HOLD_STATE = {}
  var ARMOR_HOLD = {}
  var ARMOR_LV_HOLD = {}
  function checkLevelNotices(p) {
    if (!p || !isPlayerLike(p)) return
    var uid = uuidStr(p) || playerName(p)
    if (!uid) return
    if (entityDimId(p) !== DIM) {
      delete HOLD_STATE[uid]
      delete ARMOR_HOLD[uid]
      delete ARMOR_LV_HOLD[uid]
      return
    }
    var lv = playerLevelOf(p)
    var r = vanillaWeaponRestriction(p, 'main') || vanillaWeaponRestriction(p, 'off')
    if (r) {
      var wsig = String(r.itemId || '') + '|' + String(r.reqLevel || '') + '|' + String(r.level || '')
      if (HOLD_STATE[uid] !== wsig) {
        HOLD_STATE[uid] = wsig
        try { p.displayClientMessage(Text.of(String(r.message)), true) } catch (e0) {}
      }
    } else {
      delete HOLD_STATE[uid]
    }
    var blocked = nonJobArmorOf(p, lv)
    // 외형만 남는 방어구(직업·철·다이아·네더라이트 외)만 안내한다
    var extIds = ''
    var lvMaxReq = 0
    var i
    for (i = 0; i < blocked.list.length; i++) {
      var bi = blocked.list[i]
      if (GS.hasRrpgTableArmor(bi.id)) {
        if (bi.def <= 0 && bi.req > lv && bi.req > lvMaxReq) lvMaxReq = bi.req
      } else {
        extIds += (extIds ? ',' : '') + bi.id
      }
    }
    // 직업 Lv.20 방어구 — 레벨 미달이면 그 부위 방어 효과 0 안내 (2026-12-25)
    for (var sLv = 1; sLv <= 4; sLv++) {
      var jst = wornArmorStack(p, sLv)
      var jid = stackId(jst)
      if (!jid) continue
      var jReq = jobArmorReqOf(jid)
      if (jReq > lv && jReq > lvMaxReq) lvMaxReq = jReq
    }
    if (extIds) {
      var asig = 'nonjobarmor|' + extIds
      if (ARMOR_HOLD[uid] !== asig) {
        ARMOR_HOLD[uid] = asig
        try {
          p.displayClientMessage(Text.of('§eRRPG에선 직업 갑옷과 철·다이아·네더라이트 방어구만 방어력이 적용돼요 · 그 외 갑옷은 외형만이에요'), true)
        } catch (e1) {}
      }
    } else {
      delete ARMOR_HOLD[uid]
    }
    if (lvMaxReq > 0) {
      var lsig = 'armorlv|' + lv + '|' + lvMaxReq
      if (ARMOR_LV_HOLD[uid] !== lsig) {
        ARMOR_LV_HOLD[uid] = lsig
        try { p.displayClientMessage(Text.of(GS.armorLevelMessage(lvMaxReq, lv)), true) } catch (e2) {}
      }
    } else {
      delete ARMOR_LV_HOLD[uid]
    }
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
  // RRPG 몹·보스 방어력 — 2027-01-01 새 채널: ARMOR_TOUGHNESS 속성 값 = RRPG 방어력(def).
  //   바닐라 ARMOR 는 RRPG 몹·보스에게 0으로 막혀 있다(RpgLevel_Server · 각 보스 스크립트) → 바닐라 경감 0.
  //   ARMOR_TOUGHNESS 는 ARMOR 가 0이면 바닐라 공식에 아무 영향을 주지 않으므로 저장·클라 동기화(체력바 표시)에만 쓴다.
  function mobDefenseValue(ent) {
    var holder = attrHolder('ARMOR_TOUGHNESS')
    if (!holder) return 0
    var v = 0
    try { v = Number(ent.getAttributeValue(holder)) } catch (e0) { v = 0 }
    if (!isFinite(v) || v <= 0) return 0
    return v
  }
  function onDamagePreLowest(event) {
    var target = null
    try { target = event.getEntity() } catch (e0) {}
    if (!target) { try { target = event.entity } catch (e1) {} }
    if (!target) return
    if (entityDimId(target) !== DIM) return
    var source = null
    try { source = event.getSource() } catch (e2) {}
    if (!source) { try { source = event.source } catch (e3) {} }
    if (bypassesArmor(source)) return
    var dmg = damageOfPre(event)
    if (!(dmg > 0)) return
    // ── 플레이어가 아닌 RRPG 몹·보스: ARMOR_TOUGHNESS = RRPG 방어력 → 같은 def/(def+50) 곡선 ──
    if (!isPlayerLike(target)) {
      var mdef = mobDefenseValue(target)
      if (mdef <= 0) return
      var mout = GS.applyDefense(dmg, mdef)
      if (mout > 0 && Math.abs(mout - dmg) > 0.0001) setDamagePre(event, mout)
      return
    }
    // ── 플레이어: 때마다 최신 장비 기준으로 방어력 갱신 (장비 교체 직후도 바로 반영) ──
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
        if (!p || !isPlayerLike(p)) return
        refreshPlayer(p, false)
        if (tickCount % 10 === 0) checkLevelNotices(p)
      })
    })
  } catch (eReg5) { console.error(TAG + ' PlayerEvents.tick 등록 실패: ' + eReg5) }

  try {
    NativeEvents.onEvent('net.neoforged.neoforge.event.entity.player.AttackEntityEvent', function (event) {
      var cancel = false
      safe('lvl_attack', function () {
        var p = eventPlayer(event)
        var r = vanillaWeaponRestriction(p, 'main')
        if (r) { announce(p, r, 'attack', 1200); cancel = true }
      })
      if (cancel) event.setCanceled(true)
    })
  } catch (eReg8) { console.error(TAG + ' AttackEntityEvent 등록 실패: ' + eReg8) }

  try {
    NativeEvents.onEvent('net.neoforged.neoforge.event.entity.player.PlayerInteractEvent$RightClickItem', function (event) {
      var cancel = false
      safe('lvl_use', function () {
        var p = eventPlayer(event)
        var r = vanillaWeaponRestriction(p, eventHand(event))
        if (r) { announce(p, r, 'use', 1200); cancel = true }
      })
      if (cancel) event.setCanceled(true)
    })
  } catch (eReg9) { console.error(TAG + ' RightClickItem 등록 실패: ' + eReg9) }

  try {
    NativeEvents.onEvent('net.neoforged.neoforge.event.entity.player.PlayerInteractEvent$RightClickBlock', function (event) {
      var cancel = false
      safe('lvl_useblock', function () {
        var p = eventPlayer(event)
        var r = vanillaWeaponRestriction(p, eventHand(event))
        if (!r) return
        if (isPassBlock(blockIdAt(event))) return
        announce(p, r, 'useblock', 1200)
        cancel = true
      })
      if (cancel) {
        try { if (InteractionResultCls && typeof event.setCancellationResult === 'function') event.setCancellationResult(InteractionResultCls.SUCCESS) } catch (eRes) {}
        event.setCanceled(true)
      }
    })
  } catch (eReg10) { console.error(TAG + ' RightClickBlock 등록 실패: ' + eReg10) }

  try {
    NativeEvents.onEvent('net.neoforged.neoforge.event.entity.living.LivingIncomingDamageEvent', function (event) {
      var cancel = false
      safe('lvl_incoming', function () { cancel = onLevelIncoming(event) })
      if (cancel) event.setCanceled(true)
    })
  } catch (eReg11) { console.error(TAG + ' LivingIncomingDamageEvent 등록 실패: ' + eReg11) }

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
  GS.srv.levelOf = playerLevelOf
  GS.srv.nonJobArmorOf = nonJobArmorOf
  GS.srv.blockedArmorOf = nonJobArmorOf // 구 이름 호환 (QA/다른 스크립트)
  GS.srv.vanillaWeaponRestriction = vanillaWeaponRestriction

  console.info(TAG + ' 로드 완료 — RRPG 차원에서만 장비 공격력(바닐라 검·삼지창 고정 하향·커스텀 표 유지) · 방어력(직업 갑옷 + 철·다이아·네더라이트 부위당 2/4/6, 방어+강도×' + GS.TOUGHNESS_TO_DEF + ' → def/(def+' + GS.DR_K + ') 최대 ' + Math.round(GS.DR_MAX * 100) + '%) · RRPG 몹·보스 방어(ARMOR_TOUGHNESS → def/(def+' + GS.DR_K + ')) · 바닐라 장비 레벨 제한 별도 계산 · 생활 월드는 바닐라 유지')
})()
