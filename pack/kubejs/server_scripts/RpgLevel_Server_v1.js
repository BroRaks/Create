// kubejs/server_scripts/RpgLevel_Server_v1.js
// ⚔️ RRPG RPG 레벨 시스템 — 서버 (v1 · 2026-12-21)
//   필요: kubejs/startup_scripts/RpgLevel_Shared_v1.js (수치·곡선·채널)
//         kubejs/startup_scripts/RRPG_World_Shared_v1.js (구역 판정 starterZoneOf)
//         kubejs/client_scripts/RpgLevel_Client_v1.js (이름표·체력바 · 상태 수신)
//         kubejs/client_scripts/Menu_Client_v1.js (능력치 탭 스탯 분배 UI)
//
// ── 몬스터 레벨 ─────────────────────────────────────────────────
//   · RRPG 차원(kubejs:rrpg) 시작 섬 안에서 젠/로드된 몬스터에게 스폰 구역 기준
//     레벨을 붙인다: 초원 Lv.1~4 · 숲 Lv.5~9 · 어두운 숲 Lv.10~14 · 늪지 Lv.15~20.
//     안전지대(구역 0)·섬 밖·생활 월드 몹에게는 붙이지 않는다.
//   · 붉은 포자쟁이(선공)는 초원에서도 Lv.2~4 만 나온다.
//   · 2026-12-23: 2구역 숲 곰·멧돼지(naturalist:bear·boar)처럼 Animal 계열(Enemy/Monster 아님)이라도
//     RRPG_MobSpawner_Server_v1.js 가 띄우는 몹은 rrpg_zone_spawn 태그로 레벨 대상에 포함한다
//     (중립 몹 — 종류는 hostile 로 두어 경험치 배율 1.0, 이름표·체력·공격 스케일·경험치 동일 적용).
//   · 레벨은 엔티티 persistentData(raks_rpg_mob_level)에 저장되고, 근처 플레이어에게
//     rpg:mobs 패킷(엔티티ID:레벨)으로 보내 클라가 "Lv.1 갈색 포자쟁이" 이름표+체력바를 그린다.
//     커스텀 이름 자체는 건드리지 않는다 (바닐라 이름표와 중복 표시 방지).
//   · 능력치는 절대 목표(체력·공격) + RRPG 방어력 (L−1)×0.25 (2027-01-01 def/(def+50) 개편)
//     (transient 모디파이어 — 청크 재로드 때 spawned 에서 다시 붙인다).
//   · RRPG 몹 방어력은 ARMOR_TOUGHNESS 속성(raks:rpg_mob_def)에 넣고, 바닐라 ARMOR 는 모디파이어로 0으로 막는다
//     (raks:rpg_mob_armor = −기본 ARMOR). 실제 경감은 RpgGearStats_Server 의 LivingDamageEvent$Pre LOWEST 훅이
//     def/(def+50) 곡선으로 적용한다 — 바닐라 ARMOR 공식은 큰 타격에서 거의 0%라 쓰지 않는다.
//   · Remnants: RPG Mobs 의 RRPG 밴드는 0/0 으로 꺼져 있고(config/remnant_mobs/levels.json),
//     RemnantMobs_DefaultWorldCleanup_Server_v1.js 가 RRPG 몹의 잔여 Remnants 데이터까지
//     지우므로 이름표·스탯이 이중으로 붙지 않는다. (예전 Lv.21·체력 55 의 원인 제거)
//   · 길들인 개체·주인 있는 소환수는 레벨을 떼고 이름표도 지운다 (펫 보호).
//
// ── 플레이어 레벨 · 별도 경험치 ─────────────────────────────────
//   · 마인크래프트 경험치와 분리된 RPG 경험치. RRPG 차원에서 레벨 붙은 몬스터를
//     잡을 때만 쌓인다 — 생활 월드 사냥은 경험치 0 (사용자 지시 2026-12-21).
//   · 경험치 = (12 + 몹레벨×6) × 종류 배율(우호 0.6 · 선공 1 · 보스 20) × 레벨차 보정.
//     파티원(48블록 안 · RRPG 차원)은 50% 공유. 죽어도 레벨·경험치 손실 없음. 상한 Lv.100.
//   · 2026-12-25 Lv.0 시작 — 레벨업마다 스탯 포인트 2점 · 스킬 포인트(SP) 2개. 능력치 탭에서
//     힘·체력·민첩·행운에 분배하고, 효과는 RRPG 차원에서만 적용된다 (생활 월드로 나가면 모디파이어 제거).
//   · 저장은 플레이어 persistentData (raks_rpg_level/exp/str/vit/agi/luk).
//     남은 포인트는 (레벨 × 2) - 쓴 포인트 로 계산한다 (따로 저장하지 않음 — 기존 플레이어도 자동 보정).
//   · 스탯 초기화는 능력치 창의 [스탯 초기화] 버튼(act:'stat_reset')으로만 — 스탯 초기화권
//     (kubejs:stat_reset_ticket)이 있고 투자한 스탯이 있으면 1개를 소모하고 4종을 0으로 되돌려
//     포인트를 돌려준다. 투자한 스탯이 없거나 초기화권이 없으면 소모하지 않는다. 우클릭 사용 없음.
//     무료 초기화(act:'reset') 요청은 거부한다.
//   · 스탯당 상한은 없다 — 남은 포인트가 있으면 한 스탯에 전부 투자할 수 있다.
//
// ── 명령어 (OP) ─────────────────────────────────────────────────
//   /RPG레벨 <플레이어> <레벨>  — 레벨 강제 설정 (경험치 0 으로, 포인트는 레벨 기준 재계산)
//   /RPG경험치 <플레이어> <양>  — RPG 경험치 지급
//
// ── 로그 ────────────────────────────────────────────────────────
//   logs/kubejs/server.log → [RPG레벨] 로 시작하는 줄
(() => {
  var R = (typeof global !== 'undefined' && global) ? global.RpgLevel : null
  if (!R) {
    console.error('[RPG레벨] kubejs/startup_scripts/RpgLevel_Shared_v1.js 가 없습니다. 파일을 넣고 게임을 "재시작"하세요.')
    return
  }
  var TAG = '[RPG레벨]'
  var DIM = R.DIM

  // 플레이어 persistentData 키
  var K_LEVEL = 'raks_rpg_level'
  var K_EXP = 'raks_rpg_exp'
  var K_STAT = { str: 'raks_rpg_str', vit: 'raks_rpg_vit', agi: 'raks_rpg_agi', luk: 'raks_rpg_luk' }
  // 초기화권 4종 — 능력치 창 / 스킬 탭의 버튼으로만 소모된다(우클릭 사용 없음)
  var STAT_RESET_ITEM = String(R.STAT_RESET_ITEM || 'kubejs:stat_reset_ticket')
  var JOB_TICKET_ID = 'kubejs:job_reset_ticket'
  var ADV_TICKET_ID = 'kubejs:adv_change_ticket'
  var SKILL_TICKET_ID = 'kubejs:skill_reset_ticket'
  try {
    if (typeof global !== 'undefined' && global && global.RpgJob) {
      if (global.RpgJob.RESET_ITEM) JOB_TICKET_ID = String(global.RpgJob.RESET_ITEM)
      if (global.RpgJob.ADV_CHANGE_ITEM) ADV_TICKET_ID = String(global.RpgJob.ADV_CHANGE_ITEM)
    }
  } catch (eAdvId0) {}
  try { if (typeof global !== 'undefined' && global && global.SkillTabCore && global.SkillTabCore.SKILL_RESET_ITEM) SKILL_TICKET_ID = String(global.SkillTabCore.SKILL_RESET_ITEM) } catch (eSkillId0) {}
  // 몹 persistentData 키
  var MK_LEVEL = 'raks_rpg_mob_level'
  var MK_ZONE = 'raks_rpg_mob_zone'
  var MK_BASEATK = 'raks_rpg_mob_baseatk'
  var MK_SCALE_VER = 'raks_rpg_scale_ver'
  var SCALE_VER = 3   // 2026-12-24 절대 목표 스탯 스케일 · 2027-01-01 RRPG 몹 방어(ARMOR_TOUGHNESS) 개편 (기존 몹도 sweepMobs 가 한 번 다시 맞춘다)
  var MK_KIND = 'raks_rpg_mob_kind'
  var MK_NAME = 'raks_rpg_mob_name'
  var MK_BASEHP = 'raks_rpg_mob_basehp'
  var MK_FLOOR = 'raks_rpg_mob_floor'

  var WARNED = {}
  function warnOnce(key, err) {
    if (WARNED[key]) return
    WARNED[key] = true
    try { console.error(TAG + ' ' + key + ' 오류: ' + err) } catch (e) {}
  }
  function safe(label, fn) {
    try { return fn() } catch (e) { warnOnce(label, e); return null }
  }

  // ── 자바 클래스 ────────────────────────────────────────────────
  function loadClass(name) {
    try { return Java.loadClass(name) } catch (e) { return null }
  }
  var MobCls = loadClass('net.minecraft.world.entity.Mob')
  var EnemyCls = loadClass('net.minecraft.world.entity.monster.Enemy')
  var MonsterCls = loadClass('net.minecraft.world.entity.monster.Monster')
  var AttributesCls = loadClass('net.minecraft.world.entity.ai.attributes.Attributes')
  var OperationCls = loadClass('net.minecraft.world.entity.ai.attributes.AttributeModifier$Operation')
  var ResourceLocationCls = loadClass('net.minecraft.resources.ResourceLocation')
  var FTBTeamsAPI = loadClass('dev.ftb.mods.ftbteams.api.FTBTeamsAPI')
  var McTeamRank = loadClass('dev.ftb.mods.ftbteams.api.TeamRank')
  var McUUID = loadClass('java.util.UUID')

  function rl(path) {
    if (!ResourceLocationCls) return null
    try { return ResourceLocationCls.parse(path) } catch (e) {}
    try {
      var cut = path.indexOf(':')
      return ResourceLocationCls.fromNamespaceAndPath(path.substring(0, cut), path.substring(cut + 1))
    } catch (e2) {}
    return null
  }
  var OP_ADD = OperationCls ? OperationCls.ADD_VALUE : null
  var OP_MULT_BASE = OperationCls ? OperationCls.ADD_MULTIPLIED_BASE : null

  // ── 공통 도우미 (기존 스크립트들과 같은 방식) ───────────────────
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
  function entityIdOf(ent) {
    try { return String(ent.type) } catch (e) {}
    return ''
  }
  function hasTag(ent, tag) {
    try {
      var tags = ent.getTags()
      if (!tags) return false
      var it = tags.iterator()
      var n = 0
      while (it.hasNext() && n < 64) {
        n++
        if (String(it.next()) === tag) return true
      }
    } catch (e) {}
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
  function actionBar(p, text) {
    try { p.displayClientMessage(Text.of(String(text)), true) } catch (e) {}
  }
  function tell(p, text) {
    try { p.tell(String(text)) } catch (e) {}
  }
  function playerName(p) {
    try { if (p && typeof p.getName === 'function') return String(p.getName().getString()) } catch (e0) {}
    try { if (p && p.name) return String(p.name) } catch (e1) {}
    try { if (p && p.scoreboardName) return String(p.scoreboardName) } catch (e2) {}
    return '플레이어'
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

  // 좌표 → 구역 번호 (1~12 · 시작의 섬 1~4 · 잿빛 왕관 5~8 · 침몰한 산호 도시 9~12). 안전지대·섬 밖·판정 불가는 0.
  function zoneAt(x, z) {
    var W = world()
    if (!W || typeof W.starterZoneOf !== 'function') return 0
    try {
      var inStarter = (typeof W.insideStarter === 'function') ? !!W.insideStarter(x, z, 8) : true
      var inIsland2 = (typeof W.insideIsland2 === 'function') ? !!W.insideIsland2(x, z, 8) : false
      var inIsland3 = (typeof W.insideIsland3 === 'function') ? !!W.insideIsland3(x, z, 8) : false
      if (!inStarter && !inIsland2 && !inIsland3) return 0
      var zid = Number(W.starterZoneOf(x, z))
      if (zid >= 1 && zid <= 12) return zid
    } catch (e) { warnOnce('zone', e) }
    return 0
  }

  // ── 속성 모디파이어 ────────────────────────────────────────────
  // Life_Server_v6 attrAddModifier 와 같은 경로. 같은 ID 는 지우고 다시 붙인다.
  function attrHolder(name) {
    if (!AttributesCls) return null
    try { return AttributesCls[name] || null } catch (e) { return null }
  }
  // 속성 기본값(base) 읽기 — 모디파이어와 별개인 엔티티 자체 값(예: 바닐라 좀비 ARMOR 2)
  function attrBaseOf(ent, attrName) {
    var holder = attrHolder(attrName)
    if (!holder || !ent) return 0
    try {
      var inst = ent.getAttribute(holder)
      if (inst && typeof inst.getBaseValue === 'function') {
        var v = Number(inst.getBaseValue())
        if (isFinite(v)) return v
      }
    } catch (e0) {}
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

  // ══════════════════════════════════════════════════════════════
  // 1) 플레이어 상태 — 읽기/쓰기/동기화
  // ══════════════════════════════════════════════════════════════
  function pdInt(p, key, defVal) {
    try {
      var v = Number(p.persistentData.getInt(key))
      if (isFinite(v)) return Math.floor(v)
    } catch (e) {}
    return defVal
  }
  function stateOf(p) {
    // 2026-12-25 Lv.0 시작 — 저장값이 없는 새 플레이어는 Lv.0 (기본값 0 · 하한 0)
    var level = pdInt(p, K_LEVEL, 0)
    if (level < 0) level = 0
    if (level > R.MAX_LEVEL) level = R.MAX_LEVEL
    var st = {
      level: level,
      exp: Math.max(0, pdInt(p, K_EXP, 0)),
      str: Math.max(0, pdInt(p, K_STAT.str, 0)),
      vit: Math.max(0, pdInt(p, K_STAT.vit, 0)),
      agi: Math.max(0, pdInt(p, K_STAT.agi, 0)),
      luk: Math.max(0, pdInt(p, K_STAT.luk, 0))
    }
    st.need = R.expNeed(level)
    if (level >= R.MAX_LEVEL) st.exp = 0   // Lv.100 만렙 — 남은 경험치 없음
    st.spent = st.str + st.vit + st.agi + st.luk
    st.points = Math.max(0, R.totalPoints(level) - st.spent)
    st.inRrpg = entityDimId(p) === DIM
    // 직업 상태 (RpgJob_Server_v1.js 가 관리하는 키를 읽어 함께 동기화한다)
    st.job = ''
    st.mana = 0
    st.manaMax = 0
    st.jobCooldownMin = 0
    st.adv = ''
    st.advUnlocked = false
    st.bossCleared = false
    st.advTickets = 0
    st.statTickets = 0
    st.jobTickets = 0
    st.skillTickets = 0
    st.spInvested = 0
    st.critChance = 0
    st.critDmg = 1.5
    st.cdr = 0
    st.manaRegen = 0
    try { st.advTickets = countItemIn(p, ADV_TICKET_ID) } catch (eAdvTk) {}
    try { st.statTickets = countItemIn(p, STAT_RESET_ITEM) } catch (eStatTk) {}
    try { st.jobTickets = countItemIn(p, JOB_TICKET_ID) } catch (eJobTk) {}
    try { st.skillTickets = countItemIn(p, SKILL_TICKET_ID) } catch (eSkillTk) {}
    // 스킬 투자(SP) 합계 — 곧 이어질 SP 기반 12트리 스킬 개편의 저장 키를 RpgSkill 이 읽어 준다
    try {
      var SKs = (typeof global !== 'undefined' && global) ? global.RpgSkill : null
      if (SKs && SKs.srv && typeof SKs.srv.investedSpOf === 'function') st.spInvested = Math.max(0, Math.floor(Number(SKs.srv.investedSpOf(p)) || 0))
    } catch (eSpInv) {}
    try {
      var JJ = (typeof global !== 'undefined' && global) ? global.RpgJob : null
      var jobId = String(p.persistentData.getString('raks_job') || '')
      if (jobId === 'shaman') jobId = 'mage'   // 옛 도사 저장값 → 법사 (전직 8종 개편)
      if (JJ && JJ.jobById(jobId)) {
        st.job = jobId
        if (JJ.usesMana(jobId) && st.inRrpg) {
          // 마나는 RRPG 차원 안에서만 표시·회복된다 (생활 월드에서는 0/0 으로 동기화)
          // 2026-12-24 2차: 법사 지능의 최대 마나 보너스(실효 지능 × 3.5)를 더한다
          var effMana = 0
          try { if (typeof R.statEffects === 'function') effMana = Math.round(Number(R.statEffects(jobId, st, level).manaMax) || 0) } catch (eEffMana) {}
          var setManaMax = 0
          try { if (JJ.srv && typeof JJ.srv.setBonusOf === 'function') setManaMax = Number(JJ.srv.setBonusOf(p).manaMax) || 0 } catch (eSetMana) {}
          st.manaMax = JJ.manaMax(level) + effMana + setManaMax
          st.mana = Math.max(0, Math.floor(Number(p.persistentData.getDouble('raks_job_mana')) || 0))
          if (st.mana > st.manaMax + 20) st.mana = st.manaMax + 20
        }
        var changeAt = 0
        try { changeAt = Number(p.persistentData.getLong('raks_job_change_at')) } catch (eCA) {}
        var leftMs = changeAt + JJ.CHANGE_COOLDOWN_MS - Date.now()
        if (leftMs > 0) st.jobCooldownMin = Math.ceil(leftMs / 60000)
        // 전직(advancement) 상태 — 클라 능력치 탭 · 스킬 탭 · HUD 가 같이 읽는다
        try {
          st.bossCleared = (typeof JJ.hasBossCleared === 'function') ? !!JJ.hasBossCleared(p, 'spore_lord') : false
          st.advUnlocked = (typeof JJ.isAdvUnlocked === 'function') ? !!JJ.isAdvUnlocked(p, level) : false
          var advId = String(p.persistentData.getString(JJ.K_ADV || 'raks_advancement') || '')
          var advDef = (typeof JJ.advById === 'function') ? JJ.advById(advId) : null
          if (advDef && advDef.job === jobId) st.adv = advDef.id
        } catch (eAdv) {}
      }
    } catch (eJob) {}
    // 2026-12-24 2차: 치명타 확률·치명타 피해·쿨타임 감소 — 스탯 + 장신구 + 직업 기본을 한 식으로 합산해 동기화
    //   (실제 전투 판정 RpgAccessory_Server 와 같은 R.combatStats / 직업 기본 critBaseOf 를 쓴다)
    try {
      if (st.inRrpg) {
        var accCrit = 0, accCdr = 0, accMr = 0
        var AA = (typeof global !== 'undefined' && global) ? global.RpgAccessory : null
        if (AA && AA.srv && typeof AA.srv.totalsOf === 'function') {
          var tt = AA.srv.totalsOf(p)
          if (tt) {
            accCrit = Number(tt.crit) || 0
            accCdr = Number(tt.cdr) || 0
            accMr = Number(tt.manaRegen) || 0
          }
        }
        var baseC = 0
        var JJc = (typeof global !== 'undefined' && global) ? global.RpgJob : null
        if (st.job && JJc && JJc.srv && typeof JJc.srv.critBaseOf === 'function') {
          try { baseC = Number(JJc.srv.critBaseOf(p)) || 0 } catch (eBC0) {}
        }
        // 방어구 세트 효과(2세트/4세트) — 마나 회복 · 쿨타임 감소 · 치명타 데미지(치명타 확률은 critBaseOf 에 포함).
        var setB = null
        if (st.job && JJc && JJc.srv && typeof JJc.srv.setBonusOf === 'function') {
          try { setB = JJc.srv.setBonusOf(p) } catch (eSB0) {}
        }
        if (setB) {
          accMr += Number(setB.manaRegen) || 0
          accCdr += Number(setB.cdr) || 0
        }
        var cs = R.combatStats(st.job, st, level, { crit: accCrit, cdr: accCdr, manaRegen: accMr, baseCrit: baseC, critDmgBonus: setB ? (Number(setB.critDmg) || 0) : 0 })
        st.critChance = cs.critChance
        st.critDmg = cs.critDmg
        st.cdr = cs.cdr
        st.manaRegen = cs.manaRegen
      }
    } catch (eCs0) {}
    return st
  }
  // ── 스탯 초기화권(kubejs:stat_reset_ticket) — 능력치 창 버튼으로만 소모 (우클릭 사용 없음) ──
  function stackIdOf(st) {
    if (!st) return ''
    try { if (typeof st.isEmpty === 'function' && st.isEmpty()) return '' } catch (e0) {}
    var id = ''
    try { id = String(st.id) } catch (e1) {}
    if (!id || id === 'air' || id === 'minecraft:air' || id === '[object Object]') return ''
    return id
  }
  function invOfPlayer(p) {
    if (!p) return null
    try { var inv = p.inventory; if (inv) return inv } catch (e0) {}
    try { var inv2 = p.getInventory(); if (inv2) return inv2 } catch (e1) {}
    return null
  }
  function stackCountOf(st) {
    if (!st) return 0
    var n = NaN
    try { n = Number(st.count) } catch (e0) {}
    if (!isFinite(n)) { try { n = Number(st.getCount()) } catch (e1) { n = NaN } }
    if (!isFinite(n)) return 0
    return Math.max(0, Math.floor(n))
  }
  function countItemIn(p, itemId) {
    var inv = invOfPlayer(p)
    if (!inv) return 0
    var n = 0
    for (var i = 0; i <= 40; i++) {
      var st = null
      try { st = inv.getItem(i) } catch (e0) { break }
      if (!st) continue
      if (stackIdOf(st) !== itemId) continue
      n += stackCountOf(st)
    }
    return n
  }
  function syncInv(p) {
    if (!p) return
    try { if (p.inventory && typeof p.inventory.setChanged === 'function') p.inventory.setChanged() } catch (e0) {}
    try { if (p.containerMenu && typeof p.containerMenu.broadcastChanges === 'function') p.containerMenu.broadcastChanges() } catch (e1) {}
    try { if (p.inventoryMenu && typeof p.inventoryMenu.broadcastChanges === 'function') p.inventoryMenu.broadcastChanges() } catch (e2) {}
  }
  // 초기화권 1개 차감 — 차감 전후 개수를 다시 세어 확인한다 (RpgJob_Server 초기화권과 같은 방식)
  function takeOneTicket(p, itemId) {
    var inv = invOfPlayer(p)
    if (!inv) return false
    var before = countItemIn(p, itemId)
    if (before < 1) return false
    var order = []
    var sel = -1
    try { sel = Math.floor(Number(p.inventory.selected)) } catch (eSel) { sel = -1 }
    if (sel >= 0 && sel <= 35) order.push(sel)
    for (var i = 0; i <= 40; i++) {
      if (i !== sel) order.push(i)
    }
    for (var k = 0; k < order.length; k++) {
      var idx = order[k]
      var st = null
      try { st = inv.getItem(idx) } catch (e0) { continue }
      if (!st) continue
      if (stackIdOf(st) !== itemId) continue
      var have = stackCountOf(st)
      if (have <= 0) continue
      try {
        if (have <= 1) {
          try { st.setCount(0) } catch (eC0) {}
          var air = null
          try { air = Item.of('minecraft:air') } catch (eC1) { air = null }
          if (air) { try { inv.setItem(idx, air) } catch (eC2) {} }
        } else {
          try { st.setCount(have - 1) } catch (eC3) {}
          try { inv.setItem(idx, st) } catch (eC4) {}
        }
      } catch (eTake) { continue }
      syncInv(p)
      if (countItemIn(p, itemId) === before - 1) return true
      // 차감 검증 실패 — 조심스럽게 되돌린다
      try {
        if (have <= 1) { st.setCount(1); inv.setItem(idx, st) }
        else { st.setCount(have); inv.setItem(idx, st) }
      } catch (eBack) {}
      syncInv(p)
      return false
    }
    return false
  }
  // ── 초기화 결과 패킷 — 능력치 창(클라)에 성공·실패와 단축키 비우기 여부를 알린다 ──
  function sendResetResult(p, kind, ok, msg, clearBindings) {
    if (!p) return
    try {
      p.sendData(R.CH.RESET_RESULT, {
        kind: String(kind || ''), ok: ok ? 1 : 0, msg: String(msg || ''),
        clearBindings: clearBindings ? 1 : 0
      })
    } catch (eRR) { warnOnce('reset_result', eRR) }
  }
  // ── 스탯 초기화 (능력치 창 [스탯 초기화] 버튼 · act:'stat_reset') ──
  //   스탯 초기화권이 있고 투자한 스탯이 있으면 1장을 소모하고 4종을 0으로 되돌려 포인트를 전액 환급한다.
  //   초기화권이 없거나 투자한 스탯이 없으면 소모하지 않는다.
  function performStatReset(p) {
    var cur = stateOf(p)
    if (cur.spent < 1) {
      tell(p, '§e[RPG] 초기화할 스탯이 없어요. (스탯 초기화권은 소모되지 않았어요)')
      sendResetResult(p, 'stat', false, '초기화할 스탯이 없어요. (스탯 초기화권은 소모되지 않았어요)', false)
      return false
    }
    if (countItemIn(p, STAT_RESET_ITEM) < 1) {
      tell(p, '§c[RPG] 스탯 초기화권이 없어요.')
      sendResetResult(p, 'stat', false, '스탯 초기화권이 없어요.', false)
      return false
    }
    if (!takeOneTicket(p, STAT_RESET_ITEM)) {
      tell(p, '§c[RPG] 스탯 초기화권을 소모하지 못했어요. 인벤토리를 확인하세요.')
      sendResetResult(p, 'stat', false, '스탯 초기화권을 소모하지 못했어요. 인벤토리를 확인하세요.', false)
      return false
    }
    cur.str = 0; cur.vit = 0; cur.agi = 0; cur.luk = 0
    saveState(p, cur)
    applyStats(p, true)
    syncState(p)
    try {
      var SE = loadClass('net.minecraft.sounds.SoundEvents')
      if (SE && SE.ENCHANTMENT_TABLE_USE) p.playNotifySound(SE.ENCHANTMENT_TABLE_USE, 1.0, 1.1)
    } catch (eSnd) {}
    tell(p, '§a[RPG] 스탯 초기화권을 사용해 투자한 스탯을 모두 초기화했어요. 포인트 ' + stateOf(p).points + '점을 다시 분배할 수 있어요. (남은 스탯 초기화권 ' + countItemIn(p, STAT_RESET_ITEM) + '개)')
    sendResetResult(p, 'stat', true, '스탯을 초기화했어요.', false)
    return true
  }
  function saveState(p, st) {
    try {
      p.persistentData.putInt(K_LEVEL, st.level)
      p.persistentData.putInt(K_EXP, st.exp)
      p.persistentData.putInt(K_STAT.str, st.str)
      p.persistentData.putInt(K_STAT.vit, st.vit)
      p.persistentData.putInt(K_STAT.agi, st.agi)
      p.persistentData.putInt(K_STAT.luk, st.luk)
    } catch (e) { warnOnce('save', e) }
  }
  function syncState(p) {
    if (!p) return null
    var st = stateOf(p)
    try {
      p.sendData(R.CH.STATE, {
        level: st.level, exp: st.exp, need: st.need, points: st.points,
        str: st.str, vit: st.vit, agi: st.agi, luk: st.luk,
        inRrpg: st.inRrpg ? 1 : 0,
        job: st.job || '', mana: st.mana || 0, manaMax: st.manaMax || 0,
        jobCooldownMin: st.jobCooldownMin || 0,
        adv: st.adv || '', advUnlocked: st.advUnlocked ? 1 : 0, bossCleared: st.bossCleared ? 1 : 0,
        advTickets: st.advTickets || 0, statTickets: st.statTickets || 0, jobTickets: st.jobTickets || 0,
        skillTickets: st.skillTickets || 0, spInvested: st.spInvested || 0,
        critChance: st.critChance || 0, critDmg: st.critDmg || 1.5,
        cdr: st.cdr || 0, manaRegen: st.manaRegen || 0
      })
    } catch (e) { warnOnce('sync', e) }
    return st
  }

  // 스탯 효과를 차원에 맞게 붙이거나 뗀다. 체력은 비율을 유지한다 (풀피 악용 방지).
  function applyStats(p, force) {
    if (!p || !isPlayerLike(p)) return
    var st = stateOf(p)
    var inRrpg = st.inRrpg
    var sig = (inRrpg ? 'rrpg' : 'life') + '|' + (st.job || '') + '|' + st.level + '|' + st.str + '|' + st.vit + '|' + st.agi + '|' + st.luk
    var key = uuidStr(p)
    if (!force && key && APPLIED[key] === sig) return

    var hpRatio = -1
    try {
      var maxHp = Number(p.getMaxHealth())
      var hp = Number(p.getHealth())
      if (maxHp > 0 && hp > 0) hpRatio = hp / maxHp
    } catch (e0) {}

    if (inRrpg) {
      // 소프트캡 실효값으로 직업별 공식 적용 — 저장된 원본 포인트는 그대로 둔다 (2026-12-24 2차)
      //   공격력·최대 체력·공격 속도 모디파이어. 방어력(전사 체력 등)은 RpgGearStats_Server 가 방어 경감에 합산하고,
      //   치명·쿨감·마나 회복·최대 마나는 RpgAccessory_Server / RpgJob_Server 가 같은 R.statEffects 로 읽는다.
      var ef = R.statEffects(st.job || '', st, st.level)
      setModifier(p, 'ATTACK_DAMAGE', 'raks:rpg_str', ef.atk, OP_ADD)
      setModifier(p, 'MAX_HEALTH', 'raks:rpg_vit', ef.hp, OP_ADD)
      // 민첩은 공격 속도(비율) — 옛 이동 속도·행운 모디파이어가 남아 있으면 떼어낸다
      removeModifier(p, 'MOVEMENT_SPEED', 'raks:rpg_agi_move')
      setModifier(p, 'ATTACK_SPEED', 'raks:rpg_agi_atk', ef.aspd, OP_MULT_BASE)
      removeModifier(p, 'LUCK', 'raks:rpg_luk')
    } else {
      removeModifier(p, 'ATTACK_DAMAGE', 'raks:rpg_str')
      removeModifier(p, 'MAX_HEALTH', 'raks:rpg_vit')
      removeModifier(p, 'MOVEMENT_SPEED', 'raks:rpg_agi_move')
      removeModifier(p, 'ATTACK_SPEED', 'raks:rpg_agi_atk')
      removeModifier(p, 'LUCK', 'raks:rpg_luk')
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
    if (key) APPLIED[key] = sig
  }
  var APPLIED = {}   // uuid -> 마지막으로 붙인 스탯 서명

  // 다른 서버 스크립트(RpgJob_Server)가 직업 변경 뒤 스탯·상태를 즉시 다시 맞출 때 쓰는 다리.
  //   R.srv.state(p) · R.srv.sync(p) · R.srv.reapply(p) · R.srv.grantExp(p, amount)
  var SRV_BRIDGE = {
    state: stateOf,
    sync: syncState,
    reapply: function (p) { applyStats(p, true); syncState(p) },
    grantExp: grantExp,
    sendResetResult: sendResetResult
  }
  try { R.srv = SRV_BRIDGE } catch (eSrv) {}

  // RPG 경험치 지급 (레벨업 처리 포함). 반환: { level, gained, leveled }
  function grantExp(p, amount) {
    var gain = Math.max(0, Math.floor(Number(amount) || 0))
    var st = stateOf(p)
    if (gain <= 0) return { level: st.level, gained: 0, leveled: 0 }
    if (st.level >= R.MAX_LEVEL) {
      st.exp = 0
      saveState(p, st)
      syncState(p)
      return { level: st.level, gained: 0, leveled: 0 }
    }
    st.exp += gain
    var prevLevel = st.level
    var leveled = 0
    while (st.level < R.MAX_LEVEL) {
      var need = R.expNeed(st.level)
      if (need <= 0 || st.exp < need) break
      st.exp -= need
      st.level++
      leveled++
    }
    if (st.level >= R.MAX_LEVEL) st.exp = 0
    saveState(p, st)
    if (leveled > 0) {
      var spPerLv = 2
      try { var SKp = (typeof global !== 'undefined' && global) ? global.RpgSkill : null; if (SKp && SKp.SP_PER_LEVEL) spPerLv = Number(SKp.SP_PER_LEVEL) || 2 } catch (eSpPer) {}
      actionBar(p, '§6[RPG] 레벨 업! Lv.' + st.level + ' §7(스탯 포인트 +' + (leveled * R.POINTS_PER_LEVEL) + ' · 스킬 포인트 SP +' + (leveled * spPerLv) + ')')
      // Lv.5 직업 선택 해금 안내 (2026-12-24) — RpgJob_Server 의 다리 (신규/미선택 유저 · 1회)
      try {
        var JN = (typeof global !== 'undefined' && global) ? global.RpgJob : null
        if (JN && JN.srv && typeof JN.srv.onLevelUp === 'function') JN.srv.onLevelUp(p, prevLevel, st.level)
      } catch (eJobLv) {}
      try {
        var SE = loadClass('net.minecraft.sounds.SoundEvents')
        if (SE && SE.PLAYER_LEVELUP) p.playNotifySound(SE.PLAYER_LEVELUP, 1.0, 1.0)
      } catch (eS) {}
      try {
        p.server.runCommandSilent('execute in ' + DIM + ' positioned ' + p.x + ' ' + (Number(p.y) + 1) + ' ' + p.z +
          ' run particle minecraft:totem_of_undying ~ ~ ~ 0.5 0.8 0.5 0.1 40')
      } catch (eP) {}
    }
    syncState(p)
    return { level: st.level, gained: gain, leveled: leveled }
  }

  // ══════════════════════════════════════════════════════════════
  // 2) 몬스터 레벨 부여
  // ══════════════════════════════════════════════════════════════
  function isMob(ent) {
    if (!ent || !MobCls) return false
    try { return ent instanceof MobCls } catch (e) { return false }
  }
  function isEnemy(ent) {
    if (EnemyCls) {
      try { if (ent instanceof EnemyCls) return true } catch (e1) {}
    }
    if (MonsterCls) {
      try { if (ent instanceof MonsterCls) return true } catch (e2) {}
    }
    return false
  }
  function isOwned(ent) {
    try { if (typeof ent.isTame === 'function' && ent.isTame()) return true } catch (e1) {}
    try {
      if (typeof ent.getOwnerUUID === 'function' && ent.getOwnerUUID()) return true
    } catch (e2) {}
    try {
      if (typeof ent.getOwner === 'function' && ent.getOwner()) return true
    } catch (e3) {}
    return false
  }
  // raks_mobs 5종(전용 모드 몹 · GeckoLib) + 바닐라 베이스 몹 구분
  //   갈색 포자쟁이 = raks_mobs:brown_sporeling (우호 · 경험치 ×0.6)
  //   붉은 포자쟁이 = raks_mobs:red_sporeling (rrpg_meadow_red_sporeling 태그 · hostile)
  //   숲 곰 = naturalist:bear · 숲 멧돼지 = naturalist:boar (rrpg_zone_spawn)
  //   균사체 포자 군주 = raks_mobs:spore_lord (rrpg_boss · 스크립트 보스)
  function customNameOf(ent) {
    try {
      var cn = ent.getCustomName()
      if (cn) return String(cn.getString())
    } catch (e0) {}
    return ''
  }
  function isBrownSporeling(ent) {
    var id = entityIdOf(ent)
    if (id === 'raks_mobs:brown_sporeling') return true
    return customNameOf(ent).indexOf('갈색 포자쟁이') >= 0
  }
  // 레벨 대상인가 — 적대 몹 전부 + 갈색 포자쟁이(우호적이지만 사냥 대상)
  //   + 우리 구역 스포너가 띄운 몹(rrpg_zone_spawn) — 숲 곰(naturalist:bear)·숲 멧돼지(naturalist:boar)
  //     같은 중립 몹이어도 포함한다 (길들인 개체는 위 isOwned 에서 먼저 제외).
  function isLevelTarget(ent) {
    if (!isMob(ent)) return false
    if (isPlayerLike(ent)) return false
    if (isOwned(ent)) return false
    // 삼두 흑요석 드래곤 — OP 테스트 보스(자체 MAX_HEALTH 30,000 · 보스방 포탈 없음).
    //   레벨 스케일·이름표·처치 경험치를 적용하지 않는다(적용하면 30,000 HP 가 구역 레벨 체력으로 덮어쓰인다).
    if (hasTag(ent, 'rrpg_dragon_boss')) return false
    if (entityIdOf(ent) === 'raks_mobs:tri_obsidian_dragon') return false
    if (isBrownSporeling(ent)) return true
    if (hasTag(ent, 'rrpg_zone_spawn')) return true
    // 균사체 포자 군주 같은 스크립트 보스(rrpg_boss) — raks_mobs:spore_lord · 레벨 유지
    if (hasTag(ent, 'rrpg_boss')) return true
    return isEnemy(ent)
  }
  function mobKind(ent) {
    var maxHp = 0
    try { maxHp = Number(ent.getMaxHealth()) } catch (e) {}
    if (maxHp >= 250) return 'boss'
    // 갈색 포자쟁이는 우호 몹(경험치 ×0.6). 붉은 포자쟁이는 rrpg_meadow_red_sporeling 태그로 hostile 유지
    if (isBrownSporeling(ent)) return 'friendly'
    return 'hostile'
  }
  function stripLvPrefix(name) {
    var s = String(name || '')
    var m = s.match(/^Lv\.\d+\s+/)
    if (m) return s.substring(m[0].length)
    return s
  }
  // RPG 이름표(RpgLevel_Client)가 따로 그리므로 바닐라 흰 이름표를 끈다.
  //   raks_mobs 5종은 CustomName 자체를 붙이지 않는다(언어 파일 이름 사용) — 바닐라 흰 이름표 100% 차단.
  //   바닐라 베이스 몹(숲 좀비 등)의 한글 CustomName 은 RPG HUD 이름 표시용으로만 유지한다.
  function hideVanillaName(ent) {
    if (!ent) return
    try { if (typeof ent.setCustomNameVisible === 'function') ent.setCustomNameVisible(false) } catch (e) {}
  }
  function baseNameOf(ent) {
    var saved = ''
    try { saved = String(ent.persistentData.getString(MK_NAME) || '') } catch (e0) {}
    if (saved) return saved
    var cur = ''
    try {
      var cn = ent.getCustomName()
      if (cn) cur = String(cn.getString())
    } catch (e1) {}
    cur = stripLvPrefix(cur)
    if (cur) return cur
    try { return String(ent.getName().getString()) } catch (e2) {}
    return '몬스터'
  }
  // 옛 방식(커스텀 이름 Lv. 접두사)이 남아 있으면 원래 이름으로 돌린다
  function stripLvName(ent) {
    try {
      var cn = ent.getCustomName()
      var cur = cn ? String(cn.getString()) : ''
      if (/^Lv\.\d+\s+/.test(cur)) {
        var base = ''
        try { base = String(ent.persistentData.getString(MK_NAME) || '') } catch (e1) {}
        if (!base) base = stripLvPrefix(cur)
        ent.setCustomName(base ? Text.of(base) : null)
        hideVanillaName(ent)
      }
    } catch (e2) {}
  }
  function clearMobLevel(ent) {
    try {
      ent.persistentData.putInt(MK_LEVEL, 0)
      ent.persistentData.putInt(MK_ZONE, 0)
      ent.persistentData.putString(MK_KIND, '')
    } catch (e0) {}
    removeModifier(ent, 'MAX_HEALTH', 'raks:rpg_mob_hp')
    removeModifier(ent, 'ATTACK_DAMAGE', 'raks:rpg_mob_atk')
    removeModifier(ent, 'ARMOR', 'raks:rpg_mob_armor')
    removeModifier(ent, 'ARMOR_TOUGHNESS', 'raks:rpg_mob_def')
    try {
      ent.persistentData.putDouble(MK_BASEHP, 0)
      ent.persistentData.putDouble(MK_FLOOR, 0)
    } catch (e0b) {}
    stripLvName(ent)
  }
  // 보스·보스 소환수 — 우리 레벨 스케일을 건드리지 않는다 (SporeLord 16,000 가상 HP · 소환수 NBT 수치 유지)
  function isBossScaledEntity(ent) {
    if (!ent) return false
    return hasTag(ent, 'rrpg_boss') || hasTag(ent, 'rrpg_boss_spore') ||
      hasTag(ent, 'rrpg_boss_add') || hasTag(ent, 'rrpg_boss_minion')
  }

  // 몹 레벨 보정 — 2026-12-24 절대 목표 스탯(R.mobHpTarget · R.mobAtkTarget) + 종류 역할 배율
  //   · 체력  = R.mobHpTarget(level, type)  (기준 30 + 4.4×(L−1) × 역할배율 — 2027-01-01 선형)
  //   · 공격  = R.mobAtkTarget(level, type) (기준 3.4 + 0.13×(L−1) × 역할배율 — 2027-01-01 선형)
  //   · 방어  = R.mobArmorAdd(level) = (L−1)×0.25 → ARMOR_TOUGHNESS 저장 + def/(def+50) 경감 (2027-01-01)
  //   · 저장된 원래 기본값(MK_BASEHP · MK_BASEATK)에 대해 (목표/기본 − 1) 배율 모디파이어를 붙인다.
  function applyMobScaling(ent, level, zone) {
    var typeId = entityIdOf(ent)
    if (isBossScaledEntity(ent)) {
      removeModifier(ent, 'MAX_HEALTH', 'raks:rpg_mob_hp')
      removeModifier(ent, 'ATTACK_DAMAGE', 'raks:rpg_mob_atk')
      removeModifier(ent, 'ARMOR', 'raks:rpg_mob_armor')
      removeModifier(ent, 'ARMOR_TOUGHNESS', 'raks:rpg_mob_def')
      try { ent.persistentData.putInt(MK_SCALE_VER, SCALE_VER); ent.persistentData.putDouble(MK_BASEATK, 0); ent.persistentData.putDouble(MK_BASEHP, 0) } catch (eBoss) {}
      return
    }
    var hpRatio = -1
    try {
      var maxHp = Number(ent.getMaxHealth())
      var hp = Number(ent.getHealth())
      if (maxHp > 0 && hp >= maxHp) hpRatio = 1
      else if (maxHp > 0 && hp > 0 && hp < maxHp) hpRatio = hp / maxHp
    } catch (e0) {}
    var baseHp = 0
    try { baseHp = Number(ent.persistentData.getDouble(MK_BASEHP)) } catch (eBase) { baseHp = 0 }
    if (!(baseHp > 0)) {
      removeModifier(ent, 'MAX_HEALTH', 'raks:rpg_mob_hp')
      try {
        baseHp = Number(ent.getMaxHealth())
        if (baseHp > 0) ent.persistentData.putDouble(MK_BASEHP, baseHp)
      } catch (eBase2) { baseHp = 0 }
    }
    var baseAtk = 0
    try { baseAtk = Number(ent.persistentData.getDouble(MK_BASEATK)) } catch (eA0) { baseAtk = 0 }
    if (!(baseAtk > 0)) {
      removeModifier(ent, 'ATTACK_DAMAGE', 'raks:rpg_mob_atk')
      try {
        var atkHolder = attrHolder('ATTACK_DAMAGE')
        if (atkHolder) baseAtk = Number(ent.getAttributeValue(atkHolder))
      } catch (eA1) { baseAtk = 0 }
      if (!(baseAtk > 0)) baseAtk = 4
      try { ent.persistentData.putDouble(MK_BASEATK, baseAtk) } catch (eA2) {}
    }
    var targetHp = R.mobHpTarget(level, typeId)
    var targetAtk = R.mobAtkTarget(level, typeId)
    var totalHpMul = baseHp > 0 ? (targetHp / baseHp) : 1
    var atkMul = baseAtk > 0 ? (targetAtk / baseAtk) : 1
    try { ent.persistentData.putDouble(MK_FLOOR, 1) } catch (eFl) {}
    setModifier(ent, 'MAX_HEALTH', 'raks:rpg_mob_hp', totalHpMul - 1, OP_MULT_BASE)
    setModifier(ent, 'ATTACK_DAMAGE', 'raks:rpg_mob_atk', atkMul - 1, OP_MULT_BASE)
    // RRPG 몹 방어력 (2027-01-01) — 바닐라 ARMOR 는 0으로 막고, ARMOR_TOUGHNESS 에 RRPG 방어력(def)을 넣는다.
    //   대상 값 = R.mobArmorAdd(level) = (L−1)×0.25 · 실제 경감은 RpgGearStats_Server 의 Pre(LOWEST) 훅(def/(def+50)).
    var mobBaseArmor = attrBaseOf(ent, 'ARMOR')
    if (!isFinite(mobBaseArmor) || mobBaseArmor < 0) mobBaseArmor = 0
    var mobBaseDef = attrBaseOf(ent, 'ARMOR_TOUGHNESS')
    if (!isFinite(mobBaseDef) || mobBaseDef < 0) mobBaseDef = 0
    setModifier(ent, 'ARMOR', 'raks:rpg_mob_armor', -mobBaseArmor, OP_ADD)
    setModifier(ent, 'ARMOR_TOUGHNESS', 'raks:rpg_mob_def', R.mobArmorAdd(level) - mobBaseDef, OP_ADD)
    try { ent.persistentData.putInt(MK_SCALE_VER, SCALE_VER) } catch (eVer) {}
    try {
      var newMax = Number(ent.getMaxHealth())
      if (newMax > 0) {
        if (hpRatio > 0) ent.setHealth(Math.max(1, Math.min(newMax, newMax * hpRatio)))
        else if (Number(ent.getHealth()) > newMax) ent.setHealth(newMax)
        else if (Number(ent.getHealth()) <= 0.01) ent.setHealth(newMax)
      }
    } catch (e1) {}
  }

  // 몹에게 구역 레벨을 붙인다 (이미 있으면 이름·스케일만 다시 맞춘다)
  function assignMobLevel(ent) {
    if (!ent) return 0
    // 초고속 가드: Mob 이 아니면(낙하 블록·아이템·경험치 구슬·투사체) 즉시 종료 — 차원 조회보다 먼저
    if (!isMob(ent)) return 0
    if (entityDimId(ent) !== DIM) return 0
    if (!isLevelTarget(ent)) {
      // 길들여진 포자쟁이 등 — 붙어 있던 레벨을 떼어 펫 이름표로 돌린다
      var had = 0
      try { had = Number(ent.persistentData.getInt(MK_LEVEL)) } catch (e0) {}
      if (had > 0) clearMobLevel(ent)
      return 0
    }
    var x = Number(ent.x), z = Number(ent.z)
    if (!isFinite(x) || !isFinite(z)) return 0
    var zone = zoneAt(x, z)
    var level = 0
    try { level = Number(ent.persistentData.getInt(MK_LEVEL)) } catch (e1) {}
    if (level > 0) {
      var savedZone = 0
      try { savedZone = Number(ent.persistentData.getInt(MK_ZONE)) } catch (e2) {}
      if (savedZone >= 1 && savedZone <= 12) zone = savedZone
      if (zone < 1) zone = 1
      var zr = R.zoneRange(zone)
      var loLv = zr ? zr.min + (hasTag(ent, 'rrpg_meadow_red_sporeling') ? 1 : 0) : 1
      if (zr && (level < loLv || level > zr.max)) {
        level = Math.max(loLv, Math.min(zr.max, level))
        try { ent.persistentData.putInt(MK_LEVEL, level); ent.persistentData.putInt(MK_ZONE, zone) } catch (e2b) {}
      }
      stripLvName(ent)
      hideVanillaName(ent)
      applyMobScaling(ent, level, zone)
      return level
    }
    if (zone < 1) return 0   // 안전지대·섬 밖 — 레벨 없음
    var minOffset = hasTag(ent, 'rrpg_meadow_red_sporeling') ? 1 : 0
    level = R.rollZoneLevel(zone, Math.random(), minOffset)
    if (level < 1) return 0
    try {
      ent.persistentData.putInt(MK_LEVEL, level)
      ent.persistentData.putInt(MK_ZONE, zone)
      ent.persistentData.putString(MK_KIND, mobKind(ent))
    } catch (e3) { warnOnce('mob_save', e3) }
    stripLvName(ent)
    hideVanillaName(ent)
    applyMobScaling(ent, level, zone)
    return level
  }

  // ══════════════════════════════════════════════════════════════
  // 3) 처치 경험치 (RRPG 차원만)
  // ══════════════════════════════════════════════════════════════
  function attackerOf(event) {
    var src = null
    try { src = event.source } catch (e0) {}
    if (!src) return null
    try { var w0 = src.player; if (isPlayerLike(w0)) return w0 } catch (e1) {}
    try { var w1 = src.getPlayer(); if (isPlayerLike(w1)) return w1 } catch (e2) {}
    try {
      var c = src.getEntity()
      if (c && isPlayerLike(c)) return c
      // 길들인 펫·소환수가 잡은 경우 주인에게 준다
      if (c && isMob(c)) {
        try {
          var owner = (typeof c.getOwner === 'function') ? c.getOwner() : null
          if (owner && isPlayerLike(owner)) return owner
        } catch (e2b) {}
      }
    } catch (e3) {}
    try {
      var d = src.getDirectEntity()
      if (d && isPlayerLike(d)) return d
    } catch (e4) {}
    return null
  }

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

  function onMobDeath(event) {
    var ent = null
    try { ent = event.entity } catch (e0) {}
    if (!ent) { try { ent = event.getEntity() } catch (e1) {} }
    if (!ent || isPlayerLike(ent)) return
    if (entityDimId(ent) !== DIM) return   // 생활 월드 사냥은 RPG 경험치 없음
    var mobLevel = 0
    var kind = ''
    try {
      mobLevel = Number(ent.persistentData.getInt(MK_LEVEL))
      kind = String(ent.persistentData.getString(MK_KIND) || '')
    } catch (e2) {}
    if (!(mobLevel > 0)) return
    if (isOwned(ent)) return
    if (!kind) kind = mobKind(ent)
    var killer = attackerOf(event)
    if (!killer) return
    if (entityDimId(killer) !== DIM) return

    var server = null
    try { server = killer.server } catch (e4) {}
    var mx = Number(ent.x), mz = Number(ent.z)

    // 처치자 본인 100% + 파티원(48블록 안 · RRPG) 50%
    //   RpgPartyExp_Server_v1.js 가 있으면 그 파일의 recipientsFor 로 대상을 계산한다.
    //   (없는 예전 프로브 환경에서는 아래 같은 규칙의 폴백을 그대로 쓴다)
    var recipients = null
    var PE = (R && R.partyExp && typeof R.partyExp.recipientsFor === 'function') ? R.partyExp : null
    if (PE) {
      try {
        var pr = PE.recipientsFor(killer, mx, mz, server)
        if (pr && pr.length) recipients = pr
      } catch (ePE) { warnOnce('party_exp', ePE) }
    }
    if (!recipients) {
      recipients = [{ p: killer, share: 1.0 }]
      var memberUuids = partyMemberUuids(killer)
      if (memberUuids.length > 1 && server) {
        var killerUuid = uuidStr(killer)
        var players = playersOf(server)
        for (var i = 0; i < players.length; i++) {
          var q = players[i]
          if (!q || q === killer) continue
          var qu = uuidStr(q)
          if (!qu || qu === killerUuid) continue
          if (memberUuids.indexOf(qu) < 0) continue
          if (entityDimId(q) !== DIM) continue
          var dx = Number(q.x) - mx, dz = Number(q.z) - mz
          if (dx * dx + dz * dz > 48 * 48) continue
          recipients.push({ p: q, share: 0.5 })
        }
      }
    }

    for (var r = 0; r < recipients.length; r++) {
      var rp = recipients[r].p
      var st = stateOf(rp)
      var share = Number(recipients[r].share)
      if (!(share > 0)) share = 1
      var gain = Math.max(1, Math.round(R.mobExp(st.level, mobLevel, kind) * share))
      var res = grantExp(rp, gain)
      if (res.gained > 0 && res.leveled === 0) {
        actionBar(rp, '§a[RPG] +' + res.gained + ' EXP §7(Lv.' + res.level + ')')
      }
    }
  }

  // ══════════════════════════════════════════════════════════════
  // 4) 클라이언트 요청 (능력치 탭)
  // ══════════════════════════════════════════════════════════════
  var LAST_REQ = {}
  // 일괄 적용 문자열 파싱 — 'str=2,vit=1,agi=0,luk=0' → { str, vit, agi, luk } (알 수 없는 키·숫자가 아니면 null)
  function parseBatchAlloc(text) {
    var out = { str: 0, vit: 0, agi: 0, luk: 0 }
    var raw = String(text || '')
    if (!raw) return null
    var parts = raw.split(',')
    var seen = 0
    for (var i = 0; i < parts.length; i++) {
      var kv = parts[i].split('=')
      if (kv.length !== 2) return null
      var k = String(kv[0])
      if (out[k] === undefined) return null
      var v = Number(kv[1])
      if (!isFinite(v)) return null
      out[k] = v
      seen++
    }
    return seen > 0 ? out : null
  }
  function onRequest(event) {
    var p = null
    try { p = event.player } catch (e0) {}
    if (!p || !isPlayerLike(p)) return
    var data = null
    try { data = event.data } catch (e1) { return }
    var act = nbtStr(data, 'act')
    var stat = nbtStr(data, 'stat')

    if (act === 'sync') {
      applyStats(p, false)
      syncState(p)
      return
    }
    // 연타 방지 (alloc/reset)
    var key = uuidStr(p) || 'unknown'
    var now = Date.now()
    if (LAST_REQ[key] && now - LAST_REQ[key] < 120) { syncState(p); return }
    LAST_REQ[key] = now

    if (act === 'stat_reset') {
      performStatReset(p)
      return
    }
    if (act === 'alloc') {
      if (!R.statById(stat)) { syncState(p); return }
      var st = stateOf(p)
      if (st.points < 1) {
        tell(p, '§c[RPG] 남은 스탯 포인트가 없어요. RRPG 차원에서 몬스터를 잡아 레벨을 올리세요.')
        syncState(p)
        return
      }
      // 스탯당 상한 없음 — 남은 포인트만 있으면 한 스탯에 전부 투자할 수 있다
      st[stat]++
      saveState(p, st)
      applyStats(p, true)
      syncState(p)
      return
    }
    if (act === 'alloc_batch') {
      // 2단계 적용 (2026-12-24) — 클라가 임시로 찍어 둔 변화량을 확인창 뒤 한 번에 보낸다
      //   stat 문자열: 'str=2,vit=1,agi=0,luk=0'. 서버가 남은 포인트·최소 0·정수 여부를 다시 검증한다.
      var deltas = parseBatchAlloc(stat)
      if (!deltas) { tell(p, '§c[RPG] 적용 요청 형식이 올바르지 않아요.'); syncState(p); return }
      var stB = stateOf(p)
      var idsB = ['str', 'vit', 'agi', 'luk']
      var sumB = 0
      var okB = true
      for (var bi = 0; bi < idsB.length; bi++) {
        var dvb = Number(deltas[idsB[bi]] || 0)
        if (!isFinite(dvb) || dvb < 0 || Math.floor(dvb) !== dvb) { okB = false; break }
        sumB += dvb
      }
      if (!okB || sumB < 1) { syncState(p); return }
      if (sumB > stB.points) {
        tell(p, '§c[RPG] 남은 스탯 포인트가 부족해요. (남은 ' + stB.points + '점 · 요청 ' + sumB + '점)')
        syncState(p)
        return
      }
      for (var bj = 0; bj < idsB.length; bj++) {
        var idb = idsB[bj]
        var dv2 = Number(deltas[idb] || 0)
        if (dv2 > 0) stB[idb] = Math.max(0, Number(stB[idb]) || 0) + dv2
      }
      saveState(p, stB)
      applyStats(p, true)
      syncState(p)
      return
    }
    if (act === 'reset') {
      // 무료 스탯 초기화 제거 — 초기화는 능력치 창의 [스탯 초기화] 버튼(스탯 초기화권 소모)으로만
      tell(p, '§c[RPG] 능력치 창의 [스탯 초기화] 버튼으로 초기화할 수 있어요. (스탯 초기화권 1장 소모)')
      syncState(p)
      return
    }
  }


  // 이름표용 몹 레벨 동기화 — RRPG 플레이어에게 근처(48블록) 몹의 ID:레벨 목록을 보낸다
  function syncMobs(server) {
    var players = playersOf(server)
    var targets = []
    for (var i = 0; i < players.length; i++) {
      if (players[i] && isPlayerLike(players[i]) && entityDimId(players[i]) === DIM) targets.push(players[i])
    }
    if (targets.length === 0) return
    // 2026-12-24 이름표 동기화 대상 차원: kubejs:rrpg + 보스 전용 차원 kubejs:rrpg_boss
    var lvA = null, lvB = null, all = [], li
    try { lvA = server.getLevel(DIM) } catch (e0) {}
    try { lvB = server.getLevel('kubejs:rrpg_boss') } catch (e0b) {}
    if (!lvA && !lvB) return
    if (lvA) { try { collectInto(lvA.getAllEntities(), all) } catch (e1) {} }
    if (lvB) { try { collectInto(lvB.getAllEntities(), all) } catch (e1b) {} }
    var mobs = []
    for (var j = 0; j < all.length; j++) {
      var ent = all[j]
      if (!ent || !isMob(ent)) continue
      var lv = 0
      try { lv = Number(ent.persistentData.getInt(MK_LEVEL)) } catch (e2) {}
      if (!(lv > 0)) continue
      if (isOwned(ent)) continue
      hideVanillaName(ent)   // 바닐라 흰 이름표 중복 방지 (CustomName 은 EMF 용으로 유지)
      var id = NaN
      try { id = Number(ent.getId()) } catch (e3) {}
      if (!isFinite(id)) continue
      // 보스처럼 가상 체력 풀(raks_boss_hp/raks_boss_max_hp)을 쓰는 개체는 이름표에 실제 HP 를 보내준다
      var vMax = 0, vHp = 0
      try { vMax = Number(ent.persistentData.getDouble('raks_boss_max_hp')) } catch (ev0) {}
      if (!(vMax > 0)) { try { vMax = Number(ent.persistentData.getInt('raks_boss_max_hp')) } catch (ev1) {} }
      if (vMax > 0) {
        try { vHp = Number(ent.persistentData.getDouble('raks_boss_hp')) } catch (ev2) {}
        if (!(vHp > 0)) { try { vHp = Number(ent.persistentData.getInt('raks_boss_hp')) } catch (ev3) {} }
        if (!(vHp > 0)) vHp = 0
      }
      mobs.push({ id: Math.floor(id), level: lv, x: Number(ent.x), z: Number(ent.z), hp: vHp, max: vMax })
    }
    for (var t = 0; t < targets.length; t++) {
      var p = targets[t]
      var px = Number(p.x), pz = Number(p.z)
      var near = []
      for (var m = 0; m < mobs.length; m++) {
        var dx = mobs[m].x - px, dz = mobs[m].z - pz
        var d2 = dx * dx + dz * dz
        if (d2 > 48 * 48) continue
        near.push({ id: mobs[m].id, level: mobs[m].level, d2: d2, idx: m })
      }
      near.sort(function (a, b) { return a.d2 - b.d2 })
      var parts = []
      for (var n = 0; n < near.length && n < 64; n++) {
        var mm = mobs[near[n].idx]
        if (mm && mm.max > 0) parts.push(near[n].id + ':' + near[n].level + ':' + Math.max(0, Math.round(mm.hp)) + ':' + Math.round(mm.max))
        else parts.push(near[n].id + ':' + near[n].level)
      }
      try { p.sendData(R.CH.MOBS, { list: parts.join(',') }) } catch (e4) { warnOnce('sync_mobs', e4) }
    }
  }

  // 주기 점검 — 길들여진 개체 레벨 제거 + Remnants 잔여 모디파이어 제거 뒤 체력 상한 맞추기
  function sweepMobs(server) {
    var level = null
    try { level = server.getLevel(DIM) } catch (e0) {}
    if (!level) return
    var all = []
    try { collectInto(level.getAllEntities(), all) } catch (e1) { return }
    for (var i = 0; i < all.length; i++) {
      var ent = all[i]
      if (!ent || !isMob(ent)) continue
      var lv = 0
      try { lv = Number(ent.persistentData.getInt(MK_LEVEL)) } catch (e2) {}
      if (!(lv > 0)) { assignMobLevel(ent); continue }
      if (isOwned(ent)) { clearMobLevel(ent); continue }
      hideVanillaName(ent)
      var ver = 0
      try { ver = Number(ent.persistentData.getInt(MK_SCALE_VER)) } catch (eVer0) { ver = 0 }
      if (ver !== SCALE_VER) {
        // 2026-12-24 새 스탯 곡선 — 이미 스폰돼 있던 몹도 한 번 다시 맞춘다
        var z0 = 0
        try { z0 = Number(ent.persistentData.getInt(MK_ZONE)) } catch (eZ0) { z0 = 0 }
        if (isBossScaledEntity(ent)) {
          try { ent.persistentData.putInt(MK_SCALE_VER, SCALE_VER) } catch (eBV) {}
        } else {
          applyMobScaling(ent, lv, z0)
        }
      }
      try {
        var maxHp = Number(ent.getMaxHealth())
        var hp = Number(ent.getHealth())
        if (maxHp > 0 && hp > maxHp) ent.setHealth(maxHp)
      } catch (e3) {}
    }
  }

  // ══════════════════════════════════════════════════════════════
  // 5) 이벤트 등록
  // ══════════════════════════════════════════════════════════════
  try {
    EntityEvents.spawned(function (event) {
      safe('spawned', function () {
        var ent = null
        try { ent = event.getEntity() } catch (e0) {}
        if (!ent) { try { ent = event.entity } catch (e1) {} }
        if (ent) assignMobLevel(ent)
      })
    })
  } catch (eReg1) { console.error(TAG + ' EntityEvents.spawned 등록 실패: ' + eReg1) }

  try {
    EntityEvents.death(function (event) {
      safe('death', function () { onMobDeath(event) })
    })
  } catch (eReg2) { console.error(TAG + ' EntityEvents.death 등록 실패: ' + eReg2) }

  try {
    NetworkEvents.dataReceived(R.CH.REQUEST, function (event) {
      safe('request', function () { onRequest(event) })
    })
  } catch (eReg3) { console.error(TAG + ' NetworkEvents.dataReceived 등록 실패: ' + eReg3) }

  try {
    PlayerEvents.loggedIn(function (event) {
      safe('login', function () {
        var p = event.player
        if (!p) return
        applyStats(p, true)
        syncState(p)
      })
    })
  } catch (eReg4) { console.error(TAG + ' PlayerEvents.loggedIn 등록 실패: ' + eReg4) }

  try {
    PlayerEvents.respawned(function (event) {
      safe('respawn', function () {
        var p = event.player
        if (!p) return
        applyStats(p, true)
        syncState(p)
      })
    })
  } catch (eReg5) { console.error(TAG + ' PlayerEvents.respawned 등록 실패: ' + eReg5) }

  // ── 레벨 차이 보정 (2026-12-24) — 몹·플레이어 피해 배율 ────────────
  //   몹이 플레이어보다 5레벨+ 높으면: 몹→플레이어 피해 ↑ (최대 ×1.5) · 플레이어→몹 피해 ↓ (최소 ×0.55)
  //   플레이어가 몹보다 5레벨+ 높으면: 반대. 보스(rrpg_boss·소환수)는 제외해 간섭 0.
  function levelOfPlayerEnt(p) {
    try {
      var v = Number(p.persistentData.getInt(K_LEVEL))
      if (isFinite(v) && v >= 0) return Math.floor(v)
    } catch (e0) {}
    return 0
  }
  function mobLevelOfEnt(ent) {
    try {
      var v = Number(ent.persistentData.getInt(MK_LEVEL))
      if (isFinite(v)) return Math.floor(v)
    } catch (e1) {}
    return 0
  }
  function preDamageOf(event) {
    var v = NaN
    try { if (typeof event.getNewDamage === 'function') v = Number(event.getNewDamage()) } catch (e0) {}
    if (!isFinite(v)) { try { v = Number(event.getDamage()) } catch (e1) {} }
    if (!isFinite(v)) { try { v = Number(event.damage) } catch (e2) {} }
    return isFinite(v) ? v : 0
  }
  function setPreDamage(event, value) {
    try { if (typeof event.setNewDamage === 'function') { event.setNewDamage(Number(value)); return true } } catch (e0) {}
    try { if (typeof event.setDamage === 'function') { event.setDamage(Number(value)); return true } } catch (e1) {}
    try { event.damage = Number(value); return true } catch (e2) {}
    return false
  }
  function onLevelDamagePre(event) {
    var target = null, source = null, attacker = null
    try { target = event.getEntity() } catch (e0) {}
    if (!target) return
    try { source = event.getSource() } catch (e1) {}
    if (!source) return
    try { attacker = source.getEntity() } catch (e2) {}
    if (!attacker) { try { attacker = source.getDirectEntity() } catch (e3) {} }
    if (!attacker || attacker === target) return
    if (entityDimId(target) !== DIM) return
    var cur = preDamageOf(event)
    if (!(cur > 0)) return
    var mult = 1
    if (isPlayerLike(target) && !isPlayerLike(attacker)) {
      if (isBossScaledEntity(attacker)) return
      var ml = mobLevelOfEnt(attacker)
      if (!(ml > 0)) return
      mult = R.levelDiffDamageToPlayer(levelOfPlayerEnt(target), ml)
    } else if (!isPlayerLike(target) && isPlayerLike(attacker)) {
      if (!isMob(target)) return
      if (isBossScaledEntity(target)) return
      var ml2 = mobLevelOfEnt(target)
      if (!(ml2 > 0)) return
      mult = R.levelDiffDamageToMob(levelOfPlayerEnt(attacker), ml2)
    } else {
      return
    }
    if (mult === 1) return
    setPreDamage(event, cur * mult)
  }
  try {
    if (typeof NativeEvents !== 'undefined' && NativeEvents && typeof NativeEvents.onEvent === 'function') {
      NativeEvents.onEvent('LOW', 'net.neoforged.neoforge.event.entity.living.LivingDamageEvent$Pre', function (event) {
        safe('leveldiff', function () { onLevelDamagePre(event) })
      })
    }
  } catch (eRegLvDiff) { console.error(TAG + ' 레벨차 보정 이벤트 등록 실패: ' + eRegLvDiff) }

  // 차원 이동 감지 — 1초마다 서명이 바뀐 플레이어만 다시 맞춘다 (생활 월드에서는 효과 제거)
  var tickCount = 0
  try {
    ServerEvents.tick(function (event) {
      tickCount++
      if (tickCount % 20 !== 0) return
      safe('tick', function () {
        var server = null
        try { server = event.server } catch (e0) {}
        syncMobs(server)
        if (tickCount % 100 === 0) sweepMobs(server)
        var players = playersOf(server)
        for (var i = 0; i < players.length; i++) {
          var p = players[i]
          if (!p || !isPlayerLike(p)) continue
          var st = stateOf(p)
          var sig = (st.inRrpg ? 'rrpg' : 'life') + '|' + (st.job || '') + '|' + st.level + '|' + st.str + '|' + st.vit + '|' + st.agi + '|' + st.luk
          // 2026-12-25 초기화권 인벤 인식 버그: 초기화권 4종 보유 수를 모두 서명에 넣는다
          //   (예전에는 advTickets 만 있어서 스킬/스탯/직업 초기화권을 사거나 주워도 rpg:state 가 다시 안 갔다
          //    → 클라 스킬 창이 "보유 0장 · 스킬 초기화권이 없어요" 로 보였다)
          var syncSig = sig + '|' + (st.mana || 0) + '|' + (st.manaMax || 0) + '|' + (st.manaRegen || 0) + '|' + (st.jobCooldownMin || 0) + '|' + (st.advTickets || 0) + '|' + (st.statTickets || 0) + '|' + (st.jobTickets || 0) + '|' + (st.skillTickets || 0) + '|' + (st.critChance || 0) + '|' + (st.critDmg || 0) + '|' + (st.cdr || 0)
          if (APPLIED[uuidStr(p)] !== sig || APPLIED[uuidStr(p) + ':sync'] !== syncSig) {
            APPLIED[uuidStr(p) + ':sync'] = syncSig
            applyStats(p, false)
            syncState(p)
          }
        }
      })
    })
  } catch (eReg6) { console.error(TAG + ' ServerEvents.tick 등록 실패: ' + eReg6) }

  // OP 명령어 — 테스트/운영용
  try {
    ServerEvents.commandRegistry(function (event) {
      var C = event.commands
      var EA = loadClass('net.minecraft.commands.arguments.EntityArgument')
      var IArg = loadClass('com.mojang.brigadier.arguments.IntegerArgumentType')
      if (!EA || !IArg) return
      function targetPlayer(ctx) {
        try {
          var t = EA.getPlayer(ctx, 'target')
          if (t) return t
        } catch (e0) {}
        try { return ctx.source.player } catch (e1) {}
        return null
      }
      function intArg(ctx, name, defVal) {
        try { return Math.floor(Number(IArg.getInteger(ctx, name))) } catch (e0) {}
        return defVal
      }
      // ── 관리자 레벨 조정 명령어 (/RRPG레벨 설정·추가·확인) ─────────────
      //   · OP(권한 레벨 2 이상) 전용. 대상 플레이어·닉네임을 생략하면 자기 자신이 대상이다.
      //   · 설정: 1~MAX_LEVEL 로 클램프, 누적 경험치 0 으로 맞춤, 포인트 총량보다 많이 쓴 스탯은 초기화
      //   · 추가: 음수 허용(-MAX_LEVEL~MAX_LEVEL), 결과를 1~MAX_LEVEL 로 클램프
      //   · 변경 직후 applyStats(최대 HP·공격력·공격속도·행운 모디파이어) + syncState(클라 레벨·경험치·포인트·마나 최대치)
      //     + RpgJob 이 있으면 재적용 → 스탯 포인트·최대 HP/MP·스킬 해금이 즉시 반영된다.
      function syncAdminTarget(p) {
        var before = stateOf(p)
        applyStats(p, true)
        var after = syncState(p)
        try {
          var JJ = (typeof global !== 'undefined' && global) ? global.RpgJob : null
          if (JJ && typeof JJ.jobById === 'function' && after && after.job) {
            var maxMana = JJ.manaMax(after.level) + (after.manaMax && after.manaMax > JJ.manaMax(after.level) ? (after.manaMax - JJ.manaMax(after.level)) : 0)
            if (after.mana > maxMana) {
              try { p.persistentData.putDouble('raks_job_mana', maxMana) } catch (eM) {}
              after = syncState(p)
            }
          }
        } catch (eJobSync) {}
        // 클라 스킬 탭·능력치 탭이 새 레벨을 바로 읽도록 state 를 다시 보낸다
        try { if (after && after.level !== before.level) actionBar(p, '§6[RPG] 레벨이 Lv.' + after.level + '(으)로 조정됐어요.') } catch (eAb) {}
        return after
      }
      function adminSetLevel(p, lv) {
        var n = Math.floor(Number(lv) || 0)
        if (n < 0) n = 0
        if (n > R.MAX_LEVEL) n = R.MAX_LEVEL
        var st = stateOf(p)
        st.level = n
        st.exp = 0
        // 포인트 총량보다 많이 찍혀 있으면 초기화해서 음수 포인트를 막는다
        if (st.spent > R.totalPoints(n)) { st.str = 0; st.vit = 0; st.agi = 0; st.luk = 0 }
        saveState(p, st)
        return syncAdminTarget(p)
      }
      function adminAddLevel(p, delta) {
        var d = Math.floor(Number(delta) || 0)
        var st = stateOf(p)
        var n = st.level + d
        if (n < 0) n = 0
        if (n > R.MAX_LEVEL) n = R.MAX_LEVEL
        var changed = n !== st.level
        st.level = n
        if (n >= R.MAX_LEVEL) st.exp = 0
        else if (st.exp >= R.expNeed(n)) st.exp = 0
        if (st.spent > R.totalPoints(n)) { st.str = 0; st.vit = 0; st.agi = 0; st.luk = 0 }
        saveState(p, st)
        return syncAdminTarget(p)
      }
      function adminJobLabel(p) {
        try {
          var JJ = (typeof global !== 'undefined' && global) ? global.RpgJob : null
          var jid = String(p.persistentData.getString('raks_job') || '')
          if (JJ && typeof JJ.jobById === 'function') {
            var job = JJ.jobById(jid)
            if (job && job.label) return String(job.label)
          }
          if (jid) return jid
        } catch (eJL) {}
        return '없음'
      }
      function adminCheckText(p) {
        var st = stateOf(p)
        var needTxt = st.level >= R.MAX_LEVEL ? '만렙' : (st.exp + ' / ' + st.need)
        return '§6[RRPG레벨] §f' + playerName(p) + ' §7— Lv.' + st.level + ' §7· 경험치 §f' + needTxt +
          ' §7· 남은 스탯 포인트 §f' + st.points + '§7 · 직업 §f' + adminJobLabel(p)
      }
      function adminSelf(ctx) {
        try { return ctx.source.player } catch (e0) {}
        return null
      }
      function replySource(ctx, text) {
        var t = String(text)
        var sp = adminSelf(ctx)
        if (sp) { tell(sp, t); return }
        try { ctx.source.sendSuccess(Text.of(t), false); return } catch (e0) {}
        try { ctx.source.sendSystemMessage(Text.of(t)); return } catch (e1) {}
      }
      var admRoot = C.literal('RRPG레벨')
      admRoot.requires(function (source) { return source.hasPermission(2) })
      // 설정 <플레이어> <레벨>  /  설정 <레벨>(자기 자신)
      var admSet = C.literal('설정')
      admSet.then(C.argument('target', EA.player())
        .then(C.argument('level', IArg.integer(0, R.MAX_LEVEL))
          .executes(function (ctx) {
            var p = targetPlayer(ctx)
            if (!p) return 0
            var after = adminSetLevel(p, intArg(ctx, 'level', 0))
            tell(p, '§6[RRPG레벨] 레벨이 Lv.' + after.level + '(으)로 설정됐어요.')
            replySource(ctx, '§a[RRPG레벨] ' + playerName(p) + ' → Lv.' + after.level)
            return after.level
          })))
      admSet.then(C.argument('level', IArg.integer(0, R.MAX_LEVEL))
        .executes(function (ctx) {
          var p = adminSelf(ctx)
          if (!p) return 0
          var after = adminSetLevel(p, intArg(ctx, 'level', 0))
          tell(p, '§6[RRPG레벨] 레벨이 Lv.' + after.level + '(으)로 설정됐어요.')
          return after.level
        }))
      admRoot.then(admSet)
      // 추가 <플레이어> <증감>  /  추가 <증감>(자기 자신)
      var admAdd = C.literal('추가')
      admAdd.then(C.argument('target', EA.player())
        .then(C.argument('delta', IArg.integer(-R.MAX_LEVEL, R.MAX_LEVEL))
          .executes(function (ctx) {
            var p = targetPlayer(ctx)
            if (!p) return 0
            var delta = intArg(ctx, 'delta', 0)
            var before = stateOf(p).level
            var after = adminAddLevel(p, delta)
            var sign = (after.level - before) >= 0 ? '+' : ''
            tell(p, '§6[RRPG레벨] 레벨이 Lv.' + after.level + ' (변경 ' + sign + (after.level - before) + ') 로 조정됐어요.')
            replySource(ctx, '§a[RRPG레벨] ' + playerName(p) + ' Lv.' + before + ' → Lv.' + after.level)
            return after.level
          })))
      admAdd.then(C.argument('delta', IArg.integer(-R.MAX_LEVEL, R.MAX_LEVEL))
        .executes(function (ctx) {
          var p = adminSelf(ctx)
          if (!p) return 0
          var delta = intArg(ctx, 'delta', 0)
          var before = stateOf(p).level
          var after = adminAddLevel(p, delta)
          var sign = (after.level - before) >= 0 ? '+' : ''
          tell(p, '§6[RRPG레벨] 레벨이 Lv.' + after.level + ' (변경 ' + sign + (after.level - before) + ') 로 조정됐어요.')
          return after.level
        }))
      admRoot.then(admAdd)
      // 확인 <플레이어>  /  확인(자기 자신)
      var admCheck = C.literal('확인')
      admCheck.then(C.argument('target', EA.player())
        .executes(function (ctx) {
          var p = targetPlayer(ctx)
          if (!p) return 0
          var txt = adminCheckText(p)
          tell(p, txt)
          if (adminSelf(ctx) !== p) replySource(ctx, txt)
          return 1
        }))
      admCheck.executes(function (ctx) {
        var p = adminSelf(ctx)
        if (!p) return 0
        tell(p, adminCheckText(p))
        return 1
      })
      admRoot.then(admCheck)
      event.register(admRoot)

      var lvRoot = C.literal('RPG레벨')
      lvRoot.requires(function (source) { return source.hasPermission(2) })
      lvRoot.then(C.argument('target', EA.player())
        .then(C.argument('level', IArg.integer(0, R.MAX_LEVEL))
          .executes(function (ctx) {
            var p = targetPlayer(ctx)
            if (!p) return 0
            var lv = intArg(ctx, 'level', 0)
            if (lv < 0) lv = 0
            if (lv > R.MAX_LEVEL) lv = R.MAX_LEVEL
            var st = stateOf(p)
            var prevSetLv = st.level
            st.level = lv
            st.exp = 0
            // 포인트 총량보다 많이 찍혀 있으면 초기화해서 음수 포인트를 막는다
            if (st.spent > R.totalPoints(lv)) { st.str = 0; st.vit = 0; st.agi = 0; st.luk = 0 }
            saveState(p, st)
            applyStats(p, true)
            syncState(p)
            tell(p, '§6[RPG] 레벨이 Lv.' + lv + '(으)로 설정됐어요.')
            // OP 레벨 설정으로 Lv.5 를 넘기면 직업 해금 안내도 1회 띄운다
            try {
              var JN2 = (typeof global !== 'undefined' && global) ? global.RpgJob : null
              if (JN2 && JN2.srv && typeof JN2.srv.onLevelUp === 'function') JN2.srv.onLevelUp(p, prevSetLv, lv)
            } catch (eJobLv2) {}
            return 1
          })))
      event.register(lvRoot)
      var expRoot = C.literal('RPG경험치')
      expRoot.requires(function (source) { return source.hasPermission(2) })
      expRoot.then(C.argument('target', EA.player())
        .then(C.argument('amount', IArg.integer(0, 1000000))
          .executes(function (ctx) {
            var p = targetPlayer(ctx)
            if (!p) return 0
            grantExp(p, intArg(ctx, 'amount', 0))
            return 1
          })))
      event.register(expRoot)
    })
  } catch (eReg7) { console.error(TAG + ' 명령어 등록 실패: ' + eReg7) }

  console.info(TAG + ' 로드 완료 — 구역 레벨(초원1~4·숲5~9·어두운숲10~14·늪지15~20) · 플레이어 Lv.0~' + R.MAX_LEVEL + ' · 별도 경험치(RRPG만) · 스탯 분배(능력치 탭 · RRPG에서만 적용)')
})()
