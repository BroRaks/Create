// kubejs/server_scripts/RpgAccessory_Server_v1.js
// 💍 RRPG 장신구 서버 — Curios 장착 스탯을 RRPG 차원에서 실제로 적용 (추가 6 · 2026-12-22)
//   필요: startup_scripts/RpgAccessory_Shared_v1.js (장신구 표 · 합산 · 상한)
//         startup_scripts/RpgJob_Shared_v1.js · RpgLevel_Shared_v1.js · RpgSkill_Shared_v1.js (선택)
//
// ── 무엇을 하나 ──────────────────────────────────────────────────
//   1) Curios 칸(handler.getEquippedCurios)에 든 우리 장신구 12종을 세어 합산한다.
//   2) RRPG 차원(kubejs:rrpg) 안에서만 플레이어 속성에 붙인다 (생활 월드에서는 떼어 낸다):
//        공격력        ATTACK_DAMAGE  +atk          (ADD_VALUE)  — 근접·스킬 공격력(attackOf)에 함께 반영
//        최대 체력     MAX_HEALTH     +hp           (ADD_VALUE)  — 비율 유지
//        이동 속도     MOVEMENT_SPEED +speed        (ADD_MULTIPLIED_BASE)
//   3) 치명타 확률 — 공격·스킬로 적에게 피해를 줄 때 확률 굴림 → 1.5배 (LivingDamageEvent$Pre LOW)
//   4) 마나 재생/초 — 전 직업이 RRPG 안에서 1초마다 총합만큼 마나를 더 회복한다
//   5) 스킬 쿨타임 감소 — RpgSkill_Server 가 적은 쿨타임 종료 시각(persistentData
//      raks_skill_cd_<id>)을 알아채고 남은 시간을 (1 - cdr) 로 줄여 다시 적는다.
//      (RpgSkill_Server_v1.js 를 고치지 않고 그대로 둔 채 관찰·보정만 한다)
//   6) 명령어 /장신구 — 장착 목록·합계 스탯, /장신구 목록 — 전체 12종 도감을 채팅으로 보여 준다.
//
//   저장: 플레이어 persistentData 의 기존 키만 읽고 쓰며(raks_skill_cd_* · raks_job_mana),
//         새 저장 키는 만들지 않는다. 속성 모디파이어 id: raks:acc_atk · raks:acc_hp · raks:acc_speed.
//   ※ startup 파일을 바꾸면 게임을 "재시작"해야 적용됩니다.
//   Rhino 규칙: var 만 · 화살표 함수/템플릿 금지.
(function () {
  var A = (typeof global !== 'undefined' && global) ? global.RpgAccessory : null
  if (!A) {
    console.error('[RPG장신구] startup_scripts/RpgAccessory_Shared_v1.js 가 없습니다. 파일을 넣고 게임을 "재시작"하세요.')
    return
  }
  var R = (typeof global !== 'undefined' && global) ? global.RpgLevel : null
  var J = (typeof global !== 'undefined' && global) ? global.RpgJob : null
  var S = (typeof global !== 'undefined' && global) ? global.RpgSkill : null
  var TAG = '[RPG장신구]'
  var DIM = A.DIM
  var CRIT_MULT = 1.5
  var K_JOB = 'raks_job'
  var K_LEVEL = 'raks_rpg_level'
  var K_MANA = 'raks_job_mana'
  var K_CD_PREFIX = 'raks_skill_cd_'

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
  var BuiltInRegistriesCls = loadClass('net.minecraft.core.registries.BuiltInRegistries')
  var CuriosApiCls = loadClass('top.theillusivec4.curios.api.CuriosApi')
  var OP_ADD = OperationCls ? OperationCls.ADD_VALUE : null
  var OP_MULT_BASE = OperationCls ? OperationCls.ADD_MULTIPLIED_BASE : null

  function rl(path) {
    if (!ResourceLocationCls) return null
    try { return ResourceLocationCls.parse(path) } catch (e) {}
    try {
      var cut = path.indexOf(':')
      return ResourceLocationCls.fromNamespaceAndPath(path.substring(0, cut), path.substring(cut + 1))
    } catch (e2) {}
    return null
  }

  // ── 공통 도우미 (기존 Rpg* 서버 스크립트와 같은 방식) ─────────────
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
    try { if (x.player === true) return true } catch (e) {}
    try { if (x.inventory) return true } catch (e2) {}
    return false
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
        var a
        for (a = 0; a < n; a++) out.push(src.get(a))
        return
      }
    } catch (e1) {}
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
  function playerName(p) {
    try { if (p && typeof p.getName === 'function') return String(p.getName().getString()) } catch (e0) {}
    try { if (p && p.name) return String(p.name) } catch (e1) {}
    try { if (p && p.scoreboardName) return String(p.scoreboardName) } catch (e2) {}
    return '플레이어'
  }
  function tell(p, text) { try { p.tell(String(text)) } catch (e) {} }
  function actionBar(p, text) { try { p.displayClientMessage(Text.of(String(text)), true) } catch (e) {} }
  function stackId(st) {
    if (!st) return ''
    try { if (typeof st.isEmpty === 'function' && st.isEmpty()) return '' } catch (e0) {}
    try { return String(st.id) } catch (e1) {}
    try { return String(st.getId()) } catch (e2) {}
    return ''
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
    var lv = pdInt(p, K_LEVEL, 0)
    if (!(lv >= 0)) lv = 0
    if (R && lv > R.MAX_LEVEL) lv = R.MAX_LEVEL
    return lv
  }

  // ── 속성 모디파이어 ──────────────────────────────────────────────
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

  // ── 장착 장신구 읽기 ────────────────────────────────────────────
  function equippedIdsOf(p) {
    var out = []
    if (!p || !CuriosApiCls) return out
    try {
      var opt = CuriosApiCls.getCuriosInventory(p)
      var handler = null
      if (opt && typeof opt.isPresent === 'function' && opt.isPresent()) handler = opt.get()
      else if (opt && typeof opt.orElse === 'function') handler = opt.orElse(null)
      if (!handler) return out
      var equipped = null
      if (typeof handler.getEquippedCurios === 'function') equipped = handler.getEquippedCurios()
      if (!equipped) return out
      var slots = Math.floor(Number(equipped.getSlots()))
      var i
      for (i = 0; i < slots; i++) {
        var st = equipped.getStackInSlot(i)
        var id = stackId(st)
        if (id && A.itemOf(id)) out.push(id)
      }
    } catch (e) { warnOnce('curios_read', e) }
    return out
  }
  function totalsOf(p) {
    return A.totalsFrom(equippedIdsOf(p))
  }
  // 2026-12-24 2차 — 직업별 스탯 효과(치명·치명 피해·쿨감·마나 회복·최대 마나). 장신구 스탯과 합산한다
  function statEffectsOf(p) {
    var RL = (typeof global !== 'undefined' && global) ? global.RpgLevel : null
    if (RL && typeof RL.statEffectsOfPlayer === 'function') {
      try { return RL.statEffectsOfPlayer(p) } catch (e0) {}
    }
    return null
  }

  // ── 적용 상태 ────────────────────────────────────────────────────
  var STATE = {}     // uuid → { ids, totals, inRrpg, sig }
  var APPLIED = {}   // uuid → 마지막으로 붙인 서명

  function applyModifiers(p, totals, inRrpg) {
    var hpRatio = -1
    try {
      var maxHp = Number(p.getMaxHealth())
      var hp = Number(p.getHealth())
      if (maxHp > 0 && hp > 0) hpRatio = hp / maxHp
    } catch (e0) {}
    if (inRrpg) {
      setModifier(p, 'ATTACK_DAMAGE', 'raks:acc_atk', totals.atk, OP_ADD)
      setModifier(p, 'MAX_HEALTH', 'raks:acc_hp', totals.hp, OP_ADD)
      // 이동 속도는 비율(0.04 = +4%) — ADD_MULTIPLIED_BASE
      if (OP_MULT_BASE) setModifier(p, 'MOVEMENT_SPEED', 'raks:acc_speed', totals.speed, OP_MULT_BASE)
    } else {
      removeModifier(p, 'ATTACK_DAMAGE', 'raks:acc_atk')
      removeModifier(p, 'MAX_HEALTH', 'raks:acc_hp')
      removeModifier(p, 'MOVEMENT_SPEED', 'raks:acc_speed')
    }
    if (hpRatio > 0) {
      try {
        var newMax = Number(p.getMaxHealth())
        if (newMax > 0) {
          var target = Math.max(1, Math.min(newMax, newMax * hpRatio))
          if (Math.abs(Number(p.getHealth()) - target) > 0.01) p.setHealth(target)
        }
      } catch (e1) {}
    }
  }

  // 장착 상태를 다시 읽어 합산·적용한다. 반환: STATE 항목
  function refresh(p, force) {
    if (!p || !isPlayerLike(p)) return null
    var uid = uuidStr(p)
    var ids = equippedIdsOf(p)
    var totals = A.totalsFrom(ids)
    var inRrpg = entityDimId(p) === DIM
    var sig = (inRrpg ? 'rrpg' : 'life') + '|' + totals.atk + '|' + totals.hp + '|' +
      totals.manaRegen + '|' + totals.cdr + '|' + totals.crit + '|' + totals.speed + '|' + ids.join(',')
    if (force || !uid || APPLIED[uid] !== sig) {
      applyModifiers(p, totals, inRrpg)
      if (uid) APPLIED[uid] = sig
    }
    var st = { ids: ids, totals: totals, inRrpg: inRrpg, sig: sig }
    if (uid) STATE[uid] = st
    return st
  }

  // ── 치명타 (공격·스킬 공통 — final damage 직전, LOW 우선순위) ──────
  function sourceAttacker(source) {
    if (!source) return null
    var a = null
    try { a = source.getEntity() } catch (e0) {}
    if (a && isPlayerLike(a)) return a
    try { a = source.getDirectEntity() } catch (e1) {}
    if (a && isPlayerLike(a)) return a
    try { a = source.player } catch (e2) {}
    if (a && isPlayerLike(a)) return a
    return null
  }
  function damageOfPre(event) {
    var v = NaN
    try { v = Number(event.getNewDamage()) } catch (e0) { v = NaN }
    if (isNaN(v)) { try { v = Number(event.getDamage()) } catch (e1) { v = NaN } }
    return isNaN(v) ? 0 : v
  }
  function setDamagePre(event, value) {
    try { if (typeof event.setNewDamage === 'function') { event.setNewDamage(Number(value)); return true } } catch (e0) {}
    try { if (typeof event.setDamage === 'function') { event.setDamage(Number(value)); return true } } catch (e1) {}
    try { event.damage = Number(value); return true } catch (e2) {}
    return false
  }
  // 2026-12-24: 치명타! 액션바 문구 제거(형락님) — 대신 RpgDamageNum_Server 가 같은 타격을 치명타로 분류해
  //   RpgSkillFx 의 치명타 이펙트(황금/주황 스파크 버스트 + 충격 링 + 치명타 사운드)를 띄운다.
  //   → 여기서는 그 표시를 위해 대상id|공격자uuid 키를 S.srv.critMarks 에 남긴다.
  function entityIdNumOf(ent) {
    try { var n = Number(ent.getId()); if (isFinite(n)) return Math.floor(n) } catch (e0) {}
    try { var m = Number(ent.id); if (isFinite(m)) return Math.floor(m) } catch (e1) {}
    return -1
  }
  function markCrit(target, uid) {
    try {
      if (!S || !S.srv) return
      if (!S.srv.critMarks) S.srv.critMarks = {}
      var marks = S.srv.critMarks
      var now = Date.now()
      var key = entityIdNumOf(target) + '|' + uid
      marks[key] = { at: now }
      var n = 0, k
      for (k in marks) { if (marks.hasOwnProperty(k)) n++ }
      if (n > 64) { for (k in marks) { if (marks.hasOwnProperty(k) && now - marks[k].at > 500) delete marks[k] } }
    } catch (eMark) {}
  }
  // 도적 「뒤치기」 패시브: 적의 등 뒤(뒤쪽 ±70° 부채꼴)에서 공격하면 치명타 확률 +25%.
  //   · 깡 데미지 증가는 없다(치명타 판정에만 가산 → 기존 보라 크리 숫자·스파크 연출 그대로 연동).
  //   · 암습(+80%) · 연막(+30%) 배율과는 별개로 critChance 합산 단계에서 더해진다.
  var BACK_CRIT_BONUS = 0.25
  var BACK_CRIT_COS = Math.cos(70 * Math.PI / 180)
  function yawOfForBack(e) {
    var v = NaN
    try { if (typeof e.getYaw === 'function') v = Number(e.getYaw()) } catch (e0) {}
    if (!isFinite(v)) { try { if (typeof e.getYRot === 'function') v = Number(e.getYRot()) } catch (e1) {} }
    if (!isFinite(v)) { try { var pv = e.yRot; if (pv !== undefined && pv !== null && typeof pv !== 'function') v = Number(pv) } catch (e2) {} }
    return isFinite(v) ? v : NaN
  }
  function coordOf(e, prop, fnName) {
    if (!e) return NaN
    try { if (typeof e[fnName] === 'function') { var v = Number(e[fnName]()); if (isFinite(v)) return v } } catch (e0) {}
    try { var w = Number(e[prop]); if (isFinite(w)) return w } catch (e1) {}
    return NaN
  }
  /** 공격자가 대상의 등 뒤(±70°) 안에 있는가. 대상 정면 = (−sin yaw, cos yaw) → 등쪽 = (sin yaw, −cos yaw). */
  function isBehindTarget(attacker, target) {
    try {
      var ax = coordOf(attacker, 'x', 'getX'), az = coordOf(attacker, 'z', 'getZ')
      var tx = coordOf(target, 'x', 'getX'), tz = coordOf(target, 'z', 'getZ')
      if (!isFinite(ax) || !isFinite(az) || !isFinite(tx) || !isFinite(tz)) return false
      var dx = ax - tx, dz = az - tz
      var len = Math.sqrt(dx * dx + dz * dz)
      if (!(len > 0.001)) return false
      var yaw = yawOfForBack(target)
      if (!isFinite(yaw)) return false
      var rad = yaw * Math.PI / 180
      var bx = Math.sin(rad), bz = -Math.cos(rad)
      return (dx * bx + dz * bz) / len >= BACK_CRIT_COS
    } catch (e) { return false }
  }
  function isMeleeSource(source, attacker) {
    try {
      var d = source.getDirectEntity()
      if (d) {
        // Rhino 래퍼는 같은 엔티티라도 객체 동일성(===)이 보장되지 않아 UUID 로 비교한다
        var du = uuidStr(d)
        var au = uuidStr(attacker)
        if (du && au) return du === au
        if (d !== attacker) return false
      }
    } catch (e0) {}
    return true
  }
  // 2026-12-25 형락님 — 모험 차원에서는 점프 공격 크리티컬 1.5배 없음.
  //   치명타는 각자 확률(직업 기본+장신구+스탯+뒤치기)로만 뜬다. 생활 월드는 이 파일이 RRPG 전용이라 바닐라 그대로.
  //   2026-12-26 수정: 전투 모드 점프 공격은 바닐라 낙하 크리가 아니라 Epic Fight 공중 베기
  //   (AirSlashAnimation)가 자체적으로 피해 ×1.5 를 붙인다. 게다가 Epic 은 공격 처리 중
  //   fallDistance 를 0 으로 바꿔 놔서(바닐라 크리 방지) 낙하 조건 검사로는 절대 안 잡혔다.
  //   → 피해 소스의 애니메이션이 공중 베기인지 직접 확인해 1.5 로 나눠 상쇄한다.
  //     Epic 의 배율 적용은 LivingDamageEvent$Pre NORMAL, 여기는 LOW 라 순서상 뒤에서 되돌린다.
  var AirSlashCls = loadClass('yesman.epicfight.api.animation.types.AirSlashAnimation')
  function isEpicAirSlash(source) {
    try {
      if (!source || typeof source.getAnimation !== 'function') return false
      var acc = source.getAnimation()
      if (!acc) return false
      // 1) 애니메이션 클래스 확인 (Epic 본체 + 상속 애드온)
      try {
        var anim = (typeof acc.get === 'function') ? acc.get() : null
        if (anim && AirSlashCls && AirSlashCls.isInstance(anim)) return true
      } catch (e1) {}
      // 2) 등록 이름 확인 (invincible MultiPhaseAirSlash 등 상속이 아닌 애드온 공중 베기)
      try {
        var rn = ''
        if (typeof acc.registryName === 'function') rn = String(acc.registryName())
        if (!rn && acc.registryName) rn = String(acc.registryName)
        rn = rn.toLowerCase()
        if (rn.indexOf('airslash') >= 0 || rn.indexOf('air_slash') >= 0) return true
      } catch (e2) {}
    } catch (e0) {}
    return false
  }
  function isVanillaJumpCrit(p) {
    try {
      var fall = NaN
      try { fall = Number(p.fallDistance) } catch (eF) { fall = NaN }
      if (!isFinite(fall)) {
        try { if (typeof p.getFallDistance === 'function') fall = Number(p.getFallDistance()) } catch (eF2) {}
      }
      if (!(fall > 0)) return false
      if (typeof p.onGround === 'function' && p.onGround()) return false
      if (typeof p.isInWater === 'function' && p.isInWater()) return false
      if (typeof p.isSprinting === 'function' && p.isSprinting()) return false
      if (typeof p.isPassenger === 'function' && p.isPassenger()) return false
      if (typeof p.onClimbable === 'function' && p.onClimbable()) return false
      var scale = NaN
      if (typeof p.getAttackStrengthScale === 'function') scale = Number(p.getAttackStrengthScale(0.5))
      if (isFinite(scale) && scale <= 0.9) return false
      return true
    } catch (e) { return false }
  }
  function onDamagePre(event) {
    var target = null
    try { target = event.getEntity() } catch (e0) {}
    if (!target) return
    if (entityDimId(target) !== DIM) return
    var dmg = damageOfPre(event)
    if (!(dmg > 0)) return
    var source = null
    try { source = event.getSource() } catch (e1) {}
    var attacker = sourceAttacker(source)
    if (!attacker || attacker === target) return
    if (entityDimId(attacker) !== DIM) return
    var uid = uuidStr(attacker)
    // 점프 크리(1.5배) 제거 — Epic 공중 베기 자체 배율 + 바닐라 낙하 크리 둘 다.
    // 확률 치명타 굴림 전에 되돌려 중복 적용 방지 (확률 크리는 아래에서 그대로 굴린다)
    if (isMeleeSource(source, attacker) && (isEpicAirSlash(source) || isVanillaJumpCrit(attacker))) {
      dmg = dmg / 1.5
      setDamagePre(event, dmg)
    }
    var st = uid ? STATE[uid] : null
    if (!st || !st.inRrpg) st = refresh(attacker, false)
    if (!st) return
    // 2026-12-24 2차 — 치명타 확률 = 직업 기본(도적 10% + 부적 3%) + 장신구 + 직업별 스탯 행운/민첩
    var crit = Number(st.totals.crit) || 0
    var baseCrit = 0
    try { if (J && J.srv && typeof J.srv.critBaseOf === 'function') baseCrit = Number(J.srv.critBaseOf(attacker)) || 0 } catch (eBC) {}
    var eff = statEffectsOf(attacker)
    var critChance = baseCrit + crit + (eff ? Number(eff.crit) || 0 : 0)
    // 도적이 적 등 뒤(±70°)에서 때리면 치명타 확률 +25% (데미지 배율 자체는 그대로 ×1.5+)
    //   2026-12-30: 궁수도 세트 치명타(baseCrit > 0)를 받게 돼서, 등 뒤 보너스는 직업을 직접 확인해 도적만 적용한다.
    var critJob = ''
    try { critJob = pdStr(attacker, K_JOB) } catch (eCJ) { critJob = '' }
    if (critJob === 'shaman') critJob = 'mage'
    if (critJob === 'rogue' && isBehindTarget(attacker, target)) critChance += BACK_CRIT_BONUS
    if (critChance > 0.75) critChance = 0.75
    if (!(critChance > 0)) return
    if (Math.random() < critChance) {
      // 치명타 피해 = 기본 1.5배 + 스탯 치명타 피해(예: 도적 행운 +1.2%/점) + 방어구 세트 치명타 데미지(도적·궁수 4세트)
      var setCritDmg = 0
      try {
        if (J && J.srv && typeof J.srv.setBonusOf === 'function') {
          var sbD = J.srv.setBonusOf(attacker)
          if (sbD) setCritDmg = Number(sbD.critDmg) || 0
        }
      } catch (eSCD) {}
      var mult = CRIT_MULT + (eff ? Number(eff.critDmg) || 0 : 0) + setCritDmg
      if (mult > 3.0) mult = 3.0
      setDamagePre(event, dmg * mult)
      // 문구 없음 — 치명타 표시는 RpgDamageNum(보라 픽셀 숫자) + RpgSkillFx.combat(crit) 스파크·링·사운드가 그린다
      markCrit(target, uid)
    }
  }

  // ── 스킬 쿨타임 감소 — RpgSkill_Server 가 적은 종료 시각을 줄여 다시 적는다 ──
  var CD_SEEN = {}
  function adjustCooldowns(p, st, extraCdr) {
    if (!S || !S.SKILLS || !st || !st.inRrpg) return
    var cdr = (Number(st.totals.cdr) || 0) + (Number(extraCdr) || 0)
    if (!(cdr > 0)) return
    if (cdr > 0.5) cdr = 0.5
    var uid = uuidStr(p) || 'p'
    var now = Date.now()
    var i
    var allSk = (typeof S.allSkills === 'function') ? S.allSkills() : S.SKILLS
    for (i = 0; i < allSk.length; i++) {
      var skill = allSk[i]
      var key = uid + '|' + skill.id
      var pkey = K_CD_PREFIX + skill.id
      var end = pdLong(p, pkey)
      var seen = CD_SEEN[key]
      if (end > now) {
        if (seen !== end) {
          var rem = end - now
          var newEnd = now + Math.max(1, Math.round(rem * (1 - cdr)))
          if (newEnd < end) {
            try { p.persistentData.putLong(pkey, newEnd) } catch (ePut) { warnOnce('cd_put', ePut) }
            end = pdLong(p, pkey)
          }
          CD_SEEN[key] = end
        }
      } else if (seen !== end) {
        CD_SEEN[key] = end
      }
    }
  }

  // ── 마나 재생/초 (전 직업 · RRPG) ───────────────────────────────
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
  function manaRegenTick(p, st) {
    if (!st || !st.inRrpg) return
    var eff = statEffectsOf(p)
    var gain = (Number(st.totals.manaRegen) || 0) + (eff ? Number(eff.manaRegen) || 0 : 0)
    if (!(gain > 0) || !J) return
    var jobId = pdStr(p, K_JOB)
    if (jobId === 'shaman') jobId = 'mage'
    if (!J.jobById(jobId) || !J.usesMana(jobId)) return
    var maxMana = J.manaMax(levelOf(p)) + (jobId === 'mage' && isManaWeapon(p, 'mage') ? 20 : 0) +
      (eff ? Math.round(Number(eff.manaMax) || 0) : 0)
    try {
      if (J.srv && typeof J.srv.setBonusOf === 'function') {
        var sbMm = J.srv.setBonusOf(p)
        if (sbMm) maxMana += Number(sbMm.manaMax) || 0
      }
    } catch (eSMM) {}
    var cur = pdDouble(p, K_MANA, 0)
    if (cur < maxMana) {
      var next = Math.min(maxMana, cur + gain)
      try { p.persistentData.putDouble(K_MANA, next) } catch (e0) {}
    } else if (cur > maxMana) {
      try { p.persistentData.putDouble(K_MANA, maxMana) } catch (e1) {}
    }
  }

  // ── 주기 점검 ────────────────────────────────────────────────────
  var tickCount = 0
  function refreshAll(players) {
    var i
    for (i = 0; i < players.length; i++) {
      var p = players[i]
      if (!p || !isPlayerLike(p)) continue
      refresh(p, false)
    }
  }
  function onTick(server) {
    var players = playersOf(server)
    var i
    if (tickCount % 20 === 0) {
      refreshAll(players)
      for (i = 0; i < players.length; i++) {
        var r = players[i]
        if (!r || !isPlayerLike(r)) continue
        var ru = uuidStr(r)
        var rst = ru ? STATE[ru] : null
        var rstEff = (rst && rst.inRrpg) ? statEffectsOf(r) : null
        if (rst && rst.inRrpg && (rst.totals.manaRegen > 0 || (rstEff && Number(rstEff.manaRegen) > 0))) manaRegenTick(r, rst)
      }
      return
    }
    if (tickCount % 10 === 0) {
      refreshAll(players)
      return
    }
    if (tickCount % 2 === 0) {
      for (i = 0; i < players.length; i++) {
        var q = players[i]
        if (!q || !isPlayerLike(q)) continue
        var uid = uuidStr(q)
        var st = uid ? STATE[uid] : null
        if (st && st.inRrpg) {
          var effQ = statEffectsOf(q)
          var setQ = null
          try {
            if (J && J.srv && typeof J.srv.setBonusOf === 'function') setQ = J.srv.setBonusOf(q)
          } catch (eSQ) {}
          var setCdrQ = setQ ? Number(setQ.cdr) || 0 : 0
          var cdrQ = (Number(st.totals.cdr) || 0) + (effQ ? Number(effQ.cdr) || 0 : 0) + setCdrQ
          if (cdrQ > 0) adjustCooldowns(q, st, (effQ ? Number(effQ.cdr) || 0 : 0) + setCdrQ)
        }
      }
    }
  }

  // ── 명령어 /장신구 ───────────────────────────────────────────────
  function sendSummary(p) {
    var ids = equippedIdsOf(p)
    var totals = A.totalsFrom(ids)
    var inRrpg = entityDimId(p) === DIM
    tell(p, '§6§l[장신구] §r§f장착 ' + totals.count + '개' + (inRrpg ? ' §a(RRPG 적용 중)' : ' §8(RRPG 차원에서만 적용)'))
    var i
    if (!ids.length) {
      tell(p, '§7장착한 장신구가 없어요. 인벤토리 오른쪽 장신구 패널에서 반지·목걸이·휘장을 끼워 보세요.')
      return
    }
    for (i = 0; i < totals.items.length; i++) {
      var it = totals.items[i]
      tell(p, '§7- ' + A.tierColor(it.tier) + it.name + ' §8[' + A.slotLabel(it.slot) + ' · ' + A.tierLabel(it.tier) + '] §f' + A.statsLine(it))
    }
    var lines = A.totalsLines(totals)
    if (lines.length) tell(p, '§e합계: §f' + lines.join(' §8· §f'))
  }
  function sendList(p) {
    tell(p, '§6§l[장신구 목록] §r§7총 ' + A.ITEMS.length + '종 · 인벤토리 오른쪽 장신구 패널에서 장착')
    var i
    for (i = 0; i < A.ITEMS.length; i++) {
      var it = A.ITEMS[i]
      tell(p, A.tierColor(it.tier) + it.name + ' §8[' + A.slotLabel(it.slot) + ' · ' + A.tierLabel(it.tier) + '] §f' + A.statsLine(it))
    }
  }

  // ── 이벤트 등록 ──────────────────────────────────────────────────
  try {
    if (typeof NativeEvents !== 'undefined' && NativeEvents && typeof NativeEvents.onEvent === 'function') {
      NativeEvents.onEvent('LOW', 'net.neoforged.neoforge.event.entity.living.LivingDamageEvent$Pre', function (event) {
        safe('crit', function () { onDamagePre(event) })
      })
    }
  } catch (eReg1) { console.error(TAG + ' LivingDamageEvent$Pre 등록 실패: ' + eReg1) }

  try {
    PlayerEvents.loggedIn(function (event) {
      safe('login', function () { if (event && event.player) refresh(event.player, true) })
    })
  } catch (eReg2) { console.error(TAG + ' PlayerEvents.loggedIn 등록 실패: ' + eReg2) }

  try {
    PlayerEvents.respawned(function (event) {
      safe('respawn', function () { if (event && event.player) refresh(event.player, true) })
    })
  } catch (eReg3) { console.error(TAG + ' PlayerEvents.respawned 등록 실패: ' + eReg3) }

  try {
    ServerEvents.tick(function (event) {
      tickCount++
      if (tickCount % 2 !== 0) return
      safe('tick', function () {
        var server = null
        try { server = event.server } catch (e0) {}
        if (server) onTick(server)
      })
    })
  } catch (eReg4) { console.error(TAG + ' ServerEvents.tick 등록 실패: ' + eReg4) }

  try {
    ServerEvents.commandRegistry(function (event) {
      var C = event.commands
      if (!C) return
      var root = C.literal('장신구')
      root.executes(function (ctx) {
        try {
          var p = ctx.source.player
          if (p) sendSummary(p)
        } catch (e0) {}
        return 1
      })
      root.then(C.literal('목록').executes(function (ctx) {
        try {
          var p = ctx.source.player
          if (p) sendList(p)
        } catch (e0) {}
        return 1
      }))
      event.register(root)
    })
  } catch (eReg5) { console.error(TAG + ' 명령어 등록 실패: ' + eReg5) }

  // 다른 서버 스크립트(향후 HUD 등)가 읽을 다리 — startup 객체의 속성만 채운다(새 global 키 아님)
  try {
    A.srv = {
      equippedIdsOf: equippedIdsOf,
      totalsOf: totalsOf,
      refresh: refresh
    }
  } catch (eSrv) {}

  console.info(TAG + ' 로드 완료 — 장신구 ' + A.ITEMS.length + '종 · Curios 장착 스탯(RRPG 전용) · 치명타 · 마나 재생 · 쿨타임 감소 · /장신구')
})()
