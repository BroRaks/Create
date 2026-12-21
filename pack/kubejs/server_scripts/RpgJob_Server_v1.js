// kubejs/server_scripts/RpgJob_Server_v1.js
// ⚔️ RRPG 직업 5종 — 서버 (1단계 · 2026-12-21)
//   필요: kubejs/startup_scripts/RpgJob_Shared_v1.js (직업·장비 정의 + 아이템 등록)
//         kubejs/startup_scripts/RpgLevel_Shared_v1.js (채널 rpg:request 공유)
//         kubejs/startup_scripts/RRPG_World_Shared_v1.js (안전지대 판정 inSafeZone)
//         kubejs/client_scripts/Menu_Client_v1.js (능력치 탭 직업 선택 UI)
//
// ── 1단계 범위 ───────────────────────────────────────────────────
//   · 전사·도적·궁수·법사·도사 선택/변경, 패시브 5종, Lv.1 전용 장비 세트
//     (무기·투구·갑옷·바지·신발·장신구) 지급과 착용 제한.
//   · 액티브 스킬은 2단계. 법사·도사 마나는 풀·회복·표시까지만 준비한다.
//   · 직업 효과·패시브·장비 보정은 RRPG 차원에서만 적용된다. 생활 월드에서는
//     모디파이어를 전부 떼고, 장비는 일반 장비 수준(가죽 방어구·낮은 무기 피해)으로만 쓴다.
//   · 전직은 RRPG 안전지대에서만, Lv.1부터 가능. 변경 시 스탯 무료 초기화,
//     재변경 쿨타임 1시간. Lv.1 세트는 직업마다 처음 전직할 때 한 번만 지급한다.
//   · 다른 직업 장비를 착용하면 RRPG 안에서 보정이 없고, 방어구는 기본 방어력까지
//     상쇄해 외형만 남는다. 궁수 활은 바닐라 활에 custom_data 표식을 붙여 구분한다.
//
// ── 패시브 (RRPG에서만) ──────────────────────────────────────────
//   전사: 최대 체력 +4 · 방패(메인/오프핸드) 착용 시 받는 피해 -15%
//   도적: 치명타 10% 피해 +50% (부적 착용 시 +3%p) · 구르기 재충전 +20%
//   궁수: 투사체 피해 거리 비례 +1%/블록 (최대 +30%) · 궁수 활 보너스 +2
//   법사: 마나 100+레벨×2 (+지팡이 20 · 부적 회복 +50%) · 초당 2 회복
//   도사: 회복 오라 — 12블록 안 파티원(본인 포함) 2초마다 1 회복 (부적 시 1.5)
//
// ── 저장 (플레이어 persistentData) ───────────────────────────────
//   raks_job / raks_job_change_at(ms, long) / raks_job_mana / raks_job_gear_<직업>
//   레벨·스탯은 RpgLevel_Server_v1.js 가 관리하는 키를 읽고, 직업 변경 때만
//   스탯 키(raks_rpg_str/vit/agi/luk)를 0으로 되돌린다.
//
// ── 명령어 (OP) ──────────────────────────────────────────────────
//   /RPG직업 <플레이어> <warrior|rogue|archer|mage|shaman|none>
//     — 직업 강제 설정 (안전지대·쿨타임 무시, 장비 세트는 지급하지 않음)
(() => {
  var J = (typeof global !== 'undefined' && global) ? global.RpgJob : null
  var R = (typeof global !== 'undefined' && global) ? global.RpgLevel : null
  if (!J || !R) {
    console.error('[RPG직업] RpgJob_Shared_v1.js / RpgLevel_Shared_v1.js 가 없습니다. 게임을 "재시작"하세요.')
    return
  }
  var TAG = '[RPG직업]'
  var DIM = J.DIM
  var K_JOB = 'raks_job'
  var K_CHANGE_AT = 'raks_job_change_at'
  var K_MANA = 'raks_job_mana'
  var K_LEVEL = 'raks_rpg_level'
  var STAT_KEYS = ['raks_rpg_str', 'raks_rpg_vit', 'raks_rpg_agi', 'raks_rpg_luk']
  // 가죽 방어구 기본 방어력 (투구·갑옷·바지·신발) — RRPG 안에서 목표값으로 보정한다
  var LEATHER_BASE = [1, 3, 2, 1]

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
  var DataComponentsCls = loadClass('net.minecraft.core.component.DataComponents')
  var CuriosApiCls = loadClass('top.theillusivec4.curios.api.CuriosApi')
  var FTBTeamsAPI = loadClass('dev.ftb.mods.ftbteams.api.FTBTeamsAPI')
  var McTeamRank = loadClass('dev.ftb.mods.ftbteams.api.TeamRank')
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
  function world() {
    try {
      if (typeof global !== 'undefined' && global && global.RRPGWorld) return global.RRPGWorld
    } catch (e) {}
    return null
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
  function collectInto(src, out) {
    if (!src) return
    try {
      if (typeof src.size === 'function' && typeof src.get === 'function') {
        var n = Number(src.size())
        for (var i = 0; i < n; i++) out.push(src.get(i))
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
        for (var j = 0; j < src.length; j++) out.push(src[j])
      }
    } catch (e3) {}
  }
  function playersOf(server) {
    var out = []
    if (!server) return out
    try { collectInto(server.players, out) } catch (e1) {}
    if (out.length === 0) {
      try { collectInto(server.getPlayers(), out) } catch (e2) {}
    }
    if (out.length === 0) {
      try { collectInto(server.getPlayerList().getPlayers(), out) } catch (e3) {}
    }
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
  function tell(p, text) {
    try { p.tell(String(text)) } catch (e) {}
  }
  function nbtStr(data, key) {
    if (!data) return ''
    try {
      if (typeof data.getString === 'function') return String(data.getString(key) || '')
    } catch (e) {}
    var s = ''
    try { var v = data[key]; if (v !== undefined && v !== null) s = String(v) } catch (e2) { s = '' }
    if (s.length >= 2 && s.charAt(0) === '"' && s.charAt(s.length - 1) === '"') s = s.substring(1, s.length - 1)
    return s
  }
  function inSafeZone(p) {
    if (entityDimId(p) !== DIM) return false
    var W = world()
    try { return !!(W && typeof W.inSafeZone === 'function' && W.inSafeZone(Number(p.x), Number(p.z))) } catch (e) {}
    return false
  }

  // ── 속성 모디파이어 (RpgLevel_Server 와 같은 경로) ────────────────
  function attrHolder(attrName) {
    // 'combat_roll:recharge' 같은 모드 속성은 레지스트리에서 찾는다
    if (attrName.indexOf(':') >= 0) {
      if (!BuiltInRegistriesCls) return null
      try {
        var reg = BuiltInRegistriesCls.ATTRIBUTE
        var id = rl(attrName)
        if (!reg || !id) return null
        try { return reg.getHolder(id).orElse(null) } catch (e1) {}
        try { return reg.get(id) } catch (e2) {}
      } catch (e3) { warnOnce('attr_' + attrName, e3) }
      return null
    }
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

  // ── 플레이어 직업 상태 ───────────────────────────────────────────
  function jobIdOf(p) {
    var s = ''
    try { s = String(p.persistentData.getString(K_JOB) || '') } catch (e) {}
    return J.jobById(s) ? s : ''
  }
  function levelOf(p) {
    var lv = 1
    try { lv = Math.floor(Number(p.persistentData.getInt(K_LEVEL))) } catch (e) {}
    if (!(lv >= 1)) lv = 1
    if (lv > R.MAX_LEVEL) lv = R.MAX_LEVEL
    return lv
  }
  function changeAtOf(p) {
    var v = 0
    try { v = Number(p.persistentData.getLong(K_CHANGE_AT)) } catch (e1) {
      try { v = Number(p.persistentData.getDouble(K_CHANGE_AT)) } catch (e2) {}
    }
    return isFinite(v) ? v : 0
  }
  function manaOf(p) {
    var v = 0
    try { v = Number(p.persistentData.getDouble(K_MANA)) } catch (e) {}
    return isFinite(v) && v > 0 ? v : 0
  }
  function setMana(p, v) {
    try { p.persistentData.putDouble(K_MANA, Math.max(0, Number(v) || 0)) } catch (e) {}
  }

  // ── 장비 판정 ────────────────────────────────────────────────────
  function stackId(st) {
    if (!st) return ''
    try { if (typeof st.isEmpty === 'function' && st.isEmpty()) return '' } catch (e0) {}
    try { return String(st.id) } catch (e1) {}
    try { return String(st.getId()) } catch (e2) {}
    return ''
  }
  function customTagOf(st) {
    if (!st || !DataComponentsCls) return null
    try {
      var cd = st.get(DataComponentsCls.CUSTOM_DATA)
      if (!cd) return null
      if (typeof cd.copyTag === 'function') return cd.copyTag()
      if (cd.tag) return cd.tag
    } catch (e) {}
    return null
  }
  // 궁수 활 표식 (바닐라 활 + custom_data raks_job=archer)
  function isArcherBow(st) {
    if (stackId(st) !== 'minecraft:bow') return false
    var tag = customTagOf(st)
    if (!tag) return false
    try { return String(tag.getString('raks_job') || '') === 'archer' } catch (e) {}
    return false
  }
  // 스택 → { job, slot } 또는 null. 궁수 활 포함.
  function gearInfoOf(st) {
    if (isArcherBow(st)) return { job: J.jobById('archer'), slot: 0 }
    return J.gearOf(stackId(st))
  }
  function equippedStacks(p) {
    var out = { weapon: null, armor: [null, null, null, null], charm: null, offhand: null }
    try { out.weapon = p.mainHandItem } catch (e0) {}
    try { out.offhand = p.offHandItem } catch (e1) {}
    try { out.armor[0] = p.headArmorItem } catch (e2) {}
    try { out.armor[1] = p.chestArmorItem } catch (e3) {}
    try { out.armor[2] = p.legsArmorItem } catch (e4) {}
    try { out.armor[3] = p.feetArmorItem } catch (e5) {}
    // 장신구 — Curios charm 칸에서 직업 부적을 찾는다
    try {
      if (CuriosApiCls) {
        var opt = CuriosApiCls.getCuriosInventory(p)
        var handler = null
        if (opt && typeof opt.isPresent === 'function' && opt.isPresent()) handler = opt.get()
        if (handler && typeof handler.getEquippedCurios === 'function') {
          var equipped = handler.getEquippedCurios()
          var slots = Math.floor(Number(equipped.getSlots()))
          for (var i = 0; i < slots; i++) {
            var st = equipped.getStackInSlot(i)
            var info = gearInfoOf(st)
            if (info && info.slot === 5) { out.charm = st; break }
          }
        }
      }
    } catch (e6) { warnOnce('curios', e6) }
    return out
  }
  function hasShield(p) {
    var eq = equippedStacks(p)
    return stackId(eq.weapon) === 'minecraft:shield' || stackId(eq.offhand) === 'minecraft:shield' ||
      stackId(eq.offhand).indexOf('shield') >= 0
  }

  // ── 직업 보정 적용 (1초 점검 + 전직/접속/리스폰 때) ──────────────
  var APPLIED = {}
  function applyJob(p, force) {
    if (!p || !isPlayerLike(p)) return
    var jobId = jobIdOf(p)
    var job = J.jobById(jobId)
    var inRrpg = entityDimId(p) === DIM
    var eq = equippedStacks(p)

    // 장비 조건 판정 — RRPG + 해당 직업일 때만 보정 (Lv.1 장비라 레벨 조건은 항상 충족)
    var weaponOk = false
    var armorBonus = 0
    var charmOk = false
    if (inRrpg && job) {
      var wInfo = gearInfoOf(eq.weapon)
      weaponOk = !!(wInfo && wInfo.slot === 0 && wInfo.job.id === jobId)
      for (var i = 0; i < 4; i++) {
        var aInfo = gearInfoOf(eq.armor[i])
        if (aInfo && aInfo.slot === i + 1) {
          // 직업이 맞으면 목표 방어력, 다르면 기본 방어력까지 상쇄 (외형만)
          armorBonus += (aInfo.job.id === jobId ? aInfo.job.armor[i] : 0) - LEATHER_BASE[i]
        }
      }
      var cInfo = gearInfoOf(eq.charm)
      charmOk = !!(cInfo && cInfo.slot === 5 && cInfo.job.id === jobId)
    } else if (inRrpg && !job) {
      // 직업이 없는데 직업 방어구를 입은 경우도 RRPG 안에서는 외형만
      for (var j = 0; j < 4; j++) {
        var nInfo = gearInfoOf(eq.armor[j])
        if (nInfo && nInfo.slot === j + 1) armorBonus += 0 - LEATHER_BASE[j]
      }
    }

    var hpBonus = 0
    var atkBonus = 0
    var rollBonus = 0
    if (inRrpg && job) {
      if (jobId === 'warrior') hpBonus += 4 + (charmOk ? 2 : 0)
      if (jobId === 'rogue') rollBonus = 0.2
      // 무기 레벨 보정 — KubejsRPG gear_curve weapon(40+6L)을 정규화해 직업 무기 보너스에 더한다
      if (weaponOk && jobId !== 'archer') atkBonus = job.weaponBonus + R.weaponCurveBonus(levelOf(p), job.weaponBonus)
    }

    var sig = (inRrpg ? 'rrpg' : 'life') + '|' + jobId + '|' + hpBonus + '|' + atkBonus +
      '|' + armorBonus + '|' + rollBonus + '|' + (charmOk ? 1 : 0)
    var key = uuidStr(p)
    if (!force && key && APPLIED[key] === sig) return

    var hpRatio = -1
    try {
      var maxHp = Number(p.getMaxHealth())
      var hp = Number(p.getHealth())
      if (maxHp > 0 && hp > 0) hpRatio = hp / maxHp
    } catch (e0) {}

    setModifier(p, 'MAX_HEALTH', 'raks:job_hp', hpBonus, OP_ADD)
    setModifier(p, 'ATTACK_DAMAGE', 'raks:job_weapon', atkBonus, OP_ADD)
    setModifier(p, 'ARMOR', 'raks:job_armor', armorBonus, OP_ADD)
    setModifier(p, 'combat_roll:recharge', 'raks:job_roll', rollBonus, OP_MULT_BASE)

    if (hpRatio > 0) {
      try {
        var newMax = Number(p.getMaxHealth())
        if (newMax > 0) {
          var target = Math.max(1, Math.min(newMax, newMax * hpRatio))
          if (Math.abs(Number(p.getHealth()) - target) > 0.01) p.setHealth(target)
        }
      } catch (e1) {}
    }
    if (key) APPLIED[key] = sig
  }
  function clearJobModifiers(p) {
    removeModifier(p, 'MAX_HEALTH', 'raks:job_hp')
    removeModifier(p, 'ATTACK_DAMAGE', 'raks:job_weapon')
    removeModifier(p, 'ARMOR', 'raks:job_armor')
    removeModifier(p, 'combat_roll:recharge', 'raks:job_roll')
  }

  // ── 장비 세트 지급 ───────────────────────────────────────────────
  function makeGearStack(job, slot) {
    var id = job.gear[slot]
    if (id === 'minecraft:bow') {
      // 궁수 활 — 바닐라 활 + 이름/표식. 서버에서만 만드는 스택이라 컴포넌트 문자열을 쓴다.
      var bow = null
      try {
        bow = Item.of('minecraft:bow[minecraft:custom_name=\'"궁수 활"\',' +
          'minecraft:custom_data={raks_job:"archer",raks_job_gear:1},' +
          'minecraft:lore=[\'"궁수 전용 · Lv.1 · 보정은 RRPG 차원에서만"\']]')
      } catch (e1) { bow = null }
      if (bow) return bow
      try { return Item.of('minecraft:bow') } catch (e2) { return null }
    }
    try { return Item.of(id) } catch (e3) { return null }
  }
  function countInInv(p, itemId) {
    var n = 0
    try {
      for (var i = 0; i < 36; i++) {
        var st = p.inventory.getItem(i)
        if (stackId(st) === itemId) n += Math.max(1, Math.floor(Number(st.count) || 1))
      }
    } catch (e) {}
    return n
  }
  function grantGearSet(p, job) {
    var given = 0
    for (var slot = 0; slot < job.gear.length; slot++) {
      var st = makeGearStack(job, slot)
      if (!st) continue
      var before = countInInv(p, job.gear[slot])
      try { p.inventory.add(st) } catch (e1) {}
      var added = countInInv(p, job.gear[slot]) > before
      if (!added) {
        // 가방이 가득 차면 발밑에 떨어뜨린다 (안전지대에서 전직하므로 분실 위험이 낮다)
        var dropStack = makeGearStack(job, slot)
        try { p.drop(dropStack, false); added = true } catch (e2) {}
      }
      if (added) given++
    }
    return given
  }

  // ── 전직 ─────────────────────────────────────────────────────────
  function setJob(p, jobId, opts) {
    var job = J.jobById(jobId)
    var force = !!(opts && opts.force)
    var grant = !(opts && opts.noGrant)
    if (!job && jobId !== '') return false
    var cur = jobIdOf(p)
    if (cur === jobId) {
      tell(p, '§e[RPG직업] 이미 ' + (job ? job.label : '무직') + '이에요.')
      return false
    }
    if (!force) {
      if (!inSafeZone(p)) {
        tell(p, '§c[RPG직업] 전직은 RRPG 안전지대(모험가 광장)에서만 할 수 있어요.')
        return false
      }
      if (cur) {
        var left = changeAtOf(p) + J.CHANGE_COOLDOWN_MS - Date.now()
        if (left > 0) {
          tell(p, '§c[RPG직업] 직업 변경 쿨타임이 ' + Math.ceil(left / 60000) + '분 남았어요.')
          return false
        }
      }
    }
    try {
      p.persistentData.putString(K_JOB, jobId)
      p.persistentData.putLong(K_CHANGE_AT, Date.now())
    } catch (e1) { warnOnce('save_job', e1) }
    // 직업 변경 시 스탯 무료 초기화 (RpgLevel 이 다음 점검에서 다시 동기화한다)
    if (cur && jobId) {
      for (var i = 0; i < STAT_KEYS.length; i++) {
        try { p.persistentData.putInt(STAT_KEYS[i], 0) } catch (e2) {}
      }
    }
    if (job && J.usesMana(jobId)) setMana(p, J.manaMax(levelOf(p)))
    applyJob(p, true)
    if (job) {
      tell(p, '§6[RPG직업] ' + job.label + '(으)로 전직했어요! §7' + job.passive)
      if (grant) {
        var flagKey = 'raks_job_gear_' + jobId
        var already = 0
        try { already = Number(p.persistentData.getInt(flagKey)) } catch (e3) {}
        if (!(already > 0)) {
          var given = grantGearSet(p, job)
          try { p.persistentData.putInt(flagKey, 1) } catch (e4) {}
          tell(p, '§a[RPG직업] Lv.1 ' + job.label + ' 장비 세트 ' + given + '개를 지급했어요. (직업마다 처음 한 번만)')
        }
      }
    } else {
      clearJobModifiers(p)
      tell(p, '§e[RPG직업] 직업을 해제했어요.')
    }
    return true
  }

  // ── 파티원 목록 (도사 오라용 — RpgLevel_Server 와 같은 방식) ──────
  function partyMemberUuids(p) {
    var out = []
    if (!FTBTeamsAPI) return out
    try {
      var api = FTBTeamsAPI.api()
      if (!api || !api.isManagerLoaded()) return out
      var mgr = api.getManager()
      if (!mgr) return out
      var opt = mgr.getTeamForPlayer(p)
      if (!opt || !opt.isPresent()) return out
      var team = opt.get()
      if (!team || !team.isPartyTeam()) return out
      if (McTeamRank) {
        var ranks = [McTeamRank.OWNER, McTeamRank.OFFICER, McTeamRank.MEMBER]
        for (var i = 0; i < ranks.length; i++) {
          var map = team.getPlayersByRank(ranks[i])
          if (!map) continue
          var it = map.keySet().iterator()
          while (it.hasNext()) {
            var u = String(it.next())
            if (out.indexOf(u) < 0) out.push(u)
          }
        }
      }
      if (out.length === 0) {
        var set = team.getMembers()
        var it2 = set.iterator()
        while (it2.hasNext()) out.push(String(it2.next()))
      }
    } catch (e) { warnOnce('party', e) }
    return out
  }

  // ── 1초 점검: 보정 재적용 · 마나 회복 · 도사 오라 ─────────────────
  var tickCount = 0
  function onTick(server) {
    var players = playersOf(server)
    for (var i = 0; i < players.length; i++) {
      var p = players[i]
      if (!p || !isPlayerLike(p)) continue
      applyJob(p, false)
      if (entityDimId(p) !== DIM) continue
      var jobId = jobIdOf(p)
      if (!jobId) continue
      var eq = equippedStacks(p)
      var cInfo = gearInfoOf(eq.charm)
      var charmOk = !!(cInfo && cInfo.slot === 5 && cInfo.job.id === jobId)
      // 마나 회복 (법사·도사) — 지팡이 +20 최대치, 부적 회복 +50%
      if (J.usesMana(jobId)) {
        var wInfo = gearInfoOf(eq.weapon)
        var weaponOk = !!(wInfo && wInfo.slot === 0 && wInfo.job.id === jobId)
        var maxMana = J.manaMax(levelOf(p)) + (jobId === 'mage' && weaponOk ? 20 : 0)
        var regen = 2 * (charmOk ? 1.5 : 1)
        var cur = manaOf(p)
        if (cur < maxMana) setMana(p, Math.min(maxMana, cur + regen))
        else if (cur > maxMana) setMana(p, maxMana)
      }
      // 도사 회복 오라 — 2초마다, 12블록 안 파티원(본인 포함)
      if (jobId === 'shaman' && tickCount % 40 === 0) {
        var heal = charmOk ? 1.5 : 1.0
        var members = partyMemberUuids(p)
        var myUuid = uuidStr(p)
        for (var j = 0; j < players.length; j++) {
          var q = players[j]
          if (!q || !isPlayerLike(q)) continue
          if (entityDimId(q) !== DIM) continue
          var qu = uuidStr(q)
          if (qu !== myUuid && members.indexOf(qu) < 0) continue
          var dx = Number(q.x) - Number(p.x)
          var dy = Number(q.y) - Number(p.y)
          var dz = Number(q.z) - Number(p.z)
          if (dx * dx + dy * dy + dz * dz > 12 * 12) continue
          try {
            var hp = Number(q.getHealth())
            var maxHp = Number(q.getMaxHealth())
            if (hp > 0 && hp < maxHp) q.setHealth(Math.min(maxHp, hp + heal))
          } catch (eHeal) {}
        }
      }
    }
  }

  // ── 피해 보정 (패시브 · 궁수 활 제한) ────────────────────────────
  function damageOf(event) {
    var v = NaN
    try { v = Number(event.getDamage()) } catch (e) { v = NaN }
    if (isNaN(v)) { try { v = Number(event.damage) } catch (e2) { v = NaN } }
    return isNaN(v) ? 0 : v
  }
  function setDamage(event, value) {
    try { if (typeof event.setDamage === 'function') { event.setDamage(Number(value)); return true } } catch (e) {}
    try { event.damage = Number(value); return true } catch (e2) {}
    return false
  }
  function onBeforeHurt(event) {
    var target = null
    try { target = event.entity } catch (e0) {}
    if (!target) { try { target = event.getEntity() } catch (e1) {} }
    if (!target) return
    if (entityDimId(target) !== DIM) return
    var dmg = damageOf(event)
    if (!(dmg > 0)) return
    var source = null
    try { source = event.source } catch (e2) {}
    if (!source) { try { source = event.getSource() } catch (e3) {} }
    var attacker = null
    var direct = null
    if (source) {
      try { attacker = source.getEntity() } catch (e4) {}
      try { direct = source.getDirectEntity() } catch (e5) {}
    }

    // 맞는 쪽: 전사 + 방패 착용 시 -15%
    if (isPlayerLike(target) && jobIdOf(target) === 'warrior' && hasShield(target)) {
      dmg = dmg * 0.85
      setDamage(event, dmg)
    }
    if (!attacker || !isPlayerLike(attacker) || attacker === target) return
    if (entityDimId(attacker) !== DIM) return
    var jobId = jobIdOf(attacker)
    var eq = equippedStacks(attacker)
    var isProjectile = !!direct && direct !== attacker

    // 궁수 활 제한 — 궁수가 아닌 사람이 쓰면 투사체 피해를 1로 제한
    if (isProjectile && isArcherBow(eq.weapon) && jobId !== 'archer') {
      setDamage(event, Math.min(dmg, 1))
      return
    }
    if (!jobId) return
    var cInfo = gearInfoOf(eq.charm)
    var charmOk = !!(cInfo && cInfo.slot === 5 && cInfo.job.id === jobId)

    if (jobId === 'rogue' && !isProjectile) {
      var critChance = 0.10 + (charmOk ? 0.03 : 0)
      if (Math.random() < critChance) {
        setDamage(event, dmg * 1.5)
        try { attacker.displayClientMessage(Text.of('§e[RPG직업] 치명타!'), true) } catch (eCrit) {}
      }
    } else if (jobId === 'archer' && isProjectile) {
      var dx = Number(target.x) - Number(attacker.x)
      var dy = Number(target.y) - Number(attacker.y)
      var dz = Number(target.z) - Number(attacker.z)
      var dist = Math.sqrt(dx * dx + dy * dy + dz * dz)
      var mult = 1 + Math.min(0.30, dist * 0.01) + (charmOk ? 0.05 : 0)
      var bonus = isArcherBow(eq.weapon) ? (J.jobById('archer').weaponBonus + R.weaponCurveBonus(levelOf(attacker), J.jobById('archer').weaponBonus)) : 0
      setDamage(event, dmg * mult + bonus)
    }
  }

  // ── 이벤트 등록 ──────────────────────────────────────────────────
  try {
    NetworkEvents.dataReceived(R.CH.REQUEST, function (event) {
      safe('request', function () {
        var p = null
        try { p = event.player } catch (e0) {}
        if (!p || !isPlayerLike(p)) return
        var data = null
        try { data = event.data } catch (e1) { return }
        if (nbtStr(data, 'act') !== 'job') return
        setJob(p, nbtStr(data, 'stat'), null)
      })
    })
  } catch (eReg1) { console.error(TAG + ' NetworkEvents.dataReceived 등록 실패: ' + eReg1) }

  try {
    EntityEvents.beforeHurt(function (event) {
      safe('hurt', function () { onBeforeHurt(event) })
    })
  } catch (eReg2) { console.error(TAG + ' EntityEvents.beforeHurt 등록 실패: ' + eReg2) }

  try {
    PlayerEvents.loggedIn(function (event) {
      safe('login', function () { if (event.player) applyJob(event.player, true) })
    })
  } catch (eReg3) { console.error(TAG + ' PlayerEvents.loggedIn 등록 실패: ' + eReg3) }

  try {
    PlayerEvents.respawned(function (event) {
      safe('respawn', function () { if (event.player) applyJob(event.player, true) })
    })
  } catch (eReg4) { console.error(TAG + ' PlayerEvents.respawned 등록 실패: ' + eReg4) }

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
  } catch (eReg5) { console.error(TAG + ' ServerEvents.tick 등록 실패: ' + eReg5) }

  // OP 명령어 — 테스트/운영용
  try {
    ServerEvents.commandRegistry(function (event) {
      var C = event.commands
      var EA = loadClass('net.minecraft.commands.arguments.EntityArgument')
      var SArg = loadClass('com.mojang.brigadier.arguments.StringArgumentType')
      if (!EA || !SArg) return
      var root = C.literal('RPG직업')
      root.requires(function (source) { return source.hasPermission(2) })
      root.then(C.argument('target', EA.player())
        .then(C.argument('job', SArg.word())
          .executes(function (ctx) {
            var p = null
            try { p = EA.getPlayer(ctx, 'target') } catch (e0) {}
            if (!p) { try { p = ctx.source.player } catch (e1) {} }
            if (!p) return 0
            var jobId = ''
            try { jobId = String(SArg.getString(ctx, 'job') || '') } catch (e2) {}
            if (jobId === 'none') jobId = ''
            if (jobId && !J.jobById(jobId)) {
              tell(p, '§c[RPG직업] warrior · rogue · archer · mage · shaman · none 중 하나예요.')
              return 0
            }
            return setJob(p, jobId, { force: true, noGrant: true }) ? 1 : 0
          })))
      event.register(root)
    })
  } catch (eReg6) { console.error(TAG + ' 명령어 등록 실패: ' + eReg6) }

  console.info(TAG + ' 로드 완료 — 직업 5종(전사·도적·궁수·법사·도사) 1단계 · 패시브 · Lv.1 장비 · RRPG에서만 적용')
})()
