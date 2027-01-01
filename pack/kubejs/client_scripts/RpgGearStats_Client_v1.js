// kubejs/client_scripts/RpgGearStats_Client_v1.js
// ⚔️ RRPG 장비 공격력·방어력 분리 계산 — 클라이언트 (v2 · 2026-12-22)
//   필요: kubejs/startup_scripts/RpgGearStats_Shared_v1.js (공식 · global.RpgGearStats)
//         kubejs/client_scripts/RpgLevel_Client_v1.js (RpgLevel.cli.state — 현재 직업·차원·레벨)
//
// ── 무엇을 하나 ──────────────────────────────────────────────────
//   · 서버가 rpg:gear 로 보낸 RRPG 장비 수치(공격력·방어력·감소율·넉바 저항)를 받아
//     RpgGearStats.cli (state/attack/defense/dr) 로 제공 → RpgHud_Client · Menu_Client 가 읽는다.
//   · 아이템 툴팁(ItemTooltipEvent · high 우선순위):
//       생활 월드: 아무 줄도 붙이지 않는다 (바닐라 수치 그대로).
//       RRPG 차원: 아이템별 [RRPG 공격력] / [RRPG 방어력] 줄을 따로 붙여 구분 표시한다.
//         · 무기: RRPG 공격력(무기 몫) / 원거리 무기는 원거리·근접 값
//         · 도구: RRPG 공격력 1.0 (도구 전투 피해 1 제한)
//         · 방어구: 부위 RRPG 방어력 + 장착 합계·피해 감소율(서버 동기화 값)
//           직업 갑옷은 직업 일치 시 목표값(2027-01-01 새 표), 바닐라 철·다이아·네더라이트는 부위당 2/4/6,
//           그 외 일반·모드 방어구는 0.0(외형만). 레벨 미달 바닐라 부위는 0.0으로 표시한다.
//         · 바닐라 검·활·석궁·삼지창·철퇴·방어구: [필요 레벨 Lv.N] 줄을 함께 붙이고
//           현재 RRPG 레벨(RpgLevel.cli.state().level)과 비교해 충족(초록)/부족(빨강)을 색으로 구분한다.
//           (직업 전용 무기의 [직업 제한] 줄은 RpgWeapon_Client, 레벨 줄은 이 파일이 맡는다)
//     Tooltip_Client_v1.js 등급 카드보다 먼저(high) 붙여, 카드 아이템은 카드 안 '그 밖의 정보'로,
//     그 밖의 아이템은 바닐라 툴팁 아래에 보인다. [직업 제한] 등 RpgWeapon_Client 줄과 라벨이 달라 겹치지 않는다.
//     2026-12-24: 바닐라 장비(minecraft:) 카드는 '전용 직업 · 필요 레벨' 줄을 숨기고 바닐라 실제 수치만 보여 준다
//     (Tooltip_Client). 여기서 붙이는 [공격력]·[방어력]·[필요 레벨] 줄은 카드가 흡수·필터하므로 게임 계산은 그대로다.
//     2026-12-24: isRrpgClient 는 kubejs:rrpg_boss(보스 전용 차원)도 RRPG 차원으로 본다(indexOf(DIM) >= 0).
//
//   Rhino 규칙: var 만 · 화살표 함수/템플릿 금지.
(function () {
  var GS = (typeof global !== 'undefined' && global) ? global.RpgGearStats : null
  if (!GS) {
    console.error('[RRPG장비] RpgGearStats_Shared_v1.js 가 없습니다. 장비 툴팁을 표시하지 않습니다.')
    return
  }
  var TAG = '[RRPG장비]'
  var DIM = GS.DIM
  var SAFE_LOGGED = {}
  function safe(label, fn) {
    try { return fn() } catch (e) {
      var msg = TAG + ' ' + label + ': ' + e
      if (!SAFE_LOGGED[msg]) { SAFE_LOGGED[msg] = true; try { console.error(msg) } catch (e2) {} }
    }
    return undefined
  }
  function textOf(s) {
    var str = String(s === undefined || s === null ? '' : s)
    try { if (typeof Text !== 'undefined' && Text && typeof Text.of === 'function') return Text.of(str) } catch (e1) {}
    return str
  }
  function fmt1(v) {
    var n = Number(v)
    if (!isFinite(n)) n = 0
    return String(Math.round(n * 10) / 10)
  }

  var mc = null
  try { mc = Java.loadClass('net.minecraft.client.Minecraft').getInstance() } catch (e0) { mc = null }
  var AttributesCls = null
  try { AttributesCls = Java.loadClass('net.minecraft.world.entity.ai.attributes.Attributes') } catch (eA) { AttributesCls = null }
  var EquipmentSlotCls = null
  try { EquipmentSlotCls = Java.loadClass('net.minecraft.world.entity.EquipmentSlot') } catch (eS) { EquipmentSlotCls = null }

  // ── 서버 동기화 상태 (rpg:gear) ──────────────────────────────────
  var myState = null
  function nbtNum(d, key, defVal) {
    if (!d) return defVal
    try { if (typeof d.contains === 'function' && d.contains(key)) return Number(d.getDouble(key)) } catch (e) {}
    var n = Number(d[key])
    return isNaN(n) ? defVal : n
  }
  try {
    NetworkEvents.dataReceived('rpg:gear', function (event) {
      try {
        var d = event.data
        myState = {
          inRrpg: nbtNum(d, 'inRrpg', 0) !== 0,
          atk: nbtNum(d, 'atk', 0),
          weaponAtk: nbtNum(d, 'weaponAtk', 0),
          vanillaAtk: nbtNum(d, 'vanillaAtk', 0),
          ranged: nbtNum(d, 'ranged', 0),
          def: nbtNum(d, 'def', 0),
          dr: nbtNum(d, 'dr', 0),
          kb: nbtNum(d, 'kb', 0),
          item: ''
        }
        try { myState.item = String(d.getString('item') || '') } catch (eItem) {
          try { myState.item = String(d.item || '') } catch (eItem2) {}
        }
      } catch (e) { safe('gear_state', e) }
    })
  } catch (eReg) { console.error(TAG + ' rpg:gear 등록 실패: ' + eReg) }

  try { if (ClientEvents && ClientEvents.loggedIn) ClientEvents.loggedIn(function (event) { myState = null }) } catch (eLogin) {}

  // 클라 다리 — 다른 클라 스크립트가 읽는 값
  try {
    GS.cli.state = function () { return myState }
    GS.cli.defense = function () { return (myState && myState.inRrpg) ? Number(myState.def) || 0 : null }
    GS.cli.attack = function () { return (myState && myState.inRrpg) ? Number(myState.atk) || 0 : null }
    GS.cli.dr = function () { return (myState && myState.inRrpg) ? Number(myState.dr) || 0 : null }
    GS.cli.kb = function () { return (myState && myState.inRrpg) ? Number(myState.kb) || 0 : null }
    GS.cli.isRrpg = function () { return isRrpgClient() }
  } catch (eCli) {}

  // ── 현재 차원 판정 ───────────────────────────────────────────────
  function clientDimId() {
    var out = ''
    try {
      var lv = mc ? mc.level : null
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
  function isRrpgClient() {
    var d = clientDimId()
    // kubejs:rrpg · 보스 전용 차원 kubejs:rrpg_boss 둘 다 RRPG 차원으로 본다 (2026-12-24)
    if (d) return d.indexOf(DIM) >= 0
    try {
      var R = (typeof global !== 'undefined' && global) ? global.RpgLevel : null
      if (R && R.cli && typeof R.cli.state === 'function') {
        var st = R.cli.state()
        if (st) return !!st.inRrpg
      }
    } catch (e) {}
    return false
  }
  function currentJobId() {
    try {
      var R = (typeof global !== 'undefined' && global) ? global.RpgLevel : null
      if (R && R.cli && typeof R.cli.state === 'function') {
        var st = R.cli.state()
        if (st && st.job) return String(st.job)
      }
    } catch (e) {}
    return ''
  }
  function currentLevel() {
    var lv = 1
    try {
      var R = (typeof global !== 'undefined' && global) ? global.RpgLevel : null
      if (R && R.cli && typeof R.cli.state === 'function') {
        var st = R.cli.state()
        if (st && st.level !== undefined && st.level !== null) {
          var n = Number(st.level)
          if (isFinite(n) && n >= 1) lv = Math.floor(n)
        }
      }
    } catch (e) {}
    return lv
  }

  // 바닐라·공용 장비 RRPG 레벨 제한 줄 — [필요 레벨 Lv.N] (레벨 충족 초록 / 부족 빨강)
  // 2026-12-25: 직업 Lv.20 방어구(필요 레벨 Lv.20)도 같은 줄을 붙인다.
  // 2026-12-30: Lv.5/10/15/20 직업 방어구(jobArmorReqLevelOf) · Lv.1 공용 방어구(rrpgTableArmorReqLevelOf) 전 티어 공통.
  function levelLineFor(id) {
    var wReq = 0
    var aReq = 0
    try { wReq = Number(GS.vanillaWeaponReqLevelOf(id)) || 0 } catch (e0) { wReq = 0 }
    try { aReq = Number(GS.rrpgTableArmorReqLevelOf(id)) || 0 } catch (e1) { aReq = 0 }
    var jReq = 0
    try { jReq = Number(GS.jobArmorReqLevelOf(id)) || 0 } catch (eJ) { jReq = 0 }
    if (!(wReq > 0) && !(aReq > 0) && !(jReq > 0)) return ''
    var isArmor = wReq > 0 ? false : ((aReq > 0) || jReq > 0)
    var req = wReq > 0 ? wReq : (aReq > 0 ? aReq : jReq)
    var lv = currentLevel()
    if (lv >= req) {
      return '§a§l[필요 레벨 Lv.' + String(req) + '] §r§a' + (isArmor ? '착용 가능' : '사용 가능')
    }
    return '§c§l[필요 레벨 Lv.' + String(req) + '] §r§c레벨 부족 (현재 Lv.' + String(lv) + ')'
  }

  // ── 아이템 속성 읽기 (서버와 같은 방식) ─────────────────────────
  function attrHolder(attrName) {
    if (!AttributesCls) return null
    try { return AttributesCls[attrName] || null } catch (e) { return null }
  }
  function modifierAmount(m) {
    if (!m) return 0
    try { if (typeof m.amount === 'function') return Number(m.amount()) || 0 } catch (e1) {}
    try { if (m.amount !== undefined && m.amount !== null) return Number(m.amount) || 0 } catch (e2) {}
    return 0
  }
  function sameAttr(holder, target, attrName) {
    if (!holder || !target) return false
    try { if (holder === target) return true } catch (e0) {}
    try { if (holder.equals && holder.equals(target)) return true } catch (e1) {}
    try { if (typeof holder.value === 'function' && typeof target.value === 'function' && holder.value() === target.value()) return true } catch (e2) {}
    try {
      var s1 = String(holder)
      if (s1 && s1 !== '[object Object]') {
        if (s1 === String(target)) return true
        var low = s1.toLowerCase()
        var an = String(attrName || '').toLowerCase()
        // 정확한 이름만 — 'armor' 가 'armor_toughness' 에 잘못 걸리지 않게
        if (an && low === an) return true
        if (an && low.length > an.length + 1 && low.substring(low.length - an.length - 1) === ':' + an) return true
      }
    } catch (e3) {}
    return false
  }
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
  function stackId(st) {
    if (!st) return ''
    try { if (typeof st.isEmpty === 'function' && st.isEmpty()) return '' } catch (e0) {}
    var id = ''
    try { id = String(st.id === undefined || st.id === null ? '' : st.id) } catch (e1) { id = '' }
    if (!id) { try { id = String(st.getId()) } catch (e2) { id = '' } }
    if (id === 'minecraft:air' || id === 'air') return ''
    return id
  }

  // 아이템에 붙은 바닐라 속성 측정 — 툴팁 상단 표의 실제 적용 값(공격력·공격 속도·방어력)에 쓴다.
  // 실패하면 null 로 두고 공용 표(RpgGearStats_Shared) 값으로 대체한다.
  function measureStack(st) {
    var out = { attack: null, attackSpeed: null, armor: null, toughness: null }
    if (!st) return out
    var a = sumStackAttr(st, 'MAINHAND', 'ATTACK_DAMAGE')
    if (a !== null) out.attack = 1 + a
    var s = sumStackAttr(st, 'MAINHAND', 'ATTACK_SPEED')
    if (s !== null) out.attackSpeed = 4 + s
    var id = stackId(st)
    var slotIdx = 0
    try { slotIdx = Number(GS.armorSlotOf(id)) || 0 } catch (eS) { slotIdx = 0 }
    if (slotIdx >= 1 && slotIdx <= 4) {
      out.armor = sumStackAttr(st, SLOT_NAMES[slotIdx], 'ARMOR')
      out.toughness = sumStackAttr(st, SLOT_NAMES[slotIdx], 'ARMOR_TOUGHNESS')
    }
    return out
  }

  var SLOT_NAMES = ['', 'HEAD', 'CHEST', 'LEGS', 'FEET']
  var SLOT_FALLBACK = ['', 'headArmorItem', 'chestArmorItem', 'legsArmorItem', 'feetArmorItem']
  function wornStackOf(slotIdx) {
    if (!mc || !mc.player) return null
    try {
      var key = SLOT_FALLBACK[slotIdx]
      if (key && mc.player[key]) return mc.player[key]
    } catch (e) {}
    try {
      var inv = mc.player.inventory
      if (inv && typeof inv.getItem === 'function') return inv.getItem(36 + slotIdx - 1)
    } catch (e2) {}
    return null
  }

  // ── 툴팁 줄 만들기 ──────────────────────────────────────────────
  function armorLines(st, id) {
    var out = []
    var slotIdx = GS.armorSlotOf(id)
    if (!slotIdx || slotIdx < 1 || slotIdx > 4) return out
    var rawA = sumStackAttr(st, SLOT_NAMES[slotIdx], 'ARMOR')
    var rawT = sumStackAttr(st, SLOT_NAMES[slotIdx], 'ARMOR_TOUGHNESS')
    var va = GS.vanillaArmorOf(id)
    if (rawA === null) rawA = va.a
    if (rawT === null) rawT = va.t
    var jobId = currentJobId()
    var jobGear = null
    try {
      var J = (typeof global !== 'undefined' && global) ? global.RpgJob : null
      if (J && typeof J.gearOf === 'function') jobGear = J.gearOf(id)
    } catch (eG) {}
    var isJobArmor = !!(jobGear && jobGear.slot >= 1 && jobGear.slot <= 4)
    var lv = currentLevel()
    var piece = GS.pieceDefense(id, rawA, rawT, jobId, lv)
    var text = ''
    if (!isJobArmor) {
      if (!(rawA > 0) && !(rawT > 0)) return out
      var listed = false
      try { listed = GS.hasRrpgTableArmor(id) } catch (eL) { listed = false }
      if (listed) {
        // 바닐라 철·다이아·네더라이트 방어구(부위당 2/4/6) · Lv.1 공용 방어구([1,2,1,1]) — 레벨 미달 부위는 0
        if (piece > 0) {
          text = '§b§l[방어력] §r§f' + fmt1(piece)
        } else {
          var req = 0
          try { req = Number(GS.rrpgTableArmorReqLevelOf(id)) || 0 } catch (eR) { req = 0 }
          text = '§b§l[방어력] §r§f0 §8· 레벨 부족 (필요 Lv.' + String(req) + ' · 현재 Lv.' + String(lv) + ')'
        }
      } else {
        // 그 외 일반·모드 방어구 — 방어 효과 없음 (가죽·사슬·금·거북 등딱지·모드)
        text = '§b§l[방어력] §r§f0 §8· 외형만'
      }
    } else if (piece <= 0) {
      var jReq2 = 0
      try { jReq2 = Number(GS.jobArmorReqLevelOf(id)) || 0 } catch (eJ2) { jReq2 = 0 }
      if (jReq2 > 0 && jobGear && jobGear.job && jobGear.job.id === jobId && lv < jReq2) {
        text = '§b§l[방어력] §r§f0 §8· 레벨 부족 (필요 Lv.' + String(jReq2) + ' · 현재 Lv.' + String(lv) + ')'
      } else {
        text = '§b§l[방어력] §r§f0 §8· 외형만'
      }
    } else {
      text = '§b§l[방어력] §r§f' + fmt1(piece)
    }
    out.push(text)
    return out
  }

  function weaponLines(st, id) {
    var out = []
    var measuredSum = sumStackAttr(st, 'MAINHAND', 'ATTACK_DAMAGE')
    var measuredTotal = measuredSum === null ? null : (1 + measuredSum)
    var wepAtk = GS.weaponAttack(id, measuredTotal)
    var rng = GS.isRangedId(id)
    var tool = false
    try { tool = (typeof GS.isToolId === 'function') ? !!GS.isToolId(id) : false } catch (eT) { tool = false }
    var known = false
    var custom = false
    var jobWeapon = false
    var shared = false
    try { if (GS.VANILLA_WEAPON_TOTAL && GS.VANILLA_WEAPON_TOTAL[id] !== undefined) known = true } catch (eK) {}
    try {
      var C = (typeof global !== 'undefined' && global) ? global.RpgCustomWeapons : null
      if (C && typeof C.isCustomWeapon === 'function') custom = !!C.isCustomWeapon(id)
    } catch (eC) {}
    try {
      var W = (typeof global !== 'undefined' && global) ? global.RpgWeapon : null
      if (W) {
        if (typeof W.isJobWeapon === 'function') jobWeapon = !!W.isJobWeapon(id)
        if (typeof W.isSharedSword === 'function') shared = !!W.isSharedSword(id)
        if (typeof W.isCommonWeapon === 'function' && W.isCommonWeapon(id)) shared = true   // 초보자 공용 나무검
      }
    } catch (eW) {}
    var show = custom || rng || tool || known || jobWeapon || shared || (measuredTotal !== null && measuredTotal > 1)
    if (!show) return out

    if (tool) {
      out.push('§6§l[공격력] §r§f1')
      return out
    }
    if (rng) {
      var rangedBase = GS.rangedBaseOf(id, measuredTotal)
      out.push('§6§l[공격력] §r§f' + fmt1(rangedBase))
      return out
    }
    out.push('§6§l[공격력] §r§f' + fmt1(wepAtk))
    return out
  }

  // 직업 방어구 세트 효과 줄 — [2세트] · [4세트] (2027-01-01 2세트/4세트 · % 통일)
  function setBonusTooltipLines(id) {
    var out = []
    var J = (typeof global !== 'undefined' && global) ? global.RpgJob : null
    if (!J || typeof J.gearOf !== 'function' || typeof J.setBonusLinesOf !== 'function') return out
    var gi = null
    try { gi = J.gearOf(id) } catch (e0) { gi = null }
    if (!gi || !(gi.slot >= 1 && gi.slot <= 4) || !gi.job) return out
    var tier = String(gi.tier || '')
    if (!tier || tier === 'lv5' || tier === 'lv1') return out
    var lines = null
    try { lines = J.setBonusLinesOf(gi.job.id, tier) } catch (e1) { lines = null }
    if (!lines) return out
    if (lines.p2) out.push('§d§l[2세트] §r§f' + String(lines.p2))
    if (lines.p4) out.push('§d§l[4세트] §r§f' + String(lines.p4))
    return out
  }

  function tooltipLinesFor(st) {
    var out = []
    if (!st) return out
    var id = stackId(st)
    if (!id) return out
    var lvl = levelLineFor(id)
    if (lvl) out.push(lvl)
    var armor = armorLines(st, id)
    var i
    for (i = 0; i < armor.length; i++) out.push(armor[i])
    var sbl = setBonusTooltipLines(id)
    for (i = 0; i < sbl.length; i++) out.push(sbl[i])
    var weapon = weaponLines(st, id)
    for (i = 0; i < weapon.length; i++) out.push(weapon[i])
    return out
  }

  function onItemTooltip(event) {
    if (!isRrpgClient()) return   // 생활 월드: 바닐라 수치 그대로
    var st = null
    try { st = (typeof event.getItemStack === 'function') ? event.getItemStack() : event.itemStack } catch (e0) { st = null }
    if (!st) return
    try { if (typeof st.isEmpty === 'function' && st.isEmpty()) return } catch (e1) {}
    var lines = tooltipLinesFor(st)
    if (!lines.length) return
    var list = null
    try { list = (typeof event.getToolTip === 'function') ? event.getToolTip() : event.toolTip } catch (e3) { list = null }
    if (!list) return
    var i
    for (i = 0; i < lines.length; i++) {
      try { list.add(textOf(lines[i])) } catch (eAdd) {}
    }
  }

  var handler = function (event) { safe('tooltip', function () { onItemTooltip(event) }) }
  var EVENT = 'net.neoforged.neoforge.event.entity.player.ItemTooltipEvent'
  try {
    NativeEvents.onEvent('high', EVENT, handler)
  } catch (eHigh) {
    try {
      NativeEvents.onEvent(EVENT, handler)
    } catch (eNorm) {
      console.error(TAG + ' ItemTooltipEvent 등록 실패: ' + eNorm)
      return
    }
  }

  // QA·다른 스크립트용 (global 새 키 없이 기존 cli 속성만)
  try { GS.cli.tooltipLinesFor = tooltipLinesFor } catch (eExp) {}
  try { GS.cli.measureStack = measureStack } catch (eExp2) {}

  console.info(TAG + ' 클라 준비 완료 — 장비 툴팁 [공격력·방어력] 표시 · 생활 월드 툴팁 변경 없음')
})()
